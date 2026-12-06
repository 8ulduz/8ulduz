// Köhnə Azərbaycan kinosu (video-kino.cjs; sahib, 2026-12-06; koordinatorun şərtləri): bütöv səhnə, 14 gün qaydası, qan sözü və siyasi
// səhnənin rəddi, hüquq xəbərdarlığında dayanma, canlı paylaşımın bağlı qalması. Saat: hər yoxlama sabit NOW ilə (real saat oxunmur).
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs"), os = require("os"), path = require("path");
const K = require("../.github/scripts/video-kino.cjs");
const VS = require("../.github/scripts/video-ssenari.cjs");
const VB = require("../.github/scripts/video-blok.cjs");
const N = require("../.github/scripts/paylasim-nezaret.cjs");
const VX = require("../.github/scripts/video-xeber.cjs");
const SV = require("../.github/scripts/sosial-video.cjs");

const NOW = Date.parse("2026-12-06T12:00:00Z"), SEC = NOW / 1000;
const KAT = K.siyahi();
const ULDUZ = { ad: "Ulduz", il: 1964, rejissor: ["Ağarza Quliyev"], studiya: "Azərbaycanfilm" };
const policy = () => false;

test("kino: sources are film sites with open files only (Rutube, OK.ru, archive.org) — no Instagram, YouTube or other players", () => {
  assert.ok(KAT.menbeler.length >= 8, "siyahıda film mənbələri var (ölçü, iş 47641999418)");
  for (const m of KAT.menbeler) for (const z of m.fayllar) assert.ok(["rutube", "ok", "archive"].includes(z.sayt), JSON.stringify(z));
  assert.deepEqual(Object.keys(K.SAYT).sort(), ["archive", "ok", "rutube"]);
  const j = JSON.parse(fs.readFileSync(K.FAYL, "utf8"));
  assert.equal(j.hesablar, undefined, "Instagram kino üçün mənbə deyil (sahib, 2026-12-06)");
  assert.doesNotMatch(JSON.stringify(j.menbeler), /instagram|youtube|youtu\.be|vk\.com/i);
  // Səhv nömrə və tanınmayan sayt süzülür; faylı qalmayan film düşür.
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "kino-s-")), f = path.join(dir, "k.json");
  fs.writeFileSync(f, JSON.stringify({ menbeler: [{ ad: "A", il: 1960, fayllar: [{ sayt: "youtube", id: "abc" }, { sayt: "rutube", id: "x" }] },
    { ad: "B", il: 1961, fayllar: [{ sayt: "ok", id: "5810029988" }, { sayt: "instagram", id: "1" }] }] }));
  try { assert.deepEqual(K.siyahi(f).menbeler, [{ ad: "B", il: 1961, fayllar: [{ sayt: "ok", id: "5810029988" }] }]); }
  finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

// Saxta fetch: ünvan → mətn.
const fetchOf = map => async u => { const k = Object.keys(map).find(x => u.startsWith(x)); return k ? { ok: true, status: 200, text: async () => map[k] } : { ok: false, status: 404, text: async () => "" }; };
const MASTER = "#EXTM3U\n#EXT-X-STREAM-INF:BANDWIDTH=5000000,RESOLUTION=1920x1080\nhttps://river.rutube.ru/1080.m3u8\n#EXT-X-STREAM-INF:BANDWIDTH=2500000,RESOLUTION=1280x720\nhttps://river.rutube.ru/720.m3u8\n#EXT-X-STREAM-INF:BANDWIDTH=800000,RESOLUTION=640x360\nhttps://river.rutube.ru/360.m3u8\n";

test("kino: the site gives the file itself — Rutube API m3u8 (≤ 720p variant), OK.ru player data-options HLS, archive.org direct mp4", async () => {
  const f = fetchOf({
    "https://rutube.ru/api/play/options/653526bc17971d6d199770665ff45a73/": JSON.stringify({ video_balancer: { m3u8: "https://bl.rutube.ru/route/653526bc.m3u8?guids=1&sign=s&expire=9" } }),
    "https://bl.rutube.ru/route/653526bc.m3u8": MASTER,
    "https://ok.ru/videoembed/5810029988": `<div data-options="${JSON.stringify({ flashvars: { metadata: JSON.stringify({ hlsManifestUrl: "https://vd403.okcdn.ru/video.m3u8?cmd=videoPlayerCdn&expires=1&sig=a" }) } }).replace(/"/g, "&quot;").replace(/&(?!quot;)/g, "&amp;")}"></div>`,
  });
  assert.deepEqual(await K.SAYT.rutube.fayl("653526bc17971d6d199770665ff45a73", f), { url: "https://river.rutube.ru/720.m3u8", referer: "https://rutube.ru/" });
  assert.deepEqual(await K.SAYT.ok.fayl("5810029988", f), { url: "https://vd403.okcdn.ru/video.m3u8?cmd=videoPlayerCdn&expires=1&sig=a", referer: "https://ok.ru/" });
  assert.deepEqual(await K.SAYT.archive.fayl("arshin-takes-a-wife-1945-azerbaijani/Arshin Takes a Wife (1945) PAL DVD.mp4"),
    { url: "https://archive.org/download/arshin-takes-a-wife-1945-azerbaijani/Arshin%20Takes%20a%20Wife%20(1945)%20PAL%20DVD.mp4", referer: "https://archive.org/" });
  // Fayl verməyən (silinib, gizli, giriş istəyir) — xəta; heç nə sındırılmır.
  await assert.rejects(K.SAYT.rutube.fayl("00000000000000000000000000000000", fetchOf({ "https://rutube.ru/api/play/options/": JSON.stringify({ detail: "private" }) })), /Rutube faylı vermədi/);
  await assert.rejects(K.SAYT.ok.fayl("123456", fetchOf({ "https://ok.ru/videoembed/": "<html>Войти</html>" })), /OK.ru pleyeri faylı vermədi/);
  assert.equal(K.SAYT.rutube.sehife("653526bc17971d6d199770665ff45a73"), "https://rutube.ru/video/653526bc17971d6d199770665ff45a73/");
  assert.equal(await K.hlsSec("https://bl.rutube.ru/route/x.m3u8", fetchOf({ "https://bl.rutube.ru/route/x.m3u8": "#EXTM3U\n#EXTINF:10,\nseg1.ts\n" })), "https://bl.rutube.ru/route/x.m3u8", "variant yoxdur — ünvan özü");
});

test("kino: the scene window — credits skipped, each window once, order mixed by day; a film with all windows used drops out", () => {
  const p = K.pencereSec("ulduz|1964", 4500, [], NOW);
  assert.ok(p.bas >= K.BAS_ATLA && p.bas + K.PENCERE_S <= 4500 - K.SON_ATLA, JSON.stringify(p));
  assert.equal(p.n, Math.floor((4500 - K.BAS_ATLA - K.SON_ATLA) / K.PENCERE_S));
  assert.deepEqual(K.pencereSec("ulduz|1964", 4500, [], NOW), p, "eyni gün — eyni pəncərə (saat dondurulub)");
  assert.notEqual(K.pencereSec("ulduz|1964", 4500, [p.i], NOW).i, p.i, "yoxlanmış pəncərə bir də götürülmür");
  assert.equal(K.pencereSec("ulduz|1964", 4500, [...Array(p.n).keys()], NOW), null);
  assert.equal(K.pencereSec("ulduz|1964", 600, [], NOW), null, "qısa fayl (titrsiz pəncərə yoxdur)");
  // Önizləmə «Qaraca qız@31:35»: o an olan pəncərə (31:35 = 1895 s → 29:40-dan başlayan pəncərə).
  assert.deepEqual(K.pencereAt(4500, 1895, []), { i: 8, bas: 1780, n: p.n });
  assert.equal(K.pencereAt(4500, 1895, [8]), null, "işlənibsə — adi sıra");
  assert.equal(K.pencereAt(4500, 100, []), null, "titrdə");
  assert.equal(K.pencereAt(4500, null, []), null);
});

test("kino: the catalog (Wikidata) gives the credit — film, year, director; no studio name (red line 2)", () => {
  assert.ok(KAT.filmler.length >= 200);
  for (const m of KAT.menbeler.filter(m => ["Qayınana", "O olmasın, bu olsun", "Romeo mənim qonşumdur"].includes(m.ad))) assert.ok(K.kataloqdan(KAT, m), `${m.ad}: istinad kataloqdadır`);
  assert.equal(K.kredit(K.kataloqdan(KAT, { ad: "Arşın mal alan", il: 1945 })), "Film: \"Arşın mal alan\" (1945), rejissorlar Rza Təhmasib və Nikolay Leşşenko");
  for (const f of KAT.filmler) assert.ok(f.ad && f.il > 1900 && f.rejissor.length, JSON.stringify(f));
  assert.equal(K.kredit(K.kataloqdan(KAT, { ad: "Ulduz", il: 1964 })), "Film: \"Ulduz\" (1964), rejissor Ağarza Quliyev");
  assert.equal(K.kredit({ ad: "Bəxt üzüyü", il: 1991, rejissor: ["Ramiz Əzizbəyli"] }), "Film: \"Bəxt üzüyü\" (1991), rejissor Ramiz Əzizbəyli");
  assert.equal(K.kredit({ ad: "A", il: 1985, rejissor: ["X Y", "Z W"], studiya: "Azərbaycanfilm" }), "Film: \"A\" (1985), rejissorlar X Y və Z W", "studiya bilinsə də yazılmır");
});

test("kino: banned films (war, politics, blood) and war/propaganda genres never go", () => {
  for (const ad of ["Yeddi oğul istərəm", "Babək", "Dədə Qorqud", "Qatır Məmməd", "Axırıncı aşırım", "Yenilməz batalyon", "Qanlı zəmi"])
    assert.match(K.qadaganmi(KAT, { ad }), /qadağandır/, ad);
  assert.match(K.qadaganmi(KAT, { ad: "Dolu", janr: ["müharibə filmi"] }), /müharibə/);
  assert.match(K.qadaganmi(KAT, { ad: "X", janr: ["propaganda film"] }), /təbliğat/);
  assert.equal(K.qadaganmi(KAT, ULDUZ), "");
  assert.ok(KAT.yumor.has(K.normal("Bizim Cəbiş müəllim")), "«Bizim Cəbiş müəllim» — yalnız yumor");
});

