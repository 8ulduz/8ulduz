// Sahibin növbəsi: element yalnız uğurlu paylaşımdan sonra «getdi» (koordinator, 2026-12-03). 02.12-də 5 element (Praqa, Laminat, Mikroskop,
// Pişik, Baca) seçimdə s: 1 aldı, «Videonu yoxla» 60 s həddi ilə düşdü (bütöv klip 63–106 s), element növbədən itdi, xəbərdarlıq da yox idi.
//   - seçim p (paylaşılır) yazır; paylas FB və ya IG-yə gedəndə s: 1;
//   - p SAHIB_GEDIR_DEQ ərzində elementi saxlayır (növbəti seçən ikinci dəfə götürməsin), sonra s yoxdursa — uğursuz cəhd, ::warning::;
//   - video-sahib.json «tekrar» köhnə qeydi sıfırlayır: itən 5 element növbəyə qayıdır.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs"), os = require("os"), path = require("path");
const VD = require("../.github/scripts/video-dunya.cjs");
const SV = require("../.github/scripts/sosial-video.cjs");

const NOW = Date.parse("2026-12-03T06:00:00Z");
const el = (id, o = {}) => ({ id: String(id), a: "Rainmaker1973", n: "Massimo", u: `https://video.twimg.com/amplify_video/${id}/vid/avc1/480x852/a.mp4?tag=29`,
  t: "2026-12-01T10:00:00+00:00", v: 50000, m: "maraqli", c: "Smartfon ekranı mikroskop altında.", movzu: "texnika", dur: 40, ...o });

test("the five lost items come back: «tekrar» newer than the queue entry resets it (s: 1 from the selection, an attempt count) — later writes keep the reset", () => {
  const items = [el("1", { tekrar: "2026-12-03T05:30:00Z" }), el("2", { movzu: "temir" })];
  const t0 = Math.floor(Date.parse("2026-12-02T06:53:00Z") / 1000);
  const state = { sq: { 1: { s: 1, t: t0, n: 1, movzu: "texnika" }, 2: { s: 1, t: t0 - 60, movzu: "temir" } } };
  assert.deepEqual(VD.sahibGiris(state, "1", items), { tk: Math.floor(Date.parse("2026-12-03T05:30:00Z") / 1000) });
  assert.equal(VD.sahibNovbe(state, NOW, { items }).item?.id, "1", "itən element yenidən növbədədir");
  // tekrar-dan sonrakı qeyd (tk saxlanır) sıfırlanmır: yenidən gedən element bir də qayıtmır.
  state.sq[1] = { ...VD.sahibGiris(state, "1", items), s: 1, t: Math.floor(NOW / 1000) };
  assert.equal(VD.sahibNovbe(state, NOW, { items }).item, null);
  // «tekrar»sız element (Polis dronu kimi, həqiqətən gedib) — getdi qalır; qeydi olmayan, amma xv-də olan (növbədən əvvəl gedən) da.
  assert.equal(VD.sahibNovbe({ sq: { 2: { s: 1, t: t0 } } }, NOW, { items: [el("2")] }).item, null);
  assert.equal(VD.sahibNovbe({ xv: { [VD.xId("3")]: t0 } }, NOW, { items: [el("3")] }).item, null);
  // Qeydi olan elementdə xv «getdi» demir: seçim xv-ni də yazır, o paylaşım deyil.
  assert.equal(VD.sahibNovbe({ sq: { 3: { n: 1, t: t0 } }, xv: { [VD.xId("3")]: t0 } }, NOW, { items: [el("3")] }).item?.id, "3");
});

