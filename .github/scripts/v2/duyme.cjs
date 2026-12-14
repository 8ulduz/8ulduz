"use strict";
const crypto = require("node:crypto");
function imza(key, q) {
  return crypto.createHmac("sha256", key).update(["8U2", q.token, q.mesaj, q.qerar, q.t].join("|")).digest("hex");
}
function duymə(data) {
  const m = /^v2([tr]):([a-f0-9]{12})$/.exec(String(data || ""));
  return m && { token: m[2], qerar: m[1] === "t" ? "tesdiq" : "redd" };
}
async function gonder(cb, env, f = globalThis.fetch) {
  const q = duymə(cb?.data), m = cb?.message, id = String(env.SAHIB_TELEGRAM || ""), key = env.TELEGRAM_BOT_TOKEN;
  if (!q || !key || !id || !env.GH_TOKEN || m?.chat?.type !== "private" || String(m.chat.id) !== id ||
    String(cb.from?.id) !== id || !m.from?.is_bot || String(m.from.id) !== key.split(":")[0] ||
    !m.video?.file_id || !m.message_id || m.forward_origin || !m.caption?.endsWith("8U2#" + q.token)) return false;
  q.mesaj = m.message_id;
  q.t = Date.now();
  q.imza = imza(key, q);
  const r = await f("https://api.github.com/repos/8ulduz/8ulduz/actions/workflows/video-v2-qerar.yml/dispatches", {
    method: "POST", headers: { authorization: "Bearer " + env.GH_TOKEN, "content-type": "application/json" },
    body: JSON.stringify({ ref: "main", inputs: { qerar: JSON.stringify(q) } }), signal: AbortSignal.timeout(8000)
  });
  return r.ok;
}
module.exports = { duymə, imza, gonder };
