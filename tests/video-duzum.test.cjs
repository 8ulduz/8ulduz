// Videonun düzümü platformaların örtük maskaları ilə (sahib, 2026-11-29, Instagram-da «Şamaxı» videosunun ekran şəkli: «işarələdiyim
// hissələrdən istifadə edib aşağı çəkə bilərikmi yazıları?»). Kadrın hər mətni (ASS-dən: mövqe, hizalama, şrift ölçüsü və eni) maskaya
// qarşı yoxlanır ki, gələcək düzüm dəyişikliyi mətni Instagram-ın yazısının, düymələrinin altına və ya yan kəsilməyə salmasın.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs"), path = require("path");
const V = require("../.github/scripts/video-xeber.cjs");
const VO = require("../.github/scripts/video-ortuk.cjs");

const fixture = JSON.parse(fs.readFileSync(path.join(__dirname, "fixtures", "video-xeber.json"), "utf8"));
const W = 1080, H = 1920, PAY = 10;   // maskaya ən az 10 px

// ASS-dəki mətn hadisələrinin qutuları (çəkilişlər — \p1 — sayılmır; sonluqdan əvvəlki hadisələr).
function qutular(p) {
  const tl = V.timeline(p, null), ass = V.ass(p, tl);
  const styles = Object.fromEntries(ass.split("\n").filter(l => l.startsWith("Style: ")).map(l => {
    const f = l.slice(7).split(",");
    return [f[0], { size: +f[2], weight: /Black/.test(f[1]) ? "black" : "medium" }];
  }));
  const sec = x => { const [h, m, c] = x.split(":"); return +h * 3600 + +m * 60 + +c; };
  const out = [];
  for (const l of ass.split("\n").filter(x => x.startsWith("Dialogue: "))) {
    const f = l.split(","), st = styles[f[3]], text = f.slice(9).join(",");
    if (sec(f[1]) >= tl.outro[0] - 0.01 || /\\p1/.test(text)) continue;
    const pos = text.match(/\\move\([\d.]+,[\d.]+,([\d.]+),([\d.]+)/) || text.match(/\\pos\(([\d.]+),([\d.]+)\)/);
    if (!pos) continue;
    const an = +(text.match(/\\an(\d)/) || [0, 7])[1], fs_ = +(text.match(/\\fs(\d+)/) || [0, st.size])[1];
    const lines = text.replace(/\{[^}]*\}/g, "").split("\\N");
    const w = Math.max(...lines.map(s => V.textWidth(s, fs_, st.weight))), h = lines.length * fs_ * 1.17;
    const x = +pos[1], y = +pos[2];
    const x0 = an % 3 === 1 ? x : an % 3 === 2 ? x - w / 2 : x - w;
    const y0 = an >= 7 ? y : an >= 4 ? y - h / 2 : y - h;
    out.push({ stil: f[3], metn: lines.join(" ").slice(0, 40), x0, y0, x1: x0 + w, y1: y0 + h });
  }
  // Loqo şəkli (ffmpeg overlay): LF.textX, blok().logoY, hündürlük LF.logoH.
  const b = V.blok(p), lw = Math.round(V.LOGO.w * V.LF.logoH / V.LOGO.h);
  out.push({ stil: "loqo", metn: "8ULDUZ", x0: V.LF.textX, y0: b.logoY, x1: V.LF.textX + lw, y1: b.logoY + V.LF.logoH });
  return out;
}
// Maska pozuntuları: Instagram (ölçü: sahibin ekran şəkli) — alt yazı zonası, sağda düymə sütunu, hündür telefonda yan kəsilmə; lentin 4:5 kəsiyi.
function pozuntular(q) {
  const I = V.PLATFORMA.instagram, K = V.PLATFORMA.lent45, bad = [];
  if (q.y1 > I.alt - PAY) bad.push(`Instagram-ın hesab/izah zonası (y ${Math.round(q.y1)} > ${I.alt - PAY})`);
  if (q.y1 > I.sag.y && q.x1 > I.sag.x - PAY) bad.push(`düymə sütunu (x ${Math.round(q.x1)} > ${I.sag.x - PAY})`);
  if (q.x0 < I.yan + PAY || q.x1 > W - I.yan - PAY) bad.push(`yan kəsilmə (x ${Math.round(q.x0)}–${Math.round(q.x1)})`);
  if (q.y1 > K.alt + 1) bad.push(`lentin 4:5 kəsiyi (y ${Math.round(q.y1)} > ${K.alt})`);
  return bad;
}
const BASLIQLAR = ["Gəncədə avtobus aşıb", "“Şamaxı” öz meydanında qələbə qazandı", fixture.title,
  "Bakıda sosial şəbəkələrdə avtomobillərin sərfəli şərtlərlə satışı adı ilə vətəndaşları aldadan şəxs polis tərəfindən saxlanılıb"];

test("düzüm: every text in the frame stays clear of Instagram's own overlay (measured), the side crop of tall phones and the feed's 4:5 crop", () => {
  for (const title of BASLIQLAR) for (const menbe of [false, true]) {
    const p = V.prepare({ ...fixture, title, qisa: "" }, { cats: [], footage: true, menbe });
    const qs = qutular(p);
    assert.ok(qs.some(q => q.stil === "Head") && qs.some(q => q.stil === "Cap"), "başlıq və altyazı yoxlanır");
    for (const q of qs) assert.deepEqual(pozuntular(q), [], `${title.slice(0, 24)} (mənbə ${menbe}): ${q.stil} «${q.metn}»`);
  }
});

