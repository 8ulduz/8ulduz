// Paylaşım nəzarətçisi (.github/scripts/paylasim-nezaret.cjs) və onun blokları (.github/scripts/video-blok.cjs).
// Həddlər real postlarla bərkidilir (tests/fixtures/nezaret-postlar.json — Instagram və Facebook-un 8 günlük video postları, kadr izi ilə):
// 2026-12-02-nin 4 hava videosu və 2 gəmi videosu tutulur, qalan günlər təmiz keçir (yanlış həyəcan yoxdur).
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs"), path = require("path"), os = require("os");
const N = require("../.github/scripts/paylasim-nezaret.cjs");
const VB = require("../.github/scripts/video-blok.cjs");
const VTK = require("../.github/scripts/video-tekrar.cjs");

const T = s => Math.floor(Date.parse(s) / 1000);
const NOW = Date.parse("2026-12-02T16:00:00Z");   // Bakı 20:00

test("Hesabatda postlar videodan ayrılır, boş saatlar sayılır, yarımçıq saatlar sayılmır", () => {
  const now = Date.parse("2026-12-12T14:32:00Z");
  const v = (s, tip = "video") => ({ t: T(s), tip, net: "instagram", basliq: "Bakı", sekil: tip === "sekil" });
  const ps = [v("2026-12-12T04:02:00Z"), v("2026-12-12T05:06:00Z", "sekil"), v("2026-12-12T14:28:00Z"), v("2026-12-11T14:50:00Z")];
  assert.deepEqual(N.postSayi(ps), { video: 3, diger: 1 });
  const h = N.saatHesabati(ps, now, { tam: true });
  assert.equal(h.list.length, 15);
  assert.equal(h.list.reduce((n, x) => n + x.cem, 0), 1);
  assert.equal(h.list.at(-1).saat, "2026-12-12 17:00");
  assert.deepEqual(N.bosluqHesabati(ps, now, { oxundu: { youtube: {} } }).map(x => x.yox), [["youtube"], ["youtube"]]);
});

test("Nəzarətçi natamam cavabı boş hesab saymır, müvəqqəti xətanı bərpa edir", async () => {
  let n = 0;
  const f = async () => ({ status: 200, json: async () => ++n === 1 ? {} : { data: [{ id: "a" }] } });
  assert.deepEqual(await N.graphSiyahi(f, "test", () => "", 0), [{ id: "a" }]);
  assert.equal(n, 2);
  await assert.rejects(N.graphSiyahi(async () => ({ status: 503, json: async () => ({}) }), "test", () => "", 0));
  let rate = 0;
  await assert.rejects(N.graphSiyahi(async () => { rate++; return { status: 429, json: async () => ({ error: { code: 4, message: "limit" } }) }; }, "test", () => "", 0), /limit/);
  assert.equal(rate, 1);
});
const post = (id, t, basliq, o = {}) => ({ net: "instagram", id, t: T(t), metn: `${basliq}\n\n${o.govde || "Mətn."}\n\n#8ulduz`, basliq, link: `https://www.instagram.com/reel/${id}/`, ...o });
// Sarıyer gəmisi (tests/hadise-tekrar.test.cjs ilə eyni mətnlər, qısaldılmış).
const GEMI1 = ["Azərbaycanlıların da olduğu gəmidə təhlükəli anlar", { govde: "İstanbulun Sarıyer rayonunda güclü fırtına səbəbindən hərəkət istiqamətini itirən Alya Beren adlı quru yük gəmisi saya oturub." }];
const GEMI2 = ["Azərbaycanlıların olduğu gəmi fırtınaya düşdü", { govde: "İstanbulun Sarıyer rayonunun Kilyos sahillərində yük gəmisi sahilə oturub. Uzunluğu 78 metr olan Alya Beren adlı quru yük gəmisi taxıl daşıyırmış." }];
const yoxla = (postlar, now = NOW) => N.pozuntular(N.novler(postlar), now);

test("nəzarətçi: the caption's fixed lines (subscription call, «Ətraflı», tags, page link) are not the title and not event names", () => {
  const h = N.hisseler("🔔 @8ulduz.az — abunə ol, vacib xəbəri qaçırma\nBakıda metro stansiyası bağlandı\n\nSərnişinlər Nərimanov stansiyasında gözlədi.\n\nƏtraflı: https://8ulduz.az/x\n\nXəbər — abunə olun: @8ulduz.az\n\n#Bakı #metro");
  assert.equal(h.basliq, "Bakıda metro stansiyası bağlandı");
  assert.equal(h.govde, "Sərnişinlər Nərimanov stansiyasında gözlədi.");
});

test("nəzarətçi: dHash — 9×8 grey frame to 64 bits; Hamming distance; same video = all 3 frames within the bit limit (2 of 3 matched two different crashes)", () => {
  const b = Buffer.from(Array.from({ length: 72 }, (_, i) => (i * 37) % 251));
  const h = N.dhash(b);
  assert.equal(h.length, 16);
  assert.equal(N.hamming(h, h), 0);
  assert.equal(N.hamming("0000000000000000", "ffffffffffffffff"), 64);
  assert.equal(N.hamming("00", "0f"), 4);
  const a = { h: ["0000000000000000", "ffff000000000000", "00000000ffff0000"] };
  assert.equal(N.eyniVideo(a, { h: ["0000000000000001", "ffff000000000003", "00000000ffff0007"] }), 3, "təkrar yükləmə: 3 kadr yaxın");
  assert.equal(N.eyniVideo(a, { h: ["0000000000000001", "ffff000000000003", "123456789abcdef0"] }), 0, "3-dən 2-si bəs deyil (Lənkəran/Bakı qəzaları 1/9/17)");
});

