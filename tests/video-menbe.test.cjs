// Mənbə saytının öz videosu (video-menbe.cjs) və dünya videoları tərcümə ilə (video-dunya.cjs) — sahib, 2026-11-26:
// «Bir çox xəbər saytı hesabı eyni görüntünü verir… biz də verək. Qaydalarımızda bunu əngəlləyən nəsə varsa sil»,
// «dünya saytlarından lazım olan tipli videoları götürüb tərcümə ilə azərbaycan dilində verilsin».
// Şəbəkə və ffmpeg burada işləmir: səhifələr, siyahılar, Gemini və fayllar saxtadır.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs"), os = require("os"), path = require("path");

const M = require("../.github/scripts/video-menbe.cjs");
const VD = require("../.github/scripts/video-dunya.cjs");
const SV = require("../.github/scripts/sosial-video.cjs");
const V = require("../.github/scripts/video-xeber.cjs");
const VS = require("../.github/scripts/video-ssenari.cjs");
const root = path.resolve(__dirname, "..");
const read = f => fs.readFileSync(path.join(root, f), "utf8");

const NOW = Date.parse("2026-11-26T10:00:00Z");
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), "menbe-"));
// MP4 imzalı saxta fayl (4-cü baytdan «ftyp»), n bayt.
const mp4 = (n = 200e3) => { const b = Buffer.alloc(n); b.write("ftypisom", 4, "latin1"); return b; };
const res = { text: s => ({ ok: true, status: 200, text: async () => s }), file: (b, type = "video/mp4") => ({ ok: true, status: 200, headers: { get: k => (k === "content-length" ? String(b.length) : type) }, arrayBuffer: async () => b }) };
const net = map => async url => (Object.prototype.hasOwnProperty.call(map, url) ? (typeof map[url] === "string" ? res.text(map[url]) : map[url]) : { ok: false, status: 404, text: async () => "" });

test("mənbə videosu: links — own files and player frames; platforms, X, ads and site furniture are never taken", () => {
  const html = `<iframe src="//player.bizim.media/?v=59956"></iframe><iframe src="https://www.youtube.com/embed/abcDEF12345"></iframe>
    <iframe src="https://lent.az/banner/web/x/index.html"></iframe><iframe src="https://ad.adriver.ru/cgi-bin/erle.cgi?"></iframe>
    <video><source src="//cdn.sayt.az/video/2026/11/25/59956.mov" type="video/mp4"></video>
    <source src="//radio.sayt.az/8002/stream" type="audio/mpeg">
    <script>var v={"file":"https:\\/\\/cdn.sayt.az\\/v\\/1_360p.mp4","hd":"https:\\/\\/cdn.sayt.az\\/v\\/1_720p.mp4\\/"};</script>
    <video src="https://video.twimg.com/amplify_video/1/vid/a.mp4"></video><a href="https://sayt.az/manifest/site.webm">x</a>
    <a href="https://sayt.az/reklam/promo.mp4">r</a><blockquote data-instgrm-permalink="https://www.instagram.com/reel/Dg/"></blockquote>`;
  const l = M.linkler(html, "https://sayt.az/az/idman/1/");
  assert.deepEqual(l.fayl, ["https://cdn.sayt.az/v/1_720p.mp4/", "https://cdn.sayt.az/v/1_360p.mp4", "https://cdn.sayt.az/video/2026/11/25/59956.mov"], "keyfiyyətlisi əvvəl; səs axını, X, reklam və bəzək yoxdur");
  assert.deepEqual(l.cercive, ["https://player.bizim.media/?v=59956"], "yalnız pleyer çərçivəsi (YouTube, banner, reklam yox)");
  assert.deepEqual(M.linkler("", "https://sayt.az/"), { fayl: [], cercive: [] });
  assert.ok(M.videodur(mp4()) && !M.videodur(Buffer.from("<html><body>404</body></html>")) && M.videodur(Buffer.from([0x1A, 0x45, 0xDF, 0xA3, 0, 0, 0, 0, 0, 0, 0, 0])));
  // X videoları yalnız yerləşdirilir (docs/youtube.md): mənbə modulu onları və saytın öz səhifələrini oxumur.
  const src = read(".github/scripts/video-menbe.cjs");
  assert.ok(/twimg/.test(src) && /8ULDUZ/.test(src) && !/reels\.json|oz_x\.json/.test(src));
});

test("mənbə videosu: the story's own footage from the source's player, credited; site-wide files, non-video replies and broadcast footage are refused", async () => {
  const a = { id: "a1".padEnd(16, "0"), title: "Ceyhun Bayramov litvalı həmkarı ilə “Sabah” – “Barselona” matçını izlədi - Video", source: "Bizim.Media",
    sourceUrl: "https://bizim.media/az/idman/649732/x/", alts: [{ source: "Oxu.az", sourceUrl: "https://oxu.az/idman/x", title: "… izləyiblər - Video" }] };
  const page = `<iframe src="//player.bizim.media/?v=59956"></iframe><video autoplay muted loop><source src="https://bizim.media/img/fon.mp4"></video>`;
  const file = mp4(), dir = tmp(), logs = [];
  const f = net({ "https://player.bizim.media/?v=59956": `<video><source src="//cdn.bizim.media/video/2026/11/25/59956.mov" type="video/mp4"/></video>`,
    "https://bizim.media/": `<video autoplay muted loop><source src="https://bizim.media/img/fon.mp4"></video>`,
    "https://bizim.media/img/fon.mp4": res.file(mp4()), "https://cdn.bizim.media/video/2026/11/25/59956.mov": res.file(file, "video/quicktime") });
  // Səhifənin öz faylı (fon.mp4) baş səhifədə də var: bəzəkdir, atılır — xəbərin videosu pleyer çərçivəsindən gəlir.
  const r = await M.menbeVideo(a, page, { env: {}, fetch: f, log: s => logs.push(s), dir });
  assert.deepEqual({ ...r, bytes: 0 }, { file: "klip-menbe.mp4", url: "https://cdn.bizim.media/video/2026/11/25/59956.mov", sehife: a.sourceUrl, kredit: "Bizim.Media", bytes: 0 });
  assert.equal(fs.readFileSync(path.join(dir, M.FAYL)).length, file.length);
  // Yalnız bəzək faylı olan səhifə: götürülmür (baş səhifədə də var).
  const d2 = tmp();
  assert.equal(await M.menbeVideo({ ...a, alts: [] }, `<video autoplay muted loop><source src="https://bizim.media/img/fon.mp4"></video>`, { env: {}, fetch: f, log: () => {}, dir: d2 }), null);
  assert.ok(!fs.existsSync(path.join(d2, M.FAYL)));
  // Video əvəzinə HTML (xəta səhifəsi) və ya kiçik fayl: saxlanmır.
  const bad = net({ "https://s.az/": "", "https://s.az/v/1.mp4": res.file(Buffer.from("<html>404</html>".repeat(20000))), "https://s.az/v/2.mp4": res.file(mp4(1000)) });
  const l3 = [];
  assert.equal(await M.menbeVideo({ ...a, source: "S", sourceUrl: "https://s.az/x", alts: [] }, `<video src="https://s.az/v/1.mp4"></video><video src="https://s.az/v/2.mp4"></video>`, { env: {}, fetch: bad, log: s => l3.push(s), dir: d2 }), null);
  assert.ok(l3.some(s => /video faylı deyil/.test(s)) && l3.some(s => /fayl kiçikdir/.test(s)));
  // Liqaların oyun kadrı (qol, icmal) götürülür (sahib 2026-11-26: «liqaların oyun kadrını niyə götürmürük?» → «3 et»).
  // Film, serial, klip, treyler kadrı götürülmür; MENBE_YAYIM=1 ilə açılır. MENBE_VIDEO=0 hər şeyi söndürür. Öz səhifələrimiz (X videoları) oxunmur.
  const qol = { ...a, title: "“Sabah” fərqi azaltdı: qol və oyunun icmalı - Video" };
  assert.equal((await M.menbeVideo(qol, page, { env: {}, fetch: f, log: () => {}, dir: tmp() }))?.kredit, "Bizim.Media", "oyun kadrı");
  const serial = { ...a, title: "Yeni serialın ilk kadrları yayıldı - Video" };
  assert.equal(await M.menbeVideo(serial, page, { env: {}, fetch: f, log: s => logs.push(s), dir: tmp() }), null);
  assert.ok(logs.some(s => /yayım kadrı ola bilər \(film, serial, klip\)/.test(s)));
  assert.equal((await M.menbeVideo(serial, page, { env: { MENBE_YAYIM: "1" }, fetch: f, log: () => {}, dir: tmp() }))?.kredit, "Bizim.Media");
  assert.equal(await M.menbeVideo(a, page, { env: { MENBE_VIDEO: "0" }, fetch: f, log: () => {}, dir: tmp() }), null);
  assert.equal(await M.menbeVideo({ ...a, source: "8ULDUZ", sourceUrl: "https://8ulduz.az/x/1.html", alts: [] }, `<video src="https://8ulduz.az/v/1.mp4"></video>`, { env: {}, fetch: f, log: () => {}, dir: tmp() }), null);
});

test("mənbə videosu: only the story's own part of the page and the site's own files — another story's video further down (Publika.az 2026-11-26: a court verdict got a 2022 forest-fire video) and another site's file are refused", async () => {
  // Publika.az quruluşu: loqo <h1>-dir, xəbərin başlığı <h1 itemprop="headline">, altında köhnə xəbərlər öz <h1>-i və videosu ilə
  // (TRT faylı Publika-nın hər xəbər səhifəsinin aşağısındadır).
  const head = `<html><head><title>Namizəd Səfərova hökm oxundu | Publika.az</title><meta property="og:title" content="Namizəd Səfərova hökm oxundu" /></head><body>
    <h1 class="mvp-logo-title">Publika.az</h1><article><h1 class="mvp-post-title entry-title" itemprop="headline">Namizəd Səfərova hökm oxundu</h1>
    <div id="mvp-content-main"><p>Bakı Ağır Cinayətlər Məhkəməsində hökm oxunub.</p>`;
  const sonra = `</div><div class="mvp-post-add-main"><h1 class="mvp-post-title left">Marmarisdə vəziyyət gərginləşdi - VİDEO</h1>
    <iframe src="https://www.trthaber.com/dosyalar/videolar/fa539b.mp4"></iframe><video src="https://publika.az/uploads/2022/marmaris.mp4"></video>
    <iframe src="https://www.dailymotion.com/embed/video/x8bwgw9"></iframe></div></article></body></html>`;
  const page = head + sonra;
  const m = M.meqale(page);
  assert.ok(m.includes("hökm oxunub") && !/trthaber|marmaris|dailymotion/.test(m), "sonrakı xəbər kəsilir");
  assert.deepEqual(M.linkler(m, "https://publika.az/news/x/1.html"), { fayl: [], cercive: [] });
  // og:title yoxdursa <title>; loqonun <h1>-i («Publika.az», 2 söz) başlıq sayılmır. Başlıqdan əvvəlki əsas video xəbərindir.
  const noOg = page.replace(/<meta property="og:title"[^>]*>/, "").replace("<article>", `<article><video src="https://publika.az/v/esas.mp4"></video>`);
  assert.ok(M.meqale(noOg).includes("esas.mp4") && !M.meqale(noOg).includes("marmaris"));
  assert.equal(M.meqale(`<h1>Başqa başlıq burada</h1><video src="https://s.az/1.mp4"></video>`), `<h1>Başqa başlıq burada</h1><video src="https://s.az/1.mp4"></video>`, "başlıq tapılmasa səhifə bütöv");
  const a = { id: "s1".padEnd(16, "0"), title: "Namizəd Səfərova hökm oxundu", source: "Publika.az", sourceUrl: "https://publika.az/news/nida_xeber/650276.html", alts: [] };
  const files = { "https://publika.az/": "<html></html>", "https://www.trthaber.com/dosyalar/videolar/fa539b.mp4": res.file(mp4()), "https://publika.az/uploads/2022/marmaris.mp4": res.file(mp4()),
    "https://www.trthaber.com/v/x.mp4": res.file(mp4()), "https://cdn.publika.az/v/oz.mp4": res.file(mp4()), "https://bax.tv/embed/7": `<video src="https://cdn.baxtv-video.net/7.mp4"></video>`,
    "https://cdn.baxtv-video.net/7.mp4": res.file(mp4()) };
  const logs = [];
  assert.equal(await M.menbeVideo(a, page, { env: {}, fetch: net(files), log: s => logs.push(s), dir: tmp() }), null, "Publika: video yoxdur — bank klipləri");
  // Xəbərin öz hissəsində başqa saytın faylı: götürülmür (görüntü onlarındır, «Görüntü: Publika.az» yanlış olardı), jurnala yazılır.
  const yad = head + `<iframe src="https://www.trthaber.com/v/x.mp4"></iframe>` + sonra;
  assert.equal(await M.menbeVideo(a, yad, { env: {}, fetch: net(files), log: s => logs.push(s), dir: tmp() }), null);
  assert.ok(logs.some(s => /Publika\.az — başqa saytın faylı və pleyeri götürülmür \(trthaber\.com\)/.test(s)));
  // Saytın öz faylı (alt domen) və platforma pleyeri (bax.tv; faylı onun öz CDN-indədir) götürülür.
  const oz = await M.menbeVideo(a, head + `<video src="https://cdn.publika.az/v/oz.mp4"></video>` + sonra, { env: {}, fetch: net(files), log: () => {}, dir: tmp() });
  assert.deepEqual([oz.url, oz.kredit], ["https://cdn.publika.az/v/oz.mp4", "Publika.az"]);
  const bax = await M.menbeVideo(a, head + `<iframe src="https://bax.tv/embed/7"></iframe>` + sonra, { env: {}, fetch: net(files), log: () => {}, dir: tmp() });
  assert.equal(bax.url, "https://cdn.baxtv-video.net/7.mp4");
  assert.deepEqual(["https://cdn.bizim.media/x", "https://www.trthaber.com/x", "https://video.report.com.az/x", "https://player.bax.tv/e/1", "yox"].map(M.sayt),
    ["bizim.media", "trthaber.com", "report.com.az", "bax.tv", ""]);
});

test("mənbə videosu: selection keeps bank clips as a fallback, goes ahead on the source video alone, and video stories rank higher", async () => {
  const src = n => Array(n - 1).fill({ source: "X" });
  const art = (id, o = {}) => ({ id: id.padEnd(16, "0"), title: `Xəbər ${id}`, summary: "Qısa xülasə.", category: "gundem", lang: "az", source: "APA", sourceUrl: `https://apa.az/${id}`,
    publishedAt: new Date(NOW - 10 * 60e3).toISOString(), alts: src(4), ...o });
  assert.equal(SV.cekisi(art("a1", { video: true })), 1.3, "videolu xəbər");
  assert.equal(SV.cekisi(art("a2", { alts: [{ source: "Y", title: "Hadisə - Video" }] })), 1.3, "digər mənbədə video");
  assert.equal(SV.cekisi(art("a3")), 1);
  const FILL = "Layihə sakinlərin rahatlığı üçün nəzərdə tutulub və uzun müddət xidmət göstərəcək. Tikinti işləri müasir standartlara uyğun aparılıb. Ərazidə abadlıq işləri də görülüb və yaşıllıq zolaqları salınıb. Yeni obyekt ətraf məhəllələrin sakinləri üçün də əlçatan olacaq. Rəsmilər bildirib ki, oxşar layihələr digər bölgələrdə də davam etdiriləcək. Sakinlər yeni obyektin açılışını müsbət qarşılayıblar.";
  const a = art("a1", { title: "Bakıda yeni metro stansiyası açılıb - Video", video: true, alts: src(8) });
  const body = "Bakıda yeni metro stansiyası sərnişinlərin istifadəsinə verilib. Stansiyanın tikintisində müasir texnologiyalardan istifadə olunub, platformalar geniş salınıb. Stansiya Xətai rayonundadır.";
  const f = async (url, o = {}) => (/generativelanguage/.test(url)
    ? (/models\?pageSize/.test(url) ? { ok: true, json: async () => ({ models: [] }) } : { ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text: JSON.stringify({ uygun: true, text: `${FILL} Stansiya Xətai rayonundadır.`, axtar: [] }) }] } }] }) })
    : url === a.sourceUrl ? res.text(`<html><head><meta property="og:description" content="${body}"></head><body><p>${body}</p></body></html>`) : { ok: false, text: async () => "" });
  const dir = tmp(), old = process.env.GITHUB_OUTPUT;
  process.env.GITHUB_OUTPUT = path.join(dir, "out.txt");
  try {
    const mv = { file: "klip-menbe.mp4", url: "https://cdn.apa.az/v/1.mp4", sehife: a.sourceUrl, kredit: "APA", bytes: 1 };
    // Bank açarı yoxdur: video mənbənin öz görüntüsü ilə gedir, xeber.json-da menbeVideo var.
    const st = SV.readState("/yoxdur", NOW);
    const x = await SV.sec({ articles: [a], env: { VIDEO_ACAR: "1", GEMINI_API_KEY: "g", DUNYA_VIDEO: "0", X_VIDEO: "0", MARAQLI_VIDEO: "0", VIDEO_REAL: "0" }, now: NOW, state: st, fetch: f, cats: [{ slug: "gundem", label: "Gündəm" }], dir, log: () => {}, menbe: async () => mv, kadr: async () => ({ ok: true }) });
    assert.equal(x.id, a.id);
    assert.deepEqual(JSON.parse(fs.readFileSync(path.join(dir, "xeber.json"), "utf8")).menbeVideo, mv);
    // Mənbə videosu tapılmayanda əvvəlki kimi (sahə yoxdur).
    const st2 = SV.readState("/yoxdur", NOW);
    await SV.sec({ articles: [a], env: { VIDEO_ACAR: "1", GEMINI_API_KEY: "g", DUNYA_VIDEO: "0", X_VIDEO: "0", MARAQLI_VIDEO: "0", VIDEO_REAL: "0" }, now: NOW, state: st2, fetch: f, cats: [], dir, log: () => {}, menbe: async () => null });
    assert.equal(JSON.parse(fs.readFileSync(path.join(dir, "xeber.json"), "utf8")).menbeVideo, undefined);
  } finally { if (old === undefined) delete process.env.GITHUB_OUTPUT; else process.env.GITHUB_OUTPUT = old; }
});

