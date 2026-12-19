"use strict";
// Birbaşa tapşırığı yalnız öz ictimai kanalımıza göndəririk. Şəxsi təsdiq çatının
// nömrəsi, faylın ilkin izahı və botun xidmət yazıları burada istifadə edilmir.
const fs = require("node:fs");
const Q = require("./qayda.cjs");
const KANAL = "@sekkizulduz_az";
// Telegram-ın təsdiqlədiyi məhz bu montajı eyni bot yenidən yükləmədən
// sahibin şəxsi nəticə mesajında işlədə bilər. Fayl açarı diskə yazılmır.
const hazir = new WeakMap();
async function gonder(file, x, { env, fetch: f = globalThis.fetch, state, log }) {
  const chat = String(env.TELEGRAM_CHAT || KANAL).trim();
  if (!x?.sahib || x.sinaq || x.dayan || !env.TELEGRAM_BOT_TOKEN || !x.id ||
      chat === String(env.SAHIB_TELEGRAM || "").trim() ||
      !(chat.toLowerCase() === KANAL || /^-100\d{6,}$/.test(chat))) return null;
  // Əvvəlki sorğu eyni hesabın növbəsində gözləyərkən də limit gələ bilər.
  if (state?.fasileSon?.telegram > Date.now()) return null;
  const n = fs.statSync(file).size;
  if (!n || n > 49e6) return null;
  const caption = Q.yazi({ title:x.title, tesvir:x.tesvir, kino:x.kino, film:x.film, dil:x.dil });
  if (!caption) return null;
  const form = new FormData();
  form.append("chat_id", chat);
  form.append("caption",caption.slice(0,900));
  form.append("supports_streaming","true");
  form.append("video",new Blob([fs.readFileSync(file)], { type:"video/mp4" }),"video.mp4");
  const res = await f(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/sendVideo`,{
    method:"POST",body:form,redirect:"error",signal:AbortSignal.timeout(90000)
  });
  const j = await res.json();
  if (state && (res.status === 429 || j?.error_code === 429)) {
    const s = Number(j?.parameters?.retry_after);
    const ara = Number.isSafeInteger(s) && s > 0 ? s : 60;
    const fasilə = state.fasileSon ||= {};
    fasilə.telegram = Math.max(fasilə.telegram || 0, Date.now() + ara*1000);
    log?.("v2 post: telegram — kanalın sorğu həddi, " + ara + " s fasilə");
  }
  if (j?.ok === false && res.status >= 400 && res.status < 500) return null;
  const r = j?.result;
  const ad = String(r?.chat?.username || "").toLowerCase();
  const eyni = chat.startsWith("@") ? "@" + ad === chat.toLowerCase() : String(r?.chat?.id) === chat;
  if (!res.ok || !j?.ok || !eyni || r?.chat?.type !== "channel" || !r.video?.file_id ||
      !Number.isSafeInteger(r.message_id) || r.message_id <= 0) throw Error("Kanalın cavabı dəqiq deyil");
  const qebz = { net:"telegram", id:String(r.message_id), link:/^\w+$/.test(ad) ? `https://t.me/${ad}/${r.message_id}` : "" };
  hazir.set(qebz, { video:r.video.file_id, id:String(x.id) });
  return qebz;
}

// null — adi mətn cavabına qayıt. Cavab itibsə ikinci mesaj yaratma.
async function sahibVideosu(env, x, r, nets, metn, f=globalThis.fetch) {
  if (!x.sahib || !r.post.includes("telegram") || r.post.includes("tiktok") ||
      !r.tekrar.includes("tiktok") || !env.TELEGRAM_BOT_TOKEN) return null;
  const chat = require("../sahib-bot.cjs").sahibChat(env);
  if (!/^[1-9]\d{2,19}$/.test(chat) || chat===String(env.TELEGRAM_CHAT || "").trim()) return null;
  const qebz = nets.find(n=>n.net==="telegram" && hazir.has(n));
  const fayl = hazir.get(qebz);
  if (!fayl || fayl.id!==String(x.id)) return null;
  const caption = metn + "\nİndi paylaşmaq üçün videonu saxlayıb TikTok-da + → Загрузить seçin. Əl ilə paylaşsanız, sonradan gələn qaralamanı təkrar dərc etməyin.";
  if (caption.length>1024) return null;
  hazir.delete(qebz);
  try {
    const cavab=await f("https://api.telegram.org/bot"+env.TELEGRAM_BOT_TOKEN+"/sendVideo",{
      method:"POST",headers:{"content-type":"application/json"},redirect:"error",signal:AbortSignal.timeout(15000),
      body:JSON.stringify({chat_id:chat,video:fayl.video,caption,supports_streaming:true})
    });
    const j=await cavab.json();
    if (j?.ok===false && cavab.status===400) return null;
    return Boolean(cavab.ok && j?.ok && j.result?.video && require("../sahib-bot.cjs").sahibdir(j.result,env));
  } catch { return false; }
}
module.exports = { gonder, KANAL, sahibVideosu };
