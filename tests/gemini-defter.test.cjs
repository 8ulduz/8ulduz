// Gemini kvota dəftəri real sərfə yaxın (koordinator, 2026-12-03): 02.12-də dəftər 340 göstərirdi, Google 3.5-flash-lite-ın 500-ünü bitmiş
// sayırdı (insident vaxtı paralel seçənlərin sorğuları itdi; X yazıçısı və son dəqiqə heç yazmırdı, gündə ~30). Bakı səhərinin ehtiyatı
// (kvotaTemp) dəftərə söykənir: dəftər azdırsa ehtiyat kağız üzərində qalır.
//   - 429 «günlük limit» cavabından sonra model limitinə bərabər sayılır (cemi — effektiv; sayğac dəyişmir, fərq iki dəfə toplanmır);
//   - X yazıçısı və son dəqiqə öz dəftərini yazır, iş axını onu «video-durum» fərqinə çevirir, növbəti video seçən birləşdirir.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs"), os = require("os"), path = require("path");
const GS = require("../.github/scripts/gemini-say.cjs");
const D = require("../.github/scripts/video-durum.cjs");
const SV = require("../.github/scripts/sosial-video.cjs");
const SD = require("../.github/scripts/son-deqiqe.cjs");

const LITE = "gemini-3.5-flash-lite";
const yeni = () => path.join(fs.mkdtempSync(path.join(os.tmpdir(), "defter-")), "gemini.json");
const yaz = (f, d) => { fs.writeFileSync(f, JSON.stringify(d)); GS._sifirla(); };

test("a daily 429 counts the model at its limit from then on — the next runs see 500, not the 340 the ledger counted; the counter itself is not raised", () => {
  const now = Date.parse("2026-12-02T17:00:00Z"), gun = GS.gunOf(now), f = yeni(), env = { GEMINI_SAY_FAYL: f };
  yaz(f, { gun, n: { [LITE]: 300, "gemini-3.8-flash": 15 }, m: {}, bitib: {} });
  assert.equal(GS.cemi(GS.oxu(env, now)), 315);
  GS.bitdi(LITE, "500", { env, now });
  const d = GS.oxu(env, now);
  assert.equal(GS.cemi(d), 515, "lite limitinə (500) + flash 15");
  assert.equal(GS.cemi(d, /lite/), 500);
  assert.equal(d.n[LITE], 300, "sayğac dəyişmir");
  // Limiti yazılmayan model (429-da quotaValue yox) — məlum limit: flash 20.
  GS.bitdi("gemini-3.8-flash", "", { env, now });
  assert.equal(GS.cemi(GS.oxu(env, now)), 520);
  // Bakı səhərinin ehtiyatı: bitən lite ilə dəftər 500 sayır — Azərbaycan hadisəsi də gözləyir (ehtiyat kağız üzərində qalmır).
  const t = SV.kvotaTemp(now, env);
  assert.equal(t.used, 500, "temp yalnız lite modelləri sayır — flash-ların limiti ayrıdır");
  assert.equal(t.az, true);
  // Yeni kvota günü: tarixçədə sayılan sorğular (300 + 15), bitən model siyahıda.
  const sabah = Date.parse("2026-12-03T09:00:00Z");
  GS._sifirla();
  const s = GS.oxu(env, sabah);
  assert.deepEqual([GS.cemi(s), s.kecmis[gun].cem, s.kecmis[gun].bitib.sort()], [0, 315, ["gemini-3.8-flash", LITE].sort()]);
});

test("the X writer's flash calls enter the ledger without tightening the pace: the pace counts the lite models (their quota is what the video needs)", () => {
  const now = Date.parse("2026-12-02T10:00:00Z"), gun = GS.gunOf(now), f = yeni(), env = { GEMINI_SAY_FAYL: f };
  yaz(f, { gun, n: { [LITE]: 83, "gemini-3.8-flash": 20, "gemini-3.7-flash": 20 }, m: {}, bitib: { "gemini-3.8-flash": 1, "gemini-3.7-flash": 1 } });
  const t = SV.kvotaTemp(now, env);
  assert.deepEqual([t.used, t.icaze, t.dx], [83, 83, false]);
  // Qeyri-vacib iş də lite tutumu ilə lite sorğularını müqayisə edir (flash limitləri onu vaxtsız dayandırmır).
  assert.equal(GS.doludur([LITE], { env, now }), "");
});

