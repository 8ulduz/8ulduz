"use strict";
const test = require("node:test"), assert = require("node:assert/strict");
const Y = require("../.github/scripts/v2/yt-menbe.cjs");
const VK = require("../.github/scripts/video-kanal.cjs");
const config = require("../.github/video-yerli-yt.json").kanallar;
const rows = Y.kanallar(), report = rows.find(r=>r.ad==="Report"), ntv = rows.find(r=>r.ad==="Naxçıvan TV");
const now = Date.parse("2026-12-16T04:40:00Z"), iso = ms=>new Date(now-ms).toISOString();
const id = report.kanal, vid = "Abcd_eF-g12", title = "Bakıda yeni metro stansiyası istifadəyə verildi";
const link = "https://report.az/infrastruktur/bakida-yeni-metro-stansiyasi/";
const atom = (body,ch=id)=>'<feed><yt:channelId>'+ch+'</yt:channelId><title>Report.az</title>'+body+'</feed>';
const entry = (o={})=>'<entry><yt:channelId>'+(o.ch||id)+'</yt:channelId><yt:videoId>'+(o.vid||vid)+
  '</yt:videoId><title>'+(o.title||title)+'</title><published>'+(o.at??iso(80000))+'</published><updated>'+iso(0)+
  '</updated><media:group><media:description>'+(o.desc??link)+'</media:description></media:group></entry>';
const page = '<head><link type="application/rss+xml" href="https://www.youtube.com/feeds/videos.xml?channel_id='+id+'"></head>';
function read(body, row=report) {
  return Y.oxu(row,{now,f:async()=>new Response(body)});
}

test("yerli YouTube siyahısı yalnız təsdiqli saytları götürür, 8ULDUZ-un öz videolarını təkrarlamır",()=>{
  assert.ok(rows.length>=40);
  assert.equal(new Set(config.map(x=>x.kanal)).size,config.length);
  for (const r of rows) {
    assert.ok(VK.qayda().azSources[r.ad].includes(new URL(r.sayt).hostname));
    assert.notEqual(r.ad,"8ULDUZ");
    assert.equal(VK.muxalifet(r.ad),"");
  }
  for (const name of ["Baku TV","Naxçıvan TV","Gəncəxəbər","Yurd.Media","Cenub.az","AZƏRTAC","Report"])
    assert.ok(rows.some(r=>r.ad===name));
});

test("Atom dərc vaxtını saxlayır, izləmə keçidini video faylına çevirmir",async()=>{
  const h=[],urls=[];
  const list=await Y.oxu(report,{now,hal:s=>h.push(s),f:async(u,o)=>{
    urls.push(u); assert.equal(o.redirect,"manual"); assert.ok(o.signal);
    return new Response(atom(entry({title:"&#66;akıda &quot;Metro&quot; açılışı"})+entry({at:iso(50000)})));
  }});
  assert.deepEqual(h,["ok"]);
  assert.deepEqual(urls,["https://www.youtube.com/feeds/videos.xml?channel_id="+id]);
  assert.equal(list.length,1);
  assert.equal(list[0].title,'Bakıda "Metro" açılışı');
  assert.equal(list[0].publishedAt,iso(80000));
  assert.equal(list[0].link,"https://www.youtube.com/watch?v="+vid);
  assert.equal(list[0].source,"Report");
  assert.equal(list[0].url,undefined);
  assert.equal(list[0].meqale,link);
  assert.equal(Y.meqaleler(list)[0].sourceUrl,link);
  assert.equal(Y.meqaleler(list)[0].url,undefined);
});

