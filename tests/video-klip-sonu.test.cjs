// Hadisə klipi axıradək (sahib, 2026-11-30: «Formula1 videosu-- belə videolarda o epizoda uyğun intriqanı tam axıradək göstərmək lazımdır»;
// koordinator: iş 46403333756 — F1 klipinin son 3,6 s-i, ötmənin sonu, sonluq kartının altında qalmışdı; iş 46350760548 — Enso klipinin
// 5,28–8,88 s-i). Sonluq klipin üstünə düşmür: klip bitəndən sonra donmuş, bulanıq son kadrda gəlir. Klip təkrarlanmır. Klip həddən uzundursa
// sonu (nəticə) saxlanır. Xidmət videoları əvvəlki qaydadadır. video-xeber.cjs timeline (klipPlani), shotPlan, ffmpegArgs, render; ffmpeg burada işləmir.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs"), path = require("path");
const V = require("../.github/scripts/video-xeber.cjs");

const fixture = JSON.parse(fs.readFileSync(path.join(__dirname, "fixtures", "video-xeber.json"), "utf8"));
const read = f => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
const F1 = {
  id: "94055162c58723a1", title: "Formula 1 Katar Qran Prisində Lyuis Hemilton və Şarl Lekler arasında gərgin anlar", qisa: "Katarda Hemilton və Lekler mübarizəsi",   // qisa: 2 sətirlik ekran başlığı (2026-12-06)
  text: "Formula 1 Katar Qran Prisində Lyuis Hemilton və Şarl Lekler arasında gərgin anlar. Virtual təhlükəsizlik maşını rejiminin bərpasından sonra Şarl Lekler Lyuis Hemiltonu üstələyib. Lyuis Hemilton sükanın rejimini dəyişərkən rəqibi fürsətdən istifadə edərək irəli keçib.",
  tur: "x", kind: "x", source: "X", publishedAt: "2026-11-30T10:40:00Z",
};

test("klip sonu: the F1 clip (14.9 s) plays to its last frame, the outro card comes after it — not over its last 3.6 s", () => {
  const p = V.prepare(F1, { cats: [], footage: true });
  p.klip_s = 14.65; p.min_s = 14.65;   // render: klipin uzunluğu − 0,25 s; diktorsuz qol — klip boyu
  const tl = V.timeline(p, null);
  assert.equal(tl.klipSon, 14.65, "klip axıradək");
  assert.equal(tl.klipBas, 0);
  assert.equal(tl.outro[0], tl.klipSon, "sonluq klip bitəndə başlayır");
  assert.ok(tl.duration >= tl.klipSon + 2.8, `sonluğa yer var: ${tl.duration}`);
  assert.ok(tl.chunks.every(c => c.at[1] <= tl.klipSon), "yazılar klipin içindədir");
  // Əvvəlki plan (klip_s yoxdur, max_s klipdir): sonluq klipin içində idi — 11,06 s-də.
  const kohne = V.timeline({ ...p, klip_s: undefined, max_s: 14.65 }, null);
  assert.ok(kohne.outro[0] < 14.65 - 3, `köhnə planda sonluq klipi örtürdü: ${kohne.outro[0]}`);
});

test("klip sonu: the clip is never repeated — the shots cover exactly the shown part of the clip, the last shot ends inside the file", () => {
  const p = V.prepare(fixture, { cats: [], footage: true }), voice = { parts: p.say.map((_, i) => [i * 3, i * 3 + 2.8]) };
  for (const dur of [6, 14.9, 23.9, 45, 59.75, 180]) {
    const q = { ...p, klip_s: Math.min(dur - 0.25, 59), min_s: Math.min(dur, 30) };
    const tl = V.timeline(q, voice), plan = V.shotPlan([{ file: "k.mp4", w: 1920, h: 1080, dur }], tl);
    const cem = Math.round(plan.reduce((s, c) => s + c.d, 0) * 100) / 100;
    assert.ok(Math.abs(cem - tl.klipSon) < 0.02, `${dur} s: kadrlar klipin göstərilən hissəsi qədərdir (${cem} / ${tl.klipSon})`);
    assert.equal(plan[0].ss, tl.klipBas, `${dur} s: birinci kadr klipBas-dan`);
    plan.forEach((c, i) => assert.ok(c.ss + c.d <= dur - 0.2 + 1e-6, `${dur} s: kadr ${i + 1} faylın içindədir (ss ${c.ss}, d ${c.d})`));
    plan.slice(1).forEach((c, i) => assert.ok(Math.abs(c.ss - (plan[i].ss + plan[i].d)) < 0.02, `${dur} s: kadrlar ardıcıldır, təkrar yoxdur`));
    assert.ok(tl.chunks.every(c => c.at[1] <= tl.klipSon + 1e-6), `${dur} s: oxunuş klipə sığır`);
    assert.ok(tl.duration <= V.MAX_S, `${dur} s: video ${tl.duration} s ≤ ${V.MAX_S}`);
    assert.ok(tl.outro[0] >= tl.klipSon - 1e-6, `${dur} s: sonluq klipdən sonra`);
  }
});

