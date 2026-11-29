// Xəbərin real şəkilləri (video-sekil.cjs), bank kliplərinin söndürülməsi (video-ssenari.cjs bankAcik) və şəklin montajı
// (video-xeber.cjs sekilFilter, sekilKlipleri). Şəbəkə, ffmpeg və Gemini saxtadır.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs"), path = require("path"), os = require("os");
const root = path.resolve(__dirname, "..");
const VSK = require(path.join(root, ".github/scripts/video-sekil.cjs"));
const VS = require(path.join(root, ".github/scripts/video-ssenari.cjs"));
const V = require(path.join(root, ".github/scripts/video-xeber.cjs"));

const PAGE = `<html><head><meta property="og:title" content="Bakıda yanğın söndürüldü">
<meta property="og:image" content="https://publika.az/storage/2026/11/29/og.jpg"></head><body>
<header><img src="/assets/logo.png" width="180" height="40"></header>
<h1>Bakıda yanğın söndürüldü</h1>
<img data-src="/storage/2026/11/29/qalereya-1.jpg"><img src="https://cdn.publika.az/foto/2.jpg" srcset="https://cdn.publika.az/foto/2-480.jpg 480w, https://cdn.publika.az/foto/2-1200.jpg 1200w">
<img src="https://scontent.cdninstagram.com/x.jpg"><img src="https://başqa-sayt.az/foto.jpg"><img src="/icons/share.png" width="24" height="24">
<img src="/banner/reklam-300.jpg"><img src="/photo/120x120/2026/11/28/yan.jpg"><img src="/wp/foto-150x150.jpg"><img src="/theme/frontend/new/style/default/img/hediyye.jpg"><img src="/cphoto/670x420/2026/11/29/boyuk.jpg"><img src="/storage/emoji.svg">
<h1>Köhnə xəbər: başqa hadisə</h1><img src="/storage/kohne.jpg"></body></html>`;

test("şəkil: namizədlər — lentin şəkli, og:image, xəbərin öz qalereyası; loqo, ikon, reklam, sosial şəbəkə və başqa saytın şəkli yox", () => {
  const a = { sourceUrl: "https://publika.az/news/1.html", imageUrl: "https://img.lent-cdn.net/x/foto.jpg", source: "Publika.az" };
  assert.deepEqual(VSK.linkler(a, PAGE), [
    "https://img.lent-cdn.net/x/foto.jpg",                    // lentin şəkli (mənbə özü verib) — başqa domendə də olar
    "https://publika.az/storage/2026/11/29/og.jpg",
    "https://publika.az/storage/2026/11/29/qalereya-1.jpg",
    "https://cdn.publika.az/foto/2-1200.jpg",                 // srcset-in ən böyüyü
    "https://publika.az/cphoto/670x420/2026/11/29/boyuk.jpg",  // 670×420 miniatür deyil; 120x120, 150x150 və şablon şəkli yox
  ]);
  assert.equal(VSK.ogSekil('<meta name="twitter:image" content="/t.jpg">', "https://report.az/a"), "https://report.az/t.jpg");
  assert.deepEqual(VSK.linkler({ sourceUrl: "https://report.az/a" }, ""), [], "səhifə və şəkil yoxdur");
});

test("şəkil: faylın imzası (JPEG, PNG, WebP) — HTML səhifə şəkil sayılmır; keş img.8ulduz.az saytın sorğusu ilə", () => {
  assert.ok(VSK.sekildir(Buffer.from([0xFF, 0xD8, 0xFF, 0xE0, 0, 0, 0, 0, 0, 0, 0, 0])));
  assert.ok(VSK.sekildir(Buffer.concat([Buffer.from("RIFF"), Buffer.alloc(4), Buffer.from("WEBPVP8 ")])));
  assert.ok(!VSK.sekildir(Buffer.from("<!doctype html><html>")));
  assert.equal(VSK.kesUrl("https://a.az/1.jpg", {}), "https://img.8ulduz.az/?url=https%3A%2F%2Fa.az%2F1.jpg&w=960&we&output=webp&q=70");
});

test("şəkil: söndürülə bilər (VIDEO_SEKIL=0) və şəkil yoxdursa xəbər kartı", async () => {
  const logs = [];
  assert.deepEqual(await VSK.sekiller({ sourceUrl: "https://a.az/1" }, "", { env: { VIDEO_SEKIL: "0" }, dir: os.tmpdir(), fetch: async () => { throw new Error("şəbəkə yox"); } }), { list: [], kredit: "" });
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "sekil-"));
  const r = await VSK.sekiller({ sourceUrl: "https://a.az/1", imageUrl: "https://a.az/1.jpg" }, "", { env: {}, dir, log: s => logs.push(s), fetch: async () => ({ ok: true, arrayBuffer: async () => new TextEncoder().encode("<html>xəta</html>").buffer }) });
  assert.deepEqual(r, { list: [], kredit: "" });
  assert.ok(logs.some(s => /xəbər kartı/.test(s)), logs.join("\n"));
  fs.rmSync(dir, { recursive: true, force: true });
});