test("köhnə, gələcək, vaxtı bilinməyən və özgə kanaldakı video yenilənmə tarixi ilə keçmir",async()=>{
  for (const at of [iso(600001),iso(-1),"","2026-12-16","2026-12-16T04:39:55","səhv"]) {
    assert.deepEqual(await read(atom(entry({at}))),[]);
  }
  assert.equal((await read(atom(entry({at:iso(600000)})))).length,1);
  const other = rows.find(r=>r.ad==="AZƏRTAC").kanal;
  assert.deepEqual(await read(atom(entry(),other)),[]);
  assert.deepEqual(await read(atom(entry({ch:other}))),[]);
  assert.deepEqual(await read(atom(entry({vid:"qısa"}))),[]);
  for (const t of ["Sabahın havası Bakıda necə olacaq?", "İstanbulda yeni körpü açıldı", "Bakıda xəbər yayıldı - Meydan TV"]) {
    assert.deepEqual(await read(atom(entry({title:t}))),[]);
  }
});

test("YouTube təsvirində yalnız mənbənin məqaləsi, RSS uyğun gəlirsə ilkin tarix saxlanılır",async()=>{
  for (const desc of ["https://report.az/","https://report.az.test/article","https://report.az@x.test/article",
    "https://report.az/video/123456.mp4",link+" "+link+"ikinci/","https://www.youtube.com/watch?v="+vid]) {
    const list = await read(atom(entry({desc})));
    assert.equal(list.length,1);
    assert.equal(list[0].meqale,undefined);
    assert.deepEqual(Y.meqaleler(list),[]);
  }
  const x = await read(atom(entry({desc:"Bizi izləyin"})));
  const a = {id:"rss1",source:"Report",lang:"az",title,sourceUrl:link,publishedAt:iso(128000)};
  assert.deepEqual(Y.meqaleler(x,[{...a,source:"APA"},{...a,sourceUrl:"https://apa.az/article/"}]),[]);
  assert.deepEqual(Y.meqaleler(x,[a]),[{...a,video:true}]);
  const linked = await read(atom(entry()));
  for (const wrong of [{...a,category:"dunya"},{...a,title:"Şəkidə yeni məktəb açıldı"},{...a,publishedAt:""}])
    assert.deepEqual(Y.meqaleler(linked,[wrong]),[]);
  assert.deepEqual(Y.meqaleler([{...linked[0],sayt:"https://x.test/"}]),[]);
  assert.deepEqual(Y.meqaleler([{...linked[0],url:link+"media.mp4"}]),[]);
});

test("regional TV-nin @hesabı yalnız öz RSS keçidindən həll olunur, ID keşdə qalır",async()=>{
  const urls = [];
  const f = async u=>{
    urls.push(u);
    return new Response(u.endsWith(ntv.kanal)?page:atom(entry({title:"Naxçıvanda yeni məktəb binası açıldı"})));
  };
  for (let i=0;i<2;i++) {
    const [x]=await Y.oxu(ntv,{f,now:now+i*30000});
    assert.equal(x.source,"Naxçıvan TV");
    assert.equal(x.meqale,undefined);
  }
  assert.deepEqual(urls,["https://www.youtube.com/"+ntv.kanal,...Array(2).fill("https://www.youtube.com/feeds/videos.xml?channel_id="+id)]);
  assert.deepEqual(await read('<body>"browseId":"'+id+'"</body>',ntv),[]);
});

test("giriş, limit, yad yönləndirmə, ölçü və ləğv halında başqa sorğu getmir",async()=>{
  for (const [status,reason] of [[401,"icaze"],[403,"icaze"],[429,"limit"],[502,"xeta"],[302,"xeta"],[200,"xeta"]]) {
    let n=0;
    const h=[];
    const f=async()=>{n++; return new Response("",{status,headers:{location:"https://example.org/@naxcivan","content-length":"4000000"}});};
    assert.deepEqual(await Y.oxu(ntv,{now,f,hal:s=>h.push(s)}),[]);
    assert.equal(n,1);
    assert.deepEqual(h,[reason]);
  }
  let n=0;
  const f=async()=>{n++;return new Response(atom(entry()));};
  assert.deepEqual(await Y.oxu({...report,kanal:"@yad"},{now,f}),[]);
  assert.deepEqual(await Y.oxu(report,{now,f,signal:AbortSignal.abort()}),[]);
  assert.equal(n,0);
});