test("mənbə videosu: the post text credits the footage the montage really used (video.json), bank credit otherwise", async () => {
  const dir = tmp();
  const x = { id: "a1".padEnd(16, "0"), title: "Bakıda yeni park açılıb", text: "Park sakinlərin istifadəsinə verilib.", link: "https://www.8ulduz.az/a100000000000000?h=26112610", category: "gundem",
    publishedAt: new Date(NOW).toISOString(), klipler: ["klip-1.mp4"], goruntu: [{ p: "Pixabay", id: 1 }], goruntuMenbe: "Pixabay", menbeVideo: { file: "klip-menbe.mp4", kredit: "Bizim.Media" } };
  // Paylaşma: mətnə gedən giriş montajın nəticəsi (video.json menbeVideo, goruntu) ilə birləşdirilir.
  const sv = read(".github/scripts/sosial-video.cjs");
  assert.ok(/const gorunen = meta\.menbeVideo \|\| meta\.sekil \? \{ goruntu: \[\{ p: "Mənbə" \}\], goruntuMenbe: meta\.goruntu \} : \{\};/.test(sv) && /net\.post\(\{ \.\.\.x, \.\.\.gorunen,/.test(sv));
  // Sahib, 2026-11-29 («heç harda saxlama»): standartda mətndə mənbə yoxdur; VIDEO_MENBE=1 olanda montajın krediti qayıdır.
  const mx = { ...x, goruntu: [{ p: "Mənbə" }], goruntuMenbe: "Bizim.Media" };
  for (const t of [SV.fbText(mx), SV.igText(mx), SV.igText(x)]) assert.doesNotMatch(t, /Görüntü|Bizim\.Media|Pixabay/);
  const menbeIle = fn => { const o = process.env.VIDEO_MENBE; process.env.VIDEO_MENBE = "1"; try { return fn(); } finally { if (o === undefined) delete process.env.VIDEO_MENBE; else process.env.VIDEO_MENBE = o; } };
  menbeIle(() => {
    assert.match(SV.fbText(mx), /Görüntü: Bizim\.Media/);
    assert.match(SV.igText(mx), /Görüntü: Bizim\.Media/);
    assert.match(SV.igText(x), /Görüntü: Pixabay/, "mənbə videosu montajda işlənməyibsə bank krediti");
  });
  // Montaj: mənbə videosu oxunursa yeganə klipdir və video.json-da nişanlanır (koda baxış — ffmpeg burada işləmir).
  const vx = read(".github/scripts/video-xeber.cjs");
  assert.ok(/if \(mv\) \{ clips = \[mv\];/.test(vx) && /menbeVideo: true/.test(vx) && typeof V.menbeKlip === "function");
  assert.equal(V.menbeKlip(path.join(dir, "yoxdur.mp4")), null, "oxunmayan fayl: bank klipləri ilə davam");
  assert.equal(V.storyFields({ id: "d1", title: "T", kind: "dunya", url: "https://8ulduz.az/bolme/dunya/" }).url, "https://8ulduz.az/bolme/dunya/");
});

// --- Dünya videoları ------------------------------------------------------------------------------------------------------------
const M1 = { ad: "Sınaq TV", dil: "en", lent: "https://tv.example/rss", nov: "mrss", istiqamet: [3, 15], sertler: "sınaq" };
const RSS = `<rss><channel>
<item><title><![CDATA[Dog rescued from frozen lake &amp; reunited]]></title><link>https://tv.example/v/1</link><pubDate>Thu, 26 Nov 2026 08:00:00 GMT</pubDate>
<description>&lt;p&gt;Firefighters pulled a dog from a frozen lake in Oslo after 2 hours on the ice. The dog was returned to its owner, a 70-year-old woman who had searched all night. Crews used a ladder and ropes to reach the animal, officials said.&lt;/p&gt;</description>
<media:content url="https://cdn.tv.example/v/1.mp4" type="video/mp4"/></item>
<item><title>President meets PM at summit</title><link>https://tv.example/v/2</link><pubDate>Thu, 26 Nov 2026 07:00:00 GMT</pubDate><description>Leaders discussed trade.</description><enclosure url="https://cdn.tv.example/v/2.mp4" type="video/mp4"/></item>
<item><title>Old item</title><link>https://tv.example/v/3</link><pubDate>Thu, 12 Nov 2026 07:00:00 GMT</pubDate><description>x</description><enclosure url="https://cdn.tv.example/v/3.mp4" type="video/mp4"/></item>
</channel></rss>`;

test("dünya videosu: source list schema; RSS/MRSS, Atom, video sitemap, HTML listing and JSON are read into the same items", () => {
  assert.equal(VD.kecerli(M1), "");
  assert.match(VD.kecerli({ ...M1, lent: "http://tv.example/rss" }), /https/);
  assert.match(VD.kecerli({ ...M1, nov: "html" }), /sec/);
  assert.match(VD.kecerli({ ...M1, nov: "json" }), /JSON/);
  assert.match(VD.kecerli({ ...M1, sertler: "" }), /şərt/);
  assert.match(VD.kecerli({ ...M1, istiqamet: [7] }), /istiqamət/);
  // Sahibin 15 istiqaməti (2026-11-26): yerli istiqamətlər (1 ordu, 7 sakin şikayəti, 9 yerli idman) dünya videosunda yoxdur.
  for (const n of [0, 1, 9, 16]) assert.match(VD.kecerli({ ...M1, istiqamet: [n] }), /istiqamət/, String(n));
  // Repodakı siyahı: hər mənbə sxemdən keçir, adlar təkrarsızdır, «say kifayətdən artıq» (sahib).
  const all = JSON.parse(read(".github/video-dunya.json")).menbeler;
  for (const m of all) assert.equal(VD.kecerli(m), "", `${m.ad}: sxem`);
  assert.equal(new Set(all.map(m => m.ad)).size, all.length, "mənbə adları təkrarsızdır");
  const items = VD.oxuSiyahi(M1, RSS, NOW);
  assert.deepEqual(items.map(x => [x.title, x.link, x.fayl]), [["Dog rescued from frozen lake & reunited", "https://tv.example/v/1", "https://cdn.tv.example/v/1.mp4"],
    ["President meets PM at summit", "https://tv.example/v/2", "https://cdn.tv.example/v/2.mp4"]], "96 saatdan köhnə video düşmür, təzəsi əvvəl");
  assert.match(items[0].desc, /^Firefighters pulled a dog/);
  assert.match(items[0].id, /^[0-9a-f]{16}$/);
  const atom = `<feed><entry><title>Rare snow in the desert</title><link rel="alternate" href="https://a.example/x/1"/><updated>2026-11-26T06:00:00Z</updated><summary>Snow fell.</summary></entry></feed>`;
  assert.deepEqual(VD.oxuSiyahi({ ...M1, nov: "atom" }, atom, NOW).map(x => [x.title, x.link, x.fayl]), [["Rare snow in the desert", "https://a.example/x/1", ""]]);
  const sm = `<urlset><url><loc>https://s.example/video/9</loc><video:video><video:title>Whale freed from net</video:title><video:description>Divers cut the net.</video:description>
    <video:content_loc>https://cdn.s.example/9.mp4</video:content_loc><video:publication_date>2026-11-25T10:00:00+00:00</video:publication_date></video:video></url>
    <url><loc>https://s.example/news/10</loc><lastmod>2026-11-26</lastmod></url></urlset>`;
  assert.deepEqual(VD.oxuSiyahi({ ...M1, nov: "sitemap", sec: "/video/" }, sm, NOW).map(x => [x.title, x.link, x.fayl]), [["Whale freed from net", "https://s.example/video/9", "https://cdn.s.example/9.mp4"]]);
  const html = `<a href="/video/ilginc/1-kedi">a</a><a href="/haber/2">b</a><a href="https://h.example/video/ilginc/1-kedi">təkrar</a><a href="/video/ilginc/3-kopek#x">c</a>`;
  assert.deepEqual(VD.oxuSiyahi({ ...M1, nov: "html", lent: "https://h.example/video/", sec: "/video/ilginc/\\d+-" }, html, NOW).map(x => x.link), ["https://h.example/video/ilginc/1-kedi", "https://h.example/video/ilginc/3-kopek"]);
  const js = JSON.stringify({ collection: { items: [{ href: "https://n.example/asset/1", data: [{ title: "Rocket launch", description: "Liftoff.", date_created: "2026-11-25T00:00:00Z" }], links: [{ href: "https://n.example/1~orig.mp4" }] }] } });
  const jm = { ...M1, nov: "json", json: { siyahi: "collection.items", kecid: "href", basliq: "data.0.title", tesvir: "data.0.description", tarix: "data.0.date_created", fayl: "links.0.href" } };
  assert.equal(VD.kecerli(jm), "");
  assert.deepEqual(VD.oxuSiyahi(jm, js, NOW).map(x => [x.title, x.fayl]), [["Rocket launch", "https://n.example/1~orig.mp4"]]);
  // Növbə: ən çoxdan oxunmayan mənbə əvvəl.
  const l = [{ ...M1, ad: "A" }, { ...M1, ad: "B" }, { ...M1, ad: "C" }];
  assert.deepEqual(VD.novbe(l, { dm: { A: 500, B: 100 } }).map(m => m.ad), ["C", "B", "A"]);
});

test("dünya videosu: one Gemini call picks by direction and translates; the site's rule checks the source text and the translation; numbers must be in the source", async () => {
  const AZ = "Osloda yanğınsöndürənlər donmuş göldə qalan iti xilas ediblər. Heyvan buzun üstündə 2 saat qalıb və sahilə özü çıxa bilməyib. Xilasedicilər itə nərdivan və kəndirlərin köməyi ilə çatıblar. İt bütün gecə onu axtaran 70 yaşlı sahibinə qaytarılıb. Qadın heyvanını görəndə xilasedicilərə təşəkkür edib. Rəsmilər əməliyyatın uğurla başa çatdığını və itin sağlam olduğunu bildiriblər.";
  const gem = j => async (url, o = {}) => (/models\?pageSize/.test(url) ? { ok: true, json: async () => ({ models: [] }) }
    : { ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text: typeof j === "function" ? j(JSON.parse(o.body).contents[0].parts[0].text) : JSON.stringify(j) }] } }] }) });
  const feeds = net({ "https://tv.example/rss": RSS });
  const state = SV.readState("/yoxdur", NOW), logs = [];
  const leadership = a => /president/i.test(`${a.title} ${a.summary}`);   // saxta qayda: «President» keçmir
  const pool = await VD.namizedler({ list: [M1], state, now: NOW, fetch: feeds, policy: leadership, log: s => logs.push(s) });
  assert.deepEqual(pool.map(c => c.a.title), ["Dog rescued from frozen lake & reunited"], "qaydadan keçməyən video namizəd olmur");
  assert.ok(logs.some(s => /saytın qaydasından keçmir — Sınaq TV: President meets PM/.test(s)) && state.dm["Sınaq TV"] > 0);
  assert.equal(pool[0].a.lang, "en");
  assert.equal(pool[0].a.category, "dunya");
  // Prompt: istiqamətlər, tərcümə dili, namizədin mətni.
  let prompt = "";
  const good = { sec: 1, istiqamet: 15, basliq: "Osloda donmuş göldən it xilas edildi.", text: AZ, etiket: ["xilasetmə", "Oslo", "#heyvanlar"] };
  const s = await VD.sec(pool, { env: { GEMINI_API_KEY: "g" }, fetch: gem(p => { prompt = p; return JSON.stringify(good); }), policy: leadership, log: () => {} });
  assert.match(prompt, /insan hekayəsi/); assert.match(prompt, /Azərbaycan ədəbi dilində/); assert.match(prompt, /\[1\] Mənbə: Sınaq TV \(en\)\nDog rescued/);
  assert.equal(s.title, "Osloda donmuş göldən it xilas edildi", "başlığın sonundakı nöqtə atılır");
  assert.equal(s.text, AZ); assert.equal(s.istiqamet, 15); assert.deepEqual(s.etiket, ["xilasetmə", "Oslo", "heyvanlar"]);
  // Mənbədə olmayan rəqəm, qaydadan keçməyən tərcümə, uyğun video yoxdur, Gemini cavab vermir.
  const opt = j => ({ env: { GEMINI_API_KEY: "g" }, fetch: gem(j), policy: leadership, log: () => {} });
  assert.match((await VD.sec(pool, opt({ ...good, text: AZ.replace("2 saat", "5 saat") }))).yox, /mənbədə olmayan rəqəm: 5/);
  assert.match((await VD.sec(pool, opt({ ...good, text: AZ.replace("Rəsmilər", "President və rəsmilər") }))).yox, /qayda/);
  assert.match((await VD.sec(pool, opt({ ...good, basliq: "It" }))).yox, /başlıq/);
  assert.equal((await VD.sec(pool, opt({ sec: 0 }))).yox, "istiqamətə uyğun video yoxdur");
  assert.equal(await VD.sec(pool, { env: {}, fetch: gem(good), policy: leadership, log: () => {} }), null, "açar yoxdur");
  // Tam yol: seçim, tərcümə, fayl → giriş. Qayda verilməsə xəta (xarici mətn yoxlanmadan videoya düşməz).
  const dir = tmp(), st = SV.readState("/yoxdur", NOW), file = path.join(dir, "menbeler.json");
  fs.writeFileSync(file, JSON.stringify({ menbeler: [M1, { ...M1, ad: "Söndürülmüş", aktiv: false }, { ...M1, ad: "Yanlış", nov: "x" }] }));
  assert.deepEqual(VD.menbeler(file).map(m => m.ad), ["Sınaq TV"]);
  await assert.rejects(VD.hazirla({ now: NOW, state: st, env: {}, fetch: feeds, dir, log: () => {}, file }), /qaydası/);
  const all = async (url, o) => (/generativelanguage/.test(url) ? gem(good)(url, o) : url === "https://cdn.tv.example/v/1.mp4" ? res.file(mp4()) : feeds(url));
  const x = await VD.hazirla({ now: NOW, state: st, env: { GEMINI_API_KEY: "g" }, fetch: all, policy: leadership, dir, log: () => {}, file, deps: { kadrYoxla: async () => ({ ok: true }) } });
  assert.deepEqual({ tur: x.tur, kind: x.kind, title: x.title, text: x.text, category: x.category, source: x.source, sourceUrl: x.sourceUrl, menbeVideo: x.menbeVideo, esli: x.esli },
    { tur: "dunya", kind: "dunya", title: "Osloda donmuş göldən it xilas edildi", text: AZ, category: "dunya", source: "Sınaq TV", sourceUrl: "https://tv.example/v/1",
      menbeVideo: { file: "klip-menbe.mp4", url: "https://cdn.tv.example/v/1.mp4", sehife: "https://tv.example/v/1", kredit: "Sınaq TV" }, esli: { title: "Dog rescued from frozen lake & reunited", dil: "en" } });
  assert.match(x.id, /^[0-9a-f]{16}$/);
  assert.ok(fs.existsSync(path.join(dir, M.FAYL)));
  // Fayl alınmasa video yoxdur və bu video bir də sınanmır.
  const st2 = SV.readState("/yoxdur", NOW);
  const nofile = async (url, o) => (/generativelanguage/.test(url) ? gem(good)(url, o) : feeds(url));
  assert.equal(await VD.hazirla({ now: NOW, state: st2, env: { GEMINI_API_KEY: "g" }, fetch: nofile, policy: leadership, dir: tmp(), log: () => {}, file }), null);
  assert.ok(st2.skip[x.id]);
});

test("dünya videosu: its own pace (16 a day, 45 minutes apart since 2026-11-29; VIDEO_TEZLIK=kohne — 8 a day, 90 minutes), before the news pick, never in the topic list; only in a language that has it", async () => {
  assert.deepEqual(VD.options({}), { on: true, perDay: 16, gapMin: 45 });
  assert.deepEqual(VD.options({ VIDEO_TEZLIK: "kohne" }), { on: true, perDay: 8, gapMin: 90 });
  assert.deepEqual(VD.options({ DUNYA_VIDEO: "0", DUNYA_GUNDE: "3", DUNYA_ARA_MIN: "30" }), { on: false, perDay: 3, gapMin: 30 });
  const sec = NOW / 1000, o = VD.options({ VIDEO_TEZLIK: "kohne" });
  assert.equal(VD.due({ dv: {} }, NOW, o), "");
  assert.match(VD.due({ dv: { a: sec - 60 * 60 } }, NOW, o), /60 dəq əvvəl \(ara 90 dəq\)/);
  assert.equal(VD.due({ dv: { a: sec - 91 * 60 } }, NOW, o), "");
  assert.match(VD.due({ dv: Object.fromEntries(Array.from({ length: 8 }, (_, i) => [`v${i}`, sec - (i + 2) * 3600])) }, NOW, o), /24 saatda 8 dünya videosu/);
  assert.match(VD.due({ dv: {} }, NOW, VD.options({ DUNYA_VIDEO: "0" })), /söndürülüb/);
  const dir = tmp(), old = process.env.GITHUB_OUTPUT;
  process.env.GITHUB_OUTPUT = path.join(dir, "out.txt");
  try {
    const st = SV.readState("/yoxdur", NOW);
    const x = { id: "d1".padEnd(16, "0"), tur: "dunya", kind: "dunya", title: "Osloda donmuş göldən it xilas edildi", text: "Mətn.", category: "dunya", source: "Sınaq TV", sourceUrl: "https://tv.example/v/1",
      publishedAt: new Date(NOW).toISOString(), menbeVideo: { file: "klip-menbe.mp4", kredit: "Sınaq TV" } };
    let asked = 0;
    const got = await SV.sec({ articles: [], env: { VIDEO_ACAR: "1", X_VIDEO: "0", MARAQLI_VIDEO: "0", ZEMANET: "0" }, now: NOW, state: st, fetch: async () => ({ ok: false }), cats: [{ slug: "dunya", label: "Dünya" }], dir, log: () => {},
      dunya: async a => { asked++; assert.equal(typeof a.policy, "function"); return x; } });
    assert.equal(asked, 1);
    assert.equal(got.bolme, "Dünya"); assert.equal(got.link, "https://8ulduz.az/bolme/dunya/"); assert.equal(got.url, got.link);
    assert.ok(st.dv[x.id] && st.v[x.id] && st._last, "gündəlik həddə və fasiləyə sayılır");
    assert.match(fs.readFileSync(process.env.GITHUB_OUTPUT, "utf8"), /hazir=1\ntur=dunya/);
    // Növbəti pəncərə (30 dəq sonra): dünya videosunun arası (90 dəq) dolmayıb — soruşulmur.
    await SV.sec({ articles: [], env: { VIDEO_ACAR: "1", X_VIDEO: "0", MARAQLI_VIDEO: "0", ZEMANET: "0" }, now: NOW + 31 * 60e3, state: st, fetch: async () => ({ ok: false }), cats: [], dir, log: () => {}, dunya: async () => { asked++; return null; } });
    assert.equal(asked, 1);
    // Siyahı dv və dm-i saxlayır; paylaşandan sonra mövzu siyahısına düşmür.
    const file = path.join(dir, "state.json");
    fs.writeFileSync(file, JSON.stringify({ ...st, dm: { "Sınaq TV": sec } }));
    const back = SV.readState(file, NOW);
    assert.ok(back.dv[x.id] && back.dm["Sınaq TV"]);
  } finally { if (old === undefined) delete process.env.GITHUB_OUTPUT; else process.env.GITHUB_OUTPUT = old; }
  // İş axını: yeni skriptlər və siyahı qismən yükləmədə (sparse-checkout) var; dəyişənlər seçim addımına verilir.
  const wf = read(".github/workflows/sosial-video.yml");
  for (const f of [".github/scripts/video-menbe.cjs", ".github/scripts/video-dunya.cjs", ".github/video-dunya.json"]) assert.ok(wf.split(f).length >= 3, `${f}: PR yolu və sparse-checkout`);
  for (const v of ["MENBE_VIDEO", "MENBE_YAYIM", "DUNYA_VIDEO", "DUNYA_GUNDE", "DUNYA_ARA_MIN"]) assert.ok(wf.includes(`${v}: \${{ vars.${v} }}`), v);
  assert.match(wf, /options: \[avtomatik, hava, xeber, maraqli, dunya, x, kanal, hesab, kino\]/);   // kanal: 2026-11-27, video-kanal.cjs
});

