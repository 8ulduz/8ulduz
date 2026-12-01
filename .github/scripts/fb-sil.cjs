// Facebook Reels-ini əl ilə silmək (sahibin göstərişi ilə; 2026-12-01: qaralmış «bal yarmarkası» və İzmir videosu). İş axını:
// .github/workflows/fb-sil.yml (yalnız əl ilə). İki rejim:
//   tap <başlıq; başlıq>  — YALNIZ OXUYUR: səhifənin /video_reels siyahısında (son 200) başlığı (təsvirin ilk sətri) uyğun gələn videoların
//                           nömrəsi, vaxtı, keçidi; eyni başlıqlı bir neçə video varsa hamısı yazılır (vaxtla tutuşdurmaq üçün).
//                           Instagram-da eyni başlıqlı media da göstərilir (silinmir).
//   sil <nömrə, nömrə>    — yalnız adı açıq verilən Facebook video nömrələrini silir (DELETE /{video-id}), sonra hər birini yenidən
//                           soruşur: «tapılmadı» cavabı silinmənin sübutudur. Başqa heç nəyə toxunmur.
// Açar jurnala düşmür (səhifə açarı maskalanır, xəta mətnindən silinir).
"use strict";
const fs = require("fs");

const norm = s => String(s || "").toLocaleLowerCase("az").replace(/\s+/g, " ").trim();

function graph(env, f) {
  const G = `https://graph.facebook.com/${env.FB_GRAPH_VERSION || "v27.0"}/`;
  const req = async (method, p, q, tok) => {
    const u = new URL(/^https:/.test(p) ? p : G + p);
    for (const [k, v] of Object.entries(q || {})) u.searchParams.set(k, v);
    if (!u.searchParams.has("access_token")) u.searchParams.set("access_token", tok);
    try { return await (await f(u.toString(), { method, signal: AbortSignal.timeout(20000) })).json(); }
    catch (e) { return { error: { message: String(e?.name || "şəbəkə") } }; }
  };
  return { get: (p, q, t) => req("GET", p, q, t), del: (p, t) => req("DELETE", p, {}, t) };
}
const xeta = (r, keys) => (r?.error ? keys.filter(k => k && k.length > 8).reduce((m, k) => m.split(k).join("***"), String(r.error.message || JSON.stringify(r.error))).slice(0, 200) : "");
const yoxdur = r => Boolean(r?.error) && (Number(r.error.code) === 100 || /does not exist|nonexisting|Unsupported get request|cannot be loaded/i.test(String(r.error.message || "")));

async function sehife(env, g) {
  const pg = await g.get(encodeURIComponent(env.FB_PAGE_ID), { fields: "access_token,instagram_business_account" }, env.FB_PAGE_TOKEN);
  const PT = pg?.access_token || env.FB_PAGE_TOKEN;
  if (pg?.access_token && env.GITHUB_ACTIONS) console.log(`::add-mask::${pg.access_token}`);
  return { PT, ig: env.IG_USER_ID || pg?.instagram_business_account?.id || "", keys: [env.FB_PAGE_TOKEN, PT] };
}

// Başlıqlara uyğun Facebook Reels və Instagram media (yalnız oxu).
async function tap({ env = process.env, f = globalThis.fetch, basliqlar }) {
  const g = graph(env, f), { PT, ig, keys } = await sehife(env, g), out = { fb: [], ig: [], xeta: [], baxildi: { fb: 0, ig: 0, fbIlk: "", fbSon: "", igSon: "" } };
  const axtar = basliqlar.map(norm).filter(Boolean);
  const uyar = t => axtar.find(b => norm(t).includes(b));
  // İki siyahı: /video_reels (Reels) və /videos (səhifənin bütün videoları — Reels də orada görünür). Başlıq təsvirin ilk sətrində və ya title-da.
  const gorulen = new Set();
  for (const [ad, kenar] of [["Reels", "video_reels"], ["videos", "videos"]]) {
    let q = { fields: "id,created_time,description,title,permalink_url", limit: "50" };
    for (let i = 0; i < 4; i++) {
      const r = await g.get(`${encodeURIComponent(env.FB_PAGE_ID)}/${kenar}`, q, PT);
      if (r?.error) { out.xeta.push(`Facebook ${ad}: ${xeta(r, keys)}`); break; }
      for (const v of r?.data || []) {
        out.baxildi.fb++; out.baxildi.fbIlk ||= v.created_time; out.baxildi.fbSon = v.created_time;
        const bas = String(v.description || "").split("\n")[0], b = uyar(bas) || uyar(v.title);
        if (b && !gorulen.has(v.id)) { gorulen.add(v.id); out.fb.push({ id: v.id, vaxt: v.created_time, basliq: (bas || v.title || "").slice(0, 120), keçid: v.permalink_url || "", axtar: b, siyahi: ad }); }
      }
      const after = r?.paging?.cursors?.after;
      if (!after || !(r?.data || []).length) break;
      q = { ...q, after };
    }
  }
  if (ig) {
    const r = await g.get(`${encodeURIComponent(ig)}/media`, { fields: "id,caption,timestamp,permalink,media_product_type", limit: "100" }, PT);
    if (r?.error) out.xeta.push(`Instagram: ${xeta(r, keys)}`);
    for (const m of r?.data || []) { out.baxildi.ig++; out.baxildi.igSon = m.timestamp; const b = uyar(String(m.caption || "").split("\n").find(l => l && !/^🔔/.test(l)) || ""); if (b) out.ig.push({ id: m.id, vaxt: m.timestamp, keçid: m.permalink || "", axtar: b }); }
  }
  return out;
}

