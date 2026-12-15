// Sahib, 2026-12-08 (Şanlıurfa/bpthaber 2129610709592142131): ekrandakı başlıq yarımçıq («…barmağı qopan qız uşağını»), təsvirdə
// «xəstəxana çatdırıb» (yönlük şəkilçisi yoxdur). Qısaldılmış başlıq tam cümlə olmalıdır; hal şəkilçisi düzəldilir.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const VX = require("../.github/scripts/video-xeber.cjs");
const VS = require("../.github/scripts/video-ssenari.cjs");
const GQ = require("../.github/scripts/dil-qrammatika.cjs");

const TAM = "Şanlıurfada motosiklet sürücüsü barmağı qopan qız uşağını xəstəxana çatdırıb";

test("basliqQisalt: never cuts a title into a sentence without a verb (Şanlıurfa)", () => {
  const q = VX.basliqQisalt(TAM);
  assert.ok(!/(?:uşağını|xəstəxana)$/.test(q), "dangling case-ending word: " + q);
  assert.equal(VX.basliqCumleTam("Şanlıurfada motosiklet sürücüsü barmağı qopan qız uşağını"), false);
  assert.equal(VX.basliqCumleTam("Motosikletçi barmağı qopan qızı xəstəxanaya çatdırdı"), true);
  assert.equal(VX.basliqCumleTam("Bakıda güclü yağış nəticəsində yollarda tıxac yarandı"), true);
  assert.equal(VX.basliqCumleTam("Mədinədə zəvvarlar üçün açılan çətirlərin işləmə mexanizmi"), true, "noun-phrase titles are complete");
  assert.equal(VX.basliqCumleTam("Bakıda yeni metro stansiyası və"), false);
  assert.equal(VX.basliqCumleTam("Bakıda yeni metro açıl…"), false);
});

test("qisaBasliq: Gemini's complete 52-char short title is accepted when it fits 2 lines", () => {
  assert.equal(VS.qisaDilli("Motosikletçi barmağı qopan qızı xəstəxanaya çatdırdı", "", {}, { title: TAM, text: TAM, log: () => {} }), "Motosikletçi barmağı qopan qızı xəstəxanaya çatdırdı");
});

test("halDuzelt: missing dative before a motion verb is fixed; correct forms untouched", () => {
  assert.equal(GQ.halDuzelt(TAM).text, "Şanlıurfada motosiklet sürücüsü barmağı qopan qız uşağını xəstəxanaya çatdırıb");
  assert.equal(GQ.halDuzelt("Uşaqlar məktəb getdi").text, "Uşaqlar məktəbə getdi");
  assert.equal(GQ.halDuzelt("Onlar evə getdilər").text, "Onlar evə getdilər");
  assert.equal(GQ.halDuzelt("Xəstəxanada həkimlər işləyir").text, "Xəstəxanada həkimlər işləyir");
});

test("diktorluNov: no narrator on any clip with its own sound (news included); silent/music-only news may have narration", () => {
  const klip = { tur: "x", movzu: "xeber", menbeVideo: { file: "k.mp4" } };
  assert.equal(VX.diktorluNov({ ...klip, ses_qrup: { grup: 3, audio: true, db: -17.4, sebeb: "danışıq yoxdur (2.4 s nitq)" } }, {}), false);
  assert.equal(VX.diktorluNov({ ...klip, ses_qrup: { grup: 2, audio: true, db: -16 } }, {}), false);
  assert.equal(VX.diktorluNov({ ...klip, ses_qrup: { grup: 3, audio: false } }, {}), true);
  assert.equal(VX.diktorluNov({ ...klip, ses_qrup: { grup: 3, audio: true, db: -15, sebeb: "danışıq yoxdur — mahnı/musiqi" } }, {}), true);
  assert.equal(VX.diktorluNov({}, {}), true, "klipsiz sayt xəbəri — diktor");
  assert.equal(VX.diktorluNov({ tur: "hesab", ses_qrup: { audio: false } }, {}), false);
});

