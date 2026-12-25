"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"), os = require("node:os"), path = require("node:path");
const VS = require("../.github/scripts/video-ssenari.cjs");
const GS = require("../.github/scripts/gemini-say.cjs");
const Y = require("../.github/scripts/v2/yoxla.cjs");

const lite = ["gemini-3.5-flash-lite","gemini-3.1-flash-lite","gemini-2.5-flash-lite"];
const flash = ["gemini-3.6-flash","gemini-3.5-flash","gemini-3.1-flash"];
const normal = () => Response.json({candidates:[{content:{parts:[{text:'{"yad":false,"blok":true}'}]}}]});
const xeta = () => Response.json({}, {status:503});
function sina(names, netice, more={}) {
  const calls = [], env = {GEMINI_API_KEY:"bir",GEMINI_KES:"0",...more};
  const f = async (url,o) => {
    if (url.includes("models?")) return Response.json({models:names.map(name=>({name,supportedGenerationMethods:["generateContent"]}))});
    const name = /models\/([^:]+):/.exec(url)[1];
    calls.push(name);
    return netice(name,o);
  };
  return {calls,env,f,sor:()=>Y.sorgu(Y.ORTUK_YOXLA,[],{env,fetch:f})};
}
test("ilk iki lite 503 verəndə elan edilmiş üçüncü sabit lite işlənir", async () => {
  const s = sina([...flash,...lite],m=>m===lite[2]?normal():xeta());
  assert.deepEqual(await s.sor(),{yad:false,blok:true});
  assert.deepEqual(s.calls,lite);
});
test("kadrda eyni model iki adla getmir, eksperimental və əlaqəsiz modellərə keçmir", async () => {
  const s = sina([...flash,...lite,lite[0]+"-001","gemini-flash-lite-latest","gemini-flash-latest",
    "gemini-4-flash-preview","gemini-4-flash-exp","gemini-4-flash-audio","gemini-4-flash-extra","gemma-4-31b-it"],
    xeta,{GEMINI_MODEL:"gemini-3-pro"});
  assert.equal(await s.sor(),null);
  assert.deepEqual(s.calls,[...lite,...flash.slice(0,2)]);
});
test("kvota kəsilmədən əvvəl süzülür, köhnə günlük rədd yalnız həmin açarı saxlayır", async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(),"v2-modeller-"));
  t.after(()=>{GS._sifirla();fs.rmSync(dir,{recursive:true,force:true});});
  const keys = [];
  const s = sina([...flash,...lite],(m,o)=>{keys.push(o.headers["x-goog-api-key"]);return normal();},
    {GEMINI_API_KEY_2:"iki",GEMINI_SAY_FAYL:path.join(dir,"gemini.json")});
  const d = GS.oxu(s.env);
  for (const m of [...lite,...flash.slice(0,2)]) for (const n of [1,2]) d.bitib[GS.acarAdi(m,n)] = 1;
  d.bitib[flash[2]] = 1;
  assert.ok((await s.sor()).blok);
  assert.deepEqual(s.calls,[flash[2]]);
  assert.deepEqual(keys,["iki"]);
});
test("kataloq 4 saniyə, birinci model 30 saniyə, 503 üçün başqa açar işləmir", async t => {
  const vaxt = [], keys = [];
  t.mock.method(AbortSignal,"timeout",ms=>{vaxt.push(ms);return new AbortController().signal;});
  const s = sina([lite[0],flash[0]],(m,o)=>{
    keys.push(o.headers["x-goog-api-key"]);
    return m===lite[0]?xeta():normal();
  },{GEMINI_API_KEY_2:"iki"});
  assert.ok((await s.sor()).blok);
  assert.deepEqual(vaxt,[4000,30000,45000]);
  assert.deepEqual(keys,["bir","bir"]);
});
test("kadr sxemi yalnız canlı kadr üçündür, rədd və natamam cavab fərqli kod verir", async () => {
  const kadrSchema = {type:"OBJECT",properties:{yad:{type:"BOOLEAN"}}};
  const configs = [];
  const s = sina([flash[0]],(_,o)=>{configs.push(JSON.parse(o.body).generationConfig);return normal();});
  for (const canliKadr of [true,false])
    await VS.gemini("test","bir",s.f,()=>{},s.env,{canliKadr,kadrSchema});
  assert.deepEqual(configs.map(c=>c.responseSchema),[kadrSchema,undefined]);
  for (const [j,code] of [[{promptFeedback:{blockReason:"SAFETY"}},"KADR_REDD"],[{},"KADR_NATAMAM"]])
    await assert.rejects(sina([flash[0]],()=>Response.json(j)).sor(),{code});
});
test("bağlanmış model (404) həmin kvota günü ehtiyat yerini tutmur və limit sayılmır", async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(),"v2-baglanmis-"));
  t.after(()=>{GS._sifirla();fs.rmSync(dir,{recursive:true,force:true});});
  GS._sifirla();
  const s = sina([...flash,...lite],m=>m===lite[2]||flash.slice(0,2).includes(m)?Response.json({error:{code:404}},{status:404}):m===flash[2]?normal():xeta(),
    {GEMINI_SAY_FAYL:path.join(dir,"gemini.json")});
  assert.equal(await s.sor(),null);
  s.calls.length = 0;
  assert.ok((await s.sor()).blok);
  assert.deepEqual(s.calls,[lite[0],lite[1],flash[2]]);
  assert.deepEqual(GS.oxu(s.env).bitib,{});
});
test("təzə xəbərdə asılı qalan ilk iki model uzun gözlənilmir, sonrakı cavab verir", async () => {
  const asili = o => new Promise((_,red)=>o.signal.addEventListener("abort",()=>red(o.signal.reason)));
  const cagir = [];
  const f = async (u,o) => {
    if (/\/models\?/.test(u)) return sina([...flash,...lite],normal).f(u,o);
    const m = /models\/([^:]+):/.exec(u)[1];
    cagir.push(m);
    return cagir.length < 3 ? asili(o) : normal();
  };
  const bas = Date.now();
  // Taymer testdə hadisə dövrəsini saxlamır, ona görə dövrə açıq qalır.
  const ac = setInterval(()=>{},20);
  try { assert.ok(await VS.gemini("test","bir",f,()=>{},{...sina([],normal).env,GEMINI_KADR_MS:"40"},{canliKadr:true})); }
  finally { clearInterval(ac); }
  assert.equal(cagir.length,3);
  assert.ok(Date.now()-bas < 5000);
  assert.deepEqual(["xeber","sahib","kino","baxis"].map(require("../.github/scripts/v2/montaj.cjs").prioritet),[0,10,15,19]);
});
