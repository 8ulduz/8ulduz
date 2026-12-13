// 3 dəqiqə qaydası (sahib, 2026-12-06: «Heç bir video yarımçıq kəsilməsin. qayda budur. 3 dəq razıyam-istənilən video.»). Bir hədd —
// 180 s — bütün növlər üçün (X, kanal, mənbə klipi, dünya, hesab, sahib/tam, futbol): video sonluqla ≤ 180 s, real klip bütöv (başı da,
// sonu da kəsilmir); sığmayan klipdən video hazırlanmır (qapiXeta — növbəti namizəd). Kadr, örtük, yazı, tərcümə pəncərəsi eyni 180 s.
// Əvvəl (#684, 2026-12-06): adi hədd 90 s idi, X klipləri 55 s-ə, sonra 90 s-ə kəsilirdi (97,7 s-lik pişik klipinin başından 4,1 s, sonundan
// 7,7 s düşdü — iş 47626204032). Bu fayl həmin qaydanı bağlayır; testlər yumşaldılmır.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs"), os = require("os"), path = require("path");
const V = require("../.github/scripts/video-xeber.cjs");
const M = require("../.github/scripts/video-menbe.cjs");
const VY = require("../.github/scripts/video-yazi.cjs");
const VD = require("../.github/scripts/video-dunya.cjs");
const F = require("../.github/scripts/video-futbol.cjs");
const SV = require("../.github/scripts/sosial-video.cjs");
const read = f => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
const fixture = JSON.parse(read("tests/fixtures/video-xeber.json"));

test("one limit for every kind: 180 s; frame check, overlay, speech and translation windows are the same 180 s (they must never drift apart)", () => {
  assert.equal(V.MAX_S, 180);
  assert.equal(V.TAM_MAX_S, V.MAX_S, "sahibin/tam klipi də eyni hədd");
  assert.equal(V.SAHIB_MAX_S, 176, "sonluqla (2,8 + 0,5 + 0,3 s) 180 s-ə bütöv sığan ən uzun klip");
  assert.equal(M.KADR_PENCERE_S, V.MAX_S, "kadr yoxlaması göstərilən hissənin hamısına baxır");
  assert.equal(M.TAM_PENCERE_S, V.MAX_S);
  assert.equal(M.KADR_SAY, 18, "~10 s-dən bir kadr, bir sorğuda");
  assert.equal(M.TAM_KADR_SAY, 18);
  assert.equal(VY.TERCUME.pencere_s, V.MAX_S, "tərcümə olunan hissələr göstərilən pəncərədədir");
  assert.equal(F.MAX_S, V.MAX_S, "futbol qollarının toplusu");
  assert.match(read(".github/scripts/video-yazi.cjs"), /YAZI_SANIYE: String\(env\.YAZI_SANIYE \|\| 180\)/, "danışığın yazısı 180 s");
  assert.match(read(".github/scripts/video-xeber.cjs"), /KLIP_PENCERE_S = MAX_S;/, "montajın klip pəncərəsi (əvvəl 59 — X kliplərini 55 s-ə kəsən əsas yer)");
  assert.match(read(".github/scripts/video-kanal.cjs"), /MIN_S = 4, MAX_S = 176,/, "kanal: 3 dəqiqəyə sığmayan namizəd seçimdə ötürülür");
  assert.match(read(".github/workflows/sosial-video.yml"), /maxS = VXM\.MAX_S;/, "«Videonu yoxla»: hər video ≤ 180 s");
  const vo = read(".github/scripts/video-ortuk.cjs");
  assert.ok(!/: 59\);|: 60\);|tam \? M\.TAM_PENCERE_S : 59/.test(vo) && /M\.KADR_PENCERE_S/.test(vo), "yad örtük yoxlaması da eyni pəncərə");
  assert.equal(V.tercumeKes, undefined, "tərcüməli klip cümlə sonunda kəsilmir — bütöv gedir");
});

test("frame check: 18 frames ~10 s apart in one request — first to last frame of a 180 s clip, no extra Gemini request", () => {
  const k = M.kadrVaxtlari(180);
  assert.equal(k.length, 18);
  assert.equal(k[0], 0.3);
  assert.equal(k.at(-1), 179.7);
  assert.ok(k.every((t, i) => !i || t - k[i - 1] <= 10.6), JSON.stringify(k));
  assert.equal(M.kadrVaxtlari(97.7).at(-1), 97.4, "qısa klip — öz sonuna qədər");
});

