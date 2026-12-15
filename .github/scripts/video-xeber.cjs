// Video xəbər (sahib, 2026-11-22: «Facebook-da video xəbərlər verilsin… İnstagramda videolar verilsin. Videolarda başda 8ulduz.az
// yazılsın»). Bir xəbərdən şaquli qısa video (Reels): saytın rəngləri, yuxarıda başdan sona loqo + «8ulduz.az», böyük başlıq,
// izah cümlə-cümlə altyazı kimi, istəyə görə Azərbaycan səsi (SARA, «Dinlə» serverinin modeli), sonda «Ətraflı: 8ulduz.az».
// Videoda: xəbərin başlığı və izahı (mətn), brend dizaynı, səs və görüntü. Görüntü (sahib, 2026-11-22: «videogörüntü olsun o xəbərə
// uyğun»; 2026-11-26: «bir çox xəbər saytı hesabı eyni görüntünü verir… biz də verək»): xəbərin mənbə saytındakı öz videosu
// (video-menbe.cjs; mənbə videoda yazılır), yoxdursa saytın öz görüntüsü (arxivdə «Sahib»), yoxdursa xəbərin real şəkilləri yavaş
// yaxınlaşma/sürüşmə ilə (video-sekil.cjs, sekilKlipleri; sahibin tövsiyəsi 2026-11-29), onlar da yoxdursa xəbər kartı (tünd fonda böyük,
// vurğulu başlıq). Pixabay/Pexels bank klipləri standartda söndürülüb (VIDEO_BANK=1 açır). Musiqi yoxdur (docs/sosial-video.md
// «Görüntünün mənbəyi»).
//
// İşlədilmə:  node .github/scripts/video-xeber.cjs <giriş.json> <çıxış.mp4>
//   giriş  — data/news.json sətri (id, title, summary, category, source, alts, publishedAt) + istəyə bağlı:
//            text  ekranda və səsdə gedən izah (social.cjs describe(): yalnız tam cümlələr); yoxdursa summary-nin tam cümlələri
//            bolme bölmənin adı (yoxdursa saytın CATS siyahısından)
//            klipler  fon klipləri (çıxış qovluğuna görə yol; video-ssenari.cjs goruntu()). Varsa fon görüntüdür, yoxdursa tünd göy
//                     fon; şaquli klip ekranı doldurur, üfüqi tam enində ortada (arxada bulanıq nüsxəsi)
//            goruntuMenbe  videoda «Görüntü: …» (Pixabay və ya Pexels)
//            menbeVideo  { file, kredit } — mənbə saytının öz videosu (video-menbe.cjs): oxunursa fon odur, «Görüntü: <kredit>»
//            sekiller  [{ file, w, h }] — xəbərin şəkilləri (video-sekil.cjs): video və klip yoxdursa fon onlardır, «Görüntü: <goruntuMenbe>»
//            ses   false → səssiz (boş səs izi)
//   çıxış  — <çıxış>.mp4: MP4 (moov əvvəldə, edit list yoxdur), H.264 High 4.1, yuv420p, 1080×1920 (9:16), 30 kadr/s, GOP 2 s, CRF 21 (≤8 Mbit/s),
//            AAC-LC 48 kHz stereo 128 kbit/s; MIN_S…MAX_S saniyə. Facebook Reels (3–90 s), Instagram Reels və TikTok qəbul edir.
//            <çıxış>.json: xəbərin sahələri (id, own: true, title, summary, text, source, sourceUrl, category, lang, publishedAt) +
//            { duration, width, height, bytes, …, cover_s, kadrlar, voice, parts }; mp4-də nişan comment=8ulduz.az (TikTok yükləyicisi)
//            <çıxış>.jpg: örtük kadrı (başlıq tam görünən an, cover_s)
//   require: const { render } = require("./video-xeber.cjs"); await render(sətir, "video.mp4")
// Lazımdır: ffmpeg (libass ilə; Ubuntu paketi belədir), Roboto şrifti (fonts-roboto-unhinted; yoxdursa sistem şrifti).
// Səs üçün: python3 + torch + transformers (.github/scripts/video_ses.py). Səs alınmasa video səssiz hazırlanır, iş dayanmır.
//
// Qırmızı xətt 2: giriş saytın öz qaydasından (app.js policyViolation) keçir — başlıq da, izah da; pozan xəbər üçün video olmur.
// Qırmızı xətt 1 və 3-ə toxunmur: GitHub Actions-da ayrıca iş axınıdır (sosial-video.yml), sayta və xəbər axınına heç nə yazmır.
// Dil profili (sahib, 2026-11-26, yol xəritəsinin 2-ci addımı): ekrandakı və səsdəki bütün yazılar (abunə çağırışı, nişanlar, mənbə,
// aylar, bağlayıcılar) .github/video-dil/<VIDEO_DIL>.json-dandır (video-dil.cjs); boş — az. Burada dilə bağlı mətn yoxdur.
"use strict";
const fs = require("fs"), path = require("path"), os = require("os"), { spawn, spawnSync } = require("child_process");
const Tel = require("./video-telefon.cjs");
// Qəsdən rədd (montaj qapısı; koordinator, 2026-12-06): sərt qapı, saytın qaydası, real video işlənmir, tərcümə, səs sərhədi — skript 3
// kodu ilə çıxır, səbəb çıxış qovluğundakı redd.txt-ə yazılır; «Video hazırla» uğurla bitir və «Montaj qapısı (bağlı qapı)» düşür. Qalan hər
// xəta (ffmpeg, çöküş, məlumat) — kod 1: «Video hazırla»nın düşməsi həmişə həqiqi xətadır. Ölçü (29.11–06.12): 15 düşmənin 15-i qəsdən rədd idi.
const qapiXeta = m => Object.assign(new Error(m), { qapi: true });
// Faylın ölçüsü (3 dəqiqə qaydası, 2026-12-06): «Videonu yoxla» 100 MB-dan böyük faylı saxlayır; 180 s-lik video ~68 MB-ı keçməsin deyə
// video bitreytinin tavanı uzunluğa görədir — qısa videoda əvvəlki 8 Mbit/s (CRF 21 adətən ondan azdır), 180 s-də ~2,9 Mbit/s, ən az 2,5.
const FAYL_HEDEF_B = 68e6, AUDIO_BPS = 128e3;
const maxrateOf = (D, k = 1) => { const bps = Math.min(8e6, Math.max(2.5e6, Math.floor(FAYL_HEDEF_B * 8 / Math.max(1, Number(D) || 1) - AUDIO_BPS))); return `${Math.round(bps * k / 1000)}k`; };
const { dil, fmt } = require("./video-dil.cjs");
const { tercumesiz } = require("./video-yazi.cjs");
const SR = require("./video-serhed.cjs");

const ROOT = path.resolve(__dirname, "../..");
const W = 1080, H = 1920, FPS = 30;
const X0 = 72, TEXT_W = W - 2 * X0;            // sağda Reels düymələri, aşağıda Reels izahı: mətn bu sahədə qalır
const ALTYAZI_MAX_S = 8, ALTYAZI_QAL_S = 1;   // altyazı ekranda ən çox 8 s; oxunuşlu videoda sözlər bitəndən 1 s sonra çəkilir (altyaziSonu)
// Ümumi hədd 90 s, bütün növlər (sahib, 2026-12-06: «Videolar biraz uzun olsa da tam verilsin ki, anlaşılsın»; Facebook Reels API-nin həddi 90 s; IG, YouTube sahib, TikTok qəbul edir). Klip sonluqla 90-a sığırsa bütöv göstərilir; uzun klipdə
// sonu saxlanır, başı danışığın fasiləsinə (video-serhed.cjs klip_bas) çəkilir. Kadr yoxlamasının, yazının və tərcümənin pəncərəsi də
// 90 s-dir (video-menbe.cjs KADR_PENCERE_S, video-yazi.cjs TERCUME.pencere_s) — tests/tam-90.test.cjs bunları bağlayır.
// Hədd 3 dəqiqə, bütün növlər üçün (sahib, 2026-12-06: «Heç bir video yarımçıq kəsilməsin. qayda budur. 3 dəq razıyam-istənilən video.»): video sonluqla ≤ 180 s, real klip bütöv göstərilir — başı da, sonu da kəsilmir;
// sonluqla 180 s-ə sığmayan klipdən video hazırlanmır (qapiXeta — növbəti namizəd). Kadr, örtük, yazı və tərcümə pəncərəsi də 180 s-dir
// (tests/tam-90.test.cjs bunları bağlayır). İstisna: klipin içinə sonradan qoyulmuş reklam kartı örtülür (keçici örtük), vaxt kəsilmir.
const MIN_S = 8;
const {MAX_S, OUTRO_S, SAHIB_MAX_S} = require("./video-axin.cjs");
const BODY_MAX = 750;                          // izahın ekranda/səsdə ən çox simvolu (≈ 5–7 cümlə, 35–45 s; sahib 2026-11-22: «4-7 cümlədə olsun. uzun da olsun»)
const LEAD_S = 0.35, GAP_S = 0.25;
// Bütöv klip (video-material, 2026-12-01; sahib: «epizod sonadək göstərilir», «Toplunun bütün qolları axıradək olsun»): xeber.json-da
// sahib: true və ya tam: true (video-menbe.cjs tamKlip) — video TAM_MAX_S-dək, klip başdan sona göstərilir, sonluq ondan sonra
// (koordinator, 2026-12-01: kəsmə yoxdur; 90 s-dən uzun video Facebook-a Reels yox, səhifə videosu kimi gedir — paylaşım, video-material).
// SAHIB_MAX_S — bütöv sığan ən uzun klip (sonluq 3,3 s + 0,3 s; klip_s = dur − 0,25): seçim növbəsi bunu oxuyur (dur ≤ SAHIB_MAX_S).
// Daha uzun tam klipdə də sonu saxlanır, başı düşür. YouTube Shorts 60 s-də qalır.
// Sahibin və tam klipi (xeber.json sahib/tam) ümumi 90 s həddindən kənardır: 120 s-dək (SAHIB_MAX_S 116 s bütöv; koordinator, 2026-12-06 —
// «epizod sonadək» geriləməsin). 90 s-dən uzun video Facebook-a Reels yox, səhifə videosu kimi gedir (sosial-video.cjs sehifeVideo).
const TAM_MAX_S = MAX_S;
// Başlıq oxunmur (sahib, 2026-11-24: «Başlıqları oxumasın»; 2026-11-25: «8ulduz videolarında başlıq oxunmamalı idi»): başlıq ekranda
// başdan sonluğa qədər yazılıb qalır, səs birinci cümlə ilə başlayır. Başlıq üçün ayrıca səssiz an yoxdur: səs LEAD_S-də başlayır
// (2026-11-25, YouTube Studio: baxanların 60,6%-i videonu ilk saniyələrdə ötürür, orta baxış ~7 s — ilk saniyə sükutla getməsin).
// Abunə çağırışı (sahib, 2026-11-25: «baxış var, lakin baxanlar hesaba abunə olmurlar»): sonluqda vəd, şəbəkənin öz abunə düyməsini
// göstərən ipucu və səs (subOutro; 2026-11-26-dan videoda basılmayan düymə şəkli yoxdur). Hər video növünün öz vədi var: abunə olan nə alacağını bilsin.
// Səs iki cümlədir (sahib, 2026-11-25: «Abunə ol deyib pauza vermir. belə oxuyanda nə dediyini tam başa düşmək olmur»): «Abunə olun.»
// ayrıca cümlə kimi bitir, sonra cümlə fasiləsi, sonra vəd. Vergüllə yazılanda səs fasiləsiz oxuyurdu.
// Vədlər profildədir (abune: { xeber, maraqli, hava } → { ved, say }); ABUNE — az profilininki (testlər və yükləyicilər müqayisə edir).
const ABUNE = dil("az").abune;
const abune = tur => { const a = dil().abune; return a[tur] || a.xeber; };
// Rənglər saytdandır: tünd göy fon (og-default.png, app.css --bg), loqonun narıncısı.
const COLOR = { bg: "0B1426", bar: "060D1A", orange: "F5A30A", white: "FFFFFF", gray: "AFC0D8", box: "1A3563", blue: "1E4D8C", blue2: "2563EB" };
// Yerləşmə (piksel, 1080×1920). Lentdə Reels ortadan 4:5-ə kəsilir (y 285…1635), tam ekranda yuxarıda ~170 px, aşağıda ~420 px,
// sağda ~130 px şəbəkənin öz düymələridir: brend və bütün yazılar y 300…1480 arasındadır — loqo lentdə də, tam ekranda da görünür.
const L = { barY: 300, barH: 120, logoH: 80, chipY: 466, headY: 556, headMaxH: 470, capMinY: 860, capMaxY: 1110, srcY: 1404, outroY: 900 };
const FONT = "Roboto";

const clean = s => String(s ?? "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").replace(/ ([.,!?;:…])/g, "$1").trim();