test("a run that picked the item and failed (montage, check, posting) does not count it as gone: the item waits while the run may still post, then returns as a failed attempt with a warning", async () => {
  const items = [el("9", { movzu: "yemek" }), el("8", { movzu: "temir" })];
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "sahib-")), state = SV.readState("/yoxdur", NOW);
  const env = { GITHUB_RUN_ID: "46812110211" }, hazirla = async () => ({ id: VD.xId("9"), tur: "x", title: "Praqa", sourceUrl: "https://x.com/sciencegirl/status/9" });
  const x = await SV.sahibSec({ now: NOW, state, env, policy: () => "", dir, log: () => {}, post: true, hazirla, novbe: (s, n) => VD.sahibNovbe(s, n, { items }) });
  assert.equal(x?.sahibId, "9", "xeber.json sahibin nömrəsini daşıyır");
  assert.equal(JSON.parse(fs.readFileSync(path.join(dir, "xeber.json"), "utf8")).sahibId, "9");
  assert.equal(state.sq[9].s, undefined, "seçim «getdi» deyil");
  assert.equal(state.sq[9].p, Math.floor(NOW / 1000));
  assert.equal(state.sq[9].run, "46812110211");
  // İş hələ gedir (montaj, yoxlama, paylaşım): növbəti seçən onu götürmür, başqasını götürür.
  const n1 = VD.sahibNovbe(state, NOW + 30 * 60e3, { items });
  assert.equal(n1.item?.id, "8");
  // İş «Videonu yoxla»da düşdü — paylas işləmədi. Vaxt keçəndən sonra: uğursuz cəhd, element növbəyə qayıdır.
  const logs = [], sonra = NOW + (VD.SAHIB_GEDIR_DEQ + 1) * 60e3;
  await SV.sahibSec({ now: sonra, state, env, policy: () => "", dir, log: s => logs.push(s), post: true, hazirla: async () => null, novbe: () => ({ item: null, qalan: 0, sebeb: "" }) });
  assert.ok(logs.some(s => /^::warning::sahibin növbəsi: 9 — alınmadı \(1\/3\), 60 dəq sonra yenidən: iş 46812110211 seçdi, amma paylaşmadan bitdi/.test(s)), logs.join("\n"));
  assert.deepEqual([state.sq[9].p, state.sq[9].n, state.sq[9].s], [0, 1, undefined]);
  // Bir də sayılmır; SAHIB_ARA_DEQ-dən sonra yenidən seçilir.
  await SV.sahibSec({ now: sonra + 60e3, state, env, policy: () => "", dir, log: () => {}, post: true, hazirla: async () => null, novbe: () => ({ item: null, qalan: 0, sebeb: "" }) });
  assert.equal(state.sq[9].n, 1);
  assert.equal(VD.sahibNovbe(state, sonra + 61 * 60e3, { items: [items[0]] }).item?.id, "9");
});

