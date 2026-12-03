// Kvota tempi (koordinator, 2026-12-02 — kvota tədbiri 2): 3.5-flash-lite-ın 500 sorğusu 14:41 UTC-də bitdi, axşam videosuz qaldı.
// Gündəlik pay kvota gününün video saatlarına bölünür; dəftər icazəni aşanda əvvəl dünya/X, çox aşanda hesab da gözləyir.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs"), path = require("path"), os = require("os");
const SV = require("../.github/scripts/sosial-video.cjs");
const GS = require("../.github/scripts/gemini-say.cjs");

const defter = (now, n) => {
  const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "temp-")), "gemini.json");
  fs.writeFileSync(f, JSON.stringify({ gun: GS.gunOf(now), n: { "gemini-3.5-flash-lite": n }, m: {}, bitib: {} }));
  GS._sifirla();
  return f;
};

test("quota pace: the daily share (440) is spread over the 16 posting hours of the quota day (08–20 UTC and the next 04–08 UTC); over pace → world/X wait, an hour's share over → account videos too", () => {
  const T = Date.parse("2026-12-02T10:00:00Z");   // kvota günü 08:00 UTC-də başlayıb: 120 dəq + cari saat (60) → 440 × 180/960 = 83
  let t = SV.kvotaTemp(T, { GEMINI_SAY_FAYL: defter(T, 83) });
  assert.deepEqual([t.icaze, t.dx, t.hesab, Math.round(t.saatlik * 10) / 10], [83, false, false, 27.5]);
  t = SV.kvotaTemp(T, { GEMINI_SAY_FAYL: defter(T, 84) });
  assert.deepEqual([t.dx, t.hesab], [true, false]);
  assert.equal(t.izah, "kvota tempi: kvota günündə 84 sorğu, bu ana qədər icazə 83/440 (saatda ~28)");
  t = SV.kvotaTemp(T, { GEMINI_SAY_FAYL: defter(T, 111) });
  assert.deepEqual([t.dx, t.hesab], [true, true]);
  // 02.12-nin real əyrisi: 14:41 UTC-də canlı dəftər 303 idi, icazə 211 — dünya/X və hesab çoxdan gözləməli idi.
  const L = Date.parse("2026-12-02T14:41:00Z");
  t = SV.kvotaTemp(L, { GEMINI_SAY_FAYL: defter(L, 303) });
  assert.deepEqual([t.icaze, t.dx, t.hesab], [211, true, true]);
  // Bakı səhəri (kvota gününün sonu): 05:00 UTC — 12 saat + 1 saat + cari saat → 440 × 840/960 = 385.
  const S = Date.parse("2026-12-03T05:00:00Z");
  t = SV.kvotaTemp(S, { GEMINI_SAY_FAYL: defter(S, 380) });
  assert.deepEqual([t.icaze, t.dx], [385, false]);
  // Gecə (video saatı deyil): icazə artmır — 720 video dəqiqəsi + növbəti saatın payı (60) → 440 × 780/960 = 358.
  const G = Date.parse("2026-12-02T23:00:00Z");
  assert.equal(SV.kvotaTemp(G, { GEMINI_SAY_FAYL: defter(G, 0) }).icaze, 358);
  assert.equal(SV.kvotaTemp(Date.parse("2026-12-03T03:59:00Z"), { GEMINI_SAY_FAYL: defter(G, 0) }).icaze, 358);
  // Söndürmə və dəftərsiz iş.
  assert.equal(SV.kvotaTemp(T, { GEMINI_SAY_FAYL: defter(T, 500), VIDEO_TEMP: "0" }), null);
  assert.equal(SV.kvotaTemp(T, {}), null);
  assert.equal(SV.kvotaTemp(T, { GEMINI_SAY_FAYL: defter(T, 84), VIDEO_TEMP_GUN: "1000" }).dx, false);
});

test("quota pace in the pick: over pace the world and X paths are not asked (the owner's queue still is), the Azerbaijani branch is not held; under pace everything is tried", async () => {
  const T = Date.parse("2026-12-02T10:00:00Z"), dir = fs.mkdtempSync(path.join(os.tmpdir(), "tempsec-"));
  const env = { VIDEO_ACAR: "1", MARAQLI_VIDEO: "0", HESAB_VIDEO: "1", TELEGRAM_VIDEO: "0", INSTAGRAM_VIDEO: "0", MENBE_VIDEO: "0" };
  const cagirildi = [], logs = [];
  const yol = ad => async a => { cagirildi.push(a?.sahib ? `sahib:${a.sahib.id}` : ad); return null; };
  const run = async n => {
    cagirildi.length = 0; logs.length = 0;
    const st = SV.readState("/yoxdur", T);
    await SV.sec({ articles: [], env: { ...env, GEMINI_SAY_FAYL: defter(T, n) }, now: T, state: st, dir, log: s => logs.push(s), xvideo: yol("x"), dunya: yol("dunya"), kanal: yol("kanal"), hesab: yol("hesab"), maraqli: yol("maraqli") });
  };
  await run(200);   // icazə 83 — çox aşılıb
  assert.ok(logs.some(s => /^video: kvota tempi: kvota günündə 200 sorğu, bu ana qədər icazə 83\/440 \(saatda ~28\) — temp aşılıb: dünya\/X və hesab videosu gözləyir, Azərbaycan hadisəsi gedir$/.test(s)), logs.join(" | "));
  assert.ok(!cagirildi.includes("x") && !cagirildi.includes("dunya") && !cagirildi.includes("hesab"), cagirildi.join(","));
  assert.ok(cagirildi.some(c => c.startsWith("sahib:")), `sahibin növbəsi gözləmir: ${cagirildi.join(",")}`);
  await run(10);    // temp daxilində
  assert.ok(!logs.some(s => /temp aşılıb/.test(s)));
  assert.ok(cagirildi.includes("dunya") || cagirildi.includes("x"), cagirildi.join(","));
});

