"use strict";
const { HADISE_H, INKISAF } = require("../video-tekrar.cjs");
const { AZ_YER: yerAdi, elaveYer } = require("../az-movzu.cjs");
// V2 qaydaları. Rədd yalnız təhlükəsizlik üçündür; qalanı buraxma səbəbidir (növbəti dövrə yenə baxa bilər).
const TEZE_DEQ = 180, AZ_KVOTA_DEQ = 4, SAHIB_TEZE_DEQ = 120, TEKRAR_DEQ = 45, KINO_GUN = 2, KINO_ARA_S = 6 * 3600, KINO_MAX_S = 59, REELS_MAX_S = 90, SECIM_MS = 10000, POLL_MS = 12000;
// İlk görünmədən paylaşım: 1–10 dəqiqə. 10 dəqiqədən köhnə xəbər təzə sayılmır. Gündəlik videoların ən azı 60%-i təzə xəbər olmalıdır.
// Saatlıq hədd hər hesaba ayrılıqda tətbiq edilir.
const HEDD = Object.freeze({ facebook:4, instagram:4, youtube:5, tiktok:5, telegram:5 });
const TEZE_MIN_SAN = 60, TEZE_MAX_SAN = 10 * 60, TEZE_PAY = 0.6;
// Qəbz gəlməyən rezerv bu müddətdən sonra açıq göndəriş sayılmır. Eyni video təkrar getmir.
const PROSES_XEBER_MS = 10 * 60 * 1000, PROSES_SAHIB_MS = 12 * 60 * 1000;
// Avtomatik onluqda ən azı 6 təzə yerli xəbər. Hər iki növ şəxsi tapşırıq ayrıdır.
const AZ_ONLUQ = 10, AZ_SAY = 6, TESDIQ_XEBER_SAN = 30 * 60, TESDIQ_UZUN_SAN = 6 * 3600;
const ISTISNA = "İstisna istəsəniz, bildirin.";
const REDLER = new Set(["cilpaq", "usaq", "qan", "siyasi", "ai"]);
const RED_METN = {
  cilpaq: `Paylaşılmadı: kadrlarda çılpaqlıq və ya intim səhnə görünür. ${ISTISNA}`,
  usaq: `Paylaşılmadı: kadrlarda uşağa təhlükə və ya zorakılıq görünür. ${ISTISNA}`,
  qan: `Paylaşılmadı: kadrlarda qan, meyit və ya ölüm anı görünür. ${ISTISNA}`,
  siyasi: `Paylaşılmadı: video Azərbaycan və ya onun rəhbərliyi ilə bağlı həssas siyasi mövzudadır. ${ISTISNA}`,
  ai: `Paylaşılmadı: video süni intellektlə hazırlanıb və ya saxta görüntüdür. ${ISTISNA}`,
};
const xeberdir = x => Boolean(x) && !x.kino && (x.sahib ? x.m === "xeber" || x.nov === "xeber" : ["xeber", "kanal", "rss", "x", "qaynar", "tg", "fb"].includes(x.nov) && x.m !== "hesab" && x.m !== "maraqli");
const BAKI_FERQ = 4 * 3600e3;
const gunBasi = now => Math.floor((now + BAKI_FERQ) / 86400e3) * 86400e3 - BAKI_FERQ;
function baku(now) {
  const d = new Date(now + BAKI_FERQ);
  return { day: d.toISOString().slice(0, 10), min: d.getUTCHours() * 60 + d.getUTCMinutes() };
}
const sozler = s => String(s || "").toLocaleLowerCase("az").replace(/[^\p{L}\p{N}]+/gu, " ").split(" ").filter(w => w.length >= 4);
const EN_SOZ = new Set("just things thing the and with from this that your what when where have been were was are you for about into after before watch official video clip goal goals highlight highlights amazing incredible".split(" "));
function kalkadir(s) {
  const t = String(s || "").toLocaleLowerCase("az");
  if (/(^|[^a-z])just([^a-z]|$)/.test(t) && /(^|[^a-z])things?([^a-z]|$)/.test(t)) return true;
  return /(sadəcə|sadece|yalnız|yalniz)/.test(t) && /(şeyləri|şeylər|seyleri|seyler)/.test(t);
}
// Azərbaycan dilində tam başlıq yalnız adi latın hərflərindən də ibarət
// ola bilər. Tək bir ada və ya təsadüfi şəkilçiyə əsaslanma.
const AZ_KOK = new Set(("bu bir iki onun ilk son yeni uzun quru hava su yol ev top qol oyun xal qalib rekord " +
  "olub edib edir olan sonra burada indi zaman vaxt an onlar futbol insan adam usta ana ata bala balaca " +
  "daha bax qatar stadion tarix vur sal bas tut yaz yat qal al sat oyna at").split(" "));
function sadeAzerbaycanca(w) {
  if (w.length<2 || w.some(s=>!/^[a-z0-9]+$/.test(s))) return false;
  const kok = s => AZ_KOK.has(s) || AZ_KOK.has(s.replace(/[ui]$/,"")) || AZ_KOK.has(s.replace(/(?:un|in|da|la|lar|dan|larin|lari|unu|an|ulan|ilan|du|di|ib|ub)$/,""));
  const soz = new Set(w.filter(s=>kok(s) || /^[a-z]{3,}(?:lanan|lananlar|ilan|ulan|anlar|lar|lardan|larla|lara|dan|unda|inda|dilar|dular|ubdur|ibdir|acaq)$/.test(s)));
  if (soz.size<2) return false;
  return w.every(kok) || w.some(s=>/[qx]/.test(s) || /(?:ub|ib)$/.test(s)) ||
    (w.some(kok) && w.some(s=>s.endsWith("lar")));
}
// «Nikulinin ilk rolu» tam azərbaycancadır, amma xüsusi hərfi yoxdur.
// Hər söz orfoqrafiya lüğətindən keçməlidir, tanınmayan yalnız böyük
// hərflə yazılan ad ola bilər. Türk və ingilis sözü olan başlıq keçmir.
const EN_KOMEK = new Set("of in on is to by his her he she it its an at as or not first last role has had will can we they".split(" "));
function lugetAzerbaycanca(raw) {
  const w = raw.match(/[\p{L}\p{N}]+/gu) || [];
  if (w.length<2 || w.some(s=>!/^[a-z0-9]+$/i.test(s))) return false;
  try {
    const D = require("../dil-yoxla.cjs"), L = D.lugat("az");
    let esas = 0, taninan = 0;
    for (const s of w) {
      if (/^\d+$/.test(s)) continue;
      const k = D.lowerAz(s), ad = /^[A-Z]/.test(s), var_ = D.taniyir(L,k);
      if (EN_KOMEK.has(s.toLowerCase()) || EN_SOZ.has(s.toLowerCase()) || D.turkdur(L,k,var_)) return false;
      if (!var_) { if (!ad) return false; continue; }
      taninan++;
      const kok = k.replace(/(?:lar(?:i|in|dan|da)?|dan|da|un|in|u|i|a)$/,"");
      if (AZ_KOK.has(k) || (!ad && k.length>=5 && kok!==k && D.taniyir(L,kok))) esas++;
    }
    return taninan>=2 && esas>0;
  } catch { return false; }
}
// Sahibin verdiyi tək sözlük başlıq («Adrenalin», «Bakı», «Futbol», «Şok»)
// da tam başlıqdır. Yalnız latın/Azərbaycan hərflərindən ibarət, sait və
// samiti olan, tələffüz olunan söz qəbul edilir. İngilis köməkçi və başlıq
// sözləri, türk sözü, hərf yığını və başqa əlifba keçmir.
const TEK_YAD = new Set(("video clip news live breaking update official watch like subscribe follow share comment " +
  "best top new the and just things thing goals goal highlights highlight wow omg lol ok okay yes no").split(" "));
