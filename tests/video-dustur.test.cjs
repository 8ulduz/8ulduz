// Gündəlik düstur və maraq qapısı (sahib, 2026-11-30: «Rus saytlarından seçilən videolar əsasən mənasız idi. Azərbaycan auditoriyasına
// maraqlı olan və mənim şəkillərini bundan əvvəl göndərdiyim videoları daha sonra isə bənzər maraqlı videoları hazırlayın. Arabir
// paylaşın. Ümumiyyətlə qayda müəyyən et: gündə paylaşılan videolar hansı düsturla hazırlanacaq?»). Paylar koordinatorundur:
// Instagram saatda 4 (sahib, 2026-11-30: «Instagrama çalış 4 video getsin saatda»), Azərbaycan hadisəsi saatda 2–3, dünya/X saatda 1–2,
// hesab gündə ≤ 5 və 3 saatda ən çox 1; boş yer əvvəl Azərbaycan, sonra dünya/X. Saatda ən çox 4 (koordinator, 2026-12-03 — sahib, 2026-11-29:
// «saatda instaqram azı 3 çoxu 4 video»): 5-ci yer yoxdur; qaynar Azərbaycan hadisəsi saatın yerini tutur və əvvəlcə dünya/X-in yerini alır.
// Xidmət videoları (sahib, 2026-11-30: «Valyuta lazımsızdır, tıxac real vaxtda dəyərlidir. Hava gündə 1 dəfə sabahın havası»).
// Şəbəkə, Gemini və ffmpeg burada işləmir.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs"), os = require("os"), path = require("path");

const SV = require("../.github/scripts/sosial-video.cjs");
const H = require("../.github/scripts/video-hesab.cjs");
const T = require("../.github/scripts/tiktok.cjs");
const root = path.resolve(__dirname, "..");
const read = f => fs.readFileSync(path.join(root, f), "utf8");
const app = require("../.github/scripts/topics.cjs").loadApp(root);
const xarici = a => app.xariciPozur(a);
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), "dustur-"));

const NOW = Date.parse("2026-11-30T10:40:00Z"), BAS = Math.floor(NOW / 3600e3) * 3600;
// Bu saatda Instagram-a gedən videolar (növ sırası ilə) → pəncərə jurnalı.
const saat = (novler, o = {}) => ({ pn: Object.fromEntries(novler.map((tur, i) => [BAS + 60 + i * 900, { n: ["facebook", "instagram"], tur, ...(o[i] || {}) }])) });

test("düstur: the hour's split decides the order — Azerbaijan first until 2, then the hesab video (when due) and world/X; at most 4 an hour, a hot story takes a slot and world/X's share first", () => {
  assert.deepEqual(SV.dusturOptions({}), { on: true, saatda: 4, az: 2, dx: 1 });
  assert.deepEqual(SV.dusturOptions({ VIDEO_SAAT_HEDEF: "3", AZ_SAATDA: "3", DUNYA_X_SAATDA: "2" }), { on: true, saatda: 3, az: 3, dx: 2 }, "rəqəmlər Variables ilə dəyişir");
  for (const env of [{ VIDEO_DUSTUR: "0" }, { VIDEO_TEZLIK: "kohne" }, { VIDEO_SAAT_HEDEF: "0" }]) assert.equal(SV.dustur(saat([]), NOW, env), null, JSON.stringify(env));
  // Sayğac: yalnız bu saat, yalnız Instagram-a gedən; xəbər, kanal, hava, qaynar — Azərbaycan; X, dünya — dünya/X.
  const st = saat(["kanal", "x", "hesab", "hava", "xeber", "dunya"], { 4: { q: 1 } });
  st.pn[BAS - 30] = { n: ["instagram"], tur: "kanal" };          // əvvəlki saat
  st.pn[BAS + 3000] = { n: ["facebook"], tur: "kanal" };         // Instagram-a getməyib
  st.pn[BAS + 3100] = { n: [], s: "namizəd yoxdur" };            // boş pəncərə
  // Cəm sürüşən 60 dəqiqədir (koordinator, 2026-12-06, «A»): əvvəlki saatın son yarım dəqiqəsindəki video da sayılır, növ payına düşmür.
  assert.deepEqual(SV.saatBolgu(st, NOW), { cem: 7, az: 3, dx: 2, hesab: 1, qaynar: 1 });
  assert.deepEqual(SV.saatBolgu(st, NOW, { SAAT_SURUSEN: "0" }), { cem: 6, az: 3, dx: 2, hesab: 1, qaynar: 1 }, "SAAT_SURUSEN=0 — əvvəlki say");
  assert.deepEqual(SV.saatBolgu({}, NOW), { cem: 0, az: 0, dx: 0, hesab: 0, qaynar: 0 });
  const sira = novler => SV.dustur(saat(novler), NOW, {}).sira.join(" ");
  assert.equal(sira([]), "az dx hesab", "saatın əvvəli: Azərbaycan hadisəsi; boş qalsa dünya/X, sonra hesab");
  assert.equal(sira(["kanal"]), "az dx hesab");
  assert.equal(sira(["x"]), "az dx hesab", "dünya/X getsə də Azərbaycan payı dolmayıb");
  assert.equal(sira(["x", "dunya"]), "az dx hesab");
  assert.equal(sira(["hesab"]), "az dx hesab");
  // Təzəlik (2026-11-30): pay dolanda da təzə Azərbaycan hadisəsi birinci yoxlanır — onun namizədləri AZ_YAS_DEQ-dən təzədir.
  assert.equal(sira(["kanal", "xeber"]), "az dx hesab", "Azərbaycan payı dolub: təzə Azərbaycan hadisəsi varsa o, sonra dünya/X, sonra hesab");
  assert.equal(sira(["hava", "kanal"]), "az dx hesab", "hava videosu Azərbaycan payındadır");
  const sira0 = novler => SV.dustur(saat(novler), NOW, { VIDEO_TEZE: "0" }).sira.join(" ");
  assert.equal(sira0(["kanal", "xeber"]), "hesab dx az", "VIDEO_TEZE=0: əvvəlki sıra");
  assert.equal(sira0(["kanal", "xeber", "x"]), "hesab az dx");
  assert.equal(sira0([]), "az dx hesab");
  // Azərbaycan (2) və dünya/X (1) payı dolub, hədəfə (4) bir yer qalıb: növbə yenə Azərbaycandadır (saatda 2–3), boş qalsa dünya/X (1–2).
  assert.equal(sira(["kanal", "xeber", "x"]), "az hesab dx");
  assert.equal(sira(["kanal", "xeber", "hesab"]), "az dx hesab", "dünya/X payı hələ dolmayıb");
  // Saat dolub (4): 5-ci yer yoxdur — heç bir növ soruşulmur (əvvəl 5-ci yer Azərbaycan hadisəsinə açıq idi).
  for (const n of [["kanal", "xeber", "x", "kanal"], ["kanal", "xeber", "hesab", "x"], ["x", "dunya", "x", "x"]]) {
    const D = SV.dustur(saat(n), NOW, {});
    assert.deepEqual([D.sira.join(" "), D.dolu], ["", true], n.join(","));
  }
  assert.match(SV.dustur(saat(["kanal", "xeber", "x", "kanal"]), NOW, {}).izah, /^saatın 4 yeri dolub — növbəti video gələn saatda$/);
  // Hədəf 3 (Variables): 4-cü yer yoxdur.
  assert.equal(SV.dustur(saat(["kanal", "xeber", "x"]), NOW, { VIDEO_SAAT_HEDEF: "3" }).dolu, true);
  // Qaynar hadisə saya düşür və dünya/X-in yerini alır: iki adi + bir qaynar — 3 video, dünya/X payı 1 − 1 = 0 (təzə Azərbaycan, hesab, sonra dünya/X).
  const q = SV.dustur(saat(["kanal", "xeber", "xeber"], { 2: { q: 1 } }), NOW, {});
  assert.deepEqual([q.b.cem, q.b.az, q.b.qaynar, q.sira.join(" ")], [3, 3, 1, "az hesab dx"]);
  assert.match(q.izah, /dünya\/X \(0\/0\) payı dolub/);
  // Qaynar + 3 adi video — saat dolub, 5-ci yer yoxdur.
  assert.equal(SV.dustur(saat(["kanal", "xeber", "x", "kanal"], { 3: { q: 1 } }), NOW, {}).dolu, true);
});

