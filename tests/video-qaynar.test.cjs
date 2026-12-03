// Qaynar hadisə (sahib, 2026-11-29: «Ən son maraqlı hadisəni müəyyən edib ən tez həmin videonu yerləşdirmək lazımdır (məsələn: Beşiktaş
// maçı qalmaqalı kimi)»): qısa müddətdə çox mənbə + videolu mənbə → fasilə və mənbə həddi ötürülür, video işi dərhal başlayır.
// .github/scripts/sosial-video.cjs qaynarlar, qaynarDue, qaynarTetik, canliLent; social.yml «qaynar» işi. Şəbəkə və ffmpeg yoxdur.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs"), os = require("os"), path = require("path");
const SV = require("../.github/scripts/sosial-video.cjs");
const S = require("../.github/scripts/social.cjs");
const MV = require("../.github/scripts/video-menbe.cjs");

const FX = JSON.parse(fs.readFileSync(path.join(__dirname, "fixtures", "video-besiktas.json"), "utf8"));
const NOW = Date.parse("2026-11-27T10:00:00Z");   // Bakı 14:00
const iso = ms => new Date(ms).toISOString();
const SITES = ["Report", "Oxu.az", "Trend", "Qafqazinfo", "Milli.az", "Axar.az", "Teleqraf", "Metbuat"];
// Hadisə: nümayəndə + başqa saytlar (alts), hər biri «dk» dəqiqə ara ilə.
function hadise(id, { title = "Bakıda yaşayış binasında güclü partlayış oldu - VİDEO", n = 6, dk = 3, bas = NOW - 30 * 60e3, ...o } = {}) {
  return { id: id.padEnd(16, "0"), title, summary: "", category: "gundem", lang: "az", source: "APA", sourceUrl: `https://apa.az/${id}`,
    publishedAt: iso(bas), alts: SITES.slice(0, n - 1).map((source, i) => ({ source, sourceUrl: `https://${source.toLowerCase().replace(/[^a-z]/g, "")}.az/${id}`,
      title, publishedAt: iso(bas + (i + 1) * dk * 60e3) })), ...o };
}
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), "qaynar-"));
const opt = SV.options({});

test("qaynar: the Beşiktaş fight (2026-11-26) is a hot event — 15 sites, the 6th within 20 minutes; signal 22:28 Baku, ~2 h before our old first video", () => {
  const now = Date.parse(FX.now), st = SV.readState("/yoxdur", now);
  const h = SV.qaynarlar(FX.articles, now, st, opt, SV.qaynarOptions({}));
  assert.equal(h.length, 1);
  assert.equal(h[0].say, 15);
  assert.equal(iso(h[0].ilk).slice(11, 16), "17:30", "ilk xəbər (Qol.az, UTC)");
  assert.ok(h[0].siqnal - h[0].ilk <= 60 * 60e3 && h[0].siqnal <= now);
  assert.match(h[0].title, /Beşiktaş/);
});