test("kino: the same film at most once in 14 days; a banned film or one with every window used is not a candidate", () => {
  const kat = { ...KAT, menbeler: [{ ad: "Ulduz", il: 1964, fayllar: [{ sayt: "ok", id: "123456" }] }, { ad: "Yeddi oğul istərəm", il: 1970, fayllar: [{ sayt: "ok", id: "654321" }] }] };
  const o = K.options({ KINO_VIDEO: "1" }), ad = st => K.namizedler({ kat, state: st, now: NOW, o }).map(c => c.film.ad);
  assert.deepEqual(ad({}), ["Ulduz"], "siyasi film siyahıda olsa da namizəd deyil");
  assert.deepEqual(ad({ kf: { "ulduz|1964": SEC - 13 * 86400 } }), [], "13 gün əvvəl gedib (14 gündə bir)");
  assert.deepEqual(ad({ kf: { "ulduz|1964": SEC - 15 * 86400 } }), ["Ulduz"]);
  assert.deepEqual(ad({ kp: { "ulduz|1964": { p: [1, 2], bitdi: SEC } } }), [], "bütün pəncərələr işlənib");
  // Sıra: ən çoxdan getməyən öndədir.
  const iki = { ...KAT, menbeler: [{ ad: "Ulduz", il: 1964, fayllar: [{ sayt: "ok", id: "123456" }] }, { ad: "Sehrli xalat", il: 1964, fayllar: [{ sayt: "ok", id: "223456" }] }] };
  assert.deepEqual(K.namizedler({ kat: iki, state: { kf: { "ulduz|1964": SEC - 20 * 86400 } }, now: NOW, o }).map(c => c.film.ad), ["Sehrli xalat", "Ulduz"]);
  // Gedən klip: kv və filmin vaxtı (kf) yazılır.
  const st = {};
  K.yazGeden(st, { id: "k1", film: { ad: "Ulduz", il: 1964 } }, SEC);
  assert.deepEqual(st, { kv: { k1: SEC }, kf: { "ulduz|1964": SEC } });
});

test("kino: live posting is closed until the owner approves (KINO_VIDEO=1); 1–2 a day, 6 hours apart", () => {
  assert.match(K.due({}, NOW, K.options({})), /söndürülüb/);
  const o = K.options({ KINO_VIDEO: "1" });
  assert.equal(o.perDay, 2);
  assert.equal(K.due({}, NOW, o), "");
  assert.match(K.due({ kv: { a: SEC - 3600 } }, NOW, o), /ara 360 dəq/);
  assert.match(K.due({ kv: { a: SEC - 7 * 3600, b: SEC - 20 * 3600 } }, NOW, o), /24 saatda 2 kino videosu/);
});