// Reqressiya (sahibin şikayəti kimi, yumşaldılmır): 97,7, 128 və 175 s-lik X və kanal klipləri bütöv göstərilir; 190 s-lik klipdən video yoxdur.
const klipX = { ...fixture, id: "ucdq".padEnd(16, "0"), kind: "x", tur: "x", menbeVideo: { file: "klip.mp4", kredit: "@Mənbə (X)" }, ses_qrup: { grup: 3 }, ses: false, orijinal_ses: true };
const klipKanal = { ...klipX, id: "ucdk".padEnd(16, "0"), kind: "kanal", tur: "kanal", menbeVideo: { file: "klip.mp4", kredit: "Kanal (YouTube)" } };
test("regression: 97.7, 128 and 175 s X and kanal clips are shown whole (montage plan from the first frame to the last); a 190 s clip gives no video (qapiXeta)", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "uc-deqiqe-"));
  fs.writeFileSync(path.join(dir, "klip.mp4"), "x");
  for (const a of [klipX, klipKanal]) {
    for (const dur of [97.7, 128, 175]) {
      const logs = [];
      const opt = { policy: () => "", cats: [], log: s => logs.push(s), base: dir, voice: false, menbeKlip: f => ({ file: f, w: 480, h: 852, dur }) };
      // Saxta fayl: montaj ffmpeg-də düşür — vacib olan, qapının (qapiXeta) saxlamamasıdır və planın bütöv olması.
      await assert.rejects(V.render(a, path.join(dir, "video.mp4"), opt), e => e?.qapi !== true, `${a.kind} ${dur}: qapı saxlamamalıdır`);
      assert.ok(logs.some(s => s.includes(`bütöv klip (3 dəqiqə qaydası) — ${dur.toFixed(1)} s, başdan sona`)), `${a.kind} ${dur}: ${logs.join(" | ")}`);
    }
    const logs = [];
    await assert.rejects(V.render(a, path.join(dir, "video.mp4"), { policy: () => "", cats: [], log: s => logs.push(s), base: dir, voice: false, menbeKlip: f => ({ file: f, w: 480, h: 852, dur: 190 }) }),
      e => e?.qapi === true && /klip 190\.0 s — 3 dəqiqədən uzundur, yarımçıq kəsilmir/.test(e.message));
  }
  // Plan: klipBas 0, göstərilən = dur − 0,25, video ≤ 180 s (oxunuşsuz və oxunuşlu).
  const p = V.prepare(fixture, { cats: [], footage: true });
  for (const dur of [97.7, 128, 175]) {
    const k = Math.round((dur - 0.25) * 100) / 100, t = V.timeline({ ...p, klip_s: k, min_s: k, tam: true, tamMax: V.TAM_MAX_S }, null);
    assert.deepEqual([t.klipBas, t.klipSon], [0, k], String(dur));
    assert.ok(t.duration <= 180 && t.duration - t.klipSon >= 2.8, JSON.stringify({ d: t.duration, son: t.klipSon }));
  }
});

