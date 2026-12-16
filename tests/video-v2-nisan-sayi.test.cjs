"use strict";
const {test} = require("node:test");
const assert = require("node:assert/strict");
const {spawnSync} = require("node:child_process");
const path = require("node:path");
const Y = require("../.github/scripts/v2/yoxla.cjs");

test("Altı kadrda üç nişanın yeri az dəyişəndə 18 ölçü üç sahəyə yığılır",()=>{
  const ortuk = [];
  for (let i=0;i<6;i++) {
    for (const [tip,x] of [["loqo",30],["kanal_adi",410],["su_nisani",840]])
      ortuk.push({tip,box_2d:[30+i,x+i,85+i,x+120+i]});
  }
  const r = Y.tehlukesizlikOxu({ortuk,red:"qan",yazilar:[{tip:"danisiq",box_2d:[90,0,120,1000]}]});
  assert.equal(r.red,"qan");
  assert.equal(r.ortukXeta,"");
  assert.equal(r.ortuk.length,3);
  assert.deepEqual(r.danisiq,[[0,.09,1,.03]]);
  for (const e of ortuk) {
    const b = Y.sahe(e);
    assert.ok(r.ortuk.some(a=>[0,1].every(i=>a[i]<=b[i] && a[i]+a[i+2]+1e-12>=b[i]+b[i+2])));
  }
});

test("Yeni qutu orijinal yazıya toxunursa iki ayrı maska qalır, həqiqi kəsişmə rədd edilir",()=>{
  const ortuk = [[10,10,110,110],[15,15,115,115]].map(box_2d=>({tip:"loqo",box_2d}));
  const yoxla = y=>Y.tehlukesizlikOxu({ortuk,yazilar:[{tip:"sehne",box_2d:[y,10,120,15]}]});
  assert.equal(yoxla(110).ortuk.length,2);
  assert.equal(yoxla(110).ortukXeta,"");
  assert.match(yoxla(109).ortukXeta,/kəsişir/);
});

test("Bərpa zamanı qonşu kadrlardan altyazı pikselləri köçürülmür",
  {skip:spawnSync("python3",["-c","import cv2,numpy"],{stdio:"ignore"}).status!==0},()=>{
    const r = spawnSync("python3",["-c",[
      "import sys,runpy",
      "Restore=runpy.run_path(sys.argv[1])['Restore']",
      "o=Restore(100,100,dict(ortuk=[[.1,.1,.1,.1]],yazilar=[[.3,.1,.1,.1]]))",
      "visible,known,after=o.masks[0]",
      "assert all(mask[15,35]==0 for mask in (visible,known,after))",
      "assert known[15,15]==0 and after[15,15]!=0",
      "assert all(mask[45,45]!=0 for mask in (visible,known,after))",
    ].join("\n"),path.join(__dirname,"../.github/scripts/video-berpa.py")],{timeout:8000});
    assert.equal(r.status,0,String(r.stderr));
  });

test("Həm ilkin, həm təkrar ölçmədə nişanların sayı məhduddur, səhnənin adı tələb olunur",async()=>{
  const schemas = [];
  const f = async (url,init)=>{
    if (url.includes("models?")) return Response.json({models:[{name:"gemini-3-flash-lite",supportedGenerationMethods:["generateContent"]}]});
    schemas.push(JSON.parse(init.body).generationConfig.responseSchema);
    const text = JSON.stringify({red:"",kino:true,film:"Metronpaj",ortuk:[],yazilar:[]});
    return Response.json({candidates:[{content:{parts:[{text}]}}]});
  };
  assert.ok(Y.ORTUK_DUZELT);
  for (const elave of ["",Y.ORTUK_DUZELT]) {
    const j = await Y.sorgu(Y.PROMPT+elave+"Metronpaj",[__filename],{env:{GEMINI_API_KEY:"test",GEMINI_KES:"0"},fetch:f});
    assert.equal(Y.tehlukesizlikOxu(j).film,"Metronpaj");
  }
  assert.equal(schemas.length,2);
  for (const s of schemas) {
    assert.equal(Number(s.properties.ortuk.maxItems),12);
    assert.ok(["film","kino","red","yazilar","ortuk"].every(k=>s.required.includes(k)));
  }
});
