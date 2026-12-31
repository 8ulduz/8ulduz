// TikTok: öz hazırladığımız video xəbərlər 8ulduz-un TikTok hesabında (sahib, 2026-11-22: «Tik-tok səhifəmizdə videolar verilsin.
// Videolarda başda 8ulduz.az yazılsın.»). Qurulum, TikTok-un qaydaları və audit: docs/tiktok.md.
//
// .github/workflows/tiktok.yml işə salır:
//   node .github/scripts/tiktok.cjs post <qovluq>    qovluqdakı <ad>.mp4 + <ad>.json cütlərindən birini paylaşır (Content Posting API)
//   node .github/scripts/tiktok.cjs qosul            TikTok-un icazədən sonra qaytardığı kodu tokenə çevirir (iş axınının «kod» girişi)
//   node .github/scripts/tiktok.cjs sinaq <qovluq>   ffmpeg ilə 9:16 sınaq videosu (yuxarıda «8ulduz.az»), modul hazır olana qədər
//
// Video faylını bu skript hazırlamır: onu video modulu (ayrı sessiya, «Facebook və Instagram-da video xəbərlər») qurur, yuxarıya
// «8ulduz.az» yazısını o yandırır. Hər video üçün <ad>.json (müqavilə, docs/tiktok.md «Video modulu ilə qoşulma»):
//   { "id": "…", "own": true, "title": "…", "summary": "…", "createdAt": "ISO", "hashtags": ["…"],
//     "source": "…", "sourceUrl": "…", "category": "…", "lang": "az", "items": [{ title, source, sourceUrl, category }], "aigc": false }
// video-xeber.cjs-in öz sahələri də oxunur: text (izah, mətndə xülasənin yerinə), cover_s (üz qabığı), duration (hesabın həddi ilə).
//
// Yalnız öz videolarımız (sahib, 2026-11-22; müəllif hüququ): JSON-da own: true, faylın metadatasında «8ulduz.az» nişanı
// (ffmpeg -metadata comment=8ulduz.az), başqa saytın video ünvanı yoxdur, data/reels.json-dakı X videosu deyil. X-dəki Fox News
// kimi videolar TikTok-a getmir; 2026-11-26-dan X-in ən çox baxılan videolarından bizim montaj (kind: "x") gedir, liqaların oyun kadrı da.
// Qırmızı xətt 2: videonun xəbəri (source/sourceUrl, items) saytın öz qaydasından (app.js policyViolation) keçir.
// Qırmızı xətt 1 və 3-ə toxunmur: xəbər axınından ayrı iş axınıdır, saytın koduna və yüklənməsinə heç nə əlavə etmir.
//
// Yol (docs/tiktok.md «Qərar», 2026-11-23): TikTok yalnız öz hesabına paylaşan tətbiqə Direct Post auditi vermir, ona görə əsas yol
// qaralamadır (B, video.upload): video TikTok tətbiqinə bildiriş kimi gəlir, sahib görünməni özü seçib dərc edir. TIKTOK_MODE:
//   auto (standart)  tokendə video.upload varsa və sahibin seçdiyi görünmə (TIKTOK_PRIVACY) birbaşa paylaşımda alınmırsa qaralama;
//                    yalnız video.publish varsa birbaşa (audit yoxdursa SELF_ONLY); audit keçsə və hesab ictimai olsa birbaşa ictimai
//   inbox            həmişə qaralama (B)          direct   həmişə birbaşa (A)
// Birbaşa paylaşımda TikTok-un UX qaydası (Content Sharing Guidelines) serverdə belə gözlənilir: hər videodan əvvəl creator_info;
// görünmənin standart dəyəri yoxdur (sahib Variables-da özü seçir, seçməyibsə SELF_ONLY və ya qaralama); şərh/duet/stitch yalnız
// sahib açıb (TIKTOK_INTERACTIONS) və hesab bağlamayıbsa; brend məzmunu bayraqları (Branded content gizli ola bilməz);
// max_video_post_duration_sec faylın öz uzunluğu ilə; status sorğusu.
//
// Açarlar (GitHub Secrets): TIKTOK_CLIENT_KEY, TIKTOK_CLIENT_SECRET; istəyə bağlı TIKTOK_REFRESH_TOKEN. Açar yoxdursa sakitcə ötürülür.
// Token: TikTok sənədində access 24 saat / refresh 365 gün (başqa səhifədə 2 saat / 180 gün) — kod cavabdakı expires_in və
// refresh_expires_in-i işlədir. Yeniləmə cavabı göndərilənin YERİNƏ yeni refresh token qaytarır: köhnəsinə güvənmək olmaz. Ona görə
// token zənciri .tiktok/state.json-da (actions/cache) AES-256-GCM ilə şifrəli saxlanır: açar TIKTOK_CLIENT_SECRET-dən alınır, fork
// PR-ları sirri görmədiyi üçün oxuya bilmir. Keş itsə sirrdəki TIKTOK_REFRESH_TOKEN-ə, o da köhnəlibsə «yenidən qoşulun».
// Açar və token heç vaxt jurnala yazılmır (hide; Actions-da ::add-mask::).
"use strict";
const fs = require("fs"), path = require("path"), crypto = require("crypto");

const API = "https://open.tiktokapis.com/v2/";
const AUTH_URL = "https://www.tiktok.com/v2/auth/authorize/";
// Qeydiyyatdakı Redirect URI ilə hərfbəhərf eyni olmalıdır. Skriptsiz statik səhifə: kod ünvan sətrində qalır, statistikaya getmir.
const REDIRECT = "https://8ulduz.az/haqqinda/";
// auto: tövsiyə olunan B yolunun icazəsi. Tətbiqdə hər iki icazə varsa TIKTOK_SCOPES=user.info.basic,video.publish,video.upload.
const SCOPES = { direct: "user.info.basic,video.publish", inbox: "user.info.basic,video.upload", auto: "user.info.basic,video.upload" };
const PRIVACY = ["PUBLIC_TO_EVERYONE", "MUTUAL_FOLLOW_FRIENDS", "FOLLOWER_OF_CREATOR", "SELF_ONLY"];
const INTERACTIONS = ["comment", "duet", "stitch"];
// Media transfer guide: 5–64 MB hissə (sonuncu ≤128 MB), 64 MB-a qədər fayl bir hissədə; hissə sayı = floor(ölçü / hissə).
const MB = 1e6, SINGLE_MAX = 64 * MB, CHUNK = 10 * MB, MAX_SIZE = 4e9;
const TITLE_MAX = 2200;            // post_info.title: 2200 UTF-16 simvol
const KEEP_S = 30 * 86400;         // paylaşılanların siyahısı 30 gün
const PAUSE_H = 6;                 // TikTok spam həddi (spam_risk_too_many_posts): bu qədər saat yazılmır
const MARK = Buffer.from("8ulduz.az");
// Başqasının videosu: bu ünvanlardan gələn fayl və ya keçid TikTok-a getmir.
const FOREIGN_VIDEO = /(^|\.)(twimg\.com|twitter\.com|x\.com|youtube\.com|youtu\.be|tiktok\.com|tiktokcdn\.com|instagram\.com|cdninstagram\.com|facebook\.com|fbcdn\.net|fb\.watch|vk\.com|ok\.ru|rutube\.ru|dailymotion\.com|vimeo\.com)$/i;
const RETRY = new Set(["upload_failed", "internal", "video_pull_failed"]);
const PENDING = new Set(["init", "upload_unknown", "uploaded", "PROCESSING_UPLOAD", "PROCESSING_DOWNLOAD"]);
// Qaralama sahibin tətbiqdə dərc etməsini gözləyir: 24 saat ərzində yenə soruşulur (dərc olunubsa jurnalda görünür).
const INBOX_WAIT = "SEND_TO_USER_INBOX";
// TikTok-un cavabındakı vəziyyəti daxili init/upload_failed işarələri ilə
// qarışdırma. Naməlum cavab yeni yükləməyə icazə vermir.
const STATUS = new Set(["PROCESSING_UPLOAD", "PROCESSING_DOWNLOAD", INBOX_WAIT, "PUBLISH_COMPLETE", "FAILED"]);
// Get Post Status «fail_reason»-ları (sahib üçün izah).
const FAIL = { auth_removed: "hesab tətbiqin icazəsini geri götürüb — yenidən qoşulun", spam_risk_too_many_posts: "hesabın 24 saatlıq API həddi dolub",
  spam_risk_user_banned_from_posting: "TikTok bu hesaba API ilə paylaşmağı bağlayıb", spam_risk_text: "TikTok mətni spam sayıb", spam_risk: "TikTok spam riski görüb",
  file_format_check_failed: "video formatı uyğun deyil", duration_check_failed: "uzunluq uyğun deyil", frame_rate_check_failed: "kadr sürəti uyğun deyil",
  picture_size_check_failed: "kadr ölçüsü uyğun deyil", internal: "TikTok-un daxili xətası, bir dəfə yenə cəhd edilir", publish_cancelled: "paylaşım ləğv edilib" };
const TRANSIENT = /^(http_5\d\d|http_429|server_error|temporarily_unavailable|rate_limit_exceeded|internal_error)$/;

