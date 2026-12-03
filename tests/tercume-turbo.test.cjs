// Tərcümə olunan danışıq large-v3-turbo ilə (koordinator, 2026-12-03). Ms. Rachel [26]: «small» «Yes, have a baby» yazdı, large-v3 və
// large-v3-turbo səsdə «Yes, Habibi» eşidir (ölçü işi 47089142128: 64.68–65.52 s, 0,81); tərcümənin məna qapısı haqlı olaraq rədd etdi.
// İndi danışıq tərcüməyə gedəcəksə (xariciDanisiq) fayl turbo ilə bir də yazılır; alınmasa small qalır. Whisper saxtadır.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs"), os = require("os"), path = require("path");
const VY = require("../.github/scripts/video-yazi.cjs");
const D = require("../.github/scripts/video-dil.cjs").dil();

const seg = (...m) => m.map((x, i) => ({ b: i * 2.4, s: i * 2.4 + 2.4, m: x }));
const SMALL = { audio: true, dil: "en", dil_p: 0.996, soz: 198, nitq_s: 73.3, metn: "x", hisseler: seg("And say, oh, is everyone gonna learn Arabic now?", "Yes, have a baby.", "Like it's just, it's beautiful.") };
const TURBO = { audio: true, dil: "en", dil_p: 0.997, soz: 197, nitq_s: 73.1, metn: "y", hisseler: seg("And say, oh, is everyone going to learn Arabic now?", "Yes, Habibi.", "Like, it's just, it's beautiful.") };
function whisper(cavab) {
  const cagiris = [];
  const run = (cmd, args, o) => {
    if (args[0] === "-c") return { status: 0 };
    cagiris.push({ model: o.env.YAZI_MODEL || "small", qov: o.env.YAZI_QOVLUQ || "", saniye: o.env.YAZI_SANIYE });
    return { stdout: JSON.stringify(cavab(o.env.YAZI_MODEL || "small")) + "\n" };
  };
  return { run, cagiris };
}

test("foreign speech that will be translated is written again with large-v3-turbo (from the listening cache): Rachel [26] becomes «Yes, Habibi»", () => {
  const qov = fs.mkdtempSync(path.join(os.tmpdir(), "asr-")), w = whisper(m => (m === "large-v3-turbo" ? TURBO : SMALL)), logs = [];
  const y = VY.yaz("rachel.mp4", { env: { VIDEO_DINLE_QOVLUQ: qov, YAZI_SANIYE: "120" }, log: s => logs.push(s), run: w.run });
  assert.deepEqual(w.cagiris, [{ model: "small", qov: "", saniye: "120" }, { model: "large-v3-turbo", qov, saniye: "120" }], "eyni pəncərə (tam tərcümə 120 s), model keşdən");
  assert.equal(y.model, "large-v3-turbo");
  assert.deepEqual(y.small, { soz: 198, hisse: 3 });
  assert.equal(VY.seqmentler(y, 120)[1].m, "Yes, Habibi.");
  assert.equal(VY.xariciDanisiq(y, D, {}), true);
  assert.ok(logs.some(s => /^video: danışığın yazısı — tərcümə üçün large-v3-turbo: 197 söz, 3 hissə \(small: 198 söz, 3 hissə; \+[\d.]+ s\)$/.test(s)), logs.join("\n"));
});

test("turbo fails (time limit, memory, another language, no segments): small stays and the log says «turbo alınmadı»; YAZI_TERCUME_TURBO=0 switches it off", () => {
  for (const [ad, tb, sebeb] of [["xəta", { xeta: "Killed" }, null], ["dil", { ...TURBO, dil: "es" }, /dil fərqlidir \(es\)/], ["hissə", { ...TURBO, hisseler: [{ b: 0, s: 1, m: "..." }] }, /hissə yoxdur/]]) {
    const w = whisper(m => (m === "large-v3-turbo" ? tb : SMALL)), logs = [];
    const y = VY.yaz("v.mp4", { env: {}, log: s => logs.push(s), run: w.run });
    assert.equal(y.model, undefined, ad);
    assert.equal(VY.seqmentler(y)[1].m, "Yes, have a baby.", ad);
    assert.ok(logs.some(s => /^video: danışığın yazısı — turbo alınmadı \(.+, [\d.]+ s\) — tərcümə small yazısı ilə$/.test(s) && (!sebeb || sebeb.test(s))), `${ad}: ${logs.join(" | ")}`);
    assert.equal(w.cagiris.length, 2, ad);
  }
  const w = whisper(() => SMALL);
  VY.yaz("v.mp4", { env: { YAZI_TERCUME_TURBO: "0" }, log: () => {}, run: w.run });
  assert.deepEqual(w.cagiris.map(c => c.model), ["small"]);
});

