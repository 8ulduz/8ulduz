// Oxunuş qaydası və sınaq (sahib, 2026-11-29): mənbə videosunun səsinə görə qrup (video_qrup.py, tests/test_video_qrup.py) və montajın
// diktorsuz qolu (video-xeber.cjs: orijinal səs, yalnız başlıq). ffmpeg burada işləmir: arqumentlər və vaxt planı yoxlanır.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs"), path = require("path"), os = require("os");
const V = require("../.github/scripts/video-xeber.cjs");
const SV = require("../.github/scripts/sosial-video.cjs");

const root = path.join(__dirname, "..");
const read = f => fs.readFileSync(path.join(root, f), "utf8");
const fixture = JSON.parse(read("tests/fixtures/video-xeber.json"));
const cats = [{ slug: "cemiyyet", label: "Cəmiyyət" }, { slug: "gundem", label: "Gündəm" }];

test("oxunuş: the no-narrator arm takes the source clip's own sound (from the start, silence after), not the TTS and not silence", () => {
  const p = V.prepare(fixture, { cats, footage: true }), tl = V.timeline(p, null);
  const clips = [{ file: "klip-menbe.mp4", dur: 40, w: 1080, h: 1920 }];
  const args = V.ffmpegArgs({ tl, assFile: "video.ass", logo: "logo.png", out: "o.mp4", clips, p, origAudio: "klip-menbe.mp4" });
  const fc = args[args.indexOf("-filter_complex") + 1];
  const inputs = args.flatMap((a, i) => (a === "-i" ? [args[i + 1]] : []));
  assert.equal(inputs.at(-1), "klip-menbe.mp4", "son giriş mənbənin öz faylıdır (səs üçün, -stream_loop yoxdur)");
  assert.match(fc, /\[\d+:a\]aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo,loudnorm=I=-16:TP=-1\.5:LRA=11,apad,atrim=0:[\d.]+,aresample=48000\[a\]/);
  assert.ok(!args.includes("anullsrc=channel_layout=stereo:sample_rate=48000"));
  const sessiz = V.ffmpegArgs({ tl, assFile: "video.ass", logo: "logo.png", out: "o.mp4", clips, p });
  assert.ok(sessiz.includes("anullsrc=channel_layout=stereo:sample_rate=48000"), "orijinal səs yoxdursa (və diktor yoxdursa) sükut");
  // Azərbaycanca danışıq (qrup 1): ekranda yalnız başlıq və sonluq — şərhin altyazısı yoxdur, video klip boyu (p.min_s).
  const q = { ...p, chunks: [], min_s: 40 }, tq = V.timeline(q, null);
  assert.equal(tq.chunks.length, 0);
  assert.ok(tq.duration >= 39 && tq.duration <= V.MAX_S, `klip boyu: ${tq.duration}`);
});

test("oxunuş: the montage wiring — no TTS on the original-sound arm, the group in video.json and the log; the experiment record is kept 21 days", () => {
  const vx = read(".github/scripts/video-xeber.cjs");
  assert.match(vx, /const wantVoice = !orijinal && \(opt\.voice \?\?/);
  assert.match(vx, /if \(a\.yalniz_basliq\) p\.chunks = \[\];/);
  // video.json-da səs qrupu qalır; söz vaxtları (video_qrup.py sozler — montajın səs sərhədi üçün) yalnız sayı ilə.
  assert.match(vx, /\.\.\.\(a\.ses_qrup \? \{ ses_qrup: \(\(\{ sozler, \.\.\.q \}\) => \(\{ \.\.\.q, \.\.\.\(sozler \? \{ soz: sozler\.length \} : \{\}\) \}\)\)\(a\.ses_qrup\) \} : \{\}\)/);
  assert.match(vx, /orijinal səs, diktorsuz/);
  const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "oxunus-")), "s.json"), now = Date.parse("2026-11-29T10:00:00Z");
  fs.writeFileSync(f, JSON.stringify({ sx: { a: { t: now / 1000 - 15 * 86400, grup: 3, qol: "orijinal" }, b: { t: now / 1000 - 22 * 86400, grup: 2, qol: "oxunus" } } }));
  assert.deepEqual(Object.keys(SV.readState(f, now).sx), ["a"], "iki həftəlik sınaq + ara: 21 gün");
  const sv = read(".github/scripts/sosial-video.cjs");
  assert.match(sv, /\(state\.sx \|\|= \{\}\)\[x\.id\] = \{ t, grup: sq\.grup, qol: sq\.qol/);
  assert.match(sv, /if \(r\.id\) ids\[net\.name\] = String\(r\.id\);/, "Facebook/Instagram media nömrəsi (baxış ölçüsü üçün)");
});

