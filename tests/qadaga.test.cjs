// Sərt qapı: azyaşlıya zorakılıq və çılpaqlıq/cinsi məzmun (koordinator, 2026-12-01; Instagram postumuzu «изображение обнаженного тела и
// действия сексуального характера» qaydası ilə sildi; ən uyğun video iş 46454436500 — «İzmirdə autizmli uşaqlara qarşı zorakılıq
// kameralara düşdü»). Decision API saxtadır — şəbəkə yoxdur.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const QD = require("../.github/scripts/qadaga.cjs");
const VQ = require("../.github/scripts/video-qayda.cjs");
const M = require("../.github/scripts/video-menbe.cjs");

// Saxta Decision: hər şəkil üçün verilən ballar; asked — sorğuların sayı.
const decision = (ballar, asked = []) => async (url, o) => {
  asked.push(url);
  const b = JSON.parse(o.body), i = asked.length - 1, s = ballar[i % ballar.length];
  assert.equal(b.model, "gemini-decision-1");
  assert.deepEqual(b.input.map(x => [x.type, x.mime_type]), [["image", "image/jpeg"]]);
  return { json: async () => ({ answers: { usaq: { noul: s.usaq }, cilpaq: { noul: s.cilpaq } } }) };
};
const ENV = { GEMINI_API_KEY: "g" };

test("qadağa: a story about violence against children is never made into a video — before any frame is looked at", () => {
  assert.match(VQ.usaqZorakiliq("İzmirdə autizmli uşaqlara qarşı zorakılıq kameralara düşdü"), /uşaqlara zorakılıq haqqındadır \(«autizmli» \+ «zorakılıq»\)/);
  assert.ok(VQ.usaqZorakiliq("Başlıq", "Bağçada tərbiyəçi körpəni döyüb. Polis araşdırır."), "mətnin istənilən cümləsi");
  assert.ok(VQ.usaqZorakiliq("Məktəbdə şagirdlərə işgəncə verən müəllim saxlanılıb"));
  for (const t of ["Uşaq bağçasında yanğın baş verib", "Polis qadını döyən şəxsi saxlayıb", "Körpənin həyatı xilas edildi", "Məktəbdə şagirdlərə yeni kitablar paylanıb"]) assert.equal(VQ.usaqZorakiliq(t), "", t);
  assert.equal(VQ.usaqZorakiliq("Uşaqlar oyun oynayır. Kişini döyən şəxs saxlanılıb."), "", "fərqli cümlələrdə — bağlı deyil");
});

test("qadağa: every sampled frame goes to the Decision API; one frame over the line stops the clip (child abuse or nudity); no answer is reported", async () => {
  const asked = [];
  const r = await QD.sekiller(["a", "b", "c"], { env: ENV, fetch: decision([{ usaq: 0.1, cilpaq: 0.05 }, { usaq: 0.73, cilpaq: 0.15 }, { usaq: 0.2, cilpaq: 0.1 }], asked) });
  assert.equal(asked.length, 3, "hər kadr soruşulur");
  assert.equal(r.sahe, "usaq");
  assert.equal(r.kadr, 2);
  assert.match(r.dayan, /azyaşlıya zorakılıq.*kadr 2, bal 0\.73/);
  const c = await QD.sekiller(["a"], { env: ENV, fetch: decision([{ usaq: 0.05, cilpaq: 0.9 }]) });
  assert.equal(c.sahe, "cilpaq");
  const ok = await QD.sekiller(["a", "b"], { env: ENV, fetch: decision([{ usaq: 0.1, cilpaq: 0.1 }]) });
  assert.ok(ok.ok && ok.max.usaq === 0.1);
  assert.ok((await QD.sekiller(["a"], { env: {}, fetch: decision([{ usaq: 0, cilpaq: 0 }]) })).yox, "açar yoxdur");
  assert.ok((await QD.sekiller(["a"], { env: ENV, fetch: async () => { throw new Error("şəbəkə"); } })).yox, "Decision cavab vermədi");
  assert.equal(QD.hedd("usaq", { QADAGA_USAQ: "0.9" }), QD.HEDD.usaq, "dəyişən həddi yalnız aşağı sala bilər (sərtləşdirir)");
  assert.equal(QD.hedd("usaq", { QADAGA_USAQ: "0.3" }), 0.3);
});

