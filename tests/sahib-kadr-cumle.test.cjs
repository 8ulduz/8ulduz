// Sahibin elementinin təsdiqlənmiş kadr cümləsi (video-sahib.json «kadrCumle»; koordinator, 2026-12-03 — Muş: FB/IG-yə gedən cümlədə
// «dayanaraq dayanıb» vardı; YouTube/TikTok nüsxəsi «Ailə avtosalonun qarşısında maşınların əhatəsində dayanıb şəkil çəkdirir.» ilə).
// Gemini-nin cümləsinin yerinə gedir, yoxlaması (kadrCumleYoxla, dil qapısı) eynidir; xeber.json-a ayrıca sahə yazılmır.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs"), os = require("os"), path = require("path");
const VD = require("../.github/scripts/video-dunya.cjs");
const DY = require("../.github/scripts/dil-yoxla.cjs");

const MUS = "2127752929318993967", DUZ = "Ailə avtosalonun qarşısında maşınların əhatəsində dayanıb şəkil çəkdirir.";
const gem = kadr_cumle => async url => {
  if (/decisions/.test(url)) return { ok: true, json: async () => ({ answers: { usaq: { noul: 0.1 }, cilpaq: { noul: 0.05 } } }) };
  if (/models\?pageSize/.test(url)) return { ok: true, json: async () => ({ models: [{ name: "models/gemini-3.5-flash-lite", supportedGenerationMethods: ["generateContent"] }] }) };
  return { ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text: JSON.stringify({ gorunur: true, qan: false, cilpaq: false, usaq: false, usaq_zorakiliq: false, yayim: false, sebeb: "", kadr_cumle }) }] } }] }) };
};
const ENV = { GEMINI_API_KEY: "g", VIDEO_GEMINI_WAIT_MS: "0", VIDEO_BIRGE: "0", VIDEO_IZ: "0" };
const X = { metn: "paylasim", kadrCumle: true, text: "Muşda avtosalonun qarşısındakı maşınlarla xatirə şəkli çəkdirən ailəyə avtomobil hədiyyə ediləcək.", izah: "Muşda avtosalonun qarşısındakı maşınlarla xatirə şəkli çəkdirən ailəyə avtomobil hədiyyə ediləcək" };

test("Muş carries the coordinator's sentence; it passes the frame-sentence check and the language gate", () => {
  const m = VD.sahibOxu().find(x => x.id === MUS);
  assert.equal(m.kadrCumle, DUZ);
  assert.equal(VD.kadrCumleYoxla(DUZ, X.izah), "");
  assert.equal(DY.metnYoxla({ metn: `${X.text} ${DUZ}` }).kecir, true);
  assert.deepEqual(VD.sahibOxu().filter(x => x.kadrCumle).map(x => x.id), [MUS], "yalnız Muş");
});

test("the frame check takes the owner's sentence instead of Gemini's, still checks it, and the frame verdict still applies", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "kc-")), logs = [], o = { dir, env: ENV, log: s => logs.push(s), deps: { kadrlar: () => [Buffer.from("jpg")] } };
  assert.deepEqual(await VD.xKadrYoxla({ ...X, kadr_cumle_sahib: DUZ }, { ...o, fetch: gem("Başqa cümlə: insanlar maşınların yanında gəzir.") }), { ok: true, kadrCumle: DUZ });
  assert.ok(logs.includes(`X videosu: kadr cümləsi sahibin elementindən — «${DUZ}»`), logs.join(" | "));
  // Yoxlama eynidir: qısa və ya rəqəmli cümlə keçmir.
  assert.match((await VD.xKadrYoxla({ ...X, kadr_cumle_sahib: "Qısa." }, { ...o, fetch: gem(DUZ) })).dayan, /kadr cümləsi keçmədi \(uzunluq/);
  // Kadr hökmü dəyişmir: Gemini «gorunur: false» desə video getmir.
  const f = async (url, init) => { const r = await gem(DUZ)(url, init); if (!/generateContent/.test(url)) return r; return { ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text: JSON.stringify({ gorunur: false, qan: false, cilpaq: false, usaq: false, usaq_zorakiliq: false, yayim: false, sebeb: "uyğun deyil", kadr_cumle: DUZ }) }] } }] }) }; };
  assert.match((await VD.xKadrYoxla({ ...X, kadr_cumle_sahib: DUZ }, { ...o, fetch: f })).dayan, /deyilən hadisə kadrlarda görünmür/);
});

test("xHazirla hands the sentence to the frame check only for an owner item that has one; xeber.json does not carry it", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "kc-x-")), file = path.join(dir, "reels.json"), got = [];
  fs.writeFileSync(file, JSON.stringify({ items: [] }));
  const run = sahib => VD.xHazirla({ now: Date.parse("2026-12-03T07:00:00Z"), state: {}, env: { GEMINI_API_KEY: "g", VIDEO_YAZI: "1", X_ESLI_GOZLE_MS: "0" }, policy: () => false, dir, log: () => {}, file, sahib,
    deps: { xEsli: async () => "", indir: async (u, f) => (fs.writeFileSync(f, "x"), ""), yaz: () => ({ audio: true, soz: 0, nitq_s: 0 }), erkenRedd: () => "", isti: () => [],
      xMetn: async () => ({ text: X.text, title: X.izah, gorunti: true, kadrCumle: true }), kadrYoxla: async o => { got.push(o.kadr_cumle_sahib); return { ok: true, kadrCumle: DUZ }; } } });
  const items = VD.sahibOxu(), x = await run(items.find(i => i.id === MUS));
  await run(items.find(i => i.id === "2127731435633311882"));
  assert.deepEqual(got, [DUZ, undefined]);
  assert.ok(x, "Muş hazırlandı");
  assert.equal(x.kadr_cumle_sahib, undefined);
  assert.ok(x.text.endsWith(DUZ), x.text);
});
