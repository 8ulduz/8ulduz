// Ortaq Gemini qatının ehtiyatları (2026-12-03 auditi, docs/proses-xeritesi.md boşluq 7): video-ssenari.cjs gemini() — Gemma son ehtiyat
// (yalnız mətn sorğusu) və işləməyən açarın tanınması. Şəbəkə yoxdur: Gemini API saxtadır.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs"), os = require("os"), path = require("path");
const VS = require("../.github/scripts/video-ssenari.cjs");
const GS = require("../.github/scripts/gemini-say.cjs");

const gunluk = { error: { code: 429, details: [{ violations: [{ quotaId: "GenerateRequestsPerDayPerProjectPerModel-FreeTier", quotaValue: "500" }] }] } };
const pisAcar = { error: { code: 400, status: "INVALID_ARGUMENT", message: "API key not valid. Please pass a valid API key.", details: [{ reason: "API_KEY_INVALID" }] } };
const json = (status, j) => ({ ok: status < 300, status, json: async () => j });
// Saxta API: siyahı (flash, lite və istəyə görə Gemma); model → cavab funksiyası (açar, gövdə).
function api({ models = ["gemini-3.6-flash", "gemini-3.5-flash-lite"], cavab }) {
  const calls = [];
  const f = async (u, o = {}) => {
    if (/models\?pageSize/.test(u)) return json(200, { models: models.map(n => ({ name: `models/${n}`, supportedGenerationMethods: ["generateContent"] })) });
    const model = u.match(/models\/([^:]+):/)[1], key = o.headers?.["x-goog-api-key"], body = JSON.parse(o.body);
    calls.push({ model, key, json: body.generationConfig?.responseMimeType === "application/json" });
    return cavab(model, key, body);
  };
  return { f, calls };
}
const ok = t => json(200, { candidates: [{ content: { parts: [{ text: t }] } }] });
const defter = () => { const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "gemma-")), "gemini.json"); GS._sifirla(); VS._gemSifirla(); return f; };

test("Gemma: when every Gemini model is out, a text request goes to the largest listed Gemma — without JSON mode, counted in the ledger", async () => {
  const f = defter(), env = { VIDEO_GEMINI_WAIT_MS: "0", GEMINI_SAY_FAYL: f }, logs = [], info = {};
  const a = api({ models: ["gemini-3.6-flash", "gemini-3.5-flash-lite", "gemma-3-4b-it", "gemma-3-27b-it", "gemma-3-12b-it", "embedding-gemma-300m"],
    cavab: m => (/^gemma/.test(m) ? ok('```json\n{"text":"gemma"}\n```') : json(429, gunluk)) });
  assert.equal(await VS.gemini("mətn", "k1", a.f, s => logs.push(s), env, info), '```json\n{"text":"gemma"}\n```');
  assert.deepEqual(a.calls.map(c => c.model), ["gemini-3.6-flash", "gemini-3.5-flash-lite", "gemma-3-27b-it"], "siyahıdan ən böyük Gemma");
  assert.deepEqual(a.calls.map(c => c.json), [true, true, false], "Gemma JSON rejimini dəstəkləmir");
  assert.equal(info.gemma, true);
  assert.equal(info.model, "gemma-3-27b-it");
  assert.ok(logs.some(s => /^video: ssenari modeli gemma-3-27b-it — EHTİYAT GEMMA \(Gemini modelləri cavab vermədi\) \(ehtiyat: gemini-3\.6-flash: 429 günlük limit 500, gemini-3\.5-flash-lite: 429 günlük limit 500\)/.test(s)), logs.join("\n"));
  assert.equal(GS.oxu(env).n["gemma-3-27b-it"], 1);
  assert.equal(GS.LIMIT("gemma-3-27b-it"), 14400, "Gemma-nın ayrıca böyük limiti");
  assert.equal(GS.LIMIT("gemini-3.5-flash-lite"), 500);
});

test("Gemma: an image request (frame checks — blood, foreign overlay) never falls back to Gemma; GEMINI_GEMMA=0 switches it off", async () => {
  defter();
  const a = api({ cavab: m => (/^gemma/.test(m) ? ok("{}") : json(429, gunluk)) });
  const sekilli = [{ text: "kadrı yoxla" }, { inline_data: { mime_type: "image/jpeg", data: "AAAA" } }];
  assert.equal(await VS.gemini(sekilli, "k1", a.f, () => {}, { VIDEO_GEMINI_WAIT_MS: "0" }), null, "qapı bağlı qalır");
  assert.ok(!a.calls.some(c => /^gemma/.test(c.model)));
  const b = api({ cavab: m => (/^gemma/.test(m) ? ok("{}") : json(429, gunluk)) });
  assert.equal(await VS.gemini("mətn", "k1", b.f, () => {}, { VIDEO_GEMINI_WAIT_MS: "0", GEMINI_GEMMA: "0" }), null);
  assert.ok(!b.calls.some(c => /^gemma/.test(c.model)));
  const c = api({ cavab: m => (/^gemma/.test(m) ? ok("{}") : json(429, gunluk)) });
  await VS.gemini("mətn", "k1", c.f, () => {}, { VIDEO_GEMINI_WAIT_MS: "0" });
  assert.deepEqual(c.calls.filter(x => /^gemma/.test(x.model)).map(x => x.model).slice(0, 1), ["gemma-4-31b-it"], "siyahıda Gemma yoxdursa bilinən ad");
});