test("qaynar: 6 sites in 20 minutes with a video source and one of the 15 directions — yes; slow, video-less, protocol, old or already-made events — no", () => {
  const qo = SV.qaynarOptions({}), st = () => SV.readState("/yoxdur", NOW);
  assert.deepEqual({ n: qo.n, deq: qo.deq, gece: qo.gece, on: qo.on }, { n: 5, deq: 20, gece: true, on: true });
  const isti = hadise("a1");                                       // 6 sayt 15 dəqiqədə, «VİDEO», partlayış (ekstremal/qəza)
  assert.equal(SV.qaynarlar([isti], NOW, st(), opt, qo).length, 1);
  assert.equal(SV.qaynarlar([hadise("a2", { dk: 10 })], NOW, st(), opt, qo).length, 0, "6 sayt 50 dəqiqədə — qaynar deyil");
  assert.equal(SV.qaynarlar([hadise("a3", { n: 4 })], NOW, st(), opt, qo).length, 0, "4 sayt");
  assert.equal(SV.qaynarlar([hadise("a4", { title: "Bakıda yaşayış binasında güclü partlayış oldu" })], NOW, st(), opt, qo).length, 0, "videolu mənbə yoxdur");
  assert.equal(SV.qaynarlar([hadise("a5", { title: "Prezident İlham Əliyev Estoniyanın xarici işlər nazirini qəbul edib - VİDEO" })], NOW, st(), opt, qo).length, 0, "protokol");
  assert.equal(SV.qaynarlar([hadise("a6", { title: "Bakıda yeni park salınıb - VİDEO" })], NOW, st(), opt, qo).length, 0, "15 istiqamətdən heç biri");
  assert.equal(SV.qaynarlar([hadise("a7", { bas: NOW - 150 * 60e3 })], NOW, st(), opt, qo).length, 0, "siqnal 90 dəqiqədən köhnədir");
  const made = st(); made.v[isti.id] = NOW / 1000 - 600;
  assert.equal(SV.qaynarlar([isti], NOW, made, opt, qo).length, 0, "bir hadisə — bir video");
  const tried = st(); tried.qy = { [isti.id]: NOW / 1000 - 600 };
  assert.equal(SV.qaynarlar([isti], NOW, tried, opt, qo).length, 0, "faylı tapılmayan hadisə 30 dəqiqə yenidən sınanmır");
  tried.qy[isti.id] = NOW / 1000 - 40 * 60;
  assert.equal(SV.qaynarlar([isti], NOW, tried, opt, qo).length, 1);
  assert.equal(SV.qaynarlar([isti], NOW, st(), opt, SV.qaynarOptions({ QAYNAR: "0" })).length, 0, "QAYNAR=0 söndürür");
  // Sürüşən pəncərə: ilk xəbərdən 40 dəqiqə sonra 6 sayt 20 dəqiqədə gəlsə də tutulur (Beşiktaşda ilk xəbər tək idi).
  const gec = hadise("a8", { n: 7 }); gec.publishedAt = iso(NOW - 70 * 60e3);
  assert.equal(SV.qaynarlar([gec], NOW, st(), opt, qo).length, 1);
});

test("qaynar: works at night too (owner, 2026-11-29: «gecədə olsa olsun»; QAYNAR_GECE=0 closes it); the daily cap still holds; the 30-minute gap does not", () => {
  const st = SV.readState("/yoxdur", NOW), gece = Date.parse("2026-11-26T22:30:00Z");   // Bakı 02:30
  assert.equal(SV.qaynarDue(st, gece, opt, SV.qaynarOptions({})), "", "Bakı 02:30 — qaynar hadisə gedir");
  assert.match(SV.due(st, gece, opt), /video 8:00–23:59 arası/, "adi video gecə getmir");
  assert.match(SV.qaynarDue(st, gece, opt, SV.qaynarOptions({ QAYNAR_GECE: "0" })), /gecə pəncərəsi bağlıdır/);
  st._last = NOW / 1000 - 5 * 60;
  assert.match(SV.due(st, NOW, opt), /son video 5 dəq əvvəl/, "adi video fasilə gözləyir");
  assert.equal(SV.qaynarDue(st, NOW, opt, SV.qaynarOptions({})), "", "qaynar hadisə gözləmir");
  for (let i = 0; i < 64; i++) st.v[`x${i}`] = NOW / 1000 - 60 * i;
  assert.match(SV.qaynarDue(st, NOW, opt, SV.qaynarOptions({})), /24 saatda 64 video/);
  // «Vaxtdır?»: fasilədə adi halda «yox», qaynar hadisə varsa «var» (ffmpeg qurulur).
  const s2 = SV.readState("/yoxdur", NOW); s2._last = NOW / 1000 - 5 * 60;
  assert.equal(SV.vaxtLazim(s2, NOW, {}, () => {}, []), false);
  assert.equal(SV.vaxtLazim(s2, NOW, {}, () => {}, [hadise("b1")]), true);
  assert.equal(SV.vaxtLazim(s2, NOW, { QAYNAR: "0" }, () => {}, [hadise("b1")]), false);
});

