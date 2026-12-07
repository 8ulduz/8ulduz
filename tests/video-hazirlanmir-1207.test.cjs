// «video hazırlanmır» (sahib, 2026-12-07 13:15 UTC: «teleqrama 3 şəkil də vermişəm 2 saatdır. səbəbi tap düzəlt tez. elə düzəlt birdə
// belə olmasın»). Sahibin bot növbəsinin üç X linki və isti işin uzun klipi — hər birinin real halı (iş 47807311256, 47819943033):
//  a) 2129455807666245807 (@muhendisIiktr) — «başlıq 2 sətrə sığmır (ən kiçik ölçü 64)»: başlıq seçimdə qısaldılır (Gemini, sonra söz sərhədi);
//  b) 2129566527934370005 (@Rainmaker1973) — «tərcümə ikinci dəfə də yoxlamadan keçmədi — [4] …»: üçüncü cəhd, sonra diktorsuz sətir;
//  c) 2129610709592142131 (@bpthaber) — sərt qapı, azyaşlı 0,52 ≥ 0,45: qapı yumşalmır, element ilk rədddə bağlanır və sahibə yazılır;
//  2) Patrul.az reel-i 204,7 s — 3 dəqiqə qaydası seçimdə, Gemini-dən əvvəl; montaj qapısı ehtiyat qalır.
// Saat dondurulub.
"use strict";
const test = require("node:test");
const { mock } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs"), path = require("path"), os = require("os");
const VX = require("../.github/scripts/video-xeber.cjs");
const MV = require("../.github/scripts/video-menbe.cjs");
const VD = require("../.github/scripts/video-dunya.cjs");
const VY = require("../.github/scripts/video-yazi.cjs");
const SV = require("../.github/scripts/sosial-video.cjs");

const NOW = Date.parse("2026-12-07T12:05:58Z");
const saat = () => mock.timers.enable({ apis: ["Date"], now: NOW });

// a) Real başlıq (iş 47807311256, xeber.json): izahın cümləsi, qısa başlıq yox.
const MEDINE = "Mədinədə zəvvarlar üçün hər gün açılan nəhəng çətirlərin işləmə mexanizmi";

test("a) a title that does not fit two lines (the real @muhendisIiktr title) is shortened at a word boundary without «…», and the shortened one fits", () => {
  saat();
  try {
    assert.match(VX.basliqXeta({ title: MEDINE }), /başlıq 2 sətrə sığmır/, "real hal: əvvəl video bununla düşürdü");
    const q = VX.basliqQisalt(MEDINE);
    assert.equal(q, "Mədinədə zəvvarlar üçün açılan çətirlərin işləmə mexanizmi");
    assert.equal(VX.basliqXeta({ title: MEDINE, qisa: q }), "", "qısa başlıq 64 ölçüdə 2 sətrə sığır");
    assert.ok(!/…|\.\.\./.test(q), "üç nöqtə yoxdur");
    for (const w of q.split(" ")) assert.ok(MEDINE.split(" ").includes(w), `«${w}» başlığın öz sözüdür`);
    // Sığan başlığa toxunulmur.
    assert.equal(VX.basliqQisalt("Bakıda yeni park açıldı"), "Bakıda yeni park açıldı");
  } finally { mock.timers.reset(); }
});

test("a) basliqDuzelt: the Gemini short title is used first; if Gemini gives nothing the deterministic one; both are written to xeber.json and the log", async () => {
  saat();
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "basliq-"));
  try {
    const yaz = () => fs.writeFileSync(path.join(dir, "xeber.json"), JSON.stringify({ id: "2129455807666245807", title: MEDINE }));
    // (1) Gemini qısa başlıq yazır.
    yaz();
    let logs = [], x = { id: "2129455807666245807", tur: "x", title: MEDINE, text: "Mədinədə zəvvarları günəşdən qoruyan çətirlər hər səhər açılır." };
    let q = await SV.basliqDuzelt(x, { dir, env: {}, log: s => logs.push(s), policy: () => "", qisaFn: async () => "Mədinədə nəhəng çətirlər belə açılır" });
    assert.equal(q, "Mədinədə nəhəng çətirlər belə açılır");
    assert.equal(x.qisa, q);
    assert.equal(JSON.parse(fs.readFileSync(path.join(dir, "xeber.json"), "utf8")).qisa, q);
    assert.ok(logs.some(s => /başlıq 2 sətrə sığmır — qısa başlıq \(Gemini\): «Mədinədə nəhəng çətirlər belə açılır»/.test(s)), logs.join(" | "));
    // (2) Gemini cavab vermir (və ya qısa başlıq da sığmır) — deterministik.
    yaz();
    logs = []; x = { id: "2129455807666245807", tur: "x", title: MEDINE };
    q = await SV.basliqDuzelt(x, { dir, env: {}, log: s => logs.push(s), policy: () => "", qisaFn: async () => { throw new Error("503"); } });
    assert.equal(q, "Mədinədə zəvvarlar üçün açılan çətirlərin işləmə mexanizmi");
    assert.equal(JSON.parse(fs.readFileSync(path.join(dir, "xeber.json"), "utf8")).qisa, q);
    assert.ok(logs.some(s => /qısa başlıq \(söz sərhədində qısaldıldı\)/.test(s)), logs.join(" | "));
    // (3) Saytın qaydası qısa başlığı rədd edirsə yazılmır — namizəd əvvəlki kimi başlığa görə düşür (qayda yumşalmır).
    yaz();
    x = { id: "2129455807666245807", tur: "x", title: MEDINE };
    q = await SV.basliqDuzelt(x, { dir, env: {}, log: () => {}, policy: () => "qadağan", qisaFn: async () => "Mədinədə nəhəng çətirlər belə açılır" });
    assert.equal(q, "");
    assert.equal(x.qisa, undefined);
  } finally { mock.timers.reset(); fs.rmSync(dir, { recursive: true, force: true }); }
});

