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
function hedefler(env, x) {
  const adlar = [];
  if (env.VIDEO_FACEBOOK !== "0") adlar.push("facebook");
  if (env.INSTAGRAM !== "0" && env.VIDEO_INSTAGRAM !== "0") adlar.push("instagram");
  adlar.push("youtube");
  if (env.TIKTOK !== "0") adlar.push("tiktok");
  if (x.sahib) adlar.push("telegram");
  return adlar;
}
const vaxtBitdi = x => Boolean(x.xeberSon && Date.now() >= x.xeberSon);
async function fbIg(file, x, { env, fetch: f, log, qebz, yalniz, derc }) {
  const buf = fs.readFileSync(file), meta = metaOf(x), posted = [];
  const envIg = { ...env, VIDEO_XEBER_CANLI:"1", VIDEO_IG_WAIT_S: String(env.VIDEO_IG_WAIT_S || 60) };
  const nets = require("../sosial-video.cjs").networks(envIg).filter(n => !yalniz || yalniz.includes(n.name));
  await Promise.all(nets.map(n => C.hesab(n.name,x,async () => {
    try {
      if (await n.prepare(f, log) === false) { log(`v2 post: ${n.name} — hazır deyil`); return; }
      if (vaxtBitdi(x)) return;
      // Uzun Facebook videosu birbaşa dərc olunur. Reels və Instagram isə
      // konteyneri hazırlayandan sonra, məhz dərc sorğusundan əvvəl yoxlanır.
      if (n.name === "facebook" && Number(x.duration) > 90) derc?.(n.name);
      const r = await n.post({ ...meta }, buf, f, log, async () => {
        if (vaxtBitdi(x)) return "4 dəqiqə həddi";
        derc?.(n.name);
        return "";
      });
      if (r?.ok && (r.id || r.link)) { posted.push({ net: n.name, id: r.id || "", link: r.link || "" }); await qebz?.(n.name); log(`v2 post: ${n.name} — ${r.link || r.id}`); }
      else log(`v2 post: ${n.name} — ${gizle(r?.skip || r?.error || "alınmadı", env).slice(0, 180)}`);
    } catch (e) { log(`v2 post: ${n.name} — ${gizle(e.message || e, env).slice(0, 160)}`); }
  })));
  return posted;
}
async function youtube(file, x, { env, fetch: f, log, derc }) {
  if (!env.YOUTUBE_CLIENT_ID || !env.YOUTUBE_CLIENT_SECRET || !env.YOUTUBE_REFRESH_TOKEN) { log("v2 post: youtube — açar yoxdur"); return null; }
  const YT = require("../youtube.cjs"), buf = fs.readFileSync(file);
  const opt = { ...YT.options(env), xeberSon: x.xeberSon || null, retryMs: 1000, notify: false };
  const tok = await YT.token(f, env);
  if (x.xeberSon && Date.now() >= x.xeberSon) return null;
  const session = await YT.startUpload(f, tok.access, YT.resourceOf(metaOf(x), opt), buf.length, opt);
  if (!session?.session) { log(`v2 post: youtube — sessiya yoxdur (${session?.reason || "?"})`); return null; }
  if (vaxtBitdi(x)) return null;
  derc?.("youtube");
  const sent = await YT.sendFile(f, session.session, buf, opt);
  if (!sent?.ok) { log(`v2 post: youtube — ${sent?.reason || "yüklənmədi"}`); return null; }
  const id = sent.video?.id || "", status = sent.video?.status || {};
  if (!id || ["rejected","failed","deleted"].includes(status.uploadStatus) ||
      (status.privacyStatus && status.privacyStatus !== "public")) {
    log("v2 post: youtube — açıq dərc təsdiqlənmədi");
    return null;
  }
  log(`v2 post: youtube — ${id}`);
  return { net: "youtube", id, link: `https://youtu.be/${id}` };
}
const tiktok = (file,x,deps) => C.hesab("tiktok",x,() => require("./qaralama.cjs").tiktok(file,x,deps));
async function paylas(file, x, deps) {
  if (!require("./sahib.cjs").fayldir(x) && !(x?._kataloq && x.kino && x.dil === "az" && x.film) && !require("./menbe.cjs").urlOlur(x?.url || "")) {
    deps.log("v2 post: real görüntü deyil — şəkil, kart, slayd, stok və bank paylaşılmır");
    return [];
  }
  if (vaxtBitdi(x)) return [];
  const yalniz = hedefler(deps.env, x).filter(n => !deps.yalniz || deps.yalniz.includes(n));
  // Dərc sorğusunun cavabı itəndə ikinci ictimai paylaşım təhlükəlidir.
  // Qaralama isə əvvəlcədən saxlanmış publish_id ilə yenidən yoxlanır.
  const sorusuldu = new Set();
  const d = { ...deps, yalniz, derc: n => sorusuldu.add(n) };
  const catdi = async r => {
    if (r?.net) {
      try { await deps.qebz?.(r.net); }
      catch { deps.log("v2 post: " + r.net + " — qəbz saxlanılmadı"); }
    }
    return r;
  };
  const isler = [];
  if (yalniz.some(n => n === "facebook" || n === "instagram")) isler.push(["meta", fbIg(file,x,d)]);
  if (yalniz.includes("youtube")) isler.push(["youtube", C.hesab("youtube",x,() => youtube(file,x,d)).then(catdi)]);
  if (yalniz.includes("tiktok")) isler.push(["tiktok", tiktok(file,x,d).then(catdi)]);
  if (x.sahib && yalniz.includes("telegram")) isler.push(["telegram", C.hesab("telegram",x,async () => {
    if (!d.env.TELEGRAM_BOT_TOKEN || !d.env.TELEGRAM_CHAT) return null;
    d.derc("telegram");
    const r = await require("./kanal.cjs").gonder(file,x,d);
    if (!r) sorusuldu.delete("telegram"); // API açıq şəkildə qəbul etmədi
    return r;
  }).then(catdi)]);
  const results = await Promise.allSettled(isler.map(([,is]) => is));
  const posted = [];
  for (const [i,r] of results.entries()) {
    if (r.status === "rejected") deps.log("v2 post: " + isler[i][0] + " — göndəriş alınmadı");
    else if (r.value) posted.push(...[r.value].flat());
  }
  const qalan = yalniz.filter(n => !posted.some(p => p.net === n));
  Object.defineProperties(posted, {
    tekrar: { value: qalan.filter(n => !sorusuldu.has(n)) },
    qeyriMueyyen: { value: qalan.filter(n => sorusuldu.has(n)) },
  });
  return posted;
}
module.exports = { metaOf, paylas, fbIg, youtube, tiktok, hedefler };
