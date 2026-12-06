// Dil dövrəsinin kilidi (koordinator, 2026-12-06). Rachel önizləməsi (iş 47634905677): məna yoxlaması [2] «Niyə biz irqçiyik?» və [9]
// «Mən sənə mer Zöhran deməliyəm.» sətirlərini rədd etdi, yenidən tərcümə düzgün yazdı («islamofobuq», «mer Məmdani»), amma ikinci keçidin
// dil dövrəsi (VS.dilDovresi — yumşaq qeyddə də Gemini-yə bir düzəliş göndərir) bütün mətni yenidən yazıb köhnə sözləri qaytardı; ikinci
// məna yoxlaması videonu saxladı. İndi ikinci keçiddə dil dövrəsi yalnız yoxlayır: təsdiqlənmiş sətirlər kilidlidir, yenidən tərcümə olunmuş
// sətirlər dil qapısı orada həqiqi səhv tapanda düzəldilir, son sözü ikinci məna yoxlaması deyir. Yenidən dinləmə bir çağırışda, həddlə.
// Gemini, Whisper və dil qapısı saxtadır.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs"), path = require("path");
const VY = require("../.github/scripts/video-yazi.cjs");

const SEGS = [
  { b: 10, s: 13, m: "Why are we so, like, why are we Islamophobic?" },
  { b: 13, s: 15, m: "He's pretty cool." },
  { b: 15, s: 18, m: "I should call you Mayor Mamdani." },
  { b: 18, s: 20, m: "Yes, Habibi." },
];
const TR = { seqmentler: [
  { b: 10, s: 13, az: "Niyə biz irqçiyik?" },
  { b: 13, s: 15, az: "O, olduqca sərin oğlandır." },
  { b: 15, s: 18, az: "Mən sənə mer Zöhran deməliyəm." },
  { b: 18, s: 20, az: "Bəli, canım." },
], ehate: 1 };
const ENV = { GEMINI_API_KEY: "g" };
// Redaktor: «irqçi» və «Zöhran» olan sətri rədd edir. Tərcüməçi düzgün yazır (tercume — yenidən tərcümənin cavabı).
function model(tercume = { 1: "Niyə biz islamofobuq?", 3: "Mən sənə mer Məmdani deməliyəm." }) {
  const redaktor = [];
  const gemini = async p => {
    if (/tərcümə redaktorusan/.test(p)) {
      redaktor.push(p);
      const setirler = [...p.matchAll(/^\[(\d+)\] orijinal: «(.*)» \| altyazı: «(.*)»$/gm)].map(([, n, , az]) => {
        const sehv = /irqçi|Zöhran/.test(az);
        return { n: Number(n), ok: !sehv, sebeb: sehv ? "orijinalın mənası deyil" : "" };
      });
      return JSON.stringify({ basliq: { ok: true }, setirler });
    }
    return JSON.stringify({ setirler: Object.entries(tercume).map(([n, az]) => ({ n: Number(n), az })) });
  };
  return { gemini, redaktor };
}
// Çağıranın trYoxla-sı kimi: tercumeYoxla + dovre (saxta dil dövrəsi köhnə sözləri qaytarmağa çalışır və kilidli sətri də dəyişir).
function yoxlaOf({ kecir = () => true, duzelt = t => t, qayda = () => "" } = {}) {
  const dovreGiris = [];
  const dovre = async t => {
    dovreGiris.push(t);
    return { text: duzelt(t.replace(/islamofobuq/g, "irqçiyik").replace(/Məmdani/g, "Zöhran").replace(/sərin oğlandır/g, "qəşəngdir")), why: "" };
  };
  const yoxla = (arr, sg = SEGS, o = {}) => VY.tercumeYoxla(arr, sg, { qayda, ...o, dovre, kecirmi: kecir });
  return { yoxla, dovreGiris };
}

test("Rachel regression: re-translated «islamofobuq» and «mer Məmdani» leave the second pass unchanged, approved lines are untouched, the video passes", async () => {
  const m = model(), y = yoxlaOf(), logs = [];
  const tr0 = await y.yoxla(TR.seqmentler.map(s => s.az));   // birinci keçid: kilid yoxdur, dövrə işləyir (əvvəlki kimi)
  assert.equal(y.dovreGiris.length, 1);
  y.dovreGiris.length = 0;
  const tr = { ...tr0, seqmentler: TR.seqmentler };            // birinci keçiddən çıxan sətirlər (Rachel-in jurnalındakı kimi)
  const r = await VY.tercumeMena(tr, SEGS, { title: "Rachel ərəb adlarına qarşı irqçiliyi tənqid edib", kod: "en", env: ENV, gemini: m.gemini, log: s => logs.push(s), yoxla: y.yoxla });
  assert.equal(r.yox, undefined, JSON.stringify(r) + "\n" + logs.join("\n"));
  assert.deepEqual(r.seqmentler.map(s => s.az), ["Niyə biz islamofobuq?", "O, olduqca sərin oğlandır.", "Mən sənə mer Məmdani deməliyəm.", "Bəli, canım."]);
  assert.deepEqual(y.dovreGiris, [], "dil qapısı keçir — dövrə sətirləri yenidən yazmır");
  assert.ok(logs.includes("tərcümə (ikinci keçid): 2 təsdiqlənmiş sətir kilidli, 2 yenidən tərcümə olunmuş sətir — dil qapısı keçdi, dəyişmədi"), logs.join("\n"));
  assert.match(m.redaktor.at(-1), /\[1\] orijinal: «Why are we so, like, why are we Islamophobic\?» \| altyazı: «Niyə biz islamofobuq\?»/);
});

