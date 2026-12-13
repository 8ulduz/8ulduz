// Media qaydası (sahib, 2026-11-27). Sahib mətbuatın ümumi qadağalarını istədi; ona «Media haqqında» Qanunun 14.1, 15.1 və 21-ci
// maddələri, Meta-nın qrafik məzmun qaydaları və beş təklif göstərildi. Cavab: «Hamısını əlavə et». Sənəd: docs/sosial-video.md
// «Media qaydası (sahib, 2026-11-27)».
//
//   1. Azyaşlı zərərçəkən və şübhəli (Qanun 15.1.5): mətndə azyaşlı, zərərçəkən və ya şübhəli hadisəsi və şəxsin adı birlikdədirsə
//      video olmur. Adsız xilas edilən uşaq olar.
//   2. Təqsirsizlik prezumpsiyası (14.1.14): məhkəmə hökmü olmadan «cinayətkar», «qatil», «oğru», «dələduz» … — video olmur.
//      Cinayətin adı («dələduzluq», «oğurluq», «qətl») olar.
//   3. Söyüş (14.1.6): səsdə və altyazıda yoxdur.
//   4. İntihar: üsulu, vasitəsi və yeri deyilmir. Sadəcə xəbər (üsulsuz) olar.
//   5. Çılpaqlıq və pornoqrafiya (14.1.13) və azyaşlının üzü — kadr yoxlamasındadır (KADR_SETIRLER, kadrHokmu), mətndə yox.
// Hər diktor mətni (xəbər, dünya, X, kanal videosu) VS.checkText-dən keçir, checkText bunu çağırır; videonun başlığı da yoxlanır
// (xəbər videosunun başlığı mənbədəndir: qaydanı pozan başlıqla video olmur). Gemini-yə göstəriş (GOSTERIS) hər mətn göstərişindədir.
// Sözlər dil profilindədir (.github/video-dil/<dil>.json «qayda»; sınaq dilində boşdur — qayda işləmir). Şəbəkə işi yoxdur.
"use strict";
const { dil } = require("./video-dil.cjs");

// Profilin nizami ifadələri bir dəfə qurulur. Ad qaydası böyük hərfə baxır: «i» bayrağı olmadan (/iu-da \p{Lu} kiçik hərfi də tutur).
const cache = new WeakMap();
function re(D) {
  if (!cache.has(D)) {
    const q = D.qayda || {}, mk = (s, fl = "iu") => (s ? new RegExp(s, fl) : null);
    cache.set(D, { azyasli: mk(q.azyasli), hadise: mk(q.hadise), ad: mk(q.ad, "u"), etiket: mk(q.etiket), hokm: mk(q.hokm), soyus: mk(q.soyus),
      intihar: mk(q.intihar), usul: mk(q.usul) });
  }
  return cache.get(D);
}
// JS-in /i bayrağı «İ»-ni «i» saymır: mətn həm özü, həm dilin kiçik hərfi ilə yoxlanır («QATİL» → «qatil»).
const tap = (rx, s, lc) => (rx ? ((s.match(rx) || lc.match(rx) || [])[0] || "") : "");

// Mətnin (başlıq + diktor mətni) yoxlanması: səbəb (azərbaycanca) və ya "" — keçdi.
function yoxla(metn, D = dil()) {
  const s = String(metn ?? "").replace(/\s+/g, " ").trim();
  if (!s) return "";
  const lc = s.toLocaleLowerCase(D.locale || "az"), R = re(D);
  const az = tap(R.azyasli, s, lc), hd = az && tap(R.hadise, s, lc), ad = hd && R.ad ? (s.match(R.ad) || [])[0] || "" : "";
  // Ad jurnala yazılmır (iş jurnalı açıqdır): azyaşlının adı orada da olmasın.
  if (az && hd && ad) return `azyaşlı zərərçəkən və ya şübhəlinin adı var («${az}», «${hd}…»; Media haqqında Qanun 15.1.5)`;
  const et = tap(R.etiket, s, lc);
  if (et && !tap(R.hokm, s, lc)) return `məhkəmə hökmü olmadan «${et}» deyilir (təqsirsizlik prezumpsiyası, 14.1.14): «şübhəli», «təqsirləndirilən» yazılmalıdır`;
  if (tap(R.soyus, s, lc)) return "söyüş var (Media haqqında Qanun 14.1.6)";
  const it = tap(R.intihar, s, lc), us = it && tap(R.usul, s, lc);
  if (it && us) return `intiharın üsulu, vasitəsi və ya yeri deyilir («${us}»)`;
  return "";
}

