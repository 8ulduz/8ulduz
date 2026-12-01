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
const VEFAT = /vəfat|dünyasını dəyiş|həyatını itir|dəfn olun|son mənzil/iu;
const FELAKET = /zəlzələ|təbii fəlakət|vulkan|tsunami|sunami|tornado|torpaq sürüşmə|daşqın|(?<!\p{L})sel(?:lər|ə|in|i)?(?!\p{L})/iu;
// Hadisə deyil: proqnoz, anons (gələcək zaman), ildönümü, köhnə hadisənin «sirri», sual başlıq, «adları», «vəziyyəti açıqlanıb».
const DEYIL = /il (?:ötür|keçir|sonra|əvvəl)|ildönüm|xatirə|anım|keçiriləcək|olacaq|gözlənilir|yağacaq|çəkəcək|qarşılaşacaq|bu gün|sabahın|proqnoz|qasırğası|vəziyyəti (?:açıqlan|məlum)|ad(?:ı|ları?)(?:\s|$|\s*-)|açıqlama|anası|atası|danışdı|yenilən|təfərrüat|\?\s*$/iu;
// İdman: yalnız nəticə.
const NETICE = /qələbə|qalib|məğlub|heç-heçə|qazan|medal|çempion|finala|finalda|yüksəldi|vurdu|vurub|hesabla/iu;
// Xarici hadisə (bölmə «dunya» və ya başlıqda xarici ölkə/şəhər): yalnız təbii fəlakət. Azərbaycan hadisəsi birincidir; xarici müharibə və
// siyasət xəbəri hər saat var (arxivdə gündə 10+), kart üçün deyil. «Moskva prospekti» Bakıdadır: şəhər adı kimi yoxlanmır.
const XARICI = /(?<!\p{L})(?:ABŞ|Amerika|Rusiya|Ukrayna|[İI]ran|Türkiyə|[İI]srail|Qəzza|Gürcüstan|Ermənistan|Çin|Hindistan|Pakistan|Əfqanıstan|Yaponiya|Kamçatka|Alyaska|Myanma|Honduras|Nyu-York|Peru|Niger|Nigeriya|Konqo|[İI]ngiltərə|Britaniya|Almaniya|Fransa|[İI]taliya|[İI]spaniya|Qazaxıstan|Özbəkistan|Suriya|Livan|[İI]raq|Səudiyyə|Misir|Meksika|Braziliya|Kanada|Avstraliya|[İI]ndoneziya|Filippin|Koreya|Tayvan|Hörmüz|Kiyev|[İI]stanbul|Ankara|Tehran|Vaşinqton|London|Paris|Los-Anceles|Avropa|Qardaş ölkə)/u;
function vacib(title, D = dil()) {
  if (DEYIL.test(title) || DEYIL.test(title.toLocaleLowerCase("az"))) return "";   // JS-in /i-si «İ»-ni «i» saymır («YENİLƏNDİ»)
  if (FELAKET.test(title)) return "felaket";
  if (XARICI.test(title)) return "";
  const ad = (D.re.guclu || []).filter(g => g.re.test(title)).map(g => g.ad);
  if (ad.includes("yerli_idman")) return NETICE.test(title) ? "yerli_idman" : "";
  if (ad.some(x => HADISE.has(x))) return ad.find(x => HADISE.has(x));
  if (ad.includes("taninmis") && VEFAT.test(title)) return "taninmis";
  return "";
}