test("another workflow's ledger becomes a video-durum difference; the next picker sums it in (two runs, two daily-limit marks — the model still counts once at its limit)", () => {
  const now = Date.parse("2026-12-02T17:00:00Z"), gun = GS.gunOf(now);
  const xYazici = { gun, n: { "gemini-3.6-flash": 3 }, m: { "X yazıçısı": 3 }, bitib: { "gemini-3.7-flash": Math.floor(now / 1000) }, alinmadi: 0, limit: { "gemini-3.7-flash": 20 } };
  const d1 = D.defterFerq(xYazici, { run: "9001", t: 1 });
  assert.deepEqual(d1, { v: 1, run: "9001", t: 1, state: [], gemini: { gun, n: { "gemini-3.6-flash": 3 }, m: { "X yazıçısı": 3 }, alinmadi: 0, bitib: xYazici.bitib, limit: xYazici.limit }, iz: [] });
  assert.equal(D.defterFerq({ gun, n: {}, m: {}, bitib: {} }), null, "sorğu yoxdur — fərq yoxdur");
  assert.equal(D.defterFerq(null), null);
  const f = yeni(), env = { GEMINI_SAY_FAYL: f };
  yaz(f, { gun, n: { [LITE]: 200 }, m: { "mətn: xəbər": 200 }, bitib: {} });
  D.birFerq(d1, { env, now });
  D.birFerq({ ...d1, run: "9002", gemini: { ...d1.gemini, bitib: { "gemini-3.7-flash": Math.floor(now / 1000) + 60 } } }, { env, now });
  const d = GS.oxu(env, now);
  assert.deepEqual([d.n["gemini-3.6-flash"], d.m["X yazıçısı"], d.limit["gemini-3.7-flash"]], [6, 6, 20]);
  assert.equal(GS.cemi(d), 200 + 6 + 20, "bitən flash bir dəfə, limiti ilə");
  // İş axınları: X yazıçısı və son dəqiqə dəftəri «video-durum» artefaktı kimi göndərir; video seçəni bu adla birləşdirir (birlesdir).
  for (const wf of ["x-yazici.yml", "son-deqiqe.yml"]) {
    const s = fs.readFileSync(path.join(__dirname, "../.github/workflows", wf), "utf8");
    assert.match(s, /GEMINI_SAY_FAYL: \$\{\{ runner\.temp \}\}\/gemini-say\/gemini\.json/, wf);
    assert.match(s, /node \.github\/scripts\/video-durum\.cjs defter-ferq "\$RUNNER_TEMP\/gemini-say\/gemini\.json" video-durum\/ferq\.json/, wf);
    assert.match(s, /if: always\(\) && steps\.defter\.outputs\.var == '1'[\s\S]{0,200}name: video-durum\n\s+path: video-durum\/ferq\.json/, wf);
  }
  assert.equal(D.ARTEFAKT, "video-durum");
});

test("son dəqiqə: the fallback model's call is written to the ledger with its purpose, a daily 429 marks the model spent; without GEMINI_SAY_FAYL nothing is written", async () => {
  const now = Date.now(), f = yeni(), env = { GEMINI_API_KEY: "GKEY", GEMINI_SAY_FAYL: f };
  GS._sifirla();
  const a = { id: "a1", title: "Bakıda binada yanğın baş verib", source: "APA" };
  const post = { t: now, a, title: a.title, sum: "Yanğın söndürülüb.", say: 3 };
  const decisionYox = async u => (String(u).includes("/v1beta/decisions") ? { ok: false, status: 429, json: async () => ({}) } : null);
  const gem = async (u, i) => (await decisionYox(u)) || { ok: true, status: 200, json: async () => ({ modelVersion: LITE, candidates: [{ content: { parts: [{ text: "YES" }] } }] }) };
  assert.ok((await SD.semantikQapi(post, env, gem)).kecir);
  let d = JSON.parse(fs.readFileSync(f, "utf8"));
  assert.deepEqual([d.n, d.m], [{ [LITE]: 1 }, { "son dəqiqə: ehtiyat model": 1 }]);
  const limit = async (u, i) => (await decisionYox(u)) || { ok: false, status: 429, json: async () => ({ error: { code: 429, details: [{ violations: [{ quotaId: "GenerateRequestsPerDayPerProjectPerModel-FreeTier", quotaValue: "500" }] }] } }) };
  assert.equal((await SD.semantikQapi(post, env, limit)).kecir, false);
  d = JSON.parse(fs.readFileSync(f, "utf8"));
  assert.ok(d.bitib["gemini-flash-lite-latest"], "429 PerDay — model bitib");
  assert.equal(d.limit["gemini-flash-lite-latest"], 500);
  const f2 = yeni();
  GS._sifirla();
  await SD.semantikQapi(post, { GEMINI_API_KEY: "GKEY" }, gem);
  assert.ok(!fs.existsSync(f2));
  assert.match(fs.readFileSync(path.join(__dirname, "../.github/scripts/gemini-say.cjs"), "utf8"), /\[\/son-deqiqe\\\.cjs:\/, "son dəqiqə: ehtiyat model"\]/);
});
