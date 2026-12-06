// Bütöv klip (video-material, 2026-12-01; sahib: «epizod sonadək göstərilir», 11-ci video üçün «Toplunun bütün qolları axıradək olsun»;
// iş 46664465464 «Dog» — 104 s-lik klipin yalnız 3,6–50,6 s-i göstərildi). xeber.json-da sahib: true və ya tam: true olan klip 120 s-dək
// başdan sona göstərilir (koordinator, 2026-12-01: kəsmə yoxdur; 90 s-dən uzun video Facebook-a səhifə videosu kimi gedir); kadr
// yoxlaması, yad örtük tapması, montajdan əvvəlki yoxlama və son qapı bütün pəncərəyə baxır.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs"), path = require("path");
const V = require("../.github/scripts/video-xeber.cjs");
const M = require("../.github/scripts/video-menbe.cjs");
const VO = require("../.github/scripts/video-ortuk.cjs");

const fixture = JSON.parse(fs.readFileSync(path.join(__dirname, "fixtures", "video-xeber.json"), "utf8"));
const read = f => fs.readFileSync(path.join(__dirname, "..", f), "utf8");

test("tam: only sahib: true or tam: true makes a whole clip; the owner's longest clips (88.8, 97.7, 103.1 s) fit whole", () => {
  assert.equal(M.tamKlip({ sahib: true }), true);
  assert.equal(M.tamKlip({ tam: true }), true);
  // video.json (storyFields): YouTube və TikTok yalnız onu oxuyur — sahibin seçimi «bütün hesablarda» (video-material, iş 46715883331).
  assert.equal(V.storyFields({ title: "Çiyələk", tam: true, sahib: "2127" }).sahib, 1);
  assert.equal(V.storyFields({ title: "Adi" }).sahib, undefined);
  for (const a of [{}, { sahib: "true" }, { tam: 1 }, null]) assert.equal(M.tamKlip(a), false, JSON.stringify(a));
  assert.equal(V.TAM_MAX_S, 120);
  assert.equal(V.SAHIB_MAX_S, 116, "bütöv sığan ən uzun klip (sonluq 3,3 s + 0,3 s)");
  for (const d of [88.8, 97.7, 103.1]) assert.ok(d <= V.SAHIB_MAX_S, String(d));
  assert.equal(M.TAM_PENCERE_S, V.TAM_MAX_S, "yoxlamaların pəncərəsi videonun həddi qədərdir");
  assert.equal(V.MAX_S, 90, "adi videolar — ümumi hədd 90 s (sahib, 2026-12-06); tam klip 120 s-də qalır");
});

