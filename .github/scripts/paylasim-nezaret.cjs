// Paylaşım nəzarətçisi (koordinator, 2026-12-02; sahib: «Bu fərqli fərqli səhvlər nə vaxt bitəcək?»). Həmin gün üç fərqli qüsur
// hesablara çıxdı: yarım kadr, eyni hadisədən iki video (Sarıyer gəmisi), dörd eyni hava videosu. Kod yoxlanırdı, hesablara çıxan nəticəni
// isə heç kim yoxlamırdı. Bu skript paylaşılandan sonra işləyir və sosial-video-dan asılı deyil: öz son 24 saatlıq video postlarımızı
// platformanın özündən oxuyur (Instagram və Facebook — Graph API, YouTube — uploads siyahısı) və qaydaları yoxlayır. Gemini işlətmir, pulsuzdur.
//
// Qaydalar (həddlər HEDD-dədir, tests/paylasim-nezaret.test.cjs real postlarla bərkidir — 4 hava və 2 gəmi tutulur, son 7 gün təmiz keçir):
//   hava    — Bakı günündə birdən çox hava videosu              → həmin gün yalnız hava bağlanır
//   iz      — eyni hadisə izi (sosial-video hadiseIzi) 3 saatda  → yalnız o iz 24 saat bağlanır
//   basliq  — eyni və ya çox oxşar başlıq 24 saatda             → o başlığın izi 24 saat bağlanır
//   turkiye — Bakı günündə ikidən çox Türkiyə videosu           → həmin gün yalnız Türkiyə bağlanır
//   tezlik  — bir şəbəkədə 60 dəqiqədə beşdən çox video         → 60 dəqiqəlik avtomatik fasilə
//   video   — eyni videonun təkrarı (mənbə sahəsinin 3 kadrının dHash-ı, 25/50/75%) → tam dayanma, yalnız əl ilə açılır (ac=true)
// Bloklar video-dayan budağındakı dayan.json-a yazılır (video-blok.cjs), sosial-video seçimdə və paylaşmadan əvvəl oxuyur. Post silinmir —
// silmək sahibin qərarıdır. Xəbərdarlıq: GitHub issue («[nəzarətçi] …»), SAHIB_TELEGRAM verilibsə Telegram.
// TikTok oxunmur: onun refresh tokeni hər yenilənmədə dəyişir, nəzarətçi yeniləsə yükləyicinin (tiktok.yml) tokeni pozula bilər; TikTok-a
// Instagram-dakı fayl gedir, Instagram yoxlaması onu da əhatə edir.
"use strict";
const cp = require("child_process");
const VB = require("./video-blok.cjs");