test("kino: paylas does not post a kino video while live posting is closed — even if the job asks for it", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "kino-"));
  try {
    fs.writeFileSync(path.join(dir, "xeber.json"), JSON.stringify({ id: "k1", tur: "kino", kind: "kino", title: "T" }));
    const log = [];
    const r = await SV.paylas({ dir, env: {}, now: NOW, state: { v: {} }, log: x => log.push(x), blokOxu: async () => { throw new Error("oxunmamalı"); } });
    assert.deepEqual(r, { posted: [], failed: [] });
    assert.match(log.join("\n"), /kino videosunun canlı paylaşımı bağlıdır/);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test("kino: Gemini picks one whole scene from the window; bounds sit on speech edges; war, politics or no scene — rejected", async () => {
  const W = [{ b: 2, s: 6, m: "Ay Məşədi, haradasan?" }, { b: 8, s: 20, m: "Burdayam, gəlirəm." }, { b: 22, s: 50, m: "Bu gün bazara gedəcəyik." },
    { b: 55, s: 70, m: "Yaxşı, gedək." }, { b: 75, s: 190, m: "Sonra görüşərik" }];
  // Sərhəd: başdan 0,5 s əvvəl (əvvəlki hissəyə girmir), sondan 1 s sonra (sonrakına girmir).
  assert.deepEqual(K.sahneSerhed(W, 2, 4, 200), { b: 7.5, s: 71 });
  assert.deepEqual(K.sahneSerhed(W, 1, 2, 200), { yox: "səhnə 19.5 s (20–176 s olmalıdır)" });
  assert.deepEqual(K.sahneSerhed(W, 4, 5, 200), { b: 54.5, s: 191 });
  assert.deepEqual(K.sahneSerhed([{ b: 0, s: 5, m: "a." }, { b: 6, s: 190, m: "b." }], 1, 2, 200), { yox: "səhnə 191 s (20–176 s olmalıdır)" }, "3 dəqiqədən uzun — getmir");
  assert.match(K.sahneSerhed(W, 3, 9, 200).yox, /hissə nömrəsi səhvdir/);
  assert.match(K.sahneSerhed([{ b: 10, s: 45, m: "a" }, { b: 50, s: 199.9, m: "Mən deyirəm ki" }], 2, 2, 200).yox, /cümlənin ortasında/);
  const g = j => async () => JSON.stringify(j), o = j => ({ env: { GEMINI_API_KEY: "x" }, log: () => {}, gemini: g(j) });
  const s = await K.sahneSec(ULDUZ, W, 1380, 200, o({ var: true, bas: 2, son: 4, sebeb: "bazar söhbəti, yumor" }));
  assert.deepEqual([s.b, s.s, s.bas, s.son], [7.5, 71, 2, 4]);
  // Bir sorğuda bir neçə namizəd: qısa (19,5 s) və səhv nömrəli atılır, sərhədi keçən ilk namizəd götürülür.
  const s2 = await K.sahneSec(ULDUZ, W, 1380, 200, o({ sahneler: [{ bas: 1, son: 2, sebeb: "qısa salam" }, { bas: 3, son: 9 }, { bas: 2, son: 4, sebeb: "bazar söhbəti" }] }));
  assert.deepEqual([s2.b, s2.s, s2.bas, s2.son, s2.sebeb], [7.5, 71, 2, 4, "bazar söhbəti"]);
  assert.match((await K.sahneSec(ULDUZ, W, 1380, 200, o({ sahneler: [], sebeb: "yalnız titr" }))).yox, /uyğun səhnə yoxdur \(yalnız titr\)/);
  // Qısa namizəd fasiləsiz dialoqun içindədir: qonşu sətirlərlə böyüyür (fasilə ≤ 3 s); uzun fasilədən o yana keçmir.
  const D = [{ b: 0, s: 4, m: "a." }, { b: 10, s: 14, m: "b." }, { b: 15, s: 20, m: "c." }, { b: 21.5, s: 27, m: "d." }, { b: 28, s: 33, m: "e." },
    { b: 35, s: 46, m: "f." }, { b: 60, s: 70, m: "g." }];
  assert.deepEqual(K.sahneGenislet(D, 3, 4, 100), { bas: 2, son: 6 }, "30 s-ə qədər, yaxın tərəf öndə");
  assert.equal(K.sahneGenislet(D, 2, 6, 100), null, "artıq ≥ 20 s");
  assert.equal(K.sahneGenislet(D, 7, 7, 100), null, "qonşular uzaqdadır");
  const s3 = await K.sahneSec(ULDUZ, D, 600, 100, o({ sahneler: [{ bas: 3, son: 4, sebeb: "zarafat" }] }));
  assert.deepEqual([s3.bas, s3.son, s3.b, s3.s], [2, 6, 9.5, 47]);
  assert.match(s3.sebeb, /qonşu sətirlərlə 3–4 → 2–6/);
  assert.match((await K.sahneSec(ULDUZ, D, 600, 100, o({ sahneler: [{ bas: 7, son: 7 }] }))).yox, /1 namizədin heç biri keçmədi \(7–7: səhnə 11\.5 s/);
  let pr = "";
  await K.sahneSec(ULDUZ, W, 1380, 200, { env: { GEMINI_API_KEY: "x" }, log: () => {}, gemini: async p => { pr = p; return "{}"; } });
  assert.match(pr, /ən az 20 saniyə/, "ən qısa hədd sorğuda açıq yazılıb");
  assert.match(pr, /Ən çox 3 səhnə/);
  assert.match((await K.sahneSec(ULDUZ, W, 1380, 200, o({ var: false, sebeb: "döyüş səhnəsi" }))).yox, /uyğun səhnə yoxdur \(döyüş səhnəsi\)/);
  assert.match((await K.sahneSec(ULDUZ, W.slice(0, 1), 1380, 200, o({ var: true }))).yox, /danışıq və ya mahnı azdır/);
  assert.match((await K.sahneSec(ULDUZ, W, 1380, 200, { env: {}, log: () => {} })).gec, /GEMINI_API_KEY/);
});

test("kino: the scene is whole — speech cut mid-sentence at the file's end is rejected; ≤ 3 minutes", () => {
  const seg = [{ b: 0.5, s: 4, m: "Salam, Məşədi." }, { b: 5, s: 41.9, m: "Mən sənə deyirəm ki" }];
  assert.match(K.sonKesik(seg, 42), /cümlənin ortasında kəsilir/);
  assert.equal(K.sonKesik([...seg.slice(0, 1), { b: 5, s: 41.9, m: "Mən sənə deyirəm." }], 42), "");
  assert.equal(K.sonKesik(seg.slice(0, 1), 42), "", "danışıq sonda deyil — səhnə öz sonu ilə bitir");
  assert.ok(K.MAX_S <= 176 && K.MIN_S >= 20, "sonluqla 3 dəqiqəyə bütöv sığır");
  assert.equal(K.USTUN_MIN, 30);
  assert.equal(K.USTUN_MAX, 90);
});

// Gemini-nin cavabı (saxta) → metnYaz.
// Altyazının məna redaktoru (VY.tercumeMena) da eyni saxta Gemini-dən soruşur: mena(prompt, n) → cavab; yoxdursa hər sətir düzgündür.
const menaOk = n => ({ basliq: { ok: true, sebeb: "" }, setirler: Array.from({ length: n }, (_, i) => ({ n: i + 1, ok: true, sebeb: "" })) });
// Mətn kadr cümlələrindən qurulur: j.text verilibsə hər cümləsi 1-ci kadrda görünən cümlə kimi gəlir (j.kadr_cumleleri onu əvəz edir).
const kadrCumle = t => String(t).split(/(?<=[.!?…])\s+/u).filter(Boolean).map(c => ({ c, kadr: [1] }));
// Kadr yoxlayıcısı (kadrYoxla) da buradan cavab alır: kadr(iddia, n) → ok (true/false) və ya null (cavab yoxdur); yoxdursa hər iddia ok.
const iddialar = s => [...s.matchAll(/^\[(\d+)\] [^«\n]*«(.*)»$/gm)].map(m => ({ n: Number(m[1]), c: m[2] }));
const cavab = (j = {}, mena = null, kadr = null) => async p => {
  const s = typeof p === "string" ? p : Array.isArray(p) ? String(p[0]?.text || "") : "";
  if (s.includes("kadr yoxlayıcısısan")) {
    const idd = iddialar(s);
    if (kadr && idd.some(x => kadr(x.c, x.n) === null)) return null;
    return JSON.stringify({ iddialar: idd.map(x => ({ n: x.n, ok: kadr ? kadr(x.c, x.n) === true : true, sebeb: "kadrda dayanırlar" })) });
  }
  if (s.includes("tərcümə redaktorusan") || s.includes("tərcüməçisisən")) { const n = (s.match(/^\[\d+\] orijinal:/gm) || []).length; return JSON.stringify(mena ? mena(s, n) : menaOk(n)); }
  const { text = "Kolxoz sədri qonaqlarla zarafatlaşır və onları çaya dəvət edir.", ...q } = j;
  return JSON.stringify({ uygun: true, siyasi: false, muharibe: false, yumor: true, butov: true, sebeb: "",
  basliq: "«Ulduz» filmində kolxoz sədri qonaqlarla zarafatlaşır", kadr_cumleleri: kadrCumle(text),
  altyazi: [{ n: 1, az: "Salam, ay qonaqlar!" }, { n: 2, az: "Buyurun, çaya buyurun." }], etiket: ["kino"], qan: false, cilpaq: false, usaq: false, usaq_zorakiliq: false, yayim: true, ...q });
};
const SEG = [{ b: 0.5, s: 3, m: "salam ay qonaqlar" }, { b: 4, s: 8, m: "buyurun çay için" }];
const C = { metn: "filmin 24-cü dəqiqəsi; seçimin səbəbi: qonaq söhbəti" };
const yaz = (j, o = {}) => K.metnYaz(C, ULDUZ, o.seg || SEG, [Buffer.from("jpg")], { env: { GEMINI_API_KEY: "x" }, policy, log: () => {}, kat: KAT, gemini: cavab(j) });

test("kino: a clean scene → title, text, Azerbaijani subtitles timed to the speech; the film-frame rule (yayim) does not apply", async () => {
  const s = await yaz({});
  assert.equal(s.yox, undefined, s.yox);
  assert.equal(s.tercume.dil, "az");
  assert.deepEqual(s.tercume.seqmentler, [{ b: 0.5, s: 3, az: "Salam, ay qonaqlar!" }, { b: 4, s: 8, az: "Buyurun, çaya buyurun." }]);
  assert.equal(s.tercume.ehate, 1);
  assert.equal(s.yumor, true);
});

test("kino: blood word, political or war scene, blood frame, half scene, missing subtitles — rejected", async () => {
  assert.match((await yaz({ text: "Səhnədə qanlı döyüş var. Film 1964-cü ildəndir." })).yox, /qan və ya meyit sözü/);
  assert.match((await yaz({ altyazi: [{ n: 1, az: "Meyit burada idi." }, { n: 2, az: "Buyurun." }] })).yox, /altyazı 1: qan və ya meyit sözü/);
  assert.match((await yaz({ siyasi: true, sebeb: "partiya iclası" })).yox, /siyasi səhnə/);
  assert.match((await yaz({ muharibe: true })).yox, /müharibə və ya döyüş/);
  assert.match((await yaz({ qan: true })).yox, /kadr: kadrda ölüm anı, qan/);
  assert.match((await yaz({ butov: false })).yox, /yarımçıqdır/);
  { const az = await yaz({ altyazi: [{ n: 1, az: "Salam." }] });   // əhatə azdır — səhnə atılmır, altyazısız gedir (sahib, 2026-12-06)
    assert.equal(az.yox, undefined); assert.equal(az.tercume, null); assert.match(az.altyazisiz, /altyazı danışığın 38%-ni əhatə edir/); }
  const kadrsiz = await yaz({ qan: undefined, cilpaq: undefined, usaq: undefined });
  assert.match(kadrsiz.gec, /kadr sahələri yoxdur/, "kadr yoxlanmayıbsa klip getmir (bağlı qapı)");
  const cebis = await K.metnYaz(C, { ad: "Bizim Cəbiş müəllim", il: 1969, rejissor: ["R"] }, SEG, [Buffer.from("j")], { env: { GEMINI_API_KEY: "x" }, policy, log: () => {}, kat: KAT, gemini: cavab({ yumor: false }) });
  assert.match(cebis.yox, /yalnız yumorlu səhnə/);
  assert.match((await K.metnYaz(C, ULDUZ, SEG, [Buffer.from("j")], { env: { GEMINI_API_KEY: "x" }, policy: () => true, log: () => {}, kat: KAT, gemini: cavab() })).yox, /xarici mənbə qaydasından keçmir/,
    "qırmızı xətt 2: xarici mənbə qaydası");
});

test("kino: copies — Azerbaijani sound first (a Russian dub is remembered and goes last), ≥ 480p, clean high-quality copy first", () => {
  assert.deepEqual(K.dilHokmu({ audio: true, dil: "az", dil_p: 0.93, soz: 40 }), { dil: "az", p: 0.93 });
  assert.deepEqual(K.dilHokmu({ audio: true, dil: "tr", dil_p: 0.6, soz: 40 }), { dil: "az", p: 0.6 }, "Whisper az ilə tr-ni qarışdırır");
  assert.match(K.dilHokmu({ audio: true, dil: "ru", dil_p: 0.97, soz: 40 }).yad, /rusca/);
  assert.match(K.dilHokmu({ audio: true, dil: "tr", dil_p: 0.95, soz: 40 }).yad, /tr/, "əminliklə türkcə — dublyaj");
  assert.deepEqual(K.dilHokmu({ audio: true, dil: "ru", dil_p: 0.4, soz: 0, hisseler: [] }), {}, "danışıq yoxdur — hökm yoxdur");
  const F = [{ sayt: "ok", id: "111111", h: 360 }, { sayt: "rutube", id: "a".repeat(32), loqo: true, h: 1080 }, { sayt: "rutube", id: "b".repeat(32), loqo: false, h: 720 },
    { sayt: "ok", id: "222222", dil: "ru" }, { sayt: "ok", id: "333333" }];
  assert.deepEqual(K.nusxeler(F, {}).map(z => z.id), ["b".repeat(32), "333333", "a".repeat(32), "222222"], "loqosuz öndə, < 480p atılır, rusca sonda");
  assert.deepEqual(K.nusxeler(F, { "ok:333333": { dil: "ru", t: SEC } }).map(z => z.id), ["b".repeat(32), "a".repeat(32), "222222", "333333"], "işləmədə rusca tapılan nüsxə yadda qalır və sona düşür");
  assert.deepEqual(K.nusxeler(F, {}, K.options({ KINO_MIN_H: "300" })).map(z => z.id), ["b".repeat(32), "111111", "333333", "a".repeat(32), "222222"], "hədd dəyişəndə 360p qayıdır, keyfiyyəti bilinəndən sonra bilinməyən, rusca sonda");
});

test("kino: hazirla — film site file (next copy when one fails or is dubbed in Russian), window, Gemini scene, exact cut, original sound with subtitles, credit", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "kino-"));
  try {
    const kat = { ...KAT, menbeler: [{ ad: "Yeddi oğul istərəm", il: 1970, fayllar: [{ sayt: "ok", id: "999999" }] },
      { ad: "Ulduz", il: 1964, fayllar: [{ sayt: "rutube", id: "0".repeat(32) }, { sayt: "ok", id: "444444" }, { sayt: "ok", id: "555555" }, { sayt: "ok", id: "5810029988" }] }] };
    // Pəncərənin danışığı (vaxt pəncərənin başından); Gemini 2–3-cü hissəni seçir: 7,5–41 s.
    const W = [{ b: 1, s: 6, m: "salam ay qonaqlar." }, { b: 8, s: 20, m: "buyurun çay için." }, { b: 22, s: 40, m: "sağ olun." }, { b: 45, s: 60, m: "gedək." }];
    const state = {}, log = [], kes = [], yuk = [];
    let son = "";
    const x = await K.hazirla({ now: NOW, state, env: { GEMINI_API_KEY: "g" }, policy, dir, log: s => log.push(s), zorla: true, deps: {
      siyahi: () => kat,
      fayl: async z => { if (z.sayt === "rutube") throw new Error("Rutube faylı vermədi"); son = z.id; return { url: `https://vd403.okcdn.ru/${z.id}.m3u8?sig=a`, referer: "https://ok.ru/" }; },
      // 444444 — 360p; 555555 — rusca dublyaj; 5810029988 — azərbaycanca, 480p.
      uzunluq: u => ({ dur: 4500, h: u.includes("444444") ? 360 : 480 }), parcaYukle: (u, r, bas, s, f) => { yuk.push([u, bas, s]); fs.writeFileSync(f, "mkv"); return ""; },
      olc: f => ({ dur: f.endsWith(".mkv") ? 200 : 33.5 }), yaz: () => ({ audio: true, dil: son === "555555" ? "ru" : "az", dil_p: 0.95, soz: 30, hisseler: W }),
      sahneSec: (film, seg, bas, dur, o) => K.sahneSec(film, seg, bas, dur, { ...o, gemini: async () => JSON.stringify({ var: true, bas: 2, son: 3, sebeb: "çay süfrəsi" }) }),
      sahneKes: (p, b, s, f) => { kes.push([b, s]); fs.writeFileSync(f, "mp4"); return ""; },
      kadrlar: () => [Buffer.from("j")],
      metnYaz: (c, film, seg, jpg, o) => { assert.deepEqual(seg.map(h => [h.b, h.s]), [[0.5, 12.5], [14.5, 32.5]], "səhnənin hissələri səhnənin başından"); return K.metnYaz(c, film, seg, jpg, { ...o, gemini: cavab() }); } } });
    assert.ok(x, log.join("\n"));
    assert.match(log.join("\n"), /rutube\/0{32} — fayl ünvanı alınmadı/);
    assert.match(log.join("\n"), /ok\/444444 — keyfiyyət 360p \(ən az 480p\), nüsxə atılır/);
    assert.match(log.join("\n"), /ok\/555555 — səs rusca \(0\.95\); başqa nüsxə axtarılır/);
    assert.deepEqual(state.kd["ok:555555"], { h: 480, dil: "ru", p: 0.95, t: SEC }, "nüsxənin dil yoxlaması yadda qalır");
    assert.equal(state.kd["ok:444444"].h, 360);
    assert.equal(yuk.length, 2, "rusca nüsxənin pəncərəsi yükləndi, dil yoxlandı, sonra azərbaycanca nüsxə");
    assert.match(yuk[1][0], /5810029988/);
    assert.equal(yuk[0][2], K.PENCERE_S);
    assert.ok(yuk[0][1] >= K.BAS_ATLA, "titr atlanır");
    assert.deepEqual(kes, [[7.5, 41]], "səhnə danışığın kənarında, dəqiq kəsilir");
    assert.equal(x.tur, "kino");
    assert.equal(x.kind, "kino");
    assert.equal(x.sourceUrl, "https://ok.ru/video/5810029988");
    assert.equal(x.esli.sayt, "ok");
    assert.equal(x.klip_boyu, 33.5);
    assert.ok(state.kp["ulduz|1964"].p.length === 1, "pəncərə yadda qalır — təkrar gəlmir");
    assert.equal(x.film_kredit, "Film: \"Ulduz\" (1964), rejissor Ağarza Quliyev");
    assert.ok(x.text.endsWith(`\n\n${x.film_kredit}`), "istinad paylaşım mətnindədir (FB, IG, YouTube, TikTok)");
    assert.equal(x.ses, false, "Babək oxumur");
    assert.equal(x.orijinal_ses, true, "filmin öz səsi");
    assert.equal(x.tam, undefined, "sahibin seçimi deyil: YouTube-a yalnız ≤ 60 s");
    assert.equal(x.sahib, undefined);
    assert.equal(x.tercume.seqmentler.length, 2);
    assert.equal(x.menbeVideo.url, "https://ok.ru/video/5810029988", "mənbə — saytın səhifəsi (imzalı fayl ünvanı yox)");
    // Montaj: istinad videoda iki sətir (film; rejissor və studiya), VIDEO_MENBE-dən asılı deyil; video.json-da növ.
    const p = VX.prepare(x, { footage: true, menbe: false });
    assert.equal(p.menbe, true);
    assert.deepEqual(p.film.lines, ["Film: \"Ulduz\" (1964)", "rejissor Ağarza Quliyev"]);
    assert.deepEqual(VX.storyFields(x).kind, "kino");
    assert.equal(VX.storyFields(x).sahib, undefined);
    // Siyasi film namizəd deyil — onun faylı heç soruşulmur.
    assert.doesNotMatch(log.join("\n"), /999999|Yeddi oğul/);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test("kino: preview of one film (VIDEO_XEBER) — copy forced by sayt:id; no scene in a window → the next window of the same film", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "kino-"));
  try {
    const kat = { ...KAT, menbeler: [{ ad: "Ulduz", il: 1964, fayllar: [{ sayt: "ok", id: "444444" }, { sayt: "ok", id: "5810029988" }] }] };
    const W = [{ b: 1, s: 6, m: "salam ay qonaqlar." }, { b: 8, s: 20, m: "buyurun çay için." }, { b: 22, s: 40, m: "sağ olun." }];
    const state = {}, log = [], yuk = [], fay = [];
    let n = 0;
    const x = await K.hazirla({ now: NOW, state, env: { GEMINI_API_KEY: "g", VIDEO_XEBER: "ok:5810029988" }, policy, dir, log: s => log.push(s), zorla: true, deps: {
      siyahi: () => kat,
      fayl: async z => { fay.push(z.id); return { url: `https://vd403.okcdn.ru/${z.id}.m3u8`, referer: "https://ok.ru/" }; },
      uzunluq: () => ({ dur: 4500, h: 480 }), parcaYukle: (u, r, bas, s, f) => { yuk.push(bas); fs.writeFileSync(f, "mkv"); return ""; },
      olc: f => ({ dur: f.endsWith(".mkv") ? 200 : 33.5 }), yaz: () => ({ audio: true, dil: "az", dil_p: 0.95, soz: 30, hisseler: W }),
      // Birinci pəncərədə namizəd səhvdir; ikincidə uyğun səhnə.
      sahneSec: (film, seg, bas, dur, o) => K.sahneSec(film, seg, bas, dur, { ...o, gemini: async () => JSON.stringify(n++ ? { sahneler: [{ bas: 2, son: 3 }] } : { sahneler: [{ bas: 5, son: 9 }] }) }),
      sahneKes: (p, b, s, f) => { fs.writeFileSync(f, "mp4"); return ""; },
      kadrlar: () => [Buffer.from("j")],
      metnYaz: (c, film, seg, jpg, o) => K.metnYaz(c, film, seg, jpg, { ...o, gemini: cavab() }) } });
    assert.ok(x, log.join("\n"));
    assert.deepEqual([...new Set(fay)], ["5810029988"], "yalnız seçilən nüsxə");
    assert.equal(yuk.length, 2);
    assert.notEqual(yuk[0], yuk[1], "ikinci dəfə başqa pəncərə");
    assert.match(log.join("\n"), /1 namizədin heç biri keçmədi/);
    assert.equal(state.kp["ulduz|1964"].p.length, 2);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test("kino: a corner logo whose place is in the list goes to the cover step (same decision and checks); only a small box in a corner is accepted", async () => {
  assert.deepEqual(K.qutuOf([0.125, 0.025, 0.25, 0.16]), { x0: 0.125, y0: 0.025, x1: 0.25, y1: 0.16 });
  assert.equal(K.qutuOf([0.4, 0.4, 0.6, 0.6]), null, "mərkəz — loqo deyil");
  assert.equal(K.qutuOf([0, 0, 0.5, 0.5]), null, "çox böyük");
  assert.equal(K.qutuOf([0.3, 0.1, 0.2, 0.2]), null);
  const kat = (() => { const f = path.join(os.tmpdir(), `kino-q-${process.pid}.json`); fs.writeFileSync(f, JSON.stringify({ menbeler: [{ ad: "Qaraca qız", il: 1966,
    fayllar: [{ sayt: "rutube", id: "6".repeat(32), loqo: true, qutu: [0.125, 0.025, 0.25, 0.16] }, { sayt: "rutube", id: "7".repeat(32), qutu: [0.4, 0.4, 0.6, 0.6] }] }] }));
    try { return K.siyahi(f); } finally { fs.rmSync(f, { force: true }); } })();
  assert.deepEqual(kat.menbeler[0].fayllar[0].qutu, { x0: 0.125, y0: 0.025, x1: 0.25, y1: 0.16 });
  assert.equal(kat.menbeler[0].fayllar[1].qutu, undefined);
  // Seçimdə: tapma loqonu görməsə də siyahının qutusu təmizlənəcəklərə (sil) düşür.
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "kino-lq-")), old = process.env.GITHUB_OUTPUT;
  process.env.GITHUB_OUTPUT = path.join(dir, "out.txt");
  try {
    const kino = async ({ dir: d }) => { fs.writeFileSync(path.join(d, "klip-menbe.mp4"), "mp4");
      return { id: "kino00000000000a", tur: "kino", kind: "kino", title: "Səhnə", text: "Mətn.", menbeVideo: { file: "klip-menbe.mp4" }, loqo_ortuk: { x0: 0.125, y0: 0.025, x1: 0.25, y1: 0.16 } }; };
    const logs = [];
    const args = { articles: [], env: { VIDEO_ACAR: "1", VIDEO_TUR: "kino", VIDEO_ON_YOXLA: "0" }, now: NOW, state: SV.readState("/yoxdur", NOW), dir, log: s => logs.push(s), kino };
    const got = await SV.ortukluSec(args, { log: s => logs.push(s), tapFn: async () => ({ sil: [], qutular: [], yol: "gemini+statik", ms: 900, uzler: [] }), izTap: () => null, olcuFn: () => ({ w: 1920, h: 1080, dur: 35 }) });
    assert.ok(got, logs.join("\n"));
    const j = JSON.parse(fs.readFileSync(path.join(dir, "xeber.json"), "utf8"));
    assert.deepEqual(j.ortuk.sil.map(b => [b.x0, b.y0, b.x1, b.y1, b.tip]), [[0.125, 0.025, 0.25, 0.16, "loqo"]]);
    assert.match(logs.join("\n"), /yad örtük — 1 örtük \(loqo\), montajda təmizlənir/);
  } finally { if (old === undefined) delete process.env.GITHUB_OUTPUT; else process.env.GITHUB_OUTPUT = old; fs.rmSync(dir, { recursive: true, force: true }); }
  // Az danışıq: dil bilinmir, nüsxə atılmır.
  assert.deepEqual(K.dilHokmu({ audio: true, dil: "hu", dil_p: 0.7, soz: 3 }), {});
  assert.match(K.dilHokmu({ audio: true, dil: "ru", dil_p: 0.9, soz: K.DIL_MIN_SOZ }).yad, /rusca/);
});

