"use strict";
// Başlıq, kadr və diktor uyğunluğu — X yolu (sahib, 2026-12-07 — metro/eskalator, iş 47833963728; tests/basliq-kadr-uygun.test.cjs kanal,
// video-menbe.test.cjs xəbər/dünya, video-hesab.test.cjs hesab). X kadr sorğusu (xKadrYoxla) eyni iki sualı soruşur: başlığın iddiası
// kadrda görünürmü, diktor başlıqla eyni mövzudadırmı. Yeni sorğu yoxdur; saat dondurulub.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs"), os = require("os"), path = require("path");
const VD = require("../.github/scripts/video-dunya.cjs");

const NOW = Date.parse("2026-12-07T09:00:00Z");
const ENV = { GEMINI_API_KEY: "g", VIDEO_GEMINI_WAIT_MS: "0", VIDEO_BIRGE: "0", VIDEO_IZ: "0" };
const X = { metn: "paylasim", title: "Bakı metrosunda eskalatorun qəfil dayanması sıxlığa səbəb olub", qisa: "Metroda eskalator dayandı",
  text: "Bakı metrosunda eskalator qəfil dayanıb, sərnişinlər pilləkənlə qalxıblar. Stansiyada qısa müddət sıxlıq yaranıb və növbətçilər sərnişinləri yönləndiriblər. Metropoliten bildirib ki, eskalator texniki baxışdan sonra yenidən işə salınıb.", izah: "Bakı metrosunda eskalator qəfil dayanıb",
  tercume: { seqmentler: [{ az: "Hörmətli sərnişinlər, sahibsiz əşyalar barədə növbətçiyə məlumat verin." }] } };
const YENI = "Bakı metrosunda sərnişinlər eskalatorla yuxarı qalxırlar";
const gem = (cavab, sorgu = []) => async (url, init) => {
  if (/decisions/.test(url)) return { ok: true, json: async () => ({ answers: { usaq: { noul: 0.1 }, cilpaq: { noul: 0.05 } } }) };
  if (/models\?pageSize/.test(url)) return { ok: true, json: async () => ({ models: [{ name: "models/gemini-3.5-flash-lite", supportedGenerationMethods: ["generateContent"] }] }) };
  sorgu.push(JSON.stringify(JSON.parse(init.body)));
  return { ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text: JSON.stringify({ gorunur: true, qan: false, cilpaq: false, usaq: false, usaq_zorakiliq: false, yayim: false, sebeb: "", ...cavab }) }] } }] }) };
};

test("X videosu: metro-type mismatch — one frame request carries title, short title and narrator; the verdicts adapt the title or stop", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "bk-x-")), logs = [], o = { dir, env: ENV, log: s => logs.push(s), deps: { kadrlar: () => [Buffer.from("jpg")] }, policy: () => false };
  const sorgu = [];
  const r = await VD.xKadrYoxla(X, { ...o, fetch: gem({ iddia_gorunur: false, basliq_kadr: YENI, qisa_kadr: "Metroda 7 eskalator", diktor_zidd: false, sebeb: "dayanma görünmür" }, sorgu) });
  assert.equal(sorgu.length, 1, `yeni Gemini sorğusu yoxdur: ${JSON.stringify(r)} ${logs.join(" | ")}`);
  for (const s of [X.title, X.qisa, "sahibsiz əşyalar", "iddia_gorunur", "diktor_zidd"]) assert.ok(sorgu[0].includes(s), s);
  assert.deepEqual(r, { ok: true, basliq: YENI, qisa: "", sebeb: "dayanma görünmür" }, "uydurma rəqəmli qısa başlıq atılır");
  // Diktor başqa mövzudadır: video getmir.
  assert.match((await VD.xKadrYoxla(X, { ...o, fetch: gem({ iddia_gorunur: true, diktor_zidd: true, sebeb: "diktor elan oxuyur" }) })).dayan, /diktorun danışığı başlıqdan başqa mövzudadır/);
  // İddia görünmür, dürüst başlıq yazılmayıb və ya saytın qaydasından keçmir: video getmir.
  assert.match((await VD.xKadrYoxla(X, { ...o, fetch: gem({ iddia_gorunur: false, basliq_kadr: "" }) })).dayan, /başlığın iddiası kadrda görünmür/);
  assert.match((await VD.xKadrYoxla(X, { ...o, policy: () => true, fetch: gem({ iddia_gorunur: false, basliq_kadr: YENI }) })).dayan, /saytın qaydasından keçmir/);
  // Köhnə formatlı cavab (sahələr yoxdur) keçir.
  assert.deepEqual(await VD.xKadrYoxla(X, { ...o, fetch: gem({}) }), { ok: true });
});

test("X videosu: xHazirla passes the site policy to the frame check and writes the frame-matched title, dropping the old short title", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "bk-xh-")), file = path.join(dir, "reels.json"), logs = [], got = [];
  fs.writeFileSync(file, JSON.stringify({ items: [] }));
  const sahib = VD.sahibOxu().find(i => i.id === "2127731435633311882");
  const x = await VD.xHazirla({ now: NOW, state: {}, env: { GEMINI_API_KEY: "g", VIDEO_YAZI: "1", X_ESLI_GOZLE_MS: "0" }, policy: () => false, dir, log: s => logs.push(s), file, sahib,
    deps: { xEsli: async () => "", indir: async (u, f) => (fs.writeFileSync(f, "x"), ""), yaz: () => ({ audio: true, soz: 0, nitq_s: 0 }), erkenRedd: () => "", isti: () => [],
      xMetn: async () => ({ text: X.text, title: X.title, qisa: X.qisa, gorunti: true }),
      kadrYoxla: async (g, op) => { got.push([g.title, typeof op.policy]); return { ok: true, basliq: YENI, qisa: "", sebeb: "dayanma görünmür" }; } } });
  assert.ok(x, logs.join(" | "));
  assert.deepEqual(got, [[X.title, "function"]]);
  assert.equal(x.title, YENI);
  assert.equal(x.qisa, undefined);
  assert.ok(logs.some(s => /X videosu: başlığın iddiası kadrda görünmür \(dayanma görünmür\) — başlıq kadra uyğunlaşdırıldı/.test(s)), logs.join(" | "));
});
