// Köhnə Azərbaycan kinosu (sahib, 2026-12-06: «keçmiş Azərbaycan kinolarından maraqlı kadrlar olan gündə 1-2 klip hazırlanıb verilsin.
// daima»; koordinatorun şərtləri, mərhələ 2). Siyahı: .github/video-kino.json.
//
// Mənbə (sahib və koordinator, 2026-12-06: film saytları; Instagram kino üçün mənbə deyil, X-də uyğun hesab tapılmadı): filmi öz
// serverində saxlayan saytlar — Rutube (açarsız API imzalı m3u8 verir, 1080p-dək), OK.ru (pleyerin data-options-u, HLS, 360–480p;
// kino-ussr.ru kataloqundan), archive.org (birbaşa mp4). Ölçü: iş 47641999418 (Actions-dan ilk 30 s yükləndi). Fayl yalnız açıq gəlir —
// DRM, giriş, CAPTCHA yoxdur, imza/token hesablanmır; YouTube və Instagram pleyeri yoxdur. Siyahı: video-kino.json menbeler (film → fayllar).
// Hər klip:
//   - film bütövdür, səhnəni özümüz seçirik: filmin içindən PENCERE_S (200 s) pəncərə yüklənir (titrlər atlanır), səsin dili ölçülür,
//     səhnə danışıq fasilələrinə görə seçilir (fasileSec), sonra kəsilən səhnənin dili və kadrları yoxlanır;
//     hər pəncərə bir dəfə (state.kp) — eyni səhnə təkrar gəlmir;
//   - filmi tanınır: kataloq (video-kino.json filmler — Wikidata-dan) və ya Wikidata (bir dəfə, state.kk-da saxlanır). Rejissoru
//     bilinməyən film getmir: istinad «Film: "…" (il), rejissor …» səhv ola bilməz;
//   - qadağan filmlər (siyasi, müharibə, qan — «Yeddi oğul istərəm», «Qanlı zəmi» …) və janrı müharibə/təbliğat olan film getmir;
//     «yalniz_yumor» siyahısındakı filmdən («Bizim Cəbiş müəllim») yalnız yumorlu səhnə;
//   - səhnə bütövdür: MIN_S–MAX_S (≤ 3 dəqiqə), 30–90 s üstündür; danışıq səhnənin sonunda cümlənin ortasında kəsilirsə və ya Gemini
//     səhnəni yarımçıq sayırsa klip getmir (klip kəsilmir — video-xeber.cjs bütöv göstərir);
//   - Babək oxumur: filmin öz səsi gedir, ekran altyazısı yoxdur (sahib, 2026-12-06: videolarda altyazı olmur). Whisper-in yazısı yalnız
//     səhnəni seçmək və anlamaq üçündür; azərbaycanca səsli nüsxə öndədir, yoxdursa (rus dublyajı) film öz səsi ilə gedir;
//   - başlıq ekranda ən çox 2 sətir (basliqSetir), feillə bitir (basliqFeil); başlıqda və mətndə janr/qiymətləndirmə sözü və naməlum söz
//     olmur (sablonPozur, yaziSehvi);
//   - qan qadağası, çılpaqlıq, uşağa zorakılıq (VQ.kadrHokmu — «yayim» və «usaq» bu növə aid deyil: növün özü filmdir, uşaq aktyorun
//     rolu real hadisə deyil), başlıq və mətn kadr yoxlayıcısından keçir (kadrYoxla), siyasət və
//     müharibə səhnəsi (Gemini), xarici mənbə qaydası (qırmızı xətt 2), müxalifət, qumar, söyüş — başlıqda və mətndə;
//   - istinad videoda (mənbə sətri, video-xeber.cjs film_kredit) və paylaşım mətnindədir; yad loqo və su nişanı yad örtük qapısı ilə
//     örtülür, örtülməyən klip getmir (sosial-video.cjs ortukluSec);
//   - təkrar yoxdur: gedən klip 400 gün (state.kv), rədd olunan 60 gün (state.kx), eyni film 3 gündə bir dəfə (state.kf; 2026-12-10-dək 14 gün).
// Tezlik: gündə KINO_GUNDE (2), ara KINO_ARA_MIN (360). Canlı paylaşım SÖNDÜRÜLÜB: sahib iki canlı nümunəni (paylas=false) görüb
// bəyənənə qədər avtomatik seçimdə kino yoxdur. VIDEO_TUR=kino — önizləmə (və əl ilə). Açmaq: Variables KINO_VIDEO=1.
// Hüquq xəbərdarlığı (Meta Rights Manager, Content ID, TikTok silinməsi): nəzarətçi həmin platformada kinonu dayandırır (video-blok.cjs
// «kino» bloku) və «[nəzarətçi]» issue açır (paylasim-nezaret.cjs kinoPozuntular).
// Qırmızı xətt 2: mənbə lentin siyahısında deyil — lentin qaydası (policyViolation) onu bütünlüklə rədd edərdi, ona görə xarici mənbə
// qaydası (topics.cjs xariciPozur, assets/content-policy.js) verilir; verilməyibsə heç nə hazırlanmır (hazirla). Montaj (video-xeber.cjs),
// YouTube və TikTok da «kino» növündə həmin qaydanı işlədir.
"use strict";
const fs = require("fs"), path = require("path"), crypto = require("crypto");
const { dil } = require("./video-dil.cjs");
const S = require("./social.cjs");
const VS = require("./video-ssenari.cjs");
const M = require("./video-menbe.cjs");
const VK = require("./video-kanal.cjs");
const VQ = require("./video-qayda.cjs");
const VY = require("./video-yazi.cjs");
const VHS = require("./video-hesab.cjs");
const DY = require("./dil-yoxla.cjs");

const FAYL = path.join(__dirname, "..", "video-kino.json");
const clean = S.clean;
const num = (v, d) => (Number.isFinite(Number(v)) && String(v ?? "").trim() !== "" ? Number(v) : d);
const idOf = s => crypto.createHash("sha1").update(String(s)).digest("hex").slice(0, 16);
// Səhnənin uzunluğu: ≥ MIN_S, ≤ MAX_S (sonluqla 3 dəqiqəyə bütöv sığan — video-xeber.cjs SAHIB_MAX_S); USTUN_* aralığı öndədir.
const MIN_S = 20, MAX_S = 176, USTUN_MIN = 30, USTUN_MAX = 90;
// Film arası 14 → 3 gün (sahib, 2026-12-10: «gündə 1-2 azərbaycan kino videosu verilməsin üçün əsas yoxdur»): siyahıda faylı olan 12 film
// var; 14 gündə bir qaydası ilə alınan filmlər (Qaraca qız, O qızı tapın, Arşın mal alan …) iki həftə gözləyirdi, qalan 7-si isə 480p
// nüsxəsizlik, rusca səs və ya danışıqsız pəncərə ilə düşürdü — 10.12-də bir kino da getmədi, Gemini payı (12) bu filmlərə xərclənib bitdi.
// Eyni səhnə yenə təkrarlanmır (pəncərələr state.kp, klip 400 gün — kv); 3 gündə 12 filmdən gündə 2 klip üçün 6 film lazımdır.
const FILM_GUN = 3, CEHD = 3, GEMINI_CEHD = 3, VAXT_S = 240, KK_GUN = 30, KK_YOX_GUN = 3, GEMINI_GUN = 12, TEKRAR_MIN = 90, KLIP_GEMINI = 3;
const SEBEKE = ["facebook", "instagram", "tiktok", "youtube"];

// Gemini sərfi (sahib, 2026-12-07: «hər gün 2 az kino videosu nooldu?»; həmin gün Gemini limiti bitdi): klip başına ən az sorğu — səhnə
// seçimi 1 (mətn), yazı 1 (kadrlarla), kadr yoxlayıcısı 1 (dəyişmə feli də onun içində), dil düzəlişi yalnız şübhəli sözdə. Gündə
// KINO_GEMINI_GUN (12) uğurlu sorğu (state.kg; 2 klip ≈ 6–8, qalanı rədd olunan səhnələrə); alınmayan dövrədən sonra kino
// KINO_TEKRAR_MIN (90) dəqiqə soruşulmur — hər 15 dəqiqəlik dövrədə yenidən Gemini-yə getmir. Önizləmə (zorla) həddi yoxlamır, sayılır.
function options(env = process.env) {
  return { on: env.KINO_VIDEO === "1", perDay: num(env.KINO_GUNDE, 2), gapMin: num(env.KINO_ARA_MIN, 360), filmGun: num(env.KINO_FILM_GUN, FILM_GUN), minH: num(env.KINO_MIN_H, 480),
    gunGemini: num(env.KINO_GEMINI_GUN, GEMINI_GUN), tekrarMin: num(env.KINO_TEKRAR_MIN, TEKRAR_MIN) };
}
const GEMINI_URL = "https://generativelanguage.googleapis.com/";
const gunOf = now => new Date(now).toISOString().slice(0, 10);
// Bu günün kino Gemini sayı (UTC günü; Gemini-nin günlük payı Sakit okean gecəyarısı yenilənir — UTC günü ondan tez başlayır, sərt deyil).
const geminiSay = (state, now) => (state?.kg?.g === gunOf(now) ? Number(state.kg.n) || 0 : 0);
// Paylaşılmış kino klipləri (sahib, 2026-12-08: «Azərbaycan kinosu?» — seçilib montajda düşən iş 48029191723 seçimdə kv-yə yazılmışdı və
// «son kino videosu … dəq əvvəl» ilə növbəti kinonu 6 saat saxlayırdı). Köhnə vəziyyətdəki belə yazılar üçün: pəncərə jurnalı (pn,
// 3 gün) eyni klipi id ilə (yeni yazılar) və ya vaxtla (seçim anı sc, ya da nəticə anı kv-dən 45 dəq içində — montaj və qapılar) tapır.
// Bütün tapılan nəticələrdə şəbəkə yoxdursa (n boş) yazı sayılmır. pn-də izi olmayan yazı (jurnal 3 gündən köhnədir) sayılır.
const IZ_S = 45 * 60;
function gedib(state, now) {
  const pn = Object.entries(state?.pn || {}).map(([t, e]) => ({ t: Number(t), e: e || {} })).filter(x => x.e.tur === "kino");
  return Object.entries(state?.kv || {}).filter(([id, t]) => {
    t = Number(t);
    const iz = pn.filter(x => (x.e.id ? String(x.e.id) === String(id) : true)
      && (Math.abs((Number(x.e.sc) || x.t) - t) <= 5 || (x.t >= t - 5 && x.t - t <= IZ_S)));
    if (!iz.length) return true;
    return iz.some(x => Array.isArray(x.e.n) && x.e.n.length);
  }).map(([, t]) => Number(t));
}

// Vaxtıdırmı (avtomatik seçim): boş sətir — bəli; yoxsa səbəb.
function due(state, now, o = options()) {
  if (!o.on) return "kino videosu söndürülüb (sahib nümunələri bəyənənə qədər; KINO_VIDEO=1 açır)";
  const sec = now / 1000, times = gedib(state, now);
  const day = times.filter(t => sec - t < 86400).length;
  if (day >= o.perDay) return `24 saatda ${day} kino videosu (hədd ${o.perDay})`;
  const ago = Math.floor((sec - Math.max(0, ...times)) / 60);
  if (ago < o.gapMin) return `son kino videosu ${ago} dəq əvvəl (ara ${o.gapMin} dəq)`;
  const n = geminiSay(state, now);
  if (n + KLIP_GEMINI > o.gunGemini) return `kino bu gün Gemini-yə ${n} sorğu verib (gündəlik pay ${o.gunGemini}, klipə ${KLIP_GEMINI} lazımdır) — sabah`;
  const cehd = Math.floor((sec - (Number(state?.kg?.s) || 0)) / 60);
  if (cehd < o.tekrarMin) return `son kino cəhdi ${cehd} dəq əvvəl alınmadı (təkrar arası ${o.tekrarMin} dəq)`;
  return "";
}

