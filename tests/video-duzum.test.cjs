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
// Təhlükəsiz zona (sahib, 2026-12-06; PLATFORMA.zona — Meta Reels alt 300 px, TikTok/Shorts sağ düymə sütunu): mətn y ≤ zona.alt, x ≤ zona.sag.
function pozuntular(q) {
  const I = V.PLATFORMA.instagram, K = V.PLATFORMA.lent45, Z = V.PLATFORMA.zona, bad = [];
  if (q.y1 > Z.alt) bad.push(`təhlükəsiz zonanın altı (y ${Math.round(q.y1)} > ${Z.alt})`);
  if (q.x1 > Z.sag) bad.push(`təhlükəsiz zonanın sağı (x ${Math.round(q.x1)} > ${Z.sag})`);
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
    // 2 sətrə sığmayan başlıq (qısa başlıq yoxdur): video hazırlanmır (sahib, 2026-12-06).
    if (!V.basliqSigir(title)) { assert.throws(() => V.prepare({ ...fixture, title, qisa: "" }, { cats: [], footage: true, menbe }), e => e.qapi === true); continue; }
    const p = V.prepare({ ...fixture, title, qisa: "" }, { cats: [], footage: true, menbe });
    const qs = qutular(p);
    assert.ok(qs.some(q => q.stil === "Head") && !qs.some(q => q.stil === "Cap"), "başlıq var, altyazı yoxdur");
    for (const q of qs) assert.deepEqual(pozuntular(q), [], `${title.slice(0, 24)} (mənbə ${menbe}): ${q.stil} «${q.metn}»`);
  }
});

// Blok (sahib, 2026-12-06: «altyazı ümumiyyətlə olmasın. onda yazılar aşağı düşər. üstüstə minmək də olmaz»): xətt təhlükəsiz zonanın
// alt sərhədindədir (1614 + 6 = 1620), başlıq xəttin üstündə (altyazı yeri yoxdur), blok altyazılı düzümdən (2 sətir 84 + aralar) aşağıdadır.
test("düzüm: the block sits low on the safe zone's edge — the line ends at y 1620, the headline right above it; no caption slot, no source/credit line unless VIDEO_MENBE=1", () => {
  const p = V.prepare({ ...fixture, title: BASLIQLAR[1] }, { cats: [], footage: true }), b = V.blok(p);
  assert.equal(b.lineY, 1614);
  assert.equal(b.lineY + V.LF.thick, V.PLATFORMA.zona.alt);
  assert.ok(V.PLATFORMA.instagram.alt - (b.lineY + V.LF.thick) >= 40);
  assert.ok(b.headBottom === b.lineY - V.LF.headGap && !("capTop" in b) && p.menbe === false && !qutular(p).some(q => q.stil === "Small"));
  // Köhnə düzümdə (altyazı 2 × 84, xətt 1645) eyni 2 sətirlik başlığın altı 1428-də idi; indi xəttə qədər enir.
  assert.ok(b.headBottom > 1428, `başlığın altı ${b.headBottom}`);
  // Mənbə açarı: VIDEO_MENBE=1 — sətir qayıdır, xətt onun üçün qalxır.
  assert.equal(V.menbeAcik({ VIDEO_MENBE: "1" }), true);
  assert.equal(V.menbeAcik({}), false);
  // Rəsmi reklam zonası (Meta Reels: alt 35%) yalnız müqayisə üçündür: adi post üçün rəsmi rəqəm yoxdur, blok ona sığmır (bilərəkdən).
  assert.ok(V.PLATFORMA.reklam.alt < b.lineY && /reklam/.test(V.PLATFORMA.reklam.olcu));
  assert.match(V.PLATFORMA.zona.olcu, /Meta Reels/);
});

test("yad örtük: a burned-in band low in the clip is pushed out of the frame — by a small zoom (≤ 1.35) in a 9:16 window crop, by moving the full-width window up in a tall clip — instead of a dark panel", () => {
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
  // ffmpeg (koordinator, 2026-12-06 — Marksofon): 9:16 klip artıq ekranı doldurmur, tam endədir; böyütmənin (zum — 9:16 pəncərə kəsimi
  // olan kliplərdə qalır) əvəzi: görünən pəncərə (blokun yuxarısına qədər) zolağın üstünə çəkilir — zolaq kəsimlə çıxır, panel yoxdur,
  // yuxarıdakı loqonun görünən hissəsi silinir. Zolaq ortadadırsa (pəncərənin içində, blokun üstündə) delogo və bulanıq yamaqla silinir.
  const tl = V.timeline(p, null), clips = [{ file: "m.mp4", w: 720, h: 1280, dur: 30 }];
  const args = V.ffmpegArgs({ tl, assFile: "v.ass", logo: "l.png", voiceFile: null, out: "o.mp4", clips, p, ortuk: { file: "m.mp4", sil } });
  const fc = args[args.indexOf("-filter_complex") + 1];
  const kh = Math.floor(V.blok(p).lineTop / 2) * 2, oy = Math.floor((0.755 * H - kh) / 2) * 2;
  assert.ok(fc.includes(`[f0a]scale=1080:1920:flags=bicubic,crop=1080:${kh}:0:${oy}[f0o];[f0g][f0o]overlay=0:0,delogo=`), fc.slice(0, 500));
  assert.ok(oy + kh <= 0.755 * H && 0.12 * H > oy && !/drawbox/.test(fc), "zolaq pəncərədən kənardadır, loqo silinir, panel yoxdur");
  const orta = V.ffmpegArgs({ tl, assFile: "v.ass", logo: "l.png", voiceFile: null, out: "o.mp4", clips, p, ortuk: { file: "m.mp4", sil: [{ ...sil[0], y0: 0.5, y1: 0.62 }] } });
  const of = orta[orta.indexOf("-filter_complex") + 1];
  assert.ok(/delogo=x=\d+:y=\d+/.test(of) && /\[y0_0b\]crop=/.test(of) && !/drawbox/.test(of), "ortadakı zolaq delogo + bulanıq yamaqla silinir");
});

