// Diktorlu tərcümə (koordinator, 2026-12-06 — sahibin iki qaydası birlikdə: «altyazı ümumiyyətlə olmasın» (12-06) və «Axıra qədər bütün
// tərcümə verilməlidir ki, mənası olsun videonun» (12-01)): xarici danışıqlı klipdə tərcümə ekranda yazı deyil, diktorun səsidir — hər
// seqment danışığın öz anında, orijinal səs altda zəifləyir; sığmayan seqment bir az sürətlənir (≤ DUBLAJ.tempoMax), ondan da sığmırsa
// video hazırlanmır (mətn kəsilmir). ffmpeg burada işləmir: plan, filtr qrafı və render-in qapıları yoxlanır. Saat dondurulub.
"use strict";
const test = require("node:test");
const { mock } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs"), path = require("path"), os = require("os");
const V = require("../.github/scripts/video-xeber.cjs");

const fixture = JSON.parse(fs.readFileSync(path.join(__dirname, "fixtures", "video-xeber.json"), "utf8"));
const cats = [{ slug: "cemiyyet", label: "Cəmiyyət" }, { slug: "gundem", label: "Gündəm" }];
const SEG = [{ b: 0.4, s: 5.2, az: "Biz bu oyunu qazanmaq üçün gəlmişik." }, { b: 6, s: 12.5, az: "Komanda çox yaxşı hazırlaşıb, hamı hazırdır." },
  { b: 13, s: 21, az: "Azarkeşlərə təşəkkür edirik." }];
const saat = () => mock.timers.enable({ apis: ["Date"], now: Date.parse("2026-12-06T12:00:00Z") });

test("diktor: every segment is placed at its own moment; a long one is sped up at most 1.25×; one that still does not fit rejects the clip with the reason — the text is never cut", () => {
  saat();
  try {
    assert.deepEqual([V.DUBLAJ.tempoMax, V.DUBLAJ.duck, V.DUBLAJ.gecikme], [1.25, 0.22, 0.5]);
    // Sığır: tempo 1, hər seqment öz başlanğıcında.
    const ok = V.dublajPlan(SEG, [[0, 3.5], [3.5, 8.9], [8.9, 11]], { bas: 0, son: 22 });
    assert.ok(ok.plan, ok.xeta);
    assert.deepEqual(ok.plan.map(q => [q.at, q.tempo]), [[0.4, 1], [6, 1], [13, 1]]);
    assert.equal(ok.plan.length, SEG.length, "bütün seqmentlər səsdədir");
    for (let i = 0; i + 1 < ok.plan.length; i++) assert.ok(ok.plan[i].son <= ok.plan[i + 1].at, `seqment ${i + 1} növbətinin üstünə minmir`);
    // Klip başdan bir az kəsilibsə (bas) vaxt çıxışa köçür.
    assert.deepEqual(V.dublajPlan(SEG, [[0, 3.5], [3.5, 8.9], [8.9, 11]], { bas: 0.3, son: 22 }).plan.map(q => q.at), [0.1, 5.7, 12.7]);
    // 2-ci seqment 8,5 s, pəncərəsi 7,45 s (6 → növbətinin başı 13 + gecikmə 0,5 − ara 0,05): bir az sürətlənir, növbəti ən çox 0,5 s gec başlayır.
    const tez = V.dublajPlan(SEG, [[0, 3.5], [3.5, 12], [12, 13.5]], { bas: 0, son: 22 });
    assert.ok(tez.plan[1].tempo > 1 && tez.plan[1].tempo <= 1.25 && tez.plan[1].son <= 13.45 + 1e-6, JSON.stringify(tez.plan[1]));
    assert.ok(tez.plan[2].at >= 13 && tez.plan[2].at <= 13.5 + 1e-6 && tez.plan[2].at >= tez.plan[1].son, JSON.stringify(tez.plan[2]));
    // 7 s 6,95 s-lik pəncərəyə gecikmə ilə sığır — sürətlənmir.
    assert.equal(V.dublajPlan(SEG, [[0, 3.5], [3.5, 10.5], [10.5, 12]], { bas: 0, son: 22 }).plan[1].tempo, 1);
    // 1,25×-dən çox lazımdır: rədd, səbəb ilə; mətn kəsilmir (plan yoxdur).
    const redd = V.dublajPlan(SEG, [[0, 3.5], [3.5, 13], [13, 15]], { bas: 0, son: 22 });
    assert.ok(!redd.plan && /diktorun 2-ci seqmenti \(9\.5 s\) öz vaxtına \(7\.4 s, 0\.5 s gecikmə ilə\) 1\.25× sürətlə də sığmır — mətn kəsilmir, video hazırlanmır/.test(redd.xeta), redd.xeta);
    // Son seqment klipin sonuna qədərdir (son).
    assert.match(V.dublajPlan(SEG, [[0, 3.5], [3.5, 8.9], [8.9, 20]], { bas: 0, son: 18 }).xeta, /3-cü seqmenti|göstərilən hissədən/);
    // Göstərilən hissədən kənarda qalan seqment (başı kəsilib): tərcümə axıradək verilə bilmir.
    assert.match(V.dublajPlan(SEG, [[0, 3.5], [3.5, 8.9], [8.9, 11]], { bas: 2, son: 22 }).xeta, /1-ci seqmenti .* kənardadır — tərcümə axıradək verilə bilmir/);
    assert.match(V.dublajPlan(SEG, [[0, 1]], {}).xeta, /hissələri tərcümə ilə uyğun deyil/);
  } finally { mock.timers.reset(); }
});

