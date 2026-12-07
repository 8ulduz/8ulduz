// Qısa Telegram paylaşımının faktları eyni hadisənin sayt xəbərindən — sahibin qərarı (2026-12-07): «Hər ikisi olsun». 11:47–14:39 UTC
// arası Azərbaycan videosu getmədi; Telegram-da faylı olan ~22 videodan yalnız 3-nün mətni METN_MIN-ə (180) çatırdı. Telegrafmedia 13:22
// «"Qarabağ"ın futbolçuları balaca azarkeşləri belə sevindirdilər» (62 simvol) «mətn qısadır» deyə ötürüldü. İndi mətnə eyni hadisənin
// lent xəbəri qoşulur; uyğun xəbər yoxdursa paylaşım əvvəlki kimi ötürülür, başqa hadisənin xəbəri qoşulmur. METN_MIN və çıxış qapıları
// dəyişmir. Telegram səhifəsi real nümunədir (tests/fixtures/telegram-kanal.html, mətn və vaxt əvəz olunub); lent xəbərləri sınaq üçündür.
// Şəbəkə, Gemini və ffmpeg burada işləmir; saat dondurulub.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs"), os = require("os"), path = require("path");

const K = require("../.github/scripts/video-kanal.cjs");
const VS = require("../.github/scripts/video-ssenari.cjs");
const root = path.resolve(__dirname, "..");
const read = f => fs.readFileSync(path.join(root, f), "utf8");
const app = require("../.github/scripts/topics.cjs").loadApp(root);
const policy = a => app.policyViolation(a);

const NOW = Date.parse("2026-12-07T13:30:00Z");
const POST_AT = "2026-12-07T13:22:00+00:00";
const QISA = "\"Qarabağ\"ın futbolçuları balaca azarkeşləri belə sevindirdilər";
const ENV = { VIDEO_GEMINI_WAIT_MS: "0" };   // AZ_YAS_DEQ sahibin dəyəri (30) qalır: paylaşım 8 dəq əvvəldir

// t.me/s/modern_azz nümunəsi: 95488-in mətni və vaxtı 7.12-nin qısa paylaşımı ilə əvəz olunub (video, müddət, kanalın təsviri realdır).
const KANAL = read("tests/fixtures/telegram-kanal.html")
  .replace(/(data-post="modern_azz\/95488"[\s\S]*?<div class="tgme_widget_message_text js-message_text" dir="auto"><div class="tgme_widget_message_text js-message_text" dir="auto">)[\s\S]*?(<\/div><\/div>)/,
    (_, a, b) => `${a}<i class="emoji"><b>⚽</b></i>${QISA.replace(/"/g, "&quot;")}${b}`)
  .replace("2026-11-26T18:45:11+00:00", POST_AT);
function cfgFile() {
  const j = { ...JSON.parse(read(".github/video-kanal.json")), telegram: [{ ad: "Modern.az", kanal: "modern_azz", yoxlama: "sınaq" }], instagram: [] };
  const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "kanal-qisa-")), "video-kanal.json");
  fs.writeFileSync(f, JSON.stringify(j));
  return f;
}
const fetchOf = () => async url => (url === "https://t.me/s/modern_azz" ? { ok: true, status: 200, text: async () => KANAL } : { ok: false, status: 404, text: async () => "" });
const xeber = (id, title, summary, deq = -5, o = {}) => ({ id, title, summary, source: "APA", sourceUrl: "https://apa.az/", lang: "az",
  publishedAt: new Date(Date.parse(POST_AT) + deq * 60e3).toISOString(), ...o });
// Eyni hadisə: sayt xəbəri kanaldan 4 dəq sonra düşüb.
const EYNI = xeber("a1b2c3d4e5f60718", "\"Qarabağ\"ın futbolçuları balaca azarkeşlərini sevindirib",
  "\"Qarabağ\" futbol klubunun oyunçuları məşqdən sonra klubun uşaq azarkeşləri ilə görüşüblər. Futbolçular balaca azarkeşlərə imzalı formalar və top hədiyyə ediblər. Uşaqlar oyunçularla birlikdə xatirə şəkilləri çəkdiriblər.", 4);
