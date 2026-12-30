"use strict";
// Bir Meta hesabına çıxmış xəbər o biri hesabın yeri açılanda eyni faylla gedir.
// Fayl R2-də qalır ki, demon dəyişəndə də itməsin. Köhnə qəbzdə fayl yoxdursa,
// öz Facebook dərcimizdən oxunur. Yeni montaj edilmir.
const fs = require("fs"), path = require("path"), crypto = require("crypto");
const VV = require("../veb-video.cjs");
const ADLAR = ["tg-modern_azz/97297", "ig-18114191024537492"];
const yazildi = new Set();
function birDefe(id) { if (yazildi.has(id)) return false; yazildi.add(id); return true; }
const PREFIX = "capraz/";
const faylAd = id => String(id).replace(/[^a-zA-Z0-9._-]+/g, "_") + ".mp4";
const enc = s => encodeURIComponent(s).replace(/[!'()*]/g, c => "%" + c.charCodeAt(0).toString(16).toUpperCase());
const sha = b => crypto.createHash("sha256").update(b).digest("hex");
function yol(dir, id) { return path.join(dir, "capraz", faylAd(id)); }
function acar(id) { return PREFIX + faylAd(id); }
function cfgOf(env) {
  try { return VV.config(env); } catch { return null; }
}
function saxla(dir, id, file) {
  if (!dir || !id || !file || !fs.existsSync(file)) return false;
  fs.mkdirSync(path.join(dir, "capraz"), { recursive: true });
  fs.copyFileSync(file, yol(dir, id));
  return fs.statSync(yol(dir, id)).size > 0;
}
async function saxlaUzaq(id, file, { env = process.env, f = globalThis.fetch } = {}) {
  const cfg = cfgOf(env);
  if (!cfg || !file || !fs.existsSync(file)) return false;
  const body = fs.readFileSync(file);
  if (!body.length) return false;
  const put = await VV.s3(cfg, "PUT", acar(id), { body, type: "video/mp4", cache: "no-store", f }).catch(() => null);
  return Boolean(put?.ok);
}
async function r2Al(id, { env = process.env, f = globalThis.fetch } = {}) {
  const cfg = cfgOf(env);
  if (!cfg) return null;
  const name = acar(id);
  const url = `${cfg.endpoint}/${enc(cfg.bucket)}/${name.split("/").map(enc).join("/")}`;
  const headers = VV.sign({ method: "GET", url, hash: sha(""), key: cfg.key, secret: cfg.secret, now: Date.now() });
  const r = await f(url, { headers, signal: AbortSignal.timeout(60000) }).catch(() => null);
  if (!r?.ok) return null;
  const buf = Buffer.from(await r.arrayBuffer());
  return buf.length > 1000 ? buf : null;
}
async function fbAl(p, { env = process.env, f = globalThis.fetch } = {}) {
  const id = p?.metaId?.facebook;
  const token = String(env.FB_PAGE_TOKEN || "").trim();
  if (!id || !token || !(p.nets || []).includes("facebook")) return null;
  const ver = env.FB_GRAPH_VERSION || "v27.0";
  const r = await f(`https://graph.facebook.com/${ver}/${encodeURIComponent(id)}?fields=source&access_token=${encodeURIComponent(token)}`,
    { signal: AbortSignal.timeout(20000) }).catch(() => null);
  const j = r?.ok ? await r.json().catch(() => null) : null;
  if (!j?.source || !/^https:\/\//.test(j.source)) return null;
  const v = await f(j.source, { signal: AbortSignal.timeout(60000) }).catch(() => null);
  if (!v?.ok) return null;
  const buf = Buffer.from(await v.arrayBuffer());
  return buf.length > 1000 ? buf : null;
}
async function berpa(dir, p, opts = {}) {
  if (!dir || !p?.id) return false;
  const file = yol(dir, p.id);
  if (fs.existsSync(file) && fs.statSync(file).size > 0) return true;
  const buf = await r2Al(p.id, opts) || await fbAl(p, opts);
  if (!buf) return false;
  fs.mkdirSync(path.join(dir, "capraz"), { recursive: true });
  fs.writeFileSync(file, buf);
  await saxlaUzaq(p.id, file, opts).catch(() => false);
  return true;
}
async function silUzaq(id, { env = process.env, f = globalThis.fetch } = {}) {
  const cfg = cfgOf(env);
  if (!cfg) return false;
  const d = await VV.s3(cfg, "DELETE", acar(id), { f }).catch(() => null);
  return Boolean(d?.ok || d?.status === 404);
}
function qalan(p) {
  if (!p || p.pay !== "az" || !p.nets?.length) return [];
  return ["facebook", "instagram"].filter(n => !p.nets.includes(n) && !p.cehdVaxt?.[n]);
}
function isaretle(state) {
  for (const p of state.posted || []) {
    if (ADLAR.includes(p.id) || qalan(p).length) {
      const q = qalan(p);
      if (q.length) p.qalan = q; else delete p.qalan;
    }
  }
}
function novbeti(state, dir) {
  isaretle(state);
  for (const p of state.posted || []) {
    const q = qalan(p);
    if (!q.length) continue;
    const file = yol(dir, p.id);
    if (fs.existsSync(file) && fs.statSync(file).size > 0) return { p, file, qalan: q };
  }
  return null;
}
module.exports = { yol, acar, saxla, saxlaUzaq, berpa, silUzaq, qalan, isaretle, novbeti, birDefe, ADLAR };