// Səhifə və fayl saxtadır (video-secim.test.cjs kimi): mənbənin səhifəsində <video> varsa video-menbe.cjs onu tapır.
function net(articles, fayl = {}) {
  const page = (t, extra = "") => `<html><head><meta property="og:title" content="${t}"><meta property="og:description" content="${t}. Hadisə yerində polis və FHN əməkdaşları işləyir, ətraflı məlumat verilir."></head><body><h1>${t}</h1><p>${t}. Hadisə yerində polis və FHN əməkdaşları işləyir, ətraflı məlumat verilir və araşdırma davam edir.</p>${extra}</body></html>`;
  const pages = new Map();
  for (const a of articles) { pages.set(a.sourceUrl, page(a.title)); for (const x of a.alts) pages.set(x.sourceUrl, page(x.title)); }
  for (const [u, file] of Object.entries(fayl)) pages.set(u, page(articles.find(a => a.sourceUrl === u)?.title || "", `<video src="${file}"></video>`));
  const gemini = (url, o) => {
    if (/models\?pageSize/.test(url)) return { ok: true, json: async () => ({ models: [] }) };
    const text = "Bakıda yaşayış binasında güclü partlayış baş verib. Hadisə yerinə polis və FHN əməkdaşları cəlb olunub. Ərazi mühafizəyə alınıb, sakinlər binadan təxliyə edilib və qonşu binaların sakinlərinə təhlükəsizlik qaydaları barədə məlumat verilib. Partlayışın səbəbi araşdırılır. Hadisə barədə ətraflı məlumat verilir. Yaralananlara yerindəcə tibbi yardım göstərilib, ağır vəziyyətdə olan yoxdur. Binanın zədələnmiş hissəsində mütəxəssislər baxış keçirir.";
    return { ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text: JSON.stringify({ uygun: true, text, axtar: [] }) }] } }] }) };
  };
  return async (url, o = {}) => {
    if (/generativelanguage/.test(url)) return gemini(url, o);
    if (Object.values(fayl).includes(url)) { const b = Buffer.alloc(200e3); b.write("ftypisom", 4, "latin1"); return { ok: true, status: 200, headers: { get: k => (k === "content-length" ? String(b.length) : "video/mp4") }, arrayBuffer: async () => b }; }
    if (pages.has(url)) return { ok: true, status: 200, text: async () => pages.get(url) };
    return { ok: false, status: 404, text: async () => "" };
  };
}
async function withOutput(fn) {
  const dir = tmp(), old = process.env.GITHUB_OUTPUT;
  process.env.GITHUB_OUTPUT = path.join(dir, "out.txt");
  try { return await fn(dir); } finally { if (old === undefined) delete process.env.GITHUB_OUTPUT; else process.env.GITHUB_OUTPUT = old; }
}
const ENV = { VIDEO_ACAR: "1", GEMINI_API_KEY: "g", MARAQLI_VIDEO: "0", X_VIDEO: "0", DUNYA_VIDEO: "0", TELEGRAM_VIDEO: "0", INSTAGRAM_VIDEO: "0" };
// Kadr yoxlaması (MV.kadrYoxla) bu testlərin mövzusu deyil (ayrıca: tests/video-qayda.test.cjs): yoxlanmamış video getmədiyi üçün
// (koordinator, 2026-12-03) mənbə videosunun kadrları burada «təmiz» sayılır.
const KADR_OK = async () => ({ ok: true });

test("qaynar: in sec a hot event with the source's own file goes 5 minutes after the last video (no gap), with its signal times in xeber.json; without a file it waits", async () => {
  const a = hadise("c1");
  await withOutput(async dir => {
    const st = SV.readState("/yoxdur", NOW), logs = []; st._last = NOW / 1000 - 5 * 60;
    const x = await SV.sec({ articles: [a], env: ENV, now: NOW, state: st, fetch: net([a], { [a.sourceUrl]: "https://cdn.apa.az/v/c1.mp4" }), kadr: KADR_OK, cats: [], dir, log: s => logs.push(s) });
    assert.equal(x?.id, a.id, logs.join("\n"));
    assert.ok(x.menbeVideo && x.yalnizReal, "yalnız real kadr");
    assert.equal(x.qaynar.ilk, a.publishedAt.replace("+00:00", ".000Z").replace(/\.000\.000Z$/, ".000Z"));
    assert.ok(Date.parse(x.qaynar.siqnal) > Date.parse(x.qaynar.ilk));
    assert.ok(logs.some(s => /QAYNAR hadisə — 6 mənbə, 5 sayt 20 dəqiqə ərzində/.test(s)) && logs.some(s => /seçildi — .*QAYNAR hadisə: ilk xəbər/.test(s)), logs.join("\n"));
    assert.equal(st._last, NOW / 1000, "video sayılır");
  });
  await withOutput(async dir => {
    const st = SV.readState("/yoxdur", NOW), logs = []; st._last = NOW / 1000 - 5 * 60;
    const x = await SV.sec({ articles: [a], env: ENV, now: NOW, state: st, fetch: net([a]), cats: [], dir, log: s => logs.push(s) });
    assert.equal(x, null);
    assert.ok(st.qy?.[a.id], "faylı tapılmadı — 30 dəqiqə yenidən sınanmır");
    assert.ok(logs.some(s => /qaynar hadisədən video alınmadı .* — adi seçim/.test(s)) && logs.some(s => /son video 5 dəq əvvəl/.test(s)), logs.join("\n"));
    assert.ok(!fs.existsSync(path.join(dir, "xeber.json")));
  });
});