test("düstur: the pick follows it — channel before X/world, the hesab video takes the third slot, a full hour (4) asks for nothing; VIDEO_DUSTUR=0 keeps the old order", async () => {
  const dir = tmp(), old = process.env.GITHUB_OUTPUT;
  process.env.GITHUB_OUTPUT = path.join(dir, "out.txt");
  try {
    const cagir = [], logs = [];
    const args = (novler, env = {}, ver = {}) => {
      const st = SV.readState("/yoxdur", NOW); Object.assign(st.pn, saat(novler).pn);
      const stub = ad => async () => { cagir.push(ad); return ver[ad] || null; };
      return { articles: [], env: { VIDEO_ACAR: "1", MARAQLI_VIDEO: "0", SAHIB_NOVBE: "0", ...env }, now: NOW, state: st, fetch: async () => ({ ok: false }), cats: [], dir, log: s => logs.push(s),   // sahibin növbəsi: tests/video-sahib.test.cjs
        kanal: stub("kanal"), xvideo: stub("x"), dunya: stub("dunya"), hesab: stub("hesab") };
    };
    const calis = async (...a) => { cagir.length = 0; logs.length = 0; const x = await SV.sec(args(...a)); return { x, sira: cagir.join(" "), logs: logs.join(" | ") }; };
    let r = await calis([]);
    assert.deepEqual([r.x, r.sira], [null, "kanal x dunya hesab"]);
    assert.match(r.logs, /video: düstur — bu saat Instagram-a 0 video gedib \(Azərbaycan 0, dünya\/X 0, hesab 0\); Azərbaycan payı 0\/2/);
    r = await calis(["kanal", "xeber"]);
    assert.equal(r.sira, "kanal x dunya hesab", "Azərbaycan payı dolub: təzə Azərbaycan hadisəsi yenə birinci (təzəlik)");
    r = await calis(["kanal", "xeber", "x"]);
    assert.equal(r.sira, "kanal hesab x dunya", "4-cü yer: təzə Azərbaycan hadisəsi, hesab (vaxtıdırsa), boş qalsa dünya/X");
    r = await calis(["kanal", "xeber"], { VIDEO_TEZE: "0" });
    assert.equal(r.sira, "hesab x dunya kanal", "VIDEO_TEZE=0: əvvəlki sıra — pay dolanda hesab əvvəl");
    r = await calis(["kanal", "xeber", "x", "kanal"]);
    assert.equal(r.sira, "", "saat dolub (4): heç bir növ soruşulmur — 5-ci yer yoxdur");
    assert.match(r.logs, /video: saatın 4 yeri dolub — bu saat video yoxdur, növbəti gələn saatda/);
    // Seçilən növ qaytarılır, sonrakılar soruşulmur.
    const kanalV = { id: "k1".padEnd(16, "0"), tur: "kanal", kind: "kanal", platforma: "telegram", title: "Bakıda yol qəzası olub", text: "Mətn.", source: "Oxu.az", sourceUrl: "https://t.me/oxuaze/1", publishedAt: new Date(NOW).toISOString(), menbeVideo: { file: "klip-menbe.mp4" } };
    r = await calis([], {}, { kanal: kanalV });
    assert.deepEqual([r.x.tur, r.sira], ["kanal", "kanal"]);
    const hesabV = { id: "h1".padEnd(16, "0"), tur: "hesab", kind: "hesab", title: "Usta mühərriki sökür", text: "Mətn.", source: "@a (Instagram)", sourceUrl: "https://www.instagram.com/reel/a/", publishedAt: new Date(NOW).toISOString(), menbeVideo: { file: "klip-menbe.mp4" } };
    r = await calis(["kanal", "xeber"], {}, { hesab: hesabV });
    assert.deepEqual([r.x.tur, r.sira], ["hesab", "kanal x dunya hesab"], "təzə Azərbaycan hadisəsi və dünya/X yoxdursa hesab videosu");
    // Söndürülmüş düstur: əvvəlki sıra (X, kanal, dünya, hesab). Əl ilə növ düstura düşmür.
    r = await calis(["kanal", "xeber", "x", "kanal"], { VIDEO_DUSTUR: "0" });
    assert.equal(r.sira, "x kanal dunya hesab");
    assert.doesNotMatch(r.logs, /düstur/);
    r = await calis(["kanal", "xeber", "x"], { VIDEO_TUR: "x" });
    assert.equal(r.sira, "x", "əl ilə seçilən növ");
  } finally { if (old === undefined) delete process.env.GITHUB_OUTPUT; else process.env.GITHUB_OUTPUT = old; }
});

