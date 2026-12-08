// Üz kəsilmir (sahib, 2026-12-01: «Dünyanın ən uca qadını videoda insanın üzünün yarısı görünür. Belə video olar?»; iş 46622276694 —
// @bpthaber, 540×540 müsahibə, ağıllı kəsim pəncərəni hərəkətə görə sağa qoydu, danışanın üzü sol kənarda yarıya bölündü).
// Üz qutuları yad örtük tapmasındandır (xeber.json ortuk.uzler; əlavə Gemini sorğusu yoxdur).
const test = require("node:test");
const assert = require("node:assert/strict");
const V = require("../.github/scripts/video-xeber.cjs");

// Rümeysa klipinin tapmasının verdiyi üz (iş 46622276694, xeber.json): x 0,35–0,77.
const RUMEYSA = { file: "klip-menbe.mp4", w: 540, h: 540 }, RUZ = [{ x0: 0.35, y0: 0.55, x1: 0.77, y1: 0.65 }];
const pencere = (c, cx) => { const sw = Math.round(V.H * c.w / c.h / 2) * 2, x = Math.max(0, Math.min(sw - V.W, Math.round(cx * sw - V.W / 2))); return [x / sw, (x + V.W) / sw]; };

// Kəsim həddi 15% (koordinator, 2026-12-03; Muş, iş 47063199239): kvadrat Rümeysa klipi (44%) artıq kəsilmir — tam en. Pəncərənin üzə
// görə yeri 9:16-ya yaxın şaquli mənbədə (700×1080: 13%) yoxlanır.
const YAXIN = { file: "klip-menbe.mp4", w: 700, h: 1080 }, YUZ = [{ x0: 0.05, y0: 0.2, x1: 0.3, y1: 0.4 }];

test("üz: a square source (Rümeysa, 44% lost) is never cropped even though her face fits — full width", () => {
  const q = V.uzKesim({ ...RUMEYSA, cx: 0.75 }, RUZ);
  assert.equal(q.tamEn, true);
  assert.equal(q.uzSebeb, "9:16 kəsim mənbə kadrının 44%-ni atardı (hədd 15%)");
  assert.equal(V.cerceve({ ...RUMEYSA, cx: 0.75 }, RUZ).tamEn, true);
  assert.equal(V.uzSigir(RUMEYSA, RUZ), false, "pəncərənin yeri (focusOf) hesablanmır");
});

test("üz: in a near-vertical source the 9:16 window takes the whole face — a motion window that would halve it moves onto it", () => {
  const evvel = pencere(YAXIN, 0.75);
  assert.ok(evvel[0] > YUZ[0].x0, `əvvəl: pəncərə ${evvel.map(x => x.toFixed(2))} üzün solunu (0,05) kəsirdi`);
  const q = V.uzKesim({ ...YAXIN, cx: 0.75 }, YUZ);
  assert.ok(!q.tamEn && q.cx < 0.75, JSON.stringify(q));
  const [a, b] = pencere(YAXIN, q.cx);
  assert.ok(a <= YUZ[0].x0 - V.UZ_KENAR + 0.005 && b >= YUZ[0].x1 + V.UZ_KENAR - 0.005, `sonra: pəncərə ${a.toFixed(2)}–${b.toFixed(2)} üzü (0,05–0,30) tam içinə alır`);
  assert.deepEqual(V.uzKesim({ ...YAXIN, cx: 0.45 }, YUZ).cx, 0.45, "hərəkətin pəncərəsi üzü onsuz da alırsa yeri dəyişmir");
});

