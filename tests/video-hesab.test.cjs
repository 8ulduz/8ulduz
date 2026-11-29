// İstənilən hesabdan video (sahib, 2026-11-29: «istənilən hesabdan götürək»; .github/scripts/video-hesab.cjs, .github/video-hesablar.json).
// Şəbəkə, Gemini və ffmpeg yoxdur: Business Discovery, mətn, fayl və kadr yoxlaması saxtadır.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs"), os = require("os"), path = require("path");
const H = require("../.github/scripts/video-hesab.cjs");
const SV = require("../.github/scripts/sosial-video.cjs");

const root = path.join(__dirname, "..");
const read = f => fs.readFileSync(path.join(root, f), "utf8");
const NOW = Date.parse("2026-11-29T10:00:00Z");
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), "hesab-"));
const iso = ms => new Date(ms).toISOString();
const app = require("../.github/scripts/topics.cjs").loadApp(root);
const xarici = a => app.xariciPozur(a);
const UZUN = "Блогер распаковывает новый смартфон Honor с выдвижной камерой и показывает, как она работает при съёмке видео и фото.";
const reel = (id, o = {}) => ({ id, media_product_type: "REELS", media_url: `https://cdn.ig.example/${id}.mp4`, permalink: `https://www.instagram.com/reel/${id}/`,
  timestamp: iso(NOW - 3 * 3600e3), caption: UZUN, view_count: 100000, ...o });

test("hesab: the list file — the owner's accounts, closed-file and inactive accounts out, bad names and opposition names dropped", () => {
  const { list, atilan } = H.hesablar();
  assert.deepEqual(list.map(m => m.hesab), ["misteralexandross", "lebedkoss", "ars_service_sakh", "stellan.lab", "sherlock.znaet", "ai_grnero"]);
  assert.deepEqual(atilan, []);
  const f = path.join(tmp(), "h.json");
  fs.writeFileSync(f, JSON.stringify({ hesablar: [{ hesab: "@ok.acc" }, { hesab: "pis ad!" }, { hesab: "xx", aktiv: false }] }));
  const r = H.hesablar(f);
  assert.deepEqual(r.list.map(m => m.hesab), ["ok.acc"]);
  assert.equal(r.atilan.length, 1);
});

test("hesab: filters — closed file, used, short caption (no facts), film/clip, Azerbaijan/leadership topic from a foreign source", () => {
  const m = { hesab: "misteralexandross" }, o = H.options({}), st = SV.readState("/yoxdur", NOW), arg = { now: NOW, o, state: st, policy: xarici };
  assert.deepEqual(H.suz(H.namized(reel("1"), m), arg), {});
  assert.equal(H.suz(H.namized(reel("2", { media_url: undefined }), m), arg).bos, "fayl bağlıdır");
  assert.match(H.suz(H.namized(reel("3", { caption: "😂😂 #авто" }), m), arg).yox, /mətn qısadır/);
  assert.match(H.suz(H.namized(reel("4", { caption: `${UZUN} Официальный трейлер фильма, премьера сериала.` }), m), arg).yox || "", /film|xarici/);
  assert.match(H.suz(H.namized(reel("5", { caption: `${UZUN} Президент Азербайджана Ильхам Алиев посмотрел.` }), m), arg).yox, /xarici mənbə qaydası/);
  const c = H.namized(reel("6"), m); st.hv = { [c.id]: NOW / 1000 };
  assert.equal(H.suz(c, arg).bos, "işlənib", "eyni video bir dəfə");
  // Tezlik: gündə 6, ara 120 dəq; söndürmə.
  const s2 = SV.readState("/yoxdur", NOW);
  assert.equal(H.due(s2, NOW, H.options({})), "");
  s2.hv = { a: NOW / 1000 - 3600 };
  assert.match(H.due(s2, NOW, H.options({})), /ara 120 dəq/);
  s2.hv = Object.fromEntries(Array.from({ length: 6 }, (_, i) => [`h${i}`, NOW / 1000 - 3 * 3600 * (i + 1)]));
  assert.match(H.due(s2, NOW, H.options({})), /hədd 6/);
  assert.match(H.due(SV.readState("/yoxdur", NOW), NOW, H.options({ HESAB_VIDEO: "0" })), /HESAB_VIDEO=0/);
  assert.equal(H.sebekeSondu("youtube", { HESAB_YOUTUBE: "0" }), true);
  assert.equal(H.sebekeSondu("facebook", {}), false);
});

