"use strict";
// Kölgə rejimi: hazır video və başlıq sahibin bot söhbətinə gedir. Paylaşım təsdiqi soruşulmur.
const fs = require("fs");
const { gizle } = require("./log.cjs");
function caption(x) {
  const bas = String(x.title || "").replace(/\s+/g, " ").trim().slice(0, 180);
  const menbe = String(x.link || x.source || "").slice(0, 200);
  return `v2 önizləmə\n${bas}\n${menbe}\nCanlı paylaşım bağlıdır. Bu, göndəriləcək videonun özüdür.`;
}
async function gonder({ file, meta, env = process.env, log = () => {}, send = null } = {}) {
  const chat = String(env.SAHIB_TELEGRAM || "").trim(), token = env.TELEGRAM_BOT_TOKEN;
  if (!/^-?\d{3,20}$/.test(chat) || !token) return { ok: false, sebeb: "sahibin söhbəti qurulmayıb" };
  const cap = caption(meta);
  const fn = send || (async p => {
    const B = require("../video-baxis.cjs");
    let q = p.file;
    const boy = fs.statSync(p.file).size;
    if (boy > B.MAX) {
      const dest = `${p.file}.onizle.mp4`;
      q = B.kicilt({ file: p.file, m: { duration: p.meta.duration || 1, acodec: p.meta.audio ? "aac" : "" } }, dest).file;
    }
    return B.videoGonder({ token, chat, file: q, caption: cap, m: { duration: p.meta.duration || 1, width: 1080, height: 1920 } });
  });
  try {
    const r = await fn({ file, meta, token, chat, caption: cap });
    if (r?.ok === true && r?.result?.video?.file_id) return { ok: true };
    return { ok: false, sebeb: `telegram ${r?.error_code || r?.code || "cavab yox"}` };
  } catch (e) { return { ok: false, sebeb: gizle(e.message || e, env).slice(0, 160) }; }
}
function bildir(env, text, f = globalThis.fetch) {
  return require("../sahib-bot.cjs").bildir(env, text, f);
}
module.exports = { caption, gonder, bildir };
