// Başlıq, kadr və diktor uyğunluğu — sahibin şikayəti (2026-12-07): «metro videosunda eskalatorun dayanması görünmür, amma deyir eskalator
// dayanıb». İş 47833963728: kanal videosu, Metbuat Telegram (t.me/metbuat/35783), IG reel DgpqYpIK4lA, FB reel 29817424631187364. Başlıq
// «Bakı metrosunda eskalatorun qəfil dayanması sıxlığa səbəb olub», qısa başlıq «Metroda eskalator dayandı»; 26 s, 4 kadr; kadrda yalnız
// metro və sərnişinlər; diktor (1 seqment) metronun şübhəli əşya elanının tərcüməsini oxuyurdu. Kanal yolunun kadr sorğusunda başlıq və
// diktor mətni ümumiyyətlə yox idi. İndi eyni sorğuda (yeni Gemini sorğusu yoxdur) başlığın iddiası və diktorun mövzusu soruşulur.
// Şəbəkə, Gemini və ffmpeg burada işləmir; saat dondurulub.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs"), os = require("os"), path = require("path");

const K = require("../.github/scripts/video-kanal.cjs");
const VQ = require("../.github/scripts/video-qayda.cjs");

const NOW = Date.parse("2026-12-07T14:36:19Z");
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), "basliq-kadr-"));
const ENV = { GEMINI_API_KEY: "g", VIDEO_GEMINI_WAIT_MS: "0", VIDEO_ORTUK: "0" };
const DIKTOR = "Əziz Bakı sakinləri və şəhərimizin qonaqları, əgər Bakı metrosunda, platformalarda və ya qatarlarda şübhəli hərəkət edən kiməsə rast gəlsəniz, yaxud çanta və bağlama kimi sahibsiz əşyalar görsəniz, xahiş edirik diqqətli olun.";
const METRO = {
  id: "metbuat-35783", tur: "kanal", kind: "kanal", platforma: "telegram", source: "Metbuat", sourceUrl: "https://t.me/metbuat/35783",
  publishedAt: new Date(NOW - 20 * 60e3).toISOString(),
  title: "Bakı metrosunda eskalatorun qəfil dayanması sıxlığa səbəb olub", qisa: "Metroda eskalator dayandı",
  text: "Bakı Metropoliteninin Nizami stansiyasında sərnişin eskalatoru qəfil dayanıb. Eskalatorun hərəkətdə olan zaman qəfil dayanması sıxlığın yaranmasına səbəb olub. Sərnişinlər yola piyada davam etməli olublar.",
  esli: { metn: "Bakı metrosunda eskalatorun qəfil dayanması sıxlığa səbəb olub. Nizami stansiyasında sərnişinlər yola piyada davam edib.", hesab: "metbuat" },
  tercume: { dil: "en", seqmentler: [{ b: 0, s: 0, e: 22.7, m: "Dear Baku citizens and guests of our city, if you see anyone acting suspiciously in the Baku metro", az: DIKTOR }] },
  menbeVideo: { file: "klip-menbe.mp4" },
};
const KADRLAR = () => [1, 2, 3, 4].map(i => Buffer.from(`metro-kadr-${i}`));   // 4 kadr: metro, eskalator hərəkətdə, sərnişinlər
const BOS = { yazi: false, qan: false, cilpaq: false, usaq: false, usaq_zorakiliq: false, yayim: false, sebeb: "" };
function gemini(j, sorgular) {
  return async (url, o) => {
    if (/models\?pageSize/.test(url)) return { ok: true, json: async () => ({ models: [] }) };
    if (/:generateContent/.test(url)) sorgular.push(JSON.parse(o?.body || "{}"));   // sərt qapının Decision sorğuları (qadaga.cjs) sayılmır
    return { ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text: JSON.stringify(j) }] } }] }) };
  };
}
const yoxla = async (j, o = {}) => {
  const sorgular = [], x = JSON.parse(JSON.stringify(o.x || METRO));
  const r = await K.kadrYoxla(x, { dir: tmp(), env: ENV, fetch: gemini(j, sorgular), log: () => {}, deps: { kadrlar: KADRLAR, izTap: () => null }, policy: o.policy || (() => false) });
  const metn = sorgular.flatMap(b => (b.contents || []).flatMap(c => (c.parts || []).map(p => p.text || ""))).join("\n");
  return { r, sorgular, metn };
};