test("Baku morning reserve: the posting hours after Baku midnight and before 12:00 (end of the quota day) keep their share — before midnight, at B − reserve even Azerbaijani news waits; after midnight the reserve is the morning's own", () => {
  // 03.12: 02.12-nin kvotası axşam bitdi, Bakı 08:00–12:00 videosuz qaldı (kvota 08:00 UTC = Bakı 12:00-da yenilənir).
  const A = Date.parse("2026-12-02T19:00:00Z");   // Bakı 23:00, eyni kvota günü
  let t = SV.kvotaTemp(A, { GEMINI_SAY_FAYL: defter(A, 329) });
  assert.equal(t.ehtiyat, 110, "4 saat (Bakı 08–12) × 27,5");
  assert.equal(t.az, false);
  t = SV.kvotaTemp(A, { GEMINI_SAY_FAYL: defter(A, 330) });
  assert.deepEqual([t.az, t.dx, t.hesab], [true, true, true]);
  assert.match(t.izah, /; Bakı səhəri üçün ehtiyat 110\)$/);
  // Günortadan sonra da eyni hədd: 14:41 UTC (Bakı 18:41), 335 sorğu — səhərin payına toxunulur.
  const L = Date.parse("2026-12-02T14:41:00Z");
  assert.equal(SV.kvotaTemp(L, { GEMINI_SAY_FAYL: defter(L, 335) }).az, true);
  // Bakı gecəyarısından sonra (səhər 08:30, kvota günü hələ 02.12-dir): ehtiyat səhərindir — Azərbaycan hadisəsi gözləmir.
  const S = Date.parse("2026-12-03T04:30:00Z");
  t = SV.kvotaTemp(S, { GEMINI_SAY_FAYL: defter(A, 360) });
  assert.deepEqual([t.ehtiyat, t.az, t.dx], [0, false, false]);
  // Yeni kvota günü (Bakı 12:00-dan sonra): ehtiyat yenə ertəsi səhər üçündür.
  const Y = Date.parse("2026-12-03T09:00:00Z");
  t = SV.kvotaTemp(Y, { GEMINI_SAY_FAYL: defter(Y, 331) });
  assert.deepEqual([t.ehtiyat, t.az], [110, true]);
});

test("Baku morning reserve in the pick: Azerbaijani news (and the fresh-event gap jump) waits at the reserve, a hot event and the weather video do not depend on it; the owner's queue stays exempt (#622)", async () => {
  const A = Date.parse("2026-12-02T19:00:00Z"), dir = fs.mkdtempSync(path.join(os.tmpdir(), "ehtiyat-"));
  const env = { VIDEO_ACAR: "1", MARAQLI_VIDEO: "0", HESAB_VIDEO: "1", TELEGRAM_VIDEO: "1", INSTAGRAM_VIDEO: "1", MENBE_VIDEO: "0", HAVA_VIDEO: "0" };
  const cagirildi = [], logs = [];
  const yol = ad => async a => { cagirildi.push(a?.sahib ? `sahib:${a.sahib.id}` : ad); return null; };
  const run = async n => {
    cagirildi.length = 0; logs.length = 0;
    await SV.sec({ articles: [], env: { ...env, GEMINI_SAY_FAYL: defter(A, n) }, now: A, state: SV.readState("/yoxdur", A), dir, log: s => logs.push(s), xvideo: yol("x"), dunya: yol("dunya"), kanal: yol("kanal"), hesab: yol("hesab"), maraqli: yol("maraqli") });
  };
  await run(330);
  assert.ok(logs.some(s => /^video: kvota tempi: .*Bakı səhəri üçün ehtiyat 110\) — Bakı səhərinin ehtiyatına çatılıb/.test(s)), logs.join(" | "));
  assert.ok(!["kanal", "x", "dunya", "hesab"].some(k => cagirildi.includes(k)), cagirildi.join(","));
  assert.ok(cagirildi.some(c => c.startsWith("sahib:")) || !cagirildi.length, cagirildi.join(","));
  await run(200);   // ehtiyata çatılmayıb: Azərbaycan yolu (kanal) yoxlanır
  assert.ok(!logs.some(s => /ehtiyatına çatılıb/.test(s)));
  assert.ok(cagirildi.includes("kanal"), cagirildi.join(","));
  const sv = fs.readFileSync(path.join(__dirname, "../.github/scripts/sosial-video.cjs"), "utf8");
  assert.match(sv, /if \(!tk && kvotaTemp\(now, env\)\?\.az\) \{ log\("video: Bakı səhərinin Gemini ehtiyatına çatılıb/, "fasiləni keçən təzə hadisə də gözləyir");
  assert.match(sv, /const r = tp\?\.az \? \{\} : await xeberSec\(xArgs, false\);/);
});