test("diktor: a narrator part is measured without its trailing pause (and leading silence) — the live Rachel check failed a 1.6 s window on the pause alone", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "diktor-wav-"));
  try {
    // 24 kHz, mono: 0–0,3 s sükut, 0,3–1,5 s ton, 1,5–2,2 s sükut (hissə 1); 2,2–3,0 s ton, 3,0–3,4 s sükut (hissə 2).
    const sr = 24000, n = Math.round(3.4 * sr), pcm = Buffer.alloc(n * 2);
    const ton = (a, b) => { for (let i = Math.round(a * sr); i < Math.round(b * sr); i++) pcm.writeInt16LE(Math.round(8000 * Math.sin(i / 10)), i * 2); };
    ton(0.3, 1.5); ton(2.2, 3.0);
    const h = Buffer.alloc(44);
    h.write("RIFF", 0, "latin1"); h.writeUInt32LE(36 + pcm.length, 4); h.write("WAVE", 8, "latin1"); h.write("fmt ", 12, "latin1"); h.writeUInt32LE(16, 16);
    h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22); h.writeUInt32LE(sr, 24); h.writeUInt32LE(sr * 2, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34);
    h.write("data", 36, "latin1"); h.writeUInt32LE(pcm.length, 40);
    const f = path.join(dir, "d.wav");
    fs.writeFileSync(f, Buffer.concat([h, pcm]));
    const [p1, p2] = V.nitqAraligi(f, [[0, 2.2], [2.2, 3.4]]);
    assert.ok(Math.abs(p1[0] - 0.28) <= 0.03 && Math.abs(p1[1] - 1.58) <= 0.03, `hissə 1: ${p1}`);
    assert.ok(Math.abs(p2[0] - 2.2) <= 0.03 && Math.abs(p2[1] - 3.08) <= 0.03, `hissə 2: ${p2}`);
    // Pəncərə 1,45 s (növbəti 1,0 + gecikmə 0,5 − ara 0,05): fasilə ilə (2,2 s) 1,25×-ə sığmazdı, danışıq (1,3 s) sığır.
    const seg = [{ b: 0, s: 1, az: "Bir." }, { b: 1, s: 3, az: "İki." }];
    assert.ok(V.dublajPlan(seg, [[0, 2.2], [2.2, 3.4]], { son: 3.4 }).xeta);
    assert.ok(V.dublajPlan(seg, [p1, p2], { son: 3.4 }).plan);
    // Oxunmayan fayl — hissələr olduğu kimi.
    assert.deepEqual(V.nitqAraligi(path.join(dir, "yoxdur.wav"), [[0, 1]]), [[0, 1]]);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test("diktor: the audio graph — the source sound ducks under each segment, every segment is trimmed from the narrator file and delayed to its moment; the screen has no caption", () => {
  saat();
  try {
    const p = V.prepare(fixture, { cats, footage: true });
    p.chunks = []; p.say = [p.say.at(-1)]; p.davam = [false];
    const tl = V.timeline({ ...p, min_s: 22 }, null);
    const plan = V.dublajPlan(SEG, [[0, 3.5], [3.5, 12], [12, 13.5]], { bas: 0, son: 22 }).plan;
    const args = V.ffmpegArgs({ tl, assFile: "video.ass", logo: "logo.png", out: "o.mp4", clips: [{ file: "k.mp4", dur: 22, w: 1080, h: 1920 }], p, origAudio: "k.mp4", dublaj: { file: "diktor.wav", plan } });
    const fc = args[args.indexOf("-filter_complex") + 1], inputs = args.flatMap((a, i) => (a === "-i" ? [args[i + 1]] : []));
    assert.deepEqual(inputs.slice(-2), ["k.mp4", "diktor.wav"], "orijinal səs və diktorun faylı");
    assert.match(fc, /\[oa\]volume=0\.22:enable='between\(t,0\.400,[\d.]+\)\+between\(t,6\.000,[\d.]+\)\+between\(t,13\.\d+,[\d.]+\)'\[od\]/, "orijinal səs seqmentlərin vaxtında altda");
    const seg = [...fc.matchAll(/\[d(\d)\]atrim=([\d.]+):([\d.]+),asetpts=PTS-STARTPTS(?:,atempo=([\d.]+))?,adelay=(\d+):all=1\[e\1\]/g)];
    assert.equal(seg.length, SEG.length, "bütün tərcümə seqmentləri səsdədir");
    assert.deepEqual(seg.map(m => +m[5]), plan.map(q => Math.round(q.at * 1000)));
    assert.ok(+seg[2][5] >= 13000 && +seg[2][5] <= 13500, "3-cü seqment ən çox 0,5 s gec");
    assert.ok(seg[1][4] && +seg[1][4] > 1 && +seg[1][4] <= 1.25, "uzun seqment sürətlənir");
    assert.match(fc, /\[od\]\[e0\]\[e1\]\[e2\]amix=inputs=4:duration=first:normalize=0,alimiter=limit=0\.95,atrim=0:[\d.]+,aresample=48000\[a\]/);
    const ass = V.ass(p, tl);
    assert.ok(!/^Style: Cap,/m.test(ass) && !/,Cap,/.test(ass), "ekranda altyazı yoxdur");
  } finally { mock.timers.reset(); }
});

