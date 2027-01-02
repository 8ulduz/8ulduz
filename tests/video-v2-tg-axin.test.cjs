"use strict";
const test = require("node:test"), assert = require("node:assert/strict");
const fs = require("node:fs"), os = require("node:os"), path = require("node:path");
const M = require("../.github/scripts/v2/menbe.cjs");
const now = Date.parse("2026-12-15T05:00:46Z");
const gozle = () => new Promise(resolve => setImmediate(resolve));
const kanal = "oxuaze";
const env = { VIDEO_V2_SAHIB_BUDAQ:"0", X_ISTI:"0" };
function cavab(id, ad = kanal, post = kanal, vaxt = now) {
  return new Response(`<div class="tgme_channel_info_header_username">@${ad}</div>
    <div class="tgme_widget_message" data-post="${post}/${id}">
    <div class="tgme_widget_message_text">Bakıda 14 nömrəli avtobusun marşrutu dəyişib</div>
    <video src="https://cdn4.telesco.pe/file/demo"></video><time datetime="${new Date(vaxt).toISOString()}"></time></div>`);
}
function hazirla(t, f, log) {
  t.mock.timers.enable({apis:["setInterval","setTimeout","Date"],now});
  const root = fs.mkdtempSync(path.join(os.tmpdir(),"8u-tg-"));
  fs.mkdirSync(path.join(root,".github"));
  const yaz = aktiv => fs.writeFileSync(path.join(root,".github/video-kanal.json"),
    JSON.stringify({telegram:[{kanal,aktiv},{kanal:"qapali",aktiv:false}]}));
  yaz(true);
  let say = 0;
  const tgLent = M.tgIzle({ f, log, oyat: () => say++ });
  t.after(() => { tgLent.dayan(); fs.rmSync(root,{recursive:true,force:true}); });
  return { root, yaz, tgLent, say:() => say,
    oxu:async () => (await M.topla({root,env,tgLent,fetch:f})).namized,
    kec:async ms => { t.mock.timers.tick(ms); await gozle(); } };
}
test("Telegram müstəqil 30 saniyəlik dövrədədir, yalnız yeni video oyadır, köhnə xəbər təzələnmir", async t => {
  let id = 12, sorgu = 0;
  const a = hazirla(t, async u => { assert.equal(u,"https://t.me/s/oxuaze"); sorgu++; return cavab(id); });
  assert.equal(sorgu,0);
  await a.oxu();
  await gozle();
  assert.equal(a.say(),1);
  const [x] = await a.oxu();
  x.title = "dəyişdi";
  assert.notEqual((await a.oxu())[0].title,x.title);
  await a.kec(29999);
  assert.equal(sorgu,1);
  await a.kec(1);
  assert.equal(sorgu,2);
  assert.equal(a.say(),1);
  id++;
  await a.kec(30000);
  assert.equal(a.say(),2);
  assert.equal((await a.oxu())[0].id,"tg-oxuaze/13");
  await a.kec(541000);
  assert.deepEqual(await a.oxu(),[]);
  a.tgLent.dayan();
  const son = sorgu;
  await a.kec(30000);
  assert.equal(sorgu,son);
});
test("Kanal və post sahibinin adı yoxlanır, deaktiv kanalın köhnə nüsxəsi seçilmir", async t => {
  const s = [cavab(12,"yanlis"),cavab(13,kanal,"yanlis"),cavab(14)];
  const a = hazirla(t, async () => s.shift());
  await a.oxu();
  await gozle();
  assert.deepEqual(await a.oxu(),[]);
  await a.kec(30000);
  assert.deepEqual(await a.oxu(),[]);
  assert.equal(a.say(),0);
  await a.kec(30000);
  assert.equal((await a.oxu()).length,1);
  a.yaz(false);
  assert.deepEqual(await a.oxu(),[]);
});
test("7 saniyədən gec gələn cavab qəbul edilmir və sorğular üst-üstə düşmür", async t => {
  let bitir, say = 0, sig;
  const a = hazirla(t, (_, {signal}) => {
    sig = signal; say++;
    return new Promise(resolve => { bitir = resolve; });
  });
  await a.oxu();
  await a.kec(7000);
  assert.equal(sig.aborted,true);
  await a.kec(23000);
  assert.equal(say,1);
  bitir(cavab(12));
  await gozle();
  assert.deepEqual(await a.oxu(),[]);
  await a.kec(30000);
  assert.equal(say,2);
  a.tgLent.dayan();
  assert.equal(sig.aborted,true);
  bitir(cavab(13));
  await gozle();
  assert.equal(a.say(),0);
});

