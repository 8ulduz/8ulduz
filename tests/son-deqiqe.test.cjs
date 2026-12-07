// «Son dəqiqə» kartı (.github/scripts/son-deqiqe.cjs, sahib 2026-11-30: «1-2 dəqiqəyə verilməlidir»): seçim, spam qoruması, paylaşım,
// link postları ilə təkrar olmaması və xəbər işindəki döngü.
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("node:fs"), path = require("node:path");
const SD = require("../.github/scripts/son-deqiqe.cjs");
const root = path.join(__dirname, "..");

const NOW = Date.parse("2026-11-30T11:50:00Z");   // Bakı 15:50
let seq = 0;
const hex = () => (++seq).toString(16).padStart(16, "a");
const SAYTLAR = ["Report", "APA", "Oxu.az", "Qafqazinfo", "Baku.ws", "Axar.az", "Publika.az", "Metbuat"];
// n fərqli saytın yazdığı xəbər: ilk mənbə dəq əvvəl, qalanları hər dəqiqə bir.
function xeber(title, { n = 6, deq = 12, category = "cemiyyet", summary = "Hadisə yerinə təcili yardım və polis əməkdaşları cəlb olunub. Araşdırma aparılır.", imageUrl = "https://report.az/s.jpg" } = {}) {
  const t0 = NOW - deq * 60e3;
  return { id: hex(), title, summary, category, lang: "az", source: SAYTLAR[0], sourceUrl: "https://report.az/x", imageUrl, publishedAt: new Date(t0).toISOString(),
    alts: SAYTLAR.slice(1, n).map((source, i) => ({ source, title, sourceUrl: `https://s${i}.az/x`, publishedAt: new Date(t0 + (i + 1) * 60e3).toISOString() })) };
}
const o = (env = {}) => SD.ayarlar(env);
const bos = () => SD.oxuVeziyyet({}, NOW);

test("son-dəqiqə: one site is enough (owner 2026-12-01); a card goes to Telegram, the story and the Facebook feed unless a real video is coming", () => {
  const a = xeber("Yevlaxda avtobus yük maşını ilə toqquşub, xəsarət alanlar var");
  const s = SD.secim([a, xeber("Bakıda yeni park açılıb", { n: 7, summary: "Parkda uşaqlar üçün meydança və velosiped yolu var." })], NOW, bos(), o());
  assert.equal(s.post.a.id, a.id); assert.equal(s.post.nov, "qeza");
  assert.deepEqual(s.post.nets, ["telegram", "hekaye", "facebook"], "FB həddi 1 sayt; lentdə 10% payı paylaşanda yoxlanır");
  assert.equal(s.post.say, 6); assert.equal(s.post.bal, 10, "6 sayt + ağır (xəsarət) 3 + Azərbaycan 1");
  const tek = SD.secim([xeber("Bakıda binada yanğın baş verib, bir nəfər xəsarət alıb", { n: 1 })], NOW, bos(), o());
  assert.ok(tek.post, "tək saytlı ağır hadisə kartdır"); assert.equal(tek.post.say, 1); assert.equal(tek.post.bal, 5);
  assert.deepEqual(SD.secim([xeber("Yevlaxda iki avtobus toqquşub - VİDEO", { n: 8 })], NOW, bos(), o()).post.nets, ["telegram", "hekaye"], "videolu mənbə: real kadrlı video lentə gedəcək, kart yox");
});

test("son-dəqiqə: a plain one-site story, an old signal, official events, the President section, ads, forecasts, previews and foreign politics are not cards", () => {
  const yox = (a, why) => assert.ok(!SD.secim([a], NOW, bos(), o()).post, why);
  yox(xeber("Çempionunun mülkü yandı", { n: 1, summary: "Mülk tamamilə yanıb. Yanğının səbəbi araşdırılır." }), "tək sayt, ağır deyil: bal 2 < 3");
  yox(xeber("Yevlaxda iki avtomobil toqquşub", { deq: 60 }), "siqnal 15 dəqiqədən köhnə");
  yox(xeber("Nazir Yevlaxda sərgi ilə tanış olub, forum keçirilib"), "rəsmi tədbir");
  yox(xeber("Bakıda qəza olub", { category: "prezident" }), "Prezident bölməsi");
  yox(xeber("Avtomobil yanğını sığortasına endirim kampaniyası başladı"), "reklam");
  yox(xeber("Sabahın havası: leysan və sel gözlənilir"), "proqnoz");
  yox(xeber("Leysan, şimşək, qar - Azərbaycanda hava pisləşəcək"), "proqnoz (gələcək zaman)");
  yox(xeber("FHN havaların soyuması ilə əlaqədar yanğın təhlükəsizliyinə dair müraciət edib - VİDEO", { n: 8 }), "müraciət hadisə deyil (2026-12-01 10:03 kartı)");
  yox(xeber("“Əlbəttə, hərbçi!” – Bir ömrün ən doğru seçimi", { n: 1 }), "ordu oçerki hadisə deyil, şüar ad deyil (2026-12-01 12:52 kartı)");
  assert.equal(SD.vacib("Sərhəddə atəş açılıb, hərbçimiz şəhid olub"), "ordu", "ordu hadisəsi qalır");
  yox(xeber("“Qarabağ” bu gün “Sabah”a qarşı oynayacaq"), "oyun anonsu");
  yox(xeber("Qaraheybət faciəsindən 5 il ötür"), "ildönümü");
  yox(xeber("Ukrayna Rusiyanın neft obyektini vurub, yanğın baş verib"), "xarici müharibə");
  yox(xeber("Donetskdə hücumlar: Ölən və yaralananlar var"), "xarici şəhər");
  yox(xeber("“Mançester Siti” “Arsenal”la heç-heçə etdi"), "xarici futbol");
  yox(xeber("Yevlaxda qəzada xəsarət alan 17 nəfərin adı - YENİLƏNDİ"), "davam xəbəri (böyük İ ilə)");
  yox(xeber("Ağır qəza baş verdi - 10 nəfər yaralandı", { summary: "Türkiyənin Elazığ vilayətində baş verən yol qəzasında 10 nəfər xəsarət alıb. Mikroavtobusla minik avtomobili toqquşub." }), "xarici hadisə (ölkə xülasədə)");
  assert.equal(SD.secim([xeber("Meksikada güclü zəlzələ baş verdi")], NOW, bos(), o()).post.nov, "felaket", "xaricdə təbii fəlakət olar");
  assert.equal(SD.secim([xeber("“Qarabağ” “Sumqayıt”ı məğlub edib")], NOW, bos(), o()).post.nov, "yerli_idman", "idman nəticəsi olar");
  assert.equal(SD.secim([xeber("Tanınmış aktyor vəfat edib")], NOW, bos(), o()).post.nov, "taninmis");
  assert.match(SD.secim([xeber("Bakıda qəza olub")], NOW, bos(), o({ SON_DEQIQE: "0" })).yox, /söndürülüb/);
});