test("invalid key: recognised at once — no more requests with it, key 2 takes over immediately, one ::error:: line and the step summary say so", async () => {
  const f = defter(), env = { VIDEO_GEMINI_WAIT_MS: "0", GEMINI_SAY_FAYL: f, GEMINI_API_KEY_2: "k2" }, logs = [], info = {};
  const a = api({ models: ["gemini-3.6-flash", "gemini-3.5-flash", "gemini-3.5-flash-lite"], cavab: (m, k) => (k === "k1" ? json(400, pisAcar) : ok('{"ok":1}')) });
  assert.equal(await VS.gemini("p", "k1", a.f, s => logs.push(s), env, info), '{"ok":1}');
  assert.deepEqual(a.calls.map(c => `${c.model}/${c.key}`), ["gemini-3.6-flash/k1", "gemini-3.6-flash/k2"], "açar 1 bir dəfə; açar 2 dərhal, günlük limit gözlənmir");
  assert.equal(info.acar, 2);
  assert.equal(logs.filter(s => /^::error::Gemini açarı 1 işləmir \(API_KEY_INVALID\)/.test(s)).length, 1, logs.join("\n"));
  assert.ok(logs.some(s => /AÇAR 2 \(birinci açar işləmir\)/.test(s)));
  assert.match(GS.xulase(env), /İŞLƏMƏYƏN AÇAR: açar 1 \(API_KEY_INVALID\)/);
  // Eyni prosesin növbəti çağırışı: açar 1 bir də soruşulmur.
  const b = api({ cavab: (m, k) => (k === "k1" ? json(400, pisAcar) : ok("{}")) });
  await VS.gemini("p", "k1", b.f, () => {}, env);
  assert.ok(b.calls.every(c => c.key === "k2"), b.calls.map(c => c.key).join(","));
  // İkinci açar yoxdursa: bir sorğu, cavab yoxdur, boş sorğu zənciri yoxdur.
  defter();
  const c = api({ cavab: () => json(400, pisAcar) });
  assert.equal(await VS.gemini("p", "k1", c.f, () => {}, { VIDEO_GEMINI_WAIT_MS: "0" }), null);
  assert.equal(c.calls.length, 1);
});

test("invalid key: other 400s (a model-specific error) are not a key error — the next model is tried with the same key", async () => {
  defter();
  const a = api({ cavab: m => (m === "gemini-3.6-flash" ? json(400, { error: { code: 400, status: "INVALID_ARGUMENT", message: "JSON mode is not enabled for this model" } }) : ok("{}")) });
  assert.equal(await VS.gemini("p", "k1", a.f, () => {}, { VIDEO_GEMINI_WAIT_MS: "0" }), "{}");
  assert.deepEqual(a.calls.map(c => c.model), ["gemini-3.6-flash", "gemini-3.5-flash-lite"]);
  for (const [status, body, want] of [[403, { error: { status: "PERMISSION_DENIED", message: "Generative Language API has not been used in project 1 before or it is disabled.", details: [{ reason: "SERVICE_DISABLED" }] } }, "SERVICE_DISABLED"],
    [403, { error: { status: "PERMISSION_DENIED", message: "Your API key was reported as leaked. Please use another API key." } }, "PERMISSION_DENIED"],
    [400, { error: { status: "INVALID_ARGUMENT", message: "API key expired. Please renew the API key.", details: [{ reason: "API_KEY_EXPIRED" }] } }, "API_KEY_EXPIRED"],
    [404, { error: { message: "model not found" } }, ""]]) {
    assert.equal(await VS.acarXetasi(json(status, body)), want, JSON.stringify(body));
  }
});