test("diktor: render takes the translation path with the narrator (no caption), and a segment that does not fit rejects the clip before the montage with its reason in the log", async () => {
  saat();
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "diktor-"));
  try {
    fs.writeFileSync(path.join(dir, "klip-menbe.mp4"), "x");
    const x = { ...fixture, id: "dikt".padEnd(16, "0"), kind: "x", tur: "x", movzu: "xeber", qisa: "Komanda oyuna hazırdır", menbeVideo: { file: "klip-menbe.mp4", kredit: "@a (X)" },
      ses_qrup: { grup: 2, qol: "altyazi", sebeb: "xarici dildə danışıq (en 0.99)", dil: "en" }, ses: false, orijinal_ses: true, tercume: { dil: "en", ehate: 0.97, seqmentler: SEG } };
    const logs = [], ses = [];
    const opt = spans => ({ policy: () => "", cats, log: s => logs.push(s), base: dir, voice: false, env: { VIDEO_SERHED: "0", VIDEO_SAHNE: "0" },
      menbeKlip: f => ({ file: f, w: 720, h: 1280, dur: 22 }), probe: () => ({ acodec: "aac" }),
      dublajSes: segs => { ses.push(segs.map(s => s.az)); return { file: path.join(dir, "diktor.wav"), parts: spans }; } });
    // Sığmır: montajdan əvvəl qapı, səbəb jurnalda.
    await assert.rejects(V.render(x, path.join(dir, "video.mp4"), opt([[0, 3.5], [3.5, 13], [13, 15]])), e => e.qapi === true && /diktorlu tərcümə: diktorun 2-ci seqmenti .* sığmır — mətn kəsilmir/.test(e.message));
    assert.deepEqual(ses[0], SEG.map(s => s.az), "diktor bütün tərcüməni oxuyur");
    // Sığır: diktorlu yol (ffmpeg burada yoxdur — montaj addımında düşür, qapı deyil).
    logs.length = 0;
    await assert.rejects(V.render(x, path.join(dir, "video.mp4"), opt([[0, 3.5], [3.5, 8.9], [8.9, 11]])), e => e.qapi !== true);
    assert.ok(logs.some(s => /tərcümə \(en\) — 3 seqment diktorla/.test(s)) && logs.some(s => /diktorlu tərcümə — 3 seqment öz anında, orijinal səs altda/.test(s)), logs.join("\n"));
    assert.ok(!logs.some(s => /altyazı/.test(s) && /tərcümə/.test(s)), "tərcümə altyazısı yoxdur");
  } finally { mock.timers.reset(); fs.rmSync(dir, { recursive: true, force: true }); }
});

