// Paylaşım nəzarətçisi (.github/scripts/paylasim-nezaret.cjs) və onun blokları (.github/scripts/video-blok.cjs).
// Həddlər real postlarla bərkidilir (tests/fixtures/nezaret-postlar.json — Instagram və Facebook-un 8 günlük video postları, kadr izi ilə):
// 2026-12-02-nin 4 hava videosu və 2 gəmi videosu tutulur, qalan günlər təmiz keçir (yanlış həyəcan yoxdur).
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs"), path = require("path"), os = require("os");
const N = require("../.github/scripts/paylasim-nezaret.cjs");
const VB = require("../.github/scripts/video-blok.cjs");
const SV = require("../.github/scripts/sosial-video.cjs");

const T = s => Math.floor(Date.parse(s) / 1000);
const NOW = Date.parse("2026-12-02T16:00:00Z");   // Bakı 20:00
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
  // 3 saatdan sonra eyni ad — iz qaydası deyil.
  assert.ok(!yoxla([post("a", "2026-12-02T06:00:00Z", ...GEMI1), post("b", "2026-12-02T10:20:00Z", ...GEMI2)]).some(p => p.qayda === "iz"));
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
function saxtaGithub({ dayan = null, ig = [], fb = [] } = {}) {
  const st = { dayan, sha: dayan ? "s1" : "", issues: [], yazildi: [], telegram: [] };
  const cavab = (status, j) => ({ ok: status < 300, status, json: async () => j, text: async () => JSON.stringify(j) });
  const f = async (u, o = {}) => {
    if (/graph\.facebook\.com\/[^/]+\/\d+\?fields=access_token/.test(u)) return cavab(200, { access_token: "PT", instagram_business_account: { id: "17841" } });
    if (/\/17841\/media/.test(u)) return cavab(200, { data: ig });
    if (/\/video_reels|\/videos/.test(u)) return cavab(200, { data: fb });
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

test("nəzarətçi: one run — reads the platforms, writes the block to the video-dayan branch, opens a «[nəzarətçi]» issue; the next run does not repeat it; ac=true clears", async () => {
  const ig = [IG("h2", "2026-12-02T09:05:00+0000", "Hava proqnozu, 2 dekabr: Bakıda buludlu, 5…9°\n\n#hava"), IG("h1", "2026-12-02T04:05:00+0000", "Hava proqnozu, 2 dekabr: Bakıda buludlu, 5…9°\n\n#hava")];
  const g = saxtaGithub({ ig }), logs = [];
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

test("sosial-video: a blocked video is not posted to any network and the step writes «blok=1» for TikTok/YouTube; previews and PRs do not read blocks", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "blok-"));
  fs.writeFileSync(path.join(dir, "xeber.json"), JSON.stringify({ id: "b".repeat(16), title: "Hava proqnozu, 2 dekabr: Bakıda buludlu, 5…9°", text: "Külək.", link: "https://8ulduz.az/", tur: "hava" }));
  fs.writeFileSync(path.join(dir, "video.mp4"), "v");
  const d = VB.normal({ bloklar: [{ tip: "hava", gun: VB.bakuGun(NOW), bitir: VB.bakuGunSonu(NOW), sebeb: "4 hava" }] });
  const sorgu = [], f = async u => { sorgu.push(u); throw new Error("şəbəkəyə getməməli idi"); }, logs = [];
  const env = { FB_PAGE_TOKEN: "t", FB_PAGE_ID: "1", VIDEO_BLOK: "1", VIDEO_PAYLAS: "1", GITHUB_EVENT_NAME: "workflow_dispatch" };
  const r = await SV.paylas({ dir, env, now: NOW, state: SV.readState("/yoxdur", NOW), fetch: f, log: s => logs.push(s), blokOxu: async () => d });
  assert.match(r.blok, /hava videosu bağlanıb/);
  assert.deepEqual(r.posted, []);
  assert.equal(sorgu.length, 0);
  let oxundu = 0;
  await SV.paylas({ dir, env: { ...env, GITHUB_EVENT_NAME: "pull_request", INSTAGRAM: "0", VIDEO_FACEBOOK: "0" }, now: NOW, state: SV.readState("/yoxdur", NOW), fetch: f, log: () => {}, blokOxu: async () => { oxundu++; return d; } });
  await SV.paylas({ dir, env: { ...env, VIDEO_PAYLAS: "0", INSTAGRAM: "0", VIDEO_FACEBOOK: "0" }, now: NOW, state: SV.readState("/yoxdur", NOW), fetch: f, log: () => {}, blokOxu: async () => { oxundu++; return d; } });
  assert.equal(oxundu, 0);
  const wf = fs.readFileSync(path.join(__dirname, "..", ".github", "workflows", "sosial-video.yml"), "utf8");
  assert.equal((wf.match(/needs\.video\.outputs\.blok != '1'/g) || []).length, 2, "TikTok və YouTube bloklanan videonu götürmür");
  assert.match(wf, /blok: \$\{\{ steps\.paylas\.outputs\.blok \}\}/);
  assert.match(wf, /\.github\/scripts\/video-blok\.cjs/, "seyrək checkout");
});

test("sosial-video: a full stop selects nothing (the selection is not even started)", async () => {
  const tam = VB.normal({ bloklar: [{ tip: "tam", bitir: null, sebeb: "eyni video" }] }), logs = [];
  let secildi = 0;
  const args = { env: { VIDEO_BLOK: "1", VIDEO_PAYLAS: "1", GITHUB_EVENT_NAME: "schedule" }, now: NOW, state: SV.readState("/yoxdur", NOW), articles: [], dir: os.tmpdir(),
    blokOxu: async () => tam, log: s => logs.push(s) };
  const x = await SV.ortukluSec(args, { log: s => { logs.push(s); secildi++; } });
  assert.equal(x, null);
  assert.ok(logs.some(s => /nəzarətçi paylaşımı dayandırıb \(tam, əl ilə açılana qədər\).*heç nə seçilmir/.test(s)), logs.join("\n"));
});

// --- Real postlar (tests/fixtures/nezaret-postlar.json) ------------------------------------------------------------------------------
// Instagram və Facebook-un 24.11–02.12 video postları (iş 46953286215) + sahibin sildiyi nüsxələr (silinib: true, iş jurnalından):
// 02.12 20:47–20:56 (Bakı) hava videosu Instagram-a 8, Facebook-a 4 dəfə getdi; Sarıyer gəmisi Instagram-a 3 dəfə (16:07, 16:14, 16:22).
const FX = JSON.parse(fs.readFileSync(path.join(__dirname, "fixtures", "nezaret-postlar.json"), "utf8"));
const REAL = N.novler(FX.postlar.map(p => ({ ...p })));
const REAL_POZ = N.pozuntular(REAL, Date.parse(FX.alindi));
const ids = p => p.postlar.map(x => x.id).sort().join(",");
// Qaydaların qüvvəyə mindiyi an: Türkiyə payı #556 (01.12 14:22 Bakı — ilk tam Bakı günü 02.12), hadisə izi #617 (02.12 16:48 Bakı).
const QAYDA_BASI = { turkiye: T("2026-12-01T20:00:00Z"), iz: T("2026-12-02T12:48:03Z") };

test("nəzarətçi (real): the 02.12 incidents are caught — 8+4 weather copies, the three Sarıyer ship videos, the weather burst", () => {
  const hava = REAL_POZ.filter(p => p.qayda === "hava");
  assert.deepEqual(hava.map(p => [p.net, p.postlar.length, p.blok?.tip, p.blok?.gun]).sort(), [["facebook", 4, "hava", "2026-12-02"], ["instagram", 8, "hava", "2026-12-02"]]);
  const gemi = ["18053472644629231", "18107461523570270", "18067272830551554"];   // DgchFCcwzAD, Dgch5nrh_2M, Dgci0PdzlDV
  const iz = REAL_POZ.filter(p => p.qayda === "iz" && p.postlar.every(x => gemi.includes(x.id)));
  assert.equal(iz.length, 3, "üç gəmi videosunun hər cütü");
  assert.ok(iz.every(p => p.blok?.tip === "iz" && p.blok.iz.ad.includes("beren")));
  const tz = REAL_POZ.filter(p => p.qayda === "tezlik");
  assert.deepEqual(tz.map(p => [p.net, p.postlar.length]), [["instagram", 6]]);
  assert.match(N.xeberdarliq(hava).metn, /https:\/\/www\.instagram\.com\/reel\/DgdCKG8hycz\//);
});

test("nəzarətçi (real): 8 days of real posts — no false alarm: every other flag is a real repeat made before its rule existed; after the rules only the 02.12 incidents", () => {
  const gozlenen = new Set([
    // Türkiyə payından əvvəl (#556): Instagram 26.11–01.12, Facebook 26.11–29.11 və 01.12 — 3–6 Türkiyə videosu (hamısı Türkiyə xəbəridir).
    ...["2026-11-26", "2026-11-27", "2026-11-28", "2026-11-29", "2026-11-30", "2026-12-01"].map(g => `turkiye:instagram:${g}`),
    ...["2026-11-26", "2026-11-27", "2026-11-28", "2026-11-29", "2026-12-01"].map(g => `turkiye:facebook:${g}`),
    // Hadisə izindən əvvəl (#617): Tramp — Əliyevin Vaşinqton səfəri (01.12 21:00 və 22:36), Vens görüşü (02.12 08:05 və 10:03).
    "iz:instagram:18151913092590244:18132730537908388", "iz:instagram:18027300566947387:18131607466860745", "iz:facebook:1470033155226565:1501516748551906",
    // 02.12-nin hadisələri (reqressiya).
    "hava:instagram:2026-12-02", "hava:facebook:2026-12-02",
    "iz:instagram:18053472644629231:18107461523570270", "iz:instagram:18053472644629231:18067272830551554", "iz:instagram:18107461523570270:18067272830551554",
    "tezlik:instagram:17882277684561181"]);
  assert.deepEqual(REAL_POZ.map(p => p.acar).filter(k => !gozlenen.has(k)), [], "yanlış həyəcan");
  assert.deepEqual([...gozlenen].filter(k => !REAL_POZ.some(p => p.acar === k)), [], "tutulmayan");
  // Qayda qüvvədə olandan sonra yalnız 02.12-nin hadisələri (hava, tezlik — hər zaman qüvvədə idi; gəmi #617-nin səbəbidir).
  const sonra = REAL_POZ.filter(p => p.postlar.at(-1).t >= (QAYDA_BASI[p.qayda] || 0) && !(p.qayda === "iz" && p.postlar.some(x => x.basliq.includes("gəmi"))));
  assert.deepEqual(sonra.map(p => p.qayda).sort(), ["hava", "hava", "tezlik"]);
  // Kadr izi və başlıq qaydası 8 gündə heç nə tutmur.
  assert.equal(REAL_POZ.filter(p => p.qayda === "video" || p.qayda === "basliq").length, 0);
});

test("nəzarətçi (real): frame hashes — no two different Instagram videos of the 8 days match (21 945 pairs; nearest 12/12/16 bits, limit 8), weather is never compared", () => {
  const ig = REAL.filter(p => p.net === "instagram" && p.iz && !p.hava);
  assert.ok(ig.length >= 200, `${ig.length}`);
  let en = 64;
  for (let i = 0; i < ig.length; i++) for (let k = i + 1; k < ig.length; k++) {
    assert.equal(N.eyniVideo(ig[i].iz, ig[k].iz), 0, `${ig[i].link} ${ig[k].link}`);
    en = Math.min(en, Math.max(...ig[k].iz.h.map(h => Math.min(...ig[i].iz.h.map(y => N.hamming(h, y))))));
  }
  assert.ok(en >= 2 * N.HEDD.hashBit, `ən yaxın fərqli cüt ${en} bit`);
  // Hava videoları gündən-günə kadrla oxşardır (30.11→01.12, 01.12→03.12) — ona görə kadrla müqayisə olunmur.
  assert.ok(REAL.filter(p => p.hava && p.iz).length >= 5);
});

test("nəzarətçi (real): the first run after the merge — the owner's already known 02.12 incidents become «seen» without an issue, the ship block stays; a new violation still alerts; dry mode writes nothing", async () => {
  const now = Date.parse("2026-12-02T21:00:00Z");
  const qalan = FX.postlar.filter(p => !p.silinib && p.t >= now / 1000 - 86400);
  const ig = qalan.filter(p => p.net === "instagram").map(p => ({ id: p.id, caption: p.metn, timestamp: new Date(p.t * 1000).toISOString(), permalink: p.link, media_type: "VIDEO", media_url: `https://cdn/${p.id}.mp4` })).reverse();
  const fb = qalan.filter(p => p.net === "facebook").map(p => ({ id: p.id, description: p.metn, created_time: new Date(p.t * 1000).toISOString(), permalink_url: p.link })).reverse();
  const kes = Object.fromEntries(qalan.filter(p => p.iz).map(p => [p.id, p.iz]));
  // Quru rejim: heç nə yazılmır.
  const q = saxtaGithub({ ig, fb });
  const rq = await N.isle({ env: { ...ENV, NEZARET_QURU: "1" }, f: q.f, now, log: () => {}, kes: { ...kes }, iz: () => null });
  assert.equal(q.st.yazildi.length + q.st.issues.length, 0);
  assert.ok(rq.poz.length >= 2, "gəmi və Vens cütləri görünür");
  // Canlı ilk iş: issue yoxdur, gəmi bloku var, Vens bloku yoxdur.
  const g = saxtaGithub({ ig, fb }), logs = [];
  const r = await N.isle({ env: ENV, f: g.f, now, log: s => logs.push(s), kes: { ...kes }, iz: () => null });
  assert.equal(r.yeni.length, 0, logs.join("\n"));
  assert.equal(g.st.issues.length, 0, "köhnə xəbər üçün e-poçt yoxdur");
  const bl = VB.aktiv(g.st.dayan, now);
  assert.ok(bl.length >= 1 && bl.every(b => b.tip === "iz" && b.iz.ad.includes("beren")), JSON.stringify(bl));
  assert.ok(Object.keys(g.st.dayan.gorulen).includes("iz:instagram:18053472644629231:18107461523570270"));
  // Sarıyer gəmisinin növbəti videosu 24 saat bağlıdır.
  assert.match(VB.blokSebebi({ tur: "xeber", title: "Gəmi" }, g.st.dayan, now, { iz: SV.hadiseIzi({ title: "Sarıyerdə gəminin heyəti", text: "Alya Beren adlı gəminin heyəti Sarıyer sahilində gözləyir." }) }), /hadisə 24 saat bağlanıb/);
  // Yeni pozuntu (bilinən siyahıda yoxdur) isə issue açır.
  const tel = qalan.find(p => p.net === "instagram" && p.metn.includes("Telegram"));
  ig.unshift({ ...ig.find(x => x.id === tel.id), id: "999", timestamp: new Date(now - 10 * 60e3).toISOString(), permalink: "https://www.instagram.com/reel/YENI/" });
  const r2 = await N.isle({ env: ENV, f: g.f, now, log: () => {}, kes: { ...kes }, iz: () => null });
  assert.ok(r2.yeni.length >= 1);
  assert.equal(g.st.issues.length, 1);
  assert.match(g.st.issues[0].body, /reel\/YENI\//);
});
