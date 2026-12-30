"use strict";
const test = require("node:test"), assert = require("node:assert/strict");
const Y = require("../.github/scripts/v2/yt-menbe.cjs");
const rows=Y.kanallar(), tv=rows.find(x=>x.ad==="İctimai TV"), report=rows.find(x=>x.ad==="Report");
const failed=[tv,report], other=rows.find(x=>x.ad==="Trend");
const now=Date.parse("2026-12-16T05:40:00Z");
const env={YOUTUBE_CLIENT_ID:"test-id",YOUTUBE_CLIENT_SECRET:"test-secret",YOUTUBE_REFRESH_TOKEN:"test-refresh"};
const oauth="https://oauth2.googleapis.com/token", api="https://www.googleapis.com/youtube/v3/";
const title="Bakıda yeni metro stansiyası istifadəyə verildi", videoId="Abcd_eF-g12";
const article="https://report.az/infrastruktur/bakida-yeni-metro-stansiyasi/";
const playlistId=x=>"UU"+x.kanal.slice(2);
const sample={snippet:{playlistId:playlistId(report),channelId:report.kanal,videoOwnerChannelId:report.kanal,
  title,description:article,resourceId:{videoId}},status:{privacyStatus:"public"},
  contentDetails:{videoId,videoPublishedAt:new Date(now+10000).toISOString()}};

function fixture() {
  const calls=[],counts=new Map(failed.map(m=>[m.kanal,"10"]));
  const data={items:[],block:"",status:0,handles:new Map()};
  const f=async (address,opts)=>{
    const url=new URL(address);
    calls.push({url,opts});
    if (data.handles.has(address))
      return new Response('<head><link href="/feeds/videos.xml?channel_id='+data.handles.get(address)+'"></head>');
    if (url.origin==="https://www.youtube.com") return new Response(null,{status:503});
    if (address===oauth) return Response.json({access_token:"test-token",scope:"https://www.googleapis.com/auth/youtube.readonly"});
    const endpoint=url.origin+url.pathname;
    if (endpoint===api+data.block) return new Response(null,{status:data.status});
    if (endpoint===api+"channels") return Response.json({items:Array.from(counts,([id,videoCount])=>({id,statistics:{videoCount}}))});
    if (endpoint===api+"playlistItems") return Response.json({items:data.items});
    return new Response(null,{status:404});
  };
  const back=Y.ehtiyat({env,f,izle:true});
  const read=(sec,list=failed)=>back(list,{now:now+sec*1000,signal:new AbortController().signal,
    teze:new Set([tv.ad]),hal:()=>{}});
  const requests=method=>calls.filter(c=>c.url.origin+c.url.pathname===api+method);
  return {f,calls,data,counts,read,requests};
}

test("49 nasaz kanal bir sorğuda, 50-dən artıq kanal iki qrupda yoxlanır",async()=>{
  const {f,data,counts,read,requests}=fixture();
  const group=rows.slice(0,57),ids=[];
  for (const [i,row] of group.entries()) {
    const id=/^UC[\w-]{22}$/.test(row.kanal) ? row.kanal : "UC"+String(i).padStart(22,"0");
    data.handles.set("https://www.youtube.com/"+row.kanal,id);
    counts.set(id,"10");
    ids.push(id);
    const codes=[];
    await Y.oxu(row,{f,now,hal:(k,s)=>codes.push([k,s])});
    assert.deepEqual(codes,[["xeta","kart_503"]]);
  }
  await read(0,group.slice(0,49));
  await read(29,group);
  assert.equal(requests("channels").length,1);
  await read(29.999,group); // Taymer 1 ms tez oyansa da dövrə itməsin.
  const batches=requests("channels").map(({url})=>url.searchParams.get("id").split(","));
  assert.deepEqual(batches[0].sort(),ids.slice(0,49).sort());
  assert.equal(batches.length,3);
  assert.ok(batches.every(b=>b.length<=50));
  assert.deepEqual(batches.slice(1).flat().sort(),ids.sort());
  assert.equal(requests("playlistItems").length,1);
});