test("nəzarətçi: rules on synthetic posts — weather twice a day, the same event within 3 h, the same title, Türkiye three times, six in an hour", () => {
  const hava = yoxla([post("h1", "2026-12-02T04:05:00Z", "Hava proqnozu, 2 dekabr: Bakıda buludlu, 5…9°"), post("h2", "2026-12-02T09:05:00Z", "Hava proqnozu, 2 dekabr: Bakıda buludlu, 5…9°")]);
  assert.deepEqual(hava.map(p => [p.qayda, p.blok?.tip, p.blok?.gun]), [["hava", "hava", "2026-12-02"]]);
  assert.equal(hava[0].blok.bitir, T("2026-12-02T20:00:00Z"), "Bakı gününün sonu");
  // Eyni hadisə: 2 güclü ad ortaq, yeni başlıqda köhnədə olmayan ad yoxdur.
  const iz = yoxla([post("a", "2026-12-02T10:00:00Z", ...GEMI1), post("b", "2026-12-02T10:15:00Z", ...GEMI2)]);
  assert.ok(iz.some(p => p.qayda === "iz" && p.blok?.tip === "iz"), JSON.stringify(iz));
  // #617 qaydası (24 saat): yeni inkişafsız ikinci post 4 saat sonra da pozuntudur; başlıqda yeni inkişaf («xilas edildi») 3 saatdan sonra — deyil.
  assert.ok(yoxla([post("a", "2026-12-02T06:00:00Z", ...GEMI1), post("b", "2026-12-02T10:20:00Z", ...GEMI2)]).some(p => p.qayda === "iz"));
  const xilas = ["Alya Beren gəmisinin heyəti xilas edildi", { govde: "İstanbulun Sarıyer rayonunda sahilə oturan Alya Beren gəmisinin heyəti xilas edilib." }];
  assert.ok(!yoxla([post("a", "2026-12-02T06:00:00Z", ...GEMI1), post("b", "2026-12-02T10:20:00Z", ...xilas)]).some(p => p.qayda === "iz"));
  assert.ok(yoxla([post("a", "2026-12-02T09:00:00Z", ...GEMI1), post("b", "2026-12-02T10:20:00Z", ...xilas)]).some(p => p.qayda === "iz"), "yeni inkişaf, amma 3 saat keçməyib");
  const tr = yoxla(["2026-12-02T05:00:00Z", "2026-12-02T08:00:00Z", "2026-12-02T11:00:00Z"].map((t, i) => post(`t${i}`, t, ["İstanbulda zəlzələ", "Ankarada yanğın", "İzmirdə daşqın"][i])));
  assert.deepEqual(tr.filter(p => p.qayda === "turkiye").map(p => [p.blok?.tip, p.postlar.length]), [["turkiye", 3]]);
  const saat = yoxla(Array.from({ length: 6 }, (_, i) => post(`s${i}`, new Date(NOW - (50 - i * 9) * 60e3).toISOString(), ["Metro", "Yanğın", "Futbol", "Neft", "Qar", "Məktəb"][i] + " xəbəri bu gün")));
  const tz = saat.filter(p => p.qayda === "tezlik");
  assert.equal(tz.length, 1);
  assert.equal(tz[0].blok.tip, "fasile");
  assert.equal(tz[0].blok.bitir, NOW / 1000 + 3600, "60 dəqiqəlik fasilə");
  // 5 video saatda — pozuntu deyil.
  assert.ok(!yoxla(Array.from({ length: 5 }, (_, i) => post(`s${i}`, new Date(NOW - (50 - i * 9) * 60e3).toISOString(), `${i} xəbəri`))).some(p => p.qayda === "tezlik"));
  // Köhnə partlayış (20 saat əvvəl) — xəbərdarlıq, blok yox.
  const kohne = yoxla(Array.from({ length: 6 }, (_, i) => post(`k${i}`, new Date(NOW - 20 * 3600e3 + i * 60e3).toISOString(), `${i} xəbəri`)));
  assert.equal(kohne.find(p => p.qayda === "tezlik").blok, null);
});

test("Facebook-da 31-ci Reels pozuntu deyil, saatlıq tezlik bütün videoları ayrıca sayır", () => {
  const v = (age, o = {}) => post("f" + age, new Date(NOW - age * 1000).toISOString(), "Xəbər " + age, { net: "facebook", reel: true, ...o });
  const fb = Array.from({ length: 30 }, (_, i) => v(i * 2400));
  const say = (...elave) => yoxla([...fb, ...elave]).filter(p => ["tezlik", "reels"].includes(p.qayda));
  assert.deepEqual(say(v(86400), v(5, { tip: "sekil" }), v(-1), v(30, { reel: false }), v(60, { reel: null })), []);
  assert.deepEqual(say(v(86399), v(60, { reel: false })), []);
  const ist = Array.from({length: 5}, (_, i) => v(10 + i, {net:"instagram"}));
  const adi = [v(60, {reel:false}), v(120, {reel:false}), v(180, {reel:false})];
  assert.deepEqual(say(...ist, ...adi), [], "dərc gecikməsinə görə hər hesabın beşinci videosunda fasilə yoxdur");
  const cox = say(...ist, ...adi, v(240, {reel:false}));
  assert.deepEqual(cox.map(p => [p.net, p.qayda, p.postlar.length, p.blok]), [["facebook", "tezlik", 6, null]]);
  assert.match(N.xeberdarliq(cox).metn, /ümumi fasilə yoxdur/);
  assert.deepEqual(N.bloklaraYaz({gorulen:{},bloklar:[]}, cox, NOW).bloklar, []);
  const yt = Array.from({length: 6}, (_, i) => v(i * 600, {net:"youtube"}));
  assert.deepEqual(say(...yt).map(p => [p.net, p.qayda, p.blok?.tip]), [["youtube", "tezlik", "fasile"]]);
});

