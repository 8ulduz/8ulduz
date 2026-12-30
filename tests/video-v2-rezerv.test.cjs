"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"), os = require("node:os"), path = require("node:path");
const H = require("../.github/scripts/v2/hal.cjs");
const Q = require("../.github/scripts/v2/qayda.cjs");

const env = { GITHUB_ACTIONS:"true", GITHUB_TOKEN:"test", GITHUB_RUN_ID:"22" };
const x = { id:"bir", sahib:true, hash:"hash-bir", title:"Yol kənarında dayanmış motosiklet" };
const diger = { id:"iki", hash:"hash-iki", title:"Gəncədə körpü istifadəyə verildi" };
const cavab = (status, j = {}) => ({ ok:status >= 200 && status < 300, status, json:async () => j });
function jurnal(yaz) {
  let hal = H.bos(), say = 0;
  const f = async (url, opt = {}) => {
    if (url.includes("/git/ref/heads/")) return cavab(200);
    if (opt.method !== "PUT") return cavab(200, { sha:String(say), content:Buffer.from(JSON.stringify(hal)).toString("base64") });
    const namized = JSON.parse(Buffer.from(JSON.parse(opt.body).content, "base64"));
    const status = await yaz(namized, ++say);
    if (status === 200) hal = namized;
    return cavab(status);
  };
  return { f, oxu:() => hal, say:() => say };
}

for (const xeta of [409, "timeout"]) test("uğursuz rezerv iz buraxmır, növbəti cəhd işləyir — " + xeta, async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(),"v2-rezerv-"));
  t.after(() => fs.rmSync(dir, {recursive:true, force:true}));
  const file = path.join(dir,"state.json"), state = H.bos(), now = Date.now();
  H.yaz(file, state);
  let kes = true;
  const j = jurnal(() => {
    if (!kes) return 200;
    if (xeta === "timeout") throw new Error("timeout");
    return xeta;
  });
  const opts = { env:{ ...env, VIDEO_V2_HAL:file }, now, fetch:j.f };
  assert.equal((await H.rezerv(state,x,opts)).ok, false);
  assert.equal(j.say(), xeta === 409 ? 3 : 1);
  assert.deepEqual(state, H.bos());
  assert.deepEqual(H.oxu(file), H.bos());
  assert.equal(Q.tekrar(x,state,now), "");
  kes = false;
  assert.equal((await H.rezerv(state,x,opts)).ok, true);
  assert.deepEqual(H.oxu(file).hash, [x.hash]);
  assert.equal(j.oxu().posted[0].id, x.id);
  assert.equal((await H.rezerv(state,x,opts)).ok, false);
});

for (const status of [200,503]) test("rezerv zamanı digər videonun qəbzləri və son vəziyyəti itmir — " + status, async () => {
  let ac, daxil;
  const gozle = new Promise(resolve => { ac = resolve; });
  const basladi = new Promise(resolve => { daxil = resolve; });
  const j = jurnal(async (namized, say) => {
    if (say > 1) return 200;
    daxil(namized);
    await gozle;
    return status;
  });
  const state = H.bos(), now = Date.now();
  H.qeydOnceden(state,diger,now);
  const rez = H.rezerv(state,x,{env,fetch:j.f,now});
  const namized = await basladi;
  assert.equal(namized.posted.length,2);
  assert.deepEqual(state.posted.map(p => p.id),[diger.id]);
  assert.deepEqual(state.hash,[diger.hash]);
  const qebz = H.qebz(state,diger,env,j.f);
  const yazilar = [qebz("instagram"),qebz("tiktok"),H.bitir(state,diger,now,["youtube"],env,j.f)];
  ac();
  assert.equal((await rez).ok,status === 200);
  await Promise.all(yazilar);
  for (const hal of [state,j.oxu()]) {
    assert.equal(hal.posted.some(p=>p.id===x.id),status === 200);
    const evvel = hal.posted.find(p=>p.id===diger.id);
    assert.deepEqual(evvel.nets.sort(),["instagram","tiktok","youtube"]);
    assert.equal(evvel.proses,false);
  }
});