function tekSozBasliq(raw) {
  const soz = raw.replace(/^[«"“'(\[#!]+|[»"”')\].,!?:;…]+$/gu, "");
  if (!/^[\p{Script=Latin}]{3,30}$/u.test(soz) || kalkadir(soz)) return false;
  const k = soz.toLocaleLowerCase("az");
  if (!/[aeəıioöuü]/u.test(k) || !/[^aeəıioöuü\W\d_]/u.test(k)) return false;
  if (/[^aeəıioöuü]{4,}/u.test(k) || /(.)\1\1/u.test(k)) return false;
  if (TEK_YAD.has(k) || EN_SOZ.has(k) || EN_KOMEK.has(k)) return false;
  try {
    const D = require("../dil-yoxla.cjs"), L = D.lugat("az");
    if (D.turkdur(L,D.lowerAz(soz),D.taniyir(L,D.lowerAz(soz)))) return false;
  } catch { /* lüğət yoxdursa qalan yoxlamalar qalır */ }
  return true;
}
// Tək söz yalnız sahibin öz verdiyi başlıqda qəbul edilir (o.sahib). Avtomatik
// xəbərdə «Başlıq», «Ulduz» kimi tək söz əvvəlki kimi başlıq sayılmır.
function azBasliq(s, o) {
  const raw = String(s || "").replace(/\s+/g, " ").trim();
  if (o?.sahib && tekSozBasliq(raw)) return true;
  if (raw.length < 8 || kalkadir(raw)) return false;
  const az = /[əğıöüşç]/i.test(raw);
  const w = raw.toLocaleLowerCase("az").replace(/[^\p{L}\p{N}\s]/gu, " ").split(/\s+/).filter(x => x.length >= 2);
  const en = w.filter(x => EN_SOZ.has(x)).length;
  return az || (en===0 && (sadeAzerbaycanca(w) || lugetAzerbaycanca(raw)));
}
// Kadrın sadə təsviri başlıq üçün yetərli deyil. Çıxışın mövzusu,
// qərarı və ya nəticəsi olmalıdır. Əsər adları bu süzgəcdən keçmir.
function kecidYazisi(s) {
  return /^(?:(?:daha )?ətraflı(?: məlumat)?(?: üçün)?(?: linkdə| saytda| aşağıda)?|davamı(?: linkdə| saytda)?|tam (?:mətn|video) linkdə|link in bio|read more|подробнее)$/u.test(basliqMetni(s));
}
function menaliBasliq(s, o) {
  if (!azBasliq(s, o) || kecidYazisi(s) || linksiz(s) !== s || s.includes("@")) return false;
  const t = basliqMetni(s);
  if (/^(?:sahibin göndərdiyi video|təcili xəbər|son dəqiqə|maraqlı (?:video|görüntülər)|günün videosu|videoda görünənlər)$/.test(t)) return false;
  if (/(?:^| )(?:görüntülər\p{L}*|kadrlar\p{L}*|video\p{L}*) (?:sosial (?:şəbəkələrdə|mediada) |internetdə )?(?:(?:böyük )?maraqla qarşılan|(?:böyük )?maraq doğur|diqqət çək|viral ol)\p{L}*$/u.test(t)) return false;
  if (/hərəkət edən (?:şəxsin|insanın|birinin) (?:görüntüləri|videosu)(?: |$)/u.test(t)) return false;
  if (/(?:^| )(?:altdakı yazıda|ekrandakı yazıda|kadrın aşağısında|kadrlarda görünən|videoda gördüyünüz|videonun altında) /.test(t)) return false;
  if (/^(?:kadrda|videoda|görüntüdə|şəkildə) .*(?:görünür|əks olunub|göstərilir|yer alır)$/.test(t)) return false;
  if (/(?:^| )(?:danışır|danışdı|çıxış (?:edir|etdi)|nitq söyləyir|açıqlama (?:verdi|verir)|müsahibə (?:verdi|verir)|sual(?:lar)?a cavab verir|oturub|əyləşib|kameraya baxır)$/.test(t) &&
      !/ (?:barədə|haqqında|haqda|ilə bağlı|dair|uğrunda|əleyhinə|lehinə|səbəbindən|üzündən|etiraz olaraq) /.test(t)) return false;
  return true;
}
function linksiz(s) {
  return String(s || "")
    .replace(/https?:\/\/\S+/gi, "")
    .replace(/\bwww\.\S+/gi, "")
    .replace(/[ \t]{2,}/g, " ")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
// İlk sətir rubrika, əsas xəbər növbəti sətir ola bilər. Seçim,
// təkrar yoxlaması və montaj eyni mənbə başlığını görməlidir.
const RUBRIKA = /^(?:son dəqiqə|təcili(?: xəbər)?|günün xəbəri|video|xəbər)[!:,. –—-]*$/iu;
const QEYRI_XEBER = /[@#]|https?:|www\.|^(?:abunə|ətraflı|bizi izlə|mənbə(?!\p{L}))/iu;
const XIDMET = /^\(?(?:video|foto|görüntü|kadr|çəkiliş|видео|фото|источник|source|credit|photo|via)(?!\p{L})|^\S+\.\p{L}{2,}(?:\/|$)|abunə ol|follow|subscribe|link in bio|подпис|ссылк/iu;
// Təsvirin altındakı çağırış, sual və imza da kiçik hərflə başlaya bilər.
const CAGIRIS = new RegExp("^(?:müəllif|avtor|автор|kaynak|yazar)\\s*[:–—-]|^link(?!\\p{L})|^\\S+\\.\\p{L}{2,3}\\s+(?:xəbər|bildir|yaz)|^dm (?:for|us|me)(?!\\p{L})|" +
  "^(?:son xəbərlər|bizimlə əlaqə|kanala qoşul|kanalımıza|xəbərləri bizdən|наш канал)|" +
  "(?<!\\p{L})(?:(?:şərh|rəy)(?:lər)?də|bio(?:da)?|bəyən(?:in|məyi)|paylaşın|izləyin|unutma(?:yın)?|fikr(?:iniz|inizi)|sizcə|siz nə|nə düşünürsünüz|" +
  "takip (?:et\\p{L}*|edin)|yorum(?:lara|larda|unuzu)|beğenmeyi|unutmayın|abone ol|лайк\\p{L}*|(?:пиши|жд|делитесь)[^.!?]{0,30}коммент\\p{L}*|в коммент(?:ах|ариях)|в (?:профиле|шапке)|как (?:вам|думаете)|" +
  "что (?:вы )?думаете|comment (?:below|your)|tag (?:a|your|someone)|what do you think|like and)(?!\\p{L})","iu");
const HESAB = /\S\s+\d{1,3}\s*[:–-]\s*\d{1,3}\s+\S/u;
// «Qarabağ 3:1 Neftçi» bitmiş sətirdir, «Qarabağ 3:1 hesabı ilə» isə davam edir.
const HESAB_SETRI = /(?<![Ss]aat)\s\d{1,3}\s*[:–-]\s*\d{1,3}\s+\p{Lu}[\p{L}\s.'’-]{0,30}$/u;
const bezeksiz = s => s.replace(/^[\s\p{Extended_Pictographic}\ufe0f\u200d]+|[\s\p{Extended_Pictographic}\ufe0f\u200d]+$/gu,"");
// Müəllif cümləni sətirlərə bölə bilər: «…4 avtomobilin eyni anda ⏎ cərimələnməsinə
// səbəb oldu» (tg-sia_az/14578). Yarımçıq sətir başlıq deyil. Davamı bitişik sətrin
// kiçik hərfi, vergül, bağlayıcı və ya böyük hərflə yazılmış yiyəlik hal göstərir.
// Boş sətir həmişə sərhəddir. Rubrika, hesab, keçid və çağırış cümlənin davamı deyil.
function davamdir(a, b) {
  const son = bezeksiz(a);
  if (!/\p{L}/u.test(son) || /[.!?…:;؟？]["»”)]*$/u.test(son) || RUBRIKA.test(son) || /^#[\p{L}\d_]+$/u.test(son) ||
      QEYRI_XEBER.test(b) || XIDMET.test(b) || CAGIRIS.test(b) || HESAB.test(b) || HESAB_SETRI.test(son) || kecidYazisi(b)) return false;
  // «iPhone» yeni cümlənin ilk sözü də ola bilər.
  if (/^["“«(]?(?=[\p{Script=Latin}\p{Script=Cyrillic}])\p{Ll}(?!\p{Lu})/u.test(b)) return true;
  return /^["“«(]?[\p{L}\p{N}]/u.test(b) && (/(?:,|(?<!\p{L})(?:və|ki|ilə|həm|amma|lakin))$/iu.test(son) ||
    (!/\p{Ll}/u.test(son+b) && /N[IİUÜ]N$/u.test(son)));
}
function butovSetirler(metn) {
  const out = [];
  let bosluq = true;
  for (const xam of String(metn || "").normalize("NFC").split(/\r?\n/)) {
    const s = xam.trim();
    if (!s) { bosluq = true; continue; }
    const son = out.at(-1), davam = s.replace(/(?:\s*#[\p{L}\d_]+)+$/u,"");
    if (!bosluq && son.say<5 && son.s.length<300 && davamdir(son.s,davam)) { son.s += " "+davam; son.say++; }
    else out.push({s,say:1,ilk:s.length});
    bosluq = false;
  }
  // Birləşən hissədə yalnız sətrin kəsdiyi cümlə qalır, sonrakılar ayrıdır.
  // Birinci sətirdə tam cümlə varsa, o özü bəsdir. «SON DƏQİQƏ! Metropolitendə
  // rəis ⏎ vəzifəsindən azad edildi» isə iki sözlük nidada kəsilmir.
  return out.flatMap(({s,say,ilk})=>{
    if (say===1) return [{s,say}];
    const son = cumleSonlari(s), tam = son.findLast(i=>i<ilk && s.slice(0,i).match(/\p{L}+/gu)?.length>3), n = tam || son.find(i=>i>=ilk);
    return n ? [{s:s.slice(0,n),say:tam ? 1 : say},{s:s.slice(n).trim(),say:1}] : [{s,say}];
  });
}
// Adın və ixtisarın nöqtəsi cümlənin sonu deyil: «S. Vurğun», «prof. Əliyev», «ул. Ленина».
const KISALTMA = /(?<!\p{L})(?:\p{L}|prof|dos|doç|akad|dr|mr|mrs|ms|st|vs|no|jr|küç|pr|mln|mlrd|min|səh|ул|пр|просп|им|млн|млрд|тыс|руб|обл)$/iu;
function cumleSonlari(s) {
  return [...s.matchAll(/[.!?…]["»”)]*(?=\s+["“«(]?[\p{Lu}\p{N}])/gu)]
    .filter(m=>m[0][0]!=="." || !KISALTMA.test(s.slice(0,m.index))).map(m=>m.index+m[0].length);
}
function menbeSetri(metn) {
  const butov = butovSetirler(metn);
  while (butov.length && kecidYazisi(butov[0].s)) butov.shift();
  const [ilk="", ikinci=""] = butov.map(x=>x.s);
  const ad = bezeksiz(ilk), fakt = bezeksiz(ikinci);
  const adi = {basliq:ilk};
  if (!fakt || ad.length>70 || /[?？؟]/.test(ad) || !/\p{L}/u.test(fakt) || QEYRI_XEBER.test(fakt)) return adi;
  if (RUBRIKA.test(ad) ||
      !ad || /^#[\p{L}\d_]+$/u.test(ad)) return {basliq:fakt,etiket:ad};
  if (ad.length + fakt.length > 157 || /[@#]|https?:|www\./iu.test(ad)) return adi;
  // Saatı və tarix aralığını nəticə kimi oxuma. Hesabın hər iki
  // tərəfində komanda adı, yuxarıda yarış adı olmalıdır.
  const yaris = /(?:liqası|kuboku|çempionatı|liqa|turniri|final|league|championship|cup)(?!\p{L})/iu.test(ad);
  const oyun = yaris && fakt.match(/^(.+?)\s+(\d{1,3})\s*[:–-]\s*(\d{1,3})\s+(.+)$/u);
  if (oyun && [oyun[1],oyun[4]].every(t=>/\p{L}/u.test(t) && t.length<=45) &&
      !/(?:^|\s)saat\s/iu.test(fakt) && !/\s\d\d:\d\d\s/u.test(fakt)) {
    const terefler=[oyun[1],oyun[4]].map(s=>s.replace(/["“”«»]/gu,"").trim());
    return {basliq:ad.replace(/:$/,"")+" — "+fakt,etiket:ad,hesab:oyun[2]+":"+oyun[3],terefler};
  }
  if (ad.endsWith(":") && !/[.!?]\s+\p{L}/u.test(fakt)) return {basliq:ad+" "+fakt,etiket:ad};
  return adi;
}
function eyniMovzu(a, b) {
  if (eyniBasliq(a, b)) return true;
  const stem = w => w.slice(0, 5);
  const A = sozler(a), text = sozler(b), B = new Set(text.map(stem));
  if (A.some(w => w.length >= 5 && B.has(stem(w)))) return true;
  // «Park» və «parkda» eyni sözdür. İlk dörd hərfi eyni olan «parkinq»
  // və ya təkcə ümumi söz, şəhər adı və rəqəm kifayət etmir.
  const yerlik = new Set(text.filter(w => /^\p{L}{4}d[aə]$/u.test(w)).map(w => w.slice(0, 4)));
  return A.some(w => w.length === 4 && yerlik.has(w) && !UMUMI.has(w) && !yerAdi.test(w)) && !ferqliHadise(a, b);
}
// Paylaşım yazısı: yalnız videoya uyğun azərbaycanca. Mənbənin başqa hekayəsi və keçid düşür.
function yazi(x) {
  const title = linksiz(x?.title);
  // «Ulduz», «Sevil» kimi qısa adlarda xəbər başlığının hərf meyarı işləmir.
  // Yalnız danışığı təsdiqlənmiş klipdə filmin öz adını, əlavə izahsız götür.
  if (x?.kino && x.dil === "az" && typeof x.film === "string" && title === kinoBasliq(x.film) &&
      /\p{L}/u.test(title) && !/[^\p{Script=Latin}\p{N}\p{P}\p{Zs}]/u.test(title)) return title;
  if (!menaliBasliq(title, { sahib: !!x?.sahib })) return "";
  const govde = [x?.tesvir, x?.summary, x?.text].map(linksiz).find(t => t && basliqMetni(t) !== basliqMetni(title) && menaliBasliq(t) && eyniMovzu(title, t)) || "";
  const metn = [title, govde].filter(Boolean).join("\n\n");
  return /https?:\/\/|\bwww\./i.test(metn) ? "" : metn;
}
function hadisə(x) {
  if (x?.sahib && !x.text && x.title === "Sahibin göndərdiyi video") return "";
  return sozler(`${x?.text || ""} ${x?.title || ""}`).slice(0, 14).sort().join(" ");
}
const basliqMetni = t => linksiz(t).normalize("NFC").toLocaleLowerCase("az").replace(/[^\p{L}\p{N}]+/gu," ").trim();
const ferqlendirici = t => t.length >= 22 && new Set(t.split(" ")).size >= 4 && t !== "sahibin göndərdiyi video";
// Mövzunun oxşarlığı dərcin sübutu deyil. Tam, fərqləndirici başlığı ayrıca sətirlə tutuşdur.
function deqiqBasliq(a,b) {
  const ad = basliqMetni(a);
  return ferqlendirici(ad) && String(b || "").split(/\r?\n/).some(line => basliqMetni(line) === ad);
}
// Ümumi sözlər üst-üstə düşsə də başqa şəhər və ya marşrut nömrəsi ayrı xəbərdir.
// Yer adını şəkilçisiz müqayisə edirik. Tərəflərin birində yer yoxdursa fərq sübut olunmur.
// Naxçıvan rayonları həm seçimin, həm də hadisə müqayisəsinin bir hissəsidir.
// Babək şəxs adı da ola bilər. İranın Culfasını yerli xəbər sayma.
const naxcivan = /(?<!\p{L})(?:şahbuz|şərur|ordubad|sədərək|kəngərli|babək(?=də|dən|\s+(?:rayon|şəhər|prospekt))|(?<!iran(?:ın)?[\s-]+)culfa)/u;
const seher = new RegExp("(" + yerAdi.source + "|" + naxcivan.source + ")(?:da|də|dan|dən|dakı|dəki|ya|yə|a|ə|n?[ıiuü]n)?(?!\\p{L})", "gu");
const yerler = t => Array.from(t.matchAll(seher), m => m[1] === "baku" ? "bakı" : m[1])
  .filter(w => w !== "azərbaycan" && w !== "azerbaycan");
const reqemler = t => (t.match(/\d+/g) || []).join(" ");
// Xəsarət alanların sayı dəyişə bilər. Marşrut, reys və məktəb nömrələri isə fərqləndiricidir.
const nomreler = t => (t.match(/(?:\d+ (?:saylı|nömrəli)|(?:reys|marşrut|xətt|avtobus) \d+)/gu) || []).join(" ");
// Natiqin adı və sitatdakı şəxsin adı ayrıca xəbərdə də keçə bilər.
// Yalnız hər iki tərəfdə kifayət qədər məzmun olduqda və ortaq sözlərin
// hamısı adlardan ibarət olduqda bu xəbərləri ayır.
function sitatAyridir(a,b) {
  const m = String(a || "").match(/^[^\p{L}\p{N}]*(\p{Lu}\p{L}+(?:\s+\p{Lu}\p{L}+){1,3})\s*:\s*["“«]([^"“”«»]+)["”»]/u);
  if (!m) return false;
  const adlar = new Set(sozler(m[1]));
  const soz = m[2].match(/\p{Lu}\p{Ll}{3,}/gu) || [];
  if (!soz.length || adlar.size < 2) return false;
  for (const ad of soz) adlar.add(ad.toLocaleLowerCase("az"));
  const B = new Set(sozler(b));
  if ([...adlar].filter(w => B.has(w)).length < 3) return false;
  const movzu = t => new Set(sozler(t).filter(w => !adlar.has(w)).map(w => w.slice(0,4)));
  const x = movzu(m[2]), y = movzu(b);
  return x.size >= 2 && y.size >= 2 && ![...x].some(w => y.has(w));
}
function ferqliHadise(a,b) {
  const x = basliqMetni(a), y = basliqMetni(b);
  const n = nomreler(x), m = nomreler(y);
  if (n && m && reqemler(n) !== reqemler(m)) return true;
  // Eyni şəhərdə iki ayrı ünvan ola bilər. «Həmin küçə», kəsişmə və
  // bir neçə yoldan bəhs edən başlıqdan tək ünvan çıxarma.
  const unvan = t => {
    if (/kəsişmə|qovşağ|qovşaq/u.test(t)) return "";
    const yollar = t.match(/(?:^| )(?:küçə|prospekt|şosse)\p{L}*/gu);
    if (yollar?.length !== 1) return "";
    return t.match(/(?:^| )(azadlıq|xətai|nizami|füzuli|nəsimi|təbriz|neftçilər|inşaatçılar|babək|xocalı|moskva|tbilisi|zığ|28 may|20 yanvar|vurğun|cavid|qarayev|zərdabi|əliyev) (?:küçəsi|prospekti|şossesi)\p{L}*(?: |$)/u)?.[1] || "";
  };
  const u = unvan(x), v = unvan(y);
  if (u && v && u !== v) return true;
  // Eyni şəxslərin qatıldığı ayrı mərasimlər. Təkcə «görüş» və ya
  // «səfər» kimi ümumi sözlər, yaxud birgə icmal fərq sübutu deyil.
  const merasim = t => {
    const yemek = /(?:^| )rəsmi (?:şam|nahar) yeməyi\p{L}*(?: |$)/u.test(t);
    const ziyaret = /(?:^| )(?:məzar|qəbr|şəhidlər xiyaban)\p{L}* ziyarət(?: |$)/u.test(t);
    return yemek === ziyaret ? "" : yemek ? "yemək" : "ziyarət";
  };
  const ilk = merasim(x), son = merasim(y);
  if (ilk && son && ilk !== son) return true;
  if (sitatAyridir(a,b) || sitatAyridir(b,a)) return true;
  const A = yerler(x), B = yerler(y);
  return A.length > 0 && B.length > 0 && !A.some(w => B.includes(w));
}
// Yeni nəticənin öz ilk dərc vaxtı var. Bu siqnal yalnız ilkin seçimi açır.
function yeniInkisaf(a,b) {
  const yeni = basliqMetni(a), evvel = basliqMetni(b);
  return INKISAF.some(([,re]) => re.test(yeni) && !re.test(evvel));
}
// 45 dəqiqədən sonra qismən oxşarlıq kifayət etmir. Bütöv başlığa yalnız qısa
// əlavə gələndə də (məsələn, adın önünə vəzifə yazılanda) hadisə dəyişmir.
function tamHadise(a,b) {
  const [qisa, uzun] = a.length <= b.length ? [a,b] : [b,a];
  return (" " + uzun + " ").includes(" " + qisa + " ") && ferqlendirici(qisa) &&
    uzun.split(" ").length - qisa.split(" ").length <= 3 && reqemler(qisa) === reqemler(uzun);
}
function eyniBasliq(a, b) {
  const x=sozler(a), y=sozler(b);
  return ortaqSozler(x,y) && !ferqliHadise(a,b);
}
// Məsələn, başlıqda Bakı üç dəfə yazılanda tək yer adı üç fakt
// deyil. Müqayisənin istiqaməti ilk dərc vaxtını dəyişməməlidir.
function ortaqSozler(x,y) {
  const A=new Set(x), B=new Set(y);
  if (A.size<3 || B.size<3) return x.length>=2 && x.join(" ")===y.join(" ");
  let n=0;
  for (const w of A) if (B.has(w)) n++;
  return n/Math.min(A.size,B.size)>=0.6;
}
// Xəbər 180 dəqiqədən köhnədirsə getmir. Dərc vaxtı bilinmirsə ilk göründüyü vaxt sayılır və atılmır.
function teze(x, now, goren, articles = []) {
  if (!x || !xeberdir(x)) return "";
  const pub = x._derc || ilkVaxt(x,now,goren,articles);
  const yas = (now - pub) / 60000;
  if (yas > TEZE_DEQ) return `köhnə xəbər: ilk dərc ${Math.round(yas)} dəq əvvəl (hədd ${TEZE_DEQ} dəq)`;
  return "";
}
const tecilidir = (x, now, goren) => {
  if (!xeberdir(x)) return false;
  const pub = Date.parse(x.publishedAt || "");
  const t = Number.isFinite(pub) ? pub : Number(goren) || now;
  return now - t <= 20 * 60e3;
};
// Köhnə sistemdə başlıq təkrarı göndərişdən əvvəl boş rezervlə bağlanırdı.
// Yalnız sahibin keçiddən SONRA verdiyi yeni tapşırıq həmin qeydi əvəz edə bilər.
function kohneRezerv(p,x,basla) {
  return p?.id === x.id && p.nov === "sahib" && p.t > 0 && p.t*1000 < basla &&
    p.proses == null && Array.isArray(p.nets) && p.nets.length === 0;
}
function yeniden(x,state,env) {
  const basla = Date.parse(env.VIDEO_SAHIB_BASLA);
  if (!x.sahib || !(Date.parse(x.gelib) >= basla) || !state.sahibBitdi?.includes(x.id)) return false;
  const rows = state.posted.filter(p => p.id === x.id);
  return rows.length > 0 && rows.every(p => kohneRezerv(p,x,basla));
}
function berpaVaxti(x,now) {
  const yas = now - Date.parse(x.gelib);
  return yas >= 0 && yas < 86400e3;
}
// Əsas proses imzanı həm girişdə, həm rezervdən əvvəl yoxlayır. Açar
// verilməyən montajçı yalnız həmin prosesdən aldığı namizədi müqayisə edir.
function berpa(x,env,ilkin=false,now=Date.now()) {
  const b = x?._berpa;
  if (!b || !x.sahib || !x.sahibBot || x.nov!=="sahib" || !/^berpa-[a-f0-9]{32}$/.test(x.id) ||
      !x._ilkinId || x._ilkinId===x.id || !Array.isArray(b.nets) || !b.nets.length) return false;
  if (b.operator===1) {
    const r = require("../sahib-yeniden.cjs").operator(x,env || process.env,ilkin,now);
    return r?.id===x.id && r.berpa.sha256===b.sha256 && b.v===1 &&
      JSON.stringify(r.berpa.nets)===JSON.stringify(b.nets);
  }
  const Y = require("../sahib-yeniden.cjs"), it = {id:x._ilkinId,gelib:x.gelib,berpa:b};
  const acar = env || (process.env.TELEGRAM_BOT_TOKEN && process.env);
  return x._sahibImzali===true && x._budaq===true && (acar ? Y.acar(it,acar)===x.id : !!Y.forma(it));
}
function menbe(x) {
  return x?._berpa && x._ilkinId ? {...x,id:x._ilkinId} : x;
}
// Montaj başlığı dəyişə bilər. Mənbə mətnindən artıq saxlanmış hadisə izini də
// müqayisə et. Ümumi redaksiya sözləri və tək bir adamın adı kifayət etmir.
const UMUMI = new Set("olan olub edib üçün kimi bild yeni həmi xəbə şəbə vide görü kadr yayı veri edil olun isti başq məlu prez regi rayo əraz göst şərh açıq".split(" "));
function kokler(t) {
  return new Set(sozler(t).map(w=>w.slice(0,4)).filter(w=>!UMUMI.has(w)));
}
function izlerOxsar(a,b) {
  const min = Math.min(a.size,b.size);
  if (min < 3) return false;
  let n = 0;
  for (const soz of a) if (b.has(soz)) n++;
  return n >= 3 && n / min >= 0.75;
}
const izler = new WeakMap();
function hadiseIzi(p) {
  const ad = String(p.title || p.text || ""), iz = izler.get(p);
  if (iz && iz.ad === ad && iz.hadise === p.hadise) return iz;
  const metn = basliqMetni(ad);
  const yeni = {ad,metn,hadise:p.hadise,basliq:kokler(metn),menbe:kokler(p.hadise)};
  izler.set(p,yeni);
  return yeni;
}
function eyniXeber(a,b) {
  if (tamHadise(a.metn,b.metn)) return true;
  if (!izlerOxsar(a.basliq,b.basliq) && !izlerOxsar(a.basliq,b.menbe) && !izlerOxsar(b.basliq,a.menbe)) return false;
  if (ferqliHadise(a.metn,b.metn)) return false;
  // Ayrı tərəflərlə imzalanmış eyni tipli müqavilələri birləşdirmə.
  const yadAd = (x,y) => (x.ad.match(/\p{Lu}\p{Ll}{3,}/gu) || []).some(w => {
    const kok = w.toLocaleLowerCase("az").slice(0,4);
    return !UMUMI.has(kok) && !y.basliq.has(kok) && !y.menbe.has(kok);
  });
  return !(yadAd(a,b) && yadAd(b,a));
}
const redaksiyaXeberi = x => !x?.sahib && !x?.kino && !["kino","maraqli","hesab"].includes(x?.m) &&
  (xeberdir(x) || x?.nov === "ig");
// Eyni xəbərin sonrakı Meta qəbzi ayrıca hesab tarixçəsinə düşür,
// ümumi bölgü və hadisə müqayisəsində isə yalnız ilk xəbər sayılır.
// Hər hesabın ayrıca ritmində yalnız həmin hesaba aid sətirlər var.
function ilkDercler(rows=[]) {
  if (!rows.some(p=>p?.capraz)) return rows;
  const varOlan=new Set(rows.filter(p=>p && !p.capraz && p.nets?.length).map(p=>p.id));
  return rows.filter(p=>{
    if (!p?.capraz) return true;
    if (varOlan.has(p.id) || !p.nets?.length) return false;
    varOlan.add(p.id);
    return true;
  });
}
function bagliXeberler(x,state,now) {
  if (!x) return [];
  const ad = x.title || x.text, hadise = hadisə(x), sec = Math.floor(now/1000);
  const iz = redaksiyaXeberi(x) && hadiseIzi({title:ad,hadise});
  const guclu = iz && ferqlendirici(iz.metn);
  const eyni = [];
  for (const p of ilkDercler(state.posted || [])) {
    if (!p || (x.sahib && x._yeniden && kohneRezerv(p,x,x._yeniden))) continue;
    // Başlığı eyni qalsa da ayrı tarixlərin proqnozu ayrı xəbərdir.
    // Fayl, kadr, nitq və ID təkrarı bundan əvvəl ayrıca yoxlanılır.
    if (p.proqnoz && x.proqnoz && p.proqnoz !== x.proqnoz) continue;
    const yas = sec - Number(p.t);
    const yaxin = yas <= TEKRAR_DEQ * 60;
    // Əvvəlki müqayisə montaj və rezerv arasında da qüvvədədir.
    const bagli = iz && ((x.hadiseId && x.hadiseId === (p.hadiseId || p.id)) ||
      (x.evvelkiBasliq && x.evvelkiBasliq === p.title));
    // Keşdə ilk məlumat və onun əlavəsi qaldıqca eyni konkret başlıq
    // başqa gün və başqa kanalda da yeni hadisəyə çevrilmir.
    const tam = guclu && p.nets?.length && !p.kino && yas >= HADISE_H * 3600 &&
      p.title && tamHadise(iz.metn,hadiseIzi(p).metn);
    if (bagli || tam || (yaxin && ((hadise && p.hadise === hadise && !ferqliHadise(ad,p.title)) ||
        (x.sahib ? deqiqBasliq : eyniBasliq)(ad,p.title))) ||
        (iz && yas < HADISE_H * 3600 && (p.nets?.length || (yaxin && p.proses)) &&
          !p.kino && eyniXeber(iz,hadiseIzi(p)))) eyni.push(p);
  }
  // Üçüncü xəbər yalnız ilk başlığa oxşasa belə artıq verilmiş əlavəni say.
  if (eyni.length === 1 && !eyni[0].ikinci) {
    const id = eyni[0].hadiseId || eyni[0].id;
    const ikinci = (state.posted || []).find(p => p?.ikinci && p.hadiseId === id && (p.nets?.length || p.proses));
    if (ikinci) eyni.push(ikinci);
  }
  return eyni;
}
function evvelkiBasliq(x,state,now) {
  if (!redaksiyaXeberi(x)) return "";
  const eyni = bagliXeberler(x,state,now);
  return eyni.length === 1 && !eyni[0].ikinci && eyni[0].nets?.length ? eyni[0].title || "" : "";
}
// Gözləyən paket və rezerv yalnız öz hesab siyahısına aiddir, siyahı
// yoxdursa bütün hesablar sayılır.
const {hesablar:HESABLAR} = require("../sahib-yeniden.cjs");
const paketHesab = g => g.sahib && Array.isArray(g.tekrar) ? g.tekrar : g.yalnizTikTok && !g.sahib ? ["tiktok"] : HESABLAR;
const CAVABSIZ = "eyni video göndərilir və ya cavabı təsdiqlənməyib", NOVBEDE = "ilk göndəriş hələ növbədədir",
  FASILEDE = "hesabın fasiləsi və ya həddi bitməyib";
// Göndəriş dərcə çatmadan dayanıb: həmin hesabda video yoxdur, cavab gözlənilmir.
const dercsiz = (p,n) => p.derceCatmadi?.[n] > 0 && p.derceCatmadi[n] === p.cehdVaxt?.[n];
// Əmrin hesablarından biri üçün əvvəlki göndəriş açıqdırsa → səbəb, yoxsa "".
function aciqGonderis(p,nets,state,now) {
  const sec = list => nets.filter(n=>list.includes(n) && !p.nets.includes(n));
  const cavabsiz = sec([...Object.keys(p.cehdVaxt || {}).filter(n=>!dercsiz(p,n)),...(p.proses ? p.hedefler || HESABLAR : [])]);
  if (cavabsiz.length) return CAVABSIZ + ": " + cavabsiz.join(", ");
  const novbede = sec((state.gozle || []).filter(g=>g.id===p.id && g.until>now).flatMap(paketHesab));
  return novbede.length ? NOVBEDE + ": " + novbede.join(", ") : "";
}
// Oxşar başlıq 45 dəq, eyni xəbər 24 saat, eyni media hash isə həmişə təkrardır.
// İlkin seçim yalnız müqayisə üçün kadr yoxlamasına buraxır. Rezervdə istisna
// sırf konkret ilk xəbərlə müqayisə olunmuş yeni, çox mühüm fakta verilir.
function tekrar(x, state, now, { ilkin = false, env } = {}) {
  const sec = Math.floor(now / 1000);
  if (x?._berpa) {
    // Yeni rezerv üçün 24 saat. Əvvəldən rezerv olunmuş hesabın qəbzi
    // və eyni şifrəli montajın növbəsi öz ayrıca müddəti ilə işləyir.
    if (!berpaVaxti(x,now) || !berpa(x,env,ilkin,now)) return "yenidən paylaşma əmri təsdiqlənmədi";
    if (state.sahibBitdi?.includes(x.id)) return "eyni video əmri artıq tamamlanıb";
    // Yalnız əvvəlki uğurlu dərcin qəbzi istisna edilir. Başlanmış,
    // cavabı itmiş və ya eyni hesaba artıq təkrarlanmış işi yenidən açma.
    const kec = new Set(), gec = new Set();
    for (const p of state.posted || []) {
      if (!p) continue;
      if (p.id===x.id) return "eyni video əmri artıq işlənib";
      if (!(p.id===x._ilkinId || p.berpaAsli===x._ilkinId || p._avtoId===x._ilkinId ||
          (x._avtoId && p.id===x._avtoId) || (x.hash && x.hash===p.hash) ||
          (x.goruntuIzi && p.goruntuIzi && require("./goruntu-izi.cjs").eyni(x.goruntuIzi,p.goruntuIzi)))) continue;
      if (!Array.isArray(p.nets) || !p.nets.length) return CAVABSIZ;
      // Açıq cəhd yalnız öz hesabını saxlayır. YouTube-un itmiş cavabı başqa
      // dörd hesaba verilən əmri saatlarla dayandırmışdı (X 2129477512694473003).
      const aciq = aciqGonderis(p,x._berpa.nets,state,now);
      if (aciq) return aciq;
      // Sahib təkrar videonu da silib yeni əmr verə bilər (26 dekabr, siyahısı
      // kəsilmiş qol videosu). Əmr hesabın qəbulundan sonra yazılıbsa, yeni işdir.
      // Əmrdən sonra qəbul edən hesab kənarda qalır, qalanları yeni montajı alır.
      const tekrari = p.berpaAsli || /^berpa-/.test(p.id);
      const evvelki = n => (p.vaxt?.[n] ?? p.bitdi ?? (tekrari ? NaN : p.t*1000)) < Date.parse(x.gelib);
      for (const n of x._berpa.nets) if ((p.nets.includes(n) || tekrari && p.berpaNets?.includes(n)) && !evvelki(n)) gec.add(n);
      kec.add(p);
    }
    x._catib = [...gec];
    if (x._berpa.nets.every(n=>gec.has(n))) return "eyni video həmin hesaba yenidən verilib";
    if (kec.size) state = {...state,posted:state.posted.filter(p=>!kec.has(p)),
      hash:[...kec].some(p=>p.hash===x.hash) ? (state.hash || []).filter(h=>h!==x.hash) : state.hash};
  }
  const kec = p => x?.sahib && x._yeniden && kohneRezerv(p,x,x._yeniden);
  const caprazOz = p => x?._capraz && p && String(p.id) === String(x.id);
  if (x?.hash && (state.hash || []).includes(String(x.hash)) &&
      !state.posted?.some(p => (kec(p) || caprazOz(p)) && p.hash === x.hash)) return "eyni media hash";
  for (const p of state.posted || []) {
    if (!p || kec(p)) continue;
    if (x?.hash && p.hash && p.hash === x.hash && !caprazOz(p)) return "eyni media hash";
    if (x?.nitqIzi && p.nitqIzi && !(caprazOz(p) && x.hash && p.hash===x.hash) &&
        MV.eyniNitq(x.nitqIzi,p.nitqIzi)) return "eyni danışıq hissəsi";
    if (x?.goruntuIzi && p.goruntuIzi && !caprazOz(p) && require("./goruntu-izi.cjs").eyni(x.goruntuIzi,p.goruntuIzi)) return "eyni video kadrları";
    if (x?.id && (String(p.id) === String(x.id) || (x._avtoId && x._avtoId === p.id) || p._avtoId === x.id) &&
        (p.nets?.length || p.cehdVaxt && Object.keys(p.cehdVaxt).length || p.derceCatmadi && Object.keys(p.derceCatmadi).length ||
          p.proses || sec - Number(p.t) <= TEKRAR_DEQ * 60)) {
        // Artıq bir hesaba çıxmış video qalan hesaba eyni faylla gedir.
        if (x._capraz && String(p.id) === String(x.id) && (x._caprazNet || []).every(n => !(p.nets || []).includes(n) && !p.cehdVaxt?.[n])) continue;
        return "eyni video";
      }
  }
  // Qalan hesab eyni dərcin davamıdır. Öz qəbzi eyni hadisə sayılmır.
  const eyni = bagliXeberler(x,state,now).filter(p => !(x?._capraz && p.id === x.id));
  const p = eyni[0];
  if (eyni.length > 1 || p?.ikinci) return "eyni hadisə barədə artıq iki xəbər var";
  if (p) {
    const ad = x.title || x.text;
    const qadağa = "eyni hadisə " + Math.round((sec-p.t)/60) + " dəq əvvəl";
    if (!redaksiyaXeberi(x) || !p.nets?.length || !p.hash || !p.title || !p.id || p.id === x.id ||
        basliqMetni(ad) === basliqMetni(p.title)) return qadağa;
    if (!yeniInkisaf(ad,p.title) && tamHadise(basliqMetni(ad),basliqMetni(p.title))) return qadağa;
    if (!ilkin) {
      if (x.coxMuhum !== true || x.yeniFakt !== true || !x.hash || x.evvelkiBasliq !== p.title) return qadağa;
      x.hadiseId = p.hadiseId || p.id;
      x.ikinci = true;
    }
  } else if (x?.ikinci || x?.evvelkiBasliq) return "eyni hadisə üçün əvvəlki xəbər təsdiqlənmədi";
  return x ? MV.limit(x,state,now) : "";
}
// Eyni filmin adı kataloqda və televiziya arxivində iki cür yazılır.
function kinoAcar(ad) {
  const acar = basliqMetni(String(ad || "").toLocaleLowerCase("az").replace(/\((?:film|kinofilm)[^)]*\)/gu," "));
  return acar === "qaynana" ? "qayınana" : acar;
}
// Dərc cavabı gəlməyən səhnə gündəlik saya düşmür. Başqa kanalda eyni
// əsəri yeni video kimi seçmə, amma başqa əsərlərin növbəsini də saxlama.
function kinoGozleyen(state) {
  const gozleyen = new Map();
  for (const p of [...(state.posted || []), ...(state.evvel || [])]) {
    if (!p?.kino || !p.id || p.sahib || p.pay==="sahib" || p.nov==="sahib" || p.botTesdiq) continue;
    const aciq = ["facebook","instagram","youtube"].some(n =>
      !p.nets?.includes(n) && !dercsiz(p,n) &&
      (p.cehdVaxt?.[n]>0 || (p.proses && (!p.hedefler || p.hedefler.includes(n)))));
    if (!aciq) continue;
    const id = String(p.id);
    if (!gozleyen.has(id)) gozleyen.set(id,{id,film:kinoBasliq(p.film || p.title)});
  }
  return [...gozleyen.values()];
}
function kinoYeri(state, now, film, gun = 3, id) {
  if (state.posted?.some(p => p.kino && p.pay !== "sahib" && p.proses && now/1000 - p.t < 900)) return "kino göndərilir";
  const day = baku(now).day;
  const bu = (state.kino || []).filter(k => baku(k.t * 1000).day === day).sort((a, b) => b.t - a.t);
  if (bu.length >= KINO_GUN) return `kino: bu gün ${bu.length} klip var (hədd ${KINO_GUN})`;
  const son = Math.max(0,...(state.kino || []).map(k=>k.t));
  if (son && now / 1000 - son < KINO_ARA_S) return `kino: sonuncu ${Math.round((now / 1000 - son) / 60)} dəq əvvəl (ara 6 saat)`;
  // Montajdan sonra uzaq qəbzlər dəyişə bilər. Başqa mənbənin
  // eyni əsərini son rezerv zamanı da yoxla.
  if (film || id) {
    const ad = kinoAcar(film);
    if (kinoGozleyen(state).some(p => (id && p.id===String(id)) || (ad && kinoAcar(p.film)===ad)))
      return "kino: eyni əsərin dərc cavabı təsdiqlənməyib";
    if (ad && state.kino?.some(k => kinoAcar(k.film) === ad && now/1000 - k.t < gun*86400))
      return `kino: eyni əsər son ${gun} gündə verilib`;
  }
  return "";
}
function kinoBasliq(film) {
  const s = String(film || "").replace(/\s+/g, " ").trim().replace(/^["'«„“]+|["'»“”]+$/g, "").trim();
  return s ? s.slice(0, 80) : "";
}
// Siyasi mətn qapısı. Uşaq/qan/çılpaqlıq/süni görüntü kadr sorğusundadır, söz siyahısı ilə yox.
function siyasiMetn(x, { xarici = () => false, muxalifet = () => "", muxalifetMetn = () => "" } = {}) {
  const ad = muxalifet([x?.hesab, x?.source, x?.kanal, x?.muellif]);
  if (ad) return `müxalifət mənbəsi (${ad})`;
  const mt = muxalifetMetn(`${x?.title || ""} ${x?.text || ""}`);
  if (mt) return `müxalifət mətni (${mt})`;
  if (xarici(x)) return "xarici mənbədən Azərbaycan və ya rəhbərlik";
  return "";
}
// Qalıcı siyasi rədd yalnız açıq hücum və müxalifət təbliğatıdır. «Prezident sammitdədir» kimi rəsmi xəbər yapışmır.
function siyasiHucum(s) {
  const t = String(s || "").toLocaleLowerCase("az");
  return /hücum|təbliğ|müxalifət|təhqir|qırmızı xətt|dövlətə qarşı|devirmə/.test(t);
}
const sahibMesaji = red => RED_METN[red] || "";
// Rədd cavabına sahib «İstisna» yaza bilsin deyə mənbə ünvanı əlavə olunur. İctimai yazıya keçid düşmür.
function sahibXeber(red, x) {
  const metn = sahibMesaji(red);
  const link = String(x?.link || x?.sourceUrl || "").replace(/[?#].*$/, "");
  return metn && /^https:\/\//.test(link) ? metn + "\n" + link : metn;
}
// Sahibin «yenidən paylaş» əmri 3 dəqiqə sonra da saxlanırsa, səbəbi ona yazılır.
// Əmr 24 saata bitir, əvvəl heç bir xəbər getmirdi. Bitmiş əmrə mesaj yoxdur.
const BERPA_XEBER_MS = 180000;
function berpaMesaji(x,sebeb,state,now) {
  if (!x?._berpa || !sebeb || !(now - Date.parse(x.gelib) >= BERPA_XEBER_MS) ||
      state.sahibBitdi?.includes(x.id) || state.posted?.some(p=>p?.id===x.id)) return "";
  const adlar = {facebook:"Facebook",instagram:"Instagram",youtube:"YouTube",tiktok:"TikTok",telegram:"Telegram"};
  const ad = String(x._tgBasliq || x.title || x.text || "").split("\n")[0].trim().slice(0,120);
  const izah = {[CAVABSIZ]:" əvvəlki göndərişə cavab verməyib, video orada ola bilər. İki dəfə çıxmasın deyə gözləyirəm.",
    [NOVBEDE]:" üçün ilk göndəriş hələ növbədədir. İki dəfə çıxmasın deyə onun bitməsini gözləyirəm.",
    [FASILEDE]:" hazırda fasilədədir və ya həddi dolub. Açılan kimi göndərəcəyəm."};
  const [bas,siyahi] = sebeb.split(": "), hesab = siyahi && izah[bas] && siyahi.split(", ").map(n=>adlar[n] || n).join(", ");
  return "⚠️ " + (ad ? "«" + ad + "» yenidən" : "Video yenidən") + " paylaşılmayıb.\n" +
    (hesab ? hesab + izah[bas] : "Səbəb: " + sebeb.slice(0,300) + ".") + (/^https:/.test(x.link || "") ? "\n" + x.link : "");
}
const redmi = red => REDLER.has(red);
// Sıra: sahib → təcili → təzə Azərbaycan → dünya/X/Telegram/Instagram → qalan. Kvota və kino həddi yalnız sıranı dəyişir.
const MV = require("./movzu.cjs");
const PILLE = ["sahib", "tecili", "az", "hava", "dunya", "genis"];
// Bu redaksiyaların beynəlxalq xəbərləri təsdiq üçün seçilə bilər.
// Kanalın adı mövzunu Azərbaycan xəbəri etmir.
const beynelxalqVideo = ad => ad==="AnewZ" || ad==="AnewZ TV";
const azMenbe = x => Boolean(x?.az) || x?.nov === "fb" || x?.nov === "tg" || x?.nov === "rss" || (x?.nov === "ig" && x?.m !== "hesab");
const herf = s => String(s || "").toLocaleLowerCase("az").replace(/ə/g, "e").replace(/ı/g, "i").replace(/ö/g, "o").replace(/ü/g, "u").replace(/ğ/g, "g").replace(/ş/g, "s").replace(/ç/g, "c");
const AZ_YER = "baki gence semkir sumqayit naxcivan sirvan mingecevir lenkeran quba samaxi agdam xankendi susa yevlax berde zaqatala qax sabirabad salyan masalli astara imisli kurdemir goycay agsu ismayilli qusar xacmaz siyezen qobustan xezer qebele oguz balaken tovuz agstafa goranboy terter agcabedi beyleqan fizuli cebrail zengilan qubadli lacin kelbecer neftcala bilasuvar saatli hacigabul azerbaycan azerbaycanli qarabag masazir absheron abseron yasamal suraxani zabrat bilgeh pirallahi xirdalan sabuncu goygol goytepe agdere xocali xocavend zerdab samux gedebey xizi lerik yardimli sabran".split(" ");
const XARICI_YER = "qazaxistan qazaxstan praqa prague miami mayami israil israel alman germaniya pasinyan pashinyan turkiye istanbul ankara moskva moscow paris london tehran tbilisi erevan yerevan kiyev kyiv berlin madrid pekin tokyo tokiyo afina roma varshava".split(" ");
// Hər seçimdə yüzlərlə başlıq eyni söz siyahıları ilə tutuşdurulur.
const yerSozleri = list => new RegExp("(^|[^a-z])(?:"+list.join("|")+")");
const yerSozu=yerSozleri(AZ_YER), xariciSoz=yerSozleri(XARICI_YER);
// true: hadisə Azərbaycandadır və ya azərbaycanlını birbaşa tutur. false: xarici hadisə (Azərbaycan kanalı paylaşsa da). null: bəlli deyil.
function azHadise(x) {
  const t = herf(`${x?.title || ""} ${x?.text || ""}`);
  const yer = String(x?.title || "")+" "+String(x?.text || "");
  // Qazaxıstanı Qazax kimi sayma. Rayon və qəsəbələrin hallanmış
  // adlarını da eyni hadisənin yerini tutuşduran siyahıdan götür.
  // Media.az kimi yerli redaksiyalar hadisənin yerini rusca da yazır.
  // Kanalın adı və ya abunə keçidi təkbaşına məkan sübutu deyil.
  const rusYer = azMenbe(x) && /(?<!\p{L})(?:в|под|из)\s+(?:баку|азербайджан[еа]|сумга(?:йы|и)т[еа]|гяндж[еи]|нахчыван[еиа]|абшерон[еа]|шуш[еи]|шеки|ханкенди)(?!\p{L})/iu.test(yer);
  const az = rusYer || yerSozu.test(t) || yerler(yer.toLocaleLowerCase("az")).length > 0 || MV.lider(x) ||
    /(?:^|[^\p{L}])(?:Şəki(?:də|nin|dən|yə|ni|li)?|Kür çay[ı\p{L}]*|Şərqi Zəngəzur\p{L}*|Binə qəsəbə\p{L}*|Daşkəsən\p{L}*)(?!\p{L})/iu.test(yer);
  const xar = xariciSoz.test(t);
  if (MV.lider(x) || az && !xar) return true;
  if (xar && !az) return false;
  if (!xar && elaveYer(yer.replace(/(?:https?:\/\/|www\.|@|#)\S+/giu," ").toLocaleLowerCase("az"))) return true;
  if (/azerbaycan/.test(t)) return true;
  return null;
}
const havadir = x => x?.m === "hava" || x?.nov === "hava" || x?.tur === "hava";
function proqnoz(x) {
  if (!x || x.sahib || x.kino) return false;
  if (havadir(x) || x.category === "hava") return true;
  const t = linksiz([x.title,x.text || x.summary].filter(Boolean).join(" ")).toLocaleLowerCase("az");
  return /(?<!\p{L})(?:hava(?:nın)? (?:proqnoz|necə olacaq)|gözlənilən hava|(?:sabahın|günün) havası|weather forecast|прогноз погоды|hava durumu)/u.test(t) ||
    (/(?<!\p{L})(?:hava(?:nın)? (?:şərait|temperatur|yağıntılı|yağmursuz|dəyiş|sərinlə|soyuy)|yağış|leysan|sulu qar|qar yağ|yağıntı|külək(?! enerj)|dərəcə (?:isti|şaxta)|şaxta|duman)/u.test(t) &&
    /gözlənilir|yağacaq|əsəcək|olacaq|dəyişəcək|keçəcək|soyuyacaq|xəbərdarlıq|proqnoz/u.test(t));
}
function havaKohne(x, now) {
  if (!havadir(x)) return "";
  const t = Date.parse(x?.publishedAt || "");
  if (!Number.isFinite(t)) return "";
  if (baku(t).day < baku(now).day) return "hava köhnə gündür";
  return "";
}
// Hava da yalnız Azərbaycan xəbəri kimi və eyni vaxt pəncərəsində avtomatik gedir.
function avtomatik(x) {
  return Boolean(x?.sahib || (x?.kino && x?.dil === 'az' && x?.film) || azSayilir(x));
}
// Etibarlı Azərbaycan mənbəsinin xəbəri yer adı yazılmasa da yerli sayılır.
// Xarici hadisə və təhlükəsizlik rəddi bu siyahı ilə açılmır.
let azAdlar;
function etibarliAz(x) {
  if (!x || x.sahib || beynelxalqVideo(x.source)) return false;
  if (!azAdlar) {
    const adlar = new Set();
    for (const fayl of ["../../video-kanal.json", "../../video-yerli-tg.json", "../../video-yerli-tv.json"]) {
      try {
        const j = JSON.parse(require("node:fs").readFileSync(require("node:path").join(__dirname, fayl), "utf8"));
        for (const s of [...(j.telegram || []), ...(j.instagram || []), ...(j.tv || [])]) {
          if (s?.ad) adlar.add(String(s.ad).toLocaleLowerCase("az"));
          if (s?.kanal) adlar.add(String(s.kanal).toLocaleLowerCase("az"));
          if (s?.hesab) adlar.add(String(s.hesab).toLocaleLowerCase("az"));
        }
      } catch { /* siyahı oxunmasa yalnız yer adı qalır */ }
    }
    azAdlar = adlar;
  }
  return [x.source, x.kanal, x.hesab].some(v => v && azAdlar.has(String(v).toLocaleLowerCase("az")));
}
function mahni(x) {
  const t = `${x?.title || ""} ${x?.text || ""}`;
  return /(?<!\p{L})(?:mahnı(?:sı|nın|ya|dan)?|mahnisi|bəstələ|bestele|klipi təqdim)(?!\p{L})/iu.test(t) &&
    !/(?<!\p{L})(?:qəza|partlayış|yanğın|həlak|yaralan|saxlanıl|məhkəmə|prezident|nazir)(?!\p{L})/iu.test(t);
}
function azSayilir(x) {
  if (!x || x.sahib || x.kino || x.m === "kino" || x.m === "tamaşa" || x.m === "maraqli" || mahni(x)) return false;
  if (x._yerli !== undefined && !havadir(x)) return x._yerli===true && (xeberdir(x) || x.nov==="ig");
  if (x._az === false && !(etibarliAz(x) && azHadise(x) !== false)) return false;
  if (havadir(x)) return azHadise(x) !== false;
  if (!xeberdir(x) && x.nov !== "ig") return false;
  return azHadise(x) !== false && (x._az === true || azHadise(x) === true || etibarliAz(x));
}
// Əvvəlki jurnallarda pay sahəsi olmaya və ya bot təsdiqi "diger" yazıla bilər.
function payNovu(p) {
  if (p.botTesdiq) return "tesdiq";
  if (p.sahib || p.nov === "sahib" || p.pay === "sahib") return "sahib";
  return p.pay ?? (p.az === true ? "az" : p.az === false ? "diger" : undefined);
}
function elavePaylasim(p, pay = payNovu(p)) {
  return pay==="sahib" || pay==="tesdiq" || !!p.proqnoz || p.nov==="hava";
}
const redaksiya = p => p && ["az","diger"].includes(payNovu(p));
function bolgu(state, now, minimum = false) {
  const gun = baku(now).day;
  const s = ilkDercler(state.posted || []).filter(p => redaksiya(p) && (p.nets?.length || (p.proses && now/1000 - p.t < 900)) && baku(p.t * 1000).day === gun);
  const blok = s.slice(s.length - s.length % AZ_ONLUQ);
  const az = blok.filter(p => payNovu(p) === "az").length, tesdiq = blok.length - az;
  return { az, tesdiq, xeberYer: minimum || az < AZ_SAY, tesdiqYer: tesdiq < AZ_ONLUQ - AZ_SAY };
}
// Şəxsi video üçün başlanğıc sahibin son əmridir. Hazırlanma,
// növbədən bərpa və digər hesablardakı dərc vaxtı bunu uzatmır.
const QARALAMA_MS = 60 * 60000;
// Qutu limitində də son vaxt ilk tapşırıqdan hesablanır. Yeni cəhd və
// işçinin yenidən başlaması müddəti sıfırlamır.
const QUTU_LIMIT_MS = 2 * QARALAMA_MS;
function qaralamaSon(x, rezerv, limit=false) {
  const emr = Math.max(Date.parse(x?.gelib) || 0, Date.parse(x?.tekrar) || 0);
  return Math.min(rezerv, emr || rezerv) + (limit ? QUTU_LIMIT_MS : QARALAMA_MS);
}
function tesdiqSan(x) {
  if (x?.kino || x?.m === "maraqli" || x?.nov === "maraqli" || x?.tur === "kino" || x?.tur === "maraqli") return TESDIQ_UZUN_SAN;
  return TESDIQ_XEBER_SAN;
}
function azPay(state) {
  const son = (state?.posted || []).filter(redaksiya).slice(-AZ_ONLUQ);
  const az = son.filter(p => payNovu(p) === "az").length;
  return { n: son.length, az, lazim: az < AZ_SAY };
}
function pilleOf(x) {
  if (x?.sahib) return "sahib";
  if (x?._tecili && azHadise(x) === true) return "tecili";
  if (havadir(x)) return "hava";
  if (azSayilir(x)) return "az";
  if (xeberdir(x) || ["x", "tg", "ig"].includes(x?.nov)) return "dunya";
  return "genis";
}
// Montaj və dərc eyni son vaxta tabedir. Hazır video üçün sabit
// yükləmə ehtiyatı saxlamırıq, hər hesab dərcdən əvvəl vaxtı yoxlayır.
const montajQal = yasMs => TEZE_MAX_SAN * 1000 - yasMs;
function tezePenceresinde(yasMs) { const s = Number(yasMs) / 1000; return s >= 0 && s <= TEZE_MAX_SAN; }
// «Prezident İlham Əliyev:» kimi yarımçıq elan hadisəni bildirmir. Tərəflərdən
// yalnız biri belədirsə, o biri xəbərin ilk dərcinin sübutu sayılmır.
const VEZIFE = /^(?:azərbaycan(?:ın)?|respublikası(?:nın)?|prezident(?:i|in)?|ilham|əliyev(?:in)?)$/u;
const yalnizAd = s => { const w = sozler(s); return w.length >= 3 && w.every(t => VEZIFE.test(t)); };
const ilkVaxt = (x, now, goren, articles) => ilkDerc(x,now,goren,articles).vaxt;
// Vaxtı dəyişən məqalə də qaytarılır ki, jurnalda səbəb görünsün.
function ilkDerc(x, now, goren, articles = []) {
  // İlk görünmə bu medianın öz dərc və ya aşkar vaxtıdır.
  // Başqa məqalənin oxşar başlığı bu vaxtı köhnəltmir. Eyni hadisə
  // 45 dəqiqəlik təkrar yoxlamasında ayrıca dayanır.
  let pub = Date.parse(x?.publishedAt || ""), menbe = null;
  if (!Number.isFinite(pub)) pub = Number(goren);
  if (!Number.isFinite(pub)) return {vaxt:now,menbe};
  return {vaxt:pub,menbe};
}
function pencereKenar(x, now, goren, articles) {
  if (!xeberdir(x)) return "";
  const yas = now - ilkVaxt(x, now, goren, articles);
  if (tezePenceresinde(yas)) return "";
  return `təzə pəncərədən kənar: ${Math.round(yas / 1000)} s (hədd ${TEZE_MAX_SAN} s)`;
}
function secimHovuzu(list, now, rss = [], state = null, pay = bolgu(state || {}, now)) {
  const yas = x => now - (x._derc || ilkVaxt(x, now, x._ilk, rss));
  // Alınmayan montaj yenidən hazır olanda yeni tapşırığı qabaqlamasın.
  const sahib = list.filter(x => x.sahib).sort((a,b) => Number(!!b.tecili) - Number(!!a.tecili) ||
    Number(!!state?.cehd?.[a.id]) - Number(!!state?.cehd?.[b.id]) ||
    (Date.parse(a.gelib) || now) - (Date.parse(b.gelib) || now));
  const tezeAz = list.filter(x => azSayilir(x) && Number.isFinite(Date.parse(x.publishedAt)) && tezePenceresinde(yas(x))).sort((a,b) => yas(a) - yas(b));
  const sec = (list, ehtiyat = false) => ({ list, ehtiyat, tezeAz: tezeAz.length, kvotaAz: 0 });
  if (sahib.length) return sec(sahib);
  if (tezeAz.length && pay.xeberYer) return sec(tezeAz);
  return sec(list.filter(x => !avtomatik(x)), true);
}
function siraQur(list, state, now) {
  if (list.some(x => x.sahib)) return list.filter(x => x.sahib);
  const hovuz = list;
  const ceza = x => x.kino && kinoYeri(state, now) ? 1 : 0;
  const vaxt = x => { const t = Date.parse(x.publishedAt || ""); return Number.isFinite(t) ? t : Number(x._ilk) || 0; };
  return [...hovuz].sort((a, b) => PILLE.indexOf(a._pille || pilleOf(a)) - PILLE.indexOf(b._pille || pilleOf(b)) || ceza(a) - ceza(b) || vaxt(b) - vaxt(a));
}
module.exports = {
  dercsiz,
  payNovu, elavePaylasim,
  menbeSetri,
  kinoAcar, kinoGozleyen,
  berpa, berpaVaxti, menbe,
  HEDD, TEZE_DEQ, AZ_KVOTA_DEQ, SAHIB_TEZE_DEQ, TEZE_MIN_SAN, TEZE_MAX_SAN, TEZE_PAY, AZ_ONLUQ, AZ_SAY, TESDIQ_XEBER_SAN, TESDIQ_UZUN_SAN, TEKRAR_DEQ, KINO_GUN, KINO_ARA_S, KINO_MAX_S, REELS_MAX_S, SECIM_MS, POLL_MS, ISTISNA, REDLER, PILLE,
  ilkDerc, yalnizAd, montajQal, yeniden, xeberdir, mahni, baku, gunBasi, deqiqBasliq, eyniBasliq, eyniMovzu, azBasliq, menaliBasliq, butovSetirler, linksiz, yazi, kalkadir, hadisə, teze, tezePenceresinde, ilkVaxt, pencereKenar, secimHovuzu, tecilidir, tekrar, kinoYeri, kinoBasliq, siyasiMetn, sahibMesaji, sahibXeber, berpaMesaji, paketHesab, FASILEDE, redmi,
  bolgu, ortaqSozler, ferqliHadise, yeniInkisaf, evvelkiBasliq, beynelxalqVideo, azMenbe, etibarliAz, azHadise, azSayilir, siyasiHucum, havadir, proqnoz, havaKohne, avtomatik, tesdiqSan, qaralamaSon, QARALAMA_MS, QUTU_LIMIT_MS, PROSES_XEBER_MS, PROSES_SAHIB_MS, azPay, pilleOf, siraQur,
};
