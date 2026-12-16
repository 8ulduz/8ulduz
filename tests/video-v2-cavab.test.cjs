"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"), path = require("node:path"), os = require("node:os");
const Y = require("../.github/scripts/v2/yoxla.cjs");
const Son = require("../.github/scripts/v2/son-kadr.cjs");
const MD = require("../.github/scripts/v2/media.cjs");

const kecdi = {yad:false,blok:true};
const cavab = j => ({candidates:[{content:{parts:[{text:typeof j === "string" ? j : JSON.stringify(j)}]}}]});
function sina(...sira) {
  const calls = [], env = {GEMINI_API_KEY:"test"};
  const f = async url => {
    if (url.includes("models?")) return Response.json({models:["gemini-3-flash-lite","gemini-3-flash","gemini-2-flash"]
      .map(name => ({name,supportedGenerationMethods:["generateContent"]}))});
    calls.push(url);
    const j = sira.shift();
    return j === undefined ? Response.json({}, {status:503}) : Response.json(j);
  };
  return {calls,env,f,sor:(prompt=Y.ORTUK_YOXLA) => Y.sorgu(prompt,[],{env,fetch:f})};
}

test("200 gəlib, hökm yoxdur: eyni sorğuda bir dəfə növbəti modelə keçir", async () => {
  for (const ilk of [{}, {candidates:[]}, cavab(""), cavab('{"yad":'), cavab({})]) {
    const s = sina(ilk,cavab(kecdi));
    assert.deepEqual(await s.sor(),kecdi);
    assert.equal(s.calls.length,2);
    assert.notEqual(s.calls[0],s.calls[1]);
  }
  const s = sina(cavab(""),cavab(""),cavab(kecdi));
  await assert.rejects(s.sor(),/natamam/);
  assert.equal(s.calls.length,2);
});

test("rədd, yarımçıq rədd və xidmətin təhlükəsizlik bloku başqa modellə əvəz edilmir", async () => {
  for (const [prompt, j] of [[Y.PROMPT,{red:"usaq"}],[Y.ORTUK_YOXLA,{yad:true}],
    [Y.ORTUK_YOXLA,{blok:false}],[Y.YOXLA,{uygun:false}]]) {
    const s = sina(cavab(j),cavab(kecdi));
    assert.deepEqual(await s.sor(prompt),j);
    assert.equal(s.calls.length,1);
  }
  for (const ilk of [{promptFeedback:{blockReason:"SAFETY"}},{candidates:[{finishReason:"SAFETY"}]},
    {candidates:[{safetyRatings:[{blocked:true}]}]},cavab('{"yad":true'),cavab('{"red":"usaq"')]) {
    const s = sina(ilk,cavab(kecdi));
    await assert.rejects(s.sor(),/rədd/);
    assert.equal(s.calls.length,1);
  }
});

test("təhlükəsizlik və başlıq üçün hökm sahəsi çatışmırsa cavab təzələnir", async () => {
  for (const [prompt,j] of [[Y.PROMPT,{red:""}],[Y.YOXLA,{uygun:true}]]) {
    const s = sina(cavab({sebeb:""}),cavab(j));
    assert.deepEqual(await s.sor(prompt),j);
    assert.equal(s.calls.length,2);
  }
});

test("boş 200-dən sonrakı 503 də əl ilə yoxlanmış fayl üçün xidmət kəsintisi deyil", async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(),"v2-cavab-"));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const file = __filename, hash = MD.hash(file);
  const sec = {id:"orijinal",link:"test",title:"Yoxlanmış başlıq",hash,sahib:true,sahibBot:1,nov:"sahib"};
  const config = path.join(dir,"yoxlama.json");
  fs.writeFileSync(config,JSON.stringify({sahib:[{id:sec.id,link:sec.link,sha256:hash,basliq:sec.title,
    saheler:{temiz:true,ortuk:[]}}]}));
  const yoxla = ({env,f}) => Son.yoxla(file,{env:{...env,VIDEO_TEHLUKESIZLIK:config},f,menbe:{file,sec},
    opts:{kadrlar:()=>Array(6).fill(file),bloklarVar:()=>true}});
  assert.equal(await yoxla(sina()),"");
  assert.ok(await yoxla(sina(cavab(""))));
  assert.ok(await yoxla(sina(cavab('{"yad":true'))));
  assert.ok(await yoxla(sina({promptFeedback:{blockReason:"SAFETY"}})));
});

