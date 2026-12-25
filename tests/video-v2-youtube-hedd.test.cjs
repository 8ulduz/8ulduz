"use strict";
// YouTube kanalının gündəlik həddi dolanda hər videoda boş cəhd edilmir,
// digər hesablar davam edir, səbəb jurnalda itmir.
const test = require("node:test"), assert = require("node:assert/strict");
const P = require("../.github/scripts/v2/paylas.cjs");
const D = require("../.github/scripts/v2/demon.cjs");
const R = require("../.github/scripts/v2/ritm.cjs");
const H = require("../.github/scripts/v2/hal.cjs");
const env = {YOUTUBE_CLIENT_ID:"id",YOUTUBE_CLIENT_SECRET:"s",YOUTUBE_REFRESH_TOKEN:"r"};
const x = {id:"sahib-1",sahib:true,title:"Bakıda körpü istifadəyə verildi",duration:10,url:"https://video.twimg.com/video.mp4"};
const now = Date.parse("2026-12-22T18:00:00Z"), DEQ = 60000;

function saxta(reason) {
  const say = {fayl:0};
  const f = async (url,opt={}) => {
    url = String(url);
    if (url.includes("oauth2")) return Response.json({access_token:"t",expires_in:3600});
    if (opt.method === "PUT") { say.fayl++; return Response.json({error:{code:400,errors:[{reason}],message:"hədd"}},{status:400}); }
    if (url.includes("/upload/")) return new Response("{}",{status:200,headers:{location:"https://www.googleapis.com/upload/sessiya"}});
    return Response.json({});
  };
  return {f,say};
}
const gonder = (state,f,log) => P.paylas(__filename,x,{env,state,fetch:f,yalniz:["youtube"],log:s=>log.push(s)});

test("kanalın həddi dolanda YouTube fasiləyə keçir, qəti rədd naməlum dərc sayılmır", async t => {
  t.mock.method(Date,"now",()=>now);
  const state = H.bos(), log = [], {f,say} = saxta("uploadLimitExceeded");
  H.qeydPost(state,{id:"k",sahib:true,hash:"h"},now-23*3600e3,["youtube"]);
  state.posted[0].vaxt = {youtube:now-23*3600e3};
  const r = await gonder(state,f,log);
  assert.deepEqual([...r],[]);
  assert.deepEqual(r.tekrar,["youtube"]);
  assert.deepEqual(r.qeyriMueyyen,[]);
  assert.equal(state.fasileSon.youtube,now+65*DEQ,"ən köhnə yükləmə pəncərədən çıxanda");
  assert.ok(log.some(s=>/uploadLimitExceeded: hədd/.test(s)),log.join("\n"));
  await gonder(state,f,log);
  assert.equal(say.fayl,1,"fasilədə ikinci fayl göndərilmir");
  const az = R.plan(state,now,{}).az;
  assert.ok(az.includes("facebook") && az.includes("instagram") && !az.includes("youtube"));
});

test("hədd ən gec iki saatdan bir yoxlanır, başqa xəta fasilə yaratmır", async t => {
  t.mock.method(Date,"now",()=>now);
  const state = H.bos(), log = [];
  H.qeydPost(state,{id:"k",sahib:true,hash:"h"},now-3600e3,["youtube"]);
  state.posted[0].vaxt = {youtube:now-3600e3};
  await gonder(state,saxta("uploadLimitExceeded").f,log);
  assert.equal(state.fasileSon.youtube,now+120*DEQ);
  const basqa = H.bos(), r = await gonder(basqa,saxta("invalidMetadata").f,log);
  assert.equal(basqa.fasileSon?.youtube,undefined);
  assert.deepEqual(r.qeyriMueyyen,["youtube"]);
});

test("təkrarlanan skip sətirləri jurnaldan paylaşım və kvota sətirlərini sıxışdırmır", () => {
  const s = ["v2 post: youtube — uploadLimitExceeded",...Array.from({length:60},(_,i)=>"v2 skip: a"+i),"v2 kvota: 5"];
  const l = D.durumKes(s.join("\n")).trim().split("\n");
  assert.equal(l[0],s[0]);
  assert.equal(l.at(-1),"v2 kvota: 5");
  assert.equal(l.filter(a=>/skip/.test(a)).length,15);
  assert.equal(l.at(-2),"v2 skip: a59");
  assert.equal(D.durumKes(Array.from({length:60},(_,i)=>"v2 post: "+i).join("\n")).trim().split("\n").length,40);
});

test("montajın addımları vəziyyət faylında adi sətirlərin arasında itmir",()=>{
  const D=require("../.github/scripts/v2/demon.cjs");
  const s=["v2 mərhələ: xeber ffmpeg +20368 ms","v2 ölçü: xeber cem 53 s",...Array.from({length:60},(_,i)=>"v2 mix: "+i)];
  const l=D.durumKes(s.join("\n")).trim().split("\n");
  assert.deepEqual(l.slice(0,2),s.slice(0,2));
  assert.equal(l.length,42);
});
