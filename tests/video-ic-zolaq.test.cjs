// İç zolaq (sahib, 2026-12-06, Instagram ekran şəkli: «bəzi videolar çox kiçik olur. belə olmasın»; iş 47614860755, Çekmeköy — Sabah-ın
// 1920×1080 faylında real görüntü ortada idi, yanlarda onun öz bulanıq nüsxəsi faylın içinə bişmişdi; biz faylı bütöv tam en verdik və
// real görüntü 1080×1920 kadrın 662×608-i oldu). Mənbənin içindəki qara və ya bulanıq zolaq tapılır və kəsilir; şübhədə kəsilmir.
// Real ölçü: tests/fixtures/ic-zolaq-profil.json (Çekmeköy — zolaq var; Zelenski — yoxdur). Bu testlər yumşaldılmır.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const V = require("../.github/scripts/video-xeber.cjs");
const PROFIL = require("./fixtures/ic-zolaq-profil.json");

// Sintetik kadrlar (boz, fw×fh): toxum ilə təsadüfi toxuma — real görüntü; hamar — bulanıq zolaq; 0 — qara zolaq.
function kadrlar({ fw = 320, fh = 180, n = 8, x0 = 0, x1 = fw, y0 = 0, y1 = fh, zolaq = "bulaniq", toxum = 7, direk = null }) {
  let s = toxum;
  const rnd = () => { s = (s * 1103515245 + 12345) & 0x7fffffff; return s / 0x7fffffff; };
  const buf = new Uint8Array(n * fw * fh);
  for (let k = 0; k < n; k++) for (let y = 0; y < fh; y++) for (let x = 0; x < fw; x++) {
    const ic = x >= x0 && x < x1 && y >= y0 && y < y1, i = k * fw * fh + y * fw + x;
    if (ic) buf[i] = 40 + Math.round(rnd() * 170);
    else buf[i] = zolaq === "qara" ? 0 : Math.round(90 + 30 * Math.sin((x + y + k * 3) / 40));   // hamar, yavaş dəyişən
    if (direk && x === direk) buf[i] = 250;   // təbii səhnədə tək şaquli dirək
  }
  return { buf, fw, fh };
}

test("iç zolaq: real Çekmeköy profili — sərhəd 61 və 257-ci sütunda (enin 19–80%-i), Zelenski profilində zolaq yoxdur", () => {
  const c = V.icEksen(PROFIL.cek.G, PROFIL.cek.Lp, PROFIL.cek.fw);
  assert.ok(c, "Çekmeköy: zolaq tapılmadı");
  assert.deepEqual([c.a, c.b], [PROFIL.cek.gozle.a, PROFIL.cek.gozle.b]);
  assert.ok(c.tepe >= 10 && c.zolaq / c.ref <= V.ICZ.duz, JSON.stringify(c));
  assert.equal(V.icEksen(PROFIL.zel.G, PROFIL.zel.Lp, PROFIL.zel.fw), null, "Zelenski: tam kadr kəsilmir (pencəyin kənarları sərhəd sayılmır)");
});

test("iç zolaq: bulanıq və qara yan zolaq, qara üst-alt zolaq tapılır; tam kadr, tək tərəfli və asimmetrik zolaq, tək dirək kəsilmir", () => {
  let b = kadrlar({ x0: 61, x1: 257 });
  let r = V.icZolaqOxu(b.buf, b.fw, b.fh);
  assert.ok(r && Math.abs(r.x0 - 61 / 320) < 1e-9 && Math.abs(r.x1 - 257 / 320) < 1e-9 && r.y0 === 0 && r.y1 === 1 && r.xett >= 0.9, JSON.stringify(r));
  b = kadrlar({ x0: 70, x1: 250, zolaq: "qara" });
  r = V.icZolaqOxu(b.buf, b.fw, b.fh);
  assert.ok(r && Math.abs(r.x0 - 70 / 320) < 1e-9 && Math.abs(r.x1 - 250 / 320) < 1e-9, JSON.stringify(r));
  // Şaquli faylın içində üfüqi video (üst-alt qara zolaq; TikTok-dan gələn klip kimi).
  b = kadrlar({ fw: 180, fh: 320, y0: 100, y1: 220, zolaq: "qara" });
  r = V.icZolaqOxu(b.buf, b.fw, b.fh);
  assert.ok(r && r.x0 === 0 && r.x1 === 1 && Math.abs(r.y0 - 100 / 320) < 1e-9 && Math.abs(r.y1 - 220 / 320) < 1e-9, JSON.stringify(r));
  // Kəsilmir: tam kadr; yalnız bir tərəfdə zolaq; zolaqlar asimmetrikdir (61 və 120); tam kadrda tək parlaq dirək.
  for (const [ad, o] of [["tam kadr", {}], ["tək tərəf", { x0: 61 }], ["asimmetrik", { x0: 61, x1: 200 }], ["dirək", { direk: 61 }]]) {
    b = kadrlar(o);
    assert.equal(V.icZolaqOxu(b.buf, b.fw, b.fh), null, ad);
  }
  // Ensiz zolaq (enin 6%-dən az) kəsilmir — kənardakı bir neçə piksel üçün kadr dəyişmir.
  b = kadrlar({ x0: 12, x1: 308 });
  assert.equal(V.icZolaqOxu(b.buf, b.fw, b.fh), null, "ensiz zolaq");
});

