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
  fs.writeFileSync(path.join(dir, "video.json"), JSON.stringify({ cover_s: 1.5, duration: 63.4, tam: true, klipSon: 60.1 }));
  return dir;
}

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

test("video-sahib.json: the five items lost on 02.12 carry «tekrar» (the coordinator's decision), the others do not", () => {
  const items = VD.sahibOxu(), geri = ["2127722725783540045", "2127704271181455542", "2127738985334337857", "2127560812919443522", "2127724137548329003"];
  assert.deepEqual(items.filter(x => x.tekrar && /Videonu yoxla/.test(x.tekrarQeyd)).map(x => x.id).sort(), [...geri].sort());
  for (const x of items.filter(x => geri.includes(x.id))) assert.ok(Date.parse(x.tekrar) > Date.parse("2026-12-02T09:00:00Z") && /Videonu yoxla/.test(x.tekrarQeyd), x.id);
});
