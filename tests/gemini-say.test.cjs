// Gemini kvota dəftəri (.github/scripts/gemini-say.cjs; koordinator, 2026-11-29). 29 noyabrda pulsuz günlük limit 18:17 UTC-də bitdi və
// ~350 sorğunun kimin etdiyi jurnalda yox idi. Şəbəkə yoxdur: Gemini saxtadır.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs"), os = require("os"), path = require("path");
const GS = require("../.github/scripts/gemini-say.cjs");
const VS = require("../.github/scripts/video-ssenari.cjs");
const M = require("../.github/scripts/video-menbe.cjs");
const H = require("../.github/scripts/video-hesab.cjs");

const root = path.join(__dirname, "..");
const read = f => fs.readFileSync(path.join(root, f), "utf8");
const tmp = () => path.join(fs.mkdtempSync(path.join(os.tmpdir(), "gs-")), "gemini.json");
// Saxta Gemini: cavab(model) → { status, body }. Soruşulan modellər `asked`-dədir.
const net = (cavab, asked = []) => async url => {
  if (/models\?pageSize/.test(url)) return { ok: true, json: async () => ({ models: ["gemini-3.8-flash", "gemini-3.5-flash-lite", "gemini-3.1-flash-lite"].map(n => ({ name: `models/${n}`, supportedGenerationMethods: ["generateContent"] })) }) };
  const model = String(url).match(/models\/([^:]+):/)[1];
  asked.push(model);
  const r = cavab(model);
  return { ok: r.status === 200, status: r.status, json: async () => r.body };
};
const tamam = { status: 200, body: { candidates: [{ content: { parts: [{ text: "{\"ok\":true}" }] } }] } };
const gunluk = n => ({ status: 429, body: { error: { details: [{ violations: [{ quotaId: "GenerateRequestsPerDayPerProjectPerModel-FreeTier", quotaValue: String(n) }] }] } } });
const ENV = f => ({ GEMINI_API_KEY: "g", VIDEO_GEMINI_WAIT_MS: "0", GEMINI_SAY_FAYL: f });

test("gemini-say: the quota day is the Pacific date (the free daily limit resets at Pacific midnight — 08:00 UTC in winter)", () => {
  assert.equal(GS.gunOf(Date.parse("2026-11-30T07:59:00Z")), "2026-11-29");
  assert.equal(GS.gunOf(Date.parse("2026-11-30T08:00:00Z")), "2026-11-30");
  assert.equal(GS.gunOf(Date.parse("2026-07-01T06:59:00Z")), "2026-06-30", "yayda 07:00 UTC");
  assert.equal(GS.gunOf(Date.parse("2026-07-01T07:00:00Z")), "2026-07-01");
});