test("arxiv: the owner's release also takes credited third-party footage («mənbə: Ad») — no watermark or platform refusal for it", () => {
  const VA = require("../.github/scripts/video-arxiv.cjs");
  const l = VA.sahibSetirleri(["a.mp4 | Bakı Olimpiya Stadionu, Bakı | mənbə: Bizim.Media", "b.mp4 | Bakı | AzTV efiri", "c.mp4 | Bakı | öz çəkilişim"].join("\n"));
  assert.deepEqual(l.map(x => [x.fayl, x.icaze || "", x.kredit || ""]), [["a.mp4", "menbe", "Bizim.Media"], ["b.mp4", "", ""], ["c.mp4", "oz-cekilis", "8ulduz.az"]]);
  assert.match(l[1].xeta, /«mənbə: Ad» yazın/, "sərbəst yazılmış üçüncü tərəf adı: necə yazmaq lazım olduğu deyilir");
  const e = { id: "sahib-a", menbe: "Sahib", fayl: `${VA.SAHIB_URL}a.mp4`, icaze: "menbe", kim: "Bizim.Media", kredit: "Bizim.Media", yer: ["Baku Olympic Stadium", "Baku", "Azerbaijan"],
    olcu: [1920, 1080], keyfiyyet: 3, yoxlama: { tarix: "2026-11-26", model: "gemini", suNisani: true, ekran: false, statik: "nisan" } };
  assert.equal(VA.kecerli(e), "", "mənbəli görüntüdə su nişanı və üçüncü tərəf adı rədd səbəbi deyil");
  assert.match(VA.kecerli({ ...e, icaze: "oz-cekilis" }), /su nişanı|üçüncü tərəf/, "öz çəkiliş kimi yazılanda əvvəlki yoxlamalar qalır");
  assert.match(VA.kecerli({ ...e, yer: ["Stepanakert", "Azerbaijan"] }), /siyasi/);
});

// --- X videoları: «Çox baxılan» ---------------------------------------------------------------------------------------------------
// Sahib, 2026-11-26: «X qoş… həm sayt həm də sos şəbəkələrdə "çox baxılan" videolar verilməsini təmin et», «instagramda müəyyən
// etdiyimiz çox baxılan istiqamətlərini X-ə tətbiq et».
const xi = (id, o = {}) => ({ id: String(id), a: "TheFigen_", n: "Figen", m: "maraqli", u: `https://video.twimg.com/amplify_video/${id}/vid/avc1/720x1280/a.mp4?tag=21`, i: "https://pbs.twimg.com/x.jpg",
  w: 720, h: 1280, t: new Date(NOW - 2 * 3600e3).toISOString(), q: "h", v: 500000, c: "Yenidoğulmuş əkizlərin bir-birinə sarılaraq yatdığı anlar. Görüntülər milyonlarla insanı təsirləndirib.", ...o });

// X paylaşımının öz mətni (api.fxtwitter.com) və Gemini-nin əlavəsi — sınaq şəbəkəsi. elave: mətn, sorğu → mətn və ya null (Gemini cavab vermir).
const X_POST = "Newborn twins in Brazil keep hugging each other after birth, just like they did in the womb. Their mother filmed them in Sao Paulo https://t.co/abc #twins @someone";
const X_ELAVE = "Əkizlər Braziliyada doğulandan sonra da bir-birini qucaqlamağa davam edirlər, ana bətnində olduğu kimi. Onları San-Pauluda anaları çəkib.";
const xNet = (elave = X_ELAVE, post = X_POST, seen = { asked: [], prompt: "" }) => async (url, o = {}) => {
  seen.asked.push(url);
  if (url.startsWith("https://api.fxtwitter.com/")) return post == null ? { ok: false, status: 404 } : { ok: true, status: 200, json: async () => ({ tweet: { text: post } }) };
  if (/models\?pageSize/.test(url)) return { ok: true, json: async () => ({ models: [] }) };
  if (/generativelanguage/.test(url)) {
    // Ekran başlığının ikinci sorğusu (VS.qisaSigan; sahib, 2026-12-06 — başlıq 2 sətrə sığmır): bu testin mövzusu deyil, ayrıca sayılır.
    const pr = JSON.parse(o.body).contents[0].parts[0].text;
    if (/Əvvəlki variant qəbul olunmadı/.test(pr)) { (seen.ekran ||= []).push(pr); return { ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text: "{}" }] } }] }) }; }
    seen.prompt = pr;
    const e = typeof elave === "function" ? elave(seen.prompt) : elave;
    return e == null ? { ok: false, status: 400, json: async () => ({}) } : { ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text: JSON.stringify({ elave: e }) }] } }] }) };
  }
  return { ok: false, status: 404 };
};
// VIDEO_YAZI=0: bu testlər paylaşımın mətni ilə işləyən yolu yoxlayır (danışığın yazısı — ayrıca testdə, saxta yazı ilə); testdə Python
// və Whisper işə düşmür. X_ESLI_GOZLE_MS=0: FxTwitter təkrar cəhdinin fasiləsi.
const X_ENV = { GEMINI_API_KEY: "g", VIDEO_GEMINI_WAIT_MS: "0", VIDEO_YAZI: "0", X_ESLI_GOZLE_MS: "0" };
// Kadr yoxlaması bu testlərin mövzusu deyil (ayrıca: tests/video-movzu.test.cjs, video-qayda.test.cjs): yoxlanmamış video getmədiyi üçün
// (koordinator, 2026-12-03) seçilən namizədin kadrları burada «təmiz» sayılır.
const KADR_OK = async () => ({ ok: true });

test("X: the most-watched recent videos, weighted by the Instagram directions, league footage included (owner 2026-11-26); big media companies, trailers, blood/death footage and anything the site rule refuses are left out (war itself is not, owner 2026-11-27); no topic twice in a row", () => {
  const items = [xi(100001), xi(100002, { m: "xeber", a: "bpthaber", v: 600000, c: "İstanbulda yanğınsöndürənlər balkonda qalan uşağı xilas ediblər, görüntülər yayılıb." }),
    xi(100003, { m: "idman", a: "trtspor", v: 5000000, c: "Arda Güler komandasına qələbə gətirən hərəkəti ilə yadda qaldı, azarkeşlər ayaqda alqışladı." }),
    xi(100004, { v: 90000 }), xi(100005, { t: new Date(NOW - 40 * 3600e3).toISOString() }), xi(100006, { a: "FoxNews", m: "xeber", v: 900000 }),
    xi(100007, { m: "xeber", v: 2000000, c: "Hava limanında partlayışdan sonra yerdə meyitlər görünən görüntülər yayılıb, hadisə yerində yanğın başlayıb." }),
    xi(100008, { m: "kino", v: 800000, c: "Yeni filmin treyleri yayımlanıb və qısa vaxtda milyonlarla baxış toplayıb, izləyicilər həyəcanla gözləyir." }),
    xi(100009, { m: "tebiet", a: "AMAZlNGNATURE", v: 450000, c: "Ana fil balasını çaydan çıxarmaq üçün xortumu ilə kömək edir, sürü onları gözləyir." }),
    xi(100010, { c: "Qısa izah." }), xi(100011, { v: 700000, c: "Azərbaycan haqqında xarici mənbənin yaydığı video sosial şəbəkələrdə müzakirə olunur." }), xi("x12")];
  // Əvvəlki qayda (180 dəq, baxış həddi, gündəm) X_HOVUZ_SAAT=0 ilə yoxlanır; Videolent hovuzu ayrıca testdədir (2026-12-01).
  const ESKI = VD.xOptions({ X_HOVUZ_SAAT: "0" });
  const policy = a => /Azərbaycan/.test(`${a.title} ${a.summary}`) || !/^https:\/\/x\.com\//.test(a.sourceUrl);
  const pool = VD.xNamizedler(items, { state: { xv: {}, v: {}, skip: {} }, now: NOW, policy, o: ESKI });
  // Liqaların oyun kadrı (sahib 2026-11-26: «liqaların oyun kadrını niyə götürmürük?» → «3 et»). Sıra baxış × qrup × güclü istiqamət
  // (X əmsalı; sahib, 2026-11-26): 5 000 000 × 1,3 (idman) × 1,7 (xarici futbol: Arda Güler) birincidir; 600 000 × 1,1 (xəbər) × 1,7
  // (qəza/xilasetmə) = 1 122 000 > 500 000 × 1,3 (maraqlı) × 1,5 (insan hekayəsi: əkizlər) = 975 000. Təbiət qrupu (fil) çıxıb
  // («nə heyvan nə təbiət nə kosmos»). Fox News, treyler, meyit görünən kadr yoxdur.
  // 100004 (2 saatda 90 000 — 100 000-dən az): erkən siqnalla (saatda 45 000 ≥ X_SURET_MIN 25 000; 2026-11-30) namizəddir.
  assert.deepEqual(pool.map(c => c.x.id), ["100003", "100002", "100001", "100004"]);
  assert.deepEqual(VD.xNamizedler(items, { state: { xv: {}, v: {}, skip: {} }, now: NOW, policy, o: VD.xOptions({ VIDEO_TEZE: "0", X_HOVUZ_SAAT: "0" }) }).map(c => c.x.id), ["100003", "100002", "100001"], "erkən siqnalsız: 100 000 həddi");
  assert.deepEqual(VD.xNamizedler([xi(100031, { v: 40000, t: new Date(NOW - 2 * 3600e3).toISOString() })], { state: {}, now: NOW, policy, o: ESKI }), [], "saatda 20 000 — az");
  // Sahib, 2026-11-27: «müharibə videolarını tamamən qadağan etmək olmaz. qan şiddət və s. ümumi qadağalara riayət etsək kifayətdir».
  // Sonra: «Şiddət yazdım amma bu sözü sən necə başa düşəcəksən? ümumi sözdür. onu dəyiş qan qalsın» — süzgəc qan, meyit, ölüm anıdır.
  const herb = xi(100013, { m: "xeber", v: 2000000, c: "Hava limanında təyyarəyə endirilən zərbənin görüntüləri yayılıb, hadisə yerində yanğın başlayıb." });
  assert.deepEqual(VD.xNamizedler([herb], { state: { xv: {}, v: {}, skip: {} }, now: NOW, policy, o: ESKI }).map(c => c.x.id), ["100013"], "müharibə kadrı (qansız) götürülür");
  assert.deepEqual(pool.map(c => c.ist), ["xarici_futbol", "qeza", "insan", "insan"]);
  assert.equal(VD.xBasliq(pool[2].c), "Yenidoğulmuş əkizlərin bir-birinə sarılaraq yatdığı anlar", "başlıq: izahın birinci cümləsi, nöqtəsiz");
  // Liqa və idman yayımçıları qadağan siyahısında deyil; media şirkətləri qalır.
  const deny = new RegExp(require("../.github/video-dil/az.json").x.qadagan, "i");
  for (const h of ["NBA", "ChampionsLeague", "premierleague", "trtspor", "F1", "ufc", "ESPNNBA", "WWE"]) assert.equal(deny.test(h), false, h);
  for (const h of ["FoxNews", "BBCWorld", "netflix", "redbull", "IGN"]) assert.equal(deny.test(h), true, h);
  // Eyni mövzu dalbadal getmir: son X videosu idmandırsa idman sona keçir (başqa mövzu yoxdursa yenə gedir).
  const sec = NOW / 1000;
  assert.deepEqual(VD.xNamizedler(items, { state: { xm: { idman: sec - 600, maraqli: sec - 9000 } }, now: NOW, policy, o: ESKI }).map(c => c.x.id), ["100002", "100001", "100004", "100003"]);
  assert.deepEqual(VD.xNamizedler([xi(100003, { m: "idman", a: "trtspor", v: 5000000, c: items[2].c })], { state: { xm: { idman: sec } }, now: NOW, policy, o: ESKI }).map(c => c.x.id), ["100003"]);
  // İşlənmiş video bir də getmir.
  assert.deepEqual(VD.xNamizedler(items, { state: { xv: { [VD.xId("100001")]: NOW / 1000 } }, now: NOW, policy, o: ESKI }).map(c => c.x.id), ["100003", "100002", "100004"]);
  // Təzəlik (koordinator, 2026-11-29): son 12 saat, sıra baxış sürətinə görə (baxış/saat); əvvəlki qayda X_SIRA=baxis, X_MAX_SAAT=36.
  // 2026-11-30 (koordinator): təzəlik — 180 dəqiqədən (DX_YAS_DEQ) köhnə X videosu getmir; VIDEO_TEZE=0 — əvvəlki 12 saat.
  assert.deepEqual(VD.xOptions({}), { on: true, perDay: 12, gapMin: 60, minV: 100000, maxAgeH: 12, sira: "suret", dxDeq: 180, suretMin: 25000, gundemBaxis: 1000000, gundemSaat: 24, hovuzSaat: 48, hovuzMin: 20000, zMax: 10 });
  assert.equal(VD.xOptions({ VIDEO_TEZE: "0" }).dxDeq, 0);
  assert.equal(VD.xOptions({ VIDEO_TEZLIK: "kohne" }).dxDeq, 0);
  assert.deepEqual([VD.xOptions({ VIDEO_TEZLIK: "kohne" }).perDay, VD.xOptions({ VIDEO_TEZLIK: "kohne" }).gapMin], [6, 120]);
  assert.deepEqual(VD.xOptions({ X_SIRA: "baxis", X_MAX_SAAT: "36" }).sira, "baxis");
  const teze = xi(100021, { v: 400000, t: new Date(NOW - 2 * 3600e3).toISOString() }), kohne = xi(100022, { v: 1500000, t: new Date(NOW - 11 * 3600e3).toISOString() });
  // Təzəlik açıq: 11 saatlıq video namizəd deyil (3 saat həddi).
  assert.deepEqual(VD.xNamizedler([kohne, teze], { state: {}, now: NOW, policy, o: VD.xOptions({ X_GUNDEM_BAXIS: "0", X_HOVUZ_SAAT: "0" }) }).map(c => c.x.id), ["100021"], "11 saatlıq video 180 dəqiqədən köhnədir");
  // Gündəm (sahib, 2026-12-01 — TMZ, 2,09 mln, 12 saat): 1 mln+ baxışlı video 24 saata qədər namizəddir, təzə güclü videodan sonra.
  const gd = VD.xNamizedler([kohne, teze], { state: {}, now: NOW, policy, o: ESKI });
  assert.deepEqual(gd.map(c => [c.x.id, Boolean(c.gundem)]), [["100021", false], ["100022", true]]);
  assert.deepEqual(VD.xNamizedler([xi(100023, { v: 900000, t: new Date(NOW - 5 * 3600e3).toISOString() })], { state: {}, now: NOW, policy, o: ESKI }).length, 0, "1 mln-dan az — gündəm deyil");
  assert.deepEqual(VD.xNamizedler([xi(100024, { v: 5000000, t: new Date(NOW - 25 * 3600e3).toISOString() })], { state: {}, now: NOW, policy, o: ESKI }).length, 0, "24 saatdan köhnə");
  // Gündəmdəki güclü video zəif təzəni qabaqlayır (bugünkü WWE kimi: 2 saatda 60 000).
  const zeif = xi(100025, { v: 60000, t: new Date(NOW - 2 * 3600e3).toISOString() });
  assert.deepEqual(VD.xNamizedler([zeif, kohne], { state: {}, now: NOW, policy, o: ESKI }).map(c => c.x.id), ["100022", "100025"]);
  // Əl ilə seçim (VIDEO_TUR=x + VIDEO_XEBER): yaş, baxış və «getdi» blokları yoxdur — qapılar qalır.
  const kohne2 = xi(100026, { v: 3000, t: new Date(NOW - 40 * 3600e3).toISOString() });
  assert.equal(VD.xNamizedler([kohne2], { state: { xv: { [VD.xId("100026")]: 1 } }, now: NOW, policy, yalniz: true }).length, 1);
  assert.equal(VD.xNamizedler([{ ...kohne2, a: "FoxNews" }], { state: {}, now: NOW, policy, yalniz: true }).length, 0, "qadağan hesab əl ilə də yox");
  assert.deepEqual([VD.xYalniz("https://x.com/TMZ/status/2127530677977362717"), VD.xYalniz("2127530677977362717"), VD.xYalniz("TMZ")], ["2127530677977362717", "2127530677977362717", ""]);
  // Əvvəlki qayda (VIDEO_TEZE=0): son 12 saat, baxış ÷ saat.
  const o0 = VD.xOptions({ VIDEO_TEZE: "0" });
  assert.deepEqual(VD.xNamizedler([kohne, teze], { state: {}, now: NOW, policy, o: o0 }).map(c => c.x.id), ["100021", "100022"], "2 saatda 400 min (200 min/saat) > 11 saatda 1,5 mln (136 min/saat)");
  assert.deepEqual(VD.xNamizedler([kohne, teze], { state: {}, now: NOW, policy, o: VD.xOptions({ X_SIRA: "baxis", VIDEO_TEZE: "0" }) }).map(c => c.x.id), ["100022", "100021"]);
  assert.deepEqual(VD.xNamizedler([xi(100023, { t: new Date(NOW - 13 * 3600e3).toISOString() })], { state: {}, now: NOW, policy, o: o0 }), [], "12 saatdan köhnə");
  // Erkən siqnal (ölçü 27–30.11: siyahıya düşəndə baxış sürəti son baxışın sırasını Spearman 0,62 ilə deyir): 40 dəqiqədə 150 min
  // (225 min/saat, yaş çəkisi 0,74) 2,5 saatda 1 mln-u (400 min/saat, çəki 0,31) qabaqlayır; əvvəlki qayda «max(1 saat, yaş)» ilə
  // təzə video 150 min/saat sayılırdı və uduzurdu.
  const erken = xi(100024, { v: 150000, t: new Date(NOW - 40 * 60e3).toISOString() }), yigilmis = xi(100025, { v: 1000000, t: new Date(NOW - 150 * 60e3).toISOString() });
  assert.deepEqual(VD.xNamizedler([yigilmis, erken], { state: {}, now: NOW, policy, o: ESKI }).map(c => c.x.id), ["100024", "100025"]);
  assert.deepEqual(VD.xNamizedler([yigilmis, erken], { state: {}, now: NOW, policy, o: o0 }).map(c => c.x.id), ["100025", "100024"]);
  assert.match(VD.xDue({ xv: { a: NOW / 1000 - 3600 } }, NOW, VD.xOptions({ VIDEO_TEZLIK: "kohne" })), /60 dəq əvvəl \(ara 120 dəq\)/);
  assert.match(VD.xDue({ xv: { a: NOW / 1000 - 1800 } }, NOW, VD.xOptions({})), /30 dəq əvvəl \(ara 60 dəq\)/);
  assert.equal(VD.xDue({ xv: {} }, NOW, VD.xOptions({})), "");
  assert.match(VD.xDue({ xv: {} }, NOW, VD.xOptions({ X_VIDEO: "0" })), /söndürülüb/);
});

