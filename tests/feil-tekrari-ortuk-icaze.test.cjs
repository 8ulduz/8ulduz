// Koordinator, 2026-12-03 — Muş (iş 47044873250), FB və IG-yə getdi:
//   - kadr cümləsi «Ailə avtosalonun qarşısında maşınların əhatəsində dayanaraq dayanıb şəkil çəkdirir.» — eyni kökdən iki feil dalbadal;
//     dil qapısına sərt sinif (feil), kadr cümləsi bir dəfə düzəlir («dayanaraq dayanıb» → «dayanıb»), göstərişə «eyni feili təkrarlama»;
//   - montajdan əvvəlki örtük tapması Decision-dan sahibin icazəsiz keçdi (0,46 ≥ 0,45 — «yoxlanmadı»): icazə ora da ötürülür, qapı eynidir.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs"), os = require("os"), path = require("path");
const DY = require("../.github/scripts/dil-yoxla.cjs");
const VD = require("../.github/scripts/video-dunya.cjs");

const MUS = "Ailə avtosalonun qarşısında maşınların əhatəsində dayanaraq dayanıb şəkil çəkdirir.";
const DUZ = "Ailə avtosalonun qarşısında maşınların əhatəsində dayanıb şəkil çəkdirir.";

test("language gate: two verbs of the same root in a row (Muş: «dayanaraq dayanıb») stop the text; the corrected sentence passes; other constructions are not touched", () => {
  const r = DY.metnYoxla({ metn: MUS });
  assert.equal(r.kecir, false);
  assert.match(r.sebeb, /«dayanaraq dayanıb» — eyni kökdən iki feil dalbadal \(dayanıb\)/);
  assert.equal(r.duzelt, true, "Gemini-yə bir dəfə düzəlişə gedir (dilDovresi)");
  assert.equal(DY.metnYoxla({ metn: DUZ }).kecir, true);
  for (const s of ["O, gedərək gedib evə çatdı.", "Uşaq baxıb baxır.", "Tələbələr oxuyaraq oxuyur.", "Sürücü dayanaraq dayandı."]) assert.equal(DY.feilTekrari(s).length, 1, s);
  // Düzgün quruluşlar: inkar («qalıb qalmadığı»), defisli təkrar, qısa kök («edib edəcəyini»), fərqli feillər.
  for (const s of ["Bakıda qalıb qalmadığı bilinmir.", "Gəlib gəlmədiyi məlum deyil.", "Yavaş-yavaş yeriyir.", "Kömək edib edəcəyini dedi.", "Polis gələrək yoxlama apardı.", "Kadrda gəlib gedən insanlar var."])
    assert.deepEqual(DY.feilTekrari(s), [], s);
  // Başlıqda da tutulur.
  assert.equal(DY.metnYoxla({ basliq: "Sürücü dayanaraq dayandı", metn: DUZ }).kecir, false);
});

