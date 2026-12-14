"use strict";
// Mənbələr: sahibin növbəsi, X (data/reels.json), Telegram və Instagram kanalları, saytın RSS lenti (dərc vaxtı).
const fs = require("fs"), path = require("path");
const HOST_RE = /^(?:video\.twimg\.com|(?:[a-z0-9-]+\.)*(?:telesco\.pe|cdn-telegram\.org|telegram-cdn\.org|cdninstagram\.com|fbcdn\.net))$/i;
const urlOlur = u => { try { const h = new URL(u); return h.protocol === "https:" && HOST_RE.test(h.hostname); } catch { return false; } };
function reelsOxu(file) {
  try { const j = JSON.parse(fs.readFileSync(file, "utf8")); return Array.isArray(j?.items) ? j.items : []; } catch { return []; }
}
function sahibFayl(file) {
  try { const j = JSON.parse(fs.readFileSync(file, "utf8")); return Array.isArray(j?.items) ? j.items : []; } catch { return []; }
}
function rssOxu(file) {
  try { const j = JSON.parse(fs.readFileSync(file, "utf8")); return Array.isArray(j?.articles) ? j.articles : []; } catch { return []; }
}
function xAday(x) {
  if (!x?.id || !urlOlur(x.u)) return null;
  return { id: String(x.id), nov: "x", m: x.m || "xeber", sahib: false, title: String(x.c || "").slice(0, 300), text: String(x.src || x.c || "").slice(0, 600),
    url: x.u, link: `https://x.com/${x.a || "i"}/status/${x.id}`, sourceUrl: `https://x.com/${x.a || "i"}/status/${x.id}`,
    publishedAt: x.t || "", hesab: x.a || "", source: x.n || x.a || "X" };
}
function sahibAday(it) {
  const url = String(it?.u || it?.url || "");
  if (!it?.id || !urlOlur(url)) return null;
  return { id: String(it.id), nov: "sahib", m: it.m || "xeber", sahib: true, sahibBot: 1, title: String(it.c || it.title || "").slice(0, 300),
    text: String(it.c || it.src || "").slice(0, 600), url, link: it.link || `https://x.com/${it.a || "i"}/status/${it.id}`,
    sourceUrl: it.link || `https://x.com/${it.a || "i"}/status/${it.id}`, publishedAt: it.t || "", hesab: it.a || "", source: it.n || "sahib",
    tekrar: it.tekrar || "" };
}
async function sahibBudaq(env, f) {
  if (env.VIDEO_V2_SAHIB_BUDAQ === "0" || typeof f !== "function") return null;
  const repo = env.GITHUB_REPOSITORY || "8ulduz/8ulduz";
  const r = await f(`https://api.github.com/repos/${repo}/contents/.github/video-sahib.json?ref=sahib-novbe`, {
    headers: { accept: "application/vnd.github+json", "user-agent": "8ulduz-video-v2", ...((env.GH_TOKEN || env.GITHUB_TOKEN) ? { authorization: `Bearer ${env.GH_TOKEN || env.GITHUB_TOKEN}` } : {}) },
    signal: AbortSignal.timeout(12000),
  }).catch(() => null);
  if (!r?.ok) return null;
  const j = await r.json().catch(() => null);
  try { return JSON.parse(Buffer.from(String(j?.content || ""), "base64").toString("utf8")).items || []; } catch { return null; }
}
function tgAday(p, m) {
  if (!p?.video || !urlOlur(p.video)) return null;
  return { id: `tg-${p.post}`, nov: "tg", m: "xeber", sahib: false, title: String(p.text || "").split("\n")[0].slice(0, 300), text: String(p.text || "").slice(0, 600),
    url: p.video, link: p.link, sourceUrl: p.link, publishedAt: p.at ? new Date(p.at).toISOString() : "", hesab: m.kanal, kanal: m.kanal,
    source: m.ad || m.kanal, sayt: m.sayt || "" };
}
function igAday(x, m, nov) {
  const url = String(x?.media_url || "");
  if (!urlOlur(url) || x?.media_type === "IMAGE") return null;
  return { id: `ig-${x.id}`, nov, m: nov === "hesab" ? "hesab" : "xeber", sahib: false, title: String(x.caption || "").split("\n")[0].slice(0, 300),
    text: String(x.caption || "").slice(0, 600), url, link: x.permalink || `https://www.instagram.com/${m.hesab}/`,
    sourceUrl: x.permalink || "", publishedAt: x.timestamp || "", hesab: m.hesab, source: m.ad || m.hesab, sayt: m.sayt || "" };
}
async function topla({ root = path.resolve(__dirname, "../../.."), env = process.env, fetch: f = globalThis.fetch, now = Date.now(), log = () => {},
  tgSay = 4, igSay = 2, pencerDeq = 180 } = {}) {
  const out = [], say = { sahib: 0, x: 0, tg: 0, ig: 0, rss: 0 };
  const repoSahib = sahibFayl(path.join(root, ".github/video-sahib.json"));
  const repoId = new Map(repoSahib.map(it => [String(it?.id || ""), it]));
  let budaq = null;
  try { budaq = await sahibBudaq(env, f); } catch { budaq = null; }
  const novbe = Array.isArray(budaq) ? budaq : repoSahib;
  for (const it of novbe) {
    const old = repoId.get(String(it?.id || ""));
    const yeniden = it?.tekrar && String(it.tekrar) !== String(old?.tekrar || "");
    const yeni = Array.isArray(budaq) && !old;
    const t = Date.parse(it?.t || "");
    const tezePost = Number.isFinite(t) && now - t <= pencerDeq * 60e3;
    if (!(yeni || yeniden || tezePost)) continue;
    const a = sahibAday(it);
    if (!a) continue;
    out.push(a); say.sahib++;
  }
  if (!Array.isArray(budaq)) log("v2 fetch: sahib növbəsi budağı oxunmadı — repodakı təzə elementlər");
  for (const x of reelsOxu(path.join(root, "data/reels.json"))) {
    const t = Date.parse(x?.t || "");
    if (!Number.isFinite(t) || now - t > pencerDeq * 60e3 || t - now > 10 * 60e3) continue;
    const a = xAday(x);
    if (!a) continue;
    out.push(a); say.x++;
  }
  let menbe = { telegram: [], instagram: [] };
  try { menbe = require("../video-kanal.cjs").menbeler(); } catch (e) { log(`v2 fetch: kanal siyahısı oxunmadı (${String(e.message || e).slice(0, 80)})`); }
  const tg = menbe.telegram || [], i0 = tg.length ? Math.floor(now / 300000) % tg.length : 0;
  const VK = tg.length ? require("../video-kanal.cjs") : null;
  for (let i = 0; i < Math.min(tgSay, tg.length); i++) {
    const m = tg[(i0 + i) % tg.length];
    const html = await VK.oxu(`https://t.me/s/${m.kanal}`, f, "https://t.me/").catch(() => "");
    const info = html ? VK.tgKanal(html) : null;
    if (info && !VK.bizimdir(info, m)) { log(`v2 skip: tg-${m.kanal} — kanal saytın adı deyil`); continue; }
    for (const p of info?.postlar || []) {
      if (!p.at || now - p.at > pencerDeq * 60e3 || p.at - now > 10 * 60e3) continue;
      const a = tgAday(p, m);
      if (a) { out.push(a); say.tg++; }
    }
  }
  const hesablar = (() => { try { return (JSON.parse(fs.readFileSync(path.join(root, ".github/video-hesablar.json"), "utf8")).hesablar || []).filter(h => h && h.aktiv !== false && h.platforma !== "telegram" && h.hesab); } catch { return []; } })();
  const igKanallar = (menbe.instagram || []).filter(m => m.fayl === true);
  if (env.FB_PAGE_TOKEN && VK && (igKanallar.length || hesablar.length)) {
    const ig = env.IG_USER_ID || await VK.igHesab(env, f).catch(() => "");
    const dovr = [...igKanallar.map(m => ({ ...m, nov: "ig" })), ...hesablar.slice(0, igSay).map(h => ({ hesab: h.hesab, ad: h.ad, nov: "hesab" }))].slice(0, igSay + 2);
    for (const m of dovr) {
      const r = await VK.igMedia(m.hesab, { ig, env, fetch: f }).catch(() => ({ error: "şəbəkə" }));
      if (r?.error) { log(`v2 skip: ig-${m.hesab} — ${String(r.error).slice(0, 100)}`); if (r.limit) break; continue; }
      for (const x of r.media || []) {
        const at = Date.parse(x.timestamp || "");
        const pencere = m.nov === "hesab" ? 24 * 60 : pencerDeq;
        if (!Number.isFinite(at) || now - at > pencere * 60e3) continue;
        const a = igAday(x, m, m.nov || "ig");
        if (a) { out.push(a); say.ig++; }
      }
    }
  } else log("v2 fetch: instagram açarı yoxdur — bu dövrə ötürülür");
  const rss = rssOxu(path.join(root, "data/news.json"));
  say.rss = rss.filter(a => now - Date.parse(a?.publishedAt || "") < pencerDeq * 60e3 && now >= Date.parse(a?.publishedAt || "")).length;
  return { namized: out, rss, say };
}
module.exports = { urlOlur, reelsOxu, sahibFayl, rssOxu, xAday, sahibAday, sahibBudaq, tgAday, igAday, topla };
