// Hadisə təkrarı bütün video yollarında (koordinator, 2026-12-02): Sarıyerdə fırtınada sahilə oturan «Alya Beren» gəmisi (göyərtədə
// azərbaycanlılar) ~15 dəqiqə arayla iki dəfə getdi — iş 46874390825 (Axar.az; IG Dgch5nrh_2M, FB 1725048469209768) və iş 46876252970
// (Day.Az/Konkret.az; IG Dgci0PdzlDV). Mətnlər həmin işlərin xeber.json-undandır.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs"), path = require("path"), os = require("os");
const SV = require("../.github/scripts/sosial-video.cjs");

const NOW = Date.UTC(2026, 11, 2, 12, 20);
const sec = NOW / 1000;
const BIRINCI = {   // iş 46874390825, 12:0x UTC
  id: "ebf65b86899362a5", tur: "xeber", title: "Azərbaycanlıların da olduğu gəmidə təhlükəli anlar", summary: "İstanbul",
  text: "İstanbulun Sarıyer rayonunda güclü fırtına səbəbindən hərəkət istiqamətini itirən Alya Beren adlı quru yük gəmisi saya oturub. Aşmaq təhlükəsi yarandığı bildirilən gəminin 7-si Azərbaycan, 3-ü Türkiyə vətəndaşı olmaqla 10 nəfərlik heyəti təxliyə üçün kömək istəyib. Xilasetmə qrupları dərhal hadisə yerinə göndəriliblər. Ukraynadan İtaliyaya doğru hərəkət edən gəminin göyərtəsində 2 827 ton taxıl olub. Gəminin daxilinə su dolduğu və yana əyilmə ehtimalının olduğu vurğulanır.",
};
const IKINCI = {   // iş 46876252970, ~15 dəq sonra
  id: "c193a309525ccd4a", tur: "xeber", title: "Azərbaycanlıların olduğu gəmi fırtınaya düşdü",
  summary: "İstanbulun Sarıyer rayonunun Kilyos sahillərində fırtına səbəbindən yük gəmisi sahilə oturub. Gəmidə olan 10 heyət üzvünün təxliyəsi üçün hazırlıq görülür. Onlardan 7-si Azərbaycan, 3-ü isə Türkiyə vətəndaşıdır. Day.Az…",
  text: "İstanbulun Sarıyer rayonunun Kilyos sahillərində fırtına səbəbindən yük gəmisi sahilə oturub. Gəmidə olan 10 heyət üzvünün təxliyəsi üçün hazırlıq görülür. Onlardan 7-si Azərbaycan, 3-ü isə Türkiyə vətəndaşıdır. Uzunluğu 78 metr olan Alya Beren adlı quru yük gəmisi Ukraynanın İzmail limanından İtaliyanın Oristano limanına 2,8 min ton taxıl daşıyırmış. Fırtınalı hava şəraiti səbəbindən gəmiyə su dolmağa başlayıb və o, dayazlığa oturub. Hadisə yerinə Nene Hatun xilasetmə gəmisi və iki yedək gəmisi göndərilib.",
};
const getdi = (x, deqEvvel) => ({ hd: { [x.id]: { t: sec - deqEvvel * 60, title: x.title, ...SV.hadiseIzi(x) } } });