test("iç zolaq: kəsr mənbənin pikselinə — sərhəddən 1 kiçik piksel içəri, cüt ölçü; qutular kəsilmiş kadra çevrilir, zolaqdakı qutu düşür", () => {
  const c = { w: 1920, h: 1080 }, ic = V.icPiksel({ x0: 61 / 320, x1: 257 / 320, y0: 0, y1: 1 }, c, 320, 180);
  assert.deepEqual(ic, { x: 372, y: 0, w: 1164, h: 1080, W0: 1920, H0: 1080, pay: 61 });
  assert.ok(ic.x >= 61 / 320 * 1920 && ic.x + ic.w <= 257 / 320 * 1920 && ic.x % 2 === 0 && ic.w % 2 === 0);
  // Yad örtük: sağ zolaqdakı loqo düşür, real görüntünün içindəki loqo yeni kəsrlə qalır; üz də çevrilir.
  const sil = [{ x0: 0.85, y0: 0.05, x1: 0.95, y1: 0.12, tip: "loqo" }, { x0: 0.5, y0: 0.8, x1: 0.6, y1: 0.9, tip: "loqo" }];
  const yeni = V.icQutular(sil, ic);
  assert.equal(yeni.length, 1);
  assert.ok(Math.abs(yeni[0].x0 - (0.5 * 1920 - 372) / 1164) < 1e-9 && yeni[0].y0 === 0.8 && yeni[0].tip === "loqo", JSON.stringify(yeni));
  assert.equal(V.icQutu({ x0: 0.1, y0: 0.1, x1: 0.15, y1: 0.2 }, ic), null, "sol zolaqdakı qutu düşür");
  assert.equal(V.icQutular(sil, null), sil, "iç zolaq yoxdursa qutular dəyişmir");
});

test("iç zolaq: montajda real görüntü kəsilir (crop), tam en kadrı onun ölçüsü ilə qurulur — Çekmeköy 662×608 əvəzinə kadrın bütün eni", () => {
  const fixture = require("./fixtures/video-xeber.json"), p = V.prepare(fixture, { footage: true }), tl = V.timeline(p, null);
  const ic = { x: 372, y: 0, w: 1164, h: 1080, W0: 1920, H0: 1080, pay: 61 };
  const klip = { file: "klip-menbe.mp4", w: ic.w, h: ic.h, dur: 18, ic };
  const sil = [{ x0: 0.85, y0: 0.05, x1: 0.95, y1: 0.12, tip: "loqo", hereketli: false }];
  const args = V.ffmpegArgs({ tl, assFile: "v.ass", logo: "L.png", out: "o.mp4", clips: [klip], p, ortuk: { file: klip.file, sil } });
  const fc = args[args.indexOf("-filter_complex") + 1];
  assert.match(fc, /\[0:v\]fps=30,trim=duration=[\d.]+,setpts=PTS-STARTPTS,crop=1164:1080:372:0,split=2\[f0a\]\[f0b\]/);
  // Real görüntü 1164×1080 (≈1,08:1): tam en, eni 1080-ə qədər; blokun üstünə sığmırsa blokun üstündəki yerə kiçilir — yenə də köhnə 662-dən enli.
  const m = fc.match(/\[f0a\]scale=(\d+):(\d+):flags=bicubic\[f0o\];\[f0g\]\[f0o\]overlay=(\d+):(\d+)/);
  assert.ok(m, fc.slice(0, 500));
  const [kw, kh, , ky] = m.slice(1).map(Number);
  assert.ok(kw >= 900 && ky + kh === Math.floor(V.blok(p).lineTop / 2) * 2, `kadr ${kw}×${kh}, y ${ky} — altı blokun yuxarısındadır (2026-12-06)`);
  // Sağ zolaqdakı loqo kəsilmiş kadrda yoxdur — delogo/yamaq qoyulmur.
  assert.doesNotMatch(fc, /delogo/);
  // İç zolaq yoxdursa süzgəc əvvəlki kimidir (crop yoxdur).
  const adi = V.ffmpegArgs({ tl, assFile: "v.ass", logo: "L.png", out: "o.mp4", clips: [{ file: "k.mp4", w: 1920, h: 1080, dur: 18 }], p });
  assert.doesNotMatch(adi[adi.indexOf("-filter_complex") + 1], /crop=\d+:\d+:\d+:\d+,split/);
});

test("iç zolaq: ffmpeg kadrları klip boyu götürür (≤ 24 kadr, en 320, boz); VIDEO_IC_ZOLAQ=0 və ölçüsüz klip yoxlanmır, xəta — null", () => {
  const cagiris = [];
  const b = kadrlar({ x0: 61, x1: 257 });
  const run = (cmd, args) => { cagiris.push([cmd, ...args]); return { status: 0, stdout: Buffer.from(b.buf) }; };
  const r = V.icZolaqOf({ file: "m.mp4", w: 1920, h: 1080, dur: 18 }, { run });
  assert.deepEqual(r && [r.x, r.w, r.h], [372, 1164, 1080]);
  const a = cagiris[0];
  assert.equal(a[0], "ffmpeg");
  assert.ok(a.includes("-ss") && a[a.indexOf("-ss") + 1] === "0.5", "ilk 0,5 s (keçid) atlanır");
  assert.match(a[a.indexOf("-vf") + 1], /^fps=1\.371,scale=320:180,format=gray$/);
  assert.equal(a[a.indexOf("-frames:v") + 1], "24");
  assert.equal(V.icZolaqOf({ file: "m.mp4", w: 0, h: 0 }, { run }), null);
  assert.equal(V.icZolaqOf({ file: "m.mp4", w: 1920, h: 1080, dur: 18 }, { run: () => ({ status: 1, stdout: Buffer.alloc(0) }) }), null);
  const o = process.env.VIDEO_IC_ZOLAQ; process.env.VIDEO_IC_ZOLAQ = "0";
  try { assert.equal(V.icZolaqOf({ file: "m.mp4", w: 1920, h: 1080, dur: 18 }, { run }), null); }
  finally { if (o === undefined) delete process.env.VIDEO_IC_ZOLAQ; else process.env.VIDEO_IC_ZOLAQ = o; }
});
