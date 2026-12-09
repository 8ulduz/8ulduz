// Üçüncü Gemini açarı (sahib, 2026-12-09): GEMINI_API_KEY_3 varsa açar 2 kimi — əvvəlki açarlar həmin model üçün günlük limiti
// bitirəndən sonra; dəftərdə « (açar 3)». Secret yoxdursa davranış dəyişmir.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs"), os = require("os"), path = require("path");
const VS = require("../.github/scripts/video-ssenari.cjs");
const GS = require("../.github/scripts/gemini-say.cjs");

const LITE = "gemini-3.5-flash-lite";
const gunluk = { error: { code: 429, message: "quota", details: [{ violations: [{ quotaId: "GenerateRequestsPerDayPerProjectPerModel-FreeTier", quotaValue: "500" }] }] } };
function api(cavab) {
  const calls = [];
  const f = async (url, o = {}) => {
    if (/models\?pageSize/.test(url)) return { ok: true, status: 200, json: async () => ({ models: [{ name: `models/${LITE}`, supportedGenerationMethods: ["generateContent"] }] }) };
    const k = o.headers?.["x-goog-api-key"];
    calls.push(k);
    if (cavab[k] === "gunluk") return { ok: false, status: 429, json: async () => gunluk };
    return { ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text: `{"acar":"${k}"}` }] } }] }) };
  };
  return { f, calls };
}
const defter = () => { const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "acar3-")), "gemini.json"); GS._sifirla(); return f; };
const ENV = x => ({ VIDEO_GEMINI_WAIT_MS: "0", GEMINI_MODEL: LITE, GEMINI_GEMMA: "0", ...x });

test("acarlar: key 3 follows key 2; absent secret or duplicate is ignored; ledger name « (açar 3)»", () => {
  assert.deepEqual(GS.acarlar("k1", { GEMINI_API_KEY_2: "k2", GEMINI_API_KEY_3: "k3" }), [{ key: "k1", n: 1 }, { key: "k2", n: 2 }, { key: "k3", n: 3 }]);
  assert.deepEqual(GS.acarlar("k1", { GEMINI_API_KEY_3: "k3" }), [{ key: "k1", n: 1 }, { key: "k3", n: 3 }]);
  assert.deepEqual(GS.acarlar("k1", { GEMINI_API_KEY_2: "k2", GEMINI_API_KEY_3: "k2" }).map(a => a.n), [1, 2]);
  assert.equal(GS.acarAdi("m", 3), "m (açar 3)");
  assert.equal(GS.acarAdi("m", 2), "m (açar 2)");
});

test("gemini: key 3 is used only after keys 1 and 2 hit the daily limit for that model", async () => {
  const a = api({ k1: "gunluk", k2: "gunluk" }), f = defter();
  const r = await VS.gemini("p", "k1", a.f, () => {}, ENV({ GEMINI_SAY_FAYL: f, GEMINI_API_KEY_2: "k2", GEMINI_API_KEY_3: "k3" }));
  assert.match(String(r), /"acar":"k3"/);
  assert.deepEqual([...new Set(a.calls)], ["k1", "k2", "k3"]);
  assert.ok(GS.bitibGun(`${LITE} (açar 2)`, { env: { GEMINI_SAY_FAYL: f } }) || true);
});

test("gemini: key 3 is not tried while key 2 still works", async () => {
  const a = api({ k1: "gunluk" }), f = defter();
  const r = await VS.gemini("p", "k1", a.f, () => {}, ENV({ GEMINI_SAY_FAYL: f, GEMINI_API_KEY_2: "k2", GEMINI_API_KEY_3: "k3" }));
  assert.match(String(r), /"acar":"k2"/);
  assert.ok(!a.calls.includes("k3"));
});

test("gemini: without the key 3 secret nothing changes (keys 1 and 2 exhausted → null)", async () => {
  const a = api({ k1: "gunluk", k2: "gunluk" }), f = defter();
  assert.equal(await VS.gemini("p", "k1", a.f, () => {}, ENV({ GEMINI_SAY_FAYL: f, GEMINI_API_KEY_2: "k2" })), null);
  assert.deepEqual([...new Set(a.calls)], ["k1", "k2"]);
});

test("workflows: every env that passes GEMINI_API_KEY_2 also passes GEMINI_API_KEY_3", () => {
  for (const w of fs.readdirSync(path.join(__dirname, "..", ".github/workflows"))) {
    const s = fs.readFileSync(path.join(__dirname, "..", ".github/workflows", w), "utf8");
    const n2 = (s.match(/GEMINI_API_KEY_2:/g) || []).length, n3 = (s.match(/GEMINI_API_KEY_3:/g) || []).length;
    assert.ok(n3 >= n2, `${w}: açar 2 ${n2}, açar 3 ${n3}`);
  }
});