test("X: the picked video becomes a «Çox baxılan» entry — the clip leads (video lasts as long as the clip), credit to the account; it goes first when due", async () => {
  const dir = tmp(), file = path.join(dir, "reels.json");
  fs.writeFileSync(file, JSON.stringify({ items: [xi(100001), xi(100002, { v: 300000 })] }));
  await assert.rejects(VD.xHazirla({ now: NOW, state: {}, env: {}, dir, log: () => {}, file }), /qaydası/);
  const got = [];
  const x = await VD.xHazirla({ now: NOW, state: { skip: {} }, env: X_ENV, fetch: xNet(), policy: () => false, dir, log: () => {}, file, deps: { kadrYoxla: KADR_OK, indir: async (u, f, _f, ref) => { got.push([u, ref]); fs.writeFileSync(f, mp4()); return ""; } } });
  assert.deepEqual({ tur: x.tur, kind: x.kind, title: x.title, bolme: x.bolme, source: x.source, sourceUrl: x.sourceUrl, baxis: x.baxis, klip_boyu: x.klip_boyu, kredit: x.menbeVideo.kredit, category: x.category },
    { tur: "x", kind: "x", title: "Yenidoğulmuş əkizlərin bir-birinə sarılaraq yatdığı anlar", bolme: "Çox baxılan", source: "Figen (X)", sourceUrl: "https://x.com/TheFigen_/status/100001", baxis: 500000, klip_boyu: 30, kredit: "@TheFigen_ (X)", category: "dunya" });
  assert.equal(x.text, `${xi(100001).c} ${X_ELAVE}`, "izah + paylaşımın faktları; baxış sayı deyilmir (sahib, 2026-11-26)");
  assert.deepEqual([x.izah, x.metn], [xi(100001).c, "paylasim"], "kadr yoxlaması üçün (xKadrYoxla)");
  assert.deepEqual(got, [[xi(100001).u, "https://x.com/"]]);
  // Fayl alınmasa növbəti ən çox baxılan sınanır.
  const st = { skip: {} };
  const y = await VD.xHazirla({ now: NOW, state: st, env: X_ENV, fetch: xNet(), policy: () => false, dir, log: () => {}, file, deps: { kadrYoxla: KADR_OK, indir: async (u, f) => (/100001/.test(u) ? "HTTP 403" : (fs.writeFileSync(f, mp4()), "")) } });
  assert.equal(y.sourceUrl, "https://x.com/TheFigen_/status/100002");
  assert.ok(st.skip[VD.xId("100001")]);
  // Montaj: klip_boyu — mətn qısa olsa da video klip boyu davam edir, sonluq sonda qalır.
  const p = V.prepare({ id: x.id, title: x.title, text: x.izah, category: "dunya", bolme: x.bolme, source: x.source, publishedAt: x.publishedAt, tur: "x", kind: "x" }, { cats: [], footage: true });
  assert.equal(p.label, "ÇOX BAXILAN");
  const qisa = V.timeline(p, null), uzun = V.timeline({ ...p, min_s: 30 }, null);
  assert.ok(qisa.duration < 20 && Math.abs(uzun.duration - 30) < 0.5, `${qisa.duration} → ${uzun.duration}`);
  assert.ok(Math.abs(uzun.outro[1] + 0.3 - uzun.duration) < 0.05, "sonluq (abunə çağırışı) videonun sonundadır");
  assert.equal(V.timeline({ ...p, min_s: 500 }, null).duration <= V.MAX_S, true);
  assert.equal(V.storyFields({ id: "x1", title: "T", kind: "x" }).url, "https://8ulduz.az/#/videolent");
  // Seçim: X vaxtıdırsa birinci gedir, gündəlik həddə və fasiləyə sayılır; 2 saat dolmayınca bir də soruşulmur.
  const old = process.env.GITHUB_OUTPUT; process.env.GITHUB_OUTPUT = path.join(dir, "out.txt");
  try {
    const s2 = SV.readState("/yoxdur", NOW); let asked = 0, dunya = 0;
    // VIDEO_SAAT_HEDEF=0: X-in öz arası yoxlanır (boş pəncərədə arasız ikinci yoxlama — «X: speech» testində).
    const args = now => ({ articles: [], env: { VIDEO_ACAR: "1", MARAQLI_VIDEO: "0", VIDEO_SAAT_HEDEF: "0", HESAB_VIDEO: "0", SAHIB_NOVBE: "0" }, now, state: s2, fetch: async () => ({ ok: false }), cats: [], dir, log: () => {},
      xvideo: async a => { asked++; assert.equal(typeof a.policy, "function"); return x; }, dunya: async () => { dunya++; return null; } });
    const r = await SV.sec(args(NOW));
    assert.equal(r.link, "https://8ulduz.az/#/videolent");
    assert.ok(s2.xv[x.id] && s2.v[x.id] && asked === 1 && dunya === 0);
    assert.ok(s2.xm.maraqli, "mövzu yazılır: növbəti X videosu başqa mövzudan olur");
    const fst = path.join(dir, "state-x.json");
    fs.writeFileSync(fst, JSON.stringify(s2));
    assert.ok(SV.readState(fst, NOW).xm.maraqli, "siyahı xm-i saxlayır");
    assert.match(fs.readFileSync(process.env.GITHUB_OUTPUT, "utf8"), /hazir=1\ntur=x/);
    await SV.sec(args(NOW + 31 * 60e3));
    assert.equal(asked, 1, "X-in arası (120 dəq) dolmayıb");
    assert.equal(dunya, 1, "növbə dünya videosundadır");
  } finally { if (old === undefined) delete process.env.GITHUB_OUTPUT; else process.env.GITHUB_OUTPUT = old; }
});

// Sahib, 2026-11-26: «Bəli, uzat» — X-in izahı bir cümlədir, 30 saniyəlik videoda səs ~4 saniyə oxuyurdu. Həmin gün: «Bu video 4 milyondan
// çox dəfə izlənib — nəyə lazımdır?» — baxış sayı səsdən və altyazıdan çıxıb. 2026-11-27: «belə çox qısa və şərhi çox az və başa düşülməyən
// olmasın videolar» — izah və kadr təsvirindən ibarət iki cümləlik video silindi: şərh ən az 3 cümlə və 180 simvoldur, paylaşımın öz
// faktlarından; alınmayan video götürülmür.
test("X: the voice reads the caption and 2–3 facts from the post's own text (Gemini, checked like the world text); too little or unclear → the video is not taken", async () => {
  assert.equal(VD.xBaxis, undefined, "baxış sayı cümləsi yoxdur");
  assert.ok(!("baxis_mln" in require("../.github/video-dil/az.json").x), "profildə də yoxdur");
  const IZAH = "Yenidoğulmuş əkizlərin bir-birinə sarılaraq yatdığı anlar.";
  const c = { id: VD.xId("100001"), x: xi(100001, { c: IZAH, v: 2110507 }), c: IZAH };
  const seen = { asked: [], prompt: "" };
  const opt = (elave, post) => ({ env: X_ENV, fetch: xNet(elave, post, seen), policy: a => /Azərbaycan/.test(`${a.title} ${a.summary}`), log: () => {} });
  assert.deepEqual(await VD.xMetn(c, opt(X_ELAVE)), { text: `${IZAH} ${X_ELAVE}`, title: "Yenidoğulmuş əkizlərin bir-birinə sarılaraq yatdığı anlar" });   // başlıq həmişə qaytarılır (2026-12-02)
  const prompt = seen.prompt;
  assert.match(prompt, /İzah: Yenidoğulmuş əkizlərin/); assert.match(prompt, /Azərbaycan ədəbi dilində/); assert.match(prompt, /ƏLAVƏ faktlar/);
  assert.match(prompt, /2–3 cümlə/); assert.match(prompt, /Tamaşaçı Azərbaycandadır və mövzunu bilmir/); assert.match(prompt, /yalnız ekran yazısı/);
  assert.match(prompt, /Paylaşım \(@TheFigen_\): Newborn twins in Brazil .* in Sao Paulo twins someone$/, "keçid atılır, heşteq və @ işarəsiz");
  // Yoxlamadan keçməyən əlavə: video götürülmür (yox — səbəbi ilə).
  const UZUN = "Onları San-Pauluda anaları çəkib və görüntünü sosial şəbəkədə paylaşıb.";
  const red = async (elave, re) => { const r = await VD.xMetn(c, opt(elave)); assert.ok(r.yox && re.test(r.yox), `${elave}: ${JSON.stringify(r)}`); };
  await red(`Əkizlər 3 kiloqram çəki ilə Braziliyada doğulublar və bir-birini qucaqlayırlar. ${UZUN}`, /mənbədə olmayan rəqəm: 3/);
  await red(`Əkizlərin videosu Azərbaycanda da çox yayılıb və hamı tərəfindən bəyənilib. ${UZUN}`, /saytın qaydasından keçmir/);
  await red(`Əkizlərin yanında qanlar içində bir xəstə tapılıb və araşdırma aparılır. ${UZUN}`, /qan və ya meyit/);
  // Paylaşımda olmayan yer (2026-12-01): «xəstəxanada» — paylaşımın mətnində hospital yoxdur.
  await red(`Əkizlər xəstəxanada doğulublar və hələ orada qalırlar, anaları yanındadır. ${UZUN}`, /paylaşımda olmayan yer\/şərait yazır \(«xəstəxanada»\)/);
  assert.ok((await VD.xMetn(c, opt(`Əkizlər cəbhə bölgəsində doğulublar və hələ orada qalırlar. ${UZUN}`))).text, "müharibə sözü qadağan deyil (sahib, 2026-11-27)");
  await red("Əkizlər Braziliyada doğulub. Anaları onları çəkib.", /uzunluq/);
  await red("Əkizlər Braziliyada doğulandan sonra da bir-birini qucaqlamağa davam edirlər, ana bətnində olduğu kimi, onları anaları San-Pauluda çəkib.", /cümlə sayı 2/);
  await red("", /aydın fakt yoxdur/);
  // Qısa paylaşım — götürülmür; paylaşım alınmadı, açar yoxdur, Gemini cavab vermir — indi yoxlanmır (növbəti dövrədə yenidən).
  for (const [o, k, re] of [[opt(X_ELAVE, "So cute 😍"), "yox", /qısadır/], [opt(X_ELAVE, null), "gec", /alınmadı/], [{ ...opt(X_ELAVE), env: {} }, "gec", /GEMINI_API_KEY/]]) {
    seen.asked = [];
    const r = await VD.xMetn(c, o);
    assert.ok(re.test(r[k] || ""), JSON.stringify(r));
    assert.ok(!seen.asked.some(u => /generativelanguage/.test(u)), "Gemini soruşulmur");
  }
  assert.deepEqual(await VD.xMetn(c, opt(null)), { gec: "Gemini cavab vermir" });
  // Bütöv yol: xHazirla mətni buradan götürür.
  const dir = tmp(), file = path.join(dir, "reels.json");
  fs.writeFileSync(file, JSON.stringify({ items: [c.x] }));
  const x = await VD.xHazirla({ now: NOW, state: { skip: {} }, env: X_ENV, fetch: xNet(), policy: () => false, dir, log: () => {}, file,
    deps: { kadrYoxla: KADR_OK, indir: async (u, f) => (fs.writeFileSync(f, mp4()), "") } });
  assert.equal(x.text, `${IZAH} ${X_ELAVE}`);
  assert.deepEqual([x.izah, x.metn], [IZAH, "paylasim"]);
  assert.equal(x.title, "Yenidoğulmuş əkizlərin bir-birinə sarılaraq yatdığı anlar", "başlıq izahdır");
});

// Silinən video (2026-11-27, @Breaking911): paylaşımda «Bears-Lions» oyununa təcili xəbərdarlıq yayımının girməsindən başqa fakt yox idi,
// səs iki cümlə idi (izah + kadr təsviri). İndi belə video ötürülür, növbəti namizəd götürülür; fayl yalnız seçiləndə yüklənir.
test("X: a post with too little to say is skipped for good and the next candidate is taken; the clip is downloaded only for the chosen one; no Gemini — nothing is burnt", async () => {
  const dir = tmp(), file = path.join(dir, "reels.json");
  const bears = xi(200001, { a: "Breaking911", n: "Breaking911", m: "xeber", v: 3838656, c: "Bears-Lions matçı zamanı efirə ABŞ-ın təcili xəbərdarlıq sistemi daxil olub." });
  const ikinci = xi(200002, { v: 900000 });
  fs.writeFileSync(file, JSON.stringify({ items: [bears, ikinci] }));
  const st = { skip: {} }, got = [], logs = [];
  const elave = p => (/Bears-Lions/.test(p) ? "" : X_ELAVE);
  const x = await VD.xHazirla({ now: NOW, state: st, env: X_ENV, fetch: xNet(elave), policy: () => false, dir, log: s => logs.push(s), file,
    deps: { kadrYoxla: KADR_OK, indir: async (u, f) => { got.push(u); fs.writeFileSync(f, mp4()); return ""; } } });
  assert.equal(x.sourceUrl, "https://x.com/TheFigen_/status/200002");
  assert.ok(st.skip[VD.xId("200001")], "bir də sınanmır");
  assert.deepEqual(got, [ikinci.u], "ötürülən videonun faylı yüklənmir");
  assert.ok(logs.some(s => /ötürülür \(paylaşımda şərhə yetən aydın fakt yoxdur\) — @Breaking911/.test(s)), logs.join(" | "));
  // Hamısı ötürülür — video yoxdur.
  const st2 = { skip: {} };
  assert.equal(await VD.xHazirla({ now: NOW, state: st2, env: X_ENV, fetch: xNet(""), policy: () => false, dir, log: () => {}, file, deps: { indir: async () => "" } }), null);
  assert.equal(Object.keys(st2.skip).length, 2);
  // Açar yoxdur və ya Gemini cavab vermir: heç nə götürülmür, heç nə «yanmır» (növbəti dövrədə yenidən).
  for (const o of [{ env: {}, fetch: xNet() }, { env: X_ENV, fetch: xNet(null) }]) {
    const s3 = { skip: {} }, g3 = [];
    assert.equal(await VD.xHazirla({ now: NOW, state: s3, ...o, policy: () => false, dir, log: () => {}, file, deps: { indir: async u => (g3.push(u), "") } }), null);
    assert.deepEqual([Object.keys(s3.skip), g3], [[], []]);
  }
  assert.equal(VD.X_CEHD, 8, "bir dövrədə ən çox 8 namizəd (2026-11-29: 5-də boş X yoxlamalarının hamısı həddə dayanırdı)");
  // Şərh həddi: silinən videonun mətni keçmir; dünya videosunun mətni keçir.
  assert.match(VS.serhAzdir("Bears-Lions matçı zamanı efirə ABŞ-ın təcili xəbərdarlıq sistemi daxil olub. Stadionda idmançılar yaşıl sahə üzərində dayanaraq oyununu davam etdirirlər."),
    /şərh azdır: 2 cümlə, 153 simvol \(ən az 3 cümlə, 180 simvol\)/);
  assert.equal(VS.serhAzdir("İstanbulun Fatih rayonunda tramvay ilə İETT avtobusu toqquşub. Qəza nəticəsində on beş nəfər xəsarət alıb. Hadisə yerindən gələn məlumata görə yaralananlar müxtəlif xəstəxanalara aparılıb."), "");
  assert.match(VS.serhAzdir(""), /0 cümlə, 0 simvol/);
  assert.deepEqual(VS.SERH_MIN, { cumle: 3, simvol: 180 });
});

