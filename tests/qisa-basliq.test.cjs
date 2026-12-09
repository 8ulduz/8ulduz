// Qısa başlıq üçün ayrıca kiçik sorğu (koordinator, 2026-12-03): flash kvotası bitəndə lite əsas X mətn cavabında «qisa_basliq»-ı boş
// qaytarır, izahın cümləsi 100 simvoldan uzun olan hər X videosu düşürdü (Ms. Rachel: iş 47064116701, 47072340076). İndi bir cümləlik
// ayrıca sorğu gedir (zəncir VS.gemini: flash → lite → Gemma); cavab adi başlıq yoxlamasından, Gemma-nınkı köçürmədən də keçir; alınmasa
// video əvvəlki kimi getmir (başlıq kəsilmir). Gemini saxtadır — şəbəkə yoxdur.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const VD = require("../.github/scripts/video-dunya.cjs");
const VS = require("../.github/scripts/video-ssenari.cjs");
const D = require("../.github/scripts/video-dil.cjs").dil();

const UZUN = "Məktəbəqədər təhsil müəllimi Reyçel adların ələ salınmasının və islamofobiyanın yolverilməz olduğunu bildirib.";
const QISA = "Müəllim Reyçel adların ələ salınmasının yolverilməz olduğunu bildirib";
const ELAVE = "O, insanların fələstinlilər haqqında az bildiyini və ərəb əleyhinə fikirlərin onu üzdüyünü deyib. Onun sözlərinə görə, uşaqlara öz mədəniyyəti ilə qürur duymağı öyrətmək lazımdır.";
const ESLI = "Ms Rachel says people should not make fun of children's names and talks about Palestinians and Arab culture";
const c = { id: VD.xId("2127477400355422401"), c: UZUN, x: { id: "2127477400355422401", a: "MsRachel", n: "Ms Rachel" } };
const ENV = { GEMINI_API_KEY: "g", VIDEO_GEMINI_WAIT_MS: "0", TERCUME_MENA: "0" };

// Saxta Gemini: əsas X mətn sorğusu → esas, qısa başlıq sorğusu («qısa variantını yaz») → qisa (null — Gemini 400). gemma: Gemma cavabı
// (JSON rejimi yoxdur — mətnin içində JSON). sorgu — generateContent çağırışları (model, sorğunun növü).
function gem({ esas, qisa, gemma = null }) {
  const sorgu = [];
  const ok = text => ({ ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text }] } }] }) });
  const f = async (url, o = {}) => {
    if (/models\?pageSize/.test(url)) return { ok: true, json: async () => ({ models: [{ name: "models/gemini-3.5-flash-lite", supportedGenerationMethods: ["generateContent"] }, { name: "models/gemma-4-31b-it", supportedGenerationMethods: ["generateContent"] }] }) };
    const model = /models\/([^:]+):generateContent/.exec(url)?.[1] || "", p = JSON.parse(o.body).contents[0].parts.map(x => x.text || "").join("");
    // ekran — ekranın 2 sətirlik başlığı (VS.qisaSigan; sahib, 2026-12-06): paylaşımın başlığı (69 simvol) 2 sətrə sığmır, bir dəfə istənir.
    const nov = /Onun qısa variantını yaz/.test(p) ? "qisa" : /Əvvəlki variant qəbul olunmadı/.test(p) ? "ekran" : "esas";
    sorgu.push(`${model}:${nov}`);
    if (nov === "esas") return ok(JSON.stringify(esas));
    if (nov === "ekran") return ok("{}");
    if (/^gemma-/.test(model)) return gemma == null ? { ok: false, status: 400, json: async () => ({}), text: async () => "" } : ok(gemma);
    return qisa == null ? { ok: false, status: 400, json: async () => ({ error: { message: "bad request" } }), text: async () => "bad request" } : ok(JSON.stringify(qisa));
  };
  return { f, sorgu };
}
const opt = (g, env = {}, logs = []) => ({ env: { ...ENV, ...env }, fetch: g.f, policy: () => false, log: s => logs.push(s), D, sahib: false, esli: ESLI });

test("the main answer has no short title (flash quota gone, lite left it empty): one small separate request writes it, the video keeps the full sentence's meaning", async () => {
  VS._gemSifirla();
  const g = gem({ esas: { elave: ELAVE, basliq: "", qisa_basliq: "" }, qisa: { qisa_basliq: `${QISA}.` } }), logs = [];
  const m = await VD.xMetn(c, opt(g, {}, logs));
  assert.equal(m.title, QISA, JSON.stringify(m));
  assert.deepEqual(g.sorgu, ["gemini-3.5-flash-lite:esas", "gemini-3.5-flash-lite:qisa", "gemini-3.5-flash-lite:ekran"]);
  assert.ok(logs.some(s => s === `X videosu: qısa başlıq əsas cavabda yox idi — ayrıca sorğu: «${QISA}»`), logs.join("\n"));
  assert.match(VD.X_QISA_PROMPT, /ən çox \{hedef\} simvol/);
  assert.equal(VD.X_QISA_HEDEF, 90);
});

