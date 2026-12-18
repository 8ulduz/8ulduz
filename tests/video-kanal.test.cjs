// Kanal videoları (video-kanal.cjs) və xəbər səhifəsindəki Telegram pəncərəsi (video-menbe.cjs) — sahib, 2026-11-27:
// «A B ni də.. B tək oxuaz la məhdud qalmasın», «qutab bölməsi ilə razı deyiləm. Baku VS də sosil şəbəkələrdən götürüb öz komentini
// verib. Biz bunu da etməliyik». Telegram səhifələri real nümunədir (tests/fixtures/telegram-kanal.html — t.me/s/modern_azz,
// telegram-embed.html — t.me/oxuaze/201842?embed=1, 2026-11-27, qısaldılıb). Instagram cavabı Graph API Business Discovery-nin
// quruluşundadır, mətnlər uydurmadır. Şəbəkə, Gemini və ffmpeg burada işləmir.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs"), os = require("os"), path = require("path");

const K = require("../.github/scripts/video-kanal.cjs");
const M = require("../.github/scripts/video-menbe.cjs");
const SV = require("../.github/scripts/sosial-video.cjs");
const V = require("../.github/scripts/video-xeber.cjs");
const VS = require("../.github/scripts/video-ssenari.cjs");
const root = path.resolve(__dirname, "..");
const read = f => fs.readFileSync(path.join(root, f), "utf8");
const app = require("../.github/scripts/topics.cjs").loadApp(root);
const policy = a => app.policyViolation(a);

const NOW = Date.parse("2026-11-27T06:00:00Z");
const KANAL = read("tests/fixtures/telegram-kanal.html"), EMBED = read("tests/fixtures/telegram-embed.html");
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), "kanal-"));
const mp4 = (n = 200e3) => { const b = Buffer.alloc(n); b.write("ftypisom", 4, "latin1"); return b; };
// Səhifələr real nümunədir (27.11): paylaşımları NOW-dan saatlarla əvvəldir. Seçimin mexanikası geniş təzəlik həddi ilə yoxlanır;
// təzəlik qaydasının özü (AZ_YAS_DEQ 30) ayrıca testdədir («kanal: freshness …»).
const ENV = { GEMINI_API_KEY: "g", VIDEO_GEMINI_WAIT_MS: "0", AZ_YAS_DEQ: "4320", VIDEO_YAZI: "0" };   // danışığın yazısı (Whisper) ayrıca testdə — deps.yaz

// Sınaq siyahısı: iki Telegram kanalı və iki Instagram hesabı (biri faylı yoxlanmış, biri yox).
function cfgFile(o = {}) {
  const base = JSON.parse(read(".github/video-kanal.json"));
  const j = { ...base, telegram: [{ ad: "Modern.az", kanal: "modern_azz", yoxlama: "sınaq" }, { ad: "Oxu.az", kanal: "oxuaze", yoxlama: "sınaq" }],
    instagram: [{ ad: "Baku.ws", hesab: "baku.ws_official", fayl: true, yoxlama: "sınaq" }, { ad: "Axar.az", hesab: "axar.az", fayl: null, yoxlama: "sınaq" }], ...o };
  const f = path.join(tmp(), "video-kanal.json");
  fs.writeFileSync(f, JSON.stringify(j));
  return f;
}

// Gemini və Telegram/Instagram sınaq şəbəkəsi. yaz: başlıq+mətn (və ya funksiya: prompt → cavab, null — Gemini cavab vermir).
const BESIKTAS = { uygun: true, basliq: "Beşiktaş azarkeşləri ilə polis arasında toqquşma oyunu dayandırdı",
  text: "Gürcüstanda keçirilən UEFA Avropa Liqası oyununda «Beşiktaş» ilə «Hapoel Beer-Şeva» arasındakı matç yarımçıq dayandırılıb. «Beşiktaş»ın azarkeşləri tribunada Fələstin bayrağı açıblar. Bundan sonra polis tribunaya müdaxilə edib və azarkeşlərlə polis arasında toqquşma yaşanıb.",
  etiket: ["Beşiktaş", "futbol", "UEFA"] };
const QUTAB_CAP = "Bakının mərkəzindəki kiçik restoranda qutabı ana və qızı birlikdə bişirirlər.\nRestoranın sahibi deyir ki, xəmiri hər səhər əl ilə yoğururlar, içliyi isə təzə göyərtidən hazırlayırlar.\nGörüntülər sosial şəbəkələrdə geniş yayılıb.\n📹 @foto_by_gunew\n#qutab #baku";
const QUTAB = { uygun: true, basliq: "Bakıda ana və qızın sevgi ilə bişirdiyi qutab sosial şəbəkələrdə yayılıb",
  text: "Bakının mərkəzindəki kiçik restoranda qutabı ana və qızı birlikdə bişirirlər. Restoranın sahibi bildirib ki, xəmiri hər səhər əl ilə yoğururlar. Qutabın içliyi təzə göyərtidən hazırlanır. Bu görüntülər sosial şəbəkələrdə geniş yayılıb.",
  etiket: ["qutab", "Bakı", "mətbəx"] };
const reel = (id, o = {}) => ({ id, caption: QUTAB_CAP, media_product_type: "REELS", media_type: "VIDEO", media_url: `https://scontent.cdninstagram.com/v/${id}.mp4?efg=x`,
  permalink: `https://www.instagram.com/reel/R${id}/`, timestamp: "2026-11-27T02:00:00+0000", like_count: 900, comments_count: 40, view_count: 47000, ...o });
const IG = { "baku.ws_official": { business_discovery: { username: "baku.ws_official", followers_count: 900000, media: { data: [
  reel("1801"), reel("1802", { media_url: undefined, view_count: 900000 }), reel("1803", { timestamp: "2026-11-24T02:00:00+0000" }),
  reel("1804", { caption: "Prezident İlham Əliyev Litva Respublikasının xarici işlər nazirini qəbul edib. Görüşdə iki ölkə arasında əməkdaşlığın genişləndirilməsi, nəqliyyat və enerji layihələri müzakirə olunub. Tərəflər gələcək təmaslar barədə də fikir mübadiləsi aparıblar.", view_count: 500000 }),
  { id: "1805", caption: "Şəkil", media_product_type: "FEED", media_type: "IMAGE", media_url: "https://scontent.cdninstagram.com/v/1805.jpg", timestamp: "2026-11-27T03:00:00+0000" }] } } },
  "axar.az": { error: { message: "Invalid OAuth access token - EAAsinaqTOKEN1234567890 is not valid", code: 190 } } };
function net({ yaz = () => BESIKTAS, s = { "modern_azz": KANAL }, ig = IG, seen = { asked: [], prompts: [] } } = {}) {
  return async (url, o = {}) => {
    seen.asked.push(url);
    if (/models\?pageSize/.test(url)) return { ok: true, json: async () => ({ models: [] }) };
    if (/generativelanguage/.test(url)) {
      const p = JSON.parse(o.body).contents[0].parts[0].text;
      seen.prompts.push(p);
      const j = yaz(p);
      return j == null ? { ok: false, status: 400, json: async () => ({}) } : { ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text: JSON.stringify(j) }] } }] }) };
    }
    // «?before=<nömrə>» — kanalın əvvəlki səhifəsi (əl ilə seçim): s["<kanal>?before"].
    const tg = url.match(/^https:\/\/t\.me\/s\/([A-Za-z0-9_]+)(\?before=\d+)?$/), tk = tg ? `${tg[1]}${tg[2] ? "?before" : ""}` : "";
    if (tg) return s[tk] ? { ok: true, status: 200, text: async () => s[tk] } : { ok: false, status: 404, text: async () => "" };
    if (url.startsWith("https://graph.facebook.com/")) {
      const u = new URL(url), h = (u.searchParams.get("fields").match(/business_discovery\.username\(([^)]+)\)/) || [])[1];
      return { ok: true, json: async () => ig[h] || { error: { message: "not found", code: 100 } } };
    }
    if (url === "https://t.me/oxuaze/201842?embed=1&mode=tme") return { ok: true, status: 200, text: async () => EMBED };
    return { ok: false, status: 404, text: async () => "" };
  };
}
const indir = got => async (u, f, _f, ref) => { got.push([u, ref]); fs.writeFileSync(f, mp4()); return ""; };
// Kadr yoxlaması seçimin içindədir (2026-11-27): ffmpeg burada yoxdur — saxta kadrlar; Gemini-nin cavabı net()-dəndir.
const kadrlar = () => [Buffer.from("jpg1"), Buffer.from("jpg2")];

test("kanal: Telegram — the public channel page and the embed page are read into the same posts (real pages, 2026-11-27)", () => {
  const k = K.tgKanal(KANAL);
  assert.deepEqual([k.ad, k.kanal], ["Modern.az", "modern_azz"]);
  assert.match(k.tesvir, /Website: modern\.az/);
  assert.deepEqual(k.postlar.map(p => [p.post, Boolean(p.video), p.dur, p.baxis]), [["modern_azz/95487", false, 0, 150], ["modern_azz/95488", true, 31, 136], ["modern_azz/95490", true, 96, 71]]);
  const b = k.postlar[1];
  assert.equal(b.video, "https://cdn4.telesco.pe/file/660fe4f5ea.mp4?token=sinaq", "albomda birinci video");
  assert.equal(b.at, Date.parse("2026-11-26T18:45:11Z"));
  assert.equal(b.link, "https://t.me/modern_azz/95488");
  assert.equal(K.metnTemiz(b.text), "\"Beşiktaş\" - \"Hapoel Beer-Şeva\" matçı yarımçıq dayandırıldı: Polislə azarkeşlər arasında toqquşma\nUEFA Avropa Liqası çərçivəsində İsrailin \"Hapoel Beer-Şeva\" komandasını Gürcüstanda qəbul edən \"Beşiktaş\"ın azarkeşləri tribunada Fələstin bayrağı açıblar. Bundan sonra polis müdaxilə edib.");
  const e = K.tgPostlar(EMBED);
  assert.deepEqual(e.map(p => [p.post, p.ad, p.video, p.dur, p.baxis]), [["oxuaze/201842", "Oxu.Az", "https://cdn4.telesco.pe/file/959d57012c.mp4?token=sinaq", 29, 1590]]);
  // Böyük faylın postunda («Media is too big») video yoxdur; yönləndirilən post tanınır.
  const big = EMBED.replace(/<video[^>]*><\/video>/, "").replace("tgme_widget_message_author", "tgme_widget_message_forwarded_from accent_color\">Forwarded from <a class=\"tgme_widget_message_forwarded_from_name\" href=\"https://t.me/meydantv\"><span dir=\"auto\">Meydan TV</span></a></div><div class=\"tgme_widget_message_author");
  assert.deepEqual([K.tgPostlar(big)[0].video, K.tgPostlar(big)[0].fwd], ["", { ad: "Meydan TV", kanal: "meydantv" }]);
  assert.deepEqual(["1.59K", "2.1M", "136", "", "x"].map(K.sayi), [1590, 2100000, 136, 0, 0]);
  assert.deepEqual(["0:29", "1:36", "1:02:03", ""].map(K.muddet), [29, 96, 3723, 0]);
  // Mətnin təmizlənməsi: keçid, emoji, heşteq, kanalın çağırış sətirləri.
  assert.equal(K.metnTemiz("🔴 Dağıstanlı pəhləvan rekord qırdı\n\n🔗 Son xəbərlər ℹ Bizimlə əlaqə\nƏtraflı: https://oxu.az/x\n#rekord #idman\n🌍 Haqqin.az"), "Dağıstanlı pəhləvan rekord qırdı");
});

test("kanal: only verified channels of listed sources — the site still has to be named on the channel; opposition names and unlisted sites are dropped", () => {
  const L = K.menbeler();
  const Q = K.qayda();
  assert.ok(L.telegram.length >= 20 && L.instagram.length >= 3, `${L.telegram.length} / ${L.instagram.length}`);
  assert.deepEqual(L.atilan, []);
  for (const m of [...L.telegram, ...L.instagram]) {
    assert.ok(Q.azSources[m.ad], `${m.ad}: azSources`);
    assert.equal(m.sayt, `https://${Q.azSources[m.ad][0]}/`);
    assert.equal(policy({ title: "Neytral", source: m.ad, sourceUrl: m.sayt }), false, m.ad);
  }
  // Koordinatorun sınağı: faylı açıq hesablar; yükləməsi bağlı hesablar söndürülüb. Patrul.az, Maraqli.tv, Baku.es siyahıya sahibin
  // sözü ilə düşüb (2026-11-27: «Yenə əlavə et») — azSources-dadır, hər birinin Telegram kanalı və Instagram hesabı var.
  assert.deepEqual(L.instagram.filter(m => m.fayl === true).map(m => m.hesab), ["baku.ws_official", "oxuaz", "qafqazinfo_az", "patrul.az", "maraqli.tv", "baku.es"]);
  const hamisi = JSON.parse(read(".github/video-kanal.json"));
  assert.ok(hamisi.instagram.filter(m => ["report.az", "baku.tv"].includes(m.hesab)).every(m => m.aktiv === false));
  for (const ad of ["Patrul.az", "Maraqli.tv", "Baku.es"]) {
    assert.ok(Q.azSources[ad], `${ad}: azSources`);
    assert.ok(L.telegram.some(m => m.ad === ad) && L.instagram.some(m => m.ad === ad), ad);
    assert.ok([...hamisi.telegram, ...hamisi.instagram].filter(m => m.ad === ad).every(m => /sahib 2026-11-27 \(«Yenə əlavə et»\)/.test(m.yoxlama)), `${ad}: sahibin qərarı yazılıb`);
  }
  // Siyahıda olmayan sayt, müxalifət adı və yoxlamasız sətir atılır.
  const f = cfgFile({ telegram: [{ ad: "Namelum.az", kanal: "namelumaz", yoxlama: "x" }, { ad: "Oxu.az", kanal: "meydan_tv", yoxlama: "x" }, { ad: "Oxu.az", kanal: "oxuaze" }],
    instagram: [{ ad: "Baku.ws", hesab: "toplum.tv", yoxlama: "x" }] });
  const X = K.menbeler(f);
  assert.deepEqual([X.telegram, X.instagram], [[], []]);
  assert.equal(X.atilan.length, 4);
  // İşləyərkən: kanalın başlığı və ya təsviri saytı yazmalıdır.
  const mod = { ad: "Modern.az", kanal: "modern_azz", domen: "modern.az" };
  assert.equal(K.bizimdir(K.tgKanal(KANAL), mod), true);
  assert.equal(K.bizimdir({ ...K.tgKanal(KANAL), ad: "Kripto siqnalları", tesvir: "Gəlir qazanın" }, mod), false, "kanal satılıb");
  assert.equal(K.bizimdir(K.tgKanal(KANAL), { ...mod, kanal: "oxuaze" }), false, "başqa kanal");
});