test("TV lenti 404 olanda yalnız həmin kanalın vaxtı təsdiqlənən kartı götürülür",async()=>{
  const card = rel=>JSON.stringify({lockupViewModel:{
    lockupMetadataViewModel:{title:{content:title}},accessibilityLabel:rel,contentId:vid,contentType:"LOCKUP_CONTENT_TYPE_VIDEO"
  }});
  const fetch = rel=>async url=>{
    if (url.endsWith(ntv.kanal)) return new Response(page);
    if (url.includes("/feeds/")) return new Response("",{status:404});
    return new Response(page+card(rel),{headers:{date:new Date(now-5000).toUTCString()}});
  };
  const [x]=await Y.oxu(ntv,{now,f:fetch("2 minutes ago")});
  assert.equal(x.publishedAt,iso(185000));
  for (const rel of ["9 minutes ago","1 day ago",""]) assert.deepEqual(await Y.oxu(ntv,{now,f:fetch(rel)}),[]);
});

test("Atom lentinin UC prefikssiz yazılışı yalnız eyni kanal nömrəsinə uyğundur",async()=>{
  assert.equal((await read(atom(entry({ch:id.slice(2)}),id.slice(2)))).length,1);
  assert.deepEqual(await read(atom(entry({ch:id.slice(3)}),id.slice(2))),[]);
});

const apiEnv={YOUTUBE_CLIENT_ID:"id",YOUTUBE_CLIENT_SECRET:"test-value",YOUTUBE_REFRESH_TOKEN:"test-refresh"};
const scope="https://www.googleapis.com/auth/youtube.readonly";
const sample={snippet:{channelId:id,videoOwnerChannelId:id,playlistId:"UU"+id.slice(2),title,description:link,resourceId:{videoId:vid}},
  contentDetails:{videoPublishedAt:iso(40000),videoId:vid},status:{privacyStatus:"public"}};
test("Rəsmi YouTube ehtiyatı yalnız açıq videoları oxuyur, limit, ünvan və vaxt qorunur",async()=>{
  const calls=[],codes=[],signal=new AbortController().signal;
  const f=async(u,o)=>{
    calls.push({u,o});
    if (u.startsWith("https://oauth2."))return Response.json({access_token:"sample",scope});
    return Response.json({items:[sample,{...sample,snippet:{...sample.snippet,channelId:"other"}},
      {...sample,status:{privacyStatus:"private"}},{...sample,contentDetails:{videoPublishedAt:iso(610000),videoId:vid}},
      {...sample,snippet:{...sample.snippet,videoOwnerChannelId:"other"}}]});
  };
  const back=Y.ehtiyat({env:apiEnv,f}), run=(ms,r=report)=>back([r],{now:now+ms,signal,hal:k=>codes.push(k)});
  assert.deepEqual(await run(0,{...report}),[]);
  assert.equal(calls.length,0);
  const list=await run(0);
  assert.equal(list.length,1);
  assert.equal(list[0].publishedAt,iso(40000));
  assert.equal(list[0].meqale,link);
  assert.equal(list[0].url,undefined);
  assert.deepEqual(await run(119999),[]);
  assert.equal(calls.length,2);
  await run(120000);
  assert.equal(calls.length,3);
  assert.equal(calls[0].u,"https://oauth2.googleapis.com/token");
  for(const {u,o} of calls.slice(1)){
    const url=new URL(u);
    assert.equal(url.origin+url.pathname,"https://www.googleapis.com/youtube/v3/playlistItems");
    assert.equal(url.searchParams.get("playlistId"),sample.snippet.playlistId);
    assert.ok(!u.includes("sample")&&!u.includes(apiEnv.YOUTUBE_CLIENT_SECRET));
    assert.equal(o.redirect,"error");
    assert.equal(o.headers.authorization,"Bearer sample");
  }
  assert.deepEqual(codes,["ok","ok"]);
});
test("YouTube oxuma icazəsi yoxdursa və ya sorğu həddi dolubsa təkrar API çağırışı yoxdur",async()=>{
  for (const granted of [false,true]){
    let n=0;
    const codes=[];
    const back=Y.ehtiyat({env:apiEnv,f:async u=>{
      n++;
      return u.includes("oauth2.")?Response.json({access_token:"demo",scope:granted?scope:scope.replace("readonly","upload")}):new Response("",{status:429});
    }});
    for(const ms of [0,300000])assert.deepEqual(await back([report],{now:now+ms,signal:new AbortController().signal,hal:k=>codes.push(k)}),[]);
    assert.equal(n,granted?2:1);
    assert.deepEqual(codes,[granted?"http_429":"icaze"]);
  }
});