// Saatda ən çox 4 (koordinator, 2026-12-03): qaynar hadisə 5-ci yer açmır — saat doludursa gələn saatın ilk yerini gözləyir.
test("qaynar: a hot event does not open a 5th slot — when the hour already has 4 Instagram videos it waits for the next hour", async () => {
  const a = hadise("c2");
  await withOutput(async dir => {
    const st = SV.readState("/yoxdur", NOW), logs = []; st._last = NOW / 1000 - 5 * 60;
    const bas = Math.floor(NOW / 3600e3) * 3600;
    for (let i = 0; i < 4; i++) st.pn[bas + 60 + i * 600] = { n: ["instagram"], tur: i === 2 ? "x" : "xeber" };
    const x = await SV.sec({ articles: [a], env: ENV, now: NOW, state: st, fetch: net([a], { [a.sourceUrl]: "https://cdn.apa.az/v/c2.mp4" }), cats: [], dir, log: s => logs.push(s) });
    assert.equal(x, null, logs.join("\n"));
    assert.ok(logs.some(s => /qaynar hadisə var, amma saatın 4 yeri dolub — növbəti video gələn saatda/.test(s)), logs.join("\n"));
  });
});

test("qaynar: social.yml's trigger dispatches sosial-video.yml once — not when the night is closed (QAYNAR_GECE=0), not when a run is already queued; the live feed is merged by id", async () => {
  const a = hadise("d1"), calls = [];
  const gh = queued => async (url, o = {}) => {
    calls.push([o.method || "GET", url]);
    if (/runs\?branch=main&status=queued/.test(url)) return { ok: true, json: async () => ({ total_count: queued }) };
    if (/dispatches$/.test(url)) { assert.deepEqual(JSON.parse(o.body), { ref: "main" }); assert.match(o.headers.authorization, /^Bearer t$/); return { status: 204 }; }
    return { ok: false, status: 404 };
  };
  const env = { GITHUB_REPOSITORY: "8ulduz/8ulduz", GH_TOKEN: "t" }, log = () => {};
  let r = await SV.qaynarTetik({ articles: [a], state: SV.readState("/yoxdur", NOW), env, now: NOW, fetch: gh(0), log });
  assert.equal(r.dispatched, true);
  assert.deepEqual(calls.map(c => c[0]), ["GET", "POST"]);
  assert.match(calls[1][1], /actions\/workflows\/sosial-video\.yml\/dispatches$/);
  calls.length = 0;
  r = await SV.qaynarTetik({ articles: [a], state: SV.readState("/yoxdur", NOW), env, now: NOW, fetch: gh(1), log });
  assert.equal(r.dispatched, false, "növbədə iş var");
  assert.deepEqual(calls.map(c => c[0]), ["GET"]);
  calls.length = 0;
  r = await SV.qaynarTetik({ articles: [hadise("d2", { bas: Date.parse("2026-11-26T22:00:00Z") })], state: SV.readState("/yoxdur", NOW), env: { ...env, QAYNAR_GECE: "0" }, now: Date.parse("2026-11-26T22:30:00Z"), fetch: gh(0), log });
  assert.equal(r.dispatched, false);
  assert.match(r.why, /gecə/);
  assert.equal(calls.length, 0, "gecə GitHub-a sorğu yoxdur");
  r = await SV.qaynarTetik({ articles: [], state: SV.readState("/yoxdur", NOW), env, now: NOW, fetch: gh(0), log });
  assert.equal(r.dispatched, false);
  assert.equal(calls.length, 0, "siqnal yoxdursa sorğu yoxdur");
  // Canlı lent: son tam dəqiqənin faylı; eyni nömrə canlı nüsxə ilə əvəzlənir, yeni xəbər əlavə olunur.
  const asked = [], live = { ...a, alts: [...a.alts, { source: "Metbuat", sourceUrl: "https://metbuat.az/x", title: a.title, publishedAt: iso(NOW) }] }, yeni = hadise("d3");
  const merged = await SV.canliLent([{ ...a, alts: [] }], { env: {}, now: NOW, fetch: async u => { asked.push(u); return { ok: true, json: async () => ({ articles: [live, yeni] }) }; } });
  assert.equal(asked[0], `https://raw.githubusercontent.com/8ulduz/8ulduz/live/m/${Math.floor(NOW / 60e3) - 1}/latest.az.json`);
  assert.equal(merged.length, 2);
  assert.equal(merged.find(x => x.id === a.id).alts.length, 6);
  assert.deepEqual(await SV.canliLent([a], { env: { QAYNAR_CANLI: "0" }, fetch: async () => { throw new Error("sorğu olmamalıdır"); } }), [a]);
  const down = await SV.canliLent([a], { env: {}, now: NOW, fetch: async () => ({ ok: false, status: 404 }) });
  assert.deepEqual(down, [a], "canlı lent oxunmasa data/news.json qalır");
});