test("a real language error in a re-translated line: only that line goes to the loop; approved lines never reach it; the meaning check has the last word", async () => {
  // Dil qapısı yenidən tərcümə olunmuş sətirdə həqiqi səhv tapır («islamofobuk»), dövrə düzəldir.
  const m = model({ 1: "Niyə biz islamofobuk?", 3: "Mən sənə mer Məmdani deməliyəm." });
  const y = yoxlaOf({ kecir: t => !/islamofobuk/.test(t), duzelt: t => t.replace(/irqçiyik|islamofobuk/g, "islamofobuq").replace(/Zöhran/g, "Məmdani") }), logs = [];
  const r = await VY.tercumeMena(TR, SEGS, { title: "Rachel ərəb adlarına qarşı irqçiliyi tənqid edib", kod: "en", env: ENV, gemini: m.gemini, log: s => logs.push(s), yoxla: y.yoxla });
  assert.equal(r.yox, undefined, logs.join("\n"));
  assert.deepEqual(y.dovreGiris, ["Niyə biz islamofobuk? ‖ Mən sənə mer Məmdani deməliyəm."], "dövrəyə yalnız yenidən tərcümə olunmuş sətirlər");
  assert.equal(r.seqmentler[0].az, "Niyə biz islamofobuq?");
  assert.equal(r.seqmentler[1].az, "O, olduqca sərin oğlandır.", "kilidli sətir hərfbəhərf");
  assert.ok(logs.includes("tərcümə (ikinci keçid): dil düzəlişi «Niyə biz islamofobuk?» → «Niyə biz islamofobuq?»"), logs.join("\n"));
  // Düzəliş mənanı itirsə (köhnə «irqçiyik» qayıdır) — ikinci məna yoxlaması saxlayır, video yoxdur (üçüncü cəhd yox).
  const m2 = model({ 1: "Niyə biz islamofobuk?", 3: "Mən sənə mer Məmdani deməliyəm." }), y2 = yoxlaOf({ kecir: t => !/islamofobuk/.test(t), duzelt: t => t.replace(/islamofobuk/g, "irqçiyik").replace(/Zöhran/g, "Məmdani") }), logs2 = [];
  const r2 = await VY.tercumeMena(TR, SEGS, { title: "Başlıq tam cümlədir", kod: "en", env: ENV, gemini: m2.gemini, log: s => logs2.push(s), yoxla: y2.yoxla });
  assert.match(String(r2.yox), /tərcümə ikinci dəfə də yoxlamadan keçmədi — \[1\] «Niyə biz irqçiyik\?»/);
  assert.equal(m2.redaktor.length, 2, "iki məna yoxlaması, üçüncü yox");
  assert.ok(logs2.includes("tərcümə (ikinci keçid): dil düzəlişi «Niyə biz islamofobuk?» → «Niyə biz irqçiyik?»"), logs2.join("\n"));
});

test("the second pass fails closed: a rule hit or a broken line count stops the video, and the log names the lines", async () => {
  const run = async yo => { const logs = [], r = await VY.tercumeMena(TR, SEGS, { title: "Başlıq tam cümlədir", kod: "en", env: ENV, gemini: model().gemini, log: s => logs.push(s), yoxla: yo.yoxla }); return { r, logs }; };
  const q = await run(yoxlaOf({ qayda: t => (/Məmdani/.test(t) ? "qayda" : "") }));
  assert.match(String(q.r.yox), /yenidən tərcümə: tərcümə yoxlamadan keçmədi: qayda \(yenidən tərcümə olunmuş sətirlər: «Niyə biz islamofobuq\?», «Mən sənə mer Məmdani deməliyəm\.»\)/);
  assert.ok(q.logs.some(s => s.startsWith("tərcümə (ikinci keçid): düşdü — tərcümə yoxlamadan keçmədi: qayda")), q.logs.join("\n"));
  const s = await run(yoxlaOf({ kecir: () => false, duzelt: t => t.split(" ‖ ")[0] }));
  assert.match(String(s.r.yox), /dil düzəlişindən sonra yenidən tərcümə olunmuş sətirlər tutmur \(1\/2: .*\) — təsdiqlənmiş sətirlərə toxunulmur/);
  // Kilid yoxdursa (birinci keçid) tercumeYoxla əvvəlki kimidir: bütün mətn dövrədən keçir.
  const y = yoxlaOf();
  const t = await y.yoxla(["Niyə biz islamofobuq?", "O, olduqca sərin oğlandır.", "x", "y"]);
  assert.equal(t.seqmentler[1].az, "O, olduqca qəşəngdir.");
});

