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
// Sərt siniflər (turk, herf, dil, qisaltma, yazilis) bir söz də olsa keçmir. Yumşaq siniflərdə (yazi, namelum) ən çox YUMSAQ_MAX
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
const SERT = new Set(["turk", "herf", "dil", "qisaltma", "yazilis"]), YUMSAQ = new Set(["yazi", "namelum"]);
const YUMSAQ_MAX = 2;
const sonSait = w => { for (let i = w.length - 1; i >= 0; i--) if (SAIT.includes(w[i])) return w[i]; return ""; };
const ilkSait = s => { for (const c of s) if (SAIT.includes(c)) return c; return ""; };
// Nöqtəsiz yazılış: ə ı ö ü ş ç ğ → e i o u s c g (türk klaviaturası və ya ASCII).
const sade = s => s.replace(/ə/g, "e").replace(/ı/g, "i").replace(/ö/g, "o").replace(/ü/g, "u").replace(/ş/g, "s").replace(/ç/g, "c").replace(/ğ/g, "g")
  .normalize("NFD").replace(/[̀-ͯ]/g, "");

// --- Şəkilçilər --------------------------------------------------------------------------------------------------------------
// A — a/ə, I — ı/i/u/ü, Q — q (qalın saitdən sonra) / k (incə saitdən sonra): mAQ → maq, mək. Sondakı «+» — şəkilçi saitlə bitən
// kökdən sonra gəlir (ata+sı), «-» — samitlə bitəndən sonra (ev+i). Ahəng: şəkilçinin ilk saiti kökün son saiti ilə eyni sıradan
// olmalıdır (qalın/incə). Sıra Azərbaycan dilinin qaydasıdır: kök → düzəltmə → cəm → mənsubiyyət → hal → ədat → xəbərlik → şəxs
// («ev+lər+imiz+də+dir»); sıranı pozan düzülüş («xak+a+sı+ya») söz sayılmır. Türk şəkilçiləri (-yor, -ecek, -ler, -mek, -den) yoxdur.
const ac = s => {
  let out = [""];
  for (const c of s) out = c === "A" ? out.flatMap(x => [x + "a", x + "ə"]) : c === "I" ? out.flatMap(x => [x + "ı", x + "i", x + "u", x + "ü"]) : out.map(x => x + c);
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
  ...siyahi("Ir- yIr+ dI Ib- yIb+ sA mIr mAdAn ArAQ- yArAQ+ ArkAn- yArkAn+ sIn In- yIn+ AQ- yAQ+ Im- yIm+ IncA- yIncA+ AlI- yAlI+ dIQcA A- yA+").map(e => ({ ...e, xeber: true })),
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
  return QALIN.includes(v) === QALIN.includes(k);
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
  if ((e.sert === "V" && !saitle) || (e.sert === "C" && saitle) || (e.sert === "D" && !/(?:d[ıiuü]|s[aə])$/.test(b))) return [];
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
function adYol(L, w, hedd = 8, ki = 1, duz = 2, fel = true) {
  const acar = `${w}|${hedd}|${ki}|${duz}|${fel}`;
  if (L.yad.ad.has(acar)) return L.yad.ad.get(acar);
  let r = null;
  // Arxiv sözü kök kimi yalnız 3 hərfdən uzundursa işlənir («pa», «ko» kimi qırıntılardan söz düzəlməsin).
  if (L.ad.has(w) || (L.korpus.has(w) && (hedd === 8 || w.length > 2))) r = [`${w}(${L.ad.has(w) ? "ad" : "arxiv"})`];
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
  if (L.korpus.has(w) || duzelir(L, w, "ad")) return true;
  if (w.includes("-")) return w.split("-").every(p => p.length < 2 || /^\d+$/.test(p) || L.korpus.has(p) || duzelir(L, p, "ad"));
  if (w.includes("'")) return taniyir(L, w.replace(/'.*/, ""));
  // «-arası» mürəkkəb sözləri: qadınlararası, ölkələrarası, şəhərlərarası.
  if (w.length > 8 && w.endsWith("arası")) return duzelir(L, w.slice(0, -5), "ad");
  return false;
}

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

// Mətnin şübhəli sözləri: [{ soz, nov, teklif, cumle }] və sayğac { soz, herf, schwa }.
//   opt.menbe   mənbə mətni: oradakı ad şübhəli sayılmır.
//   opt.oxunus  false — yalnız yazı yoxlanır (başlıq oxunmur: qısaltmanın oxunuşu yoxlanmır).
//   opt.son     true — son qapı (mənbə əldə yoxdur): böyük hərflə başlayan naməlum söz ad sayılır, seçimdə mənbə ilə yoxlanıb.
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
  // Hərfi tərcümə (kalka.txt): ifadə söz başlanğıcında axtarılır.
  const kicik = ` ${lowerAz(t).replace(/[^\p{L}\p{N}-]+/gu, " ")} `;
  for (const [k, v] of L.kalka) if (kicik.includes(` ${k}`)) elave(k, "kalka", `${k}… → ${v}…`, "");
  for (const cumle of t.split(/(?<=[.!?…:;])\s+|\n+/)) {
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
      if (L.oxunus.has(w) || L.qisaltma.has(w)) continue;                                // oxunuş lüğətindəki xarici ad (Google, Reuters)
      const tanindi = taniyir(L, lw);
      const boyukdur = /^\p{Lu}/u.test(w);
      // Mənbədəki ad: cümlə ortasında böyük hərflə; və ya cümlə başında ad-soyad kimi («Enzo Maresca») — türk siyahısındakı söz istisna.
      const menbede = boyukdur && (menbedeVar(adlar, w) || (!tanindi && adlar.bas.size > 0 && !turkdur(L, lw, false, false) && menbedeVar(adlar.bas, w)));
      const addir = boyukdur && (!ilk || opt.son || menbede);                            // cümlə ortasında böyük hərf və ya mənbədəki ad
      const tr = turkdur(L, lw, tanindi, addir);
      if (tr) { elave(w, "turk", tr[1] ? `${tr[0]} → ${tr[1]}` : "", cumle); continue; }
      if (tanindi) continue;
      if (menbede) { if (XARICI.test(w)) elave(w, "xarici", "", cumle); continue; }      // mənbədəki ad
      // Nöqtəsiz yazılış. Qısa adda yalnız arxivdəki məlum ada görə («Istanbul» → «İstanbul»): «Karcı» soyadı «karçı» sözü deyil.
      // Uzun söz lüğətdən də düzələ bilər («Prokurorlugunun» → «Prokurorluğunun»).
      const nq = noqteli(L, lw, addir && lw.length < 9);
      if (nq) { elave(w, "herf", boyukdur ? nq[0].replace("i", "İ").toUpperCase() + nq.slice(1) : nq, cumle); continue; }
      if (addir) { elave(w, XARICI.test(w) ? "xarici" : "ad", "", cumle); continue; }
      if (menbedeSoz(lw)) continue;                                                      // azərbaycanca mənbənin öz sözü
      const ox = oxsar(L, lw);
      if (ox) { elave(w, "yazi", ox, cumle); continue; }
      elave(w, "namelum", "", cumle);
    }
  }
  return { subheli, say };
}

// Hökm: sərt sinifdən söz varsa və ya yumşaq sinifdən (yazi, namelum) YUMSAQ_MAX-dan çoxdursa keçmir. «ad» və «xarici» yalnız qeyddir.
// «ə» Azərbaycan mətnində hərflərin ~9%-idir (xəbər arxivi); türkcədə və nöqtəsiz yazıda yoxdur — pay SCHWA_MIN-dən azdırsa «dil».
// Ölçü: 7 günün türkcə və nöqtəsiz videoları 0,6–1,7%; Azərbaycan saytlarının ad və rəqəmlə dolu xəbərləri 2,1%-dən aşağı düşmür.
const SCHWA_MIN = 0.02;
function hokm(subheli, say, opt = {}) {
  const hamisi = [...subheli];
  if (say.herf >= 120 && say.schwa / say.herf < SCHWA_MIN) hamisi.unshift({ soz: `ə ${(100 * say.schwa / say.herf).toFixed(1)}%`, nov: "dil", cumle: "" });
  const sert = hamisi.filter(x => SERT.has(x.nov)), yumsaq = hamisi.filter(x => YUMSAQ.has(x.nov));
  // Yumşaq siniflər kökə görə sayılır (ilk 4 hərf): «qutab», «qutabı», «qutabın» bir naməlum sözdür.
  const kokSay = new Set(yumsaq.map(x => lowerAz(x.soz).slice(0, 4))).size;
  const kecir = !sert.length && kokSay <= (opt.yumsaqMax ?? YUMSAQ_MAX);
  return { subheli: hamisi, soz: say.soz, kecir, sebeb: kecir ? "" : izah({ subheli: sert.length ? sert : yumsaq }),
    // Gemini-yə bir dəfə qaytarmağa dəyərmi: keçsə də yazı səhvinə oxşayan, naməlum və ya xarici yazılışlı söz var.
    duzelt: !kecir || yumsaq.length > 0 || hamisi.some(x => x.nov === "xarici" || x.nov === "kalka") };
}
function yaziYoxla(text, opt = {}) {
  const r = sozleriYoxla(text, opt);
  return hokm(r.subheli, r.say, opt);
}
// Başlıq və mətn birlikdə (videonun yazısı): başlıq ekranda yazılır, oxunmur — oxunuşu yoxlanmır; mətn həm yazılır, həm oxunur.
function metnYoxla({ basliq = "", metn = "", menbe = "" }, opt = {}) {
  const b = sozleriYoxla(basliq, { ...opt, menbe, oxunus: false }), m = sozleriYoxla(metn, { ...opt, menbe });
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
// evvel, sonra: { sahə: mətn } (eyni sahələr); opt.subheli — düzəlişə göndərilən şübhəli sözlər; opt.menbe — mənbə mətni.
// → { ...sahələr, qaytarildi: [[yeni, əvvəlki]], yeni: [söz] }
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
  const out = {}, qaytarildi = [], yeni = [];
  for (const k of saheler) {
    let s = String(sonra[k] ?? "");
    const A = [...String(evvel[k] ?? "").matchAll(SOZ_RE)], B = [...s.matchAll(SOZ_RE)];
    const geri = [];
    for (const h of ferq(A.map(m => m[0]), B.map(m => m[0]))) {
      if (butov) continue;
      // Yenidən yazılması istənən söz: söz sayı dəyişibsə bütün hissə onundur («CGT» → üç söz); dəyişməyibsə yalnız öz cütü —
      // yanındakı ad («dere Enzo» → «dərə Enso») yenə yoxlanır.
      const cut = h.a.length === h.b.length, ist = h.a.map(i => istenib(A[i][0]));
      if (!cut && ist.some(Boolean)) continue;
      h.b.forEach((j, n) => {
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
  return { ...out, qaytarildi, yeni: [...new Set(yeni)] };
}

// Şübhəli sözlərin bir sətirlik izahı (jurnal və Gemini-yə göstəriş üçün).
const NOV_AD = { turk: "türkcə söz", herf: "hərf səhvi və ya nöqtəsiz yazılış", dil: "mətn Azərbaycan dilində deyil", qisaltma: "oxunuşu bilinməyən qısaltma",
  yazilis: "oxunuşu bilinməyən yazılış", yazi: "yazı səhvi ola bilər", ad: "lüğətdə və mənbədə olmayan ad", xarici: "xarici yazılışlı ad", namelum: "lüğətdə yoxdur", kalka: "hərfi tərcümə (kalka)" };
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
  return metnYoxla({ basliq: [m.title, m.qisa].filter(Boolean).join("\n"), metn, menbe: opt.menbe || "" }, { son: true, ...opt });
}

function main(argv = process.argv.slice(2)) {
  const [mode, a, b] = argv;
  const oxu = f => (f === "-" ? fs.readFileSync(0, "utf8") : fs.readFileSync(f, "utf8"));
  let r;
  try {
    if (mode === "yoxla" && a) r = yaziYoxla(oxu(a), { menbe: b ? oxu(b) : "" });
    else if (mode === "video" && a) {
      const m = JSON.parse(oxu(a)), kod = String(m.lang || "az");
      if (b) { try { const q = JSON.parse(oxu(b)).qisa; if (q && !m.qisa) m.qisa = String(q); } catch {} }   // xeber.json: qısa başlıq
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

module.exports = { lugat, varmi, MECBURI, boyukBasla, duzelir, yol, taniyir, turkdur, oxsar, noqteli, yaziYoxla, metnYoxla, videoYoxla, izah, skelet, sade, menbedeVar, menbeAdlari, adQoru, YAZDIR,
  lowerAz, NOV_AD, SERT, YUMSAQ, YUMSAQ_MAX, KOK };