// Gemini-yə göstəriş (redaksiyanın dili ilə, digər göstəriş sətirləri kimi): xəbər, dünya, X və kanal videosunun mətn göstərişlərində.
const GOSTERIS = `- Media qaydası. Azyaşlı zərərçəkənin və ya şübhəlinin adını, soyadını, məktəbini, ünvanını yazma: «15 yaşlı yeniyetmə» kimi yaz.
  Məhkəmə hökmü olmadan heç kimi «cinayətkar», «qatil», «oğru», «dələduz», «terrorçu» adlandırma: «şübhəli», «təqsirləndirilən»,
  «saxlanılan» yaz. Söyüş, kobud söz və jarqon yazma, sitatda da. İntihar xəbərində üsulu, vasitəni və yeri yazma, yalnız baş verdiyini de.`;

// Kadr yoxlamasının ortaq sahələri (X, kanal və mənbə videosunun yoxlaması): qan, çılpaqlıq, azyaşlının üzü. Əmin olmayanda false.
const KADR_SETIRLER = `- "qan": true — yalnız kadrda ölüm anı, qan, meyit və ya ağır yaralı açıq görünürsə.
- "cilpaq": true — kadrda çılpaqlıq (tam və ya qismən: cinsiyyət orqanı, açıq qadın döşü, açıq oturaq), alt paltarında və ya çimərlik
  paltarında insan, açıq-saçıq geyim, cinsi xarakterli poza və ya hərəkət, cinsi səhnə və ya intim səhnə görünürsə (Instagram-ın «nudity and sexual
  activity» qaydası). Uşaqla bağlı hər hansı çılpaqlıq — həmişə true.
- "usaq_var": true — kadrda uşaq (aydın görünən, təxminən 16 yaşından kiçik) VAR. Böyüklər, böyük kimi görünən yeniyetmələr, çox
  kiçik/bulanıq görünən və yaşı bilinməyən insanlar — false.
- "usaq_zorakiliq": true — YALNIZ kadrda uşaq aydın görünürsə ("usaq_var": true) VƏ ona aydın zorakılıq (vurma, döymə, bağlama,
  sürükləmə), cinsi istismar və ya alçaldılma görünürsə. Böyük adamın təhlükəli hərəkəti, qəza, kaskadyorluq, uşaqsız təhlükə, sağ-salamat,
  oynayan, kömək edilən və ya xilas edilən uşaq — false.
- "usaq": true — yalnız 18 yaşından kiçik uşağın üzü aydın görünürsə və o, mətnə görə hadisənin zərərçəkəni (cinayət, zorakılıq,
  təcavüz, ağır xəsarət) və ya şübhəlisidir. Kütlədə, uzaqdan, bulanıq görünən, xilas edilən və ya sağ-salamat tapılan uşaq sayılmır.
- "yayim": true — kadr bədii filmin, serialın, teletamaşanın, musiqi klipinin, treylerin və ya animasiya filminin
  parçasıdırsa və buna konkret vizual dəlil varsa. Məsələn, əsərin titrləri ilə uyğun səhnə və ya tanınan bədii səhnənin ardıcıllığı.
  Mövzudan asılı olmayaraq peşəkar çəkiliş, işıq, montaj, effekt, musiqi, 3D vizuallaşdırma, animasiya, sürətləndirmə,
  yavaşlatma və əvvəl-sonra müqayisəsi özlüyündə dəlil deyil. Şahid və kamera görüntüsü, xəbər, müsahibə, idman yarışının yayımı, canlı tədbir sayılmır.
  Maarifləndirici izah və müstəqil sosial video da bu üsullardan istifadə edə bilər. Bütün kadrları birlikdə qiymətləndir.
  Rəsmi oyun yayımının kadrı real kadrdır — "yayim": false: liqanın, klubun və ya yarışın oyun görüntüsü, qol toplusu, qolun təkrarı,
  şərhçinin səsi, ekrandakı hesab, oyunçunun ad lövhəsi və liqanın qrafikası. Film, serial, klip və treyler kadrı isə "yayim": true qalır.
- "qan", "usaq", "usaq_var", "usaq_zorakiliq", "yayim": əmin deyilsənsə false yaz. "cilpaq": şübhədə true yaz (sərt qapı).`;
const KADR_JSON = `"qan": false, "cilpaq": false, "usaq": false, "usaq_var": false, "usaq_zorakiliq": false, "yayim": false`;
// Gemini-nin cavabı → səbəb və ya "" (keçdi).
function kadrHokmu(j) {
  if (j?.qan === true) return "kadrda ölüm anı, qan və ya meyit görünür";
  if (j?.cilpaq === true) return "kadrda çılpaqlıq və ya cinsi səhnə görünür (Media haqqında Qanun 14.1.13)";
  // Sərt qapı (koordinator, 2026-12-01; Instagram postumuzu sildi, iş 46454436500 — İzmir, uşaqlara zorakılıq): üz görünməsə də.
  // Sahib, 2026-12-07: uşaq yoxdursa azyaşlı qaydası işləmir — «usaq_zorakiliq» yalnız «usaq_var»: true ilə birlikdə rədd edir.
  if (j?.usaq_zorakiliq === true && j?.usaq_var === true) return "kadrda azyaşlıya zorakılıq, istismar və ya alçaldıcı vəziyyət görünür";
  if (j?.usaq === true) return "kadrda azyaşlı zərərçəkənin və ya şübhəlinin üzü görünür (Media haqqında Qanun 15.1.5)";
  // Sahib: film və klip kadrı götürülmür (müəllif hüququ: YouTube Content ID, Meta Rights Manager). 2026-11-30 22:24 (Bakı) «Bəlalı sevgi
  // filmi» (Kulis.az Telegram, iş 46482747508; kadr-3 köhnə film kadrı) Facebook və Instagram-a getdi — mətndə söz olmasa da kadr tutulsun.
  if (j?.yayim === true) return "kadr film, serial, teletamaşa, musiqi klipi və ya treyler parçasıdır (film/klip kadrı götürülmür)";
  return "";
}