test("frame sentence: the prompt says not to repeat the verb; the check refuses it; the X frame check fixes it once (the second verb stays)", async () => {
  assert.match(VD.xKadrPromptOf("Mətn.", 4, undefined, true), /Eyni feili təkrarlama: eyni kökdən iki feil dalbadal yazma \(«dayanaraq dayanıb» yox, «dayanıb»\)/);
  assert.equal(VD.kadrCumleYoxla(MUS, "Muşda avtosalonun qarşısındakı maşınlarla xatirə şəkli çəkdirən ailə"), "eyni kökdən iki feil: «dayanaraq dayanıb»");
  assert.equal(VD.kadrCumleYoxla(DUZ, "Muşda avtosalonun qarşısındakı maşınlarla xatirə şəkli çəkdirən ailə"), "");
  // xKadrYoxla: Gemini Muşun cümləsini qaytarır — video düzəlmiş cümlə ilə gedir.
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "feil-")), logs = [];
  const f = async url => {
    if (/decisions/.test(url)) return { ok: true, json: async () => ({ answers: { usaq: { noul: 0.1 }, cilpaq: { noul: 0.05 } } }) };
    if (/models\?pageSize/.test(url)) return { ok: true, json: async () => ({ models: [{ name: "models/gemini-3.5-flash-lite", supportedGenerationMethods: ["generateContent"] }] }) };
    return { ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text: JSON.stringify({ gorunur: true, qan: false, cilpaq: false, usaq: false, usaq_zorakiliq: false, yayim: false, sebeb: "", kadr_cumle: MUS }) }] } }] }) };
  };
  const x = { metn: "paylasim", kadrCumle: true, text: "Muşda avtosalonun qarşısındakı maşınlarla xatirə şəkli çəkdirən ailəyə avtomobil hədiyyə ediləcək.", izah: "Muşda avtosalonun qarşısındakı maşınlarla xatirə şəkli çəkdirən ailəyə avtomobil hədiyyə ediləcək" };
  const r = await VD.xKadrYoxla(x, { dir, env: { GEMINI_API_KEY: "g", VIDEO_GEMINI_WAIT_MS: "0", VIDEO_BIRGE: "0", VIDEO_IZ: "0" }, fetch: f, log: s => logs.push(s), deps: { kadrlar: () => [Buffer.from("jpg")] } });
  assert.deepEqual(r, { ok: true, kadrCumle: DUZ }, logs.join(" | "));
  assert.ok(logs.some(s => s === "X videosu: kadr cümləsində eyni kökdən iki feil — «dayanaraq dayanıb» → «dayanıb»"), logs.join(" | "));
});

test("overlay finding and the pre-montage check get the owner's permission for a permitted item (the whole overlay block uses it); the gate itself is the same", () => {
  const sv = fs.readFileSync(path.join(__dirname, "../.github/scripts/sosial-video.cjs"), "utf8"), o = sv.slice(sv.indexOf("async function ortukluSec("));
  assert.match(o, /const oenv = x\.sahib && require\("\.\/qadaga\.cjs"\)\.sahibIcazesi\(x\) \? \{ \.\.\.env, QADAGA_SAHIB_ICAZE: "1" \} : env;\n    if \(!redd && env\.VIDEO_ORTUK !== "0"\) \{\n      const env = oenv;/);
  const blok = o.slice(o.indexOf("const env = oenv;"), o.indexOf("if (ortukRedd) izYaz("));
  assert.match(blok, /await tapFn\(file, \{ env, log, tam(, uzOrt)? \}\)/);
  assert.match(blok, /await onFn\(file, plan, olcu\.dur, \{ env, log, tam, planOf, transkript \}\)/);
  assert.equal(require("../.github/scripts/qadaga.cjs").sahibIcazesi({ sahib: "2127752929318993967" }), true, "Muş (xeber.json sahib)");
});

test("names are not verbs: a capitalised pair or a surname suffix on the second word is skipped (koordinator, 2026-12-03 — «Həbib Həbibov»)", () => {
  for (const s of ["Həbib Həbibov iclasda çıxış edib.", "Nəcib Nəcibli bildirib.", "Rəqib Rəqibli yarışda qalib gəlib.", "Müdir Həbib həbibova müraciət edib.",
    "Səbib Səbibzadə gəlib.", "Nəcib Nəciboğlu danışıb.", "Rəqib Rəqibqızı danışıb.", "Həbib Həbibeva ilə görüşüb.", "Nəcib Nəciblu qeyd edib."])
    assert.deepEqual(DY.feilTekrari(s), [], s);
  assert.equal(DY.metnYoxla({ metn: "Həbib Həbibov iclasda çıxış edib. Komissiya qərarı təsdiqləyib." }).subheli.some(x => x.nov === "feil"), false);
  // Feil cütü cümlə başında da tutulur (birinci söz böyük, ikinci kiçik hərflə).
  assert.deepEqual(DY.feilTekrari("Dayanaraq dayanıb gözlədi.").map(x => x.soz), ["Dayanaraq dayanıb"]);
  assert.deepEqual(DY.feilTekrari(MUS).map(x => x.soz), ["dayanaraq dayanıb"]);
});
