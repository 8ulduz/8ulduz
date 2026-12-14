"use strict";
// V2 qaydaları. Rədd yalnız təhlükəsizlik üçündür; qalanı buraxma səbəbidir (növbəti dövrə yenə baxa bilər).
const TEZE_DEQ = 180, AZ_KVOTA_DEQ = 4, SAHIB_TEZE_DEQ = 120, TEKRAR_DEQ = 45, KINO_GUN = 2, KINO_ARA_S = 6 * 3600, KINO_MAX_S = 59, REELS_MAX_S = 90, GUNDE = 10, SECIM_MS = 10000, POLL_MS = 12000;
// İlk görünmədən paylaşım: 1–4 dəqiqə. 4 dəqiqədən köhnə xəbər təzə sayılmır. Gündəlik videoların ən azı 60%-i təzə xəbər olmalıdır.
const TEZE_MIN_SAN = 60, TEZE_MAX_SAN = 4 * 60, TEZE_PAY = 0.6;
// Redaksiya onluğunda 6 təzə yerli xəbər və 4 təsdiq. Sahibin birbaşa göndərişi ayrıdır.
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
  if (x?.sahib && !x.text && x.title === "Sahibin göndərdiyi video") return "";
  return sozler(`${x?.text || ""} ${x?.title || ""}`).slice(0, 14).sort().join(" ");
}
// Mövzunun oxşarlığı dərcin sübutu deyil. Tam, fərqləndirici başlığı ayrıca sətirlə tutuşdur.
function deqiqBasliq(a,b) {
  const norm = t => linksiz(t).normalize("NFC").toLocaleLowerCase("az").replace(/[^\p{L}\p{N}]+/gu," ").trim();
  const ad = norm(a);
  if (ad.length < 22 || new Set(ad.split(" ")).size < 4 || ad === "sahibin göndərdiyi video") return false;
  return String(b || "").split(/\r?\n/).some(line => norm(line) === ad);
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
// Eyni hadisə/başlıq 45 dəq, eyni media hash isə həmişə təkrardır.
function tekrar(x, state, now) {
  const sec = Math.floor(now / 1000);
  const kec = p => x?.sahib && x._yeniden && kohneRezerv(p,x,x._yeniden);
  if (x?.hash && (state.hash || []).includes(String(x.hash)) &&
      !state.posted?.some(p => kec(p) && p.hash === x.hash)) return "eyni media hash";
  for (const p of state.posted || []) {
    if (!p || kec(p)) continue;
    if (x?.hash && p.hash && p.hash === x.hash) return "eyni media hash";
    if (x?.nitqIzi && p.nitqIzi && MV.eyniNitq(x.nitqIzi,p.nitqIzi)) return "eyni danışıq hissəsi";
    if (x?.goruntuIzi && p.goruntuIzi && require("./goruntu-izi.cjs").eyni(x.goruntuIzi,p.goruntuIzi)) return "eyni video kadrları";
    if (sec - Number(p.t) > TEKRAR_DEQ * 60) continue;
    if (x?.id && String(p.id) === String(x.id)) return `eyni video ${Math.round((sec - p.t) / 60)} dəq əvvəl`;
    if (p.hadise && hadisə(x) && p.hadise === hadisə(x)) return `eyni hadisə ${Math.round((sec - p.t) / 60)} dəq ərzində`;
    if ((x?.sahib ? deqiqBasliq : eyniBasliq)(x?.title || x?.text, p.title)) return `eyni hadisə ${Math.round((sec - p.t) / 60)} dəq ərzində («${String(p.title).slice(0, 60)}»)`;
  }
  return x ? MV.limit(x,state,now) : "";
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
  if (state.posted?.some(p => p.kino && p.proses && now/1000 - p.t < 900)) return "kino göndərilir";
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
const MV = require("./movzu.cjs");
const PILLE = ["sahib", "tecili", "az", "hava", "dunya", "genis"];
const azMenbe = x => Boolean(x?.az) || x?.nov === "tg" || x?.nov === "rss" || (x?.nov === "ig" && x?.m !== "hesab");
const herf = s => String(s || "").toLocaleLowerCase("az").replace(/ə/g, "e").replace(/ı/g, "i").replace(/ö/g, "o").replace(/ü/g, "u").replace(/ğ/g, "g").replace(/ş/g, "s").replace(/ç/g, "c");
const AZ_YER = "baki gence semkir sumqayit naxcivan sirvan mingecevir lenkeran quba samaxi agdam xankendi susa yevlax berde zaqatala qax sabirabad salyan masalli astara imisli kurdemir goycay agsu ismayilli qusar xacmaz siyezen qobustan xezer qebele oguz balaken tovuz qazax agstafa goranboy terter agcabedi beyleqan fizuli cebrail zengilan qubadli lacin kelbecer neftcala bilasuvar saatli hacigabul azerbaycan azerbaycanli qarabag masazir absheron abseron yasamal suraxani zabrat bilgeh pirallahi xirdalan sabuncu goygol goytepe agdere xocali xocavend zerdab samux gedebey xizi lerik yardimli sabran".split(" ");
const XARICI_YER = "praqa prague miami mayami israil israel alman germaniya pasinyan pashinyan turkiye istanbul ankara moskva moscow paris london tehran tbilisi erevan yerevan kiyev kyiv berlin madrid pekin tokyo tokiyo afina roma varshava".split(" ");
const sozVar = (t, w) => new RegExp(`(^|[^a-z])${w}`).test(t);
// true: hadisə Azərbaycandadır və ya azərbaycanlını birbaşa tutur. false: xarici hadisə (Azərbaycan kanalı paylaşsa da). null: bəlli deyil.
function azHadise(x) {
  const t = herf(`${x?.title || ""} ${x?.text || ""}`);
  const yer = String(x?.title || "")+" "+String(x?.text || "");
  const az = AZ_YER.some(w => sozVar(t, w)) || MV.lider(x) ||
    /(?:^|[^\p{L}])(?:Şəki(?:də|nin|dən|yə|ni|li)?|Kür çay[ı\p{L}]*|Şərqi Zəngəzur\p{L}*|Binə qəsəbə\p{L}*|Daşkəsən\p{L}*)(?!\p{L})/iu.test(yer);
  const xar = XARICI_YER.some(w => sozVar(t, w));
  if (MV.lider(x) || az && !xar) return true;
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
// Hava da yalnız Azərbaycan xəbəri kimi və eyni vaxt pəncərəsində avtomatik gedir.
function avtomatik(x) {
  return Boolean(x?.sahib || (x?.kino && x?.dil === 'az' && x?.film) || azSayilir(x));
}
function azSayilir(x) {
  if (!x || x.sahib || x.kino || x._az === false || x.m === "kino" || x.m === "tamaşa" || x.m === "maraqli") return false;
  if (havadir(x)) return true;
  if (!xeberdir(x) && x.nov !== "ig") return false;
  return azHadise(x) !== false && (x._az === true || azHadise(x) === true);
}
function bolgu(state, now) {
  const gun = baku(now).day;
  const s = (state.posted || []).filter(p => p && (p.nets?.length || (p.proses && now/1000 - p.t < 900)) && ["az","diger"].includes(p.pay) && baku(p.t * 1000).day === gun);
  const blok = s.slice(s.length - s.length % AZ_ONLUQ);
  const az = blok.filter(p => p.pay === "az").length, tesdiq = blok.length - az;
  return { az, tesdiq, xeberYer: az < AZ_SAY, tesdiqYer: tesdiq < AZ_ONLUQ - AZ_SAY };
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
  const sahib = list.filter(x => x.sahib).sort((a,b) => Number(!!b.tecili) - Number(!!a.tecili) ||
    (Date.parse(a.gelib) || now) - (Date.parse(b.gelib) || now));
  const tezeAz = list.filter(x => azSayilir(x) && Number.isFinite(Date.parse(x.publishedAt)) && tezePenceresinde(yas(x))).sort((a,b) => yas(a) - yas(b));
  const sec = (list, ehtiyat = false) => ({ list, ehtiyat, tezeAz: tezeAz.length, kvotaAz: 0 });
  if (sahib.length) return sec(sahib);
  if (tezeAz.length && bolgu(state || {}, now).xeberYer) return sec(tezeAz);
  return sec(list.filter(x => !avtomatik(x)), true);
}
function siraQur(list, state, now) {
  if (list.some(x => x.sahib)) return list.filter(x => x.sahib);
  const hovuz = list;
  const ceza = x => (hecm(state, now, { tecili: x._tecili, sahib: Boolean(x.sahib), kino: Boolean(x.kino) }) ? 1 : 0) + (x.kino && kinoYeri(state, now) ? 1 : 0);
  const vaxt = x => { const t = Date.parse(x.publishedAt || ""); return Number.isFinite(t) ? t : Number(x._ilk) || 0; };
  return [...hovuz].sort((a, b) => PILLE.indexOf(a._pille || pilleOf(a)) - PILLE.indexOf(b._pille || pilleOf(b)) || ceza(a) - ceza(b) || vaxt(b) - vaxt(a));
}
module.exports = {
  TEZE_DEQ, AZ_KVOTA_DEQ, SAHIB_TEZE_DEQ, TEZE_MIN_SAN, TEZE_MAX_SAN, TEZE_PAY, AZ_ONLUQ, AZ_SAY, TESDIQ_XEBER_SAN, TESDIQ_UZUN_SAN, TEKRAR_DEQ, KINO_GUN, KINO_ARA_S, KINO_MAX_S, REELS_MAX_S, GUNDE, SECIM_MS, POLL_MS, ISTISNA, REDLER, PILLE,
  yeniden, xeberdir, baku, deqiqBasliq, eyniBasliq, eyniMovzu, azBasliq, linksiz, yazi, kalkadir, hadisə, teze, tezePenceresinde, ilkVaxt, pencereKenar, secimHovuzu, tecilidir, tekrar, gunSay, hecm, kinoYeri, kinoBasliq, siyasiMetn, sahibMesaji, redmi,
  bolgu, azMenbe, azHadise, azSayilir, siyasiHucum, havadir, havaKohne, avtomatik, tesdiqSan, azPay, pilleOf, siraQur,
};