// --- Film adı və kataloq ----------------------------------------------------------------------------------------------------------
// Adın açarı: kiçik hərf, «(film, 1979)» və durğu işarələri atılır.
const normal = s => String(s || "").toLocaleLowerCase("az").replace(/\((?:film|kinofilm)[^)]*\)/gu, " ").replace(/[^\p{L}\p{N} ]/gu, " ").replace(/\s+/g, " ").trim();
// Siyahı: { menbeler: [{ ad, il, fayllar: [{ sayt: rutube|ok|archive, id }] }], filmler: [{ ad, il, rejissor: [..], studiya, janr: [..], q }],
// qadagan: [ad], yalniz_yumor: [ad] }. Fayl sətri yalnız tanınan saytın düzgün nömrəsi ilə; faylı qalmayan film düşür.
// Künc loqosunun yeri (kadrın kəsri, [x0, y0, x1, y1]) — yalnız küncdə və kiçik (kadrın ≤ 6%-i); səhnə kəsilərkən bulanıqlaşdırılır.
function qutuOf(v) {
  if (!Array.isArray(v) || v.length !== 4 || !v.every(x => Number.isFinite(x) && x >= 0 && x <= 1)) return null;
  const [x0, y0, x1, y1] = v;
  if (!(x1 > x0 && y1 > y0) || (x1 - x0) * (y1 - y0) > 0.06 || !((x1 <= 0.35 || x0 >= 0.65) && (y1 <= 0.3 || y0 >= 0.7))) return null;
  return { x0, y0, x1, y1 };
}
function siyahi(file = FAYL) {
  let j = {};
  try { j = JSON.parse(fs.readFileSync(file, "utf8")); } catch {}
  const arr = v => (Array.isArray(v) ? v : []);
  return { menbeler: arr(j.menbeler).filter(m => m?.ad && Number(m.il) > 1900 && m.aktiv !== false)
      .map(m => ({ ad: String(m.ad), il: Number(m.il), fayllar: arr(m.fayllar).filter(z => SAYT[z?.sayt]?.re.test(String(z.id || ""))).map(z => ({ sayt: z.sayt, id: String(z.id), ...(z.dil ? { dil: String(z.dil) } : {}), ...(Number(z.h) > 0 ? { h: Number(z.h) } : {}), ...(typeof z.loqo === "boolean" ? { loqo: z.loqo } : {}), ...(qutuOf(z.qutu) ? { qutu: qutuOf(z.qutu) } : {}) })) }))
      .filter(m => m.fayllar.length),
    arxivKanallari: arr(j.arxiv_kanallari),
    sehneler: arr(j.sehneler).filter(s => s?.aktiv !== false && typeof s?.ad === "string" && normal(s.ad) && /^[1-9]\d{0,9}$/.test(s.post)),
    filmler: arr(j.filmler).filter(f => f?.ad && Number(f.il) > 1900), qadagan: new Set(arr(j.qadagan).map(normal)), yumor: new Set(arr(j.yalniz_yumor).map(normal)) };
}
const filmAcar = f => `${normal(f.ad)}|${f.il}`;
function kataloqdan(kat, f) {
  const k = normal(f.ad);
  return kat.filmler.find(x => normal(x.ad) === k && Math.abs(Number(x.il) - f.il) <= 1) || null;
}
// Qadağan: siyahıdakı ad, müharibə/təbliğat janrı (Wikidata janrı ingiliscə və ya azərbaycanca).
const QADAGAN_JANR = /war film|propaganda|müharibə|təbliğat|döyüş filmi/iu;
function qadaganmi(kat, film) {
  if (kat.qadagan.has(normal(film.ad))) return `«${film.ad}» siyahıda qadağandır (siyasət, müharibə və ya qan)`;
  const j = (film.janr || []).find(x => QADAGAN_JANR.test(String(x)));
  return j ? `«${film.ad}» janrı «${j}» — müharibə və təbliğat filmi getmir` : "";
}
// Wikidata (açıq API, açarsız): ad + il → { ad, il, rejissor, studiya, janr, q } və ya null. Bir neçə sorğu; nəticə state.kk-da.
const WD = "https://www.wikidata.org/w/api.php", FILM_SINIF = new Set(["Q11424", "Q24862", "Q506240", "Q202866", "Q93204", "Q20667187", "Q17517379"]);
async function wikidata(f, { fetch: ff = globalThis.fetch } = {}) {
  const get = async q => { const r = await ff(`${WD}?${new URLSearchParams({ format: "json", ...q })}`, { headers: { "user-agent": "8ulduz-kino/1.0" }, signal: AbortSignal.timeout(15000) }); if (!r.ok) throw new Error(`Wikidata ${r.status}`); return r.json(); };
  const s = await get({ action: "wbsearchentities", language: "az", uselang: "az", type: "item", limit: "10", search: f.ad });
  const ids = (s?.search || []).map(x => x.id).filter(x => /^Q\d+$/.test(x));
  if (!ids.length) return null;
  const e = await get({ action: "wbgetentities", props: "claims|labels", languages: "az|en", ids: ids.join("|") });
  const v = (x, p) => (x.claims?.[p] || []).map(z => z.mainsnak?.datavalue?.value).filter(Boolean);
  const c = Object.values(e?.entities || {}).map(x => {
    const iller = v(x, "P577").map(d => Number(String(d.time || "").slice(1, 5))).filter(Boolean);
    return { q: x.id, az: x.labels?.az?.value || "", il: iller.length ? Math.min(...iller) : 0, film: v(x, "P31").some(z => FILM_SINIF.has(z.id)),
      rej: v(x, "P57").map(z => z.id), st: v(x, "P272").map(z => z.id), janr: v(x, "P136").map(z => z.id) };
  }).filter(x => x.film && x.il && Math.abs(x.il - f.il) <= 1 && normal(x.az) === normal(f.ad));
  if (c.length !== 1) return null;   // tapılmadı və ya eyni adlı iki film — təxmin edilmir
  const x = c[0], qs = [...new Set([...x.rej, ...x.st, ...x.janr])];
  const L = qs.length ? (await get({ action: "wbgetentities", props: "labels", languages: "az|en", ids: qs.slice(0, 50).join("|") }))?.entities || {} : {};
  const ad = q => L[q]?.labels?.az?.value || "", en = q => L[q]?.labels?.en?.value || "";
  return { ad: f.ad, il: x.il, rejissor: x.rej.map(ad).filter(Boolean).map(r => r.replace(/\s*\([^)]*\)$/u, "")), studiya: x.st.map(ad).filter(Boolean)[0] || "",
    janr: x.janr.map(q => ad(q) || en(q)).filter(Boolean), q: x.q };
}
async function filmBil(kat, f, state, { now, fetch: ff, log, deps = {} }) {
  const k = kataloqdan(kat, f);
  if (k) return k;
  const acar = filmAcar(f), sec = Math.floor(now / 1000), kk = (state.kk ||= {}), o = kk[acar];
  if (o && sec - Number(o.t) < (o.f ? KK_GUN : KK_YOX_GUN) * 86400) return o.f || null;
  let r = null;
  try { r = await (deps.wikidata || wikidata)(f, { fetch: ff }); }
  catch (e) { log(`kino: Wikidata cavab vermədi (${String(e?.message || e).slice(0, 80)}) — «${f.ad}» növbəti dövrədə`); return undefined; }
  kk[acar] = { t: sec, ...(r ? { f: r } : {}) };
  return r;
}
// İstinad: «Film: "Arşın mal alan" (1945), rejissorlar Rza Təhmasib və Nikolay Leşşenko». Studiyanın adı yazılmır (koordinator,
// 2026-12-06): «Azərbaycanfilm» qırmızı xətt 2-nin xarici mənbə qaydasına (azTerms) düşür, qayda isə dəyişmir. Studiya film sahəsində qalır.
function kredit(film) {
  const rej = (film.rejissor || []).slice(0, 3);
  const r = rej.length > 1 ? `${rej.slice(0, -1).join(", ")} və ${rej.at(-1)}` : rej[0] || "";
  return `Film: "${film.ad}" (${film.il}), rejissor${rej.length > 1 ? "lar" : ""} ${r}`;
}