test("düzüm: the block sits low — the line 1645 (was 1560), ≥ 40 px above Instagram's account row; no source/credit line unless VIDEO_MENBE=1", () => {
  const p = V.prepare({ ...fixture, title: BASLIQLAR[1] }, { cats: [], footage: true }), b = V.blok(p);
  assert.equal(b.lineY, 1645);
  assert.ok(V.PLATFORMA.instagram.alt - (b.lineY + V.LF.thick) >= 40);
  // Sahibin işarələdiyi üç yer: başlıqla altyazı arası sıxdır, kredit sətri yoxdur, kreditdən Instagram-a qədər boş zolaq yoxdur.
  assert.ok(b.capTop - b.headBottom <= 12 && p.menbe === false && !qutular(p).some(q => q.stil === "Small"));
  // 3 sətirlik 96 başlıqda blokun yuxarısı köhnə düzümdən (loqo y 1037) ≥ 100 px aşağıdadır — altyazının böyüməsi çıxılmaqla (sahib,
  // 2026-12-06: «altda gedən yazı çox kiçikdir. oxunmur. şriftləri 2 dəfə böyüt» — 42 → 84, iki sətir 98 → 197 px). Blok yalnız
  // altyazının artımı qədər qalxır, başqa heç nə qalxmır.
  const capArtim = Math.round(2 * V.CAPF.size * 1.17) - Math.round(2 * 42 * 1.17);
  assert.ok(p.head.lines.length === 3 && capArtim === 99 && b.logoY >= 1037 + 100 - capArtim, `loqo y ${b.logoY}`);
  // Mənbə açarı: VIDEO_MENBE=1 — sətir qayıdır, xətt onun üçün qalxır.
  assert.equal(V.menbeAcik({ VIDEO_MENBE: "1" }), true);
  assert.equal(V.menbeAcik({}), false);
  // Rəsmi reklam zonası (Meta Reels: alt 35%) yalnız müqayisə üçündür: adi post üçün rəsmi rəqəm yoxdur, blok ona sığmır (bilərəkdən).
  assert.ok(V.PLATFORMA.reklam.alt < b.capTop && /reklam/.test(V.PLATFORMA.reklam.olcu));
});

test("yad örtük: a burned-in band low in the clip is pushed out of the frame by a small zoom (≤ 1.35, top kept) instead of a dark panel", () => {
  const p = V.prepare({ ...fixture, title: BASLIQLAR[1] }, { cats: [], footage: true }), blokUst = V.blok(p).fadeTop;
  // Avtobus klipi (Maraqlı TV, 2026-11-29): şaquli 720×1280, zolaq y 0,755–0,885.
  const c = { w: 720, h: 1280, cx: 0.5 }, m = VO.xerite(c, W, H, false);
  const sil = [{ x0: 0, y0: 0.755, x1: 1, y1: 0.885, tip: "zolaq", zolaq: true }, { x0: 0.05, y0: 0.035, x1: 0.2, y1: 0.12, tip: "loqo" }];
  const k = VO.zum(sil, m, W, H, blokUst);
  assert.ok(k && k.z > 1 && k.z <= VO.ZUM_MAX && k.oy === 0 && k.sx >= W && k.sy >= H, JSON.stringify(k));
  assert.ok(0.755 * k.sy >= H, "zolağın üstü kadrın altından çıxır");
  const fl = VO.filtr(sil, k, W, H, blokUst, "0B1426");
  assert.ok(!/drawbox/.test(fl) && /delogo/.test(fl), `panel yoxdur, loqo silinir: ${fl}`);
  // Zolaq ortadadırsa (y 0,5) böyütmə kadrın yarısını aparardı — panel qalır.
  assert.equal(VO.zum([{ ...sil[0], y0: 0.5, y1: 0.62 }], m, W, H, blokUst), null);
  assert.match(VO.filtr([{ ...sil[0], y0: 0.5, y1: 0.95 }], m, W, H, blokUst, "0B1426"), /drawbox/);
  // ffmpeg: böyüdülmüş klip öz xəritəsi ilə kəsilir; VIDEO_ZUM=0 — həmişə panel.
  const tl = V.timeline(p, null), clips = [{ file: "m.mp4", w: 720, h: 1280, dur: 30 }];
  const args = V.ffmpegArgs({ tl, assFile: "v.ass", logo: "l.png", voiceFile: null, out: "o.mp4", clips, p, ortuk: { file: "m.mp4", sil } });
  const fc = args[args.indexOf("-filter_complex") + 1];
  assert.match(fc, new RegExp(`scale=${k.sx}:${k.sy}:flags=bicubic,crop=1080:1920:${k.ox}:0,delogo`));
  const o = process.env.VIDEO_ZUM; process.env.VIDEO_ZUM = "0";
  try {
    const fc0 = V.ffmpegArgs({ tl, assFile: "v.ass", logo: "l.png", voiceFile: null, out: "o.mp4", clips, p, ortuk: { file: "m.mp4", sil } });
    assert.match(fc0[fc0.indexOf("-filter_complex") + 1], /drawbox=x=0:y=\d+/);
  } finally { if (o === undefined) delete process.env.VIDEO_ZUM; else process.env.VIDEO_ZUM = o; }
});