// Meta Graph API (hava-tekrar.test.cjs-dəkinin qısası): səhifə və hesab.
function platforma(xeta = false) {
  const res = (status, body) => ({ ok: status < 400, status, json: async () => body });
  let n = 0;
  const f = async (url, init = {}) => {
    const body = typeof init.body === "string" ? Object.fromEntries(new URLSearchParams(init.body)) : init.body;
    if (/\/1470\?fields=access_token,instagram_business_account/.test(url)) return res(200, { access_token: "PAGEtoken123456", instagram_business_account: { id: "1784" } });
    if (/\?fields=(description|caption),/.test(url)) return res(200, { data: [] });
    if (xeta) return res(500, { error: { message: "server" } });
    if (/\/1470\/video_reels$/.test(url) && body.upload_phase === "start") return res(200, { video_id: String(700 + n++), upload_url: "https://rupload.facebook.com/video-upload/v27.0/x" });
    if (/rupload\.facebook\.com/.test(url)) return res(200, { success: true });
    if (/\/1470\/video_reels$/.test(url) && body.upload_phase === "finish") return res(200, { success: true });
    if (/\/7\d\d\?fields=status/.test(url)) return res(200, { status: { video_status: "ready" } });
    if (/\/7\d\d\/comments$/.test(url)) return res(200, { id: "c1" });
    if (/\/1784\/content_publishing_limit/.test(url)) return res(200, { data: [{ quota_usage: 1, config: { quota_total: 100 } }] });
    if (/\/1784\/media$/.test(url)) return res(200, { id: String(555 + n++), uri: "https://rupload.facebook.com/ig-api-upload/v27.0/x" });
    if (/\/55\d\?fields=status_code/.test(url)) return res(200, { status_code: "FINISHED" });
    if (/\/1784\/media_publish$/.test(url)) return res(200, { id: "IG1" });
    if (/\/1784\/media\?fields=id,permalink/.test(url)) return res(200, { data: [{ id: "IG1", permalink: "https://www.instagram.com/reel/IG1/", caption: "", timestamp: new Date().toISOString() }] });
    return res(404, { error: { message: "gözlənilməz " + url } });
  };
  return f;
}
const ENVP = { FB_PAGE_ID: "1470", FB_PAGE_TOKEN: "EAAuserTOKEN123456", VIDEO_POLL_MS: "1", VIDEO_FB_WAIT_S: "1", VIDEO_IG_WAIT_S: "1", VIDEO_IG_POLL_MS: "1", VIDEO_IG_GORUN_MS: "1" };
function qovluq() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "sahib-p-"));
  fs.writeFileSync(path.join(dir, "xeber.json"), JSON.stringify({ id: VD.xId("9"), tur: "x", sahibId: "9", title: "Praqada qatarla gələn yemək", text: "Praqada bir restoranda yemək və içkilər masaya kiçik qatarla çatdırılır. Qonaqlar sifarişi ekrandan verir.", link: "https://8ulduz.az/#/videolent" }));
  fs.writeFileSync(path.join(dir, "video.mp4"), Buffer.alloc(1000, 7));
  fs.writeFileSync(path.join(dir, "video.json"), JSON.stringify({ cover_s: 1.5, duration: 63.4, tam: true, klipSon: 60.1, menbeVideo: true, klip: 1, goruntu: "Telegram" }));
  return dir;
}

test("yalnız xəbər avtomatik gedir, razılıq videoya və mətnə bağlıdır", async () => {
  const V = require("../.github/scripts/video-tekrar.cjs");
  const news={id:"a",sourceUrl:"https://example.org/",publishedAt:new Date(NOW).toISOString(),tur:"xeber"};
  assert.ok(V.avtomatikXeber(news));
  for(const tur of ["kino","hava","x","kanal","maraqli","hesab",""]) assert.equal(V.avtomatikXeber({...news,tur}),false);
  assert.equal(V.avtomatikXeber({...news,tecili:true,sahibId:9}),false);
  assert.ok(V.avtomatikXeber({...news,tur:"kanal",xeber:"123"}));
  const dir=qovluq(), file=path.join(dir,"video.mp4"), env={...canli,GITHUB_ACTIONS:"true",SONRA_RUN:"123456789"};
  const state=SV.readState("/yoxdur",NOW), f=platforma();
  let calls=0;
  const post=()=>SV.paylas({dir,env,now:NOW,state,fetch:(...a)=>{calls++;return f(...a)},log:()=>{}});
  assert.ok((await post()).blok);
  assert.equal(calls,0);
  const x=JSON.parse(fs.readFileSync(path.join(dir,"xeber.json")));
  env.VIDEO_TESDIQ=V.paketIz(file,env.SONRA_RUN);
  assert.ok(V.icaze(x,file,env));
  assert.equal(V.icaze(x,file,{...env,SONRA_RUN:"87654321"}),false);
  fs.appendFileSync(file,"x");
  assert.ok((await post()).blok);
  assert.equal(calls,0);
  env.VIDEO_TESDIQ=V.paketIz(file,env.SONRA_RUN);
  fs.appendFileSync(path.join(dir,"xeber.json")," ");
  assert.equal(V.icaze(x,file,env),false);
  env.VIDEO_TESDIQ=V.paketIz(file,env.SONRA_RUN);
  assert.deepEqual((await post()).posted,["facebook"]);
  assert.equal(VD.sahibNovbe({sq:{"9":{baxis:"123456789"}}},NOW,{items:[el("9")]}).item,null);
});
test("texnologiya başqa rubrikada da və təkrar cəhddə də hesablara getmir",async()=>{
  const T=require("../.github/scripts/video-tekrar.cjs");
  for(const x of [{movzu:"texnika"},{movzu:"qadcet"},{category:"texnologiya"},{hesab:"placitech_"},
    {tur:"hesab",movzu:"izah",title:"Kompüterlər maşınları fiziki düymə olmadan necə idarə edir"},
    {tur:"x",movzu:"maraqli",title:"Yeni smartfonun maraqlı funksiyaları"}]) assert.ok(T.texnologiya(x));
  for(const title of ["Bakıda yol bağlanıb","Futbolçuların oyun texnikası","Ağaca necə calaq vurulur","Telefon oğurlayan şəxs saxlanılıb"])
    assert.equal(T.texnologiya({title}),"");
  const dir=qovluq(), file=path.join(dir,"xeber.json");
  fs.writeFileSync(file,JSON.stringify({...JSON.parse(fs.readFileSync(file)),movzu:"texnika"}));
  for (const tekrar of [null,{nets:["instagram","facebook"],pt:1,cehd:1}]) {
    let calls=0;
    const r=await SV.paylas({dir,env:ENVP,now:NOW,state:SV.readState("/yoxdur",NOW),fetch:async()=>{calls++},log:()=>{},tekrar});
    assert.match(r.blok,/texnologiya/);
    assert.equal(calls,0);
  }
});