test("event repeat: the two Sarıyer ship videos (runs 46874390825 and 46876252970) are one event — the second is refused 15 minutes later, in either order", () => {
  const iz = SV.hadiseIzi(BIRINCI);
  for (const k of ["sarıy", "alya", "beren"]) assert.ok(iz.ad.includes(k), `${k}: ${iz.ad.join(", ")}`);
  for (const k of ["azərb", "türki", "ukray", "istan", "xilas", "gəmin"]) assert.ok(!iz.ad.includes(k), `${k} güclü ad deyil: ${iz.ad.join(", ")}`);
  const r = SV.hadiseTekrar(IKINCI, getdi(BIRINCI, 15), NOW);
  assert.match(r, /^eyni hadisədən video 15 dəq əvvəl «Azərbaycanlıların da olduğu gəmidə təhlükəli anlar» getdi \(ortaq adlar: [^)]*sarıy[^)]*\); yeni inkişaf yoxdur$/);
  assert.match(SV.hadiseTekrar(BIRINCI, getdi(IKINCI, 15), NOW), /^eyni hadisədən video 15 dəq əvvəl «Azərbaycanlıların olduğu gəmi fırtınaya düşdü» getdi/);
  // Başqa yol da (kanal, X, dünya, hesab): növ fərq etmir.
  for (const tur of ["kanal", "x", "dunya", "hesab"]) assert.match(SV.hadiseTekrar({ ...IKINCI, tur }, getdi(BIRINCI, 15), NOW), /eyni hadisədən video/);
  // Hava videosu bu qaydaya düşmür; VIDEO_HADISE=0 söndürür.
  assert.equal(SV.hadiseTekrar({ ...IKINCI, tur: "hava" }, getdi(BIRINCI, 15), NOW), "");
  assert.equal(SV.hadiseTekrar(IKINCI, getdi(BIRINCI, 15), NOW, { VIDEO_HADISE: "0" }), "");
});

test("event repeat: a second video of the same event goes only with a real new development and not sooner than 3 hours; after 24 hours the event is forgotten", () => {
  const xilas = { id: "a".repeat(16), tur: "xeber", title: "Sarıyerdə sahilə oturan gəminin heyəti xilas edildi",
    text: "İstanbulun Sarıyer rayonunda fırtına səbəbindən sahilə oturan Alya Beren gəmisinin 10 nəfərlik heyəti xilas edilib. Onlardan 7-si Azərbaycan vətəndaşıdır." };
  assert.match(SV.hadiseTekrar(xilas, getdi(BIRINCI, 60), NOW), /yeni inkişaf \(«xilas»\) var, amma 3 saat keçməyib$/);
  assert.equal(SV.hadiseTekrar(xilas, getdi(BIRINCI, 3 * 60 + 1), NOW), "");
  // Köhnə videoda artıq olan nəticə yeni inkişaf deyil (birincidə «təxliyə üçün kömək istəyib» — «təxliyə edildi» yox idi).
  const tekrar = { ...IKINCI, id: "b".repeat(16), title: "Sarıyerdə gəmi fırtınaya düşdü, heyət kömək istəyir" };
  assert.match(SV.hadiseTekrar(tekrar, getdi(BIRINCI, 4 * 60), NOW), /yeni inkişaf yoxdur$/);
  // 24 saatdan sonra: hadisə yadda deyil; readState onu atır.
  assert.equal(SV.hadiseTekrar(IKINCI, getdi(BIRINCI, 24 * 60 + 1), NOW), "");
  const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "hd-")), "state.json");
  fs.writeFileSync(f, JSON.stringify({ hd: { ...getdi(BIRINCI, 60).hd, eski: { t: sec - 25 * 3600, title: "köhnə", ad: [] } } }));
  assert.deepEqual(Object.keys(SV.readState(f, NOW).hd), [BIRINCI.id]);
});