const HEDD = {
  pencereS: 24 * 3600,   // oxunan və yoxlanan dövr
  havaGunde: 1,          // Bakı günündə hava videosu
  izS: 3 * 3600,         // eyni hadisə izi bu aralıqda ikinci dəfə — pozuntu
  turkiyeGunde: 2,       // Bakı günündə Türkiyə videosu
  saatda: 5,             // bir şəbəkədə 60 dəqiqədə video
  hashBit: 10,           // iki kadr eynidir: 64 bitin ən çoxu bu qədəri fərqlidir
  hashKadr: 2,           // eyni video: 3 kadrdan ən azı bu qədəri o biri videonun hansısa kadrı ilə eynidir
  basliqJ: 0.8,          // başlıqların söz köklərinin Jaccard oxşarlığı
  basliqMinSoz: 3,       // daha qısa başlıq müqayisə olunmur
  kadrlar: [0.25, 0.5, 0.75],
  // Mənbə görüntüsünün sahəsi (1080×1920): yuxarıdan blokun üst sərhədinə (video-xeber.cjs blok().fadeTop ≈ 1104 → 0.575) qədər.
  // Bizim blok, loqo və sonluq kartı (25/50/75% kadrlarına düşmür) hash-a girmir: eyni şablonlu fərqli xəbərlər «təkrar» sayılmır.
  sahe: { y0: 0.03, y1: 0.54 },
};
const num = (v, d) => (Number.isFinite(Number(v)) && String(v ?? "").trim() !== "" ? Number(v) : d);
const clean = s => String(s ?? "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();

// --- Oxuma ------------------------------------------------------------------------------------------------------------------------
async function json(r) { try { return await r.json(); } catch { return {}; } }
const graphRoot = env => `https://graph.facebook.com/${env.FB_GRAPH_VERSION || "v27.0"}/`;
async function sehifeAcari(env, f) {
  const u = `${graphRoot(env)}${encodeURIComponent(env.FB_PAGE_ID)}?fields=access_token,instagram_business_account&access_token=${encodeURIComponent(env.FB_PAGE_TOKEN)}`;
  const r = await json(await f(u, { signal: AbortSignal.timeout(20000) }));
  return { token: r?.access_token || env.FB_PAGE_TOKEN, ig: env.IG_USER_ID || r?.instagram_business_account?.id || "" };
}
// Səhifələnən Graph siyahısı: ən köhnə element `since`-dən əvvələ düşənə qədər.
async function graphSiyahi(f, url, tarix, since, max = 20) {
  const out = [];
  for (let i = 0, u = url; u && i < max; i++) {
    const j = await json(await f(u, { signal: AbortSignal.timeout(30000) }));
    if (j?.error) throw new Error(`Graph: ${clean(j.error.message).slice(0, 160)}`);
    const d = Array.isArray(j?.data) ? j.data : [];
    out.push(...d);
    if (!d.length || Date.parse(tarix(d[d.length - 1])) / 1000 < since) break;
    u = j?.paging?.next || "";
  }
  return out;
}
const basliqOf = metn => clean(String(metn || "").split(/\n/).map(clean).find(Boolean) || "");
async function instagram(env, f, since, acar) {
  if (!acar.ig) throw new Error("Instagram hesabının nömrəsi tapılmadı (IG_USER_ID)");
  const u = `${graphRoot(env)}${acar.ig}/media?fields=id,caption,timestamp,permalink,media_type,media_product_type,media_url&limit=50&access_token=${encodeURIComponent(acar.token)}`;
  return (await graphSiyahi(f, u, m => m.timestamp, since)).filter(m => m.media_type === "VIDEO" && Date.parse(m.timestamp) / 1000 >= since)
    .map(m => ({ net: "instagram", id: String(m.id), t: Math.floor(Date.parse(m.timestamp) / 1000), metn: String(m.caption || ""), basliq: basliqOf(m.caption), link: m.permalink || "", video: m.media_url || "" }));
}
async function facebook(env, f, since, acar) {
  const fields = "id,description,title,created_time,permalink_url";
  const page = encodeURIComponent(env.FB_PAGE_ID), tok = encodeURIComponent(acar.token), out = new Map();
  for (const yol of ["video_reels", "videos"]) {
    const list = await graphSiyahi(f, `${graphRoot(env)}${page}/${yol}?fields=${fields}&limit=50&access_token=${tok}`, v => v.created_time, since).catch(e => { if (yol === "videos") throw e; return []; });
    for (const v of list) {
      const t = Math.floor(Date.parse(v.created_time) / 1000);
      if (!(t >= since) || out.has(String(v.id))) continue;
      const metn = [v.title, v.description].filter(Boolean).join("\n");
      out.set(String(v.id), { net: "facebook", id: String(v.id), t, metn, basliq: basliqOf(metn), link: v.permalink_url ? `https://www.facebook.com${String(v.permalink_url).replace(/^https?:\/\/[^/]+/, "")}` : "" });
    }
  }
  return [...out.values()];
}
async function youtube(env, f, since) {
  const YT = require("./youtube.cjs");
  const tok = await YT.token(f, env), ch = await YT.channel(f, tok.access, false);
  if (ch.error) throw new Error(`kanal oxunmadı (${ch.error}) — youtube.readonly icazəsi lazımdır`);
  const q = new URLSearchParams({ part: "snippet", playlistId: ch.uploads, maxResults: "50" });
  const j = await json(await f(`https://www.googleapis.com/youtube/v3/playlistItems?${q}`, { headers: { authorization: `Bearer ${tok.access}` }, signal: AbortSignal.timeout(20000) }));
  if (j?.error) throw new Error(`siyahı oxunmadı (${clean(j.error.message).slice(0, 120)})`);
  return (j.items || []).map(x => x.snippet || {}).map(s => ({ net: "youtube", id: String(s.resourceId?.videoId || ""), t: Math.floor(Date.parse(s.publishedAt) / 1000),
    metn: `${s.title || ""}\n${s.description || ""}`, basliq: clean(s.title), link: s.resourceId?.videoId ? `https://www.youtube.com/shorts/${s.resourceId.videoId}` : "" }))
    .filter(p => p.id && p.t >= since);
}
// Bütün şəbəkələr; alınmayan şəbəkə xəta kimi qeyd olunur, qalanları yoxlanır.
async function oxu(env, { f = globalThis.fetch, now = Date.now(), pencereS = HEDD.pencereS, log = console.log } = {}) {
  const since = Math.floor(now / 1000) - pencereS, postlar = [], xetalar = [];
  let acar = null;
  if (env.FB_PAGE_TOKEN && env.FB_PAGE_ID) {
    acar = await sehifeAcari(env, f).catch(e => { xetalar.push(`facebook/instagram açarı: ${e.message}`); return null; });
  } else xetalar.push("FB_PAGE_TOKEN yoxdur — Instagram və Facebook oxunmur");
  const isler = [];
  if (acar && env.NEZARET_INSTAGRAM !== "0") isler.push(["instagram", () => instagram(env, f, since, acar)]);
  if (acar && env.NEZARET_FACEBOOK !== "0") isler.push(["facebook", () => facebook(env, f, since, acar)]);
  if (env.YOUTUBE_REFRESH_TOKEN && env.NEZARET_YOUTUBE !== "0") isler.push(["youtube", () => youtube(env, f, since)]);
  for (const [ad, is] of isler) {
    try { const p = await is(); postlar.push(...p); log(`nəzarətçi: ${ad} — son ${Math.round(pencereS / 3600)} saatda ${p.length} video`); }
    catch (e) { xetalar.push(`${ad}: ${clean(e.message).slice(0, 200)}`); }
  }
  for (const x of xetalar) log(`::warning::nəzarətçi: ${x}`);
  return { postlar: postlar.sort((a, b) => a.t - b.t), xetalar };
}

// --- Kadr izi (dHash) ---------------------------------------------------------------------------------------------------------------
// 9×8 boz kadr → hər sətirdə 8 qonşu müqayisəsi → 64 bit (16 hex). Kadr birbaşa ünvandan oxunur (ffmpeg HTTP-də axtarır, fayl yüklənmir).
function dhash(buf) {
  if (!buf || buf.length < 72) return "";
  let s = "";
  for (let y = 0; y < 8; y++) {
    let b = 0;
    for (let x = 0; x < 8; x++) b = (b << 1) | (buf[y * 9 + x] > buf[y * 9 + x + 1] ? 1 : 0);
    s += b.toString(16).padStart(2, "0");
  }
  return s;
}
const BIT = Array.from({ length: 16 }, (_, i) => (i & 1) + ((i >> 1) & 1) + ((i >> 2) & 1) + ((i >> 3) & 1));
function hamming(a, b) {
  if (!a || !b || a.length !== b.length) return 64;
  let d = 0;
  for (let i = 0; i < a.length; i++) d += BIT[parseInt(a[i], 16) ^ parseInt(b[i], 16)];
  return d;
}
function kadrIzi(url, { spawn = cp.spawnSync, hedd = HEDD } = {}) {
  const pr = spawn("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", url], { encoding: "utf8", timeout: 60000 });
  const dur = Number(String(pr.stdout || "").trim());
  if (!(dur > 0)) return null;
  const { y0, y1 } = hedd.sahe, vf = `crop=iw:ih*${(y1 - y0).toFixed(3)}:0:ih*${y0.toFixed(3)},scale=9:8:flags=area,format=gray`;
  const h = hedd.kadrlar.map(p => {
    const r = spawn("ffmpeg", ["-v", "error", "-ss", (dur * p).toFixed(2), "-i", url, "-frames:v", "1", "-vf", vf, "-f", "rawvideo", "-"], { timeout: 90000, maxBuffer: 1 << 20 });
    return dhash(r.stdout);
  });
  return h.every(Boolean) ? { dur: Math.round(dur * 10) / 10, h } : null;
}
// Keşdə olmayan Instagram videolarının izi (keş: media nömrəsi → iz). Ən çox `max` yeni video bir işdə.
function izleriTap(postlar, kes = {}, { max = 40, log = console.log, iz = kadrIzi } = {}) {
  let n = 0;
  for (const p of postlar) {
    if (p.net !== "instagram") continue;
    if (kes[p.id]) { p.iz = kes[p.id]; continue; }
    if (!p.video || n >= max) continue;
    n++;
    const r = iz(p.video);
    if (r) { kes[p.id] = r; p.iz = r; } else log(`nəzarətçi: ${p.link} — kadr izi alınmadı`);
  }
  return kes;
}

module.exports = { HEDD, num, clean, basliqOf, graphSiyahi, instagram, facebook, youtube, oxu, dhash, hamming, kadrIzi, izleriTap };

// Toplama (fixture üçün): node paylasim-nezaret.cjs topla <gün> <fayl>
if (require.main === module && process.argv[2] === "topla") {
  (async () => {
    const gun = num(process.argv[3], 7), file = process.argv[4] || "nezaret-postlar.json";
    const { postlar, xetalar } = await oxu(process.env, { pencereS: gun * 86400 });
    izleriTap(postlar, {}, { max: 5000 });
    require("fs").writeFileSync(file, JSON.stringify({ alindi: new Date().toISOString(), gun, xetalar, postlar: postlar.map(({ video, ...p }) => p) }, null, 1));
    console.log(`nəzarətçi: ${postlar.length} post yazıldı — ${file}`);
  })().catch(e => { console.error(e); process.exitCode = 1; });
}
