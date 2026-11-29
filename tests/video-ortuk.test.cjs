// Yad örtük (sahib, 2026-11-29: «Maraqlı TV-də BUS videosu — onun öz alt yazısı və loqoları görünməməlidir. Heç bir videoda belə olmasın!
// Su işarə və logoları altyazıları ya ört ya sil.»). .github/scripts/video-ortuk.cjs. Fayl yoxdur: sintetik kadrlar və qutu koordinatları.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs"), os = require("os"), path = require("path");
const VO = require("../.github/scripts/video-ortuk.cjs");
const SV = require("../.github/scripts/sosial-video.cjs");
const V = require("../.github/scripts/video-xeber.cjs");

// Avtobus klipi (iş 46251609104, «Bakı ilə Sumqayıt arasında avtobus zolağı salınacaq», Maraqli.tv Instagram; koordinatorun ölçüsü,
// 1080×1920): iki dairəvi «MARAQLI TV» loqosu, ortada-aşağıda «MaraqliTV» su nişanı, mənbənin qırmızı zolağı və iri yazısı.
const px = (x0, y0, x1, y1, tip) => ({ x0: x0 / 1080, y0: y0 / 1920, x1: x1 / 1080, y1: y1 / 1920, tip });
const AVTOBUS = [px(55, 65, 215, 225, "loqo"), px(855, 675, 1020, 840, "loqo"), px(380, 1160, 700, 1200, "su_nisani"), px(0, 1450, 1080, 1700, "zolaq")];

test("ortuk: static overlay finder — a logo and a text band that never move on a moving scene are found; a still (tripod) scene finds nothing", () => {
  const fw = 160, fh = 284, n = 12, frames = [];
  let seed = 7;
  const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  for (let k = 0; k < n; k++) {
    const fr = new Uint8Array(fw * fh);
    for (let i = 0; i < fr.length; i++) fr[i] = 60 + Math.floor(rnd() * 120);   // hərəkətli səhnə (hər kadrda başqa)
    for (let y = 10; y < 34; y++) for (let x = 8; x < 34; x++) fr[y * fw + x] = (x + y) % 4 < 2 ? 250 : 10;   // sol yuxarıda loqo (dəyişmir)
    for (let y = 215; y < 228; y++) for (let x = 0; x < fw; x++) fr[y * fw + x] = x % 6 < 3 ? 255 : 0;   // aşağıda yazı zolağı
    frames.push(fr);
  }
  const r = VO.statikQutular(frames, fw, fh);
  assert.ok(r.hereket > VO.H.hereket);
  const logo = r.qutular.find(b => b.x0 < 0.1 && b.y0 < 0.1), band = r.qutular.find(b => b.x1 - b.x0 > 0.8 && b.y0 > 0.7);
  assert.ok(logo && logo.x1 < 0.3 && logo.y1 < 0.15, JSON.stringify(r.qutular));
  assert.ok(band && band.y1 < 0.85, JSON.stringify(r.qutular));
  const still = Array.from({ length: n }, () => frames[0]);
  assert.deepEqual(VO.statikQutular(still, fw, fh).qutular, [], "səhnə hərəkətsizdir: statik yol nəyi ayırd etmir, yalnız Gemini");
  assert.deepEqual(VO.statikQutular(frames.slice(0, 3), fw, fh).qutular, []);
});

test("ortuk: the decision — the bus clip is cleanable (2 logos and the watermark removed, the band under our block covered); a big central logo or a tall mid-frame band rejects the clip", () => {
  const d = VO.qerar(AVTOBUS);
  assert.equal(d.redd, undefined);
  assert.equal(d.sil.length, 4);
  assert.ok(d.sil.find(b => b.tip === "zolaq").zolaq);
  assert.match(VO.qerar([{ x0: 0.3, y0: 0.35, x1: 0.7, y1: 0.6, tip: "loqo" }]).redd, /kadrın 10%-ni tutur|mərkəzindədir/);
  assert.match(VO.qerar([{ x0: 0.38, y0: 0.4, x1: 0.62, y1: 0.55, tip: "loqo" }]).redd, /mərkəzindədir/);
  assert.match(VO.qerar([{ x0: 0, y0: 0.3, x1: 1, y1: 0.5, tip: "altyazi" }]).redd, /ortasında, hündür/);
  assert.deepEqual(VO.qerar([]).sil, []);
  // Gemini-nin cavabı: yanlış/boş qutular atılır, tip tanınmırsa loqo.
  assert.deepEqual(VO.qutularOf({ ortukler: [{ tip: "x", x0: 0.1, y0: 0.1, x1: 0.2, y1: 0.2 }, { tip: "zolaq", x0: 0.5, y0: 0.5, x1: 0.4, y1: 0.6 }, {}] }).map(b => b.tip), ["loqo"]);
  // Statik qutudan yalnız kənardakı kiçiklər (mərkəzdəki hərəkətsiz bina örtük deyil); Gemini ilə üst-üstə düşən təkrar sayılmır.
  const st = [{ x0: 0.85, y0: 0.02, x1: 0.95, y1: 0.08, tip: "statik" }, { x0: 0.4, y0: 0.4, x1: 0.5, y1: 0.5, tip: "statik" }, { x0: 0.06, y0: 0.04, x1: 0.18, y1: 0.1, tip: "statik" }];
  assert.deepEqual(VO.birlesdir([AVTOBUS[0]], st).map(b => b.tip), ["loqo", "statik"]);
  const cox = Array.from({ length: 5 }, (_, i) => ({ x0: 0.02 + i * 0.1, y0: 0.9, x1: 0.08 + i * 0.1, y1: 0.95, tip: "statik" }));
  assert.deepEqual(VO.birlesdir([], cox), [], "5 statik namizəd — hərəkətsiz kamera hissəsi, götürülmür");
});

