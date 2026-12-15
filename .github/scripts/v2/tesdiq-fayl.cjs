"use strict";
// Yalnız düymənin imzası açıldıqdan sonra çağırılır. Keçid və ya
// yenidən hazırlanmış nüsxə əvəzinə həmin mesajın videosunu götür.
const fs = require("node:fs"), crypto = require("node:crypto");
const MAX = 20 * 1024 * 1024;
const id = v => typeof v === "string" && /^[A-Za-z0-9_-]{1,1024}$/.test(v);
const yol = v => typeof v === "string" && v.length <= 1024 && /\.mp4$/i.test(v) &&
  v.split("/").every(s => /^[A-Za-z0-9_-][A-Za-z0-9_.-]*$/.test(s));
const xeta = (sebeb, qati = false) => ({ok:false,sebeb,qati});
const boyuk = () => xeta("Video Telegram-ın 20 MB endirmə həddini keçir.",true);
const ferqli = () => xeta("Telegram faylı təsdiqlənmiş video ilə uyğun gəlmir.",true);
const yarimciq = () => xeta("Telegram videosu natamam endirildi.");
const yonlendi = (r,url) => r.redirected || (r.url && r.url !== url) || (r.status >= 300 && r.status < 400);

async function al(data, {env = process.env, f = globalThis.fetch, file} = {}) {
  const token = env.TELEGRAM_BOT_TOKEN;
  if (!token || !/^[A-Za-z0-9_:-]+$/.test(token)) return xeta("Telegram bağlantısı yoxdur.");
  if (!id(data?.file_id) || !id(data.file_unique_id) ||
      (data.file_size != null && (!Number.isSafeInteger(data.file_size) || data.file_size < 0))) return ferqli();
  if (data.file_size > MAX) return boyuk();
  const base = "https://api.telegram.org/", bot = "bot" + token + "/";
  const api = base + bot + "getFile";
  try {
    const r = await f(api,{method:"POST",redirect:"error",signal:AbortSignal.timeout(12000),
      headers:{"content-type":"application/json"},body:JSON.stringify({file_id:data.file_id})});
    if (yonlendi(r,api)) return ferqli();
    const j = await r.json().catch(()=>null), v = j?.result;
    if (r.status === 413 || /too big/i.test(j?.description || "") || v?.file_size > MAX) return boyuk();
    if (!r.ok || !j?.ok || !v) return xeta("Telegram fayl ünvanını vermədi.",r.status === 400 || j?.error_code === 400);
    if (v.file_id !== data.file_id || v.file_unique_id !== data.file_unique_id || !yol(v.file_path)) return ferqli();
    // Düymənin mesajında ölçü yoxdursa ac() onu sıfır kimi qaytarır.
    const size = data.file_size || v.file_size;
    if (!Number.isSafeInteger(size) || size < 1 || (v.file_size != null && v.file_size !== size)) return ferqli();
    const url = base + "file/" + bot + v.file_path;
    const raw = await f(url,{redirect:"error",signal:AbortSignal.timeout(45000)});
    if (yonlendi(raw,url)) return ferqli();
    if (!raw.ok || raw.status !== 200 || !raw.body) return yarimciq();
    const length = raw.headers?.get("content-length");
    if (length != null && Number(length) !== size) {
      await raw.body.cancel?.();
      return Number(length) > MAX ? boyuk() : yarimciq();
    }
    const video = Buffer.alloc(size);
    let n = 0;
    for await (const chunk of raw.body) {
      if (n + chunk.byteLength > MAX) return boyuk();
      if (n + chunk.byteLength > size) return ferqli();
      video.set(chunk,n);
      n += chunk.byteLength;
    }
    if (n !== size) return yarimciq();
    if (n < 12 || video.toString("latin1",4,8) !== "ftyp") return ferqli();
    const hash = crypto.createHash("sha256").update(video).digest("hex");
    const tmp = file + "." + crypto.randomUUID();
    try {
      fs.writeFileSync(tmp,video,{mode:0o600,flag:"wx"});
      fs.renameSync(tmp,file);
    } finally { fs.rmSync(tmp,{force:true}); }
    return {ok:true,hash};
  } catch { return xeta("Telegram videosunu endirmək alınmadı."); }
}
module.exports = {al};