test("posting: the item becomes «gone» (s: 1) only when Facebook or Instagram took it; a failed post leaves it in the queue", async () => {
  const t = Math.floor(NOW / 1000), st = () => ({ ...SV.readState("/yoxdur", NOW), sq: { 9: { p: t - 600, t: t - 600, run: "1" } } });
  const ugursuz = st(), a = await SV.paylas({ dir: qovluq(), env: ENVP, now: NOW, state: ugursuz, fetch: platforma(true), log: () => {} });
  assert.deepEqual(a.posted, []);
  assert.equal(ugursuz.sq[9].s, undefined);
  const ugurlu = st(), b = await SV.paylas({ dir: qovluq(), env: ENVP, now: NOW, state: ugurlu, fetch: platforma(), log: () => {} });
  assert.ok(b.posted.length, JSON.stringify(b));
  assert.deepEqual([ugurlu.sq[9].s, ugurlu.sq[9].p], [1, 0]);
  assert.equal(VD.sahibNovbe(ugurlu, NOW, { items: [el("9")] }).item, null);
});

const canli = { ...ENVP, VIDEO_XEBER_CANLI: "1", VIDEO_INSTAGRAM: "0", VIDEO_FB_SERH: "0" };
test("sahibin videosu üçün saat həddində yalnız çatmayan şəbəkə növbəyə qayıdır", async () => {
  const state = SV.readState("/yoxdur", NOW), dir = qovluq();
  const env = { ...canli, GUNLUK_PLAN:"1" };
  state.instagram[VD.xId("9")] = NOW / 1000 - 60;
  for (let i=1;i<=4;i++) state.facebook[i] = NOW/1000 - i*600;
  const r = await SV.paylas({ dir, env, state, now:NOW, fetch:platforma(), log:()=>{} });
  assert.deepEqual(r.tekrarla, ["facebook"]);
  assert.equal(r.gozle.facebook,20);
  assert.deepEqual(r.failed,[]);
  const retry = await SV.paylas({ dir, env, state, now:NOW+22*60000, fetch:platforma(), log:()=>{},
    tekrar:{pt:NOW/1000,cehd:1,nets:r.tekrarla} });
  assert.deepEqual(retry.posted,["facebook"]);
  assert.equal(retry.tekrarla,undefined);
});
test("gecikən iş və paralel hesabın cavabı əvvəlki uğuru geri almır", () => {
  const D = require("../.github/scripts/video-durum.cjs");
  const state = { sq: { "ig-Key": { s: 1, p: 0, t: 5, nets: "instagram", bildirildi: 1 } } };
  for (const v of [{ p: 25 }, { s: 1, p: 0, nets: "facebook" }]) {
    D.birFerq({ state: [{ p: ["sq", "ig-Key"], v }] }, { state });
  }
  assert.deepEqual(state.sq["ig-Key"], { s: 1, p: 0, t: 5, nets: "instagram+facebook", bildirildi: 1 });
});
test("montajdan qabaq köhnələn xəbər yer tutmur, başqa qərarlar saxlanır", () => {
  const snap = { v: {}, sq: {}, skip: {} };
  const state = { v: { a: 30 }, _last: 30, sq: { b: { n: 3, qati: 1 } }, gs: { a: 22 } };
  SV.secimiQaytar(state, snap, { id: "a" });
  assert.equal(state.v.a, undefined);
  assert.equal(state._last, undefined);
  assert.equal(state.sq.b.qati, 1);
  assert.equal(state.gs.a, 22);
});
function kanalPaketi(sid) {
  const dir = qovluq(), file = path.join(dir, "xeber.json");
  const x = { ...JSON.parse(fs.readFileSync(file)), tur: "kanal", sahibId: sid };
  fs.writeFileSync(file, JSON.stringify(x));
  return { dir, x, state: { ...SV.readState("/yoxdur", NOW), sq: { [sid]: { p: NOW / 1000, t: NOW / 1000 } } } };
}
test("Canlı videoda müvəqqəti oxuma xətası bərpa olunur, naməlum hesab tarixçəsinə təkrar video getmir", async () => {
  for (const kesinti of [1, 2]) {
    const { dir, state } = kanalPaketi("tg-oxu_az-53223"), normal = platforma();
    let sorqu = 0, yukleme = 0;
    const fetch = async (url, init = {}) => {
      if (url.includes("/video_reels?fields=") && ++sorqu <= kesinti) throw new Error("offline");
      if (url.endsWith("/video_reels") && String(init.body).includes("upload_phase=start")) yukleme++;
      return normal(url, init);
    };
    const r = await SV.paylas({ dir, env: canli, state, now: NOW, fetch, log: () => {} });
    assert.deepEqual(r.posted, kesinti === 1 ? ["facebook"] : []);
    assert.equal(yukleme, kesinti === 1 ? 1 : 0);
    if (kesinti === 2) assert.deepEqual(r.failed, ["facebook"]);
  }
});
test("Telegram və Instagram növbəsi — uğurlu paylaşım yenidən seçilmir", async () => {
  for (const id of ["tg-oxu_az-53223", "ig-Cm9_r-Ab"]) {
    const { dir, state } = kanalPaketi(id);
    const res = await SV.paylas({ dir, env: canli, state, now: NOW, fetch: platforma(), log: () => {} });
    assert.deepEqual(res.posted, ["facebook"]);
    assert.equal(state.sq[id].s, 1);
    fs.writeFileSync(path.join(dir, "state.json"), JSON.stringify(state));
    const st = SV.readState(path.join(dir, "state.json"), NOW + 1000);
    assert.equal(VD.sahibNovbe(st, NOW + 1000, { items: [{ id, tur: "kanal" }] }).item, null);
    let calls = 0;
    await SV.paylas({ dir, env: canli, state: st, now: NOW + 1000, fetch: async () => { calls++; }, log: () => {} });
    assert.equal(calls, 0);
  }
});
test("FB emaldadır və ya son cavab itib — nə uğur yazılır, nə də kor təkrar planlanır", async () => {
  for (const itdi of [false, true]) {
    const id = "tg-oxu_az-53223", { dir, state } = kanalPaketi(id);
    const base = platforma();
    const fetch = async (u, o) => {
      if (itdi && String(o?.body).includes("upload_phase=finish")) throw Error("ECONNRESET");
      if (/fields=status&/.test(u)) return { ok: true, json: async () => ({ status: { video_status: "processing" } }) };
      return base(u, o);
    };
    const res = await SV.paylas({ dir, env: { ...canli, VIDEO_FB_WAIT_S: "0.02" }, state, now: NOW, fetch, log: () => {} });
    assert.deepEqual(res.posted, []);
    assert.deepEqual(res.gozleyir, ["facebook"]);
    assert.equal(res.tekrarla, undefined);
    assert.equal(state.sq[id].s, undefined);
    assert.equal(VD.sahibNovbe(state, NOW + 1000, { items: [{ id, tur: "kanal" }] }).item, null);
  }
});
test("təkrar uğurlu olanda kanal nömrəsi saxlanır, hər iki hesabın nəticəsi və bir bildiriş qalır", async () => {
  const sid = "ig-AsD_123", { dir, state, x } = kanalPaketi(sid);
  fs.writeFileSync(path.join(dir, "xeber.json"), JSON.stringify({ ...x, sahibBot: 1 }));
  const pt = NOW / 1000 - 60;
  state.pn = { [pt]: { n: [] } };
  const res = await SV.paylas({ dir, env: canli, state, now: NOW, fetch: platforma(), log: () => {}, tekrar: { pt, cehd: 1, nets: ["facebook"] } });
  assert.deepEqual(res.posted, ["facebook"]);
  SV.tekrarYaz({ state, x, tk: { nets: ["instagram"], pt, cehd: 1 }, res: { posted: ["instagram"], failed: [] }, t: NOW / 1000, ids: {} });
  assert.equal(state.sq[sid].nets, "facebook+instagram");
  let n = 0;
  for (let i = 0; i < 5; i++) await SV.tekrarBildir(state, { SAHIB_TELEGRAM: "1111", TELEGRAM_BOT_TOKEN: "test" }, async () => { n++; return { ok: true, json: async () => ({ ok: true }) }; });
  assert.equal(n, 0, "paylaşıldı mesajı sahibə getmir");
});
test("60 dəqiqə üzrə say hər hesabda ayrı aparılır, eyni FB videosu bir dəfə sayılır", () => {
  const posts = [1,2,3,4].map(id => ({ id, t: NOW - 5000, tip: "video" }));
  const st = { facebook: { a: NOW/1000 - 1, b: NOW/1000 - 20, c: NOW/1000 - 90, d: NOW/1000 - 100 } };
  assert.match(SV.saatHeddi(st, "facebook", [], NOW, canli), /həddi/);
  assert.equal(SV.saatHeddi(st, "instagram", [], NOW, canli), "");
  assert.equal(SV.saatHeddi({}, "facebook", [...posts.slice(0,3), posts[1], { tip: "sekil", t: NOW }], NOW, canli), "");
  assert.match(SV.saatHeddi({}, "facebook", posts, NOW, canli), /həddi/);
  assert.equal(SV.saatHeddi({}, "facebook", posts, NOW + 3600000, canli), "");
});
test("eyni mənbə daha köhnə vaxt daşıyırsa müddət uzanmır, köhnə namizəd yükləmədən çıxır", () => {
  const T = require("../.github/scripts/video-tekrar.cjs");
  const x = { id: "news", publishedAt: new Date(NOW).toISOString() };
  const articles = [{ id: "news", publishedAt: new Date(NOW - 240000).toISOString() }];
  assert.equal(T.xeberSon(x, canli, { articles }), NOW - 240000 + T.muddetMs(canli, false));
  const list = [0, NOW + 5, NOW - 240000, NOW - 239999].map(at => ({ at }));
  assert.deepEqual(T.vaxtindaOlanlar(list, NOW, canli, () => {}), [list[2], list[3]]);
  assert.equal(T.vaxtindaOlanlar(list, NOW, {}, () => {}), list);
});

