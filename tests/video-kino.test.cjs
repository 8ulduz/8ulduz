// Köhnə Azərbaycan kinosu (video-kino.cjs; sahib, 2026-12-06; koordinatorun şərtləri): bütöv səhnə, 14 gün qaydası, qan sözü və siyasi
// səhnənin rəddi, hüquq xəbərdarlığında dayanma, canlı paylaşımın bağlı qalması. Saat: hər yoxlama sabit NOW ilə (real saat oxunmur).
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs"), os = require("os"), path = require("path");
const K = require("../.github/scripts/video-kino.cjs");
const VB = require("../.github/scripts/video-blok.cjs");
const N = require("../.github/scripts/paylasim-nezaret.cjs");
const VX = require("../.github/scripts/video-xeber.cjs");
const SV = require("../.github/scripts/sosial-video.cjs");

const NOW = Date.parse("2026-12-06T12:00:00Z"), SEC = NOW / 1000;
const KAT = K.siyahi();
const ULDUZ = { ad: "Ulduz", il: 1964, rejissor: ["Ağarza Quliyev"], studiya: "Azərbaycanfilm" };
const policy = () => false;

test("kino: film name and year come from the fan page caption; TV plays, cartoons and obituaries are not films", () => {
  assert.deepEqual(K.filmTap("\"İstintaq\"filmi(1979)"), { ad: "İstintaq", il: 1979 });
  assert.deepEqual(K.filmTap("\"Aygün#filmi(1960)"), { ad: "Aygün", il: 1960 });
  assert.deepEqual(K.filmTap("\"Od içində\"filmi1978)"), { ad: "Od içində", il: 1978 });
  assert.deepEqual(K.filmTap("“Ad günü” filmi (1977)"), { ad: "Ad günü", il: 1977 });
  assert.equal(K.filmTap("\"Qonşu qonşu olsa\"televizya tamaşası(1989)"), null);
  assert.equal(K.filmTap("Xalq artisti Elmira Şabanova. Allah rəhmət etsin."), null);
});

test("kino: the catalog (Wikidata) gives the credit — film, year, director, studio; unknown studio is not invented", () => {
  assert.ok(KAT.hesablar.some(h => h.hesab === "millikinolarimiz"), "əsas mənbə siyahıdadır (ölçü, iş 47638458339)");
  assert.ok(KAT.filmler.length >= 200);
  for (const f of KAT.filmler) assert.ok(f.ad && f.il > 1900 && f.rejissor.length, JSON.stringify(f));
  assert.equal(K.kredit(K.kataloqdan(KAT, { ad: "Ulduz", il: 1964 })), "Film: \"Ulduz\" (1964), rejissor Ağarza Quliyev, Azərbaycanfilm");
  assert.equal(K.kredit({ ad: "Bəxt üzüyü", il: 1991, rejissor: ["Ramiz Əzizbəyli"] }), "Film: \"Bəxt üzüyü\" (1991), rejissor Ramiz Əzizbəyli");
  assert.equal(K.kredit({ ad: "A", il: 1985, rejissor: ["X Y", "Z W"], studiya: "Azərbaycanfilm" }), "Film: \"A\" (1985), rejissorlar X Y və Z W, Azərbaycanfilm");
});

test("kino: banned films (war, politics, blood) and war/propaganda genres never go", () => {
  for (const ad of ["Yeddi oğul istərəm", "Babək", "Dədə Qorqud", "Qatır Məmməd", "Axırıncı aşırım", "Yenilməz batalyon", "Qanlı zəmi"])
    assert.match(K.qadaganmi(KAT, { ad }), /qadağandır/, ad);
  assert.match(K.qadaganmi(KAT, { ad: "Dolu", janr: ["müharibə filmi"] }), /müharibə/);
  assert.match(K.qadaganmi(KAT, { ad: "X", janr: ["propaganda film"] }), /təbliğat/);
  assert.equal(K.qadaganmi(KAT, ULDUZ), "");
  assert.ok(KAT.yumor.has(K.normal("Bizim Cəbiş müəllim")), "«Bizim Cəbiş müəllim» — yalnız yumor");
});