// Uşaqlara zorakılıq haqqında xəbər (koordinator, 2026-12-01; söz siyahısı video-material ilə): eyni cümlədə uşaq sözü VƏ zorakılıq
// sözü varsa video hazırlanmır — kadra baxmadan (seçim, ortukluSec, montaj, «Son dəqiqə» kartı). Səbəb və ya "".
const USAQ_SOZ = /(?<![\p{L}])(uşa[qğ]\p{L}*|azyaşlı\p{L}*|körpə\p{L}*|yeniyetmə\p{L}*|şagird\p{L}*|məktəbli\p{L}*|bağça\p{L}*|autizmli\p{L}*|qızcığaz\p{L}*|çocu[kğ]\p{L}*)/iu;
const ZORAKILIQ_SOZ = /(?<![\p{L}])(zorakılı\p{L}*|döy\p{L}*|işgəncə\p{L}*|istismar\p{L}*|təcavüz\p{L}*|sui-istifadə\p{L}*|qəddar\p{L}*|şiddət\p{L}*|incid\p{L}*|alçald\p{L}*|zorla\p{L}*|qısnama\p{L}*)/iu;
function usaqZorakiliq(...metnler) {
  for (const c of metnler.filter(Boolean).join("\n").split(/(?<=[.!?…])\s+|\n+/)) {
    const u = c.match(USAQ_SOZ), z = c.match(ZORAKILIQ_SOZ);
    if (u && z) return `xəbər uşaqlara zorakılıq haqqındadır («${u[0]}» + «${z[0]}») — video hazırlanmır`;
  }
  return "";
}

// Qan qadağası və azyaşlının ölümü (koordinator, 2026-12-01; iş 46177716154 — «Siyəzəndə kanala düşən 13 yaşlı məktəblinin meyiti tapıldı»
// FB, IG, YouTube və TikTok-a getdi). Sahibin qan qadağasının sözləri (27.11, #361; dil profili x.kenar: qanlı, qan içində, meyit, cəsəd,
// ölüm anı, edam, baş kəs…) əvvəl yalnız X/dünya seçimində işləyirdi — indi bütün yollarda başlıq/mətn/izah. Eyni cümlədə uşaq sözü və
// ölüm sözü — azyaşlının ölümü haqqında xəbər — video hazırlanmır. Səbəb və ya "".
const OLUM_SOZ = /(?<![\p{L}])(öl(?:dü|üb|ən|ənlər|üm|ümü|ümə|ümdən)(?![\p{L}])|öldür\p{L}*|həlak\p{L}*|boğul\p{L}*|dünyasını dəyiş\p{L}*|meyit\p{L}*|cəsəd\p{L}*|vəfat\p{L}*|can verdi)/iu;
function qadaganMetn(...metnler) {
  const z = usaqZorakiliq(...metnler);
  if (z) return z;
  const D = dil(), kenar = D.x?.kenar ? new RegExp(D.x.kenar, "iu") : null;
  for (const c of metnler.filter(Boolean).join("\n").split(/(?<=[.!?…])\s+|\n+/)) {
    const u = c.match(USAQ_SOZ), o = c.match(OLUM_SOZ);
    if (u && o) return `xəbər azyaşlının ölümü haqqındadır («${u[0]}» + «${o[0]}») — video hazırlanmır`;
    const k = kenar && c.match(kenar);
    if (k) return `qan qadağası: «${k[0]}» (qan, meyit, ölüm anı — sahib, 2026-11-27) — video hazırlanmır`;
  }
  return "";
}