test("dil-qrammatika.duzelt: Gemini suffix-only fix is accepted; word-changing fix is rejected; failure falls back to the rule fixer", async () => {
  const x = { title: "Uşağı xəstəxana apardılar", text: "Qız yaralanıb" };
  // 1) suffix-only (rule already fixes the dative; Gemini adds the accusative)
  let r = await GQ.duzelt({ text: "Sürücü uşağı xəstəxanada çatdırıb" }, { gemini: async () => JSON.stringify({ text: "Sürücü uşağı xəstəxanaya çatdırıb" }) });
  assert.equal(r.obj.text, "Sürücü uşağı xəstəxanaya çatdırıb");
  // 2) Gemini rewrites words → rejected, text unchanged (nothing for the rule to fix)
  r = await GQ.duzelt({ text: "Qız yaralanıb" }, { gemini: async () => JSON.stringify({ text: "Qız ağır xəsarət alıb" }) });
  assert.equal(r.obj.text, "Qız yaralanıb");
  // 3) number change rejected
  r = await GQ.duzelt({ text: "5 nəfər yaralanıb" }, { gemini: async () => JSON.stringify({ text: "6 nəfər yaralanıb" }) });
  assert.equal(r.obj.text, "5 nəfər yaralanıb");
  // 4) Gemini fails → rule fixer remains
  r = await GQ.duzelt(x, { gemini: async () => { throw new Error("503"); } });
  assert.equal(r.obj.title, "Uşağı xəstəxanaya apardılar");
  // 5) no Gemini at all
  r = await GQ.duzelt({ title: "Polis evə getdi" }, {});
  assert.equal(r.obj.title, "Polis evə getdi");
  assert.equal(GQ.geminiOf({ env: {} }), null);
});

test("kino: 8ulduz.az and the site badge accompany only the film title, without source or scene description", () => {
  const a = { id: "k".repeat(16), kind: "kino", tur: "kino", title: "Ulduz filmində kişi otaqda danışır", text: "Kişi otaqda danışır.", film: { ad: "Ulduz", il: 1964, rejissor: ["A B"] }, publishedAt: "2026-12-08T10:00:00Z" };
  const p = VX.prepare(a, { footage: true, menbe: true });
  const ev = VX.ass(p, VX.timeline(p, { dur: 40 })).split("\n").filter(l => l.startsWith("Dialogue:"));
  const styles = new Set(ev.map(l => l.split(",")[3]));
  for (const bad of ["Small", "Outro", "When"]) assert.ok(!styles.has(bad), `kino has no «${bad}» text`);
  assert.ok(ev.some(l => /,Brand,.*8ulduz\.az$/.test(l)));
  assert.deepEqual(ev.filter(l => l.includes(",Chip,")).map(l => l.split("}").at(-1)), ["saytına baxın"]);
  const head = ev.filter(l => l.split(",")[3] === "Head").map(l => l.replace(/^Dialogue:[^{]*/, "").replace(/\{[^}]*\}/g, "")).join(" ");
  assert.equal(head, "Ulduz (1964)");
});

test("kino: qısa film adı yalnız orijinal danışıq təsdiqlənəndə hər iki hesabda paylaşılır", () => {
  const { metaOf } = require("../.github/scripts/v2/paylas.cjs");
  const { fbText, igText } = require("../.github/scripts/sosial-video.cjs");
  const x = { id:"film1", kino:true, film:"Ulduz", title:"Ulduz", dil:"az", text:"Ulduz filmində kişi otaqda danışır." };
  for (const post of [fbText, igText]) {
    assert.deepEqual(post(metaOf(x)).split("\n\n").slice(0, -1), ["Ulduz"]);
    assert.equal(post(metaOf({ ...x, kino:false })), "");
    assert.equal(post(metaOf({ ...x, dil:"ru" })), "");
    assert.equal(post(metaOf({ ...x, film:"Sevil" })), "");
    assert.equal(post(metaOf({ ...x, title:"https://example.com", film:"https://example.com" })), "");
  }
});