// Sahibin 2026-12-06 qaydası bir yerdə («başlığa 2 sətir (şrift ona uyğunlaşsın) altyazı ümumiyyətlə olmasın. onda yazılar aşağı düşər.
// üstüstə minmək də olmaz»), saat dondurulub: uzun başlıq 2 sətrə sığır, şrift hədlərdədir, altyazı yoxdur, hər yazı təhlükəsiz zonadadır,
// sətirlər üst-üstə minmir, yazı kadrla kəsişmir (tam en kadrın altı ≤ blokun yuxarısı ≤ hər yazının yuxarısı).
test("2026-12-06: long headline in ≤ 2 lines, size within 64…88, no caption, every text in the safe zone, lines never overlap, text never on the frame", () => {
  const { mock } = require("node:test");
  mock.timers.enable({ apis: ["Date"], now: Date.parse("2026-12-06T10:00:00Z") });
  try {
    const uzun = "Astarada qəza nəticəsində 5 kəndin qaz təchizatı dayandırılıb";
    for (const [title, qisa] of [[BASLIQLAR[0], ""], [BASLIQLAR[1], ""], [uzun, ""], [BASLIQLAR[3], "Avtomobil satışı adı ilə dələduzluq"]]) {
      const p = V.prepare({ ...fixture, title, qisa }, { cats: [], footage: true }), b = V.blok(p);
      assert.ok(p.head.lines.length >= 1 && p.head.lines.length <= V.BASLIQ.setir, `${title}: ${p.head.lines.length} sətir`);
      assert.ok(p.head.size >= V.BASLIQ.min && p.head.size <= V.BASLIQ.max, `${title}: ölçü ${p.head.size}`);
      assert.ok(!p.head.lines.join(" ").includes("…"), "başlıq kəsilmir");
      assert.ok(p.head.lines.every(l => V.textWidth(l, p.head.size, "black") <= V.FOOT_W), "hər sətir enə sığır");
      const ass = V.ass(p, V.timeline(p, null));
      assert.ok(!/^Style: Cap,/m.test(ass) && !/,Cap,/.test(ass), "altyazı üslubu və sətri yoxdur");
      const qs = qutular(p);
      for (const q of qs) assert.deepEqual(pozuntular(q), [], `${q.stil} «${q.metn}»`);
      // Sətirlər üst-üstə minmir: başlıq sətirlərinin addımı ölçüdən az deyil; blokun hissələri bir-birinə girmir.
      const head = qs.filter(q => q.stil === "Head").sort((a, c) => a.y0 - c.y0);
      assert.equal(head.length, p.head.lines.length);
      for (let i = 1; i < head.length; i++) assert.ok(head[i].y0 - head[i - 1].y0 >= p.head.size, `sətir addımı ${head[i].y0 - head[i - 1].y0} < ${p.head.size}`);
      const loqo = qs.find(q => q.stil === "loqo");
      assert.ok(loqo.y1 <= b.headTop && b.headBottom < b.lineY && head.at(-1).y0 + p.head.size <= b.lineY, `loqo ${loqo.y1}, başlıq ${b.headTop}–${b.headBottom}, xətt ${b.lineY}`);
      // Yazı kadrla kəsişmir: tam en kadrı (720×1088, 720×900) blokun yuxarısına (lineTop) qədərdir, hər yazı ondan aşağıdadır.
      for (const [w, h] of [[720, 1088], [720, 900]]) {
        const m = V.tamEnXerite({ w, h, blokUst: b.fadeTop, kadrAlt: b.lineTop });
        assert.ok((m.kh ?? m.sy - m.oy) === Math.floor(b.lineTop / 2) * 2, `${w}×${h}: kadrın altı ${m.kh} > ${b.lineTop}`);
      }
      for (const q of qs) assert.ok(q.y0 >= b.lineTop, `${q.stil} «${q.metn}» kadrın üstündədir (y ${Math.round(q.y0)} < ${b.lineTop})`);
    }
  } finally { mock.timers.reset(); }
});
