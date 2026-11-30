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