test("son-dəqiqə: one card per event; caps hold and near them only the most important goes (second card of an hour, night, the day's pace, half the day, Telegram)", () => {
  const a = xeber("Kürdəmirdə qaz partlayışı evi külə döndərdi"), st = bos();
  const s = SD.secim([a], NOW, st, o());
  st.posts.push({ t: NOW - 30 * 60e3, id: a.id, topic: null, yer: SD.yer(s.post.title), nov: s.post.nov });
  assert.ok(!SD.secim([xeber("Kürdəmirdə evdə partlayış olub, iki ailə küçədə qalıb")], NOW, st, o()).post, "eyni yer, eyni növ, 3 saat");
  const ids = bos(); ids.ids[a.id] = NOW - 60e3;
  assert.ok(!SD.secim([a], NOW, ids, o()).post);
  const adi = () => xeber("Lənkəranda iki avtomobil toqquşub", { n: 2, summary: "Hadisə yerinə polis əməkdaşları gəlib. Araşdırma aparılır." });   // bal 3
  const boyuk = () => xeber("Lənkəranda avtobus aşıb, ölənlər var", { n: 7 });   // bal 10
  const gap = bos(); gap.posts.push({ t: NOW - 5 * 60e3, id: "x" });
  assert.match(SD.secim([adi()], NOW, gap, o()).yox, /son kart 5 dəq əvvəl/);
  const bir = bos(); bir.posts.push({ t: NOW - 20 * 60e3, id: "x" });
  assert.match(SD.secim([adi()], NOW, bir, o()).yox, /bu saat kart var — yalnız ən vacib \(bal 3 < 7\)/);
  assert.ok(SD.secim([boyuk()], NOW, bir, o()).post, "saatın 2-ci kartı: vacib hadisə");
  const hour = bos(); for (let i = 1; i <= 3; i++) hour.posts.push({ t: NOW - i * 15 * 60e3, id: "h" + i });
  assert.match(SD.secim([boyuk()], NOW, hour, o()).yox, /saatlıq hədd/);
  const gece = Date.parse("2026-11-30T23:00:00Z"), kay = x => ({ ...x, publishedAt: new Date(Date.parse(x.publishedAt) + gece - NOW).toISOString(), alts: x.alts.map(y => ({ ...y, publishedAt: new Date(Date.parse(y.publishedAt) + gece - NOW).toISOString() })) });
  const gx = kay(adi());
  assert.match(SD.secim([gx], gece, SD.oxuVeziyyet({}, gece), o()).yox, /gecə — yalnız ən vacib/, "Bakı 03:00");
  const temp = bos(); temp.gun["2026-11-30"] = { post: 8 };
  assert.match(SD.secim([adi()], NOW, temp, o()).yox, /günün tempi \(8\/7 saat 15:00-da\)/, "15:00-da büdcə 12-nin 7-si (07–23 bərabər)");
  assert.ok(SD.secim([boyuk()], NOW, temp, o()).post, "tempodan qabağa çox vacib (bal ≥ 9) keçir");
  const day = bos(); day.gun["2026-11-30"] = { post: 12 };
  assert.match(SD.secim([boyuk()], NOW, day, o()).yox, /gündəlik hədd/);
  const tg = bos(); tg.gun["2026-11-30"] = { post: 2, telegram: 2 };
  assert.deepEqual(SD.secim([adi()], NOW, tg, o()).post.nets, ["hekaye", "facebook"], "Telegram-ın 3-cü kartından sonra yalnız vacib");
  const tg5 = bos(); tg5.gun["2026-11-30"] = { post: 2, telegram: 5 };
  assert.deepEqual(SD.secim([boyuk()], NOW, tg5, o()).post.nets, ["hekaye", "facebook"], "Telegram gündə 5");
});

test("son-dəqiqə: a card whose story leaves the site (editorial removal, dead source link, the rule now rejects it) is deleted from Telegram, Facebook and the story once", async () => {
  const p = { t: NOW - 600e3, id: "aaaaaaaaaaaaaaa1", ids: ["aaaaaaaaaaaaaaa1", "aaaaaaaaaaaaaaa2"], urls: ["https://report.az/x"], title: "Bakıda yanğın", a: { title: "Bakıda yanğın", summary: "" }, tg: { chat: -1, msg: 7 }, fb: "1_2", igId: "M9" };
  assert.equal(SD.silinmeli(p, { removed: { k: { ids: ["aaaaaaaaaaaaaaa2"] } } }, () => false), "redaksiya xəbəri saytdan çıxarıb");
  assert.equal(SD.silinmeli(p, { dead: ["https://report.az/x"] }, () => false), "mənbədə xəbər silinib (ölü keçid)");
  assert.equal(SD.silinmeli(p, {}, x => x.title === "Bakıda yanğın"), "saytın qaydası indi rədd edir");
  assert.equal(SD.silinmeli(p, { removed: {}, dead: [] }, () => false), "");
  const calls = [], f = async (u, init = {}) => { calls.push({ u: String(u), m: init.method || "GET" }); return { ok: true, status: 200, json: async () => (String(u).includes("fields=access_token") ? { access_token: "P" } : String(u).includes("deleteMessage") ? { ok: true } : { success: true }) }; };
  const logs = [];
  const r = await SD.gonder({ articles: [], now: NOW, state: { posts: [p] }, lent: { removed: { k: { ids: ["aaaaaaaaaaaaaaa1"] } } }, env: ENV, f, log: s => logs.push(s), renderFn: async x => x.map(() => Buffer.from("j")) });
  assert.match(logs.join("\n"), /son-dəqiqə: SİLİNDİ — Bakıda yanğın: redaksiya xəbəri saytdan çıxarıb → telegram ✓ · facebook ✓ · instagram hekayə ✓/);
  assert.ok(calls.some(c => c.u.includes("deleteMessage")) && calls.filter(c => c.m === "DELETE").length === 2);
  assert.equal(r.state.posts[0].silindi.sebeb, "redaksiya xəbəri saytdan çıxarıb"); assert.equal(r.state.gun["2026-11-30"].silindi, 1);
  const logs2 = [];
  await SD.gonder({ articles: [], now: NOW, state: r.state, lent: { removed: { k: { ids: ["aaaaaaaaaaaaaaa1"] } } }, env: ENV, f, log: s => logs2.push(s), renderFn: async x => x.map(() => Buffer.from("j")) });
  assert.ok(!logs2.join("\n").includes("SİLİNDİ"), "bir dəfə");
});

