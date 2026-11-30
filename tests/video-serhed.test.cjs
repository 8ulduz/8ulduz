// Klipin səs sərhədi (koordinator, 2026-11-30; sahib Flora Kərimova videosunu sildi: «söz yarıyarımçıq qalmasın»): .github/scripts/video-serhed.cjs.
// ffmpeg burada işləmir: enerji əyrisi və Whisper söz vaxtları süni verilir; render-in sərhədi tətbiqi və səs filtri yoxlanır.
const test = require("node:test");
const assert = require("node:assert/strict");
const SR = require("../.github/scripts/video-serhed.cjs");
const V = require("../.github/scripts/video-xeber.cjs");

// [a, b] pəncərəsinin enerjisi: hissələr [[s, f, dB], …], qalan yer fon (dB).
const enerji = (a, b, hisse, fon = -60) => {
  const step = SR.S.kadr, db = [];
  for (let t = a; t < b - 1e-9; t += step) { const m = t + step / 2, h = hisse.find(([s, f]) => m >= s && m < f); db.push(h ? h[2] : fon); }
  return { t0: a, step, db };
};
// Sözlər: [s, f) içində hər 0,4 s bir söz (0,35 s), aralarında 0,05 s — misranın içi (fasilə deyil).
const sozler = (s, f) => { const out = []; for (let t = s; t + 0.35 <= f + 1e-9; t += 0.4) out.push([+t.toFixed(2), +(t + 0.35).toFixed(2)]); return out; };

test("serhed: a song that runs to the clip's end mid-word (Flora Kərimova, iş 46471714080) ends at the last pause between lines, with a fade", () => {
  // 0–25,6 s: misralar 0–6, 6,8–12,6, 13,4–19, 19,8–25,6 (sonda söz davam edir); misralar arası musiqi səviyyəsi 12 dB aşağı — enerji
  // fasiləsi deyil (14 dB), amma sözlər arası boşluqdur.
  const misra = [[0, 6], [6.8, 12.6], [13.4, 19], [19.8, 25.6]];
  const e = enerji(0, 25.6, [...misra.map(([s, f]) => [s, f, -18]), [6, 6.8, -30], [12.6, 13.4, -30], [19, 19.8, -30]]);
  const w = misra.flatMap(([s, f]) => sozler(s, f)).concat([[25.4, 25.9]]);
  const s = SR.serhed(e, w, [0, 25.6]);
  assert.equal(s.redd, undefined, s.sebeb);
  assert.ok(s.kesikSon && !s.kesikBas, "son söz ortasında, baş klipin başıdır");
  const sonSoz = w.filter(x => x[1] <= 19.05).at(-1)[1];
  assert.ok(s.son > sonSoz && s.son <= 19.8, `son misralar arasındadır: ${s.son}`);
  assert.ok(s.sonmeS >= 0.5 && s.sonmeS <= 1, "0,5–1 s yumşaq sönmə");
  assert.ok(!w.some(([a, b]) => a + 0.03 < s.son && s.son < b - 0.03), "son heç bir sözün içində deyil");
  assert.match(SR.setir(s, [0, 25.6], { sozSay: w.length }), /sərhəd — göstərilən 0\.0–25\.6 s → 0\.0–19\.\d s: son söz ortasında idi → 19\.\d s \((?:söz arası|sakit an)\); başdan; sönmə 0\.\d s/);
});

test("serhed: a natural ending is kept; a cut start of a long clip moves to the first pause («ortadan başlat, sonu tam ver»)", () => {
  // Göstərilən 20–59 s: 20 s-də söz ortası, 23,0–23,6 sakit fasilə; mahnı 57 s-də bitir, sonra alqış yox — sükut.
  const e = enerji(20, 59, [[20, 23, -16], [23.6, 57, -16]]);
  const w = [...sozler(19.8, 23), ...sozler(23.6, 57)];
  const s = SR.serhed(e, w, [20, 59]);
  assert.ok(!s.kesikSon && s.son === 59 && s.sonmeS === 0, "mənbənin sonu təbiidir — saxlanır, sönmə yoxdur");
  assert.ok(s.kesikBas && s.bas >= 23 && s.bas < 23.6 && s.girisS === SR.S.giris, `baş fasilədən: ${s.bas}`);
  assert.ok(s.deyisdi);
});

