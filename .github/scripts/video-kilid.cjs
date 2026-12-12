#!/usr/bin/env node
// Paylaşım kilidi (2026-12-09, təcili yolun sınağı): iki iş eyni vaxtda işləyəndə (isti dövrə və növbəti quraşdırılan iş) eyni hadisəni
// seçib 1 dəqiqə arayla paylaşdı («Bakıda yol çökdü»: IG DgtzS_qsAaS və DgtzWntgnth; nəzarətçi bütün paylaşımı dayandırdı).
// Vəziyyət (state) işlər arasında paylaşılmır, ona görə seçim anındakı yoxlama yarışı tutmur. Burada paylaşmadan dərhal əvvəl hadisə
// repoda «video-kilid» budağının kilid.json faylına yazılır: GitHub «contents» PUT sorğusu fayl dəyişibsə (sha uyğun deyil) 409/422 qaytarır —
// iki iş eyni anda yazsa yalnız biri qalib gəlir, digəri faylı yenidən oxuyub qalibin yazısını görür və paylaşmır.
// Yazı: { id, run, t (san), title, + hadisə izi } — son KILID_DEQ (45) dəqiqə. Yoxlama: eyni nömrə başqa işdə; hadiseTekrar (oxşar başlıq
// daxil, 45 dəq). Sahibin elementində yalnız eyni video yoxlanır. Canlı yayımda kilid alınmasa, paylaşım gözləyir.
// Söndürmək: VIDEO_KILID=0. Post silmir.
"use strict";
const VTK = require("./video-tekrar.cjs");
const BUDAQ = "video-kilid", FAYL = "kilid.json", KILID_DEQ = 45, CEHD = 5;
const apiOf = env => `${env.GITHUB_API_URL || "https://api.github.com"}/repos/${env.GITHUB_REPOSITORY || "8ulduz/8ulduz"}`;
const bas = (env, extra = {}) => ({ "user-agent": "8ulduz-video", accept: "application/vnd.github+json",
  ...((env.GH_TOKEN || env.GITHUB_TOKEN) ? { authorization: `Bearer ${env.GH_TOKEN || env.GITHUB_TOKEN}` } : {}), ...extra });
const temiz = (d, now) => ({ v: 1, ...(Array.isArray(d?.tg) ? { tg: d.tg.filter(o => now / 1000 - o.t < 86400) } : {}), items: (Array.isArray(d?.items) ? d.items : []).filter(o => o && Number.isFinite(Number(o.t)) && Math.floor(now / 1000) - Number(o.t) < KILID_DEQ * 60) });