// Gemma-nın mətni (koordinator, 2026-12-03, PR #658): adi dil qapısından və köçürmə yoxlamasından keçir; mənbənin cümləsi çoxdursa mətn
// rədd olunur (Gemma yalnız hə/yox üçün olur); jurnalda «video: gemma —» sətri ölçü üçündür.
const MENBE = "Bakının Nəsimi rayonunda 960 şagird yerlik yeni məktəb binası istifadəyə verilib. Binada 32 sinif otağı, idman zalı və kitabxana var. Dərslər gələn həftədən yeni binada keçiriləcək.";
const KOCURULMUS = "Bakının Nəsimi rayonunda 960 şagird yerlik yeni məktəb binası istifadəyə verilib. Dərslər gələn həftədən yeni binada keçiriləcək.";   // canlı sınağın cavabı
const OZ_SOZU = "Nəsimi rayonunda 960 şagirdin oxuyacağı təzə məktəb açılıb. Burada 32 sinif otağı, idman zalı və kitabxana yaradılıb, təhsil isə növbəti həftə başlayacaq.";
const TURKCE = "Nəsimi rayonunda 960 şagirdin oxuyacağı təzə məktəb açılıb. Burada 32 sinif otağı, idman zalı və kitabxana yaradılıb, okul binası hizmete açıldı ve dersler gelecek hafta başlayacak.";
// Gemini modelləri günlük limitdə, cavabı Gemma yazır (```json çərçivəsində, canlı sınaqdakı kimi); gemmaYox — cavabı Gemini yazır.
async function yaz(metn, { gemmaYox = false } = {}) {
  VS._gemSifirla();
  const a = api({ cavab: m => (/^gemma/.test(m) || gemmaYox ? ok("```json\n" + JSON.stringify({ text: metn }) + "\n```") : json(429, gunluk)) });
  await VS.gemini("p", "k1", a.f, () => {}, { VIDEO_GEMINI_WAIT_MS: "0" });
}
const dovre = async (metn, env = {}) => { const logs = []; const d = await VS.dilDovresi("Nəsimidə yeni məktəb", metn, MENBE, () => "", { env, log: s => logs.push(s), basliq: false, qapi: true }); return { d, logs }; };

test("Gemma text: «the source's sentence» = a sentence of 6+ words whose 4-word runs are at least 80% in the source; more than half such sentences is copying", () => {
  assert.deepEqual(VS.kocurme(KOCURULMUS, MENBE), { say: 2, cemi: 2, faiz: 100, cox: true }, "canlı sınağın cavabı mənbəni köçürür");
  assert.deepEqual(VS.kocurme(OZ_SOZU, MENBE), { say: 0, cemi: 2, faiz: 0, cox: false });
  assert.deepEqual(VS.kocurme(`${KOCURULMUS.split(". ")[0]}. ${OZ_SOZU.split(". ")[1]}`, MENBE), { say: 1, cemi: 2, faiz: 50, cox: false }, "yarısı — hələ köçürmə deyil");
  assert.equal(VS.kocurme("Məktəb açılıb. Dərs başlayır.", MENBE).cemi, 0, "6 sözdən qısa cümlə sayılmır");
});

test("Gemma text: copying is refused before the language gate (Gemma stays yes/no only); its own wording goes through the ordinary language gate; one «video: gemma —» line each", async () => {
  await yaz(KOCURULMUS);
  let { d, logs } = await dovre(KOCURULMUS);
  assert.equal(d.why, "gemma: mənbənin cümləsi 2/2 (100%) — mənbəni köçürür");
  assert.deepEqual(logs, ["video: gemma — gemma-4-31b-it: mətn rədd, mənbənin cümləsi 2/2 (100%) — mənbəni köçürür; Gemma bu xəbərdə yalnız hə/yox üçündür"]);
  await yaz(OZ_SOZU);
  ({ d, logs } = await dovre(OZ_SOZU));
  assert.equal(d.why, "");
  assert.ok(logs.includes("video: dil qapısı — keçdi, 23 söz"), logs.join("\n"));
  assert.equal(logs.at(-1), "video: gemma — gemma-4-31b-it: dil qapısı keçdi, mənbənin cümləsi 0/2 (0%)");
  // Türkcə yazsa adi dil qapısı saxlayır (açar yoxdur — düzəliş də yoxdur).
  await yaz(TURKCE);
  ({ d, logs } = await dovre(TURKCE));
  assert.match(d.why, /^dil: «okul» — türkcə söz/);
  assert.match(logs.at(-1), /^video: gemma — gemma-4-31b-it: dil qapısı saxladı \(«okul» — türkcə söz.*\), mənbənin cümləsi 0\/2 \(0%\)$/);
  // VIDEO_GEMMA_METN=0: Gemma-nın heç bir mətni — yalnız hə/yox.
  await yaz(OZ_SOZU);
  ({ d } = await dovre(OZ_SOZU, { VIDEO_GEMMA_METN: "0" }));
  assert.equal(d.why, "gemma: Gemma-ya mətn yazdırılmır (VIDEO_GEMMA_METN=0)");
});

test("Gemma text: only a text inside Gemma's last answer is marked — Gemini's text and an unrelated text are not", async () => {
  await yaz(KOCURULMUS, { gemmaYox: true });
  let { d, logs } = await dovre(KOCURULMUS);
  assert.equal(d.why, "", "Gemini-nin mətni köçürmə yoxlamasına düşmür (yalnız Gemma üçün)");
  assert.ok(!logs.some(s => /gemma/.test(s)), logs.join("\n"));
  await yaz(OZ_SOZU);
  assert.equal(VS.gemmaYazdi(OZ_SOZU), "gemma-4-31b-it");
  assert.equal(VS.gemmaYazdi(KOCURULMUS), "", "son Gemma cavabında olmayan mətn (məsələn, X yazıçısının izahı)");
  ({ logs } = await dovre(KOCURULMUS));
  assert.ok(!logs.some(s => /^video: gemma/.test(s)), logs.join("\n"));
});
