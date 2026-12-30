"use strict";
const test = require("node:test"), assert = require("node:assert/strict");
const Y = require("../.github/scripts/v2/yt-menbe.cjs");
const channels=Y.kanallar(), report=channels.find(r=>r.ad==="Report");
const other=channels.find(r=>r.ad==="AZƏRTAC"), tv=channels.find(r=>r.ad==="Naxçıvan TV");
const now=Date.parse("2026-12-16T04:40:00Z"), at=t=>new Date(now+t).toISOString();
const date=t=>new Date(now+t).toUTCString();
const title="Bakıda yeni metro stansiyası istifadəyə verildi", vid="Abcd_eF-g12";
const xml=(t,ch=report.kanal)=>"<feed><yt:channelId>"+ch+"</yt:channelId><title>Report</title>"+
  "<entry><yt:channelId>"+ch+"</yt:channelId><yt:videoId>"+vid+"</yt:videoId><title>"+title+
  "</title><published>"+at(t)+"</published></entry></feed>";
const fresh=(t,headers)=>new Response(xml(t),{headers});
const same=headers=>new Response(null,{status:304,headers});
const oxu=(f,ms,row=report,hal)=>Y.oxu(row,{f,now:now+ms,hal});

test("Hər 30 saniyədə dəyişməyən lent üçün bir şərtli sorğu gedir, 304 vaxtı yeniləmir",async()=>{
  const calls=[], codes=[];
  const f=async (url,o)=>{
    calls.push(o.headers);
    return calls.length===1 ? fresh(-300000,{etag:'W/"v1"',"last-modified":date(-30000)}) :
      same({date:date(calls.length*30000)});
  };
  for (const ms of [0,30000,60000,90000]) {
    const list=await oxu(f,ms,report,k=>codes.push(k));
    assert.equal(list.length,ms>60000?0:1);
    if (list.length) {
      assert.equal(list[0].publishedAt,at(-300000));
      assert.equal(list[0].title,title);
      list[0].title="lokal dəyişiklik";
      list[0].publishedAt=at(0);
    }
  }
  assert.deepEqual(codes,["ok","ok","ok","ok"]);
  assert.equal(calls.length,4);
  assert.equal(calls[0]["if-none-match"],undefined);
  for (const h of calls.slice(1)) {
    assert.equal(h["if-none-match"],'W/"v1"');
    assert.equal(h["if-modified-since"],date(-30000));
    assert.equal(h.authorization,undefined);
  }
});

test("Yeni cavab köhnə nəticəni əvəzləyir, no-store və yanlış kanal keşə yazılmır",async()=>{
  const calls=[],codes=[];
  const f=async (url,o)=>{
    calls.push(o.headers);
    switch (calls.length) {
      case 1: return fresh(-100000,{etag:'"v1"'});
      case 2: return fresh(-5000,{"last-modified":date(-5000)});
      case 3: return same();
      case 4: return fresh(0,{etag:'"v2"',"cache-control":"private, no-store"});
      case 5: return new Response(xml(0,other.kanal),{headers:{etag:'"wrong"'}});
      default: return same();
    }
  };
  for (const [i,t] of [-100000,-5000,-5000,0,null,null].entries()) {
    const list=await oxu(f,i*30000,report,k=>codes.push(k));
    assert.equal(list[0]?.publishedAt,t==null?undefined:at(t));
  }
  assert.deepEqual(codes,["ok","ok","ok","ok","xeta","xeta"]);
  assert.equal(calls[1]["if-none-match"],'"v1"');
  assert.equal(calls[2]["if-none-match"],undefined);
  assert.equal(calls[2]["if-modified-since"],date(-5000));
  for (const h of calls.slice(-2)) {
    assert.equal(h["if-none-match"],undefined);
    assert.equal(h["if-modified-since"],undefined);
  }
});

