// Birdəfəlik: hansı izləmə metrikləri əlçatandır (IG Reels insights, FB Reels video_insights). Yalnız oxuyur.
"use strict";
const env = process.env, f = globalThis.fetch, root = `https://graph.facebook.com/${env.FB_GRAPH_VERSION || "v27.0"}/`;
const get = async (p, q = {}, tok) => { const u = new URL(root + p); for (const [k, v] of Object.entries(q)) u.searchParams.set(k, v); u.searchParams.set("access_token", tok);
  try { return await (await f(u)).json(); } catch (e) { return { error: { message: String(e) } }; } };
(async () => {
  const pg = await get(encodeURIComponent(env.FB_PAGE_ID), { fields: "access_token,instagram_business_account" }, env.FB_PAGE_TOKEN);
  const PT = pg.access_token || env.FB_PAGE_TOKEN; if (pg.access_token) console.log(`::add-mask::${pg.access_token}`);
  const ig = pg.instagram_business_account?.id;
  const m = await get(`${ig}/media`, { fields: "id,media_product_type,timestamp", limit: "10" }, PT);
  const reel = (m.data || []).filter(x => x.media_product_type === "REELS")[3];
  console.log("IG reel", reel?.timestamp);
  for (const k of ["views", "reach", "shares", "saved", "likes", "comments", "total_interactions", "ig_reels_avg_watch_time", "ig_reels_video_view_total_time", "plays", "ig_reels_aggregated_all_plays_count"]) {
    const r = await get(`${reel.id}/insights`, { metric: k }, PT);
    const v = r?.data?.[0]?.values?.[0]?.value ?? r?.data?.[0]?.total_value?.value;
    console.log(`IG ${k}: ${r.error ? "XƏTA " + String(r.error.message).slice(0, 120) : JSON.stringify(v)}`);
  }
  for (const fld of ["copyright_check_information", "status", "is_comment_enabled", "media_product_type", "boost_eligibility_info"]) {
    const r = await get(reel.id, { fields: fld }, PT);
    console.log(`IG sahə ${fld}: ${r.error ? "XƏTA " + String(r.error.message).slice(0, 140) : JSON.stringify(r[fld]).slice(0, 200)}`);
  }
  const fr = await get(`${env.FB_PAGE_ID}/video_reels`, { fields: "id,created_time", limit: "5" }, PT);
  const fv = fr.data?.[3];
  console.log("FB reel", fv?.created_time);
  for (const k of ["blue_reels_play_count", "fb_reels_total_plays", "fb_reels_replay_count", "post_video_avg_time_watched", "post_video_view_time", "post_impressions_unique", "post_video_followers", "post_video_social_actions", "post_video_retention_graph"]) {
    const r = await get(`${fv.id}/video_insights`, { metric: k }, PT);
    const v = r?.data?.[0]?.values?.[0]?.value;
    console.log(`FB ${k}: ${r.error ? "XƏTA " + String(r.error.message).slice(0, 120) : JSON.stringify(v)?.slice(0, 120)}`);
  }
  for (const fld of ["status", "copyright_monitoring_status", "copyright_check_status", "is_crossposting_eligible", "permalink_url"]) {
    const r = await get(fv.id, { fields: fld }, PT);
    console.log(`FB sahə ${fld}: ${r.error ? "XƏTA " + String(r.error.message).slice(0, 140) : JSON.stringify(r[fld]).slice(0, 200)}`);
  }
})();