test("hesab: selection — official file only, author credited on screen, blood check is a closed gate (no check → no video), the next candidate after a rejection", async () => {
  const dir = tmp(), logs = [], st = SV.readState("/yoxdur", NOW);
  const media = [reel("11", { view_count: 900000 }), reel("12", { view_count: 50000 })];
  const deps = (kadr) => ({ igHesab: async () => "17841", igMedia: async h => ({ media: h === "misteralexandross" ? media : [] }), indir: async (u, file) => { fs.writeFileSync(file, "x"); return ""; },
    metnYaz: async c => ({ title: "Bloger mexaniki kameralı yeni smartfonu sınaqdan keçirir", text: "t ".repeat(5) }), kadrYoxla: kadr });
  let x = await H.hazirla({ now: NOW, state: st, env: { FB_PAGE_TOKEN: "t" }, policy: xarici, dir, log: s => logs.push(s), deps: deps(async () => ({ ok: true })) });
  assert.equal(x.tur, "hesab");
  assert.equal(x.kind, "hesab");
  assert.equal(x.menbeVideo.kredit, "@misteralexandross (Instagram)");
  assert.equal(x.menbeVideo.url, "https://cdn.ig.example/11.mp4", "ən çox baxılan; fayl Business Discovery-nin media_url-udur");
  assert.equal(x.muellif, "@misteralexandross");
  // Kadr yoxlanmadı (Gemini, ffmpeg) — başqa müəllifin videosu getmir.
  const st2 = SV.readState("/yoxdur", NOW);
  x = await H.hazirla({ now: NOW, state: st2, env: { FB_PAGE_TOKEN: "t" }, policy: xarici, dir, log: s => logs.push(s), deps: deps(async () => ({ kecdi: "Gemini cavab vermir" })) });
  assert.equal(x, null);
  assert.ok(logs.some(s => /kadrlar yoxlanmadı .* hesab videosu yoxdur/.test(s)));
  // Qan/meyit: rədd olunan bir də sınanmır, növbəti namizəd.
  const st3 = SV.readState("/yoxdur", NOW); let n = 0;
  x = await H.hazirla({ now: NOW, state: st3, env: { FB_PAGE_TOKEN: "t" }, policy: xarici, dir, log: () => {}, deps: deps(async () => (n++ ? { ok: true } : { dayan: "qan" })) });
  assert.equal(x.menbeVideo.url, "https://cdn.ig.example/12.mp4");
  assert.equal(Object.keys(st3.skip).length, 1);
  assert.equal(await H.hazirla({ now: NOW, state: SV.readState("/yoxdur", NOW), env: { FB_PAGE_TOKEN: "t", HESAB_VIDEO: "0" }, policy: xarici, dir, log: () => {}, deps: deps(async () => ({ ok: true })) }), null);
  await assert.rejects(H.hazirla({ now: NOW, state: st, env: {}, dir, log: () => {} }), /xariciPozur/);
});

test("hesab: the Azerbaijani commentary must hit one of the 15 directions and pass the foreign-source rule; Gemini down → try again next cycle", async () => {
  const c = H.namized(reel("21"), { hesab: "misteralexandross" });
  const gem = j => async (url) => (/models\?pageSize/.test(url) ? { ok: true, json: async () => ({ models: [] }) }
    : { ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text: JSON.stringify(j) }] } }] }) });
  const env = { GEMINI_API_KEY: "g", VIDEO_GEMINI_WAIT_MS: "0" };
  const yumor = { uygun: true, basliq: "Usta müştəriyə maşının axşam hazır olacağını deyir", text: "Usta müştəriyə maşının axşam hazır olacağını deyir. Müştəri gülümsəyir. Söhbət zarafatla bitir.", etiket: ["avto"] };
  let r = await H.metnYaz(c, { env, fetch: gem(yumor), policy: xarici, log: () => {} });
  assert.match(r.yox, /15 istiqamətdən heç biri deyil/);
  r = await H.metnYaz(c, { env, fetch: gem({ uygun: false }), policy: xarici, log: () => {} });
  assert.match(r.yox, /bu paylaşımdan video olmur/);
  r = await H.metnYaz(c, { env: {}, fetch: gem(yumor), policy: xarici, log: () => {} });
  assert.match(r.gec, /GEMINI_API_KEY/);
});

test("hesab: wiring — after our own news (only when no story fits), per-network switches, YouTube off by default, foreign rule in montage/TikTok/YouTube", () => {
  const sv = read(".github/scripts/sosial-video.cjs");
  const i = sv.indexOf("const r = await xeberSec(xArgs, false);"), j = sv.indexOf("const x = await hesabSec(");
  assert.ok(i > 0 && j > i, "hesab videosu öz xəbər videomuzdan sonra");
  assert.match(sv, /if \(x\.tur === "hesab" && VHS\.sebekeSondu\(net\.name, env\)\)/);
  assert.match(sv, /hv: keep\(s\.hv\)/);
  assert.match(read(".github/scripts/youtube.cjs"), /const ATLA = "maraqli,valyuta,bazar,icmal,dunya,x,hesab";/);
  assert.match(read(".github/scripts/tiktok.cjs"), /m\.kind === "hesab" && process\.env\.HESAB_TIKTOK === "0"/);
  const wf = read(".github/workflows/sosial-video.yml");
  assert.match(wf, /options: \[avtomatik, hava, xeber, maraqli, dunya, x, kanal, hesab\]/);
  for (const k of ["HESAB_VIDEO", "HESAB_GUNDE", "HESAB_FACEBOOK", "HESAB_INSTAGRAM"]) assert.ok(wf.includes(`${k}: \${{ vars.${k} }}`), k);
  assert.ok(wf.includes(".github/video-hesablar.json") && wf.includes(".github/scripts/video-hesab.cjs"), "checkout");
});