// Qırmızı xətt 2 (koordinator, 2026-12-06): istinadda studiya adı yoxdur; adi kino mətni xarici mənbə qaydasından keçir; «Azərbaycan»
// sözü olan izah yenə dayanır — qayda yumşalmayıb. Qayda burada həqiqidir (topics.cjs xariciPozur, assets/content-policy.js).
const APP = require("../.github/scripts/topics.cjs").loadApp(path.join(__dirname, ".."));
const xarici = a => APP.xariciPozur(a);
test("kino: red line 2 — no studio name in the credit; an ordinary kino post passes the foreign-source rule; a text with «Azərbaycan» still stops", async () => {
  for (const m of KAT.menbeler) {
    const f = K.kataloqdan(KAT, m);
    if (!f) continue;
    const k = K.kredit(f);
    assert.doesNotMatch(k, /azərbaycan|azerbaijan|azerbaycan/iu, `${m.ad}: istinadda studiya adı yoxdur`);
    // Adi paylaşım mətni (izah + istinad) — montajın qapısı kimi (video-xeber.cjs render: policy({ ...a, summary: a.text })).
    const a = { id: "k", kind: "kino", title: `"${f.ad}" filmindən gülməli səhnə`, summary: "", text: `Qonaqlar çay süfrəsində zarafatlaşır. Film ${f.il}-ci ildəndir.\n\n${k}`, sourceUrl: "https://rutube.ru/video/x/" };
    assert.equal(xarici(a), false, `${m.ad}: başlıq keçir`);
    assert.equal(xarici({ ...a, summary: a.text }), false, `${m.ad}: paylaşım mətni keçir — «${a.text}»`);
  }
  // «Azərbaycan» sözü: qapı dayanır (mətn yazılarkən də, montajda da).
  const pis = "Klassik Azərbaycan kinosunun incisi. Qonaqlar zarafatlaşır.";
  assert.equal(xarici({ kind: "kino", title: "Səhnə", summary: pis, sourceUrl: "https://rutube.ru/video/x/" }), true, "qapı yumşalmayıb");
  assert.equal(xarici({ kind: "kino", title: "Səhnə", summary: "Film: \"Ulduz\" (1964), rejissor Ağarza Quliyev, Azərbaycanfilm" }), true, "studiya adı qaydaya düşür — ona görə yazılmır");
  const s = await K.metnYaz(C, ULDUZ, SEG, [Buffer.from("j")], { env: { GEMINI_API_KEY: "x" }, policy: xarici, log: () => {}, kat: KAT, gemini: cavab({ text: pis }) });
  assert.match(s.yox, /mətn: xarici mənbə qaydasından keçmir \(«Klassik Azərbaycan kinosunun incisi\.»\)/);
  const alt = await K.metnYaz(C, ULDUZ, SEG, [Buffer.from("j")], { env: { GEMINI_API_KEY: "x" }, policy: xarici, log: () => {}, kat: KAT, gemini: cavab({ altyazi: [{ n: 1, az: "Bakıya gedirəm." }, { n: 2, az: "Buyurun." }] }) });
  assert.match(alt.yox, /altyazı 1: xarici mənbə qaydasından keçmir/);
  assert.equal((await K.metnYaz(C, ULDUZ, SEG, [Buffer.from("j")], { env: { GEMINI_API_KEY: "x" }, policy: xarici, log: () => {}, kat: KAT, gemini: cavab() })).yox, undefined, "adi səhnə keçir");
});