test("serhed: street noise or music without words is not a cut — only a short fade; a quiet clip is left alone", () => {
  const kuy = SR.serhed(enerji(0, 14, [[0, 14, -25]]), [], [0, 14]);
  assert.ok(!kuy.kesikSon && !kuy.redd && kuy.son === 14 && kuy.sonmeS === SR.S.sonmeMin, "küy: kəsik deyil, qəfil bitməsin deyə sönmə");
  const sakit = SR.serhed(enerji(0, 14, [], -70), null, [0, 14]);
  assert.ok(sakit.sessiz && !sakit.redd);
  // Whisper alınmayıb (sozler null): enerji davam edirsə kəsikdir, sakit fasiləyə çəkilir.
  const e = enerji(0, 14, [[0, 10, -18], [10.5, 14, -18]]);
  const s = SR.serhed(e, null, [0, 14]);
  assert.ok(s.kesikSon && s.son >= 10 && s.son <= 10.5, String(s.son));
});

test("serhed: no pause near the end, or a trim that would take away the meaning — the video is not made", () => {
  const davamli = SR.serhed(enerji(0, 20, [[0, 20, -18]]), sozler(0, 20), [0, 20]);
  assert.ok(davamli.redd && /təbii fasilə yoxdur/.test(davamli.sebeb), davamli.sebeb);
  // Yeganə fasilə 3 s-dədir: 10 s-lik klipin yarısından çoxu gedər.
  const e = enerji(0, 10, [[0, 3, -18], [3.5, 10, -18]]);
  const s = SR.serhed(e, [...sozler(0, 3), ...sozler(3.5, 9.5), [9.5, 10.3]], [0, 10]);
  assert.ok(s.redd, s.sebeb);
  assert.match(SR.setir(s, [0, 10], { sozSay: 20 }), /video hazırlanmır$/);
});

test("serhed: the montage — the shown part starts no earlier than klip_bas, the original sound fades in and out before the outro card", () => {
  const fixture = require("./fixtures/video-xeber.json");
  const p = V.prepare(fixture, { footage: true });
  p.chunks = []; p.say = [p.say.at(-1)]; p.davam = [false];
  Object.assign(p, { klip_s: 19.3, klip_bas: 0.8, min_s: 18.5 });
  const tl = V.timeline(p, null);
  assert.equal(tl.klipBas, 0.8);
  assert.equal(tl.klipSon, 18.5);
  Object.assign(tl, { giris: 0.3, sonme: 0.6 });
  const args = V.ffmpegArgs({ tl, assFile: "v.ass", logo: "L.png", out: "o.mp4", clips: [{ file: "k.mp4", w: 1080, h: 1920, dur: 25.6 }], p, origAudio: "k.mp4" });
  const fc = args[args.indexOf("-filter_complex") + 1];
  assert.ok(fc.includes("loudnorm=I=-16:TP=-1.5:LRA=11,afade=t=in:st=0:d=0.30,afade=t=out:st=17.90:d=0.60,apad"), "giriş və sönmə; sönmə klipin sonunda (kartdan əvvəl) bitir");
  assert.ok(args.join(" ").includes("-ss 0.80 -i k.mp4"), "səs klip_bas-dan");
  const adi = V.ffmpegArgs({ tl: { ...tl, giris: 0, sonme: 0 }, assFile: "v.ass", logo: "L.png", out: "o.mp4", clips: [{ file: "k.mp4", w: 1080, h: 1920, dur: 25.6 }], p, origAudio: "k.mp4" });
  assert.ok(!adi[adi.indexOf("-filter_complex") + 1].includes("afade"), "sərhəd təbiidirsə səs dəyişmir");
});

test("serhed: Whisper hears only part of a song (Flora: 8 words, the last at 13,65 s) — the energy decides at the end; no pause → only a fade, not a rejection", () => {
  // Oxuma 0–14 və 15–25,6 s; Whisper yalnız ilk hissədə söz eşidib. 22,6–23,2 s misralar arası — səviyyə 12 dB aşağı.
  const e = enerji(0, 25.6, [[0, 14, -18], [14, 15, -32], [15, 22.6, -18], [22.6, 23.2, -30], [23.2, 25.6, -18]]);
  const w = sozler(0.3, 13.6);
  const s = SR.serhed(e, w, [0, 25.6]);
  assert.ok(s.kesikSon && !s.redd && s.son >= 22.6 && s.son <= 23.2, `son misralar arasında: ${s.son}`);
  assert.match(s.sebeb, /son səs ortasında idi → 2\d\.\d s \(sakit an\)/);
  // Eyni klip, amma sonda fasilə yoxdur (son 8 s-də səviyyə düz): söz təsdiqlənmir — rədd yox, 1 s sönmə.
  const d = SR.serhed(enerji(0, 25.6, [[0, 14, -18], [14, 15, -32], [15, 25.6, -18]]), w, [0, 25.6]);
  assert.ok(!d.redd && d.son === 25.6 && d.sonmeS === 1, d.sebeb);
});

