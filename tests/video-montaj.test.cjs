// Sahibin üç montaj qərarı (2026-11-29): klip təkrarlanmır («Videoların orijinalını təkrarlayıb uzatmayaq oxunuşa görə»), başlıq 2 dəfə
// böyük, sonluq «Dünyanın 8 tərəfindən xəbərlər» + kompas. video-xeber.cjs timeline, render, iriBasliq; ffmpeg burada işləmir.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs"), path = require("path");
const V = require("../.github/scripts/video-xeber.cjs");
const SH = require("../.github/scripts/sinaq-hesabat.cjs");
const { dil } = require("../.github/scripts/video-dil.cjs");

const fixture = JSON.parse(fs.readFileSync(path.join(__dirname, "fixtures", "video-xeber.json"), "utf8"));
const read = f => fs.readFileSync(path.join(__dirname, "..", f), "utf8");

test("montaj: the video is never longer than its real clip — the narration loses whole sentences from the end (and their sound), not half a sentence", () => {
  const p = V.prepare(fixture, { cats: [], footage: true }), n = p.say.length;
  // Səs: hər hissə 3 s.
  const voice = { parts: p.say.map((_, i) => [i * 3, i * 3 + 2.8]) };
  const full = V.timeline(p, voice);
  assert.ok(full.chunks.length === p.chunks.length && full.duration > 10, `tam plan ${full.duration} s`);
  const q = { ...p, max_s: full.duration - 4 }, t = V.timeline(q, voice);
  assert.ok(t.duration <= q.max_s, `video klipdən uzun deyil: ${t.duration}`);
  assert.ok(t.chunks.length < p.chunks.length && t.voiceCut, "sondakı altyazılar və səsi düşür");
  const kept = t.chunks.length;
  assert.ok(!p.davam[kept], "kəsim cümlə sərhədindədir (növbəti hissə yeni cümlədir)");
  assert.equal(t.cumle, p.davam.slice(0, kept).filter(d => !d).length);
  // Klip uzundursa heç nə dəyişmir.
  assert.deepEqual(V.timeline({ ...p, max_s: 59 }, voice).chunks.length, full.chunks.length);
  // MIN_S klipdən uzun ola bilməz: 6 s-lik klip — 6 s-lik video.
  assert.ok(V.timeline({ ...p, chunks: [], say: [p.say.at(-1)], davam: [false], max_s: 6 }, null).duration <= 6);
  assert.equal(n, p.chunks.length + 1);
});

test("montaj: a clip too short for 3 sentences goes without narration (original sound, headline on screen) and is counted apart in the voice A/B report", () => {
  const vx = read(".github/scripts/video-xeber.cjs");
  assert.match(vx, /if \(mv && mv\.dur > 0\) p\.max_s = Math\.max\(1, mv\.dur - 0\.25\);/);
  assert.match(vx, /if \(v && mv && tl\.cumle < CUMLE_MIN\) \{/);
  assert.match(vx, /orijinal = true; qisaKlip = true; v = null;/);
  assert.match(read(".github/scripts/sosial-video.cjs"), /\.\.\.\(meta\.qisaKlip \? \{ qisa: true \} : \{\}\)/);
  const s = SH.cedvelSatirlari([{ grup: 3, qol: "oxunus", dur: 20, ig: { views: 10, avg_ms: 5000 } }, { grup: 3, qol: "oxunus", qisa: true, dur: 6, ig: { views: 99, avg_ms: 4000 } }]);
  assert.deepEqual(s.map(x => `${x.grup}/${x.qol}/${x.n}`), ["3/oxunus/1", "3/qisa-klip/1"], "qısa klip A/B-yə qatılmır");
});

// Başlıq 2 sətir (sahib, 2026-12-06: «başlığa 2 sətir (şrift ona uyğunlaşsın)»): ölçü 120–64, sığmayan başlıq kəsilmir — video hazırlanmır.
test("montaj: the headline is at most 2 lines at the largest size that fits (120…64), the short headline stands in when the full one does not fit, never «…»", () => {
  assert.deepEqual([V.BASLIQ.max, V.BASLIQ.min, V.BASLIQ.setir], [120, 64, 2]);
  const p = V.prepare({ ...fixture, title: "Gəncədə avtobus aşıb" }, { cats: [], footage: true });
  assert.equal(p.head.size, 120);
  const uzun = "Bakıda sosial şəbəkələrdə avtomobillərin sərfəli şərtlərlə satışı adı ilə vətəndaşları aldadan şəxs polis tərəfindən saxlanılıb";
  const q = V.prepare({ ...fixture, title: uzun, qisa: "Avtomobil satışı adı ilə dələduzluq" }, { cats: [], footage: true });
  assert.ok(q.head.size >= 96 && q.head.lines.length <= 2 && !q.head.lines.join(" ").includes("…"));
  assert.throws(() => V.prepare({ ...fixture, title: uzun, qisa: "" }, { cats: [], footage: true }), e => e.qapi === true, "qısa başlıq yoxdursa kəsilmir — video hazırlanmır");
  // Blok yeni ölçüdə də kadrın içində, başlığın altı xəttin üstündədir.
  const b = V.blok(q);
  assert.ok(b.logoY > 300 && b.headBottom < b.lineY);
  // Qısa başlıq ssenaridən: 12–44 simvol, «…» və sonda nöqtə yoxdur.
  const VS = require("../.github/scripts/video-ssenari.cjs");
  assert.equal(VS.qisaBasliq("Avtomobil satışı adı ilə dələduzluq."), "Avtomobil satışı adı ilə dələduzluq");
  assert.equal(VS.qisaBasliq("Çox uzun başlıq ki, qırx dörd simvoldan çoxdur və sığmayacaq heç"), "");
  assert.equal(VS.qisaBasliq("Qısa…"), "");
  assert.match(VS.promptOf(), /"qisa": "<qısa başlıq>"/);
});

test("montaj: the news ending says «Dünyanın 8 tərəfindən xəbərlər» with our own compass after the 8; the weather ending is unchanged", () => {
  const A = dil("az").abune;
  assert.equal(A.xeber.ved, "Dünyanın 8 tərəfindən xəbərlər");
  assert.equal(A.xeber.say, "Abunə olun. Dünyanın səkkiz tərəfindən xəbərlər.");
  assert.ok(!/8/.test(A.hava?.ved || ""), "hava vədi dəyişmir");
  const vx = read(".github/scripts/video-xeber.cjs");
  assert.ok(!/\.png|\.svg|https?:\/\//.test(vx.slice(vx.indexOf("const KOMPAS"), vx.indexOf("function subOutro"))), "kompas öz vektorumuzdur, şəkil faylı yoxdur");
});
