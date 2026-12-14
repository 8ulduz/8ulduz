"use strict";
// V2 qaydaları. Rədd yalnız təhlükəsizlik üçündür; qalanı buraxma səbəbidir (növbəti dövrə yenə baxa bilər).
const TEZE_DEQ = 180, AZ_KVOTA_DEQ = 360, SAHIB_TEZE_DEQ = 120, TEKRAR_DEQ = 45, KINO_GUN = 2, KINO_ARA_S = 6 * 3600, KINO_MAX_S = 59, REELS_MAX_S = 90, GUNDE = 10, SECIM_MS = 10000, POLL_MS = 12000;
// İlk görünmədən paylaşım: 1–4 dəqiqə. 4 dəqiqədən köhnə xəbər təzə sayılmır. Gündəlik videoların ən azı 60%-i təzə xəbər olmalıdır.
const TEZE_MIN_SAN = 60, TEZE_MAX_SAN = 4 * 60, TEZE_PAY = 0.6;
// Hər 10 paylaşımın 6-sı Azərbaycan xəbəri. Qeyri-Azərbaycan (hava və sahibin növbəsi istisna) təsdiq gözləyir.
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
const xeberdir = x => Boolean(x) && !x.kino && (x.sahib ? x.m === "xeber" || x.nov === "xeber" : ["xeber", "kanal", "rss", "x", "qaynar", "tg"].includes(x.nov) && x.m !== "hesab" && x.m !== "maraqli");
function baku(now) {
  const d = new Date(now + 4 * 3600e3);
  return { day: d.toISOString().slice(0, 10), min: d.getUTCHours() * 60 + d.getUTCMinutes() };
}
const sozler = s => String(s || "").toLocaleLowerCase("az").replace(/[^\p{L}\p{N}]+/gu, " ").split(" ").filter(w => w.length >= 4);
const EN_SOZ = new Set("just things thing the and with from this that your what when where have been were was are you for about into after before watch official video clip goal goals highlight highlights amazing incredible".split(" "));
function kalkadir(s) {
  const t = String(s || "").toLocaleLowerCase("az");
  if (/(^|[^a-z])just([^a-z]|$)/.test(t) && /(^|[^a-z])things?([^a-z]|$)/.test(t)) return true;
  return /(sadəcə|sadece|yalnız|yalniz)/.test(t) && /(şeyləri|şeylər|seyleri|seyler)/.test(t);
}
function azBasliq(s) {
  const raw = String(s || "").replace(/\s+/g, " ").trim();
  if (raw.length < 8 || kalkadir(raw)) return false;
  const az = /[əğıöüşç]/i.test(raw);
  const w = raw.toLocaleLowerCase("az").replace(/[^\p{L}\p{N}\s]/gu, " ").split(/\s+/).filter(x => x.length >= 2);
  const en = w.filter(x => EN_SOZ.has(x)).length;
  if (!az && en >= 1) return false;
  return az;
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
function eyniMovzu(a, b) {
  if (eyniBasliq(a, b)) return true;
  const stem = w => w.slice(0, 5);
  const A = sozler(a).map(stem), B = new Set(sozler(b).map(stem));
  return A.some(w => w.length >= 5 && B.has(w));
}
// Paylaşım yazısı: yalnız videoya uyğun azərbaycanca. Mənbənin başqa hekayəsi və keçid düşür.
function yazi(x) {
  const title = linksiz(x?.title);
  if (!azBasliq(title)) return "";
  const govde = [x?.tesvir, x?.summary, x?.text].map(linksiz).find(t => t && t !== title && azBasliq(t) && eyniMovzu(title, t)) || "";
  const metn = [title, govde].filter(Boolean).join("\n\n");
  return /https?:\/\/|\bwww\./i.test(metn) ? "" : metn;
}
function hadisə(x) {
  return sozler(`${x?.text || ""} ${x?.title || ""}`).slice(0, 14).sort().join(" ");
}
function eyniBasliq(a, b) {
  const A = sozler(a), B = new Set(sozler(b));
  if (A.length < 3 || B.size < 3) return sozler(a).join(" ") !== "" && sozler(a).join(" ") === sozler(b).join(" ") && sozler(a).length >= 2;
  const o = A.filter(w => B.has(w)).length;
  return o / Math.min(A.length, B.size) >= 0.6;
}
// Xəbər 180 dəqiqədən köhnədirsə getmir. Dərc vaxtı bilinmirsə ilk göründüyü vaxt sayılır və atılmır.
function teze(x, now, goren, articles = []) {
  if (!x || !xeberdir(x)) return "";
  let pub = Date.parse(x.publishedAt || "");
  if (!Number.isFinite(pub)) pub = Number(goren);
  if (!Number.isFinite(pub)) return "";
  for (const a of articles) {
    const at = Date.parse(a?.publishedAt || "");
    if (!Number.isFinite(at) || at >= pub) continue;
    if (eyniBasliq(x.title || x.text, a.title)) pub = at;
  }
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
// Eyni hadisə/başlıq 45 dəq, eyni media hash isə həmişə təkrardır.
function tekrar(x, state, now) {
  const sec = Math.floor(now / 1000);
  if (x?.hash && (state.hash || []).includes(String(x.hash))) return "eyni media hash";
  for (const p of state.posted || []) {
    if (!p) continue;
    if (x?.hash && p.hash && p.hash === x.hash) return "eyni media hash";
    if (sec - Number(p.t) > TEKRAR_DEQ * 60) continue;
    if (x?.id && String(p.id) === String(x.id)) return `eyni video ${Math.round((sec - p.t) / 60)} dəq əvvəl`;
    if (p.hadise && hadisə(x) && p.hadise === hadisə(x)) return `eyni hadisə ${Math.round((sec - p.t) / 60)} dəq ərzində`;
    if (eyniBasliq(x?.title || x?.text, p.title)) return `eyni hadisə ${Math.round((sec - p.t) / 60)} dəq ərzində («${String(p.title).slice(0, 60)}»)`;
  }
  return "";
}
function gunSay(state, now) {
  const day = baku(now).day;
  return (state.posted || []).filter(p => p && p.nov !== "kino" && baku(p.t * 1000).day === day).length;
}
// Gündə təxminən 10, günə yayılmış. Təcili xəbər pəncərəni gözləmir, amma 4 dəqiqədən sıx getmir.
function hecm(state, now, { tecili = false, kino = false, sahib = false } = {}) {
  if (kino) return "";
  const b = baku(now), n = gunSay(state, now);
  if (n >= GUNDE) return `gündəlik hədd (${GUNDE}) dolub`;
  const bu = (state.posted || []).filter(p => p && p.nov !== "kino" && baku(p.t * 1000).day === b.day);
  const son = bu.reduce((m, p) => Math.max(m, Number(p.t) || 0), 0);
  const ara = son ? (now / 1000 - son) / 60 : Infinity;
  const onde = tecili || sahib;
  if (b.min < 8 * 60 || b.min >= 23 * 60) return onde && ara >= 4 ? "" : "gecə — yalnız təzə xəbər və sahibin videosu";
  if (onde && ara >= 4) return "";
  const gozlenen = (Math.min(15 * 60, Math.max(0, b.min - 8 * 60)) / (15 * 60)) * GUNDE;
  if (n + 0.5 < gozlenen && ara >= 8) return "";
  if (ara >= 90) return "";
  return `pay yayılır: sonuncu ${Math.round(ara)} dəq əvvəl, bu gün ${n}/${GUNDE}`;
}
function kinoYeri(state, now) {
  const day = baku(now).day;
  const bu = (state.kino || []).filter(k => baku(k.t * 1000).day === day).sort((a, b) => b.t - a.t);
  if (bu.length >= KINO_GUN) return `kino: bu gün ${bu.length} klip var (hədd ${KINO_GUN})`;
  if (bu[0] && now / 1000 - bu[0].t < KINO_ARA_S) return `kino: sonuncu ${Math.round((now / 1000 - bu[0].t) / 60)} dəq əvvəl (ara 6 saat)`;
  return "";
}
function kinoBasliq(film) {
  const s = String(film || "").replace(/\s+/g, " ").trim().replace(/^["'«„]+|["'»“]+$/g, "").trim();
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
const redmi = red => REDLER.has(red);
// Sıra: sahib → təcili → təzə Azərbaycan → dünya/X/Telegram/Instagram → qalan. Kvota və kino həddi yalnız sıranı dəyişir.
const PILLE = ["sahib", "tecili", "az", "hava", "dunya", "genis"];
const azMenbe = x => Boolean(x?.az) || x?.nov === "tg" || x?.nov === "rss" || (x?.nov === "ig" && x?.m !== "hesab");
const herf = s => String(s || "").toLocaleLowerCase("az").replace(/ə/g, "e").replace(/ı/g, "i").replace(/ö/g, "o").replace(/ü/g, "u").replace(/ğ/g, "g").replace(/ş/g, "s").replace(/ç/g, "c");
const AZ_YER = "baki gence semkir sumqayit naxcivan sirvan mingecevir lenkeran quba seki samaxi agdam xankendi susa yevlax berde zaqatala qax sabirabad salyan masalli astara imisli kurdemir goycay agsu ismayilli qusar xacmaz siyezen qobustan xezer qebele oguz balaken tovuz qazax agstafa goranboy terter agcabedi beyleqan fizuli cebrail zengilan qubadli lacin kelbecer neftcala bilasuvar saatli hacigabul azerbaycan azerbaycanli eliyev eliyeva".split(" ");
const XARICI_YER = "praqa prague miami mayami israil israel alman germaniya pasinyan pashinyan turkiye istanbul ankara moskva moscow paris london tehran tbilisi erevan yerevan kiyev kyiv berlin madrid pekin tokyo tokiyo afina roma varshava".split(" ");
const sozVar = (t, w) => new RegExp(`(^|[^a-z])${w}`).test(t);
// true: hadisə Azərbaycandadır və ya azərbaycanlını birbaşa tutur. false: xarici hadisə (Azərbaycan kanalı paylaşsa da). null: bəlli deyil.
function azHadise(x) {
  const t = herf(`${x?.title || ""} ${x?.text || ""}`);
  const az = AZ_YER.some(w => sozVar(t, w));
  const xar = XARICI_YER.some(w => sozVar(t, w));
  if (az && !xar) return true;
  if (xar && !az) return false;
  if (/azerbaycan/.test(t)) return true;
  return null;
}
const havadir = x => x?.m === "hava" || x?.nov === "hava" || x?.tur === "hava";
function havaKohne(x, now) {
  if (!havadir(x)) return "";
  const t = Date.parse(x?.publishedAt || "");
  if (!Number.isFinite(t)) return "";
  if (baku(t).day < baku(now).day) return "hava köhnə gündür";
  return "";
}
// Azərbaycan xəbəri, hava və sahibin öz növbəsi təsdiqsiz gedir. Qalanı sahibin Təsdiqini gözləyir.
function avtomatik(x) {
  if (x?.sahib) return true;
  if (havadir(x)) return true;
  if (x?._az === false) return false;
  if (x?._az === true || x?.az === true) return true;
  return azHadise(x) === true;
}
// Azərbaycan xəbəri yalnız hadisənin özüdür. Kanalın azərbaycanlı olması xarici süjeti Azərbaycan xəbəri etmir.
function azSayilir(x) {
  if (!x || x.sahib) return false;
  if (azHadise(x) === false || x?._az === false) return false;
  return azHadise(x) === true || x?._az === true;
}
function tesdiqSan(x) {
  if (x?.kino || x?.m === "maraqli" || x?.nov === "maraqli" || x?.tur === "kino" || x?.tur === "maraqli") return TESDIQ_UZUN_SAN;
  return TESDIQ_XEBER_SAN;
}
function azPay(state) {
  const son = (state?.posted || []).slice(-AZ_ONLUQ);
  const az = son.filter(p => p && p.az === true).length;
  return { n: son.length, az, lazim: az < AZ_SAY };
}
function pilleOf(x) {
  if (x?.sahib) return "sahib";
  if (x?._tecili && azHadise(x) === true) return "tecili";
  if (havadir(x)) return "hava";
  if (azHadise(x) === true && xeberdir(x)) return "az";
  if (xeberdir(x) || ["x", "tg", "ig"].includes(x?.nov)) return "dunya";
  return "genis";
}
function tezePenceresinde(yasMs) { const s = Number(yasMs) / 1000; return s >= 0 && s <= TEZE_MAX_SAN; }
function ilkVaxt(x, now, goren, articles = []) {
  let pub = Date.parse(x?.publishedAt || "");
  if (!Number.isFinite(pub)) pub = Number(goren);
  if (!Number.isFinite(pub)) return now;
  for (const a of articles) {
    const at = Date.parse(a?.publishedAt || "");
    if (!Number.isFinite(at) || at >= pub) continue;
    if (eyniBasliq(x?.title || x?.text, a.title)) pub = at;
  }
  return pub;
}
function pencereKenar(x, now, goren, articles) {
  if (!xeberdir(x)) return "";
  const yas = now - ilkVaxt(x, now, goren, articles);
  if (tezePenceresinde(yas)) return "";
  return `təzə pəncərədən kənar: ${Math.round(yas / 1000)} s (hədd ${TEZE_MAX_SAN} s)`;
}
function secimHovuzu(list, now, rss = [], state = null) {
  const yas = x => now - ilkVaxt(x, now, x._ilk, rss);
  const sirali = [...list].sort((a, b) => ilkVaxt(a, now, a._ilk, rss) - ilkVaxt(b, now, b._ilk, rss));
  const eyni = [];
  for (const x of sirali) {
    if (eyni.some(y => eyniBasliq(x.title || x.text, y.title || y.text))) continue;
    eyni.push(x);
  }
  const sahib = eyni.filter(x => x.sahib).sort((a, b) => ilkVaxt(b, now, b._ilk, rss) - ilkVaxt(a, now, a._ilk, rss));
  const xeber = eyni.filter(xeberdir);
  const teze = xeber.filter(x => tezePenceresinde(yas(x)));
  const tezeAz = teze.filter(x => !x.sahib && azSayilir(x));
  const pay = state ? azPay(state) : { lazim: true };
  if (tezeAz.length && pay.lazim) return { list: tezeAz, ehtiyat: false, tezeAz: tezeAz.length, kvotaAz: 0 };
  const videoYas = x => { const t = Date.parse(x.publishedAt || ""); return Number.isFinite(t) ? now - t : yas(x); };
  // Gəliş vaxtı (gelib) nə vaxt növbəyə düşdüyüdür. Mənbənin köhnə vaxtı təzə tapşırığı saxlamır.
  const sahibYas = x => { const g = Date.parse(x.gelib || ""); return Number.isFinite(g) ? now - g : videoYas(x); };
  const tezeSahib = sahib.filter(x => { const d = sahibYas(x); return d >= -60e3 && d <= SAHIB_TEZE_DEQ * 60e3; });
  if (tezeSahib.length) return { list: tezeSahib, ehtiyat: false, tezeAz: tezeAz.length, kvotaAz: 0 };
  // Son 10-da 6 Azərbaycan xəbəri yoxdursa, 4 dəqiqəlik kadr olmasa belə son 6 saatın Azərbaycan xəbəri köhnə sahib növbəsindən əvvəl gedir.
  if (pay.lazim) {
    const az = xeber.filter(x => !x.sahib && azSayilir(x)).sort((a, b) => videoYas(a) - videoYas(b));
    if (az.length) return { list: az.slice(0, 8), ehtiyat: true, tezeAz: tezeAz.length, kvotaAz: az.length };
  }
  if (sahib.length) return { list: sahib, ehtiyat: false, tezeAz: tezeAz.length, kvotaAz: 0 };
  if (tezeAz.length) return { list: tezeAz, ehtiyat: false, tezeAz: tezeAz.length, kvotaAz: 0 };
  if (teze.length) return { list: teze, ehtiyat: false };
  const enTeze = [...xeber].sort((a, b) => yas(a) - yas(b))[0];
  if (enTeze) return { list: [enTeze], ehtiyat: true };
  return { list: eyni.slice(0, 1), ehtiyat: eyni.length > 0 };
}
function siraQur(list, state, now) {
  const pay = azPay(state);
  let hovuz = list;
  if (pay.lazim) {
    const on = list.filter(x => !x.sahib && (havadir(x) || azSayilir(x)));
    if (on.length) hovuz = on;
  } else {
    const on = list.filter(x => x.sahib || havadir(x));
    if (on.length) hovuz = on;
  }
  const ceza = x => (hecm(state, now, { tecili: x._tecili, sahib: Boolean(x.sahib), kino: Boolean(x.kino) }) ? 1 : 0) + (x.kino && kinoYeri(state, now) ? 1 : 0);
  const vaxt = x => { const t = Date.parse(x.publishedAt || ""); return Number.isFinite(t) ? t : Number(x._ilk) || 0; };
  return [...hovuz].sort((a, b) => PILLE.indexOf(a._pille || pilleOf(a)) - PILLE.indexOf(b._pille || pilleOf(b)) || ceza(a) - ceza(b) || vaxt(a) - vaxt(b));
}
module.exports = {
  TEZE_DEQ, AZ_KVOTA_DEQ, SAHIB_TEZE_DEQ, TEZE_MIN_SAN, TEZE_MAX_SAN, TEZE_PAY, AZ_ONLUQ, AZ_SAY, TESDIQ_XEBER_SAN, TESDIQ_UZUN_SAN, TEKRAR_DEQ, KINO_GUN, KINO_ARA_S, KINO_MAX_S, REELS_MAX_S, GUNDE, SECIM_MS, POLL_MS, ISTISNA, REDLER, PILLE,
  xeberdir, baku, eyniBasliq, eyniMovzu, azBasliq, linksiz, yazi, kalkadir, hadisə, teze, tezePenceresinde, ilkVaxt, pencereKenar, secimHovuzu, tecilidir, tekrar, gunSay, hecm, kinoYeri, kinoBasliq, siyasiMetn, sahibMesaji, redmi,
  azMenbe, azHadise, azSayilir, siyasiHucum, havadir, havaKohne, avtomatik, tesdiqSan, azPay, pilleOf, siraQur,
};
