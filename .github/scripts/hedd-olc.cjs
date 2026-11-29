// Birdəfəlik (2026-11-29; birləşmir): platforma hədləri canlı — yalnız GET sorğuları, heç nə dərc etmir.
"use strict";
const fs = require("fs");
const env = process.env, V = env.FB_GRAPH_VERSION || "v23.0", root = `https://graph.facebook.com/${V}/`, OUT = "/tmp/hedd";
const tok = env.FB_PAGE_TOKEN, page = env.FB_PAGE_ID;
const get = async u => { try { const r = await fetch(u, { signal: AbortSignal.timeout(20000) }); return { s: r.status, j: await r.json(), h: Object.fromEntries([...r.headers].filter(([k]) => /usage|business-use|app-usage/i.test(k))) }; } catch (e) { return { s: 0, j: { xeta: String(e) } }; } };
const q = `access_token=${encodeURIComponent(tok)}`;
const gizle = o => JSON.parse(JSON.stringify(o).replace(/EAA[A-Za-z0-9]+/g, "***").replace(new RegExp(tok.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "g"), "***"));
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const rep = [], now = Date.now(), gun = t => now - Date.parse(t) < 86400e3;
  const p = await get(`${root}${page}?fields=name,access_token,instagram_business_account&${q}`);
  const pq = p.j?.access_token ? `access_token=${encodeURIComponent(p.j.access_token)}` : q;
  if (p.j?.access_token) delete p.j.access_token;
  const ig = env.IG_USER_ID || p.j?.instagram_business_account?.id;
  rep.push(`səhifə: ${p.j?.name || JSON.stringify(gizle(p.j)).slice(0, 200)}; ig: ${ig ? "var" : "yoxdur"}; səhifə açarı: ${pq !== q ? "alındı" : "YOX"}`);
  const lim = await get(`${root}${ig}/content_publishing_limit?fields=quota_usage,config&${q}`);
  rep.push(`IG content_publishing_limit: HTTP ${lim.s} ${JSON.stringify(gizle(lim.j))}`, `başlıqlar: ${JSON.stringify(lim.h)}`);
  // IG son 24 saatın postları (API ilə və ya əl ilə — fərqləndirilmir).
  let media = [], u = `${root}${ig}/media?fields=timestamp,media_type,media_product_type&limit=100&${q}`;
  for (let i = 0; i < 3 && u; i++) { const r = await get(u); media.push(...(r.j?.data || [])); if (!(r.j?.data || []).every(m => gun(m.timestamp))) break; u = r.j?.paging?.next; }
  const ig24 = media.filter(m => gun(m.timestamp));
  const say = a => a.reduce((o, m) => ((o[`${m.media_product_type}/${m.media_type}`] = (o[`${m.media_product_type}/${m.media_type}`] || 0) + 1), o), {});
  rep.push(`IG son 24 saat: ${ig24.length} post ${JSON.stringify(say(ig24))}`);
  const saat = a => { const o = {}; for (const m of a) { const h = new Date(Date.parse(m.timestamp || m.created_time) + 4 * 3600e3).getUTCHours(); o[h] = (o[h] || 0) + 1; } return o; };
  rep.push(`IG son 24 saat Bakı saatı üzrə: ${JSON.stringify(saat(ig24))}`);
  // FB: Reels və adi videolar, son 24 saat.
  const reels = await get(`${root}${page}/video_reels?fields=created_time,title&limit=100&${pq}`);
  const r24 = (reels.j?.data || []).filter(m => gun(m.created_time));
  rep.push(`FB video_reels: HTTP ${reels.s}; son 24 saat ${r24.length}; Bakı saatı üzrə ${JSON.stringify(saat(r24))}${reels.j?.error ? ` xəta ${JSON.stringify(reels.j.error).slice(0, 200)}` : ""}`);
  const vids = await get(`${root}${page}/videos?fields=created_time,is_reference_only&limit=100&${pq}`);
  const v24 = (vids.j?.data || []).filter(m => gun(m.created_time));
  rep.push(`FB videos: HTTP ${vids.s}; son 24 saat ${v24.length}${vids.j?.error ? ` xəta ${JSON.stringify(vids.j.error).slice(0, 200)}` : ""}`);
  const posts = await get(`${root}${page}/published_posts?fields=created_time&limit=100&${pq}`);
  const p24 = (posts.j?.data || []).filter(m => gun(m.created_time));
  rep.push(`FB published_posts: HTTP ${posts.s}; son 24 saat ${p24.length}${posts.j?.error ? ` xəta ${JSON.stringify(posts.j.error).slice(0, 200)}` : ""}`);
  rep.push(`FB sorğu başlıqları (istifadə): ${JSON.stringify(reels.h)}`);
  fs.writeFileSync(`${OUT}/hesabat.md`, rep.join("\n") + "\n");
  console.log(rep.join("\n"));
})();
