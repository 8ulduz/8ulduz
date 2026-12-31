// Kanal videoları: xəbər saytlarının öz Telegram kanalları və Instagram hesablarındakı videolar, bizim şərhimizlə (sahib, 2026-11-27).
// Sahib: «A B ni də.. B tək oxuaz la məhdud qalmasın» — B: xəbəri yazan saytın öz Telegram kanalındakı video (Oxu.az xəbərində
// t.me/oxuaze/201842 pəncərəsi, birbaşa mp4); bütün saytlar üçün. Həmin gün: «qutab bölməsi ilə razı deyiləm. Baku VS də sosil
// şəbəkələrdən götürüb öz komentini verib. Biz bunu da etməliyik» — Baku.ws-in Reels-i («Sevgi ilə hazırlanan qutab»: Bakı restoranının
// viral videosu, müəllif @foto_by_gunew göstərilib) və Beşiktaş azarkeşlərinin Batumidəki əsl görüntüsü bizdə yox idi.
//
// Bir modul, iki adapter (seçim, şərh, kredit, yoxlama ortaqdır):
//   telegram   https://t.me/s/<kanal> — kanalın ictimai önizləməsi (açarsız, Bot API yoxdur); postun videosu birbaşa faylla (telesco.pe).
//   instagram  Graph API Business Discovery (bizim açarla başqa biznes hesabının son 12 mediası; media_url — yalnız hesab yükləməyə
//              icazə verəndə və lisenziyalı musiqi olmayanda; yoxdursa Reels ötürülür). Açar: FB_PAGE_TOKEN, IG_USER_ID (və ya səhifənin
//              instagram_business_account-u). Dəqiq sorğu və 2026-11-27 sınağı: docs/sosial-video.md «Kanal videoları».
// Mənbələr: .github/video-kanal.json — yalnız assets/content-policy.js azSources-dakı saytların yoxlanmış kanalları (sayt → kanal və
// kanal → sayt). Siyahıda olmayan sayt faylda olsa da götürülmür (menbeler); işləyərkən kanalın başlığı saytın adını yazmırsa da (bizimdir).
// Axın (sosial-video.cjs kanalSec): vaxtı çatan platforma → kanalların son videoları (TELEGRAM_MAX_SAAT 12, INSTAGRAM_MAX_SAAT 48 saat) →
// süzgəc (aşağıda) → sıra: baxış sürəti (baxış ÷ saat) × güclü istiqamət (video-dil.cjs istiqamet) → Gemini yalnız paylaşımın mətnindən
// başlıq və 3–6 cümləlik diktor mətni yazır (rəqəm mənbədə olmalıdır, VS.checkText + VS.serhAzdir, saytın qaydası) → yalnız seçilənin
// faylı yüklənir (video-menbe.cjs indir: ölçü və imza) → kadrlar seçimin içində yoxlanır (kadrYoxla): başqa saytın böyük başlıq bloku və
// ya yazı örtüyü, qan, çılpaqlıq, azyaşlı zərərçəkənin üzü varsa video götürülmür, növbəti namizəd sınanır (CEHD-ə qədər).
// Qırmızı xətt 2: mənbə siyahıdakı saytdır — paylaşım saytın qaydasından (policyViolation, ünvan saytın öz ünvanı ilə) keçir; müxalifət
// kanalı, hesabı, müəllifi və paylaşımda müxalifət saytı mənbə kimi göstərilibsə götürülmür (muxalifet, muxalifetMetn). Paylaşımda adı
// çəkilən müəllif (@foto_by_gunew) mənbə deyil, görüntünün sahibidir: kreditdə yazılır, müxalifət yoxlamasından keçir.
// Xəbər səhifəsindəki Telegram pəncərəsi (video-menbe.cjs) də buradakı oxuyucunu və müxalifət yoxlamasını işlədir (tgEmbed).
"use strict";
const fs = require("fs"), path = require("path"), crypto = require("crypto");
const S = require("./social.cjs");
const VTK = require("./video-tekrar.cjs");
const VS = require("./video-ssenari.cjs");
const VY = require("./video-yazi.cjs");
const M = require("./video-menbe.cjs");
const VQ = require("./video-qayda.cjs");
const { dil, istiqamet, cixarilir } = require("./video-dil.cjs");

const FAYL = path.join(__dirname, "..", "video-kanal.json");
const QAYDA = path.join(__dirname, "..", "..", "assets", "content-policy.js");
const UA = "Mozilla/5.0 (compatible; 8ulduz-bot; +https://8ulduz.az/)";
const AD = { telegram: "Telegram", instagram: "Instagram" };
const ACAR = { telegram: "tv", instagram: "iv" };
const REFERER = { telegram: "https://t.me/", instagram: "https://www.instagram.com/" };
// TG_SAY: bir dövrədə oxunan Telegram kanalı (önizləmə ~100 KB, açarsız). Instagram: faylı yoxlanmış hesablar (fayl: true) hər dəfə,
// yoxlanmayanlardan IG_SINAQ — sorğu həddi saatda 200-dür, bir dövrədə ən çox 4 sorğu (+1 hesab nömrəsi).
const TG_SAY = 8, IG_SINAQ = 1, CEHD = 3, METN_MIN = VS.SERH_MIN.simvol, METN_MAX = 1500, MIN_S = 4, MAX_S = 176,   // 3 dəqiqə qaydası: sonluqla 180 s (video-xeber.cjs SAHIB_MAX_S)
  KLIP_BOYU = 30, KADR_SAY = M.KADR_SAY;
const HED = { min: VS.SERH_MIN.simvol, max: 650, sentMin: VS.SERH_MIN.cumle, sentMax: 6 };
const BASLIQ_MIN = 25, BASLIQ_MAX = 110;
const clean = S.clean;
const num = (v, d) => (Number.isFinite(Number(v)) && String(v ?? "").trim() !== "" ? Number(v) : d);
const kohne = env => env.VIDEO_TEZLIK === "kohne";   // tezlik: sosial-video.cjs options (2026-11-29: saatda 3–4; köhnə — bir dəyişənlə)
const idOf = s => crypto.createHash("sha1").update(String(s)).digest("hex").slice(0, 16);
const ENT = { quot: '"', amp: "&", apos: "'", lt: "<", gt: ">", nbsp: " ", laquo: "«", raquo: "»", ndash: "–", mdash: "—", hellip: "…", rsquo: "’", lsquo: "‘", rdquo: "”", ldquo: "“" };
const unent = s => String(s ?? "").replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => {
  if (e[0] === "#") { const c = /^#x/i.test(e) ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10); return c > 0 && c < 0x110000 ? String.fromCodePoint(c) : " "; }
  return ENT[e.toLowerCase()] ?? m;
});

// --- Saytın qaydası (assets/content-policy.js: təmiz JSON) və müxalifət ------------------------------------------------------------
let QC = null;
function qayda(file = QAYDA) {
  if (!QC || QC.file !== file) { const s = fs.readFileSync(file, "utf8"); QC = { file, p: JSON.parse(s.slice(s.indexOf("{"), s.lastIndexOf("}") + 1)) }; }
  return QC.p;
}
const AZ = { ə: "e", ı: "i", ö: "o", ü: "u", ş: "s", ç: "c", ğ: "g" };
// Ad müqayisəsi üçün: kiçik hərf, azərbaycan hərfləri latına, işarəsiz («Meydan TV», «@meydantv», «meydan_tv» → «meydantv»).
const norm = s => String(s ?? "").toLocaleLowerCase("az").replace(/[əıöüşçğ]/g, ch => AZ[ch]).normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9а-яё]+/g, "");
const cfg = (file = FAYL) => JSON.parse(fs.readFileSync(file, "utf8"));
// Müxalifət kökləri: profilin siyahısı + bağlı saytların (blockedHosts) adı («meydan.tv» → «meydan»).
function kokler(file = FAYL, Q = qayda()) {
  const host = (Q.blockedHosts || []).map(h => norm(String(h).split(".")[0])).map(k => (k.endsWith("media") && k.length > 8 ? k.slice(0, -5) : k));
  return [...new Set([...(cfg(file).muxalifet || []).map(norm), ...host].filter(k => k.length >= 4))];
}
// Kanal, hesab və müəllif adı (kimlik): kök adın içindədirsə — müxalifət. Tapılan kök və ya "".
function muxalifet(names, { file = FAYL, Q = qayda() } = {}) {
  const k = kokler(file, Q);
  for (const n of (Array.isArray(names) ? names : [names]).map(norm).filter(Boolean)) { const hit = k.find(x => n.includes(x)); if (hit) return hit; }
  return "";
}
// Paylaşımın mətni: müxalifət saytı mənbə kimi (adı, ünvanı, @hesabı, t.me keçidi). Adi sözlər sayılmır — «Azadlıq meydanı» Bakının
// meydanıdır, «Turan-Tovuz» futbol klubudur; ona görə mətndə kök yox, tam ad və ünvan axtarılır, kök yalnız @hesab və keçiddə.
function muxalifetMetn(text, { file = FAYL, Q = qayda() } = {}) {
  const t = String(text ?? "").toLocaleLowerCase("az");
  const ad = [...(cfg(file).muxalifet_adlar || []), ...(Q.blockedHosts || [])].map(x => String(x).toLocaleLowerCase("az")).find(x => x && t.includes(x));
  if (ad) return ad;
  const hesab = [...t.matchAll(/(?:@|t\.me\/|instagram\.com\/)([a-z0-9_.]{3,40})/g)].map(m => m[1]);
  return hesab.length ? muxalifet(hesab, { file, Q }) : "";
}
const policyRx = src => { try { return src ? new RegExp(src, "i") : null; } catch { return null; } };
const testRx = (rx, s) => !!rx && (rx.test(s) || rx.test(String(s).toLocaleLowerCase("az")));

// --- Mənbə siyahısı --------------------------------------------------------------------------------------------------------------
// telegram: { ad (azSources açarı), kanal, yoxlama }, instagram: { ad, hesab, fayl (true | null | false), yoxlama }, aktiv? (false — söndürülüb).
function kecerli(m, nov) {
  if (!m || typeof m !== "object") return "obyekt deyil";
  if (!clean(m.ad)) return "ad";
  if (nov === "telegram" && !/^[A-Za-z][A-Za-z0-9_]{3,31}$/.test(String(m.kanal || ""))) return "kanal";
  if (nov === "instagram" && !/^[A-Za-z0-9._]{1,30}$/.test(String(m.hesab || ""))) return "hesab";
  if (!clean(m.yoxlama)) return "yoxlama (sayt → kanal, kanal → sayt)";
  return "";
}
// Yalnız siyahıdakı sayt (azSources), bağlı olmayan, müxalifət adı daşımayan kanal. sayt: saytın öz ünvanı (qaydanın yoxlaması üçün).
function menbeler(file = FAYL, Q = qayda()) {
  const j = cfg(file), out = { telegram: [], instagram: [], atilan: [] };
  for (const nov of ["telegram", "instagram"]) {
    for (const m of Array.isArray(j[nov]) ? j[nov] : []) {
      const d = Q.azSources?.[m?.ad]?.[0], why = kecerli(m, nov) || (!d ? "sayt siyahıda (azSources) yoxdur" : "")
        || ((Q.blockedHosts || []).some(h => d === h || d.endsWith(`.${h}`)) ? "bağlı sayt" : "") || (muxalifet([m.kanal || m.hesab, m.ad], { file, Q }) ? "müxalifət adı" : "");
      if (why) { out.atilan.push(`${nov} ${m?.kanal || m?.hesab || "?"}: ${why}`); continue; }
      if (m.aktiv === false) continue;
      out[nov].push({ ...m, nov, domen: d, sayt: `https://${d}/` });
    }
  }
  return out;
}

