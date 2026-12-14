// Seçim sürəti (sahib, 2026-12-08: «bir video nə qədər çəkir?»): isti seçim dövrəsi 50 dəq əvəzinə 10 dəq; sahibin növbəsi fasiləni və saatın
// 4 yerini gözləmir — sahibi göndərdiyi link birbaşa sınanır.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs"), path = require("path");
const SV = require("../.github/scripts/sosial-video.cjs");

test("seçim sürəti: bir keçid, siyahı 10 s; sahibin növbəsi fasilədə və saat dolanda da sınanır", () => {
  assert.equal(SV.istiOptions({ VIDEO_ISTI: "1" }).s, 600);
  const src = fs.readFileSync(path.join(__dirname, "..", ".github/scripts/sosial-video.cjs"), "utf8");
  assert.match(src, /VIDEO_LIST_SON = String\(Date\.now\(\) \+ 10000\)/);
  assert.match(src, /seçim bir keçid/);
  assert.equal(SV.istiOptions({ VIDEO_ISTI: "1", VIDEO_ISTI_S: "1200" }).s, 1200, "dəyişən ilə dəyişir");
  assert.match(src, /nərdivan sahib → təcili → Azərbaycan/);
});

const os = require("os");
const VD = require("../.github/scripts/video-dunya.cjs");
test("sahib queue first: a pending owner's link takes the auto video's slot before any candidate search; the hour's cap, the night and SAHIB_FASILE=0 still hold; the gap between videos is not waited for", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "secim-"));
  const ilk = JSON.parse(fs.readFileSync(path.join(__dirname, "..", ".github", "video-sahib.json"), "utf8")).items[0];
  const NOW = Date.UTC(2026, 11, 2, 8, 0);   // 12:00 Bakı
  const env = { VIDEO_ACAR: "1", MARAQLI_VIDEO: "0", HESAB_VIDEO: "0", X_VIDEO: "0", DUNYA_VIDEO: "0", TELEGRAM_VIDEO: "0", INSTAGRAM_VIDEO: "0" };
  const out = { id: VD.xId(ilk.id), tur: "x", title: "Pişik", text: "Pişik.", sahib: ilk.id, menbeVideo: { file: "x.mp4" } };
  const yox = () => async () => null;
  const run = async (state, e, logs, o = {}) => SV.sec({ articles: [], env: e, now: o.now || NOW, state, dir, log: s => logs.push(s), xvideo: async a => (a.sahib ? out : null), kanal: yox(), hesab: yox(), dunya: yox(), maraqli: yox() });
  const fresh = (min = 0) => { const s = SV.readState("/yoxdur", NOW); if (min) s._last = NOW / 1000 - min * 60; return s; };
  // Növbə: element gözləyir → ilk seçilən odur, namizəd axtarışı yoxdur.
  let logs = [], x = await run(fresh(), env, logs);
  assert.equal(x?.sahib, ilk.id, logs.join(" | "));
  assert.ok(logs.some(s => /namizəd axtarışından əvvəl seçildi/.test(s)), logs.join(" | "));
  // Fasilə: 2 dəqiqə əvvəl video gedib — sahibin linki gözləmir.
  logs = []; x = await run(fresh(2), env, logs);
  assert.equal(x?.sahib, ilk.id, logs.join(" | "));
  assert.ok(logs.some(s => /fasilə gözlənilmədi/.test(s)), logs.join(" | "));
  // SAHIB_FASILE=0: əvvəlki qayda — fasilə gözlənilir.
  logs = []; x = await run(fresh(2), { ...env, SAHIB_FASILE: "0" }, logs);
  assert.equal(x, null, logs.join(" | "));
  // Saatın yerləri dolub (son saatda Instagram-a 4 video): sahibin linki də gələn saatı gözləyir.
  const dolu = () => { const s = fresh(20); s.pn = {}; for (let i = 1; i <= 4; i++) s.pn[Math.floor(NOW / 1000 - i * 600)] = { n: ["instagram"], tur: "x", sc: NOW / 1000 - i * 600 }; return s; };
  logs = []; x = await run(dolu(), env, logs);
  assert.equal(x, null, logs.join(" | "));
  // Gecə: sahibin linki də gecə getmir.
  logs = []; x = await run(fresh(), env, logs, { now: Date.UTC(2026, 11, 2, 22, 0) });
  assert.equal(x, null, logs.join(" | "));
  // Növbədə gözləyən yoxdursa (SAHIB_NOVBE=0) heç nə dəyişmir.
  logs = []; x = await run(fresh(), { ...env, SAHIB_NOVBE: "0" }, logs);
  assert.equal(x, null, logs.join(" | "));
});

