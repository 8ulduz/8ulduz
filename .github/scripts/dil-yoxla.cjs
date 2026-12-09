#!/usr/bin/env node
// Dil qapısı: mətn düzgün Azərbaycan dilindədirmi (sahib, 2026-11-29: «Türk videoda daşqın yerinə taşkın yazır və oxuyur. Başqa
// videoda COP 31 cop oxuyur və digər çoxlu səhvlər var. … Düzgün yazan və oxuyan birdəfəlik həll tap.»).
//
// Səhv tək-tək sözlə yox, sinfi ilə tutulur. Qapı deterministikdir: model yoxdur, şəbəkə yoxdur, açar yoxdur.
//   LÜĞƏT. Hər söz ya Azərbaycan orfoqrafiya lüğətindəki kökdən şəkilçilərlə düzəlir (.github/dil/az/az.dic — Mozilla Azərbaycan,
//     MPL-2.0, 42 937 kök; şəkilçi qaydaları aşağıda), ya Azərbaycan saytlarının xəbər arxivində ən azı 3 saytda işlənib
//     (korpus.txt), ya da əl ilə əlavə olunub (elave.txt). Qalan hər söz şübhəlidir və bir sinfə düşür:
//   turk      türkcə söz: turk.txt («taşkın → daşqın») və ya türk xəbərlərində işlənən, Azərbaycan dilində olmayan söz (tr.txt).
//             Lüğət onu təsadüfən tanısa da («için» = «iç»+«in») turk.txt üstündür.
//   herf      hərfi səhv və ya nöqtəsiz yazılış: «muddetde», «yükselen», «Istanbulun» — ə ı ö ü ş ç ğ yerinə e i o u s c g
//             qoyanda Azərbaycan sözü alınır. Türk yazılışlı oxşar sözlər də bura düşür.
//   dil       mətn Azərbaycan dilində deyil: «ə» hərfinin payı çox azdır.
//   qisaltma  böyük hərfli qısaltmanın oxunuşu oxunuş lüğətində yoxdur (.github/ses-server/ses-lugat.json «sozler», «yoxlanib»).
//   yazilis   hərf-rəqəm birləşməsinin oxunuşu bilinmir (5G, F-16) və ya qısaltma kiçik hərflə yazılıb («Cop31» — «cop» oxunur).
//   yazi      yazı səhvinə oxşayır: bir hərf dəyişəndə lüğətdəki söz alınır («stadondan» → «stadiondan»).
//   namelum   lüğətdə yoxdur, yuxarıdakıların heç biri deyil.
//   ad        cümlə ortasında böyük hərflə yazılmış, lüğətdə və mənbə mətnində olmayan ad.
//   xarici    xarici yazılışlı ad («Beach Boys»): diktor onu Azərbaycan hərflərinin səsi ilə oxuyar.
//   kalka     hərfi tərcümə: kalka.txt-dəki ifadə («xəstəxanaya qaldırılıb» → «xəstəxanaya çatdırılıb»).
//   say       say tələb edən ifadə rəqəmsizdir: «il ötür», «gün sonra», «nəfər ölüb»; say mətndən bilinəndə «illər ötür» də
//             («Say qapısı» bölməsi, say.txt; sahib, 2026-11-30: «Neçə il ötür????»). Gemini-yə düzəlişə getmir: modeldən rəqəm istənilmir.
//   idman     idman növünə yad termin: basketbolda «qol» («atış», «xal»). Növ hesabın adından və sözlərdən tanınır (idman.txt).
//   adyaz     xarici adın yazılışı: mənbədə «Gui Santos» — səssiz «u» («Gi»), mətndə «Qiy».
//   ahenk     saitlərin ahəngi: şəkilçi kökün son saitinə uyğun deyil («vurarsə» → «vurarsa», «görüntülərü» → «görüntüləri»).
//             Kök lüğətdədir, düzgün yazılış tanınır — qapı özü yerinə yazır; Gemini-yə getmir.
//   il        tarixin ili düşüb: mənbədə «2021-ci il noyabrın 30-u», mətndə «noyabrın 30-u» — keçmiş hadisə bu günün hadisəsi kimi
//             oxunur. İl mənbədən yerinə yazılır; Gemini-yə getmir.
// Sərt siniflər (turk, herf, dil, qisaltma, yazilis, say, il, idman, adyaz, ahenk) bir söz də olsa keçmir. Yumşaq siniflərdə (yazi, namelum) ən çox YUMSAQ_MAX
// söz qala bilər: yeni alınma söz lüğətdə olmaya bilər. «ad», «xarici» və «kalka» saxlamır, amma mətn Gemini-yə bir dəfə qaytarılır.
// Hamısı həftəlik hesabata düşür (dil-lugat.cjs hesabat) — lüğəti böyütmək üçün.
// Şübhəli söz varsa mətn Gemini-yə həmin sözlərlə geri qayıdır (video-ssenari.cjs dilDuzelt); yenə keçmirsə video getmir.
// Lüğət faylı oxunmasa qapı bağlıdır: yoxlama alınmadı = keçmədi.
//
// Modul yalnız mətnlə işləyir, videodan xəbərsizdir: saytın öz mətnlərinə (X yazıçısı, dünya tərcüməsi) eyni çağırışla qoşula bilər.
//   node dil-yoxla.cjs yoxla <fayl.txt|-> [mənbə.txt]     — şübhəli sözlər (JSON); çıxış kodu 1 — keçmir, 3 — yoxlama alınmadı
//   node dil-yoxla.cjs video <video.json> [xeber.json]     — videonun başlığı, qısa başlığı, mətni, oxunan hissələri (son qapı)
"use strict";
const fs = require("fs"), path = require("path");

const KOK = path.resolve(__dirname, "..", "dil");
const SES = path.resolve(__dirname, "..", "ses-server");
const lowerAz = s => String(s).replace(/I/g, "ı").replace(/İ/g, "i").toLowerCase();
const SAIT = "aıoueəiöü", QALIN = "aıou";
// OZU: qapının özü düzəldən siniflər (DS.doldur) — Gemini-yə düzəlişə getmir: modeldən rəqəm və il istənilmir.
const OZU = new Set(["say", "il", "idman", "adyaz", "ahenk"]);
const SERT = new Set(["turk", "herf", "dil", "qisaltma", "yazilis", "say", "il", "idman", "adyaz", "ahenk", "feil"]), YUMSAQ = new Set(["yazi", "namelum"]);
const YUMSAQ_MAX = 2;
const sonSait = w => { for (let i = w.length - 1; i >= 0; i--) if (SAIT.includes(w[i])) return w[i]; return ""; };
const ilkSait = s => { for (const c of s) if (SAIT.includes(c)) return c; return ""; };
// Dördvariantlı şəkilçinin saiti (I): a, ı → ı; o, u → u; ö, ü → ü; e, ə, i → i («kitab+ı», «göz+ü», «ev+i», «yol+u»).
const dodaq = v => ("aı".includes(v) ? "ı" : "ou".includes(v) ? "u" : "öü".includes(v) ? "ü" : "i");
// Nöqtəsiz yazılış: ə ı ö ü ş ç ğ → e i o u s c g (türk klaviaturası və ya ASCII).
const sade = s => s.replace(/ə/g, "e").replace(/ı/g, "i").replace(/ö/g, "o").replace(/ü/g, "u").replace(/ş/g, "s").replace(/ç/g, "c").replace(/ğ/g, "g")
  .normalize("NFD").replace(/[̀-ͯ]/g, "");

// --- Şəkilçilər --------------------------------------------------------------------------------------------------------------
// A — a/ə, I — ı/i/u/ü, Q — q (qalın saitdən sonra) / k (incə saitdən sonra): mAQ → maq, mək. Sondakı «+» — şəkilçi saitlə bitən
// kökdən sonra gəlir (ata+sı), «-» — samitlə bitəndən sonra (ev+i). Ahəng: şəkilçinin ilk saiti kökün son saiti ilə eyni sıradan
// olmalıdır (qalın/incə). Sıra Azərbaycan dilinin qaydasıdır: kök → düzəltmə → cəm → mənsubiyyət → hal → ədat → xəbərlik → şəxs
// («ev+lər+imiz+də+dir»); sıranı pozan düzülüş («xak+a+sı+ya») söz sayılmır. Türk şəkilçiləri (-yor, -ecek, -ler, -mek, -den) yoxdur.
// Şəkilçinin içində də ahəng var: ilk saitdən sonrakı hər A və I əvvəlki saitə tabedir («AcAQ» → «acaq», «əcək»; «əcaq» yox).
// 2026-12-01-ə qədər hər sait ayrıca açılırdı və «gələcaq», «gəlməlı» lüğət sözü sayılırdı.
const ac = s => {
  let out = [""];
  for (const c of s) out = c === "A" ? out.flatMap(x => { const v = sonSait(x); return v ? [x + (QALIN.includes(v) ? "a" : "ə")] : [x + "a", x + "ə"]; })
    : c === "I" ? out.flatMap(x => { const v = sonSait(x); return v ? [x + dodaq(v)] : [x + "ı", x + "i", x + "u", x + "ü"]; }) : out.map(x => x + c);
  return out.map(x => x.replace(/Q/g, (_, i) => (QALIN.includes(sonSait(x.slice(0, i))) ? "q" : "k")));
};
// "lAr m+ Im-" → [{ s: "lar", sert: "" }, { s: "m", sert: "V" }, { s: "ım", sert: "C" } …]
const siyahi = (s, pille = 0) => s.trim().split(/\s+/).flatMap(x => { const sert = x.endsWith("+") ? "V" : x.endsWith("-") ? "C" : ""; return ac(x.replace(/[+-]$/, "")).map(y => ({ s: y, sert, pille })); });
const AD_SEK = [
  ...siyahi("lAr", 1),                                                             // cəm
  ...siyahi("m+ n+ Im- In- sI+ I- mIz+ nIz+ ImIz- InIz-", 2),                      // mənsubiyyət
  ...siyahi("gil", 3),
  ...siyahi("In- nIn+ A- yA+ nA+ I- nI+ yI+ dA ndA+ dAn ndAn+ lA ylA+", 4),        // hal
  ...siyahi("dək cA cAn kən", 5),                                                  // ədat
  ...siyahi("dIr dI- ydI+ mIş- ymIş+ sA- ysA+", 6),                                // xəbərlik
  ...siyahi("Am- yAm+ sAn IQ- yIQ+ sInIz lAr", 7),                                 // şəxs
  ...siyahi("m n q k nIz", 7).map(e => ({ ...e, sert: "D" })),                     // gəldi+m, gəlsə+k: yalnız -dI, -sA-dan sonra
  ...siyahi("sA", 8).map(e => ({ ...e, sert: "P" })),                              // «isə» ədatı şəxsdən sonra: bilirsən+sə, deyiləm+sə (sə+sə yox)
];
const DUZELTME = siyahi("lIQ lI sIz çI cIQ ncI+ IncI- şünas xana namə sevər pərəst vari");
const KI = siyahi("kI ki");
// Ahəngə tabe olmayan şəkilçilər: babası+gil, ton+a+dək, dünən+ki.
const SABIT = new Set(["gil", "dək", "kən", "ki", "şünas", "xana", "namə", "sevər", "pərəst", "vari"]);
// Fel kökündən sonra: zaman, şəkil, feli sifət və bağlama, məsdər — nəticə ad kimi davam edir (gələn+lər, gəldiy+i, gəlir+əm).
// «ad» — feli sifət və məsdər: ad kimi hallanır (gələn+lər+in, gəldiy+i+ni, görmək+də). «xeber» — təsriflənən fel və feli
// bağlama: ardınca yalnız xəbərlik və şəxs şəkilçisi gələ bilər (gəlir+di+m, gəlsin+lər), hal və cəm yox.
const FEL_AD = [
  ...siyahi("AcAQ- yAcAQ+ mIş Ar- yAr+ mAlI AsI- yAsI+ mAz An- yAn+ dIQ mAQ mA Iş- yIş+ IcI- yIcI+"),
  ...siyahi("Ir- yIr+ dI Ib- yIb+ sA mIr mAdAn ArAQ- yArAQ+ Arkən- yArkən+ sIn In- yIn+ AQ- yAQ+ Im- yIm+ IncA- yIncA+ AlI- yAlI+ dIQcA A- yA+").map(e => ({ ...e, xeber: true })),
];
// Fel kökündən fel: növ (məchul, qayıdış, qarşılıq, icbar).
const FEL_FEL = siyahi("Il- In- n+ Iş- ş+ dIr t+");
const INKAR = siyahi("mA");
// Addan fel (düzəltmə): baş+la, təşkilat+lan, yaxın+laş, çox+al.
const AD_FEL = siyahi("lA lAn lAş Al-");

function aheng(kok, sek) {
  if (SABIT.has(sek)) return true;
  const v = ilkSait(sek);
  if (!v) return true;
  const k = sonSait(kok);
  if (!k) return true;
  // Dördvariantlı saitdə dodaq ahəngi də: «göz+ün», «göz+in» yox.
  return "ıiuü".includes(v) ? v === dodaq(k) : QALIN.includes(v) === QALIN.includes(k);
}
// Sait önündə kökün son samiti dəyişir: uşaq → uşağ+ı, çiçək → çiçəy+i, get → ged+ir; son sait düşür: oğul → oğl+u.
function kokler(b, sek, L) {
  const out = [b];
  if (!sek || !SAIT.includes(sek[0])) return out;
  const son = b[b.length - 1];
  if (son === "ğ") out.push(b.slice(0, -1) + "q");
  if (son === "y") out.push(b.slice(0, -1) + "k");
  if (son === "d") out.push(b.slice(0, -1) + "t");
  if (b.length >= 3 && !SAIT.includes(son) && !SAIT.includes(b[b.length - 2])) {
    const v = ilkSait(sek);
    for (const x of QALIN.includes(v) ? "ıu" : "iü") { const k = b.slice(0, -1) + x + son; if (L.ad.has(k)) out.push(k); }   // yalnız lüğətdəki kök
  }
  return out;
}
// Şəkilçi sözün sonundadırsa və kök ona uyğun bitirsə — mümkün köklər.
function ayir(L, w, e) {
  if (e.s.length >= w.length - 1 || !w.endsWith(e.s)) return [];
  const b = w.slice(0, -e.s.length), saitle = SAIT.includes(b[b.length - 1]);
  if ((e.sert === "V" && !saitle) || (e.sert === "C" && saitle) || (e.sert === "D" && !/(?:d[ıiuü]|s[aə])$/.test(b)) || (e.sert === "P" && /s[aə]$/.test(b))) return [];
  return kokler(b, e.s, L).filter(k => aheng(k, e.s));
}