// --- Telegram: ictimai səhifənin oxunması --------------------------------------------------------------------------------------------
const TG_FAYL = /^https:\/\/(?:[a-z0-9-]+\.)*(?:telesco\.pe|cdn-telegram\.org|telegram-cdn\.org)\/file\/[^\s"'<>]+$/i;
const sayi = s => { const m = String(s || "").trim().match(/^([\d.,]+)\s*([KM])?$/i); if (!m) return 0; const n = Number(m[1].replace(",", ".")); return Math.round(n * (m[2] ? (/k/i.test(m[2]) ? 1e3 : 1e6) : 1)); };
const muddet = s => { const p = String(s || "").trim().split(":").map(Number); return p.length >= 2 && p.every(Number.isFinite) ? p.reduce((a, x) => a * 60 + x, 0) : 0; };
const tgMetn = raw => unent(String(raw || "").replace(/<br\s*\/?>/gi, "\n").replace(/<[^>]+>/g, "")).replace(/[ \t ]+/g, " ").replace(/ *\n */g, "\n").trim();
// Postlar (t.me/s/<kanal> və ya ?embed=1 səhifəsi): [{ post, kanal, id, ad, fwd, video, dur, text, links, at, baxis, link }].
// Albomda birinci video götürülür. «Media is too big» postunda fayl yoxdur (video: "").
function tgPostlar(html, qebz = false) {
  const out = [];
  for (const b of String(html || "").split(/(?=<div class="tgme_widget_message\b[^"]*"[^>]*\bdata-post=")/).slice(1)) {
    const post = (b.match(/^<div[^>]*\bdata-post="([A-Za-z][A-Za-z0-9_]{3,31}\/\d{1,10})"/) || [])[1];
    if (!post) continue;
    const [kanal, id] = post.split("/");
    const f = b.match(/class="tgme_widget_message_forwarded_from[^"]*"[^>]*>([\s\S]*?)<\/div>/);
    const fwd = f ? { ad: tgMetn(f[1]).replace(/^Forwarded from\s*/i, "").trim(), kanal: (f[1].match(/href="https:\/\/t\.me\/([A-Za-z0-9_]{4,32})/) || [])[1] || "" } : null;
    const video = [...b.matchAll(/<video\b[^>]*\bsrc="([^"]+)"/g)].map(m => unent(m[1])).find(u => TG_FAYL.test(u)) || "";
    const raw = (b.match(/class="tgme_widget_message_text[^"]*"[^>]*>([\s\S]*?)<\/div>/) || [])[1] || "";
    out.push({ post, kanal, id, ad: tgMetn((b.match(/class="tgme_widget_message_owner_name"[^>]*>([\s\S]*?)<\/a>/) || [])[1]), fwd, video,
      ...(qebz && {deyisib:/\bedited\b|message_edit/i.test(b),
        media:/<video\b|tgme_widget_message_(?:video|document|grouped|media|round)|media is too big|not supported/i.test(b)}),
      dur: muddet((b.match(/class="message_video_duration[^"]*"[^>]*>([^<]*)</) || [])[1]), text: tgMetn(raw),
      links: [...raw.matchAll(/href="([^"]+)"/g)].map(m => unent(m[1])), at: Date.parse((b.match(/<time\b[^>]*\bdatetime="([^"]+)"/) || [])[1] || "") || 0,
      baxis: sayi((b.match(/class="tgme_widget_message_views"[^>]*>([^<]*)</) || [])[1]), link: `https://t.me/${post}` });
  }
  return out;
}
// Kanalın başlığı, istifadəçi adı, təsviri və postları.
function tgKanal(html, {qebz=false}={}) {
  const s = String(html || "");
  return { ad: tgMetn((s.match(/class="tgme_channel_info_header_title"[^>]*>([\s\S]*?)<\/div>/) || [])[1]),
    kanal: tgMetn((s.match(/class="tgme_channel_info_header_username"[^>]*>([\s\S]*?)<\/div>/) || [])[1]).replace(/^@/, ""),
    tesvir: tgMetn((s.match(/class="tgme_channel_info_description"[^>]*>([\s\S]*?)<\/div>/) || [])[1]), postlar: tgPostlar(s,qebz) };
}
// Kanal hələ də o saytındır: istifadəçi adı eynidir, başlıq və ya təsvir saytın adını və ya ünvanını yazır (kanal satılsa, adı dəyişsə — yox).
function bizimdir(info, m) {
  if (!info?.kanal || norm(info.kanal) !== norm(m.kanal)) return false;
  const t = norm(`${info.ad} ${info.tesvir}`), label = norm(String(m.domen || "").split(".")[0]), key = norm(m.ad);
  return (label.length >= 3 && t.includes(label)) || (key.length >= 3 && t.includes(key));
}

async function oxu(url, f, referer = "", timeout=20000) {
  const r = await f(url, { headers: { "user-agent": UA, ...(referer ? { referer } : {}) }, signal: AbortSignal.timeout(timeout) }).catch(() => null);
  return r?.ok && r.text ? String(await r.text().catch(() => "")).slice(0, 3e6) : "";
}

// --- Instagram: Business Discovery ----------------------------------------------------------------------------------------------
// Açar sorğunun ünvanındadır (Graph API-nin sənədləşmiş yolu, meta-yoxla.cjs ilə eyni): ünvan heç vaxt jurnala yazılmır, xəta mətnindən
// açar silinir (gizle). İş axınında açar GitHub sirridir — jurnalda maskalanır.
const IG_SAHE = "id,caption,media_product_type,media_type,media_url,permalink,timestamp,like_count,comments_count,view_count";
const graph = env => `https://graph.facebook.com/${env.FB_GRAPH_VERSION || "v27.0"}/`;
const gizle = (s, env = process.env) => [env.FB_PAGE_TOKEN].filter(k => k && k.length > 8).reduce((m, k) => m.split(k).join("***"), String(s ?? ""));
async function gjson(url, f) {
  const r = await f(url, { signal: AbortSignal.timeout(20000) }).catch(() => null);
  return r?.json ? r.json().catch(() => ({})) : {};
}
// Bizim Instagram hesabının nömrəsi: IG_USER_ID, yoxsa Facebook səhifəsinin instagram_business_account-u. Tapılan nömrə prosesdə yadda
// qalır (IG_HESAB): isti iş bir prosesdə ~45 s-dən bir seçir, IG_USER_ID (Variables) qoyulmayıb — hər dövrədə bu sorğu Meta-nın saatlıq
// tətbiq həddinə (#4) saatda ~80 sorğu əlavə edirdi (2026-12-07, iş 47833963728: «Application request limit reached»).
const IG_HESAB = new Map();
// Bizim hesabın nömrəsi işlər arasında da saxlanır (koordinator, 2026-12-07): state.ig = { p: FB_PAGE_ID, id, t } IG_HESAB_SAAT saat.
// Tapılanda nömrə jurnala bir dəfə açıq yazılır — sirr deyil, IG_USER_ID Variables-a yazıla bilər (token yazılmır).
const IG_HESAB_SAAT = 24;
async function igHesab(env, f, { state = null, now = Date.now(), log = () => {} } = {}) {
  if (/^\d{5,25}$/.test(String(env.IG_USER_ID || ""))) return env.IG_USER_ID;
  if (!env.FB_PAGE_ID) return "";
  if (IG_HESAB.has(env.FB_PAGE_ID)) return IG_HESAB.get(env.FB_PAGE_ID);
  const sec = Math.floor(now / 1000), k = state?.ig;
  if (k && String(k.p) === String(env.FB_PAGE_ID) && /^\d{1,25}$/.test(String(k.id || "")) && sec - Number(k.t) < IG_HESAB_SAAT * 3600 && Number(k.t) <= sec) {
    IG_HESAB.set(env.FB_PAGE_ID, String(k.id));
    return String(k.id);
  }
  const j = await gjson(`${graph(env)}${encodeURIComponent(env.FB_PAGE_ID)}?${new URLSearchParams({ fields: "instagram_business_account", access_token: env.FB_PAGE_TOKEN })}`, f);
  const id = String(j?.instagram_business_account?.id || "");
  if (/^\d{1,25}$/.test(id)) {
    IG_HESAB.set(env.FB_PAGE_ID, id);
    if (state) { if (state.ig?.id !== id) log(`instagram: bizim hesabın nömrəsi ${id} — IG_USER_ID Variables-a yazıla bilər`); state.ig = { p: String(env.FB_PAGE_ID), id, t: sec }; }
    return id;
  }
  return "";
}
// Meta tətbiqinin saatlıq həddi paylaşımla ortaqdır (eyni FB_PAGE_TOKEN, eyni tətbiq): #4-də Instagram/Facebook-a dərc də dayanır
// (sosial-video.cjs GERI_KOD — tezliyin sığortası; video-hesab.cjs YUK_HEDD). Oxuma paylaşımı qorumalıdır: x-app-usage (faizlə) YUK_HEDD-ə
// çatanda və ya həddin cavabı (#4, #17, #32, #613) gələndə Business Discovery YUK_DEQ dəqiqə oxunmur — kanal və hesab videosu eyni state.hu-nu
// oxuyur. Əvvəl kanal yolu həddə yalnız həmin dövrədə dayanırdı, ~45 s sonra yenə soruşurdu (7.12, 13:54–14:02: 9 dövrədə 6 dəfə #4).
// Hədd 75% (sahib, 2026-12-10 — saatın zəmanəti): ölçü (09–10.12, 284 iş) — istifadə 1178 dəfə düz 60–63%-də idi: kanallar həddə
// çatan kimi 20 dəqiqə oxunmurdu, sərhəd özümüzün oxumamız idi. Paylaşımın özü saatda ~4 video × bir neçə sorğudur (< 10%); 75% ilə 100%
// arasında 25% ehtiyat qalır (#4 — sığorta, GERI_KOD — yenə uzaqdır). Media sayı 12 → 8: sorğunun vaxt payı mediaların sayı ilə böyüyür
// (video-hesab.cjs ölçüsü: 50 media ~1,6%), 8 paylaşım xəbər hesabının son 2–4 saatıdır — zəmanətin 180 dəqiqəlik təzəliyini örtür.
const YUK_HEDD = 75, YUK_DEQ = 20, IG_MEDIA = 8;
function yukOf(h) {
  try { const j = JSON.parse(String(h || "")); return Math.max(0, ...["call_count", "total_cputime", "total_time"].map(k => Number(j?.[k]) || 0)); } catch { return 0; }
}
// Instagram hesabları indi oxunmursa səbəb (state.hu: { t, p } — son ölçü; p 100 — həddin cavabı), yoxsa "".
function metaYuk(state, now) {
  const hu = state?.hu, sec = now / 1000;
  if (!hu || !(Number(hu.p) >= YUK_HEDD) || sec - Number(hu.t) >= YUK_DEQ * 60) return "";
  return `Meta istifadəsi ${Number(hu.p) >= 100 ? "həddə çatıb" : `${hu.p}%`} (hədd ${YUK_HEDD}%) — Instagram hesabları ${Math.ceil(YUK_DEQ - (sec - Number(hu.t)) / 60)} dəq oxunmur, paylaşım qorunur`;
}
// Hesabın son 12 mediası: { media } və ya { error, limit } (limit: sorğu həddi — bu dövrədə Instagram-a bir də sorğu yoxdur).
async function igMedia(hesab, { ig, env, fetch: f }) {
  const fields = `business_discovery.username(${hesab}){username,followers_count,media.limit(${IG_MEDIA}){${IG_SAHE}}}`;
  const r = await f(`${graph(env)}${encodeURIComponent(ig)}?${new URLSearchParams({ fields, access_token: env.FB_PAGE_TOKEN })}`, { signal: AbortSignal.timeout(20000) }).catch(() => null);
  const j = r?.json ? await r.json().catch(() => ({})) : {}, yuk = yukOf(r?.headers?.get?.("x-app-usage"));
  if (j?.error || !j?.business_discovery) {
    const code = Number(j?.error?.code);
    return { error: gizle(`${j?.error?.message || "cavab yoxdur"}${code ? ` (#${code})` : ""}`, env).slice(0, 200), limit: [4, 17, 32, 613].includes(code), yuk };
  }
  return { media: Array.isArray(j.business_discovery.media?.data) ? j.business_discovery.media.data : [], yuk };
}

// --- Paylaşımın mətni, müəllifi, krediti ----------------------------------------------------------------------------------------
// Diktor mətni üçün: keçid, emoji, heşteq və kanalın öz çağırış sətirləri («Son xəbərlər», «Bizimlə əlaqə», «Ətraflı: …») atılır.
const CAGIRIS = /^(ətraflı|daha ətraflı|son xəbərlər|bizimlə əlaqə|abunə ol|kanala qoşul|kanalımıza|bizi izləyin|izləyin|xəbərləri bizdən|подписаться|подписывайтесь|наш канал)(?![\p{L}\p{N}])/iu;
function metnTemiz(s) {
  return String(s ?? "").replace(/https?:\/\/\S+|www\.\S+/gi, " ").replace(/#[\p{L}\p{N}_]+/gu, " ")
    .replace(/[\p{Extended_Pictographic}\u{1F1E6}-\u{1F1FF}️‍⃣▪️♦️•►▶️➡️⬇️👉]/gu, " ")
    .split(/\n+/).map(x => x.replace(/\s+/g, " ").trim()).filter(x => x && !CAGIRIS.test(x) && (x.match(/\p{L}/gu) || []).length >= 3)
    .filter(x => !/^@?[\p{L}\p{N}_.]+(?:\s*\|\s*@?[\p{L}\p{N}_.]+)*$/u.test(x) || x.split(" ").length > 3).join("\n").slice(0, METN_MAX);
}
// Paylaşımda adı çəkilən müəllif: kredit sözündən sonrakı (və ya öz sətrindəki) @hesab — kanalın, bizim və bot hesabı deyil — və ya
// «Görüntü:/Çəkiliş:/Video: Ad». Mətnin içində adı çəkilən adam («futbolçu @x qol vurdu») müəllif sayılmır; «Müəllif: Ad» də yox —
// Kulis.az-da şeirin müəllifidir (2026-11-27: «Müəllif: Osman Sarıvəlli», görüntünün sahibi deyil).
const KREDIT_SOZ = /(?:(?<!\p{L})(?:müəllif|görüntü|video|çəkiliş|kadr|mənbə|credit|via|by)|📹|🎥|📸|🎬|©)[\s:\-–—]*$/iu;
function muellifOf(text, own = []) {
  const s = String(text ?? ""), mine = new Set([...own, "8ulduz", "8ulduz.az"].map(norm));
  for (const m of s.matchAll(/(?:^|[^\p{L}\p{N}_@.])@([A-Za-z0-9_](?:[A-Za-z0-9_.]{0,28}[A-Za-z0-9_])?)/gu)) {
    const i = m.index + m[0].indexOf("@"), setir = s.slice(s.lastIndexOf("\n", i) + 1, (s.indexOf("\n", i) + 1 || s.length + 1) - 1);
    const kredit = KREDIT_SOZ.test(s.slice(Math.max(0, i - 30), i)) || setir.replace(/[\p{Extended_Pictographic}\uFE0F\s|]/gu, "") === `@${m[1]}`;
    if (kredit && !mine.has(norm(m[1])) && !/bot$/i.test(m[1])) return `@${m[1]}`;
  }
  const a = s.match(/(?:^|\n)\s*(?:görüntü|çəkiliş|video|kadr)\s*:\s*([^\n@#]{2,40}?)\s*(?:\n|$)/iu);
  return a && !/https?:/i.test(a[1]) ? clean(a[1]).replace(/[.,;:]+$/, "") : "";
}
// «Oxu.az (Telegram)», «Baku.ws (Instagram), @foto_by_gunew»: videoda və post mətnində «Görüntü: …».
const kredit = (ad, platforma, muellif = "") => `${clean(ad)} (${AD[platforma] || platforma})${muellif ? `, ${muellif}` : ""}`;
const basliq0 = metn => S.cut(String(metn || "").split("\n")[0], 160);

// --- Tezlik ---------------------------------------------------------------------------------------------------------------------
// Hər platformanın öz həddi və arası (state.tv, state.iv: video → vaxt); ümumi fasiləyə və gündəlik həddə (VIDEO_GUNDE) sayılır.
// Düstur (sahib, 2026-11-30): Azərbaycan hadisəsi saatda 2–3 (gündə 32–48) — kanalın payı böyüdü: Telegram 16/gün, ara 30 dəq; Instagram
// 16/gün, ara 45 dəq (29 noyabr: 10/45 və 10/60 — gündə 20 Azərbaycan payına çatmırdı).
// Təzəlik (social.cjs tezeOptions; koordinator, 2026-11-30): paylaşım AZ_YAS_DEQ (30) dəqiqədən köhnədirsə namizəd deyil, sırada yaşın
// çəkisi var. Ölçü (27–30.11, 34 kanal videosu): seçiləndə yaş median 69 dəq, ən pisi 10,7 saat («Sumqayıtda metal zavodunda
// partlayış…»). Səbəb: 31 Telegram kanalından dövrədə 8-i oxunurdu və yalnız platformanın arası (30/45 dəq) dolanda — kanal ~2 saatda
// bir oxunurdu; sıra «baxış ÷ max(1 saat, yaş)» idi — ilk saatın təzə paylaşımı baxışı yığılmış köhnəyə uduzurdu. İndi təzəlik açıq
// olanda platformanın arası yoxdur (gündəlik həddi qalır; pəncərənin 15 dəqiqəlik arası da), hər dövrədə bütün Telegram kanalları
// oxunur (TELEGRAM_OXU), baxış sürəti faktiki yaşla (ən az 10 dəq) sayılır.
function options(env = process.env) {
  const te = S.tezeOptions(env), t = te.on && !kohne(env);
  const az = t ? { azDeq: te.az, saat: { from: te.from, to: te.to } } : {};
  return {
    telegram: { on: env.TELEGRAM_VIDEO !== "0", perDay: num(env.TELEGRAM_GUNDE, kohne(env) ? 6 : 16), gapMin: num(env.TELEGRAM_ARA_MIN, kohne(env) ? 90 : t ? 0 : 30), maxAgeH: num(env.TELEGRAM_MAX_SAAT, 12),
      // Sıxlaşdırma (koordinator, 2026-12-01): siyahının ilk TELEGRAM_TEZ_SAY (12) kanalı və son 7 gündə videosu getmiş kanal (state.kh)
      // TELEGRAM_OXU_TEZ_S (30) saniyədən bir, qalanı TELEGRAM_OXU_S (120) saniyədən bir oxunur. Ölçü (24–30.11, 40 kanal videosu): oxuaze 5,
      // apa_az 3, kulis_az, qafqazinfo, Axaraz, gencexeberaz 2-şər — hadisə bir neçə əsas kanaldan gəlir.
      oxu: num(env.TELEGRAM_OXU, t ? 99 : TG_SAY), oxuS: num(env.TELEGRAM_OXU_S, t ? 120 : 0), oxuTezS: num(env.TELEGRAM_OXU_TEZ_S, t ? 30 : 0), tezSay: num(env.TELEGRAM_TEZ_SAY, t ? 12 : 0), ...az },
    instagram: { on: env.INSTAGRAM_VIDEO !== "0", perDay: num(env.INSTAGRAM_GUNDE, kohne(env) ? 6 : 16), gapMin: num(env.INSTAGRAM_ARA_MIN, kohne(env) ? 120 : t ? 0 : 45), maxAgeH: num(env.INSTAGRAM_MAX_SAAT, 48), oxuS: num(env.INSTAGRAM_OXU_S, t ? 150 : 0), ...az },
  };
}
const SOND = { telegram: "TELEGRAM_VIDEO=0", instagram: "INSTAGRAM_VIDEO=0" };
function dueBir(state, now, o, p) {
  if (!o[p].on) return `${AD[p]} videosu söndürülüb (${SOND[p]})`;
  const sec = now / 1000, times = Object.values(state?.[ACAR[p]] || {});
  const day = times.filter(t => sec - t < 86400).length;
  if (day >= o[p].perDay) return `24 saatda ${day} ${AD[p]} videosu (hədd ${o[p].perDay})`;
  const ago = Math.floor((sec - Math.max(0, ...times)) / 60);
  if (ago < o[p].gapMin) return `son ${AD[p]} videosu ${ago} dəq əvvəl (ara ${o[p].gapMin} dəq)`;
  return "";
}
// Vaxtı çatan platformalar, ən çoxdan videosu olmayan əvvəl. zorla (VIDEO_TUR=kanal): söndürülməyən hər biri.
function sira(state, now, o = options(), zorla = false) {
  const last = p => Math.max(0, ...Object.values(state?.[ACAR[p]] || {}));
  return ["telegram", "instagram"].filter(p => (zorla ? o[p].on : !dueBir(state, now, o, p))).sort((a, b) => last(a) - last(b));
}
const due = (state, now, o = options(), zorla = false) => (sira(state, now, o, zorla).length ? "" : ["telegram", "instagram"].map(p => dueBir(state, now, o, p) || `${AD[p]} söndürülüb`).join("; "));

// --- Namizədlər -----------------------------------------------------------------------------------------------------------------
// Növbə: ən çoxdan oxunmayan kanal əvvəl (state.km: «tg:<kanal>», «ig:<hesab>» → vaxt).
function novbe(list, state, pre) {
  const last = m => (state?.km || {})[`${pre}:${m.kanal || m.hesab}`] || 0;
  return list.map((m, i) => ({ m, i })).sort((a, b) => last(a.m) - last(b.m) || a.i - b.i).map(x => x.m);
}
// Namizəd: { id, platforma, m, link, video, at, baxis, dur, esli, metn, muellif } → "" (uyğundur) və ya səbəb. bos: səbəb jurnala yazılmır,
// siyahıya (skip) düşmür (köhnə, videosuz, işlənmiş).
// el: əl ilə seçilən paylaşım (hazirla yalniz) — yalnız «işlənib», yaş və «eyni mövzuda video var» blokları keçilir; qalan hamısı qüvvədədir.
function suz(c, { now, o, state, policy, D = dil(), el = false }) {
  if (!c.video) return { bos: "video yoxdur" };
  if (!el && (state?.[ACAR[c.platforma]]?.[c.id] || state?.v?.[c.id] || state?.skip?.[c.id])) return { bos: "işlənib" };
  if (!c.at || c.at - now > 600e3 || (!el && now - c.at > o.maxAgeH * 3600e3)) return { bos: "köhnədir" };
  if (!el && o.azDeq && S.yasDeq(c.at, now, o.saat, true) > o.azDeq) return { bos: "köhnədir" };
  if (c.fwd) return { yox: `başqa kanaldan yönləndirilib (${c.fwd.ad || c.fwd.kanal || "?"})` };
  if (c.dur && (c.dur < MIN_S || c.dur > MAX_S)) return { yox: `video ${c.dur} s` };
  if (c.metn.length < METN_MIN) return { yox: `mətn qısadır (${c.metn.length} simvol, ən az ${METN_MIN})` };
  // Videonun dili profildədir (xəbər videosunda lent.dil kimi): başqa dildə yazan kanalın postu (Haqqin.az rusca) götürülmür.
  if (!D.re.herf.test(c.metn)) return { yox: "mətn videonun dilində deyil" };
  const title = basliq0(c.metn), kenar = D.x?.kenar ? new RegExp(D.x.kenar, "iu") : null;
  if (VS.protokol({ title })) return { yox: "protokol (görüş, qəbul, təbrik)" };
  // Xidmət xəbəri (sahib, 2026-11-30): məzənnədən video yoxdur; hava proqnozundan ayrıca video yoxdur (gündə bir hava videosu). Tıxac
  // paylaşımı (kanalın öz videosu — real kadr) adi qayda ilə gedir: yol hadisəsinin videosu hadisə videosudur.
  if (D.re.xidmetValyuta?.test(title)) return { yox: "məzənnə xəbəri (video hazırlanmır)" };
  if (D.re.xidmetHava?.test(title)) return { yox: "hava proqnozu (gündə bir hava videosu gedir)" };
  if (kenar?.test(c.metn)) return { yox: "qan və ya meyit sözü" };
  if (M.yayim({ title: c.metn }, D)) return { yox: "film, serial, klip kadrı ola bilər" };
  if (cixarilir(c.metn, D)) return { yox: "heyvan, təbiət, kosmos (insan hadisəsi yoxdur)" };
  const mx = muxalifetMetn(c.esli) || (c.muellif ? muxalifet(c.muellif) : "");
  if (mx) return { yox: `müxalifət mənbəsi (${mx})` };
  if (policy({ id: c.id, title, summary: c.metn, source: c.m.ad, sourceUrl: c.m.sayt, category: "", lang: D.lent.dil })) return { yox: "saytın qaydasından keçmir" };
  const topic = S.topicOf({ title, summary: c.metn }, c.at / 1000);
  if (!el && (state?.topics || []).some(t => S.sameTopic(t, topic))) return { yox: "eyni mövzuda video var" };
  return {};
}
// Sıra: baxış sürəti × tamaşaçı marağı — rəsmi tədbir (zəif mövzu, lent.ceki.zeif) zəif əmsalla, yoxsa güclü istiqamətin əmsalı
// (sosial-video.cjs cekisi kimi; «Video mövzuları»).
function bal(c, now, D = dil(), o = {}) {
  const k = D.re.zeif?.test(basliq0(c.metn)) ? Number(D.lent.ceki?.zeif_emsal) || 1 : istiqamet(c.metn, D)?.emsal || 1;
  if (!o.azDeq) return (c.baxis / Math.max(1, (now - c.at) / 3600e3)) * k;
  // Təzəlik: baxış sürəti faktiki yaşla (ən az 10 dəqiqə) və yaşın çəkisi — köhnə paylaşım yığılmış baxışı ilə önə keçmir.
  const yas = S.yasDeq(c.at, now, o.saat, true);
  return (c.baxis / Math.max(10, (now - c.at) / 60e3)) * 60 * k * S.tezlik(yas, o.azDeq);
}

function tgNamized(p, m) {
  const own = [m.kanal, p.kanal];
  return { id: idOf(`tg:${p.post.toLowerCase()}`), platforma: "telegram", m, link: p.link, video: p.video, at: p.at, baxis: p.baxis, dur: p.dur, fwd: p.fwd,
    esli: p.text, metn: metnTemiz(p.text), muellif: muellifOf(p.text, own) };
}
function igNamized(x, m) {
  const text = String(x?.caption || "");
  return { id: idOf(`ig:${x?.id}`), platforma: "instagram", m, link: /^https:\/\/(www\.)?instagram\.com\//.test(x?.permalink || "") ? x.permalink : `https://www.instagram.com/${m.hesab}/`,
    video: /^https:\/\//.test(x?.media_url || "") ? x.media_url : "", at: Date.parse(x?.timestamp || "") || 0, baxis: Number(x?.view_count ?? x?.like_count ?? 0) || 0, dur: 0,
    fwd: null, esli: text, metn: metnTemiz(text), muellif: muellifOf(text, [m.hesab]) };
}

// Qısa paylaşımın faktları eyni hadisənin sayt xəbərindən (sahib, 2026-12-07: «Hər ikisi olsun»). Ölçü (7.12, 11:40–14:50): Telegram-da faylı
// olan ~22 videodan yalnız 3-nün mətni METN_MIN-ə (180) çatırdı — «"Qarabağ"ın futbolçuları balaca azarkeşləri belə sevindirdilər» (62),
// «Gəncə prospekti istiliklə təchiz edilməyib» (42) videosuz qaldı. Kanallar başlığı yazır, faktlar saytdadır. Burada mətnə yalnız EYNİ
// hadisənin lent xəbəri (canlı lent də, saytın qaydasından keçmiş) qoşulur; METN_MIN, çıxış qapıları (≥3 cümlə, checkText — faktlar bu
// mənbə mətnindən yoxlanır), kadr və başlıq-kadr yoxlaması dəyişmir. Eyni hadisə: xəbər paylaşımdan FAKT_EVVEL_H saat əvvəl ilə FAKT_SONRA_H
// saat sonra arasındadır, paylaşımın birinci sətri ilə xəbərin başlığından qısasının kök sözlərinin ən az FAKT_ORAN-ı (ən az FAKT_MIN kök) ortaqdır və
// birinci sətirdəki hər rəqəm (hesab, tarix, say) xəbərdə var. «Qurban Qurbanov püşkü dəyərləndirdi»yə həmin adamın başqa müsahibəsi,
// «1:1»-ə «1:2» qoşulmur. Uyğun xəbər yoxdursa paylaşım əvvəlki kimi ötürülür, amma «işlənib» yazılmır: sayt xəbəri çox vaxt kanaldan bir
// neçə dəqiqə sonra düşür — növbəti dövrə yenə yoxlayır (təzəlik həddi AZ_YAS_DEQ qalır).
const FAKT_EVVEL_H = 6, FAKT_SONRA_H = 2, FAKT_ORAN = 0.75, FAKT_MIN = 3, FAKT_MAX = 900;
const FAKT_STOP = new Set(["belə", "daha", "üçün", "olub", "olan", "edib", "edil", "bunu", "həmi", "sonr", "artı", "barə", "haqq", "video", "foto", "yeni", "xəbə"]);
const kokler5 = t => [...new Set((String(t || "").toLocaleLowerCase("az").match(/\p{L}{4,}/gu) || []).map(w => w.slice(0, 5)).filter(w => !FAKT_STOP.has(w.slice(0, 4))))];
const reqemler = t => String(t || "").match(/\d+(?:[.,:]\d+)*/g) || [];
function faktXeberi(c, articles, { policy = () => false, D = dil() } = {}) {
  const ilk = String(c.esli || c.metn || "").split("\n").map(x => clean(x)).find(x => (x.match(/\p{L}/gu) || []).length >= 3) || "";
  const P = kokler5(ilk), num = reqemler(ilk);
  if (P.length < FAKT_MIN || !c.at) return null;
  let best = null;
  for (const a of articles || []) {
    const at = Date.parse(a?.publishedAt || "");
    if (!a?.title || !Number.isFinite(at) || at < c.at - FAKT_EVVEL_H * 3600e3 || at > c.at + FAKT_SONRA_H * 3600e3) continue;
    if (a.lang && D.lent?.dil && a.lang !== D.lent.dil) continue;
    const A = new Set(kokler5(a.title)), ortaq = P.filter(w => A.has(w)).length;
    if (ortaq < FAKT_MIN || ortaq / Math.min(P.length, A.size) < FAKT_ORAN) continue;
    const metn = `${clean(a.title)} ${clean(a.summary)}`;
    if (num.some(n => !metn.includes(n))) continue;
    if (!clean(a.summary) || policy(a) || muxalifetMetn(metn)) continue;
    const bal = ortaq / Math.min(P.length, A.size);
    if (!best || bal > best.bal || (bal === best.bal && at > best.at)) best = { a, bal, at };
  }
  return best?.a || null;
}
// Qısa paylaşımın tamamlanmış nüsxəsi (metn — paylaşım + sayt xəbəri; esli dəyişmir) və ya null.
function faktla(c, articles, o = {}) {
  if (!c?.video || c.metn.length >= METN_MIN) return null;
  const a = faktXeberi(c, articles, o);
  if (!a) return null;
  const ek = S.cut(`${clean(a.title)}. ${clean(a.summary)}`, FAKT_MAX);
  return { ...c, metn: `${c.metn ? `${c.metn}\n\n` : ""}${ek}`.slice(0, METN_MAX), fakt: { id: a.id, source: a.source || "", title: clean(a.title) } };
}
async function namizedler(p, { list, state, now, o, env, fetch: f, policy, log, deps = {}, articles = [], oxunmus }) {
  const read = deps.oxu || oxu, out = [], sec = Math.floor(now / 1000), say = { yox: 0 };
  const al = c1 => {
    let c = c1;
    if (VTK.texnologiya({ title:c?.metn })) return;
    if (c?.id) { const gs = (state.gs ||= {}); gs[c.id] ||= sec; }   // ilk görünmə (sosial-video.cjs ilkGor) — gecikmənin aşkarlama hissəsi
    let r = suz(c, { now, o: o[p], state, policy });
    if (r.bos) return;
    if (/mətn qısadır/.test(r.yox || "")) {
      const t = faktla(c1, articles, { policy });
      if (!t) return;   // uyğun sayt xəbəri hələ yoxdur — ötürülür, «işlənib» yazılmır (növbəti dövrə yenə yoxlayır)
      c = t; r = suz(c, { now, o: o[p], state, policy });
      if (r.bos) return;
      if (!r.yox) log(`kanal videosu: qısa paylaşımın faktları eyni hadisənin sayt xəbərindən — ${t.fakt.source}: «${t.fakt.title}» — ${c.link}`);
    }
    if (r.yox) { (state.skip ||= {})[c.id] = sec; say.yox++; if (!/qısadır|video \d|dilində deyil/.test(r.yox)) log(`kanal videosu: ötürülür (${r.yox}) — ${c.link}`); return; }
    // Reportaj yalnız saytda təsdiqlənmiş eyni hadisənin sırasını dəyişə bilər.
    const xb = xeberTap(articles,c,now);
    const signal = xb && !policy(xb) ? S.reportajBal(xb,now) : 1;
    out.push({ ...c, gs: state?.gs?.[c.id], bal: bal(c, now, undefined, o[p])*signal });
  };
  // Xam sətirləri saxla. Təcili süzgəc hovuzu daraldır, adi seçim isə
  // öz yaş, mənbə, təkrar və mövzu yoxlamalarını yenidən aparmalıdır.
  const rows = oxunmus?.get(p);
  if (rows) {
    for (const c of rows) al(c);
    log("kanal videosu: " + AD[p] + " — eyni oxunuşdan " + out.length + " namizəd");
    return out.sort((a, b) => b.bal - a.bal || b.at - a.at);
  }
  const raw = [];
  oxunmus?.set(p, raw);
  const add = c => { raw.push(c); al(c); };
  // İsti iş seçimi 30 saniyədən bir təkrarlayır: kanal TELEGRAM_OXU_S (60), Instagram hesabı INSTAGRAM_OXU_S (150) saniyədən tez oxunmur
  // (Instagram Business Discovery sorğu həddi). Vaxt state.km-dədir.
  const tez = (pre, ad, s) => s > 0 && sec - ((state.km || {})[`${pre}:${ad}`] || 0) < s;
  if (p === "telegram") {
    const tezK = new Set([...list.telegram.slice(0, o.telegram.tezSay || 0).map(m => m.kanal), ...Object.keys(state.kh || {}).filter(k => k.startsWith("tg:")).map(k => k.slice(3))]);
    const araOf = m => (tezK.has(m.kanal) && o.telegram.oxuTezS > 0 ? o.telegram.oxuTezS : o.telegram.oxuS);
    const active=novbe(list.telegram,state,"tg").filter(m=>!tez("tg",m.kanal,araOf(m))).slice(0, Number(env.VIDEO_LIST_SON) ? 6 : (o.telegram.oxu||TG_SAY));
    // Paralel oxu, sonra əvvəlki prioritet ardıcıllığı ilə seçim et.
    const pages=[];
    let next=0;
    async function worker(){
      while(next<active.length){
        const i=next++,m=active[i];
        try{pages[i]=await read("https://t.me/s/"+m.kanal, f, "", 4500);}catch{pages[i]="";}
        (state.km ||= {})["tg:"+m.kanal]=sec;
      }
    }
    await Promise.all(Array.from({length:Math.min(6,active.length)},worker));
    for(const [i,m] of active.entries()){
      if(!pages[i]) {log("kanal videosu: t.me/s/"+m.kanal+" oxunmadı");continue;}
      const info=tgKanal(pages[i]);
      if(!bizimdir(info,m)){log("kanal videosu: t.me/"+m.kanal+" — sayt təsdiqlənmədi");continue;}
      for(const x of info.postlar)add(tgNamized(x,m));
    }
  } else {
    if (!env.FB_PAGE_TOKEN) { log("kanal videosu: Instagram — FB_PAGE_TOKEN yoxdur, ötürülür"); return out; }
    const sabit = list.instagram.filter(m => m.fayl === true), qalan = novbe(list.instagram.filter(m => m.fayl !== true), state, "ig").slice(0, IG_SINAQ);
    const oxunacaq = [...sabit, ...qalan].filter(m => !tez("ig", m.hesab, o.instagram.oxuS));
    if (!oxunacaq.length) return out;   // hamısı INSTAGRAM_OXU_S-dən tez oxunub — Meta-ya sorğu (hesabın nömrəsi də) yoxdur
    const yuk = metaYuk(state, now);
    if (yuk) { log(`kanal videosu: ${yuk}`); return out; }
    const ig = await (deps.igHesab || igHesab)(env, f, { state, now, log });
    if (!ig) { log("kanal videosu: Instagram — bizim hesabın nömrəsi (IG_USER_ID) tapılmadı, ötürülür"); return out; }
    for (const m of oxunacaq) {
      const r = await (deps.igMedia || igMedia)(m.hesab, { ig, env, fetch: f });
      (state.km ||= {})[`ig:${m.hesab}`] = sec;
      if (r.yuk > 0) state.hu = { t: sec, p: r.yuk };
      if (r.error && r.limit) { state.hu = { t: sec, p: 100 }; log(`kanal videosu: Instagram @${m.hesab} oxunmadı — ${r.error}; Meta həddi — Instagram hesabları ${YUK_DEQ} dəq oxunmur, paylaşım qorunur`); break; }
      if (r.error) { log(`kanal videosu: Instagram @${m.hesab} oxunmadı — ${r.error}`); continue; }
      const reels = r.media.filter(x => x?.media_product_type === "REELS" || x?.media_type === "VIDEO");
      log(`kanal videosu: Instagram @${m.hesab} — ${reels.length} video, ${reels.filter(x => x.media_url).length}-i faylla`);
      for (const x of reels) add(igNamized(x, m));
      if (r.yuk >= YUK_HEDD) { log(`kanal videosu: ${metaYuk(state, now)}`); break; }
    }
  }
  if (say.yox) log(`kanal videosu: ${AD[p]} — ${say.yox} video süzgəcdən keçmədi`);
  return out.sort((a, b) => b.bal - a.bal || b.at - a.at);
}

// --- Əl ilə seçim (koordinator, 2026-11-30) -------------------------------------------------------------------------------------------
// VIDEO_TUR=kanal + VIDEO_XEBER=<paylaşımın ünvanı və ya nömrəsi>: yalnız həmin bir paylaşım hazırlanır (silinmiş videonu düzgün mətnlə
// yenidən çıxarmaq üçün — Qaraheybət, iş 46401015253). Əl ilə seçim qapını keçmək deyil: paylaşım yenə siyahıdakı mənbənin öz kanalından
// olmalıdır və süzgəcin (dil, protokol, qan sözü, film, müxalifət, saytın qaydası), mətnin, kadr yoxlamasının, yad örtüyün, real kadrın,
// oxunuşun bütün qapılarından keçir. Keçilən yalnız cədvəl bloklarıdır: «işlənib» (state.v, tv/iv, skip), yaş və «eyni mövzuda video var».
function elIle(s) {
  const t = String(s || "").trim();
  let m = t.match(/^(?:https?:\/\/)?t\.me\/(?:s\/)?([A-Za-z][A-Za-z0-9_]{3,31})\/(\d{1,10})(?:[/?#].*)?$/);
  if (m) return { platforma: "telegram", kanal: m[1], post: m[2] };
  m = t.match(/^(?:https?:\/\/)?(?:www\.)?instagram\.com\/(?:[A-Za-z0-9_.]+\/)?(?:reels?|p|tv)\/([A-Za-z0-9_-]+)(?:[/?#].*)?$/);
  if (m) return { platforma: "instagram", kod: m[1] };
  return /^[0-9a-f]{16}$/.test(t) ? { id: t } : null;
}
const igKod = u => (String(u || "").match(/instagram\.com\/(?:[A-Za-z0-9_.]+\/)?(?:reels?|p|tv)\/([A-Za-z0-9_-]+)/) || [])[1] || "";
// → süzgəcdən keçmiş namizəd və ya null (səbəb jurnalda). Nömrə ilə (16 simvol) axtarışda siyahının bütün kanalları oxunur.
async function elNamized(y, { list, state, now, o, env, fetch: f, policy, log, deps = {} }) {
  const read = deps.oxu || oxu;
  let c = null;
  if (y.platforma !== "instagram") {
    const kanallar = y.kanal ? list.telegram.filter(m => String(m.kanal).toLowerCase() === y.kanal.toLowerCase()) : list.telegram;
    if (y.kanal && !kanallar.length) { log(`kanal videosu: əl ilə — t.me/${y.kanal} siyahıda yoxdur (yalnız siyahıdakı mənbələrin öz kanalı götürülür)`); return null; }
    for (const m of kanallar) {
      const html = await read(`https://t.me/s/${m.kanal}`, f);
      if (!html) { log(`kanal videosu: t.me/s/${m.kanal} oxunmadı`); continue; }
      const info = tgKanal(html);
      if (!bizimdir(info, m)) { log(`kanal videosu: t.me/${m.kanal} — başlıq və təsvir ${m.domen} saytını yazmır («${info.ad || "?"}»), götürülmür`); continue; }
      const tap = l => l.map(x => tgNamized(x, m)).find(n => (y.post ? n.id === idOf(`tg:${m.kanal}/${y.post}`.toLowerCase()) : n.id === y.id));
      c = tap(info.postlar);
      // Köhnə paylaşım kanalın ilk səhifəsində olmaya bilər: ondan əvvəlki səhifə (?before=<nömrə+1>).
      if (!c && y.post) { const h2 = await read(`https://t.me/s/${m.kanal}?before=${Number(y.post) + 1}`, f); c = h2 ? tap(tgKanal(h2).postlar) : null; }
      if (c) break;
    }
  }
  if (!c && y.platforma !== "telegram") {
    const ig = env.FB_PAGE_TOKEN ? await (deps.igHesab || igHesab)(env, f, { state, now, log }) : "";
    if (!ig) log("kanal videosu: əl ilə — Instagram oxunmur (FB_PAGE_TOKEN və ya bizim hesabın nömrəsi yoxdur)");
    for (const m of ig ? list.instagram : []) {
      const r = await igMedia(m.hesab, { ig, env, fetch: f });
      if (r.error) { log(`kanal videosu: Instagram @${m.hesab} oxunmadı — ${r.error}`); if (r.limit) break; continue; }
      c = r.media.filter(x => x?.media_product_type === "REELS" || x?.media_type === "VIDEO").map(x => igNamized(x, m)).find(n => (y.kod ? igKod(n.link) === y.kod : n.id === y.id)) || null;
      if (c) break;
    }
  }
  if (!c) { log("kanal videosu: əl ilə — paylaşım siyahıdakı mənbələrin kanallarında tapılmadı (silinib, çox köhnədir və ya ünvan səhvdir)"); return null; }
  const r = suz(c, { now, o: o[c.platforma], state, policy, el: true });
  if (r.bos || r.yox) { log(`kanal videosu: əl ilə seçilən paylaşım süzgəcdən keçmir (${r.bos || r.yox}) — ${c.link}`); return null; }
  return { ...c, bal: bal(c, now) };
}

// --- Şərh: Gemini yalnız paylaşımın mətnindən -----------------------------------------------------------------------------------
const PROMPT = `Sən 8ulduz.az xəbər saytının video redaktorusan. Qısa şaquli video (Reels, Shorts) {menbe} xəbər saytının {platforma}
paylaşımındakı videodandır. Aşağıda paylaşımın öz mətni var (mənbənin dilində). Video üçün başlıq və diktor mətni yaz.

Qaydalar:
- {dil} yaz. {yad}nida və sual işarəsi, keçid, emoji, heşteq, @hesab olmasın. {nisbi} yazma.
- 3–5 cümlə, 200–600 simvol. Birinci cümlə hadisənin özüdür (nə, harada). Yalnız paylaşımın mətnindəki faktlar: heç nə əlavə etmə,
  təxmin etmə, şərh vermə. Tamaşaçı mövzunu bilmir: mətn nə baş verdiyini, harada və niyə xəbər olduğunu aydın deməlidir.
- Rəqəmi mənbədəki kimi yaz; mənbədə olmayan rəqəm yazma. Adları inisialsız yaz.
${VQ.GOSTERIS}
{dilqayda}
- basliq: 30–100 simvol, hadisəni deyən sadə cümlə; sonda nöqtə olmasın, «video» sözü olmasın.
- qisa: ekranda iri hərflə yazılan qısa başlıq (ən çox 2 sətir), 20–34 simvol, tam sözlərlə, «…» və sonda nöqtə yoxdur.
- etiket: 3 mövzu etiketi ({etiket_dili}, «#»-siz, boşluqsuz).
- "uygun": false — paylaşım reklam, müsabiqə, abunə çağırışı, rəsmi görüş, qəbul, təbrik, başsağlığı, siyasi bəyanatdırsa; mətndə üç
  cümləyə yetən aydın fakt yoxdursa; videoda ölüm anı, qan, meyit, ağır yaralı və ya işgəncə varsa (müharibə xəbəri özü qadağan deyil); videoda
  çılpaqlıq və ya cinsi səhnə varsa; mətn yalnız oyunun hesabıdırsa.

{tercume_qayda}Yalnız JSON qaytar: {"uygun": true, "basliq": "...", "qisa": "...", "text": "...", "etiket": ["...", "...", "..."]{tercume_json}}

Paylaşım ({menbe}, {platforma}): {metn}`;
function promptOf(c, D = dil()) {
  const s = D.ssenari, yad = s.yad_herf_adi ? `${s.yad_herf_adi[0].toLocaleUpperCase(D.locale)}${s.yad_herf_adi.slice(1)}, ` : "";
  return PROMPT.replace("{dilqayda}", () => VS.dilGosteris(D)).replace(/\{menbe\}/g, () => clean(c.m.ad)).replace(/\{platforma\}/g, AD[c.platforma]).replace(/\{dil\}/g, s.dil).replace("{yad}", yad)
    .replace("{nisbi}", s.nisbi_gun_misal).replace("{etiket_dili}", s.etiket_dili).replace("{metn}", () => c.metn)
    // Tam tərcümə (video-yazi.cjs; sahib, 2026-12-01): videoda xarici danışıq varsa hər hissəsi bu sorğunun içində tərcümə olunur.
    .replace("{tercume_qayda}", () => (c.seqmentler?.length ? `${VY.tercumeQayda({ dil: c.yaziDil }, D)}${VY.tercumeBlok(c.seqmentler)}\n` : ""))
    .replace("{tercume_json}", () => (c.seqmentler?.length ? `, "tercume": [${c.seqmentler.map(() => '"..."').join(", ")}]` : ""));
}
// → { title, text, etiket } | { yox: səbəb } (bu videodan şərh olmur — bir də sınanmır) | { gec: səbəb } (indi olmur: açar, Gemini).
async function metnYaz(c, { env = process.env, fetch: f = globalThis.fetch, policy, log = console.log, D = dil() } = {}) {
  if (!env.GEMINI_API_KEY) return { gec: "GEMINI_API_KEY yoxdur" };
  const raw = await VS.gemini(promptOf(c, D), env.GEMINI_API_KEY, f, log, env, { kes: true, kesId: c?.id || "" });
  if (raw == null) return { gec: "Gemini cavab vermir" };
  let j = null;
  try { j = JSON.parse(String(raw).replace(/^```(?:json)?\s*|\s*```$/g, "")); } catch {}
  if (!j || typeof j !== "object") return { yox: "cavab JSON deyil" };
  if (j.uygun === false) return { yox: "Gemini: paylaşımdan şərh olmur (reklam, protokol, fakt azdır)" };
  const aOf = (title, text) => ({ id: c.id, kind: "kanal", title, summary: text, source: c.m.ad, sourceUrl: c.m.sayt, category: "", lang: D.lent.dil });
  const kenar = D.x?.kenar ? new RegExp(D.x.kenar, "iu") : null;
  const yoxla = (title, text) => (!text ? "mətn boşdur" : title.length < BASLIQ_MIN || title.length > BASLIQ_MAX ? `başlıq ${title.length} simvol` : D.re.yadHerf?.test(title) ? "başlıqda yad hərf"
    : /@|#|https?:/.test(`${title} ${text}`) ? "@hesab, heşteq və ya keçid" : policy(aOf(title, text)) ? "saytın qaydasından keçmir" : muxalifetMetn(`${title} ${text}`) ? "müxalifət mənbəsi"
    : kenar?.test(text) ? "qan və ya meyit sözü" : cixarilir(`${title}. ${text}`, D) ? "heyvan, təbiət və ya kosmos mövzusu"
    : VS.checkText(text, `${c.metn}\n${c.esli}`, aOf(title, text), policy, HED) || VS.serhAzdir(text));
  // Dil qapısı (sahib, 2026-11-29): şübhəli söz varsa mətn Gemini-yə həmin sözlərlə qayıdır (VS.dilDovresi).
  const d = await VS.dilDovresi(VS.dilLatin(clean(j.basliq)).replace(/[.!?…]+$/, ""), VS.dilLatin(clean(j.text)), `${c.metn}\n${c.esli}`, yoxla, { env, fetch: f, log });
  const { title, text, why } = d, a = aOf(title, text);
  if (why) return { yox: `mətn yoxlamadan keçmədi: ${why}` };
  const etiket = VS.hashtags(j.etiket), qisa = await VS.qisaSigan(j.qisa, `${c.metn}\n${c.esli}`, env, { title, text, log }, f);
  // Tam tərcümə: xarici danışığın hər hissəsi — dil qapısı və qayda (yad hərf, saytın qaydası, müxalifət, qan).
  let tercume = null;
  if (c.seqmentler?.length) {
    const tYox = t => (D.re.yadHerf?.test(t) ? "tərcümədə yad hərf" : /@|#|https?:/.test(t) ? "@hesab, heşteq və ya keçid" : policy(aOf(title, t)) ? "saytın qaydasından keçmir"
      : muxalifetMetn(t) ? "müxalifət mənbəsi" : kenar?.test(t) ? "qan və ya meyit sözü" : "");
    const menbe = c.seqmentler.map(h => h.m).join(" ");
    const trYoxla = (arr, sg = c.seqmentler, o = {}) => VY.tercumeYoxla(arr, sg, { qayda: t => tYox(VS.dilLatin(t)), ...o, dovre: t => VS.dilDovresi(title, VS.dilLatin(t), menbe, (b, tt) => tYox(tt), { env, fetch: f, log, basliq: false, qapi: true }), kontekst: `${c.metn || ""} ${c.esli || ""}`,
      kecirmi: t => { const q = VS.dilQapi(title, VS.dilLatin(t), menbe); return !q || (q.kecir === true && !q.xeta); } });
    const tr = await trYoxla(j.tercume);
    if (tr.yox) return { yox: tr.yox };
    // Tərcümənin mənası (VY.tercumeMena; koordinator, 2026-12-02; sahib, 2026-12-01 — «… ki, mənası olsun videonun»): 2026-12-03-ə qədər
    // kanal yolunda yox idi (docs/sahib-video-qaydalari.md №6). Başlıq bu mətn sorğusunun öz yoxlamalarından keçib — burada dəyişmir.
    const mn = await VY.tercumeMena(tr, c.seqmentler, { title, lugat: VY.adLugeti(j.adlar), kod: c.yaziDil || "", env, fetch: f, log: x => log(`kanal videosu: ${x}`), gemini: VS.gemini, yoxla: trYoxla, dinle: VY.dinleOf(c.fayl, { env, log: x => log(`kanal videosu: ${x}`), dil: c.yaziDil }),
      basliqYoxla: () => "kanal videosunun başlığı bu yoxlamada dəyişmir" });
    if (mn.gec) return { gec: mn.gec };
    if (mn.yox) return { yox: mn.yox };
    tercume = { dil: c.yaziDil || "", seqmentler: mn.seqmentler, ehate: mn.ehate, ...VY.diktorsuzEk(mn) };
  }
  return { title, text, ...(tercume ? { tercume } : {}), ...(etiket.length && !policy({ ...a, summary: etiket.join(" ") }) ? { etiket } : {}), ...(qisa && !policy({ ...a, title: qisa }) ? { qisa } : {}) };
}

// Saytdakı xəbər: eyni saytın son 24 saatdakı xəbəri, başlığı paylaşımın birinci sətri ilə eynidir (və ya onun başlanğıcıdır) — keçid
// ona; yoxdursa sosial-video.cjs saytın ana səhifəsini verir.
function xeberTap(articles, c, now = Date.now()) {
  const ilk = norm(String(c.esli || "").split("\n").find(x => (x.match(/\p{L}/gu) || []).length >= 3) || "");
  if (ilk.length < 20) return null;
  return (articles || []).find(a => /^[0-9a-f]{16}$/.test(String(a?.id || "")) && now - (Date.parse(a.publishedAt || "") || 0) < 86400e3
    && [a.source, ...(a.alts || []).map(x => x?.source)].includes(c.m.ad) && (t => t.length >= 20 && (ilk.startsWith(t) || t.startsWith(ilk)))(norm(a.title))) || null;
}

// Seçim + şərh + fayl → xeber.json-un girişi (sosial-video.cjs kanalSec yazır) və ya null. Gemini olmayanda heç nə «yanmır» (növbəti dövrə).
// yalniz: əl ilə seçilən paylaşımın ünvanı və ya nömrəsi (elIle) — yalnız o, cədvəl blokları olmadan, bütün qapılarla.
async function hazirla({ now = Date.now(), state, env = process.env, fetch: f = globalThis.fetch, policy, dir, log = console.log, articles = [], zorla = false, file = FAYL, deps = {}, yalniz = "", evez = { n: 0, max: EVEZ_MAX }, suz = null, oxunmus }) {   // suz: namizəd süzgəci (təcili xəbər, video-tecili.cjs kanal)
  if (typeof policy !== "function") throw new Error("kanal videosu: saytın qaydası (policyViolation) verilməyib");
  const y = yalniz ? elIle(yalniz) : null;
  if (yalniz && !y) { log("kanal videosu: əl ilə — verilən dəyər paylaşım ünvanı və ya nömrəsi deyil (t.me/<kanal>/<nömrə>, instagram.com/reel/<kod> və ya 16 simvol)"); return null; }
  const o = options(env), sirada = y ? [] : sira(state, now, o, zorla);
  if (!y && !sirada.length) return null;
  const list = menbeler(file);
  for (const x of list.atilan) log(`kanal videosu: siyahıdan atıldı — ${x}`);
  const el = y ? await elNamized(y, { list, state, now, o, env, fetch: f, policy, log, deps }) : null;
  if (y && !el) return null;
  const plat = el ? [el.platforma] : sirada;
  const t = Math.floor(now / 1000);
  for (const p of plat) {
    const pool = el ? [el] : VTK.vaxtindaOlanlar(await namizedler(p, { list, state, now, o, env, fetch: f, policy, log, deps, articles, oxunmus }), now, env, log);
    if (typeof suz === "function" && !el) { const n0 = pool.length; pool.splice(0, pool.length, ...pool.filter(c => suz(c))); if (n0 && !pool.length) continue; }
    if (!pool.length) { log(`kanal videosu: ${AD[p]} — təzə, faylı açıq, mətni yetən video yoxdur`); continue; }
    fs.mkdirSync(dir, { recursive: true });
    for (const c of pool.slice(0, CEHD)) {
      // Fayl mətndən əvvəl (koordinator, 2026-11-30: video başına ≤ 7 Gemini sorğusu): əvvəl rədd edilmiş eyni klip və qısa klip mətn
      // yazılmadan, Gemini-siz ötürülür (video-menbe.cjs erkenRedd). Mətn alınmasa fayl silinir.
      const err = await (deps.indir || M.indir)(c.video, path.join(dir, M.FAYL), f, REFERER[p]).catch(e => String(e?.message || e).slice(0, 120));
      if (err) { (state.skip ||= {})[c.id] = t; log(`kanal videosu: fayl alınmadı (${err}) — ${c.link}`); continue; }
      const erken = (deps.erkenRedd || M.erkenRedd)(path.join(dir, M.FAYL), { env, deps });
      if (erken) { fs.rmSync(path.join(dir, M.FAYL), { force: true }); (state.skip ||= {})[c.id] = t; log(`kanal videosu: ötürülür (${erken}) — ${c.link}`); continue; }
      // Tam tərcümə (sahib, 2026-12-01: «Axıra qədər bütün tərcümə verilməlidir»): danışığın yazısı (video-yazi.cjs, Whisper) — xarici dildə
      // danışıq varsa hissələri mətn sorğusunda tərcümə olunur. Ölçü (29.11–01.12): xarici danışıqlı 23 videodan 6-sı kanal videosu idi.
      let seqmentler = [], yaziDil = "";
      if (env.VIDEO_YAZI !== "0" && env.TERCUME_TAM !== "0") {
        const y = (deps.yaz || VY.yaz)(path.join(dir, M.FAYL), { env, log });
        if (!VY.idmanVideo(c,c.m) && VY.xariciDanisiq(y, dil(), env)) { seqmentler = VY.seqmentler(y); yaziDil = y.dil; log(`kanal videosu: xarici danışıq (${y.dil}, ${y.soz} söz) — ${seqmentler.length} hissə tərcüməyə gedir`); }
      }
      const s = await (deps.metnYaz || metnYaz)({ ...c, seqmentler, yaziDil, fayl: path.join(dir, M.FAYL) }, { env, fetch: f, policy, log });
      if (s.gec) { fs.rmSync(path.join(dir, M.FAYL), { force: true }); log(`kanal videosu: indi yazılmır (${s.gec}) — növbəti dövrədə`); return null; }
      if (s.yox) { fs.rmSync(path.join(dir, M.FAYL), { force: true }); (state.skip ||= {})[c.id] = t; log(`kanal videosu: ötürülür (${s.yox}) — ${c.link}`); continue; }
      // Mövzu ikinci dəfə — yazılmış başlıqla (2026-11-30, işlər 46457304058 və 46460253451: 20:02-də xəbər videosu «Polis Oğuzda 100-dən çox
      // ağac kəsən şəxsi saxlayıb», 20:17-də Baku.es paylaşımından «Oğuz rayonunda ağac kəsən şəxs saxlanılıb» getdi). Süzgəc (suz) mövzunu
      // izahın ilk cümləsi ilə yoxlayır — o, uzun cümlədir, xəbərin başlığı ilə ortaq sözü çatmır; yazılmış başlıq isə eyni hadisəni tutur.
      // Tutulan paylaşım bir də sınanmır. Əl ilə seçimdə mövzu bloku keçilir (yuxarıda, suz el).
      if (!el) {
        const mv = S.topicOf({ title: s.title, summary: s.text }, c.at / 1000);
        if ((state?.topics || []).some(tp => S.sameTopic(tp, mv))) { fs.rmSync(path.join(dir, M.FAYL), { force: true }); (state.skip ||= {})[c.id] = t; log(`kanal videosu: ötürülür (eyni mövzuda video var — yazılmış başlığa görə: ${s.title}) — ${c.link}`); continue; }
      }
      const ist = istiqamet(`${s.title} ${s.text}`), xb = xeberTap(articles, c, now);
      const x = { id: c.id, tur: "kanal", kind: "kanal", platforma: p, title: s.title, summary: "", text: s.text, category: "", source: c.m.ad, sourceUrl: c.link,
        sayt: c.m.sayt, publishedAt: new Date(c.at).toISOString(), alts: [], esli: { metn: c.metn.slice(0, 600), hesab: c.m.kanal || c.m.hesab }, ssenari: "gemini",
        baxis: c.baxis, ...(ist ? { istiqamet: ist.ad } : {}), ...(s.etiket ? { hashtags: s.etiket } : {}), ...(s.qisa ? { qisa: s.qisa } : {}), ...(c.muellif ? { muellif: c.muellif } : {}),
        ...(xb ? { link: S.shareUrl(xb), xeber: xb.id } : {}), ...(s.tercume ? { tercume: s.tercume } : {}), klip_boyu: KLIP_BOYU,
        menbeVideo: { file: M.FAYL, url: c.video, sehife: c.link, kredit: kredit(c.m.ad, p, c.muellif) } };
      // Kadr yoxlaması seçimin içində (2026-11-27, iş 45960946624: ayrıca addım Baku.es-in Reels-ini rədd etdi, iş qırmızı oldu, 30 dəqiqəlik
      // pəncərə boş qaldı). Rədd olunan video bir də sınanmır, növbəti namizəd; yoxlamaq mümkün deyilsə (açar, Gemini) bu dövrədə kanal
      // videosu yoxdur — seçim növbəti növə keçir.
      const k = await (deps.kadrYoxla || kadrYoxla)(x, { dir, env, fetch: f, log, deps, policy });
      if (k.dayan) {
        fs.rmSync(path.join(dir, M.FAYL), { force: true });
        if (k.gec) { M.gecYaz(state, c.id, now, M.GEC_DEQ, k.dayan); log(`kanal videosu: ${k.dayan} — yoxlanmamış video getmir, namizəd ${M.GEC_DEQ} dəq sonra yenidən`); return null; }
        (state.skip ||= {})[c.id] = t; log(`kanal videosu: ötürülür (kadr: ${k.dayan}) — ${c.link}`); continue;
      }
      // Başlığın iddiası kadrda görünmür (sahib, 2026-12-07 — metro/eskalator): başlıq kadrda görünənə uyğunlaşdırılır (kadr yoxlamasının
      // eyni cavabı, yeni sorğu yoxdur). Köhnə qısa başlıq iddianı təkrarlayır — atılır; yenisi yoxdursa və başlıq 2 sətrə sığmırsa
      // basliqDuzelt (sosial-video.cjs) qısaldır. Paylaşımın mətni mənbənin faktıdır, dəyişmir.
      VQ.basliqYaz(x, k, log, "kanal videosu");
      // Erkən örtük (koordinator, 2026-12-06, C2 «b2»): seçimdən sonrakı qapının tapması (video-ortuk.cjs tap — eyni funksiya) burada da
      // işləyir: qərarı «klip götürülmür» olan klip (zolaq/loqo üzün üstündə, kadrın mərkəzində) seçilmir, eyni dövrədə növbəti kanal
      // (Azərbaycan) namizədi sınanır. Gemini-yə sorğu getmir — kadr yoxlamasının birgə cavabı oxunur; o yoxdursa erkən yoxlama keçilir.
      // Seçimdən sonrakı qapı (sosial-video.cjs ortukluSec: tapma, düzəliş, montajdan əvvəlki yoxlama) dəyişmir. Ölçü (26 saat, iş
      // 47653937833): 24 kanal videosundan 7-si qapıda atılıb, tapmanın qərarı ilə 1-i (iş 47526461150, «zolaq üzün üstündədir»).
      // Bir dövrədə ən çox evez.max (2) əvəz namizəd — örtüyə görə atılan hər klip (erkən və ya qapıda) sayılır.
      const eo = await erkenOrtuk(path.join(dir, M.FAYL), { env, deps });
      if (eo) {
        fs.rmSync(path.join(dir, M.FAYL), { force: true }); (state.skip ||= {})[c.id] = t; evez.n++;
        log(`kanal videosu: erkən örtük: atıldı (${eo}) — ${c.link}`);
        if (evez.n > evez.max) { log(`kanal videosu: bu dövrədə ${evez.n} klip örtüyə görə atıldı — ${evez.max} əvəz namizəd sınandı, kanal videosu yoxdur`); return null; }
        continue;
      }
      log(`kanal videosu: ${c.m.ad} (${AD[p]})${el ? " — əl ilə seçim" : ""} — ${c.baxis} baxış${ist ? `, istiqamət ${ist.ad}` : ""} → ${s.title}`);
      return x;
    }
  }
  return null;
}

// --- Xəbər səhifəsindəki Telegram pəncərəsi (video-menbe.cjs) ---------------------------------------------------------------------
// Postun ictimai pəncərəsi (?embed=1&mode=tme) → birbaşa fayl. Kanal istənilən ola bilər (Bakupost başqa kanalın postunu yerləşdirmişdi),
// müxalifət kanalı, yönləndirilən müxalifət postu, mətnində müxalifət saytı mənbə kimi olan post götürülmür. Siyahıdakı saytın kanalı
// deyilsə, mətnində rəhbərlik (leaderTerms) olan post da götürülmür. Kredit: siyahıdakı kanal — saytın adı, yoxsa kanalın başlığı.
async function tgEmbed(post, { fetch: f = globalThis.fetch, log = console.log, dir, sehife = "", file = FAYL, deps = {} } = {}) {
  const [kanal, id] = String(post || "").split("/");
  if (!/^[A-Za-z][A-Za-z0-9_]{3,31}$/.test(kanal || "") || !/^\d{1,10}$/.test(id || "")) return null;
  const html = await (deps.oxu || oxu)(`https://t.me/${kanal}/${id}?embed=1&mode=tme`, f, sehife);
  const p = tgPostlar(html).find(x => x.post.toLowerCase() === `${kanal}/${id}`.toLowerCase());
  if (!p) { log(`mənbə videosu: Telegram ${kanal}/${id} — post oxunmadı`); return null; }
  if (!p.video) { log(`mənbə videosu: Telegram ${p.post} — postda götürülə bilən video yoxdur (və ya fayl çox böyükdür)`); return null; }
  const Q = qayda(), mx = muxalifet([p.kanal, p.ad, p.fwd?.kanal, p.fwd?.ad].filter(Boolean)) || muxalifetMetn(p.text);
  if (mx) { log(`mənbə videosu: Telegram ${p.post} — müxalifət kanalı və ya mənbəsi (${mx}), götürülmür`); return null; }
  const asil = p.fwd?.kanal || p.kanal, bizim = menbeler(file, Q).telegram.find(m => norm(m.kanal) === norm(asil));
  if (!bizim && testRx(policyRx(Q.leaderTerms), p.text)) { log(`mənbə videosu: Telegram ${p.post} — siyahıda olmayan kanal, mətndə rəhbərlik — götürülmür`); return null; }
  const err = await (deps.indir || M.indir)(p.video, path.join(dir, M.FAYL), f, REFERER.telegram).catch(e => String(e?.message || e).slice(0, 120));
  if (err) { log(`mənbə videosu: Telegram ${p.post} — ${err}`); return null; }
  const bytes = fs.statSync(path.join(dir, M.FAYL)).size, ad = bizim ? bizim.ad : (p.fwd ? p.fwd.ad || `@${p.fwd.kanal}` : p.ad || `@${p.kanal}`);
  log(`mənbə videosu: Telegram ${p.post} (${ad}) — ${(bytes / 1e6).toFixed(1)} MB`);
  return { file: M.FAYL, url: p.video, sehife: p.link, kredit: kredit(ad, "telegram", muellifOf(p.text, [p.kanal, asil])), telegram: p.post, bytes };
}

// --- Kadr yoxlaması (seçimin içində, hazirla) ----------------------------------------------------------------------------------------
// Xəbər saytının videosunda onun öz dizaynı ola bilər (Baku.ws Reels-lərində başlıq bloku). Su nişanı silinmir (docs/sosial-video.md);
// başqa saytın böyük başlıq bloku və ya yazı örtüyü olan video bizim başlıq və altyazımızla toqquşur — götürülmür. Küncdəki kiçik loqo olar.
// Media qaydası (sahib, 2026-11-27): qan, meyit, çılpaqlıq, azyaşlı zərərçəkənin üzü (video-qayda.cjs KADR_SETIRLER). Kadrları Gemini görür
// (video-menbe.cjs kadrlar, X videosunun yoxlaması kimi). X-dən fərqli olaraq yoxlamaq mümkün olmasa video getmir: başqa saytın başlıq
// bloku yoxlanmadan bizim səhifəyə düşməsin.
const KADR_PROMPT = `Sən 8ulduz.az xəbər saytının video redaktorusan. Videonu {menbe} saytının {platforma} paylaşımından götürürük; üstünə
öz başlığımızı, altyazımızı və səsimizi qoyuruq. Aşağıda videonun {n} kadrı var (əvvəlindən sonuna). Yoxla:
- "yazi": true — kadrda başqa saytın və ya hesabın böyük başlıq bloku, xəbər başlığı, ekranın böyük hissəsini tutan yazı zolağı və ya
  mətn örtüyü var. Küncdəki kiçik loqo, kiçik su nişanı və ya kiçik hesab adı sayılmır — onda false.
${VQ.KADR_SETIRLER}
${VQ.UYGUN_SETIRLER}
- "sebeb": true olanda (və ya "iddia_gorunur" false olanda) bir qısa cümlə, {dil}.

Yalnız JSON qaytar: {"yazi": false, ${VQ.KADR_JSON}, "sebeb": "", ${VQ.UYGUN_JSON}}

Başlıq: {basliq}
Qısa başlıq: {qisa}
Diktor mətni: {diktor}
Mətnimiz: {metn}`;
const kadrPromptOf = (x, n, D = dil()) => KADR_PROMPT.replace("{menbe}", () => clean(x.source)).replace("{platforma}", AD[x.platforma] || "Telegram")
  .replace("{n}", String(n)).replace(/\{dil\}/g, D.ssenari.dil).replace("{basliq}", () => clean(x.title)).replace("{qisa}", () => clean(x.qisa) || "yoxdur")
  .replace("{diktor}", () => VQ.diktorOf(x) || "yoxdur").replace("{metn}", () => clean(x.text));
// Kanal girişi → { dayan: səbəb } (video götürülmür) və ya { ok: true }. gec: true — videonun özü yox, yoxlama alınmadı (açar, Gemini):
// hazirla onu siyahıya (skip) yazmır, bu dövrədə kanal videosu vermir.
// Erkən örtük: tapmanın qərarı (rədd səbəbi) və ya "". Yalnız birgə cavab varsa (0 sorğu); VIDEO_ERKEN_ORTUK=0 və ya VIDEO_ORTUK=0 — söndürülür.
const EVEZ_MAX = 2;
async function erkenOrtuk(file, { env = process.env, deps = {} } = {}) {
  if (env.VIDEO_ORTUK === "0" || env.VIDEO_ERKEN_ORTUK === "0") return "";
  const VO = require("./video-ortuk.cjs");
  const birge = deps.birgeVar || (fl => VO.birgeAcik(env) && Boolean(VO.birgeOxu(fl)));
  if (!birge(file)) return "";
  try { const r = await (deps.tap || VO.tap)(file, { env, log: () => {} }); return r?.redd ? String(r.redd) : ""; } catch { return ""; }
}

async function kadrYoxla(x, { dir, env = process.env, fetch: f = globalThis.fetch, log = console.log, D = dil(), deps = {}, policy = null } = {}) {
  const az = VS.serhAzdir(x?.text);
  if (az) return { dayan: az };
  if (!env.GEMINI_API_KEY) return { dayan: "kadrlar yoxlanmadı (GEMINI_API_KEY yoxdur)", gec: true };
  const file = path.join(dir, M.FAYL), iz = M.izRedd(file, { env, deps });
  if (iz) return { dayan: iz };
  let jpg = [];
  try { jpg = ((deps.kadrlar || M.kadrlar)(file) || []).slice(0, KADR_SAY); }
  catch (e) { return { dayan: `kadrlar alınmadı: ${String(e?.message || e).slice(0, 120)}` }; }
  if (!jpg.length) return { dayan: "kadr yoxdur" };
  const { j, yox } = await M.kadrSor(kadrPromptOf(x, jpg.length, D), jpg, { env, fetch: f, log, ortuk: file, kes: true, kesId: x?.id || "" });
  if (yox) return { dayan: yox === "Gemini cavab vermir" ? "Gemini cavab vermir — kadrlar yoxlanmadı" : "kadr yoxlamasının cavabı JSON deyil", gec: true };
  const sebeb = clean(j.sebeb) ? ` (${clean(j.sebeb).slice(0, 160)})` : "";
  const hokm = VQ.kadrHokmu(j);
  if (hokm) return { dayan: `${hokm}${sebeb}` };
  // Başlıq, kadr və diktor uyğunluğu (sahib, 2026-12-07 — metro/eskalator, iş 47833963728; video-qayda.cjs uygunHokmu): eyni sorğunun cavabı.
  const u = VQ.uygunHokmu(j, { title: x?.title, menbe: `${x?.esli?.metn || ""} ${x?.text || ""}`, yoxla: VQ.basliqQapi(x, policy, env) });
  if (u?.dayan) return { dayan: u.dayan };
  // Yazı örtüyü (koordinator, 2026-11-29): əvvəl klip burada atılırdı; indi təmizləməyə gedir (video-ortuk.cjs: tapma, kadrdan çıxarma,
  // delogo + bulanıq yamaq, montajdan əvvəlki yoxlama). Təmizlənməyən klipi oradakı qaydalar atır. VIDEO_ORTUK=0 — köhnə qayda (atılır).
  if (j.yazi === true) {
    if (env.VIDEO_ORTUK === "0") return { dayan: `başqa saytın başlıq bloku və ya yazı örtüyü var${sebeb}` };
    log(`kanal videosu: kadrda yazı örtüyü var${sebeb} — təmizləməyə gedir (yad örtük)`);
  }
  return u?.basliq ? { ok: true, basliq: u.basliq, qisa: u.qisa, sebeb: u.sebeb } : { ok: true };
}

module.exports = { oxu, FAYL, AD, ACAR, TG_SAY, IG_SINAQ, CEHD, METN_MIN, HED, qayda, norm, kokler, muxalifet, muxalifetMetn, kecerli, menbeler, TG_FAYL, sayi, muddet,
  tgMetn, tgPostlar, tgKanal, bizimdir, faktXeberi, faktla, FAKT_ORAN, FAKT_MIN, igHesab, IG_HESAB, IG_HESAB_SAAT, igMedia, yukOf, metaYuk, YUK_HEDD, YUK_DEQ, IG_MEDIA, gizle, metnTemiz, muellifOf, kredit, options, dueBir, sira, due, novbe, suz, bal, tgNamized, igNamized,
  namizedler, elIle, elNamized, PROMPT, promptOf, metnYaz, xeberTap, hazirla, erkenOrtuk, EVEZ_MAX, tgEmbed, KADR_PROMPT, kadrPromptOf, kadrYoxla };