test("on no path is a real clip cut: render rejects a plan with klipBas > 0 or klipSon < dur − 0.5 (the only exception — an ad card inside the clip — is covered, not cut)", () => {
  const vx = read(".github/scripts/video-xeber.cjs");
  assert.match(vx, /const tamK = Boolean\(mv && mv\.dur > 0 && !a\.xidmet && a\.tur !== "hava"\);/, "hər real klip bütövdür (yalnız sahib/tam yox)");
  assert.match(vx, /if \(tamK && mv\.dur - 0\.25 > SAHIB_MAX_S \+ 0\.01\) throw qapiXeta\(`klip \$\{mv\.dur\.toFixed\(1\)\} s — 3 dəqiqədən uzundur, yarımçıq kəsilmir/);
  assert.match(vx, /if \(tamK && tl\.klipSon > 0 && \(tl\.klipBas > 0\.05 \|\| tl\.klipBas \+ tl\.klipSon < mv\.dur - 0\.5\)\)\n\s+throw qapiXeta\(`klip .* bütöv sığmır/);
  // Sərhəd və səhnə kəsimi bütöv klipə toxunmur (butov — klipBas 0).
  assert.match(vx, /const butov = p\.tam && tl\.klipBas < 0\.05;/);
  assert.match(vx, /&& !butov && \(opt\.env \|\| process\.env\)\.VIDEO_SERHED !== "0"/);
  assert.match(vx, /if \(mv\?\.file && !butov && tl\.klipSon > 0 && tl\.klipBas > 0\.05/);
  // Tərcüməli klip: danışıq kəsilmir, altyazılar klipin sonuna qədər.
  const p = V.prepare(fixture, { cats: [], footage: true });
  const seq = [[0.5, 30], [30, 90], [90, 150], [150, 170.5]];
  const t = V.timeline({ ...p, chunks: seq.map((_, i) => `Cümlə ${i + 1}.`), say: [...seq.map((_, i) => `Cümlə ${i + 1}.`), p.say.at(-1)], davam: seq.map(() => false), tercumeVaxt: seq, klip_bas: 0, klip_s: 172.75, min_s: 172.75, tam: true, tamMax: V.TAM_MAX_S }, null);
  assert.deepEqual([t.klipBas, t.klipSon, t.chunks.length], [0, 172.75, 4]);
  assert.equal(t.chunks.at(-1).at[1], 170.5, "son altyazı öz vaxtında");
});

test("narrated video: after the narration the clip runs on to its end with its own sound (fade in 0.6 s), subtitles never past the clip", () => {
  const p = V.prepare(fixture, { cats: [], footage: true });
  const n = p.say.length, parts = p.say.map((_, i) => (i < n - 1 ? [i * 4, i * 4 + 3.5] : [i * 4, i * 4 + 2.4]));
  const tl = V.timeline({ ...p, klip_s: 127.75, min_s: 127.75, tam: true, tamMax: V.TAM_MAX_S }, { parts });
  assert.equal(tl.klipBas, 0);
  assert.equal(tl.klipSon, 127.75, "klip oxunuşdan sonra da axıradək");
  assert.ok(tl.voiceCut && tl.voiceCut.keepUntil < 40, JSON.stringify(tl.voiceCut));
  const ka = V.klipSesAraligi(tl);
  assert.deepEqual(ka, [Math.round(tl.voiceCut.keepUntil * 100) / 100, 127.75]);
  assert.equal(V.KLIP_SES_GIRIS_S, 0.6);
  const args = V.ffmpegArgs({ tl, assFile: "v.ass", logo: "L.png", voiceFile: "ses.wav", out: "o.mp4", klipSes: "klip.mp4" });
  const fc = args[args.indexOf("-filter_complex") + 1];
  assert.ok(args.join(" ").includes("-i klip.mp4"), "klipin səsi ayrıca giriş");
  assert.match(fc, new RegExp(`afade=t=in:st=${ka[0].toFixed(2)}:d=0\\.6`));
  assert.match(fc, /\[vo\]\[ko\]amix=inputs=2:duration=first:normalize=0,alimiter=limit=0\.95,aresample=48000\[a\]/);
  // Klipin səsi yoxdursa (və ya ara 1,5 s-dən qısadırsa) əvvəlki kimi — yalnız oxunuş.
  assert.ok(!/amix/.test(V.ffmpegArgs({ tl, assFile: "v.ass", logo: "L.png", voiceFile: "ses.wav", out: "o.mp4" }).join(" ")));
  assert.equal(V.klipSesAraligi({ voiceCut: { keepUntil: 120 }, klipSon: 121 }), null);
  assert.match(read(".github/scripts/video-xeber.cjs"), /if \(v && mv\?\.file && klipSesAraligi\(tl\)\) \{ try \{ if \(probe\(mv\.file\)\.acodec\) klipSes = mv\.file; \} catch \{\} \}/);
});

test("file size: the video bitrate cap follows the length — a 180 s video stays ≈ 68 MB (< 100 MB check), short videos keep 8 Mbit/s", () => {
  assert.equal(V.FAYL_HEDEF_B, 68e6);
  assert.equal(V.maxrateOf(180), "2894k");
  assert.equal(V.maxrateOf(180, 2), "5788k");
  assert.equal(V.maxrateOf(30), "8000k");
  assert.equal(V.maxrateOf(600), "2500k", "aşağı hədd — keyfiyyət görünən dərəcədə düşməsin");
  assert.ok((2894e3 + 128e3) * 180 / 8 < 70e6);
  assert.match(read(".github/scripts/video-xeber.cjs"), /"-crf", "21", "-maxrate", maxrateOf\(D\), "-bufsize", maxrateOf\(D, 2\),/);
  assert.match(read(".github/workflows/sosial-video.yml"), /m\.bytes < 100e6/);
});

test("owner's queue: a clip that does not fit 3 minutes whole is rejected (not waiting) and the reason is logged once", () => {
  assert.equal(SV.sahibMaxS(), 176);
  const items = [{ id: "uzun", dur: 190 }, { id: "qisa", dur: 100 }];
  assert.deepEqual(VD.sahibUzunlar({}, { items, maxS: 176 }), ["uzun: klip 190 s — 3 dəqiqədən uzundur, yarımçıq kəsilmir (rədd)"]);
  const vd = read(".github/scripts/video-dunya.cjs");
  // 2026-12-07: bizim xəta ilə SAHIB_CEHD-ə çatan element bağlanmır (video-dunya.cjs SAHIB_BIZIM); 3 dəqiqə qaydası eynidir.
  assert.equal(VD.sahibNovbe({}, Date.now(), {items}).item.id, "qisa");
  const it = {id:"1111111111",dur:176};
  for (const bizim of [false,true]) {
    const state = {sq:{[it.id]:{n:VD.SAHIB_CEHD,bizim,t:1}}};
    assert.equal(VD.sahibNovbe(state,Date.now(),{items:[it]}).item?.id,bizim ? it.id : undefined);
    assert.equal(VD.sahibNovbe(state,Date.now(),{items:[{...it,dur:177}]}).item,null);
  }
  assert.ok(!/montaj bütöv \$\{maxS\} s göstərir/.test(vd), "uzun element artıq gözləmir");
  assert.match(read(".github/scripts/sosial-video.cjs"), /for \(const s of VD\.sahibUzunlar\(state, \{ maxS: sahibMaxS\(\) \}\)\) if \(!sahibUzunYazildi\.has\(s\)\)/);
});

test("platforms: Facebook Reels 3–90 s, longer as a page video; YouTube non-owner ≤ 60 s, owner ≤ 180 s", () => {
  const sv = read(".github/scripts/sosial-video.cjs");
  assert.match(sv, /const FB_REELS_MAX_S = 90;/);
  assert.match(sv, /if \(Number\(x\.duration\) > FB_REELS_MAX_S\) return this\.sehifeVideo\(x, video, f, log\);/);
  const yt = read(".github/scripts/youtube.cjs");
  assert.match(yt, /maxS: Math\.max\(1, Math\.min\(num\(env\.YOUTUBE_MAX_S, 60\), 60\)\)/, "Content ID qaydası — dəyişmir");
  assert.match(yt, /sahibMaxS: Math\.max\(1, Math\.min\(num\(env\.YOUTUBE_SAHIB_MAX_S, 180\), 180\)\)/);
});

// Sahibin qaydası (koordinator, 2026-12-06): sahibdən olmayan, 60 s-dən uzun klip YouTube-a getmir (Content ID). Bütöv klip (tam) sahib
// deyil — ölçü işlərində (47643280714 ABC 129,9 s, 47642680932 XB-70 175,8 s) video.json sahib: 1 daşıyırdı və YouTube 180 s buraxırdı.
test("YouTube: a 61–120 s X «tam» clip does not go, the owner's 170 s video goes, a 175 s channel clip does not go", () => {
  const V = require("../.github/scripts/video-xeber.cjs"), YT = require("../.github/scripts/youtube.cjs"), opt = YT.options({});
  const qerar = (a, duration) => YT.shortsReason({ duration, width: 1080, height: 1920 }, YT.shortsOpt(V.storyFields(a), opt));
  const xTam = { title: "ABC", kind: "x", tam: true, qol: "orijinal" };
  assert.equal(V.storyFields(xTam).sahib, undefined, "bütöv klip sahib deyil");
  for (const d of [61, 90, 120, 129.9]) assert.match(qerar(xTam, d), /60 saniyədən uzundur/, `X tam ${d} s`);
  assert.equal(qerar(xTam, 59), "");
  for (const sahib of ["2127", true]) assert.equal(qerar({ title: "Sahib", kind: "x", tam: true, sahib }, 170), "", `sahib ${sahib}`);
  assert.match(qerar({ title: "Sahib", sahib: "2127" }, 181), /180 saniyədən uzundur/);
  assert.match(qerar({ title: "Kanal", kind: "kanal", tam: true }, 175), /60 saniyədən uzundur/);
  for (const sahib of ["", false, 1, undefined]) assert.equal(V.storyFields({ title: "x", sahib }).sahib, undefined, String(sahib));
  assert.equal(YT.shortsOpt({}, { ...opt, el: true }).maxS, 180, "əl ilə göndərmə — sahibin özü");
  assert.match(read(".github/scripts/youtube.cjs"), /shortsReason\(mp4Info\(buf\), shortsOpt\(m, opt\)\)/);
});

// Sahibin siyahısındakı hesab (video-hesab: sahib: true) sahibin öz videosu deyil — YouTube-da 60 s (koordinator, 2026-12-06). Sıra dəyişmir.
test("YouTube: a 75 s video from an owner-listed account does not go, a 55 s one goes; the owner's accounts keep their place in the order", () => {
  const V = require("../.github/scripts/video-xeber.cjs"), YT = require("../.github/scripts/youtube.cjs"), opt = YT.options({});
  const hesab = { title: "Hesab", kind: "hesab", sahib: true, tam: true }, m = V.storyFields(hesab);
  assert.equal(m.sahib, 1, "sahib işarəsi qalır — sıra üçün");
  assert.equal(m.kind, "hesab");
  const qerar = d => YT.shortsReason({ duration: d, width: 1080, height: 1920 }, YT.shortsOpt(m, opt));
  assert.match(qerar(75), /75\.0 s — 60 saniyədən uzundur/);
  assert.equal(qerar(55), "");
  assert.equal(YT.pilleOf(m), 1, "YouTube sırasında sahibin hesabı əvvəlki pillədə");
  assert.equal(YT.pilleOf({ kind: "hesab" }), 2);
  assert.equal(YT.shortsReason({ duration: 170, width: 1080, height: 1920 }, YT.shortsOpt(V.storyFields({ title: "Sahib", kind: "x", sahib: "2127" }), opt)), "", "sahibin növbəsi 180 s-dək");
});

test("transcription cache: the same file (sha1 + model + seconds) is not transcribed twice; only with YAZI_KES_FAYL (live run)", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "yazi-kes-")), f = path.join(dir, "k.mp4"), kes = path.join(dir, "kes.json");
  fs.writeFileSync(f, "eyni bayt");
  let say = 0;
  const run = () => { say++; return { status: 0, stdout: JSON.stringify({ audio: true, dil: "en", dil_p: 0.9, soz: 20, nitq_s: 8, metn: "hello" }) + "\n" }; };
  VY._sifirla();
  const qur = VY.qur(() => {}, () => ({ status: 0 }));   // python var
  assert.equal(qur, true);
  const env = { YAZI_KES_FAYL: kes };
  const a = VY.yaz(f, { env, run }), logs = [];
  VY._sifirla(); VY.qur(() => {}, () => ({ status: 0 }));   // yeni proses: yaddaş boş, fayl qalır
  const b = VY.yaz(f, { env, log: s => logs.push(s), run });
  assert.equal(say, 1, "ikinci dəfə python çağırılmır");
  assert.deepEqual(a, b);
  assert.ok(logs.some(s => /danışığın yazısı — keşdən \(eyni fayl, dil en, 20 söz/.test(s)), logs.join(" | "));
  // Keşsiz (PR nümunəsi) — hər dəfə yazılır; başqa model — başqa açar.
  VY.yaz(f, { env: {}, run }); VY.yaz(f, { env: { ...env, YAZI_MODEL: "large-v3-turbo" }, run });
  assert.equal(say, 3);
  assert.notEqual(VY.yaziAcar(f, {}), VY.yaziAcar(f, { YAZI_MODEL: "large-v3-turbo" }));
  // Köhnə (48 saatdan) element atılır, say həddi 400.
  VY.kesYaz(kes, "kohne", { audio: false }, Date.now() - 49 * 3600e3);
  assert.ok(!("kohne" in JSON.parse(fs.readFileSync(kes, "utf8"))));
  assert.deepEqual(VY.YAZI_KES, { say: 400, saat: 48 });
  VY._sifirla();
  assert.match(read(".github/workflows/sosial-video.yml"), /YAZI_KES_FAYL: \$\{\{ github\.event_name != 'pull_request' && '\.sosial-video\/yazi-kes\.json' \|\| '' \}\}/);
});