// Koordinator, 2026-11-29 (sahib: «Material çatmır — … Qəbul etmirəm»): ölçüdə X rədlərinin 101/111-i «şərhə yetən fakt yoxdur / mətn
// qısadır» idi, 30 namizədin 11-ində isə danışıq var. Paylaşımın mətni yetməyəndə mətn videonun danışığından qurulur; hədlər eynidir.
test("X: speech — when the post's text is not enough the clip's own speech (transcript) feeds the commentary, same gates; no speech → still skipped; FxTwitter retried; an empty window reopens X without its gap", async () => {
  const dir = tmp(), file = path.join(dir, "reels.json");
  const bears = xi(200001, { a: "Breaking911", n: "Breaking911", m: "xeber", v: 3838656, c: "Bears-Lions matçı zamanı efirə ABŞ-ın təcili xəbərdarlıq sistemi daxil olub." });
  fs.writeFileSync(file, JSON.stringify({ items: [bears] }));
  const ENV = { ...X_ENV, VIDEO_YAZI: "1" };
  const YAZI = "This is a test of the emergency alert system. The broadcast was interrupted during the game for about one minute and then the match coverage resumed in Chicago.";
  const danisiq = { audio: true, dil: "en", dil_p: 0.98, nitq_s: 14, soz: 29, metn: YAZI };
  const ELAVE = "Yayım oyun zamanı təxminən bir dəqiqə kəsilib. Bu, təcili xəbərdarlıq sisteminin sınağı olub. Sonra Çikaqodakı matçın yayımı davam edib.";
  // Paylaşımın mətni ilə Gemini boş qaytarır; danışığın yazısı tapşırıqda olanda mətn alınır.
  const seen = { asked: [], prompt: "" }, got = [], logs = [];
  const prompts = [], elave = p => { prompts.push(p); return /Videodakı danışığın yazısı/.test(p) ? ELAVE : ""; };
  const st = { skip: {} };
  const x = await VD.xHazirla({ now: NOW, state: st, env: ENV, fetch: xNet(elave, X_POST, seen), policy: () => false, dir, log: s => logs.push(s), file,
    deps: { kadrYoxla: KADR_OK, indir: async (u, f) => { got.push(u); fs.writeFileSync(f, mp4()); return ""; }, yaz: () => danisiq } });
  assert.equal(x.sourceUrl, "https://x.com/Breaking911/status/200001");
  assert.equal(x.text, `${bears.c} ${ELAVE}`, "izah + danışığın faktları");
  assert.deepEqual([x.metn, x.metn_menbe, x.yazi_dil], ["paylasim", "danisiq", "en"], "kadr yoxlaması (xKadrYoxla) dəyişmir");
  assert.deepEqual(got, [bears.u], "fayl bir dəfə endirilir (yazı üçün endirilən fayl montaja gedir)");
  assert.ok(prompts.some(p => /Videodakı danışığın yazısı \(dil: en\)[\s\S]*emergency alert system/.test(p)), "tapşırıqda danışığın yazısı var");
  assert.ok(logs.some(s => /X videosu: mətn paylaşım və danışıqdan \(en, 29 söz\)/.test(s)), logs.join(" | "));
  assert.equal(Object.keys(st.skip).length, 0);
  // Kvota (2026-11-29): namizədə BİR mətn sorğusu — paylaşımın mətni və danışığın yazısı birlikdə (əvvəl iki sorğu gedirdi).
  assert.equal(prompts.filter(p => /Paylaşım \(@Breaking911\)/.test(p)).length, 1, "bir X mətn sorğusu");
  // Mətni qısa (< 100 simvol), danışığı olmayan video Gemini-siz ötürülür: pulsuz yoxlama əvvəl.
  const qisaPost = "SCARY moment at the game tonight 😱 #NFL", gq = [], lq = [], sq = { skip: {} };
  const sessiz = { audio: true, dil: "en", dil_p: 0.33, nitq_s: 0, soz: 0, metn: "" };
  assert.equal(await VD.xHazirla({ now: NOW, state: sq, env: ENV, fetch: xNet(p => { gq.push(p); return ELAVE; }, qisaPost), policy: () => false, dir, log: s => lq.push(s), file,
    deps: { indir: async (u, f) => { fs.writeFileSync(f, mp4()); return ""; }, yaz: () => sessiz } }), null);
  assert.deepEqual([gq.length, Object.keys(sq.skip).length], [0, 1], "Gemini soruşulmur, namizəd bir də sınanmır");
  assert.ok(lq.some(s => /ötürülür \(paylaşımın mətni qısadır \(\d+ simvol\), danışıq yoxdur \(0 s nitq, 0 söz\) — Gemini soruşulmadı\)/.test(s)), lq.join(" | "));
  // Yazı alınmadı (Whisper qurulmadı): qısa mətnli namizəd «yanmır».
  const sy = { skip: {} };
  assert.equal(await VD.xHazirla({ now: NOW, state: sy, env: ENV, fetch: xNet(ELAVE, qisaPost), policy: () => false, dir, log: () => {}, file,
    deps: { indir: async (u, f) => { fs.writeFileSync(f, mp4()); return ""; }, yaz: () => null } }), null);
  assert.equal(Object.keys(sy.skip).length, 0);
  // Dövrənin payı: ən çox 3 namizəd Gemini-yə gedir (əvvəl 8-ə qədər); qalanı «yanmır» və növbəti dövrəyə qalır.
  const file5 = path.join(dir, "reels5.json");
  fs.writeFileSync(file5, JSON.stringify({ items: [1, 2, 3, 4, 5].map(i => xi(300000 + i, { v: 900000 - i })) }));
  const g5 = [], s5 = { skip: {} }, l5 = [];
  assert.equal(await VD.xHazirla({ now: NOW, state: s5, env: ENV, fetch: xNet(p => { if (/Paylaşım \(@/.test(p)) g5.push(p); return ""; }), policy: () => false, dir, log: s => l5.push(s), file: file5,
    deps: { indir: async (u, f) => { fs.writeFileSync(f, mp4()); return ""; }, yaz: () => sessiz } }), null);
  assert.deepEqual([g5.length, Object.keys(s5.skip).length, VD.X_GEMINI_CEHD, VD.X_ESLI_DOLU], [3, 3, 3, 100]);
  assert.ok(l5.some(s => /bu dövrənin Gemini payı \(3 namizəd\) bitdi — qalanlar növbəti dövrədə/.test(s)), l5.join(" | "));
  // Danışıq yoxdur (musiqi, küy): video əvvəlki kimi götürülmür, səbəbdə hər ikisi yazılır; kadr təsviri şərh sayılmır (27.11).
  const st2 = { skip: {} }, l2 = [];
  assert.equal(await VD.xHazirla({ now: NOW, state: st2, env: ENV, fetch: xNet(""), policy: () => false, dir, log: s => l2.push(s), file,
    deps: { indir: async (u, f) => { fs.writeFileSync(f, mp4()); return ""; }, yaz: () => ({ audio: true, dil: "en", dil_p: 0.33, nitq_s: 0, soz: 0, metn: "" }) } }), null);
  assert.ok(st2.skip[VD.xId("200001")]);
  assert.ok(l2.some(s => /ötürülür \(paylaşımda şərhə yetən aydın fakt yoxdur; danışıq yoxdur \(0 s nitq, 0 söz\)\)/.test(s)), l2.join(" | "));
  // Danışıqdan yazılan mətn də eyni hədlərdən keçir: iki cümləlik əlavə (şərh azdır) → götürülmür.
  const st3 = { skip: {} };
  assert.equal(await VD.xHazirla({ now: NOW, state: st3, env: ENV, fetch: xNet(p => (/Videodakı danışığın yazısı/.test(p) ? "Yayım kəsilib." : "")), policy: () => false, dir, log: () => {}, file,
    deps: { indir: async (u, f) => { fs.writeFileSync(f, mp4()); return ""; }, yaz: () => danisiq } }), null);
  assert.ok(st3.skip[VD.xId("200001")]);
  // Danışıqda söyüş: orijinal səs gedə bilər — video götürülmür.
  const st4 = { skip: {} }, l4 = [];
  assert.equal(await VD.xHazirla({ now: NOW, state: st4, env: ENV, fetch: xNet(""), policy: () => false, dir, log: s => l4.push(s), file,
    deps: { indir: async (u, f) => { fs.writeFileSync(f, mp4()); return ""; }, yaz: () => ({ ...danisiq, metn: `${YAZI} What the fuck is going on here` }) } }), null);
  assert.ok(l4.some(s => /danışıqda söyüş var/.test(s)), l4.join(" | "));
  // FxTwitter: birinci cavab 404, ikinci cəhd alınır; ikisi də alınmasa ikinci ünvan (api.vxtwitter.com).
  let n = 0;
  const f1 = async url => (url.startsWith("https://api.fxtwitter.com/") ? (n++ ? { ok: true, status: 200, json: async () => ({ tweet: { text: "Salam dünya https://t.co/x" } }) } : { ok: false, status: 404 }) : { ok: false, status: 404 });
  assert.equal(await VD.xEsli(bears, f1, 0), "Salam dünya");
  assert.equal(n, 2);
  const f2 = async url => (url === VD.VX_STATUS("Breaking911", "200001") ? { ok: true, status: 200, json: async () => ({ tweetID: "200001", text: "İkinci ünvandan #mətn" }) } : { ok: false, status: 403 });
  assert.equal(await VD.xEsli(bears, f2, 0), "İkinci ünvandan mətn");
  assert.equal(await VD.xEsli(bears, async () => ({ ok: false, status: 403 }), 0), "");
  // Seçim: X arasına görə ötürülüb, pəncərə boş qalır və bu saatda hədəfdən az video gedib → X arasını gözləmədən bir də yoxlanır;
  // gündəlik hədd dolubsa yoxlanmır; hədəf dolubsa (4 video gedib — sahib, 2026-11-30: «Instagrama çalış 4 video getsin saatda») yoxlanmır.
  const old = process.env.GITHUB_OUTPUT; process.env.GITHUB_OUTPUT = path.join(dir, "out.txt");
  try {
    const sec = Math.floor(NOW / 1000);
    const cagir = async (state, env = {}) => { let asked = 0; const l = [];
      await SV.sec({ articles: [], env: { VIDEO_ACAR: "1", MARAQLI_VIDEO: "0", HESAB_VIDEO: "0", SAHIB_NOVBE: "0", ZEMANET: "0", ...env }, now: NOW, state, fetch: async () => ({ ok: false }), cats: [], dir, log: s => l.push(s),
        xvideo: async () => { asked++; return null; }, dunya: async () => null, kanal: async () => null });
      return [asked, l]; };
    // Adi həddlər (ZEMANET=0); saat geridə qalanda X həddinin genişlənməsi — tests/video-dustur.test.cjs «zəmanət».
    const s1 = SV.readState("/yoxdur", NOW); s1.xv = { a: sec - 600 };
    const [a1, l1] = await cagir(s1);
    assert.equal(a1, 1, l1.join(" | "));
    assert.ok(l1.some(s => /pəncərə boşdur, bu saatda hədəfdən \(4\) az video gedib — X videosu arasını gözləmədən/.test(s)));
    const s5 = SV.readState("/yoxdur", NOW); s5.xv = Object.fromEntries(Array.from({ length: 12 }, (_, i) => [`x${i}`, sec - 600 - i * 3600]));
    assert.equal((await cagir(s5))[0], 0, "gündəlik hədd (12) dolub — arasız yoxlama yoxdur");
    const s6 = SV.readState("/yoxdur", NOW); s6.xv = { a: sec - 600 };
    const bas = Math.floor(NOW / 3600e3) * 3600;
    s6.pn = { [bas + 60]: { n: ["instagram"] }, [bas + 120]: { n: ["facebook", "instagram"] }, [bas + 180]: { n: ["instagram"] }, [bas + 240]: { n: ["instagram"] } };
    assert.equal((await cagir(s6))[0], 0, "bu saatda 4 video gedib — hədəf dolub");
    assert.equal((await cagir(Object.assign(SV.readState("/yoxdur", NOW), { xv: { a: sec - 600 } }), { VIDEO_TEZLIK: "kohne" }))[0], 0, "köhnə tezlikdə hədəf yoxdur");
  } finally { if (old === undefined) delete process.env.GITHUB_OUTPUT; else process.env.GITHUB_OUTPUT = old; }
});

test("qırmızı xətt 2: sources outside the feed list (world video, X) pass the foreign-source rule — nothing about Azerbaijan or its leadership, no blocked host", () => {
  const app = require("../.github/scripts/topics.cjs").loadApp(root);
  const t = (title, sourceUrl = "https://x.com/a/status/1", summary = "") => app.xariciPozur({ title, summary, sourceUrl });
  assert.equal(t("Yenidoğulmuş əkizlərin bir-birinə sarılaraq yatdığı anlar."), false);
  assert.equal(t("Dog rescued from frozen lake", "https://tv.example/v/1", "Firefighters pulled a dog from a frozen lake in Oslo."), false);
  assert.equal(t("Azərbaycan Prezidenti İlham Əliyev çıxış edib"), true);
  assert.equal(t("Neytral başlıq", "https://tv.example/v/1", "The president of Azerbaijan met the delegation."), true, "xülasədə də yoxlanır");
  assert.equal(t("Neytral başlıq", "https://www.meydan.tv/az/video/1"), true, "bağlı sayt");
  // Lentin qaydası (policyViolation) siyahıda olmayan mənbəni bütünlüklə rədd edir — dünya və X videoları ona görə ayrıca qaydadan keçir.
  assert.equal(app.policyViolation({ title: "Neytral", source: "Sınaq TV", sourceUrl: "https://tv.example/v/1" }), true);
  // Qayda hər yerdə növə görə seçilir: seçim (sosial-video.cjs), montaj (video-xeber.cjs), YouTube və TikTok (yalnız dünya videosu).
  assert.match(read(".github/scripts/sosial-video.cjs"), /xarici: a => app\.xariciPozur\(a\)/);
  // Hesab videosu (video-hesab.cjs, 2026-11-29: başqa müəllifin videosu) da xarici mənbə qaydasından keçir.
  assert.match(read(".github/scripts/video-xeber.cjs"), /x\?\.kind === "dunya" \|\| x\?\.kind === "x" \|\| x\?\.kind === "hesab" \|\| x\?\.kind === "kino" \? app\.xariciPozur\(x\) : app\.policyViolation\(x\)/);
  assert.equal(t("Avtoservisdə usta müştəriyə maşının hazır olacağını deyir", "https://www.instagram.com/reel/1/"), false);
  assert.equal(t("Bakıda Prezident İlham Əliyev", "https://www.instagram.com/reel/1/"), true, "hesab videosu: Azərbaycan rəhbərliyi mövzusu yox");
  // YouTube və TikTok (sahib, 2026-11-26: «Bəli, hamısına»): bizim montajımız olan X videosu (kind: "x") gedir; X-in xam videosu,
  // nişansız fayl və növsüz x.com xəbəri əvvəlki kimi getmir.
  const nisanli = Buffer.concat([mp4(4000), Buffer.from("comment=8ulduz.az")]);
  for (const [f, U] of [["youtube.cjs", require("../.github/scripts/youtube.cjs")], ["tiktok.cjs", require("../.github/scripts/tiktok.cjs")]]) {
    const s = read(`.github/scripts/${f}`);
    assert.match(s, /a\?\.kind === "dunya" \|\| a\?\.kind === "x" \|\| a\?\.kind === "hesab" \|\| a\?\.kind === "kino" \? app\.xariciPozur\(a\) : app\.policyViolation\(a\)/, f);
    const m = { id: "ab12".padEnd(16, "0"), own: true, kind: "x", title: "T", sourceUrl: "https://x.com/TheFigen_/status/100001" };
    assert.equal(U.foreignReason(m, nisanli, new Set(["100001"])), "", `${f}: «Çox baxılan» montajı`);
    assert.match(U.foreignReason({ ...m, kind: undefined }, nisanli), /sosial şəbəkədəndir/, `${f}: növsüz x.com xəbəri`);
    assert.match(U.foreignReason({ ...m, id: "100001" }, nisanli, new Set(["100001"])), /X videosudur/, `${f}: xam X videosu`);
    assert.match(U.foreignReason(m, mp4(4000)), /nişanı yoxdur/, `${f}: bizim montaj deyil`);
    assert.match(U.foreignReason({ ...m, own: false }, nisanli), /own: true yoxdur/, f);
  }
});

test("dünya videosu: per-source rules found in the live check — JSON-LD file, skip pattern, bigger rendition, feed-only, sitemap index", async () => {
  const page = `<script type="application/ld+json">{"@type":"VideoObject","contentUrl":"https:\\/\\/cdn.ex.co\\/a\\/720p.mp4","uploadDate":"2026-11-25"}</script>
    <video src="https://cdn.ex.co/playlist/1080p.mp4"></video><video src="https://media.w3.org/2010/05/sintel/trailer.mp4"></video>`;
  assert.deepEqual(VD.fayllar({ fayl: "jsonld" }, page, "https://i.example/tv/1"), ["https://cdn.ex.co/a/720p.mp4"], "səhifədəki başqa videolar yox, öz faylı");
  assert.deepEqual(VD.fayllar({ atla: "w3\\.org|playlist" }, page, "https://i.example/tv/1"), ["https://cdn.ex.co/a/720p.mp4"], "atla: saytın hər səhifəsindəki fayllar düşür");
  assert.deepEqual(VD.fayllar({ deyis: ["480x270_MP4", "1024x576_MP4"] }, `<video src="https://v.example/a/480x270_MP4_1.mp4">`, "https://m.example/"),
    ["https://v.example/a/1024x576_MP4_1.mp4", "https://v.example/a/480x270_MP4_1.mp4"], "iri keyfiyyət əvvəl, olmasa əsli");
  assert.match(VD.kecerli({ ...M1, fayl: "x" }), /fayl qaydası/);
  assert.match(VD.kecerli({ ...M1, deyis: ["a"] }), /deyis/);
  assert.match(VD.kecerli({ ...M1, atla: "(" }), /atla/);
  // Sayt xəritəsinin siyahısı → birinci hissə; sehife: false — fayl yalnız siyahıdan.
  const idx = `<sitemapindex><sitemap><loc>https://s.example/sitemaps/video/2026-11.xml</loc></sitemap><sitemap><loc>https://s.example/sitemaps/video/2026-10.xml</loc></sitemap></sitemapindex>`;
  const part = `<urlset><url><loc>https://s.example/video/yasam/kedi-kurtarildi</loc><video:video><video:title>Kedi itfaiye tarafından kurtarıldı</video:title>
    <video:description>${"Mahalle sakinleri ağaçta mahsur kalan kediyi fark edip itfaiyeye haber verdi. ".repeat(3)}</video:description><video:content_loc>https://cdn.s.example/1_1080p.mp4</video:content_loc>
    <video:publication_date>${new Date(NOW - 3600e3).toISOString()}</video:publication_date></video:video></url></urlset>`;
  const sm = { ...M1, ad: "Xəritə", nov: "sitemap", lent: "https://s.example/sitemap/video.xml", sec: "/video/yasam/" };
  const st = {};
  const pool = await VD.namizedler({ list: [sm], state: st, now: NOW, fetch: net({ [sm.lent]: idx, "https://s.example/sitemaps/video/2026-11.xml": part }), policy: () => false, log: () => {} });
  assert.deepEqual(pool.map(c => [c.a.title, c.fayllar]), [["Kedi itfaiye tarafından kurtarıldı", ["https://cdn.s.example/1_1080p.mp4"]]]);
  // Həddən iri fayl (HEAD content-length) namizəd olmur.
  const big = { ok: true, status: 200, headers: { get: k => (k === "content-length" ? String(200e6) : "video/mp4") }, text: async () => "" };
  const p2 = await VD.namizedler({ list: [sm], state: {}, now: NOW, fetch: net({ [sm.lent]: idx, "https://s.example/sitemaps/video/2026-11.xml": part, "https://cdn.s.example/1_1080p.mp4": big }), policy: () => false, log: () => {} });
  assert.deepEqual(p2, []);
  // Repodakı siyahı: «say kifayətdən artıq» — ən azı 20 aktiv mənbə, üç dildə.
  const act = VD.menbeler();
  assert.ok(act.length >= 20, `aktiv mənbə: ${act.length}`);
  assert.deepEqual([...new Set(act.map(m => m.dil))].sort(), ["en", "ru", "tr"]);
});

// Qan/meyit qaydası işlənən hissəyə baxmalıdır (2026-11-29 auditi): montaj mənbə videosunu 0-cı saniyədən götürür (video ≤ 59 s),
// əvvəl isə kadrlar bütün faylın 10–74%-indən alınırdı — 300 s-lik mənbədə görünən ilk 30 s heç yoxlanmırdı.
test("mənbə videosu: frames are checked only in the part the montage uses (first 90 s — the common limit since 2026-12-06), across all of it", () => {
  assert.equal(M.kadrPencere(300), 180);
  assert.equal(M.kadrPencere(25), 25);
  assert.equal(M.kadrPencere(0), 180, "müddət bilinmirsə — ən çox 180 s");
  assert.ok(M.KADR_SAY >= 18, "180 s-lik videoda ~10 s-dən bir kadr");
  const src = read(".github/scripts/video-menbe.cjs");
  // Adi klip (tam = false): 60 s pəncərə, KADR_SAY kadr; bütöv klip (sahib/tam) — tests/video-tam.test.cjs.
  assert.match(src, /kadrVaxtlari\(p\.dur, tam \? TAM_KADR_SAY : KADR_SAY, tam\)/);
  assert.match(src, /function kadrlar\(file, \{ run = [^}]*\}\), tam = false \} = \{\}\)/);
  // İlk və son saniyə mütləq nümunədədir (koordinator, 2026-12-01; iş 46622276694: «İHA» loqosu yalnız klipin ilk saniyəsində idi).
  const v = M.kadrVaxtlari(59);
  assert.equal(v.length, M.KADR_SAY);
  assert.equal(v[0], M.KADR_ILK_S);
  assert.ok(v.at(-1) >= 58.6 && v.at(-1) <= 59, String(v.at(-1)));
  assert.equal(M.kadrVaxtlari(300).at(-1), 179.7, "180 s-lik pəncərənin sonu");
});