// Başqa hadisələr: eyni klub, başqa xəbər; eyni adam, başqa müsahibə; başqa hesab.
const BASQA = [
  xeber("b1b2c3d4e5f60718", "\"Qarabağ\"ın futbolçuları \"Araz-Naxçıvan\"la oyuna hazırlaşır", "Komanda bu gün son məşqini keçirib. Baş məşqçi heyəti oyundan bir gün əvvəl açıqlayacaq. Oyun saat 19:00-da başlayacaq.", -60),
  xeber("c1b2c3d4e5f60718", "Balaca azarkeşlər \"Neftçi\"nin oyununa pulsuz buraxılacaq", "Klub məktəblilər üçün aksiya keçirir. Oyuna 12 yaşadək uşaqlar pulsuz buraxılacaq. Biletlər klubun kassasında paylanacaq.", -30),
];
async function sec(articles, state = {}) {
  const log = [], o = K.options(ENV), list = K.menbeler(cfgFile());
  const out = await K.namizedler("telegram", { list, state, now: NOW, o, env: ENV, fetch: fetchOf(), policy, log: m => log.push(m), deps: {}, articles });
  return { out, state, log };
}

test("qısa paylaşım (2026-12-07): METN_MIN dəyişmir — 180 simvol, ≥3 cümlə çıxış qapısı", () => {
  assert.equal(K.METN_MIN, 180);
  assert.equal(K.METN_MIN, VS.SERH_MIN.simvol);
  assert.equal(K.metnTemiz(QISA).length, 62);
});

test("Qarabağ/balaca azarkeşlər (2026-12-07): 62 simvolluq paylaşım eyni hadisənin sayt xəbəri ilə namizəd olur; esli dəyişmir", async () => {
  const { out, state, log } = await sec([...BASQA, EYNI]);
  assert.equal(out.length, 1, log.join("\n"));
  const c = out[0];
  assert.equal(c.link, "https://t.me/modern_azz/95488");
  assert.deepEqual(c.fakt, { id: EYNI.id, source: "APA", title: EYNI.title });
  assert.ok(c.metn.startsWith(QISA), "paylaşımın öz mətni birinci gəlir");
  assert.ok(c.metn.includes(EYNI.summary), "faktlar yalnız uyğun xəbərdən");
  assert.ok(c.metn.length >= K.METN_MIN, `${c.metn.length}`);
  for (const b of BASQA) assert.ok(!c.metn.includes(b.summary), `başqa hadisə qoşulmayıb: ${b.title}`);
  assert.doesNotMatch(c.esli, /imzalı formalar/, "esli kanalın öz mətnidir — mənbə kimi göstərilən paylaşım dəyişmir");
  assert.equal(state.skip, undefined);
  assert.ok(log.some(m => /qısa paylaşımın faktları eyni hadisənin sayt xəbərindən — APA/.test(m)), log.join("\n"));
  // Çıxış qapısı (checkText) faktları bu mətndən yoxlayır: sayt xəbərindəki fakt keçir, uydurma rəqəm yox.
  const a = { id: c.id, kind: "kanal", title: "Qarabağın futbolçuları balaca azarkeşləri sevindirib", summary: "", source: "Modern.az", sourceUrl: "https://modern.az/", category: "", lang: "az" };
  const serh = "\"Qarabağ\" futbol klubunun oyunçuları məşqdən sonra klubun uşaq azarkeşləri ilə görüşüblər. Futbolçular balaca azarkeşlərə imzalı formalar və top hədiyyə ediblər. Uşaqlar oyunçularla birlikdə xatirə şəkilləri çəkdiriblər.";
  assert.equal(VS.checkText(serh, `${c.metn}\n${c.esli}`, a, policy, K.HED), "");
  assert.notEqual(VS.checkText(serh.replace("top", "25 top"), `${c.metn}\n${c.esli}`, a, policy, K.HED), "", "uydurma rəqəm keçmir");
});

test("Qarabağ/balaca azarkeşlər (2026-12-07): uyğun sayt xəbəri yoxdursa paylaşım əvvəlki kimi ötürülür, amma «işlənib» yazılmır — xəbər düşəndə keçir", async () => {
  const st = {};
  const yox = await sec([], st);
  assert.deepEqual(yox.out, []);
  assert.equal(st.skip, undefined, "sayt xəbəri kanaldan sonra düşür — növbəti dövrə yenə yoxlayır");
  const yalniz = await sec(BASQA, {});
  assert.deepEqual(yalniz.out, [], "başqa hadisənin xəbəri qoşulmur");
  // Növbəti dövrə: xəbər lentdə peyda olub.
  const sonra = await sec([EYNI], { km: {} });
  assert.equal(sonra.out.length, 1);
});

