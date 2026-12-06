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

// Altyazı yoxdur (sahib, 2026-12-06, Instagram-da Paris reeli: «Qayda: başlığa 2 sətir (şrift ona uyğunlaşsın) altyazı ümumiyyətlə
// olmasın. onda yazılar aşağı düşər. üstüstə minmək də olmaz.»): oxunuşlu da, oxunuşsuz da videoda ekranda altyazı (Cap) çəkilmir;
// hissələrin vaxtı (tl.chunks) səs üçün qalır. Əvvəlki «ən çox 8 s» qaydası (altyaziSonu) ekranda yazı olmadığı üçün işlənmir.
test("altyazı: no caption is drawn at all — with or without narration; the parts keep their timing for the voice", () => {
  const { p, tl } = plan();
  assert.equal(caps(p, tl).length, 0);
  assert.equal(tl.chunks.length, 3, "səs hissələri qalır");
  assert.ok(!/^Style: Cap,/m.test(V.ass(p, tl)), "altyazı üslubu yoxdur");
  const o = plan({ voice: false, min_s: 51 });
  assert.equal(caps(o.p, o.tl).length, 0);
});

// Xarici danışığın tam tərcüməsi (sahib, 2026-12-01: «Axıra qədər bütün tərcümə verilməlidir ki, mənası olsun videonun»): seçim
// (video-material) xeber.json-a `tercume: { dil, seqmentler: [{ b, s, az }], ehate }` yazır; montaj altyazını danışığın vaxtı ilə verir.
const SEQ = [
  { b: 0.5, s: 4.1, az: "Bu proyektor evdə kinoteatr kimi işləyir." },
  { b: 4.6, s: 22.8, az: "Onun parlaqlığı gündüz də kifayət edir, səsi isə ayrıca dinamik olmadan otağı doldurur və bütün parametrlər telefon tətbiqindən rahat şəkildə tənzimlənir, qiyməti də orta səviyyədədir." },
  { b: 24.0, s: 27.5, az: "Satışa gələn ay çıxacaq." },
];
test("tərcümə: a long segment is split by words — every caption ≤ 8 s and ≤ 2 lines, times follow the speech", () => {
  const par = V.tercumeParcala(SEQ);
  assert.ok(par.length >= 5, String(par.length));
  for (const x of par) {
    assert.ok(x.s - x.b <= 8.01 && x.s > x.b, `${x.b}–${x.s}`);
    assert.ok(V.wrap(x.az, V.CAPF.size, "medium", V.CAPF.w).length <= V.CAPF.lines, x.az);
  }
  assert.equal(par.map(x => x.az).join(" "), SEQ.map(x => x.az).join(" "), "heç bir söz itmir");
  assert.equal(par[0].b, 0.5); assert.equal(par.at(-1).s, 27.5);
  assert.equal(V.tercumeOxu({ seqmentler: [{ b: 3, s: 2, az: "x" }, { b: 1, s: 2, az: "" }] }), null, "yararsız seqment götürülmür");
  assert.equal(V.tercumeOxu({ seqmentler: SEQ }).ehate, 0, "əhatə yoxdursa 0 — qapıdan keçmir");
});

test("tərcümə: the clip runs from its start; captions sit on the speech; the clip ends 1,5 s after the last words (silent tail only)", () => {
  const p = V.prepare(fixture, { footage: true }), par = V.tercumeParcala(SEQ);
  p.chunks = par.map(x => x.az); p.say = [...p.chunks, p.say.at(-1)]; p.davam = p.say.map(() => false);
  Object.assign(p, { klip_s: 51.25, klip_bas: 0, min_s: 51.25, tercumeVaxt: par.map(x => [x.b, x.s]) });
  const tl = V.timeline(p, null);
  assert.equal(tl.klipBas, 0, "klip başdan");
  assert.equal(tl.klipSon, 29, "son danışıq 27,5 + 1,5");
  assert.equal(tl.chunks.length, par.length);
  tl.chunks.forEach((c, i) => assert.deepEqual(c.at, [par[i].b, par[i].s]));
  for (const [a, b] of caps(p, tl)) assert.ok(b - a <= 8.01, `altyazı ${a}–${b}`);
  // Səs sərhədi pəncərəni dəyişibsə (p.serhedli) klip o pəncərə boyda qalır.
  Object.assign(p, { klip_s: 28.4, serhedli: true });
  assert.equal(V.timeline(p, null).klipSon, 28.4);
});