// Mətnin təxmini eni (piksel). ASS-də şrift ölçüsü sətir hündürlüyüdür: Roboto Black və Medium-da ölçülmüş en ≈ 0,71 × ölçü ×
// cədvəl (2026-11-22, CI kadrı: «nəticəsində 5 kəndin» 96-lıq başlıqda 676 px). En ~4% artıq sayılır: sətri özümüz bölürük (\N),
// libass sətri əlavə bölməsin — bölsə, başlıq altyazının üstünə düşər.
function charEm(ch) {
  if (ch === " ") return 0.26;
  if (/[iljıIİ|!.,:;'’]/.test(ch)) return 0.29;
  if (/[ftr()[\]"«»“”\-–/]/.test(ch)) return 0.38;
  if (/[mwMWƏ—%@]/.test(ch)) return 0.9;
  if (/\d/.test(ch)) return 0.58;
  if (ch !== ch.toLocaleLowerCase(dil().locale)) return 0.7;
  return 0.58;
}
const WEIGHT = { black: 1, bold: 1, medium: 1, regular: 0.97 };
const EM_OF_SIZE = 0.74;
function textWidth(s, size, weight = "regular") {
  let w = 0;
  for (const ch of String(s)) w += charEm(ch);
  return w * size * EM_OF_SIZE * WEIGHT[weight];
}
// Sözlər üzrə acgöz bölmə. Sığmayan tək söz öz sətrində qalır.
function wrap(text, size, weight, maxW) {
  const lines = [];
  let cur = "";
  for (const word of clean(text).split(" ").filter(Boolean)) {
    const next = cur ? `${cur} ${word}` : word;
    if (cur && textWidth(next, size, weight) > maxW) { lines.push(cur); cur = word; } else cur = next;
  }
  if (cur) lines.push(cur);
  return lines;
}

// Başlıq: sahəyə sığan ən böyük ölçü. Çox uzun başlıq (nadir) son sətirdə «…» ilə kəsilir.
function fitHeadline(title, sizes = [96, 88, 80, 72, 66, 60], maxH = L.headMaxH, w = TEXT_W) {
  for (const size of sizes) {
    const lines = wrap(title, size, "black", w);
    if (lines.length * size <= maxH) return { size, lines };
  }
  const size = sizes[sizes.length - 1], max = Math.floor(maxH / size), lines = wrap(title, size, "black", w);
  const kept = lines.slice(0, max);
  kept[max - 1] = kept[max - 1].replace(/[\s,.;:–-]*$/, "") + "…";
  return { size, lines: kept };
}

// Başlıq 2 sətirdir (sahib, 2026-12-06, Instagram-da «Parisin küçəsində yoldan keçənlər…» reeli: başlıq 3 sətir idi, altındakı altyazının
// üstünə Instagram-ın öz yazıları minmişdi — «Qayda: başlığa 2 sətir (şrift ona uyğunlaşsın) altyazı ümumiyyətlə olmasın. onda yazılar aşağı
// düşər. üstüstə minmək də olmaz.»). Ölçü başlığı ən çox BASLIQ.setir sətrə (eni FOOT_W) sığdıran ən böyük ölçüdür, BASLIQ.max–BASLIQ.min
// arasında. Ən kiçik ölçüdə də sığmırsa başlıq yoxdur (null): kəsilmir, «…» qoyulmur — qısa başlığı yaradan yer (video-ssenari.cjs
// qisaSigan) yenisini istəyir, montaj sığmayan başlıqla video hazırlamır (prepare — qapiXeta).
const BASLIQ = { setir: 2, max: 88, min: 64, addim: 4 };
const BASLIQ_OLCU = Array.from({ length: (BASLIQ.max - BASLIQ.min) / BASLIQ.addim + 1 }, (_, i) => BASLIQ.max - i * BASLIQ.addim);
function basliqSigir(t, w = FOOT_W) {
  const m = clean(t);
  if (!m) return null;
  for (const size of BASLIQ_OLCU) {
    const lines = wrap(m, size, "black", w);
    if (lines.length <= BASLIQ.setir && lines.every(l => textWidth(l, size, "black") <= w)) return { size, lines };
  }
  return null;
}
// Görüntülü videonun başlığı: tam başlıq iri ölçüdə (≥ LF.iri) sığırsa o; yoxsa qısa başlıq (sığan ən böyük ölçüdə); o da yoxsa tam başlıq
// kiçik ölçüdə. Heç biri sığmırsa null.
function iriBasliq(title, qisa = "") {
  const t = basliqSigir(title);
  return (t && t.size >= LF.iri ? t : null) || (qisa && basliqSigir(qisa)) || t || null;
}
// Seçimdə (sosial-video.cjs ortukluSec) və montajda (prepare): başlıq da, qısa başlıq da sığmırsa səbəb, yoxsa "".
const basliqXeta = a => (iriBasliq(clean(a?.title), clean(a?.qisa)) ? "" : `başlıq ${BASLIQ.setir} sətrə sığmır (ən kiçik ölçü ${BASLIQ.min}) — qısa başlıq lazımdır: «${clean(a?.qisa) || clean(a?.title)}»`);
// Başlığın deterministik qısaldılması (sahib, 2026-12-07: «video hazırlanmır … elə düzəlt birdə belə olmasın» — sahibin X linki
// 2129455807666245807, iş 47807311256: «Mədinədə zəvvarlar üçün hər gün açılan nəhəng çətirlərin işləmə mexanizmi» 64 ölçüdə 3 sətir idi,
// #720-dən sonra video yalnız başlıq uzunluğuna görə 3 cəhddə də düşdü). Video heç vaxt yalnız başlıq uzunluğuna görə düşmür: sığmayan
// başlıq seçimdə (sosial-video.cjs basliqDuzelt, bütün yollar) əvvəl Gemini-nin qısa başlığı ilə (VS.qisaSigan), alınmasa burada
// qısaldılır və xeber.json-un «qisa»-sına yazılır; montaj (prepare) sərt qalır. «…» qoyulmur,
// söz kəsilmir, mətn uydurulmur — yalnız başlığın öz sözləri, sırası ilə:
//   1) mənaya təsir etməyən təsviri söz (BASLIQ_ARTIQ: «nəhəng», «hər gün», «inanılmaz» …) bir-bir atılır;
//   2) başlıq vergül, tire, iki nöqtə və ya «və» ilə bölünürsə — sığan ilk hissə (ən az 3 söz; feil adətən onun sonundadır);
//   3) sığan ən uzun baş (ən az 3 söz), sonda asılı qalan söz (bağlayıcı, qoşma, yiyəlik və ya feili sifət — «üçün», «çətirlərin»,
//      «açılan») atılır.
// Heç biri alınmasa "" (çağıran əvvəlki kimi rədd edir — yalnız 3 sözlük baş da sığmırsa).
const BASLIQ_ARTIQ = [/(?<![\p{L}])hər gün(?![\p{L}])/u, ...["nəhəng", "inanılmaz", "heyrətamiz", "möhtəşəm", "dəhşətli", "qəribə", "olduqca", "tamamilə",
  "həqiqətən", "əslində", "sadəcə", "hətta", "yenə", "əsl", "balaca", "kiçik"].map(w => new RegExp(`(?<![\\p{L}])${w}(?![\\p{L}])`, "u"))];
const BASLIQ_SON_SOZ = new Set(["və", "ilə", "üçün", "ki", "da", "də", "bu", "o", "həm", "hər", "bir", "olan", "kimi", "görə", "sonra", "əvvəl", "qarşı",
  "tərəfindən", "haqqında", "ya", "yaxud", "amma", "lakin", "isə", "ən", "çox", "gün"]);
const basliqSonAsili = w => { const s = String(w || ""); return BASLIQ_SON_SOZ.has(s) || (s === s.toLocaleLowerCase("az") && s.length >= 5 && /(?:ın|in|un|ün|an|ən)$/u.test(s)); };
// Qısaldılmış başlıq yarımçıq cümlə olmasın (sahib, 2026-12-08: Şanlıurfa — «…barmağı qopan qız uşağını» ekranda, feil yoxdur):
// son söz feilə oxşamalıdır (keçmiş, nəqli keçmiş, indiki, gələcək, əmr/məsdər, -malı). Şübhəli halda qısaldılmır ("" → əvvəlki rədd qalır).
const FEIL_SON = /(?:dı|di|du|dü|tı|ti|tu|tü|ıb|ib|ub|üb|mış|miş|muş|müş|yır|yir|yur|yür|ıyır|iyir|uyur|üyür|acaq|əcək|yacaq|yəcək|malı|məli|maq|mək|sın|sin|sun|sün|aydı|ər|ar|ır|ir|ur|ür)$/iu;
const FELI_SIFET_SON = /(?:an|ən|dığı|diyi|duğu|düyü|dığı|acaq|əcək)$/iu;
function basliqCumleTam(k) {
  // Yalnız yarımçıq sonluğu rədd edir (sahib qərarı 2026-12-08): çıxma/yönlük hal şəkilçili son söz (predikatsız), bağlayıcı/asılı söz,
  // «…», hərf-yarı kəsilmə. «Mədinədə zəvvarlar üçün açılan çətirlərin işləmə mexanizmi» kimi ad birləşməsi tamdır.
  const raw = clean(k);
  if (/[…]|\.{2,}$/u.test(raw)) return false;
  const w = raw.replace(/[.!?]+$/u, "").split(" ").filter(Boolean);
  if (w.length < 2) return false;
  const son = w.at(-1).replace(/[«»"“”(),;:]+/gu, ""), kicik = son.toLocaleLowerCase("az");
  if (!son || BASLIQ_SON_SOZ.has(kicik)) return false;
  if (/^[\p{L}]$/u.test(son)) return false;                                     // tək hərflə bitir — söz kəsilib
  if (/(?:ını|ini|unu|ünü)$/iu.test(son) && son.length >= 5) return false;                    // təsirlik hal: «uşağını»
  if (/(?:ya|yə)$/iu.test(son) && son.length >= 8 && !FEIL_SON.test(son)) return false;      // yönlük hal: «xəstəxanaya»
  if (/(?:ın|in|un|ün)$/u.test(son) && son === son.toLocaleLowerCase("az") && son.length >= 5 && w.length > 2 && !FEIL_SON.test(son)) return false; // yiyəlik hal: «çətirlərin»
  return true;
}
function basliqQisalt(title) {
  const t = clean(title).replace(/[.!?;:,…–—-]+$/u, "").trim(), sig0 = s => Boolean(s && basliqSigir(s)), sigir = s => sig0(s) && (s === t || basliqCumleTam(s)), soz = s => s.split(" ").filter(Boolean).length;
  if (!t) return "";
  if (sigir(t)) return t;
  let s = t;
  for (const re of BASLIQ_ARTIQ) {
    const s2 = clean(s.replace(re, " "));
    if (s2 !== s && soz(s2) >= 3) { s = s2; if (sigir(s)) return s; }
  }
  const ilk = clean(t.split(/\s*[,;:–—]\s+|\s+-\s+|\s+və\s+/u)[0]);
  if (ilk !== t && soz(ilk) >= 3 && sigir(ilk)) return ilk;
  const w = s.split(" ");
  for (let i = w.length - 1; i >= 3; i--) {
    const p = w.slice(0, i);
    while (p.length > 3 && basliqSonAsili(p.at(-1))) p.pop();
    const k = p.join(" ").replace(/[,;:–—-]+$/u, "").trim();
    if (soz(k) >= 3 && sigir(k)) return k;
  }
  return "";
}

// İzah cümlələrə bölünür; sığmayan cümlə bərabərə yaxın hissələrə — imkan olsa vergüldən, sonra bağlayıcıdan əvvəl, ən son
// istənilən sözdən («Ərçivan | qəsəbəsindən» kimi ad birləşməsi az parçalansın). Hər altyazı ən çox CAP_LINES sətir.
const CAP_SIZE = 62, CAP_LINES = 3, CAP_PAD = 16, CAP_W = TEXT_W - 2 * CAP_PAD;
// Altyazının ölçüsü: tünd fonda qutuda 3 sətir (CAP), görüntülü videonun aşağı blokunda qutusuz 2 sətir (CAPF; eni FOOT_W = 780:
// mətn x 100…880 — sağda Instagram, TikTok və YouTube-un düymə sütunu təxminən x 950-dən başlayır).
// Sahib, 2026-12-06 (Instagram ekran şəkli, Çekmeköy videosu): «altda gedən yazı çox kiçikdir. oxunmur. şriftləri 2 dəfə böyüt» — 42 → 84.
const CAP = { size: CAP_SIZE, lines: CAP_LINES, w: CAP_W }, CAPF = { size: 84, lines: 2, w: 780 };
const SENT_SPLIT = /(?<!(?:^|[\s(])\p{Lu}\.)(?<=[.!?…]["»”)]?)\s+(?=["«“(]?[\p{Lu}\d])/u;   // «İ. Əliyev» inisialı cümlə sonu deyil
// Bağlayıcılar (və, amma, …) profildədir: video.bagliyicilar → D.re.bagliyici.
const capLines = (s, c = CAP) => wrap(s, c.size, "medium", c.w).length;
function splitSentence(words, k, c = CAP) {
  if (k <= 1 || words.length < 2) return [words.join(" ")];
  const total = words.join(" ").length, target = total / k, D = dil(), CONJ = D.re.bagliyici;
  let best = null, pos = 0;
  for (let i = 1; i < words.length; i++) {
    pos += words[i - 1].length + 1;
    const head = words.slice(0, i).join(" ");
    if (capLines(head, c) > c.lines) break;
    const cost = Math.abs(pos - target) + (/[,;:]$/.test(words[i - 1]) ? 0 : CONJ.test(words[i].toLocaleLowerCase(D.locale)) ? 12 : 30);
    if (!best || cost < best.cost) best = { i, cost };
  }
  const i = best ? best.i : 1;
  return [words.slice(0, i).join(" "), ...splitSentence(words.slice(i), Math.max(1, k - 1), c)];
}
// Cümlə-cümlə: [[altyazı, …], …] — sığmayan cümlə bir neçə altyazıdır (səs onları bir nəfəsdə oxuyur, prepare().davam).
function captionSentences(body, c = CAP) {
  return clean(body).split(SENT_SPLIT).filter(Boolean).map(sentence => {
    const n = capLines(sentence, c);
    if (n <= c.lines) return [sentence];
    const words = sentence.split(" ");
    let parts = splitSentence(words, Math.ceil(n / c.lines), c);
    // Hissə yenə sığmırsa (çox uzun söz və s.) — bir də bölünür.
    parts = parts.flatMap(p => (capLines(p, c) <= c.lines ? [p] : splitSentence(p.split(" "), Math.ceil(capLines(p, c) / c.lines), c)));
    return parts;
  });
}
const captionChunks = (body, c = CAP) => captionSentences(body, c).flat();

// Sözlərin səsdəki vaxtı [söz, başlanğıc, son]: səs modeli hissənin [s, e] vaxtını verir, hissənin içində söz vaxtı tələffüzün
// uzunluğu ilə bölünür — hərf sayı; rəqəm sözlə oxunur («2026» → «iki min iyirmi altı», hər rəqəm ~4 hərf); «ABŞ» kimi qısaltma
// hərf-hərf oxunur (ikiqat); vergüldən və nöqtədən sonrakı fasilə həmin sözün payıdır (söz fasilədə seçili qalır).
function wordTimes(text, s, e) {
  const words = clean(text).split(" ").filter(Boolean);
  const wt = words.map(w => {
    const letters = (w.match(/\p{L}/gu) || []).length, digits = (w.match(/\d/g) || []).length;
    const caps = /^\p{Lu}{2,}/u.test(w.replace(/[^\p{L}]/gu, "")) ? letters : 0;
    return 1 + letters + caps + digits * 4 + (/[,;:–]$/.test(w) ? 3 : /[.!?…]["»”)]?$/.test(w) ? 4 : 0);
  });
  const total = wt.reduce((a, b) => a + b, 0) || 1;
  let acc = 0;
  return words.map((w, i) => { const a = s + (e - s) * acc / total; acc += wt[i]; return [w, a, s + (e - s) * acc / total]; });
}

// İzah: yalnız tam cümlələr, BODY_MAX simvola qədər (ən azı bir cümlə). Mənbənin kəsdiyi xülasə («…») sona qədər getmir.
function bodyText(a) {
  const src = clean(a.text || "") || clean(a.summary || "");
  if (!src) return "";
  const full = /(…|\.\.\.)$/.test(src) ? src.replace(/\s*(…|\.\.\.)$/, "") : src;
  // Başlığın təkrarı olan cümlə altyazıya getmir (koordinator, 2026-11-30; iş 46403333756 — X mətninin birinci cümləsi başlığın özü idi,
  // qrup 2-nin yeganə altyazısı o oldu, xəbərin qalan faktları görünmədi). Başlıq ekranda onsuz da var.
  const eyni = s => clean(s).replace(/[.!?…]+$/, "").toLocaleLowerCase("az") === clean(a.title).replace(/[.!?…]+$/, "").toLocaleLowerCase("az");
  const sentences = full.split(SENT_SPLIT).filter(Boolean).filter(s => !eyni(s));
  const complete = /(…|\.\.\.)$/.test(src) ? sentences.filter(s => /[.!?]["»”)]?$/.test(s)) : sentences;
  let out = "";
  for (const s of complete) {
    if (out && (out + " " + s).length > BODY_MAX) break;
    out = out ? `${out} ${s}` : s;
  }
  if (out.length > BODY_MAX * 1.5) return "";            // tək cümlə çox uzundur: video başlıq + qısa izah olmalıdır
  return clean(out) === clean(a.title) ? "" : out;
}

const sourceNames = a => [...new Set([a.source, ...(Array.isArray(a.alts) ? a.alts.map(x => x?.source) : [])].map(clean).filter(Boolean))];
function sourceLine(a, max = 2) {
  const names = sourceNames(a), v = dil().video;
  if (!names.length) return "";
  if (names.length <= max) return fmt(v.menbe, { adlar: names.join(", ") });
  return fmt(v.menbe_cox, { adlar: names.slice(0, max).join(", "), n: names.length - max });
}
// Bakı vaxtı (UTC+4, yay vaxtı yoxdur).
function bakuTime(iso) {
  const t = Date.parse(iso || "");
  if (!Number.isFinite(t)) return "";
  const d = new Date(t + 4 * 3600e3);
  return `${d.getUTCDate()} ${dil().video.aylar[d.getUTCMonth()]}, ${String(d.getUTCHours()).padStart(2, "0")}:${String(d.getUTCMinutes()).padStart(2, "0")}`;
}

// Videonun mətn planı: ekranda nə yazılır, səsə nə gedir.
function prepare(a, opt = {}) {
  const title = clean(a.title);
  if (!title) throw new Error("başlıq yoxdur");
  const footage = Boolean(opt.footage), tur = a.tur === "maraqli" ? "maraqli" : "xeber";
  // Başlıq 2 sətirdir (BASLIQ) — görüntülü və görüntüsüz videoda; sığmırsa video hazırlanmır (kəsilmir, «…» yoxdur).
  let head = iriBasliq(title, clean(a.qisa));
  if (!head) throw qapiXeta(basliqXeta(a));
  // Altyazı ekranda yoxdur (sahib, 2026-12-06): mətn yalnız səsə gedir (say); hissələrə bölünmə oxunuşun nəfəsi üçün qalır.
  const sentences = captionSentences(bodyText(a), footage ? CAPF : CAP), chunks = sentences.flat();
  // Maraqlı videonun nişanı rubrikanın adıdır («Bilirdinizmi?»): başlıq faktın özüdür, nişan onu suala çevirir.
  // Bölmənin adı: profildə video.bolmeler doludursa ondan (saytın bölmə adları azərbaycancadır), boşdursa (az) saytın öz adı.
  const D = dil(), own = Object.keys(D.video.bolmeler).length ? D.video.bolmeler[a.category] : a.bolme || opt.cats?.find(c => c.slug === a.category)?.label;
  const label = tur === "maraqli" ? D.video.maraqli : clean(own || D.video.xeber).toLocaleUpperCase(D.locale);
  const gor = footage ? fmt(D.video.goruntu, { menbe: clean(a.goruntuMenbe) || "Pexels" }) : "", source = [sourceLine(a), gor].filter(Boolean).join(" · ");
  // VIDEO_MENBE=1 olanda kadrdakı sətrin variantları (uzundan qısaya): sətir düymə sütununa girməsin deyə ilk sığan götürülür —
  // əvvəl tarix düşür, sonra mənbə adları birə enir («və daha N sayt»); görüntünün müəllifi həmişə qalır.
  const menbeSetir = [[bakuTime(a.publishedAt), sourceLine(a), gor], [sourceLine(a), gor], [sourceLine(a, 1), gor], [gor || sourceLine(a, 1)]]
    .map(v => v.filter(Boolean).join(" · ")).filter(Boolean);
  // davam[i]: say[i] əvvəlki hissənin cümləsinin davamıdır — video_ses.py onları bir mətn kimi səsləndirir (sahib, 2026-11-25:
  // «sətirdən sətrə keçəndə mənasız pauza verir»). Cümləni altyazı özü bölür, ona görə burada dəqiq bilinir; mətndən təxmin
  // («Xudat | Məmmədovun», «azalaraq | 3 565,2 dollar» böyük hərflə, rəqəmlə başlayır) dörddə birini buraxırdı.
  // say: səsə gedən hissələr — altyazılar və sonluq (abunə çağırışı); başlıq yoxdur (quietHead).
  // Kino (video-kino.cjs; koordinator, 2026-12-06): filmin istinadı videoda həmişə var — VIDEO_MENBE-dən asılı deyil, iki sətir (filmSetirleri).
  const film = kinoMu(a) ? null : filmSetirleri(a);
  // Kino (sahib, 2026-12-08): ekranda YALNIZ filmin adı («Sehrli xalat (1964)») — səhnəni izah edən başlıq, «KİNO» nişanı, rejissor sətri,
  // altyazı yoxdur.
  if (kinoMu(a)) {
    const ad = kinoAdi(a);
    const h = ad && basliqSigir(ad);
    if (h) { head = h; }
  }
  return { id: a.id, title, head, kino: kinoMu(a) || undefined, chunks: kinoMu(a) ? [] : chunks, label, when: bakuTime(a.publishedAt), source, menbeSetir, menbe: kinoMu(a) ? false : film ? true : opt.menbe ?? menbeAcik(), ...(film ? { film } : {}), footage, quietHead: true, tur,
    say: [...chunks, abune(tur).say], davam: [...sentences.flatMap(s => s.map((_, j) => j > 0)), false] };
}

// Hadisə klipi (koordinator, 2026-11-30; sahib: «belə videolarda o epizoda uyğun intriqanı tam axıradək göstərmək lazımdır»; iş 46403333756 —
// F1 klipinin son 3,6 s-i, ötmənin sonu, sonluq kartının altında qalmışdı, iş 46350760548 — Enso klipinin 5,28–8,88 s-i). p.klip_s — klipin
// işlənə bilən sonu (render: klipin uzunluğu, kadr yoxlamasının pəncərəsi ilə məhdud). Sonluq klipin üstünə düşmür: klip axıradək açıq
// görünür, sonluq ondan sonra klipin son kadrının donmuş, bulanıq fonunda gəlir (ffmpegArgs: tpad + boxblur). Klip təkrarlanmır: yazı və
// oxunuş klipə sığmalıdır (sığmayan sondakı cümlələr düşür). Göstərilən hissə klipin SONUDUR (nəticə — ötmə, qol, toqquşma — adətən
// sondadır, harada olduğu bilinmir): klip həddən (klip_boyu, MAX_S) uzundursa başı düşür, sonu yox. klipBas — klipin başından ötürülən saniyə.
// Altyazının ekrandan çəkildiyi an (koordinator, 2026-11-30; iş 46590117336: son altyazı 40 s donub qalmışdı). Növbəti altyazıya (və ya
// sonluğa) qədər, amma ən çox ALTYAZI_MAX_S; oxunuşlu videoda (tl.voiceCut) sözlər bitəndən ALTYAZI_QAL_S sonra (ən az 2,4 s görünür).
// Uzun deyilən hissə öz sonuna qədər qalır.
// Tərcümə altyazısı (tl.tercume; koordinator, 2026-12-06, kino «O qızı tapın»: tək söz «əskik-artıq?» 22,7–61,1 s ekranda qalmışdı —
// Whisper seqmentinin sonu danışığın sonu deyil): oxunma müddəti ALTYAZI_SOZ_S × söz + ALTYAZI_OXU_S, ən çox ALTYAZI_OXU_MAX_S; danışıq
// ondan tez bitirsə altyazı sözlər bitəndən ALTYAZI_TERCUME_QAL_S sonra gedir (ən az ALTYAZI_OXU_S görünür).
const ALTYAZI_SOZ_S = 0.4, ALTYAZI_OXU_S = 1.5, ALTYAZI_OXU_MAX_S = 7, ALTYAZI_TERCUME_QAL_S = 0.3;
const oxuMuddeti = text => Math.min(ALTYAZI_OXU_MAX_S, ALTYAZI_SOZ_S * String(text || "").split(/\s+/).filter(Boolean).length + ALTYAZI_OXU_S);
function altyaziSonu(tl, i, out) {
  const c = tl.chunks[i], next = i + 1 < tl.chunks.length ? tl.chunks[i + 1].at[0] : out;
  const hedd = Math.max(c.at[1] + 0.3, c.at[0] + ALTYAZI_MAX_S);
  const sesli = tl.voiceCut ? Math.max(c.at[1] + ALTYAZI_QAL_S, c.at[0] + 2.4) : Infinity;
  const oxu = tl.tercume ? Math.min(c.at[0] + oxuMuddeti(c.text), Math.max(c.at[1] + ALTYAZI_TERCUME_QAL_S, c.at[0] + ALTYAZI_OXU_S)) : Infinity;
  return Math.round(Math.min(next, hedd, sesli, oxu) * 100) / 100;
}
// Tərcümə (sahib, 2026-12-01; seçim yazır — video-material): xeber.json `tercume: { dil, seqmentler: [{ b, s, az }], ehate }`, b/s — klip
// faylının öz vaxtı (saniyə), az — dil qapısından keçmiş azərbaycanca mətn, ehate — tərcümənin əhatə etdiyi nitq / bütün nitq.
const TERCUME_EHATE = 0.9, TERCUME_QUYRUQ_S = 1.5, DIKTORSUZ_EHATE = 0.75;
// Danışıq faylın sonunda kəsiləndə seqmentin sonu faylın sonundan bir az kənara düşə bilər (kəsimdən sonra sürüşmə; Rachel: 0,1 s).
const TERCUME_FAYL_ARTIQ_S = 0.5;
// 3 dəqiqə qaydası (2026-12-06): tərcüməli klip də bütöv gedir — danışıq kəsilmir (köhnə tercumeKes çıxarılıb; klip ≤ SAHIB_MAX_S).
// Diktorlu tərcümə (koordinator, 2026-12-06 — sahibin iki qaydası birlikdə: «altyazı ümumiyyətlə olmasın» və «Axıra qədər bütün tərcümə
// verilməlidir»): tərcümənin hər seqmenti diktorla (voice — Babək, edge-tts, açarsız) danışığın öz anında oxunur, orijinal səs həmin
// vaxt altda zəifləyir (duck). Seqmentin səsi öz pəncərəsinə (seqmentin başından növbətinin başına, sonuncuda klipin sonuna) sığmırsa
// bir az sürətlənir — ən çox tempoMax; ondan da sığmırsa video hazırlanmır (mətn kəsilmir, rədd səbəbi jurnala). Ekranda yazı yoxdur.
// Gecikmə (canlı yoxlama, Rachel, 2026-12-06: «Ona mer Məmdani deməliyəm…» 4,0 s, pəncərəsi 3,2 s): seqment növbətinin başından ən çox
// gecikme qədər sonra bitə bilər, növbəti də ən çox bu qədər gec başlayır (dublajda diktor danışandan bir az geri qalır) — sürüşmə yığılmır.
const DUBLAJ = { tempoMax: 1.25, duck: 0.22, ara: 0.05, gecikme: 0.5 };
// segs — tercumeOxu seqmentləri (klip faylının vaxtı), spans — diktor faylındakı hissələr ([başlanğıc, son], nitqAraligi), bas/son —
// göstərilən hissə (tl.klipBas, tl.klipSon: çıxışda klip 0-dan başlayır). → { plan: [{ at, a, b, tempo, son }] } və ya { xeta }.
function dublajPlan(segs, spans, { bas = 0, son = Infinity, tempoMax = DUBLAJ.tempoMax, gecikme = DUBLAJ.gecikme } = {}) {
  if (!Array.isArray(segs) || !segs.length) return { xeta: "tərcümə seqmenti yoxdur" };
  if (!Array.isArray(spans) || spans.length !== segs.length) return { xeta: `diktorun hissələri tərcümə ilə uyğun deyil (${spans?.length ?? 0} / ${segs.length})` };
  const plan = [], r = x => Math.round(x * 1000) / 1000;
  let evvelSon = -Infinity;
  for (let i = 0; i < segs.length; i++) {
    const t = segs[i].b - bas;
    if (t < -0.05 || segs[i].s - bas > son + TERCUME_FAYL_ARTIQ_S)
      return { xeta: `tərcümənin ${i + 1}-ci seqmenti (${segs[i].b.toFixed(1)}–${segs[i].s.toFixed(1)} s) göstərilən hissədən (${bas.toFixed(1)}–${(bas + son).toFixed(1)} s) kənardadır — tərcümə axıradək verilə bilmir` };
    const at = Math.max(0, t, evvelSon + DUBLAJ.ara);
    const hedd = i + 1 < segs.length ? Math.min(son, segs[i + 1].b - bas + gecikme - DUBLAJ.ara) : son;
    const pen = hedd - at, [a, b] = spans[i], d = b - a;
    if (!(d > 0)) return { xeta: `diktorun ${i + 1}-ci hissəsi boşdur` };
    const tempo = pen > 0 ? Math.max(1, d / pen) : Infinity;
    if (tempo > tempoMax + 1e-9)
      return { xeta: `diktorun ${i + 1}-ci seqmenti (${d.toFixed(1)} s) öz vaxtına (${Math.max(0, pen).toFixed(1)} s, ${gecikme} s gecikmə ilə) ${tempoMax}× sürətlə də sığmır — mətn kəsilmir, video hazırlanmır` };
    evvelSon = at + d / tempo;
    plan.push({ at: r(at), a: r(a), b: r(b), tempo: Math.round(tempo * 1000) / 1000, son: r(evvelSon) });
  }
  return { plan };
}
// Diktor faylındakı hissənin (video_ses.py «parts» — hissə sonrakı fasiləsi ilə) real danışığı: başdakı və sondakı sükut atılır (16 bit
// PCM WAV; 10 ms pəncərələr, səviyyə −40 dBFS-dən yuxarı, sonda 80 ms quyruq). Canlı yoxlama (Rachel, 2026-12-06): fasilə ilə 2,2 s olan
// «Niyə ərəb düşməniyik?» 1,6 s-lik pəncərəyə sığmırdı. Fayl oxunmasa hissələr olduğu kimi qalır.
function nitqAraligi(file, spans, { esik = 0.01, quyruq = 0.08 } = {}) {
  try {
    const buf = fs.readFileSync(file);
    if (buf.toString("latin1", 0, 4) !== "RIFF" || buf.toString("latin1", 8, 12) !== "WAVE") return spans;
    let o = 12, sr = 0, ch = 1, bits = 16, data = null;
    while (o + 8 <= buf.length) {
      const id = buf.toString("latin1", o, o + 4), n = buf.readUInt32LE(o + 4);
      if (id === "fmt ") { ch = buf.readUInt16LE(o + 10); sr = buf.readUInt32LE(o + 12); bits = buf.readUInt16LE(o + 22); }
      if (id === "data") { data = [o + 8, Math.min(buf.length, o + 8 + n)]; break; }
      o += 8 + n + (n % 2);
    }
    if (!data || !sr || bits !== 16) return spans;
    const step = ch * 2, win = Math.max(1, Math.round(sr / 100)), total = Math.floor((data[1] - data[0]) / step);
    const ucadir = k => { let s = 0; const e = Math.min(total, k + win); for (let i = k; i < e; i++) { const v = buf.readInt16LE(data[0] + i * step) / 32768; s += v * v; } return Math.sqrt(s / Math.max(1, e - k)) > esik; };
    return spans.map(([a, b]) => {
      const s0 = Math.max(0, Math.round(a * sr)), s1 = Math.min(total, Math.round(b * sr));
      let i = s0, j = s1 - win;
      while (i < s1 && !ucadir(i)) i += win;
      while (j > i && !ucadir(j)) j -= win;
      if (i >= s1) return [a, b];
      return [Math.round(Math.max(a, i / sr - 0.02) * 1000) / 1000, Math.round(Math.min(b, (j + win) / sr + quyruq) * 1000) / 1000];
    });
  } catch { return spans; }
}
// Diktorun səs zənciri (ffmpegArgs): orijinal səs (oa) seqmentlərin vaxtında zəifləyir, hər seqment öz yerinə (adelay) və tempi ilə qoyulur.
function dublajAudio(di, plan, D) {
  const n = plan.length, en = plan.map(q => `between(t,${q.at.toFixed(3)},${q.son.toFixed(3)})`).join("+");
  let f = `[oa]volume=${DUBLAJ.duck}:enable='${en}'[od];[${di}:a]aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo,loudnorm=I=-16:TP=-1.5:LRA=11,asplit=${n}${plan.map((_, i) => `[d${i}]`).join("")}`;
  plan.forEach((q, i) => {
    f += `;[d${i}]atrim=${q.a.toFixed(3)}:${q.b.toFixed(3)},asetpts=PTS-STARTPTS${q.tempo > 1 ? `,atempo=${q.tempo.toFixed(3)}` : ""},adelay=${Math.round(q.at * 1000)}:all=1[e${i}]`;
  });
  return `${f};[od]${plan.map((_, i) => `[e${i}]`).join("")}amix=inputs=${n + 1}:duration=first:normalize=0,alimiter=limit=0.95,atrim=0:${D},aresample=48000[a]`;
}
// Diktor yalnız xəbərdə (sahib, 2026-12-07: «voiceover yalnız xəbər videolarında — hadisə, gündəm; təmir, maraqlı/viral, idman klipi və
// başqa növlərdə diktor yoxdur, əvəzində ekranda videonu izah edən yazı; klipin öz səsi qalır, xarici danışıq varsa diktor yox, altyazı»).
// Xəbər: saytın xəbəri (tur yoxdur/xeber), kanal, dünya, hava; X-də yalnız «xeber» mövzusu. Xəbər deyil: maraqlı, hesab (təmir, izah …),
// X-in başqa mövzuları (maraqli, texnika, idman, kino, elm, yemek), idman bölməsi/mövzusu. VIDEO_DIKTOR_XEBER=0 — köhnə qayda (hamısı diktorlu).
const IDMAN_RE = /[iİ]dman|futbol|sport/iu;
// Qeyri-müəyyənlikdə diktor yoxdur (sahib, 2026-12-08: «Körpü videosunda yenə səslə tərcümə var» — Baku.ws kanalının klipi, kanal «xəbər» sayılırdı,
// türkcə danışan vətəndaşın nitqi diktorla tərcümə olundu, tərcümə də yanlış idi): tanınmayan növ xəbər sayılmır; kanal klipində xarici danışığın
// tərcüməsi diktorla yox, altyazı ilə gedir (dublajNov) — kanal klipində diktor yalnız xəbər mətninin özünü oxuyur, xarici nitqi səsləndirmir.
const XEBER_TUR = new Set(["xeber", "dunya", "hava", "kanal", "news", "own", "sayt", "site"]);
// Qlobal qayda (sahib, 2026-12-08): öz səsi olan HEÇ BİR videoda diktor yoxdur — xəbər də daxil; klipin orijinal səsi qalır, xarici
// danışıq azərbaycanca altyazı ilə (kino istisna: yalnız filmin adı). Diktor yalnız mənbəyində mənalı səs olmayan (səs yoxdur / musiqi)
// xəbər videosunda. Səs varlığı: video_qrup.py ölçüsü (xeber.json ses_qrup: audio, db, qrup, səbəb); ölçü yoxdursa real klip varsa səsli sayılır.
const SESSIZ_DB = -50;
function menbeSesli(a) {
  const q = a?.ses_qrup;
  if (q && typeof q === "object") {
    if (q.audio === false) return false;
    if (Number.isFinite(Number(q.db)) && q.db !== null && Number(q.db) < SESSIZ_DB) return false;
    if (Number(q.grup) === 3 && /mahnı|musiqi/iu.test(String(q.sebeb || ""))) return false;
    if (q.audio === true) return true;
  }
  return Boolean(a?.menbeVideo?.file);
}
function diktorluNov(a, env = process.env) {
  if (env.VIDEO_DIKTOR_XEBER === "0") return true;
  if (menbeSesli(a)) return false;
  const tur = String(a?.tur || a?.kind || ""), movzu = String(a?.movzu || "");
  if (tur === "maraqli" || tur === "hesab") return false;
  if (movzu === "idman" || IDMAN_RE.test(String(a?.category || ""))) return false;
  if (tur === "x") return movzu === "xeber";
  return !tur || XEBER_TUR.has(tur);
}
// Xarici danışığın diktorlu tərcüməsi (dublaj): yalnız saytın öz xəbərində, dünya xəbərində və X-in «xeber» mövzusunda. Kanal klipi (mənbənin
// özü xəbər kanalı, amma klip çox vaxt vətəndaş çəkilişi, təmir, maraqlı hadisə) — altyazı. VIDEO_DIKTOR_XEBER=0 — köhnə qayda.
function dublajNov(a, env = process.env) {
  if (env.VIDEO_DIKTOR_XEBER === "0") return true;
  const tur = String(a?.tur || a?.kind || "");
  return diktorluNov(a, env) && tur !== "kanal" && a?.kind !== "kanal";
}
function tercumeOxu(t) {
  if (tercumesiz(t?.dil)) return null;
  const seq = (Array.isArray(t?.seqmentler) ? t.seqmentler : [])
    .map(x => ({ b: Number(x?.b), s: Number(x?.s), az: clean(x?.az) }))
    .filter(x => Number.isFinite(x.b) && Number.isFinite(x.s) && x.s > x.b && x.b >= 0 && x.az)
    .sort((x, y) => x.b - y.b);
  if (!seq.length) return null;
  const ehate = Number(t.ehate), pay = Number(t.diktorsuz_pay);
  // Diktorsuz sətirlər (video-yazi.cjs tercumeMena üçüncü cəhd; sahib, 2026-12-07): üç dəfə yoxlamadan keçməyən sətir dublajsız, orijinal
  // səslə qalır — onların payı ayrıca gəlir, səhv tərcümə getmir.
  return { dil: clean(t.dil), seqmentler: seq, ehate: Number.isFinite(ehate) ? ehate : 0, ...(Number.isFinite(pay) && pay > 0 ? { diktorsuz_pay: pay } : {}) };
}
// Seqment altyazıya: ≤ ALTYAZI_MAX_S və ≤ CAPF.lines sətir; uzun seqment sözlərə görə bərabər hissələrə bölünür, vaxt simvol sayına görə.
function tercumeParcala(seqmentler, { maxS = ALTYAZI_MAX_S, size = CAPF.size, w = CAPF.w, lines = CAPF.lines } = {}) {
  const out = [];
  for (const g of seqmentler) {
    const words = g.az.split(" ").filter(Boolean);
    let k = Math.max(1, Math.ceil((g.s - g.b) / maxS - 1e-9)), parts;
    for (;; k++) {
      parts = [];
      for (let i = 0; i < k; i++) parts.push(words.slice(Math.round(i * words.length / k), Math.round((i + 1) * words.length / k)).join(" "));
      parts = parts.filter(Boolean);
      if (k >= words.length || parts.every(t => wrap(t, size, "medium", w).length <= lines)) break;
    }
    const len = parts.reduce((n, t) => n + t.length, 0) || 1;
    let t0 = g.b;
    for (const t of parts) {
      const t1 = Math.round((t0 + (g.s - g.b) * t.length / len) * 100) / 100;
      out.push({ b: Math.round(t0 * 100) / 100, s: Math.min(t1, g.s), az: t });
      t0 = t1;
    }
  }
  return out;
}
// Jurnal: klipin hansı hissəsi göstərildi və niyə (koordinator, 2026-11-30: nəticənin daxil olduğu necə bilinir).
// 90 s-dən uzun klip (koordinator, 2026-12-06, qərar «a»): yoxlamalar faylın ilk pəncərəsinə baxır — klip başdan göstərilir, sonu səs və ya
// səhnə sərhədində kəsilir; düşən saniyələr jurnalda görünür («mənbənin son N s-i göstərilmir»).
function klipSetri(dur, tl, pencere = KLIP_PENCERE_S) {
  const a = tl.klipBas, b = r2(tl.klipBas + tl.klipSon), f = x => x.toFixed(1), son = r2(dur - b);
  const kesik = dur - 0.25 > pencere + 0.01 ? `; klipin ${f(pencere)} s-dən sonrası kadr yoxlamasının pəncərəsindən kənardadır, göstərilmir` : "";
  const sonDusdu = son > 0.3 ? `, mənbənin son ${f(son)} s-i göstərilmir` : ", sonu saxlandı";
  return `video: klip ${f(dur)} s — göstərilən ${f(a)}–${f(b)} s (${a > 0 ? `başından ${f(a)} s düşdü${sonDusdu}` : `başdan${son > 0.3 ? sonDusdu : ""}`}${kesik}); `
    + `sonluq klipdən sonra, donmuş son kadrda (${f(tl.duration - tl.klipSon)} s)`;
}

// p.klip_bas — klipin ən erkən başlanğıcı (video-serhed.cjs: baş söz ortasında idisə fasiləyə çəkilir); göstərilən hissə ondan əvvələ keçmir.
function klipPlani(p, { spans, n, head, lead, chunks, parts, used, outroD, h }) {
  const MX = p.tamMax > 0 ? p.tamMax : MAX_S;
  const son = Number(p.klip_s), cap = Math.min(son - (Number(p.klip_bas) || 0), MX - outroD - 0.3), tam = chunks.length;
  // Tərcümə (render: p.tercumeVaxt — altyazıların klipdəki vaxtı): klip p.klip_bas-dan (başdan) göstərilir, altyazı danışığın anında;
  // klip son danışıqdan TERCUME_QUYRUQ_S sonra bitir (səs sərhədindən sonra — p.serhedli — pəncərə olduğu kimi qalır).
  if (p.tercumeVaxt) {
    const bas = Number(p.klip_bas) || 0, r = x => Math.round(x * 100) / 100;
    const items = p.tercumeVaxt.map(([b, s], i) => ({ text: chunks[i], at: [r(Math.max(0, b - bas)), r(s - bas)] })).filter(c => c.text && c.at[1] > 0 && c.at[0] < cap);
    const sonDanisiq = items.length ? items.at(-1).at[1] : head[1];
    const klipSon = r(p.serhedli || p.tam ? cap : Math.min(cap, sonDanisiq + TERCUME_QUYRUQ_S));   // bütöv klip: səssiz quyruq da qalır
    const outro = [klipSon, Math.max(klipSon + outroD, MIN_S - 0.3)];
    return { duration: r(Math.min(MX, outro[1] + 0.3)), head, lead, chunks: items.map(c => ({ ...c, at: [c.at[0], Math.min(c.at[1], klipSon)] })), outro,
      cumle: items.length, klipSon, klipBas: r(bas), voiceCut: null, tercume: true };
  }
  while (chunks.length && parts[parts.length - 1][1] + GAP_S > cap) { chunks.pop(); parts.pop(); }
  if (chunks.length < tam) while (chunks.length && p.davam?.[h ? chunks.length + 1 : chunks.length]) { chunks.pop(); parts.pop(); }
  const keepUntil = parts.length ? parts[parts.length - 1][1] : head[1];
  const klipSon = Math.round(Math.min(cap, Math.max(keepUntil + GAP_S, Math.min(Number(p.min_s) || 0, cap))) * 100) / 100;
  const outro = [klipSon, Math.max(klipSon + outroD, MIN_S - 0.3)];
  const duration = Math.round(Math.min(MX, outro[1] + 0.3) * 100) / 100;
  return { duration, head, lead, chunks: chunks.map((text, i) => ({ text, at: parts[i] })), outro, cumle: cumleSay(p, chunks.length),
    klipSon, klipBas: Math.round(Math.max(0, son - klipSon) * 100) / 100,
    voiceCut: used ? { keepUntil, outroFrom: spans[n - 1][0], outroAt: outro[0] } : null };
}

// Zaman planı. voice: video_ses.py nəticəsi { parts: [[başlanğıc, son], …] } (hissələr prepare().say sırası ilə) və ya null.
// Səssiz: oxuma sürəti (~13 simvol/s), hər altyazı ən azı 2,4 s.
// p.quietHead (xəbər və maraqlı video): say-da başlıq yoxdur — head yalnız səsdən əvvəlki andır ([0, lead]), say[0] birinci altyazıdır.
// Yoxdursa (hava videosu) say[0] ekrandakı başlığın altında oxunan giriş cümləsidir və head onun vaxtıdır.
function timeline(p, voice = null) {
  const quiet = Boolean(p.quietHead), n = p.say.length, lead = LEAD_S, h = quiet ? 0 : 1;
  let spans;
  const used = Boolean(voice && Array.isArray(voice.parts) && voice.parts.length === n);
  if (used) {
    spans = voice.parts.map(([s, e]) => [lead + s, lead + e]);
  } else {
    spans = [];
    let t = lead;
    for (let i = 0; i < n; i++) {
      const len = clean(p.say[i]).length;
      const d = i < h ? Math.max(3.2, len / 14) : i === n - 1 ? OUTRO_S : Math.max(2.4, len / 13);
      spans.push([t, t + d]);
      t += d + GAP_S;
    }
  }
  const head = quiet ? [0, lead] : spans[0];
  // Çox uzun olsa sondakı altyazılar düşür (başlıq və sonluq qalır).
  let chunks = p.chunks.slice(), parts = spans.slice(h, h + chunks.length);
  const outroLen = spans[n - 1][1] - spans[n - 1][0];
  const fullEnd = (last) => last + GAP_S + Math.max(OUTRO_S, outroLen + 0.5);
  if (Number(p.klip_s) > 0) return klipPlani(p, { spans, n, head, lead, chunks, parts, used, outroD: Math.max(OUTRO_S, outroLen + 0.5), h });
  // Klip təkrarlanmır (sahib, 2026-11-29: «Videoların orijinalını təkrarlayıb uzatmayaq oxunuşa görə»): p.max_s — real klipin öz uzunluğu;
  // oxunuş ona sığmırsa sondakı cümlələr düşür (cümlənin ortasından yox — davam), səsi də kəsilir (voiceCut).
  const MX = p.tamMax > 0 ? p.tamMax : MAX_S;
  const hedd = Math.min(MX, Number(p.max_s) > 0 ? Number(p.max_s) : MX), tam = chunks.length;
  while (chunks.length && fullEnd(parts[parts.length - 1][1]) > hedd) { chunks.pop(); parts.pop(); }
  if (chunks.length < tam) while (chunks.length && p.davam?.[h ? chunks.length + 1 : chunks.length]) { chunks.pop(); parts.pop(); }
  const outroD = Math.max(OUTRO_S, outroLen + 0.5);
  // Görüntü aparan video (X klipi; p.min_s — klipin uzunluğu, render): mətn qısadırsa əsas hissə klip boyu uzanır, sonluq sonda qalır.
  const want = Math.min(hedd, Number(p.min_s) || 0) - outroD - 0.3;
  const keepUntil = parts.length ? parts[parts.length - 1][1] : head[1], mainEnd = Math.max(keepUntil + GAP_S, want);
  const outro = [mainEnd, mainEnd + outroD];
  const duration = Math.round(Math.min(hedd, Math.max(MIN_S, Math.min(MX, outro[1] + 0.3))) * 100) / 100;
  // Səs ekranla eyni: altyazı düşübsə onun səsi kəsilir, sonluq səsi sonluğun başlanğıcına sürüşür (hamısı video vaxtı ilə).
  // lead: səs faylının videoda başladığı an (ffmpegArgs adelay).
  return { duration, head, lead, chunks: chunks.map((text, i) => ({ text, at: parts[i] })), outro, cumle: cumleSay(p, chunks.length),
    voiceCut: used ? { keepUntil, outroFrom: spans[n - 1][0], outroAt: outro[0] } : null };
}

// Tam cümlələrin sayı (ilk n altyazı): davam[i] — say[i] əvvəlkinin davamıdır (quietHead-də say[i] = chunks[i]).
function cumleSay(p, n) {
  let say = 0;
  for (let i = 0; i < n; i++) if (!p.davam?.[i]) say++;
  return say;
}
const CUMLE_MIN = 3;   // 27.11 qaydası: şərh ≥ 3 cümlə — klipə sığmırsa video oxunuşsuz gedir (şərh paylaşım mətnindədir)

// ASS (libass) — bütün yazılar və formalar. Rəng: &HBBGGRR&, şəffaflıq: &HAA& (00 tam görünür, FF görünmür).
const assColor = hex => `&H${hex.slice(4, 6)}${hex.slice(2, 4)}${hex.slice(0, 2)}&`;
const assTime = s => { const cs = Math.max(0, Math.round(s * 100)); return `${Math.floor(cs / 360000)}:${String(Math.floor(cs / 6000) % 60).padStart(2, "0")}:${String(Math.floor(cs / 100) % 60).padStart(2, "0")}.${String(cs % 100).padStart(2, "0")}`; };
// Mətndə ASS idarə simvolları ({ } \) olmasın: «{» etiket açır, «\» əmr başlayır.
const assText = s => clean(s).replace(/\\/g, "/").replace(/\{/g, "(").replace(/\}/g, ")");
const circle = r => { const k = Math.round(r * 0.5523), d = 2 * r; return `m ${r} 0 b ${r + k} 0 ${d} ${r - k} ${d} ${r} b ${d} ${r + k} ${r + k} ${d} ${r} ${d} b ${r - k} ${d} 0 ${r + k} 0 ${r} b 0 ${r - k} ${r - k} 0 ${r} 0`; };
const rect = (w, h) => `m 0 0 l ${w} 0 ${w} ${h} 0 ${h}`;

// Abunə çağırışı — xəbər, maraqlı və hava videosunda eyni (video-hava.cjs də bunları işlədir). Videodakı yazı basılmır: abunə düyməsi
// şəbəkənin özünündür (Instagram, Facebook və YouTube-da adımızın yanında, TikTok-da şəklimizin üstündə «+»). Sahib 2026-11-26: «abunə ol
// yazısını elə et üstünə basanda hansı sos şəbəkədədirsə orada abunə olsun» — videonun içində bu mümkün deyil, ona görə videoda
// düymə şəkli yoxdur (əvvəl zolaqda nişan və sonluqda «ABUNƏ OL» düyməsi idi, basılmırdı): sonluqda vəd və həmin düyməni göstərən
// ipucu (profil video.abune_ipucu). Basılan keçid paylaşım mətnindədir: Instagram və TikTok «@8ulduz.az», YouTube abunə pəncərəsi.
const SUB_TEXT = dil("az").video.abune_ipucu;
const subText = () => dil().video.abune_ipucu;
// Sonluq: üstdə növün vədi (ağ), ortada ipucu (narıncı, ən çox 2 sətir), altda sayt sətri (alt — hazır ASS mətni).
// Kompas (sahib, 2026-11-29: «"Dünyanın 8 tərəfindən xəbərlər" və 8 rəqəmindən sonra yaxşı görünən kompas şəkli olsun»): öz çəkdiyimiz
// vektor — ağ halqa, ağ dördbucaqlı ulduz, narıncı şimal ucu; kənar şəkil yoxdur. Vəddə «8» varsa ondan sonra kompas.
// Mətn iki parçadır: «…8» sağ kənarı (\an6) kompasdan solda, qalanı sol kənarı (\an4) kompasdan sağda — boşluq piksel ilə dəqiqdir,
// hərf eninin təxmini yalnız sətrin ortalanmasına təsir edir (PR #453 ilk kadrında bir sətir + \h ilə halqa «8»-ə dəyirdi).
// Kompas gülü (sahib, 2026-11-29: «kompas işarəsində 4 əsas 4 əlavə 8 istiqamət olmalıdır»; nişan mətnin ~1,6–2 qatı, dolu rəngli):
// 4 əsas uzun şüa (ağ, şimal narıncı) və 4 ara qısa şüa (açıq, ağdan bir ton sönük). Hər şüa iki üçbucaqdır (açıq və kölgəli yarı), ortada tünd nöqtə.
// Diametr 120 px — vəd sətrinin (72) ~1,7 qatı; vəd sətri də bir pillə böyükdür (60 → 72).
// Koordinator (2026-11-29, ilk kadr): ara şüalar qısa və boz-mavi idi, tünd fonda seçilmirdi — kompas 4 guşəli ulduz kimi oxunurdu.
// İndi ara şüa əsasın 63%-i (38 px), açıq rəngdə (ağdan bir ton sönük), arxada nazik halqa (r 40) — səkkizi də telefon miqyasında görünür.
const KOMPAS = { uzun: 60, qisa: 38, enUzun: 13, enQisa: 10, kenar: 22, olcu: 72, halqa: 40,
  reng: { esas: ["FFFFFF", "B9C3D0"], simal: [COLOR.orange, "B86F00"], ara: ["E4E9F0", "A3AFBF"], halqa: "D8DEE7" } };
KOMPAS.bosluq = 2 * (KOMPAS.uzun + KOMPAS.kenar);
// Şüalar: əvvəl ara (altda), sonra əsas; hər şüanın ucu, eni və iki yarısı (ASS çəkiliş əmri, mütləq koordinatla).
function kompasGulu(cx, cy) {
  const f = v => Math.round(v * 10) / 10;
  return [45, 135, 225, 315, 0, 90, 180, 270].map(bucaq => {
    const esas = bucaq % 90 === 0, L = esas ? KOMPAS.uzun : KOMPAS.qisa, w = esas ? KOMPAS.enUzun : KOMPAS.enQisa, t = bucaq * Math.PI / 180;
    const tip = [f(cx + L * Math.sin(t)), f(cy - L * Math.cos(t))];
    const p = [f(cx + w * Math.cos(t)), f(cy + w * Math.sin(t))], q = [f(cx - w * Math.cos(t)), f(cy - w * Math.sin(t))];
    return { bucaq, esas, uzun: L, tip, yarilar: [`m ${cx} ${cy} l ${tip.join(" ")} ${p.join(" ")}`, `m ${cx} ${cy} l ${tip.join(" ")} ${q.join(" ")}`] };
  });
}
function kompasli(ved, size = KOMPAS.olcu, weight = "medium") {
  const m = /(?<![\p{L}\p{N}])8(?= )/u.exec(ved);
  if (!m) return null;
  const pre = ved.slice(0, m.index + 1), post = ved.slice(m.index + 1).trim(), gap = KOMPAS.bosluq;
  const wPre = textWidth(pre, size, weight), total = wPre + gap + textWidth(post, size, weight);
  const cx = Math.round(540 - total / 2 + wPre + gap / 2);
  return { pre: assText(pre), post: assText(post), cx, sol: cx - gap / 2, sag: cx + gap / 2 };
}
function kompas(dlg, out, D, cx, cy) {
  const g = kompasGulu(cx, cy), R = KOMPAS.reng, r0 = KOMPAS.halqa;
  // Nazik halqa şüaların altında (yalnız kontur): kompas kimi oxunsun.
  dlg(3, out, D, "Outro", `{\\an7\\pos(${cx - r0},${cy - r0})\\fad(300,0)\\bord2.5\\shad0\\3c${assColor(R.halqa)}\\1a&HFF&\\p1}${circle(r0)}{\\p0}`);
  const qrup = [[g.filter(r => !r.esas), R.ara], [g.filter(r => r.esas && r.bucaq !== 0), R.esas], [g.filter(r => r.bucaq === 0), R.simal]];
  for (const [rays, cols] of qrup) cols.forEach((c, i) => dlg(3, out, D, "Outro",
    `{\\an7\\pos(0,0)\\fad(300,0)\\bord0\\shad0\\1c${assColor(c)}\\p1}${rays.map(r => r.yarilar[i]).join(" ")}{\\p0}`));
  dlg(3, out, D, "Outro", `{\\an7\\pos(${cx - 5},${cy - 5})\\fad(300,0)\\bord0\\shad0\\1c${assColor(COLOR.bg)}\\p1}${circle(5)}{\\p0}`);
}
function subOutro(dlg, out, D, y, tur, alt) {
  const kv = kompasli(abune(tur).ved), fs = `\\fs${KOMPAS.olcu}`;
  if (!kv) dlg(3, out, D, "Outro", `{\\pos(540,${y - 170})\\fad(300,0)${fs}\\1c${assColor(COLOR.white)}}${assText(abune(tur).ved)}`);
  else {
    dlg(3, out, D, "Outro", `{\\an6\\pos(${kv.sol},${y - 170})\\fad(300,0)${fs}\\1c${assColor(COLOR.white)}}${kv.pre}`);
    kompas(dlg, out, D, kv.cx, y - 170);
    dlg(3, out, D, "Outro", `{\\an4\\pos(${kv.sag},${y - 170})\\fad(300,0)${fs}\\1c${assColor(COLOR.white)}}${kv.post}`);
  }
  dlg(3, out, D, "Outro", `{\\pos(540,${y})\\fad(300,0)\\fs50\\1c${assColor(COLOR.orange)}}${wrap(subText(), 50, "medium", TEXT_W).map(assText).join("\\N")}`);
  dlg(3, out, D, "Outro", `{\\pos(540,${y + 170})\\fad(300,0)\\fs48}${alt}`);
}

// Videonun içində abunə çağırışı (koordinator, 2026-12-01; ölçü ig-artim.cjs: Reels əhatəsindən profilə ~0,2% keçir, çox tamaşaçı
// sonluq kartına çatmır). Kiçik ağ «+ Abunə ol» kapsulu loqo sətrində sağda (tünd kartda — yuxarı zolaqda sağda): 2-ci saniyədə və
// videonun ortasında, hər dəfə CAGIRIS.dur saniyə, yaylı böyüyüb oturur. Başlığı və altyazını örtmür, Instagram-ın sağ düymələrinin
// ölçülmüş zonasından (PLATFORMA.instagram.sag: x ≥ 925, y ≥ 1155) solda və 4:5 lent kəsiyinin (y 285–1635) içindədir. Sonluq kartı qalır.
// A/B (koordinator: «videoların yarısında çağırış, yarısında yox»): Reels-in öz statistikasında izləmə və profil ziyarəti yoxdur (Meta #100),
// göstərici hesabın gündəlik profil baxışı / əhatəsidir — ona görə qol Instagram günüdür (Sakit okean): cüt gün çağırışlı, tək gün
// çağırışsız (cagirisQolu; ig-artim.cjs eyni qaydanı oxuyur). VIDEO_CAGIRIS=1/0 hər gün üçün açır/söndürür.
const CAGIRIS = { at: 2, dur: 2.6, fs: 30, h: 54, padX: 22, ara: 16, minAra: 3 };
const igGunu = ms => Math.round(Date.parse(new Intl.DateTimeFormat("en-CA", { timeZone: "America/Los_Angeles" }).format(new Date(ms))) / 86400e3);
function cagirisQolu(now = Date.now(), env = process.env) {
  if (env.VIDEO_CAGIRIS === "1") return true;
  if (env.VIDEO_CAGIRIS === "0") return false;
  return igGunu(now) % 2 === 0;
}
// Çağırışın anları: 2-ci saniyə və ortası (sonluqdan ən azı 1 s əvvəl bitir; qısa videoda yalnız biri və ya heç biri).
function cagirisAnlari(out) {
  const c = CAGIRIS, list = [];
  if (c.at + c.dur <= out - 1) list.push(c.at);
  const orta = Math.max(c.at + c.dur + c.minAra, out / 2 - c.dur / 2);
  if (list.length && orta + c.dur <= out - 1) list.push(Math.round(orta * 100) / 100);
  return list;
}
// Yuvarlaq kənarlı kapsul (ASS çəkilişi), en w, hündürlük h.
function kapsul(w, h) {
  const r = h / 2, k = Math.round(0.5523 * r * 10) / 10;
  return `m ${r} 0 l ${w - r} 0 b ${w - r + k} 0 ${w} ${r - k} ${w} ${r} b ${w} ${r + k} ${w - r + k} ${h} ${w - r} ${h} l ${r} ${h} `
    + `b ${r - k} ${h} 0 ${r + k} 0 ${r} b 0 ${r - k} ${r - k} 0 ${r} 0`;
}
const cagirisMetni = () => dil().video.abune_qisa;
const cagirisEni = () => Math.round(textWidth(cagirisMetni(), CAGIRIS.fs, "black")) + 2 * CAGIRIS.padX;
// sag: kapsulun sağ kənarı, cy: ortasının y-i. Mətnin başındakı «+» narıncıdır.
function abuneCagiris(dlg, out, sag, cy) {
  const c = CAGIRIS, w = cagirisEni(), cx = Math.round(sag - w / 2), m = cagirisMetni();
  const art = /^\+\s*/.test(m) ? `{\\1c${assColor(COLOR.orange)}}+ {\\1c${assColor(COLOR.bg)}}${assText(m.replace(/^\+\s*/, ""))}` : assText(m);
  const yay = "\\fscx40\\fscy40\\t(0,220,\\fscx112\\fscy112)\\t(220,380,\\fscx100\\fscy100)\\fad(120,260)";
  const anlar = cagirisAnlari(out);
  for (const a of anlar) {
    dlg(5, a, a + c.dur, "Shape", `{\\an5\\pos(${cx},${cy})\\p1\\bord0\\shad3\\4c${assColor(COLOR.bar)}\\4a&H80&\\1c${assColor(COLOR.white)}${yay}}${kapsul(w, c.h)}`);
    dlg(6, a, a + c.dur, "Chip", `{\\an5\\pos(${cx},${cy})\\fs${c.fs}\\bord0\\shad0\\1c${assColor(COLOR.bg)}${yay}}${art}`);
  }
  return { cx, cy, w, h: c.h, anlar };
}

// Görüntülü video — aşağı blok (sahib, 2026-11-26: «videolarda yazı və logo Baku WS bənzəri olsun eynisi yox. hazırda videonun üstünü
// örtür»; həmin gün Baku WS-in üç Reels şəkli ilə: «çox sadə edibsən … rənglər, loqo bizə məxsus olsun, lakin format eyni bu
// şəkildəkilər kimi olsun, azca fərqlilik qat»). Görüntü bütün kadrı tutur və yuxarısı açıqdır (brend zolağı yoxdur). Aşağıda görüntü
// tünd göyə keçir, keçidin üstündə blok: loqo və bölmə nişanı, başlıq (dırnaqdakı ifadə və rəqəm narıncı), sözbəsöz altyazı; solda
// yuxarıdan enib dairəvi küncdən sağa dönən narıncı xətt, altında tarix və mənbə. Baku WS-dən fərqi: rəng (onlarda qara və qızılı),
// xəttin üfüqi hissəsi videonun gediş xəttidir (dolur), loqonun yanında bölmə nişanı, sözbəsöz altyazı və səs.
// Blok aşağıdan qurulur (blok()): xəttin üfüqi hissəsi y LF.lineY-də, mənbə sətri onun altında — hamısı y ≈ 1615-ə qədər: lentin 4:5
// kəsiyi y 1635-ə qədərdir, tam ekranda Instagram-ın adı və izahı y ≈ 1650-dən başlayır. Sahib, 2026-11-26 (Baku WS-in Reels şəkli ilə):
// «niyə mən göndərdiyim şəkildəki kimi etmirsən orada yazı 5-7 mm aşağıdan başlayır» — onlarda blok Instagram-ın yazısının düz üstündə
// bitir (videoda y ≈ 1620), bizdə 1480-də bitirdi: xətt 1424 → 1560. Sağda düymə sütununa görə mətn və xətt x ≤ LF.right.
// Sahib, 2026-11-26 (Instagram-da baxandan sonra): «yazı az qala ekranın yarısını tutur. bu çoxdur və görməyə mane olur». Ölçü (həmin
// video): blok kadrın 23%-i idi, tünd keçid isə y 867-dən kadrın sonuna qədər — 55%; mənbə sətrindən aşağısı (~22%) ~95% tünd idi və
// orada heç nə yazılmırdı (şəbəkənin öz yazısının öz kölgəsi var). İndi: loqo 56 → 44, başlıq 68 → 56 (uzunsa 52, 48; ən çox 3
// sətir 48-lə), altyazı 46 → 42, aralar kiçik, mətn x ≤ 880 (düymələrə dəymir); keçid yalnız blokun arxasındadır (fadeEnd-ə qədər).
// Nümunədəki «Avadanlıq ağacları ölçüb budaqlarını təmizlədi» başlığı 88 ölçüdə iki sətrə sığır.
// Altyazısız blok (sahib, 2026-12-06): başlıq xəttə qədər aşağı düşür (headGap), xətt platformaların təhlükəsiz zonasının alt sərhədindədir
// (PLATFORMA.zona.alt − thick). Başlığın ölçüsü BASLIQ-dadır; LF.iri — tam başlığın qısa başlıqdan üstün tutulduğu ən kiçik ölçü.
const LF = { lineY: 1614, lineX: 60, textX: 100, right: 880, thick: 6, corner: 40, logoH: 44, logoGap: 12, headGap: 20, srcGap: 18,
  iri: 88, fade: 120, fadeLayers: 9, fadeEnd: 1784, fadeOut: 14, fadeAlpha: "&HD4&",
  // Sonluqda loqo ortada, böyük (blokdakı loqo onunla birlikdə söner): «8ulduz.az» (şəkil), altında qısa narıncı xətt.
  outroLogoY: 470, outroLogoH: 100 };
const FOOT_W = LF.right - LF.textX;   // blokda mətnin eni (780 = CAPF.w)
const LH = 1.17;                       // Roboto: sətrin hündürlüyü ≈ 1,17 × ölçü (libass)
// Blokun yerləri (başlığın sətir sayına görə): altyazıya həmişə 2 sətirlik yer var — başlıq və loqo videonun ortasında yerindən oynamır.
// Başlığın sətir addımı: iri ölçüdə libass-ın 1,17-si sətirlər arasında boşluq qoyurdu (sahibin işarələdiyi yer) — sətirlər ayrıca yazılır.
// 9:16 nümunəsinin sabit yeri. Şaquli xətt 1,85%, mətn 5,56%,
// loqo 72,5%, gediş xətti 84%. Mənbəyə görə dəyişən yalnız görüntü sahəsidir.
const SABIT = Object.freeze({ lineX:20, textX:60, right:908, logoY:1392 });
const TERCUME = Object.freeze({ size:60, w:SABIT.right - SABIT.textX - 36, lines:2, outline:2.5 });
const TERCUME_ALT = SABIT.logoY - 44;
const TERCUME_UST = TERCUME_ALT - TERCUME.lines * 64 - 24;
function sabitBasliq(title) {
  const en = SABIT.right - SABIT.textX - 24;
  for (const size of [68,64,60,56,52,48,44]) {
    const uzunluq = s => textWidth(s,size,"black");
    const lines = wrap(title,size,"black",en);
    if (!lines.length || lines.length > 2 || lines.some(s => uzunluq(s) > en)) continue;
    // İkinci sətrə tək söz düşməsin deyə sətirlərin enini tarazla.
    if (lines.length === 2) {
      const sozler = lines[0].split(" ");
      while (sozler.length > 1) {
        const alt = sozler.pop() + " " + lines[1];
        if (uzunluq(alt) >= uzunluq(lines[0])) break;
        lines[0] = sozler.join(" ");
        lines[1] = alt;
      }
    }
    return {size,lines};
  }
  const qisa = basliqQisalt(title);
  return qisa && qisa !== title ? sabitBasliq(qisa) : null;
}
const HEAD_LH = 1.04;
const headStep = p => Math.round(p.head.size * HEAD_LH);
// Platformaların örtük zonaları (kadr pikseli, 1080×1920). Instagram — sahibin ekran şəklindən ölçü (2026-11-29); qalanları rəsmi deyil:
// dörd platformanın rəsmi rəqəmi yalnız reklam üçündür (Meta Reels: üst 14%, alt 35%, yanlar 6%; TikTok və Shorts oxşar) — adi post üçün
// yoxdur. YouTube/TikTok işləri 2026-11-27-dən bu videonu almır (iş «skipped»); açılanda onların zonası ölçülməlidir.
// Təhlükəsiz zona (sahib, 2026-12-06 — Paris reeli: Instagram-ın hesab adı və mətni y ≈ 1440–1635-dəki altyazının üstünə minmişdi, yəni
// uzun post mətnində örtük 2026-11-29-da ölçülən 1697-dən xeyli yuxarı qalxır). Adi post üçün rəsmi rəqəm yoxdur; reklam şablonları:
//   Meta Reels (Instagram, Facebook): mərkəz zona 1010×1280, altdan 420 px (Ignite Social Media, Meta-nın Reels təlimatına istinadla) —
//     daha sərt reklam variantı alt 35% (672 px; socialync.io, «Facebook Reels safe zones»);
//   TikTok In-Feed: sağda düymə sütunu ~180 px (y 840-dan aşağı), alt 660 px reklam üçün (socialync.io, TikTok-un zip şablonları);
//   YouTube Shorts: sağ 192 px, alt 672 px (Google-un vertical video şablonu, services.google.com/fh/files/misc/universalsafezones-youtube.pdf).
// Blok 120 px aşağı çəkildi. Xətt 4:5 kəsiyindən 15 px, hesab sətrindən 77 px yuxarıda bitir.
const PLATFORMA = {
  zona: { alt: 1620, sag: 880, olcu: "Meta Reels: altdan 300 px; sağ: TikTok ~180 px (socialync.io), Shorts 192 px (Google şablonu)" },
  instagram: { alt: 1697, sag: { x: 925, y: 1155 }, yan: 44, olcu: "sahibin ekran şəkli, 2026-11-29 (qısa post mətni ilə)" },
  lent45: { alt: 1635, olcu: "Instagram lentində Reels 4:5 kəsiklə (y 285–1635)" },
  reklam: { ust: 269, alt: 1248, yan: 65, olcu: "Meta Reels reklam təlimatı (14/35/6%) — adi post üçün deyil, müqayisə üçün" },
};
// Mənbə sətri (sahib, 2026-11-29: «heç harda saxlama»): standartda yoxdur; VIDEO_MENBE=1 kadrda və paylaşım mətnində qaytarır.
const menbeAcik = (env = process.env) => env.VIDEO_MENBE === "1";
function blok(p) {
  const lineY = LF.lineY - (p.menbe ? LF.srcGap + 46 + (p.film ? (p.film.lines.length - 1) * FILM_LH : 0) : 0);   // kino: istinadın ikinci sətri də   // mənbə sətri qayıdanda xətt qalxır: sətir təhlükəsiz zonada (≤ PLATFORMA.zona.alt) qalsın
  // Altyazı yoxdur (sahib, 2026-12-06): başlığın altı xəttin LF.headGap üstündədir.
  const headBottom = lineY - LF.headGap;
  const y = headBottom - ((p.head.lines.length - 1) * headStep(p) + Math.round(p.head.size * LH));
  const logoY = p.sabitBlok?.logoY ?? (y - LF.logoGap - LF.logoH);
  // V2: bir və iki sətirli başlıq eyni loqo ilə gediş xəttinin arasında mərkəzləşir.
  const headTop = p.sabitBlok ? Math.round((logoY + LF.logoH + LF.logoGap + y) / 2) : y;
  return { lineY, headTop, headBottom, logoY, lineTop: logoY - 8, fadeTop: p.tamNitq?.top ?? (p.tercumeVaxt ? TERCUME_ALT + 24 : logoY - LF.fade) };
}
// Sonluğun loqosu: «8ulduz.az» şəkli (ffmpeg) ekranın ortasında.
function outroLogo() {
  const h = LF.outroLogoH, lw = Math.round(LOGO.w * h / LOGO.h);
  const x = Math.round((W - lw) / 2);
  return { x, y: LF.outroLogoY, h, lw };
}
// Dairəvi küncü olan «L» xətt (ASS forması, qalınlıq t, künc radiusu r): (x, y1)-dən aşağı (x, y2)-yə, oradan sağa (x2, y2)-yə.
function kuncXett(x, y1, y2, x2, t = LF.thick, r = LF.corner) {
  const k = 0.5523, q = r - t, f = v => Math.round(v * 10) / 10;
  return `m ${x} ${y1} l ${x} ${y2 - r} b ${x} ${f(y2 - r + k * r)} ${f(x + r - k * r)} ${y2} ${x + r} ${y2} l ${x2} ${y2} ${x2} ${y2 - t} ${x + r} ${y2 - t} `
    + `b ${f(x + r - k * q)} ${y2 - t} ${x + t} ${f(y2 - r + k * q)} ${x + t} ${y2 - r} l ${x + t} ${y1}`;
}
// Başlığın vurğusu: dırnaq içindəki ifadə («…», "…", “…”) və rəqəm (yanındakı sözlə: «600 hektar», «5 kəndin») narıncı, qalanı ağ.
function vurgu(lines, on = assColor(COLOR.orange), off = assColor(COLOR.white)) {
  const text = lines.join(" "), lit = new Array(text.length).fill(false), PAIR = { "«": "»", "“": "”", "„": "“", "\"": "\"" };
  for (let i = 0, close = null; i < text.length; i++) {
    if (close) { lit[i] = true; if (text[i] === close) close = null; continue; }
    if (PAIR[text[i]] && text.indexOf(PAIR[text[i]], i + 1) > i) { close = PAIR[text[i]]; lit[i] = true; }
  }
  for (const m of text.matchAll(/(?<![\p{L}\p{N}])\d[\d.,]*(?:\s*%|\s+\p{L}+)?/gu)) for (let i = m.index; i < m.index + m[0].length; i++) lit[i] = true;
  const esc = ch => (ch === "\\" ? "/" : ch === "{" ? "(" : ch === "}" ? ")" : ch);
  let k = 0;
  return lines.map(line => {
    let out = "", cur = false;
    for (const ch of line) { const v = lit[k++]; if (v !== cur) { out += `{\\1c${v ? on : off}}`; cur = v; } out += esc(ch); }
    k++;   // sətirlər arasındakı boşluq
    return out;
  });
}
// Kino istinadı (xeber.json film_kredit: «Film: "Ad" (il), rejissor …») → iki sətir: film və il; rejissor.
// Sətir blokun enindən (FOOT_W) genişdirsə şrift 30-dan 24-ə qədər kiçilir. Yoxdursa null.
const FILM_FS = [30, 28, 26, 24], FILM_LH = 38;
const kinoMu = a => a?.kind === "kino" || a?.tur === "kino";
function kinoAdi(a) {
  const f = a?.film || {};
  if (!f.ad) return "";
  return `${clean(f.ad)}${f.il ? ` (${f.il})` : ""}`;
}
function filmSetirleri(a) {
  const k = clean(a?.film_kredit || "");
  if (!k) return null;
  const i = k.indexOf(", rejissor"), lines = i > 0 ? [k.slice(0, i), k.slice(i + 2)] : [k];
  const fs = FILM_FS.find(z => lines.every(t => textWidth(t, z, "medium") <= FOOT_W)) || FILM_FS.at(-1);
  return { lines, fs };
}
// Görüntülü videonun yazıları (ass): keçid, xətt, blok, altyazı, sonluq.
function assFootage(p, tl, dlg) {
  const D = tl.duration, out = tl.outro[0], b = blok(p), white = assColor(COLOR.white), lit = assColor(COLOR.orange);
  const { lineX, textX:x, right } = p.sabitBlok || LF;
  const ms = x => Math.max(0, Math.round(x * 1000)), fade = p.sabitBlok ? "" : `\\fad(250,300)`;
  // Keçid: tünd göyün bir-birinin üstünə düşən yumşaq qatları (hər biri ~17%) yalnız blokun arxasında. Qatlar loqodan LF.fade
  // yuxarıda başlayır və başlığa qədər bir-bir qoşulur (loqoda ~67%, başlıq və altyazıda ~81%), mənbə sətrindən sonra bir-bir bitir
  // (LF.fadeEnd-də heç biri qalmır): ondan aşağı video açıqdır. Açıq görüntüdə də blok oxunur.
  const n = LF.fadeLayers, rise = (b.headTop - b.fadeTop) / (n - 1);
  const limit = p.tamNitq?.y != null ? `\\clip(0,${b.fadeTop},${W},${p.tamNitq.bottom})` : "";
  for (let i = 0; i < n; i++) {
    const y = Math.round(b.fadeTop + i * rise), end = Math.min(p.tamNitq?.bottom ?? H, LF.fadeEnd - i * LF.fadeOut);
    dlg(0, 0, D, "Shape", `{\\an7\\pos(0,${y})\\p1\\bord0\\shad0\\blur24${limit}\\1c${assColor(COLOR.bg)}\\1a${LF.fadeAlpha}}${rect(W, end - y)}`);
  }
  // Sonluq: bütün ekran tündləşir; ortada böyük loqo (şəkli ffmpeg-dədir, outroLogo), altında qısa narıncı xətt
  // (blokun künc xəttinin davamı); sonra vəd, ipucu, sayt.
  dlg(1, out, D, "Shape", `{\\an7\\pos(0,0)\\p1\\bord0\\shad0\\1c${assColor(COLOR.bg)}\\1a&H18&\\fad(300,0)}${rect(W, H)}`);
  const ol = outroLogo();
  dlg(3, out, D, "Brand", `{\\an1\\pos(${ol.x},${ol.y + ol.h})\\fs${ol.h}}${BRAND_ASS}`);
  dlg(3, out, D, "Shape", `{\\an7\\pos(${(W - 120) / 2},${ol.y + ol.h + 44})\\p1\\bord0\\shad0\\1c${lit}\\fad(300,0)}${rect(120, LF.thick)}`);
  // Künc xətti: oynanmamış hissə ağın 30%-i (iz), oynanmış hissə sarı dolur. Şaquli hissə və künc başdan sarıdır
  // (kəsim x=106-dan başlayır), üfüqi hissə video boyu sağa dolur. Nöqtə dolmanın ucundadır.
  const y2 = LF.lineY;
  const L2 = kuncXett(lineX, b.lineTop, y2, right), full = lineX + LF.corner + LF.thick;
  dlg(2, 0, out + 0.3, "Shape", `{\\an7\\pos(0,0)\\p1\\bord0\\shad0\\1c${white}\\1a&HB2&${fade}}${L2}`);
  dlg(2, 0, out + 0.3, "Shape", `{\\an7\\pos(0,0)\\p1\\bord0\\shad0\\1c${lit}\\clip(0,0,${full},${H})\\t(0,${ms(out)},\\clip(0,0,${right},${H}))${fade}}${L2}`);
  // Sarı nöqtə xəttin dolan ucunda gedir (qalınlıq 6, nöqtənin mərkəzi xəttin ortasındadır, başlığa dəymir).
  const knobY = Math.round((y2 - LF.thick / 2) * 10) / 10;
  dlg(2, 0, out + 0.3, "Shape", `{\\an5\\move(${full},${knobY},${right},${knobY},0,${ms(out)})\\p1\\bord0\\shad0\\1c${lit}${fade}}${circle(8)}`);
  // Loqo şəkli («8ulduz.az») ffmpeg-də (logoAt) b.logoY-dədir; sonra bölmə nişanı (44 px loqo — nişan 28; qutusu loqodan LOGO_ARA aralı,
  // qutunun kənarı \bord8 — yazıdan 8 px).
  const lw = Math.round(LOGO.w * LF.logoH / LOGO.h);
  dlg(3, 0, out + 0.3, "Brand", `{\\an1\\pos(${x},${b.logoY + LF.logoH})\\fs${LF.logoH}}${BRAND_ASS}`);
  if (p.label) dlg(3, 0, out + 0.3, "Chip", `{\\an4\\pos(${x + lw + LOGO_ARA + 8},${b.logoY + LF.logoH / 2})\\fs28\\bord8${fade}}${assText(p.label)}`);
  // Başlıq: blokun içində, vurğulu; kölgə ilə (açıq görüntüdə də oxunsun).
  // Sətirlər ayrıca (HEAD_LH): libass-ın sətir arası iri ölçüdə boşluq qoyurdu.
  const setirler = p.sabitBlok ? p.head.lines.map(assText) : vurgu(p.head.lines);
  setirler.forEach((ln, i) => {
    const y = b.headTop + i * headStep(p);
    const yer = p.sabitBlok ? `\\pos(${x},${y})\\q2` : `\\move(${x},${y + 20},${x},${y},0,300)\\fad(120,300)`;
    dlg(3, 0, out + 0.3, "Head", `{\\an7${yer}\\shad2\\4c${assColor(COLOR.bar)}\\4a&H60&}${ln}`);
  });
  // Tarix və mənbə: yalnız VIDEO_MENBE=1 olanda (sahib, 2026-11-29: «heç harda saxlama»), xəttin altında, kiçik.
  const sig = (p.menbeSetir || []).find(t => textWidth(t, 30, "medium") <= FOOT_W) || (p.menbeSetir || []).at(-1) || "";
  const alt = p.menbe ? assText(sig) : "";
  if (p.film) p.film.lines.forEach((t, i) => dlg(3, 0, out + 0.3, "Small", `{\\an7\\pos(${x},${b.lineY + LF.srcGap + i * FILM_LH})\\fs${p.film.fs}${fade}}${assText(t)}`));
  else if (alt) dlg(3, 0, out + 0.3, "Small", `{\\an7\\pos(${x},${b.lineY + LF.srcGap})\\fs30${fade}}${alt}`);
  if (tl.tercume) tl.chunks.forEach((c,i) => {
    const text = wrap(c.text, TERCUME.size, "black", TERCUME.w).map(assText).join("\\N");
    const x = (SABIT.textX + SABIT.right) / 2;
    dlg(4, c.at[0], altyaziSonu(tl,i,out), "Cap", "{\\an2\\pos(" + x + "," + TERCUME_ALT + ")\\q2}" + text);
  });
  // Abunə çağırışı: loqo sətrində sağda; bölmə nişanı ilə toqquşsa loqo sətrinin üstündə.
  if (p.cagiris && !p.kino) {
    const chipSon = x + lw + (p.label ? LOGO_ARA + 16 + textWidth(p.label, 28, "black") : 0);
    const yanda = chipSon + CAGIRIS.ara <= LF.right - cagirisEni();
    abuneCagiris(dlg, out, LF.right, yanda ? b.logoY + LF.logoH / 2 : b.logoY - CAGIRIS.ara - CAGIRIS.h / 2);
  }
  if (!p.kino) subOutro(dlg, out, D, L.outroY, p.tur, `${assText(dil().video.etrafli)} {\\1c${lit}}8ulduz{\\1c${white}}.az`);   // kino: ekranda yalnız filmin adı (sahib, 2026-12-08)
}

// Görüntüsüz video (klip tapılmayanda): tünd göy fon, yuxarıda brend zolağı və gediş xətti, bölmə, başlıq, qutuda altyazı, mənbə.
function assTund(p, tl, dlg) {
  const D = tl.duration, out = tl.outro[0];
  // Fon: tünd göy üstündə yavaş hərəkət edən iki yumşaq işıq (videonun canlı görünməsi üçün; şəkil deyil, forma).
  dlg(0, 0, D, "Shape", `{\\an5\\move(180,640,280,760)\\p1\\bord0\\shad0\\1c${assColor(COLOR.blue)}\\1a&HA8&\\blur90}${circle(520)}`);
  dlg(0, 0, D, "Shape", `{\\an5\\move(960,1560,880,1460)\\p1\\bord0\\shad0\\1c${assColor(COLOR.blue2)}\\1a&HDC&\\blur90}${circle(440)}`);
  // Yuxarı zolaq: başdan sona. Loqo şəkli («8ulduz.az») ffmpeg-də bu zolağın üstünə qoyulur.
  dlg(1, 0, D, "Shape", `{\\an7\\pos(0,${L.barY})\\p1\\bord0\\shad0\\1c${assColor(COLOR.bar)}}${rect(W, L.barH)}`);
  dlg(2, 0, D, "Brand", `{\\an1\\pos(${logoX()},${logoY() + L.logoH})\\fs${L.logoH}}${BRAND_ASS}`);
  // Gediş xətti: videonun nə qədəri qalıb (xəbər Reels-lərində adət).
  const py = L.barY + L.barH;
  dlg(2, 0, D, "Shape", `{\\an7\\pos(0,${py})\\p1\\bord0\\shad0\\1c${assColor(COLOR.orange)}\\clip(0,${py},1,${py + 8})\\t(0,${Math.round(D * 1000)},\\clip(0,${py},${W},${py + 8}))}${rect(W, 8)}`);
  // Bölmə, vaxt, başlıq, mənbə: sonluğa qədər.
  const fade = `\\fad(250,300)`;
  if (p.label) dlg(3, 0, out + 0.3, "Chip", `{\\an4\\pos(${X0 + 12},${L.chipY + 30})${fade}}${assText(p.label)}`);
  if (p.when) dlg(3, 0, out + 0.3, "When", `{\\an4\\pos(${Math.round(X0 + (p.label ? textWidth(p.label, 40, "black") + 64 : 12))},${L.chipY + 30})${fade}}${assText(p.when)}`);
  // Xəbər kartının başlığı (sahibin tövsiyəsi, 2026-11-29: «qısa, diqqətçəkən başlıqlı xəbər kartları»): ilk 0,35 s-də yerinə oturur
  // və bir az böyükdən normala enir; dırnaqdakı ifadə və rəqəm narıncı (vurgu) — görüntülü videonun başlığı kimi.
  dlg(3, 0, out + 0.3, "Head", `{\\an7\\move(${X0},${L.headY + 24},${X0},${L.headY},0,300)\\fad(120,300)\\fscx108\\fscy108\\t(0,350,\\fscx100\\fscy100)}${vurgu(p.head.lines).join("\\N")}`);
  // Mənbə sətri yalnız VIDEO_MENBE=1 olanda (sahib, 2026-11-29: «heç harda saxlama»).
  if (p.menbe && p.source) dlg(3, 0, out + 0.3, "Small", `{\\an7\\pos(${X0},${L.srcY})${fade}}${assText(p.source)}`);
  // Altyazı yoxdur (sahib, 2026-12-06: «altyazı ümumiyyətlə olmasın»): mətn yalnız oxunur.
  const white = assColor(COLOR.white), lit = assColor(COLOR.orange);
  // Abunə çağırışı: yuxarı zolaqda sağda (loqo solda).
  if (p.cagiris) abuneCagiris(dlg, out, W - X0, L.barY + L.barH / 2);
  // Sonluq: vəd, abunə ipucu, altında sayt.
  subOutro(dlg, out, D, L.outroY, p.tur, `${assText(dil().video.etrafli)} {\\1c${lit}}8ulduz{\\1c${white}}.az`);
}

function ass(p, tl) {
  // Nişan hər növdə eynidir (sahib, 2026-12-14): «XƏBƏR» və rubrika adları növbələşmir.
  p = { ...p, label: "saytına baxın" };
  const D = tl.duration, end = assTime(D), out = tl.outro[0];
  const sc = hex => `&H00${assColor(hex).slice(2, 8)}`;   // üslubda rəng: &HAABBGGRR
  const st = (name, size, color, bold, extra = {}) => {
    const o = { outline: 0, outlineColor: "000000", border: 1, align: 7, ...extra };
    return `Style: ${name},${FONT}${extra.font || ""},${size},${sc(color)},${sc(color)},${sc(o.outlineColor)},${sc("000000")},${bold ? -1 : 0},0,0,0,100,100,0,0,${o.border},${o.outline},0,${o.align},${X0},${X0},0,1`;
  };
  const styles = [
    st("Shape", 10, COLOR.white, false),
    st("Brand", 96, COLOR.white, true, { font: " Black" }),
    st("Chip", 40, COLOR.bg, true, { font: " Black", border: 3, outline: 12, outlineColor: COLOR.orange }),
    st("When", 40, COLOR.gray, false),
    st("Head", p.head.size, COLOR.white, true, { font: " Black" }),
    st("Small", 36, COLOR.gray, false),
    st("Outro", 60, COLOR.gray, false, { font: " Medium", align: 5 }),
  ];
  if (tl.tercume) styles.push(st("Cap", TERCUME.size, COLOR.white, true, { font:" Black", outline:TERCUME.outline, align:2 }));
  const ev = [];
  const dlg = (layer, from, to, style, text) => ev.push(`Dialogue: ${layer},${assTime(from)},${assTime(to)},${style},,0,0,0,,${text}`);
  if (p.footage) assFootage(p, tl, dlg); else assTund(p, tl, dlg);
  return ["[Script Info]", "ScriptType: v4.00+", `PlayResX: ${W}`, `PlayResY: ${H}`, "WrapStyle: 0", "ScaledBorderAndShadow: yes", "YCbCr Matrix: TV.709", "",
    "[V4+ Styles]",
    "Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding",
    ...styles, "", "[Events]", "Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text", ...ev, ""].join("\n");
}
// Loqo (sahib, 2026-11-30: «kiçik yaxşıdır»): assets/logo-kicik.png, 1028×212 — «8» emblemi + «ulduz» sarı + «.az» ağ, Roboto Black,
// kiçik hərflə (qurulur: .github/scripts/loqo_kicik.py). Əvvəl assets/logo.png («8ULDUZ») + ASS-də kiçik «.az» idi — qarışıq «8ULDUZ.az».
const LOGO = { file: "assets/logo-kicik.png", w: 1028, h: 212 };
const LOGO_ARA = 20;   // loqo ilə bölmə nişanının qutusu arası (px)
// Son qapı (video-ortuk.cjs tutusdur) bizim yazıları montajın ASS-indən götürür. Loqo şəkildir, ona görə ASS-də onun yerində və
// vaxtında görünməz (\alpha&HFF&) «8ulduz.az» sətri qalır: kadrda oxunan loqo bizim sayılır, ekranda heç nə çəkilmir.
const BRAND_ASS = "{\\alpha&HFF&}8ulduz.az";
const logoX = () => X0;
const logoY = () => L.barY + Math.round((L.barH - L.logoH) / 2);
const logoW = () => Math.round(LOGO.w * L.logoH / LOGO.h);

// ffmpeg arqumentləri. Yazılar RGB-də çəkilir (narıncı-göy kənarları yuv420-də yayılmasın), sonda yuv420p.
// Kadr planı (sahib, 2026-11-23: «tam professional kimi işlə»): kəsim danışığın sərhədindədir — başlıq (səssiz) və birinci altyazı bir kadr, sonra hər
// altyazı hissəsi bir kadr, sonluq sonuncunun davamı. Xəbər montajında kadr 3–6 s-dir; əvvəl 45 s-lik videoda 5 kadr (~9 s) idi.
// SHOT_MIN-dən qısa hissə qonşusuna birləşir, SHOT_MAX-dan uzunu bərabər bölünür. Kliplər sıra ilə gedir (Gemini-nin ifadələri
// diktor mətninin cümlə sırasındadır): çatmasa təkrarlanır, təkrarda klipin işlənməmiş yerindən (ss) — eyni kadr iki dəfə görünməsin.
// Klip: fayl yolu və ya { file, w, h, dur }. Hər klip kadrı tam doldurur (sahib, 2026-11-24: «bu videoların hündürlüyünü tam ölçüdə
// etsək daha baxımlı olar. üstündə yazılar olsa da video tam kart boyu olmalıdır»). Əvvəl (2026-11-22) üfüqi klip tam enində ortada,
// arxada bulanıq nüsxəsi ilə idi, çünki ortadan kəsəndə mövzu düşürdü (sarayın yerinə göy) və 1080p klip 1,8 dəfə böyüyüb bulanıqlaşırdı.
// İndi ikisi də başqa yolla həll olunur: kəsim ortadan yox, kadrın hərəkət və detal olan yerindəndir (focusX, hər kadr üçün ayrıca —
// «auto-reframe»), üfüqi klipin isə ən böyük nüsxəsi (4K) yüklənir (video-ssenari.cjs). Ölçü bilinməsə və ya ffmpeg ölçə bilməsə — ortadan.
const SHOT_MIN = 2.6, SHOT_MAX = 6.5, KLIP_SAQULI = 0.8;
const r2 = x => Math.round(x * 100) / 100;
function shotBounds(tl) {
  const D = tl.klipSon > 0 ? tl.klipSon : tl.duration, b = [0];
  for (const c of tl.chunks || []) if (c.at[0] > b[b.length - 1] + 0.01 && c.at[0] < D - 0.01) b.push(c.at[0]);
  b.push(D);
  let seg = b.slice(1).map((e, i) => [b[i], e]);
  // Qısa hissə: əvvəlkinə (birincidirsə növbətiyə) birləşir.
  for (let i = 0; i < seg.length && seg.length > 1;) {
    if (seg[i][1] - seg[i][0] >= SHOT_MIN) { i++; continue; }
    if (i > 0) { seg[i - 1][1] = seg[i][1]; seg.splice(i, 1); } else { seg[1][0] = seg[0][0]; seg.splice(0, 1); }
  }
  // Uzun hissə: bərabər bölünür (altyazısız fasilə, sonluq).
  seg = seg.flatMap(([s, e]) => { const n = Math.ceil((e - s) / SHOT_MAX - 1e-9); return Array.from({ length: n }, (_, k) => [s + (e - s) * k / n, s + (e - s) * (k + 1) / n]); });
  return seg;
}
function shotPlan(clips, tl) {
  const list = clips.map(c => (typeof c === "string" ? { file: c } : c));
  if (!list.length) return [];
  // Hadisə klipi (timeline klipPlani): kadrlar klipin göstərilən hissəsindədir (klipBas-dan başlayır), sonluq ffmpegArgs-da donmuş kadrdır.
  const seg = shotBounds(tl), used = list.map(() => (tl.klipSon > 0 ? tl.klipBas || 0 : 0)), D = tl.klipSon > 0 ? tl.klipSon : tl.duration;
  let t = 0;
  return seg.map(([s, e], k) => {
    const d = k === seg.length - 1 ? r2(D - t) : r2(e - s);
    t = r2(t + d);
    const i = k % list.length, c = list[i];
    // Təkrarda klipin işlənməmiş yerindən; uzunluğu bilinmirsə və ya qalan yer çatmırsa — əvvəldən (-stream_loop dövrə vurur).
    const ss = c.dur > 0 && used[i] + d <= c.dur - 0.2 ? r2(used[i]) : 0;
    used[i] = ss + d;
    return { ...c, d, ss };
  });
}
// Şaquli klip yalnız 9:16-ya yaxın olanda (koordinator, 2026-12-02; iş 46874390825 — 480×600 (4:5) klip «şaquli» sayıldı, 9:16-ya
// doldurulanda enin ~30%-i kəsildi, gəminin kənarları kadrdan çıxdı): w/h ≤ KLIP_SAQULI_HEDD — kadrı doldurur (kəsim ən çox ~6%); 4:5, 3:4,
// kvadrat və üfüqi klip çərçivə qaydasına düşür (cerceve: tam en, kəsim yalnız üz sığanda). Şəkillərin hərəkəti KLIP_SAQULI ilə qalır.
const KLIP_SAQULI_HEDD = 0.6;
const fitsWide = c => c.w > 0 && c.h > 0 && c.w / c.h > KLIP_SAQULI_HEDD;

// Ağıllı kəsim (auto-reframe): klipin kiçik boz nüsxəsində (fw×fh, ardıcıl kadrlar) hər sütunun «enerjisi» — iki kadr arasındakı fərq
// (hərəkət) və qonşu nöqtələrin fərqi (detal: bina, adam, yazı; boş göy və divar azdır). 9:16 pəncərə (eni frac) enerjinin ən çox olduğu
// yerə qoyulur; ortaya yüngül üstünlük var (enerji bərabərdirsə kadr ortadan, kəsim kənara sıçramır). Nəticə: pəncərənin ortası, 0…1.
function focusX(buf, fw, fh, frac) {
  const n = Math.floor(buf.length / (fw * fh)), ww = Math.max(1, Math.min(fw, Math.round(fw * frac)));
  if (!(n > 0) || ww >= fw) return 0.5;
  const col = new Float64Array(fw);
  for (let k = 0; k < n; k++) {
    const o = k * fw * fh, p = o - fw * fh;
    for (let y = 0; y < fh; y++) for (let x = 1; x < fw; x++) {
      const i = o + y * fw + x;
      col[x] += 0.5 * Math.abs(buf[i] - buf[i - 1]) + (k ? Math.abs(buf[i] - buf[p + y * fw + x]) : 0);
    }
  }
  let sum = 0, best = -1, at = (fw - ww) >> 1;
  for (let x = 0; x < ww; x++) sum += col[x];
  const total = col.reduce((a, b) => a + b, 0);
  if (!(total > 0)) return 0.5;
  for (let s = 0; s + ww <= fw; s++) {
    if (s) sum += col[s + ww - 1] - col[s - 1];
    const mid = (s + ww / 2) / fw, score = sum * (1 - 0.3 * Math.abs(mid - 0.5));
    if (score > best + 1e-9) { best = score; at = s; }
  }
  return Math.round(((at + ww / 2) / fw) * 1000) / 1000;
}
// Kadrın hissəsini (ss, d) ffmpeg ilə kiçik boz kadrlara çevirib focusX. Alınmasa ortası.
function focusOf(c, opt = {}) {
  if (!fitsWide(c)) return 0.5;
  const fw = 160, fh = Math.max(2, Math.round(fw * c.h / c.w / 2) * 2), frac = (c.h * W / H) / c.w;
  try {
    const r = spawnSync("ffmpeg", ["-v", "error", ...(c.ss > 0 ? ["-ss", c.ss.toFixed(2)] : []), "-t", String(Math.min(c.d || 4, 6)), "-i", c.file,
      "-vf", `${icCrop(c)}fps=4,scale=${fw}:${fh},format=gray`, "-f", "rawvideo", "pipe:1"], { maxBuffer: 32 << 20, timeout: opt.timeout || 60000, cwd: opt.cwd, killSignal: "SIGKILL" });
    return r.status === 0 && r.stdout?.length ? focusX(r.stdout, fw, fh, frac) : 0.5;
  } catch { return 0.5; }
}

// İç zolaq (sahib, 2026-12-06, Instagram ekran şəkli: «bəzi videolar çox kiçik olur. belə olmasın»; iş 47614860755, Çekmeköy — Sabah-ın
// 1920×1080 faylında real görüntü ortada idi (enin ~61%-i), yanlarda onun öz bulanıq nüsxəsi faylın içinə «bişmişdi»; biz faylı bütöv
// tam en verdik, real görüntü 1080×1920 kadrın 662×608-i oldu). Mənbə faylının içindəki zolaq (qara və ya bulanıq) faylın kadrlarında
// tapılır və montajda kəsilir: kadra real görüntünün özü yerləşir (cerceve, tamEnXerite). Kəsim yalnız bu şərtlər birlikdə olanda —
// yoxsa fayl olduğu kimi qalır (səhv kəsim real görüntünü yarıya bölərdi):
//   - sərhəd sabit düz xətdir: klip boyu eyni sütunda (sətirdə) kəskin keçid — zolaq tərəfindəki qonşulardan ≥ ICZ.tepe dəfə güclü
//     (görüntü tərəfindəkilərin yarısından az deyil), sətirlərin ≥ ICZ.xett payında. Ölçü (Çekmeköy, 9 kadr, en 320): sərhəd
//     sütunlarında keçid 11,8 və 46,4, zolaq tərəfində 0,3 və 2; sətirlərin 87%-ində. Çiyin, dirək kimi təbii kənar əyridir, kadr boyu
//     yerini dəyişir və ya sətirlərin azını tutur;
//   - zolaq iki tərəfdədir (sol və sağ və ya üst və alt), hər biri ≥ ICZ.min, eni bir-birinə yaxındır (fərq ≤ ICZ.simmetriya);
//   - zolaqda detal (Laplas — bulanıqda və qarada ~0) ortadakı görüntünün ≤ ICZ.duz payıdır. Ölçü: zolaqlar birlikdə 0,29
//     (sağ zolağın bulanıq nüsxəsində parlaq yolun izi var; gecə kadrı özü də az detallıdır).
const ICZ = { fw: 320, kadr: 24, tepe: 4, tepeMin: 3, duz: 0.6, min: 0.06, simmetriya: 0.04, xett: 0.7, xettMin: 3, icMin: 0.3 };
// Bir ox üzrə: G — qonşu sütunların (sətirlərin) fərqi, Lp — Laplas, hər ikisi kadrlar və o biri ox üzrə orta.
// → real görüntünün aralığı { a, b } (a — ilk real sütun, b — ilk sağ zolaq sütunu) və ya null.
function icEksen(G, Lp, len, ic = ICZ) {
  const med = (lo, hi) => {
    const v = [];
    for (let j = Math.max(1, lo); j <= Math.min(len - 1, hi); j++) v.push(G[j]);
    v.sort((x, y) => x - y);
    return v[v.length >> 1] || 0;
  };
  // zolaqSolda: sol sərhəd (zolaq solda, görüntü sağda); yoxsa sağ sərhəd.
  const tepe = (i, zolaqSolda) => {
    // Sərhəd ilk kəskin keçiddir: zolaq tərəfindəki iki bitişik sütun hamardır (görüntünün içindəki sütun tepe sayılmır).
    const zol = zolaqSolda ? Math.max(G[i - 1] || 0, G[i - 2] || 0) : Math.max(G[i + 1] || 0, G[i + 2] || 0), gor = zolaqSolda ? med(i + 2, i + 8) : med(i - 8, i - 2);
    return G[i] >= Math.max(ic.tepeMin, ic.tepe * zol, 0.5 * gor) ? G[i] : 0;
  };
  const sol = [], sag = [];
  for (let i = Math.ceil(ic.min * len); i <= Math.floor(0.45 * len); i++) { const t = tepe(i, true); if (t) sol.push([i, t]); }
  for (let i = Math.ceil(0.55 * len); i <= Math.floor((1 - ic.min) * len); i++) { const t = tepe(i, false); if (t) sag.push([i, t]); }
  let best = null;
  for (const [a, ta] of sol) for (const [b, tb] of sag) {
    if (Math.abs(a - (len - b)) > ic.simmetriya * len || b - a < ic.icMin * len) continue;
    if (!best || Math.min(ta, tb) > best.tepe) best = { a, b, tepe: Math.min(ta, tb) };
  }
  if (!best) return null;
  const orta = Array.from(Lp).slice(best.a + 2, best.b - 1).sort((x, y) => x - y), ref = orta[orta.length >> 1] || 0;
  let cem = 0, say = 0;
  for (let i = 1; i < best.a - 1; i++) { cem += Lp[i]; say++; }
  for (let i = best.b + 2; i < len - 1; i++) { cem += Lp[i]; say++; }
  const zolaq = say ? cem / say : 0;
  return ref >= 1 && zolaq <= ic.duz * ref ? { ...best, ref, zolaq } : null;
}
// buf: ardıcıl boz kadrlar (fw×fh). → { x0, x1, y0, y1 } (real görüntü, kadrın kəsri) və ya null.
function icZolaqOxu(buf, fw, fh, ic = ICZ) {
  const n = Math.floor(buf.length / (fw * fh));
  if (!(n > 0) || fw < 16 || fh < 16) return null;
  const gX = new Float64Array(fw), gY = new Float64Array(fh), lX = new Float64Array(fw), lY = new Float64Array(fh);
  for (let k = 0; k < n; k++) {
    const o = k * fw * fh;
    for (let y = 1; y < fh - 1; y++) for (let x = 1; x < fw - 1; x++) {
      const i = o + y * fw + x, l = Math.abs(4 * buf[i] - buf[i - 1] - buf[i + 1] - buf[i - fw] - buf[i + fw]);
      gX[x] += Math.abs(buf[i] - buf[i - 1]); gY[y] += Math.abs(buf[i] - buf[i - fw]); lX[x] += l; lY[y] += l;
    }
  }
  for (let x = 0; x < fw; x++) { gX[x] /= n * (fh - 2); lX[x] /= n * (fh - 2); }
  for (let y = 0; y < fh; y++) { gY[y] /= n * (fw - 2); lY[y] /= n * (fw - 2); }
  // Sərhəd düz xəttir: at (və qonşu iki) sütunda/sətirdə keçid ≥ eşik olan sətirlərin/sütunların payı, bütün kadrlarda.
  const xett = (ox, at) => {
    const M = ox === "x" ? fw : fh, L = ox === "x" ? fh : fw;
    let say = 0;
    for (let k = 0; k < n; k++) {
      const o = k * fw * fh;
      for (let j = 0; j < L; j++) {
        let g = 0;
        for (let t = Math.max(1, at - 1); t <= Math.min(M - 1, at + 1); t++) {
          const i = ox === "x" ? o + j * fw + t : o + t * fw + j, p = ox === "x" ? i - 1 : i - fw;
          g = Math.max(g, Math.abs(buf[i] - buf[p]));
        }
        if (g >= ic.xettMin) say++;
      }
    }
    return say / (n * L);
  };
  const yoxla = (ox, G, Lp, len) => {
    const e = icEksen(G, Lp, len, ic);
    if (!e) return null;
    const p = Math.min(xett(ox, e.a), xett(ox, e.b));
    return p >= ic.xett ? { ...e, xett: Math.round(p * 100) / 100 } : null;
  };
  const x = yoxla("x", gX, lX, fw), y = yoxla("y", gY, lY, fh);
  if (!x && !y) return null;
  return { x0: x ? x.a / fw : 0, x1: x ? x.b / fw : 1, y0: y ? y.a / fh : 0, y1: y ? y.b / fh : 1, xett: Math.min(x?.xett ?? 1, y?.xett ?? 1) };
}
// Kəsrdən mənbənin pikselinə: sərhəddən 1 kiçik piksel içəri (zolağın kənarı qalmasın), cüt ölçü (yuv420).
function icPiksel(z, c, fw, fh) {
  const ic = (v0, v1, n, N) => {
    if (v0 <= 0 && v1 >= 1) return [0, N];
    const i0 = Math.round(v0 * n), i1 = Math.round(v1 * n);   // kiçik kadrın sütunu (tam ədəd — kəsrin yuvarlaq xətası olmasın)
    const a = v0 > 0 ? Math.ceil((i0 + 1) * N / n / 2) * 2 : 0, b = v1 < 1 ? Math.floor((i1 - 1) * N / n / 2) * 2 : N;
    return [a, b - a];
  };
  const [x, w] = ic(z.x0, z.x1, fw, c.w), [y, h] = ic(z.y0, z.y1, fh, c.h);
  return w >= 2 && h >= 2 ? { x, y, w, h, W0: c.w, H0: c.h, pay: Math.round(w * h / (c.w * c.h) * 100) } : null;
}
// Mənbə klipində iç zolaq (ffmpeg: klip boyu ən çox ICZ.kadr boz kadr, en ICZ.fw). VIDEO_IC_ZOLAQ=0 — yoxlanmır. Alınmasa null (fayl olduğu kimi).
function icZolaqOf(c, opt = {}) {
  if (!(c?.w > 0 && c?.h > 0) || process.env.VIDEO_IC_ZOLAQ === "0") return null;
  const fw = ICZ.fw, fh = Math.max(16, Math.round(fw * c.h / c.w / 2) * 2), dur = Number(c.dur) || 0;
  const ss = dur > 3 ? 0.5 : 0, fps = dur > 0 ? Math.max(0.2, Math.min(2, ICZ.kadr / Math.max(1, dur - ss))) : 1;
  try {
    const r = (opt.run || spawnSync)("ffmpeg", ["-v", "error", ...(ss ? ["-ss", String(ss)] : []), "-i", c.file, "-vf", `fps=${fps.toFixed(3)},scale=${fw}:${fh},format=gray`,
      "-frames:v", String(ICZ.kadr), "-f", "rawvideo", "pipe:1"], { maxBuffer: 64 << 20, timeout: opt.timeout || 120000, cwd: opt.cwd, killSignal: "SIGKILL" });
    if (r.status !== 0 || !r.stdout?.length) return null;
    const z = icZolaqOxu(r.stdout, fw, fh);
    return z ? { ...icPiksel(z, c, fw, fh), xett: z.xett } : null;
  } catch { return null; }
}
// Mənbə kadrının kəsri ilə verilən qutu (yad örtük, üz) iç zolaq kəsiləndən sonrakı kadrın kəsrinə; kəsilən zolaqdakı qutu düşür.
function icQutu(q, ic) {
  if (!ic) return q;
  const fx = v => (v * ic.W0 - ic.x) / ic.w, fy = v => (v * ic.H0 - ic.y) / ic.h, k = v => Math.min(1, Math.max(0, v));
  const r = { x0: fx(q.x0), x1: fx(q.x1), y0: fy(q.y0), y1: fy(q.y1) };
  if (!(r.x1 > 0 && r.x0 < 1 && r.y1 > 0 && r.y0 < 1)) return null;
  return { ...q, x0: k(r.x0), x1: k(r.x1), y0: k(r.y0), y1: k(r.y1) };
}
const icQutular = (list, ic) => (ic && Array.isArray(list) ? list.map(q => icQutu(q, ic)).filter(Boolean) : list);
// ffmpeg süzgəcinin başı: iç zolaq varsa real görüntü kəsilir (c.w, c.h artıq onun ölçüsüdür).
const icCrop = c => (c?.ic ? `crop=${c.ic.w}:${c.ic.h}:${c.ic.x}:${c.ic.y},` : "");

// Üz kəsilmir (sahib, 2026-12-01: «Dünyanın ən uca qadını videoda insanın üzünün yarısı görünür. Belə video olar?»; iş 46622276694 —
// @bpthaber, 540×540 müsahibə, ağıllı kəsim hərəkətə görə pəncərəni sağa qoydu, danışanın üzü kadrın sol kənarında yarıya bölündü).
// Yad örtük tapması (video-ortuk.cjs; kadr yoxlaması ilə bir sorğuda) üzlərin qutularını artıq verir (xeber.json ortuk.uzler; əlavə
// sorğu yoxdur; qutu bütün kadrlarda üzün tutduğu sahədir — üz kadr boyu yerini dəyişirsə qutu genişdir). Üfüqi/kvadrat klipdə:
//   üzlər 9:16 pəncərəyə (kənardan UZ_KENAR ehtiyatla) sığırsa pəncərə onları tam içinə alır (hərəkətin yeri sığırsa o qalır);
//   sığmırsa (iki nəfər, geniş səhnə, üz yerini dəyişir) kəsilmir — «tam en»: kadr enində ortada, yuxarı/aşağı onun bulanıq nüsxəsi.
// Üzlər bilinmirsə, üz yoxdursa və ya sığmırsa kəsim yoxdur — tam en (cerceve, 2026-12-02).
// Kəsim həddi (koordinator, 2026-12-03; Muş önizləməsi, iş 47063199239 — 540×540, tapma bir üz tapdı, «üzlər hərəkətin pəncərəsindədir»,
// mənbə kadrının 44%-i kəsildi: telefon tutan qadın sağ kənarda yarım, uşaqlar kəsik; canlı nüsxədə (iş 47044873250) eyni klip «üz yoxdur»
// ilə tam en getmişdi; sahib: «hərşey yarım düşür»). 9:16 kəsim yalnız mənbə kadrının ən çox KESIM_HEDD payı itəndə olar — 9:16-ya yaxın
// şaquli mənbə. Kvadrat (44%), 4:5 (~29%), 3:4 (~25%) və üfüqi mənbə üzdən asılı olmayaraq həmişə tam endir: bir üzün pəncərəyə sığması
// kadrdakı başqa adamların və obyektlərin sığması demək deyil.
const UZ_KENAR = 0.03, KESIM_HEDD = 0.15;
function uzKesim(c, uzler) {
  if (!fitsWide(c) || !Array.isArray(uzler) || !uzler.length) return null;
  const frac = (c.h * W / H) / c.w;
  if (!(frac > 0 && frac < 1)) return null;
  if (1 - frac > KESIM_HEDD + 1e-9) return { tamEn: true, uzSebeb: `9:16 kəsim mənbə kadrının ${Math.round((1 - frac) * 100)}%-ni atardı (hədd ${Math.round(KESIM_HEDD * 100)}%)` };
  const x0 = Math.min(...uzler.map(u => u.x0)), x1 = Math.max(...uzler.map(u => u.x1));
  if (!(x1 > x0)) return null;
  if (x1 - x0 + 2 * UZ_KENAR > frac) return { tamEn: true, uzSebeb: `üzlər (${x0.toFixed(2)}–${x1.toFixed(2)}) 9:16 pəncərəyə (${frac.toFixed(2)}) sığmır` };
  const lo = Math.max(frac / 2, x1 + UZ_KENAR - frac / 2), hi = Math.min(1 - frac / 2, x0 - UZ_KENAR + frac / 2);
  if (lo > hi + 1e-9) return { tamEn: true, uzSebeb: "üzlər kadrın kənarındadır" };
  const cx0 = c.cx >= 0 && c.cx <= 1 ? c.cx : (x0 + x1) / 2, cx = Math.round(Math.min(hi, Math.max(lo, cx0)) * 1000) / 1000;
  return { cx, uzSebeb: cx === cx0 ? "üzlər hərəkətin pəncərəsindədir" : `pəncərə üzlərə görə (${cx0.toFixed(2)} → ${cx.toFixed(2)})` };
}
// Çərçivə qaydası (koordinator, 2026-12-02; sahib iki videonu Instagram-dan sildi: «kadrda hər şey yarım düşür… bəs düzəlmişdi bu məsələ?»
// — iş 46853559973, Bahar Muradova: «üzlər: yoxdur», ağıllı kəsim 40 s boyu boş divara baxdı, danışan sağ kənarda yarım üzlə; iş 46846633403,
// 5-tv: pəncərə ortadakı gerbə baxdı, dronlar kənarda yarı kəsildi). Üfüqi/kvadrat klipin standartı TAM ENDİR (kadr enində ortada, yuxarı və
// aşağısı bulanıq nüsxəsi). 9:16 kəsimə yalnız bir halda icazə var: əsas obyekt — üz — klipin yoxlama kadrlarının hamısında (tapmanın üz
// qutusu bütün kadrlarda tutduğu sahədir) pəncərənin içində tam qalır (uzKesim cx). Üz yoxdursa, bilinmirsə (tapma işləməyib, başqa klip)
// və ya sığmırsa — kəsim yoxdur, tam en. Hərəkətə görə ağıllı kəsim (focusX) yalnız üz sığanda pəncərənin yerini seçir.
// uzler: həmin klipin üz qutuları (xeber.json ortuk.uzler) və ya null (bilinmir).
// Plan dəyişməsi (koordinator, 2026-12-02; Ms. Rachel önizləməsi, iş 46886372461): tapma yaxın plandakı üzün qutusunu verdi, 9:16 pəncərə
// geniş planda (14–20 s) ekrana baxdı, danışanlar kənarda yarıya bölündü. Klipdə kəsim (ffmpeg scene > PLAN_SCENE) varsa üzün qutusu
// bütün planlara aid deyil — kəsim yoxdur, tam en (o.plan — kəsim sayı, planDeyisir).
const PLAN_SCENE = 0.35, PLAN_KES = new Map();
function planDeyisir(file, { run = spawnSync } = {}) {
  let k = file;
  try { const st = fs.statSync(file); k = `${path.resolve(file)}|${st.size}|${Math.round(st.mtimeMs)}`; } catch {}
  if (PLAN_KES.has(k)) return PLAN_KES.get(k);
  let n = 0;
  try {
    const r = run("ffmpeg", ["-v", "info", "-i", file, "-vf", `scale=160:-2,select=gt(scene\\,${PLAN_SCENE}),showinfo`, "-an", "-f", "null", "-"], { encoding: "utf8", maxBuffer: 64 << 20, timeout: 180000, killSignal: "SIGKILL" });
    n = (String(r.stderr || "").match(/pts_time:/g) || []).length;
  } catch {}
  PLAN_KES.set(k, n);
  return n;
}
// Telefon videosu bütün ekranı tutur. Şəkil kliplərinin öz hərəkəti qalır.
const SAQULI_SEBEB = "Telefon videosu 1080×1920 ekranı tam doldurur";
function cerceve(c, uzler, o = {}) {
  if (!fitsWide(c)) return c.sekil || !(c.w > 0 && c.h > 0) ? c : { ...c, ...(Array.isArray(uzler) ? { uzler } : {}), tamEn: true, uzSebeb: SAQULI_SEBEB };
  if (o.plan > 0) return { ...c, ...(Array.isArray(uzler) ? { uzler } : {}), tamEn: true, uzSebeb: `klipdə plan dəyişir (${o.plan} kəsim) — üzün yeri hər planda bilinmir` };
  const bilinir = Array.isArray(uzler), u = bilinir && uzler.length ? uzKesim(c, uzler) : null;
  if (u && !u.tamEn && u.cx >= 0 && u.cx <= 1) return { ...c, uzler, cx: u.cx, uzSebeb: u.uzSebeb };
  const sebeb = u?.uzSebeb || (!bilinir ? "üzlər bilinmir (tapma işləməyib)" : uzler.length ? "üz qutusu oxunmadı" : "kadrda üz yoxdur — əsas obyekt bilinmir");
  return { ...c, ...(bilinir ? { uzler } : {}), tamEn: true, uzSebeb: sebeb };
}
// Üz sığanda pəncərə üçün hərəkətin yeri lazımdır (focusOf — ffmpeg); tam en kadrında lazım deyil, ffmpeg işlənmir.
const uzSigir = (c, uzler, o = {}) => { if (o.plan > 0 || !fitsWide(c) || !Array.isArray(uzler) || !uzler.length) return false; const u = uzKesim(c, uzler); return Boolean(u && !u.tamEn); };
// Kadrı başlıq xəttində kəsmə. Şaquli videonu üzü, altyazını itirmədən böyüt.
function tamEnXerite(c) {
  if (!c.sekil && Tel.telefon(c.w, c.h)) return Tel.xerite(c.w, c.h, c.nitqQutulari);
  if (c.tamEn && c.h > c.w && !c.danisiq) {
    const k = Math.max(W / c.w, H / c.h);
    const sx = 2 * Math.round(c.w * k / 2), sy = 2 * Math.round(c.h * k / 2);
    const m = { sx, sy, ox: 2 * Math.floor((sx - W) / 4), oy: 2 * Math.floor((sy - H) / 4) };
    if (W * H >= (1 - KESIM_HEDD) * sx * sy && uzlerGorunur(m, c.uzler)) return m;
    return tamEnXerite({ ...c, danisiq: true, blokUst: H });
  }
  if (c.danisiq && c.blokUst > 0) {
    // Şaquli danışıq videosu bütün ekrana, üfüqi və kvadrat klip başlığın üstünə sığır.
    const saquli = c.h > c.w && !c.nitqPanel;
    const alt = saquli ? H : Math.floor(c.blokUst / 2) * 2, k = Math.min(W / c.w, alt / c.h);
    const sx = Math.max(2, 2 * Math.floor(c.w * k / 2)), sy = Math.max(2, 2 * Math.floor(c.h * k / 2));
    return { sx, sy, ox: -2 * Math.floor((W - sx) / 4), oy: saquli ? -2 * Math.floor((H - sy) / 4) : sy - alt };
  }
  const fh = Math.round(W * c.h / c.w / 2) * 2;
  // Kadr blokun dərhal üstündə bitir (sahib, 2026-12-06, canlı IG: «üstüstə minmə var. 2 sətir olanda altda xeyli boş yer qalır.
  // qalmasın.»): kadrın altı kadrAlt-dır (blok().lineTop — loqo sətrinin üstü), üfüqi kadr da (əvvəl fadeTop-da bitirdi, blokla arasında
  // ~110 px tünd zolaq qalırdı). Blok aşağıya yapışıqdır (blok: başlığın altı xəttin, xətt təhlükəsiz zonanın sərhədindədir) — 1 sətirli
  // başlıqda blok kiçilir, kadr aşağı enir. Qalan yer yalnız yuxarıdadır (bulanıq fon). kadrAlt yoxdursa sərhəd blokUst-dür.
  if (c.blokUst > 0) {
    // Cüt ölçü aşağı yuvarlanır (koordinator, 2026-12-06): sərhəd tək olanda (1005) yuxarı yuvarlaq kadrı blokun 1 px içinə salırdı (overlay y −1).
    const alt = Math.floor(Math.max(c.blokUst, c.kadrAlt > 0 ? c.kadrAlt : 0) / 2) * 2;
    if (fh <= alt) return { sx: W, sy: fh, ox: 0, oy: -(alt - fh) };   // tam en sığır: altı blokun üstünə dirənir
    const oy = Number.isFinite(c.tamOy) && c.tamOy >= 0 && c.tamOy <= fh - alt ? c.tamOy : tamEnKesimYeri(c, fh, alt);   // tamOy — ortukKlip (yad zolaq)
    return { sx: W, sy: fh, ox: 0, oy, kh: alt };
  }
  return { sx: W, sy: fh, ox: 0, oy: -Math.round((H - fh) / 2) };
}
// Hündür tam en kadrında görünən pəncərənin (hündürlüyü kh) böyüdülmüş klipdəki yuxarı yeri (cüt piksel).
function tamEnKesimYeri(c, fh, kh) {
  const art = fh - kh, cut = v => Math.max(0, Math.min(art, Math.round(v / 2) * 2));
  const fokus = Number.isFinite(c.cy) && c.cy >= 0 && c.cy <= 1 ? c.cy * fh - kh / 2 : art / 2;
  const uz = Array.isArray(c.uzler) ? c.uzler.filter(u => Number.isFinite(u?.y0) && Number.isFinite(u?.y1) && u.y1 > u.y0) : [];
  if (!uz.length) return cut(fokus);
  const e = UZ_KENAR * fh, a = Math.min(...uz.map(u => u.y0)) * fh - e, b = Math.max(...uz.map(u => u.y1)) * fh + e;
  if (b - a > kh) return cut(a);   // üzlər pəncərədən hündürdür: yuxarıdakının başı görünür
  // Pəncərə üzləri tam içinə alan [b − kh, a] aralığındadır; cüt yuvarlaq bu aralıqdan çıxmasın.
  const lo = Math.ceil((b - kh) / 2) * 2, hi = Math.floor(a / 2) * 2;
  return cut(Math.min(Math.max(fokus, lo), Math.max(lo, hi)));
}
// Real kəsim faizi (jurnal, koordinator): mənbə kadrının çıxışda görünməyən payı — tam en 0 (hündür kadrda kəsilən hündürlük payı:
// blokUst/kadrAlt verilibsə, tamEnXerite kh); 9:16 pəncərə (enin kəsilən hissəsi); şaquli klipin doldurulması (artıq en və ya hündürlük).
function kesimFaizi(c) {
  if (!(c?.w > 0 && c?.h > 0)) return 0;
  const r = c.w / c.h, R = W / H;
  if (c.tamEn) { const m = tamEnXerite(c); return Math.round((1 - Math.min(1, W / m.sx) * Math.min(1, (m.kh || H) / m.sy)) * 100); }
  return Math.round((r > R ? 1 - R / r : 1 - r / R) * 100);
}
// Üzlər xəritənin (m) kadrında tam görünürmü (kəsim, örtük üçün böyütmə). m.kh — hündür tam en kadrının görünən hündürlüyü.
const uzlerGorunur = (m, uzler) => !Array.isArray(uzler) || uzler.every(u => u.x0 * m.sx - m.ox >= -2 && u.x1 * m.sx - m.ox <= W + 2 && u.y0 * m.sy - m.oy >= -2 && u.y1 * m.sy - m.oy <= (m.kh || H) + 2);

// Montaj ffmpeg-i: 15 dəq (2026-12-08: iş 48116186574-də 102,8 s-lik klipin montajı 30 dəq çəkib ETIMEDOUT verdi və bütün video işlərini ~50 dəq saxladı; 136 s-lik klip eyni gün 6 dəqiqəyə hazır oldu — 20 dəq 3 dəfə ehtiyatdır).
const MONTAJ_TIMEOUT_MS = Math.max(600000, Number(process.env.VIDEO_MONTAJ_TIMEOUT_MS) || 1200000);
// Asılan ffmpeg (2026-12-09, iş 48234587899: sahibin X videosu, «Video hazırla» 33 dəqiqə susdu, ffmpeg yetim qaldı): spawnSync-in timeout-u
// SIGTERM göndərir, süzgəc qrafında ilişən ffmpeg onu qəbul etmir və spawnSync ölənə qədər gözləyir — 20 dəqiqəlik hədd işləmirdi. İndi
// bütün ffmpeg çağırışları killSignal SIGKILL ilə; təcili videonun montajı üçün ayrıca qısa hədd (TECILI_MONTAJ_TIMEOUT_MS, 300 000 ms —
// normal montaj 46 s). İş axınında addımın özü də timeout-minutes ilə məhduddur.
const TECILI_MONTAJ_MS = Math.max(60000, Number(process.env.TECILI_MONTAJ_TIMEOUT_MS) || 300000);
// Bulanıq fon (koordinator / sahib, 2026-12-08: kino işi 48029191723 — 138,9 s bütöv klip montajda 15 dəqiqəlik ffmpeg həddinə (ETIMEDOUT)
// düşdü). boxblur=30:3 tam 1080×1920 kadrda ən bahalı addım idi (ölçü: 30 s çıxış 17 s). Fon onsuz da bulanıqdır: 1/4 ölçüdə (270×480)
// boxblur=8:2, sonra geri böyüdülür — görünüş eynidir (fərq YAVG 0,3), vaxt ~4 dəfə az (30 s çıxış 4 s). Söndürmək: VIDEO_FON_TAM=1.
function clipFilter(c, i) {
  const head = `[${i}:v]fps=${FPS},trim=duration=${c.d.toFixed(2)},setpts=PTS-STARTPTS${c.ic ? `,${icCrop(c).slice(0, -1)}` : ""}${c.menbeTemiz ? "," + c.menbeTemiz : ""}`;
  const ort = c.ortuk ? `,${c.ortuk}` : "";
  let body;
  // Yad örtük üçün böyüdüb kəsmə (video-ortuk.cjs cixar, zum): hazır xəritə ilə.
  if (c.kesim) body = `${head},scale=${c.kesim.sx}:${c.kesim.sy}:flags=bicubic,crop=${W}:${H}:${c.kesim.ox}:${c.kesim.oy}${ort}`;
  else if (c.tamEn || (!c.sekil && Tel.telefon(c.w, c.h))) {
    // Tam en: kadr enində; fonda onun böyüdülmüş, bulanıq, bir az tünd nüsxəsi (kadrın altından blokun zonasına qədər). Hündür kadrın
    // artıq hündürlüyü kəsilir (m.kh): görünən hissə kadrAlt-a qədərdir, kadr yazının altına düşmür.
    const m = tamEnXerite(c);
    body = `${head},scale=${m.sx}:${m.sy}:flags=bicubic`;
    if (m.kh) body += `,crop=${W}:${m.kh}:0:${m.oy}`;
    else if (m.sx > W || m.sy > H) body += `,crop=${W}:${H}:${m.ox}:${m.oy}`;
    if (m.kh || m.sx < W || m.sy < H) body += `,pad=${W}:${H}:${-m.ox}:${m.kh ? 0 : -m.oy}:color=0x101722`;
    body += ort;
  }
  else if (!fitsWide(c)) body = `${head},scale=${W}:${H}:force_original_aspect_ratio=increase:flags=bicubic,crop=${W}:${H}${ort}`;
  else {
    // Üfüqi (və kvadrat) klip: hündürlüyü kadrın hündürlüyünə, 9:16 pəncərə ağıllı kəsimin yerində (cx).
    const sw = Math.round(H * c.w / c.h / 2) * 2, cx = c.cx >= 0 && c.cx <= 1 ? c.cx : 0.5;
    const x = Math.max(0, Math.min(sw - W, Math.round(cx * sw - W / 2)));
    body = `${head},scale=${sw}:${H}:flags=bicubic,crop=${W}:${H}:${x}:0${ort}`;
  }
  if (!c.yamaq?.length) return `${body},setsar=1[c${i}]`;
  // Bulanıq yamaq (koordinator, 2026-11-29: delogo zolaqlı iz qoyurdu): delogo-nun yerini kəsib bulandırır və üstünə qoyur.
  let out = `${body}[y${i}_0]`;
  c.yamaq.forEach((q, k) => {
    const a = `y${i}_${k}`;
    // Kənar yumşaq (alfa kənardan YUMSAQ piksel içəri 0 → 255): düzbucaqlının sərt kənarı görünmür.
    // Filtr qrafında ifadənin içindəki vergül «\,» ilə qaçırılır.
    const F = require("./video-ortuk.cjs").YUMSAQ, alfa = `255*clip(min(min(X\\,W-1-X)\\,min(Y\\,H-1-Y))/${F}\\,0\\,1)`;
    out += `;[${a}]split=2[${a}a][${a}b];[${a}b]crop=${q.w}:${q.h}:${q.x}:${q.y},boxblur=lr=${q.r}:lp=2:cr=${q.rc}:cp=2,format=yuva420p,geq=lum='lum(X\\,Y)':cb='cb(X\\,Y)':cr='cr(X\\,Y)':a='${alfa}'[${a}p];[${a}a][${a}p]overlay=${q.x}:${q.y}[y${i}_${k + 1}]`;
  });
  return `${out};[y${i}_${c.yamaq.length}]setsar=1[c${i}]`;
}

// Yad örtük planı bir klip üçün (video-ortuk.cjs): kəsmə yeri, kadrdan çıxarma (cixar — bütün/kənar örtüklər; zum — yalnız blokun
// zonasındakı zolaq), qalanına delogo + bulanıq yamaq, zolaq çıxmasa panel. ffmpegArgs və montajdan əvvəlki yoxlama eyni planı işlədir.
function tamNitqPlan(c, ortuk, p) {
  if (!c || !(c.w > 0 && c.h > c.w)) return null;
  const VO = require("./video-ortuk.cjs");
  const boxes = VO.yalnizLoqo(ortuk)?.danisiq || [];
  if (!boxes.length) return null;
  const m = tamEnXerite({ ...c, danisiq: true, blokUst: H });
  const b = blok({ ...p, tamNitq:null });
  const alt = p.tercumeVaxt ? TERCUME_UST : b.fadeTop - 8;
  const panel = !Tel.telefon(c.w, c.h) && boxes.some(q => Math.ceil(q.y1*m.sy-m.oy) > alt);
  return { y:b.logoY, top:b.fadeTop, bottom:LF.fadeEnd, panel };
}
// Son OCR mənbənin qalan örtüyünü taparsa eyni başlıq, tərcümə və səslə
// bir dəfə orijinaldan yığırıq. Dəyişən tək şey təmizləmə sahələridir.
async function bloklaMontaj(p, yig, oxu) {
  await yig();
  if (!oxu) return;
  let r = await oxu();
  const { loqodur } = require("./video-axin.cjs");
  const yad = (r?.yad || []).filter(b => loqodur(b) &&
    Array.isArray(b.box) && b.box.length === 4 && b.box.every(v => Number.isFinite(v) && v >= 0 && v <= 1000) &&
    b.box[0] < b.box[2] && b.box[1] < b.box[3]);
  if (yad.length && await yig({yad,saxla:[...(r.danisiq || []), ...r.yad.filter(b => !loqodur(b))]}) !== false) r = await oxu();
  if (r?.toqqusma) throw qapiXeta("mənbə yazısı ilə 8ulduz.az başlığı üst-üstə düşür");
  // Təmizləmə xətası texniki təkrar tələb edir, redaksiya rəddi deyil.
  if (r?.gecmir || r?.yad?.some(loqodur))
    throw new Error("mənbə örtüyü tam təmizlənmədi və ya yoxlanmadı");
}
const saheQutusu = q => [q.x0, q.y0, q.x1 - q.x0, q.y1 - q.y0];
// OCR 1080×1920 çıxışda işləyir. Qutuları məhz oxunan anın kəsimi
// ilə mənbəyə qaytarırıq. İç zolaq artıq həmin xəritəyə daxil deyil.
function temirSaheleri(plan, temir) {
  const VO = require("./video-ortuk.cjs");
  const yer = b => {
    let t = b.t ?? 0;
    const c = plan.find(q => (t -= q.d) < 0);
    if (!c || c.sekil) return null;
    const q = VO.menbeQutu(b.box, c);
    return q && { file:c.file, ic:c.ic, qutu:saheQutusu(q) };
  };
  return { yad:temir.yad.filter(VO.loqodur).map(yer).filter(Boolean), saxla:temir.saxla.map(yer).filter(Boolean) };
}
// Bərpa montajdan əvvəl orijinal ölçüdə aparılır. OCR qutusuna iç
// zolağın kəsimini də geri əlavə et. İkinci cəhd ilk fayldan başlayır.
function berpaPlani(plan, ortuk, uz, temir, berpa) {
  const { loqodur } = require("./video-axin.cjs");
  const { file } = ortuk;
  const sahə = { file, ortuk:[], danisiq:[], yazilar:[], ortukSon:ortuk.ortukSon };
  for (const b of [...(ortuk.sil || []), ...(ortuk.danisiq || [])]) {
    const nov = loqodur(b) ? "ortuk" : "yazilar";
    sahə[nov].push(saheQutusu(b));
  }
  for (const b of [...(ortuk.saxla || []), ...(uz?.uzler || [])]) sahə.yazilar.push(saheQutusu(b));
  if (temir) {
    const {yad,saxla} = temirSaheleri(plan,temir);
    if (!yad.length || yad.some(b => b.file !== file)) return false;
    const ilk = ({ic,qutu:[x,y,w,h]}) => ic
      ? [(ic.x+x*ic.w)/ic.W0,(ic.y+y*ic.h)/ic.H0,w*ic.w/ic.W0,h*ic.h/ic.H0] : [x,y,w,h];
    for (const b of yad) sahə.ortuk.push(ilk(b));
    for (const b of saxla) if (b.file === file) sahə.yazilar.push(ilk(b));
    // Qalıq daha gec də görünə bilər.
    delete sahə.ortukSon;
  }
  const yeni = berpa(sahə);
  if (!yeni) throw new Error("mənbə kadrı bərpa edilmədi");
  for (const c of plan) if (c.file === file) c.file = yeni;
  return true;
}
function ortukTemiri(plan, temir) {
  const {yad,saxla} = temirSaheleri(plan,temir);
  let deyisdi = false;
  for (const c of plan) {
    const oz = list => list.filter(b => b.file === c.file).map(b => b.qutu);
    const elave = Tel.altyaziSil(oz(yad), c.w, c.h, [...oz(saxla), ...(c.qorunan || []), ...(c.uzler || []).map(saheQutusu)]);
    if (!elave) continue;
    const filtr = [...new Set([c.menbeTemiz, elave].filter(Boolean).join(",").split(","))].join(",");
    if (filtr !== c.menbeTemiz) { c.menbeTemiz = filtr; deyisdi = true; }
  }
  return deyisdi;
}
function ortukKlip(c, ortuk, p, berpa = false) {
  ortuk = require("./video-ortuk.cjs").yalnizLoqo(ortuk);
  const VO = require("./video-ortuk.cjs"), blokUst = p ? blok(p).fadeTop : H;
  const telefon = !c.sekil && Tel.telefon(c.w, c.h);
  const danisiq = icQutular(ortuk.danisiq || [], c.ic);
  if (danisiq.length) {
    // Danışıq siyahısı köhnə paketlərdə səhnə yazılarını da daşıyır.
    // Qutular iç zolaq kəsiləndən sonrakı, miqyaslanmamış kadra aiddir.
    const saxla = danisiq, qorunan = saxla.map(saheQutusu);
    c = { ...c, tamEn: true, danisiq: true, nitqPanel: Boolean(p?.tamNitq?.panel), blokUst:p?.tercumeVaxt ? TERCUME_UST : blokUst, uzSebeb: "mənbənin yazıları qorunur", qorunan };
    if (telefon) c.nitqQutulari = danisiq.map(saheQutusu);
    if (berpa) return c;
    const m = tamEnXerite(c), e = 8 + VO.YUMSAQ;
    // Loqo üçün yamağın yumşaq kənarı da səhnə mətninə dəyməməlidir.
    const sil = (ortuk.sil || []).filter(q => !VO.danisiqdir(q) && !saxla.some(b =>
      (q.x1 - b.x0) * m.sx > -e && (b.x1 - q.x0) * m.sx > -e &&
      (q.y1 - b.y0) * m.sy > -e && (b.y1 - q.y0) * m.sy > -e));
    if (!sil.length) return c;
    ortuk = { ...ortuk, sil };
  }
  if (c.tamEn && p && !(c.blokUst > 0)) c = { ...c, blokUst, kadrAlt: blok(p).lineTop };   // tam en kadrı blokun üstündə (tamEnXerite)
  const wide = fitsWide(c);
  // Örtükdən yayınan kəsim yeri (kesmeYeri) üzü kəsirsə üzə görə yer qalır (uzKesim); tam en kadrında yer yoxdur.
  let cx = c.cx;
  if (wide && !c.tamEn) { const o = VO.kesmeYeri(c, ortuk.sil, W, H); if (uzlerGorunur(VO.xerite({ ...c, cx: o }, W, H, true), c.uzler)) cx = o; }
  const d = { ...c, cx };
  let m = c.tamEn ? tamEnXerite(c) : VO.xerite(d, W, H, wide), tamOy = null;
  // Örtük üçün böyütmə (cixar, zum) üzü kəsirsə və ya kadr tam endədirsə edilmir — panel/yamaq qalır.
  let k = process.env.VIDEO_ZUM !== "0" && !c.tamEn ? (VO.cixar(ortuk.sil, m, W, H, blokUst) || VO.zum(ortuk.sil, m, W, H, blokUst)) : null;   // VIDEO_ZUM=0: həmişə panel
  if (k && !uzlerGorunur(k, c.uzler)) k = null;
  // Tam en kadrının görünən pəncərəsindən (m.kh) tam aşağıda qalan örtük (9:16 klipin alt zolağı — 2026-12-06) kəsimlə çıxır: panel və
  // yamaq lazım deyil (fonda yalnız onun güclü bulanıq nüsxəsi blokun altındadır).
  // Pəncərənin altını kəsən zolaq (avtobus klipi: 9:16, zolaq y 0,755–0,885): pəncərə zolağın üstünə qədər yuxarı çəkilir (üzlər görünürsə)
  // — zolaq kəsimlə çıxır, panel lazım olmur (böyütmənin — zum — tam en kadrındakı əvəzi).
  if (c.tamEn && m.kh) {
    const kesen = ortuk.sil.filter(q => q.y0 * m.sy - m.oy < m.kh && q.y1 * m.sy - m.oy > m.kh).map(q => q.y0 * m.sy);
    if (kesen.length) {
      const oy = Math.floor((Math.min(...kesen) - m.kh) / 2) * 2, m2 = { ...m, oy };
      if (oy >= 0 && oy < m.oy && uzlerGorunur(m2, c.uzler)) { m = m2; tamOy = oy; }
    }
    ortuk = { ...ortuk, sil: ortuk.sil.filter(q => q.y0 * m.sy - m.oy < m.kh - 2 && q.y1 * m.sy - m.oy > 2) };
    if (!ortuk.sil.length) return { ...d, ...(tamOy != null ? { tamOy } : {}) };
  }
  const mm = k || m, panel = Infinity, yamaq = VO.yamaqlar(ortuk.sil, mm, W, H, panel);
  return { ...d, ...(tamOy != null ? { tamOy } : {}), ...(k ? { kesim: k } : {}), ortuk: VO.filtr(ortuk.sil, mm, W, H, panel, COLOR.bg), ...(yamaq.length ? { yamaq } : {}) };
}
// Liqatura yoxdur (koordinator, 2026-11-30; iş 46482747508, «Bəlalı sevgi filmi»): Roboto-nun «fi» liqaturası i-nin nöqtəsini udur və
// başlıq «fılmi», «fıkir», «fıziki» kimi oxunurdu (ASS-də mətn düzgün idi). libass-in sadə formalaşdırması (HarfBuzz-suz, FriBidi) liqatura
// qurmur; mətn dəyişmir (son qapının OCR tutuşdurması eyni qalır). Ölçü: «fi», «ffi» düzəlir, sətrin eni eynidir. Azərbaycan latın və kiril
// yazısı mürəkkəb formalaşdırma istəmir.
const ASS_SHAPING = ":shaping=simple";
const PRESET = "veryfast";   // x264; ffmpegArgs-da izahı
// Hadisə klipi bitəndən sonra (sonluq): klipin son kadrı donur (tpad clone) və bulanır — sonluq klipin üstünə düşmür, klip təkrarlanmır.
const SON_BULANIQ = 24;
function sonKadr(tl) {
  if (!(tl.klipSon > 0) || tl.duration - tl.klipSon < 0.01) return "";
  const k = tl.klipSon.toFixed(2);
  return `,trim=duration=${k},tpad=stop_mode=clone:stop_duration=${(tl.duration - tl.klipSon + 0.1).toFixed(2)},boxblur=${SON_BULANIQ}:2:enable='gte(t,${k})'`;
}

// p (görüntülü video): loqo şəkli aşağı blokdadır (blok().logoY, LF.logoH); p yoxdursa yuxarı zolaqdadır.
// Oxunuşdan sonra klipin öz səsi (3 dəqiqə qaydası, 2026-12-06: klip oxunuş qurtaranda dayanmır, axıra qədər gedir): Babəkin əsas
// oxunuşu bitəndən (voiceCut.keepUntil) klipin sonunadək (klipSon) klipin səsi yumşaq girişlə açılır və sonluqdan əvvəl sönür; oxunuş
// zamanı və sonluqda klip səssizdir (əvvəlki kimi). → [başlanğıc, son] və ya null (ara 1,5 s-dən azdır).
const KLIP_SES_GIRIS_S = 0.6;
// Orijinal səsli klipin sonunda sönmə (s) və bütöv klipdə görüntünün mənbə sonundan əvvəl donduğu pay (p.klip_s = mv.dur − 0,25).
const SES_SONME_S = 0.8, KLIP_SON_PAY_S = 0.25;
function klipSesAraligi(tl) {
  const ku = Number(tl?.voiceCut?.keepUntil), ks = Number(tl?.klipSon);
  return Number.isFinite(ku) && Number.isFinite(ks) && ks - ku >= 1.5 ? [Math.round(ku * 100) / 100, Math.round(ks * 100) / 100] : null;
}
// Sonluq və donmuş son kadr real görüntü müddətinə daxil deyil.
function goruntuMuddeti(dur, tl) {
  const { GORUNTU_MIN_S } = require("./video-menbe.cjs");
  const s = Math.min(dur, tl.klipSon ?? tl.outro[0], tl.outro[0]);
  if (!(s >= GORUNTU_MIN_S)) throw qapiXeta(`görüntü çox qısadır (${s.toFixed(1)} s), sonluqsuz ən az ${GORUNTU_MIN_S} s lazımdır`);
  return s;
}

// Yalnız ekranda qalan real kadr. Fon, başlıq və eyni yerə düşən təkrar yamaqlar ölçünü şişirtmir.
function goruntuSahe(c, alt, nitq = null) {
  const m = c.tamEn ? tamEnXerite(c) : { sx: W, sy: H, ox: 0, oy: 0 };
  const x = Math.max(0, -m.ox), w = Math.min(W, m.sx);
  let y = Math.max(0, -m.oy), h = Math.min(alt - y, m.kh || m.sy);
  // Əvvəlki montajların keyfiyyət yoxlamasında blok yuxarıda və ya
  // kadrdan kənarda ola bilər. Ən böyük açıq sahəni ölç. Yeni montajda
  // başlıq aşağıda sabitdir, danışıq panelinin boş fonunu sayma.
  if (c.danisiq && nitq && c.h > c.w) {
    const end = Math.min(H, y + m.sy);
    if (nitq.y === null) h = end - y;
    else {
      const top = Math.min(end,nitq.top) - y, below = Math.max(y,nitq.bottom);
      if (end - below > top) { y = below; h = end - below; }
      else h = top;
    }
  }
  if (w * h < W * H * 0.25) throw qapiXeta("əsas görüntü ekranın dörddə birindən azdır");
  const panel = Number(c.ortuk?.match(/drawbox=x=0:y=(\d+)/)?.[1] ?? H);
  const ortuk = [...(c.yamaq || []), { x: 0, y: panel, w: W, h: H - panel }];
  let hamisi = 0, merkez = 0;
  for (let i = 0; i < 40; i++) for (let j = 0; j < 40; j++) {
    const a = x + w * (i + 0.5) / 40, b = y + h * (j + 0.5) / 40;
    if (!ortuk.some(q => a >= q.x && a < q.x + q.w && b >= q.y && b < q.y + q.h)) continue;
    hamisi++;
    if (i >= 10 && i < 30 && j >= 10 && j < 30) merkez++;
  }
  if (hamisi > 1600 * 0.22 || merkez > 400 * 0.30)
    throw qapiXeta("əsas görüntünün çox hissəsi bulanıqlaşdırılır və ya bağlanır");
  return { x, y, w, h };
}

// Hazır videonun səkkiz anında əsas görüntünün parlaqlığını, kontrastını və detalını ölç.
function goruntuYoxla(file, s, { x, y, w, h }) {
  const n = 8, en = 160, olcu = en * 90;
  const r = spawnSync("ffmpeg", ["-v", "error", "-t", String(s), "-i", file, "-an", "-vf",
    `fps=${n / s},crop=${w}:${h}:${x}:${y},scale=${en}:90,format=gray`, "-frames:v", String(n), "-f", "rawvideo", "-"],
    { timeout: 45000, killSignal: "SIGKILL" });
  if (r.status !== 0 || r.stdout.length !== n * olcu) throw new Error("Görüntünün keyfiyyəti yoxlanmadı");
  let aydin = 0;
  for (let k = 0; k < n; k++) {
    const f = r.stdout.subarray(k * olcu, (k + 1) * olcu);
    let isiq = 0, cem = 0, kv = 0, detal = 0;
    for (let i = 0; i < f.length; i++) {
      const v = f[i];
      if (v >= 40) isiq++;
      cem += v;
      kv += v * v;
      if ((i % en && Math.abs(v - f[i - 1]) >= 12) || (i >= en && Math.abs(v - f[i - en]) >= 12)) detal++;
    }
    if (isiq / olcu >= 0.12 && kv / olcu - (cem / olcu) ** 2 >= 144 && detal / olcu >= 0.015) aydin++;
  }
  if (aydin < 6) throw qapiXeta(`əsas görüntü qaranlıq və ya qeyri-aydındır (${aydin}/8 aydın kadr)`);
}

function ffmpegArgs({ saheYaz, tl, assFile, logo, voiceFile, out, clips = [], focus = null, p = null, origAudio = "", ortuk = null, uz = null, klipSes = "", dublaj = null, tecili = false, temir = null, berpa = null }) {
  const D = tl.duration.toFixed(2);
  if (p && !p.tamNitq && ortuk?.danisiq?.length)
    p = { ...p, tamNitq:tamNitqPlan(clips.find(c => c.file === ortuk.file), ortuk, p) };
  // Köhnə paketdə qalan yazı qutularını da loqo kimi işlətmə.
  ortuk = require("./video-ortuk.cjs").yalnizLoqo(ortuk);
  const temiz = !berpa && ortuk?.sil?.length;
  // uz: { file, uzler } — mənbə klipinin üz qutuları. Çərçivə (cerceve): üz pəncərəyə tam sığırsa 9:16 kəsim, yoxsa tam en (standart).
  // İç zolaq kəsilibsə (c.ic, icZolaqOf) qutular mənbə kadrının kəsridir — kəsilmiş kadrın kəsrinə çevrilir, zolaqdakı qutu düşür.
  const uzOf = c => (uz && c.file === uz.file && Array.isArray(uz.uzler) ? icQutular(uz.uzler, c.ic) : null);
  const planOf = c => ({ plan: uz && c.file === uz.file ? uz.plan || 0 : 0 });
  const silOf = c => (temiz && c.file === ortuk.file ? icQutular(ortuk.sil, c.ic) : []);
  let plan = shotPlan(clips, tl).map(c => (focus && uzSigir(c, uzOf(c), planOf(c)) ? { ...c, cx: focus(c) } : c)).map(c => cerceve(c, uzOf(c), planOf(c)))
    .map(c => (c.tamEn && p ? { ...c, blokUst: blok(p).fadeTop, kadrAlt: blok(p).lineTop } : c))
    .map(c => (c.file !== ortuk?.file || (!silOf(c).length && !ortuk?.danisiq?.length) || !(c.w > 0 && c.h > 0) ? c : ortukKlip(c, { ...ortuk, sil: silOf(c) }, p, !!berpa)));
  if (berpa) {
    if (!berpaPlani(plan,ortuk,uz,temir,berpa)) return null;
  } else if (temir && !ortukTemiri(plan, temir)) return null;
  if (saheYaz) {
    const alt = blok(p).lineTop;
    const saheler = plan.map(c => goruntuSahe(c, alt, p.tamNitq));
    saheYaz(saheler[0]);
  }
  const args = ["-hide_banner", "-loglevel", "error", "-y"];
  let bg;
  if (plan.length) {
    // Eyni klip ardıcıl gedirsə və kadrın quruluşu dəyişmirsə, hər altyazı üçün
    // ayrıca dekoder, sonsuz dövrə və yamaq filtri qurmaq lazım deyil.
    if (clips.length === 1 && tl.klipSon > 0 && plan.length > 1 && plan[0].dur >= plan[0].ss + tl.klipSon) {
      const eyni = c => clipFilter({ ...c, d: 1 }, 0), ilk = eyni(plan[0]);
      if (plan.every((c, i) => !i || (Math.abs(plan[i - 1].ss + plan[i - 1].d - c.ss) < 0.001 && eyni(c) === ilk))) {
        plan = [{ ...plan[0], d: tl.klipSon, ardicil: true }];
      }
    }
    // Hər klip kadrı doldurur (clipFilter; üfüqi klip ağıllı kəsimlə); 30 kadr/s, bir az tündləşdirilir (yazı oxunsun).
    plan.forEach(c => args.push(...(c.ardicil ? [] : ["-stream_loop", "-1"]), ...(c.ss > 0 ? ["-ss", c.ss.toFixed(2)] : []), "-t", c.d.toFixed(2), "-i", c.file));
    bg = plan.map((c, i) => clipFilter(c, i)).join(";")
      + `;${plan.map((_, i) => `[c${i}]`).join("")}concat=n=${plan.length}:v=1:a=0,eq=brightness=-0.04:saturation=0.95${sonKadr(tl)},trim=duration=${D},format=rgb24`;
  } else {
    args.push("-f", "lavfi", "-i", `color=c=0x${COLOR.bg}:s=${W}x${H}:r=${FPS}:d=${D}`);
    bg = "[0:v]format=rgb24";
  }
  const li = plan.length || 1, ai = li + 1, foot = Boolean(p?.footage && plan.length);
  // Görüntülü videoda loqo şəkli kadr axınıdır (-loop 1): blokdakı loqo sonluqda sönür, sonluğun loqosu yavaşca görünür (fade).
  if (foot) args.push("-loop", "1", "-framerate", String(FPS), "-t", D);
  args.push("-i", logo);
  let audio;
  if (voiceFile) {
    args.push("-i", voiceFile);
    const c = tl.voiceCut, ms = s => Math.round(s * 1000), lead = tl.lead ?? LEAD_S;
    // Əsas hissə + (altyazı düşübsə, sürüşdürülmüş) sonluq səsi; lead qədər gecikmə (LEAD_S).
    audio = c && c.outroAt + 0.01 < c.outroFrom
      ? `[${ai}:a]asplit=2[m][o];[m]atrim=0:${(c.keepUntil - lead).toFixed(3)},asetpts=PTS-STARTPTS[m1];[o]atrim=${(c.outroFrom - lead).toFixed(3)},asetpts=PTS-STARTPTS,adelay=${ms(c.outroAt - c.keepUntil)}:all=1[o1];[m1][o1]concat=n=2:v=0:a=1,adelay=${ms(lead)}:all=1,`
      : `[${ai}:a]adelay=${ms(lead)}:all=1,`;
    const ka = klipSes ? klipSesAraligi(tl) : null;
    audio += `apad,atrim=0:${D},aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo,loudnorm=I=-16:TP=-1.5:LRA=11,aresample=48000[${ka ? "vo" : "a"}]`;
    if (ka) {
      args.push("-i", klipSes);
      const g = KLIP_SES_GIRIS_S;
      audio += `;[${ai + 1}:a]aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo,loudnorm=I=-16:TP=-1.5:LRA=11,afade=t=in:st=${ka[0].toFixed(2)}:d=${g},afade=t=out:st=${Math.max(ka[0] + g, ka[1] - g).toFixed(2)}:d=${g},apad,atrim=0:${D}[ko];[vo][ko]amix=inputs=2:duration=first:normalize=0,alimiter=limit=0.95,aresample=48000[a]`;
    }
  } else if (origAudio) {
    // Orijinal səs (oxunuş sınağı, video_qrup.py): mənbə videosunun öz səsi başdan, görüntü ilə eyni (shotPlan klipi ardıcıl kəsir);
    // klip bitəndən sonra (və sonluqda) sükut.
    args.push(...(tl.klipBas > 0 ? ["-ss", tl.klipBas.toFixed(2)] : []), "-i", origAudio);
    // Səs sərhədi (video-serhed.cjs): fasilədən qısa yumşaq giriş, klipin sonunda yumşaq sönmə — sonluq kartından əvvəl bitir.
    // Sərhədi yoxlanmamış klip (sahib, 2026-12-06: «səs qəfil kəsilir, elə bildim yarımçıqdır» — Marksofon, iş 47668535145: səs mənbənin sonunda,
    // 11,74 s-də birdən susurdu, ardınca 3,5 s sükut): səs klipin sonunda SES_SONME_S ərzində sönür. Bütöv klipdə (başdan, p.tam) səs
    // mənbənin sonunadək gedir — görüntü klip_s = dur − KLIP_SON_PAY_S-də donur, səs isə son 0,25 s-i də çalır. Səs izi bəzən faylın
    // müddətindən qısadır: sönmə tərsinə çevrilmiş izin başına qoyulur (areverse, afade in, areverse) — həmişə izin öz sonunda bitir.
    // Səs sərhədi sonu yoxlayıbsa (tl.sonme təyin olunub) onun qərarı qalır: «son təbii» — sərhəddə səs sakitdir, səs dəyişmir.
    const sesSon = tl.klipSon > 0 ? tl.klipSon + (p?.tam && !(tl.klipBas > 0.05) ? KLIP_SON_PAY_S : 0) : 0;
    const sonme = tl.sonme > 0 && tl.klipSon > 0 ? `,afade=t=out:st=${Math.max(0, tl.klipSon - tl.sonme).toFixed(2)}:d=${tl.sonme.toFixed(2)}`
      : sesSon > 0 && tl.sonme == null ? `,aresample=48000,atrim=0:${sesSon.toFixed(2)},areverse,afade=t=in:st=0:d=${SES_SONME_S},areverse` : "";   // loudnorm 192 kHz verir: areverse 48 kHz-də yaddaşı 4 dəfə az tutur
    const giris = tl.giris > 0 ? `,afade=t=in:st=0:d=${tl.giris.toFixed(2)}` : "";
    audio = `[${ai}:a]aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo,loudnorm=I=-16:TP=-1.5:LRA=11${giris}${sonme},apad,atrim=0:${D},aresample=48000[${dublaj ? "oa" : "a"}]`;
    // Diktorlu tərcümə (dublajPlan): diktorun faylı ayrıca giriş, orijinal səs onun altında zəifləyir.
    if (dublaj) { args.push("-i", dublaj.file); audio += `;${dublajAudio(ai + 1, dublaj.plan, D)}`; }
  } else {
    args.push("-f", "lavfi", "-t", D, "-i", "anullsrc=channel_layout=stereo:sample_rate=48000");
    audio = `[${ai}:a]aformat=sample_fmts=fltp:channel_layouts=stereo[a]`;
  }
  let video;
  if (foot) {
    // Görüntülü video: loqo blokda sonluğa qədər (blokla birlikdə 0,3 s-də söner), sonluqda ortada böyük loqo (outroLogo).
    const o = tl.outro[0].toFixed(2), off = (tl.outro[0] + 0.3).toFixed(2), ol = outroLogo();
    video = `${bg},ass=${assFile}${ASS_SHAPING}[t];[${li}:v]split=2[l1][l2];`
      + `[l1]scale=-1:${LF.logoH}:flags=lanczos,format=rgba,fade=t=out:st=${o}:d=0.3:alpha=1[lg];[t][lg]overlay=${p.sabitBlok?.textX ?? LF.textX}:${blok(p).logoY}:format=rgb:enable='lt(t,${off})'[t2];`
      + `[l2]scale=-1:${ol.h}:flags=lanczos,format=rgba,fade=t=in:st=${o}:d=0.3:alpha=1[lo];[t2][lo]overlay=${ol.x}:${ol.y}:format=rgb:enable='gte(t,${o})',format=yuv420p[v]`;
  } else {
    video = `${bg},ass=${assFile}${ASS_SHAPING}[t];[${li}:v]scale=-1:${L.logoH}:flags=lanczos,format=rgba[lg];[t][lg]overlay=${logoX()}:${logoY()}:format=rgb,format=yuv420p[v]`;
  }
  // Kodlama sürəti (koordinator, 2026-11-30: real kadrlı video «1 dəqiqəyə»; video-material sessiyasının ölçüsü, iş 46493010771 — 3 canlı
  // video, 31–33 s, 4 vCPU): medium 26–37 s, SSIM 0,9947–0,9970; veryfast 12–16 s, SSIM 0,9922–0,9952, fayl bir az kiçik (10,1–17,4 MB).
  // ultrafast/superfast faylı 1,5–3 dəfə böyüdür (yükləmə uzanır). VIDEO_PRESET başqa preset seçir (məs. medium — əvvəlki).
  // Təcili xəbər (video-tecili.cjs): superfast — kodlama ~1,5 dəfə tez, fayl bir az böyük (qısa klipdə yükləməyə təsiri azdır).
  const preset = /^(ultrafast|superfast|veryfast|faster|fast|medium|slow)$/.test(process.env.VIDEO_PRESET || "") ? process.env.VIDEO_PRESET : tecili && process.env.TECILI_PRESET !== "0" ? (process.env.TECILI_PRESET || "superfast") : PRESET;
  args.push("-filter_complex", `${video};${audio}`, "-map", "[v]", "-map", "[a]", "-t", D,
    "-c:v", "libx264", "-preset", preset, "-profile:v", "high", "-level:v", "4.1", "-crf", "21", "-maxrate", maxrateOf(D), "-bufsize", maxrateOf(D, 2),
    "-r", String(FPS), "-g", String(2 * FPS), "-keyint_min", String(2 * FPS), "-sc_threshold", "0", "-pix_fmt", "yuv420p",
    "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", "-color_range", "tv",
    // Edit list yoxdur (Meta Reels spesifikasiyası: «MOV or MP4, no edit lists, moov atom at the front»; koordinator, 2026-12-06,
    // dovşan videosu: hər iki izdə elst var idi — B-kadr gecikməsi 2 kadr, AAC priming 1024 nümunə). negative_cts_offsets ilk kadrı
    // edit list-siz 0-da başladır (ctts v1); səs 21 ms priming ilə başlayır (dodaq sinxronu həddindən çox aşağı).
    "-c:a", "aac", "-b:a", "128k", "-ar", "48000", "-ac", "2", "-use_editlist", "0", "-movflags", "+faststart+negative_cts_offsets",
    // Öz videomuzun nişanı: TikTok yükləyicisi (tiktok.cjs) yalnız bu nişanlı faylı göndərir — X/reels videoları getməsin.
    "-metadata", "comment=8ulduz.az", out);
  return args;
}

// Yalnız yerli montaj təkrarlana bilər. Eyni mənbə, yazılar, səs, filtrlər və ümumi vaxt həddi qalır.
async function montajEt(args, { cwd, log = console.log, timeout, son, baslat = spawn, dayanMs = 90000 }) {
  const bitir = Math.min(Date.now() + timeout, Number(son) || Infinity);
  for (let i = 0; i < 2; i++) {
    const qalan = bitir - Date.now();
    if (qalan <= 0) throw new Error("ffmpeg: montaj üçün vaxt bitdi");
    const a = ["-nostdin", "-progress", "pipe:1", "-nostats", ...args];
    if (i) {
      a.unshift("-filter_complex_threads", "1");
      const k = a.indexOf("-preset");
      if (k >= 0) a[k + 1] = "superfast";
      log("video: kadr sayı artmadı, eyni montaj bir filtr axını ilə bir dəfə yenidən başlayır");
    }
    const r = await new Promise((resolve, reject) => {
      const proc = baslat("ffmpeg", a, { cwd, stdio: ["ignore", "pipe", "pipe"], windowsHide: true });
      let buf = "", err = "", frame = -1, sebeb = "", timer;
      const dur = s => { if (!sebeb) { sebeb = s; proc.kill("SIGKILL"); } };
      const umumi = setTimeout(() => dur("vaxt bitdi"), qalan);
      const gozle = () => { clearTimeout(timer); timer = setTimeout(() => dur("dayandı"), dayanMs); };
      gozle();
      proc.stdout.on("data", data => {
        const lines = (buf + data).split(/\r?\n/);
        buf = lines.pop().slice(-256);
        for (const l of lines) {
          const m = /^frame=\s*(\d+)/.exec(l);
          if (m && Number(m[1]) > frame) { frame = Number(m[1]); gozle(); }
        }
      });
      proc.stderr.on("data", data => { err = (err + data).slice(-800); });
      const temizle = () => { clearTimeout(umumi); clearTimeout(timer); };
      proc.once("error", e => { temizle(); reject(e); });
      proc.once("close", code => { temizle(); resolve({ code, sebeb, err, frame }); });
    });
    if (r.code === 0 && !r.sebeb) return;
    if (r.sebeb === "dayandı" && !i && bitir - Date.now() > 15000) continue;
    throw new Error(`ffmpeg: ${r.sebeb || r.code}, son kadr ${r.frame} ${r.err.trim()}`);
  }
}
function run(cmd, args, opt = {}) {
  const r = spawnSync(cmd, args, { encoding: "utf8", maxBuffer: 64 << 20, timeout: opt.timeout || 300000, killSignal: "SIGKILL", cwd: opt.cwd, env: opt.env || process.env });
  if (r.error) throw new Error(`${cmd}: ${r.error.message}`);
  if (r.status !== 0) throw new Error(`${cmd} ${r.status}: ${String(r.stderr || r.stdout).trim().slice(-800)}`);
  return r.stdout;
}

// Səs: video_ses.py (profilin Edge səsi — az: Babək; alınmasa profilin ehtiyatı — az: SARA). Alınmasa null — video səssiz hazırlanır.
function voice(p, dir, log) {
  const parts = path.join(dir, "ses-hisseler.json"), wav = path.join(dir, "ses.wav"), times = path.join(dir, "ses.json");
  // max_s: səs bundan uzun olsa video_ses.py (Babək) bir az tez oxuyur — sondakı altyazılar düşməsin (timeline: səsdən sonra
  // GAP_S + sonluğun artığı + 0,3 s).
  // dil: video_ses.py səsi (Edge səsi, temp, mətnin hazırlanması, ehtiyat) eyni profildən götürür.
  fs.writeFileSync(parts, JSON.stringify({ parts: p.say, max_s: MAX_S - LEAD_S - 1, dil: dil().kod, ...(Array.isArray(p.davam) && p.davam.length === p.say.length ? { davam: p.davam } : {}) }));
  try {
    run(process.env.VIDEO_PYTHON || "python3", [path.join(__dirname, "video_ses.py"), parts, wav, times], { timeout: 600000 });
    const v = JSON.parse(fs.readFileSync(times, "utf8"));
    if (!Array.isArray(v.parts) || v.parts.length !== p.say.length) throw new Error("səs hissələri uyğun deyil");
    return { file: wav, ...v };
  } catch (e) {
    log(`video: səs alınmadı, səssiz hazırlanır — ${String(e.message || e).slice(0, 300)}`);
    return null;
  }
}

// Jurnal üçün səsin adı: vaxtlar.json «motor» — profilin Edge səsi (az: babek → «Babək») və ya ehtiyat SARA.
const sesAdi = m => (m === "sara" ? "SARA" : m === dil().ses.motor ? dil().ses.ad : String(m || "?"));

// <çıxış>.json-dakı xəbər sahələri (TikTok yükləyicisi, PR 8ulduz/8ulduz#293, bunları oxuyur: text — mətn, own — öz videomuzdur).
// own yalnız bu modulun hazırladığı videoda olur: montaj, mətn, səs və dizayn bizimdir; görüntü bank klipi, sahibin görüntüsü və ya
// (2026-11-26-dan, sahibin qərarı) mənbə saytının öz videosudur — mənbə videoda və mətndə göstərilir.
function storyFields(a) {
  const text = clean(a.text || "") || clean(a.summary || "");
  return { id: a.id, own: true, title: clean(a.title), summary: clean(a.summary || ""), text, source: a.source || "", sourceUrl: a.sourceUrl || "",
    // lang: videonun dili (profil) — yükləyicilər (youtube.cjs, tiktok.cjs) mətni bu dilin profilindən yazır.
    category: a.category || "", ...(a.movzu ? { movzu: a.movzu } : {}), ...(a.sahibId ? { sahibId: 1 } : {}), lang: dil().kod, publishedAt: a.publishedAt || "",
    // Maraqlı video (video-maraqli.cjs): növ və saytın keçidi YouTube/TikTok yükləyicisinə (xəbər deyil, paylaşma səhifəsi yoxdur).
    ...(a.kind === "maraqli" ? { kind: "maraqli", url: a.url || "https://8ulduz.az/" } : {}),
    // Dünya videosu (video-dunya.cjs): saytda ayrıca xəbər səhifəsi yoxdur — keçid «Dünya» bölməsinədir.
    ...(a.kind === "dunya" ? { kind: "dunya", url: a.url || "https://8ulduz.az/bolme/dunya/" } : {}),
    // X videosu («Çox baxılan», video-dunya.cjs xHazirla): keçid saytın Videolentinədir.
    ...(a.kind === "x" ? { kind: "x", url: a.url || "https://8ulduz.az/#/videolent" } : {}),
    // Kanal videosu (video-kanal.cjs): sourceUrl Telegram/Instagram postudur — YouTube və TikTok yükləyicisi onu mənbə qaydası ilə ötürür.
    ...(a.kind === "kanal" ? { kind: "kanal", url: a.url || "https://8ulduz.az/", sayt: a.sayt || "" } : {}),
    // Hesab videosu (video-hesab.cjs): növ yükləyicilərə düşməlidir — publishedAt mənbədəki paylaşımın vaxtıdır (həftələr əvvəl ola bilər).
    // 2026-12-01 (iş 46590117336): kind düşmürdü, YouTube/TikTok onu adi xəbər sayıb «12 saatdan köhnədir» ilə ötürürdü; xarici mənbə
    // qaydası və YouTube-un avtomatik dayanması (hesab) da ona tətbiq olunmurdu.
    ...(a.kind === "hesab" ? { kind: "hesab", ...(a.url ? { url: a.url } : {}) } : {}),
    // Kino (video-kino.cjs): növ yükləyicilərə (YouTube ≤ 60 s, TikTok, avtomatik dayanma) və filmin istinadı.
    ...(a.kind === "kino" ? { kind: "kino", ...(a.url ? { url: a.url } : {}), ...(a.film_kredit ? { film_kredit: clean(a.film_kredit) } : {}) } : {}),
    // Qaynar hadisə (sosial-video.cjs qaynarlar): YouTube növbəsində birinci pillə, TikTok düsturunda istisna (2026-11-30: əvvəl
    // video.json-a düşmürdü, yükləyicilər onu görmürdü).
    ...(a.qaynar ? { qaynar: 1 } : {}),
    // Təcili xəbər (video-tecili.cjs): YouTube növbəsində birinci pillə, TikTok arası gözlənmir.
    ...(a.tecili ? { tecili: 1 } : {}),
    ...(a.xeberSon != null ? { xeberSon: a.xeberSon } : {}),
    // Sahibin elementi (növbə: sahib — elementin id-si; hesab siyahısında sahib: true). YouTube 60 s-dən uzun videonu yalnız buna buraxır
    // (Content ID). Bütöv klip (tam) sahib deyil — ayrıca işarədir (meta.tam). 2026-12-06-dək burada tamKlip(a) idi: canlı X-in danışıqlı
    // klipi (video-dunya yid → tam: true) sahib sayılır, 61–120 s-lik yad klip YouTube-a gedirdi (koordinator: sahibin qaydasının pozuntusu;
    // ölçü işləri 47643280714, 47642680932 — 3 dəqiqə qaydasında 176 s-dək olardı).
    ...(a.sahibId || a.sahib === true || (typeof a.sahib === "string" && a.sahib) ? { sahib: 1 } : {}),
    // Dayandırılmış sahib elementi (video-sahib.json «dayan»; yalnız önizləmədə hazırlanır): hər paylaşım addımı (sosial-video paylas,
    // youtube.cjs, tiktok.cjs, veb-video.cjs) bu işarəni görüb dayanır (koordinator/audit-sosial, 2026-12-02 — ikinci bağlılıq).
    ...(a.dayan ? { dayan: String(a.dayan).slice(0, 240) } : {}),   // sahibin seçimi (tam): YouTube/TikTok pillə və düsturdan istisna (video-material)
    ...(Array.isArray(a.hashtags) && a.hashtags.length ? { hashtags: a.hashtags.slice(0, 3) } : {}) };   // YouTube/TikTok yükləyicisi oxuyur
}

// Mənbənin öz videosu (video-menbe.cjs, sahib 2026-11-26): fayl oxunursa, videodursa və kifayət qədər uzun və iridirsə fon odur.
// Telefon çəkilişinin fırlanma nişanı nəzərə alınır (ffmpeg kadrı özü çevirir: ölçü də çevrilmiş olmalıdır).
const MENBE_MIN_S = 4, MENBE_MIN_PX = 240, KLIP_PENCERE_S = MAX_S;   // mənbə klipinin işlənən pəncərəsi = ümumi hədd (180 s; 2026-12-06-dək 59)
function menbeKlip(file) {
  try {
    const j = JSON.parse(run("ffprobe", ["-v", "error", "-show_entries", "format=duration:stream=codec_type,width,height:stream_tags=rotate:stream_side_data=rotation", "-of", "json", file]));
    const v = (j.streams || []).find(x => x.codec_type === "video");
    if (!v) return null;
    const rot = Math.abs(Number(v.side_data_list?.find(d => d.rotation != null)?.rotation ?? v.tags?.rotate ?? 0)) % 180 === 90;
    const w = rot ? v.height : v.width, h = rot ? v.width : v.height, dur = Number(j.format?.duration) || 0;
    return w >= MENBE_MIN_PX && h >= MENBE_MIN_PX && dur >= MENBE_MIN_S ? { file, w, h, dur } : null;
  } catch { return null; }
}
// menbeKlip niyə null qaytardı — jurnal və seçimdəki erkən rədd üçün (iş 46302890178: Telegram faylı 204×360).
function menbeKlipXeta(file) {
  try {
    const j = JSON.parse(run("ffprobe", ["-v", "error", "-show_entries", "format=duration:stream=codec_type,width,height:stream_tags=rotate:stream_side_data=rotation", "-of", "json", file]));
    const v = (j.streams || []).find(x => x.codec_type === "video");
    if (!v) return "faylda video axını yoxdur";
    const rot = Math.abs(Number(v.side_data_list?.find(d => d.rotation != null)?.rotation ?? v.tags?.rotate ?? 0)) % 180 === 90;
    const w = rot ? v.height : v.width, h = rot ? v.width : v.height, dur = Number(j.format?.duration) || 0;
    if (w < MENBE_MIN_PX || h < MENBE_MIN_PX) return `klip ${w}×${h} — ən azı ${MENBE_MIN_PX} px olmalıdır`;
    if (dur < MENBE_MIN_S) return `klip ${dur.toFixed(1)} s — ən azı ${MENBE_MIN_S} s olmalıdır`;
    return "";
  } catch (e) { return `fayl oxunmadı (${String(e?.message || e).slice(0, 80)})`; }
}

// Xəbərin şəkli (video-sekil.cjs) → hərəkətli kadr: şəkil bütün kadrı doldurur (sahib, 2026-11-24: «video tam kart boyu olmalıdır»),
// üstündə yavaş yaxınlaşma (yaxin), uzaqlaşma (uzaq) və ya yana sürüşmə (sag, sol). Üfüqi şəklin hündürlüyü kadrın hündürlüyünə
// çatdırılır və pəncərə onun ortasında yavaş sürüşür (SEKIL_PX_S — ~2 px/kadr, titrəmir); şaquli şəkil kadrı doldurur və yaxınlaşır
// (zoompan 2× ölçüdə — tam piksel addımında titrəməsin). Hər şəkil əvvəlcə ayrıca qısa mp4-ə çevrilir, sonra adi klip kimi montaja
// gedir (shotPlan: kadrlar şəkillər arasında növbə ilə, hər dəfə hərəkətin qaldığı yerdən). Şəkil azdırsa (1–2) eyni şəkil başqa
// hərəkətlə təkrarlanır — kadr yenə 3–6 s-dən bir dəyişir.
const SEKIL_MIN_KLIP = 3, SEKIL_ZOOM = 0.12, SEKIL_PX_S = 60;
const HEREKET = { genis: ["sag", "yaxin", "sol", "uzaq"], dar: ["yaxin", "uzaq"] };
function sekilFilter(s, d, motion) {
  const N = Math.max(1, Math.round(d * FPS)), q = `on/${N}`;
  if (motion === "sag" || motion === "sol") {
    const sw = Math.max(W, Math.round(H * s.w / s.h / 2) * 2), span = Math.min(sw - W, Math.round(SEKIL_PX_S * d)), x0 = Math.round((sw - W - span) / 2);
    const x = motion === "sag" ? `${x0}+${span}*t/${d.toFixed(2)}` : `${x0 + span}-${span}*t/${d.toFixed(2)}`;
    return `scale=${sw}:${H}:flags=lanczos,crop=${W}:${H}:'min(${sw - W},max(0,${x}))':0,setsar=1`;
  }
  const z = motion === "uzaq" ? `${1 + SEKIL_ZOOM}-${SEKIL_ZOOM}*${q}` : `1+${SEKIL_ZOOM}*${q}`;
  return `scale=${2 * W}:${2 * H}:force_original_aspect_ratio=increase:flags=lanczos,crop=${2 * W}:${2 * H},`
    + `zoompan=z='${z}':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=1:s=${W}x${H}:fps=${FPS},setsar=1`;
}
// sekiller: [{ file, w, h }] (mütləq yol). Qaytarır: montajın klipləri [{ file, w: W, h: H, dur, sekil }].
function sekilKlipleri(sekiller, D, dir, opt = {}) {
  const list = [];
  for (let k = 0; list.length < Math.max(SEKIL_MIN_KLIP, sekiller.length) && k < 12; k++) {
    const s = sekiller[k % sekiller.length], genis = s.w / s.h > KLIP_SAQULI, m = HEREKET[genis ? "genis" : "dar"];
    list.push({ s, motion: m[(k % sekiller.length + Math.floor(k / sekiller.length)) % m.length] });
  }
  const d = Math.round((D / list.length + 1.5) * 100) / 100;
  return list.map(({ s, motion }, i) => {
    const file = path.join(dir, `sekil-klip-${i + 1}.mp4`);
    (opt.run || run)("ffmpeg", ["-hide_banner", "-loglevel", "error", "-y", "-loop", "1", "-framerate", String(FPS), "-t", d.toFixed(2), "-i", s.file,
      "-vf", `${sekilFilter(s, d, motion)},format=yuv420p`, "-t", d.toFixed(2), "-r", String(FPS), "-c:v", "libx264", "-preset", "veryfast", "-crf", "16", "-an", file],
    { cwd: dir, timeout: 300000 });
    return { file, w: W, h: H, dur: d, sekil: motion };
  });
}

function probe(file) {
  const j = JSON.parse(run("ffprobe", ["-v", "error", "-show_entries", "format=duration,size:stream=codec_type,codec_name,width,height,pix_fmt,r_frame_rate,sample_rate,channels", "-of", "json", file]));
  const v = j.streams.find(s => s.codec_type === "video") || {}, a = j.streams.find(s => s.codec_type === "audio") || {};
  return { duration: Number(j.format.duration), bytes: Number(j.format.size), width: v.width, height: v.height, vcodec: v.codec_name, pix: v.pix_fmt, fps: v.r_frame_rate, acodec: a.codec_name, rate: Number(a.sample_rate), channels: a.channels };
}

// Bir xəbər → mp4 (+ .json, .jpg). opt: { voice: false, log, policy, cats }.
async function render(a, out, opt = {}) {
  if (a.ortuk) a = { ...a, ortuk: require("./video-ortuk.cjs").yalnizLoqo(a.ortuk) };
  const log = opt.log || console.log;
  // Sərt qapı (koordinator, 2026-12-01; video-qayda.cjs usaqZorakiliq): uşaqlara zorakılıq haqqında xəbərdən video hazırlanmır — hansı
  // yoldan gəlsə də (seçim onu artıq ötürür; bu, montajın sığortasıdır).
  const usq = process.env.QADAGA !== "0" ? require("./video-qayda.cjs").qadaganMetn(a.title, a.text, a.summary, a.esli?.metn, a.izah) : "";
  if (usq) throw qapiXeta(`sərt qapı: ${usq}`);
  let policy = opt.policy, cats = opt.cats;
  if (!policy || !cats) {
    const app = require("./topics.cjs").loadApp(ROOT);    // qayda faylı oxunmasa xəta: video olmur
    // Dünya və X videoları (kind): mənbə lentin siyahısında deyil — xarici mənbə qaydası (topics.cjs xariciPozur). Kanal videosu
    // (video-kanal.cjs): mənbə siyahıdakı saytdır, ünvanı isə Telegram/Instagram postudur — qayda saytın öz ünvanı (sayt) ilə yoxlanır.
    policy ||= x => (x?.kind === "kanal" ? app.policyViolation({ ...x, sourceUrl: x.sayt || "" }) : x?.kind === "dunya" || x?.kind === "x" || x?.kind === "hesab" || x?.kind === "kino" ? app.xariciPozur(x) : app.policyViolation(x));
    cats ||= app.CATS;
  }
  if (policy(a)) throw qapiXeta(`xəbər saytın qaydasından keçmir: ${clean(a.title)}`);
  if (a.qisa && policy({ ...a, title: a.qisa })) a = { ...a, qisa: "" };   // qısa başlıq da qaydadan keçir (qırmızı xətt 2)
  if (a.text && policy({ ...a, summary: a.text })) throw qapiXeta("izah saytın qaydasından keçmir");
  out = path.resolve(out);
  // Fon klipləri (video-ssenari.cjs goruntu()): çıxış qovluğuna görə yol; olmayan fayl atılır.
  // Ölçü ffprobe ilə oxunur (üfüqi klip ağıllı kəsimlə doldurur, clipFilter); oxunmasa klip ortadan doldurulur.
  const base = opt.base || path.dirname(out);
  if (a.ehtiyat && a.menbeVideo?.url && !(a.menbeVideo.file && fs.existsSync(path.resolve(base, a.menbeVideo.file)))) {
    const file = path.join(base, "menbe.mp4");
    try {
      const c = new AbortController(), timer = setTimeout(() => c.abort(), 20000);
      const r = await fetch(a.menbeVideo.url, { signal: c.signal, redirect: "follow" });
      clearTimeout(timer);
      if (!r.ok) throw new Error("HTTP " + r.status);
      const b = Buffer.from(await r.arrayBuffer());
      if (b.length < 50000) throw new Error("fayl qısadır");
      fs.writeFileSync(file, b);
      a = { ...a, menbeVideo: { ...a.menbeVideo, file: "menbe.mp4" }, yalnizReal: true };
      fs.writeFileSync(path.join(base, "xeber.json"), JSON.stringify(a, null, 1));
      log(`video: ehtiyat faylı — ${(b.length / 1e6).toFixed(1)} MB`);
    } catch (e) { log(`video: ehtiyat faylı alınmadı — ${String(e?.message || e).slice(0, 120)}`); }
  }
  if (a.ehtiyat && !(a.menbeVideo?.file && fs.existsSync(path.resolve(base, a.menbeVideo.file)))) {
    const MV = require("./video-menbe.cjs");
    let mv = null;
    try {
      mv = await Promise.race([
        MV.menbeVideo(a, "", { env: process.env, log, dir: base }),
        new Promise((_, rej) => setTimeout(() => rej(new Error("25 s")), 25000)),
      ]);
    } catch (e) { log(`video: ehtiyat endirmə — ${String(e?.message || e).slice(0, 120)}`); }
    if (mv?.file) { a = { ...a, menbeVideo: mv, yalnizReal: true }; try { fs.writeFileSync(path.join(base, "xeber.json"), JSON.stringify(a, null, 1)); } catch {} }
  }
  let clips = (Array.isArray(a.klipler) ? a.klipler : []).map(f => path.resolve(base, String(f))).filter(f => fs.existsSync(f))
    .map(file => { try { const m = probe(file); return { file, w: m.width || 0, h: m.height || 0, dur: m.duration || 0 }; } catch { return { file }; } });
  let menbe = clean(a.goruntuMenbe) || "Pexels";
  // Mənbənin öz videosu varsa və oxunursa görüntü odur (bank klipləri yalnız ehtiyatdır); videoda «Görüntü: <mənbə>» yazılır.
  const mvFile = a.menbeVideo?.file ? path.resolve(base, String(a.menbeVideo.file)) : "";
  const mv = mvFile && fs.existsSync(mvFile) ? (opt.menbeKlip || menbeKlip)(mvFile) : null;
  if (mv) { clips = [mv]; menbe = clean(a.menbeVideo.kredit) || clean(a.source) || menbe; a = { ...a, goruntuMenbe: menbe }; }
  // İç zolaq (sahib, 2026-12-06: «bəzi videolar çox kiçik olur»): mənbə faylının içindəki qara/bulanıq zolaq kəsilir — kadra real görüntü
  // yerləşir. Klipin ölçüsü (w, h) real görüntününkü olur; c.ic — ffmpeg-in kəsimi (clipFilter, focusOf) və qutuların çevrilməsi üçün.
  if (mv) {
    const ic = !a.ortuk?.danisiq?.length && (opt.icZolaq || icZolaqOf)(mv, { cwd: path.dirname(out) });
    if (ic) {
      log(`video: iç zolaq — mənbə ${mv.w}×${mv.h}, real görüntü ${ic.w}×${ic.h} (x ${ic.x}, y ${ic.y}; faylın ${ic.pay}%-i, sərhəd ${Math.round(ic.xett * 100)}% düz) — zolaq kəsilir`);
      Object.assign(mv, { w: ic.w, h: ic.h, ic });
    }
  }
  // Yalnız real kadr (sahib, 2026-11-29; sosial-video.cjs realKadr): hadisə videosu şəkil, kart və ya bank klipi ilə hazırlanmır.
  // Ehtiyat pilləsi mənbədə bağlıdır (koordinator, 2026-11-30; iş 46302890178 — kanal videosunun Telegram faylı 204×360 idi, montaj onu
  // atıb xəbər kartı ilə hazırladı): mənbə videosu gəlibsə və ya video real kadr növüdürsə (kanal, X, dünya, hesab), klip oxunmayanda,
  // kiçik və ya qısa olanda şəkil/kart pilləsinə düşmür. Yalnız xidmət xəbəri (xidmet) və VIDEO_REAL=0.
  const realNov = ["kanal", "x", "dunya", "hesab"].includes(a.kind) || ["kanal", "x", "dunya", "hesab"].includes(a.tur);
  if (!mv && (a.yalnizReal || ((mvFile || realNov) && !a.xidmet && process.env.VIDEO_REAL !== "0"))) {
    const sebeb = mvFile ? (fs.existsSync(mvFile) ? menbeKlipXeta(mvFile) : "fayl yoxdur") : "mənbə videosu yoxdur";
    throw qapiXeta(`hadisənin real videosu montajda işlənmir (${sebeb}) — şəkil, kart və bank klipi ilə video hazırlanmır (VIDEO_REAL=0 açır)`);
  }
  if (!mv && mvFile) log(`video: mənbənin videosu oxunmadı və ya qısadır — ${clips.length ? "saytın öz görüntüsü ilə" : "xəbərin şəkli və ya xəbər kartı ilə"} (VIDEO_REAL=0 və ya xidmət xəbəri)`);
  // Xəbərin real şəkilləri (video-sekil.cjs): mənbə videosu və klip yoxdursa görüntü onlardır (yavaş yaxınlaşma/sürüşmə, sekilKlipleri);
  // onlar da yoxdursa xəbər kartı (assTund). «Görüntü: <mənbə>» — şəkli verən sayt.
  const sekiller = mv || clips.length ? [] : (Array.isArray(a.sekiller) ? a.sekiller : [])
    .map(x => ({ ...x, file: path.resolve(base, String(x?.file || "")) })).filter(x => x.file && fs.existsSync(x.file))
    .map(x => { if (x.w > 0 && x.h > 0) return x; try { const m = probe(x.file); return { ...x, w: m.width, h: m.height }; } catch { return null; } })
    .filter(x => x && x.w > 0 && x.h > 0);
  if (sekiller.length) { menbe = clean(a.goruntuMenbe) || clean(a.source) || "Mənbə"; a = { ...a, goruntuMenbe: menbe }; }
  // Hal şəkilçisi (dil-qrammatika.cjs; sahib, 2026-12-08: Şanlıurfa — «xəstəxana çatdırıb» → «xəstəxanaya çatdırıb»): başlıq, qısa başlıq və
  // paylaşım mətni (video.json → IG/FB/YouTube təsviri) montajdan əvvəl düzəldilir.
  {
    const GQ = require("./dil-qrammatika.cjs"), d = {}, giris = {};
    for (const k of ["title", "qisa", "text"]) if (typeof a?.[k] === "string" && a[k]) giris[k] = a[k];
    const r = await GQ.duzelt(giris, { gemini: GQ.geminiOf({ env: process.env, log }), log });
    for (const z of r.duzelis) { d[z.sahe] = r.obj[z.sahe]; log(`video: qrammatika (${z.yol}) — ${z.sahe}: «${z.evvel}» → «${z.sonra}»`); }
    if (Object.keys(d).length) a = { ...a, ...d };
  }
  const p = prepare(a, { cats, footage: clips.length > 0 || sekiller.length > 0 });
  if (mv) {
    p.sabitBlok = SABIT;
    p.head = sabitBasliq(p.head.lines.join(" "));
    if (!p.head) throw qapiXeta("8ulduz.az başlığı bloka sığmır");
    p.menbe = false;
    p.film = null;
  }
  p.cagiris = !mv && cagirisQolu(opt.now ?? Date.now());
  // klip_boyu (X videosu): video ən azı klipin uzunluğu qədər (həddə qədər) davam edir — baxılan şey görüntünün özüdür.
  if (mv && Number(a.klip_boyu) > 0) p.min_s = Math.min(mv.dur, Number(a.klip_boyu));
  // Oxunuş sınağı (sahib, 2026-11-29; video_qrup.py): diktorsuz qolda mənbənin öz səsi gedir, video klip boyudur. Azərbaycanca danışıqda
  // (qrup 1) ekranda yalnız başlıq zolağı qalır — danışıq özü danışır, şərh paylaşım mətnindədir; başqa qollarda şərh yazı ilə gedir.
  // Real klip (mənbə videosu): video onun öz uzunluğundadır — klip dövrə vurmur (0,25 s ehtiyat: son kadr təkrarlanmasın).
  if (mv && mv.dur > 0) p.max_s = Math.max(1, mv.dur - 0.25);
  // Hadisə klipi (mənbə, X, kanal, dünya, hesab, qaynar; timeline klipPlani): klip axıradək açıq görünür, sonluq ondan sonra donmuş son
  // kadrdadır; klip həddən uzundursa sonu saxlanır. Sonun yuxarı həddi kadr yoxlamasının pəncərəsidir (video-menbe.cjs KADR_PENCERE_S,
  // yad örtük tapması — ilk 59 s): yoxlanmamış hissə göstərilmir. Xidmət videoları (hava, tıxac, valyuta) əvvəlki qaydadadır.
  // 3 dəqiqə qaydası (sahib, 2026-12-06: «Heç bir video yarımçıq kəsilməsin. qayda budur. 3 dəq razıyam-istənilən video.»): hər real klip bütövdür (əvvəl yalnız sahib/tam).
  const tamK = Boolean(mv && mv.dur > 0 && !a.xidmet && a.tur !== "hava");
  if (tamK && mv.dur - 0.25 > SAHIB_MAX_S + 0.01) throw qapiXeta(`klip ${mv.dur.toFixed(1)} s — 3 dəqiqədən uzundur, yarımçıq kəsilmir (sonluqla ${TAM_MAX_S} s-ə ən çox ${SAHIB_MAX_S} s-lik klip sığır)`);
  const pencere = tamK ? require("./video-menbe.cjs").TAM_PENCERE_S : KLIP_PENCERE_S;
  if (mv && mv.dur > 0 && !a.xidmet && a.tur !== "hava") p.klip_s = Math.max(1, Math.min(mv.dur - 0.25, pencere));
  // Bütöv klip: mətnin uzunluğundan asılı olmayaraq klip başdan sona (TAM_MAX_S-ə sığdığı qədər) göstərilir.
  if (tamK) { p.tam = true; p.tamMax = TAM_MAX_S; p.min_s = p.klip_s; log(`video: bütöv klip (${a.sahib === true ? "sahibin seçimi" : "3 dəqiqə qaydası"}) — ${mv.dur.toFixed(1)} s, başdan sona, video ən çox ${TAM_MAX_S} s`); }
  // Xarici danışığın tam tərcüməsi (sahib, 2026-12-01: «Axıra qədər bütün tərcümə verilməlidir ki, mənası olsun videonun»; seçim —
  // video-material — xeber.json-a danışığın vaxtına bağlı tərcüməni yazır): Babək yox, orijinal səs; altyazılar seqmentlərin vaxtı ilə
  // (≤ 8 s, ≤ 2 sətir); klip başdan göstərilir, yalnız danışıqdan sonrakı səssiz quyruq kəsilir. Qrup 2-də tərcümə yoxdursa, əhatəsi
  // TERCUME_EHATE-dən azdırsa və ya danışıq göstərilən pəncərədən uzundursa video hazırlanmır. VIDEO_TERCUME=0 qapını söndürür.
  // Montajda ölçülmüş dil seçimdəki yazıdan üstündür. Köhnə tərcümə qrup 2 üçün dil sübutu ola bilməz.
  const ozDil = tercumesiz(a.ses_qrup?.dil || a.yazi_dil || a.esli?.yazi_dil);
  const xarici = a.ses_qrup?.grup === 2 && !ozDil;
  const tc = mv && !ozDil ? tercumeOxu(a.tercume) : null;
  if (mv && ozDil && menbeSesli(a)) a = { ...a, orijinal_ses: true, ses: false, yalniz_basliq: true };
  if (mv && xarici && process.env.VIDEO_TERCUME !== "0" && process.env.VIDEO_SES_QRUP !== "0") {
    if (!tc) throw qapiXeta(`xarici dildə danışıq (${a.ses_qrup.sebeb || a.ses_qrup.dil || "?"}) — tam tərcümə yoxdur: video hazırlanmır`);
    // Diktorsuz qalan sətirlər əhatəyə tərcümə kimi sayılmır, amma danışığın özü göstərilir: tərcümə + diktorsuz ≥ TERCUME_EHATE, tərcümənin
    // özü isə ən azı DIKTORSUZ_EHATE (video-yazi.cjs DIKTORSUZ.ehate) — video tərcüməsiz qalmasın.
    const dzPay = tc.diktorsuz_pay || 0;
    if (tc.ehate + dzPay < TERCUME_EHATE - 1e-9 || (dzPay > 0 && tc.ehate < DIKTORSUZ_EHATE - 1e-9)) throw qapiXeta(`tərcümə danışığın ${Math.round(tc.ehate * 100)}%-ni əhatə edir${dzPay > 0 ? ` (+ diktorsuz ${Math.round(dzPay * 100)}%)` : ""} (ən az ${TERCUME_EHATE * 100}%) — video hazırlanmır`);
    const sonDanisiq = tc.seqmentler.at(-1).s;
    // Fayl bütöv göstərilirsə (pəncərəyə sığır; klip_s = dur − 0,25 yalnız son kadrın təkrarlanmaması üçündür) danışıq faylın sonunda kəsilə
    // bilər — mənbədə nitq faylın sonuna qədərdir (audit-sosial, 2026-12-02, Ms. Rachel, iş 46876561262: danışıq 68,4 s, fayl 68,3 s,
    // pəncərə 68,05 s — qapı həmişə düşürdü). Onda hədd faylın özüdür: faylda olan bütün danışıq göstərilir. Seqment faylın sonundan
    // TERCUME_FAYL_ARTIQ_S-dən çox kənara çıxırsa vaxtlar faylla uyğun deyil — video hazırlanmır. Fayl pəncərədən uzundursa qayda eynidir.
    const butov = mv.dur - 0.25 <= pencere;
    if (butov && sonDanisiq > mv.dur + TERCUME_FAYL_ARTIQ_S) throw qapiXeta(`danışıq ${sonDanisiq.toFixed(1)} s-ə qədərdir, fayl ${mv.dur.toFixed(1)} s — tərcümənin vaxtları faylla uyğun deyil, video hazırlanmır`);
    if (butov && sonDanisiq > (p.klip_s || 0) + 0.1) log(`video: danışıq faylın sonunda kəsilir (${sonDanisiq.toFixed(1)} s, fayl ${mv.dur.toFixed(1)} s) — fayl bütöv göstərilir, faylda olan bütün danışıq tərcümə ilə`);
  }
  // Diktor yalnız xəbərdə (diktorluNov; sahib, 2026-12-07): xəbər olmayan real klipdə diktor yoxdur — klipin öz səsi, ekranda izah yazısı
  // (p.chunks, oxuma sürəti ilə); xarici danışıq diktorla yox, altyazı ilə (tercumeParcala, danışığın anında — klipPlani p.tercumeVaxt).
  const envD = opt.env || process.env, diktorsuz = Boolean(mv && p.klip_s > 0 && (!diktorluNov(a, envD) || (tc && !dublajNov(a, envD))));
  const novAd = menbeSesli(a) ? "klipin öz səsi var — qlobal qayda: diktor yoxdur" : `xəbər deyil (${a.tur || "xeber"}${a.movzu ? `, ${a.movzu}` : ""})`;
  if (diktorsuz && tc && !kinoMu(a)) {
    const parca = tercumeParcala(tc.seqmentler, TERCUME);
    p.chunks = parca.map(x => x.az); p.say = [...p.chunks, p.say.at(-1)]; p.davam = p.say.map(() => false);
    p.tercumeVaxt = parca.map(x => [x.b, x.s]); p.klip_bas = 0;
    a = { ...a, orijinal_ses: true, ses: false };
    delete a.yalniz_basliq;
    log(`video: ${novAd} — diktorsuz; tərcümə (${tc.dil || "?"}) altyazı ilə: ${tc.seqmentler.length} seqment → ${parca.length} altyazı, əhatə ${Math.round(tc.ehate * 100)}%`);
  } else if (diktorsuz) {
    a = { ...a, orijinal_ses: true, ses: false };
    log(`video: ${novAd} — diktorsuz: klipin öz səsi, ekranda izah yazısı (${p.chunks.length} hissə)`);
  }
  // Altyazı yoxdur (sahib, 2026-12-06) — yalnız xəbərdə: tərcümə diktorla oxunur (DUBLAJ, dublajPlan) — orijinal səs altda, ekranda yazı yoxdur.
  if (tc && p.klip_s > 0 && !p.tercumeVaxt && !kinoMu(a)) {
    p.chunks = []; p.say = [p.say.at(-1)]; p.davam = [false]; p.klip_bas = 0;
    p.dublaj = tc.seqmentler;
    a = { ...a, orijinal_ses: true, ses: false };
    delete a.yalniz_basliq;
    log(`video: tərcümə (${tc.dil || "?"}) — ${tc.seqmentler.length} seqment diktorla, əhatə ${Math.round(tc.ehate * 100)}%${tc.diktorsuz_pay ? ` + diktorsuz ${Math.round(tc.diktorsuz_pay * 100)}% (orijinal səs)` : ""}, danışıq ${tc.seqmentler[0].b.toFixed(1)}–${tc.seqmentler.at(-1).s.toFixed(1)} s`);
  }
  let orijinal = Boolean(a.orijinal_ses && mv);
  let origAudio = "", qisaKlip = false;
  if (orijinal) {
    p.min_s = Math.min(mv.dur, p.tamMax || MAX_S);
    if (a.yalniz_basliq) p.chunks = [];
    try { if ((opt.probe || probe)(mv.file).acodec) origAudio = mv.file; } catch {}
  }
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "video-xeber-"));
  try {
    const wantVoice = !orijinal && (opt.voice ?? (a.ses !== false && process.env.VIDEO_SES !== "0"));
    let v = wantVoice ? voice(p, dir, log) : null;
    let tl = timeline(p, v);
    // Oxunuşun ≥ 3 cümləsi klipə sığmır: video oxunuşsuz — orijinal səs, ekranda başlıq, şərh paylaşım mətnində (oxunuş sınağının
    // hesabatında «qısa klip» ayrıca sayılır, A/B-ni pozmur).
    // Xarici dildə danışıq (qrup 2; koordinator, 2026-11-30, iş 46350760548 — ingiliscə mətbuat konfransı 0 altyazı ilə getdi): oxunuş
    // sığmırsa video tərcüməsiz getmir — orijinal səs + azərbaycanca yazı (sınağın «altyazi» qolu kimi); yazı da sığmırsa video hazırlanmır.
    if (v && mv && tl.cumle < CUMLE_MIN) {
      log(`video: klip ${mv.dur.toFixed(1)} s — oxunuşun ${tl.cumle} cümləsi sığır (ən az ${CUMLE_MIN}): oxunuşsuz, orijinal səs${xarici ? " + azərbaycanca yazı (xarici danışıq)" : ""}`);
      orijinal = true; qisaKlip = true; v = null;
      try { if (probe(mv.file).acodec) origAudio = mv.file; } catch {}
      if (!xarici) { p.chunks = []; p.say = [p.say.at(-1)]; p.davam = [false]; }
      p.min_s = p.klip_s || p.max_s;
      tl = timeline(p, null);
    }
    // Altyazı yoxdur (2026-12-06): oxunuşsuz və diktorsuz xarici danışıq tərcüməsiz qalardı — video hazırlanmır.
    if (xarici && !v && !p.dublaj && !p.tercumeVaxt && process.env.VIDEO_SES_QRUP !== "0")
      throw qapiXeta(`xarici dildə danışıq (${a.ses_qrup.sebeb || a.ses_qrup.dil || "?"}) — klipə nə oxunuş, nə azərbaycanca yazı sığır: tərcüməsiz video hazırlanmır`);
    // Real klip ən az 20 s — X, dünya, hesab (sahib, 2026-12-06; video-menbe.cjs realMinS): klip uzadılmır, qısa kliplər birləşdirilmir.
    // Son qapıdır (X və dünya yolu erkən, hesab siyahıda ötürür); xarici danışığın tərcümə qapılarından sonradır — onların səbəbi öndədir.
    const realMin = require("./video-menbe.cjs").realMinS(a);
    if (mv && mv.dur > 0 && realMin && mv.dur < realMin) throw qapiXeta(require("./video-menbe.cjs").qisaKlip(mv.dur, realMin));
    // Səs sərhədi (video-serhed.cjs; sahib, 2026-11-30, Flora Kərimova: «söz yarıyarımçıq qalmasın»): mənbənin səsi eşidiləndə klipin başı
    // və sonu söz/misra ortasındadırsa ən yaxın fasiləyə çəkilir, səs yumşaq sönür; fasilə yoxdursa video hazırlanmır. VIDEO_SERHED=0 söndürür.
    let serhed = null;
    // Bütöv klip başdan sona göstərilirsə (klipBas 0) başı və sonu mənbənin öz başı və sonudur — sərhəd onları içəri çəkməz (iş 46664465464,
    // «Dog»: 104 s-lik klipin yalnız 3,6–50,6 s-i göstərildi). Başı düşən uzun tam klipdə sərhəd adi qaydadadır.
    const butov = p.tam && tl.klipBas < 0.05;
    if (butov && origAudio && !v && tl.klipSon > 0) log(`video: səs sərhədi — bütöv klip, başı və sonu mənbənindir (0,0–${tl.klipSon.toFixed(1)} s), kəsilmir`);
    if (origAudio && !v && tl.klipSon > 0 && !butov && (opt.env || process.env).VIDEO_SERHED !== "0") {
      const w = [tl.klipBas, r2(tl.klipBas + tl.klipSon)], sozler = Array.isArray(a.ses_qrup?.sozler) ? a.ses_qrup.sozler : null;
      serhed = (opt.serhedFn || (win => SR.serhed(SR.enerji(mv.file, win[0], win[1]), sozler, win)))(w);
      log(SR.setir(serhed, w, { sozSay: sozler ? sozler.length : null }));
      if (serhed.redd) throw qapiXeta(`səs sərhədi: ${serhed.sebeb} — video hazırlanmır`);
      if (serhed.deyisdi) {
        p.klip_s = serhed.son; p.klip_bas = serhed.bas; p.serhedli = true; p.min_s = r2(serhed.son - serhed.bas);
        tl = timeline(p, null);
      }
      tl.giris = serhed.girisS; tl.sonme = serhed.sonmeS;
    }
    // Səhnə sərhədi (video-serhed.cjs sahneSerhedi; 2026-12-06): başı düşən klipin başı səs sərhədi ilə tərpənməyibsə (danışıq yoxdur və ya
    // səs sərhədi yoxlanmayıb) ilk SAHNE.irəli saniyədəki səhnə dəyişikliyinə çəkilir — sonu dəyişmir. VIDEO_SAHNE=0 söndürür.
    if (mv?.file && !butov && tl.klipSon > 0 && tl.klipBas > 0.05 && !p.serhedli && (opt.env || process.env).VIDEO_SAHNE !== "0") {
      const bas0 = tl.klipBas, t = (opt.sahneFn || (b => SR.sahneSerhedi(mv.file, b)))(bas0);
      if (t != null && t > bas0) {
        const son0 = r2(bas0 + tl.klipSon);
        p.klip_bas = t; p.klip_s = son0; p.min_s = r2(son0 - t);
        tl = timeline(p, null);
        log(`video: səhnə sərhədi — klipin başı ${bas0.toFixed(1)} s-dən səhnə dəyişikliyinə (${t.toFixed(1)} s) çəkildi, sonu ${son0.toFixed(1)} s qalır`);
      } else log(`video: səhnə sərhədi — başdan sonrakı ${SR.SAHNE.irəli} s-də səhnə dəyişikliyi yoxdur, klip ${bas0.toFixed(1)} s-dən başlayır`);
    }
    // 3 dəqiqə qaydası (sahib, 2026-12-06): real klip heç bir yolda yarımçıq getmir — başı düşmür, sonu (dur − 0,5 s-dən çox) kəsilmir. Plan
    // sığmırsa (məs. sonluq oxunuşu uzundur və 176 s-lik klipi 180 s-ə sığdırmaq üçün başı düşərdi) video hazırlanmır — növbəti namizəd.
    if (tamK && tl.klipSon > 0 && (tl.klipBas > 0.05 || tl.klipBas + tl.klipSon < mv.dur - 0.5))
      throw qapiXeta(`klip ${mv.dur.toFixed(1)} s bütöv sığmır (göstərilən ${tl.klipBas.toFixed(1)}–${(tl.klipBas + tl.klipSon).toFixed(1)} s) — yarımçıq kəsilmir: video hazırlanmır`);
    // Çərçivə (cerceve): mənbə klipinin üz qutuları — üz 9:16 pəncərəyə tam sığırsa kəsim, yoxsa (üz yoxdur, bilinmir) tam en.
    // Plan dəyişməsi yalnız üz varsa yoxlanır (üz yoxdursa onsuz da tam en).
    const faydali = mv && goruntuMuddeti(mv.dur, tl);
    const planN = mv && fitsWide(mv) && a.ortuk?.uzler?.length ? (opt.planDeyisir || planDeyisir)(mv.file) : 0;
    const uzBilgi = mv && Array.isArray(a.ortuk?.uzler) ? { file: mv.file, uzler: a.ortuk.uzler, plan: planN } : null;
    p.tamNitq = tamNitqPlan(mv, a.ortuk, p);
    let uzQerar = mv ? cerceve(mv, uzBilgi ? uzBilgi.uzler : null, { plan: planN }) : null;
    if (mv && a.ortuk?.danisiq?.length) uzQerar = ortukKlip(uzQerar, { sil: [], danisiq: a.ortuk.danisiq }, p, true);
    const uzFaiz = uzQerar?.tamEn ? kesimFaizi({ ...uzQerar, blokUst: blok(p).fadeTop, kadrAlt: blok(p).lineTop }) : 0;
    if (uzQerar) log(`video: çərçivə — ${uzQerar.tamEn ? (uzFaiz ? `tam en, artıq hündürlüyün ${uzFaiz}%-i kəsilir` : "kadr kəsilmir, tam en (bulanıq fon)") : "9:16 pəncərə üzü tam içinə alır"}: ${uzQerar.uzSebeb}`);
    if (sekiller.length) clips = (opt.sekilKlipleri || sekilKlipleri)(sekiller, tl.duration, dir);
    // Diktorlu tərcümə (DUBLAJ): bütün seqmentlər bir faylda (video_ses.py — hissələrin vaxtı ilə), sonra hər biri öz anına; səs alınmasa və
    // ya sığmasa video hazırlanmır (tərcüməsiz xarici danışıq getmir).
    let dublaj = null;
    if (p.dublaj) {
      if (!origAudio) throw qapiXeta("diktorlu tərcümə: klipin səsi yoxdur — video hazırlanmır");
      const dv = (opt.dublajSes || (segs => voice({ say: segs.map(s => s.az) }, dir, log)))(p.dublaj);
      if (!dv?.file || !Array.isArray(dv.parts)) throw qapiXeta("diktorlu tərcümə: diktorun səsi alınmadı — tərcüməsiz video hazırlanmır");
      const pl = dublajPlan(p.dublaj, nitqAraligi(dv.file, dv.parts), { bas: tl.klipBas || 0, son: tl.klipSon > 0 ? tl.klipSon : tl.duration });
      if (pl.xeta) throw qapiXeta(`diktorlu tərcümə: ${pl.xeta}`);
      dublaj = { file: dv.file, plan: pl.plan };
      const sur = pl.plan.filter(q => q.tempo > 1);
      log(`video: diktorlu tərcümə — ${pl.plan.length} seqment öz anında, orijinal səs altda (${DUBLAJ.duck})${sur.length ? `; ${sur.length} seqment sürətləndi (ən çox ${Math.max(...sur.map(q => q.tempo)).toFixed(2)}×)` : ""}`);
    }
    fs.mkdirSync(path.dirname(out), { recursive: true });
    // Oxunuşlu videoda klipin öz səsi oxunuşdan sonra (klipSesAraligi): klipin səs axını varsa.
    let klipSes = "";
    if (v && mv?.file && klipSesAraligi(tl)) { try { if (probe(mv.file).acodec) klipSes = mv.file; } catch {} }
    if (klipSes) { const ka = klipSesAraligi(tl); log(`video: oxunuşdan sonra klipin öz səsi — ${ka[0].toFixed(1)}–${ka[1].toFixed(1)} s (klip axıradək gedir)`); }
    const hazir = mv ? path.join(dir, "yoxlama.mp4") : out;
    let sahe;
    const cover_s = Math.round(Math.min(1.5, Math.max(0.3, tl.head[1] - 0.05)) * 100) / 100;
    const VO = require("./video-ortuk.cjs");
    const oxu = mv && process.env.VIDEO_BLOK_UYGUN !== "0" && process.env.GEMINI_API_KEY ? async () => {
      const bizim = VO.assYazilar(ass(p, tl));
      const vaxtlar = VO.qapiVaxtlari({duration:probe(hazir).duration,cover_s},bizim);
      const r = await VO.yoxla(hazir,{bizim,vaxtlar,cehd:1,log,nitq:a.ortuk?.nitq || []});
      if (r.toqqusma) log("video: mənbə yazısı ilə toqquşma, montaj saxlanıldı");
      return r;
    } : null;
    await bloklaMontaj(p,async temir => {
      fs.writeFileSync(path.join(dir, "video.ass"), ass(p, tl));
      let r;
      const berpa = mv && (sahe => {
        r = require("./video-berpa.cjs").berpa({ ...sahe, dir });
        if (!r.ok) throw new Error(r.sebeb || "mənbə kadrı bərpa edilmədi");
        return r.file;
      });
      try {
        const args = ffmpegArgs({ temir, berpa, saheYaz: mv ? q => { sahe = q; } : null, tl, assFile: "video.ass", logo: path.join(ROOT, LOGO.file), voiceFile: v?.file, out: hazir, clips, p, focus: c => focusOf(c, { cwd: dir }), origAudio, klipSes,
          ortuk: mv && { ...a.ortuk, file:mv.file }, uz: uzBilgi, dublaj, tecili: Boolean(a.tecili || a.xeberSon) });
        if (!args) return false;
        if (temir) log("video: OCR qalan mənbə örtüyünü tapdı, orijinal kadrdan təmizlənir");
        await montajEt(args, { cwd: dir, log, son: a.xeberSon, timeout: a.tecili ? TECILI_MONTAJ_MS : MONTAJ_TIMEOUT_MS });
      } finally { r?.temizle?.(); }
    },oxu);
    if (mv) {
      goruntuYoxla(hazir, faydali, sahe);
      fs.copyFileSync(hazir, out);
    }
    // Örtük: başlıq yerinə oturub (hərəkəti 0,3 s), birinci altyazı hələ yoxdur — səs və altyazı tl.head[1]-də (LEAD_S) başlayır.
    const jpg = out.replace(/\.mp4$/i, "") + ".jpg";
    run("ffmpeg", ["-hide_banner", "-loglevel", "error", "-y", "-ss", String(cover_s), "-i", out, "-frames:v", "1", "-q:v", "3", jpg]);
    // kadrlar: önizləmə üçün anlar — başlıq, ilk iki altyazının ortası, sonluq (sosial-video.yml şəkil düzəldir).
    const mid = ([s, e]) => Math.round((s + e) * 50) / 100;
    // Görüntülü videoda hər kadrın (montaj) ortası — montajı və sözbəsöz altyazını bir baxışda yoxlamaq üçün (ən çox 7).
    let t0 = 0;
    const shotMids = shotPlan(clips, tl).map(c => { const m = mid([t0, t0 + c.d]); t0 += c.d; return m; });
    const kadrlar = clips.length
      ? [cover_s, ...shotMids.slice(1, 8).filter(x => x < tl.outro[0]), mid([tl.outro[0], tl.duration])]
      : [cover_s, ...tl.chunks.slice(0, 2).map(c => mid(c.at)), mid([tl.outro[0], tl.duration])];
    // Abunə çağırışının oturduğu an (ilk görünmədən 1 s sonra) önizləmədə də olsun.
    const cagAn = p.cagiris ? cagirisAnlari(tl.outro[0])[0] : null;
    if (cagAn != null) { kadrlar.push(Math.round((cagAn + 1) * 100) / 100); kadrlar.sort((x, y) => x - y); }
    const meta = { ...storyFields(a), ...probe(out), cover_s, kadrlar, cagiris: p.cagiris ? 1 : 0, ...(p.cagiris ? { cagirisAn: cagirisAnlari(tl.outro[0]) } : {}), voice: Boolean(v), ...(dublaj ? { dublaj: { seqment: dublaj.plan.length, tempo: Math.max(...dublaj.plan.map(q => q.tempo)), oxunan: p.dublaj.map(s => s.az) } } : {}), ...(v?.motor ? { ses: v.motor } : {}), ...(v ? { oxunan: p.say } : {}), ...(v?.nefes ? { nefes: v.nefes } : {}), parts: 2 + tl.chunks.length, title: p.title,
      ...(mv ? { menbeVideo: true } : {}), ...(p.tam ? { tam: true } : {}), ...(tl.klipSon > 0 ? { klipSon: tl.klipSon, klipBas: tl.klipBas } : {}),
      ...(a.ses_qrup ? { ses_qrup: (({ sozler, ...q }) => ({ ...q, ...(sozler ? { soz: sozler.length } : {}) }))(a.ses_qrup) } : {}),
      ...(tc && p.tercumeVaxt ? { tercume: { dil: tc.dil, seqment: tc.seqmentler.length, altyazi: tl.chunks.length, ehate: tc.ehate } } : {}),
      ...(uzQerar ? { uz: uzQerar.tamEn ? "tam_en" : "kesim" } : {}),
      ...(serhed ? { serhed: { bas: serhed.bas, son: serhed.son, kesikBas: serhed.kesikBas, kesikSon: serhed.kesikSon, giris: serhed.girisS, sonme: serhed.sonmeS } } : {}), ...(qisaKlip ? { qisaKlip: true } : {}), ...(mv ? { klipDur: Math.round(mv.dur * 10) / 10 } : {}), ...(mv?.ic ? { icZolaq: { x: mv.ic.x, y: mv.ic.y, w: mv.ic.w, h: mv.ic.h, W0: mv.ic.W0, H0: mv.ic.H0, pay: mv.ic.pay } } : {}), ...(mv && a.ortuk ? { ortuk: { say: a.ortuk.say, silindi: a.ortuk.sil?.length || 0, yol: a.ortuk.yol } } : {}), ...(orijinal ? { orijinal_ses: Boolean(origAudio) } : {}),
      ...(sekiller.length ? { sekil: sekiller.length } : {}),
      ...(clips.length ? (shots => ({ goruntu: menbe, klip: new Set(shots.map(s => s.file)).size, kadr: shots.length, kesilen: shots.filter(s => !(s.file === mv?.file && a.ortuk?.danisiq?.length) && fitsWide(s) && !cerceve(s, uzBilgi && s.file === uzBilgi.file ? uzBilgi.uzler : null, { plan: uzBilgi && s.file === uzBilgi.file ? planN : 0 }).tamEn).length, tam_en: shots.filter(s => cerceve(s, uzBilgi && s.file === uzBilgi.file ? uzBilgi.uzler : null, { plan: uzBilgi && s.file === uzBilgi.file ? planN : 0 }).tamEn).length }))(shotPlan(clips, tl)) : {}) };
    // Çərçivə (koordinator, 2026-12-02): rejim, səbəbi və mənbənin ölçüsü — son qapı (video-ortuk.cjs cerceveSetri) hökmü ilə bir sətirdə yazır.
    // Son kadr yoxlaması başlığı hərəkət saymasın, aşağıdakı real görüntü də ölçülsün.
    if (mv && p.tamNitq && Math.abs(mv.w / mv.h - W / H) < 0.01)
      meta.nitqBlok = [p.tamNitq.top, p.tamNitq.bottom];
    if (mv) { const rejim = meta.kesilen > 0 ? "kesim" : "tam_en"; meta.cerceve = { rejim, sebeb: uzQerar?.uzSebeb || "", menbe: `${mv.w}×${mv.h}`, kesim_faiz: rejim === "tam_en" ? uzFaiz : kesimFaizi(mv) }; }
    fs.writeFileSync(out.replace(/\.mp4$/i, "") + ".json", JSON.stringify(meta, null, 1));
    if (opt.keepAss) fs.copyFileSync(path.join(dir, "video.ass"), out.replace(/\.mp4$/i, "") + ".ass");
    if (tl.klipSon > 0) log(klipSetri(mv.dur, tl, pencere));
    log(`video: ${meta.width}×${meta.height}, ${meta.duration.toFixed(1)} s, ${(meta.bytes / 1e6).toFixed(1)} MB, ${tl.chunks.length} altyazı, ${v ? `səsli (${sesAdi(v.motor)})` : orijinal ? (dublaj ? `orijinal səs altda + diktorlu tərcümə (${dublaj.plan.length} seqment)` : origAudio ? "orijinal səs, diktorsuz" : "diktorsuz, mənbədə səs yoxdur") : "səssiz"}${a.ses_qrup ? `, səs qrupu ${a.ses_qrup.grup}/${a.ses_qrup.qol}` : ""}, ${sekiller.length ? `${meta.kadr} kadr, xəbərin ${sekiller.length} şəkli (${menbe}; yaxınlaşma/sürüşmə)` : clips.length ? `${meta.kadr} kadr, ${meta.klip} klip (${menbe}; ${meta.tam_en ? `${meta.tam_en} kadr tam en` : ""}${meta.tam_en && meta.kesilen ? ", " : ""}${meta.kesilen ? `${meta.kesilen} kadr kəsildi (üz pəncərədə)` : ""}${!meta.tam_en && !meta.kesilen ? "şaquli" : ""})` : "xəbər kartı (görüntüsüz)"} — ${p.title}`);
    return meta;
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

// MP4 qutuları (ffprobe-suz): moov-un yeri və izlərdəki edit list (elst) girişləri. «Videonu yoxla» və video-yeniden (köhnə artefakt)
// Meta Reels spesifikasiyasını yoxlayır: «no edit lists, moov atom at the front» (koordinator, 2026-12-06).
function mp4Qutu(buf) {
  const qutular = (s, e) => { const out = []; for (let o = s; o + 8 <= e;) { let n = buf.readUInt32BE(o), h = 8; if (n === 1) { n = Number(buf.readBigUInt64BE(o + 8)); h = 16; } else if (n === 0) n = e - o; if (n < h) break; out.push({ t: buf.toString("latin1", o + 4, o + 8), o, d: o + h, e: Math.min(e, o + n) }); o += n; } return out; };
  const ust = qutular(0, buf.length), moov = ust.find(b => b.t === "moov"), mdat = ust.find(b => b.t === "mdat");
  let elst = 0;
  for (const trak of moov ? qutular(moov.d, moov.e).filter(b => b.t === "trak") : [])
    for (const edts of qutular(trak.d, trak.e).filter(b => b.t === "edts"))
      for (const el of qutular(edts.d, edts.e).filter(b => b.t === "elst")) elst += buf.readUInt32BE(el.d + 4);
  return { moov: !!moov, faststart: !!moov && (!mdat || moov.o < mdat.o), elst };
}

module.exports = { SABIT, TERCUME, TERCUME_ALT, sabitBasliq, bloklaMontaj, goruntuMuddeti, goruntuSahe, goruntuYoxla, tamNitqPlan, montajEt, MONTAJ_TIMEOUT_MS, TECILI_MONTAJ_MS, filmSetirleri, basliqCumleTam, FILM_LH, oxuMuddeti, ALTYAZI_OXU_MAX_S, mp4Qutu, diktorluNov, menbeSesli, dublajNov, SES_SONME_S, KLIP_SON_PAY_S, DUBLAJ, dublajPlan, dublajAudio, nitqAraligi, klipSesAraligi, KLIP_SES_GIRIS_S, maxrateOf, FAYL_HEDEF_B, ICZ, icEksen, icZolaqOxu, icPiksel, icZolaqOf, icQutu, icQutular, icCrop, planDeyisir, PLAN_SCENE, KLIP_SAQULI_HEDD, KESIM_HEDD, kesimFaizi, cerceve, uzSigir, fitsWide, CAGIRIS, cagirisQolu, cagirisAnlari, abuneCagiris, kapsul, igGunu, uzKesim, tamEnXerite, uzlerGorunur, UZ_KENAR, tercumeOxu, tercumeParcala, TERCUME_EHATE, DIKTORSUZ_EHATE, altyaziSonu, ortukKlip, menbeAcik, PLATFORMA, KOMPAS, kompasGulu, kompasli, HEAD_LH, menbeKlip, menbeKlipXeta, sekilFilter, sekilKlipleri, HEREKET, render, prepare, timeline, ass, ffmpegArgs, shotPlan, shotBounds, wordTimes, clipFilter, focusX, focusOf, blok, vurgu, kuncXett, LF, BASLIQ, basliqSigir, iriBasliq, basliqXeta, basliqQisalt, CAPF, FOOT_W, captionChunks, captionSentences, bodyText, fitHeadline, wrap, textWidth, sourceLine, bakuTime, probe, storyFields,
  W, H, FPS, MIN_S, MAX_S, TAM_MAX_S, SAHIB_MAX_S, klipSetri, L, COLOR,
  // Hava videosu (video-hava.cjs) eyni brendi, səsi, altyazını və kodlaşdırmanı işlədir: qayda iki yerdə yazılmır.
  clean, voice, sesAdi, run, assColor, assTime, assText, rect, circle, logoX, logoY, logoW, LOGO, BRAND_ASS, X0, TEXT_W, FONT, CAP_SIZE, CAP_PAD, CAP_W,
  // Abunə çağırışı: üç video növündə eyni sonluq (vəd, ipucu), hər növün öz vədi.
  ABUNE, abune, SUB_TEXT, subOutro, qapiXeta, bitir };

// Montajın xətası: qəsdən rədd — kod 3 və redd.txt (səbəb), qalanı — kod 1. → çıxış kodu.
function bitir(e, out, onsoz) {
  const m = String(e?.message || e);
  console.error(`${onsoz} — ${m}`);
  try { fs.writeFileSync(path.join(path.dirname(out),e?.qapi ? "redd.txt" : "montaj-xeta.txt"), e?.qapi ? m : require("./video-axin.cjs").sebebOf(m) || "Montaj proqramı xəta ilə dayandı."); } catch {}
  return (process.exitCode = e?.qapi ? 3 : 1);
}

if (require.main === module) {
  const [src, out] = process.argv.slice(2);
  if (!src || !out) { console.error("İşlədilmə: node .github/scripts/video-xeber.cjs <giriş.json> <çıxış.mp4>"); process.exit(2); }
  const t0 = Date.now();
  render(JSON.parse(fs.readFileSync(src, "utf8")), out, { keepAss: process.env.VIDEO_ASS === "1" })
    .finally(() => { try { fs.writeSync(1, `video: faza montaj (render) — ${((Date.now() - t0) / 1000).toFixed(1)} s\n`); } catch {} })
    .catch(e => bitir(e, out, "video: alınmadı"));
}