test("kino: the same film at most once in 14 days; a clip that went or was rejected is not taken again", () => {
  const c = { id: "k1", video: "https://x/v.mp4", film: { ad: "Ulduz", il: 1964 }, m: { hesab: "millikinolarimiz" } };
  const o = K.options({ KINO_VIDEO: "1" });
  assert.equal(K.suz(c, KAT, {}, NOW, o), "");
  assert.match(K.suz(c, KAT, { kf: { [K.filmAcar(c.film)]: SEC - 13 * 86400 } }, NOW, o), /13 gün əvvəl gedib \(14 gündə bir\)/);
  assert.equal(K.suz(c, KAT, { kf: { [K.filmAcar(c.film)]: SEC - 15 * 86400 } }, NOW, o), "");
  assert.equal(K.suz(c, KAT, { kv: { k1: SEC - 300 * 86400 } }, NOW, o), "işlənib");
  assert.equal(K.suz(c, KAT, { kx: { k1: SEC - 86400 } }, NOW, o), "işlənib");
  assert.match(K.suz({ ...c, film: { ad: "Yeddi oğul istərəm", il: 1970 } }, KAT, {}, NOW, o), /qadağandır/);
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
const cavab = (j = {}) => async () => JSON.stringify({ uygun: true, siyasi: false, muharibe: false, yumor: true, butov: true, sebeb: "",
  basliq: "«Ulduz» filmindən kolxoz sədrinin gülməli söhbəti", text: "Kolxoz sədri qonaqlarla zarafatlaşır. Səhnə 1964-cü il filmindəndir.",
  altyazi: [{ n: 1, az: "Salam, ay qonaqlar!" }, { n: 2, az: "Buyurun, çay için." }], etiket: ["kino"], qan: false, cilpaq: false, usaq: false, usaq_zorakiliq: false, yayim: true, ...j });
const SEG = [{ b: 0.5, s: 3, m: "salam ay qonaqlar" }, { b: 4, s: 8, m: "buyurun çay için" }];
const C = { id: "k1", metn: "\"Ulduz\"filmi(1964)", m: { hesab: "millikinolarimiz" } };
const yaz = (j, o = {}) => K.metnYaz(C, ULDUZ, o.seg || SEG, [Buffer.from("jpg")], { env: { GEMINI_API_KEY: "x" }, policy, log: () => {}, kat: KAT, gemini: cavab(j) });

test("kino: a clean scene → title, text, Azerbaijani subtitles timed to the speech; the film-frame rule (yayim) does not apply", async () => {
  const s = await yaz({});
  assert.equal(s.yox, undefined, s.yox);
  assert.equal(s.tercume.dil, "az");
  assert.deepEqual(s.tercume.seqmentler, [{ b: 0.5, s: 3, az: "Salam, ay qonaqlar!" }, { b: 4, s: 8, az: "Buyurun, çay için." }]);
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
  assert.match((await yaz({ altyazi: [{ n: 1, az: "Salam." }] })).yox, /altyazı danışığın 38%-ni əhatə edir/);
  const kadrsiz = await yaz({ qan: undefined, cilpaq: undefined, usaq: undefined });
  assert.match(kadrsiz.gec, /kadr sahələri yoxdur/, "kadr yoxlanmayıbsa klip getmir (bağlı qapı)");
  const cebis = await K.metnYaz(C, { ad: "Bizim Cəbiş müəllim", il: 1969, rejissor: ["R"] }, SEG, [Buffer.from("j")], { env: { GEMINI_API_KEY: "x" }, policy, log: () => {}, kat: KAT, gemini: cavab({ yumor: false }) });
  assert.match(cebis.yox, /yalnız yumorlu səhnə/);
  assert.match((await K.metnYaz(C, ULDUZ, SEG, [Buffer.from("j")], { env: { GEMINI_API_KEY: "x" }, policy: () => true, log: () => {}, kat: KAT, gemini: cavab() })).yox, /xarici mənbə qaydasından keçmir/,
    "qırmızı xətt 2: xarici mənbə qaydası");
});

test("kino: hazirla — Business Discovery file, whole scene, original sound with subtitles, credit in the text and the video", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "kino-"));
  try {
    const media = [
      { id: "1", caption: "Allah rəhmət etsin.", media_type: "VIDEO", media_url: "https://cdn/1.mp4", permalink: "https://www.instagram.com/reel/A/", timestamp: "2026-12-01T10:00:00+0000", view_count: 9000 },
      { id: "2", caption: "\"Yeddi oğul istərəm\"filmi(1970)", media_type: "VIDEO", media_url: "https://cdn/2.mp4", permalink: "https://www.instagram.com/reel/B/", timestamp: "2026-12-01T10:00:00+0000", view_count: 8000 },
      { id: "3", caption: "\"Ulduz\"filmi(1964)", media_type: "VIDEO", media_url: "https://cdn/3.mp4", permalink: "https://www.instagram.com/reel/C/", timestamp: "2026-12-02T10:00:00+0000", view_count: 3000 },
    ];
    const state = {}, log = [];
    const x = await K.hazirla({ now: NOW, state, env: { FB_PAGE_TOKEN: "t", GEMINI_API_KEY: "g" }, policy, dir, log: s => log.push(s), zorla: true, deps: {
      siyahi: () => ({ ...KAT, hesablar: [{ hesab: "millikinolarimiz" }] }), igHesab: async () => "ig", igMedia: async () => ({ media, after: "" }),
      indir: async (u, f) => { fs.writeFileSync(f, "mp4"); return ""; }, olc: () => ({ dur: 42 }), yaz: () => ({ audio: true, hisseler: SEG.map(h => ({ ...h, m: h.m + "." })) }),
      kadrlar: () => [Buffer.from("j")], metnYaz: (c, film, seg, jpg, o) => K.metnYaz(c, film, seg, jpg, { ...o, gemini: cavab() }) } });
    assert.ok(x, log.join("\n"));
    assert.equal(x.tur, "kino");
    assert.equal(x.kind, "kino");
    assert.equal(x.sourceUrl, "https://www.instagram.com/reel/C/");
    assert.equal(x.film_kredit, "Film: \"Ulduz\" (1964), rejissor Ağarza Quliyev, Azərbaycanfilm");
    assert.ok(x.text.endsWith(`\n\n${x.film_kredit}`), "istinad paylaşım mətnindədir (FB, IG, YouTube, TikTok)");
    assert.equal(x.ses, false, "Babək oxumur");
    assert.equal(x.orijinal_ses, true, "filmin öz səsi");
    assert.equal(x.tam, undefined, "sahibin seçimi deyil: YouTube-a yalnız ≤ 60 s");
    assert.equal(x.sahib, undefined);
    assert.equal(x.tercume.seqmentler.length, 2);
    assert.equal(x.menbeVideo.url, "https://cdn/3.mp4", "fayl yalnız Business Discovery media_url-dan");
    // Montaj: istinad videoda iki sətir (film; rejissor və studiya), VIDEO_MENBE-dən asılı deyil; video.json-da növ.
    const p = VX.prepare(x, { footage: true, menbe: false });
    assert.equal(p.menbe, true);
    assert.deepEqual(p.film.lines, ["Film: \"Ulduz\" (1964)", "rejissor Ağarza Quliyev, Azərbaycanfilm"]);
    assert.deepEqual(VX.storyFields(x).kind, "kino");
    assert.equal(VX.storyFields(x).sahib, undefined);
    // Siyasi film klipi və film olmayan paylaşım namizəd deyil.
    assert.match(log.join("\n"), /@millikinolarimiz — 3 video, 2-i film klipi, 1 namizəd/);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test("kino: a rights warning stops kino on that platform only, with a «[nəzarətçi]» issue; other types and platforms go on", async () => {
  const post = (net, id) => ({ net, id, t: SEC - 3600, metn: "Başlıq\n\nMətn.\n\nFilm: \"Ulduz\" (1964), rejissor Ağarza Quliyev, Azərbaycanfilm", basliq: "Başlıq", link: `https://${net}/${id}` });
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
