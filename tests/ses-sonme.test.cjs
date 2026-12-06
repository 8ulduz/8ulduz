// Orijinal səsli klipin sonu (sahib, 2026-12-06: «səs qəfil kəsilir, elə bildim yarımçıqdır»). Marksofon (iş 47668535145, IG
// DgnTJOwOwkq): mənbə 11,9 s, görüntü 0–11,64 s (klip_s = dur − 0,25 — son kadr təkrarlanmasın), səs isə kəsilmədən mənbənin sonunadək
// gedirdi və sönmə yox idi: fasileler.txt «silence_start: 11.740458 … silence_duration: 3.502917» — səs 11,74 s-də birdən susur, ardınca
// 3,5 s sükut. İndi səs klipin sonunda SES_SONME_S (0,8 s) ərzində sönür; bütöv klipdə mənbənin sonunadək (11,65 + 0,25 = 11,9 s) gedir.
// Saat dondurulub: ffmpegArgs saf funksiyadır, vaxt oxumur.
const test = require("node:test");
const assert = require("node:assert");
const V = require("../.github/scripts/video-xeber.cjs");

// Marksofon: video.json — duration 15.266667, klipSon 11.64, klipBas 0, tam: true, klipDur 11.9; sonluq 3,6 s.
const MARKS = { duration: 15.27, klipSon: 11.65, klipBas: 0, outro: [11.65, 14.97], chunks: [], parts: [] };
const sesOf = (tl, extra = {}) => {
  const a = V.ffmpegArgs({ tl, assFile: "video.ass", logo: "L.png", out: "o.mp4", origAudio: "src.mp4", ...extra });
  return a[a.indexOf("-filter_complex") + 1].split(";").find(s => s.endsWith("[a]") && /^\[\d+:a\]/.test(s));
};

test("bütöv klip (Marksofon): səs mənbənin sonunadək gedir və son 0,8 s-də sönür — qəfil kəsilmir", () => {
  const s = sesOf(MARKS, { p: { tam: true } });
  assert.equal(V.SES_SONME_S, 0.8);
  assert.equal(V.KLIP_SON_PAY_S, 0.25);
  assert.match(s, /loudnorm=I=-16:TP=-1\.5:LRA=11,aresample=48000,atrim=0:11\.90,areverse,afade=t=in:st=0:d=0\.8,areverse,apad,atrim=0:15\.27,/,
    "səs 11,90 s-dək (mənbənin sonu = klipSon 11,65 + 0,25), sönmə izin öz sonunda (iz qısa olsa da)");
  // Sönmədən sonra sonluq sükutdur (apad) — sıçrayış yox, sönmüş səsdən sonra.
  assert.ok(s.indexOf("areverse,apad") > 0);
});

test("bütöv klip deyil (başı düşüb): səs görüntünün kəsildiyi yerdə sönür, sonluğa keçmir", () => {
  const s = sesOf({ ...MARKS, klipBas: 3 }, { p: { tam: true } });
  assert.match(s, /,atrim=0:11\.65,areverse,afade=t=in:st=0:d=0\.8,areverse,/);
  const s2 = sesOf(MARKS, { p: {} });
  assert.match(s2, /,atrim=0:11\.65,areverse,afade=t=in:st=0:d=0\.8,areverse,/, "p.tam yoxdur — mənbənin sonu deyil");
});

test("səs sərhədi (video-serhed.cjs) öz sönməsini saxlayır", () => {
  const s = sesOf({ ...MARKS, sonme: 0.4, giris: 0.2 }, { p: {} });
  assert.match(s, /afade=t=in:st=0:d=0\.20,afade=t=out:st=11\.25:d=0\.40,apad/);
  assert.ok(!/areverse/.test(s));
  // «Son təbii» (sərhəddə səs sakitdir, sonmeS 0): səs sərhədinin qərarı qalır — səs dəyişmir (video-serhed.test.cjs montaj sınağı).
  const t = sesOf({ ...MARKS, klipBas: 0.8, sonme: 0, giris: 0 }, { p: {} });
  assert.ok(!/afade|areverse|atrim=0:11/.test(t), t);
});

test("diktorlu yol: klipin öz səsi də yumşaq girir və sonluqdan əvvəl sönür (0,6 s)", () => {
  const tl = { ...MARKS, voiceCut: { keepUntil: 6, outroFrom: 6, outroAt: 11.65 }, lead: 0.35 };
  const a = V.ffmpegArgs({ tl, assFile: "video.ass", logo: "L.png", out: "o.mp4", voiceFile: "ses.wav", klipSes: "src.mp4" });
  const fc = a[a.indexOf("-filter_complex") + 1];
  assert.deepEqual(V.klipSesAraligi(tl), [6, 11.65]);
  assert.match(fc, /afade=t=in:st=6\.00:d=0\.6,afade=t=out:st=11\.05:d=0\.6,apad,atrim=0:15\.27\[ko\]/, "klip səsi 11,05–11,65 s-də sönür");
  assert.match(fc, /\[vo\]\[ko\]amix=inputs=2:duration=first:normalize=0,alimiter=limit=0\.95/);
});