test("Sahib növbəsi oxunarkən gələn TG videosu həmin seçimdədir, bir dəfə sayılır, ilk anı dəyişmir",async t=>{
  let basla, sorgu=0;
  const f=async u=>{
    if(u.startsWith("https://t.me/")) { sorgu++; return cavab(101,kanal,kanal,now+1000); }
    return new Promise(r=>{basla=()=>r(Response.json([]));});
  };
  const a=hazirla(t,f);
  const is=M.topla({root:a.root,env:{X_ISTI:"0"},fetch:f,now,tgLent:a.tgLent,saat:Date.now});
  await a.kec(1500);
  basla();
  const r=await is;
  assert.equal(sorgu,1);
  assert.equal(r.say.tgCavab,1);
  assert.equal(r.say.tg,1);
  assert.equal(r.namized[0].id,"tg-oxuaze/101");
  assert.equal(Date.parse(r.namized[0].publishedAt),now+1000);
  assert.equal(r.namized[0]._tgOxundu,now+1500);
  await a.kec(30000);
  assert.equal((await a.oxu())[0]._tgOxundu,now+1500);
  assert.equal(sorgu,2);
});

test("HTTP 200 olan boş və başqa kanala aid səhifələr oxunmuş sayılmır, uzun səhifənin son videosu itməz",async t=>{
  const son=await cavab(199).text();
  const s=[new Response("giriş"),cavab(12,"basqa"),cavab(13,kanal,"basqa"),
    new Response(son.replace('<div class="tgme_widget_message"', ' '.repeat(510000)+'<div class="tgme_widget_message"'))];
  const f=async()=>s.shift();
  const a=hazirla(t,f);
  const yoxla=()=>M.topla({root:a.root,env,tgLent:a.tgLent,fetch:f});
  await yoxla();
  for(const ms of [0,30000,30000]) {
    await a.kec(ms);
    assert.equal((await yoxla()).say.tgCavab || 0,0);
  }
  await a.kec(30000);
  const r=await yoxla();
  assert.equal(r.say.tgCavab,1);
  assert.equal(r.namized[0].id,"tg-oxuaze/199");
});

test("Son sağlam nüsxə yeni Telegram cavabı kimi sayılmır",async t=>{
  const logs=[];
  let ilk=true;
  const a=hazirla(t,async()=>ilk ? cavab(12) : new Response("",{status:503}),s=>logs.push(s));
  await a.oxu();await gozle();
  assert.match(logs.at(-1),/cavab 1\/1, keş 0/);
  ilk=false;
  await a.kec(30000);
  assert.match(logs.at(-1),/cavab 0\/1, keş 1/);
  assert.equal((await a.oxu())[0].id,"tg-oxuaze/12");
  assert.equal(a.say(),1);
});

test("Kanalın başlığı dəyişdikdə sağlam lent davam edir, əvvəlki ad bərpa ediləndə kanal qayıdır",async t=>{
  t.mock.timers.enable({apis:["setInterval","setTimeout","Date"],now});
  const count={oxuaze:0,apa_az:0};
  const f=async u=>{
    const name=u.split("/").pop();
    const i=++count[name];
    const basliq=name===kanal && i<=2?"Başqa kanal":name;
    return new Response('<div class="tgme_channel_info_header_title">'+basliq+'</div>'+await cavab(i,name,name,Date.now()).text());
  };
  const a=M.tgIzle({f});
  t.after(()=>a.dayan());
  a.oxu(Object.keys(count).map(kanal=>({kanal,basliq:kanal})));
  await gozle();
  for (let i=1;i<=2;i++) {t.mock.timers.tick(30000);await gozle();}
  assert.deepEqual(count,{oxuaze:2,apa_az:3});
  assert.equal(a.son().get(kanal).length,0);
  t.mock.timers.tick(30000);await gozle();
  assert.equal(a.son().get(kanal)[0].post,"oxuaze/3");
  assert.deepEqual(count,{oxuaze:3,apa_az:4});
});
