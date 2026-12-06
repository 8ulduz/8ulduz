// Köhnə Azərbaycan kinosu (sahib, 2026-12-06: «keçmiş Azərbaycan kinolarından maraqlı kadrlar olan gündə 1-2 klip hazırlanıb verilsin.
// daima»; koordinatorun şərtləri, mərhələ 2). Siyahı: .github/video-kino.json.
//
// Mənbə (ölçü, iş 47638458339 — Business Discovery, hər hesabın son 150 mediası):
//   - @millikinolarimiz: 150 videonun 88-i film klipi (66 film), caption sabitdir: «"İstintaq"filmi(1979)»; kadrda yad loqo görünmədi;
//   - @azerbaijanfilmstudio (ehtiyat): öz montajları çoxdur, film klipi azdır — yalnız caption-da film adı və ili olan;
//   - fayl yalnız rəsmi yolla: Business Discovery media_url. YouTube, Instagram pleyeri, VK/OK və qorumalı pleyerlər yoxdur.
// Hər klip:
//   - filmi tanınır: caption-dan ad və il, sonra kataloq (video-kino.json filmler — Wikidata-dan) və ya Wikidata (bir dəfə, state.kk-da
//     saxlanır). Rejissoru bilinməyən film getmir: istinad «Film: "…" (il), rejissor …, Azərbaycanfilm» səhv ola bilməz;
//   - qadağan filmlər (siyasi, müharibə, qan — «Yeddi oğul istərəm», «Qanlı zəmi» …) və janrı müharibə/təbliğat olan film getmir;
//     «yalniz_yumor» siyahısındakı filmdən («Bizim Cəbiş müəllim») yalnız yumorlu səhnə;
//   - səhnə bütövdür: KINO_MIN_S–MAX_S (≤ 3 dəqiqə), 30–90 s üstündür; danışıq faylın sonunda cümlənin ortasında kəsilirsə və ya Gemini
//     səhnəni yarımçıq sayırsa klip getmir (klip kəsilmir — video-xeber.cjs bütöv göstərir);
//   - Babək oxumur: filmin öz səsi, altyazı azərbaycanca (Whisper-in hissələri → Gemini düzəldir; rusca danışıq tərcümə olunur);
//     danışığın ən azı 90%-i altyazılı olmalıdır;
//   - qan qadağası, çılpaqlıq, azyaşlı (VQ.kadrHokmu — film kadrı qaydası «yayim» bu növə aid deyil, növün özü filmdir), siyasət və
//     müharibə səhnəsi (Gemini), xarici mənbə qaydası (qırmızı xətt 2), müxalifət, qumar, söyüş — mətndə də, altyazıda da;
//   - istinad videoda (mənbə sətri, video-xeber.cjs film_kredit) və paylaşım mətnindədir; yad loqo və su nişanı yad örtük qapısı ilə
//     örtülür, örtülməyən klip getmir (sosial-video.cjs ortukluSec);
//   - təkrar yoxdur: gedən klip 400 gün (state.kv), rədd olunan 60 gün (state.kx), eyni film 14 gündə bir dəfə (state.kf).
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

const FAYL = path.join(__dirname, "..", "video-kino.json");
const clean = S.clean;
const num = (v, d) => (Number.isFinite(Number(v)) && String(v ?? "").trim() !== "" ? Number(v) : d);
const idOf = s => crypto.createHash("sha1").update(String(s)).digest("hex").slice(0, 16);
// Səhnənin uzunluğu: ≥ MIN_S, ≤ MAX_S (sonluqla 3 dəqiqəyə bütöv sığan — video-xeber.cjs SAHIB_MAX_S); USTUN_* aralığı öndədir.
const MIN_S = 20, MAX_S = 176, USTUN_MIN = 30, USTUN_MAX = 90;
const FILM_GUN = 14, CEHD = 3, GEMINI_CEHD = 2, VAXT_S = 240, KK_GUN = 30, KK_YOX_GUN = 3;
const SEBEKE = ["facebook", "instagram", "tiktok", "youtube"];

