"use strict";
// Birbaşa tapşırığı yalnız öz ictimai kanalımıza göndəririk. Şəxsi təsdiq çatının
// nömrəsi, faylın ilkin izahı və botun xidmət yazıları burada istifadə edilmir.
const fs = require("node:fs");
const Q = require("./qayda.cjs");
const KANAL = "@sekkizulduz_az";
// Kanal və qəbz eyni mətni işlətməlidir. Mənbənin xam mətnini əlavə etmə.
function kanalYazisi(x) {
  if (!x?.sahib) return "";
  const {title,tesvir,kino,film,dil}=x;
  return Q.yazi({title,tesvir,kino,film,dil,sahib:true}).slice(0,900);
}
async function gonder(file, x, { env, fetch: f = globalThis.fetch, state, log }) {
  const chat = String(env.TELEGRAM_CHAT || KANAL).trim();
  if (!x?.sahib || x.sinaq || x.dayan || !env.TELEGRAM_BOT_TOKEN || !x.id ||
      chat === String(env.SAHIB_TELEGRAM || "").trim() ||
      !(chat.toLowerCase() === KANAL || /^-100\d{6,}$/.test(chat))) return null;
  // Əvvəlki sorğu eyni hesabın növbəsində gözləyərkən də limit gələ bilər.
  if (require("./ritm.cjs").gonderisBagli(state,"telegram",x)) return null;
  const n = fs.statSync(file).size;
  if (!n || n > 49e6) return null;
  const caption = kanalYazisi(x);
  if (!caption) return null;
  const form = new FormData();
  form.append("chat_id", chat);
  form.append("caption",caption);
  form.append("supports_streaming","true");
  form.append("video",new Blob([fs.readFileSync(file)], { type:"video/mp4" }),"video.mp4");
  let res;
  try {
    res = await f(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/sendVideo`,{
      method:"POST",body:form,redirect:"error",signal:AbortSignal.timeout(90000)
    });
  } catch (e) {
    // Yalnız bağlantının yaranmadığı məlum olduqda imzalı növbə
    // yenidən cəhd edə bilər. Sorğu gedəndən sonra itən cavab rədd deyil.
    const sebeb = e?.cause;
    const xetalar = sebeb instanceof AggregateError ? sebeb.errors : [sebeb];
    const evvel = new Set(["ENOTFOUND","EAI_AGAIN","ECONNREFUSED","ENETUNREACH","EHOSTUNREACH","UND_ERR_CONNECT_TIMEOUT"]);
    if (xetalar.length && xetalar.every(err=>evvel.has(err?.code))) {
      log?.("v2 post: telegram — bağlantı qurulmadı, göndəriş növbədə qalır");
      return null;
    }
    throw e;
  }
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
  return { net:"telegram", id:String(r.message_id), link:/^\w+$/.test(ad) ? `https://t.me/${ad}/${r.message_id}` : "" };
}
module.exports = { gonder, KANAL, kanalYazisi };
