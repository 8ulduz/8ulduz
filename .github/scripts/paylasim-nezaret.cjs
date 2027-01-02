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
//   tezlik  — 60 dəqiqəlik aşım → Facebook-da yalnız xəbərdarlıq, qalan şəbəkələrdə 60 dəqiqəlik fasilə
//   video   — eyni videonun təkrarı (3 kadr, 25/50/75%) → həmin material bağlanır, hesab yenidən yoxlanır.
//             Əvvəlki tam və əl ilə qoyulmuş bloklar avtomatik açılmır.
// Bloklar video-dayan budağındakı dayan.json-a yazılır (video-blok.cjs), sosial-video seçimdə və paylaşmadan əvvəl oxuyur. Post silinmir —
// silmək sahibin qərarıdır. Xəbərdarlıq: GitHub issue («[nəzarətçi] …»), hesabat yalnız daxili jurnala və issue-ya gedir.
// TikTok oxunmur: onun refresh tokeni hər yenilənmədə dəyişir, nəzarətçi yeniləsə yükləyicinin (tiktok.yml) tokeni pozula bilər; TikTok-a
// Instagram-dakı fayl gedir, Instagram yoxlaması onu da əhatə edir.
"use strict";
const cp = require("child_process");
const VB = require("./video-blok.cjs");
const VTK = require("./video-tekrar.cjs");
const SQ = require("./saglamliq.cjs");
const { oxuJSON } = require("./social.cjs");
const { HEDD: RITM, TEZE_PAY, gunBasi, REELS_MAX_S, elavePaylasim } = require("./v2/qayda.cjs");

