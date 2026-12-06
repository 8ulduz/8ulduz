"use strict";
// Rəqəm qapısının ortaq oxunuşu (koordinator, 2026-12-06): tərcümə (video-yazi.cjs tercumeYoxla) və mətn (video-ssenari.cjs checkText)
// «mənbədə olmayan rəqəm»i eyni qaydayla sayır.
//   - Min ayırıcısı: 70,000 = 70 000 = 70.000 = 70, 000 (Whisper/Gemini ayırıcıdan sonra boşluq qoyur; XB-70, 2026-12-06: tərcümədə
//     «70, 000» → «70» və «000» — mənbədə yox sayıldı, video getmədi). Qrup həmişə 3 rəqəmdir, başı 1–3 rəqəm.
//   - Miqyas sözü: 70 min = 70 thousand = 70 bin = 70 тысяч = 70k = 70000; 1,5 milyon = 1.5 million = 1500000; milyard/billion.
//   - Sözlə yazılmış rəqəm (yalnız mənbədə — mənbəni genişləndirir; yoxlanan mətndə «bir» artikldır): seventy thousand, nine,
//     twenty-five, one hundred and five, yetmiş min, doqquz, девять, семьдесят тысяч.
// reqemler(text) — yoxlanan mətnin rəqəmləri; menbeReqem(text) — mənbənin: reqemler + miqyassız xam rəqəm («70 million»-da «70» də) +
// boşluqla ayrılmış qrupun hissələri + sözlə yazılanlar. Qapı yumşalmır: yoxlanan tərəfdə «70 min» 70000-dir, mənbədə yalnız «70»
// varsa yenə rədd.

const qrup = ara => new RegExp(`(?<![\\d.,])\\d{1,3}(?:${ara}\\d{3})+(?!\\d)(?![.,]\\d)`, "g");
const QRUP = qrup("(?:[.,] ?|[ \\u00a0\\u202f])"), QRUP_NOQTE = qrup("[.,]");
const MIQYAS = [
  [/^(?:min|mindən|minə|minlik|bin|binden|thousands?|k|тыс\.?|тысяч[аиу]?)$/i, 1e3],
  [/^(?:milyon(?:dan|a|luq|luk)?|millions?|mln|млн\.?|миллион(?:а|ов)?)$/i, 1e6],
  [/^(?:milyard(?:dan|a|lıq)?|milyar(?:dan|a|lık)?|billions?|mlrd|млрд\.?|миллиард(?:а|ов)?)$/i, 1e9],
];
const miqyas = w => (MIQYAS.find(([re]) => re.test(w)) || [null, 0])[1];
const RQ = /(\d+(?:[.,]\d+)?)(?:[  ]?(\p{L}+\.?))?/gu;
const birles = (s, re = QRUP) => String(s || "").replace(re, m => m.replace(/\D/g, ""));

function oxu(text, xam, re) {
  const out = [];
  for (const m of birles(text, re).matchAll(RQ)) {
    const n = m[1].replace(",", "."), k = m[2] ? miqyas(m[2]) : 0;
    if (!k) { out.push(n); continue; }
    out.push(String(Math.round(Number(n) * k)));
    if (xam) out.push(n);
  }
  return out;
}
const reqemler = text => oxu(text, false);

// Sözlə yazılmış rəqəmlər: dəyər (vahid/onluq/rus yüzlüyü — toplanır), «hundred/yüz» (vurulur), miqyas (min, milyon — qrupu bağlayır).
const SOZ = new Map();
[["zero sıfır ноль", 0], ["one bir один одна одно", 1], ["two iki два две", 2], ["three üç три", 3], ["four dörd dört четыре", 4],
 ["five beş пять", 5], ["six altı шесть", 6], ["seven yeddi yedi семь", 7], ["eight səkkiz sekiz восемь", 8], ["nine doqquz dokuz девять", 9],
 ["ten on десять", 10], ["eleven одиннадцать", 11], ["twelve двенадцать", 12], ["thirteen тринадцать", 13], ["fourteen четырнадцать", 14],
 ["fifteen пятнадцать", 15], ["sixteen шестнадцать", 16], ["seventeen семнадцать", 17], ["eighteen восемнадцать", 18],
 ["nineteen девятнадцать", 19], ["twenty iyirmi yirmi двадцать", 20], ["thirty otuz тридцать", 30], ["forty qırx kırk сорок", 40],
 ["fifty əlli elli пятьдесят", 50], ["sixty altmış шестьдесят", 60], ["seventy yetmiş семьдесят", 70], ["eighty səksən seksen восемьдесят", 80],
 ["ninety doxsan doksan девяносто", 90], ["сто", 100], ["двести", 200], ["триста", 300], ["четыреста", 400], ["пятьсот", 500],
 ["шестьсот", 600], ["семьсот", 700], ["восемьсот", 800], ["девятьсот", 900],
].forEach(([ws, v]) => ws.split(" ").forEach(w => SOZ.set(w, v)));
const YUZ = new Set(["hundred", "yüz"]);
// «on» (az/tr «10») ingiliscə sözönüdür: tək başına sayılmır, yalnız arxasınca rəqəm sözü və ya miqyas gələndə («on iki», «on min»).
const TEK_DEYIL = new Set(["on"]);
const sozMu = w => SOZ.has(w) || YUZ.has(w) || miqyas(w) >= 1e3;

function sozReqem(text) {
  const out = [];
  let cem = 0, cari = 0, var_ = false;
  const bitir = () => { if (var_) out.push(String(cem + cari)); cem = 0; cari = 0; var_ = false; };
  const ts = String(text || "").toLowerCase().split(/[^\p{L}]+/u).filter(Boolean);   // «twenty-five» → twenty, five
  for (const [i, t] of ts.entries()) {
    if (TEK_DEYIL.has(t) && !var_ && !sozMu(ts[i + 1] || "")) { bitir(); continue; }
    const k = miqyas(t);
    if (SOZ.has(t)) { cari += SOZ.get(t); var_ = true; }
    else if (YUZ.has(t)) { cari = (cari || 1) * 100; var_ = true; }
    else if (var_ && k >= 1e3 && t !== "k") { cem += (cari || 1) * k; cari = 0; }
    else if (var_ && t === "and" && sozMu(ts[i + 1] || "")) continue;
    else bitir();
  }
  bitir();
  return out;
}

const menbeReqem = text => [...new Set([...oxu(text, true), ...oxu(text, true, QRUP_NOQTE), ...sozReqem(text)])];

module.exports = { reqemler, menbeReqem, sozReqem, birles };