test("qırmızı xətt 2: opposition channels, accounts, authors and opposition outlets named as the source are refused; ordinary words are not", () => {
  for (const n of ["meydantv", "Meydan TV", "Azadlıq Radiosu", "radioazadliq", "toplum_tv", "abzasmedia", "mikroskop_media", "turan_agency", "Musavat.com", "OCCRP"]) assert.ok(K.muxalifet(n), n);
  for (const n of ["oxuaze", "Oxu.Az", "baku.ws_official", "qafqazinfo", "foto_by_gunew", "@modern_azz"]) assert.equal(K.muxalifet(n), "", n);
  assert.ok(K.kokler().includes("meydan") && K.kokler().includes("mikroskop"), "bağlı saytların kökləri");
  assert.equal(K.muxalifetMetn("Azadlıq meydanında parad keçirilib, «Turan-Tovuz» qələbə qazanıb, toplum həyatı"), "");
  for (const t of ["Mənbə: Meydan TV", "Abzas Media-nın yaydığı video", "Görüntü: t.me/abzasmedia", "@meydantv paylaşıb", "turan.az yazır"]) assert.ok(K.muxalifetMetn(t), t);
});

test("mənbə videosu: a Telegram post inside the story — widget, frame or link — gives the footage when the site has no file of its own; credit «<Kanal> (Telegram)»", async () => {
  const head = `<html><head><meta property="og:title" content="Beşiktaşın oyunu yarımçıq dayandırıldı"></head><body><h1>Beşiktaşın oyunu yarımçıq dayandırıldı</h1>`;
  const a = { id: "t1".padEnd(16, "0"), title: "Beşiktaşın oyunu yarımçıq dayandırıldı", source: "Oxu.az", sourceUrl: "https://oxu.az/idman/1", alts: [] };
  // Üç yerləşdirmə yolu, saytın hər səhifəsində olan kanal keçidi (post deyil) və sonrakı xəbərin postu (xəbərin hissəsi deyil).
  assert.deepEqual(M.telegramlar(`<script async src="https://telegram.org/js/telegram-widget.js?22" data-telegram-post="oxuaze/201842" data-width="100%"></script>`), ["oxuaze/201842"]);
  assert.deepEqual(M.telegramlar(`<iframe src="https://t.me/oxuaze/201842?embed=1&amp;mode=tme"></iframe><a href="https://t.me/oxuaze">Kanal</a><a href="https://t.me/s/oxuaze/5">s</a><a href="https://t.me/joinchat/abc/1">j</a>`), ["oxuaze/201842"]);
  assert.deepEqual(M.telegramlar(`<p>Video: <a href="https://t.me/bakupost/27991">t.me/bakupost/27991</a></p><a href="https://t.me/x1/1">a</a><a href="https://t.me/yyyy/2">b</a><a href="https://t.me/zzzz/3">c</a>`), ["bakupost/27991", "yyyy/2"]);
  const got = [], logs = [];
  const f = net();
  const page = `${head}<p>Matç dayandırılıb.</p><script data-telegram-post="oxuaze/201842"></script><h1>Başqa xəbər</h1><script data-telegram-post="oxuaze/1"></script></body></html>`;
  const files = new Map();
  const g = async (url, o) => (url === "https://oxu.az/" ? { ok: true, text: async () => "" } : url === "https://cdn4.telesco.pe/file/959d57012c.mp4?token=sinaq" ? (files.set(url, 1), { ok: true, status: 200, headers: { get: () => "200000" }, arrayBuffer: async () => mp4() }) : f(url, o));
  const dir = tmp();
  const r = await M.menbeVideo(a, page, { env: {}, fetch: g, log: s => logs.push(s), dir });
  assert.deepEqual({ ...r, bytes: 0 }, { file: "klip-menbe.mp4", url: "https://cdn4.telesco.pe/file/959d57012c.mp4?token=sinaq", sehife: "https://t.me/oxuaze/201842", kredit: "Oxu.az (Telegram)", telegram: "oxuaze/201842", bytes: 0 });
  assert.ok(fs.existsSync(path.join(dir, M.FAYL)) && files.size === 1);
  // Saytın öz faylı varsa Telegram oxunmur.
  const own = await M.menbeVideo(a, `${head}<video src="https://oxu.az/v/1.mp4"></video><script data-telegram-post="oxuaze/201842"></script>`,
    { env: {}, fetch: async (url, o) => (url === "https://oxu.az/v/1.mp4" ? { ok: true, status: 200, headers: { get: () => "200000" }, arrayBuffer: async () => mp4() } : g(url, o)), log: () => {}, dir: tmp() });
  assert.equal(own.url, "https://oxu.az/v/1.mp4");
  // Başqa kanalın postu (Bakupost başqa kanalı yerləşdirmişdi): kanalın başlığı ilə; müəllif varsa o da.
  const other = EMBED.replace(/oxuaze/g, "bakuxeberleri").replace("Oxu.Az", "Bakı Xəbərləri").replace("toqquşma</b>", "toqquşma</b><br/>📹 @foto_by_gunew");
  const h = async (url, o) => (url === "https://t.me/bakuxeberleri/201842?embed=1&mode=tme" ? { ok: true, status: 200, text: async () => other } : g(url, o));
  const r2 = await K.tgEmbed("bakuxeberleri/201842", { fetch: h, log: () => {}, dir: tmp(), deps: { indir: indir([]) } });
  assert.equal(r2.kredit, "Bakı Xəbərləri (Telegram), @foto_by_gunew");
});

test("qırmızı xətt 2: a Telegram post from an opposition channel, forwarded from one, or citing one is refused; an unlisted channel's post about the leadership is refused too", async () => {
  const embed = (o = {}) => async url => ({ ok: true, status: 200, text: async () => (o.html || EMBED).replace(/oxuaze/g, o.kanal || "oxuaze").replace("Oxu.Az", o.ad || "Oxu.Az")
    .replace("toqquşma</b>", `toqquşma</b>${o.metn || ""}`) });
  const yoxla = async (o, post) => { const logs = [], got = []; const r = await K.tgEmbed(post || `${o.kanal || "oxuaze"}/201842`, { fetch: embed(o), log: s => logs.push(s), dir: tmp(), deps: { indir: indir(got) } }); return { r, logs: logs.join(" | "), got }; };
  let x = await yoxla({ kanal: "meydantv", ad: "Meydan TV" });
  assert.equal(x.r, null); assert.match(x.logs, /müxalifət kanalı və ya mənbəsi \(meydan\)/); assert.deepEqual(x.got, [], "fayl yüklənmir");
  x = await yoxla({ kanal: "bakuxeber", ad: "Bakı xəbər", metn: "<br/>Mənbə: Abzas Media" });
  assert.equal(x.r, null); assert.match(x.logs, /abzas media/);
  x = await yoxla({ html: EMBED.replace("tgme_widget_message_author", "tgme_widget_message_forwarded_from\">Forwarded from <a href=\"https://t.me/toplumtv\"><span dir=\"auto\">Toplum TV</span></a></div><div class=\"tgme_widget_message_author") });
  assert.equal(x.r, null); assert.match(x.logs, /toplum/);
  // Siyahıda olmayan kanal, mətndə rəhbərlik: götürülmür. Siyahıdakı saytın kanalı (Oxu.az) eyni mətnlə: götürülür.
  x = await yoxla({ kanal: "bakuxeber", ad: "Bakı xəbər", metn: "<br/>Prezident İlham Əliyev tədbirdə iştirak edib." });
  assert.equal(x.r, null); assert.match(x.logs, /siyahıda olmayan kanal, mətndə rəhbərlik/);
  x = await yoxla({ metn: "<br/>Prezident İlham Əliyev tədbirdə iştirak edib." });
  assert.equal(x.r?.kredit, "Oxu.az (Telegram)");
  // Videosuz post və oxunmayan post.
  x = await yoxla({ html: EMBED.replace(/<video[^>]*><\/video>/, "") });
  assert.equal(x.r, null); assert.match(x.logs, /götürülə bilən video yoxdur/);
  assert.equal(await K.tgEmbed("yoxdur/1", { fetch: async () => ({ ok: false, status: 404 }), log: () => {}, dir: tmp() }), null);
  assert.equal(await K.tgEmbed("../x/1", { fetch: async () => { throw new Error("soruşulmamalı"); }, log: () => {}, dir: tmp() }), null);
});

test("mənbə videosu: Lent.az and APA are one media group (APA Media Group, proven on both sites) — Lent.az's cdn.apa.az file is its own; other sites stay foreign", () => {
  assert.deepEqual(M.QRUP, [["apa.az", "lent.az"]]);
  assert.equal(M.ozunku("https://cdn.apa.az/storage/apa.az/video-cdn/cb8b33f561ba0baaffb5e43d5ea4b62d.mp4", "https://lent.az/xeber/idman/besiktas-1"), true);
  assert.equal(M.ozunku("https://cdn.lent.az/v/1.mp4", "https://apa.az/idman/1"), true);
  assert.equal(M.ozunku("https://cdn.apa.az/v/1.mp4", "https://oxu.az/idman/1"), false);
  assert.equal(M.ozunku("https://www.trthaber.com/v/x.mp4", "https://lent.az/x"), false);
  assert.match(read(".github/scripts/video-menbe.cjs"), /APA Media Group-un tərkibində fəaliyyət göstərən Lent\.az/, "sübut kodun yanında");
});

test("kanal: the voice text is written from the post's own text only — numbers must be in it, three sentences at least, the site rule and the opposition rule apply", async () => {
  const k = K.tgKanal(KANAL), m = { ad: "Modern.az", kanal: "modern_azz", domen: "modern.az", sayt: "https://modern.az/" };
  const c = K.tgNamized(k.postlar[1], m);
  const seen = { asked: [], prompts: [] };
  const yaz = j => ({ env: ENV, fetch: net({ yaz: () => j, seen }), policy, log: () => {} });
  const s = await K.metnYaz(c, yaz(BESIKTAS));
  assert.deepEqual(s, { title: BESIKTAS.basliq, text: BESIKTAS.text, etiket: ["Beşiktaş", "futbol", "UEFA"] });
  const p = seen.prompts[0];
  assert.match(p, /Modern\.az xəbər saytının Telegram/); assert.match(p, /Yalnız paylaşımın mətnindəki faktlar/); assert.match(p, /3–5 cümlə/);
  assert.match(p, /Paylaşım \(Modern\.az, Telegram\): "Beşiktaş" - "Hapoel Beer-Şeva" matçı/);
  const red = async (j, re) => { const r = await K.metnYaz(c, yaz(j)); assert.ok(r.yox && re.test(r.yox), JSON.stringify(r)); };
  await red({ ...BESIKTAS, text: `${BESIKTAS.text} Polis 15 azarkeşi saxlayıb.` }, /mənbədə olmayan rəqəm: 15/);
  await red({ ...BESIKTAS, text: "Gürcüstanda «Beşiktaş» ilə «Hapoel Beer-Şeva» arasındakı matç yarımçıq dayandırılıb və bundan sonra polis tribunaya müdaxilə edib, toqquşma yaşanıb. Azarkeşlər tribunada Fələstin bayrağı açıblar." }, /cümlə sayı 2|şərh azdır/);
  await red({ ...BESIKTAS, text: `${BESIKTAS.text} Görüntünü Meydan TV yayıb.` }, /müxalifət/);
  await red({ ...BESIKTAS, basliq: "Qısa" }, /başlıq 4 simvol/);
  await red({ ...BESIKTAS, text: `${BESIKTAS.text} Ətraflı @modern_azz kanalında.` }, /@hesab/);
  await red({ uygun: false }, /şərh olmur/);
  // Sahib, 2026-11-27: «müharibə videolarını tamamən qadağan etmək olmaz. qan şiddət və s. ümumi qadağalara riayət etsək kifayətdir».
  // Sonra: «Şiddət yazdım amma bu sözü sən necə başa düşəcəksən? ümumi sözdür. onu dəyiş qan qalsın» — süzgəc qan, meyit, ölüm anıdır.
  await red({ ...BESIKTAS, text: BESIKTAS.text.replace("toqquşma yaşanıb", "qanlar içində qalan azarkeşlər olub") }, /qan və ya meyit/);
  // Açar yoxdur və ya Gemini cavab vermir — indi yazılmır, heç nə «yanmır».
  assert.deepEqual(await K.metnYaz(c, { ...yaz(BESIKTAS), env: {} }), { gec: "GEMINI_API_KEY yoxdur" });
  assert.deepEqual(await K.metnYaz(c, yaz(null)), { gec: "Gemini cavab vermir" });
  assert.deepEqual(VS.SERH_MIN, { cumle: 3, simvol: 180 }, "şərh həddi (2026-11-27)");
  assert.deepEqual(K.HED, { min: 180, max: 650, sentMin: 3, sentMax: 6 });
});