// --- Film saytları (mənbə) -----------------------------------------------------------------------------------------------------------
// Fayl yalnız açıq gəlir (koordinator, 2026-12-06): mp4 və ya HLS, DRM, giriş, CAPTCHA yoxdur; ünvanı saytın özü verir (Rutube API-nin
// imzalı m3u8-i, OK.ru pleyerinin data-options-u) — heç nə hesablanmır və sındırılmır. Mənbə xəbər saytının videosu kimidir (video-menbe.cjs).
// YouTube və Instagram pleyeri yoxdur. OK.ru ünvanı sorğunun IP-sinə bağlıdır və vaxtı keçir — ünvan və yükləmə eyni işdə, ardıcıl.
const UA = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36";
const unesc = s => String(s || "").replace(/&quot;/g, '"').replace(/&amp;/g, "&");
async function oxuMetn(u, f, referer = "") {
  const r = await f(u, { headers: { "user-agent": UA, ...(referer ? { referer } : {}) }, signal: AbortSignal.timeout(20000) }).catch(() => null);
  if (!r?.ok) throw new Error(`HTTP ${r?.status || "?"}`);
  return String(await r.text());
}
const RUTUBE_HLS = /^https:\/\/[\w.-]+\.rutube\.ru\//;
const OK_HLS = /^https:\/\/[\w.-]+\.(?:okcdn|mycdn)\.ru\//;
// 720p üstünlükdür. 360p və 1080p arasından minimuma çatanı götür.
// Son qərar seçilmiş axının ffprobe ilə ölçülmüş hündürlüyünə görədir.
async function hlsSec(u, f, referer, maxH = 720, minH = options().minH) {
  let t = "";
  try { t = await oxuMetn(u, f, referer); } catch { return u; }
  if (!/#EXT-X-STREAM-INF/.test(t)) return u;
  const v = [], L = t.split(/\r?\n/), domen = [RUTUBE_HLS,OK_HLS].find(re=>re.test(u));
  for (let i = 0; i < L.length; i++) {
    if (!L[i].startsWith("#EXT-X-STREAM-INF")) continue;
    const h = Number((L[i].match(/RESOLUTION=\d+x(\d+)/) || [])[1]) || 0;
    let uri="";
    for (let j=i+1;j<L.length;j++) {
      const line=L[j].trim();
      if (line.startsWith("#EXT-X-STREAM-INF")) break;
      if (line && !line.startsWith("#")) { uri=line; break; }
    }
    if (uri) {
      let url;
      try { url=new URL(uri,u).href; } catch { continue; }
      if (domen && !domen.test(url)) continue;
      v.push({h,url});
    }
  }
  if (!v.length) throw new Error("HLS variantı tapılmadı");
  const uygun = v.filter(x => x.h && x.h >= minH).sort((a,b) => a.h-b.h);
  const ok = uygun.filter(x => x.h <= maxH).at(-1) || uygun[0] || v.find(x=>!x.h);
  if (!ok) throw Object.assign(new Error("HLS keyfiyyəti minimuma çatmır"),
    { code:"HLS_MIN_H", h:Math.max(...v.map(x=>x.h)) });
  return ok.url;
}
function bagliPleyer(x) {
  if (!x || typeof x!=="object") return false;
  const varMi = v => !!v && !/^(?:0|false|none)$/i.test(String(v));
  return ["error","errorCode","blocked","isBlocked","deleted","isDeleted","private","isPrivate",
    "protected","isProtected","drm","isDrm","drmProtected","unavailable","loginRequired","requiresAuth",
    "isUnavailable","restricted","isRestricted","geoBlocked","paid","isPaid","isDrmProtected"]
    .some(k=>varMi(x[k])) || ["available","isAvailable","canPlay","playable"].some(k=>/^(?:0|false)$/i.test(String(x[k]))) ||
    /blocked|unavailable|deleted|private|protected|denied|restricted|forbidden|login|error|drm/i.test(String(x.status || ""));
}
// data-options naviqasiya və digər vidcetlərdə də olur. Pleyer
// naməlumdursa yalnız tək pleyerli səhifə qəbul edilir. Başqa film,
// bağlı nüsxə və ya bir-birinə zidd ünvanlar əvəzləyici ola bilməz.
function okManifest(html, id) {
  const bagli = () => new Error("OK.ru pleyeri faylı vermədi (giriş və ya qoruma)");
  const namized = new Set();
  let say=0, idsiz="";
  const sehife=html.replace(/<!--[\s\S]*?-->|<script\b[^>]*>[\s\S]*?<\/script\s*>/gi,"");
  for (const m of sehife.matchAll(/(?:^|\s)data-options\s*=\s*(?:"([^"]*)"|'([^']*)')/gi)) {
    const raw=unesc(m[1] ?? m[2]);
    let o,md;
    try { o=JSON.parse(raw); } catch { if (/flashvars/i.test(raw)) throw bagli(); continue; }
    const fv=o?.flashvars;
    if (bagliPleyer(o)) throw bagli();
    if (!fv) continue;
    say++;
    try { md=typeof fv.metadata==="string" ? JSON.parse(fv.metadata) : fv.metadata; }
    catch { throw bagli(); }
    const ids=[md?.id,md?.movie?.id,...[o,fv,md,md?.movie].flatMap(x=>[x?.videoId,x?.movieId,x?.video_id,x?.movie_id])]
      .filter(x=>x!=null && x!=="").map(x=>typeof x==="string" || Number.isSafeInteger(x) ? String(x) : "");
    if (ids.length && !ids.includes(String(id))) continue;
    if (ids.some(x=>x!==String(id)) || [fv,md,md?.movie].some(bagliPleyer)) throw bagli();
    const u=md?.hlsManifestUrl;
    if (typeof u!=="string" || !OK_HLS.test(u)) {
      if (ids.length) throw bagli();
      continue;
    }
    if (ids.length) namized.add(u);
    else idsiz=u;
  }
  if (!say) throw bagli();
  if (namized.size===1) return [...namized][0];
  if (say===1 && idsiz) return idsiz;
  throw new Error("OK.ru-da açıq HLS yoxdur");
}
const SAYT = {
  rutube: {
    re: /^[0-9a-f]{32}$/, sehife: id => `https://rutube.ru/video/${id}/`,
    async fayl(id, f, minH) {
      const j = JSON.parse(await oxuMetn(`https://rutube.ru/api/play/options/${id}/?no_404=true`, f, "https://rutube.ru/"));
      const u = j?.video_balancer?.m3u8;
      if (bagliPleyer(j) || typeof u!=="string" || !RUTUBE_HLS.test(u)) throw new Error("Rutube faylı vermədi (silinib, gizli və ya qorumalıdır)");
      return { url: await hlsSec(u, f, "https://rutube.ru/",720,minH), referer: "https://rutube.ru/" };
    },
  },
  ok: {
    re: /^\d{6,20}$/, sehife: id => `https://ok.ru/video/${id}`,
    async fayl(id, f, minH) {
      const html = await oxuMetn(`https://ok.ru/videoembed/${id}`, f, "https://ok.ru/");
      const u = okManifest(html,id);
      return { url: await hlsSec(u, f, "https://ok.ru/",720,minH), referer: "https://ok.ru/" };
    },
  },
  archive: {
    re: /^[\w.-]{3,100}\/[^?#\n]{3,200}\.(?:mp4|mpeg4|m4v)$/, sehife: id => `https://archive.org/details/${id.split("/")[0]}`,
    async fayl(id) { const [item, ...p] = id.split("/"); return { url: `https://archive.org/download/${item}/${p.map(encodeURIComponent).join("/")}`, referer: "https://archive.org/" }; },
  },
};
// Pəncərə: filmin içindən PENCERE_S saniyəlik parça (titrlər — başda BAS_ATLA, sonda SON_ATLA — atlanır). Hər pəncərə bir dəfə
// (state.kp[film]: yoxlanmış pəncərələr), sıra günə görə qarışıqdır — eyni filmin eyni səhnəsi təkrar gəlmir.
const PENCERE_S = 200, BAS_ATLA = 180, SON_ATLA = 300;
const hash = s => parseInt(crypto.createHash("sha1").update(String(s)).digest("hex").slice(0, 8), 16);
function pencereSec(acar, dur, isl = [], now = Date.now(), bol = 1) {
  const n = Math.floor((Number(dur) - BAS_ATLA - SON_ATLA) * bol / PENCERE_S);
  if (!(n >= 1)) return null;
  const bos = [...Array(n).keys()].filter(i => !isl.includes(i));
  if (!bos.length) return null;
  const i = bos[hash(`${acar}|${Math.floor(now / 86400e3)}`) % bos.length];
  return { i, bas: BAS_ATLA + i * PENCERE_S / bol, n };
}
// Önizləmə: verilən an (saniyə) olan pəncərə; yoxdursa, işlənibsə və ya an verilməyibsə null.
function pencereAt(dur, at, isl = []) {
  const n = Math.floor((Number(dur) - BAS_ATLA - SON_ATLA) / PENCERE_S);
  if (!(n >= 1) || !Number.isFinite(at)) return null;
  const i = Math.floor((at - BAS_ATLA) / PENCERE_S);
  return i >= 0 && i < n && !isl.includes(i) ? { i, bas: BAS_ATLA + i * PENCERE_S, n } : null;
}
// Siyahının mənbələri → namizəd filmlər: qadağan, film arası (FILM_GUN), bütün pəncərələri işlənmiş film yox. Sıra: ən çoxdan getməyən, sonra günün qarışığı.
function namizedler({ kat, state, now, o = options() }) {
  const out = [], sec = now / 1000, gun = Math.floor(now / 86400e3);
  for (const m of kat.menbeler) {
    const film = { ad: m.ad, il: Number(m.il) }, acar = filmAcar(film);
    if (qadaganmi(kat, film)) continue;
    const son = Number(state?.kf?.[acar]) || 0;
    if (son && sec - son < o.filmGun * 86400) continue;
    // Köhnə jurnalda tapılmayan rejissoru da "film bitdi" kimi
    // yazırdıq. İstinad yenilənibsə, işlənməmiş filmi bərpa et.
    const iz = state?.kp?.[acar];
    if (iz?.bitdi) {
      const melumat = kataloqdan(kat, film);
      if (iz.p?.length || iz.hisse?.length || !melumat?.rejissor?.length || qadaganmi(kat, melumat)) continue;
    }
    out.push({ m, film, acar, son, q: hash(`${acar}|${gun}`) });
  }
  return out.sort((a, b) => a.son - b.son || a.q - b.q);
}
// Əvvəl Azərbaycan dilində tanınan nüsxə, sonra loqo və keyfiyyət. Səs ayrıca yoxlanılır.
const nusxeAcar = z => `${z.sayt}:${z.id}`;
function nusxeler(fayllar, kd = {}, o = options()) {
  const bil = z => ({ ...(kd[nusxeAcar(z)] || {}), ...Object.fromEntries(Object.entries(z).filter(([k]) => ["dil", "h", "loqo"].includes(k))) });
  const yax = z => {
    const b = bil(z);
    if (!(b.h && b.h < o.minH)) return true;
    // Köhnə seçim 1080p olan pleyerdən 360p götürə bilirdi.
    // Yalnız bu keş ölçüsünü bir dəfə yenilə. Kataloqun öz ölçüsü qalır.
    return !z.h && (z.sayt==="ok" || z.sayt==="rutube") && b.hlsMinH!==o.minH;
  };
  const ld = z => (bil(z).loqo === false ? 0 : bil(z).loqo === true ? 2 : 1), yad = z => (bil(z).dil === "az" ? -1 : bil(z).dil ? 1 : 0);
  return fayllar.filter(yax).map((z, i) => ({ z, i })).sort((a, b) => yad(a.z) - yad(b.z) || ld(a.z) - ld(b.z) || (bil(b.z).h || 0) - (bil(a.z).h || 0) || a.i - b.i).map(x => x.z);
}
// Bir dövrədə yalnız üç filmə baxılır. Günün eyni ilk üç filmində
// ilişməmək üçün hələ yoxlanmamış, sonra ən əvvəl yoxlanmış filmi seç.
// Eyni səviyyədə Azərbaycan dilində nüsxəsi və hazır istinadı olan öndədir.
function avtomatikSira(pool, kat, state, o, now) {
  const ilk = Math.floor(now / 86400e3) * 86400;
  const list = [];
  for (const c of pool) {
    const fayllar = nusxeler(c.m.fayllar, state.kd, o).filter(z => !z.dil || z.dil === "az");
    if (!fayllar.length) continue;
    const son = Number(state.kp?.[c.acar]?.cehd) || 0;
    const az = fayllar.some(z => (z.dil || state.kd?.[nusxeAcar(z)]?.dil) === "az");
    const yadda = state.kk?.[c.acar];
    const hazir = kataloqdan(kat, c.film) || yadda?.f;
    if (!hazir && yadda && now / 1000 - yadda.t < KK_YOX_GUN * 86400) continue;
    list.push({ ...c, m: { ...c.m, fayllar }, cehd: son >= ilk ? son : 0, sira: (az ? 0 : 2) + (hazir ? 0 : 1) });
  }
  return list.sort((a,b) => a.cehd - b.cehd || a.sira - b.sira);
}
// Yalnız təsdiqlənmiş Azərbaycan dili. Zəif tr nəticəsi az demək deyil.
const DIL_AZ_P = 0.7, DIL_MIN_SOZ = 20;
function dilHokmu(y) {
  const d = String(y?.dil || ""), p = Number(y?.dil_p) || 0;
  // Dil ayrıca ölçüləndə söz sayı yoxdur. VAD ilə ən azı 8 saniyə nitq tələb et.
  const nitq = y?.yalniz_dil === true ? Number.isFinite(y.nitq_s) && y.nitq_s >= 8 : Number(y?.soz) >= DIL_MIN_SOZ;
  if (!y?.audio || !d || !nitq) return {};
  if (d === "az") return p >= DIL_AZ_P ? { dil: "az", p } : {};
  return { dil: d, p, yad: `${d === "ru" ? "rusca" : d} (${p})` };
}
const execFileSync = (...a) => require("child_process").execFileSync(...a);
// Faylın uzunluğu və hündürlüyü (ffprobe, HLS də) → { dur, h } (oxunmayan 0).
function uzunluq(url, referer, { run = execFileSync } = {}) {
  try {
    const j = JSON.parse(String(run("ffprobe", ["-v", "error", "-headers", `User-Agent: ${UA}\r\nReferer: ${referer}\r\n`, "-rw_timeout", "30000000", "-select_streams", "v:0",
      "-show_entries", "format=duration:stream=height", "-of", "json", url], { encoding: "utf8", timeout: 90000 }) || "{}"));
    return { dur: Number(j?.format?.duration) || 0, h: Number(j?.streams?.[0]?.height) || 0 };
  } catch { return { dur: 0, h: 0 }; }
}
// Pəncərəni yüklə (kəsmədən, -c copy) → "" və ya xəta.
function parcaYukle(url, referer, bas, s, file, { run = execFileSync } = {}) {
  try {
    run("ffmpeg", ["-hide_banner", "-loglevel", "error", "-y", "-headers", `User-Agent: ${UA}\r\nReferer: ${referer}\r\n`, "-rw_timeout", "30000000",
      "-ss", String(bas), "-i", url, "-t", String(s), "-map", "0:v:0", "-map", "0:a:0?", "-c", "copy", file], { timeout: 300000, stdio: ["ignore", "ignore", "pipe"] });
    return fs.existsSync(file) && fs.statSync(file).size > 100e3 ? "" : "parça boşdur";
  } catch (e) { return String(e?.stderr || e?.message || e).replace(/\s+/g, " ").slice(0, 160); }
}
// Səhnəni parçadan kəs (dəqiq, yenidən kodlanır) → "" və ya xəta.
function sahneKes(parca, b, s, file, { run = execFileSync } = {}) {
  try {
    run("ffmpeg", ["-hide_banner", "-loglevel", "error", "-y", "-ss", b.toFixed(2), "-i", parca, "-t", (s - b).toFixed(2), "-c:v", "libx264", "-preset", "veryfast", "-crf", "20",
      "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "160k", "-movflags", "+faststart", file], { timeout: 300000, stdio: ["ignore", "ignore", "pipe"] });
    return fs.existsSync(file) && fs.statSync(file).size > 50e3 ? "" : "səhnə faylı boşdur";
  } catch (e) { return String(e?.stderr || e?.message || e).replace(/\s+/g, " ").slice(0, 160); }
}

// --- Səhnə: bütövlük ------------------------------------------------------------------------------------------------------------------
// Whisper-in hissələri (video_yazi.py hisseler: b, s, m) — faylın hamısı (KINO: 3 dəqiqəyədək).
const hisseler = (y, dur) => (Array.isArray(y?.hisseler) ? y.hisseler : []).map(h => ({ b: Number(h?.b), s: Math.min(Number(h?.s), dur), m: clean(h?.m) }))
  .filter(h => /\p{L}/u.test(h.m) && Number.isFinite(h.b) && Number.isFinite(h.s) && h.s > h.b && h.b < dur);
// Danışıq faylın sonunda cümlənin ortasında kəsilirmi (səhnə yarımçıq) → səbəb və ya "".
function sonKesik(seg, dur) {
  const z = seg.at(-1);
  if (!z || z.s < dur - 0.3) return "";
  return /[.!?…]["»”')]?$/u.test(z.m) ? "" : `danışıq faylın sonunda (${z.s.toFixed(1)} s / ${dur.toFixed(1)} s) cümlənin ortasında kəsilir — səhnə yarımçıqdır`;
}

// YouTube Shorts (sahib, 2026-12-08: «kino klipləri ≤ 59 s olsun ki, YouTube Shorts-a getsin» — «Sehrli xalat» klipi 60,5 s, hazır video 63,9 s,
// YouTube «60 saniyədən uzundur» dedi). Hazır videoda klipdən əlavə başlanğıc (LEAD_S) və sonluq (OUTRO_S + 0,3) var: klip ən çox
// KINO_SHORTS_S − əlavə. Uzun səhnə sondan təbii sərhəddə kəsilir: danışıq hissəsinin sonu (cümlə sonu öndədir) və ondan sonra fasilə.
const KINO_SHORTS_S = 59, MONTAJ_ELAVE_S = 3.6, KINO_KLIP_MAX_S = Math.round((KINO_SHORTS_S - MONTAJ_ELAVE_S) * 10) / 10;
// Azərbaycan nitqindən yalnız vaxtlar alınır. Süni 15 saniyəlik
// pəncərə sərhədi və ya ölçünün sonu danışıq fasiləsi sayılmır.
function fasileSec(y, dur, basdan = false) {
  const son = Math.min(dur, y.olculen_s);
  const aralar = y.nitq_vaxtlari;
  const yox = {yox:"kəsim üçün təbii danışıq fasiləsi tapılmadı"};
  if (!Number.isFinite(son) || !Array.isArray(aralar) || !aralar.length) return yox;
  const baslar = [0];
  let sec = null, enCoxNitq = 0;
  for (const [i,ara] of aralar.entries()) {
    if (!Array.isArray(ara)) return yox;
    const [b,s] = ara, sonra = aralar[i+1]?.[0] ?? son;
    if (![b,s,sonra].every(Number.isFinite) || b<0 || s<=b || s>son+.01 || sonra<s-.01) return yox;
    // Uzun sakit girişdən sonra ilk replikanı itirmə. Ən uzun boşluq
    // əvəzinə ən çox nitq olan bütöv hissəni seç.
    if (!basdan && !i && b>=.6) baslar.push(b-.4);
    if (sonra-s < 0.6) continue;
    const bitir = s + Math.min(0.4,(sonra-s)/2);
    for (const start of baslar) {
      const uzun = bitir-start;
      if (uzun < MIN_S || uzun > KINO_KLIP_MAX_S) continue;
      const nitq = aralar.slice(0,i+1).reduce((t,[a,z])=>t+Math.max(0,z-Math.max(a,start)),0);
      if (nitq>=8 && (nitq>enCoxNitq || (nitq===enCoxNitq && uzun<sec.s-sec.b))) {
        enCoxNitq=nitq;
        sec = {b:start, s:bitir, sebeb:"danışıq fasiləsi"};
      }
    }
    if (!basdan) baslar.push(sonra-Math.min(0.4,(sonra-s)/2));
  }
  return sec || yox;
}
function shortsKesim(seg, dur, { max = KINO_KLIP_MAX_S, min = MIN_S, fasile = 0.3 } = {}) {
  if (!(dur > max)) return null;
  const nam = [];
  seg.forEach((h, i) => {
    const son = seg[i + 1];
    const bos = !son || son.b - h.s >= fasile;
    if (h.s > max || h.s < min) return;
    const cumle = /[.!?…]["»”')]?$/u.test(h.m);
    if (bos || cumle) nam.push({ s: Math.round(Math.min(max, h.s + (bos ? Math.min(0.5, son ? (son.b - h.s) / 2 : 0.5) : 0)) * 100) / 100, cumle, bos });
  });
  if (!nam.length) return { yox: `səhnə ${Math.round(dur)} s — ${max} s-dək təbii sərhəd (cümlə sonu, fasilə) yoxdur` };
  nam.sort((a, b) => (b.cumle - a.cumle) || (b.s - a.s));
  // Cümlə sonu varsa ən gec olanı; yoxsa ən gec fasilə.
  const cum = nam.filter(x => x.cumle).sort((a, b) => b.s - a.s)[0];
  const sec = cum || nam.sort((a, b) => b.s - a.s)[0];
  return { s: sec.s, sebeb: sec.cumle ? "cümlə sonu" : "danışıq fasiləsi" };
}

// Səhnə seçimi (Gemini, yalnız mətn): pəncərənin danışıq hissələrindən ən çox SAHNE_NAMIZED bütöv səhnə namizədi (yaxşıdan pisə);
// sərhədi keçən ilk namizəd götürülür → { b, s, bas, son } və ya səbəb. Bir sorğu — qısa səhnə seçilsə də növbəti namizəd yoxlanır.
const SAHNE_NAMIZED = 3;
const SAHNE_PROMPT = `Köhnə Azərbaycan filmi "{ad}" ({il}), rejissor {rejissor}. Filmin {deq}-ci dəqiqəsindən {s} saniyəlik parçanın danışığı
(Whisper, səhv eşidilmiş söz ola bilər), nömrələnmiş hissələr, vaxtı parçanın başından saniyə ilə [başı–sonu]:
{hisseler}
Bu parçadan sosial şəbəkə üçün bütöv səhnələr seç: dialoq və ya mahnı əvvəlindən sonuna qədər, ortada başlamır və qırılmır, təkbaşına
anlaşılır, maraqlıdır (yumor, məşhur replika, mahnı, gözəl an).
Uzunluq: səhnənin son hissəsinin SONU ilə ilk hissəsinin BAŞI arasındakı fərq ən az {min} saniyə, ən çox {max} saniyə olmalıdır; ən yaxşısı
30–90 saniyədir. {min} saniyədən qısa səhnə qəbul olunmur — qısa dialoqu qonşu hissələrlə birlikdə bütöv epizod kimi götür.
Siyasi (dövlət, partiya, inqilab, rəhbər, təbliğat), müharibə, döyüş, qan, ölüm, işgəncə, dini və milli ədavət səhnəsi seçmə.
Ən çox {n} səhnə ver, ən yaxşısı birinci. Belə səhnə yoxdursa "sahneler": [].
Yalnız JSON qaytar: {"sahneler": [{"bas": ilk hissənin nömrəsi, "son": son hissənin nömrəsi, "sebeb": "qısa izah"}], "sebeb": "səhnə yoxdursa səbəbi"}`;
// Hissə nömrələri → sərhəd: başdan 0,5 s əvvəl, sondan 1 s sonra (qonşu hissəyə girmədən) → { b, s } (saniyə) və ya səbəb.
function sahneSerhed(seg, bas, son, dur) {
  if (!(Number.isInteger(bas) && Number.isInteger(son) && bas >= 1 && son >= bas && son <= seg.length)) return { yox: `hissə nömrəsi səhvdir (${bas}–${son})` };
  const ev = seg[bas - 2], so = seg[son], b = Math.max(ev ? ev.s : 0, seg[bas - 1].b - 0.5, 0), s = Math.min(so ? so.b : dur, seg[son - 1].s + 1, dur);
  if (s - b < MIN_S || s - b > MAX_S) return { yox: `səhnə ${Math.round((s - b) * 10) / 10} s (${MIN_S}–${MAX_S} s olmalıdır)` };
  if (s >= dur - 0.3 && !/[.!?…]["»”')]?$/u.test(seg[son - 1].m)) return { yox: "səhnə parçanın sonunda cümlənin ortasında kəsilir" };
  return { b: Math.round(b * 100) / 100, s: Math.round(s * 100) / 100 };
}
// Qısa səhnə (< MIN_S) fasiləsiz dialoqun içindədirsə: qonşu hissə (aradakı fasilə ≤ GEN_FASILE s) əlavə olunur — yaxın tərəf öndə —
// səhnə USTUN_MIN-ə çatana və ya fasiləsiz qonşu qalmayana qədər. → { bas, son } (hissə nömrələri) və ya null.
const GEN_FASILE = 3;
function sahneGenislet(seg, bas, son, dur) {
  if (!(Number.isInteger(bas) && Number.isInteger(son) && bas >= 1 && son >= bas && son <= seg.length)) return null;
  let a = bas, b = son;
  const uz = () => seg[b - 1].s - seg[a - 1].b;
  if (uz() >= MIN_S) return null;
  while (uz() < USTUN_MIN) {
    const ev = a > 1 ? seg[a - 1].b - seg[a - 2].s : Infinity, so = b < seg.length ? seg[b].b - seg[b - 1].s : Infinity;
    if (Math.min(ev, so) > GEN_FASILE) break;
    if (so <= ev) b++; else a--;
    if (seg[b - 1].s - seg[a - 1].b > MAX_S) return null;
  }
  return uz() + 1 >= MIN_S && (a !== bas || b !== son) ? { bas: a, son: b } : null;
}
async function sahneSec(film, seg, bas, dur, { env = process.env, fetch: f = globalThis.fetch, log = console.log, gemini = VS.gemini } = {}) {
  if (!env.GEMINI_API_KEY) return { gec: "GEMINI_API_KEY yoxdur" };
  if (seg.length < 2) return { yox: "pəncərədə danışıq və ya mahnı azdır" };
  const p = SAHNE_PROMPT.replace("{ad}", () => film.ad).replace("{il}", String(film.il)).replace("{rejissor}", () => (film.rejissor || []).join(", "))
    .replace("{deq}", String(Math.floor(bas / 60) + 1)).replace("{s}", String(Math.round(dur))).replaceAll("{min}", String(MIN_S)).replace("{max}", String(MAX_S))
    .replace("{n}", String(SAHNE_NAMIZED)).replace("{hisseler}", () => seg.map((h, i) => `${i + 1}. [${h.b.toFixed(1)}–${h.s.toFixed(1)}] ${h.m}`).join("\n"));
  const raw = await gemini(p, env.GEMINI_API_KEY, f, log, env, { kes: true });
  if (raw == null) return { gec: "Gemini cavab vermir" };
  let j = null;
  try { j = JSON.parse(String(raw).replace(/^```(?:json)?\s*|\s*```$/g, "")); } catch {}
  if (!j || typeof j !== "object") return { yox: "səhnə seçimi: cavab JSON deyil" };
  // Köhnə biçim ({var, bas, son}) də qəbul olunur.
  const nz = (Array.isArray(j.sahneler) ? j.sahneler : j.var === true ? [j] : []).filter(x => x && typeof x === "object").slice(0, SAHNE_NAMIZED);
  if (!nz.length) return { yox: `pəncərədə uyğun səhnə yoxdur${clean(j.sebeb) ? ` (${clean(j.sebeb).slice(0, 120)})` : ""}` };
  const redd = [];
  for (const x of nz) {
    const r = sahneSerhed(seg, Number(x.bas), Number(x.son), dur);
    if (!r.yox) return { ...r, bas: Number(x.bas), son: Number(x.son), sebeb: clean(x.sebeb).slice(0, 160) };
    redd.push(`${x.bas}–${x.son}: ${r.yox}`);
  }
  // Hamısı qısadırsa: namizəd fasiləsiz dialoqun qonşu sətirləri ilə böyüdülür (sahneGenislet); bütövlüyü metnYaz kadrlarla yoxlayır.
  for (const x of nz) {
    const g = sahneGenislet(seg, Number(x.bas), Number(x.son), dur);
    if (!g) continue;
    const r = sahneSerhed(seg, g.bas, g.son, dur);
    if (!r.yox) return { ...r, bas: g.bas, son: g.son, sebeb: `${clean(x.sebeb).slice(0, 120)} (qonşu sətirlərlə ${x.bas}–${x.son} → ${g.bas}–${g.son})` };
  }
  return { yox: `${nz.length} namizədin heç biri keçmədi (${redd.join("; ")})` };
}

const PROMPT = `Sən 8ulduz.az saytının video redaktorusan. Köhnə Azərbaycan filmindən bir səhnəni Instagram, Facebook, YouTube və TikTok üçün
hazırlayırıq: filmin öz səsi gedir, diktor yoxdur, ekranda altyazı yoxdur. Film: "{ad}" ({il}), rejissor {rejissor}.
Səhnənin yeri: {metn}
{kadr_qayda}
Danışığın avtomatik yazısı (Whisper, səhv eşidilmiş söz ola bilər; yalnız səhnəni anlamaq üçün — ekrana çıxmır), vaxtı saniyə ilə:
{hisseler}
Tapşırıq:
- "uygun": false — səhnə siyasi (dövlət, partiya, inqilab, rəhbər, təbliğat), müharibə və ya döyüş (atışma, cəbhə, əsgər döyüşü),
  qan, ölüm, işgəncə, dini mübahisə, milli ədavət, ədəbsiz zarafat haqqındadırsa. "siyasi" və "muharibe" sahələrini ayrıca da ver.
- "yumor": true — səhnə gülməli, yumorludur.
- "butov": false — səhnə yarımçıqdır: dialoq və ya hadisə ortada başlayır və ya ortada qırılır. Əmin deyilsənsə true.
- "basliq": 25–55 simvol (ekranda ən çox 2 sətir), azərbaycanca: filmin adı dırnaqda və kadrda kim nə edir — başlıq FEİLLƏ bitir («… söhbət edir», «… qaçır»;
  «… söhbəti», «… müzakirə etməsi» kimi feilsiz başlıq olmaz). Uydurma yox.
- "kadr_cumleleri": 3 cümlə, azərbaycanca (hər biri ayrıca yoxlanır, mətnə təsdiqlənən ilk 2-si düşür) — paylaşım mətni YALNIZ bunlardan qurulur. Hər cümlə kadrlarda AÇIQ GÖRÜNƏN şeyi təsvir
  edir (kim var, harada, nə edir); "kadr" — bu cümlənin göründüyü kadrların nömrələri. Kadrda görünməyən hərəkət (məs. «siqaret
  çəkirlər», «yemək yeyirlər» — kadrda yoxdursa) və danışığın məzmunu yazılmır. Filmin adını, ilini, janrını, süjetini, aktyorun və
  personajın adını yazma — istinad (film, il, rejissor) ayrıca əlavə olunur. Qohumluq (ata, ana, oğul, qardaş, bacı, ər, arvad, nənə,
  baba, valideyn, övlad …) kadrda görünmür — başlıqda və mətndə yazma, görünüşlə yaz: kişi, qadın, qız, oğlan, uşaq. Duruş və hərəkət
  feli («oturub», «dayanıb», «qaçır» …) cümlədəki HƏR adama aid olmalıdır: biri oturub, biri ayaq üstədirsə, belə yaz.
  Hal dəyişən hərəkəti («çıxarır», «geyinir», «açır», «götürür», «verir» …) yalnız əvvəlki və sonrakı hal kadrlarda ardıcıl görünəndə
  yaz; iki hərəkəti «-araq» ilə birləşdirmə — görünən halı yaz («qadın plaşı əlində tutur»).
  Qiymətləndirmə və janr sözü yazma: «klassik», «unudulmaz», «şedevr», «parodiya», «komediya», «maraqlı», «təsirli», «səmimi»,
  «həyəcanlı», «gərgin», «yumorlu», «komik», «gülməli», «məşhur», «sevimli», «tamaşaçı», «izləyici» kimi sözlər mətndə və başlıqda
  olmur. Hər sözü düzgün orfoqrafiya ilə, lüğətdə olan sözlərlə yaz.
  Başlıqda və mətndə ölkə, şəhər, rayon və dövlət adamı adı yazma, «Azərbaycan» sözünü və studiyanın adını yazma (saytın xarici
  mənbə qaydası). Rəqəm yazma. Söyüş, @hesab, heşteq, keçid yox.
- "etiket": 2–3 azərbaycanca heşteq (# işarəsiz), məsələn kino, azərbaycankinosu.
Yalnız JSON qaytar: {"uygun": true, "siyasi": false, "muharibe": false, "yumor": false, "butov": true, "sebeb": "", "basliq": "...",
"kadr_cumleleri": [{"c": "...", "kadr": [1, 2]}], "etiket": []{kadr_json}}`;
const KADR_QAYDA = `Aşağıda səhnənin {n} kadrı var (əvvəlindən sonuna). Bu film kadrıdır — "yayim" sahəsini false yaz. Uşaq aktyorun
filmdəki rolu real hadisə deyil — "usaq" sahəsini false yaz; "usaq_zorakiliq" isə filmdə də yoxlanır. Qalan sahələr:
${VQ.KADR_SETIRLER}
Filmdə səhnələşdirilmiş olsa da eyni qayda (iş 47692200397, «Qaraca qız» 14:22 — ayı adama hücum edir, qız ayıdan qaçıb gizlənir,
öldürülmüş ayı yerdə uzanır; kadr hökmü keçmişdi):
- "usaq_zorakiliq": true — uşağı heyvan və ya adam qovursa, uşaq qaçıb gizlənirsə, uşaq hücum və ya ölüm təhlükəsindədirsə.
- "qan": true — heyvanın və ya adamın hücumu ilə yıxılıb qışqıran, yaralanan adam (ağır yaralı); öldürülmüş insan və ya heyvan yerdə
  uzanırsa (meyit); öldürmə anı.`;
function promptOf(c, film, seg, n) {
  return PROMPT.replace("{ad}", () => film.ad).replace("{il}", String(film.il)).replace("{rejissor}", () => (film.rejissor || []).join(", "))
    .replace("{metn}", () => c.metn.slice(0, 600) || "(yoxdur)").replace("{kadr_qayda}", () => (n ? KADR_QAYDA.replace("{n}", String(n)) : ""))
    .replace("{hisseler}", () => (seg.length ? seg.map((h, i) => `${i + 1}. [${h.b.toFixed(1)}–${h.s.toFixed(1)}] ${h.m}`).join("\n") : "(danışıq mətnə çevrilməyib, sözləri təxmin etmə)"))
    .replace("{kadr_json}", () => (n ? `, ${VQ.KADR_JSON}` : ""));
}
const kadrParts = (prompt, jpg) => [{ text: prompt }, ...jpg.flatMap((b, i) => [{ text: `Kadr ${i + 1}:` }, { inline_data: { mime_type: "image/jpeg", data: Buffer.from(b).toString("base64") } }])];
// Qaydanı pozan ilk cümlə (jurnal üçün: hansı söz düşdüyü görünsün).
const pozanCumle = (t, a, policy) => { const c = t.split(/(?<=[.!?…:])\s+/u).find(x => policy({ ...a, title: x, summary: x })); return c ? ` («${c.slice(0, 100)}»)` : ""; };
// Paylaşım mətninin şablonu (koordinator, 2026-12-06; «O qızı tapın»: «Klassik ekran əsərinin bu parodiyası…», «Qaraca qız»: «…tamaçılara
// unudulmaz təəssürat bağışlayır» — mənbədə olmayan janr iddiası, qiymətləndirmə, yazı səhvi): mətn = səhnənin təsviri (1–2 cümlə) +
// istinad (kredit, kodla). Janr, qiymətləndirmə və tamaşaçıya müraciət sözü başlıqda da, mətndə də olmur; mətndə film, il, rəqəm olmur —
// filmin adı və ili yalnız istinaddadır (mənbənin məlumatı). Pozan səhnə atılır, növbəti götürülür.
const KINO_JANR = /(?<!\p{L})(parodiya|komediya|melodram|dram|triller|faciə|vodevil|operetta|satira|epopeya|janr)\p{L}*/iu;
const KINO_DEYER = /(?<!\p{L})(klassik|unudulmaz|şedevr|incisi|inciləri|əfsanəvi|möhtəşəm|maraqlı|təsirli|duyğulu|həyəcanl|dinamik|unikal|sevimli|məşhur|ölməz|bənzərsiz|heyranedici|valehedici|mükəmməl|möcüz|təəssürat|bəxş|izləyici|tamaşaçı|gözəl|səmimi|gərgin|yumor|komik|gülməli|əyləncəli|ən yaxşı)\p{L}*/iu;
const KINO_ISTINAD = /(?<!\p{L})(film|kino|ekran əsər|rejissor|studiya)\p{L}*|\d/iu;
const KINO_CUMLE = 2, KINO_METN_MAX = 400;
const cumleler = t => String(t ?? "").split(/(?<=[.!?…])\s+/u).filter(x => /\p{L}/u.test(x));
function sablonPozur(title, text) {
  const j = KINO_JANR.exec(`${title} ${text}`), d = KINO_DEYER.exec(`${title} ${text}`), i = KINO_ISTINAD.exec(text);
  const cumle = cumleler(text).length;
  return j ? `janr sözü «${j[0]}» (janr yalnız mənbədən; şablon: səhnənin təsviri + istinad)` : d ? `qiymətləndirmə sözü «${d[0]}» (şablon: səhnənin təsviri + istinad)`
    : i ? `mətndə «${i[0]}» — film, il və rəqəm yalnız istinaddadır` : cumle > KINO_CUMLE ? `mətn ${cumle} cümlə (şablon: təsvir ən çox ${KINO_CUMLE} cümlə)`
    : text.length > KINO_METN_MAX ? `mətn ${text.length} simvol` : "";
}
// Kino yazısında naməlum söz qalmır (koordinator, 2026-12-06: «tamaçılara»; «O qızı tapın» səs yazısında «Qızılərdən döndü, volqa da
// durmuşdu!»): dil qapısı naməlum sözü (YUMSAQ_MAX-a qədər) və lüğətdə olmayan böyük hərfli sözü (ad) buraxır; kino yazısı — başlıq,
// mətn — buraxmır: lüğətdə və ad siyahısında olmayan söz, böyük hərflə başlasa da, ad sayılmır. İstisna yalnız
// filmin adı və rejissorun adıdır (istinaddan; «Arşın», «Arşını» — ən çox 4 hərflik şəkilçi ilə; «qızı» → «Qızılərdən» deyil). Səbəb «dil:»-dir: VS.dilDovresi onu bir dəfə düzəlişə göndərir;
// düzəlməsə səhnə getmir.
const NAMELUM_NOV = new Set(["namelum", "yazi", "ad"]);
function yaziSehvi(title, text, film = null) {
  const D = dil();
  if (process.env.VIDEO_DIL_QAPI === "0" || !DY.varmi(D.kod)) return "";
  const loc = D.locale || "az", lc = w => String(w).toLocaleLowerCase(loc);
  const istinad = `${film?.ad || ""} ${(film?.rejissor || []).join(" ")}`.split(/[^\p{L}]+/u).filter(w => w.length >= 3).map(lc);
  let r;
  try { r = DY.metnYoxla({ basliq: title, metn: text, menbe: istinad.join(" ") }, { dil: D.kod }); } catch (e) { return `dil: yoxlama alınmadı (${String(e?.message || e).slice(0, 80)})`; }
  const x = r.subheli.find(q => NAMELUM_NOV.has(q.nov) && !istinad.some(w => lc(q.soz).startsWith(w) && q.soz.length - w.length <= 4));
  return !r.kecir ? `dil: ${r.sebeb}` : x ? `dil: «${x.soz}» — ${DY.NOV_AD?.[x.nov] || "lüğətdə yoxdur"} (kino yazısında naməlum söz olmur)` : "";
}
// Başlıq feillə bitir (koordinator, 2026-12-06: «"O qızı tapın" filmində şahidlərin hadisəni müzakirə etməsi»): dırnaqdakı film adı
// çıxandan sonra son söz dil-yoxla.cjs-in təhlilində zaman/şəkil şəkilçili feil formasıdır (edir, qaçır, getdi, gəlib, danışacaq …);
// feildən düzələn isim və sifət («etməsi», «edən», «etmək») və isim («söhbəti») keçmir.
const FEIL_EK = new Set(["ır", "ir", "ur", "ür", "yır", "yir", "yur", "yür", "dı", "di", "du", "dü", "tı", "ti", "tu", "tü", "ıb", "ib", "ub", "üb", "yıb", "yib",
  "yub", "yüb", "mış", "miş", "muş", "müş", "acaq", "əcək", "yacaq", "yəcək", "sın", "sin", "sun", "sün", "malı", "məli", "dır", "dir", "dur", "dür"]);
const FEIL_AR = new Set(["ar", "ər", "yar", "yər"]);
const FEIL_SON = /(?:[dt][ıiuü]|y?[ıiuü]r|y?[ıiuü]b|m[ıiuü]ş|y?acaq|y?əcək|malı|məli)$/u;
const ADLAS_EK = new Set(["ma", "mə", "maq", "mək", "an", "ən", "yan", "yən", "dıq", "dik", "duq", "dük", "ış", "iş", "uş", "üş", "mağ", "məy"]);
function basliqFeil(title) {
  const D = dil();
  if (process.env.VIDEO_DIL_QAPI === "0" || !DY.varmi(D.kod)) return "";
  const t = String(title || "").replace(/«[^»]*»|"[^"]*"|“[^”]*”/gu, " "), w = (t.match(/\p{L}+/gu) || []).at(-1) || "";
  if (!w) return "başlıqda feil yoxdur";
  let y = null;
  try { y = DY.yol(DY.lugat(D.kod), DY.lowerAz(w)); } catch {}
  if (!y?.length) return `başlıq feillə bitmir — son söz «${w}» tanınmır`;
  const kok = String(y[0]), ek = y.slice(1).map(x => String(x).replace(/^\+/, ""));
  // Lüğət bəzi feil formalarını bütöv söz kimi saxlayır («gəldi», «qaçdı», «gəlir» — ad): kökdən sonra yalnız cəm şəkilçisi varsa,
  // kökün sonu feil şəkilçisi ilə yoxlanır.
  const butov = ek.every(e => e === "lar" || e === "lər") && FEIL_SON.test(kok.replace(/\(.*$/, ""));
  const feil = !ek.some(e => ADLAS_EK.has(e)) && (butov || ek.some(e => FEIL_EK.has(e)) || (/\(fel\)/.test(kok) && ek.some(e => FEIL_AR.has(e))));
  return feil ? "" : `başlıq feillə bitmir («${w}»: ${y.join(" ")}) — kadrda kim nə edir, feillə yazılmalıdır`;
}
// Başlıq və mətnin qaydası → səbəb və ya "".
function metnQaydasi(t, { policy, film, D = dil() }) {
  const kenar = D.x?.kenar ? new RegExp(D.x.kenar, "iu") : null;
  const a = { id: "kino", kind: "kino", title: t.slice(0, 160), summary: t, source: "kino", sourceUrl: "", category: "" };
  return D.re.yadHerf?.test(t) ? "yad hərf" : /@|#|https?:/.test(t) ? "@hesab, heşteq və ya keçid" : policy(a) ? `xarici mənbə qaydasından keçmir${pozanCumle(t, a, policy)}`
    : VK.muxalifetMetn(t) ? "müxalifət" : kenar?.test(t) ? "qan və ya meyit sözü" : VHS.QUMAR.test(t) ? "qumar və ya mərc" : VQ.yoxla(t, D) || "";
}
// Kadr yoxlayıcısı (koordinator, 2026-12-06 — «O qızı tapın»: «İnsanlar gecə vaxtı küçədə qaçırlar», kadr 3–4-də adamlar dayanıb;
// «Qaraca qız»: «İnsanlar ağaclıqda söhbət edir», kadr 4–5-də uzaq fiqurlar): mətni yazan sorğu cümlənin kadrını özü göstərir, bu isə
// təsdiq deyil. Ayrıca bir sorğu (+1 Gemini) başlığı və hər cümləni öz kadrları ilə yoxlayır; hərəkət feli (qaçır, döyür, mübahisə edir,
// söhbət edir …) yalnız kadrda aydın görünəndə qalır. Təsdiqlənməyən cümlə silinir; başlıq təsdiqlənməsə səhnə getmir. Sorğu alınmasa
// (pay bitib, cavab yoxdur, JSON deyil) mətn getmir — yalnız başlıq və film istinadı qalır ({ gec }).
const KADR_YOXLA = `Sən 8ulduz.az saytının kadr yoxlayıcısısan. Köhnə filmin səhnəsindən kadrlar və onlar haqqında iddialar verilir. Hər iddia
üçün yalnız göstərilən kadrlara bax və qərar ver: iddia bu kadrlarda AÇIQ GÖRÜNÜRMÜ?
- Kim (qız, kişi, iki qadın …), harada (otaq, küçə, bağ …) — kadrda aydın görünürsə ok.
- Hərəkət feli (qaçır, yeriyir, döyür, vurur, mübahisə edir, söhbət edir, danışır, gülür, ağlayır, rəqs edir, siqaret çəkir, yeyir …) —
  yalnız kadrda aydın görünəndə ok: qaçan adam qaçış pozasındadır, danışan adamlar üz-üzədir və yaxından görünür. Dayanan adamlar
  «qaçır» deyil. Uzaqdan görünən kiçik fiqurlar üçün hərəkət və danışıq təsdiqlənmir.
- Səs, danışığın məzmunu, hiss, niyyət, səbəb kadrdan bilinmir — belə iddia ok deyil.
- Qrup haqqında iddia («insanlar qaçırlar») — kadrdakı adamların çoxu o vəziyyətdədirsə ok; biri yeriyir, qalanı dayanırsa ok deyil.
- Duruş və hərəkət feli (oturub, dayanıb, ayaq üstədir, uzanıb, qaçır, gəzir, yeriyir, danışır …) cümlədəki HƏR subyekt üçün ayrıca
  yoxlanır: «kişi ilə qız oturub danışır» — kişi oturub VƏ qız oturub. Kişi oturub, qız ayaq üstədirsə ok: false. "subyektler" — iddiadakı
  hər subyekt (kim), cümlənin ona aid etdiyi hal, bu halın kadrda görünüb-görünmədiyi ("gorunur") və sübut kadrları. Yalnız cümlədə
  YAZILAN hal yoxlanır: «kişi ilə qız söhbət edir» — duruş yazılmayıb, oturub-durmaları fərq etmir; üz-üzə danışırlarsa ok.
- Qohumluq (ata, ana, oğul, qardaş, bacı, ər, arvad, nənə, baba, valideyn, övlad …) kadrdan bilinmir — belə iddia ok deyil.
- Dəyişmə feli (çıxarır, soyunur, geyinir, taxır, açır, bağlayır, götürür, qoyur, verir, alır, uzadır, oturur, qalxır — «-araq/-ərək»,
  «-ıb» formasında da) — iddiadakı HƏR belə hərəkət "hereketler"-də ayrıca: "evvel" — hərəkətdən əvvəlki hal və onun kadrları, "sonra" —
  sonrakı hal və onun kadrları; əvvəlki kadr sonrakından ƏVVƏL gəlir. Hərəkətin özü və ya aydın nəticəsi kadrların ardıcıllığında
  görünməlidir. Ardıcıllıq tərsdirsə «gorunur»: false (plaş əvvəl əldə, sonra əyində — bu «geyinir»dir, «çıxarır» deyil). Feili bağlama
  ilə qoşulan hər hərəkət («… çıxararaq … göstərir») ayrıca yoxlanır; biri görünmürsə ok: false.
- Şübhədə ok: false.
Əvvəl HƏR kadrı ayrıca, qısa (ən çox 15 söz) təsvir et ("kadrlar"): kadrda kim var, nə qədər yaxındır, hər biri nə vəziyyətdədir (dayanır, oturur, yeriyir,
qaçır, üz-üzə danışır …), əşyalar haradadır (paltar əyində və ya əldə, qapı açıq və ya bağlı). Sonra hər iddianı yalnız bu təsvirlərə görə yoxla: "kadr" — iddianın AÇIQ göründüyü kadrların nömrələri
(sübut); sübut kadrı yoxdursa ok: false.
İddialar:
{iddialar}
Yalnız JSON qaytar: {"kadrlar": [{"k": 1, "tesvir": "..."}], "iddialar": [{"n": 1, "ok": true, "kadr": [1], "sebeb": "qısa səbəb",
"subyektler": [{"s": "kişi", "hal": "oturub danışır", "gorunur": true, "kadr": [1]}],
"hereketler": [{"hereket": "qapını açır", "evvel": {"hal": "qapı bağlıdır", "kadr": [1]}, "sonra": {"hal": "qapı açıqdır", "kadr": [2]}, "gorunur": true}]}]}`;
// Dəyişmə feli (sahib, 2026-12-07 — A, «O qızı tapın» 17:50: «Qadın plaşını çıxararaq kişiyə göstərir» yoxlayıcıdan keçdi; kadrda 0–2 s
// plaş qadının əlindədir, 7 s-dən əynindədir — geyinir, 25–28 s qolunu kişiyə uzadır). Hal dəyişən hərəkət bir kadrdan sübut olunmur:
// əvvəlki və sonrakı hal öz kadrları ilə, ardıcıllıqla görünməlidir — #738-in qaydası (video-qayda.cjs UYGUN_SETIRLER: «hərəkətin özü və
// ya aydın nəticəsi»), eyni yoxlayıcı sorğusunda (yeni Gemini sorğusu yoxdur). Kod iddiada belə feli özü tapır (model buraxsa da) və
// yoxlayır: "hereketler"-də həmin feil var, "gorunur" true, əvvəl və sonra kadrları iddianın kadrlarındandır və əvvəl < sonra; yoxlayıcının
// öz təsvirində (kadrlar, hal) əks hərəkət və ya əks hal yoxdur (çıxarır ↔ geyinir; sonra «əynindədir»). Biri pozulursa iddia keçmir.
const DEYISME = [
  { re: /(?<!\p{L})(?:çıxar|soyun)\p{L}*/iu, zidd: /(?<!\p{L})(?:geyin\p{L}*|tax(?:ır|ıb|araq|dı)\p{L}*)/iu, sonraYox: /əynin(?:də|ə)|geyinib|üstündədir/iu, evvelYox: /(?<!\p{L})əlin(?:də|ə)/iu },
  { re: /(?<!\p{L})(?:geyin|tax(?:ır|ıb|araq|dı))\p{L}*/iu, zidd: /(?<!\p{L})(?:çıxar|soyun)\p{L}*/iu, sonraYox: /(?<!\p{L})əlin(?:də|ə)|çıxarıb/iu, evvelYox: /əynin(?:də|ə)|geyinib/iu },
  { re: /(?<!\p{L})aç(?:ır|ıb|araq|dı|acaq)\p{L}*/iu, zidd: /(?<!\p{L})(?:bağla(?:yır|yıb|yaraq|dı)|ört(?:ür|üb|ərək|dü))\p{L}*/iu, sonraYox: /(?<!\p{L})(?:bağlı|qapalı|örtülü)/iu, evvelYox: /(?<!\p{L})açıq/iu },
  { re: /(?<!\p{L})(?:bağla(?:yır|yıb|yaraq|dı)|ört(?:ür|üb|ərək|dü))\p{L}*/iu, zidd: /(?<!\p{L})aç(?:ır|ıb|araq|dı)\p{L}*/iu, sonraYox: /(?<!\p{L})açıq/iu, evvelYox: /(?<!\p{L})(?:bağlı|qapalı)/iu },
  { re: /(?<!\p{L})götür\p{L}*/iu, zidd: /(?<!\p{L})(?:qoy(?:ur|ub|araq|du)|yerə at)\p{L}*/iu, sonraYox: /(?<!\p{L})(?:yerdə|masanın üstündə)/iu, evvelYox: /(?<!\p{L})əlin(?:də|ə)/iu },
  { re: /(?<!\p{L})qoy(?:ur|ub|araq|du)\p{L}*/iu, zidd: /(?<!\p{L})götür\p{L}*/iu, sonraYox: /(?<!\p{L})əlin(?:də|ə)/iu, evvelYox: null },
  { re: /(?<!\p{L})ver(?:ir|ib|ərək|di)\p{L}*/iu, zidd: /(?<!\p{L})al(?:ır|ıb|araq|dı)(?!\p{L})/iu, sonraYox: null, evvelYox: null },
  { re: /(?<!\p{L})al(?:ır|ıb|araq|dı)(?!\p{L})/iu, zidd: /(?<!\p{L})ver(?:ir|ib|ərək|di)\p{L}*/iu, sonraYox: null, evvelYox: null },
  { re: /(?<!\p{L})(?:uzad(?:ır|ıb|araq)|uzatdı)\p{L}*/iu, zidd: /geri çək\p{L}*/iu, sonraYox: null, evvelYox: null },
  { re: /(?<!\p{L})otur(?:ur|araq|du)\p{L}*/iu, zidd: /(?<!\p{L})(?:qalx\p{L}*|ayağa dur\p{L}*)/iu, sonraYox: /ayaq üstə|(?<!\p{L})dayan(?:ır|ıb)/iu, evvelYox: null },
  { re: /(?<!\p{L})(?:qalx\p{L}*|ayağa dur\p{L}*)/iu, zidd: /(?<!\p{L})otur(?:ur|araq|du)\p{L}*/iu, sonraYox: /(?<!\p{L})otur(?:ub|ur)/iu, evvelYox: /ayaq üstə/iu },
];
// İddia (x: { c, k }), yoxlayıcının cavabı (r), kadr təsvirləri (Map: nömrə → təsvir) → səbəb və ya "".
function deyismeHokmu(x, r, tesvir) {
  const c = String(x.c || "").replace(/«[^»]*»|"[^"]*"|“[^”]*”/gu, " ");
  const lazim = DEYISME.map(d => ({ d, m: d.re.exec(c) })).filter(o => o.m);
  if (!lazim.length) return "";
  const hl = (Array.isArray(r?.hereketler) ? r.hereketler : []).filter(h => h && typeof h === "object");
  const kd = v => (Array.isArray(v?.kadr) ? v.kadr : []).map(Number).filter(n => x.k.includes(n));
  const oz = x.k.map(n => tesvir.get(n) || "").join(" ");
  for (const { d, m } of lazim) {
    const f = m[0], h = hl.find(y => d.re.test(String(y.hereket || "")));
    if (!h) return `«${f}» — hərəkətin əvvəli və sonrası göstərilməyib`;
    if (h.gorunur !== true) return `«${f}» kadrda görünmür`;
    const e = kd(h.evvel), s = kd(h.sonra);
    if (!e.length || !s.length) return `«${f}» — əvvəlki və sonrakı halın sübut kadrı yoxdur`;
    if (Math.max(...e) >= Math.min(...s)) return `«${f}» — əvvəlki hal (kadr ${e.join(", ")}) sonrakından (kadr ${s.join(", ")}) əvvəl deyil`;
    const ev = clean(h.evvel?.hal), so = clean(h.sonra?.hal), z = `${oz} ${ev} ${so} ${clean(h.hereket)}`.match(d.zidd);
    if (z) return `«${f}» — yoxlayıcının təsvirində əks hərəkət «${z[0]}»`;
    const sy = d.sonraYox && so.match(d.sonraYox), ey = d.evvelYox && ev.match(d.evvelYox);
    if (sy) return `«${f}» — sonrakı hal «${so.slice(0, 60)}» bu hərəkətin nəticəsi deyil`;
    if (ey) return `«${f}» — əvvəlki hal «${ev.slice(0, 60)}» bu hərəkətdən əvvəlki hal deyil`;
  }
  return "";
}
async function kadrYoxla(title, kc, jpg, { gemini, env, f, log }) {
  const hamisi = [...Array(jpg.length).keys()].map(i => i + 1);
  const idd = [{ c: title, k: hamisi, b: true }, ...kc];
  const metn = idd.map((x, i) => `[${i + 1}] ${x.b ? "başlıq (filmin adı dırnaqda — onu yoxlama)" : "cümlə"}; kadrlar ${x.k.join(", ")}: «${x.c}»`).join("\n");
  // Cavab JSON deyilsə (iş 47690858873: lite modelin cavabı oxunmadı, səhnə mətnsiz qaldı) bir dəfə də soruşulur; jurnala cavabın başı
  // və sonu yazılır ki, səbəb (kəsilmə, dırnaq) görünsün.
  let j = null;
  for (let cehd = 1; cehd <= 2 && !j; cehd++) {
    const raw = await gemini(kadrParts(KADR_YOXLA.replace("{iddialar}", () => metn), jpg), env.GEMINI_API_KEY, f, log, env, cehd === 1 ? { kes: true } : {});   // keş: eyni səhnə təkrar yoxlananda (gec → növbəti dövrə) sorğu getmir
    if (raw == null) return { gec: "kadr yoxlayıcısı cavab vermədi" };
    const t = String(raw).replace(/^```(?:json)?\s*|\s*```$/g, "");
    try { j = JSON.parse(t); } catch { try { j = JSON.parse(t.slice(t.indexOf("{"), t.lastIndexOf("}") + 1)); } catch {} }
    if (!Array.isArray(j?.iddialar) || !j.iddialar.length) {
      j = null;
      log(`kino: kadr yoxlayıcısının cavabı JSON deyil (${cehd}-ci cəhd, ${t.length} simvol): «${t.slice(0, 80)}» … «${t.slice(-80)}»`);
    }
  }
  const ok = new Map((j ? j.iddialar : []).map(x => [Number(x?.n), x]));
  if (!ok.size) return { gec: "kadr yoxlayıcısının cavabı JSON deyil" };
  // Hökm yalnız sübutla: cavabdakı "kadr" iddianın öz kadrlarından birini göstərməlidir (iş 47673992358: «İnsanlar binanın qarşısında
  // qaçırlar» sübutsuz təsdiqləndi, kadr 3–4-də adamlar dayanıb).
  const subut = (x, r) => (Array.isArray(r?.kadr) ? r.kadr : []).map(Number).some(n => x.k.includes(n));
  // Subyekt-subyekt (koordinator, 2026-12-06 — «Qaraca qız» 31:35: «Otaqda ata ilə qız oturub danışır», kadr 25–36 s-də kişi oturub,
  // qız masanın yanında ayaq üstədir): hər subyektin halı öz sübut kadrı ilə görünməlidir; biri görünmürsə və ya subyektlər
  // göstərilməyibsə iddia keçmir — model ümumi «ok» yazsa da.
  const subyekt = (x, r) => {
    const sy = Array.isArray(r?.subyektler) ? r.subyektler : [];
    if (!sy.length) return "subyektlər göstərilməyib";
    const pis = sy.find(y => y?.gorunur !== true || !subut(x, y));
    return pis ? `«${clean(pis?.s).slice(0, 30) || "?"}» üçün «${clean(pis?.hal).slice(0, 40) || "?"}» kadrda görünmür` : "";
  };
  const tm = new Map((Array.isArray(j?.kadrlar) ? j.kadrlar : []).map(x => [Number(x?.k), clean(x?.tesvir)]));
  const hokm = idd.map((x, i) => { const r = ok.get(i + 1), sb = subut(x, r), sy = r?.ok === true && sb ? subyekt(x, r) || deyismeHokmu(x, r, tm) : "";
    return { ...x, ok: r?.ok === true && sb && !sy, sebeb: r?.ok === true && !sb ? "sübut kadrı göstərilməyib" : sy || clean(r?.sebeb).slice(0, 120) }; });
  const tesvir = (Array.isArray(j?.kadrlar) ? j.kadrlar : []).map(x => `${Number(x?.k)}: ${clean(x?.tesvir).slice(0, 140)}`).join(" | ");
  if (tesvir) log(`kino: kadr yoxlayıcısı — kadrlar: ${tesvir}`);
  for (const x of hokm.filter(x => !x.ok)) log(`kino: kadr yoxlayıcısı — ${x.b ? "başlıq" : "cümlə"} kadrda görünmür: «${x.c.slice(0, 120)}» (${x.sebeb || "səbəb yoxdur"})`);
  return { basliq: hokm[0].ok, basliqSebeb: hokm[0].sebeb, cumleler: hokm.slice(1).filter(x => x.ok) };
}
// Başlıq ekranda ən çox 2 sətir (sahib, 2026-12-06): görüntülü videonun başlığı (VX.iriBasliq — #720-nin BASLIQ ölçüləri, BASLIQ.setir
// sətir, eni FOOT_W) sığmalıdır — «…» ilə kəsilmir. Blokun tərtibatı video-xeber.cjs-dədir; qapı onun öz ölçüsünü işlədir.
function basliqSetir(title) {
  const VX = require("./video-xeber.cjs");
  return VX.iriBasliq(title) ? "" : `başlıq ekranda ${VX.BASLIQ.setir} sətirə sığmır (${title.length} simvol) — qısa yazılmalıdır`;
}
// Qohumluq kadr iddiasıdır (koordinator, 2026-12-06 — «Qaraca qız»: «ata ilə qız söhbət edir», kadrdan sübut olunmur): ata, ana, oğul,
// qardaş, bacı, ər, arvad, nənə, baba, valideyn, övlad … kadrda görünmür — başlıq və mətn görünüşlə yazılır (kişi, qadın, qız, oğlan).
// Şəkilçilər açıq sadalanır ki «atacaq», «analiz», «əmin», «xalat», «ərazi» tutulmasın; dırnaqdakı film adı («Ögey ana») sayılmır.
const QOHUM_SEK = "(?:s?[ıiuü](?:n[ıiuü]n|n[ıiuü]|n[aə]|nd[aə]n?|yl[aə])?|y[aə]|n[ıiuü]n?|d[aə]n?|l[aə]r\\p{L}*|m[ıiuü]z|m)?";
const KINO_QOHUM = new RegExp(`(?<!\\p{L})(?:(?:ata|ana|nənə|baba|bacı|əmi|dayı|xala|bibi|ailə|nəvə|kürəkən|gəlin|qayınata|qaynata|qayınana|qaynana)${QOHUM_SEK}`
  + `|(?:qardaş|arvad|oğul|valideyn|övlad|ögey|əmioğlu|əmiqızı|dayıoğlu|dayıqızı|xalaoğlu|xalaqızı|həyat yoldaş)\\p{L}*|oğlu\\p{L}*|ər(?:[ıiə]|in[ıi]|in[əa]|il[əa])?)(?!\\p{L})`, "iu");
function qohum(t) {
  const m = KINO_QOHUM.exec(String(t ?? "").replace(/«[^»]*»|"[^"]*"|“[^”]*”/gu, " "));
  return m ? `qohumluq sözü «${m[0]}» kadrdan sübut olunmur — görünüşlə yazılır (kişi, qadın, qız, oğlan)` : "";
}
// Başlığın öz qaydaları (Gemini-siz): şablon (janr, qiymətləndirmə), qohumluq, feil, 2 sətir → səbəb və ya "".
const basliqPis = t => sablonPozur(t, "") || qohum(t) || basliqFeil(t) || basliqSetir(t);
// Kadrda təsdiqlənmiş cümlədən başlıq: «"O qızı tapın" filmində gənc qız və kişi küçədə dayanır». Uzunluq və ya feil tutmursa "".
function basliqCumleden(film, c) {
  const s = String(c || "").trim().replace(/[.!?…]+$/u, "").replace(/^kadrda\s+/iu, "");
  if (!s) return "";
  const t = `"${film.ad}" filmində ${s[0].toLocaleLowerCase("az")}${s.slice(1)}`;
  return t.length >= 20 && t.length <= 110 && !basliqFeil(t) && !basliqSetir(t) ? t : "";
}
// Gemini: başlıq, mətn, səhnənin hökmü və kadrlar — bir sorğu (+ kadr yoxlayıcısı). → { title, text, etiket, yumor } | { yox } | { gec }.
// Ekran altyazısı yoxdur (sahib, 2026-12-06): danışığın yazısı (seg) yalnız səhnəni anlamaq üçündür.
async function metnYaz(c, film, seg, jpg, { env = process.env, fetch: f = globalThis.fetch, policy, log = console.log, kat, gemini = VS.gemini } = {}) {
  if (!env.GEMINI_API_KEY) return { gec: "GEMINI_API_KEY yoxdur" };
  const raw = await gemini(jpg.length ? kadrParts(promptOf(c, film, seg, jpg.length), jpg) : promptOf(c, film, seg, 0), env.GEMINI_API_KEY, f, log, env, { kes: true });
  if (raw == null) return { gec: "Gemini cavab vermir" };
  let j = null;
  try { j = JSON.parse(String(raw).replace(/^```(?:json)?\s*|\s*```$/g, "")); } catch {}
  if (!j || typeof j !== "object") return { yox: "cavab JSON deyil" };
  const sebeb = clean(j.sebeb) ? ` (${clean(j.sebeb).slice(0, 160)})` : "";
  // Kadr: qan, çılpaqlıq, azyaşlıya zorakılıq — sahələr cavabda olmalıdır (bağlı qapı). «yayim» bu növdə yoxlanmır: növün özü filmdir.
  // Azyaşlı qaydası (koordinator, 2026-12-06 — «O qızı tapın» 4:52 «usaq» ilə atıldı, «Qaraca qız»da qız bütün səhnənin üzüdür və keçdi):
  // «usaq» (Media haqqında Qanun 15.1.5) real hadisənin azyaşlı zərərçəkəninin və ya şübhəlisinin üzüdür; bədii filmdə uşaq aktyorun
  // rolu (Qaraca qız, film personajı) real hadisə deyil — qadağa sayılmır, «usaq» kinoda yoxlanmır (hər filmə eyni). Qalır və sərtdir:
  // «usaq_zorakiliq» (kadrda uşağa zorakılıq, istismar, alçaldıcı/təhlükəli vəziyyət — səhnələşdirilmiş olsa da) və «cilpaq».
  if (jpg.length) {
    if (!["qan", "cilpaq", "usaq_zorakiliq"].every(k => typeof j[k] === "boolean")) return { gec: "cavabda kadr sahələri yoxdur — yoxlanmamış klip getmir" };
    const h = VQ.kadrHokmu({ ...j, yayim: false, usaq: false });
    if (h) return { yox: `kadr: ${h}${sebeb}` };
  }
  if (j.siyasi === true) return { yox: `siyasi səhnə${sebeb}` };
  if (j.muharibe === true) return { yox: `müharibə və ya döyüş səhnəsi${sebeb}` };
  if (j.uygun === false) return { yox: `Gemini: səhnə uyğun deyil${sebeb}` };
  if (j.butov === false) return { yox: `səhnə yarımçıqdır${sebeb}` };
  if (kat?.yumor.has(normal(film.ad)) && j.yumor !== true) return { yox: `«${film.ad}» filmindən yalnız yumorlu səhnə gedir` };
  const D = dil();
  let title = VS.dilLatin(clean(j.basliq)).replace(/[.!?…]+$/, "");
  // Mətn kadr cümlələrindən qurulur (koordinator, 2026-12-06 — «Arşın mal alan»: «…siqaret çəkirlər», kadrda görünmür): hər cümlə
  // göründüyü kadrın nömrəsi ilə gəlir; kadrı olmayan və ya göstərilən kadr nömrəsi olmayan cümlə mətnə düşmür (jurnalda görünür).
  if (!Array.isArray(j.kadr_cumleleri)) return { yox: "mətn kadr cümləsindən qurulmayıb (kadr_cumleleri yoxdur)" };
  const kc = j.kadr_cumleleri.map(x => ({ c: VS.dilLatin(clean(x?.c)), k: (Array.isArray(x?.kadr) ? x.kadr : []).map(Number).filter(n => Number.isInteger(n) && n >= 1 && n <= jpg.length) })).filter(x => x.c);
  for (const x of kc.filter(x => !x.k.length)) log(`kino: kadrda görünməyən cümlə mətnə düşmür — «${x.c.slice(0, 120)}»`);
  for (const x of kc.filter(x => x.k.length && qohum(x.c))) { log(`kino: ${qohum(x.c)} — cümlə mətnə düşmür: «${x.c.slice(0, 120)}»`); x.k = []; }
  if (title.length < 20 || title.length > 110) return { yox: `başlıq ${title.length} simvol` };
  if (!kc.some(x => x.k.length)) return { yox: "mətn: kadra bağlı cümlə yoxdur" };
  // Kadr yoxlayıcısı: başlıq və hər cümlə öz kadrları ilə (kadrsız klipdə yoxlanacaq şey yoxdur — mətn getmir).
  const ky = jpg.length ? await kadrYoxla(title, kc.filter(x => x.k.length), jpg, { gemini, env, f, log }) : { gec: "kadr yoxdur" };
  if (ky.gec) log(`kino: mətn getmir — ${ky.gec}; yalnız başlıq və film istinadı`);
  else if (!ky.basliq || basliqPis(title)) {
    // Başlıq təsdiqlənmədi (iş 47671690678: «…qadınlar həyətdə söhbət edir» — iki səhnə belə atıldı, dövrənin Gemini payı bitdi) və ya
    // başlığın öz qaydası pozulub (iş 47676099580: «…uşaqla valideyn səmimi söhbət edir» — qiymətləndirmə sözü, səhnə atıldı):
    // təsdiqlənmiş ilk cümlədən qurulur («"Film" filmində …»); belə cümlə yoxdursa səhnə getmir.
    const yeni = ky.cumleler.map(x => basliqCumleden(film, x.c)).find(x => x && !basliqPis(x));
    const redd0 = !ky.basliq ? `başlıq kadrda təsdiqlənmədi — «${title.slice(0, 80)}»${ky.basliqSebeb ? ` (${ky.basliqSebeb})` : ""}`
      : `mətn: ${basliqPis(title)} — «${title.slice(0, 80)}»`;
    if (!yeni) return { yox: redd0 };
    log(`kino: ${redd0}; başlıq təsdiqlənmiş cümlədən — «${yeni}»`);
    title = yeni;
  }
  let text = (ky.gec ? [] : ky.cumleler.slice(0, KINO_CUMLE)).map(x => (/[.!?…]$/.test(x.c) ? x.c : `${x.c}.`)).join(" ");
  if (!text && !ky.gec) log("kino: kadr yoxlayıcısı heç bir cümləni təsdiqləmədi — mətn getmir; yalnız başlıq və film istinadı");
  if (text.length > 700) return { yox: `mətn ${text.length} simvol` };
  const mq = metnQaydasi(`${title}. ${text}`, { policy, film, D });
  if (mq) return { yox: `mətn: ${mq} — «${title.slice(0, 80)}»` };
  // Mətnin dili (koordinator, 2026-12-06 — «tamaçılara» paylaşıldı): kino mətni başqa video yolları kimi VS.dilDovresi-dən keçir (əvvəl
  // keçmirdi; iş axınının dil qapısı naməlum sözü YUMSAQ_MAX-a qədər buraxır, düzəlişi isə bu dövrə edir). Şübhəli söz yoxdursa Gemini-yə
  // sorğu getmir. Şablon (sablonPozur) və kiçik hərfli naməlum söz (yaziSehvi) də burada: düzəlməsə səhnə atılır, növbəti götürülür.
  const menbe = [film.ad, ...seg.map(h => h.m)].filter(Boolean).join("\n");
  const basYox = (b, t) => (b.length < 20 || b.length > 110 ? `başlıq ${b.length} simvol` : "") || metnQaydasi(`${b}. ${t}`, { policy, film, D }) || sablonPozur(b, t) || qohum(`${b} ${t}`) || basliqFeil(b) || basliqSetir(b) || yaziSehvi(b, t, film);
  const d = await VS.dilDovresi(title, text, menbe, basYox, { env, fetch: f, log });
  if (d.why) return { yox: `mətn: ${d.why} — «${d.title.slice(0, 80)}»` };
  ({ title, text } = d);
  return { title, text, yumor: j.yumor === true, etiket: VS.hashtags(j.etiket), ...(ky.gec ? { yoxlanmadi: ky.gec } : {}) };}
function olc(file) {
  try { const p = require("./video-arxiv.cjs").probe(file); return p.dur > 0 ? p : null; } catch { return null; }
}
function redd(state, id, t) { (state.skip ||= {})[id] = t; (state.kx ||= {})[id] = t; }

// Seçim + fayl + yazı + Gemini → xeber.json-un girişi və ya null. zorla: VIDEO_TUR=kino (önizləmə, əl ilə) — vaxt və söndürmə yoxlanmır.
async function hazirla({ now = Date.now(), state, env = process.env, fetch: f = globalThis.fetch, policy, dir, log = console.log, zorla = false, file = FAYL, deps = {}, kino = [] }) {
  if (typeof policy !== "function") throw new Error("kino videosu: xarici mənbə qaydası (xariciPozur) verilməyib");
  const o = options(env), why = zorla ? "" : due(state, now, o);
  if (why) { log(`video: ${why}`); return null; }
  // Gemini sayı: kinonun bütün sorğuları (səhnə, yazı, yoxlayıcı, dil düzəlişi) bu fetch-dən keçir — uğurlu generateContent sayılır.
  const kg = (state.kg = state?.kg?.g === gunOf(now) ? { ...state.kg, n: Number(state.kg.n) || 0 } : { g: gunOf(now), n: 0, ...(state?.kg?.s ? { s: state.kg.s } : {}) });
  const n0 = kg.n, f0 = f;
  f = async (u, init) => { const r = await f0(u, init); if (r?.ok && String(u).startsWith(GEMINI_URL) && String(u).includes(":generateContent")) kg.n++; return r; };
  const r = await hazirlaIc({ now, state, env, f, policy, dir, log, zorla, file, deps, o, kg, kino });
  // Alınmayan dövrə (Gemini soruşulub və ya cavab verməyib): kino KINO_TEKRAR_MIN dəqiqə soruşulmur.
  if (!r && !zorla && (kg.n > n0 || kg.gec)) kg.s = Math.floor(now / 1000);
  delete kg.gec;
  if (kg.n > n0) log(`kino: bu dövrədə Gemini-yə ${kg.n - n0} sorğu (bu gün ${kg.n}/${o.gunGemini})`);
  return r;
}
async function hazirlaIc({ now, state, env, f, policy, dir, log, zorla, file, deps, o, kg, kino }) {
  const kat = (deps.siyahi || siyahi)(file);
  if (!kat.menbeler.length) { log("kino: siyahıda film mənbəyi yoxdur"); return null; }
  // V2-də kino jurnalı yalnız qəbz gələndən sonra yenilənir. Eyni
  // əsərin başqa kanalda çıxmış səhnəsi də film arasına daxildir.
  if (!zorla && kino.length) {
    const son = new Map();
    for (const k of kino) {
      const ad = normal(k.film);
      if (ad && k.t > (son.get(ad) || 0)) son.set(ad, Number(k.t));
    }
    const kf = (state.kf ||= {});
    for (const m of kat.menbeler) {
      const t = son.get(normal(m.ad)), acar = filmAcar(m);
      if (t > (kf[acar] || 0)) kf[acar] = t;
    }
  }
  const pool = namizedler({ kat, state, now, o });
  if (!pool.length) { log("kino: bu gün verilə bilən film yoxdur (qadağan, film arası qaydası və ya bütün pəncərələr işlənib)"); return null; }
  const t = Math.floor(now / 1000), yer = path.join(dir, M.FAYL), parca = path.join(dir, "kino-parca.mkv"), bitis = Date.now() + num(env.KINO_VAXT_S, VAXT_S) * 1000;
  fs.mkdirSync(dir, { recursive: true });
  const sil = () => { fs.rmSync(yer, { force: true }); fs.rmSync(parca, { force: true }); };
  const kp = (state.kp ||= {});
  // V2-də bir səhnə üçün 200 saniyəni birdəfəlik sərf etmə. Hər üçdəbir
  // ayrıca yoxlanır. Əvvəlki jurnalın tam pəncərələri bağlı qalır.
  const bol = !zorla && env.VIDEO_V2_MONTAJ === "1" ? 3 : 1;
  const evvel = r => bol === 1 ? (r?.p || []) : [
    ...(r?.p || []).flatMap(i => [3*i, 3*i+1, 3*i+2]), ...(r?.hisse || [])
  ];
  const isle = (c, i) => {
    const r = (kp[c.acar] ||= { p: [] });
    const list = bol === 1 ? r.p : (r.hisse ||= []);
    if (!list.includes(i)) list.push(i);
    r.t = t;
  };
  let sorulan = 0;
  // Önizləmə (əl ilə): VIDEO_XEBER — filmin adı və ya nüsxə (sayt:nömrə; yalnız o nüsxə); yalnız o film, film arası qaydası olmadan
  // (önizləmə yazmır). Film CEHD dəfə təkrarlanır: bir pəncərədə uyğun səhnə yoxdursa, həmin filmin növbəti pəncərəsi yoxlanır.
  // «…@mm:ss» (və ya @s): önizləmədə bu an olan pəncərə birinci yoxlanır (eyni gündə pəncərə sırası dəyişmir — başqa səhnəyə baxmaq üçün).
  const [sec0, vaxt0] = (() => {
    const s = zorla ? clean(env.VIDEO_XEBER) : "", m = s.match(/^(.*?)\s*@\s*(?:(\d+):)?(\d+):(\d{2})$|^(.*?)\s*@\s*(\d+)$/);
    if (!m) return [s, null];
    return m[1] !== undefined ? [m[1], Number(m[2] || 0) * 3600 + Number(m[3]) * 60 + Number(m[4])] : [m[5], Number(m[6])];
  })();
  let hovuz = zorla ? pool : avtomatikSira(pool, kat, state, o, now);
  if (!hovuz.length) { log("kino: səs və keyfiyyət şərtlərinə uyğun nüsxə yoxdur"); return null; }
  if (sec0) {
    const c0 = namizedler({ kat, state: { ...state, kf: {} }, now, o }).find(c => normal(c.film.ad) === normal(sec0) || c.m.fayllar.some(z => `${z.sayt}:${z.id}` === sec0));
    if (!c0) { log(`kino: «${sec0}» siyahıda yoxdur və ya qadağandır`); return null; }
    const tek = c0.m.fayllar.filter(z => `${z.sayt}:${z.id}` === sec0);
    hovuz = Array(CEHD).fill(tek.length ? { ...c0, m: { ...c0.m, fayllar: tek } } : c0);
  }
  filmler: for (const [nomre, c] of hovuz.slice(0, CEHD).entries()) {
    if (Date.now() > bitis) { log("kino: bu dövrənin vaxt büdcəsi bitdi"); break; }
    if (!zorla) {
      // Sorğu vaxtı bitsə də növbəti axtarış başqa mənbədən başlayır.
      // Bu qeyd klipi işlənmiş və ya paylaşılmış saymır.
      const qeyd = (kp[c.acar] ||= { p: [] });
      delete qeyd.bitdi;
      qeyd.cehd = qeyd.t = t;
      deps.cehd?.(c.film, hovuz.length - nomre - 1);
    }
    const film = await filmBil(kat, c.film, state, { now, fetch: f, log, deps });
    if (film === undefined) continue;
    const at = sebeb => log(`kino: «${c.film.ad}» (${c.film.il}) ötürülür — ${sebeb}`);
    if (!film) { at("kataloqda və Wikidata-da tapılmadı — istinad yazıla bilmir"); continue; }
    if (!(film.rejissor || []).length) { at("rejissoru bilinmir — istinad yazıla bilmir"); continue; }
    const q = qadaganmi(kat, film);
    if (q) { at(q); (kp[c.acar] ||= { p: [] }).bitdi = t; continue; }
    // Ən azı 480p. Səsi yad dildə olan nüsxə yadda qalır və buraxılmır.
    const kd = (state.kd ||= {});
    const fayllar = nusxeler(c.m.fayllar, kd, o);
    let fy = null, mf = null, id, pn = null, pp = null, y = null, biten = 0;
    const yad = new Set();
    for (const z of fayllar) {
      const ak = nusxeAcar(z), nu = `${z.sayt}/${z.id}`;
      const hls = z.sayt==="ok" || z.sayt==="rutube";
      try { fy = await (deps.fayl || ((m, ff) => SAYT[m.sayt].fayl(m.id, ff, o.minH)))(z, f); }
      catch (e) {
        if (hls && e?.code==="HLS_MIN_H") {
          kd[ak]={...kd[ak],h:e.h,hlsMinH:o.minH,t};
          log(`kino: «${film.ad}» ${nu} — keyfiyyət ${e.h}p (ən az ${o.minH}p), nüsxə atılır`);
        } else log(`kino: «${film.ad}» ${nu} — fayl ünvanı alınmadı: ${String(e?.message || e).slice(0, 120)}`);
        continue;
      }
      const u = (deps.uzunluq || uzunluq)(fy.url, fy.referer);
      if (!u?.dur) { log(`kino: «${film.ad}» ${nu} — filmin uzunluğu oxunmadı`); continue; }
      if (hls && !(u.h>0)) { log(`kino: «${film.ad}» ${nu} — hündürlük oxunmadı`); continue; }
      if (u.h) kd[ak] = { ...kd[ak], h: u.h, t, ...(hls && u.h<o.minH ? {hlsMinH:o.minH} : {}) };
      if (u.h && u.h < o.minH) { log(`kino: «${film.ad}» ${nu} — keyfiyyət ${u.h}p (ən az ${o.minH}p), nüsxə atılır`); continue; }
      const isl = evvel(kp[c.acar]);
      const p0 = pencereAt(u.dur, vaxt0, isl) || pencereSec(c.acar, u.dur, isl, now, bol);
      if (!p0) { biten++; continue; }
      const acar = `kino:${z.sayt}:${z.id}:${Math.floor(p0.i / bol)}`;
      id = idOf(bol === 1 ? acar : `${acar}:h${p0.i % bol}`);
      if ([id, idOf(acar)].some(k => state.kv?.[k] || state.v?.[k] || state.kx?.[k])) { isle(c, p0.i); continue filmler; }
      const yErr = (deps.parcaYukle || parcaYukle)(fy.url, fy.referer, p0.bas, PENCERE_S / bol, parca);
      if (yErr) { sil(); log(`kino: «${film.ad}» ${nu} — pəncərə ${p0.i + 1}/${p0.n} yüklənmədi: ${yErr}`); continue; }
      const q0 = (deps.olc || olc)(parca);
      if (!q0 || q0.dur < MIN_S) { sil(); isle(c, p0.i); at(`pəncərə ${p0.i + 1}/${p0.n} qısadır`); continue filmler; }
      const y0 = (deps.yaz || VY.yaz)(parca, { env: { ...env, YAZI_YALNIZ_DIL:"1", YAZI_SANIYE: String(Math.ceil(q0.dur) + 1) }, log });
      if (!y0 && env.VIDEO_YAZI !== "0") { sil(); log(`kino: danışığın yazısı alınmadı — səhnə seçilə bilmir, növbəti dövrədə («${film.ad}»)`); continue filmler; }
      // Azərbaycan dili təsdiqlənmirsə növbəti nüsxəyə keç.
      const dh = dilHokmu(y0);
      if (dh.dil) kd[ak] = { ...kd[ak], dil: dh.dil, p: dh.p, t };
      if (dh.dil !== "az") { sil(); if (y0) yad.add(p0.i); log(`kino: «${film.ad}» ${nu} — səs ${dh.yad || "təsdiqlənmədi"}; başqa nüsxə axtarılır`); continue; }
      mf = z; pn = p0; pp = q0; y = y0;
      break;
    }
    if (!mf) {
      if (biten && biten === fayllar.length) {
        at("bütün pəncərələr işlənib");
        (kp[c.acar] ||= { p: [] }).bitdi = t;
      } else {
        if (bol > 1) for (const i of yad) isle(c, i);
        at("Azərbaycan dilində uyğun nüsxə təsdiqlənmədi");
      }
      if (sec0) break;
      continue;
    }
    const sehife = SAYT[mf.sayt].sehife(mf.id);
    const hep = y ? hisseler(y, pp.dur) : [];
    if (sorulan >= GEMINI_CEHD) { sil(); log(`kino: bu dövrənin Gemini payı (${GEMINI_CEHD}) bitdi`); break; }
    if (!zorla && kg.n + KLIP_GEMINI > o.gunGemini) { sil(); log(`kino: bu günün Gemini payı (${o.gunGemini}; ${kg.n} sorğu) yeni səhnəyə çatmır — sabah`); break; }
    sorulan++;
    let sc = y.yalniz_dil ? fasileSec(y,pp.dur) : await (deps.sahneSec || sahneSec)(film, hep, pn.bas, pp.dur, { env, fetch: f, log });
    if (sc.gec) { sil(); kg.gec = true; log(`kino: səhnə indi seçilmir (${sc.gec}) — növbəti dövrədə`); return null; }
    if (sc.yox) { sil(); isle(c, pn.i); at(`pəncərə ${pn.i + 1}/${pn.n} (${Math.floor(pn.bas / 60)}-cü dəq): ${sc.yox}`); continue; }
    const kErr = (deps.sahneKes || sahneKes)(parca, sc.b, sc.s, yer);
    fs.rmSync(parca, { force: true });
    if (kErr) { sil(); at(`səhnə kəsilmədi: ${kErr}`); continue; }
    const p = (deps.olc || olc)(yer);
    if (!p || p.dur < MIN_S || p.dur > MAX_S) { sil(); isle(c, pn.i); at(`səhnə ${Math.round(p?.dur || 0)} s (${MIN_S}–${MAX_S} s olmalıdır)`); continue; }
    if (p.dur < USTUN_MIN || p.dur > USTUN_MAX) log(`kino: səhnə ${Math.round(p.dur)} s — üstün aralıq ${USTUN_MIN}–${USTUN_MAX} s deyil, amma bütövdür`);
    // Səhnənin hissələri: seçilən aralıq, vaxt səhnənin başından.
    let seg = y.yalniz_dil ? [] : hep.slice(sc.bas - 1, sc.son).map(h => ({ b: Math.max(0, h.b - sc.b), s: Math.min(p.dur, h.s - sc.b), m: h.m })).filter(h => h.s > h.b);
    // YouTube Shorts: uzun səhnə sondan təbii sərhəddə kəsilir (shortsKesim).
    let shortsKesildi = null;
    if (env.KINO_SHORTS !== "0" && p.dur > KINO_KLIP_MAX_S) {
      const kz = shortsKesim(seg, p.dur);
      if (kz.yox) { sil(); isle(c, pn.i); at(kz.yox); continue; }
      const kErr2 = (deps.sahneKes || sahneKes)(yer, 0, kz.s, yer + ".shorts.mkv");
      if (kErr2) { sil(); at(`Shorts üçün kəsilmədi: ${kErr2}`); continue; }
      fs.renameSync(yer + ".shorts.mkv", yer);
      const p2 = (deps.olc || olc)(yer);
      if (!p2 || p2.dur < MIN_S) { sil(); isle(c, pn.i); at(`Shorts üçün kəsilən səhnə ${Math.round(p2?.dur || 0)} s`); continue; }
      log(`kino: səhnə ${p.dur.toFixed(1)} s — YouTube Shorts üçün sondan ${kz.sebeb === "cümlə sonu" ? "cümlə sonunda" : "danışıq fasiləsində"} kəsildi: ${p2.dur.toFixed(1)} s (hazır video ≤ ${KINO_SHORTS_S} s)`);
      shortsKesildi = { evvel: Math.round(p.dur * 10) / 10, sonra: Math.round(p2.dur * 10) / 10 };
      p.dur = p2.dur;
      seg = seg.filter(h => h.b < p.dur).map(h => ({ ...h, s: Math.min(h.s, p.dur) })).filter(h => h.s > h.b);
      sc = { ...sc, s: sc.b + p.dur };
    }
    // Film birdən çox dildə ola bilər. Yekun kəsiyin öz səsini də yoxla.
    const sonYazi = (deps.yaz || VY.yaz)(yer, { env: { ...env, YAZI_YALNIZ_DIL:"1", YAZI_SANIYE: String(Math.ceil(p.dur) + 1) }, log });
    if (dilHokmu(sonYazi).dil !== "az") {
      sil();
      if (sonYazi) isle(c, pn.i);
      at("son səhnədə Azərbaycan dili təsdiqlənmədi");
      continue;
    }
    const kes = shortsKesildi ? "" : sonKesik(seg, p.dur);
    if (kes) { sil(); isle(c, pn.i); at(kes); continue; }
    if (sorulan >= GEMINI_CEHD + 1) { sil(); log("kino: bu dövrənin Gemini payı bitdi"); break; }
    sorulan++;
    let jpg = [];
    try { jpg = (deps.kadrlar || M.kadrlar)(yer, { tam: true }) || []; } catch { jpg = []; }
    if (!jpg.length) { sil(); log(`kino: kadrlar alınmadı — yoxlanmamış klip getmir («${film.ad}»)`); return null; }
    const yerMetn = `filmin ${Math.floor((pn.bas + sc.b) / 60) + 1}-ci dəqiqəsi; seçimin səbəbi: ${sc.sebeb || "—"}`;
    const s = await (deps.metnYaz || metnYaz)({ metn: yerMetn }, film, seg, jpg, { env, fetch: f, policy, log, kat });
    if (s.gec) { sil(); kg.gec = true; log(`kino: indi yazılmır (${s.gec}) — növbəti dövrədə`); return null; }
    if (s.yox) { sil(); isle(c, pn.i); redd(state, id, t); at(s.yox); continue; }
    // Şərh həddi (sahib, 2026-11-27; VS.serhAzdir — «Videonu yoxla» addımı orijinal səsli videoda 2 cümlə / 120 simvol istəyir, istinad
    // daxil): qısa mətnli klip render-dən əvvəl saxlanır. Kadr yoxlayıcısı cavab verməyibsə (pay bitib) səhnə yanmır — növbəti dövrədə
    // yenidən yoxlanır; yoxlayıcı cavab verib, amma az cümlə təsdiqləyibsə səhnə atılır, növbəti götürülür (iş 47678372390: 1 cümlə, 107 simvol).
    const fk = kredit(film), metn = s.text ? `${s.text}\n\n${fk}` : fk, az = VS.serhAzdir(metn, VS.SERH_ORIJINAL);
    if (az && s.yoxlanmadi) { sil(); kg.gec = true; log(`kino: indi yazılmır (${s.yoxlanmadi}; mətnsiz klip ${az}) — növbəti dövrədə`); return null; }
    if (az) { sil(); isle(c, pn.i); redd(state, id, t); at(`kadrda təsdiqlənən mətn: ${az}`); continue; }
    isle(c, pn.i);
    const bas = Math.round((pn.bas + sc.b) * 10) / 10;
    const x = { id, tur: "kino", kind: "kino", title: s.title, summary: "", text: metn, category: "", bolme: "Kino",
      source: fk, sourceUrl: sehife, publishedAt: new Date(now).toISOString(), alts: [],
      film: { ad: film.ad, il: film.il, rejissor: film.rejissor, ...(film.studiya ? { studiya: film.studiya } : {}), ...(film.q ? { q: film.q } : {}) }, film_kredit: fk,
      esli: { sayt: mf.sayt, sehife, bas, son: Math.round((pn.bas + sc.s) * 10) / 10 }, klip_boyu: Math.round(p.dur * 100) / 100,
      ssenari: "gemini", ses: false, orijinal_ses: true, qol: "orijinal", yalniz_basliq: true,
      ...(s.yumor ? { yumor: true } : {}), ...(s.etiket?.length ? { hashtags: s.etiket } : {}),
      menbeVideo: { file: M.FAYL, url: sehife, sehife, kredit: fk }, ...(mf.qutu ? { loqo_ortuk: mf.qutu } : {}) };
    // Yad dildə səs (sahib, 2026-12-08): azərbaycanca dublyajlı nüsxə öndədir (nüsxə sırası, yuxarıda); yoxdursa filmin öz səsi qalır.
    // Kinoda altyazı və izah yoxdur: ekranda yalnız filmin adı (sahib, 2026-12-08, qlobal qayda) — tərcümə/altyazı yolu çıxarılıb.
    log(`kino: ${mf.sayt} — ${fk}; ${Math.floor(bas / 60)}:${String(Math.floor(bas % 60)).padStart(2, "0")}-dən ${Math.round(p.dur)} s, ${seg.length} danışıq hissəsi, səs az, altyazı yoxdur${s.yumor ? ", yumor" : ""}${mf.qutu ? "; künc loqosunun yeri montaja verilir" : ""} → ${s.title}`);
    return x;
  }
  log(`kino: bu dövrədə ${new Set(hovuz.slice(0, CEHD).map(c => c.acar)).size} filmdən video alınmadı (siyahıda ${pool.length})`);
  return null;
}
// Paylaşımdan sonra (sosial-video.cjs): gedən klip və filmi.
function yazGeden(state, x, t) {
  (state.kv ||= {})[x.id] = state.kv[x.id] || t;
  if (x.film?.ad && x.film?.il) (state.kf ||= {})[filmAcar(x.film)] = t;
}

module.exports = { shortsKesim, KINO_SHORTS_S, KINO_KLIP_MAX_S, gedib, GEMINI_GUN, TEKRAR_MIN, KLIP_GEMINI, geminiSay, FAYL, SEBEKE, MIN_S, MAX_S, USTUN_MIN, USTUN_MAX, FILM_GUN, options, due, normal, siyahi, filmAcar, kataloqdan, qadaganmi, wikidata, filmBil,
  kredit, SAYT, sablonPozur, yaziSehvi, basliqFeil, basliqSetir, qohum, pencereAt, kadrYoxla, KADR_YOXLA, DEYISME, deyismeHokmu, basliqCumleden, hlsSec, PENCERE_S, BAS_ATLA, SON_ATLA, pencereSec, namizedler, uzunluq, parcaYukle, sahneKes, hisseler, sonKesik,
  fasileSec, sahneSerhed, sahneGenislet, sahneSec, nusxeAcar, nusxeler, dilHokmu, DIL_AZ_P, DIL_MIN_SOZ, qutuOf, promptOf, metnQaydasi, metnYaz, hazirla, yazGeden };
