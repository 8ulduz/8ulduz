// Uzun altyazı (koordinator, 2026-11-30; video-material ölçüsü): iş 46590117336 — @misteralexandross, 51,5 s klip,
// qrup 2 «oxunus», Babəkin 3 cümləsi 0–10,7 s; son altyazı 10,70–51,28 s səssiz kadrda donub qalmışdı. Son 2 gündə qrup 2-nin 23 videosundan
// 6-sında bir yazı 25–41 s ekranda idi. Klip qısaldılmır (sahib, 2026-12-01: «Axıra qədər bütün tərcümə verilməlidir») — yazı donmur.
const test = require("node:test");
const assert = require("node:assert/strict");
const V = require("../.github/scripts/video-xeber.cjs");
const fixture = require("./fixtures/video-xeber.json");

// 3 altyazı + sonluq; səs hissələri (video_ses.py parts) — 0–10,7 s oxunuş, sonluq 2,6 s.
const plan = ({ voice = true, min_s = 30 } = {}) => {
  const p = V.prepare(fixture, { footage: true });
  p.chunks = ["Birinci cümlə proyektor haqqında.", "İkinci cümlə qiyməti deyir.", "Üçüncü cümlə tənzimlənir."];
  p.say = [...p.chunks, p.say.at(-1)]; p.davam = [false, false, false, false];
  Object.assign(p, { klip_s: 51.25, min_s });
  const v = voice ? { parts: [[0, 3.4], [3.6, 7.1], [7.3, 10.7], [10.9, 13.5]] } : null;
  return { p, tl: V.timeline(p, v) };
};
const caps = (p, tl) => V.ass(p, tl).split("\n").filter(l => l.startsWith("Dialogue: 4,")).map(l => l.split(",").slice(1, 3).map(t => { const [h, m, s] = t.split(":"); return +h * 3600 + +m * 60 + +s; }));

test("altyazı: a caption stays at most 8 s; with narration it leaves 1 s after its words — not frozen until the outro", () => {
  const { p, tl } = plan();
  const c = caps(p, tl);
  assert.equal(c.length, 3);
  for (const [a, b] of c) assert.ok(b - a <= 8.01, `altyazı ${a}–${b}`);
  const son = c.at(-1), sonSoz = tl.chunks.at(-1).at[1];
  assert.ok(son[1] <= sonSoz + 1.01 && son[1] >= sonSoz, `son altyazı sözlərdən 1 s sonra çəkilir: ${son[1]} (sözlər ${sonSoz})`);
  assert.ok(tl.outro[0] - son[1] > 15, "əvvəl sonluğa qədər (~30 s) qalırdı");
  // Oxunuşsuz (orijinal səs + yazı): növbəti yazıya qədər, amma ən çox 8 s.
  const o = plan({ voice: false, min_s: 51 });
  for (const [a, b] of caps(o.p, o.tl)) assert.ok(b - a <= 8.01, `oxunuşsuz altyazı ${a}–${b}`);
});
