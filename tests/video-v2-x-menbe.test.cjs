"use strict";
const test = require("node:test"), assert = require("node:assert/strict");
const fs = require("node:fs"), os = require("node:os"), path = require("node:path");
const M = require("../.github/scripts/v2/menbe.cjs");
const now = Date.parse("2026-12-14T17:30:00Z"), id = "2123456789012345678";
const title = "Bakıda metro qatarlarının hərəkəti müvəqqəti dayandırılıb";
const url = "https://x.com/Reportaj_biz/status/" + id;
const post = { id, url, text:title+" https://t.co/abc", author:{screen_name:"Reportaj_biz"},
  created_timestamp:now/1000-30, media:{videos:[{formats:[{container:"mp4",bitrate:512000,url:"https://video.twimg.com/demo.mp4"}]}]} };
const rss = { title:title+" - VİDEO", lang:"az", category:"cemiyyet", source:"Oxu.az",
  publishedAt:new Date(now-60000).toISOString(),sourceUrl:"https://oxu.az/cemiyyet/bakida-metro" };
function fixture(t, names=[], respond=()=>Response.json({results:[post]}), settings={}) {
  const root=fs.mkdtempSync(path.join(os.tmpdir(),"8u-reportaj-"));
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
  fs.mkdirSync(path.join(root,"data"));
  fs.mkdirSync(path.join(root,".github"));
  fs.writeFileSync(path.join(root,".github/x-isti-hesablar.json"),JSON.stringify({
    hesablar:names.map(a=>({a,m:"xeber"}))
  }));
  const articles=(...articles)=>fs.writeFileSync(path.join(root,"data/news.json"),JSON.stringify({articles}));
  const calls=[];
  const f=async url=>{
    calls.push(url);
    return respond(url,calls.length);
  };
  const env={VIDEO_V2_SAHIB_BUDAQ:"0", ...settings};
  const run=(delta=0)=>M.topla({root,now:now+delta,env,fetch:f});
  return {articles,calls,run};
}
test("Reportaj siqnalı yalnız eyni təzə yerli RSS ilə qəbul edilir, təkrar profil sorğusu lazım deyil",async t=>{
  const b=fixture(t);
  assert.equal((await b.run()).namized.length,0);
  b.articles(rss);
  const [x]=(await b.run(12000)).namized;
  assert.ok(M.reportajTesdiqli(x));
  assert.equal(x.sourceUrl,url);
  assert.equal(x.sayt,rss.sourceUrl);
  assert.equal(x.publishedAt,rss.publishedAt);
  assert.equal(b.calls.length,1);
  assert.match(b.calls[0],/\/Reportaj_biz\/statuses$/);
  for(const fields of [{hesab:"Other"},{id:"2123456789012345000"},{link:url+"0"},{sourceUrl:url+"0"},
    {nov:"ig"},{sayt:"https://oxu.az.example.com/post"},{_reportajTesdiq:false},{url:"https://cdninstagram.com/file.mp4"}])
    assert.equal(M.reportajTesdiqli({...x,...fields}),false);
  assert.equal((await b.run(181000)).namized.length,0);
});
test("eyni sözlü başqa şəhər, köhnə, naməlum və ya xarici mənbə, saxta host təsdiq vermir",async t=>{
  const b=fixture(t);
  for(const change of [{title:title.replace("Bakıda","Gəncədə")},{title:title+" 2 nəfər"},
    {publishedAt:new Date(now-241000).toISOString()},{publishedAt:""},{publishedAt:new Date(now+60000).toISOString()},
    {lang:"tr"},{category:"dunya"},{source:"Dəqiqləşməmiş"},{source:"Report"},
    {sourceUrl:"https://oxu.az.example.net/a"},{sourceUrl:"https://oxu.az@evil.invalid/a"},{sourceUrl:"https://oxu.az/"}]){
    b.articles({...rss,...change});
    assert.deepEqual((await b.run()).namized,[]);
  }
  b.articles(rss,{...rss,publishedAt:new Date(now-241000).toISOString()});
  assert.deepEqual((await b.run()).namized,[]);
  assert.equal(b.calls.length,1);
});
test("başqa hesabın adı və ya X status nömrəsi yerli təsdiqdən keçmir",async t=>{
  for(const change of [{url:url+"1"},{url:url.replace("Reportaj_biz","Other")},{author:{screen_name:"Other"}}]) {
    const b=fixture(t,[],()=>Response.json({results:[{...post,...change}]}));
    b.articles(rss);
    assert.deepEqual((await b.run()).namized,[]);
  }
  const other={...post,url:url.replace("Reportaj_biz","Other"),author:{screen_name:"Other"}};
  const b=fixture(t,["Other"],url=>Response.json({results:url.includes("/Other/")?[other]:[]}));
  b.articles(rss);
  const [x]=(await b.run()).namized;
  assert.equal(x.hesab,"Other");
  assert.equal(M.reportajTesdiqli(x),false);
});
test("X sorğuları növbələnir, Reportaj önə keçir, sürüşən saatlıq hədd qorunur",async t=>{
  const b=fixture(t,["One","Two","Three","Four","Five"],()=>Response.json({results:[]}),{X_ISTI_SAAT:"6"});
  await b.run();
  assert.equal(b.calls.length,3);
  assert.match(b.calls[0],/\/Reportaj_biz\//);
  await b.run(12000);
  assert.equal(new Set(b.calls).size,6);
  await b.run(40000);
  await b.run(3599999);
  assert.equal(b.calls.length,6);
  await b.run(3600000);
  assert.equal(b.calls.length,9);
  assert.match(b.calls[6],/\/Reportaj_biz\//);
});
test("429 gözləmə müddəti başa çatmadan yeni sorğu getmir, 5xx-dən sonra keşdəki təzə video qalır",async t=>{
  const b=fixture(t,[],(_,i)=>i===1 ? new Response("",{status:429,headers:{"Retry-After":"180"}}) : Response.json({results:[]}));
  await b.run(); await b.run(179000); assert.equal(b.calls.length,1);
  await b.run(180000); assert.equal(b.calls.length,2);
  const c=fixture(t,[],(_,i)=>i===1 ? Response.json({results:[post]}) : new Response("",{status:503}));
  c.articles(rss);
  for(const delta of [0,30000,120000]) assert.equal((await c.run(delta)).namized.length,1);
  assert.equal(c.calls.length,2);
  assert.equal((await c.run(200000)).namized.length,0);
});
test("Reportaj.biz X paylaşımından sabit əlaqə sətrləri ayrılır, müəllif və faktlar dəyişmir",async t=>{
  const p={...post,author:{...post.author,id:"2050157446988005376"},
    text:"🔴 "+title+"\n\nƏtraflı məlumat və bütün detallar:\n🔗 https://reportaj.biz/baki/\n━━━━━━━━━━━━━━\n🔔 Son xəbərlər | 📩 Bizimlə əlaqə"};
  const b=fixture(t,[],(_,n)=>n===1 ? new Response("",{status:404}) : Response.json({results:[p]}),{VIDEO_YERLI_AXIN:"1"});
  b.articles(rss);
  const [x]=(await b.run()).namized;
  assert.ok(M.reportajTesdiqli(x));
  assert.equal(x.text,title);
  assert.equal(x.publishedAt,rss.publishedAt);
  assert.match(b.calls[1],/\/reportaj_biz\/statuses$/);
  assert.equal((await b.run(181000)).namized.length,0);
  for(const replace of [{author:{screen_name:"Reportaj_biz",id:"21"}},{text:p.text.replace(title,title+" 2 nəfər")}]) {
    const c=fixture(t,[],()=>Response.json({results:[{...p,...replace}]}),{VIDEO_YERLI_AXIN:"1"});
    c.articles(rss);
    assert.equal((await c.run()).namized.length,0);
  }
  const d=fixture(t,[],()=>new Response("",{status:404}),{X_ISTI_SAAT:"1"});
  await d.run();
  assert.equal(d.calls.length,1);
});

test("Reportaj 500 verəndə eyni profilin ikinci yazılışı yalnız bir dəfə və fasilə yoxdursa soruşulur",async t=>{
  const p={...post,author:{...post.author,id:"2050157446988005376"}};
  const b=fixture(t,[],(_,n)=>n===1 ? new Response("",{status:500}) : Response.json({results:[p]}),{VIDEO_YERLI_AXIN:"1"});
  b.articles(rss);
  assert.ok(M.reportajTesdiqli((await b.run()).namized[0]));
  await b.run(30000);
  assert.equal(b.calls.length,3);
  assert.match(b.calls[1],/\/reportaj_biz\/statuses$/);
  assert.equal(b.calls[2],b.calls[1]);
  const c=fixture(t,[],(_,n)=>new Response("",{status:n===2?404:500}));
  await c.run(); await c.run(30000); await c.run(119999);
  assert.equal(c.calls.length,2);
  await c.run(120000);
  assert.equal(c.calls.length,3);
  const d=fixture(t,[],()=>new Response("",{status:500,headers:{"Retry-After":"240"}}));
  await d.run(); await d.run(239999);
  assert.equal(d.calls.length,1);
  const e=fixture(t,[],()=>new Response("",{status:500}),{X_ISTI_SAAT:"1"});
  await e.run(); await e.run(120000);
  assert.equal(e.calls.length,1);
});
