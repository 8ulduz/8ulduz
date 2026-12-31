#!/usr/bin/env node
// Sahibin Telegram əmrləri (koordinator, 2026-12-06: «sahib Claude sessiyası açıq olmayanda da video tapşırığı verə bilsin»).
// Sahib saytın botuna yazır; bot (izle.cjs-in getUpdates dövrəsi — tokenin yeganə istehlakçısı) onun mesajını bu modula ötürür:
//   1. Link (x.com/…/status/…, t.me/<kanal>/<nömrə>, instagram.com/reel/…) → sahibin bot növbəsi («sahib-novbe» budağı). sosial-video
//      onu .github/video-sahib.json ilə birləşdirib oxuyur (video-dunya.cjs sahibOxu, SAHIB_BOT_FAYL) — bütün qapılar və növbə qaydası ilə.
//   2. Ekran şəkli (Videolentin «Çox baxılan»ı və ya X tətbiqi) → Gemini (bir sorğu, alınmasa ikinci model) hesabı, izahı, baxış sayını
//      oxuyur; video Videolentin siyahılarında (canlı «live», saytın data/reels.json-u, sahibin siyahısı, main-in köhnə nüsxələri) axtarılır.
//   3. Sərbəst mətn (şikayət, yeni qayda) → GitHub issue «[sahib] …». Kod dəyişikliyini bot etmir — koordinator baxır.
//   /men — hər istifadəçiyə öz chat nömrəsi (sahib onu koordinatora deyir, koordinator Variables-a SAHIB_TELEGRAM yazır).
//   /novbe — sahibə növbədəki tapşırıqları göstərir.
// SAHIB_TELEGRAM boşdursa sahib rejimi bağlıdır: heç bir chat növbəyə və issue-ya yaza bilmir, mesajlar oxucu axını kimi işlənir.
// Qapılar bot yolu ilə yumşalmır: element yalnız ağ siyahıdakı sahələri daşıyır (sahibIcaze, dayan, tekrar, danisiq kimi sahələr yoxdur),
// qan qadağası, yad örtük, azyaşlı qapısı, 3 dəqiqə (176 s), Türkiyə payı, saatda 4 video, saytın qaydası (qırmızı xətt 2) qalır.
// X faylı X yazıçısının yolu ilədir (api.fxtwitter.com, açarsız, girişsiz — x_yazici.py best_mp4).
// Şəxsi, imzalı V2 əmri ilə konkret açıq keçid yoxlanır. Avtomatik mənbə siyahısı dəyişmir.
// .github/workflows/sahib-novbe.yml işinə dispatch edir; o iş elementi yenidən ağ siyahıdan keçirib budağa yazır və ya issue açır.
// Chat nömrələri açıq repoya düşmür: növbə faylında və issue-da yoxdur (yalnız izle-nin şifrəli vəziyyətində və Variables-da).
// Yalnız ortaq qayda və sorğu zamanı növbə oxuyucusu yüklənir (sosial-video.yml-in seyrək yükləməsi üçün yüngüldür): saytın qaydası çağırandan (izle.cjs loadApp) gəlir.
"use strict";
const fs = require("node:fs"), path = require("node:path"), crypto = require("node:crypto");

const ROOT = path.join(__dirname, "..", "..");
const BUDAQ = "sahib-novbe", FAYL_AD = "video-sahib.json";
const Axin = require("./video-axin.cjs");
const Yeniden = require("./sahib-yeniden.cjs");
const {SAHIB_MAX_S:MAX_S,SAHIB_CEHD,novbeHal}=Axin;
const SAXLA_GUN = 14;
const GEMINI_MESAJ = 2;         // bir ekran şəklinə ən çox 2 sorğu (birinci model cavab verməsə ikincisi)
const MAX_BITRATE = 1_000_000;
const UA = "Mozilla/5.0 (compatible; 8ulduz-bot; +https://8ulduz.az/)";
const LIVE = "https://raw.githubusercontent.com/8ulduz/8ulduz/live/m/";
const SAYT_REELS = "https://8ulduz.az/data/reels.json";
const GEMINI = "https://generativelanguage.googleapis.com/v1beta/models";
const LINK_YOX = "Linkini göndərin (X-də: Paylaş → Linki kopyala).";

const clean = s => String(s ?? "").replace(/\s+/g, " ").trim();
const qisa = (s, n = 90) => { const t = clean(s); return t.length > n ? `${t.slice(0, n - 1)}…` : t; };
const FOLD = { "ə": "e", "ı": "i", "ö": "o", "ü": "u", "ğ": "g", "ş": "s", "ç": "c" };
const katla = s => String(s || "").toLocaleLowerCase("az").replace(/[əıöüğşç]/g, ch => FOLD[ch]).normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/[^\p{L}\p{N}]+/gu, "");
const kokler = s => new Set(String(s || "").toLocaleLowerCase("az").replace(/[əıöüğşç]/g, ch => FOLD[ch]).normalize("NFKD").replace(/[̀-ͯ]/g, "")
  .split(/[^\p{L}\p{N}]+/u).filter(w => w.length >= 3).map(w => w.slice(0, 5)));
const bakuVaxt = now => new Date(now + 4 * 3600e3).toISOString().slice(0, 16).replace("T", " ");
const readJson = f => { try { return JSON.parse(fs.readFileSync(f, "utf8")); } catch { return null; } };

// --- Sahib kimdir --------------------------------------------------------------------------------------------------------------------
const sahibChat = (env = process.env) => { const s = String(env.SAHIB_TELEGRAM || "").trim(); return /^-?\d{3,20}$/.test(s) ? s : ""; };
const sahibdir = (msg, env = process.env) => Boolean(msg?.chat?.type === "private" && sahibChat(env) && String(msg.chat.id) === sahibChat(env));
const sekilDoc = msg => /^image\/(jpeg|png|webp)$/.test(String(msg?.document?.mime_type || ""));
const videoFayl = msg => msg?.video || msg?.video_note || (/^video\//i.test(msg?.document?.mime_type) ||
  /\.(mp4|mov|mkv|m4v|webm)$/i.test(msg?.document?.file_name) ? msg.document : null);
const emr = text => (/^\/([A-Za-z]+)(?:@\w+)?(?:\s|$)/.exec(String(text || "").trim()) || [])[1]?.toLowerCase() || "";

// Yeniləmə kimə gedir: "men" (hər kəs), "sahib" (yalnız SAHIB_TELEGRAM-ın şəxsi söhbəti) və ya null (izle.cjs handle — oxucu axını).
// Sahibin «/start», «/izlediklerim», «/dayandir» kimi əmrləri və düymələri (callback) oxucu axınında qalır.
const TECILI_RX = /^\/?t[əe]c[iı]l[iı](?:@\w+)?(?=[\s:!,.–—-]|$)/u;
const teciliEmr = s => TECILI_RX.test(String(s || "").trim().toLocaleLowerCase("az"));
const berpaEmri = msg => /^\/yeniden/i.test(String(msg?.text || msg?.caption || "").trim());
const novbeId = (it,env) => it.berpa ? Yeniden.acar(it,env) : String(it.id);
const oncelik = (it, now) => it.oncelik <= now && now - it.oncelik < 3600000 ? it.oncelik : 0;
function ayir(u, env = process.env) {
  const msg = u?.message;
  if (!msg || msg.chat?.type !== "private") return null;
  if (emr(msg.text) === "men") return "men";
  if (!sahibdir(msg, env)) return null;
  if (Array.isArray(msg.photo) && msg.photo.length || sekilDoc(msg) || videoFayl(msg)) return "sahib";
  if (typeof msg.text !== "string" || !clean(msg.text)) return null;
  if (msg.text.trim().startsWith("/")) return ["novbe","tesdiq","bax"].includes(emr(msg.text)) || teciliEmr(msg.text) || berpaEmri(msg) ? "sahib" : null;
  return "sahib";
}

