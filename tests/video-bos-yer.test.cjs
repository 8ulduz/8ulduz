// Sahib, 2026-12-06 (canlı Instagram, #720): «üstüstə minmə var. 2 sətir olanda altda xeyli boş yer qalır. qalmasın.»
// Qayda: blok həmişə aşağıya yapışıqdır — başlığın son sətri platformanın təhlükəsiz zonasının (PLATFORMA.zona.alt) dərhal üstündə bitir;
// kadr blokun dərhal üstündə (loqo sətrinin üstü, blok().lineTop) bitir — arada boş zolaq yoxdur, heç nə üst-üstə minmir. 1 sətirli başlıqda
// blok kiçilir, kadr aşağı enir; qalan yer yalnız ən yuxarıdadır (bulanıq fon). Üfüqi, kvadrat və 9:16 klip.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const V = require("../.github/scripts/video-xeber.cjs");
const fixture = require("./fixtures/video-xeber.json");

const BASLIQ_ZONA_MAX = 30;   // başlığın son sətrinin altı ilə zonanın sərhədi arası (xəttin qalınlığı və aralığı: headGap 20 + 6)
const KADR_BLOK_MAX = 2;      // kadrın altı ilə blokun üstü arası (yalnız cüt piksel yuvarlaqlaşması)
const BASLIQLAR = [["1 sətir", "Bakıda qar yağır", 1], ["2 sətir (iri)", "Avadanlıq ağacları ölçüb budaqlarını təmizlədi", 2],
  ["2 sətir (kiçik)", "Gəncədə sərnişin avtobusu yoldan çıxaraq aşıb, xəsarət alanlar var", 2]];
const KLIPLER = [["üfüqi", { w: 1920, h: 1080 }], ["kvadrat", { w: 540, h: 540 }], ["9:16", { w: 720, h: 1280 }]];

// Montajın filtrindən kadrın yeri: overlay y və görünən hündürlük (hündür kadrda crop kh, yoxsa miqyasın hündürlüyü).
function kadr(p, c) {
  const a = V.ffmpegArgs({ tl: V.timeline(p, null), assFile: "v.ass", logo: "L.png", out: "o.mp4", clips: [{ file: "k.mp4", dur: 30, ...c }], p,
    focus: () => 0.5, uz: { file: "k.mp4", uzler: [] } });
  const fc = a[a.indexOf("-filter_complex") + 1];
  const m = fc.match(/\[f0a\]scale=(\d+):(\d+):flags=bicubic(?:,crop=\d+:(\d+):0:\d+)?\[f0o\];\[f0g\]\[f0o\]overlay=0:(-?\d+)/);
  assert.ok(m, `tam en kadrı tapılmadı: ${fc.slice(0, 300)}`);
  const ust = Number(m[4]), h = Number(m[3] || m[2]);
  return { en: Number(m[1]), ust, alt: ust + h };
}

test("«üstüstə minmə var. 2 sətir olanda altda xeyli boş yer qalır. qalmasın.» — blok aşağıya yapışıqdır, kadr blokun dərhal üstündə bitir, heç nə üst-üstə minmir (1 və 2 sətir × üfüqi, kvadrat, 9:16)", () => {
  const zona = V.PLATFORMA.zona;
  const altlar = {};
  for (const [ad, title, n] of BASLIQLAR) {
    const p = V.prepare({ ...fixture, title, qisa: "" }, { footage: true, menbe: false }), b = V.blok(p);
    assert.equal(p.head.lines.length, n, `${ad}: ${p.head.lines.join(" | ")}`);
    // (a) Başlığın son sətri zonanın dərhal üstündə: altında boş yer yoxdur, zonaya da girmir.
    const sonSetirAlt = b.headTop + (n - 1) * Math.round(p.head.size * V.HEAD_LH) + Math.round(p.head.size * 1.17);
    assert.ok(sonSetirAlt <= zona.alt && b.lineY <= zona.alt, `${ad}: başlıq ${sonSetirAlt}, xətt ${b.lineY} — zona ${zona.alt}`);
    assert.ok(zona.alt - sonSetirAlt <= BASLIQ_ZONA_MAX, `${ad}: başlığın altında ${zona.alt - sonSetirAlt} px boş yer`);
    // Blokun içində də üst-üstə minmə yoxdur: loqo sətri başlıqdan yuxarıda, başlıq sağ zonaya (düymə sütunu) girmir.
    assert.ok(b.lineTop < b.logoY && b.logoY + V.LF.logoH <= b.headTop, `${ad}: loqo ${b.logoY}+${V.LF.logoH}, başlıq ${b.headTop}`);
    for (const l of p.head.lines) assert.ok(V.LF.textX + V.textWidth(l, p.head.size, "black") <= zona.sag, `${ad}: «${l}» sağ zonaya girir`);
    for (const [kn, c] of KLIPLER) {
      const k = kadr(p, c);
      // (b) Kadrın altı blokun üstündədir: arada boş zolaq yoxdur (≤ 2 px), kadr bloka girmir.
      assert.ok(k.alt <= b.lineTop, `${ad}, ${kn}: kadr ${k.alt} blokun içinə girir (${b.lineTop})`);
      assert.ok(b.lineTop - k.alt <= KADR_BLOK_MAX, `${ad}, ${kn}: kadrla blok arasında ${b.lineTop - k.alt} px boş yer`);
      // (c) Kadr tam endir və ekrandan çıxmır; qalan yer yalnız ən yuxarıdadır.
      assert.equal(k.en, 1080, `${ad}, ${kn}: tam en`);
      assert.ok(k.ust >= 0, `${ad}, ${kn}: kadrın üstü ${k.ust}`);
      (altlar[kn] ||= []).push([n, k.alt]);
    }
  }
  // 1 sətirli başlıqda blok kiçilir, kadr aşağı enir (2 sətirlidən aşağıda bitir).
  for (const [kn, v] of Object.entries(altlar)) {
    const bir = Math.max(...v.filter(x => x[0] === 1).map(x => x[1])), iki = Math.min(...v.filter(x => x[0] === 2).map(x => x[1]));
    assert.ok(bir > iki, `${kn}: 1 sətirdə kadr ${bir}, 2 sətirdə ${iki}`);
  }
});