test("gemini-say: every successful request is counted by purpose (caller) and model; nothing is written without GEMINI_SAY_FAYL", async () => {
  GS._sifirla();
  const f = tmp(), env = ENV(f);
  // Çağıran — bu test faylı: xəritədə yoxdur, «fayl:funksiya» kimi yazılır (gizli qalmır).
  await VS.gemini("salam", "g", net(() => tamam), () => {}, env);
  // Kadr yoxlaması (video-menbe.cjs kadrSor boru xəttidir — məqsəd onu çağırandır): hesab mətnləri öz adı ilə.
  await M.kadrYoxla({ text: "t", title: "b", menbeVideo: { file: "x.mp4" } }, { dir: os.tmpdir(), env, fetch: net(() => tamam), log: () => {}, deps: { kadrlar: () => [Buffer.from("jpg")] } });
  const c = H.namized({ id: "1", media_product_type: "REELS", media_url: "https://cdn.ig.example/1.mp4", permalink: "https://www.instagram.com/reel/1/", timestamp: new Date().toISOString(), caption: "Смартфон" }, { hesab: "a" });
  await H.metnYaz(c, { env, fetch: net(() => tamam), policy: () => false, log: () => {} });
  const d = JSON.parse(fs.readFileSync(f, "utf8"));
  assert.equal(d.n["gemini-3.8-flash"], 3);
  assert.equal(d.m["kadr yoxlaması: mənbə/hesab"], 1, JSON.stringify(d.m));
  assert.equal(d.m["mətn: hesab"], 1, JSON.stringify(d.m));
  assert.ok(Object.keys(d.m).some(k => /^gemini-say\.test\.cjs:/.test(k)), JSON.stringify(d.m));
  assert.equal(GS.cemi(d), 3);
  assert.match(GS.xulase(env), /gemini: bu addımda 3 sorğu \(.*mətn: hesab 1.*\); kvota günü \d{4}-\d{2}-\d{2} \(Sakit okean vaxtı\): cəmi 3/);
  // Dəftərsiz (testlər, yerli iş): heç nə yazılmır, davranış əvvəlki kimidir.
  const f2 = tmp();
  await VS.gemini("salam", "g", net(() => tamam), () => {}, { GEMINI_API_KEY: "g", VIDEO_GEMINI_WAIT_MS: "0" });
  assert.equal(fs.existsSync(f2), false);
  assert.equal(JSON.parse(fs.readFileSync(f, "utf8")).n["gemini-3.8-flash"], 3, "dəftərsiz çağırış dəftərə düşmür");
});

// Yad örtüyün montajdan əvvəlki yoxlaması (onYoxla) son qapının funksiyasını (yoxla) çağırır: məqsəd bütün zəncirə görə tapılır, yoxsa
// ikisi də «son qapı» sayılardı və ən böyük gizli istehlakçının (videoya ~3 sorğu) bölgüsü görünməzdi.
test("gemini-say: the purpose comes from the whole call chain — the pre-montage overlay check is not counted as the final gate; a language fix is not counted as text writing", async () => {
  GS._sifirla();
  const f = tmp(), env = ENV(f), VO = require("../.github/scripts/video-ortuk.cjs");
  const bos = { status: 200, body: { candidates: [{ content: { parts: [{ text: JSON.stringify({ kadrlar: [] }) }] } }] } };
  const deps = { kadrlar: () => [Buffer.from("jpg")] };
  await VO.onYoxla("x.mp4", { w: 720, h: 1280 }, 30, { env, fetch: net(() => bos), deps });
  await VO.yoxla("x.mp4", { env, fetch: net(() => bos), deps, vaxtlar: [1], bizim: [] });
  const d = JSON.parse(fs.readFileSync(f, "utf8"));
  assert.ok(d.m["yad örtük: montajdan əvvəl"] >= 1, JSON.stringify(d.m));
  assert.ok(d.m["yad örtük: son qapı"] >= 1, JSON.stringify(d.m));
  // Təmiz funksiya: sıra üstündür, yaxın halqa yox.
  assert.equal(GS.meqsedOf(["video-ortuk.cjs:yoxla", "video-ortuk.cjs:onYoxla", "sosial-video.cjs:ortukluSec"]), "yad örtük: montajdan əvvəl");
  assert.equal(GS.meqsedOf(["video-ortuk.cjs:yoxla", "video-ortuk.cjs:main"]), "yad örtük: son qapı");
  assert.equal(GS.meqsedOf(["video-ortuk.cjs:gemini", "video-ortuk.cjs:tap", "sosial-video.cjs:ortukluSec"]), "yad örtük: tapma");
  // Keçici yazının aralığı (2026-12-02: 28 sorğu adsız sayılırdı) — duzelt-in OCR sorğusu, montajdan əvvəlki yoxlamadan ayrı.
  assert.equal(GS.meqsedOf(["video-ortuk.cjs:yaziAraligi", "video-ortuk.cjs:duzelt", "sosial-video.cjs:ortukluSec"]), "yad örtük: keçici yazının aralığı");
  assert.equal(GS.meqsedOf(["video-ortuk.cjs:yaziAraligi", "video-ortuk.cjs:duzelt", "video-ortuk.cjs:onYoxla"]), "yad örtük: keçici yazının aralığı");
  assert.equal(GS.meqsedOf(["video-ssenari.cjs:dilDuzelt", "video-ssenari.cjs:dilDovresi", "video-hesab.cjs:metnYaz"]), "dil düzəlişi");
  assert.equal(GS.meqsedOf(["video-hesab.cjs:metnYaz", "video-hesab.cjs:hazirla", "sosial-video.cjs:hesabSec"]), "mətn: hesab");
  assert.equal(GS.meqsedOf(["video-menbe.cjs:kadrYoxla", "video-hesab.cjs:hazirla"]), "kadr yoxlaması: mənbə/hesab");
  assert.equal(GS.meqsedOf("video-hesab.cjs:metnYaz"), "mətn: hesab", "tək ad da qəbul olunur");
  assert.equal(GS.meqsedOf(["yeni-modul.cjs:nese"]), "yeni-modul.cjs:nese", "xəritədə olmayan çağırış gizli qalmır");
});