test("başqa hadisə (2026-12-07): eyni adam, eyni klub, başqa hesab, başqa vaxt, saytın qaydası — qoşulmur", () => {
  const c = (metn, o = {}) => ({ id: "x", video: "https://cdn/x.mp4", at: Date.parse(POST_AT), esli: metn, metn: K.metnTemiz(metn), ...o });
  const q = c(QISA);
  // Eyni hadisə keçir; 6 saatdan köhnə və ya 2 saatdan sonrakı xəbər yox.
  assert.equal(K.faktXeberi(q, [EYNI], { policy })?.id, EYNI.id);
  assert.equal(K.faktXeberi(q, [{ ...EYNI, publishedAt: new Date(Date.parse(POST_AT) - 7 * 3600e3).toISOString() }], { policy }), null);
  assert.equal(K.faktXeberi(q, [{ ...EYNI, publishedAt: new Date(Date.parse(POST_AT) + 3 * 3600e3).toISOString() }], { policy }), null);
  // Saytın qaydasından keçməyən xəbər (müxalifət mənbəsi) qoşulmur.
  assert.equal(K.faktXeberi(q, [{ ...EYNI, source: "Meydan TV", sourceUrl: "https://www.meydan.tv/" }], { policy }), null);
  // Xülasəsi boş xəbərdən fakt yoxdur.
  assert.equal(K.faktXeberi(q, [{ ...EYNI, summary: "" }], { policy }), null);
  // Qurban Qurbanov (telegrafmedia 13:05): həmin adamın başqa müsahibəsi qoşulmur; paylaşımdakı il (2028) xəbərdə olmalıdır.
  const qq = c("Qurban Qurbanov püşkü dəyərləndirdi - İnanıram ki, AVRO-2028-ə vəsiqə qazanacağıq");
  assert.equal(K.faktXeberi(qq, [xeber("d1b2c3d4e5f60718", "Qurban Qurbanov: \"Komandamız yeni mövsümə hazırdır\"", "Baş məşqçi komandanın hazırlığından danışıb. Oyunçuların forması yaxşıdır. Komanda düşərgəyə yollanacaq.")], { policy }), null);
  assert.equal(K.faktXeberi(qq, [xeber("e1b2c3d4e5f60718", "Qurban Qurbanov AVRO püşkünü dəyərləndirdi", "Baş məşqçi püşkün nəticəsindən danışıb. O, rəqiblərin güclü olduğunu deyib. Qurbanov komandanın hazır olduğunu bildirib.")], { policy }), null,
    "2028 xəbərdə yoxdur");
  assert.equal(K.faktXeberi(qq, [xeber("f1b2c3d4e5f60718", "Qurban Qurbanov AVRO-2028 püşkünü dəyərləndirdi", "Baş məşqçi AVRO-2028-in seçmə mərhələsinin püşkündən danışıb. O, rəqiblərin güclü olduğunu deyib. Qurbanov komandanın hazır olduğunu bildirib.")], { policy })?.id,
    "f1b2c3d4e5f60718");
  // Hesab (fanat_az): «1:1» paylaşımına «1:2» oyununun xəbəri qoşulmur.
  const h = c("\"Araz-Naxçıvan\" 1:1 \"Qarabağ\"");
  const x12 = xeber("a2b2c3d4e5f60718", "\"Araz-Naxçıvan\" - \"Qarabağ\" oyunu 1:2 hesabı ilə bitib", "Oyunda qonaqlar qalib gəlib. Qolları ikinci hissədə vurulub. Komanda xal fərqini artırıb.");
  assert.equal(K.faktXeberi(h, [x12], { policy }), null);
  assert.equal(K.faktXeberi(h, [{ ...x12, id: "a3b2c3d4e5f60718", title: "\"Araz-Naxçıvan\" - \"Qarabağ\" oyunu 1:1 hesabı ilə bitib" }], { policy })?.id, "a3b2c3d4e5f60718");
  // Az kök sözlü paylaşım (Kamran Əsədova hökm oxundu — 3-dən az uyğun söz olmaz) və mətni artıq yetən paylaşım tamamlanmır.
  assert.equal(K.faktla(c("Hökm oxundu"), [EYNI], { policy }), null);
  assert.equal(K.faktla({ ...q, metn: "x".repeat(K.METN_MIN) }, [EYNI], { policy }), null);
  // Bir neçə uyğun xəbər: ən çox kök sözü üst-üstə düşən, bərabərdirsə ən təzəsi.
  const kohne = { ...EYNI, id: "a4b2c3d4e5f60718", publishedAt: new Date(Date.parse(POST_AT) - 3600e3).toISOString() };
  assert.equal(K.faktXeberi(q, [kohne, EYNI], { policy })?.id, EYNI.id);
});