test("qaynar: workflow contract — social.yml has a separate job with only actions: write (no social secrets), reads the video list without saving it; «Vaxtdır?» reads the feed", () => {
  const wf = fs.readFileSync(path.join(__dirname, "..", ".github", "workflows", "social.yml"), "utf8");
  const job = wf.split(/\n  qaynar:\n/)[1];
  assert.ok(job, "qaynar işi");
  assert.match(job, /permissions:\n\s+contents: read\n\s+actions: write/);
  assert.ok(!/secrets\./.test(job), "sosial şəbəkə açarları bu işə verilmir");
  assert.match(job, /actions\/cache\/restore@/);
  assert.ok(!/actions\/cache\/save@|actions\/cache@/.test(job), "video siyahısı yalnız oxunur");
  assert.match(job, /persist-credentials: false/);
  assert.match(job, /node \.github\/scripts\/sosial-video\.cjs qaynar data\/news\.json/);
  const sv = fs.readFileSync(path.join(__dirname, "..", ".github", "workflows", "sosial-video.yml"), "utf8");
  assert.match(sv, /node \.github\/scripts\/sosial-video\.cjs vaxt data\/news\.json/);
  assert.equal((sv.match(/QAYNAR_GECE: \$\{\{ vars\.QAYNAR_GECE \}\}/g) || []).length, 2, "«Vaxtdır?» və «Xəbər seç»");
  // Sürətli xəbər dövrəsi (qırmızı xətt 1): pipeline.sh və updater.py qaynar hadisəni bilmir.
  for (const f of [".github/scripts/pipeline.sh", "updater.py"]) assert.ok(!/qaynar/i.test(fs.readFileSync(path.join(__dirname, "..", f), "utf8")), f);
});

