// Ümumi hədd 90 s (sahib, 2026-12-06: «Videolar biraz uzun olsa da tam verilsin ki, anlaşılsın»; koordinator: hədd Facebook Reels API-nin
// 90 s-i, mənbə qısadırsa bütöv, uzundursa kəsim səhnə və ya cümlə sərhədində). Ölçü (iş 47622471307, 24 saat, 31 video): X kliplərinin
// 6-sı 65–135 s idi, 55 s-ə kəsilirdi (sonu 32–76 s atılırdı), mənbə klipi Putin 93 s → 32 s göstərilmişdi — kəsim həddə, sərhədsiz.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs"), path = require("path");
const V = require("../.github/scripts/video-xeber.cjs");
const M = require("../.github/scripts/video-menbe.cjs");
const VY = require("../.github/scripts/video-yazi.cjs");
const SR = require("../.github/scripts/video-serhed.cjs");
const F = require("../.github/scripts/video-futbol.cjs");
const SV = require("../.github/scripts/sosial-video.cjs");
const read = f => fs.readFileSync(path.join(__dirname, "..", f), "utf8");

test("one limit for every kind: video 90 s; frame check, speech and translation windows are the same 90 s (they must never drift apart)", () => {
  assert.equal(V.MAX_S, 90);
  assert.equal(V.TAM_MAX_S, V.MAX_S, "bütöv klip də 90 s");
  assert.equal(M.KADR_PENCERE_S, V.MAX_S, "kadr yoxlaması göstərilən hissənin hamısına baxır");
  assert.equal(M.TAM_PENCERE_S, V.MAX_S);
  assert.equal(VY.TERCUME.pencere_s, V.MAX_S, "tərcümə olunan hissələr göstərilən pəncərədədir");
  assert.equal(F.MAX_S, V.MAX_S, "futbol qollarının toplusu");
  assert.match(read(".github/scripts/video-yazi.cjs"), /YAZI_SANIYE: String\(env\.YAZI_SANIYE \|\| 90\)/, "danışığın yazısı 90 s");
  assert.equal(M.KADR_SAY, 9, "~10 s-dən bir kadr");
  assert.match(read(".github/workflows/sosial-video.yml"), /maxS = VXM\.MAX_S;/, "«Videonu yoxla» hər videoya 90 s");
  const vo = read(".github/scripts/video-ortuk.cjs");
  assert.ok(!/: 59\);|: 60\);|tam \? M\.TAM_PENCERE_S : 59/.test(vo) && /M\.KADR_PENCERE_S/.test(vo), "yad örtük yoxlaması da eyni pəncərə");
});

test("a source that fits is shown whole; a longer one keeps its end and stays ≤ 90 s with the outro", () => {
  const p = V.prepare(JSON.parse(read("tests/fixtures/video-xeber.json")), { cats: [], footage: true });
  // 80 s-lik klip (əvvəl 59 s-ə kəsilirdi): bütöv.
  const a = V.timeline({ ...p, klip_s: 79.75, min_s: 79.75 }, null);
  assert.equal(a.klipBas, 0);
  assert.equal(a.klipSon, 79.75);
  assert.ok(a.duration <= 90);
  // 135 s-lik klip: sonu saxlanır, video 90 s.
  const b = V.timeline({ ...p, klip_s: 90, min_s: 90, klip_bas: 0 }, null);
  assert.ok(b.duration <= 90 && b.klipSon > 80, JSON.stringify({ d: b.duration, son: b.klipSon }));
});

test("scene boundary: the start of a cut clip moves to the first scene change in the next 8 s; none → the start stays; the end never moves", () => {
  const cagiris = [];
  const exec = (cmd, args) => { cagiris.push(args.join(" ")); return "[Parsed_showinfo_1 @ 0x1] n:0 pts:9 pts_time:0.1\n[Parsed_showinfo_1 @ 0x1] n:1 pts:300 pts_time:3.24 pos:1\n"; };
  assert.equal(SR.sahneSerhedi("klip.mp4", 41.6, { exec }), 44.84, "0,2 s-dən erkən «dəyişiklik» (ilk kadr) sayılmır");
  assert.match(cagiris[0], /-ss 41\.6 -t 8 -i klip\.mp4 -an -vf select='gt\(scene,0\.35\)',showinfo -f null -/);
  assert.equal(SR.sahneSerhedi("klip.mp4", 41.6, { exec: () => "" }), null);
  assert.equal(SR.sahneSerhedi("klip.mp4", 41.6, { exec: () => { const e = new Error("ffmpeg"); e.stderr = ""; throw e; } }), null, "ffmpeg xətası — baş yerində");
  assert.deepEqual(SR.SAHNE, { irəli: 8, hedd: 0.35 });
  // Montaj: səs sərhədi başı tərpətməyibsə (danışıq yoxdur) səhnə sərhədi; sonu (klip_s) dəyişmir; VIDEO_SAHNE=0 söndürür.
  const vx = read(".github/scripts/video-xeber.cjs");
  assert.match(vx, /if \(mv\?\.file && !butov && tl\.klipSon > 0 && tl\.klipBas > 0\.05 && !p\.serhedli && \(opt\.env \|\| process\.env\)\.VIDEO_SAHNE !== "0"\) \{/);
  assert.match(vx, /p\.klip_bas = t; p\.klip_s = son0; p\.min_s = r2\(son0 - t\);/);
  // Səs sərhədindən sonra gəlir (o, danışığı kəsməməyə baxır və üstündür).
  assert.ok(vx.indexOf("Səhnə sərhədi (video-serhed.cjs sahneSerhedi") > vx.indexOf("serhed = (opt.serhedFn ||"));
});

test("the owner's queue no longer waits for clips longer than 86 s — they are cut like the rest; Facebook: nothing over 90 s is made, the page-video path stays as a guard", () => {
  assert.equal(SV.sahibMaxS(), 180);
  // Facebook-un 90 s-dən uzun yolu (səhifə videosu, VIDEO_FB_UZUN=0 — ötür): tests/video-sahib.test.cjs-də yoxlanır, burada yalnız varlığı.
  const sv = read(".github/scripts/sosial-video.cjs");
  assert.match(sv, /const FB_REELS_MAX_S = 90;/);
  assert.match(sv, /if \(Number\(x\.duration\) > FB_REELS_MAX_S\) return this\.sehifeVideo\(x, video, f, log\);/);
  // YouTube: sahibdən olmayan 60 s-dən uzun Shorts ötürülür (Content ID qaydası — dəyişmir; 60–90 s-lik video YouTube-a getmir).
  assert.match(read(".github/scripts/youtube.cjs"), /maxS: Math\.max\(1, Math\.min\(num\(env\.YOUTUBE_MAX_S, 60\), 60\)\)/);
});