const num = (v, d) => (Number.isFinite(Number(v)) && String(v ?? "").trim() !== "" ? Number(v) : d);
const clean = s => String(s ?? "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
const cut = (s, n) => { s = clean(s); return s.length <= n ? s : s.slice(0, n - 1).replace(/\s+\S*$/, "") + "…"; };
const sleep = ms => new Promise(ok => setTimeout(ok, ms));
const hostOf = u => { try { return new URL(String(u)).hostname; } catch { return ""; } };
const sha = b => crypto.createHash("sha256").update(b).digest("hex").slice(0, 16);
const titleKey = t => "t:" + sha(clean(t).toLocaleLowerCase("az").replace(/[^\p{L}\p{N}]+/gu, ""));

function options(env = process.env) {
  const mode = ["inbox", "direct"].includes(env.TIKTOK_MODE) ? env.TIKTOK_MODE : "auto";
  const raw = clean(env.TIKTOK_PRIVACY).toUpperCase();
  return {
    mode,
    // TikTok UX qaydası: görünmənin standart dəyəri olmamalıdır. Sahib Variables-da TIKTOK_PRIVACY-ni özü seçir; seçməyibsə (və ya
    // hesabın creator_info seçimlərində yoxdursa) birbaşa paylaşım SELF_ONLY gedir, auto rejimdə isə qaralama (görünməni tətbiqdə seçir).
    privacy: PRIVACY.includes(raw) ? raw : "",
    privacyBad: raw && !PRIVACY.includes(raw) ? raw : "",
    // Şərh/duet/stitch: heç biri öz-özünə açılmır (UX qaydası), yalnız sahibin açdığı və hesabın bağlamadığı.
    allow: new Set(String(env.TIKTOK_INTERACTIONS || "").toLowerCase().split(/[\s,;]+/).filter(x => INTERACTIONS.includes(x))),
    // TikTok: hesaba gündə ~15 API postu (bütün tətbiqlər birlikdə); qaralama (inbox) 24 saatda ən çox 5 (gözləyən).
    maxDay: env.GUNLUK_PLAN === "1" && (mode !== "inbox" || !env.TIKTOK_MAX_DAY) ? require("./gunluk-plan.cjs").plan.tiktok.max : Math.min(num(env.TIKTOK_MAX_DAY, mode === "inbox" ? 5 : 10), mode === "inbox" ? 5 : 15),
    maxInbox: Math.min(num(env.TIKTOK_MAX_DAY, 5), 5),
    minGapMin: num(env.TIKTOK_MIN_GAP_MIN, 60),
    maxAgeH: num(env.TIKTOK_MAX_AGE_H, 12),
    // Əl ilə sonradan göndərmə (video-yeniden.yml, TIKTOK_EL=1; koordinator, 2026-12-01 — sahib: «bütün hesablarda»): yaş, düstur və ara
    // gözlənmir; gündəlik hədd, təkrar, saytın qaydası və yad video yoxlaması qalır.
    el: env.TIKTOK_EL === "1",
    // «Sonra göndər» (video-sonra.cjs; TIKTOK_SONRA=1 — video-yeniden sonra rejimi): əl ilə göndərmə kimi (yaş, düstur), amma ara
    // GÖZLƏNİR; tutulubsa element yenidən planlanır.
    sonra: env.TIKTOK_SONRA === "1",
    // Kommersiya məzmunu açıqlaması: «Your brand» (öz biznesinin reklamı) və «Branded content» (pullu əməkdaşlıq). Videonun
    // JSON-u da verə bilər: brandOrganic / brandedContent: true.
    brandOrganic: env.TIKTOK_BRAND_ORGANIC === "1",
    brandedContent: env.TIKTOK_BRANDED_CONTENT === "1",
    redirect: env.TIKTOK_REDIRECT_URI || REDIRECT,
    pollMs: num(env.TIKTOK_POLL_MS, 6000),   // status: 30 sorğu/dəq
    polls: num(env.TIKTOK_POLLS, 20),
  };
}

// Sahibin brauzerdə açacağı icazə ünvanı (docs/tiktok.md «Qoşulma»). client_key gizli deyil: TikTok onu ünvanda özü göstərir.
function authUrl(env = process.env, mode = options(env).mode) {
  const q = new URLSearchParams({ client_key: env.TIKTOK_CLIENT_KEY || "<CLIENT_KEY>", scope: clean(env.TIKTOK_SCOPES).replace(/\s+/g, "") || SCOPES[mode], response_type: "code",
    redirect_uri: options(env).redirect, state: "8ulduz" });
  return `${AUTH_URL}?${q}`;
}
// TikTok-un qaytardığı ünvan (…?code=…&scopes=…&state=…) və ya kodun özü.
function codeFrom(s) {
  s = String(s ?? "").trim();
  const m = s.match(/[?&]code=([^&#\s]+)/);
  const c = m ? m[1] : (/^[\w*!.~%-]{8,}$/.test(s) ? s : "");
  try { return decodeURIComponent(c); } catch { return c; }
}

// Hissələr: [başlanğıc, son) bayt aralıqları.
function chunks(size) {
  if (size <= SINGLE_MAX) return { chunk_size: size, total_chunk_count: 1, parts: [[0, size]] };
  const n = Math.floor(size / CHUNK), parts = [];
  for (let i = 0; i < n; i++) parts.push([i * CHUNK, i === n - 1 ? size : (i + 1) * CHUNK]);
  return { chunk_size: CHUNK, total_chunk_count: n, parts };
}

// Şifrəli token zənciri (actions/cache ictimai repoda PR işlərinə də açıqdır: açıq saxlanmır).
const keyOf = secret => Buffer.from(crypto.hkdfSync("sha256", String(secret), "8ulduz-tiktok", "state-v1", 32));
function seal(obj, secret) {
  const iv = crypto.randomBytes(12), c = crypto.createCipheriv("aes-256-gcm", keyOf(secret), iv);
  const body = Buffer.concat([c.update(JSON.stringify(obj), "utf8"), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), body]).toString("base64");
}
function unseal(s, secret) {
  try {
    const b = Buffer.from(String(s), "base64"), d = crypto.createDecipheriv("aes-256-gcm", keyOf(secret), b.subarray(0, 12));
    d.setAuthTag(b.subarray(12, 28));
    return JSON.parse(Buffer.concat([d.update(b.subarray(28)), d.final()]).toString("utf8"));
  } catch { return null; }
}
const seedOf = t => (t ? sha(`seed:${t}`) : "");

function authFrom(j, now, prev = {}) {
  const sec = Math.floor(now / 1000);
  return { access: j.access_token, accessUntil: sec + num(j.expires_in, 7200),
    refresh: j.refresh_token || prev.refresh, refreshUntil: j.refresh_expires_in ? sec + num(j.refresh_expires_in, 0) : prev.refreshUntil || sec + 180 * 86400,
    openId: j.open_id || prev.openId || "", scope: j.scope || prev.scope || "", seed: prev.seed || "" };
}
async function tokenCall(f, env, params) {
  const r = await f(`${API}oauth/token/`, { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded", "cache-control": "no-cache" },
    body: new URLSearchParams({ client_key: env.TIKTOK_CLIENT_KEY, client_secret: env.TIKTOK_CLIENT_SECRET, ...params }).toString(), signal: AbortSignal.timeout(20000) });
  const j = await r.json().catch(() => ({}));
  if (!j?.access_token) throw Object.assign(new Error(`token alınmadı: ${j?.error || `HTTP ${r.status}`}${j?.error_description ? ` — ${j.error_description}` : ""}`), { code: j?.error || `http_${r.status}` });
  return j;
}

// Keşdəki zəncir → (vaxtı çatıbsa) yeniləmə → sirrdəki TIKTOK_REFRESH_TOKEN. null: hələ qoşulmayıb.
async function access(f, env, state, now, ctx, force = false) {
  const secret = env.TIKTOK_CLIENT_SECRET, seed = env.TIKTOK_REFRESH_TOKEN || "", sec = Math.floor(now / 1000);
  let auth = state.auth ? unseal(state.auth, secret) : null;
  if (state.auth && !auth) ctx.log("tiktok: keşdəki token oxunmadı (TIKTOK_CLIENT_SECRET dəyişib?) — sirrdəki tokenlə yoxlanır");
  // Sahib sirrə yeni refresh token yazıbsa (yenidən qoşulub), köhnə zəncir yox, o işlənir.
  if (auth && seed && auth.seed !== seedOf(seed)) { ctx.log("tiktok: TIKTOK_REFRESH_TOKEN sirri yenilənib — ondan istifadə olunur"); auth = null; }
  if (auth?.access && !force && auth.accessUntil - sec > 600) { ctx.mask(auth.access); return auth; }
  const tries = [auth?.refresh, seed].filter((x, i, a) => x && a.indexOf(x) === i);
  if (!tries.length) return null;
  let err, transient = false;
  for (const rt of tries) {
    ctx.mask(rt);
    let next;
    try {
      const j = await tokenCall(f, env, { grant_type: "refresh_token", refresh_token: rt });
      next = authFrom(j, now, { ...(rt === auth?.refresh ? auth : {}), refresh: rt, seed: seedOf(seed) || (rt === auth?.refresh ? auth.seed : "") });
    } catch (e) {
      err = e;
      transient ||= !e.code || TRANSIENT.test(e.code);
      continue;
    }
    ctx.mask(next.access); ctx.mask(next.refresh);
    // Disk xətası köhnə tokenlə ikinci yeniləmə sorğusu yaratmamalıdır.
    state.auth = seal(next, secret);
    await ctx.save?.();
    return next;
  }
  // Şəbəkə və ya TikTok-un müvəqqəti xətası: zəncir silinmir, növbəti dövrə yenə yoxlayır.
  if (transient) throw Object.assign(new Error(`${err.message} — müvəqqəti xəta, növbəti dövrədə yenə yoxlanır`), { code: err.code || "network" });
  delete state.auth;
  throw Object.assign(new Error(`${err.message}. TikTok yenidən qoşulmalıdır: docs/tiktok.md «Qoşulma»`), { code: err.code, auth: true });
}

async function api(f, token, p, body, method = "POST", timeout = 30000) {
  const init = { method, headers: { authorization: `Bearer ${token}`, "content-type": "application/json; charset=UTF-8" }, signal: AbortSignal.timeout(timeout) };
  if (body !== undefined) init.body = JSON.stringify(body);
  // Şəbəkə xətası atılmır, kod kimi qayıdır: yenilənmiş token (state.auth) hər halda saxlanmalıdır.
  let r, raw;
  try { r = await f(`${API}${p}`, init); raw = await r.text(); }
  catch (e) { return { status: 0, code: "network", message: clean(e?.cause?.code || e?.message).slice(0, 80), data: {}, raw: "" }; }
  let j = {};
  try { j = JSON.parse(raw) || {}; } catch {}
  const code = j?.error?.code || (r.ok ? "ok" : `http_${r.status}`);
  return { status: r.status, code, logId:j?.error?.log_id, retryAfter:r.headers?.get?.("retry-after"), message: clean(j?.error?.message).slice(0, 200), data: j?.data || {}, raw };
}

// Diaqnostika üçün yalnız mövcud icazələrdən istifadə olunur. Hesabın
// adı unikal istifadəçi adını əvəz etmir. Xam profil jurnala yazılmır.
async function hesabUyumu(f, auth) {
  const scopes = new Set(String(auth?.scope || "").split(/[,\s]+/));
  if (!auth?.access || !scopes.has("user.info.basic")) return "icaze_yoxdur";
  const fields = "open_id,display_name" + (scopes.has("user.info.profile") ? ",username" : "");
  const r = await api(f,auth.access,"user/info/?fields="+fields,undefined,"GET",4000);
  const u = r.data?.user;
  if (r.status!==200 || r.code!=="ok" || !u?.open_id) return "yoxlanmadi";
  if (auth.openId && auth.openId!==u.open_id) return "baglanti_ferqli";
  if (u.username) return String(u.username).toLowerCase()==="8ulduz.az" ? "istifadeci_uygun" : "istifadeci_ferqli";
  if (!u.display_name) return "yoxlanmadi";
  return /^@?8ulduz(?:\.az)?$/i.test(String(u.display_name).replace(/\s+/g,"")) ? "ad_uygun" : "ad_ferqli";
}

// Abunə çağırışı (sahib, 2026-11-25: «baxanlar abunə olsunlar»): vəd videodakı ilə eynidir — eyni dil profili (video-dil.cjs,
// 2026-11-26): videonun dili video.json «lang»-dır (profili yoxdursa az), mətnlər .github/video-dil/<dil>.json «tiktok» və «abune»
// bölmələrindədir. VED — az profilininki.
const { dil, videonunDili, fmt } = require("./video-dil.cjs");
const VTK = require("./video-tekrar.cjs");
const VE = require("./video-eman.cjs");
const VSN = require("./video-sonra.cjs");
const VED = Object.fromEntries(Object.entries(dil("az").abune).map(([k, v]) => [k, v.ved]));
const abuneLine = meta => { const D = videonunDili(meta); return fmt(D.tiktok.abune, { ved: (D.abune[meta?.kind] || D.abune.xeber).ved }); };
// Videonun mətni (post_info.title). TikTok-da keçid basılmır: sayt profilin «bio» hissəsindədir.
function caption(meta, inbox = Boolean(meta.kind)) {
  const Tt = videonunDili(meta).tiktok;
  const own = (Array.isArray(meta.hashtags) ? meta.hashtags : []).map(t => "#" + String(t).replace(/^#+/, "").replace(/[^\p{L}\p{N}_]/gu, "")).filter(t => t.length > 1);
  const tags = [...new Set([...own, ...Tt.etiketler])].slice(0, 8).join(" ");
  let yaz = "";
  try { yaz = require("./v2/qayda.cjs").yazi(meta); } catch { yaz = ""; }
  return [yaz, inbox && abuneLine(meta), tags].filter(Boolean).join("\n\n").slice(0, TITLE_MAX);
}

// Yalnız öz videolarımız: boş sətir = olar, mətn = niyə olmaz.
function foreignReason(meta, buf, reels = new Set()) {
  if (meta?.own !== true) return "own: true yoxdur — yalnız öz hazırladığımız videolar gedir";
  const urls = [meta.video, meta.videoUrl, meta.src, ...(Array.isArray(meta.clips) ? meta.clips : [])].filter(Boolean).map(String);
  if (urls.some(u => FOREIGN_VIDEO.test(hostOf(u)) || !/^https:\/\/(www\.)?8ulduz\.az\//.test(u))) return "başqa saytın videosudur";
  // X videosu — «Çox baxılan» (kind: "x"; sahib, 2026-11-26: «X qoş… həm sayt həm də sos şəbəkələrdə "çox baxılan" videolar», YouTube və
  // TikTok üçün: «Bəli, hamısına»): montaj, səs və mətn bizimdir (own və fayldakı «8ulduz.az» nişanı aşağıda yoxlanır), görüntünün
  // mənbəyi X-dir. X-in xam videosu (data/reels.json-dakı nömrə və ya ünvan) əvvəlki kimi qəbul edilmir.
  // Kanal videosu (2026-11-30, youtube.cjs ilə eyni): siyahıdakı saytın öz Telegram/Instagram paylaşımı, montaj bizimdir.
  if (!["x", "hesab", "kanal", "kino"].includes(meta.kind) && [meta.sourceUrl, ...(meta.items || []).map(x => x?.sourceUrl)].some(u => FOREIGN_VIDEO.test(hostOf(u)))) return "xəbər video/sosial şəbəkədəndir";
  if (reels.has(String(meta.id)) || urls.some(u => reels.has(u))) return "X videosudur (data/reels.json)";
  if (buf.length < 12 || buf.subarray(4, 8).toString("latin1") !== "ftyp") return "mp4 deyil";
  const head = buf.subarray(0, 2 * MB), tail = buf.subarray(Math.max(0, buf.length - 2 * MB));
  if (!head.includes(MARK) && !tail.includes(MARK)) return "faylda «8ulduz.az» nişanı yoxdur (ffmpeg -metadata comment=8ulduz.az)";
  return "";
}
// Qırmızı xətt 2: videonun aid olduğu hər xəbər saytın qaydasından keçir. Xəbəri olmayan (öz) video, məs. sınaq, qaydaya düşmür.
// Saytın qaydası: dünya və X videosu (kind) xarici mənbə qaydası ilə (topics.cjs xariciPozur), qalanı lentin qaydası ilə. Kanal videosu
// (sourceUrl Telegram/Instagram postudur) lentin qaydası ilə ötürülür (video-xeber.cjs storyFields).
const policyOf = app => a => (a?.kind === "dunya" || a?.kind === "x" || a?.kind === "hesab" || a?.kind === "kino" ? app.xariciPozur(a) : app.policyViolation(a));
function policyReason(meta, policy) {
  const stories = [...(meta.source || meta.sourceUrl ? [meta] : []), ...(Array.isArray(meta.items) ? meta.items : [])];
  for (const s of stories) {
    // kind: dünya və X videosu xarici mənbə qaydası ilə (policyOf). Əvvəl ötürülmürdü: hamısı «mənbə qaydası» ilə rədd olunurdu (2026-11-29).
    // Kanal videosu saytın öz ünvanı ilə (sayt; seçimdə video-kanal.cjs eyni sətri yoxlayır) — youtube.cjs policyReason ilə eyni.
    const kanalSayt = s === meta && meta.kind === "kanal" && /^https:\/\/[^/\s]+\/?$/.test(String(meta.sayt || "")) ? meta.sayt : "";
    const a = { title: s.title ?? meta.title, summary: s.summary ?? (s === meta ? [meta.summary, meta.text].filter(Boolean).join(" ") : ""), source: s.source, sourceUrl: kanalSayt || s.sourceUrl, category: s.category ?? meta.category, lang: s.lang ?? meta.lang, kind: meta.kind };
    if (policy(a)) return `mənbə qaydası (${clean(a.source) || hostOf(a.sourceUrl) || "?"})`;
  }
  return "";
}

// Videonun uzunluğu faylın özündən (mp4 «mvhd» qutusu: timescale + duration): JSON-da duration olmasa da hesabın həddi
// (max_video_post_duration_sec) yoxlanır. faststart ilə qutu faylın əvvəlindədir, olmasa sonunda axtarılır. Tapılmasa 0.
function mp4Duration(buf) {
  for (const part of [buf.subarray(0, 4 * MB), buf.subarray(Math.max(0, buf.length - 4 * MB))]) {
    const i = part.indexOf("mvhd");
    if (i < 4) continue;
    const v1 = part[i + 4] === 1, o = i + (v1 ? 24 : 16);
    if (o + (v1 ? 12 : 8) > part.length) continue;
    const scale = part.readUInt32BE(o), d = v1 ? Number(part.readBigUInt64BE(o + 4)) : part.readUInt32BE(o + 4);
    if (scale > 0 && d > 0) return d / scale;
  }
  return 0;
}

const readVideos = (dir, say) => require("./video-paket.cjs").readVideos(dir, say, "tiktok");

function prune(state, now) {
  const sec = Math.floor(now / 1000);
  state.posted = Object.fromEntries(Object.entries(state.posted || {}).filter(([, v]) => v && sec - (v.t || 0) < KEEP_S));
}
const live = (state, sec) => Object.entries(state.posted || {}).filter(([k, v]) => !/^[th]:/.test(k) && sec - v.t < 86400 && !String(v.s).startsWith("FAILED") && v.s !== "upload_failed");

// V2-də yalnız init qəbzi olan göndəriş yer tutur. Tətbiqdə dərc edilmiş
// video gözləyən qaralama deyil. Naməlum yükləmə isə yerini saxlayır.
// pending_share dəqiq açılış vaxtı verməyə bilər. Təkcə bu konkret
// cavaba görə qoyulmuş yerli fasiləni artır. Hesabın başqa həddi qalır.
const QUTU_ARA = 600;
const qutuAra = step => Math.min(3600,QUTU_ARA * 2**(step-1));
// Taymeri son rəddən say. Hər status sorğusunda vaxt yenidən başlamasın.
// Yalnız pending_share üçün yerli fasiləni qısalt. Retry-After üstün qalır.
function qutuVaxti(state, sec, opt, sahib) {
  if (!(state.pause > sec && state.pause === state.inboxPause && state.inboxStep)) return;
  // Əvvəlki versiyada rədd vaxtı ayrıca saxlanmırdı.
  const t = state.inboxRejectedAt ??= state.inboxPause - qutuAra(state.inboxStep);
  const son = inboxDurum(state, t*1000, opt).pencereSon;
  const tekrar = sahib ? t + (state.inboxStep === 1 ? 120 : 240) : Infinity;
  state.pause = state.inboxPause = Math.max(state.inboxServer || 0,
    Math.min(state.inboxPause, tekrar, son ? son/1000 : Infinity));
}
function qutuGozle(state, sec, {retryAfter, logId}, opt, sahib) {
  const s = String(retryAfter || "").trim();
  const server = /^\d+$/.test(s) ? sec+Number(s) : Math.ceil(Date.parse(s)/1000);
  state.inboxServer = Number.isSafeInteger(server) && server > sec ? server : 0;
  const once = state.inboxPause && sec-state.inboxPause < 3600 ? state.inboxStep || 0 : 0;
  state.inboxStep = Math.min(4,once+1);
  state.inboxRejectedAt = sec;
  // TikTok dəstəyi üçün yalnız şifrəli jurnalda. Açıq vəziyyətə çıxmır.
  if (typeof logId === "string" && /^[A-Za-z0-9_-]{12,96}$/.test(logId)) state.inboxLog = logId;
  else delete state.inboxLog;
  state.pause = state.inboxPause = Math.max(state.inboxServer,sec + qutuAra(state.inboxStep));
  qutuVaxti(state,sec,opt,sahib);
}
function qutuAc(state) {
  if (state.pause === state.inboxPause) delete state.pause;
  delete state.inboxPause;
  delete state.inboxStep;
  delete state.inboxRejectedAt;
  delete state.inboxLog;
  delete state.inboxServer;
}
function inboxDurum(state, now, opt) {
  const sec = Math.floor(now / 1000), hedd = require("./v2/qayda.cjs").HEDD.tiktok;
  const inbox = live(state, sec).map(([,e]) => e).filter(e => e.p && e.v === "inbox");
  const saat = inbox.filter(e => sec - e.t < 3600).sort((a,b) => b.t - a.t);
  const derc = inbox.filter(e => e.s === "PUBLISH_COMPLETE").length;
  const qutu = inbox.filter(e => e.s === INBOX_WAIT).length;
  const emal = inbox.length - derc - qutu;
  const fasilə = state.pause > sec ? state.pause * 1000 : 0;
  const qutuFasilesi = Boolean(fasilə && state.inboxPause === state.pause);
  const saatSon = saat.length >= hedd ? (saat[hedd-1].t + 3600) * 1000 : 0;
  const dolu = emal + qutu >= opt.maxInbox;
  // TikTok silinmiş bildiriş üçün də SEND_TO_USER_INBOX qaytara bilər.
  // 24 saatlıq siyahı diaqnostika üçündür. Beşinci göndərişi sürüşən
  // saatda qoruyuruq, tətbiqdəki boş yerlərin sayı API-də yoxdur.
  const sahibYeri = saat.length === hedd - 1;
  const gozleyen = inbox.filter(e=>e.s!=="PUBLISH_COMPLETE").sort((a,b)=>b.t-a.t);
  const sonuncu = gozleyen[Math.ceil(opt.maxInbox)-1];
  const pencereSon = dolu && sonuncu ? (sonuncu.t+86400)*1000 : 0;
  return { derc, qutu, emal, dolu, sahibYeri, saatSay:saat.length, saatSon, fasilə, qutuFasilesi, pencereSon,
    ...(inbox.some(e=>e.statusXeta) && {statusXeta:true}),
    sonra: Math.max(fasilə, saatSon, dolu ? Math.min(now + (opt.tezYoxla ? 30000 : 60000),pencereSon || Infinity) : 0) };
}

// Status sorğusu: son vəziyyəti state-ə yazır, jurnala bir sətir.
async function checkStatus(f, token, key, entry, opt, ctx, wait) {
  let st = "", d = {}, raw = "";
  const old = entry.s;
  // Ümumi hədd (3 dəq): 20 sorğu × (6 s + 30 s API həddi) işin 10 dəqiqəlik həddini aşa bilərdi (2026-11-29 auditi).
  const until = Date.now() + (opt.pollMaxMs ?? 180000);
  for (let i = 0; i < (wait ? opt.polls : 1); i++) {
    if (i && Date.now() > until) break;
    if (i) await sleep(opt.pollMs);
    const r = await api(f, token, "post/publish/status/fetch/", { publish_id: entry.p }, "POST", opt.statusTimeout);
    if (r.code !== "ok" || !(r.status >= 200 && r.status < 300) || !STATUS.has(r.data.status) ||
        (old === INBOX_WAIT && PENDING.has(r.data.status))) {
      entry.statusXeta = true;
      ctx.statusXeta();
      ctx.log(`tiktok: status alınmadı (${r.code === "ok" ? "natamam cavab" : r.code}${r.message ? `: ${r.message}` : ""}) — ${entry.n}`);
      return entry.s;
    }
    delete entry.statusXeta;
    d = r.data; st = d.status || ""; raw = r.raw;
    if (st && !PENDING.has(st)) break;
    // Növbəti sorğu alınmasa, son etibarlı emal mərhələsini itirmə.
    entry.s = st;
  }
  const reason = typeof d.fail_reason === "string" ? d.fail_reason : "";
  // TikTok yalnız artıq ictimai dərc olunmuş videonun nömrəsini qaytarır.
  // Həmin publish_id üçün cari, uğurlu cavabın data hissəsini yoxla.
  // int64 nömrəni JS Number-a çevirmədən oxu.
  const ids = d.publicaly_available_post_id;
  const m = Array.isArray(ids) && ids.length && String(raw).match(/"publicaly_available_post_id"\s*:\s*\[\s*(?:"([1-9]\d{0,18})"|([1-9]\d{0,18}))\s*(?=,|\])/);
  const id = m && (m[1] || m[2]);
  if (id && (ids[0]===id || ids[0]===Number(id)) && BigInt(id)<=9223372036854775807n) {
    entry.id = id;
    if (entry.v==="inbox" && st===INBOX_WAIT && !reason) st="PUBLISH_COMPLETE";
  }
  entry.s = st === "FAILED" ? `FAILED:${reason || "?"}` : st || entry.s;
  // Sonrakı dövrələrdə dərc olunmamış qaralama üçün eyni sətir hər dəfə yazılmır.
  if (!wait && st === old && st === INBOX_WAIT) return entry.s;
  // publish_id jurnalda (koordinator, 2026-12-01: hər paylaşımın platforma nömrəsi görünsün — silmə və yoxlama üçün).
  if (st === "PUBLISH_COMPLETE") ctx.log(`tiktok: paylaşıldı — ${entry.n}${entry.id ? ` (ictimai: https://www.tiktok.com/@${ctx.user || "8ulduz.az"}/video/${entry.id})` : entry.v === "SELF_ONLY" ? " (yalnız hesab sahibinə görünür: SELF_ONLY)" : entry.v === "inbox" ? " (tətbiqdə dərc olundu)" : " (moderasiyadan sonra ictimai olacaq)"} [publish_id ${entry.p}]`);
  else if (st === INBOX_WAIT) ctx.log(`tiktok: qaralama göndərildi — TikTok tətbiqində bildirişə toxunun, görünməni («Hamı») seçib dərc edin: ${entry.n} [publish_id ${entry.p}]`);
  else if (st === "FAILED") ctx.log(`tiktok: TikTok qəbul etmədi (${reason}${FAIL[reason] ? ` — ${FAIL[reason]}` : ""}) — ${entry.n} [publish_id ${entry.p}]`);
  else ctx.log(`tiktok: hələ emal olunur (${st || "?"}), növbəti dövrədə yoxlanır — ${entry.n}`);
  return entry.s;
}

// Bir dövrə: əvvəl gözləyənlərin statusu, sonra ən təzə, hələ getməmiş bir video.
async function run({ videos = [], v2Icaze = null, v2Berpa = null, v2Aktual = null, v2QutuSor = false, v2AvtoSor = false, v2SahibGozleyir = false, env = process.env, now = Date.now(), fetch: f = globalThis.fetch, state = {}, log = console.log, policy = () => false, reels = new Set(), mask = () => {}, save = () => {} }) {
  const baslaMs = Date.now();
  const opt = options(env), sec = Math.floor(now / 1000), res = { posted: [], failed: [], skipped: [] };
  const v2Inbox = typeof v2Icaze === "function" && opt.mode === "inbox";
  if (v2Inbox) {
    // Əvvəlki v2 yalnız pending_share üçün inboxPause yazırdı.
    // Köhnə altı saatlıq taymeri rəddin ilkin vaxtından hesabla.
    if (state.inboxPause > sec && state.inboxPause === state.pause && !state.inboxStep && !state.inboxServer) {
      state.pause = state.inboxPause = state.inboxPause - PAUSE_H*3600 + QUTU_ARA;
      state.inboxStep = 1;
    }
    opt.statusTimeout = 6000;
    opt.tezYoxla = env.TIKTOK_QUTU_TEZ === "1";
    qutuVaxti(state,sec,opt,v2SahibGozleyir || v2QutuSor);
  }
  const secrets = new Set([env.TIKTOK_CLIENT_SECRET, env.TIKTOK_CLIENT_KEY, env.TIKTOK_REFRESH_TOKEN].filter(x => x && x.length > 6));
  const hide = s => [...secrets].reduce((m, k) => m.split(k).join("***"), String(s?.message || s));
  const ctx = { log: s => log(hide(s)), mask: t => { if (t && t.length > 6) { secrets.add(t); mask(t); } }, save: () => save(state) };
  ctx.statusXeta = () => { res.statusXeta = true; };
  if (env.TIKTOK === "0") { ctx.log("tiktok: söndürülüb (Variables TIKTOK=0)"); return res; }
  if (!env.TIKTOK_CLIENT_KEY || !env.TIKTOK_CLIENT_SECRET) { ctx.log("tiktok: açar yoxdur (TIKTOK_CLIENT_KEY, TIKTOK_CLIENT_SECRET) — ötürülür. Qurulum: docs/tiktok.md"); return res; }
  prune(state, now);
  VSN.temizle(state, now);
  const posted = state.posted;

  // Namizədlər (şəbəkəsiz yoxlama).
  const list = [];
  for (const v of videos) {
    const m = v.meta, id = clean(m.id).slice(0, 80), name = cut(m.title || id, 120);
    if (!id || !clean(m.title)) { res.skipped.push([id, "id/başlıq yoxdur"]); continue; }
    if (!(v2Icaze ? opt.mode === "inbox" && v2Icaze(v) : VTK.icaze(m, v.file, env))) { res.skipped.push([id, "sahibin təsdiqi yoxdur"]); ctx.log("tiktok: sahibin təsdiqi yoxdur"); continue; }
    const gec = (!(v2Icaze && m.sahib && m.sahibBot) && VTK.texnologiya(m)) || VTK.vaxtRedd(VTK.xeberSon(m, env));
    if (gec) { res.skipped.push([id, gec]); ctx.log("tiktok: " + gec + " — " + name); continue; }
    // Yaş: videonun hazırlandığı vaxt (createdAt) və ya xəbərin öz vaxtı. Hesab, kanal, X və dünya videosunda publishedAt mənbədəki
    // paylaşımın vaxtıdır — video bu dövrədə hazırlanıb, yaşa düşmür (youtube.cjs ilə eyni; 2026-12-01, iş 46590117336).
    const at = Date.parse(m.createdAt || "") || (["hesab", "kanal", "x", "dunya", "kino"].includes(m.kind) ? 0 : Date.parse(m.publishedAt || "")) || now;
    const prev = posted[id];
    if (prev && !(RETRY.has(String(prev.s).replace(/^FAILED:/, "")) && (prev.a || 1) < 2)) continue;   // eyni video iki dəfə getmir
    if (!m.sinaq && !opt.el && (now - at > opt.maxAgeH * 3600e3)) { res.skipped.push([id, "köhnədir"]); ctx.log(`tiktok: ötürülür (${opt.maxAgeH} saatdan köhnədir) — ${name}`); continue; }
    let buf;
    try { buf = fs.readFileSync(v.file); } catch { res.skipped.push([id, "fayl oxunmadı"]); continue; }
    const why = foreignReason(m, buf, reels) || policyReason(m, policy) || (buf.length > MAX_SIZE ? "4 GB-dan böyükdür" : "")
      || (m.kind === "hesab" && env.HESAB_TIKTOK === "0" ? "hesab videosu TikTok-da söndürülüb (HESAB_TIKTOK=0)" : "")
      // Düstur (sahib, 2026-11-30): gündə 5 qaralamanın yerini günün ən güclüləri tutur — qaynar hadisə və Azərbaycan hadisəsi; dünya, X və
      // hesab videosu TikTok-a getmir (qaynar hadisə istisnadır). Söndürmək: TIKTOK_DUSTUR=0.
      // Sahibin seçimi (video.json sahib: 1; sahib, 2026-12-01: «… bütün hesablarda paylaşılar») da istisnadır.
      || (env.GUNLUK_PLAN !== "1" && ["dunya", "x", "hesab"].includes(m.kind) && !m.qaynar && !m.sahib && !m.sinaq && !opt.el && env.TIKTOK_DUSTUR !== "0" ? "düstur: TikTok-a yalnız qaynar və Azərbaycan hadisəsi gedir (TIKTOK_DUSTUR=0 söndürür)" : "");
    if (why) { res.skipped.push([id, why]); ctx.log(`tiktok: ötürülür (${why}) — ${name}`); continue; }
    const h = "h:" + sha(buf), t = titleKey(m.title);
    // İstisna yalnız yerli başlıq və fayl izinə aiddir. Əmrin öz ID-si
    // yuxarıda, həqiqi hesabın siyahısı dərcdən əvvəl ayrıca yoxlanır.
    const emr = v2Icaze && id.startsWith("berpa-");
    const berpa = emr && /^berpa-[a-f0-9]{32}$/.test(id) && opt.mode === "inbox" &&
      m.sahib && m.sahibBot && !m.sinaq && v2Berpa?.(v) === true;
    if (emr && !berpa) { ctx.log("tiktok: yenidən paylaşma əmri təsdiqlənmədi"); continue; }
    if (!prev && !berpa && (posted[h] || (!m.sinaq && posted[t] && !(v2Icaze && m.sahib && m.sahibBot && m.title === "Sahibin göndərdiyi video")))) { ctx.log(`tiktok: bu video (və ya bu başlıq) artıq paylaşılıb — ${name}`); continue; }
    const secim = !v2Icaze && env.VIDEO_TESDIQ ? { ...m, sahibBot: 1 } : m;
    // Köhnə video-yeniden avtomatik cəhddə də TIKTOK_EL verir.
    // Yalnız ayrıca əl əmri köhnə fayla yeni icazə sayıla bilər.
    let tikSon = Infinity;
    if (!v2Inbox && !m.sinaq && opt.sonra) {
      const giris = state.sg?.[VSN.acar(VSN.isOf(env),"tiktok")];
      const vaxt = [giris?.t*1000, Date.parse(m.createdAt)].filter(t=>t>0 && t<=now);
      if (!vaxt.length || (giris?.id && giris.id!==id)) {
        res.skipped.push([id,"ilk göndəriş təsdiqlənmədi"]);
        continue;
      }
      tikSon = require("./v2/qayda.cjs").qaralamaSon(m, Math.min(...vaxt));
      if (now >= tikSon) { res.skipped.push([id,"qaralama vaxtı bitdi"]); continue; }
    }
    list.push({ id, m: secim, buf, at, h, t, name, tikSon });
  }
  list.sort((x, y) => (y.m.sinaq ? 1 : 0) - (x.m.sinaq ? 1 : 0) || y.at - x.at);
  // Əvvəl konkret göndəriş, sonra ən uzun müddət yoxlanmayan qəbzlər.
  // Eyni 5 yükləmə emalda qalsa da digər qəbzlərin növbəsi çatır.
  // V2-nin ayrıca status dövrəsi var. Yükləməni köhnə beş qəbzə görə
  // gözlətmə. Qutu dolanda dərci yenilə, eyni dəqiqədə təkrar sorma.
  const qutuDurum = v2Inbox && inboxDurum(state,now,opt);
  const dolu = qutuDurum.dolu || ((qutuDurum.sahibYeri || qutuDurum.qutu >= 4) && !list[0]?.m.sahibBot);
  // Qutu üçün qoyulan fasilə yalnız yeni yükləməyə aiddir. Hesabın
  // digər qadağalarını və əvvəldən qalmış naməlum fasilələri saxla.
  const qutuFasilesi = v2Inbox && state.pause > sec && state.inboxPause === state.pause;
  const cari = new Set(v2Inbox ? videos.map(a => a.meta.id) : []);
  const waiting = Object.entries(posted).filter(([k, v]) => {
    if (/^[th]:/.test(k) || !v.p || v.s === "PUBLISH_COMPLETE" || v.s === "upload_failed" || String(v.s).startsWith("FAILED")) return false;
    // Köhnə jurnalda tanınmayan status saxlanmış qaralamanın da
    // publish_id-si var. Eyni qəbzi yenidən soruş, faylı təkrar yükləmə.
    if (v.v !== "inbox" && !PENDING.has(v.s) && v.s !== INBOX_WAIT) return false;
    if (!v2Inbox) return sec - v.t < 86400;
    if (v.v !== "inbox") return false;
    if (v.s === INBOX_WAIT) return sec - v.t < 86400 && (!videos.length || dolu || qutuFasilesi) &&
      (qutuFasilesi || sec >= (state.pause || 0)) && sec - (v.checked || 0) >= (opt.tezYoxla ? 30 : 60);
    return sec - v.t < 25*3600 && (!videos.length || cari.has(k)) &&
      sec - (v.checked || 0) >= 30;
  })
    .sort(([a, x], [b, y]) => cari.has(b) - cari.has(a) || (x.checked || 0) - (y.checked || 0) ||
      PENDING.has(y.s) - PENDING.has(x.s) || y.t - x.t).slice(0, 5);
  if (!list.length && !waiting.length) { ctx.log(`tiktok: paylaşılacaq yeni video yoxdur${videos.length ? ` (${videos.length} fayl baxıldı)` : ""}`); return res; }

  let auth;
  try { auth = await access(f, env, state, now, ctx); }
  catch (e) { ctx.log(`tiktok: ${e.message}`); res.failed.push(["token", e.code || "?"]); return res; }
  if (!auth) { ctx.log(`tiktok: hesab hələ qoşulmayıb — docs/tiktok.md «Qoşulma» (iş axını «TikTok-da paylaş», «kod» girişi). Ötürülür.`); return res; }
  if (auth.refreshUntil - sec < 14 * 86400) ctx.log(`tiktok: DİQQƏT — token ${Math.max(0, Math.floor((auth.refreshUntil - sec) / 86400))} gün sonra bitir, yenidən qoşulun (docs/tiktok.md «Qoşulma»)`);

  // Yalnız status oxunuşları cütlərlə gedir. Beş yavaş cavab üçün ən
  // çox üç dəfə 6 saniyə gözlə, hesabın fasiləsini ardıcıllıqla yenilə.
  const statusOpt = { ...opt, statusTimeout: 6000 };
  for (let i = 0; i < waiting.length; i += 2) {
    const neticeler = await Promise.all(waiting.slice(i, i + 2).map(async ([key, entry]) => {
      entry.checked = sec;
      const qebzVar = entry.s === INBOX_WAIT;
      const st = await checkStatus(f, auth.access, key, entry, statusOpt, ctx, false);
      return { key, entry, qebzVar, st };
    }));
    for (const { key, entry, qebzVar, st } of neticeler) {
      if (qutuFasilesi && (st === "PUBLISH_COMPLETE" || (qebzVar && String(st).startsWith("FAILED:"))) &&
          entry.v === "inbox" && sec-entry.t < 86400) {
        if (state.inboxServer > sec) state.pause = state.inboxPause = state.inboxServer;
        else qutuAc(state);
      }
      if (entry.run && (st === "PUBLISH_COMPLETE" || st === INBOX_WAIT)) VSN.bitdi(state, { run: entry.run, net: "tiktok", now });
      if (String(st).startsWith("FAILED:")) res.failed.push([key, st.slice(7)]);
    }
  }

  if (!list.length) return res;
  // V2 artıq öz redaksiya bölgüsünü tətbiq edib. Köhnə 10/gün planı
  // qutudan çıxmış videoları da ikinci dəfə sayıb göndərişi bağlayırdı.
  const gunPlan = !v2Inbox && env.GUNLUK_PLAN === "1" ? require("./gunluk-plan.cjs") : null;
  const bolgu = gunPlan?.bolgu("tiktok", state, now);
  if (gunPlan) {
    gunPlan.sirala(list, bolgu);
    const i = list.findIndex(v => v.m.sinaq || !gunPlan.saxla(bolgu, v.m));
    if (i > 0) list.unshift(...list.splice(i, 1));
  }
  const pause = state.pause || 0;
  // Əl ilə sınaq (sinaq) fasiləni gözləmir: hesabı gizli edəndən sonra dərhal yoxlamaq olur; adi videolar gözləyir.
  // «Sonra göndər» (video-sonra.cjs): sahibin elementi (və sonra rejimi) fasilə/hədd/ara səbəbindən ötürüləndə növbəyə yazılır,
  // video-yeniden aranın boşalacağı vaxta planlanır.
  const son = VTK.xeberSon(list[0].m, env);
  const aktual = () => now + (Date.now()-baslaMs) < list[0].tikSon && (!v2Inbox || !v2Aktual || v2Aktual());
  const sonra = (sebeb, gozle) => {
    if (son != null) return;
    const { m, id } = list[0];
    if (now + gozle * 60000 >= list[0].tikSon) return;
    const planli = gunPlan && (sebeb === "ara" || sebeb.startsWith("gündəlik plan üzrə")) &&
      gunPlan.tekrarYer(bolgu, state, "tiktok", m, now, gozle);
    return VSN.planla(state, { run: VSN.isOf(env), net: "tiktok", m: { ...m, id, ...(planli ? { pay: gunPlan.nov(m) } : {}) },
      sebeb, gozle, env, fetch: f, log: ctx.log, now, hamisi: opt.sonra || planli });
  };
  if (pause > sec && !list[0].m.sinaq) { ctx.log(`tiktok: TikTok həddinə görə fasilə, ${Math.ceil((pause - sec) / 60)} dəq qalıb`); await sonra("fasilə", Math.ceil((pause - sec) / 60)); return res; }
  const day = live(state, sec), lastAgo = Math.round((sec - (state.last || 0)) / 60), v = list[0];
  if (gunPlan && !v.m.sinaq) {
    const why = gunPlan.saxla(bolgu, v.m);
    if (why) { ctx.log("tiktok: " + why); if (gunPlan.nov(v.m) === "sahib") await sonra(why, Math.max(1, 1440 - bolgu.deq));
      else if (bolgu.say[gunPlan.nov(v.m)] < bolgu.yer[gunPlan.nov(v.m)] && bolgu.deq >= 480 && bolgu.n < bolgu.p.max) await sonra(why, 60);
      return res;
    }
  }
  if (v2Inbox && inboxDurum(state,now,opt).saatSon) { res.wait = "saatlıq hədd"; return res; }
  if (!v2Inbox || env.TIKTOK_MAX_DAY) {
    if (day.length >= opt.maxDay) { res.wait = "gündəlik hədd"; ctx.log(`tiktok: 24 saatda ${day.length} video getdi (hədd ${opt.maxDay}) — növbəti sonra`); await sonra("gündəlik hədd", 60); return res; }
  }
  // V2-də hər hesab üçün sürüşən saat həddi ayrıca yoxlanılıb.
  // Köhnə işçinin standart 60 dəqiqəsi hər növbəti montajı saxlamasın.
  if (v2Inbox && (v.m.sahibBot || !String(env.TIKTOK_MIN_GAP_MIN || "").trim())) opt.minGapMin = 0;
  if ((!gunPlan || gunPlan.nov(v.m) !== "sahib") && !v.m.sinaq && !v.m.tecili && !son && (!opt.el || opt.sonra) && lastAgo < opt.minGapMin) { res.wait = "göndərişlərarası fasilə"; ctx.log(`tiktok: son video ${lastAgo} dəq əvvəl, növbəti ${opt.minGapMin - lastAgo} dəq sonra`); await sonra("ara", opt.minGapMin - lastAgo); return res; }
  const scope = String(auth.scope), canPublish = scope.includes("video.publish"), canUpload = scope.includes("video.upload");
  if (opt.mode === "direct" && !canPublish) { ctx.log("tiktok: tokendə video.publish icazəsi yoxdur — yenidən qoşulun (docs/tiktok.md)"); res.failed.push([v.id, "scope"]); return res; }
  if (opt.mode === "inbox" && !canUpload) { ctx.log("tiktok: tokendə video.upload icazəsi yoxdur — yenidən qoşulun (docs/tiktok.md)"); res.failed.push([v.id, "scope"]); return res; }
  if (!canPublish && !canUpload) { ctx.log("tiktok: tokendə video.upload və video.publish icazəsi yoxdur — yenidən qoşulun (docs/tiktok.md «Qoşulma»)"); res.failed.push([v.id, "scope"]); return res; }
  // B yolu (qaralama) hazırdır: auto rejim birbaşa paylaşım sahibin seçimini ödəyə bilməyəndə ona keçir.
  const fallback = opt.mode === "auto" && canUpload;
  let mode = opt.mode === "auto" ? (canPublish ? "direct" : "inbox") : opt.mode;
  const toInbox = why => { mode = "inbox"; ctx.log(`tiktok: ${why} — video qaralama kimi gedir, TikTok tətbiqində görünməni özünüz seçib dərc edirsiniz`); };
  // Həddə yalnız dərc GÖZLƏYƏN qaralamalar sayılır (TikTok: «at most 5 pending shares within any 24-hour period»). Sahibin tətbiqdə dərc
  // etdiyi qaralama (status PUBLISH_COMPLETE) yer tutmur (koordinator, 2026-11-29: 26–27 noyabrda sahib 7 qaralama dərc etdi, sayğac
  // onları da saydığı üçün 20 dövrə həddə dayandı). TikTok-un öz həddi dərcdən sonra boşalırmı — sınaqdır: belə göndərişdə jurnala
  // «sınaq» sətri yazılır, TikTok rədd etsə (spam_risk_too_many_pending_share) stop() bunu sayları ilə yazır.
  const inboxSay = () => { const q = live(state, sec).filter(([, e]) => e.v === "inbox"); return { cemi: q.length, gozleyen: q.filter(([, e]) => e.s !== "PUBLISH_COMPLETE").length }; };
  const inboxFull = () => {
    const { cemi, gozleyen } = inboxSay();
    // Qəbz yenilənəndən sonra, hesabın kilidi altında son dəfə say.
    const d = v2Inbox && inboxDurum(state,now,opt);
    if (v2Inbox && !v.m.sahibBot) {
      if (d.sahibYeri || d.saatSon) {
        res.wait = "son qaralama yeri sahibin əmri və təsdiqi üçün saxlanıldı";
        return true;
      }
      if (d.emal || d.statusXeta || res.statusXeta) {
        res.wait = "əvvəlki yükləmə dəqiqləşdirilir";
        return true;
      }
      if (gozleyen >= 4 && (!v2AvtoSor || env.TIKTOK_MAX_DAY)) {
        res.wait = "son qaralama yeri sahibin əmri və təsdiqi üçün saxlanıldı";
        return true;
      }
    }
    if (gozleyen < opt.maxInbox) {
      if (cemi >= opt.maxInbox) ctx.log(`tiktok: sınaq — 24 saatda ${cemi} qaralama göndərilib, ${cemi - gozleyen} dərc olunub, ${gozleyen} gözləyir: TikTok-un həddinin dərcdən sonra boşaldığı bu göndərişlə ölçülür`);
      return false;
    }
    // Yalnız yoxlanmış real montaj üçün inbox/init cavabını əsas götür.
    // Avtomatik montaj sahibin qısa təkrar intervalını almır.
    if (v2Inbox && (v.m.sahibBot ? v2QutuSor : v2AvtoSor) && !env.TIKTOK_MAX_DAY &&
        !res.statusXeta && !d.emal && !d.statusXeta) return false;
    if (v2Inbox) ctx.log(`tiktok: 24 saatda ${gozleyen} göndəriş üçün dərc təsdiqlənməyib (cəmi ${cemi})`);
    else ctx.log(`tiktok: 24 saatda ${gozleyen} qaralama dərc gözləyir (TikTok-un həddi ${opt.maxInbox}; cəmi göndərilən ${cemi}) — tətbiqdə dərc edin, növbəti sonra`);
    return true;
  };

  // TikTok-un cavab kodları (Direct Post / Upload reference).
  const stop = r => {
    const why = `${r.code}${r.message ? `: ${r.message}` : ""}`;
    if (r.code === "spam_risk_too_many_posts") { state.pause = sec + PAUSE_H * 3600; ctx.log(`tiktok: hesabın gündəlik API həddi dolub — ${PAUSE_H} saat fasilə`); }
    else if (r.code === "spam_risk_too_many_pending_share") {
      if (v2Inbox) qutuGozle(state,sec,r,opt,v2QutuSor);
      else state.pause = sec + PAUSE_H * 3600;
      const { cemi, gozleyen } = inboxSay();
      if (v2Inbox) ctx.log("tiktok: gözləyən qaralama həddi, " + (state.pause-sec) + " s fasilə");
      else ctx.log(`tiktok: TikTok-da dərc gözləyən qaralama həddi (24 saatda 5) dolub — tətbiqdə dərc edin, ${PAUSE_H} saat fasilə${cemi > gozleyen ? ` (sınaq nəticəsi: 24 saatda ${cemi} göndərilib, ${cemi - gozleyen} dərc olunub, bizdə ${gozleyen} gözləyir — TikTok dərc olunanları da sayır)` : ""}`);
    }
    else if (r.code === "reached_active_user_cap") { state.pause = sec + 24 * 3600; ctx.log("tiktok: tətbiqin gündəlik istifadəçi həddi dolub — 24 saat fasilə"); }
    else if (r.code === "unaudited_client_can_only_post_to_private_accounts") { state.pause = sec + 12 * 3600; ctx.log("tiktok: tətbiq hələ auditdən keçməyib — birbaşa paylaşımı TikTok yalnız GİZLİ hesaba və yalnız SELF_ONLY qəbul edir. B yolu: video.upload icazəsi ilə qoşulun (docs/tiktok.md). 12 saat fasilə"); }
    else if (r.code === "spam_risk_user_banned_from_posting") { state.pause = sec + 24 * 3600; ctx.log("tiktok: TikTok bu hesaba API ilə paylaşmağı bağlayıb — 24 saat fasilə, hesabı tətbiqdə yoxlayın"); }
    else if (r.code === "scope_not_authorized") ctx.log("tiktok: token bu əməliyyata icazə vermir — tətbiqdə icazəni (scope) yoxlayıb yenidən qoşulun (docs/tiktok.md)");
    else if (r.code === "privacy_level_option_mismatch") ctx.log("tiktok: görünmə hesabın creator_info seçimlərinə uyğun gəlmədi");
    ctx.log(`tiktok: alınmadı (${why}) — ${v.name}`);
    res.failed.push([v.id, r.code]);
  };

  const commercial = { organic: opt.brandOrganic || v.m.brandOrganic === true, branded: opt.brandedContent || v.m.brandedContent === true };
  let creator = {}, privacy = "";
  if (mode === "direct") {
    // UX qaydası 1: hər paylaşımdan əvvəl hesabın təzə məlumatı (ad, görünmə seçimləri, şərh/duet/stitch, ən uzun video).
    let ci = await api(f, auth.access, "post/publish/creator_info/query/");
    if (ci.code === "access_token_invalid") {
      try { auth = await access(f, env, state, now, ctx, true); } catch (e) { ctx.log(`tiktok: ${e.message}`); res.failed.push(["token", e.code || "?"]); return res; }
      ci = await api(f, auth.access, "post/publish/creator_info/query/");
    }
    if (ci.code === "scope_not_authorized" && fallback) toInbox("tokendə video.publish işləmir");
    else if (ci.code !== "ok") { stop(ci); return res; }
    else {
      creator = ci.data;
      ctx.user = clean(creator.creator_username);
      const opts = Array.isArray(creator.privacy_level_options) ? creator.privacy_level_options : [];
      const want = v.m.sinaq ? "SELF_ONLY" : opt.privacy;
      if (opt.privacyBad && !v.m.sinaq) ctx.log(`tiktok: TIKTOK_PRIVACY=${opt.privacyBad} tanınmır (${PRIVACY.join(", ")}) — seçilməmiş sayılır`);
      // Brend məzmunu (Branded content) «yalnız mən» ola bilməz (Content Sharing Guidelines 3b).
      const okWant = want && opts.includes(want) && !(commercial.branded && want === "SELF_ONLY");
      const whyNot = !want ? "görünmə seçilməyib (Variables TIKTOK_PRIVACY)" : !opts.includes(want) ? `${want} bu hesabda seçilə bilmir (${opts.join(", ") || "siyahı boş"})` : "brend məzmunu gizli ola bilməz";
      if (okWant) privacy = want;
      else if (fallback) toInbox(whyNot);
      else {
        privacy = opts.includes("SELF_ONLY") ? "SELF_ONLY" : opts[0] || "SELF_ONLY";
        ctx.log(`tiktok: ${whyNot} — ${privacy} ilə göndərilir`);
      }
      if (mode === "direct" && commercial.branded && privacy === "SELF_ONLY") {
        posted[v.id] = { t: sec, s: "FAILED:branded_private", n: v.name, a: 2 };
        ctx.log(`tiktok: ötürülür (brend məzmunu gizli — SELF_ONLY — paylaşıla bilməz; TIKTOK_PRIVACY ictimai və ya dostlar olmalıdır) — ${v.name}`);
        res.skipped.push([v.id, "brend məzmunu gizli ola bilməz"]);
        return res;
      }
      const max = num(creator.max_video_post_duration_sec, 0);
      ctx.log(`tiktok: hesab — ${clean(creator.creator_nickname)} (@${ctx.user})${max ? `, video ən çox ${max} s` : ""}, görünmə: ${mode === "inbox" ? "sahib tətbiqdə seçir" : privacy}`);
      // Uzunluq: JSON-dakı duration, yoxdursa faylın öz uzunluğu (mvhd).
      const dur = num(v.m.duration, 0) || mp4Duration(v.buf);
      if (max && dur > max) {
        posted[v.id] = { t: sec, s: "FAILED:duration", n: v.name, a: 2 };
        ctx.log(`tiktok: ötürülür (video ${Math.round(dur)} s, hesabın həddi ${max} s) — ${v.name}`);
        res.skipped.push([v.id, "uzundur"]);
        return res;
      }
    }
  }
  if (mode === "inbox" && inboxFull()) { await sonra("qaralama həddi", 60); return res; }

  // Hesabın öz siyahısı (video-tekrar.cjs platformaTekrar; 2026-12-02 — paralel işlər eyni hava videosunu Facebook-a 4, Instagram-a 8 dəfə
  // göndərdi): son 24 saatda eyni başlıq, eyni günün hava videosu, eyni hadisə. video.list icazəsi lazımdır (indiki tokendə yoxdur —
  // jurnala yazılır, yalnız öz qeydimizlə yoxlanır). Qaralamalar (inbox) sahib dərc edənə qədər siyahıda görünmür. Siyahı oxunmasa gedir.
  // Qalıcı təhlükəsizlik bloku (video-eman.cjs; sahib, 2026-12-09): sonra göndər də daxil heç bir yükləmə — istisna yoxdursa.
  { const eb = VE.blokSebebi(v.m, { env, fayl: v.file || v.mp4 || "" }); if (eb) { posted[v.id] = { t: sec, s: "FAILED:tehlukesizlik", n: v.name, a: 2 }; ctx.log(`tiktok: ötürülür (${eb}) — ${v.name}`); return res; } }
  if (!v.m.sinaq && env.VIDEO_PLATFORMA_YOXLA !== "0") {
    if (!scope.includes("video.list")) ctx.log("tiktok: tokendə video.list icazəsi yoxdur — hesabın öz siyahısında təkrar yoxlanmır, yalnız öz qeydimizlə (icazə: TikTok tətbiqində video.list, sonra yenidən qoşulma — docs/tiktok.md «Qoşulma»)");
    else {
      const l = await api(f, auth.access, "video/list/?fields=id,title,video_description,create_time", { max_count: 20 });
      if (l.code !== "ok") ctx.log(`::warning::tiktok: hesabın öz videoları oxunmadı (${l.code}${l.message ? `: ${l.message}` : ""}) — platforma yoxlaması bu dəfə yoxdur`);
      else {
        const postlar = (Array.isArray(l.data.videos) ? l.data.videos : []).map(x => ({ t: Number(x.create_time) * 1000, metn: String(x.video_description || x.title || "") }));
        const tk = VTK.platformaTekrar({ id: v.m.id, title: v.m.title, text: v.m.text || v.m.summary || "", tur: v.m.kind }, postlar, now, env);
        if (tk) {
          posted[v.id] = { t: sec, s: "FAILED:tekrar", n: v.name, a: 2 };
          ctx.log(`tiktok: ötürülür (hesabda ${tk.replace(/^platformada /, "")}) — ${v.name}`);
          res.skipped.push([v.id, tk]);
          return res;
        }
      }
    }
  }

  const plan = chunks(v.buf.length);
  const source_info = { source: "FILE_UPLOAD", video_size: v.buf.length, chunk_size: plan.chunk_size, total_chunk_count: plan.total_chunk_count };
  // Şərh/duet/stitch: sahib açıbsa (TIKTOK_INTERACTIONS) və hesab bağlamayıbsa (creator_info *_disabled) açıqdır, qalan hallarda bağlı.
  const body = m => (m === "inbox" ? { source_info } : {
    post_info: { title: caption(v.m, false), privacy_level: privacy,
      disable_comment: !!creator.comment_disabled || !opt.allow.has("comment"), disable_duet: !!creator.duet_disabled || !opt.allow.has("duet"),
      disable_stitch: !!creator.stitch_disabled || !opt.allow.has("stitch"), video_cover_timestamp_ms: Math.max(0, Math.floor(num(v.m.coverMs, num(v.m.cover_s, 1) * 1000))),
      // AI etiketi: modul özü deyirsə, yoxsa videoda süni səs (SARA TTS, meta.voice) varsa; modul aigc: false yazıbsa yox.
      brand_content_toggle: commercial.branded, brand_organic_toggle: commercial.organic, is_aigc: v.m.aigc === true || (v.m.aigc !== false && !!v.m.voice) },
    source_info });
  const endpoint = m => (m === "inbox" ? "post/publish/inbox/video/init/" : "post/publish/video/init/");
  if (VTK.vaxtRedd(son)) { ctx.log("tiktok: " + VTK.vaxtRedd(son)); return res; }
  // Status və token sorğusu vaxt aparıbsa yeni qaralamanı gecikmiş açma.
  if (!aktual()) { res.wait = "qaralama vaxtı bitdi"; return res; }
  let init = await api(f, auth.access, endpoint(mode), body(mode));
  // Hesab ictimaidir, tətbiq auditsizdir: birbaşa paylaşım alınmır — B yolu eyni dövrədə.
  if (mode === "direct" && init.code === "unaudited_client_can_only_post_to_private_accounts" && fallback) {
    toInbox("tətbiq auditdən keçməyib, hesab ictimaidir");
    if (inboxFull()) return res;
    if (VTK.vaxtRedd(son)) { ctx.log("tiktok: " + VTK.vaxtRedd(son)); return res; }
    if (!aktual()) { res.wait = "qaralama vaxtı bitdi"; return res; }
    init = await api(f, auth.access, endpoint(mode), body(mode));
  }
  if (init.code !== "ok" || !init.data.publish_id || !init.data.upload_url) { stop(init.code === "ok" ? { ...init, code: "cavab_natamam" } : init); return res; }
  if (v2Inbox) qutuAc(state);
  ctx.mask(init.data.upload_url);   // yükləmə ünvanı açar kimidir (youtube.cjs sessiya ünvanı kimi)
  const entry = posted[v.id] = { t: sec, ...(gunPlan ? (v.m.sinaq ? { sinaq: true } : { pay: gunPlan.nov(v.m) }) : {}), s: "init", p: String(init.data.publish_id), n: v.name, v: mode === "inbox" ? "inbox" : privacy, a: (posted[v.id]?.a || 0) + 1 };
  if (v2Inbox && Number.isSafeInteger(v.m.rezT)) entry.rezT = v.m.rezT;
  // Uğursuz ikinci yükləmə əvvəlki uğurlu videonun izlərini silməsin.
  const evvelkiIzler = [[v.h,posted[v.h]], [v.t,posted[v.t]]];
  const izleriQaytar = () => {
    for (const [k,iz] of evvelkiIzler) {
      if (iz) posted[k] = iz;
      else delete posted[k];
    }
  };
  posted[v.h] = posted[v.t] = { t: sec };
  state.last = sec;
  entry.run = VSN.isOf(env);
  await ctx.save();
  let finalPart = false;
  try {
    for (const [a, b] of plan.parts) {
      if (!aktual()) throw Error("qaralama vaxtı bitdi");
      const gec = VTK.vaxtRedd(son);
      if (gec) throw new Error(gec);
      finalPart = b === v.buf.length;
      const r = await f(init.data.upload_url, { method: "PUT", headers: { "content-type": "video/mp4", "content-range": `bytes ${a}-${b - 1}/${v.buf.length}` },
        body: v.buf.subarray(a, b), signal: AbortSignal.timeout(180000) });
      if (![200, 201, 206].includes(r.status)) {
        // Son hissə qəbul edildikdən sonra proksi də xəta qaytara
        // bilər. Qaralamada yalnız aydın rədd yeni cəhdə əsas verir.
        if (mode !== "inbox" || [400,401,403,404,410,413,415,422].includes(r.status)) finalPart = false;
        throw new Error(`HTTP ${r.status}`);
      }
      finalPart = false;
    }
  } catch (e) {
    if (finalPart) {
      ctx.log("::warning::tiktok: son hissənin cavabı bilinmir, publish_id ilə yoxlanacaq");
      entry.s = "upload_unknown";
      await ctx.save();
      res.failed.push([v.id, "upload_unknown"]);
      return res;
    }
    entry.s = "upload_failed";
    // Fayl TikTok-a tam çatmadı: post yaranmayıb, eyni video növbəti dəfə (bir dəfə) yenə göndərilə bilər.
    izleriQaytar();
    ctx.log(`tiktok: fayl yüklənmədi (${hide(e)}) — ${v.name}`);
    res.failed.push([v.id, "upload"]);
    return res;
  }
  entry.s = "uploaded";
  await ctx.save();
  const st = await checkStatus(f, auth.access, v.id, entry, opt, ctx, true);
  if (String(st).startsWith("FAILED")) {
    const reason = String(st).slice(7);
    if (/^spam_risk_too_many_posts$/.test(reason)) state.pause = sec + PAUSE_H * 3600;
    if (RETRY.has(reason) && entry.a < 2) izleriQaytar();
    res.failed.push([v.id, reason]);
  } else if (st !== "PUBLISH_COMPLETE" && st !== INBOX_WAIT) {
    ctx.log("::warning::tiktok: göndəriş hələ təsdiqlənməyib — " + entry.p);
  } else {
    res.posted.push([mode, v.id, st]);
    VSN.bitdi(state, { run: VSN.isOf(env), net: "tiktok", now });
    // Qaralamada mətn TikTok-a getmir (Upload API-də sahə yoxdur): iş xülasəsində verilir, sahib tətbiqdə yapışdırır.
    if (mode === "inbox") res.caption = caption(v.m, true);
  }
  return res;
}

// «qosul»: TikTok icazə səhifəsindən sonra açılan ünvandakı kod → token zənciri (şifrəli keşə). Kod bir dəfəlikdir və bir neçə
// dəqiqə işləyir; client_secret olmadan onunla heç nə etmək olmur.
async function connect({ code, env = process.env, now = Date.now(), fetch: f = globalThis.fetch, state = {}, log = console.log, mask = () => {} }) {
  const opt = options(env), c = codeFrom(code);
  const secrets = new Set([env.TIKTOK_CLIENT_SECRET, env.TIKTOK_CLIENT_KEY, env.TIKTOK_REFRESH_TOKEN, c].filter(x => x && x.length > 6));
  const hide = s => [...secrets].reduce((m, k) => m.split(k).join("***"), String(s?.message || s));
  const add = t => { if (t && t.length > 6) { secrets.add(t); mask(t); } };
  add(c);
  if (!env.TIKTOK_CLIENT_KEY || !env.TIKTOK_CLIENT_SECRET) throw new Error("açar yoxdur: əvvəl TIKTOK_CLIENT_KEY və TIKTOK_CLIENT_SECRET sirlərini yazın (docs/tiktok.md)");
  if (!c) throw new Error("kod tapılmadı: TikTok-un açdığı ünvanı (…/haqqinda/?code=…) tam yapışdırın");
  let j;
  try { j = await tokenCall(f, env, { grant_type: "authorization_code", code: c, redirect_uri: opt.redirect }); }
  catch (e) { throw new Error(`${hide(e)} (kod bir dəfəlikdir və tez köhnəlir: icazə ünvanını yenidən açıb təzə kod alın; Redirect URI ${opt.redirect} olmalıdır)`); }
  add(j.access_token); add(j.refresh_token);
  const auth = authFrom(j, now, { seed: seedOf(env.TIKTOK_REFRESH_TOKEN || "") });
  state.auth = seal(auth, env.TIKTOK_CLIENT_SECRET);
  let who = "";
  if (String(auth.scope).includes("video.publish")) {
    const ci = await api(f, auth.access, "post/publish/creator_info/query/").catch(() => ({ data: {} }));
    if (ci.data?.creator_username) who = `${clean(ci.data.creator_nickname)} (@${clean(ci.data.creator_username)}), görünmə seçimləri: ${(ci.data.privacy_level_options || []).join(", ")}`;
  }
  // Yalnız video.upload (B yolu): hesabın adı user.info.basic ilə.
  if (!who) {
    const u = await api(f, auth.access, "user/info/?fields=open_id,display_name", undefined, "GET").catch(() => ({ data: {} }));
    if (u.data?.user?.display_name) who = clean(u.data.user.display_name);
  }
  const days = Math.floor((auth.refreshUntil - Math.floor(now / 1000)) / 86400);
  log(hide(`tiktok: qoşuldu${who ? ` — ${who}` : ""}; icazələr: ${auth.scope || "?"}; token ${days} gün işləyir (yeniləmə avtomatikdir)`));
  if (!/video\.(publish|upload)/.test(auth.scope)) log("tiktok: DİQQƏT — video icazəsi verilməyib (video.publish və ya video.upload): tətbiqdə scope əlavə edib yenidən qoşulun");
  else if (String(auth.scope).includes("video.upload") && opt.mode !== "direct") log("tiktok: B yolu hazırdır — videolar TikTok tətbiqinə qaralama kimi gələcək (bildirişə toxunub dərc edin)");
  return auth;
}

// Sınaq videosu (video modulu main-ə düşənə qədər): 1080×1920, 30 kadr/s, H.264 + AAC, 6 s, yuxarıda «8ulduz.az».
function makeTestVideo(dir, now = Date.now(), spawn = require("child_process").spawnSync) {
  fs.mkdirSync(dir, { recursive: true });
  const fc = spawn("fc-match", ["-f", "%{file}", "DejaVu Sans:bold"], { encoding: "utf8" });
  const font = (fc.status === 0 && String(fc.stdout || "").trim()) || "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf";
  const name = `sinaq-${Math.floor(now / 1000)}`, file = path.join(dir, `${name}.mp4`), txt = path.join(dir, `${name}.txt`);
  const when = new Date(now + 4 * 3600e3).toISOString().slice(0, 16).replace("T", " ");
  fs.writeFileSync(txt, `Sınaq videosu\n${when} (Bakı)`);
  const q = p => `'${String(p).replace(/\\/g, "/").replace(/'/g, "")}'`;
  const vf = [`drawtext=fontfile=${q(font)}:text='8ulduz.az':fontcolor=white:fontsize=110:x=(w-text_w)/2:y=170`,
    `drawtext=fontfile=${q(font)}:textfile=${q(txt)}:fontcolor=white:fontsize=64:line_spacing=28:x=(w-text_w)/2:y=(h-text_h)/2`].join(",");
  const r = spawn("ffmpeg", ["-hide_banner", "-loglevel", "error", "-y",
    "-f", "lavfi", "-i", "color=c=0x0b1f3a:s=1080x1920:r=30:d=6", "-f", "lavfi", "-i", "anullsrc=r=44100:cl=stereo",
    "-vf", vf, "-t", "6", "-shortest", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-r", "30", "-c:a", "aac", "-b:a", "128k",
    "-movflags", "+faststart", "-metadata", "comment=8ulduz.az", "-metadata", "title=8ulduz.az sınaq", file], { encoding: "utf8" });
  try { fs.unlinkSync(txt); } catch {}
  if (r.status !== 0) throw new Error(`ffmpeg alınmadı: ${String(r.stderr || r.error?.message || "").slice(0, 300)}`);
  fs.writeFileSync(path.join(dir, `${name}.json`), JSON.stringify({ id: name, own: true, sinaq: true, title: "8ulduz.az — sınaq videosu",
    summary: "Yükləyicinin sınağı: bu video yalnız hesab sahibinə görünür.", createdAt: new Date(now).toISOString(), hashtags: [] }));
  return file;
}

async function main() {
  const { readState, saveState, input } = require("./video-paket.cjs");
  const [cmd, arg] = process.argv.slice(2);
  const stateFile = process.env.TIKTOK_STATE || ".tiktok/state.json";
  const now = Date.now(), lines = [];
  const log = s => { lines.push(s); console.log(s); };
  // Actions jurnalı alınmış tokenləri də gizlətsin (sirlər onsuz da gizlədilir).
  const mask = t => { if (process.env.GITHUB_ACTIONS === "true") process.stdout.write(`::add-mask::${t}\n`); };
  const save = state => saveState(stateFile, state);
  // Qaralamanın mətni xülasədə ayrıca blokdadır: sahib telefonda kopyalayıb TikTok-da yapışdırır.
  const summary = (res = {}) => {
    if (!process.env.GITHUB_STEP_SUMMARY || !lines.length) return;
    const cap = res.caption ? `\n**TikTok-da yapışdırılacaq mətn:**\n\n\`\`\`text\n${res.caption.replace(/`{3,}/g, "``")}\n\`\`\`\n` : "";
    fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `### TikTok\n\n${lines.map(l => `- ${l.replace(/^tiktok: /, "")}`).join("\n")}\n${cap}`);
  };
  if (cmd === "sinaq") { log(`tiktok: sınaq videosu — ${makeTestVideo(arg || "tiktok-in", now)}`); return; }
  if (cmd === "link") { console.log(authUrl()); return; }
  const state = readState(stateFile);
  if (cmd === "qosul") {
    let code = arg || process.env.TIKTOK_CODE || "";
    // İş axınının «kod» girişi env-ə qoyulmur (addımın env siyahısı jurnalda görünür): hadisə faylından oxunur.
    if (!code && process.env.GITHUB_EVENT_PATH) try { code = JSON.parse(fs.readFileSync(process.env.GITHUB_EVENT_PATH, "utf8"))?.inputs?.kod || ""; } catch {}
    try { await connect({ code, now, state, log, mask }); save(state); }
    catch (e) { log(`tiktok: qoşulma alınmadı — ${e.message}`); process.exitCode = 1; }
    summary();
    return;
  }
  if (cmd !== "post") { console.error("istifadə: tiktok.cjs post <qovluq> | qosul [kod] | sinaq <qovluq> | link"); process.exitCode = 2; return; }
  // Qırmızı xətt 2: qayda faylı oxunmasa heç nə paylaşılmır (xəta ilə dayanır).
  const { loadApp } = require("./topics.cjs");
  const app = loadApp(path.resolve("."));
  let reels = new Set();
  try { const r = JSON.parse(fs.readFileSync("data/reels.json", "utf8")); reels = new Set((r.items || []).flatMap(x => [String(x.id), String(x.u || "")]).filter(Boolean)); } catch {}
  const oxu = {};
  let res;
  // Gözlənilməz xətada da state (yenilənmiş token zənciri) saxlanır: köhnə refresh token artıq işləməyə bilər.
  const videos = input(arg || "tiktok-in", oxu, "tiktok", process.argv[4] === "optional");
  try { res = await run({ videos, now, state, log, mask, reels, policy: policyOf(app), save }); }
  finally {
    save(state);
    const rows = live(state, Math.floor(Date.now() / 1000)).map(([,e]) => e).filter(e => !e.sinaq);
    const publicIds = new Set(rows.filter(e => e.id && e.s === "PUBLISH_COMPLETE" && e.v !== "SELF_ONLY").map(e => e.id));
    log("::notice::TikTok — son 24 saatda göndərilənlərdən ictimai ID təsdiqlənib " + publicIds.size +
      ", gözləyən qaralama " + rows.filter(e => e.s === INBOX_WAIT).length + ", bu işdə xəta " + (res?.failed?.length ?? 1));
    summary(res);
  }
  // Heç nə alınmayıbsa iş qırmızı olsun (sahib görsün); ötürmə və fasilə yaşıl.
  if ((res.failed.length && !res.posted.length) || oxu.dayan) process.exitCode = 1;
}

module.exports = { hesabUyumu, VED, policyOf, options, authUrl, codeFrom, chunks, seal, unseal, access, caption, foreignReason, policyReason, readVideos, mp4Duration, run, connect, makeTestVideo, inboxDurum, SCOPES, REDIRECT, PRIVACY };
if (require.main === module) main().catch(e => { console.error(String(e?.message || e).slice(0, 300)); process.exitCode = 1; });