test("tam: the frame check samples the whole 120 s window at the same density; ordinary clips use the common 90 s window", () => {
  const adi = M.kadrVaxtlari(97.7);
  assert.equal(adi.length, M.KADR_SAY);
  assert.ok(adi.at(-1) <= 90, JSON.stringify(adi));
  const tam = M.kadrVaxtlari(150, M.TAM_KADR_SAY, true);
  assert.equal(tam.length, 12);
  assert.equal(tam[0], 0.3);
  assert.equal(tam.at(-1), 119.7, "pəncərənin sonu da (120 − 0,3)");
  assert.ok(tam.every((t, i) => !i || t - tam[i - 1] <= 11), "kadrlar arası ~11 s");
  assert.equal(M.kadrVaxtlari(103.1, M.TAM_KADR_SAY, true).at(-1), 102.8, "baca (103,1 s): öz sonuna qədər");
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
  // Premyer Liqa toplusu (88,8 s) və baca (103,1 s): bütöv.
  for (const d of [88.8, 103.1]) {
    const b = V.timeline({ ...p, klip_s: d - 0.25, min_s: d - 0.25, tam: true, tamMax: V.TAM_MAX_S }, null);
    assert.equal(b.klipBas, 0, String(d));
    assert.equal(b.klipSon, Math.round((d - 0.25) * 100) / 100);
    assert.ok(b.duration <= V.TAM_MAX_S, String(b.duration));
  }
  // Həddən uzun tam klip (125 s): sonu saxlanır, başı düşür, video 120 s-dən uzun deyil.
  const u = V.timeline({ ...p, klip_s: 120, min_s: 120, tam: true, tamMax: V.TAM_MAX_S }, null);
  assert.equal(Math.round((u.klipBas + u.klipSon) * 100) / 100, 120, "sonu daxildir");
  assert.ok(u.klipBas > 0 && u.klipBas < 4, String(u.klipBas));
  assert.ok(u.duration <= V.TAM_MAX_S, String(u.duration));
  // Eyni klip tam olmadan: 90 s-lik video (ümumi hədd).
  const adi = V.timeline({ ...p, klip_s: 90, min_s: 90 }, null);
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
  // Montajdan əvvəlki yoxlama: bütöv klipdə ilk kadr + hər 2 s (bir sorğuda); adi klip — ilk kadr + 3 kadr ilk 90 s-dən.
  const vaxt = async (tam) => { let v = null; await VO.onYoxla("k.mp4", {}, 88, { env: { GEMINI_API_KEY: "g" }, tam, deps: { kadrlar: (f, t) => { v = t; return []; } } }); return v; };
  const sik = await vaxt(true);
  assert.equal(sik[0], 0.3);
  assert.equal(sik.length, 44, "hər 2 s-dən bir (sahibin kartı 2 s görünürdü)");
  assert.ok(sik.every((t, i) => !i || t - sik[i - 1] <= 2.01) && sik.at(-1) >= 86, JSON.stringify(sik));
  assert.deepEqual(await vaxt(false), [0.3, 17.6, 44, 70.4]);
  const sv = read(".github/scripts/sosial-video.cjs"), vx = read(".github/scripts/video-xeber.cjs"), vo = read(".github/scripts/video-ortuk.cjs");
  assert.match(sv, /tam = MV\.tamKlip\(JSON\.parse\(fs\.readFileSync\(path\.join\(args\.dir, "xeber\.json"\)/);
  assert.match(sv, /await tapFn\(file, \{ env, log, tam \}\)/);
  assert.match(sv, /await onFn\(file, plan, olcu\.dur, \{ env, log, tam, planOf \}\)/);
  assert.match(vo, /\(deps\.kadrlar \|\| M\.kadrlar\)\(file, \{ tam \}\)/);
  assert.match(vx, /if \(tamK\) \{ p\.tam = true; p\.tamMax = TAM_MAX_S; p\.min_s = p\.klip_s;/);
  assert.match(vx, /const butov = p\.tam && tl\.klipBas < 0\.05;/);
  assert.match(vx, /&& !butov && \(opt\.env \|\| process\.env\)\.VIDEO_SERHED !== "0"/);
  assert.match(V.klipSetri(125, { klipBas: 1.4, klipSon: 116.1, duration: 120 }, 120), /göstərilən 1\.4–117\.5 s \(başından 1\.4 s düşdü, mənbənin son 7\.5 s-i göstərilmir; klipin 120\.0 s-dən sonrası/);
  // Canlı önizləmə (iş 47626204032 — tam həddi səhvən 90 idi): düşən saniyələr jurnalda görünür.
  assert.match(V.klipSetri(97.7, { klipBas: 4.1, klipSon: 85.9, duration: 89.5 }, 90), /göstərilən 4\.1–90\.0 s \(başından 4\.1 s düşdü, mənbənin son 7\.7 s-i göstərilmir; klipin 90\.0 s-dən sonrası/);
  assert.match(V.klipSetri(44.95, { klipBas: 14.75, klipSon: 30, duration: 33.6 }, 90), /başından 14\.8 s düşdü, sonu saxlandı\)/);
  assert.match(V.klipSetri(20, { klipBas: 0, klipSon: 19.75, duration: 23.4 }, 90), /göstərilən 0\.0–19\.8 s \(başdan\)/);
  // Son qapı: uzun videoda kadrlar arası ~12 s (8 nöqtə + örtük kadrı); 60 s-ə qədər əvvəlki 4 nöqtə.
  const uzun = VO.qapiVaxtlari({ duration: 106.6, outroAt: 102.85, cover_s: 0.3 }, []);
  assert.equal(uzun.length, 9, JSON.stringify(uzun));
  assert.ok(uzun.every((t, i) => !i || t - uzun[i - 1] <= 12.5), JSON.stringify(uzun));
  assert.ok(uzun.at(-1) >= 90, "klipin sonuna yaxın");
  assert.equal(VO.qapiVaxtlari({ duration: 56.2, outroAt: 52.6, cover_s: 0.3 }, []).length, 5);
});

// Son format yoxlaması (sosial-video.yml «Videonu yoxla»): bütöv klip TAM_MAX_S-dək keçir, qalan video 60 s-dək (iş 46858811363,
// Ms. Rachel — 71,6 s-lik bütöv klip «müddət» ilə dayandı). Yoxlamanın öz kodu iş axınındadır: həmin sətir burada işlədilir.
test("tam: the final format check lets a whole clip show up to SAHIB_MAX_S (video ≤ TAM_MAX_S with the outro); every other video stays ≤ 90 s", () => {
  const yml = fs.readFileSync(path.join(__dirname, "..", ".github", "workflows", "sosial-video.yml"), "utf8");
  const setir = bas => yml.split("\n").find(l => l.trim().startsWith(bas));
  const a = setir("const VXM = "), b = setir("if (!(m.duration >= 8 && m.duration <= maxS))"), c = setir("if (m.tam === true && !(Number(m.klipSon) > 0");
  assert.ok(a && b && c, "«Videonu yoxla» addımında müddət həddi və bütöv klipin SAHIB_MAX_S həddi");
  const yoxla = new Function("m", "require", ["const bad = [];", a, b, c, "return bad;"].join("\n"));
  const req = p => require(path.join(__dirname, "..", p));
  assert.equal(V.TAM_MAX_S, 120);
  assert.equal(V.SAHIB_MAX_S, 116);
  assert.deepEqual(yoxla({ tam: true, duration: 71.6, klipSon: 68 }, req), [], "Rachel: 71,6 s bütöv klip (68 s göstərilir) keçir");
  assert.deepEqual(yoxla({ tam: true, duration: 119.6, klipSon: 116 }, req), [], "SAHIB_MAX_S-lik klip sonluqla keçir");
  assert.match(yoxla({ tam: true, duration: 119.9, klipSon: 117 }, req).join(" | "), /göstərilən hissəsi 117 s \(hədd SAHIB_MAX_S 116 s\)/);
  assert.match(yoxla({ tam: true, duration: 120.4, klipSon: 116 }, req)[0], /müddət 120\.4 \(hədd 120 s\)/);
  assert.match(yoxla({ tam: true, duration: 71.6 }, req)[0], /göstərilən hissəsi undefined/, "klipSon yoxdursa bütöv klip getmir");
  assert.deepEqual(yoxla({ duration: 71.6, klipSon: 68 }, req), [], "adi video 90 s-dək keçir (ümumi hədd, 2026-12-06)");
  assert.match(yoxla({ duration: 91.2, klipSon: 87 }, req)[0], /müddət 91\.2 \(hədd 90 s\)/, "bütöv olmayan video 90 s-dən uzun getmir");
  assert.match(yoxla({ tam: "1", duration: 91.2 }, req)[0], /hədd 90 s/, "yalnız tam: true");
  assert.match(yoxla({ tam: true, duration: 6, klipSon: 3 }, req)[0], /müddət 6/);
});

// Reqressiya (koordinator, 2026-12-06): #684-ün ilk variantı sahibin tam klipini 90 s-ə endirmişdi — 97,7 s-lik pişik klipinin başından 4,1 s,
// sonundan 7,7 s düşdü (iş 47626204032). Sahibin «tam verilsin», «epizod sonadək» qaydası: tam klip 120 s-dək, ≤ SAHIB_MAX_S (116) bütöv.
test("regression: the owner's 97.7 s whole clip is shown whole (not cut to 90); a 118 s whole clip is cut to fit 120 with its end kept", () => {
  const p = V.prepare(fixture, { cats: [], footage: true });
  const b = V.timeline({ ...p, klip_s: 97.45, min_s: 97.45, tam: true, tamMax: V.TAM_MAX_S }, null);
  assert.equal(b.klipBas, 0, "başı düşmür");
  assert.equal(b.klipSon, 97.45, "göstərilən hissə = dur − 0,25");
  assert.ok(b.duration <= 120 && b.duration > 90, String(b.duration));
  const u = V.timeline({ ...p, klip_s: 117.75, min_s: 117.75, tam: true, tamMax: V.TAM_MAX_S }, null);
  assert.ok(u.klipBas > 0, "118 s: başı düşür");
  assert.equal(Math.round((u.klipBas + u.klipSon) * 100) / 100, 117.75, "sonu saxlanır");
  assert.ok(u.klipSon <= V.SAHIB_MAX_S + 0.5 && u.duration <= 120, JSON.stringify({ son: u.klipSon, d: u.duration }));
});