test("ortuk: the montage filter for the bus clip — delogo on both logos, an opaque box from the watermark/band down so our block sits on a solid ground", () => {
  const c = { w: 1080, h: 1920, cx: 0.5 }, m = VO.xerite(c, 1080, 1920, false);
  const f = VO.filtr(VO.qerar(AVTOBUS).sil, m, 1080, 1920, 1100, "0B1426");
  assert.match(f, /delogo=x=51:y=61:w=168:h=168/);
  assert.match(f, /delogo=x=851:y=671:w=173:h=173/);
  // 2026-11-29 (düzüm PR-ı): kiçik su nişanı (1160–1200, eni 30%) blokun zonasında da delogo ilə silinir; panel yalnız geniş zolaqdan
  // (1450–1700, bütün en) başlayır — əvvəl nişan bütün klipi 1148-dən panelə salırdı.
  assert.match(f, /delogo=x=376:y=1156:w=328:h=48/, "su nişanı silinir");
  assert.match(f, /drawbox=x=0:y=1438:w=1080:h=482:color=0x0B1426@1:t=fill/, "panel zolağın üstündən başlayır");
  assert.equal((f.match(/delogo/g) || []).length, 3);
  // Geniş klip: sağ yuxarı küncdəki loqo kəsmə pəncərəsindən çıxarılır.
  const w = { w: 1920, h: 1080, cx: 0.85 }, logo = [{ x0: 0.88, y0: 0.03, x1: 0.98, y1: 0.12, tip: "loqo" }];
  const cx = VO.kesmeYeri(w, logo, 1080, 1920);
  assert.ok(cx < 0.85, `kəsmə sola sürüşdü: ${cx}`);
  assert.equal(VO.cixisQutu(logo[0], VO.xerite({ ...w, cx }, 1080, 1920, true), 1080, 1920), null, "loqo pəncərədən kənarda");
  // ffmpegArgs: mənbə klipinin kadrlarına filtr qoşulur.
  const p = V.prepare(JSON.parse(fs.readFileSync(path.join(__dirname, "fixtures", "video-xeber.json"), "utf8")), { cats: [], footage: true }), tl = V.timeline(p, null);
  const args = V.ffmpegArgs({ tl, assFile: "a.ass", logo: "l.png", out: "o.mp4", clips: [{ file: "/k/klip-menbe.mp4", dur: 40, w: 1080, h: 1920 }], p, ortuk: { file: "/k/klip-menbe.mp4", sil: VO.qerar(AVTOBUS).sil } });
  const fc = args[args.indexOf("-filter_complex") + 1];
  // Zolaq aşağıdadır (1450-dən): klip 1,34 dəfə böyüdülüb yuxarıdan tutulur (video-ortuk.cjs zum) — panel yoxdur, loqolar və nişan
  // yeni xəritədə silinir. Zolaq çıxmasa (VIDEO_ZUM=0) panel: tests/video-duzum.test.cjs.
  assert.match(fc, /scale=1442:2564:flags=bicubic,crop=1080:1920:181:0,delogo=x=1:y=82:w=110:h=223,delogo=x=956:y=897:w=122:h=229,delogo=x=322:y=1545:w=436:h=62,setsar=1\[c0\]/);
  assert.ok(!/drawbox/.test(fc), "panel yoxdur");
  const temiz = V.ffmpegArgs({ tl, assFile: "a.ass", logo: "l.png", out: "o.mp4", clips: [{ file: "/k/klip-menbe.mp4", dur: 40, w: 1080, h: 1920 }], p });
  assert.ok(!/delogo|drawbox/.test(temiz[temiz.indexOf("-filter_complex") + 1]), "örtük yoxdursa filtr dəyişmir");
});