// Yalnız verilən nömrələr: silir və yoxlayır.
async function sil({ env = process.env, f = globalThis.fetch, ids }) {
  const g = graph(env, f), { PT, keys } = await sehife(env, g), out = [];
  for (const id of ids) {
    const evvel = await g.get(encodeURIComponent(id), { fields: "id,description,created_time,permalink_url" }, PT);
    if (yoxdur(evvel)) { out.push({ id, netice: "artıq yoxdur (silinməyib, tapılmadı)" }); continue; }
    if (evvel?.error) { out.push({ id, netice: `oxunmadı, silinmədi: ${xeta(evvel, keys)}` }); continue; }
    const d = await g.del(encodeURIComponent(id), PT);
    const sonra = await g.get(encodeURIComponent(id), { fields: "id" }, PT);
    out.push({ id, basliq: String(evvel.description || "").split("\n")[0].slice(0, 120), vaxt: evvel.created_time, keçid: evvel.permalink_url || "",
      sil: d?.success === true ? "silindi" : `silmə cavabı: ${xeta(d, keys) || JSON.stringify(d).slice(0, 120)}`,
      yoxla: yoxdur(sonra) ? "yoxlama: tapılmır ✓" : `yoxlama: hələ açılır (${xeta(sonra, keys) || "id qaytardı"})` });
  }
  return out;
}

async function main() {
  const env = process.env, [rejim, ...arg] = process.argv.slice(2), giris = arg.join(" ");
  if (!env.FB_PAGE_TOKEN || !env.FB_PAGE_ID) { console.log("fb-sil: FB_PAGE_TOKEN/FB_PAGE_ID yoxdur"); process.exitCode = 1; return; }
  let text;
  if (rejim === "tap") {
    const o = await tap({ env, basliqlar: giris.split(";") });
    text = ["## Facebook Reels: başlığa görə (yalnız oxu)", "", "| Nömrə | Vaxt (UTC) | Başlıq | Keçid |", "|---|---|---|---|",
      ...o.fb.map(v => `| ${v.id} | ${v.vaxt} | ${v.basliq.replace(/\|/g, "/")} | ${v.keçid} |`), "", "### Instagram (silinmir)", "",
      ...o.ig.map(m => `- ${m.id} ${m.vaxt} ${m.keçid} («${m.axtar}»)`), ...o.xeta.map(e => `- ⚠️ ${e}`),
      "", `Baxıldı: Facebook Reels ${o.baxildi.fb} (${o.baxildi.fbIlk} … ${o.baxildi.fbSon}), Instagram media ${o.baxildi.ig} (ən köhnəsi ${o.baxildi.igSon}).`].join("\n");
  } else if (rejim === "sil") {
    const ids = giris.split(/[\s,]+/).filter(x => /^\d{5,25}$/.test(x));
    if (!ids.length) { console.log("fb-sil: silinəcək nömrə verilməyib"); process.exitCode = 1; return; }
    const o = await sil({ env, ids });
    text = ["## Facebook Reels: silmə", "", ...o.map(x => `- ${x.id} ${x.vaxt || ""} «${x.basliq || ""}» ${x.keçid || ""} — ${x.netice || `${x.sil}; ${x.yoxla}`}`)].join("\n");
    if (o.some(x => x.netice?.startsWith("oxunmadı") || (x.sil && x.sil !== "silindi") || (x.yoxla && !x.yoxla.includes("✓")))) process.exitCode = 1;
  } else { console.log("İşlədilmə: fb-sil.cjs tap <başlıq; başlıq> | sil <nömrə, nömrə>"); process.exitCode = 1; return; }
  console.log(text);
  if (env.GITHUB_STEP_SUMMARY) fs.appendFileSync(env.GITHUB_STEP_SUMMARY, text + "\n");
}

module.exports = { tap, sil, yoxdur, norm };
if (require.main === module) main().catch(e => { console.error(`fb-sil: ${String(e?.message || e).slice(0, 300)}`); process.exitCode = 1; });