test("qaynar: Telegram posts a hot event without waiting for the gap, the 8-source bar or the hours; at night (23–08) silently; it does not count toward the daily 10", async () => {
  const a = hadise("f1"), sent = [];
  const f = async (url, o = {}) => {
    if (o.method === "HEAD") return { status: /f1|f2/.test(url) ? 200 : 404 };
    if (/api\.telegram\.org\/bot.*\/sendMessage/.test(url)) { sent.push(JSON.parse(o.body)); return { ok: true, status: 200, json: async () => ({ ok: true }) }; }
    return { ok: false, status: 404, text: async () => "" };
  };
  const env = { TELEGRAM_BOT_TOKEN: "123:abc", TELEGRAM_CHAT: "@kanal" }, log = [];
  const hot = x => [{ ids: [x.id], a: x, ilk: "13:30", siqnal: "13:45", say: 6, title: x.title }];
  const today = new Date(NOW + 4 * 3600e3).toISOString().slice(0, 10);
  // Gündüz: son post 10 dəq əvvəl (ara 80), bu gün 10/10 — adi post getmir, qaynar gedir, səslə.
  let st = S.readState("/yoxdur", NOW); st._last = { telegram: NOW / 1000 - 600 }; st._daily = { telegram: { d: today, n: 10 } };
  await S.run({ articles: [a], now: NOW, state: st, env, fetch: f, log: s => log.push(s), qaynar: hot(a) });
  assert.equal(sent.length, 1, log.join("\n"));
  assert.equal(sent[0].disable_notification, undefined, "gündüz bildirişli");
  assert.deepEqual(st._daily.telegram, { d: today, n: 10 }, "gündəlik 10-a sayılmır");
  assert.deepEqual(st._daily.telegram_qaynar, { d: today, n: 1 });
  assert.ok(st.telegram[a.id]);
  assert.ok(log.some(s => /telegram: QAYNAR hadisə paylaşıldı — .*qaynar bu gün 1\/5/.test(s)), log.join("\n"));
  // Təkrar dövrə: eyni hadisə bir də getmir.
  await S.run({ articles: [a], now: NOW + 60e3, state: st, env, fetch: f, log: () => {}, qaynar: hot(a) });
  assert.equal(sent.length, 1);
  // Gecə (Bakı 02:30): səssiz.
  const gece = Date.parse("2026-11-26T22:30:00Z"), b = hadise("f2", { bas: gece - 30 * 60e3 });
  st = S.readState("/yoxdur", gece);
  await S.run({ articles: [b], now: gece, state: st, env, fetch: f, log: () => {}, qaynar: hot(b) });
  assert.equal(sent.length, 2);
  assert.equal(sent[1].disable_notification, true, "gecə səssiz");
  // Saytın qaydası (qırmızı xətt 2), saytda səhifəsi olmayan xəbər və söndürmə.
  const c = hadise("f3");
  await S.run({ articles: [c], now: NOW, state: S.readState("/yoxdur", NOW), env, fetch: f, log: () => {}, qaynar: hot(hadise("f1")), policy: () => true });
  await S.run({ articles: [c], now: NOW, state: S.readState("/yoxdur", NOW), env, fetch: f, log: () => {}, qaynar: hot(c) });
  await S.run({ articles: [a], now: NOW, state: S.readState("/yoxdur", NOW), env: { ...env, TELEGRAM_QAYNAR: "0", TELEGRAM_HOURS: "0-0" }, fetch: f, log: () => {}, qaynar: hot(a) });
  assert.equal(sent.length, 2, "qayda, səhifə və TELEGRAM_QAYNAR=0");
});

test("qaynar: the daily report puts our hot-event video next to each rival's first Reels of the same event (minutes from the first news) and ranks us", () => {
  const QH = require("../.github/scripts/qaynar-hesabat.cjs");
  assert.deepEqual(QH.HESABLAR, ["oxuaz", "247press.media", "baku.ws_official", "qafqazinfo_az", "protokolaz"]);
  const ilk = Date.parse("2026-11-26T17:30:00Z");
  const qv = { e1: { t: (ilk + 70 * 60e3) / 1000, ilk: iso(ilk), siqnal: iso(ilk + 58 * 60e3), title: "“Beşiktaş” – “Hapoel” matçında insident yaşandı, matç dayandırıldı" } };
  const reel = (min, caption) => ({ media_product_type: "REELS", timestamp: iso(ilk + min * 60e3).replace(".000Z", "+0000"), caption, permalink: `https://www.instagram.com/reel/${min}/` });
  const m = {
    oxuaz: [reel(124, "UEFA Avropa Liqası çərçivəsində Batumi şəhərində keçirilən “Beşiktaş” – “Hapoel” matçında insident yaşanıb, matç dayandırılıb"), reel(30, "Bakıda hava")],
    "247press.media": [reel(207, "“Beşiktaş” azarkeşləri ilə “Hapoel” arasında matçda insident, oyun dayandırılıb")],
    "baku.ws_official": [reel(887, "“Beşiktaş” klubunun prezidenti “Hapoel” ilə matçda yaşanan insident barədə danışdı, matç dayandırılmışdı")],
    qafqazinfo_az: [],
    protokolaz: { xeta: "Invalid user id (#110)" },
  };
  const [r] = QH.muqayise(qv, m);
  assert.equal(r.bizDeq, 70);
  assert.deepEqual([r.reqib.oxuaz.deq, r.reqib["247press.media"].deq, r.reqib["baku.ws_official"].deq], [124, 207, 887]);
  assert.equal(r.reqib.qafqazinfo_az, null);
  assert.equal(r.reqib.protokolaz.xeta, "Invalid user id (#110)");
  assert.deepEqual([r.yer, r.cemi], [1, 4], "birinciyik");
  const t = QH.cedvel([r]);
  assert.match(t, /\| 70 \| 124 \| 207 \| 887 \| yoxdur \| oxunmadı \| 1\/4 \|/);
  assert.match(t, /Birinci: 1\/1/);
  assert.equal(QH.eyni(qv.e1, reel(10, "Bakıda yaşayış binasında yanğın")), false);
  // Video siyahısı: paylaşılan qaynar videonun vaxtı saxlanır (3 gün).
  const st = SV.readState("/yoxdur", NOW);
  assert.deepEqual(st.qv, {});
  const f = path.join(tmp(), "s.json");
  fs.writeFileSync(f, JSON.stringify({ qv: { a: { t: NOW / 1000 - 3600, ilk: iso(NOW) }, b: { t: NOW / 1000 - 4 * 86400 } } }));
  assert.deepEqual(Object.keys(SV.readState(f, NOW).qv), ["a"]);
});

