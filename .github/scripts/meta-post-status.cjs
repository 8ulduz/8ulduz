"use strict";
// Paylaşılmış IG/FB postunun Meta tərəfindəki vəziyyəti (yalnız oxuyur; heç nə silmir/dəyişmir; sahib 2026-12-08: Şanlıurfa — Facebook
// səsi 12,5–73 s arası kəsmişdi). Instagram: copyright_check_information; Facebook: status (video_status, processing_progress).
// Açar sirri çıxmır; hər sahə ayrıca sorğulanır — icazə yoxdursa xəta mətni yazılır. İstifadə: node meta-post-status.cjs <igId> <fbVideoId>
const clean = s => String(s ?? "").replace(/\s+/g, " ").trim();
const json = r => r.json().catch(() => ({}));
async function oxu({ env = process.env, f = globalThis.fetch, ids = {}, log = console.log } = {}) {
  const ver = env.FB_GRAPH_VERSION || "v27.0", root = `https://graph.facebook.com/${ver}/`;
  const P = env.FB_PAGE_ID || "1470250006171917";
  const r0 = await json(await f(`${root}${encodeURIComponent(P)}?fields=access_token&access_token=${encodeURIComponent(env.FB_PAGE_TOKEN)}`, { signal: AbortSignal.timeout(20000) }));
  const tok = r0?.access_token || env.FB_PAGE_TOKEN, out = {};
  const sor = async (net, id, fields) => {
    for (const fl of fields) {
      const j = await json(await f(`${root}${encodeURIComponent(id)}?fields=${encodeURIComponent(fl)}&access_token=${encodeURIComponent(tok)}`, { signal: AbortSignal.timeout(20000) }));
      const v = j?.error ? `xəta: ${clean(j.error.message).slice(0, 160)}` : JSON.stringify(j).replace(/"access_token":"[^"]+"/g, "").slice(0, 400);
      (out[net] ||= {})[fl] = v;
      log(`meta-status: ${net} ${id} ${fl} → ${v}`);
    }
  };
  if (ids.instagram) await sor("instagram", ids.instagram, ["copyright_check_information", "media_product_type,permalink,timestamp", "is_comment_enabled"]);
  if (ids.facebook) await sor("facebook", ids.facebook, ["status", "copyright_monitoring_status", "is_crosspost_video,length,permalink_url", "content_category,embeddable"]);
  return out;
}
if (require.main === module) {
  oxu({ ids: { instagram: process.argv[2] || "", facebook: process.argv[3] || "" } }).catch(e => { console.log(`::warning::meta-status: ${String(e?.message || e).slice(0, 160)}`); });
}
module.exports = { oxu };