test("klip sonu: a clip longer than the video keeps its END (the result), within the window the frame checks looked at", () => {
  const p = V.prepare(fixture, { cats: [], footage: true });
  // 45 s-lik X klipi, klip_boyu 30: göstərilən 15–45 s (əvvəl 0–26,6 s idi — nəticə kəsilirdi).
  const x = V.timeline({ ...p, chunks: p.chunks.slice(0, 1), say: [p.say[0], p.say.at(-1)], davam: [false, false], klip_s: 44.75, min_s: 30 }, null);
  assert.equal(x.klipSon, 30);
  assert.equal(x.klipBas, 14.75);
  assert.equal(Math.round((x.klipBas + x.klipSon) * 100) / 100, 44.75, "klipin sonu daxildir");
  // 3 dəqiqəlik klip: kadr yoxlaması ilk 90 s-ə baxıb (render KLIP_PENCERE_S = MAX_S; 2026-12-06-dək 59) — göstərilən hissə onun sonudur, yoxlanmamış hissə yox.
  const uzun = V.timeline({ ...p, klip_s: 90, min_s: 90 }, null);
  assert.ok(uzun.klipBas + uzun.klipSon <= 90 + 1e-6 && uzun.duration <= V.MAX_S, JSON.stringify({ bas: uzun.klipBas, son: uzun.klipSon, d: uzun.duration }));
  const vx = read(".github/scripts/video-xeber.cjs");
  assert.match(vx, /KLIP_PENCERE_S = MAX_S;/);
  assert.match(vx, /if \(mv && mv\.dur > 0 && !a\.xidmet && a\.tur !== "hava"\) p\.klip_s = Math\.max\(1, Math\.min\(mv\.dur - 0\.25, pencere\)\);/);
  // Pəncərə KLIP_PENCERE_S-dir; yalnız bütöv klipdə (sahib/tam — tests/video-tam.test.cjs) kadr yoxlamasının bütöv pəncərəsi.
  assert.match(vx, /const pencere = tamK \? require\("\.\/video-menbe\.cjs"\)\.TAM_PENCERE_S : KLIP_PENCERE_S;/);
  assert.ok(require("../.github/scripts/video-menbe.cjs").kadrPencere(500) >= 59, "kadr yoxlaması ən azı 59 s-ə baxır");
});

test("klip sonu: after the clip the last frame freezes and blurs under the outro; the original sound starts where the shown part starts", () => {
  const p = V.prepare(F1, { cats: [], footage: true });
  const tl = V.timeline({ ...p, klip_s: 44.75, min_s: 30 }, null);
  const args = V.ffmpegArgs({ tl, assFile: "v.ass", logo: "l.png", out: "o.mp4", clips: [{ file: "k.mp4", w: 1920, h: 1080, dur: 45 }], p, origAudio: "k.mp4" });
  const fc = args[args.indexOf("-filter_complex") + 1], k = tl.klipSon.toFixed(2);
  assert.ok(fc.includes(`trim=duration=${k},tpad=stop_mode=clone:stop_duration=`), "son kadr donur");
  assert.ok(fc.includes(`boxblur=24:2:enable='gte(t,${k})'`), "sonluqda bulanır");
  const ai = args.lastIndexOf("-i", args.indexOf("-filter_complex"));
  assert.deepEqual(args.slice(ai - 2, ai + 2), ["-ss", tl.klipBas.toFixed(2), "-i", "k.mp4"], "orijinal səs klipBas-dan");
  // Xidmət (klip_s yoxdur): əvvəlki kimi — donma yoxdur.
  const x = V.timeline({ ...p, max_s: 20 }, null);
  const xa = V.ffmpegArgs({ tl: x, assFile: "v.ass", logo: "l.png", out: "o.mp4", clips: [{ file: "k.mp4", w: 1920, h: 1080, dur: 20.25 }], p });
  assert.ok(!xa[xa.indexOf("-filter_complex") + 1].includes("tpad"));
});

test("klip sonu: the caption never repeats the headline — the first sentence of the X text was the title and was the only caption", () => {
  assert.equal(V.bodyText(F1).startsWith("Virtual təhlükəsizlik"), true, V.bodyText(F1));
  assert.equal(V.bodyText({ title: "Gəncədə avtobus aşıb", text: "gəncədə avtobus aşıb!" }), "", "yalnız başlıq — izah yoxdur");
  assert.equal(V.bodyText({ title: "A", text: "B oldu. C oldu." }), "B oldu. C oldu.");
});
