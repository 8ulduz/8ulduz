"use strict";
const crypto = require("node:crypto");
function imza(key, q) {
  const h = crypto.createHmac("sha256", key).update(["8U2", q.token, q.mesaj, q.qerar, q.t].join("|"));
  // Köhnə qərarın imzasını dəyişmə. Yeni qərarın şifrəli hissəsi çıxarıla bilməz.
  if (Object.hasOwn(q,"emr")) h.update("|emr|" + q.emr);
  return h.digest("hex");
}
const musbet = n => Number.isSafeInteger(n) && n > 0;
const sahib = env => String(env.SAHIB_TELEGRAM || "").trim();
function acar(env) {
  return crypto.hkdfSync("sha256", env.TELEGRAM_BOT_TOKEN, "8ulduz-v2-tesdiq-emr-v1", sahib(env), 32);
}
function bag(q) {
  return Buffer.from(JSON.stringify([q.token,q.mesaj,q.t,q.qerar]));
}
// İlkin önbaxışda müddət sətri yox idi. Yalnız botun özünün göndərdiyi üç mətn forması.
function basliq(caption, token) {
  if (typeof caption !== "string" || caption.length > 1000) return "";
  const lines = caption.split("\n");
  if (lines.pop() !== "8U2#" + token || lines[0] !== "Təsdiq gözləyir." ||
      !/^Mənbə: [^\r\n]{0,120}$/.test(lines[2]) || !/^[^\r\n]{1,180}$/.test(lines[1])) return "";
  if (lines.length === 4) {
    const qeyd = lines[3];
    if (qeyd !== "Təsdiq etsəniz, video bütün aktiv hesablar üçün növbəyə düşəcək." &&
        !/^Cavab üçün (?:30 dəqiqə|6 saat) vaxt var \(Bakı vaxtı ilə \d{4}-\d\d-\d\d \d\d:\d\d\)\.$/.test(qeyd)) return "";
  } else if (lines.length !== 3) return "";
  return lines[1].trim();
}
function melumat(v) {
  if (!v || !musbet(v.date) || typeof v.title !== "string" || !v.title.trim() || v.title.length > 180 || /[\x00-\x1f]/.test(v.title) ||
      ![v.file_id,v.file_unique_id].every(s=>typeof s === "string" && /^[a-zA-Z0-9_-]{1,1024}$/.test(s)) ||
      ![v.file_size,v.duration].every(n=>Number.isSafeInteger(n) && n >= 0)) return null;
  const {file_id,file_unique_id,file_size,duration,title,date} = v;
  return {file_id,file_unique_id,file_size,duration,title,date};
}
function bagla(q, env, v) {
  const iv = crypto.randomBytes(12), c = crypto.createCipheriv("aes-256-gcm", acar(env), iv);
  c.setAAD(bag(q));
  const data = Buffer.concat([c.update(JSON.stringify(v),"utf8"), c.final()]);
  return Buffer.concat([iv,c.getAuthTag(),data]).toString("base64url");
}
function ac(q, env = process.env) {
  try {
    if (!env.TELEGRAM_BOT_TOKEN || !/^[1-9]\d{0,19}$/.test(sahib(env)) || q?.qerar !== "tesdiq" ||
        !musbet(q.mesaj) || !musbet(q.t) || typeof q.token !== "string" || !/^[a-f0-9]{12}$/.test(q.token) ||
        typeof q.emr !== "string" || !/^[A-Za-z0-9_-]{40,4096}$/.test(q.emr) ||
        typeof q.imza !== "string" || !/^[a-f0-9]{64}$/.test(q.imza) ||
        !crypto.timingSafeEqual(Buffer.from(q.imza,"hex"),Buffer.from(imza(env.TELEGRAM_BOT_TOKEN,q),"hex"))) return null;
    const b = Buffer.from(q.emr,"base64url");
    const d = crypto.createDecipheriv("aes-256-gcm",acar(env),b.subarray(0,12));
    d.setAAD(bag(q));
    d.setAuthTag(b.subarray(12,28));
    return melumat(JSON.parse(Buffer.concat([d.update(b.subarray(28)),d.final()]).toString("utf8")));
  } catch { return null; }
}
function duymə(data) {
  const m = /^v2([tr]):([a-f0-9]{12})$/.exec(String(data || ""));
  return m && { token: m[2], qerar: m[1] === "t" ? "tesdiq" : "redd" };
}
async function gonder(cb, env, f = globalThis.fetch) {
  const q = duymə(cb?.data), m = cb?.message, id = sahib(env), key = env.TELEGRAM_BOT_TOKEN;
  if (!q || !key || !/^[1-9]\d{0,19}$/.test(id) || !env.GH_TOKEN || m?.chat?.type !== "private" || String(m.chat.id) !== id ||
    String(cb.from?.id) !== id || cb.from.is_bot || m.from?.is_bot !== true || String(m.from.id) !== key.split(":")[0] ||
    typeof m.video?.file_id !== "string" || !m.video.file_id || !musbet(m.message_id) || m.forward_origin || m.forward_from || m.forward_from_chat ||
    m.forward_date || m.forward_sender_name || m.is_automatic_forward || m.via_bot ||
    typeof m.caption !== "string" || !m.caption.endsWith("8U2#" + q.token)) return false;
  q.mesaj = m.message_id;
  q.t = Date.now();
  const title = basliq(m.caption,q.token);
  if (q.qerar === "tesdiq" && !title) return false;
  if (q.qerar === "tesdiq" && Object.hasOwn(m.video,"file_unique_id")) {
    const v = melumat({file_id:m.video.file_id, file_unique_id:m.video.file_unique_id,
      file_size:m.video.file_size ?? 0, duration:m.video.duration ?? 0, title, date:m.date});
    if (!v) return false;
    q.emr = bagla(q,env,v);
  }
  q.imza = imza(key, q);
  const r = await f("https://api.github.com/repos/8ulduz/8ulduz/actions/workflows/video-v2-qerar.yml/dispatches", {
    method: "POST", headers: { authorization: "Bearer " + env.GH_TOKEN, "content-type": "application/json" },
    body: JSON.stringify({ ref: "main", inputs: { qerar: JSON.stringify(q) } }), signal: AbortSignal.timeout(8000)
  });
  return r.ok;
}
module.exports = { duymə, imza, gonder, ac };