const HEDD = {
  pencereS: 24 * 3600,   // oxunan və yoxlanan dövr
  havaGunde: 1,          // Bakı günündə hava videosu
  turkiyeGunde: 2,       // Bakı günündə Türkiyə videosu
  // Meta-da dərc vaxtı emaldan asılıdır. Göndərici 4-də saxlayır, nəzarətçi
  // 6-cı videoda xəbərdarlıq edir. Facebook Instagram-ı dayandırmır.
  saatda: { ...RITM, instagram: RITM.instagram + 1, facebook: RITM.facebook + 1 },
  // Eyni video: eyni mövqedəki kadrların hər cütü ≤ 8 bit fərqlidir. Ölçü (8 gün, 210 Instagram videosu, 21 945 fərqli cüt):
  // fərqli videoların ən yaxın cütü 12/12/16 bitdir — 3 kadrın ən uzağı heç vaxt 16-dan az deyil (iki qat ehtiyat). «3-dən 2-si ≤ 10» isə
  // Lənkəran və Bakı qəzalarını (1/9/17) eyni sayırdı. Hava videoları gündən-günə 2/7/7 qədər oxşardır — onlar kadrla müqayisə olunmur.
  hashBit: 8,
  hashKadr: 3,
  bozFerq: 36,           // 9×8 kadrda orta mütləq parlaqlıq fərqi (0–255)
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
  const r = await oxuJSON(f, u);
  if (r.error) throw new Error("Graph #" + (r.error.code || "?"));
  return { token: r?.access_token || env.FB_PAGE_TOKEN, ig: env.IG_USER_ID || r?.instagram_business_account?.id || "" };
}
// Səhifələnən Graph siyahısı: ən köhnə element `since`-dən əvvələ düşənə qədər.
async function graphSiyahi(f, url, tarix, since, max = 20) {
  const out = [];
  for (let i = 0, u = url; u && i < max; i++) {
    const j = await oxuJSON(f, u, { siyahi: "data", timeout: 15000 });
    if (j?.error) throw new Error(`Graph: ${clean(j.error.message).slice(0, 160)}`);
    if (!Array.isArray(j?.data)) throw new Error("Graph siyahısı yarımçıqdır");
    const d = j.data;
    out.push(...d);
    if (!d.length && j?.paging?.next) throw new Error("Graph siyahısı yarımçıqdır");
    if (!d.length || Date.parse(tarix(d[d.length - 1])) / 1000 < since) break;
    u = j?.paging?.next || "";
    if (u && i+1===max) throw new Error("Graph səhifə həddi, siyahı yarımçıqdır");
  }
  return out;
}
// Postun mətni → başlıq və gövdə (video-tekrar.cjs postHisseleri: bizim sabit sətirlər — abunə çağırışı, «Ətraflı: …», səhifə keçidi,
// kredit, teqlər, «🔴 Son dəqiqə» — çıxarılır; onlar hər postda var və hadisə izinə «ortaq ad» kimi düşərdi).
const SABIT = VTK.SABIT;
const hisseler = metn => VTK.postHisseleri(metn);
const basliqOf = metn => hisseler(metn).basliq;
// Instagram: bütün media — video (Reels) və şəkilli postlar (social.cjs; koordinator, 2026-12-02: Paşinyan üç dəfə — video və iki şəkilli post).
// tip: "video" | "sekil". Hekayələr /media siyahısında yoxdur.
async function instagram(env, f, since, acar) {
  if (!acar.ig) throw new Error("Instagram hesabının nömrəsi tapılmadı (IG_USER_ID)");
  const u = `${graphRoot(env)}${acar.ig}/media?fields=id,caption,timestamp,permalink,media_type,media_product_type,media_url&limit=50&access_token=${encodeURIComponent(acar.token)}`;
  const rows = await graphSiyahi(f, u, m => m.timestamp, since);
  if (rows.some(m=>!m.id || !m.media_type || !Number.isFinite(Date.parse(m.timestamp))))
    throw new Error("Instagram siyahısı natamamdır");
  return rows.filter(m => Date.parse(m.timestamp) / 1000 >= since)
    .map(m => ({ net: "instagram", id: String(m.id), t: Math.floor(Date.parse(m.timestamp) / 1000), metn: String(m.caption || ""), basliq: basliqOf(m.caption), link: m.permalink || "",
      tip: m.media_type === "VIDEO" ? "video" : "sekil", video: m.media_type === "VIDEO" ? m.media_url || "" : "" }));
}
// Facebook: videolar (Reels, adi səhifə videoları) və səhifənin lentindəki digər postlar (link, şəkil, son dəqiqə kartı). Lentdəki video
// postu (status_type added_video) ötürülür — o, video siyahısında artıq var (eyni video iki dəfə sayılmasın).
async function facebook(env, f, since, acar) {
  const fields = "id,description,title,created_time,permalink_url";
  const page = encodeURIComponent(env.FB_PAGE_ID), tok = encodeURIComponent(acar.token), out = new Map();
  const link = p => (p ? `https://www.facebook.com${String(p).replace(/^https?:\/\/[^/]+/, "")}` : "");
  for (const yol of ["video_reels", "videos"]) {
    const oxu = sahe => graphSiyahi(f, `${graphRoot(env)}${page}/${yol}?fields=${sahe}&limit=50&access_token=${tok}`, v => v.created_time, since);
    const list = yol === "video_reels" ? await oxu(fields).catch(() => []) :
      await oxu(fields + ",length").catch(e => { if (!/length/i.test(e.message)) throw e; return oxu(fields); });
    for (const v of list) {
      const t = Math.floor(Date.parse(v.created_time) / 1000);
      if (!(t >= since)) continue;
      // /videos həm Reels, həm adi videolar qaytarır. Yazı iki siyahıda
      // gələndə bir dəfə say, 90 saniyədən uzun səhifə videosunu Reels-ə qatma.
      const uzun = Number(v.length) > REELS_MAX_S, evvel = out.get(String(v.id));
      if (evvel) { if (uzun) evvel.reel = false; continue; }
      const reel = uzun ? false : (yol === "video_reels" || /\/reels?\//i.test(v.permalink_url || "")) || null;
      const metn = [v.title, v.description].filter(Boolean).join("\n");
      out.set(String(v.id), { net: "facebook", id: String(v.id), t, metn, basliq: basliqOf(metn), link: link(v.permalink_url), tip: "video", reel });
    }
  }
  if (env.NEZARET_SEKIL !== "0") {
    const list = await graphSiyahi(f, `${graphRoot(env)}${page}/posts?fields=id,message,created_time,permalink_url,status_type,attachments{description}&limit=50&access_token=${tok}`, v => v.created_time, since);
    for (const v of list) {
      const t = Math.floor(Date.parse(v.created_time) / 1000);
      if (!(t >= since) || /video/.test(String(v.status_type || "")) || /\/(reel|videos)\//.test(String(v.permalink_url || "")) || !v.message) continue;
      // Link postunun mətni yalnız başlıqdır (social.cjs): xəbərin təsviri (keçidin önizləməsi) gövdədir.
      const tesvir = clean(v.attachments?.data?.[0]?.description || "");
      const metn = [String(v.message), tesvir && !String(v.message).includes(tesvir.slice(0, 40)) ? tesvir : ""].filter(Boolean).join("\n");
      out.set(String(v.id), { net: "facebook", id: String(v.id), t, metn, basliq: basliqOf(v.message), link: link(v.permalink_url), tip: "sekil" });
    }
  }
  return [...out.values()];
}
async function youtube(env, f, since) {
  const YT = require("./youtube.cjs");
  const tok = await YT.token(f, env), ch = await YT.channel(f, tok.access, false);
  if (ch.error) throw new Error(`kanal oxunmadı (${ch.error}) — youtube.readonly icazəsi lazımdır`);
  const q = new URLSearchParams({ part: "snippet", playlistId: ch.uploads, maxResults: "50" });
  const j = await oxuJSON(f, `https://www.googleapis.com/youtube/v3/playlistItems?${q}`, { headers: { authorization: `Bearer ${tok.access}` }, siyahi: "items" });
  if (j?.error) throw new Error(`siyahı oxunmadı (${clean(j.error.message).slice(0, 120)})`);
  return (j.items || []).map(x => x.snippet || {}).map(s => ({ net: "youtube", id: String(s.resourceId?.videoId || ""), t: Math.floor(Date.parse(s.publishedAt) / 1000),
    metn: `${s.title || ""}\n${s.description || ""}`, basliq: basliqOf(s.title), link: s.resourceId?.videoId ? `https://www.youtube.com/shorts/${s.resourceId.videoId}` : "" }))
    .filter(p => p.id && p.t >= since);
}
// Bütün şəbəkələr; alınmayan şəbəkə xəta kimi qeyd olunur, qalanları yoxlanır.
async function oxu(env, { f = globalThis.fetch, now = Date.now(), pencereS = HEDD.pencereS, log = console.log } = {}) {
  const since = Math.floor(now / 1000) - pencereS, postlar = [], xetalar = [];
  let acar = null;
  if (env.FB_PAGE_TOKEN && env.FB_PAGE_ID) {
    acar = await sehifeAcari(env, f).catch(e => { xetalar.push(`facebook/instagram açarı: ${e.message}`); return null; });
  } else xetalar.push("FB_PAGE_TOKEN yoxdur — Instagram və Facebook oxunmur");
  const isler = [], saylar = {};
  if (acar && env.NEZARET_INSTAGRAM !== "0") isler.push(["instagram", () => instagram(env, f, since, acar)]);
  if (acar && env.NEZARET_FACEBOOK !== "0") isler.push(["facebook", () => facebook(env, f, since, acar)]);
  if (env.YOUTUBE_REFRESH_TOKEN && env.NEZARET_YOUTUBE !== "0") isler.push(["youtube", () => youtube(env, f, since)]);
  for (const [ad, is] of isler) {
    try {
      const p = [...new Map((await is()).map(x => [x.id, x])).values()];
      postlar.push(...p);
      saylar[ad] = postSayi(p);
      log(`nəzarətçi: ${ad} — son ${Math.round(pencereS / 3600)} saatda ${saylar[ad].video} video, ${saylar[ad].diger} digər post`);
    }
    catch (e) { xetalar.push(`${ad}: ${clean(e.message).slice(0, 200)}`); }
  }
  for (const x of xetalar) log(`::warning::nəzarətçi: ${x}`);
  const igHesab = acar?.ig && saylar.instagram ? require("node:crypto").createHash("sha256").update(String(acar.ig)).digest("hex") : "";
  return { postlar: postlar.sort((a, b) => a.t - b.t), xetalar, saylar, igHesab };
}

// Bütün yolların birgə siyahısı (social.cjs, son-deqiqe.cjs; koordinator, 2026-12-02 — Paşinyan video + iki şəkilli post): Facebook (videolar
// və lentin postları) və Instagram-ın (bütün media) son 24 saatı → [{ t (ms), metn, net }]. Oxunmasa xəta (çağıran yoxlamasız davam edir).
function postSayi(postlar) {
  const diger = postlar.filter(p => p.sekil || p.tip === "sekil").length;
  return { video: postlar.length - diger, diger };
}
// Vaxtlar platformanın cavabındandır. Oxunmayan şəbəkəyə sıfır yazma.
function videoSaylari(postlar, saylar, now) {
  const sec = Math.floor(now / 1000), gun = gunBasi(now) / 1000;
  return Object.keys(saylar).map(net => {
    const list = postlar.filter(p => p.net === net && p.t <= sec);
    const say = t => postSayi(list.filter(p => p.t >= t)).video;
    return net + " son 60 dəq " + say(sec - 3599) + ", Bakı günü " + say(gun) + ", son 24 saat " + say(sec - 86399);
  });
}
async function sonPostlar(env, { f = globalThis.fetch, now = Date.now() } = {}) {
  const { postlar, xetalar } = await oxu({ ...env, NEZARET_YOUTUBE: "0" }, { f, now, log: () => {} });
  if (xetalar.length && !postlar.length) throw new Error(xetalar.join("; ").slice(0, 240));
  return postlar.map(p => ({ t: p.t * 1000, metn: p.metn, net: p.net, tip: p.tip || "video" }));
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
  const boz = [];
  const h = hedd.kadrlar.map(p => {
    const r = spawn("ffmpeg", ["-v", "error", "-ss", (dur * p).toFixed(2), "-i", url, "-frames:v", "1", "-vf", vf, "-f", "rawvideo", "-"], { timeout: 90000, maxBuffer: 1 << 20 });
    if (!r.stdout || r.stdout.length !== 72) return "";
    boz.push(r.stdout.toString("base64"));
    return dhash(r.stdout);
  });
  return h.every(Boolean) ? { dur: Math.round(dur * 10) / 10, h, boz } : null;
}
// Keşdə olmayan Instagram videolarının izi (keş: media nömrəsi → iz). Ən çox `max` yeni video bir işdə.
// ffmpeg yoxdursa (quraşdırma alınmadı) izlər bu işdə ölçülmür — mətn qaydaları işləyir, izlər növbəti işdə.
function izTam(iz) {
  return Array.isArray(iz?.h) && iz.h.length===HEDD.hashKadr && iz.h.every(h=>typeof h==="string" && /^[a-f0-9]{16}$/i.test(h)) &&
    (iz.boz==null || (Array.isArray(iz.boz) && iz.boz.length===HEDD.hashKadr && iz.boz.every(b=>typeof b==="string" && Buffer.from(b,"base64").length===72)));
}
function izleriTap(postlar, kes = {}, { max = 40, log = console.log, iz = kadrIzi, ffmpeg = () => cp.spawnSync("ffmpeg", ["-version"]).status === 0 } = {}) {
  const ig = postlar.filter(p => p.net === "instagram");
  let n = 0, hazir;
  function olc(p) {
    if (!p.video || n >= max) return;
    if (hazir === undefined) {
      hazir = iz !== kadrIzi || ffmpeg();
      if (!hazir) log("::warning::nəzarətçi: ffmpeg yoxdur — yeni Instagram videolarının kadr izi bu işdə ölçülmür");
    }
    if (!hazir) return;
    n++;
    let r;
    try { r = iz(p.video); } catch {}
    if (izTam(r)) { kes[p.id] = r; p.iz = r; } else log(`nəzarətçi: ${p.link} — kadr izi alınmadı`);
  }
  const kohne = [];
  for (const p of ig) {
    if (!izTam(kes[p.id])) { delete kes[p.id]; delete p.iz; olc(p); continue; }
    p.iz = kes[p.id];
    if (!p.iz.boz) kohne.push(p);
  }
  // Əvvəl yeni videolar. Köhnə keşi yalnız mümkün təkrarda, eyni limit daxilində yenilə.
  for (const p of kohne) {
    if (ig.some(q => p.id !== q.id && eyniVideo(p.iz, q.iz))) olc(p);
  }
  return kes;
}

// dHash yalnız qonşu piksellərin sırasını saxlayır. Qaranlıq və işıqlı
// səhnələrdə sıra eyni ola bilər. 25/50/75%-lik kadrları yerbəyer tutuşdur.
function eyniVideo(a, b, hedd = HEDD) {
  if (!a?.h?.length || !b?.h?.length) return 0;
  const n = b.h.filter((x, i) => {
    if (hamming(x, a.h[i]) > hedd.hashBit) return false;
    if (!a.boz?.[i] || !b.boz?.[i]) return true; // köhnə keş
    const u = Buffer.from(a.boz[i], "base64"), v = Buffer.from(b.boz[i], "base64");
    if (u.length !== 72 || v.length !== 72) return true;
    let ferq = 0;
    for (let j = 0; j < u.length; j++) ferq += Math.abs(u[j] - v[j]);
    return ferq <= (hedd.bozFerq ?? HEDD.bozFerq) * u.length;
  }).length;
  return n >= hedd.hashKadr ? n : 0;
}

// --- Növ və qaydalar ---------------------------------------------------------------------------------------------------------------
// Hava videosu: başlığı video-hava.cjs şablonudur («Hava proqnozu, 2 dekabr: Bakıda …»; havaYoxla eyni şablonu yoxlayır).
const HAVA_RE = /^hava proqnozu\b/iu;
const havaMi = p => HAVA_RE.test(p.basliq || "");
// Postlara növ yazır: hava, tr (Türkiyə — video-turkiye.cjs, mətndən), iz (video-tekrar.cjs hadiseIzi — sosial-video ilə eyni, mətndən), soz (başlığın kökləri).
function novler(postlar, { izOf, trOf } = {}) {
  izOf ||= x => require("./video-tekrar.cjs").hadiseIzi(x);
  trOf ||= x => require("./video-turkiye.cjs").turkiyeHaqqinda(x).tr;
  for (const p of postlar) {
    const { basliq, govde } = hisseler(p.metn);
    p.basliq = basliq || p.basliq || "";
    p.govde = govde.slice(0, VTK.GOVDE);
    // Şəkilli post (social.cjs, son dəqiqə kartı): yalnız hadisə və başlıq qaydaları; hava, Türkiyə payı, tezlik və kadr izi videonundur.
    p.sekil = p.tip === "sekil";
    p.icmal = VTK.ICMAL.test(p.basliq);   // günün icmalı — hadisə və başlıq qaydalarına düşmür
    p.hava = !p.sekil && havaMi(p);
    const x = { title: p.basliq, text: p.govde };
    p.tr = !p.sekil && !p.hava && Boolean(trOf(x));
    p.hiz = p.hava ? null : izOf(x);
    p.soz = VB.sozler(p.basliq);
  }
  return postlar;
}
const gunOf = t => VB.bakuGun(t * 1000);
const qisa = p => ({ net: p.net, id: p.id, t: p.t, basliq: String(p.basliq || "").slice(0, 120), link: p.link, ...(p.sekil ? { sekil: true } : {}) });
// Saatlıq redaksiya həddini göndərici ilə eyni qəbzlərlə yoxla.
// Başlıq və vaxt oxşarlığı ilə istisna etmirik. Oxunmayan jurnal heç kimi azad etmir.
const META = ["instagram", "facebook"];
async function metaQebzleri(env, f, log) {
  if (env.GITHUB_ACTIONS !== "true" || env.GITHUB_REPOSITORY !== "8ulduz/8ulduz") return [];
  const token = env.GH_TOKEN || env.GITHUB_TOKEN;
  try {
    if (!token) throw Error();
    const r = await f("https://api.github.com/repos/8ulduz/8ulduz/contents/.github/video-v2-hal.json?ref=video-v2-durum", {
      headers: { authorization: "Bearer " + token, accept: "application/vnd.github+json", "user-agent": "8ulduz-video" },
      signal: AbortSignal.timeout(8000), redirect: "error"
    });
    if (!r.ok) throw Error();
    const j = await r.json();
    const hal = JSON.parse(Buffer.from(j.content, "base64").toString("utf8"));
    if (!Array.isArray(hal.posted) || (hal.evvel != null && !Array.isArray(hal.evvel))) throw Error();
    const rows = [...(hal.evvel || []), ...hal.posted];
    if (!rows.every(p => p?.id && Number.isFinite(p.t))) throw Error();
    return rows;
  } catch {
    log("::warning::Nəzarətçi dərc jurnalını oxuya bilmədi, bütün videolar tezlik hesabına daxildir");
    return [];
  }
}
function elaveNomreler(qebzler) {
  const ids = new Set();
  for (const p of qebzler) {
    // Təzə yerli xəbər yalnız həmin hesabın dəqiq qəbzi ilə tezlikdən
    // azaddır. Başlıq, hadisə və kadr təkrarı bütün videolarda yoxlanır.
    const yerli = p.yerliXeber===true && p.pay==="az" && !p.kino && !p.proqnoz;
    if (!Array.isArray(p.nets) || !(yerli || elavePaylasim(p))) continue;
    for (const net of META) {
      const id = p.metaId?.[net];
      if (p.nets.includes(net) && p.vaxt?.[net] > 0 && typeof id === "string" && /^[1-9]\d{0,24}$/.test(id))
        ids.add(net + "|" + id);
    }
  }
  return ids;
}
// → [{ qayda, acar, net, postlar, sebeb, blok }] — blok: { tip, bitir, gun?, iz?, soz? } və ya null (bitib — yalnız xəbərdarlıq).
function pozuntular(postlar, now = Date.now(), hedd = HEDD, qebzler = []) {
  const elave = elaveNomreler(qebzler);
  const sec = Math.floor(now / 1000), out = [], qr = {};
  for (const p of postlar) (qr[p.net] ||= []).push(p);
  for (const [net, list0] of Object.entries(qr)) {
    const list = [...list0].sort((a, b) => a.t - b.t || String(a.id).localeCompare(String(b.id)));
    const gunluk = (sert, qayda, hedd2, tip, ad) => {
      const g = {};
      for (const p of list.filter(sert)) (g[gunOf(p.t)] ||= []).push(p);
      for (const [gun, ps] of Object.entries(g)) {
        if (ps.length <= hedd2) continue;
        const bitir = VB.bakuGunSonu(ps[0].t * 1000);
        out.push({ qayda, acar: `${qayda}:${net}:${gun}`, net, postlar: ps.map(qisa), sebeb: `${gun} Bakı günündə ${ps.length} ${ad} (hədd ${hedd2})`,
          blok: bitir > sec ? { tip, gun, bitir } : null });
      }
    };
    gunluk(p => p.hava && !p.sekil, "hava", hedd.havaGunde, "hava", "hava videosu");
    gunluk(p => p.tr && !p.hava && !p.sekil, "turkiye", hedd.turkiyeGunde, "turkiye", "Türkiyə videosu");
    const videolar = list.filter(p => !p.sekil && p.tip !== "sekil" && p.t <= sec);
    for (let j = 0; j < list.length; j++) {
      const b = list[j];
      if (b.hava || b.icmal) continue;
      for (let i = 0; i < j; i++) {
        const a = list[i], ara = b.t - a.t;
        if (a.hava || a.icmal || ara > hedd.pencereS) continue;
        // Bir hadisədən bir şəkilli post və bir video (koordinator, 2026-12-03): şəkilli postdan sonra video pozuntu deyil.
        if (a.sekil && !b.sekil) continue;
        const bitir = b.t + 24 * 3600, cut = [qisa(a), qisa(b)], deq = Math.round(ara / 60);
        const ev = eyniVideo(a.iz, b.iz, hedd);
        if (ev) { out.push({ qayda: "video", acar: `video:${net}:${a.id}:${b.id}`, net, postlar: cut, sebeb: `eyni video ${deq} dəqiqə arayla (${ev}/3 kadr eyni)`, blok: { tip: "tam", bitir: null } }); continue; }
        // Eyni hadisə (#617 qaydası, video-tekrar.cjs hadiseTekrar — video, şəkilli post və son dəqiqə kartı birlikdə): 24 saat içində ikinci
        // post yalnız başlıqda gerçək yeni inkişafla və ən tezi 3 saat sonra.
        const ht = a.hiz && b.hiz && ara < VTK.HADISE_H * 3600
          ? VTK.hadiseTekrar({ id: b.id, title: b.basliq, text: b.govde }, { hd: { [a.id]: { t: a.t, title: a.basliq, ...a.hiz } } }, b.t * 1000, {}) : "";
        const ortaq = ht ? (VTK.eyniIz(a.hiz, b.hiz)?.ortaq || []) : null;
        if (ortaq) {
          out.push({ qayda: "iz", acar: `iz:${net}:${a.id}:${b.id}`, net, postlar: cut, sebeb: ht.replace(/^eyni hadisədən video \d+ dəq əvvəl «[^»]*» getdi/, `eyni hadisə ${deq} dəqiqə arayla`),
            blok: bitir > sec ? { tip: "iz", bitir, iz: { ad: [...new Set([...(a.hiz.ad || []), ...(b.hiz.ad || [])])], b: [...new Set([...(a.hiz.b || []), ...(b.hiz.b || [])])], z: [...(a.hiz.z || []), ...(b.hiz.z || [])].slice(0, 40) } } : null });
          continue;
        }
        const j2 = a.soz.length >= hedd.basliqMinSoz && b.soz.length >= hedd.basliqMinSoz ? VB.jaccard(a.soz, b.soz) : 0;
        if (j2 >= hedd.basliqJ) out.push({ qayda: "basliq", acar: `basliq:${net}:${a.id}:${b.id}`, net, postlar: cut, sebeb: `eyni başlıq ${deq} dəqiqə arayla (oxşarlıq ${j2.toFixed(2)})`,
          blok: bitir > sec ? { tip: "iz", bitir, soz: b.soz } : null });
      }
    }
    // Tezlik: (t − 3600, t] pəncərəsi. Eyni partlayışın ilk postuna yalnız bir xəbərdarlıq.
    const saatda = typeof hedd.saatda === "number" ? hedd.saatda : hedd.saatda[net] ?? 5;
    const gorulen = new Set();
    const sayilan = videolar.filter(p => !elave.has(net + "|" + p.id));
    for (const sonPost of sayilan) {
      const w = sayilan.filter(p => p.t > sonPost.t - 3600 && p.t <= sonPost.t);
      if (w.length <= saatda || gorulen.has(w[0].id)) continue;
      gorulen.add(w[0].id);
      const son = w[w.length - 1].t;
      out.push({ qayda: "tezlik", acar: `tezlik:${net}:${w[0].id}`, net, postlar: w.map(qisa), sebeb: `60 dəqiqədə ${w.length} video (hədd ${saatda})`,
        blok: net !== "facebook" && son + 3600 > sec ? { tip: "fasile", sebeke: net, bitir: sec + 3600 } : null });
    }
  }
  return out;
}

// --- Bloklar (dayan.json) -----------------------------------------------------------------------------------------------------------
// Yeni pozuntuları bloklara əlavə edir. Eyni tip/gün (hava, turkiye) və ya eyni açar bir blokdur; tam bir blokdur, fasilə hər hesab üçün ayrıdır.
function bloklaraYaz(d, yeni, now = Date.now()) {
  const sec = Math.floor(now / 1000);
  d.bloklar = VB.aktiv(d, now);
  for (const p of yeni) {
    d.gorulen[p.acar] = sec;
    if (!p.blok) continue;
    const b = { acar: p.acar, ...p.blok, sebeb: `${p.net}: ${p.sebeb}`, postlar: p.postlar.map(x => x.link).filter(Boolean).slice(0, 10), t: sec };
    const eyni = d.bloklar.find(x => x.tip === b.tip && (b.tip === "tam" ||
      (b.tip === "fasile" && x.sebeke === b.sebeke && x.berpa === b.berpa && x.hesab === b.hesab) ||
      (b.gun && x.gun === b.gun) || x.acar === b.acar));
    if (eyni) {
      if (VB.videoFasilesi(eyni) && VB.videoFasilesi(b)) {
        eyni.yoxlaSonra = Math.max(eyni.yoxlaSonra,b.yoxlaSonra);
        eyni.t = Math.max(eyni.t,b.t);
        eyni.gozlenen = {...eyni.gozlenen,...b.gozlenen};
      }
      else if (b.tip === "fasile" && eyni.bitir != null) eyni.bitir = Math.max(eyni.bitir, b.bitir);
      if (["hava", "turkiye"].includes(b.tip) || b.tip === "tam") eyni.sebeb = `${eyni.sebeb}; ${b.sebeb}`.slice(0, 600);
      continue;
    }
    d.bloklar.push(b);
  }
  // Görülən pozuntu açarları 3 gün saxlanır (pəncərə 24 saatdır).
  for (const [k, t] of Object.entries(d.gorulen)) if (sec - Number(t) > 3 * 86400) delete d.gorulen[k];
  d.yenilendi = sec;
  return d;
}
const SAAT = t => new Date(t * 1000 + 4 * 3600e3).toISOString().slice(11, 16);
const BLOK_AD = { hava: "hava videosu bu Bakı günü getmir", turkiye: "Türkiyə videosu bu Bakı günü getmir", iz: "bu hadisənin/başlığın videosu 24 saat getmir",
  fasile: "bu hesabda paylaşım 60 dəqiqə dayanır, digər hesablar davam edir", kino: "kino videosu bu şəbəkədə dayanır — yalnız sahibin qərarı ilə açılır (ac=true)", tam: "bütün paylaşım dayanır — yalnız əl ilə açılır (Actions → Paylaşım nəzarətçisi → ac=true)" };
const QAYDA_AD = { hava: "hava gündə birdən çox", turkiye: "Türkiyə gündə ikidən çox", iz: "eyni hadisə 3 saatda", basliq: "eyni başlıq", video: "eyni video", tezlik: "şəbəkənin saatlıq video həddi aşılıb", kino: "kino: platformanın hüquq siqnalı" };
function xeberdarliq(yeni) {
  const basliq = `[nəzarətçi] ${yeni.length} pozuntu: ${[...new Set(yeni.map(p => QAYDA_AD[p.qayda] || p.qayda))].join(", ")}`;
  const setir = yeni.map((p, i) => [`${i + 1}) ${QAYDA_AD[p.qayda] || p.qayda} — ${p.net}: ${p.sebeb}`,
    `   Blok: ${VB.videoFasilesi(p.blok) ? "təkrar material bağlıdır, yalnız həmin hesab növbəti tam yoxlamanı gözləyir" : p.blok ? BLOK_AD[p.blok.tip] : p.net === "facebook" && p.qayda === "tezlik" ? "ümumi fasilə yoxdur" : "yoxdur (vaxtı keçib, yalnız xəbər)"}`,
    ...p.postlar.map(x => `   - ${SAAT(x.t)} «${x.basliq}» ${x.link}`)].join("\n"));
  return { basliq, metn: `${setir.join("\n\n")}\n\nPostlar silinmir — silmək sahibin qərarıdır. Bloklar: video-dayan budağında dayan.json.` };
}

// --- Kino: hüquq xəbərdarlığı (video-kino.cjs; koordinator, 2026-12-06) --------------------------------------------------------------
// Kino postu mətnindəki istinadla tanınır («Film: "…" (il), rejissor …»). Platformanın siqnalı (API-dən oxunan): Instagram
// copyright_check_information.matches_found (Meta Rights Manager), Facebook video status (hazır deyil), YouTube uploadStatus
// rejected/failed və ya ölkələrdə blok (Content ID). Siqnal gələndə kino həmin şəbəkədə dayanır (video-blok.cjs «kino» bloku, bitir: null —
// yalnız sahibin qərarı ilə açılır: ac=true) və «[nəzarətçi]» issue açılır. TikTok oxunmur (yuxarıda): TikTok-un silməsi API-dən görünmür.
const KINO_RE = /^Film: ".+" \((?:19|20)\d{2}\), rejissor/mu, KINO_MIN_YAS_S = 30 * 60;
const kinoMu = post => KINO_RE.test(String(post?.metn || ""));
// API cavabı → siqnal və ya "".
function kinoHokmu(net, r) {
  if (!r || r.error) return "";
  if (net === "instagram") return r.copyright_check_information?.status?.matches_found === true ? "müəllif hüququ uyğunluğu tapılıb (Rights Manager)" : "";
  if (net === "facebook") { const v = String(r.status?.video_status || ""); return v && !/^(ready|processing)$/.test(v) ? `video_status «${v}»` : ""; }
  if (net === "youtube") {
    const st = r.status || {}, up = String(st.uploadStatus || ""), blok = r.contentDetails?.regionRestriction?.blocked;
    if (/^(rejected|failed|deleted)$/.test(up)) return `yükləmə «${up}»${st.rejectionReason ? ` — ${st.rejectionReason}` : ""}`;
    return Array.isArray(blok) && blok.length ? `${blok.length} ölkədə bloklanıb (Content ID)` : "";
  }
  return "";
}
// Kino postlarının siqnalları → pozuntular (qayda: kino, blok: { tip: "kino", sebeke, bitir: null }). Bloku olan şəbəkə yoxlanmır.
async function kinoPozuntular(env, postlar, d, { f = globalThis.fetch, now = Date.now(), log = console.log, oxuApi } = {}) {
  const sec = Math.floor(now / 1000), out = [];
  const list = postlar.filter(p => kinoMu(p) && sec - p.t >= KINO_MIN_YAS_S && !VB.kinoBlok(d, p.net, now));
  if (!list.length) return out;
  let acar = null, yt = null;
  oxuApi ||= async p => {
    if (p.net === "youtube") {
      const YT = require("./youtube.cjs");
      yt ||= await YT.token(f, env);
      const q = new URLSearchParams({ part: "status,contentDetails", id: p.id });
      const j = await json(await f(`https://www.googleapis.com/youtube/v3/videos?${q}`, { headers: { authorization: `Bearer ${yt.access}` }, signal: AbortSignal.timeout(20000) }));
      return j?.error ? { error: j.error } : (j.items || [])[0] || { error: { message: "video tapılmadı" } };
    }
    acar ||= await sehifeAcari(env, f);
    const fields = p.net === "instagram" ? "copyright_check_information" : "status";
    return json(await f(`${graphRoot(env)}${encodeURIComponent(p.id)}?fields=${fields}&access_token=${encodeURIComponent(acar.token)}`, { signal: AbortSignal.timeout(20000) }));
  };
  const gorulen = new Set();
  for (const p of list) {
    if (gorulen.has(p.net)) continue;
    let r = null;
    try { r = await oxuApi(p); } catch (e) { log(`::warning::nəzarətçi: kino siqnalı oxunmadı (${p.net} ${p.id}: ${clean(e?.message).slice(0, 100)})`); continue; }
    const sebeb = kinoHokmu(p.net, r);
    if (!sebeb) continue;
    gorulen.add(p.net);
    out.push({ acar: `kino:${p.net}`, qayda: "kino", net: p.net, sebeb: `kino videosu — ${sebeb}`, postlar: [p], blok: { tip: "kino", sebeke: p.net, bitir: null } });
  }
  log(`nəzarətçi: kino — ${list.length} post yoxlandı, siqnal ${out.length}${out.length ? ` (${out.map(x => x.net).join(", ")})` : ""}`);
  return out;
}

// --- Xəbərdarlıq ---------------------------------------------------------------------------------------------------------------------
async function issueAc(env, { basliq, metn }, f = globalThis.fetch) {
  const r = await f(`${env.GITHUB_API_URL || "https://api.github.com"}/repos/${env.GITHUB_REPOSITORY || "8ulduz/8ulduz"}/issues`, { method: "POST",
    headers: { "user-agent": "8ulduz-video", accept: "application/vnd.github+json", "content-type": "application/json", authorization: `Bearer ${env.GH_TOKEN || env.GITHUB_TOKEN}` },
    body: JSON.stringify({ title: basliq.slice(0, 250), body: `\`\`\`\n${metn.slice(0, 60000)}\n\`\`\`` }), signal: AbortSignal.timeout(20000) });
  if (!r.ok) throw new Error(`issue açılmadı: GitHub ${r.status}`);
  return (await r.json()).html_url;
}
async function telegramYaz() {
  return false;
}

// --- «Video getmir» (2026-12-03 auditi, boşluq 1) ------------------------------------------------------------------------------------
// Video getməyəndə (Gemini kvotası bitib, token ölüb, növbə ilişib, GitHub insidenti) bu yalnız işlərin jurnalında qalırdı. Nəzarətçi
// platformanın özündən oxuyur: Bakı FASILE.saat aralığında Instagram və Facebook-un ikisində də son video FASILE.deq dəqiqədən köhnədirsə
// «[sağlamlıq] Video getmir» issue-su açılır (saglamliq.cjs), video gedəndə özü bağlanır.
// Şəbəkə oxunmayıbsa qərar verilmir (oxunmamağı tokenin yoxlaması tutur). Pəncərədən kənarda
// (gecə) issue açılmır, açıq issue isə yalnız video gedəndə bağlanır. VIDEO_FASILE_DEQ — dəqiqə (0 — söndür).
const bakuSaat = ms => new Date(ms + 4 * 3600e3).getUTCHours();
const FASILE = { deq: 120, saat: [10, 23] };
function videoFasile(postlar, xetalar, now = Date.now(), { deq = FASILE.deq, saat = FASILE.saat } = {}) {
  const sec = Math.floor(now / 1000), nets = ["instagram", "facebook"];
  const oxunmadi = nets.filter(n => (xetalar || []).some(x => new RegExp(`^(?:${n}|facebook/instagram açarı|FB_PAGE_TOKEN)`).test(String(x))));
  const videolar = postlar.filter(p => !p.sekil && p.tip !== "sekil" && p.t <= sec);
  const son = Object.fromEntries(nets.map(n => [n, Math.max(0, ...videolar.filter(p => p.net === n).map(p => p.t))]));
  const sonT = Math.max(...Object.values(son)), deqOnce = sonT ? Math.floor((sec - sonT) / 60) : null;
  const h = bakuSaat(now), pencerede = h >= saat[0] && h < saat[1];
  if (!deq) return { qerar: "söndürülüb", son, deqOnce };
  if (oxunmadi.length) return { qerar: `${oxunmadi.join(", ")} oxunmadı`, son, deqOnce };
  const kohne = deqOnce == null || deqOnce >= deq;
  return { problem: kohne && pencerede, yaxsi: !kohne, son, deqOnce, pencerede };
}
// Video işlərinin vəziyyəti (sosial-video keşi, iş axını yalnız oxuyur): son deq dəqiqədə kadr yoxlamasından keçə bilməyən namizədlər
// (state.gc — MV.gecYaz). Yoxlanmamış video getmir (koordinator, 2026-12-03): Gemini tam düşəndə bütün namizədlər gözləyir — issue bunu
// səbəb kimi göstərir. Fayl yoxdursa və ya oxunmursa null.
function gecOxu(file, now = Date.now(), deq = FASILE.deq) {
  let st;
  try { st = JSON.parse(require("fs").readFileSync(file, "utf8")); } catch { return null; }
  const sec = now / 1000, list = Object.values(st?.gc && typeof st.gc === "object" ? st.gc : {}).filter(o => o && sec - Number(o.t) < deq * 60).sort((a, b) => b.t - a.t);
  return { say: list.length, son: list[0] || null };
}
function videoFasileMetn(v, aktivBloklar = [], deq = FASILE.deq, gec = null) {
  const vaxt = t => (t ? `${SAAT(t)} (Bakı)` : "son 24 saatda yoxdur");
  return [`Instagram və Facebook-a ${v.deqOnce == null ? "son 24 saatda" : `${v.deqOnce} dəqiqədir`} video getməyib (hədd ${deq} dəqiqə, Bakı ${FASILE.saat[0]}:00–${FASILE.saat[1]}:00).`,
    `Son video: Instagram ${vaxt(v.son.instagram)}, Facebook ${vaxt(v.son.facebook)}.`,
    aktivBloklar.length ? `Aktiv bloklar (nəzarətçi): ${aktivBloklar.map(b => `${b.tip}${b.gun ? ` ${b.gun}` : ""}`).join(", ")}.` : "Aktiv blok yoxdur.",
    gec?.say ? `Səbəb: Gemini cavab vermir, namizədlər gözləyir — son ${deq} dəqiqədə ${gec.say} namizəd kadr yoxlamasından keçə bilmədi (yoxlanmamış video getmir; namizəd 45 dəqiqə sonra yenidən yoxlanır). Son: ${SAAT(gec.son.t)} (Bakı) — ${gec.son.s}.`
      : "Ehtimal olunan səbəblər: Gemini kvotası, Facebook tokeni, video növbəsinin ilişməsi, GitHub insidenti. Video işlərinin jurnalı: Actions → «Video xəbər».",
    "Video gedəndə bu issue özü bağlanacaq."].join("\n\n");
}

// --- Bir yoxlama ---------------------------------------------------------------------------------------------------------------------
// Nəzarətçidən əvvəl məlum olan pozuntular (koordinator, 2026-12-02: sahibə köhnə xəbər üçün e-poçt getməsin): «görülmüş» yazılır, issue
// açılmır. true — bloku yenə yazılır (Sarıyer gəmisi: iz 24 saat bağlı qalır), false — blok yoxdur. 24 saatdan sonra pəncərədən çıxırlar.
const BILINEN = {
  // 02.12 20:47–20:56 hava videosu (IG 8, FB 4 — sahib 7+3 nüsxəni sildi) və həmin partlayış; günü və fasiləsi artıq bitib.
  "hava:instagram:2026-12-02": false, "hava:facebook:2026-12-02": false, "tezlik:instagram:17882277684561181": false,
  // Sarıyer gəmisi (IG 16:07, 16:14, 16:22) — #617-nin səbəbi; iz bloku qalır.
  "iz:instagram:18053472644629231:18107461523570270": true, "iz:instagram:18053472644629231:18067272830551554": true,
  "iz:instagram:18107461523570270:18067272830551554": true,
  // Vens görüşü (02.12 08:05 və 10:03, #617-dən əvvəl).
  "iz:instagram:18027300566947387:18131607466860745": false, "iz:facebook:1470033155226565:1501516748551906": false,
  "iz:youtube:LRaNxu70Kcs:EhoDA3esQEg": false,   // eyni cüt YouTube-da (quru iş 46962461912)
};
// Qaydaların versiyası (dayan.json qv). Qayda genişlənəndə (2: şəkilli postlar və 24 saatlıq hadisə qaydası, 2026-12-03) ilk iş o anda
// pəncərədə olan pozuntuları «görülmüş» yazır və bloklarını saxlayır, amma issue açmır: qayda olmayanda edilmiş köhnə təkrar üçün sahibə
// e-poçt getmir (koordinator, 2026-12-02).
const QAYDA_V = 2;

// Kadr müqayisəsi hazırda yalnız Instagram-da aparılır. Xam hökmü saxla,
// yalnız mənbə hesabı müəyyən olan yeni cüt üçün hesab fasiləsi yarat.
// Eyni cüt yenidən görünəndə vaxtı sıfırlama. Yeni cüt gözləməni uzadır.
function videoTedbiri(d, poz, { postlar, saylar, igHesab, qebzler, now, log }) {
  const sec = Math.floor(now/1000), gun = HEDD.pencereS;
  const cutler = poz.filter(p=>p.qayda==="video" && p.net==="instagram" && !d.gorulen[p.acar]);
  if (!igHesab || !saylar.instagram) return poz;
  const list = postlar.filter(p=>p.net==="instagram" && !p.sekil);
  const gozlenen = Object.fromEntries(list.map(p=>[p.id,p.t]));
  const tam = saylar.instagram.video===list.length && list.every(p=>p.t<=sec &&
    (p.hava || p.icmal || izTam(p.iz)));
  if (!cutler.length) {
    d.bloklar = d.bloklar.filter(b=>{
      if (!VB.videoFasilesi(b) || b.hesab!==igHesab || !(sec>=b.yoxlaSonra && sec>b.t)) return true;
      // Yeni boş və ya natamam cavab aktiv pəncərədəki videolar üçün sübut deyil.
      if (!tam || (!list.length && sec-b.t<gun)) return true;
      // Bir səhifə əskik gəlsə, cavabın özünün sayını tutuşdurmaq kifayət
      // etmir. Hadisə vaxtı görünən və hələ 24 saatı dolmayan hər video
      // (o cümlədən əvvəlki cütlər) yenidən eyni vaxtla görünməlidir.
      if (Object.entries(b.gozlenen || {}).some(([id,t])=>t>=sec-gun && gozlenen[id]!==t)) return true;
      log("nəzarətçi: Instagram yenidən yoxlanıldı, yeni təkrar yoxdur, hesabın video fasiləsi bitdi");
      return false;
    });
    return poz;
  }
  const once = Object.entries(d.gorulen).filter(([k,t])=>k.startsWith("video:instagram:") && t>sec-gun).length;
  const deq = [15,60,180][Math.min(2,once+cutler.length-1)];
  const qadağa = (p) => {
    const ids = p.postlar.map(x=>x.id);
    const qebz = qebzler.filter(q=>q.nets?.includes(p.net) && ids.includes(q.metaId?.[p.net]));
    const video = {
      id:[...new Set([...ids,...ids.map(id=>"ig-"+id),...qebz.map(q=>String(q.id))])],
      iz:[...new Set(qebz.flatMap(q=>[q.hash,q.caprazIz]).filter(h=>/^[a-f0-9]{64}$/i.test(h)))],
      basliq:[...new Set([...postlar.filter(q=>q.net===p.net && ids.includes(q.id)),...qebz].map(q=>VB.basliqAcar(q.basliq || q.title)).filter(Boolean))]
    };
    // Hesab bərpa olunsa da materialın qadağası ayrıca qüvvədə qalır.
    d.bloklar.push({tip:"iz",acar:"iz-"+p.acar,t:sec,bitir:sec+gun,video,sebeb:p.sebeb});
    return {...p,blok:{tip:"fasile",sebeke:p.net,berpa:"video-v1",hesab:igHesab,gozlenen,bitir:null,yoxlaSonra:sec+deq*60}};
  };
  return poz.map(p=>cutler.includes(p) ? qadağa(p) : p);
}
// ac: əl ilə açma — bütün aktiv bloklar silinir, indiki pozuntular «görülən» olur (yenidən bloklamır).
// NEZARET_QURU=1: yalnız oxu və yoxla — dayan.json, issue və Telegram yazılmır (önizləmə).
async function isle({ env = process.env, f = globalThis.fetch, now = Date.now(), log = console.log, kes = {}, iz = kadrIzi, izOf, trOf, bilinen = BILINEN, kinoApi } = {}) {
  const { postlar, xetalar, saylar, igHesab } = await oxu(env, { f, now, log });
  for (const line of videoSaylari(postlar, saylar, now)) log("::notice::Videolar — " + line);
  izleriTap(postlar, kes, { log, iz });
  novler(postlar, { izOf, trOf });
  const { d, sha } = await VB.oxuXam(env, f);
  const lazim = META.some(n => postlar.filter(p => p.net === n && !p.sekil).length > HEDD.saatda[n]);
  let qebzler = lazim ? await metaQebzleri(env, f, log) : [];
  let poz = [...pozuntular(postlar, now, HEDD, qebzler), ...(env.NEZARET_KINO === "0" ? [] : await kinoPozuntular(env, postlar, d, { f, now, log, oxuApi: kinoApi }).catch(e => { log(`::warning::nəzarətçi: kino yoxlanmadı — ${clean(e?.message).slice(0, 160)}`); return []; }))];
  const ac = env.NEZARET_AC === "1", quru = env.NEZARET_QURU === "1";
  if (!ac && !lazim && poz.some(p=>p.qayda==="video" && !d.gorulen[p.acar])) qebzler = await metaQebzleri(env,f,log);
  if (ac) d.bloklar = [];
  const evvel = JSON.stringify(VB.aktiv(normalKopya(d), now));
  if (!ac) poz = videoTedbiri(d,poz,{postlar,saylar,igHesab,qebzler,now,log});
  const ilk = (Number(d.qv) || 1) < QAYDA_V, saxla = p => (p.acar in bilinen ? bilinen[p.acar] : true);
  const bil = poz.filter(p => !d.gorulen[p.acar] && (p.acar in bilinen || ilk));
  bloklaraYaz(d, bil.map(p => (saxla(p) && !ac ? p : { ...p, blok: null })), now);
  for (const p of bil) log(`nəzarətçi: məlum pozuntu (${p.acar in bilinen ? "nəzarətçidən əvvəl" : `qayda v${QAYDA_V}-dən əvvəl`}) — xəbərdarlıq yoxdur${saxla(p) ? ", blok qalır" : ""}: ${p.net}: ${p.sebeb}`);
  if (ilk) d.qv = QAYDA_V;
  const yeni = poz.filter(p => !d.gorulen[p.acar]);
  bloklaraYaz(d, ac ? yeni.map(p => ({ ...p, blok: null })) : yeni, now);
  const deyisdi = ac || yeni.length || bil.length || ilk || evvel !== JSON.stringify(d.bloklar);
  if (deyisdi && !quru) await VB.yaz(env, d, sha, ac ? "Nəzarətçi: paylaşım əl ilə açıldı" : `Nəzarətçi: ${yeni.length} yeni pozuntu`, f);
  let link = "";
  if (yeni.length && !ac) {
    const x = xeberdarliq(yeni);
    log(`::error::${x.basliq}\n${x.metn}`);
    if (quru) log("nəzarətçi: quru rejim — issue və Telegram yazılmadı");
    else {
      link = await issueAc(env, x, f).catch(e => { log(`::warning::nəzarətçi: ${e.message}`); return ""; });
      log("nəzarətçi: Telegram xəbərdarlığı getmədi — sahibin istəyi ilə söndürülüb");
    }
  }
  if (quru) log(`nəzarətçi: quru rejim — dayan.json yazılmadı${deyisdi ? " (yazılacaqdı)" : ""}`);
  for (const b of VB.aktiv(d, now)) log(`nəzarətçi: aktiv blok — ${b.tip}${b.gun ? ` ${b.gun}` : ""}${VB.videoFasilesi(b) ? ` (təkrar yoxlama ${SAAT(b.yoxlaSonra)} Bakı vaxtından sonra)` : b.bitir ? ` (bitir ${SAAT(b.bitir)} Bakı)` : " (əl ilə açılır)"}: ${String(b.sebeb).slice(0, 160)}`);
  const saatH = saylar.instagram ? saatHesabati(postlar, now, { tam: true }) : null;
  const facebookH = saylar.facebook ? facebookHesabati(postlar, now) : null;
  const bosluq = bosluqHesabati(postlar, now, { oxundu: saylar });
  for (const h of [saatH, facebookH]) if (h) log("nəzarətçi: " + hesabatMetn(h));
  for (const b of bosluq.slice(0, 10)) log(`nəzarətçi: boşluq — ${SAAT(b.t)} «${String(b.basliq).slice(0, 80)}» ${b.yox.join(", ")}-da yoxdur ${b.link}`);
  const deq = num(env.VIDEO_FASILE_DEQ, FASILE.deq), vf = videoFasile(postlar, xetalar, now, { deq });
  // Bir şəbəkədə yeni video digərinin dayanmasını gizlətməsin.
  if (deq && bakuSaat(now) >= FASILE.saat[0] && bakuSaat(now) < FASILE.saat[1]) for (const net of ["facebook", "instagram"]) {
    if (!saylar[net]) continue;
    const son = vf.son[net], once = Math.floor((now / 1000 - son) / 60);
    if (!son || once >= deq) log("::warning::nəzarətçi: " + net + " — " + (son ? once + " dəqiqədir" : "son 24 saatda") + " video yoxdur");
  }
  let saglam = null;
  if (vf.qerar) log(`nəzarətçi: «video getmir» yoxlanmadı — ${vf.qerar}`);
  else if (quru) log(`nəzarətçi: quru rejim — «video getmir» issue-su ${vf.problem ? "açılardı" : "yoxdur"}`);
  else if (vf.problem || vf.yaxsi) {
    saglam = await SQ.bildir(env, { ad: "Video getmir", problem: vf.problem ? videoFasileMetn(vf, VB.aktiv(d, now), deq, gecOxu(env.VIDEO_STATE || ".sosial-video/state.json", now, deq)) : "",
      berpa: `Bərpa olundu: son video ${vf.deqOnce} dəqiqə əvvəl getdi.` }, f).catch(e => { log(`::warning::nəzarətçi: «video getmir» issue-su — ${e.message}`); return null; });
    if (vf.problem) log(`::warning::nəzarətçi: ${vf.deqOnce == null ? "24 saatdan çoxdur" : `${vf.deqOnce} dəqiqədir`} Instagram və Facebook-a video getmir${saglam ? ` (issue: ${saglam.hal})` : ""}`);
    else if (saglam?.hal === "baglandi") log(`nəzarətçi: «video getmir» issue-su bağlandı — son video ${vf.deqOnce} dəqiqə əvvəl`);
  }
  const say = postSayi(postlar);
  log(`nəzarətçi: ${say.video} video, ${say.diger} digər post oxundu; pozuntu ${poz.length}, yeni ${yeni.length}${ac ? " — əl ilə açıldı" : ""}${link ? `; ${link}` : ""}`);
  return { postlar, xetalar, saylar, poz, yeni, d, link, saatH, facebookH, bosluq, vf, saglam };
}
const normalKopya = d => VB.normal(JSON.parse(JSON.stringify(d)));

// --- Hesabatlar (blok və issue yoxdur; docs/sahib-video-qaydalari.md №17, №18, №20) -------------------------------------------------
// Hesablarda görünən videoların ümumi sayı və mətnə görə təxmini bölgü.
// Dəqiq 6/4 bölgüsü və sahibin tapşırıqları v2/ritm.cjs-də qəbzlərdən hesablanır.
// Azərbaycan videosu — düsturla eyni funksiya (az-movzu.cjs azMovzu; koordinator, 2026-12-06, «D»): mətndə Azərbaycan, onun şəhər, rayon
// və Bakı qəsəbəsi adı və ya rəhbərliyin adı (platformada yalnız mətn var: başlıq və gövdə).
const { AZ_YER, azMovzu } = require("./az-movzu.cjs");
const azMi = p => azMovzu({ basliq: p.basliq, govde: p.govde });
// Eyni saatlıq hədəf, hər şəbəkə üçün öz videoları. Hava da yerli xəbərdir.
function facebookHesabati(postlar, now = Date.now()) {
  return saatHesabati(postlar, now, { net: "facebook", tam: true });
}
function hesabatMetn(h) {
  const son = h.list.at(-1);
  const reels = h.net === "facebook" ? ` Reels ${h.reels24} (son 24 saat), növü məlum olmayan ${h.namelum24}.` : "";
  return `${h.ad} — saatlıq hədəf ${h.saatda.join("–")} video, yerli pay ${Math.round(TEZE_PAY * 100)}% (hava daxil). ` +
    `${h.list.length} tam saatdan ${h.azSaat} saat hədəfdən az, ${h.coxSaat} saat çox. Son tam saat ${son?.saat || "—"}, video ${son?.cem || 0}. ` +
    `Bakı günü ${h.gun}, video ${h.cem}, mətnə görə təxminən ${h.az} yerli, ${h.diger} digər. Son 24 saatda ${h.son24} video görünür.${reels}`;
}
function saatHesabati(postlar, now = Date.now(), { net = "instagram", saatda = [3, RITM[net]],
  az = Math.round(saatda[0]*TEZE_PAY), dunya = saatda[0]-az, tam = false } = {}) {
  const sec = Math.floor(now / 1000), saat = {};
  const videolar = postlar.filter(p => p.net === net && !p.sekil && p.tip !== "sekil" && p.t > sec - 86400 && p.t <= sec);
  const basla = gunBasi(now) / 1000, buGun = videolar.filter(p => p.t >= basla);
  const yerli = p => p.hava || azMi(p), sayAz = buGun.filter(yerli).length;
  // 24 saatlıq sorğunun iki natamam kənarını və gecəni hədəfə qatma.
  const son = Math.floor(sec / 3600) * 3600;
  if (tam) for (let t = Math.ceil((sec - 86400) / 3600) * 3600; t < son; t += 3600) {
    const d = new Date((t + 4 * 3600) * 1000);
    if (d.getUTCHours() < 8) continue;
    const k = d.toISOString().slice(0, 13).replace("T", " ") + ":00";
    saat[k] = { saat: k, cem: 0, az: 0, dunya: 0 };
  }
  for (const p of videolar) {
    const k = new Date(p.t * 1000 + 4 * 3600e3).toISOString().slice(0, 13).replace("T", " ") + ":00";
    if (tam && !saat[k]) continue;
    const s = saat[k] ||= { saat: k, cem: 0, az: 0, dunya: 0 };
    s.cem++; if (yerli(p)) s.az++; else s.dunya++;
  }
  const list = Object.values(saat).sort((a, b) => a.saat.localeCompare(b.saat));
  return { net, ad: net === "facebook" ? "Facebook" : "Instagram", saatda, gun: VB.bakuGun(now), son24: videolar.length, cem: buGun.length, az: sayAz, diger: buGun.length - sayAz,
    ...(net === "facebook" ? { reels24: videolar.filter(p => p.reel === true).length, namelum24: videolar.filter(p => p.reel == null).length } : {}),
    list, azSaat: list.filter(s => s.cem < saatda[0]).length, coxSaat: list.filter(s => s.cem > saatda[1]).length,
    dunyaCox: list.filter(s => s.dunya > dunya).length, azAz: list.filter(s => s.az < az).length };
}
// Hesabların seçimləri müstəqildir. Hər Instagram videosu Facebook-da gözlənilmir.
// YouTube yoxlaması üçün eyni video başlığın ilk 40 hərfi ilə tanınır.
const baslKey = s => VTK.adi(s).replace(/[^\p{L}\p{N}]+/gu, "").slice(0, 40);
function bosluqHesabati(postlar, now = Date.now(), { gecikmeS = 3 * 3600, oxundu } = {}) {
  if (!(oxundu ? oxundu.youtube : postlar.some(p => p.net === "youtube"))) return [];
  const sec = Math.floor(now / 1000), yt = new Set(postlar.filter(p => p.net === "youtube" && !p.sekil).map(p => baslKey(p.basliq)));
  const out = [];
  for (const p of postlar) {
    if (p.net !== "instagram" || p.sekil || p.tip === "sekil" || sec - p.t < gecikmeS || sec - p.t >= 86400) continue;
    if (!yt.has(baslKey(p.basliq))) out.push({ id: p.id, t: p.t, basliq: p.basliq, link: p.link, yox: ["youtube"] });
  }
  return out;
}

module.exports = { videoSaylari, postSayi, KINO_RE, kinoMu, kinoHokmu, kinoPozuntular, gecOxu, FASILE, videoFasile, videoFasileMetn, HEDD, SABIT, num, clean, hisseler, basliqOf, graphSiyahi, instagram, facebook, youtube, oxu, dhash, hamming, kadrIzi, izleriTap, eyniVideo,
  sonPostlar, QAYDA_V, AZ_YER, azMi, saatHesabati, facebookHesabati, bosluqHesabati, HAVA_RE, havaMi, novler, metaQebzleri, pozuntular, bloklaraYaz, xeberdarliq, issueAc, telegramYaz, BILINEN, isle };

if (require.main === module) {
  const fs = require("fs"), path = require("path");
  const cmd = process.argv[2] || "yoxla";
  (async () => {
    if (cmd === "topla") {
      // Fixture üçün: node paylasim-nezaret.cjs topla <gün> <fayl>
      const gun = num(process.argv[3], 7), file = process.argv[4] || "nezaret-postlar.json";
      const { postlar, xetalar } = await oxu(process.env, { pencereS: gun * 86400 });
      izleriTap(postlar, {}, { max: 5000 });
      fs.writeFileSync(file, JSON.stringify({ alindi: new Date().toISOString(), gun, xetalar, postlar: postlar.map(({ video, ...p }) => p) }, null, 1));
      console.log(`nəzarətçi: ${postlar.length} post yazıldı — ${file}`);
      return;
    }
    // Kadr izlərinin keşi (Actions keşi): media nömrəsi → iz; yalnız son 2 günün postları saxlanır.
    const kf = process.env.NEZARET_KES || ".nezaret/iz.json";
    let kes = {};
    try { kes = JSON.parse(fs.readFileSync(kf, "utf8")); } catch {}
    const r = await isle({ kes });
    const saxla = Object.fromEntries(r.postlar.filter(p => kes[p.id]).map(p => [p.id, kes[p.id]]));
    fs.mkdirSync(path.dirname(kf), { recursive: true });
    fs.writeFileSync(kf, JSON.stringify(saxla));
    if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `### Paylaşım nəzarətçisi\n\n${Object.entries(r.saylar).map(([net, s]) => net + " — " + s.video + " video, " + s.diger + " digər post").join("\n\n")}\n\nPozuntu ${r.poz.length}, yeni ${r.yeni.length}${r.link ? ` — ${r.link}` : ""}\n\n${r.poz.map(p => `- ${p.net}: ${p.sebeb}`).join("\n")}\n\n#### Hesabat (blok yox)\n\n${r.saatH ? hesabatMetn(r.saatH) : "Instagram hesabı oxunmayıb."}\n\n${r.facebookH ? hesabatMetn(r.facebookH) : "Facebook hesabı oxunmayıb."}\n\n| Şəbəkə | Bakı saatı | Video | Azərbaycan (təxmini) | Digər |\n|---|---|---:|---:|---:|\n${[r.saatH, r.facebookH].filter(Boolean).flatMap(h => h.list.map(s => `| ${h.ad} | ${s.saat} | ${s.cem} | ${s.az} | ${s.dunya} |`)).join("\n")}\n\nYouTube-da olmayan Instagram videosu (≥ 3 saat): ${r.bosluq.length}\n${r.bosluq.map(b => `- ${SAAT(b.t)} «${b.basliq}» — ${b.yox.join(", ")} yoxdur ${b.link}`).join("\n")}\n`);
    // Heç bir şəbəkə oxunmadısa iş qırmızıdır (nəzarətçi kor qalmasın).
    if (!r.postlar.length && r.xetalar.length) process.exitCode = 1;
  })().catch(e => { console.error(`::error::nəzarətçi: ${String(e?.stack || e).slice(0, 600)}`); process.exitCode = 1; });
}
