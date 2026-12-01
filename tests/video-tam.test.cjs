// Bütöv klip (video-material, 2026-12-01; sahib: «epizod sonadək göstərilir», 11-ci video üçün «Toplunun bütün qolları axıradək olsun»;
// iş 46664465464 «Dog» — 104 s-lik klipin yalnız 3,6–50,6 s-i göstərildi). xeber.json-da sahib: true və ya tam: true olan klip 90 s-dək
// (Facebook Reels API həddi) başdan sona göstərilir; kadr yoxlaması, yad örtük tapması və montajdan əvvəlki yoxlama bütün pəncərəyə baxır.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs"), path = require("path");
const V = require("../.github/scripts/video-xeber.cjs");
const M = require("../.github/scripts/video-menbe.cjs");
const VO = require("../.github/scripts/video-ortuk.cjs");

const fixture = JSON.parse(fs.readFileSync(path.join(__dirname, "fixtures", "video-xeber.json"), "utf8"));
const read = f => fs.readFileSync(path.join(__dirname, "..", f), "utf8");

test("tam: only sahib: true or tam: true makes a whole clip; the limits fit Facebook Reels (≤ 90 s with the outro)", () => {
  assert.equal(M.tamKlip({ sahib: true }), true);
  assert.equal(M.tamKlip({ tam: true }), true);
  for (const a of [{}, { sahib: "true" }, { tam: 1 }, null]) assert.equal(M.tamKlip(a), false, JSON.stringify(a));
  assert.ok(V.TAM_MAX_S <= 90, "Facebook Reels API: ən çox 90 s");
  assert.equal(V.SAHIB_MAX_S, 86, "bütöv sığan ən uzun klip (sonluq 3,3 s + 0,3 s)");
  assert.equal(V.MAX_S, 59, "adi videolar dəyişmir");
});

test("tam: the frame check samples the whole 90 s window at the same density; ordinary clips keep the 60 s window", () => {
  const adi = M.kadrVaxtlari(97.7);
  assert.equal(adi.length, M.KADR_SAY);
  assert.ok(adi.at(-1) <= 60, JSON.stringify(adi));
  const tam = M.kadrVaxtlari(97.7, M.TAM_KADR_SAY, true);
  assert.equal(tam.length, 9);
  assert.equal(tam[0], 0.3);
  assert.equal(tam.at(-1), 89.7, "pəncərənin sonu da (90 − 0,3)");
  assert.ok(tam.every((t, i) => !i || t - tam[i - 1] <= 11.2), "kadrlar arası ~11 s");
  assert.equal(M.kadrVaxtlari(74.3, M.TAM_KADR_SAY, true).at(-1), 74, "qısa tam klip: öz sonuna qədər");
});

