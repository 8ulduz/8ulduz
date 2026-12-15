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

// Səhnə obyekti (koordinator, 2026-12-01; iş 46668081089, Ms. Rachel): tripod kadrında mikrofonun yazılı kubu 10/12 kadrda; 2 geniş plan
// kadrında onun yerində başqa görüntü var, yalnız bir neçə sütun təsadüfən eynidir — statik nüvə yaranır, «statik kadrın mərkəzindədir».
test("ortuk: a scene object whose outline vanishes when the shot changes is not an overlay; a logo on every shot and a corner score bug hidden in replays stay; a tripod shot without a cut keeps the box", () => {
  const fw = 160, fh = 90, n = 12, genis = new Set([3, 5]);
  let seed = 11;
  const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  const kadrlar = kesim => Array.from({ length: n }, (_, k) => {
    const fr = new Uint8Array(fw * fh);
    for (let i = 0; i < fr.length; i++) fr[i] = 60 + Math.floor(rnd() * 120);   // hərəkətli səhnə
    for (let y = 4; y < 16; y++) for (let x = 4; x < 24; x++) fr[y * fw + x] = (x + y) % 4 < 2 ? 250 : 10;   // loqo: hər planda üstdədir
    for (let y = 4; y < 14; y++) for (let x = 120; x < 150; x++)   // sağ yuxarıda hesab lövhəsi: təkrarda (geniş plan kadrları) gizlənir
      fr[y * fw + x] = kesim && genis.has(k) && !(x >= 134 && x < 136) ? 15 : (x + y) % 2 ? 250 : 10;
    for (let y = 46; y < 72; y++) for (let x = 80; x < 100; x++) {   // mikrofon kubu (x 0,5–0,63, y 0,51–0,8)
      const kub = (x + y) % 2 ? 250 : 10;
      fr[y * fw + x] = kesim && genis.has(k) && !(x >= 89 && x < 91) ? 15 : kub;   // geniş planda yalnız 2 sütun təsadüfən eyni
    }
    return fr;
  });
  const r = VO.statikQutular(kadrlar(true), fw, fh);
  assert.ok(r.qutular.find(b => b.x0 < 0.05 && b.y0 < 0.06), "loqo qalır: " + JSON.stringify(r.qutular));
  assert.equal(r.qutular.filter(b => b.x0 > 0.4 && b.y0 > 0.4).length, 0, "kub örtük deyil: " + JSON.stringify(r.qutular));
  assert.ok(r.qutular.find(b => b.x0 > 0.7 && b.y1 < 0.2), "küncdəki lövhə də planda itir, amma kənardadır — örtük kimi qalır");
  assert.equal(r.sehne?.length, 1);
  assert.equal(r.sehne[0].itir, 2, "2 geniş plan kadrında kontur itir");
  assert.ok(VO.sahe(r.sehne[0]) > VO.H.merkezBoyuk, "əvvəl bu qutu «kadrın mərkəzindədir» rəddi verirdi");
  const tripod = VO.statikQutular(kadrlar(false), fw, fh);
  assert.ok(tripod.qutular.find(b => b.x0 > 0.4 && b.y0 > 0.4), "plan dəyişmirsə ayrım yoxdur — qutu qalır (Gemini və montajdan əvvəlki yoxlama)");
  assert.equal(tripod.sehne, undefined);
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
  assert.deepEqual(VO.qutularOf({ ortukler: [{ tip: "x", x0: 0.1, y0: 0.1, x1: 0.2, y1: 0.2 }, { tip: "zolaq", x0: 0.5, y0: 0.5, x1: 0.4, y1: 0.6 }, {}] }).map(b => b.tip), ["diger"]);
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
  assert.ok(fc.includes("scale=1080:1920:flags=bicubic,delogo=x=51:y=61:w=168:h=168,delogo=x=851:y=671:w=173:h=173,delogo=x=376:y=1156:w=328:h=48[y0_0]"));
  assert.doesNotMatch(fc,/drawbox/);
  const yam = [...fc.matchAll(/\[(y0_\d)b\]crop=(\d+):(\d+):(\d+):(\d+),boxblur=lr=(\d+):lp=2:cr=(\d+):cp=2,format=yuva420p,geq=[^[]*\[\1p\];\[\1a\]\[\1p\]overlay=(\d+):(\d+)/g)];
  assert.equal(yam.length, 3);
  for (const [, , w, h, x, y, r, rc, ox, oy] of yam) {
    assert.ok(+r <= Math.min(+w, +h) / 2 && +rc <= Math.min(+w, +h) / 4 && ox === x && oy === y, `${w}×${h} r ${r}/${rc}`);
  }
  assert.match(fc, /\[y0_3\]setsar=1\[c0\]/);
  const temiz = V.ffmpegArgs({ tl, assFile: "a.ass", logo: "l.png", out: "o.mp4", clips: [{ file: "/k/klip-menbe.mp4", dur: 40, w: 1080, h: 1920 }], p });
  assert.ok(!/delogo|drawbox/.test(temiz[temiz.indexOf("-filter_complex") + 1]), "örtük yoxdursa filtr dəyişmir");
});

test("statik yazı loqo hesab olunmur, son yoxlama qalır", async () => {
  const st = () => ({ qutular: [{ x0: 0.02, y0: 0.02, x1: 0.1, y1: 0.07, tip: "statik" }], hereket: 20 });
  let r = await VO.tap("x.mp4", { env: {}, deps: { statik: st, gemini: async () => ({ xeta: "Gemini cavab vermir" }) } });
  assert.equal(r.sil.length, 0);
  assert.equal(r.gemXeta, "Gemini cavab vermir");
  r = await VO.tap("x.mp4", { env: {}, deps: { statik: () => ({ qutular: [], xeta: "ffmpeg" }), gemini: async () => ({ qutular: AVTOBUS }) } });
  assert.equal(r.yol, "gemini");
  assert.deepEqual(r.sil.map(b=>b.tip), ["loqo","loqo","su_nisani"]);
  assert.deepEqual(r.danisiq.map(b=>b.tip), ["zolaq"]);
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
    const got = await SV.ortukluSec(args, { log: s => logs.push(s), tapFn, olcuFn: () => ({ w: 720, h: 1280, dur: 20 }) });
    assert.equal(got?.id, x("b2").id, logs.join("\n"));
    assert.ok(state.skip[x("a1").id], "rədd olunan klip ötürülənlərdədir");
    assert.ok(!state.hv[x("a1").id] && state.hv[x("b2").id], "birinci seçimin izi geri qaytarılıb");
    const j = JSON.parse(fs.readFileSync(path.join(dir, "xeber.json"), "utf8"));
    assert.deepEqual([j.id, j.ortuk.say, j.ortuk.yol], [x("b2").id, 1, "gemini+statik"]);
    assert.ok(logs.some(s => /klip götürülmür \(loqo kadrın mərkəzindədir/.test(s)) && logs.some(s => /1 örtük \(loqo\), montajda təmizlənir/.test(s)), logs.join("\n"));
    // Üz qaydası (#488) keçəndə də jurnalda: tapma üzləri qaytarmayıbsa «bilinmir».
    assert.ok(logs.some(s => /montajda təmizlənir \(gemini\+statik, 1\.2 s\); üzlər: bilinmir \(orta hissə yoxlandı\)/.test(s)), logs.join("\n"));
    assert.equal(fs.readFileSync(path.join(dir, "out.txt"), "utf8").trim().split("\n").filter(l => l.startsWith("hazir=")).pop(), "hazir=1");
  } finally { if (old === undefined) delete process.env.GITHUB_OUTPUT; else process.env.GITHUB_OUTPUT = old; }
});

test("ortuk: cleaning quality — a small corner logo is cropped out by a light zoom (≤ 1.2), a centre logo gets delogo plus a blurred patch, the bus band still zooms out", () => {
  const p = V.prepare(JSON.parse(fs.readFileSync(path.join(__dirname, "fixtures", "video-xeber.json"), "utf8")), { cats: [], footage: true });
  const klip = { file: "k.mp4", w: 720, h: 1280, cx: 0.5, d: 5 };
  // Küncdəki kiçik loqo: kadrdan çıxır — delogo və yamaq yoxdur.
  const kunc = V.ortukKlip(klip, { sil: [{ x0: 0.8, y0: 0.03, x1: 0.96, y1: 0.1, tip: "loqo" }] }, p);
  assert.ok(kunc.kesim && kunc.kesim.z > 1 && kunc.kesim.z <= 1.2 && kunc.ortuk === "" && !kunc.yamaq, JSON.stringify(kunc));
  // Mərkəzdəki loqo (yük maşını videosu, iş 46274809532): çıxmır — delogo + bulanıq yamaq.
  const orta = V.ortukKlip(klip, { sil: [{ x0: 0.42, y0: 0.42, x1: 0.67, y1: 0.5, tip: "loqo" }] }, p);
  assert.ok(!orta.kesim && /^delogo=/.test(orta.ortuk) && orta.yamaq.length === 1, JSON.stringify(orta));
  assert.match(V.clipFilter(orta, 0), /delogo=x=\d+:y=\d+:w=\d+:h=\d+\[y0_0\];\[y0_0\]split=2\[y0_0a\]\[y0_0b\];\[y0_0b\]crop=\d+:\d+:\d+:\d+,boxblur=lr=\d+:lp=2:cr=\d+:cp=2/);
  // Avtobus: loqolar kadrda qalır (ikisini çıxarmaq 1,2-dən çox böyütmə istəyir), zolaq 1,34 ilə çıxır.
  const avt = V.ortukKlip(klip, { sil: VO.qerar(AVTOBUS).sil.map(b => ({ ...b, x0: b.x0, x1: b.x1 })) }, p);
  assert.ok(!avt.kesim && !/drawbox/.test(avt.ortuk) && avt.yamaq.length === 3);
  // VIDEO_ZUM=0: böyütmə yoxdur.
  const o = process.env.VIDEO_ZUM; process.env.VIDEO_ZUM = "0";
  try { assert.equal(V.ortukKlip(klip, { sil: [{ x0: 0.8, y0: 0.03, x1: 0.96, y1: 0.1, tip: "loqo" }] }, p).kesim, undefined); }
  finally { if (o === undefined) delete process.env.VIDEO_ZUM; else process.env.VIDEO_ZUM = o; }
});

test("ortuk: Gemini — a non-JSON answer is asked once more (finding and gate); the gate always says what is left, where and in which frame", async () => {
  let n = 0;
  const kadrSor = async () => (n++ === 0 ? { yox: "cavab JSON deyil" } : { j: { ortukler: [{ tip: "loqo", x0: 0.1, y0: 0.1, x1: 0.2, y1: 0.15 }] } });
  const g = await VO.gemini("x.mp4", { env: { GEMINI_API_KEY: "g" }, deps: { kadrlar: () => [Buffer.from("j")], kadrSor } });
  assert.equal(n, 2, "ikinci cəhd");
  assert.equal(g.qutular.length, 1);
  const kadrlar = () => [Buffer.from("a"), Buffer.from("b"), Buffer.from("c")], env = { GEMINI_API_KEY: "g" }, vaxtlar = [3, 7.5, 12];
  const r = await VO.yoxla("v.mp4", { env, vaxtlar, deps: { kadrlar, kadrSor: async () => ({ j: { yad: true, sebeb: "ərəbcə xəbər zolağı", yer: "aşağıda", kadr: 2 } }) } });
  assert.equal(r.gecmir, "yad örtük qalıb: ərəbcə xəbər zolağı; yer: aşağıda; kadr 2 7.5 s");
  const s = await VO.yoxla("v.mp4", { env, vaxtlar, deps: { kadrlar, kadrSor: async () => ({ j: { yad: true } }) } });
  assert.match(s.gecmir, /Gemini nəyin qaldığını yazmadı \(kadrlar: 3, 7\.5, 12 s\)/);
  assert.equal(s.sebebsiz, true);
  let m = 0;
  const t = await VO.yoxla("v.mp4", { env, vaxtlar, deps: { kadrlar, kadrSor: async () => (m++ === 0 ? { yox: "cavab JSON deyil" } : { j: { yad: false } }) } });
  assert.deepEqual(t, { ok: true }, "JSON deyilsə bir də soruşulur");
  assert.match(VO.YOXLA_PROMPT, /MÜTLƏQ yaz: sebeb/);
  assert.match(VO.YOXLA_PROMPT, /mənbənin altyazısı, başlığı, reklamı və xəbər lenti saxlanılır/);
  assert.match(VO.ON_PROMPT, /Mənbənin öz yazılarını olduğu kimi göstər.*Yalnız ayrıca qrafik loqo/);
});

// Son qapı məlum məlumata söykənir (koordinator, 2026-11-29): bizim sətirlər montajın ASS-indən, Gemini-dən yalnız kadrdakı bütün yazılar.
const AKTYOR = path.join(__dirname, "fixtures", "ortuk-aktyor");
const aktyorBizim = () => VO.assYazilar(fs.readFileSync(path.join(AKTYOR, "video.ass"), "utf8"));
const OCR_BIZIM = [{ metn: "8ULDUZ.az", box: [640, 95, 672, 310] }, { metn: "XƏBƏR", box: [645, 328, 668, 405] },
  { metn: "aktyor Şahin Nəsirov küçə həyatı yaşayır", box: [688, 95, 790, 780] },
  { metn: "Bu barədə aktrisa Rada Nəsibova sosial media hesabında məlumat paylaşıb.", box: [800, 92, 842, 700] }];
const OCR_SONLUQ = [{ metn: "Dünyanın 8 tərəfindən xəbərlər", box: [355, 80, 405, 900] }, { metn: "Abunə olmaq üçün adımızın yanındakı düyməni basın", box: [450, 60, 490, 940] }];
const kadr = (kadr, yazilar, nisanlar = []) => ({ kadr, yazilar, nisanlar });

test("ortuk: our lines come from the montage ASS — text, time and place; drawings (compass, line, fade) are not text; the logo row reads 8ULDUZ.az", () => {
  const b = aktyorBizim();
  assert.deepEqual(b.map(x => x.stil), ["Brand", "Brand", "Chip", "Head", "Head", "Cap", "Cap", "Outro", "Outro", "Outro", "Outro"]);
  const bas = b.find(x => x.stil === "Head");
  assert.deepEqual([bas.metn, bas.t0, bas.t1], ["aktyor Şahin Nəsirov", 0, 14.26]);
  assert.ok(bas.y0 > 0.67 && bas.y0 < 0.7 && bas.y1 > bas.y0, "başlıq kadrın aşağısında (y 1297/1920)");
  assert.equal(b[1].metn, "8ULDUZ.az");
  assert.match(b[5].metn, /^Aktyor Şahin Nəsirov küçə həyatı yaşayır və yoxsulluq içindədir\.$/, "sözbəsöz rəng teqləri silinir");
  assert.ok(!b.some(x => /\bm \d|\bl \d/.test(x.metn)), "kompas və xətt çəkilişi yazı deyil");
  assert.equal(VO.qatla("İLHAM Əliyev, «Şuşa»!"), "ilham eliyev susa");
  assert.ok(VO.yaxin("nesirov", "nasirov") && VO.yaxin("ulduz", "8ulduz") && VO.yaxin("rafli", "etrafli") && !VO.yaxin("kucelerde", "kuce") && !VO.yaxin("az", "ab"), "kadrdakı söz → bizim söz: səhv və kəsik bağışlanır, uzun yad söz yox");
});

test("ortuk: the final gate — every overlay text that is not one of our lines at that time and place is foreign, whatever its colour (aktyor clip, run 46280397051)", async () => {
  const bizim = aktyorBizim(), vaxtlar = JSON.parse(fs.readFileSync(path.join(AKTYOR, "numune.json"), "utf8")).vaxtlar;
  const yad = { metn: "Tanınmış azərbaycanlı aktyor küçələrdə yaşayır", box: [775, 115, 840, 885], sehne: false };
  const ilk = [...OCR_BIZIM.slice(0, 3), { metn: "Aktyor Şahin Nasirov küçə həyatı yaşayır və yoxsulluq içindədir.", box: [800, 92, 842, 700] }];
  // Mənbənin altyazısı bizim blokun altında: bizim sətirlərlə sözləri qismən üst-üstə düşür (aktyor, yaşayır), amma bizimki deyil.
  const r = VO.tutusdur({ kadrlar: [kadr(1, ilk), kadr(2, [...OCR_BIZIM, yad]), kadr(3, OCR_BIZIM), kadr(4, OCR_SONLUQ)] }, bizim, vaxtlar);
  assert.equal(r.gecmir, "yad örtük qalıb: bizim olmayan yazı «Tanınmış azərbaycanlı aktyor küçələrdə yaşayır»; yer: aşağıda; kadr 2 7.9 s");
  // Onsuz keçir: OCR-un bir hərf səhvi (Nasirov), loqo sətri, sonluq; səhnənin yazısı (köynək) və bizim loqo sətrindəki nişan sayılmır.
  const t = VO.tutusdur({ kadrlar: [kadr(1, [...ilk, { metn: "XRAN", box: [370, 380, 410, 520], sehne: true }], [{ ad: "ulduz nişanı", box: [640, 95, 672, 130] }]),
    kadr(2, OCR_BIZIM), kadr(3, OCR_BIZIM), kadr(4, OCR_SONLUQ)] }, bizim, vaxtlar);
  assert.deepEqual(t, { ok: true, say: { bizim: 14, sehne: 1 } });
  // Bizim başlığın ikinci nüsxəsi kadrın yuxarısında — mənbənin öz başlığıdır (çox vaxt eyni olur): bizim sətir bir dəfə sayılır.
  const u = VO.tutusdur({ kadrlar: [kadr(1, [...ilk, { metn: "aktyor Şahin Nəsirov küçə həyatı yaşayır", box: [60, 90, 150, 800] }])] }, bizim, vaxtlar);
  assert.match(u.gecmir, /«aktyor Şahin Nəsirov küçə həyatı yaşayır» \(bizim sətrin ikinci nüsxəsi — mənbənin öz yazısı\); yer: yuxarıda; kadr 1 4\.4 s/);
  // Gemini-nin qutusu sürüşsə də (bizim altyazı 0,8 əvəzinə 0,6-da) bizim sətir bizimdir — yer hökm deyil, yalnız sıradır.
  assert.deepEqual(VO.tutusdur({ kadrlar: [kadr(2, [...OCR_BIZIM.slice(0, 3), { ...OCR_BIZIM[3], box: [599, 89, 638, 705] }])] }, bizim, vaxtlar), { ok: true, say: { bizim: 4, sehne: 0 } });
  // Kəsilmiş söz («Ətraflı» → «raflı», iş 46266684272).
  assert.deepEqual(VO.tutusdur({ kadrlar: [kadr(4, [...OCR_SONLUQ, { metn: "raflı: 8ulduz.az", box: [550, 406, 567, 628] }])] }, bizim, vaxtlar), { ok: true, say: { bizim: 3, sehne: 0 } });
  // Vaxt da sayılır: ikinci altyazı birinci kadrda (4,4 s) hələ yoxdur.
  assert.match(VO.tutusdur({ kadrlar: [kadr(1, [...OCR_BIZIM.slice(0, 3), OCR_BIZIM[3]])] }, bizim, vaxtlar).gecmir, /«Bu barədə aktrisa/);
  // Qapının kadrları sonluqdan əvvəldir: sonluğun başlanğıcı ASS-dən (13,96 s; video.json-da outroAt yoxdur) — əvvəl 4-cü kadr 14,1 s idi.
  assert.deepEqual(VO.qapiVaxtlari({ duration: 17.566667 }, bizim), [0.3, 4.4, 7.9, 11.4, 13.5], "örtük kadrı (0,3 s) da — iş 46622276694: loqo yalnız ilk saniyədə idi");
  assert.deepEqual(VO.qapiVaxtlari({ duration: 17.566667 }, undefined), [0.3, 4.4, 7.9, 11.4, 14.1], "ASS yoxdursa əvvəlki kimi");
  assert.equal(VO.qapiVaxtlari({ duration: 17.5, cover_s: 1.2 }, bizim)[0], 1.2, "örtük kadrının öz vaxtı");
  // Sonluq kadrında (14,1 s) qutusuz «logo_nisan» bizim böyük loqodur (iş 46288789629); sonluqdan əvvəl qutusuz nişan yaddır.
  assert.deepEqual(VO.tutusdur({ kadrlar: [kadr(4, OCR_SONLUQ, [{ ad: "logo_nisan" }])] }, bizim, vaxtlar), { ok: true, say: { bizim: 2, sehne: 0 } });
  assert.match(VO.tutusdur({ kadrlar: [kadr(1, ilk, [{ ad: "logo_nisan" }])] }, bizim, vaxtlar).gecmir, /«nişan: logo_nisan»; kadr 1 4\.4 s/);
  // Yazısız yad nişan (sağ yuxarıda kanal loqosu) yaddır.
  assert.match(VO.tutusdur({ kadrlar: [kadr(1, ilk, [{ ad: "MARAQLI TV loqosu", box: [30, 800, 90, 960] }])] }, bizim, vaxtlar).gecmir,
    /bizim olmayan yazı «nişan: MARAQLI TV loqosu»; yer: sağ yuxarıda; kadr 1 4\.4 s/);
  // Gemini yalnız oxuyur: yad.metn-də hökm yox, kadrdakı yazının özü.
  assert.match(VO.YOXLA_OCR, /Hansı yazının kimin\s+olduğunu qərar vermə — hamısını ver/);
  assert.ok(!/rəngli|fon qutusu/.test(VO.YOXLA_OCR), "rəng/fon əlamətinə söykənmir");
});

test("ortuk: the permanent aktyor sample — Gemini's real OCR answers (run 46282904142, two attempts, final gate and pre-montage) are held; the foreign subtitle is named", async () => {
  const bizim = aktyorBizim(), n = JSON.parse(fs.readFileSync(path.join(AKTYOR, "numune.json"), "utf8"));
  const oxu = f => JSON.parse(fs.readFileSync(path.join(AKTYOR, f), "utf8"));
  for (const f of ["ocr-1.json", "ocr-2.json"]) {
    const r = VO.tutusdur(oxu(f), bizim, n.vaxtlar);
    assert.ok(r.gecmir, f);
    const yad = r.yad.map(y => y.metn).join(" | ");
    assert.match(yad, /Tanınmış azərbaycanlı aktyor/, f);
    assert.match(yad, /küçələrdə yaşayır/, f);
    assert.ok(!/Bu barədə|Şahin Nəsirov|8ULDUZ|Abunə/.test(yad), `${f}: bizim sətir yad sayılmır — ${yad}`);
    // Son montajda adi mətnlər saxlanılır və başlığı yerindən tərpətmir.
    const g = await VO.yoxla("numune.mp4", { env: { GEMINI_API_KEY: "g" }, vaxtlar: n.vaxtlar, bizim, deps: { kadrlar: () => n.vaxtlar.map((_, i) => fs.readFileSync(path.join(AKTYOR, `kadr-${i + 1}.jpg`))), kadrSor: async () => ({ j: oxu(f) }) } });
    assert.ok(g.ok && g.danisiq.length);
    const prep=V.prepare(require("./fixtures/video-xeber.json"),{footage:true}), ys=[];
    await V.bloklaMontaj(prep,async()=>ys.push(V.blok(prep).lineY),async()=>g);
    assert.deepEqual(ys,[V.LF.lineY]);
  }
  assert.match(VO.tutusdur(oxu("on-ocr-1.json"), [], []).gecmir, /«Tanınmış azərbaycanlı aktyor küçələrdə yaşayır»/, "montajdan əvvəl də saxlanır");
});

test("ortuk: the OCR gate — an empty or broken answer is asked once more and then the video does not go (empty is not «nothing foreign»); the pre-montage check treats any overlay text as foreign", async () => {
  const bizim = aktyorBizim(), vaxtlar = [4.4, 7.9], env = { GEMINI_API_KEY: "g" }, kadrlar = () => [Buffer.from("a"), Buffer.from("b")];
  let n = 0;
  const bos = await VO.yoxla("v.mp4", { env, vaxtlar, bizim, deps: { kadrlar, kadrSor: async () => (n++, { j: { kadrlar: [kadr(1, []), kadr(2, [])] } }) } });
  assert.equal(n, 2);
  assert.equal(bos.gecmir, "OCR bizim yazılarımızı da oxumadı — yoxlanmadı");
  n = 0;
  const ikinci = await VO.yoxla("v.mp4", { env, vaxtlar, bizim, deps: { kadrlar, kadrSor: async () => (n++ === 0 ? { yox: "cavab JSON deyil" } : { j: { kadrlar: [kadr(1, OCR_BIZIM.slice(0, 3))] } }) } });
  assert.deepEqual(ikinci, { ok: true, say: { bizim: 3, sehne: 0 } });
  // Montajdan əvvəl: bizim yazı hələ yoxdur — səhnədən başqa oxunan hər yazı yaddır, boş kadr keçir.
  const plan = { file: "k.mp4", w: 720, h: 1280, cx: 0.5, d: 1, ortuk: "", yamaq: [] }, sor = j => ({ kadrlar: () => [Buffer.from("a")], kadrSor: async () => ({ j }) });
  assert.ok((await VO.onYoxla("k.mp4", plan, 17.8, { env, deps: sor({ kadrlar: [kadr(1, [{ metn: "Tanınmış azərbaycanlı aktyor", box: [700, 100, 760, 900] }])] }) })).ok);
  const box = [300, 300, 340, 400];
  assert.deepEqual(await VO.onYoxla("k.mp4", plan, 17.8, { env, deps: sor({ kadrlar: [kadr(1, [{ metn: "STOP", box, sehne: true }])] }) }), { ok: true, say: { bizim: 0, sehne: 1 }, danisiq:[{metn:"STOP",box,kadr:1,t:0.3,tip:"sehne",sehne:true,qutu:{...VO.menbeQutu(box,plan),tip:"sehne",sehne:true,yazi:"STOP"}}] });
});

test("ortuk: early refusal in the pick — a clip shorter than the shortest video, or one whose cleaned frames still show an overlay, goes to the next candidate before the montage; an unchecked pre-check goes on (the final gate stays)", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ortuk-")), old = process.env.GITHUB_OUTPUT;
  process.env.GITHUB_OUTPUT = path.join(dir, "out.txt");
  try {
    const now = Date.parse("2026-11-29T10:00:00Z");
    const x = id => ({ id: id.padEnd(16, "0"), tur: "hesab", kind: "hesab", title: `Klip ${id}`, text: "Mətn.", menbeVideo: { file: "klip-menbe.mp4", kredit: "@a (Instagram)" } });
    const run = async (verilen, { olcu, on }) => {
      const state = SV.readState("/yoxdur", now), logs = [], onCalls = [];
      const hesab = async ({ dir: d }) => { const v = verilen.shift(); if (!v) return null; fs.writeFileSync(path.join(d, "klip-menbe.mp4"), "x"); return v; };
      const tapFn = async () => ({ sil: [AVTOBUS[0]], qutular: [AVTOBUS[0]], yol: "gemini+statik", ms: 900 });
      const args = { articles: [], env: { VIDEO_ACAR: "1", VIDEO_TUR: "hesab", GEMINI_API_KEY: "g" }, now, state, dir, log: s => logs.push(s), hesab, dunya: async () => null, maraqli: async () => null };
      let k = 0;
      const got = await SV.ortukluSec(args, { log: s => logs.push(s), tapFn, olcuFn: () => olcu(k++), onFn: async (f, plan, dur) => { onCalls.push([plan, dur]); return on(onCalls.length); } });
      return { got, state, logs, onCalls };
    };
    // Qısa klip (6,1 s — Rizespor, iş 46272031068): montaja getmir, növbəti.
    let r = await run([x("q1"), x("q2")], { olcu: k => ({ w: 720, h: 1280, dur: k === 0 ? 6.4 : 20 }), on: () => ({ ok: true }) });
    assert.equal(r.got?.id, x("q2").id, r.logs.join("\n"));
    assert.ok(r.state.skip[x("q1").id] && r.logs.some(s => /klip götürülmür \(klip 6\.4 s — videonun ən azı 8 s-i olmalıdır, klip təkrarlanmır\)/.test(s)), r.logs.join("\n"));
    // Təmizlənmiş kadrda örtük qalıb: montajdan əvvəl rədd, növbəti; yoxlamaya montajın planı gedir (delogo/yamaq və ya kəsim).
    r = await run([x("t1"), x("t2")], { olcu: () => ({ w: 720, h: 1280, dur: 20 }), on: n => (n === 1 ? { gecmir: "yad örtük qalıb: TV loqosu; yer: ortada; kadr 1 4 s" } : { ok: true }) });
    assert.equal(r.got?.id, x("t2").id);
    assert.ok(r.logs.some(s => /klip götürülmür \(montajdan əvvəl: təmizlənmiş kadrda yad örtük qalıb: TV loqosu; yer: ortada; kadr 1 4 s\)/.test(s)), r.logs.join("\n"));
    assert.ok(r.logs.some(s => /montajdan əvvəl yoxlandı: təmizlənmiş kadrlarda yad örtük yoxdur/.test(s)));
    // 9:16 klip tam endədir (2026-12-06): kəsimdən kənarda qalan örtük üçün filtr yoxdur — plan tam en kadrının özüdür.
    assert.ok(r.onCalls.every(([plan, dur]) => dur === 20 && (plan.kesim || plan.ortuk || plan.tamEn)), "montajın təmizləmə planı");
    // Tapma «yoxdur» desə də yoxlanır (Misir, iş 46277527771: ərəb altyazısını tapma görməmişdi, son qapı saxladı, pəncərə boş keçdi).
    {
      const state = SV.readState("/yoxdur", now), logs = [], onCalls = [], verilen = [x("m1"), x("m2")];
      const hesab = async ({ dir: d }) => { const v = verilen.shift(); if (!v) return null; fs.writeFileSync(path.join(d, "klip-menbe.mp4"), "x"); return v; };
      const args = { articles: [], env: { VIDEO_ACAR: "1", VIDEO_TUR: "hesab", GEMINI_API_KEY: "g" }, now, state, dir, log: s => logs.push(s), hesab, dunya: async () => null, maraqli: async () => null };
      const got = await SV.ortukluSec(args, { log: s => logs.push(s), tapFn: async () => ({ sil: [], qutular: [], yol: "gemini+statik", ms: 4000 }), olcuFn: () => ({ w: 960, h: 540, dur: 20 }),
        onFn: async () => (onCalls.push(1), onCalls.length === 1 ? { gecmir: "yad örtük qalıb: «ərəbcə altyazı»; kadr 2 10 s" } : { ok: true }) });
      assert.equal(got?.id, x("m2").id, logs.join("\n"));
      assert.equal(onCalls.length, 2);
      assert.ok(state.skip[x("m1").id] && logs.some(s => /klip götürülmür \(montajdan əvvəl: kadrda yad örtük qalıb: «ərəbcə altyazı»/.test(s)), logs.join("\n"));
      assert.ok(logs.some(s => /montajdan əvvəl yoxlandı: kadrlarda yad örtük yoxdur/.test(s)), logs.join("\n"));
    }
    // Yoxlanmadı (Gemini) — davam edir, son qapı yoxlayacaq.
    r = await run([x("g1")], { olcu: () => ({ w: 720, h: 1280, dur: 20 }), on: () => ({ gecmir: "Gemini cavab vermir — yoxlanmadı" }) });
    assert.equal(r.got?.id, x("g1").id);
    assert.ok(r.logs.some(s => /montajdan əvvəl yoxlanmadı \(Gemini cavab vermir — yoxlanmadı\); son qapı yoxlayacaq/.test(s)));
  } finally { if (old === undefined) delete process.env.GITHUB_OUTPUT; else process.env.GITHUB_OUTPUT = old; }
});

test("ortuk: the blurred patch has soft edges (alpha ramps up over YUMSAQ px) and covers the delogo area fully; a broken Gemini JSON still yields its boxes", async () => {
  const p = V.prepare(JSON.parse(fs.readFileSync(path.join(__dirname, "fixtures", "video-xeber.json"), "utf8")), { cats: [], footage: true });
  const o = V.ortukKlip({ file: "k.mp4", w: 576, h: 1024, cx: 0.5, d: 5 }, { sil: [{ x0: 0.3, y0: 0.44, x1: 0.68, y1: 0.5, tip: "loqo" }] }, p);
  const fc = V.clipFilter(o, 0), dl = o.ortuk.match(/delogo=x=(\d+):y=(\d+):w=(\d+):h=(\d+)/).slice(1).map(Number), q = o.yamaq[0];
  assert.ok(q.x <= dl[0] - VO.YUMSAQ && q.y <= dl[1] - VO.YUMSAQ && q.x + q.w >= dl[0] + dl[2] + VO.YUMSAQ && q.y + q.h >= dl[1] + dl[3] + VO.YUMSAQ, "yamağın tam bulanıq içi delogo-nu örtür");
  assert.ok(fc.includes(`format=yuva420p,geq=lum='lum(X\\,Y)':cb='cb(X\\,Y)':cr='cr(X\\,Y)':a='255*clip(min(min(X\\,W-1-X)\\,min(Y\\,H-1-Y))/${VO.YUMSAQ}\\,0\\,1)'`), fc);
  // Pozulmuş JSON (dırnaqlı yazı): qutular bir-bir oxunur.
  const raw = '{"ortukler": [{"tip": "altyazi", "x0": 0.1, "y0": 0.8, "x1": 0.9, "y1": 0.9, "yazi": "he said "no" "}, {"tip":"loqo","x0":0.02,"y0":0.02,"x1":0.1,"y1":0.07}]}';
  assert.deepEqual(VO.qutularXam(raw).map(b => [b.tip, b.y0]), [["altyazi", 0.8], ["loqo", 0.02]]);
  const g = await VO.gemini("x.mp4", { env: { GEMINI_API_KEY: "g" }, deps: { kadrlar: () => [Buffer.from("j")], kadrSor: async () => ({ yox: "cavab JSON deyil", raw }) } });
  assert.equal(g.qutular.length, 2);
  assert.equal(g.xamdan, true);
  assert.match(VO.PROMPT, /ən çox 30 simvolu, dırnaq işarəsi olmadan; ən çox 8 örtük/);
});

test("ortuk: the final gate stopped by the tool (Gemini can't check) leaves the «dinleme-alet-xetasi» mark, so the kept candidate is not burned; a clean pass leaves none", () => {
  const { spawnSync } = require("child_process");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ortuk-alet-"));
  fs.writeFileSync(path.join(dir, "video.json"), JSON.stringify({ title: "x", duration: 20, menbeVideo: { kredit: "Baku.es" } }));
  // Bu sınaq Gemini xətasını ayrıca yoxlayır, MP4 yaratmır.
  const env = { ...process.env, VIDEO_QARA: "0", GEMINI_API_KEY: "", GITHUB_OUTPUT: "" };
  const r = spawnSync(process.execPath, [path.resolve(".github/scripts/video-ortuk.cjs"), "yoxla", path.join(dir, "video.mp4"), path.join(dir, "video.json")], { env, encoding: "utf8" });
  assert.equal(r.status, 1, r.stdout + r.stderr);
  assert.match(r.stdout, /yoxlanmadı; video heç bir şəbəkəyə getmir/);
  assert.match(fs.readFileSync(path.join(dir, "dinleme-alet-xetasi"), "utf8"), /yad örtük: GEMINI_API_KEY yoxdur/);
  assert.equal(SV.saxlananNamized(dir, { skip: {} }, Date.now()), null, "alət xətasında namizəd yandırılmır");
  // Mənbə videosu yoxdur — keçir, nişan yoxdur.
  const d2 = fs.mkdtempSync(path.join(os.tmpdir(), "ortuk-alet-"));
  fs.writeFileSync(path.join(d2, "video.json"), JSON.stringify({ title: "x" }));
  const r2 = spawnSync(process.execPath, [path.resolve(".github/scripts/video-ortuk.cjs"), "yoxla", path.join(d2, "video.mp4"), path.join(d2, "video.json")], { env, encoding: "utf8" });
  assert.equal(r2.status, 0);
  assert.ok(!fs.existsSync(path.join(d2, "dinleme-alet-xetasi")));
});

test("ortuk: the second permanent sample — the projector clip (preview run 46297134004): text on the filmed device («DLP», «4K ULTRA HD») and the menu projected on the wall are scene text; Gemini's real OCR answer passes, the same text marked as an overlay is stopped", () => {
  const D = path.join(__dirname, "fixtures", "ortuk-proyektor"), n = JSON.parse(fs.readFileSync(path.join(D, "numune.json"), "utf8"));
  assert.equal(n.gozle, "kecir");
  const bizim = VO.assYazilar(fs.readFileSync(path.join(D, "video.ass"), "utf8")), ocr = JSON.parse(fs.readFileSync(path.join(D, "ocr-1.json"), "utf8"));
  const t = VO.tutusdur(ocr, bizim, n.vaxtlar);
  assert.equal(t.ok, true, JSON.stringify(t));
  assert.ok(t.say.sehne >= 10 && t.say.bizim >= 4, JSON.stringify(t.say));
  // Kod yumşalmayıb: eyni yazı «sehne: false» olsa yaddır.
  const yad = JSON.parse(JSON.stringify(ocr));
  for (const y of yad.kadrlar[0].yazilar) if (/DLP/.test(y.metn)) y.sehne = false;
  assert.match(VO.tutusdur(yad, bizim, n.vaxtlar).yox || VO.tutusdur(yad, bizim, n.vaxtlar).gecmir || "", /DLP/);
  // Təlimat: əşyanın, cihazın üzərindəki yazı və proyeksiya menyusu səhnədir; montaj yazısı və əşyanın loqosu nişan deyil.
  assert.match(VO.YOXLA_OCR, /cihazın və qablaşdırmanın üzərindəki marka və yazı/);
  assert.match(VO.YOXLA_OCR, /divara\s+salınan görüntüdə görünən menyu/);
  assert.match(VO.YOXLA_OCR, /montajda\s+qoyulan yazı .* səhnə deyil/s);
  assert.match(VO.YOXLA_OCR, /çəkilən əşyanın üzərindəki loqo nişan deyil/);
});

// Üz (koordinator, 2026-11-30; iş 46350760548): Mareskanın mətbuat konfransı, mənbə 480×852. «BEANYMAN SPORTS» nişanı danışanın sağ gözünün
// üstündə idi — bulanıq yamaq üzün yarısını örtdü və video getdi. Qutular həmin işin xeber.json-undandır; üz mənbə kadrından ölçülüb.
const ENSO_SIL = [{ x0: 0.55, y0: 0.16, x1: 0.85, y1: 0.26, tip: "kanal_adi", hereketli: false, yazi: "BEANYMAN SPORTS" },
  { x0: 0.25, y0: 0.68, x1: 0.75, y1: 0.78, tip: "altyazi", hereketli: true, yazi: "Can I say..." },
  { x0: 0.05, y0: 0.83, x1: 0.65, y1: 0.92, tip: "zolaq", hereketli: false, yazi: "FULL PRESS CONFERENCE ON" },
  { x0: 0.794, y0: 0.039, x1: 1, y1: 0.085, tip: "statik" }];
const ENSO_UZ = [{ x0: 0.1, y0: 0.05, x1: 0.72, y1: 0.55 }];
test("ortuk: an overlay sitting on a face is not «cleaned» — the clip is refused in the pick (same Gemini request returns the faces); faces unknown → a patch in the middle-top of the frame is refused; the final gate re-checks the geometry without Gemini", async () => {
  assert.match(VO.qerar(ENSO_SIL, ENSO_UZ).redd, /kanal_adi «BEANYMAN SPORTS» üzün üstündədir — təmizləmə əsas obyekti \(üzü\) korlayır/);
  // Üz başqa yerdədir — adi təmizləmə.
  assert.equal(VO.qerar(ENSO_SIL, [{ x0: 0.05, y0: 0.3, x1: 0.4, y1: 0.6 }]).sil.length, 4);
  // Üzlər bilinmir (Gemini cavab vermədi): orta-yuxarıdakı yama rədd, kənardakı və aşağıdakı zolaq təmizlənir.
  assert.match(VO.qerar(ENSO_SIL, null).redd, /üzlər bilinmir/);
  assert.equal(VO.qerar(ENSO_SIL.slice(1), null).sil.length, 3);
  // Gemini cavabı: «uzler» sahəsi yoxdursa — bilinmir (null), boş siyahı — üz yoxdur.
  assert.equal(VO.uzlerOf({ ortukler: [] }), null);
  assert.deepEqual(VO.uzlerOf({ uzler: [] }), []);
  assert.deepEqual(VO.uzlerOf({ uzler: [{ x0: 0.1, y0: 0.05, x1: 0.72, y1: 0.55 }, { x0: 2, y0: 0, x1: 1, y1: 1 }] }), ENSO_UZ);
  assert.match(VO.PROMPT, /"uzler"/);
  // tap: eyni Gemini sorğusu üzləri qaytarır → rədd.
  const r = await VO.tap("x.mp4", { env: {}, deps: { statik: () => ({ qutular: [] }), gemini: async () => ({ qutular: ENSO_SIL, uzler: ENSO_UZ }) } });
  assert.match(r.redd,/kanal_adi «BEANYMAN SPORTS» üzün üstündədir/);
  assert.deepEqual(r.danisiq, ENSO_SIL.slice(1));
  assert.deepEqual(r.uzler, ENSO_UZ);
  // Son qapı: xeber.json-dakı qutular ilə (Gemini yoxdur) — çıxış 1.
  const { spawnSync } = require("child_process");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ortuk-uz-"));
  fs.writeFileSync(path.join(dir, "video.json"), JSON.stringify({ title: "x", duration: 9, menbeVideo: true }));
  fs.writeFileSync(path.join(dir, "xeber.json"), JSON.stringify({ id: "e", ortuk: { sil: [{...ENSO_SIL[0],tip:"loqo"},...ENSO_SIL], uzler: ENSO_UZ, yol: "gemini+statik", say: 4 } }));
  const g = spawnSync(process.execPath, [path.resolve(".github/scripts/video-ortuk.cjs"), "yoxla", path.join(dir, "video.mp4"), path.join(dir, "video.json")], { env: { ...process.env, GEMINI_API_KEY: "", GITHUB_OUTPUT: "" }, encoding: "utf8" });
  assert.equal(g.status, 1, g.stdout + g.stderr);
  assert.match(g.stdout, /təmizləmə yaması üzün üstündədir \(loqo «BEANYMAN SPORTS»\); video heç bir şəbəkəyə getmir/);
});

// TMZ (koordinator, 2026-12-01; iş 46712808036): sağ yuxarıdakı «MrBeast's "Drive Around Earth in Lamborghini, Keep It"» yazısı klip boyu
// idi; montajdan əvvəlki yoxlama kadrı ortadan (cx 0,5) kəsdiyi üçün görmədi, montajın ağıllı kəsimi sağa sürüşdü, son qapı 0,3 s-də tutdu.
test("ortuk: the pre-montage check looks at the first frame too and crops every moment where the montage will (smart crop), not the middle", async () => {
  const cekilen = [];
  const planOf = t => ({ cx: t < 1 ? 0.85 : 0.5 });
  const r = await VO.onYoxla("tmz.mp4", { cx: 0.5 }, 25.1, { env: { GEMINI_API_KEY: "g" }, planOf,
    deps: { cek: (t, pl) => { cekilen.push([t, pl.cx]); return Buffer.from("k"); },
      kadrSor: async () => ({ j: { kadrlar: [{ kadr: 1, yazilar: [{ metn: "MrBeast's \"Drive Around Earth in Lamborghini, Keep It\"", box: [60, 700, 160, 980], sehne: false }] }] } }) } });
  assert.deepEqual(cekilen, [[0.3, 0.85], [5, 0.5], [12.6, 0.5], [20.1, 0.5]], "ilk kadr + 3 kadr, hər birinin öz kəsimi");
  assert.ok(r.ok && r.danisiq[0].metn.includes("Drive Around"));
  assert.equal(r.danisiq[0].t,0.3);
  // planOf xəta versə ortadakı plan qalır (yoxlama dayanmır).
  const c2 = [];
  await VO.onYoxla("k.mp4", { cx: 0.5 }, 20, { env: { GEMINI_API_KEY: "g" }, planOf: () => { throw new Error("ffmpeg"); },
    deps: { cek: (t, pl) => { c2.push(pl.cx); return Buffer.from("k"); }, kadrSor: async () => ({ yox: "Gemini cavab vermir" }) } });
  assert.deepEqual(c2, [0.5, 0.5, 0.5, 0.5]);
});

test("owner's item: foreign text over a face (Ronieutd «JAFARGULIYEV») is covered with a soft blur instead of rejected; other items still reject; the final gate accepts the marked box", () => {
  const yazi = { x0: 0.40, y0: 0.30, x1: 0.62, y1: 0.36, tip: "yazi", yazi: "JAFARGULIYEV" };
  const uz = [{ x0: 0.38, y0: 0.22, x1: 0.66, y1: 0.52 }];
  assert.match(VO.qerar([yazi], uz).redd, /üzün üstündədir/);
  const d = VO.qerar([yazi], uz, { uzOrt: true });
  assert.equal(d.redd, undefined);
  assert.equal(d.sil.length, 1); assert.equal(d.sil[0].uzUstu, true);
  // geniş «zolaq» (en ≥ 0,6; Ronieutd «JAFARGULIYEV»): alçaq (≤ 0,22) və kiçik (≤ 0,25) olsa sahibin elementində örtülür
  const zl = VO.qerar([{ x0: 0.05, y0: 0.3, x1: 0.95, y1: 0.4, tip: "zolaq", yazi: "JAFARGULIYEV" }], uz, { uzOrt: true });
  assert.equal(zl.redd, undefined); assert.equal(zl.sil[0].uzUstu, true);
  // sahib olmayan elementdə eyni zolaq rədd
  assert.match(VO.qerar([{ x0: 0.05, y0: 0.3, x1: 0.95, y1: 0.4, tip: "zolaq" }], uz).redd, /üzün üstündədir/);
  // hündür zolaq (0,3) sahibin elementində də rədd: üzü tam örtər
  assert.match(VO.qerar([{ x0: 0.05, y0: 0.25, x1: 0.95, y1: 0.55, tip: "zolaq" }], uz, { uzOrt: true }).redd, /üzün üstündədir/);
  const m = { sx: 1920, sy: 1080, ox: 420, oy: 0 };
  const f = VO.filtr(d.sil, m, 1080, 1920, 1600, "000000");
  assert.doesNotMatch(f, /delogo/, "üzün üstündə delogo yox — yalnız yumşaq bulanıq yamaq");
  assert.ok(VO.yamaqlar(d.sil, m, 1080, 1920, 1600).length >= 1);
  assert.match(VO.filtr([{ ...yazi }], m, 1080, 1920, 1600, "000000"), /delogo/, "adi qutu əvvəlki kimi");
});

test("Son OCR mətnləri saxlayır, eyni mətnli mənbə nişanını da ayrıca tapır", () => {
  const bizim = [{metn:"Xəbər kanalı",y0:.5,y1:.7,t0:0,t1:3}];
  const box = [520,50,610,620];
  const saxla = ["danisiq","altyazi","basliq","zolaq","reklam"].map(tip=>({tip,metn:"Qalan yazı",box}));
  const yoxla = artiq => VO.tutusdur({kadrlar:[{kadr:1,yazilar:[
    ...artiq, {tip:"diger",metn:bizim[0].metn,box}, ...saxla
  ]}]},bizim,[1],[],"",true);
  assert.deepEqual(yoxla([]).danisiq.map(b=>b.tip),saxla.map(b=>b.tip));
  for (const tip of ["loqo","su_nisani","kanal_adi"]) {
    const b={tip,box,metn:bizim[0].metn};
    assert.deepEqual(yoxla([b]).yad.map(b=>b.tip),[tip]);
    assert.ok(yoxla([{...b,sehne:true}]).ok);
    assert.ok(yoxla([{...b,metn:"8ulduz.az"}]).ok);
  }
});
