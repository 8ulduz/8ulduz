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
async function saxlaUzaq(id, file, { env = process.env, f = globalThis.fetch, log = () => {} } = {}) {
  const cfg = cfgOf(env);
  if (!cfg) { log(id + " — R2 açarı və ya ünvanı yoxdur"); return { ok:false, sebeb:"R2 ayarı yoxdur" }; }
  if (!file || !fs.existsSync(file)) return { ok:false, sebeb:"yerli fayl yoxdur" };
  const body = fs.readFileSync(file);
  if (!body.length) return { ok:false, sebeb:"fayl boşdur" };
  const put = await VV.s3(cfg, "PUT", acar(id), { body, type: "video/mp4", cache: "no-store", f }).catch(e => ({ ok:false, status:0, code:String(e.message||e).slice(0,60) }));
  log(id + " — R2 yazı " + acar(id) + " " + (put?.status || 0) + (put?.ok ? "" : " " + (put?.code || "")));
  return put?.ok ? { ok:true } : { ok:false, sebeb:"R2 " + (put?.status || 0) };
}
async function r2Al(id, { env = process.env, f = globalThis.fetch, log = () => {} } = {}) {
  const cfg = cfgOf(env);
  if (!cfg) { log(id + " — R2 oxunmadı, ayar yoxdur"); return null; }
  const name = acar(id);
  const url = `${cfg.endpoint}/${enc(cfg.bucket)}/${name.split("/").map(enc).join("/")}`;
  const headers = VV.sign({ method: "GET", url, hash: sha(""), key: cfg.key, secret: cfg.secret, now: Date.now() });
  const r = await f(url, { headers, signal: AbortSignal.timeout(60000) }).catch(() => null);
  log(id + " — R2 oxu " + name + " " + (r?.status || 0));
  if (!r?.ok) return null;
  const buf = Buffer.from(await r.arrayBuffer());
  return buf.length > 1000 ? buf : null;
}
async function fbAl(p, opts = {}) {
  const { env = process.env, f = globalThis.fetch, log = () => {} } = opts;
  const id = p?.metaId?.facebook;
  let token = String(env.FB_PAGE_TOKEN || "").trim();
  if (!id || !token || !(p.nets || []).includes("facebook")) { log(p?.id + " — Facebook nömrəsi və ya açar yoxdur"); return null; }
  const ver = env.FB_GRAPH_VERSION || "v27.0";
  if (env.FB_PAGE_ID) {
    const pr = await f(`https://graph.facebook.com/${ver}/${encodeURIComponent(env.FB_PAGE_ID)}?fields=access_token&access_token=${encodeURIComponent(token)}`,
      { signal: AbortSignal.timeout(15000) }).catch(() => null);
    const pj = pr?.ok ? await pr.json().catch(() => null) : null;
    if (pj?.access_token) token = pj.access_token;
  }
  const r = await f(`https://graph.facebook.com/${ver}/${encodeURIComponent(id)}?fields=source&access_token=${encodeURIComponent(token)}`,
    { signal: AbortSignal.timeout(20000) }).catch(() => null);
  const j = r ? await r.json().catch(() => null) : null;
  if (!j?.source || !/^https:\/\//.test(j.source)) {
    const mesaj = j?.error?.message ? String(j.error.message).slice(0, 80) : "HTTP " + (r?.status || 0);
    log(p.id + " — Facebook source yoxdur: " + mesaj);
    if (/request limit|#4\b/i.test(mesaj)) opts.fbDayan = true;
    return null;
  }
  log(p.id + " — Facebook source alındı");
  const v = await f(j.source, { signal: AbortSignal.timeout(60000) }).catch(() => null);
  if (!v?.ok) { log(p.id + " — Facebook faylı endirilmədi " + (v?.status || 0)); return null; }
  const buf = Buffer.from(await v.arrayBuffer());
  return buf.length > 1000 ? buf : null;
}
async function tgAl(p, { env = process.env, f = globalThis.fetch, log = () => {} } = {}) {
  const mid = p?.metaId?.telegram;
  const token = String(env.TELEGRAM_BOT_TOKEN || "").trim();
  const chat = String(env.TELEGRAM_CHAT || "").trim();
  if (!mid || !token || !chat) return null;
  const r = await f(`https://api.telegram.org/bot${token}/getFile?file_id=${encodeURIComponent(mid)}`, { signal: AbortSignal.timeout(20000) }).catch(() => null);
  const j = r?.ok ? await r.json().catch(() => null) : null;
  const yolFayl = j?.result?.file_path;
  if (!yolFayl) { log(p.id + " — Telegram faylı alınmadı"); return null; }
  const v = await f(`https://api.telegram.org/file/bot${token}/${yolFayl}`, { signal: AbortSignal.timeout(60000) }).catch(() => null);
  if (!v?.ok) return null;
  const buf = Buffer.from(await v.arrayBuffer());
  log(p.id + " — Telegram kanal faylı alındı");
  return buf.length > 1000 ? buf : null;
}
async function berpa(dir, p, opts = {}) {
  if (!dir || !p?.id) return false;
  const file = yol(dir, p.id);
  // Canlıda köhnə qəbzin izi yoxdursa yerli və R2 faylını həmin video
  // sayma. İzi yalnız öz hesabımızdakı təsdiqli dərcdən bərpa etmək olar.
  const env = opts.env || process.env;
  const kes = p.caprazIz || (env.GITHUB_ACTIONS!=="true" && env.VIDEO_V2_CANLI!=="1");
  const uyqun = buf => buf?.length && (!p.caprazIz || sha(buf)===p.caprazIz);
  if (kes && fs.existsSync(file) && uyqun(fs.readFileSync(file))) {
    opts.log?.(p.id + " — yerli fayl var");
    return true;
  }
  let buf = kes && await r2Al(p.id,opts).catch(()=>null);
  const anbardan = uyqun(buf);
  if (!anbardan) {
    buf = !opts.fbDayan && await fbAl(p,opts).catch(()=>null);
    if (!uyqun(buf)) buf = await tgAl(p,opts).catch(()=>null);
    if (!uyqun(buf)) return false;
  }
  fs.mkdirSync(path.join(dir, "capraz"), { recursive: true });
  fs.writeFileSync(file, buf);
  p.caprazIz ||= sha(buf);
  if (!anbardan) await saxlaUzaq(p.id, file, opts).catch(() => null);
  return true;
}
async function silUzaq(id, { env = process.env, f = globalThis.fetch } = {}) {
  const cfg = cfgOf(env);
  if (!cfg) return false;
  const d = await VV.s3(cfg, "DELETE", acar(id), { f }).catch(() => null);
  return Boolean(d?.ok || d?.status === 404);
}
function qalan(p, now = Date.now(), state) {
  if (!p || p.pay !== "az" || p.proqnoz || p.botTesdiq) return [];
  // Eyni videonun Facebook və Instagram qəbzləri ayrı sətirlərdədir. Bir sətrin
  // hesabına baxmaq o biri hesabı yenidən açıq sayır.
  const rows = state ? (state.posted || []).filter(x => x && x.id === p.id) : [p];
  const nets = new Set(rows.flatMap(x => x.nets || []));
  // Qaralama hələ ictimai dərc deyil. İlk qəbz digər hesablardakı
  // aktiv cəhdlərin bitdiyi mənasına gəlmir.
  if (!["facebook","instagram","youtube"].some(n=>nets.has(n)) || rows.some(x=>x.proses)) return [];
  // Köhnə təkhesablı qəbzlərin hamısını hər dövrədə soruşmaq Facebook həddini doldurur.
  const ilk = Math.min(...rows.map(x => Number(x.t) || now / 1000));
  if (!ADLAR.includes(p.id) && now - ilk * 1000 > 3 * 3600e3) return [];
  return ["facebook", "instagram"].filter(n => !nets.has(n) && !rows.some(x => x.cehdVaxt?.[n]));
}
// Müvəqqəti gözləyən hesab üçün arxiv faylı saxlanır. Bir hesabın
// uğursuz rezervi digərindəki boş yeri bağlamasın.
function aciqHesablar(p,now,state,env) {
  const nets=qalan(p,now,state);
  if (!nets.length || env.VIDEO_YERLI_XEBER!=="1") return nets;
  if (!p.yerliXeber) return [];
  const rows=state.posted.filter(x=>x.id===p.id);
  const Y=require("./yerli-xeber.cjs");
  return nets.filter(n=>Y.catdirilaBiler(rows,n,now));
}
function isaretle(state) {
  for (const p of state.posted || []) {
    const q = qalan(p, Date.now(), state);
    if (q.length) p.qalan = q; else delete p.qalan;
  }
}
async function menbe(p, f = globalThis.fetch) {
  const id = String(p?.id || "");
  const tg = /^tg-([^/]+)\/(\d+)$/.exec(id);
  if (tg) {
    const r = await f(`https://t.me/${tg[1]}/${tg[2]}?embed=1&userpic=false`, { headers: { "user-agent": "Mozilla/5.0" }, signal: AbortSignal.timeout(20000) }).catch(() => null);
    const html = r?.ok ? await r.text() : "";
    const src = /<video[^>]+src="(https:[^"]+)"/.exec(html)?.[1]?.replace(/&amp;/g, "&");
    if (src) return { url: src, link: `https://t.me/${tg[1]}/${tg[2]}`, nov: "tg" };
    return null;
  }
  const ig = /^ig-(\d+)$/.exec(id);
  const token = String(process.env.FB_PAGE_TOKEN || "").trim();
  if (ig && token) {
    const ver = process.env.FB_GRAPH_VERSION || "v27.0";
    const r = await f(`https://graph.facebook.com/${ver}/${ig[1]}?fields=media_url,permalink&access_token=${encodeURIComponent(token)}`, { signal: AbortSignal.timeout(20000) }).catch(() => null);
    const j = r?.ok ? await r.json().catch(() => null) : null;
    if (j?.media_url && /^https:\/\//.test(j.media_url)) return { url: j.media_url, link: j.permalink || "", nov: "ig" };
  }
  return null;
}
function novbeti(state, dir, kec = []) {
  isaretle(state);
  for (const p of state.posted || []) {
    if (kec.includes(p.id)) continue;
    const q = qalan(p, Date.now(), state);
    if (!q.length) continue;
    const file = yol(dir, p.id);
    if (fs.existsSync(file) && fs.statSync(file).size > 0) return { p, file, qalan: q };
  }
  return null;
}
module.exports = { yol, acar, saxla, saxlaUzaq, berpa, silUzaq, qalan, aciqHesablar, isaretle, novbeti, menbe, birDefe, ADLAR };