test("gemini-say: a model whose daily limit is spent is not asked again for an hour (no 4–5 empty requests per call), then probed once more; the limit is remembered", async (t) => {
  // Sabit saat (koordinator, 2026-12-01: test real saatla 07:30–08:00 UTC arasında — kvota gününün sonunda — hər gün düşürdü):
  // 30.11 12:00 UTC = Sakit okean vaxtı ilə 04:00, kvota günü 30.11; +30 və +61 dəqiqə eyni gündədir.
  const T = Date.parse("2026-11-30T12:00:00Z");
  GS._saat(() => T);
  t.after(() => GS._saat(null));
  GS._sifirla();
  const f = tmp(), env = ENV(f), asked = [], logs = [];
  const cavab = m => (m === "gemini-3.1-flash-lite" ? tamam : gunluk(m === "gemini-3.8-flash" ? 20 : 500));
  assert.equal(await VS.gemini("a", "g", net(cavab, asked), s => logs.push(s), env), "{\"ok\":true}");
  assert.deepEqual(asked, ["gemini-3.8-flash", "gemini-3.5-flash-lite", "gemini-3.1-flash-lite"]);
  asked.length = 0;
  await VS.gemini("b", "g", net(cavab, asked), () => {}, env);
  assert.deepEqual(asked, ["gemini-3.1-flash-lite"], "bitən iki model soruşulmur");
  const d = JSON.parse(fs.readFileSync(f, "utf8"));
  assert.deepEqual([d.limit["gemini-3.8-flash"], d.limit["gemini-3.5-flash-lite"], d.n["gemini-3.1-flash-lite"]], [20, 500, 2]);
  assert.match(GS.xulase(env), /günlük limiti bitən: gemini-3\.8-flash, gemini-3\.5-flash-lite/);
  // Bir saatdan sonra bir də sınanır (sıfırlanma vaxtı fərz olunandan fərqlidirsə model itməsin); yarım saat sonra hələ soruşulmur.
  assert.equal(GS.bitib("gemini-3.5-flash-lite", { env, now: T + 30 * 60e3 }), true);
  assert.equal(GS.bitib("gemini-3.5-flash-lite", { env, now: T + 61 * 60e3 }), false);
  // Hamısı bitib: çağırış cavabsız qalır və sayılır.
  GS._sifirla();
  const f3 = tmp(), e3 = ENV(f3);
  assert.equal(await VS.gemini("c", "g", net(m => gunluk(/lite/.test(m) ? 500 : 20)), () => {}, e3), null);
  assert.equal(JSON.parse(fs.readFileSync(f3, "utf8")).alinmadi, 1);
});