// → { d, sha } ; budaq və ya fayl yoxdursa d boş, sha "".
async function oxu(env, f) {
  const r = await f(`${apiOf(env)}/contents/${FAYL}?ref=${BUDAQ}`, { headers: bas(env), signal: AbortSignal.timeout(15000) });
  if (r.status === 404) return { d: { v: 1, items: [] }, sha: "" };
  if (!r.ok) throw new Error(`GitHub ${r.status}`);
  const j = await r.json();
  return { d: JSON.parse(Buffer.from(String(j.content || ""), "base64").toString("utf8") || "{}"), sha: String(j.sha || "") };
}
// → true yazıldı; false — yarış (başqası əvvəl yazdı: sha/budaq yarışı). Başqa xətada atır.
async function yaz(env, f, d, sha, mesaj) {
  const h = bas(env, { "content-type": "application/json" }), metn = JSON.stringify(d, null, 1) + "\n";
  const req = (yol, method, body) => f(`${apiOf(env)}${yol}`, { method, headers: h, body: JSON.stringify(body), signal: AbortSignal.timeout(20000) });
  if (!sha) {
    const ref = await f(`${apiOf(env)}/git/ref/heads/${BUDAQ}`, { headers: bas(env), signal: AbortSignal.timeout(15000) });
    if (ref.status === 404) {
      const ok = async r => { if (!r.ok) throw new Error(`GitHub ${r.status}: ${(await r.text().catch(() => "")).slice(0, 120)}`); return r.json(); };
      const tree = await ok(await req("/git/trees", "POST", { tree: [{ path: FAYL, mode: "100644", type: "blob", content: metn }] }));
      const c = await ok(await req("/git/commits", "POST", { message: mesaj, tree: tree.sha, parents: [] }));
      const r = await req("/git/refs", "POST", { ref: `refs/heads/${BUDAQ}`, sha: c.sha });
      if (r.status === 422) return false;   // budağı başqası yaratdı
      if (!r.ok) throw new Error(`GitHub ${r.status}`);
      return true;
    }
  }
  const r = await req(`/contents/${FAYL}`, "PUT", { message: mesaj, content: Buffer.from(metn).toString("base64"), branch: BUDAQ, ...(sha ? { sha } : {}) });
  if (r.status === 409 || r.status === 422) return false;
  if (!r.ok) throw new Error(`GitHub ${r.status}: ${(await r.text().catch(() => "")).slice(0, 120)}`);
  return true;
}
// Kilid yoxlaması (saf): d.items-də namizədin hadisəsi varsa səbəb, yoxdursa "".
function sebeb(x, d, now, run, env = process.env) {
  const sec = Math.floor(now / 1000), hd = {};
  for (const o of temiz(d, now).items) {
    if (String(o.id) === String(x.id)) { if (String(o.run || "") !== String(run || "")) return `eyni video başqa işdə (${o.run || "?"}) ${Math.round((sec - o.t) / 60)} dəq əvvəl tutulub`; continue; }
    hd[`kilid-${o.id}`] = { ...o, t: o.t };
  }
  const h = VTK.hadiseTekrar(x, { hd }, now, env, { oxsar: true });
  return h ? `paralel iş: ${h}` : "";
}
// → { ok: true } (kilid alındı və ya yoxlanıla bilmədi) və ya { ok: false, sebeb }.
async function tut(x, { env = process.env, f = globalThis.fetch, now = Date.now(), log = console.log, run = env.GITHUB_RUN_ID || "" } = {}) {
  if (env.VIDEO_KILID === "0" || !x || x.tur === "hava") return { ok: true };
  const sahib = Boolean(x.sahibId || x.sahibBot);
  for (let i = 0; i < CEHD; i++) {
    try {
      const { d, sha } = await oxu(env, f), c = temiz(d, now);
      const s = sebeb(x, sahib ? { items: c.items.filter(o => String(o.id) === String(x.id)) } : c, now, run, env);
      if (s) return { ok: false, sebeb: s };
      if (c.items.some(o => String(o.id) === String(x.id) && String(o.run || "") === String(run || ""))) return { ok: true };
      c.items.push({ id: String(x.id), run: String(run || ""), t: Math.floor(now / 1000), title: String(x.title || "").slice(0, 160), ...VTK.hadiseIzi(x) });
      if (await yaz(env, f, c, sha, `kilid: ${String(x.title || "").slice(0, 60)}`)) return { ok: true };
      log(`video: kilid yarışı (cəhd ${i + 1}) — fayl yenidən oxunur`);
    } catch (e) {
      if (env.VIDEO_XEBER_CANLI === "1") return { ok: false, sebeb: "paylaşım kilidi təsdiqlənmədi" };
      log(`::warning::video: paylaşım kilidi alınmadı (${String(e?.message || e).slice(0, 120)}) — kilidsiz davam edilir`);
      return { ok: true, kilidsiz: true };
    }
  }
  if (env.VIDEO_XEBER_CANLI === "1") return { ok: false, sebeb: "paylaşım kilidi alınmadı" };
  log("::warning::video: paylaşım kilidi yarışdan çıxmadı — kilidsiz davam edilir");
  return { ok: true, kilidsiz: true };
}
module.exports = { BUDAQ, FAYL, KILID_DEQ, temiz, oxu, yaz, sebeb, tut };
