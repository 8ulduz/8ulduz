// YouTube Shorts: 8ulduz-un öz hazırladığı video xəbərlər YouTube kanalında (2026-11-22). Məqsəd: videolar Google axtarışının video
// nəticələrinə düşsün. Saytın Videolenti Google-da indekslənmir: #/videolent?r= ünvanı ayrıca səhifə sayılmır, başqasının X videosundan
// qurulan səhifələr də spam qaydasına düşür. Qurulum, açarlar və qaydalar: docs/youtube.md.
//
// .github/workflows/youtube.yml işə salır:
//   node .github/scripts/youtube.cjs post <qovluq>    qovluqdakı <ad>.mp4 + <ad>.json cütlərindən birini yükləyir (Data API v3 videos.insert)
//   node .github/scripts/youtube.cjs yoxla           açarları yoxlayır: token alınır, kanalın adı jurnala yazılır (heç nə yüklənmir)
//   node .github/scripts/youtube.cjs sinaq <qovluq>   ffmpeg ilə 9:16 sınaq videosu (yuxarıda «8ulduz.az»): qurulumu yoxlamaq üçün
//   node .github/scripts/youtube.cjs hesabat [N]      kanalın son N (100) videosunun baxışı növ üzrə (cədvəl, youtube-hesabat.json)
//
// Video faylını bu skript hazırlamır: onu video modulu (.github/scripts/video-xeber.cjs, sosial-video.yml) qurur, yuxarıya
// «8ulduz.az» yazısını o yandırır. Müqavilə TikTok yükləyicisi ilə eynidir (docs/youtube.md «Video modulu ilə qoşulma»):
//   <ad>.mp4  — şaquli (hündürlük ≥ en), ≤ YOUTUBE_MAX_S (60) saniyə, metadatasında «8ulduz.az» nişanı (ffmpeg -metadata comment=8ulduz.az)
//   <ad>.json — { "id", "own": true, "title", "summary"?, "kind"? (xeber | icmal | hava | valyuta | bazar | maraqli), "url"?, "publishedAt"?,
//                 "createdAt"?, "hashtags"?, "source"?, "sourceUrl"?, "category"?, "lang"?, "items"?: [{ title, source, sourceUrl }], "aigc"?, "text"? }
// Qoşulma: sosial-video.yml «youtube» işi «video-xeber» artefaktını verir (video.mp4 + video.json, video-xeber.cjs, ≤ 59 s).
//
// Yalnız öz videolarımız (müəllif hüququ): own: true, faylda «8ulduz.az» nişanı, başqa saytın video ünvanı yoxdur, data/reels.json-dakı
// X-in xam videosu deyil (2026-11-26-dan X-in ən çox baxılan videolarından bizim montaj — kind: "x" — gedir, liqaların oyun kadrı da
// (sahib, 2026-11-26: «3 et»); böyük media şirkətlərinin videoları seçimdə kənarda qalır, docs/sosial-video.md). 1 dəqiqədən uzun Shorts-a müəllif hüququ
// iddiası gələrsə video bütün dünyada bloklanır, kanal da risk altına düşür. Ona görə video 60 saniyədən uzun olmur.
// Qırmızı xətt 2: videonun xəbəri (source/sourceUrl, items) saytın öz qaydasından (app.js policyViolation) keçir.
// Qırmızı xətt 1 və 3-ə toxunmur: xəbər axınından ayrı iş axınıdır, saytın koduna və yüklənməsinə heç nə əlavə etmir.
//
// Açarlar (GitHub Secrets): YOUTUBE_CLIENT_ID, YOUTUBE_CLIENT_SECRET, YOUTUBE_REFRESH_TOKEN. Biri yoxdursa iş sakitcə ötürülür.
// Google-un refresh tokeni dəyişmir (TikTok-dakı kimi zəncir yoxdur): hər dövrə ondan qısa ömürlü access token alır.
// Kvota (2026-06-01-dən): videos.insert-in öz qutusu var, gündə 100 yükləmə, Sakit okean vaxtı ilə gecə yarısı yenilənir.
// Paylaşılanlar .youtube/state.json-dadır (actions/cache, 30 gün; içində açar yoxdur). Token youtube.readonly icazəsi də verirsə, yükləmədən
// əvvəl kanalın son 50 videosu da yoxlanır: keş itsə də eyni video iki dəfə getmir. Açar və token heç vaxt jurnala yazılmır.
"use strict";
const fs = require("fs"), path = require("path"), crypto = require("crypto");