test("son-dəqiqə: the news job's check prints the candidate and, once, «sil:<id>» when that story is removed from the site", () => {
  const os = require("node:os"), { spawnSync } = require("node:child_process");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "sd-")), lent = path.join(dir, "l.json"), mem = path.join(dir, "m.json");
  const now = Date.now(), t0 = now - 8 * 60e3, title = "Yevlaxda iki avtobus toqquşub, xəsarət alanlar var";
  const a = { id: "abcdefabcdef0001", title, summary: "Hadisə yerinə təcili yardım cəlb olunub. Araşdırma aparılır.", category: "cemiyyet", lang: "az", source: "Report", sourceUrl: "https://report.az/y", publishedAt: new Date(t0).toISOString(), alts: [] };
  const run = () => spawnSync(process.execPath, [path.join(root, ".github/scripts/son-deqiqe.cjs"), "yoxla", lent, mem], { encoding: "utf8" }).stdout;
  fs.writeFileSync(lent, JSON.stringify({ articles: [a] }));
  const h = new Date(now + 4 * 3600e3).getUTCHours();
  if (h < 7) return;   // gecə yalnız ən vacib (bal ≥ 7) — bu tək saytlı nümunə gündüz yoxlanır
  assert.equal(run(), a.id); assert.equal(run(), "", "30 dəqiqə təkrar yoxdur");
  fs.writeFileSync(lent, JSON.stringify({ articles: [], removed: { k: { ids: [a.id], urls: [] } } }));
  assert.equal(run(), `sil:${a.id}`); assert.equal(run(), "", "silmə bir dəfə");
});

test("son-dəqiqə: the card shows the site’s title, the fullest whole-sentence summary and our logo, no source line; no scene photo for deaths and injuries, a portrait for an obituary", () => {
  const a = xeber("Sumqayıtda avtobusda yanğın başlayıb"), b = xeber("Ağsuda qəza olub, ölən var");
  const post = x => ({ t: NOW, a: x, title: x.title, sum: SD.xulase(x), say: 6, an: { siqnal: NOW }, nets: [] });
  const h1 = SD.kartHtml(post(a), "hekaye"), h2 = SD.kartHtml(post(b), "lent");
  assert.ok(h1.includes("SON DƏQİQƏ") && h1.includes("Sumqayıtda avtobusda yanğın başlayıb") && h1.includes("Hadisə yerinə təcili yardım"));
  assert.ok(h1.includes("https://img.8ulduz.az/?url=https%3A%2F%2Freport.az%2Fs.jpg&amp;w=960&amp;we&amp;output=webp&amp;q=70"), "şəkil öz keşimizdən");
  assert.ok(!h1.includes("Mənbələr") && !h1.includes("Report"), "sahib 2026-11-29: kartda mənbə/kredit sətri yoxdur");
  assert.ok(!h2.includes("<img class=\"pic\""), "ölüm/yaralanma xəbərində hadisə yerinin şəkli yoxdur");
  const nek = xeber("Xalq artisti vəfat etdi", { summary: "Tanınmış müğənni uzun sürən xəstəlikdən sonra dünyasını dəyişib. Ölümü ailəsini sarsıdıb." });
  assert.ok(SD.kartHtml({ ...post(nek), sum: nek.summary, nov: "taninmis" }, "lent").includes("<img class=\"pic\""), "nekroloq: portret olar (koordinator 2026-12-01)");
  assert.ok(!SD.kartHtml({ ...post(nek), sum: nek.summary, nov: "qeza" }, "lent").includes("<img class=\"pic\""), "eyni mətn qəzadırsa — şəkil yox");
  // Xülasə: tək söz yox; qrupun ən dolğun tam cümləsi; heç biri yoxdursa sətir yoxdur.
  const tek = { ...xeber("Vaqif Şıxəliyev vəfat etdi"), summary: "Müğənni." };
  assert.equal(SD.xulase(tek), "", "tək söz xülasə deyil");
  assert.equal(SD.xulase(tek, [{ ...tek, summary: "Tanınmış müğənni Vaqif Şıxəliyev uzun sürən xəstəlikdən sonra vəfat edib. Moderator.az xəbər verir ki, dəfn sabah olacaq." }]),
    "Tanınmış müğənni Vaqif Şıxəliyev uzun sürən xəstəlikdən sonra vəfat edib.", "qrupun digər xəbərinin tam cümləsi, istinad cümləsi yox");
  assert.ok(!SD.kartHtml({ ...post(tek), sum: SD.xulase(tek) }, "lent").includes("class=\"sum\""), "xülasəsiz kartda boş sətir yoxdur");
  assert.ok(h1.includes("data:image/png;base64,"), "loqo (assets/logo-kicik.png) kartın içindədir");
  assert.ok(h1.includes("font-variant-ligatures:none") && h1.includes(`"liga" 0,"clig" 0`), "«fi» liqaturası yoxdur (i-nin nöqtəsi itirdi)");
  const tg = SD.metn(post(a), "telegram"), fb = SD.metn(post(a), "facebook");
  assert.match(tg, new RegExp(`https://www\\.8ulduz\\.az/${a.id}\\?h=\\d{8}`)); assert.match(fb, /facebook\.com\/8ulduz\.az/);
});