test("gemini-say: a new quota day moves yesterday's total into history (7 days); non-essential work stops at 80% of the lite capacity", async () => {
  GS._sifirla();
  const f = tmp(), env = ENV(f), dunen = Date.parse("2026-11-29T20:00:00Z"), bugun = Date.parse("2026-11-30T09:00:00Z");
  for (let i = 0; i < 3; i++) GS.qeyd("gemini-3.5-flash-lite", { env, now: dunen, kim: "video-hesab.cjs:metnYaz" });
  GS.bitdi("gemini-3.5-flash-lite", 500, { env, now: dunen });
  GS._sifirla();
  const d = GS.oxu(env, bugun);
  assert.deepEqual([d.gun, GS.cemi(d), d.kecmis["2026-11-29"].cem, d.kecmis["2026-11-29"].m["mətn: hesab"], d.limit["gemini-3.5-flash-lite"]], ["2026-11-30", 0, 3, 3, 500]);
  assert.equal(GS.bitib("gemini-3.5-flash-lite", { env, now: bugun }), false, "yeni kvota günündə model yenə soruşulur");
  // Tutum: «lite» modellərin limitləri (iki model × 500); 80%-dən sonra qeyri-vacib iş Gemini-ni çağırmır.
  const lite = ["gemini-3.8-flash", "gemini-3.5-flash-lite", "gemini-3.1-flash-lite"];
  assert.equal(GS.tutum(lite, d), 1000);
  assert.equal(GS.doludur(lite, { env, now: bugun }), "");
  d.n["gemini-3.5-flash-lite"] = 800;
  assert.match(GS.doludur(lite, { env, now: bugun }), /kvota günündə 800 sorğu \(tutum ~1000, qeyri-vacib iş üçün hədd 80%\)/);
  // Əsas lite model ayrıca (2026-12-02): cəm 80%-dən aşağı olsa da əsas model öz limitinin 80%-indədirsə və ya bitibsə dayanır —
  // ehtiyat model (3.1-flash-lite) canlı xəttə qalır.
  d.n["gemini-3.5-flash-lite"] = 399;
  assert.equal(GS.doludur(lite, { env, now: bugun }), "");
  d.n["gemini-3.5-flash-lite"] = 400;
  assert.equal(GS.doludur(lite, { env, now: bugun }), "gemini-3.5-flash-lite: 400 sorğu (limit 500, qeyri-vacib iş üçün hədd 80%)");
  d.n["gemini-3.5-flash-lite"] = 120;
  GS.bitdi("gemini-3.5-flash-lite", 500, { env, now: bugun });
  assert.equal(GS.doludur(lite, { env, now: bugun }), "gemini-3.5-flash-lite: günlük limit bitib — qeyri-vacib iş ehtiyat modeli işlətmir");
  delete d.bitib["gemini-3.5-flash-lite"];
  d.n["gemini-3.5-flash-lite"] = 800;
  // Önizləmə (əl ilə, paylas=false) qeyri-vacibdir — canlı iş deyil.
  const yml = require("fs").readFileSync(require("path").join(__dirname, "..", ".github", "workflows", "sosial-video.yml"), "utf8");
  assert.match(yml, /GEMINI_QEYRI_VACIB: \$\{\{ \(github\.event_name == 'workflow_dispatch' && !inputs\.paylas\) && '1' \|\| '' \}\}/);
  // Gündəlik hesabat: bu gün və keçmiş günlər.
  const h = GS.hesabat(env, bugun).join("\n");
  assert.match(h, /\| 2026-11-30 \(bu gün\) \| 800 \|/);
  assert.match(h, /\| 2026-11-29 \| 3 \| mətn: hesab 3 \| gemini-3\.5-flash-lite \|/);
  // Çağırışın özü (indiki vaxtla): pay dolubsa qeyri-vacib iş sorğu göndərmir, canlı video xətti davam edir.
  GS._sifirla();
  const f4 = tmp(), e4 = ENV(f4), asked = [], logs = [];
  GS.oxu(e4).n["gemini-3.5-flash-lite"] = 800;
  assert.equal(await VS.gemini("x", "g", net(() => tamam, asked), s => logs.push(s), { ...e4, GEMINI_QEYRI_VACIB: "1" }), null);
  assert.deepEqual(asked, [], "qeyri-vacib iş sorğu göndərmir");
  assert.ok(logs.some(s => /Gemini çağırılmır \(qeyri-vacib iş\)/.test(s)), logs.join(" | "));
  assert.equal(await VS.gemini("x", "g", net(() => tamam, asked), () => {}, e4), "{\"ok\":true}", "canlı video xətti davam edir");
  assert.deepEqual(asked, ["gemini-3.8-flash"]);
});

