#!/usr/bin/env node
// «Son dəqiqə» kartı (sahib, 2026-11-30: «Niyə 30 dəq və 3 saat? Bu qəbuledilməzdir. Bunu əvvəl razılaşmışdıq ki, 1-2 dəqiqəyə
// verilməlidir.»). Real kadrlı video 5–8 dəqiqə çəkir (sosial-video.cjs); bu birinci pillədir: vacib hadisə saytın canlı lentində görünən
// kimi 1–2 dəqiqəyə hesablarda şəkilli kart. Tıxac kartının yolu ilə (tixac-paylas.cjs): başsız Chrome, Gemini və ffmpeg yoxdur.
//
// Necə işə düşür: xəbər işi (pipeline.sh son_deqiqe_loop, arxa planda, sürətli dövrədən ayrı) hər 20 saniyədə öz yerli lent faylına
// (latest.az.json — saytın dəqiqəlik kanalına gedən fayl) «yoxla» ilə baxır, şəbəkəsiz. Namizəd varsa son-deqiqe.yml-i dispatch edir;
// iş canlı lenti «live» budağından oxuyur, seçimi təkrar yoxlayır (vəziyyət «son-deqiqe» budağındadır) və paylaşır.
//
// Hansı xəbər (secim): saytın hadisə qrupları (sosial-video.cjs hadiseler — eyni hadisənin parçaları bir yerdə) və qaynar siqnal (qaynarAni:
// SON_DEQIQE_N (5) fərqli sayt SON_DEQIQE_DEQ (20) dəqiqə içində). Siqnal SON_DEQIQE_YAS_DEQ (15) dəqiqədən köhnədirsə getmir (köhnə xəbər
// yox). Yalnız 15 güclü istiqamətdən biri (qəza, yanğın, polis, hava hadisəsi, idman …; video-dil istiqamet); rəsmi tədbir (zeif),
// protokol və Prezident bölməsi (Zuğulba) yox; reklam/elan yox. Media qaydası (video-qayda.cjs) və saytın qaydası (policyViolation, qırmızı
// xətt 2) başlıq və xülasəyə tətbiq olunur; dil qapısının deterministik hissəsi (dil-yoxla.cjs, say qapısı da) başlığı yoxlayır.
// Azərbaycan hadisəsi (bölmə «dunya» deyil) birinci. Eyni hadisəyə bir kart (qrupun hər xəbəri və mövzusu yadda qalır, 24 saat).
// Qan qadağası: ölüm, yaralanma, qətl xəbərində hadisə yerinin şəkli kartda yoxdur (yalnız mətn); tanınmış adamın vəfatında portret olar.
// Kartda və post mətnində mənbə/kredit sətri yoxdur (sahib, 2026-11-29: «bizdən başqa heç bir hesabda olmur»); saytın xəbər səhifəsində qalır.
//
// Hara: Facebook səhifəsi (kart + mətn + xəbərin www.8ulduz.az keçidi + səhifə keçidi), Instagram hekayəsi, Telegram kanalı (gündə
// SON_DEQIQE_TG_GUNDE (5), gecə səssiz). Saatda SON_DEQIQE_SAATDA (3), gündə SON_DEQIQE_GUNDE (12), aralarında SON_DEQIQE_ARA_DEQ (10)
// dəqiqə. Gecə də işləyir (qaynar hadisə). Instagram: kartlar (tıxac + son dəqiqə) 24 saatda ən çox IG_KART_24 (36) — videolara 100-dən
// ən azı 64 yer qalır.
// Təkrar yoxdur: social.yml bu vəziyyəti oxuyub kartı gedən xəbəri öz paylaşım yaddaşına yazır (social-isaret) — eyni xəbər sonra
// Facebook/Telegram/Instagram-a ikinci dəfə link postu kimi getmir. Video yolu (sosial-video.cjs) dəyişmir: hadisənin real kadrlı
// videosu adi qaydada gedir, kart onu saxlamır.
// Söndürmə: Variables SON_DEQIQE=0. Gecikmə (saytda görünmə → platforma) vəziyyətdə və jurnalda.
// İstifadə: node son-deqiqe.cjs yoxla <latest.az.json> <yerli yaddaş.json>         → namizədin nömrəsi (stdout) və ya boş
//           node son-deqiqe.cjs gonder <latest.az.json> <vəziyyət> <yeni vəziyyət> [tixac paylas.json]
//           node son-deqiqe.cjs social-isaret <.social/posted.json> <vəziyyət>
//           node son-deqiqe.cjs sinaq <latest.az.json|URL> <qovluq> [nömrə]               (kart + mətn, heç nə paylaşmır)
"use strict";
const fs = require("node:fs"), path = require("node:path");
const S = require("./social.cjs");
const VS = require("./sosial-video.cjs");
const { dil } = require("./video-dil.cjs");
const VQ = require("./video-qayda.cjs");
const DY = require("./dil-yoxla.cjs");
const TP = require("./tixac-paylas.cjs");
const QD = require("./qadaga.cjs");

const FB_SEHIFE = "https://www.facebook.com/8ulduz.az";
const TG = "https://t.me/sekkizulduz_az";
const LOGO = path.join(__dirname, "../../assets/logo-kicik.png");
const IMG = "https://img.8ulduz.az/";
const num = (v, d) => (String(v ?? "").trim() !== "" && Number.isFinite(Number(v)) ? Number(v) : d);
const BAKU = 4 * 3600e3;
const bakuDay = t => new Date(t + BAKU).toISOString().slice(0, 10);
const bakuHour = t => new Date(t + BAKU).getUTCHours();
const bakuClock = t => new Date(t + BAKU).toISOString().slice(11, 16);
const AY = ["yanvar", "fevral", "mart", "aprel", "may", "iyun", "iyul", "avqust", "sentyabr", "oktyabr", "noyabr", "dekabr"];
const HEFTE = ["bazar", "bazar ertəsi", "çərşənbə axşamı", "çərşənbə", "cümə axşamı", "cümə", "şənbə"];
const bakuDate = t => { const d = new Date(t + BAKU); return `${d.getUTCDate()} ${AY[d.getUTCMonth()]}, ${HEFTE[d.getUTCDay()]}`; };
const json = r => (r?.json ? r.json().catch(() => ({})) : {});
const html = s => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
// Reklam, elan, xidmət: hadisə deyil.
const REKLAM = /reklam|\belan\b|endirim|kampaniya|aksiya|vakansiya|tender|müsabiqə elan|qeydiyyat başla|bilet satışı|promo/iu;
// Qan qadağası (sahib, 2026-11-27: meyit, qan, ölüm anı yox). Ölüm, yaralanma, qətl xəbərində hadisə yerinin (mənbənin) şəkli kartda
// göstərilmir. İstisna — tanınmış adamın vəfatı (nekroloq): şəkil onun portretidir, hadisə yeri deyil (koordinator, 2026-12-01).
const AGIR = /həlak|ölüb|öldü|ölən|ölüm|meyit|cəsəd|\bqan\b|qanl|yaral|qətl|öldür|intihar|bıçaq|güllə|xəsarət/iu;