test("nəzarətçi: the same video (frame hashes) is a full stop; a weather video is never compared by frames (it looks alike every day)", () => {
  const iz = { h: ["0123456789abcdef", "fedcba9876543210", "00ff00ff00ff00ff"] };
  const p = yoxla([post("v1", "2026-12-02T10:00:00Z", "Metroda qatar dayandı", { iz }), post("v2", "2026-12-02T12:00:00Z", "Qəzza sərhədində yeni hücum", { iz })]);
  assert.deepEqual(p.map(x => [x.qayda, x.blok?.tip, x.blok?.bitir]), [["video", "tam", null]]);
  const h = yoxla([post("h1", "2026-12-01T05:00:00Z", "Hava proqnozu, 2 dekabr: Bakıda buludlu, 5…9°", { iz }), post("h2", "2026-12-02T05:00:00Z", "Hava proqnozu, 2 dekabr: Bakıda buludlu, 5…9°", { iz })]);
  assert.equal(h.length, 0, JSON.stringify(h));
});

test("video-blok: weather and Türkiye blocks hold only that Baku day; an event block holds only matching candidates; full stop and pause hold everything", () => {
  const d = VB.normal({ bloklar: [
    { tip: "hava", gun: "2026-12-02", bitir: T("2026-12-02T20:00:00Z"), sebeb: "4 hava" },
    { tip: "turkiye", gun: "2026-12-02", bitir: T("2026-12-02T20:00:00Z"), sebeb: "3 Türkiyə" },
    { tip: "iz", bitir: NOW / 1000 + 3600, iz: { ad: ["sarıy", "alya", "beren"], b: ["sarıy"] }, sebeb: "gəmi" },
    { tip: "iz", bitir: NOW / 1000 + 3600, soz: VB.sozler("Bakıda güclü külək əsəcək sabah"), sebeb: "başlıq" }] });
  assert.match(VB.blokSebebi({ tur: "hava" }, d, NOW), /hava videosu bağlanıb/);
  assert.equal(VB.blokSebebi({ tur: "hava" }, d, Date.parse("2026-12-02T20:30:00Z")), "", "ertəsi Bakı günü");
  assert.match(VB.blokSebebi({ tur: "dunya", title: "x" }, d, NOW, { tr: true }), /Türkiyə videosu bağlanıb/);
  assert.equal(VB.blokSebebi({ tur: "dunya", title: "x" }, d, NOW, { tr: false }), "");
  assert.match(VB.blokSebebi({ tur: "xeber", title: "Gəmi" }, d, NOW, { iz: { ad: ["alya", "beren"], b: [] } }), /hadisə 24 saat bağlanıb/);
  assert.equal(VB.blokSebebi({ tur: "xeber", title: "Gəmi" }, d, NOW, { iz: { ad: ["alya", "beren", "kapit"], b: ["kapit"] } }), "", "yeni başlıqda köhnədə olmayan ad — başqa hadisə");
  assert.match(VB.blokSebebi({ tur: "xeber", title: "Bakıda sabah güclü külək əsəcək" }, d, NOW), /başlıq 24 saat bağlanıb/);
  assert.equal(VB.umumiBlok(d, NOW), "");
  const tam = VB.normal({ bloklar: [{ tip: "tam", bitir: null, sebeb: "eyni video" }] });
  assert.match(VB.blokSebebi({ tur: "xeber", title: "Hər hansı" }, tam, NOW), /tam, əl ilə açılana qədər/);
  const fasile = VB.normal({ bloklar: [{ tip: "fasile", bitir: NOW / 1000 + 1800, sebeb: "6 video" }] });
  assert.match(VB.umumiBlok(fasile, NOW), /fasilə, 30 dəqiqə/);
  assert.equal(VB.umumiBlok(fasile, NOW + 3600e3), "", "fasilə bitir");
});

