// Qeyri-vacib iş (önizləmə, arxiv, lüğət, ölçü) hər açarın öz tutumu ilə (koordinator, 2026-12-03 — Muşun önizləməsi, iş 47053634565:
// «kvota günündə 1047 sorğu (tutum ~1000, hədd 80%)» — tutum bir açarınkı idi, sayğac açar 2-ni də toplayırdı). Açar 1: tutumunun 80%-i,
// açar 2 (əsas video yolunun ehtiyatı): ən çox 50%-i. Seçilən açardan başqasına keçilmir.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs"), os = require("os"), path = require("path");
const GS = require("../.github/scripts/gemini-say.cjs");
const VS = require("../.github/scripts/video-ssenari.cjs");

const LITE = "gemini-3.5-flash-lite", LITE2 = "gemini-3.1-flash-lite", ORDER = [LITE, LITE2];
const NOW = Date.parse("2026-12-03T07:00:00Z");
// Saat (gemini-say.cjs _saat): dəftər NOW ilə yazılır (kvota günü, «bitib» vaxtı NOW − 10 dəq), VS.gemini() isə saatı özü oxuyur.
// Bitən model YOXLA_DEQ (60) dəqiqədən sonra yenidən sınanır: test yalnız 03.12 06:50–07:50 UTC arasında keçirdi, sonra açar 1 «təzədən
// açıq» görünürdü (2026-12-03 07:51-dən main-də qırmızı). Bütün fayl NOW-da işləyir; sonda real saat qaytarılır.
GS._saat(() => NOW);
test.after(() => GS._saat());
const defter = d => { const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "qv-")), "gemini.json"); fs.writeFileSync(f, JSON.stringify({ gun: GS.gunOf(NOW), m: {}, bitib: {}, ...d })); GS._sifirla(); return f; };
const t0 = Math.floor(NOW / 1000) - 600;
// Açar 1 dolu (Muşun səhəri): iki lite model günlük limitdə.
const ACAR1_DOLU = { n: { [LITE]: 480, [LITE2]: 20 }, bitib: { [LITE]: t0, [LITE2]: t0 } };

test("key 1 full, key 2 empty: the preview goes on key 2; at half of key 2 it stops; without key 2 the old rule and message stay", () => {
  let f = defter(ACAR1_DOLU);
  const env = { GEMINI_SAY_FAYL: f, GEMINI_API_KEY_2: "k2" };
  assert.deepEqual(GS.qeyriVacibAcar(ORDER, { env, now: NOW }), { acar: 2 });
  assert.equal(GS.doludur(ORDER, { env, now: NOW }), "");
  // Açar 2-nin yarısı: əsas lite modelində 250 (limit 500) — dayanır, hər iki açarın səbəbi ilə.
  f = defter({ ...ACAR1_DOLU, n: { ...ACAR1_DOLU.n, [`${LITE} (açar 2)`]: 250 } });
  const y = GS.qeyriVacibAcar(ORDER, { env: { ...env, GEMINI_SAY_FAYL: f }, now: NOW });
  assert.match(y.yox, /^açar 1 — kvota günündə 1000 sorğu \(tutum ~1000, qeyri-vacib iş üçün hədd 80%\); açar 2 — gemini-3\.5-flash-lite: 250 sorğu \(limit 500, qeyri-vacib iş üçün hədd 50%\)$/);
  // 249 — hələ keçir; açar 2-nin iki lite cəmi 500 (tutumun yarısı) — dayanır.
  f = defter({ ...ACAR1_DOLU, n: { ...ACAR1_DOLU.n, [`${LITE} (açar 2)`]: 249 } });
  assert.deepEqual(GS.qeyriVacibAcar(ORDER, { env: { ...env, GEMINI_SAY_FAYL: f }, now: NOW }), { acar: 2 });
  f = defter({ ...ACAR1_DOLU, n: { ...ACAR1_DOLU.n, [`${LITE} (açar 2)`]: 200, [`${LITE2} (açar 2)`]: 300 } });
  assert.match(GS.qeyriVacibAcar(ORDER, { env: { ...env, GEMINI_SAY_FAYL: f }, now: NOW }).yox, /açar 2 — kvota günündə 500 sorğu \(tutum ~1000, qeyri-vacib iş üçün hədd 50%\)/);
  // Açar 2 yoxdursa — əvvəlki kimi (açar 1-in səbəbi, eyni mətn).
  f = defter(ACAR1_DOLU);
  assert.equal(GS.doludur(ORDER, { env: { GEMINI_SAY_FAYL: f }, now: NOW }), "kvota günündə 1000 sorğu (tutum ~1000, qeyri-vacib iş üçün hədd 80%)");
  // Açar 1-in payı boşdursa açar 1 (açar 2 toxunulmur).
  f = defter({ n: { [LITE]: 100 } });
  assert.deepEqual(GS.qeyriVacibAcar(ORDER, { env: { ...env, GEMINI_SAY_FAYL: f }, now: NOW }), { acar: 1 });
});

