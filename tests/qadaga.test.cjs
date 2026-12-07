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
  return { json: async () => ({ answers: { usaq: { noul: s.usaq }, cilpaq: { noul: s.cilpaq }, ...(typeof s.usaq_var === "number" ? { usaq_var: { noul: s.usaq_var } } : {}) } }) };
};
const ENV = { GEMINI_API_KEY: "g" };

test("qadağa: a story about violence against children is never made into a video — before any frame is looked at", () => {
  assert.match(VQ.usaqZorakiliq("İzmirdə autizmli uşaqlara qarşı zorakılıq kameralara düşdü"), /uşaqlara zorakılıq haqqındadır \(«autizmli» \+ «zorakılıq»\)/);
  assert.ok(VQ.usaqZorakiliq("Başlıq", "Bağçada tərbiyəçi körpəni döyüb. Polis araşdırır."), "mətnin istənilən cümləsi");
  assert.ok(VQ.usaqZorakiliq("Məktəbdə şagirdlərə işgəncə verən müəllim saxlanılıb"));
  for (const t of ["Uşaq bağçasında yanğın baş verib", "Polis qadını döyən şəxsi saxlayıb", "Körpənin həyatı xilas edildi", "Məktəbdə şagirdlərə yeni kitablar paylanıb"]) assert.equal(VQ.usaqZorakiliq(t), "", t);
  assert.equal(VQ.usaqZorakiliq("Uşaqlar oyun oynayır. Kişini döyən şəxs saxlanılıb."), "", "fərqli cümlələrdə — bağlı deyil");
});

test("qadağa: every sampled frame goes to the Decision API; nudity stops on one frame; the minor rule needs a confirmed child and real harm (sahib, 2026-12-07)", async () => {
  const asked = [];
  // Palma ağacında yellənən böyük kişi (iş 47875054108): köhnə sualda kadr 2, bal 0,51 → rədd. İndi uşaq təsdiqlənmir → keçir.
  const palma = await QD.sekiller(["a", "b", "c"], { env: ENV, fetch: decision([{ usaq: 0.1, usaq_var: 0.02, cilpaq: 0.05 }, { usaq: 0.51, usaq_var: 0.05, cilpaq: 0.1 }, { usaq: 0.3, usaq_var: 0.03, cilpaq: 0.1 }], asked) });
  assert.equal(asked.length, 3, "hər kadr soruşulur");
  assert.ok(palma.ok, JSON.stringify(palma));
  // Tək kadr, orta bal (bpthaber, kadr 10, 0,52) — keçir.
  assert.ok((await QD.sekiller(["a", "b"], { env: ENV, fetch: decision([{ usaq: 0.52, usaq_var: 0.9, cilpaq: 0.1 }, { usaq: 0.2, usaq_var: 0.9, cilpaq: 0.1 }]) })).ok);
  // Uşaq təsdiqli, zərər yüksək, iki kadrda — rədd.
  const r = await QD.sekiller(["a", "b", "c"], { env: ENV, fetch: decision([{ usaq: 0.1, usaq_var: 0.9, cilpaq: 0.05 }, { usaq: 0.8, usaq_var: 0.92, cilpaq: 0.15 }, { usaq: 0.78, usaq_var: 0.88, cilpaq: 0.1 }]) });
  assert.equal(r.sahe, "usaq");
  assert.equal(r.kadr, 2);
  assert.match(r.dayan, /azyaşlıya zorakılıq.*2 kadrda.*kadr 2: uşaq 0\.92, zərər 0\.80/);
  // Tək kadr yalnız çox yüksək balla (zərər ≥ 0,9, uşaq ≥ 0,85).
  assert.equal((await QD.sekiller(["a"], { env: ENV, fetch: decision([{ usaq: 0.95, usaq_var: 0.9, cilpaq: 0.05 }]) })).sahe, "usaq");
  assert.ok((await QD.sekiller(["a"], { env: ENV, fetch: decision([{ usaq: 0.85, usaq_var: 0.9, cilpaq: 0.05 }]) })).ok);
  // usaq_var cavabı yoxdursa: tək kadr rədd etmir, iki kadr ≥ 0,9 edir.
  assert.ok((await QD.sekiller(["a"], { env: ENV, fetch: decision([{ usaq: 0.95, cilpaq: 0.05 }]) })).ok);
  assert.equal((await QD.sekiller(["a", "b"], { env: ENV, fetch: decision([{ usaq: 0.95, cilpaq: 0.05 }, { usaq: 0.92, cilpaq: 0.05 }]) })).sahe, "usaq");
  const c = await QD.sekiller(["a"], { env: ENV, fetch: decision([{ usaq: 0.05, cilpaq: 0.9 }]) });
  assert.equal(c.sahe, "cilpaq");
  const ok = await QD.sekiller(["a", "b"], { env: ENV, fetch: decision([{ usaq: 0.1, cilpaq: 0.1 }]) });
  assert.ok(ok.ok && ok.max.usaq === 0.1);
  assert.ok((await QD.sekiller(["a"], { env: {}, fetch: decision([{ usaq: 0, cilpaq: 0 }]) })).yox, "açar yoxdur");
  assert.ok((await QD.sekiller(["a"], { env: ENV, fetch: async () => { throw new Error("şəbəkə"); } })).yox, "Decision cavab vermədi");
  assert.equal(QD.hedd("usaq", { QADAGA_USAQ: "0.9" }), QD.HEDD.usaq, "dəyişən həddi yalnız aşağı sala bilər (sərtləşdirir)");
  assert.equal(QD.hedd("usaq", { QADAGA_USAQ: "0.3" }), 0.3);
  // Tək şəkil (video-sekil.cjs): yalnız çox yüksək balla.
  assert.equal(QD.sekilUsaq({ usaq: 0.6, usaq_var: 0.95, cilpaq: 0 }), false);
  assert.equal(QD.sekilUsaq({ usaq: 0.93, usaq_var: 0.9, cilpaq: 0 }), true);
});

