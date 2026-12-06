// Facebook və YouTube-da yer sırası (sahib, 2026-12-03: «FB və YT-də sahib → AZ → qalanı»; koordinator, 2026-12-06, «E»): gündüz dünya/X
// yerləri doldurur, axşam Azərbaycan hadisəsi və sahibin videosu yenə gedir. Əvvəl Facebook-un 30-luq həddi ilk gələnə gedirdi.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const SV = require("../.github/scripts/sosial-video.cjs");
const Y = require("../.github/scripts/youtube.cjs");

const GUN = Date.parse("2026-12-07T04:00:00Z");   // 08:00 Bakı
const DUNYA = { tur: "x", title: "Premyer Liqa matçında Kunya sürüşərək Mançester Yunayted qapısına qol vurub" };
const AZ = { tur: "kanal", title: "Bakıda leysan yağış Masazır qəsəbəsini yenidən suya qərq edib" };
const SAHIB = { tur: "x", title: "Taxta padvondan mətbəx üçün işlək çanağın hazırlanması", sahib: "sahib-7" };

test("fbSinif: hot → owner → Azerbaijan (same function as the formula) → world/X, hesab", () => {
  assert.equal(SV.fbSinif({ ...DUNYA, qaynar: { say: 6 } }), "qaynar");
  assert.equal(SV.fbSinif(SAHIB), "sahib");
  assert.equal(SV.fbSinif({ tur: "x", tam: true }), "sahib");
  assert.equal(SV.fbSinif({ tur: "kanal", elIle: true }), "sahib");
  assert.equal(SV.fbSinif(AZ), "az");
  assert.equal(SV.fbSinif({ tur: "kanal", title: "Elon Mask Texas ştatında nəhəng çip istehsalı zavodunun tikintisini elan edib" }), "dx", "mövzusu dünya olan kanal videosu");
  assert.equal(SV.fbSinif(DUNYA), "dx");
  assert.equal(SV.fbSinif({ tur: "hesab", title: "Bakıda usta" }), "hesab");
});

test("Facebook: world/X fills the day from 08:00 every 40 minutes — it stops at 18; in the evening Azerbaijan videos and the owner's video still go; the last slot stays for a hot story", () => {
  const state = { facebook: {} };
  const go = (x, t) => { const r = SV.fbNovbe(state, t, x, {}); if (!r) state.facebook[`${x.tur}-${t}`] = t / 1000; return r; };
  let dx = 0, son = "";
  for (let t = GUN; t < GUN + 16 * 3600e3; t += 40 * 60e3) { const r = go(DUNYA, t); if (!r) dx++; else son = r; }
  assert.equal(dx, 18);
  assert.match(son, /dünya\/X videosu — 24 saatda 18 Reels, qalan 12 yer sahib, qaynar və Azərbaycan videosuna saxlanır \(dünya\/X\/hesab həddi 18\)/);
  // Axşam (20:00-dan): Azərbaycan hadisəsi hər 25 dəqiqədən 11 dəfə, sonra sahibin videosu iki dəfə.
  const axsam = GUN + 12 * 3600e3;
  let az = 0, sahib = 0, azRedd = "";
  for (let t = axsam; t < axsam + 11 * 25 * 60e3; t += 25 * 60e3) { const r = go(AZ, t); if (!r) az++; else azRedd = r; }
  for (const t of [axsam + 5 * 3600e3, axsam + 5.5 * 3600e3]) if (!go(SAHIB, t)) sahib++;
  assert.equal(az, 10, azRedd);
  assert.match(azRedd, /Azərbaycan videosu — 24 saatda 28 Reels, son 2 yer qaynar hadisəyə və sahibin videosuna saxlanır/);
  assert.equal(sahib, 1, "29-cu yer sahibindir");
  assert.match(SV.fbNovbe(state, axsam + 6 * 3600e3, SAHIB, {}), /sahibin videosu — 24 saatda 29 Reels, son yer qaynar hadisəyə saxlanır/);
  assert.equal(SV.fbNovbe(state, axsam + 6 * 3600e3, { ...AZ, qaynar: { say: 8 } }, {}), "", "30-cu yer qaynarındır");
  // Əvvəlki qayda (ilk gələnə): dünya/X 24 yer tuturdu, axşam Azərbaycana 6 qalırdı.
  const kohne = { facebook: {} };
  let kdx = 0;
  for (let t = GUN; t < GUN + 16 * 3600e3; t += 40 * 60e3) if (!SV.fbNovbe(kohne, t, DUNYA, { FB_DX_HEDD: "28" })) { kohne.facebook[t] = t / 1000; kdx++; }
  assert.equal(kdx, 24);
});

test("YouTube: world/X takes the free slots up to 6 of 10; in the evening Azerbaijan up to 8, the owner's video the 9th, a hot story the 10th", () => {
  const sec0 = GUN / 1000, state = { posted: {}, last: 0 };
  const yukle = (m, sec) => { const v = { m, prio: 0, pille: Y.pilleOf(m) }; const r = Y.novbeReason(v, state, sec); if (!r) { state.posted[`p${Object.keys(state.posted).length}`] = { t: sec, v: "v", k: m.kind || "xeber" }; state.last = sec; } return r; };
  let dx = 0, son = "";
  for (let s = sec0; s < sec0 + 12 * 3600; s += 150 * 60) { const r = yukle({ kind: "x" }, s); if (!r) dx++; else son = r; }
  assert.equal(dx, 5, son);   // ritm 144 dəq: 12 saatda 5
  for (let s = sec0 + 12 * 3600; s < sec0 + 13 * 3600; s += 150 * 60) if (!yukle({ kind: "x" }, s)) dx++;
  assert.ok(dx <= 6, String(dx));
  const axsam = sec0 + 13 * 3600;
  let az = 0;
  for (let s = axsam; s < axsam + 6 * 3600; s += 100 * 60) if (!yukle({ kind: "kanal" }, s)) az++;
  const n = Object.keys(state.posted).length;
  assert.equal(n, 8, `Azərbaycan 8-ə qədər (${dx} dünya/X + ${az} Azərbaycan)`);
  assert.equal(yukle({ kind: "x", sahib: 1 }, axsam + 7 * 3600), "", "9-cu yer sahibindir");
  assert.match(yukle({ kind: "kanal" }, axsam + 9 * 3600), /qalan yer qaynar hadisəyə və sahibin videosuna saxlanır|qalan yer qaynar hadisəyə saxlanır/);
  assert.equal(yukle({ qaynar: 1 }, axsam + 9 * 3600 + 60), "", "10-cu yer qaynarındır");
});
