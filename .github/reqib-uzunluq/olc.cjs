// MÜVƏQQƏTİ — rəqibin video uzunluğu (sahib, 2026-12-06: «Baku WS də necədir araşdır de sonra qərar» — 90 s-dən uzun klip: 90 s-də
// sərhəddə kəsilsin, yoxsa 3 dəqiqəyədək bütöv). Birləşdirilmir; heç nə paylaşmır, heç nə yazmır.
// Instagram Business Discovery (bizim açarla başqa biznes hesabının mediası): son ~150 media; videonun müddəti ffprobe ilə (fayl
// yüklənmir, yalnız başlığı oxunur). 90 s-dən uzun videoların 3 kadrı (baş, orta, son) artefakta — necə verildiyinə baxmaq üçün.
"use strict";
const fs = require("fs"), path = require("path"), { execFile } = require("child_process");
const env = process.env, HESAB = env.HESAB || "baku.ws_official", SEHIFE = Number(env.SEHIFE || 3);
const SAHE = "id,caption,media_product_type,media_type,media_url,permalink,timestamp,like_count,comments_count,view_count";
const G = `https://graph.facebook.com/${env.FB_GRAPH_VERSION || "v27.0"}/`, tok = env.FB_PAGE_TOKEN || "";
const gizle = s => String(s || "").split(tok || "\0").join("***");
const KADR = "kadr";

async function get(p, q) {
  const u = new URL(G + p);
  for (const [k, v] of Object.entries(q)) u.searchParams.set(k, v);
  u.searchParams.set("access_token", tok);
  try { return await (await fetch(u, { signal: AbortSignal.timeout(30000) })).json(); } catch (e) { return { error: { message: e?.name || "şəbəkə" } }; }
}
const ex = (cmd, args, timeout) => new Promise(ok => execFile(cmd, args, { timeout, maxBuffer: 1 << 20 }, (e, out) => ok(e ? null : String(out))));
const muddet = async url => { const o = await ex("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", url], 60000); return o ? Number(o.trim()) || null : null; };
async function kadrlar(url, dur, id) {
  const f = [3, dur / 2, Math.max(3, dur - 3)].map((t, i) => [t, path.join(KADR, `${id}-${i}.jpg`)]);
  for (const [t, file] of f) await ex("ffmpeg", ["-v", "error", "-y", "-ss", t.toFixed(1), "-i", url, "-frames:v", "1", "-vf", "scale=360:-2", file], 90000);
  const var_ = f.map(x => x[1]).filter(x => fs.existsSync(x));
  if (var_.length === 3) {
    await ex("ffmpeg", ["-v", "error", "-y", ...var_.flatMap(x => ["-i", x]), "-filter_complex", "hstack=inputs=3", path.join(KADR, `${id}.jpg`)], 60000);
    var_.forEach(x => fs.rmSync(x, { force: true }));
  }
}
const median = a => { const s = a.filter(Number.isFinite).sort((x, y) => x - y); return s.length ? s[Math.floor((s.length - 1) / 2)] : null; };
const baku = t => new Date(Date.parse(t) + 4 * 3600e3).toISOString().slice(5, 16).replace("T", " ");
const qisa = s => String(s || "").replace(/\s+/g, " ").replace(/\|/g, "/").trim().slice(0, 70);