test("daily report: hour-by-hour posts per network (Instagram target 3–4, Facebook ~2) and why an hour fell short (empty windows); the safety switch is shown", () => {
  const QH = require("../.github/scripts/qaynar-hesabat.cjs");
  const t = (h, m) => Date.parse(`2026-11-27T${String(h - 4).padStart(2, "0")}:${String(m).padStart(2, "0")}:00Z`) / 1000;   // Bakı saatı
  const now = Date.parse("2026-11-28T04:41:00Z");
  const state = {
    instagram: { a: t(9, 2), b: t(9, 17), c: t(9, 32), d: t(9, 47), e: t(10, 17) },
    facebook: { a: t(9, 2), c: t(9, 32), e: t(10, 17) },
    pn: { [t(10, 2)]: { n: [], s: "namizəd yoxdur — dunya: son dünya videosu 30 dəq əvvəl (ara 45 dəq)" }, [t(10, 32)]: { n: [], tur: "kanal", s: "seçildi, son qapıda saxlandı — Sınaq" },
      [t(10, 47)]: { n: [], s: "namizəd yoxdur — dunya: son dünya videosu 30 dəq əvvəl (ara 45 dəq)" }, [t(9, 2)]: { n: ["facebook", "instagram"], tur: "xeber" } },
    geri: { t: t(11, 0), net: "instagram", sebeb: "2207051" },
  };
  const L = QH.saatbasaat(state, now).join("\n");
  assert.ok(L.includes("| 09:00 | 4 | 2 |  |"), L);
  assert.ok(L.includes("| 10:00 | 1 ⚠ | 1 | namizəd yoxdur — dunya: son dünya videosu 30 dəq əvvəl (ara 45 dəq) ×2; seçildi, son qapıda saxlandı — Sınaq |"), L);
  assert.ok(L.includes("| 11:00 | 0 ⚠ | 0 | pəncərə işləmədi və ya ara/hədd |"), L);
  assert.match(L, /Cəmi: Instagram 5, Facebook 3/);
  assert.match(L, /Instagram hədəfinə çatmayan saat: 15 \/ 16/);
  assert.match(L, /Sığorta işləyib.*instagram — 2207051/);
});

test("window log and safety state survive in the state file: readState keeps the window log 3 days and the safety record", () => {
  const f = path.join(tmp(), "s.json");
  fs.writeFileSync(f, JSON.stringify({ pn: { [NOW / 1000 - 3600]: { n: [], s: "namizəd yoxdur" }, [NOW / 1000 - 4 * 86400]: { n: ["instagram"] } }, geri: { t: NOW / 1000, net: "facebook", sebeb: "spam" } }));
  const r = SV.readState(f, NOW);
  assert.deepEqual(Object.keys(r.pn), [String(NOW / 1000 - 3600)]);
  assert.equal(r.geri.net, "facebook");
  assert.equal(SV.readState("/yoxdur", NOW).geri, undefined);
});