test("gemini-say: wiring — the live job keeps the ledger in the cached state folder; pull requests never get the live Gemini key; the daily report prints the ledger", () => {
  const wf = read(".github/workflows/sosial-video.yml");
  assert.match(wf, /GEMINI_SAY_FAYL: \.sosial-video\/gemini\.json/);
  assert.ok(wf.includes(".github/scripts/gemini-say.cjs"), "checkout");
  // PR yoxlamaları canlı açarın kvotasından yemir: hər GEMINI_API_KEY sətri pull_request-də boşdur.
  const acar = wf.split("\n").filter(l => /^\s+GEMINI_API_KEY:/.test(l));
  assert.ok(acar.length >= 2);
  for (const l of acar) assert.match(l, /github\.event_name != 'pull_request' && secrets\.GEMINI_API_KEY \|\| ''/, l.trim());
  assert.match(read(".github/scripts/qaynar-hesabat.cjs"), /require\("\.\/gemini-say\.cjs"\)\.hesabat\(/);
  assert.ok(read(".github/workflows/qaynar-hesabat.yml").includes("GEMINI_SAY_FAYL: .sosial-video/gemini.json"));
});

// Gün keçidi (koordinator, 2026-12-01): Google pulsuz payı Sakit okean gecəyarısında (qışda 08:00 UTC) sıfırlayır. 07:50 UTC-də limiti
// bitən model 08:10 UTC-də (yeni kvota günü) dərhal yenə soruşulur; dünənin sayı tarixçəyə keçir, bu günün sayı sıfırdan başlayır.
test("gemini-say: at the Pacific midnight (08:00 UTC) a spent model is asked again at once and the day's count starts from zero", (t) => {
  const f = tmp(), env = ENV(f), axsam = Date.parse("2026-11-30T07:50:00Z"), seher = Date.parse("2026-11-30T08:10:00Z");
  t.after(() => GS._saat(null));
  GS._sifirla();
  assert.notEqual(GS.gunOf(axsam), GS.gunOf(seher), "07:50 və 08:10 UTC fərqli kvota günləridir");
  GS._saat(() => axsam);
  for (let i = 0; i < 4; i++) GS.qeyd("gemini-3.5-flash-lite", { env, kim: "video-kanal.cjs:metnYaz" });
  GS.bitdi("gemini-3.5-flash-lite", 500, { env });
  assert.equal(GS.bitib("gemini-3.5-flash-lite", { env }), true);
  assert.equal(GS.bitib("gemini-3.5-flash-lite", { env, now: axsam + 9 * 60e3 }), true, "gecəyarısından əvvəl hələ bitib");
  GS._sifirla();
  GS._saat(() => seher);
  assert.equal(GS.bitib("gemini-3.5-flash-lite", { env }), false, "yeni günün ilk sorğusu əsas modelə gedir");
  const d = GS.oxu(env);
  assert.equal(GS.cemi(d), 0, "bu günün sayı sıfırdan");
  assert.equal(d.gun, GS.gunOf(seher));
  assert.equal(d.kecmis[GS.gunOf(axsam)].cem, 4, "dünənin sayı tarixçədə");
  assert.deepEqual(d.kecmis[GS.gunOf(axsam)].bitib, ["gemini-3.5-flash-lite"]);
  assert.equal(d.limit["gemini-3.5-flash-lite"], 500, "limitin özü yadda qalır");
});
