// Oxunuş sınağının hesabatı (sahib, 2026-11-29; video_qrup.py, docs/sosial-video.md «Oxunuş qaydası və sınaq»). İş axını:
// .github/workflows/sinaq-hesabat.yml (həftədə bir və əl ilə). YALNIZ OXUYUR: heç nə paylaşmır, main-ə yazmır.
//
// Video siyahısının state.sx-i (21 gün): hər videonun qrupu, qolu, müddəti və FB/IG media nömrəsi. Hər video üçün bir Instagram insights
// sorğusu (views, reach, shares, saved, ig_reels_avg_watch_time) və bir Facebook video_insights sorğusu (blue_reels_play_count,
// post_video_avg_time_watched). Əlçatanlıq 2026-11-29-da yoxlanıb (iş 46245542977): Instagram orta izləmə müddətini verir; Facebook
// metrikləri gəlir, amma hamısı 0-dır (yayılma yoxdur); YouTube-da yalnız baxış (Analytics icazəsi yoxdur); TikTok — qaralama, metrik yoxdur.
// «Axıra qədər izləmə» birbaşa verilmir: orta izləmə müddəti / video müddəti (pay) yaxın göstəricidir.
"use strict";
const fs = require("fs");

const med = a => { const s = a.filter(v => Number.isFinite(v)).sort((x, y) => x - y); return s.length ? (s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2) : null; };
const QRUP = { 1: "azərbaycanca danışıq", 2: "xarici dil", 3: "danışıq yoxdur", 4: "xidmət / görüntüsüz" };

// rows: [{ grup, qol, dur, ig: { views, avg_ms, shares, saved, reach }, fb: { plays } }] → cədvəl sətirləri (qrup + qol üzrə).
function cedvelSatirlari(rows) {
  const g = new Map();
  // Qısa klip (2026-11-29): oxunuşun 3 cümləsi klipə sığmadı, video məcburən oxunuşsuz getdi — A/B-yə qatılmır, ayrıca sətir.
  for (const r of rows) { const k = `${r.grup}|${r.qisa ? "qisa-klip" : r.qol}`; if (!g.has(k)) g.set(k, []); g.get(k).push(r); }
  return [...g.entries()].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)).map(([k, list]) => {
    const [grup, qol] = k.split("|");
    const ig = list.map(r => r.ig).filter(Boolean);
    const avg = ig.map(x => x.avg_ms / 1000);
    const pay = list.filter(r => r.ig && r.dur > 0).map(r => r.ig.avg_ms / 1000 / r.dur);
    return { grup: Number(grup), qol, n: list.length, igN: ig.length, views: med(ig.map(x => x.views)), avg: med(avg), pay: med(pay),
      shares: ig.reduce((s, x) => s + (x.shares || 0), 0), saved: ig.reduce((s, x) => s + (x.saved || 0), 0), fb: med(list.map(r => r.fb?.plays)) };
  });
}
function cedvel(sat, { gun, from, to }) {
  const f = (v, d = 0) => (v == null ? "—" : Number(v).toFixed(d));
  const L = [`### Oxunuş sınağı: ${gun}-ci gün (${from} – ${to})`, "",
    "| Qrup | Qol | Video | IG ölçülən | IG baxış (median) | Orta izləmə, s | İzləmə payı | Paylaşım | Saxlama | FB baxış (median) |",
    "|---|---|---:|---:|---:|---:|---:|---:|---:|---:|"];
  for (const s of sat) L.push(`| ${s.grup} ${QRUP[s.grup] || ""} | ${s.qol} | ${s.n} | ${s.igN} | ${f(s.views)} | ${f(s.avg, 1)} | ${s.pay == null ? "—" : `${Math.round(s.pay * 100)}%`} | ${s.shares} | ${s.saved} | ${f(s.fb)} |`);
  if (!sat.length) L.push("| sınaq videosu yoxdur | | | | | | | | | |");
  L.push("", "İzləmə payı = Instagram-ın orta izləmə müddəti / videonun müddəti (axıra qədər izləmənin yaxın göstəricisi). YouTube-da yalnız baxış var, TikTok qaralamadır.");
  return L.join("\n") + "\n";
}

