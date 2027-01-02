// Video xəbərlər Facebook səhifəsində və Instagram-da (Reels) — sahib, 2026-11-22: «Facebook-da video xəbərlər verilsin…
// İnstagramda videolar verilsin. Videolarda başda 8ulduz.az yazılsın.» Araşdırma və seçimlər: docs/sosial-video.md.
// .github/workflows/sosial-video.yml 15 dəqiqədən bir işə salır (2026-11-29-dək 30; tezlik: options, fbNovbe, geriAktiv):
//   node sosial-video.cjs sec <news.json> <qovluq>        vaxtıdırsa xəbər seçir: <qovluq>/xeber.json, GITHUB_OUTPUT «hazir=1»
//   node sosial-video.cjs numune <xəbər.json> <qovluq>    PR yoxlaması: verilən nümunə xəbər (paylaşılmır)
//   (arada video-xeber.cjs <qovluq>/xeber.json <qovluq>/video.mp4 videonu hazırlayır)
//   node sosial-video.cjs paylas <qovluq>                 videonu Facebook Reels və Instagram Reels-ə yükləyir
//
// Seçim social.cjs-in qaydası ilədir (son 3 saatda 4+ mənbəli azərbaycanca xəbər və ya Prezident bölməsi; eyni xəbər/başlıq/mövzu iki
// dəfə getmir) + izah (mənbə səhifəsinin tam cümlələri, describe()). İzahı tapılmayan xəbər video olmur. 2026-11-27-dən (sahib, «A»):
// bir hadisənin parçaları bir sayılır (hadiseler), öz görüntülü xəbərə 2 mənbə bəs edir və X/dünya videosundan əvvəl gedir (pick kadr),
// gecənin xəbərinin 3 saatı 08:00-dan sayılır (yasBasi). Tezlik: VIDEO_MIN_GAP_MIN
// (120, 10 dəqiqə dözümlə — due()) dəqiqədən bir, yalnız Bakı vaxtı ilə VIDEO_SAAT (8-23) saatlarında, 24 saatda ən çox VIDEO_GUNDE (8).
// Fayl ictimai ünvana qoyulmur: hər iki şəbəkəyə birbaşa yüklənir (rupload.facebook.com, «resumable upload»). Repoya video yazılmır.
//
// Açarlar (social.yml ilə eyni sirlər): FB_PAGE_ID, FB_PAGE_TOKEN. Açar yoxdursa iş sakitcə ötürülür. Açar jurnala düşmür.
//   Facebook  Səhifə Reels (POST /{page}/video_reels): pages_show_list, pages_read_engagement, pages_manage_posts; 24 saatda 30 Reels.
//             Postun mətnində saytdakı xəbərin keçidi; ilk şərhdə də (pages_manage_engagement varsa, yoxdursa ötürülür).
//   Instagram media_type=REELS, upload_type=resumable: instagram_basic, instagram_content_publish (+ Facebook Login for Business).
//             Keçid basılmır: mətnin sonunda «Ətraflı: 8ulduz.az», keçid profildədir. 24 saatda 100 post (şəkilli postlarla birlikdə).
// Qırmızı xətt 2: lent və izah saytın policyViolation qaydasından keçir; qayda faylı oxunmasa heç nə seçilmir.
// Qırmızı xətt 1 və 3: ayrıca iş axınıdır, main-ə və sayta heç nə yazmır.
// Gündəlik hava videosu (video-hava.cjs; sahib, 2026-11-23): ayrıca qayda ilə — Bakı vaxtı HAVA_VAXT-dan (20:45) sonrakı ilk pəncərədə,
// gündə bir dəfə (state.hava). Xəbər videosunun fasiləsinə (VIDEO_MIN_GAP_MIN) və gündəlik həddinə sayılmır (_last, v), mövzu siyahısına düşmür;
// həmin 30 dəqiqəlik pəncərədə xəbər videosu növbəti pəncərəyə qalır (bir pəncərədə bir iş, pipeline.sh video_loop).
// Maraqlı videolar (video-maraqli.cjs; sahib, 2026-11-24: «əsas odur onlar kimi sən də tap o cür maraqlı videolar»): Vikipediyanın faktları,
// Pixabay/Pexels görüntüsü, SARA səsi. 2026-11-26-dan SÖNDÜRÜLÜB (sahib: «nə heyvan nə təbiət nə kosmos ... eyni məsələni neçə dəfə demək
// olar?»; böyük Azərbaycan Instagram hesablarının ~340 Reels-ində heyvan, təbiət, kosmos faktı yoxdur): kod qalır, susmaya görə işləmir.
// Yalnız Variables-da MARAQLI_VIDEO=1 açır; söndürülmüş halda VIDEO_TUR=maraqli yalnız önizləmədir (paylas=false), paylas maraqlı videonu
// göndərmir. Açılsa əvvəlki qayda: son maraqlı videodan MARAQLI_ARA_MIN (60) dəqiqə keçibsə və gündə MARAQLI_GUNDE (10) dolmayıbsa,
// pəncərədə əvvəl maraqlı video; uyğun xəbər olmayan pəncərədə də. Ümumi fasiləyə və gündəlik həddə (VIDEO_MIN_GAP_MIN, VIDEO_GUNDE) sayılır.
// Dil profili (2026-11-26, video-dil.cjs; VIDEO_DIL, boş — az): lentin dili və mənbə həddi (lent), izahın hərfləri (herf), paylaşım
// mətnləri (paylasim) və hava videosu (hava: yalnız profildə true olan dildə — hava mətnləri azərbaycancadır) profildəndir.
// Kanal videoları (video-kanal.cjs; sahib, 2026-11-27: «Baku VS də sosil şəbəkələrdən götürüb öz komentini verib. Biz bunu da etməliyik»):
// siyahıdakı saytların Telegram kanalı və Instagram hesabındakı video, bizim şərhimizlə (tur: kanal). Hər platformanın öz həddi və arası
// (TELEGRAM_GUNDE/ARA_MIN, INSTAGRAM_GUNDE/ARA_MIN); ümumi fasiləyə (VIDEO_MIN_GAP_MIN) və gündəlik həddə (VIDEO_GUNDE) sayılır.
"use strict";
const fs = require("fs"), path = require("path");
function v2Canli() {
  if (process.env.VIDEO_V2_CANLI === "1") return true;
  try { return fs.readFileSync(path.join(__dirname, "..", "video-v2-rejim"), "utf8").trim() === "canli"; }
  catch { return false; }
}
const { fazaYaz, faza } = require("./video-faza.cjs");
const S = require("./social.cjs");
const { dil, fmt, istiqamet, cixarilir } = require("./video-dil.cjs");
const VS = require("./video-ssenari.cjs");
const VH = require("./video-hava.cjs");
const VA = require("./video-arxiv.cjs");
const VM = require("./video-maraqli.cjs");
const VX = require("./video-xeber.cjs");
const MV = require("./video-menbe.cjs");
const VQ = require("./video-qayda.cjs");
const VD = require("./video-dunya.cjs");
let GS = null;
try { GS = require("./gemini-say.cjs"); } catch { /* seyrək checkout: kvota tempi yoxdur */ }
const VK = require("./video-kanal.cjs");
const VF = require("./video-futbol.cjs");
const VHS = require("./video-hesab.cjs");
const VKN = require("./video-kino.cjs");
const VO = require("./video-ortuk.cjs");
const VSK = require("./video-sekil.cjs");
const VY = require("./video-yazi.cjs");
const VDR = require("./video-durum.cjs");
const VQR = require("./video-qoruyucu.cjs");   // fırlanma, Facebook açarı, köhnə keş (2026-12-03 auditi, boşluq 4)
const XI = require("./video-x-isti.cjs");
const VT = require("./video-turkiye.cjs");
const VB = require("./video-blok.cjs");
const AM = require("./az-movzu.cjs");
const VSN = require("./video-sonra.cjs");
// Nəzarətçinin blokları (paylasim-nezaret.cjs, video-blok.cjs; koordinator, 2026-12-02): yalnız canlı paylaşımda (iş axını VIDEO_BLOK=1 verir;
// önizləmə, PR və testlər oxumur).
const blokCanli = env => env.VIDEO_BLOK === "1" && env.VIDEO_PAYLAS !== "0" && env.GITHUB_EVENT_NAME !== "pull_request";

const num = (v, d) => (Number.isFinite(Number(v)) && String(v ?? "").trim() !== "" ? Number(v) : d);
const KEEP_S = 3 * 86400;
const UA = "Mozilla/5.0 (compatible; 8ulduz-bot; +https://8ulduz.az/)";

// Tezlik (sahib, 2026-11-29: «1 saatda 3-4 video getsin… saatda instaqram azı 3 çoxu 4 video. facebook 2»): yoxlama pəncərəsi 15 dəqiqə
// (pipeline.sh video_loop, cron «2,17,32,47»), video 15 dəqiqədən bir, gündə ən çox 64 (16 saat × 4). Instagram hər videonu alır
// (kvota: 24 saatda 100 post, şəkillərlə birlikdə — IG_KVOTA_MAX), Facebook-a 24 saatda 30 Reels (rəsmi API həddi) — fbNovbe güclü
// videonu öndə saxlayır. Bir dəyişənlə əvvəlki qaydaya: VIDEO_TEZLIK=kohne (30 dəqiqə, gündə 30, mənbələrin köhnə hədləri).
const kohne = (env = process.env) => env.VIDEO_TEZLIK === "kohne";
function options(env = process.env) {
  const [from, to] = String(env.VIDEO_SAAT || "8-23").split("-").map(Number);
  return {
    // Mənbə həddinin ilkin dəyəri profildədir (lent.min_menbe; az: 4) — dəyişən (Variables) onu yenə üstələyir.
    minSources: num(env.VIDEO_MIN_SOURCES, num(env.SOCIAL_MIN_SOURCES, dil().lent.min_menbe)),
    maxAgeH: num(env.VIDEO_MAX_AGE_H, 3),
    // Sahib, 2026-11-24: «öz video sayımızı 10 dəfə artırmaq lazımdır» (30 dəqiqə, gündə 30); 2026-11-29: saatda 3–4 (15 dəqiqə, gündə 64).
    gapMin: env.GUNLUK_PLAN === "1" ? 15 : num(env.VIDEO_MIN_GAP_MIN, kohne(env) ? 30 : 15),
    perDay: env.GUNLUK_PLAN === "1" ? 64 : num(env.VIDEO_GUNDE, kohne(env) ? 30 : 64),
    from: Number.isInteger(from) ? from : 8, to: Number.isInteger(to) ? to : 23,
  };
}
// Sığorta (koordinator, 2026-11-29): Instagram/Facebook məhdudiyyət cavabı verəndə (2207051 — 2026-11-13-də Instagram bizə qoymuşdu, spam,
// «too many», kod 4/32/368/613) tezlik GERI_SAAT (24) saat əvvəlki səviyyəyə enir: ara 30 dəqiqə, gündə 30. state.geri-yə yazılır,
// gündəlik hesabatda görünür; vaxtı bitəndə özü qalxır.
// Instagram dərci qəbul edib (media nömrəsi və ya PUBLISHED), post isə son medialarda görünmür: avtomatik təkrar olmur (paylas).
const DERC_OLUB = /amma post hesabın son mediaları arasında görünmür|dərc qəbul edildi, təsdiq gözlənilir|dərc cavabı alınmadı/;
const GERI_KOD = /2207051|spam|too many|rate limit|limit(?:i)? (?:reached|exceeded)|\(#(?:4|32|368|613)\)|"code":\s*(?:4|32|368|613)\b/i;
const geriAktiv = (state, now, env = process.env) => {
  const g = state?.geri;
  return g && now / 1000 - Number(g.t) < num(env.GERI_SAAT, 24) * 3600 ? g : null;
};
// --- Gündəlik düstur (sahib, 2026-11-30: «Ümumiyyətlə qayda müəyyən et: gündə paylaşılan videolar hansı düsturla hazırlanacaq?»;
// koordinatorun müəyyən etdiyi paylar) -----------------------------------------------------------------------------------------------
// Pəncərə 08:00–24:00 (Bakı), 15 dəqiqədən bir; Instagram-da saatda ən çox VIDEO_SAAT_HEDEF (4) — sahib, 2026-11-29: «azı 3 çoxu 4».
//   1) Qaynar hadisə — birinci, istənilən saat, fasiləni gözləmir; saatın yerini tutur (Azərbaycan payı) və əvvəlcə dünya/X-in yerini alır;
//      saat doludursa (4) gələn saatı gözləyir (koordinator, 2026-12-03; sec: qaynarlar; pəncərə jurnalında q: 1).
//   2) Azərbaycan hadisəsi real kadrla (sayt xəbəri öz görüntüsü ilə + yerli xəbər kanalları; hava və xidmət videoları bu payın
//      içindədir) — saatda AZ_SAATDA (2).
//   3) Dünya / X çox baxılan — saatda DUNYA_X_SAATDA (1): saatın Azərbaycan payı dolandan sonra; ondan əvvəl yalnız boş yeri tutur.
//   4) Hesab videosu — arabir: HESAB_ARA_MIN (180) dəqiqədə ən çox 1, gündə HESAB_GUNDE (5), dalbadal iki dənə yox (video-hesab.cjs due).
//   5) Saatda 4 video olandan sonra 5-ci yer yoxdur — nə Azərbaycan, nə qaynar hadisə üçün (koordinator, 2026-12-03).
//   6) Boş qalan yer: əvvəl Azərbaycan, sonra dünya/X; hesab öz payını aşmır.
// Say Instagram-a gedən videodandır (pəncərə jurnalı state.pn — paylas yazır). Söndürmək: VIDEO_DUSTUR=0 (və ya VIDEO_TEZLIK=kohne) —
// əvvəlki sıra: öz görüntülü xəbər, X, kanal, dünya, xəbər, hesab. Əl ilə seçilən növ (VIDEO_TUR) və xəbər (VIDEO_XEBER) düstura düşmür.
const DX_NOV = new Set(["x", "dunya"]);
function dusturOptions(env = process.env) {
  const saatda = num(env.VIDEO_SAAT_HEDEF, 4);   // 0 — saatın hədəfi yoxdur: düstur da yoxdur
  return { on: env.VIDEO_DUSTUR !== "0" && !kohne(env) && saatda > 0, saatda, az: num(env.AZ_SAATDA, 2), dx: num(env.DUNYA_X_SAATDA, 1) };
}
// Bu saatda (Bakı və UTC saat sərhədi eynidir) Instagram-a gedənlər, növ üzrə. Qaynar hadisə saya düşür (Azərbaycan).
// Seçilib hələ nəticəsi gəlməyən video da sayılır (state.sn: seçim anı → növ; 2026-12-01, video-durum.cjs): növbəti iş montaj gedərkən
// seçir, paylaşımın nəticəsi (pn) isə ~3 dəqiqə sonra gəlir — saatın hədəfi aşılmasın. Nəticəsi (pn.sc — seçim anı) gələn və ya
// SN_DEQ (15) dəqiqədən köhnə seçim sayılmır.
// Cəm (cem) — sürüşən 60 dəqiqə (koordinator, 2026-12-06, «A»: düstur saat sərhədini sayırdı, nəzarətçi isə istənilən 60 dəqiqəni —
// paylasim-nezaret.cjs «tezlik», >5: saatın sonunda 3 + gələn saatın əvvəlində 3 düsturdan keçirdi, nəzarətçi 60 dəqiqəlik fasilə qoyurdu).
// İndi istənilən 60 dəqiqədə ən çox d.saatda (4); nəzarətçinin >5 həddi təhlükəsizlik toru kimi qalır. Növ payları (az, dx, hesab,
// qaynar) saatın özündədir — saat başında Azərbaycan payı yenə birincidir. SAAT_SURUSEN=0 — əvvəlki say (cəm də saat sərhədindən).
const SN_DEQ = 15, SAAT_S = 3600;
// Pəncərə jurnalının az sahəsi: 1 — Azərbaycan payı, 0 — dünya/X payı. Nəzarətçi (paylasim-nezaret.cjs saatHesabati) eyni funksiyanı işlədir.
const azPay = x => (AM.azMovzu(x) ? 1 : 0);
function saatBolgu(state, now, env = process.env) {
  const bas = Math.floor(now / 3600e3) * 3600, b = { cem: 0, az: 0, dx: 0, hesab: 0, qaynar: 0 };
  const cemBas = env.SAAT_SURUSEN === "0" ? bas : now / 1000 - SAAT_S;   // sürüşən pəncərə: (now − 60 dəq, now]
  // Qaynar hadisə (q) saatın yerini tutur və Azərbaycan payına düşür (koordinator, 2026-12-03: saatda ən çox 4; qaynar 5-ci yer açmır).
  const say = (t, e) => {
    if (t > cemBas || (env.SAAT_SURUSEN === "0" && t >= bas)) b.cem++;
    if (t < bas) return;
    if (e.q) { b.qaynar++; b.az++; return; }
    // Pay mövzudan (az-movzu.cjs azMovzu; koordinator, 2026-12-06, «D»): seçimdə yazılan az (1 — Azərbaycan, 0 — dünya); köhnə yazıda
    // (az yoxdur) əvvəlki qayda — növdən. Hesab videosu öz payındadır.
    const tur = String(e.tur || "xeber");
    if (tur === "hesab" || tur === "kino") b.hesab++; else if (e.az === 0 || (e.az !== 1 && DX_NOV.has(tur))) b.dx++; else b.az++;
  };
  const alt = Math.min(bas, cemBas), netice = new Set();
  for (const [t, e] of Object.entries(state?.pn || {})) {
    if (e?.sc) netice.add(Number(e.sc));
    if (Number(t) < alt || !Array.isArray(e?.n) || !e.n.includes("instagram")) continue;
    say(Number(t), e);
  }
  for (const [t, e] of Object.entries(state?.sn || {})) if (Number(t) >= alt && now / 1000 - Number(t) < SN_DEQ * 60 && !netice.has(Number(t)) && e) say(Number(t), e);
  return b;
}
// --- Türkiyə payı (sahib, 2026-12-01: «Türkiyə haqqında gündə 1 maks. 2 video bəsdir»; video-turkiye.cjs) -------------------------
// Bakı günü ərzində Türkiyə haqqında ən çox VIDEO_TURKIYE_GUNDE (2) video; ikincisi yalnız qaynar və ya çox güclü hadisə (sayt xəbərinin
// TURKIYE_GUCLU_MENBE (8) mənbəsi, X videosunun TURKIYE_GUCLU_BAXIS (1 000 000) baxışı), adi halda VIDEO_TURKIYE_ADI (1). Bütün yollar
// (xəbər, kanal, X, dünya, hesab) ortukluSec-dən keçir: hədd dolanda Türkiyə namizədi atılır, eyni dövrədə növbəti namizəd (başqa növ).
// Əl ilə seçim (VIDEO_XEBER, VIDEO_TUR) paya düşmür, amma sayılır. Ölçü (25.11–01.12, Instagram-a gedən 188 video): gündə 1, 3, 5, 5, 6, 9, 4
// Türkiyə videosu. VIDEO_TURKIYE=0 — söndürülür.
const turkiyeOptions = (env = process.env) => ({ on: env.VIDEO_TURKIYE !== "0", gunde: num(env.VIDEO_TURKIYE_GUNDE, 2), adi: num(env.VIDEO_TURKIYE_ADI, 1),
  gucluMenbe: num(env.TURKIYE_GUCLU_MENBE, 8), gucluBaxis: num(env.TURKIYE_GUCLU_BAXIS, 1e6) });
// Bu Bakı günü Türkiyə videoları: paylaşılan (pn.tr) + seçilib nəticəsi gözlənən (sn.tr, saatBolgu kimi).
function turkiyeSay(state, now) {
  const gb = Math.floor((now + 4 * 3600e3) / 86400e3) * 86400 - 4 * 3600, netice = new Set();
  let n = 0;
  for (const [t, e] of Object.entries(state?.pn || {})) {
    if (e?.sc) netice.add(Number(e.sc));
    if (Number(t) >= gb && e?.tr && Array.isArray(e.n) && e.n.length) n++;
  }
  for (const [t, e] of Object.entries(state?.sn || {})) if (e?.tr && Number(t) >= gb && now / 1000 - Number(t) < SN_DEQ * 60 && !netice.has(Number(t))) n++;
  return n;
}
// Türkiyənin sırası (sahib, 2026-12-03: «türkiyə videoları az olmalıdır axı və ilk də olmalı deyil. əsas azərbaycan deyilmi»): Bakı
// gününün ilk videosu Türkiyə olmur və iki Türkiyə videosu arasında ən azı bir Azərbaycan videosu gedir. Qayda: bu gün son Türkiyə
// videosundan sonra (yoxdursa günün əvvəlindən) paylaşılan və ya seçilib nəticəsi gözlənən videolarda (pn, sn — turkiyeSay kimi) ən azı
// bir Azərbaycan videosu (xəbər, kanal; Türkiyə deyil) olmalıdır. Hava, dünya, X, hesab Azərbaycan sayılmır. → "" (olar) və ya səbəb.
const AZ_NOV = new Set(["xeber", "kanal"]);
function turkiyeSira(state, now) {
  const gb = Math.floor((now + 4 * 3600e3) / 86400e3) * 86400 - 4 * 3600, netice = new Set(), list = [];
  // Mövzusu dünya olan xəbər və kanal videosu (az: 0 — az-movzu.cjs, «D») Azərbaycan videosu sayılmır.
  const az = e => !e.tr && AZ_NOV.has(String(e.tur || "xeber")) && e.az !== 0;
  for (const [t, e] of Object.entries(state?.pn || {})) {
    if (e?.sc) netice.add(Number(e.sc));
    if (Number(t) >= gb && Array.isArray(e?.n) && e.n.length) list.push({ t: Number(t), tr: Boolean(e.tr), az: az(e) });
  }
  for (const [t, e] of Object.entries(state?.sn || {})) if (e && Number(t) >= gb && now / 1000 - Number(t) < SN_DEQ * 60 && !netice.has(Number(t))) list.push({ t: Number(t), tr: Boolean(e.tr), az: az(e) });
  list.sort((a, b) => a.t - b.t);
  const son = list.map(e => e.tr).lastIndexOf(true);
  if (list.slice(son + 1).some(e => e.az)) return "";
  if (son >= 0) return "son Türkiyə videosundan sonra hələ Azərbaycan videosu getməyib";
  return list.length ? "bu gün hələ Azərbaycan videosu getməyib — Türkiyə ondan sonra" : "Bakı gününün ilk videosu Türkiyə ola bilməz";
}
// Gündəlik pay dolanda rədd edilir. Sıra isə seçim üstünlüyüdür, jurnalda ayrıca qeyd olunur.
function turkiyeRedd(x, state, now, env = process.env) {
  const o = turkiyeOptions(env);
  if (!o.on || !x || x.tur === "hava") return { tr: false, sebeb: "", redd: "" };
  // Sahibin növbəsi (x.turkiyeSahib): Türkiyə mövzusu növbədə qeyd olunub (koordinator: 8 və 13 Türkiyədir, 12 deyil — usta özbəkdir).
  const t = typeof x.turkiyeSahib === "boolean" ? { tr: x.turkiyeSahib, sebeb: x.turkiyeSahib ? "sahibin növbəsində Türkiyə mövzusu" : "" } : VT.turkiyeHaqqinda(x);
  if (!t.tr) return { tr: false, sebeb: "", redd: "" };
  const el = String(env.VIDEO_XEBER || "").trim() || !["", "avtomatik"].includes(String(env.VIDEO_TUR || "").trim());
  const guclu = Boolean(x.qaynar) || Boolean(x.sahib) || Number(x.menbeSay) >= o.gucluMenbe || Number(x.baxis) >= o.gucluBaxis;   // sahibin seçimi — gündə VIDEO_TURKIYE_GUNDE-yə qədər
  const n = turkiyeSay(state, now), hedd = guclu ? o.gunde : Math.min(o.adi, o.gunde);
  if (el) return { tr: true, sebeb: t.sebeb, redd: "" };
  if (n >= hedd) {
    const redd = `Türkiyə payı: bu gün ${n} Türkiyə videosu (hədd ${hedd}${guclu ? "" : `; ikincisi yalnız qaynar və ya çox güclü hadisə`}; ${t.sebeb})`;
    return { tr: true, sebeb: t.sebeb, redd, qeyd: redd };
  }
  const sira = turkiyeSira(state, now);
  return { tr: true, sebeb: t.sebeb, redd: "", ...(sira ? { qeyd: `Türkiyə sırası: ${sira} (${t.sebeb})`, sira: true } : {}) };
}
// Gemini-dən əvvəl ucuz yoxlama (koordinator, 2026-12-02 — kvota tədbiri 3): dünya və X seçimi namizədi Gemini-yə verməzdən əvvəl
// Türkiyə payını yoxlayır (eyni turkiyeRedd — mənbənin başlığı və ünvanı ilə). Rədd olunacaq namizədə mətn yazılmır; ortukluSec-in qapısı qalır.
const evvelReddOf = (state, now, env = process.env) => k => turkiyeRedd(k, state, now, env).redd;
// --- Kvota tempi (koordinator, 2026-12-02 — kvota tədbiri 2: «saatlıq temp, pay aşılanda əvvəlcə dünya/X gözləyir») -------------------
// 02.12-də 3.5-flash-lite-ın 500 sorğusu 14:41 UTC-də (Bakı 18:41) bitdi, axşam saatları videosuz qaldı. Kvota günü Sakit okean vaxtı ilə
// gecəyarısı (qışda 08:00 UTC, Bakı 12:00) başlayır; video saatları (VIDEO_SAAT, Bakı 8–23) bu günə 16 saat düşür: 08–20 UTC və ertəsi
// 04–08 UTC (Bakı səhəri — kvota gününün sonu). Gündəlik pay (VIDEO_TEMP_GUN, 440: 3.5-flash-lite-ın 500-ü − dəftərə düşməyən x-yazıcı
// və son-dəqiqə ~50 − ehtiyat ~10) bu saatlara bərabər bölünür; bu ana qədər icazə =
// pay × (keçən video dəqiqələri + 60) / bütün video dəqiqələri (cari saatın payı da daxil). Dəftərin cəmi (gemini-say) icazəni aşanda
// dünya/X (sahibin növbəsi xaric — sahibin açıq tapşırığıdır) gözləyir; bir saatın payından çox aşanda hesab videosu da. Azərbaycan hadisəsi
// gözləmir (kvotanın özü onu saxlayar). Dəftərsiz işdə (testlər) temp yoxdur; VIDEO_TEMP=0 söndürür.
function kvotaTemp(now, env = process.env) {
  if (env.VIDEO_TEMP === "0" || !env.GEMINI_SAY_FAYL || !GS) return null;
  let d;
  try { d = GS.oxu(env, now); } catch { return null; }
  // Bağlayan kvota lite modellərinindir (flash-ları X yazıçısı bitirir — ayrı limit). Hər açar öz lite limitindən (500) çox sayılmır
  // (koordinator, 2026-12-03 — Bakı 08:00-dan sonra video getmədi: açar 1-in bitmiş iki lite modeli limitlə 1 000 sayılırdı, pay 880 idi —
  // dünya/X və hesab videosu açar 2 təzə olsa da gözləyirdi). Bitmiş açar payını tam yeyib, artığını yox.
  const acarSay = [2, 3].filter(n => env[`GEMINI_API_KEY_${n}`]).length + 1;   // açar 3 (varsa) açar 2 kimi paya əlavə olunur
  const B = num(env.VIDEO_TEMP_GUN, 440 * acarSay), L = GS.LIMIT("lite");
  const used = Math.min(L, GS.cemi(d, /^(?!.*\(açar [23]\)).*lite/)) + (env.GEMINI_API_KEY_2 ? Math.min(L, GS.cemi(d, /lite.*\(açar 2\)/)) : 0)
    + (env.GEMINI_API_KEY_3 ? Math.min(L, GS.cemi(d, /lite.*\(açar 3\)/)) : 0);
  const [from, to] = String(env.VIDEO_SAAT || "8-23").split("-").map(Number);
  const la = new Date(new Date(now).toLocaleString("en-US", { timeZone: "America/Los_Angeles" }));
  const bas = now - ((la.getHours() * 60 + la.getMinutes()) * 60 + la.getSeconds()) * 1000 - la.getMilliseconds();
  const acik = (a, b) => { let n = 0; for (let t = a; t < b; t += 60e3) { const h = new Date(t + 4 * 3600e3).getUTCHours(); if (h >= from && h <= to) n++; } return n; };
  const T = acik(bas, bas + 86400e3);
  if (!T) return null;
  const icaze = Math.min(B, Math.round(B * Math.min(T, acik(bas, now) + 60) / T)), saatlik = B * 60 / T, artiq = used - icaze;
  // Bakı səhərinin ehtiyatı (koordinator, 2026-12-03: «instagrama video getməyib?» — 02.12-nin kvotası axşam bitdi, 03.12-də Bakı 08:00–12:00
  // videosuz qaldı; kvota 12:00-da yenilənir). Bakı gecəyarısından kvota gününün sonuna qədərki video dəqiqələrinin payı (qışda 4 saat ×
  // saatlıq pay = 110) gecəyarısından əvvəl xərclənmir: dəftər B − ehtiyat-a çatanda Azərbaycan hadisəsi də gözləyir (qaynar hadisə və hava
  // videosu gözləmir). Gecəyarısından sonra ehtiyat səhərin özünündür.
  const gece = Math.floor((bas + 4 * 3600e3) / 86400e3) * 86400e3 - 4 * 3600e3 + 86400e3;   // kvota günündəki Bakı gecəyarısı
  const ehtiyat = now < gece ? Math.round(B * acik(gece, bas + 86400e3) / T) : 0;
  const az = ehtiyat > 0 && used >= B - ehtiyat;
  return { used, icaze, B, saatlik, ehtiyat, dx: artiq > 0 || az, hesab: artiq > saatlik || az, az,
    izah: `kvota tempi: kvota günündə ${used} sorğu, bu ana qədər icazə ${icaze}/${B} (saatda ~${Math.round(saatlik)}${az ? `; Bakı səhəri üçün ehtiyat ${ehtiyat}` : ""})` };
}
// Bu pəncərədə növlərin sırası → { sira: ["az" | "dx" | "hesab", …], b, d, izah } və ya null (düstur söndürülüb).
function dustur(state, now, env = process.env) {
  const d = dusturOptions(env);
  if (!d.on) return null;
  const b = saatBolgu(state, now, env);
  // Saatda ən çox d.saatda (4) video (sahib, 2026-11-29: «saatda instaqram azı 3 çoxu 4 video»; koordinator, 2026-12-03): 5-ci yer yoxdur —
  // nə adi, nə qaynar Azərbaycan hadisəsi üçün. Qaynar hadisə saatın növbəti yerini tutur və əvvəlcə dünya/X-in yerini alır (dx payı − qaynar).
  if (b.cem >= d.saatda) return { sira: [], dolu: true, b, d, izah: `saatın ${d.saatda} yeri dolub — növbəti video gələn saatda` };
  const dxPay = Math.max(0, d.dx - b.qaynar);
  if (b.az < d.az) return { sira: ["az", "dx", "hesab"], b, d, izah: `Azərbaycan payı ${b.az}/${d.az} — əvvəl Azərbaycan hadisəsi, boş qalsa dünya/X, sonra hesab` };
  // Azərbaycan payı dolub: dünya/X payı da dolubsa (dx ≥ hədd) növbə yenə Azərbaycandadır, dünya/X yalnız boş yeri tutur.
  // Təzəlik (koordinator, 2026-11-30): təzə Azərbaycan hadisəsi növbədəki başqa namizədi qabaqlayır — onun namizədləri artıq AZ_YAS_DEQ-dən
  // təzədir (social.cjs tezeOptions), ona görə pay dolanda da birinci yoxlanır. VIDEO_TEZE=0 — əvvəlki sıra (pay dolanda hesab əvvəl).
  const teze = S.tezeOptions(env).on;
  if (b.dx >= dxPay) return teze ? { sira: ["az", "hesab", "dx"], b, d, izah: `Azərbaycan (${b.az}/${d.az}) və dünya/X (${b.dx}/${dxPay}) payı dolub — təzə Azərbaycan hadisəsi varsa o, sonra hesab videosu (vaxtıdırsa), boş qalsa dünya/X` }
    : { sira: ["hesab", "az", "dx"], b, d, izah: `Azərbaycan (${b.az}/${d.az}) və dünya/X (${b.dx}/${dxPay}) payı dolub — hesab videosu (vaxtıdırsa), sonra Azərbaycan, boş qalsa dünya/X` };
  return teze ? { sira: ["az", "dx", "hesab"], b, d, izah: `Azərbaycan payı dolub (${b.az}/${d.az}) — təzə Azərbaycan hadisəsi varsa o, sonra dünya/X (bu saat ${b.dx}/${dxPay}), sonra hesab` }
    : { sira: ["hesab", "dx", "az"], b, d, izah: `Azərbaycan payı dolub (${b.az}/${d.az}) — hesab videosu (vaxtıdırsa), sonra dünya/X (bu saat ${b.dx}/${dxPay}), boş qalsa Azərbaycan` };
}

// --- Saatın zəmanəti (sahib, 2026-12-10: «saatda 3-4 video … verilməsin üçün əsas yoxdur. Qayda odur ki, bunlar hesablara getməlidir.
// Necəsini sən tap») -----------------------------------------------------------------------------------------------------------------
// Ölçü (09.12 11:00 – 10.12 14:00 Bakı, 284 video işinin jurnalı): Instagram-a 28 video getdi — saatda ~1, hədəf 3–4. Namizəd tükənmirdi,
// həddlər kəsirdi: Azərbaycan hadisəsi və yerli kanal paylaşımı AZ_YAS_DEQ (30) dəqiqədən köhnələn kimi səssiz düşürdü (2056 dəfə «…
// dəqiqədən təzə xəbəri yoxdur»); kanalları Meta həddi 5–20 dəqiqəlik fasilələrlə oxudurdu (1178 dəfə) — paylaşım oxunana qədər 30
// dəqiqə keçirdi; X videosu 24 saatda 12-də, hesab videosu 180 dəqiqəlik arada dayanırdı, saat isə boş qalırdı (498 dəfə «uyğun xəbər yoxdur»).
// Qayda: son 60 dəqiqədə Instagram-a VIDEO_SAAT_MIN (3)-dən az video gedibsə həmin dövrənin axtarışı genişlənir — Azərbaycan hadisəsinin
// təzəliyi ZEMANET_AZ_DEQ (180), dünya/X-in ZEMANET_DX_DEQ (720) dəqiqə; X gündə ZEMANET_X_GUNDE (40), arası 20 dəq; dünya gündə 30, arası
// 20 dəq; hesab gündə 16, arası 45 dəq. Təzə namizəd yenə öndədir (sıra yaşın çəkisi ilə — social.cjs tezlik), qapıların heç biri (qayda,
// dil, kadr, yad örtük, qan, Türkiyə payı, eyni hadisə, Gemini kvota tempi, saatda ən çox 4, videolar arası fasilə) dəyişmir. Saatda 3
// video olanda adi həddlər qayıdır. Variables-dakı daha geniş dəyər daraldılmır. Söndürmək: ZEMANET=0.
function zemanet(state, now, env = process.env) {
  const d = dusturOptions(env), te = S.tezeOptions(env), min = Math.min(num(env.VIDEO_SAAT_MIN, 3), d.saatda);
  if (!d.on || env.ZEMANET === "0" || !(min > 0) || !te.on) return null;
  const b = saatBolgu(state, now, env);
  if (b.cem >= min) return null;
  const xo = VD.xOptions(env), dq = VD.options(env), ho = VHS.options(env);
  // Təzəlikdə 0 «hədd yoxdur» deməkdir — genişləndirmə onu həddə çevirmir.
  const yas = (cur, v) => String(cur === 0 ? 0 : Math.max(cur, v)), ust = (cur, v) => String(Math.max(cur, v)), alt = (cur, v) => String(Math.min(cur, v));
  const g = {
    AZ_YAS_DEQ: yas(te.az, num(env.ZEMANET_AZ_DEQ, 180)), DX_YAS_DEQ: yas(te.dx, num(env.ZEMANET_DX_DEQ, 720)),
    X_GUNDE: ust(xo.perDay, num(env.ZEMANET_X_GUNDE, 40)), X_ARA_MIN: alt(xo.gapMin, 20),
    DUNYA_GUNDE: ust(dq.perDay, 30), DUNYA_ARA_MIN: alt(dq.gapMin, 20),
    HESAB_GUNDE: ust(ho.perDay, 16), HESAB_ARA_MIN: alt(ho.gapMin, 45),
  };
  return { b, min, env: { ...env, ...g }, izah: `saatın zəmanəti — son 60 dəqiqədə Instagram-a ${b.cem} video (hədəf ən az ${min}): axtarış genişlənir — `
    + `Azərbaycan hadisəsi ${g.AZ_YAS_DEQ} dəq, dünya/X ${g.DX_YAS_DEQ} dəq təzəlikdə, X gündə ${g.X_GUNDE} (ara ${g.X_ARA_MIN} dəq), dünya gündə ${g.DUNYA_GUNDE}, hesab gündə ${g.HESAB_GUNDE} (ara ${g.HESAB_ARA_MIN} dəq); təzə namizəd yenə öndədir` };
}

// Facebook növbəsi: 24 saatda FB_GUNDE (30, rəsmi Reels API həddi) — saatda ~2. Güclü video (qaynar, xəbər, kanal, hava) son FB
// videosundan FB_ARA_MIN (25) dəqiqə sonra gedir, qalanı (dünya, X, hesab) FB_ZEIF_ARA_MIN (40) sonra: pay əvvəl güclüyə çatır, ilk 30
// təsadüfi olmur. Boş sətir — gedir; yoxsa səbəb. Əl ilə seçilən kanal paylaşımı (x.elIle; koordinator, 2026-11-30 — silinmiş videonun
// yenidən paylaşılması) aranı gözləmir: Facebook ötürülsə video yalnız Instagram-a gedər və Facebook-a ayrıca göndərmək yolu yoxdur.
// 24 saatlıq hədd (Meta-nın öz həddi) ona da aiddir.
// Facebook yer sırasının sinfi: qaynar → sahib → Azərbaycan → dünya/X, hesab (fbNovbe).
const fbSinif = x => (x?.qaynar ? "qaynar" : x?.sahib || x?.tam || x?.elIle ? "sahib" : String(x?.tur || "") === "hesab" ? "hesab" : AM.azMovzu(x) ? "az" : "dx");
const fbGuclu = x => Boolean(x?.qaynar) || ["", "xeber", "kanal", "hava"].includes(String(x?.tur || ""));
// Saatın hesabı hər hesab üçün ayrıdır. Facebook eyni Reels-i iki siyahıda qaytara bilər.
function saatHeddi(state, net, postlar, now, env) {
  if (env.VIDEO_XEBER_CANLI !== "1") return "";
  const max = Math.min(4, dusturOptions(env).saatda || 4);
  const tez = t => t > now - 3600000 && t <= now;
  const yerli = Object.values(state[net] || {}).filter(t => tez(Number(t) * 1000)).length;
  const canli = new Set(postlar.filter(o => o.tip === "video" && tez(o.t)).map(o => o.id || [o.t, o.metn].join("|"))).size;
  return Math.max(yerli, canli) >= max ? "son 60 dəqiqədə video həddi dolub (" + max + ")" : "";
}
function fbNovbe(state, now, x, env = process.env) {
  if (kohne(env)) return "";
  const sec = now / 1000, ts = Object.values(state?.facebook || {}).map(Number).filter(t => sec - t < 86400);
  const hedd = env.GUNLUK_PLAN === "1" ? 30 : num(env.FB_GUNDE, 30);
  if (ts.length >= hedd) return `Facebook: 24 saatda ${ts.length} Reels (hədd ${hedd})`;
  // Gündəlik bölgü yerləri hər rubrikaya ayrıca saxlayır.
  if (env.GUNLUK_PLAN === "1") {
    const gp = require("./gunluk-plan.cjs");
    return gp.saxla(gp.bolgu("facebook", state, now), x);
  }
  // Yer sırası (sahib, 2026-12-03: «FB və YT-də sahib → AZ → qalanı»; koordinator, 2026-12-06, «E»): 30-luq hədd ilk gələnə getmir —
  // gündüz dünya/X dolduranda axşamın Azərbaycan və sahib videosu Facebook-a getmirdi. YouTube-dakı kimi son yerlər saxlanır:
  //   qaynar — həddə qədər; sahibin seçimi (sahib, tam, əl ilə) — hədd − 1-ə qədər (1 yer qaynara); Azərbaycan (az-movzu.cjs azMovzu —
  //   düsturun payı ilə eyni funksiya) — hədd − 2-yə qədər (qaynar + sahib); dünya/X və hesab — FB_DX_HEDD (18)-ə qədər: son 12 yer sahib,
  //   qaynar və Azərbaycana qalır. Ölçü (05.12 13:00 – 06.12 13:00 UTC, iş 47656856237): Facebook-a 24 Reels getdi (hədd dolmadı, növbəni
  //   ara saxladı — 14 dəfə); Azərbaycan + qaynar ~11, dünya/X/hesab ~13. 18 bu günün dünya/X-ini kəsmir, 12 yer isə bir günün Azərbaycan
  //   və qaynar videolarına və sahibin ən azı 1 videosuna çatır. Hesab videosu əlavə olaraq hədd − FB_HESAB_EHTIYAT (6)-dan sonra getmir.
  // Ümumi həddən sonra heç bir video getmir. Son iki yer əsas xəbər üçündür.
  if (env.VIDEO_XEBER_CANLI === "1") {
    const esas = x?.tecili || x?.qaynar || (!x?.sahib && !x?.sahibId && ["", "xeber", "kanal"].includes(String(x?.tur || "")));
    if (esas) return "";
    if (ts.length >= hedd - 2) return "Facebook: son iki yer əsas xəbərə saxlanır";
  }
  const sinif = fbSinif(x);
  if (sinif === "sahib" && ts.length >= hedd - 1) return `Facebook: sahibin videosu — 24 saatda ${ts.length} Reels, son yer qaynar hadisəyə saxlanır (hədd ${hedd})`;
  if (sinif === "az" && ts.length >= hedd - 2) return `Facebook: Azərbaycan videosu — 24 saatda ${ts.length} Reels, son 2 yer qaynar hadisəyə və sahibin videosuna saxlanır (hədd ${hedd})`;
  if (env.GUNLUK_PLAN === "1" && (sinif === "dx" || sinif === "hesab")) return "";
  const dxHedd = Math.min(num(env.FB_DX_HEDD, 18), hedd - 2);
  if ((sinif === "dx" || sinif === "hesab") && ts.length >= dxHedd) return `Facebook: ${sinif === "hesab" ? "hesab" : "dünya/X"} videosu — 24 saatda ${ts.length} Reels, qalan ${hedd - ts.length} yer sahib, qaynar və Azərbaycan videosuna saxlanır (dünya/X/hesab həddi ${dxHedd})`;
  const ehtiyat = num(env.FB_HESAB_EHTIYAT, 6);
  if (sinif === "hesab" && ts.length >= hedd - ehtiyat) return `Facebook: hesab videosu yalnız hədd artıq qalanda gedir (24 saatda ${ts.length} Reels, hesab üçün hədd ${hedd - ehtiyat})`;
  // Sahibin seçimi (x.sahib — növbə, x.tam — növbə və əl ilə X; sahib, 2026-12-01: «Növbə ilə bütün hesablarda paylaşılar») da aranı
  // gözləmir — 24 saatlıq hədd qalır (01.12, çiyələk: Instagram-a getdi, Facebook «zəif növ — ara 40 dəq» ilə ötürüldü).
  // Kino (koordinator, 2026-12-06: Facebook sırası sahib → Azərbaycan hadisəsi → kino → qalanı): güclü növün arası ilə, hesab ehtiyatı yoxdur.
  const ara = x?.elIle || x?.sahib || x?.tam || x?.tecili ? 0 : fbGuclu(x) || x?.tur === "kino" ? num(env.FB_ARA_MIN, 25) : num(env.FB_ZEIF_ARA_MIN, 40), son = ts.length ? Math.round((sec - Math.max(...ts)) / 60) : Infinity;
  return son < ara ? `Facebook: son Reels ${son} dəq əvvəl, ${fbGuclu(x) ? "" : "zəif növ — "}ara ${ara} dəq (24 saatda 30 Reels həddi, saatda ~2)` : "";
}

// Namizədin ilk görüldüyü an (koordinator, 2026-12-01: «12 dəqiqənin ~8–9 dəqiqəsi namizəd tapılmamışdan əvvəldir — ölç»). Video işi
// namizədi (sayt xəbəri, kanal paylaşımı, X və dünya videosu) ilk dəfə görəndə vaxt yazılır; paylaşımda gecikmə üç hissəyə bölünür:
// aşkarlama (mənbədə dərc → ilk görünmə), gözləmə (ilk görünmə → seçim: fasilə, növbə, qapılar), hazırlıq (seçim → platforma).
function ilkGor(state, id, now) {
  if (!state || !id) return;
  const gs = (state.gs ||= {});
  if (!gs[id]) gs[id] = Math.floor(now / 1000);
}
function readState(file, now) {
  let s = {};
  try { s = JSON.parse(fs.readFileSync(file, "utf8")) || {}; } catch {}
  // Əvvəl generatorun söz xətası kadr rəddi kimi yazılırdı. Yalnız səhv
  // təsnif olunmuş qeydlər yenidən tam yoxlamaya buraxılır.
  const emn = Object.fromEntries(Object.entries(s.emn || {}).filter(([, e]) => e && !VE.metnXetasi(e.sebeb)));
  for (const [id, e] of Object.entries(s.sq || {})) {
    if (e?.qati && !e.s && !emn[id] && VE.metnXetasi(e.sebeb)) s.sq[id] = { t: e.t, tk: e.tk, n: 0, bizim: 1 };
  }
  const sec = now / 1000, keep = o => Object.fromEntries(Object.entries(o && typeof o === "object" ? o : {}).filter(([, t]) => sec - t < KEEP_S));
  const uzun = (o, gun) => Object.fromEntries(Object.entries(o && typeof o === "object" ? o : {}).filter(([, t]) => sec - t < gun * 86400));
  return { ...(Object.keys(emn).length ? { emn } : {}), v: keep(s.v), skip: keep(s.skip), t: keep(s.t), facebook: keep(s.facebook), instagram: keep(s.instagram), klip: keep(s.klip), hava: keep(s.hava), m: keep(s.m), dv: keep(s.dv), dm: keep(s.dm), xv: keep(s.xv), xm: keep(s.xm), tv: keep(s.tv), iv: keep(s.iv), km: keep(s.km), q: keep(s.q), qy: keep(s.qy),
    // Hesab videosu (video-hesab.cjs): arxivdən də götürür — gedən video 400 gün (hv), rədd olunan 60 gün (hx) yadda qalır; hc: hesabın
    // arxiv kursoru, hs: hesab → son videosunun vaxtı (eyni hesab dalbadal getmir), hu: Graph API istifadəsinin son ölçüsü,
    // ho: hesab → { n, t } — klipi dalbadal yad örtükdən rədd olunan hesab (VHS.ortukReddi; paylaşılanda sıfırlanır).
    // Kino videosu (video-kino.cjs): gedən klip 400 gün (kv), rədd olunan 60 gün (kx), film → son vaxt 30 gün (kf; film arası qaydası — video-kino.cjs FILM_GUN),
    // kd: nüsxənin dili və keyfiyyəti (60 gün; rusca dublyaj, < 480p atılır), kp: filmin yoxlanmış pəncərələri (400 gün; eyni səhnə təkrar gəlmir), kk: Wikidata-nın film yaddaşı (30 gün; tapılmayan 3 gün).
    kv: uzun(s.kv, 400), kx: uzun(s.kx, 60), kf: uzun(s.kf, 30),
    // kg: kinonun Gemini günü { g: UTC günü, n: uğurlu sorğu, s: son alınmayan cəhd } (VKN.options gunGemini, tekrarMin) — 2 gün.
    ...(s.kg && typeof s.kg === "object" && /^\d{4}-\d{2}-\d{2}$/.test(String(s.kg.g || "")) && sec - Date.parse(`${s.kg.g}T00:00:00Z`) / 1000 < 2 * 86400 ? { kg: { g: s.kg.g, n: Number(s.kg.n) || 0, ...(Number(s.kg.s) > 0 ? { s: Number(s.kg.s) } : {}) } } : {}),
    kd: Object.fromEntries(Object.entries(s.kd && typeof s.kd === "object" && !Array.isArray(s.kd) ? s.kd : {}).filter(([, o]) => o && sec - Number(o.t) < 60 * 86400)),
    kp: Object.fromEntries(Object.entries(s.kp && typeof s.kp === "object" && !Array.isArray(s.kp) ? s.kp : {}).filter(([, o]) => o && Array.isArray(o.p) && sec - Number(o.t || o.bitdi || 0) < 400 * 86400)),
    kk: Object.fromEntries(Object.entries(s.kk && typeof s.kk === "object" ? s.kk : {}).filter(([, o]) => o && sec - Number(o.t) < 30 * 86400)),
    hv: uzun(s.hv, 400), hx: uzun(s.hx, 60), hs: keep(s.hs), hm: s.hm && typeof s.hm === "object" && !Array.isArray(s.hm) ? Object.fromEntries(Object.entries(s.hm).filter(([, o]) => o && sec - Number(o.t) < 8 * 86400)) : {}, ho: s.ho && typeof s.ho === "object" && !Array.isArray(s.ho) ? Object.fromEntries(Object.entries(s.ho).filter(([, o]) => o && sec - Number(o.t) < KEEP_S)) : {}, hc: s.hc && typeof s.hc === "object" && !Array.isArray(s.hc) ? s.hc : {}, ...(s.hu && typeof s.hu === "object" ? { hu: s.hu } : {}), ...(s.ig && typeof s.ig === "object" && /^\d{1,25}$/.test(String(s.ig.id || "")) && sec - Number(s.ig.t) < 86400 ? { ig: { p: String(s.ig.p || ""), id: String(s.ig.id), t: Number(s.ig.t) } } : {}),
    sx: Object.fromEntries(Object.entries(s.sx && typeof s.sx === "object" ? s.sx : {}).filter(([, o]) => o && sec - Number(o.t) < 21 * 86400)),
    // sq: sahibin növbəsi (video-dunya.cjs sahibNovbe: id → { s, n, t, sebeb, tr, movzu }), 14 gün.
    sq: Object.fromEntries(Object.entries(s.sq && typeof s.sq === "object" ? s.sq : {}).filter(([, o]) => o && sec - Number(o.t) < 14 * 86400)),
    // hd: gedən videoların hadisə izi (hadiseTekrar: id → { t, title, ad, b, i }), HADISE_H saat.
    hd: Object.fromEntries(Object.entries(s.hd && typeof s.hd === "object" ? s.hd : {}).filter(([, o]) => o && sec - Number(o.t) < HADISE_H * 3600)),
    // ki: gedən videoların kadr izi (kadrTekrar: id → { t, title, dur, h }), KI_H saat.
    ki: Object.fromEntries(Object.entries(s.ki && typeof s.ki === "object" ? s.ki : {}).filter(([, o]) => o && Array.isArray(o.h) && sec - Number(o.t) < KI_H * 3600)),
    qv: Object.fromEntries(Object.entries(s.qv && typeof s.qv === "object" ? s.qv : {}).filter(([, o]) => o && sec - Number(o.t) < KEEP_S)),
    // fq: bütün qolları yığılmayan futbol nəticələri (videosuz qalan matçlar, gündəlik hesabat).
    fq: Object.fromEntries(Object.entries(s.fq && typeof s.fq === "object" ? s.fq : {}).filter(([, o]) => o && sec - Number(o.t) < KEEP_S)),
    // pn: pəncərə jurnalı (açar — vaxt), geri: tezliyin sığortası (geriAktiv).
    pn: Object.fromEntries(Object.entries(s.pn && typeof s.pn === "object" ? s.pn : {}).filter(([k, o]) => o && sec - Number(k) < KEEP_S)), ...(s.geri ? { geri: s.geri } : {}),
    // sg: «sonra göndər» növbəsi (video-sonra.cjs — uğursuz FB/IG şəbəkəsinin ikinci cəhdi; açar «iş:şəbəkə»), 4 gün.
    sg: Object.fromEntries(Object.entries(s.sg && typeof s.sg === "object" ? s.sg : {}).filter(([, o]) => o && sec - Number(o.t) < 4 * 86400)),
    // gs: namizədin ilk görüldüyü an (id → vaxt; ilkGor) — gecikmənin «aşkarlama» hissəsi (gündəlik hesabat, qaynar-hesabat.cjs).
    gs: keep(s.gs), kh: Object.fromEntries(Object.entries(s.kh && typeof s.kh === "object" ? s.kh : {}).filter(([, t]) => sec - t < 7 * 86400)),
    // fr: birləşdirilən vəziyyət fərqləri (iş nömrəsi → vaxt; video-durum.cjs), sv: vəziyyəti son yazan seçən iş, sn: seçilib nəticəsi gözlənən
    // video (seçim anı → növ; saatBolgu).
    // xi: isti X hesablarının oxunması (video-x-isti.cjs: hesab → son oxunma, son saatın sorğuları, geri çəkilmə).
    ...(s.xi && typeof s.xi === "object" && !Array.isArray(s.xi) ? { xi: s.xi } : {}), fr: keep(s.fr),
    // gc: yoxlanmayan namizədlər (MV.gecYaz: id → { t, s }), 24 saat — nəzarətçinin «Video getmir» səbəbi.
    gc: Object.fromEntries(Object.entries(s.gc && typeof s.gc === "object" ? s.gc : {}).filter(([, o]) => o && sec - Number(o.t) < 86400)), ...(s.sv && typeof s.sv === "object" ? { sv: s.sv } : {}), sn: Object.fromEntries(Object.entries(s.sn && typeof s.sn === "object" ? s.sn : {}).filter(([k, o]) => o && sec - Number(k) < 7200)),
    topics: (Array.isArray(s.topics) ? s.topics : []).filter(x => x && sec - (x.posted || 0) < S.TOPIC_H * 3600), _last: s._last || 0 };
}
const writeState = (file, state) => { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, JSON.stringify(state)); };

// Fasilə 30 dəqiqəlik pəncərələrdə yoxlanır (:17, :47), işin başlama vaxtı isə bir-iki dəqiqə oynayır: 120 dəqiqə (2026-11-24-dək) dörd pəncərə idi.
// Dözüm olmasa dördüncü pəncərə «119 dəq əvvəl, növbəti 1 dəq sonra» ilə ötürülür və ara 2,5 saat olur (2026-11-23, 23:47 videosu
// ümumiyyətlə getmədi). Dözüm fasilənin dörddə birindən çox deyil: VIDEO_MIN_GAP_MIN=30 qoyulsa ara 23 dəqiqədən az olmur.
const GAP_TOL_MIN = 10;
const gapTol = gapMin => Math.min(GAP_TOL_MIN, Math.floor(gapMin / 4));

// Vaxtıdırmı? Boş sətir — bəli; yoxsa səbəb.
// İsti iş (koordinator, 2026-11-30 — sahib: «Əsas baxılan real kadrlı videolardır… lakin 1 dəqiqəyə»). Ölçü (104 video): işin başından
// Instagram-a median 347 s, bunun ~70 s-i hər işdə yenidən quraşdırmadır (ffmpeg, Python, pip, modellər), üstəlik namizəd işin özünü
// gözləyirdi. İndi iş qurulandan sonra «isti» qalır: VIDEO_ISTI_S (3 000) saniyə ərzində VIDEO_ISTI_ADDIM_S (30) saniyədən bir seçim
// yenidən yoxlanır; namizəd çıxan anda qurulmuş mühitdə montaj və paylaşım başlayır. İş bitəndə (pipeline.sh video_loop) növbəti iş
// başlanır. Yalnız canlı avtomatik seçimdə (VIDEO_ISTI=1: cron və ya girişsiz dispatch); əl ilə seçim, önizləmə və PR — bir dəfə.
// Fasilə, saatın hədəfi, gündəlik hədd və bütün qapılar dəyişmir. VIDEO_ISTI=0 (Variables) — əvvəlki kimi, bir yoxlama.
// 10 dəqiqə (sahib, 2026-12-08: «bir video nə qədər çəkir?» — seçim addımı 50 dəqiqə isti dövrədə qalırdı, iş 48042955657). Əvvəl 50 dəqiqə (2026-11-30, əvvəl 20): işlər arasındakı boşluq (növbəti işin dispatch-i və quraşdırması, ~3–4 dəq) qaynar hadisənin pəncərə
// gözlədiyi yeganə yerdir — iş uzandıqca boşluq azalır. İş ərzində lent (data/news.json) VIDEO_LENT_TEZELE_S (300) saniyədən bir main-dən
// təzələnir (canlı lentin dəqiqə faylı yalnız son ~100 xəbərdir); paylaşılan video dövrəni bitirir — vəziyyət işin sonunda yazılır.
const istiOptions = (env = process.env) => ({ on: env.VIDEO_ISTI === "1", s: num(env.VIDEO_ISTI_S, 600), addim: Math.max(5, num(env.VIDEO_ISTI_ADDIM_S, 30)) });
const istiBudce = (io, env = process.env, now = Date.now()) => {
  const bas = num(env.VIDEO_IS_BAS, 0);
  return bas > 0 ? { ...io, s: Math.max(io.addim, Math.min(io.s, Math.round(num(env.VIDEO_ISTI_SON_S, 4500) - (now / 1000 - bas)))) } : io;
};
const LENT_URL = "https://raw.githubusercontent.com/8ulduz/8ulduz/main/data/news.json";
// Lentin təzə nüsxəsi (isti iş): { articles } və ya null. Faylı yerində yeniləyir (yalnız işin qovluğunda; repoya yazılmır).
async function lentTezele(file, { env = process.env, fetch: f = globalThis.fetch, log = () => {} } = {}) {
  try {
    const r = await f(env.VIDEO_LENT_URL || LENT_URL, { signal: AbortSignal.timeout(15000) });
    const j = r?.ok ? await r.json() : null;
    if (!Array.isArray(j?.articles) || !j.articles.length) return null;
    fs.writeFileSync(file, JSON.stringify(j));
    log(`video: isti iş — lent təzələndi (${j.articles.length} xəbər)`);
    return j;
  } catch { return null; }
}
// X siyahısı (data/reels.json) isti işdə (koordinator, 2026-12-01: «dünya/X-də aşkarlama median 113 dəq … ≤10 dəq»). Ölçü (1 dekabr,
// 4 X videosu): tvit → main-in siyahısı 26–126 dəq, siyahı → seçim daha 49–90 dəq. İsti iş siyahını işin başında checkout-dan alırdı və
// 50 dəqiqə yeniləmirdi; main-in nüsxəsi də 10 dəqiqəlik yayımı gözləyir. İndi siyahı VIDEO_REELS_TEZELE_S (60) saniyədən bir canlı
// kanaldan (live budağı, dəqiqə yolu — sayt Videolenti də oradan alır), alınmasa main-dən təzələnir; yalnız daha təzə nüsxə (updatedAt)
// yazılır. Yeni görünən videonun ilk görünməsi (state.gs) yazılır — aşkarlamanın ölçüsü siyahıya düşmə anıdır, növbənin gözləməsi yox.
// VIDEO_REELS_TEZELE=0 — söndürülür.
async function reelsTezele(file, { env = process.env, fetch: f = globalThis.fetch, now = Date.now(), state = null, log = () => {} } = {}) {
  if (env.VIDEO_REELS_TEZELE === "0" || !f) return null;
  let kohne = 0;
  try { kohne = Date.parse(JSON.parse(fs.readFileSync(file, "utf8")).updatedAt) || 0; } catch {}
  const base = env.QAYNAR_CANLI || "https://raw.githubusercontent.com/8ulduz/8ulduz/live/", m = Math.floor(now / 60e3) - 1;
  for (const u of [`${base}m/${m}/reels.json`, `${base}data/reels.json`, env.VIDEO_REELS_URL || "https://raw.githubusercontent.com/8ulduz/8ulduz/main/data/reels.json"]) {
    try {
      const r = await f(u, { signal: AbortSignal.timeout(15000) });
      const j = r?.ok ? await r.json() : null;
      if (!Array.isArray(j?.items) || !j.items.length) continue;
      const t = Date.parse(j.updatedAt) || 0;
      if (t && t <= kohne) return null;   // əlimizdəki nüsxə təzədir (və ya eynidir)
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, JSON.stringify(j));
      let yeni = 0;
      if (state) {
        const gs = (state.gs ||= {}), dx = S.tezeOptions(env).dx * 60e3;
        for (const x of j.items) {
          const at = Date.parse(x?.t || ""), id = /^\d{5,25}$/.test(String(x?.id || "")) ? VD.xId(x.id) : "";
          if (id && Number.isFinite(at) && now - at <= dx && !gs[id]) { gs[id] = Math.floor(now / 1000); yeni++; }
        }
      }
      log(`video: X siyahısı təzələndi (${u.includes("/m/") ? "canlı kanal, dəqiqə" : u.includes("/live/") ? "canlı kanal" : "main"}; ${j.items.length} video${yeni ? `, ${yeni} yeni təzə` : ""})`);
      return j;
    } catch {}
  }
  return null;
}
// Fasilə nə vaxt bitir (saniyə; isti işin müddətində), yoxsa null (gecə, gündəlik hədd — isti iş gözləmir).
function gozle(state, now, env = process.env) {
  const io = istiOptions(env), opt = options(env);
  for (let k = 0; k * 60 <= io.s; k++) if (!due(state, now + k * 60e3, opt)) return k * 60;
  return null;
}
// Təzə hadisənin fasilə keçidi (koordinator, 2026-12-01; ölçü — 30.11 isti saatı: hər işdə namizəd 15 dəqiqəlik fasilədə gözləyib,
// 23:48 kanal videosu fasilədə çıxıb 8 dəqiqə gözləyib). Fasilə tempdir (saatda 3–4), hadisə isə gözləməməlidir: mənbədə
// TEZE_KECID_DEQ (10) dəqiqədən təzə Azərbaycan hadisəsi (sayt xəbəri öz görüntüsü ilə, yerli kanal) fasiləni gözləmir. Qalır: son videodan
// ən az TEZE_KECID_ARA_MIN (5) dəqiqə, saatın Instagram hədəfi (VIDEO_SAAT_HEDEF, 4) dolmayıb, gündəlik hədd, gecə, sığorta, bütün qapılar.
// Boş sətir — keçid olar; yoxsa səbəb. TEZE_KECID=0 söndürür.
// Son videonun anı (fasilə üçün; koordinator, 2026-12-07 — sahib: «saatlardır normal video getmir»). _last seçim anında yazılır (eyni
// xəbər dalbadal hazırlanmasın), amma seçim montajda və ya son qapıda düşəndə video getmir. Ölçü (7.12): iş 47819943033 12:58-də kanal
// klipini seçdi, klip 204 s idi, 12:59-da «saxlandı» nəticəsi (pn: n boş, sc — seçim anı) birləşdi; növbəti iş (47820594691) yenə 12 dəqiqə
// «son video 2 dəq əvvəl» fasiləsini gözlədi, sonra 47825675829-un düşən seçimindən sonra 47833963728 də — 11:47–14:39 boşluğunun ~24
// dəqiqəsi. İndi _last-dan sonrakı seçimin nəticəsi bilinirsə və heç bir şəbəkəyə getməyibsə (n boş, x — uğursuz şəbəkə — yoxdur:
// paylaşım alınmayan video öz qaydasındadır — sığorta, təkrar), fasilə əvvəlki gedən videodan sayılır. Nəticə hələ yoxdursa (montaj
// gedir) — _last, əvvəlki kimi.
function sonVideo(state) {
  const last = Number(state?._last) || 0, pn = Object.entries(state?.pn || {}).filter(([, e]) => e && typeof e === "object");
  const netice = pn.filter(([, e]) => Number(e.sc) >= last && last > 0);
  if (!netice.length || netice.some(([, e]) => (Array.isArray(e.n) && e.n.length) || (Array.isArray(e.x) && e.x.length))) return last;
  return Math.max(0, ...pn.filter(([t, e]) => Array.isArray(e.n) && e.n.length && e.tur !== "hava" && (Number(e.sc) || Number(t)) < last).map(([t, e]) => Number(e.sc) || Number(t)));
}
function teziKecid(state, now, env = process.env, opt = options(env)) {
  if (env.TEZE_KECID === "0" || kohne(env) || !S.tezeOptions(env).on) return "söndürülüb";
  if (due(state, now, { ...opt, gapMin: 0 })) return "fasilədən başqa səbəb";
  const ara = num(env.TEZE_KECID_ARA_MIN, 5), ago = (now / 1000 - sonVideo(state)) / 60;
  if (ago < ara) return `son video ${Math.round(ago)} dəq əvvəl (keçid üçün ən az ${ara})`;
  const d = dusturOptions(env);
  if (d.on && saatBolgu(state, now, env).cem >= d.saatda) return `saatın hədəfi dolub (${d.saatda})`;
  return "";
}
function due(state, now, opt) {
  const sec = Math.floor(now / 1000), h = new Date(now + 4 * 3600e3).getUTCHours();   // Bakı vaxtı (UTC+4)
  if (h < opt.from || h > opt.to) return `Bakı vaxtı ${h}:00 — video ${opt.from}:00–${opt.to}:59 arası gedir`;
  const geri = geriAktiv(state, now), gapMin = geri ? Math.max(opt.gapMin, 30) : opt.gapMin, perDay = geri ? Math.min(opt.perDay, 30) : opt.perDay;
  const neden = geri ? ` (sığorta: ${geri.net} məhdudiyyəti — tezlik əvvəlki səviyyədə)` : "";
  const ago = Math.round((sec - sonVideo(state)) / 60), gap = gapMin - gapTol(gapMin);
  if (ago < gap) return `son video ${ago} dəq əvvəl, növbəti ${gap - ago} dəq sonra${neden}`;
  const day = Object.values(state.v || {}).filter(t => sec - t < 86400).length;
  if (day >= perDay) return `24 saatda ${day} video (hədd ${perDay})${neden}`;
  return "";
}

// --- Qaynar hadisə (sahib, 2026-11-29: «Ən son maraqlı hadisəni müəyyən edib ən tez həmin videonu yerləşdirmək lazımdır (məsələn:
// Beşiktaş maçı qalmaqalı kimi)») ---------------------------------------------------------------------------------------------
// Siqnal: qısa müddətdə çox fərqli mənbə (QAYNAR_DEQ dəqiqədə QAYNAR_N sayt) + hadisənin videosu olan mənbə (videoIpucu) + 15 istiqamətdən
// biri (protokol, zəif mövzu yox). Kalibrləmə (22.11–29.11 arxivi, 19 824 başlıq; qaynarlar-ın özü): 20 dəqiqədə 5 sayt + videolu —
// 7,3 gündə 17 hadisə (gündə ~2,3), hamısı xəbər, rəsmi görüş yox; Beşiktaş davası və Fira Cəlilovanın evinə basqın tutulur. Koordinator,
// 2026-11-29: 5 (6-da 9 hadisə idi); bir həftə sonra yanlış tutulanlar sayılır. Siqnal olanda bu hadisə üçün
// videolar arası fasilə (gapMin), mənbə həddi (min_menbe) və gecə pəncərəsi (VIDEO_SAAT) ötürülür — sahib, 2026-11-29: «gecədə olsa
// olsun — İstənilən vaxt 1-cilər arasında olmalıyıq»; QAYNAR_GECE=0 gecəni bağlayır. Gündəlik hədd qalır. Yalnız real kadr, kadr yoxlaması (qan qadağası), qayda (qırmızı xətt 2), bir hadisə —
// bir video dəyişmir: seçim xeberSec/pick-in öz yoludur. Sürətli xəbər dövrəsinə heç nə əlavə olunmur: siqnalı social.yml («Qaynar
// hadisə», ~11 dəqiqədə bir) hesablayır və video işini dispatch edir (qaynarTetik).
function qaynarOptions(env = process.env) {
  return { on: env.QAYNAR !== "0", n: Math.max(2, num(env.QAYNAR_N, 5)), deq: num(env.QAYNAR_DEQ, 20), yas: num(env.QAYNAR_YAS_DEQ, 90),
    gece: env.QAYNAR_GECE !== "0", tekrar: num(env.QAYNAR_TEKRAR_DEQ, 30) };
}
// Hadisənin mənbələrinin gəliş vaxtları (sayt başına ən erkən) və sürüşən pəncərədə n-ci mənbənin gəldiyi an.
function qaynarAni(uzv, qo) {
  const gel = new Map();
  const al = (src, at) => { const k = adi(src); if (!k || k === "8ulduz" || !Number.isFinite(at)) return; if (!gel.has(k) || at < gel.get(k)) gel.set(k, at); };
  for (const x of uzv) { al(x.a.source, x.at); for (const z of x.a.alts || []) al(z?.source, Date.parse(z?.publishedAt || "") || x.at); }
  const t = [...gel.values()].sort((a, b) => a - b);
  for (let i = 0; i + qo.n - 1 < t.length; i++) if (t[i + qo.n - 1] - t[i] <= qo.deq * 60e3) return { ilk: t[0], siqnal: t[i + qo.n - 1], say: t.length };
  return null;
}
// Qaynar hadisələr (ən təzə siqnal birinci): [{ ids, ilk, siqnal, say, title }]. Video olmuş, eyni mövzulu və ya yaxında sınanmış
// (state.qy: faylı tapılmadı) hadisə yoxdur.
function qaynarlar(articles, now, state, opt, qo = qaynarOptions(), D = dil()) {
  if (!qo.on) return [];
  const sec = now / 1000, out = [];
  for (const g of hadiseler(articles, now, { ...opt, maxAgeH: Math.max(opt.maxAgeH, 3) }, D)) {
    if (g.uzv.some(x => state.v[x.a.id] || state.q?.[x.a.id] || state.t[x.key] || (state.qy?.[x.a.id] && sec - state.qy[x.a.id] < qo.tekrar * 60))) continue;
    if (!g.uzv.some(x => videoIpucu(x.a))) continue;
    const an = qaynarAni(g.uzv, qo);
    if (!an || now - an.siqnal > qo.yas * 60e3) continue;
    if (g.uzv.some(x => state.topics.some(t => S.sameTopic(t, x.t)))) continue;
    const a = birlesik(g.uzv[0], g.uzv), title = S.clean(a.title);
    if (VS.protokol(a) || (D.re.zeif && D.re.zeif.test(title)) || !istiqamet(`${title} ${S.clean(a.summary)}`, D)) continue;
    out.push({ ids: g.uzv.map(x => x.a.id), ...an, title });
  }
  return out.sort((x, y) => y.siqnal - x.siqnal);
}
// Qaynar hadisənin vaxt qaydası: fasilə və gecə gözlənmir (QAYNAR_GECE=0 gecəni bağlayır); gündəlik hədd qalır.
function qaynarDue(state, now, opt, qo) {
  const h = new Date(now + 4 * 3600e3).getUTCHours();
  if (!qo.gece && (h < opt.from || h > opt.to)) return `Bakı vaxtı ${h}:00 — gecə pəncərəsi bağlıdır (QAYNAR_GECE=0)`;
  const day = Object.values(state.v || {}).filter(t => now / 1000 - t < 86400).length;
  return day >= opt.perDay ? `24 saatda ${day} video (hədd ${opt.perDay})` : "";
}
const bakuHHMM = t => new Date(t + 4 * 3600e3).toISOString().slice(11, 16);
// Canlı lent (live budağı, dəqiqəlik; main-in data/news.json-u 10–16 dəqiqə gecikir): son tam dəqiqənin latest.az.json-u, alınmasa
// ümumi data/latest.az.json. raw.githubusercontent budaq yolunu 5 dəqiqə keşləyir — dəqiqə yolu (m/<dəqiqə>/) yenidir. Eyni nömrəli
// xəbər canlı nüsxə ilə əvəzlənir (alts təzədir). Qayda (policyViolation) birləşdirmədən sonra çağıranda tətbiq olunur.
async function canliLent(articles, { env = process.env, fetch: f = globalThis.fetch, now = Date.now(), log = () => {} } = {}) {
  if (env.QAYNAR_CANLI === "0" || !f) return articles;
  const base = env.QAYNAR_CANLI || "https://raw.githubusercontent.com/8ulduz/8ulduz/live/";
  const lang = dil().lent.dil || "az", m = Math.floor(now / 60e3) - 1;
  for (const u of [`${base}m/${m}/latest.${lang}.json`, `${base}data/latest.${lang}.json`]) {
    try {
      const r = await f(u, { signal: AbortSignal.timeout(8000) });
      if (!r?.ok) continue;
      const list = (await r.json())?.articles;
      if (!Array.isArray(list) || !list.length) continue;
      const by = new Map((articles || []).map(a => [a.id, a]));
      for (const a of list) if (a?.id) by.set(a.id, a);
      log(`video: canlı lent — ${list.length} xəbər (${u.includes("/m/") ? "dəqiqə" : "ümumi"} faylı)`);
      return [...by.values()];
    } catch {}
  }
  log("video: canlı lent oxunmadı — yalnız data/news.json");
  return articles;
}
// social.yml «Qaynar hadisə»: siqnal varsa və vaxtıdırsa video işini dispatch edir (növbədə gözləyən iş varsa yox). GITHUB_TOKEN
// workflow_dispatch başlada bilir (actions: write). Qaytarır: { hot, why, dispatched }.
async function qaynarTetik({ articles, state, env = process.env, now = Date.now(), fetch: f = globalThis.fetch, log = console.log }) {
  const opt = options(env), qo = qaynarOptions(env), hot = qaynarlar(articles, now, state, opt, qo);
  if (!hot.length) { log("qaynar: siqnal yoxdur"); return { hot, why: "siqnal yoxdur", dispatched: false }; }
  const h = hot[0];
  log(`qaynar: ${h.say} mənbə, ${qo.n} sayt ${qo.deq} dəqiqə ərzində (ilk ${bakuHHMM(h.ilk)}, siqnal ${bakuHHMM(h.siqnal)} Bakı) — ${h.title}`);
  const why = qaynarDue(state, now, opt, qo);
  if (why) { log(`qaynar: ${why}`); return { hot, why, dispatched: false }; }
  const repo = env.GITHUB_REPOSITORY, tok = env.GH_TOKEN || env.GITHUB_TOKEN;
  if (!repo || !tok) { log("qaynar: GH_TOKEN yoxdur — dispatch edilmir"); return { hot, why: "açar yoxdur", dispatched: false }; }
  const api = `https://api.github.com/repos/${repo}/actions/workflows/sosial-video.yml`, hdr = { authorization: `Bearer ${tok}`, accept: "application/vnd.github+json" };
  try {
    const q = await f(`${api}/runs?branch=main&status=queued&per_page=1`, { headers: hdr, signal: AbortSignal.timeout(10000) }).then(r => r.json());
    if (q?.total_count > 0) { log("qaynar: video işi artıq növbədədir"); return { hot, why: "növbədə", dispatched: false }; }
    const r = await f(`${api}/dispatches`, { method: "POST", headers: { ...hdr, "content-type": "application/json" }, body: JSON.stringify({ ref: "main" }), signal: AbortSignal.timeout(10000) });
    if (r.status !== 204) { log(`qaynar: dispatch alınmadı (${r.status})`); return { hot, why: `dispatch ${r.status}`, dispatched: false }; }
  } catch (e) { log(`qaynar: dispatch alınmadı (${e?.name || "xəta"})`); return { hot, why: "şəbəkə", dispatched: false }; }
  log("qaynar: video işi başladıldı (sosial-video.yml)");
  return { hot, why: "", dispatched: true };
}

// --- Hava videosu: vaxt qaydası ---------------------------------------------------------------------------------------------
// Bakı vaxtı (UTC+4, yay vaxtı yoxdur): gün («2026-11-24») və gecə yarısından dəqiqə.
const bakuClock = now => { const d = new Date(now + 4 * 3600e3); return { day: d.toISOString().slice(0, 10), min: d.getUTCHours() * 60 + d.getUTCMinutes(), h: d.getUTCHours() }; };
const hhmm = m => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
// HAVA_VAXT (20:45): sabahkı proqnoz axşam — ICON modelinin günorta buraxılışı (12 UTC) Open-Meteo-da ~20:25-də olur, adamlar sabahı
// axşam planlayır; MHX-in proqnozu günortadır, rəqiblərin videosu ~17:30 (docs/sosial-video.md «Hava videosu»). Pəncərə xəbər videosunun
// saatlarının sonuna qədərdir (VIDEO_SAAT, 23:59): bir dövrə alınmasa növbəti 30 dəqiqədə yenidən.
function havaOptions(env = process.env) {
  const [h, m] = String(env.HAVA_VAXT || "20:45").split(":").map(Number);
  const ok = Number.isInteger(h) && h >= 0 && h < 24 && Number.isInteger(m) && m >= 0 && m < 60;
  return { on: env.HAVA_VIDEO !== "0", from: ok ? h * 60 + m : 20 * 60 + 45, to: options(env).to };
}
function havaDue(state, now, ho) {
  if (!ho.on) return "hava videosu söndürülüb (HAVA_VIDEO=0)";
  const c = bakuClock(now);
  if (c.min < ho.from || c.h > ho.to) return `hava videosu Bakı vaxtı ${hhmm(ho.from)}–${ho.to}:59 arası`;
  if (state.hava?.[c.day]) {
    // Köhnə rejim proqnozu yalnız önizləməyə göndərib. Həmin gün bir dəfə yeni
    // məlumatla hazırla. Yeni seçimin vaxtı əvvəlki önizləmədən böyük olacaq.
    const qeyd=Object.entries(state.pn||{}).filter(([t,e])=>e?.tur==="hava" && bakuClock(Number(t)*1000).day===c.day);
    const gozleyir=qeyd.some(([t,e])=>e.s==="təsdiq gözləyir" && e.n?.length===0 && !e.x?.length && Number(t)>=state.hava[c.day]);
    if (!gozleyir || qeyd.some(([,e])=>e.n?.length || e.x?.length)) return "bu günün hava videosu hazırlanıb";
  }
  return "";
}
// Maraqlı video: 2026-11-26-dan susmaya görə söndürülüb (sahibin qərarı) — yalnız MARAQLI_VIDEO=1 açır. Gündəlik hədd və öz fasiləsi.
// state.m: mövzu → vaxt (3 gün saxlanır: mövzu təkrarlanmır).
const MARAQLI_SONDU = "maraqlı video söndürülüb (sahib, 2026-11-26; açmaq: MARAQLI_VIDEO=1)";
function maraqliOptions(env = process.env) {
  return { on: env.MARAQLI_VIDEO === "1", perDay: num(env.MARAQLI_GUNDE, 10), gapMin: num(env.MARAQLI_ARA_MIN, 60) };
}
const maraqliSay = (state, now) => Object.values(state.m || {}).filter(t => now / 1000 - t < 86400).length;
// "" — vaxtıdır; yoxsa səbəb. fill: uyğun xəbər yoxdur — öz fasiləsi gözlənmir, yalnız gündəlik hədd.
function maraqliDue(state, now, mo, fill = false) {
  if (!mo.on) return MARAQLI_SONDU;
  const day = maraqliSay(state, now);
  if (day >= mo.perDay) return `24 saatda ${day} maraqlı video (hədd ${mo.perDay})`;
  const last = Math.max(0, ...Object.values(state.m || {})), ago = Math.floor((now / 1000 - last) / 60);
  if (!fill && ago < mo.gapMin) return `son maraqlı video ${ago} dəq əvvəl (ara ${mo.gapMin} dəq)`;
  return "";
}
// Mövzu + fakt + görüntü → <qovluq>/xeber.json (tur: "maraqli"). Alınmasa null (xəbər videosu gedir).
async function maraqliSec({ now, state, env, fetch: f, policy, dir, log, post, hazirla = VM.hazirla }) {
  let x = null;
  try {
    x = await hazirla({ now, env, fetch: f, policy, dir, log, istifade: new Set(Object.keys(state.m || {})), klip: new Set(Object.keys(state.klip || {})) });
  } catch (e) { log(`::warning::maraqlı video alınmadı — ${String(e?.message || e).slice(0, 300)}`); return null; }
  if (!x) return null;
  const kohne = maraqliKohne(x, now);
  if (kohne) { log(`video: ${kohne}`); return null; }
  const { klip, ...rest } = x;
  const out = { ...rest, klipler: klip.map(k => k.file), goruntu: klip.map(goruntuSetir), goruntuMenbe: VS.kredit(klip) };
  fs.writeFileSync(path.join(dir, "xeber.json"), JSON.stringify(out, null, 1));
  if (post) {
    const t = Math.floor(now / 1000);
    state.v[out.id] = t; state._last = t; (state.m ||= {})[out.movzu] = t;
    for (const k of klip) (state.klip ||= {})[`${k.p}:${k.id}`] = t;
  }
  log(`maraqlı video: seçildi — ${out.title} (${out.sourceUrl})`);
  output("hazir", "1");
  output("tur", "maraqli");
  return out;
}

// Plan + görüntü → <qovluq>/xeber.json (tur: "hava"). Məlumat və rəqəm yoxlaması video-hava.cjs-dədir; keçməsə video yoxdur.
async function havaHazirla({ raw, app, now, state, env = process.env, fetch: f = globalThis.fetch, policy = () => false, dir, log = console.log, post = true, footage = true, arxiv = [] }) {
  const list = VH.cities(app), today = bakuClock(now).day, day = bakuClock(now + 86400e3).day;
  if (env.HAVA_BU_GUN === "1") {
    const real = bakuClock(Date.now()).day, sabah = bakuClock(Date.now() + 86400e3).day;
    if (day !== real && day !== sabah) throw new Error(`hava: proqnoz günü ${day} bu gün (${real}) və ya sabah deyil — video hazırlanmır`);
  }
  const { rows, why } = VH.parse(raw, list, day);
  if (why.length) log(`hava videosu: ötürülən şəhər — ${why.join("; ")}`);
  const p = VH.plan(rows, day, { label: c => app.wxCode(c)[0], now });
  const bad = VH.yoxla(p, rows);
  if (bad) throw new Error(`rəqəm yoxlaması — ${bad}`);
  if (policy(VH.policyRow(p))) throw new Error("mətn saytın qaydasından keçmir");
  fs.mkdirSync(dir, { recursive: true });
  // Görüntü: hava şəraitinə uyğun səhnə, əvvəl Bakının özü (video-hava.cjs sahneler). Yer icazəsi: Azərbaycan və Bakı — yad yerin
  // etiketli klipi atılır, kadrı montaj redaktoru yoxlayır. KLIP_MIN-dən az uyğun klip varsa görüntüsüz (brend fonu): hava videosu
  // gündəlikdir, rəqəmlər əsasdır — xəbər videosundakı kimi ötürülmür.
  // Arxiv (video-arxiv.cjs, seçim video-hava.cjs arxivSecim): əvvəl Bakının yeri yoxlanmış, sabahkı havada çəkilmiş klipi — başlıq kadrı.
  const ax = VH.arxivSecim(p);
  let klip = footage && VS.goruntuVar(env, arxiv) ? await VS.goruntu(VH.sahneler(p), dir, { env, fetch: f, log, say: 6, category: "hava",
    istifade: new Set(Object.keys(state.klip || {})), yer: ["Azerbaijan"], xeber: { title: p.headline, text: p.text, yer: ax.yer }, arxiv, hava: ax.hava }) : [];
  if (klip.length && klip.length < KLIP_MIN) {
    for (const k of klip) fs.rmSync(path.join(dir, k.file), { force: true });
    log(`hava videosu: uyğun görüntü ${klip.length} klip (ən az ${KLIP_MIN}) — brend fonu ilə`);
    klip = [];
  }
  // gun: seçim günü (Bakı) — paylaşma gecə yarısından sonra bitsə də hava videosu bu günə yazılır (paylas).
  // Telegram da seçimdə yoxlanmış 8ULDUZ mənbə adı və hava səhifəsi ilə eyni yoxlamadan keçir.
  const x = { ...p, ...VH.policyRow(p), gun: today, ...(klip.length ? { klipler: klip.map(k => k.file), goruntu: klip.map(goruntuSetir), goruntuMenbe: VS.kredit(klip) } : {}) };
  fs.writeFileSync(path.join(dir, "xeber.json"), JSON.stringify(x, null, 1));
  if (post) {
    const t = Math.floor(now / 1000);
    (state.hava ||= {})[today] = t;   // seçim günü sayır: video alınmasa da eyni gün hər 30 dəqiqədə təkrar hazırlanmır
    for (const k of klip) (state.klip ||= {})[`${k.p}:${k.id}`] = t;
  }
  log(`hava videosu: hazırlanır — ${p.title} (${p.link})`);
  output("hazir", "1");
  output("tur", "hava");
  return x;
}
async function havaSec({ app, now, state, env, fetch: f, policy, dir, log, post, arxiv }) {
  try {
    const raw = await VH.fetchData(VH.cities(app), { fetch: f, env, wait: num(env.HAVA_WAIT_MS, 5000) });
    return await havaHazirla({ raw, app, now, state, env: { ...env, HAVA_BU_GUN: "1" }, fetch: f, policy, dir, log, post, arxiv });
  } catch (e) {
    log(`::warning::hava videosu alınmadı — ${String(e?.message || e).slice(0, 300)}; növbəti pəncərədə yenidən`);
    return null;
  }
}

async function sourcePage(a, f) {
  if (!/^https?:\/\//.test(String(a.sourceUrl || ""))) return "";
  return f(a.sourceUrl, { headers: { "user-agent": UA }, signal: AbortSignal.timeout(10000) })
    .then(r => (r?.ok && r.text ? r.text() : ""), () => "").catch(() => "");
}

// Tamaşaçı marağının çəkisi (2026-11-26, docs/sosial-video.md «Rəqib təhlili» və «Video mövzuları»): sıra mənbə sayı × bölmənin əmsalı ×
// zəif mövzu əmsalı × güclü istiqamət əmsalı. Ən çox mənbəli xəbər çox vaxt rəsmi tədbirdir (sammit, forum, səfər, bəyanat, statistika,
// ildönümü) — onu hamı yazır, amma ən az baxılan videolar elə bunlardır (baku.ws_official, 12–25 noyabr: belə Reels 6–7 min baxış, orta
// 50 min; böyük Azərbaycan Instagram hesablarında rəsmi səfər videoları oxuaz-da 1–2 min, median 17,6 min).
// Güclü istiqamətlər (sahib, 2026-11-26, «hamısına bəli»): həmin hesabların ən çox baxılan Reels-lərinin 15 istiqaməti — ordu və şəhid,
// tanınmış adamın itkisi, insan hekayəsi, polis, fırıldaq, qəzalar, sakin şikayəti, faktiki hava hadisəsi, yerli və xarici futbol, avto
// yarış, konsert, Türkiyədən hadisə, texnologiya, ekstremal an. Başlıq və xülasədə uyğun gələn istiqamətlərin ən böyük əmsalı götürülür.
// Başlıqda zəif mövzu sözü varsa xəbər rəsmi tədbirdir: güclü istiqamət əmsalı verilmir. Heyvan, təbiət, kosmos (x.cixar) insan hadisəsi
// olmadan zəif sayılır. Əmsallar profildədir (lent.ceki: bolme, zeif, zeif_emsal, guclu); prezident bölməsinə bölmə əmsalı yoxdur.
// Mənbə həddi (min_menbe) dəyişmir.
// Videolu xəbər: lentin nişanı (a.video, updater.py is_video) və ya başlıqda «video» — «VİDEO» da (JS-in /i-si «İ»-ni «i» saymır).
const VIDEO_SOZ = /v[iİ]deo/i;
const videoIpucu = a => Boolean(a?.video) || VIDEO_SOZ.test(String(a?.title || "")) || (a?.alts || []).some(x => VIDEO_SOZ.test(String(x?.title || "")));
// kadr: mənbə səhifəsində hadisənin öz video faylı TAPILIB (video-menbe.cjs; sahib, 2026-11-27, «A»): videolu (×1,3) əvəzinə
// lent.ceki.menbe_emsal (×1,6). Yalnız «video» sözü faylın olması demək deyil (çox vaxt YouTube pəncərəsidir) — ona görə ×1,3 qalır.
function cekisi(a, D = dil(), { kadr = false } = {}) {
  const c = D.lent.ceki || {}, title = S.clean(a?.title);
  let k = Number(c.bolme?.[a?.category]) || 1;
  if (D.re.zeif && D.re.zeif.test(title)) k *= Number(c.zeif_emsal) || 1;
  else {
    const g = istiqamet(`${title} ${S.clean(a?.summary)}`, D);
    if (g) k *= g.emsal;
    else if (cixarilir(title, D)) k *= Number(c.zeif_emsal) || 1;
  }
  // Videolu xəbər (mənbədə hadisənin öz görüntüsü var; video-menbe.cjs onu videomuza qoyur): ən çox baxılanların hamısı belədir.
  if (kadr) k *= Number(c.menbe_emsal) || Number(c.video_emsal) || 1;
  else if (videoIpucu(a)) k *= Number(c.video_emsal) || 1;
  return k;
}

// --- Bir hadisə bir dəfə sayılır (sahib, 2026-11-27, «A»; docs/sosial-video.md «Seçim: bir hadisə, öz görüntü, gecə») ---------------
// 2026-11-26-da «Beşiktaş» – «Hapoel Beer-Şeva» matçındakı dava (Batumi) lentdə 17:30-dan idi, amma ~15 qrupa bölünmüşdü (hər birində
// 1–6 mənbə): heç biri tək başına 4 mənbəyə çatmırdı, ən yaxşısı 18:47-də 21-ci idi. Bizim.Media-nın öz faylı olan «insident yarandı
// - Video» (3 mənbə) video olmadı, Baku.ws isə stadionun öz kadrı ilə verdi. Saytın qrupları (updater.py group_duplicates) qəsdən
// dardır — lentdə ayrı xəbərlər yaxşıdır; video üçün isə hadisə birdir. Burada eyni hadisənin parçaları birləşir, mənbələr bir dəfə
// sayılır. Eyni hadisə: başlıq eynidir (titleKey), social.cjs-in mövzu qaydası (sameTopic), və ya 4 saat içində:
//   - başlıqlarda dırnaqdakı iki ad ortaqdır (klub, təşkilat: “Beşiktaş” – “Hapoel”); ölkə adları dırnaqda yazılmır — «Rusiya» +
//     «Ukrayna» müharibənin hər xəbərində var, iki ad qaydası onları bir «hadisə» edirdi;
//   - bir xüsusi ad və ən azı 3 söz kökü ortaqdır və bu, qısa başlığın yarısıdır («Beşiktaş»ın matçı dayandırıldı ≈ «Beşiktaş» –
//     «Hapoel» matçında insident … dayandırıldı). Ad tək başına bəs deyil: «Bakıda metro açıldı» ≠ «Bakıda məktəb açıldı». Böyük
//     hərfli söz («DAVA», «SON DƏQİQƏ») ad sayılmır: 18:47 lentində «“Beşiktaş”ın İsrail klubu ilə qarşılaşmasında DAVA» «İsrail azana
//     qarşı çıxdı - Parlamentdə dava düşdü» ilə birləşirdi («İsrail», «DAVA», «qarşı» — 8 kökdən 3-ü).
// Qrup zəncirlə böyüyür (A≈B, B≈C).
const NEAR_S = 4 * 3600;   // social.cjs NEAR_H: eyni hadisənin parçaları saatlar içində gəlir
const ortaq = (x, y) => x.filter(w => y.includes(w)).length;
const kok5 = s => s.toLocaleLowerCase("az").slice(0, 5);
// Xüsusi adlar: topicOf-un adlarından (social.cjs stems: ilk 5 hərf) yalnız «Böyük + kiçik» yazılanlar; dirnaq — dırnaqdakılar.
function adlari(a, t) {
  const title = S.clean(a.title), w = new Set((title.match(/\p{Lu}\p{Ll}{3,}/gu) || []).map(kok5));
  const q = new Set([...title.matchAll(/[«"“„]([^«»"“”„]{2,40})[»"”“]/gu)].flatMap(m => (m[1].match(/\p{Lu}\p{Ll}{3,}/gu) || []).map(kok5)));
  return { ad: t.names.filter(n => w.has(n)), dirnaq: t.names.filter(n => q.has(n)) };
}
// Hadisənin özünü göstərməyən ümumi sözlər (turnir, idman, vaxt): iki futbol xəbəri yalnız «Çempionlar Liqası», «matç», «qol» ilə eyni hadisə
// olmur (sahib, 2026-12-09: 30 əlaqəsiz futbol xəbəri bir hadisə sayıldı, Vilyarreal klipinə Teleqraf-ın statistika mətni yazıldı).
const UMUMI_KOK = new Set(["çempi", "liqas", "liqad", "liqan", "avrop", "futbo", "mövsü", "matça", "matçı", "matçd", "oyunu", "oyund", "turni", "turda", "komand", "qolu", "qolla", "qolun", "qolda", "hesab", "qalib", "qələb", "məğlu", "yığma", "klubu", "klubl", "stadi", "azərb", "bakıd", "bakın", "dünya", "xəbər", "görüş", "yarış", "birin", "idman"]);
const xususi = h => (h || []).filter(w => !UMUMI_KOK.has(w));
function eyniHadise(x, y) {
  if (x.key === y.key || (x.t.key && x.t.key === y.t.key)) return true;
  if (Math.abs(x.t.at - y.t.at) >= NEAR_S) return false;
  const ad2 = c => (c || []).filter(p => !p.split(" ").some(w => UMUMI_KOK.has(w)));   // «Çempionlar Liqası» ad və soyad deyil
  if (ad2(x.t.cut).some(p => ad2(y.t.cut).includes(p))) return true;   // eyni adamın adı və soyadı
  if (ortaq(x.dirnaq, y.dirnaq) >= 2) return true;
  if (x.t.prez && y.t.prez && S.sameTopic(x.t, y.t)) return true;
  // Həqiqi başlıq/ad oxşarlığı: ümumi sözlərdən başqa ən azı 2 ortaq söz kökü (kateqoriya və turnir adı bəs etmir).
  const xs = ortaq(xususi(x.t.head), xususi(y.t.head));
  if (xs < 2) return false;
  if (S.sameTopic(x.t, y.t)) return true;
  const soz = ortaq(x.t.head, y.t.head);
  return ortaq(x.ad, y.ad) >= 1 && soz >= 3 && soz * 2 >= Math.min(x.t.head.length, y.t.head.length);
}
// Hadisə təkrarı (koordinator, 2026-12-02) və platformanın öz siyahısı: video-tekrar.cjs (YouTube və TikTok da işlədir).
const VTK = require("./video-tekrar.cjs");
const VE = require("./video-eman.cjs");
const VDG = require("./video-dogrula.cjs");
const VAI = require("./video-ai.cjs");   // süni intellekt görüntü qapısı (dogrulaSec-də başlığın yoxlaması ilə paralel)
const VTC = require("./video-tecili.cjs"), VTL = require("./video-tecili-lent.cjs");
const { HADISE_H, HADISE_YENI_H, hadiseIzi, hadiseTekrar } = VTK;
// Video yalnız videolarla müqayisə olunur: şəkilli postdan sonra eyni hadisənin videosu bir dəfə gedə bilər (koordinator, 2026-12-03).
const platformaTekrar = (x, postlar, now, env = process.env) => VTK.platformaTekrar(x, postlar, now, env, { cagiris: P().ig_cagiris || "", sekilsiz: true });

const menbeSayi = a => 1 + (Array.isArray(a?.alts) ? a.alts.length : 0);
const adi = s => S.clean(s).toLocaleLowerCase("az");
const adlar = a => [a?.source, ...(a?.alts || []).map(y => y?.source)].map(adi);

// Gecə yığını (sahib, 2026-11-27, «A»): video gecə getmir (VIDEO_SAAT 8-23: 00:00–07:59). Bu vaxt dərc olunan xəbərin yaşı (3 saat)
// səhərin ilk pəncərəsindən (08:00) sayılır, dərc vaxtından yox: gecənin hadisəsi 08:00–10:59 pəncərələrində namizəddir. Pəncərədən
// əvvəl (önizləmə) və pəncərədə dərc olunan xəbərin yaşı dərc vaxtındandır.
const yasBasi = (at, now, opt) => S.yasBasi(at, now, opt);   // social.cjs — kanal videosu da işlədir

// Lentin dilindəki son xəbərlər hadisə qrupları ilə: { uzv: [{ a, at, key, t }], say, prez }. uzv sırası nümayəndə sırasıdır:
// videolu əvvəl (mənbə səhifəsində fayl ola bilər), sonra çox mənbəli, sonra təzə. say: ən böyük parçanın mənbə sayı + digər
// parçalardakı yeni saytlar (adı ilə; 8ULDUZ sayılmır). Tək xəbərdə say əvvəlki kimidir (1 + alts).
function hadiseler(articles, now, opt, D = dil()) {
  const lang = D.lent.dil || "az", list = [];
  for (const a of articles || []) {
    if (!/^[0-9a-f]{16}$/.test(String(a?.id || "")) || a.lang !== lang || !S.clean(a.title)) continue;
    const at = Date.parse(a.publishedAt || "");
    if (!Number.isFinite(at) || at - now > 10 * 60e3 || now - yasBasi(at, now, opt) > opt.maxAgeH * 3600e3) continue;
    const t = S.topicOf(a, at / 1000);
    list.push({ a, at, key: S.titleKey(a), t, ...adlari(a, t) });
  }
  const p = list.map((_, i) => i), kok = i => (p[i] === i ? i : (p[i] = kok(p[i])));
  // Zəncirvari birləşmə yoxdur (A~B, B~C ⇒ A~C deyil): iki qrup yalnız aralarındakı oxşar cütlər kifayət qədərdirsə birləşir (böyük qrupun ≥ 25%-i).
  for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
    const ri = kok(i), rj = kok(j);
    if (ri === rj || !eyniHadise(list[i], list[j])) continue;
    const A = list.map((_, k) => k).filter(k => kok(k) === ri), B = list.map((_, k) => k).filter(k => kok(k) === rj);
    let m = 0; for (const a of A) for (const b of B) if (eyniHadise(list[a], list[b])) m++;
    if (m >= Math.max(1, Math.ceil(0.25 * Math.max(A.length, B.length)))) p[ri] = rj;
  }
  const qruplar = new Map();
  list.forEach((x, i) => { const r = kok(i); if (!qruplar.has(r)) qruplar.set(r, []); qruplar.get(r).push(x); });
  return [...qruplar.values()].map(uzv => {
    uzv.sort((x, y) => Number(videoIpucu(y.a)) - Number(videoIpucu(x.a)) || menbeSayi(y.a) - menbeSayi(x.a) || y.at - x.at);
    const boyuk = uzv.reduce((m, x) => (menbeSayi(x.a) > menbeSayi(m.a) ? x : m)), var_ = new Set(adlar(boyuk.a));
    let say = menbeSayi(boyuk.a);
    for (const x of uzv) for (const s of adlar(x.a)) if (s && s !== "8ulduz" && !var_.has(s)) { var_.add(s); say++; }
    return { uzv, say, prez: uzv.some(x => x.a.category === "prezident") };
  });
}

// Qrupun nümayəndəsi: öz mənbələri + qrupun digər xəbərləri və onların mənbələri (alts). Videoda «Mənbə: …» bütün hadisəni göstərir,
// mənbə videosu (video-menbe.cjs, 4 səhifəyə qədər) bu səhifələrə də baxır — videolu səhifələr əvvəl.
function birlesik(x, uzv) {
  const a = x.a, var_ = new Set(adlar(a)), elave = [];
  const al = (y, ip) => { const k = adi(y?.source); if (!k || k === "8ulduz" || var_.has(k)) return; var_.add(k); elave.push({ y, ip }); };
  for (const o of uzv) {
    if (o === x) continue;
    al({ source: o.a.source, sourceUrl: o.a.sourceUrl, title: o.a.title, publishedAt: o.a.publishedAt, lang: o.a.lang }, Boolean(o.a.video) || VIDEO_SOZ.test(String(o.a.title || "")));
    for (const z of o.a.alts || []) al(z, VIDEO_SOZ.test(String(z?.title || "")));
  }
  if (!elave.length) return a;
  const hamisi = [...(a.alts || []).map(y => ({ y, ip: VIDEO_SOZ.test(String(y?.title || "")) })), ...elave];
  return { ...a, alts: [...hamisi.filter(e => e.ip), ...hamisi.filter(e => !e.ip)].map(e => e.y) };
}

// Ən vacib, hələ video olmamış, izahı olan xəbər. Seçilməyənlər state.skip-ə düşür (hər dövrədə yenidən oxunmasın).
// Namizəd hadisə qrupudur (hadiseler): mənbə həddi qrupun mənbələrinə, sıra mənbə sayı × nümayəndənin çəkisinə (cekisi) görədir.
// Qrupun bir xəbərindən video olubsa (state.v, state.q, state.t) və ya biri paylaşılmış mövzudadırsa, hadisə bir də getmir.
// kadr (sahib, 2026-11-27, «A»): yalnız mənbə səhifəsində öz video faylı olan xəbər. Belə xəbərə 4 deyil, lent.min_menbe_kadr (2)
// mənbə bəs edir və X/dünya videosundan əvvəl gedir (sec). Səhifələr bütün lent üçün oxunmur: sıranın ilk SECIM_MAX hadisəsindən
// videolu olanlara (videoIpucu) baxılır — sırada videolu xəbər «faylı var» kimi (×menbe_emsal) çəkilir, video yoxdursa düşür.
// Hər yoxlama yox: dövrədə ən çox SECIM_MAX dəfə; yoxlanan xəbər yaddaşdadır (memo), adi seçimdə onun səhifəsi bir də yoxlanmır.
// Qaytarır: { a, text, topic, page, qrup, mv? } — mv: tapılmış fayl (kadr), null — yoxlanıb, yoxdur; sahə yoxdursa — yoxlanmayıb.
async function pick({ articles, state, now, opt, fetch: f, policy, log, only = "", kadr = false, menbe = MV.menbeVideo, env = process.env, dir = "", memo = new Map(), qaynar = null }) {
  const sec = Math.floor(now / 1000), D = dil();
  if (only) {   // əl ilə (VIDEO_XEBER): verilən xəbər, qrupsuz və yoxlamasız
    for (const a of (articles || []).filter(a => a.id === only)) {
      const page = await sourcePage(a, f), text = S.describe(a, page, policy, D.re.herf);
      if (text) return { a, text, topic: S.topicOf(a, Date.parse(a.publishedAt) / 1000 || sec), page, qrup: [a.id] };
    }
    return null;
  }
  const kadrMin = num(D.lent.min_menbe_kadr, 2);
  const yarar = x => {
    if (!VS.protokol(x.a)) return true;
    state.skip[x.a.id] = sec; log(`video: protokol xəbəri (görüş, qəbul, təbrik) — kadrla göstərilmir, ötürülür — ${S.clean(x.a.title)}`); return false;
  };
  const rows = [], te = S.tezeOptions(env);
  if (kohne(env)) te.on = false;
  let kohneSay = 0;
  for (const g of hadiseler(articles, now, opt, D)) {
    for (const x of g.uzv) ilkGor(state, x.a.id, now);
    if (env.VIDEO_XEBER_CANLI === "1" && g.uzv.some(x => VTK.vaxtRedd(VTK.xeberSon(x.a, env), now))) continue;
    const uzv = g.uzv.filter(x => !state.skip[x.a.id]);
    if (!uzv.length || g.uzv.some(x => state.v[x.a.id] || state.q?.[x.a.id] || state.t[x.key])) continue;
    if (g.uzv.some(x => state.topics.some(t => S.sameTopic(t, x.t)))) {
      for (const x of uzv) state.skip[x.a.id] = sec;
      log(`video: eyni mövzuda video var, ötürülür — ${S.clean(uzv[0].a.title)}${g.uzv.length > 1 ? ` (+${g.uzv.length - 1} eyni hadisə)` : ""}`);
      continue;
    }
    // Xidmət xəbəri (sahib, 2026-11-30): məzənnə, hava proqnozu və köhnəlmiş tıxac xəbərindən video hazırlanmır.
    const xr = xidmetReddi(uzv[0].a, now, env, D);
    if (xr) { for (const x of uzv) state.skip[x.a.id] = sec; log(`video: ${xr}, ötürülür — ${S.clean(uzv[0].a.title)}`); continue; }
    // Təzəlik (social.cjs tezeOptions): videonun öz xəbəri (nümayəndə) AZ_YAS_DEQ-dən təzə olmalıdır (gecə yığını qaydası ilə) — köhnə
    // üzvlər yalnız hadisənin mənbə sayına düşür. Hadisənin ilk xəbəri ilə yox: böyük hadisə saytlara tədricən düşür (2026-11-26,
    // Beşiktaş: ilk xəbər 21:30, qaynar siqnal 22:26). Təzə üzvü olmayan hadisə namizəd deyil (siyahıya düşmür — yaş yalnız artır).
    const yasOf = x => S.yasDeq(x.at, now, opt, true), tezeUzv = te.on ? uzv.filter(x => yasOf(x) <= te.az) : uzv;
    if (!tezeUzv.length) { kohneSay++; continue; }
    // Prezident bölməsi mənbə sayından asılı deyil (social.cjs candidates qaydası).
    const say = g.prez ? Math.max(g.say, opt.minSources) : g.say, a = birlesik(tezeUzv[0], g.uzv), ip = videoIpucu(a);
    // Qaynar hadisə: yalnız siqnalı olan hadisə, mənbə həddi ötürülür (siqnalın özü ən az QAYNAR_N mənbədir).
    if (qaynar) { if (!g.uzv.some(x => qaynar.has(x.a.id))) continue; }
    else if (kadr ? !(say >= opt.minSources || (ip && say >= kadrMin)) : say < opt.minSources) continue;
    // Sırada yaşın çəkisi: nümayəndənin yaşı (təzə 1, həddə 0,25).
    const yas = yasOf(tezeUzv[0]);
    rows.push({ g, uzv: tezeUzv, say, ip, yas, score: say * Math.max(...tezeUzv.map(x => S.reportajBal(x.a, now))) * cekisi(a, D, { kadr: kadr && ip }) * (te.on ? S.tezlik(yas, te.az) : 1), at: tezeUzv[0].at });
  }
  if (kohneSay) log(`video: ${kohneSay} hadisənin ${te.az} dəqiqədən təzə xəbəri yoxdur — onlardan video getmir (AZ_YAS_DEQ)`);
  rows.sort((x, y) => y.score - x.score || y.at - x.at);
  const qrup = r => r.g.uzv.map(x => x.a.id);
  if (kadr) {
    for (const r of rows.slice(0, SECIM_MAX)) {
      if (!r.ip || memo.size >= SECIM_MAX) continue;
      const x = r.uzv.find(yarar);
      if (!x || memo.has(x.a.id)) continue;
      const a = birlesik(x, r.g.uzv), page = await sourcePage(a, f);
      if (dir) fs.mkdirSync(dir, { recursive: true });
      const mv = await menbe(a, page, { env, fetch: f, log, dir }).catch(e => { log(`mənbə videosu: alınmadı — ${String(e?.message || e).slice(0, 160)}`); return null; });
      memo.set(x.a.id, null);   // yoxlanıb: tapılsa da bu xəbər bir də yoxlanmır (ya indi seçilir, ya ötürülür)
      if (!mv) continue;
      // Fayl qrupun başqa xəbərinin səhifəsindəndirsə, video o xəbərlə gedir: mətn görüntü ilə eyni hadisədən olsun.
      const oz = y => y.a.sourceUrl === mv.sehife || (y.a.alts || []).some(z => z?.sourceUrl === mv.sehife);
      const sahib = oz(x) ? x : r.uzv.find(y => y !== x && oz(y) && !VS.protokol(y.a)) || x;
      const b = sahib === x ? a : birlesik(sahib, r.g.uzv), bpage = sahib === x ? page : await sourcePage(b, f);
      const text = S.describe(b, bpage, policy, D.re.herf);
      if (!text) { state.skip[sahib.a.id] = sec; fs.rmSync(path.join(dir, mv.file), { force: true }); log(`video: izah tapılmadı, ötürülür — ${S.clean(b.title)}`); continue; }
      log(`video: öz görüntülü xəbər — ${r.say} mənbə${r.g.uzv.length > 1 ? ` (${r.g.uzv.length} xəbər bir hadisə)` : ""}, görüntü: ${mv.kredit} — ${S.clean(b.title)}`);
      return { a: b, text, topic: sahib.t, page: bpage, qrup: qrup(r), mv };
    }
    return null;
  }
  for (const r of rows) {
    for (const x of r.uzv) {
      if (!yarar(x)) continue;
      const a = birlesik(x, r.g.uzv), page = await sourcePage(a, f);
      const text = S.describe(a, page, policy, D.re.herf);
      if (!text) { state.skip[x.a.id] = sec; log(`video: izah tapılmadı, ötürülür — ${S.clean(a.title)}`); continue; }
      if (r.g.uzv.length > 1) log(`video: ${r.g.uzv.length} xəbər bir hadisədir — ${r.say} mənbə: ${S.clean(a.title)}`);
      return { a, text, topic: x.t, page, qrup: qrup(r), ...(memo.has(x.a.id) ? { mv: null } : {}) };
    }
  }
  return null;
}

// X videosu — «Çox baxılan» (video-dunya.cjs xHazirla): ən çox baxılan video və izahı → <qovluq>/xeber.json (tur: "x"). Alınmasa null.
const X_URL = "https://8ulduz.az/#/videolent";
async function xSec({ now, state, env, fetch: f, policy, dir, log, post, hazirla = VD.xHazirla, yalniz = "", sahib = null }) {   // yalniz: əl ilə — qol «orijinal» (xHazirla); sahib: sahibin növbəsinin elementi
  let x = null;
  try { x = await hazirla({ now, state, env, fetch: f, policy, dir, log, evvelRedd: evvelReddOf(state, now, env), ...(yalniz ? { yalniz } : {}), ...(sahib ? { sahib } : {}) }); }
  catch (e) { log(`::warning::X videosu alınmadı — ${String(e?.message || e).slice(0, 300)}`); return null; }
  if (!x) return null;
  // Sahibin elementi (növbədən və ya əl ilə — xHazirla out.sahib): xeber.json sahibId daşıyır; paylas uğurlu olanda növbədə «getdi» (s: 1).
  // Seçimdə yalnız p (paylaşılır): iş montajda və ya yoxlamada düşsə element növbədən itmir (koordinator, 2026-12-03).
  const sid = sahib ? String(sahib.id) : x.sahib ? String(x.sahib) : "";
  const out = { ...x, ...(sahib?.oncelik && require("./sahib-bot.cjs").oncelik(sahib, now) ? { sahibTecili: true } : {}), link: X_URL, url: X_URL, ...(sid ? { sahibId: sid } : {}), ...(sahib?.bot ? { sahibBot: 1 } : {}) };   // sahibBot: sahibin Telegram tapşırığı — nəticə ona yazılır (sahib-bot.cjs)
  fs.writeFileSync(path.join(dir, "xeber.json"), JSON.stringify(out, null, 1));
  if (post) { const t = Math.floor(now / 1000); state.v[out.id] = t; state._last = t; (state.xv ||= {})[out.id] = t; if (out.movzu) (state.xm ||= {})[out.movzu] = t;
    if (sid) { const sm = sahib || VD.sahibOxu().find(s => String(s.id) === sid) || {}; (state.sq ||= {})[sid] = { ...VD.sahibGiris(state, sid), p: t, t, movzu: String(sm.movzu || ""), ...(env.GITHUB_RUN_ID ? { run: String(env.GITHUB_RUN_ID) } : {}) }; } }
  log(`X videosu: seçildi — ${out.title} (${out.sourceUrl})`);
  output("hazir", "1");
  output("tur", "x");
  return out;
}

// Sahibin növbəsi (video-dunya.cjs sahibNovbe; sahib, 2026-12-01 — Videolentin 14 «Çox baxılan» videosu): avtomatik axında dünya/X yerində
// və saatın boş yerində, növbəti element X yolu ilə (əl ilə seçim kimi). Alınmasa səbəb jurnala ::warning:: ilə yazılır (səssiz atılmır),
// element SAHIB_ARA_DEQ sonra yenidən, SAHIB_CEHD cəhddən sonra rədd. SAHIB_NOVBE=0 — söndürülür.
// 3 dəqiqə qaydası (sahib, 2026-12-06: «Heç bir video yarımçıq kəsilməsin. qayda budur. 3 dəq razıyam-istənilən video.»): klip bütöv gedir;
// sonluqla 180 s-ə sığmayan (VX.SAHIB_MAX_S-dən uzun) element gözləmir — rədd sayılır, səbəb bir dəfə jurnala (VD.sahibUzunlar).
const sahibMaxS = () => Number(VX.SAHIB_MAX_S) || 176;
const sahibUzunYazildi = new Set();
// Səbəb: əvvəl konkret sətir (ötürülür, indi yoxlanmır …), yoxdursa ümumi («bu dövrədə …»). 01.12, 19:22 (iş 46721145018): «kadr cümləsi alınmadı
// (Gemini cavab vermir)» yerinə ümumi sətir yazılırdı — müvəqqəti xəta tanınmırdı, cəhd sayılırdı.
// Kanal elementi (sahibin botu: t.me / instagram.com linki): kanal yolunun əl ilə seçim sətirləri (video-kanal.cjs elNamized, hazirla).
const SAHIB_SEBEB = /X videosu: (ötürülür|indi yoxlanmır|əl ilə seçim|fayl alınmadı|kadrlar yoxlanmadı)|::warning::X videosu|kanal videosu: (əl ilə|ötürülür|fayl alınmadı|Instagram|t\.me)|::warning::kanal videosu/, SAHIB_SEBEB_UMUMI = /X videosu: (bu dövrədə|bu dövrənin)|kanal videosu: /;
// Gözləyən işin əvvəlcədən endirdiyi növbə köhnələ bilər. Xətada son sağlam nüsxə qalır.
async function sahibYenile(env, f, log) {
  if (!env.SAHIB_BOT_FAYL || !env.GH_TOKEN || !env.GITHUB_REPOSITORY || env.SAHIB_BOT === "0" || env.SAHIB_NOVBE === "0") return;
  try {
    const res = await f("https://api.github.com/repos/" + env.GITHUB_REPOSITORY + "/contents/video-sahib.json?ref=sahib-novbe", {
      headers: { Authorization: "Bearer " + env.GH_TOKEN, Accept: "application/vnd.github.raw+json" }, signal: AbortSignal.timeout(3500)
    });
    if (!res.ok) throw Error("HTTP " + res.status);
    const j = await res.json();
    if (!Array.isArray(j?.items)) throw Error("format");
    const file = env.SAHIB_BOT_FAYL;
    fs.writeFileSync(file + ".tmp", JSON.stringify(j));
    fs.renameSync(file + ".tmp", file);
  } catch { log("video: sahibin növbəsi yenilənmədi, əvvəlki nüsxə saxlanıldı"); }
}
async function sahibSec({ now, state, env, fetch: f, policy, dir, log, post, hazirla = VD.xHazirla, novbe = VD.sahibNovbe, articles = [], kanalHazirla = VK.hazirla, kanalPolicy = policy }) {
  if (env.SAHIB_NOVBE === "0") return null;
  for (const s of VD.sahibUzunlar(state, { maxS: sahibMaxS() })) if (!sahibUzunYazildi.has(s)) { sahibUzunYazildi.add(s); log(`video: sahibin növbəsi — ${s}`); }
  if (post) await sahibBitmisIsare(state, now, { env, fetch: f, log });
  // Seçilib paylaşılmayan element (p, SAHIB_GEDIR_DEQ keçib, s yoxdur): iş montajda, yoxlamada və ya paylaşımda düşüb — uğursuz cəhd,
  // jurnala ::warning:: ilə (səssiz itmir); p silinir ki, bir də sayılmasın.
  if (post) for (const [id, e] of Object.entries(state.sq || {})) {
    if (!(Number(e?.p) > 0) || e.s || now / 1000 - Number(e.p) < VD.SAHIB_GEDIR_DEQ * 60) continue;
    sahibXeta(state, id, `iş ${e.run || "?"} seçdi, amma paylaşmadan bitdi (montaj, yoxlama və ya paylaşım)`, now, log, { env, fetch: f });
    state.sq[id].p = 0;
  }
  // Türkiyənin sırası (turkiyeSira): sıra deyilsə Türkiyə elementi (tr: true) seçilmir — növbədə başqası götürülür, Gemini sərf olmur.
  const n = novbe(state, now, { maxS: sahibMaxS(), trSira: turkiyeOptions(env).on ? turkiyeSira(state, now) : "" });
  if (!n.item) { if (n.sebeb) log(`video: sahibin növbəsi — ${n.sebeb}`); return null; }
  const it = n.item, setir = [];
  log(`video: sahibin növbəsi — ${it.id} (${it.tur === "kanal" ? it.link : `@${it.a}`}, ${it.movzu || "mövzusuz"}; ${n.qalan} video gözləyir)${it.bot ? " [sahibin botu]" : ""}: ${it.c || it.src || ""}`);
  const lg = s => { setir.push(String(s)); log(s); };
  // Kanal elementi (sahibin botu): kanal yolunun əl ilə seçimi — yalnız siyahıdakı mənbələrin öz kanalı/hesabı, bütün qapılarla.
  // Təkrar cəhd (n ≥ 1: əvvəlki cəhd rədd olunub) Gemini cavab keşindən oxumur: eyni sorğunun eyni (rədd olunmuş) cavabı keşdən gəlib hər
  // cəhdi eyni səbəblə bağlayırdı (birazmedellin 2128377421598425255: 103 simvollu başlıq keşdən 3 dəfə gəldi). GEMINI_KES=0 — keş nə oxunur, nə yazılır.
  // Botla yenidən göndəriləndə əvvəlki rədd sayı artıq sıfırlanmış ola bilər.
  const tekrar = it.tekrarBot || state.sq?.[it.id]?.gec || Number(state.sq?.[it.id]?.n) >= 1;
  const envC = tekrar && env.GEMINI_KES !== "0" ? { ...env, GEMINI_KES: "0" } : env;
  if (envC !== env) log(`video: sahibin növbəsi — ${it.id}: təkrar cəhd — Gemini cavab keşi keçilir`);
  // Sahibin istisnası (topics.cjs sahibIzin; sahib, 2026-12-11): botla sahibin özünün göndərdiyi X videosu seçim vaxtı Azərbaycan və
  // rəhbərliyi mövzusunda xarici mənbə qaydasından keçir (bağlı sayt və müxalifət yoxlamaları qalır); xeber.json-a sahibBot yazılır.
  const envSec = it.bot ? { ...envC, SAHIB_KADR_TEKRAR: "1" } : envC;
  const izin = it.bot && it.tur !== "kanal" && /^\d{5,25}$/.test(String(it.id)), izinEvvel = process.env.SAHIB_IZIN_ID;
  if (izin) process.env.SAHIB_IZIN_ID = String(it.id);
  let x;
  try {
    x = it.tur === "kanal" ? await kanalSec({ now, state, env: envSec, fetch: f, policy: kanalPolicy, articles, tur: "", dir, log: lg, post, hazirla: kanalHazirla, yalniz: it.link, sahib: it })
      : await xSec({ now, state, env: envSec, fetch: f, policy, dir, log: lg, post, hazirla, sahib: it });
  } finally { if (izin) { if (izinEvvel === undefined) delete process.env.SAHIB_IZIN_ID; else process.env.SAHIB_IZIN_ID = izinEvvel; } }
  if (x) return x;
  const sebeb = setir.filter(s => SAHIB_SEBEB.test(s)).pop() || setir.filter(s => SAHIB_SEBEB_UMUMI.test(s)).pop() || "səbəb jurnalda yoxdur";
  if (post) sahibXeta(state, it.id, sebeb, now, log, { env, fetch: f });
  return null;
}
// sira: Türkiyənin sırası (turkiyeSira) — cəhd sayılmır, SAHIB_ARA_DEQ sonra yenidən (Azərbaycan videosu gedəndən sonra keçir).
function sahibXeta(state, id, sebeb, now, log, { tr = false, sira = false, env = process.env, fetch: f = globalThis.fetch } = {}) {
  const evvel = VD.sahibGiris(state, id);
  if (evvel.s || (!evvel.bizim && Number(evvel.n) >= VD.SAHIB_CEHD)) return;
  const son = VD.sahibRedd(state, id, sebeb, now, sira ? { gec: true } : { tr });
  const e = state.sq?.[id] || {}, gec = sira || (!tr && VD.SAHIB_GEC.test(VD.sebebOzu(sebeb)));
  // Uğursuz cəhdin səbəbi yalnız iş jurnalında qalır.
  log(`::warning::sahibin növbəsi: ${id} — ${tr ? "Türkiyə payı bu gün dolub, sabah" : gec ? `müvəqqəti xəta (cəhd sayılmır), ${VD.SAHIB_ARA_DEQ} dəq sonra yenidən` : e.bizim && Number(e.n) >= VD.SAHIB_CEHD ? `bizim texniki xətamız (cəhd ${e.n}) — element bağlanmır, ${VD.SAHIB_BIZIM_ARA_DEQ / 60} saatdan bir yenidən` : son ? (VD.sahibQati(sebeb) ? "RƏDD — sərt qapı (hökm kadrın özündəndir, təkrar cəhd eyni nəticəni verir): dərhal bağlandı" : `RƏDD (${e.n} cəhd), koordinatora bildirilməlidir`) : `alınmadı (${e.n}/${VD.SAHIB_CEHD}), ${VD.SAHIB_ARA_DEQ} dəq sonra yenidən`}: ${String(sebeb).slice(0, 240)}`);
}

// Dünya videosu (video-dunya.cjs hazirla): seçim, tərcümə, fayl → <qovluq>/xeber.json (tur: "dunya"). Alınmasa null (maraqlı və ya xəbər gedir).
const DUNYA_URL = "https://8ulduz.az/bolme/dunya/";
async function dunyaSec({ now, state, env, fetch: f, policy, cats = [], dir, log, post, hazirla = VD.hazirla }) {
  let x = null;
  try { x = await hazirla({ now, state, env, fetch: f, policy, dir, log, evvelRedd: evvelReddOf(state, now, env) }); }
  catch (e) { log(`::warning::dünya videosu alınmadı — ${String(e?.message || e).slice(0, 300)}`); return null; }
  if (!x) return null;
  const out = { ...x, bolme: cats.find(c => c.slug === "dunya")?.label || "", link: DUNYA_URL, url: DUNYA_URL };
  fs.writeFileSync(path.join(dir, "xeber.json"), JSON.stringify(out, null, 1));
  if (post) { const t = Math.floor(now / 1000); state.v[out.id] = t; state._last = t; (state.dv ||= {})[out.id] = t; }
  log(`dünya videosu: seçildi — ${out.title} (${out.sourceUrl})`);
  output("hazir", "1");
  output("tur", "dunya");
  return out;
}

// Kanal videosu (video-kanal.cjs hazirla; sahib, 2026-11-27): xəbər saytının öz Telegram kanalı və ya Instagram hesabındakı video, bizim
// şərhimizlə → <qovluq>/xeber.json (tur: "kanal"). Keçid saytdakı eyni xəbərədir (tapılsa), yoxsa ana səhifəyə. Alınmasa null.
const KANAL_URL = "https://8ulduz.az/";
async function hesabSec({ now, state, env, fetch: f, policy, tur, dir, log, post, hazirla = VHS.hazirla }) {
  let x = null;
  try { x = await hazirla({ now, state, env, fetch: f, policy, zorla: tur === "hesab", dir, log }); }
  catch (e) { log(`::warning::hesab videosu alınmadı — ${VK.gizle(String(e?.message || e), env).slice(0, 300)}`); return null; }
  if (!x) return null;
  const out = { ...x, link: KANAL_URL, url: KANAL_URL };
  fs.writeFileSync(path.join(dir, "xeber.json"), JSON.stringify(out, null, 1));
  if (post) { const t = Math.floor(now / 1000); state.v[out.id] = t; state._last = t; (state.hv ||= {})[out.id] = t; }
  log(`hesab videosu: seçildi — ${out.title} (${out.sourceUrl})`);
  output("hazir", "1");
  output("tur", "hesab");
  return out;
}

// Kino videosu (video-kino.cjs; sahib, 2026-12-06): köhnə Azərbaycan filmindən bütöv səhnə, filmin öz səsi və azərbaycanca altyazı ilə.
// Avtomatik seçimdə yalnız KINO_VIDEO=1 olanda (sahib nümunələri bəyənənə qədər söndürülüb); VIDEO_TUR=kino — önizləmə.
async function kinoSec({ now, state, env, fetch: f, policy, tur, dir, log, post, hazirla = VKN.hazirla }) {
  let x = null;
  try { x = await hazirla({ now, state, env, fetch: f, policy, zorla: tur === "kino", dir, log }); }
  catch (e) { log(`::warning::kino videosu alınmadı — ${VK.gizle(String(e?.message || e), env).slice(0, 300)}`); return null; }
  if (!x) return null;
  const out = { ...x, link: KANAL_URL, url: KANAL_URL };
  fs.writeFileSync(path.join(dir, "xeber.json"), JSON.stringify(out, null, 1));
  // Kino arası (kv) yalnız paylaşım uğurlu olanda yazılır (aşağıda, paylas nəticəsi; sahib, 2026-12-08: «Azərbaycan kinosu?» — seçilib
  // montajda düşən iş 48029191723 «son kino videosu» sayılıb növbəti kinonu 6 saat saxlayırdı).
  if (post) { const t = Math.floor(now / 1000); state.v[out.id] = t; state._last = t; }
  log(`kino videosu: seçildi — ${out.title} (${out.sourceUrl})`);
  output("hazir", "1");
  output("tur", "kino");
  return out;
}

// Təcili namizəd (video-tecili.cjs): əvvəl öz görüntülü sayt xəbəri (yalnız təcili xəbərlər, mənbə həddi 1), sonra yerli kanalın
// paylaşımı (yalnız təcili paylaşımlar, kanalın öz arası gözlənmir). Tapılan namizədin xeber.json-una «tecili» (səbəb) yazılır —
// Türkiyə payı, Facebook arası, YouTube/TikTok ritmi onu gözləmir, montaj superfast ilədir. → x və ya null.
// Təcili seçim: Gemini tez rejimi (video-ssenari.cjs tez) seçimin başlanğıcında açılır; element tapılmasa söndürülür, tapılsa qapılar (örtük, başlıq
// dəqiqliyi, paylaşım) üçün də qalır (proses elementlə bitir).
async function teciliSec(a) {
  VS.tez(true);
  let x = null;
  try { x = await teciliSec0(a); return x; } finally { VS.tez(Boolean(x)); }
}
async function teciliSec0({ articles, env, now, state, f, policy, cats, dir, log, arxiv, opt, post, menbe, kadr, sekil, kanal = VK.hazirla, tur = "", evez = null }) {
  const to = VTC.options(env);
  if (!to.on) return null;
  const gw = due(state, now, { ...opt, gapMin: 0 });
  if (gw) return null;   // gecə, 24 saatlıq hədd
  const env2 = { ...env, AZ_YAS_DEQ: String(to.yas) };
  const isare = (x, sebeb) => {
    x.tecili = sebeb;
    try { const xf = path.join(dir, "xeber.json"), j = JSON.parse(fs.readFileSync(xf, "utf8")); fs.writeFileSync(xf, JSON.stringify({ ...j, tecili: sebeb }, null, 1)); }
    catch (e) { log(`::warning::video: təcili işarəsi xeber.json-a yazılmadı (${String(e?.message || e).slice(0, 120)}) — addım çıxışı yaddaşdakı seçimdən yazılır`); }
    log(`video: TƏCİLİ — ${sebeb}; fasilə, düstur, Türkiyə payı və növbə gözlənmir, qapılar qalır — ${S.clean(x.title)}`);
    return x;
  };
  const sebebler = new Map();
  for (const a of articles || []) { const r = VTC.meqale(a, now, to); if (r && !VTK.vaxtRedd(VTK.xeberSon(a, env), now)) sebebler.set(a.id, r); }
  if (sebebler.size && env.MENBE_VIDEO !== "0") {
    log(`video: təcili xəbər namizədi — ${sebebler.size}: ${[...sebebler].slice(0, 3).map(([id, r]) => `${S.clean((articles.find(a => a.id === id) || {}).title).slice(0, 60)} (${r})`).join("; ")}`);
    const r = await xeberSec({ articles: articles.filter(a => sebebler.has(a.id)), env: env2, now, state, f, policy, cats, dir, log, arxiv, only: "", opt: { ...opt, minSources: 1, gapMin: 0 }, post, menbe, kadr, sekil, memo: new Map() }, true);
    if (r.x) return isare(r.x, sebebler.get(r.x.id) || [...sebebler.values()][0]);
  }
  let ks = "";
  const x = await kanalSec({ now, state, env: env2, fetch: f, policy, articles, tur: "kanal", dir, log, post, evez,
    hazirla: o => kanal({ ...o, suz: c => { const r = VTC.kanal(c, now, to); if (r) ks = r; return Boolean(r); } }) });
  return x ? isare(x, ks || "təzə kanal paylaşımı") : null;
}
async function kanalSec({ now, state, env, fetch: f, policy, articles, tur, dir, log, post, hazirla = VK.hazirla, yalniz = "", evez = null, sahib = null }) {   // sahib: sahibin bot növbəsinin kanal elementi (sahibSec)
  let x = null;
  const tk0 = Date.now();
  try { x = await hazirla({ now, state, env: sahib ? { ...env, SAHIB_SI_IZ: "0" } : env, fetch: f, policy, articles, zorla: tur === "kanal", dir, log, ...(yalniz ? { yalniz } : {}), ...(evez ? { evez } : {}) }); fazaYaz("kanal paylaşımının hazırlanması (yükləmə, mətn, kadr yoxlaması)", tk0, x ? "seçildi" : "namizəd yoxdur"); }
  catch (e) { log(`::warning::kanal videosu alınmadı — ${VK.gizle(String(e?.message || e), env).slice(0, 300)}`); return null; }
  if (!x) return null;
  // Əl ilə seçim (koordinator, 2026-12-01): sahibin seçdiyi video oxunuşsuz qolda — «qol» (video_qrup.py paritet əvəzinə oxuyur).
  const out = { ...x, ...(sahib?.oncelik && require("./sahib-bot.cjs").oncelik(sahib, now) ? { sahibTecili: true } : {}), link: x.link || KANAL_URL, url: x.link || KANAL_URL, ...(yalniz ? { elIle: true, qol: "orijinal" } : {}), ...(sahib ? { sahibId: String(sahib.id), ...(sahib.bot ? { sahibBot: 1 } : {}) } : {}) };
  fs.writeFileSync(path.join(dir, "xeber.json"), JSON.stringify(out, null, 1));
  if (post) { const t = Math.floor(now / 1000); state.v[out.id] = t; state._last = t; (state[VK.ACAR[out.platforma]] ||= {})[out.id] = t;
    // Sahibin elementi: seçimdə yalnız p (paylaşılır), «getdi» (s: 1) paylasda — xSec kimi.
    if (sahib) (state.sq ||= {})[String(sahib.id)] = { ...VD.sahibGiris(state, String(sahib.id)), p: t, t, movzu: "", ...(env.GITHUB_RUN_ID ? { run: String(env.GITHUB_RUN_ID) } : {}) }; }
  log(`kanal videosu: seçildi — ${out.title} (${out.sourceUrl})`);
  output("hazir", "1");
  output("tur", "kanal");
  return out;
}

// İdman oyunu: xəbər oyunun özü haqqındadır (matç, tur, qol, hesab, qalib/məğlub, azarkeşlər) — bank klipi ilə göstərilmir (xeberSec).
const OYUN_SOZ = /(?<![\p{L}])(?:matç\p{L}*|oyun(?!çu)\p{L}*|qarşılaşma\p{L}*|tur(?:u|da|un|unda|unun)?(?![\p{L}])|qol\p{L}*|qalib|qələbə\p{L}*|məğlub\p{L}*|heç-heçə\p{L}*|final\p{L}*|derbi\p{L}*|azarkeş\p{L}*)|\d+\s?:\s?\d+/iu;
const oyunXeberi = a => a?.category === "idman" && OYUN_SOZ.test(`${S.clean(a.title)} ${S.clean(a.summary || "")}`);
// Başlığın sonundakı mənbə nişanı videoda və postda yazılmır (2026-11-27: «Batumidə gərgin gecə: … qalib ayrıldı - Video»):
// « - Video», « - FOTO», « + VİDEO», « - YENİLƏNİR», « - CANLI».
const NISAN = new Set(["video", "foto", "fotolar", "foto+video", "video+foto", "yenilənir", "canlı", "fotosessiya"]);
function nisansiz(t) {
  let s = S.clean(t);
  for (;;) {
    const m = s.match(/\s*[-–—+|]\s*([^-–—+|]{3,16})$/u);
    if (!m || !NISAN.has(m[1].trim().toLocaleLowerCase("az").replace(/\s+/g, ""))) return s;
    s = s.slice(0, m.index).trim();
  }
}

// xeber.json: video-xeber.cjs-in girişi + paylaşma üçün keçid.
// Seçim 10 saniyəni keçə bilməz (sahib, 2026-12-14). OS divarı 12 s-dir. Ehtiyat artıq gəlmiş lentdən, şəbəkəsizdir.
const SEC_DIVAR_MS = 10000;
function tezeSira(articles, now = Date.now(), { heddDeq = 180, policy = () => false, state = {}, log = () => {} } = {}) {
  const hedd = heddDeq * 60e3;
  const list = [];
  let kohne = 0, qadaga = 0, xidmet = 0, posted = 0;
  for (const a of articles || []) {
    if (!a?.id || !a.sourceUrl || !a.title) continue;
    if (state.v?.[a.id] || state.skip?.[a.id]) { posted++; continue; }
    const at = Date.parse(a.publishedAt);
    if (!(at > 0) || now - at > hedd) { kohne++; continue; }
    if (xidmetNov(a)) { xidmet++; continue; }
    if (policy(a)) { qadaga++; continue; }
    list.push(a);
  }
  list.sort((a, b) => (b.video === true) - (a.video === true) || (a.category === "dunya") - (b.category === "dunya") || Date.parse(b.publishedAt) - Date.parse(a.publishedAt));
  log(`video: ehtiyat hovuz — ${list.length} təzə, videolu ${list.filter(a => a.video === true).length}; köhnə ${kohne}, qadağa ${qadaga}, xidmət ${xidmet}, artıq paylaşılıb ${posted}`);
  return list;
}
// Birbaşa fayl (video.twimg.com, Telegram CDN, Instagram CDN) RSS səhifəsindən öndədir. RSS yalnız vaxt üçündür.
function birbasaSira(list) {
  const pillə = a => (a.nov === "tg" || a.az) ? 0 : a.nov === "ig" ? 1 : (a.nov === "x" && a.m === "xeber") ? 2 : 3;
  return (list || []).filter(a => a?.url).sort((a, b) => pillə(a) - pillə(b) || Date.parse(b.publishedAt || 0) - Date.parse(a.publishedAt || 0));
}
const usaqZerer = s => /şagird|uşaq|azyaşlı|məktəbli/iu.test(s) && /güllə|öldü|ölüm|qan|meyit|yaraland/iu.test(s);
async function faylEndir(url, file, ms = 12000) {
  const c = new AbortController(), t = setTimeout(() => c.abort(), ms);
  try {
    const r = await fetch(url, { signal: c.signal, redirect: "follow", headers: { "user-agent": UA } });
    if (!r.ok) throw new Error("HTTP " + r.status);
    const b = Buffer.from(await r.arrayBuffer());
    if (b.length < 80000) throw new Error("qısa " + b.length);
    fs.writeFileSync(file, b);
    return b.length;
  } finally { clearTimeout(t); }
}
function xAday(x, now, hedd) {
  const t = Date.parse(x?.t || "");
  if (!x?.id || !/^https:\/\/video\.twimg\.com\//.test(String(x.u || ""))) return null;
  if (!(t > 0) || now - t > hedd || t - now > 10 * 60e3) return null;
  return { id: String(x.id), nov: "x", m: x.m || "xeber", url: x.u, title: String(x.c || "").slice(0, 300), text: String(x.c || ""), publishedAt: x.t, source: x.n || x.a || "X", sourceUrl: `https://x.com/${x.a || "i"}/status/${x.id}`, link: `https://x.com/${x.a || "i"}/status/${x.id}` };
}
async function tgYig(now, hedd, log, budceMs) {
  const VK = require("./video-kanal.cjs");
  const tg = VK.menbeler().telegram || [];
  const ac = new AbortController(), timer = setTimeout(() => ac.abort(), budceMs);
  const out = [];
  await Promise.all(tg.map(async m => {
    if (ac.signal.aborted) return;
    try {
      const r = await fetch(`https://t.me/s/${m.kanal}`, { headers: { "user-agent": UA, referer: "https://t.me/" }, signal: ac.signal });
      if (!r.ok) return;
      const info = VK.tgKanal(String(await r.text()).slice(0, 500000));
      if (!VK.bizimdir(info, m)) return;
      for (const p of info.postlar || []) {
        if (!p.video || !p.at || now - p.at > hedd || p.at - now > 10 * 60e3) continue;
        out.push({ id: `tg-${p.post}`, nov: "tg", az: true, url: p.video, title: String(p.text || "").split("\n")[0].slice(0, 300), text: String(p.text || ""), publishedAt: new Date(p.at).toISOString(), source: m.ad || m.kanal, sourceUrl: p.link, link: p.link, sayt: m.sayt || "" });
      }
    } catch (e) { if (!ac.signal.aborted) log(`video: telegram ${m.kanal} — ${String(e?.message || e).slice(0, 60)}`); }
  }));
  clearTimeout(timer);
  return out;
}
async function igYig(env, now, hedd, log) {
  if (!env.FB_PAGE_TOKEN || !env.IG_USER_ID) return [];
  const VK = require("./video-kanal.cjs");
  const list = (VK.menbeler().instagram || []).filter(m => m.fayl === true).slice(0, 3);
  const out = [];
  await Promise.all(list.map(async m => {
    try {
      const fields = `business_discovery.username(${m.hesab}){media.limit(4){id,caption,media_type,media_url,permalink,timestamp}}`;
      const url = `https://graph.facebook.com/${env.FB_GRAPH_VERSION || "v27.0"}/${encodeURIComponent(env.IG_USER_ID)}?${new URLSearchParams({ fields, access_token: env.FB_PAGE_TOKEN })}`;
      const r = await fetch(url, { signal: AbortSignal.timeout(8000) });
      const j = await r.json().catch(() => ({}));
      for (const x of j?.business_discovery?.media?.data || []) {
        const at = Date.parse(x.timestamp || ""), u = String(x.media_url || "");
        if (x.media_type === "IMAGE" || !/cdninstagram\.com|fbcdn\.net/.test(u) || !(at > 0) || now - at > hedd) continue;
        out.push({ id: `ig-${x.id}`, nov: "ig", az: true, url: u, title: String(x.caption || "").split("\n")[0].slice(0, 300), text: String(x.caption || ""), publishedAt: x.timestamp, source: m.ad || m.hesab, sourceUrl: x.permalink || m.sayt, link: x.permalink, sayt: m.sayt || "" });
      }
    } catch (e) { log(`video: instagram ${m.hesab} — ${String(e?.message || e).slice(0, 60)}`); }
  }));
  return out;
}
async function secEhtiyat({ articles, now = Date.now(), state = {}, dir, policy = () => false, xarici = () => false, log = console.log, env = process.env, reels = null, endir = faylEndir, budceMs = 35000 } = {}) {
  fs.mkdirSync(dir, { recursive: true });
  const bas = Date.now(), hedd = num(env.VIDEO_KOHNE_DEQ, 180) * 60e3;
  let namized = [];
  if (Array.isArray(reels)) namized = require("./v2/menbe.cjs").secSira(reels.map(r => xAday(r, now, hedd)).filter(Boolean), now, 4);
  else {
    const M = require("./v2/menbe.cjs");
    const yig = await M.topla({ env, now, log, tgSay: 0, igSay: 15, tgTimeoutMs: 3000, budceMs: Math.min(8000, budceMs), root: path.resolve(".") });
    namized = M.secSira(yig.namized || [], now, 4);
    log(`video: birbaşa sıra — ${namized.length} hadisə (eyni hadisənin erkən mənbəsi qalır); RSS vaxtı ${yig.say?.rss || articles?.length || 0}, fayl RSS-dən götürülmür`);
  }
  const sira = (Array.isArray(reels) ? namized : namized).filter(a => !state.v?.[a.id] && !state.skip?.[a.id]);
  log(`video: birbaşa sıra — ${sira.length} endirilən ünvan`);
  for (const a of sira) {
    if (Date.now() - bas > budceMs) { log("video: birbaşa — vaxt bitdi, növbəti ünvan qalır"); break; }
    const metn = `${a.title || ""} ${a.text || ""}`;
    const pozur = a.nov === "x" ? xarici(a) : policy(a.sayt ? { ...a, sourceUrl: a.sayt } : a);
    if (usaqZerer(metn) || pozur || VQ.qadaganMetn(a.title, a.text)) { log(`video: birbaşa ötürülür — ${S.clean(a.title).slice(0, 80)}`); continue; }
    const serh = VS.serhAzdir(S.clean(a.text || a.title), VS.SERH_ORIJINAL);
    if (serh) { log(`video: birbaşa ötürülür — ${serh} — ${S.clean(a.title).slice(0, 70)}`); continue; }
    const file = path.join(dir, "menbe.mp4");
    try {
      const bayt = await endir(a.url, file, Math.min(12000, budceMs - (Date.now() - bas)));
      const tur = a.nov === "x" ? "x" : "kanal";
      const x = { id: a.id, title: S.clean(a.title).replace(/^[\p{Extended_Pictographic}\uFE0F\u200D\s⚡]+/gu, "").trim().slice(0, 180) || "Video", summary: S.clean(a.text || a.title), text: S.clean(a.text || a.title), source: a.source, sourceUrl: a.sourceUrl || a.link, publishedAt: a.publishedAt, category: a.nov === "x" ? "dunya" : "gundem", link: a.nov === "x" ? "https://8ulduz.az/#/videolent" : (a.link || a.sourceUrl), tur, kind: tur, movzu: "xeber", xeber: true, ehtiyat: true, sayt: a.sayt || "", yalnizReal: true, menbeVideo: { file: "menbe.mp4", url: a.url, kredit: a.source } };
      if (VX.basliqXeta(x)) {
        const q = VX.basliqQisalt(x.title);
        if (q && !VX.basliqXeta({ title: x.title, qisa: q })) x.qisa = q;
        else {
          fs.rmSync(file, { force: true });
          log(`video: birbaşa — başlıq 2 sətrə sığmır, növbəti ünvan — ${x.title.slice(0, 70)}`);
          continue;
        }
      }
      fs.writeFileSync(path.join(dir, "xeber.json"), JSON.stringify(x, null, 1));
      const t = Math.floor(now / 1000);
      (state.v ||= {})[x.id] = t;
      state._last = t;
      log(`video: birbaşa endirildi (${Math.round(bayt / 1e6)} MB, ${a.nov}) — ${x.title.slice(0, 80)}`);
      output("hazir", "1");
      output("tur", tur);
      return x;
    } catch (e) {
      fs.rmSync(file, { force: true });
      log(`video: birbaşa enmədi (${String(e?.message || e).slice(0, 80)}) — ${S.clean(a.title).slice(0, 70)}; növbəti ünvan`);
    }
  }
  log(`video: birbaşa — ${sira.length} ünvandan fayl enmədi`);
  return null;
}
function entry(a, text, cats = []) {
  return { id: a.id, title: nisansiz(a.title), summary: a.summary || "", text, category: a.category, bolme: cats.find(c => c.slug === a.category)?.label || "",
    source: a.source, sourceUrl: a.sourceUrl, publishedAt: a.publishedAt, alts: (a.alts || []).map(x => ({ source: x?.source, ...(x?.publishedAt ? { publishedAt: x.publishedAt } : {}) })), link: S.shareUrl(a) };
}

// xeber.json-da hər klip: mənbə, nömrə, müəllif (krediti), axtarış; arxivdən gələnin arxiv nömrəsi və yoxlanmış yeri (jurnal və önizləmə).
const goruntuSetir = k => ({ p: k.p, id: k.id, user: k.user, q: k.q, ...(k.kredit ? { kredit: k.kredit } : {}), ...(k.arxiv ? { arxiv: k.arxiv, yer: k.yer, level: k.level } : {}) });
// Paylaşım mətnlərinin dilə bağlı hissələri profildədir (paylasim): etiketlər, «Ətraflı», kreditlər, abunə sətirləri.
const P = () => dil().paylasim;
// Mövzu etiketləri (Gemini, video-ssenari.cjs hashtags) əvvəl, sonra ümumilər.
const tag = x => [...(x.hashtags || []).map(t => `#${t}`), ...P().etiketler].join(" ");
// Facebook: keçid basılır — postun mətnində saytdakı xəbər (paylaşma səhifəsi: önizləmə + saytda açılır).
// «Görüntü: …» (Pexels və Pixabay xahişi idi) — sahib, 2026-11-29: mənbə sətri «heç harda saxlama»; VIDEO_MENBE=1 qaytarır. Hava
// (Open-Meteo, CC BY 4.0) və maraqlı (Vikipediya) atribusiyası lisenziya tələbidir, qalır. video.json və jurnal mənbəni yazmağa davam edir.
const credit = x => (VX.menbeAcik() && x.goruntu?.length ? `\n\n${fmt(P().goruntu, { menbe: x.goruntuMenbe || "Pexels" })}` : "");
// Hava videosu: Open-Meteo-nun CC BY 4.0 atribusiyası (kredit və lisenziya), «model proqnozu, rəsmi xəbərdarlıq deyil» (saytın hava səhifəsi
// kimi), görüntü bankı. Etiketlər hava etiketləridir (#xəbərlər yox).
const havaKredit = x => `Hava məlumatı: Open-Meteo.com, model proqnozu (CC BY 4.0). Rəsmi proqnozu Milli Hidrometeorologiya Xidməti verir.${x.goruntu?.length ? `\nGörüntü: ${x.goruntuMenbe || "Pixabay"}` : ""}`;
const havaTag = x => [...new Set([...(x.hashtags || []).map(t => `#${t}`), "#8ulduz", "#Azərbaycan"])].join(" ");
// Maraqlı video: fakt mənbəyi (Vikipediya, məqalənin keçidi) və görüntü bankı; etiketlər rubrikanındır (#xəbərlər yox).
const maraqliKredit = x => `${fmt(P().maraqli_kredit, { url: x.sourceUrl })}${x.goruntu?.length ? `
${fmt(P().goruntu, { menbe: x.goruntuMenbe || "Pixabay" })}` : ""}`;
const maraqliTag = x => [...new Set([...(x.hashtags || []).map(t => `#${t}`), ...P().maraqli_etiketler])].join(" ");
// Abunə çağırışı (sahib, 2026-11-25: «baxanlar abunə olsunlar»): keçid sətrindən sonra — birinci sətir başlıq olaraq qalır (videonun
// altında o görünür). Vəd videodakı ilə eynidir (video-xeber.cjs ABUNE). Instagram-da @ad basılır; Facebook-da səhifə postun üstündədir.
// 2026-11-30 (sahib: «abunə olmağı tam asanlaşdırmaq lazımdır»; hekayədə paylaşılan Reels-dən səhifə açılmırdı): Facebook mətnində və
// ilk şərhdə səhifənin birbaşa keçidi — Reels-i hekayədən açan oxucu bir toxunuşla səhifəyə keçir. Keçid səhifənin istifadəçi adı ilədir: facebook.com/8ulduz.az (sahib verdi, 2026-11-30).
const fbAbune = x => fmt(P().fb_abune, { ved: VX.abune(x.tur).ved, sehife: P().fb_sehife });
const fbSerh = () => "";
const igAbune = x => fmt(P().ig_abune, { ved: VX.abune(x.tur).ved });
const etrafli = link => fmt(P().etrafli, { link }), dahaCox = link => fmt(P().daha_cox, { link });
function captionMetn(x) {
  try { return require("./v2/qayda.cjs").yazi(x); } catch { return ""; }
}
const etiket = x => x.tur === "hava" ? havaTag(x) : x.tur === "maraqli" ? maraqliTag(x) : tag(x);
const fbText = x => { const m = captionMetn(x); return m ? `${m}${x.tur === "hava" ? `\n\n${havaKredit(x)}` : ""}\n\n${etiket(x)}` : ""; };
// Instagram: keçid basılmır (sosial-paylasma.md) — sayt adı və «sayt keçidi profildədir» (2026-12-01: profildəki keçid saytın ana səhifəsinə aparır, /ig/-ə yox).
// Abunə çağırışı mətnin ilk sətrində (koordinator, 2026-12-01: lentdə mətnin yalnız başı görünür) — videodakı çağırışla eyni A/B qolu
// (video.json cagiris; video-xeber.cjs cagirisQolu: Instagram günü cüt/tək).
const igText = x => { const m = captionMetn(x); return m ? `${m}${x.tur === "hava" ? `\n\n${havaKredit(x)}` : ""}\n\n${etiket(x)} #video` : ""; };
const igMetn = igText;

const wait = ms => new Promise(ok => setTimeout(ok, ms));
// SECIM_MAX: 2026-11-29 ölçüsündə «namizəd yoxdur» pəncərələrinin 9/9-u cəhd həddində dayanmışdı — 6.
const SECIM_MAX = 6, KLIP_MIN = 2;
// Hadisə videosunda yalnız hadisənin real videosu (sahib, 2026-11-29: «Videolarımızda yalnız hadisənin real videosu olsun!!!!»):
// mənbənin öz video faylı yoxdursa xəbər videosu hazırlanmır — xəbərin şəkillərindən slayd, başlıq kartı və bank klipi hadisə videosu
// sayılmır (#372-nin ehtiyat pillələri yalnız VIDEO_REAL=0 ilə). X, dünya və kanal videoları onsuz da real kadrdır; xidmət videolarına
// (hava) aid deyil. Əl ilə seçilən xəbər (VIDEO_XEBER) operatorun seçimidir — ona da aid deyil.
const REAL_YOX = "hadisənin real videosu yoxdur — şəkil, kart və bank klipindən video hazırlanmır";
const realKadr = (env = process.env, only = "") => !only && env.VIDEO_REAL !== "0";
// Son bağlı qapı — real kadr (koordinator, 2026-11-30; iş 46302890178): hazır videonun özü yoxlanır, hansı yoldan gəlməsindən asılı
// olmayaraq (xəbər, kanal, X, dünya, hesab, qaynar; əl ilə seçilən də). Videoda hadisənin real klipi olmalıdır: video.json-da montajın
// faktiki nəticəsi — mənbənin videosu oxunub montaja girib (menbeVideo), şəkil slaydı və ya xəbər kartı deyil. Kanal videosunun Telegram
// faylı 204×360 idi (montajın həddi 240 px): montaj klipi atdı, video xəbər kartı ilə hazırlandı və Instagram-a getdi.
// Keçməsə video heç bir şəbəkəyə getmir, namizəd ötürülənlərə yazılır (Saxlanan namizəd).
// Sahib, 2026-12-14: «Videolar yalnız real görüntü». Xəbər, maraqlı, hava, kino, idman — foto, kart, slayd, stok və bank paylaşılmır.
// VIDEO_REAL=0, PR nümunəsi, hava qrafiki və evergreen maraqlı mövzu da istisna deyil.
function realQapi(x, meta) {
  if (meta?.menbeVideo === true && Number(meta.klip) >= 1 && !meta.sekil) return { ok: true, sebeb: `real klip — ${meta.goruntu || x?.source || "mənbə"}${meta.klipDur ? `, ${meta.klipDur} s` : ""}` };
  const rejim = !meta ? "video.json oxunmadı" : meta.sekil ? `xəbərin ${meta.sekil} şəkli` : Number(meta.klip) >= 1 ? `${meta.klip} klip, mənbənin videosu deyil (${meta.goruntu || "?"})` : (x?.tur === "hava" ? "hava qrafiki (real görüntü deyil)" : x?.tur === "maraqli" || x?.kind === "maraqli" ? "maraqlı kart və ya bank (real görüntü deyil)" : x?.tur === "kino" ? "kino kartı (real görüntü deyil)" : "xəbər kartı (görüntüsüz)");
  return { ok: false, sebeb: `videoda hadisənin real görüntüsü yoxdur — ${rejim}` };
}
function maraqliKohne(x, now = Date.now()) {
  const id = String(x?.id || "");
  if (/^maraqli-gepard-/.test(id) || x?.movzu === "gepard") return `evergreen maraqlı seçilmir (${id || "gepard"})`;
  const day = id.match(/(\d{4}-\d{2}-\d{2})$/)?.[1];
  if (id.startsWith("maraqli-") && day && day !== new Date(now + 4 * 3600e3).toISOString().slice(0, 10)) return `köhnə maraqlı mövzu seçilmir (${id})`;
  if (x && (x.tur === "maraqli" || x.kind === "maraqli") && !(x.menbeVideo?.url || x.menbeVideo?.file)) return `maraqlı video real görüntü deyil (${id || "?"})`;
  return "";
}
// Xidmət xəbəri (sahib, 2026-11-29: real kadrı olmayan hava, tıxac, valyuta videoları «Qalsın»): hava proqnozu/xəbərdarlığı, tıxac, valyuta
// məzənnəsi əvvəlki kimi şəkil və ya kartla da gedir (profil lent.xidmet). Hadisənin özü (fırtına evləri dağıdıb) xidmət deyil.
// Sahib, 2026-11-30 — 29 noyabrın «Qalsın»ı (hava, tıxac, valyuta xəbərləri real kadrsız da gedir) ləğv olundu: «Valyuta lazımsızdır…
// Hava gündə 1 dəfə sabahın havası», sonra «Tıxac haqqında xəbəri saytımızın canlı tıxac bölməsindən götürüb 1 2 dəqiqəyə hesablarda
// vermək… Hazırki tıxac olub mənasızdır»:
//   - məzənnə/kurs xəbəri (xidmet_valyuta): heç bir video hazırlanmır. İqtisadi hadisə xəbəri («valyuta ehtiyatları artıb») xidmət deyil —
//     adi xəbərdir, real kadrla gedə bilər;
//   - hava proqnozu/xəbərdarlığı xəbəri (xidmet_hava): ayrıca video yoxdur — gündə bir hava videosu gedir (video-hava.cjs, 20:45-dən sonra
//     «sabahın havası»). Təbii hadisənin real kadrı (sel, dağıntı) hadisə videosudur, bu qaydaya düşmür;
//   - tıxac xəbəri (xidmet_tixac): başqa saytın tıxac xəbərindən xidmət videosu (şəkil/kart) hazırlanmır və növbə qabaqlanmır — tıxac
//     paylaşımı öz ölçümüzdən (tixac.json, canlı tıxac bölməsi) ayrıca yolla qurulur. Real kadrlı yol hadisəsi (qəza videosu) hadisə
//     videosudur: adi qayda ilə, «yalnız real kadr» qapısı ilə gedir.
const xidmetNov = (a, D = dil()) => { const t = S.clean(a?.title); return D.re.xidmetTixac?.test(t) ? "tixac" : D.re.xidmetValyuta?.test(t) ? "valyuta" : D.re.xidmetHava?.test(t) ? "hava" : ""; };
// → "" (adi xəbər — real kadr qaydası ilə) və ya səbəb (bu xəbərdən video hazırlanmır).
function xidmetReddi(a, now, env = process.env, D = dil()) {
  const nov = xidmetNov(a, D);
  if (nov === "valyuta") return "məzənnə xəbəri — video hazırlanmır (sahib, 2026-11-30)";
  if (nov === "hava") return "hava proqnozu xəbəri — gündə bir hava videosu gedir (sabahın havası)";
  return "";
}
// Real kadrsız gedə bilən xidmət xəbəri qalmayıb: yeganə xidmət videosu gündəlik hava videosudur (tur: "hava", video-hava.cjs).
const xidmetXeberi = () => false;
const json = r => (r?.json ? r.json().catch(() => ({})) : {});

// Hər şəbəkə: { name, prepare(f, log), post(x, video, f, log) → { ok, id } | { skip } }. Açar yoxdursa siyahı boşdur.
const FB_REELS_MAX_S = 90;   // Facebook Reels API: 3–90 s
// Instagram bitreyt ehtiyatının ffmpeg arqumentləri (koordinator, 2026-12-06): səs olduğu kimi köçürülür, görüntü bitreyti hədəf ölçüyə
// görə (95% + səs üçün ~130 kbit/s ehtiyat), Reels spek-i: yuv420p, sabit 30 kadr, qapalı GOP, edit list yox. Hesablanan bitreyt
// IG_720_BPS-dən (2 Mbit/s) aşağıdırsa və ya zorla720 (8 MB pilləsi) — 720×1280 (en 720, hündürlük nisbətlə); yoxsa 1080p qalır.
// Müddət heç vaxt kəsilmir (-t/-ss/trim yoxdur): ehtiyat həmişə tam videodur.
const IG_720_BPS = 2000000;
function igKodlaArgs(inp, out, hedefB, dur, zorla720 = false) {
  const v = Math.max(600000, Math.floor(hedefB * 8 * 0.95 / Math.max(1, dur) - 130000));
  return ["-y", "-v", "error", "-i", inp, "-map", "0:v:0", "-map", "0:a:0?", ...(zorla720 || v < IG_720_BPS ? ["-vf", "scale=720:-2"] : []), "-c:v", "libx264", "-preset", "veryfast",
    "-b:v", String(v), "-maxrate", String(Math.floor(v * 1.2)), "-bufsize", String(v * 2), "-profile:v", "high", "-level:v", "4.1",
    "-pix_fmt", "yuv420p", "-r", "30", "-g", "60", "-keyint_min", "60", "-sc_threshold", "0", "-flags", "+cgop", "-c:a", "copy",
    "-use_editlist", "0", "-movflags", "+faststart+negative_cts_offsets", "-metadata", "comment=8ulduz.az", out];
}
// Buffer → aşağı bitreytli Buffer (və ya null: ffmpeg yoxdur, xəta, vaxt bitdi — jurnala bir sətir).
// Asinxron spawn (koordinator, 2026-12-06): spawnSync paralel Facebook paylaşımının hadisə dövrəsini 1–2 dəqiqə bağlayırdı — uçuşdakı
// fetch-in AbortSignal.timeout-u yalandan düşə bilərdi. cmd/argsOf/timeoutMs — sınaq üçün.
async function igKodla(video, hedefB, dur, log = () => {}, { cmd = "ffmpeg", argsOf = igKodlaArgs, timeoutMs = 600000, zorla720 = false } = {}) {
  const os = require("os"), { spawn } = require("child_process");
  const dir = await fs.promises.mkdtemp(path.join(os.tmpdir(), "ig-ehtiyat-")), inp = path.join(dir, "g.mp4"), out = path.join(dir, "c.mp4");
  try {
    await fs.promises.writeFile(inp, video);
    const r = await new Promise(res => {
      let err = "", bitdi = false, ch;
      try { ch = spawn(cmd, argsOf(inp, out, hedefB, dur, zorla720), { stdio: ["ignore", "ignore", "pipe"] }); } catch (e) { res({ xeta: e.message }); return; }
      const t = setTimeout(() => { bitdi = true; ch.kill("SIGKILL"); }, timeoutMs);
      ch.stderr.on("data", d => { err = (err + d).slice(-2000); });
      ch.on("error", e => { clearTimeout(t); res({ xeta: e.message }); });
      ch.on("close", code => { clearTimeout(t); res(bitdi ? { xeta: `${timeoutMs / 1000} s-də bitmədi` } : code ? { xeta: err.trim() || `çıxış kodu ${code}` } : {}); });
    });
    const c = r.xeta ? null : await fs.promises.readFile(out).catch(() => null);
    if (!c) { log(`instagram: bitreyt ehtiyatı kodlanmadı (${String(r.xeta || "çıxış faylı yoxdur").slice(0, 200)})`); return null; }
    return c;
  } finally { await fs.promises.rm(dir, { recursive: true, force: true }); }
}
// gozle/indi — Instagram yükləməsinin saatı (testdə dondurulur: real ölçülü videoların dəqiqələrlə emalı saniyədə yoxlanır).
// kodla — Instagram bitreyt ehtiyatının kodlayıcısı (testdə saxta).
function networks(env = process.env, { gozle = wait, indi = Date.now, kodla = igKodla, igUrl = (...a) => require("./ig-url.cjs").hazirla(...a) } = {}) {
  const list = [];
  if (!env.FB_PAGE_ID || !env.FB_PAGE_TOKEN) return list;
  const ver = env.FB_GRAPH_VERSION || "v27.0", root = `https://graph.facebook.com/${ver}/`, page = encodeURIComponent(env.FB_PAGE_ID);
  const form = (f, u, body, token, ms = 30000) => f(u, { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ ...body, access_token: token }).toString(), signal: AbortSignal.timeout(ms) });
  // Fayl Meta-nın yükləmə serverinə birbaşa gedir (ictimai ünvan lazım deyil): offset-dən sona qədər bir sorğuda (adətən offset 0;
  // Instagram yarımçıq qalan yükləməni eyni konteynerdə serverin aldığı baytdan davam etdirir).
  const upload = (f, url, token, video, offset = 0) => f(url, { method: "POST", signal: AbortSignal.timeout(180000), body: offset ? video.subarray(offset) : video,
    headers: { authorization: `OAuth ${token}`, offset: String(offset), file_size: String(video.length), "content-type": "application/octet-stream" } });
  // Sorğu alınmasa (S.fbAcarSorgu: şəbəkə və ya Graph xətası) Facebook bu dövrədə ötürülür, ::warning:: ilə (koordinator, 2026-12-06).
  const pageToken = async (f, log, self) => {
    const r = await S.fbAcarSorgu(f, `${root}${page}?fields=access_token,instagram_business_account&access_token=${encodeURIComponent(env.FB_PAGE_TOKEN)}`);
    if (r._xeta) return r;
    if (r?.access_token && r.access_token !== env.FB_PAGE_TOKEN) { self.token = r.access_token; log(`${self.name}: istifadəçi açarından səhifə açarı alındı`); }
    return r || {};
  };
  // Emal bitənə qədər gözlə (şərh yalnız dərc olunmuş videoya yazılır), sonra keçidli şərh. Gözləmə bitsə də post dərc olunub sayılır.
  const dercCavab = async promise => {
    try { return await promise; } catch { throw new Error("dərc cavabı alınmadı — hesabda yoxlanmadan təkrarlanmır"); }
  };
  const fbSonra = async (self, x, id, f, log) => {
    let st = "", hazir = false;
    const ara = Math.max(1, num(env.VIDEO_POLL_MS, 2000)), son = Date.now() + num(env.VIDEO_FB_WAIT_S, 180) * 1000;
    while (Date.now() < son) {
      const s = await f(`${root}${encodeURIComponent(id)}?fields=status&access_token=${encodeURIComponent(self.token)}`, { signal: AbortSignal.timeout(15000) }).then(json).catch(() => ({}));
      st = s?.status?.video_status || "";
      const phase = s?.status?.publishing_phase?.status;
      if (/error|expired|failed/.test(st) || /error|expired|failed/.test(phase)) return { xeta: "emal: " + JSON.stringify(s.status).slice(0, 300) };
      if (phase === "complete" || (!phase && st === "ready")) { hazir = true; break; }
      await wait(Math.min(ara, Math.max(0, son - Date.now())));
    }
    if (!hazir && env.VIDEO_XEBER_CANLI === "1") return { xeta: "dərc qəbul edildi, təsdiq gözlənilir (Facebook " + id + ")" };
    if (env.VIDEO_FB_SERH !== "0" && fbSerh(x)) {
      const c = await form(f, `${root}${encodeURIComponent(id)}/comments`, { message: fbSerh(x) }, self.token, 20000).then(json).catch(() => ({}));
      if (!c?.id) log(`facebook: keçidli şərh yazılmadı (pages_manage_engagement icazəsi lazımdır) — ${JSON.stringify(c?.error?.message || c).slice(0, 160)}`);
    }
    return { st };
  };
  if (env.VIDEO_FACEBOOK !== "0") list.push({ name: "facebook", token: env.FB_PAGE_TOKEN,
    async prepare(f, log) {
      const r = await pageToken(f, log, this);
      if (r._xeta) { log(`::warning::facebook: səhifə açarı yoxlanmadı (${r._xeta}) — bu dövrədə Facebook ötürülür`); return false; }
      return true;
    },
    // Səhifənin öz son videoları (platformaTekrar): Reels və adi səhifə videoları — [{ t (ms), metn, tip }]. Şəkilli postlar videoya mane olmur
    // (bir hadisədən bir şəkilli post və bir video; koordinator, 2026-12-03). Oxunmasa xəta.
    async sonlar(f) {
      const out = [];
      for (const e of ["video_reels", "videos"]) {
        const r = await S.oxuJSON(f, `${root}${page}/${e}?fields=description,created_time,id&limit=25&access_token=${encodeURIComponent(this.token)}`, { siyahi: "data" });
        if (!Array.isArray(r?.data)) throw new Error(`${e}: ${JSON.stringify(r?.error?.message || r).slice(0, 160)}`);
        for (const v of r.data) out.push({ id: v.id, t: Date.parse(v.created_time), metn: String(v.description || ""), tip: "video" });
      }
      return out;
    },
    // Reels həddindən (FB_REELS_MAX_S, 90 s) uzun video (sahibin bütöv klipi; koordinator, 2026-12-01: «kəsmə yoxdur … Facebook-a bu iki
    // klip Reels kimi yox, adi səhifə videosu kimi getsin») — POST graph-video /{page}/videos, bir hissədə. VIDEO_FB_UZUN=0 — ötürülür.
    async sehifeVideo(x, video, f, log) {
      if (!fbText(x)) return { skip: "yazı videoya uyğun azərbaycanca deyil" };
      if (env.VIDEO_FB_UZUN === "0") return { skip: `video ${Math.round(x.duration)} s — Reels həddindən (${FB_REELS_MAX_S} s) uzundur, səhifə videosu söndürülüb (VIDEO_FB_UZUN=0)` };
      const fd = new FormData();
      for (const [k, v] of Object.entries({ access_token: this.token, title: S.cut(x.title, 100), description: fbText(x), published: "true" })) fd.append(k, v);
      fd.append("source", new Blob([video], { type: "video/mp4" }), "video.mp4");
      const r = await dercCavab(f(`https://graph-video.facebook.com/${ver}/${page}/videos`, { method: "POST", body: fd, signal: AbortSignal.timeout(300000) }).then(json));
      if (!r?.id) return { ok: false, error: `səhifə videosu: ${JSON.stringify(r?.error || r).slice(0, 300)}` };
      log(`facebook: video ${Math.round(x.duration)} s — Reels həddindən (${FB_REELS_MAX_S} s) uzundur, səhifə videosu kimi yükləndi`);
      const z = await fbSonra(this, x, r.id, f, log);
      if (z.xeta) return { ok: false, error: z.xeta };
      return { ok: true, id: r.id, link: `https://www.facebook.com/${encodeURIComponent(env.FB_PAGE_ID)}/videos/${r.id}`, status: z.st, sehife: true };
    },
    async post(x, video, f, log, tekrar = async () => "") {
      if (!fbText(x)) return { skip: "yazı videoya uyğun azərbaycanca deyil" };
      if (Number(x.duration) > FB_REELS_MAX_S) return this.sehifeVideo(x, video, f, log);
      const start = await form(f, `${root}${page}/video_reels`, { upload_phase: "start" }, this.token).then(json);
      if (!start?.video_id) return { ok: false, error: `başlanğıc: ${JSON.stringify(start?.error || start).slice(0, 300)}` };
      const id = start.video_id;
      const up = await upload(f, start.upload_url || `https://rupload.facebook.com/video-upload/${ver}/${id}`, this.token, video);
      const upj = await json(up);
      if (!up.ok || upj?.success === false) return { ok: false, error: `yükləmə: HTTP ${up.status} ${JSON.stringify(upj?.error || upj).slice(0, 300)}` };
      // Dərcdən dərhal əvvəl səhifənin öz siyahısı bir də (yükləmə vaxtında başqa iş eyni videonu dərc edə bilərdi). Dərc olunmamış
      // yükləmə dərc edilmir.
      const tk = await tekrar();
      if (tk) return { skip: tk };
      const fin = await dercCavab(form(f, `${root}${page}/video_reels`, { upload_phase: "finish", video_id: id, video_state: "PUBLISHED",
        title: S.cut(x.title, 100), description: fbText(x) }, this.token).then(json)).catch(()=>null);
      if (!fin?.success) {
        // Dərc cavabı itə bilər. Eyni yükləmə nömrəsinə yalnız GET.
        // Sadəcə faylın hazır olması ictimai dərci sübut etmir.
        if (env.VIDEO_FB_QEBZ==="1" && !fin?.error && fin?.success!==false && /^\d+$/.test(String(id))) {
          const r=await f(`${root}${id}?fields=id,status,permalink_url`,
            {method:"GET",redirect:"error",headers:{authorization:"Bearer "+this.token},signal:AbortSignal.timeout(10000)}).catch(()=>null);
          const v=r?.ok && await json(r);
          if (v && !v.error && v.id===String(id) && v.published!==false && v.permalink_url &&
              v.status?.video_status==="ready" && v.status?.publishing_phase?.status==="complete") {
            log("v2 post: facebook — itmiş cavab video nömrəsi üzrə təsdiqləndi");
            return {ok:true,id,link:`https://www.facebook.com/reel/${id}`,status:"ready"};
          }
        }
        if (!fin || (env.VIDEO_FB_QEBZ==="1" && !Object.keys(fin).length)) throw Error("dərc cavabı alınmadı — hesabda yoxlanmadan təkrarlanmır");
        return {ok:false,error:"dərc: "+JSON.stringify(fin.error || fin).slice(0,300)};
      }
      const z = await fbSonra(this, x, id, f, log);
      if (z.xeta) return { ok: false, error: z.xeta };
      return { ok: true, id, link: `https://www.facebook.com/reel/${id}`, status: z.st };
    } });
  if (env.INSTAGRAM !== "0" && env.VIDEO_INSTAGRAM !== "0") list.push({ name: "instagram", token: env.FB_PAGE_TOKEN, ig: env.IG_USER_ID || "",
    async prepare(f, log) {
      const r = await pageToken(f, () => {}, this);
      this.ig ||= r?.instagram_business_account?.id || "";
      if (!this.ig) { log(`instagram: səhifəyə bağlı Instagram peşəkar hesabı və ya açarda instagram_basic yoxdur${r?._xeta || r?.error?.message ? ` (${r._xeta || r.error.message})` : ""} — ötürülür`); return false; }
      return true;
    },
    // Hesabın öz son mediaları (platformaTekrar) — [{ t (ms), metn }]. Oxunmasa xəta.
    async sonlar(f) {
      const r = await S.oxuJSON(f, `${root}${encodeURIComponent(this.ig)}/media?fields=caption,timestamp,media_type,id&limit=25&access_token=${encodeURIComponent(this.token)}`, { siyahi: "data" });
      if (!Array.isArray(r?.data)) throw new Error(`media: ${JSON.stringify(r?.error?.message || r).slice(0, 160)}`);
      return r.data.map(m => ({ id: m.id, t: Date.parse(m.timestamp), metn: String(m.caption || ""), tip: m.media_type && m.media_type !== "VIDEO" ? "sekil" : "video" }));
    },
    async post(x, video, f, log, tekrar = async () => "", opt = {}) {
      if (!igText(x)) return { skip: "yazı videoya uyğun azərbaycanca deyil" };
      const q = `access_token=${encodeURIComponent(this.token)}`, get = u => f(u, { signal: AbortSignal.timeout(15000) }).then(json).catch(() => ({}));
      const sonVaxt = Number.isFinite(opt.sonVaxt) ? opt.sonVaxt : Infinity;
      const bitdi = (gozleme=0) => indi()+gozleme>=sonVaxt;
      const gec = {skip:"10 dəqiqə həddi"};
      const igHedd = async () => {
        const lim = (await get(`${root}${encodeURIComponent(this.ig)}/content_publishing_limit?fields=quota_usage,config&${q}`))?.data?.[0];
        // Kvotanın son IG_KVOTA_PAY (10) yeri şəkilli postlara (social.cjs, 2 saatdan bir) qalır: video onları sıxışdırmasın.
        const kvota = Number(lim?.config?.quota_total) || 100, pay = kohne(env) ? 0 : num(env.IG_KVOTA_PAY, 10);
        if (env.VIDEO_META_REDAKSIYA==="1" && Number.isSafeInteger(Number(lim?.quota_usage)) && lim?.quota_usage!=null)
          log(`v2 post: instagram — son 24 saatda API ilə ${Number(lim.quota_usage)}/${kvota}${Number(lim?.config?.quota_total)>0?"":" (ehtiyat hədd)"}`);
        if (lim?.quota_usage != null && Number(lim.quota_usage) >= kvota - pay) return {
          ...(Number(lim.quota_usage)>=kvota && {igDolu:true}), skip: `24 saatlıq hədd dolub: ${lim.quota_usage}/${kvota}${pay ? ` (son ${pay} yer şəkilli postlarındır)` : ""}` };
      };
      if (bitdi()) return gec;
      const hedd = await igHedd();
      if (hedd || bitdi()) return hedd || gec;
      // rupload «ProcessingFailedError» (retriable: false). Yükləmə sorğusu faylı alıb emalı ~30 s gözləyir; emal o vaxtda bitməsə 400
      // qaytarır, amma konteyner emalı davam etdirir (IN_PROGRESS). 2026-12-06 ölçüsü (iki günün 43 videosu, koordinator «B»): 30 s-dən
      // qısa və 10 MB-dan kiçik videolar ilk cəhddə keçirdi; 60 s-dən uzunların heç biri ilk cəhddə keçmədi. Rədddən 60–90 s sonra
      // 8 dəfə köhnə konteyner hazır (FINISHED) çıxdı — hamısı ≤ 57 s video; 60 s-dən uzunlar (dovşan 90 s/61,4 MB, 166 s/56,3 MB,
      // 87,5 s/22,9 MB) 60–120 s-də hələ IN_PROGRESS idi, köhnə kod onu atıb yeni konteynerlə emala sıfırdan başlayırdı — 4 cəhdin dördü
      // də eyni yerdə düşürdü. İndi rədd olunan konteyner atılmır: (1) server faylın hamısını almayıbsa (video_status.uploading_phase.
      // bytes_transferred) qalan baytlar eyni konteynerə offset-dən göndərilir; (2) emalı gözlənilir — ən çox VIDEO_IG_WAIT_S, susqunluqda
      // 300 s və ya videonun 3 qatı (166 s → 498 s). Yeni konteyner yalnız köhnə ERROR/EXPIRED olanda və ya gözləmə bitəndə, ən çox
      // VIDEO_IG_CEHD (4) cəhd, aralar VIDEO_IG_RETRY_MS × 1; 1,5; 2 və ilk yükləmədən VIDEO_IG_BUDCE_S (600) s-dən sonra yeni cəhd yoxdur
      // (video-yeniden 15 dəq sonra). Yüklənməmiş konteyner dərc olunmur.
      // Emal (qısa video adətən 20–60 s): status VIDEO_IG_POLL_MS (5 000) ms-dən bir soruşulur. 2026-11-30 ölçüsü (104 video): 15 s-lik
      // addımla hazır video ortalama ~7 s gözləyirdi; 5 s ilə ~2,5 s.
      const cehd = Math.max(1, Math.floor(num(env.VIDEO_IG_CEHD, 4))), dur = Number(x.duration) || 0;
      const emalS = num(env.VIDEO_IG_WAIT_S, Math.max(300, Math.ceil(3 * dur))), igPoll = num(env.VIDEO_IG_POLL_MS, num(env.VIDEO_POLL_MS, 2000));
      const budce = num(env.VIDEO_IG_BUDCE_S, 600) * 1000, bas = indi(), xetaOf = (up, upj) => `HTTP ${up.status} ${JSON.stringify(upj?.error || upj).slice(0, 200)}`;
      // Emal: FINISHED → { ok }; ERROR/EXPIRED → { xeta }; vaxt bitdi → { vaxt: son status }; yükləmə xətası → { yukXeta }.
      // Tez aşkar (koordinator, 2026-12-06; dovşan, iş 47679203521: bayt 0 olan konteynerdə 300 s gözlənildi, büdcə ehtiyata çatmadı):
      // gözləmədə video_status.uploading_phase «error» (FILE_DELETED) olsa və ya yükləmədən VIDEO_IG_BAYT0_S (40) s sonra
      // bytes_transferred hələ 0-dırsa dərhal dayanılır — bu, emal deyil, yükləmə xətasıdır. Yükləmə cavabı uğurlu idisə video_status
      // yalnız 40 s-dən sonra soruşulur (kiçik video onsuz da tez hazır olur); bayt sayı bir dəfə görünəndən sonra soruşulmur.
      const tezS = num(env.VIDEO_IG_BAYT0_S, 40) * 1000;
      // Hazır konteyneri son 5 saniyədə yoxlamadan atma. Qalan vaxtın
      // 1,5 saniyəsini kvota, hesab növbəsi və dərc sorğusuna saxla.
      let ilkStatus = true;
      const statusVaxti = async () => {
        if (ilkStatus) { ilkStatus = false; return !bitdi(); }
        const ara = Math.min(igPoll, sonVaxt-indi()-1500);
        if (ara < Math.min(1000,igPoll)) return false;
        await gozle(ara);
        return !bitdi();
      };
      const emal = async (id, yukOk = false) => {
        let st = "", baytVar = false, vsYox = false;
        const yukBas = indi();
        for (let i = 0, n = Math.ceil(emalS * 1000 / Math.max(1, igPoll)); i < n; i++) {
          if (!await statusVaxti()) return {gec:true};
          const s = await get(`${root}${id}?fields=status_code,status&${q}`);
          st = s?.status_code || "";
          if (st === "FINISHED") return { ok: true };
          if (st === "ERROR" || st === "EXPIRED") return { xeta: `${st} ${String(s?.status || "").slice(0, 200)}` };
          if (baytVar || vsYox || (yukOk && indi() - yukBas < tezS)) continue;
          const v = await get(`${root}${id}?fields=video_status&${q}`), u = v?.video_status?.uploading_phase, b = Number(u?.bytes_transferred);
          if (v?.error) { vsYox = true; continue; }
          const kec = Math.round((indi() - yukBas) / 1000);
          if (u?.status === "error") return { yukXeta: `uploading_phase error ${JSON.stringify(u.errors || u).slice(0, 200)} (${kec} s)` };
          if (b > 0) baytVar = true;
          else if (b === 0 && indi() - yukBas >= tezS) return { yukXeta: `${kec} s sonra bytes_transferred 0` };
        }
        return { vaxt: st || "?" };
      };
      // Diaqnostika (koordinator, 2026-12-06: dovşan yeni kodla da 2×300 s IN_PROGRESS qaldı, səbəb görünmürdü): rədd anında və emal
      // gözləməsi bitəndə konteynerin xam vəziyyəti jurnala — status_code, status mətni, video_status (uploading/processing/publishing
      // phase). Sahə tanınmasa (Graph xətası) xəta mətni yazılır və status ayrıca soruşulur. Qaytarır: video_status (və ya null).
      const diaq = async (id, an) => {
        let r = await get(`${root}${id}?fields=status_code,status,video_status&${q}`), xam = "";
        if (r?.error) { xam = `video_status sorğusu: ${JSON.stringify(r.error).slice(0, 200)}; `; r = await get(`${root}${id}?fields=status_code,status&${q}`); }
        log(`instagram: konteyner ${decodeURIComponent(id)} (${an}): status_code=${r?.status_code ?? "?"}; status=«${String(r?.status ?? "?").slice(0, 200)}»; ${xam}video_status=${JSON.stringify(r?.video_status ?? null).slice(0, 500)}`);
        return r?.video_status || null;
      };
      // Hissəli yükləmə (koordinator, 2026-12-06; dovşan, iş 47675677574 — diaqnostika: uploading_phase «error», bytes_transferred 0,
      // «OIL Error[FILE_DELETED: 7]: File deleted»: 61 MB-lıq tək sorğu Meta-nın saxlama qatında silinir, «IN_PROGRESS» isə yalandır).
      // Fayl VIDEO_IG_HISSE_MB (8) MB-lıq hissələrlə offset/file_size başlıqları ilə gedir; hər hissədən sonra video_status.uploading_phase.
      // bytes_transferred yoxlanır, düşən hissə eyni offset-dən təkrarlanır (ən çox 2 dəfə). Hissəli yol tutmursa (ilk hissədən sonra bayt
      // artmır və ya xəta) bu işdə tək sorğuya düşür (yeni konteynerlə). Hər nəticə bir sətir: «yol=hisseli|tek, hissə n/N».
      // VIDEO_IG_HISSELI=1 — hissəli yol (susmaya görə tək sorğu, aşağıda).
      const HISSE = Math.max(1, num(env.VIDEO_IG_HISSE_MB, 8)) * 1048576;
      // Hissəli yol susmaya görə SÖNÜKDÜR (koordinator, 2026-12-06): Meta-nın sənədi rupload-a bir fayl göndərir, `offset` «generally 0»;
      // ayrı offset-li hissələrlə yükləmə təsvir olunmur. Canlı sınaq (iş 47679203521): hissələr HTTP 200 aldı, bytes_transferred 0 qaldı.
      // Kod qalır: VIDEO_IG_HISSELI=1 yandırır.
      let yol = env.VIDEO_IG_HISSELI === "1" ? "hisseli" : "tek";
      const alinan = async id => { const u = (await get(`${root}${id}?fields=video_status&${q}`))?.video_status?.uploading_phase; return { b: Number(u?.bytes_transferred), st: String(u?.status || "") }; };
      const hisse = (url, buf, off, end) => f(url, { method: "POST", signal: AbortSignal.timeout(120000), body: buf.subarray(off, end),
        headers: { authorization: `OAuth ${this.token}`, offset: String(off), file_size: String(buf.length), "content-type": "application/octet-stream" } });
      // Yükləmə sorğusu istisna atsa (timeout, ECONNRESET) xəta cavabına çevrilir (HTTP 0): hər yükləmə yolu onu rədd kimi işləyir.
      const cavab = async sorgu => {
        try { const up = await sorgu(); return { up, upj: await json(up) }; }
        catch (e) { return { up: { ok: false, status: 0 }, upj: { error: { message: `${e?.name || "Error"}: ${e?.cause?.code || e?.message || e}`.slice(0, 160) } } }; }
      };
      const hisseli = async (url, id, buf) => {
        const N = Math.ceil(buf.length / HISSE);
        // iz — hər hissədən sonra serverin bytes_transferred-i (jurnalın bir sətrinə; dovşan, iş 47679203521: 1–5-ci hissə 3 s-də «keçdi»,
        // 6-cıda bayt 0 idi — sahə görünməyəndə kod HTTP 200-ə inanırdı).
        let off = 0, tekrar = 0, up, upj;
        const iz = [], izOf = () => ` [bayt: ${iz.join(",")}]`;
        for (;;) {
          const end = Math.min(off + HISSE, buf.length), i = Math.floor(off / HISSE) + 1, sonuncu = end >= buf.length;
          // Atılan xəta (timeout, ECONNRESET) da düşən hissədir (koordinator, 2026-12-06): server neçə bayt aldığını deyir, eyni offset-dən
          // təkrar (ən çox 2), ilk hissədə isə «tutmadı» — paylaşım istisna ilə ölmür.
          ({ up, upj } = await cavab(() => hisse(url, buf, off, end)));
          if (sonuncu && up.ok && upj?.success !== false) return { up, upj, n: N, N, iz: izOf() };
          const { b, st } = await alinan(id), bilinir = Number.isFinite(b);
          iz.push(bilinir ? b : "?");
          // Son hissənin cavabı xəta olsa da fayl tamdırsa: emal (aşağıda) gözlənilir.
          if (sonuncu && bilinir && b >= buf.length) return { up, upj, n: N, N, iz: izOf() };
          // Hissə yalnız server baytları saydıqda keçmiş sayılır: bayt sayı bilinmirsə HTTP 200-ə inanılmır.
          if (bilinir && b > off && st !== "error") { off = Math.min(b, end); tekrar = 0; continue; }
          const sebeb = `${up.ok ? "HTTP 200" : xetaOf(up, upj)}; bytes_transferred ${bilinir ? b : "?"}${st ? ` (${st})` : ""}${izOf()}`;
          // İlk hissə tutmadı və ya təkrarlar bitdi — hissəli yol bu konteynerdə alınmadı: tək sorğuya düşmə (yuxarıda).
          if (off === 0 || ++tekrar > 2) return { tutmadi: true, sebeb, up, upj, n: i, N };
          log(`instagram: hissə ${i}/${N} düşdü (${sebeb}) — eyni offset-dən (${off}) təkrar ${tekrar}/2`);
        }
      };
      const konteyner = () => form(f, `${root}${encodeURIComponent(this.ig)}/media`, { media_type: "REELS", upload_type: "resumable", caption: igText(x),
        thumb_offset: String(Math.round((x.cover_s || 1.5) * 1000)) }, this.token).then(json);
      const tekSorgu = async (url, buf) => ({ ...(await cavab(() => upload(f, url, this.token, buf))), n: 1, N: 1 });
      // Bir yükləmə dövrü (cehdSay konteynerə qədər): { hazir, init } | { son, t } | { xeta } (son xəta — təkrar yoxdur).
      // tezKecid — yükləmə xətasında (server faylı almayıb) eyni faylla təkrar edilmir, dərhal bitreyt ehtiyatına keçilir (koordinator,
      // 2026-12-06: ardıcıllıq hissəli → tək sorğu → ehtiyat, ehtiyat 600 s büdcəyə sığmalıdır).
      // FILE_DELETED / FILE_NOT_FOUND (koordinator, 2026-12-06; dovşan: 23 MB-lıq fayl 8 cəhddə Meta-da silindi, 5 MB-lıq parça ilk cəhddə
      // getdi — səbəb ölçüdür): eyni fayl təkrarlanmır. Ehtiyat mümkündürsə (tezKecid) dərhal ehtiyata, yoxsa eyni faylla ən çox 1 təkrar.
      // Qaytarılan fileX — son xəta FILE_* idi (ehtiyatın 8 MB pilləsi buna baxır).
      const fileXOf = vs => (JSON.stringify(vs?.uploading_phase?.errors || "").match(/FILE_(DELETED|NOT_FOUND)/) || [])[0] || "";
      const yuklemeDovru = async (buf, cehdSay, tezKecid = false) => {
        let son = "", t = 0, fileX = "", fileSay = 0;
        const yukXetasi = (sebeb, fx = "") => {
          son = fx ? `${sebeb} (${fx})` : sebeb; fileX = fx;
          if (tezKecid) { log(`instagram: yükləmə xətası (${son.slice(0, 200)}) — eyni fayl təkrarlanmır, bitreyt ehtiyatına keçid`); return true; }
          if (fx && ++fileSay >= 2) { log(`instagram: ${fx} ikinci dəfə — eyni fayl daha təkrarlanmır`); return true; }
          return false;
        };
        for (; t < cehdSay; t++) {
          if (bitdi(igPoll)) return { xeta:gec.skip };
          if (t) {
            if (indi() - bas >= budce) { log(`instagram: ${Math.round((indi() - bas) / 1000)} s keçdi (VIDEO_IG_BUDCE_S ${budce / 1000}) — bu işdə yeni konteyner yoxdur`); break; }
            const ara=num(env.VIDEO_IG_RETRY_MS, 60000) * (t + 1) / 2;
            if (bitdi(ara+igPoll)) return { xeta:gec.skip };
            await gozle(ara);
            if (bitdi(igPoll)) return { xeta:gec.skip };
            log(`instagram: yükləmə alınmadı (${son}) — yeni konteynerlə təkrar (${t + 1}/${cehdSay})`);
          }
          let init = await konteyner();
          if (bitdi(igPoll)) return { xeta:gec.skip };
          if (!init?.id) return { xeta: `konteyner: ${JSON.stringify(init?.error || init).slice(0, 300)}` };
          let id = encodeURIComponent(init.id), url = init.uri || `https://rupload.facebook.com/ig-api-upload/${ver}/${init.id}`;
          let r = yol === "hisseli" && buf.length > HISSE ? await hisseli(url, id, buf) : await tekSorgu(url, buf);
          if (r.tutmadi) {
            log(`instagram: yükləmə yol=hisseli, hissə ${r.n}/${r.N} — tutmadı (${r.sebeb}) → tək sorğu (yeni konteynerlə)`);
            yol = "tek";
            init = await konteyner();
            if (!init?.id) return { xeta: `konteyner: ${JSON.stringify(init?.error || init).slice(0, 300)}` };
            id = encodeURIComponent(init.id); url = init.uri || `https://rupload.facebook.com/ig-api-upload/${ver}/${init.id}`;
            r = await tekSorgu(url, buf);
          }
          let { up, upj } = r;
          const alindi = () => up.ok && upj?.success !== false;
          log(`instagram: yükləmə yol=${r.N > 1 ? "hisseli" : "tek"}, hissə ${r.n}/${r.N} — ${alindi() ? `tam (${buf.length} bayt)` : xetaOf(up, upj)}${r.iz || ""}`);
          // Server faylın hamısını almayıbsa qalanı eyni konteynerə (ən çox 2 dəfə); bayt sayı diaqnostikanın video_status-undan.
          let b = NaN, vs0 = null;
          for (let k = 0; k < 2 && !alindi(); k++) {
            vs0 = await diaq(id, `rədd: ${xetaOf(up, upj).slice(0, 120)}`);
            b = Number(vs0?.uploading_phase?.bytes_transferred);
            if (!(b > 0 && b < buf.length)) break;
            log(`instagram: server faylın ${b}/${buf.length} baytını alıb (${xetaOf(up, upj)}) — qalanı eyni konteynerə`);
            ({ up, upj } = await cavab(() => upload(f, url, this.token, buf, b)));
          }
          const ok = alindi();
          // Server bir bayt da almayıbsa (FILE_DELETED, açar xətası) emal gözlənmir.
          if (!ok && b === 0) { if (yukXetasi(`${xetaOf(up, upj)}; server faylı almayıb`, fileXOf(vs0))) return { son, t: t + 1, fileX }; continue; }
          if (!ok) log(`instagram: yükləmə cavabı xəta idi (${xetaOf(up, upj)}) — konteynerin emalı gözlənilir (ən çox ${emalS} s)`);
          const e = await emal(id, ok);
          if (e.gec || bitdi()) return { xeta:gec.skip };
          const vs = e.ok ? null : await diaq(id, e.yukXeta ? `tez aşkar: ${e.yukXeta}` : e.xeta ? `emal ${e.xeta.split(" ")[0]}` : `gözləmə bitdi, ${emalS} s`);
          if (e.yukXeta) { if (yukXetasi(`${ok ? "HTTP 200" : xetaOf(up, upj)}; ${e.yukXeta}`, (e.yukXeta.match(/FILE_(DELETED|NOT_FOUND)/) || [])[0] || fileXOf(vs))) return { son, t: t + 1, fileX }; continue; }
          // Gözləmədən sonra server bir bayt da almayıbsa (bytes_transferred 0) bu emal deyil, yükləmə xətasıdır: növbəti cəhd və ya
          // bitreyt ehtiyatı (dovşan, iş 47679203521: «tam» sayılan yükləmədən sonra 300 s IN_PROGRESS, bayt 0, ehtiyat işə düşmədi).
          if (!e.ok && Number(vs?.uploading_phase?.bytes_transferred) === 0) { if (yukXetasi(`${ok ? "HTTP 200" : xetaOf(up, upj)}; konteyner: ${e.xeta || e.vaxt}; server faylı almayıb (bytes_transferred 0)`, fileXOf(vs))) return { son, t: t + 1, fileX }; continue; }
          if (e.ok) { if (!ok) log("instagram: yükləmə cavabı xəta idi, amma konteyner hazırdır — yenidən yüklənmir"); return { hazir: true, init }; }
          if (ok) return { xeta: e.xeta ? `emal: ${e.xeta}` : `emal ${emalS} s-də bitmədi (${e.vaxt})` };
          son = `${xetaOf(up, upj)}; konteyner: ${e.xeta || e.vaxt}`;
        }
        return { son, t, fileX };
      };
      // Ünvan yolu (sahib, 2026-12-07; ig-url.cjs): Meta faylı R2-dəki müvəqqəti imzalı ünvandan özü çəkir (video_url). rupload yolu
      // FILE_DELETED / bayt 0 ilə 13,9 MB, 9,6 MB, 7,9 MB ehtiyatlarda da düşürdü. Konteyner FINISHED olsa dərcə keçilir; R2 açarı
      // yoxdursa, yazılmasa və ya konteyner ERROR / vaxt bitsə köhnə rupload yolu (aşağıda) işləyir. Fayl hər halda silinir.
      // Söndürmək: VIDEO_IG_URL=0.
      // Ön konteyner (təcili video; ig-on əmri, 2026-12-09): montaj bitən kimi fonda yaradılıb FINISHED olmuş konteyner. Qapılar (Videonu yoxla,
      // Yad örtük) onunla paralel gedir, paylaşımda yalnız media_publish qalır. Mətn (igText) eyni olmalıdır, yoxsa konteyner atılır və adi yol işləyir.
      // Dərcdən əvvəlki bütün yoxlamalar (platforma siyahısı, kilid, qapılar) dəyişmir: konteyner dərc deyil, dərc olunmasa 24 saatda silinir.
      const onKonteyner = async () => {
        const fayl = env.VIDEO_IG_ON_FAYL;
        if (opt.konteynerYalniz || (!fayl && !opt.onKonteyner)) return null;
        const bitis = indi() + num(env.VIDEO_IG_ON_BEKLE_S, 75) * 1000;
        let j = opt.onKonteyner;
        if (!j) {
          while (!fs.existsSync(fayl) && fs.existsSync(`${fayl}.calisir`) && indi() < bitis) await wait(500);
          try { j = JSON.parse(fs.readFileSync(fayl, "utf8")); } catch {}
        }
        if (!j?.id) { log(`instagram: ön konteyner yoxdur${fs.existsSync(`${fayl}.calisir`) ? " (hələ hazırlanır, gözləmə bitdi)" : ""} — adi yol`); return null; }
        if (j.cap !== igText(x)) { log("instagram: ön konteynerin mətni dəyişib — adi yol"); return null; }
        const id = encodeURIComponent(j.id), son = indi() + 30000;
        for (;;) {
          const st = (await get(`${root}${id}?fields=status_code&${q}`))?.status_code || "";
          if (st === "FINISHED") { log(`instagram: ön konteyner hazırdır (${Math.round((Date.now() - Number(j.t || Date.now())) / 1000)} s əvvəl yaradılıb) — yalnız dərc`); return { hazir: true, init: { id: j.id } }; }
          if (st === "ERROR" || st === "EXPIRED" || indi() >= son) { log(`instagram: ön konteyner ${st || "hazır olmadı"} — adi yol`); return null; }
          await gozle(igPoll);
        }
      };
      const urlYolu = async () => {
        const on = await onKonteyner();
        if (on) return on;
        if (bitdi(igPoll)) return gec;
        let t = null;
        try { t = await igUrl(video, { env, f, fon:opt.fon }); } catch (e) { log(`instagram: ünvan yolu — ${String(e?.message || e).slice(0, 160)} — rupload yoluna keçid`); return null; }
        if (!t) return null;
        if (t.xeta) { log(`instagram: ünvan yolu — ${t.xeta} — rupload yoluna keçid`); return null; }
        try {
          if (bitdi(igPoll)) return gec;
          const init = await form(f, `${root}${encodeURIComponent(this.ig)}/media`, { media_type: "REELS", video_url: t.url, caption: igText(x),
            thumb_offset: String(Math.round((x.cover_s || 1.5) * 1000)) }, this.token).then(json).catch(e => ({ error: { message: String(e?.message || e) } }));
          if (!init?.id) { log(`instagram: ünvan yolu — konteyner: ${JSON.stringify(init?.error?.message || init?.error || init).slice(0, 200)} — rupload yoluna keçid`); return null; }
          const id = encodeURIComponent(init.id), son = indi() + Math.min(emalS, num(env.VIDEO_IG_URL_WAIT_S, 420)) * 1000;
          let st = "", s = {};
          while (indi() < son) {
            if (!await statusVaxti()) return gec;
            s = await get(`${root}${id}?fields=status_code,status&${q}`);
            st = s?.status_code || "";
            if (st === "FINISHED") { log(`instagram: ünvan yolu — Meta faylı özü çəkdi, konteyner hazırdır (${(video.length / 1e6).toFixed(1)} MB)`); return { hazir: true, init }; }
            if (st === "ERROR" || st === "EXPIRED") break;
          }
          log(`instagram: ünvan yolu — konteyner ${st || "?"} (${String(s?.status || "vaxt bitdi").slice(0, 160)}) — rupload yoluna keçid`);
          return null;
        } finally {
          const sil = async () => {
            if (!await t.sil()) log("instagram: ünvan yolu — müvəqqəti fayl silinmədi (6 saat sonra növbəti iş silir)");
          };
          if (opt.fon) opt.fon(sil().catch(()=>log("instagram: müvəqqəti fayl silinmədi")));
          else await sil();
        }
      };
      const uy = await urlYolu();
      if (uy?.skip || bitdi()) return gec;
      // Yalnız konteyner (ig-on): dərc yoxdur — konteynerin nömrəsi və mətni faylda qalır, paylaşım onu götürür.
      if (opt.konteynerYalniz) return uy?.hazir ? { ok: true, konteyner: uy.init.id, cap: igText(x) } : { ok: false, error: "ön konteyner hazır olmadı" };
      const ehtiyatOlar = video.length > num(env.VIDEO_IG_EHTIYAT_MB, 15) * 1e6 && env.VIDEO_IG_EHTIYAT !== "0";
      let yd = uy || await yuklemeDovru(video, cehd, ehtiyatOlar);
      if (yd.xeta) return { ok: false, error: yd.xeta };
      // Bitreyt ehtiyatı (koordinator, 2026-12-06): yükləmə alınmayıbsa və fayl VIDEO_IG_EHTIYAT_MB (15) MB-dan böyükdürsə, Instagram üçün
      // eyni video aşağı bitreytlə yenidən kodlanır və bir konteynerlə bir dəfə də yüklənir. Pillələr (sonludur, ən çox 2 kodlama):
      //   1) ≤ VIDEO_IG_EHTIYAT_HEDEF_MB (15) MB; bitreyt 2 Mbit/s-dən aşağı düşürsə 720×1280;
      //   2) yalnız 1-ci pillə FILE_DELETED/FILE_NOT_FOUND alıbsa: ≤ VIDEO_IG_EHTIYAT2_MB (8) MB, 720×1280, bir cəhd, sonra dayanılır.
      // Müddət kəsilmir — ehtiyat həmişə tam videodur. Keyfiyyət düşür, amma video itmir. Facebook orijinal faylı alıb.
      // İşin büdcəsi (VIDEO_IG_BUDCE_S) bitibsə növbəti pillə bu işdə yoxdur: iş vaxtı məhdud qalır, video video-yeniden-ə qalır.
      const pilleler = [{ mb: num(env.VIDEO_IG_EHTIYAT_HEDEF_MB, 15), zorla720: false }, { mb: num(env.VIDEO_IG_EHTIYAT2_MB, 8), zorla720: true }];
      let cari = video;
      for (const [k, pl] of pilleler.entries()) {
        if (yd.hazir || !ehtiyatOlar || (k > 0 && !yd.fileX)) break;
        if (indi() - bas >= budce) { log(`instagram: bitreyt ehtiyatı (${k + 1}-ci pillə) yoxdur — ${Math.round((indi() - bas) / 1000)} s keçdi (VIDEO_IG_BUDCE_S ${budce / 1000})`); break; }
        const hedef = pl.mb * 1e6;
        if (cari.length <= hedef) continue;
        if (bitdi(igPoll)) return gec;
        const kicik = await kodla(video, hedef, dur, log, { zorla720: pl.zorla720 });
        if (!(kicik?.length && kicik.length < cari.length)) break;
        log(`instagram: bitreyt ehtiyatı (${k + 1}-ci pillə${pl.zorla720 ? ", 720p" : ""}) — ${(video.length / 1e6).toFixed(1)} MB → ${(kicik.length / 1e6).toFixed(1)} MB (yalnız Instagram; Facebook orijinalı alıb), bir cəhd`);
        const y2 = await yuklemeDovru(kicik, 1);
        if (y2.xeta) return { ok: false, error: `bitreyt ehtiyatı: ${y2.xeta}` };
        if (y2.hazir) yd = y2;
        else yd = { ...yd, fileX: y2.fileX, son: `${yd.son}; bitreyt ehtiyatı (${(kicik.length / 1e6).toFixed(1)} MB): ${y2.son}` };
        cari = kicik;
      }
      if (!yd.hazir) return { ok: false, error: `yükləmə (${yd.t} cəhd): ${yd.son}` };
      const dercEt = async () => {
        if (bitdi()) return gec;
        // Paralel emalda başqa yazı son yeri tuta bilər. Bu oxunuş
        // və media_publish eyni hesab növbəsində ayrılmazdır.
        if (opt.dercSira) {
          const yeniHedd=await igHedd();
          if (yeniHedd || bitdi()) return yeniHedd || gec;
        }
        const init = yd.init;
        // Dərcdən dərhal əvvəl hesabın öz siyahısı bir də (emal vaxtında başqa iş eyni videonu dərc edə bilərdi). Dərc olunmayan konteyner
        // 24 saatda özü silinir.
        const tk = await tekrar();
        if (tk) return { skip: tk };
        const basla = Date.now();
        const pub = await dercCavab(form(f, `${root}${encodeURIComponent(this.ig)}/media_publish`, { creation_id: init.id }, this.token));
        const pj = await dercCavab(json(pub));
        // Görünmə yoxlaması (koordinator, 2026-12-01: «bal yarmarkası» və «Avtomobilə…» ProcessingFailedError-dan sonra «paylaşıldı» yazıldı,
        // amma hesabın media siyahısında yox idi): media nömrəsi hesabın son mediaları arasında permalink ilə görünməlidir. Dərc cavabı
        // nömrə verməyibsə (konteyner PUBLISHED) post son medialarda mətnə və vaxta görə axtarılır. Görünməyən post «alınmadı» sayılır.
        const gorun = async mediaId => {
          const son = Date.now() + num(env.VIDEO_IG_GORUN_S, 45) * 1000, mtn = igText(x).slice(0, 120);
          for (let i = 0; ; i++) {
            if (i) await wait(num(env.VIDEO_IG_GORUN_MS, 10000));
            const l = await get(`${root}${encodeURIComponent(this.ig)}/media?fields=id,permalink,caption,timestamp&limit=10&${q}`);
            const m = (l?.data || []).find(m => mediaId ? String(m.id) === String(mediaId)
              : String(m.caption || "").slice(0, 120) === mtn && Date.parse(m.timestamp) >= basla - 120000);
            if (m) return { ok: true, id: String(m.id), link: m.permalink || "" };
            if (Date.now() >= son) return { ok: false, error: `dərc cavabı ${mediaId ? `media nömrəsi verdi (${mediaId})` : "xəta idi, konteyner PUBLISHED"}, amma post hesabın son mediaları arasında görünmür (${num(env.VIDEO_IG_GORUN_S, 45)} s)` };
          }
        };
        if (pub.ok && pj?.id) return gorun(pj.id);
        // social.cjs (2026-11-13…20): dərc cavabı xəta olsa da post çıxa bilir — konteynerin statusu yoxlanır.
        await wait(num(env.VIDEO_POLL_MS, 15000) / 3);
        if ((await get(`${root}${encodeURIComponent(init.id)}?fields=status_code&${q}`))?.status_code === "PUBLISHED") return gorun(null);
        return { ok: false, error: `dərc: HTTP ${pub.status} ${JSON.stringify(pj?.error || pj).slice(0, 300)}` };
      };
      return opt.dercSira ? opt.dercSira(dercEt) : dercEt();
    } });
  return list;
}

// Yad örtük (sahib, 2026-11-29: «Su işarə və logoları altyazıları ya ört ya sil»; video-ortuk.cjs): seçilən videonun mənbə klipində loqo,
// su nişanı, altyazı, başlıq zolağı axtarılır (statik + Gemini). Təmizlənə bilirsə qutular xeber.json-a (ortuk) yazılır, montaj təmizləyir;
// təmizlənə bilmirsə (mərkəzdə böyük loqo, ortada hündür zolaq) bu klip götürülmür: seçimin dəyişiklikləri geri qaytarılır, klip
// ötürülənlərə yazılır və eyni dövrədə növbəti namizəd seçilir (kanalda VK.EVEZ_MAX). Söndürmək: VIDEO_ORTUK=0.
// Rədd erkən (koordinator, 2026-11-29: «klip təmizlənə bilməyəcəksə bu, montajdan ƏVVƏL bilinsin»): (1) klip videonun ən qısa
// müddətindən (VX.MIN_S) qısadırsa — klip təkrarlanmır (sahib, 2026-11-29), video «Videonu yoxla»-da düşürdü (Rizespor, iş 46272031068,
// 6,1 s); (2) təmizləmə planı ilə çəkilmiş 3 kadrda yad örtük qalıbsa (VO.onYoxla) — son qapı videonu sonra saxlayırdı (yük maşını, iş
// 46274809532). Hər ikisində seçim növbəti namizədə keçir. Yoxlama alınmasa davam edir: son qapı sığortadır. Söndürmək: VIDEO_ON_YOXLA=0.
const ORTUK_CEHD = 5;
// Sığmayan başlıq (sahib, 2026-12-07: «video hazırlanmır … elə düzəlt birdə belə olmasın»; iş 47807311256 — sahibin X linki
// 2129455807666245807: izahın «Mədinədə zəvvarlar üçün hər gün açılan nəhəng çətirlərin işləmə mexanizmi» cümləsi başlıq oldu, qısa başlıq
// yazılmamışdı, 64 ölçüdə 3 sətir — 3 cəhddə də «başlıq 2 sətrə sığmır» ilə düşdü). Bütün yollarda (xəbər, dünya, X, kanal, hesab, sahib)
// seçimdən sonra, klipə baxmadan: (1) Gemini-dən qısa başlıq (VS.qisaSigan — dil və say qapısı, saytın qaydası); (2) alınmasa
// deterministik qısaltma (VX.basliqQisalt — başlığın öz sözləri, söz sərhədində, «…» yox). Qısa başlıq x.qisa-ya və xeber.json-a yazılır,
// montaj onu iri başlıq kimi yazır (tam başlıq paylaşımın mətnində qalır). Heç biri alınmasa əvvəlki rədd qalır.
async function basliqDuzelt(x, { dir, env = process.env, fetch: f = globalThis.fetch, log = console.log, policy = null, qisaFn = VS.qisaSigan } = {}) {
  const title = S.clean(x?.title || "");
  if (!title || !VX.basliqXeta(x)) return "";
  const qaydadan = q => q && (typeof policy !== "function" || !policy({ ...x, title: q, summary: q }));
  let q = "", yol = "";
  try {
    q = await qisaFn(x.qisa || "", [x.esli?.metn, x.text].filter(Boolean).join(" "), env, { title, text: S.clean(x.text || ""), log }, f);
  } catch (e) { log(`video: qısa başlıq — Gemini sorğusu alınmadı (${String(e?.message || e).slice(0, 100)})`); }
  if (q && qaydadan(q) && !VX.basliqXeta({ title, qisa: q }) && VX.basliqCumleTam(q)) yol = "Gemini";
  else {
    // Söz sərhədində kəsmə yalnız tam cümlə qalırsa (son söz feildir; VX.basliqQisalt, sahib, 2026-12-08: Şanlıurfa — ekranda
    // «…barmağı qopan qız uşağını» feilsiz qaldı). Yarımçıq olarsa Gemini-dən bir dəfə də qısa, tam cümlə istənir; alınmasa əvvəlki rədd.
    q = VX.basliqQisalt(title); yol = "söz sərhədində qısaldıldı";
    if (!q) {
      try { q = await qisaFn("", [x.esli?.metn, x.text].filter(Boolean).join(" "), env, { title, text: S.clean(x.text || ""), log }, f); } catch {}
      yol = "Gemini (ikinci cəhd, tam cümlə)";
      if (q && !(qaydadan(q) && !VX.basliqXeta({ title, qisa: q }) && VX.basliqCumleTam(q))) q = "";
    }
  }
  // Sahibin elementi (sahib, 2026-12-09: rədd yox, düzəliş): qısa başlıq alınmayıbsa keşsiz iki cəhd daha — eyni qapılar.
  for (let k = 0; x?.sahib && env.SAHIB_TEMIR !== "0" && k < 2 && !(q && qaydadan(q) && !VX.basliqXeta({ title, qisa: q }) && VX.basliqCumleTam(q)); k++) {
    try { q = await qisaFn("", [x.esli?.metn, x.text].filter(Boolean).join(" "), { ...env, GEMINI_KES: "0" }, { title, text: S.clean(x.text || ""), log }, f); } catch { q = ""; }
    yol = `Gemini (sahibin elementi, keşsiz cəhd ${k + 1})`;
  }
  if (!q || !qaydadan(q) || VX.basliqXeta({ title, qisa: q })) { log(`video: başlıq 2 sətrə sığmır, qısa başlıq alınmadı — «${title}»`); return ""; }
  x.qisa = q;
  try { const xf = path.join(dir, "xeber.json"), j = JSON.parse(fs.readFileSync(xf, "utf8")); fs.writeFileSync(xf, JSON.stringify({ ...j, qisa: q }, null, 1)); } catch {}
  log(`video: başlıq 2 sətrə sığmır — qısa başlıq (${yol}): «${q}» (tam başlıq: «${title}»)`);
  return q;
}
// Kadr izi (video-ortuk.cjs izYaz/izTap; koordinator, 2026-11-30): yad örtüyə görə rədd edilən klipin izi 2 gün qalır — eyni klip başqa
// mənbədən yenə gələndə tapma və montajdan əvvəlki yoxlama (2 Gemini sorğusu) soruşulmur. Kadr yoxlaması da izə baxır (video-menbe.cjs izRedd).
// Başlığın dəqiqliyi — bağlı qapı (video-dogrula.cjs; sahib, 2026-12-09: «qonşuların təhlükəli anları», «rekord qol»). Bütün yollar
// (sahib, təcili, adi) ortukluSec-dən keçən namizədi buradan keçirir: başlıq, qısa başlıq və mətn sübutla (mənbə, danışıq, kadr) ayrıca
// sorğu ilə tutuşdurulur; keçməsə sübutdan yenidən yazılır, sonra hərfi başlıq. Sahibin elementi bu səbəbdən rədd edilmir (gözləyir,
// cəhd sayılmır); başqası saxlanılır — eyni dövrədə növbəti namizəd. Yoxlama sorğusu işləməsə (kvota) adi element 45 dəq sonra yenidən.
// Hökm xeber.json «dogrula»-ya yazılır (nömrə + klip izi + imza) — paylas onu yoxlayır. VIDEO_DOGRULA=1 (iş axını canlıda açır).
// Başqa namizədi geri alanda növbədə artıq verilmiş qərarlar itmir.
// Yalnız bu namizədə yazılmış «paylaşılır» nişanı geri alınır.
function secimiQaytar(state, snap, x) {
  const sq = { ...(snap.sq || {}), ...(state.sq || {}) };
  const id = String(x.sahibId || x.sahib || "");
  if (id && sq[id]?.p && !sq[id].s) {
    if (snap.sq?.[id]) sq[id] = snap.sq[id];
    else delete sq[id];
  }
  const keep = { sq };
  for (const key of ["skip", "hx", "kx", "kk", "kp", "kd", "emn", "gs", "km"]) {
    if (state[key] || snap[key] || key === "skip") keep[key] = { ...snap[key], ...state[key] };
  }
  if (state.kg) keep.kg = state.kg;
  for (const key of Object.keys(state)) delete state[key];
  Object.assign(state, snap, keep);
}
const DOGRULA_CEHD = 2;
async function dogrulaSec(args, opts = {}, { secFn = ortukluSec, yoxlaFn = VDG.yoxla, aiFn = VAI.yoxla, ilk = null, snap: snap1 = null } = {}) {
  const env = args.env || process.env, log = opts.log || console.log;
  if (!VDG.acik(env)) return secFn(args, opts);
  for (let i = 0; i <= DOGRULA_CEHD; i++) {
    const snap = i === 0 && snap1 ? snap1 : JSON.parse(JSON.stringify(args.state));
    const x = i === 0 && ilk ? ilk : await secFn(args, opts);
    if (!x) return x;
    const xf = path.join(args.dir, "xeber.json");
    let j = x;
    try { j = JSON.parse(fs.readFileSync(xf, "utf8")); } catch {}
    // Süni intellekt qapısı (video-ai.cjs; sahib, 2026-12-09: Endoneziya yanardağı videosu AI çıxdı): başlığın yoxlaması ilə PARALEL (təcili yolun
    // gecikməsi artmır). Keçməsə başlıq nəticəsi ikinci dərəcəlidir; yoxlama özü işləməyibsə (kvota) başlığın hökmü qalır.
    // Sahibin növbəsindən seçilən X və kanal videolarında SI hökmü yoxdur. Başlıq ayrıca yoxlanır.
    const aiAc = !x.sahibId && !x.sahib && VAI.acik(env) && !["hava", "kino"].includes(j.tur);
    const [r0, ai] = await Promise.all([
      yoxlaFn(j, { dir: args.dir, env, fetch: args.fetch, log }).catch(e => ({ gozle: `başlığın yoxlaması xəta verdi: ${String(e?.message || e).slice(0, 160)}` })),
      aiAc ? aiFn(j, { dir: args.dir, env, fetch: args.fetch, log }).catch(e => ({ gozle: `SI qapısı xəta verdi: ${String(e?.message || e).slice(0, 160)}` })) : Promise.resolve(null),
    ]);
    let r = r0;
    if (ai?.redd) {
      // Avtomatik seçilmiş videonun qəti rəddi. Klipin izi saxlanır — başqa hesabdan eyni klip Gemini-siz rədd edilir.
      log(`::warning::video: SI qapısı — paylaşılmır: ${ai.redd.slice(0, 300)} — ${S.clean(j.title)}`);
      try { const fl = j.menbeVideo?.file ? path.join(args.dir, j.menbeVideo.file) : ""; if (fl) VO.izYaz(fl, ai.redd.slice(0, 150), { env }); } catch {}
      secimiQaytar(args.state, snap, x);
      args.state.skip[x.id] = Math.floor(args.now / 1000);
      for (const f of ["xeber.json", x.menbeVideo?.file].filter(Boolean)) fs.rmSync(path.join(args.dir, f), { force: true });
      output("hazir", "0");
      if (elKanal(env) || elX(env)) return null;
      continue;
    }
    if (ai && !ai.ok && (ai.saxla || ai.gozle)) r = ai.saxla ? { saxla: ai.saxla } : (r0?.saxla ? r0 : { gozle: ai.gozle });
    if (r?.ok && r.o && VTK.texnologiya(r.o)) r = { saxla: VTK.texnologiya(r.o) };
    if (r?.ok && env.VIDEO_XEBER_CANLI === "1" && x.menbeVideo && x.tur !== "hava") {
      // Yenidən yazılmış mətn əvvəlki ssenaridən qısa ola bilər. Montajdan
      // sonra işin hamısını itirmədən əvəz namizədə keç.
      const ses = VX.diktorluNov(j, env) && !(j.tercume?.seqmentler?.length && !VX.dublajNov(j,env));
      const az = VS.serhAzdir(r.o?.text ?? j.text, ses ? VS.SERH_MIN : VS.serhOrijinalDur(x.klipDur));
      if (az) r = { saxla: az };
    }
    if (r?.ok) {
      const yeni = VDG.yaz(xf, j, r, args.dir);
      const deyisdi = ["title", "qisa", "text"].filter(k => S.clean(yeni[k]) !== S.clean(j[k]));
      log(`video: başlığın dəqiqliyi — ${r.yol}${deyisdi.length ? `: «${S.clean(j.title)}»${j.qisa ? ` / «${S.clean(j.qisa)}»` : ""} → «${yeni.title}»${yeni.qisa ? ` / «${yeni.qisa}»` : ""}` : ""}${r.sebeb ? ` (${String(r.sebeb).slice(0, 200)})` : ""}`);
      for (const k of ["title", "text", "qisa"]) { if (yeni[k]) x[k] = yeni[k]; else delete x[k]; }
      x.dogrula = yeni.dogrula;
      if (ai?.ok) { const sy = { yol: ai.yol, ...(ai.verdikt ? { verdikt: ai.verdikt, etibar: ai.etibar } : {}) }; x.ai = sy; try { const jj = JSON.parse(fs.readFileSync(xf, "utf8")); jj.ai = sy; fs.writeFileSync(xf, JSON.stringify(jj, null, 1)); } catch {} log(`video: SI qapısı — keçdi (${ai.yol}${ai.verdikt ? `: ${ai.verdikt}, etibar ${ai.etibar}` : ""})`); }
      return x;
    }
    const sebeb = String(r?.saxla || r?.gozle || "bilinmir");
    log(`::warning::video: başlığın dəqiqliyi — ${r?.saxla ? "saxlanıldı, paylaşılmır" : "yoxlanmadı, gözləyir"}: ${sebeb.slice(0, 300)} — ${S.clean(x.title)}`);
    secimiQaytar(args.state, snap, x);
    if (r?.saxla) args.state.skip[x.id] = Math.floor(args.now / 1000);
    else if (!x.sahibId && !x.sahib) MV.gecYaz(args.state, x.id, args.now, MV.GEC_DEQ, sebeb.slice(0, 160));
    // Sahibin elementi: rədd deyil — «müvəqqəti» (cəhd sayılmır, sahibə «getmədi» yazılmır), növbəti dövrədə yenidən.
    if ((x.sahibId || x.sahib) && env.VIDEO_PAYLAS !== "0") sahibXeta(args.state, x.sahibId || x.sahib, `başlığın dəqiqliyi: ${sebeb}`, args.now, log, { env, fetch: args.fetch, sira: true });
    for (const f of ["xeber.json", x.menbeVideo?.file].filter(Boolean)) fs.rmSync(path.join(args.dir, f), { force: true });
    output("hazir", "0");
    if (elKanal(env) || elX(env) || r?.gozle) return null;   // kvota: başqa namizədə sorğu xərclənmir
  }
  return null;
}

async function ortukluSec(args, { log = console.log, tapFn = VO.tap, olcuFn = VX.menbeKlip, onFn = VO.onYoxla, xetaFn = VX.menbeKlipXeta, izTap = VO.izTap, izYaz = VO.izYaz, duzeltFn = VO.duzelt, kesFn = VO.kesFayl, kesSerhedFn = VO.kesSerhed, qaraFn = VO.qaraMenbe } = {}) {
  const env = args.env || process.env;
  // Nəzarətçi tam dayandırıb və ya fasilə veribsə heç nə seçilmir; hava, Türkiyə və hadisə blokları aşağıda (namizəd atılır).
  const dy = blokCanli(env) ? await (args.blokOxu || VB.oxuTez)(env, { log }) : null;
  if (dy) { const u = VB.umumiBlok(dy, args.now); if (u) { log(`video: ${u} — heç nə seçilmir`); return null; } args.dayan = dy; }
  // Əvəz namizəd sayğacı (koordinator, 2026-12-06, C2 «b2»): örtüyə görə atılan kanal klipi (hazirla-da erkən və ya burada) — bir dövrədə
  // ən çox VK.EVEZ_MAX əvəz; atılandan sonra sec yalnız Azərbaycan namizədini sınayır (evez.n > 0).
  args.evez ||= { n: 0, max: VK.EVEZ_MAX };
  const oxunmus = new Map();
  for (let i = 0; i <= ORTUK_CEHD; i++) {
    if (args.evez.n > args.evez.max) break;
    const snap = JSON.parse(JSON.stringify(args.state));
    const x = await sec({ ...args, oxunmus });
    const file = x?.menbeVideo?.file ? path.join(args.dir, x.menbeVideo.file) : "";
    // Türkiyə payı (turkiyeRedd): pay dolubsa namizəd atılır (klip yoxlanmır); keçirsə xeber.json-a «turkiye» yazılır (pn.tr, sn.tr).
    const trk = x && !x.tecili ? turkiyeRedd(x, args.state, args.now, env) : null;   // təcili xəbər Türkiyə payını gözləmir
    if (trk?.tr && !trk.redd) {
      try { const xf = path.join(args.dir, "xeber.json"), j = JSON.parse(fs.readFileSync(xf, "utf8")); fs.writeFileSync(xf, JSON.stringify({ ...j, turkiye: trk.sebeb }, null, 1)); } catch {}
      log(`video: Türkiyə haqqında (${trk.sebeb}) — bu gün ${turkiyeSay(args.state, args.now) + 1}-ci`);
    }
    // Sərt qapı (koordinator, 2026-12-01; Instagram postumuzu sildi — iş 46454436500, İzmir): uşaqlara zorakılıq haqqında xəbərdən video
    // hazırlanmır, kadra baxmadan (video-qayda.cjs usaqZorakiliq; bütün yollar — faylsız şəkilli/kart videosu da).
    let usq = x && env.QADAGA !== "0" ? VQ.qadaganMetn(x.title, x.text, x.summary, x.esli?.metn, x.izah) : "";
    // Hadisə təkrarı (hadiseTekrar; bütün yollar — xəbər, dünya, X, kanal, hesab): son 24 saatda gedən videonun hadisəsidirsə namizəd atılır.
    if (x && !usq) { const h = hadiseTekrar(x, args.state, args.now, env, { oxsar: true }); if (h) usq = h; }
    // Sahibin sildiyi video (video-silinib.json; sahib, 2026-12-09) və köhnə hadisə (ilk görünmədən VIDEO_KOHNE_DEQ dəqiqə; sahibin
    // göndərdiyi sayılmır): klipə baxmadan atılır, eyni dövrədə növbəti namizəd.
    if (x && !usq) usq = VTK.texnologiya(x);
    if (x && !usq && env.GUNLUK_PLAN==="1" && env.VIDEO_PAYLAS!=="0") usq=VTK.teklifBlok(x,args.state,args.now);
    if (x && !usq) usq = VTK.silinibTekrar(x, VTK.silinibOxu(env), args.now);
    // Qalıcı təhlükəsizlik bloku (video-eman.cjs; sahib, 2026-12-09): təhlükəsizlik səbəbilə rədd olunan element seçilmir (istisna yoxdursa).
    if (x && !usq) usq = VE.blokSebebi(x, { env, state: args.state }) || usq;
    if (x && !usq && env.VIDEO_XEBER_CANLI === "1") {
      const e = zemanet(args.state, args.now, env)?.env || env;
      const son = VTK.xeberSon(x, e, { articles: args.articles, videolar: saytVideolari() });
      usq = VTK.vaxtRedd(son, args.now, e);
      if (son != null && !usq) x.xeberSon = son;
    }
    if (x && !usq) usq = VTK.kohneRedd(x, { articles: args.articles, videolar: saytVideolari(), now: args.now, env });
    if (x && !usq && dy) { const b = VB.blokSebebi(x, dy, args.now, { tr: Boolean(trk?.tr), iz: hadiseIzi(x) }); if (b) usq = b; }
    // Başlıq 2 sətir (sahib, 2026-12-06; video-xeber.cjs BASLIQ): başlıq da, qısa başlıq da sığmırsa montaj videonu hazırlamaz — klipə
    // baxmadan (Gemini sorğusu yoxdur) namizəd atılır, eyni dövrədə növbəti. Hava videosunun öz başlıq qaydası var.
    // Sığmayan başlıq əvvəl qısaldılır (basliqDuzelt; sahib, 2026-12-07) — namizəd yalnız başlıq uzunluğuna görə düşmür.
    if (x && !usq && x.tur !== "hava" && VX.basliqXeta(x)) await (args.basliqDuzelt || basliqDuzelt)(x, { dir: args.dir, env, fetch: args.fetch, log, policy: /^(x|dunya)$/.test(x.tur || "") && args.xarici ? args.xarici : args.policy });
    if (x && !usq && x.tur !== "hava") { const b = VX.basliqXeta(x); if (b) usq = b; }
    if (!x || (!(trk?.redd || usq) && (!file || !fs.existsSync(file)))) return x;
    const olcu = trk?.redd || usq ? null : olcuFn(file);
    if (olcu?.dur > 0) x.klipDur = Math.round(olcu.dur * 10) / 10;
    const klipMin = MV.secimMinS(env);
    let redd = trk?.redd || usq || (olcu && olcu.dur < klipMin ? `klip ${Math.round(olcu.dur * 10) / 10} s — videonun ən azı ${klipMin} s-i olmalıdır, klip təkrarlanmır` : "");
    // 3 dəqiqə qaydası (MV.uzunKlip; 2026-12-07, iş 47819943033): seçimin öz yoxlamasından keçən uzun klip montaj qapısında işi qırmızı
    // bitirməsin — burada, tapma və örtük sorğusundan əvvəl atılır, eyni dövrədə növbəti namizəd. Hava videosu klipsizdir.
    if (!redd && olcu && x.tur !== "hava" && !x.xidmet) redd = MV.uzunKlip(olcu.dur);   // xidmət videosu bütöv deyil (VX.prepare tamK)
    // Qara/donmuş kadr ön yoxlaması (VO.qaraMenbe; sahib, 2026-12-07): qara ekranlı klip son qapıda («Yad örtük» — iş qırmızı) yox, burada,
    // Gemini-dən əvvəl atılır — eyni dövrədə növbəti namizəd.
    if (!redd && olcu && x.tur !== "hava" && !x.xidmet) { const q = qaraFn(file, olcu.dur, { env }); if (q?.gecmir) redd = `mənbə klipi: ${q.gecmir}`; else if (q?.izah) log(`video: qara kadr ön yoxlaması — keçdi (${q.izah})`); }
    // Montaj bu klipi işləməyəcək (oxunmur, 240 px-dən kiçik, 4 s-dən qısa — menbeKlip): video real kadrsız qalardı (iş 46302890178,
    // Telegram faylı 204×360 — xəbər kartı ilə Instagram-a getdi). Montajdan əvvəl rədd, eyni dövrədə növbəti namizəd. Xidmət videosu deyil.
    if (!redd && !olcu && !x.xidmet && x.tur !== "hava" && env.VIDEO_REAL !== "0") redd = `mənbə videosu montajda işlənmir — ${xetaFn(file) || "oxunmadı"}; real kadrsız video hazırlanmır`;
    let ortukRedd = false;
    if (!redd && env.VIDEO_ORTUK !== "0") {
      const iz = izTap(file, { env: x.sahib ? { ...env, VIDEO_IZ: "0" } : x.sahibId ? { ...env, SAHIB_SI_IZ: "0" } : env });
      if (iz) redd = `eyni klip əvvəl rədd edilib (${String(iz.sebeb || "").slice(0, 120)}; iz fərqi ${iz.mesafe} bit) — Gemini soruşulmadı`;
    }
    // Sahibin icazəli elementi (qadaga.cjs sahibIcazesi; koordinator, 2026-12-03 — Muş, iş 47044873250: örtük tapması Decision-dan
    // icazəsiz keçdi, 0,46 ≥ 0,45 — «montajdan əvvəl yoxlanmadı»): tapma və montajdan əvvəlki yoxlama da kadr yoxlaması və son qapı kimi
    // azyaşlı sualının sərhədini elementin özündən alır. Qapı dəyişmir.
    const oenv = x.sahib && require("./qadaga.cjs").sahibIcazesi(x) ? { ...env, QADAGA_SAHIB_ICAZE: "1" } : env;
    if (!redd && env.VIDEO_ORTUK !== "0") {
      const env = oenv;   // bu blokda (tapma, montajdan əvvəlki yoxlama, düzəliş) — sahibin icazəsi ilə
      ortukRedd = true;
      // Bütöv klip (sahib/tam, ≤ 90 s — video-menbe.cjs tamKlip): tapma və montajdan əvvəlki yoxlama bütün pəncərəyə baxır.
      let tam = false;
      try { tam = MV.tamKlip(JSON.parse(fs.readFileSync(path.join(args.dir, "xeber.json"), "utf8"))); } catch {}
      const uzOrt = Boolean(x.sahib) && env.SAHIB_UZ_ORT !== "0";   // sahibin elementi: üzün üstündəki yad yazı rədd edilmir, bulanıq örtülür
      const ttp = Date.now();
      const r = await tapFn(file, { env, log, tam, uzOrt });
      fazaYaz("yad örtük tapması (montajdan əvvəl)", ttp);
      let x0 = null;
      try { x0 = JSON.parse(fs.readFileSync(path.join(args.dir, "xeber.json"), "utf8")); } catch {}
      // Kino: siyahıda yeri bilinən künc loqosu (video-kino.json qutu → loqo_ortuk; iş 47644906764 — tapma Azərbaycanfilm nişanını bir
      // kadrda gördü, qutusu yazını tutmadı) tapmanın qutularına əlavə olunur; qərar (qerar) və bütün yoxlamalar eynidir.
      const lq = x0?.kind === "kino" ? VKN.qutuOf(Array.isArray(x0.loqo_ortuk) ? x0.loqo_ortuk : [x0.loqo_ortuk?.x0, x0.loqo_ortuk?.y0, x0.loqo_ortuk?.x1, x0.loqo_ortuk?.y1]) : null;
      if (lq && !r.redd) {
        const b = { ...lq, tip: "loqo", yazi: "siyahıdakı künc loqosu" }, q = VO.qerar([b], r.uzler);
        r.qutular = [...(r.qutular || []), b];
        if (q.redd) r.redd = `siyahıdakı künc loqosu: ${q.redd}`; else r.sil = [...(r.sil || []), ...q.sil];
      }
      const gem = r.gemXeta ? ` — Gemini tapmadı (${r.gemXeta}), statik sahə loqo sayılmır; montajdan əvvəlki yoxlama və son qapı yoxlayacaq` : "";
      if (r.redd) redd = r.redd;
      else {
        const xf = path.join(args.dir, "xeber.json"), j = JSON.parse(fs.readFileSync(xf, "utf8"));
        j.ortuk = { sil: r.sil, ...(r.danisiq?.length ? { danisiq: r.danisiq } : {}), ...(r.saxla?.length ? { saxla: r.saxla } : {}), yol: r.yol, say: r.qutular.length, ...(Array.isArray(r.uzler) ? { uzler: r.uzler } : {}), ...(r.gemXeta ? { gemXeta: r.gemXeta } : {}) };
        fs.writeFileSync(xf, JSON.stringify(j, null, 1));
        // Üz qaydası (#488) keçəndə də jurnalda görünsün: neçə üz, örtük onların üstündə deyil (və ya üzlər bilinmir).
        const uz = r.qutular.length ? `; üzlər: ${r.uzler == null ? "bilinmir (orta hissə yoxlandı)" : r.uzler.length ? `${r.uzler.length}, örtük üzün üstündə deyil` : "yoxdur"}` : "";
        const sehne = (r.sehne ? `; səhnə obyekti: ${r.sehne} statik qutu plan dəyişəndə itir — örtük sayılmadı` : "")
          + (r.atilan?.length ? `; üzün üstündəki ${r.atilan.length} statik qutu (Gemini görməyib) təmizlənmir — üz korlanmır` : "");
        if (r.danisiq?.length) log("video: mənbə yazıları qorunur, kadr bütöv göstəriləcək");
        if (r.saxla?.length) log(`video: yad örtük — quruluşlu örtük saxlanır, rədd edilmir və təmizlənmir (${r.saxla.map(b => `${b.tip} ${Math.round((b.x1 - b.x0) * 100)}×${Math.round((b.y1 - b.y0) * 100)}%`).join(", ")}): videonun öz məzmunudur, montaj bizim bloku onun ətrafında qurur`);
        log(`video: yad örtük — ${r.qutular.length ? `${r.qutular.length} örtük (${r.qutular.map(b => b.tip).join(", ")}), montajda təmizlənir` : "yoxdur"} (${r.yol}, ${Math.round(r.ms / 100) / 10} s)${uz}${sehne}${gem}`);
        // Montajdan əvvəlki yoxlama hər klipdə, tapma «yoxdur» desə də: tapma ərəb altyazısını görməmişdi, son qapı OCR ilə tapdı və
        // pəncərə boş keçdi, namizəd yandı (Misir, iş 46277527771; dil-keyfiyyeti qeydi, 2026-11-29). Qiyməti 3 kadrlıq bir OCR sorğusudur.
        if (olcu && env.VIDEO_ON_YOXLA !== "0") {
          // Hər yoxlama anının çərçivəsi montajdakı kimi (VX.cerceve; koordinator, 2026-12-02): üz 9:16 pəncərəyə tam sığırsa kəsim (yeri
          // focusOf — t ətrafındakı 4 s-in hərəkəti; iş 46712808036, TMZ), yoxsa tam en — kadr kəsilmir.
          const prep = VX.prepare(j, { footage: true }), uzR = Array.isArray(r.uzler) ? r.uzler : null;
          // Plan dəyişməsi (VX.planDeyisir): üz varsa və klipdə kəsim varsa montaj kimi tam en.
          const planN = uzR?.length ? VX.planDeyisir(file) : 0;
          const kadrPlan = (f, sil, t) => {
            const c = { file: f, w: olcu.w, h: olcu.h, cx: 0.5, d: 1 };
            const cx = t != null && VX.uzSigir(c, uzR, { plan: planN }) ? VX.focusOf({ ...c, ss: Math.max(0, t - 2), d: 4 }) : 0.5;
            return VX.ortukKlip(VX.cerceve({ ...c, cx }, uzR, { plan: planN }), { sil, danisiq: j.ortuk.danisiq }, prep);
          };
          let plan = null;
          try { plan = kadrPlan(file, r.sil); } catch {}
          const planOf = t => kadrPlan(file, r.sil, t);
          // Saxlanan quruluşlu örtüyün (r.saxla) içindəki yazı yad sayılmır, təmizlənmir (video-ortuk.cjs qerar).
          const saxlaKenar = y => { try { return VO.saxlaIcinde(y.qutu || VO.menbeQutu(y.box, planOf(y.t)), r.saxla); } catch { return false; } };
          const transkript = x[Symbol.for("8ulduz.nitq")] || "";
          const suzSaxla = gx => {
            if (gx?.danisiq?.length) {
              j.ortuk.nitq = [...new Set([...(j.ortuk.nitq || []), ...gx.danisiq.map(b => b.metn).filter(Boolean)])];

              // OCR köhnə kadrı oxudu. Plan dəyişməmişdən öncə bütün qutuları mənbəyə çevir.
              const menbede = b => b.qutu || VO.menbeQutu(b.box, planOf(b.t));
              const qs = gx.danisiq.map(menbede).filter(Boolean);
              if (gx.yad?.length) gx = { ...gx, yad: gx.yad.map(y => ({ ...y, qutu: menbede(y) })) };
              if (qs.length) j.ortuk.danisiq = [...(j.ortuk.danisiq || []), ...qs];
              else if (!j.ortuk.danisiq?.length) j.ortuk.danisiq = [{ x0: 0, y0: 0, x1: 1, y1: 1 }];
              fs.writeFileSync(xf, JSON.stringify(j, null, 1));
              log("video: OCR mənbənin yazısını tapdı, kadr bütöv saxlanır");
            }
            if (!r.saxla?.length || gx?.ok || !/^yad örtük qalıb/.test(gx?.gecmir || "") || !gx.yad?.length) return gx;
            const qalan = gx.yad.filter(y => VO.loqodur(y) || !saxlaKenar(y));
            if (qalan.length === gx.yad.length) return gx;
            log(`video: yad örtük — ${gx.yad.length - qalan.length} yazı saxlanan quruluşlu örtüyün içindədir (videonun öz yazısı) — yad sayılmır`);
            return qalan.length ? { ...gx, yad: qalan } : { ok: true, saxla: true };
          };
          // Qalıq nişanın yerini orijinal kadrda bərpa üçün yadda saxla.
          const ortYad = gx => {
            if (env.SAHIB_ORT === "0" || !/^yad örtük qalıb/.test(gx?.gecmir || "") || !gx.yad?.length) return null;
            const ham = gx.yad.map(y => { try { return y.qutu || VO.menbeQutu(y.box, planOf(y.t)); } catch { return null; } });
            const qs = ham.filter(Boolean), yadQ = gx.yad.filter((y, i) => ham[i]);
            if (!qs.length) return { redd: "yazıların yeri bilinmir (qutu yoxdur)" };
            gx = { ...gx, yad: yadQ };
            const ek = qs.map((q, i) => ({ ...q, tip: yadQ[i].tip || "yazi", yazi: String(yadQ[i].metn || "").slice(0, 60) })), sl = VO.qerar([...r.sil, ...ek], r.uzler ?? [], { uzOrt });
            if (sl.redd) return { redd: sl.redd };
            r.sil = sl.sil; j.ortuk = { ...j.ortuk, sil: sl.sil, ortuldu: ek.map(q => q.yazi) }; fs.writeFileSync(xf, JSON.stringify(j, null, 1));
            return { ek };
          };
          let g = suzSaxla(plan ? await onFn(file, plan, olcu.dur, { env, log, tam, planOf, transkript }) : { gecmir: "plan qurulmadı — yoxlanmadı" });
          // Örtmək və ya kəsmək (koordinator, 2026-12-01; sahib: yad yazı «ört və ya sil»): statik yazı silinəcəklərə əlavə olunur, keçici
          // kart klipdən kəsilib çıxarılır (video-ortuk.cjs duzelt), sonra yoxlama bir də. Alınmasa klip əvvəlki kimi götürülmür.
          // Tapmanın keçici örtükləri (video-ortuk.cjs tap kecici — yalnız 1–2 kadrda) də buradan kəsilir.
          const kecYad = (r.kecici || []).filter(VO.loqodur).map(b => ({ tip:b.tip, metn: b.yazi || b.tip, t: b.t, qutu: { x0: b.x0, y0: b.y0, x1: b.x1, y1: b.y1 } }));
          const yadlar = [...(!g.ok && /^yad örtük qalıb/.test(g.gecmir || "") && g.yad?.length ? g.yad : []), ...kecYad];
          let duzeldi = false;
          if (yadlar.length && env.VIDEO_DUZELT !== "0") {
            const planAt = t => { try { return planOf(t); } catch { return plan; } };
            const d = await duzeltFn({ file, dur: olcu.dur, yad: yadlar, sil: r.sil, uzler: r.uzler || [], planAt, env, log, uzOrt });
            let araliq = null, kesik = "";
            if (!d.redd && d.kes.length && j.ortuk.danisiq?.length) d.redd = "danışıq altyazısı olan klipdə vaxt aralığı kəsilmir";
            if (!d.redd && d.kes.length) {
              let ks;
              try { ks = kesSerhedFn(file, olcu.dur, d.kes, Array.isArray(j.ses_qrup?.sozler) ? j.ses_qrup.sozler : null); }
              catch (e) { ks = { redd: `səs oxunmadı (${String(e?.message || e).slice(0, 80)})` }; }
              if (ks.redd) d.redd = ks.redd;
              else {
                let audio = true;
                try { audio = Boolean(VX.probe(file).acodec); } catch {}
                kesik = `${file}.kesik.mp4`;
                const kf = kesFn(file, kesik, ks.araliq, olcu.dur, { hasAudio: audio });
                if (kf.ok) araliq = ks.araliq; else d.redd = `kəsim alınmadı (${kf.xeta})`;
              }
            }
            if (d.redd) log(`video: yad örtük — örtmək/kəsmək alınmadı: ${d.redd}`);
            else {
              const f2 = araliq ? kesik : file, dur2 = Math.round((olcu.dur - (araliq || []).reduce((s, k) => s + k.son - k.bas, 0)) * 100) / 100;
              const p2 = kadrPlan(f2, d.sil);
              const g2 = suzSaxla(await onFn(f2, p2, dur2, { env, log, tam, transkript, planOf: t => kadrPlan(f2, d.sil, t) }));
              // Sahibin linki (sahib, 2026-12-08: «örtmək rədd etməkdən yaxşıdır»): qalan yad yazı bizim bulanıq yamaq/panel ilə örtülüb
              // (d.sil) — təkrar yoxlama keçməsə də klip rədd edilmir (üzün üstündə örtülə bilməyən yazı duzelt-də artıq rədd olunub).
              if (!g2.ok && /^yad örtük qalıb/.test(g2.gecmir || "")) {
                // Bütün kliplər (sahib, 2026-12-08): təkrar yoxlamanın gördüyü qalan yazıların qutusu bilinənlər də örtülür (ortYad → r.sil);
                // örtülən siyahı d.sil-ə birləşdirilir ki, aşağıda j.ortuk.sil = d.sil onu itirməsin. Heç bir qutu örtülə bilmirsə (üzün üstündə,
                // qutu yoxdur) — əvvəlki kimi: yalnız örtülmüş yazı (d.sil) varsa rədd edilmir.
                const evvelSil = r.sil, oy = g2.yad?.length ? ortYad(g2) : null;
                if (oy?.ek) {
                  d.sil = [...d.sil, ...oy.ek.filter(q => !d.sil.includes(q))]; r.sil = evvelSil;
                  log(`video: yad örtük — təkrar yoxlama qalan yazı görür (${oy.ek.map(q => `«${q.yazi}»`).join(", ")}) — rədd edilmir, bulanıq yamaq/panel ilə örtülür (${d.izah})`);
                  g2.ok = true; g2.ortuldu = true;
                } else if (d.sil.length) {
                  log(`video: yad örtük — təkrar yoxlama qalan yazı görür (${g2.gecmir.slice(0, 160)}) — rədd edilmir, örtülmüş yazılar qalır (${d.izah})${oy?.redd ? ` (əlavə örtük: ${oy.redd})` : ""}`);
                  g2.ok = true; g2.ortuldu = true;
                }
              }
              if (g2.ok) {
                const kesilen = araliq ? araliq.map(k => `${k.bas.toFixed(1)}–${k.son.toFixed(1)} s`).join(", ") : "";
                log(`video: yad örtük — ${d.izah}${kesilen ? `; klipdən kəsildi: ${kesilen} (səs fasiləsində)` : ""}; təkrar yoxlama keçdi`);
                if (araliq) {
                  fs.renameSync(f2, file);
                  const xt = VO.vaxtXeritesi(araliq), sq = j.ses_qrup;
                  if (Array.isArray(sq?.sozler)) sq.sozler = sq.sozler.map(w => { const a = xt(w[0]), b = xt(w[1]); return a == null || b == null ? null : [a, b, ...w.slice(2)]; }).filter(Boolean);
                  if (sq && Number(sq.dur) > 0) sq.dur = dur2;
                  if (Array.isArray(j.tercume?.seqmentler)) j.tercume.seqmentler = j.tercume.seqmentler.map(s => { const b = xt(Number(s.b)), e = xt(Number(s.s)); return b == null || e == null ? null : { ...s, b, s: e }; }).filter(Boolean);
                  j.kesilen = araliq.map(k => ({ bas: k.bas, son: k.son }));
                }
                j.ortuk = { ...j.ortuk, sil: d.sil, duzelis: d.izah, ...(g2.ortuldu ? { ortuldu: [d.izah.slice(0, 120)] } : {}) };
                fs.writeFileSync(xf, JSON.stringify(j, null, 1));
                g = g2; duzeldi = true;
              } else {
                log(`video: yad örtük — ${d.izah}; təkrar yoxlama keçmədi: ${g2.gecmir}`);
                if (araliq) fs.rmSync(f2, { force: true });
              }
            }
          }
          // Keçici örtük kəsilmədisə əvvəlki qayda: qutusu klip boyu təmizlənir və yoxlama bir də (kart qalmasın).
          if (kecYad.length && !duzeldi) {
            const k = VO.qerar([...r.qutular, ...r.kecici.filter(VO.loqodur)], r.uzler || [], { uzOrt });
            if (k.redd) g = { gecmir: `yad örtük qalıb: keçici örtük kəsilmədi, klip boyu təmizlənə də bilmir — ${k.redd}` };
            else {
              r.sil = k.sil; j.ortuk = { ...j.ortuk, sil: k.sil }; fs.writeFileSync(xf, JSON.stringify(j, null, 1));
              log(`video: yad örtük — keçici örtük (${kecYad.map(y => `«${y.metn.slice(0, 30)}» ${y.t} s`).join(", ")}) kəsilmədi: klip boyu təmizlənir`);
              try { plan = kadrPlan(file, r.sil); } catch {}
              g = suzSaxla(plan ? await onFn(file, plan, olcu.dur, { env, log, tam, planOf, transkript }) : { gecmir: "plan qurulmadı — yoxlanmadı" });
              // Sahibin linki: qalan yazı qutuları da örtülür (ortYad), yoxlama bir də; keçməsə də klip rədd edilmir (üz qaydası yuxarıda).
              if (!g.ok && /^yad örtük qalıb/.test(g.gecmir || "")) {
                const oy = ortYad(g);
                if (oy?.ek) {
                  log(`video: yad örtük — sahibin linki: qalan yad yazı (${oy.ek.map(q => `«${q.yazi}»`).join(", ")}) rədd edilmir, bulanıq yamaq/panel ilə örtülür`);
                  try { plan = kadrPlan(file, r.sil); } catch {}
                  g = { ok: true, ortuldu: true };
                } else log(`video: yad örtük — sahibin linki: qalan yazı örtülə bilmədi (${oy?.redd || "qutu bilinmir"}) — rədd qalır`);
              }
            }
          }
          const ne = r.sil.length ? "təmizlənmiş kadr" : "kadr";
          if (g.ok) {
            log(`video: yad örtük — montajdan əvvəl yoxlandı: ${ne}larda yad örtük yoxdur`);
            // Təcili: heç bir örtük/yamaq/kəsik yoxdur — son qapı bu nəticəni təkrar Gemini sorğusu etmədən istifadə edir (video-ortuk.cjs yoxla).
            if (x.tecili && !g.ortuldu && !(r.sil || []).length && !(r.kecici || []).length && !j.ortuk.danisiq?.length) {
              try { const xf = path.join(args.dir, "xeber.json"), j = JSON.parse(fs.readFileSync(xf, "utf8")); fs.writeFileSync(xf, JSON.stringify({ ...j, ortukTemiz: 1 }, null, 1)); }
              catch (e) { log(`::warning::video: ortukTemiz işarəsi yazılmadı (${String(e?.message || e).slice(0, 120)}) — son qapı tam yoxlayacaq`); }
            }
          }
          else if (/^yad örtük qalıb/.test(g.gecmir || "") && g.yad?.length && env.SAHIB_ORT !== "0") {
            const oy = ortYad(g);
            if (oy?.ek) log(`video: yad örtük — sahibin linki: qalan yad yazı (${oy.ek.map(q => `«${q.yazi}»`).join(", ")}) rədd edilmir, bulanıq yamaq/panel ilə örtülür`);
            else redd = `montajdan əvvəl: ${ne}da ${g.gecmir}${oy?.redd ? ` (örtülə bilmir: ${oy.redd})` : ""}`;
          }
          else if (/^yad örtük qalıb/.test(g.gecmir || "")) redd = `montajdan əvvəl: ${ne}da ${g.gecmir}`;
          else log(`video: yad örtük — montajdan əvvəl yoxlanmadı (${g.gecmir}); son qapı yoxlayacaq`);
        }
        if (!redd) return x;
      }
    }
    if (!redd) return x;
    if (ortukRedd) izYaz(file, redd, { env: x.sahib ? { ...env, VIDEO_IZ: "0" } : env });
    if (ortukRedd && x.tur === "kanal") args.evez.n++;
    log(`video: ${trk?.redd || usq ? "namizəd" : "klip"} götürülmür (${redd}) — ${x.title}; növbəti namizəd`);
    secimiQaytar(args.state, snap, x);
    args.state.skip[x.id] = Math.floor(args.now / 1000);
    if (x.tur === "kino") (args.state.kx ||= {})[x.id] = Math.floor(args.now / 1000);
    if (x.tur === "hesab") VHS.ortukReddi(args.state, x, args.now);
    // Sahibin növbəsi: səbəb jurnala, Türkiyə payı cəhd sayılmır (sabah).
    if ((x.sahibId || x.sahib) && env.VIDEO_PAYLAS !== "0") sahibXeta(args.state, x.sahibId || x.sahib, redd, args.now, log, { env, fetch: args.fetch, tr: Boolean(trk?.redd) && !trk.sira, sira: Boolean(trk?.sira) });
    for (const f of ["xeber.json", x.menbeVideo?.file].filter(Boolean)) fs.rmSync(path.join(args.dir, f), { force: true });
    output("hazir", "0");
    // Əl ilə seçimdə başqa namizəd yoxdur: klipi təmizlənməyən paylaşım yenidən sınanmır, yerinə başqa video getmir.
    if (elKanal(env) || elX(env)) { log("video: əl ilə seçilən paylaşımın klipi götürülmədi — bu işdə video yoxdur"); return null; }
  }
  log("video: namizədlərin kliplərindən video olmadı (qısa və ya təmizlənmir), bu dövrədə video yoxdur");
  return null;
}

// Saytların YouTube videoları (data/video.json; köhnə hadisə yoxlamasının ilk görünməsi üçün) — oxunmasa boş.
let _saytVid = null;
function saytVideolari() {
  if (_saytVid) return _saytVid;
  try { _saytVid = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "..", "data", "video.json"), "utf8")).items || []; } catch { _saytVid = []; }
  return Array.isArray(_saytVid) ? _saytVid : (_saytVid = []);
}
// Əl ilə seçilən kanal paylaşımı: VIDEO_TUR=kanal və VIDEO_XEBER dolu (sec, ortukluSec).
const elKanal = (env = process.env) => String(env.VIDEO_TUR || "").trim() === "kanal" && String(env.VIDEO_XEBER || "").trim() !== "";
// Əl ilə seçilən X paylaşımı: VIDEO_TUR=x və VIDEO_XEBER dolu.
const elX = (env = process.env) => String(env.VIDEO_TUR || "").trim() === "x" && String(env.VIDEO_XEBER || "").trim() !== "";

function output(key, value) {
  if (process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT, `${key}=${value}\n`);
}

// sec: vaxtıdırsa xəbəri seçir. Paylaşma rejimində seçim dərhal «video» sayılır (_last): video alınmasa da eyni xəbər hər
// 30 dəqiqədə yenidən hazırlanmasın.
// arxiv: öz video arxivi (VA.kitabxana(): «video-arxiv» budağı, oxunmasa data/video-arxiv.json) — xəbərin yeri məlum olanda əvvəl oradan.
// kadr: mənbə videosunun kadr yoxlaması (video-menbe.cjs kadrYoxla; media qaydası) — testlər əvəz edir.
// Seçilən videonun mənbədəki yaşı — canlı ölçü üçün jurnala (təzəlik qaydası, social.cjs tezeOptions).
function yasSetri(x, now, env = process.env) {
  const at = Date.parse(x?.publishedAt || ""), tur = String(x?.tur || "xeber"), te = S.tezeOptions(env);
  if (!Number.isFinite(at) || ["hesab", "hava", "maraqli"].includes(tur)) return "";
  const hedd = DX_NOV.has(tur) ? te.dx : te.az;
  return `video: yaş — ${tur}${x.qaynar ? " (qaynar)" : ""}, mənbədə ${Math.round((now - at) / 60e3)} dəq əvvəl${te.on ? ` (hədd ${hedd} dəq)` : ""}`;
}
async function sec({ articles, env = process.env, now = Date.now(), state, fetch: f = globalThis.fetch, policy = () => false, cats = [], dir, log = console.log, app = null, arxiv = [], maraqli = VM.hazirla, dunya = VD.hazirla, xvideo = VD.xHazirla, menbe = MV.menbeVideo, xarici = policy, kanal = VK.hazirla, kadr = MV.kadrYoxla, sekil = VSK.sekiller, hesab = VHS.hazirla, kino = VKN.hazirla, dayan = null, evez = null, oxunmus = new Map() }) {
  // Yalnız bu seçim dövründə təcili və adi axtarış eyni kanal oxunuşunu bölüşür.
  const kanalHazirla = kanal;
  kanal = args => kanalHazirla({ ...args, oxunmus });
  const opt = options(env), post = env.VIDEO_PAYLAS !== "0";
  // İş axını seçimə VIDEO_ACAR=1/0 (açar var/yox) verir; açarın özü (FB_PAGE_TOKEN) yalnız Instagram kanal videoları üçündür (video-kanal.cjs).
  const hasKey = env.VIDEO_ACAR ? env.VIDEO_ACAR === "1" : networks(env).length > 0;
  if (post && !hasKey) { log("video: açar yoxdur (FB_PAGE_TOKEN) — heç nə hazırlanmır"); return null; }
  const only = String(env.VIDEO_XEBER || "").trim();
  // Hava videosu (VIDEO_TUR: avtomatik — vaxtıdırsa; hava — dərhal, önizləmə və əl ilə; xeber — yalnız xəbər). Alınmasa (Open-Meteo cavab
  // vermədi) bu pəncərədə xəbər videosu gedir, hava növbəti pəncərədə yenidən sınanır. Paylaşma rejimində gündə bir dəfə.
  const tur = String(env.VIDEO_TUR || "").trim();
  // Əl ilə seçilən kanal paylaşımı (VIDEO_TUR=kanal + VIDEO_XEBER=paylaşımın ünvanı və ya nömrəsi; koordinator, 2026-11-30): yalnız o
  // paylaşım, cədvəl blokları (fasilə, «işlənib», yaş, eyni mövzu) olmadan — qapıların hamısı ilə (video-kanal.cjs elIle). Lent yolu
  // (aşağıda, «qrupsuz və yoxlamasız») buna aid deyil: kanal paylaşımı heç vaxt o yolla getmir.
  if (elKanal(env)) {
    const x = await kanalSec({ now, state, env, fetch: f, policy, articles, tur, dir, log, post, hazirla: kanal, yalniz: only, evez });
    if (!x) log("video: əl ilə seçilən kanal paylaşımı hazırlanmadı (səbəb yuxarıda) — başqa video seçilmir");
    return x;
  }
  // Əl ilə seçilən X paylaşımı (VIDEO_TUR=x + VIDEO_XEBER; koordinator, 2026-12-01 — sahibin göstərdiyi TMZ videosu): yalnız o, yaş, baxış,
  // X həddi və fasilə olmadan — bütün qapılarla (mətn, kadr, yad örtük, son qapılar).
  // Kino (VIDEO_TUR=kino): yalnız kino klipi — önizləmə və əl ilə; vaxt və söndürmə yoxlanmır, bütün qapılar qalır.
  if (tur === "kino") {
    const x = await kinoSec({ now, state, env, fetch: f, policy: xarici, tur, dir, log, post, hazirla: kino });
    if (!x) log("video: kino klipi hazırlanmadı (səbəb yuxarıda) — başqa video seçilmir");
    return x;
  }
  if (elX(env)) {
    const x = await xSec({ now, state, env, fetch: f, policy: xarici, dir, log, post, hazirla: xvideo, yalniz: only });
    if (!x) log("video: əl ilə seçilən X paylaşımı hazırlanmadı (səbəb yuxarıda) — başqa video seçilmir");
    return x;
  }
  const esas = !only && post && env.VIDEO_XEBER_CANLI === "1" && ["", "avtomatik"].includes(tur);
  const gunPlan = env.GUNLUK_PLAN === "1" && esas ? require("./gunluk-plan.cjs") : null;
  const pay = gunPlan?.bolgu("instagram", state, now);
  if (pay) {
    const fb=gunPlan.bolgu("facebook",state,now);
    const lazim=[pay,fb].some(b=>b.xeber.qalan && b.n<b.p.max);
    if(lazim)pay.sira=["az",...pay.sira.filter(k=>k!=="az")];
    log("video: gündəlik xəbər (hava daxil) — Instagram "+pay.xeber.cem+"/10, Facebook "+fb.xeber.cem+"/10");
  }
  const genis = pay && zemanet(state, now, env);
  if (genis) {
    log("video: " + genis.izah);
    env = genis.env;
  }
  const yerVar = k => !pay || pay.sira.includes(k);
  if (pay) {
    log("video: Instagram gündəlik bölgü " + JSON.stringify(pay.say) + " / " + JSON.stringify(pay.yer) + ", sıra " + pay.sira.join(", "));
    if (!pay.sira.length) { log("video: hovuz — gündəlik pay dolub, sıra boşalmır: sahib, az, dunya, maraqli"); pay.sira = ["sahib", "az", "dunya", "maraqli"]; }
  }
  // Gündə bir yer yalnız 8ulduz-un öz proqnozuna ayrılıb.
  if (pay && app?.CITIES && dil().hava && !havaDue(state,now,havaOptions(env)) &&
      !(dayan && VB.blokSebebi({tur:"hava"},dayan,now)) && !require("./sahib-bot.cjs").oncelik(botHazir(state,now,env)||{},now) &&
      !due(state,now,{...opt,gapMin:0})) {
    const x=await havaSec({app,now,state,env,fetch:f,policy,dir,log,post,arxiv});
    if(x)return x;
  }
  // Botun növbəsi bütün rubrikalardan əvvəldir, ilkin pay bitsə də davam edir.
  if (pay && botHazir(state, now, env)) {
    const items = VD.sahibOxu(undefined, { env }).filter(it => it.bot);
    const sinanib = new Set();
    // Eyni videonu dövrədə ikinci dəfə sınama. Uğursuzluqda növbəti uyğun linkə keç.
    for (let i = 0; i < 3 && i < items.length; i++) {
      const novbe = (s,t,o) => {
        const n = VD.sahibNovbe(s,t,{ ...o, items: items.filter(it => !sinanib.has(it.id)) });
        if (n.item) sinanib.add(n.item.id);
        return n;
      };
      const x = await sahibSec({ now, state, env, fetch: f, policy: xarici, dir, log, post, hazirla: xvideo,
        articles, kanalHazirla: kanal, kanalPolicy: policy, novbe });
      if (x) return x;
      if (sinanib.size <= i) break;
    }
  }
  // Təcili xəbər (video-tecili.cjs; sahib, 2026-12-09: «ilk çıxandan 1-5 dəqiqədə»): sahibin növbəsindən, qaynar hadisədən, fasilədən və
  // düsturdan əvvəl. Gecə və 24 saatlıq hədd qalır (due, fasiləsiz); qapılar ortukluSec-də və montajda dəyişmir.
  if (yerVar("az") && !only && post && ["", "avtomatik"].includes(tur)) {
    const tx = await teciliSec({ articles, env, now, state, f, policy, cats, dir, log, arxiv, opt, post, menbe, kadr, sekil, kanal, tur, evez });
    if (tx) return tx;
  }
  // Qaynar hadisə: fasilə və mənbə həddi gözlənmir (qaynarlar, qaynarDue). Mənbənin öz faylı yoxdursa (yalnız real kadr) hadisə
  // QAYNAR_TEKRAR_DEQ dəqiqə yenidən sınanmır (state.qy), adi seçim davam edir.
  const qo = qaynarOptions(env);
  if (yerVar("az") && !only && post && qo.on && ["", "avtomatik", "xeber"].includes(tur) && env.MENBE_VIDEO !== "0") {
    // Saatda ən çox 4 (dustur): saat doludursa qaynar hadisə də gələn saatın ilk yerini gözləyir.
    const qD = dustur(state, now, env), dolu = qD?.dolu ? qD.izah : "";
    const hot = qaynarlar(articles, now, state, opt, qo), why = hot.length ? qaynarDue(state, now, opt, qo) || dolu : "";
    if (hot.length && why) log(`video: qaynar hadisə var, amma ${why} — ${hot[0].title}`);
    if (hot.length && !why) {
      const h = hot[0];
      log(`video: QAYNAR hadisə — ${h.say} mənbə, ${qo.n} sayt ${qo.deq} dəqiqə ərzində (ilk xəbər ${bakuHHMM(h.ilk)}, siqnal ${bakuHHMM(h.siqnal)} Bakı) — fasilə və mənbə həddi ötürülür: ${h.title}`);
      const info = new Map(hot.flatMap(x => x.ids.map(id => [id, { ilk: new Date(x.ilk).toISOString(), siqnal: new Date(x.siqnal).toISOString(), say: x.say }])));
      const r = await xeberSec({ articles, env, now, state, f, policy, cats, dir, log, arxiv, only, opt, post, menbe, kadr, sekil, memo: new Map(), qaynar: info }, true);
      if (r.x) return r.x;
      const t = Math.floor(now / 1000);
      for (const x of hot) for (const id of x.ids) (state.qy ||= {})[id] = t;
      log("video: qaynar hadisədən video alınmadı (mənbənin öz faylı, kadr yoxlaması və ya mətn) — adi seçim");
    }
  }

  // Canlı avtomatik seçimdə əvvəl təzə xəbər. Əvvəlki rubrikanın fasiləsi xəbəri köhnəltməsin.
  // Gecə, gündəlik limit, platformanın məhdudiyyəti, saatın həddi və Gemini ehtiyatı qalır.
  const xArgs = { articles, env, now, state, f, policy, cats, dir, log, arxiv, only, opt, post, menbe, kadr, sekil, memo: new Map() };
  const yerli = async () => {
    if (env.MENBE_VIDEO !== "0") {
      const r = await xeberSec(xArgs, true);
      if (r.x || r.dur) return r;
    }
    const why = VK.due(state, now, VK.options(env), false);
    if (why) { log("video: " + why); return {}; }
    return { x: await kanalSec({ now, state, env, fetch: f, policy, articles, tur, dir, log, post, hazirla: kanal, evez }) };
  };
  const nerdiban = async (niye) => {
    const t0 = Date.now();
    log(`video: hovuz — ${niye}; nərdivan sahib → təcili → Azərbaycan → dünya/X/kanal`);
    const args = { now, state, env, fetch: f, policy: xarici, dir, log, post };
    const sahibItems = env.SAHIB_NOVBE === "0" ? [] : VD.sahibOxu(undefined, { env }).filter(it => !it.dayan);
    log(`video: hovuz sahib — ${sahibItems.length}`);
    if (sahibItems.length) {
      const novbe = (s, t, o) => VD.sahibNovbe(s, t, { ...o, items: sahibItems, trSira: "" });
      const x = await sahibSec({ ...args, hazirla: xvideo, articles, kanalHazirla: kanal, kanalPolicy: policy, novbe });
      if (x) return x;
    }
    log(`video: hovuz təcili — ${articles?.length || 0} xəbər`);
    if (post && !only) {
      const tx = await teciliSec({ articles, env, now, state, f, policy, cats, dir, log, arxiv, opt, post, menbe, kadr, sekil, kanal, tur, evez });
      if (tx) return tx;
    }
    log(`video: hovuz Azərbaycan — ${articles?.length || 0}`);
    if (env.MENBE_VIDEO !== "0") {
      const r = await xeberSec(xArgs, true);
      if (r?.x) return r.x;
      const q = await xeberSec(xArgs, false);
      if (q?.x) return q.x;
    }
    log("video: hovuz dünya/X/kanal");
    if (dil().dunya) {
      const dx = await dunyaSec({ ...args, cats, hazirla: dunya });
      if (dx) return dx;
    }
    if (Object.keys(dil().x?.movzular || {}).length) {
      const xx = await xSec({ ...args, hazirla: xvideo });
      if (xx) return xx;
    }
    const kx = await kanalSec({ now, state, env, fetch: f, policy, articles, tur: "kanal", dir, log, post, hazirla: kanal, evez });
    if (kx) return kx;
    log(`video: hovuz — ${Date.now() - t0} ms, lent axtarıldı, qapılardan keçən namizəd hazırlığa verilmədi`);
    return null;
  };
  if (esas) {
    const why = due(state, now, { ...opt, gapMin: 0 }) || dustur(state, now, env)?.dolu;
    if (why) log("video: hovuz — " + (why === true ? "saatın həddi dolub" : why) + "; pay və fasilə yalnız sıradır, namizəd axtarışı davam edir");
    if (!kvotaTemp(now, env)?.az) {
      // Sahibin təcili videosu adi rubrikalardan əvvəl yoxlanır. Qaynar hadisə və ümumi limitlər qüvvədədir.
      if (!pay && env.SAHIB_NOVBE !== "0" && env.SAHIB_FASILE !== "0" && env.SAHIB_BOT_FAYL) {
        const { oncelik } = require("./sahib-bot.cjs");
        const items = VD.sahibOxu(undefined, { env });
        if (items.some(it => oncelik(it, now))) {
          const novbe = (s,t,opt) => {
            const n = VD.sahibNovbe(s,t,{ ...opt, items });
            return n.item && oncelik(n.item, t) ? n : { item: null };
          };
          const sx = await sahibSec({ now, state, env, fetch: f, policy: xarici, dir, log, post, hazirla: xvideo, articles, kanalHazirla: kanal, kanalPolicy: policy, novbe });
          if (sx) { log("video: sahibin təcili tapşırığı seçildi"); return sx; }
        }
      }
      // Əsas xəbər, dünya və maraqlı videolar üçün eyni gündəlik sıra.
      // Növbədəki rubrikada uyğun namizəd yoxdursa yalnız boş payı olan rubrikaya keç.
      if (pay) {
        const tp = kvotaTemp(now, env);
        const args = { now, state, env, fetch: f, policy: xarici, dir, log, post };
        log("video: hovuz gündəlik sıra — " + pay.sira.length + " pillə (" + pay.sira.join(", ") + ")");
        for (const k of pay.sira) {
          if (k === "az") {
            const r = await yerli();
            if (r.x) return r.x;
            if (r.dur) continue;
            const q = await xeberSec(xArgs, false);
            if (q.x) return q.x;
            if (q.dur) continue;
          } else if (k === "sahib") {
            if (env.SAHIB_NOVBE === "0" || env.SAHIB_FASILE === "0") continue;
            const novbe = (s,t,o) => VD.sahibNovbe(s,t,{ ...o, items: VD.sahibOxu(undefined, { env }).filter(it => !it.bot) });
            const x = await sahibSec({ ...args, hazirla: xvideo, articles, kanalHazirla: kanal, kanalPolicy: policy, novbe });
            if (x) return x;
          } else if (!due(state, now, opt)) {
            if (k === "dunya") {
              if (tp?.dx || !dil().dunya || VD.due(state, now, VD.options(env))) continue;
              const x = await dunyaSec({ ...args, cats, hazirla: dunya });
              if (x) return x;
            } else {
              if (VKN.options(env).on && !VKN.due(state, now, VKN.options(env))) {
                const x = await kinoSec({ ...args, tur, hazirla: kino });
                if (x) return x;
              }
              if (!tp?.dx && Object.keys(dil().x?.movzular || {}).length && !VD.xDue(state, now, VD.xOptions(env))) {
                const x = await xSec({ ...args, hazirla: xvideo });
                if (x) return x;
              }
              if (!tp?.hesab) {
                const x = await hesabSec({ ...args, tur, hazirla: hesab });
                if (x) return x;
              }
              if (!maraqliDue(state, now, maraqliOptions(env), true)) {
                const x = await maraqliSec({ ...args, policy, hazirla: maraqli });
                if (x) return x;
              }
            }
          }
        }
        log("video: hovuz — gündəlik sıra boş qaldı, geniş nərdivan");
        return await nerdiban("gündəlik sıra");
      }
      const r = await yerli();
      if (r.x || r.dur) return r.x || null;
      const q = await xeberSec(xArgs, false);
      if (q.x || q.dur) return q.x || null;
    }
    if (pay) return await nerdiban("pay dolandan sonra");
    log("video: uyğun əsas xəbər yoxdur — qalan yer digər rubrikalar üçündür");
  }
  // Hava videosunun mətnləri (video-hava.cjs: şəhər adlarının şəkilçiləri, külək, xəbərdarlıq) azərbaycancadır: yalnız profildə hava: true.
  if (!only && tur !== "xeber" && app?.CITIES && dil().hava) {
    const why = (post && dayan ? VB.blokSebebi({ tur: "hava" }, dayan, now) : "")
      || (tur === "hava" ? (post && state.hava?.[bakuClock(now).day] ? "bu günün hava videosu artıq paylaşılıb (önizləmə üçün «Paylaş»-ı söndürün)" : "")
      : havaDue(state, now, havaOptions(env)));
    if (!why) {
      const x = await havaSec({ app, now, state, env, fetch: f, policy, dir, log, post, arxiv });
      if (x || tur === "hava") return x;
    } else {
      log(`video: ${why}`);
      if (tur === "hava") return null;
    }
  }
  // Canlı seçimdə sahibin növbəsi yalnız xəbər tapılmayanda yoxlanır.
  if (!only && ["", "avtomatik"].includes(tur) && env.SAHIB_NOVBE !== "0" && env.SAHIB_FASILE !== "0" && !kvotaTemp(now, env)?.az && !dustur(state, now, env)?.dolu) {
    const dw = post ? due(state, now, opt) : "";
    if (!dw || /^son video /.test(dw)) {
      const sx = await sahibSec({ now, state, env, fetch: f, policy: xarici, dir, log, post, hazirla: xvideo, articles, kanalHazirla: kanal, kanalPolicy: policy });
      if (sx) { log(`video: sahibin növbəsi — namizəd axtarışından əvvəl seçildi${dw ? " (fasilə gözlənilmədi)" : ""}`); return sx; }
    }
  }
  if (!only && post) {   // yalnız hazırlama (önizləmə) fasilə gözləmir
    const why = due(state, now, opt);
    if (why) {
      log(`video: ${why}`);
      // Təzə Azərbaycan hadisəsi fasiləni gözləmir (teziKecid): yalnız mənbədə TEZE_KECID_DEQ-dən təzə namizəd (təzəlik həddi daralır).
      if (esas) return await nerdiban("fasilə");
      const tk = ["", "avtomatik"].includes(tur) ? teziKecid(state, now, env, opt) : "əl ilə";
      // Bakı səhərinin ehtiyatı (kvotaTemp az): fasiləni keçən təzə hadisə də Gemini işlədir — ehtiyata toxunmur.
      if (!tk && kvotaTemp(now, env)?.az) { log("video: Bakı səhərinin Gemini ehtiyatına çatılıb — fasiləni keçən təzə hadisə də gözləyir"); return null; }
      if (!tk) {
        const deq = num(env.TEZE_KECID_DEQ, 10), env2 = { ...env, AZ_YAS_DEQ: String(Math.min(deq, S.tezeOptions(env).az || deq)) };
        const a2 = { articles, env: env2, now, state, f, policy, cats, dir, log, arxiv, only, opt, post, menbe, kadr, sekil, memo: new Map() };
        if (env.MENBE_VIDEO !== "0") { const r = await xeberSec(a2, true); if (r.x) { log(`video: fasilə keçildi — mənbədə ${deq} dəqiqədən təzə hadisə`); return r.x; } }
        if (!VK.due(state, now, VK.options(env2), false)) {
          const x = await kanalSec({ now, state, env: env2, fetch: f, policy, articles, tur, dir, log, post, hazirla: kanal, evez });
          if (x) { log(`video: fasilə keçildi — mənbədə ${deq} dəqiqədən təzə kanal paylaşımı`); return x; }
        }
      }
      return null;
    }
  }
  // Öz görüntülü yerli xəbər (sahib, 2026-11-27, «A»): mənbə səhifəsində hadisənin öz video faylı olan xəbər X və dünya videosundan
  // əvvəl gedir (2 mənbə bəs edir, pick kadr). Onların gündəlik həddi və arası dəyişmir: pəncərəni növbəti dəfəyə saxlayırlar.
  // memo: bu dövrədə yoxlanan mənbə səhifələri (adi seçimdə bir də oxunmur).
  // Saatın zəmanəti (zemanet): saat hədəfdən geridədirsə bu dövrənin namizəd axtarışı genişlənmiş həddlərlə gedir (qapılar eynidir).
  const Z = !esas && !only && post && ["", "avtomatik"].includes(tur) ? zemanet(state, now, env) : null;
  if (Z) { log(`video: ${Z.izah}`); env = Z.env; }
  xArgs.env = env;
  // Gündəlik düstur: avtomatik seçimdə növlərin sırası saatın bölgüsünə görədir (dustur). Əl ilə növ və xəbər — aşağıdakı əvvəlki yol.
  const D = !only && ["", "avtomatik"].includes(tur) ? dustur(state, now, env) : null;
  if (D) {
    const { b, d } = D, xVarD = Object.keys(dil().x?.movzular || {}).length > 0;
    log(`video: düstur — bu saat Instagram-a ${b.cem} video gedib (Azərbaycan ${b.az}, dünya/X ${b.dx}, hesab ${b.hesab}${b.qaynar ? `; qaynar ${b.qaynar} — Azərbaycan payında, dünya/X-in yerini alır` : ""}); ${D.izah}`);
    const dolu = Boolean(D.dolu);
    // Kvota tempi (kvotaTemp): pay aşılıb — dünya/X (sahibin növbəsi xaric), çox aşılıbsa hesab da gözləyir.
    const tp = kvotaTemp(now, env);
    if (tp?.az) log(`video: ${tp.izah} — Bakı səhərinin ehtiyatına çatılıb: Gemini-li yeni video (Azərbaycan hadisəsi, dünya/X, hesab) Bakı gecəyarısınadək gözləyir; qaynar hadisə gedir`);
    else if (tp?.dx) log(`video: ${tp.izah} — temp aşılıb: dünya/X${tp.hesab ? " və hesab videosu" : ""} gözləyir, Azərbaycan hadisəsi gedir`);
    // Kanal klipi örtüyə görə atılıbsa (evez.n — erkən və ya qapıda; koordinator, 2026-12-06, C2): bu dövrədə yalnız Azərbaycan namizədi
    // (sayt xəbəri, kanal) sınanır — yer X-ə, dünyaya, hesaba düşmür; boş qalsa növbəti dövrə düsturun öz qaydası ilə seçir.
    const azYalniz = () => Boolean(evez?.n);
    let azYazildi = false;
    const azSetri = () => { if (!azYazildi) log(`video: kanal klipi örtüyə görə atıldı (${evez.n}) — bu dövrədə yalnız Azərbaycan namizədi sınanır`); azYazildi = true; };
    for (const nov of D.sira) {
      if (nov === "az" && (esas || tp?.az)) continue;
      if (nov !== "az" && azYalniz()) { azSetri(); continue; }
      if (nov === "az") {
        const r = await yerli();
        if (r.x || r.dur) return r.x || null;
      } else if (nov === "dx") {
        // Sahibin növbəsi (sahibSec) dünya/X yerinin birincisidir (payı dolsa da — saatın boş yeri): Azərbaycan hadisəsi ondan əvvəl yoxlanıb.
        if (!gunPlan) { const x = await sahibSec({ now, state, env, fetch: f, policy: xarici, dir, log, post, hazirla: xvideo, articles, kanalHazirla: kanal, kanalPolicy: policy }); if (x) return x; }
        // Kino (koordinator, 2026-12-06: sahib → Azərbaycan hadisəsi → kino → qalanı): vaxtıdırsa dünya/X-dən əvvəl.
        if (VKN.options(env).on) {
          const why = VKN.due(state, now, VKN.options(env));
          if (!why) { const x = await kinoSec({ now, state, env, fetch: f, policy: xarici, tur, dir, log, post, hazirla: kino }); if (x) return x; }
          else log(`video: ${why}`);
        }
        if (tp?.dx) continue;
        if (xVarD) {
          const why = VD.xDue(state, now, VD.xOptions(env));
          if (!why) { const x = await xSec({ now, state, env, fetch: f, policy: xarici, dir, log, post, hazirla: xvideo }); if (x) return x; }
          else log(`video: ${why}`);
        }
        if (dil().dunya) {
          const why = VD.due(state, now, VD.options(env));
          if (!why) { const x = await dunyaSec({ now, state, env, fetch: f, policy: xarici, cats, dir, log, post, hazirla: dunya }); if (x) return x; }
          else log(`video: ${why}`);
        }
      } else {
        if (tp?.hesab) continue;
        const x = await hesabSec({ now, state, env, fetch: f, policy: xarici, tur, dir, log, post, hazirla: hesab });
        if (x) return x;
      }
    }
    if (!dolu) {
      // Boş qalan yer: maraqlı rubrika (söndürülüb — yalnız MARAQLI_VIDEO=1 açır), xəbər (öz görüntüsü olmayan — real klip və ya xidmət
      // videosu), sonra X arasını gözləmədən (saat hədəfdən geridədir).
      const mwhy = azYalniz() ? "" : maraqliDue(state, now, maraqliOptions(env));
      if (azYalniz()) azSetri();
      else if (!mwhy) { const x = await maraqliSec({ now, state, env, fetch: f, policy, dir, log, post, hazirla: maraqli }); if (x) return x; }
      else log(`video: ${mwhy}`);
      if (!esas) {
        const r = tp?.az ? {} : await xeberSec(xArgs, false);
        if (r.x || r.dur) return r.x || null;
      }
      if (xVarD && !tp?.dx && !azYalniz()) {
        const xo = VD.xOptions(env);
        if (VD.xDue(state, now, xo) && !VD.xDue(state, now, { ...xo, gapMin: 0 })) {
          log(`video: pəncərə boşdur, bu saatda hədəfdən (${d.saatda}) az video gedib — X videosu arasını gözləmədən yoxlanır`);
          const x = await xSec({ now, state, env, fetch: f, policy: xarici, dir, log, post, hazirla: xvideo });
          if (x) return x;
        }
      }
    }
    log(dolu ? `video: saatın ${D.d.saatda} yeri dolub — bu saat video yoxdur, növbəti gələn saatda` : "video: uyğun xəbər yoxdur");
    if (!dolu && !azYalniz() && !maraqliDue(state, now, maraqliOptions(env), true)) return await maraqliSec({ now, state, env, fetch: f, policy, dir, log, post, hazirla: maraqli });
    return null;
  }
  if (!esas && !only && ["", "avtomatik", "xeber"].includes(tur) && env.MENBE_VIDEO !== "0") {
    const r = await xeberSec(xArgs, true);
    if (r.x || r.dur) return r.x || null;
  }
  // X videosu — «Çox baxılan» (video-dunya.cjs xHazirla; sahib, 2026-11-26): vaxtıdırsa əvvəl o; VIDEO_TUR=x — dərhal. Yalnız profildə
  // X mövzuları (x.movzular) olan dildə: izahlar (reels.json «c») azərbaycancadır.
  const xVar = Object.keys(dil().x?.movzular || {}).length > 0;
  if (!only && ["", "avtomatik", "x"].includes(tur) && xVar) {
    const xo = VD.xOptions(env), why = tur === "x" ? (xo.on ? "" : "X videosu söndürülüb (X_VIDEO=0)") : VD.xDue(state, now, xo);
    if (!why) { const x = await xSec({ now, state, env, fetch: f, policy: xarici, dir, log, post, hazirla: xvideo }); if (x || tur === "x") return x; }
    else { log(`video: ${why}`); if (tur === "x") return null; }
  } else if (tur === "x") { log("video: X videosu bu dildə yoxdur"); return null; }
  // Kanal videosu (video-kanal.cjs; sahib, 2026-11-27): siyahıdakı saytların Telegram kanalı və Instagram hesabı — vaxtı çatan platforma
  // varsa əvvəl o (alınmasa dünya, maraqlı və ya xəbər); VIDEO_TUR=kanal — dərhal. Söndürmək: TELEGRAM_VIDEO=0, INSTAGRAM_VIDEO=0.
  if (!esas && !only && ["", "avtomatik", "kanal"].includes(tur)) {
    const why = VK.due(state, now, VK.options(env), tur === "kanal");
    if (!why) { const x = await kanalSec({ now, state, env, fetch: f, policy, articles, tur, dir, log, post, hazirla: kanal, evez }); if (x || tur === "kanal") return x; }
    else { log(`video: ${why}`); if (tur === "kanal") return null; }
  }
  // Dünya videosu (video-dunya.cjs; sahib, 2026-11-26): vaxtıdırsa əvvəl o (alınmasa maraqlı və ya xəbər); VIDEO_TUR=dunya — dərhal.
  // Mətnləri azərbaycancadır (Gemini tərcüməsi): yalnız profildə dunya: true olan dildə.
  if (!only && tur !== "xeber" && tur !== "maraqli" && tur !== "x" && tur !== "kanal" && tur !== "hesab" && dil().dunya) {
    const dq = VD.options(env), why = tur === "dunya" ? (dq.on ? "" : "dünya videosu söndürülüb (DUNYA_VIDEO=0)") : VD.due(state, now, dq);
    if (!why) { const x = await dunyaSec({ now, state, env, fetch: f, policy: xarici, cats, dir, log, post, hazirla: dunya }); if (x || tur === "dunya") return x; }
    else { log(`video: ${why}`); if (tur === "dunya") return null; }
  } else if (tur === "dunya") { log("video: dünya videosu bu dildə yoxdur"); return null; }
  // Maraqlı video: vaxtıdırsa əvvəl o (alınmasa xəbər); VIDEO_TUR=maraqli — dərhal (önizləmə və əl ilə).
  const mo = maraqliOptions(env), mArgs = { now, state, env, fetch: f, policy, dir, log, post, hazirla: maraqli };
  if (!only && tur !== "xeber" && tur !== "x" && tur !== "dunya" && tur !== "kanal" && tur !== "hesab") {
    // Söndürülmüş rubrika (2026-11-26): əl ilə yalnız önizləmə (paylas=false) — sınaq yolu qalır, paylaşım yolu bağlıdır.
    const why = tur === "maraqli" ? (mo.on || !post ? "" : `${MARAQLI_SONDU} — yalnız önizləmə (paylas=false)`) : maraqliDue(state, now, mo);
    if (!why) { const x = await maraqliSec(mArgs); if (x || tur === "maraqli") return x; }
    else { log(`video: ${why}`); if (tur === "maraqli") return null; }
  }
  if (!esas && tur !== "hesab") {
    const r = await xeberSec(xArgs, false);
    if (r.x || r.dur) return r.x || null;
  }
  // Hesab videosu (video-hesab.cjs; sahib, 2026-11-29: «istənilən hesabdan götürək»): öz xəbər videolarımızdan sonra — pəncərədə uyğun
  // xəbər yoxdursa; gündə HESAB_GUNDE (32), ara HESAB_ARA_MIN (30) — Instagram-da bu saat hədəfdən (3) az video gedibsə ara gözlənmir:
  // boş pəncərəni doldurur (video-hesab.cjs due, saatdaSay). VIDEO_TUR=hesab — dərhal. Söndürmək: HESAB_VIDEO=0.
  if (!only && ["", "avtomatik", "hesab"].includes(tur)) {
    const x = await hesabSec({ now, state, env, fetch: f, policy: xarici, tur, dir, log, post, hazirla: hesab });
    if (x || tur === "hesab") return x;
  }
  // Pəncərə yenə boşdur və saat hədəfdən geridədir (koordinator, 2026-11-29: «X arasını hədəfə uyğun açın»): X videosu yuxarıda yalnız
  // arasına görə ötürülmüşdüsə (gündəlik hədd dolmayıb), indi arasını gözləmədən bir də yoxlanır.
  if (!only && ["", "avtomatik"].includes(tur) && xVar) {
    const xo = VD.xOptions(env), ho = VHS.options(env);
    if (ho.hedef > 0 && VHS.saatdaSay(state, now) < ho.hedef && VD.xDue(state, now, xo) && !VD.xDue(state, now, { ...xo, gapMin: 0 })) {
      log(`video: pəncərə boşdur, bu saatda hədəfdən (${ho.hedef}) az video gedib — X videosu arasını gözləmədən yoxlanır`);
      const x = await xSec({ now, state, env, fetch: f, policy: xarici, dir, log, post, hazirla: xvideo });
      if (x) return x;
    }
  }
  log(only ? `video: ${only} lentdə yoxdur və ya izahı tapılmadı` : "video: uyğun xəbər yoxdur");
  // Uyğun xəbər yoxdur: pəncərə boş qalmasın — maraqlı video (öz fasiləsi gözlənmir, gündəlik həddə qədər).
  if (!only && tur !== "xeber" && !maraqliDue(state, now, mo, true)) return await maraqliSec(mArgs);
  return null;
}

// Sahib, 2026-11-22: «Xəbər uzun olsun biraz və videogörüntü olsun o xəbərə uyğun». Gemini mənbənin mətnindən 4–7 cümləlik
// diktor mətni yazır, Pixabay/Pexels-dən xəbərə uyğun klip gəlir (alınmasa tünd fon). video-ssenari.cjs.
// Xəbər kadrla göstərilmirsə və ya mətn yoxlamadan keçmirsə («uygun: false»), növbəti xəbər (ən çox SECIM_MAX).
// Yalnız əl ilə seçilən xəbərdə (VIDEO_XEBER) Gemini alınmasa mənbənin öz cümlələri gedir.
// Keyfiyyət həddi: görüntü mənbəyi varsa, KLIP_MIN-dən az uyğun klip tapılan xəbər ötürülür (yanlış və ya boş görüntülü video yox).
// kadr: yalnız öz görüntülü xəbər (pick kadr). Qaytarır: { x } — seçildi; { dur: true } — bu dövrədə video yoxdur (Gemini); {} — xəbər yoxdur.
// Mənbənin öz videosunun kadrları seçimin içində yoxlanır (kadrYoxla; media qaydası, sahib, 2026-11-27): qan, meyit, çılpaqlıq, azyaşlı
// zərərçəkənin üzü varsa xəbər ötürülür (növbəti namizəd); əl ilə seçilən xəbərdə (VIDEO_XEBER) isə yalnız mənbə videosu atılır.
async function xeberSec({ articles, env, now, state, f, policy, cats, dir, log, arxiv, only, opt, post, menbe, memo, kadr: kadrYoxla = MV.kadrYoxla, sekil = VSK.sekiller, qaynar = null }, kadr) {
  const footage = VS.goruntuVar(env, arxiv), real = realKadr(env, only);
  let got = null, sc = null, klip = [], mv = null;
  const sil = m => { if (m?.file) fs.rmSync(path.join(dir, m.file), { force: true }); };
  for (let i = 0; i < SECIM_MAX; i++) {
    const tpk = Date.now();
    got = await pick({ articles, state, now, opt, fetch: f, policy, log, only, kadr, menbe, env, dir, memo, qaynar });
    fazaYaz("namizəd seçimi (pick: səhifə, mənbə videosu, kadr yoxlaması)", tpk, got ? "namizəd var" : "namizəd yoxdur");
    if (!got) break;
    // Yalnız real kadr (sahib, 2026-11-29): mənbə videosu Gemini-dən əvvəl yoxlanır — yoxdursa xəbər ötürülür, ssenari yazılmır.
    const realBu = real && !xidmetXeberi(got.a);
    const tmv = Date.now();
    if (realBu && got.mv === undefined) got.mv = await menbe(got.a, got.page, { env, fetch: f, log, dir }).catch(e => { log(`mənbə videosu: alınmadı — ${String(e?.message || e).slice(0, 160)}`); return null; });
    if (realBu) fazaYaz("mənbə videosunun yüklənməsi", tmv, got.mv ? "var" : "yoxdur");
    if (realBu && !got.mv) {
      log(`video: ötürülür (${REAL_YOX}) — ${S.clean(got.a.title)}`);
      state.skip[got.a.id] = Math.floor(now / 1000);
      got = null;
      continue;
    }
    // Erkən, Gemini-siz rədd (koordinator, 2026-11-30: ≤ 7 sorğu/video; video-menbe.cjs erkenRedd): mənbə videosu əvvəl rədd edilmiş eyni
    // klipdirsə və ya qısadırsa ssenari yazılmır (montajdan əvvəlki qayda — ortukluSec — eynidir, yalnız tez işə düşür).
    const erken = realBu && got.mv?.file ? MV.erkenRedd(path.join(dir, got.mv.file), { env }) : "";
    if (erken) {
      log(`video: ötürülür (${erken}) — ${S.clean(got.a.title)}`);
      sil(got.mv);
      state.skip[got.a.id] = Math.floor(now / 1000);
      got = null;
      continue;
    }
    const bolme = cats.find(c => c.slug === got.a.category)?.label || "";
    // Tam tərcümə (sahib, 2026-12-01): mənbə klipində xarici danışıq varsa hissələri ssenari sorğusunda tərcümə olunur (video-yazi.cjs).
    let seqmentler = [], yaziDil = "";
    // Gemini ssenarisi whisper-dən əvvəl başlayır (async) — whisper (sinxron) gedərkən sorğu şəbəkədə gedir. Yalnız xarici danışıq
    // çıxsa (tərcümə hissələri lazımdır) erkən cavab atılır və ssenari hissələrlə yenidən yazılır.
    const ssArgs = { env, fetch: f, policy, log, fallback: got.text };
    const tss = Date.now();
    const erkenSs = env.TECILI_SSENARI_ERKEN !== "0" ? VS.ssenari({ ...got.a, bolme }, got.page, ssArgs).then(r => { fazaYaz("Gemini ssenari (sorğunun özü)", tss); return { r }; }, e => ({ e })) : null;
    const tw = Date.now();
    if (realBu && got.mv?.file && env.VIDEO_YAZI !== "0" && env.TERCUME_TAM !== "0") {
      const y = VY.yaz(path.join(dir, got.mv.file), { env, log });
      if (!VY.idmanVideo(got.a) && VY.xariciDanisiq(y, dil(), env)) { seqmentler = VY.seqmentler(y); yaziDil = y.dil; log(`video: mənbə klipində xarici danışıq (${y.dil}, ${y.soz} söz) — ${seqmentler.length} hissə tərcüməyə gedir`); }
    }
    fazaYaz("whisper", tw);
    const ts = Date.now();
    if (erkenSs && !seqmentler.length) { const q = await erkenSs; if (q.e) throw q.e; sc = q.r; }
    else sc = await VS.ssenari({ ...got.a, bolme }, got.page, { ...ssArgs, seqmentler, yaziDil, ...(seqmentler.length ? { fayl: path.join(dir, got.mv.file) } : {}) });
    fazaYaz("Gemini ssenari (whisper-dən sonra gözləmə)", ts, erkenSs && !seqmentler.length ? "erkən sorğu" : "");
    // Gemini işləmir (gündəlik limit və s.): mənbənin cümlələri və ümumi kadrla video olmur — növbəti dövrədə yenidən.
    if (!only && !sc) { sil(got.mv); log("video: Gemini mətni yoxdur — bu dövrədə video hazırlanmır, növbəti dövrədə yenidən"); return { dur: true }; }
    if (only || sc.uygun !== false) {
      fs.mkdirSync(dir, { recursive: true });
      // Son 3 günün videolarında işlənmiş kliplər yenidən götürülmür (state.klip, «Pixabay:123»): eyni kadr hər gün görünməsin.
      // Mənbənin öz videosu (video-menbe.cjs): varsa videonun görüntüsü odur. Bank klipləri ehtiyatdır — fayl montajda oxunmasa onlarla.
      // Seçimdə yoxlanıbsa (got.mv: fayl və ya null) səhifələr bir də oxunmur.
      mv = got.mv !== undefined ? got.mv : await menbe(got.a, got.page, { env, fetch: f, log, dir }).catch(e => { log(`mənbə videosu: alınmadı — ${String(e?.message || e).slice(0, 160)}`); return null; });
      // Futbol nəticəsi (sahib, 2026-11-29: «futbolda nəticə haqqında videolarda bütün qollar verilsin»): hadisənin bütün mənbələrindəki
      // real kliplərdən matçın bütün qolları (video-futbol.cjs); yığılmasa video hazırlanmır, başlıq klipə uyğunlaşdırılmır.
      const mac = mv && !only && env.FUTBOL_QOLLAR !== "0" ? VF.futbolNetice(got.a, sc?.text || got.text) : null;
      let futbolRedd = null;
      if (mac?.n > 0) {
        const q = await VF.qollar({ a: got.a, mac, page: got.page, mv, dir, env, fetch: f, log, menbe, articles });
        if (q.mv) mv = q.mv;
        else { sil(mv); mv = null; futbolRedd = q; (state.fq ||= {})[got.a.id] = { t: Math.floor(now / 1000), title: S.clean(got.a.title).slice(0, 120), hesab: mac.yazi, n: q.n, var: q.var, klip: q.klip }; }
      }
      // Başlıq, qısa başlıq və diktor mətni (tərcümə) də gedir: kadr sorğusu başlığın iddiasını və diktorun mövzusunu yoxlayır (sahib,
      // 2026-12-07 — metro/eskalator; video-qayda.cjs uygunHokmu). Kadra uyğunlaşdırılmış başlıq aşağıda (got.kb) x-ə yazılır.
      const yoxla = m => kadrYoxla({ title: got.a.title, ...(sc?.qisa ? { qisa: sc.qisa } : {}), ...(sc?.tercume ? { tercume: sc.tercume } : {}), esli: S.clean(got.text || ""), text: sc?.text || got.text, source: got.a.source, menbeVideo: m, futbol: Boolean(m?.futbol) }, { dir, env, fetch: f, log, policy })
        .catch(e => ({ gec: String(e?.message || e).slice(0, 160) }));
      const tk = Date.now();
      let k = mv ? await yoxla(mv) : {};
      if (mv) fazaYaz("kadr yoxlaması", tk);
      // Klip başlığın dediyini göstərmir: eyni hadisənin başqa mənbəsinin klipi (hadisə qrupu — alts); tapılmasa video yoxdur.
      if (k.uygunsuz && !only) {
        log(`mənbə videosu: ${mv.kredit} — ${k.dayan}; eyni hadisənin başqa mənbələrinə baxılır`);
        const diger = await menbe(got.a, got.page, { env, fetch: f, log, dir, hamisi: 4 }).catch(() => []);
        for (const m of (Array.isArray(diger) ? diger : []).filter(m => m?.url !== mv.url)) {
          const k2 = await yoxla(m);
          if (k2.dayan || k2.gec) { log(`mənbə videosu: ${m.kredit} — ${k2.dayan || `kadrlar yoxlanmadı (${k2.gec})`}`); fs.rmSync(path.join(dir, m.file), { force: true }); continue; }
          sil(mv); mv = m; k = k2;
          log(`mənbə videosu: başlığa uyğun klip — ${m.kredit}`);
          break;
        }
        for (const m of Array.isArray(diger) ? diger : []) if (m !== mv) fs.rmSync(path.join(dir, m.file), { force: true });
      }
      // Yoxlanmadı (ehtiyat zənciri də cavab vermədi): video getmir, namizəd 45 dəq gözləyir (MV.gecYaz) — cəhd sayılmır, atılmır.
      if (k.gec && !only) { sil(mv); MV.gecYaz(state, got.a.id, now, MV.GEC_DEQ, k.gec); log(`mənbə videosu: kadrlar yoxlanmadı (${k.gec}) — yoxlanmamış video getmir, namizəd ${MV.GEC_DEQ} dəq sonra yenidən — ${S.clean(got.a.title)}`); got = null; continue; }
      if (k.gec) { sil(mv); log(`mənbə videosu: kadrlar yoxlanmadı (${k.gec}) — əl ilə seçimdə də yoxlanmamış video getmir`); return { dur: true }; }
      if (k.dayan) { sil(mv); log(`mənbə videosu: götürülmür — ${k.dayan}`); mv = null; }
      got.kb = mv && k.basliq ? k : null;
      // İdman oyunu (sahib, 2026-11-27: «Beşiktaşın oyunundan … videoda arxada stadion top və s göstərilir — bunun yerinə həmin oyundan
      // kadrlar göstərilməlidir»): oyunun öz kadrı (mənbə videosu, Telegram pəncərəsi də) yoxdursa bank klipi ilə video olmur. Belə
      // hadisənin əsl görüntüsü çox vaxt saytların Telegram kanalında və Instagram-ında olur — onu kanal videosu götürür (video-kanal.cjs).
      if (futbolRedd) {
        sc = { uygun: false, sebeb: futbolRedd.redd };
      } else if (realBu && !mv) {
        sc = { uygun: false, sebeb: k.dayan ? `mənbə videosunun kadrı: ${k.dayan}` : REAL_YOX };
      } else if (!only && k.dayan) {
        sc = { uygun: false, sebeb: `mənbə videosunun kadrı: ${k.dayan}` };
      } else if (!only && !mv && oyunXeberi(got.a)) {
        sc = { uygun: false, sebeb: "idman oyunu: oyunun öz kadrı tapılmadı — bank klipi (stadion, top) göstərilmir" };
      } else {
        klip = await VS.goruntu(sc?.axtar || [], dir, { env, fetch: f, log, category: got.a.category, istifade: new Set(Object.keys(state.klip || {})),
          yer: sc?.yer || [], xeber: sc?.text ? { title: got.a.title, text: sc.text, yer: sc.yer } : null, arxiv });
        if (only || !footage || klip.length >= KLIP_MIN) break;
        // Bank klipi çatmır, amma mənbənin videosu var: video onunla gedir (yarımçıq bank klipləri atılır).
        if (mv) { for (const k of klip) fs.rmSync(path.join(dir, k.file), { force: true }); klip = []; break; }
        for (const k of klip) fs.rmSync(path.join(dir, k.file), { force: true });
        sc = { uygun: false, sebeb: `uyğun görüntü ${klip.length} klip, ən az ${KLIP_MIN}` };
        klip = [];
      }
    }
    log(`video: ötürülür (${sc.sebeb || "uyğun deyil"}) — ${S.clean(got.a.title)}`);
    sil(got.mv);
    state.skip[got.a.id] = Math.floor(now / 1000);
    got = null;
  }
  if (!got) return {};
  // Mənbə videosu və saytın öz görüntüsü yoxdursa: xəbərin real şəkilləri (video-sekil.cjs; yavaş yaxınlaşma/sürüşmə ilə), onlar da
  // yoxdursa xəbər kartı (tünd fonda böyük başlıq). Bank klipləri standartda söndürülüb (VIDEO_BANK=1 açır).
  let sk = { list: [], kredit: "" };
  if (!mv && !klip.length) {
    sk = await sekil(got.a, got.page, { env, fetch: f, log, dir, text: sc?.text || got.text }).catch(e => { log(`şəkil: alınmadı — ${String(e?.message || e).slice(0, 160)}`); return { list: [], kredit: "" }; });
    log(sk.list.length ? `video: görüntü — xəbərin ${sk.list.length} şəkli (${sk.kredit})` : "video: görüntü — xəbər kartı (mənbə videosu və şəkli yoxdur)");
  }
  // Başlığın dəqiqliyi (video-dogrula.cjs): mənbənin öz başlığı və mətni, klipin gəldiyi səhifənin başlığı — sübut (2026-12-09, Vilyarreal).
  if (mv && !mv.basliq) { const s = mv.sehife === got.a.sourceUrl ? got.a : (got.a.alts || []).find(z => z?.sourceUrl === mv.sehife); if (s?.title) mv.basliq = S.clean(s.title).slice(0, 300); }
  const x = { ...entry(got.a, sc?.text || got.text, cats), menbeBasliq: S.clean(got.a.title).slice(0, 300), menbeMetn: S.clean(got.text || got.a.summary || "").slice(0, 3000), ...(sc?.text ? { ssenari: "gemini" } : {}), ...(sc?.tercume ? { tercume: sc.tercume } : {}), ...(sc?.qisa ? { qisa: sc.qisa } : {}), ...(sc?.etiket?.length ? { hashtags: sc.etiket } : {}),
    ...(klip.length ? { klipler: klip.map(k => k.file), goruntu: klip.map(goruntuSetir), goruntuMenbe: VS.kredit(klip) } : {}),
    ...(mv ? { menbeVideo: mv } : {}), ...(real && !xidmetXeberi(got.a) ? { yalnizReal: true } : {}), ...(xidmetXeberi(got.a) ? { xidmet: true } : {}),
    ...(qaynar ? { qaynar: (got.qrup || [got.a.id]).map(id => qaynar.get(id)).find(Boolean) || null } : {}),
    ...(sk.list.length ? { sekiller: sk.list, goruntu: [{ p: "Mənbə" }], goruntuMenbe: sk.kredit } : {}) };
  // Başlığın iddiası mənbə klipində görünmür (sahib, 2026-12-07 — metro/eskalator): ekrandakı başlıq kadra uyğunlaşdırılır, köhnə qısa
  // başlıq atılır (kadr yoxlamasının eyni cavabı). Keçid saytdakı xəbərə qalır.
  if (x.menbeVideo) VQ.basliqYaz(x, got.kb, log, "mənbə videosu");
  fs.writeFileSync(path.join(dir, "xeber.json"), JSON.stringify(x, null, 1));
  if (post) {
    const t = Math.floor(now / 1000);
    state.v[x.id] = t; state._last = t;
    // Hadisənin qalan parçaları (eyni hadisə, başqa qrup) bir də video olmasın: state.q (3 gün).
    for (const id of got.qrup || []) if (id !== x.id) (state.q ||= {})[id] = t;
    for (const k of klip) (state.klip ||= {})[`${k.p}:${k.id}`] = t;
  }
  log(`video: seçildi — ${x.title} (${x.link})${x.qaynar ? ` — QAYNAR hadisə: ilk xəbər ${bakuHHMM(Date.parse(x.qaynar.ilk))}, siqnal ${bakuHHMM(Date.parse(x.qaynar.siqnal))} (Bakı), seçim ilk xəbərdən ${Math.round((now - Date.parse(x.qaynar.ilk)) / 60e3)} dəq sonra` : kadr ? " — öz görüntüsü ilə, X və dünya videosundan əvvəl" : ""}`);
  output("hazir", "1");
  return { x };
}

// Təkrar cəhdin nəticəsi ilk cəhdin pəncərə jurnalı yazısına (pn[pt]) düşür — yeni yazı açılmır: saatın sayı, Türkiyə payı, gecikmə və
// gündəlik hesabat videonu bir dəfə sayır. n-ə alınan şəbəkə, tk-ya şəbəkə üzrə { c: cəhd, ok, t, e: xəta } və ya s: 1 (ötürüldü —
// növbə, platformada artıq var, vəziyyətdə paylaşılıb). Fərq (video-durum.cjs ferqOps) əlavədir: siyahıya element, xəritəyə açar.
// İlk cəhdin yazısı (fərqi birləşdirilməyibsə) yoxdursa, yenisi həmin açarla açılır.
async function tekrarBildir(state, env, f) {
  for (const e of Object.values(state.sq || {})) {
    if (!e?.s || !e.bildiris || e.bildirildi) continue;
    e.bildirildi = 1;
    await require("./sahib-bot.cjs").paylasildi(env, e.bildiris, e.bildiris.links, f).catch(() => false);
  }
}
function tekrarYaz({ state, x, tk, res, t, ids }) {
  const pn = (state.pn ||= {}), e = pn[tk.pt] || (pn[tk.pt] = { n: [], tur: x.tur || "xeber", az: azPay(x), ...(x.qaynar ? { q: 1 } : {}), ...(x.turkiye ? { tr: 1 } : {}) });
  for (const net of tk.nets) {
    const ok = res.posted.includes(net), xeta = res.failed.includes(net);
    (e.tk ||= {})[net] = ok || xeta ? { c: tk.cehd, ok: ok ? 1 : 0, t, ...(xeta && res.xeta?.[net] ? { e: res.xeta[net] } : {}) } : { c: tk.cehd, s: 1, t };
  }
  if (!res.posted.length) return;
  e.n = [...new Set([...(Array.isArray(e.n) ? e.n : []), ...res.posted])];
  if (Object.keys(ids).length) e.i = { ...(e.i || {}), ...ids };
  if (x.tur !== "hava" && !state.hd?.[x.id]) (state.hd ||= {})[x.id] = { t, title: S.clean(x.title).slice(0, 160), ...hadiseIzi(x) };
  if (x.qaynar) { const q = (state.qv ||= {})[x.id]; if (q) q.nets = [...new Set([...(q.nets || []), ...res.posted])]; else state.qv[x.id] = { t, ilk: x.qaynar.ilk, siqnal: x.qaynar.siqnal, say: x.qaynar.say, title: x.title, nets: res.posted }; }
  { const sid = VD.sahibSidOf(x); if (sid) { const prev = VD.sahibGiris(state, sid); (state.sq ||= {})[sid] = { ...prev, s: 1, p: 0, t, nets: [...new Set([...(prev.nets || "").split("+").filter(Boolean), ...res.posted])].join("+") }; } }
}

// Uğursuz şəbəkəyə ikinci cəhdin planı (koordinator, 2026-12-03 — f): «sonra göndər» modulu (video-sonra.cjs planla; video-material)
// video-yeniden.yml-i həmin şəbəkə üçün 15 dəqiqə gecikmə ilə dispatch edir, onun FB/IG işi «sosial-video.cjs tekrar» işlədir. Ən çox
// 2 cəhd (planla 2-dən sonra yazmır), eyni cəhd iki dəfə dispatch olunmur (state.sg — açar «iş:şəbəkə»). Söndürmək: VIDEO_SONRA=0.
async function tekrarPlanla({ state, x, nets, pt, cehd, xeta = {}, gozle = {}, env = process.env, fetch: f = globalThis.fetch, log = console.log, now = Date.now() }) {
  const out = {};
  for (const net of nets || []) {
    out[net] = await VSN.planla(state, { run: VSN.isOf(env), net, m: { id: x?.id || "", title: S.clean(x?.title || "") }, sebeb: gozle[net] ? "ritm" : "xeta", gozle: gozle[net], hamisi: true, pt: String(pt), cehd, e: xeta?.[net] || "", env, fetch: f, log, now });
    if (out[net]?.yox) log(`${net}: ${cehd}-ci təkrar cəhd planlanmadı — ${out[net].yox}`);
  }
  return out;
}
// Tək açarın sıfırlanması (koordinator, 2026-12-06; video-yeniden.yml «sifirla»): yarımçıq və ya səhv dərc olunan post platformadan
// silinəndən sonra vəziyyət hələ «paylaşılıb» deyir (state[şəbəkə][id]) və təkrar «artıq paylaşılıb» deyib dayanır. Açar null olur:
// fərqdə {p: [şəbəkə, id], v: null} gedir, seçən birləşdirəndə readState onu atır (KEEP_S süzgəci), başqa açarlara toxunulmur. Bu işdə
// «artıq paylaşılıb» yoxlaması keçilir; platformanın öz siyahısı (platformaTekrar) dəyişmir — post silinməyibsə video yenə getmir.
function vezSifirla(state, nets, id, log = console.log) {
  const out = [];
  if (!state || !id) return out;
  for (const n of nets || []) {
    if (state[n]?.[id] == null) continue;
    state[n][id] = null;
    out.push(n);
    log(`${n}: vəziyyətdəki yazı sıfırlandı (sifirla) — «artıq paylaşılıb» yoxlaması bu işdə keçilir, platformanın öz siyahısı yenə yoxlanır`);
  }
  return out;
}
const xeberOxu = dir => { try { return JSON.parse(fs.readFileSync(path.join(dir, "xeber.json"), "utf8")); } catch { return {}; } };

// paylas: hazır videonu hər şəbəkəyə yükləyir. Nəticə state-ə yazılır; hamısı alınmasa iş qırmızıdır.
// Uğursuz şəbəkə (xəta ilə; Facebook növbəsinin ötürməsi, məhdudiyyət cavabı — GERI_KOD — və görünməyən dərc — DERC_OLUB — yox)
// res.tekrarla-dadır: «Paylaş» onu tekrarPlanla ilə video-yeniden.yml-ə verir, o, 15 dəqiqə sonra yalnız həmin şəbəkəyə yenidən cəhd edir
// (tekrar: { nets, pt, cehd }; ən çox 2 dəfə — koordinator, 2026-12-03). Təkrarda eyni video iki dəfə getmir: vəziyyətdə şəbəkənin yazısı varsa (state[şəbəkə][id]) ötürülür,
// platformanın öz siyahısı (platformaTekrar) yükləmədən və dərcdən əvvəl yoxlanır — ilk cəhd əslində dərc olunubsa, orada görünür.
// Hal şəkilçisi düzəlişi (paylas və ig-on): xeber.json-un mətn sahələri Gemini-lə düzəldilir. ig-on onu bir dəfə edib nəticəni «.gx» faylına
// yazır, paylas həmin nəticəni götürür — iki yerdə eyni mətn (Instagram konteynerinin mətni ilə dərc mətni eyni olsun).
async function gramDuzelt(x, { env, f, log }) {
  const GQ = require("./dil-qrammatika.cjs"), giris = {};
  for (const k of ["title", "text", "qisa"]) if (typeof x[k] === "string" && x[k]) giris[k] = x[k];
  const r = await GQ.duzelt(giris, { gemini: GQ.geminiOf({ env, fetch: f, log }), log });
  for (const z of r.duzelis) { x[z.sahe] = r.obj[z.sahe]; log(`video: qrammatika (${z.yol}) — paylaşım ${z.sahe}: «${z.evvel}» → «${z.sonra}»`); }
  return { title: x.title, text: x.text, qisa: x.qisa };
}
// Platformaya gedən xəbər obyekti (ig-on; paylas-ın «bir» funksiyasındakı obyektlə eyni olmalıdır — mətn eyni çıxsın).
const postObj = (x, meta) => ({ ...x, ...(meta.menbeVideo || meta.sekil ? { goruntu: [{ p: "Mənbə" }], goruntuMenbe: meta.goruntu } : {}), cover_s: meta.cover_s, cagiris: meta.cagiris === 1, duration: Number(meta.duration) || 0 });
// --- Eyni klip (sahib, 2026-12-11 — nəzarətçi: «eyni video 191 dəqiqə arayla (3/3 kadr eyni)», Kiyevdə partlayış: ikinci başlıqda yeni
// inkişaf var idi və 3 saat keçmişdi, hadiseTekrar buraxdı, klip isə eyni idi — nəzarətçi bütün paylaşımı dayandırdı) ----------------------
// Paylaşmadan dərhal əvvəl hazır videonun kadr izi nəzarətçinin öz üsulu ilə (paylasim-nezaret.cjs kadrIzi, eyniVideo — eyni kəsik, eyni
// hədd) son KI_H saatda gedən videolarımızla (state.ki) və nəzarətçinin keşindəki Instagram videoları ilə (NEZARET_KES) tutuşdurulur.
// Eynidirsə video heç bir şəbəkəyə getmir — bütün paylaşımın dayanması əvəzinə bir video ötürülür. İz alınmasa (ffmpeg yoxdur) yoxlama
// keçilir, paylaşım dayanmır. Söndürmək: KADR_TEKRAR=0.
const KI_H = 24;
function kadrTekrar(dir, state, now, env = process.env, { log = console.log, iz: izOf = null } = {}) {
  if (env.KADR_TEKRAR === "0") return null;
  const file = path.join(dir, "video.mp4");
  if (!izOf && !fs.existsSync(file)) return null;
  const PN = require("./paylasim-nezaret.cjs");
  let iz = null;
  try { iz = (izOf || PN.kadrIzi)(file); } catch {}
  if (!iz?.h?.length) { log("video: kadr izi alınmadı — eyni klip yoxlanmadı"); return null; }
  const sec = now / 1000;
  for (const [id, o] of Object.entries(state?.ki || {})) {
    if (!o || sec - Number(o.t) >= KI_H * 3600) continue;
    const n = PN.eyniVideo(o, iz);
    if (n) return { iz, eyni: `eyni klip ${Math.round((sec - Number(o.t)) / 60)} dəq əvvəl paylaşılıb («${S.clean(o.title || id).slice(0, 80)}», ${n}/3 kadr eyni)` };
  }
  let kes = {};
  try { kes = JSON.parse(fs.readFileSync(env.NEZARET_KES || path.join(".nezaret", "iz.json"), "utf8")); } catch {}
  for (const [mid, o] of Object.entries(kes && typeof kes === "object" ? kes : {})) {
    const n = PN.eyniVideo(o, iz);
    if (n) return { iz, eyni: `eyni klip Instagram-da artıq var (media ${mid}, ${n}/3 kadr eyni)` };
  }
  return { iz };
}

async function paylas({ dir, env = process.env, now = Date.now(), state, fetch: f = globalThis.fetch, log = console.log, blokOxu = VB.oxu, tekrar: tc = null, igSaat = {} }) {
  // İşin saatı: now + keçən vaxt (canlıda now ≈ Date.now(), deməli real saat; testdə verilən now — 2026-12-06: hava-tekrar testi real
  // saatı oxuyan dərcdən əvvəlki yoxlama ucbatından 03.12 16:47 UTC-dən sonra düşürdü).
  const t0 = Date.now(), saat = () => now + (Date.now() - t0);
  const x = JSON.parse(fs.readFileSync(path.join(dir, "xeber.json"), "utf8"));
  let meta = {};
  try { meta = JSON.parse(fs.readFileSync(path.join(dir, "video.json"), "utf8")); } catch {}
  // Hal şəkilçisi (dil-qrammatika.cjs; sahib, 2026-12-08: Şanlıurfa — paylaşım təsvirində «xəstəxana çatdırıb»): IG/FB təsviri xeber.json-dan
  // yazılır, montaj onu dəyişmir — paylaşmadan əvvəl burada da düzəldilir. Təcili videoda ig-on bunu artıq edib (.gx faylı) — həmin nəticə götürülür.
  if (require.main === module && (!meta?.id || String(meta.id) !== String(x.id) || !meta.title || !fs.statSync(path.join(dir, "video.mp4")).size)) {
    log("::error::video: montaj paketi natamamdır və ya başqa xəbərə aiddir");
    return { posted: [], failed: [], dayan: true };
  }
  const real = realQapi(x, meta);
  if (!real.ok) { log(`::error::video: ${real.sebeb}; heç bir şəbəkəyə paylaşılmır`); return { posted: [], failed: [], blok: real.sebeb }; }
  {
    const Qv = require("./v2/qayda.cjs");
    if (env.GITHUB_ACTIONS === "true" && !env.VIDEO_TESDIQ && Qv.azHadise(x) === false && !Qv.havadir(x) && !x.sahib && !x.sahibBot) {
      log("video: Azərbaycan xəbəri və hava deyil — köhnə sistem təsdiqsiz paylaşmır");
      return { posted: [], failed: [], blok: "təsdiq lazımdır" };
    }
  }
  if (!VTK.icaze(x, path.join(dir, "video.mp4"), env)) return { posted: [], failed: [], blok: "sahibin təsdiqi yoxdur" };
  const tex = VTK.texnologiya(x) || VTK.texnologiya(meta);
  if (tex) { log("video: " + tex); return { posted: [], failed: [], blok: tex }; }
  const son = VTK.xeberSon(x, env), vaxt = () => VTK.vaxtRedd(son, saat());
  if (vaxt()) { log("video: " + vaxt()); return { posted: [], failed: [], blok: vaxt() }; }
  const yoxlanan = { ...x };
  {
    const onF = env.VIDEO_IG_ON_FAYL;
    if (onF) { const son = Date.now() + 40000; while (!fs.existsSync(`${onF}.gx`) && fs.existsSync(`${onF}.calisir`) && Date.now() < son) await new Promise(r => setTimeout(r, 300)); }
    let gx = null;
    try { if (onF) gx = JSON.parse(fs.readFileSync(`${onF}.gx`, "utf8")); } catch {}
    if (gx) { for (const k of ["title", "text", "qisa"]) if (typeof gx[k] === "string" && gx[k]) x[k] = gx[k]; log("video: qrammatika — ig-on nəticəsi götürüldü"); }
    else await gramDuzelt(x, { env, f, log });
  }
  // Başlığın dəqiqliyi — bağ (video-dogrula.cjs bagYoxla): hökm bu elementindir, klip və mətn yoxlanan kimidir; qrammatika düzəlişi
  // mənanı, rəqəmi, şişirtməni dəyişməyib. Tutmasa heç bir şəbəkəyə getmir (sahibin elementi növbəti dövrədə yenidən hazırlanır).
  if (!tc && !x.ehtiyat && VDG.acik(env) && !["hava", "kino"].includes(x.tur)) {   // şablon başlıqlı yollar (hava, kino) və birbaşa endirilən mənbə başlığı yoxlanmır — sec onları da keçirir, qapı özü «keçilir» yazır
    const b = VDG.bagYoxla(x, dir);
    if (b) { log(`::error::video: başlığın dəqiqliyi — ${b} — paylaşılmır`); return { posted: [], failed: [], blok: `başlıq: ${b}` }; }
    if (meta.id && String(meta.id) !== String(x.id)) { log(`::error::video: başlığın dəqiqliyi — video.json başqa elementindir (${meta.id} ≠ ${x.id}) — paylaşılmır`); return { posted: [], failed: [], blok: "başlıq: video başqa elementindir" }; }
    if (meta.title && VDG.oxsar(meta.title, yoxlanan.title) < 0.75) { log(`::error::video: başlığın dəqiqliyi — videonun başlığı (video.json) yoxlanan başlıq deyil: «${S.clean(meta.title).slice(0, 120)}» — paylaşılmır`); return { posted: [], failed: [], blok: "başlıq: video.json başqa başlıqdır" }; }
  }
  // Dayandırılmış sahib elementi (xeber.json/video.json «dayan»): yalnız önizləmədir, heç bir şəbəkəyə getmir (ikinci bağlılıq; birincisi xHazirla).
  // Qalıcı təhlükəsizlik bloku: HƏR şəbəkədən əvvəl (YouTube/TikTok-un sonra göndəri də paylaşımdan sonra planlanır — burada bağlananda planlanmır).
  { const eb = VE.blokSebebi({ ...meta, ...x }, { env, state, dir }); if (eb) { log(`::error::video: ${eb} — heç bir şəbəkəyə paylaşılmır`); return { posted: [], failed: [], dayan: eb }; } }
    if (x.dayan || meta.dayan) { log(`::error::video: sahibin növbəsində dayandırılıb — paylaşılmır (${String(x.dayan || meta.dayan).slice(0, 160)})`); return { posted: [], failed: [], dayan: true }; }
  // Maraqlı rubrika söndürülüb (2026-11-26): hazır video da şəbəkəyə getmir (yalnız MARAQLI_VIDEO=1 açır).
  // Kino (video-kino.cjs): canlı paylaşım sahib iki nümunəni bəyənənə qədər bağlıdır — yalnız KINO_VIDEO=1 açır (iş axını da yoxlayır).
  if (x.tur === "kino" && env.KINO_VIDEO !== "1") { log("video: kino videosunun canlı paylaşımı bağlıdır (KINO_VIDEO=1 açır) — paylaşılmır"); return { posted: [], failed: [] }; }
  if (x.tur === "maraqli" && !maraqliOptions(env).on) { log(`video: ${MARAQLI_SONDU} — paylaşılmır`); return { posted: [], failed: [] }; }
  // Nəzarətçinin blokları paylaşmadan dərhal əvvəl təzə oxunur (montaj vaxtı yeni pozuntu tapıla bilər). Bloklanan video heç bir şəbəkəyə
  // getmir — TikTok və YouTube da (iş axını: «blok» çıxışı).
  let dyP = null;
  if (blokCanli(env)) {
    dyP = await blokOxu(env, { f, log });
    const b = VB.blokSebebi(x, dyP, now, { tr: Boolean(x.turkiye), iz: x.tur === "hava" ? null : hadiseIzi(x) });
    if (b) { log(`::error::video: ${b} — paylaşılmır`); return { posted: [], failed: [], blok: b }; }
  }
  // Paylaşım kilidi (video-kilid.cjs): paralel iki iş eyni hadisəni seçibsə yalnız biri paylaşır (repo budağında atomik yazı).
  const ayrilib = env.VIDEO_TESDIQ && env.GITHUB_RUN_ID && env.VIDEO_TESDIQ_KILID === env.GITHUB_RUN_ID;
  if (!tc && !ayrilib && blokCanli(env)) {
    const k = await require("./video-kilid.cjs").tut(x, { env, f, now: saat(), log });
    if (!k.ok) { log(`::error::video: ${k.sebeb} — paylaşılmır`); return { posted: [], failed: [], blok: `kilid: ${k.sebeb}` }; }
  }
  // Eyni klip (kadrTekrar): nəzarətçinin «eyni video» qaydası paylaşmadan əvvəl — tutsa yalnız bu video getmir.
  const ki = !tc && x.tur !== "hava" ? kadrTekrar(dir, state, saat(), env, { log }) : null;
  if (ki?.eyni) {
    (state.skip ||= {})[x.id] = Math.floor(saat() / 1000);
    log(`::error::video: ${ki.eyni} — paylaşılmır (nəzarətçi bütün paylaşımı dayandırardı)`);
    return { posted: [], failed: [], blok: `eyni klip: ${ki.eyni}` };
  }
  const video = fs.readFileSync(path.join(dir, "video.mp4"));
  // Mənbənin videosu və ya şəkilləri montajda işlənibsə (video.json menbeVideo, sekil) mətndə «Görüntü: <mənbə>»; işlənməyibsə bank kliplərinin krediti qalır.
  const gorunen = meta.menbeVideo || meta.sekil ? { goruntu: [{ p: "Mənbə" }], goruntuMenbe: meta.goruntu } : {};
  const nets = networks(env, igSaat).filter(n => !tc || tc.nets.includes(n.name)), t = Math.floor(now / 1000), res = { posted: [], failed: [] }, ids = {}, links = {};   // ids: şəbəkənin media nömrəsi (sınaq ölçüsü)
  const hide = s => [env.FB_PAGE_TOKEN, ...nets.map(n => n.token)].filter(k => k && k.length > 8).reduce((m, k) => m.split(k).join("***"), String(s?.message || s));
  // Şəbəkələr eyni anda (2026-11-30 ölçüsü, 104 video: Facebook ~37 s — yükləmə, emal, keçidli şərh — bitməmiş Instagram başlamırdı;
  // «Paylaş» median 89 s idi). Hər şəbəkə öz işini görür, nəticə siyahıya şəbəkələrin sırası ilə düşür. VIDEO_PAYLAS_PARALEL=0 — ardıcıl.
  // Yalnız sahibin vaxt məhdudiyyəti olmayan videosu, yalnız boşalmayan hesab.
  const saxla = (net, sebeb) => {
    if (son != null || env.GUNLUK_PLAN !== "1" || require("./gunluk-plan.cjs").nov(x) !== "sahib") return null;
    const saatliq = sebeb.match(/^son 60 dəqiqədə video həddi dolub \((\d+)\)/);
    const gunluk = sebeb.match(/^Facebook: 24 saatda \d+ Reels \(hədd (\d+)\)/);
    const indi = saat() / 1000;
    let deq;
    if (saatliq || gunluk) {
      const t = Object.values(state[net] || {}).map(Number).filter(t => t > 0 && t <= indi).sort((a,b) => b-a)[Number((saatliq || gunluk)[1])-1];
      const s = saatliq ? 3600 : 86400;
      deq = t && t + s > indi ? (t + s - indi) / 60 : s / 60;
    } else if (sebeb === "Bakı günü üzrə video həddi dolub") deq = 1440 - require("./gunluk-plan.cjs").bolgu(net, state, saat()).deq;
    else return null;
    return { gozle: Math.max(1, Math.ceil(deq)) };
  };
  const bir = async net => {
    const tn = Date.now();
    try {
      if (state?.[net.name]?.[x.id]) { log(net.name + ": təkrar cəhd lazım deyil — video artıq paylaşılıb (vəziyyət)"); return null; }
      if (env.GUNLUK_PLAN === "1") {
        const gp = require("./gunluk-plan.cjs"), b = gp.bolgu(net.name, state, saat());
        const why = gp.saxla(b, x);
        log(net.name + ": gündəlik plan " + b.n + "/" + b.p.max + " " + JSON.stringify(b.say) + " " + gp.nov(x) + " " + why);
        if (why) return saxla(net.name, why);
      }
      const hedd = saatHeddi(state, net.name, [], saat(), env);
      if (hedd) { log(net.name + ": " + hedd); return saxla(net.name, hedd); }
      // Sahibin sildiyi video (video-silinib.json): platformanın siyahısı oxunmasa da getmir.
      { const sl = VTK.silinibTekrar(x, VTK.silinibOxu(env), saat()); if (sl) { log(`${net.name}: video ötürülür (${sl})`); return null; } }
      { const eb = VE.blokSebebi(x, { env, state: null, dir }); if (eb) { log(`${net.name}: video ötürülür (${eb})`); return null; } }
      // Kino: platforma xəbərdarlığından sonra həmin platformada dayanır (nəzarətçinin «kino» bloku, video-blok.cjs) və ya KINO_<ŞƏBƏKƏ>=0.
      if (x.tur === "kino") { const k = VB.kinoBlok(dyP, net.name, now) || (env[`KINO_${net.name.toUpperCase()}`] === "0" ? `KINO_${net.name.toUpperCase()}=0` : ""); if (k) { log(`${net.name}: kino videosu bu şəbəkədə dayandırılıb (${k})`); return null; } }
      if (x.tur === "hesab" && VHS.sebekeSondu(net.name, env)) { log(`${net.name}: hesab videosu bu şəbəkədə söndürülüb (HESAB_${net.name.toUpperCase()}=0)`); return null; }
      if (net.name === "facebook") { const n = fbNovbe(state, now, x, env); if (n) { log(`facebook: video ötürülür (${n})`); res.novbe = n; return saxla(net.name, n); } }
      if (!(await net.prepare(f, log))) return null;
      // Platformanın öz siyahısı (vəziyyətdən asılı deyil; 2026-12-02): yükləmədən əvvəl və dərcdən dərhal əvvəl.
      const tekrar = async () => {
        if (vaxt()) return vaxt();
        if (env.VIDEO_PLATFORMA_YOXLA === "0" || typeof net.sonlar !== "function") return "";
        try { const sonlar = await net.sonlar(f); return vaxt() || platformaTekrar(x, sonlar, saat(), env) || saatHeddi(state, net.name, sonlar, saat(), env); }
        catch (e) {
          log(`::warning::${net.name}: öz son postları oxunmadı (${hide(e).slice(0, 160)})`);
          if (tc || env.VIDEO_XEBER_CANLI === "1") throw new Error("təkrar və saat həddi yoxlanmadı, dərcə icazə verilmədi");
          return vaxt();
        }
      };
      const tk = await tekrar();
      if (tk) { log(`${net.name}: video ötürülür (${tk})`); return saxla(net.name, tk); }
      const gonder = () => net.post({ ...x, ...gorunen, cover_s: meta.cover_s, cagiris: meta.cagiris === 1, duration: Number(meta.duration) || 0 }, video, f, log, tekrar);
      let r = await gonder();
      // Yalnız dərc sorğusundan əvvəl açıq şəkildə uğursuz olan yükləmə bir dəfə təkrarlanır.
      if (son && !r?.ok && !r?.skip && /^(başlanğıc|yükləmə):/.test(r?.error || "") && !GERI_KOD.test(r.error) && son - saat() > 15000) {
        const stop = await tekrar();
        if (stop) { log(net.name + ": " + stop); return null; }
        log(net.name + ": yükləmə alınmadı, vaxt bitmədən bir təkrar cəhdi");
        r = await gonder();
      }
      if (r?.skip) { log(`${net.name}: video ötürülür (${r.skip})`); return saxla(net.name, String(r.skip)); }
      if (!r?.ok) throw new Error(r?.error || "naməlum xəta");
      // Platformanın nömrəsi və keçidi jurnal sətrində (koordinator, 2026-12-01: silmə və yoxlama dəqiq olsun).
      log(`${net.name}: video paylaşıldı — ${x.title} (nömrə ${r.id || "?"}${r.link ? `, ${r.link}` : ""})`);
      if (son) {
        const ms = saat() - (son - VTK.XEBER_MS);
        log(net.name + ": ilk mənbədən təsdiqə " + Math.ceil(ms / 1000) + " s" + (ms > 120000 ? " (120 s hədəfi keçildi)" : ""));
      }
      return { ok: true, id: r.id, link: r.link };
    } catch (e) {
      log(`${net.name}: video alınmadı — ${hide(e)}`);
      return { ok: false, e: hide(e) };
    } finally { fazaYaz(`şəbəkə ${net.name}`, tn); }
  };
  const netice = env.VIDEO_PAYLAS_PARALEL === "0" ? [] : await Promise.all(nets.map(bir));
  for (const [i, net] of nets.entries()) {
    const r = env.VIDEO_PAYLAS_PARALEL === "0" ? await bir(net) : netice[i];
    if (!r) continue;
    if (r.gozle) {
      (res.gozle ||= {})[net.name] = r.gozle;
      (res.tekrarla ||= []).push(net.name);
      continue;
    }
    if (r.ok) { state[net.name][x.id] = t; res.posted.push(net.name); if (r.id) ids[net.name] = String(r.id); if (r.link) links[net.name] = r.link; continue; }
    res.failed.push(net.name);
    if (DERC_OLUB.test(r.e)) (res.gozleyir ||= []).push(net.name);
    (res.xeta ||= {})[net.name] = String(r.e).slice(0, 120);
    // Təkrar yoxdur: məhdudiyyət cavabı (sığorta işə düşür) və platformanın dərci qəbul etdiyi, amma postun görünmədiyi hal (DERC_OLUB —
    // gec görünə bilər, təkrar ikinci nüsxə olardı).
    if (son == null && !GERI_KOD.test(r.e) && !DERC_OLUB.test(r.e)) (res.tekrarla ||= []).push(net.name);
    if (GERI_KOD.test(r.e)) {
      state.geri = { t, net: net.name, sebeb: r.e.slice(0, 200) };
      log(`::warning::${net.name}: məhdudiyyət cavabı — tezlik ${num(env.GERI_SAAT, 24)} saat əvvəlki səviyyəyə enir (ara 30 dəq, gündə 30)`);
    }
  }

  if (res.gozleyir?.length) {
    const sid = VD.sahibSidOf(x);
    if (sid && !res.posted.length && !state.sq?.[sid]?.s) {
      (state.sq ||= {})[sid] = { ...VD.sahibGiris(state, sid), p: 0, t, gec: "dərc təsdiqlənmədi", gozleyir: res.gozleyir };
    }
  }
  if (tc) {
    const ilk = !state.pn?.[tc.pt]?.n?.length && !state.sq?.[VD.sahibSidOf(x)]?.s;
    tekrarYaz({ state, x, tk: tc, res, t, ids });
    if (env.GUNLUK_PLAN === "1" && state.pn?.[tc.pt]) Object.assign(state.pn[tc.pt],{pay:require("./gunluk-plan.cjs").nov(x),xeb:Number(VTK.avtomatikXeber(x))});
    const e = state.sq?.[VD.sahibSidOf(x)];
    if (ilk && e && x.sahibBot && res.posted.length) e.bildiris = { title: x.title, sourceUrl: x.sourceUrl, links };
    return res;
  }
  // Hava videosu ayrıca qaydadır: xəbər videosunun siyahısına (fasilə, gündəlik hədd, mövzu) düşmür.
  // Seçim günü (x.gun): 23:47-də seçilən video 00:00-dan sonra paylaşılanda növbəti günün hava videosu ötürülürdü (2026-11-29 auditi).
  // Qaynar hadisənin videosu (sosial-video.cjs qaynarlar): rəqiblərlə gündəlik müqayisə üçün (qaynar-hesabat.cjs) — ilk xəbər, siqnal,
  // paylaşım anı və şəbəkələr.
  // Oxunuş sınağı (video_qrup.py; sinaq-hesabat.cjs): qrup, qol, səs ölçüsü və şəbəkə nömrələri 21 gün saxlanır (iki həftəlik sınaq + ara).
  // Pəncərə jurnalı (saatbasaat hesabat, qaynar-hesabat.cjs): paylaşım anı, şəbəkələr, növ.
  // g: mənbədən platformaya gecikmə, saniyə (xəbərin/paylaşımın/postun dərcindən; gündəlik hesabat qaynar-hesabat.cjs gecikme).
  // Platforma nömrələri və keçidləri video.json-a (artefakt «video-xeber», 3 gün) və pəncərə jurnalına (state.pn i): silmə və yoxlama üçün.
  if (Object.keys(ids).length && Object.keys(meta).length) try { fs.writeFileSync(path.join(dir, "video.json"), JSON.stringify({ ...meta, paylasim: Object.fromEntries(Object.entries(ids).map(([k, v]) => [k, { id: v, ...(links[k] ? { link: links[k] } : {}) }])) }, null, 1)); } catch {}
  const src = son ? son - VTK.XEBER_MS : Date.parse(x.publishedAt || ""), g = res.posted.length && Number.isFinite(src) && src <= now ? Math.round(t - src / 1000) : null;
  // ga: aşkarlama (dərc → ilk görünmə), gn: gözləmə (ilk görünmə → seçim), gh: hazırlıq (seçim → platforma), saniyə.
  const ilk = Number(x.ilk) || null, secildi = Number(x.secildi) || null;
  const hisse = g == null ? {} : { ...(ilk && ilk * 1000 >= src ? { ga: Math.round(ilk - src / 1000) } : {}), ...(ilk && secildi && secildi >= ilk ? { gn: secildi - ilk } : {}), ...(secildi && t >= secildi ? { gh: t - secildi } : {}) };
  (state.pn ||= {})[t] = { n: res.posted, tur: x.tur || "xeber", az: azPay(x), ...(x.qaynar ? { q: 1 } : {}), videoId: String(x.id), ...(res.failed.length ? { x: res.failed } : {}), ...(res.xeta ? { xe: res.xeta } : {}), ...(g != null ? { g } : {}), ...hisse, ...(secildi ? { sc: secildi } : {}), ...(meta.cagiris != null ? { cg: meta.cagiris ? 1 : 0 } : {}), ...(Object.keys(ids).length ? { i: ids } : {}), ...(x.turkiye ? { tr: 1 } : {}) };
  if (env.GUNLUK_PLAN === "1") Object.assign(state.pn[t],{pay:require("./gunluk-plan.cjs").nov(x),xeb:Number(VTK.avtomatikXeber(x))});
  if (env.TG_VIDEO_PLAN === "1" && res.posted.length && !vaxt()) {
    await require("./gunluk-plan.cjs").telegram({ env, x, video, f, saat, son, log }).catch(() => log("::warning::telegram: video təsdiqlənmədi"));
  }
  const sq = meta.ses_qrup || x.ses_qrup;
  // a, m, ist (audit-axin, 2026-12-01): Azərbaycan maraq balının ölçüsü (az-maraq.yml) mövzu, hesab və istiqamət üzrə bölünür.
  const xa = x.tur === "x" ? String(x.sourceUrl || "").match(/^https:\/\/x\.com\/([A-Za-z0-9_]{1,20})\//)?.[1] || "" : x.esli?.hesab || "";
  if (sq && res.posted.length) (state.sx ||= {})[x.id] = { t, grup: sq.grup, qol: sq.qol, dil: sq.dil || "", tur: x.tur || "xeber", title: x.title, ids, ...(xa ? { a: xa } : {}), ...(x.movzu ? { m: x.movzu } : {}), ...(x.istiqamet ? { ist: x.istiqamet } : {}),
    dur: Number(meta.duration) || 0, orijinal: Boolean(meta.orijinal_ses), ...(meta.qisaKlip ? { qisa: true } : {}) };
  if (x.qaynar && res.posted.length) (state.qv ||= {})[x.id] = { t, ilk: x.qaynar.ilk, siqnal: x.qaynar.siqnal, say: x.qaynar.say, title: x.title, nets: res.posted };
  // Sahibin elementi növbədə yalnız indi «getdi» olur: FB və ya IG-yə getdi (koordinator, 2026-12-03 — seçimdə s: 1 yazılırdı, düşən iş elementi itirirdi).
  { const sid = VD.sahibSidOf(x); if (sid && res.posted.length) { (state.sq ||= {})[sid] = { ...VD.sahibGiris(state, sid), s: 1, p: 0, t, nets: res.posted.join("+") }; } }
  // Sahibin Telegram tapşırığı paylaşıldı: IG/FB linki sahibə (sahib-bot.cjs paylasildi). Alınmasa paylaşıma təsir etmir.
  if (x.sahibBot && res.posted.length) { const ok = await require("./sahib-bot.cjs").paylasildi(env, x, links, f).catch(() => false); log(`video: sahibin tapşırığı paylaşıldı — sahibə ${ok ? "yazıldı" : "yazılmadı (SAHIB_TELEGRAM və ya bot)"}`); }
  // Hadisənin izi (hadiseTekrar): gedən hər video (hava xaric), HADISE_H saat.
  if (res.posted.length && x.tur !== "hava") (state.hd ||= {})[x.id] = { t, title: S.clean(x.title).slice(0, 160), ...hadiseIzi(x) };
  if (res.posted.length && ki?.iz) (state.ki ||= {})[x.id] = { t, title: S.clean(x.title).slice(0, 160), dur: ki.iz.dur, h: ki.iz.h };
  if (x.tur === "hava") { const d =/^\d{4}-\d{2}-\d{2}$/.test(String(x.gun || "")) ? x.gun : bakuClock(now).day; (state.hava ||= {})[d] = state.hava[d] || t; return res; }
  // Maraqlı video: gündəlik həddə və fasiləyə sayılır (seçimdə yazılıb), xəbər mövzularının siyahısına düşmür.
  if (x.tur === "x") { state.v[x.id] = state.v[x.id] || t; (state.xv ||= {})[x.id] = state.xv[x.id] || t; if (x.movzu) (state.xm ||= {})[x.movzu] = state.xm[x.movzu] || t; return res; }
  if (x.tur === "kino") { state.v[x.id] = state.v[x.id] || t; if (res.posted.length) VKN.yazGeden(state, x, t); return res; }
  if (x.tur === "hesab") { state.v[x.id] = state.v[x.id] || t; (state.hv ||= {})[x.id] = state.hv[x.id] || t; VHS.ortukSifirla(state, x); return res; }
  if (x.tur === "dunya") { state.v[x.id] = state.v[x.id] || t; (state.dv ||= {})[x.id] = state.dv[x.id] || t; return res; }
  // Kanal videosu yerli hadisədir: mövzu siyahısına da düşür — eyni hadisənin xəbər videosu (və başqa kanalın eyni videosu) getmir.
  if (x.tur === "kanal") { const k = VK.ACAR[x.platforma] || "tv"; state.v[x.id] = state.v[x.id] || t; (state[k] ||= {})[x.id] = state[k][x.id] || t;
    // kh: videosu gedən kanal → son vaxt (video-kanal.cjs sıxlaşdırma: hadisə verən kanal tez oxunur).
    if (res.posted.length && x.esli?.hesab) (state.kh ||= {})[`${x.platforma === "instagram" ? "ig" : "tg"}:${x.esli.hesab}`] = t; }
  if (x.tur === "maraqli") { state.v[x.id] = state.v[x.id] || t; if (x.movzu) (state.m ||= {})[x.movzu] = state.m[x.movzu] || t; return res; }
  state.v[x.id] = state.v[x.id] || t;
  state.t[S.titleKey(x)] = t;
  state.topics.push({ ...S.topicOf(x, Date.parse(x.publishedAt) / 1000 || t), posted: t });
  return res;
}

// Seçimdən əvvəl ucuz yoxlama (sosial-video.yml «Vaxtdır?», 2026-11-29 auditi): hava videosunun da, xəbər videosunun da vaxtı deyilsə
// (gecə, fasilə, gündəlik hədd) sec heç nə hazırlamır — ffmpeg-in qurulması (~35 s) ötürülür. Əl ilə seçim, növ və önizləmə həmişə «lazım».
// Qayda sec-dəkinin eynisidir: havaDue və due (X, dünya, kanal videoları due-dan sonradır).
// Adi rubrikanın saatı və fasiləsi botun hazır tapşırığını gecikdirmir.
function botHazir(state, now, env) {
  if (env.GUNLUK_PLAN !== "1" || !env.SAHIB_BOT_FAYL || env.SAHIB_NOVBE === "0" || env.SAHIB_FASILE === "0") return false;
  if (due(state, now, { ...options(env), from: 0, to: 23, gapMin: 0 }) || dustur(state, now, env)?.dolu || kvotaTemp(now, env)?.az) return false;
  const items = VD.sahibOxu(undefined, { env }).filter(it => it.bot);
  return items.length && VD.sahibNovbe(state, now, { items, maxS: sahibMaxS() }).item;
}
function vaxtLazim(state, now, env = process.env, log = () => {}, articles = []) {
  const tur = String(env.VIDEO_TUR || "").trim();
  if (env.VIDEO_PAYLAS === "0" || String(env.VIDEO_XEBER || "").trim() || !["", "avtomatik"].includes(tur)) return true;
  const hava = havaDue(state, now, havaOptions(env)), why = due(state, now, options(env));
  if (!hava || !why) return true;
  if (botHazir(state, now, env)) return true;
  const qo = qaynarOptions(env), opt = options(env);
  if (articles.length && qaynarlar(articles, now, state, opt, qo).length && !qaynarDue(state, now, opt, qo)) { log("video: qaynar hadisə var — fasilə gözlənmir"); return true; }
  // Təcili xəbər (TECILI=1): isti iş fasilədə də qalır (gecə və 24 saatlıq hədd qalır) — təcili namizəd fasiləni gözləmir.
  if (VTC.options(env).on && istiOptions(env).on && !due(state, now, { ...opt, gapMin: 0 })) { log(`video: ${why} — təcili xəbər üçün isti iş davam edir (TECILI=1)`); return true; }
  const g = istiOptions(env).on ? gozle(state, now, env) : null;
  if (g != null) { log(`video: ${why} — isti iş: hazırlanır, ${g} s sonra yoxlamağa başlayır`); return true; }
  log(`video: ${why} — ffmpeg qurulmur`);
  return false;
}
// Son qapıda saxlanan videonun namizədi: state.skip-ə yazılır (hər növ onu oxuyur: xəbər, dünya, X, kanal, hesab). → xeber.json və ya null.
function saxlananNamized(dir, state, now) {
  let x = null;
  try { x = JSON.parse(fs.readFileSync(path.join(dir, "xeber.json"), "utf8")); } catch { return null; }
  if (!x?.id || x.tur === "hava") return null;
  // Oxunuş qapısını alət saxlayıbsa (dinləmə modeli yüklənmədi — dil_oxu.py «dinleme-alet-xetasi» nişanı) namizədin günahı yoxdur:
  // ötürülənlərə yazılmır, növbəti dövrədə yenidən sınanır.
  if (fs.existsSync(path.join(dir, "dinleme-alet-xetasi"))) return null;
  (state.skip ||= {})[x.id] = Math.floor(now / 1000);
  if (x.tur === "hesab") VHS.ortukReddi(state, x, now);   // son qapıda saxlanan hesab videosu: hesabın rədd sayı (video-hesab.cjs)
  return x;
}
// Alət xətası ilə saxlanan seçimin pəncərə jurnalı yazısı (namizəd ötürülənlərə düşmür): { n: [], tur, s, sc } və ya null (xeber.json
// oxunmur, hava videosu, seçim anı yoxdur).
function secimNeticesi(dir, now) {
  let x = null;
  try { x = JSON.parse(fs.readFileSync(path.join(dir, "xeber.json"), "utf8")); } catch { return null; }
  if (!x?.id || x.tur === "hava" || !Number(x.secildi)) return null;
  return { n: [], tur: x.tur || "xeber", s: `seçildi, yoxlama aləti işləmədi — namizəd yenidən sınanır — ${S.clean(x.title || "").slice(0, 80)}`, sc: Number(x.secildi) };
}
// İş bitəndə (həmişə işləyən «Vəziyyət fərqi» addımından əvvəl) sahibin elementinin «paylaşılır» işarəsi (sq.p): bu iş elementi
// seçib (xeber.json sahibId), paylaşmayıbsa (video.json paylasim yoxdur, sq.s yoxdur) p silinir — element 100 dəqiqə (SAHIB_GEDIR_DEQ)
// «seçilib — paylaşılır» ilə gözləmir (sahib, 2026-12-08: bpthaber 2129610709592142131 iş 48062166193-də seçildi, son qapıda saxlandı,
// p qaldı). Ləğv olunan iş üçün: seçən növbəti dövrədə işarəni qoyan işin (sq.run) GitHub-dakı halına baxır (sahibBitmisIsare).
const Axin = require("./video-axin.cjs");
function ugursuzIs(state, sid, e, now, sebeb, log, addim="", texniki=false) {
  // Montaj/şəbəkə xətası sahibin videosunu birdəfəlik bağlamır.
  // Eyni işin ikinci bildirişi p=0 olduğu üçün bir də sayılmır.
  const msg = "iş " + (e.run || "?") + " paylaşmadan bitdi — " + sebeb;
  VD.sahibRedd(state, sid, msg, now, { gec: false, qati: false, bizim: true });
  const row = state.sq[sid];
  row.p = 0;
  Axin.xeta(row,addim,sebeb,texniki);
  log("video: sahibin növbəsi — " + sid + ": " + msg + ". Növbəti cəhd " +
    Axin.ara(row) + " dəq sonra");
}
function sahibIsBitdi(dir, state, { env = process.env, log = console.log, now = Date.now() } = {}) {
  let x = null;
  try { x = JSON.parse(fs.readFileSync(path.join(dir, "xeber.json"), "utf8")); } catch { return false; }
  const sid = String(x?.sahibId || x?.sahib || "");
  if (!sid) return false;
  const e = state.sq?.[sid];
  if (!e || !(Number(e.p) > 0) || e.s) return false;
  const me = String(env.GITHUB_RUN_ID || "");
  if (e.run && me && String(e.run) !== me) return false;
  let meta = {};
  try { meta = JSON.parse(fs.readFileSync(path.join(dir, "video.json"), "utf8")); } catch {}
  if (meta?.paylasim && typeof meta.paylasim === "object" && Object.keys(meta.paylasim).length) return false;
  const addim = Object.keys(Axin.merhele).find(k=>env["HAL_"+k]==="failure" || env["HAL_"+k]==="cancelled") || (env.HAL_redd==="1" ? "montaj" : env.HAL_ortuk_ok==="0" ? "ortuk" : "");
  if (env.HAL_baxis==="success" && env.HAL_baxis_lazim==="1" && me && !addim) {
    state.sq[sid]={...e,p:0,t:Math.floor(now/1000),baxis:me,addim:"baxis",izah:"",texniki:0};
    return true;
  }
  let sebeb = addim ? Axin.merhele[addim]+" tamamlanmadı" : "montaj, yoxlama və ya göndəriş təsdiqlənmədi";
  for (const ad of ["son-yoxlama.txt", "redd.txt", "montaj-xeta.txt", "yoxlama-xeta.txt"]) {
    try {
      const ne = S.clean(fs.readFileSync(path.join(dir, ad), "utf8")).slice(0, 180);
      if (ne) { sebeb = ne; break; }
    } catch {}
  }
  if (sebeb.startsWith("sərt qapı:") && VD.sahibQati(sebeb)) {
    sahibXeta(state, sid, sebeb, now, log, { env });
    state.sq[sid].p = 0;
    Axin.xeta(state.sq[sid],addim || "ortuk",sebeb);
  } else ugursuzIs(state, sid, e, now, sebeb, log,addim,Boolean(addim && env.HAL_redd!=="1" && (["montaj","baxis","paket"].includes(addim) || /cavab verm|yoxlanmadı|vaxt bitdi/.test(sebeb))));
  return true;
}
// Seçən: «paylaşılır» işarəsini qoyan iş (sq.run) GitHub-da bitibsə və onun vəziyyət fərqi birləşibsə (state.fr), ya da fərq qalmayıbsa
// (artefakt 2 gün) — işarə silinir. İş hələ gedirsə, ya da bitib amma fərqi hələ birləşməyibsə (paylaşmış ola bilər), toxunulmur.
const FERQ_ARTEFAKT_S = 2 * 86400;
async function sahibBitmisIsare(state, now, { env = process.env, fetch: f = globalThis.fetch, log = console.log, api = VDR.api } = {}) {
  const me = String(env.GITHUB_RUN_ID || "");
  let n = 0;
  for (const [id, raw] of Object.entries(state.sq || {})) {
    const e = VD.sahibGiris(state, id);   // «tekrar» ilə sıfırlanmış qeyd ({ tk }) p daşımır
    if (!(Number(e.p) > 0) || e.s || !e.run || String(e.run) === me) continue;
    let r;
    try { r = await api(env, f, `/actions/runs/${e.run}`); } catch { continue; }
    if (!r || r.status !== "completed") continue;
    const birlesib = Boolean(state.fr?.[e.run]);
    const kohne = now / 1000 - Number(e.p) > FERQ_ARTEFAKT_S;
    if (!birlesib && !kohne) continue;
    ugursuzIs(state, id, raw, now, "paylaşım təsdiqi yoxdur", log);
    n++;
    log(`video: sahibin növbəsi — ${id}: işarəni qoyan iş ${e.run} bitib (${r.conclusion || "?"}), paylaşmayıb — «paylaşılır» işarəsi silindi`);
  }
  return n;
}

async function main() {
  const [cmd, a1, a2] = process.argv.slice(2);
  const stateFile = process.env.VIDEO_STATE || ".sosial-video/state.json";
  const now = Date.now(), state = readState(stateFile, now);
  // Lent: data/news.json + canlı lent (qaynar hadisə üçün; QAYNAR_CANLI=0 söndürür), sonra saytın qaydası (qırmızı xətt 2).
  let isti = false;   // «sec» isti işdədirsə true (təcili RSS yalnız orada)
  const lent = async (file, t = now, log = console.log) => {
    const app = require("./topics.cjs").loadApp(path.resolve("."));
    let list = file && fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")).articles || [] : [];
    if (qaynarOptions().on) list = await canliLent(list, { now: t, log });
    // Təcili RSS (video-tecili-lent.cjs): mənbələrdən birbaşa gələn təcili video xəbərləri canlı lentdən əvvəl görünür; saytın qaydasından keçir.
    if (isti && VTL.options(process.env).on) list = VTL.birlesdir(list);
    return { app, articles: list.filter(a => !app.policyViolation(a)) };
  };
  if (cmd === "vaxt") {
    if (process.env.VIDEO_PAYLAS === "1" && v2Canli()) {
      output("rol", "artiq"); output("lazim", "yox");
      console.log("video v2 canlıdır — köhnə seçim işləmir");
      return;
    }
    // Növbə (video-durum.cjs; 2026-12-01 — kor pəncərə): seçən iş varsa bu iş gözləyəndir (quraşdırılır, seçimi gözləyir), gözləyən də varsa
    // artıqdır (heç nə etmir). Seçən olacaq iş əvvəlki işlərin paylaşım nəticəsini (fərq artefaktları) birləşdirib vəziyyəti yazır.
    const r = await VDR.rolTap();
    output("rol", r.rol); output("bas", String(Math.floor(Date.now() / 1000)));
    if (r.rol === "artiq") { console.log(`video: növbə — ${r.sebeb}; bu iş heç nə etmir`); output("lazim", "yox"); return; }
    if (r.rol === "el") console.log("video: növbə — əl ilə seçim: növbəni gözləmir, keşə yazmır (nəticə vəziyyət fərqi ilə birləşir)");
    if (r.rol === "gozle") { console.log(`video: növbə — ${r.sebeb}; bu iş quraşdırılır və onun seçimini gözləyir (kor pəncərə yoxdur)`); output("lazim", "var"); return; }
    if (VDR.canli()) {
      await VDR.birlesdir({ state, ilk: true });
      // Köhnə keş (video-qoruyucu.cjs kohneKes): əvvəlki seçənin keşi yazılmayıbsa bu iş köhnə vəziyyətlə seçmir. rol=artiq — «Xəbər seç»
      // və «Seçimi saxla» işləmir: köhnə vəziyyət ən təzə keş kimi yazılıb əvvəlki seçənin gecikən keşini örtməsin.
      const kk = await VQR.kohneKesYoxla({ state });
      if (kk.kohne) { console.log(`::warning::video: ${kk.sebeb} — bu iş seçmir, xəbər axınının döngüsü az sonra yenə başladır`); output("rol", "artiq"); output("lazim", "yox"); return; }
      state.sv = { run: String(process.env.GITHUB_RUN_ID), t: Math.floor(Date.now() / 1000) }; writeState(stateFile, state);
    }
    const { articles } = a1 ? await lent(a1) : { articles: [] };
    output("lazim", vaxtLazim(state, now, process.env, console.log, articles) ? "var" : "yox");
    return;
  }
  if (cmd === "qaynar-siyahi") {
    // social.yml (paylaşım işi): Telegram üçün qaynar hadisələr — nümayəndə xəbər (canlı lentdən də) ilə. Video siyahısı burada yoxdur.
    const { articles } = await lent(a1), opt = options(), byId = new Map(articles.map(a => [a.id, a]));
    const hot = qaynarlar(articles, now, readState("/yoxdur", now), opt, qaynarOptions()).map(h => ({ ids: h.ids, say: h.say, title: h.title,
      ilk: bakuHHMM(h.ilk), siqnal: bakuHHMM(h.siqnal), a: h.ids.map(id => byId.get(id)).find(Boolean) })).filter(h => h.a);
    fs.mkdirSync(path.dirname(path.resolve(a2)), { recursive: true });
    fs.writeFileSync(a2, JSON.stringify(hot));
    console.log(`qaynar: ${hot.length} hadisə${hot.length ? ` — ${hot.map(h => `${h.title} (${h.say} mənbə, siqnal ${h.siqnal})`).join("; ")}` : ""}`);
    return;
  }
  if (cmd === "qaynar") { const { articles } = await lent(a1); const r = await qaynarTetik({ articles, state, now }); output("var", r.hot.length ? "1" : "0"); output("dispatch", r.dispatched ? "1" : "0"); return; }
  if (cmd === "numune") {
    const x = JSON.parse(fs.readFileSync(a1, "utf8"));
    fs.mkdirSync(a2, { recursive: true });
    fs.writeFileSync(path.join(a2, "xeber.json"), JSON.stringify({ ...x, text: x.text || x.summary, link: S.shareUrl(x), numune: true }, null, 1));
    output("hazir", "1");
    return;
  }
  if (cmd === "numune-hava") {
    // PR yoxlaması: Open-Meteo-nun saxlanmış cavabından (tests/fixtures/video-hava.json) hava videosu — şəbəkə və paylaşma yoxdur.
    const fx = JSON.parse(fs.readFileSync(a1, "utf8")), app = require("./topics.cjs").loadApp(path.resolve("."));
    try {
      await havaHazirla({ raw: fx.response, app, now: Date.parse(fx.now), state, env: { HAVA_BU_GUN: "1" }, policy: a => app.policyViolation(a), dir: a2, post: false, footage: false });
    } catch (e) { console.log("video: " + String(e?.message || e)); return; }
    return;
  }
  if (cmd === "numune-maraqli") {
    // PR yoxlaması: saxlanmış maraqlı video (tests/fixtures/video-maraqli.json) — Vikipediya, Gemini və paylaşma yoxdur, kliplər süni.
    const x = JSON.parse(fs.readFileSync(a1, "utf8"));
    fs.mkdirSync(a2, { recursive: true });
    fs.writeFileSync(path.join(a2, "xeber.json"), JSON.stringify({ ...x, tur: "maraqli", kind: "maraqli" }, null, 1));
    output("hazir", "1");
    output("tur", "maraqli");
    return;
  }
  if (cmd === "sec-ehtiyat") {
    // Proses ayrıdır. Əsas seçimdəki növbə qərarı bu vaxt dəyişə bilər.
    const tq = await VDR.tesdiq();
    if (!tq.ok) {
      console.log(`::warning::video: növbə — ${tq.sebeb}; ehtiyat seçim yoxdur`);
      output("novbe", "pozuldu");
      return;
    }
    const raw = JSON.parse(fs.readFileSync(a1, "utf8"));
    const articles = Array.isArray(raw) ? raw : (raw.articles || raw.items || []);
    const app = require("./topics.cjs").loadApp(path.resolve("."));
    let reels = [];
    try { reels = JSON.parse(fs.readFileSync(path.resolve("data/reels.json"), "utf8")).items || []; } catch {}
    await secEhtiyat({ articles, now, state, dir: a2, policy: a => a.nov !== "x" && app.policyViolation(a), xarici: a => a.nov === "x" && app.xariciPozur(a), env: process.env, log: console.log });
    writeState(stateFile, state);
    return;
  }
  if (cmd === "sec") {
    // «Vaxtdır?» «yox» dedisə ffmpeg qurulmayıb: seçim heç işləmir. Yoxsa kadr yoxlaması ffmpeg-siz «yoxlanmadı — video gedir» yoluna
    // düşə bilərdi (qan qadağası). Qayda eynidir (vaxtLazim), bu yalnız ehtiyatdır.
    if (process.env.VIDEO_LAZIM === "yox") { console.log("video: vaxt deyil («Vaxtdır?» addımı) — seçim işləmir"); return; }
    // İsti iş (istiOptions): seçim VIDEO_ISTI_S ərzində təkrarlanır. Hər yoxlama təzə vaxtla və canlı lentin təzə dəqiqəsi ilə; jurnala
    // tam yazılan yalnız ilk yoxlama, namizədi olan və nəyisə rədd edən yoxlamadır, qalanı bir sətirdir.
    // Gözləyən iş (video-durum.cjs) seçimə gec başlayır: isti işin vaxtı işin başlanğıcından (VIDEO_IS_BAS) VIDEO_ISTI_SON_S (4 500) saniyəyə
    // qədərdir — montaj və paylaşım işin vaxt həddinə (90 dəq) sığır.
    const io = istiBudce(istiOptions(process.env), process.env), bas = Date.now(), arxiv = VA.kitabxana(process.env, console.log), MARAQLI = /ötürülür|rədd|Gemini|::warning|::error|seçildi|alınmadı|qəbul olunmadı|QAYNAR|hazırlanır|növbə/;
    const secDivar = setTimeout(() => { console.log("video: seçim 10 s divarı — proses dayanır"); process.exit(124); }, SEC_DIVAR_MS);
    const canli = VDR.canli();
    // Facebook açarı (video-qoruyucu.cjs fbAcar): ölübsə seçim yoxdur — Gemini sərf olunmur, namizəd «getdi» sayılıb itmir. novbe=pozuldu:
    // «Seçimi saxla» bu işin dəyişməmiş vəziyyətini yazmır. Limit və şəbəkə xətası açarın ölümü deyil — seçim davam edir.
    if (canli) {
      // Seçimin 10 saniyəsi içində əvvəlki işin vəziyyətini də yoxlamaq lazımdır.
      const fb = await VQR.fbAcar(process.env, (url, init = {}) => globalThis.fetch(url, {
        ...init, signal: AbortSignal.any([init.signal, AbortSignal.timeout(2000)].filter(Boolean))
      }));
      if (fb.hal === "olu") { clearTimeout(secDivar); console.log(`::error::video: ${fb.sebeb} — seçim dayandırıldı (Gemini sərf olunmur, namizəd itmir); açar yenilənəndə özü davam edir`); output("fb", "olu"); output("novbe", "pozuldu"); return; }
      if (fb.hal === "limit" || fb.hal === "bilinmir") console.log(`video: ${fb.sebeb} — seçim davam edir`);
    }
    // Gözləyən iş keşdən seçənin yazdığı vəziyyəti oxumalıdır (sv). Başqasıdırsa (keşə yazılmadı, oxunmadı) seçənin seçimini bilmir — eyni
    // video iki dəfə getməsin deyə heç nə etmir; növbəni xəbər axınının döngüsü bərpa edir.
    const secen = String(process.env.VIDEO_SECEN || "");
    // Seçən iş seçim addımında dayandırılıb və ya düşübsə (koordinator, 2026-12-03 — sahib ilişən 47025898539-u 04:27-də dayandırdı;
    // gözləyən 47032071331 «vəziyyəti yoxdur» deyib heç nə etmədi, səhər dövrəsi itdi): o heç nə paylaşmayıb (Paylaş seçimin uğurundan
    // asılıdır), keşdəki vəziyyət ondan əvvəlkinindir — gözləyən seçir.
    const dusdu = canli && secen && String(state.sv?.run || "") !== secen ? await VDR.secenDusdu({ secen }) : "";
    if (dusdu) console.log(`::warning::video: növbə — seçən iş ${secen} seçim addımında ${dusdu === "cancelled" ? "dayandırılıb" : "düşüb"}, heç nə paylaşmayıb; keşdəki vəziyyət (${state.sv?.run || "yoxdur"}) ilə bu iş seçir`);
    if (canli && secen && !dusdu && String(state.sv?.run || "") !== secen) {
      console.log(`::warning::video: növbə — keşdə seçən işin (${secen}) vəziyyəti yoxdur (${state.sv?.run || "yoxdur"}); iki dəfə seçməmək üçün bu iş heç nə etmir`);
      output("novbe", "pozuldu");
      clearTimeout(secDivar);
      return;
    }
    // Birbaşa yolda da əvvəlcə növbəni yoxla. Əks halda klip tapılanda
    // erkən qayıdış aşağıdakı təsdiqi ötürür və iki iş eyni videonu seçir.
    const ilkin = canli ? await VDR.tesdiq() : { ok: true };
    if (!ilkin.ok) {
      clearTimeout(secDivar);
      console.log(`::warning::video: növbə — ${ilkin.sebeb}; bu iş heç nə seçmir`);
      output("novbe", "pozuldu");
      return;
    }
    if (canli) state.sv = { run: String(process.env.GITHUB_RUN_ID), t: Math.floor(Date.now() / 1000) };
    {
      const app0 = require("./topics.cjs").loadApp(path.resolve("."));
      const bir = await secEhtiyat({ articles: [], now, state, dir: a2, budceMs: 7000, policy: a => a.nov !== "x" && app0.policyViolation(a), xarici: a => a.nov === "x" && app0.xariciPozur(a), env: process.env, log: console.log });
      if (bir) { clearTimeout(secDivar); writeState(stateFile, state); return; }
    }
    let x = null, n = 0, t = now, tezelendi = now, reelsT = 0;
    let bilinenId = new Set();
    isti = false;
    process.env.VIDEO_LIST_SON = String(Date.now() + 10000);
    const son = [];
    for (;;) {
      n++; t = n === 1 ? now : Date.now();
      const buf = [], yaz = l => { buf.push(String(l)); if (/^video: /.test(String(l))) son.push(String(l)); };
      if (io.on && a1 && t - tezelendi >= num(process.env.VIDEO_LENT_TEZELE_S, 300) * 1000) { tezelendi = t; await lentTezele(a1, { log: yaz }); }
      // X siyahısı: ilk yoxlamada da (checkout-un nüsxəsi main-in 10 dəqiqəlik yayımındandır).
      if (io.on && t - reelsT >= num(process.env.VIDEO_REELS_TEZELE_S, 60) * 1000) { reelsT = t; await reelsTezele(VD.REELS, { now: t, state, log: yaz }); }
      // İsti X hesabları (video-x-isti.cjs): FxTwitter-dən təzə video — yalnız növbədəki canlı seçən iş (saatda ≤ X_ISTI_SAAT sorğu).
      // Qırmızı xətt 2, ikinci qapı: lent saytın öz qaydasından keçir; qayda faylı oxunmasa xəta ilə dayanır (heç nə seçilmir).
      const reportaj = io.on && canli ? S.reportajOxu(t, { log: yaz }) : [];
      if (io.on && canli) await Promise.all([
        XI.yoxla({ state, now: t, log: yaz }),
        VTL.yoxla({ state, now: t, log: yaz, bilinen: bilinenId })
      ]);
      const { app, articles } = await lent(a1, t, yaz);
      S.reportajIsare(articles, await reportaj, t, yaz);
      bilinenId = new Set(articles.map(z => z.id));
      // Başqa işlərin paylaşım nəticəsi (fərq artefaktları; dəqiqədə bir): saatın sayı, Facebook növbəsi, kanalın sıxlığı təzə qalsın.
      if (canli) {
        await Promise.all([VDR.birlesdir({ state, log: yaz, ilk: n === 1 }), sahibYenile(process.env, globalThis.fetch, yaz)]);
        if (process.env.VIDEO_PAYLAS !== "0") await tekrarBildir(state, process.env, globalThis.fetch);
      }
      // Gecə, gündəlik hədd və ya isti işdən uzun fasilə — dövrə bitir (gözləyən iş seçimə gec başlaya bilər; «Vaxtdır?» onu yoxlamayıb).
      if (io.on && !vaxtLazim(state, t, process.env, () => {}, articles)) { for (const l of buf) console.log(l); console.log("video: isti iş — vaxt deyil (gecə, gündəlik hədd və ya fasilə isti işdən uzundur), dövrə bitir"); break; }
      // Seçən iş (ilk yoxlamada, vaxtıdırsa) növbəti işi özü başladır: o, bu işin montajı gedərkən quraşdırılıb gözləyir (kor pəncərə yoxdur).
      // Gecə zəncir qırılır: vaxtı olmayan iş növbəti işi başlatmır, səhər xəbər axınının döngüsü (pipeline.sh video_loop) başladır.
      // Seçənin təsdiqi (video-durum.cjs tesdiq; 2026-12-02 — 8 paralel seçən eyni hava videosunu paylaşdı): hər yoxlamadan əvvəl bu iş
      // növbədə görünməli, məndən əvvəl başlayıb seçən başqa iş olmamalıdır. Yoxlanmadısa bu yoxlamada seçim yoxdur; ziddiyyət qalırsa iş
      // heç nə seçmədən çıxır və keşə yazmır (novbe=pozuldu). Növbəti iş də yalnız təsdiqdən sonra başladılır (fırtına olmasın).
      const tq = canli ? await VDR.tesdiq() : { ok: true };
      if (!tq.ok) { for (const l of buf) console.log(l); console.log(`::warning::video: növbə — ${tq.sebeb}; iki seçən olmasın deyə bu iş heç nə seçmir`); clearTimeout(secDivar); output("novbe", "pozuldu"); return; }
      if (n === 1 && io.on && canli && tq.ok) await VDR.novbeYarat({ log: yaz });
      // xarici: dünya və X videolarının mənbəsi lentin siyahısında deyil — xarici mənbə qaydası (topics.cjs xariciPozur).
      const args = { articles, state, now: t, policy: a => app.policyViolation(a), xarici: a => app.xariciPozur(a), cats: app.CATS, dir: a2, app, arxiv, log: yaz };
      const snap0 = tq.ok && (VDG.acik(process.env) || process.env.VIDEO_XEBER_CANLI === "1") ? JSON.parse(JSON.stringify(state)) : null;
      const tsec = Date.now();
      x = tq.ok ? await ortukluSec(args, { log: yaz }) : null;
      fazaYaz("seçim (örtük yoxlaması ilə)", tsec);
      if (x && snap0 && VDG.acik(process.env)) { const td = Date.now(); x = await dogrulaSec(args, { log: yaz }, { ilk: x, snap: snap0 }); fazaYaz("başlığın dəqiqliyi qapısı", td); }   // başlığın dəqiqliyi — bağlı qapı (video-dogrula.cjs)
      if (x && process.env.VIDEO_XEBER_CANLI === "1") {
        const file = path.join(a2, "xeber.json"), j = JSON.parse(fs.readFileSync(file, "utf8"));
        const son = VTK.xeberSon({ ...j, xeberSon: x.xeberSon }, process.env, { articles, videolar: saytVideolari() });
        const stop = VTK.vaxtRedd(son);
        if (stop) {
          secimiQaytar(state, snap0, x);
          state.skip[x.id] = Math.floor(Date.now() / 1000);
          yaz("video: montajdan əvvəl ötürülür — " + stop);
          output("hazir", "0");
          x = null;
        } else if (son != null) {
          fs.writeFileSync(file, JSON.stringify({ ...j, xeberSon: son }, null, 1));
          output("tecili", "1"); // sürətli montaj və Instagram ön konteyneri
          yaz("video: ilk mənbədən " + Math.round((Date.now() + VTK.XEBER_MS - son) / 1000) + " s, dərc üçün qalıb " + Math.floor((son - Date.now()) / 1000) + " s");
        }
      }
      if (!io.on || n === 1 || x || buf.some(l => MARAQLI.test(l))) for (const l of buf) console.log(l);
      else console.log(`video: isti iş — yoxlama ${n}: ${String(son.at(-1) || "namizəd yoxdur").replace(/^video: /, "").slice(0, 160)}`);
      break;
    }
    console.log(`video: seçim bir keçid, ${Math.round((Date.now() - bas) / 1000)} s — ${x ? "namizəd tapıldı, hazırlığa verildi" : "lent axtarıldı, qapılardan keçən namizəd çıxmadı"}`);
    if (x && yasSetri(x, t)) console.log(yasSetri(x, t));
    if (x) {
      try {
        const f = path.join(a2, "xeber.json"), j = JSON.parse(fs.readFileSync(f, "utf8"));
        const env_paylas = () => process.env.VIDEO_PAYLAS !== "0";
        const secildi = Math.floor(Date.now() / 1000), ilk = Number(state.gs?.[j.id]) || null;
        fs.writeFileSync(f, JSON.stringify({ ...j, secildi, ...(ilk ? { ilk } : {}) }, null, 1));
        // Hadisə izi seçim anında yazılır (əvvəl yalnız paylaşımdan sonra): ardıcıl seçən iş (növbəni gözləyən) və ya təcili yol eyni hadisəni
        // bir dəqiqə sonra ikinci dəfə seçməsin (2026-12-09: Bizim.Media və Axar.az, yol çökməsi, 09:13/09:14).
        if (j.tur !== "hava" && env_paylas() && !state.hd?.[j.id]) (state.hd ||= {})[j.id] = { t: secildi, title: S.clean(j.title).slice(0, 160), ...hadiseIzi(j) };
        if (x.tecili || j.tecili) output("tecili", "1");
        const teklif = VTK.teklif(j);
        (state.sn ||= {})[secildi] = { tur: j.tur || "xeber", az: azPay(j), ...(teklif ? {teklif}:{}), ...(j.qaynar ? { q: 1 } : {}), ...(j.turkiye ? { tr: 1 } : {}) };
      } catch (e) {
        console.log(`::warning::video: seçim izi yazılmadı (${String(e?.message || e).slice(0, 160)})`);
        if (x.tecili) output("tecili", "1");
      }
    }
    // Pəncərə jurnalı: video seçilmədisə səbəbi (son «video:» sətri) — saatbasaat hesabatda «hədəfə niyə çatmadı».
    if (!x) (state.pn ||= {})[Math.floor(t / 1000)] = { n: [], s: String(son.at(-1) || "namizəd yoxdur").replace(/^video: /, "").slice(0, 160) };
    writeState(stateFile, state);
    clearTimeout(secDivar);
    return;
  }
  if (cmd === "ig-on") {
    if (!VTK.avtomatikXeber(xeberOxu(a1))) return;
    // Instagram ön konteyneri (təcili video): montaj bitən kimi FONDA başlayır («Videonu yoxla», «Yad örtük» ilə paralel). Faylı R2-yə yazır,
    // konteyner yaradır, FINISHED-i gözləyir, nömrəni və mətni VIDEO_IG_ON_FAYL-a yazır; dərc etmir. Paylaş addımı konteyneri götürüb yalnız dərc edir
    // (qapılar və kilid dərcdən əvvəl öz yerində). Xəta və ya qapı rədd etsə konteyner dərc olunmur, 24 saatda özü silinir. VIDEO_IG_ON_FAYL yoxdursa heç nə.
    const fayl = process.env.VIDEO_IG_ON_FAYL;
    if (!fayl) return;
    const log = l => console.log(l), env = process.env;
    try {
      const x = JSON.parse(fs.readFileSync(path.join(a1, "xeber.json"), "utf8")); let meta = {};
      try { meta = JSON.parse(fs.readFileSync(path.join(a1, "video.json"), "utf8")); } catch {}
      if (VTK.texnologiya(x) || VTK.texnologiya(meta) || VTK.vaxtRedd(VTK.xeberSon(x, env))) return;
      VS.tez(true);   // ön konteyner yalnız təcili elementlərindir: Gemini (hal şəkilçisi düzəlişi) tez rejimdə
      const gx = await gramDuzelt(x, { env, f: globalThis.fetch, log });
      fs.writeFileSync(`${fayl}.gx`, JSON.stringify(gx));
      const net = networks(env).find(n => n.name === "instagram");
      if (!net) { log("instagram: ön konteyner — şəbəkə söndürülüb"); return; }
      if (!(await net.prepare(globalThis.fetch, log))) { log("instagram: ön konteyner — açar hazır deyil"); return; }
      const t0 = Date.now(), r = await net.post(postObj(x, meta), fs.readFileSync(path.join(a1, "video.mp4")), globalThis.fetch, log, async () => "", { konteynerYalniz: true });
      if (r?.ok && r.konteyner) { fs.writeFileSync(fayl, JSON.stringify({ id: r.konteyner, cap: r.cap, t: Date.now() })); log(`instagram: ön konteyner hazırdır (${Math.round((Date.now() - t0) / 1000)} s)`); }
      else log(`instagram: ön konteyner alınmadı — ${r?.skip || r?.error || "?"}`);
    } catch (e) { log(`instagram: ön konteyner xətası — ${String(e?.message || e).slice(0, 200)}`); }
    return;
  }
  if (cmd === "real") {
  const tfz = Date.now();
  process.on("exit", () => { try { require("fs").writeSync(1, `video: faza real kadr qapısı — ${((Date.now() - tfz) / 1000).toFixed(1)} s\n`); } catch {} });
    let x = null, m = null;
    try { x = JSON.parse(fs.readFileSync(path.join(a1, "xeber.json"), "utf8")); } catch {}
    try { m = JSON.parse(fs.readFileSync(path.join(a1, "video.json"), "utf8")); } catch {}
    const r = realQapi(x, m);
    output("ok", r.ok ? "1" : "0");
    if (r.ok) { console.log(`video: real kadr — keçdi (${r.sebeb})`); return; }
    console.log(`::error::video: real kadr — ${r.sebeb}; video heç bir şəbəkəyə getmir — ${S.clean(x?.title || "")}`);
    process.exitCode = 1;
    return;
  }
  if (cmd === "sahib-bitir") {
    const dir=a1||"video-out";
    let yeni=sahibIsBitdi(dir,state);
    if(process.env.HAL_baxis==="success" && process.env.HAL_baxis_lazim==="1"){
      const x=xeberOxu(dir);
      const qeyd=Object.values(state.pn||{}).findLast(e=>e.videoId===String(x.id)&&e.s==="şəxsi önizləmə hazırlanır");
      if(qeyd){
        qeyd.s="təsdiq gözləyir";
        const teklif=VTK.teklif(x);
        if(teklif)qeyd.teklif=teklif;
        yeni=true;
      }
    }
    if(yeni)writeState(stateFile,state);
    return;
  }
  if (cmd === "saxla") {
    // Son qapıda saxlanan video (dil və oxunuş qapısı, yad örtük, texniki yoxlama): namizəd ötürülənlərə yazılır. Yoxsa növbəti dövrədə
    // yenə o seçilir, yenə saxlanır və növbəni tutur (2026-11-29: eyni dünya videosu 14:48, 15:08 və 15:17 işlərində dalbadal seçildi,
    // hər dəfə «Yad örtük»də saxlandı — 13:47-dən sonra heç bir video getmədi). Hava videosu günə bağlıdır, nömrəsi yoxdur — yazılmır.
    const x = saxlananNamized(a1, state, now);
    if (x) (state.pn ||= {})[Math.floor(now / 1000)] = { n: [], tur: x.tur || "xeber", ...(x.tur === "kino" ? { id: x.id } : {}), s: `seçildi, son qapıda saxlandı — ${S.clean(x.title).slice(0, 80)}`, ...(Number(x.secildi) ? { sc: Number(x.secildi) } : {}) };
    if (x) { writeState(stateFile, state); console.log(`video: saxlanan namizəd ötürülənlərə yazıldı (bir də seçilməyəcək) — ${S.clean(x.title)}`); }
    else {
      console.log("video: saxlanan namizəd ötürülənlərə yazılmır (xeber.json oxunmadı, hava videosudur və ya yoxlama aləti işləməyib)");
      // Alət xətası (Gemini 503, dinləmə modeli): namizəd yanmır, amma seçimin nəticəsi (getmədi) pəncərə jurnalına düşür — fasilə
      // (sonVideo) və saatın sayı (saatBolgu sn) getməyən videonu gözləməsin (2026-12-07: iş 47825675829, «cavabda kadrlar yoxdur»).
      const y = secimNeticesi(a1, now);
      if (y) { (state.pn ||= {})[Math.floor(now / 1000)] = y; writeState(stateFile, state); console.log("video: seçim getmədi — nəticə yazıldı (fasilə və saatın sayı onu gözləmir)"); }
    }
    return;
  }
  if (cmd === "baxis") {
    await require("./video-baxis.cjs").goster(a1);
    return;
  }
  if (cmd === "paylas") {
    if (v2Canli()) { console.log("video v2 canlıdır — köhnə sistem paylaşmır"); return; }
    const secim = xeberOxu(a1);
    if (!VTK.avtomatikXeber(secim)) {
      output("blok","1");
      const t = Math.floor(now/1000);
      if (!secim.id || secim.dayan || VTK.texnologiya(secim)) return;
      // sq.baxis yalnız Telegram uğurla qəbul etdikdən sonra sahib-bitir tərəfindən yazılır.
      (state.pn ||= {})[t] = {n:[],videoId:String(secim.id),tur:secim.tur || "digər",s:"şəxsi önizləmə hazırlanır",sc:Number(secim.secildi)||t};
      writeState(stateFile,state);
      output("baxis","1");
      console.log("video: şəxsi önizləmə hazırlanır, avtomatik dərc bağlıdır");
      return;
    }
    if (secim.tecili || secim.xeberSon) VS.tez(true);   // təcili element: paylaşımdan əvvəlki Gemini düzəlişi (hal şəkilçisi) tez rejimdə
    const res = await paylas({ dir: a1, state, now });
    if (!res.blok && !res.dayan && !VTK.vaxtRedd(VTK.xeberSon(xeberOxu(a1)))) output("icaze", "1");
    // Uğursuz şəbəkəyə ikinci cəhd (f): «sonra göndər» modulu ilə — video-yeniden.yml FB/IG işi 15 dəqiqə sonra (tekrarPlanla).
    writeState(stateFile, state);   // Təkrar işi planlanmasa da uğurlu hesabların qeydi qalır.
    if (res.tekrarla?.length) {
      await tekrarPlanla({ state, x: xeberOxu(a1), nets: res.tekrarla, pt: Math.floor(now / 1000), cehd: 1, xeta: res.xeta, gozle: res.gozle, now });
      writeState(stateFile, state);
    }
    if (res.blok || res.dayan) output("blok", "1");
    if (res.failed.length) console.log("::warning::video: göndərilmədi — " + res.failed.join(", "));
    if ((res.failed.length && !res.posted.length) || res.dayan) process.exitCode = 1;
    return;
  }
  // Uğursuz şəbəkəyə təkrar cəhd (video-yeniden.yml FB/IG işi; video-sonra.cjs planlayır): tekrar <qovluq> <şəbəkə> <pn açarı> <cəhd>
  // <fərq.json>. Vəziyyət keşdən oxunur, əvvəl başqa işlərin fərqləri birləşdirilir (ilk cəhdin özününkü də), nəticə yalnız fərq kimi
  // yazılır (video-durum artefaktı) — növbəti seçən onu birləşdirir; keşə yazılmır (seçənin vəziyyətini üstələməsin). Alınmasa və bu
  // birinci cəhddirsə ikincisi planlanır (ən çox 2 — video-sonra.cjs FB_IG_CEHD).
  if (cmd === "tekrar") {
    if (v2Canli()) { console.log("video v2 canlıdır — köhnə sistem paylaşmır"); return; }
    const [pt, cehdS, cixis] = process.argv.slice(5), cehd = Number(cehdS) || 1, nets = String(a2 || "").split(/[\s,]+/).filter(Boolean), x = xeberOxu(a1);
    const gec = VTK.texnologiya(x) || VTK.vaxtRedd(VTK.xeberSon(x), now);
    if (gec) { console.log("video: təkrar — " + gec); output("var", "0"); output("blok", "1"); return; }
    await VDR.birlesdir({ state, now, ilk: true });
    const evvel = JSON.parse(JSON.stringify(state));
    if (state.pn?.[pt]?.videoId && state.pn[pt].videoId !== String(x.id)) throw new Error("Təkrar cəhdin jurnalı başqa videoya aiddir");
    if (process.env.VIDEO_SIFIRLA === "1") vezSifirla(state, nets, x?.id);
    let res = { posted: [], failed: [], tekrarla: nets, xeta: {} };
    // İlk işin nəticəsi (pn[pt]) vəziyyətdə olmalıdır: yoxdursa fərqi hələ birləşməyib — vəziyyətə güvənmək olmur (şəbəkənin yazısı) və
    // təkrarın fərqi bütöv yazı kimi gedib ilk işinkini üstələyərdi. Bu cəhd keçir, şəbəkələr növbəti cəhdə (ikincidən sonra — heç).
    const ilkTesdiq = a2 === "hamisi" && Boolean(process.env.VIDEO_TESDIQ);
    if (ilkTesdiq) res = await paylas({dir:a1,state,now});
    else if (!state.pn?.[pt]) console.log(`::warning::təkrar: ilk işin paylaşım nəticəsi (pn ${pt}) vəziyyətdə hələ yoxdur — bu cəhd keçir`);
    else res = await paylas({ dir: a1, state, now, tekrar: { nets, pt: Number(pt), cehd } });
    if (res.tekrarla?.length && VTK.xeberSon(x) != null) console.log("video: xəbər üçün gecikmiş təkrar planlanmır");
    else if (res.tekrarla?.length && cehd < 2) await tekrarPlanla({ state, x, nets: res.tekrarla, pt: ilkTesdiq ? Math.floor(now/1000) : Number(pt), cehd: ilkTesdiq ? 1 : cehd + 1, xeta: res.xeta || {}, gozle: res.gozle, now });
    else if (res.tekrarla?.length) console.log(`::warning::təkrar: ${res.tekrarla.join(", ")} — 2 cəhddən sonra da alınmadı (${S.clean(x?.title || "").slice(0, 80)}); gündəlik hesabatda «Təkrarla da alınmadı»`);
    const d = { v: 1, run: String(process.env.GITHUB_RUN_ID || ""), t: Math.floor(now / 1000), state: VDR.ferqOps(evvel, state).filter(op => !["fr", "sn", "sv", "xi"].includes(op.p[0])), gemini: null, iz: [] };
    if (cixis && d.state.length) { fs.mkdirSync(path.dirname(path.resolve(cixis)), { recursive: true }); fs.writeFileSync(cixis, JSON.stringify(d)); }
    output("var", d.state.length ? "1" : "0");
    if (res.blok || res.dayan) output("blok", "1");
    if (res.dayan || (res.failed.length && !res.posted.length) || (!state.pn?.[pt] && cehd >= 2)) process.exitCode = 1;
    return;
  }
  // Kadr yoxlaması (X, kanal, dünya videosu və mənbə videolu xəbər) 2026-11-27-dən seçimin içindədir (sec): əvvəlki ayrıca addımlar
  // («X: kadrları yoxla», «Kanal: kadrları yoxla») videonu rədd edəndə iş qırmızı olurdu və pəncərə boş qalırdı (iş 45960946624).
  console.error("İşlədilmə: sosial-video.cjs sec <news.json> <qovluq> | numune <xəbər.json> <qovluq> | numune-hava <open-meteo.json> <qovluq> | numune-maraqli <video.json> <qovluq> | paylas <qovluq> | saxla <qovluq>");
  process.exitCode = 2;
}

module.exports = { sahibYenile, tekrarBildir, saatHeddi, secimiQaytar, dogrulaSec, DOGRULA_CEHD, teciliSec, sahibIsBitdi, sahibBitmisIsare, kinoSec, basliqDuzelt, igKodla, igKodlaArgs, IG_720_BPS, vezSifirla, fbSinif, tekrarYaz, tekrarPlanla, platformaTekrar, kvotaTemp, evvelReddOf, hadiseIzi, hadiseTekrar, HADISE_H, HADISE_YENI_H, ortukluSec, sahibSec, sahibXeta, sahibMaxS, fbSerh, saxlananNamized, dustur, dusturOptions, saatBolgu, kadrTekrar, KI_H, zemanet, xidmetNov, xidmetReddi, options, kohne, geriAktiv, GERI_KOD, fbNovbe, fbGuclu, readState, due, vaxtLazim, pick, entry, tezeSira, birbasaSira, secEhtiyat, SEC_DIVAR_MS, networks, sec, paylas, fbText, igText, havaOptions, havaDue, havaHazirla, bakuClock,
  maraqliOptions, maraqliDue, maraqliSec, maraqliSay, maraqliKohne, cekisi, realKadr, realQapi, xidmetXeberi, REAL_YOX, qaynarOptions, qaynarAni, qaynarlar, qaynarDue, qaynarTetik, canliLent, dunyaSec, xSec, kanalSec, hadiseler, yasBasi, videoIpucu, oyunXeberi, nisansiz, ortukluSec,
  yasSetri, turkiyeOptions, turkiyeSay, turkiyeSira, turkiyeRedd, istiOptions, istiBudce, gozle, lentTezele, reelsTezele, ilkGor, teziKecid, sonVideo, secimNeticesi, SN_DEQ };
if (require.main === module) main().catch(e => { console.error(`video: ${String(e?.message || e)}`); process.exitCode = 1; });