test("qadağa: in every path's frame check a flagged frame refuses the clip without asking Gemini (kadrHokmu)", async () => {
  let gemini = 0;
  const f = async url => { gemini++; return { ok: true, json: async () => ({}) }; };
  const r = await M.kadrSor("kadr göstərişi", [Buffer.from("k1"), Buffer.from("k2")], { env: ENV, fetch: f, log: () => {},
    deps: { qadaga: async () => ({ dayan: "kadrda azyaşlıya zorakılıq … (Decision)", sahe: "usaq" }) } });
  assert.equal(gemini, 0, "Gemini soruşulmur");
  assert.equal(r.j.usaq_zorakiliq, true);
  assert.equal(VQ.kadrHokmu(r.j), "kadrda azyaşlıya zorakılıq, istismar və ya alçaldıcı vəziyyət görünür");
  // Gemini-nin öz hökmü: uşaq təsdiqlənməyibsə (usaq_var false) usaq_zorakiliq rədd etmir (sahib, 2026-12-07).
  assert.equal(VQ.kadrHokmu({ usaq_zorakiliq: true, usaq_var: false }), "");
  assert.equal(VQ.kadrHokmu({ usaq_zorakiliq: true }), "");
  const c = await M.kadrSor("kadr göstərişi", [Buffer.from("k1")], { env: ENV, fetch: f, log: () => {}, deps: { qadaga: async () => ({ dayan: "çılpaqlıq", sahe: "cilpaq" }) } });
  assert.match(VQ.kadrHokmu(c.j), /çılpaqlıq/);
  // Gemini-nin sahələri: usaq_zorakiliq yalnız aydın görünən uşaqla; çılpaqlıq Instagram qaydası səviyyəsində, şübhədə true.
  assert.match(VQ.KADR_SETIRLER, /"usaq_zorakiliq": true — YALNIZ kadrda uşaq aydın görünürsə[\s\S]*Böyük adamın təhlükəli hərəkəti/);
  assert.match(VQ.KADR_SETIRLER, /alt paltarında[\s\S]*Uşaqla bağlı hər hansı çılpaqlıq — həmişə true/);
  assert.match(VQ.KADR_SETIRLER, /"cilpaq": şübhədə true yaz/);
  assert.match(VQ.KADR_JSON, /"usaq_var": false/);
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

// Qan sualı (koordinator, 2026-12-03, qərar «a»): son qapıda üçüncü sual, YALNIZ JURNAL — hədd təsdiqlənənə qədər video bloklanmır.
// Ölçü (iş 47048328641, 45 real video): qanı olmayan videoların ən yüksək balı 0,43 — jurnal həddi 0,5 ondan yuxarıdır.
const decisionQan = (ballar, bodies = []) => async (url, o) => {
  const b = JSON.parse(o.body), s = ballar[bodies.length % ballar.length];
  bodies.push(b);
  const answers = { usaq: { noul: s.usaq }, cilpaq: { noul: s.cilpaq }, ...(typeof s.usaq_var === "number" ? { usaq_var: { noul: s.usaq_var } } : {}) };
  if (b.questions.qan && typeof s.qan === "number") answers.qan = { noul: s.qan };
  return { json: async () => ({ answers }) };
};
test("qan sualı: asked only at the final gate (qan: true); a high score is logged as a warning and never stops the video; a missing answer does not break the gate", async () => {
  const bodies = [];
  const r = await QD.sekiller(["a", "b", "c"], { env: ENV, qan: true, fetch: decisionQan([{ usaq: 0.1, cilpaq: 0.1, qan: 0.2 }, { usaq: 0.1, cilpaq: 0.1, qan: 0.91 }, { usaq: 0.1, cilpaq: 0.1, qan: 0.3 }], bodies) });
  assert.ok(r.ok && !r.dayan, "qan balı videonu saxlamır");
  assert.deepEqual(Object.keys(bodies[0].questions), ["usaq", "usaq_var", "cilpaq", "qan"]);
  assert.match(bodies[0].questions.qan.instructions, /WITHOUT blood, bodies or wounded people are NOT this/, "müharibə səhnəsi özlüyündə qan deyil");
  assert.deepEqual(r.qan, { max: 0.91, kadr: 2, hedd: QD.QAN_HEDD, asir: true, cavab: 3 });
  assert.equal(r.max.qan, 0.91);
  assert.match(QD.qanSetri(r.qan), /^::warning::video: qan sualı \(yalnız jurnal, video bloklanmır\) — ən yüksək bal 0\.91, kadr 2 ≥ 0\.5 — .*hədd koordinatorun təsdiqini gözləyir$/);
  // Ölçünün ən yüksək qansız balı (0,43 — meydanda halı pisləşən futbolçu) xəbərdarlıq deyil.
  const fut = await QD.sekiller(["a"], { env: ENV, qan: true, fetch: decisionQan([{ usaq: 0.26, cilpaq: 0.16, qan: 0.43 }]) });
  assert.equal(fut.qan.asir, false);
  assert.match(QD.qanSetri(fut.qan), /^video: qan sualı \(yalnız jurnal, video bloklanmır\) — ən yüksək bal 0\.43, kadr 1 \(jurnal həddi 0\.5\)$/);
  // Azyaşlı/çılpaqlıq qapısı əvvəlki kimidir; qan sahəsi rədd cavabında da var.
  const d = await QD.sekiller(["a"], { env: ENV, qan: true, fetch: decisionQan([{ usaq: 0.95, usaq_var: 0.9, cilpaq: 0.1, qan: 0.6 }]) });
  assert.equal(d.sahe, "usaq");
  assert.equal(d.qan.max, 0.6);
  // Qan cavabı gəlmədi: qapı işləyir, sətir bunu deyir.
  const yox = await QD.sekiller(["a"], { env: ENV, qan: true, fetch: decisionQan([{ usaq: 0.1, cilpaq: 0.1 }]) });
  assert.ok(yox.ok);
  assert.equal(QD.qanSetri(yox.qan), "video: qan sualı (yalnız jurnal) — cavab gəlmədi");
  // Başqa yollar (son dəqiqə, mənbə kadrları, şəkillər) qan soruşmur; QADAGA_QAN=0 son qapıda da söndürür.
  const b2 = [], adi = await QD.sekiller(["a"], { env: ENV, fetch: decisionQan([{ usaq: 0.1, cilpaq: 0.1, qan: 0.9 }], b2) });
  assert.deepEqual(Object.keys(b2[0].questions), ["usaq", "usaq_var", "cilpaq"]);
  assert.equal(adi.qan, undefined);
  const b3 = [], son = await QD.sekiller(["a"], { env: { ...ENV, QADAGA_QAN: "0" }, qan: true, fetch: decisionQan([{ usaq: 0.1, cilpaq: 0.1, qan: 0.9 }], b3) });
  assert.deepEqual(Object.keys(b3[0].questions), ["usaq", "usaq_var", "cilpaq"]);
  assert.equal(son.qan, undefined);
});

test("qan sualı: the final gate in video-ortuk.cjs asks it and only logs it — the stop decision stays with usaq/cilpaq", () => {
  const s = require("fs").readFileSync(require("path").join(__dirname, "../.github/scripts/video-ortuk.cjs"), "utf8");
  assert.match(s, /\.sekiller\(jpg, \{ env: icaze \? \{ \.\.\.process\.env, QADAGA_SAHIB_ICAZE: "1" \} : process\.env, qan: true \}\);\n    if \(q\.qan\) console\.log\(QD\.qanSetri\(q\.qan\)\);\n    if \(q\.dayan \|\| q\.yox\) \{/);
  for (const f of ["son-deqiqe.cjs", "video-menbe.cjs", "video-sekil.cjs"]) assert.ok(!/qan: true/.test(require("fs").readFileSync(require("path").join(__dirname, "../.github/scripts", f), "utf8")), `${f}: qan sualı yalnız son qapıdadır`);
});
