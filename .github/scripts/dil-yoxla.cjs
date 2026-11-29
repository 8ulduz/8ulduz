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
//   ad        cümlə ortasında böyük hərflə yazılmış, lüğətdə və mənbə mətnində olmayan ad.
//   namelum   lüğətdə yoxdur, yuxarıdakıların heç biri deyil.
// Sərt siniflər (turk, herf, dil, qisaltma, yazilis) bir söz də olsa keçmir. Yumşaq siniflərdə (yazi, ad, namelum) ən çox YUMSAQ_MAX
// söz qala bilər: yeni alınma söz və nadir ad lüğətdə olmaya bilər, onlar həftəlik hesabata düşür (dil-lugat.cjs).
// Şübhəli söz varsa mətn Gemini-yə həmin sözlərlə geri qayıdır (video-ssenari.cjs dilDuzelt); yenə keçmirsə video getmir.
// Lüğət faylı oxunmasa qapı bağlıdır: yoxlama alınmadı = keçmədi.
//
// Modul yalnız mətnlə işləyir, videodan xəbərsizdir: saytın öz mətnlərinə (X yazıçısı, dünya tərcüməsi) eyni çağırışla qoşula bilər.
//   node dil-yoxla.cjs yoxla <fayl.txt|-> [mənbə.txt]     — şübhəli sözlər (JSON); çıxış kodu 1 — keçmir, 3 — yoxlama alınmadı
//   node dil-yoxla.cjs video <video.json>                  — videonun başlığı, mətni, oxunan hissələri (iş axınının son qapısı)
"use strict";
const fs = require("fs"), path = require("path");