test("503-dən sonra kanallar birlikdə yoxlanır, sayı artan digər kanal 30 saniyəyə oxunur",async()=>{
  const {f,calls,data,counts,read,requests}=fixture();
  for (const row of failed) {
    const result=[];
    await Y.oxu(row,{now,f,hal:(k,s)=>result.push([k,s])});
    assert.deepEqual(result,[["xeta","kart_503"]]);
  }
  assert.deepEqual(await read(0),[]);
  assert.equal(requests("channels").length,1);
  assert.equal(requests("playlistItems").length,1);
  assert.equal(requests("playlistItems")[0].url.searchParams.get("playlistId"),playlistId(tv));
  counts.set(report.kanal,"11");
  data.items=[sample];
  const list=await read(30);
  assert.equal(list.length,1);
  assert.equal(list[0].source,report.ad);
  assert.equal(list[0].title,title);
  assert.equal(list[0].publishedAt,sample.contentDetails.videoPublishedAt);
  assert.equal(list[0].meqale,article);
  assert.equal(list[0].url,undefined);
  assert.equal(requests("playlistItems")[1].url.searchParams.get("playlistId"),playlistId(report));
  data.items=[];
  for (const n of [60,90,120]) assert.deepEqual(await read(n),[]);
  assert.equal(requests("playlistItems").length,2);
  await read(150);
  assert.equal(requests("playlistItems").length,3);
  assert.equal(requests("channels").length,6);
  for (const {url} of requests("channels")) {
    const q=url.searchParams;
    assert.equal(q.get("part"),"statistics");
    assert.equal(q.get("maxResults"),"50");
    assert.equal(q.get("fields"),"items(id,statistics/videoCount)");
    assert.deepEqual(q.get("id").split(",").sort(),failed.map(x=>x.kanal).sort());
  }
  assert.equal(calls.filter(c=>c.url.href===oauth).length,1);
  // Hər nasaz kanal Atom 503-dən sonra bir dəfə video səhifəsini də soruşur.
  assert.equal(calls.length,2+2+1+6+3);
  for (const {url,opts} of [...requests("channels"),...requests("playlistItems")]) {
    assert.equal(opts.redirect,"error");
    assert.equal(opts.headers.authorization,"Bearer test-token");
    assert.doesNotMatch(url.href,/test-token|test-secret|test-refresh/);
  }
});

test("Kənar kanal və çatışmayan say yeni yükləmə sayılmır",async()=>{
  const {calls,counts,read,requests}=fixture();
  const fake={...report,kanal:other.kanal};
  assert.deepEqual(await read(0,[fake,{...tv}]),[]);
  assert.equal(calls.length,0);
  counts.set(other.kanal,"25");
  counts.set(report.kanal,undefined);
  await read(0,[...failed,fake]);
  counts.set(other.kanal,"26");
  counts.set(report.kanal,"10");
  await read(30,[...failed,fake]);
  counts.set(report.kanal,"9");
  await read(60);
  assert.equal(requests("channels").length,3);
  for (const {url} of requests("channels"))
    assert.ok(!url.searchParams.get("id").split(",").includes(other.kanal));
  assert.equal(requests("playlistItems").length,1);
});

test("Say artımı özü xəbər deyil, gizli, yad və köhnə videolar yenə keçmir",async()=>{
  const {counts,data,read,requests}=fixture();
  await read(0);
  counts.set(report.kanal,"11");
  data.items=[
    {...sample,status:{privacyStatus:"private"}},
    {...sample,snippet:{...sample.snippet,videoOwnerChannelId:other.kanal}},
    {...sample,snippet:{...sample.snippet,playlistId:playlistId(other)}},
    {...sample,contentDetails:{videoId,videoPublishedAt:new Date(now-360000).toISOString()}}
  ];
  assert.deepEqual(await read(30),[]);
  assert.equal(requests("playlistItems").length,2);
});

test("403 və ya 429 cavabından sonra say və yükləmə sorğuları dayandırılır",async()=>{
  for (const status of [403,429]) for (const block of ["channels","playlistItems"]) {
    const {calls,data,read,requests}=fixture();
    Object.assign(data,{status,block});
    assert.deepEqual(await read(0),[]);
    assert.equal(requests(block).length,1);
    if (block==="channels") assert.equal(requests("playlistItems").length,0);
    const n=calls.length;
    for (const s of [30,120,1800]) assert.deepEqual(await read(s),[]);
    assert.equal(calls.length,n);
  }
});