test("the separate answer must pass the same title checks — too long, cut, or missing keeps the old rule: no video, the title is never cut", async () => {
  VS._gemSifirla();
  let m = await VD.xMetn(c, opt(gem({ esas: { elave: ELAVE, basliq: "", qisa_basliq: "" }, qisa: { qisa_basliq: `${UZUN} Bu, uşaqlar üçün vacibdir` } })));
  assert.match(m.yox, /^başlıq 109 simvoldur \(ən çox 100\) — kəsilsə yarımçıq qalır; qısa başlıq yazılmayıb; ayrıca sorğu: uzunluq \d+ \(12–100\)$/);
  m = await VD.xMetn(c, opt(gem({ esas: { elave: ELAVE, basliq: "", qisa_basliq: "" }, qisa: { qisa_basliq: "Müəllim Reyçel adların ələ salınmasının…" } })));
  assert.match(m.yox, /ayrıca sorğu: kəsilmiş başlıq$/);
  // Əsas cavabın qısa başlığı uzundursa da ayrıca sorğu gedir.
  m = await VD.xMetn(c, opt(gem({ esas: { elave: ELAVE, basliq: "", qisa_basliq: `${UZUN} Əlavə` }, qisa: { qisa_basliq: QISA } })));
  assert.equal(m.title, QISA);
  // Heç bir model yazmadı (lite 400, Gemma 400): video getmir.
  VS._gemSifirla();
  m = await VD.xMetn(c, opt(gem({ esas: { elave: ELAVE, basliq: "", qisa_basliq: "" }, qisa: null })));
  assert.match(m.yox, /qısa başlıq yazılmayıb; ayrıca sorğu: (cavab yoxdur|cavabda qisa_basliq yoxdur)$/);
});

test("Gemma writes the short title when lite cannot: it passes the language gate and the copy check (#666) and is logged as «gemma»; VIDEO_GEMMA_METN=0 refuses it", async () => {
  VS._gemSifirla();
  const g = gem({ esas: { elave: ELAVE, basliq: "", qisa_basliq: "" }, qisa: null, gemma: `Cavab:\n{"qisa_basliq": "${QISA}"}` }), logs = [];
  const m = await VD.xMetn(c, opt(g, {}, logs));
  assert.equal(m.title, QISA, logs.join("\n"));
  assert.deepEqual(g.sorgu.slice(-3), ["gemini-3.5-flash-lite:qisa", "gemma-4-31b-it:qisa", "gemini-3.5-flash-lite:ekran"]);
  assert.ok(logs.some(s => /^video: gemma — gemma-4-31b-it: qısa başlıq — keçdi$/.test(s)), logs.join("\n"));
  VS._gemSifirla();
  const m2 = await VD.xMetn(c, opt(gem({ esas: { elave: ELAVE, basliq: "", qisa_basliq: "" }, qisa: null, gemma: `{"qisa_basliq": "${QISA}"}` }), { VIDEO_GEMMA_METN: "0" }));
  assert.match(m2.yox, /ayrıca sorğu: gemma \(gemma-4-31b-it\): mətn yazdırılmır \(VIDEO_GEMMA_METN=0\)$/);
  // Köçürmə: Gemma paylaşımın cümləsini olduğu kimi qaytarırsa qəbul olunmur.
  VS._gemSifirla();
  const kopya = "Ms Rachel says people should not make fun of children's names";
  const r = await VD.xQisaBasliq(UZUN, { env: ENV, fetch: gem({ esas: {}, qisa: null, gemma: `{"qisa_basliq": "${kopya}"}` }).f, log: () => {}, D, yoxla: () => "", menbe: ESLI });
  assert.match(r.yox, /^gemma \(gemma-4-31b-it\): mənbəni köçürür \(100%\)$/);
});

test("without a key nothing is asked; the shared title check is the one xMetn uses (length, cut, site rule, blood word, language gate)", async () => {
  assert.deepEqual(await VD.xQisaBasliq(UZUN, { env: {}, fetch: async () => { throw new Error("sorğu olmamalıdır"); } }), { yox: "açar yoxdur" });
  const yoxla = VD.basliqYoxOf({ policy: a => (/qadağan/.test(a.title) ? "qayda" : ""), kenar: /meyit/iu, menbe: ESLI, env: {} });
  assert.match(yoxla("Qısa"), /^uzunluq 4/);
  assert.equal(yoxla("Müəllim Reyçel adların ələ salınmasının..."), "kəsilmiş başlıq");
  assert.equal(yoxla("Bu başlıq qadağan sözlə yazılıb"), "saytın qaydasından keçmir");
  assert.equal(yoxla("Yolda meyit tapılıb deyə xəbər yayılıb"), "qan və ya meyit sözü");
  assert.equal(yoxla(QISA), "");
});

test("owner's item with a few words of speech and no commentary-worthy fact is not rejected: the second sentence comes from the frames (volcano 2130210785561600008, 2 s speech)", async () => {
  VS._gemSifirla();
  const cv = { id: VD.xId("2130210785561600008"), c: "Endonezya'da bir yanardağın patlama anı.", x: { id: "2130210785561600008", a: "gazetory", n: "Gazetory" } };
  const esas = { elave: "", basliq: "İndoneziyada yanardağın püskürmə anı kameraya düşüb", qisa_basliq: "", qisa: "Yanardağ püskürür", izah: "İndoneziyada yanardağın püskürmə anı kameraya düşüb", tercume: [] };
  const g = gem({ esas, qisa: { qisa_basliq: "Yanardağ püskürür" } });
  const o = { ...opt(g), sahib: true, yazi: "Oh my god look", yaziDil: "en", gorunti: false };
  const m = await VD.xMetn(cv, o);
  assert.ok(!m.yox, JSON.stringify(m));
  assert.equal(m.kadrCumle, true);
  assert.equal(m.gorunti, true);
  // sahib olmayan element eyni halda əvvəlki kimi rədd edilir
  VS._gemSifirla();
  const r = await VD.xMetn(cv, { ...opt(gem({ esas })), sahib: false, yazi: "Oh my god look", yaziDil: "en", gorunti: false });
  assert.match(r.yox || "", /aydın fakt yoxdur/);
});
