"use strict";
const test = require("node:test"), assert = require("node:assert/strict");
const fs = require("node:fs"), path = require("node:path");
const wf = fs.readFileSync(path.join(__dirname,"../.github/workflows/watchdog.yml"),"utf8").replace(/\r/g,"");
const step = wf.split("- name: Video v2 dayanıbsa yenidən başlat")[1].split("- name:")[0];
const script = step.split("node <<'NODE'\n")[1].split("\n          NODE")[0];
const yoxla = Function(script.split("yoxla(fetch,process.env")[0]+"\nreturn yoxla;")();
const now = Date.UTC(2026,11,31,12);
const bitib = (san=90,conclusion="success") => ({head_branch:"main",status:"completed",conclusion,
  updated_at:new Date(now-san*1000).toISOString()});
async function sina(a,{ikinci=a,rejim="canli",xeta=0,itdi=false}={}) {
  const yaz=[];
  let say=0;
  const f=async (url,o)=>{
    assert.ok(o.signal instanceof AbortSignal);
    if (++say===xeta) return {ok:false};
    if (url.includes("/runs?")) {
      assert.ok(url.endsWith("/runs?branch=main&per_page=50"));
      return {ok:true,json:async()=>({workflow_runs:say===1?a:ikinci})};
    }
    if (url.endsWith("/contents/.github/video-v2-rejim?ref=main"))
      return {ok:true,json:async()=>({encoding:"base64",content:Buffer.from(rejim).toString("base64")})};
    assert.equal(o.method,"POST");
    assert.ok(url.endsWith("/actions/workflows/video-v2-demon.yml/dispatches"));
    yaz.push(JSON.parse(o.body));
    if (itdi) throw Error("cavab itdi");
    return {ok:true};
  };
  if (itdi || xeta) await assert.rejects(yoxla(f,"test",now));
  else await yoxla(f,"test",now);
  return yaz;
}
test("yalnız əsas budaqda, normal büdcə və canlı rejimdə itmiş video işi başladılır",async()=>{
  for (const s of ["github.ref == 'refs/heads/main'","github.repository == '8ulduz/8ulduz'",
    "steps.budce.outputs.sinif1 == '1'","steps.github.outputs.insident != '1'","vars.VIDEO_V2_CANLI","vars.VIDEO_V2_VARIS"])
    assert.ok(step.includes(s));
  assert.deepEqual(await sina([bitib()]),[{ref:"main"}]);
  for (const rejim of ["","quru","sınaq"]) assert.deepEqual(await sina([bitib()],{rejim}),[]);
});
test("varis artıq işləyirsə və ya yoxlamalar arasında gəlirsə ikinci sorğu yoxdur",async()=>{
  for (const status of ["pending","queued","waiting","in_progress","requested","naməlum"]) {
    const a=[bitib(),{...bitib(),status}];
    assert.deepEqual(await sina(a),[]);
    assert.deepEqual(await sina([bitib()],{ikinci:a}),[]);
  }
});
test("səhv API cavabında iş başlanmır, itmiş POST təkrarlanmır",async()=>{
  for (const a of [[],null,[{}],[{...bitib(),updated_at:null}]]) assert.deepEqual(await sina(a),[]);
  for (const xeta of [1,2,3]) assert.deepEqual(await sina([bitib()],{xeta}),[]);
  assert.deepEqual(await sina([bitib()],{itdi:true}),[{ref:"main"}]);
});
test("yeni bitmiş və ardıcıl uğursuz işlərdə təkrarlar aralıdır",async()=>{
  assert.deepEqual(await sina([bitib(50)]),[]);
  assert.deepEqual(await sina([bitib(100,"failure"),bitib(300)]),[]);
  assert.deepEqual(await sina(Array(6).fill(bitib(800,"failure"))),[]);
  assert.deepEqual(await sina(Array(6).fill(bitib(910,"failure"))),[{ref:"main"}]);
});