test("Son kadr üçün iki məcburi məntiqi sahə, rədd və yarımçıq cavabın fərqli səbəbləri var", async()=>{
  const env={GEMINI_API_KEY:"test"};
  const sorgular=[];
  const f=async(url,init)=>{
    if (url.includes("models?"))return Response.json({models:[{name:"gemini-3-flash-lite",supportedGenerationMethods:["generateContent"]}]});
    const cfg=JSON.parse(init.body).generationConfig;
    sorgular.push(cfg.responseSchema);
    return Response.json(cavab(cfg.responseSchema ? kecdi : {red:""}));
  };
  await Y.sorgu(Y.PROMPT,[],{env,fetch:f});
  assert.deepEqual(await Y.sorgu(Y.ORTUK_YOXLA,[],{env,fetch:f}),kecdi);
  assert.equal(sorgular[0],undefined);
  assert.deepEqual(sorgular[1].required,["yad","blok"]);
  for (const k of ["blok","yad"])assert.equal(sorgular[1].properties[k].type,"BOOLEAN");
  const yoxla=({env,f})=>Son.yoxla("out",{env,f,opts:{
    kadrlar:()=>Array(6).fill(__filename),bloklarVar:()=>true}});
  assert.equal(await yoxla(sina(undefined,{promptFeedback:{blockReason:"SAFETY"}})),"Kadr rəddi");
  assert.equal(await yoxla(sina(cavab(""),cavab(""))),"Kadr cavabı natamamdır");
  assert.equal(await yoxla(sina()),"mənbə örtüyü yoxlanmadı");
  assert.equal(Y.kadrXetasi(Error("məxfi məlumat")),"Kadr emalı alınmadı");
});

test("Qazaxıstan Qazax deyil, Azərbaycan rayonlarının hallanmış adları tanınır",()=>{
  const Q=require("../.github/scripts/v2/qayda.cjs");
  for (const title of ["Füzulidə məktəb açıldı","Biləsuvarda su xətti çəkildi","Nərimanovda yollar bağlanıb",
    "Qazaxda güclü yağış yağıb","BİLƏCƏRİDƏ TIXAC VAR"])assert.equal(Q.azHadise({title}),true,title);
  for (const title of ["Qazaxıstanda zəlzələ oldu","QAZAXISTANIN PAYTAXTINDA QAR YAĞIR"])
    assert.equal(Q.azHadise({title}),false,title);
  assert.equal(Q.azHadise({title:"Şəkillər yayıldı"}),null);
  for (const title of ["Şahbuzda avtomobil aşıb, 4 nəfər xəsarət alıb","Şərurda bazar açılıb",
    "Sədərəkdə səyyar qəbul keçirilib","Kəngərlidə yeni körpü açılıb","Ordubaddan görüntülər",
    "Babək rayonunda yol bağlanıb","Culfada yük qatarı yola düşüb"]) {
    assert.equal(Q.azSayilir({title,nov:"tg",m:"xeber"}),true,title);
  }
  for (const title of ["Babək yeni tamaşada rol aldı","İranın Culfa şəhərində yanğın olub"])
    assert.notEqual(Q.azHadise({title}),true,title);
  const post={nov:"tg",m:"xeber",title:"🚗 В Баку водители, пытаясь объехать пробку на проспекте Бабека, массово выехали на тротуары"};
  assert.equal(Q.azSayilir(post),true);
  assert.equal(Q.azSayilir({...post,_az:false}),false);
  assert.equal(Q.azSayilir({...post,title:"В Сумгайыте перекрыли дорогу"}),true);
  assert.equal(Q.azSayilir({...post,title:"В Польше прошли выборы @mediaaznews"}),false);
  assert.equal(Q.azSayilir({...post,title:"В Бакунино прошло заседание"}),false);
});