test("serhed: speech ends at the last sentence end (Whisper words ending with punctuation), even when the words touch", () => {
  const e = enerji(0, 20, [[0, 20, -18]]);
  const w = sozler(0, 20).map((x, i) => (i === 40 ? [...x, 1] : x));   // 40-cı söz (16,0–16,35 s) cümləni bitirir
  const s = SR.serhed(e, w, [0, 20]);
  assert.ok(!s.redd && s.son >= 16.35 && s.son <= 16.45, `${s.son} — ${s.sebeb}`);
  assert.match(s.sebeb, /cümlə sonu/);
});

// Flora klipinin real enerjisi (iş 46479108170 ölçüsü, hamarlanmış dB, hər 0,2 s; klipin aktiv səviyyəsi -20,2 dB) və Whisper base-in sözləri.
const FLORA = "0.0:-36 0.2:-31 0.4:-32 0.6:-28 0.8:-17 1.0:-24 1.2:-24 1.4:-26 1.6:-19 1.8:-18 2.0:-18 2.2:-18 2.4:-21 2.6:-24 2.8:-29 3.0:-36 3.2:-39 3.4:-39 3.6:-39 3.8:-38 4.0:-23 4.2:-19 4.4:-25 4.6:-25 4.8:-28 5.0:-26 5.2:-33 5.4:-33 5.6:-27 5.8:-27 6.0:-29 6.2:-32 6.4:-34 6.6:-31 6.8:-32 7.0:-34 7.2:-32 7.4:-30 7.6:-26 7.8:-23 8.0:-27 8.2:-31 8.4:-33 8.6:-33 8.8:-37 9.0:-35 9.2:-32 9.4:-28 9.6:-31 9.8:-31 10.0:-32 10.2:-32 10.4:-31 10.6:-32 10.8:-35 11.0:-34 11.2:-36 11.4:-35 11.6:-18 11.8:-18 12.0:-23 12.2:-26 12.4:-23 12.6:-25 12.8:-19 13.0:-19 13.2:-18 13.4:-21 13.6:-23 13.8:-26 14.0:-24 14.2:-27 14.4:-26 14.6:-27 14.8:-25 15.0:-21 15.2:-21 15.4:-29 15.6:-30 15.8:-29 16.0:-25 16.2:-25 16.4:-30 16.6:-30 16.8:-32 17.0:-33 17.2:-31 17.4:-31 17.6:-37 17.8:-35 18.0:-32 18.2:-32 18.4:-36 18.6:-36 18.8:-33 19.0:-26 19.2:-31 19.4:-36 19.6:-36 19.8:-37 20.0:-27 20.2:-22 20.4:-27 20.6:-30 20.8:-31 21.0:-27 21.2:-29 21.4:-32 21.6:-33 21.8:-34 22.0:-32 22.2:-26 22.4:-32 22.6:-26 22.8:-19 23.0:-19 23.2:-27 23.4:-33 23.6:-36 23.8:-22 24.0:-21 24.2:-23 24.4:-22 24.6:-24 24.8:-26 25.0:-27 25.2:-31";
const FLORA_SOZ = [[0.27, 0.81], [0.81, 0.93], [0.93, 1.19], [1.19, 1.57], [4.21, 5.49], [11.17, 11.57], [11.57, 11.71], [11.71, 11.93], [11.93, 12.09], [12.09, 12.45], [12.45, 12.87], [12.87, 13.39]];

test("serhed: the real Flora clip — the last line, started at 23,8 s and cut by the source at 25,35 s, is dropped; the song ends at the pause before it", () => {
  const db = FLORA.split(" ").flatMap(x => Array(10).fill(+x.split(":")[1])).slice(0, Math.round(25.35 / SR.S.kadr));
  const s = SR.serhed({ t0: 0, step: SR.S.kadr, db }, FLORA_SOZ, [0, 25.35]);
  assert.ok(!s.redd && s.kesikSon, s.sebeb);
  assert.ok(s.son >= 23.3 && s.son <= 23.85, `son 23,4–23,8 s fasiləsində: ${s.son} (${s.sebeb})`);
  assert.ok(s.sonmeS >= 0.5 && s.sonmeS <= 1);
});