// --- Lüğət --------------------------------------------------------------------------------------------------------------------
const KES = new Map();
function setirler(f) {
  return fs.readFileSync(f, "utf8").split(/\r?\n/).map(s => s.replace(/\s+#.*$/, "").trim()).filter(s => s && !s.startsWith("#"));
}
const varsa = f => { try { return setirler(f); } catch { return []; } };
// Lüğətlər: { ad, fel — köklər; korpus — arxiv sözləri; turk — türk sözü → qarşılıq; tr — türk xəbərlərinin sözləri;
// qisaltma, oxunus — oxunuş lüğəti }. Əsas fayl oxunmasa xəta atır (qapı bağlı). «-elave» faylları həftəlik əlavədir (dil-lugat budağı).
function lugat(kod = "az", { kok = KOK, ses = SES } = {}) {
  const acar = `${kod}|${kok}|${ses}`;
  if (KES.has(acar)) return KES.get(acar);
  const d = path.join(kok, kod);
  const ad = new Set(), fel = new Set();
  // az.dic: «kök/N1» — N, O isim; A, J sifət; V, E fel; P, R əvəzlik; U, M say; D, B zərf; F, G bağlayıcı.
  for (const s of fs.readFileSync(path.join(d, "az.dic"), "utf8").split(/\r?\n/)) {
    const [w, n = ""] = s.trim().split("/");
    if (!w || /^\d+$/.test(w)) continue;
    const lw = lowerAz(w), feldir = /[VE]/.test(n), addir = !n || /[^VE\d]/.test(n);
    if (feldir) fel.add(lw);
    if (addir) ad.add(lw);
    if (lw.includes("-")) for (const p of lw.split("-")) if (p.length > 1) (addir ? ad : fel).add(p);
  }
  if (ad.size + fel.size < 30000) throw new Error(`${kod}/az.dic natamamdır (${ad.size + fel.size} kök)`);
  // elave.txt: «söz» (ad) və ya «söz/V» (fel kökü); cixar.txt: lüğətdən çıxarılan söz (köhnəlmiş, səhv).
  for (const s of setirler(path.join(d, "elave.txt"))) { const [w, n = ""] = s.split("/"); (n.includes("V") ? fel : ad).add(lowerAz(w)); }
  // korpus.txt: «söz<TAB>say» (say — arxivdə neçə dəfə keçib; yoxdursa 1)
  const korpusSay = new Map();
  for (const x of [...setirler(path.join(d, "korpus.txt")), ...varsa(path.join(d, "korpus-elave.txt"))]) { const [w, n] = x.split(/\s+/); korpusSay.set(lowerAz(w), Number(n) || 1); }
  const korpus = new Set(korpusSay.keys());
  // tezlik.txt: kök lüğətindən düzələn formaların arxivdəki sayı — yalnız «oxşar söz» təklifi üçün (söz tanımağa təsir etmir).
  const tezlik = new Map();
  for (const x of varsa(path.join(d, "tezlik.txt"))) { const [w, n] = x.split(/\s+/); tezlik.set(lowerAz(w), Number(n) || 0); }
  // turk.txt: «taşkın → daşqın» (əl ilə, qarşılıqla); tr.txt: türk xəbərlərində işlənən, Azərbaycan lüğətində olmayan sözlər.
  const turk = new Map();
  for (const s of setirler(path.join(d, "turk.txt"))) { const [a, b = ""] = s.split(/\s*(?:→|->)\s*/); turk.set(lowerAz(a), b.trim()); }
  const tr = new Set([...setirler(path.join(d, "tr.txt")), ...varsa(path.join(d, "tr-elave.txt"))].map(lowerAz));
  // kalka.txt: «xəstəxanaya qaldırıl → xəstəxanaya çatdırıl» (hərfi tərcümə; ifadənin başlanğıcı)
  const kalka = new Map();
  for (const x of varsa(path.join(d, "kalka.txt"))) { const [a, b = ""] = x.split(/\s*(?:→|->)\s*/); if (a && b) kalka.set(lowerAz(a).replace(/\s+/g, " "), b.trim()); }
  for (const w of varsa(path.join(d, "cixar.txt")).map(lowerAz)) { ad.delete(w); fel.delete(w); korpus.delete(w); korpusSay.delete(w); tezlik.delete(w); }
  // Oxunuş lüğəti: sozler (söz → oxunuş) və yoxlanib (qayda düz oxuyur). Baza + həftəlik əlavə (ses-lugat budağı).
  const qisaltma = new Set(), oxunus = new Map();
  let oxundu = 0;
  for (const f of ["ses-lugat.json", "ses-lugat-elave.json"]) {
    let j; try { j = JSON.parse(fs.readFileSync(path.join(ses, f), "utf8")); } catch { continue; }
    oxundu++;
    for (const [k, v] of Object.entries(j.sozler || {})) { qisaltma.add(k); if (!oxunus.has(k)) oxunus.set(k, v); }
    for (const k of j.yoxlanib || []) qisaltma.add(k);
  }
  if (!oxundu) throw new Error("oxunuş lüğəti (ses-lugat.json) oxunmadı");
  const L = { kod, ad, fel, korpus, korpusSay, tezlik, turk, tr, kalka, qisaltma, oxunus, yad: { ad: new Map(), fel: new Map() } };
  KES.set(acar, L);
  return L;
}
// Söz kökdən şəkilçilərlə düzəlirmi. Qaytarır: törəmə yolu (["kök(ad)", "+lər", "+in"]) və ya null.
//   adYol(w, hedd, ki, duz): hedd — bu yerdə icazəli ən böyük pillədən bir artıq (şəkilçilər sondan soyulur, pillə azalmalıdır);
//   ki — «-ki» hələ işlənə bilər (evdə+ki+lər); duz — düzəltmə şəkilçisi sayı.
function adYol(L, w, hedd = 9, ki = 1, duz = 2, fel = true) {
  const acar = `${w}|${hedd}|${ki}|${duz}|${fel}`;
  if (L.yad.ad.has(acar)) return L.yad.ad.get(acar);
  let r = null;
  // Arxiv sözü kök kimi yalnız 3 hərfdən uzundursa işlənir («pa», «ko» kimi qırıntılardan söz düzəlməsin).
  if (L.ad.has(w) || (L.korpus.has(w) && (hedd === 9 || w.length > 2))) r = [`${w}(${L.ad.has(w) ? "ad" : "arxiv"})`];
  else if (w.length > 2) {
    L.yad.ad.set(acar, null);                              // dövrə olmasın
    const sina = (sekler, davam) => { for (const e of sekler) for (const k of ayir(L, w, e)) { const y = davam(k, e); if (y) return [...y, "+" + e.s]; } return null; };
    r = sina(AD_SEK.filter(e => e.pille < hedd), (k, e) => adYol(L, k, e.pille, ki, duz, fel))
      || (duz > 0 && sina(DUZELTME, k => adYol(L, k, 1, ki, duz - 1, fel)))
      || (ki > 0 && sina(KI, k => adYol(L, k, 5, 0, duz, fel)))
      || (fel && sina(FEL_AD.filter(e => !e.xeber || hedd >= 6), k => felYol(L, k, 3, true)));
  }
  L.yad.ad.set(acar, r || null);
  return r || null;
}
function felYol(L, w, nov = 3, inkar = true) {
  const acar = `${w}|${nov}|${inkar}`;
  if (L.yad.fel.has(acar)) return L.yad.fel.get(acar);
  let r = null;
  if (L.fel.has(w)) r = [`${w}(fel)`];
  else if (w.length > 2) {
    L.yad.fel.set(acar, null);
    const sina = (sekler, davam) => { for (const e of sekler) for (const k of ayir(L, w, e)) { const y = davam(k, e); if (y) return [...y, "+" + e.s]; } return null; };
    r = (inkar && sina(INKAR, k => felYol(L, k, nov, false)))
      || (nov > 0 && sina(FEL_FEL, k => felYol(L, k, nov - 1, false)))
      || sina(AD_FEL, k => adYol(L, k, 1, 0, 1, false));
  }
  L.yad.fel.set(acar, r || null);
  return r || null;
}
const duzelir = (L, w, nov = "ad") => !!(nov === "ad" ? adYol(L, w) : felYol(L, w));
const yol = (L, w) => adYol(L, w);

// Nöqtəsiz və ya türk yazılışı: e i o u s c g (və böyük I-dan gələn ı) yerinə ə ı ö ü ş ç ğ (i) qoyanda lüğətdəki söz alınırmı.
// Yalnız bu istiqamətdə: «furşet» «fürsət» sayılmır (ş → s yoxdur). Qaytarır: düzgün yazılış və ya "".
const NOQTE = { e: "ə", i: "ı", o: "ö", u: "ü", s: "ş", c: "ç", g: "ğ", ı: "i" };
const OXSAR_SAY = 30, NOQTE_AD_SAY = 200;
function noqteli(L, w, addir = false) {
  // Namizəd: kök lüğətindən düzələn söz və ya arxivdə tez-tez keçən söz. Adda (qısa söz) yalnız arxivdə çox keçən ad («istanbul»):
  // «Karcı» soyadı «karçı» sözü, «Investment» «investment» adının səhvi deyil.
  const uygun = n => (addir ? (L.korpusSay.get(n) || 0) >= NOQTE_AD_SAY : (L.korpusSay.get(n) || 0) >= OXSAR_SAY || /\((?:ad|fel)\)$/.test((yol(L, n) || [""])[0]));
  const yer = [];
  for (let i = 0; i < w.length; i++) if (NOQTE[w[i]]) yer.push(i);
  if (!yer.length || yer.length > 12) return "";
  const h = [...w];
  for (let m = 1; m < 1 << yer.length; m++) {
    for (let b = 0; b < yer.length; b++) h[yer[b]] = m >> b & 1 ? NOQTE[w[yer[b]]] : w[yer[b]];
    const n = h.join("");
    if (uygun(n)) return n;
  }
  return "";
}

// Sözün tanınması: lüğət + şəkilçi, arxiv; tireli sözün hər hissəsi; apostrofdan əvvəlki hissə.
function taniyir(L, w) {
  // Felin çılpaq kökü əmr formasıdır («Otur!», «Dur!»): iş 47651025240 — kino altyazısında «Otur, qızım, otur.» «ötür»ün nöqtəsiz
  // yazılışı sayıldı, çünki «otur» lüğətdə yalnız fel kökü kimi var (az.dic otur/V3), ad kimi yox.
  if (L.korpus.has(w) || L.fel.has(w) || duzelir(L, w, "ad")) return true;
  if (w.includes("-")) return w.split("-").every(p => p.length < 2 || /^\d+$/.test(p) || L.korpus.has(p) || duzelir(L, p, "ad"));
  if (w.includes("'")) return taniyir(L, w.replace(/'.*/, ""));
  // «-arası» mürəkkəb sözləri: qadınlararası, ölkələrarası, şəhərlərarası.
  if (w.length > 8 && w.endsWith("arası")) return duzelir(L, w.slice(0, -5), "ad");
  return false;
}

// Şəkilçi kökün ahənginə görə yazılır: a/ə; ı/i/u/ü; saitdən sonra q/k (-lıq/-lik, -acaq/-əcək); iki sait arasında ğ/y (-acağı/-əcəyi;
// qalın sözdə «y» bitişdirici də ola bilər — «atası+yla» — ona görə hər ikisi namizəddir). Qaytarır: mümkün yazılışlar.
function ahengle(kok, sek) {
  let o = sonSait(kok), out = [""], harm = false;
  for (let i = 0; i < sek.length; i++) {
    const c = sek[i], qalin = QALIN.includes(o), sonra = sek[i + 1] || "";
    if (c === "a" || c === "ə") { o = qalin ? "a" : "ə"; out = out.map(x => x + o); harm = true; continue; }
    if ("ıiuü".includes(c)) { o = dodaq(o); out = out.map(x => x + o); harm = true; continue; }
    if (harm && (c === "q" || c === "k") && !SAIT.includes(sonra)) out = out.map(x => x + (qalin ? "q" : "k"));
    else if (harm && (c === "ğ" || c === "y") && SAIT.includes(sonra)) out = qalin ? out.flatMap(x => [x + "ğ", x + "y"]) : out.map(x => x + "y");
    else out = out.map(x => x + c);
    harm = false;
  }
  return out;
}
// Ahəng səhvi: söz tanınmır, amma lüğətdəki kökündən sonrakı şəkilçini kökün ahənginə görə yazanda tanınır («vurarsə» → «vurarsa»:
// «vurar» + «sə»). Qaytarır: tanınan yazılışlar (kiçik hərflə; boşdursa ahəng səhvi deyil). Dəyişən yalnız şəkilçidir — kök qalır.
// Ölçü (2026-12-01, xəbər arxivi, 112 568 xəbər, kiçik hərfli sözlər): yeni yazılışı arxivdə işlənən 46 sözün hamısı əsl səhvdir
// («keçirildı», «görüntülərü», «cəmiyyətinün», «olinub»); arxivdə işlənməyən yazılışların təxminən yarısı alınma və ya düzgün sözdür:
// qısa kökdən («kab+ində» → «kabında», «div+a» → «divə», «bar+də» → «barda»), alınma şəkilçidən («sanitariya», «klassika»,
// «metrikaları»), mürəkkəb sözdən («təhsil+alanlar»). Ona görə:
//   kök ən azı AHENG_KOK hərfdir, deyilsə yeni yazılış arxivdə işlənməlidir (korpus.txt, tezlik.txt);
//   kökdən sonrakı hissə özü söz deyil (mürəkkəb söz); «-iya», «-ika» və sondakı tək «-a» alınma sonluğu deyil (iş 46621986757:
//   rusca «oferta» — lüğətdə «ofert» kökü var, «ofertə» olmamalıdır);
//   yalnız «i» → «ı» dəyişirsə bu ahəng yox, nöqtəsiz yazılışdır (herf sinfi: «humani», «irfani» — Gemini-yə gedir).
const AHENG_KOK = 4;
function ahengDuzelt(L, w) {
  if (w.length < 4 || !/^[a-zçəğıöşü]+$/.test(w) || taniyir(L, w)) return [];
  const tap = new Set(), tez = y => (L.korpusSay.get(y) || L.tezlik.get(y) || 0) > 0;
  for (let k = w.length - 1; k >= 2; k--) {
    const kok = w.slice(0, k), sek = w.slice(k);
    if (!sonSait(kok) || !(taniyir(L, kok) || felYol(L, kok))) continue;
    if ((sek.length >= 3 && taniyir(L, sek)) || /i[yk][aə]/.test(w.slice(Math.max(0, k - 2)))) continue;
    if (sek === "a") continue;                                       // alınma ismin sonu: «oferta» (kök «ofert»), «klassika», «diva»
    for (const s of ahengle(kok, sek)) {
      const y = kok + s;
      if (y === w || !taniyir(L, y) || (k < AHENG_KOK && !tez(y))) continue;
      if ([...y].every((c, i) => c === w[i] || (w[i] === "i" && c === "ı"))) continue;
      tap.add(y);
    }
  }
  return [...tap];
}
// Mətndəki söz üçün ahəng düzəlişi (sözleriYoxla və DS.yoxla eyni qaydanı işlədir). Böyük hərfli söz çox vaxt addır: arxivdə böyük
// hərfli 114 namizədin çoxu ad idi («Artur» → «artır», «Melisa» → «melisə», «Minayə» → «minaya»). Ona görə böyük hərfli söz yalnız
// cümlənin başında (və ya bütünlüklə böyük hərflə) və ardınca böyük hərfli söz gəlmirsə (ad-soyad) düzəlir, yeni yazılış da arxivdə
// ən azı AHENG_BOYUK dəfə işlənməlidir («Güləşçimuz» → «Güləşçimiz», «İçındə» → «İçində»). Son qapıda (opt.son) böyük hərfli söz addır.
const AHENG_BOYUK = 30;
function ahengSoz(L, s, { ilk = false, sonraBoyuk = false, son = false } = {}) {
  const boyuk = /^\p{Lu}/u.test(s), hamisi = s.length >= 4 && !/\p{Ll}/u.test(s);
  if (boyuk && (son || sonraBoyuk || (!ilk && !hamisi))) return [];
  const d = ahengDuzelt(L, lowerAz(s));
  return boyuk ? d.filter(y => (L.korpusSay.get(y) || L.tezlik.get(y) || 0) >= AHENG_BOYUK) : d;
}
const yazilisKimi = (yeni, kohne) => (kohne.length >= 4 && !/\p{Ll}/u.test(kohne) ? yeni.replace(/i/g, "İ").toUpperCase()
  : /^\p{Lu}/u.test(kohne) ? (yeni[0] === "i" ? "İ" : yeni[0].toUpperCase()) + yeni.slice(1) : yeni);

// Türkcə söz: turk.txt (sözün özü və ya şəkilçili forması) — [türk sözü, qarşılıq]; tr.txt — [söz, ""].
// Şəkilçili forma yalnız ən azı 4 hərfli sözdən və ən çox 7 hərfli şəkilçi ilə tutulur («abd» sözü «Abdullazadə»ni tutmasın).
// addir — cümlə ortasında böyük hərflə yazılmış söz (ad): yalnız turk.txt-yə dəqiq uyğunluq sayılır («Gürcistan»); «Muhtar», «Özel»,
// «Köprübaşı» kimi adlar türk xəbərlərinin söz siyahısına (tr.txt) görə türkcə sayılmır.
function turkdur(L, w, tanindi, addir = false) {
  if (L.turk.has(w)) return [w, L.turk.get(w)];
  if (tanindi || addir) return null;
  for (let n = w.length - 1; n >= Math.max(4, w.length - 7); n--) { const k = w.slice(0, n); if (L.turk.has(k) && L.turk.get(k)) return [k, L.turk.get(k)]; }
  return L.tr.has(w) ? [w, ""] : null;
}

// Türkcə sözün deterministik Azərbaycan qarşılığı (sahib, 2026-12-08: «tünelin» kimi söz üçün videonu rədd etməkdən əvvəl düzəlt):
// turk.txt-də «kök → qarşılıq» varsa, sözün kökü qarşılıqla əvəz olunur, şəkilçi qalır, böyük hərf saxlanır. Qarşılığı olmayan söz
// dəyişmir (Gemini düzəlişi və ya rədd). → düzəldilmiş söz və ya "".
// Qalıq yalnız Azərbaycan hal/cəm/mənsubiyyət şəkilçilərindən ibarətdirsə kök dəyişir: «tünelin» → «tunelin», amma «içində» («için»+«də»)
// «üçündə» olmur — o, Azərbaycan sözüdür.
const SEK = /^(?:l[aə]r)?(?:[ıiuü]?[mn])?(?:[dt][aə]n?|n?[ıiuü]n|y?[ıiuü]|y?[aə])?$/u;
const sekilcidir = q => q === "" || SEK.test(q);
function turkEvez(L, w) {
  const lw = lowerAz(w);
  if (!L.turk.get(lw) && taniyir(L, lw)) return "";   // Azərbaycan sözü («içində», «içindən») — türk kökü ilə başlasa da dəyişmir; turk.txt-dəki sözün özü («için») lüğət onu təsadüfən tanısa da dəyişir
  let kok = "", yeni = "";
  if (L.turk.get(lw)) { kok = lw; yeni = L.turk.get(lw); }
  else for (let n = lw.length - 1; n >= Math.max(4, lw.length - 7); n--) { const k = lw.slice(0, n); if (L.turk.get(k) && sekilcidir(lw.slice(n))) { kok = k; yeni = L.turk.get(k); break; } }
  if (!kok) return "";
  const son = w.slice(kok.length);
  if (/^\p{Lu}/u.test(w)) yeni = yeni[0].toLocaleUpperCase("az") + yeni.slice(1);
  return yeni + son;
}
function turkDuzelt(text, { dil: kod = "az" } = {}) {
  if (!varmi(kod)) return { text: String(text ?? ""), duzelis: [] };
  const L = lugat(kod), duzelis = [];
  const t = String(text ?? "").replace(/\p{L}+/gu, w => { const y = turkEvez(L, w); if (!y || y === w) return w; duzelis.push({ evvel: w, sonra: y }); return y; });
  return { text: t, duzelis };
}

// Bir hərf dəyişəndə tanış söz alınırmı («stadondan» → «stadiondan»). Yalnız uzun sözdə (qısa sözdə təsadüfi oxşarlıq çoxdur) və
// yalnız arxivdə ən azı OXSAR_SAY dəfə keçən formaya görə (korpus.txt və ya tezlik.txt). Nadir ad («Salahov») yazı səhvinin «düzgün»
// forması sayılmır: «Malahov» ad kimi qalır.
// Lüğətdən düzələn, amma arxivdə işlənməyən forma təklif olunmur (2026-11-29, iş 46296001211: düzgün «proyektoru» sözünə baza lüğətin
// köhnə «projektor» kökündən «projektoru» təklif olundu və Gemini başlığı pozdu). Ölçü (arxiv, 112 min xəbər): lüğətdə olmayan və
// bir hərf fərqli «lüğət sözü» tapılan 866 sözdən təklifi arxivdə ≥30 dəfə keçən 17-sinin hamısı düzgün təklifdir («açıkladı» →
// «açıqladı», «program» → «proqram»); təklifi arxivdə heç keçməyən 600-dən çoxu təsadüfi oxşarlıqdır («skandal» → «sandal»).
const ELIFBA = "abcçdeəfgğhxıijkqlmnoöprsştuüvyz";
function oxsar(L, w) {
  if (w.length < 7) return "";
  const tez = n => (L.korpusSay.get(n) || L.tezlik.get(n) || 0) >= OXSAR_SAY;
  for (let i = 0; i <= w.length; i++) {
    const a = w.slice(0, i), b = w.slice(i);
    const namized = [];
    if (b) namized.push(a + b.slice(1));                                              // artıq hərf
    if (b.length > 1) namized.push(a + b[1] + b[0] + b.slice(2));                     // yer dəyişmə
    for (const c of ELIFBA) { namized.push(a + c + b); if (b && c !== b[0]) namized.push(a + c + b.slice(1)); }
    for (const n of namized) if (n !== w && tez(n)) return n;
  }
  return "";
}

// --- Mətnin yoxlanması --------------------------------------------------------------------------------------------------------
const ROMAN = /^(?=[IVXL]+$)L?X{0,3}(IX|IV|V?I{0,3})$/;
// İngilis və Avropa yazılışının əlamətləri (Azərbaycan sözündə olmur; ses-lugat.cjs FOREIGN_SIGN ilə eyni).
const XARICI = /w|sh|ch|th|ph|ck|gh|oo|ee|ou|ea|ae|tion$|^mc/i;
// Adın skeleti: yazılış fərqini udan müqayisə (Çatalca'da ~ Çatalcada, İstanbul ~ Istanbul, Киев ~ Kiyev, Kvarchelidze ~ Kvarçelidze).
const KIRIL = { а: "a", б: "b", в: "v", г: "q", д: "d", е: "e", ё: "yo", ж: "j", з: "z", и: "i", й: "y", к: "k", л: "l", м: "m", н: "n", о: "o", п: "p",
  р: "r", с: "s", т: "t", у: "u", ф: "f", х: "x", ц: "ts", ч: "ç", ш: "ş", щ: "ş", ъ: "", ы: "ı", ь: "", э: "e", ю: "yu", я: "ya", і: "i", ї: "i", є: "e", ґ: "q" };
const skelet = s => sade(lowerAz(s).replace(/[а-яёіїєґ]/g, c => KIRIL[c] ?? c).replace(/ch/g, "ç").replace(/sh/g, "ş").replace(/kh/g, "x").replace(/zh/g, "j")).replace(/[qg]/g, "k").replace(/x/g, "h").replace(/w/g, "v")
  .replace(/y/g, "i").replace(/c/g, "k").replace(/ph/g, "f").replace(/(.)\1/g, "$1").replace(/[^a-z]/g, "");
// Mənbədəki adlar: cümlə ORTASINDA böyük hərflə yazılmış sözlər. Cümlə başındakı böyük hərf ad demək deyil (türk mənbəsində
// «Kazada iki kişi…» — «kazada» adi sözdür); mənbədə kiçik hərflə də keçən söz ad sayılmır.
// .bas — cümlə BAŞINDA olan, amma dərhal ardınca böyük hərfli söz gələn sözlər: ad və soyad («Enzo Maresca: …»). 2026-11-30, iş
// 46350760548: paylaşım «Enzo Maresca» ilə başlayırdı, «Enzo» ad sayılmadı, «lüğətdə yoxdur» deyə düzəlişə getdi və «Enso» oldu.
// Bu sübut zəifdir (türk mənbəsində «Kazada İstanbul…» ola bilər), ona görə ayrıca saxlanır: sozleriYoxla onu yalnız türk
// siyahısında olmayan söz üçün işlədir.
function menbeAdlari(menbe) {
  const boyuk = new Set(), kicik = new Set(), bas = new Set();
  for (const cumle of String(menbe || "").split(/(?<=[.!?…:;])\s+|\n+/)) {
    const sozler = [...cumle.matchAll(/[\p{L}][\p{L}'’-]*/gu)];
    sozler.forEach((m, i) => {
      const sk = skelet(m[0]);
      if (sk.length < 3) return;
      if (!/^\p{Lu}/u.test(m[0])) kicik.add(sk);
      else if (i) boyuk.add(sk);
      else {
        const n = sozler[1];
        if (n && /^\p{Lu}\p{Ll}/u.test(n[0]) && /^\s+$/.test(cumle.slice(m.index + m[0].length, n.index))) bas.add(sk);
      }
    });
  }
  for (const sk of kicik) { boyuk.delete(sk); bas.delete(sk); }
  boyuk.bas = bas;
  return boyuk;
}
// Mənbə Azərbaycan dilindədirsə onun sözləri (kiçik hərflə; «~» + ilk 5 hərf — şəkilçi fərqi üçün), deyilsə null.
function azMenbe(menbe) {
  const t = lowerAz(String(menbe || ""));
  let herf = 0, schwa = 0;
  for (const c of t) { if (/\p{L}/u.test(c)) { herf++; if (c === "ə") schwa++; } }
  if (herf < 200 || schwa / herf < 0.04) return null;
  const set = new Set();
  for (const m of t.matchAll(/[\p{L}][\p{L}'’-]*/gu)) { set.add(m[0]); if (m[0].length >= 5) set.add("~" + m[0].slice(0, 5)); }
  return set;
}
function menbedeVar(adlar, soz) {
  const s = skelet(soz);
  if (s.length < 3 || !adlar.size) return false;
  if (adlar.has(s)) return true;
  const n = Math.max(4, Math.ceil(s.length * 0.7));                                   // şəkilçi fərqi: ilk hissə uyğun gəlsin
  if (s.length < n) return false;
  const bas = s.slice(0, n);
  for (const a of adlar) if (a.startsWith(bas) || (a.length >= 4 && s.startsWith(a))) return true;
  return false;
}

// --- Say qapısı ------------------------------------------------------------------------------------------------------------------
// Say qapısı: say tələb edən ifadə rəqəmsiz qala bilməz (sahib, 2026-11-30: «Qaraheybət hadisəsi videosunda "il ötür" yazılır.
// Neçə il ötür???? Belə səhv olmasın bir daha.»). İş 46401015253: mənbə «…qəzaya uğramasından 5 il ötür» yazmışdı, Gemini başlıqda
// «illər ötür», qısa başlıqda «il ötür» yazdı — hər söz lüğətdə var, dil qapısı keçirdi.
//
// Deterministikdir: model yoxdur, şəbəkə yoxdur. Qaydalar sözlə yox, quruluşla işləyir (.github/dil/<kod>/say.txt):
//   müddət     vahid (il, ay, gün, həftə, saat, dəqiqə) + «ötür / keçir / sonra / əvvəl …» — önündə say olmalıdır: «5 il ötür».
//   qeyri-müəyyən  «illər ötür», «günlər sonra» — say mətndən bilinirsə keçmir (bilinmirsə olar: «illər sonra qayıtdı»).
//   sayğac     «nəfər» yalnız sayla: «3 nəfər», «bir neçə nəfər».
//   illik      «100 illiyi» — saysız «illiyi» olmur; «ildönümü» — say bilinəndə saysız olmur.
// Say haradan bilinir (uydurulmur):
//   1) eyni quruluş başlıqda, mətndə və ya mənbədə sayla yazılıb («5 il ötür») — tək bir say varsa odur;
//   2) «il ötür / il keçir» üçün: mətndə və mənbədə tək bir tam tarix var («2021-ci il noyabrın 30-u») — bu günə (Bakı vaxtı) qədər
//      dolan illərin sayı; «ildönümü» üçün tək bir il kifayətdir.
//   İkisi də varsa və fərqlidirsə say bilinmir: heç nə yazılmır, ifadə keçmir.
// doldur() bilinən sayı yerinə yazır; bilinməyən sayla ifadə «say» sinfi ilə qayıdır (dil-yoxla.cjs: sərt sinif, video getmir).
// Bu sinif Gemini-yə düzəlişə göndərilmir: modeldən rəqəm istənilmir.
const DS = (() => {
  const BAKI_MS = 4 * 3600e3;
  const SAY_MECBURI = new Set(["az"]);

  // say.txt → qaydalar. Mecburi dildə fayl oxunmasa xəta (qapı bağlı); başqa dildə fayl yoxdursa null (yoxlanmır).
  const kes = new Map();
  function qayda(kod = "az", { kok = KOK } = {}) {
    const f = path.join(kok, String(kod), "say.txt");
    if (kes.has(f)) return kes.get(f);
    let ham;
    try { ham = fs.readFileSync(f, "utf8"); }
    catch (e) { if (SAY_MECBURI.has(String(kod))) throw new Error(`say.txt oxunmadı (${e.code || e.message})`); kes.set(f, null); return null; }
    const q = {};
    for (const line of ham.split(/\r?\n/)) {
      const m = line.replace(/#.*/, "").match(/^\s*([a-z]+)\s*:\s*(.+?)\s*$/);
      if (m) (q[m[1]] ||= []).push(...lowerAz(m[2]).split(/\s+/));
    }
    for (const k of ["vahid", "kecid", "sonra", "evvel", "qeti", "saygac", "say", "kemiyyet", "teyin", "ay"]) if (!q[k]?.length) throw new Error(`say.txt: «${k}» sətri yoxdur`);
    const vahid = new Map(), cem = new Map(), aile = new Map();
    for (const x of q.vahid) { const [t, c] = x.split("="); vahid.set(t, t); if (c) cem.set(c, t); }
    for (const a of ["kecid", "sonra", "evvel"]) for (const w of q[a]) aile.set(w, a);
    // tek, onluq — say sözlərinin dəyəri (sıra ilə 1–9 və 10–90): sözlə yazılan gün («noyabrın otuzu») üçün.
    const deyer = (list, vur) => new Map((list || []).map((w, i) => [w, (i + 1) * vur]));
    const Q = { vahid, cem, aile, qeti: new Set(q.qeti), saygac: new Set(q.saygac), say: new Set(q.say), kemiyyet: new Set(q.kemiyyet), teyin: new Set(q.teyin), ay: q.ay,
      ildonumu: q.ildonumu || [], illik: new Set(q.illik || []), son: new Set(q.son || []), tekD: deyer(q.tek, 1), onluqD: deyer(q.onluq, 10),
      boyukD: new Map((q.boyuk || []).map(x => x.split("=")).filter(x => Number(x[1]) >= 100).map(([w, v]) => [w, Number(v)])) };
    kes.set(f, Q);
    return Q;
  }

  // Sözlər və ədədlər yerləri ilə. Ədəd: «5», «3,5», «5-6», şəkilçi ilə «5-ci», «14-ü».
  const TOK = /\d+(?:[.,]\d+)*(?:[-–]\d+(?:[.,]\d+)*)?(?:-\p{L}+)?|\p{L}[\p{L}'’]*(?:-\p{L}+)*/gu;
  function sozler(text) {
    return [...String(text).matchAll(TOK)].map(m => {
      const s = m[0], lw = lowerAz(s), num = /^\d/.test(s);
      return { s, lw, i: m.index, son: m.index + s.length, num, ek: num && /-\p{L}+$/u.test(lw), sira: (num && /-c[iıuü]$/.test(lw)) || (!num && /(?:[iıuü]nc[iıuü])$/.test(lw)) };
    });
  }
  const bitisik = (t, a, b) => /^[^\S\n]+$/.test(t.slice(a.son, b.i));
  // Say: xalis ədəd («5», «5-6») və ya say sözü («iki», «bir-iki»). kem: qeyri-müəyyən kəmiyyət də sayılır («bir neçə», «çox»).
  const saydir = (Q, x, kem = true) => (x.num && !x.ek) || (!x.num && x.lw.split("-").some(p => Q.say.has(p) || (kem && Q.kemiyyet.has(p))));
  const teyindir = (Q, x) => x.sira || Q.teyin.has(x.lw);
  const cumleOf = (t, i) => {
    const a = Math.max(t.lastIndexOf(".", i - 1), t.lastIndexOf("!", i - 1), t.lastIndexOf("?", i - 1), t.lastIndexOf("\n", i - 1)) + 1;
    const m = t.slice(i).search(/[.!?\n]/), b = m < 0 ? t.length : i + m + 1;
    const c = t.slice(a, b).trim();
    return c.length > 140 ? c.slice(0, 140) + "…" : c;
  };

  // Sıra sayının şəkilçisi: 5-ci, 3-cü, 6-cı, 9-cu, 10-cu, 20-ci, 100-cü.
  function siraSek(n) {
    n = Math.abs(Math.trunc(Number(n))) || 0;
    if (n && n % 1000000 === 0) return "cu";
    if (n && n % 1000 === 0) return "ci";
    if (n && n % 100 === 0) return "cü";
    if (n % 10 === 0) return ["cı", "cu", "ci", "cu", "cı", "ci", "cı", "ci", "ci", "cı"][Math.floor(n / 10) % 10];
    return ["", "ci", "ci", "cü", "cü", "ci", "cı", "ci", "ci", "cu"][n % 10];
  }

  // Mətndəki tarixlər: tam tarixlər [{ y, m, d }] və adı çəkilən illər.
  function tarixler(text, Q) {
    const t = lowerAz(text), AY = Q.ay.join("|"), tam = [], iller = new Set();
    const ayNo = s => Q.ay.findIndex(a => s.startsWith(a)) + 1;
    const elave = (y, m, d) => { y = +y; m = +m; d = +d; if (y >= 1800 && y <= 2100 && m >= 1 && m <= 12 && d >= 1 && d <= 31) tam.push({ y, m, d }); };
    for (const m of t.matchAll(new RegExp(`(\\d{4})-c[iıuü] il(?:in|də)?\\s+(\\d{1,2})(?:-\\p{L}+)?\\s+(${AY})`, "gu"))) elave(m[1], ayNo(m[3]), m[2]);
    for (const m of t.matchAll(new RegExp(`(\\d{4})-c[iıuü] il(?:in|də)?\\s+(${AY})\\p{L}*\\s+(\\d{1,2})`, "gu"))) elave(m[1], ayNo(m[2]), m[3]);
    for (const m of t.matchAll(new RegExp(`(\\d{1,2})(?:-\\p{L}+)?\\s+(${AY})\\p{L}*\\s+(\\d{4})`, "gu"))) elave(m[3], ayNo(m[2]), m[1]);
    for (const m of t.matchAll(/(?<![\d.])(\d{1,2})[./](\d{1,2})[./](\d{4})(?![\d.])/g)) elave(m[3], m[2], m[1]);
    for (const m of t.matchAll(/(?<![\d.,])(1[89]\d\d|20\d\d)(?:-c[iıuü])?\s+il/g)) iller.add(+m[1]);
    for (const x of tam) iller.add(x.y);
    const gor = new Set();
    return { tam: tam.filter(x => { const k = `${x.y}-${x.m}-${x.d}`; if (gor.has(k)) return false; gor.add(k); return true; }), iller };
  }
  const bugun = ms => { const d = new Date((Number.isFinite(ms) ? ms : Date.now()) + BAKI_MS); return { y: d.getUTCFullYear(), m: d.getUTCMonth() + 1, d: d.getUTCDate() }; };

  // --- Tarixin ili ---------------------------------------------------------------------------------------------------------------
  // Koordinator, 2026-11-30 (önizləmə 46406753395): mənbə «Hadisə 2021-ci il noyabrın 30-u, saat 10:40 radələrində…» yazmışdı, mətn
  // «Hadisə noyabrın otuzu, saat on radələrində… baş verib» oldu — beş il əvvəlki qəza bu günün hadisəsi kimi oxunur.
  // Tam cümlə (kəsilməmiş) — oxşarlıq üçün.
  const cumleTam = (t, i) => {
    const a = Math.max(t.lastIndexOf(".", i - 1), t.lastIndexOf("!", i - 1), t.lastIndexOf("?", i - 1), t.lastIndexOf("\n", i - 1)) + 1;
    const m = t.slice(i).search(/[.!?\n]/);
    return t.slice(a, m < 0 ? t.length : i + m + 1).trim();
  };
  const sozEded = (m, w, sek) => { for (const [k, v] of m) if (w === k || (sek && w.startsWith(k) && w.length - k.length <= 5)) return v; return 0; };
  // T[i]-dən başlayan gün (1–31): { d, n — söz sayı } | null. sek: şəkilçi ola bilər («30-u», «otuzu», «iyirmi beşində»).
  function gunOf(Q, T, i, t, sek) {
    const x = T[i];
    if (!x) return null;
    if (x.num) { const m = x.lw.match(sek ? /^(\d{1,2})(?:-\p{L}+)?$/u : /^(\d{1,2})$/); return m && +m[1] >= 1 && +m[1] <= 31 ? { d: +m[1], n: 1 } : null; }
    const o = Q.onluqD.get(x.lw), y = T[i + 1];
    if (o && o <= 30 && y && !y.num && bitisik(t, x, y)) { const u = sozEded(Q.tekD, y.lw, sek); if (u && o + u <= 31) return { d: o + u, n: 2 }; }
    const v = sozEded(Q.onluqD, x.lw, sek) || sozEded(Q.tekD, x.lw, sek);
    return v >= 1 && v <= 31 ? { d: v, n: 1 } : null;
  }
  // Sözlə yazılan ədədlər (kanal mətnləri rəqəmi bəzən sözlə yazır: «İki min iyirmi birinci il noyabrın otuzunda»): ardıcıl say
  // sözləri → dəyər. Son sözdə sıra şəkilçisi ola bilər («birinci», «ikinci»). [{ v, a, b — ilk və son sözün nömrəsi }].
  function sozEdedleri(Q, T, t) {
    const deyer = w => Q.tekD.get(w) || Q.onluqD.get(w) || Q.boyukD.get(w) || 0;
    const sirali = w => { for (const k of [w.replace(/[iıuü]nc[iıuü]$/, ""), w.replace(/nc[iıuü]$/, "")]) if (k !== w && deyer(k)) return k; return ""; };
    const out = [];
    for (let i = 0; i < T.length;) {
      let j = i, cem = 0, cari = 0, n = 0;
      for (; j < T.length && !T[j].num && (j === i || bitisik(t, T[j - 1], T[j])); j++) {
        const w = deyer(T[j].lw) ? T[j].lw : sirali(T[j].lw), v = deyer(w);
        if (!v) break;
        if (v < 100) cari += v; else if (v === 100) cari = (cari || 1) * 100; else { cem += (cari || 1) * v; cari = 0; }
        n++;
        if (w !== T[j].lw) { j++; break; }                                                // sıra şəkilçisi ardıcıllığı bitirir
      }
      if (n) { out.push({ v: cem + cari, a: i, b: j - 1 }); i = j; } else i++;
    }
    return out;
  }
  const ILRE = /^(1[89]\d\d|20\d\d)(?:-c[iıuü])?$/;
  // Mətndəki tarixlər yerləri ilə: [{ m, d, y | null, i, son }]. «noyabrın 30-u», «noyabrın otuzu», «30 noyabr», «otuz noyabrda»;
  // il: önündə «2021-ci il(in)», «iki min iyirmi birinci il» və ya ardınca «2021(-ci)»; «30.11.2021». «Keçən ilin 1 noyabrında» —
  // il nisbi verilib (y = 0): ilsiz sayılmır.
  function tarixSozleri(text, Q) {
    const t = String(text ?? ""), T = sozler(t), out = [], sozle = sozEdedleri(Q, T, t);
    const ilOnce = s => {
      const a = T[s - 2], b = T[s - 1];
      if (!a || !b || !/^il(in|də)?$/.test(b.lw) || !bitisik(t, a, b) || !bitisik(t, b, T[s])) return null;
      if (a.num) return ILRE.test(a.lw) ? +a.lw.slice(0, 4) : null;
      if (Q.teyin.has(a.lw)) return 0;
      const q = sozle.find(q => q.b === s - 2);
      return q && q.v >= 1800 && q.v <= 2100 ? q.v : null;
    };
    for (let i = 0; i < T.length; i++) {
      if (T[i].num) continue;
      const k = Q.ay.findIndex(a => T[i].lw.startsWith(a));
      if (k < 0) continue;
      const ek = T[i].lw.slice(Q.ay[k].length), n = T[i + 1], o = T[i - 1];
      // «noyabrın 30-u», «noyabrın otuzu»
      const g = /^[ıiuü]n$/.test(ek) && n && bitisik(t, T[i], n) ? gunOf(Q, T, i + 1, t, true) : null;
      if (g) { out.push({ m: k + 1, d: g.d, y: ilOnce(i), i: T[i].i, son: T[i + g.n].son }); continue; }
      // «30 noyabr», «iyirmi beş noyabrda», «30 noyabr 2021-ci il»
      if (!o || !bitisik(t, o, T[i]) || ek.length > 6) continue;
      let d = 0, s = i - 1;
      if (o.num) d = gunOf(Q, T, i - 1, t, false)?.d || 0;
      else {
        const u = Q.tekD.get(o.lw), oo = T[i - 2], onl = oo && bitisik(t, oo, o) ? Q.onluqD.get(oo.lw) : 0;
        if (u && onl && onl <= 30 && onl + u <= 31) { d = onl + u; s = i - 2; }
        else d = u || Q.onluqD.get(o.lw) || 0;
      }
      if (d < 1 || d > 31) continue;
      const y = ilOnce(s) ?? (n && n.num && ILRE.test(n.lw) && bitisik(t, T[i], n) ? +n.lw.slice(0, 4) : null);
      out.push({ m: k + 1, d, y, i: T[s].i, son: T[i].son });
    }
    for (const m of t.matchAll(/(?<![\d.])(\d{1,2})[./](\d{1,2})[./]((?:1[89]|20)\d\d)(?![\d.])/g)) if (+m[2] >= 1 && +m[2] <= 12 && +m[1] >= 1 && +m[1] <= 31) out.push({ m: +m[2], d: +m[1], y: +m[3], i: m.index, son: m.index + m[0].length });
    return out;
  }
  // İki cümlənin oxşarlığı: bizim cümlənin köklərinin (ilk 4 hərf; ay adı və say sözü sayılmır) neçə hissəsi o biri cümlədə var.
  function oxsarliq(Q, bizim, onlar) {
    const kok = s => new Set(sozler(s).filter(x => !x.num && x.lw.length >= 4 && !Q.say.has(x.lw) && !Q.ay.some(a => x.lw.startsWith(a))).map(x => x.lw.slice(0, 4)));
    const a = kok(bizim), b = kok(onlar);
    return a.size ? [...a].filter(x => b.has(x)).length / a.size : 0;
  }
  const gunFerqi = (b, m, d) => Math.abs(Math.round((Date.UTC(b.y, m - 1, d) - Date.UTC(b.y, b.m - 1, b.d)) / 86400e3));

  // İstinad mətnlərindəki (başlıq, mətn, mənbə) saylı quruluşlar və tarixlər.
  function istinad(metnler, Q) {
    const muddet = [], saygac = [], sira = [], illik = [];
    for (const t of metnler.map(x => String(x ?? "")).filter(Boolean)) {
      const T = sozler(t);
      T.forEach((x, i) => {
        const o = T[i - 1], n = T[i + 1];
        if (!o || !bitisik(t, o, x) || !saydir(Q, o, false)) {
          if (o && bitisik(t, o, x) && o.num && o.sira && Q.ildonumu.some(k => x.lw.startsWith(k))) sira.push(o.lw.replace(/-.*/, ""));
          return;
        }
        if (Q.vahid.has(x.lw) && n && bitisik(t, x, n) && Q.aile.has(n.lw)) muddet.push({ vahid: x.lw, aile: Q.aile.get(n.lw), n: o.lw });
        else if (Q.saygac.has(x.lw)) saygac.push({ n: o.lw, sonraki: n && bitisik(t, x, n) ? n.lw.slice(0, 4) : "" });
        else if (Q.illik.has(x.lw)) illik.push(o.lw);
        else if (Q.ildonumu.some(k => x.lw.startsWith(k))) sira.push(o.lw);
      });
    }
    // Başqa yazılardakı (ilk mətn — yoxlananın özüdür) tarixlər cümləsi ilə.
    const tarixSoz = metnler.slice(1).map(x => String(x ?? "")).flatMap(x => tarixSozleri(x, Q).map(q => ({ ...q, cumle: cumleTam(x, q.i) })));
    return { muddet, saygac, sira, illik, tarix: tarixler(metnler.join("\n"), Q), tarixSoz };
  }
  const tek = list => { const s = [...new Set(list)]; return s.length === 1 ? s[0] : null; };

  // Tarixdən hesab: dolan illər (tam tarix lazımdır) və ya ildönümünün sırası (il kifayətdir). Yalnız keçmiş tarix; tək bir il olmalıdır.
  function hesabla(R, ms, ildonumu = false) {
    const b = bugun(ms), iller = [...R.tarix.iller].filter(y => y < b.y);                 // bu ilin özü («2026-cı il») hadisənin ili deyil
    if (iller.length !== 1) return null;
    if (ildonumu) return { n: b.y - iller[0], esas: `${iller[0]} → ${b.y}` };
    const tam = R.tarix.tam.filter(x => x.y === iller[0]);
    if (tam.length !== 1) return null;
    const x = tam[0], n = b.y - x.y - (b.m < x.m || (b.m === x.m && b.d < x.d) ? 1 : 0);
    const iki = v => String(v).padStart(2, "0");
    return n >= 1 ? { n, esas: `${x.y}-${iki(x.m)}-${iki(x.d)} → ${b.y}-${iki(b.m)}-${iki(b.d)}` } : null;
  }
  // Bilinən say: { n, esas } | null. yazili — istinaddakı saylar, hes — tarixdən hesab (ola bilər null).
  function bilinen(yazili, hes) {
    const y = tek(yazili), cox = new Set(yazili).size > 1;
    if (cox) return null;
    if (y != null && hes && /^\d+$/.test(y) && +y !== hes.n) return null;                 // mənbə bir say deyir, tarix başqa
    if (y != null) return { n: y, esas: `mətndə və ya mənbədə sayla yazılıb${hes ? `; tarixdən də ${hes.n} (${hes.esas})` : ""}` };
    return hes ? { n: String(hes.n), esas: `tarixdən hesablandı: ${hes.esas}` } : null;
  }

  // Mətnin saysız ifadələri: [{ soz, nov: "say", teklif, cumle, esas, evez: { i, son, yeni } | null }].
  //   ctx.istinad  videonun başqa yazıları (başlıq üçün mətn, qısa başlıq üçün başlıq və mətn)
  //   ctx.menbe    mənbə mətni
  //   ctx.tarix    bu gün (ms); verilməsə indi
  //   ctx.baglam   hesabın və ya mənbənin adı («NBA (X)») — idman növünü tanımaq üçün
  function yoxla(text, ctx = {}) {
    const Q = qayda(ctx.dil || "az", ctx);
    if (!Q) return [];
    const t = String(text ?? ""), T = sozler(t), out = [];
    let R = null;
    const ref = () => (R ||= istinad([t, ...(ctx.istinad || []), ctx.menbe || ""], Q));
    const elave = (soz, x, bil, yeni, teklif) => out.push({ soz, nov: "say", teklif: bil ? teklif : "", cumle: cumleOf(t, x.i), esas: bil?.esas || "",
      evez: bil ? { i: x.i, son: x.son, yeni } : null });
    T.forEach((x, i) => {
      const o = T[i - 1] && bitisik(t, T[i - 1], x) ? T[i - 1] : null, n = T[i + 1] && bitisik(t, x, T[i + 1]) ? T[i + 1] : null;
      // Say sözün önündə və ya bir söz əvvəl ola bilər: «40 metrik ton», «3 tam gün sonra».
      const oo = o && T[i - 2] && bitisik(t, T[i - 2], o) ? T[i - 2] : null;
      // Şəkilçili rəqəm də saydır («20-dək nəfər», «50-dən çox»); sıra sayı («5-ci gün») vaxtın adıdır.
      const sayli = o && (o.num || saydir(Q, o) || teyindir(Q, o) || (oo && (oo.num || saydir(Q, oo))));
      if (/[«“"'‘„]/.test(t[x.i - 1] || "")) return;                                    // dırnaqda başlayan ad: «Gün keçdi» filmi
      // Müddət: «il ötür», «gün sonra» (saysız tək forma) və «illər ötür» (qeyri-müəyyən cəm).
      const v = Q.vahid.get(x.lw), c = Q.cem.get(x.lw);
      if ((v || c) && n && Q.aile.has(n.lw)) {
        if ((v && sayli) || (c && !Q.qeti.has(n.lw))) return;
        const a = Q.aile.get(n.lw), vh = v || c;
        const bil = bilinen(ref().muddet.filter(q => q.vahid === vh && q.aile === a).map(q => q.n), vh === "il" && a === "kecid" ? hesabla(ref(), ctx.tarix) : null);
        if (c && !bil) return;                                                             // «illər sonra»: say bilinmir — olar
        const soz = `${x.s} ${n.s}`;
        // «uzun illər ötür» → «5 il ötür»: qeyri-müəyyən təyin də əvəz olunur.
        const bas = c && o && Q.kemiyyet.has(o.lw) ? o : x;
        elave(c && bas !== x ? `${o.s} ${soz}` : soz, { i: bas.i, son: x.son }, bil, bil && `${bil.n} ${vh}`, bil && `${bil.n} ${vh} ${n.s}`);
        return;
      }
      // Sayğac: «nəfər».
      if (Q.saygac.has(x.lw)) {
        if (sayli) return;
        const hamisi = ref().saygac, uygun = n ? hamisi.filter(q => q.sonraki && q.sonraki === n.lw.slice(0, 4)) : [];
        const bil = bilinen((uygun.length ? uygun : hamisi).map(q => q.n), null);
        elave(n ? `${x.s} ${n.s}` : x.s, x, bil, bil && `${bil.n} ${x.s}`, bil && `${bil.n} ${x.s}${n ? ` ${n.s}` : ""}`);
        return;
      }
      // «illiyi»: yalnız sayla.
      if (Q.illik.has(x.lw)) {
        if (o && saydir(Q, o, false)) return;
        const bil = bilinen(ref().illik, hesabla(ref(), ctx.tarix, true));
        elave(x.s, x, bil, bil && `${bil.n} ${x.s}`, bil && `${bil.n} ${x.s}`);
        return;
      }
      // «ildönümü»: say bilinəndə saysız olmur.
      if (Q.ildonumu.some(k => x.lw.startsWith(k))) {
        if (o && (o.sira || saydir(Q, o, false))) return;
        const bil = bilinen(ref().sira, hesabla(ref(), ctx.tarix, true));
        if (!bil || !/^\d+$/.test(bil.n)) return;
        const s = `${bil.n}-${siraSek(bil.n)} ${x.s}`;
        elave(x.s, x, bil, s, s);
      }
    });
    // Tarixin ili (sinif «il»): mənbədə həmin gün başqa illə yazılıb («2021-ci il noyabrın 30-u»), bizdə ilsizdir. İl mənbədən yerinə
    // yazılır. Keçir: il mətnin özündə var; cümlədə saylı «il» var («5 il əvvəl noyabrın 30-da»); mənbə həmin günü bu ilin tarixi kimi
    // də yazır. Cümlə mənbənin illi cümləsinə oxşamırsa və gün bu günə yaxındırsa (±1 gün) və ya mənbə onu ilsiz də yazırsa — bu
    // ilin günü ola bilər («Noyabrın 30-da anım mərasimi keçirilib»), toxunulmur.
    const b = bugun(ctx.tarix);
    for (const x of tarixSozleri(t, Q)) {
      if (x.y != null) continue;
      const eyni = ref().tarixSoz.filter(q => q.m === x.m && q.d === x.d), illi = eyni.filter(q => q.y != null && q.y !== b.y);
      const iller = [...new Set(illi.map(q => q.y))];
      if (!iller.length || eyni.some(q => q.y === b.y)) continue;
      if (iller.some(y => new RegExp(`(?<!\\d)${y}(?!\\d)`).test(t)) || sozEdedleri(Q, T, t).some(q => iller.includes(q.v))) continue;   // il mətnin özündə var
      const cumle = cumleTam(t, x.i), ic = istinad([cumle], Q);
      if (ic.sira.length || ic.muddet.some(q => q.vahid === "il" && q.aile !== "sonra")) continue;
      const oxsar = Math.max(...illi.map(q => oxsarliq(Q, cumle, q.cumle)));
      if (oxsar < 1 / 3 && (eyni.some(q => q.y == null) || gunFerqi(b, x.m, x.d) <= 1)) continue;
      const Y = iller.length === 1 ? iller[0] : null, soz = t.slice(x.i, x.son);
      const yeni = Y ? `${Y}-${siraSek(Y)} il ${lowerAz(soz[0])}${soz.slice(1)}` : "";
      out.push({ soz, nov: "il", teklif: yeni, cumle: cumleOf(t, x.i), esas: Y ? `mənbədə ${Y}-${siraSek(Y)} il` : `mənbədə iki il: ${iller.join(", ")}`,
        evez: Y ? { i: x.i, son: x.son, yeni } : null });
    }
    out.push(...idmanYoxla(t, T, ctx), ...adYazilisi(t, T, ctx), ...ahengYoxla(t, T, ctx));
    return out;
  }

  // --- Saitlərin ahəngi -----------------------------------------------------------------------------------------------------------
  // 2026-12-01, iş 46621986757 (hesab videosu, rusca danışığın tərcümə altyazısı): «vurarsə» getdi — kök «vurar» qalın saitlidir,
  // şəkilçi «-sa» olmalıdır. Söz lüğətdə yoxdur, amma şəkilçini kökün ahənginə görə yazanda tanınır — yeni yazılış yerinə yazılır
  // (sinif «ahenk», Gemini-yə getmir). İki fərqli yazılış tanınırsa əvəz yoxdur, mətn keçmir. Qayda və ölçü: ahengDuzelt, ahengSoz.
  function ahengYoxla(t, T, ctx) {
    const L = lugat(ctx.dil || "az", ctx), adlar = menbeAdlari(ctx.adMenbe ?? ctx.menbe), out = [];
    for (let i = 0; i < T.length; i++) {
      const x = T[i];
      if (x.num || x.s.length < 4 || !/^\p{L}+$/u.test(x.s)) continue;
      if (L.oxunus.has(x.s) || L.qisaltma.has(x.s) || taniyir(L, x.lw) || turkdur(L, x.lw, false, false)) continue;
      if (/^\p{Lu}/u.test(x.s) && (menbedeVar(adlar, x.s) || menbedeVar(adlar.bas, x.s))) continue;        // mənbədəki ad
      const once = t.slice(0, x.i), p = Math.max(...[".", "!", "?", "…", ":", ";", "\n"].map(c => once.lastIndexOf(c)));
      const ilk = !/\p{L}/u.test(once.slice(p + 1).replace(/[«"“(]/g, ""));
      const n = T[i + 1], sonraBoyuk = Boolean(n && !n.num && /^\p{Lu}\p{Ll}/u.test(n.s) && /^\s+$/.test(t.slice(x.son, n.i)));
      const d = ahengSoz(L, x.s, { ilk, sonraBoyuk, son: ctx.son });
      if (!d.length) continue;
      const nq = noqteli(L, x.lw, false);
      if (nq && !d.includes(nq)) continue;                                               // nöqtəsiz yazılışdır (herf): «heyatini» → «həyatını»
      const yeni = d.length === 1 ? yazilisKimi(d[0], x.s) : "";
      out.push({ soz: x.s, nov: "ahenk", teklif: yeni || d.map(y => yazilisKimi(y, x.s)).join(" / "), cumle: cumleOf(t, x.i),
        esas: yeni ? "şəkilçi kökün ahənginə uyğunlaşdı" : "iki yazılış mümkündür", evez: yeni ? { i: x.i, son: x.son, yeni } : null });
    }
    return out;
  }

  // --- İdman terminləri ----------------------------------------------------------------------------------------------------------
  // Sahib, 2026-11-30 (Instagram ekran şəkli): «Basketə qol deyir». İş 46419262421 (X @NBA): başlıq «Qıy Santosun son saniyə qolu…».
  // İdman növü hesabın adından, mənbədəki və mətndəki sözlərdən tanınır (.github/dil/<kod>/idman.txt «tani»); o növdə olmayan termin
  // («yad») qarşılığı ilə əvəz olunur, qarşılığı yoxdursa mətn keçmir (sinif «idman»). Mətndə iki növ tanınırsa yoxlanmır.
  const idKes = new Map();
  function idmanQayda(kod = "az", { kok = KOK } = {}) {
    const f = path.join(kok, String(kod), "idman.txt");
    if (idKes.has(f)) return idKes.get(f);
    let ham;
    try { ham = fs.readFileSync(f, "utf8"); }
    catch (e) { if (SAY_MECBURI.has(String(kod))) throw new Error(`idman.txt oxunmadı (${e.code || e.message})`); idKes.set(f, null); return null; }
    const I = new Map();
    for (const line of ham.split(/\r?\n/)) {
      const m = line.replace(/#.*/, "").match(/^\s*([a-z]+)\.(tani|yad|fel|felsek|istisna)\s*:\s*(.+?)\s*$/);
      if (!m) continue;
      if (!I.has(m[1])) I.set(m[1], { tani: [], yad: new Map(), fel: new Map(), felsek: new Map(), istisna: new Map() });
      const n = I.get(m[1]), v = lowerAz(m[3]);
      if (m[2] === "tani") n.tani.push(...v.split(/\s+/).map(w => ({ w: w.replace(/!$/, ""), tam: w.endsWith("!") || w.replace(/!$/, "").length < 5 })));
      else if (m[2] === "yad") for (const x of v.split(/\s+/)) { const [a, b] = x.split(">"); n.yad.set(a, (b || "").replace(/_/g, " ")); }
      else if (m[2] === "istisna") { const [a, b] = v.split(/\s*:\s*/); n.istisna.set(a, (b || "").split(/\s+/).filter(Boolean)); }
      else { const [a, b] = v.split(/\s*>\s*/); if (a && b) n[m[2]].set(a, b); }
    }
    if (!I.size) throw new Error("idman.txt: heç bir növ yoxdur");
    idKes.set(f, I);
    return I;
  }
  // Mətnlərdə tanınan idman növü: tək bir növ tanınırsa onun adı, yoxsa "".
  function idmanNovu(I, metn) {
    const soz = new Set(sozler(lowerAz(metn)).filter(x => !x.num).flatMap(x => [x.lw, ...x.lw.split("-")])), tap = [];
    for (const [ad, n] of I) if (n.tani.some(q => soz.has(q.w) || (!q.tam && [...soz].some(s => s.startsWith(q.w))))) tap.push(ad);
    return tap.length === 1 ? tap[0] : "";
  }
  // Şəkilçi yeni kökün ahənginə uyğunlaşır: «qol+unun» → «atış+ının», «vur+ub» → «qazan+ıb», «vur+araq» → «yetir+ərək».
  function sekUygun(sek, kok) {
    let o = sonSait(kok), out = "";
    for (const c of sek) {
      if (c === "a" || c === "ə") { o = QALIN.includes(o) ? "a" : "ə"; out += o; }
      else if ("ıiuü".includes(c)) { o = o === "a" || o === "ı" ? "ı" : o === "o" || o === "u" ? "u" : o === "ö" || o === "ü" ? "ü" : "i"; out += o; }
      else if (c === "q" || c === "ğ") out += QALIN.includes(o) ? c : c === "q" ? "k" : "y";   // -araq → -ərək, -acağı → -əcəyi
      else out += c;
    }
    return out;
  }
  const boyukKimi = (yeni, kohne) => (/^\p{Lu}/u.test(kohne) ? (yeni[0] === "i" ? "İ" : yeni[0].toUpperCase()) + yeni.slice(1) : yeni);
  // Sözün kökü verilən kökdürsə şəkilçisi ("" da ola bilər), deyilsə null. Lüğətdəki söz təhlillə («qoltuq» «qol» deyil), qalanı başlanğıcla.
  function sekOf(L, lw, kok) {
    if (lw === kok) return "";
    if (!lw.startsWith(kok)) return null;
    const y = yol(L, lw);
    if (y) return y[0].replace(/\(.*\)$/, "") === kok ? lw.slice(kok.length) : null;
    // Tanınmayan söz («Qolden Steyt») lüğətdəki kökün forması deyil; lüğətdə olmayan termin («ofsayd») başlanğıcı ilə tanınır.
    return !taniyir(L, kok) && lw.length - kok.length <= 6 ? lw.slice(kok.length) : null;
  }
  function idmanYoxla(t, T, ctx) {
    const kod = ctx.dil || "az", I = idmanQayda(kod, ctx);
    if (!I) return [];
    const nov = idmanNovu(I, [t, ...(ctx.istinad || []), ctx.menbe || "", ctx.baglam || ""].join("\n"));
    if (!nov || !I.get(nov).yad.size) return [];
    const N = I.get(nov), L = lugat(kod, ctx), out = [];
    for (let i = 0; i < T.length; i++) {
      const x = T[i];
      if (x.num) continue;
      for (const [kok, evez] of N.yad) {
        const sek = sekOf(L, x.lw, kok);
        if (sek == null) continue;
        const cumle = lowerAz(cumleTam(t, x.i));
        if ((N.istisna.get(kok) || []).some(k => sozler(cumle).some(q => q.lw !== x.lw && q.lw.startsWith(k)))) break;   // öz mənasındadır
        const n = T[i + 1] && bitisik(t, x, T[i + 1]) ? T[i + 1] : null;
        // «qol vurub» → «xal qazanıb»; «qolunu vurub» → «atışını yerinə yetirib».
        let yeni = "", son = x.son, soz = x.s;
        for (const [ifade, qarsi] of sek ? N.felsek : N.fel) {
          const [ad, fel] = ifade.split(" ");
          if (ad !== kok || !n || n.num || !n.lw.startsWith(fel) || n.lw.length - fel.length > 8 || n.lw.startsWith(fel + "uş")) continue;
          const fs2 = n.lw.slice(fel.length);
          if (sek) { if (evez) yeni = `${boyukKimi(evez + sekUygun(sek, evez), x.s)} ${qarsi.replace(/\S+$/, k => k + sekUygun(fs2, k))}`; }
          else { const [ad2, fel2] = qarsi.split(" "); yeni = `${boyukKimi(ad2, x.s)} ${fel2 + sekUygun(fs2, fel2)}`; }
          if (yeni) { son = n.son; soz = t.slice(x.i, n.son); }
          break;
        }
        // Qarşılıq samitlə bitməlidir (saitlə bitən qarşılığa şəkilçi başqa cür bitişir) — yoxsa əvəz yoxdur, mətn keçmir. Saitlə bitən
        // kökdən samitlə bitən qarşılığa keçəndə bitişdirici samit düşür: «zərbə+si» → «atış+ı», «zərbə+nin» → «atış+ın».
        const kokSait = SAIT.includes(kok[kok.length - 1]);
        if (!yeni && evez && !/\s/.test(evez) && !SAIT.includes(evez[evez.length - 1]))
          yeni = boyukKimi(evez + sekUygun(kokSait ? sek.replace(/^[sny](?=[aəıiuü])/, "") : sek, evez), x.s);
        out.push({ soz, nov: "idman", teklif: yeni, cumle: cumleOf(t, x.i), esas: `${nov}: «${kok}» yoxdur`, evez: yeni ? { i: x.i, son, yeni } : null });
        if (son !== x.son) i++;
        break;
      }
    }
    return out;
  }

  // --- Xarici adın yazılışı: səssiz «u» ----------------------------------------------------------------------------------------
  // İş 46419262421: mənbədə «Gui Santos», izahda «Qiy Santos» (sonra qapının özü onu «Qıy» etdirdi — aşağıda sozleriYoxla-da bağlanıb).
  // Portuqal, ispan və fransız adlarında «gui/gue/qui/que»-nin «u»-su oxunmur: «Gui» → «Gi», «Miguel» → «Migel», «Enrique» → «Enrike».
  // Qayda yalnız mətnin özü də adı «u»-suz yazanda işləyir (italyan «Guido» → «Qvido» başqa cür oxunur: skelet uyğun gəlmir, toxunulmur)
  // və yalnız hərfləri birmənalı köçürülən adda (c, j, w, x, y olan adda yox). Ad-soyad cütü tələb olunur: ardınca mənbədəki ad gəlməlidir.
  const AZ_HERF = /^[abdefghiklmnoprstuvz]+$/;
  function adYazilisi(t, T, ctx) {
    const menbe = String(ctx.menbe || "");
    if (!/[gq]u[eiéíèêy]/i.test(menbe)) return [];
    const M = sozler(menbe), out = [], L = lugat(ctx.dil || "az", ctx);
    for (let i = 0; i + 1 < T.length; i++) {
      const x = T[i], y = T[i + 1];
      if (x.num || y.num || !/^\p{Lu}\p{Ll}/u.test(x.s) || !/^\p{Lu}\p{Ll}/u.test(y.s) || !bitisik(t, x, y) || taniyir(L, x.lw)) continue;
      for (let j = 0; j + 1 < M.length; j++) {
        const z = M[j], w = M[j + 1];
        if (z.num || w.num || !/[gq]u[eiéíèêy]/i.test(z.s) || !bitisik(menbe, z, w) || !menbedeVar(new Set([skelet(w.s)]), y.s)) continue;
        const norm = sade(lowerAz(z.s).normalize("NFD").replace(/[̀-ͯ]/g, "")).replace(/([gq])u(?=[eiy])/g, "$1");
        if (skelet(x.s) !== skelet(norm) || !AZ_HERF.test(norm.replace(/q/g, "k"))) continue;
        const az = norm.replace(/q/g, "k").replace(/g(?![ei])/g, "q"), yeni = az[0].toUpperCase() + az.slice(1);
        if (yeni !== x.s) out.push({ soz: x.s, nov: "adyaz", teklif: yeni, cumle: cumleOf(t, x.i), esas: `mənbədə «${z.s}»: səssiz «u»`, evez: { i: x.i, son: x.son, yeni } });
        break;
      }
    }
    return out;
  }

  // Bilinən sayı yerinə yazır: { text, duzelis: [{ evvel, sonra, esas }], qalan: [yoxla()-nın sayı bilinməyən nəticələri] }.
  function doldur(text, ctx = {}) {
    let t = String(text ?? "");
    const tap = yoxla(t, ctx), duzelis = [];
    for (const x of tap.filter(x => x.evez).sort((a, b) => b.evez.i - a.evez.i)) {
      t = t.slice(0, x.evez.i) + x.evez.yeni + t.slice(x.evez.son);
      duzelis.unshift({ evvel: x.soz, sonra: x.teklif, esas: x.esas });
    }
    return { text: t, duzelis, qalan: tap.filter(x => !x.evez) };
  }

  // Qısa başlıq başlıqdan ayrı yaranır (Gemini cavabının ayrı sahəsi) — mənanı itirə bilməz. Səbəb (sətir) və ya "" — uyğundur.
  //   rəqəm     qısa başlıqdakı hər rəqəm başlıqda, mətndə və ya mənbədə olmalıdır;
  //   ad        cümlə ortasında böyük hərflə yazılan söz (ad) başlıqda, mətndə və ya mənbədə olmalıdır — yeni ad yeni iddiadır;
  //   son       bağlayıcı ilə bitmir («… və», «… isə»): cümlə yarımçıq kəsilib.
  // Sinonim uyğunsuzluq deyil («aşkarlanıb» → «tapıldı»): 28–30.11-in qısa başlıqlarının dörddə biri başlıqdakı sözü başqa sözlə
  // deyirdi, məna itmirdi — hər sözün başlıqda olmasını tələb edən qayda onları da atardı.
  const REQEM = /\d+(?:[.,]\d+)*/g;
  const reqemNorm = s => s.replace(/[.,](?=\d{3}(?!\d))/g, "").replace(",", ".");
  const reqemler = s => new Set((String(s ?? "").match(REQEM) || []).map(reqemNorm));
  function yarimciq(text, ctx = {}) {
    const Q = qayda(ctx.dil || "az", ctx);
    if (!Q) return "";
    const T = sozler(String(text ?? "").replace(/[\s.!?…:;,«»"“”()–—-]+$/u, ""));
    const son = T[T.length - 1];
    return son && !son.num && Q.son.has(son.lw) ? son.s : "";
  }
  function qisaUygun(qisa, { title = "", text = "", menbe = "", dil = "az", kok } = {}) {
    const Q = qayda(dil, { kok });
    if (!Q) return "";
    const hamisi = `${title}\n${text}\n${menbe}`;
    const var_ = reqemler(hamisi), yox = [...reqemler(qisa)].filter(n => !var_.has(n));
    if (yox.length) return `başlıqda, mətndə və mənbədə olmayan rəqəm: ${yox.slice(0, 3).join(", ")}`;
    const adlar = new Set();
    for (const x of sozler(hamisi)) if (!x.num) { const sk = skelet(x.s); if (sk.length >= 3) adlar.add(sk); }
    const yad = sozler(qisa).filter((x, i) => i > 0 && !x.num && x.s.length >= 3 && /^\p{Lu}\p{Ll}/u.test(x.s) && !menbedeVar(adlar, x.s)).map(x => x.s);
    if (yad.length) return `başlıqda, mətndə və mənbədə olmayan ad: ${yad.slice(0, 3).map(x => `«${x}»`).join(", ")}`;
    const y = yarimciq(qisa, { dil, kok });
    return y ? `yarımçıq bitir: «${y}»` : "";
  }
  // Mətndəki sözlə yazılan ədədlər: [{ v, s — mətn, sonraki — ardınca gələn söz }].
  const ededler = (text, kod = "az") => { const t = String(text ?? ""), T = sozler(t), Q = qayda(kod); return Q ? sozEdedleri(Q, T, t).map(q => ({ v: q.v, s: t.slice(T[q.a].i, T[q.b].son), sonraki: T[q.b + 1]?.lw || "" })) : []; };
  // Sözlə yazılan say mənbədə yoxdur («on dörd hərbçi» — mənbədə nə «14», nə «on dörd»): [mətn, …]. Rəqəmlə yazılan sayı checkText
  // mənbə ilə yoxlayır; sözlə yazılanı yoxlamır. Yalnız dəqiq oxunan ardıcıllıq sayılır: ardınca şəkilçili say sözü gəlirsə
  // («iyirmi səkkizində») və ya önündə rəqəm varsa («300 min») ötürülür. «Bir» say deyil (qeyri-müəyyən artikl).
  function sozFerqi(text, menbe, kod = "az") {
    const Q = qayda(kod);
    if (!Q || !Q.tekD.size) return [];
    const t = String(text ?? ""), T = sozler(t), m = String(menbe ?? ""), MT = sozler(m);
    const var_ = new Set([...reqemler(m.replace(/(\d)[  ](?=\d{3}(?!\d))/g, "$1"))].map(x => String(Number(x))));
    for (const q of sozEdedleri(Q, MT, m)) var_.add(String(q.v));
    const sozdur = w => [...Q.tekD.keys(), ...Q.onluqD.keys(), ...Q.boyukD.keys()].some(k => w.startsWith(k));
    return sozEdedleri(Q, T, t).filter(q => {
      const o = T[q.a - 1], n = T[q.b + 1];
      if (q.v < 2 || var_.has(String(q.v))) return false;
      if (o && o.num && bitisik(t, o, T[q.a])) return false;
      return !(n && !n.num && bitisik(t, T[q.b], n) && sozdur(n.lw));
    }).map(q => t.slice(T[q.a].i, T[q.b].son));
  }
  return { qayda, idmanQayda, idmanNovu, sekUygun, yoxla, doldur, qisaUygun, yarimciq, reqemler, ededler, sozFerqi, tarixler, tarixSozleri, hesabla, siraSek, sozler };
})();

// --- Müraciət sözləri -----------------------------------------------------------------------------------------------------------
// 2026-12-01, iş 46711079206: başlıqda «Ms. Rachel» (səhnə adı) — qapı «Ms»-i «lüğətdə yoxdur» deyə düzəlişə göndərdi, model
// «Mister Rachel» yazdı, «mister» lüğətdə olduğu üçün adQoru əvəzi qəbul etdi: qadın kişi kimi yazıldı.
// Ms./Mrs./Miss — xanım, Mr. — cənab deməkdir. Addan əvvəl gələn müraciət adın hissəsidir: olduğu kimi qalır (açılmır, tərcümə
// olunmur), şübhəli sayılmır, nöqtəsi cümləni bölmür; düzəliş onu dəyişsə geri qaytarılır, müraciətin cinsini dəyişən düzəliş rədd olunur.
const MURACIET = new Map([["Mr", "cənab"], ["Mrs", "xanım"], ["Ms", "xanım"], ["Miss", "xanım"]]);
const muracietdir = (w, sonra) => MURACIET.has(w) && /^\.?\s*\p{Lu}/u.test(sonra);
const CUMLE_BOL = /(?<!(?:^|[^\p{L}])(?:Mr|Mrs|Ms)\.)(?<=[.!?…:;])\s+|\n+/u;
// Mətndəki müraciətlərin cinsi: kişi (Mr, Mister, cənab) və qadın (Ms, Mrs, Miss, xanım).
function muracietCinsi(s) {
  const t = lowerAz(String(s ?? "")), c = new Set();
  for (const m of t.matchAll(/(?<!\p{L})(?:(mr|mrs|ms|miss)(?!\p{L})|(mister|cənab|xanım))/gu)) c.add(/^(?:mr|mister|cənab)$/.test(m[1] || m[2]) ? "kişi" : "qadın");
  return c;
}

// Mətnin şübhəli sözləri: [{ soz, nov, teklif, cumle }] və sayğac { soz, herf, schwa }.
//   opt.menbe   mənbə mətni: oradakı ad şübhəli sayılmır.
//   opt.oxunus  false — yalnız yazı yoxlanır (başlıq oxunmur: qısaltmanın oxunuşu yoxlanmır).
//   opt.son     true — son qapı (mənbə əldə yoxdur): böyük hərflə başlayan naməlum söz ad sayılır, seçimdə mənbə ilə yoxlanıb.
//   opt.istinad videonun başqa yazıları, opt.sayMenbe (yoxdursa opt.menbe), opt.tarix — say qapısı üçün (DS.yoxla).
//   opt.say     false — say qapısı işləmir.
// Eyni kökdən iki feil dalbadal (koordinator, 2026-12-03 — Muş, iş 47044873250: kadr cümləsi «Ailə avtosalonun qarşısında maşınların
// əhatəsində dayanaraq dayanıb şəkil çəkdirir.» FB və IG-yə getdi): feili bağlama (-araq/-ərək, -ıb/-ib/-ub/-üb, -an/-ən, -ınca/-incə)
// və dərhal ardınca eyni kökdən söz («dayanaraq dayanıb», «gedərək gedib», «baxıb baxır»). Kök ən azı 3 hərfdir; defisli təkrar
// («yavaş-yavaş»), eyni sözün təkrarı və inkarlı quruluş («qalıb qalmadığı») ayrıca hallardır. → [{ soz: «dayanaraq dayanıb», teklif: «dayanıb», cumle }].
const FEIL_BAGLAMA = /^(\p{L}{3,}?)(?:y?araq|y?ərək|ıb|ib|ub|üb|yıb|yib|yub|yüb|ınca|incə|unca|üncə|yınca|yincə|yunca|yüncə)$/u;
const SOYAD = /(?:ov|ova|ev|eva|li|lı|lu|lü|zadə|oğlu|qızı)$/u;
function feilTekrari(text) {
  const out = [], t = String(text ?? "");
  for (const c of t.split(/(?<=[.!?…])\s+/)) {
    const w = c.match(/\p{L}+(?:-\p{L}+)*/gu) || [];
    for (let i = 0; i + 1 < w.length; i++) {
      if (w[i].includes("-") || w[i + 1].includes("-")) continue;
      // Ad və soyad (koordinator, 2026-12-03): «Həbib Həbibov», «Nəcib Nəcibli», «Rəqib Rəqibli» — kök + ib, soyad eyni kökdən. Hər iki söz
      // böyük hərflə başlayırsa və ya ikinci söz soyad şəkilçisi ilə bitirsə — feil deyil.
      if (/^\p{Lu}/u.test(w[i]) && /^\p{Lu}/u.test(w[i + 1])) continue;
      if (SOYAD.test(lowerAz(w[i + 1]))) continue;
      const a = lowerAz(w[i]), b = lowerAz(w[i + 1]), m = a.match(FEIL_BAGLAMA);
      if (!m || a === b) continue;
      const kok = m[1];
      // İnkar (-ma/-mə) ayrıca haldır: «qalıb qalmadığı», «gəlib gəlmədiyi» düzgün quruluşdur.
      if (b.startsWith(kok) && b.length > kok.length && /^(?:y?[ıiuüaə]|d[ıiuü]|r|s|n|ac|əc|aq|ək)/u.test(b.slice(kok.length))) out.push({ soz: `${w[i]} ${w[i + 1]}`, teklif: w[i + 1], cumle: c.length > 140 ? c.slice(0, 140) + "…" : c });
    }
  }
  return out;
}
function sozleriYoxla(text, opt = {}) {
  const L = opt.lugat || lugat(opt.dil || "az", opt);
  const adlar = menbeAdlari(opt.menbe);
  // Mənbə Azərbaycan dilindədirsə (Azərbaycan saytının xəbəri, kanalın paylaşımı — «ə» payı ilə tanınır) orada olan söz naməlum
  // sayılmır: «qutab», yerli termin, yeni söz. Mənbə türkcə və ya başqa dildədirsə bu güzəşt yoxdur.
  const menbeSoz = azMenbe(opt.menbe);
  const menbedeSoz = lw => menbeSoz && (menbeSoz.has(lw) || (lw.length >= 5 && menbeSoz.has("~" + lw.slice(0, 5))));
  const subheli = [], gorulen = new Set(), say = { soz: 0, herf: 0, schwa: 0 };
  const elave = (soz, nov, teklif, cumle) => {
    const k = `${nov}|${lowerAz(soz)}`;
    if (gorulen.has(k)) return;
    gorulen.add(k);
    subheli.push({ soz, nov, ...(teklif ? { teklif } : {}), cumle: cumle.length > 140 ? cumle.slice(0, 140) + "…" : cumle });
  };
  const t = String(text ?? "").replace(/[’ʼ`]/g, "'").replace(/https?:\/\/\S+/g, " ");
  for (const x of feilTekrari(t)) elave(x.soz, "feil", x.teklif, x.cumle);
  // Hərfi tərcümə (kalka.txt): ifadə söz başlanğıcında axtarılır.
  const kicik = ` ${lowerAz(t).replace(/[^\p{L}\p{N}-]+/gu, " ")} `;
  for (const [k, v] of L.kalka) if (kicik.includes(` ${k}`)) elave(k, "kalka", `${k}… → ${v}…`, "");
  for (const cumle of t.split(CUMLE_BOL)) {
    for (const m of cumle.matchAll(/[\p{L}\p{N}][\p{L}\p{N}'-]*/gu)) {
      const w = m[0].replace(/[-']+$/g, "");
      if (!w || /^[\d'-]+$/.test(w)) continue;
      say.soz++;
      const ilk = !/\p{L}/u.test(cumle.slice(0, m.index).replace(/[«"“(]/g, ""));
      // Böyük hərfli qısaltma (şəkilçisi və rəqəmi ilə: ABŞ-nin, COP31, DÇ-2026)
      const boyuk = w.match(/^(\p{Lu}{2,8})(?:-?\d+)?(?:-(\p{Ll}+))?$/u);
      if (boyuk) {
        const q = boyuk[1], kicik = lowerAz(q);
        if (L.turk.has(kicik)) { elave(q, "turk", L.turk.get(kicik) ? `${q} → ${L.turk.get(kicik)}` : "", cumle); continue; }   // ABD → ABŞ
        if (ROMAN.test(q) || L.qisaltma.has(q)) continue;
        if (/[ƏÖÜÇŞĞİ]/.test(q)) continue;                                               // Azərbaycan qısaltması: qayda hərf-hərf oxuyur (ÜDM, ƏDV, DQİ)
        if (opt.oxunus === false) continue;                                              // başlıqda böyük hərflə vurğu («AZADLIĞA BURAXILDI») oxunmur
        // Diktor mətnində böyük hərfli adi söz: az_text qısa sözü hərf-hərf oxuyar («ADI» → «a-de-ı») — kiçik hərflə yazılmalıdır.
        if (q.length > 3 && taniyir(L, kicik)) continue;                                 // uzun söz söz kimi oxunur («VİDEO»)
        elave(q, "qisaltma", taniyir(L, kicik) && !/\d/.test(w) ? kicik : "", cumle);
        continue;
      }
      if (/\d/.test(w)) {
        if (opt.oxunus === false) continue;
        // Tək hərflər + rəqəm (G20, F-16, 5G, H5N1): dil_oxu.py hərfin adı ilə oxuyur — tanınır.
        if (/^(?:\p{Lu}(?!\p{Lu})|\d|-(?=[\p{Lu}\d]))+(?:-\p{Ll}+)?$/u.test(w)) continue;
        const qarisiq = w.match(/^(\p{L}{2,})-?\d+(?:-\p{Ll}+)?$/u);                     // Cop31, cop31, Su-57, Covid-19
        if (qarisiq) {
          const q = qarisiq[1], B = q.replace(/i/g, "İ").replace(/ı/g, "I").toUpperCase(), B2 = q.toUpperCase();
          if (L.qisaltma.has(q)) continue;
          if ([B, B2].some(x => x !== q && L.qisaltma.has(x))) continue;                  // «Cop31»: dil_oxu.py qısaltma kimi oxuyur («kop otuz bir»)
          if (!taniyir(L, lowerAz(q))) elave(w, "yazilis", "", cumle);
        }
        continue;                                                                         // 21-də, 3-cü, 2026-cı, 15%-lik
      }
      const lw = lowerAz(w);
      for (const c of lw) { say.herf++; if (c === "ə") say.schwa++; }
      if (lw.length < 2) continue;
      if (muracietdir(w, cumle.slice(m.index + m[0].length))) continue;                  // «Ms. Rachel»: müraciət adın hissəsidir (MURACIET)
      if (L.oxunus.has(w) || L.qisaltma.has(w)) continue;                                // oxunuş lüğətindəki xarici ad (Google, Reuters)
      const tanindi = taniyir(L, lw);
      const boyukdur = /^\p{Lu}/u.test(w);
      // Mənbədəki ad: cümlə ortasında böyük hərflə; və ya cümlə başında ad-soyad kimi («Enzo Maresca») — türk siyahısındakı söz istisna.
      const menbede = boyukdur && (menbedeVar(adlar, w) || (!tanindi && adlar.bas.size > 0 && !turkdur(L, lw, false, false) && menbedeVar(adlar.bas, w)));
      // Ad-soyad cütü: böyük hərfli naməlum söz, dərhal ardınca mənbədəki ad («Qiy Santosun» — mənbədə «Gui Santos»). 2026-11-30, iş
      // 46419262421: «Qiy» cümlə başında idi, ad sayılmadı, «nöqtəsiz yazılış (Qıy)» deyə düzəlişə getdi və «Qıy Santos» paylaşıldı.
      const sn = boyukdur && !tanindi ? (cumle.slice(m.index + m[0].length).match(/^\s+(\p{Lu}\p{Ll}[\p{L}'-]*)/u) || [])[1] : "";
      const cut = Boolean(sn) && menbedeVar(adlar, sn);
      const addir = boyukdur && (!ilk || opt.son || menbede || cut);                     // cümlə ortasında böyük hərf, mənbədəki ad və ya ad-soyad cütü
      const tr = turkdur(L, lw, tanindi, addir);
      if (tr) { elave(w, "turk", tr[1] ? `${tr[0]} → ${tr[1]}` : "", cumle); continue; }
      if (tanindi) continue;
      if (menbede) { if (XARICI.test(w)) elave(w, "xarici", "", cumle); continue; }      // mənbədəki ad
      // Nöqtəsiz yazılış. Qısa adda yalnız arxivdəki məlum ada görə («Istanbul» → «İstanbul»): «Karcı» soyadı «karçı» sözü deyil.
      // Uzun söz lüğətdən də düzələ bilər («Prokurorlugunun» → «Prokurorluğunun»).
      const nq = noqteli(L, lw, addir && lw.length < 9);
      // Ahəng səhvi («vurarsə»): DS.yoxla eyni qayda ilə tapır, DS.doldur yerinə yazır (sinif «ahenk»). Nöqtəsiz yazılış başqa söz
      // verirsə o üstündür: «heyatini» «həyatını»dır, «heyət+ini» yox (26.11, iş 45813793223); eyni sözü verirsə («keçirildı») — ahəng.
      const ah = opt.say !== false ? ahengSoz(L, w, { ilk, sonraBoyuk: Boolean(sn), son: opt.son }) : [];
      if (ah.length && (!nq || ah.includes(nq))) continue;
      if (nq) { elave(w, "herf", boyukdur ? nq[0].replace("i", "İ").toUpperCase() + nq.slice(1) : nq, cumle); continue; }
      if (addir) { elave(w, XARICI.test(w) ? "xarici" : "ad", "", cumle); continue; }
      if (menbedeSoz(lw)) continue;                                                      // azərbaycanca mənbənin öz sözü
      const ox = oxsar(L, lw);
      if (ox) { elave(w, "yazi", ox, cumle); continue; }
      elave(w, "namelum", "", cumle);
    }
  }
  // Say qapısı: «il ötür», «nəfər ölüb» — say yoxdur. say.txt oxunmasa xəta atılır (qapı bağlı).
  // opt.sayMetn: oxunan hissələr cümlənin ortasından bölünür («…qəzadan 5» / «il ötür.») — say qapısı onları birləşdirilmiş oxuyur.
  if (opt.say !== false) for (const x of DS.yoxla(opt.sayMetn ?? t, { dil: opt.dil || "az", kok: opt.kok, istinad: opt.istinad, menbe: opt.sayMenbe ?? opt.menbe, adMenbe: opt.menbe, tarix: opt.tarix, baglam: opt.baglam, son: opt.son }))
    elave(x.soz, x.nov, x.teklif, x.cumle);
  // Qeyd (saxlamır, Gemini-yə getmir; həftəlik hesabatda sayılır): sözlə yazılan say Azərbaycan dilindəki mənbədə yoxdur. Ölçü
  // (27–30.11, mənbəsi olan 34 video): 13-ü sayı sözlə yazır, kanal videolarında hamısı mənbə ilə düz gəlir — sərt qayda üçün əsas yoxdur.
  const sm = opt.sayMenbe ?? opt.menbe;
  if (opt.say !== false && (menbeSoz || azMenbe(sm))) for (const s of DS.sozFerqi(opt.sayMetn ?? t, sm, opt.dil || "az")) elave(s, "sozsay", "", "");
  return { subheli, say };
}

// Hökm: sərt sinifdən söz varsa və ya yumşaq sinifdən (yazi, namelum) YUMSAQ_MAX-dan çoxdursa keçmir. «ad» və «xarici» yalnız qeyddir.
// «ə» Azərbaycan mətnində hərflərin ~9%-idir (xəbər arxivi); türkcədə və nöqtəsiz yazıda yoxdur — pay SCHWA_MIN-dən azdırsa «dil».
// Ölçü: 7 günün türkcə və nöqtəsiz videoları 0,6–1,7%; Azərbaycan saytlarının ad və rəqəmlə dolu xəbərləri 2,1%-dən aşağı düşmür.
const SCHWA_MIN = 0.02;
function hokm(subheli, say, opt = {}) {
  const hamisi = [...subheli];
  // Qısa mətn (< 200 hərf) və ən azı 2 «ə»: payı kiçik mətndə təsadüfdür (2026-12-08, @tomek525 videosu: 130 hərfdə 2 «ə» = 1,5% — düzgün azərbaycanca başlıq rədd olundu); türkcə söz qapısı («turk») ayrıca işləyir.
  if (say.herf >= 120 && say.schwa / say.herf < SCHWA_MIN && !(say.herf < 200 && say.schwa >= 2)) hamisi.unshift({ soz: `ə ${(100 * say.schwa / say.herf).toFixed(1)}%`, nov: "dil", cumle: "" });
  const sert = hamisi.filter(x => SERT.has(x.nov)), yumsaq = hamisi.filter(x => YUMSAQ.has(x.nov));
  // Yumşaq siniflər kökə görə sayılır (ilk 4 hərf): «qutab», «qutabı», «qutabın» bir naməlum sözdür.
  const kokSay = new Set(yumsaq.map(x => lowerAz(x.soz).slice(0, 4))).size;
  const kecir = !sert.length && kokSay <= (opt.yumsaqMax ?? YUMSAQ_MAX);
  return { subheli: hamisi, soz: say.soz, kecir, sebeb: kecir ? "" : izah({ subheli: sert.length ? sert : yumsaq }),
    // Gemini-yə bir dəfə qaytarmağa dəyərmi: keçsə də yazı səhvinə oxşayan, naməlum və ya xarici yazılışlı söz var. «say» sinfi
    // düzəlişə getmir: modeldən rəqəm istənilmir (sayı bilinən ifadəni DS.doldur() özü yazır).
    duzelt: sert.some(x => !OZU.has(x.nov)) || yumsaq.length > 0 || hamisi.some(x => x.nov === "xarici" || x.nov === "kalka") };
}
function yaziYoxla(text, opt = {}) {
  const r = sozleriYoxla(text, opt);
  return hokm(r.subheli, r.say, opt);
}
// Başlıq və mətn birlikdə (videonun yazısı): başlıq ekranda yazılır, oxunmur — oxunuşu yoxlanmır; mətn həm yazılır, həm oxunur.
function metnYoxla({ basliq = "", metn = "", menbe = "" }, opt = {}) {
  const b = sozleriYoxla(basliq, { ...opt, menbe, oxunus: false, istinad: [metn], sayMetn: undefined }), m = sozleriYoxla(metn, { ...opt, menbe, istinad: [basliq] });
  const gor = new Set(m.subheli.map(x => `${x.nov}|${lowerAz(x.soz)}`));
  const subheli = [...m.subheli, ...b.subheli.filter(x => !gor.has(`${x.nov}|${lowerAz(x.soz)}`)).map(x => ({ ...x, yer: "basliq" }))];
  return hokm(subheli, { soz: b.say.soz + m.say.soz, herf: b.say.herf + m.say.herf, schwa: b.say.schwa + m.say.schwa }, opt);
}

// --- Düzəlişdən sonra sözlərin qorunması ----------------------------------------------------------------------------------------
// Düzəliş (Gemini) yalnız göstərilən sözü dəyişməlidir, amma göstərişə güvənmək olmaz. 2026-11-30, iş 46350760548: «Enzo» —
// «lüğətdə yoxdur» deyə göndərildi, model «Enso» yazdı, yanındakı «Maresca»nı da «Mareska» etdi; video belə paylaşıldı.
// adQoru əvvəlki və düzəldilmiş mətni söz-söz tutuşdurur:
//   1) Yenidən yazılması istənən sinifdən (YAZDIR: türkcə söz, nöqtəsiz yazı, qısaltma, xarici yazılış, kalka) olan sözün dəyişməsi
//      qəbul olunur — onu biz istəmişik.
//   2) Qalan hər sözün (ad, «lüğətdə yoxdur», toxunulmamalı söz) əvəzi yalnız sübutla qəbul olunur: yeni söz lüğətdə/arxivdə var
//      («şoses» → «şose»), mənbədə var və ya eyni adın başqa yazılışıdır (skelet eynidir: «Maresca» → «Mareska»). Sübut yoxdursa
//      («Enzo» → «Enso») əvvəlki yazılış geri qaytarılır (qaytarildi).
//   3) Düzəlişdən sonra yaranan, əvvəlki mətndə və mənbədə olmayan, lüğətdə tanınmayan böyük hərfli söz — uydurulmuş ad (yeni):
//      çağıran düzəlişi rədd edir.
//   4) Addan əvvəlki müraciət (MURACIET: «Ms. Rachel») dəyişsə geri qaytarılır; qaytarıla bilmirsə və ya müraciətin cinsi dəyişibsə
//      («Ms» → «Mister») — muraciet: çağıran düzəlişi rədd edir.
// evvel, sonra: { sahə: mətn } (eyni sahələr); opt.subheli — düzəlişə göndərilən şübhəli sözlər; opt.menbe — mənbə mətni.
// → { ...sahələr, qaytarildi: [[yeni, əvvəlki]], yeni: [söz], muraciet?: [izah] } (muraciet yalnız rədd səbəbi olanda)
const YAZDIR = new Set(["turk", "herf", "dil", "qisaltma", "yazilis", "xarici", "kalka"]);
const SOZ_RE = /[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu;
function ferq(a, b) {
  const n = a.length, m = b.length, d = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) d[i][j] = a[i] === b[j] ? d[i + 1][j + 1] + 1 : Math.max(d[i + 1][j], d[i][j + 1]);
  const out = [];
  let i = 0, j = 0, h = null;
  while (i < n || j < m) {
    if (i < n && j < m && a[i] === b[j]) { if (h) { out.push(h); h = null; } i++; j++; continue; }
    h ||= { a: [], b: [] };
    if (j < m && (i === n || d[i][j + 1] >= d[i + 1][j])) h.b.push(j++);
    else h.a.push(i++);
  }
  if (h) out.push(h);
  return out;
}
function adQoru(evvel, sonra, opt = {}) {
  const L = opt.lugat || lugat(opt.dil || "az", opt);
  const adlar = menbeAdlari(opt.menbe);
  const sinif = new Map(), hisse = [];
  for (const x of opt.subheli || []) {
    const k = lowerAz(x.soz);
    if (x.nov === "kalka") { for (const p of k.split(/\s+/)) if (p.length >= 4) hisse.push(p); continue; }
    if (!sinif.has(k) || YAZDIR.has(x.nov)) sinif.set(k, x.nov);
  }
  const butov = (opt.subheli || []).some(x => x.nov === "dil");
  const istenib = w => {
    const lw = lowerAz(w);
    if (YAZDIR.has(sinif.get(lw))) return true;
    for (const [k, v] of sinif) if ((v === "qisaltma" || v === "yazilis") && lw.startsWith(k)) return true;     // «CGT-nin» — söz «CGT»
    return hisse.some(p => lw.startsWith(p));
  };
  const bilinir = w => L.oxunus.has(w) || L.qisaltma.has(w) || taniyir(L, lowerAz(w));
  const menbede = w => menbedeVar(adlar, w) || menbedeVar(adlar.bas, w);
  const eyniAd = (x, y) => menbedeVar(new Set([skelet(x)]), y);
  const saheler = Object.keys(sonra), evvelSk = new Set();
  for (const k of saheler) for (const m of String(evvel[k] ?? "").matchAll(SOZ_RE)) { const s = skelet(m[0]); if (s.length >= 3) evvelSk.add(s); }
  const out = {}, qaytarildi = [], yeni = [], muraciet = [];
  for (const k of saheler) {
    let s = String(sonra[k] ?? "");
    const E = String(evvel[k] ?? ""), A = [...E.matchAll(SOZ_RE)], B = [...s.matchAll(SOZ_RE)];
    const geri = [];
    for (const h of ferq(A.map(m => m[0]), B.map(m => m[0]))) {
      if (butov) continue;
      // Addan əvvəlki müraciət (MURACIET: «Ms. Rachel») adın hissəsidir: söz sayı eynidirsə əvvəlki yazılış qaytarılır, deyilsə
      // («Ms. Rachel» → «Rachel xanım») düzəliş rədd olunur.
      const mur = h.a.map(i => muracietdir(A[i][0], E.slice(A[i].index + A[i][0].length)));
      const cut = h.a.length === h.b.length, ist = h.a.map(i => istenib(A[i][0]));
      if (!cut && mur.some(Boolean)) { muraciet.push(`${h.a.map(i => A[i][0]).join(" ")} → ${h.b.map(j => B[j][0]).join(" ") || "—"}`); continue; }
      // Yenidən yazılması istənən söz: söz sayı dəyişibsə bütün hissə onundur («CGT» → üç söz); dəyişməyibsə yalnız öz cütü —
      // yanındakı ad («dere Enzo» → «dərə Enso») yenə yoxlanır.
      if (!cut && ist.some(Boolean)) continue;
      h.b.forEach((j, n) => {
        if (cut && mur[n]) {                                                             // «Ms.» → «Mister»: nöqtəsi ilə qaytarılır
          const a = A[h.a[n]], X = a[0] + (E[a.index + a[0].length] === "." && s[B[j].index + B[j][0].length] !== "." ? "." : "");
          geri.push([B[j].index, B[j][0].length, X]); qaytarildi.push([B[j][0], a[0]]); return;
        }
        if (cut && ist[n]) return;
        const Y = B[j][0];
        if (Y.length < 2 || /^[\d'’-]+$/.test(Y) || bilinir(Y) || menbede(Y)) return;
        if (h.a.some(i => lowerAz(A[i][0]) === lowerAz(Y) || eyniAd(A[i][0], Y))) return;  // eyni sözün başqa yazılışı
        if (cut) { const X = A[h.a[n]][0]; geri.push([B[j].index, Y.length, X]); qaytarildi.push([Y, X]); return; }
        if (/^\p{Lu}/u.test(Y) && Y.length >= 3 && !menbedeVar(evvelSk, Y)) yeni.push(Y);
      });
    }
    for (const [i, n, X] of geri.sort((a, b) => b[0] - a[0])) s = s.slice(0, i) + X + s.slice(i + n);
    out[k] = s;
  }
  // Müraciətin cinsi dəyişməməlidir: əvvəlki mətndə qadın müraciəti (Ms, xanım) var idisə düzəlişdə kişi müraciəti (Mister, cənab)
  // yarana bilməz — və əksinə (bütöv yenidən yazılan mətndə də).
  const cE = muracietCinsi(saheler.map(k => evvel[k] ?? "").join("\n")), cS = muracietCinsi(saheler.map(k => out[k]).join("\n"));
  if (cE.size) for (const c of cS) if (!cE.has(c)) muraciet.push(`müraciətin cinsi dəyişdi: ${[...cE].join("/")} → ${c}`);
  return { ...out, qaytarildi, yeni: [...new Set(yeni)], ...(muraciet.length ? { muraciet } : {}) };
}

// Şübhəli sözlərin bir sətirlik izahı (jurnal və Gemini-yə göstəriş üçün).
const NOV_AD = { turk: "türkcə söz", herf: "hərf səhvi və ya nöqtəsiz yazılış", dil: "mətn Azərbaycan dilində deyil", qisaltma: "oxunuşu bilinməyən qısaltma",
  yazilis: "oxunuşu bilinməyən yazılış", yazi: "yazı səhvi ola bilər", ad: "lüğətdə və mənbədə olmayan ad", xarici: "xarici yazılışlı ad", namelum: "lüğətdə yoxdur", kalka: "hərfi tərcümə (kalka)",
  say: "say tələb edən ifadə rəqəmsizdir", il: "tarixin ili düşüb", sozsay: "sözlə yazılan say mənbədə yoxdur",
  idman: "idman növünə yad termin", adyaz: "adın yazılışı mənbədəki oxunuşa uyğun deyil", ahenk: "saitlərin ahəngi pozulub",
  feil: "eyni kökdən iki feil dalbadal" };
const izah = r => r.subheli.slice(0, 12).map(x => `«${x.soz}» — ${NOV_AD[x.nov]}${x.teklif ? ` (${x.teklif})` : ""}`).join("; ")
  + (r.subheli.length > 12 ? `; və daha ${r.subheli.length - 12}` : "");

// Başlıq və cümlə böyük hərflə başlayır («aktyor Şahin Nəsirov…» → «Aktyor Şahin Nəsirov…»; i → İ). Oxunuş lüğətindəki xarici ad
// («iPhone», «eBay») olduğu kimi qalır. Deterministik düzəlişdir: Gemini-yə getmir.
function boyukBasla(s, opt = {}) {
  const t = String(s ?? ""), m = t.match(/^([«"“(\s]*)(\p{L}[\p{L}\p{N}'-]*)/u);
  if (!m || !/^\p{Ll}/u.test(m[2])) return t;
  let L = null;
  try { L = opt.lugat || lugat(opt.dil || "az", opt); } catch { return t; }
  if (/^\p{Ll}+\p{Lu}/u.test(m[2]) || L.oxunus.has(m[2]) || L.qisaltma.has(m[2])) return t;       // iPhone, eBay, iOS
  const h = m[2][0], B = h === "i" ? "İ" : h === "ı" ? "I" : h.toUpperCase();
  return m[1] + B + t.slice(m[1].length + 1);
}

// Bu dilin lüğəti varmı (.github/dil/<kod>/). Yoxdursa qapı o dildə işləmir (çoxdilli videolar: hər dilin öz lüğəti lazımdır).
// MECBURI dillərdə lüğət olmalıdır: fayl yoxdursa (iş axını onu yükləməyib) bu «yoxlanmır» yox, «yoxlama alınmadı»dır — qapı bağlıdır.
const MECBURI = new Set(["az"]);
const varmi = (kod, { kok = KOK } = {}) => MECBURI.has(String(kod)) || (/^[a-z]{2,3}$/.test(String(kod)) && fs.existsSync(path.join(kok, String(kod), "az.dic")));

// Videonun bütün yazıları (son qapı, iş axını): başlıq (yalnız yazı), mətn və oxunan hissələr. Mənbə əldə yoxdur: opt.son.
function videoYoxla(m, opt = {}) {
  const metn = [...new Set([m.text, ...(m.oxunan || []), ...(m.yazilar || [])].filter(Boolean).map(String))].join("\n");
  // Qısa başlıq (ekranda iri yazılır; xeber.json «qisa») başlıq kimi yoxlanır.
  // Say qapısının mənbəsi: kanal və hesab videosunda paylaşımın mətni xeber.json-dadır (esli.metn) — «illər ötür»ün sayı oradan bilinir.
  const sayMetn = [m.text, (m.oxunan || []).join(" "), (m.yazilar || []).join(" ")].filter(Boolean).map(String).join("\n");
  const baglam = [m.source, m.sourceUrl].filter(Boolean).join(" ");
  const r = metnYoxla({ basliq: [m.title, m.qisa].filter(Boolean).join("\n"), metn, menbe: opt.menbe || "" }, { son: true, sayMenbe: m.sayMenbe || "", sayMetn, baglam, ...opt });
  // Tərcümə altyazıları (xeber.json «tercume.seqmentler[].az»; montaj onları sözlərinə görə bölüb vaxta bağlayır, söz dəyişmir) ayrıca
  // yoxlanır — seçimdə də ayrıca yoxlanıb (dilDovresi qapi). Ekranda yazılır, oxunmur: qısaltmanın oxunuşu yoxlanmır. İkisi də keçməlidir.
  const alt = (m.altyazi || []).map(String).filter(Boolean);
  if (!alt.length) return r;
  const s = sozleriYoxla(alt.join("\n"), { son: true, ...opt, menbe: opt.menbe || "", oxunus: false, istinad: [m.title || ""], sayMenbe: m.sayMenbe || "", sayMetn: alt.join(" "), baglam });
  const a = hokm(s.subheli, s.say, opt);
  return { subheli: [...r.subheli, ...a.subheli.map(x => ({ ...x, yer: "altyazi" }))], soz: r.soz + a.soz, kecir: r.kecir && a.kecir, altyazi: alt.length,
    sebeb: !r.kecir ? r.sebeb : a.kecir ? "" : `altyazıda: ${a.sebeb}`, duzelt: r.duzelt || a.duzelt };
}

function main(argv = process.argv.slice(2)) {
  const [mode, a, b] = argv;
  const tfz = Date.now();
  process.on("exit", () => { try { fs.writeSync(1, `video: faza dil qapısı — ${((Date.now() - tfz) / 1000).toFixed(1)} s\n`); } catch {} });
  const oxu = f => (f === "-" ? fs.readFileSync(0, "utf8") : fs.readFileSync(f, "utf8"));
  let r;
  try {
    if (mode === "yoxla" && a) r = yaziYoxla(oxu(a), { menbe: b ? oxu(b) : "" });
    else if (mode === "video" && a) {
      const m = JSON.parse(oxu(a)), kod = String(m.lang || "az");
      if (b) {                                                                             // xeber.json: qısa başlıq, paylaşımın mətni
        try {
          const x = JSON.parse(oxu(b));
          if (x.qisa && !m.qisa) m.qisa = String(x.qisa);
          if (x.esli?.metn) m.sayMenbe = String(x.esli.metn);
          if (Array.isArray(x.tercume?.seqmentler)) m.altyazi = x.tercume.seqmentler.map(q => String(q?.az ?? "").trim()).filter(Boolean);   // tərcümə altyazıları
        } catch {}
      }
      if (m.qisa) console.log(`dil qapısı: qısa başlıq — «${m.qisa}»`);                    // jurnalda qalır: həftəlik ölçü üçün
      if (m.altyazi?.length) console.log(`dil qapısı: altyazı — ${m.altyazi.length} seqment: «${m.altyazi.join(" ‖ ").slice(0, 600)}»`);
      if (process.env.VIDEO_DIL_QAPI === "0") { console.log("dil qapısı: söndürülüb (VIDEO_DIL_QAPI=0)"); return 0; }
      if (!varmi(kod)) { console.log(`dil qapısı: «${kod}» dilinin lüğəti yoxdur — yoxlanmır`); return 0; }
      r = videoYoxla(m, { dil: kod });
      const qeyd = r.subheli.filter(x => !SERT.has(x.nov));
      if (r.kecir) console.log(`dil qapısı: keçdi — ${r.soz} söz${qeyd.length ? `; qeyd: ${izah({ subheli: qeyd })}` : ""}`);
      else console.log(`::error::Dil qapısı: video getmir — ${r.sebeb}`);
      return r.kecir ? 0 : 1;
    } else if (mode === "izah" && a) {
      const L = lugat("az");
      for (const w of argv.slice(1).map(lowerAz)) console.log(`${w}: ${(yol(L, w) || ["lüğətdə yoxdur"]).join(" ")}${L.turk.has(w) || L.tr.has(w) ? " — türk siyahısındadır" : ""}`);
      return 0;
    } else { console.error("İşlədilmə: dil-yoxla.cjs yoxla <fayl|-> [mənbə] | video <video.json> | izah <söz …>"); return 2; }
  } catch (e) { console.log(`::error::Dil qapısı: yoxlama alınmadı (${e.message}) — video getmir`); return 3; }
  console.log(JSON.stringify(r, null, 1));
  return r.kecir ? 0 : 1;
}

if (require.main === module) process.exitCode = main();

module.exports = { turkDuzelt, turkEvez, lugat, varmi, ahengDuzelt, ahengle, MECBURI, boyukBasla, duzelir, yol, taniyir, turkdur, oxsar, noqteli, yaziYoxla, metnYoxla, videoYoxla, izah, skelet, sade, menbedeVar, menbeAdlari, adQoru, YAZDIR, MURACIET, muracietCinsi,
  lowerAz, NOV_AD, SERT, OZU, YUMSAQ, YUMSAQ_MAX, KOK, DS, feilTekrari };