test("event repeat: different events are not merged — no shared names, a country alone, or the same person meeting someone new", () => {
  const metro = { id: "c".repeat(16), tur: "xeber", title: "Bakıda metro stansiyasında tüstü yarandı", text: "Bakı metrosunun Nərimanov stansiyasında tüstü yaranıb. Sərnişinlər təxliyə edilib." };
  assert.equal(SV.hadiseTekrar(metro, getdi(BIRINCI, 30), NOW), "");
  const turkiye = { id: "d".repeat(16), tur: "dunya", title: "Türkiyədə qar yağışı yolları bağladı", text: "Türkiyənin şərqində güclü qar yağıb. Azərbaycan sərhədinə yaxın yollar bağlanıb. İstanbulda isə hava mülayimdir." };
  assert.equal(SV.hadiseTekrar(turkiye, getdi(BIRINCI, 30), NOW), "");
  const lavrov = { id: "e".repeat(16), tur: "xeber", title: "Ceyhun Bayramov Sergey Lavrovla görüşüb", text: "Xarici işlər naziri Ceyhun Bayramov Moskvada Sergey Lavrovla görüşüb." };
  const fidan = { id: "f".repeat(16), tur: "xeber", title: "Ceyhun Bayramov Hakan Fidanla görüşüb", text: "Xarici işlər naziri Ceyhun Bayramov Ankarada Hakan Fidanla görüşüb." };
  assert.equal(SV.hadiseTekrar(fidan, getdi(lavrov, 60), NOW), "", "başlıqda yeni ad — başqa hadisə");
  // Qurum adı (Fövqəladə Hallar Nazirliyi, Daxili İşlər) hadisəni eyni etmir.
  const yangin = { id: "1".repeat(16), tur: "xeber", title: "Yaşayış binasında yanğın söndürüldü", text: "Fövqəladə Hallar Nazirliyinin məlumatına görə, binada yanğın baş verib. Daxili İşlər Nazirliyi araşdırma aparır." };
  const sel = { id: "2".repeat(16), tur: "xeber", title: "Güclü yağışdan sonra yollar su altında qaldı", text: "Fövqəladə Hallar Nazirliyinin xilasediciləri yolları təmizləyir. Daxili İşlər Nazirliyi sürücülərə müraciət edib." };
  assert.equal(SV.hadiseTekrar(sel, getdi(yangin, 60), NOW), "");
  assert.match(SV.hadiseTekrar({ ...lavrov, id: "9".repeat(16), title: "Bayramov və Lavrov Moskvada danışıqlar aparıb" }, getdi(lavrov, 60), NOW), /eyni hadisədən video/);
});

test("event repeat: in the candidate loop the repeat is refused before the clip is checked (a manual pick then has no video); a posted video leaves its trace (state.hd)", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "hdsec-")), logs = [];
  const state = SV.readState("/yoxdur", NOW);
  state.hd = getdi(BIRINCI, 15).hd;
  let cagiris = 0;
  const xvideo = async () => { cagiris++; return { ...IKINCI, id: "x" + String(cagiris).padStart(15, "0"), tur: "x", movzu: "" }; };
  const x = await SV.ortukluSec({ articles: [], env: { VIDEO_ACAR: "1", VIDEO_TUR: "x", VIDEO_XEBER: "2127477400355422401", VIDEO_PAYLAS: "0" }, now: NOW, state, dir, log: s => logs.push(s), xvideo, policy: () => false },
    { log: s => logs.push(s), olcuFn: () => { throw new Error("klip yoxlanmamalıdır"); } });
  assert.equal(x, null, logs.join(" | "));
  assert.equal(cagiris, 1);
  assert.ok(logs.some(s => /^video: namizəd götürülmür \(eyni hadisədən video 15 dəq əvvəl «Azərbaycanlıların da olduğu gəmidə təhlükəli anlar» getdi \(ortaq adlar: sarıy, alya, beren/.test(s)), logs.join(" | "));
  assert.ok(logs.some(s => /əl ilə seçilən paylaşımın klipi götürülmədi/.test(s)), logs.join(" | "));
  // Paylaşımdan sonra iz yazılır (hava xaric).
  const src = fs.readFileSync(path.join(__dirname, "..", ".github", "scripts", "sosial-video.cjs"), "utf8");
  assert.match(src, /if \(res\.posted\.length && x\.tur !== "hava"\) \(state\.hd \|\|= \{\}\)\[x\.id\] = \{ t, title: S\.clean\(x\.title\)\.slice\(0, 160\), \.\.\.hadiseIzi\(x\) \};/);
});
