// Ehtiyat lite modeldə 503-də təkrar (koordinator, 2026-12-02 — kvota tədbiri 6). Ölçü (iş 46918387190): gemini-3.1-flash-lite-a 24
// sorğudan 3-ü uğurlu (9–49 s), 20-si 503 «high demand», 1-i 300 s-də cavabsız — vaxt həddi (120 s) darboğaz deyil, 503-dür.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs"), path = require("path");
const VS = require("../.github/scripts/video-ssenari.cjs");

const MODELLER = ["gemini-3.8-flash", "gemini-3.5-flash-lite", "gemini-3.1-flash-lite"];
function net(cavab) {
  const sorgu = [];
  const f = async url => {
    if (/models\?pageSize/.test(url)) return { ok: true, json: async () => ({ models: MODELLER.map(m => ({ name: `models/${m}`, supportedGenerationMethods: ["generateContent"] })) }) };
    const m = url.match(/models\/([^:]+):/)[1];
    sorgu.push(m);
    const s = cavab(m, sorgu.filter(x => x === m).length);
    if (s === 200) return { ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text: '{"ok": 1}' }] } }] }) };
    if (s === 429) return { ok: false, status: 429, json: async () => ({ error: { details: [{ violations: [{ quotaId: "GenerateRequestsPerDayPerProjectPerModel-FreeTier", quotaValue: "500" }] }] } }), text: async () => "" };
    return { ok: false, status: s, json: async () => ({}), text: async () => "high demand" };
  };
  return { f, sorgu };
}
const ENV = { VIDEO_GEMINI_WAIT_MS: "0" };

test("fallback lite model: after the main lite model fails in the same call, a 503 is retried up to 5 times (measured: ~12.5% success per try); other models keep 3 tries; a timeout is not retried", async () => {
  // Flash və əsas lite günlük limitdə; ehtiyat 3.1-lite dörd dəfə 503, beşincidə cavab verir.
  let n = net((m, i) => (m === "gemini-3.1-flash-lite" ? (i < 5 ? 503 : 200) : 429)), logs = [];
  assert.equal(await VS.gemini("Sual.", "g", n.f, s => logs.push(s), ENV), '{"ok": 1}');
  assert.equal(n.sorgu.filter(m => m === "gemini-3.1-flash-lite").length, 5);
  assert.ok(logs.some(s => /ssenari modeli gemini-3\.1-flash-lite \(ehtiyat: gemini-3\.5-flash-lite: 429 günlük limit 500(, gemini-3\.1-flash-lite: 503){4}\)$/.test(s)), logs.join(" | "));
  // Beş dəfə də 503: Gemini cavab vermir (növbəti dövrə).
  n = net(m => (m === "gemini-3.1-flash-lite" ? 503 : 429));
  assert.equal(await VS.gemini("Sual.", "g", n.f, () => {}, ENV), null);
  assert.equal(n.sorgu.filter(m => m === "gemini-3.1-flash-lite").length, 5);
  // Əsas lite modelin özü 503 verirsə — 3 cəhd (adi qayda), sonra ehtiyata keçir.
  n = net(m => (m === "gemini-3.5-flash-lite" ? 503 : m === "gemini-3.1-flash-lite" ? 200 : 429));
  assert.equal(await VS.gemini("Sual.", "g", n.f, () => {}, ENV), '{"ok": 1}');
  assert.equal(n.sorgu.filter(m => m === "gemini-3.5-flash-lite").length, 3);
  // GEMINI_EHTIYAT_CEHD: 3-dən az olmur.
  n = net(m => (m === "gemini-3.1-flash-lite" ? 503 : 429));
  await VS.gemini("Sual.", "g", n.f, () => {}, { ...ENV, GEMINI_EHTIYAT_CEHD: "1" });
  assert.equal(n.sorgu.filter(m => m === "gemini-3.1-flash-lite").length, 3);
  // Vaxt aşımı təkrarlanmır və vaxt həddi 120 s qalır (uğurlu cavablar 50 s-dən tezdir).
  const src = fs.readFileSync(path.join(__dirname, "..", ".github", "scripts", "video-ssenari.cjs"), "utf8");
  assert.match(src, /signal: AbortSignal\.timeout\((TEZ \? tezMs : )?120000\)/);
  assert.match(src, /\} catch \(e\) \{ (cagriLog\(e\?\.name \|\| \"xəta\"\); )?tried\.push\(`\$\{ad\}: \$\{e\?\.name \|\| "xəta"\}`\); break; \}/, "vaxt aşımı təkrarlanmır (ad — açarla, ikinci açar 2026-12-03)");
});
