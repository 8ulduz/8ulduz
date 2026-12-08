// Seçim sürəti (sahib, 2026-12-08: «bir video nə qədər çəkir?»): isti seçim dövrəsi 50 dəq əvəzinə 10 dəq; sahibin növbəsi fasiləni və saatın
// 4 yerini gözləmir — sahibi göndərdiyi link birbaşa sınanır.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs"), path = require("path");
const SV = require("../.github/scripts/sosial-video.cjs");

test("seçim sürəti: warm selection loop default is 10 minutes; owner queue is tried during the gap and when the hour is full", () => {
  assert.equal(SV.istiOptions({ VIDEO_ISTI: "1" }).s, 600);
  assert.equal(SV.istiOptions({ VIDEO_ISTI: "1", VIDEO_ISTI_S: "1200" }).s, 1200, "dəyişən ilə dəyişir");
  const src = fs.readFileSync(path.join(__dirname, "..", ".github/scripts/sosial-video.cjs"), "utf8");
  assert.equal((src.match(/sahibin növbəsi — fasilə gözlənilmədi/g) || []).length, 1);
  assert.equal((src.match(/sahibin növbəsi — saatın hədəfi gözlənilmədi/g) || []).length, 1);
  // Saat dolu olanda sahib yoxlaması düstur döngəsindən əvvəldir.
  assert.ok(src.indexOf("if (D.dolu && env.SAHIB_FASILE") < src.indexOf("for (const nov of D.sira)"));
});

const os = require("os");
const VD = require("../.github/scripts/video-dunya.cjs");
test("sahib queue: an owner's link does not wait for the gap between videos or for the hour's 4 places; SAHIB_FASILE=0 restores waiting", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "secim-"));
  const ilk = JSON.parse(fs.readFileSync(path.join(__dirname, "..", ".github", "video-sahib.json"), "utf8")).items[0];
  const NOW = Date.UTC(2026, 11, 2, 8, 0);
  const env = { VIDEO_ACAR: "1", MARAQLI_VIDEO: "0", HESAB_VIDEO: "0", X_VIDEO: "0", DUNYA_VIDEO: "0", TELEGRAM_VIDEO: "0", INSTAGRAM_VIDEO: "0" };
  const out = { id: VD.xId(ilk.id), tur: "x", title: "Pişik", text: "Pişik.", sahib: ilk.id, menbeVideo: { file: "x.mp4" } };
  const yox = () => async () => null;
  const run = async (state, e, logs) => SV.sec({ articles: [], env: e, now: NOW, state, dir, log: s => logs.push(s), xvideo: async a => (a.sahib ? out : null), kanal: yox(), hesab: yox(), dunya: yox(), maraqli: yox() });

  // Fasilə: 2 dəqiqə əvvəl video gedib.
  let st = SV.readState("/yoxdur", NOW); st._last = NOW / 1000 - 120;
  let logs = [], x = await run(st, env, logs);
  assert.equal(x?.sahib, ilk.id, logs.join(" | "));
  assert.ok(logs.some(s => /sahibin növbəsi — fasilə gözlənilmədi/.test(s)), logs.join(" | "));
  st = SV.readState("/yoxdur", NOW); st._last = NOW / 1000 - 120; logs = [];
  x = await run(st, { ...env, SAHIB_FASILE: "0" }, logs);
  assert.equal(x, null, logs.join(" | "));

  // Saatın 4 yeri dolub (son 60 dəqiqədə Instagram-a 4 video), fasilə bitib.
  const dolu = () => { const s = SV.readState("/yoxdur", NOW); s._last = NOW / 1000 - 20 * 60; s.pn = {};
    for (let i = 1; i <= 4; i++) s.pn[Math.floor(NOW / 1000 - i * 10 * 60 + 20 * 60 - 1)] = { n: ["instagram"], tur: "x", sc: NOW / 1000 - i * 600 };
    return s; };
  const d0 = dolu(); logs = [];
  x = await run(d0, env, logs);
  assert.equal(x?.sahib, ilk.id, logs.join(" | "));
  assert.ok(logs.some(s => /saatın hədəfi gözlənilmədi/.test(s)), logs.join(" | "));
  logs = []; x = await run(dolu(), { ...env, SAHIB_FASILE: "0" }, logs);
  assert.equal(x, null, logs.join(" | "));
});