test("no translation, no second write: Azerbaijani speech, too few words, no audio; the unsure az/tr second opinion is already turbo (no third write)", () => {
  for (const [ad, c] of [["azərbaycanca", { ...SMALL, dil: "az" }], ["az söz", { ...SMALL, soz: 2 }], ["səs yoxdur", { audio: false }]]) {
    const w = whisper(() => c);
    VY.yaz("v.mp4", { env: {}, log: () => {}, run: w.run });
    assert.deepEqual(w.cagiris.map(x => x.model), ["small"], ad);
  }
  // İkinci rəy (az 0,6 → turbo «tr 0,95»): yazı artıq turbodur — üçüncü yazı yoxdur.
  const qov = fs.mkdtempSync(path.join(os.tmpdir(), "asr-"));
  const w = whisper(m => (m === "large-v3-turbo" ? { ...TURBO, dil: "tr", dil_p: 0.95 } : { ...SMALL, dil: "az", dil_p: 0.6 }));
  const y = VY.yaz("v.mp4", { env: { VIDEO_DINLE_QOVLUQ: qov }, log: () => {}, run: w.run });
  assert.deepEqual(w.cagiris.map(x => x.model), ["small", "large-v3-turbo"]);
  assert.equal(y.model, "large-v3-turbo");
  // Model artıq turbo seçilibsə (YAZI_MODEL) — bir yazı.
  const w2 = whisper(() => TURBO);
  VY.yaz("v.mp4", { env: { YAZI_MODEL: "large-v3-turbo" }, log: () => {}, run: w2.run });
  assert.equal(w2.cagiris.length, 1);
});

test("every translation path takes its segments from VY.yaz (source clip, world, X, account, channel) — the turbo write needs no change there; sparse lists ship video-dil", () => {
  const src = f => fs.readFileSync(path.join(__dirname, "..", ".github", "scripts", f), "utf8");
  for (const [f, re] of [["sosial-video.cjs", /const y = VY\.yaz\(path\.join\(dir, got\.mv\.file\)/], ["video-dunya.cjs", /const y = \(deps\.yaz \|\| VY\.yaz\)\(path\.join\(dir, M\.FAYL\)/], ["video-dunya.cjs", /y = \(deps\.yaz \|\| VY\.yaz\)\(yer,/],
    ["video-kanal.cjs", /const y = \(deps\.yaz \|\| VY\.yaz\)\(path\.join\(dir, M\.FAYL\)/]]) assert.match(src(f), re, f);
  assert.match(src("video-hesab.cjs"), /VY\.yaz\(|deps\.yaz \|\| VY\.yaz/);
  for (const wf of ["sosial-video.yml", "video-yeniden.yml"]) {
    const y = fs.readFileSync(path.join(__dirname, "..", ".github", "workflows", wf), "utf8");
    for (const m of y.matchAll(/sparse-checkout: \|\n([\s\S]*?)\n\s*sparse-checkout-cone-mode/g)) {
      const list = m[1].split("\n").map(s => s.trim());
      if (list.includes(".github/scripts/video-yazi.cjs")) assert.ok(list.includes(".github/scripts/video-dil.cjs") && list.includes(".github/video-dil/"), `${wf}: video-dil`);
    }
  }
});

test("cache: the same file is written by turbo once — later cycles (the channel clip seen 320 times on 02–03.12) read it from memory or the cache file; a failure is not retried in the same run", () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "turbo-kes-")), file = path.join(d, "klip.mp4"), kes = path.join(d, "yazi-turbo.json");
  fs.writeFileSync(file, Buffer.alloc(2048, 3));
  VY._turboSifirla();
  const w = whisper(m => (m === "large-v3-turbo" ? TURBO : SMALL)), logs = [];
  const env = { YAZI_TURBO_KES: kes };
  assert.equal(VY.yaz(file, { env, log: s => logs.push(s), run: w.run }).model, "large-v3-turbo");
  assert.equal(VY.yaz(file, { env, log: s => logs.push(s), run: w.run }).model, "large-v3-turbo");
  assert.deepEqual(w.cagiris.map(c => c.model), ["small", "large-v3-turbo", "small"], "ikinci dövrədə turbo yoxdur");
  assert.ok(logs.some(s => /^video: danışığın yazısı — tərcümə üçün large-v3-turbo keşdən \(197 söz, 3 hissə\)$/.test(s)), logs.join("\n"));
  // Yeni iş (yaddaş boş): keş faylından.
  VY._turboSifirla();
  const w2 = whisper(m => (m === "large-v3-turbo" ? TURBO : SMALL));
  assert.equal(VY.seqmentler(VY.yaz(file, { env, log: () => {}, run: w2.run }))[1].m, "Yes, Habibi.");
  assert.deepEqual(w2.cagiris.map(c => c.model), ["small"]);
  // Başqa fayl — başqa açar; alınmayan turbo bu işdə bir də sınanmır.
  const f2 = path.join(d, "b.mp4"); fs.writeFileSync(f2, Buffer.alloc(2048, 4));
  const w3 = whisper(m => (m === "large-v3-turbo" ? { xeta: "Killed" } : SMALL));
  VY.yaz(f2, { env, log: () => {}, run: w3.run }); VY.yaz(f2, { env, log: () => {}, run: w3.run });
  assert.deepEqual(w3.cagiris.map(c => c.model), ["small", "large-v3-turbo", "small"]);
  assert.deepEqual(Object.keys(JSON.parse(fs.readFileSync(kes, "utf8"))).length, 1, "alınmayan diskə yazılmır");
  const wf = fs.readFileSync(path.join(__dirname, "..", ".github", "workflows", "sosial-video.yml"), "utf8"), sec = wf.slice(wf.indexOf("- name: Xəbər seç"), wf.indexOf("\n      - ", wf.indexOf("- name: Xəbər seç") + 10));
  assert.match(sec, /YAZI_TURBO_KES: \.sosial-video\/yazi-turbo\.json/, "keş video vəziyyətinin qovluğundadır (seçən saxlayır)");
});