const { spawnSync } = require("child_process");
const hasFfmpeg = spawnSync("ffmpeg", ["-version"]).status === 0 && spawnSync("ffprobe", ["-version"]).status === 0;
test("mənbə videosu: with real ffmpeg, a 150 s source (red 0–60 s, blue after) gives only red frames", { skip: !hasFfmpeg && "ffmpeg yoxdur" }, () => {
  const d = tmp(), f = path.join(d, "v.mp4");
  const r = spawnSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", "color=c=red:s=320x568:r=5:d=60", "-f", "lavfi", "-i", "color=c=blue:s=320x568:r=5:d=90",
    "-filter_complex", "[0:v][1:v]concat=n=2:v=1[v]", "-map", "[v]", "-c:v", "libx264", "-pix_fmt", "yuv420p", f]);
  assert.equal(r.status, 0, String(r.stderr));
  const jpg = M.kadrlar(f);
  assert.equal(jpg.length, M.KADR_SAY);
  for (const [i, b] of jpg.entries()) {
    const j = path.join(d, `k${i}.jpg`); fs.writeFileSync(j, b);
    const px = spawnSync("ffmpeg", ["-v", "error", "-i", j, "-vf", "scale=1:1", "-f", "rawvideo", "-pix_fmt", "rgb24", "-"]).stdout;
    assert.ok(px[0] > 150 && px[2] < 100, `kadr ${i + 1} qırmızı deyil (${[...px]}) — pəncərədən kənardan götürülüb`);
  }
});

test("dünya videosu: freshness — older than DX_YAS_DEQ (180) is not a candidate; an undated item takes its date from the page (article:published_time, JSON-LD), and without a date it is not taken as fresh", async () => {
  const desc = "Mahalle sakinleri ağaçta mahsur kalan kediyi fark edip itfaiyeye haber verdi. ".repeat(3);
  const url = (n, tarix) => `<url><loc>https://s.example/video/yasam/${n}</loc><video:video><video:title>Olay ${n} kameraya yansıdı</video:title><video:description>${desc}</video:description>
    <video:content_loc>https://cdn.s.example/${n}.mp4</video:content_loc>${tarix ? `<video:publication_date>${tarix}</video:publication_date>` : ""}</video:video></url>`;
  const iso = m => new Date(NOW - m * 60e3).toISOString();
  const part = `<urlset>${url("1-teze", iso(60))}${url("2-kohne", iso(240))}${url("3-meta", "")}${url("4-jsonld", "")}${url("5-tarixsiz", "")}</urlset>`;
  const sm = { ...M1, ad: "Xəritə", nov: "sitemap", lent: "https://s.example/sitemap/video.xml", sec: "/video/yasam/" };
  const sehife = extra => `<html><head><meta property="og:title" content="Olay">${extra}</head><body><p>${desc}</p></body></html>`;
  const map = { [sm.lent]: part,
    "https://s.example/video/yasam/3-meta": sehife(`<meta property="article:published_time" content="${iso(90)}">`),
    "https://s.example/video/yasam/4-jsonld": sehife(`<script type="application/ld+json">{"@type":"VideoObject","datePublished":"${iso(500)}"}</script>`),
    "https://s.example/video/yasam/5-tarixsiz": sehife("") };
  const st = {};
  const pool = await VD.namizedler({ list: [sm], state: st, now: NOW, fetch: net(map), policy: () => false, log: () => {}, dxDeq: 180 });
  assert.deepEqual(pool.map(c => c.a.sourceUrl.split("/").pop()), ["1-teze", "3-meta"]);
  assert.equal(pool[1].at, NOW - 90 * 60e3, "səhifənin vaxtı");
  assert.ok(st.skip[VD.idOf("https://s.example/video/yasam/5-tarixsiz")], "tarixsiz — bir də oxunmur");
  // Təzəlik söndürülüb (dxDeq 0): əvvəlki qayda — hamısı (siyahının 96 saatı içində).
  const p0 = await VD.namizedler({ list: [sm], state: {}, now: NOW, fetch: net(map), policy: () => false, log: () => {} });
  assert.equal(p0.length, 4, "MENBE_NAMIZED (4) qədər");
  // hazirla təzəliyi Variables-dan alır.
  assert.equal(require("../.github/scripts/social.cjs").tezeOptions({ DX_YAS_DEQ: "120" }).dx, 120);
});

// Qırmızı xətt «film/klip yox» (sahib): 2026-11-30 22:24 (Bakı) kanal yolu ilə «Azərbaycanfilm kinostudiyasında istehsal olunan Bəlalı
// sevgi filmi haqqında məlumat» (Kulis.az Telegram, iş 46482747508) Facebook və Instagram-a getdi — profilin lent.yayim süzgəcində «film»
// yox idi. Ölçü (7 günün 9 061 az başlığı): yeni süzgəc 16 başlıq tutur, hamısı kino xəbəridir; son 3 günün 104 videosundan heç birini.
test("qırmızı xətt: film footage — film, its case forms, kinofilm, kinostudiya, фильм are refused like clip, trailer and serial; incident news is not", () => {
  const D = require("../.github/scripts/video-dil.cjs").dil();
  for (const t of ["Azərbaycanfilm kinostudiyasında istehsal olunan Bəlalı sevgi filmi haqqında məlumat", "Əfsanəvi qorxu filmi ekranlara qayıdır", "“Avatar”ın növbəti iki filmi bu tarixlərdə yayımlanacaq",
    "Filmdə geyindiyi libası 267 minə satacaqlar", "2026-cı ildə dövlət sifarişi ilə hansı filmlər çəkiləcək?", "Lənkəranda ilk dəfə Beynəlxalq Film Festivalı keçirilib", "Новый фильм вышел в прокат", "Yeni klipi yayımlandı"])
    assert.equal(M.yayim({ title: t }, D), true, t);
  for (const t of ["Bakıda iki avtomobil toqquşub — anbaan görüntü", "Hadisə anı kameraya alınıb", "Yanğın anı mobil telefonla lentə alınıb", "Oğurluq anı filmə alınıb", "Fil balası xilas edilib"])
    assert.equal(M.yayim({ title: t }, D), false, t);
});

// Tam tərcümə (sahib, 2026-12-01: «Axıra qədər bütün tərcümə verilməlidir»): X videosunun xarici danışığı da mətn sorğusunun içində,
// hissə-hissə tərcümə olunur (video-yazi.cjs tercumeYoxla); düzəliş hissələri birləşdirsə və qeyd yumşaqdırsa əvvəlki tərcümə qalır.
test("X: foreign speech segments ride in the same text request and come back as a full per-segment translation", async () => {
  const VY = require("../.github/scripts/video-yazi.cjs");
  const segs = [{ b: 0, s: 4, m: "We are live from the stadium." }, { b: 4, s: 9.5, m: "The crowd has been waiting for 2 hours." }];
  const p = VD.xPromptOf("Stadionda azarkeşlər gözləyir", "Live from the stadium", "F1", undefined, "We are live from the stadium. The crowd has been waiting for 2 hours.", "en", segs);
  assert.match(p, /"tercume": videodakı danışıq xarici dildədir \(en\)/);
  assert.match(p, /\[2\] 4\.0–9\.5: The crowd has been waiting for 2 hours\./);
  assert.match(p, /Yalnız JSON qaytar: \{"elave": "\.\.\.", "basliq": "", "qisa_basliq": "", "qisa": "", "tercume": \["\.\.\.", "\.\.\."\], "adlar": \[\{"o": "\.\.\.", "az": "\.\.\."\}\]\}/);
  assert.doesNotMatch(VD.xPromptOf("İzah", "Mətn", "F1"), /tercume/);
  let r = await VY.tercumeYoxla(["Stadiondan canlı yayımdayıq.", "Azarkeşlər 2 saatdır gözləyir."], segs);
  assert.deepEqual(r, { seqmentler: [{ b: 0, s: 4, az: "Stadiondan canlı yayımdayıq." }, { b: 4, s: 9.5, az: "Azarkeşlər 2 saatdır gözləyir." }], ehate: 1 });
  r = await VY.tercumeYoxla(["Stadiondan canlı yayımdayıq.", "Azarkeşlər 3 saatdır gözləyir."], segs);
  assert.match(r.yox, /mənbəsində olmayan rəqəm: 3/);
  // Düzəliş hissələri birləşdirdi: qeyd yumşaqdırsa əvvəlki tərcümə, sərtdirsə video yoxdur.
  const birlesdi = async () => ({ text: "Hamısı bir cümlədə.", why: "" });
  assert.equal((await VY.tercumeYoxla(["A var.", "B var."], segs.map(h => ({ ...h, m: h.m.replace(/\d+/, "") })), { dovre: birlesdi, kecirmi: () => true })).seqmentler.length, 2);
  assert.match((await VY.tercumeYoxla(["A var.", "B var."], segs.map(h => ({ ...h, m: h.m.replace(/\d+/, "") })), { dovre: birlesdi })).yox, /dil düzəlişindən sonra hissələr tutmur/);
});

// Sahib, 2026-12-01: «Saytda videolentdə gedən bu videonu hazırlayın!» — əl ilə X yolu (VIDEO_TUR=x + VIDEO_XEBER), kanaldakı kimi (#492).
test("X: a manual pick (VIDEO_TUR=x + VIDEO_XEBER) goes straight to the X path with that post only — no schedule, no other video in its place", async () => {
  const SV = require("../.github/scripts/sosial-video.cjs"), os = require("os");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "elx-")), logs = [], args = [];
  const x = await SV.sec({ articles: [], env: { VIDEO_TUR: "x", VIDEO_XEBER: "https://x.com/TMZ/status/2127530677977362717", VIDEO_ACAR: "1", VIDEO_PAYLAS: "0" }, now: NOW, state: SV.readState("/yoxdur", NOW),
    dir, log: s => logs.push(s), xvideo: async a => { args.push(a); return null; }, kanal: async () => { throw new Error("kanal yox"); }, dunya: async () => { throw new Error("dünya yox"); } });
  assert.equal(x, null);
  assert.equal(args.length, 1);
  assert.equal(args[0].yalniz, "https://x.com/TMZ/status/2127530677977362717");
  assert.ok(logs.some(s => /əl ilə seçilən X paylaşımı hazırlanmadı/.test(s)), logs.join(" | "));
});

// Çərçivə (koordinator, 2026-12-01 — Collin Rugg: «Ms. Rachel ABŞ-nin islamlaşmasını dəstəklədiyini…»): başlıq və birinci cümlə
// paylaşımçının şərhini yox, danışığın/kadrın təsdiqlədiyini deyir; mübahisəli iddia təsdiqlənmirsə video getmir.
test("X: the poster's framing is not a fact — the same text request returns an exact explanation from the speech, which becomes the title; no confirmation → no video", async () => {
  const D = require("../.github/scripts/video-dil.cjs").dil();
  const p = VD.xPromptOf("Ms. Rachel ABŞ-nin islamlaşmasını dəstəklədiyini və hər kəsin ərəb dilini öyrənməli olduğunu deyib.", "mətn", "CollinRugg", D);
  assert.match(p, /Paylaşımçının rəyini, qiymətini və şərhini fakt kimi yazma/);
  assert.match(p, /"basliq": izah danışıqla və ya kadrla təsdiqlənməyən iddia/);
  const gem = body => async url => (/models\?pageSize/.test(url) ? { ok: true, json: async () => ({ models: [{ name: "models/gemini-3.5-flash-lite", supportedGenerationMethods: ["generateContent"] }] }) }
    : { ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text: JSON.stringify(body) }] } }] }) });
  const c = { id: VD.xId("2127477400355422401"), c: "Amerikalı xristian fəal Ms. Rachel ABŞ-nin islamlaşmasını dəstəklədiyini və hər kəsin ərəb dilini öyrənməli olduğunu deyib",
    x: { id: "2127477400355422401", a: "CollinRugg", n: "Collin Rugg" } };
  const esli = "Ms. Rachel says everyone should learn Arabic and shares a video teaching Arabic words to children on her channel this week";
  const logs = [], env = { GEMINI_API_KEY: "g", VIDEO_GEMINI_WAIT_MS: "0" };
  const m = await VD.xMetn(c, { env, fetch: gem({ basliq: "Uşaq bloqeri Ms. Rachel ərəb dilini öyrənməyi tövsiyə edib.",
    elave: "Bloqer kanalında uşaqlara ərəb sözlərini öyrədən yeni video paylaşıb. O, hər kəsin ərəb dilini öyrənməli olduğunu deyib. Videoda uşaqlar üçün sadə ərəb sözləri və onların mənası göstərilir." }), policy: () => false, log: s => logs.push(s), D, esli });
  assert.ok(m.text, JSON.stringify(m));
  assert.equal(m.izah, "Uşaq bloqeri Ms. Rachel ərəb dilini öyrənməyi tövsiyə edib");
  assert.ok(!/islamlaş/.test(`${m.title || ""} ${m.text}`), "paylaşımçının iddiası mətndə yoxdur");
  assert.ok(logs.some(s => /izah danışığa\/kadra görə düzəldildi — «Amerikalı xristian fəal/.test(s)), logs.join(" | "));
  // Təsdiq yoxdur, dəqiq izah da yoxdur → {"elave": ""} → video getmir.
  const yox = await VD.xMetn(c, { env, fetch: gem({ elave: "", basliq: "" }), policy: () => false, log: () => {}, D, esli });
  assert.ok(yox.yox);
});

// Videolent hovuzu (koordinator, 2026-12-01; sahibin beş nümunəsi 76 min – 3,6 mln, hamısı «Çox baxılan»dan): son 48 saatın Videolenti
// X namizədlərinin əsas mənbəyidir; sıra baxış sürəti × hesabın öz medianına nisbət × təzəlik.
test("X: the Videolent pool (48 h, the «Çox baxılan» window) is the main source — a strong video of a small account rises by its own median, a weak fresh one does not beat a strong 12-hour one", () => {
  const policy = () => false, saat = h => new Date(NOW - h * 3600e3).toISOString();
  const items = [
    xi(200001, { a: "TMZ", m: "kino", v: 2088079, t: saat(12.7), c: "MrBeast yarışmasında Lamborghini sürən iştirakçı Hindistanda motosikletlə toqquşub." }),
    xi(200002, { a: "WWE", m: "idman", v: 269000, t: saat(7.8), c: "LA Knight və Seth Rollinsin rinqdə nümayiş etdirdiyi təsirli qarşıdurma anları." }),
    xi(200003, { a: "NBA", m: "idman", v: 154000, t: saat(7), c: "Darius Acuff Jr. basketbol oyununda 18 xal toplayaraq komandasının qələbəsinə töhfə verib." }),
    ...[1, 2, 3, 4, 5].map(i => xi(200100 + i, { a: "TMZ", m: "kino", v: 90000, t: saat(30 + i), c: "TMZ-nin adi videosu: məşhurlar hava limanında jurnalistlərin suallarını cavablandırıb." })),
    ...[1, 2, 3].map(i => xi(200200 + i, { a: "WWE", m: "idman", v: 225000, t: saat(30 + i), c: "WWE-nin adi videosu: güləşçilər məşq zalında növbəti şou üçün hazırlaşıblar." })),
    xi(200300, { a: "TMZ", m: "kino", v: 5000000, t: saat(50), c: "Köhnə video: 48 saatdan əvvəl yayılmış məşhur görüntü yenidən gündəmə gəlib." }),
  ];
  const pool = VD.xNamizedler(items, { state: {}, now: NOW, policy });
  const ids = pool.map(c => c.x.id);
  assert.equal(ids[0], "200001", "TMZ (12,7 saat, hesabın medianının ~10 qatı) birincidir");
  assert.ok(ids.indexOf("200002") > 0 && ids.indexOf("200003") > ids.indexOf("200001"));
  assert.ok(!ids.includes("200300"), "48 saatdan köhnə hovuzda deyil");
  assert.equal(pool[0].nisbi, 10, "nisbət 10-a qədər");
  // Söndürülmüş hovuz — əvvəlki qayda: 3 saatdan köhnə yalnız gündəm (1 mln+).
  assert.deepEqual(VD.xNamizedler(items, { state: {}, now: NOW, policy, o: VD.xOptions({ X_HOVUZ_SAAT: "0" }) }).map(c => c.x.id), ["200001"]);
  // Baxış həddi: hovuzda ən az X_HOVUZ_MIN_BAXIS (20 000).
  assert.equal(VD.xNamizedler([xi(200400, { v: 15000, t: saat(5) })], { state: {}, now: NOW, policy }).length, 0);
});

// Azərbaycan çəkisi (audit-axin, 2026-12-01): data/reels.json «z» varsa mövzu əmsalının yerinə; mövzu icazəsi (k > 0) qalır.
test("X: the learned Azerbaijan weight (reels «z») replaces the hand-set topic weight when present; a topic without permission stays out", () => {
  const policy = () => false, t = new Date(NOW - 3600e3).toISOString();
  const a = xi(300001, { a: "NBA", m: "idman", v: 500000, t }), b = xi(300002, { a: "WWE", m: "idman", v: 500000, t, z: 3 });
  assert.deepEqual(VD.xNamizedler([a, b], { state: {}, now: NOW, policy }).map(c => c.x.id), ["300002", "300001"]);
  assert.deepEqual(VD.xNamizedler([a, { ...b, z: 0.2 }], { state: {}, now: NOW, policy }).map(c => c.x.id), ["300001", "300002"]);
  assert.equal(VD.xNamizedler([xi(300003, { m: "oyun", v: 900000, t, z: 5 })], { state: {}, now: NOW, policy }).length, 0, "icazəsiz mövzu z ilə də yox");
});