test("metro/eskalator (2026-12-07): the frame-check prompt carries the title, short title and the narrator text, and asks the claim and narrator questions in the same request", async () => {
  const { r, sorgular, metn } = await yoxla({ ...BOS, iddia_gorunur: true, diktor_zidd: false });
  assert.deepEqual(r, { ok: true });
  assert.equal(sorgular.length, 1, "kadr yoxlaması bir sorğudur — uyğunluq sualı üçün ayrıca Gemini sorğusu yoxdur");
  for (const w of ["Başlıq: Bakı metrosunda eskalatorun qəfil dayanması sıxlığa səbəb olub", "Qısa başlıq: Metroda eskalator dayandı",
    `Diktor mətni: ${DIKTOR}`, '"iddia_gorunur"', '"basliq_kadr"', '"qisa_kadr"', '"diktor_zidd"', "Yalnız məkanın, adamların və ya izdihamın görünməsi kifayət deyil"])
    assert.ok(metn.includes(w), w);
  assert.ok(K.KADR_PROMPT.includes(VQ.UYGUN_JSON), "JSON nümunəsində yeni sahələr var");
  assert.ok(K.kadrPromptOf({ ...METRO, tercume: null }, 4).includes("Diktor mətni: yoxdur"));
});

test("metro/eskalator (2026-12-07): narrator about a different subject (suspicious-item announcement) stops the video", async () => {
  const { r } = await yoxla({ ...BOS, iddia_gorunur: false, basliq_kadr: "Bakı metrosunda sərnişinlər eskalatorla hərəkət edir", diktor_zidd: true,
    sebeb: "Danışıq şübhəli əşya barədə metro elanıdır, eskalatorun dayanması deyil" });
  assert.match(r.dayan, /diktorun danışığı başlıqdan başqa mövzudadır.*şübhəli əşya/);
  assert.equal(r.ok, undefined);
});

test("metro/eskalator (2026-12-07): the stop is not visible — the title is rewritten to what the frames show, the old short title is dropped", async () => {
  const j = { ...BOS, iddia_gorunur: false, diktor_zidd: false, basliq_kadr: "Bakı metrosunda sərnişinlər eskalatorla hərəkət edir.", qisa_kadr: "Metroda sərnişin sıxlığı",
    sebeb: "Kadrlarda eskalator hərəkətdədir, dayanma görünmür" };
  const { r } = await yoxla(j);
  assert.deepEqual(r, { ok: true, basliq: "Bakı metrosunda sərnişinlər eskalatorla hərəkət edir", qisa: "Metroda sərnişin sıxlığı", sebeb: "Kadrlarda eskalator hərəkətdədir, dayanma görünmür" });
  // Seçim (hazirla) yeni başlığı x-ə yazır: eskalatorun dayanması ekranda qalmır.
  assert.doesNotMatch(`${r.basliq} ${r.qisa}`, /dayan/);
  // Qısa başlıq yararsızdırsa atılır (köhnəsi də) — basliqDuzelt sonra sığdırır.
  const { r: r2 } = await yoxla({ ...j, qisa_kadr: "Metroda 5 min sərnişin" });
  assert.equal(r2.qisa, "", "mənbədə olmayan rəqəm");
});

test("metro/eskalator (2026-12-07): the stop is not visible and no honest title can be written — the video does not go", async () => {
  const yox = await yoxla({ ...BOS, iddia_gorunur: false, diktor_zidd: false, basliq_kadr: "", sebeb: "Kadrlarda eskalatorun dayanması görünmür" });
  assert.match(yox.r.dayan, /başlığın iddiası kadrda görünmür, kadra uyğun başlıq yazılmadı \(Kadrlarda eskalatorun dayanması görünmür\)/);
  const eyni = await yoxla({ ...BOS, iddia_gorunur: false, basliq_kadr: METRO.title });
  assert.match(eyni.r.dayan, /köhnəsinin eynisidir/);
  const reqem = await yoxla({ ...BOS, iddia_gorunur: false, basliq_kadr: "Bakı metrosunda 300 sərnişin eskalatorda gözləyib" });
  assert.match(reqem.r.dayan, /mənbədə olmayan rəqəm/);
  const qayda = await yoxla({ ...BOS, iddia_gorunur: false, basliq_kadr: "Bakı metrosunda sərnişinlər eskalatorla hərəkət edir" }, { policy: a => /eskalatorla/.test(a.title) });
  assert.match(qayda.r.dayan, /saytın qaydasından keçmir/);
  // Cavabda sahə yoxdursa (köhnə model cavabı) — əvvəlki kimi keçir: görünmədiyi açıq deyilməyib.
  assert.deepEqual((await yoxla({ ...BOS })).r, { ok: true });
});

// Seçimin (hazirla) özü: tests/video-kanal.test.cjs «kanal: hazirla puts the frame-matched title …».