test("qadağa: in every path's frame check a flagged frame refuses the clip without asking Gemini (kadrHokmu)", async () => {
  let gemini = 0;
  const f = async url => { gemini++; return { ok: true, json: async () => ({}) }; };
  const r = await M.kadrSor("kadr göstərişi", [Buffer.from("k1"), Buffer.from("k2")], { env: ENV, fetch: f, log: () => {},
    deps: { qadaga: async () => ({ dayan: "kadrda azyaşlıya zorakılıq … (Decision)", sahe: "usaq" }) } });
  assert.equal(gemini, 0, "Gemini soruşulmur");
  assert.equal(r.j.usaq_zorakiliq, true);
  assert.equal(VQ.kadrHokmu(r.j), "kadrda azyaşlıya zorakılıq, istismar və ya alçaldıcı/təhlükəli vəziyyət görünür");
  const c = await M.kadrSor("kadr göstərişi", [Buffer.from("k1")], { env: ENV, fetch: f, log: () => {}, deps: { qadaga: async () => ({ dayan: "çılpaqlıq", sahe: "cilpaq" }) } });
  assert.match(VQ.kadrHokmu(c.j), /çılpaqlıq/);
  // Gemini-nin öz sahələri də genişdir: üzü görünməsə də uşağa zorakılıq; çılpaqlıq Instagram qaydası səviyyəsində, şübhədə true.
  assert.match(VQ.KADR_SETIRLER, /"usaq_zorakiliq": true — kadrda 18 yaşından kiçik uşağa zorakılıq[\s\S]*üzü bulanıq/);
  assert.match(VQ.KADR_SETIRLER, /alt paltarında[\s\S]*Uşaqla bağlı hər hansı çılpaqlıq — həmişə true/);
  assert.match(VQ.KADR_SETIRLER, /"cilpaq" və "usaq_zorakiliq": şübhədə true yaz/);
  assert.match(VQ.KADR_JSON, /"usaq_zorakiliq": false/);
});

test("qadağa: the montage refuses a child-violence story whatever path it came by; the final gate checks the finished frames", async () => {
  const V = require("../.github/scripts/video-xeber.cjs"), fixture = require("./fixtures/video-xeber.json");
  await assert.rejects(V.render({ ...fixture, title: "İzmirdə autizmli uşaqlara qarşı zorakılıq kameralara düşdü" }, "/yoxdur/v.mp4", { policy: () => "", cats: [], log: () => {} }), /sərt qapı: xəbər uşaqlara zorakılıq haqqındadır/);
  const fs = require("fs"), path = require("path"), src = f => fs.readFileSync(path.join(__dirname, "..", ".github/scripts", f), "utf8");
  assert.match(src("video-ortuk.cjs"), /require\("\.\/qadaga\.cjs"\)\.sekiller\(jpg/, "son qapı hazır kadrları Decision-dan keçirir");
  assert.match(src("sosial-video.cjs"), /VQ\.qadaganMetn\(x\.title, x\.text, x\.summary, x\.esli\?\.metn, x\.izah\)/, "seçim (ortukluSec): bütün yollar");
});

// Qan qadağası və azyaşlının ölümü (koordinator, 2026-12-01; iş 46177716154 — «Siyəzəndə kanala düşən 13 yaşlı məktəblinin meyiti tapıldı»
// FB, IG, YouTube və TikTok-a getdi; sahibin qan qadağasının sözləri yalnız X yolunda işləyirdi).
test("qadağa: the blood ban words and a minor's death stop a video on every path; an adult's accident and a rescued child pass", async () => {
  const fs = require("fs"), path = require("path"), src = f => fs.readFileSync(path.join(__dirname, "..", ".github/scripts", f), "utf8");
  assert.match(VQ.qadaganMetn("Siyəzəndə kanala düşən 13 yaşlı məktəblinin meyiti tapıldı"), /azyaşlının ölümü haqqındadır \(«məktəblinin» \+ «meyiti»\)/);
  assert.match(VQ.qadaganMetn("Lənkəranda avtomobil 10 yaşlı uşağı vuraraq öldürüb"), /azyaşlının ölümü/);
  assert.match(VQ.qadaganMetn("Başlıq", "Hadisə yerində qanlı izlər qalıb."), /qan qadağası: «qanlı»/);
  assert.match(VQ.qadaganMetn("Kişinin cəsədi çaydan çıxarılıb"), /qan qadağası: «cəsəd/);
  assert.match(VQ.qadaganMetn("İzmirdə autizmli uşaqlara qarşı zorakılıq kameralara düşdü"), /uşaqlara zorakılıq/, "əvvəlki qayda qalır");
  for (const t of ["Bakıda yol qəzasında sürücü həlak olub", "Ölkədə uşaqların sayı artıb", "Körpənin həyatı xilas edildi", "Uşaq bağçasında yanğın baş verib"]) assert.equal(VQ.qadaganMetn(t), "", t);
  const V = require("../.github/scripts/video-xeber.cjs"), fixture = require("./fixtures/video-xeber.json");
  await assert.rejects(V.render({ ...fixture, title: "Siyəzəndə kanala düşən 13 yaşlı məktəblinin meyiti tapıldı" }, "/yoxdur/v.mp4", { policy: () => "", cats: [], log: () => {} }), /sərt qapı: xəbər azyaşlının ölümü haqqındadır/);
  assert.match(src("video-sekil.cjs"), /QD\.bal\(jpg\[i\]/, "şəkilli video: hər şəkil");
});