test("təsdiqli kiliddə seçim gecikən qəbzi gözləmir, yeni rezerv və növbəti dəqiqə gözləyir", async () => {
  const state=H.bos(), now=Date.now();
  let basla, bitir;
  const basladi=new Promise(r=>{basla=r;}), gozle=new Promise(r=>{bitir=r;});
  const j=jurnal(async (_,n)=>{ if (n===2) { basla(); await gozle; } return 200; });
  assert.ok((await H.rezerv(state,x,{env,fetch:j.f,now})).ok);
  const yaz=H.qebz(state,x,env,j.f)("instagram");
  await basladi;
  let secim=false, teze=false, rezerv=false;
  const bir=H.hazir(state,env,j.f,now+1000).then(r=>{secim=r.ok;});
  const iki=H.hazir(state,env,j.f,now+60000).then(r=>{teze=r.ok;});
  const uc=H.rezerv(state,x,{env,fetch:j.f,now:now+60001}).then(r=>{rezerv=true; return r;});
  try {
    await new Promise(r=>setImmediate(r));
    assert.deepEqual([secim,teze,rezerv,j.say()],[true,false,false,2]);
  } finally { bitir(); await Promise.all([yaz,bir,iki,uc]); }
  assert.ok(teze);
  assert.equal((await uc).ok,false);
  assert.deepEqual(j.oxu().posted[0].nets,["instagram"]);
});

test("eyni anda iki rezervdən yalnız biri sonuncu yeri götürür", async () => {
  const j = jurnal(() => 200), state = H.bos(), now = Date.now();
  // Facebook-da son 60 dəqiqənin 4-cü yeri boşdur.
  for (let i=0;i<26;i++) H.qeydPost(state,{id:"kohne-"+i,sahib:true},now-7200e3,["facebook"]);
  for (let i=0;i<5;i++) {
    const nets = ["youtube","tiktok","telegram"];
    if (i<3) nets.push("facebook");
    if (i<4) nets.push("instagram");
    H.qeydPost(state,{id:"evvel-"+i,sahib:true},i<3?now-(i+1)*900000:now,nets);
  }
  const netice = await Promise.all([x,diger].map(video=>H.rezerv(state,video,{env,fetch:j.f,now})));
  assert.equal(netice.filter(r=>r.ok).length,1);
  assert.equal(j.say(),1);
  assert.equal(j.oxu().posted.filter(p=>p.nets.includes("facebook")||p.hedefler?.includes("facebook")).length,30);
  assert.deepEqual(netice.find(r=>r.ok).yalniz,["facebook"]);
  assert.equal(state.posted.length,32);
});

test("müddəti bitən qəbzsiz rezerv bağlanır, eyni video təkrar getmir", () => {
  const Q=require("../.github/scripts/v2/qayda.cjs");
  const state=H.bos(), now=Date.now();
  const x={id:"xeber-1",hash:"h1",title:"Sumqayıtda görünməmiş izdiham",nov:"tg",_az:true};
  state.posted.push({id:x.id,hash:x.hash,title:x.title,pay:"az",az:true,t:Math.floor((now-Q.PROSES_XEBER_MS-1000)/1000),
    nets:[],proses:true,hedefler:["facebook","instagram"]});
  state.hash=[x.hash];
  assert.deepEqual(H.kohneProses(state,now),[x.id]);
  assert.equal(state.posted[0].proses,false);
  assert.equal(state.posted[0].cehdVaxt.facebook, state.posted[0].t * 1000);
  assert.match(Q.tekrar(x,state,now),/eyni/);
  assert.deepEqual(H.kohneProses(state,now+1000),[]);
});

test("gec bağlanan köhnə rezerv cari saatın yerini tutmur", () => {
  const R=require("../.github/scripts/v2/ritm.cjs");
  const state=H.bos(), now=Date.now();
  state.posted.push({id:"kohne",pay:"az",az:true,t:Math.floor((now-16*3600e3)/1000),nets:[],proses:false,
    hedefler:["facebook"],cehdVaxt:{facebook:now-60000}});
  assert.equal(R.hesab(state,"facebook",now).rezerv,1);
  assert.equal(H.kohneCehd(state,now),true);
  assert.equal(state.posted[0].cehdVaxt.facebook, state.posted[0].t*1000);
  assert.equal(R.hesab(state,"facebook",now).rezerv,0);
  const uzaq=structuredClone(state);
  uzaq.posted[0].cehdVaxt.facebook=now-60000;
  H.birlesdir(state,uzaq);
  assert.equal(state.posted[0].cehdVaxt.facebook, state.posted[0].t*1000);
  assert.equal(R.hesab(state,"facebook",now).rezerv,0);
});