test("re-listening: all rejected lines in one python call, at most 8 lines and ~60 s; the rest goes straight to re-translation and is logged", async () => {
  const segs = Array.from({ length: 10 }, (_, i) => ({ b: i * 3, s: i * 3 + 3, m: `Line ${i + 1}.` }));
  const tr = { seqmentler: segs.map(s => ({ b: s.b, s: s.s, az: `Səhv ${s.m}` })), ehate: 1 };
  const cagiris = [], logs = [];
  const dinle = async g => { cagiris.push(g.map(x => x.b)); return g.map(() => null); };
  const gemini = async p => (/tərcümə redaktorusan/.test(p)
    ? JSON.stringify({ basliq: { ok: true }, setirler: segs.map((_, i) => ({ n: i + 1, ok: false, sebeb: "səhv" })) })
    : JSON.stringify({ setirler: segs.map((_, i) => ({ n: i + 1, az: `Düz ${i + 1}.` })) }));
  await VY.tercumeMena(tr, segs, { title: "Başlıq", kod: "en", env: ENV, gemini, log: s => logs.push(s), dinle });
  assert.deepEqual(cagiris, [[0, 3, 6, 9, 12, 15, 18, 21]], "bir çağırış, 8 hissə");
  assert.ok(logs.includes("tərcümə (yenidən dinləmə): [9], [10] — həddən artıq (8 hissə / 60 s), dinlənmədən yenidən tərcüməyə"), logs.join("\n"));
  // Saniyə həddi: 25 s-lik üç hissə — iki dinlənir (50 s), üçüncü 75 s edərdi.
  const uzun = [0, 1, 2].map(i => ({ b: i * 25, s: i * 25 + 25, m: `Long ${i}.` })), c2 = [];
  await VY.tercumeMena({ seqmentler: uzun.map(s => ({ b: s.b, s: s.s, az: "Səhv." })), ehate: 1 }, uzun, { title: "Başlıq", kod: "en", env: ENV, log: () => {}, dinle: async g => { c2.push(g.map(x => x.b)); return []; },
    gemini: async p => (/tərcümə redaktorusan/.test(p) ? JSON.stringify({ basliq: { ok: true }, setirler: uzun.map((_, i) => ({ n: i + 1, ok: false, sebeb: "səhv" })) }) : "{}") });
  assert.deepEqual(c2, [[0, 25]]);
  assert.deepEqual(VY.DINLE, { model: "large-v3-turbo", say: 8, saniye: 60 });
});

test("dinleOf: one python process, the model loaded once, one JSON line per range in order; a failed range does not lose the others", async () => {
  const cagiris = [], logs = [];
  const run = (cmd, args) => {
    if (args[0] === "-c") return { status: 0 };
    cagiris.push(args.slice(1));
    return { stdout: [{ b: 1, s: 2, metn: "One." }, { b: 3, s: 4, xeta: "səs yoxdur" }, { b: 5, s: 6, metn: "Three." }].map(x => JSON.stringify(x)).join("\n") + "\n" };
  };
  VY._sifirla();
  const d = VY.dinleOf("k.mp4", { env: {}, log: s => logs.push(s), run, dil: "en" });
  const r = await d([{ b: 1, s: 2 }, { b: 3, s: 4 }, { b: 5, s: 6 }]);
  assert.deepEqual(cagiris, [["dinle", "k.mp4", "en", "1", "2", "3", "4", "5", "6"]]);
  assert.deepEqual(r.map(x => x && x.metn), ["One.", null, "Three."]);
  assert.ok(logs.some(s => /^tərcümə \(yenidən dinləmə\): 3 hissə bir çağırışda, [\d.]+ s$/.test(s)), logs.join("\n"));
  assert.ok(logs.includes("tərcümə (yenidən dinləmə): 3–4 s alınmadı (səs yoxdur)"));
  VY._sifirla();
  const py = fs.readFileSync(path.join(__dirname, "..", ".github", "scripts", "video_yazi.py"), "utf8");
  assert.match(py, /for i in range\(0, len\(ara\) - 1, 2\):/, "bir prosesdə bütün aralıqlar");
  assert.equal((py.match(/WhisperModel\(/g) || []).length, 2, "dinle rejimində model bir dəfə yüklənir (dövrədən kənarda)");
});