test("Kanal, yükləmə lenti və başqa kanal bir-birinin ETag nişanını almır",async()=>{
  const calls=[];
  const f=async (url,o)=>{
    calls.push([new URL(url).pathname+new URL(url).search,o.headers["if-none-match"]]);
    switch (calls.length) {
      case 1: return fresh(-10000,{etag:'"feed"'});
      case 2: return new Response(xml(-20000,other.kanal),{headers:{etag:'"other"'}});
      case 3: return new Response("",{status:503});
      case 4: return new Response(JSON.stringify({lockupViewModel:{
        lockupMetadataViewModel:{title:{content:title}},accessibilityLabel:"2 minutes ago",
        contentId:vid,contentType:"LOCKUP_CONTENT_TYPE_VIDEO"}}),{headers:{date:date(60000),etag:'"kart"'}});
      default: return same();
    }
  };
  await oxu(f,0);
  await oxu(f,0,other);
  assert.deepEqual(await oxu(f,30000),[]);
  const [x]=await oxu(f,60000);
  assert.equal(x.id,"yt-"+vid);
  assert.equal(calls[3][0],"/channel/"+report.kanal+"/videos");
});

test("TV kartı 304 verəndə nisbi dərc vaxtı yenidən hesablanmır",async()=>{
  const page='<head><link href="/feeds/videos.xml?channel_id='+report.kanal+'"></head>';
  const card=JSON.stringify({lockupViewModel:{lockupMetadataViewModel:{title:{content:title}},
    accessibilityLabel:"2 minutes ago",contentId:vid,contentType:"LOCKUP_CONTENT_TYPE_VIDEO"}});
  const tags=[];
  const f=async (url,o)=>{
    if (url.endsWith(tv.kanal)) return new Response(page);
    if (url.includes("/feeds/")) return new Response("",{status:404});
    tags.push(o.headers["if-none-match"]);
    return tags.length===1 ? new Response(page+card,{headers:{etag:'"tv"',date:date(-5000)}}) :
      same({date:date(tags.length*30000)});
  };
  assert.equal((await oxu(f,0,tv))[0].publishedAt,at(-185000));
  assert.equal((await oxu(f,30000,tv))[0].publishedAt,at(-185000));
  assert.deepEqual(await oxu(f,180000,tv),[]);
  assert.deepEqual(tags,[undefined,'"tv"','"tv"']);
});

test("Retry-After saniyə və tarixlə yalnız öz kanalını dayandırır, başqa yola keçilmir",async()=>{
  for (const wait of ["1800",date(1800000)]) {
    const urls=[],codes=[];
    const f=async url=>{
      urls.push(url);
      if (url.includes(other.kanal)) return new Response(xml(-5000,other.kanal));
      if (urls.length===1) return new Response("",{status:503,headers:{"retry-after":wait}});
      return fresh(1780000);
    };
    const hal=(k,s,until)=>codes.push([k,until]);
    assert.deepEqual(await oxu(f,0,report,hal),[]);
    assert.equal((await oxu(f,30000,other)).length,1);
    assert.deepEqual(await oxu(f,1799999,report,hal),[]);
    assert.equal((await oxu(f,1800000,report,hal)).length,1);
    assert.deepEqual(codes,[["limit",now+1800000],["gozle",now+1800000],["ok",undefined]]);
    assert.equal(urls.length,3);
    assert.equal(urls[0],urls[2]);
  }
});

test("429 fasiləsi həddə qədər artır, uğurlu cavabdan sonra sıfırlanır",async()=>{
  let calls=0,ms=0;
  const f=async()=>++calls===8 ? fresh(ms) : new Response("",{status:429});
  for (const gap of [30,60,120,240,480,900,900,0,30]) {
    const codes=[];
    await oxu(f,ms,report,(code,_,until)=>codes.push([code,until]));
    if (!gap) {assert.deepEqual(codes,[["ok",undefined]]);ms+=30000;continue;}
    ms+=gap*1000;
    assert.deepEqual(codes,[["limit",now+ms]]);
    assert.deepEqual(await oxu(f,ms-1),[]);
  }
  assert.equal(calls,9);
});