// sekil: şəkil qapısının cavabı (Decision, input type "image") — { usaq, cilpaq }, null — cavab yoxdur.
function fakeNet({ sekil = { usaq: 0.05, cilpaq: 0.04 } } = {}) {
  const calls = [], res = body => ({ ok: true, status: 200, json: async () => body, text: async () => JSON.stringify(body) });
  const f = async (u, init = {}) => {
    calls.push({ u: String(u), init }); const s = String(u);
    if (s.includes("/v1beta/decisions") && String(init.body || "").includes('"type":"image"')) {
      if (!sekil) return { ok: false, status: 503, json: async () => ({ error: { message: "unavailable" } }) };
      return res({ answers: { usaq: { noul: sekil.usaq }, cilpaq: { noul: sekil.cilpaq }, ...(typeof sekil.usaq_var === "number" ? { usaq_var: { noul: sekil.usaq_var } } : {}) } });
    }
    if (s.includes("/v1beta/decisions")) return res({ answers: { hadise: { noul: 0.95 }, deyil: { noul: 0.1 } } });
    if (s.includes("/posts?fields=id")) return res({ data: Array.from({ length: 60 }, (_, i) => ({ id: "p" + i })) });   // lentin 24 saatı: 60 post
    if (s.includes("sendPhoto")) return res({ ok: true, result: { message_id: 9, date: Math.floor((NOW + 20000) / 1000), chat: { id: -1, username: "sekkizulduz_az" } } });
    if (s.includes("fields=access_token")) return res({ access_token: "PAGE", instagram_business_account: { id: "IG1" } });
    if (s.includes("/photos")) return res({ id: "PH", post_id: "1_2" });
    if (s.includes("fields=images")) return res({ images: [{ width: 1080, source: "https://scontent.fbcdn.net/b.jpg" }] });
    if (s.includes("content_publishing_limit")) return res({ data: [{ quota_usage: 50, config: { quota_total: 100 } }] });
    if (s.includes("/media_publish")) return res({ id: "M9" });
    if (s.includes("/media")) return res({ id: "C1" });
    if (s.includes("fields=status_code")) return res({ status_code: "FINISHED" });
    return res({});
  };
  return { f, calls };
}
const ENV = { TELEGRAM_BOT_TOKEN: "TGSECRET", FB_PAGE_ID: "1", FB_PAGE_TOKEN: "FBSECRET", GEMINI_API_KEY: "GKEY" };

test("son-dəqiqə: posting logs the delay from when the site showed it, the Instagram card budget is shared with traffic, link posts are marked", async () => {
  const a = xeber("Yevlaxda avtobus yük maşını ilə toqquşub, xəsarət alanlar var", { n: 8 }), { f, calls } = fakeNet(), logs = [];
  let clock = NOW + 20000;
  const r = await SD.gonder({ articles: [a], now: NOW, gordu: NOW - 5000, state: {}, env: ENV, f, log: s => logs.push(s), renderFn: async p => p.map(() => Buffer.from("j")), nowFn: () => (clock += 1000) });
  const log = logs.join("\n");
  assert.ok(!/TGSECRET|FBSECRET/.test(log));
  assert.match(log, /son-dəqiqə: 15:50 Yevlaxda avtobus .* \(8 sayt, siqnal 15:38\) → telegram ✓ 25 s · instagram hekayə ✓ \d+ s · facebook ✓ \d+ s/);
  assert.equal(calls.find(c => c.u.includes("sendPhoto")).init.body.get("disable_notification"), null, "gündüz bildirişlə");
  assert.deepEqual(r.state.gun["2026-11-30"], { post: 1, telegram: 1, facebook: 1, hekaye: 1 });
  assert.equal(r.state.posts[0].fb, "1_2"); assert.ok(r.state.posts[0].ig);
  // Instagram ortaq sayğacı: tıxacın 36 kartı varsa hekayə getmir.
  const tix = { gecikme: Array.from({ length: 36 }, () => ({ t: NOW - 3600e3, net: "instagram hekayə", s: 20 })) }, logs2 = [];
  await SD.gonder({ articles: [xeber("Lənkəranda iki avtomobil toqquşub")], now: NOW, state: {}, tixacState: tix, env: ENV, f: fakeNet().f, log: s => logs2.push(s), renderFn: async p => p.map(() => Buffer.from("j")) });
  assert.match(logs2.join("\n"), /instagram hekayə — kartlar 24 saatda 36\/36 \(videolara yer\)/);
  // Lentdə kartların payı (tıxac + son dəqiqə) 10%-dən az: lentdə 60 post, 6 kart artıq var → 7/61 ≥ 10% — Facebook-a getmir.
  const tixFb = { gecikme: Array.from({ length: 6 }, () => ({ t: NOW - 3600e3, net: "facebook", s: 10 })) }, logs3 = [];
  await SD.gonder({ articles: [xeber("Lənkəranda iki avtobus toqquşub", { n: 8 })], now: NOW, state: {}, tixacState: tixFb, env: ENV, f: fakeNet().f, log: s => logs3.push(s), renderFn: async p => p.map(() => Buffer.from("j")), nowFn: () => NOW });
  assert.match(logs3.join("\n"), /facebook — lentdə kart payı: 7\/61 \(10%-dən az olmalıdır\)/);
  // social.yml: kartın xəbəri link postlarının yaddaşına yazılır.
  const m = SD.socialIsaret({ facebook: { old: 1 } }, r.state, NOW + 60e3);
  assert.ok(m.social.facebook[a.id] && m.social.telegram[a.id] && m.social.instagram[a.id] && m.social.facebook.old);
  assert.ok(Object.keys(m.social.facebook).some(k => k.startsWith("t:")), "başlıq açarı da");
  assert.equal(SD.socialIsaret({}, { posts: [{ t: NOW, ids: ["z"] }] }, NOW).n, 0, "heç yerə getməmiş kart link postunu saxlamır");
});

test("son-dəqiqə: night cards go silently on Telegram, a failing card never throws", async () => {
  const night = Date.parse("2026-11-30T21:00:00Z"), a = { ...xeber("Bakıda binada yanğın baş verib"), publishedAt: new Date(night - 10 * 60e3).toISOString() };
  a.alts = a.alts.map((x, i) => ({ ...x, publishedAt: new Date(night - (9 - i) * 60e3).toISOString() }));
  const { f, calls } = fakeNet();
  await SD.gonder({ articles: [a], now: night, state: {}, env: ENV, f, log: () => {}, renderFn: async p => p.map(() => Buffer.from("j")) });
  assert.equal(calls.find(c => c.u.includes("sendPhoto")).init.body.get("disable_notification"), "true", "Bakı 01:00 — səssiz");
  const logs = [];
  const r = await SD.gonder({ articles: [xeber("Lənkəranda iki avtomobil toqquşub")], now: NOW, state: {}, env: ENV, f, log: s => logs.push(s), renderFn: async () => { throw new Error("Chrome yoxdur"); } });
  assert.match(logs.join("\n"), /kart alınmadı: Chrome yoxdur/); assert.equal(r.state.posts.length, 1, "hadisə yaddaşdadır — təkrar cəhd yoxdur");
});

