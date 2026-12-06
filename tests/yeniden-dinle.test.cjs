// Hədəfli yenidən dinləmə (koordinator, 2026-12-06). Ms. Rachel [26]: small «Yes, have a baby» yazdı, large-v3 və large-v3-turbo səsdə
// «Yes, Habibi» eşidir (ölçü işi 47089142128: 64,68–65,52 s, 0,81). Bütöv faylı turbo ilə yazmaq bölgünü pozurdu (11 hissə, «their mom
// donnie»). İndi bölgü small-ındır; məna qapısı hissəni rədd edəndə yalnız o hissə turbo ilə bir də dinlənir, orijinal düzəlir, tərcümə
// onunla yenidən soruşulur, qapı yenə yoxlayır. Whisper və Gemini saxtadır.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs"), path = require("path");
const VY = require("../.github/scripts/video-yazi.cjs");

const SEGS = [
  { b: 61.7, s: 64.4, m: "and say, oh, is everyone gonna learn Arabic now?" },
  { b: 64.4, s: 66.8, m: "Yes, have a baby." },
  { b: 66.8, s: 68.4, m: "Like it's just, it's beautiful." },
];
const TR = { seqmentler: [
  { b: 61.7, s: 64.4, az: "və deyirlər ki, indi hamı ərəbcə öyrənəcək?" },
  { b: 64.4, s: 66.8, az: "Bəli, uşağım var." },
  { b: 66.8, s: 68.4, az: "Sadəcə, bu, gözəldir." },
], ehate: 1 };
const ENV = { GEMINI_API_KEY: "g" };
// Redaktor: orijinalı «have a baby» olan sətri rədd edir (mənasızdır), «Habibi»-ni qəbul edir. Tərcüməçi orijinala görə yazır.
function model() {
  const sorgu = [];
  const gemini = async p => {
    sorgu.push(p);
    if (/tərcümə redaktorusan/.test(p)) {
      const setirler = [...p.matchAll(/^\[(\d+)\] orijinal: «(.*)» \| altyazı: «(.*)»$/gm)].map(([, n, m, az]) => {
        const sehv = /have a baby/.test(m) || /uşağım var/.test(az);
        return { n: Number(n), ok: !sehv, sebeb: sehv ? "'Yes, have a baby' mənasızdır" : "" };
      });
      return JSON.stringify({ basliq: { ok: true }, setirler });
    }
    const habibi = /\[2\] «Yes, Habibi\.»/.test(p);
    return JSON.stringify({ setirler: [{ n: 2, az: habibi ? "Bəli, əzizim." : "Bəli, uşaq dünyaya gətir." }] });
  };
  return { gemini, sorgu };
}

test("Rachel [26]: the rejected segment is re-listened with turbo, the original becomes «Yes, Habibi.», the re-translation uses it and the second check passes", async () => {
  const m = model(), logs = [], dinlenen = [];
  const dinle = async segs => { for (const seg of segs) dinlenen.push([seg.b, seg.s, seg.m]); return segs.map(() => ({ metn: "Yes, Habibi.", s: 7.4 })); };
  const r = await VY.tercumeMena(TR, SEGS, { title: "Rachel ərəb adlarına qarşı irqçiliyi tənqid edib", kod: "en", env: ENV, gemini: m.gemini, log: s => logs.push(s), dinle });
  assert.deepEqual(dinlenen, [[64.4, 66.8, "Yes, have a baby."]], "yalnız rədd olunan hissə dinlənir, bölgü small-ındır");
  assert.ok(logs.includes("tərcümə (yenidən dinləmə): [2] small «Yes, have a baby.» → large-v3-turbo «Yes, Habibi.» (+7.4 s)"), logs.join("\n"));
  assert.ok(m.sorgu.some(p => /\[2\] «Yes, Habibi\.» → «Bəli, uşağım var\.»/.test(p)), "yenidən tərcümə düzəlmiş orijinalla");
  assert.equal(r.yox, undefined, JSON.stringify(r));
  assert.equal(r.seqmentler[1].az, "Bəli, əzizim.");
  assert.equal(r.dinlenen, 1);
  // İkinci yoxlama da düzəlmiş orijinalı görür.
  const son = m.sorgu.filter(p => /tərcümə redaktorusan/.test(p)).at(-1);
  assert.match(son, /\[2\] orijinal: «Yes, Habibi\.» \| altyazı: «Bəli, əzizim\.»/);
});