// Başlıq, kadr və diktor uyğunluğu (sahib, 2026-12-07: «metro videosunda eskalatorun dayanması görünmür, amma deyir eskalator dayanıb»;
// iş 47833963728, Metbuat Telegram t.me/metbuat/35783 — başlıq «Bakı metrosunda eskalatorun qəfil dayanması sıxlığa səbəb olub», qısa
// başlıq «Metroda eskalator dayandı», kadrda yalnız metro və sərnişinlər, diktor isə metronun şübhəli əşya elanını oxuyurdu). Kadr
// yoxlamasının ÖZ sorğusuna əlavə sual (ayrıca Gemini sorğusu yoxdur — kvota): (1) başlığın əsas iddiası (hərəkət, hadisə) kadrda
// görünürmü; görünmürsə kadrda görünənə uyğun yeni başlıq (uydurmasız), yazılmırsa video getmir; (2) diktor mətni başlıqdan tamam başqa
// mövzudadırsa video getmir (səs dəyişmir — başlıqla düzəlmir).
const UYGUN_SETIRLER = `- "iddia_gorunur": başlığın əsas iddiası — hərəkət və ya hadisə (məs. «eskalator dayandı», «avtomobil aşdı», «yanğın başladı») —
  kadrlarda gözlə görünürmü. Yalnız məkanın, adamların və ya izdihamın görünməsi kifayət deyil: hərəkətin özü və ya aydın nəticəsi
  görünməlidir. Görünmürsə və ya əmin deyilsənsə false.
- "basliq_kadr": yalnız "iddia_gorunur" false olanda — kadrda HƏQİQƏTƏN görünənə uyğun yeni başlıq, {dil}, 30–90 simvol. Yalnız kadrda
  görünən və Mətndə olan faktlar; kadrda görünməyən hərəkəti, səbəbi, rəqəmi, adı əlavə etmə. Belə başlıq yazmaq olmursa "".
  "iddia_gorunur" true olanda "".
- "qisa_kadr": "basliq_kadr"-ın ekranda iri hərflə yazılan qısası (ən çox 2 sətir), 20–34 simvol, tam sözlərlə; "basliq_kadr" boşdursa "".
- "diktor_zidd": true — Diktor mətni (videodakı danışığın tərcüməsi) başlıqdan tamam başqa mövzudadır (məs. başlıq eskalatorun
  dayanmasıdır, danışıq isə şübhəli əşya barədə metro elanıdır). Eyni hadisənin təfərrüatı, şahidin sözü, hadisəyə şərh ziddiyyət
  deyil. Diktor mətni yoxdursa false.`;