// --- Linklər --------------------------------------------------------------------------------------------------------------------------
// Yalnız konkret paylaşım ünvanı. İzləmə parametrləri növbəyə düşmür.
function aciqLink(raw) {
  let u;
  try { u=new URL(raw); } catch { return null; }
  if(u.protocol!=="https:" || u.username || u.password || u.port) return null;
  const h=u.hostname.replace(/^(?:www|m)\./,""), p=u.pathname.replace(/\/$/,"");
  let link, ad, code;
  if(["youtube.com","youtu.be"].includes(h)) {
    code=h==="youtu.be"?p.slice(1):p==="/watch"?u.searchParams.get("v"):/^\/(?:shorts|embed|live)\/([^/]+)$/.exec(p)?.[1];
    if(!/^[\w-]{11}$/.test(code||""))return null;
    link="https://www.youtube.com/watch?v="+code; ad="YouTube";
  } else if(["tiktok.com","vm.tiktok.com","vt.tiktok.com"].includes(h)) {
    if(h==="tiktok.com" ? !/^\/(?:@[\w.-]{1,40}\/video\/\d{6,25}|t\/[\w-]{4,60})$/.test(p) : !/^\/[\w-]{4,60}$/.test(p))return null;
    ad="TikTok";link="https://"+(h==="tiktok.com"?"www.":"")+h+p;
  } else if(h==="facebook.com" || h==="fb.watch") {
    const id=u.searchParams.get("v");
    if(h==="fb.watch" && /^\/[\w-]{4,60}$/.test(p))link="https://fb.watch"+p;
    if(h==="facebook.com" && /^\/(?:watch|video\.php)$/.test(p) && /^\d{5,25}$/.test(id||""))link="https://www.facebook.com/watch/?v="+id;
    if(h==="facebook.com" && /^\/(?:reel\/\d{5,25}|[\w.-]{1,80}\/videos\/\d{5,25}|share\/[rv]\/[\w-]{4,60})$/.test(p))link="https://www.facebook.com"+p+"/";
    if(!link)return null;
    ad="Facebook";
  } else return null;
  return {tur:"aciq",link,n:ad,id:"web-"+crypto.createHash("sha256").update(link).digest("hex").slice(0,32)};
}
function linkler(text) {
  const out = [], s = String(text || "");
  for (const m of s.matchAll(/(?<![\w.-])(?:https?:\/\/)?(?:www\.|mobile\.|m\.)?(?:x|twitter|fxtwitter|vxtwitter|fixupx)\.com\/([A-Za-z0-9_]{1,20})\/status(?:es)?\/(\d{5,25})\b/gi))
    out.push({ tur: "x", a: m[1].toLowerCase() === "i" ? "" : m[1], id: m[2] });
  for (const m of s.matchAll(/(?<![\w.-])(?:https?:\/\/)?(?:www\.|mobile\.|m\.)?(?:x|twitter)\.com\/i\/web\/status\/(\d{5,25})\b/gi)) out.push({ tur: "x", a: "", id: m[1] });
  // assets/lent.js shareLink: X videosunun açarı orijinal paylaşımın nömrəsidir.
  for (const m of s.matchAll(/(?<![\w.-])(?:https?:\/\/)?(?:www\.)?8ulduz\.az\/(?:#\/videolent\?r=|xeber\/)([a-f0-9]{16}|\d{5,25})\b/gi))
    out.push(m[1].length === 16 ? { tur: "xeber", kod: m[1] } : { tur: "x", a: "", id: m[1] });
  for (const m of s.matchAll(/(?:https?:\/\/)?t\.me\/(?:s\/)?([A-Za-z][A-Za-z0-9_]{3,31})\/(\d{1,10})/gi)) out.push({ tur: "tg", kanal: m[1], post: m[2] });
  for (const m of s.matchAll(/(?:https?:\/\/)?(?:www\.)?instagram\.com\/(?:([A-Za-z0-9_.]{1,30})\/)?(?:reels?|p|tv)\/([A-Za-z0-9_-]{5,40})/gi)) out.push({ tur: "ig", hesab: m[1] || "", kod: m[2] });
  for (const m of s.matchAll(/(?<![\w.@/-])(?:https?:\/\/)?(?:www\.|m\.)?(youtube\.com|youtu\.be|tiktok\.com|vm\.tiktok\.com|vt\.tiktok\.com|facebook\.com|fb\.watch)\/\S+/gi)) {
    const raw=m[0].replace(/[),.!\]]+$/g,"");
    out.push(aciqLink(/^https?:/i.test(raw)?raw:"https://"+raw) || { tur:"yox",host:m[1].toLowerCase() });
  }
  const seen = new Set();
  return out.filter(l => {
    const key = l.tur === "x" ? l.id : JSON.stringify(l);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
function mesajLinkleri(msg) {
  const urls = [...(msg.entities || []), ...(msg.caption_entities || [])]
    .filter(e => e.type === "text_link" && typeof e.url === "string").map(e => e.url);
  // Telegram-da izah birbaşa linkə bitişə bilər. Bir neçə videoya eyni izahı aid etmə.
  const body = [msg.text, msg.caption].join("\n").replace(/(?=https?:\/\/)/gi, " ");
  const links = linkler([body, ...urls].join("\n"));
  if (links.length === 1 && !msg.forward_origin && !msg.forward_date) {
    let note = ozSetri(body.replace(/https?:\/\/\S+|(?:^|\s)(?:www\.|mobile\.|m\.)?(?:(?:x|twitter|fxtwitter|vxtwitter|fixupx|instagram|youtube|(?:vm\.|vt\.)?tiktok|facebook)\.com|youtu\.be|fb\.watch|8ulduz\.az|t\.me)\/\S+/gi, " "));
    const cmd = TECILI_RX.exec(note.toLocaleLowerCase("az"));
    if (cmd) note = note.slice(cmd[0].length).replace(/^[\s:!,.–—-]+/u, "");
    if (/[\p{L}\p{N}]/u.test(note)) links[0].sahibMetni = note.slice(0, 600);
  }
  return links;
}

// X yazıçısının mp4 seçimi (x_yazici.py best_mp4, video-x-isti.cjs mp4): bitrate ≤ 1 Mbit/s olanların ən yaxşısı.
function mp4(video) {
  let best = null;
  for (const f of video?.formats || []) {
    const u = String(f?.url || ""), r = f?.bitrate;
    if (f?.container === "mp4" && Number.isInteger(r) && r > 0 && r <= MAX_BITRATE && /^https:\/\/video\.twimg\.com\/[^\s]+\.mp4(\?[^\s]*)?$/.test(u) && (!best || r > best[0])) best = [r, u];
  }
  if (best) return best[1];
  const u = String(video?.url || "");   // formats yoxdursa FxTwitter-in öz seçimi (yalnız video.twimg.com mp4)
  return /^https:\/\/video\.twimg\.com\/[^\s]+\.mp4(\?[^\s]*)?$/.test(u) ? u : "";
}

// Şəxsi videonun özü, file_id, izahı və çat nömrəsi açıq növbəyə yazılmır.
// Nömrə hər bot və sahib üçün ayrıdır. Şifrəni yalnız əsas video prosesi açır.
const TG_VIDEO_MAX = 20 * 1024 * 1024;
const TG_ID = /^tgfile-[0-9a-f]{32}$/;
const TG_ENC = /^[a-zA-Z0-9_-]{40,8192}$/;
function videoAcar(env) {
  if (!sahibChat(env) || !env.TELEGRAM_BOT_TOKEN) throw Error("Telegram bağlantısı yoxdur");
  return crypto.hkdfSync("sha256", env.TELEGRAM_BOT_TOKEN, "8ulduz-tg-video-v1", sahibChat(env), 32);
}
// Yalnız bir video üçün sahibin öz yazdığı ilk mətn sətri.
// Link, istifadəçi adı və bot əmri paylaşımın başlığı deyil.
function ozSetri(text) {
  const s=String(text || "").split(/\r?\n/).map(line=>{
    const t=clean(line.replace(/(?:https?:\/\/|www\.|t\.me\/)\S+|\S*@\S+/giu," "));
    const cmd=TECILI_RX.exec(t.toLocaleLowerCase("az"));
    return cmd ? t.slice(cmd[0].length).replace(/^[\s:!,.–—-]+/u,"") : t;
  }).find(t=>/[\p{L}\p{N}]/u.test(t) && !/^\//.test(t));
  return s || "";
}
// Linkin mənbə mətni əvvəlki kimi ayrıca saxlanır. Şəxsi başlıq
// növbəyə yalnız şifrəli, video ID-si ilə bağlanmış şəkildə yazılır.
function basliqBagla(id,text,env) {
  const iv=crypto.randomBytes(12), c=crypto.createCipheriv("aes-256-gcm",videoAcar(env),iv);
  c.setAAD(Buffer.from("basliq|"+id));
  const body=Buffer.concat([c.update(text,"utf8"),c.final()]);
  return Buffer.concat([iv,c.getAuthTag(),body]).toString("base64url");
}
function basliqAc(it,env) {
  if (!it.basliqEnc) return "";
  const b=Buffer.from(it.basliqEnc,"base64url");
  const d=crypto.createDecipheriv("aes-256-gcm",videoAcar(env),b.subarray(0,12));
  d.setAAD(Buffer.from("basliq|"+it.id));
  d.setAuthTag(b.subarray(12,28));
  return Buffer.concat([d.update(b.subarray(28)),d.final()]).toString("utf8");
}
const videoId = (key, unique) => "tgfile-" + crypto.createHmac("sha256", key).update(String(unique)).digest("hex").slice(0, 32);
function videoElement(ctx, msg) {
  const v = videoFayl(msg);
  if (!sahibdir(msg, ctx.env) || msg.from?.is_bot !== false || String(msg.from.id) !== sahibChat(ctx.env))
    return { xeta: "Videonu öz hesabınızdan botun şəxsi çatına göndərin." };
  if (!v?.file_id || !v.file_unique_id) return { xeta: "Telegram videonun faylını tanımadı." };
  if (v.file_size > TG_VIDEO_MAX) return { xeta: "Video 20 MB-dan böyükdür. Daha kiçik fayl və ya orijinal paylaşımın linkini göndərin." };
  try {
    const key = videoAcar(ctx.env), id = videoId(key, v.file_unique_id);
    const iv = crypto.randomBytes(12), c = crypto.createCipheriv("aes-256-gcm", key, iv);
    c.setAAD(Buffer.from(id));
    const caption = msg.forward_origin || msg.forward_date ? "" : ozSetri(msg.caption);
    const cut = TECILI_RX.exec(caption.toLocaleLowerCase("az"));
    const data = JSON.stringify({ file: v.file_id, caption: (cut ? caption.slice(cut[0].length).replace(/^[\s:!,.–—-]+/u, "") : caption).slice(0,600) });
    const sealed = Buffer.concat([c.update(data, "utf8"), c.final()]);
    const tgenc = Buffer.concat([iv, c.getAuthTag(), sealed]).toString("base64url");
    if (!TG_ENC.test(tgenc)) return { xeta: "Faylın məlumatları növbəyə sığmadı. İzahı qısaldıb göndərin." };
    return { item: { id, tur: "tgfile", tgenc, gelib: new Date(ctx.now()).toISOString() } };
  } catch { return { xeta: "Videonu təhlükəsiz saxlamaq alınmadı. Fayl növbəyə düşmədi." }; }
}
async function telegramVideoAl(it, { env = process.env, fetch: f = globalThis.fetch, file }) {
  const xeta = (sebeb, qati = false) => ({ ok: false, sebeb, qati });
  let key, data;
  try {
    if (it?.tur !== "tgfile" || !TG_ID.test(it.id) || !TG_ENC.test(it.tgenc)) throw Error();
    key = videoAcar(env);
    const b = Buffer.from(it.tgenc, "base64url"), d = crypto.createDecipheriv("aes-256-gcm", key, b.subarray(0,12));
    d.setAAD(Buffer.from(it.id));
    d.setAuthTag(b.subarray(12,28));
    data = JSON.parse(Buffer.concat([d.update(b.subarray(28)), d.final()]));
    if (!data?.file) throw Error();
  } catch { return xeta("Şəxsi videonun məlumatı yoxlanmadı.", true); }
  const base = "https://api.telegram.org/", bot = "bot" + env.TELEGRAM_BOT_TOKEN + "/";
  const boyuk = () => xeta("Video Telegram-ın 20 MB endirmə həddini keçir.", true);
  try {
    const r = await f(base + bot + "getFile", { method:"POST", redirect:"error", signal:AbortSignal.timeout(12000),
      headers:{"content-type":"application/json"}, body:JSON.stringify({file_id:data.file}) });
    const j = await r.json().catch(() => null), v = j?.result;
    if (v?.file_size > TG_VIDEO_MAX || /too big/i.test(j?.description || "")) return boyuk();
    if (!r.ok || !j?.ok || !v?.file_path) return xeta("Telegram fayl ünvanını vermədi.", r.status === 400);
    if (typeof v.file_path !== "string" || !v.file_path.split("/").every(s => /^[A-Za-z0-9_-][A-Za-z0-9_.-]*$/.test(s)) ||
        (v.file_unique_id && videoId(key, v.file_unique_id) !== it.id)) return xeta("Telegram faylı tapşırıqla uyğun gəlmir.", true);
    const raw = await f(base + "file/" + bot + v.file_path, { redirect:"error", signal:AbortSignal.timeout(45000) });
    if (!raw.ok || !raw.body) return xeta("Telegram videosu endirilmədi.");
    if (Number(raw.headers?.get("content-length")) > TG_VIDEO_MAX) { await raw.body.cancel(); return boyuk(); }
    const chunks = [];
    let total = 0;
    for await (const chunk of raw.body) {
      total += chunk.length;
      if (total > TG_VIDEO_MAX) return boyuk();
      chunks.push(chunk);
    }
    if (!total || (v.file_size && Number(v.file_size) !== total)) return xeta("Telegram videosu natamam endirildi.");
    const video = Buffer.concat(chunks);
    fs.writeFileSync(file, video, { mode: 0o600 });
    return { ok:true, caption:data.caption, hash:crypto.createHash("sha256").update(video).digest("hex") };
  } catch { return xeta("Telegram videosunu endirmək alınmadı."); }
}

// --- Növbə faylı ---------------------------------------------------------------------------------------------------------------------
// Bot elementinin sahələri (ağ siyahı). sahibIcaze, dayan, tekrar, danisiq, kadrCumle, tr kimi qapı sahələri bot yolu ilə yazılmır.
const SAHELER = ["id", "a", "n", "u", "t", "v", "m", "c", "src", "fx", "dur", "link", "tur", "gelib", "qeyd"];
function elementTemiz(it) {
  const e = adiElement(it);
  if (!e || !Object.hasOwn(it,"berpa")) return e;
  const berpa = Yeniden.forma(it);
  return berpa ? {...e,berpa} : null;
}
function adiElement(it) {
  if (!it || typeof it !== "object") return null;
  if (it.tur === "tgfile") {
    if (typeof it.id !== "string" || typeof it.tgenc !== "string" || !TG_ID.test(it.id) || !TG_ENC.test(it.tgenc) || !Number.isFinite(Date.parse(it.gelib))) return null;
    return { id: it.id, tur: "tgfile", tgenc: it.tgenc, gelib: new Date(it.gelib).toISOString(), bot: 1,
      ...(Number.isSafeInteger(it.oncelik) && it.oncelik > 0 ? { oncelik: it.oncelik } : {}) };
  }
  const o = {};
  for (const k of SAHELER) if (it[k] != null && it[k] !== "") o[k] = typeof it[k] === "string" ? String(it[k]).slice(0, k === "src" ? 600 : 420) : it[k];
  if (typeof it.basliqEnc==="string" && /^[a-zA-Z0-9_-]{39,4096}$/.test(it.basliqEnc)) o.basliqEnc=it.basliqEnc;
  o.bot = 1;
  if (Number.isSafeInteger(it.oncelik) && it.oncelik > 0) o.oncelik = it.oncelik;
  const x = /^\d{5,25}$/.test(String(o.id || "")) && !o.tur;
  const k = o.tur === "kanal" && /^(tg|ig)-[A-Za-z0-9_.-]{2,80}$/.test(String(o.id || "")) && /^https:\/\/(t\.me|www\.instagram\.com)\//.test(String(o.link || ""));
  if(o.tur==="aciq"){
    const a=aciqLink(o.link);
    if(!a || a.id!==o.id || a.link!==o.link || a.n!==o.n || o.u || !Number.isFinite(Date.parse(o.gelib)))return null;
    return o;
  }
  return x || k ? o : null;
}
const bosNovbe = () => ({ qeyd: "Sahibin Telegram botu ilə verdiyi tapşırıqlar (sahib-bot.cjs). sosial-video .github/video-sahib.json ilə birləşdirib oxuyur; qapılar eynidir.", items: [] });
// «tekrar» siyahısı: sahib rədd olunmuş elementi yenidən göndərəndə (elaveEt) yazılır — video işi həmin elementin köhnə rədd qeydini sıfırlayır
// (video-dunya.cjs sahibOxu/sahibGiris). Yalnız sayğacı sıfırlayır: qapılar yumşalmır, element yenidən bütün qapılardan keçir; paylaşılmış
// element təkrar paylaşılmır (tekrarBot). Format: [{ id, tekrar: ISO vaxt }], ən çox TEKRAR_MAX.
const TEKRAR_MAX = 50;
const tekrarTemiz = l => (Array.isArray(l) ? l : []).filter(x => x && /^(\d{5,25}|(?:tg|ig)-[A-Za-z0-9_.-]{2,80})$/.test(String(x.id || "")) && Number.isFinite(Date.parse(x.tekrar))).map(x => ({ id: String(x.id), tekrar: new Date(Date.parse(x.tekrar)).toISOString() })).slice(-TEKRAR_MAX);
// Keçid vaxtı işləyən köhnə video işi u/url oxuyur. Yeni X sifarişinin ünvanını yalnız
// yeni iş oxusun. Botun daxilində və dispatch-da adi u sahəsi saxlanır.
function budaqElement(it) {
  const e = elementTemiz(it?.v2u && !it.tur ? { ...it, u:it.v2u } : it);
  // Zədələnmiş imza sonrakı yazıda imzasız tarixi qeydə çevrilməsin.
  if (e && Object.hasOwn(it,"imza")) e.imza = typeof it.imza === "string" && /^[a-f0-9]{64}$/.test(it.imza) ? it.imza : "";
  return e;
}
// Sahibin şəxsiyyətini bot təsdiqləyir. Növbəni yazan işdə nə Telegram
// açarı, nə də çat nömrəsi var. İmza ağ siyahıdakı bütün sahələrə aiddir.
// Eyni X ünvanı yazıda v2u, oxunanda u olur.
function sahibImza(it, env) {
  const key = crypto.hkdfSync("sha256", env.TELEGRAM_BOT_TOKEN, "8ulduz-sahib-novbe-v1", sahibChat(env), 32);
  return crypto.createHmac("sha256",key).update(JSON.stringify(elementTemiz(it))).digest("hex");
}
function imzaliElement(it, env) {
  if (!it?.imza || !sahibChat(env) || !env.TELEGRAM_BOT_TOKEN) return null;
  const e = budaqElement(it);
  if (!e?.imza || !crypto.timingSafeEqual(Buffer.from(e.imza),Buffer.from(sahibImza(e,env)))) return null;
  if (e.berpa && !Yeniden.yoxla(e,env)) return null;
  return elementTemiz(e);
}
function budaqMetni(data, basla, v2Id) {
  return { ...data, items:data.items.map(it => {
    const yeni = v2Id.has(it.id) || Date.parse(it.gelib) >= basla || it.oncelik >= basla;
    if (it.tur || !it.u || !yeni) return it;
    const { u, ...qalan } = it;
    return { ...qalan, v2u:u };
  }) };
}
// Yalnız budaqdan artıq oxunmuş qeyd tamamlanmış ola bilər. Dispatch üçün elementTemiz həmişə bu işarəni atır.
const istisnaTemiz = l => require("./video-eman.cjs").istisnaTemiz(l);
const novbeTemiz = j => ({ ...bosNovbe(), items: (Array.isArray(j?.items) ? j.items : []).map(it => {
  const e = budaqElement(it);
  if (e && it.edildi === 1) e.edildi = 1;
  if (e && it.dayan) e.dayan = 1;
  return e;
}).filter(Boolean), ...(Array.isArray(j?.arxiv) ? {arxiv:j.arxiv.map(budaqElement).filter(Boolean).slice(-50)} : {}), ...(tekrarTemiz(j?.tekrar).length ? { tekrar: tekrarTemiz(j.tekrar) } : {}), ...(istisnaTemiz(j?.istisna).length ? { istisna: istisnaTemiz(j.istisna) } : {}) });

const GIT_ENV = { GIT_AUTHOR_NAME: "8ulduz-bot", GIT_AUTHOR_EMAIL: "bot@8ulduz.az", GIT_COMMITTER_NAME: "8ulduz-bot", GIT_COMMITTER_EMAIL: "bot@8ulduz.az" };
function gitRunner(cwd = ROOT) {
  const { execFileSync } = require("node:child_process");
  return (args, input) => String(execFileSync("git", args, { cwd, input, encoding: "utf8", stdio: ["pipe", "pipe", "pipe"], env: { ...process.env, ...GIT_ENV }, timeout: 60000 })).trim();
}
// Budaq tarixçəsizdir (x-novbe kimi): hər yazı içində yalnız video-sahib.json olan valideynsiz commit, --force-with-lease ilə.
function budaqNovbe(git, budaq = BUDAQ, basla = Date.parse(process.env.VIDEO_SAHIB_BASLA)) {
  // Təkrar işi keçid dəyişəni olmadan da mövcud ünvanın formasını qorumalıdır.
  let v2Id = new Set();
  return {
    oxu() {
      const tip = (git(["ls-remote", "--heads", "origin", `refs/heads/${budaq}`]) || "").split(/\s+/)[0] || "";
      if (!tip) return { tip: "", data: bosNovbe() };
      git(["fetch", "-q", "--depth", "1", "origin", `+refs/heads/${budaq}:refs/remotes/origin/${budaq}`]);
      const data = JSON.parse(git(["show", `refs/remotes/origin/${budaq}:${FAYL_AD}`]));
      v2Id = new Set((Array.isArray(data?.items) ? data.items : []).filter(x => x?.v2u).map(x => x.id));
      return { tip, data: novbeTemiz(data) };
    },
    yaz(data, tip) {
      const blob = git(["hash-object", "-w", "--stdin"], `${JSON.stringify(budaqMetni(data,basla,v2Id), null, 1)}\n`);
      const tree = git(["mktree"], `100644 blob ${blob}\t${FAYL_AD}\n`);
      const commit = git(["commit-tree", tree, "-m", "Sahibin bot növbəsi"]);
      try { git(["push", "-q", `--force-with-lease=refs/heads/${budaq}:${tip}`, "origin", `${commit}:refs/heads/${budaq}`]); return true; } catch { return false; }
    },
  };
}

// Sahibin repodakı siyahısı (.github/video-sahib.json) və sosial-video-nun növbə qeydləri (state.sq; keşdən, yalnız oxunur).
const repoSiyahi = ctx => (readJson(path.join(ctx.root, ".github", FAYL_AD))?.items || []).filter(x => x && x.id);
const sqOf = ctx => ctx.canliSq || readJson(ctx.env.SAHIB_SV_STATE || path.join(ctx.root, ".sosial-video", "state.json"))?.sq || {};
const adlar = { facebook: "Facebook", instagram: "Instagram", youtube: "YouTube", tiktok: "TikTok (qaralama)", telegram: "Telegram (@sekkizulduz_az)" };
const netAd = nets => String(nets || "").split("+").filter(Boolean).map(n => adlar[n] || n).join(", ");
const v2Aktiv = env => env.GITHUB_REF === "refs/heads/main" && env.GITHUB_REPOSITORY === "8ulduz/8ulduz" && !!env.GH_TOKEN;
// V2 işi öz növbəsini oxuyur. Jurnal gecikəndə köhnə paylaşım işinə keçmək olmaz.
const v2Qurulub = env => env.GITHUB_REF === "refs/heads/main" && env.GITHUB_REPOSITORY === "8ulduz/8ulduz" &&
  Number.isFinite(Date.parse(env.VIDEO_SAHIB_BASLA));
async function v2Oxu(ctx) {
  if (!v2Aktiv(ctx.env)) return null;
  try {
    const r = await ctx.fetch("https://api.github.com/repos/8ulduz/8ulduz/contents/.github/video-v2-hal.json?ref=video-v2-durum", {
      headers: { authorization: "Bearer " + ctx.env.GH_TOKEN, accept: "application/vnd.github+json", "user-agent": UA },
      redirect:"error", signal:AbortSignal.timeout(4000)
    });
    if (!r.ok) return null;
    const data = JSON.parse(Buffer.from((await r.json()).content,"base64"));
    if (!Array.isArray(data?.posted)) return null;
    return data;
  } catch { return null; }
}
// Lentdə tg-Kanal/123, botda tg-kanal-123 olur. Instagram kodu hərfə həssasdır.
function botId(id) {
  const tg = /^tg-([a-z][a-z0-9_]{3,31})[/-](\d{1,10})$/i.exec(id);
  if (tg) return "tg-" + tg[1].toLowerCase() + "-" + tg[2];
  return /^(?:\d{5,25}|berpa-[a-f0-9]{32}|(?:tg|ig|tgfile|web)-[\w.-]{2,80})$/.test(id) ? String(id) : "";
}
function jurnalQeydleri(p) {
  const id = botId(p?.id), alias = botId(p?._avtoId);
  if (!id) return [];
  const q = [{ ...p, id }];
  if (alias && alias !== id && id.startsWith("ig-") && alias.startsWith("ig-")) q.push({ ...p,id:alias });
  // Təkrar videonun qəbzi əsas linkin cavabında da görünür: jurnal qısadır,
  // əsas paylaşım oradan daha tez düşür və düymə təklif olunmurdu.
  const asli = p.nets?.length ? botId(p.berpaAsli) : "";
  if (asli && asli !== id) q.push({ ...p,id:asli });
  return q;
}
// V2 yükləmədən əvvəl də posted-ə rezerv yazır. Yalnız şəbəkənin qəbzi çatdırılma sübutudur.
function v2Qeyd(data, evvel, now, basla) {
  const sq = Object.fromEntries(Object.entries(evvel).filter(([, e]) => e?.s && e.nets).map(([id,e])=>[botId(id)||id,e]));
  const kecid = new Set();
  const bitdi = new Set((Array.isArray(data.sahibBitdi) ? data.sahibBitdi : []).map(botId).filter(Boolean));
  for (const p of [...(Array.isArray(data.evvel) ? data.evvel : []), ...data.posted].flatMap(jurnalQeydleri)) {
    if (p.nov === "sahib" && p.proses == null && p.t > 0 && p.t*1000 < basla &&
        Array.isArray(p.nets) && !p.nets.length && bitdi.has(p.id)) {
      kecid.add(p.id);
      continue;
    }
    const old = sq[p.id] || {};
    const nets = Array.isArray(p.nets) ? p.nets.filter(n => Object.hasOwn(adlar,n)) : [];
    if (nets.length) {
      const all = [...new Set([...String(old.nets || "").split("+").filter(Boolean), ...nets])];
      const itib = Object.keys(p.cehdVaxt || {}).filter(n=>!nets.includes(n));
      const tg=p.qebzYoxla?.telegram;
      const kanaldaYox=!all.includes("telegram") && tg?.hal==="kanalda_yox" && tg.cehd>0 && tg.cehd===p.cehdVaxt?.telegram;
      sq[p.id] = { s: 1, nets: all.join("+"), t:p.t, v2:true, son:Math.max(old.son || 0,p.bitdi || 0,...Object.values(p.vaxt || {})), ...(itib.length && {itib}), ...(kanaldaYox && {kanaldaYox}) };
    } else if (!old.s) {
      const canli = p.proses && now - Number(p.t)*1000 < 900000
        ? "Hesablara göndərilir. Hələ qəbul cavabı yoxdur."
        : "Göndəriş üçün ayrılıb. Heç bir hesab qəbulu təsdiqləməyib.";
      sq[p.id] = { t:p.t, v2:true, canli };
    }
  }
  for (const id of bitdi) {
    if (!sq[id] && !kecid.has(id)) sq[id] = { v2:true, bagli:true, canli:"Növbə bağlanıb. Hesab cavabı jurnalda yoxdur." };
  }
  return sq;
}
const bitdiMetn = "Tapşırıq bağlanıb. Hesab cavabı jurnalda yoxdur.";
const statusMetn = (e, ctx) => e?.v2 ? (e.s ? "Qəbul edən hesablar — " + netAd(e.nets) +
  (e.kanaldaYox ? "\nTelegram kanalında iki yoxlamada da tapılmadı. Təkrar göndərilmədi." : "") : e.canli) : novbeHal(e || {},ctx.now(),ctx.state.sahib?.icaze);
// Təcili əmr yalnız keçici rəddi və ya köhnə SI hökmünü açır. Paylaşım və sərt qadağa qorunur.
function teciliTekrar(e, vaxt) {
  return Boolean(e && !e.s && !e.nets && !e.p && e.t > 0 && Math.floor(vaxt/1000) > e.t &&
    (String(e.sebeb).startsWith("video süni intellektlə hazırlanıb") ||
     (!e.qati && e.n >= SAHIB_CEHD && !e.bizim && e.sebeb)));
}
function gozleyir(it, sq, v2) {
  const e = sq?.[String(it.id)] || {};
  if (it.edildi || e.bagli) return false;
  return !e.s && (!Axin.bagli(e) || teciliTekrar(e,it.oncelik)) && (v2 || !(Number(it.dur) > MAX_S)) && !it.dayan;
}
// Keçidin vaxtını video işi ilə eyni yerdən götür. İlk mənbənin yaşı (it.t) sahibin tapşırıq vaxtı deyil.
function kecmis(ctx, it, data) {
  const basla = Date.parse(ctx.env.VIDEO_SAHIB_BASLA), gelib = Date.parse(it.gelib);
  if (!Number.isFinite(basla) || !Number.isFinite(gelib) || gelib >= basla) return false;
  return !(it.oncelik >= basla || Date.parse(it.tekrar) >= basla ||
    data.tekrar?.some(t => String(t.id) === String(it.id) && Date.parse(t.tekrar) >= basla));
}
// Canlı göstərici varsa yalnız sahibin bot növbəsi göstərilir.
function gozleyenler(ctx, data) {
  const sq = sqOf(ctx), repo = ctx.v2 ? [] : repoSiyahi(ctx), ids = new Set(repo.map(x => String(x.id)));
  const now = ctx.now(), vaxt = new Map(data.items.map(x => [String(x.id), oncelik(x, now)]));
  return [...repo.map(x => ({ ...x, oncelik: vaxt.get(String(x.id)) })), ...data.items.filter(x => !ids.has(String(x.id)))]
    .filter(x => !kecmis(ctx,x,data) && gozleyir(x, sq, ctx.v2))
    .sort((a,b) => oncelik(b, now) - oncelik(a, now) || Number(Boolean(b.bot)) - Number(Boolean(a.bot)));
}
// Yazı (2026-12-03 auditi: sirri olan iş repoya yazmır — tests/veziyyet.test.cjs): bot işi (izle.yml, Telegram tokeni) budağı yalnız
// oxuyur, elementi və issue-nu sirrsiz «sahib-novbe.yml» işinə dispatch ilə ötürür (actions: write). O iş elementi yenidən ağ siyahıdan
// keçirir və budağa yazır. Bot dispatch-dan sonra budağı dəqiqədə bir yoxlayır (tesdiq): element 10 dəqiqədə görünməsə sahibə yazır.
const TESDIQ_DEQ = 10;
// İsti video işi növbəni hər dövrədə yeniləyir. İş yoxdursa cədvəli gözləmədən başlat.
async function videoBaslat(ctx) {
  if (ctx.v2) return; // İşləyən V2 dövrəsi özü oxuyur, köhnə iş yeni tapşırıq almır.
  if (!ctx.env.GH_TOKEN || ctx.env.SAHIB_BOT === "0" || ctx.now() - (ctx.videoSorgu || 0) < 60000) return;
  ctx.videoSorgu = ctx.now();
  const yol = "/actions/workflows/sosial-video.yml";
  const r = await ghApi(ctx, "GET", yol + "/runs?branch=main&per_page=20");
  if (r.j?.workflow_runs?.some(x => x.status !== "completed" && x.event !== "pull_request")) return;
  const w = await ghApi(ctx, "POST", yol + "/dispatches", { ref: "main", inputs: { tur: "avtomatik", paylas: "true" } });
  if (!w.ok) ctx.log("Botun video işi başlamadı, növbəni cədvəl yoxlayacaq");
}
async function gonder(ctx, inputs) {
  const r = await ghApi(ctx, "POST", "/actions/workflows/sahib-novbe.yml/dispatches", { ref: ctx.env.SAHIB_REF || "main", inputs });
  if (r.ok && inputs.tur === "tekrar") await videoBaslat(ctx);
  return r.ok;
}
const emrVaxti = it => Math.max(Date.parse(it?.gelib) || 0, Number(it?.oncelik) || 0);
// → { n: növbədəki yeri, var: artıq var idimi } və ya { xeta }.
async function elaveEt(ctx, item, chat, snapshot) {
  if (item.berpa) return {xeta:"Yenidən paylaşım üçün ayrıca /yeniden əmri lazımdır."};
  let r;
  try { r = snapshot || ctx.novbe.oxu(); } catch (e) { return { xeta: `növbə budağı oxunmadı (${qisa(e?.message || e, 80)}) — bir az sonra yenidən göndərin` }; }
  // Bu işdə göndərilib, budaqda hələ görünməyən elementlər də sayılır (ikinci dəfə göndərilmir).
  const adi = r.data.items.filter(x=>!x.berpa);
  const data = { ...r.data, items: [...adi, ...ctx.gonderilen.filter(x => !x.berpa && !adi.some(y => String(y.id) === String(x.id)))] };
  const yer = d => { const g = gozleyenler(ctx, d), k = g.findIndex(x => String(x.id) === String(item.id)); return k >= 0 ? k + 1 : 0; };
  const eyni = x => !x.berpa && String(x.id) === String(item.id);
  const repo = repoSiyahi(ctx).find(eyni);
  const kohne = data.items.find(eyni) || (!ctx.v2 && repo);
  const hal = sqOf(ctx)[String(item.id)];
  if (hal?.v2) return { veziyyet: statusMetn(hal,ctx) };
  if (ctx.v2 && hal?.s && hal.nets) return { veziyyet: statusMetn({...hal,v2:true},ctx) };
  if (kohne?.edildi || ctx.v2 && repo?.edildi) return { veziyyet: bitdiMetn };
  if (ctx.v2 && (repo?.dayan || kohne?.dayan || item.dayan)) return { xeta:"Sahibin qərarı ilə dayandırılmış video yenidən açılmadı." };
  // Repodakı tarixi siyahı mənbə məlumatıdır. Yalnız sahibin bu yeni əmri növbəyə yazılır.
  if (ctx.v2 && !kohne && repo) {
    item = { ...item, gelib:new Date(ctx.now()).toISOString() };
    delete item.oncelik;
  }
  // Yeni sahib mesajı eyni ID-nin yarımçıq tapşırığını yerində yeniləyir.
  // Mənbə vaxtı (t) dəyişmir. Telegram təkrarında yeni file_id və izah işlənir.
  const yeniden = kohne && !hal?.s && !kohne.dayan && (kecmis(ctx,kohne,data) ||
    ctx.v2 && ctx.now() > emrVaxti(kohne));
  if (yeniden) item = { ...item, ...(kohne.t ? { t:kohne.t } : {}), gelib: new Date(ctx.now()).toISOString() };
  if (ctx.tecili) {
    const sq = sqOf(ctx);
    if (sq[item.id]?.s) return { paylasilib: true };
    const it = kohne || item;
    if (it.dayan) return { sessiz: true };
    if (!gozleyir({ ...it, oncelik: ctx.now() }, sq, ctx.v2)) return { sessiz: true };
  }
  if (kohne && !ctx.tecili && !yeniden) {
    // Artıq növbədədir — amma rədd olunub bağlanıbsa (SAHIB_CEHD cəhd; 2026-12-08: @bpthaber linki köhnə azyaşlı qapısı ilə düşmüşdü, sahib
    // yenidən göndərəndə «Artıq növbədədir» deyib heç nə etmirdi) sahibin təkrar göndərişi onu yenidən açır. Paylaşılıbsa — yox (iki dəfə getməsin).
    const e = sqOf(ctx)[String(item.id)] || {};
    if (e.s) return { n: 0, var: true, paylasilib: true };
    if (Number(e.n) >= SAHIB_CEHD && !e.bizim) {
      if (!(ctx.tekrarlar ||= new Set()).has(String(item.id))) {
        if (!(await ctx.gonder({ tur: "tekrar", element: JSON.stringify({ id: String(item.id) }) }))) return { xeta: "yenidən açılmadı (GitHub yazan işi başlatmadı) — bir az sonra yenidən göndərin" };
        ctx.tekrarlar.add(String(item.id));
      }
      return { n: 0, var: true, tekrar: true };
    }
    return { n: yer(data), var: true, info: statusMetn(e, ctx) + (ctx.sonHal?.includes("alınmadı") ? ctx.sonHal : "") };
  }
  const temiz = elementTemiz(yeniden || ctx.v2 && ctx.tecili ? item : kohne || item);
  if (!temiz) return { xeta: "element qurulmadı" };
  if (ctx.tecili) temiz.oncelik = ctx.now();
  else if (yeniden) delete temiz.oncelik;
  if (ctx.v2) {
    if (!ctx.env.TELEGRAM_BOT_TOKEN || !sahibChat(ctx.env)) return { xeta:"Tapşırığın sahibini təsdiqləmək olmadı." };
    temiz.imza = sahibImza(temiz,ctx.env);
  }
  const id = String(temiz.id);
  const g = { id, chat: String(chat), t: ctx.now(), yenile:yeniden ? temiz.gelib : null, oncelik: temiz.oncelik, link: linkOf(temiz), item: temiz, cehd: 0 };
  const evvel = ctx.gozle.findIndex(x => x.id === id);
  if (evvel >= 0) ctx.gozle[evvel] = g;
  else ctx.gozle.push(g);
  const once = ctx.gonderilen.findIndex(eyni);
  if (once >= 0) ctx.gonderilen[once] = temiz;
  else ctx.gonderilen.push(temiz);
  if (!(await novbeGonder(ctx, g))) return { xeta: "Növbə ilə əlaqə alınmadı. Sorğunu saxladım, avtomatik yenidən sınayacağam. " + g.link };
  return ctx.tecili ? { tecili: true, v2:ctx.v2 } : { n: yer({ ...data, items: [...data.items, temiz] }), v2: ctx.v2 };
}
async function novbeGonder(ctx, g) {
  try { return await ctx.gonder({ tur: "novbe", element: JSON.stringify(g.item) }); }
  catch { return false; }
}
// Dispatch olunan elementlər budağa düşdümü (izle.cjs dövrəsi, dəqiqədə ən çox bir oxu). → sahibə xəbərdarlıqlar (yalnız alınmayanda).
async function tesdiq(ctx) {
  if (!ctx.gozle.length || ctx.now() - ctx.sonTesdiq < 60e3) return [];
  ctx.sonTesdiq = ctx.now();
  let items;
  try { items = ctx.novbe.oxu().data.items; } catch { items = null; }
  const out = [], qalan = [], berpa = [];
  for (const g of ctx.gozle) {
    // İlk dispatch gecikəndə arada çatmış qəbz və ya rezerv təkrarı bağlayır.
    const hal = ctx.v2 && sqOf(ctx)[g.id];
    if (hal?.v2 || hal?.s && hal.nets) continue;
    if (items?.some(x => novbeId(x,ctx.env) === g.id && (!g.yenile || Date.parse(x.gelib) >= Date.parse(g.yenile)) &&
        (!g.oncelik || x.oncelik >= g.oncelik) && (!g.item?.imza || imzaliElement(x,ctx.env)))) continue;
    const yas = ctx.now() - g.t;
    if (yas >= TESDIQ_DEQ * 60000) {
      out.push(cavab(g.chat, (items ? "⚠️ Növbəyə yazılmadı: " : "⚠️ Növbəni yoxlamaq mümkün olmadı: ") + g.link));
      continue;
    }
    qalan.push(g);
    if (items && g.cehd < 3 && yas >= [60,180,360][g.cehd] * 1000) berpa.push(g);
  }
  if (items && ctx.gozle.some(g => items.some(x => novbeId(x,ctx.env) === g.id))) await videoBaslat(ctx);
  ctx.gozle.splice(0, ctx.gozle.length, ...qalan);
  ctx.gonderilen = qalan.map(g => g.item);
  // Ardıcıl videoların yazılması alınmayıbsa eyni dəqiqədə bir neçəsini bərpa et.
  berpa.sort((a,b) => (b.oncelik || 0) - (a.oncelik || 0) || a.cehd - b.cehd);
  for (const g of berpa.slice(0,3)) { g.cehd++; await novbeGonder(ctx,g); }
  return out;
}
// Yazan iş (sahib-novbe.yml, sirrsiz): elementi yenidən ağ siyahıdan keçirir, budağa əlavə edir; 14 gündən köhnə bot elementləri düşür.
// nv: budaqNovbe. → "yazıldı" | "var" | "" (alınmadı).
function novbeYaz(nv, element, now = Date.now(), basla = Date.parse(process.env.VIDEO_SAHIB_BASLA)) {
  const it = elementTemiz(element);
  if (!it) throw new Error("element ağ siyahıdan keçmir");
  if (Object.hasOwn(element,"imza")) {
    if (typeof element.imza !== "string" || !/^[a-f0-9]{64}$/.test(element.imza)) throw new Error("tapşırıq imzası düzgün deyil");
    it.imza = element.imza;
  }
  if (it.berpa && !it.imza) throw new Error("yenidən paylaşım imzasızdır");
  for (let i = 0; i < 3; i++) {
    const r = nv.oxu();
    if (it.berpa) {
      const eyni = r.data.items.filter(x=>eyniBerpa(x,it));
      // Çatdırılmanı bot jurnaldan yoxlayıb. Burada yalnız sonrakı mesaj keçir.
      if (eyni.some(x=>!berpaBitib(x,now) && !(it.berpa.msg > x.berpa.msg && Date.parse(it.gelib) > Date.parse(x.gelib)))) return "var";
      if (nv.yaz({...r.data,items:[...r.data.items.filter(x=>!eyni.includes(x)),it]},r.tip)) return "yazıldı";
      continue;
    }
    const kohne = r.data.items.find(x => !x.berpa && String(x.id) === String(it.id));
    if (it.oncelik && !it.imza) it.oncelik = Math.min(now, it.oncelik);
    if (kohne && !kohne.edildi && !kohne.dayan && (
      it.imza && Date.parse(it.gelib) > emrVaxti(kohne) ||
      !kohne.imza && Date.parse(kohne.gelib) < basla && Date.parse(it.gelib) >= basla)) {
      const items = r.data.items.map(x => x === kohne ? it : x);
      if (nv.yaz({ ...r.data, items }, r.tip)) return "yazıldı";
      continue;
    }
    if (kohne) {
      if (kohne.edildi || kohne.dayan || !it.oncelik || it.oncelik <= (kohne.oncelik || 0) ||
          kohne.imza && (!it.imza || it.oncelik < emrVaxti(kohne))) return "var";
      const items = r.data.items.map(x => x === kohne ? (it.imza ? it : { ...x, oncelik: it.oncelik }) : x);
      if (nv.yaz({ ...r.data, items }, r.tip)) return "yazıldı";
      continue;
    }
    const items = [...r.data.items.filter(x => now - (Date.parse(x.gelib || "") || now) <= SAXLA_GUN * 86400e3), it];
    const arxiv = r.data.arxiv?.filter(x => x.id !== it.id);
    if (nv.yaz({ ...r.data, items, ...(arxiv ? {arxiv} : {}) }, r.tip)) return "yazıldı";
  }
  return "";
}

// Yazan iş (tur: tekrar): elementin təkrar qeydini budaq faylına yazır. → "yazıldı" | "yox" (element budaqda da, repoda da yoxdur) | "" (alınmadı).
function novbeTekrar(nv, id, now = Date.now(), repoVar = false) {
  id = String(id || "");
  if (!/^(\d{5,25}|(?:tg|ig)-[A-Za-z0-9_.-]{2,80})$/.test(id)) throw new Error("element nömrəsi düzgün deyil");
  for (let i = 0; i < 3; i++) {
    const r = nv.oxu();
    if (!repoVar && !r.data.items.some(x => String(x.id) === id)) return "yox";
    const tekrar = [...tekrarTemiz(r.data.tekrar).filter(x => x.id !== id), { id, tekrar: new Date(now).toISOString() }].slice(-TEKRAR_MAX);
    if (nv.yaz({ ...r.data, tekrar }, r.tip)) return "yazıldı";
  }
  return "";
}

const ISTISNA_SOZ = /^(?:\/)?istisna$/;
const istisnaSoz = s => ISTISNA_SOZ.test(katla(s));
function reddLink(msg) {
  const t = String(msg?.text || msg?.caption || "");
  if (!t.includes("İstisna istəsəniz, bildirin.") && !/Paylaşılmadı:/.test(t)) return null;
  const m = t.match(/https:\/\/(?:x\.com|twitter\.com)\/[^/\s]+\/status\/(\d{5,25})/i)
    || t.match(/https:\/\/t\.me\/([A-Za-z0-9_]+)\/(\d+)/i)
    || t.match(/https:\/\/(?:www\.)?instagram\.com\/(?:reel|p)\/([A-Za-z0-9_-]+)/i);
  if (!m) return null;
  if (m[2] && /t\.me/i.test(m[0])) return { id: "tg-" + m[1].toLowerCase() + "-" + m[2], link: "https://t.me/" + m[1] + "/" + m[2] };
  if (/instagram/i.test(m[0])) return { id: "ig-" + m[1], link: "https://www.instagram.com/reel/" + m[1] + "/" };
  return { id: m[1], link: "https://x.com/i/status/" + m[1] };
}
function novbeIstisna(nv, item, now = Date.now()) {
  const id = String(item?.id || ""), link = String(item?.link || "").replace(/[?#].*$/, "");
  if (!/^(\d{5,25}|(?:tg|ig)-[A-Za-z0-9_.-]{2,80})$/.test(id) || !/^https:\/\//.test(link)) throw new Error("istisna ünvanı düzgün deyil");
  for (let i = 0; i < 3; i++) {
    const r = nv.oxu();
    const evvel = istisnaTemiz(r.data.istisna);
    if (evvel.some(o => o.id === id || o.link === link)) {
      const tekrar = [...tekrarTemiz(r.data.tekrar).filter(x => x.id !== id), { id, tekrar: new Date(now).toISOString() }].slice(-TEKRAR_MAX);
      if (nv.yaz({ ...r.data, tekrar }, r.tip)) return "var";
      continue;
    }
    const istisna = [...evvel, { id, link, qeyd: "sahib istisnası: bot cavabı", tarix: new Date(now).toISOString() }].slice(-80);
    const tekrar = [...tekrarTemiz(r.data.tekrar).filter(x => x.id !== id), { id, tekrar: new Date(now).toISOString() }].slice(-TEKRAR_MAX);
    if (nv.yaz({ ...r.data, istisna, tekrar }, r.tip)) return "yazıldı";
  }
  return "";
}

// --- Şəbəkə --------------------------------------------------------------------------------------------------------------------------
async function getJson(ctx, url, headers = {}) {
  try {
    const r = await ctx.fetch(url, { headers: { "user-agent": UA, accept: "application/json", ...headers }, signal: AbortSignal.timeout(20000) });
    return r?.ok ? await r.json() : null;
  } catch { return null; }
}
async function fxStatus(ctx, a, id) {
  for (const host of ["api.fxtwitter.com", "api.fixupx.com"]) {
    const j = await getJson(ctx, `https://${host}/${a || "i"}/status/${id}`);
    if (j?.tweet && (!j.tweet.id || String(j.tweet.id) === String(id))) return j.tweet;
  }
  return null;
}
async function canliReels(ctx) {
  const slot = Math.floor((ctx.now() / 1000 - 45) / 60);
  for (const m of [slot, slot - 1]) { const j = await getJson(ctx, `${LIVE}${m}/reels.json`); if (Array.isArray(j?.items) && j.items.length) return j.items; }
  return [];
}
const saytReels = async ctx => (await getJson(ctx, `${SAYT_REELS}?t=${Math.floor(ctx.now() / 6e4)}`))?.items || [];
// Saytın X mənbə növbəsində tərcümədən əvvəlki mətn də var. Bir albom üçün hər dəfə yenidən yükləmə.
async function menbeReels(ctx) {
  if (ctx.menbe && ctx.now() - ctx.menbe.t < 60000) return ctx.menbe.items;
  const j = await getJson(ctx, "https://raw.githubusercontent.com/8ulduz/8ulduz/x-novbe/oz_x.json");
  const items = [j?.reels, j?.items].filter(Array.isArray).flat()
    .filter(x => /^\d{5,25}$/.test(x?.id) && /^\w{1,20}$/.test(x.handle || "") && x.video)
    .map(x => ({ id: x.id, a: x.handle, u: x.video, t: x.at, v: x.v, c: x.c || x.title, ru: x.ru, en: x.en,
      src: Array.isArray(x.src) ? x.src.join(" ") : x.src }));
  if (items.length) ctx.menbe = { t: ctx.now(), items };
  return items;
}
async function xeberLink(ctx, kod) {
  const url = `https://8ulduz.az/xeber/${kod}/`;
  try {
    const r = await ctx.fetch(url, { redirect: "error", signal: AbortSignal.timeout(10000) });
    if (!r.ok) return null;
    const html = await r.text();
    const links = linkler([...html.matchAll(/href=["'](https:\/\/(?:www\.)?(?:x|twitter)\.com\/\w+\/status\/\d+)["']/gi)].map(m => m[1]).join("\n"));
    return links.length === 1 ? links[0] : null;
  } catch { return null; }
}
async function ghApi(ctx, method, p, body) {
  const tok = ctx.env.GH_TOKEN || ctx.env.GITHUB_TOKEN, repo = ctx.env.GITHUB_REPOSITORY || "8ulduz/8ulduz";
  if (!tok) return { ok: false, status: 0, j: null };
  try {
    const r = await ctx.fetch(`https://api.github.com/repos/${repo}${p}`, { method, headers: { authorization: `Bearer ${tok}`, accept: "application/vnd.github+json", "user-agent": "8ulduz-sahib-bot", ...(body ? { "content-type": "application/json" } : {}) },
      ...(body ? { body: JSON.stringify(body) } : {}), signal: AbortSignal.timeout(20000) });
    return { ok: r.ok, status: r.status, j: await r.json().catch(() => null) };
  } catch { return { ok: false, status: 0, j: null }; }
}
// main-in köhnə data/reels.json nüsxələri (git log): 12 saatdan bir, ən çox SAHIB_TARIXCE (10) nüsxə — yalnız əvvəlki siyahılarda tapılmayanda.
async function* tarixce(ctx) {
  const say = Math.min(20, Math.max(0, Number(ctx.env.SAHIB_TARIXCE ?? 10) || 0)), repo = ctx.env.GITHUB_REPOSITORY || "8ulduz/8ulduz", gorulen = new Set();
  for (let k = 1; k <= say; k++) {
    const until = new Date(ctx.now() - k * 12 * 3600e3).toISOString();
    const r = await ghApi(ctx, "GET", `/commits?path=data/reels.json&per_page=1&until=${encodeURIComponent(until)}`);
    const sha = Array.isArray(r.j) ? r.j[0]?.sha : "";
    if (!/^[0-9a-f]{40}$/.test(sha || "") || gorulen.has(sha)) continue;
    gorulen.add(sha);
    const j = await getJson(ctx, `https://raw.githubusercontent.com/${repo}/${sha}/data/reels.json`);
    if (Array.isArray(j?.items)) yield [`main-in ${bakuVaxt(Date.parse(until))} nüsxəsi`, j.items];
  }
}

// --- Telegram ------------------------------------------------------------------------------------------------------------------------
const cavab = (chat_id, text) => ({ method: "sendMessage", chat_id: String(chat_id), text: String(text).slice(0, 4000), link_preview_options: { is_disabled: true } });
// Sahibə xəbər (sosial-video: paylaşıldı / getmədi). Heç vaxt atmır; göndərildimi qaytarır.
async function bildir(env, text, f = globalThis.fetch) {
  const chat = sahibChat(env);
  if (!chat || !env.TELEGRAM_BOT_TOKEN || typeof f !== "function") return false;
  try {
    const r = await f(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/sendMessage`, { method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ chat_id: chat, text: String(text).slice(0, 4000), link_preview_options: { is_disabled: true } }), signal: AbortSignal.timeout(15000) });
    return Boolean((await r.json().catch(() => ({})))?.ok);
  } catch { return false; }
}
// Qapının səbəbi sahibin dilində (sahib, 2026-12-07 — botun üç mesajının ekran şəkli: «bunlar hamısı səhv yazılıb»). Əvvəl məzmun sözünə
// baxırdı: tərcümə rəddində sitatdakı «uşağı» sözü «azyaşlı qaydası» oldu (@Rainmaker1973), başlıq xətası sahibə daxili mətn kimi getdi
// (@muhendisIiktr), sərt qapının səbəbi iki dəfə təkrarlanan mötərizə, «Decision» və «bal» ilə getdi (@bpthaber). İndi səbəbin NÖVÜ
// təsnif olunur: «…» sitatları, mənbənin mətni (« — @hesab: …») və mötərizələrin içi çıxarılandan sonra, səbəbin öz işarəsinə görə.
// Kadr qaydası (qan, azyaşlı, çılpaqlıq, film) yalnız kadr/sərt qapı səbəbindədir. Bizim xətamız (başlıq, tərcümə, alət, montaj) sahibə
// düz deyilir, element bağlanmır (video-dunya.cjs SAHIB_BIZIM) — «yenidən hazırlanacaq» doğrudur. Hər mesaj bir qısa cümlədir.
const sitatsiz = s => clean(String(s ?? "").replace(/«[^»]*»/g, "«»").replace(/ — @[\w.]+:.*$/s, "").replace(/^X videosu: ötürülür \(/, "("));
const BIZIM_MESAJ = "Bu bizim texniki xətamızdır; video yenidən hazırlanacaq.";
const ISTISNA = "İstisna istəsəniz, bildirin.";
// Hər mesaj sadə, qrammatik düzgün azərbaycanca: «Paylaşılmadı: <səbəb>.» (sahib, 2026-12-09: «Getmədi … qırmızı xətt 2» başa düşülmürdü).
const NOVLER = [
  ["metn", /əlavə mətn yoxlamadan keçmədi: qan və ya meyit sözü/u, () => "Hələ paylaşılmadı. Hazırlanan izah söz yoxlamasından keçmədi. Sistem mətni yenidən hazırlayacaq."],
  // Süni intellektlə hazırlanmış video (video-ai.cjs; sahib, 2026-12-09: Endoneziya yanardağı): səbəb sahibin dilində, istisna təklif olunur.
  ["ai", /video süni intellektlə hazırlanıb/i, s => `Paylaşılmadı: video süni intellektlə hazırlanıb${(s.match(/\(səbəb:\s*(.+?)\)\s*$/s) || [])[1] ? ` (səbəb: ${(s.match(/\(səbəb:\s*(.+?)\)\s*$/s))[1].replace(/[.\s]+$/, "")})` : ""}. ${ISTISNA}`],
  // Alət xətası: yoxlama xidməti cavab vermədi (keçici, cəhd sayılmır və ya bizim xəta kimi təkrarlanır).
  ["alet", /Gemini|GEMINI|kvota|limit|cavab verm(?:ir|ədi)|yoxlanmadı|fayl alınmadı|TimeoutError|ENOTFOUND|ECONNRESET/, () => `Hələ paylaşılmadı: yoxlama xidməti cavab vermədi. ${BIZIM_MESAJ}`],
  ["tercume", /tərcümə/, () => `Hələ paylaşılmadı: danışığın tərcüməsi yoxlamadan keçmədi. ${BIZIM_MESAJ}`],
  ["basliq", /başlıq/, () => `Hələ paylaşılmadı: başlıq ekrana sığmadı. ${BIZIM_MESAJ}`],
  ["montaj", /paylaşmadan bitdi|montaj/, () => `Hələ paylaşılmadı: video hazırlanarkən iş yarımçıq qaldı. ${BIZIM_MESAJ}`],
  // Kadr qaydası — yalnız kadrın öz hökmü (kadr:, kadrda, sərt qapı); mətndəki söz sayılmır.
  ["qan", /(?:kadr|sərt qapı)[^]*(?:qan və ya meyit|(?<![\p{L}])qan(?![\p{L}])|qanlı|meyit|cəsəd|ölüm anı)/iu, () => `Paylaşılmadı: kadrlarda qan, meyit və ya ölüm anı görünür (saytın qaydası). ${ISTISNA}`],
  ["azyasli", /(?:kadr|kadrda|sərt qapı)[:\s—-]{0,4}(?:kadrda\s+)?azyaşlı/iu, () => `Paylaşılmadı: kadrlarda azyaşlıya zorakılıq və ya təhlükəli vəziyyət görünür (uşaq təhlükəsizliyi qaydası). ${ISTISNA}`],
  ["cilpaq", /(?:kadr|sərt qapı)[^]*çılpaq/iu, () => `Paylaşılmadı: kadrlarda çılpaqlıq və ya intim səhnə görünür (saytın qaydası). ${ISTISNA}`],
  ["film", /(?:kadr(?:da)?|sərt qapı)[:\s—-]+(?:kadr(?:da)?\s+)?film, serial/iu, () => "Paylaşılmadı: yoxlama videonu film, serial, teletamaşa, musiqi klipi və ya treyler parçası kimi qiymətləndirdi."],
  ["qayda", /xəbər azyaşlının ölümü|uşaqlara zorakılıq/iu, () => `Paylaşılmadı: xəbər uşaqlara zorakılıq və ya azyaşlının ölümü barədədir (saytın qaydası). ${ISTISNA}`],
  ["ortuk", /örtük|loqo|su nişan|altyazı/iu, () => "Hələ paylaşılmadı: videodakı yad loqo və ya yazı örtülə bilmədi. Videonu başqa üsulla (kəsmə, örtmə) yenidən hazırlamağa çalışacağam."],
  ["uzun", /3 dəqiqə|dəqiqədən uzun/iu, () => "Paylaşılmadı: video 3 dəqiqədən uzundur, yarımçıq kəsilmir."],
  ["menbe", /saytın qaydası|mənbə qaydası|qırmızı xətt/iu, () => `Paylaşılmadı: video Azərbaycan və ya onun rəhbərliyi ilə bağlı həssas siyasi mövzudadır (saytın qaydası). ${ISTISNA}`],
  ["tapilmadi", /siyahıda yoxdur|tapılmadı|oxunmur/iu, () => "Paylaşılmadı: paylaşım siyahıdakı mənbələrdə tapılmadı."],
  ["fakt", /fakt yoxdur|mətni qısadır|izah yazılmadı|şərh azdır|görünmür/iu, () => `Hələ paylaşılmadı: videoya uyğun aydın izah yazıla bilmədi. ${BIZIM_MESAJ}`],
];
// Səbəbin növü: { nov, metn }. Mötərizələrin içi də baxılır (səbəb orada ola bilər), sitat və mənbə mətni yox.
function sebebNovu(sebeb) {
  const s = sitatsiz(sebeb), n = NOVLER.find(([, re]) => re.test(s));
  if (n) return { nov: n[0], metn: n[2](s) };
  const izah = qisa(s.replace(/^\((.*)\)$/s, "$1").replace(/\s*\([^()]*\)/g, "").replace(/«»/g, ""), 150).replace(/[.:\s()—-]+$/u, "");
  return { nov: "", metn: /[\p{L}\d]/u.test(izah) ? "Paylaşılmadı: " + izah + "." : "Video paylaşılmadı. Sistem səbəbi müəyyən edə bilmədi." };
}
const sebebDost = sebeb => sebebNovu(sebeb).metn;
const linkOf = it => it?.tur === "tgfile" ? "Telegram videosu " + it.id.slice(-6) : it?.link || (/^\d{5,25}$/.test(String(it?.id || "")) ? `https://x.com/${it.a || "i"}/status/${it.id}` : String(it?.id || ""));
// sosial-video paylas: sahibin bot elementi FB və ya IG-yə getdi.
async function paylasildi() {
  // Sahib «paylaşıldı» mesajı istəmir. Çağıran yollar paylaşımı dayandırmasın.
  return true;
}
// sosial-video sahibXeta: element son cəhddə də keçmədi.

// --- Gemini (ekran şəkli) ------------------------------------------------------------------------------------------------------------
const EKRAN_PROMPT = `Bu ekran şəklini 8ulduz.az saytının sahibi video tapşırığı kimi göndərib. Şəkildə nə olduğunu müəyyən et və yalnız JSON qaytar:
{"ekran": "videolent", "hesab": "", "istifadeci": "", "izah": "", "baxis": "", "metn": "", "izah_az": "", "tesvir": ""}
- "ekran": "videolent" — 8ulduz.az saytının Videolent ekranı (şaquli video, aşağıda «Hesab · N min baxış» sətri, altında azərbaycanca izah,
  «X-də bax ↗» və ya «Xəbəri oxu», «Paylaş» düymələri); "x" — X (Twitter) tətbiqinin və ya saytının videolu paylaşımı; "diger" — başqa hər şey.
- "hesab": ekrandakı hesab adı olduğu kimi (Videolentdə «·»-dan əvvəlki ad; X-də göstərilən ad).
- "istifadeci": @ ilə yazılan istifadəçi adı görünürsə, @ işarəsiz; yoxdursa "".
- "izah": Videolentdə hesab sətrinin altındakı mətn, olduğu kimi; yoxdursa "".
- "baxis": baxış sayı ekranda necə yazılıbsa («94 min baxış», «2,1 mln baxış», «1.2M views»); yoxdursa "".
- "metn": X paylaşımının mətni olduğu kimi (ilk 300 simvol); yoxdursa "".
- "izah_az": videonun nə haqqında olduğu — bir neytral cümlə, azərbaycanca.
- "tesvir": şəkildə nə göründüyü — bir cümlə, azərbaycanca.
Görünməyən sahəni uydurma, "" yaz.`;
async function geminiSekil(ctx, b64, mime) {
  const keys = [...new Set([ctx.env.GEMINI_API_KEY, ctx.env.GEMINI_API_KEY_2, ctx.env.GEMINI_API_KEY_3].filter(Boolean))];
  const models = String(ctx.env.SAHIB_GEMINI_MODEL || "gemini-flash-lite-latest,gemini-flash-latest").split(",").map(clean).filter(Boolean);
  const body = JSON.stringify({ contents: [{ role: "user", parts: [{ text: EKRAN_PROMPT }, { inline_data: { mime_type: mime, data: b64 } }] }],
    generationConfig: { temperature: 0.1, maxOutputTokens: 1500, responseMimeType: "application/json" } });
  // İki cəhd eyni modelin limitinə düşməsin.
  for (let i = 0; i < Math.min(GEMINI_MESAJ, models.length * keys.length); i++) {
    const model = models[i % models.length], key = keys[i % keys.length];
    ctx.say.gemini++;
    try {
      const r = await ctx.fetch(`${GEMINI}/${model}:generateContent`, { method: "POST", body, headers: { "x-goog-api-key": key, "content-type": "application/json" }, signal: AbortSignal.timeout(90000) });
      if (!r?.ok) { ctx.log(`sahib-bot: Gemini ${model} — ${r?.status}`); continue; }
      const j = await r.json().catch(() => ({}));
      const raw = (j?.candidates?.[0]?.content?.parts || []).filter(p => !p.thought).map(p => p.text || "").join("");
      const o = JSON.parse(String(raw).replace(/^```(?:json)?\s*|\s*```$/g, ""));
      if (o && typeof o === "object") return o;
    } catch (e) { ctx.log(`sahib-bot: Gemini ${model} — ${qisa(e?.message || e, 80)}`); }
  }
  return null;
}

// «94 min baxış» → [94 000, 95 000): sayt aşağı yuvarlaqlaşdırır (lent.js baxis); «2,1 mln» → [2,1 mln, 2,2 mln).
function baxisAraligi(s) {
  const m = /(\d+(?:[.,]\d+)?)\s*(mln|milyon|million|m(?![a-z])|min|bin|k(?![a-z]))?/i.exec(String(s || "").replace(/\s(?=\d{3}\b)/g, ""));
  if (!m) return null;
  const say = Number(m[1].replace(",", ".")), b = String(m[2] || "").toLowerCase(), vahid = /^(mln|milyon|million|m)$/.test(b) ? 1e6 : b ? 1e3 : 1;
  if (!(say > 0)) return null;
  const add = /[.,]/.test(m[1]) ? 0.1 : 1;
  return [Math.round(say * vahid), Math.round((say + add) * vahid)];
}
// Siyahıda ekrandakı videonu tapır → { item } və ya { yox: səbəb }.
function tap(items, ek) {
  const hes = [ek.hesab, ek.istifadeci].map(katla).filter(Boolean);
  const A = kokler(ek.ekran === "videolent" ? ek.izah || ek.izah_az : ek.izah_az || ek.izah), ar = baxisAraligi(ek.baxis);
  const sira = [];
  for (const it of Array.isArray(items) ? items : []) {
    if (!/^\d{5,25}$/.test(String(it?.id || ""))) continue;
    const adlar = [it.n, it.a].map(katla).filter(Boolean);
    const hesab = hes.some(h => adlar.some(a => a === h || (h.length >= 4 && a.length >= 4 && (a.includes(h) || h.includes(a)))));
    const B = kokler(it.c), ortaq = [...A].filter(w => B.has(w)).length;
    const metn = clean(ek.izah || ek.metn);
    const oxsar = metn.length >= 8 ? Math.max(...[it.c, it.src, it.en, it.ru, it.tr].filter(t => typeof t === "string").map(t => metnYaxin(metn, t)), 0) : 0;
    const sim = Math.max(A.size >= 3 ? ortaq / A.size : 0, oxsar >= (hesab ? 0.75 : 0.9) ? oxsar : 0);
    const v = Number(it.v) || 0, bx = ar ? (v >= ar[0] && v < ar[1] ? 1 : v >= ar[0] * 0.7 && v < ar[1] * 4 ? 0.3 : 0) : 0;
    const kecer = (hesab && sim >= 0.45) || sim >= 0.75 || (hesab && bx === 1 && ek.ekran === "x" && sim >= 0.2);
    if (kecer) sira.push({ it, bal: (hesab ? 2 : 0) + sim * 4 + bx });
  }
  const tek = new Map();
  for (const s of sira.sort((a, b) => b.bal - a.bal)) if (!tek.has(String(s.it.id))) tek.set(String(s.it.id), s);
  const l = [...tek.values()];
  if (!l.length) return { yox: "uyğun video yoxdur" };
  if (l.length > 1 && l[0].bal - l[1].bal < 0.5) return { yox: `bir neçə oxşar video var (${l.slice(0, 3).map(s => `@${s.it.a}`).join(", ")})` };
  return { item: l[0].it };
}
// --- X-də axtarış (2026-12-08: ekran şəklindən @hesab oxunur, amma video Videolentin siyahılarında yoxdursa bot heç X-ə baxmırdı) --------------
// Mətn müqayisəsi üçün: kiçik hərf, diakritiksiz, linksiz, durğusuz, emojisiz («Chiny chyba trochę przesadzają… 😜» → «chiny chyba troche przesadzaja»).
const PL = { "ł": "l", "ø": "o", "đ": "d", "ß": "ss", "æ": "ae" };
const metnKat = s => String(s || "").replace(/https?:\/\/\S+/g, " ").toLocaleLowerCase("en").replace(/[łøđßæ]/g, ch => PL[ch]).replace(/[əıöüğşç]/g, ch => FOLD[ch])
  .normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
// 0..1: ekrandakı mətnin paylaşımın mətninə yaxınlığı (tam, prefiks/daxil olma, söz üst-üstə düşməsi).
function metnYaxin(ocr, aday) {
  const a = metnKat(ocr), b = metnKat(aday);
  if (a.length < 8 || b.length < 8) return a && a === b ? 1 : 0;
  if (a === b) return 1;
  if (b.startsWith(a) || a.startsWith(b)) return Math.min(a.length, b.length) / Math.max(a.length, b.length) >= 0.4 || Math.min(a.length, b.length) >= 18 ? 0.95 : 0.6;
  if (a.length >= 14 && b.includes(a)) return 0.9;
  const A = new Set(a.split(" ").filter(w => w.length >= 3)), B = new Set(b.split(" ").filter(w => w.length >= 3));
  if (A.size < 3) return 0;
  return [...A].filter(w => B.has(w)).length / Math.max(A.size, Math.min(B.size, A.size * 2));
}
const xHesab = ek => { for (const v of [ek.istifadeci, ek.hesab]) { const h = clean(v).replace(/^@/, ""); if (/^[A-Za-z0-9_]{1,15}$/.test(h)) return h; } return ""; };
const yat = (ctx, ms) => { const n = Number(ctx.env.SAHIB_X_YAT_MS ?? ms); return n > 0 ? new Promise(r => setTimeout(r, n)) : Promise.resolve(); };
// FxTwitter hesab lenti (/2/profile/<hesab>/statuses; səhifədə ~20 paylaşım, cursor.bottom ilə). Vaxtaşırı yalançı 404/5xx verir — təkrar sınanır.
// → { posts, sehife, xeta } (xeta: oxunmayan səbəb).
async function xLent(ctx, hesab, tapildi = () => false) {
  const maxS = Math.max(1, Number(ctx.env.SAHIB_X_SEHIFE || 15)), gun = Number(ctx.env.SAHIB_X_GUN || 21), posts = [];
  let cur = "", sehife = 0, xeta = "", dayandi = "";
  for (; sehife < maxS; sehife++) {
    let j = null, kod = 0;
    // FxTwitter vaxtaşırı səhifəni yalançı 404/5xx ilə kəsir (2026-12-09 Actions ölçüsü: oocbrazill, birazmedellin — ikinci səhifə 404). Hər cəhddə sorğu
    // dəyişir (count=100 → 40 → 20 → say yoxdur), aralar uzanır: eyni sorğunun təkrarı eyni 404-ü verirdi.
    const say = [100, 20, 20, 40, 0, 20, 100, 20], host = ["api.fxtwitter.com", "api.fxtwitter.com", "api.fixupx.com", "api.fxtwitter.com", "api.fixupx.com", "api.fxtwitter.com", "api.fixupx.com", "api.fxtwitter.com"];
    const cehd = Math.min(say.length, Math.max(1, Number(ctx.env.SAHIB_X_CEHD || say.length)));
    for (let k = 0; k < cehd; k++) {
      const url = `https://${host[k]}/2/profile/${hesab}/statuses?${say[k] ? `count=${say[k]}` : ""}${cur ? `${say[k] ? "&" : ""}cursor=${encodeURIComponent(cur)}` : ""}`;
      try { const r = await ctx.fetch(url, { headers: { "user-agent": UA, accept: "application/json" }, signal: AbortSignal.timeout(20000) }); kod = r?.status || 0; j = r?.ok ? await r.json() : null; } catch { kod = 0; j = null; }
      if (Array.isArray(j?.results) && j.results.length) break;
      if (kod === 429) break;
      if (k + 1 < cehd) await yat(ctx, Math.min(3000, 500 * (k + 1)));
    }
    const res = Array.isArray(j?.results) ? j.results : [];
    if (!res.length) {
      const sebeb = kod === 429 ? "FxTwitter sorğu həddi (429)" : `FxTwitter ${sehife ? `${sehife + 1}-ci səhifəni` : "hesab lentini"} vermədi (${kod || "şəbəkə"})`;
      if (!sehife) xeta = sebeb; else dayandi = sebeb;
      break;
    }
    posts.push(...res);
    lentYaddaSaxla(ctx, res);
    if (tapildi(res)) { sehife++; break; }   // mətn tapıldı — qalan səhifələr oxunmur
    const son = Number(res[res.length - 1]?.created_timestamp) * 1000;
    cur = j?.cursor?.bottom || "";
    if (!cur) { dayandi = "FxTwitter növbəti səhifənin açarını vermədi"; sehife++; break; }
    if (Number.isFinite(son) && ctx.now() - son > gun * 86400e3) { sehife++; break; }
    await yat(ctx, 800);
  }
  return { posts, sehife, xeta, dayandi, tam: !dayandi };
}
// X API (yalnız X_BEARER_TOKEN secret-i varsa; repoda indi yoxdur — Actions-da FxTwitter əsas yoldur): users/by/username → users/:id/tweets səhifələri
// (≤ 100) + videolu paylaşımın media variantları. FxTwitter formasına çevrilir (xAdayi eyni işləyir). → { posts, sehife, xeta }.
async function xApiLent(ctx, hesab, tapildi = () => false) {
  const tok = ctx.env.X_BEARER_TOKEN || ctx.env.X_API_BEARER;
  if (!tok) return { posts: [], sehife: 0, xeta: "X API açarı (X_BEARER_TOKEN) verilməyib" };
  const h = { authorization: `Bearer ${tok}`, accept: "application/json", "user-agent": UA };
  const g = async u => { try { const r = await ctx.fetch(u, { headers: h, signal: AbortSignal.timeout(20000) }); return { kod: r?.status || 0, j: r?.ok ? await r.json() : null }; } catch { return { kod: 0, j: null }; } };
  const u = await g(`https://api.x.com/2/users/by/username/${encodeURIComponent(hesab)}?user.fields=name`);
  const uid = u.j?.data?.id;
  if (!uid) return { posts: [], sehife: 0, xeta: `X API hesabı vermədi (${u.kod || "şəbəkə"})` };
  const maxS = Math.max(1, Number(ctx.env.SAHIB_X_SEHIFE || 15)), gun = Number(ctx.env.SAHIB_X_GUN || 21), posts = [];
  let tokn = "", sehife = 0;
  for (; sehife < maxS; sehife++) {
    const q = `https://api.x.com/2/users/${uid}/tweets?max_results=100&exclude=retweets&tweet.fields=created_at,public_metrics,referenced_tweets,text&expansions=attachments.media_keys,referenced_tweets.id,referenced_tweets.id.author_id,author_id&media.fields=type,variants,duration_ms&user.fields=name,username${tokn ? `&pagination_token=${encodeURIComponent(tokn)}` : ""}`;
    const r = await g(q);
    if (!r.j) { if (!sehife) return { posts, sehife, xeta: `X API lenti vermədi (${r.kod || "şəbəkə"})` }; break; }
    const inc = r.j.includes || {}, med = new Map((inc.media || []).map(m => [m.media_key, m])), tw = new Map((inc.tweets || []).map(t => [t.id, t])), us = new Map((inc.users || []).map(x => [x.id, x]));
    const cevir = t => {
      if (!t) return null;
      const vids = (t.attachments?.media_keys || []).map(k => med.get(k)).filter(m => m && (m.type === "video" || m.type === "animated_gif")).map(m => ({ duration: (m.duration_ms || 0) / 1000, formats: (m.variants || []).filter(v => v.content_type === "video/mp4").map(v => ({ url: v.url, bitrate: v.bit_rate || 0, container: "mp4" })) }));
      const au = us.get(t.author_id) || (t.author_id === uid ? { username: hesab, name: hesab } : {});
      return { id: t.id, text: t.text, created_timestamp: Date.parse(t.created_at) / 1000, views: t.public_metrics?.impression_count || 0, author: { screen_name: au.username, name: au.name }, media: { videos: vids } };
    };
    const res = (r.j.data || []).map(t => { const o = cevir(t), q = (t.referenced_tweets || []).find(x => x.type === "quoted"); if (o && q) o.quote = cevir(tw.get(q.id)); return o; }).filter(Boolean);
    if (!res.length) break;
    posts.push(...res);
    lentYaddaSaxla(ctx, res);
    if (tapildi(res)) { sehife++; break; }
    tokn = r.j.meta?.next_token || "";
    const son = Number(res[res.length - 1]?.created_timestamp) * 1000;
    if (!tokn || (Number.isFinite(son) && ctx.now() - son > gun * 86400e3)) { sehife++; break; }
  }
  return { posts, sehife, xeta: "" };
}
// Videolu paylaşım (öz videosu və ya sitat edilən paylaşımın videosu) → namizəd { a, id, n, v, t, mətn, bal } və ya null.
function xAdayi(p, metn) {
  const own = (p?.media?.videos || []).length > 0, qv = (p?.quote?.media?.videos || []).length > 0;
  if (!own && !qv) return null;
  const hedef = own ? p : p.quote, id = String(hedef?.id || ""), a = hedef?.author?.screen_name;
  if (!/^\d{5,25}$/.test(id) || !/^[A-Za-z0-9_]{1,20}$/.test(a || "")) return null;
  const bal = Math.max(metnYaxin(metn, p.text), own ? 0 : metnYaxin(metn, hedef.text));
  return { a, id, n: hedef.author?.name || a, v: Number(hedef.views) || 0, t: Number.isFinite(Number(hedef.created_timestamp)) ? new Date(Number(hedef.created_timestamp) * 1000).toISOString() : "", bal, sitat: !own, tw: hedef };
}
// Yalnız X lentində görülmüş açıq videolar. Şəkil, Telegram məlumatı və API cavabı saxlanmır.
// Eyni yazı bir neçə dəfə görünsə də bir yer tutur. Alınma vaxtı paylaşımın tarixini dəyişmir.
function lentYaddasi(ctx) {
  const l = ctx.state?.sahib?.lent;
  return Array.isArray(l) ? l.filter(x => x?.alindi > ctx.now() - 86400e3) : [];
}
function lentYaddaSaxla(ctx, posts) {
  if (!ctx.state) return;
  const map = new Map(lentYaddasi(ctx).map(x => [x.id, x]));
  for (const p of posts) {
    const x = xAdayi(p, "");
    if (!x || !x.t) continue;
    const video = x.tw.media.videos[0], u = mp4(video), src = clean(x.tw.text).replace(/https?:\/\/\S+/g, "").trim();
    if (!src || !u || u.length > 420 || !(video.duration > 0)) continue;
    map.set(x.id, { id: x.id, a: x.a, n: qisa(x.n, 100), t: x.t, v: x.v, src: src.slice(0, 600), u, dur: Number(video.duration), alindi: ctx.now() });
  }
  (ctx.state.sahib ||= {}).lent = [...map.values()].sort((a, b) => b.alindi - a.alindi).slice(0, 240);
}
async function xdenAxtar(ctx, ek, sinaq) {
  const h = xHesab(ek), metn = clean(ek.metn || ek.izah);
  if (!h) { sinaq.push("X: ekranda @hesab oxunmadı, X lenti axtarılmadı"); return null; }
  if (metnKat(metn).length < (ek.istifadeci ? 4 : 8)) { sinaq.push(`X: @${h} — ekrandan paylaşımın mətni oxunmadı, uyğunlaşdırmaq olmadı`); return null; }
  const tapildi = res => res.some(p => (xAdayi(p, metn)?.bal || 0) >= 0.95);
  // Qat 1: X API (açar varsa — səhifələmə etibarlıdır). Qat 2: FxTwitter (açarsız). Hər qat nəticə verməsə növbəti işləyir.
  const qatlar = [];
  if (ctx.env.X_BEARER_TOKEN || ctx.env.X_API_BEARER) qatlar.push(["X API", () => xApiLent(ctx, h, tapildi)]);
  qatlar.push(["FxTwitter", () => xLent(ctx, h, tapildi)]);
  let adaylar = [], oxunan = 0, sonSehife = 0, sonVaxt = NaN, qeyd = [];
  for (const [ad, al] of qatlar) {
    let r;
    try { r = await al(); } catch (e) { qeyd.push(`${ad} xəta verdi (${qisa(e?.message || e, 50)})`); continue; }
    if (!r.posts.length) { qeyd.push(`${ad}: lent oxunmadı (${r.xeta})`); continue; }
    oxunan = Math.max(oxunan, r.posts.length); sonSehife = r.sehife; sonVaxt = Number(r.posts[r.posts.length - 1]?.created_timestamp) * 1000;
    if (r.dayandi) qeyd.push(`${ad}: ${r.dayandi}`);
    adaylar = r.posts.map(p => xAdayi(p, metn)).filter(x => x && x.bal >= 0.75).sort((x, y) => y.bal - x.bal || String(y.t).localeCompare(String(x.t)));
    if (adaylar.length) { var menbeAd = ad; break; }
    qeyd.push(`${ad}: @${h} hesabının son ${r.posts.length} paylaşımı (${r.sehife} səhifə${Number.isFinite(sonVaxt) ? `, ${bakuVaxt(sonVaxt).slice(0, 10)} tarixinədək` : ""}) oxundu${r.dayandi ? ", lent tam oxunmadı" : ""}, mətnə uyğun videolu paylaşım yoxdur`);
  }
  if (!adaylar.length) { sinaq.push(`X: ${qeyd.join("; ") || `@${h} lenti oxunmadı`}`); return null; }
  const ad = adaylar.filter(x => x.bal === adaylar[0].bal && x.id !== adaylar[0].id);
  if (ad.length) return { yox: `@${h} lentində eyni mətnli bir neçə video var (${[adaylar[0], ...ad].slice(0, 3).map(x => `x.com/${x.a}/status/${x.id}`).join(", ")})`, sinaq };
  return { item: adaylar[0], menbe: `X-də @${h} hesabının lenti (${menbeAd})${adaylar[0].sitat ? " (sitat edilən paylaşımın videosu)" : ""}` };
}
// Ekranda @hesab görünmürsə (2026-12-08: üç ekran şəklindən biri) paylaşım mətnə görə axtarılır. Actions-da X API açarı yoxdur (bot işi yalnız
// Telegram tokeni və Gemini açarı saxlayır), ona görə Gemini-nin google_search qrounding-i X linkini tapır; link FxTwitter-lə YOXLANIR:
// paylaşımın mətni ekran mətninə ≥ 0.75 uyğun gəlməli və videosu olmalıdır — Gemini-nin uydurduğu link növbəyə düşmür.
const X_STATUS_RE = /(?:https?:\/\/)?(?:www\.|mobile\.)?(?:x|twitter)\.com\/([A-Za-z0-9_]{1,20})\/status\/(\d{5,25})/gi;
async function geminiX(ctx, metn, ad) {
  const keys = [...new Set([ctx.env.GEMINI_API_KEY, ctx.env.GEMINI_API_KEY_2, ctx.env.GEMINI_API_KEY_3].filter(Boolean))];
  const models = String(ctx.env.SAHIB_GEMINI_AXTAR_MODEL || "gemini-flash-latest,gemini-flash-lite-latest").split(",").map(clean).filter(Boolean);
  const tapsiriq = `X (Twitter) platformasında mətni belə olan paylaşımı tap${ad ? ` (paylaşan hesabın adı: «${ad}»)` : ""}: «${metn}»\nVideolu ORİJİNAL paylaşımı (başqasının təkrarı yox, ilk paylaşanı) axtar. Cavabda yalnız paylaşımın tam linkini yaz (https://x.com/<hesab>/status/<nömrə>); bir neçə varsa hər birini ayrı sətirdə; tapmadınsa «YOXDUR» yaz. Link uydurma.`;
  const body = JSON.stringify({ contents: [{ role: "user", parts: [{ text: tapsiriq }] }], tools: [{ google_search: {} }], generationConfig: { temperature: 0, maxOutputTokens: 800 } });
  // 2026-12-09: hər iki açarda gemini-flash-latest 429 verdi və 2 sorğu həddi lite modelə çatmağa qoymadı. İndi model × açar (≤ 4), 429-da qısa gözləmə.
  let sorgu = 0;
  const hedd = Math.min(Number(ctx.env.SAHIB_GEMINI_AXTAR_SAY || 4), Number(ctx.env.SAHIB_GEMINI_MAX || 24) - ctx.say.gemini);
  for (const key of keys) for (const model of models) {
    if (sorgu >= hedd) return [];
    sorgu++; ctx.say.gemini++;
    try {
      const r = await ctx.fetch(`${GEMINI}/${model}:generateContent`, { method: "POST", body, headers: { "x-goog-api-key": key, "content-type": "application/json" }, signal: AbortSignal.timeout(90000) });
      if (!r?.ok) { ctx.log(`sahib-bot: Gemini axtarış ${model} — ${r?.status}`); if (r?.status === 429) await yat(ctx, 2500); continue; }
      const j = await r.json().catch(() => ({})), c = j?.candidates?.[0];
      const metin = (c?.content?.parts || []).filter(p => !p.thought).map(p => p.text || "").join("\n");
      const uris = (c?.groundingMetadata?.groundingChunks || []).map(x => x?.web?.uri).filter(Boolean);
      const lar = new Map();
      for (const m of `${metin}\n${uris.join("\n")}`.matchAll(X_STATUS_RE)) lar.set(m[2], m[1]);
      // qrounding bağlantıları çox vaxt yönləndirmədir (vertexaisearch…) — Location başlığından X linki oxunur.
      for (const u of uris.filter(x => /vertexaisearch\.cloud\.google\.com\/grounding-api-redirect/.test(x)).slice(0, 6)) {
        try { const rr = await ctx.fetch(u, { redirect: "manual", signal: AbortSignal.timeout(15000) }); const loc = rr?.headers?.get?.("location") || ""; for (const m of loc.matchAll(X_STATUS_RE)) lar.set(m[2], m[1]); } catch {}
      }
      if (lar.size) return [...lar].slice(0, 6).map(([id, a]) => ({ id, a }));
    } catch (e) { ctx.log(`sahib-bot: Gemini axtarış ${model} — ${qisa(e?.message || e, 80)}`); }
  }
  return [];
}
// @hesab oxunmayıbsa (ekran şəklində görünmür): tanış hesabların (isti hesablar + Videolentdə ən çox çıxanlar + sahibin növbəsindəkilər) lentinin ilk səhifələri
// mətnə görə axtarılır. Vaxt büdcəsi var (SAHIB_X_BUTCE_MS, 90 s) — bot dövrəsini tutmasın.
async function xHesabsiz(ctx, ek, sinaq) {
  const metn = clean(ek.metn || ek.izah);
  if (metnKat(metn).length < 8) return null;
  const say = new Map(), artir = (a, n = 1) => { const h = String(a || "").replace(/^@/, ""); if (/^[A-Za-z0-9_]{1,15}$/.test(h)) say.set(h, (say.get(h) || 0) + n); };
  for (const h of readJson(path.join(ctx.root, ".github", "x-isti-hesablar.json"))?.hesablar || []) artir(h.a, 50);
  const sahibHesab = new Set();
  for (const it of [...repoSiyahi(ctx), ...(() => { try { return ctx.novbe.oxu().data.items; } catch { return []; } })()]) { artir(it.a, 40); if (it.a) sahibHesab.add(String(it.a).replace(/^@/, "")); }
  try { for (const it of await canliReels(ctx)) artir(it.a); } catch {}
  const hesablar = [...say].sort((x, y) => y[1] - x[1]).slice(0, Number(ctx.env.SAHIB_X_HESAB_SAY || 25)).map(x => x[0]);
  ctx.log(`sahib-bot: hesabsız axtarış — ${hesablar.length} tanış hesab: ${hesablar.slice(0, 12).join(", ")}…`);
  const butce = Number(ctx.env.SAHIB_X_BUTCE_MS || 150000), t0 = Date.now(), maxS = Number(ctx.env.SAHIB_X_HESABSIZ_SEHIFE || 1);
  let baxildi = 0;
  for (const h of hesablar) {
    if (Date.now() - t0 > butce) break;
    const r = await xLent({ ...ctx, env: { ...ctx.env, SAHIB_X_SEHIFE: String(sahibHesab.has(h) ? Math.max(maxS, Number(ctx.env.SAHIB_X_HESABSIZ_SAHIB_SEHIFE || 4)) : maxS), SAHIB_X_CEHD: ctx.env.SAHIB_X_HESABSIZ_CEHD || "3" } }, h, res => res.some(p => (xAdayi(p, metn)?.bal || 0) >= 0.95));
    baxildi++;
    const a = r.posts.map(p => xAdayi(p, metn)).filter(x => x && x.bal >= 0.9).sort((x, y) => y.bal - x.bal)[0];
    if (a) return { item: a, menbe: `X-də @${h} hesabının lenti (hesab ekranda görünmürdü, tanış hesablar axtarıldı)${a.sitat ? " (sitat edilən paylaşımın videosu)" : ""}` };
  }
  sinaq.push(`X: @hesab oxunmadığı üçün ${baxildi} tanış hesabın lenti baxıldı, mətn tapılmadı`);
  return null;
}
async function xMetnAxtar(ctx, ek, sinaq) {
  const metn = clean(ek.metn || ek.izah);
  if (metnKat(metn).length < 8) { sinaq.push("X mətn axtarışı: ekrandan paylaşımın mətni oxunmadı"); return null; }
  if (!ctx.env.GEMINI_API_KEY) { sinaq.push("X mətn axtarışı: Gemini açarı yoxdur"); return null; }
  if (ctx.say.gemini + GEMINI_MESAJ > Number(ctx.env.SAHIB_GEMINI_MAX || 24)) { sinaq.push("X mətn axtarışı: Gemini payı doldu"); return null; }
  const ad = clean(ek.hesab || ek.istifadeci), ls = await geminiX(ctx, metn, ad);
  if (!ls.length) { sinaq.push(`X mətn axtarışı (Gemini + Google, «${qisa(metn, 50)}») — X linki tapmadı`); return null; }
  const adaylar = [];
  for (const l of ls) {
    const tw = await fxStatus(ctx, l.a, l.id);
    const a = xAdayi(tw, metn);
    if (a && a.bal >= 0.75) adaylar.push(a);
  }
  if (!adaylar.length) { sinaq.push(`X mətn axtarışı: tapılan ${ls.length} linkdən heç biri mətnə uyğun videolu paylaşım deyil (${ls.slice(0, 3).map(x => `x.com/${x.a}/status/${x.id}`).join(", ")})`); return null; }
  const hs = katla(ad);
  adaylar.sort((x, y) => y.bal - x.bal || (hs && (katla(y.n) === hs || katla(y.a) === hs) ? 1 : 0) - (hs && (katla(x.n) === hs || katla(x.a) === hs) ? 1 : 0) || y.v - x.v);
  return { item: adaylar[0], menbe: `X-də mətn axtarışı (Gemini + Google; FxTwitter ilə yoxlandı)${adaylar[0].sitat ? " — sitat edilən paylaşımın videosu" : ""}` };
}
// Sahibin növbəsində / paylaşılanlarda ekrandakı paylaşım artıq varmı: əvvəl növbə axtarılır (2026-12-09: @gazetory volkan videosu dünən növbəyə
// qoyulmuşdu, bot «Tapılmadı» dedi — tap() yalnız Videolent izahı «c»-ni müqayisə edirdi, bot elementinin mənbə mətni «src» baxılmırdı).
// Mətn: ekran mətni ↔ elementin src / c / başlığı (metnYaxin: emoji, durğu, diakritik fərqi aldırmır). Hesab göstərilibsə uyğun olmalıdır.
function novbedeTap(ctx, ek) {
  let b = [];
  try { b = ctx.novbe.oxu().data.items; } catch {}
  const hamisi = [...b, ...(ctx.gonderilen || []), ...repoSiyahi(ctx)].filter(x=>!x.berpa);
  const metn = clean(ek.metn || ek.izah), izahAz = clean(ek.izah_az);
  const hes = [ek.hesab, ek.istifadeci].map(katla).filter(Boolean);
  const out = [];
  for (const it of hamisi) {
    if (!/^\d{5,25}$/.test(String(it?.id || ""))) continue;
    const adlar = [it.n, it.a].map(katla).filter(Boolean);
    const hesab = hes.length ? hes.some(h => adlar.some(a => a === h || (h.length >= 4 && a.length >= 4 && (a.includes(h) || h.includes(a))))) : null;
    if (hesab === false) continue;
    const bal = Math.max(...[it.src, it.c].filter(Boolean).flatMap(t => [metn && metnYaxin(metn, t), izahAz && metnYaxin(izahAz, t)]).filter(x => x !== "" && x != null), 0);
    if (bal >= 0.75 && (hesab || bal >= 0.9)) out.push({ it, bal });
  }
  out.sort((x, y) => y.bal - x.bal);
  const tek = new Map(); for (const o of out) if (!tek.has(String(o.it.id))) tek.set(String(o.it.id), o);
  const l = [...tek.values()];
  if (!l.length) return null;
  if (l.length > 1 && l[0].bal - l[1].bal < 0.05) return null;   // birmənalı deyil — X lentinə keçilir
  return l[0].it;
}
async function axtar(ctx, ek) {
  const siyahilar = [["Videolentin canlı siyahısı", () => canliReels(ctx)], ["saytın data/reels.json-u", () => saytReels(ctx)], ["saytın X mənbə növbəsi", () => menbeReels(ctx)],
    ["sahibin siyahısı", () => { let b = []; try { b = ctx.novbe.oxu().data.items; } catch {} return [...repoSiyahi(ctx), ...b]; }]];
  let son = "";
  const sinaq = [];
  const nv = novbedeTap(ctx, ek);
  if (nv) return { item: nv, menbe: ctx.v2 ? "sahibin siyahısı" : "sahibin növbəsi (artıq var)", var: true };
  const h = clean(ek.istifadeci).replace(/^@/, "").toLowerCase(), m = clean(ek.metn || ek.izah);
  if (metnKat(m).length >= (h ? 4 : 18)) {
    const items = lentYaddasi(ctx).filter(x => (!h || x.a.toLowerCase() === h) && metnYaxin(m, x.src) >= (h ? 0.95 : 1));
    if (items.length === 1) return { item: items[0], menbe: "X lentinin son 24 saatlıq yaddaşı" };
  }
  for (const [ad, al] of siyahilar) { const r = tap(await al(), ek); if (r.item) return { item: r.item, menbe: ad }; son = r.yox; }
  sinaq.push("Videolent siyahıları (canlı, sayt, sahibin siyahısı) — yoxdur");
  try { const x = await xdenAxtar(ctx, ek, sinaq); if (x) return x; } catch (e) { sinaq.push(`X axtarışı xəta verdi (${qisa(e?.message || e, 60)})`); }
  if (!xHesab(ek)) { try { const x = await xHesabsiz(ctx, ek, sinaq); if (x) return x; } catch (e) { sinaq.push(`X hesabsız axtarış xəta verdi (${qisa(e?.message || e, 60)})`); } }
  // @hesab oxunmayıbsa, ya da hesabın lentində yoxdursa — mətn üzrə X axtarışı.
  try { const x = await xMetnAxtar(ctx, ek, sinaq); if (x) return x; } catch (e) { sinaq.push(`X mətn axtarışı xəta verdi (${qisa(e?.message || e, 60)})`); }
  let say = 0;
  for await (const [ad, items] of tarixce(ctx)) { say++; const r = tap(items, ek); if (r.item) return { item: r.item, menbe: ad }; if (/bir neçə/.test(r.yox)) son = r.yox; }
  if (say) sinaq.push(`main-in ${say} köhnə nüsxəsi — yoxdur`);
  return { yox: son || "uyğun video yoxdur", sinaq };
}

// --- Saytın qaydası -------------------------------------------------------------------------------------------------------------------
let KENAR = null;
function kenarRe(ctx) {
  if (KENAR === null) { const k = readJson(path.join(ctx.root, ".github", "video-dil", "az.json"))?.x?.kenar; try { KENAR = k ? new RegExp(k, "iu") : false; } catch { KENAR = false; } }
  return KENAR || null;
}
// Mətndə müxalifət saytının tam adı, ünvanı, hesabı və ya həştəqi. Tək söz sayılmır: «Hava Meydan Komutanlığı» aerodromdur,
// «azadlıq» və «toplum» adi sözdür (sahib, 2026-12-25: «Bu səhvdir», KAAN videosu).
function muxalifMetn(metn, j) {
  const kok = (j?.muxalifet || []).map(katla).filter(Boolean), adlar = (j?.muxalifet_adlar || []).map(x => String(x).toLocaleLowerCase("az"));
  const t = String(metn || "").toLocaleLowerCase("az");
  const soz = s => " " + s.split(/[^\p{L}\p{N}\p{M}]+/u).map(katla).filter(Boolean).join(" ");
  const duz = soz(t), ad = adlar.find(x => (x.includes(".") ? t.includes(x) : duz.includes(soz(x))));
  if (ad) return ad;
  const hesab = [...t.matchAll(/(?:@|(?:t\.me|instagram\.com|x\.com|twitter\.com|facebook\.com|youtube\.com)\/@?)([a-z0-9_.]{3,40})/g)].map(m => katla(m[1]));
  const teq = [...t.matchAll(/#([\p{L}\p{N}\p{M}_]+)/gu)].map(m => katla(m[1])), tam = adlar.map(katla);
  return kok.find(k => hesab.some(h => h.includes(k))) || tam.find(k => teq.some(h => h.includes(k))) || "";
}
// → "" (keçir) və ya sahibə yazılan səbəb. Yalnız ilkin, ucuz yoxlama — əsas qapılar sosial-video-dadır.
function qaydaYox(ctx, { id, title, n, link, a = "" }) {
  const pozur = ctx.app?.xariciPozur || ctx.app?.policyViolation;
  if (typeof pozur !== "function") return "saytın qaydası yüklənmədi — növbəyə yazılmır";
  // Sahibin istisnası (sahib, 2026-12-11: «Müxalifət deyil»; seçim «Yalnız mənim göndərdiyim»): sahibin özünün göndərdiyi video Azərbaycan və
  // rəhbərliyi mövzusunda olsa da keçir (topics.cjs sahibIzin — sahibBot). Müxalifət hesabı/mətni və bağlı sayt yenə rədd olunur.
  const j = readJson(path.join(ctx.root, ".github", "video-kanal.json")), mux = (j?.muxalifet || []).map(katla).filter(Boolean);
  const mx = mux.find(m => [a, n].some(s => katla(s).includes(m))) || muxalifMetn(title, j);
  if (mx) return `müxalifət mənbəyi (${mx}) — qırmızı xətt 2, növbəyə düşmür`;
  if (pozur({ id, kind: "x", title, summary: title, category: "dunya", lang: "az", source: n, sourceUrl: link, sahibBot: 1 })) return "saytın mənbə qaydasına görə (qırmızı xətt 2: bağlı sayt) — növbəyə düşmür";
  if (kenarRe(ctx)?.test(title)) return "qan qaydasına görə (mətndə qan, meyit və ya ölüm anı var) — növbəyə düşmür";
  return "";
}
const istiM = (ctx, a) => (readJson(path.join(ctx.root, ".github", "x-isti-hesablar.json"))?.hesablar || []).find(h => String(h.a).toLowerCase() === String(a).toLowerCase())?.m || "";
const M_IZINLI = new Set(["maraqli", "kino", "idman", "xeber", "texnika", "elm", "yemek"]);   // .github/video-dil/az.json x.movzular

// X paylaşımı → növbə elementi və ya { yox }. r: Videolentdəki sətir (varsa: izahı «c» və mövzusu oradan).
async function xElement(ctx, { a, id, r = null, arxiv = false, sahibMetni = "" }) {
  // Profil lentində artıq yoxlanmış media varsa, eyni postu ikinci dəfə oxumağa ehtiyac yoxdur.
  let tw = arxiv ? null : r?.tw && String(r.tw.id) === String(id) && mp4(r.tw.media?.videos?.[0]) ? r.tw : await fxStatus(ctx, a || r?.a, id);
  if (tw && !tw.media?.videos?.length && tw.quote?.media?.videos?.length) {
    const quote = xAdayi(tw, tw.text);
    if (!quote) return { yox: "sitatdakı video mənbəyi oxunmadı" };
    const yox = qaydaYox(ctx, { id, title: clean(tw.text), n: clean(tw.author?.name), a: clean(tw.author?.screen_name || a), link: `https://x.com/i/status/${id}` });
    if (yox) return { yox };
    tw = quote.tw; id = quote.id; a = quote.a; r = null;
  }
  if (!tw && !r) return { oxunmadi: true, yox: "X paylaşımı oxunmadı (silinib, gizlidir və ya FxTwitter cavab vermir) — bir az sonra yenidən göndərin" };
  const video = (tw?.media?.videos || [])[0];
  if (tw && !video) return { yox: "bu X paylaşımında video yoxdur" };
  const u = tw ? mp4(video) : String(r.u || "");
  if (!/^https:\/\/video\.twimg\.com\/[^\s]+\.mp4(\?[^\s]*)?$/.test(u)) return { yox: "videonun faylı alınmadı (X açıq mp4 vermir)" };
  const dur = Number(video?.duration || r?.dur) || 0;
  if (!ctx.v2 && dur > MAX_S) return { yox: `klip ${Math.round(dur)} s-dir — 3 dəqiqə qaydası (bütöv, ${MAX_S} s-dək; yarımçıq kəsilmir) — növbəyə düşmür` };
  const hesab = clean(tw?.author?.screen_name) || a || r?.a || "";
  if (!/^[A-Za-z0-9_]{1,20}$/.test(hesab)) return { yox: "X hesabı oxunmadı" };
  // Başlıqla təsviri bir sətrə yığma. İlk sətri montaj ayrıca oxuyur.
  const metn = t => String(t ?? "").replace(/https?:\/\/\S+/gi," ").split(/\r?\n/)
    .map(clean).filter(Boolean).join(ctx.v2 ? "\n" : " ");
  const c = clean(r?.c), src = metn(tw?.text) || metn(r?.src) || (!c ? metn(sahibMetni) : ""), link = `https://x.com/${hesab}/status/${id}`;
  const n = clean(r?.n) || clean(tw?.author?.name) || hesab;
  // Qısa mətn rədd səbəbi deyil (sahib, 2026-12-10 — @tnglngx480156, çincə 13 simvol: «Tapılmadı … mətni çox qısadır»): sahibin videosunda
  // izahı sosial-video kadrdan və danışığın yazısından yazır (video-dunya.cjs gorunti: sahib). X mətni boşdursa Telegram izahı kadr təhlilinə ipucu verir.
  if (!ctx.v2 && !c && !src) return { yox: "X paylaşımında mətn yoxdur. Linklə eyni mesajda videonun mövzusunu yazın. Bir söz də kifayətdir." };
  const yox = qaydaYox(ctx, { id, title: c || src, n, link, a: hesab });
  if (yox) return { yox };
  const m = [r?.m, istiM(ctx, hesab)].find(x => M_IZINLI.has(String(x || ""))) || "maraqli";
  const ts = Number(tw?.created_timestamp) * 1000, t = Number.isFinite(ts) && ts > 0 ? new Date(ts).toISOString() : clean(r?.t) || new Date(ctx.now()).toISOString();
  return { item: { id: String(id), a: hesab, n, u, t, v: Number(tw?.views ?? r?.v) || 0, m, ...(c ? { c } : { fx: 1 }),
    ...(!c || (ctx.v2 && src) ? { src: src.slice(0, 600) } : {}), ...(dur ? { dur: Math.round(dur * 10) / 10 } : {}), link,
    gelib: new Date(ctx.now()).toISOString(), qeyd: `sahibin Telegram tapşırığı (bot)${tw?.possibly_sensitive ? "; X: possibly_sensitive" : ""}${c ? "" : "; izahı sosial-video yazır (X mətn sorğusu)"}` } };
}

// Kanal paylaşımı (video-kanal.cjs elIle): yalnız siyahıdakı mənbələrin öz kanalı/hesabı (qırmızı xətt 2).
function kanalElement(ctx, l) {
  if(l.tur==="aciq") {
    if (!ctx.v2 || aciqLink(l.link)?.id!==l.id) return {yox:"Video keçidi təsdiqlənmədi."};
    return {item:{...aciqLink(l.link),gelib:new Date(ctx.now()).toISOString()}};
  }
  const j = readJson(path.join(ctx.root, ".github", "video-kanal.json")) || {}, mux = (j.muxalifet || []).map(katla).filter(Boolean);
  const gelib = new Date(ctx.now()).toISOString();
  if (l.tur === "tg") {
    const k = (j.telegram || []).find(x => x?.aktiv !== false && String(x.kanal).toLowerCase() === l.kanal.toLowerCase());
    if ((!k && (!ctx.v2 || (j.telegram||[]).some(x=>String(x.kanal).toLowerCase()===l.kanal.toLowerCase()))) || mux.some(m => katla(l.kanal).includes(m))) return { yox: `t.me/${l.kanal} siyahıda yoxdur — yalnız siyahıdakı xəbər saytlarının öz kanalı götürülür (qırmızı xətt 2; yeni mənbə koordinator vasitəsilə əlavə olunur)` };
    if(!k) return {item:{id:"tg-"+l.kanal.toLowerCase()+"-"+l.post,tur:"kanal",a:l.kanal,n:l.kanal,link:"https://t.me/"+l.kanal+"/"+l.post,gelib}};
    return { item: { id: `tg-${k.kanal.toLowerCase()}-${l.post}`, tur: "kanal", a: k.kanal, n: k.ad || k.kanal, link: `https://t.me/${k.kanal}/${l.post}`, gelib, qeyd: "sahibin Telegram tapşırığı (bot)" } };
  }
  if (l.hesab && ((j.instagram||[]).some(x=>x.aktiv===false && String(x.hesab).toLowerCase()===l.hesab.toLowerCase()) || mux.some(m=>katla(l.hesab).includes(m)) || !ctx.v2 && !(j.instagram || []).some(x => x?.aktiv !== false && String(x.hesab).toLowerCase() === l.hesab.toLowerCase())))
    return { yox: `instagram.com/${l.hesab} siyahıda yoxdur — Instagram videosu yalnız siyahıdakı hesablardan Business Discovery ilə alınır (pleyerdən fayl çıxarılmır)` };
  return { item: { id: `ig-${l.kod}`, tur: "kanal", ...(l.hesab ? { a: l.hesab } : {}), link: `https://www.instagram.com/reel/${l.kod}/`, gelib, qeyd: "sahibin Telegram tapşırığı (bot); Instagram videosu" } };
}

function novbeyeDusdu(r, it) {
  const link = linkOf(it), yer = r.n ? " (" + r.n + "-ci)" : "";
  const kesim = r.v2 && it.dur > 180 ? "\nVideo 3 dəqiqədən uzundur. İlk 90 saniyəsi hazırlanacaq." : "";
  if (r.veziyyet) return "ℹ️ " + link + "\n" + r.veziyyet;
  if (r.paylasilib) return "ℹ️ Bu video artıq paylaşılıb: " + link;
  if (r.tecili) return r.v2 ? "⚡ Təcili tapşırığı qəbul etdim. İkinci təsdiq tələb olunmur. " + link + kesim : "⚡ Təcili sorğu göndərildi. Növbədə bir saat üstünlük veriləcək. " + link;
  if (r.tekrar) return "♻️ Yenidən növbəyə əlavə edildi: " + link + "\nYenidən yoxlanacaq.";
  if (r.var) return "ℹ️ Artıq növbədədir" + yer + ": " + link + (r.info ? "\n" + r.info : "");
  const ad = it.tur === "kanal" || it.tur === "tgfile" || !(it.c || it.src) ? link : "@" + it.a + " — " + qisa(it.c || it.src, 120);
  return (r.v2 ? "✅ Tapşırığı qəbul etdim. " : "✅ Növbəyə düşdü" + yer + ": ") + ad +
    "\nYoxlamalardan keçsə, ikinci təsdiq istəmədən göndərəcəyəm. TikTok-a qaralama kimi gedir." + kesim +
    (r.v2 && ["aciq","kanal"].includes(it.tur) ? "\nVideo açıq və faylı əlçatan olmalıdır." : it.tur === "kanal" && /^ig-/.test(it.id) ? "\nInstagram videosu yalnız siyahıdakı hesablarda tapılsa hazırlanacaq." : "");
}

function eyniBerpa(x,it) {
  return x.berpa && (x.berpa.msg === it.berpa.msg ||
    x.id === it.id && it.berpa.nets.some(n=>x.berpa.nets.includes(n)));
}
// Demon əmri 24 saatdan sonra götürmür. Paylaşılmadan vaxtı bitmiş əmr yenisinə
// mane olmasın. Hansısa hesaba artıq çatıbsa, qəbuldan sonra yazılan mesaj lazımdır.
const berpaBitib = (x,now) => !x.edildi && now - Date.parse(x.gelib) >= 86400e3;
// Təkrar video hesablara çatıb və sahib onu da silibsə, yeni mesajla yeni əmr
// verir. Göndəriş hələ gedirsə, ikinci əmr açılmır: bütün hesabların qəbulu
// və ya ilk qəbuldan sonra bir saat gözlənilir.
// Mesaj sonuncu qəbuldan sonra yazılmalıdır: əvvəl yazılan mesaj silinmiş video barədə deyil.
// Jurnal bir gün yarımlıqdır: orada qeyd qalmayıbsa, bütün hesabların qəbul
// etdiyi (edildi) tapşırıqdan bir gün sonra yazılan mesaj kifayətdir.
const berpaVerilib = (x,it,hal,now,yazilib) => it.berpa.msg > x.berpa.msg && (hal?.s === 1 && hal.v2 ?
  hal.son > 0 && yazilib > hal.son && (x.edildi || x.berpa.nets.every(n=>hal.nets.split("+").includes(n)) || now - hal.t*1000 >= 3600e3) :
  !!x.edildi && yazilib - Date.parse(x.gelib) >= 86400e3);
// Yalnız sahibin öz mesajında yazdığı əmr. Linkin açıqlaması, ekran şəkli,
// yönləndirmə və ya cavab verilən başqa mesaj təkrar paylaşım icazəsi vermir.
function berpaOxu(msg,env) {
  if (!sahibdir(msg,env) || msg.from?.is_bot !== false || String(msg.from.id) !== sahibChat(env) ||
      !Number.isSafeInteger(msg.message_id) || msg.message_id <= 0 || msg.forward_origin || msg.forward_date ||
      msg.forward_from || msg.forward_from_chat || msg.forward_sender_name || msg.is_automatic_forward || msg.via_bot ||
      msg.photo || [...(msg.entities || []),...(msg.caption_entities || [])].some(x=>x.type==="text_link")) return null;
  const video = videoFayl(msg);
  const m = /^\/yeniden(?:@\w{1,32})?\s+([a-zı]+(?:\s*,\s*[a-zı]+)*)(?:\s+(.+))?$/i.exec(clean(video ? msg.caption : msg.text));
  if (!m) return null;
  const list = m[1].toLowerCase().replace(/ı/g,"i");
  const nets = list === "hamisi" ? [...Yeniden.hesablar] : list.split(/\s*,\s*/).sort();
  if (nets.some(n=>!Yeniden.hesablar.includes(n)) || new Set(nets).size !== nets.length) return null;
  const text = m[2] || "";
  if (video) return /^(?:,|\/)|https?:\/\//i.test(text) ? null : {nets,caption:text};
  if (!/^https:\/\/[a-z0-9.]+\/\S+$/i.test(text) || text.slice(8).includes("://")) return null;
  const links = linkler(text);
  if (links.length !== 1 || links[0].tur === "yox" || (links[0].tur!=="aciq" &&
      !/^https:\/\/(?:(?:www\.|mobile\.|m\.)?(?:x|twitter|fxtwitter|vxtwitter|fixupx)\.com\/(?:\w+\/status(?:es)?\/|i\/web\/status\/)|t\.me\/|(?:www\.)?(?:instagram\.com|8ulduz\.az)\/)/i.test(text))) return null;
  return {nets,link:links[0]};
}
async function berpaIsle(ctx,msg,cmd = berpaOxu(msg,ctx.env)) {
  if (!cmd || !ctx.v2) return "⚠️ Özünüz sildiyiniz video üçün /yeniden instagram və bir mənbə linki yazın və ya əmri videonun izahında verin. Bir neçə hesab üçün instagram,facebook, bütün hesablar üçün hamisi yazın.";
  let data;
  try { data = ctx.novbe.oxu().data; } catch { return "⚠️ Növbə yoxlanmadı. Bir az sonra yenidən cəhd edin."; }
  let e, l = cmd.link;
  if (!l) e = videoElement(ctx,{...msg,caption:cmd.caption});
  else {
    if (l.tur === "xeber") l = await xeberLink(ctx,l.kod);
    if (!l) return "⚠️ Orijinal video linkini göndərin.";
    if (l.tur === "x") {
      const evvel = [...data.items,...(data.arxiv || [])].find(x=>x.id===l.id && !x.berpa && imzaliElement(x,ctx.env));
      const r = evvel || repoSiyahi(ctx).find(x=>x.id===l.id) || lentYaddasi(ctx).find(x=>x.id===l.id);
      e = await xElement(ctx,{...l,r});
    } else e = kanalElement(ctx,l);
  }
  if (!e?.item) return "⚠️ " + (e?.xeta || e?.yox || "Video tapılmadı.");
  const it = elementTemiz({...e.item,gelib:new Date(ctx.now()).toISOString()});
  // Düymədə hesab yazılmır: video əvvəl hansı hesablara gedibsə, ora qayıdır.
  // Əvvəlki təkrarın hələ gözləyən hesabı da yeni montajı alır, cavabı itən yox.
  // Başqa hesaba verilmiş ayrıca əmr öz yolu ilə gedir, bununla birləşmir.
  const catan = String(it && sqOf(ctx)[it.id]?.nets || "").split("+").filter(n=>Yeniden.hesablar.includes(n));
  const evvelki = cmd.nets || !it ? [] : data.items.filter(x=>x.berpa && x.id===it.id && x.berpa.nets.some(n=>catan.includes(n)) && imzaliElement(x,ctx.env))
    .flatMap(x=>x.berpa.nets.filter(n=>!sqOf(ctx)[novbeId(x,ctx.env)]?.itib?.includes(n)));
  const nets = cmd.nets || (catan.length ? [...new Set([...catan,...evvelki])].sort() : []);
  if (!nets.length) return "⚠️ Bu videonu qəbul edən hesab tapılmadı. Linki yenidən göndərin.";
  if (it && cmd.basliq) it.basliqEnc = basliqBagla(it.id,cmd.basliq,ctx.env);
  const berpa = it && Yeniden.hazirla(it,msg.message_id,nets,ctx.env);
  if (!berpa) return "⚠️ Tapşırığı təsdiqləmək olmadı.";
  it.berpa = berpa;
  it.imza = sahibImza(it,ctx.env);
  const id = Yeniden.acar(it,ctx.env), sq = sqOf(ctx);
  if (sq[id]) return statusMetn(sq[id],ctx);
  const yazilib = Number(msg.date)*1000;
  const old = [...data.items,...ctx.gonderilen].find(x=>eyniBerpa(x,it) && !(berpaBitib(x,ctx.now()) && sq[novbeId(x,ctx.env)]?.s !== 1) &&
    !berpaVerilib(x,it,sq[novbeId(x,ctx.env)],ctx.now(),yazilib) && imzaliElement(x,ctx.env));
  if (old) {
    const hal = sq[novbeId(old,ctx.env)];
    return "ℹ️ Bu video üçün təkrar tapşırıq artıq var. " + netAd(old.berpa.nets.join("+")) +
      (hal ? "\n" + statusMetn(hal,ctx) : "") +
      (hal?.son > 0 && !(yazilib > hal.son && it.berpa.msg > old.berpa.msg) ? "\nOnu da silmisinizsə, linki yeni mesajla göndərin." : "");
  }
  const g = {id,chat:sahibChat(ctx.env),t:ctx.now(),link:linkOf(it),item:it,cehd:0,yenile:it.gelib};
  ctx.gozle.push(g);
  ctx.gonderilen.push(it);
  if (!(await novbeGonder(ctx,g))) return "⚠️ Növbə ilə əlaqə alınmadı. Sorğu saxlanıldı, yenidən sınanacaq.";
  return "✅ Yeni montaj üçün tapşırıq qəbul edildi. Seçilmiş hesablar — " + netAd(nets.join("+")) + ".";
}
// Sahib paylaşımı platformadan siləndə bot bunu bilmir və linkə köhnə qəbzlə
// cavab verir. Düymə həmin cavabın altındadır və sahibin öz mesajına bağlıdır.
const YENIDEN_DUYME = "v2y";
function yenidenCavab(msg, metn) {
  const c = cavab(msg.chat.id, metn);
  if (!/^ℹ️ [^\n]*\nQəbul edən hesablar — /.test(metn) || !(msg.message_id > 0)) return c;
  return {...c, text:c.text + "\nPaylaşımı silmisinizsə, düyməyə basın.", reply_parameters:{message_id:msg.message_id,allow_sending_without_reply:true},
    reply_markup:{inline_keyboard:[[{text:"♻️ Sildim, yenidən paylaş",callback_data:YENIDEN_DUYME}]]}};
}
// Basan və mesajın müəllifi sahibdir, düymə bu botun öz cavabındadır. → cavab mətni
async function yenidenDuyme(cb, ctx) {
  const m = cb?.message, src = m?.reply_to_message, id = sahibChat(ctx.env), key = String(ctx.env.TELEGRAM_BOT_TOKEN || "").split(":")[0];
  if (cb?.data !== YENIDEN_DUYME || !id || !key || !sahibdir(m,ctx.env) || String(cb.from?.id) !== id || cb.from.is_bot !== false ||
      m.from?.is_bot !== true || String(m.from.id) !== key || m.forward_origin || m.forward_date || m.via_bot) return "";
  if (!src || String(src.from?.id) !== id || src.from.is_bot !== false || !Number.isSafeInteger(src.message_id) || src.message_id <= 0)
    return "⚠️ Əvvəlki mesajınız tapılmadı. Linki yenidən göndərin.";
  const msg = {...src,chat:m.chat}, video = videoFayl(msg), ll = video ? [] : mesajLinkleri(msg);
  if (!video && ll.length !== 1) return "⚠️ Bir video linkini ayrıca mesajla göndərin.";
  const hal = await v2Oxu(ctx);
  if (!hal) return "⚠️ Canlı vəziyyət alınmadı. Bir az sonra yenidən basın.";
  ctx.v2 = true;
  ctx.canliSq = v2Qeyd(hal, sqOf(ctx), ctx.now(), Date.parse(ctx.env.VIDEO_SAHIB_BASLA));
  return berpaIsle(ctx,msg,video ? {caption:msg.caption} : {link:ll[0],basliq:ll[0].sahibMetni});
}
async function xLinkElement(ctx, l) {
  const snapshot = ctx.novbe.oxu();
  const tapId = items => items.find(x => !x?.berpa && String(x?.id) === l.id);
  // Qəbz və rezerv varsa mənbəyə yenidən sorğu göndərmə.
  const item = tapId(snapshot.data.items) || tapId(ctx.gonderilen) || (!ctx.v2 && tapId(repoSiyahi(ctx)));
  const hal = sqOf(ctx)[l.id];
  if (ctx.v2 && (hal?.v2 || hal?.s && hal.nets)) return { item:item || l, snapshot };
  if (item) {
    if (!ctx.v2 || item.edildi || item.dayan || !ctx.tecili && ctx.now() <= emrVaxti(item)) return { item, snapshot };
    // Təzə MP4 ünvanı yoxlanır. İmzasız köhnə ünvan yeni əmrlə imzalanmır.
    const evvel = imzaliElement(item,ctx.env);
    if (evvel && ctx.now() <= emrVaxti(item)) return { item:evvel, snapshot };
    const yeni = await xElement(ctx, l);
    if (yeni.oxunmadi && evvel) return { item:evvel, snapshot };
    if (yeni.oxunmadi && !item.u && kecmis(ctx,item,snapshot.data)) return { item:{id:l.id,a:l.a}, snapshot };
    return { ...yeni, snapshot };
  }
  const arxiv = tapId(snapshot.data.arxiv || []) || (ctx.v2 && tapId(repoSiyahi(ctx)));
  if (arxiv?.u && (!Object.hasOwn(arxiv,"imza") || imzaliElement(arxiv,ctx.env))) {
    const { oncelik, ...yenisi } = arxiv;
    return { item:{ ...yenisi, gelib:new Date(ctx.now()).toISOString() }, snapshot };
  }
  const r = tapId(lentYaddasi(ctx)) || tapId(await canliReels(ctx)) || tapId(await saytReels(ctx));
  const e = await xElement(ctx, { ...l, r });
  if (!e.oxunmadi) return e;
  const cached = tapId(await menbeReels(ctx));
  if (cached) return xElement(ctx, { ...l, r: cached, arxiv: true });
  for await (const [, items] of tarixce(ctx)) {
    const old = tapId(items);
    if (old) return xElement(ctx, { ...l, r: old, arxiv: true });
  }
  return e;
}
async function linkIsle(ctx, l, chat) {
  const basliq = ctx.v2 && l.sahibMetni;
  if (l.tur === "xeber") {
    l = await xeberLink(ctx, l.kod);
    if (!l) return "⚠️ 8ulduz xəbərində tək X video mənbəyini təsdiqləmək alınmadı. Orijinal X linkini göndərin.";
  }
  if (l.tur === "yox" || l.tur==="aciq" && !ctx.v2) return ctx.v2 ? "Açıq X, Instagram, Telegram, YouTube, TikTok və ya Facebook video linkini, yaxud faylı göndərin." : LINK_YOX;
  let e;
  try { e = l.tur === "x" ? await xLinkElement(ctx, l) : kanalElement(ctx, l); }
  catch (err) { return `⚠️ Linki yoxlamaq alınmadı (${qisa(err?.message || err, 80)})`; }
  if (e.yox) return qebulXetasi(ctx,e.yox);
  if (ctx.v2) {
    e.item={...e.item};
    delete e.item.basliqEnc;
    if (basliq) e.item.basliqEnc=basliqBagla(e.item.id,basliq,ctx.env);
  }
  const r = await elaveEt(ctx, e.item, chat, e.snapshot);
  if (r.sessiz) return qebulXetasi(ctx,"Bu videonu təcili əmrlə yenidən açmaq olmur. Vəziyyətinə /novbe ilə baxın.");
  return r.xeta ? `⚠️ ${r.xeta}` : novbeyeDusdu(r, e.item);
}
function qebulXetasi(ctx, sebeb) {
  ctx.log("Video növbəsi: " + qisa(sebeb,160));
  return ctx.v2 ? "⚠️ Video növbəyə yazılmadı. " + qisa(sebeb,300) : "";
}
async function linklerIsle(ctx, ll, chat) {
  const out = [];
  for (const l of ll) out.push(await linkIsle(ctx, l, chat));   // ardıcıl: növbədəki yer düz sayılsın
  return out.filter(Boolean).join("\n\n");
}

// Telegram şəkli → { b64, mime } və ya { xeta } (sahibə yazılan səbəb ilə).
// 2026-12-08 (18:09 UTC): üç ekran şəkli albomla gəldi, hamısına «Şəkil Telegram-dan alınmadı» cavabı getdi — köhnə kod səbəbi yazmırdı:
// 4 MB-dan böyük fayl (şəkil «fayl kimi» göndəriləndə PNG 4 MB-dan çox olur) sakitcə atılırdı, getFile xətası udulurdu, təkrar yox idi.
// İndi: bütün ölçülər böyükdən kiçiyə sınanır, sonra fayl; hər biri üçün getFile və yükləmə 3 dəfəyə qədər (SAHIB_TG_YAT_MS ara); səbəb loga və cavaba düşür.
const SEKIL_MAX = 12e6;   // Gemini inline_data: sorğu (base64 ilə) ≤ 20 MB → xam fayl ≤ ~12 MB
const TG_CEHD = 3;
const tgYat = (ctx, i) => { const n = Number(ctx.env.SAHIB_TG_YAT_MS ?? i * 1000); return n > 0 ? new Promise(r => setTimeout(r, n)) : Promise.resolve(); };
function sekilAdaylari(msg) {
  const out = [];
  if (Array.isArray(msg.photo)) for (const p of [...msg.photo].filter(x => x?.file_id).sort((x, y) => (y.width * y.height) - (x.width * x.height) || (Number(y.file_size) || 0) - (Number(x.file_size) || 0))) out.push({ id: p.file_id, boy: Number(p.file_size) || 0, ad: `şəkil ${p.width || "?"}×${p.height || "?"}` });
  if (sekilDoc(msg) && msg.document?.file_id) out.push({ id: msg.document.file_id, boy: Number(msg.document.file_size) || 0, ad: "fayl" });
  return out;
}
async function sekilAl(ctx, msg) {
  const ad = sekilAdaylari(msg), sebeb = [];
  if (!ad.length) return { xeta: "mesajda şəkil faylı yoxdur" };
  if (!ctx.token) return { xeta: "botun Telegram tokeni yoxdur" };
  for (const c of ad) {
    if (c.boy > SEKIL_MAX) { sebeb.push(`${c.ad} çox böyükdür (${(c.boy / 1e6).toFixed(1)} MB; hədd ${SEKIL_MAX / 1e6} MB)`); continue; }
    let fp = "", son = "";
    for (let i = 1; i <= TG_CEHD && !fp; i++) {
      try {
        const g = await ctx.tg({ method: "getFile", file_id: c.id });
        fp = g?.result?.file_path || "";
        if (!fp) { son = `getFile: ${qisa(clean(g?.description) || "cavab yoxdur", 80)}`; if (/too big/i.test(son)) break; }
      } catch (e) { son = `getFile: ${qisa(e?.message || e, 80)}`; }
      if (!fp && i < TG_CEHD) await tgYat(ctx, i);
    }
    if (!fp) { sebeb.push(`${c.ad} — ${son}`); continue; }
    for (let i = 1; i <= TG_CEHD; i++) {
      try {
        const r = await ctx.fetch(`https://api.telegram.org/file/bot${ctx.token}/${fp}`, { signal: AbortSignal.timeout(30000) });
        if (!r?.ok) son = `yükləmə HTTP ${r?.status || 0}`;
        else {
          const buf = Buffer.from(await r.arrayBuffer());
          if (!buf.length) son = "yüklənən fayl boşdur";
          else if (buf.length > SEKIL_MAX) { son = `fayl ${(buf.length / 1e6).toFixed(1)} MB-dır`; break; }
          else return { b64: buf.toString("base64"), mime: /\.png$/i.test(fp) ? "image/png" : /\.webp$/i.test(fp) ? "image/webp" : "image/jpeg" };
        }
      } catch (e) { son = `yükləmə: ${qisa(e?.message || e, 80)}`; }
      if (i < TG_CEHD) await tgYat(ctx, i);
    }
    sebeb.push(`${c.ad} — ${son}`);
  }
  ctx.log(`sahib-bot: şəkil alınmadı — ${sebeb.join("; ")}`);
  return { xeta: sebeb.join("; ") || "naməlum" };
}

// Sahibin sərbəst mətni → issue (sirrsiz yazan iş açır). Chat nömrəsi mətnə düşmür.
const ISSUE_MAX = 20000;
async function issueYaz(ctx, text, sekil = "") {
  const ilk = clean(String(text || "").split(/\n/).find(s => clean(s)) || sekil || "sahibin qeydi");
  const metn = `${String(text || "").trim().slice(0, ISSUE_MAX) || "(mətn yoxdur)"}\n\n---\nSahibin Telegram mesajı (bot, ${bakuVaxt(ctx.now())} Bakı).${sekil ? ` Mesajda şəkil var: ${sekil} (şəkil Telegram söhbətindədir, repoya yüklənmir).` : ""}\nBot kod dəyişikliyi etmir — koordinator baxacaq.`;
  return ctx.gonder({ tur: "issue", basliq: `[sahib] ${qisa(ilk, 80)}`, metn });
}
// Yazan işin issue-su: başlıq həmişə «[sahib] » ilə.
async function issueYarat(env, basliq, metn, f = globalThis.fetch) {
  const title = `[sahib] ${qisa(String(basliq || "").replace(/^\s*\[sahib\]\s*/i, ""), 80) || "sahibin qeydi"}`;
  const r = await ghApi({ env, fetch: f }, "POST", "/issues", { title, body: String(metn || "").slice(0, ISSUE_MAX + 1000) });
  return r.ok ? r.j?.number || 0 : null;
}

// Sahibin növbəsi: gözləyən tapşırıqlar.
function novbeMetn(ctx) {
  let data;
  try { data = ctx.novbe.oxu().data; } catch (e) { return `⚠️ Növbə budağı oxunmadı (${qisa(e?.message || e, 80)})`; }
  const items = new Map();
  for (const x of [...data.items,...ctx.gonderilen]) {
    const id = novbeId(x,ctx.env);
    if (id && !items.has(id) && (!x.berpa || imzaliElement(x,ctx.env))) items.set(id,x.berpa ? {...x,id} : x);
  }
  data = { ...data, items:[...items.values()] };
  const g = gozleyenler(ctx, data), sq = sqOf(ctx);
  const ad = it => it.berpa ? "Yenidən " + netAd(it.berpa.nets.join("+")) + " — " + linkOf(it)
    : it.tur === "tgfile" ? linkOf(it) : it.tur === "kanal" ? qisa(it.link,75) : `@${it.a} — ${qisa(it.c || it.src || it.id, 70)}`;
  const aktiv = g.slice(0, 15).map((it, i) => {
    const e = sq[it.id] || {}, now = ctx.now();
    let info = "";
    const hal = statusMetn(e, ctx);
    if (hal) info = " — " + hal;
    return (i + 1) + ". " + (oncelik(it, now) ? "⚡ " : "") + ad(it) + info;
  });
  const biten = data.items.filter(it => !gozleyir(it, sq, ctx.v2) || kecmis(ctx,it,data)).slice(-10).reverse().map(it => {
    const e = sq[it.id] || {};
    const net = String(e.nets || "").split("+").filter(Boolean).join(", ");
    const status = e.v2 ? statusMetn(e,ctx) : it.edildi && !e.s ? bitdiMetn : e.s ? "paylaşım qeydi" + (net ? " ("+net+")" : "")
      : kecmis(ctx,it,data) ? "köhnə tapşırıq, göndərilmir" : it.dayan ? "dayandırılıb" : "rədd — " + qisa(e.sebeb || "müddət həddi",80);
    return `• ${ad(it)} — ${status}`;
  });
  return [`Növbədə ${g.length} video gözləyir.`, ...aktiv, ...(g.length > aktiv.length ? [`Daha ${g.length - aktiv.length} video gözləyir.`] : []),
    ...(biten.length ? ["\nTarixçə (növbəyə daxil deyil)", ...biten] : []), ctx.sonHal || "\nNövbənin son saxlanmış qeydi göstərilir."].join("\n");
}

// Bir ekran şəkli (albomun bir elementi də) → cavablar.
async function sekilIsle(ctx, msg, id) {
  const ll = mesajLinkleri(msg);
  if (ll.length) { const m = await linklerIsle(ctx, ll, id); return m ? [cavab(id, m)] : []; }
  if (!ctx.env.GEMINI_API_KEY) return [cavab(id, `⚠️ Ekran şəkli oxunmur (Gemini açarı yoxdur). ${LINK_YOX}`)];
  if (ctx.say.gemini + GEMINI_MESAJ > Number(ctx.env.SAHIB_GEMINI_MAX || 24)) return [cavab(id, `⚠️ Botun bu dövrədəki Gemini payı (SAHIB_GEMINI_MAX) doldu — ekran şəklini bir saat sonra yenidən göndərin. ${LINK_YOX}`)];
  const sk = await sekilAl(ctx, msg);
  if (sk.xeta) return [cavab(id, `⚠️ Şəkil Telegram-dan alınmadı (${qisa(sk.xeta, 300)}). ${LINK_YOX}`)];
  let ek = await geminiSekil(ctx, sk.b64, sk.mime);
  if (!ek) return [cavab(id, `⚠️ Ekran şəkli oxunmadı (Gemini cavab vermədi). ${LINK_YOX}`)];
  // Gemini «diger» dedi, amma şəkildə hesab, @ad və ya X mətni oxunubsa (2026-12-08: X paylaşımının ekran şəkli «Qeyd edildi, koordinator baxacaq»
  // ilə bitdi — koordinator yoxdur) mənbə yenə axtarılır; heç nə oxunmayıbsa sahibə düz deyilir və link istənir. Heç nə «koordinatora» düşmür.
  const oxundu = [ek.hesab, ek.istifadeci, ek.izah, ek.metn].some(v => clean(v));
  if (ek.ekran !== "videolent" && ek.ekran !== "x" && !oxundu) return [cavab(id, `🔎 Ekran şəklindən videonun mənbəyini tapa bilmədim${clean(ek.tesvir) ? ` (${qisa(clean(ek.tesvir), 100)})` : ""}. ${LINK_YOX}`)];
  if (ek.ekran !== "videolent" && ek.ekran !== "x") ek = { ...ek, ekran: "x" };
  const t = await axtar(ctx, ek);
  const kim2 = [ek.hesab || ek.istifadeci, qisa(ek.izah || ek.metn, 80), ek.baxis].filter(Boolean).join(" · ");
  if (!t.item) return [cavab(id, `🔎 Tapılmadı (${kim2 || "ekranda hesab və izah oxunmadı"}): ${t.yox}.${t.sinaq?.length ? ` Baxdığım yerlər: ${t.sinaq.join("; ")}.` : ""} ${LINK_YOX}`)];
  const e = t.var ? t : await xElement(ctx, { a: t.item.a, id: String(t.item.id), r: t.item });
  if (e.yox) {
    const m = qebulXetasi(ctx,e.yox);
    return m ? [cavab(id,m)] : [];
  }
  const r = await elaveEt(ctx, e.item, id);
  if (r.sessiz) return ctx.v2 ? [cavab(id,"⚠️ Video yenidən açılmadı. Vəziyyətinə /novbe ilə baxın.")] : [];
  return [cavab(id, r.xeta ? `⚠️ ${r.xeta}` : `${novbeyeDusdu(r, e.item)}\n(Ekran şəklindən tapıldı: ${t.menbe}.)`)];
}
const QEYD = "📝 Qeyd edildi, amma bot bunu özü icra edə bilmir. Video istəyirsinizsə linki (X-də: Paylaş → Linki kopyala) və ya Videolent/X ekran şəklini göndərin.", QEYD_YOX = "⚠️ Qeyd yazılmadı (GitHub yazan işi başlatmadı) — bir az sonra yenidən göndərin.";
// Bir yeniləmə → cavablar (sendMessage). ctx: kontekst().
// Təsdiq yalnız sahibin şəxsi çatında bu botun konkret önizləməsinə cavabdır.
async function videoTesdiq(msg, ctx, st) {
  const q = msg.reply_to_message, id = String(msg.chat.id);
  const key = String(ctx.env.TELEGRAM_BOT_TOKEN || "").split(":")[0];
  const m = /\n8U#(\d{5,25})\.([a-f0-9]{64})(?:\.(\d{13}))?$/.exec(q?.caption || q?.text || "");
  if (!m || !key || !sahibdir(msg,ctx.env) || String(msg.from?.id) !== id ||
      String(q.chat?.id) !== id || q.from?.is_bot !== true || String(q.from.id) !== key ||
      q.forward_origin || msg.forward_origin || msg.from.is_bot)
    return "Videonun özünə cavab olaraq Təsdiq yazın.";
  const [, run_id, tesdiq, son] = m;
  if (!q.date || (son && ctx.now()>=Number(son)) || ctx.now() - q.date * 1000 > 70 * 3600000) return "Önizləmənin vaxtı bitib. Linki yenidən göndərin.";
  if ((st.icaze || []).includes(run_id)) return "Bu video artıq təsdiqlənib.";
  if (!q.video?.file_id || !(q.video.duration>0) || !q.caption || emr(msg.text)==="bax") {
    // Köhnə keçid və ya yenidən baxış heç vaxt dərc icazəsi vermir.
    const bax=await ghApi(ctx,"POST","/actions/workflows/video-baxis.yml/dispatches",{ref:"main",inputs:{run_id}});
    return bax.ok ? "Video yenidən göndəriləcək. Hələ təsdiq verilməyib. Baxdıqdan sonra videonun özünə cavab yazın." :
      "Videonu gətirmək alınmadı. Təsdiq verilməyib. Bu mesaja cavab olaraq /bax yazın.";
  }
  const w = await ghApi(ctx, "POST", "/actions/workflows/video-yeniden.yml/dispatches", {
    ref:"main", inputs:{ run_id, sebeke:"hamisi", tesdiq, sonra:"true" }
  });
  if (!w.ok) return "Təsdiq qeydə alınmadı. Yenidən cavab yazın.";
  st.icaze = [...(st.icaze || []),run_id].slice(-250);
  return "✅ Təsdiq alındı. Video gündəlik bölgüyə və hesab hədlərinə uyğun göndərişə verildi. TikTok qaralama qalır.";
}
async function isle(u, ctx) {
  let msg = u?.message;
  const kim = ayir(u, ctx.env);
  if (!kim) return [];
  const id = String(msg.chat.id);
  if (kim === "men") return [cavab(id, `Sizin chat nömrəniz: ${id}${sahibdir(msg, ctx.env) ? "\nSahib rejimi açıqdır." : ""}`)];
  if ((ctx.v2 || v2Aktiv(ctx.env)) && (msg.from?.is_bot !== false || String(msg.from.id) !== id)) return [];
  // Təkrar emal yoxdur (bot düşüb eyni yeniləməni yenidən alsa): son 300 mesaj nömrəsi.
  const st = (ctx.state.sahib ||= {}), mid = Number(msg.message_id) || 0;
  if (mid && (st.mid ||= []).includes(mid)) return [];
  if (mid) st.mid = [...st.mid, mid].slice(-300);
  if (!videoFayl(msg) && !mesajLinkleri(msg).length && ++ctx.say.mesaj > Number(ctx.env.SAHIB_MESAJ_MAX || 40)) return [cavab(id, "⚠️ Bu dövrədə çox mesaj gəldi — bir az sonra yenidən göndərin.")];
  if (emr(msg.text)==="bax" || /^(?:\/tesdiq|təsdiq|tesdiq)$/u.test(String(msg.text || "").trim().toLocaleLowerCase("az")))
    return [cavab(id, await videoTesdiq(msg,ctx,st))];
  if (istisnaSoz(msg.text)) {
    if (!sahibdir(msg, ctx.env) || String(msg.from?.id) !== id) return [];
    const hedef = reddLink(msg.reply_to_message);
    if (!hedef) return [cavab(id, "İstisna üçün rədd mesajına cavab olaraq İstisna yazın.")];
    if (!(await ctx.gonder({ tur: "istisna", element: JSON.stringify(hedef) })))
      return [cavab(id, "İstisna yazılmadı. Bir az sonra yenidən yazın.")];
    return [cavab(id, "İstisna verildi. Video yenidən növbəyə düşdü.")];
  }
  // Önbaxışa (və ya «Başlığı dəyiş» sorğusuna) yazılan cavab yeni başlıqdır.
  const D = require("./v2/duyme.cjs"), hedef = msg.text && !msg.text.trim().startsWith("/") && !mesajLinkleri(msg).length && D.basliqHedefi(msg,ctx.env);
  if (hedef) {
    if (!D.basliqOlar(D.yeniBasliq(msg.text))) return [cavab(id,"Yeni başlığı bütöv cümlə kimi yazın (ən çox 180 işarə, linksiz).")];
    const ok = await D.basliqGonder(hedef,msg.text,ctx.env,ctx.fetch,ctx.now()).catch(()=>false);
    return [cavab(id,ok ? "✏️ Yeni başlığı qəbul etdim. Video bu başlıqla hazırlanıb yenidən təsdiqinizə gələcək." : "⚠️ Başlıq göndərilmədi. Bir az sonra yenidən yazın.")];
  }
  const siyahi=emr(msg.text)==="novbe";
  const video = videoFayl(msg);
  if (video && (msg.from?.is_bot !== false || String(msg.from.id) !== id)) return [];
  if (siyahi || mesajLinkleri(msg).length || teciliEmr(msg.text || msg.caption) || msg.photo?.length || sekilDoc(msg) || video) {
    const hal = await v2Oxu(ctx);
    if (hal) {
      ctx.v2 = true;
      ctx.canliSq = v2Qeyd(hal, sqOf(ctx), ctx.now(), Date.parse(ctx.env.VIDEO_SAHIB_BASLA));
      ctx.sonHal = "\nHesabların son cavabları yoxlanıldı.";
    } else if (ctx.v2) {
      ctx.sonHal = "\nCanlı vəziyyət alınmadı. Son saxlanmış qeyd göstərilir.";
    } else if (ctx.oxu) {
      let canli = null;
      try { canli = await ctx.oxu(ctx,sqOf(ctx)); } catch { ctx.log("Bot növbənin canlı vəziyyətini oxuya bilmədi"); }
      ctx.canliSq = canli?.sq || ctx.oxunan?.sq;
      ctx.sonHal = canli?.natamam ? "\nBəzi işlərin son nəticəsi alınmadı. Son saxlanmış qeyd göstərilir." : canli ? "\nSon seçim qeydi Bakı vaxtı ilə "+bakuVaxt(canli.t).slice(11)+"."
        : "\nCanlı vəziyyət alınmadı. Son saxlanmış qeyd göstərilir.";
    }
  }
  if (siyahi) return [cavab(id, novbeMetn(ctx))];
  if (berpaEmri(msg)) return [cavab(id,await berpaIsle(ctx,msg))];
  if (teciliEmr(msg.text || msg.caption)) {
    const sekil = m => m.photo?.length || sekilDoc(m);
    const evvel = msg.reply_to_message;
    if (!mesajLinkleri(msg).length && !sekil(msg) && !videoFayl(msg) && String(evvel?.chat?.id) === id) msg = evvel;
    const links = mesajLinkleri(msg);
    if (!videoFayl(msg) && (links.length > 1 || (!links.length && !sekil(msg))))
      return [cavab(id, "Bir video linkinin əvvəlinə Təcili yazın və ya linkə, yaxud ekran şəklinə cavab olaraq /tecili göndərin.")];
    ctx = { ...ctx, tecili: true };
  }
  if (videoFayl(msg)) {
    const e = videoElement(ctx, msg);
    if (e.xeta) return [cavab(id, "⚠️ " + e.xeta)];
    const r = await elaveEt(ctx, e.item, id);
    return [cavab(id, r.xeta ? "⚠️ " + r.xeta : r.sessiz ? "Video hazırda yenidən açıla bilmir." : novbeyeDusdu(r, e.item))].map(c => yenidenCavab(msg,c.text));
  }
  // Ekran şəkli.
  if (Array.isArray(msg.photo) && msg.photo.length || sekilDoc(msg)) {
    // Albom (media_group_id): hər şəkil ayrı mesajdır, ayrı işlənir və ayrı cavab alır; cavab «📷 N-ci şəkil» ilə başlayır ki, hansına aid olduğu bilinsin.
    const qr = String(msg.media_group_id || ""), ny = qr ? ((st.qrup ||= {})[qr] = (st.qrup[qr] || 0) + 1) : 0;
    if (qr) { const ks = Object.keys(st.qrup); if (ks.length > 20) for (const k of ks.slice(0, ks.length - 20)) delete st.qrup[k]; }
    const on = t => (ny ? `📷 ${ny}-ci şəkil: ${t}` : t);
    return (await sekilIsle(ctx, msg, id)).map(m => ({ ...m, text: on(m.text) }));
  }
  const text = String(msg.text || "");
  const ll = mesajLinkleri(msg);
  if (ll.length) { const m = await linklerIsle(ctx, ll, id); return m ? [ll.length === 1 ? yenidenCavab(msg, m) : cavab(id, m)] : []; }
  return [cavab(id, (await issueYaz(ctx, text)) ? QEYD : QEYD_YOX)];
}

// izle.cjs-in kontekst qurucusu. tg: Telegram çağırışı (izle.cjs call). Testlər novbe, gonder, fetch, now verir.
function kontekst({ env = process.env, state, app, root = ROOT, token = env.TELEGRAM_BOT_TOKEN, tg = async () => null, fetch: f = globalThis.fetch, now = () => Date.now(), novbe = null, gonder: g = null, log = console.log } = {}) {
  const ctx = { env, state, app, root, token, tg, fetch: f, now, novbe: novbe || budaqNovbe(gitRunner(root)), log, say: { gemini: 0, mesaj: 0 }, gonderilen: [], gozle: [], sonTesdiq: 0 };
  if (v2Qurulub(env)) {
    ctx.v2 = true;
    ctx.canliSq = v2Qeyd({posted:[]}, sqOf(ctx), now(), Date.parse(env.VIDEO_SAHIB_BASLA));
  }
  const st = state.sahib ||= {};
  ctx.gozle = st.gozle = (Array.isArray(st.gozle) ? st.gozle : []).filter(g =>
    g && g.chat === String(sahibChat(env)) && elementTemiz(g.item) && novbeId(g.item,env) === g.id &&
    (!g.item.berpa || imzaliElement(g.item,env)) && Number.isFinite(g.t));
  ctx.gonderilen = ctx.gozle.map(g => g.item);
  ctx.gonder = g || (inputs => gonder(ctx, inputs));
  return ctx;
}

// Yazan iş (sahib-novbe.yml, sirrsiz): node sahib-bot.cjs novbe — SAHIB_ELEMENT; node sahib-bot.cjs issue — SAHIB_BASLIQ, SAHIB_METN, GH_TOKEN.
async function main(cmd, env = process.env) {
  if (cmd === "novbe") {
    const n = novbeYaz(budaqNovbe(gitRunner(process.cwd())), JSON.parse(env.SAHIB_ELEMENT || "null"));
    console.log(n ? `sahib-novbe: ${n}` : "::error::sahib-novbe budağına yazılmadı (3 cəhd)");
    if (!n) process.exitCode = 1;
  } else if (cmd === "tekrar") {
    const id = String(JSON.parse(env.SAHIB_ELEMENT || "null")?.id || ""), repoVar = (() => { try { return (JSON.parse(fs.readFileSync(path.join(ROOT, ".github", FAYL_AD), "utf8")).items || []).some(x => String(x?.id) === id); } catch { return false; } })();
    const n = novbeTekrar(budaqNovbe(gitRunner(process.cwd())), id, Date.now(), repoVar);
    console.log(n ? `sahib-novbe tekrar: ${n}` : "::error::sahib-novbe budağına yazılmadı (3 cəhd)");
    if (!n) process.exitCode = 1;
  } else if (cmd === "istisna") {
    const n = novbeIstisna(budaqNovbe(gitRunner(process.cwd())), JSON.parse(env.SAHIB_ELEMENT || "null"));
    console.log(n ? `sahib-novbe istisna: ${n}` : "::error::sahib-novbe budağına istisna yazılmadı (3 cəhd)");
    if (!n) process.exitCode = 1;
  } else if (cmd === "issue") {
    const no = await issueYarat(env, env.SAHIB_BASLIQ, env.SAHIB_METN);
    console.log(no != null ? `sahib: issue #${no}` : "::error::sahibin issue-su açılmadı");
    if (no == null) process.exitCode = 1;
  } else { console.log("istifadə: sahib-bot.cjs novbe|tekrar|istisna|issue"); process.exitCode = 2; }
}

module.exports = { yenidenDuyme, YENIDEN_DUYME, aciqLink, basliqAc, imzaliElement, telegramVideoAl, teciliTekrar, oncelik, novbeTekrar, novbeIstisna, tekrarTemiz, istisnaSoz, reddLink, BUDAQ, FAYL_AD, MAX_S, SAHELER, TESDIQ_DEQ, ayir, isle, kontekst, tesdiq, novbeYaz, issueYarat, sahibChat, sahibdir, linkler, mp4, elementTemiz, novbeTemiz, bosNovbe, budaqNovbe, gitRunner,
  baxisAraligi, tap, axtar, metnYaxin, metnKat, xLent, xApiLent, xAdayi, sebebDost, sebebNovu, bildir, paylasildi, linkOf, qaydaYox, xElement, kanalElement, gozleyenler, EKRAN_PROMPT };
if (require.main === module) main(process.argv[2]).catch(e => { console.error(`sahib-bot: ${e?.message || e}`); process.exitCode = 1; });
