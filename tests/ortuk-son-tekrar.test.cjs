// Yad örtük son qapısının alət xətası (koordinator, 2026-12-07): iş 47813034486 (Gemini 503, ~4 dəq) və iş 47825675829 (Baku.ws, 77,9 s —
// «cavabda kadrlar yoxdur — yoxlanmadı») hazır videonu atdı. İndi eyni işdə 30 s ara ilə 3 sorğu; hökm (yad yazı qalıb) dərhal saxlayır,
// 3 dəfə alət xətası — video yenə getmir (qapı yumşalmır), jurnalda sorğu sayı. Gözləmə saxtadır; saat dondurulub.
"use strict";
const test = require("node:test");
const { mock } = require("node:test");
const assert = require("node:assert/strict");
const VO = require("../.github/scripts/video-ortuk.cjs");

const saat = () => mock.timers.enable({ apis: ["Date"], now: Date.parse("2026-12-07T13:54:00Z") });
const ENV = { GEMINI_API_KEY: "g" };
const TEMIZ = { kadrlar: [{ kadr: 1, yazilar: [] }, { kadr: 2, yazilar: [] }] };
const YAD = { kadrlar: [{ kadr: 1, yazilar: [{ metn: "BAKU.WS xəbər agentliyi", tip:"loqo", box: [40, 40, 90, 400] }] }, { kadr: 2, yazilar: [] }] };
const run = async cavablar => {
  const sorgu = [], yat = [], logs = [];
  const kadrSor = async p => { sorgu.push(p); const c = cavablar[Math.min(sorgu.length - 1, cavablar.length - 1)]; return typeof c === "string" ? { yox: c } : { j: c }; };
  const r = await VO.yoxla("video.mp4", { env: ENV, log: s => logs.push(s), vaxtlar: [1, 2], bizim: [], ...VO.SON_TEKRAR,
    deps: { kadrlar: () => [Buffer.from("a"), Buffer.from("b")], kadrSor, yat: async ms => { yat.push(ms); } } });
  return { r, sorgu, yat, logs };
};

test("final overlay gate: a tool error (no frames in the answer, Gemini 503) is asked again in the same job after 30 s with «answer again»; a clean answer then passes", async () => {
  saat();
  try {
    assert.deepEqual(VO.SON_TEKRAR, { cehd: 3, ara: 30000 });
    let t = await run([{ cavab: "kadrsız" }, TEMIZ]);   // iş 47825675829-un halı: «cavabda kadrlar yoxdur»
    assert.equal(t.r.ok, true, JSON.stringify(t.r));
    assert.equal(t.r.cehd, 2);
    assert.deepEqual(t.yat, [30000]);
    assert.ok(t.sorgu[1].endsWith(VO.YENE_VER) && !t.sorgu[0].endsWith(VO.YENE_VER));
    assert.ok(t.logs.some(s => /alət xətası \(cavabda kadrlar yoxdur\) — 30 s sonra sorğu 2 \(ən çox 3\)/.test(s)), t.logs.join(" | "));
    t = await run(["Gemini cavab vermir", "Gemini cavab vermir", TEMIZ]);   // iş 47813034486-un halı: 503
    assert.equal(t.r.ok, true);
    assert.equal(t.sorgu.length, 3);
  } finally { mock.timers.reset(); }
});

test("final overlay gate: three tool errors in a row — the video still does not go (the gate is not softened) and the log says how many requests were made", async () => {
  saat();
  try {
    const t = await run([{ cavab: "kadrsız" }]);
    assert.equal(t.r.gecmir, "cavabda kadrlar yoxdur — yoxlanmadı (3 sorğu)");
    assert.equal(t.sorgu.length, 3);
    assert.deepEqual(t.yat, [30000, 30000]);
    const g = await run(["Gemini cavab vermir"]);
    assert.equal(g.r.gecmir, "Gemini cavab vermir — yoxlanmadı (3 sorğu)");
  } finally { mock.timers.reset(); }
});

test("final overlay gate: a verdict (a foreign text is left) stops the video at once — no retry", async () => {
  saat();
  try {
    const t = await run([YAD, TEMIZ]);
    assert.match(t.r.gecmir, /bizim olmayan yazı «BAKU\.WS xəbər agentliyi»/);
    assert.equal(t.sorgu.length, 1);
    assert.deepEqual(t.yat, []);
    // Montajdan əvvəlki yoxlama (onYoxla yolu, SON_TEKRAR yoxdur): əvvəlki kimi 2 sorğu, gözləmə yoxdur, 503-də dərhal.
    const sorgu = [];
    const r = await VO.yoxla("video.mp4", { env: ENV, vaxtlar: [1], bizim: [], deps: { kadrlar: () => [Buffer.from("a")], kadrSor: async p => { sorgu.push(p); return { yox: "Gemini cavab vermir" }; } } });
    assert.equal(r.gecmir, "Gemini cavab vermir — yoxlanmadı");
    assert.equal(sorgu.length, 1);
  } finally { mock.timers.reset(); }
});