// Danışıqdan qısa (koordinator, 2026-12-06, #720-dən sonra): tərcüməni diktor seqmentin öz vaxtında oxuyur — uzun tərcümə sürətlənir
// (DUBLAJ.tempoMax) və ya videonu saxlayır. Sorğu Gemini-dən hər hissənin orijinaldan qısa tərcüməsini istəyir; məna tam qalır.
test("diktor: the translation prompt asks for a version shorter than the speech (the narrator reads it in the segment's own time), meaning kept whole, no on-screen subtitle", () => {
  const q = require("../.github/scripts/video-yazi.cjs").tercumeQayda({ dil: "en" });
  assert.match(q, /diktor öz vaxtında/);
  assert.match(q, /hər hissənin tərcüməsi danışıqdan qısa olsun/);
  assert.match(q, /hissənin vaxtından qısa sürsün/);
  assert.match(q, /mənanı tam ver, xülasə etmə, mənadan heç nə atma/);
  assert.doesNotMatch(q, /ekranda altyazı/, "tərcümə ekranda yazı deyil");
  assert.doesNotMatch(q, /qısaltma,/, "«qısaltma» qadağası «danışıqdan qısa» ilə toqquşmasın");
});

// Diktorsuz sətirlər (sahib, 2026-12-07, @Rainmaker1973 — video-yazi.cjs tercumeMena üçüncü cəhd): üç yoxlamadan keçməyən sətir dublajsız,
// orijinal səslə qalır. Montajın əhatə qapısı: tərcümə + diktorsuz ≥ 90%, tərcümənin özü ≥ 75%; diktorsuz pay yoxdursa qayda əvvəlki kimi.
test("diktor: the coverage gate counts no-voice lines (dubbed + no-voice ≥ 90%, dubbed ≥ 75%); without them the 90% rule is unchanged", async () => {
  saat();
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "diktorsuz-"));
  try {
    fs.writeFileSync(path.join(dir, "klip-menbe.mp4"), "x");
    const x = tc => ({ ...fixture, id: "dzsz".padEnd(16, "0"), kind: "x", tur: "x", movzu: "xeber", qisa: "Komanda oyuna hazırdır", menbeVideo: { file: "klip-menbe.mp4", kredit: "@a (X)" },
      ses_qrup: { grup: 2, qol: "altyazi", sebeb: "xarici dildə danışıq (en 0.99)", dil: "en" }, ses: false, orijinal_ses: true, tercume: { dil: "en", seqmentler: SEG, ...tc } });
    const logs = [];
    const opt = { policy: () => "", cats, log: s => logs.push(s), base: dir, voice: false, env: { VIDEO_SERHED: "0", VIDEO_SAHNE: "0" },
      menbeKlip: f => ({ file: f, w: 720, h: 1280, dur: 22 }), probe: () => ({ acodec: "aac" }),
      dublajSes: () => ({ file: path.join(dir, "diktor.wav"), parts: [[0, 3.5], [3.5, 8.9], [8.9, 11]] }) };
    const qapi = e => e.qapi === true && /tərcümə danışığın \d+%-ni əhatə edir/.test(e.message);
    await assert.rejects(V.render(x({ ehate: 0.8 }), path.join(dir, "video.mp4"), opt), qapi, "diktorsuz pay yoxdur: 80% < 90%");
    await assert.rejects(V.render(x({ ehate: 0.7, diktorsuz_pay: 0.25 }), path.join(dir, "video.mp4"), opt), e => qapi(e) && /\(\+ diktorsuz 25%\)/.test(e.message), "tərcümənin özü 70% < 75%");
    logs.length = 0;
    await assert.rejects(V.render(x({ ehate: 0.8, diktorsuz_pay: 0.15 }), path.join(dir, "video.mp4"), opt), e => e.qapi !== true, "qapıdan keçir (ffmpeg burada yoxdur)");
    assert.ok(logs.some(s => /əhatə 80% \+ diktorsuz 15% \(orijinal səs\)/.test(s)), logs.join("\n"));
  } finally { mock.timers.reset(); fs.rmSync(dir, { recursive: true, force: true }); }
});
