"use strict";
// V2-nin öz vəziyyəti. Köhnə .sosial-video/state.json-a toxunmur.
const fs = require("fs"), path = require("path");
const SAXLA_SAN = 14 * 86400;
function bos() { return { v: 1, goren: {}, posted: [], hash: [], emn: {}, kino: [], tutulub: null, kilid: null, seri: 0, rejim: "quru", sahibBitdi: [] }; }
function oxu(file) {
  try {
    const j = JSON.parse(fs.readFileSync(file, "utf8"));
    return { ...bos(), ...j, goren: j.goren || {}, emn: j.emn || {}, posted: Array.isArray(j.posted) ? j.posted : [], hash: Array.isArray(j.hash) ? j.hash : [], kino: Array.isArray(j.kino) ? j.kino : [], sahibBitdi: Array.isArray(j.sahibBitdi) ? j.sahibBitdi : [] };
  } catch { return bos(); }
}
function yaz(file, state) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(state));
  fs.renameSync(tmp, file);
}
function gor(state, id, now) {
  const k = String(id || "");
  if (!k) return now;
  if (!Number.isFinite(Number(state.goren[k]))) state.goren[k] = now;
  return Number(state.goren[k]);
}
function temize(state, now) {
  const sec = Math.floor(now / 1000);
  state.posted = (state.posted || []).filter(p => p && sec - Number(p.t) < SAXLA_SAN);
  state.kino = (state.kino || []).filter(p => p && sec - Number(p.t) < SAXLA_SAN);
  for (const [id, t] of Object.entries(state.goren || {})) if (sec - Math.floor(Number(t) / 1000) > 2 * 86400) delete state.goren[id];
  const emn = Object.entries(state.emn || {});
  if (emn.length > 2000) state.emn = Object.fromEntries(emn.slice(-2000));
  state.hash = [...new Set(state.hash || [])].slice(-5000);
}
// İki iş eyni şeyi götürməsin. Kilid 10 dəqiqəyə köhnəlir (iş düşsə, növbəti açılsın).
function tut(state, x, now, run) {
  const k = state.tutulub;
  if (k && String(k.id) === String(x.id) && String(k.run || "") !== String(run || "") && now - Number(k.t) < 10 * 60e3) return `başqa iş tutur (${k.run || "?"})`;
  state.tutulub = { id: String(x.id), run: String(run || ""), t: now };
  return "";
}
function burax(state, id) { if (state.tutulub && String(state.tutulub.id) === String(id)) state.tutulub = null; }
const KILID_MS = 15 * 60 * 1000;
const HAL_YOL = ".github/video-v2-hal.json";
function qeydPost(state, x, now, nets) {
  const t = Math.floor(now / 1000);
  const id = String(x.id);
  const Q = require("./qayda.cjs");
  const varOlan = (state.posted || []).find(p => p && String(p.id) === id && t - Number(p.t) < Q.TEKRAR_DEQ * 60);
  if (varOlan) {
    if (nets?.length) varOlan.pay = x.sahib ? 'sahib' : Q.azSayilir(x) && !x.tesdiqli ? 'az' : 'diger';
    varOlan.nets = [...new Set([...(varOlan.nets || []), ...(nets || [])])];
    if (!varOlan.hash && x.hash) varOlan.hash = String(x.hash);
    if (!varOlan.title && x.title) varOlan.title = String(x.title).slice(0, 180);
    if (!varOlan.hadise) varOlan.hadise = Q.hadisə(x);
  } else {
    state.posted.push({ id, t, kino: Boolean(x.kino), proses: !nets?.length && Boolean(x._rezerv), pay: x.sahib ? 'sahib' : Q.azSayilir(x) && !x.tesdiqli ? 'az' : 'diger', title: String(x.title || "").slice(0, 180), hash: String(x.hash || ""), hadise: Q.hadisə(x), nov: x.nov || "", az: Q.azSayilir(x), nets: nets || [] });
  }
  if (x.hash && !(state.hash || []).includes(String(x.hash))) state.hash.push(String(x.hash));
  if (x.kino && nets?.length && !state.kino.some(p => p.id === id)) state.kino.push({ id, t, film: String(x.film || x.title || "").slice(0, 120) });
  burax(state, x.id);
  temize(state, now);
}
function qeydOnceden(state, x, now) {
  qeydPost(state, x, now, []);
}
function birlesdir(local, remote) {
  if (!remote || typeof remote !== "object") return local;
  const goren = new Set((local.posted || []).map(p => `${p && p.id}|${p && p.t}`));
  for (const p of remote.posted || []) {
    if (!p?.id) continue;
    if (goren.has(`${p.id}|${p.t}`)) {
      const old = local.posted.find(q => q.id === p.id && q.t === p.t);
      if (old) {
        const nets = [...new Set([...(old.nets || []), ...(p.nets || [])])];
        if (p.bitdi > (old.bitdi || 0)) Object.assign(old, p);
        old.nets = nets;
      }
      continue;
    }
    local.posted.push(p);
    if (p.hash && !(local.hash || []).includes(String(p.hash))) local.hash.push(String(p.hash));
  }
  for (const k of remote.kino || []) if (!local.kino.some(p => p.id === k.id)) local.kino.push(k);
  if (remote.kilid) local.kilid = remote.kilid;
  local.sahibBitdi = [...new Set([...(local.sahibBitdi || []), ...(remote.sahibBitdi || [])].map(String))];
  return local;
}
function kilidYoxla(state, run, now) {
  const k = state?.kilid;
  if (!k || String(k.run) === String(run || "")) return "";
  if (now - Number(k.t) < KILID_MS) return `başqa demon işləyir (${k.run})`;
  return "";
}
const RUN_CANLI = new Set(["in_progress", "queued", "pending", "waiting", "requested", "action_required"]);
async function runBitib(env, f, runId) {
  const token = tokenOf(env);
  if (!token || !runId || runId === "yerli" || typeof f !== "function") return false;
  const repo = env.VIDEO_V2_REPO || "8ulduz/8ulduz";
  const r = await f(`https://api.github.com/repos/${repo}/actions/runs/${encodeURIComponent(runId)}`, {
    headers: { authorization: `Bearer ${token}`, accept: "application/vnd.github+json", "user-agent": "8ulduz-video-v2" },
    signal: AbortSignal.timeout(8000),
  }).catch(() => null);
  if (!r?.ok || !r.json) return false;
  const j = await r.json().catch(() => null);
  return Boolean(j?.status) && !RUN_CANLI.has(j.status);
}
function kilidTut(state, run, now) {
  state.kilid = { run: String(run || "yerli"), t: now };
}
function slim(state) {
  return { v: 1, kilid: state.kilid || null, kino: (state.kino || []).slice(-12), posted: (state.posted || []).slice(-80), sahibBitdi: (state.sahibBitdi || []).slice(-200) };
}
function tokenOf(env) { return String(env.VIDEO_V2_GH_TOKEN || env.GITHUB_TOKEN || "").trim(); }
async function uzaqOxu(env, f = globalThis.fetch) {
  const token = tokenOf(env);
  if (!token || typeof f !== "function") return null;
  const repo = env.VIDEO_V2_REPO || "8ulduz/8ulduz";
  const r = await f(`https://api.github.com/repos/${repo}/contents/${HAL_YOL}?ref=video-v2-durum`, {
    headers: { authorization: `Bearer ${token}`, accept: "application/vnd.github+json", "user-agent": "8ulduz-video-v2" },
    signal: AbortSignal.timeout(8000),
  }).catch(() => null);
  if (r?.status === 404) return bos();
  if (!r?.ok) return null;
  const j = await r.json().catch(() => null);
  try { return JSON.parse(Buffer.from(String(j?.content || "").replace(/\n/g, ""), "base64").toString("utf8")); } catch { return null; }
}
async function uzaqYaz(env, f, state) {
  const token = tokenOf(env);
  if (!token) return { ok: false, status: 0, sebeb: "açar yoxdur" };
  const repo = env.VIDEO_V2_REPO || "8ulduz/8ulduz";
  const K = require("./kecid.cjs");
  return K.metnYaz(f, token, repo, HAL_YOL, JSON.stringify(slim(state)), "Video v2 halı", { yalnizBudaq: true });
}
// Təkcə PUT deyil, jurnalı oxumaqdan yerli təsdiqə qədər bütün əməliyyat ardıcıldır.
// Paralel qəbz öz yerli qeydini dərhal edir, yazı növbəsi çatanda ən yeni halı göndərir.
const yazilar = new WeakMap();
function ardicil(state, emel) {
  const is = (yazilar.get(state) || Promise.resolve()).then(emel);
  yazilar.set(state, is.catch(() => {}));
  return is;
}
async function uzaqAl(state, env, f) {
  const remote = await uzaqOxu(env, f).catch(() => null);
  if (!Array.isArray(remote?.posted) && env.GITHUB_ACTIONS === "true") return null;
  if (remote) birlesdir(state, remote);
  return state;
}
async function kilidCanli(state, env, f, now, run) {
  const k = kilidYoxla(state, run, now);
  if (!k) return "";
  if (await runBitib(env, f, state.kilid?.run)) { state.kilid = null; return ""; }
  return k;
}
function hazir(state, env, f, now) {
  return ardicil(state, () => kilidHazir(state, env, f, now));
}
async function kilidHazir(state, env, f, now) {
  const run = env.GITHUB_RUN_ID || "yerli";
  const oz = state.kilid && String(state.kilid.run) === String(run) && now - Number(state.kilid.t) < 60e3;
  if (oz) return { ok: true };
  if (!await uzaqAl(state, env, f)) return { ok: false, sebeb: "göndəriş jurnalı oxunmadı" };
  const k = await kilidCanli(state, env, f, now, run);
  if (k) return { ok: false, sebeb: k };
  kilidTut(state, run, now);
  if (env.GITHUB_ACTIONS === "true") {
    const w = await uzaqYaz(env, f, state).catch(() => null);
    if (!w?.ok) return { ok: false, sebeb: `kilid yazılmadı (${w?.status || "?"})` };
  }
  return { ok: true };
}
// Bütün şəbəkələr bir montajdan qidalanır. Yarımçıq rezerv də sayılır.
function dolub(state, now) {
  return state.posted.filter(p => p && now - (p.bitdi || p.t * 1000) <= 3600000).length >= 5;
}
function qebz(state, x, env, f) {
  return async net => {
    if (!["instagram","facebook","youtube","tiktok"].includes(net)) return;
    const p = [...state.posted].reverse().find(p => p.id === String(x.id));
    if (!p || p.nets.includes(net)) return;
    p.nets.push(net);
    p.bitdi = Date.now();
    if (env.GITHUB_ACTIONS === "true") await ardicil(state, () => uzaqYaz(env, f, state)).catch(() => null);
  };
}
async function bitir(state, x, now, nets, env, f) {
  qeydPost(state, x, now, nets);
  const p = state.posted.find(p => p.id === String(x.id) && now/1000 - p.t < 2700);
  if (p) { p.proses = false; p.bitdi = env.GITHUB_ACTIONS === "true" ? Date.now() : now; }
  if (env.GITHUB_ACTIONS === "true") await ardicil(state, () => uzaqYaz(env, f, state)).catch(() => null);
}
function rezerv(state, x, opts) {
  return ardicil(state, () => rezervYaz(state, x, opts));
}
async function rezervYaz(state, x, { env = process.env, fetch: f = globalThis.fetch, now = Date.now(), run } = {}) {
  const namized = structuredClone(state);
  if (!await uzaqAl(namized, env, f)) return { ok: false, sebeb: "göndəriş jurnalı oxunmadı" };
  if (dolub(namized, now)) return { ok: false, sebeb: "son 60 dəqiqədə 5 video" };
  const is = run || env.GITHUB_RUN_ID || "yerli";
  const Q = require("./qayda.cjs");
  const te = Q.tekrar(x, namized, now);
  if (te) return { ok: false, sebeb: te };
  const k = await kilidCanli(namized, env, f, now, is);
  if (k) return { ok: false, sebeb: k };
  kilidTut(namized, is, now);
  qeydOnceden(namized, { ...x, _rezerv:true }, now);
  if (env.GITHUB_ACTIONS === "true") {
    const w = await uzaqYaz(env, f, namized).catch(() => null);
    if (!w?.ok) return { ok: false, sebeb: `vəziyyət yazılmadı (${w?.status || "?"}), paylaşılmır` };
  }
  // Gözləyərkən başqa videoya gəlmiş qəbzlər və növbədəki dəyişikliklər qalır.
  birlesdir(state, namized);
  burax(state, x.id);
  temize(state, now);
  if (env.VIDEO_V2_HAL) { try { yaz(env.VIDEO_V2_HAL, state); } catch { /* yerli fayl ikinci nüsxədir */ } }
  return { ok: true };
}
function azadSiyasi(state) {
  const Q = require("./qayda.cjs");
  const acilan = [];
  for (const [id, e] of Object.entries(state.emn || {})) {
    if (!e || !/^(tg|ig)-/.test(id)) continue;
    const siyasi = e.red === "siyasi" || /xarici mənbədən/i.test(e.sebeb || "");
    if (!siyasi || Q.siyasiHucum(e.sebeb)) continue;
    acilan.push(`${id}: ${String(e.sebeb || e.red || "").slice(0, 120)}`);
    delete state.emn[id];
  }
  return acilan;
}
function qeydEmn(state, id, sebeb, red, now) {
  const k = String(id || "");
  if (!k || state.emn[k]) return;
  state.emn[k] = { t: Math.floor(now / 1000), sebeb: String(sebeb || "").slice(0, 200), red: String(red || "") };
}
module.exports = { qebz, dolub, bitir, bos, oxu, yaz, gor, temize, tut, burax, qeydPost, qeydOnceden, qeydEmn, azadSiyasi, birlesdir, kilidYoxla, kilidTut, hazir, rezerv, uzaqAl, runBitib, KILID_MS, HAL_YOL };