test("2) the 3-minute rule at selection: the real 204.7 s Patrul.az reel is rejected before any Gemini request; a 176 s clip still fits whole; the limit equals the montage gate", () => {
  saat();
  try {
    assert.equal(MV.UZUN_MAX_S, VX.SAHIB_MAX_S, "seçimin həddi montaj qapısının həddidir");
    assert.match(MV.uzunKlip(204.7), /^klip 204\.7 s — 3 dəqiqədən uzundur, yarımçıq kəsilmir/);
    assert.equal(MV.uzunKlip(176.2), "", "176,2 − 0,25 ≤ 176: bütöv sığır");
    assert.equal(MV.uzunKlip(60), "");
    // erkenRedd — bütün yolların (xəbər, X, dünya, kanal) Gemini-dən əvvəlki yoxlaması.
    const deps = { muddet: () => "204.7", izTap: () => null };
    const r = MV.erkenRedd("/yoxdur/klip.mp4", { env: {}, deps });
    assert.match(r, /^klip 204\.7 s — 3 dəqiqədən uzundur.*\(mətn yazılmadı\)$/);
    assert.equal(MV.erkenRedd("/yoxdur/klip.mp4", { env: {}, deps: { ...deps, muddet: () => "120" } }), "");
  } finally { mock.timers.reset(); }
});

// c) Real səbəb (iş 47807311256, «Xəbər seç» addımı, 12:05:58 UTC).
const BPTHABER = "X videosu: ötürülür (kadr: kadrda azyaşlıya zorakılıq, istismar və ya alçaldıcı/təhlükəli vəziyyət görünür (kadrda azyaşlıya zorakılıq, istismar və ya alçaldıcı/təhlükəli vəziyyət görünür (Decision) — kadr 10, bal 0.52 ≥ 0.45)) — @bpthaber: Şanlıurfada motosiklet sürücüsü barmağı qopan qız uşağını xəstəxana çatdırıb";