test("son-dəqiqə: the news job checks its own local file every 20 s without network and dispatches; the workflow keeps state on its own branch", () => {
  const sh = fs.readFileSync(path.join(root, ".github/scripts/pipeline.sh"), "utf8");
  const loop = sh.slice(sh.indexOf("son_deqiqe_loop() {"), sh.indexOf("\n}\n", sh.indexOf("son_deqiqe_loop() {")));
  assert.ok(loop.includes('son-deqiqe.cjs" yoxla "$lent" "$mem"') && loop.includes('lent="$WORK/data/latest.az.json"') && loop.includes("sleep 20"));
  assert.ok(loop.includes("gh_t workflow run son-deqiqe.yml") && !/curl |wget /.test(loop), "yalnız dispatch");
  assert.ok(sh.includes("son_deqiqe_loop &\nSONDEQIQE_PID=$!") && sh.includes('kill "$SONDEQIQE_PID"'));
  const run = sh.slice(sh.indexOf("while :; do\n  began=$SECONDS"), sh.indexOf("ran=$((SECONDS - START))"));
  assert.ok(!run.includes("son-deqiqe"), "sürətli dövrədə yoxdur (qırmızı xətt 1)");
  const y = fs.readFileSync(path.join(root, ".github/workflows/son-deqiqe.yml"), "utf8");
  assert.ok(y.includes("workflow_dispatch:") && y.includes("git push -q --force \"$URL\" HEAD:refs/heads/son-deqiqe") && !/refs\/heads\/main\b(?!')/.test(y.replace("github.ref == 'refs/heads/main'", "")));
  assert.ok(y.includes("SON_DEQIQE: ${{ vars.SON_DEQIQE }}") && y.includes("continue-on-error: true") && y.includes("assets/logo-kicik.png"));
  assert.ok(y.indexOf("Chrome-u isit") < y.indexOf("actions/checkout"));
  assert.ok(y.includes("git ls-remote --exit-code origin refs/heads/son-deqiqe"), "budağın yoxluğu tam adla (2026-11-30: «--heads son-deqiqe» claude/son-deqiqe budağını da tapırdı)");
  const so = fs.readFileSync(path.join(root, ".github/workflows/social.yml"), "utf8");
  assert.ok(so.indexOf("son-deqiqe.cjs social-isaret .social/posted.json") > so.indexOf("cache/restore") && so.indexOf("son-deqiqe.cjs social-isaret") < so.indexOf("- name: Paylaş\n"), "link postlarından əvvəl");
  const src = fs.readFileSync(path.join(root, ".github/scripts/son-deqiqe.cjs"), "utf8").replace(/^\/\/.*$/gm, "");
  assert.ok(!/ffmpeg/i.test(src) && src.includes("gemini-decision-1"), "ffmpeg yoxdur; dil modeli yalnız semantik qapıda (Decision API)");
});

test("son-dəqiqə: a card needs a concrete subject (name, place, body); if the summary is missing it comes from the source page (no Gemini); a foreign story found there is dropped", async () => {
  for (const t of ["Vaqif Şıxəliyev vəfat etdi", "Ağsuda qəza olub, ölən var", "FHN müraciət edib", "“Qarabağ” “Sumqayıt”ı məğlub edib", "Lənkəranda ağır qəza - Avtomobil hasara çırpılıb"]) assert.ok(SD.subyekt(t), t);
  for (const t of ["İkiqat olimpiya çempionu öldü", "Tanınmış aktyor vəfat edib", "Ağır qəza baş verdi - 10 nəfər yaralandı - Ölən var"]) assert.ok(!SD.subyekt(t), t);
  const baslig = (summary = "") => ({ ...xeber("İkiqat olimpiya çempionu öldü", { n: 1 }), summary });
  const sehife = d => async (u, i) => (String(u).startsWith("https://report.az/") ? { ok: true, text: async () => `<meta property="og:description" content="${d}">` } : fakeNet().f(u, i));
  const run = async (a, f) => { const logs = []; const r = await SD.gonder({ articles: [a], now: NOW, state: {}, env: ENV, f, log: s => logs.push(s), renderFn: async p => p.map(() => Buffer.from("j")), nowFn: () => NOW }); return { r, log: logs.join("\n") }; };
  const xarici = await run(baslig(), sehife("Publika.az xəbər verir ki, 1988-ci ildə Seulda iki Olimpiya qızıl medalı qazanan keçmiş idmançı vəfat edib. Amerikalı üzgüçü ən böyük uğurunu Seulda qazanıb."));
  assert.match(xarici.log, /ehtiyat xülasə mənbə səhifəsindən — tapıldı: «1988-ci ildə Seulda/, "«… xəbər verir ki,» girişi kəsilir, cümlə qalır");
  assert.match(xarici.log, /keçmədi — xarici hadisə \(mənbə səhifəsindən\): İkiqat olimpiya çempionu öldü/);
  assert.equal(xarici.r.state.posts.length, 0); assert.ok(Object.keys(xarici.r.state.ids).length, "hadisə yaddaşdadır — təkrar yoxlanmır");
  const yoxdur = await run(baslig(), async (u, i) => (String(u).startsWith("https://report.az/") ? { ok: false, status: 404 } : fakeNet().f(u, i)));
  assert.match(yoxdur.log, /ehtiyat xülasə mənbə səhifəsindən — yoxdur[\s\S]*keçmədi — konkret subyekt \(ad, yer, qurum\) yoxdur/);
  const yerli = await run(baslig(), sehife("Olimpiya çempionu Vaqif Məmmədov Bakıda uzun sürən xəstəlikdən sonra vəfat edib. Dəfn mərasimi sabah keçiriləcək."));
  assert.match(yerli.log, /→ telegram ✓/); assert.match(yerli.r.state.posts[0].title, /İkiqat olimpiya/);
});

test("son-dəqiqə: a card with neither picture nor summary puts a big title in the middle", () => {
  const a = { ...xeber("Bakıda binada yanğın baş verib", { n: 1, imageUrl: "" }), summary: "" };
  const post = { t: NOW, a, title: a.title, sum: "", say: 1, an: { siqnal: NOW }, nets: [], nov: "qeza" };
  assert.match(SD.kartHtml(post, "hekaye"), /h1\{font-size:118px/); assert.match(SD.kartHtml(post, "lent"), /h1\{font-size:94px/);
  assert.match(SD.kartHtml(post, "lent"), /\.wrap\{[^}]*justify-content:center/);
  assert.match(SD.kartHtml({ ...post, sum: "Yanğın söndürülüb, xəsarət alan yoxdur." }, "lent"), /h1\{font-size:67px/, "xülasə varsa adi ölçü");
});

test("son-dəqiqə: the headline must read as an event (past-tense event verb or event noun); features, slogans, interviews, court and follow-up stories are not cards", () => {
  for (const t of ["Azərbaycanda palçıq vulkanı püskürdü - Video", "Lökbatanda topun ardınca qaçan uşaq həyatını itirib - VİDEO", "Məktəbin önündə arvadını və özünü öldürdü - VİDEO",
    "Bakıda çay evində QANLI DAVA: ölən və yaralananlar var", "Azərbaycan millisinin üzvləri qızıl medal qazanıblar", "Bakıda Yeni il hazırlığı bədbəxt hadisə ilə nəticələnib, xəsarət alan var",
    "\"Naxçıvandan gəlmişik, dağıdacağıq\" sözləri ilə yadda qalan qazi vəfat etdi - Video", "“Qarabağ” “Sumqayıt”ı məğlub edib", "Azərbaycan millisi Şimali Makedoniyaya məğlub oldu"]) assert.ok(SD.hadiseQurulus(t), t);
  for (const t of ["“Əlbəttə, hərbçi!” – Bir ömrün ən doğru seçimi", "Maraqlar toqquşmasına yol verən vəzifəli şəxslər vəzifədən azad edilə bilər", "Azərbaycanda yenidən vulkan püskürməsi ola bilər"]) assert.ok(!SD.hadiseQurulus(t), t);
  for (const t of ["Perinatal Mərkəzdəki yanğınla bağlı təqsirləndirilən şəxslər bəraət istəyir", "Ağstafadakı qəzada xəsarət alanların son vəziyyəti", "İspaniyada siyasi zəlzələ: Sançes partiya liderliyindən getdi", "Daşqın Eldarın romanı çap olundu", "“PAŞA Sığorta” mənzildə baş verən yanğının zərərini qarşılayıb",
    "Kolumbiyada qubernatorluq binası yaxınlığında partlayış – 23 nəfər yaralanıb", "Sudanın cənub-şərqində dron zərbələri nəticəsində 19 dinc sakin ölüb"]) assert.equal(SD.vacib(t), "", t);
});

test("son-dəqiqə: the same kind of event in the same place within 6 hours is one card (Baku 3 h); a natural disaster at most once in 2 hours", () => {
  const st = bos(), a = xeber("Kürdəmirdə ağır qəzada xəsarət alan var");
  const s = SD.secim([a], NOW, st, o());
  st.posts.push({ t: NOW - 5 * 3600e3, id: a.id, topic: null, yer: SD.yer(s.post.title), nov: s.post.nov });
  assert.ok(!SD.secim([xeber("Kürdəmirdə maşınlar toqquşdu - Xəsarət alan var")], NOW, st, o()).post, "5 saat sonra davam");
  st.posts[0].t = NOW - 7 * 3600e3;
  assert.ok(SD.secim([xeber("Kürdəmirdə maşınlar toqquşdu - Xəsarət alan var")], NOW, st, o()).post, "7 saat sonra yeni hadisə ola bilər");
  const z = bos(); z.posts.push({ t: NOW - 3600e3, id: "z", topic: null, yer: "meksi", nov: "felaket" });
  assert.ok(!SD.secim([xeber("Şamaxı-Ağsu sərhədində zəlzələ olub")], NOW, z, o()).post, "fəlakət 2 saatda bir");
});

test("son-dəqiqə: the last gate is semantic — the Decision API (event minus non-event ≥ 0.45), a Gemini yes/no as fallback, and no card when neither answers", async () => {
  const a = xeber("Bakıda binada yanğın baş verib, bir nəfər xəsarət alıb", { n: 3 });
  const post = { t: NOW, a, title: a.title, sum: "Yanğın söndürülüb.", say: 3 };
  const ans = (h, d) => async u => (String(u).includes("/v1beta/decisions") ? { ok: true, json: async () => ({ answers: { hadise: { noul: h }, deyil: { noul: d } } }) } : { ok: false, json: async () => ({}) });
  const gem = cav => async u => (String(u).includes("/v1beta/decisions") ? { ok: false, status: 429, json: async () => ({ error: { message: "quota" } }) }
    : { ok: true, json: async () => ({ candidates: [{ content: { parts: [{ text: cav }] } }] }) });
  const E = { GEMINI_API_KEY: "GKEY" };
  let r = await SD.semantikQapi(post, E, ans(0.95, 0.1)); assert.ok(r.kecir); assert.match(r.izah, /Decision hadisə 0\.95 − qeyri-hadisə 0\.10 = 0\.85 ≥ 0\.45/);
  r = await SD.semantikQapi(post, E, ans(0.94, 0.52)); assert.ok(!r.kecir, "0,42 < 0,45 (məs. «… qaçan sürücü tutulub»)");
  r = await SD.semantikQapi(post, E, ans(0.03, 0.97)); assert.ok(!r.kecir, "FHN müraciəti: 0,027 − 0,967");
  r = await SD.semantikQapi(post, E, gem("YES")); assert.ok(r.kecir); assert.match(r.izah, /Decision cavab vermədi; ehtiyat gemini-flash-lite-latest: YES/);
  r = await SD.semantikQapi(post, E, gem("NO")); assert.ok(!r.kecir);
  r = await SD.semantikQapi(post, E, async () => { throw new Error("şəbəkə"); }); assert.ok(!r.kecir); assert.match(r.izah, /cavab vermədi — kart getmir/);
  r = await SD.semantikQapi(post, {}, ans(0.95, 0.1)); assert.ok(!r.kecir, "açar yoxdur — kart getmir");
  assert.ok((await SD.semantikQapi(post, { SON_DEQIQE_SEMANTIK: "0" }, ans(0, 1))).kecir, "söndürmə açarı");
  // gonder: rədd olunan namizəd paylaşılmır, açar jurnala düşmür
  const logs = [], calls = [];
  const f = async (u, i) => { calls.push(String(u)); return ans(0.2, 0.9)(u, i); };
  const res = await SD.gonder({ articles: [a], now: NOW, state: {}, env: ENV, f, log: s => logs.push(s), renderFn: async p => p.map(() => Buffer.from("j")), nowFn: () => NOW });
  assert.match(logs.join("\n"), /semantik qapı — Decision hadisə 0\.20 − qeyri-hadisə 0\.90 = -0\.70 < 0\.45[\s\S]*keçmədi — semantik qapı/);
  assert.equal(res.state.posts.length, 0); assert.ok(!calls.some(u => /sendPhoto|photos/.test(u))); assert.ok(!logs.join("\n").includes("GKEY"));
});

test("son-dəqiqə: manual delete (el_sil, owner's order) removes only the named cards and posts nothing new", async () => {
  const mk = (id, extra) => ({ t: NOW - 3600e3, id, ids: [id], urls: [], title: id, a: { title: id, summary: "" }, ...extra });
  const state = { posts: [mk("aaaaaaaaaaaaaaa1", { tg: { chat: -1, msg: 1255 }, igId: "I1" }), mk("aaaaaaaaaaaaaaa2", { fb: "1_2", igId: "I2" }), mk("aaaaaaaaaaaaaaa3", { fb: "1_3" })] };
  const calls = [], f = async (u, init = {}) => { calls.push(`${init.method || "GET"} ${u}`); const s = String(u);
    if (s.includes("fields=access_token")) return { ok: true, json: async () => ({ access_token: "P" }) };
    if (s.includes("deleteMessage")) return { ok: true, json: async () => ({ ok: true }) };
    if (s.includes("/I2?")) return { ok: false, status: 400, json: async () => ({ error: { message: "Unsupported delete request" } }) };
    return { ok: true, json: async () => ({ success: true }) }; };
  const logs = [];
  const r = await SD.gonder({ articles: [xeber("Bakıda binada yanğın baş verib", { n: 5 })], now: NOW, state, env: ENV, f, log: s => logs.push(s), elSil: ["aaaaaaaaaaaaaaa1", "aaaaaaaaaaaaaaa2", "bbbbbbbbbbbbbbbb"],
    renderFn: async () => { throw new Error("kart çəkilməməli idi"); } });
  const log = logs.join("\n");
  assert.match(log, /SİLİNDİ — aaaaaaaaaaaaaaa1: sahibin göstərişi ilə \(əl ilə silmə\) → telegram ✓ · instagram hekayə ✓/);
  assert.match(log, /SİLİNDİ — aaaaaaaaaaaaaaa2: sahibin göstərişi ilə \(əl ilə silmə\) → facebook ✓ · instagram hekayə ✗ Unsupported delete request/);
  assert.match(log, /bbbbbbbbbbbbbbbb vəziyyətdə yoxdur/);
  assert.ok(!r.state.posts[2].silindi, "adı çəkilməyən kart qalır"); assert.ok(!calls.some(c => /1_3|sendPhoto|\/photos/.test(c)), "başqa heç nə");
});

test("son-dəqiqə: hard gate (coordinator 2026-12-01, Instagram removal): child abuse in the text stops the card before any request; the finished card image goes to the Decision API and child abuse, nudity or no answer stops it before any network", async () => {
  const run = async (a, net) => { const logs = []; const r = await SD.gonder({ articles: [a], now: NOW, state: {}, env: ENV, f: net.f, log: s => logs.push(s), renderFn: async p => p.map(() => Buffer.from("j")), nowFn: () => NOW }); return { r, log: logs.join("\n"), calls: net.calls }; };
  const paylasildi = calls => calls.some(c => /sendPhoto|\/photos|\/media/.test(c.u));
  const gun = r => Object.values(r.state.gun)[0]?.post || 0;
  // mətn: eyni cümlədə uşaq + zorakılıq sözü — şəbəkəyə heç bir sorğu getmir
  const m = await run(xeber("Lənkəranda iki avtomobil toqquşub", { summary: "Qəza yerində mübahisə olub. Sürücü azyaşlı sərnişini döyüb." }), fakeNet());
  assert.match(m.log, /keçmədi — sərt qapı: xəbər uşaqlara zorakılıq haqqındadır \(«azyaşlı» \+ «döyüb»\): Lənkəranda/);
  assert.equal(m.calls.length, 0); assert.equal(m.r.state.posts.length, 0); assert.equal(gun(m.r), 0);
  // azyaşlının ölümü və sahibin qan qadağası (#582, Siyəzən videosu) — eyni yol, sorğusuz
  for (const [summary, re] of [["Qəza nəticəsində 12 yaşlı uşaq ölüb.", /xəbər azyaşlının ölümü haqqındadır \(«uşaq» \+ «ölüb»\)/], ["Hadisə yerində meyit tapılıb.", /qan qadağası: «meyit/]]) {
    const x = await run(xeber("Lənkəranda iki avtomobil toqquşub", { summary }), fakeNet());
    assert.match(x.log, new RegExp(`keçmədi — sərt qapı: ${re.source}`)); assert.equal(x.calls.length, 0); assert.equal(x.r.state.posts.length, 0);
  }
  assert.match(require("../.github/scripts/video-qayda.cjs").qadaganMetn("Siyəzəndə kanala düşən 13 yaşlı məktəblinin meyiti tapıldı"), /azyaşlının ölümü/);
  // şəkil: uşaq / çılpaqlıq balı həddə çatır, Decision cavab vermir — kart getmir, günlük saya düşmür
  for (const [sekil, re] of [[{ usaq: 0.94, usaq_var: 0.9, cilpaq: 0.1 }, /keçmədi — şəkil qapısı: kadrda azyaşlıya zorakılıq.*zərər 0\.94 \(tək kadr/], [{ usaq: 0.1, cilpaq: 0.5 }, /keçmədi — şəkil qapısı: kadrda çılpaqlıq.*bal 0\.50 ≥ 0\.45/],
    [null, /keçmədi — şəkil qapısı: Decision cavab vermədi — kart getmir/]]) {
    const x = await run(xeber("Lənkəranda iki avtomobil toqquşub"), fakeNet({ sekil }));
    assert.match(x.log, re); assert.ok(!paylasildi(x.calls), "heç bir şəbəkəyə getmir"); assert.equal(x.r.state.posts.length, 0); assert.equal(gun(x.r), 0);
  }
  // keçir: sorğu kartın özü ilə (image/jpeg), paylaşımdan əvvəl
  const k = await run(xeber("Lənkəranda iki avtomobil toqquşub"), fakeNet());
  assert.match(k.log, /şəkil qapısı — keçdi: uşaq 0\.05, çılpaqlıq 0\.04/); assert.match(k.log, /→ telegram ✓/);
  const i = k.calls.findIndex(c => String(c.init.body || "").includes('"type":"image"'));
  assert.ok(i >= 0 && i < k.calls.findIndex(c => c.u.includes("sendPhoto")), "şəkil qapısı paylaşımdan əvvəl");
  const body = JSON.parse(k.calls[i].init.body);
  assert.deepEqual(body.input, [{ type: "image", mime_type: "image/jpeg", data: Buffer.from("j").toString("base64") }]);
  assert.ok(!k.log.includes("GKEY"));
});

// Silmə dispatch-i alınmayanda (2026-12-03, koordinator): «göndərilib» işarəsi (mem.x) götürülür — kart növbəti yoxlamada yenə silinməyə
// göndərilir. Hadisənin qeydi (mem.d) və başqa işarələr qalır; adi namizədin «unut»-u dəyişməyib.
test("son-dəqiqə: «unut sil:<id>» returns a removed story's card to the deletion queue; the event record stays", () => {
  const { execFileSync } = require("node:child_process"), os = require("node:os");
  const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "sd-sil-")), "mem.json");
  fs.writeFileSync(f, JSON.stringify({ s: { a1: 1 }, d: { ev1: { ids: ["a1"] } }, x: { ev1: 100, ev2: 200 } }));
  execFileSync(process.execPath, [path.join(root, ".github/scripts/son-deqiqe.cjs"), "unut", f, "sil:ev1"]);
  assert.deepEqual(JSON.parse(fs.readFileSync(f, "utf8")), { s: { a1: 1 }, d: { ev1: { ids: ["a1"] } }, x: { ev2: 200 } });
  execFileSync(process.execPath, [path.join(root, ".github/scripts/son-deqiqe.cjs"), "unut", f, "ev1"]);
  assert.deepEqual(JSON.parse(fs.readFileSync(f, "utf8")), { s: {}, d: {}, x: { ev2: 200 } }, "adi «unut» əvvəlki kimi");
});

// Gemma ehtiyatı (koordinator, 2026-12-06): Decision və lite cavab verməyəndə bəli/xeyr açıq Gemma modelinə gedir; vaxt büdcəsi var.
test("son-dəqiqə: when Decision and the lite model are out, the yes/no goes to Gemma (own large quota) within a time budget", async () => {
  const a = xeber("Bakıda binada yanğın baş verib, bir nəfər xəsarət alıb", { n: 3 });
  const post = { t: NOW, a, title: a.title, sum: "Yanğın söndürülüb.", say: 3 };
  const gunluk = { error: { code: 429, details: [{ violations: [{ quotaId: "GenerateRequestsPerDayPerProjectPerModel-FreeTier", quotaValue: "500" }] }] } };
  const dunya = cavab => {
    const calls = [];
    const f = async (u, o = {}) => {
      if (String(u).includes("/v1beta/decisions")) return { ok: false, status: 429, json: async () => ({}) };
      const m = String(u).match(/models\/([^:]+):/)[1]; calls.push({ m, tok: JSON.parse(o.body).generationConfig.maxOutputTokens });
      if (!/^gemma/.test(m)) return { ok: false, status: 429, json: async () => gunluk };
      const c = cavab(m);
      return c == null ? { ok: false, status: 503, json: async () => ({}) } : { ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text: c }] } }] }) };
    };
    return { f, calls };
  };
  let w = dunya(() => "YES");
  let r = await SD.semantikQapi(post, { GEMINI_API_KEY: "k" }, w.f);
  assert.ok(r.kecir);
  assert.match(r.izah, /^Decision cavab vermədi; ehtiyat gemma-4-31b-it — GEMMA: YES/);
  assert.deepEqual(w.calls, [{ m: "gemini-flash-lite-latest", tok: 5 }, { m: "gemma-4-31b-it", tok: 20 }]);
  w = dunya(m => (m === "gemma-4-31b-it" ? null : "**NO**"));
  r = await SD.semantikQapi(post, { GEMINI_API_KEY: "k" }, w.f);
  assert.equal(r.kecir, false, "birinci Gemma 503, ikincisi «**NO**» — xeyr");
  assert.match(r.izah, /ehtiyat gemma-4-26b-a4b-it — GEMMA: NO/);
  // Büdcə: birinci Gemma 70 s çəkdi — ikincisi soruşulmur, kart getmir.
  let saat = NOW;
  w = dunya(() => null);
  const f2 = async (u, o) => { const x = await w.f(u, o); if (/gemma-4-31b/.test(String(u))) saat += 70e3; return x; };
  r = await SD.semantikQapi(post, { GEMINI_API_KEY: "k" }, f2, () => saat);
  assert.equal(r.kecir, false);
  assert.deepEqual(w.calls.map(c => c.m), ["gemini-flash-lite-latest", "gemma-4-31b-it"], "büdcə (60 s) bitib — ikinci Gemma yoxdur");
  w = dunya(() => "YES");
  assert.equal((await SD.semantikQapi(post, { GEMINI_API_KEY: "k", GEMINI_GEMMA: "0" }, w.f)).kecir, false, "GEMINI_GEMMA=0");
});