test("kanal: the credit names the outlet and the platform, plus the original author when the post credits one; a person merely mentioned is not an author", () => {
  assert.equal(K.muellifOf(QUTAB_CAP, ["baku.ws_official"]), "@foto_by_gunew");
  assert.equal(K.muellifOf("Video: @baku.ws_official", ["baku.ws_official"]), "", "hesabın özü");
  assert.equal(K.muellifOf("Futbolçu @cristiano qol vurdu, stadion ayağa qalxdı"), "", "mətnin içində adı çəkilən");
  assert.equal(K.muellifOf("Hadisə yerindən görüntü\n@sakin_cekib\n"), "@sakin_cekib", "ayrıca sətirdə");
  assert.equal(K.muellifOf("Əlaqə: info@bakupost.az, @haqbot1 vasitəsilə"), "", "e-poçt və bot");
  assert.equal(K.muellifOf("Görüntü: Əli Məmmədov\nHadisə dünən baş verib"), "Əli Məmmədov");
  assert.equal(K.muellifOf("Kəpəz\nMüəllif: Osman Sarıvəlli\nİfa: Zəlimxan Yaqub"), "", "şeirin müəllifi görüntünün sahibi deyil (Kulis.az, 2026-11-27)");
  assert.equal(K.kredit("Oxu.az", "telegram"), "Oxu.az (Telegram)");
  assert.equal(K.kredit("Baku.ws", "instagram", "@foto_by_gunew"), "Baku.ws (Instagram), @foto_by_gunew");
});

test("təcili seçim adi videonu itirmir, mənbə bir dəfə oxunur və təkrar yoxlaması qalır", async () => {
  const seen = { asked: [], prompts: [] }, got = [], state = SV.readState("/yoxdur", NOW);
  const args = { now:NOW, state, env:{...ENV, INSTAGRAM_VIDEO:"0", TELEGRAM_OXU_S:"120", TELEGRAM_OXU_TEZ_S:"120"},
    fetch:net({seen}),policy,dir:tmp(),log:()=>{},file:cfgFile(),deps:{indir:indir(got),kadrlar},oxunmus:new Map() };
  let n=0;
  assert.equal(await K.hazirla({...args,zorla:true,suz:()=>{n++;return false}}),null);
  assert.ok(n>0);
  const reads=()=>seen.asked.filter(s=>String(s).includes("t.me/s/modern_azz")).length;
  assert.equal(reads(),1);
  const x=await K.hazirla(args);
  assert.equal(x.sourceUrl,"https://t.me/modern_azz/95488");
  assert.equal(reads(),1);
  state.v[x.id]=NOW/1000;
  await K.hazirla({...args,suz:c=>{assert.notEqual(c.id,x.id);return false}});
  assert.equal(got.length,1);
  assert.equal(await K.hazirla({...args,oxunmus:new Map()}),null);
});