// Danışıqsız real görüntü, oxunuşsuz qol (koordinator, 2026-12-01; sahibin nümunələri — TMZ, çoban iti, çiyələk): 2 cümlə / 120 simvol,
// fakt paylaşımın mətnindən və kadrda; oxunuşlu qolda 3 cümlə / 180 qalır. Qol montajın səs qrupu kimi (video_qrup.py paritet).
test("X: a speechless real-footage video on the no-voice arm needs 2 sentences / 120 characters (fact from the post, seen in the frames); the voiced arm keeps 3 / 180", async () => {
  const D = require("../.github/scripts/video-dil.cjs").dil(), VSS = require("../.github/scripts/video-ssenari.cjs");
  assert.deepEqual(VSS.SERH_ORIJINAL, { cumle: 2, simvol: 120 });
  // Paritet video_qrup.py ilə eynidir: int(sha1(id).hexdigest(), 16) % 2.
  const crypto = require("crypto");
  for (const id of ["586c5f6a066d3c49", "bfb4ffe6b085fe73", "x"]) assert.equal(VD.paritet(id), Number(BigInt(`0x${crypto.createHash("sha1").update(id).digest("hex")}`) % 2n));
  assert.equal(VD.oxunussuz("bfb4ffe6b085fe73", {}), true);
  assert.equal(VD.oxunussuz("bfb4ffe6b085fe73", { VIDEO_SINAQ: "0" }), false, "sınaq söndürülüb — hamısı oxunuşla");
  assert.equal(VD.oxunussuz("586c5f6a066d3c49", {}), false);
  const p = VD.xPromptOf("Bir itin cəmi iki dəqiqə ərzində gördüyü iş görənləri təəccübləndirib.", "Border collie gathers the flock", "Rainmaker1973", D, "", "", [], true);
  assert.match(p, /İzahdan sonra oxunmayacaq 1–2 cümlə yaz/);
  assert.match(p, /kadrda görünməyən faktı yazma, heç nə uydurma/);
  assert.match(p, /ən az bir cümləyə yetən fakt yoxdursa/);
  assert.match(VD.xPromptOf("İzah.", "mətn", "a", D), /İzahdan sonra oxunacaq 2–3 cümlə yaz[\s\S]*ən az iki cümləyə yetən fakt yoxdursa/);
  const gem = body => async url => (/models\?pageSize/.test(url) ? { ok: true, json: async () => ({ models: [{ name: "models/gemini-3.5-flash-lite", supportedGenerationMethods: ["generateContent"] }] }) }
    : { ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text: JSON.stringify(body) }] } }] }) });
  const c = { id: "bfb4ffe6b085fe73", c: "Bir itin cəmi iki dəqiqə ərzində gördüyü iş görənləri təəccübləndirib", x: { id: "2127356976665620787", a: "Rainmaker1973", n: "Massimo" } };
  const env = { GEMINI_API_KEY: "g", VIDEO_GEMINI_WAIT_MS: "0" }, esli = "A border collie gathers the whole flock in two minutes";
  const cavab = { elave: "Çoban iti bütün sürünü iki dəqiqə ərzində bir yerə toplayıb." };
  const m = await VD.xMetn(c, { env, fetch: gem(cavab), policy: () => false, log: () => {}, D, esli, gorunti: true });
  assert.ok(m.text && m.gorunti, JSON.stringify(m));
  const logs = [], m3 = await VD.xMetn(c, { env, fetch: gem(cavab), policy: () => false, log: s => logs.push(s), D, esli });
  assert.match(m3.yox || "", /uzunluq|şərh azdır/, "oxunuşlu qolda 3 cümlə / 180");
  // Rədd olunan cavab jurnalda.
  await VD.xMetn(c, { env, fetch: gem({ elave: "" }), policy: () => false, log: s => logs.push(s), D, esli });
  assert.ok(logs.some(s => /X videosu: Gemini cavabı — \{"elave":""\}/.test(s)), logs.join(" | "));
  // Son yoxlama (iş axını «Videonu yoxla»): oxunuşsuz video (video.json voice: false) — 2 / 120.
  const wf = fs.readFileSync(path.join(__dirname, "..", ".github", "workflows", "sosial-video.yml"), "utf8");
  assert.match(wf, /VSS\.serhAzdir\(m\.text, m\.voice === false \? VSS\.SERH_ORIJINAL : VSS\.SERH_MIN\)/);
});

// Əl ilə seçim (koordinator, 2026-12-01): sahibin seçdiyi video paritetə qalmır — oxunuşsuz qol («qol»: «orijinal»), mətn 2 / 120.
test("X: a manual pick goes on the no-voice arm whatever the parity — «qol»: «orijinal» in xeber.json, the short-text rule (2 / 120) applies", async () => {
  const os = require("os"), dir = fs.mkdtempSync(path.join(os.tmpdir(), "elqol-")), file = path.join(dir, "reels.json");
  // Paritet 0 olan nömrə (oxunuşlu qol olardı): 2127530677977362717 → 586c5f6a066d3c49.
  fs.writeFileSync(file, JSON.stringify({ items: [xi("2127530677977362717", { a: "TMZ", m: "kino", v: 2088079, t: new Date(NOW - 12 * 3600e3).toISOString(), c: "MrBeast yarışmasında Lamborghini sürən iştirakçı Hindistanda motosikletlə toqquşub." })] }));
  assert.equal(VD.paritet(VD.xId("2127530677977362717")), 0);
  const sorgu = [];
  const x = await VD.xHazirla({ now: NOW, state: {}, env: { ...X_ENV, VIDEO_YAZI: "1", GEMINI_API_KEY: "g" }, policy: () => false, dir, log: () => {}, file, yalniz: "https://x.com/TMZ/status/2127530677977362717",
    deps: { xEsli: async () => "Contestant crashes Lamborghini into a motorbike in India", indir: async (u, f) => (fs.writeFileSync(f, "x"), ""), yaz: () => ({ audio: true, soz: 0, nitq_s: 0 }), erkenRedd: () => "",
      xMetn: async (c, o) => { sorgu.push(o.gorunti); return { text: "Mətn.", gorunti: o.gorunti }; }, kadrYoxla: async () => ({ ok: true }) } });
  assert.ok(x, "əl ilə seçim hazırlandı");
  assert.deepEqual(sorgu, [true], "qısa mətn də Gemini-yə oxunuşsuz qolda gedir");
  assert.deepEqual([x.qol, x.gorunti], ["orijinal", true]);
  // Avtomatik seçimdə qol yazılmır (paritet montajda).
  const sv = fs.readFileSync(path.join(__dirname, "..", ".github", "scripts", "sosial-video.cjs"), "utf8");
  assert.match(sv, /\.\.\.\(yalniz \? \{ elIle: true, qol: "orijinal" \} : \{\}\)/, "əl ilə kanal da");
});

// z öyrənilmiş istiqaməti də daşıyır (audit-axin, 2026-12-01): z olanda istiqamət əmsalı ikinci dəfə vurulmur.
test("X: when «z» is present it already holds the learned direction — the hand-set direction factor is not applied again", () => {
  const D = require("../.github/scripts/video-dil.cjs").dil(), t = new Date(NOW - 3600e3).toISOString();
  const c = "Arda Güler komandasına qələbə gətirən hərəkəti ilə yadda qaldı, azarkeşlər ayaqda alqışladı.";
  const ist = require("../.github/scripts/video-dil.cjs").istiqamet(c, D, { x: true });
  assert.ok(ist?.emsal > 1, "istiqamətli izah");
  const [a] = VD.xNamizedler([xi(310001, { a: "trtspor", m: "idman", v: 500000, t, c })], { state: {}, now: NOW, policy: () => false });
  const [b] = VD.xNamizedler([xi(310002, { a: "trtspor", m: "idman", v: 500000, t, c, z: 1.3 * ist.emsal })], { state: {}, now: NOW, policy: () => false });
  assert.ok(Math.abs(a.bal - b.bal) < 1e-6 * a.bal, `z = k × emsal → eyni bal (${a.bal} / ${b.bal})`);
});

// Ms. Rachel (koordinator, 2026-12-01; iş 46646092118): cavabda dəqiq «basliq» və tam tərcümə var idi, «elave» boş — video getmədi.
test("X: speech fully translated, an exact neutral explanation, but an empty «elave» — the text continues with the person's own translated words", async () => {
  const D = require("../.github/scripts/video-dil.cjs").dil();
  assert.match(VD.xPromptOf("İzah.", "mətn", "a", D, "danışıq", "en"), /"elave" BOŞ OLMASIN: adamın nə dediyini 2–3 cümlə ilə, neytral/);
  const gem = body => async url => (/models\?pageSize/.test(url) ? { ok: true, json: async () => ({ models: [{ name: "models/gemini-3.5-flash-lite", supportedGenerationMethods: ["generateContent"] }] }) }
    : { ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text: JSON.stringify(body) }] } }] }) });
  const seqmentler = [{ b: 0, s: 5, m: "Why don't people know about Palestinians?" }, { b: 5, s: 11, m: "As a preschool teacher I have seen children treated differently because of their names." }, { b: 11, s: 18, m: "Every child deserves to feel welcome in the classroom." }];
  const c = { id: VD.xId("2127477400355422401"), c: "Amerikalı xristian fəal Ms. Rachel ABŞ-nin islamlaşmasını dəstəklədiyini deyib", x: { id: "2127477400355422401", a: "CollinRugg", n: "Collin Rugg" } };
  const logs = [];
  const m = await VD.xMetn(c, { env: { GEMINI_API_KEY: "g", VIDEO_GEMINI_WAIT_MS: "0", TERCUME_MENA: "0" }, fetch: gem({ elave: "", basliq: "Uşaq bloqeri Ms. Rachel adlarına görə uşaqlara fərqli münasibətə qarşı çıxıb.",
    tercume: ["İnsanlar niyə fələstinlilər haqqında bilmir?", "Bağça müəllimi kimi uşaqlara adlarına görə fərqli münasibət göstərildiyini görmüşəm.", "Hər uşaq sinifdə özünü xoş qarşılanmış hiss etməlidir."] }),
    policy: () => false, log: s => logs.push(s), D, esli: "Ms. Rachel speaks about Palestinians and discrimination against children because of their names", yazi: seqmentler.map(s => s.m).join(" "), yaziDil: "en", seqmentler });
  assert.ok(m.text, JSON.stringify(m) + " | " + logs.join(" | "));
  assert.ok(!/islamlaş/.test(`${m.title || ""} ${m.text}`));
  assert.ok(logs.some(s => /«elave» boş idi — mətn adamın danışığının tərcüməsindən/.test(s)));
});

// Kadr cümləsi (koordinator, 2026-12-01 — çoban iti): yalnız oxunuşsuz qolda və danışıqsız real kadr videosunda ikinci cümlə kadr
// yoxlamasının gördüyü görünən hərəkətdir; ad, yer, ölkə, tarix, rəqəm, səbəb, qiymət, emosiya yoxdur.
test("X: a speechless no-voice video with no extra facts gets its second sentence from the frames — only a visible action; names, places, numbers and emotions are refused; never on the voiced arm", async () => {
  const D = require("../.github/scripts/video-dil.cjs").dil(), os = require("os");
  assert.equal(VD.kadrCumleYoxla("İt sürünün ətrafında qaçaraq qoyunları bir-bir qapıya doğru sürür.", "dog gathers sheep"), "");
  assert.match(VD.kadrCumleYoxla("İt Şotlandiyada qoyunları qapıya doğru sürür.", "dog"), /ad\/yer: Şotlandiyada/);
  assert.match(VD.kadrCumleYoxla("İt 300 qoyunu iki dəqiqədə qapıya doğru sürür.", "dog"), /rəqəm/);
  assert.match(VD.kadrCumleYoxla("Sevincli it qoyunları qapıya doğru sürür və hamı heyran qalır.", "dog"), /emosiya/);
  assert.match(VD.xKadrPromptOf("Mətn.", 4, D, true), /"kadr_cumle": kadrlarda AÇIQ görünən hərəkəti[\s\S]*"sebeb": "", "kadr_cumle": ""\}/);
  assert.doesNotMatch(VD.xKadrPromptOf("Mətn.", 4, D), /kadr_cumle/);
  // xMetn: oxunuşsuz qolda boş «elave» — rədd yox, kadr cümləsi lazımdır; oxunuşlu qolda rədd.
  const gem = body => async url => (/models\?pageSize/.test(url) ? { ok: true, json: async () => ({ models: [{ name: "models/gemini-3.5-flash-lite", supportedGenerationMethods: ["generateContent"] }] }) }
    : { ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text: JSON.stringify(body) }] } }] }) });
  const c = { id: "bfb4ffe6b085fe73", c: "Bir itin cəmi iki dəqiqə ərzində gördüyü iş görənləri təəccübləndirib", x: { id: "2127356976665620787", a: "Rainmaker1973", n: "Massimo" } };
  const env = { GEMINI_API_KEY: "g", VIDEO_GEMINI_WAIT_MS: "0" }, bos = gem({ elave: "", basliq: "Bir itin cəmi iki dəqiqə ərzində gördüyü iş görənləri təəccübləndirib." });
  const m = await VD.xMetn(c, { env, fetch: bos, policy: () => false, log: () => {}, D, esli: "This dog knows his job perfectly", gorunti: true });
  assert.deepEqual([m.kadrCumle, m.gorunti, m.text], [true, true, "Bir itin cəmi iki dəqiqə ərzində gördüyü iş görənləri təəccübləndirib."]);
  assert.ok((await VD.xMetn(c, { env, fetch: bos, policy: () => false, log: () => {}, D, esli: "This dog knows his job perfectly" })).yox, "oxunuşlu qolda kadr cümləsi yoxdur");
  // xHazirla: kadr yoxlaması cümləni verir → mətn = izah + cümlə, jurnalda «kadr cümləsi».
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "kc-")), file = path.join(dir, "reels.json"), logs = [];
  fs.writeFileSync(file, JSON.stringify({ items: [xi("2127356976665620787", { a: "Rainmaker1973", m: "maraqli", v: 3690973, t: new Date(NOW - 20 * 3600e3).toISOString(), c: c.c })] }));
  const x = await VD.xHazirla({ now: NOW, state: {}, env: { ...X_ENV, VIDEO_YAZI: "1", GEMINI_API_KEY: "g" }, policy: () => false, dir, log: s => logs.push(s), file, yalniz: "2127356976665620787",
    deps: { xEsli: async () => "This dog knows his job perfectly", indir: async (u, f) => (fs.writeFileSync(f, "x"), ""), yaz: () => ({ audio: true, soz: 0, nitq_s: 0 }), erkenRedd: () => "",
      xMetn: (cc, o) => VD.xMetn(cc, { ...o, fetch: bos }), kadrYoxla: async (o) => { assert.equal(o.kadrCumle, true); return { ok: true, kadrCumle: "İt sürünün ətrafında qaçaraq qoyunları bir-bir qapıya doğru sürür." }; } } });
  assert.ok(x, logs.join(" | "));
  assert.equal(x.text, "Bir itin cəmi iki dəqiqə ərzində gördüyü iş görənləri təəccübləndirib. İt sürünün ətrafında qaçaraq qoyunları bir-bir qapıya doğru sürür.");
  assert.equal(x.kadr_cumle, "İt sürünün ətrafında qaçaraq qoyunları bir-bir qapıya doğru sürür.");
  assert.ok(logs.some(s => /X videosu: kadr cümləsi: «İt sürünün ətrafında qaçaraq qoyunları bir-bir qapıya doğru sürür\.»/.test(s)), logs.join(" | "));
});

// Ms. Rachel (iş 46660769576): 23 hissəyə 22 tərcümə — «say tutmur»; tərcümə ayrıca sorğu ilə bir dəfə (dunyaTercume).
test("X: a translation whose segment count does not match gets one separate translation request; any other refusal is not retried", async () => {
  const D = require("../.github/scripts/video-dil.cjs").dil();
  const seqmentler = [{ b: 0, s: 5, m: "As a preschool teacher I have seen children treated differently because of their names." }, { b: 5, s: 11, m: "Every child deserves to feel welcome in the classroom." }, { b: 11, s: 17, m: "We should learn about each other's cultures." }];
  const cavablar = [
    { elave: "O, bağça müəllimi kimi uşaqlara adlarına görə fərqli münasibət göstərildiyini gördüyünü deyib. Onun sözlərinə görə, hər uşaq sinifdə özünü xoş qarşılanmış hiss etməlidir.",
      basliq: "", tercume: ["Bağça müəllimi kimi uşaqlara adlarına görə fərqli münasibət göstərildiyini görmüşəm.", "Hər uşaq sinifdə özünü xoş qarşılanmış hiss etməlidir."] },
    { tercume: ["Bağça müəllimi kimi uşaqlara adlarına görə fərqli münasibət göstərildiyini görmüşəm.", "Hər uşaq sinifdə özünü xoş qarşılanmış hiss etməlidir.", "Biz bir-birimizin mədəniyyətini öyrənməliyik."] },
  ];
  let n = 0;
  const f = async url => (/models\?pageSize/.test(url) ? { ok: true, json: async () => ({ models: [{ name: "models/gemini-3.5-flash-lite", supportedGenerationMethods: ["generateContent"] }] }) }
    : { ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text: JSON.stringify(cavablar[Math.min(n++, 1)]) }] } }] }) });
  const c = { id: VD.xId("2127477400355422401"), c: "Uşaq bloqeri Ms. Rachel adlarına görə uşaqlara fərqli münasibətə qarşı çıxıb", x: { id: "2127477400355422401", a: "CollinRugg", n: "Collin Rugg" } };
  const logs = [];
  const m = await VD.xMetn(c, { env: { GEMINI_API_KEY: "g", VIDEO_GEMINI_WAIT_MS: "0", TERCUME_MENA: "0" }, fetch: f, policy: () => false, log: s => logs.push(s), D, esli: "Ms. Rachel speaks about children and names in the classroom", yazi: seqmentler.map(s => s.m).join(" "), yaziDil: "en", seqmentler });
  assert.ok(m.tercume, JSON.stringify(m) + " | " + logs.join(" | "));
  assert.equal(m.tercume.seqmentler.length, 3);
  assert.ok(n >= 2, "mətn sorğusu + bir ayrıca tərcümə sorğusu (dil düzəlişi ola bilər)");
  assert.ok(logs.some(s => /sayı tutmur \(2\/3\) — tərcümə ayrıca sorğu ilə bir dəfə/.test(s)), logs.join(" | "));
});

// z-nin həddi (audit-axin, 2026-12-01: maraq balı pillə kimi 1e-6 … 1e6): sosial seçimdə [1/10, 10].
test("X: «z» is clamped to [1/X_Z_MAX, X_Z_MAX] (10) in the social pick — an interesting video leads, a fresh strong one is not shut out", () => {
  const t = new Date(NOW - 3600e3).toISOString(), policy = () => false;
  const maraqli = xi(320001, { a: "TMZ", m: "kino", v: 100000, t, z: 1e6 }), teze = xi(320002, { a: "NBA", m: "idman", v: 2000000, t });
  assert.deepEqual(VD.xNamizedler([maraqli, teze], { state: {}, now: NOW, policy }).map(c => c.x.id), ["320002", "320001"], "10 qat: 20× baxış fərqini bağlamır");
  assert.deepEqual(VD.xNamizedler([maraqli, { ...teze, v: 300000 }], { state: {}, now: NOW, policy }).map(c => c.x.id), ["320001", "320002"]);
  assert.equal(VD.xNamizedler([xi(320003, { v: 500000, t, z: 1e-6 })], { state: {}, now: NOW, policy }).length, 1, "zəif bal da namizəddir, yalnız geri düşür");
  assert.equal(VD.xOptions({ X_Z_MAX: "1000" }).zMax, 1000);
});