// Saxta Gemini: model siyahısı və açara görə cavab.
function api(cavab) {
  const calls = [];
  const f = async (url, o = {}) => {
    if (/models\?pageSize/.test(url)) return { ok: true, status: 200, json: async () => ({ models: ORDER.map(m => ({ name: `models/${m}`, supportedGenerationMethods: ["generateContent"] })) }) };
    const k = o.headers?.["x-goog-api-key"]; calls.push(k);
    if (cavab[k] === "gunluk") return { ok: false, status: 429, json: async () => ({ error: { code: 429, details: [{ violations: [{ quotaId: "GenerateRequestsPerDayPerProjectPerModel-FreeTier", quotaValue: "500" }] }] } }) };
    return { ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text: `{"acar":"${k}"}` }] } }] }) };
  };
  return { f, calls };
}

test("the non-essential Gemini call uses only the chosen key: key 2 when key 1's share is full (no key-1 request), key 1 alone otherwise — a 429 there does not spill into key 2", async () => {
  const f = defter(ACAR1_DOLU), logs = [], a = api({ k1: "ok", k2: "ok" });
  const env = { GEMINI_SAY_FAYL: f, GEMINI_API_KEY_2: "k2", GEMINI_QEYRI_VACIB: "1", VIDEO_GEMINI_WAIT_MS: "0", GEMINI_MODEL: LITE };
  assert.equal(await VS.gemini("p", "k1", a.f, s => logs.push(s), env), '{"acar":"k2"}');
  assert.deepEqual(a.calls, ["k2"]);
  assert.ok(logs.includes("video: qeyri-vacib iş — açar 1-in payı dolub, açar 2 ilə (onun ən çox 50%-i)"), logs.join(" | "));
  // Açar 1-in payı var: yalnız açar 1; 429 olsa da açar 2-yə keçmir.
  const f2 = defter({ n: { [LITE]: 100 } }), b = api({ k1: "gunluk", k2: "ok" });
  assert.equal(await VS.gemini("p", "k1", b.f, () => {}, { ...env, GEMINI_SAY_FAYL: f2 }), null);
  assert.ok(!b.calls.includes("k2"), b.calls.join(","));
  // Hər iki açarın payı dolub — Gemini çağırılmır.
  const f3 = defter({ ...ACAR1_DOLU, n: { ...ACAR1_DOLU.n, [`${LITE} (açar 2)`]: 260 } }), c = api({ k1: "ok", k2: "ok" }), l3 = [];
  assert.equal(await VS.gemini("p", "k1", c.f, s => l3.push(s), { ...env, GEMINI_SAY_FAYL: f3 }), null);
  assert.deepEqual(c.calls, []);
  assert.ok(l3.some(s => /^video: Gemini çağırılmır \(qeyri-vacib iş\) — açar 1 — .*; açar 2 — /.test(s)), l3.join(" | "));
  // Əsas (vacib) yol dəyişmir: açar 1 bitibsə açar 2 (öz qaydası ilə), 50% həddi yoxdur.
  const f4 = defter({ ...ACAR1_DOLU, n: { ...ACAR1_DOLU.n, [`${LITE} (açar 2)`]: 400 } }), d = api({ k1: "ok", k2: "ok" });
  assert.equal(await VS.gemini("p", "k1", d.f, () => {}, { GEMINI_SAY_FAYL: f4, GEMINI_API_KEY_2: "k2", VIDEO_GEMINI_WAIT_MS: "0", GEMINI_MODEL: LITE }), '{"acar":"k2"}');
});
