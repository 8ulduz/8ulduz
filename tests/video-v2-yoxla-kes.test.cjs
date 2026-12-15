"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"), os = require("node:os"), path = require("node:path");
const Y = require("../.github/scripts/v2/yoxla.cjs");
const VS = require("../.github/scripts/video-ssenari.cjs");

function sinaq(t, cavablar) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "v2-yoxla-"));
  t.after(() => fs.rmSync(dir, { recursive:true, force:true }));
  const env = { GEMINI_SAY_FAYL:path.join(dir,"gemini.json"), GEMINI_API_KEY:"test" };
  let say = 0;
  const f = async url => {
    if (url.includes("models?")) return {ok:true,json:async()=>({models:[]})};
    const text = JSON.stringify(cavablar[say++]);
    return {ok:true,status:200,json:async()=>({candidates:[{content:{parts:[{text}]}}]})};
  };
  return {
    say: () => say,
    sor: prompt => Y.sorgu(prompt,[],{env,fetch:f}),
    kohne: prompt => VS.gemini([{text:prompt}],"test",f,()=>{},env,{kes:true}),
  };
}

test("köhnə uğursuz son yoxlama atlanır, yalnız hər iki şərt yerinə yetikdə cavab saxlanır", async t => {
  const cavablar = [{yad:false,blok:false}, {yad:true,blok:true}, {yad:false}, {yad:false,blok:true}];
  const s = sinaq(t,cavablar);
  await s.kohne(Y.ORTUK_YOXLA);
  for (const c of cavablar.slice(1)) assert.deepEqual(await s.sor(Y.ORTUK_YOXLA),c);
  assert.deepEqual(await s.sor(Y.ORTUK_YOXLA),cavablar.at(-1));
  assert.equal(s.say(),4);
});

test("koordinat xətası təkrar yoxlanır, təhlükəsizlik rəddi saxlanır", async t => {
  const prompt = Y.PROMPT + "Xəbər";
  const sehv = {red:"",ortuk:[{tip:"loqo",qutu:[0.9,0,0.2,0.1]}]};
  const s = sinaq(t,[sehv,{red:"naməlum"},{red:"usaq"}]);
  assert.ok(Y.tehlukesizlikOxu(await s.sor(prompt)).ortukXeta);
  assert.equal(Y.tehlukesizlikOxu(await s.sor(prompt)).ok,false);
  for (let i=0;i<2;i++) assert.deepEqual(await s.sor(prompt),{red:"usaq"});
  assert.equal(s.say(),3);
});

const basliq = "Bakıda yeni körpü istifadəyə verildi";
test("mənbə ilə təsdiqlənən düzəliş keşdə qalır", async t => {
  const prompt = Y.YOXLA + JSON.stringify({basliq:"",menbe:basliq,tercume:false});
  const duz = {uygun:false,duzelis:basliq,esas:"yeni körpü"};
  const s = sinaq(t,[{uygun:true},{...duz,duzelis:"Bakıda 8 körpü istifadəyə verildi"},duz]);
  await s.sor(prompt);
  await s.sor(prompt);
  for (let i=0;i<2;i++) assert.deepEqual(await s.sor(prompt),duz);
  assert.equal(s.say(),3);
});

test("tərcümə tələb olunanda təkcə düzgün başlıq kifayət etmir", async t => {
  const prompt = Y.YOXLA + JSON.stringify({basliq,tercume:true,vaxtlar:"[0.0-2.0] The bridge opened."});
  const duz = {uygun:true,altyazi:[{b:0,s:2,m:"Körpü açıldı."}]};
  const s = sinaq(t,[{uygun:true}, {uygun:true,altyazi:[{b:2,s:1,m:"Mətn"}]},duz]);
  await s.sor(prompt);
  await s.sor(prompt);
  for (let i=0;i<2;i++) assert.deepEqual(await s.sor(prompt),duz);
  assert.equal(s.say(),3);
});

test("canlı montaj ilk 503 cavabında eyni modeli gözləmir, digər pulsuz modeli sınayır",async()=>{
  const calls=[];
  const f=async u=>{
    if(u.includes("models?"))return Response.json({models:["gemini-3-flash","gemini-3-flash-lite"].map(name=>({name,supportedGenerationMethods:["generateContent"]}))});
    calls.push(u);
    if(calls.length===1)return Response.json({}, {status:503});
    return Response.json({candidates:[{content:{parts:[{text:'{"yad":false,"blok":true}'}]}}]});
  };
  const r=await Y.sorgu(Y.ORTUK_YOXLA,[],{env:{GEMINI_API_KEY:"test",VIDEO_GEMINI_WAIT_MS:"0"},fetch:f});
  assert.equal(r.blok,true);
  assert.equal(calls.length,2);
  assert.match(calls[0],/flash-lite:/);
  assert.match(calls[1],/flash:/);
});