const TOKEN_URL = "https://oauth2.googleapis.com/token";
const API = "https://www.googleapis.com/youtube/v3/";
const UPLOAD = "https://www.googleapis.com/upload/youtube/v3/videos";
const HOME = "https://8ulduz.az/";
const KEYS = ["YOUTUBE_CLIENT_ID", "YOUTUBE_CLIENT_SECRET", "YOUTUBE_REFRESH_TOKEN"];
// YouTube resursunun hədləri (developers.google.com/youtube/v3/docs/videos): başlıq 100 simvol, təsvir 5000 bayt, teqlər cəmi 500
// simvol (vergüllər sayılır, boşluqlu teq dırnaqlı sayılır); başlıqda və təsvirdə < və > olmaz.
const TITLE_MAX = 100, DESC_MAX = 5000, TAGS_MAX = 500, TAG_MAX = 30;
const KEEP_S = 30 * 86400;
const MARK = Buffer.from("8ulduz.az");
// Adın bütün yazılışları (sahib, 2026-11-24: «8ulduz» axtaranda kanal çıxır, «8 ulduz» axtaranda çıxmır; «səkkiz ulduz, səkkizulduz,
// xəbər yazanda da çıxsın»). YouTube «8 ulduz»-u iki söz kimi oxuyur, bitişik «8ULDUZ» adına uyğun gəlmir: təsvirdə və teqlərdə
// rəqəmlə, sözlə, bitişik və ayrı yazılış var (profil: youtube.tagline, youtube.etiketler). Tək «8», «səkkiz», «xəbər» kimi ümumi
// sözlərdə yer baxış sayından asılıdır.
// Dil profili (2026-11-26, video-dil.cjs): təsvirin, teqlərin, abunə sətrinin və kanalın dili videonun dilidir — video.json «lang»
// (profili yoxdursa az: başqa iş axınlarının videoları). Mətnlər .github/video-dil/<dil>.json «youtube» və «abune» bölmələrindədir.
// Abunə çağırışı (sahib, 2026-11-25: «baxanlar abunə olsunlar»): vəd videodakı ilə eynidir (eyni profil). Keçid kanalı abunə
// pəncərəsi ilə açır (Shorts təsvirində keçid basılmır; adi baxış səhifəsində basılır). VED, CHANNEL — az profilininki.
const { dil, videonunDili, fmt } = require("./video-dil.cjs");
const VTK = require("./video-tekrar.cjs");
const VE = require("./video-eman.cjs");
const VSN = require("./video-sonra.cjs");
const VED = Object.fromEntries(Object.entries(dil("az").abune).map(([k, v]) => [k, v.ved]));
const CHANNEL = dil("az").youtube.kanal;
// Başqasının videosu: bu ünvanlardan gələn fayl və ya keçid YouTube-a getmir.
const FOREIGN_VIDEO = /(^|\.)(twimg\.com|twitter\.com|x\.com|youtube\.com|youtu\.be|tiktok\.com|tiktokcdn\.com|instagram\.com|cdninstagram\.com|facebook\.com|fbcdn\.net|fb\.watch|vk\.com|ok\.ru|rutube\.ru|dailymotion\.com|vimeo\.com)$/i;
const SITE_URL = /^https:\/\/(www\.)?8ulduz\.az(\/[^\s<>"]*)?$/;
// x (X-in çox baxılan videosundan montaj), dunya (dünya saytının videosu), kanal (Telegram/IG) — video-xeber.cjs storyFields.
const KINDS = new Set(["xeber", "icmal", "hava", "valyuta", "bazar", "sinaq", "maraqli", "x", "dunya", "kanal", "hesab", "kino"]);
// YouTube-a getməyən növlər (sahib, 2026-11-29: «YouTube-u əsas video mühərriki et … zəif qalan ümumi fakt videolarını YouTube-da
// dayandır, yerli hadisə, hava, tıxac və idman mövzularına fokuslan»). Ölçü (kanalın 48 videosu, 22–28 noyabr, docs/youtube.md
// «Növ üzrə baxış»): ümumi median 94,5; dünya bölməsi (dunya, x və dünya xəbəri) 5, maraqlı fakt 19. Valyuta, bazar və icmal
// videosu kanala hələ getməyib — ümumi fakt/icmal növüdür, yerli hadisə deyil, standartda bağlıdır. Geri açmaq: Variables
// YOUTUBE_ATLA (vergüllə siyahı; «-» — heç biri). Adi xəbərdə növ bölmədir: dünya bölməsinin xəbəri də «dunya» sayılır.
// Yalnız YouTube-a aiddir: TikTok, Instagram və saytın seçiminə toxunmur.
// hesab (video-hesab.cjs, başqa müəllifin videosu) 2026-11-29-dan gedir (sahib: «getsin xəbərdarlıq gəlsə dayandırarıq»): söndürmə
// HESAB_YOUTUBE=0; YouTube-dan siqnal gələndə özü dayanır (hesabDurum).
// 2026-11-30 (sahib: «1 YouTube video getmir»; koordinator: hesab qərarı — «getsin xəbərdarlıq gəlsə dayandırarıq» — bütün növlərə):
// dünya və X də gedir. Ölçü (30.11, 04:00–14:40 UTC): 5 yükləmə, ötürülən 30 videonun 12-si dünya/X növü idi. Kanalın öz 24 saatlıq
// həddi (~10) içində sıra pillə ilədir (pilleOf): qaynar → Azərbaycan → dünya/X/hesab. Siqnal gələndə həmin növ/mənbə özü dayanır.
const ATLA = "maraqli,valyuta,bazar,icmal";
// Bir dövrədə bir neçə fayl olanda yerli hadisə, hava və idman öndədir (tıxac xəbəri gündəm/cəmiyyət bölməsindədir).
const YERLI = new Set(["hava", "idman", "bolgeler", "cemiyyet", "gundem"]);
const RETRY_HTTP = new Set([500, 502, 503, 504]);
const READ_SCOPE = /(^|\s)https:\/\/www\.googleapis\.com\/auth\/youtube(\.readonly|\.force-ssl)?(\s|$)/;
// Şərh (commentThreads.insert) youtube.force-ssl icazəsi istəyir (developers.google.com/youtube/v3/docs/commentThreads/insert).
const COMMENT_SCOPE = /(^|\s)https:\/\/www\.googleapis\.com\/auth\/(youtube\.force-ssl|youtube)(\s|$)/;
const UPLOAD_SCOPE = /(^|\s)https:\/\/www\.googleapis\.com\/auth\/(youtube|youtube\.upload|youtube\.force-ssl|youtubepartner)(\s|$)/;


const num = (v, d) => (Number.isFinite(Number(v)) && String(v ?? "").trim() !== "" ? Number(v) : d);
const clean = s => String(s ?? "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
const cut = (s, n) => { s = clean(s); return s.length <= n ? s : s.slice(0, n - 1).replace(/\s+\S*$/, "") + "…"; };
const noAngle = s => String(s ?? "").replace(/</g, "‹").replace(/>/g, "›");
const sleep = ms => new Promise(ok => setTimeout(ok, ms));
const hostOf = u => { try { return new URL(String(u)).hostname; } catch { return ""; } };
const sha = b => crypto.createHash("sha256").update(b).digest("hex").slice(0, 16);
const titleKey = t => "t:" + sha(clean(t).toLocaleLowerCase("az").replace(/[^\p{L}\p{N}]+/gu, ""));
function hourOf(iso) { const m = String(iso || "").match(/^20(\d\d)-(\d\d)-(\d\d)T(\d\d)/); return m ? m.slice(1).join("") : ""; }
function cutBytes(s, n) {
  s = String(s);
  if (Buffer.byteLength(s) <= n) return s;
  let lo = 0, hi = s.length;
  while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (Buffer.byteLength(s.slice(0, mid)) <= n - 3) lo = mid; else hi = mid - 1; }
  return s.slice(0, lo).replace(/\s+\S*$/, "") + "…";
}

function options(env = process.env) {
  const privacy = ["public", "unlisted", "private"].includes(env.YOUTUBE_PRIVACY) ? env.YOUTUBE_PRIVACY : "public";
  return {
    privacy,
    // Yükləmə kvotası gündə 100-dür. Standart 30 (sahib, 2026-11-24: video sayı 10 qat; əvvəl 8 — kanal yeni idi), video dövrəsi ilə
    // eyni sayda; ara 20 dəqiqə (video 30 dəqiqədən bir gəlir, iş bir neçə dəqiqə gec başlaya bilər). Kanalın öz həddi dolanda
    // yükləyici 24 saat fasilə verir (aşağıda uploadLimitExceeded).
    maxDay: env.GUNLUK_PLAN === "1" ? require("./gunluk-plan.cjs").plan.youtube.max : Math.max(0, Math.min(num(env.YOUTUBE_MAX_DAY, 30), 50)),
    minGapMin: num(env.YOUTUBE_MIN_GAP_MIN, 20),
    maxAgeH: num(env.YOUTUBE_MAX_AGE_H, 12),
    // Shorts 3 dəqiqəyə qədər ola bilər, amma 1 dəqiqədən uzun Shorts müəllif hüququ iddiasında bütün dünyada bloklanır: 60-dan çox olmur.
    maxS: Math.max(1, Math.min(num(env.YOUTUBE_MAX_S, 60), 60)),
    // Sahibin seçimi (video.json sahib: 1; koordinator, 2026-12-01 — sahibin 29.11 qərarı: «getsin, xəbərdarlıq gəlsə dayandırarıq»):
    // Shorts-un öz həddinə (3 dəqiqə) qədər. Content ID iddiası xəbərdarlıq deyil — video bloklanır; bloklanan jurnala yazılır (hesabDurum).
    sahibMaxS: Math.max(1, Math.min(num(env.YOUTUBE_SAHIB_MAX_S, 180), 180)),
    // Əl ilə sonradan göndərmə (video-yeniden.yml, YOUTUBE_EL=1; koordinator, 2026-12-01 — sahib: «bütün hesablarda»): operatorun seçdiyi
    // hazır video — yaş, növün ötürülməsi (atla), növbə ritmi və ara gözlənmir, Shorts 3 dəqiqəyədək; kanalın 24 saatlıq həddi, gündəlik
    // hədd, təkrar, siqnal dayanması, saytın qaydası və yad video yoxlaması qalır.
    el: env.YOUTUBE_EL === "1",
    // «Sonra göndər» (video-sonra.cjs; YOUTUBE_SONRA=1 — video-yeniden sonra rejimi): əl ilə göndərmə kimi (yaş, atla), amma növbə ritmi
    // və ara GÖZLƏNİR; tutulubsa element yenidən planlanır.
    sonra: env.YOUTUBE_SONRA === "1",
    category: /^\d{1,3}$/.test(env.YOUTUBE_CATEGORY || "") ? env.YOUTUBE_CATEGORY : "25",   // 25 = News & Politics
    notify: env.YOUTUBE_NOTIFY !== "0",
    atla: new Set(String(env.YOUTUBE_ATLA ?? "").trim() === "" ? ATLA.split(",").filter(k => env.GUNLUK_PLAN !== "1" || k !== "maraqli") : String(env.YOUTUBE_ATLA).split(/[\s,]+/).filter(x => x && x !== "-")),
    serh: env.YOUTUBE_SERH !== "0",
    retryMs: num(env.YOUTUBE_RETRY_MS, 3000),
  };
}

// MP4 qutuları: müddət (moov/mvhd) və video izinin ölçüsü (trak/tkhd, mdia/hdlr = vide). ffprobe lazım deyil.
function boxes(buf, start, end, cb) {
  let i = start;
  while (i + 8 <= end) {
    let size = buf.readUInt32BE(i), hdr = 8;
    const type = buf.toString("latin1", i + 4, i + 8);
    if (size === 1) { if (i + 16 > end) return; size = Number(buf.readBigUInt64BE(i + 8)); hdr = 16; }
    else if (size === 0) size = end - i;
    if (size < hdr || i + size > end) return;
    cb(type, i + hdr, i + size);
    i += size;
  }
}
function mp4Info(buf) {
  const out = { duration: 0, width: 0, height: 0 };
  if (!Buffer.isBuffer(buf) || buf.length < 16) return out;
  try {
    boxes(buf, 0, buf.length, (t, a, b) => {
      if (t !== "moov") return;
      boxes(buf, a, b, (t2, a2, b2) => {
        if (t2 === "mvhd" && b2 - a2 >= 32) {
          const v1 = buf[a2] === 1, ts = buf.readUInt32BE(a2 + (v1 ? 20 : 12)), d = v1 ? Number(buf.readBigUInt64BE(a2 + 24)) : buf.readUInt32BE(a2 + 16);
          if (ts) out.duration = Math.round(d / ts * 1000) / 1000;
        }
        if (t2 !== "trak") return;
        let w = 0, h = 0, turned = false, vide = false;
        boxes(buf, a2, b2, (t3, a3, b3) => {
          if (t3 === "tkhd" && b3 - a3 >= 84) {
            const v1 = buf[a3] === 1, m = a3 + (v1 ? 52 : 40), at = a3 + (v1 ? 88 : 76);
            if (at + 8 <= b3) { w = buf.readUInt32BE(at) / 65536; h = buf.readUInt32BE(at + 4) / 65536; }
            turned = buf.readInt32BE(m) === 0 && buf.readInt32BE(m + 4) !== 0;   // 90° fırladılıb: en və hündürlük yer dəyişir
          }
          if (t3 === "mdia") boxes(buf, a3, b3, (t4, a4) => { if (t4 === "hdlr" && buf.toString("latin1", a4 + 8, a4 + 12) === "vide") vide = true; });
        });
        if (vide && w && h && !out.width) { out.width = Math.round(turned ? h : w); out.height = Math.round(turned ? w : h); }
      });
    });
  } catch {}
  return out;
}

// Shorts həddi: sahibin videosu (video.json sahib — yalnız sahibin elementi, bütöv klip yox) və əl ilə göndərmə — sahibMaxS (180 s);
// qalan bütün növlər (X, dünya, kanal, hesab, bütöv klip) — maxS (60 s, Content ID).
// Hesab videosu (kind «hesab») sahibin siyahısındakı hesabdan olsa da (video.json sahib: 1) yad məzmundur — 60 s (koordinator, 2026-12-06).
// sahib işarəsi sırada qalır (pilleOf, durKeyOf): sahibin hesabları əvvəlki yerindədir, yalnız uzunluq həddi dəyişir.
const shortsOpt = (m, opt) => ((m?.sahib && m?.kind !== "hesab") || opt.el ? { ...opt, maxS: opt.sahibMaxS } : opt);
// Shorts şərti: şaquli və ya kvadrat, ən çox maxS saniyə. Boş sətir = olar.
function shortsReason(info, opt) {
  if (!info.width || !info.height) return "videonun ölçüsü oxunmadı (mp4 deyil və ya moov yoxdur)";
  if (info.width > info.height) return `şaquli deyil (${info.width}×${info.height}) — Shorts 9:16 və ya kvadrat olur`;
  if (!(info.duration > 0)) return "videonun müddəti oxunmadı";
  if (info.duration > opt.maxS) return `${info.duration.toFixed(1)} s — ${opt.maxS} saniyədən uzundur (1 dəqiqədən uzun Shorts müəllif hüququ iddiasında bloklanır)`;
  return "";
}

// Yalnız öz videolarımız: boş sətir = olar, mətn = niyə olmaz.
function foreignReason(meta, buf, reels = new Set()) {
  if (meta?.own !== true) return "own: true yoxdur — yalnız öz hazırladığımız videolar gedir";
  const urls = [meta.video, meta.videoUrl, meta.src, ...(Array.isArray(meta.clips) ? meta.clips : [])].filter(Boolean).map(String);
  if (urls.some(u => FOREIGN_VIDEO.test(hostOf(u)) || !/^https:\/\/(www\.)?8ulduz\.az\//.test(u))) return "başqa saytın videosudur";
  // X videosu — «Çox baxılan» (kind: "x"; sahib, 2026-11-26: «X qoş… həm sayt həm də sos şəbəkələrdə "çox baxılan" videolar», YouTube və
  // TikTok üçün: «Bəli, hamısına»): montaj, səs və mətn bizimdir (own və fayldakı «8ulduz.az» nişanı aşağıda yoxlanır), görüntünün
  // mənbəyi X-dir. X-in xam videosu (data/reels.json-dakı nömrə və ya ünvan) əvvəlki kimi qəbul edilmir.
  // Kanal videosu (kind: "kanal", 2026-11-30): mənbə siyahıdakı saytın öz Telegram/Instagram paylaşımıdır, montaj bizimdir — hesab kimi.
  if (!["x", "hesab", "kanal", "kino"].includes(meta.kind) && [meta.sourceUrl, ...(Array.isArray(meta.items) ? meta.items : []).map(x => x?.sourceUrl)].some(u => FOREIGN_VIDEO.test(hostOf(u)))) return "xəbər video/sosial şəbəkədəndir";
  if (reels.has(String(meta.id)) || urls.some(u => reels.has(u))) return "X videosudur (data/reels.json)";
  if (!Buffer.isBuffer(buf) || buf.length < 12 || buf.subarray(4, 8).toString("latin1") !== "ftyp") return "mp4 deyil";
  const head = buf.subarray(0, 2e6), tail = buf.subarray(Math.max(0, buf.length - 2e6));
  if (!head.includes(MARK) && !tail.includes(MARK)) return "faylda «8ulduz.az» nişanı yoxdur (ffmpeg -metadata comment=8ulduz.az)";
  return "";
}
// Qırmızı xətt 2: videonun aid olduğu hər xəbər saytın qaydasından keçir. Xəbəri olmayan öz video (hava, valyuta, sınaq) qaydaya düşmür.
// Saytın qaydası: dünya və X videosu (kind) xarici mənbə qaydası ilə (topics.cjs xariciPozur), qalanı lentin qaydası ilə. Kanal videosu
// (sourceUrl Telegram/Instagram postudur) lentin qaydası ilə ötürülür (video-xeber.cjs storyFields).
const policyOf = app => a => (a?.kind === "dunya" || a?.kind === "x" || a?.kind === "hesab" || a?.kind === "kino" ? app.xariciPozur(a) : app.policyViolation(a));
function policyReason(meta, policy) {
  const stories = [...(meta.source || meta.sourceUrl ? [meta] : []), ...(Array.isArray(meta.items) ? meta.items : [])];
  for (const s of stories) {
    // kind: dünya və X videosunun mənbəsi lentin siyahısında deyil — policyOf xarici mənbə qaydasını (xariciPozur) seçsin. Əvvəl kind
    // ötürülmürdü: hər dünya/X videosu «mənbə qaydası» ilə rədd olunurdu (2026-11-29 auditi; tiktok.cjs eyni).
    // Kanal videosu: qayda saytın öz ünvanı ilə yoxlanır (sayt — azSources-dakı domen; seçimdə video-kanal.cjs eyni sətri yoxlayır).
    // Əvvəl Telegram ünvanı ilə yoxlanırdı və hər kanal videosu «mənbə qaydası (Qafqazinfo)» ilə düşürdü (30.11-də 7 video). sayt
    // yoxdursa köhnə kimi postun ünvanı — qayda yumşalmır.
    const kanalSayt = s === meta && meta.kind === "kanal" && /^https:\/\/[^/\s]+\/?$/.test(String(meta.sayt || "")) ? meta.sayt : "";
    const a = { title: s?.title ?? meta.title, summary: s?.summary ?? (s === meta ? meta.summary : ""), source: s?.source, sourceUrl: kanalSayt || s?.sourceUrl,
      category: s?.category ?? meta.category, lang: s?.lang ?? meta.lang, kind: meta.kind };
    if (policy(a)) return `mənbə qaydası (${clean(a.source) || hostOf(a.sourceUrl) || "?"})`;
  }
  return "";
}

const kindOf = m => (KINDS.has(m?.kind) ? m.kind : m?.sinaq ? "sinaq" : /^icmal-/.test(String(m?.id || "")) ? "icmal" : "xeber");
// Seçim üçün növ: adi xəbərdə bölmə (dünya bölməsi → «dunya»), qalanında kindOf.
const novOf = m => { const k = kindOf(m); return k === "xeber" ? (m.category === "dunya" ? "dunya" : clean(m.category) || "xeber") : k; };
// --- YouTube-un siqnalı gələndə avtomatik dayanma (sahib 2026-11-29 hesab üçün; 2026-11-30-dan başqasının görüntüsü olan hər növ) ---
// Data API-dən oxunan siqnallar (youtube.readonly bəs edir; iş 46256207823): videos.list status.uploadStatus (rejected, failed, deleted),
// status.rejectionReason / failureReason, contentDetails.regionRestriction (ölkələrdə bloklanıb), cavabda olmayan ID silinmə təsdiqi deyil.
// Görünməyənlər: strike (kanalın müəllif hüququ xəbərdarlığı) və Content ID iddiası (claim) — Data API vermir, yalnız YouTube Studio.
// Nə dayanır (durKey): hesab, x, dunya — bütün növ; kanal videosu və xəbər — yalnız həmin mənbə («kanal:Qafqazinfo», «menbe:APA»).
// Öz görüntümüz (hava, sınaq, icmal, valyuta) yoxlanmır. Dayanmalar state.dur-dadır (köhnə state.hesabDur oxunub ora köçür); yenidən
// açmaq yalnız sahibin qərarı ilə: Variables YOUTUBE_ACIQ (və ya köhnə HESAB_YOUTUBE_ACIQ) = dayanmanın nömrəsi (t), vergüllə bir neçəsi.
const HESAB_YOXLA_MIN = 10;   // yükləmədən bu qədər sonra (emal bitsin) yoxlanır
const DUR_GUN = 7;            // son 7 günün videoları hər dövrədə yoxlanır (iddia günlər sonra da gələ bilər; 50 video = 1 kvota vahidi)
const DUR_NOV = new Set(["hesab", "x", "dunya", "kino"]);   // kino (video-kino.cjs): siqnal gələndə bütün kino dayanır
function durKey(k, src) {
  if (DUR_NOV.has(k)) return k;
  const s = clean(src).replace(/\s*\((Telegram|Instagram|X)\)$/i, "").slice(0, 60);
  return s && (k === "kanal" || k === "xeber") ? `${k === "kanal" ? "kanal" : "menbe"}:${s}` : "";
}
// Sahibin seçimi öz açarındadır («sahib»): onun bloku X/dünya videolarını dayandırmır.
const durKeyOf = m => (m?.sahib ? "sahib" : durKey(novOf(m) === "dunya" ? "dunya" : kindOf(m), m?.source));
function hesabSiqnali(v) {
  if (!v) return "";
  const st = v.status || {}, up = String(st.uploadStatus || "");
  if (/^(rejected|failed|deleted)$/.test(up)) return `yükləmə «${up}»${st.rejectionReason ? ` — səbəb ${st.rejectionReason}` : st.failureReason ? ` — səbəb ${st.failureReason}` : ""}`;
  const blok = v.contentDetails?.regionRestriction?.blocked;
  if (Array.isArray(blok) && blok.length) return `${blok.length} ölkədə bloklanıb (${blok.slice(0, 5).join(", ")}${blok.length > 5 ? "…" : ""})`;
  return "";
}
function hesabAc(state, env = process.env, now = Date.now(), log = () => {}) {
  if (state.hesabDur) { (state.dur ||= {}).hesab ||= state.hesabDur; delete state.hesabDur; }   // köhnə yazı
  const aciq = new Set(`${env.YOUTUBE_ACIQ || ""},${env.HESAB_YOUTUBE_ACIQ || ""}`.split(/[\s,]+/).filter(Boolean));
  for (const [k, d] of Object.entries(state.dur || {})) {
    if (!aciq.has(String(d?.t))) continue;
    log(`youtube: «${k}» yenidən açıldı (sahib, YOUTUBE_ACIQ=${d.t}; əvvəlki səbəb: ${d.sebeb})`);
    (state.hesabYoxlandi ||= {})[d.v] = Math.floor(now / 1000);   // həmin video bir də dayandırmasın
    delete state.dur[k];
  }
  if (state.dur && !Object.keys(state.dur).length) delete state.dur;
  return state.dur || null;
}
// Keçmiş versiyanın qeyri-müəyyən hökmünü yalnız sahibin seçdiyi bərpa əmri ilə aç.
// Həqiqi rədd, silinmə və ya məhdudiyyət olduqda dayandırma qüvvədə qalır.
async function berpa({ state, access, f, log = console.log }) {
  const rows = Object.entries(state.dur || {}).filter(([,d]) =>
    d?.sebeb === "video YouTube-da tapılmadı (silinib)" && /^[\w-]{11}$/.test(d.v));
  if (!rows.length) { log("youtube: bərpa üçün köhnə qeyd yoxdur"); return; }
  log("youtube: yoxlanılan köhnə dayanma sayı " + rows.length);
  for (let i=0; i<rows.length; i+=50) {
    const part = rows.slice(i,i+50);
    const r = await get(f,access,"videos",{part:"status,contentDetails",id:part.map(([,d])=>d.v).join(",")});
    if (!r.ok || !Array.isArray(r.data.items)) throw Error("YouTube statusu alınmadı, bərpa edilmədi");
    const by = new Map(r.data.items.map(v=>[v.id,v]));
    for (const [key,d] of part) {
      const v = by.get(d.v), why = hesabSiqnali(v);
      if (why || (v && v.status?.uploadStatus !== "processed")) {
        if (why) d.sebeb = why;
        log("youtube: bağlı qalır — " + key + " / " + (why || "emal təsdiqlənmədi"));
        continue;
      }
      delete state.dur[key];
      if (state.hesabYoxlandi) delete state.hesabYoxlandi[d.v];
      log("youtube: bərpa edildi — " + key + " / " + (v ? "emal olunub" : "ID cavabda yoxdur") + ", əvvəlki video təkrarlanmır");
    }
  }
}
async function hesabDurum({ state, access, f, now = Date.now(), log = () => {}, env = process.env }) {
  const sec = Math.floor(now / 1000);
  hesabAc(state, env, now, log);
  const keyOf = x => (x?.sh ? "sahib" : durKey(x?.k || "", x?.s || ""));
  const ids = Object.values(state.posted || {}).filter(x => keyOf(x) && !state.dur?.[keyOf(x)] && /^[\w-]{11}$/.test(String(x.v || "")) && !x.d
    && sec - (x.t || 0) >= HESAB_YOXLA_MIN * 60 && sec - (x.t || 0) < DUR_GUN * 86400 && !state.hesabYoxlandi?.[x.v]).map(x => [x.v, keyOf(x)]);
  for (let i = 0; i < ids.length; i += 50) {
    const part = ids.slice(i, i + 50);
    const r = await get(f, access, "videos", { part: "status,contentDetails", id: part.map(p => p[0]).join(",") });
    if (!r.ok) { log(`youtube: videoların statusu oxunmadı (${r.reason})`); return state.dur || null; }
    if (!Array.isArray(r.data.items)) { log("youtube: status siyahısı boş və ya zədəlidir"); continue; }
    const by = new Map(r.data.items.map(v => [v.id, v]));
    const missing = part.filter(([id]) => !by.has(id));
    if (missing.length) log("youtube: " + missing.length + " video cavabda yoxdur, növbəti status sorğusunda yenidən yoxlanacaq");
    for (const [id, key] of part) {
      const why = hesabSiqnali(by.get(id));
      if (!why || state.dur?.[key]) continue;
      // Sahibin uzun videosunun bloku (Content ID): dayanma yox, jurnala — koordinator sahibə bildirir. Rədd/silinmə isə dayandırır.
      if (key === "sahib" && /bloklanıb/.test(why)) { (state.hesabYoxlandi ||= {})[id] = sec; log(`::warning::youtube: sahibin videosu BLOKLANIB — https://youtu.be/${id}: ${why} (dayanma yoxdur; sahibə bildirilməlidir)`); continue; }
      (state.dur ||= {})[key] = { t: sec, v: id, sebeb: why };
      (state.hesabYoxlandi ||= {})[id] = sec;
      log(`::error::youtube: «${key}» DAYANDIRILDI — https://youtu.be/${id}: ${why}. Yenidən açmaq sahibin qərarıdır: Variables YOUTUBE_ACIQ=${sec}`);
    }
  }
  return state.dur || null;
}
function hesabReason(m, env, dur) {
  if (kindOf(m) === "hesab" && env.HESAB_YOUTUBE === "0") return "hesab videosu YouTube-da söndürülüb (HESAB_YOUTUBE=0)";
  const key = durKeyOf(m), d = key && dur?.[key];
  return d ? `«${key}» YouTube-da dayandırılıb (${d.sebeb}; açmaq: YOUTUBE_ACIQ=${d.t})` : "";
}
const atlaReason = (m, opt) => (m?.sinaq || !opt.atla.has(novOf(m)) ? "" : `«${novOf(m)}» növü YouTube-a getmir (zəif baxış; Variables YOUTUBE_ATLA ilə açılır)`);
// Təsvirdəki keçid: saytın səhifəsi. Xəbər → paylaşma səhifəsi (https://www.8ulduz.az/<nömrə>?h=<saat>, social.cjs ilə eyni),
// icmal → icmal səhifəsi, qalanı → video modulunun verdiyi url və ya ana səhifə. Başqa saytın keçidi təsvirə düşmür.
function linkOf(m) {
  for (const u of [m.url, m.link]) if (SITE_URL.test(String(u || ""))) return String(u);
  const id = clean(m.id), ic = /^icmal-(\d{4}-\d\d-\d\d-(?:seher|axsam))$/.exec(id);
  if (ic) return `${HOME}icmal/${ic[1]}/`;
  if (kindOf(m) === "xeber" && /^[0-9a-f]{16}$/.test(id)) { const h = hourOf(m.publishedAt); return `https://www.8ulduz.az/${id}${h ? `?h=${h}` : ""}`; }
  return HOME;
}
const titleOf = m => cut(noAngle(clean(m.title)), TITLE_MAX);
function hashtagsOf(m) {
  const own = (Array.isArray(m.hashtags) ? m.hashtags : []).map(t => "#" + String(t).replace(/^#+/, "").replace(/[^\p{L}\p{N}_]/gu, "")).filter(t => t.length > 1).slice(0, 3);
  return [...new Set([...own, ...videonunDili(m).youtube.hashtaglar])].join(" ");
}
const abuneLine = m => { const D = videonunDili(m); return fmt(D.youtube.abune, { ved: (D.abune[kindOf(m)] || D.abune.xeber).ved, kanal: D.youtube.kanal }); };
function descriptionOf(m, link = linkOf(m)) {
  // Xülasə; yoxdursa videodakı izahın (text) əvvəli.
  const D = videonunDili(m), Yt = D.youtube;
  const k = kindOf(m), title = clean(m.title), pick = [m.summary, m.text].map(clean).find(x => x && x !== title) || "";
  const sum = pick ? cut(pick, pick === clean(m.summary) ? 1500 : 600) : "";
  const items = (Array.isArray(m.items) ? m.items : []).filter(x => clean(x?.title)).slice(0, 10);
  const list = k === "icmal" && items.length ? items.map((x, i) => `${i + 1}. ${cut(x.title, 140)}`).join("\n") : "";
  const src = k === "icmal" ? [] : [...new Set([m.source, ...items.map(x => x.source)].map(clean).filter(Boolean))].slice(0, 5);
  // Keçid ilk sətirdədir (sahib, 2026-11-29): YouTube təsvirin yalnız başını göstərir, qalanı «daha çox» altındadır.
  const head = fmt(Yt.etrafli, { link });
  // «Mənbə: …» sətri yalnız VIDEO_MENBE=1 olanda (sahib, 2026-11-29: «heç harda saxlama»); mənbə qaydası süzgəci (policyReason) dəyişmir.
  const tail = [abuneLine(m), src.length && process.env.VIDEO_MENBE === "1" ? fmt(Yt.menbe, { adlar: src.join(", ") }) : "", Yt.tagline, hashtagsOf(m)].filter(Boolean).join("\n\n");
  const body = [sum, list].filter(Boolean).join("\n\n");
  const room = DESC_MAX - Buffer.byteLength(noAngle(`${head}\n\n${tail}`)) - 4;
  return noAngle([head, body ? cutBytes(body, room) : "", tail].filter(Boolean).join("\n\n"));
}
// Teqlər: YouTube-un sayma qaydası ilə cəmi ≤ 500 (vergül 1, boşluqlu teq +2 dırnaq).
function tagsOf(m) {
  const Yt = videonunDili(m).youtube;
  const raw = [...Yt.etiketler, ...(Yt.nov_etiketleri[kindOf(m)] || []), Yt.bolme_etiketleri[m.category],
    ...(Array.isArray(m.hashtags) ? m.hashtags : []).map(t => String(t).replace(/^#+/, "").replace(/_/g, " "))];
  const out = [], seen = new Set();
  let total = 0;
  for (let t of raw) {
    t = clean(String(t ?? "").replace(/[<>,"]/g, " ")).slice(0, TAG_MAX).trim();
    const key = t.toLocaleLowerCase("az");
    if (!t || seen.has(key)) continue;
    const cost = t.length + (/\s/.test(t) ? 2 : 0) + (out.length ? 1 : 0);
    if (total + cost > TAGS_MAX) continue;
    seen.add(key); out.push(t); total += cost;
  }
  return out;
}
function resourceOf(m, opt) {
  return {
    snippet: { title: titleOf(m), description: descriptionOf(m), tags: tagsOf(m), categoryId: opt.category, defaultLanguage: /^[a-z]{2}$/.test(m.lang || "") ? m.lang : videonunDili(m).kod },
    // Səs SARA modelidir, amma real adamı və ya hadisəni təqlid etmir: «realistic altered or synthetic» sayılmır, aigc: true verilərsə bildirilir.
    status: { privacyStatus: m.sinaq ? "private" : opt.privacy, selfDeclaredMadeForKids: false, embeddable: true, license: "youtube", publicStatsViewable: true,
      containsSyntheticMedia: m.aigc === true },
  };
}

const readVideos = (dir, say) => require("./video-paket.cjs").readVideos(dir, say, "youtube");

function prune(state, now) {
  const sec = Math.floor(now / 1000);
  state.posted = Object.fromEntries(Object.entries(state.posted || {}).filter(([, v]) => v && sec - (v.t || 0) < KEEP_S));
}
// Kanalda tapılan təkrar (d: 1) yükləmə deyil, gündəlik həddə sayılmır. Gündəlik hava videosu da sayılmır (sahib, 2026-11-23: o,
// xəbər videosunun 8-lik həddinə düşmür): yoxsa 8 xəbər + hava 9 edir və axşamın son xəbəri YouTube-a getmir (2026-11-23, 21:48).
// Növ (k) yükləmə qeydindədir; köhnə qeydlərdə yoxdur, onlarda hava videosu adından tanınır («hava-<gün>»).
const isHava = (k, v) => (v.k ? v.k === "hava" : /^hava-/.test(k));
const uploadsSince = (state, sec) => Object.entries(state.posted || {}).filter(([k, v]) => !/^[th]:/.test(k) && v.v && !v.d && !isHava(k, v) && sec - v.t < 86400).length;

// Kanalın öz 24 saatlıq yükləmə həddi (uploadLimitExceeded 24 və 26.11, ~10–11 video; Data API-nin 100-lük kvotasından ayrıdır).
// Hədd öyrənilir (state.hedd: həddə dəyəndə 24 saatdakı yükləmə sayı), 3 gün dəyməsə bir artırılır (kanal böyüdükcə və ya təsdiqlə
// qalxa bilər), Variables YOUTUBE_KANAL_HEDD əl ilə verir. Burada hava videosu da sayılır: YouTube hər yükləməni sayır.
// Pillələr (koordinator, 2026-11-30: «limitin içində ən çox baxılanlar önə — qaynar → Azərbaycan → dünya/X/hesab»):
//   0 — qaynar hadisə (və sınaq, icmal): ara gözləmir, yalnız hədd;
//   1 — Azərbaycan (xəbər, hava, kanal): 1 yer qaynara saxlanır, ritm gözlənir — aktiv 16 saat həddə bölünür (10 → 96 dəq): hədd səhər
//       dolub axşam xəbərləri qalmasın (əvvəl hədd dolanda 24 saat fasilə olurdu);
//   2 — dünya/X/hesab: daha 2 yer Azərbaycana saxlanır, ritmin 1,5 qatı gözlənir — Azərbaycan videosu gəlməyəndə boş qalan yeri tutur.
// Sahibin videosu üçün də 1 yer (sahib, 2026-12-03: «FB və YT-də sahib → AZ → qalanı»; koordinator, 2026-12-06, «E» — sahibin növbəsi
// gündə 20 video ilə dolacaq, hədd dolanda onun videosu getmirdi): qaynar həddə qədər, sahib hədd − 1-ə qədər, Azərbaycan hədd − 2-yə
// qədər, dünya/X/hesab hədd − 4-ə qədər (hədd 10: 10, 9, 8, 6). Ölçü (05.12 13:00 – 06.12 13:00 UTC, iş 47656856237): 9 yükləmə, hədd
// 10; dünya/X 8 dəfə «qalan yer saxlanır» ilə ötürüldü.
const KANAL_HEDD = 10, AKTIV_DEQ = 16 * 60;
const YAS_NOV = new Set(["xeber", "icmal", "hava", "valyuta", "bazar", "maraqli"]);
// Sahibin seçimi (video.json sahib: 1; sahib, 2026-12-01: «Növbə ilə bütün hesablarda paylaşılar») — Azərbaycan pilləsində (1).
// Saxlanan yer (ytEhtiyat): pillə 0 — 0, sahib — 1 (qaynar), pillə 1 — 2 (qaynar, sahib), pillə 2 — 4 (qaynar, sahib, 2 Azərbaycan).
const ytEhtiyat = v => (v.pille === 0 ? 0 : v.m?.sahib ? 1 : v.pille === 1 ? 2 : 4);
const pilleOf = m => (m?.sinaq || m?.qaynar || m?.tecili || m?.xeberSon || kindOf(m) === "icmal" ? 0 : m?.sahib ? 1 : ["dunya", "x", "hesab"].includes(novOf(m)) ? 2 : 1);
const kanalYuklemeleri = (state, sec) => Object.entries(state.posted || {}).filter(([k, v]) => !/^[th]:/.test(k) && v?.v && !v.d && sec - v.t < 86400).map(([, v]) => v.t).sort((a, b) => a - b);
function kanalHeddi(state, sec, env = {}) {
  const e = num(env.YOUTUBE_KANAL_HEDD, 0);
  if (env.GUNLUK_PLAN === "1") {
    const max = require("./gunluk-plan.cjs").plan.youtube.max;
    // YouTube-un son məhdudiyyətini 24 saat nəzərə al. Köhnə 10-luq hədd yeni planı daimi saxlamasın.
    return state.hedd > 0 && sec - state.heddT < 86400 ? Math.min(max,state.hedd) : max;
  }
  if (e > 0) return Math.min(e, 50);
  return state.hedd ? state.hedd + (sec - (state.heddT || 0) > 3 * 86400 ? 1 : 0) : KANAL_HEDD;
}
// novbeReason-un gözləməsi (dəqiqə): ritmdirsə ritmin boşalmasına qalan vaxt, həddirsə 60 (bir saatdan sonra yenə baxılır).
function planGozle(state,sec,env) {
  const b = require("./gunluk-plan.cjs").bolgu("youtube", state, sec*1000);
  return 480 + Math.floor(b.n * AKTIV_DEQ / Math.min(b.p.max,kanalHeddi(state,sec,env))) - b.deq;
}
function novbeGozle(v, state, sec, env = {}) {
  if (env.GUNLUK_PLAN === "1") {
    const ts = kanalYuklemeleri(state,sec), n = ts.length - kanalHeddi(state,sec,env);
    if (n >= 0) return Math.max(1, Math.ceil((ts[n]+86400-sec)/60));
    return Math.max(1, planGozle(state,sec,env));
  }
  const hedd = kanalHeddi(state, sec, env), ritm = Math.round(AKTIV_DEQ / hedd), ara = v.pille === 1 ? ritm : Math.round(ritm * 1.5), lastAgo = Math.round((sec - (state.last || 0)) / 60);
  return lastAgo < ara && kanalYuklemeleri(state, sec).length < hedd - ytEhtiyat(v) ? ara - lastAgo : 60;
}
function novbeReason(v, state, sec, env = {}) {
  const hedd = kanalHeddi(state, sec, env), n = kanalYuklemeleri(state, sec).length;
  // Yeni plan məzmun payını özü tənzimləyir. Köhnə sabit ehtiyat və 96/144 dəqiqəlik ikinci fasilə tətbiq olunmur.
  if (env.GUNLUK_PLAN === "1") {
    if (n >= hedd) return "kanalın 24 saatlıq həddi (" + n + "/" + hedd + ")";
    if (v.prio || v.pille === 0 || require("./gunluk-plan.cjs").nov(v.m || {}) === "sahib") return "";
    const deq = planGozle(state,sec,env);
    return deq > 0 ? "gündəlik plan üzrə növbəti yerə " + deq + " dəq qalıb" : "";
  }
  if (v.prio) return "";
  if (v.pille === 0) return n >= hedd ? `kanalın 24 saatlıq həddi (${n}/${hedd})` : "";
  const ritm = Math.round(AKTIV_DEQ / hedd), ara = v.pille === 1 ? ritm : Math.round(ritm * 1.5), lastAgo = Math.round((sec - (state.last || 0)) / 60);
  if (n >= hedd - ytEhtiyat(v)) return `növbə: kanalın həddi ${hedd}/24 saat, ${n} yükləmə — qalan yer qaynar hadisəyə${v.m?.sahib ? "" : v.pille === 1 ? " və sahibin videosuna" : ", sahibin videosuna və Azərbaycan hadisəsinə"} saxlanır`;
  if (lastAgo < ara) return `növbə (${v.pille === 1 ? "Azərbaycan" : "dünya/X/hesab"}): son video ${lastAgo} dəq əvvəl, ritm ${ara} dəq (kanalın həddi ${hedd}/24 saat)`;
  return "";
}

// Kvota Sakit okean vaxtı ilə gecə yarısı yenilənir (Bakı vaxtı ilə 11:00–12:00): fasilə ondan 1 dəqiqə sonrayadək.
function quotaReset(now) {
  const p = new Intl.DateTimeFormat("en-US", { timeZone: "America/Los_Angeles", hourCycle: "h23", hour: "2-digit", minute: "2-digit", second: "2-digit" }).formatToParts(new Date(now));
  const g = t => Number(p.find(x => x.type === t)?.value || 0);
  return now - (g("hour") * 3600 + g("minute") * 60 + g("second")) * 1000 + 86400e3 + 60e3;
}

const reasonOf = (j, status) => j?.error?.errors?.[0]?.reason || j?.error?.details?.find?.(d => d?.reason)?.reason || j?.error?.status || `http_${status}`;
async function token(f, env) {
  const r = await f(TOKEN_URL, { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: env.YOUTUBE_CLIENT_ID, client_secret: env.YOUTUBE_CLIENT_SECRET, refresh_token: env.YOUTUBE_REFRESH_TOKEN, grant_type: "refresh_token" }).toString(),
    signal: AbortSignal.timeout(20000) }).catch(e => ({ err: e }));
  if (r.err) throw Object.assign(new Error(`token alınmadı: şəbəkə xətası (${clean(r.err?.cause?.code || r.err?.message).slice(0, 60)}) — növbəti dövrədə yenə yoxlanır`), { code: "network" });
  const j = await r.json().catch(() => ({}));
  if (j?.access_token) return { access: String(j.access_token), scope: String(j.scope || "") };
  const code = String(j?.error || `http_${r.status}`);
  const why = code === "invalid_grant" ? "refresh token etibarsızdır: layihə «Testing» rejimindədirsə token 7 gündə köhnəlir, icazə götürülübsə və ya token 6 ay işlənməyibsə də. Yenisini alın: docs/youtube.md «Token köhnələndə»"
    : /^(invalid_client|unauthorized_client)$/.test(code) ? "YOUTUBE_CLIENT_ID və ya YOUTUBE_CLIENT_SECRET yanlışdır, ya da token başqa klientlə alınıb (docs/youtube.md)"
    : "Google cavab vermədi — növbəti dövrədə yenə yoxlanır";
  throw Object.assign(new Error(`token alınmadı (${code}): ${why}`), { code });
}
async function get(f, access, p, q) {
  const r = await f(`${API}${p}?${new URLSearchParams(q)}`, { headers: { authorization: `Bearer ${access}` }, signal: AbortSignal.timeout(20000) }).catch(e => ({ err: e }));
  if (r.err) return { ok: false, reason: "network", data: {} };
  const j = await r.json().catch(() => ({}));
  return { ok: r.status === 200, reason: r.status === 200 ? "ok" : reasonOf(j, r.status), message: clean(j?.error?.message).slice(0, 200), data: j || {} };
}
// Kanal və son 50 yükləmə (2 vahid ümumi kvotadan, yükləmə kvotasına dəymir).
async function channel(f, access, items = true) {
  const c = await get(f, access, "channels", { part: "snippet,contentDetails,statistics", mine: "true" });
  if (!c.ok) return { error: c.reason };
  const ch = c.data.items?.[0];
  if (!ch) return { error: "youtubeSignupRequired" };
  const out = { id: ch.id, title: clean(ch.snippet?.title), videos: num(ch.statistics?.videoCount, 0), uploads: ch.contentDetails?.relatedPlaylists?.uploads, items: [] };
  if (!items || !out.uploads) return out;
  const p = await get(f, access, "playlistItems", { part: "snippet", playlistId: out.uploads, maxResults: "50" });
  if (!p.ok) return { ...out, error: p.reason };
  out.items = (p.data.items || []).map(x => ({ id: x.snippet?.resourceId?.videoId || "", title: String(x.snippet?.title || ""), description: String(x.snippet?.description || ""),
    t: Date.parse(x.snippet?.publishedAt || "") }));
  return out;
}

// Şərh: «8ulduz.az» keçidi ilə qısa mətn (sahib, 2026-11-29). API şərhi pin edə bilmir — pin YouTube Studio-da əl ilə olur.
const commentOf = m => noAngle(fmt(videonunDili(m).youtube.serh || dil("az").youtube.serh, { link: linkOf(m) }));
async function comment(f, access, videoId, text) {
  const r = await f(`${API}commentThreads?part=snippet`, { method: "POST", headers: { authorization: `Bearer ${access}`, "content-type": "application/json; charset=UTF-8" },
    body: JSON.stringify({ snippet: { videoId, topLevelComment: { snippet: { textOriginal: text } } } }), signal: AbortSignal.timeout(20000) }).catch(e => ({ err: e }));
  if (r.err) return { ok: false, reason: "network" };
  const j = await r.json().catch(() => ({}));
  return r.status === 200 ? { ok: true, id: clean(j?.id) } : { ok: false, reason: reasonOf(j, r.status), message: clean(j?.error?.message).slice(0, 200) };
}

// Resumable upload (developers.google.com/youtube/v3/guides/using_resumable_upload_protocol): sessiya → fayl → kəsilsə qalan hissə.
async function startUpload(f, access, resource, size, opt) {
  const q = new URLSearchParams({ uploadType: "resumable", part: "snippet,status", notifySubscribers: opt.notify ? "true" : "false" });
  for (let i = 0; i < 2; i++) {
    if (i) await sleep(opt.retryMs);
    if (VTK.vaxtRedd(opt.xeberSon)) return { reason: "vaxt", message: VTK.vaxtRedd(opt.xeberSon) };
    const r = await f(`${UPLOAD}?${q}`, { method: "POST", headers: { authorization: `Bearer ${access}`, "content-type": "application/json; charset=UTF-8",
      "x-upload-content-length": String(size), "x-upload-content-type": "video/mp4" }, body: JSON.stringify(resource), signal: AbortSignal.timeout(30000) }).catch(e => ({ err: e }));
    if (r.err) { if (i) return { reason: "network", message: clean(r.err?.cause?.code || r.err?.message).slice(0, 80) }; continue; }
    const session = r.status === 200 ? r.headers?.get?.("location") : "";
    if (session) return { session };
    const j = await r.json().catch(() => ({}));
    if (RETRY_HTTP.has(r.status) && !i) continue;
    return { reason: r.status === 200 ? "sessiya_yoxdur" : reasonOf(j, r.status), message: clean(j?.error?.message).slice(0, 200), status: r.status };
  }
  return { reason: "network" };
}
// Bir PUT-un həddi: fayl ≤ ~25 MB, 120 s-də ~1,7 Mbit/s kifayətdir. Əvvəl 300 s idi: 4 cəhd × (300 + 30) s işin 15 dəqiqəlik həddini
// aşırdı, iş öldürülürdü və state yazılmırdı (2026-11-29 auditi). İndi ən pis hal ~10 dəqiqədir.
const PUT_MS = 120000;
async function sendFile(f, session, buf, opt) {
  const size = buf.length;
  let from = 0, last = "", probe = false, uploads = 0;
  // Naməlum nəticədən sonra yalnız serverin təsdiq etdiyi mövqedən davam et.
  for (let i = 0; i < 8; i++) {
    if (!probe && uploads) await sleep(opt.retryMs * 2 ** (uploads - 1));
    if (!probe && VTK.vaxtRedd(opt.xeberSon)) return { reason: "vaxt", message: VTK.vaxtRedd(opt.xeberSon) };
    if (!probe) uploads++;
    const headers = probe ? { "content-range": "bytes */" + size } : { "content-type": "video/mp4" };
    if (!probe && from) headers["content-range"] = "bytes " + from + "-" + (size - 1) + "/" + size;
    const r = await f(session, { method: "PUT", headers, body: probe ? "" : buf.subarray(from),
      redirect: "manual", signal: AbortSignal.timeout(probe ? 30000 : PUT_MS) }).catch(err => ({ err }));
    if (r.status === 200 || r.status === 201) {
      const video = await r.json().catch(() => null);
      if (typeof video?.id === "string" && video.id.trim()) return { ok: true, video };
      last = "video nömrəsi təsdiqlənmədi";
    } else if (r.status === 308 && probe) {
      const range = r.headers?.get?.("range") || "";
      const match = /^bytes=0-(\d+)$/i.exec(range);
      if (range && !match) return { ok: false, reason: "range", message: "Yanlış Range" };
      from = match ? Number(match[1]) + 1 : 0;
      if (from < size) { probe = false; continue; }
      last = "server bütün baytları aldı, nəticə gözlənilir";
    } else if (!r.err && r.status !== 308 && !RETRY_HTTP.has(r.status)) {
      const j = await r.json().catch(() => ({}));
      return { ok: false, reason: r.status === 404 ? "sessiya_köhnəlib" : reasonOf(j, r.status), message: clean(j?.error?.message).slice(0, 200) };
    } else last = r.err ? "şəbəkə xətası" : "HTTP " + r.status;
    if (probe && i < 7) await sleep(opt.retryMs);
    probe = true;
  }
  return { ok: false, reason: "upload", message: last };
}

// Bir dövrə: ən təzə (icmal və sınaq öndə), hələ getməmiş bir video.
async function run({ videos = [], env = process.env, now = Date.now(), fetch: f = globalThis.fetch, state = {}, log = console.log, policy = () => false, reels = new Set(), mask = () => {} }) {
  const opt = options(env), sec = Math.floor(now / 1000), res = { posted: [], failed: [], skipped: [] };
  const secrets = new Set(KEYS.map(k => env[k]).filter(x => x && x.length > 6));
  const hide = s => [...secrets].reduce((m, k) => m.split(k).join("***"), String(s?.message || s));
  const ctx = { log: s => log(hide(s)), mask: t => { if (t && t.length > 6) { secrets.add(t); mask(t); } } };
  if (env.YOUTUBE === "0") { ctx.log("youtube: söndürülüb (Variables YOUTUBE=0)"); return res; }
  const missing = KEYS.filter(k => !env[k]);
  if (missing.length) { ctx.log(`youtube: açar yoxdur (${missing.join(", ")}) — ötürülür. Qurulum: docs/youtube.md`); return res; }
  prune(state, now);
  VSN.temizle(state, now);
  const posted = state.posted;
  hesabAc(state, env, now, ctx.log);
  for (const [k, d] of Object.entries(state.dur || {})) ctx.log(`::warning::youtube: «${k}» dayandırılıb — ${d.sebeb} (https://youtu.be/${d.v}); açmaq: Variables YOUTUBE_ACIQ=${d.t}`);

  // Namizədlər (şəbəkəsiz yoxlama).
  const list = [];
  for (const v of videos) {
    const m = v.meta, id = clean(m.id).slice(0, 80), name = cut(m.title || id, 120);
    if (!id || !clean(m.title)) { res.skipped.push([id, "id/başlıq yoxdur"]); continue; }
    if (!VTK.icaze(m, v.file, env)) { res.skipped.push([id, "sahibin təsdiqi yoxdur"]); ctx.log("youtube: sahibin təsdiqi yoxdur"); continue; }
    const gec = VTK.texnologiya(m) || VTK.vaxtRedd(VTK.xeberSon(m, env));
    if (gec) { res.skipped.push([id, gec]); ctx.log("youtube: " + gec + " — " + name); continue; }
    if (posted[id]) continue;   // eyni video iki dəfə getmir
    // Yaş: videonun hazırlandığı (createdAt) və ya xəbərin öz vaxtı. Kanal, hesab, X və dünya videosunda publishedAt mənbədəki
    // paylaşımın vaxtıdır (hesab videosu 7 günlük paylaşımdan da seçilir) — video bu dövrədə hazırlanıb, yaşa düşmür (2026-11-30:
    // «12 saatdan köhnədir» ilə 4 hesab videosu getməmişdi).
    const at = Date.parse(m.createdAt || "") || (YAS_NOV.has(kindOf(m)) ? Date.parse(m.publishedAt || "") : 0) || now;
    if (!m.sinaq && !opt.el && now - at > opt.maxAgeH * 3600e3) { res.skipped.push([id, "köhnədir"]); ctx.log(`youtube: ötürülür (${opt.maxAgeH} saatdan köhnədir) — ${name}`); continue; }
    let buf;
    try { buf = fs.readFileSync(v.file); } catch { res.skipped.push([id, "fayl oxunmadı"]); continue; }
    const why = foreignReason(m, buf, reels) || policyReason(m, policy) || (opt.el ? "" : atlaReason(m, opt)) || hesabReason(m, env, state.dur) || shortsReason(mp4Info(buf), shortsOpt(m, opt));
    if (why) { res.skipped.push([id, why]); ctx.log(`youtube: ötürülür (${why}) — ${name}`); continue; }
    const h = "h:" + sha(buf), t = titleKey(m.title);
    if (posted[h] || (!m.sinaq && posted[t])) { ctx.log(`youtube: bu video (və ya bu başlıq) artıq yüklənib — ${name}`); continue; }
    list.push({ id, m, buf, at, h, t, name, prio: m.sinaq ? 2 : kindOf(m) === "icmal" ? 1 : 0, pille: opt.el && !opt.sonra ? 0 : pilleOf(m), yer: YERLI.has(novOf(m)) ? 1 : 0 });
  }
  if (!list.length) { ctx.log(`youtube: yüklənəcək yeni video yoxdur${videos.length ? ` (${videos.length} fayl baxıldı)` : ""}`); return res; }
  list.sort((x, y) => y.prio - x.prio || x.pille - y.pille || y.yer - x.yer || y.at - x.at);
  const gunPlan = env.GUNLUK_PLAN === "1" ? require("./gunluk-plan.cjs") : null;
  const bolgu = gunPlan?.bolgu("youtube", state, now);
  const yerSebebi = m => gunPlan.youtubeYer(bolgu, m, kanalHeddi(state,sec,env));
  if (gunPlan) {
    gunPlan.sirala(list, bolgu);
    const i = list.findIndex(v => v.m.sinaq || (!yerSebebi(v.m) && !gunPlan.saxla(bolgu, v.m)));
    if (i > 0) list.unshift(...list.splice(i, 1));
  }
  const v = list[0];
  // «Sonra göndər» (video-sonra.cjs): sahibin elementi (və sonra rejimi) ritm/ara/hədd səbəbindən ötürüləndə növbəyə yazılır,
  // video-yeniden ritmin boşalacağı vaxta planlanır.
  const son = VTK.xeberSon(list[0].m, env);
  const sonra = (sebeb, gozle) => {
    if (son != null) return;
    const { m, id } = list[0];
    const planli = gunPlan && (sebeb === "ara" || sebeb.startsWith("gündəlik plan üzrə")) &&
      gunPlan.tekrarYer(bolgu, state, "youtube", m, now, gozle);
    return VSN.planla(state, { run: VSN.isOf(env), net: "youtube", m: { ...m, id, ...(planli ? { pay: gunPlan.nov(m) } : {}) },
      sebeb, gozle, env, fetch: f, log: ctx.log, now, hamisi: opt.sonra || planli });
  };
  if ((state.pause || 0) > sec) { ctx.log(`youtube: fasilə (${state.why || "YouTube həddi"}), ${Math.ceil((state.pause - sec) / 60)} dəq qalıb`); await sonra("fasilə", Math.ceil((state.pause - sec) / 60)); return res; }
  const day = uploadsSince(state, sec), lastAgo = Math.round((sec - (state.last || 0)) / 60);
  if (gunPlan && !v.m.sinaq) {
    const why = yerSebebi(v.m) || gunPlan.saxla(bolgu, v.m);
    if (why) { ctx.log("youtube: " + why); if (gunPlan.nov(v.m) === "sahib") await sonra(why, Math.max(1, 1440 - bolgu.deq));
      else if (!yerSebebi(v.m) && bolgu.say[gunPlan.nov(v.m)] < bolgu.yer[gunPlan.nov(v.m)] && bolgu.deq >= 480 && bolgu.n < bolgu.p.max) await sonra(why, 60);
      return res;
    }
  }
  if (day >= opt.maxDay) { ctx.log(`youtube: 24 saatda ${day} video yükləndi (hədd ${opt.maxDay}) — növbəti sonra`); await sonra("gündəlik hədd", 60); return res; }
  if ((!gunPlan || gunPlan.nov(v.m) !== "sahib") && !v.prio && v.pille !== 0 && lastAgo < opt.minGapMin) { ctx.log(`youtube: son video ${lastAgo} dəq əvvəl, növbəti ${opt.minGapMin - lastAgo} dəq sonra`); await sonra("ara", opt.minGapMin - lastAgo); return res; }
  // Kanalın öz 24 saatlıq həddi içində sıra: qaynar → Azərbaycan → dünya/X/hesab (növbə və ara — novbeReason).
  const nw = novbeReason(v, state, sec, env);
  if (nw) { res.skipped.push([v.id, nw]); ctx.log(`youtube: ötürülür (${nw}) — ${v.name}`); await sonra(nw, novbeGozle(v, state, sec, env)); return res; }

  let tok;
  try { tok = await token(f, env); ctx.mask(tok.access); }
  catch (e) { ctx.log(`youtube: ${e.message}`); res.failed.push(["token", e.code || "?"]); return res; }
  if (tok.scope && !UPLOAD_SCOPE.test(tok.scope)) { ctx.log("youtube: tokendə youtube.upload icazəsi yoxdur — tokeni yenidən alın (docs/youtube.md «Token»)"); res.failed.push([v.id, "scope"]); return res; }
  // Başqasının görüntüsü olan videolar (hesab, X, dünya, kanal, mənbə videolu xəbər): əvvəl yüklənənlərin YouTube statusu (rədd,
  // silinmə, blok) — siqnal varsa həmin növ/mənbə bir də getmir.
  if (READ_SCOPE.test(tok.scope) && Object.values(posted).some(x => x?.sh || durKey(x?.k || "", x?.s || ""))) {
    const dur = await hesabDurum({ state, access: tok.access, f, now, log: ctx.log, env });
    const why = hesabReason(v.m, env, dur);
    if (why) { res.skipped.push([v.id, why]); return res; }
  }
  const src = clean(v.m.source).slice(0, 60);
  const remember = (vid, dup = false) => { posted[v.id] = { t: sec, ...(gunPlan ? (v.m.sinaq ? { sinaq: true } : { pay: gunPlan.nov(v.m) }) : {}), v: vid || "?", n: v.name, k: novOf(v.m) === "dunya" ? "dunya" : kindOf(v.m), ...(src ? { s: src } : {}), ...(v.m.sahib ? { sh: 1 } : {}), ...(v.pille === 0 && !v.prio ? { q: 1 } : {}), ...(dup ? { d: 1 } : {}) }; posted[v.h] = { t: sec }; if (!v.m.sinaq) posted[v.t] = { t: sec }; };

  // Qalıcı təhlükəsizlik bloku (video-eman.cjs; sahib, 2026-12-09): sonra göndər də daxil heç bir yükləmə — istisna yoxdursa.
  { const eb = VE.blokSebebi(v.m, { env, fayl: v.file || v.mp4 || "" }); if (eb) { remember("", true); ctx.log(`youtube: ötürülür (${eb}) — ${v.name}`); res.skipped.push([v.id, eb]); return res; } }
  // Keş itsə də təkrar olmasın: kanalın son 50 videosunda eyni başlıq və ya eyni keçid varsa yüklənmir.
  if (READ_SCOPE.test(tok.scope)) {
    const ch = await channel(f, tok.access);
    if (ch.error === "youtubeSignupRequired") { ctx.log("youtube: bu Google hesabının YouTube kanalı yoxdur — əvvəl kanal yaradın (docs/youtube.md «Kanal»)"); res.failed.push([v.id, ch.error]); return res; }
    if (ch.error) ctx.log(`youtube: kanalın son videoları oxunmadı (${ch.error}) — yalnız öz siyahımızla yoxlanır`);
    // Keçid yalnız xəbər və icmalda hər videoya xasdır; hava/valyuta/bazar videosunun keçidi hər gün eyni səhifədir (bolme/hava/) —
    // onlarda tarixli başlıq yoxlanır, yoxsa ikinci günün hava videosu dünənkinin təkrarı sayılardı.
    const link = linkOf(v.m), key = v.t, ownLink = link !== HOME && ["xeber", "icmal"].includes(kindOf(v.m));
    const dup = v.m.sinaq ? null : ch.items.find(x => titleKey(x.title) === key || (ownLink && x.description.includes(link)));
    if (dup) { remember(dup.id, true); VSN.bitdi(state, { run: VSN.isOf(env), net: "youtube", now }); ctx.log(`youtube: kanalda artıq var (https://www.youtube.com/shorts/${dup.id}) — ${v.name}`); return res; }
    // Kanalın öz siyahısı, son 24 saat (video-tekrar.cjs platformaTekrar; 2026-12-02 — paralel işlər eyni hava videosunu Facebook-a 4,
    // Instagram-a 8 dəfə göndərdi): eyni günün hava videosu (rəqəmlər fərqli ola bilər) və eyni hadisə. Siyahı oxunmasa yükləmə gedir.
    const tk = v.m.sinaq || env.VIDEO_PLATFORMA_YOXLA === "0" ? "" : VTK.platformaTekrar({ id: v.m.id, title: v.m.title, text: v.m.text || v.m.summary || "", tur: kindOf(v.m) },
      ch.items.map(x => ({ t: x.t, metn: `${x.title}\n${x.description}` })), now, env);
    if (tk) { remember("", true); ctx.log(`youtube: ötürülür (kanalda ${tk.replace(/^platformada /, "")}) — ${v.name}`); res.skipped.push([v.id, tk]); return res; }
  }

  const resource = resourceOf(v.m, opt);
  const stop = r => {
    const why = `${r.reason}${r.message ? `: ${r.message}` : ""}`;
    if (r.reason === "quotaExceeded") { state.pause = Math.floor(quotaReset(now) / 1000); state.why = "gündəlik yükləmə kvotası"; ctx.log("youtube: gündəlik yükləmə kvotası (100) dolub — Sakit okean vaxtı ilə gecə yarısı (Bakı ~11–12:00) yenilənir"); }
    else if (r.reason === "uploadLimitExceeded") {
      // Kanalın öz həddi (24 və 26.11, ~10–11 video): həddi öyrən, fasilə 24 saat yox — 24 saatlıq pəncərədən ən köhnə yükləmə çıxanadək.
      const ts = kanalYuklemeleri(state, sec), n = ts.length;
      state.hedd = Math.max(3, n); state.heddT = sec;
      state.pause = Math.min(sec + 24 * 3600, Math.max(sec + 30 * 60, (ts[0] || sec) + 24 * 3600 + 5 * 60)); state.why = "kanalın yükləmə həddi";
      ctx.log(`youtube: kanalın yükləmə həddi dolub (YouTube-un öz həddi; 24 saatda ${n} yükləmə — hədd ${state.hedd} sayılır) — ${Math.round((state.pause - sec) / 60)} dəq fasilə`);
    }
    else if (r.reason === "youtubeSignupRequired") { state.pause = sec + 6 * 3600; state.why = "kanal yoxdur"; ctx.log("youtube: bu Google hesabının YouTube kanalı yoxdur — docs/youtube.md «Kanal». 6 saat fasilə"); }
    else if (/^(insufficientPermissions|ACCESS_TOKEN_SCOPE_INSUFFICIENT)$/.test(r.reason)) ctx.log("youtube: tokendə youtube.upload icazəsi yoxdur — tokeni yenidən alın (docs/youtube.md «Token»)");
    else if (/^(accessNotConfigured|SERVICE_DISABLED)$/.test(r.reason)) ctx.log("youtube: Google Cloud layihəsində «YouTube Data API v3» yandırılmayıb (docs/youtube.md «Google Cloud»)");
    ctx.log(`youtube: alınmadı (${why}) — ${v.name}`);
    res.failed.push([v.id, r.reason]);
  };
  const uploadOpt = { ...opt, xeberSon: son };
  const init = await startUpload(f, tok.access, resource, v.buf.length, uploadOpt);
  if (!init.session) { stop(init); return res; }
  ctx.mask(init.session);   // sessiya ünvanı yükləmə açarıdır
  const sent = await sendFile(f, init.session, v.buf, uploadOpt);
  if (!sent.ok && ["uploadLimitExceeded", "quotaExceeded"].includes(sent.reason)) { stop(sent); return res; }
  if (!sent.ok) { ctx.log(`youtube: fayl yüklənmədi (${sent.reason}${sent.message ? `: ${sent.message}` : ""}) — ${v.name}`); res.failed.push([v.id, sent.reason]); return res; }
  const vid = clean(sent.video?.id), priv = sent.video?.status?.privacyStatus || resource.status.privacyStatus;
  const status = sent.video.status || {};
  if (["rejected", "failed", "deleted"].includes(status.uploadStatus)) {
    remember(vid, true);   // Rədd olunan videonu avtomatik təkrar göndərmə.
    stop({ reason: status.uploadStatus, message: status.rejectionReason || status.failureReason });
    return res;
  }
  remember(vid);
  state.last = sec;
  VSN.bitdi(state, { run: VSN.isOf(env), net: "youtube", now });
  ctx.log(`youtube: yükləndi — https://www.youtube.com/shorts/${vid || "?"} (${priv}) — ${v.name}`);
  if (priv !== resource.status.privacyStatus) ctx.log(`youtube: DİQQƏT — ${resource.status.privacyStatus} istənmişdi, YouTube ${priv} qoydu (kanalın standart ayarı və ya yoxlama). YouTube Studio-da baxın`);
  res.posted.push([v.id, vid]);
  // Şərh yükləmənin hissəsi deyil: alınmasa video qalır, iş qırmızı olmur, səbəb jurnala yazılır.
  if (vid && !v.m.sinaq && opt.serh) {
    const noScope = " — tokendə youtube.force-ssl icazəsi yoxdur (docs/youtube.md «Şərh»)";
    if (tok.scope && !COMMENT_SCOPE.test(tok.scope)) ctx.log(`youtube: şərh yazılmadı${noScope}`);
    else {
      const c = await comment(f, tok.access, vid, commentOf(v.m));
      if (c.ok) { posted[v.id].c = 1; res.comments = [[vid, c.id]]; ctx.log(`youtube: şərh yazıldı (${c.id || "?"}) — pin YouTube Studio-da əl ilə edilir`); }
      else ctx.log(`youtube: şərh yazılmadı (${c.reason}${c.message ? `: ${c.message}` : ""})${/^(insufficientPermissions|ACCESS_TOKEN_SCOPE_INSUFFICIENT|forbidden)$/.test(c.reason) ? noScope : ""}`);
    }
  }
  return res;
}

// «yoxla»: açarlar işləyirmi, hansı kanala yazılır (yükləmə kvotasına dəymir).
async function check({ berpaState = null, env = process.env, fetch: f = globalThis.fetch, log = console.log, mask = () => {} }) {
  const secrets = new Set(KEYS.map(k => env[k]).filter(x => x && x.length > 6));
  const hide = s => [...secrets].reduce((m, k) => m.split(k).join("***"), String(s?.message || s));
  const missing = KEYS.filter(k => !env[k]);
  if (missing.length) throw new Error(`açar yoxdur: ${missing.join(", ")} — docs/youtube.md «Açarları GitHub-a yazın»`);
  let tok;
  try { tok = await token(f, env); } catch (e) { throw new Error(hide(e)); }
  secrets.add(tok.access); mask(tok.access);
  const scopes = tok.scope.split(/\s+/).filter(Boolean).map(s => s.replace("https://www.googleapis.com/auth/", "")).join(", ");
  log(hide(`youtube: token alındı; icazələr: ${scopes || "?"}`));
  if (tok.scope && !UPLOAD_SCOPE.test(tok.scope)) throw new Error("tokendə youtube.upload icazəsi yoxdur — tokeni yenidən alın (docs/youtube.md «Token»)");
  if (!COMMENT_SCOPE.test(tok.scope)) log("youtube: tokendə youtube.force-ssl yoxdur — videonun altına keçidli şərh yazılmır (docs/youtube.md «Şərh»)");
  if (berpaState && !READ_SCOPE.test(tok.scope)) throw Error("Bərpa üçün YouTube oxu icazəsi yoxdur");
  if (!READ_SCOPE.test(tok.scope)) { log("youtube: kanal adını görmək və təkrarı kanalda yoxlamaq üçün youtube.readonly icazəsi də verin (istəyə bağlı)"); return {}; }
  const ch = await channel(f, tok.access, false);
  if (ch.error === "youtubeSignupRequired") throw new Error("bu Google hesabının YouTube kanalı yoxdur — docs/youtube.md «Kanal»");
  if (ch.error) throw new Error(`kanal oxunmadı (${ch.error})`);
  log(hide(`youtube: kanal — ${ch.title} (https://www.youtube.com/channel/${ch.id}), ${ch.videos} video. Videolar bu kanala yüklənəcək`));
  if (berpaState) await berpa({state:berpaState,access:tok.access,f,log});
  return ch;
}

// «hesabat»: kanalın son N videosunun baxışı növ üzrə (sahib, 2026-11-29: «YouTube-u əsas video mühərriki et» — zəif növləri rəqəmlə
// tapmaq üçün). Növ videonun teqlərindən tanınır (tagsOf: nov_etiketleri, bolme_etiketleri), çünki YouTube-da video.json yoxdur.
// Kvota: playlistItems + videos.list, hər 50 video üçün 2 vahid (yükləmə kvotasına dəymir). youtube.readonly icazəsi lazımdır.
function guessKind(v) {
  const Yt = dil("az").youtube, tags = new Set((v.tags || []).map(t => String(t).toLocaleLowerCase("az")));
  const has = t => tags.has(String(t).toLocaleLowerCase("az"));
  if (/sınaq/i.test(v.title)) return "sinaq";
  for (const k of ["maraqli", "icmal", "bazar", "valyuta", "hava"]) if ((Yt.nov_etiketleri[k] || []).slice(-1).some(has)) return k;
  const cat = Object.entries(Yt.bolme_etiketleri).find(([, t]) => has(t));
  return cat ? `xeber:${cat[0]}` : "xeber:?";
}
const median = a => { const s = [...a].sort((x, y) => x - y), n = s.length; return n ? (n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2) : 0; };
function statsTable(videos) {
  const g = {};
  for (const v of videos) (g[v.kind] = g[v.kind] || []).push(v.views);
  const all = videos.map(v => v.views), med = median(all) || 1;
  const rows = Object.entries(g).map(([k, a]) => ({ k, n: a.length, avg: Math.round(a.reduce((s, x) => s + x, 0) / a.length), med: median(a) }))
    .sort((x, y) => y.med - x.med || y.avg - x.avg);
  return ["| Növ | Video | Orta baxış | Median | Median / ümumi median |", "|---|---:|---:|---:|---:|",
    ...rows.map(r => `| ${r.k} | ${r.n} | ${r.avg} | ${r.med} | ${(r.med / med).toFixed(2)} |`),
    `| **hamısı** | ${all.length} | ${all.length ? Math.round(all.reduce((s, x) => s + x, 0) / all.length) : 0} | ${median(all)} | 1.00 |`].join("\n");
}
async function report({ env = process.env, fetch: f = globalThis.fetch, log = console.log, mask = () => {}, n = 100 }) {
  const tok = await token(f, env); mask(tok.access);
  const ch = await channel(f, tok.access, false);
  if (ch.error) throw new Error(`kanal oxunmadı (${ch.error}) — youtube.readonly icazəsi lazımdır`);
  const ids = [];
  let page = "";
  while (ids.length < n) {
    const p = await get(f, tok.access, "playlistItems", { part: "contentDetails", playlistId: ch.uploads, maxResults: "50", ...(page ? { pageToken: page } : {}) });
    if (!p.ok) throw new Error(`siyahı oxunmadı (${p.reason})`);
    ids.push(...(p.data.items || []).map(x => x.contentDetails?.videoId).filter(Boolean));
    page = p.data.nextPageToken || "";
    if (!page) break;
  }
  const out = [];
  for (let i = 0; i < Math.min(ids.length, n); i += 50) {
    const r = await get(f, tok.access, "videos", { part: "snippet,statistics", id: ids.slice(i, Math.min(i + 50, n)).join(",") });
    if (!r.ok) throw new Error(`videolar oxunmadı (${r.reason})`);
    for (const x of r.data.items || []) out.push({ id: x.id, title: clean(x.snippet?.title), at: x.snippet?.publishedAt, tags: x.snippet?.tags || [],
      views: num(x.statistics?.viewCount, 0), likes: num(x.statistics?.likeCount, 0), comments: num(x.statistics?.commentCount, 0) });
  }
  for (const v of out) v.kind = guessKind(v);
  log(`youtube: ${ch.title} — son ${out.length} video, icazələr: ${tok.scope.replace(/https:\/\/www\.googleapis\.com\/auth\//g, "")}`);
  log(statsTable(out));
  return out;
}

// Sınaq videosu (video modulu qoşulana qədər): 1080×1920, 30 kadr/s, H.264 + AAC, 6 s, yuxarıda «8ulduz.az». Xəbər deyil.
function makeTestVideo(dir, now = Date.now(), spawn = require("child_process").spawnSync) {
  fs.mkdirSync(dir, { recursive: true });
  const fc = spawn("fc-match", ["-f", "%{file}", "DejaVu Sans:bold"], { encoding: "utf8" });
  const font = (fc.status === 0 && String(fc.stdout || "").trim()) || "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf";
  const name = `sinaq-${Math.floor(now / 1000)}`, file = path.join(dir, `${name}.mp4`), txt = path.join(dir, `${name}.txt`);
  const when = new Date(now + 4 * 3600e3).toISOString().slice(0, 16).replace("T", " ");
  fs.writeFileSync(txt, `YouTube sınağı\n${when} (Bakı)`);
  const q = p => `'${String(p).replace(/\\/g, "/").replace(/'/g, "")}'`;
  const vf = [`drawtext=fontfile=${q(font)}:text='8ulduz.az':fontcolor=white:fontsize=110:x=(w-text_w)/2:y=170`,
    `drawtext=fontfile=${q(font)}:textfile=${q(txt)}:fontcolor=white:fontsize=64:line_spacing=28:x=(w-text_w)/2:y=(h-text_h)/2`].join(",");
  const r = spawn("ffmpeg", ["-hide_banner", "-loglevel", "error", "-y",
    "-f", "lavfi", "-i", "color=c=0x0b1f3a:s=1080x1920:r=30:d=6", "-f", "lavfi", "-i", "anullsrc=r=48000:cl=stereo",
    "-vf", vf, "-t", "6", "-shortest", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-r", "30", "-c:a", "aac", "-b:a", "128k",
    "-movflags", "+faststart", "-metadata", "comment=8ulduz.az", "-metadata", "title=8ulduz.az sınaq", file], { encoding: "utf8" });
  try { fs.unlinkSync(txt); } catch {}
  if (r.status !== 0) throw new Error(`ffmpeg alınmadı: ${String(r.stderr || r.error?.message || "").slice(0, 300)}`);
  fs.writeFileSync(path.join(dir, `${name}.json`), JSON.stringify({ id: name, own: true, sinaq: true, kind: "sinaq", title: "8ulduz.az — sınaq videosu",
    summary: "Yükləyicinin sınağı: bu video gizlidir (private), yalnız kanal sahibi görür. YouTube Studio-dan silə bilərsiniz.", createdAt: new Date(now).toISOString(), hashtags: [] }));
  return file;
}

// Bu dövrədə yüklənən videonun YouTube nömrəsi (yoxdursa ""): yalnız düzgün nömrə iş axınının çıxışına yazılır.
const videoIdOf = res => (res?.posted || []).map(p => String(p[1] || "")).find(v => /^[\w-]{6,20}$/.test(v)) || "";

async function main() {
  const { readState, saveState, input } = require("./video-paket.cjs");
  const [cmd, arg] = process.argv.slice(2);
  const stateFile = process.env.YOUTUBE_STATE || ".youtube/state.json";
  const now = Date.now(), lines = [];
  const log = s => { lines.push(s); console.log(s); };
  // Actions jurnalı alınmış tokeni də gizlətsin (sirlər onsuz da gizlədilir).
  const mask = t => { if (process.env.GITHUB_ACTIONS === "true") process.stdout.write(`::add-mask::${t}\n`); };
  const summary = () => { if (process.env.GITHUB_STEP_SUMMARY && lines.length) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `### YouTube\n\n${lines.map(l => `- ${l.replace(/^youtube: /, "")}`).join("\n")}\n`); };
  if (cmd === "sinaq") { log(`youtube: sınaq videosu — ${makeTestVideo(arg || "youtube-in", now)}`); return; }
  if (cmd === "yoxla" || cmd === "berpa") {
    try {
      const berpaState = cmd === "berpa" ? readState(stateFile) : null;
      if (berpaState && !berpaState.posted) throw Error("Yükləmə tarixçəsi bərpa olunmadı");
      if (berpaState) {
        // Sahibin 12.12.2026 tarixində təsdiqlədiyi doqquz köhnə siqnal. Digər qeydlərə toxunma.
        const ids = new Set(["NgdMmZ84qLY","o4u_IOXrCA0","4Fvr_5TGDpA","-nWcEFlhTN8","FHTMceyjRsw","WGFebj5rXXA","TYP1cxGH9Gs","o-FIrXYxREA","UhNO39uo6R0"]);
        if (Object.values(berpaState.dur || {}).some(d => d.sebeb === "video YouTube-da tapılmadı (silinib)" && !ids.has(d.v)))
          throw Error("Siyahıda əlavə köhnə siqnal var, heç nə dəyişmədi");
      }
      await check({ log, mask, berpaState });
      if (berpaState) saveState(stateFile,berpaState);
    } catch (e) { log(`youtube: yoxlama alınmadı — ${e.message}`); process.exitCode = 1; }
    summary();
    return;
  }
  if (cmd === "hesabat") {
    try {
      const out = await report({ log: s => console.log(s), mask, n: Math.max(1, Math.min(num(arg, 100), 500)) });
      fs.writeFileSync("youtube-hesabat.json", JSON.stringify(out, null, 1));
      if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `### YouTube baxışları\n\n${statsTable(out)}\n`);
    } catch (e) { console.log(`youtube: hesabat alınmadı — ${e.message}`); process.exitCode = 1; }
    return;
  }
  if (cmd !== "post") { console.error("istifadə: youtube.cjs post <qovluq> | yoxla | sinaq <qovluq>"); process.exitCode = 2; return; }
  // Qırmızı xətt 2: qayda faylı oxunmasa heç nə yüklənmir (xəta ilə dayanır).
  const { loadApp } = require("./topics.cjs");
  const app = loadApp(path.resolve("."));
  let reels = new Set();
  try { const r = JSON.parse(fs.readFileSync("data/reels.json", "utf8")); reels = new Set((r.items || []).flatMap(x => [String(x.id), String(x.u || "")]).filter(Boolean)); } catch {}
  const state = readState(stateFile);
  const oxu = {};
  let res;
  const videos = input(arg || "youtube-in", oxu, "youtube");
  try { res = await run({ videos, now, state, log, mask, reels, policy: policyOf(app) }); }
  finally { saveState(stateFile, state); summary(); }
  // Yüklənən videonun nömrəsi: sosial-video.yml «veb-video» işi saytın veb nüsxəsini bu adla yazır (veb-video.cjs).
  const vid = videoIdOf(res);
  if (vid && process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT, `video_id=${vid}\n`);
  // Heç nə alınmayıbsa iş qırmızı olsun (sahib görsün); ötürmə və fasilə yaşıl.
  if ((res.failed.length && !res.posted.length) || oxu.dayan) process.exitCode = 1;
}

module.exports = { berpa, ytEhtiyat, VED, policyOf, CHANNEL, ATLA, options, novOf, atlaReason, shortsOpt, commentOf, comment, guessKind, statsTable, report, mp4Info, shortsReason, foreignReason, policyReason, kindOf, linkOf, titleOf, descriptionOf, tagsOf, resourceOf, readVideos,
  quotaReset, token, channel, hesabSiqnali, hesabAc, hesabDurum, hesabReason, durKey, durKeyOf, pilleOf, kanalHeddi, kanalYuklemeleri, novbeReason, startUpload, sendFile, run, check, makeTestVideo, videoIdOf, TITLE_MAX, DESC_MAX, TAGS_MAX };
if (require.main === module) main().catch(e => { console.error(String(e?.message || e).slice(0, 300)); process.exitCode = 1; });