test("İctimai YouTube səhifəsindən təsdiqlənən kanal nömrəsi texniki xətada rəsmi ehtiyatla işləyir",async()=>{
  const calls=[];
  const f=async url=>{
    calls.push(url);
    if (url.endsWith(ntv.kanal)) return new Response(page);
    if (url.includes("/feeds/")) return new Response("",{status:503});
    if (url.startsWith("https://oauth2.")) return Response.json({access_token:"sample",scope});
    return Response.json({items:[]});
  };
  await Y.oxu(ntv,{now,f});
  let selected;
  const api=Y.ehtiyat({env:apiEnv,f});
  const opts={now,teze:new Set([ntv.ad]),hal:(k,m)=>selected=m,signal:new AbortController().signal};
  await api([report,ntv],opts);
  assert.equal(selected,ntv);
  assert.equal(new URL(calls.at(-1)).searchParams.get("playlistId"),"UU"+id.slice(2));
  const n=calls.length;
  await api([ntv],{...opts,now:now+13*3600000});
  assert.equal(calls.length,n);
});

test("404-dən sonra eyni kanalın yükləmələr siyahısı yoxlanır, yad kanal keçmir",async()=>{
  const pid="UU"+id.slice(2);
  for (const [head,len] of [["<yt:playlistId>"+pid+"</yt:playlistId>",1],
    ["<id>yt:playlist:"+pid+"</id>",1],["<yt:playlistId>"+pid+"x</yt:playlistId>",0],
    ["<yt:channelId>yad</yt:channelId><yt:playlistId>"+pid+"</yt:playlistId>",0]]) {
    const urls=[];
    const f=async u=>{
      urls.push(u);
      if (urls.length===1) return new Response("",{status:404});
      return new Response("<feed>"+head+entry()+entry({ch:"yad",vid:"Zbcd_eF-g12"})+"</feed>");
    };
    assert.deepEqual(await Y.oxu(report,{now,f}),[]);
    assert.equal((await Y.oxu(report,{now:now+30000,f})).length,len);
    assert.equal(urls.length,2);
    assert.equal(new URL(urls[1]).searchParams.get("playlist_id"),pid);
  }
});
test("503 olanda eyni dövrə kanalın açıq video səhifəsindən dəqiqəsi bilinən təzə kartı götürür",async()=>{
  const card = rel=>JSON.stringify({lockupViewModel:{
    lockupMetadataViewModel:{title:{content:title}},accessibilityLabel:rel,contentId:vid,contentType:"LOCKUP_CONTENT_TYPE_VIDEO"
  }});
  const urls=[];
  const f=async u=>{
    urls.push(u);
    if (String(u).includes("/feeds/")) return new Response("",{status:503});
    return new Response(page+card("2 minutes ago"),{headers:{date:new Date(now-5000).toUTCString()}});
  };
  const [x]=await Y.oxu(report,{now,f});
  assert.equal(urls.length,2);
  assert.match(urls[1],/\/channel\/UCPSpgPJwGhr5uB0Uui8Lj8g\/videos$/);
  assert.equal(x.publishedAt,iso(185000));
  const codes=[];
  await Y.oxu(report,{now,f:async()=>new Response("",{status:503,headers:{"retry-after":"300"}}),hal:k=>codes.push(k)});
  assert.deepEqual(codes,["limit"]);
});