const GEM_ENV = { GEMINI_API_KEY: "g", VIDEO_GEMINI_WAIT_MS: "0" };
const gemNet = cavab => async (url, o = {}) => {
  if (/models\?pageSize/.test(url)) return { ok: true, json: async () => ({ models: [] }) };
  return { ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text: JSON.stringify(cavab) }] } }] }) };
};
const YAZI = "Ребята, вот такой смартфон мне прислали. У него есть отдельный объектив, он крепится на магните. Подносим его к камере, телефон сам его узнаёт и открывает камеру. Снимки получаются очень чёткие даже вечером.";
const QADCET = { uygun: true, movzu: "qadcet", maraq: 5, maraq_sebeb: "Qadcet kadrda aydın göstərilir.", basliq: "Huawei smartfonu üçün peşəkar obyektiv təqdim olunub",
  text: "Huawei şirkəti yeni smartfonu üçün ayrıca peşəkar obyektiv buraxıb. Obyektiv telefona yaxınlaşdırılan kimi tanınır və kamera açılır. Müəllifin sözlərinə görə, şəkillər axşam saatlarında da çox aydın alınır.", etiket: ["texnologiya", "smartfon", "kamera"] };
const reel = (id, o = {}) => ({ id, media_product_type: "REELS", media_url: `https://cdn.ig.example/${id}.mp4`, permalink: `https://www.instagram.com/reel/${id}/`,
  timestamp: new Date(NOW - 3 * 3600e3).toISOString(), caption: "Как вам такое ребят ?", view_count: 100000, ...o });

