// İkinci Gemini açarı (sahib, 2026-12-03, riski bilərək: «biz 2 cisini açmalıydıq limitə takılmayaq deyə»; açarı sahib ayrıca Google
// layihəsində yaradıb, GEMINI_API_KEY_2 secret-idir). Qayda: açar 2 yalnız açar 1 həmin model üçün 429 «günlük limit» verəndən sonra;
// dəftər iki açarı ayrıca sayır (« (açar 2)»); bütün yollar eyni qaydadan keçir (video-ssenari gemini, x_yazici.py, son-deqiqe.cjs).
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs"), os = require("os"), path = require("path");
const VS = require("../.github/scripts/video-ssenari.cjs");
const GS = require("../.github/scripts/gemini-say.cjs");
const SD = require("../.github/scripts/son-deqiqe.cjs");
const SV = require("../.github/scripts/sosial-video.cjs");

const LITE = "gemini-3.5-flash-lite";
const gunluk = { error: { code: 429, message: "quota", details: [{ violations: [{ quotaId: "GenerateRequestsPerDayPerProjectPerModel-FreeTier", quotaValue: "500" }] }] } };
// Saxta Gemini: model siyahısında yalnız LITE; açara görə cavab (k1/k2 → "ok" | "gunluk" | "503").
function api(cavab) {
  const calls = [];
  const f = async (url, o = {}) => {
    if (/models\?pageSize/.test(url)) return { ok: true, status: 200, json: async () => ({ models: [{ name: `models/${LITE}`, supportedGenerationMethods: ["generateContent"] }] }) };
    const k = o.headers?.["x-goog-api-key"];
    calls.push(k);
    const c = cavab[k];
    if (c === "gunluk") return { ok: false, status: 429, json: async () => gunluk };
    if (c === "503") return { ok: false, status: 503, json: async () => ({}) };
    return { ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text: `{"acar":"${k}"}` }] } }] }) };
  };
  return { f, calls };
}
const defter = () => { const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "acar2-")), "gemini.json"); GS._sifirla(); return f; };
// Bu fayl açar qaydalarını bir lite modeldə yoxlayır: Gemma (son ehtiyat, tests/gemini-gemma.test.cjs) burada söndürülür.
const ENV = x => ({ VIDEO_GEMINI_WAIT_MS: "0", GEMINI_MODEL: LITE, GEMINI_GEMMA: "0", ...x });

test("no second secret: the old behaviour — key 1 only, its daily 429 ends the call", async () => {
  const a = api({ k1: "gunluk" }), logs = [], f = defter();
  assert.equal(await VS.gemini("p", "k1", a.f, s => logs.push(s), ENV({ GEMINI_SAY_FAYL: f })), null);
  assert.deepEqual(a.calls, ["k1"]);
  assert.match(logs.join("\n"), /Gemini cavab vermədi \(gemini-3\.5-flash-lite: 429 günlük limit 500\)/);
  assert.deepEqual(GS.acarlar("k1", {}), [{ key: "k1", n: 1 }]);
  assert.deepEqual(GS.acarlar("k1", { GEMINI_API_KEY_2: "k1" }), [{ key: "k1", n: 1 }], "eyni açar ikinci sayılmır");
  // Pay: ikinci açar yoxdursa 440.
  assert.equal(SV.kvotaTemp(Date.parse("2026-12-02T10:00:00Z"), { GEMINI_SAY_FAYL: f }).B, 440);
});

test("a daily 429 on key 1 → the same model on key 2; the log shows AÇAR 2; the ledger counts the keys apart; a 503 on key 1 does not touch key 2", async () => {
  const a = api({ k1: "gunluk", k2: "ok" }), logs = [], f = defter(), env = ENV({ GEMINI_SAY_FAYL: f, GEMINI_API_KEY_2: "k2" }), info = {};
  assert.equal(await VS.gemini("p", "k1", a.f, s => logs.push(s), env, info), '{"acar":"k2"}');
  assert.deepEqual(a.calls, ["k1", "k2"]);
  assert.equal(info.acar, 2);
  assert.ok(logs.some(s => /^video: ssenari modeli gemini-3\.5-flash-lite — AÇAR 2 \(birinci açarın bu model üçün günlük limiti bitib\)/.test(s)), logs.join("\n"));
  const d = GS.oxu(env);
  assert.deepEqual(d.n, { [`${LITE} (açar 2)`]: 1 });
  assert.ok(d.bitib[LITE] && !d.bitib[`${LITE} (açar 2)`], "açar 1 bitib, açar 2 yox");
  // Növbəti çağırış: açar 1 dəftərdə bitib — birbaşa açar 2 (açar 1 bir də soruşulmur).
  const b = api({ k1: "gunluk", k2: "ok" });
  assert.equal(await VS.gemini("p", "k1", b.f, () => {}, env), '{"acar":"k2"}');
  assert.deepEqual(b.calls, ["k2"]);
  // Açar 1-də 503 (yüklüdür) — günlük limit deyil: açar 2 işlənmir.
  const c = api({ k1: "503", k2: "ok" });
  GS._sifirla();
  assert.equal(await VS.gemini("p", "k1", c.f, () => {}, ENV({ GEMINI_API_KEY_2: "k2" })), null);
  assert.ok(!c.calls.includes("k2"), c.calls.join(","));
  // Temp: iki açar — pay iki dəfə.
  assert.equal(SV.kvotaTemp(Date.parse("2026-12-02T10:00:00Z"), env).B, 880);
});