test("İşləməyən @ad yalnız 404 cavabından sonra rəsmi forHandle ilə yoxlanır və təkrar soruşulmur",async()=>{
  for(const [status,ad,ok] of [[404,ntv.kanal,true],[404,"@wrong",false],[403,ntv.kanal,false],[429,ntv.kanal,false]]) {
    const calls=[],codes=[];
    const f=async(url,opt)=>{
      calls.push(url);
      const u=new URL(url);
      if (url.endsWith(ntv.kanal)) return new Response("",{status});
      if (u.hostname==="oauth2.googleapis.com") return Response.json({access_token:"test",scope});
      if (url.includes("/feeds/")) return new Response(atom(entry()));
      assert.equal(opt.redirect,"error");
      if (u.searchParams.has("forHandle")) {
        assert.equal(u.searchParams.get("forHandle"),ntv.kanal);
        return Response.json({items:[{id,snippet:{customUrl:ad}}]});
      }
      if (u.pathname.endsWith("channels")) return Response.json({items:[{id,statistics:{videoCount:"32"}}]});
      return Response.json({items:[]});
    };
    const ehtiyat=Y.ehtiyat({izle:true,env:apiEnv,f});
    const yoxla=t=>ehtiyat([ntv],{now:t,signal:new AbortController().signal,hal:k=>codes.push(k)});
    await Y.oxu(ntv,{now,f});
    await yoxla(now);
    await yoxla(now+30000);
    assert.equal(calls.filter(s=>s.includes("forHandle=")).length,status===404?1:0);
    assert.equal(codes.includes("ad_ok"),ok);
    if (ok) {
      await Y.oxu(ntv,{now:now+60000,f});
      assert.ok(calls.at(-1).endsWith("channel_id="+id));
    } else assert.ok(!calls.some(s=>s.includes("playlistItems")));
  }
});

test("404 verən iki lent fasilədən sonra bərpa olunur, başqa kanalın növbəsi açıqdır",async()=>{
  let n=0,sonra;
  const f=async()=>++n<=2 ? new Response("",{status:404}) : new Response(atom(entry()));
  const run=dt=>Y.oxu(report,{f,now:now+dt,hal:(code,s,t)=>{sonra=t;}});
  await run(0);await run(30000);
  assert.equal(sonra,now+330000);
  await run(329999);
  assert.equal(n,2);
  await run(330000);
  assert.equal(n,3);
  assert.equal(sonra,undefined);
  await run(360000);
  assert.equal(n,4);
});
test("YouTube ehtiyat sorğusu 429 fasiləsinin sonunu gözləyir, 404 boş uğur sayılmır",async()=>{
  let n=0;
  const codes=[];
  const back=Y.ehtiyat({env:apiEnv,f:async u=>{
    if (u.includes("oauth2.")) return Response.json({access_token:"demo",scope});
    n++;
    if(n===1)return new Response("",{status:429,headers:{"retry-after":"1200"}});
    if(n===2)return new Response("",{status:404});
    return Response.json({items:[]});
  }});
  for(const ms of [0,900000,1199999,1200000,1320000])
    await back([report],{now:now+ms,signal:new AbortController().signal,hal:k=>codes.push(k)});
  assert.deepEqual(codes,["http_429","playlist_404","ok"]);
  assert.equal(n,3);
});

test("YouTube dövrəsinin bitməsi bütün kanallara 15 dəqiqəlik fasilə qoymur",async()=>{
  const ac=new AbortController(), codes=[];
  let ilk=true;
  const back=Y.ehtiyat({izle:true,env:apiEnv,f:async u=>{
    if (ilk) {ilk=false;ac.abort();throw ac.signal.reason;}
    if (u.startsWith("https://oauth2.")) return Response.json({access_token:"demo",scope});
    return Response.json({items:u.includes("playlistItems")?[sample]:[]});
  }});
  const run=(ms,signal)=>back([report],{now:now+ms,signal,hal:k=>codes.push(k)});
  assert.deepEqual(await run(0,ac.signal),[]);
  assert.deepEqual(await run(28000,new AbortController().signal),[]);
  assert.equal((await run(30000,new AbortController().signal)).length,1);
  assert.deepEqual(codes,["vaxt","ok"]);
});