test("maraq: the score rides in the text request — a video below 4 does not go (ad, vlog, local topic, giveaway, talking head), the owner's own accounts too (2026-12-01); a country-specific local topic never goes; no score → no video", async () => {
  const p = H.promptOf({ m: { hesab: "x" }, metn: "Блогер показывает новый смартфон." });
  assert.match(p, /maraq: bu videonun Azərbaycan tamaşaçısı üçün maraq balı, 1-dən 5-ə tam ədəd/);
  for (const rx of [/məhsulun reklamı və ya brendin təqdimatıdır/, /şəxsi vloqu və ya səyahət gündəliyidir/, /müəllifin ölkəsinə xas daxili mövzudur/, /oyun, hədiyyə, uduş, tapmaca və ya sorğudur/,
    /kadrda əsasən danışan adamdır/, /müəllifin dilini bilmədən\s+anlaşılmır/]) assert.match(p, rx);
  assert.match(p, /"maraq": "1-5 arası ədəd", "maraq_sebeb": "\.\.\.", "daxili": false/);
  assert.match(p, /daxili: true — video müəllifin ölkəsinə xas daxili mövzudur \(oranın qanunu, sığortası/);
  assert.ok(!/\{maraq_qayda\}|\{dil\}/.test(p), "yer tutucu qalmayıb");
  assert.deepEqual([H.MARAQ_MIN, H.maraqMin({}), H.maraqMin({ HESAB_MARAQ_MIN: "3" }), H.maraqMin({ HESAB_MARAQ_MIN: "9" })], [4, 4, 3, 5]);
  assert.deepEqual([4, "4", 4.4, 0, 6, "", null, "yüksək"].map(v => H.maraqOf({ maraq: v })), [4, 4, 4, 0, 0, 0, 0, 0]);

  const c = sahib => ({ ...H.namized(reel("41"), { hesab: sahib ? "misteralexandross" : "oxsar.hesab", ...(sahib ? { sahib: true } : {}) }), yazi: YAZI, yaziDil: "ru" });
  const yaz = (cavab, sahib = false, env = {}) => H.metnYaz(c(sahib), { env: { ...GEM_ENV, ...env }, fetch: gemNet({ ...QADCET, ...cavab }), policy: xarici, log: () => {} });
  let r = await yaz({ maraq: 2, maraq_sebeb: "Məhsulun reklamıdır." });
  assert.deepEqual([r.yox, r.maraq], ["maraq balı 2/5 (hədd 4) — Məhsulun reklamıdır.", 2]);
  r = await yaz({ maraq: 3, maraq_sebeb: "" });
  assert.equal(r.yox, "maraq balı 3/5 (hədd 4)");
  r = await yaz({ maraq: 4 });
  assert.deepEqual([r.yox, r.maraq, r.maraqSebeb, r.title], [undefined, 4, "Qadcet kadrda aydın göstərilir.", QADCET.basliq]);
  r = await yaz({ maraq: 3 }, false, { HESAB_MARAQ_MIN: "3" });
  assert.equal(r.maraq, 3, "hədd Variables ilə dəyişir");
  // Sahibin özünün göndərdiyi hesab da (sahib, 2026-12-01: «Rusiyada sığorta işinin bizə nə dəxli. Sildim» — @lebedkoss, 2/5): hədd eynidir.
  r = await yaz({ maraq: 2, maraq_sebeb: "Uzun izahdır." }, true);
  assert.deepEqual([r.yox, r.maraq], ["maraq balı 2/5 (hədd 4) — Uzun izahdır.", 2]);
  assert.equal((await yaz({ maraq: 4 }, true)).yox, undefined);
  // Ölkəyə xas daxili mövzu — baldan asılı olmayaraq (cavabın sahəsi və ya balın səbəbi), hər iki növ hesabda.
  for (const sahib of [false, true]) {
    assert.match((await yaz({ maraq: 5, daxili: true, maraq_sebeb: "Rusiyada sığorta qaydası izah olunur." }, sahib)).yox, /^ölkəyə xas daxili mövzu \(maraq balı 5\/5\) — Rusiyada sığorta/);
    assert.match((await yaz({ maraq: 4, maraq_sebeb: "Müəllifin ölkəsinə xas daxili sığorta məsələsindən bəhs edilir." }, sahib)).yox, /^ölkəyə xas daxili mövzu \(maraq balı 4\/5\)/);
  }
  assert.equal((await yaz({ maraq: 5, daxili: false }, true)).yox, undefined);
  // Bal cavabda yoxdursa (və ya 1–5 deyilsə) video getmir — hər iki növ hesabda.
  for (const sahib of [false, true]) for (const m of [undefined, 0, 7, "bilmirəm"]) assert.equal((await yaz({ maraq: m }, sahib)).yox, "maraq balı cavabda yoxdur", `${sahib} ${m}`);
  // Qalan qapılar hamıya eynidir: sahibin hesabında da reklam mövzusu getmir.
  assert.match((await yaz({ movzu: "reklam" }, true)).yox, /qadağan mövzu \(reklam\)/);
  assert.match((await yaz({ uygun: false }, true)).yox, /bu paylaşımdan video olmur/);

  // Maraq qapısından dalbadal 3 dəfə keçməyən oxşar hesab 7 gün oxunmur; keçən video sayğacı sıfırlayır.
  const st = {}, sec = NOW / 1000;
  H.maraqReddi(st, "oxsar.hesab", NOW); H.maraqReddi(st, "oxsar.hesab", NOW);
  assert.equal(H.maraqDayanib(st, "oxsar.hesab", sec), false);
  H.maraqReddi(st, "oxsar.hesab", NOW);
  assert.deepEqual([H.maraqDayanib(st, "oxsar.hesab", sec), H.maraqDayanib(st, "oxsar.hesab", sec + 6 * 86400), H.maraqDayanib(st, "oxsar.hesab", sec + 8 * 86400)], [true, true, false]);
  H.maraqSifirla(st, "oxsar.hesab");
  assert.equal(H.maraqDayanib(st, "oxsar.hesab", sec), false);
  // Siyahı (state) sayğacı saxlayır.
  const f = path.join(tmp(), "s.json");
  fs.writeFileSync(f, JSON.stringify({ hm: { a: { n: 3, t: sec - 86400 }, b: { n: 3, t: sec - 9 * 86400 } } }));
  assert.deepEqual(Object.keys(SV.readState(f, NOW).hm), ["a"]);
  assert.deepEqual(SV.readState("/yoxdur", NOW).hm, {});
});

test("maraq: in the pick the owner's accounts come first, then similar ones; a low score is skipped for good and counted against the account; the score line is logged and kept in the entry", async () => {
  // Sıra: sahibin hesablarından 2, oxşar hesablardan 2 (hesablar növbə ilə), sonra qalanlar — baxış sayı sahibin hesabını geri salmır.
  const nm = (h, bal, sahib) => ({ id: `${h}${bal}`, bal, m: { hesab: h, ...(sahib ? { sahib: true } : {}) } });
  const pool = [nm("oxsar.a", 1000), nm("oxsar.a", 900), nm("oxsar.a", 800), nm("oxsar.b", 700), nm("oz", 10, true), nm("oz", 9, true), nm("oz", 8, true)];
  assert.deepEqual(H.sirala(pool, {}).map(c => c.id), ["oz10", "oz9", "oxsar.a1000", "oxsar.b700", "oz8", "oxsar.a900", "oxsar.a800"]);
  assert.deepEqual(H.sirala(pool.filter(c => !c.m.sahib), {}).map(c => c.id), ["oxsar.a1000", "oxsar.b700", "oxsar.a900", "oxsar.a800"]);
  // Oxunacaq hesablar: sahibin hesablarından ən azı biri həmişə dövrədədir.
  const L = [{ hesab: "oxsar.a" }, { hesab: "oxsar.b" }, { hesab: "oz1", sahib: true }, { hesab: "oxsar.c" }, { hesab: "oz2", sahib: true }];
  assert.deepEqual(H.oxunacaq(L, {}, 2).map(m => m.hesab), ["oz1", "oxsar.a"]);
  assert.deepEqual(H.oxunacaq(L, { km: { "hs:oz1": 5, "hs:oxsar.a": 5 } }, 3).map(m => m.hesab), ["oz2", "oxsar.b", "oxsar.c"]);
  assert.deepEqual(H.oxunacaq(L.filter(m => !m.sahib), {}, 2).map(m => m.hesab), ["oxsar.a", "oxsar.b"]);
  assert.deepEqual(H.oxunacaq(L.filter(m => m.sahib), {}, 2).map(m => m.hesab), ["oz1", "oz2"]);

  const file = path.join(tmp(), "h.json");
  fs.writeFileSync(file, JSON.stringify({ hesablar: [{ hesab: "oxsar.bir" }, { hesab: "oz.hesab", sahib: true }] }));
  assert.deepEqual(H.hesablar(file).list.map(m => [m.hesab, Boolean(m.sahib)]), [["oxsar.bir", false], ["oz.hesab", true]]);
  const media = { "oz.hesab": [reel("51", { view_count: 100 })], "oxsar.bir": [reel("61", { view_count: 900000 }), reel("62", { view_count: 800000 })] };
  const UZUN = "Блогер распаковывает новый смартфон Honor с выдвижной камерой и показывает, как она работает при съёмке видео и фото.";
  for (const l of Object.values(media)) for (const x of l) x.caption = UZUN;
  const logs = [], st = SV.readState("/yoxdur", NOW), sorulan = [];
  const cavab = { "51": { yox: "maraq balı cavabda yoxdur" }, "61": { yox: "maraq balı 2/5 (hədd 4) — Məhsulun reklamıdır.", maraq: 2 },
    "62": { title: "Bloger mexaniki kameralı yeni smartfonu sınaqdan keçirir", text: "t ".repeat(5), movzu: "qadcet", maraq: 5, maraqSebeb: "Qadcet kadrda aydın göstərilir." } };
  const deps = { oxu: async () => "", igHesab: async () => "17841", igMedia: async h => ({ media: media[h] || [] }), indir: async (u, f2) => { fs.writeFileSync(f2, "x"); return ""; }, yaz: () => null, olc: () => null,
    metnYaz: async c => { const k = c.link.match(/reel\/(\d+)/)[1]; sorulan.push(k); return cavab[k]; }, kadrYoxla: async () => ({ ok: true }) };
  // Gemini payı dövrədə 2 namizəddir: birinci dövrədə sahibin videosu (51) və oxşar hesabın ən çox baxılanı (61) — ikisi də keçmir.
  let x = await H.hazirla({ now: NOW, state: st, env: { FB_PAGE_TOKEN: "t" }, policy: xarici, dir: tmp(), log: s => logs.push(s), file, deps });
  assert.deepEqual([x, sorulan], [null, ["51", "61"]], logs.join(" | "));
  assert.deepEqual([st.hm["oxsar.bir"]?.n, st.hm["oz.hesab"]], [1, undefined], "maraq rəddi yalnız bala görə sayılır");
  assert.ok(logs.some(s => /ötürülür \(maraq balı 2\/5 \(hədd 4\) — Məhsulun reklamıdır\.\)/.test(s)), logs.join(" | "));
  // Növbəti dövrə: rədd olunanlar bir də sınanmır; oxşar hesabın ikinci videosu (62) keçir — bal girişdə və jurnaldadır, sayğac sıfırlanır.
  x = await H.hazirla({ now: NOW + 60e3, state: st, env: { FB_PAGE_TOKEN: "t" }, policy: xarici, dir: tmp(), log: s => logs.push(s), file, deps });
  assert.deepEqual([x.menbeVideo.url, x.maraq, x.maraq_sebeb, x.sahib, sorulan], ["https://cdn.ig.example/62.mp4", 5, "Qadcet kadrda aydın göstərilir.", undefined, ["51", "61", "62"]]);
  assert.equal(st.hm["oxsar.bir"], undefined);
  assert.ok(logs.some(s => /hesab videosu: @oxsar\.bir — 800000 baxış, mətn paylaşımdan, mövzu qadcet, maraq balı 5\/5 \(hədd 4\) — Qadcet kadrda aydın göstərilir\. → Bloger/.test(s)), logs.join(" | "));
  // Dalbadal 3 rədd almış oxşar hesab oxunmur — sahibin hesabı oxunur.
  const st2 = SV.readState("/yoxdur", NOW), l2 = [], oxunan = [];
  st2.hm = { "oxsar.bir": { n: 3, t: NOW / 1000 - 3600 } };
  await H.hazirla({ now: NOW, state: st2, env: { FB_PAGE_TOKEN: "t" }, policy: xarici, dir: tmp(), log: s => l2.push(s), file, deps: { ...deps, igMedia: async h => { oxunan.push(h); return { media: [] }; } } });
  assert.deepEqual(oxunan, ["oz.hesab"]);
  // Sahibin hesabı da dalbadal 3 rəddən sonra 7 gün oxunmur (2026-12-01: qapı hamıya eynidir, sahibin hesabı yalnız sırada öndədir).
  const st3 = SV.readState("/yoxdur", NOW), oxunan3 = [];
  st3.hm = { "oz.hesab": { n: 3, t: NOW / 1000 - 3600 } };
  await H.hazirla({ now: NOW, state: st3, env: { FB_PAGE_TOKEN: "t" }, policy: xarici, dir: tmp(), log: () => {}, file, deps: { ...deps, igMedia: async h => { oxunan3.push(h); return { media: [] }; } } });
  assert.deepEqual(oxunan3, ["oxsar.bir"]);
  assert.ok(l2.some(s => /maraq qapısından dalbadal 3 dəfə keçməyib, 7 gün oxunmur — @oxsar\.bir/.test(s)), l2.join(" | "));
});

test("düstur: Facebook takes the hesab video only while the daily limit has room to spare; TikTok takes only hot and Azerbaijan videos", async () => {
  const sec = NOW / 1000, n = k => ({ facebook: Object.fromEntries(Array.from({ length: k }, (_, i) => [`f${i}`, sec - 3600 - i * 1800])) });
  // Yer sırası (koordinator, 2026-12-06, «E»): hesab və dünya/X FB_DX_HEDD (18)-ə qədər; hesab üçün əlavə hədd − FB_HESAB_EHTIYAT (6) qalır.
  assert.equal(SV.fbNovbe(n(17), NOW, { tur: "hesab" }, {}), "", "24 saatda 17 Reels — yer var");
  assert.match(SV.fbNovbe(n(18), NOW, { tur: "hesab" }, {}), /hesab videosu — 24 saatda 18 Reels, qalan 12 yer sahib, qaynar və Azərbaycan videosuna saxlanır \(dünya\/X\/hesab həddi 18\)/);
  assert.match(SV.fbNovbe(n(24), NOW, { tur: "hesab" }, { FB_DX_HEDD: "28" }), /hesab videosu yalnız hədd artıq qalanda gedir \(24 saatda 24 Reels, hesab üçün hədd 24\)/);
  assert.equal(SV.fbNovbe(n(24), NOW, { tur: "kanal", title: "Gəncədə avtomobil aşıb" }, {}), "", "Azərbaycan hadisəsi hədd − 2-yə qədər gedir");
  assert.match(SV.fbNovbe(n(24), NOW, { tur: "x" }, {}), /dünya\/X videosu — 24 saatda 24 Reels/, "dünya/X 18-dən sonra dayanır");
  assert.equal(SV.fbNovbe(n(24), NOW, { tur: "hesab" }, { FB_DX_HEDD: "28", FB_HESAB_EHTIYAT: "0" }), "", "hədlər Variables ilə dəyişir");
  // TikTok: gündə 5 qaralama — yerini qaynar və Azərbaycan hadisəsi tutur; dünya, X və hesab videosu getmir (TIKTOK_DUSTUR=0 söndürür).
  const dir = tmp(), f = path.join(dir, "v.mp4");
  const mp4 = Buffer.alloc(4000); mp4.write("ftypisom", 4, "latin1"); mp4.write("8ulduz.az", 100, "latin1");   // öz faylımızın nişanı
  fs.writeFileSync(f, mp4);
  const sebeb = async (kind, env = {}) => {
    const res = await T.run({ videos: [{ meta: { id: `v-${kind}`, own: true, title: `Sınaq başlığı ${kind}`, kind, createdAt: new Date(NOW).toISOString() }, file: f }],
      env: { TIKTOK_CLIENT_KEY: "kkkkkkkkkk", TIKTOK_CLIENT_SECRET: "ssssssssss", ...env }, now: NOW, fetch: async () => ({ ok: false, status: 500, json: async () => ({}), text: async () => "" }), state: {}, log: () => {} }).catch(() => ({ skipped: [] }));
    return (res.skipped.find(s => s[0] === `v-${kind}`) || [])[1] || "";
  };
  for (const k of ["dunya", "x", "hesab"]) {
    assert.match(await sebeb(k), /düstur: TikTok-a yalnız qaynar və Azərbaycan hadisəsi gedir/, k);
    assert.doesNotMatch(await sebeb(k, { TIKTOK_DUSTUR: "0" }), /düstur/, k);
  }
  assert.doesNotMatch(await sebeb(""), /düstur/, "sayt xəbəri (Azərbaycan hadisəsi)");
  assert.ok(read(".github/workflows/tiktok.yml").includes("TIKTOK_DUSTUR: ${{ vars.TIKTOK_DUSTUR }}"));
  // Pəncərə jurnalı qaynar hadisəni nişanlayır (saya düşməsin).
  assert.match(read(".github/scripts/sosial-video.cjs"), /\(state\.pn \|\|= \{\}\)\[t\] = \{ n: res\.posted, tur: x\.tur \|\| "xeber", az: azPay\(x\), \.\.\.\(x\.qaynar \? \{ q: 1 \} : \{\}\)/);
});

// Sürüşən 60 dəqiqə (koordinator, 2026-12-06, «A»): düstur saat sərhədini sayırdı — saatın sonunda 3 video + gələn saatın əvvəlində 3
// video düsturdan keçirdi, nəzarətçi (paylasim-nezaret.cjs «tezlik»: bir şəbəkədə 60 dəqiqədə 5-dən çox) isə 60 dəqiqəlik fasilə qoyurdu.
test("düstur: any 60 minutes hold at most 4 — 3 at the end of an hour and 3 at the start of the next no longer pass; the controller's >5 stays the safety net", () => {
  const H11 = Date.parse("2026-12-06T11:00:00Z") / 1000;
  // 10:45, 10:50, 10:55 — üç video; saat 11:00-dan sonra.
  const pn = { [H11 - 900]: { n: ["instagram"], tur: "kanal" }, [H11 - 600]: { n: ["instagram"], tur: "xeber" }, [H11 - 300]: { n: ["instagram"], tur: "x" } };
  const at = m => (H11 + m * 60) * 1000;
  // 11:02 — son 60 dəqiqədə 3: dördüncü yer açıqdır, Azərbaycan payı saatın özündə 0/2 (saat başında Azərbaycan yenə birincidir).
  let D = SV.dustur({ pn }, at(2), {});
  assert.deepEqual([D.b.cem, D.b.az, D.dolu || false, D.sira[0]], [3, 0, false, "az"]);
  pn[H11 + 180] = { n: ["instagram"], tur: "kanal" };   // 11:03 — dördüncü
  // 11:05 — son 60 dəqiqədə 4: beşinci yox (əvvəl saatın sayı 1 idi, 11:05-də 5-ci, 11:10-da 6-cı gedirdi).
  D = SV.dustur({ pn }, at(5), {});
  assert.deepEqual([D.b.cem, D.dolu, D.sira.join(" ")], [4, true, ""]);
  assert.match(SV.teziKecid({ pn, _last: H11 + 180, v: {} }, at(10), {}), /saatın hədəfi dolub \(4\)/);
  // 11:45:01 — 10:45-dəki çıxdı: 3, yer açılır; 11:50:01 — 10:50-dəki də çıxdı.
  assert.equal(SV.dustur({ pn }, at(45) + 1000, {}).b.cem, 3);
  assert.equal(SV.dustur({ pn }, at(50) + 1000, {}).b.cem, 2);
  // İstənilən 60 dəqiqəlik pəncərədə ≤ 4: hər dəqiqə düstur yer verəndə video gedir — nəzarətçinin pəncərəsi ilə yoxla.
  const p = { ...pn };
  for (let m = 0; m < 180; m++) { const t = at(m); if (!SV.dustur({ pn: p }, t, {}).dolu) p[t / 1000] = { n: ["instagram"], tur: "kanal" }; }
  const ts = Object.keys(p).map(Number).sort((a, b) => a - b);
  for (const t of ts) assert.ok(ts.filter(u => u > t - 3600 && u <= t).length <= 4, new Date(t * 1000).toISOString());
  // SAAT_SURUSEN=0 — əvvəlki say: 11:05-də saatın özündə 1 video, yer açıqdır (3 + 3 halı).
  assert.equal(SV.dustur({ pn }, at(5), { SAAT_SURUSEN: "0" }).b.cem, 1);
  // Hər iki hesabda dərc vaxtının sürüşməsinə bir video güzəşt. 24 saatlıq hədd yalnız Facebook Reels üçündür.
  const { HEDD } = require("../.github/scripts/paylasim-nezaret.cjs");
  assert.equal(HEDD.saatda.instagram,5);
  assert.equal(HEDD.saatda.facebook, 5);
  assert.equal(HEDD.fbReels24, 30);
});

// Eyni klip (sahib, 2026-12-11 — nəzarətçi: «eyni video 191 dəqiqə arayla (3/3 kadr eyni)», Kiyevdə partlayış): paylaşmadan əvvəl hazır
// videonun kadr izi nəzarətçinin üsulu ilə son 24 saatın videoları və nəzarətçinin keşi ilə tutuşdurulur; eynidirsə yalnız bu video getmir.
test("kadrTekrar: the same clip as a video posted in the last 24 hours (or in the watchdog's cache) is not posted; a different clip, an old one or no fingerprint passes", () => {
  const dir = tmp(), h = ["0f0f0f0f0f0f0f0f", "00ff00ff00ff00ff", "f0f0f0f0f0f0f0f0"], diger = ["123456789abcdef0", "fedcba9876543210", "0123456789abcdef"];
  const sec = NOW / 1000, iz = hh => () => ({ dur: 30, h: hh });
  const st = { ki: { a: { t: sec - 191 * 60, title: "Kiyevdə avtomobil partladıldı", dur: 30, h } } };
  let r = SV.kadrTekrar(dir, st, NOW, {}, { log: () => {}, iz: iz(h) });
  assert.match(r.eyni, /^eyni klip 191 dəq əvvəl paylaşılıb \(«Kiyevdə avtomobil partladıldı», 3\/3 kadr eyni\)$/);
  assert.equal(SV.kadrTekrar(dir, st, NOW, {}, { log: () => {}, iz: iz(diger) }).eyni, undefined, "başqa klip");
  assert.equal(SV.kadrTekrar(dir, { ki: { a: { ...st.ki.a, t: sec - 25 * 3600 } } }, NOW, {}, { log: () => {}, iz: iz(h) }).eyni, undefined, "24 saatdan köhnə");
  assert.equal(SV.kadrTekrar(dir, st, NOW, { KADR_TEKRAR: "0" }, { log: () => {}, iz: iz(h) }), null, "söndürülür");
  assert.equal(SV.kadrTekrar(dir, st, NOW, {}, { log: () => {}, iz: () => null }), null, "iz alınmasa paylaşım dayanmır");
  const kes = path.join(dir, "iz.json");
  fs.writeFileSync(kes, JSON.stringify({ "18000000001": { dur: 30, h } }));
  assert.match(SV.kadrTekrar(dir, {}, NOW, { NEZARET_KES: kes }, { log: () => {}, iz: iz(h) }).eyni, /^eyni klip Instagram-da artıq var \(media 18000000001, 3\/3 kadr eyni\)$/);
  const wf = read(".github/workflows/sosial-video.yml"), js = read(".github/scripts/sosial-video.cjs");
  assert.ok(wf.indexOf("- name: Nəzarətçinin kadr izləri") < wf.indexOf("- name: Paylaş\n"), "keş paylaşmadan əvvəl bərpa olunur");
  assert.ok(js.includes("if (res.posted.length && ki?.iz) (state.ki ||= {})[x.id] = { t, title: S.clean(x.title).slice(0, 160), dur: ki.iz.dur, h: ki.iz.h };"), "gedən videonun izi yazılır");
});

// Saatın zəmanəti (sahib, 2026-12-10: «saatda 3-4 video … Qayda odur ki, bunlar hesablara getməlidir. Necəsini sən tap»).
test("zəmanət: an hour behind (< 3 in the last 60 minutes) widens the search — Azerbaijan 180 min, world/X 720 min, X 40 a day every 20 min, hesab every 45 min; at 3 the normal limits come back; the gates do not change", async () => {
  const Z = SV.zemanet(saat(["kanal"]), NOW, {});
  assert.equal(Z.b.cem, 1);
  assert.deepEqual(["AZ_YAS_DEQ", "DX_YAS_DEQ", "X_GUNDE", "X_ARA_MIN", "DUNYA_GUNDE", "DUNYA_ARA_MIN", "HESAB_GUNDE", "HESAB_ARA_MIN"].map(k => Z.env[k]),
    ["180", "720", "40", "20", "30", "20", "16", "45"]);
  assert.match(Z.izah, /saatın zəmanəti — son 60 dəqiqədə Instagram-a 1 video \(hədəf ən az 3\)/);
  assert.equal(SV.zemanet(saat(["kanal", "x", "xeber"]), NOW, {}), null, "3 video — adi həddlər");
  for (const env of [{ ZEMANET: "0" }, { VIDEO_DUSTUR: "0" }, { VIDEO_TEZE: "0" }, { VIDEO_SAAT_MIN: "0" }]) assert.equal(SV.zemanet(saat([]), NOW, env), null, JSON.stringify(env));
  // Variables-dakı daha geniş dəyər daraldılmır; təzəlikdə 0 (hədd yoxdur) həddə çevrilmir; hədəf saatın 4-dən çox ola bilməz.
  const g = SV.zemanet(saat([]), NOW, { AZ_YAS_DEQ: "300", DX_YAS_DEQ: "0", X_GUNDE: "60", X_ARA_MIN: "5", HESAB_ARA_MIN: "30" }).env;
  assert.deepEqual([g.AZ_YAS_DEQ, g.DX_YAS_DEQ, g.X_GUNDE, g.X_ARA_MIN, g.HESAB_ARA_MIN], ["300", "0", "60", "5", "30"]);
  assert.equal(SV.zemanet(saat(["kanal", "x", "xeber"]), NOW, { VIDEO_SAAT_MIN: "9" }).min, 4);
  // Modullar genişlənmiş env-i oxuyur: X-in 24 saatlıq həddi 12-də dayanmır, kanalın təzəliyi 180 dəqiqədir.
  const VD = require("../.github/scripts/video-dunya.cjs"), VK = require("../.github/scripts/video-kanal.cjs");
  const xv = Object.fromEntries(Array.from({ length: 13 }, (_, i) => [`x${i}`, NOW / 1000 - 3 * 3600 - i * 60]));
  assert.match(VD.xDue({ xv }, NOW, VD.xOptions({})), /24 saatda 13 X videosu \(hədd 12\)/);
  assert.equal(VD.xDue({ xv }, NOW, VD.xOptions(Z.env)), "");
  assert.equal(VK.options(Z.env).instagram.azDeq, 180);
  assert.equal(VK.options({}).instagram.azDeq, 30);
  assert.equal(H.due({ hv: { a: NOW / 1000 - 50 * 60 } }, NOW, H.options(Z.env)), "", "hesab videosu 45 dəqiqədən sonra");
  assert.match(H.due({ hv: { a: NOW / 1000 - 50 * 60 } }, NOW, H.options({})), /ara 180 dəq/);

  // Seçim: geridə qalan saatda namizəd yolları genişlənmiş env alır, saat 3 olanda adi env.
  const dir = tmp(), old = process.env.GITHUB_OUTPUT;
  process.env.GITHUB_OUTPUT = path.join(dir, "out.txt");
  try {
    const envs = {}, logs = [];
    const args = novler => {
      const st = SV.readState("/yoxdur", NOW); Object.assign(st.pn, saat(novler).pn);
      const stub = ad => async a => { envs[ad] = a.env; return null; };
      return { articles: [], env: { VIDEO_ACAR: "1", MARAQLI_VIDEO: "0", SAHIB_NOVBE: "0" }, now: NOW, state: st, fetch: async () => ({ ok: false }), cats: [], dir, log: s => logs.push(s),
        kanal: stub("kanal"), xvideo: stub("x"), dunya: stub("dunya"), hesab: stub("hesab") };
    };
    await SV.sec(args(["kanal"]));
    assert.deepEqual([envs.kanal.AZ_YAS_DEQ, envs.x.X_GUNDE, envs.hesab.HESAB_ARA_MIN], ["180", "40", "45"]);
    assert.ok(logs.some(s => /^video: saatın zəmanəti — son 60 dəqiqədə Instagram-a 1 video/.test(s)), logs.join(" | "));
    for (const k of Object.keys(envs)) delete envs[k];
    logs.length = 0;
    await SV.sec(args(["kanal", "x", "xeber"]));
    assert.equal(envs.kanal.AZ_YAS_DEQ, undefined, "saatda 3 video — adi həddlər");
    assert.ok(!logs.some(s => /saatın zəmanəti/.test(s)));
  } finally { if (old === undefined) delete process.env.GITHUB_OUTPUT; else process.env.GITHUB_OUTPUT = old; }
});