test("a daily 429 on both keys → «later»: no answer, both marked spent in the ledger, the next call asks neither", async () => {
  const a = api({ k1: "gunluk", k2: "gunluk" }), logs = [], f = defter(), env = ENV({ GEMINI_SAY_FAYL: f, GEMINI_API_KEY_2: "k2" });
  assert.equal(await VS.gemini("p", "k1", a.f, s => logs.push(s), env), null);
  assert.deepEqual(a.calls, ["k1", "k2"]);
  assert.match(logs.join("\n"), /Gemini cavab vermədi \(gemini-3\.5-flash-lite: 429 günlük limit 500, gemini-3\.5-flash-lite \(açar 2\): 429 günlük limit 500\)/);
  const d = GS.oxu(env);
  assert.ok(d.bitib[LITE] && d.bitib[`${LITE} (açar 2)`]);
  assert.equal(GS.cemi(d, /lite/), 1000, "iki açarın limiti ayrıca");
  const b = api({ k1: "ok", k2: "ok" });
  assert.equal(await VS.gemini("p", "k1", b.f, () => {}, env), null);
  assert.deepEqual(b.calls, [], "hər iki açar dəftərdə bitib — sorğu yoxdur (gec)");
});

test("son dəqiqə: the fallback model takes key 2 only after key 1's daily 429; the ledger names it «(açar 2)»", async () => {
  const f = defter(), env = { GEMINI_API_KEY: "k1", GEMINI_API_KEY_2: "k2", GEMINI_SAY_FAYL: f };
  const a = { id: "a1", title: "Bakıda binada yanğın baş verib", source: "APA" }, post = { t: Date.now(), a, title: a.title, sum: "Yanğın.", say: 3 };
  const calls = [];
  const fetch = async (u, o = {}) => {
    if (String(u).includes("/v1beta/decisions")) return { ok: false, status: 429, json: async () => ({}) };
    const k = o.headers["x-goog-api-key"]; calls.push(k);
    return k === "k1" ? { ok: false, status: 429, json: async () => gunluk } : { ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text: "YES" }] } }] }) };
  };
  const r = await SD.semantikQapi(post, env, fetch);
  assert.ok(r.kecir);
  assert.match(r.izah, /ehtiyat gemini-flash-lite-latest — AÇAR 2: YES/);
  assert.deepEqual(calls, ["k1", "k2"]);
  const d = JSON.parse(fs.readFileSync(f, "utf8"));
  assert.deepEqual(d.n, { "gemini-flash-lite-latest (açar 2)": 1 });
  assert.ok(d.bitib["gemini-flash-lite-latest"]);
  // İkinci açar yoxdursa lite bir dəfə, sonra Gemma ehtiyatı (2026-12-06; burada o da 429 verir) — kart getmir.
  calls.length = 0; GS._sifirla();
  assert.equal((await SD.semantikQapi(post, { GEMINI_API_KEY: "k1" }, fetch)).kecir, false);
  assert.deepEqual(calls, ["k1", "k1", "k1"], "lite, sonra iki Gemma — hər biri bir dəfə");
  calls.length = 0; GS._sifirla();
  await SD.semantikQapi(post, { GEMINI_API_KEY: "k1", GEMINI_GEMMA: "0" }, fetch);
  assert.deepEqual(calls, ["k1"], "GEMINI_GEMMA=0 — əvvəlki kimi bir sorğu");
});

test("workflows pass the second key only next to the first (video, X writer, son dəqiqə); PR runs do not get it", () => {
  const wf = n => fs.readFileSync(path.join(__dirname, "../.github/workflows", n), "utf8");
  const sv = wf("sosial-video.yml");
  assert.equal((sv.match(/GEMINI_API_KEY_2: \$\{\{ github\.event_name != 'pull_request' && secrets\.GEMINI_API_KEY_2 \|\| '' \}\}/g) || []).length, (sv.match(/GEMINI_API_KEY: \$\{\{/g) || []).length);
  for (const n of ["x-yazici.yml", "son-deqiqe.yml"]) assert.match(wf(n), /GEMINI_API_KEY_2: \$\{\{ secrets\.GEMINI_API_KEY_2 \}\}/, n);
});