test("oxunuş: workflow — the group step runs before the montage, never for the weather video, and cannot break the video (continue-on-error)", () => {
  const wf = read(".github/workflows/sosial-video.yml");
  const i = wf.indexOf("- name: Səs qrupu (oxunuş sınağı)"), j = wf.indexOf("- name: Video hazırla");
  assert.ok(i > 0 && j > i, "səs qrupu montajdan əvvəldir");
  const step = wf.slice(i, j);
  assert.match(step, /steps\.sec\.outputs\.tur != 'hava'/);
  assert.match(step, /continue-on-error: true/);
  assert.match(step, /python3 \.github\/scripts\/video_qrup\.py video-out\/xeber\.json/);
  assert.match(step, /VIDEO_SINAQ: \$\{\{ vars\.VIDEO_SINAQ \}\}/);
  // İkinci rəy (iş 46401015253): turbo geri dinləmənin keşindən — səs qrupu addımı onun yerini bilir, keş addımı ondan əvvəldir.
  assert.match(step, /VIDEO_DINLE_QOVLUQ: \/home\/runner\/\.cache\/dil-asr/);
  assert.ok(wf.indexOf("- name: Dinləmə modelinin keşi") < i, "turbo keşi səs qrupundan əvvəl bərpa olunur");
  assert.ok(wf.includes(".github/scripts/video_qrup.py"), "skript checkout-dadır");
});

