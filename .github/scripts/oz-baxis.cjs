// Birdəfəlik (2026-11-29): öz videolarımızın baxışı — YouTube (youtube.cjs report), Instagram və Facebook Reels (insights). Yalnız oxuyur.
"use strict";
const fs = require("fs");
const env = process.env, f = globalThis.fetch;
const M = require("./meta-yoxla.cjs");
const out = { yt: [], ig: [], fb: [], err: [] };
const root = `https://graph.facebook.com/${env.FB_GRAPH_VERSION || "v27.0"}/`;
const keys = [env.FB_PAGE_TOKEN];
const get = async (p, q = {}, tok = env.FB_PAGE_TOKEN) => {
  const u = new URL(root + p);
  for (const [k, v] of Object.entries(q)) u.searchParams.set(k, v);
  u.searchParams.set("access_token", tok);
  try { const r = await f(u.toString(), { signal: AbortSignal.timeout(20000) }); return await r.json().catch(() => ({})); } catch (e) { return { error: { message: String(e) } }; }
};
async function metric(p, names, tok) {
  for (const m of names) { const r = await get(p, { metric: m }, tok); const v = M.insightValue(r, m); if (v != null) return v; }
  return null;
}
async function main() {
  fs.mkdirSync("kesf", { recursive: true });
  try {
    const Y = require("./youtube.cjs");
    out.yt = (await Y.report({ n: 150, mask: s => console.log(`::add-mask::${s}`) })).map(v => ({ id: v.id, title: v.title, at: v.at, views: v.views, likes: v.likes, kind: v.kind }));
  } catch (e) { out.err.push(`yt: ${e.message}`); }
  const pg = await get(encodeURIComponent(env.FB_PAGE_ID), { fields: "access_token,instagram_business_account" });
  const PT = pg.access_token || env.FB_PAGE_TOKEN; keys.push(PT);
  if (process.env.GITHUB_ACTIONS && pg.access_token) console.log(`::add-mask::${pg.access_token}`);
  const ig = pg?.instagram_business_account?.id;
  if (ig) {
    let next = `${encodeURIComponent(ig)}/media`, q = { fields: "id,caption,media_product_type,permalink,timestamp,like_count,comments_count", limit: "50" };
    for (let i = 0; i < 4 && next; i++) {
      const r = await get(next, q, PT);
      if (r.error) { out.err.push(`ig: ${r.error.message}`); break; }
      for (const m of r.data || []) {
        if (m.media_product_type !== "REELS") continue;
        const p = `${encodeURIComponent(m.id)}/insights`;
        out.ig.push({ id: m.id, at: m.timestamp, title: String(m.caption || "").split("\n")[0].slice(0, 120), link: m.permalink, likes: m.like_count, comments: m.comments_count,
          views: await metric(p, M.IG_PLAYS, PT), reach: await metric(p, M.IG_REACH, PT) });
      }
      const after = r.paging?.cursors?.after;
      if (!after || !r.paging?.next) break;
      q = { ...q, after };
    }
  }
  let q = { fields: "id,created_time,description,permalink_url", limit: "50" };
  for (let i = 0; i < 4; i++) {
    const r = await get(`${encodeURIComponent(env.FB_PAGE_ID)}/video_reels`, q, PT);
    if (r.error) { out.err.push(`fb: ${r.error.message}`); break; }
    for (const v of r.data || []) {
      const p = `${encodeURIComponent(v.id)}/video_insights`;
      out.fb.push({ id: v.id, at: v.created_time, title: String(v.description || "").split("\n")[0].slice(0, 120), link: v.permalink_url,
        plays: await metric(p, M.FB_PLAYS, PT), reach: await metric(p, M.FB_REACH, PT) });
    }
    const after = r.paging?.cursors?.after;
    if (!after || !r.paging?.next) break;
    q = { ...q, after };
  }
  const mask = M.masker(keys);
  fs.writeFileSync("kesf/oz-baxis.json", mask(JSON.stringify(out, null, 1)));
  console.log(`yt ${out.yt.length}, ig ${out.ig.length}, fb ${out.fb.length}; xəta: ${mask(out.err.join(" | "))}`);
}
main().catch(e => { console.error(String(e?.message || e).slice(0, 300)); process.exit(1); });