// Çoban iti (iş 46664465464): mətn sorğusu «Ev şəraitində çəkilən videoda…» yazdı, video çəmənlikdədir (koordinator, 2026-12-01).
test("X: on the no-voice arm a short post (no facts beyond the explanation) gets no text request — the second sentence is only the frame sentence; an «elave» claiming a place or setting not in the explanation is refused", async () => {
  const D = require("../.github/scripts/video-dil.cjs").dil();
  assert.equal(VD.elaveYer("Ev şəraitində çəkilən videoda ev heyvanının hərəkəti əks olunub.", "Bir itin iki dəqiqədə gördüyü iş"), "şəraitində");
  assert.equal(VD.elaveYer("Hadisə küçədə baş verib.", "Mayamidə küçədə qadın saxlanılıb"), "", "izahda olan yer keçir");
  assert.equal(VD.elaveYer("Futbolçu son dəqiqədə qol vurub.", "x"), "");
  let sorgu = 0;
  const gem = body => async url => { if (/models\?pageSize/.test(url)) return { ok: true, json: async () => ({ models: [{ name: "models/gemini-3.5-flash-lite", supportedGenerationMethods: ["generateContent"] }] }) };
    sorgu++; return { ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text: JSON.stringify(body) }] } }] }) }; };
  const c = { id: "bfb4ffe6b085fe73", c: "Bir itin cəmi iki dəqiqə ərzində gördüyü iş görənləri təəccübləndirib", x: { id: "2127356976665620787", a: "Rainmaker1973", n: "Massimo" } };
  const env = { GEMINI_API_KEY: "g", VIDEO_GEMINI_WAIT_MS: "0" }, logs = [];
  const m = await VD.xMetn(c, { env, fetch: gem({ elave: "Ev şəraitində çəkilən videoda ev heyvanının hərəkəti əks olunub." }), policy: () => false, log: s => logs.push(s), D, esli: "This dog knows his job", gorunti: true });
  assert.deepEqual([m.kadrCumle, sorgu], [true, 0], "qısa paylaşım + izah: mətn sorğusu yoxdur");
  assert.ok(logs.some(s => /mətn sorğusu yoxdur, ikinci cümlə kadrdan/.test(s)));
  // Uzun paylaşım, oxunuşlu qol: «elave» yer/şərait uydurursa — rədd; oxunuşsuz qolda kadr cümləsi yolu.
  const uzun = "This dog gathers the whole flock of sheep into the pen within two minutes while the farmer watches from the gate.";
  const r1 = await VD.xMetn(c, { env, fetch: gem({ elave: "Ev şəraitində çəkilən videoda ev heyvanının qısa müddətdə həyata keçirdiyi hərəkət əks olunub. Bu hərəkət izləyiciləri heyran qoyub." }), policy: () => false, log: () => {}, D, esli: uzun });
  assert.match(r1.yox || "", /paylaşımda olmayan yer\/şərait yazır \(«şəraitində»\)/);
  const r2 = await VD.xMetn(c, { env, fetch: gem({ elave: "Ev şəraitində çəkilən videoda ev heyvanının hərəkəti əks olunub." }), policy: () => false, log: () => {}, D, esli: uzun, gorunti: true });
  assert.equal(r2.kadrCumle, true);
});

test("X: the title is not cut at an abbreviation (Ms., Mr., Dr. …) — iş 46668081089 left «Amerikalı xristian fəal Ms»", () => {
  assert.equal(VD.xBasliq("Amerikalı fəal Ms. Rachel fələstinlilər haqqında danışıb. İkinci cümlə."), "Amerikalı fəal Ms. Rachel fələstinlilər haqqında danışıb");
  assert.equal(VD.xBasliq("Dr. Smith xəstəxanada çıxış edib. Sonra."), "Dr. Smith xəstəxanada çıxış edib");
  assert.equal(VD.xBasliq("Bir cümlə. İkinci."), "Bir cümlə");
});

test("X: a manual pick (tur + xeber) does not read or write the clip rejection print — the gates decide again (Ms. Rachel after #591)", () => {
  const wf = fs.readFileSync(path.join(__dirname, "..", ".github", "workflows", "sosial-video.yml"), "utf8"), a = wf.indexOf("      - name: Xəbər seç\n"), step = wf.slice(a, wf.indexOf("\n      - ", a + 10));
  assert.ok(step.includes("VIDEO_IZ: ${{ (github.event_name == 'workflow_dispatch' && inputs.xeber != '') && '0' || '' }}"));
  const VO = require("../.github/scripts/video-ortuk.cjs");
  assert.equal(VO.izTap("yoxdur.mp4", { env: { VIDEO_IZ: "0", VIDEO_IZ_FAYL: "x.json" } }), null, "VIDEO_IZ=0 — iz oxunmur");
});

// Cümlə sayı (koordinator, 2026-12-02 — Ms. Rachel, iş 46855737527: «cümlə sayı 6 (3–5)»): qapı yumşalmır, kod cümlə kəsmir; Gemini-dən
// bir dəfə «dəqiq N cümlə, faktları dəyişmə» istənir. İkinci cavab da aralıqdan kənardırsa element rədd olunur. Hər iki cavab jurnalda.
test("X text: a sentence count outside 3–5 asks Gemini once for exactly N sentences with the same facts — 6 → 5 passes, 6 → 6 is refused, both answers logged, the first sentence must not change", async () => {
  const D = require("../.github/scripts/video-dil.cjs").dil();
  const IZAH = "Məktəbəqədər təhsil müəllimi Rachel uşaqlara adlarına görə fərqli münasibəti tənqid edib";
  const ALTI = ["Müəllim bağçada uşaqlarla hər gün işlədiyini deyib.", "O, bəzi uşaqlara adlarına görə fərqli yanaşıldığını görüb.", "Müəllimin sözlərinə görə, bu uşaqlar sinifdə tək qalır.", "Bu, onların özünə inamına təsir edir.", "Rachel hər uşağın sinifdə xoş qarşılanmalı olduğunu bildirib."];
  const BES = ["Müəllim bağçada uşaqlarla hər gün işlədiyini və bəzi uşaqlara adlarına görə fərqli yanaşıldığını görüb.", "Müəllimin sözlərinə görə, bu uşaqlar sinifdə tək qalır.", "Bu, onların özünə inamına təsir edir.", "Rachel hər uşağın sinifdə xoş qarşılanmalı olduğunu bildirib."];
  const run = async ikinci => {
    const cavab = [JSON.stringify({ elave: ALTI.join(" "), basliq: "" }), ikinci], sorgu = [], logs = [];
    const f = async (url, o) => {
      if (/models\?pageSize/.test(url)) return { ok: true, json: async () => ({ models: [{ name: "models/gemini-3.5-flash-lite", supportedGenerationMethods: ["generateContent"] }] }) };
      const pr = JSON.parse(o.body).contents[0].parts.map(p => p.text || "").join(" ");
      // Ekran başlığının ikinci sorğusu (VS.qisaSigan; sahib, 2026-12-06 — başlıq 2 sətrə sığmır): bu testin mövzusu deyil, ayrıca sayılır.
      if (/Əvvəlki variant qəbul olunmadı/.test(pr)) return { ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text: "{}" }] } }] }) };
      sorgu.push(pr);
      return { ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text: cavab.shift() ?? "{}" }] } }] }) };
    };
    const c = { id: VD.xId("2127477400355422401"), c: IZAH, x: { id: "2127477400355422401", a: "CollinRugg", n: "Collin Rugg" } };
    const m = await VD.xMetn(c, { env: { GEMINI_API_KEY: "g", VIDEO_GEMINI_WAIT_MS: "0" }, fetch: f, policy: () => false, log: s => logs.push(s), D,
      esli: "A preschool teacher says some children are treated differently in class because of their names and lose confidence" });
    return { m, sorgu, logs };
  };
  // 6 → 5: keçir; ikinci sorğu dəqiq 5 cümlə istəyir, birinci cümləni və mətni verir.
  let r = await run(JSON.stringify({ text: `${IZAH}. ${BES.join(" ")}` }));
  assert.ok(r.m.text, JSON.stringify(r.m) + " | " + r.logs.join(" | "));
  assert.equal(r.m.text.split(/(?<=[.!?…])\s+(?=[\p{Lu}\d«"])/u).length, 5);
  assert.equal(r.sorgu.length, 2, r.logs.join(" | "));
  assert.match(r.sorgu[1], /DƏQİQ 5 cümlə/);
  assert.ok(r.sorgu[1].includes(`«${IZAH}.»`));
  assert.ok(r.logs.some(s => s.startsWith("X videosu: cümlə sayı 6 (3–5) — birinci cavab: «") && s.includes(ALTI[4])), r.logs.join(" | "));
  assert.ok(r.logs.some(s => s.startsWith("X videosu: cümlə sayı — ikinci cavab (5 cümlə istəndi): «") && s.includes(BES[0])), r.logs.join(" | "));
  // 6 → 6: rədd (qapı yumşalmır, kod kəsmir); üçüncü sorğu yoxdur.
  r = await run(JSON.stringify({ text: `${IZAH}. ${ALTI.join(" ")}` }));
  assert.equal(r.m.text, undefined);
  assert.match(r.m.yox, /^əlavə mətn yoxlamadan keçmədi: cümlə sayı 6 \(3–5\) \(ikinci cavabda\)$/);
  assert.equal(r.sorgu.length, 2);
  assert.ok(r.logs.some(s => /ikinci cavab \(5 cümlə istəndi\)/.test(s)));
  // İkinci cavab birinci cümləni (izahı) dəyişibsə: rədd.
  r = await run(JSON.stringify({ text: `Rachel uşaqlar haqqında danışıb. ${BES.join(" ")}` }));
  assert.match(r.m.yox, /ikinci cavabda birinci cümlə \(izah\) dəyişib/);
});

// Mətn bir az qısadır (sahib, 2026-12-10 — Arda Güler, @lvntozrn: «uzunluq 161 (180–750)» iki cəhdi yandırdı): eyni yol — Gemini-dən bir dəfə
// bir cümlə artıq; qapı yumşalmır, ikinci cavab da qısadırsa rədd.
test("X text: a text just under 180 characters asks Gemini once for one more sentence with the same facts — a long enough answer passes, a short one is refused", async () => {
  const D = require("../.github/scripts/video-dil.cjs").dil();
  const IZAH = "Arda Gülərin qolu ilin qoluna namizəd olan on qol siyahısına daxil edilib";
  const UC = ["Siyahıda on müxtəlif qol var.", "Qollar videoda göstərilir."];
  const DORD = ["Siyahıda müxtəlif liqalarda vurulmuş on qol yer alıb.", "Arda Gülərin qolu da bu qolların arasında göstərilir.", "Videoda qolların hər biri ardıcıl təqdim olunur."];
  const run = async ikinci => {
    const cavab = [JSON.stringify({ elave: UC.join(" "), basliq: "" }), ikinci], sorgu = [], logs = [];
    const f = async (url, o) => {
      if (/models\?pageSize/.test(url)) return { ok: true, json: async () => ({ models: [{ name: "models/gemini-3.5-flash-lite", supportedGenerationMethods: ["generateContent"] }] }) };
      const pr = JSON.parse(o.body).contents[0].parts.map(p => p.text || "").join(" ");
      if (/Əvvəlki variant qəbul olunmadı/.test(pr)) return { ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text: "{}" }] } }] }) };
      sorgu.push(pr);
      return { ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text: cavab.shift() ?? "{}" }] } }] }) };
    };
    const c = { id: VD.xId("2129477512694473003"), c: IZAH, x: { id: "2129477512694473003", a: "lvntozrn", n: "Levent" } };
    const m = await VD.xMetn(c, { env: { GEMINI_API_KEY: "g", VIDEO_GEMINI_WAIT_MS: "0" }, fetch: f, policy: () => false, log: s => logs.push(s), D,
      esli: "2026 YILIN GOLÜ'ne aday 10 gol belirlendi. Listede Arda Güler'in harika golü de var. Videoda on gol sırayla gösteriliyor." });
    return { m, sorgu, logs };
  };
  let r = await run(JSON.stringify({ text: `${IZAH}. ${DORD.join(" ")}` }));
  assert.ok(r.m.text, JSON.stringify(r.m) + " | " + r.logs.join(" | "));
  assert.equal(r.sorgu.length, 2, r.logs.join(" | "));
  assert.match(r.sorgu[1], /DƏQİQ 4 cümlə/);
  assert.ok(r.logs.some(s => /^X videosu: mətn qısadır \(uzunluq \d+ \(180–750\)\) — birinci cavab: «/.test(s)), r.logs.join(" | "));
  r = await run(JSON.stringify({ text: `${IZAH}. ${UC.join(" ")} Bu maraqlıdır.` }));
  assert.match(r.m.yox, /^əlavə mətn yoxlamadan keçmədi: uzunluq \d+ \(180–750\) \(ikinci cavabda\)$/);
  assert.equal(r.sorgu.length, 2);
});

test("sahibin növbəsi: Gemini's broken frame-check answer («kadrlar yoxlanmadı (cavab JSON deyil)») is a temporary error, not one of the 3 attempts", () => {
  const s = "X videosu: kadrlar yoxlanmadı (cavab JSON deyil) — yoxlanmamış video getmir, namizəd 45 dəq sonra yenidən — @lvntozrn";
  assert.ok(VD.SAHIB_GEC.test(VD.sebebOzu(s)));
  assert.ok(!VD.SAHIB_GEC.test(VD.sebebOzu("X videosu: ötürülür (qan və ya meyit sözü) — @a: x")));
  assert.match(fs.readFileSync(path.join(__dirname, "../.github/scripts/sosial-video.cjs"), "utf8"), /const SAHIB_SEBEB = \/X videosu: \([^)]*kadrlar yoxlanmadı\)/, "səbəb sətri tutulur (ümumi «bu dövrədə…» əvəzinə)");
});

// Başlıq, kadr və diktor uyğunluğu (sahib, 2026-12-07 — metro/eskalator, iş 47833963728; tests/basliq-kadr-uygun.test.cjs): xəbər və dünya
// yollarında kadr yoxlaması başlığı, qısa başlığı, diktoru və saytın qaydasını görür; kadra uyğun başlıq x-ə (xeber.json) yazılır, köhnə
// qısa başlıq atılır. Yeni sorğu yoxdur (kadr stub-u bir dəfə çağırılır).
test("xəbər videosu: metro-type mismatch — the frame-matched title goes into xeber.json, the old short title is dropped", async () => {
  const FILL = "Layihə sakinlərin rahatlığı üçün nəzərdə tutulub və uzun müddət xidmət göstərəcək. Tikinti işləri müasir standartlara uyğun aparılıb. Ərazidə abadlıq işləri də görülüb və yaşıllıq zolaqları salınıb. Yeni obyekt ətraf məhəllələrin sakinləri üçün də əlçatan olacaq. Rəsmilər bildirib ki, oxşar işlər davam etdiriləcək. Sərnişinlər yola piyada davam etməli olublar.";
  const a = { id: "e1".padEnd(16, "0"), title: "Bakı metrosunda eskalatorun qəfil dayanması sıxlığa səbəb olub", summary: "Qısa xülasə.", category: "gundem", lang: "az", source: "APA", sourceUrl: "https://apa.az/m1",
    publishedAt: new Date(NOW - 10 * 60e3).toISOString(), video: true, alts: Array(7).fill({ source: "X" }) };
  const body = "Bakı Metropoliteninin Nizami stansiyasında sərnişin eskalatoru qəfil dayanıb. Eskalatorun dayanması sıxlığın yaranmasına səbəb olub. Sərnişinlər yola piyada davam etməli olublar.";
  const f = async (url, o = {}) => (/generativelanguage/.test(url)
    ? (/models\?pageSize/.test(url) ? { ok: true, json: async () => ({ models: [] }) } : { ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text: JSON.stringify({ uygun: true, text: FILL, qisa: "Metroda eskalator dayandı", axtar: [] }) }] } }] }) })
    : url === a.sourceUrl ? res.text(`<html><head><meta property="og:description" content="${body}"></head><body><p>${body}</p></body></html>`) : { ok: false, text: async () => "" });
  const dir = tmp(), old = process.env.GITHUB_OUTPUT, logs = [], soruldu = [];
  process.env.GITHUB_OUTPUT = path.join(dir, "out.txt");
  try {
    const mv = { file: "klip-menbe.mp4", url: "https://cdn.apa.az/v/m1.mp4", sehife: a.sourceUrl, kredit: "APA", bytes: 1 };
    const YENI = "Bakı metrosunda sərnişinlər eskalatorla hərəkət edir";
    const x = await SV.sec({ articles: [a], env: { VIDEO_ACAR: "1", GEMINI_API_KEY: "g", DUNYA_VIDEO: "0", X_VIDEO: "0", MARAQLI_VIDEO: "0", VIDEO_REAL: "0" }, now: NOW, state: SV.readState("/yoxdur", NOW), fetch: f,
      cats: [{ slug: "gundem", label: "Gündəm" }], dir, log: s => logs.push(s), menbe: async () => mv,
      kadr: async (g, o) => { soruldu.push([g.title, g.qisa, typeof o.policy]); return { ok: true, basliq: YENI, qisa: "", sebeb: "dayanma görünmür" }; } });
    assert.equal(x?.id, a.id, logs.join(" | "));
    assert.equal(soruldu.length, 1);
    assert.deepEqual(soruldu[0], [a.title, "Metroda eskalator dayandı", "function"]);
    const j = JSON.parse(fs.readFileSync(path.join(dir, "xeber.json"), "utf8"));
    assert.equal(j.title, YENI);
    assert.equal(j.qisa, undefined, "köhnə qısa başlıq («Metroda eskalator dayandı») atılır");
    assert.ok(logs.some(s => /mənbə videosu: başlığın iddiası kadrda görünmür \(dayanma görünmür\) — başlıq kadra uyğunlaşdırıldı/.test(s)), logs.join(" | "));
  } finally { if (old === undefined) delete process.env.GITHUB_OUTPUT; else process.env.GITHUB_OUTPUT = old; }
});

test("dünya videosu: metro-type mismatch — the frame check sees title and policy; a frame-matched title replaces the written one; a mismatch stop skips it", async () => {
  const dir = tmp(), file = path.join(dir, "menbeler.json");
  fs.writeFileSync(file, JSON.stringify({ menbeler: [M1] }));
  const s = { c: null, title: "Osloda donmuş göldən it xilas edildi", text: "Mətn.", istiqamet: 15, qisa: "Göldən it xilas edildi" };
  const feeds = net({ "https://tv.example/rss": RSS });
  const run = async kadr => { const logs = [], soruldu = [], st = SV.readState("/yoxdur", NOW);
    const x = await VD.hazirla({ now: NOW, state: st, env: { GEMINI_API_KEY: "g", VIDEO_YAZI: "0" }, fetch: feeds, policy: () => false, dir: tmp(), log: l => logs.push(l), file,
      deps: { sec: async pool => ({ ...s, c: pool[0] }), indir: async (u, fl) => { fs.writeFileSync(fl, mp4()); return ""; }, erkenRedd: () => "", kadrYoxla: async (g, o) => { soruldu.push([g.title, g.qisa, typeof o.policy]); return kadr; } } });
    return { x, logs, soruldu }; };
  const r = await run({ ok: true, basliq: "Xilasedicilər buzlu göldə iti sahilə çıxarır", qisa: "Buzlu göldə xilas", sebeb: "" });
  assert.deepEqual(r.soruldu, [[s.title, s.qisa, "function"]]);
  assert.deepEqual([r.x.title, r.x.qisa], ["Xilasedicilər buzlu göldə iti sahilə çıxarır", "Buzlu göldə xilas"]);
  const r2 = await run({ dayan: "diktorun danışığı başlıqdan başqa mövzudadır", uygunsuz: true });
  assert.equal(r2.x, null);
  assert.ok(r2.logs.some(l => /dünya videosu: ötürülür \(diktorun danışığı başlıqdan başqa mövzudadır\)/.test(l)), r2.logs.join(" | "));
});