test("kino: a text that stops at the rule drops that scene and the next window is taken — the video does not stop", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "kino-"));
  try {
    const kat = { ...KAT, menbeler: [{ ad: "Ulduz", il: 1964, fayllar: [{ sayt: "ok", id: "5810029988" }] }] };
    const W = [{ b: 1, s: 6, m: "salam ay qonaqlar." }, { b: 8, s: 20, m: "buyurun çay için." }, { b: 22, s: 40, m: "sağ olun." }];
    const log = [];
    let n = 0;
    const x = await K.hazirla({ now: NOW, state: {}, env: { GEMINI_API_KEY: "g", VIDEO_XEBER: "Ulduz" }, policy: xarici, dir, log: s => log.push(s), zorla: true, deps: {
      siyahi: () => kat, fayl: async z => ({ url: `https://vd403.okcdn.ru/${z.id}.m3u8`, referer: "https://ok.ru/" }),
      uzunluq: () => ({ dur: 4500, h: 480 }), parcaYukle: (u, r, bas, s, f) => { fs.writeFileSync(f, "mkv"); return ""; },
      olc: f => ({ dur: f.endsWith(".mkv") ? 200 : 33.5 }), yaz: () => ({ audio: true, dil: "az", dil_p: 0.95, soz: 30, hisseler: W }),
      sahneSec: (film, seg, bas, dur, o) => K.sahneSec(film, seg, bas, dur, { ...o, gemini: async () => JSON.stringify({ sahneler: [{ bas: 1, son: 3 }] }) }),
      sahneKes: (p, b, s, f) => { fs.writeFileSync(f, "mp4"); return ""; }, kadrlar: () => [Buffer.from("j")],
      metnYaz: (c, film, seg, jpg, o) => K.metnYaz(c, film, seg, jpg, { ...o, gemini: cavab(n++ ? { altyazi: [{ n: 1, az: "Salam." }, { n: 2, az: "Buyurun." }, { n: 3, az: "Sağ olun." }] }
        : { text: "Azərbaycan kinosunun incisi. Qonaqlar zarafatlaşır.", altyazi: [{ n: 1, az: "Salam." }, { n: 2, az: "Buyurun." }, { n: 3, az: "Sağ olun." }] }) }) } });
    assert.ok(x, log.join("\n"));
    assert.match(log.join("\n"), /xarici mənbə qaydasından keçmir \(«Azərbaycan kinosunun incisi\.»\)/);
    assert.doesNotMatch(`${x.title} ${x.text}`, /azərbaycan/iu);
    assert.equal(xarici({ ...x, summary: x.text }), false, "montajın qapısından keçir");
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test("kino: a rights warning stops kino on that platform only, with a «[nəzarətçi]» issue; other types and platforms go on", async () => {
  const post = (net, id) => ({ net, id, t: SEC - 3600, metn: "Başlıq\n\nMətn.\n\nFilm: \"Ulduz\" (1964), rejissor Ağarza Quliyev", basliq: "Başlıq", link: `https://${net}/${id}` });
  const adi = { net: "instagram", id: "9", t: SEC - 3600, metn: "Xəbər başlığı\n\nMətn.", basliq: "Xəbər", link: "" };
  const api = async p => (p.net === "instagram" ? { copyright_check_information: { status: { matches_found: true } } } : p.net === "youtube" ? { status: { uploadStatus: "processed" } } : { status: { video_status: "ready" } });
  const d = VB.bos(), yox = [];
  const poz = await N.kinoPozuntular({}, [post("instagram", "1"), post("facebook", "2"), post("youtube", "3"), adi], d, { now: NOW, log: () => {}, oxuApi: async p => { yox.push(p.id); return api(p); } });
  assert.deepEqual(yox, ["1", "2", "3"], "yalnız kino postları yoxlanır");
  assert.equal(poz.length, 1);
  assert.deepEqual(poz[0].blok, { tip: "kino", sebeke: "instagram", bitir: null });
  assert.equal(poz[0].qayda, "kino");
  N.bloklaraYaz(d, poz, NOW);
  assert.match(VB.kinoBlok(d, "instagram", NOW), /kino instagram-da dayandırılıb/);
  assert.equal(VB.kinoBlok(d, "facebook", NOW), "");
  assert.equal(VB.blokSebebi({ tur: "xeber", title: "Başqa xəbər" }, d, NOW), "", "başqa növlər dayanmır");
  assert.match(N.xeberdarliq(poz).basliq, /^\[nəzarətçi\] 1 pozuntu: kino: platformanın hüquq siqnalı/);
  // Bitir yoxdur: yalnız sahibin qərarı ilə açılır; bloklu şəbəkə bir də yoxlanmır (issue təkrarlanmır).
  assert.ok(VB.kinoBlok(d, "instagram", NOW + 30 * 86400e3));
  const ikinci = await N.kinoPozuntular({}, [post("instagram", "1")], d, { now: NOW, log: () => {}, oxuApi: api });
  assert.deepEqual(ikinci, []);
  // YouTube: Content ID bloku və rədd.
  assert.match(N.kinoHokmu("youtube", { status: { uploadStatus: "rejected", rejectionReason: "claim" } }), /rejected.*claim/);
  assert.match(N.kinoHokmu("youtube", { status: {}, contentDetails: { regionRestriction: { blocked: ["AZ"] } } }), /1 ölkədə/);
  assert.equal(N.kinoHokmu("facebook", { status: { video_status: "processing" } }), "");
});

test("kino: the voice group keeps the film's own sound — no Babək narration", () => {
  const py = fs.readFileSync(path.join(__dirname, "..", ".github", "scripts", "video_qrup.py"), "utf8");
  assert.match(py, /if tur == "kino":\n[^\n]*\n\s+return \{"grup": 1, "qol": "orijinal"/);
});

test("kino: the workflow ships the module and its list, and keeps live posting behind KINO_VIDEO", () => {
  const yml = fs.readFileSync(path.join(__dirname, "..", ".github", "workflows", "sosial-video.yml"), "utf8");
  assert.equal((yml.match(/^\s*(?:- )?\.github\/scripts\/video-kino\.cjs$/gm) || []).length, 2, "sparse-checkout: iki siyahı");
  assert.equal((yml.match(/^\s*(?:- )?\.github\/video-kino\.json$/gm) || []).length, 2);
  assert.equal((yml.match(/\(steps\.sec\.outputs\.tur != 'kino' \|\| vars\.KINO_VIDEO == '1'\)/g) || []).length, 2, "paylaş addımı və TikTok/YouTube çıxışı");
  assert.match(yml, /options: \[[^\]]*\bkino\]/);
});

// Paylaşım mətninin şablonu (koordinator, 2026-12-06): real nümunələrin mətni — «O qızı tapın» (janr iddiası «parodiya», mənbədə yoxdur)
// və «Qaraca qız» («tamaçılara» yazı səhvi, qiymətləndirmə). Mətn = səhnənin təsviri + istinad; janr və qiymətləndirmə sözü olmur.
test("kino: share text template — genre claim «parodiya», evaluation words and film/year in the description are rejected", () => {
  const oqizi = "Yağışlı gecədə avtomobil təqibi zamanı qəhrəmanların həyəcanlı müzakirəsi və şahidlərin mübahisəsi dinamik səhnə yaradır. 1970-ci il istehsalı olan \"O qızı tapın\" filmində maraqlı hadisələr cərəyan edir. Klassik ekran əsərinin bu parodiyası izləyicilərə gərgin anlar bəxş edir.";
  const qaraca = "\"Qaraca qız\" (1966) filmində ata ilə balaca qızın səmimi və maraqlı dialoqu ekrana gəlir. Klassik ekran əsərinin bu duyğulu anı tamaçılara unudulmaz təəssürat bağışlayır.";
  assert.match(K.sablonPozur("\"O qızı tapın\" filmində avtomobil təqibi gedir", oqizi), /janr sözü «parodiyası»/);
  assert.match(K.sablonPozur("\"Qaraca qız\" filmində ata qızı ilə danışır", qaraca), /qiymətləndirmə sözü/);
  assert.match(K.sablonPozur("\"O qızı tapın\": klassik təqib səhnəsi gedir", "Maşın gecə yolda başqa maşını izləyir."), /qiymətləndirmə sözü «klassik»/, "başlıqda da");
  assert.match(K.sablonPozur("\"Qaraca qız\" filmində ata qızı ilə danışır", "Ata qızı ilə danışır. Bu, 1966-cı ilin filmidir."), /film, il və rəqəm yalnız istinaddadır/);
  assert.match(K.sablonPozur("\"Qaraca qız\" filmində ata qızı ilə danışır", "Ata gəlir. Qız qaçır. Ata gülür."), /mətn 3 cümlə/);
  assert.equal(K.sablonPozur("\"Qaraca qız\" filmində ata qızı ilə danışır", "Ata balaca qızına çörək verir və onunla zarafatlaşır."), "", "təsvir keçir");
});

// Kino yazısında naməlum söz olmur (koordinator, 2026-12-06; real nümunə — «O qızı tapın» altyazısı «Qızılərdən döndü, volqa da durmuşdu!»):
// böyük hərflə başlayan, amma lüğətdə və ad siyahısında olmayan söz ad sayılmır; istisna yalnız filmin və rejissorun adıdır.
test("kino: a typo like «tamaçılara» and an unknown word — even capitalised («Qızılərdən», «Volqa», «Zərnigarxan») — stop the text", () => {
  assert.match(K.yaziSehvi("Ata qızı ilə danışır", "Ata qızına gülür, tamaçılara baxır."), /^dil: «tamaçılara»/);
  assert.equal(K.yaziSehvi("Ata qızı ilə danışır", "Ata qızına gülür, tamaşaçılara baxır."), "");
  const OQ = { ad: "O qızı tapın", il: 1970, rejissor: ["Həsən Seyidbəyli"] };
  assert.match(K.yaziSehvi("", "Qızılərdən döndü, volqa da durmuşdu!", OQ), /^dil: «Qızılərdən» — .*naməlum söz olmur/, "sahibin nümunəsi: cümlənin başında böyük hərflə");
  assert.match(K.yaziSehvi("", "Bir az dayan, volqa da durmuşdu!", OQ), /^dil: «volqa»/, "sahibin nümunəsi: kiçik hərflə");
  assert.match(K.yaziSehvi("", "Yol verin, Volqa gəlir.", OQ), /^dil: «Volqa»/, "böyük hərflə də ad sayılmır");
  assert.match(K.yaziSehvi("Ata qızı ilə danışır", "Zərnigarxan qızına gülür, Səlimxan baxır."), /^dil: «Zərnigarxan»/, "lüğətdə olmayan böyük hərfli söz");
  assert.equal(K.yaziSehvi("", "Səməd gəldi, Fatma getdi.", OQ), "", "ad siyahısındakı ad keçir");
  const AR = { ad: "Arşın mal alan", il: 1945, rejissor: ["Rza Təhmasib", "Nikolay Leşşenko"] };
  assert.equal(K.yaziSehvi("", "Arşını gətir!", AR), "", "filmin adındakı söz (şəkilçi ilə də) istisnadır");
  assert.match(K.yaziSehvi("", "Arşını gətir!", OQ), /^dil: «Arşını»/, "başqa filmdə istisna deyil");
});

test("kino: a subtitle line with one unknown word («Qızılərdən döndü, volqa da durmuşdu!») is not shown — the film goes without subtitles", async () => {
  const seg = [{ b: 0.5, s: 3, m: "salam ay qonaqlar" }, { b: 4, s: 8, m: "qızılərdən döndü volqa da durmuşdu" }];
  const logs = [];
  const r = await K.metnYaz(C, ULDUZ, seg, [Buffer.from("j")], { env: { GEMINI_API_KEY: "x" }, policy, log: x => logs.push(x), kat: KAT,
    gemini: cavab({ altyazi: [{ n: 1, az: "Salam, ay qonaqlar!" }, { n: 2, az: "Qızılərdən döndü, volqa da durmuşdu!" }] }) });
  assert.equal(r.yox, undefined, logs.join("\n"));
  assert.equal(r.tercume, null, "naməlum sözlü sətir ekrana çıxmır");
  assert.match(r.altyazisiz, /Qızılərdən|volqa/, r.altyazisiz);
});

// Başlıqda feil (koordinator, 2026-12-06; real nümunələr — «O qızı tapın» və «Şir evdən getdi» başlıqları).
test("kino: the title must end in a verb — «…müzakirə etməsi» is rejected, «…söhbət edir» passes", async () => {
  assert.match(K.basliqFeil("\"O qızı tapın\" filmində şahidlərin hadisəni müzakirə etməsi"), /başlıq feillə bitmir \(«etməsi»/);
  assert.match(K.basliqFeil("\"Şir evdən getdi\" filmində ovçu ilə personajın şir ovlaması barədə söhbət etməsi"), /başlıq feillə bitmir/,
    "dırnaqdakı «getdi» (film adı) sayılmır");
  assert.match(K.basliqFeil("«Ulduz»: uşaqlar"), /başlıq feillə bitmir/);
  for (const t of ["«Arşın mal alan» filmində iki dost söhbət edir", "«Ulduz» filmində kolxoz sədri qonaqlarla zarafatlaşır",
    "«Ulduz» filmində qonaqlar gəldi", "«Ulduz» filmində qız qaçır", "«Ulduz» filmində qonaqlar evə gəlib"]) assert.equal(K.basliqFeil(t), "", t);
  const r = await yaz({ basliq: "\"Ulduz\" filmində kolxoz sədrinin qonaqlarla zarafatlaşması" });
  assert.match(r.yox, /^mətn: başlıq feillə bitmir/, "düzəlmədisə səhnə getmir");
});

// Qiymətləndirmə sözləri (koordinator, 2026-12-06; real nümunə — «O qızı tapın» mətni «…yumorlu dialoqla təsvir edirlər»).
test("kino: evaluation words «yumorlu», «komik», «gülməli», «məşhur», «sevimli» are banned", () => {
  const B = "\"O qızı tapın\" filmində şahidlər danışır";
  assert.match(K.sablonPozur(B, "Şahidlər hadisə yerində gördükləri şəxsləri və mənzərəni yumorlu dialoqla təsvir edirlər."), /qiymətləndirmə sözü «yumorlu»/);
  for (const [t, w] of [["Komik səhnədə iki kişi danışır.", "Komik"], ["Gülməli qoca küçədə qaçır.", "Gülməli"], ["Məşhur aktyor maşından düşür.", "Məşhur"], ["Sevimli qız gülür.", "Sevimli"]])
    assert.match(K.sablonPozur(B, t), new RegExp(`qiymətləndirmə sözü «${w}»`), t);
});

// Mətn kadr cümlələrindən (koordinator, 2026-12-06; real nümunə — «Arşın mal alan» mətni «…söhbət edir və siqaret çəkirlər», kadrda yoxdur).
test("kino: the share text is built only from sentences tied to a frame; «siqaret çəkirlər» without a frame is left out", async () => {
  const logs = [];
  const r = await K.metnYaz(C, ULDUZ, SEG, [Buffer.from("j"), Buffer.from("k")], { env: { GEMINI_API_KEY: "x" }, policy, log: x => logs.push(x), kat: KAT,
    gemini: cavab({ kadr_cumleleri: [{ c: "Kadrda iki dost dayanıb zarafatla söhbət edir.", kadr: [1, 2] }, { c: "Onlar siqaret çəkirlər.", kadr: [] },
      { c: "Qonaqlar çay içirlər.", kadr: [7] }] }) });
  assert.equal(r.yox, undefined, logs.join("\n"));
  assert.equal(r.text, "Kadrda iki dost dayanıb zarafatla söhbət edir.");
  assert.match(logs.join("\n"), /kadrda görünməyən cümlə mətnə düşmür — «Onlar siqaret çəkirlər\.»/);
  assert.match(logs.join("\n"), /kadrda görünməyən cümlə mətnə düşmür — «Qonaqlar çay içirlər\.»/, "olmayan kadr nömrəsi");
  assert.match((await yaz({ kadr_cumleleri: undefined })).yox, /kadr cümləsindən qurulmayıb/);
  assert.match((await yaz({ kadr_cumleleri: [{ c: "Onlar siqaret çəkirlər.", kadr: [] }] })).yox, /mətn/, "kadra bağlı cümlə yoxdursa səhnə getmir");
});

// Kadr yoxlayıcısı (koordinator, 2026-12-06; real nümunələr — «O qızı tapın» iş 47668694337: «İnsanlar gecə vaxtı küçədə qaçırlar», kadr
// 3–4-də adamlar dayanıb; «Qaraca qız» iş 47669862433: «İnsanlar ağaclıqda və çöldə dayanıb söhbət edir», kadr 4–5-də uzaq fiqurlar).
const J4 = [Buffer.from("1"), Buffer.from("2"), Buffer.from("3"), Buffer.from("4"), Buffer.from("5")];
const kadrYaz = (kc, kadr, basliq = "\"O qızı tapın\" filmində gənc qız plaşını çıxararaq danışır", logs = [], sorgu = []) =>
  K.metnYaz(C, { ad: "O qızı tapın", il: 1970, rejissor: ["Həsən Seyidbəyli"] }, SEG, J4, { env: { GEMINI_API_KEY: "x" }, policy, log: x => logs.push(x), kat: KAT,
    gemini: async (p, ...r) => { if (String(p?.[0]?.text || "").includes("kadr yoxlayıcısısan")) sorgu.push(p); return cavab({ basliq, kadr_cumleleri: kc }, null, kadr)(p, ...r); } });
test("kino: the frame checker removes a sentence the frames do not show («…qaçırlar», «…söhbət edir» of far figures); the title is checked too", async () => {
  const logs = [], sorgu = [];
  const A = await kadrYaz([{ c: "Gənc qız və kişi gecə vaxtı küçədə dayanaraq söhbət edirlər.", kadr: [1, 2, 5] }, { c: "İnsanlar gecə vaxtı küçədə qaçırlar.", kadr: [3, 4] }],
    c => !/qaçırlar/.test(c), undefined, logs, sorgu);
  assert.equal(A.yox, undefined, logs.join("\n"));
  assert.equal(A.text, "Gənc qız və kişi gecə vaxtı küçədə dayanaraq söhbət edirlər.");
  assert.match(logs.join("\n"), /kadr yoxlayıcısı — cümlə kadrda görünmür: «İnsanlar gecə vaxtı küçədə qaçırlar\.»/);
  const t = sorgu[0][0].text;
  assert.equal(sorgu.length, 1, "bir sorğu (+1 Gemini)");
  assert.equal(sorgu[0].filter(x => x.inline_data).length, J4.length, "kadrların özü göndərilir");
  assert.match(t, /\[1\] başlıq.*kadrlar 1, 2, 3, 4, 5/);
  assert.match(t, /\[3\] cümlə; kadrlar 3, 4: «İnsanlar gecə vaxtı küçədə qaçırlar\.»/, "hər cümlə öz kadrı ilə");
  assert.match(t, /Hərəkət feli \(qaçır, yeriyir, döyür, vurur, mübahisə edir, söhbət edir/);
  const B = await K.metnYaz(C, { ad: "Qaraca qız", il: 1966, rejissor: ["Şamil Mahmudbəyov", "Rüfət Şabanov"] }, SEG, J4, { env: { GEMINI_API_KEY: "x" }, policy, log: () => {}, kat: KAT,
    gemini: cavab({ basliq: "\"Qaraca qız\" filmində qız və kişi söhbət edir", kadr_cumleleri: [{ c: "Qız və kişi otaqda oturub danışır.", kadr: [1, 2, 3] },
      { c: "İnsanlar ağaclıqda və çöldə dayanıb söhbət edir.", kadr: [4, 5] }] }, null, c => !/ağaclıqda/.test(c)) });
  assert.equal(B.yox, undefined);
  assert.equal(B.text, "Qız və kişi otaqda oturub danışır.");
  // Başlıq təsdiqlənməsə (iş 47671690678: «…qadınlar həyətdə söhbət edir») təsdiqlənmiş cümlədən qurulur; belə cümlə yoxdursa səhnə getmir.
  const bl = [];
  const bas = await kadrYaz([{ c: "Gənc qız və kişi küçədə dayanır.", kadr: [1] }], c => !/plaşını/.test(c), undefined, bl);
  assert.equal(bas.yox, undefined, bl.join("\n"));
  assert.equal(bas.title, "\"O qızı tapın\" filmində gənc qız və kişi küçədə dayanır");
  assert.equal(bas.text, "Gənc qız və kişi küçədə dayanır.");
  assert.match(bl.join("\n"), /başlıq kadrda təsdiqlənmədi — «"O qızı tapın" filmində gənc qız plaşını çıxararaq danışır».*başlıq təsdiqlənmiş cümlədən/);
  const bas2 = await kadrYaz([{ c: "İnsanlar gecə vaxtı küçədə qaçırlar.", kadr: [3, 4] }], c => !/plaşını|qaçırlar/.test(c));
  assert.match(bas2.yox, /^başlıq kadrda təsdiqlənmədi/);
  // Heç bir cümlə təsdiqlənmirsə — mətnsiz (yalnız başlıq və istinad).
  const hec = await kadrYaz([{ c: "İnsanlar gecə vaxtı küçədə qaçırlar.", kadr: [3, 4] }], c => !/qaçırlar/.test(c));
  assert.equal(hec.yox, undefined);
  assert.equal(hec.text, "");
});

test("kino: the frame checker gives no answer (quota) → no share text at all: only the title and the film credit", async () => {
  const logs = [];
  const r = await kadrYaz([{ c: "Gənc qız və kişi gecə vaxtı küçədə dayanaraq söhbət edirlər.", kadr: [1, 2] }], () => null, undefined, logs);
  assert.equal(r.yox, undefined, logs.join("\n"));
  assert.equal(r.gec, undefined, "səhnə atılmır, gözləmir");
  assert.equal(r.text, "", "mətn getmir");
  assert.equal(r.title, "\"O qızı tapın\" filmində gənc qız plaşını çıxararaq danışır");
  assert.match(logs.join("\n"), /kino: mətn getmir — kadr yoxlayıcısı cavab vermədi; yalnız başlıq və film istinadı/);
});

// Azyaşlı qaydası kinoda (koordinator, 2026-12-06): «O qızı tapın» 4:52 «usaq» ilə atılmışdı, «Qaraca qız»da qız səhnənin əsas üzüdür və
// keçmişdi. Qayda hər filmə eynidir: uşaq aktyorun rolu real hadisə deyil — «usaq» (15.1.5) kinoda qadağa deyil; uşağa zorakılıq qadağadır.
test("kino: a child actor's role is not banned (same for «Qaraca qız» and «O qızı tapın»); violence against a child in the frame is", async () => {
  for (const film of [{ ad: "Qaraca qız", il: 1966, rejissor: ["Şamil Mahmudbəyov"] }, { ad: "O qızı tapın", il: 1970, rejissor: ["Həsən Seyidbəyli"] }]) {
    const az = (j) => K.metnYaz(C, film, SEG, [Buffer.from("j")], { env: { GEMINI_API_KEY: "x" }, policy, log: () => {}, kat: KAT,
      gemini: cavab({ basliq: `"${film.ad}" filmində qız və kişi söhbət edir`, ...j }) });
    assert.equal((await az({ usaq: true })).yox, undefined, `${film.ad}: uşaq aktyorun üzü`);
    assert.match((await az({ usaq_zorakiliq: true })).yox, /^kadr: kadrda azyaşlıya zorakılıq/, `${film.ad}: uşağa zorakılıq`);
    assert.match((await az({ usaq_zorakiliq: undefined })).gec, /kadr sahələri yoxdur/, "zorakılıq sahəsi yoxdursa — bağlı qapı");
  }
  assert.match(K.promptOf(C, ULDUZ, SEG, 3), /Uşaq aktyorun\s+filmdəki rolu real hadisə deyil — "usaq" sahəsini false yaz; "usaq_zorakiliq" isə filmdə də yoxlanır/);
});

test("kino: metnYaz — text with a typo goes through the language loop; if it is not fixed the scene is dropped", async () => {
  const logs = [];
  const s = await K.metnYaz(C, ULDUZ, SEG, [Buffer.from("j")], { env: { GEMINI_API_KEY: "x" }, policy, log: x => logs.push(x), kat: KAT,
    gemini: cavab({ text: "Kolxoz sədri qonaqlarla zarafatlaşır, tamaçılara gülür." }) });
  assert.match(s.yox, /^mətn: dil: «tamaçılara»/, logs.join("\n"));
  assert.match(logs.join("\n"), /dil qapısı — şübhəli: .*tamaçılara/, "düzəliş dövrəsi işə düşdü");
  assert.match((await yaz({ text: "Kolxoz sədri qonaqları güldürür. Klassik komediyanın parodiyası." })).yox, /^mətn: janr sözü/);
});

// Səs tanıma xətası (real nümunələr: «Ata, heç gizli deməzsən ki?», «Qiyamətə qədər baş alırsan!»): altyazı məna redaktorundan keçir,
// mənasız sətir bir dəfə yenidən yazılır; ikinci dəfə də mənasızdırsa altyazı göstərilmir — səhnə atılmır, altyazısız gedir (sahib, 2026-12-06).
test("kino: a meaningless subtitle line is rewritten once; if it is still meaningless the scene goes without subtitles (no bad line is shown)", async () => {
  const seg = [{ b: 0.5, s: 3, m: "ata heç gizli deməzsən ki" }, { b: 4, s: 8, m: "qiyamətə qədər baş alırsan" }];
  const alt = [{ n: 1, az: "Ata, heç gizli deməzsən ki?" }, { n: 2, az: "Qiyamətə qədər baş alırsan!" }];
  const pis = (s, n) => (s.includes("tərcüməçisisən") ? { setirler: [{ n: 1, az: "Ata, heç demirsən ki?" }, { n: 2, az: "Qiyamətə qədər baş alırsan!" }] }
    : { basliq: { ok: true, sebeb: "" }, setirler: Array.from({ length: n }, (_, i) => ({ n: i + 1, ok: false, sebeb: "azərbaycanca mənasızdır" })) });
  const logs = [];
  const r = await K.metnYaz(C, ULDUZ, seg, [Buffer.from("j")], { env: { GEMINI_API_KEY: "x" }, policy, log: x => logs.push(x), kat: KAT, gemini: cavab({ altyazi: alt }, pis) });
  assert.equal(r.yox, undefined, logs.join("\n"));
  assert.equal(r.tercume, null, "yoxlamadan keçməyən altyazı ekrana çıxmır");
  assert.match(r.altyazisiz, /^altyazı: tərcümə ikinci dəfə də yoxlamadan keçmədi/);
  assert.match(logs.join("\n"), /kino: altyazısız — altyazı: tərcümə ikinci dəfə/);
  assert.match(logs.join("\n"), /kino: tərcümə \(birinci yoxlama\): \[2\] «Qiyamətə qədər baş alırsan!» — azərbaycanca mənasızdır/);
  // Yenidən yazılan sətir mənalıdırsa səhnə yeni sətirlə gedir; düzgün sətrə toxunulmur.
  let bax = 0;
  const duz = (s, n) => (s.includes("tərcüməçisisən") ? { setirler: [{ n: 2, az: "Qiyamətə qədər yaşayarsan!" }] }
    : { basliq: { ok: true, sebeb: "" }, setirler: Array.from({ length: n }, (_, i) => ({ n: i + 1, ok: !(i === 1 && bax++ === 0), sebeb: "mənasızdır" })) });
  const ok = await K.metnYaz(C, ULDUZ, seg, [Buffer.from("j")], { env: { GEMINI_API_KEY: "x" }, policy, log: () => {}, kat: KAT, gemini: cavab({ altyazi: alt }, duz) });
  assert.equal(ok.yox, undefined, ok.yox);
  assert.deepEqual(ok.tercume.seqmentler.map(x => x.az), ["Ata, heç gizli deməzsən ki?", "Qiyamətə qədər yaşayarsan!"]);
});

// Məna redaktoru ehtiyat flash-lite ilə işləmir (koordinator, 2026-12-06; real nümunə — «O qızı tapın»: «Qiymətini çaş-baş alırsan!»
// flash-lite redaktordan keçdi): redaktor yalnız əsas modeldən soruşur; cavab yoxdursa bir də soruşur; yenə yoxdursa altyazı göstərilmir.
test("kino: the subtitle meaning editor never uses flash-lite or Gemma; no answer twice → the film goes without subtitles", async () => {
  const seg = [{ b: 0.5, s: 3, m: "salam ay qonaqlar" }, { b: 4, s: 8, m: "qiymətini çaş baş alırsan" }];
  const alt = [{ n: 1, az: "Salam, ay qonaqlar!" }, { n: 2, az: "Qiymətini çaş-baş alırsan!" }];
  const info = [], logs = [];
  const r = await K.metnYaz(C, ULDUZ, seg, [Buffer.from("j")], { env: { GEMINI_API_KEY: "x", KINO_MENA_GOZLE_MS: "0" }, policy, log: x => logs.push(x), kat: KAT,
    gemini: async (p, k, f, lg, env, i) => (String(p).includes("tərcümə redaktorusan") ? (info.push(i), null) : cavab({ altyazi: alt })(p)) });
  assert.equal(r.yox, undefined, logs.join("\n"));
  assert.equal(r.gec, undefined, "film gözləmir, atılmır");
  assert.equal(r.tercume, null, "yoxlanmamış sətir ekrana çıxmır");
  assert.match(r.altyazisiz, /altyazının mənası yoxlanmadı/);
  assert.deepEqual(info, [{ liteYox: true }, { liteYox: true }], "iki dəfə, hər dəfə lite-siz");
  assert.match(logs.join("\n"), /əsas model cavab vermədi, yenidən soruşulur/);
  // VS.gemini liteYox: əsas model 503 verirsə lite və Gemma soruşulmur — null.
  VS._gemSifirla();   // başqa testin «işləməyən açar» qeydi bu prosesdə qalmasın
  const urls = [];
  const f = async (url, o = {}) => {
    if (/models\?pageSize/.test(url)) return { ok: true, status: 200, json: async () => ({ models: ["gemini-9-flash", "gemini-9-flash-lite", "gemma-9-27b-it"]
      .map(m => ({ name: `models/${m}`, supportedGenerationMethods: ["generateContent"] })) }) };
    urls.push(url);
    if (/lite|gemma/.test(url)) return { ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text: "{\"ok\":true}" }] } }] }) };
    return { ok: false, status: 503, json: async () => ({}) };
  };
  assert.equal(await VS.gemini("p", "kino-mena-test", f, () => {}, { VIDEO_GEMINI_WAIT_MS: "0" }, { liteYox: true }), null);
  assert.ok(urls.length > 0 && urls.every(u => !/lite|gemma/.test(u)), urls.join("\n"));
  assert.equal(await VS.gemini("p", "kino-mena-test", f, () => {}, { VIDEO_GEMINI_WAIT_MS: "0" }), "{\"ok\":true}", "başqa işlərdə ehtiyat əvvəlki kimi");
});