test("seçim 10 saniyəni keçə bilməz", async () => {
  assert.ok(SV.SEC_DIVAR_MS <= 10000, "daxili divar 10 s-dən uzun ola bilməz");
  const wf = fs.readFileSync(path.join(__dirname, "..", ".github/workflows/sosial-video.yml"), "utf8");
  const a = wf.indexOf("      - name: Xəbər seç\n"), step = wf.slice(a, wf.indexOf("\n      - ", a + 10));
  assert.match(step, /timeout-minutes: 1\n/, "addımın GitHub divarı 1 dəqiqədir");
  assert.match(step, /timeout 12 bash/);
  const secSetir = step.split("\n").find(l => /sosial-video\.cjs sec /.test(l));
  assert.ok(secSetir && /\btimeout 10 node\b/.test(secSetir), "seçim prosesi 10 s-dən uzun qala bilməz");
  assert.doesNotMatch(secSetir, /timeout (1[1-9]|[2-9][0-9]|\d{3,})/);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "eht-"));
  const NOW = Date.parse("2026-12-14T10:00:00Z");
  const items = [
    { id: "kohne", title: "Köhnə hadisə", source: "A", sourceUrl: "https://a.az/1", publishedAt: "2026-12-14T05:00:00Z", category: "gundem", video: true, summary: "Bu xəbər artıq köhnədir." },
    { id: "dunya", title: "Dünyada yanğın", source: "B", sourceUrl: "https://b.az/2", publishedAt: "2026-12-14T09:50:00Z", category: "dunya", video: true, summary: "Binada yanğın olub." },
    { id: "az", title: "Bakıda qəza", source: "C", sourceUrl: "https://c.az/3", publishedAt: "2026-12-14T09:20:00Z", category: "cemiyyet", video: true, summary: "Yolda qəza olub." },
    { id: "yox", title: "Qadağan xəbər", source: "E", sourceUrl: "https://e.az/5", publishedAt: "2026-12-14T09:40:00Z", category: "gundem", video: true, summary: "Bu mətn keçmir." },
  ];
  const logs = [];
  const sira = SV.birbasaSira([
    { id: "rss", nov: "rss", url: "", title: "RSS", publishedAt: "2026-12-14T09:59:00Z" },
    { id: "x1", nov: "x", m: "xeber", url: "https://video.twimg.com/a.mp4", title: "X", publishedAt: "2026-12-14T09:00:00Z" },
    { id: "tg1", nov: "tg", az: true, url: "https://cdn4.telesco.pe/file/a", title: "TG", publishedAt: "2026-12-14T08:00:00Z" },
  ]);
  assert.deepEqual(sira.map(a => a.id), ["tg1", "x1"]);
  const called = [];
  const t0 = Date.now();
  const x = await SV.secEhtiyat({
    articles: items, now: NOW, state: { v: {}, skip: {} }, dir, policy: () => false, xarici: () => false,
    log: s => logs.push(s), budceMs: 5000,
    reels: [
      { id: "1", a: "bpthaber", n: "BP", m: "xeber", u: "https://video.twimg.com/bir.mp4", t: "2026-12-14T09:50:00Z", c: "Birinci video enmədi, çünki fayl serverdə tapılmadı. Seçim növbəti birbaşa ünvana keçir və bu yazı iki tam cümlədən ibarətdir." },
      { id: "q", a: "bpthaber", n: "BP", m: "xeber", u: "https://video.twimg.com/qisa.mp4", t: "2026-12-14T09:45:00Z", c: "Qısa başlıq." },
      { id: "2", a: "bpthaber", n: "BP", m: "xeber", u: "https://video.twimg.com/iki.mp4", t: "2026-12-14T09:40:00Z", c: "İkinci video endi və yolda maşınlar dayandı. Sürücülər gözləyir, çünki küçədə su yığılıb və nəqliyyat bu saat xeyli ləngiyir." },
    ],
    endir: async (url, file) => {
      called.push(url);
      if (url.endsWith("bir.mp4")) throw new Error("HTTP 404");
      fs.writeFileSync(file, Buffer.alloc(90000));
      return 90000;
    },
  });
  assert.ok(Date.now() - t0 < 10000, "birbaşa seçim 10 s-dən uzun ola bilməz");
  assert.deepEqual(called, ["https://video.twimg.com/bir.mp4", "https://video.twimg.com/iki.mp4"]);
  assert.equal(x.title, "İkinci video endi və yolda maşınlar dayandı. Sürücülər gözləyir, çünki küçədə su yığılıb və nəqliyyat bu saat xeyli ləngiyir.");
  assert.ok(logs.some(s => /şərh azdır/.test(s)), "qısa şərh endirilmir");
  assert.equal(x.menbeVideo.file, "menbe.mp4");
  assert.ok(!logs.some(s => /Bakıda qəza/.test(s)), "RSS səhifəsi video mənbəyi deyil");
});
