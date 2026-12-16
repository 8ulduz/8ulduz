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

const hisseler=[{b:0.052,s:2.668,m:"The bridge has opened."},{b:2.7,s:5.332,m:"It has 4 lanes."}];
const ehtiyat=Y.YOXLA+JSON.stringify({duzelt:true,tercume:true,basliq,hisseler,menbe:"Mənbənin başlığı",vaxtlar:"yarımçıq"});
const metnler=["Körpü açıldı.","Yolda 4 hərəkət zolağı var."];
test("təsdiqli başlığın boş tərcüməsi yalnız səs mətni ilə bərpa olunur, vaxtı model seçmir",async()=>{
  let call=0;
  const fetch=async(url,opts)=>{
    if(url.includes("models?"))return Response.json({models:[]});
    call++;
    const body=JSON.parse(opts.body),parts=body.contents[0].parts;
    assert.equal(parts.length,1);
    assert.equal(parts[0].inline_data,undefined);
    assert.match(parts[0].text,/It has 4 lanes/);
    assert.doesNotMatch(parts[0].text,/yarımçıq|Mənbənin başlığı|0\.052/);
    const sxem=body.generationConfig.responseSchema.properties.setirler;
    assert.equal(sxem.minItems,"2");
    assert.equal(sxem.maxItems,"2");
    return Response.json({candidates:[{content:{parts:[{text:JSON.stringify({setirler:metnler,duzelis:"Yad başlıq",b:42})}]}}]});
  };
  const j=await Y.sorgu(ehtiyat,["olmayan.jpg"],{env:{GEMINI_API_KEY:"test"},fetch});
  assert.equal(call,1);
  assert.deepEqual(j,{uygun:true,altyazi:hisseler.map((h,i)=>({...h,m:metnler[i]}))});
  assert.equal(Y.basliqSec(basliq,Y.basliqOxu(j),"",""),basliq);
});

test("boş, yarımçıq, kopyalanmış, linkli, artıq rəqəmli cavab keşə düşmür",async t=>{
  const bad=[[],["Körpü açıldı."],["","Yol açıldı."],hisseler.map(x=>x.m),
    ["Körpü açıldı.","Yolda 19 hərəkət zolağı var."],["https://example.org/","Yol açıldı."]];
  const s=sinaq(t,[...bad.map(setirler=>({setirler})),{setirler:metnler}]);
  for (const a of bad) assert.equal(await s.sor(ehtiyat),null);
  for(let i=0;i<2;i++)assert.equal((await s.sor(ehtiyat)).altyazi[1].m,metnler[1]);
  assert.equal(s.say(),bad.length+1);
});

test("tərcümə düzəlişi rəddi, çatışmayan nitqi və yanlış vaxtı ötürmür",async()=>{
  const gemini=async()=>JSON.stringify({uygun:false,setirler:metnler});
  await assert.rejects(Y.sorgu(ehtiyat,[],{gemini}),{code:"KADR_REDD"});
  for (const seq of [[],[{b:1,s:0,m:"Test"}],[{b:-1,s:2,m:"Test"}]]) {
    const p=Y.YOXLA+JSON.stringify({duzelt:true,tercume:true,basliq,hisseler:seq});
    assert.equal(await Y.sorgu(p,[],{gemini:()=>assert.fail("sorğu getməməlidir")}),null);
  }
});