// Xarici danışıq tərcüməsiz getmir (koordinator, 2026-11-30; iş 46350760548): Mareskanın ingiliscə mətbuat konfransı, 9,1 s klip — oxunuş
// sığmadı, video 0 altyazı, orijinal ingilis səsi ilə getdi. İndi qrup 2-də oxunuş sığmırsa azərbaycanca yazı qalır; o da sığmırsa video yoxdur.
test("oxunuş: foreign speech never goes untranslated — a short clip with no room for narration or Azerbaijani captions is not made; since 2026-12-06 (no captions) a longer one is not made either; a translated clip is read by the narrator, never shown as text", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "xarici-"));
  fs.writeFileSync(path.join(dir, "klip-menbe.mp4"), "x");
  const qrup2 = { grup: 2, qol: "altyazi", sebeb: "xarici dildə danışıq (en 0.37; 7.8 s nitq, 25 söz — dil əminliyi aşağı, nitq güclü)", dil: "en" };
  const x = { ...fixture, id: "enso".padEnd(16, "0"), kind: "x", tur: "x", movzu: "xeber", menbeVideo: { file: "klip-menbe.mp4", kredit: "@FabrizioRomano (X)" }, ses_qrup: qrup2, ses: false, orijinal_ses: true };
  const opt = d => ({ policy: () => "", cats, log: () => {}, base: dir, voice: false, menbeKlip: f => ({ file: f, w: 480, h: 852, dur: d }) });
  // Sahib, 2026-12-01 («Axıra qədər bütün tərcümə verilməlidir ki, mənası olsun videonun»): qrup 2-də tam tərcümə (seçimin yazdığı
  // `tercume`) yoxdursa video hazırlanmır — qısa da, uzun da. VIDEO_TERCUME=0 əvvəlki qaydanı qaytarır (aşağıda).
  for (const d of [9.1, 15]) await assert.rejects(V.render(x, path.join(dir, "video.mp4"), opt(d)), /xarici dildə danışıq .* tam tərcümə yoxdur: video hazırlanmır/);
  const kohne = process.env.VIDEO_TERCUME;
  process.env.VIDEO_TERCUME = "0";
  try {
    await assert.rejects(V.render(x, path.join(dir, "video.mp4"), opt(9.1)), /xarici dildə danışıq .* klipə nə oxunuş, nə azərbaycanca yazı sığır: tərcüməsiz video hazırlanmır/);
    // 15 s klip: əvvəl azərbaycanca yazı ilə gedirdi; altyazı yoxdur (sahib, 2026-12-06) — oxunuşsuz xarici danışıq da hazırlanmır.
    await assert.rejects(V.render(x, path.join(dir, "video.mp4"), opt(15)), /tərcüməsiz video hazırlanmır/);
  } finally { if (kohne == null) delete process.env.VIDEO_TERCUME; else process.env.VIDEO_TERCUME = kohne; }
  // Tərcümə var, amma danışıq göstərilə bilən hissədən (90 s-lik hədd, sonluqla 86,4 s) uzundur və həddən əvvəl cümlə sonu yoxdur — video
  // yoxdur (cümlənin ortasında kəsim olmur; cümlə sonu olanda klip orada kəsilir — tests/tam-90.test.cjs). Və ya əhatəsi azdır.
  const tc = { dil: "en", ehate: 0.97, seqmentler: [{ b: 0.4, s: 5.2, az: "Biz bu oyunu qazanmaq üçün gəlmişik" }, { b: 6, s: 100, az: "Uzun nitq." }] };
  // 3 dəqiqə qaydası (2026-12-06): 3 dəqiqəyə sığmayan klipdən video hazırlanmır — yarımçıq kəsilmir.
  await assert.rejects(V.render({ ...x, tercume: tc }, path.join(dir, "video.mp4"), opt(200)), /klip 200\.0 s — 3 dəqiqədən uzundur, yarımçıq kəsilmir/);
  await assert.rejects(V.render({ ...x, tercume: { ...tc, ehate: 0.6, seqmentler: tc.seqmentler.slice(0, 1) } }, path.join(dir, "video.mp4"), opt(15)), /tərcümə danışığın 60%-ni əhatə edir \(ən az 90%\)/);
  // Danışıq faylın sonunda kəsilir (audit-sosial, 2026-12-02, Ms. Rachel, iş 46876561262: danışıq 68,4 s, fayl 68,3 s, pəncərə 68,05 s):
  // fayl bütöv göstərilirsə hədd faylın özüdür — qapı düşmür (bütöv klipdə də, adi klipdə də). Seqment faylın sonundan 0,5 s-dən çox kənara
  // çıxırsa vaxtlar faylla uyğun deyil — video yoxdur. Fayl pəncərədən uzundursa (yuxarıda 80 s / 59 s) qayda eynidir.
  const kenar = s => ({ ...tc, seqmentler: [tc.seqmentler[0], { b: 6, s, az: "Uzun nitq." }] }), qapi = /tərcümə axıradək verilə bilmir|faylla uyğun deyil/;
  const logs = [], optL = d => ({ ...opt(d), log: s => logs.push(s) });
  await assert.rejects(V.render({ ...x, tercume: kenar(68.4), tam: true }, path.join(dir, "video.mp4"), optL(68.3)), e => !qapi.test(String(e?.message)));
  assert.ok(logs.some(s => /danışıq faylın sonunda kəsilir \(68\.4 s, fayl 68\.3 s\) — fayl bütöv göstərilir/.test(s)), logs.join(" | "));
  await assert.rejects(V.render({ ...x, tercume: kenar(30.2) }, path.join(dir, "video.mp4"), opt(30)), e => !qapi.test(String(e?.message)));
  await assert.rejects(V.render({ ...x, tercume: kenar(31) }, path.join(dir, "video.mp4"), opt(30)), /danışıq 31\.0 s-ə qədərdir, fayl 30\.0 s — tərcümənin vaxtları faylla uyğun deyil/);
  // Tərcümə yolu (orijinal səs + tərcümə) diktorladır (koordinator, 2026-12-06): klipin səsi yoxdursa və ya diktor alınmırsa video hazırlanmır.
  // Qlobal qayda (2026-12-08): klipin öz səsi varsa diktor yoxdur — tərcümə altyazıdır, dublyaj yoxdur; diktor yalnız mənbəyin səsi olmayan (ses_qrup.audio=false) xəbərdə.
  const sessiz = { ...x, ses_qrup: { ...qrup2, audio: false } };
  await assert.rejects(V.render({ ...x, tercume: kenar(30.2) }, path.join(dir, "video.mp4"), opt(30)), e => !/diktorlu tərcümə/.test(String(e?.message)));
  await assert.rejects(V.render({ ...sessiz, tercume: kenar(30.2) }, path.join(dir, "video.mp4"), opt(30)), /diktorlu tərcümə: klipin səsi yoxdur — video hazırlanmır/);
  await assert.rejects(V.render({ ...sessiz, tercume: kenar(30.2) }, path.join(dir, "video.mp4"), { ...opt(30), probe: () => ({ acodec: "aac" }), dublajSes: () => null }),
    /diktorlu tərcümə: diktorun səsi alınmadı — tərcüməsiz video hazırlanmır/);
  // Qrup 3 (danışıq yoxdur) qısa klipdə əvvəlki kimi gedə bilər.
  await assert.rejects(V.render({ ...x, ses_qrup: { ...qrup2, grup: 3 } }, path.join(dir, "video.mp4"), opt(9.1)), e => !/tərcüməsiz/.test(String(e?.message)));
  // Kodda: qısa klip yolunda xarici danışıqda yazı silinmir.
  assert.match(read(".github/scripts/video-xeber.cjs"), /if \(!xarici\) \{ p\.chunks = \[\]; p\.say = \[p\.say\.at\(-1\)\]; p\.davam = \[false\]; \}/);
});
