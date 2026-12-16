"use strict";
const {test} = require("node:test");
const assert = require("node:assert/strict");
const FB = require("../.github/scripts/v2/fb-menbe.cjs");
const VK = require("../.github/scripts/video-kanal.cjs");
const now = Date.parse("2026-12-16T05:12:44Z");
const env = {FB_PAGE_TOKEN:"yalniz-sinaq-acari"};
const apa = FB.kanallar().find(m=>m.ad==="APA");
const page = {id:"123456789",website:"https://www.apa.az",name:"APA",username:"apaXeber"};
const title = "Bakıda yeni metro stansiyasının girişləri açıldı";
const clip = {id:"987654321",title,from:{id:page.id},created_time:new Date(now-45000).toISOString(),
  published:true,is_crosspost_video:false,source:"https://video.xx.fbcdn.net/o1/12345678.mp4?oe=abba"};
const cavab = (data,props={})=>Response.json({...page,videos:{data},...props});
const run = (fn,opts={})=>FB.oxu(apa,{env,now,f:fn,...opts});

test("Facebook siyahısı yalnız icazəli yerli saytların öz hesablarını saxlayır",()=>{
  const rows=FB.kanallar();
  assert.ok(rows.length>10);
  assert.equal(new Set(rows.map(r=>r.kanal.toLowerCase())).size,rows.length);
  assert.equal(new Set(rows.map(r=>r.ad)).size,rows.length);
  for (const row of rows) {
    const site=new URL(row.sayt);
    assert.equal(site.protocol,"https:");
    assert.ok(VK.qayda().azSources[row.ad].includes(site.hostname.replace(/^www\./,"")));
    assert.equal(VK.muxalifet(row.kanal),"");
  }
});
test("Təzə orijinal videonun müəllifi, səhifəsi və faylı yoxlanır, açar yalnız Graph başlığındadır",async()=>{
  const calls=[],hal=[];
  const [x]=await run(async (url,opt)=>{calls.push({url,opt});return cavab([clip]);},
    {hal:v=>hal.push(v),env:{...env,FB_GRAPH_VERSION:"//example.com"}});
  assert.deepEqual(hal,["ok"]);
  assert.equal(calls.length,1);
  const [{url,opt}]=calls;
  const u=new URL(url);
  assert.equal(u.origin,"https://graph.facebook.com");
  assert.equal(u.pathname,"/v27.0/apaxeber");
  assert.ok(u.searchParams.get("fields").includes("since("+(now/1000-240)+")"));
  assert.ok(!url.includes(env.FB_PAGE_TOKEN));
  assert.equal(opt.headers.Authorization,"Bearer "+env.FB_PAGE_TOKEN);
  assert.equal(opt.redirect,"error");
  assert.equal(x.nov,"fb");
  assert.equal(x.url,clip.source);
  assert.equal(x.title,title);
  assert.equal(x.publishedAt,clip.created_time);
  assert.ok(FB.tesdiqli(x));
  assert.ok(!JSON.stringify(x).includes(env.FB_PAGE_TOKEN));
  for (const bad of [{source:"Report"},{kanal:"foo"},{sayt:"https://apa.az.evil.example/"},{link:"https://example.com/"},
    {id:"fb-100000"},{url:clip.source.replace("fbcdn.net","fbcdn.net.evil.test")},{sahib:true}])
    assert.equal(FB.tesdiqli({...x,...bad}),false);
});
test("Graph fayl verməyəndə eyni nəşrin xəbər səhifəsi ümumi sayt yoxlamasına gedir",async()=>{
  const meqale="https://apa.az/az/hadise/metro-310203";
  const items=await run(async()=>cavab([{...clip,source:undefined,description:"Ətraflı "+meqale}]));
  assert.equal(items[0].url,undefined);
  assert.equal(FB.tesdiqli(items[0]),false);
  const [a]=FB.meqaleler(items);
  assert.equal(a.sourceUrl,meqale);
  assert.equal(a.source,"APA");
  assert.equal(a.lang,"az");
  assert.equal(a.video,true);
  assert.equal(a.publishedAt,clip.created_time);
  for (const u of ["https://apa.az.evil.test/2","https://apa.az:4040/az/2","https://apa.az@evil.test/2",
    "https://report.az/az/2","https://apa.az/","https://apa.az/x?access_token=abc"]) {
    assert.deepEqual(FB.meqaleler(await run(async()=>cavab([{...clip,source:null,description:u}]))),[]);
    assert.deepEqual(FB.meqaleler([{...items[0],meqale:u}]),[]);
  }
});
test("Təkcə video adı ilə eyni nəşrin eyni xəbərinə baxılır, ən erkən tarix saxlanır",async()=>{
  const items=await run(async()=>cavab([{...clip,source:null}]));
  assert.equal(items.length,1);
  assert.equal(FB.tesdiqli(items[0]),false);
  const a={id:"apa7",lang:"az",source:"APA",title,sourceUrl:"https://apa.az/az/hadise/metro",
    publishedAt:new Date(now-310000).toISOString()};
  for (const bad of [{category:"dunya"},{source:"Report"},{title:"Sumqayıtda karvan körpüsü açılıb"},
    {sourceUrl:"https://example.com/metro"}]) assert.deepEqual(FB.meqaleler(items,[{...a,...bad}]),[]);
  assert.deepEqual(FB.meqaleler(items,[a]),[{...a,video:true}]);
  assert.equal(FB.meqaleler(items,[{...a,publishedAt:new Date(now).toISOString()}])[0].publishedAt,clip.created_time);
});
test("Bağlı, xarici, təkrar yüklənmiş və vaxtı keçən video namizəd olmur",async()=>{
  for (const bad of [{username:"saxta"},{website:"https://apa.az.example.com"},{name:"Meydan TV"},{id:"22222222"}])
    assert.deepEqual(await run(async()=>cavab([clip],bad)),[]);
  for (const bad of [{from:undefined},{published:false},{published:undefined},{is_crosspost_video:true},
    {created_time:new Date(now-240001).toISOString()},{created_time:new Date(now+1).toISOString()},
    {title:"İstanbulda metroya yeni girişlər açıldı"},{title:"Sabah Bakıda hava proqnozu açıqlandı"},
    {description:"Mənbə: Meydan TV"},{source:"https://evil.fbcdn.net.test/a.mp4"},
    {source:"https://video.xx.fbcdn.net/preview.jpg"},{source:clip.source+"&access_token=abc"},
    {source:"https://example.com@video.xx.fbcdn.net/promo.mp4"},{source:clip.source+"&a="+env.FB_PAGE_TOKEN}])
    assert.deepEqual(await run(async()=>cavab([{...clip,...bad}])),[],JSON.stringify(bad));
});
test("İcazəsiz və həddə çatmış açar başqa səhifələrdə təkrar soruşulmur, xəta mətni kənara çıxmır",async()=>{
  for(const [status,code,wait,kod] of [[403,10,3600e3,"icaze"],[400,200,3600e3,"icaze"],[429,4,1200e3,"limit"]]) {
    let calls=0;const hal=[];
    const f=async()=>{calls++;return Response.json({error:{code,message:env.FB_PAGE_TOKEN}},{status});};
    for (const dt of [0,60001,wait-1,wait])
      await FB.oxu(dt?FB.kanallar()[0]:apa,{f,env,now:now+dt,hal:v=>hal.push(v)});
    assert.equal(calls,2);
    assert.deepEqual(hal,[kod,"gozle","gozle",kod]);
  }
});
test("Açarsız, kənar və ya dayandırılmış sorğu açılmır, eyni vaxtda bir oxunuş var",async()=>{
  let n=0;
  const f=async()=>{n++;return cavab([clip]);};
  await run(f,{env:{}});
  await run(f,{signal:AbortSignal.abort()});
  await FB.oxu({...apa,kanal:"fakePage"},{f,now,env});
  assert.equal(n,0);
  await Promise.all([run(f),run(f),run(f,{now:now+30000})]);
  assert.equal(n,1);
  await run(f,{now:now+60000});
  assert.equal(n,2);
});
test("Graph 100 cavabından sonra yalnız növbəti dəqiqədə xəbər səhifəsi axtarılır",async()=>{
  const hal=[],fields=[],meqale="https://apa.az/az/hadise/metro-310203";
  const v={...clip,title:undefined,published:undefined,description:title+" "+meqale};
  const f=async(url)=>{
    fields.push(new URL(url).searchParams.get("fields"));
    if (fields.length===1) return Response.json({error:{code:100,message:"Unknown field "+env.FB_PAGE_TOKEN}},{status:400});
    return cavab([v,{...v,from:null},{...v,from:{id:"4444444"}},{...v,published:false},{...v,is_crosspost_video:true}]);
  };
  const get=dt=>run(f,{now:now+dt,hal:k=>hal.push(k)});
  await get(0); await get(59999);
  assert.equal(fields.length,1);
  const items=await get(60000);
  assert.deepEqual(hal,["graph_100","gozle","meta"]);
  assert.equal(fields.length,2);
  assert.match(fields[0],/,source}/);
  assert.doesNotMatch(fields[1],/source|is_crosspost_video|published|title/);
  assert.equal(items.length,1);
  assert.equal(items[0].url,undefined);
  assert.equal(FB.tesdiqli(items[0]),false);
  assert.equal(FB.meqaleler(items)[0].sourceUrl,meqale);
});
test("İcazə, açar və Meta həddi xətası sadələşdirilmiş sorğuya keçmir",async()=>{
  for (const [status,error,kod] of [[400,{code:190},"icaze"],[400,{code:100,error_subcode:33},"icaze"],
    [400,{code:100,message:"Missing permission"},"icaze"],[403,{code:100},"icaze"],[429,{code:100},"limit"]]) {
    const hal=[],fields=[];
    const f=async url=>{fields.push(new URL(url).searchParams.get("fields"));return Response.json({error},{status});};
    for (const dt of [0,60000,3600000]) await run(f,{now:now+dt,hal:k=>hal.push(k)});
    assert.deepEqual(hal,[kod,"gozle",kod]);
    assert.equal(fields.length,2);
    assert.ok(fields.every(s=>s.includes(",source}")));
  }
});
test("Xəta yalnız etibarlı Graph və HTTP kodu və ya növü ilə ölçülür",async()=>{
  const secret=env.FB_PAGE_TOKEN;
  for (const [f,kod] of [
    [async()=>Response.json({error:{code:803,message:secret}},{status:400}),"graph_803"],
    [async()=>Response.json({error:{code:secret,message:secret}},{status:400}),"http_400"],
    [async()=>new Response(secret,{status:503}),"http_503"],
    [async()=>new Response(secret),"format"],
    [async()=>new Response(secret,{status:302}),"yon"],
    [async()=>{throw Error(secret);},"sebeke"]
  ]) {
    const hal=[];
    assert.deepEqual(await run(f,{hal:k=>hal.push(k)}),[]);
    assert.deepEqual(hal,[kod]);
  }
});