// Altyazısız qayda (sahib, 2026-12-06: «yazısız olduğu kimi verilsin»; «bu qayda əvvəlki qayda alınmayanların hamısına tətbiq olsun»):
// altyazısı alınmayan film — səs tanıma dil qapısından keçmir və ya səs azərbaycanca deyil — atılmır, öz səsi ilə altyazısız gedir;
// altyazı alınırsa altyazılı gedir. Jurnalda hər film üçün «altyazılı» və ya «altyazısız (səbəb)».
async function kinoHazirla({ dil = "az", altyazi, nusxeler = [{ sayt: "ok", id: "5810029988" }], mena = null, vermir = "" }) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "kino-y-"));
  try {
    const kat = { ...KAT, menbeler: [{ ad: "Ulduz", il: 1964, fayllar: nusxeler }] };
    const W = [{ b: 1, s: 6, m: "salam ay qonaqlar." }, { b: 8, s: 20, m: "buyurun çaya." }, { b: 22, s: 40, m: "sağ olun." }];
    const state = {}, log = [];
    let son = "";
    const x = await K.hazirla({ now: NOW, state, env: { GEMINI_API_KEY: "g", VIDEO_XEBER: "Ulduz" }, policy, dir, log: s => log.push(s), zorla: true, deps: {
      siyahi: () => kat, fayl: async z => { if (z.id === vermir) throw new Error("HTTP ?"); son = z.id; return { url: `https://vd403.okcdn.ru/${z.id}.m3u8`, referer: "https://ok.ru/" }; },
      uzunluq: () => ({ dur: 4500, h: 480 }), parcaYukle: (u, r, bas, s, f) => { fs.writeFileSync(f, "mkv"); return ""; },
      olc: f => ({ dur: f.endsWith(".mkv") ? 200 : 33.5 }),
      yaz: () => ({ audio: true, dil: typeof dil === "function" ? dil(son) : dil, dil_p: 0.97, soz: 30, hisseler: W }),
      sahneSec: (film, seg, bas, dur, o) => K.sahneSec(film, seg, bas, dur, { ...o, gemini: async () => JSON.stringify({ var: true, bas: 1, son: 3, sebeb: "qonaq" }) }),
      sahneKes: (p, b, s, f) => { fs.writeFileSync(f, "mp4"); return ""; }, kadrlar: () => [Buffer.from("j")], dinleOf: () => null,
      metnYaz: (c, film, seg, jpg, o) => K.metnYaz(c, film, seg, jpg, { ...o, gemini: cavab({ altyazi }, mena) }) } });
    return { x, log: log.join("\n"), state };
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}
const YAXSI = [{ n: 1, az: "Salam, ay qonaqlar!" }, { n: 2, az: "Buyurun, çaya." }, { n: 3, az: "Sağ olun." }];