const KOK = path.resolve(__dirname, "..", "dil");
const SES = path.resolve(__dirname, "..", "ses-server");
const lowerAz = s => String(s).replace(/I/g, "ı").replace(/İ/g, "i").toLowerCase();
const SAIT = "aıoueəiöü", QALIN = "aıou";
const SERT = new Set(["turk", "herf", "dil", "qisaltma", "yazilis"]);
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
  const korpus = new Set([...setirler(path.join(d, "korpus.txt")), ...varsa(path.join(d, "korpus-elave.txt"))].map(lowerAz));
  // turk.txt: «taşkın → daşqın» (əl ilə, qarşılıqla); tr.txt: türk xəbərlərində işlənən, Azərbaycan lüğətində olmayan sözlər.
  const turk = new Map();
  for (const s of setirler(path.join(d, "turk.txt"))) { const [a, b = ""] = s.split(/\s*(?:→|->)\s*/); turk.set(lowerAz(a), b.trim()); }
  const tr = new Set([...setirler(path.join(d, "tr.txt")), ...varsa(path.join(d, "tr-elave.txt"))].map(lowerAz));
  for (const w of varsa(path.join(d, "cixar.txt")).map(lowerAz)) { ad.delete(w); fel.delete(w); korpus.delete(w); }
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
  const L = { kod, ad, fel, korpus, turk, tr, qisaltma, oxunus, yad: { ad: new Map(), fel: new Map() } };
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
function noqteli(L, w) {
  const yer = [];
  for (let i = 0; i < w.length; i++) if (NOQTE[w[i]]) yer.push(i);
  if (!yer.length || yer.length > 12) return "";
  const h = [...w];
  for (let m = 1; m < 1 << yer.length; m++) {
    for (let b = 0; b < yer.length; b++) h[yer[b]] = m >> b & 1 ? NOQTE[w[yer[b]]] : w[yer[b]];
    const n = h.join("");
    if (L.korpus.has(n) || duzelir(L, n, "ad")) return n;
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
function turkdur(L, w, tanindi) {
  if (L.turk.has(w)) return [w, L.turk.get(w)];
  if (tanindi) return null;
  for (let n = w.length - 1; n >= 3; n--) { const k = w.slice(0, n); if (L.turk.has(k) && L.turk.get(k)) return [k, L.turk.get(k)]; }
  return L.tr.has(w) ? [w, ""] : null;
}

// Bir hərf dəyişəndə lüğətdəki söz alınırmı («stadondan» → «stadiondan»). Yalnız uzun sözdə: qısa sözdə təsadüfi oxşarlıq çoxdur.
const ELIFBA = "abcçdeəfgğhxıijkqlmnoöprsştuüvyz";
function oxsar(L, w) {
  if (w.length < 7) return "";
  for (let i = 0; i <= w.length; i++) {
    const a = w.slice(0, i), b = w.slice(i);
    const namized = [];
    if (b) namized.push(a + b.slice(1));                                              // artıq hərf
    if (b.length > 1) namized.push(a + b[1] + b[0] + b.slice(2));                     // yer dəyişmə
    for (const c of ELIFBA) { namized.push(a + c + b); if (b && c !== b[0]) namized.push(a + c + b.slice(1)); }
    for (const n of namized) if (n !== w && (L.korpus.has(n) || duzelir(L, n, "ad"))) return n;
  }
  return "";
}

// --- Mətnin yoxlanması --------------------------------------------------------------------------------------------------------
const ROMAN = /^(?=[IVXL]+$)L?X{0,3}(IX|IV|V?I{0,3})$/;
// Adın skeleti: yazılış fərqini udan müqayisə (Çatalca'da ~ Çatalcada, İstanbul ~ Istanbul, Киев ~ Kiyev).
const KIRIL = { а: "a", б: "b", в: "v", г: "q", д: "d", е: "e", ё: "yo", ж: "j", з: "z", и: "i", й: "y", к: "k", л: "l", м: "m", н: "n", о: "o", п: "p",
  р: "r", с: "s", т: "t", у: "u", ф: "f", х: "x", ц: "ts", ч: "ç", ш: "ş", щ: "ş", ъ: "", ы: "ı", ь: "", э: "e", ю: "yu", я: "ya", і: "i", ї: "i", є: "e", ґ: "q" };
const skelet = s => sade(lowerAz(s).replace(/[а-яёіїєґ]/g, c => KIRIL[c] ?? c)).replace(/[qg]/g, "k").replace(/x/g, "h").replace(/w/g, "v")
  .replace(/y/g, "i").replace(/c/g, "k").replace(/ph/g, "f").replace(/(.)\1/g, "$1").replace(/[^a-z]/g, "");
function menbeAdlari(menbe) {
  const set = new Set();
  for (const m of String(menbe || "").matchAll(/[\p{L}][\p{L}'’-]*/gu)) { const s = skelet(m[0]); if (s.length >= 3) set.add(s); }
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

// Mətnin şübhəli sözləri. Qaytarır: { subheli: [{ soz, nov, teklif, cumle }], soz: söz sayı, kecir: bool, sebeb: "" | izah }.
// opt.menbe — mənbə mətni (adlar üçün); opt.oxunus === false — yalnız yazı yoxlanır (qısaltmanın oxunuşu yox).
function yaziYoxla(text, opt = {}) {
  const L = opt.lugat || lugat(opt.dil || "az", opt);
  const adlar = menbeAdlari(opt.menbe);
  const subheli = [], gorulen = new Set();
  let say = 0, herf = 0, schwa = 0;
  const elave = (soz, nov, teklif, cumle) => {
    const k = `${nov}|${lowerAz(soz)}`;
    if (gorulen.has(k)) return;
    gorulen.add(k);
    subheli.push({ soz, nov, ...(teklif ? { teklif } : {}), cumle: cumle.length > 140 ? cumle.slice(0, 140) + "…" : cumle });
  };
  const t = String(text ?? "").replace(/[’ʼ`]/g, "'").replace(/https?:\/\/\S+/g, " ");
  for (const cumle of t.split(/(?<=[.!?…:;])\s+|\n+/)) {
    for (const m of cumle.matchAll(/[\p{L}\p{N}][\p{L}\p{N}'-]*/gu)) {
      const w = m[0].replace(/[-']+$/g, "");
      if (!w || /^[\d'-]+$/.test(w)) continue;
      say++;
      const ilk = !/\p{L}/u.test(cumle.slice(0, m.index).replace(/[«"“(]/g, ""));
      // Böyük hərfli qısaltma (şəkilçisi və rəqəmi ilə: ABŞ-nin, COP31, DÇ-2026)
      const boyuk = w.match(/^(\p{Lu}{2,8})(?:-?\d+)?(?:-(\p{Ll}+))?$/u);
      if (boyuk) {
        const q = boyuk[1], kicik = lowerAz(q);
        if (ROMAN.test(q) || L.qisaltma.has(q)) continue;
        if (!L.turk.has(kicik) && (q.length > 3 ? taniyir(L, kicik) : L.ad.has(kicik) && !/\d/.test(w) && !boyuk[2])) continue;   // «VİDEO», «BU» — söz
        if (opt.oxunus !== false) elave(q, "qisaltma", "", cumle);
        continue;
      }
      if (/\d/.test(w)) {
        if (opt.oxunus === false) continue;
        // Tək hərf + rəqəm: 5G, 3D, F-16, U-21, G20, A320. Oxunuş lüğətində «G20», «5G» kimi yazılır.
        const tek = w.match(/^(?:\p{Lu}-?\d+|\d+\p{Lu})(?:-\p{Ll}+)?$/u);
        if (tek) { const q = w.replace(/-\p{Ll}+$/u, ""); if (!L.qisaltma.has(q) && !L.qisaltma.has(q.replace(/\d+/, "0"))) elave(q, "yazilis", "", cumle); continue; }
        const qarisiq = w.match(/^(\p{L}{2,})-?\d+(?:-\p{Ll}+)?$/u);                     // Cop31, cop31, Su-57, Covid-19
        if (qarisiq) {
          const q = qarisiq[1], B = q.replace(/i/g, "İ").replace(/ı/g, "I").toUpperCase(), B2 = q.toUpperCase();
          if (L.qisaltma.has(q)) continue;
          const boy = [B, B2].find(x => x !== q && L.qisaltma.has(x));
          if (boy) { elave(w, "yazilis", w.replace(q, boy), cumle); continue; }           // «Cop31» → «COP31»
          if (!taniyir(L, lowerAz(q))) elave(w, "yazilis", "", cumle);
        }
        continue;                                                                         // 21-də, 3-cü, 2026-cı, 15%-lik
      }
      const lw = lowerAz(w);
      for (const c of lw) { herf++; if (c === "ə") schwa++; }
      if (lw.length < 2) continue;
      if (L.oxunus.has(w) || L.qisaltma.has(w)) continue;                                // oxunuş lüğətindəki xarici ad (Google, Reuters)
      const tanindi = taniyir(L, lw);
      const tr = turkdur(L, lw, tanindi);
      if (tr) { elave(w, "turk", tr[1] ? `${tr[0]} → ${tr[1]}` : "", cumle); continue; }
      if (tanindi) continue;
      const boyukdur = /^\p{Lu}/u.test(w);
      if (boyukdur && menbedeVar(adlar, w)) continue;                                    // mənbədəki ad
      const nq = noqteli(L, lw);
      if (nq) { elave(w, "herf", nq, cumle); continue; }
      const ox = oxsar(L, lw);
      if (ox) { elave(w, "yazi", ox, cumle); continue; }
      elave(w, boyukdur && !ilk ? "ad" : "namelum", "", cumle);
    }
  }
  // «ə» Azərbaycan mətnində hərflərin ~9%-idir (arxiv ölçüsü); türkcədə və nöqtəsiz yazıda yoxdur.
  if (herf >= 120 && schwa / herf < 0.03) subheli.unshift({ soz: `ə ${(100 * schwa / herf).toFixed(1)}%`, nov: "dil", cumle: "" });
  const sert = subheli.filter(x => SERT.has(x.nov)), yumsaq = subheli.length - sert.length;
  const max = opt.yumsaqMax ?? YUMSAQ_MAX;
  const kecir = !sert.length && yumsaq <= max;
  return { subheli, soz: say, kecir, sebeb: kecir ? "" : izah({ subheli: sert.length ? sert : subheli }) };
}

// Şübhəli sözlərin bir sətirlik izahı (jurnal və Gemini-yə göstəriş üçün).
const NOV_AD = { turk: "türkcə söz", herf: "hərf səhvi və ya nöqtəsiz yazılış", dil: "mətn Azərbaycan dilində deyil", qisaltma: "oxunuşu bilinməyən qısaltma",
  yazilis: "oxunuşu bilinməyən yazılış", yazi: "yazı səhvi ola bilər", ad: "mənbədə olmayan ad", namelum: "lüğətdə yoxdur" };
const izah = r => r.subheli.slice(0, 12).map(x => `«${x.soz}» — ${NOV_AD[x.nov]}${x.teklif ? ` (${x.teklif})` : ""}`).join("; ")
  + (r.subheli.length > 12 ? `; və daha ${r.subheli.length - 12}` : "");

// Videonun bütün yazıları: başlıq, mətn (diktor / paylaşım mətni), oxunan hissələr, ekran yazıları. Qaytarır: yaziYoxla kimi.
function videoYoxla(m, opt = {}) {
  const menbe = [opt.menbe, m.menbeMetn, m.title].filter(Boolean).join("\n");
  const hisseler = [m.title, m.text, ...(m.oxunan || []), ...(m.yazilar || [])].filter(Boolean).map(String);
  return yaziYoxla([...new Set(hisseler)].join("\n"), { ...opt, menbe });
}

function main(argv = process.argv.slice(2)) {
  const [mode, a, b] = argv;
  const oxu = f => (f === "-" ? fs.readFileSync(0, "utf8") : fs.readFileSync(f, "utf8"));
  let r;
  try {
    if (mode === "yoxla" && a) r = yaziYoxla(oxu(a), { menbe: b ? oxu(b) : "" });
    else if (mode === "video" && a) r = videoYoxla(JSON.parse(oxu(a)));
    else { console.error("İşlədilmə: dil-yoxla.cjs yoxla <fayl|-> [mənbə] | video <video.json>"); return 2; }
  } catch (e) { console.error(`dil: yoxlama alınmadı (${e.message}) — qapı bağlıdır`); return 3; }
  console.log(JSON.stringify(r, null, 1));
  return r.kecir ? 0 : 1;
}

if (require.main === module) process.exitCode = main();

module.exports = { lugat, duzelir, yol, taniyir, turkdur, oxsar, noqteli, yaziYoxla, videoYoxla, izah, skelet, sade, menbedeVar, menbeAdlari, lowerAz, NOV_AD, SERT, YUMSAQ_MAX, KOK };