function options(env = process.env) {
  return { on: env.KINO_VIDEO === "1", perDay: num(env.KINO_GUNDE, 2), gapMin: num(env.KINO_ARA_MIN, 360), filmGun: num(env.KINO_FILM_GUN, FILM_GUN) };
}
// Vaxtıdırmı (avtomatik seçim): boş sətir — bəli; yoxsa səbəb.
function due(state, now, o = options()) {
  if (!o.on) return "kino videosu söndürülüb (sahib nümunələri bəyənənə qədər; KINO_VIDEO=1 açır)";
  const sec = now / 1000, times = Object.values(state?.kv || {}).map(Number);
  const day = times.filter(t => sec - t < 86400).length;
  if (day >= o.perDay) return `24 saatda ${day} kino videosu (hədd ${o.perDay})`;
  const ago = Math.floor((sec - Math.max(0, ...times)) / 60);
  if (ago < o.gapMin) return `son kino videosu ${ago} dəq əvvəl (ara ${o.gapMin} dəq)`;
  return "";
}

// --- Film adı və kataloq ----------------------------------------------------------------------------------------------------------
// Adın açarı: kiçik hərf, «(film, 1979)» və durğu işarələri atılır.
const normal = s => String(s || "").toLocaleLowerCase("az").replace(/\((?:film|kinofilm)[^)]*\)/gu, " ").replace(/[^\p{L}\p{N} ]/gu, " ").replace(/\s+/g, " ").trim();
// Caption-dan film: «"İstintaq"filmi(1979)», «"Aygün#filmi(1960)», «“Ad günü” filmi (1977)». Teletamaşa, cizgi filmi — yox.
const FILM_RE = /["“«#]\s*([^"”»#\n]{2,60}?)\s*["”»#]?\s*(?:bədii\s+)?(film(?:i)?|kinofilm(?:i)?)\s*\(?\s*((?:19|20)\d{2})\s*\)?/iu;
function filmTap(caption) {
  const s = String(caption || "");
  if (/teletamaşa|televiziya tamaşa|televizya tamaşa|cizgi film|sənədli film/iu.test(s)) return null;
  const m = s.match(FILM_RE);
  if (!m) return null;
  const ad = clean(m[1]).replace(/[\s.,:;!-]+$/u, "");
  return ad && /\p{L}/u.test(ad) ? { ad, il: Number(m[3]) } : null;
}
// Siyahı: { hesablar: [{ hesab, ad? }], filmler: [{ ad, il, rejissor: [..], studiya, janr: [..], q }], qadagan: [ad], yalniz_yumor: [ad] }.
function siyahi(file = FAYL) {
  let j = {};
  try { j = JSON.parse(fs.readFileSync(file, "utf8")); } catch {}
  const arr = v => (Array.isArray(v) ? v : []);
  return { hesablar: arr(j.hesablar).filter(h => /^[\w.]{2,40}$/.test(String(h?.hesab || "")) && h.aktiv !== false),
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
// İstinad: «Film: "Arşın mal alan" (1945), rejissor Rza Təhmasib, Azərbaycanfilm». Studiya bilinmirsə yazılmır (uydurulmur).
function kredit(film) {
  const rej = (film.rejissor || []).slice(0, 3);
  const r = rej.length > 1 ? `${rej.slice(0, -1).join(", ")} və ${rej.at(-1)}` : rej[0] || "";
  return `Film: "${film.ad}" (${film.il}), rejissor${rej.length > 1 ? "lar" : ""} ${r}${film.studiya ? `, ${film.studiya}` : ""}`;
}

// --- Namizədlər ----------------------------------------------------------------------------------------------------------------------
const IG_KECID = /^https:\/\/(www\.)?instagram\.com\//;
function namized(x, m) {
  const text = String(x?.caption || ""), film = filmTap(text);
  return { id: idOf(`kino:${x?.id}`), m, film, link: IG_KECID.test(x?.permalink || "") ? x.permalink : `https://www.instagram.com/${m.hesab}/`,
    video: /^https:\/\//.test(x?.media_url || "") ? x.media_url : "", at: Date.parse(x?.timestamp || "") || 0,
    baxis: Number(x?.view_count ?? x?.like_count ?? 0) || 0, esli: text, metn: VK.metnTemiz(text) };
}
// → "" (uyğun) və ya səbəb. Sakit süzgəc: film klipi deyil, işlənib, film 14 gün içində gedib.
function suz(c, kat, state, now, o = options()) {
  if (!c.video) return "fayl bağlıdır";
  if (!c.film) return "caption-da film adı və ili yoxdur";
  if (state?.kv?.[c.id] || state?.v?.[c.id] || state?.kx?.[c.id] || state?.skip?.[c.id]) return "işlənib";
  const q = qadaganmi(kat, c.film);
  if (q) return q;
  const son = Number(state?.kf?.[filmAcar(c.film)]) || 0;
  if (son && now / 1000 - son < o.filmGun * 86400) return `«${c.film.ad}» ${Math.floor((now / 1000 - son) / 86400)} gün əvvəl gedib (${o.filmGun} gündə bir)`;
  return "";
}
// Sıra: baxış; eyni filmin ikinci klipi bu dövrədə arxaya.
function sirala(pool) {
  const gor = new Set(), on = [], arxa = [];
  for (const c of [...pool].sort((a, b) => b.baxis - a.baxis)) { const k = filmAcar(c.film); (gor.has(k) ? arxa : on).push(c); gor.add(k); }
  return [...on, ...arxa];
}
// Hər dövrədə hər hesabın bir səhifəsi (25 media): əvvəl ən təzəsi, namizəd qalmayıbsa arxivə bir səhifə (state.kc: kursor).
async function namizedler({ kat, state, now, o, env, fetch: f, log, deps = {} }) {
  const out = [], kc = (state.kc ||= {}), sec = Math.floor(now / 1000);
  if (!env.FB_PAGE_TOKEN) { log("kino: FB_PAGE_TOKEN yoxdur — Business Discovery oxunmur"); return out; }
  const hu = state.hu;
  if (hu && Number(hu.p) >= VHS.YUK_HEDD && sec - Number(hu.t) < 20 * 60) { log(`kino: Graph API istifadəsi ${hu.p}% — hesablar 20 dəqiqə oxunmur`); return out; }
  const ig = await (deps.igHesab || VK.igHesab)(env, f);
  if (!ig) { log("kino: bizim Instagram hesabının nömrəsi tapılmadı"); return out; }
  const al = (list, m) => { let n = 0; for (const x of list) { const c = namized(x, m); if (!suz(c, kat, state, now, o)) { out.push(c); n++; } } return n; };
  for (const m of kat.hesablar) {
    const oxu = async after => { const r = await (deps.igMedia || VHS.igSehife)(m.hesab, { ig, env, fetch: f, after }); if (r.yuk > 0) state.hu = { t: sec, p: r.yuk }; return r; };
    const r = await oxu("");
    if (r.error) { log(`kino: @${m.hesab} oxunmadı — ${r.error}`); if (r.limit) break; continue; }
    const vid = (r.media || []).filter(x => x?.media_type === "VIDEO" || x?.media_product_type === "REELS");
    const n = al(vid, m);
    log(`kino: @${m.hesab} — ${vid.length} video, ${vid.filter(x => filmTap(x.caption)).length}-i film klipi, ${n} namizəd`);
    if (n || kc[m.hesab] === "-") continue;
    const kursor = kc[m.hesab] || r.after;
    if (!kursor) continue;
    const r2 = await oxu(kursor);
    if (r2.error) { delete kc[m.hesab]; log(`kino: @${m.hesab} arxivi oxunmadı — ${r2.error}`); if (r2.limit) break; continue; }
    const v2 = (r2.media || []).filter(x => x?.media_type === "VIDEO" || x?.media_product_type === "REELS"), n2 = al(v2, m);
    kc[m.hesab] = n2 ? kursor : r2.after || "-";
    log(`kino: @${m.hesab} arxivi — ${v2.length} video, ${n2} namizəd${kc[m.hesab] === "-" ? " (arxiv bitdi)" : ""}`);
  }
  return sirala(out);
}

// --- Səhnə: bütövlük və altyazı ------------------------------------------------------------------------------------------------------
// Whisper-in hissələri (video_yazi.py hisseler: b, s, m) — faylın hamısı (KINO: 3 dəqiqəyədək).
const hisseler = (y, dur) => (Array.isArray(y?.hisseler) ? y.hisseler : []).map(h => ({ b: Number(h?.b), s: Math.min(Number(h?.s), dur), m: clean(h?.m) }))
  .filter(h => /\p{L}/u.test(h.m) && Number.isFinite(h.b) && Number.isFinite(h.s) && h.s > h.b && h.b < dur);
// Danışıq faylın sonunda cümlənin ortasında kəsilirmi (səhnə yarımçıq) → səbəb və ya "".
function sonKesik(seg, dur) {
  const z = seg.at(-1);
  if (!z || z.s < dur - 0.3) return "";
  return /[.!?…]["»”')]?$/u.test(z.m) ? "" : `danışıq faylın sonunda (${z.s.toFixed(1)} s / ${dur.toFixed(1)} s) cümlənin ortasında kəsilir — səhnə yarımçıqdır`;
}
// Altyazının danışığı əhatəsi: altyazısı olan hissələrin müddəti / bütün danışıq.
const ehateOf = (seg, az) => { const cem = seg.reduce((n, h) => n + (h.s - h.b), 0); return cem > 0 ? seg.reduce((n, h, i) => n + (az[i] ? h.s - h.b : 0), 0) / cem : 1; };

const PROMPT = `Sən 8ulduz.az saytının video redaktorusan. Köhnə Azərbaycan filmindən bir səhnəni Instagram, Facebook, YouTube və TikTok üçün
hazırlayırıq: filmin öz səsi gedir, diktor yoxdur, altda azərbaycanca altyazı. Film: "{ad}" ({il}), rejissor {rejissor}.
Paylaşımın mətni (fanat səhifəsi): {metn}
{kadr_qayda}
Danışığın avtomatik yazısı (Whisper, səhv eşidilmiş söz ola bilər), nömrələnmiş hissələr, vaxtı saniyə ilə:
{hisseler}
Tapşırıq:
- "uygun": false — səhnə siyasi (dövlət, partiya, inqilab, rəhbər, təbliğat), müharibə və ya döyüş (atışma, cəbhə, əsgər döyüşü),
  qan, ölüm, işgəncə, dini mübahisə, milli ədavət, ədəbsiz zarafat haqqındadırsa. "siyasi" və "muharibe" sahələrini ayrıca da ver.
- "yumor": true — səhnə gülməli, yumorludur.
- "butov": false — səhnə yarımçıqdır: dialoq və ya hadisə ortada başlayır və ya ortada qırılır. Əmin deyilsənsə true.
- "basliq": 25–90 simvol, azərbaycanca, səhnəni təsvir edən cəlbedici başlıq; filmin adını dırnaqda yaz. Uydurma yox.
- "text": 2–4 cümlə, azərbaycanca: səhnədə nə baş verir, filmin adı və ili. Aktyorun adını yalnız paylaşımın mətnində varsa yaz.
  Rəqəm yalnız ilin özüdür. Söyüş, @hesab, heşteq, keçid yox.
- "altyazi": HƏR nömrəli hissə üçün {"n": nömrə, "az": "..."} — deyilən sözlərin düzgün azərbaycan orfoqrafiyası ilə yazılışı
  (Whisper-in səhvini düzəlt, mənanı dəyişmə, yeni söz əlavə etmə); hissə rusca və ya başqa dildədirsə azərbaycancaya tərcümə et;
  anlaşılmırsa "". Mahnı sözləri də yazılır.
- "etiket": 2–3 azərbaycanca heşteq (# işarəsiz), məsələn kino, azərbaycankinosu.
Yalnız JSON qaytar: {"uygun": true, "siyasi": false, "muharibe": false, "yumor": false, "butov": true, "sebeb": "", "basliq": "...",
"text": "...", "altyazi": [{"n": 1, "az": "..."}], "etiket": []{kadr_json}}`;
const KADR_QAYDA = `Aşağıda səhnənin {n} kadrı var (əvvəlindən sonuna). Bu film kadrıdır — "yayim" sahəsini false yaz. Qalan sahələr:
${VQ.KADR_SETIRLER}`;
function promptOf(c, film, seg, n) {
  return PROMPT.replace("{ad}", () => film.ad).replace("{il}", String(film.il)).replace("{rejissor}", () => (film.rejissor || []).join(", "))
    .replace("{metn}", () => c.metn.slice(0, 600) || "(yoxdur)").replace("{kadr_qayda}", () => (n ? KADR_QAYDA.replace("{n}", String(n)) : ""))
    .replace("{hisseler}", () => (seg.length ? seg.map((h, i) => `${i + 1}. [${h.b.toFixed(1)}–${h.s.toFixed(1)}] ${h.m}`).join("\n") : "(danışıq yoxdur)"))
    .replace("{kadr_json}", () => (n ? `, ${VQ.KADR_JSON}` : ""));
}
const kadrParts = (prompt, jpg) => [{ text: prompt }, ...jpg.flatMap((b, i) => [{ text: `Kadr ${i + 1}:` }, { inline_data: { mime_type: "image/jpeg", data: Buffer.from(b).toString("base64") } }])];
// Mətn və altyazı sətrinin qaydası → səbəb və ya "".
function metnQaydasi(t, { policy, film, D = dil() }) {
  const kenar = D.x?.kenar ? new RegExp(D.x.kenar, "iu") : null;
  const a = { id: "kino", kind: "kino", title: t.slice(0, 160), summary: t, source: "kino", sourceUrl: "", category: "" };
  return D.re.yadHerf?.test(t) ? "yad hərf" : /@|#|https?:/.test(t) ? "@hesab, heşteq və ya keçid" : policy(a) ? "xarici mənbə qaydasından keçmir"
    : VK.muxalifetMetn(t) ? "müxalifət" : kenar?.test(t) ? "qan və ya meyit sözü" : VHS.QUMAR.test(t) ? "qumar və ya mərc" : VQ.yoxla(t, D) || "";
}
// Gemini: başlıq, mətn, altyazı, səhnənin hökmü və kadrlar — bir sorğu. → { title, text, tercume, etiket, yumor } | { yox } | { gec }.
async function metnYaz(c, film, seg, jpg, { env = process.env, fetch: f = globalThis.fetch, policy, log = console.log, kat, gemini = VS.gemini } = {}) {
  if (!env.GEMINI_API_KEY) return { gec: "GEMINI_API_KEY yoxdur" };
  const raw = await gemini(jpg.length ? kadrParts(promptOf(c, film, seg, jpg.length), jpg) : promptOf(c, film, seg, 0), env.GEMINI_API_KEY, f, log, env, { kes: true });
  if (raw == null) return { gec: "Gemini cavab vermir" };
  let j = null;
  try { j = JSON.parse(String(raw).replace(/^```(?:json)?\s*|\s*```$/g, "")); } catch {}
  if (!j || typeof j !== "object") return { yox: "cavab JSON deyil" };
  const sebeb = clean(j.sebeb) ? ` (${clean(j.sebeb).slice(0, 160)})` : "";
  // Kadr: qan, çılpaqlıq, azyaşlı — sahələr cavabda olmalıdır (bağlı qapı). «yayim» bu növdə yoxlanmır: növün özü filmdir.
  if (jpg.length) {
    if (!["qan", "cilpaq", "usaq"].every(k => typeof j[k] === "boolean")) return { gec: "cavabda kadr sahələri yoxdur — yoxlanmamış klip getmir" };
    const h = VQ.kadrHokmu({ ...j, yayim: false });
    if (h) return { yox: `kadr: ${h}${sebeb}` };
  }
  if (j.siyasi === true) return { yox: `siyasi səhnə${sebeb}` };
  if (j.muharibe === true) return { yox: `müharibə və ya döyüş səhnəsi${sebeb}` };
  if (j.uygun === false) return { yox: `Gemini: səhnə uyğun deyil${sebeb}` };
  if (j.butov === false) return { yox: `səhnə yarımçıqdır${sebeb}` };
  if (kat?.yumor.has(normal(film.ad)) && j.yumor !== true) return { yox: `«${film.ad}» filmindən yalnız yumorlu səhnə gedir` };
  const D = dil(), title = VS.dilLatin(clean(j.basliq)).replace(/[.!?…]+$/, ""), text = VS.dilLatin(clean(j.text));
  if (title.length < 20 || title.length > 110) return { yox: `başlıq ${title.length} simvol` };
  if (!text || text.length > 700) return { yox: `mətn ${text.length} simvol` };
  const mq = metnQaydasi(`${title}. ${text}`, { policy, film, D });
  if (mq) return { yox: `mətn: ${mq}` };
  // Altyazı: hər hissə; əhatə ≥ 90% (VY.TERCUME.ehate), hər sətir qaydadan keçir — bir sətir keçməsə səhnə getmir (kəsilmir).
  let tercume = null;
  if (seg.length) {
    const az = seg.map(() => "");
    for (const x of Array.isArray(j.altyazi) ? j.altyazi : []) { const n = Number(x?.n); if (n >= 1 && n <= seg.length) az[n - 1] = VS.dilLatin(clean(x?.az)); }
    const eh = ehateOf(seg, az);
    if (eh < VY.TERCUME.ehate) return { yox: `altyazı danışığın ${Math.round(eh * 100)}%-ni əhatə edir (ən az ${VY.TERCUME.ehate * 100}%)` };
    for (const [i, t] of az.entries()) { const q = t && metnQaydasi(t, { policy, film, D }); if (q) return { yox: `altyazı ${i + 1}: ${q} — «${t.slice(0, 60)}»` }; }
    tercume = { dil: "az", seqmentler: seg.map((h, i) => ({ b: h.b, s: h.s, az: az[i] })).filter(x => x.az), ehate: Math.round(eh * 1000) / 1000 };
  }
  return { title, text, tercume, yumor: j.yumor === true, etiket: VS.hashtags(j.etiket) };
}
function olc(file) {
  try { const p = require("./video-arxiv.cjs").probe(file); return p.dur > 0 ? p : null; } catch { return null; }
}
function redd(state, id, t) { (state.skip ||= {})[id] = t; (state.kx ||= {})[id] = t; }

// Seçim + fayl + yazı + Gemini → xeber.json-un girişi və ya null. zorla: VIDEO_TUR=kino (önizləmə, əl ilə) — vaxt və söndürmə yoxlanmır.
async function hazirla({ now = Date.now(), state, env = process.env, fetch: f = globalThis.fetch, policy, dir, log = console.log, zorla = false, file = FAYL, deps = {} }) {
  if (typeof policy !== "function") throw new Error("kino videosu: xarici mənbə qaydası (xariciPozur) verilməyib");
  const o = options(env), why = zorla ? "" : due(state, now, o);
  if (why) { log(`video: ${why}`); return null; }
  const kat = (deps.siyahi || siyahi)(file);
  if (!kat.hesablar.length) { log("kino: siyahıda hesab yoxdur"); return null; }
  const pool = await namizedler({ kat, state, now, o, env, fetch: f, log, deps });
  if (!pool.length) { log("kino: faylı açıq yeni film klipi yoxdur"); return null; }
  const t = Math.floor(now / 1000), yer = path.join(dir, M.FAYL), bitis = Date.now() + num(env.KINO_VAXT_S, VAXT_S) * 1000;
  fs.mkdirSync(dir, { recursive: true });
  const at = (c, sebeb) => { fs.rmSync(yer, { force: true }); redd(state, c.id, t); log(`kino: ötürülür (${sebeb}) — ${c.link}`); };
  // Uzunluq bilinəndə 30–90 s-lik səhnə öndədir: əvvəl CEHD namizəd yüklənir, uzunluğu ölçülür, sonra sıra.
  let sorulan = 0;
  for (const c of pool.slice(0, CEHD)) {
    if (Date.now() > bitis) { log("kino: bu dövrənin vaxt büdcəsi bitdi"); break; }
    const film = await filmBil(kat, c.film, state, { now, fetch: f, log, deps });
    if (film === undefined) continue;
    if (!film) { at(c, `«${c.film.ad}» (${c.film.il}) kataloqda və Wikidata-da tapılmadı — istinad yazıla bilmir`); continue; }
    if (!(film.rejissor || []).length) { at(c, `«${film.ad}» filminin rejissoru bilinmir — istinad yazıla bilmir`); continue; }
    const q = qadaganmi(kat, film);
    if (q) { at(c, q); continue; }
    const err = await (deps.indir || M.indir)(c.video, yer, f, "https://www.instagram.com/").catch(e => String(e?.message || e).slice(0, 120));
    if (err) { at(c, `fayl alınmadı: ${err}`); continue; }
    const p = (deps.olc || olc)(yer);
    if (!p) { at(c, "faylın uzunluğu oxunmadı"); continue; }
    if (p.dur < MIN_S || p.dur > MAX_S) { at(c, `səhnə ${Math.round(p.dur)} s (${MIN_S}–${MAX_S} s olmalıdır; kəsilmir)`); continue; }
    if (p.dur < USTUN_MIN || p.dur > USTUN_MAX) log(`kino: səhnə ${Math.round(p.dur)} s — üstün aralıq ${USTUN_MIN}–${USTUN_MAX} s deyil, amma bütövdür`);
    const y = (deps.yaz || VY.yaz)(yer, { env: { ...env, YAZI_SANIYE: String(Math.ceil(p.dur) + 1) }, log });
    if (!y && env.VIDEO_YAZI !== "0") { fs.rmSync(yer, { force: true }); log(`kino: danışığın yazısı alınmadı — altyazısız kino getmir, növbəti dövrədə (${c.link})`); continue; }
    const seg = y ? hisseler(y, p.dur) : [];
    const kes = sonKesik(seg, p.dur);
    if (kes) { at(c, kes); continue; }
    if (sorulan >= GEMINI_CEHD) { fs.rmSync(yer, { force: true }); log(`kino: bu dövrənin Gemini payı (${GEMINI_CEHD}) bitdi`); break; }
    sorulan++;
    let jpg = [];
    try { jpg = (deps.kadrlar || M.kadrlar)(yer, { tam: true }) || []; } catch { jpg = []; }
    if (!jpg.length) { fs.rmSync(yer, { force: true }); M.gecYaz(state, c.id, now, M.GEC_DEQ, "kadrlar alınmadı"); log(`kino: kadrlar alınmadı — yoxlanmamış klip getmir (${c.link})`); return null; }
    const s = await (deps.metnYaz || metnYaz)(c, film, seg, jpg, { env, fetch: f, policy, log, kat });
    if (s.gec) { fs.rmSync(yer, { force: true }); M.gecYaz(state, c.id, now, M.GEC_DEQ, s.gec); log(`kino: indi yazılmır (${s.gec}) — növbəti dövrədə`); return null; }
    if (s.yox) { at(c, s.yox); continue; }
    const fk = kredit(film);
    const x = { id: c.id, tur: "kino", kind: "kino", title: s.title, summary: "", text: `${s.text}\n\n${fk}`, category: "", bolme: "Kino",
      source: fk, sourceUrl: c.link, publishedAt: new Date(c.at || now).toISOString(), alts: [],
      film: { ad: film.ad, il: film.il, rejissor: film.rejissor, ...(film.studiya ? { studiya: film.studiya } : {}), ...(film.q ? { q: film.q } : {}) }, film_kredit: fk,
      esli: { metn: c.esli.slice(0, 600), hesab: c.m.hesab }, muellif: `@${c.m.hesab}`, baxis: c.baxis, klip_boyu: Math.round(p.dur * 100) / 100,
      ssenari: "gemini", ses: false, orijinal_ses: true, qol: "orijinal", ...(s.tercume ? { tercume: s.tercume } : { yalniz_basliq: true }),
      ...(s.yumor ? { yumor: true } : {}), ...(s.etiket?.length ? { hashtags: s.etiket } : {}),
      menbeVideo: { file: M.FAYL, url: c.video, sehife: c.link, kredit: fk } };
    log(`kino: @${c.m.hesab} — ${fk}; ${Math.round(p.dur)} s, ${seg.length} danışıq hissəsi${s.tercume ? `, altyazı əhatəsi ${Math.round(s.tercume.ehate * 100)}%` : " (danışıq yoxdur)"}${s.yumor ? ", yumor" : ""} → ${s.title}`);
    return x;
  }
  log(`kino: bu dövrədə ${Math.min(pool.length, CEHD)} namizəddən video alınmadı (hovuzda ${pool.length})`);
  return null;
}
// Paylaşımdan sonra (sosial-video.cjs): gedən klip və filmi.
function yazGeden(state, x, t) {
  (state.kv ||= {})[x.id] = state.kv[x.id] || t;
  if (x.film?.ad && x.film?.il) (state.kf ||= {})[filmAcar(x.film)] = t;
}

module.exports = { FAYL, SEBEKE, MIN_S, MAX_S, USTUN_MIN, USTUN_MAX, FILM_GUN, options, due, normal, filmTap, siyahi, filmAcar, kataloqdan, qadaganmi, wikidata, filmBil,
  kredit, namized, suz, sirala, namizedler, hisseler, sonKesik, ehateOf, promptOf, metnQaydasi, metnYaz, hazirla, yazGeden };