test("X-də təlim videosu xəbər deyil, 4 dəqiqə həddi hadisə, naməlum mövzu və təkrar üçün qalır", () => {
  const T = require("../.github/scripts/video-tekrar.cjs"), VX = require("../.github/scripts/video-xeber.cjs");
  const at = NOW - 6 * 3600e3, title = "Məişət əşyalarını təmir etməyin praktik üsulu";
  const x = { tur:"x", kind:"x", movzu:"maraqli", title, publishedAt:new Date(at).toISOString() };
  const rows = [x,{...x,movzu:"xeber"},{...x,movzu:"idman"},{...x,movzu:""},{...x,title:"Bu gün təqdim edilən yeni təmir üsulu"},{...x,title:"Yeni məlumat"}];
  const pool = rows.map(a=>({at,c:a.title,x:{m:a.movzu}}));
  assert.deepEqual(T.vaxtindaOlanlar(pool,NOW,canli,()=>{},true),[pool[0]]);
  assert.deepEqual(T.vaxtindaOlanlar(pool,NOW,canli,()=>{}),[]);
  for(const a of [x,VX.storyFields(x)]) {
    assert.equal(T.xeberSon(a,canli),null);
    assert.equal(T.kohneRedd(a,{now:NOW,env:canli}),"");
  }
  for(const a of [...rows.slice(1),{...x,tur:"kanal"},{...x,tecili:true},{...x,qaynar:true},{...x,xeberSon:NOW-1}])
    assert.ok(T.vaxtRedd(T.xeberSon(a,canli),NOW));
  assert.deepEqual(T.vaxtindaOlanlar([0,NOW+1,NaN].map(t=>({...pool[0],at:t})),NOW,canli,()=>{},true),[]);
});