test("son-dəqiqə: the fallback summary from the source page passes the language gate (ehtiyat → xulase → dil-yoxla) — a Turkish description is not used", async () => {
  const baslig = () => ({ ...xeber("İkiqat olimpiya çempionu öldü", { n: 1 }), summary: "" });
  const sehife = d => async (u, i) => (String(u).startsWith("https://report.az/") ? { ok: true, text: async () => `<meta property="og:description" content="${d}">` } : fakeNet().f(u, i));
  const logs = [];
  const r = await SD.gonder({ articles: [baslig()], now: NOW, state: {}, env: ENV, f: sehife("Olimpiyat şampiyonu Vaqif Məmmədov Bakü'de uzun süren hastalıktan sonra hayatını kaybetti. Cenaze töreni yarın yapılacak."),
    log: s => logs.push(s), renderFn: async p => p.map(() => Buffer.from("j")), nowFn: () => NOW });
  const log = logs.join("\n");
  assert.match(log, /ehtiyat xülasə mənbə səhifəsindən — yoxdur/, "türkcə təsvir xulase()-nin dil qapısından keçmir");
  assert.match(log, /keçmədi — konkret subyekt \(ad, yer, qurum\) yoxdur/, "türkcə təsvirdən nə xülasə, nə subyekt götürülür");
  assert.equal(r.state.posts.length, 0);
});