test("nəzarətçi: new violations become blocks once; seen violations are not blocked again; the alert lists every post with its link", () => {
  const p = yoxla([post("h1", "2026-12-02T04:05:00Z", "Hava proqnozu, 2 dekabr: Bakıda buludlu, 5…9°"), post("h2", "2026-12-02T09:05:00Z", "Hava proqnozu, 2 dekabr: Bakıda buludlu, 5…9°")]);
  const d = N.bloklaraYaz(VB.bos(), p, NOW);
  assert.equal(d.bloklar.length, 1);
  assert.ok(d.gorulen["hava:instagram:2026-12-02"]);
  N.bloklaraYaz(d, p.map(x => ({ ...x, net: "facebook", acar: x.acar.replace("instagram", "facebook") })), NOW);
  assert.equal(d.bloklar.length, 1, "eyni günün hava bloku birdir");
  const x = N.xeberdarliq(p);
  assert.match(x.basliq, /^\[nəzarətçi\] 1 pozuntu: hava gündə birdən çox/);
  assert.match(x.metn, /08:05 «Hava proqnozu, 2 dekabr: Bakıda buludlu, 5…9°» https:\/\/www\.instagram\.com\/reel\/h1\//);
  assert.match(x.metn, /13:05 .*reel\/h2\//);
  assert.match(x.metn, /Postlar silinmir/);
});

// GitHub, Graph və Telegram-ın yerinə: dayan.json budaqda, issue siyahısı.
function saxtaGithub({ dayan = null, ig = [], fb = [], reels = fb, fbPosts = [] } = {}) {
  const st = { dayan, sha: dayan ? "s1" : "", issues: [], yazildi: [], telegram: [] };
  const cavab = (status, j) => ({ ok: status < 300, status, json: async () => j, text: async () => JSON.stringify(j) });
  const f = async (u, o = {}) => {
    if (/graph\.facebook\.com\/[^/]+\/\d+\?fields=access_token/.test(u)) return cavab(200, { access_token: "PT", instagram_business_account: { id: "17841" } });
    if (/\/17841\/media/.test(u)) return cavab(200, { data: ig });
    if (/\/video_reels/.test(u)) return cavab(200, { data: reels });
    if (/\/videos/.test(u)) return cavab(200, { data: fb });
    if (/\/posts\?/.test(u)) return cavab(200, { data: fbPosts });
    if (/contents\/dayan\.json\?ref=video-dayan/.test(u)) return st.dayan ? cavab(200, { content: Buffer.from(JSON.stringify(st.dayan)).toString("base64"), sha: st.sha }) : cavab(404, {});
    if (/git\/ref\/heads\/video-dayan/.test(u)) return st.dayan ? cavab(200, {}) : cavab(404, {});
    if (/\/git\/trees$/.test(u)) { st.yazildi.push(JSON.parse(JSON.parse(o.body).tree[0].content)); return cavab(201, { sha: "t" }); }
    if (/\/git\/commits$/.test(u)) return cavab(201, { sha: "c" });
    if (/\/git\/refs$/.test(u)) { st.dayan = st.yazildi.at(-1); st.sha = "s1"; return cavab(201, {}); }
    if (/contents\/dayan\.json$/.test(u) && o.method === "PUT") { const b = JSON.parse(o.body); st.dayan = JSON.parse(Buffer.from(b.content, "base64").toString()); st.yazildi.push(st.dayan); return cavab(200, {}); }
    if (/\/issues$/.test(u)) { st.issues.push(JSON.parse(o.body)); return cavab(201, { html_url: "https://github.com/8ulduz/8ulduz/issues/1" }); }
    if (/api\.telegram\.org/.test(u)) { st.telegram.push(JSON.parse(o.body)); return cavab(200, { ok: true }); }
    throw new Error(`gözlənilməz sorğu: ${u}`);
  };
  return { st, f };
}
const IG = (id, t, cap) => ({ id, caption: cap, timestamp: t, permalink: `https://www.instagram.com/reel/${id}/`, media_type: "VIDEO", media_url: `https://cdn/${id}.mp4` });
const ENV = { FB_PAGE_TOKEN: "tok", FB_PAGE_ID: "1470", GH_TOKEN: "gh", GITHUB_REPOSITORY: "8ulduz/8ulduz" };

test("nəzarətçi Bakı vaxtı 09:02-də 08:29 və 08:31 videolarını sayır, Facebook-da eyni Reels-i iki dəfə saymır", async () => {
  const now = Date.parse("2026-12-15T09:02:13+04:00");
  const vaxtlar = ["2026-12-15T04:31:13+0000", "2026-12-15T04:29:38+0000", "2026-12-15T04:02:13+0000"];
  const ig = vaxtlar.map((t, i) => IG(String(i), t, "Xəbər " + i));
  const fb = vaxtlar.map((t, i) => ({ id: String(i), created_time: t }));
  const kohne = Array.from({ length: 55 }, (_, i) => ({ id: String(i + 10), created_time: "2026-12-14T23:30:00+0000" }));
  const g = saxtaGithub({ ig, fb }), hamisi = [...fb, ...kohne];
  const f = async url => {
    if (/\/videos\?/.test(url)) {
      const son = url.endsWith("?after=50");
      return { status: 200, json: async () => son ? { data: hamisi.slice(50) }
        : { data: hamisi.slice(0, 50), paging: { next: "https://graph.facebook.com/1470/videos?after=50" } } };
    }
    return g.f(url);
  };
  const { postlar, saylar, xetalar } = await N.oxu(ENV, { f, now, log: () => {} });
  assert.deepEqual(xetalar, []);
  assert.deepEqual(N.videoSaylari(postlar, saylar, now), [
    "instagram son 60 dəq 2, Bakı günü 3, son 24 saat 3",
    "facebook son 60 dəq 2, Bakı günü 58, son 24 saat 58"
  ]);
});

test("nəzarətçi: one run — reads the platforms, writes the block to the video-dayan branch, opens a «[nəzarətçi]» issue; the next run does not repeat it; ac=true clears", async () => {
  const ig = [IG("h2", "2026-12-02T09:05:00+0000", "Hava proqnozu, 2 dekabr: Bakıda buludlu, 5…9°\n\n#hava"), IG("h1", "2026-12-02T04:05:00+0000", "Hava proqnozu, 2 dekabr: Bakıda buludlu, 5…9°\n\n#hava")];
  const g = saxtaGithub({ ig, dayan: { qv: N.QAYDA_V, bloklar: [], gorulen: {} } }), logs = [];   // qaydanın cari versiyası artıq yazılıb
  const r = await N.isle({ env: ENV, f: g.f, now: NOW, log: s => logs.push(s), iz: () => null, bilinen: {} });
  assert.equal(r.yeni.length, 1, logs.join("\n"));
  assert.equal(g.st.issues.length, 1);
  assert.match(g.st.issues[0].title, /^\[nəzarətçi\] 1 pozuntu: hava gündə birdən çox/);
  assert.equal(g.st.dayan.bloklar[0].tip, "hava");
  assert.ok(logs.some(s => /Telegram xəbərdarlığı getmədi/.test(s)), "SAHIB_TELEGRAM yoxdur — issue qalır");
  const r2 = await N.isle({ env: ENV, f: g.f, now: NOW + 15 * 60e3, log: () => {}, iz: () => null, bilinen: {} });
  assert.equal(r2.yeni.length, 0);
  assert.equal(g.st.issues.length, 1, "ikinci dəfə xəbərdarlıq yoxdur");
  const r3 = await N.isle({ env: { ...ENV, NEZARET_AC: "1", SAHIB_TELEGRAM: "5", TELEGRAM_BOT_TOKEN: "b" }, f: g.f, now: NOW + 30 * 60e3, log: () => {}, iz: () => null, bilinen: {} });
  assert.equal(VB.aktiv(g.st.dayan, NOW + 30 * 60e3).length, 0, "ac=true bütün blokları silir");
  assert.equal(r3.yeni.length, 0);
  assert.equal(g.st.telegram.length, 0);
});

// --- Real postlar (tests/fixtures/nezaret-postlar.json) ------------------------------------------------------------------------------
// Instagram və Facebook-un 25.11–03.12 video və şəkilli postları (iş 47036480069/47037583410) + sahibin sildiyi nüsxələr (silinib: true, iş
// jurnalından): 02.12 20:47–20:56 (Bakı) hava videosu Instagram-a 8, Facebook-a 4 dəfə getdi; Sarıyer gəmisi Instagram-a 3 dəfə (16:07, 16:14,
// 16:22); Paşinyan — video (15:47) və iki şəkilli post (21:42, 01:01).
const FX = JSON.parse(fs.readFileSync(path.join(__dirname, "fixtures", "nezaret-postlar.json"), "utf8"));
const GOZLENEN = JSON.parse(fs.readFileSync(path.join(__dirname, "fixtures", "nezaret-gozlenen.json"), "utf8"));
const REAL = N.novler(FX.postlar.map(p => ({ ...p })));
const REAL_POZ = N.pozuntular(REAL, Date.parse(FX.alindi));
const tap = re => REAL.find(p => re.test(p.basliq));
const cut = (a, b) => REAL_POZ.find(p => p.qayda === "iz" && p.postlar.some(x => x.id === a.id) && p.postlar.some(x => x.id === b.id));

test("nəzarətçi (real): the 02.12 incidents are caught — 8+4 weather copies, the weather burst, the three Sarıyer ship videos and the three Paşinyan posts (video, two image posts)", () => {
  const hava = REAL_POZ.filter(p => p.qayda === "hava");
  // Məlumat 03.12 səhəri toplanıb: 02.12 Bakı günü bitib — xəbərdarlıq var, blok yoxdur (gün bloku yalnız həmin günə aiddir).
  assert.deepEqual(hava.map(p => [p.acar, p.postlar.length, p.blok]).sort(), [["hava:facebook:2026-12-02", 4, null], ["hava:instagram:2026-12-02", 8, null]]);
  assert.match(N.xeberdarliq(hava).metn, /https:\/\/www\.instagram\.com\/reel\/DgdCKG8hycz\//);
  assert.deepEqual(REAL_POZ.filter(p => p.qayda === "tezlik").map(p => [p.net, p.postlar.length]), [["instagram", 6]], "tezlik yalnız videoları sayır");
  const gemi = ["18053472644629231", "18107461523570270", "18067272830551554"];   // DgchFCcwzAD, Dgch5nrh_2M, Dgci0PdzlDV
  const iz = REAL_POZ.filter(p => p.qayda === "iz" && p.postlar.every(x => gemi.includes(x.id)));
  assert.equal(iz.length, 3, "üç gəmi videosunun hər cütü");
  assert.ok(iz.every(p => p.blok?.iz.ad.includes("beren")));
  // Paşinyan: Facebook-da video və iki şəkilli post — üç cüt; Instagram-da video (sahib sildi).
  const [v, s1, s2] = [/^Nikol Paşinyan Rusiyaya səfər edib$/, /^Putin Paşinyana bunu təklif etdi$/, /^Putin və Paşinyan Kremldə/].map(re => REAL.find(p => p.net === "facebook" && re.test(p.basliq)));
  assert.ok(v && !v.sekil && s1?.sekil && s2?.sekil);
  for (const [a, b] of [[v, s1], [v, s2], [s1, s2]]) assert.ok(cut(a, b), `${a.basliq} → ${b.basliq}`);
  assert.match(cut(v, s1).sebeb, /^eyni hadisə 356 dəqiqə arayla \(ortaq adlar: paşin, nikol\); yeni inkişaf yoxdur$/);
  assert.ok(REAL.some(p => p.net === "instagram" && p.silinib && p.basliq === "Nikol Paşinyan Rusiyaya səfər edib"));
});

test("nəzarətçi (real): 8 days of real posts — every flag is on the reviewed list (tests/fixtures/nezaret-gozlenen.json: all real repeats, made before the rule existed) and the false merges found on the way do not come back", () => {
  const indi = REAL_POZ.map(p => p.acar).sort(), siyahi = GOZLENEN.acarlar.map(x => x.acar).sort();
  assert.deepEqual(indi.filter(k => !siyahi.includes(k)), [], "yeni işarə — nəzərdən keçirilməyib (yanlış həyəcan ola bilər)");
  assert.deepEqual(siyahi.filter(k => !indi.includes(k)), [], "siyahıdakı işarə artıq tutulmur");
  // Yolda tapılan yanlış birləşmələr: hər biri ayrı hadisədir.
  const ayri = [
    [/^Bakı-Qazax yolunda dəhşətli qəza - Ölənlər var/, /^Küveytdə strateji obyektə hücum edildi - Ölənlər var/],   // tiredən sonra cümlə başı
    [/^Azərbaycan Prezidentinin ABŞ-a səfəri Britaniya/, /^İran kəşfiyyatına yardım edən iki nəfəri Britaniya/],     // ölkə adı adam deyil
    [/^İslam Rzayevin/, /^Küləkli hava şəraiti ilə bağlı sarı xəbərdarlıq/],                                          // mətnin dərinliyindəki rayonlar
    [/^Nazir Anar Əliyev Naxçıvanda/, /^Sabah bu rayonda işıq olmayacaq/],                                              // Naxçıvan Muxtar Respublikası
    [/^Donald Tramp İlham Əliyevin ingilis dilini/, /^Hər ilməyə təkrar-təkrar baxırdıq/]];                            // eyni adam, başqa xəbər — ad zənciri yox
  for (const [x, y] of ayri) {
    const a = tap(x), b = tap(y);
    if (!a || !b) continue;   // pəncərədən çıxıbsa
    assert.ok(!REAL_POZ.some(p => p.postlar.some(q => q.id === a.id) && p.postlar.some(q => q.id === b.id)), `${a.basliq} ≠ ${b.basliq}`);
  }
  assert.ok(!REAL_POZ.some(p => p.postlar.some(q => /^(Səhər|Axşam) icmalı/.test(q.basliq))), "günün icmalı hadisə deyil");
  // Kadr izi heç nə tutmur; tezlik, hava, Türkiyə yalnız videodur.
  assert.equal(REAL_POZ.filter(p => p.qayda === "video").length, 0);
  assert.ok(REAL_POZ.filter(p => ["tezlik", "hava", "turkiye"].includes(p.qayda)).every(p => p.postlar.every(x => !x.sekil)));
});

test("nəzarətçi (real): frame hashes — no two different Instagram videos of the 8 days match (nearest pair 12/12/16 bits, limit 8), weather is never compared", () => {
  const ig = REAL.filter(p => p.net === "instagram" && p.iz && !p.hava);
  assert.ok(ig.length >= 200, `${ig.length}`);
  let en = 64;
  for (let i = 0; i < ig.length; i++) for (let k = i + 1; k < ig.length; k++) {
    assert.equal(N.eyniVideo(ig[i].iz, ig[k].iz), 0, `${ig[i].link} ${ig[k].link}`);
    en = Math.min(en, Math.max(...ig[k].iz.h.map(h => Math.min(...ig[i].iz.h.map(y => N.hamming(h, y))))));
  }
  assert.ok(en >= 2 * N.HEDD.hashBit, `ən yaxın fərqli cüt ${en} bit`);
  assert.ok(REAL.filter(p => p.hava && p.iz).length >= 5);
});

test("nəzarətçi (real): the first run of the new rules (v2) writes what is already in the window as «seen» and keeps its blocks — no issue, no e-mail for old news; the next new violation alerts; dry mode writes nothing", async () => {
  const now = Date.parse("2026-12-03T04:00:00Z");
  const qalan = FX.postlar.filter(p => !p.silinib && p.t >= now / 1000 - 86400 && p.t <= now / 1000);
  const ig = qalan.filter(p => p.net === "instagram").map(p => ({ id: p.id, caption: p.metn, timestamp: new Date(p.t * 1000).toISOString(), permalink: p.link, media_type: p.tip === "sekil" ? "IMAGE" : "VIDEO", media_url: `https://cdn/${p.id}` })).reverse();
  const fb = qalan.filter(p => p.net === "facebook" && p.tip !== "sekil").map(p => ({ id: p.id, description: p.metn, created_time: new Date(p.t * 1000).toISOString(), permalink_url: p.link })).reverse();
  const fbPosts = qalan.filter(p => p.net === "facebook" && p.tip === "sekil").map(p => ({ id: p.id, message: p.metn, created_time: new Date(p.t * 1000).toISOString(), permalink_url: p.link, status_type: "shared_story" })).reverse();
  const kes = Object.fromEntries(qalan.filter(p => p.iz).map(p => [p.id, p.iz]));
  // Quru rejim: heç nə yazılmır.
  const q = saxtaGithub({ ig, fb, fbPosts });
  const rq = await N.isle({ env: { ...ENV, NEZARET_QURU: "1" }, f: q.f, now, log: () => {}, kes: { ...kes }, iz: () => null });
  assert.equal(q.st.yazildi.length + q.st.issues.length, 0);
  assert.ok(rq.poz.length >= 5, `${rq.poz.length}`);
  // Əvvəlki versiya (v1, gəmi bloku ilə) → v2-nin ilk işi: issue yoxdur, hamısı görülmüş, bloklar qalır (gəmi, Paşinyan).
  const g = saxtaGithub({ ig, fb, fbPosts, dayan: { bloklar: [], gorulen: { "iz:instagram:18053472644629231:18107461523570270": now / 1000 - 3600 } } }), logs = [];
  const r = await N.isle({ env: ENV, f: g.f, now, log: s => logs.push(s), kes: { ...kes }, iz: () => null });
  assert.equal(r.yeni.length, 0, logs.join("\n"));
  assert.equal(g.st.issues.length, 0, "köhnə xəbər üçün e-poçt yoxdur");
  assert.equal(g.st.dayan.qv, N.QAYDA_V);
  assert.ok(logs.some(s => /məlum pozuntu \(qayda v2-dən əvvəl\) — xəbərdarlıq yoxdur, blok qalır: facebook: eyni hadisə .*paşin/.test(s)), logs.join("\n"));
  const pas = VTK.hadiseIzi({ title: "Paşinyan Kremldə Putinlə ikinci dəfə görüşdü", text: "Ermənistanın Baş naziri Nikol Paşinyan Moskvada Vladimir Putinlə yenidən görüşüb." });
  assert.match(VB.blokSebebi({ tur: "xeber", title: "x" }, g.st.dayan, now, { iz: pas }), /hadisə 24 saat bağlanıb/, "Paşinyanın növbəti videosu 24 saat bağlıdır");
  // İkinci iş: təkrar yoxdur; yeni pozuntu isə issue açır.
  const r2 = await N.isle({ env: ENV, f: g.f, now: now + 15 * 60e3, log: () => {}, kes: { ...kes }, iz: () => null });
  assert.equal(r2.yeni.length, 0);
  const tel = qalan.find(p => p.net === "instagram" && /Telegram/.test(p.metn));
  ig.unshift({ ...ig.find(x => x.id === tel.id), id: "999", timestamp: new Date(now + 10 * 60e3).toISOString(), permalink: "https://www.instagram.com/reel/YENI/" });
  const r3 = await N.isle({ env: ENV, f: g.f, now: now + 20 * 60e3, log: () => {}, kes: { ...kes }, iz: () => null });
  assert.ok(r3.yeni.length >= 1);
  assert.equal(g.st.issues.length, 1);
  assert.match(g.st.issues[0].body, /reel\/YENI\//);
});

test("nəzarətçi: the switch NEZARET is read as (vars.NEZARET || '1') — an unset variable equals '0' in Actions expressions and the job would always be skipped (PR run 46962776775)", () => {
  for (const f of ["paylasim-nezaret.yml", "watchdog.yml"]) {
    const wf = fs.readFileSync(path.join(__dirname, "..", ".github", "workflows", f), "utf8");
    assert.match(wf, /\(vars\.NEZARET \|\| '1'\) != '0'/, f);
    assert.doesNotMatch(wf, /[^(]vars\.NEZARET != /, f);
  }
});

// Hesabatlar (blok yox; docs/sahib-video-qaydalari.md №17, №18, №20): saat üzrə Azərbaycan/dünya və şəbəkələr arası boşluq.
test("nəzarətçi: Instagram videos per Baku hour and missing YouTube copies, no Facebook parity requirement", () => {
  const now = Date.parse("2026-12-03T10:00:00Z");   // Bakı 14:00
  const v = (net, id, t, basliq, o = {}) => ({ net, id, t: Math.floor(Date.parse(t) / 1000), metn: `${basliq}\n\nMətn.`, basliq, link: `https://x/${net}/${id}`, ...o });
  const ps = N.novler([
    v("instagram", "1", "2026-12-03T05:05:00Z", "Lənkəranda yol qəzası olub"), v("instagram", "2", "2026-12-03T05:20:00Z", "Kiyevə dron hücumu edilib"),
    v("instagram", "3", "2026-12-03T05:40:00Z", "Tokioda zəlzələ olub"), v("instagram", "4", "2026-12-03T06:10:00Z", "Bakıda metro stansiyası bağlanıb"),
    v("instagram", "5", "2026-12-03T09:30:00Z", "Qusarda qar yağıb"), v("instagram", "6", "2026-12-03T05:50:00Z", "Bakıda yeni park açılıb", { tip: "sekil" }),
    v("facebook", "f1", "2026-12-03T05:06:00Z", "Lənkəranda yol qəzası olub"), v("youtube", "y1", "2026-12-03T05:21:00Z", "Kiyevə dron hücumu edilib")]);
  const h = N.saatHesabati(ps, now);
  assert.deepEqual(h.list.map(x => [x.saat, x.cem, x.az, x.dunya]), [["2026-12-03 09:00", 3, 1, 2], ["2026-12-03 10:00", 1, 1, 0], ["2026-12-03 13:00", 1, 1, 0]], "şəkilli post sayılmır");
  assert.deepEqual([h.azSaat, h.coxSaat, h.dunyaCox, h.azAz], [2, 0, 1, 3]);
  const b = N.bosluqHesabati(ps, now);
  assert.deepEqual(b.map(x => [x.id, x.yox]), [["1", ["youtube"]], ["3", ["youtube"]], ["4", ["youtube"]]], "3 saatdan təzə video (5) hələ gözlənilir");
  assert.deepEqual(N.bosluqHesabati(ps, now, { oxundu: { facebook: {} } }), []);
  assert.ok(N.azMi({ basliq: "Şəkinin kəndini su basdı", govde: "" }) && !N.azMi({ basliq: "Paşinyan Rusiyaya səfər edib", govde: "" }));
});

test("Hər hesabın ayrıca saatlıq hədəfi 3–4-dür, yerli 60%-ə hava da daxildir", () => {
  const now = Date.parse("2026-12-15T06:00:00Z");
  const list = ["facebook", "instagram"].flatMap(net => Array.from({length:30},(_,i)=>({net, t:now/1000-(i+1)*1200,
    basliq:i%10<6 && i!==0?"Gəncədə sərgi açıldı":"Roma", hava:i===0})));
  list.push({...list[0],tip:"sekil"},{...list[29],t:list[29].t-1},{...list[0],t:now/1000+1},{...list[0],t:now/1000-86400});
  const fb = N.facebookHesabati(list,now), ig = N.saatHesabati(list,now,{tam:true});
  for (const h of [fb, ig]) {
    assert.deepEqual(h.saatda, [3,4]);
    assert.deepEqual([h.gun,h.cem,h.az,h.diger], ["2026-12-15",30,18,12]);
    assert.deepEqual(h.list.at(-1), { saat:"2026-12-15 09:00", cem:3, az:3, dunya:0 });
  }
  assert.deepEqual([fb.son24,ig.son24],[31,30]);
  list.push({...list[0]},{...list[1]});
  assert.equal(N.facebookHesabati(list,now).coxSaat,1);
  assert.equal(N.saatHesabati(list,now,{tam:true}).coxSaat,0);
  assert.equal(N.facebookHesabati(list,Date.parse("2026-12-15T20:00:00Z")).cem,0);
});

test("43 Reels xəbərdarlıq yaratmır, Facebook-da sonrakı 150 dəqiqəlik fasilə yenə görünür", async () => {
  const fb = Array.from({length:45}, (_,i) => ({id:"f"+i, title:"Video "+i, length:i<43?90:91, created_time:new Date(NOW - (150+i*20)*60e3).toISOString()}));
  const ig = [IG("i", new Date(NOW - 5*60e3).toISOString(), "Bakıda yeni park açılıb")];
  const reels = fb.slice(0,44).map(({length,...v})=>v);
  const g = saxtaGithub({ig, fb, reels}), logs = [];
  const r = await N.isle({env:{...ENV, NEZARET_QURU:"1"}, f:g.f, now:NOW, log:s=>logs.push(s), iz:()=>null});
  assert.deepEqual([r.facebookH.cem,r.facebookH.reels24,r.facebookH.namelum24], [45,43,0]);
  assert.deepEqual(r.poz,[]);
  for (const ad of ["Facebook","Instagram"]) assert.ok(logs.some(s=>s.includes(ad+" — saatlıq hədəf 3–4 video, yerli pay 60% (hava daxil)")));
  assert.match(logs.join("\n"), /Facebook — .*Bakı günü 2026-12-02, video 45.*Son 24 saatda 45 video.*Reels 43 \(son 24 saat\)/);
  assert.match(logs.join("\n"), /::warning::nəzarətçi: facebook — 150 dəqiqədir video yoxdur/);
  assert.equal(r.vf.problem,false);
  const vf = N.videoFasile(r.postlar.filter(p=>p.net==="facebook"),[],NOW);
  assert.equal(vf.problem,true);
  assert.match(N.videoFasileMetn(vf), /^Instagram və Facebook-a 150 dəqiqədir/);
  assert.equal(N.videoFasile(r.postlar,["instagram: xəta"],NOW).qerar,"instagram oxunmadı");
  const midnight = Date.parse("2026-12-02T20:00:00Z");
  assert.equal(N.facebookHesabati(r.postlar,midnight).cem,0);
  assert.equal(N.facebookHesabati(r.postlar,midnight).reels24,43,"Bakı günü dəyişsə də son 24 saatın statistikası qalır");
});

test("Reels siyahısı oxunmadıqda yalnız təsdiqlənən keçidlər sayılır, naməlum növ ayrıca göstərilir", async () => {
  const fb = ["/reel/1/", "/videos/2/", "/reel/3/"].map((permalink_url,i) => ({
    id:String(i), permalink_url, created_time:new Date(NOW-300e3).toISOString(), length:[90,55,99][i]
  }));
  const g = saxtaGithub({fb});
  const f = async url => {
    if (/\/video_reels/.test(url)) return {status:400,json:async()=>({error:{message:"unavailable"}})};
    return g.f(url);
  };
  const rows = await N.facebook(ENV, f, NOW/1000-86400, {token:"test"});
  assert.deepEqual(rows.map(p=>p.reel),[true,null,false]);
  const h = N.facebookHesabati(rows,NOW);
  assert.deepEqual([h.son24,h.reels24,h.namelum24],[3,1,1]);
});

test("Meta tezliyi yalnız müvafiq şəbəkənin dəqiq dərc qəbzini ayırır, təkrarı yoxlamağa davam edir", () => {
  for (const net of ["instagram", "facebook"]) {
    const ps = N.novler(Array.from({length:12}, (_,i) =>
      post(String(100+i), new Date(NOW-i*250000).toISOString(), i<2 ? "Abşeronda dəniz sahilində festival keçirildi" : "Xəbər "+i, {net})));
    const q = ps.slice(0,6).map((p,i) => ({pay:"sahib", botTesdiq:i<4, nets:[net], metaId:{[net]:p.id}, vaxt:{[net]:p.t*1000}}));
    const yox = (p,r) => N.pozuntular(p,NOW,N.HEDD,r);
    const tez = (p,r) => yox(p,r).filter(x=>x.qayda==="tezlik");
    const alti = ps.slice(0,6);
    assert.equal(tez(alti,[]).length,1);
    assert.equal(tez(alti,q).length,0);
    const yerli=q.map(r=>({...r,pay:"az",botTesdiq:false,yerliXeber:true}));
    assert.equal(tez(alti,yerli).length,0);
    assert.ok(yox(alti,yerli).some(x=>x.qayda==="basliq" || x.qayda==="iz"));
    for (const p of [{metaId:{}},{nets:[]},{vaxt:{}},{pay:"diger"},{yerliXeber:false}])
      assert.equal(tez(alti,[{...yerli[0],...p}]).length,1);
    assert.ok(yox(alti,q).some(x=>x.qayda==="basliq" || x.qayda==="iz"));
    assert.equal(tez(alti,[{...q[0],nets:[]}]).length,1);
    assert.equal(tez(alti,[{...q[0],vaxt:{}}]).length,1);
    assert.equal(tez(alti,[{...q[0],metaId:{[net]:"999"},title:ps[0].basliq}]).length,1);
    assert.equal(tez(alti,[{...q[0],pay:"az",botTesdiq:false}]).length,1);
    assert.equal(tez(alti,[{...q[0],pay:"az",botTesdiq:false,proqnoz:"2026-12-03"}]).length,0);
    assert.equal(tez(alti.map(p=>({...p,net:net==="instagram"?"facebook":"instagram"})),q).length,1);
    assert.deepEqual(tez(ps,q)[0].postlar.map(p=>p.id).sort(), ps.slice(6).map(p=>p.id));
  }
});

test("Dərc nömrələri paralel qəbzlərdə, 80-ci qeyddən sonra və nəzarətçinin oxusunda qorunur",async () => {
  const H = require("../.github/scripts/v2/hal.cjs");
  const state=H.bos(), env={GITHUB_ACTIONS:"true",GITHUB_REPOSITORY:"8ulduz/8ulduz",GH_TOKEN:"test"};
  const p={id:"n1",t:NOW/1000,pay:"sahib",nets:[]};
  state.posted.push(p);
  const fb=structuredClone(state);
  await H.qebz(state,p,{})("instagram","18050094461831289");
  await H.qebz(fb,p,{})("facebook","84792510101110012");
  H.birlesdir(state,fb);
  assert.deepEqual(p.metaId,{instagram:"18050094461831289",facebook:"84792510101110012"});
  for(let i=0;i<80;i++) state.posted.push({id:"x"+i,t:p.t+i,nets:[]});
  let content=Buffer.from(JSON.stringify({posted:[]})).toString("base64");
  const f=async (url,opt)=>{
    if (opt.method==="PUT") content=JSON.parse(opt.body).content;
    return content ? {ok:true,json:async()=>({content,sha:"test"})} : {status:404};
  };
  await H.qebz(state,state.posted.at(-1),{...env,GITHUB_TOKEN:"test"},f)("instagram","https://invalid.example/secret");
  const z=await N.metaQebzleri(env,f,()=>{});
  assert.equal(z.length,81);
  assert.deepEqual(z[0].metaId,p.metaId);
  assert.equal(z.at(-1).metaId,undefined);
  assert.deepEqual(await N.metaQebzleri(env,async()=>({status:403}),()=>{}),[]);
});