test("tam: the montage plan shows the clip from its first to its last frame, then the outro; a longer tam clip keeps its end", () => {
  const p = V.prepare(fixture, { cats: [], footage: true });
  // Ms. Rachel, 74,3 s (klip_s = dur − 0,25; render tam üçün min_s = klip_s).
  const t = V.timeline({ ...p, klip_s: 74.05, min_s: 74.05, tam: true, tamMax: V.TAM_MAX_S }, null);
  assert.equal(t.klipBas, 0);
  assert.equal(t.klipSon, 74.05, "klip axıradək");
  assert.equal(t.outro[0], t.klipSon);
  assert.ok(t.duration <= V.TAM_MAX_S && t.duration >= 74.05 + 2.8, String(t.duration));
  // SAHIB_MAX_S-lik klip bütöv sığır.
  const s = V.timeline({ ...p, klip_s: V.SAHIB_MAX_S - 0.25, min_s: V.SAHIB_MAX_S - 0.25, tam: true, tamMax: V.TAM_MAX_S }, null);
  assert.equal(s.klipBas, 0, JSON.stringify({ bas: s.klipBas, son: s.klipSon, d: s.duration }));
  assert.ok(s.duration <= V.TAM_MAX_S);
  // Premyer Liqa toplusu, 88,8 s: sığmır — sonu (sonuncu qol) saxlanır, başından ~2,7 s düşür, video 89,5 s-dən uzun deyil.
  const u = V.timeline({ ...p, klip_s: 88.55, min_s: 88.55, tam: true, tamMax: V.TAM_MAX_S }, null);
  assert.equal(Math.round((u.klipBas + u.klipSon) * 100) / 100, 88.55, "sonu daxildir");
  assert.ok(u.klipBas > 0 && u.klipBas < 3, String(u.klipBas));
  assert.ok(u.duration <= V.TAM_MAX_S, String(u.duration));
  // Eyni klip tam olmadan: 59 s-lik video.
  const adi = V.timeline({ ...p, klip_s: 59, min_s: 59 }, null);
  assert.ok(adi.duration <= V.MAX_S);
  // Tərcüməli tam klip: danışıqdan sonrakı səssiz hissə də göstərilir (adi klipdə TERCUME_QUYRUQ_S sonra kəsilir).
  const tc = { ...p, chunks: ["Birinci cümlə."], say: ["Birinci cümlə.", p.say.at(-1)], davam: [false, false], tercumeVaxt: [[2, 10]], klip_bas: 0 };
  assert.equal(V.timeline({ ...tc, klip_s: 70, min_s: 70, tam: true, tamMax: V.TAM_MAX_S }, null).klipSon, 70);
  assert.equal(V.timeline({ ...tc, klip_s: 59, min_s: 59 }, null).klipSon, 11.5);
});

test("tam: overlay finding, the pre-montage check and the render are wired to the whole window; the audio boundary does not pull a whole clip in", async () => {
  // tap: statik və Gemini tapması tam pəncərəni alır.
  const got = {};
  await VO.tap("k.mp4", { env: {}, tam: true, deps: { statik: (f, o) => { got.statik = o; return { qutular: [] }; }, gemini: async (f, o) => { got.gemini = o.tam; return { qutular: [], uzler: [] }; } } });
  assert.deepEqual(got.statik, { tam: true });
  assert.equal(got.gemini, true);
  // Montajdan əvvəlki yoxlama: 4 kadr bütün 88 s-dən (adi klip — 3 kadr ilk 59 s-dən).
  const vaxt = async (tam) => { let v = null; await VO.onYoxla("k.mp4", {}, 88, { env: { GEMINI_API_KEY: "g" }, tam, deps: { kadrlar: (f, t) => { v = t; return []; } } }); return v; };
  assert.deepEqual(await vaxt(true), [13.2, 33.4, 54.6, 74.8]);
  assert.deepEqual(await vaxt(false), [11.8, 29.5, 47.2]);
  const sv = read(".github/scripts/sosial-video.cjs"), vx = read(".github/scripts/video-xeber.cjs"), vo = read(".github/scripts/video-ortuk.cjs");
  assert.match(sv, /tam = MV\.tamKlip\(JSON\.parse\(fs\.readFileSync\(path\.join\(args\.dir, "xeber\.json"\)/);
  assert.match(sv, /await tapFn\(file, \{ env, log, tam \}\)/);
  assert.match(sv, /await onFn\(file, plan, olcu\.dur, \{ env, log, tam \}\)/);
  assert.match(vo, /\(deps\.kadrlar \|\| M\.kadrlar\)\(file, \{ tam \}\)/);
  assert.match(vx, /if \(tamK\) \{ p\.tam = true; p\.tamMax = TAM_MAX_S; p\.min_s = p\.klip_s;/);
  assert.match(vx, /const butov = p\.tam && tl\.klipBas < 0\.05;/);
  assert.match(vx, /&& !butov && \(opt\.env \|\| process\.env\)\.VIDEO_SERHED !== "0"/);
  assert.match(V.klipSetri(97.7, { klipBas: 0, klipSon: 85.9, duration: 89.5 }, 90), /göstərilən 0\.0–85\.9 s \(başdan; klipin 90\.0 s-dən sonrası/);
});
