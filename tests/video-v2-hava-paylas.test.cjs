"use strict";
const test = require("node:test"), assert = require("node:assert/strict");
const script = n => require("../.github/scripts/"+n+".cjs");
const P = script("v2/paylas"), H = script("v2/hava"), Son = script("v2/son-kadr");
const V = script("sosial-video"), VH = script("video-hava");
const deps = {env:{VIDEO_V2_CANLI:"1"}, log:()=>{}, yalniz:["facebook","instagram"], fetch:async()=>{ throw Error("oflayn"); }};
const url = "https://video.twimg.com/video.mp4";
function buraxilis() {
  const day = "2026-11-25", now = Date.parse("2026-11-24T16:45:00Z");
  const app = script("topics").loadApp(require("node:path").resolve(__dirname,".."));
  const rows = VH.parse(require("./fixtures/video-hava.json").response,VH.cities(app),day).rows;
  const p = VH.plan(rows,day,{now});
  return {...p,...VH.policyRow(p),text:VH.storyFields(p).text,summary:p.text,nov:"hava",m:"hava",_az:true,own:true,proqnoz:day,duration:40};
}
function metaSinaq(t) {
  const list = [];
  t.mock.method(V,"networks",()=>deps.yalniz.map(name=>({
    name,prepare:async()=>true,post:async m=>{ list.push(m); return {ok:true,id:name}; }
  })));
  return list;
}

test("öz hava videosu URL-siz gedir, dörd hesabın hər birinin mətnində kredit bir dəfə qalır",async t=>{
  const x = buraxilis(), posted = metaSinaq(t);
  t.mock.method(H,"ozumuz",v=>v===x);
  Son.qeyd(x,__filename);
  const r = await P.paylas(__filename,x,deps);
  assert.deepEqual(r.map(p=>p.net).sort(),deps.yalniz);
  const m = P.metaOf(x);
  for (const data of [m,...posted]) {
    assert.equal(data.kind,"hava");
    assert.equal(data.tur,"hava");
    assert.equal(data.category,"hava");
    assert.equal(data.source,"8ULDUZ");
    assert.equal(data.sourceUrl,VH.LINK);
    assert.equal(data.day,x.day);
    assert.equal(data.publishedAt,x.publishedAt);
  }
  for (const caption of [V.fbText(posted[0]),V.igText(posted[1]),script("youtube").descriptionOf(m),script("tiktok").caption(m)]) {
    assert.ok(caption.includes(x.title));
    assert.equal(caption.match(/Open-Meteo\.com/g)?.length,1);
    assert.match(caption,/CC BY 4\.0/);
    assert.match(caption,/#havaproqnozu/);
  }
});

test("xarici proqnoz, saxta nüsxə və dəyişmiş fayl etibarlı video ünvanı ilə də keçmir",async t=>{
  const x = {...buraxilis(),url}, posted = metaSinaq(t);
  t.mock.method(H,"ozumuz",v=>v===x);
  Son.qeyd(x,__filename);
  for(const y of [{...x},{id:"x-2",nov:"tg",title:"Sabahın havası açıqlandı",url}]) {
    Son.qeyd(y,__filename);
    assert.deepEqual(await P.paylas(__filename,y,deps),[]);
  }
  assert.deepEqual(await P.paylas(require.resolve("./fixtures/video-hava.json"),x,{...deps,env:{}}),[]);
  assert.deepEqual(posted,[]);
});

test("sahibin göndərdiyi hava xəbəri adi sahib videosu kimi keçir",async t=>{
  const x = {id:"sahib-1",sahib:true,title:"Sabahın havası açıqlandı",url,duration:12}, posted = metaSinaq(t);
  Son.qeyd(x,__filename);
  assert.equal((await P.paylas(__filename,x,deps)).length,2);
  assert.equal(posted[0].sahib,1);
  assert.equal(posted[0].tur,"xeber");
});