test("kino altyazısız: speech that fails the language gate → the scene is NOT dropped, it goes without subtitles in its own sound", async () => {
  // «için» dil qapısında türkcə sözdür; düzəliş (Gemini) alınmır — altyazı göstərilmir.
  const { x, log } = await kinoHazirla({ altyazi: [{ n: 1, az: "Salam, ay qonaqlar!" }, { n: 2, az: "Buyurun, çay için." }, { n: 3, az: "Sağ olun." }] });
  assert.ok(x, log);
  assert.equal(x.tercume, undefined, "altyazı yandırılmır");
  assert.equal(x.yalniz_basliq, true);
  assert.equal(x.orijinal_ses, true, "filmin öz səsi");
  assert.match(x.altyazisiz, /altyazı dil qapısından keçmədi: .*için/);
  assert.match(log, /altyazısız \(altyazı dil qapısından keçmədi/, "jurnalda «altyazısız (səbəb)»");
  assert.ok(x.text.endsWith(x.film_kredit), "paylaşım mətni istinadı daşıyır");
  // Mənasız sətir ikinci dəfə də düzəlmir — yenə altyazısız, atılmır.
  const pis = (s, n) => (s.includes("tərcüməçisisən") ? { setirler: [{ n: 2, az: "Buyurun, çaya." }] }
    : { basliq: { ok: true, sebeb: "" }, setirler: Array.from({ length: n }, (_, i) => ({ n: i + 1, ok: i !== 1, sebeb: "mənasızdır" })) });
  const m = await kinoHazirla({ altyazi: YAXSI, mena: pis });
  assert.ok(m.x, m.log);
  assert.equal(m.x.tercume, undefined);
  assert.match(m.log, /altyazısız \(altyazı: tərcümə ikinci dəfə də yoxlamadan keçmədi/);
});

test("kino altyazısız: Russian sound → no subtitles, the film goes in its own sound; an Azerbaijani copy is tried first", async () => {
  const { x, log, state } = await kinoHazirla({ dil: "ru", altyazi: YAXSI });
  assert.ok(x, log);
  assert.equal(x.tercume, undefined, "rus səsinə altyazı yandırılmır");
  assert.equal(x.yalniz_basliq, true);
  assert.equal(x.altyazisiz, "səs rusca (0.97)");
  assert.match(log, /ok\/5810029988 — səs rusca \(0\.97\), azərbaycanca nüsxə yoxdur — altyazısız, öz səsi ilə/);
  assert.match(log, /altyazısız \(səs rusca \(0\.97\)\)/);
  assert.equal(state.kd["ok:5810029988"].dil, "ru");
  // İki nüsxə: birincisi rusca, ikincisi azərbaycanca — azərbaycanca nüsxə altyazılı gedir.
  const iki = await kinoHazirla({ dil: id => (id === "111111" ? "ru" : "az"), altyazi: YAXSI, nusxeler: [{ sayt: "ok", id: "111111" }, { sayt: "ok", id: "222222" }] });
  assert.ok(iki.x, iki.log);
  assert.match(iki.log, /ok\/111111 — səs rusca \(0\.97\); başqa nüsxə axtarılır/);
  assert.equal(iki.x.esli.sayt, "ok");
  assert.match(iki.x.sourceUrl, /222222/);
  assert.ok(iki.x.tercume, "azərbaycanca nüsxə altyazılı");
  // Real hal (iş 47662087123, «Şir evdən getdi»): birinci nüsxə rusca, ikincisi açılmır — rusca nüsxəyə qayıdılır, altyazısız gedir.
  const sir = await kinoHazirla({ dil: "ru", altyazi: YAXSI, nusxeler: [{ sayt: "ok", id: "817215244828" }, { sayt: "ok", id: "817215310364" }], vermir: "817215310364" });
  assert.ok(sir.x, sir.log);
  assert.match(sir.log, /817215244828 — səs rusca \(0\.97\); başqa nüsxə axtarılır\n.*817215310364 — fayl ünvanı alınmadı: HTTP \?\n.*817215244828 — səs rusca \(0\.97\), azərbaycanca nüsxə yoxdur — altyazısız/);
  assert.match(sir.x.sourceUrl, /817215244828/);
  assert.equal(sir.x.tercume, undefined);
});

test("kino altyazılı: good Azerbaijani sound → subtitles burned in as before; the log says «altyazılı»", async () => {
  const { x, log } = await kinoHazirla({ altyazi: YAXSI });
  assert.ok(x, log);
  assert.equal(x.altyazisiz, undefined);
  assert.equal(x.yalniz_basliq, undefined);
  assert.deepEqual(x.tercume.seqmentler.map(s => s.az), ["Salam, ay qonaqlar!", "Buyurun, çaya.", "Sağ olun."]);
  assert.match(log, /altyazılı \(əhatə 100%\)/);
});
