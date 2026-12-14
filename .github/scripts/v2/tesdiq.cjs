"use strict";
// Qeyri-Azərbaycan video (hava və sahibin növbəsi istisna) sahibin botuna gedir. Təsdiqdən sonra paylaşılır.
const fs = require("fs"), path = require("path"), crypto = require("crypto");
const Q = require("./qayda.cjs");
const YOL = ".github/video-v2-tesdiq.json";
function tokenOf(id) { return crypto.createHash("sha1").update(String(id)).digest("hex").slice(0, 12); }
function duymə(data) {
  const m = /^v2([tr]):([a-f0-9]{12})$/.exec(String(data || ""));
  if (!m) return null;
  return { token: m[2], qerar: m[1] === "t" ? "tesdiq" : "redd" };
}
function metn(x) {
  const bas = String(x.title || "").slice(0, 180);
  const menbe = String(x.source || x.hesab || x.link || "").slice(0, 120);
  return `Təsdiq gözləyir.\n${bas}\nMənbə: ${menbe}\n8U2#${tokenOf(x.id)}`;
}
function klaviatura(id) {
  const t = tokenOf(id);
  return { inline_keyboard: [[{ text: "Təsdiq", callback_data: `v2t:${t}` }, { text: "Rədd", callback_data: `v2r:${t}` }]] };
}
function forma(fields, file) {
  const b = `----v2${Date.now()}`;
  const parts = [];
  for (const [k, v] of Object.entries(fields)) parts.push(Buffer.from(`--${b}\r\nContent-Disposition: form-data; name="${k}"\r\n\r\n${v}\r\n`));
  parts.push(Buffer.from(`--${b}\r\nContent-Disposition: form-data; name="video"; filename="video.mp4"\r\nContent-Type: video/mp4\r\n\r\n`));
  parts.push(fs.readFileSync(file));
  parts.push(Buffer.from(`\r\n--${b}--\r\n`));
  return { body: Buffer.concat(parts), boundary: b };
}
async function gonder(env, file, x, f = globalThis.fetch) {
  const chat = String(env.SAHIB_TELEGRAM || "").trim();
  if (!chat || !env.TELEGRAM_BOT_TOKEN || !file || !fs.existsSync(file)) return false;
  const { body, boundary } = forma({
    chat_id: chat,
    caption: metn(x).slice(0, 1000),
    reply_markup: JSON.stringify(klaviatura(x.id)),
  }, file);
  try {
    const r = await f(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/sendVideo`, {
      method: "POST",
      headers: { "content-type": `multipart/form-data; boundary=${boundary}` },
      body, signal: AbortSignal.timeout(20000),
    });
    const j = await r.json().catch(() => ({}));
    return j?.ok && j.result?.message_id ? j.result.message_id : 0;
  } catch { return 0; }
}
function saxla(dir, id, src) {
  const token = tokenOf(id);
  const yer = path.join(dir, "gozle");
  fs.mkdirSync(yer, { recursive: true });
  const fayl = path.join(yer, `${token}.mp4`);
  fs.copyFileSync(src, fayl);
  return { token, fayl };
}
function qeyd(state, x, yer, now) {
  const token = yer.token;
  state.gozle = (state.gozle || []).filter(g => g && g.token !== token);
  state.gozle.push({ token, id: String(x.id), title: String(x.title || "").slice(0, 180), source: String(x.source || ""), fayl: yer.fayl, t: now, until: now + Q.tesdiqSan(x) * 1000, nov: x.nov || "", az: false });
  state.gozle = state.gozle.slice(-20);
}
async function qerarAl(env, f = globalThis.fetch) {
  const token = String(env.VIDEO_V2_GH_TOKEN || env.GITHUB_TOKEN || env.GH_TOKEN || "").trim();
  if (!token || typeof f !== "function") return [];
  const repo = env.VIDEO_V2_REPO || env.GITHUB_REPOSITORY || "8ulduz/8ulduz";
  try {
    const r = await f(`https://api.github.com/repos/${repo}/contents/${YOL}?ref=video-v2-durum`, {
      headers: { authorization: `Bearer ${token}`, accept: "application/vnd.github+json", "user-agent": "8ulduz-video-v2" },
      signal: AbortSignal.timeout(4000),
    });
    if (!r?.ok) return [];
    const j = await r.json();
    const metnF = Buffer.from(String(j.content || "").replace(/\n/g, ""), "base64").toString("utf8");
    const list = JSON.parse(metnF);
    return Array.isArray(list) ? list : [];
  } catch { return []; }
}
async function qerarYaz(env, qerar, f = globalThis.fetch) {
  const token = String(env.GH_TOKEN || env.GITHUB_TOKEN || "").trim();
  if (!token || !qerar?.token) return false;
  const repo = env.GITHUB_REPOSITORY || "8ulduz/8ulduz";
  const kohne = await qerarAl({ ...env, VIDEO_V2_GH_TOKEN: token, VIDEO_V2_REPO: repo }, f);
  const list = [...kohne.filter(x => x && x.token !== qerar.token), { token: qerar.token, qerar: qerar.qerar, t: Date.now() }].slice(-40);
  const K = require("./kecid.cjs");
  const r = await K.metnYaz(f, token, repo, YOL, JSON.stringify(list), "Video v2 təsdiq", { yalnizBudaq: true });
  return Boolean(r?.ok);
}
module.exports = { tokenOf, duymə, metn, klaviatura, gonder, saxla, qeyd, qerarAl, qerarYaz, YOL };