async function olc(sx, env, f = globalThis.fetch) {
  const G = `https://graph.facebook.com/${env.FB_GRAPH_VERSION || "v27.0"}/`;
  const get = async (p, q, tok) => { const u = new URL(G + p); for (const [k, v] of Object.entries(q)) u.searchParams.set(k, v); u.searchParams.set("access_token", tok);
    try { return await (await f(u, { signal: AbortSignal.timeout(20000) })).json(); } catch (e) { return { error: { message: e?.name || "şəbəkə" } }; } };
  const pg = await get(encodeURIComponent(env.FB_PAGE_ID), { fields: "access_token" }, env.FB_PAGE_TOKEN);
  const PT = pg?.access_token || env.FB_PAGE_TOKEN;
  if (pg?.access_token && env.GITHUB_ACTIONS) console.log(`::add-mask::${pg.access_token}`);
  const val = (r, k) => { const m = (r?.data || []).find(x => x?.name === k); const v = m?.values?.[0]?.value ?? m?.total_value?.value; return Number.isFinite(Number(v)) ? Number(v) : null; };
  const rows = [];
  for (const [id, s] of Object.entries(sx || {})) {
    const r = { id, grup: s.grup, qol: s.qol, dur: Number(s.dur) || 0, title: s.title, t: s.t, qisa: Boolean(s.qisa) };
    if (s.ids?.instagram) {
      const j = await get(`${encodeURIComponent(s.ids.instagram)}/insights`, { metric: "views,reach,shares,saved,ig_reels_avg_watch_time" }, PT);
      if (!j?.error) r.ig = { views: val(j, "views"), reach: val(j, "reach"), shares: val(j, "shares"), saved: val(j, "saved"), avg_ms: val(j, "ig_reels_avg_watch_time") };
    }
    if (s.ids?.facebook) {
      const j = await get(`${encodeURIComponent(s.ids.facebook)}/video_insights`, { metric: "blue_reels_play_count,post_video_avg_time_watched" }, PT);
      if (!j?.error) r.fb = { plays: val(j, "blue_reels_play_count"), avg_ms: val(j, "post_video_avg_time_watched") };
    }
    rows.push(r);
  }
  return rows;
}

async function main() {
  const env = process.env;
  let state = {};
  try { state = JSON.parse(fs.readFileSync(env.VIDEO_STATE || ".sosial-video/state.json", "utf8")) || {}; } catch {}
  const now = Date.now(), sx = Object.fromEntries(Object.entries(state.sx || {}).filter(([, s]) => now / 1000 - Number(s.t) >= 24 * 3600));   // ən az 24 saatlıq
  const rows = env.FB_PAGE_TOKEN ? await olc(sx, env) : [];
  const ts = rows.map(r => Number(r.t) * 1000).filter(Number.isFinite), bas = Date.parse(env.SINAQ_BAS || "2026-11-29T00:00:00Z");
  const d = t => new Date(t + 4 * 3600e3).toISOString().slice(0, 10);
  const text = cedvel(cedvelSatirlari(rows), { gun: Math.max(1, Math.ceil((now - bas) / 864e5)), from: ts.length ? d(Math.min(...ts)) : "—", to: ts.length ? d(Math.max(...ts)) : "—" });
  console.log(text);
  if (env.GITHUB_STEP_SUMMARY) fs.appendFileSync(env.GITHUB_STEP_SUMMARY, text);
  fs.writeFileSync("sinaq-hesabat.json", JSON.stringify({ at: new Date(now).toISOString(), rows }, null, 1));
}

module.exports = { cedvelSatirlari, cedvel, med, QRUP };
if (require.main === module) main().catch(e => { console.error(`sinaq-hesabat: ${String(e?.message || e).slice(0, 300)}`); process.exitCode = 1; });