test("turbo hears the same, or re-listening fails or is off: nothing changes — the gate decides exactly as before (no softening)", async () => {
  for (const [ad, dinle] of [["eyni", async g => g.map(() => ({ metn: "yes, have a baby", s: 5 }))], ["alınmadı", async g => g.map(() => null)], ["boş cavab", async () => null], ["yoxdur", null]]) {
    const m = model(), logs = [];
    const r = await VY.tercumeMena(TR, SEGS, { title: "Başlıq tam cümlədir", kod: "en", env: ENV, gemini: m.gemini, log: s => logs.push(s), dinle });
    assert.match(String(r.yox), /tərcümə ikinci dəfə də yoxlamadan keçmədi — \[2\]/, ad);
    if (ad === "eyni") assert.ok(logs.some(s => /^tərcümə \(yenidən dinləmə\): \[2\] large-v3-turbo eyni eşidir — «Yes, have a baby\.»/.test(s)), logs.join("\n"));
  }
  assert.equal(VY.dinleOf("v.mp4", { env: { TERCUME_DINLE: "0" } }), null, "TERCUME_DINLE=0");
  assert.equal(VY.dinleOf("", { env: {} }), null, "fayl yoxdur");
});

test("dinleOf: runs «video_yazi.py dinle <file> <lang> <b> <s> …» once for all ranges with large-v3-turbo from the listening cache; a failure is logged, not thrown", async () => {
  const qov = fs.mkdtempSync(path.join(require("os").tmpdir(), "asr-")), cagiris = [], logs = [];
  const run = (cmd, args, o) => {
    if (args[0] === "-c") return { status: 0 };
    cagiris.push({ args: args.slice(1), model: o.env.YAZI_MODEL, qov: o.env.YAZI_QOVLUQ });
    return { stdout: JSON.stringify({ b: 64.4, s: 66.8, metn: "Yes, Habibi.", soz: [[64.68, 65.52, "Habibi."]] }) + "\n" };
  };
  VY._sifirla();
  const d = VY.dinleOf("klip.mp4", { env: { VIDEO_DINLE_QOVLUQ: qov }, log: s => logs.push(s), run, dil: "en" });
  assert.equal((await d([{ b: 64.4, s: 66.8 }]))[0].metn, "Yes, Habibi.");
  assert.deepEqual(cagiris, [{ args: ["dinle", "klip.mp4", "en", "64.4", "66.8"], model: "large-v3-turbo", qov }]);
  const xeta = VY.dinleOf("klip.mp4", { env: {}, log: s => logs.push(s), run: (c, a) => (a[0] === "-c" ? { status: 0 } : { stdout: '{"xeta":"səs yoxdur"}\n' }), dil: "en" });
  assert.deepEqual(await xeta([{ b: 1, s: 2 }]), [null]);
  assert.ok(logs.includes("tərcümə (yenidən dinləmə): 1–2 s alınmadı (səs yoxdur)"), logs.join("\n"));
  // Python: ±1,5 s kontekst, söz vaxtları, yalnız ortası [b, s]-ə düşən sözlər.
  const py = fs.readFileSync(path.join(__dirname, "..", ".github", "scripts", "video_yazi.py"), "utf8");
  assert.match(py, /DINLE_PAY = 1\.5/);
  assert.match(py, /word_timestamps=True/);
  assert.match(py, /if b <= \(wb \+ ws\) \/ 2 <= s:/);
});

test("every translation path passes its own audio file and lets the deterministic check see the corrected original", () => {
  const src = f => fs.readFileSync(path.join(__dirname, "..", ".github", "scripts", f), "utf8");
  for (const [f, fayl] of [["video-dunya.cjs", "fayl"], ["video-hesab.cjs", "c.fayl"], ["video-kanal.cjs", "c.fayl"], ["video-ssenari.cjs", "fayl"]]) {
    const s = src(f);
    assert.ok(s.includes(`dinle: VY.dinleOf(${fayl}, { env, log:`), `${f}: dinle`);
    assert.match(s, /const trYoxla = \(arr, sg = (c\.)?seqmentler, o = \{\}\) => VY\.tercumeYoxla\(arr, sg, \{ qayda: t => tYox\((VS\.)?dilLatin\(t\)\), \.\.\.o, dovre:/, `${f}: düzəlmiş orijinal, kilid və qayda`);
  }
  assert.match(src("video-dunya.cjs"), /yaziDil: y\?\.dil \|\| "", fayl: yer,/);
  assert.match(src("video-hesab.cjs"), /kadrlar: jpg, seqmentler, fayl: yer \}/);
  assert.match(src("video-kanal.cjs"), /\{ \.\.\.c, seqmentler, yaziDil, fayl: path\.join\(dir, M\.FAYL\) \}/);
  assert.match(src("sosial-video.cjs"), /\.\.\.\(seqmentler\.length \? \{ fayl: path\.join\(dir, got\.mv\.file\) \} : \{\}\)/);
});