test("vaxtı bilinməyən namizəd ilk görünmə təzədirsə hazırlığa keçir, saatlarla köhnə hadisə keçmir", () => {
  const T = require("../.github/scripts/video-tekrar.cjs");
  const env = { ...canli, AZ_YAS_DEQ: "180", DX_YAS_DEQ: "720", VIDEO_KOHNE_DEQ: "180" };
  const log = () => {};
  const fresh = { at: 0, gs: Math.floor((NOW - 2 * 60e3) / 1000), id: "t" };
  const seenOld = { at: NaN, gs: Math.floor((NOW - 10 * 3600e3) / 1000), id: "k" };
  const none = { at: 0, id: "b" };
  const within = { at: NOW - 100 * 60e3, id: "y" };
  const hours = { at: NOW - 6 * 3600e3, id: "s" };
  assert.deepEqual(T.vaxtindaOlanlar([fresh, seenOld, none, within, hours], NOW, env, log), [fresh, within]);
  const xFresh = { at: NOW - 200 * 60e3, c: "partlayış olub", x: { m: "xeber" } };
  const xOld = { at: NOW - 20 * 3600e3, c: "partlayış olub", x: { m: "xeber" } };
  assert.deepEqual(T.vaxtindaOlanlar([xFresh, xOld], NOW, env, log, true), [xFresh]);
  assert.deepEqual(T.vaxtindaOlanlar([xFresh], NOW, { ...canli, DX_YAS_DEQ: "180" }, log, true), []);
  const stale = { id: "stale", tur: "xeber", title: "Köhnə hadisə", source: "APA", sourceUrl: "https://apa.az/x", publishedAt: new Date(NOW - 6 * 3600e3).toISOString() };
  assert.match(T.kohneRedd(stale, { now: NOW, env }), /köhnə hadisə/);
  assert.ok(T.vaxtRedd(T.xeberSon(stale, env), NOW, env));
  const gsOnly = { id: "gs", tur: "kanal", title: "Təzə", source: "Oxu.az", sourceUrl: "https://oxu.az/x", gs: Math.floor((NOW - 3 * 60e3) / 1000) };
  assert.equal(T.kohneRedd(gsOnly, { now: NOW, env }), "");
  assert.equal(T.vaxtRedd(T.xeberSon(gsOnly, env), NOW, env), "");
});

test("video-sahib.json: the five items lost on 02.12 carry «tekrar» (the coordinator's decision), the others do not", () => {
  const items = VD.sahibOxu(), geri = ["2127722725783540045", "2127704271181455542", "2127738985334337857", "2127560812919443522", "2127724137548329003"];
  assert.deepEqual(items.filter(x => x.tekrar && /Videonu yoxla/.test(x.tekrarQeyd)).map(x => x.id).sort(), [...geri].sort());
  for (const x of items.filter(x => geri.includes(x.id))) assert.ok(Date.parse(x.tekrar) > Date.parse("2026-12-02T09:00:00Z") && /Videonu yoxla/.test(x.tekrarQeyd), x.id);
});
