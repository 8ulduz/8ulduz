"use strict";
// Canlı paylaşım (VIDEO_V2_CANLI=1). Facebook və Instagram — mövcud Graph yolu. YouTube — resumable yükləmə.
// TikTok yalnız qaralama (inbox). Kölgə rejimində bu modul çağırılmır.
const fs = require("fs");
const C = require("./catdir.cjs");
const { gizle } = require("./log.cjs");

function metaOf(x) {
  return {
    id: String(x.id).slice(0, 80), title: x.title, text: x.text || x.title, summary: x.tesvir || x.text || "",
    xeberSon: x.xeberSon, duration: x.duration, link: x.link || "https://8ulduz.az/", sourceUrl: x.sayt || x.link || "", source: x.source || "8ulduz",
    tur: x.kino ? "kino" : "xeber", kind: x.nov === "x" ? "x" : x.nov === "hesab" ? "hesab" : x.kino ? "kino" : "kanal",
    sayt: x.sayt || "", lang: "az", own: true, createdAt: new Date().toISOString(), cover_s: 1.5, aigc: false,
    sahib: x.sahib ? 1 : 0, sahibBot: x.sahib ? 1 : 0,
  };
}
async function fbIg(file, x, { env, fetch: f, log, qebz }) {
  const buf = fs.readFileSync(file), meta = metaOf(x), posted = [];
  const envIg = { ...env, VIDEO_IG_WAIT_S: String(env.VIDEO_IG_WAIT_S || 60) };
  await Promise.all(require("../sosial-video.cjs").networks(envIg).map(n => C.hesab(n.name,x,async () => {
    try {
      if (await n.prepare(f, log) === false) { log(`v2 post: ${n.name} — hazır deyil`); return; }
      if (x.xeberSon && Date.now() >= x.xeberSon) return;
      const r = await n.post({ ...meta }, buf, f, log, async () => "");
      if (r?.ok) { await qebz?.(n.name); posted.push({ net: n.name, id: r.id || "", link: r.link || "" }); log(`v2 post: ${n.name} — ${r.link || r.id}`); }
      else log(`v2 post: ${n.name} — ${gizle(r?.skip || r?.error || "alınmadı", env).slice(0, 180)}`);
    } catch (e) { log(`v2 post: ${n.name} — ${gizle(e.message || e, env).slice(0, 160)}`); }
  })));
  return posted;
}
async function youtube(file, x, { env, fetch: f, log }) {
  if (!env.YOUTUBE_CLIENT_ID || !env.YOUTUBE_CLIENT_SECRET || !env.YOUTUBE_REFRESH_TOKEN) { log("v2 post: youtube — açar yoxdur"); return null; }
  const YT = require("../youtube.cjs"), buf = fs.readFileSync(file);
  const opt = { ...YT.options(env), xeberSon: x.xeberSon || null, retryMs: 1000, notify: false };
  const tok = await YT.token(f, env);
  if (x.xeberSon && Date.now() >= x.xeberSon) return null;
  const session = await YT.startUpload(f, tok.access, YT.resourceOf(metaOf(x), opt), buf.length, opt);
  if (!session?.session) { log(`v2 post: youtube — sessiya yoxdur (${session?.reason || "?"})`); return null; }
  const sent = await YT.sendFile(f, session.session, buf, opt);
  if (!sent?.ok) { log(`v2 post: youtube — ${sent?.reason || "yüklənmədi"}`); return null; }
  const id = sent.video?.id || "";
  log(`v2 post: youtube — ${id || "yükləndi"}`);
  return { net: "youtube", id, link: id ? `https://youtu.be/${id}` : "" };
}
const tiktok = (file,x,deps) => C.hesab("tiktok",x,() => require("./qaralama.cjs").tiktok(file,x,deps));
async function paylas(file, x, deps) {
  if (!require("./sahib.cjs").fayldir(x) && !(x?._kataloq && x.kino && x.dil === "az" && x.film) && !require("./menbe.cjs").urlOlur(x?.url || "")) {
    deps.log("v2 post: real görüntü deyil — şəkil, kart, slayd, stok və bank paylaşılmır");
    return [];
  }
  if (x.xeberSon && Date.now() >= x.xeberSon) return [];
  const catdi = async r => { if (r?.net) await deps.qebz?.(r.net); return r; };
  const results = await Promise.allSettled([fbIg(file,x,deps), C.hesab("youtube",x,() => youtube(file,x,deps)).then(catdi), tiktok(file,x,deps).then(catdi)]);
  const posted = [];
  for (const [i,r] of results.entries()) {
    if (r.status === "rejected") deps.log("v2 post: " + ["meta","youtube","tiktok"][i] + " — göndəriş alınmadı");
    else if (r.value) posted.push(...[r.value].flat());
  }
  return posted;
}
module.exports = { metaOf, paylas, fbIg, youtube, tiktok };