test("şəkil: qan qadağası — Gemini-nin qan, çılpaqlıq, azyaşlı və ya «uygun: false» dediyi şəkil atılır; göstəriş media qaydasıdır", async () => {
  assert.match(VSK.SEKIL_PROMPT, /"qan": true — yalnız kadrda ölüm anı, qan, meyit/);
  const p = VSK.promptOf({ title: "Başlıq", text: "Mətn.", source: "Report.az" }, 3);
  assert.match(p, /Report\.az/); assert.match(p, /3 şəkil/);
  assert.equal(await VSK.yoxla({}, [{ file: "a.jpg" }], { env: {}, log: () => {} }), null, "açar yoxdur — yoxlanmır, şəkillər gedir");
});

test("bank klipləri standartda söndürülüb: goruntu() banka sorğu vermir, yalnız VIDEO_BANK=1 açır; saytın öz görüntüsü qalır", async () => {
  let asked = 0;
  const f = async () => { asked++; return { ok: false, json: async () => ({}) }; };
  const logs = [];
  assert.deepEqual(await VS.goruntu(["baku street"], os.tmpdir(), { env: { PIXABAY_API_KEY: "p", PEXELS_API_KEY: "q" }, fetch: f, log: s => logs.push(s) }), []);
  assert.equal(asked, 0, "bank soruşulmur");
  assert.ok(logs.some(s => /bank klipləri söndürülüb \(VIDEO_BANK=1 açır\)/.test(s)));
  assert.equal(VS.bankAcik({}), false); assert.equal(VS.bankAcik({ VIDEO_BANK: "1" }), true);
  assert.equal(VS.goruntuVar({ PIXABAY_API_KEY: "p" }), false);
  assert.equal(VS.goruntuVar({ PIXABAY_API_KEY: "p", VIDEO_BANK: "1" }), true);
  assert.equal(VS.goruntuVar({}, [{ menbe: "Sahib" }]), true, "saytın öz görüntüsü");
  await VS.goruntu(["baku street"], os.tmpdir(), { env: { PIXABAY_API_KEY: "p", VIDEO_BANK: "1" }, fetch: f, log: () => {} });
  assert.ok(asked > 0, "VIDEO_BANK=1 — bank yenə soruşulur");
});

test("şəklin montajı: kadrı doldurur; üfüqi şəkil yavaş sürüşür, şaquli yaxınlaşır; az şəkil başqa hərəkətlə təkrarlanır", () => {
  const pan = V.sekilFilter({ w: 1600, h: 900 }, 10, "sag");
  assert.match(pan, /^scale=3414:1920:flags=lanczos,crop=1080:1920:/, "hündürlük kadrın hündürlüyü");
  assert.match(pan, /\+600\*t\/10\.00/, "sürüşmə ~60 px/s");
  const zoom = V.sekilFilter({ w: 900, h: 1200 }, 8, "yaxin");
  assert.match(zoom, /scale=2160:3840:force_original_aspect_ratio=increase/);
  assert.match(zoom, /zoompan=z='1\+0\.12\*on\/240':.*s=1080x1920:fps=30/);
  const calls = [];
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "sekil-klip-"));
  const k = V.sekilKlipleri([{ file: "/x/1.jpg", w: 1600, h: 900 }], 30, dir, { run: (cmd, args) => calls.push(args) });
  assert.equal(k.length, 3, "bir şəkildən 3 kadr");
  assert.deepEqual(k.map(c => c.sekil), ["sag", "yaxin", "sol"]);
  assert.ok(k.every(c => c.w === 1080 && c.h === 1920 && c.dur === 11.5));
  assert.ok(calls.every(a => a.includes("-loop") && a.includes("/x/1.jpg")));
  const m = V.sekilKlipleri([{ file: "a", w: 900, h: 1600 }, { file: "b", w: 1600, h: 900 }, { file: "c", w: 1200, h: 1200 }, { file: "d", w: 800, h: 1200 }], 40, dir, { run: () => {} });
  assert.equal(m.length, 4);
  fs.rmSync(dir, { recursive: true, force: true });
});

test("xəbər kartı: başlıq vurğulu (rəqəm narıncı) və ilk saniyədə böyükdən yerinə oturur; görüntülü videoda «Görüntü: <mənbə>»", () => {
  const a = { id: "1", title: "Bakıda 5 kənddə qaz kəsildi", text: "Birinci cümlə. İkinci cümlə. Üçüncü cümlə.", source: "Report.az", category: "cemiyyet", publishedAt: "2026-11-29T08:00:00Z" };
  const p = V.prepare(a, { cats: [] }), ass = V.ass(p, V.timeline(p, null));
  const head = ass.split("\n").find(l => /,Head,/.test(l));
  assert.match(head, /\\fscx108\\fscy108\\t\(0,350,\\fscx100\\fscy100\)/);
  assert.match(head, /\\1c&H0AA3F5&\}5 kənddə/, "rəqəm sözlə narıncı");
  const f = V.prepare({ ...a, goruntuMenbe: "Report.az" }, { cats: [], footage: true });
  assert.match(f.source, /Görüntü: Report\.az/);
});