// Vacib hadisə (koordinator, 2026-11-30: yanğın, qəza, partlayış, təbii fəlakət, ordu, böyük idman nəticəsi): video profilinin 15
// istiqamətindən yalnız hadisə olanları. «polis» (hər saxlanılma), «insan», «konsert», «turkiye», «texnologiya» və s. kart üçün çox genişdir
// (2026-11-27–30 arxivi: 15 istiqamətlə gündə 58–89 xəbər, aralarında «məşhurların narkotik testi», «İlon Maskın sərvəti»). Tanınmış adam
// yalnız vəfat xəbəri ilə; «ekstremal» yalnız təbii fəlakət sözləri ilə («rekord» hadisə deyil).
const HADISE = new Set(["ordu", "qeza", "hava", "yerli_idman"]);
const ORDU_HADISE = /şəhid|həlak|yaralan|yaralı|atəş|təxribat|toqquşma|hücum|partla|minaya|mina partla|itkin|vəfat|öldü|qəza|xəsarət/iu;
const VEFAT = /vəfat|dünyasını dəyiş|həyatını itir|dəfn olun|son mənzil/iu;
const FELAKET = /zəlzələ|təbii fəlakət|vulkan|tsunami|sunami|tornado|torpaq sürüşmə|daşqın|(?<!\p{L})sel(?:lər|ə|in|i)?(?!\p{L})/iu;
// Hadisə deyil: proqnoz, anons (gələcək zaman), ildönümü, köhnə hadisənin «sirri», sual başlıq, «adları», «vəziyyəti açıqlanıb».
const DEYIL = /\p{L}(?:acaq|əcək|acağı|əcəyi)(?!\p{L})|maarifləndir|təqsirləndiril|bəraət|məhkəmə|hökm oxun|ittiham|istintaq|cinayət iş|siyasi zəlzələ|roman(?:ı|ın)?(?!\p{L})|kitab|çap olun|sığorta|zərərini qarşıla|son vəziyyət|son durum|vəziyyəti necə|qəzaları:|müraciət|tövsiyə|çağırış|xəbərdarlıq ed|təhlükəsizliyinə dair|qaydalarına (?:əməl|riayət)|il (?:ötür|keçir|sonra|əvvəl)|ildönüm|xatirə|anım|keçiriləcək|olacaq|gözlənilir|yağacaq|çəkəcək|qarşılaşacaq|bu gün|sabahın|proqnoz|qasırğası|vəziyyəti (?:açıqlan|məlum)|ad(?:ı|ları?)(?:\s|$|\s*-)|açıqlama|anası|atası|danışdı|yenilən|təfərrüat|\?\s*$/iu;
// İdman: yalnız nəticə.
const NETICE = /qələbə|qalib|məğlub|heç-heçə|qazan|medal|çempion|finala|finalda|yüksəldi|vurdu|vurub|hesabla/iu;
// Xarici hadisə (bölmə «dunya» və ya başlıqda xarici ölkə/şəhər): yalnız təbii fəlakət. Azərbaycan hadisəsi birincidir; xarici müharibə və
// siyasət xəbəri hər saat var (arxivdə gündə 10+), kart üçün deyil. «Moskva prospekti» Bakıdadır: şəhər adı kimi yoxlanmır.
const XARICI = /(?<!\p{L})(?:ABŞ|Amerika|Rusiya|Ukrayna|[İI]ran|Türkiyə|[İI]srail|Qəzza|Gürcüstan|Ermənistan|Çin|Hindistan|Pakistan|Əfqanıstan|Yaponiya|Kamçatka|Alyaska|Myanma|Honduras|Nyu-York|Peru|Niger|Nigeriya|Konqo|[İI]ngiltərə|Britaniya|Almaniya|Fransa|[İI]taliya|[İI]spaniya|Qazaxıstan|Özbəkistan|Suriya|Livan|[İI]raq|Səudiyyə|Misir|Meksika|Braziliya|Kanada|Avstraliya|[İI]ndoneziya|Filippin|Koreya|Tayvan|Hörmüz|Kiyev|[İI]stanbul|Ankara|Tehran|Vaşinqton|London|Paris|Los-Anceles|Avropa|Qardaş ölkə|Kolumbiya|Sudan|Almatı|İslandiya|Islandiya|Kipr|İsveçrə|Isveçrə|Rumıniya|Şri-Lanka|Xamenei|Bolqarıstan|İrlandiya|Dublin|Florida|Texas|Havay|Hindistanda|Yunanıstan|Serbiya|Macarıstan|Çexiya|Avstriya|Niderland|Belçika|İsveç|Norveç|Finlandiya|Danimarka|Portuqaliya|Belarus|Moldova|Qırğızıstan|Tacikistan|Türkmənistan|Əfqan|Banqladeş|Nepal|Tailand|Vyetnam|Malayziya|Sinqapur|Argentina|Çili|Venesuela|Kuba|Nigeriya|Efiopiya|Keniya|Somali|Liviya|Tunis|Əlcəzair|Mərakeş|İordaniya|Küveyt|Qətər|Bəhreyn|Oman|Yəmən|BƏƏ|Dubay|Pekin|Tokio|Seul|Berlin|Roma|Madrid|Afina|Kiyev|Kyiv|Minsk|İrəvan|Yerevan|Astana|Daşkənd|Bişkek|Donetsk|Luhansk|Xarkov|Odessa|Kursk|Belqorod|Krasnoyarsk|Tolyatti|Samara|Novoşaxtinsk|Polşa|Kaliforniya|Ekvador|Mançester|Arsenal|Liverpul|Barselona|Real Madrid|Çelsi|Tottenhem|Bavariya|Yuventus)/u;
// Hadisə quruluşu (koordinator, 2026-12-01: iki yalançı kartdan sonra — FHN müraciəti, «“Əlbəttə, hərbçi!” – …» oçerki): başlıqda
// keçmiş zamanlı hadisə feli (baş verib, yanıb, toqquşub, həlak olub, partlayıb, vəfat edib, məğlub edib …) və ya hadisə adı (yanğın,
// qəza, partlayış, zəlzələ, daşqın) olmalıdır. Oçerk, müsahibə, rəy, şüar forması kart deyil: nida və ya sual, dırnaqla başlayan başlıq
// (dırnaqdakı qısa xüsusi ad — «“Qarabağ” …» — istisnadır), «X – Y» iki hissəli forma (birinci hissədə hadisə yoxdursa).
// Söndürmək (yalnız ölçü üçün): SON_DEQIQE_FEL=0.
// 7 günlük arxivin əl yoxlamasından sonra (PR cədvəli): «püskürdü», «həyatını itirib», «öldürdü», cəm («qazanıblar»), «… ölən və
// yaralananlar var», «bədbəxt hadisə» əlavə olundu — bunlarsız real hadisələr itirdi.
const FEL = /(?<!\p{L})(?:baş ver|yan|toqquş|həlak ol|partla|vəfat e[dt]|dünyasını dəyiş|həyatını itir|öl|öldür|aş|çırpıl|vur|xəsarət al|yaralan|boğul|zəhərlən|çök|düş|sürüş|uğra|tapıl|atəş aç|məğlub e[dt]|məğlub ol|qalib gəl|qalib ol|uduz|qazan|heç-heçə e[dt]|xilas e[dt]il|bıçaqlan|öldürül|güllələn|bat|devril|alovlan|dağıl|sıradan çıx|itkin düş|püskür)(?:ıb|ib|ub|üb|dı|di|du|dü|tı|ti|tu|tü|ılıb|ilib|ulub|ülüb|mış|miş|muş|müş)(?:lar|lər)?(?!\p{L})/iu;
const ISIM = /(?<!\p{L})(?:zəlzələ|yanğın|partlayış|qəza|daşqın|torpaq sürüşməsi|faciə|atışma|bədbəxt hadisə|ölən(?:lər)? (?:və yaralananlar )?var|yaralananlar var|xəsarət alan(?:lar)? var)/iu;
function hadiseQurulus(title) {
  const t = S.clean(title), var_ = s => FEL.test(s) || ISIM.test(s) || FEL.test(s.toLocaleLowerCase("az")) || ISIM.test(s.toLocaleLowerCase("az"));
  // Dırnaq içi sitatdır və ya addır: yoxlama dırnaqdan kənar mətndədir («"Naxçıvandan gəlmişik…" sözləri ilə yadda qalan qazi vəfat etdi»
  // — hadisədir; «“Əlbəttə, hərbçi!” – Bir ömrün ən doğru seçimi» — dırnaqdan kənarda hadisə yoxdur).
  const kenar = t.replace(/[«"“„][^«»"“”„]*[»"”“]/gu, " ").trim();
  if (/[!?]/.test(kenar)) return false;
  const hisse = kenar.split(/\s[–—]\s/u);
  if (hisse.length > 1 && !var_(hisse[0])) return false;
  return var_(kenar);
}
function vacib(title, D = dil()) {
  if (DEYIL.test(title) || DEYIL.test(title.toLocaleLowerCase("az"))) return "";   // JS-in /i-si «İ»-ni «i» saymır («YENİLƏNDİ»)
  if (process.env.SON_DEQIQE_FEL !== "0" && !hadiseQurulus(title)) return "";
  if (FELAKET.test(title)) return "felaket";
  if (XARICI.test(title)) return "";
  const ad = (D.re.guclu || []).filter(g => g.re.test(title)).map(g => g.ad);
  if (ad.includes("xarici_futbol")) return "";   // «Mançester Siti» – «Arsenal»: yerli idman deyil
  if (ad.includes("yerli_idman")) return NETICE.test(title) ? "yerli_idman" : "";
  // Ordu: yalnız real hadisə — «hərbçi», «əsgər» sözü tək başına oçerk və ya elan da ola bilər («“Əlbəttə, hərbçi!” – Bir ömrün ən
  // doğru seçimi», «Əsgərliyə gedəcək hər kəsə məcburi tələb», 01.12).
  if (ad.includes("ordu") && !ad.some(x => x !== "ordu" && HADISE.has(x)) && !ORDU_HADISE.test(title)) return "";
  if (ad.some(x => HADISE.has(x))) return ad.find(x => HADISE.has(x));
  if (ad.includes("taninmis") && VEFAT.test(title)) return "taninmis";
  return "";
}

function ayarlar(env = process.env) {
  return {
    on: env.SON_DEQIQE !== "0",
    // Sahib, 2026-12-01: «Son dəqiqə 1 sayt versə də olar» (əvvəl 20 dəqiqədə 5 sayt). Növ süzgəci, qaydalar və həddlər qalır.
    n: Math.max(1, num(env.SON_DEQIQE_N, 1)), deq: num(env.SON_DEQIQE_DEQ, 20), yasDeq: num(env.SON_DEQIQE_YAS_DEQ, 15),
    araDeq: num(env.SON_DEQIQE_ARA_DEQ, 10), saatda: num(env.SON_DEQIQE_SAATDA, 3), gunde: num(env.SON_DEQIQE_GUNDE, 12),
    tg: env.SON_DEQIQE_TG !== "0", tgGunde: num(env.SON_DEQIQE_TG_GUNDE, 5),
    hekaye: env.SON_DEQIQE_IG !== "0", igKart24: num(env.IG_KART_24, 36),
    fbN: num(env.SON_DEQIQE_FB_N, 1), payi: num(env.KART_LENT_PAYI, 0.1),
    // Vaciblik balı (bal): həddə yaxınlaşanda yalnız ən vacib — günün kartlarının yarısından sonra və Telegram-ın ilk 2-sindən sonra bal ≥ bu.
    vacibBal: num(env.SON_DEQIQE_VACIB_BAL, 7),
    // Tək saytlı adi xəbər (bal 2: «Çempionunun mülkü yandı», «Trampın kriptovalyutaları çökdü») kart deyil: ən az bal.
    minBal: num(env.SON_DEQIQE_MIN_BAL, 3), cokVacib: num(env.SON_DEQIQE_COK_VACIB, 9),
  };
}

function oxuVeziyyet(s, now) {
  s = s && typeof s === "object" ? s : {};
  const keep = Object.keys(s.gun || {}).sort().slice(-8);
  return {
    ids: Object.fromEntries(Object.entries(s.ids || {}).filter(([, t]) => now - t < 48 * 3600e3)),
    posts: (Array.isArray(s.posts) ? s.posts : []).filter(p => p && now - p.t < 48 * 3600e3),
    gun: Object.fromEntries(keep.map(k => [k, s.gun[k]])),
    gecikme: (Array.isArray(s.gecikme) ? s.gecikme : []).slice(-300),
  };
}

// Kartın mətni: saytdakı başlıq və 1–2 tam cümlə xülasə (mənbədə kəsilibsə yalnız tam cümlələr).
// Mənbəyə istinad cümləsi («Moderator.az "Haber Global"a istinadən xəbər verir ki, …») kartda yoxdur.
const ISTINAD = /xəbər verir|istinadən|məlumat verir ki|bildirir ki|xəbər verib ki|bu barədə/iu;
// Koordinator, 2026-12-01 (ilk kart: xülasə tək söz «Müğənni» idi): hadisənin bütün xəbərlərinin (qrupun) xülasələrindən ən dolğunu
// deterministik seçilir — yalnız tam cümlələr (ən azı 4 söz, sonu . ! ?), ən çox 260 simvol; ən uzunu birinci, dil qapısından (say qapısı
// da) keçən götürülür. Heç biri yoxdursa kartda xülasə sətri yoxdur (tək söz qoyulmur).
const TAM = c => /[.!?…]["»”')]*$/.test(c) && (c.match(/\p{L}+/gu) || []).length >= 4;

// Konkret subyekt (koordinator, 2026-12-01: «İkiqat olimpiya çempionu öldü» kartı oxucuya heç nə demirdi): mətndə ad, yer və ya qurum
// var — cümlənin (və ya « - », «:» ilə ayrılan hissənin) ilk sözündən başqa böyük hərfli söz, ilk sözdə yer şəkilçisi («Bakıda»,
// «Yevlaxdan»), qısaltma («FHN») və ya dırnaqdakı ad. «Tanınmış aktyor vəfat edib», «Ağır qəza baş verdi» — yoxdur.
const YERLIK = /\p{L}(?:da|də|dan|dən|nda|ndə|ndan|ndən)$/u;
function subyekt(metn) {
  const t = S.clean(metn);
  if (!t) return false;
  // Dırnaqda yalnız qısa xüsusi ad («Qarabağ», «Neftçi PFK»): şüar və ya nida yox («Əlbəttə, hərbçi!» — 01.12 12:52 kartı).
  if (/[«"“„]\p{Lu}[\p{L}\d .-]{1,30}[»"”“]/u.test(t)) return true;
  for (const hisse of t.split(/(?<=[.!?])\s+|\s[-–—:]\s|:\s/u)) {
    const w = hisse.split(/\s+/).map(x => x.replace(/[^\p{L}-]/gu, "")).filter(Boolean);
    for (let i = 0; i < w.length; i++) {
      if (/^\p{Lu}{2,}(?:-\p{L}+)?$/u.test(w[i]) && w[i].length <= 6) return true;   // FHN, DYP, ABŞ
      if (!/^\p{Lu}\p{Ll}/u.test(w[i])) continue;
      if (/-\p{Lu}/u.test(w[i])) return true;   // Los-Anceles, Nyu-York
      if (i > 0 || YERLIK.test(w[i].toLocaleLowerCase("az"))) return true;
    }
  }
  return false;
}
// «Publika.az xəbər verir ki, 1988-ci ildə …» — istinad girişi kəsilir, cümlənin özü qalır (ilk hərf böyük).
const GIRIS = /^[^!?]{0,80}?(?:xəbər verir|məlumat verir|bildirir|xəbər verib|məlumat verib) ki,?\s+/u;   // nöqtə olar: «Publika.az xəbər verir ki»
const girissiz = c => { const t = c.replace(GIRIS, ""); return t === c ? c : t.charAt(0).toLocaleUpperCase("az") + t.slice(1); };
function xulaseOf(a) {
  const s = S.sentences(a?.summary, 600, true) || S.sentences(a?.summary, 600);
  const cumleler = (s || "").split(/(?<=[.!?])\s+(?=\p{Lu})/u).map(girissiz).filter(c => c && TAM(c) && !ISTINAD.test(c));
  let out = "";
  for (const c of cumleler) { if ((out + " " + c).trim().length > 260) break; out = (out + " " + c).trim(); }
  return out && out !== S.clean(a?.title) ? out : "";
}
function xulase(a, diger = [], D = dil()) {
  const title = S.clean(a?.title), seen = new Set(), list = [];
  for (const x of [a, ...diger]) { const t = xulaseOf(x); if (t && !seen.has(t)) { seen.add(t); list.push({ t, menbe: S.clean(x?.summary) }); } }
  list.sort((x, y) => y.t.length - x.t.length);
  for (const c of list) {
    if (!DY.varmi(D.kod)) return c.t;
    let r = null;
    try { r = DY.metnYoxla({ basliq: title, metn: c.t, menbe: `${c.menbe}\n${title}` }, { dil: D.kod }); } catch { r = { kecir: false }; }
    if (!r || r.kecir) return c.t;
  }
  return "";
}

// Qrupun nümayəndəsi: öz sətri + qrupun digər xəbərlərinin mənbələri (kartdakı «Mənbələr» bütün hadisəni göstərir).
function birlesik(x, uzv) {
  const seen = new Set([x.a.source, ...(x.a.alts || []).map(y => y?.source)].map(v => S.clean(v).toLocaleLowerCase("az"))), add = [];
  for (const o of uzv) for (const y of [o.a, ...(o.a.alts || [])]) {
    const k = S.clean(y?.source).toLocaleLowerCase("az");
    if (k && !seen.has(k)) { seen.add(k); add.push({ source: y.source, sourceUrl: y.sourceUrl, title: y.title }); }
  }
  return add.length ? { ...x.a, alts: [...(x.a.alts || []), ...add] } : x.a;
}
// Bir hadisənin qiyməti: null (getmir) və ya { a, uzv, an, say, sebeb }.
function hadiseQiymeti(g, now, o, policy, D = dil()) {
  if (g.prez) return { yox: "Prezident bölməsi" };
  const an = VS.qaynarAni(g.uzv, { n: o.n, deq: o.deq });
  if (!an) return null;
  if (now - an.siqnal > o.yasDeq * 60e3) return { yox: `siqnal köhnədir (${Math.round((now - an.siqnal) / 60e3)} dəq)` };
  const x = g.uzv.find(u => u.a.category !== "prezident") || g.uzv[0], a = birlesik(x, g.uzv), title = S.clean(a.title), sum = xulase(a, g.uzv.map(u => u.a).filter(y => y !== x.a), D);
  const metn = `${title} ${S.clean(a.summary)}`;
  if (a.category === "prezident" || D.re.protokol.test(title)) return { yox: "protokol" };
  if (D.re.zeif?.test(title)) return { yox: "rəsmi tədbir" };
  if (REKLAM.test(metn)) return { yox: "reklam/elan" };
  if (D.re.xidmetHava?.test(title) || D.re.xidmetTixac?.test(title) || D.re.xidmetValyuta?.test(title)) return { yox: "xidmət xəbəri (hava/tıxac/məzənnə)" };
  const nov = a.category === "dunya" && !FELAKET.test(title) ? "" : vacib(title, D);
  if (!nov) return { yox: "vacib hadisə növü deyil" };
  // Başlıqda ölkə yoxdur, amma xəbər xaricdəndir («Ağır qəza baş verdi - 10 nəfər yaralandı» — xülasə: «Türkiyənin Elazığ vilayətində…»,
  // 2026-11-30 Linux sınağı): xülasənin ilk cümləsi də yoxlanır. Xaricdən yalnız təbii fəlakət.
  const ilk = S.clean(a.summary).split(/(?<=[.!?])\s+/)[0] || "";
  if (nov !== "felaket" && XARICI.test(ilk)) return { yox: "xarici hadisə" };
  const mq = VQ.yoxla([title, sum].filter(Boolean).join(". "), D);
  if (mq) return { yox: `media qaydası: ${mq}` };
  if (policy({ ...a, summary: sum || a.summary })) return { yox: "saytın qaydası" };
  if (DY.varmi(D.kod)) {
    let r = null;
    try { r = DY.metnYoxla({ basliq: title, metn: sum, menbe: `${S.clean(a.summary)}\n${title}` }, { dil: D.kod, baglam: S.clean(a.source) }); } catch (e) { r = { kecir: false, sebeb: `yoxlama alınmadı (${e.message})` }; }
    if (r && !r.kecir) return { yox: `dil: ${r.sebeb}` };
  }
  const az = a.category !== "dunya" && !XARICI.test(`${title} ${ilk}`);
  return { a, uzv: g.uzv, an, say: an.say, sum, nov, az, subyekt: subyekt(title) || subyekt(sum), bal: bal({ say: an.say, nov, az, agir: AGIR.test(`${title} ${sum}`) }) };
}

// Vaciblik balı (sahib, 2026-12-01: tək mənbə ilə namizəd çoxalır; limitə çatanda ən vacibi): sayt sayı (ən çox 6) + ağır hadisə
// (ölüm, yaralanma; 3) + təbii fəlakət (3) + Azərbaycan (1). Tək saytlı adi Azərbaycan qəzası 2, beş saytlı ölümlü qəza 9.
const bal = ({ say, nov, az, agir }) => Math.min(say || 1, 6) + (agir ? 3 : 0) + (nov === "felaket" ? 3 : 0) + (az ? 1 : 0);

// Hadisənin yeri: başlığın ilk sözünün kökü («Yevlaxda» → «yevla»). Eyni yerdə eyni növ hadisə 3 saat içində davamdır (2026-11-30 arxivi:
// «Yevlaxda qəza» dörd başlıqla — toqquşma, yaralıların vəziyyəti, adları — mövzu qaydası onları birləşdirmirdi).
const yer = title => (S.clean(title).match(/^\p{Lu}\p{Ll}{3,}/u)?.[0] || "").toLocaleLowerCase("az").slice(0, 5);

// Bu anda paylaşılacaq hadisə → { post } və ya { yox, redd: [...] }.
function secim(articles, now, st, o, policy = () => false, D = dil()) {
  if (!o.on) return { yox: "söndürülüb (SON_DEQIQE=0)" };
  const topics = st.posts.map(p => p.topic).filter(Boolean), redd = [], ok = [];
  // Eyni yerdə eyni növ hadisə: 6 saat (Bakı və «Azərbaycanda» — çox hadisə olur — 3 saat); təbii fəlakət yerindən asılı olmayaraq 2 saatda
  // bir (7 günlük arxiv: eyni qəzanın davamları əsasən 3,5–5,5 saat sonra gəlir; 12 saat eyni rayonun iki fərqli qəzasını da birləşdirirdi —
// Astara 4 saat, Lənkəran 9,5 saat ara ilə; eyni zəlzələ başqa yer adı ilə 10 dəqiqə sonra gəlirdi).
  const yerdə = (title, nov) => st.posts.some(p => (p.nov === nov && now - p.t < (nov === "felaket" ? 2 : 0) * 3600e3)
    || (p.yer && p.yer === yer(title) && p.nov === nov && now - p.t < (["bakıd", "azərb"].includes(p.yer) ? 3 : 6) * 3600e3));
  for (const g of VS.hadiseler(articles, now, { maxAgeH: 3, from: 0, to: 23 }, D)) {
    if (g.uzv.some(x => st.ids[x.a.id] || st.ids[S.titleKey(x.a)])) continue;
    if (g.uzv.some(x => topics.some(t => S.sameTopic(t, x.t)))) continue;
    const q = hadiseQiymeti(g, now, o, policy, D);
    if (!q) continue;
    if (q.yox) { redd.push(`${q.yox}: ${S.clean(g.uzv[0].a.title).slice(0, 90)}`); continue; }
    if (q.bal < o.minBal) { redd.push(`bal ${q.bal} < ${o.minBal} (tək sayt, ağır deyil): ${S.clean(q.a.title).slice(0, 90)}`); continue; }
    if (yerdə(S.clean(q.a.title), q.nov)) { redd.push(`eyni yerdə eyni növ hadisə 3 saat içində: ${S.clean(q.a.title).slice(0, 90)}`); continue; }
    ok.push(q);
  }
  ok.sort((x, y) => y.bal - x.bal || Number(y.az) - Number(x.az) || y.an.siqnal - x.an.siqnal);
  if (!ok.length) return { yox: "vacib hadisə yoxdur", redd };
  const q = ok[0], day = bakuDay(now), g = st.gun[day] || {}, last = st.posts.reduce((m, p) => Math.max(m, p.t), 0);
  const title = S.clean(q.a.title);
  if (last && now - last < o.araDeq * 60e3) return { yox: `${title}: son kart ${Math.round((now - last) / 60e3)} dəq əvvəl (ara ${o.araDeq})`, redd, q };
  const saatda = st.posts.filter(p => now - p.t < 3600e3).length;
  if (saatda >= o.saatda) return { yox: `${title}: saatlıq hədd (${o.saatda})`, redd, q };
  // Tək mənbə ilə namizəd gündə 50–90-dır (27–30.11 arxivi): günün büdcəsi gecə və səhər tükənməsin — saatın 2-ci, 3-cü kartı və
  // gecə (Bakı 00–07) yalnız vacib hadisə (bal ≥ vacibBal).
  if (saatda >= 1 && q.bal < o.vacibBal) return { yox: `${title}: bu saat kart var — yalnız ən vacib (bal ${q.bal} < ${o.vacibBal})`, redd, q };
  if (bakuHour(now) < 7 && q.bal < o.vacibBal) return { yox: `${title}: gecə — yalnız ən vacib (bal ${q.bal} < ${o.vacibBal})`, redd, q };
  // Gün boyu tempo: Bakı 07–23 arası büdcə bərabər paylanır (10:00-da ~3, 14:00-da ~6, 18:00-da ~9); tempodan qabağa yalnız çox vacib.
  const h = bakuHour(now), temp = Math.max(1, Math.ceil(o.gunde * Math.min(1, Math.max(0, h - 6) / 17)));
  if ((g.post || 0) >= temp && q.bal < o.cokVacib) return { yox: `${title}: günün tempi (${g.post}/${temp} saat ${h}:00-da) — yalnız çox vacib (bal ${q.bal} < ${o.cokVacib})`, redd, q };
  if ((g.post || 0) >= o.gunde) return { yox: `${title}: gündəlik hədd (${o.gunde})`, redd, q };
  if ((g.post || 0) >= o.gunde / 2 && q.bal < o.vacibBal) return { yox: `${title}: günün yarısı dolub (${g.post}/${o.gunde}) — yalnız ən vacib (bal ${q.bal} < ${o.vacibBal})`, redd, q };
  // Sahib (2026-11-30): «Əsas baxılan real kadrlı videolardır. Bizdə də 90 faizdən çox belə videolar olmalıdır, lakin 1 dəqiqəyə».
  // Kart köməkçidir: Telegram və Instagram hekayəsi. Facebook lentinə (SON_DEQIQE_FB_N sayt, 2026-12-01-dən 1 — lent payı 10% onsuz da qoruyur) yalnız
  // hadisənin real kadrlı videosu gözlənilmirsə (qrupda videolu mənbə yoxdur — video işi onu tez hazırlayacaq, lentə video gedəcək).
  // Instagram lentinə kart getmir. Lentdə kartların payı 10%-dən az (lentPayi, paylaşanda yoxlanır).
  const nets = [];
  if (o.tg && (g.telegram || 0) < o.tgGunde && ((g.telegram || 0) < 2 || q.bal >= o.vacibBal)) nets.push("telegram");
  if (o.hekaye) nets.push("hekaye");
  const videolu = q.uzv.some(x => VS.videoIpucu(x.a));
  if (q.say >= o.fbN && !videolu) nets.push("facebook");
  if (!nets.length) return { yox: `${title}: Telegram həddi dolub, hekayə söndürülüb, lent üçün az vacib`, redd, q };
  return { post: { t: now, day, ...q, title, nets }, redd };
}

const igKartSay = TP.igKartSay;   // tıxacla ortaq sayğac (tixac-paylas.cjs)

const kecid = a => S.shareUrl(a);
function metn(post, net) {
  const a = post.a, sum = post.sum, url = kecid(a), bas = `🔴 Son dəqiqə · ${bakuClock(post.t)}`;
  if (net === "telegram") return `<b>${html(bas)}</b>\n\n<b>${html(S.noLinks(post.title))}</b>${sum ? `\n\n${html(S.noLinks(sum))}` : ""}\n\n👉 Ətraflı: ${url}\n🔔 Kanalın bildirişini açın — vacib hadisəni ilk siz bilin.`;
  return `${bas}\n\n${post.title}${sum ? `\n\n${sum}` : ""}\n\n👉 Ətraflı: ${url}\n👍 Səhifəni izləyin — vacib hadisə ilk sizə gəlsin: ${FB_SEHIFE}\n🔔 Telegram: ${TG}`;
}

const sekil = a => (/^https:\/\/\S+$/.test(String(a?.imageUrl || "")) && !/\.(svg|gif)(?:[?#]|$)/i.test(a.imageUrl) ? `${IMG}?url=${encodeURIComponent(a.imageUrl)}&w=960&we&output=webp&q=70` : "");
// Liqatura yoxdur: «fi» i-nin nöqtəsini udur və «filmi» «fılmi» oxunur (2026-11-30, video kadrı, iş 46482747508).
function kartHtml(post, size = "lent") {
  const story = size === "hekaye", W = 1080, H = story ? 1920 : 1350, k = story ? 1 : 0.8, px = n => `${Math.round(n * k)}px`;
  let logo = "";
  try { logo = `data:image/png;base64,${fs.readFileSync(LOGO).toString("base64")}`; } catch {}
  const img = post.nov !== "taninmis" && AGIR.test(`${post.title} ${post.sum}`) ? "" : sekil(post.a);
  // Şəkilsiz kartda başlıq böyükdür, şəkilsiz və xülasəsiz kartda daha böyük: məzmun kartın ortasındadır (.wrap), boşluq qalmır.
  const tl = post.title.length, bos = !img && !post.sum;
  const ts = bos ? (tl < 40 ? 118 : tl < 70 ? 100 : tl < 110 ? 86 : 72) : (tl > 140 ? 54 : tl > 100 ? 62 : tl > 70 ? 70 : 78) + (!img ? (story ? 12 : 6) : 0);
  return `<!doctype html><html lang="az"><head><meta charset="utf-8"><style>
*{box-sizing:border-box;margin:0;padding:0;font-variant-ligatures:none;font-feature-settings:"liga" 0,"clig" 0}
html,body{width:${W}px;height:${H}px;overflow:hidden}
body{background:linear-gradient(170deg,#0b1220 0%,#111827 55%,#1a1020 100%);color:#f8fafc;font-family:"Roboto","DejaVu Sans","Liberation Sans","Noto Sans","Segoe UI",Arial,sans-serif;
  display:flex;flex-direction:column;padding:${story ? "190px 64px 230px" : "56px 56px 48px"}}
.wrap{flex:1;min-height:0;overflow:hidden;display:flex;flex-direction:column;justify-content:center}.in{transform-origin:0 0}
.top{display:flex;justify-content:space-between;align-items:center}
.logo img{height:${px(76)};display:block}
.live{background:#dc2626;border-radius:999px;padding:${px(12)} ${px(28)};font-weight:800;font-size:${px(34)};letter-spacing:2px;display:flex;align-items:center;gap:${px(14)}}
.live:before{content:"";width:${px(18)};height:${px(18)};border-radius:50%;background:#fff}
.when{font-size:${px(38)};color:#94a3b8;margin-top:${px(40)}}
.pic{margin-top:${px(28)};width:100%;aspect-ratio:16/9;border-radius:${px(28)};background:#1f2937;object-fit:cover;display:block}
h1{font-size:${px(ts)};font-weight:800;line-height:1.12;margin-top:${px(30)};border-left:${px(14)} solid #dc2626;padding-left:${px(28)}}
.sum{font-size:${px(38)};line-height:1.35;color:#cbd5e1;margin-top:${px(26)}}
.foot{margin-top:auto;display:flex;justify-content:space-between;align-items:flex-end;padding-top:${px(24)}}
.cta{font-size:${px(46)};font-weight:800;color:#fbbf24}
.cta small{display:block;font-size:${px(30)};font-weight:400;color:#cbd5e1;margin-top:${px(6)}}
</style></head><body>
<div class="top"><div class="logo">${logo ? `<img src="${logo}" alt="">` : `<b style="color:#f59e0b;font-size:60px">8ulduz.az</b>`}</div><div class="live">SON DƏQİQƏ</div></div>
<div class="wrap"><div class="in">
<div class="when">${bakuClock(post.t)} · ${html(bakuDate(post.t))}</div>
${img ? `<img class="pic" src="${html(img)}" data-o="${html(post.a.imageUrl)}" alt="" referrerpolicy="no-referrer" onerror="if(this.dataset.o){this.src=this.dataset.o;this.dataset.o=''}else this.remove()">` : ""}
<h1>${html(post.title)}</h1>
${post.sum ? `<div class="sum">${html(post.sum)}</div>` : ""}
</div></div>
<div class="foot"><div class="cta">8ulduz.az<small>ətraflı və bütün xəbərlər</small></div></div>
<script>
window.fit = () => { const w = document.querySelector(".wrap"), c = document.querySelector(".in");
  for (let k = 1; k > 0.55; k -= 0.03) { c.style.width = 100 / k + "%"; c.style.transform = "scale(" + k + ")"; if (c.offsetHeight * k <= w.clientHeight) return k; } };
</script></body></html>`;
}

// Tək mənbəli xəbər səhv çıxa bilər (sahib, 2026-12-01: «1 sayt versə də olar»; koordinator: saytdan çıxarılsa kart da silinsin).
// Kartın xəbəri (qrupun hər nömrəsi və ünvanı) redaksiyanın silinənlər siyahısındadırsa (lentin «removed»-i), mənbədə ölü keçiddirsə
// («dead»: 404/410) və ya saytın qaydası onu indi rədd edirsə (content_policy yeniləndi) — Telegram mesajı, Facebook postu və Instagram
// hekayəsi silinir, səbəb və nəticə jurnala və vəziyyətə yazılır. Bir dəfə (p.silindi).
function silinmeli(p, lent, policy) {
  const rem = Object.values(lent?.removed || {}), ids = new Set(rem.flatMap(r => [r?.id, ...(r?.ids || [])]).filter(Boolean));
  const urls = new Set([...rem.flatMap(r => r?.urls || []), ...(Array.isArray(lent?.dead) ? lent.dead : [])]);
  if ([p.id, ...(p.ids || [])].some(id => ids.has(id))) return "redaksiya xəbəri saytdan çıxarıb";
  if ((p.urls || []).some(u => urls.has(u))) return "mənbədə xəbər silinib (ölü keçid)";
  if (p.a && policy(p.a)) return "saytın qaydası indi rədd edir";
  return "";
}
async function silmeler({ st, lent, policy, net, log, now, elle = new Set() }) {
  for (const p of st.posts) {
    if (p.silindi || !(p.tg || p.fb || p.igId)) continue;
    // Əl ilə silmə (iş axınının el_sil girişi, kartın nömrəsi): sahibin göstərişi ilə — məs. 01.12-nin üç yalançı kartı («Sil»).
    const sebeb = elle.has(p.id) ? "sahibin göstərişi ilə (əl ilə silmə)" : silinmeli(p, lent, policy);
    if (!sebeb) continue;
    const res = [], safe = pr => pr.catch(e => ({ ok: false, error: String(e?.message || e).slice(0, 200) }));
    if (p.tg && net.has.telegram) res.push(["telegram", await safe(net.telegramSil(p.tg.chat, p.tg.msg))]);
    if (p.fb && net.has.facebook) res.push(["facebook", await safe(net.metaSil(p.fb))]);
    if (p.igId && net.has.facebook) res.push(["instagram hekayə", await safe(net.metaSil(p.igId))]);
    p.silindi = { t: now, sebeb, n: res.map(([n, r]) => `${n}:${r.ok ? "ok" : r.error}`) };
    const g = st.gun[bakuDay(now)] ||= {}; g.silindi = (g.silindi || 0) + 1;
    log(`son-dəqiqə: SİLİNDİ — ${(p.title || p.id).slice(0, 100)}: ${sebeb} → ${res.map(([n, r]) => `${n} ${r.ok ? "✓" : `✗ ${r.error}`}`).join(" · ") || "paylaşım yox idi"}`);
  }
}

// Ehtiyat xülasə: hadisənin ilk iki mənbə səhifəsi (paralel, hər biri ≤ 4 s) — naşirin təsviri və abzasları (social.cjs describe, saytın
// qaydası ilə), sonra eyni tam cümlə, istinad və dil/say qapısı qaydası (xulase).
async function ehtiyat(post, f, policy) {
  const urls = [...new Set(post.uzv.map(x => x.a.sourceUrl).filter(u => /^https?:\/\//.test(String(u || ""))))].slice(0, 2);
  const pages = await Promise.all(urls.map(u => f(u, { headers: { "user-agent": "Mozilla/5.0 (compatible; 8ulduz-bot; +https://8ulduz.az/)" }, signal: AbortSignal.timeout(4000) })
    .then(r => (r?.ok && r.text ? r.text() : ""), () => "").catch(() => "")));
  for (const page of pages) {
    if (!page) continue;
    const d = S.describe(post.a, page, policy), t = d && xulase({ ...post.a, summary: d });
    if (t) return { t, d: d.slice(0, 600) };
  }
  return null;
}

// Semantik qapı: «Bu xəbər indi baş vermiş konkret hadisədirmi?» — bütün deterministik süzgəclərdən sonra, kart namizədinə bir dəfə.
// Gemini Decision API (/v1beta/decisions, gemini-decision-1; eyni açar, ayrıca pulsuz pay — gündə 10 000, əsas Gemini payına dəymir).
// İki sual: hadisə (qəza, yanğın, partlayış, fəlakət, ölüm, silahlı hücum, idman nəticəsi) və qeyri-hadisə (məhkəmə, müraciət,
// oçerk, müsahibə, anons/proqnoz, xatırlatma, davam xəbəri); bal = hadisə − qeyri-hadisə ≥ SON_DEQIQE_SEMANTIK (0,45).
// Hədd 160 əl ilə etiketlənmiş xəbərlə seçilib (7 günlük arxiv + 01.12-nin 3 yalançı kartı, PR cədvəli): yalançı 0, real itki 3 (biri — eyni
// hadisənin ikinci başlığı); ehtiyat payı kiçikdir (ən yüksək qeyri-hadisə 0,449). Gecikmə median 0,2 s. Decision cavab verməsə ehtiyat — Gemini modeli (bəli/xeyr); o da alınmasa kart getmir.
const DECISION = "https://generativelanguage.googleapis.com/v1beta/decisions";
const SEMANTIK_SUAL = {
  hadise: { type: "noul", instructions: "Does this news item report a specific event that has just happened: an accident, a fire, an explosion, a natural disaster, a death, an armed attack or fighting, or a sports result?" },
  deyil: { type: "noul", instructions: "Is this news item a court case, an appeal or warning by an agency, a feature story, an interview or opinion, an announcement or forecast, a reminder or anniversary, or a follow-up to an earlier event?" },
};
async function semantikQapi(post, env = process.env, f = globalThis.fetch, nowFn = Date.now) {
  if (env.SON_DEQIQE_SEMANTIK === "0") return { kecir: true, izah: "söndürülüb (SON_DEQIQE_SEMANTIK=0)" };
  const key = env.GEMINI_API_KEY, hedd = num(env.SON_DEQIQE_SEMANTIK, 0.45);
  if (!key) return { kecir: false, izah: "GEMINI_API_KEY yoxdur — kart getmir" };
  const text = `Azerbaijani news item.\nHeadline: ${post.title}\n${post.sum || S.clean(post.a.summary) ? `Summary: ${(post.sum || S.clean(post.a.summary)).slice(0, 400)}\n` : ""}`;
  const t0 = nowFn();
  try {
    const r = await f(DECISION, { method: "POST", headers: { "x-goog-api-key": key, "content-type": "application/json" }, signal: AbortSignal.timeout(8000),
      body: JSON.stringify({ model: "gemini-decision-1", input: [{ type: "text", text }], questions: SEMANTIK_SUAL }) });
    const j = await json(r), h = j?.answers?.hadise?.noul, d = j?.answers?.deyil?.noul;
    if (typeof h === "number" && typeof d === "number") {
      const bal = h - d;
      return { kecir: bal >= hedd, bal, izah: `Decision hadisə ${h.toFixed(2)} − qeyri-hadisə ${d.toFixed(2)} = ${bal.toFixed(2)} ${bal >= hedd ? "≥" : "<"} ${hedd} (${nowFn() - t0} ms)` };
    }
  } catch {}
  // Ehtiyat: Gemini modeli bəli/xeyr cavabı ilə (əsas paydan bir sorğu).
  // İkinci açar (gemini-say.cjs acarlar; sahib, 2026-12-03): yalnız birinci açar 429 «günlük limit» verəndən sonra; dəftərdə « (açar 2)».
  // Gemini kvota dəftəri (koordinator, 2026-12-03): sorğu video xəttinin dəftərinə düşür (iş axını «video-durum» fərqi edir); 429 «günlük
  // limit» modeli limiti ilə bitmiş yazır. Dəftər yalnız GEMINI_SAY_FAYL verilibsə.
  const model = env.GEMINI_MODEL || "gemini-flash-lite-latest", t1 = nowFn();
  const GS = require("./gemini-say.cjs");
  const prompt = `${text}\nQuestion: Does this news item report a specific event that has just happened (an accident, a fire, an explosion, a natural disaster, a death, an armed attack or fighting, or a sports result)? A court case, an appeal or warning by an agency, a feature story, an interview, an announcement, a forecast, a reminder or a follow-up story is NOT such an event. Answer with exactly one word: YES or NO.`;
  // Gemma ehtiyatı (koordinator, 2026-12-06): lite cavab verməsə (günlük limit, 5xx, vaxt aşımı) bəli/xeyr açıq Gemma modelinə gedir —
  // ayrıca böyük pay (gündə ~14 400), eyni açar. 2026-12-02 axşamı Gemini bitəndə kartın semantik qapısının ehtiyatı da bitirdi. Yalnız
  // bəli/xeyr sualıdır (kartın mətnini model yazmır — o saytın xəbəridir və dil qapısından keçib: hadiseQiymeti, ehtiyat xülasə). Gemma
  // yavaşdır: bir sorğuya SD_GEMMA_MS (40 s), hamısına SD_GEMMA_BUTCE_MS (60 s) — kart 1–2 dəqiqəyə getməlidir. Söndürmək: GEMINI_GEMMA=0.
  // Ortaq VS.gemini işlənmir: JSON rejimi, model siyahısı sorğusu və 10 s-lik təkrarları bu bir sözlük sual üçün yavaşdır.
  const gemmalar = env.GEMINI_GEMMA === "0" ? [] : require("./video-ssenari.cjs").FALLBACK_GEMMA;
  let gemmaT0 = null;
  for (const mdl of [model, ...gemmalar]) {
    const gemma = /^gemma-/.test(mdl);
    if (gemma) {
      gemmaT0 ??= nowFn();
      if (nowFn() - gemmaT0 > num(env.SD_GEMMA_BUTCE_MS, 60000)) break;
    }
    for (const { key: kAcar, n } of GS.acarlar(key, env)) {
      const ad = GS.acarAdi(mdl, n);
      let gunluk = false;
      try {
        const r = await f(`https://generativelanguage.googleapis.com/v1beta/models/${mdl}:generateContent`, { method: "POST", headers: { "x-goog-api-key": kAcar, "content-type": "application/json" },
          signal: AbortSignal.timeout(gemma ? num(env.SD_GEMMA_MS, 40000) : 15000), body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }], generationConfig: { temperature: 0, maxOutputTokens: gemma ? 20 : 5 } }) });
        const j = await json(r), cav = String(j?.candidates?.[0]?.content?.parts?.[0]?.text || "").trim().toUpperCase().replace(/^[^A-Z]+/, "");
        if (r.status === 429) {
          const v = (j?.error?.details || []).flatMap(d => d?.violations || []);
          gunluk = v.some(x => /PerDay/i.test(x?.quotaId || ""));
          if (gunluk && env.GEMINI_SAY_FAYL) GS.bitdi(ad, v.map(x => x?.quotaValue).find(Boolean) || "", { env });
        } else if (r.ok && env.GEMINI_SAY_FAYL) GS.qeyd(n === 2 ? GS.acarAdi(String(j?.modelVersion || mdl), 2) : String(j?.modelVersion || mdl), { env, kim: ["son-deqiqe.cjs:semantikQapi"] });
        if (/^(YES|NO)/.test(cav)) return { kecir: cav.startsWith("YES"), izah: `Decision cavab vermədi; ehtiyat ${mdl}${gemma ? " — GEMMA" : ""}${n === 2 ? " — AÇAR 2" : ""}: ${cav.slice(0, 3)} (${nowFn() - t1} ms)` };
      } catch {}
      if (!gunluk) break;   // ikinci açar yalnız birincinin günlük limitindən sonra
    }
  }
  return { kecir: false, izah: "Decision və ehtiyat model (Gemma daxil) cavab vermədi — kart getmir" };
}

// Bir dövrə: seçim, kart, paylaşım. Heç vaxt atmır; vəziyyəti qaytarır. gordu: hadisənin saytın canlı lentində görüldüyü an (dispatch-in
// «gordu» girişi, yoxdursa lentin updatedAt-ı) — gecikmə ondan sayılır.
async function gonder({ articles, now, gordu, state, tixacState = {}, lent = {}, elSil = [], env = process.env, f = globalThis.fetch, log = console.log, renderFn = TP.render, nowFn = Date.now, policy = () => false }) {
  const o = ayarlar(env), st = oxuVeziyyet(state, now);
  const elle = new Set(elSil);
  for (const id of elle) if (!st.posts.some(p => p.id === id)) log(`son-dəqiqə: əl ilə silmə — ${id} vəziyyətdə yoxdur (son 48 saatın kartı deyil)`);
  await silmeler({ st, lent, policy, net: TP.sebekeler(env, f), log, now, elle });
  // Əl ilə silmə işi yalnız silir: yeni kart seçilmir və paylaşılmır.
  if (elle.size) return { state: st, sum: [] };
  const s = secim(articles, now, st, o, policy);
  for (const r of (s.redd || []).slice(0, 5)) log(`son-dəqiqə: keçmədi — ${r}`);
  if (!s.post) { log(`son-dəqiqə: ${s.yox}`); return { state: st, sum: [] }; }
  const post = s.post, g = st.gun[post.day] ||= {}, sec = Math.floor(now / 1000), base = Number.isFinite(gordu) ? gordu : now;
  // Yaddaş paylaşımdan əvvəl: şəbəkə xətası olsa da eyni hadisə təkrar cəhd edilmir.
  for (const x of post.uzv) { st.ids[x.a.id] = now; st.ids[S.titleKey(x.a)] = now; }
  // Hadisə təkrarı bütün yollar üzrə (koordinator, 2026-12-02 — Paşinyan: video və iki şəkilli post): öz Facebook və Instagram hesablarımızın son
  // 24 saatı platformanın özündən (paylasim-nezaret.cjs sonPostlar) — eyni hadisənin videosu, şəkilli postu və ya kartı getmişdirsə kart getmir
  // (#617 qaydası: ikinci yalnız gerçək yeni inkişafla, ən tezi 3 saat sonra). İş axını SON_DEQIQE_PLATFORMA=1 verir; oxunmasa yoxlamasız.
  if (env.SON_DEQIQE_PLATFORMA === "1") {
    const list = await require("./paylasim-nezaret.cjs").sonPostlar(env, { f, now }).catch(e => { log(`::warning::son-dəqiqə: öz son postlarımız oxunmadı (${String(e?.message || e).slice(0, 160)}) — platforma yoxlaması yoxdur`); return null; });
    const tk = list ? require("./video-tekrar.cjs").platformaTekrar({ id: post.a.id, title: post.title, text: post.sum || S.clean(post.a.summary) }, list, now, env, { eyniBasliq: false, net: "facebook" }) : "";   // kart Facebook-a gedir: orada eyni/oxşar başlıq — təkrar
    if (tk) { log(`son-dəqiqə: keçmədi — ${tk}: ${post.title}`); return { state: st, sum: [] }; }
  }
  // Xülasə və ya konkret subyekt yoxdursa: mənbə səhifəsinin təsviri (ehtiyat, dil modeli yox). Subyekt yenə yoxdursa və ya xəbər xaricdən
  // çıxırsa kart getmir (koordinator, 2026-12-01).
  if (!post.sum || !post.subyekt) {
    // Xarici yoxlaması təsvirin bütün əvvəlinə (600 simvol): «Amerikalı üzgüçü» ikinci cümlədə idi (01.12 11:14 kartı).
    const t0 = nowFn(), r = await ehtiyat(post, f, policy).catch(() => null), eh = r?.t || "", ilk = r?.d || "";
    log(`son-dəqiqə: ehtiyat xülasə mənbə səhifəsindən — ${eh ? `tapıldı: «${eh.slice(0, 80)}…»` : "yoxdur"} (${((nowFn() - t0) / 1000).toFixed(1)} s)`);
    if (eh && !post.sum) post.sum = eh;
    if (eh && !post.subyekt) post.subyekt = subyekt(eh);
    const yox = !post.subyekt ? "konkret subyekt (ad, yer, qurum) yoxdur" : post.nov !== "felaket" && XARICI.test(ilk) ? "xarici hadisə (mənbə səhifəsindən)" : "";
    if (yox) { log(`son-dəqiqə: keçmədi — ${yox}: ${post.title}`); return { state: st, sum: [] }; }
  }
  // Sərt qapı, mətn (koordinator, 2026-12-01: Instagram postumuzu çılpaqlıq qaydası ilə sildi; ən uyğun — uşaqlara zorakılıq görüntüsü):
  // eyni cümlədə uşaq sözü + zorakılıq və ya ölüm sözü, ya da sahibin qan qadağası sözü (qanlı, meyit, cəsəd, ölüm anı …) varsa kart getmir
  // (#582, Siyəzən videosu). Söndürmə açarı yoxdur.
  const uz = VQ.qadaganMetn(post.title, post.sum, S.clean(post.a.summary), ...post.uzv.map(x => x.a.title));
  if (uz) { log(`son-dəqiqə: keçmədi — sərt qapı: ${uz.replace(/ — video hazırlanmır$/, "")}: ${post.title}`); return { state: st, sum: [] }; }
  // Son qapı — semantik (koordinator, 2026-12-01: bir gündə üç yalançı kart; söz siyahısı hər dəfə bir addım geridə qalırdı).
  const sq = await semantikQapi(post, env, f, nowFn);
  log(`son-dəqiqə: semantik qapı — ${sq.izah}`);
  if (!sq.kecir) { log(`son-dəqiqə: keçmədi — semantik qapı: ${post.title}`); return { state: st, sum: [] }; }
  g.post = (g.post || 0) + 1;
  const head = `${bakuClock(post.t)} ${post.title.slice(0, 100)} (${post.say} sayt, siqnal ${bakuClock(post.an.siqnal)})`;
  let jpg;
  try {
    const t0 = nowFn(), shots = await renderFn([{ html: kartHtml(post, "lent"), w: 1080, h: 1350 }, ...(post.nets.includes("hekaye") ? [{ html: kartHtml(post, "hekaye"), w: 1080, h: 1920 }] : [])], env);
    jpg = { lent: shots[0], hekaye: shots[1] };
    log(`son-dəqiqə: kart ${((nowFn() - t0) / 1000).toFixed(1)} s${shots.iz ? ` [${shots.iz.join(", ")} ms]` : ""}`);
  } catch (e) { log(`son-dəqiqə: ${head} — kart alınmadı: ${e.message}`); st.posts.push({ t: now, id: post.a.id, topic: S.topicOf(post.a, sec), yer: yer(post.title), nov: post.nov }); return { state: st, sum: [] }; }
  // Sərt qapı, şəkil (qadaga.cjs, Decision API): hazır kartda azyaşlıya zorakılıq və ya çılpaqlıq/cinsi məzmun — kart getmir; Decision cavab
  // verməsə də getmir (şübhədə rədd). Hekayə eyni şəkildir, lent kartı yoxlanır.
  {
    const t0 = nowFn(), q = await QD.sekiller([jpg.lent], { env, fetch: f }).catch(e => ({ yox: String(e?.message || e).slice(0, 120) }));
    const ms = nowFn() - t0, b = q.max ? `uşaq ${q.max.usaq.toFixed(2)}, çılpaqlıq ${q.max.cilpaq.toFixed(2)}` : "";
    if (q.dayan || q.yox) { g.post--; log(`son-dəqiqə: keçmədi — şəkil qapısı: ${q.dayan || `${q.yox} — kart getmir`} (${ms} ms): ${post.title}`); return { state: st, sum: [] }; }
    log(`son-dəqiqə: şəkil qapısı — ${q.sondu ? "söndürülüb (QADAGA=0)" : `keçdi: ${b}`} (${ms} ms)`);
  }
  const net = TP.sebekeler(env, f), rec = { t: now, id: post.a.id, ids: post.uzv.map(x => x.a.id), keys: [...new Set(post.uzv.map(x => S.titleKey(x.a)))], topic: S.topicOf(post.a, sec), yer: yer(post.title), nov: post.nov, title: post.title,
    urls: [...new Set(post.uzv.flatMap(x => [x.a.sourceUrl, ...(x.a.alts || []).map(y => y?.sourceUrl)]).filter(Boolean))].slice(0, 30),
    a: { id: post.a.id, title: post.a.title, summary: S.clean(post.a.summary).slice(0, 400), source: post.a.source, sourceUrl: post.a.sourceUrl, category: post.a.category, lang: post.a.lang } }, done = [], sum = [];
  const lag = at => Math.round(((at || nowFn()) - base) / 1000);
  const NAME = { hekaye: "instagram hekayə" };
  const note = (n, r) => {
    const name = NAME[n] || n;
    done.push(`${name} ${r.ok ? `✓ ${lag(r.at)} s${r.pay ? ` (lentdə kart ${r.pay.ours + 1}/${r.pay.total + 1})` : ""}` : r.skip ? `— ${r.skip}` : `✗ ${r.error}`}`);
    if (r.ok) { st.gecikme.push({ t: now, net: name, s: lag(r.at) }); sum.push({ name, link: r.link || "", s: lag(r.at) }); }
  };
  const safe = p => p.catch(e => ({ ok: false, error: String(e?.message || e).slice(0, 200) }));
  const gece = bakuHour(now) < 8 || bakuHour(now) >= 23;
  for (const n of post.nets) {
    if (n === "telegram") {
      if (!net.has.telegram) { note(n, { skip: "açar yoxdur" }); continue; }
      const r = await safe(net.telegram(metn(post, "telegram"), jpg.lent, gece));
      if (r.ok) { g.telegram = (g.telegram || 0) + 1; rec.tg = { chat: r.chat, msg: r.msg }; }
      note(n, r);
    } else if (n === "facebook") {
      if (!net.has.facebook) { note(n, { skip: "açar yoxdur" }); continue; }
      const pay = await safe(TP.lentPayi(net, [st, tixacState], nowFn(), o.payi));
      if (!pay.ok) { note(n, { skip: pay.sebeb || pay.error }); continue; }
      const r = await safe(net.facebook(metn(post, "facebook"), jpg.lent));
      if (r.ok) r.pay = pay;
      if (r.ok) { g.facebook = (g.facebook || 0) + 1; rec.fb = r.post; }
      note(n, r);
    } else if (n === "hekaye") {
      if (!net.has.facebook) { note(n, { skip: "açar yoxdur" }); continue; }
      const ours = igKartSay([st, tixacState], now);
      if (ours >= o.igKart24) { note(n, { skip: `kartlar 24 saatda ${ours}/${o.igKart24} (videolara yer)` }); continue; }
      const lim = await safe(net.igLimit());
      if (lim && lim.used >= lim.total) { note(n, { skip: `Instagram həddi ${lim.used}/${lim.total}` }); continue; }
      const u = await safe(net.facebook("", jpg.hekaye, false));
      if (!u.ok || !u.src) { note(n, { ok: false, error: `fbcdn ünvanı alınmadı${u.error ? `: ${u.error}` : ""}` }); continue; }
      const r = await safe(net.instagram(u.src, true, ""));
      if (r.ok) { g.hekaye = (g.hekaye || 0) + 1; rec.ig = true; rec.igId = r.id; }
      note(n, r);
    }
  }
  st.posts.push(rec);
  log(`son-dəqiqə: ${head} → ${done.join(" · ")} | saytda görünəndən; bu gün ${g.post} kart (tg ${g.telegram || 0}, fb ${g.facebook || 0}, hekayə ${g.hekaye || 0})`);
  return { state: st, sum, post };
}

// social.yml: kartla paylaşılmış xəbərləri link postlarının yaddaşına yazır — eyni xəbər Facebook/Telegram/Instagram-a ikinci dəfə getmir.
function socialIsaret(social, sd, now = Date.now()) {
  const out = social && typeof social === "object" ? social : {}, sec = Math.floor(now / 1000);
  let n = 0;
  for (const p of Array.isArray(sd?.posts) ? sd.posts : []) {
    if (now - p.t > 24 * 3600e3 || !(p.fb || p.tg || p.ig)) continue;   // heç yerə getməyibsə link postu adi qaydada gedə bilər
    for (const id of [...(p.ids || [p.id]), ...(p.keys || [])]) for (const k of ["facebook", "telegram", "instagram"]) { const m = out[k] ||= {}; if (!m[id]) { m[id] = Math.floor(p.t / 1000) || sec; n++; } }
  }
  return { social: out, n };
}

module.exports = { semantikQapi, hadiseQurulus, subyekt, ehtiyat, silinmeli, yer, vacib, ayarlar, oxuVeziyyet, secim, hadiseQiymeti, igKartSay, metn, kartHtml, gonder, socialIsaret, AGIR, REKLAM, xulase };

async function main() {
  const [cmd, a, b, c, d] = process.argv.slice(2);
  const readJson = (p, dflt) => { try { return JSON.parse(fs.readFileSync(p, "utf8")); } catch { return dflt; } };
  const policyOf = () => { const { loadApp } = require("./topics.cjs"); const app = loadApp(path.resolve(__dirname, "../..")); return x => app.policyViolation(x); };
  if (cmd === "yoxla") {
    // Xəbər işinin arxa plan döngüsü: şəbəkəsiz, yalnız yerli fayl. Çıxış sətirləri: namizədin nömrəsi (eyni namizəd 30 dəqiqə təkrar
    // çap olunmur) və «sil:<nömrə>» — bu döngünün başlatdığı hadisə (48 saat) indi lentin «removed»/«dead» siyahısındadır (bir dəfə).
    const lent = readJson(a, {}), now = Date.now(), raw = readJson(b, {});
    const mem = raw && raw.s && raw.d ? raw : { s: {}, d: {}, x: {} }, out = [];
    const o = ayarlar(), s = secim(lent.articles || [], now, oxuVeziyyet({}, now), { ...o, araDeq: 0, saatda: 1e9, gunde: 1e9 });
    for (const k of Object.keys(mem.s)) if (now - mem.s[k] > 30 * 60e3) delete mem.s[k];
    for (const k of Object.keys(mem.d)) if (now - mem.d[k].t > 48 * 3600e3) { delete mem.d[k]; delete mem.x[k]; }
    if (s.post && !s.post.uzv.some(x => mem.s[x.a.id])) {
      for (const x of s.post.uzv) mem.s[x.a.id] = now;
      mem.d[s.post.a.id] = { t: now, ids: s.post.uzv.map(x => x.a.id), urls: s.post.uzv.flatMap(x => [x.a.sourceUrl, ...(x.a.alts || []).map(y => y?.sourceUrl)]).filter(Boolean).slice(0, 30) };
      out.push(s.post.a.id);
    }
    for (const [id, d] of Object.entries(mem.d)) if (!mem.x[id] && silinmeli({ id, ids: d.ids, urls: d.urls }, lent, () => false)) { mem.x[id] = now; out.push(`sil:${id}`); }
    fs.writeFileSync(b, JSON.stringify(mem));
    process.stdout.write(out.join("\n"));
    return;
  }
  if (cmd === "unut") {
    // Döngü: dispatch alınmayan namizəd yaddaşdan çıxır (növbəti yoxlama yenə cəhd edir).
    const mem = readJson(a, {});
    // «sil:<nömrə>» (2026-12-03): silmə dispatch-i alınmayıbsa «göndərilib» işarəsi (mem.x) götürülür — saytdan çıxan xəbərin kartı növbəti
    // yoxlamada yenə silinməyə göndərilir (əvvəl bir dəfə idi: dispatch düşsə kart hesablarda qalırdı).
    if (String(b).startsWith("sil:")) { if (mem.x) { delete mem.x[String(b).slice(4)]; fs.writeFileSync(a, JSON.stringify(mem)); } return; }
    if (mem.s) { for (const id of mem.d?.[b]?.ids || [b]) delete mem.s[id]; delete mem.d?.[b]; fs.writeFileSync(a, JSON.stringify(mem)); }
    return;
  }
  if (cmd === "gonder") {
    const lent = readJson(a, {}), state = readJson(b, {}), tixacState = readJson(d, {}), now = Date.now();
    const gordu = Date.parse(process.env.SON_DEQIQE_GORDU || "") || Date.parse(lent.updatedAt || "") || now;
    const policy = policyOf(), articles = (lent.articles || []).filter(x => !policy(x));
    const elSil = String(process.env.SON_DEQIQE_EL_SIL || "").split(/[\s,]+/).filter(x => /^[0-9a-f]{16}$/.test(x));
    const res = await gonder({ articles, now, gordu, state, tixacState, policy, lent, elSil });
    fs.writeFileSync(c, JSON.stringify(res.state));
    const gs = process.env.GITHUB_STEP_SUMMARY;
    if (gs && res.post) {
      const g = TP.gecikmeHesabi(res.state.gecikme);
      fs.appendFileSync(gs, `### Son dəqiqə kartı\n${res.post.title}\n\n` + res.sum.map(x => `- ${x.name}: ${x.s} s${x.link ? ` — ${x.link}` : ""}`).join("\n")
        + `\n\nGecikmə saytda görünəndən (son ${res.state.gecikme.length} qeyd): ${Object.entries(g).map(([n, v]) => `${n} median ${v.median} s, ən pis ${v.max} s`).join("; ")}\n`);
    }
    return;
  }
  if (cmd === "social-isaret") {
    // Siyahı yoxdursa (keş itib) yazılmır: social.cjs onda soyuq başlanğıcla bütün lenti paylaşılmış sayır (seedCold).
    if (!fs.existsSync(a)) { console.log("son-dəqiqə: paylaşım siyahısı yoxdur — işarə qoyulmur"); return; }
    const r = socialIsaret(readJson(a, {}), readJson(b, {}));
    fs.mkdirSync(path.dirname(path.resolve(a)), { recursive: true });
    fs.writeFileSync(a, JSON.stringify(r.social));
    console.log(`son-dəqiqə: ${r.n} kart xəbəri link postlarının yaddaşına yazıldı`);
    return;
  }
  if (cmd === "sinaq") {
    const lent = /^https?:/.test(a || "") ? await fetch(a).then(r => r.json()) : readJson(a, {});
    const now = Date.now(), list = lent.articles || [], pick = list.find(x => x.id === c) || list.find(x => (x.alts || []).length >= 4) || list[0];
    const post = { t: now, a: pick, title: S.clean(pick.title), sum: xulase(pick), say: 1 + (pick.alts || []).length, an: { siqnal: now }, nets: [] };
    fs.mkdirSync(b, { recursive: true });
    const shots = await TP.render([{ html: kartHtml(post, "lent"), w: 1080, h: 1350 }, { html: kartHtml(post, "hekaye"), w: 1080, h: 1920 }]);
    fs.writeFileSync(path.join(b, "kart-lent.jpg"), shots[0]); fs.writeFileSync(path.join(b, "kart-hekaye.jpg"), shots[1]);
    fs.writeFileSync(path.join(b, "metn.txt"), ["telegram", "facebook"].map(n => `--- ${n} ---\n${metn(post, n)}`).join("\n\n") + "\n");
    console.log(`kart: ${(shots.iz || []).join(", ")} ms → ${b}`);
    return;
  }
  console.error("istifadə: son-deqiqe.cjs yoxla|gonder|social-isaret|sinaq …");
  process.exit(2);
}

if (require.main === module) main().catch(e => { console.error(`son-dəqiqə: ${e.message}`); process.exit(1); });