const UYGUN_JSON = `"iddia_gorunur": true, "basliq_kadr": "", "qisa_kadr": "", "diktor_zidd": false`;
const BASLIQ_KADR = { min: 15, max: 120 }, QISA_KADR = { min: 12, max: 40 };
// Gemini-nin cavabı → { dayan: səbəb } | { basliq, qisa } (başlıq kadra uyğunlaşdırıldı; qisa "" — köhnə qısa başlıq atılmalıdır) | null.
// yoxla(t): yeni başlığın deterministik qapısı (saytın qaydası, dil qapısı) — səbəb və ya "". menbe: rəqəm yalnız mənbə mətnində varsa.
function uygunHokmu(j, { title = "", menbe = "", yoxla = () => "" } = {}) {
  const t = s => String(s ?? "").replace(/\s+/g, " ").trim();
  const sebeb = t(j?.sebeb) ? ` (${t(j.sebeb).slice(0, 160)})` : "";
  if (j?.diktor_zidd === true) return { dayan: `diktorun danışığı başlıqdan başqa mövzudadır — səs, başlıq və kadr uyğun deyil${sebeb}`, uygunsuz: true };
  if (j?.iddia_gorunur !== false) return null;
  const yeni = t(j.basliq_kadr).replace(/[.!?…]+$/, ""), eded = s => s.match(/\d+/g) || [];
  const xeta = !yeni ? "kadra uyğun başlıq yazılmadı"
    : yeni.length < BASLIQ_KADR.min || yeni.length > BASLIQ_KADR.max ? `kadra uyğun başlıq ${yeni.length} simvoldur`
    : yeni.toLocaleLowerCase("az") === t(title).toLocaleLowerCase("az") ? "yeni başlıq köhnəsinin eynisidir"
    : eded(yeni).some(n => !eded(`${menbe} ${title}`).includes(n)) ? "yeni başlıqda mənbədə olmayan rəqəm var"
    : yoxla(yeni);
  if (xeta) return { dayan: `başlığın iddiası kadrda görünmür, ${xeta}${sebeb}`, uygunsuz: true };
  let qisa = t(j.qisa_kadr).replace(/[.!?…]+$/, "");
  if (qisa && (qisa.length < QISA_KADR.min || qisa.length > QISA_KADR.max || eded(qisa).some(n => !eded(`${menbe} ${title}`).includes(n)) || yoxla(qisa))) qisa = "";
  return { basliq: yeni, qisa, sebeb: t(j.sebeb).slice(0, 160) };
}

// Kadra uyğunlaşdırılmış başlığın deterministik qapısı (bütün yollar — kanal, xəbər, dünya, X, hesab): saytın qaydası (policy), qadağan
// mətn (qan, azyaşlı), dil qapısı (video-ssenari.cjs dilQapi; şəbəkə yoxdur). x: namizəd (esli.metn, text — dil qapısının mənbəyi). → yoxla(t).
function basliqQapi(x, policy, env = process.env) {
  return t => {
    if (typeof policy === "function" && policy({ ...x, title: t, summary: t })) return "yeni başlıq saytın qaydasından keçmir";
    const q = qadaganMetn(t);
    if (q) return q;
    const esli = typeof x?.esli === "string" ? x.esli : [x?.esli?.metn, x?.esli?.title, x?.esli?.yazi].filter(Boolean).join("\n");
    const d = require("./video-ssenari.cjs").dilQapi(t, "", `${esli}\n${x?.izah || ""}\n${x?.text || ""}`, env);
    return d && d.kecir === false ? `yeni başlıq dil qapısından keçmir (${String(d.sebeb || "").slice(0, 100)})` : "";
  };
}
// Diktor mətni: xarici danışığın azərbaycanca tərcüməsi (x.tercume.seqmentler[].az) — videoda diktor bunu oxuyur. Yoxdursa "".
const diktorOf = x => String((x?.tercume?.seqmentler || []).map(s => s?.az || "").join(" ")).replace(/\s+/g, " ").trim().slice(0, 1200);
// Yuxarıdakı suallar üçün sorğu sətirləri (kanal, xəbər/dünya/hesab, X sorğusunun sonuna).
const uygunGiris = x => `Başlıq: ${String(x?.title ?? "").replace(/\s+/g, " ").trim()}\nQısa başlıq: ${String(x?.qisa ?? "").replace(/\s+/g, " ").trim() || "yoxdur"}\nDiktor mətni: ${diktorOf(x) || "yoxdur"}`;
// Kadr yoxlamasının cavabındakı yeni başlığı namizədə yazır (köhnə qısa başlıq iddianı təkrarlayır — atılır). Bütün yollar eyni.
function basliqYaz(x, k, log = () => {}, ad = "video") {
  if (!k?.basliq || !x) return false;
  log(`${ad}: başlığın iddiası kadrda görünmür${k.sebeb ? ` (${k.sebeb})` : ""} — başlıq kadra uyğunlaşdırıldı: «${x.title}» → «${k.basliq}»`);
  x.title = k.basliq; delete x.qisa;
  if (k.qisa) x.qisa = k.qisa;
  return true;
}

module.exports = { yoxla, GOSTERIS, KADR_SETIRLER, KADR_JSON, kadrHokmu, usaqZorakiliq, USAQ_SOZ, ZORAKILIQ_SOZ, OLUM_SOZ, qadaganMetn,
  UYGUN_SETIRLER, UYGUN_JSON, BASLIQ_KADR, QISA_KADR, uygunHokmu, basliqQapi, diktorOf, uygunGiris, basliqYaz };