(async () => {
  if (!tok) { console.log("FB_PAGE_TOKEN yoxdur"); process.exitCode = 1; return; }
  let ig = /^\d{5,25}$/.test(String(env.IG_USER_ID || "")) ? env.IG_USER_ID : "";
  if (!ig && env.FB_PAGE_ID) ig = String((await get(encodeURIComponent(env.FB_PAGE_ID), { fields: "instagram_business_account" }))?.instagram_business_account?.id || "");
  if (!ig) { console.log("Instagram hesabımız tapılmadı"); process.exitCode = 1; return; }
  const media = [];
  let after = "", melumat = {};
  for (let i = 0; i < SEHIFE; i++) {
    const m = `media${after ? `.after(${after})` : ""}.limit(50){${SAHE}}`;
    const j = await get(encodeURIComponent(ig), { fields: `business_discovery.username(${HESAB}){${i ? "" : "followers_count,media_count,"}${m}}` });
    if (j?.error) { console.log(`Business Discovery xətası: ${gizle(j.error.message).slice(0, 200)}`); break; }
    if (!i) melumat = { izleyici: j.business_discovery?.followers_count, media: j.business_discovery?.media_count };
    media.push(...(j.business_discovery?.media?.data || []));
    after = j.business_discovery?.media?.paging?.cursors?.after || "";
    if (!after) break;
  }
  fs.mkdirSync(KADR, { recursive: true });
  const videolar = media.filter(x => x.media_type === "VIDEO");
  for (let i = 0; i < videolar.length; i += 8) {
    await Promise.all(videolar.slice(i, i + 8).map(async v => { v.dur = v.media_url ? await muddet(v.media_url) : null; }));
  }
  for (const v of videolar.filter(v => v.dur > 90)) await kadrlar(v.media_url, v.dur, v.id);

  const L = [`## @${HESAB}: video uzunluğu (son ${media.length} media, ${videolar.length} video)`, "",
    `İzləyici: ${melumat.izleyici ?? "?"}, cəmi media: ${melumat.media ?? "?"}. Dövr: ${media.length ? `${baku(media.at(-1).timestamp)} – ${baku(media[0].timestamp)} (Bakı)` : "—"}.`,
    `Müddəti oxunan: ${videolar.filter(v => v.dur).length}/${videolar.length} (faylı açıq olmayan video oxunmur).`, ""];
  const ARALIQ = [[0, 30], [30, 60], [60, 90], [90, 180], [180, 1e9]];
  L.push("| Müddət | Video | Pay | Median baxış | Median bəyənmə | Median şərh |", "|---|---:|---:|---:|---:|---:|");
  const olcu = videolar.filter(v => v.dur);
  for (const [a, b] of ARALIQ) {
    const s = olcu.filter(v => v.dur >= a && v.dur < b);
    L.push(`| ${b > 1e8 ? `${a} s+` : `${a}–${b} s`} | ${s.length} | ${olcu.length ? Math.round(s.length / olcu.length * 100) : 0}% | ${median(s.map(v => v.view_count)) ?? "—"} | ${median(s.map(v => v.like_count)) ?? "—"} | ${median(s.map(v => v.comments_count)) ?? "—"} |`);
  }
  L.push("", `Median müddət: ${median(olcu.map(v => v.dur))?.toFixed(1) ?? "—"} s; ən uzun: ${olcu.length ? Math.max(...olcu.map(v => v.dur)).toFixed(1) : "—"} s.`, "");
  L.push("### 60 s-dən uzun videolar", "", "| Bakı | Müddət | Baxış | Bəyənmə | Şərh | Növ | Keçid | Mətn |", "|---|---:|---:|---:|---:|---|---|---|");
  for (const v of olcu.filter(v => v.dur > 60).sort((x, y) => y.dur - x.dur))
    L.push(`| ${baku(v.timestamp)} | ${v.dur.toFixed(1)} | ${v.view_count ?? "—"} | ${v.like_count ?? "—"} | ${v.comments_count ?? "—"} | ${v.media_product_type} | ${v.permalink} | ${qisa(v.caption)} |`);
  L.push("", "### Bütün videolar (yeni → köhnə)", "", "| Bakı | Müddət | Baxış | Bəyənmə | Mətn |", "|---|---:|---:|---:|---|");
  for (const v of videolar) L.push(`| ${baku(v.timestamp)} | ${v.dur ? v.dur.toFixed(1) : "—"} | ${v.view_count ?? "—"} | ${v.like_count ?? "—"} | ${qisa(v.caption)} |`);
  console.log(L.join("\n"));
  fs.writeFileSync("olcu.json", JSON.stringify({ hesab: HESAB, melumat, videolar: videolar.map(({ media_url, ...v }) => v) }, null, 1));
})();