function ayarlar(env = process.env) {
  return {
    on: env.SON_DEQIQE !== "0",
    n: Math.max(3, num(env.SON_DEQIQE_N, 5)), deq: num(env.SON_DEQIQE_DEQ, 20), yasDeq: num(env.SON_DEQIQE_YAS_DEQ, 15),
    araDeq: num(env.SON_DEQIQE_ARA_DEQ, 10), saatda: num(env.SON_DEQIQE_SAATDA, 3), gunde: num(env.SON_DEQIQE_GUNDE, 12),
    tg: env.SON_DEQIQE_TG !== "0", tgGunde: num(env.SON_DEQIQE_TG_GUNDE, 5),
    hekaye: env.SON_DEQIQE_IG !== "0", igKart24: num(env.IG_KART_24, 36),
    fbN: num(env.SON_DEQIQE_FB_N, 8), payi: num(env.KART_LENT_PAYI, 0.1),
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
const ISTINAD = /xəbər verir|istinadən|məlumat verir ki|bildirir ki|xəbər verib ki/iu;
// Koordinator, 2026-12-01 (ilk kart: xülasə tək söz «Müğənni» idi): hadisənin bütün xəbərlərinin (qrupun) xülasələrindən ən dolğunu
// deterministik seçilir — yalnız tam cümlələr (ən azı 4 söz, sonu . ! ?), ən çox 260 simvol; ən uzunu birinci, dil qapısından (say qapısı
// da) keçən götürülür. Heç biri yoxdursa kartda xülasə sətri yoxdur (tək söz qoyulmur).
const TAM = c => /[.!?…]["»”')]*$/.test(c) && (c.match(/\p{L}+/gu) || []).length >= 4;
function xulaseOf(a) {
  const s = S.sentences(a?.summary, 400, true) || S.sentences(a?.summary, 400);
  const cumleler = (s || "").split(/(?<=[.!?])\s+(?=\p{Lu})/u).filter(c => c && TAM(c) && !ISTINAD.test(c));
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
  return { a, uzv: g.uzv, an, say: an.say, sum, nov, az: a.category !== "dunya" };
}

// Hadisənin yeri: başlığın ilk sözünün kökü («Yevlaxda» → «yevla»). Eyni yerdə eyni növ hadisə 3 saat içində davamdır (2026-11-30 arxivi:
// «Yevlaxda qəza» dörd başlıqla — toqquşma, yaralıların vəziyyəti, adları — mövzu qaydası onları birləşdirmirdi).
const yer = title => (S.clean(title).match(/^\p{Lu}\p{Ll}{3,}/u)?.[0] || "").toLocaleLowerCase("az").slice(0, 5);

// Bu anda paylaşılacaq hadisə → { post } və ya { yox, redd: [...] }.
function secim(articles, now, st, o, policy = () => false, D = dil()) {
  if (!o.on) return { yox: "söndürülüb (SON_DEQIQE=0)" };
  const topics = st.posts.map(p => p.topic).filter(Boolean), redd = [], ok = [];
  const yerdə = (title, nov) => st.posts.some(p => p.yer && p.yer === yer(title) && p.nov === nov && now - p.t < 3 * 3600e3);
  for (const g of VS.hadiseler(articles, now, { maxAgeH: 3, from: 0, to: 23 }, D)) {
    if (g.uzv.some(x => st.ids[x.a.id] || st.ids[S.titleKey(x.a)])) continue;
    if (g.uzv.some(x => topics.some(t => S.sameTopic(t, x.t)))) continue;
    const q = hadiseQiymeti(g, now, o, policy, D);
    if (!q) continue;
    if (q.yox) { redd.push(`${q.yox}: ${S.clean(g.uzv[0].a.title).slice(0, 90)}`); continue; }
    if (yerdə(S.clean(q.a.title), q.nov)) { redd.push(`eyni yerdə eyni növ hadisə 3 saat içində: ${S.clean(q.a.title).slice(0, 90)}`); continue; }
    ok.push(q);
  }
  ok.sort((x, y) => Number(y.az) - Number(x.az) || y.an.siqnal - x.an.siqnal);
  if (!ok.length) return { yox: "vacib hadisə yoxdur", redd };
  const q = ok[0], day = bakuDay(now), g = st.gun[day] || {}, last = st.posts.reduce((m, p) => Math.max(m, p.t), 0);
  const title = S.clean(q.a.title);
  if (last && now - last < o.araDeq * 60e3) return { yox: `${title}: son kart ${Math.round((now - last) / 60e3)} dəq əvvəl (ara ${o.araDeq})`, redd, q };
  if (st.posts.filter(p => now - p.t < 3600e3).length >= o.saatda) return { yox: `${title}: saatlıq hədd (${o.saatda})`, redd, q };
  if ((g.post || 0) >= o.gunde) return { yox: `${title}: gündəlik hədd (${o.gunde})`, redd, q };
  // Sahib (2026-11-30): «Əsas baxılan real kadrlı videolardır. Bizdə də 90 faizdən çox belə videolar olmalıdır, lakin 1 dəqiqəyə».
  // Kart köməkçidir: Telegram və Instagram hekayəsi. Facebook lentinə yalnız ən vacib hadisə (SON_DEQIQE_FB_N, 8 sayt) və yalnız
  // hadisənin real kadrlı videosu gözlənilmirsə (qrupda videolu mənbə yoxdur — video işi onu tez hazırlayacaq, lentə video gedəcək).
  // Instagram lentinə kart getmir. Lentdə kartların payı 10%-dən az (lentPayi, paylaşanda yoxlanır).
  const nets = [];
  if (o.tg && (g.telegram || 0) < o.tgGunde) nets.push("telegram");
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
  const tl = post.title.length, ts = (tl > 140 ? 54 : tl > 100 ? 62 : tl > 70 ? 70 : 78) + (story && !img ? 12 : 0);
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

// Bir dövrə: seçim, kart, paylaşım. Heç vaxt atmır; vəziyyəti qaytarır. gordu: hadisənin saytın canlı lentində görüldüyü an (dispatch-in
// «gordu» girişi, yoxdursa lentin updatedAt-ı) — gecikmə ondan sayılır.
async function gonder({ articles, now, gordu, state, tixacState = {}, env = process.env, f = globalThis.fetch, log = console.log, renderFn = TP.render, nowFn = Date.now, policy = () => false }) {
  const o = ayarlar(env), st = oxuVeziyyet(state, now), s = secim(articles, now, st, o, policy);
  for (const r of (s.redd || []).slice(0, 5)) log(`son-dəqiqə: keçmədi — ${r}`);
  if (!s.post) { log(`son-dəqiqə: ${s.yox}`); return { state: st, sum: [] }; }
  const post = s.post, g = st.gun[post.day] ||= {}, sec = Math.floor(now / 1000), base = Number.isFinite(gordu) ? gordu : now;
  // Yaddaş paylaşımdan əvvəl: şəbəkə xətası olsa da eyni hadisə təkrar cəhd edilmir.
  for (const x of post.uzv) { st.ids[x.a.id] = now; st.ids[S.titleKey(x.a)] = now; }
  g.post = (g.post || 0) + 1;
  const head = `${bakuClock(post.t)} ${post.title.slice(0, 100)} (${post.say} sayt, siqnal ${bakuClock(post.an.siqnal)})`;
  let jpg;
  try {
    const t0 = nowFn(), shots = await renderFn([{ html: kartHtml(post, "lent"), w: 1080, h: 1350 }, ...(post.nets.includes("hekaye") ? [{ html: kartHtml(post, "hekaye"), w: 1080, h: 1920 }] : [])], env);
    jpg = { lent: shots[0], hekaye: shots[1] };
    log(`son-dəqiqə: kart ${((nowFn() - t0) / 1000).toFixed(1)} s${shots.iz ? ` [${shots.iz.join(", ")} ms]` : ""}`);
  } catch (e) { log(`son-dəqiqə: ${head} — kart alınmadı: ${e.message}`); st.posts.push({ t: now, id: post.a.id, topic: S.topicOf(post.a, sec), yer: yer(post.title), nov: post.nov }); return { state: st, sum: [] }; }
  const net = TP.sebekeler(env, f), rec = { t: now, id: post.a.id, ids: post.uzv.map(x => x.a.id), keys: [...new Set(post.uzv.map(x => S.titleKey(x.a)))], topic: S.topicOf(post.a, sec), yer: yer(post.title), nov: post.nov, title: post.title }, done = [], sum = [];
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
      if (r.ok) { g.hekaye = (g.hekaye || 0) + 1; rec.ig = true; }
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

module.exports = { yer, vacib, ayarlar, oxuVeziyyet, secim, hadiseQiymeti, igKartSay, metn, kartHtml, gonder, socialIsaret, AGIR, REKLAM, xulase };

async function main() {
  const [cmd, a, b, c, d] = process.argv.slice(2);
  const readJson = (p, dflt) => { try { return JSON.parse(fs.readFileSync(p, "utf8")); } catch { return dflt; } };
  const policyOf = () => { const { loadApp } = require("./topics.cjs"); const app = loadApp(path.resolve(__dirname, "../..")); return x => app.policyViolation(x); };
  if (cmd === "yoxla") {
    // Xəbər işinin arxa plan döngüsü: şəbəkəsiz, yalnız yerli fayl. Eyni namizəd yerli yaddaşda 30 dəqiqə təkrar çap olunmur.
    const lent = readJson(a, {}), now = Date.now(), mem = readJson(b, {});
    const o = ayarlar(), s = secim(lent.articles || [], now, oxuVeziyyet({}, now), { ...o, araDeq: 0, saatda: 1e9, gunde: 1e9 });
    const id = s.post?.a?.id || "";
    for (const k of Object.keys(mem)) if (now - mem[k] > 30 * 60e3) delete mem[k];
    if (id && !s.post.uzv.some(x => mem[x.a.id])) { for (const x of s.post.uzv) mem[x.a.id] = now; process.stdout.write(id); }
    fs.writeFileSync(b, JSON.stringify(mem));
    return;
  }
  if (cmd === "gonder") {
    const lent = readJson(a, {}), state = readJson(b, {}), tixacState = readJson(d, {}), now = Date.now();
    const gordu = Date.parse(process.env.SON_DEQIQE_GORDU || "") || Date.parse(lent.updatedAt || "") || now;
    const policy = policyOf(), articles = (lent.articles || []).filter(x => !policy(x));
    const res = await gonder({ articles, now, gordu, state, tixacState, policy });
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