test("ortuk: finding uses both ways — Gemini down falls back to the static finder; the final-video gate is closed (no check, no post)", async () => {
  const st = () => ({ qutular: [{ x0: 0.02, y0: 0.02, x1: 0.1, y1: 0.07, tip: "statik" }], hereket: 20 });
  let r = await VO.tap("x.mp4", { env: {}, deps: { statik: st, gemini: async () => ({ xeta: "Gemini cavab vermir" }) } });
  assert.equal(r.yol, "statik");
  assert.equal(r.sil.length, 1);
  assert.equal(r.gemXeta, "Gemini cavab vermir");
  r = await VO.tap("x.mp4", { env: {}, deps: { statik: () => ({ qutular: [], xeta: "ffmpeg" }), gemini: async () => ({ qutular: AVTOBUS }) } });
  assert.equal(r.yol, "gemini");
  assert.equal(r.sil.length, 4);
  const kadrlar = () => [Buffer.from("jpg")];
  assert.deepEqual(await VO.yoxla("v.mp4", { env: { GEMINI_API_KEY: "g" }, vaxtlar: [5], deps: { kadrlar, kadrSor: async () => ({ j: { yad: false } }) } }), { ok: true });
  assert.match((await VO.yoxla("v.mp4", { env: { GEMINI_API_KEY: "g" }, vaxtlar: [5], deps: { kadrlar, kadrSor: async () => ({ j: { yad: true, sebeb: "sol yuxarıda MARAQLI TV loqosu" } }) } })).gecmir, /MARAQLI TV/);
  assert.match((await VO.yoxla("v.mp4", { env: { GEMINI_API_KEY: "g" }, vaxtlar: [5], deps: { kadrlar, kadrSor: async () => ({ yox: "Gemini cavab vermir" }) } })).gecmir, /yoxlanmadı/);
  assert.match((await VO.yoxla("v.mp4", { env: {}, vaxtlar: [5], deps: { kadrlar } })).gecmir, /GEMINI_API_KEY/);
  assert.match((await VO.yoxla("v.mp4", { env: { GEMINI_API_KEY: "g" }, vaxtlar: [5], deps: { kadrlar, kadrSor: async () => ({ j: {} }) } })).gecmir, /yad örtük qalıb/, "cavab aydın deyilsə getmir");
});

test("ortuk: in the pick a clip that cannot be cleaned is dropped and the next candidate goes in the same cycle; the pick's state changes are undone", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ortuk-")), old = process.env.GITHUB_OUTPUT;
  process.env.GITHUB_OUTPUT = path.join(dir, "out.txt");
  try {
    const now = Date.parse("2026-11-29T10:00:00Z"), state = SV.readState("/yoxdur", now);
    const x = id => ({ id: id.padEnd(16, "0"), tur: "hesab", kind: "hesab", title: `Klip ${id}`, text: "Mətn.", menbeVideo: { file: "klip-menbe.mp4", kredit: "@a (Instagram)" } });
    const verilen = [x("a1"), x("b2")];
    const hesab = async ({ dir: d }) => { const v = verilen.shift(); if (!v) return null; fs.writeFileSync(path.join(d, "klip-menbe.mp4"), "x"); return v; };
    const tapFn = async file => (fs.existsSync(file) && verilen.length ? { redd: "loqo kadrın mərkəzindədir (8%)", qutular: [] } : { sil: [AVTOBUS[0]], qutular: [AVTOBUS[0]], yol: "gemini+statik", ms: 1200 });
    const logs = [];
    const args = { articles: [], env: { VIDEO_ACAR: "1", VIDEO_TUR: "hesab" }, now, state, dir, log: s => logs.push(s), hesab, dunya: async () => null, maraqli: async () => null };
    const got = await SV.ortukluSec(args, { log: s => logs.push(s), tapFn });
    assert.equal(got?.id, x("b2").id, logs.join("\n"));
    assert.ok(state.skip[x("a1").id], "rədd olunan klip ötürülənlərdədir");
    assert.ok(!state.hv[x("a1").id] && state.hv[x("b2").id], "birinci seçimin izi geri qaytarılıb");
    const j = JSON.parse(fs.readFileSync(path.join(dir, "xeber.json"), "utf8"));
    assert.deepEqual([j.id, j.ortuk.say, j.ortuk.yol], [x("b2").id, 1, "gemini+statik"]);
    assert.ok(logs.some(s => /klip götürülmür \(loqo kadrın mərkəzindədir/.test(s)) && logs.some(s => /1 örtük \(loqo\), montajda təmizlənir/.test(s)), logs.join("\n"));
    assert.equal(fs.readFileSync(path.join(dir, "out.txt"), "utf8").trim().split("\n").filter(l => l.startsWith("hazir=")).pop(), "hazir=1");
  } finally { if (old === undefined) delete process.env.GITHUB_OUTPUT; else process.env.GITHUB_OUTPUT = old; }
});