test("kanal: Telegram — the channel's recent videos with enough text, ranked by views per hour × the strong directions; the chosen post is written, downloaded and credited", async () => {
  const file = cfgFile(), state = SV.readState("/yoxdur", NOW), got = [], logs = [], seen = { asked: [], prompts: [] };
  const x = await K.hazirla({ now: NOW, state, env: { ...ENV, INSTAGRAM_VIDEO: "0" }, fetch: net({ seen }), policy, dir: tmp(), log: s => logs.push(s), file, deps: { indir: indir(got), kadrlar } });
  assert.deepEqual({ tur: x.tur, kind: x.kind, platforma: x.platforma, source: x.source, sourceUrl: x.sourceUrl, sayt: x.sayt, title: x.title, kredit: x.menbeVideo.kredit, klip_boyu: x.klip_boyu },
    { tur: "kanal", kind: "kanal", platforma: "telegram", source: "Modern.az", sourceUrl: "https://t.me/modern_azz/95488", sayt: "https://modern.az/", title: BESIKTAS.basliq, kredit: "Modern.az (Telegram)", klip_boyu: 30 });
  assert.equal(x.text, BESIKTAS.text);
  assert.deepEqual(got, [["https://cdn4.telesco.pe/file/660fe4f5ea.mp4?token=sinaq", "https://t.me/"]], "yalnız seçilənin faylı");
  // Qısa mətnli video (95490, ~150 simvol) namizəd deyil; eyni hadisənin sayt xəbəri yoxdur — «işlənib» yazılmır, xəbər düşəndə
  // tamamlanır (sahib, 2026-12-07; tests/kanal-qisa-metn.test.cjs). Mətnsiz post (95487) namizəd deyil; oxunmayan kanal (oxuaze) jurnalda.
  const qisa = K.tgNamized(K.tgKanal(KANAL).postlar[2], { kanal: "modern_azz" });
  assert.ok(qisa.metn.length < K.METN_MIN && qisa.video, `${qisa.metn.length}`);
  assert.ok(!state.skip?.[qisa.id] && x.sourceUrl !== qisa.link);
  assert.ok(logs.some(s => /t\.me\/s\/oxuaze oxunmadı/.test(s)), logs.join(" | "));
  assert.ok(state.km["tg:modern_azz"] && state.km["tg:oxuaze"], "növbə");
  assert.ok(!seen.asked.some(u => u.startsWith("https://graph.facebook.com/")), "Instagram söndürülüb — sorğu yoxdur");
  // Köhnə video (12 saatdan çox) götürülmür; artıq işlənmiş video bir də getmir.
  assert.equal(await K.hazirla({ now: NOW + 3 * 3600e3, state: SV.readState("/yoxdur", NOW), env: { ...ENV, INSTAGRAM_VIDEO: "0" }, fetch: net(), policy, dir: tmp(), log: () => {}, file, deps: { indir: indir([]) } }), null);
  const s2 = SV.readState("/yoxdur", NOW); s2.tv = { [x.id]: NOW / 1000 - 99 * 60 };
  assert.equal(await K.hazirla({ now: NOW, state: s2, env: { ...ENV, INSTAGRAM_VIDEO: "0" }, fetch: net(), policy, dir: tmp(), log: () => {}, file, deps: { indir: indir([]) } }), null);
  // Gemini cavab vermir: heç nə götürülmür, heç nə «yanmır».
  // Fayl mətndən əvvəl yüklənir (erkən, Gemini-siz rədd: iz, qısa klip — koordinator, 2026-11-30, ≤ 7 sorğu/video); mətn alınmayanda silinir.
  const s3 = SV.readState("/yoxdur", NOW), g3 = [], d3 = tmp();
  assert.equal(await K.hazirla({ now: NOW, state: s3, env: { ...ENV, INSTAGRAM_VIDEO: "0" }, fetch: net({ yaz: () => null }), policy, dir: d3, log: () => {}, file, deps: { indir: indir(g3) } }), null);
  assert.deepEqual([g3.length, Object.keys(s3.skip).filter(k => k === x.id), fs.existsSync(path.join(d3, "klip-menbe.mp4"))], [1, [], false]);
  // Erkən rədd (əvvəl rədd edilmiş eyni klip, qısa klip): mətn yazılmır — Gemini soruşulmur, paylaşım bir də sınanmır.
  const se = SV.readState("/yoxdur", NOW), le = [];
  let yazildi = 0;
  assert.equal(await K.hazirla({ now: NOW, state: se, env: { ...ENV, INSTAGRAM_VIDEO: "0" }, fetch: net(), policy, dir: tmp(), log: s => le.push(s), file,
    deps: { indir: indir([]), erkenRedd: () => "klip 7.9 s — videonun ən azı 8 s-i olmalıdır, klip təkrarlanmır (mətn yazılmadı)", metnYaz: async () => { yazildi++; return { title: "t", text: "m" }; } } }), null);
  assert.equal(yazildi, 0, "metnYaz çağırılmır");
  assert.ok(se.skip[x.id] && le.some(s => /ötürülür \(klip 7\.9 s/.test(s)), le.join(" | "));
  // Eyni hadisənin videosu son günlərdə paylaşılıbsa (mövzu siyahısı) götürülmür.
  const s4 = SV.readState("/yoxdur", NOW);
  // (paylaşılmış kanal videosunun mövzusu — sosial-video.cjs paylas onu mətnin özü ilə yazır)
  const metn = K.metnTemiz(K.tgKanal(KANAL).postlar[1].text);
  s4.topics.push({ ...require("../.github/scripts/social.cjs").topicOf({ title: metn.split("\n")[0], summary: metn }, NOW / 1000 - 3600), posted: NOW / 1000 - 3600 });
  assert.equal(await K.hazirla({ now: NOW, state: s4, env: { ...ENV, INSTAGRAM_VIDEO: "0" }, fetch: net(), policy, dir: tmp(), log: () => {}, file, deps: { indir: indir([]) } }), null);
  // Mövzu ikinci dəfə yazılmış başlıqla yoxlanır (canlı, 30.11: 20:02 xəbər videosu «Polis Oğuzda 100-dən çox ağac kəsən şəxsi saxlayıb»,
  // 20:17 kanal videosu «Oğuz rayonunda ağac kəsən şəxs saxlanılıb»). Paylaşılmış xəbər videosunun izi yalnız başlıqdandır (xülasəsi boşdur);
  // paylaşımın izahının ilk cümləsi onu tutmur, yazılmış başlıq tutur. Paylaşım bir də sınanmır; fayl (mətndən əvvəl yüklənir — erkən,
  // Gemini-siz rədd üçün) silinir.
  const TP = require("../.github/scripts/social.cjs"), OGUZ = { title: "Oğuz rayonunda ağac kəsən şəxs saxlanılıb", text: "Oğuz rayonunun Ərmənət kəndi ərazisində yüz on altı ədəd ağacın kəsilməsi nəticəsində təbiətə on minlərlə manat maddi ziyan vurulub. Polis əməkdaşları tərəfindən keçirilən tədbirlərlə ağacları kəsməkdə şübhəli bilinən şəxs saxlanılıb. Faktla bağlı cinayət işi başlanıb." };
  const IZ_AT = Date.parse("2026-11-26T18:30:00Z") / 1000;   // xəbərin dərc vaxtı paylaşımın vaxtına (18:45) yaxındır — sameTopic yaxın saatlara baxır
  const xeberIzi = { ...TP.topicOf({ title: "Polis Oğuzda 100-dən çox ağac kəsən şəxsi saxlayıb", summary: "" }, IZ_AT), posted: NOW / 1000 - 900 };
  assert.equal(TP.sameTopic(xeberIzi, TP.topicOf({ title: "Oğuz rayonunun Ərmənət kəndi ərazisində 116 ədəd vələs, palıd, qarağac və digər növ ağacların kəsilməsi ilə bağlı istintaq araşdırmaları aparılıb.", summary: "" }, IZ_AT + 900)), false, "izahın ilk cümləsi tutmur");
  const s5 = SV.readState("/yoxdur", NOW), g5 = [], l5 = [], d5 = tmp(); s5.topics.push(xeberIzi);
  assert.equal(await K.hazirla({ now: NOW, state: s5, env: { ...ENV, INSTAGRAM_VIDEO: "0" }, fetch: net(), policy, dir: d5, log: s => l5.push(s), file, deps: { indir: indir(g5), kadrlar, metnYaz: async () => OGUZ } }), null);
  assert.ok(!fs.existsSync(path.join(d5, "klip-menbe.mp4")), "fayl silinir");
  assert.ok(s5.skip[x.id], "bir də sınanmır");
  assert.ok(l5.some(s => /ötürülür \(eyni mövzuda video var — yazılmış başlığa görə: Oğuz rayonunda ağac kəsən şəxs saxlanılıb\) — https:\/\/t\.me\/modern_azz\//.test(s)), l5.join(" | "));
  // Başqa mövzunun izi mane olmur.
  const s6 = SV.readState("/yoxdur", NOW); s6.topics.push({ ...TP.topicOf({ title: "Gəncədə yeni məktəb binası istifadəyə verilib", summary: "" }, IZ_AT), posted: NOW / 1000 - 900 });
  assert.equal((await K.hazirla({ now: NOW, state: s6, env: { ...ENV, INSTAGRAM_VIDEO: "0" }, fetch: net(), policy, dir: tmp(), log: () => {}, file, deps: { indir: indir([]), kadrlar, metnYaz: async () => OGUZ } }))?.title, OGUZ.title);
  // Saytdakı eyni xəbər tapılır — keçid ona.
  const art = { id: "abcdef0123456789", title: "\"Beşiktaş\" - \"Hapoel Beer-Şeva\" matçı yarımçıq dayandırıldı", source: "Modern.az", sourceUrl: "https://modern.az/x", publishedAt: "2026-11-26T18:40:00Z" };
  const y = await K.hazirla({ now: NOW, state: SV.readState("/yoxdur", NOW), env: { ...ENV, INSTAGRAM_VIDEO: "0" }, fetch: net(), policy, dir: tmp(), log: () => {}, file, articles: [art, { ...art, id: "0000000000000001", source: "Oxu.az" }], deps: { indir: indir([]), kadrlar } });
  assert.deepEqual([y.link, y.xeber], ["https://www.8ulduz.az/abcdef0123456789?h=26112618", art.id]);
});

test("kanal: the filter — only the video's language, no protocol, war, film or animal-only post, no repeat; official events rank lower, the strong directions higher", () => {
  const m = { ad: "Oxu.az", kanal: "oxuaze", domen: "oxu.az", sayt: "https://oxu.az/" }, o = K.options(ENV).telegram, state = { skip: {}, v: {}, tv: {}, topics: [] };
  const c = (text, x = {}) => ({ id: "c", platforma: "telegram", m, link: "https://t.me/oxuaze/1", video: "https://cdn4.telesco.pe/file/a.mp4", at: NOW - 3600e3, baxis: 1000, dur: 30, fwd: null, esli: text, metn: K.metnTemiz(text), muellif: "", ...x });
  const LONG = " Hadisə yerinə polis və təcili yardım əməkdaşları cəlb olunub, ərazidə nəqliyyatın hərəkəti müvəqqəti dayandırılıb. Faktla bağlı araşdırma aparılır.";
  const suz = x => K.suz(x, { now: NOW, o, state, policy });
  assert.deepEqual(suz(c(`Bakının Xətai rayonunda iki avtomobil toqquşub.${LONG}`)), {});
  assert.match(suz(c(`В Баку столкнулись два автомобиля, движение было временно остановлено полицией, ведётся расследование произошедшего на месте.${" Подробности уточняются.".repeat(3)}`)).yox, /dilində deyil/);
  assert.match(suz(c(`Nazir Litva Respublikasının xarici işlər nazirini qəbul edib.${LONG}`)).yox, /protokol/);
  assert.equal(suz(c(`Cəbhə xəttində döyüş gedir, kəndlər atəşə tutulub.${LONG}`)).yox, undefined, "müharibə xəbəri qadağan deyil (sahib, 2026-11-27)");
  assert.match(suz(c(`Küçədə meyit tapılıb, polis ərazini bağlayıb.${LONG}`)).yox, /qan və ya meyit/);
  assert.match(suz(c(`Bakının Xətai rayonunda iki avtomobil toqquşub.${LONG}`, { dur: 2 })).yox, /video 2 s/);
  assert.equal(suz(c(`Bakının Xətai rayonunda iki avtomobil toqquşub.${LONG}`, { at: NOW - 13 * 3600e3 })).bos, "köhnədir");
  assert.match(suz(c(`Bakının Xətai rayonunda iki avtomobil toqquşub.${LONG}`, { fwd: { ad: "", kanal: "" } })).yox, /yönləndirilib/);
  assert.match(suz(c(`Bakının Xətai rayonunda iki avtomobil toqquşub.${LONG}\nMənbə: Meydan TV`)).yox, /müxalifət/);
  assert.match(suz(c(`Bakının Xətai rayonunda iki avtomobil toqquşub.${LONG}`, { muellif: "@meydantv" })).yox, /müxalifət/);
  assert.match(suz(c(`Bakının Xətai rayonunda iki avtomobil toqquşub.${LONG}`, { m: { ...m, ad: "Namelum.az", sayt: "https://namelum.az/" } })).yox, /qaydasından keçmir/);
  // Sıra: eyni baxış sürətində qəza (güclü istiqamət) önə, forum (rəsmi tədbir) geriyə keçir.
  const qeza = K.bal(c(`Bakıda yol qəzası olub, iki avtomobil toqquşub.${LONG}`), NOW), forum = K.bal(c(`Bakıda beynəlxalq forum keçirilir, iştirakçılar toplaşıb.${LONG}`), NOW);
  assert.ok(qeza > 1000 && forum < 1000, `${qeza} / ${forum}`);
});

test("kanal: Instagram — Business Discovery with our key; only reels with a file, fresh, not protocol; ranked by views per hour; the key never reaches the log", async () => {
  const file = cfgFile(), state = SV.readState("/yoxdur", NOW), got = [], logs = [], seen = { asked: [], prompts: [] };
  const env = { ...ENV, TELEGRAM_VIDEO: "0", FB_PAGE_TOKEN: "EAAsinaqTOKEN1234567890", IG_USER_ID: "17841400000000000" };
  const x = await K.hazirla({ now: NOW, state, env, fetch: net({ yaz: () => QUTAB, seen }), policy, dir: tmp(), log: s => logs.push(s), file, deps: { indir: indir(got), kadrlar } });
  assert.deepEqual({ platforma: x.platforma, source: x.source, sourceUrl: x.sourceUrl, kredit: x.menbeVideo.kredit, muellif: x.muellif, title: x.title },
    { platforma: "instagram", source: "Baku.ws", sourceUrl: "https://www.instagram.com/reel/R1801/", kredit: "Baku.ws (Instagram), @foto_by_gunew", muellif: "@foto_by_gunew", title: QUTAB.basliq });
  assert.deepEqual(got, [["https://scontent.cdninstagram.com/v/1801.mp4?efg=x", "https://www.instagram.com/"]]);
  // Sorğu: bizim hesabın nömrəsi, Business Discovery sahələri, açar ünvanda (Graph API) — jurnalda isə yoxdur.
  const q = seen.asked.filter(u => u.startsWith("https://graph.facebook.com/"));
  assert.equal(q.length, 2, "faylı yoxlanmış hesab + növbədəki bir hesab");
  const u = new URL(q[0]);
  assert.equal(u.pathname, "/v27.0/17841400000000000");
  assert.equal(u.searchParams.get("fields"), "business_discovery.username(baku.ws_official){username,followers_count,media.limit(8){id,caption,media_product_type,media_type,media_url,permalink,timestamp,like_count,comments_count,view_count}}");
  assert.ok(!logs.join("\n").includes("EAAsinaqTOKEN1234567890"), "açar jurnalda yoxdur");
  assert.ok(logs.some(s => /Instagram @axar\.az oxunmadı — Invalid OAuth access token - \*\*\* is not valid \(#190\)/.test(s)), logs.join(" | "));
  assert.ok(logs.some(s => /@baku\.ws_official — 4 video, 3-i faylla/.test(s)));
  // Faylsız (900 min baxış), köhnə (3 gün) və protokol (Prezident qəbul edib) Reels seçilmədi; protokol bir də sınanmır.
  assert.ok(state.skip[K.igNamized(reel("1804"), { hesab: "baku.ws_official" }).id]);
  assert.ok(state.km["ig:baku.ws_official"] && state.km["ig:axar.az"]);
  // Sorğu həddi (#4): o dövrədə Instagram-a bir də sorğu yoxdur. Açar yoxdursa sorğu da yoxdur.
  const s2 = SV.readState("/yoxdur", NOW), seen2 = { asked: [], prompts: [] };
  await K.hazirla({ now: NOW, state: s2, env, fetch: net({ ig: { "baku.ws_official": { error: { message: "Application request limit reached", code: 4 } } }, seen: seen2 }), policy, dir: tmp(), log: () => {}, file, deps: { indir: indir([]) } });
  assert.equal(seen2.asked.filter(u2 => u2.startsWith("https://graph.facebook.com/")).length, 1);
  const seen3 = { asked: [], prompts: [] }, l3 = [];
  assert.equal(await K.hazirla({ now: NOW, state: SV.readState("/yoxdur", NOW), env: { ...ENV, TELEGRAM_VIDEO: "0" }, fetch: net({ seen: seen3 }), policy, dir: tmp(), log: s => l3.push(s), file }), null);
  assert.ok(!seen3.asked.length && l3.some(s => /FB_PAGE_TOKEN yoxdur/.test(s)));
  // IG_USER_ID yoxdursa səhifənin instagram_business_account-u.
  const pg = [];
  assert.equal(await K.igHesab({ FB_PAGE_ID: "1470", FB_PAGE_TOKEN: "t" }, async url => { pg.push(url); return { ok: true, json: async () => ({ instagram_business_account: { id: "1784" } }) }; }), "1784");
  assert.match(pg[0], /^https:\/\/graph\.facebook\.com\/v27\.0\/1470\?fields=instagram_business_account&access_token=t$/);
  assert.equal(K.gizle("x EAAsinaqTOKEN1234567890 y", { FB_PAGE_TOKEN: "EAAsinaqTOKEN1234567890" }), "x *** y");
});

test("kanal: its own pace per platform, counted in the daily 30 and the common gap; TELEGRAM_VIDEO=0 / INSTAGRAM_VIDEO=0 switch it off; VIDEO_TUR=kanal runs it now", async () => {
  // 2026-11-30 (düstur: Azərbaycan hadisəsi saatda 2–3): Telegram 16/gün, ara 30; Instagram 16/gün, ara 45 (29 noyabr: 10/45 və 10/60).
  // Təzəlik (2026-11-30, VIDEO_TEZE açıq): platformanın arası yoxdur, hər dövrədə bütün Telegram kanalları oxunur, paylaşım 30 dəqiqədən
  // təzə olmalıdır; gündəlik hədd qalır. VIDEO_TEZE=0 — əvvəlki ara (30/45) və dövrədə 8 kanal.
  const saat = { from: 8, to: 23 };
  assert.deepEqual(K.options({}), { telegram: { on: true, perDay: 16, gapMin: 0, maxAgeH: 12, oxu: 99, oxuS: 120, oxuTezS: 30, tezSay: 12, azDeq: 30, saat }, instagram: { on: true, perDay: 16, gapMin: 0, maxAgeH: 48, oxuS: 150, azDeq: 30, saat } });
  assert.deepEqual(K.options({ VIDEO_TEZE: "0" }), { telegram: { on: true, perDay: 16, gapMin: 30, maxAgeH: 12, oxu: 8, oxuS: 0, oxuTezS: 0, tezSay: 0 }, instagram: { on: true, perDay: 16, gapMin: 45, maxAgeH: 48, oxuS: 0 } });
  // Mexanika köhnə rəqəmlərlə (VIDEO_TEZLIK=kohne — 2026-11-29-dək standart).
  const KOHNE = { VIDEO_TEZLIK: "kohne" };
  assert.deepEqual(K.options(KOHNE), { telegram: { on: true, perDay: 6, gapMin: 90, maxAgeH: 12, oxu: 8, oxuS: 0, oxuTezS: 0, tezSay: 0 }, instagram: { on: true, perDay: 6, gapMin: 120, maxAgeH: 48, oxuS: 0 } });
  const o = K.options(KOHNE), sec = NOW / 1000;
  assert.deepEqual(K.sira({ tv: {}, iv: {} }, NOW, o), ["telegram", "instagram"]);
  assert.deepEqual(K.sira({ tv: {}, iv: { a: sec - 200 * 60 }, }, NOW, o), ["telegram", "instagram"]);
  assert.deepEqual(K.sira({ tv: { a: sec - 100 * 60 }, iv: { b: sec - 200 * 60 } }, NOW, o), ["instagram", "telegram"], "ən çoxdan videosu olmayan əvvəl");
  assert.match(K.due({ tv: { a: sec - 60 * 60 }, iv: { b: sec - 60 * 60 } }, NOW, o), /son Telegram videosu 60 dəq əvvəl \(ara 90 dəq\); son Instagram videosu 60 dəq əvvəl \(ara 120 dəq\)/);
  assert.match(K.due({ tv: Object.fromEntries(Array.from({ length: 6 }, (_, i) => [`v${i}`, sec - (i + 2) * 3600])) }, NOW, K.options({ ...KOHNE, INSTAGRAM_VIDEO: "0" })), /24 saatda 6 Telegram videosu/);
  assert.match(K.due({}, NOW, K.options({ TELEGRAM_VIDEO: "0", INSTAGRAM_VIDEO: "0" })), /TELEGRAM_VIDEO=0.*INSTAGRAM_VIDEO=0/);
  assert.equal(K.due({ tv: { a: sec - 60 } }, NOW, K.options({ INSTAGRAM_VIDEO: "0" }), true), "", "VIDEO_TUR=kanal: ara gözlənmir");

  const dir = tmp(), old = process.env.GITHUB_OUTPUT;
  process.env.GITHUB_OUTPUT = path.join(dir, "out.txt");
  try {
    const st = SV.readState("/yoxdur", NOW);
    const x = { id: "k1".padEnd(16, "0"), tur: "kanal", kind: "kanal", platforma: "telegram", title: BESIKTAS.basliq, text: BESIKTAS.text, category: "", source: "Modern.az",
      sourceUrl: "https://t.me/modern_azz/95488", sayt: "https://modern.az/", publishedAt: new Date(NOW).toISOString(), menbeVideo: { file: "klip-menbe.mp4", kredit: "Modern.az (Telegram)" } };
    let asked = 0, dunya = 0, xv = 0;
    const args = (now, env = {}) => ({ articles: [], env: { VIDEO_ACAR: "1", MARAQLI_VIDEO: "0", SAHIB_NOVBE: "0", ...env }, now, state: st, fetch: async () => ({ ok: false }), cats: [], dir, log: () => {},
      kanal: async a => { asked++; assert.equal(typeof a.policy, "function"); assert.ok(Array.isArray(a.articles)); return x; }, dunya: async () => { dunya++; return null; }, xvideo: async () => { xv++; return null; } });
    const r = await SV.sec(args(NOW));
    assert.equal(r.link, "https://8ulduz.az/"); assert.equal(r.url, r.link);
    assert.ok(st.tv[x.id] && st.v[x.id] && st._last, "gündəlik həddə və ümumi fasiləyə sayılır");
    assert.deepEqual([asked, dunya, xv], [1, 0, 0], "düstur (2026-11-30): Azərbaycan hadisəsi (kanal) X-dən və dünyadan əvvəl");
    assert.match(fs.readFileSync(process.env.GITHUB_OUTPUT, "utf8"), /hazir=1\ntur=kanal/);
    // Növbəti pəncərə, əvvəlki qayda (VIDEO_TEZE=0): Telegram-ın arası dolmayıb, Instagram söndürülüb — kanal soruşulmur.
    await SV.sec(args(NOW + 20 * 60e3, { INSTAGRAM_VIDEO: "0", VIDEO_TEZE: "0" }));
    assert.equal(asked, 1, "Telegram-ın arası (30 dəq) dolmayıb, Instagram söndürülüb");
    assert.equal(dunya, 1, "növbə dünya videosundadır");
    // Təzəlik açıq: platformanın arası yoxdur — kanal yenə soruşulur (təzə paylaşım varsa o gedir; gündəlik hədd qalır).
    await SV.sec(args(NOW + 35 * 60e3, { INSTAGRAM_VIDEO: "0" }));
    assert.equal(asked, 2, "təzəlik: Telegram-ın arası gözlənmir");
    // Söndürülüb: soruşulmur. VIDEO_TUR=kanal: dərhal, alınmasa başqa növə keçmir.
    await SV.sec(args(NOW + 200 * 60e3, { TELEGRAM_VIDEO: "0", INSTAGRAM_VIDEO: "0" }));
    assert.equal(asked, 2);
    const st2 = SV.readState("/yoxdur", NOW); let a2 = 0, d2 = 0;
    const r2 = await SV.sec({ ...args(NOW, { VIDEO_TUR: "kanal" }), state: st2, kanal: async a => { a2++; assert.equal(a.zorla, true); return null; }, dunya: async () => { d2++; return null; } });
    assert.deepEqual([r2, a2, d2], [null, 1, 0]);
    // Siyahı tv, iv, km-i saxlayır.
    const f = path.join(dir, "state.json");
    fs.writeFileSync(f, JSON.stringify({ ...st, iv: { b: NOW / 1000 }, km: { "tg:oxuaze": NOW / 1000 } }));
    const back = SV.readState(f, NOW);
    assert.ok(back.tv[x.id] && back.iv.b && back.km["tg:oxuaze"]);
    // Paylaşım: mövzu siyahısına düşür — eyni hadisənin xəbər videosu getmir.
    fs.writeFileSync(path.join(dir, "xeber.json"), JSON.stringify({ ...x, link: "https://8ulduz.az/" }));
    fs.writeFileSync(path.join(dir, "video.mp4"), mp4());
    fs.writeFileSync(path.join(dir, "video.json"), JSON.stringify({ menbeVideo: true, klip: 1, goruntu: "Telegram" }));
    const s3 = SV.readState("/yoxdur", NOW);
    await SV.paylas({ dir, env: {}, now: NOW, state: s3, log: () => {} });
    assert.ok(s3.tv[x.id] && s3.v[x.id] && s3.topics.length === 1);
  } finally { if (old === undefined) delete process.env.GITHUB_OUTPUT; else process.env.GITHUB_OUTPUT = old; }
});

test("kanal: the montage takes the entry under the site's own address; YouTube and TikTok check it the same way (since 2026-11-30 they get it too)", () => {
  const x = { id: "k1".padEnd(16, "0"), tur: "kanal", kind: "kanal", title: BESIKTAS.basliq, text: BESIKTAS.text, category: "", source: "Modern.az", sourceUrl: "https://t.me/modern_azz/95488", sayt: "https://modern.az/" };
  // Montajın qaydası (video-xeber.cjs render): kanal girişi saytın öz ünvanı ilə; sayt yoxdursa və ya başqa saytdırsa — keçmir.
  const vx = read(".github/scripts/video-xeber.cjs");
  assert.match(vx, /x\?\.kind === "kanal" \? app\.policyViolation\(\{ \.\.\.x, sourceUrl: x\.sayt \|\| "" \}\)/);
  const montaj = a => (a?.kind === "kanal" ? app.policyViolation({ ...a, sourceUrl: a.sayt || "" }) : app.policyViolation(a));
  assert.equal(montaj(x), false);
  assert.equal(montaj({ ...x, summary: x.text }), false);
  assert.equal(montaj({ ...x, sayt: "" }), true);
  assert.equal(montaj({ ...x, sayt: "https://meydan.tv/" }), true);
  assert.equal(montaj({ ...x, source: "Namelum.az", sayt: "https://namelum.az/" }), true, "siyahıda olmayan sayt");
  const meta = V.storyFields(x);
  assert.deepEqual([meta.kind, meta.url, meta.sayt, meta.sourceUrl], ["kanal", "https://8ulduz.az/", "https://modern.az/", "https://t.me/modern_azz/95488"]);
  // YouTube və TikTok (2026-11-30, hesab qərarı bütün növlərə — «getsin xəbərdarlıq gəlsə dayandırarıq»): montajla eyni qayda —
  // saytın öz ünvanı (sayt). Əvvəl Telegram ünvanı ilə yoxlanırdı və hər kanal videosu «mənbə qaydası» ilə, Instagram-dakı isə
  // «sosial şəbəkədəndir» ilə düşürdü. sayt yoxdursa, başqa saytdırsa və ya müxalifət saytıdırsa — yenə keçmir.
  const nisanli = Buffer.concat([mp4(4000), Buffer.from("comment=8ulduz.az")]);
  const yuk = a => (a?.kind === "dunya" || a?.kind === "x" ? app.xariciPozur(a) : app.policyViolation(a));
  for (const U of [require("../.github/scripts/youtube.cjs"), require("../.github/scripts/tiktok.cjs")]) {
    assert.equal(U.foreignReason(meta, nisanli), "");
    assert.equal(U.policyReason(meta, yuk), "");
    assert.match(U.policyReason({ ...meta, sayt: "" }, yuk), /mənbə qaydası \(Modern\.az\)/);
    assert.match(U.policyReason({ ...meta, sayt: "https://meydan.tv/" }, yuk), /mənbə qaydası \(Modern\.az\)/);
    assert.equal(U.foreignReason({ ...meta, sourceUrl: "https://www.instagram.com/reel/R1801/", source: "Baku.ws" }, nisanli), "");
    assert.match(U.foreignReason({ ...meta, kind: undefined, sourceUrl: "https://www.instagram.com/reel/R1801/", source: "Baku.ws" }, nisanli), /sosial şəbəkədəndir/, "növsüz xəbər — köhnə kimi");
  }
  // Yoxlama üçün kanalın ünvanı metadata daxilində qalır. Mətn reklam və keçidsizdir.
  const kx = { ...x, link: "https://8ulduz.az/", goruntu: [{ p: "Mənbə" }], goruntuMenbe: "Baku.ws (Instagram), @foto_by_gunew" };
  const posts = [SV.fbText(kx), SV.igText(kx)];
  for (const text of posts) {
    assert.equal(text.split("\n")[0], kx.title);
    assert.doesNotMatch(text, /Görüntü|Baku\.ws|Modern\.az|foto_by_gunew|https?:\/\//);
  }
  const menbeIle = fn => { const o = process.env.VIDEO_MENBE; process.env.VIDEO_MENBE = "1"; try { return fn(); } finally { if (o === undefined) delete process.env.VIDEO_MENBE; else process.env.VIDEO_MENBE = o; } };
  assert.deepEqual(menbeIle(() => [SV.fbText(kx), SV.igText(kx)]), posts);
});

// Əl ilə seçim (koordinator, 2026-11-30): silinmiş Qaraheybət videosu (iş 46401015253, t.me/qafqazinfo/51673) düzgün başlıqla yenidən
// hazırlanmalı idi — «xeber» yolu yalnız sayt lentini axtarırdı («lentdə yoxdur») və yoxlamasız idi. İndi VIDEO_TUR=kanal + VIDEO_XEBER.
test("kanal: a post picked by hand (VIDEO_TUR=kanal + VIDEO_XEBER=address or id) skips only the schedule blocks — already posted, age, same topic — and still passes every gate", async () => {
  const file = cfgFile(), URL = "https://t.me/modern_azz/95488", env = { ...ENV, INSTAGRAM_VIDEO: "0" };
  const post = K.tgKanal(KANAL).postlar.find(p => p.post === "modern_azz/95488"), id = K.tgNamized(post, { kanal: "modern_azz" }).id;
  assert.deepEqual(K.elIle(URL), { platforma: "telegram", kanal: "modern_azz", post: "95488" });
  assert.deepEqual(K.elIle(" t.me/s/modern_azz/95488?single "), { platforma: "telegram", kanal: "modern_azz", post: "95488" });
  assert.deepEqual(K.elIle("https://www.instagram.com/reel/R1801/?igsh=x"), { platforma: "instagram", kod: "R1801" });
  assert.deepEqual(K.elIle(id), { id });
  for (const s of ["", "95488", "https://example.com/modern_azz/95488", "https://t.me/modern_azz", "ABCDEF0123456789"]) assert.equal(K.elIle(s), null, s);

  // Artıq paylaşılıb (v, tv), ötürülənlərdədir (skip), mövzusu siyahıdadır, 30 saat keçib: avtomatik seçim götürmür — əl ilə götürülür.
  const blok = () => {
    const st = SV.readState("/yoxdur", NOW), t = NOW / 1000 - 3600, metn = K.metnTemiz(post.text);
    st.v[id] = t; st.tv[id] = t; st.skip[id] = t;
    st.topics.push({ ...require("../.github/scripts/social.cjs").topicOf({ title: metn.split("\n")[0], summary: metn }, t), posted: t });
    return st;
  };
  const sonra = NOW + 30 * 3600e3;
  assert.equal(await K.hazirla({ now: sonra, state: blok(), env, fetch: net(), policy, dir: tmp(), log: () => {}, file, zorla: true, deps: { indir: indir([]), kadrlar } }), null, "avtomatik: bloklar qüvvədədir");
  for (const yalniz of [URL, id]) {
    const got = [], logs = [], seen = { asked: [], prompts: [] };
    const x = await K.hazirla({ now: sonra, state: blok(), env, fetch: net({ seen }), policy, dir: tmp(), log: s => logs.push(s), file, yalniz, deps: { indir: indir(got), kadrlar } });
    assert.deepEqual([x.id, x.tur, x.sourceUrl, x.title, x.menbeVideo.kredit], [id, "kanal", URL, BESIKTAS.basliq, "Modern.az (Telegram)"], yalniz);
    assert.equal(got.length, 1);
    assert.ok(logs.some(s => /əl ilə seçim/.test(s)), logs.join(" | "));
    // Mətn və kadr yoxlaması soruşulub: əl ilə seçim Gemini qapılarını keçmir.
    assert.ok(seen.prompts.some(p => /Paylaşım \(Modern\.az, Telegram\)/.test(p)) && seen.prompts.some(p => /kadrı var/.test(p)), "mətn + kadr yoxlaması");
  }
  // Paylaşım kanalın ilk səhifəsində yoxdursa əvvəlki səhifə (?before=<nömrə+1>) oxunur.
  const seen2 = { asked: [], prompts: [] };
  const x2 = await K.hazirla({ now: NOW, state: blok(), env, fetch: net({ seen: seen2, s: { modern_azz: KANAL.split("modern_azz/95488").join("modern_azz/99999"), "modern_azz?before": KANAL } }), policy, dir: tmp(), log: () => {}, file, yalniz: URL, deps: { indir: indir([]), kadrlar } });
  assert.equal(x2.sourceUrl, URL);
  assert.ok(seen2.asked.includes("https://t.me/s/modern_azz?before=95489"), seen2.asked.join(" "));

  // Qapılar bağlıdır. (1) Siyahıda olmayan kanal: heç nə oxunmur.
  const hal = async (o = {}) => {
    const logs = [], got = [], seen = { asked: [], prompts: [] };
    const x = await K.hazirla({ now: NOW, state: blok(), env, policy, dir: tmp(), log: s => logs.push(s), file, yalniz: URL, deps: { indir: indir(got), kadrlar }, ...o, fetch: net({ seen, ...(o.net || {}) }) });
    return { x, logs: logs.join(" | "), got, seen };
  };
  const yad = await hal({ yalniz: "https://t.me/meydantv/123" });
  assert.deepEqual([yad.x, yad.seen.asked.length], [null, 0]);
  assert.match(yad.logs, /t\.me\/meydantv siyahıda yoxdur/);
  assert.match((await hal({ yalniz: "bu ünvan deyil" })).logs, /paylaşım ünvanı və ya nömrəsi deyil/);
  assert.match((await hal({ yalniz: "https://t.me/modern_azz/11111" })).logs, /tapılmadı/);
  // (2) Süzgəc: qısa mətnli paylaşım (95490) və videosuz paylaşım (95487) əl ilə də götürülmür; Gemini soruşulmur.
  const qisa = await hal({ yalniz: "https://t.me/modern_azz/95490" });
  assert.deepEqual([qisa.x, qisa.seen.prompts.length, qisa.got.length], [null, 0, 0]);
  assert.match(qisa.logs, /süzgəcdən keçmir \(mətn qısadır/);
  assert.match((await hal({ yalniz: "https://t.me/modern_azz/95487" })).logs, /süzgəcdən keçmir \(video yoxdur\)/);
  // (3) Saytın qaydası, müxalifət, qan sözü, protokol, yönləndirmə: suz el: true ilə də rədd edir; keçilən yalnız üç blokdur.
  const m = { ad: "Oxu.az", kanal: "oxuaze", domen: "oxu.az", sayt: "https://oxu.az/" }, o = K.options({}).telegram;
  const LONG = " Hadisə yerinə polis və təcili yardım əməkdaşları cəlb olunub, ərazidə nəqliyyatın hərəkəti müvəqqəti dayandırılıb. Faktla bağlı araşdırma aparılır.";
  const c = (text, x = {}) => ({ id: "c", platforma: "telegram", m, link: "https://t.me/oxuaze/1", video: "https://cdn4.telesco.pe/file/a.mp4", at: NOW - 60 * 3600e3, baxis: 1000, dur: 30, fwd: null, esli: text, metn: K.metnTemiz(text), muellif: "", ...x });
  const QEZA = `Bakının Xətai rayonunda iki avtomobil toqquşub.${LONG}`;
  const dolu = { skip: { c: 1 }, v: { c: 1 }, tv: { c: 1 }, topics: [{ ...require("../.github/scripts/social.cjs").topicOf({ title: QEZA.split("\n")[0], summary: QEZA }, NOW / 1000), posted: NOW / 1000 }] };
  const el = x => K.suz(x, { now: NOW, o, state: dolu, policy, el: true });
  assert.equal(K.suz(c(QEZA), { now: NOW, o, state: dolu, policy }).bos, "işlənib");
  assert.deepEqual(el(c(QEZA)), {}, "işlənib + 60 saat + eyni mövzu — əl ilə keçir");
  assert.match(el(c(`Küçədə meyit tapılıb, polis ərazini bağlayıb.${LONG}`)).yox, /qan və ya meyit/);
  assert.match(el(c(`Nazir Litva Respublikasının xarici işlər nazirini qəbul edib.${LONG}`)).yox, /protokol/);
  assert.match(el(c(`${QEZA}\nMənbə: Meydan TV`)).yox, /müxalifət/);
  assert.match(el(c(QEZA, { m: { ...m, ad: "Namelum.az", sayt: "https://namelum.az/" } })).yox, /qaydasından keçmir/);
  assert.match(el(c(QEZA, { fwd: { ad: "", kanal: "" } })).yox, /yönləndirilib/);
  assert.match(el(c(QEZA, { dur: 2 })).yox, /video 2 s/);
  assert.equal(el(c(QEZA, { at: NOW + 3600e3 })).bos, "köhnədir", "gələcək tarixli paylaşım");
  // (4) Mətn: Gemini «uyğun deyil» deyirsə video yoxdur. (5) Kadr: qan görünürsə video yoxdur; yoxlamaq alınmırsa da yoxdur.
  assert.match((await hal({ net: { yaz: () => ({ uygun: false }) } })).logs, /paylaşımdan şərh olmur/);
  const qan = await hal({ net: { yaz: p => (/kadrı var/.test(p) ? { yazi: false, qan: true, sebeb: "Kadrda qan görünür" } : BESIKTAS) } });
  assert.equal(qan.x, null);
  assert.match(qan.logs, /ötürülür \(kadr: /);
  const lal = await hal({ net: { yaz: p => (/kadrı var/.test(p) ? null : BESIKTAS) } });
  assert.equal(lal.x, null);
  assert.match(lal.logs, /kadrlar yoxlanmadı/);

  // Seçim (sosial-video.cjs): VIDEO_TUR=kanal + VIDEO_XEBER → yalnız kanal yolu, ünvan ona ötürülür; fasilə gözlənmir; alınmasa başqa
  // növ seçilmir. Başqa növlə VIDEO_XEBER əvvəlki kimi lent yoludur (kanal soruşulmur). Girişdə elIle: true — Facebook arası gözlənmir.
  const dir = tmp(), old = process.env.GITHUB_OUTPUT;
  process.env.GITHUB_OUTPUT = path.join(dir, "out.txt");
  try {
    const giris = { id, tur: "kanal", kind: "kanal", platforma: "telegram", title: BESIKTAS.basliq, text: BESIKTAS.text, category: "", source: "Modern.az", sourceUrl: URL,
      sayt: "https://modern.az/", publishedAt: new Date(NOW).toISOString(), menbeVideo: { file: "klip-menbe.mp4", kredit: "Modern.az (Telegram)" } };
    const st = SV.readState("/yoxdur", NOW); st._last = NOW / 1000 - 60; st.v.evvelki = NOW / 1000 - 60;   // son video 1 dəqiqə əvvəl
    const cagiris = [], logs = [];
    const args = (e, kanal) => ({ articles: [], env: { VIDEO_ACAR: "1", MARAQLI_VIDEO: "0", ...e }, now: NOW, state: st, fetch: async () => ({ ok: false }), cats: [], dir, log: s => logs.push(s),
      kanal: async a => { cagiris.push(a.yalniz || ""); return kanal; }, dunya: async () => { throw new Error("dünya soruşulmamalıdır"); }, xvideo: async () => { throw new Error("X soruşulmamalıdır"); }, hesab: async () => { throw new Error("hesab soruşulmamalıdır"); } });
    const r = await SV.sec(args({ VIDEO_TUR: "kanal", VIDEO_XEBER: URL }, giris));
    assert.deepEqual([r.id, r.elIle, cagiris], [id, true, [URL]]);
    assert.equal(JSON.parse(fs.readFileSync(path.join(dir, "xeber.json"), "utf8")).elIle, true);
    assert.ok(st.v[id] && st.tv[id], "paylaşım siyahıya yazılır");
    assert.equal(await SV.sec(args({ VIDEO_TUR: "kanal", VIDEO_XEBER: URL }, null)), null);
    assert.ok(logs.some(s => /əl ilə seçilən kanal paylaşımı hazırlanmadı/.test(s)) && !logs.some(s => /lentdə yoxdur/.test(s)), logs.join(" | "));
    cagiris.length = 0;
    assert.equal(await SV.sec(args({ VIDEO_XEBER: "0123456789abcdef" }, giris)), null);
    assert.deepEqual(cagiris, [], "lent yolu: kanal soruşulmur");
    assert.ok(logs.some(s => /0123456789abcdef lentdə yoxdur/.test(s)));
    // Facebook: əl ilə seçilən paylaşım aranı gözləmir, 24 saatlıq hədd qalır; adi kanal videosu aranı gözləyir.
    const sec = NOW / 1000, yaxin = { facebook: { a: sec - 5 * 60 } }, dolu30 = { facebook: Object.fromEntries(Array.from({ length: 30 }, (_, i) => [`f${i}`, sec - 3600 - i * 1800])) };
    assert.match(SV.fbNovbe(yaxin, NOW, giris, {}), /ara 25 dəq/);
    assert.equal(SV.fbNovbe(yaxin, NOW, { ...giris, elIle: true }, {}), "");
    assert.match(SV.fbNovbe(dolu30, NOW, { ...giris, elIle: true }, {}), /24 saatda 30 Reels \(hədd 30\)/);
    // Yad örtük: əl ilə seçilən paylaşımın klipi təmizlənmirsə video yoxdur — eyni paylaşım yenidən sınanmır, başqa namizədə keçilmir.
    let say = 0; const l2 = [];
    const a2 = { ...args({ VIDEO_TUR: "kanal", VIDEO_XEBER: URL }, giris), state: SV.readState("/yoxdur", NOW), log: s => l2.push(s),
      kanal: async ({ dir: d }) => { say++; fs.writeFileSync(path.join(d, "klip-menbe.mp4"), "x"); return giris; } };
    const got = await SV.ortukluSec(a2, { log: s => l2.push(s), tapFn: async () => ({ redd: "loqo kadrın mərkəzindədir (8%)", qutular: [] }), olcuFn: () => ({ w: 720, h: 1280, dur: 20 }) });
    assert.deepEqual([got, say], [null, 1], l2.join(" | "));
    assert.ok(l2.some(s => /əl ilə seçilən paylaşımın klipi götürülmədi/.test(s)) && !fs.existsSync(path.join(dir, "xeber.json")), l2.join(" | "));
    assert.equal(fs.readFileSync(process.env.GITHUB_OUTPUT, "utf8").trim().split("\n").filter(l => l.startsWith("hazir=")).pop(), "hazir=0");
  } finally { if (old === undefined) delete process.env.GITHUB_OUTPUT; else process.env.GITHUB_OUTPUT = old; }
});

test("kanal: the frame check stops a video with another outlet's big title block or overlay, or blood; a small corner logo passes; unchecked means not posted", async () => {
  const x = { tur: "kanal", platforma: "instagram", source: "Baku.ws", text: QUTAB.text };
  const cavab = j => async (url, o) => (/models\?pageSize/.test(url) ? { ok: true, json: async () => ({ models: [] }) }
    : j == null ? { ok: false, status: 400, json: async () => ({}) } : { ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text: JSON.stringify(j) }] } }] }) });
  const deps = { kadrlar: () => [Buffer.from("jpg1"), Buffer.from("jpg2")] };
  const y = (j, o = {}) => K.kadrYoxla(x, { dir: tmp(), env: ENV, fetch: cavab(j), log: () => {}, deps, ...o });
  assert.deepEqual(await y({ yazi: false, qan: false }), { ok: true }, "küncdə kiçik loqo");
  // Yazı örtüyü (koordinator, 2026-11-29): klip atılmır, təmizləməyə gedir (video-ortuk.cjs); təmizlənməyəni oradakı qaydalar atır.
  // VIDEO_ORTUK=0 (təmizləmə söndürülüb) — köhnə qayda: atılır.
  const yl = [];
  assert.deepEqual(await y({ yazi: true, qan: false, sebeb: "Yuxarıda Baku.ws-in başlıq bloku var" }, { log: s => yl.push(s) }), { ok: true });
  assert.ok(yl.some(s => /yazı örtüyü var \(Yuxarıda Baku\.ws-in başlıq bloku var\) — təmizləməyə gedir/.test(s)), yl.join(" | "));
  assert.match((await y({ yazi: true, qan: false, sebeb: "Yuxarıda Baku.ws-in başlıq bloku var" }, { env: { ...ENV, VIDEO_ORTUK: "0" } })).dayan, /başqa saytın başlıq bloku və ya yazı örtüyü var \(Yuxarıda Baku\.ws/);
  assert.match((await y({ yazi: false, qan: true })).dayan, /qan/);
  // Media qaydası (sahib, 2026-11-27): çılpaqlıq və azyaşlı zərərçəkənin üzü.
  assert.match((await y({ yazi: false, cilpaq: true })).dayan, /çılpaqlıq və ya cinsi səhnə .*14\.1\.13/);
  assert.match((await y({ yazi: false, usaq: true, sebeb: "Saxlanılan yeniyetmənin üzü görünür" })).dayan, /azyaşlı zərərçəkənin və ya şübhəlinin üzü .*15\.1\.5.*\(Saxlanılan yeniyetmənin/);
  // Yoxlanmadı: video yenə getmir, amma «gec» — videonun özü rədd olunmayıb (seçim onu siyahıya yazmır).
  const gec = await y(null);
  assert.match(gec.dayan, /kadrlar yoxlanmadı/); assert.equal(gec.gec, true);
  const acarsiz = await y({ yazi: false }, { env: {} });
  assert.match(acarsiz.dayan, /GEMINI_API_KEY/); assert.equal(acarsiz.gec, true);
  const ff = await y({ yazi: false }, { deps: { kadrlar: () => { throw new Error("ffmpeg yoxdur"); } } });
  assert.match(ff.dayan, /kadrlar alınmadı: ffmpeg yoxdur/); assert.equal(ff.gec, undefined, "faylın özü oxunmur — bu video bir də sınanmır");
  assert.match((await K.kadrYoxla({ ...x, text: "Qısa mətn." }, { dir: tmp(), env: ENV, fetch: cavab({}), deps })).dayan, /şərh azdır/);
  assert.match(K.kadrPromptOf(x, 2), /Baku\.ws saytının Instagram paylaşımından/);
  assert.match(K.KADR_PROMPT, /Küncdəki kiçik loqo/);
  for (const w of ['"cilpaq": true', '"usaq": true', "əmin deyilsənsə false yaz", '{"yazi": false, "qan": false, "cilpaq": false, "usaq": false, "usaq_var": false, "usaq_zorakiliq": false, "yayim": false, "sebeb": "", "iddia_gorunur": true, "basliq_kadr": "", "qisa_kadr": "", "diktor_zidd": false}', '"yayim": true']) assert.ok(K.KADR_PROMPT.includes(w), w);
  // Ayrıca addım və əmr yoxdur: yoxlama seçimin içindədir (iş 45960946624).
  assert.doesNotMatch(read(".github/scripts/sosial-video.cjs"), /cmd === "kanal-kadr"|cmd === "x-kadr"/);
});

// İş 45960946624 (2026-11-27, 07:47 UTC): kanal Baku.es-in Reels-ini seçdi, ayrıca «Kanal: kadrları yoxla» addımı onu rədd etdi («başqa saytın
// başlıq bloku»), iş qırmızı oldu, 30 dəqiqəlik pəncərə boş qaldı. İndi yoxlama seçimin içindədir: rədd olunan video bir də sınanmır, növbəti götürülür.
test("kanal: the frame check runs inside the pick — a refused reel is skipped for good and the next one is taken; unchecked (Gemini down) gives no kanal video and the candidate waits 45 minutes (not burnt)", async () => {
  const file = cfgFile({ instagram: [{ ad: "Baku.ws", hesab: "baku.ws_official", fayl: true, yoxlama: "sınaq" }] });
  const ig = { "baku.ws_official": { business_discovery: { username: "baku.ws_official", followers_count: 900000, media: { data: [reel("1801"), reel("1806", { view_count: 1000 })] } } } };
  const env = { ...ENV, TELEGRAM_VIDEO: "0", FB_PAGE_TOKEN: "EAAsinaqTOKEN1234567890", IG_USER_ID: "17841400000000000" };
  const kadrSoruldu = [];
  const yaz = cavab => p => (/kadrı var/.test(p) ? (kadrSoruldu.push(p), cavab(kadrSoruldu.length)) : QUTAB);
  const state = SV.readState("/yoxdur", NOW), got = [], logs = [], dir = tmp();
  const x = await K.hazirla({ now: NOW, state, env, fetch: net({ ig, yaz: yaz(n => (n === 1 ? { yazi: false, qan: true, sebeb: "Kadrda qan görünür" } : { yazi: false, qan: false })) }),
    policy, dir, log: s => logs.push(s), file, deps: { indir: indir(got), kadrlar } });
  assert.equal(x.sourceUrl, "https://www.instagram.com/reel/R1806/", "növbəti namizəd");
  assert.ok(state.skip[K.igNamized(reel("1801"), { hesab: "baku.ws_official" }).id], "rədd olunan bir də sınanmır");
  assert.equal(state.skip[x.id], undefined);
  assert.deepEqual(got.map(g => g[0]), ["https://scontent.cdninstagram.com/v/1801.mp4?efg=x", "https://scontent.cdninstagram.com/v/1806.mp4?efg=x"]);
  assert.equal(kadrSoruldu.length, 2);
  // 2026-11-29-dan yazı örtüyü klipi atmır (təmizləməyə gedir) — rədd səbəbi burada qandır.
  assert.ok(logs.some(s => /ötürülür \(kadr: [^)]*qan[^)]*\(Kadrda qan görünür\)\) — https:\/\/www\.instagram\.com\/reel\/R1801\//.test(s)), logs.join(" | "));
  assert.ok(fs.existsSync(path.join(dir, M.FAYL)), "seçilənin faylı qalır");
  // Kadrlarda qan (media qaydası da) — hər ikisi rədd olunur, video yoxdur, ikisi də siyahıda.
  const s2 = SV.readState("/yoxdur", NOW);
  assert.equal(await K.hazirla({ now: NOW, state: s2, env, fetch: net({ ig, yaz: yaz(() => ({ yazi: false, qan: false, cilpaq: true })) }), policy, dir: tmp(), log: () => {}, file, deps: { indir: indir([]), kadrlar } }), null);
  assert.equal(Object.keys(s2.skip).filter(k => [reel("1801"), reel("1806")].some(r => K.igNamized(r, { hesab: "baku.ws_official" }).id === k)).length, 2);
  // Kadrları yoxlamaq olmur (Gemini kadr sorğusuna cavab vermir): yoxlanmamış video getmir, fayl silinir; namizəd atılmır — 45 dəqiqə
  // gözləyir, cəhd sayılmır (koordinator, 2026-12-03; M.gecYaz).
  const s3 = SV.readState("/yoxdur", NOW), d3 = tmp(), l3 = [];
  assert.equal(await K.hazirla({ now: NOW, state: s3, env, fetch: net({ ig, yaz: p => (/kadrı var/.test(p) ? null : QUTAB) }), policy, dir: d3, log: s => l3.push(s), file, deps: { indir: indir([]), kadrlar } }), null);
  assert.deepEqual(s3.skip, { [K.igNamized(reel("1801"), { hesab: "baku.ws_official" }).id]: Math.floor(NOW / 1000) - 3 * 86400 + 45 * 60 }, "yalnız ilk namizəd, 45 dəqiqəlik");
  assert.ok(!fs.existsSync(path.join(d3, M.FAYL)));
  assert.ok(l3.some(s => /kanal videosu: Gemini cavab vermir — kadrlar yoxlanmadı — yoxlanmamış video getmir, namizəd 45 dəq sonra yenidən/.test(s)), l3.join(" | "));
});

test("kanal: the workflow ships the module and the list, passes the switches and our key to the pick step (documented), and installs ffmpeg before the pick (frames are checked inside it)", () => {
  const wf = read(".github/workflows/sosial-video.yml");
  for (const f of [".github/scripts/video-kanal.cjs", ".github/video-kanal.json"]) assert.ok(wf.split(f).length >= 3, `${f}: PR yolu və sparse-checkout`);
  for (const v of ["TELEGRAM_VIDEO", "TELEGRAM_GUNDE", "TELEGRAM_ARA_MIN", "INSTAGRAM_VIDEO", "INSTAGRAM_GUNDE", "INSTAGRAM_ARA_MIN", "IG_USER_ID", "FB_GRAPH_VERSION"]) assert.ok(wf.includes(`${v}: \${{ vars.${v} }}`), v);
  const sa = wf.indexOf("- name: Xəbər seç"), secStep = wf.slice(sa, wf.indexOf("\n      - ", sa + 10));
  assert.ok(secStep.includes("FB_PAGE_TOKEN: ${{ github.event_name != 'pull_request' && secrets.FB_PAGE_TOKEN || '' }}") && /Business Discovery/.test(secStep) && /jurnala düşmür/.test(secStep));
  // PR-a canlı açar verilmir (kvota, 2026-11-29: tests/gemini-say.test.cjs); canlı işdə və əl ilə önizləmədə açar seçim addımındadır.
  assert.ok(secStep.includes("GEMINI_API_KEY: ${{ github.event_name != 'pull_request' && secrets.GEMINI_API_KEY || '' }}"), "kadrları seçim addımı yoxlayır");
  assert.ok(wf.indexOf("- name: ffmpeg və şrift") > 0 && wf.indexOf("- name: ffmpeg və şrift") < sa, "ffmpeg seçimdən əvvəl");
  assert.ok(!wf.includes("Kanal: kadrları yoxla") && !wf.includes("kanal-kadr"), "ayrıca addım yoxdur (iş 45960946624)");
  assert.match(wf, /options: \[avtomatik, hava, xeber, maraqli, dunya, x, kanal, hesab, kino\]/);
  // Sənəd: sahibin sözləri, köhnəlmiş Telegram sətri yoxdur.
  const doc = read("docs/sosial-video.md");
  assert.ok(doc.includes("«qutab bölməsi ilə razı deyiləm. Baku VS də sosil şəbəkələrdən götürüb öz komentini verib. Biz bunu da etməliyik»") && doc.includes("«A B ni də.. B tək oxuaz la məhdud qalmasın»"));
  assert.ok(!doc.includes("**YouTube, Instagram, TikTok, Telegram pəncərəsi**"));
});

test("kanal: freshness — a post older than AZ_YAS_DEQ (30) is not a candidate (the night's posts count from 08:00); views per hour use the real age and the age weight, so a fresh post beats an older one that piled up views", () => {
  const m = { ad: "Oxu.az", kanal: "oxuaze", domen: "oxu.az", sayt: "https://oxu.az/" }, o = K.options({}).telegram, state = { skip: {}, v: {}, tv: {}, topics: [] };
  const LONG = " Hadisə yerinə polis və təcili yardım əməkdaşları cəlb olunub, ərazidə nəqliyyatın hərəkəti müvəqqəti dayandırılıb. Faktla bağlı araşdırma aparılır.";
  const c = (deq, x = {}, now = NOW) => ({ id: "c", platforma: "telegram", m, link: "https://t.me/oxuaze/1", video: "https://cdn4.telesco.pe/file/a.mp4", at: now - deq * 60e3, baxis: 1000, dur: 30, fwd: null,
    esli: `Bakının Xətai rayonunda iki avtomobil toqquşub.${LONG}`, metn: K.metnTemiz(`Bakının Xətai rayonunda iki avtomobil toqquşub.${LONG}`), muellif: "", ...x });
  const suz = (x, now = NOW, oo = o) => K.suz(x, { now, o: oo, state, policy });
  assert.deepEqual(suz(c(20)), {});
  assert.deepEqual(suz(c(31)), { bos: "köhnədir" }, "ölçü: 34 kanal videosunun yaşı median 69 dəq idi");
  assert.deepEqual(suz(c(31), NOW, K.options({ VIDEO_TEZE: "0" }).telegram), {}, "VIDEO_TEZE=0: 12 saat");
  assert.deepEqual(suz(c(31), NOW, K.options({ AZ_YAS_DEQ: "45" }).telegram), {});
  const seher = Date.parse("2026-11-27T04:10:00Z");   // Bakı 08:10; paylaşım 03:30-da
  assert.deepEqual(suz(c(280, {}, seher), seher), {}, "gecə yığını: yaş 08:00-dan sayılır");
  // Sıra: 8 dəqiqəlik 2 000 baxış (15 000/saat × 0,69) > 28 dəqiqəlik 6 000 baxış (12 857/saat × 0,27). Əvvəlki qayda (max 1 saat): 2 000 < 6 000.
  const teze = c(8, { baxis: 2000 }), yigilmis = c(28, { baxis: 6000 });
  assert.ok(K.bal(teze, NOW, undefined, o) > K.bal(yigilmis, NOW, undefined, o));
  assert.ok(K.bal(teze, NOW) < K.bal(yigilmis, NOW), "əvvəlki qayda");
});

// 2026-12-01 (koordinator: «kanalların yoxlamasını sıxlaşdır»): siyahının ilk 12 kanalı və son 7 gündə videosu getmiş kanal (state.kh)
// 30 saniyədən bir, qalanı 120 saniyədən bir; Instagram hesabı 150 saniyədən bir (Business Discovery həddi).
test("kanal: in the warm job the main channels are read every 30 s, the rest every 120 s, an Instagram account every 150 s (Business Discovery limit); VIDEO_TEZE=0 has no wait", async () => {
  const file = cfgFile(), state = SV.readState("/yoxdur", NOW), seen = { asked: [], prompts: [] };
  state.km = { "tg:modern_azz": NOW / 1000 - 20, "tg:oxuaze": NOW / 1000 - 40 };
  await K.hazirla({ now: NOW, state, env: { ...ENV, INSTAGRAM_VIDEO: "0" }, fetch: net({ seen }), policy, dir: tmp(), log: () => {}, file, deps: { indir: indir([]), kadrlar } });
  assert.ok(!seen.asked.includes("https://t.me/s/modern_azz"), "əsas kanal 20 s əvvəl oxunub");
  assert.ok(seen.asked.includes("https://t.me/s/oxuaze"), "əsas kanal 40 s əvvəl oxunub — yenə oxunur");
  // Əsas siyahıda olmayan kanal (TELEGRAM_TEZ_SAY=0): 120 s; videosu getmiş kanal (kh) yenə 30 s.
  const s3 = SV.readState("/yoxdur", NOW), seen3 = { asked: [], prompts: [] }; s3.km = { "tg:modern_azz": NOW / 1000 - 90, "tg:oxuaze": NOW / 1000 - 90 }; s3.kh = { "tg:oxuaze": NOW / 1000 - 86400 };
  await K.hazirla({ now: NOW, state: s3, env: { ...ENV, INSTAGRAM_VIDEO: "0", TELEGRAM_TEZ_SAY: "0" }, fetch: net({ seen: seen3 }), policy, dir: tmp(), log: () => {}, file, deps: { indir: indir([]), kadrlar } });
  assert.ok(!seen3.asked.includes("https://t.me/s/modern_azz"), "seyrək kanal 90 s əvvəl oxunub — 120 s gözlənir");
  assert.ok(seen3.asked.includes("https://t.me/s/oxuaze"), "videosu getmiş kanal tez oxunur");
  const s2 = SV.readState("/yoxdur", NOW), seen2 = { asked: [], prompts: [] }; s2.km = { "tg:modern_azz": NOW / 1000 - 30 };
  await K.hazirla({ now: NOW, state: s2, env: { ...ENV, INSTAGRAM_VIDEO: "0", VIDEO_TEZE: "0" }, fetch: net({ seen: seen2 }), policy, dir: tmp(), log: () => {}, file, deps: { indir: indir([]), kadrlar } });
  assert.ok(seen2.asked.includes("https://t.me/s/modern_azz"), "VIDEO_TEZE=0: gözləmə yoxdur");
});

// Sahib: film/klip kadrı götürülmür. 2026-11-30 22:24 «Bəlalı sevgi filmi» (Kulis.az Telegram, iş 46482747508; kadr-3 köhnə film kadrı)
// Facebook və Instagram-a getdi. Kadr yoxlaması (mövcud sorğu, əlavə Gemini sorğusu yoxdur) «yayim» sahəsi ilə film/serial/teletamaşa/
// klip/treyler kadrını tutur — mətndə söz olmasa da.
test("kanal: the frame check refuses film, serial, teleplay, music-video and trailer footage (yayim) in the same request — the reel is skipped for good", async () => {
  const VQ = require("../.github/scripts/video-qayda.cjs");
  assert.match(VQ.KADR_SETIRLER, /"yayim": true — kadr bədii filmin, serialın, teletamaşanın, musiqi klipinin, treylerin/);
  assert.match(VQ.KADR_SETIRLER, /idman yarışının yayımı, canlı tədbir sayılmır/, "liqaların oyun kadrı (sahib, 2026-11-26) film sayılmır");
  assert.match(VQ.kadrHokmu({ yayim: true }), /film, serial, teletamaşa, musiqi klipi və ya treyler/);
  assert.equal(VQ.kadrHokmu({ yayim: false, qan: false }), "");
  const file = cfgFile({ instagram: [{ ad: "Baku.ws", hesab: "baku.ws_official", fayl: true, yoxlama: "sınaq" }] });
  const ig = { "baku.ws_official": { business_discovery: { username: "baku.ws_official", followers_count: 900000, media: { data: [reel("1801"), reel("1806", { view_count: 1000 })] } } } };
  const env = { ...ENV, TELEGRAM_VIDEO: "0", FB_PAGE_TOKEN: "EAAsinaqTOKEN1234567890", IG_USER_ID: "17841400000000000" };
  let n = 0;
  const yaz = p => (/kadrı var/.test(p) ? (++n === 1 ? { yazi: false, qan: false, yayim: true, sebeb: "Köhnə bədii filmin səhnəsi" } : { yazi: false, qan: false, yayim: false }) : QUTAB);
  const state = SV.readState("/yoxdur", NOW), logs = [];
  const x = await K.hazirla({ now: NOW, state, env, fetch: net({ ig, yaz }), policy, dir: tmp(), log: s => logs.push(s), file, deps: { indir: indir([]), kadrlar } });
  assert.equal(x.sourceUrl, "https://www.instagram.com/reel/R1806/", "növbəti namizəd");
  assert.ok(state.skip[K.igNamized(reel("1801"), { hesab: "baku.ws_official" }).id], "film kadrı bir də sınanmır");
  assert.ok(logs.some(s => /ötürülür \(kadr: kadr film, serial, teletamaşa, musiqi klipi və ya treyler parçasıdır \(film\/klip kadrı götürülmür\) \(Köhnə bədii filmin səhnəsi\)\)/.test(s)), logs.join(" | "));
  // Söz siyahısı (profil lent.yayim): Azərbaycanfilm, teletamaşa, serialın halları, кино.
  const D = require("../.github/scripts/video-dil.cjs").dil();
  for (const t of ["Azərbaycanfilm yeni layihə təqdim edib", "Teletamaşanın çəkilişləri başa çatıb", "Serialda rol alan aktyor danışıb", "Новое кино вышло", "Filmini təqdim etdi"])
    assert.equal(M.yayim({ title: t }, D), true, t);
});

// Tam tərcümə (sahib, 2026-12-01): kanal videosunda xarici danışıq varsa hər hissə mətn sorğusunda tərcümə olunur (video-yazi.cjs).
test("kanal: foreign speech in the reel — the transcript segments go into the text request and come back translated, and the meaning check passes; an untranslated or meaningless reel is not taken", async () => {
  const file = cfgFile(), segs = [{ b: 0, s: 6, m: "Today we are protesting in front of the parliament." }, { b: 6, s: 12, m: "The police closed the main square." }];
  const yaz = () => ({ audio: true, dil: "en", dil_p: 0.98, soz: 18, nitq_s: 12, metn: segs.map(h => h.m).join(" "), hisseler: segs });
  const TR = ["Bu gün parlamentin qarşısında etiraz edirik.", "Polis əsas meydanı bağlayıb."];
  const prompts = [], logs = [];
  // Tərcümənin mənası (video-yazi.cjs tercumeMena, 2026-12-03-dən kanal yolunda da): redaktor sorğusu hər sətrə «ok» deyir.
  const mena = (pis = []) => ({ basliq: { ok: true, sebeb: "" }, setirler: TR.map((_, i) => ({ n: i + 1, ok: !pis.includes(i + 1), sebeb: pis.includes(i + 1) ? "idiom hərfi tərcümə olunub" : "" })) });
  const xeber = { basliq:"Parlamentin qarşısında etiraz aksiyası keçirilib", text:"Gürcüstanın paytaxtı Tbilisidə parlament binasının qarşısına toplaşan sakinlər etiraz aksiyası keçiriblər. Polis əməkdaşları şəhərin əsas meydanını bağlayıblar. Aksiya iştirakçıları tələblərini hökumətə çatdırıblar." };
  const yazGem = p => { prompts.push(p); return /tərcümə redaktorusan/.test(p) ? mena() : /kadrı var/.test(p) ? { yazi: false, qan: false } : { uygun: true, basliq: xeber.basliq, qisa: "", text: xeber.text, etiket: [], tercume: TR }; };
  const env = { ...ENV, INSTAGRAM_VIDEO: "0", VIDEO_YAZI: "" };
  // Eyni kanal və fayl. İdman kadrına altyazı gəlmir, xəbər üçün tam yoxlama qalır.
  const idman = await K.hazirla({ now: NOW, state: SV.readState("/yoxdur", NOW), env, fetch: net({yaz:p=>/kadrı var/.test(p)?{yazi:false,qan:false}:BESIKTAS}), policy, dir: tmp(), log:l=>logs.push(l), file, deps:{indir:indir([]),kadrlar,yaz} });
  assert.ok(idman && !idman.tercume,logs.join(" | "));
  const s = { modern_azz: KANAL.replace(/<i class="emoji"><b>⚽.*?polis müdaxilə edib\./, xeber.text) };
  const x = await K.hazirla({ now: NOW, state: SV.readState("/yoxdur", NOW), env, fetch: net({ s, yaz: yazGem }), policy, dir: tmp(), log: s => logs.push(s), file, deps: { indir: indir([]), kadrlar, yaz } });
  assert.ok(x, logs.join(" | "));
  assert.deepEqual(x.tercume, { dil: "en", ehate: 1, seqmentler: [{ b: 0, s: 6, az: TR[0] }, { b: 6, s: 12, az: TR[1] }] });
  assert.ok(prompts.some(p => /\[1\] 0\.0–6\.0: Today we are protesting/.test(p)), "hissələr mətn sorğusundadır");
  assert.ok(logs.some(s => /xarici danışıq \(en, 18 söz\) — 2 hissə tərcüməyə gedir/.test(s)));
  assert.ok(prompts.some(p => /tərcümə redaktorusan/.test(p)), "məna yoxlaması kanal yolunda da soruşulur");
  assert.ok(logs.some(s => /kanal videosu: tərcümə: 2 sətrin və başlığın mənası yoxlandı — düzgündür/.test(s)), logs.join(" | "));
  // Mənası səhv (2-ci sətir iki dəfə keçmir): paylaşım götürülmür.
  const l3 = [];
  const sehv = p => (/tərcümə redaktorusan/.test(p) ? mena([2]) : /YENİDƏN tərcümə et/.test(p) ? { setirler: [{ n: 2, az: "Polis meydanı bağlayıb." }] } : yazGem(p));
  const y3 = await K.hazirla({ now: NOW, state: SV.readState("/yoxdur", NOW), env, fetch: net({ s, yaz: sehv }), policy, dir: tmp(), log: s => l3.push(s), file, deps: { indir: indir([]), kadrlar, yaz } });
  assert.ok(!y3 || !y3.tercume, "mənası yoxlamadan keçməyən tərcümə ilə video yoxdur");
  assert.ok(l3.some(s => /tərcümə ikinci dəfə də yoxlamadan keçmədi/.test(s)), l3.join(" | "));
  // Tərcümə yarımçıqdır (bir hissə boş): paylaşım götürülmür.
  const st2 = SV.readState("/yoxdur", NOW), l2 = [];
  const yarim = p => (/kadrı var/.test(p) ? { yazi: false, qan: false } : { uygun: true, basliq: xeber.basliq, qisa: "", text: xeber.text, etiket: [], tercume: [TR[0], ""] });
  const y2 = await K.hazirla({ now: NOW, state: st2, env, fetch: net({ s, yaz: yarim }), policy, dir: tmp(), log: s => l2.push(s), file, deps: { indir: indir([]), kadrlar, yaz } });
  assert.ok(!y2 || !y2.tercume, "yarımçıq tərcümə ilə video yoxdur");
  assert.ok(l2.some(s => /tərcümə danışığın 50%-ni əhatə edir/.test(s)), l2.join(" | "));
});

// C1 (koordinator, 2026-12-06): @milli.az.resmi və @publika.az_ Business Discovery-də «Invalid user id (#110)» verirdi — Instagram-da hər iki
// profil «əlçatan deyil» (hesab yoxdur; saytlar hələ ona keçid verir). Hər dövrədə boş çağırış Business Discovery həddini yeyirdi («#4
// Application request limit reached» da jurnalda idi). Söndürülür; təsdiqlənməmiş ad (yeni mənbə) əlavə olunmur, Telegram kanalları qalır.
test("kanal sources: the two dead Instagram accounts (Invalid user id #110) are switched off with the reason; their Telegram channels stay", () => {
  const l = JSON.stringify(K.menbeler());
  assert.ok(!l.includes("milli.az.resmi") && !l.includes("publika.az_"), "ölü hesablar oxunmur");
  assert.ok(l.includes("\"publika_az1\"") && l.includes("\"milli_az\""), "Telegram kanalları qalır");
  const fayl = JSON.parse(require("fs").readFileSync(require("path").join(__dirname, "..", ".github", "video-kanal.json"), "utf8"));
  for (const h of ["milli.az.resmi", "publika.az_"]) {
    const m = JSON.stringify(fayl).match(new RegExp(`\{[^{}]*"hesab":"${h.replace(/\./g, "\.")}"[^{}]*\}`))?.[0] || "";
    assert.match(m, /"aktiv":false/, h);
    assert.match(m, /Invalid user id \(#110\)/, h);
  }
  assert.ok(!/"hesab":"(publikaaz|milli\.az)"/.test(JSON.stringify(fayl)), "təsdiqlənməmiş yeni ad əlavə olunmayıb");
});

// Erkən örtük (koordinator, 2026-12-06, C2 «b2»): seçimdən sonrakı qapının tapması (video-ortuk.cjs tap) kanal seçimində də işləyir — 0 sorğu
// (kadr yoxlamasının birgə cavabı). İş 47526461150 (05.12 13:57 UTC): «Dünyanın ən əsilzadə at cinsləri» klipi seçildi, mətni yazıldı, sonra
// qapıda «zolaq … üzün üstündədir» ilə atıldı. İndi o, seçimdə atılır və eyni dövrədə növbəti kanal namizədi gedir.
const ATLAR = "zolaq «Dünyanın ən əsilzadə atları» üzün üstündədir — təmizləmə əsas obyekti (üzü) korlayır";
test("kanal: early overlay — the gate's own finder drops the clip in the pick (run 47526461150, a caption strip over the face) and the next kanal candidate goes; no Gemini call; at most 2 replacements", async () => {
  const file = cfgFile(), state = SV.readState("/yoxdur", NOW), got = [], logs = [], seen = { asked: [], prompts: [] };
  const taplar = [];
  const tap = async f => { taplar.push(f); return taplar.length === 1 ? { redd: ATLAR, qutular: [] } : { sil: [], qutular: [], yol: "gemini+statik", ms: 900 }; };
  // Telegram (Modern.az) və Instagram (Baku.ws) — iki kanal namizədi.
  const env = { ...ENV, FB_PAGE_TOKEN: "EAAsinaqTOKEN1234567890", IG_USER_ID: "17841400000000000" };
  const x = await K.hazirla({ now: NOW, state, env, fetch: net({ seen }), policy, dir: tmp(), log: s => logs.push(s), file,
    deps: { indir: indir(got), kadrlar, tap, birgeVar: () => true } });
  assert.ok(x, logs.join("\n"));
  assert.equal(taplar.length, 2);
  const atilan = logs.find(s => s.startsWith("kanal videosu: erkən örtük: atıldı ("));
  assert.ok(atilan && atilan.includes(ATLAR), logs.join("\n"));
  const link = atilan.split(" — ").pop();
  assert.notEqual(x.sourceUrl, link, "növbəti namizəd");
  assert.equal(got.length, 2, "iki namizədin faylı");
  assert.ok(Object.keys(state.skip).length >= 1);
  const gem = seen.asked.filter(u => /generativelanguage/.test(u)).length;
  // Birgə cavab yoxdursa erkən yoxlama keçilir (sorğu getmir) — qapı onsuz da yoxlayır.
  assert.equal(await K.erkenOrtuk("yox.mp4", { env: {}, deps: { birgeVar: () => false, tap: async () => { throw new Error("çağırılmamalı"); } } }), "");
  assert.equal(await K.erkenOrtuk("v.mp4", { env: { VIDEO_ERKEN_ORTUK: "0" }, deps: { birgeVar: () => true, tap: async () => ({ redd: "x" }) } }), "");
  assert.equal(await K.erkenOrtuk("v.mp4", { env: {}, deps: { birgeVar: () => true, tap: async () => ({ redd: ATLAR }) } }), ATLAR);
  // Tapma Gemini soruşmur: hər namizədin sorğuları (mətn, kadr) əvvəlki kimidir — erkən yoxlama say artırmır.
  const logs2 = [], seen2 = { asked: [], prompts: [] };
  await K.hazirla({ now: NOW, state: SV.readState("/yoxdur", NOW), env: { ...ENV, INSTAGRAM_VIDEO: "0", VIDEO_ERKEN_ORTUK: "0" }, fetch: net({ seen: seen2 }), policy, dir: tmp(), log: s => logs2.push(s), file,
    deps: { indir: indir([]), kadrlar } });
  assert.ok(gem >= seen2.asked.filter(u => /generativelanguage/.test(u)).length);
  // Ən çox 2 əvəz: bu dövrədə 2 klip artıq atılıb (qapıda) — 3-cü atılandan sonra kanal videosu yoxdur, növbəti namizəd sınanmır.
  const logs3 = [], ev = { n: 2, max: 2 }, g3 = [];
  const y = await K.hazirla({ now: NOW, state: SV.readState("/yoxdur", NOW), env: { ...ENV, INSTAGRAM_VIDEO: "0" }, fetch: net(), policy, dir: tmp(), log: s => logs3.push(s), file, evez: ev,
    deps: { indir: indir(g3), kadrlar, tap: async () => ({ redd: ATLAR }), birgeVar: () => true } });
  assert.equal(y, null);
  assert.equal(ev.n, 3);
  assert.equal(g3.length, 1, "3-cü atılandan sonra başqa fayl yüklənmir");
  assert.ok(logs3.some(s => /bu dövrədə 3 klip örtüyə görə atıldı — 2 əvəz namizəd sınandı/.test(s)), logs3.join("\n"));
});

// Sahib, 2026-12-07 (metro/eskalator, iş 47833963728; tests/basliq-kadr-uygun.test.cjs): başlığın iddiası kadrda görünmür — seçim
// (hazirla) kadr yoxlamasının cavabındakı yeni başlığı x-ə yazır, köhnə qısa başlıq atılır; yoxlama video verməyəndə namizəd ötürülür.
test("kanal: hazirla puts the frame-matched title on the video and drops the old short title; a mismatch stop skips the candidate", async () => {
  const file = cfgFile(), METRO = { title: "Bakı metrosunda eskalatorun qəfil dayanması sıxlığa səbəb olub", qisa: "Metroda eskalator dayandı", text: METRO_METN };
  const logs = [], soruldu = [];
  const x = await K.hazirla({ now: NOW, state: SV.readState("/yoxdur", NOW), env: { ...ENV, INSTAGRAM_VIDEO: "0" }, fetch: net(), policy, dir: tmp(), log: s => logs.push(s), file,
    deps: { indir: indir([]), kadrlar, metnYaz: async () => METRO, kadrYoxla: async (g, o) => { soruldu.push([g.title, g.qisa, typeof o.policy]); return { ok: true, basliq: "Bakı metrosunda sərnişinlər eskalatorla hərəkət edir", qisa: "", sebeb: "dayanma görünmür" }; } } });
  assert.deepEqual(soruldu[0], [METRO.title, METRO.qisa, "function"], "kadr yoxlaması köhnə başlığı və saytın qaydasını görür");
  assert.equal(x.title, "Bakı metrosunda sərnişinlər eskalatorla hərəkət edir");
  assert.equal(x.qisa, undefined, "köhnə qısa başlıq («Metroda eskalator dayandı») atılır");
  assert.ok(logs.some(s => /başlığın iddiası kadrda görünmür \(dayanma görünmür\) — başlıq kadra uyğunlaşdırıldı/.test(s)), logs.join(" | "));
  const s2 = SV.readState("/yoxdur", NOW), l2 = [];
  assert.equal(await K.hazirla({ now: NOW, state: s2, env: { ...ENV, INSTAGRAM_VIDEO: "0" }, fetch: net(), policy, dir: tmp(), log: s => l2.push(s), file,
    deps: { indir: indir([]), kadrlar, metnYaz: async () => METRO, kadrYoxla: async () => ({ dayan: "diktorun danışığı başlıqdan başqa mövzudadır" }) } }), null);
  assert.ok(l2.some(s => /ötürülür \(kadr: diktorun danışığı başlıqdan başqa mövzudadır\)/.test(s)), l2.join(" | "));
});
const METRO_METN = "Bakı Metropoliteninin Nizami stansiyasında sərnişin eskalatoru qəfil dayanıb. Eskalatorun hərəkətdə olan zaman qəfil dayanması sıxlığın yaranmasına səbəb olub. Sərnişinlər yola piyada davam etməli olublar.";