test("üz: faces that do not fit (two people, a wide shot) — no crop, the full width over its blurred copy", () => {
  const genis = { file: "k.mp4", w: 1920, h: 1080, cx: 0.5 }, iki = [{ x0: 0.1, y0: 0.2, x1: 0.2, y1: 0.4 }, { x0: 0.8, y0: 0.2, x1: 0.9, y1: 0.4 }];
  const q = V.uzKesim(genis, iki);
  assert.equal(q.tamEn, true, q.uzSebeb);
  assert.equal(V.uzKesim(genis, []), null, "üz yoxdur — uzKesim pəncərə vermir (cerceve: tam en, video-cerceve.test.cjs)");
  assert.equal(V.uzKesim(genis, null), null, "üzlər bilinmir — uzKesim pəncərə vermir (cerceve: tam en)");
  assert.equal(V.uzKesim({ file: "v.mp4", w: 720, h: 1280 }, iki), null, "şaquli klip kəsilmir");
  const m = V.tamEnXerite(genis);
  assert.deepEqual([m.sx, m.sy, m.ox, m.oy], [1080, 608, 0, -656], "blok bilinmirsə kadr enində, şaquli ortada");
  assert.deepEqual(V.tamEnXerite({ ...genis, blokUst: 1104 }).oy, -496, "blok varsa kadrın altı blokun yuxarı sərhədinə (1104) dirənir");
  assert.ok(V.uzlerGorunur(m, iki), "tam en kadrında üzlər görünür");
  // ffmpeg: kadr kəsilmir, fonda bulanıq nüsxə.
  const fixture = require("./fixtures/video-xeber.json"), p = V.prepare(fixture, { footage: true }), tl = V.timeline(p, null);
  const args = V.ffmpegArgs({ tl, assFile: "v.ass", logo: "L.png", out: "o.mp4", clips: [{ ...genis, dur: 20 }], p, uz: { file: "k.mp4", uzler: iki } });
  const fc = args[args.indexOf("-filter_complex") + 1];
  assert.match(fc, /split=2\[f0a\]\[f0b\];\[f0b\]scale=1080:1920:force_original_aspect_ratio=increase:flags=bicubic,crop=1080:1920,scale=270:480,boxblur=8:2,scale=1080:1920:flags=bicubic,eq=brightness=-0\.08\[f0g\];\[f0a\]scale=1080:608:flags=bicubic\[f0o\];\[f0g\]\[f0o\]overlay=0:\d+,/);
  // Kadrın altı blokun yuxarısındadır (blok().lineTop; 2026-12-06-dək fadeTop — sahib: «altda xeyli boş yer qalır»). Əvvəl altyazı 84 ilə (sahib, 2026-12-06: «şriftləri 2 dəfə böyüt») blok ~100 px
  // hündürdür: kadr 496-dan 397-yə qalxdı — rəqəm blokdan hesablanır.
  assert.ok(fc.includes(`[f0g][f0o]overlay=0:${Math.floor(V.blok(p).lineTop / 2) * 2 - 608},`), `kadr blokun dərhal üstündə: ${V.blok(p).lineTop}`);
  assert.doesNotMatch(fc, /\[0:v\][^;]*crop=1080:1920:\d+:0/, "9:16 kəsimi yoxdur");
  // Kvadrat mənbə (Rümeysa) üz sığsa da tam en; 9:16-ya yaxın şaquli mənbədə üzə görə kəsim: pəncərə uzKesim-in yerində.
  const r2 = V.ffmpegArgs({ tl, assFile: "v.ass", logo: "L.png", out: "o.mp4", clips: [{ ...RUMEYSA, dur: 20 }], p, focus: () => 0.75, uz: { file: RUMEYSA.file, uzler: RUZ } });
  assert.doesNotMatch(r2[r2.indexOf("-filter_complex") + 1], /\[0:v\][^;]*crop=1080:1920:\d+:0/, "kvadrat mənbədə 9:16 kəsimi yoxdur");
  const a2 = V.ffmpegArgs({ tl, assFile: "v.ass", logo: "L.png", out: "o.mp4", clips: [{ ...YAXIN, dur: 20 }], p, focus: () => 0.75, uz: { file: YAXIN.file, uzler: YUZ } });
  const x = +a2[a2.indexOf("-filter_complex") + 1].match(/scale=1244:1920:flags=bicubic,crop=1080:1920:(\d+):0/)[1];
  assert.ok(x / 1244 <= YUZ[0].x0 && (x + 1080) / 1244 >= YUZ[0].x1, `kəsim ${x}`);
});

test("üz: cleaning a foreign overlay never zooms or shifts the crop onto half a face; in full width no zoom at all", () => {
  const sil = [{ x0: 0.29, y0: 0.72, x1: 0.51, y1: 1, tip: "loqo", hereketli: false, yazi: "İHA" }];
  // ortukKlip-in öz yoxlaması: kəsilmiş giriş verilsə belə böyütmə üzü kəsmir (cerceve kvadrat mənbəni artıq kəsmir — tam en, yuxarıda).
  const c = { ...RUMEYSA, d: 5, ss: 0, cx: 0.601, uzler: RUZ };
  const o = V.ortukKlip(c, { file: RUMEYSA.file, sil }, null);
  const m = o.kesim || { sx: 1920, sy: 1920, ox: Math.round(o.cx * 1920 - 540), oy: 0 };
  assert.ok(V.uzlerGorunur(m, RUZ), JSON.stringify({ cx: o.cx, kesim: o.kesim }));
  const t = V.ortukKlip({ ...c, tamEn: true }, { file: RUMEYSA.file, sil }, null);
  assert.equal(t.kesim, undefined, "tam en kadrında böyütmə yoxdur");
});