test("c) a hard-gate rejection (the real @bpthaber reason) closes the owner's item at once instead of 3 × 60 min; a tool error is still not counted; an ordinary failure still counts one attempt", () => {
  saat();
  try {
    assert.equal(VD.sahibQati(BPTHABER), true);
    let state = {};
    assert.equal(VD.sahibRedd(state, "2129610709592142131", BPTHABER, NOW), true, "ilk rədd son cəhddir");
    assert.equal(state.sq["2129610709592142131"].n, VD.SAHIB_CEHD);
    assert.equal(state.sq["2129610709592142131"].qati, 1);
    // Qapının alət xətası (Decision cavab vermədi) — hökm deyil: dərhal bağlanmır, əvvəlki kimi bir cəhd sayılır.
    state = {};
    const alet = "kadr: sərt qapı — yoxlanmadı (Decision cavab vermədi)";
    assert.equal(VD.sahibQati(alet), false);
    assert.equal(VD.sahibRedd(state, "1", alet, NOW), false);
    assert.equal(state.sq["1"].n, 1);
    // Gemini cavab vermir — keçici: cəhd sayılmır, sonra yenidən.
    state = {};
    assert.equal(VD.sahibQati("Gemini cavab vermir"), false);
    assert.equal(VD.sahibRedd(state, "1", "Gemini cavab vermir", NOW), false);
    assert.ok(!(state.sq["1"].n > 0));
    // Adi xəta: əvvəlki kimi 1/3.
    state = {};
    assert.equal(VD.sahibRedd(state, "2", "başlıq 2 sətrə sığmır (ən kiçik ölçü 64)", NOW), false);
    assert.equal(state.sq["2"].n, 1);
    // Jurnal: sahibXeta rəddi açıq yazır.
    state = {}; const logs = [];
    SV.sahibXeta(state, "2129610709592142131", BPTHABER, NOW, s => logs.push(s), { env: {} });
    assert.ok(logs.some(s => /RƏDD — sərt qapı \(hökm kadrın özündəndir, təkrar cəhd eyni nəticəni verir\): dərhal bağlandı, sahibə yazılır: X videosu: ötürülür \(kadr: kadrda azyaşlıya/.test(s)), logs.join(" | "));
  } finally { mock.timers.reset(); }
});

// b) Diktorsuz hədd: tərcümənin özü danışığın 75%-indən azını əhatə edərdisə video yenə getmir (qapı yumşalmır).
test("b) a third translation that still fails on most of the speech does not ship — at least 75% must stay dubbed; the montage gate accepts dubbed + no-voice ≥ 90% only when the dubbed part itself is ≥ 75%", async () => {
  saat();
  try {
    assert.equal(VX.DIKTORSUZ_EHATE, VY.DIKTORSUZ.ehate);
    const segs = [{ b: 0, s: 4, m: "one" }, { b: 4, s: 8, m: "two" }, { b: 8, s: 10, m: "three" }];
    const TR = { seqmentler: segs.map(({ b, s }, i) => ({ b, s, az: ["Bir dedi.", "İki dedi.", "Üç dedi."][i] })), ehate: 1 };
    const gemini = async p => (/redaktorusan/.test(p)
      ? JSON.stringify({ basliq: { ok: true }, setirler: [{ n: 1, ok: false, sebeb: "mənası səhvdir" }, { n: 2, ok: false, sebeb: "mənası səhvdir" }, { n: 3, ok: true }] })
      : JSON.stringify({ setirler: [{ n: 1, az: "Birinci dedi." }, { n: 2, az: "İkinci dedi." }] }));
    const r = await VY.tercumeMena(TR, segs, { title: "Başlıq tamdır", env: { GEMINI_API_KEY: "g" }, gemini, log: () => {}, yoxla: async arr => ({ seqmentler: segs.map((h, i) => ({ b: h.b, s: h.s, az: arr[i] })), ehate: 1 }) });
    assert.match(r.yox, /^tərcümə ikinci dəfə də yoxlamadan keçmədi — \[1\] «Birinci dedi\.»: mənası səhvdir; üçüncü cəhddən sonra 2 sətir diktorsuz qalardı, tərcümə danışığın 20%-ni əhatə edərdi \(ən az 75%\)$/);
    assert.deepEqual(VX.tercumeOxu({ dil: "en", ehate: 0.85, diktorsuz_pay: 0.12, seqmentler: [{ b: 0, s: 1, az: "Bəli." }] }).diktorsuz_pay, 0.12);
    assert.equal(VX.tercumeOxu({ dil: "en", ehate: 0.95, seqmentler: [{ b: 0, s: 1, az: "Bəli." }] }).diktorsuz_pay, undefined);
  } finally { mock.timers.reset(); }
});

test("2) + a) in the pick (ortukluSec, every path): the 204.7 s clip goes to the next candidate before the overlay requests, and a title that does not fit is shortened instead of dropping the candidate", async () => {
  saat();
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "uzun-sec-")), old = process.env.GITHUB_OUTPUT;
  process.env.GITHUB_OUTPUT = path.join(dir, "out.txt");
  try {
    const state = SV.readState("/yoxdur", NOW);
    const x = (id, title) => ({ id: id.padEnd(16, "0"), tur: "hesab", kind: "hesab", title, text: "Mətn.", menbeVideo: { file: "klip-menbe.mp4", kredit: "@a (Instagram)" } });
    const verilen = [x("patrul", "Bakıda yol qəzası"), x("medine", MEDINE)];
    const hesab = async ({ dir: d }) => { const v = verilen.shift(); if (!v) return null; fs.writeFileSync(path.join(d, "klip-menbe.mp4"), v.id); fs.writeFileSync(path.join(d, "xeber.json"), JSON.stringify(v)); return v; };
    let tap = 0;
    const tapFn = async () => { tap++; return { sil: [], qutular: [], yol: "gemini+statik", ms: 900, uzler: [] }; };
    const olcuFn = file => ({ w: 720, h: 1280, dur: fs.readFileSync(file, "utf8").startsWith("patrul") ? 204.7 : 40 });
    const logs = [];
    const args = { articles: [], env: { VIDEO_ACAR: "1", VIDEO_TUR: "hesab", VIDEO_ON_YOXLA: "0" }, now: NOW, state, dir, log: s => logs.push(s), hesab, dunya: async () => null, maraqli: async () => null, policy: () => "" };
    const got = await SV.ortukluSec(args, { log: s => logs.push(s), tapFn, izTap: () => null, izYaz: () => {}, olcuFn });
    assert.equal(got?.id, x("medine").id, logs.join("\n"));
    assert.equal(tap, 1, "uzun klip üçün örtük sorğusu getmədi");
    assert.ok(logs.some(s => /klip 204\.7 s — 3 dəqiqədən uzundur, yarımçıq kəsilmir/.test(s)), logs.join("\n"));
    assert.equal(got.qisa, "Mədinədə zəvvarlar üçün açılan çətirlərin işləmə mexanizmi", logs.join("\n"));
    assert.equal(VX.basliqXeta(got), "");
  } finally { mock.timers.reset(); if (old === undefined) delete process.env.GITHUB_OUTPUT; else process.env.GITHUB_OUTPUT = old; fs.rmSync(dir, { recursive: true, force: true }); }
});
