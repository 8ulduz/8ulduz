"use strict";
// Instagram üçün müvəqqəti, təxmin edilməz ünvan (sahib, 2026-12-07: «Instagram yükləməsi FILE_DELETED / bayt 0» — rupload yolu
// 12-06…12-07-də 13,9 MB, 9,6 MB, 7,9 MB ehtiyatlarda da düşdü). Meta faylı özü çəkir (video_url): fayl R2-yə «ig-tmp/<32 hex>.mp4»
// adı ilə yazılır, Meta-ya imzalı (presigned, VIDEO_IG_URL_S — 3600 s) GET ünvanı verilir, konteyner FINISHED / ERROR olandan sonra
// fayl dərhal silinir. Qalıq fayllar (iş yarıda ölsə) hər çağırışda 6 saatdan köhnədirsə silinir. Açarlar veb-video.cjs ilə eynidir
// (R2_ENDPOINT, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET). Açar yoxdursa null — çağıran köhnə rupload yoluna keçir.
// Söndürmək: VIDEO_IG_URL=0.
const crypto = require("crypto");
const VV = require("./veb-video.cjs");

const PREFIX = "ig-tmp/";
const QALIQ_MS = 6 * 3600e3;
const sha256 = b => crypto.createHash("sha256").update(b).digest("hex");
const hmac = (k, s) => crypto.createHmac("sha256", k).update(s).digest();
const enc = s => encodeURIComponent(s).replace(/[!'()*]/g, c => "%" + c.charCodeAt(0).toString(16).toUpperCase());

function cfgOf(env = process.env) {
  if (env.VIDEO_IG_URL === "0") return null;
  try { return VV.config(env); } catch { return null; }
}
const adOf = (rnd = crypto.randomBytes(16)) => `${PREFIX}${Buffer.from(rnd).toString("hex")}.mp4`;
const urlOf = (cfg, name) => `${cfg.endpoint}/${enc(cfg.bucket)}/${name.split("/").map(enc).join("/")}`;

// SigV4 sorğu imzası (presigned GET). Gövdə imzalanmır (UNSIGNED-PAYLOAD), yalnız host başlığı.
function presign(cfg, name, { expires = 3600, now = Date.now() } = {}) {
  const u = new URL(urlOf(cfg, name)), amz = new Date(now).toISOString().replace(/[-:]|\.\d{3}/g, ""), day = amz.slice(0, 8);
  const scope = `${day}/auto/s3/aws4_request`;
  const q = { "X-Amz-Algorithm": "AWS4-HMAC-SHA256", "X-Amz-Credential": `${cfg.key}/${scope}`, "X-Amz-Date": amz,
    "X-Amz-Expires": String(Math.max(60, Math.min(604800, Math.floor(expires)))), "X-Amz-SignedHeaders": "host" };
  const query = Object.keys(q).sort().map(k => `${enc(k)}=${enc(q[k])}`).join("&");
  const canon = ["GET", u.pathname, query, `host:${u.host}\n`, "host", "UNSIGNED-PAYLOAD"].join("\n");
  const sts = ["AWS4-HMAC-SHA256", amz, scope, sha256(canon)].join("\n");
  const k = hmac(hmac(hmac(hmac("AWS4" + cfg.secret, day), "auto"), "s3"), "aws4_request");
  return `${u.origin}${u.pathname}?${query}&X-Amz-Signature=${hmac(k, sts).toString("hex")}`;
}

// Köhnə qalıqlar (ListObjectsV2, prefix ig-tmp/). Xəta jurnala yazılmır — bu yalnız səliqədir.
async function temizle(cfg, { f = globalThis.fetch, now = Date.now() } = {}) {
  try {
    const url = `${cfg.endpoint}/${enc(cfg.bucket)}?list-type=2&prefix=${enc(PREFIX)}`;
    const headers = VV.sign({ method: "GET", url, hash: sha256(""), key: cfg.key, secret: cfg.secret, now });
    const r = await f(url, { headers, signal: AbortSignal.timeout(20000) });
    if (!r.ok) return 0;
    const xml = await r.text();
    let n = 0;
    for (const m of xml.matchAll(/<Contents>[\s\S]*?<Key>([^<]+)<\/Key>[\s\S]*?<LastModified>([^<]+)<\/LastModified>[\s\S]*?<\/Contents>/g)) {
      if (now - Date.parse(m[2]) < QALIQ_MS || !m[1].startsWith(PREFIX)) continue;
      const d = await VV.s3(cfg, "DELETE", m[1], { f, now }).catch(() => null);
      if (d?.ok) n++;
    }
    return n;
  } catch { return 0; }
}

// video (Buffer) → { url, sil() } | { xeta }. sil() xətanı atmır.
async function hazirla(video, { env = process.env, f = globalThis.fetch, now = Date.now(), rnd, fon } = {}) {
  const cfg = cfgOf(env);
  if (!cfg) return null;
  // Yalnız 6 saatdan köhnə fayllar silinir. Təzə videonun yüklənməsi
  // siyahını gözləmir, işçi bağlananda təmizliyin sonunu gözləyir.
  const qaliq=temizle(cfg,{f,now});
  if (fon) fon(qaliq);
  else await qaliq;
  const name = adOf(rnd);
  const put = await VV.s3(cfg, "PUT", name, { body: video, type: "video/mp4", cache: "no-store", f, now }).catch(e => ({ ok: false, status: 0, code: String(e?.message || e).slice(0, 80) }));
  if (!put.ok) return { xeta: `R2-yə yazılmadı (${put.status} ${put.code || ""})`.trim() };
  const sil = async () => { try { const d = await VV.s3(cfg, "DELETE", name, { f }); return d.ok || d.status === 404; } catch { return false; } };
  return { url: presign(cfg, name, { expires: Number(env.VIDEO_IG_URL_S) || 3600, now }), name, sil };
}

module.exports = { PREFIX, QALIQ_MS, cfgOf, adOf, presign, temizle, hazirla };
