// Qaynar hadisə: rəqiblərlə gündəlik müqayisə (sahib, 2026-11-29: «İstənilən vaxt 1-cilər arasında olmalıyıq»). İş axını:
// .github/workflows/qaynar-hesabat.yml (gündə bir, əl ilə də). YALNIZ OXUYUR: heç nə paylaşmır, main-ə yazmır.
//
// Bizim tərəf: sosial-video keşinin state.qv-si (qaynar hadisənin videosu: ilk xəbər, siqnal, paylaşım anı; sosial-video.cjs paylas).
// Rəqiblər: Instagram Business Discovery, hər hesabın son 50 mediası — hesab başına bir sorğu (kvota: gündə 5 sorğu). Eyni hadisə:
// başlıq/izah kökləri (social.cjs topicOf) ən az 3 ortaq söz və 1 ortaq ad, ilk xəbərdən 2 saat əvvəl – 24 saat sonra.
// Nəticə: jurnal, işin xülasəsi (GITHUB_STEP_SUMMARY) və qaynar-hesabat.json (artefakt).
"use strict";
const fs = require("fs");
const S = require("./social.cjs");

const HESABLAR = ["oxuaz", "247press.media", "baku.ws_official", "qafqazinfo_az", "protokolaz"];
const SAHE = "id,caption,media_product_type,permalink,timestamp";
const baku = t => new Date(t + 4 * 3600e3).toISOString().slice(5, 16).replace("T", " ");
const ortaq = (a, b) => a.filter(x => b.includes(x)).length;

// Rəqibin mediası hadisəyə uyğundurmu: kökləri başlıq/izahla (topicOf) müqayisə.
function eyni(qv, m) {
  const cap = String(m.caption || ""), x = S.topicOf({ title: qv.title, summary: "" }, 0), y = S.topicOf({ title: cap.split("\n")[0].slice(0, 200), summary: cap.slice(0, 600) }, 0);
  const sozler = ortaq(x.words, y.words), adlar = ortaq(x.names, y.words);
  return sozler >= 3 && adlar >= 1;
}

// Hər qaynar hadisə üçün: bizim paylaşım və hər rəqibin ilk Reels-i (dəqiqə ilk xəbərdən), yerimiz.
function muqayise(qv, medialar) {
  const rows = [];
  for (const [id, q] of Object.entries(qv || {})) {
    const ilk = Date.parse(q.ilk), biz = Number(q.t) * 1000;
    if (!Number.isFinite(ilk) || !Number.isFinite(biz)) continue;
    const r = { id, title: q.title, ilk, siqnal: Date.parse(q.siqnal), biz, bizDeq: Math.round((biz - ilk) / 60e3), reqib: {} };
    for (const [u, list] of Object.entries(medialar)) {
      if (!Array.isArray(list)) { r.reqib[u] = { xeta: String(list?.xeta || "oxunmadı") }; continue; }
      const uy = list.filter(m => m.media_product_type === "REELS" && Number.isFinite(Date.parse(m.timestamp)))
        .map(m => ({ ...m, at: Date.parse(m.timestamp) })).filter(m => m.at >= ilk - 2 * 3600e3 && m.at <= ilk + 24 * 3600e3 && eyni(q, m))
        .sort((a, b) => a.at - b.at)[0];
      r.reqib[u] = uy ? { at: uy.at, deq: Math.round((uy.at - ilk) / 60e3), link: uy.permalink || "" } : null;
    }
    const vaxtlar = Object.values(r.reqib).filter(x => x && Number.isFinite(x.at)).map(x => x.at);
    r.yer = 1 + vaxtlar.filter(t => t < biz).length;
    r.cemi = 1 + vaxtlar.length;
    rows.push(r);
  }
  return rows.sort((a, b) => b.ilk - a.ilk);
}

function cedvel(rows) {
  const L = ["### Qaynar hadisə: bizim video və rəqiblərin ilk Reels-i (dəqiqə — hadisənin ilk xəbərindən)", "",
    `| Hadisə | İlk xəbər (Bakı) | Biz | ${HESABLAR.join(" | ")} | Yerimiz |`, `|---|---|---:|${HESABLAR.map(() => "---:").join("|")}|---|`];
  for (const r of rows) {
    const c = u => { const x = r.reqib[u]; return x == null ? "yoxdur" : x.xeta ? "oxunmadı" : String(x.deq); };
    L.push(`| ${r.title.replace(/\|/g, "/").slice(0, 70)} | ${baku(r.ilk)} | ${r.bizDeq} | ${HESABLAR.map(c).join(" | ")} | ${r.yer}/${r.cemi} |`);
  }
  if (!rows.length) L.push("| son 3 gündə qaynar hadisə videosu yoxdur | | | " + HESABLAR.map(() => "").join(" | ") + " | |");
  const ilk = rows.filter(r => r.yer === 1).length;
  L.push("", rows.length ? `Birinci: ${ilk}/${rows.length}. «yoxdur» — rəqib bu hadisənin Reels-ini 24 saatda verməyib (və ya son 50 mediasında deyil).` : "");
  return L.join("\n") + "\n";
}

async function medialar(env, f) {
  const G = `https://graph.facebook.com/${env.FB_GRAPH_VERSION || "v27.0"}/`, tok = env.FB_PAGE_TOKEN;
  const get = async (p, q) => { const u = new URL(G + p); for (const [k, v] of Object.entries(q)) u.searchParams.set(k, v); u.searchParams.set("access_token", tok);
    try { return await (await f(u, { signal: AbortSignal.timeout(20000) })).json(); } catch (e) { return { error: { message: e?.name || "şəbəkə" } }; } };
  let ig = /^\d{5,25}$/.test(String(env.IG_USER_ID || "")) ? env.IG_USER_ID : "";
  if (!ig && env.FB_PAGE_ID) ig = String((await get(encodeURIComponent(env.FB_PAGE_ID), { fields: "instagram_business_account" }))?.instagram_business_account?.id || "");
  const out = {};
  for (const u of HESABLAR) {
    if (!ig) { out[u] = { xeta: "Instagram hesabı tapılmadı" }; continue; }
    const j = await get(encodeURIComponent(ig), { fields: `business_discovery.username(${u}){media.limit(50){${SAHE}}}` });
    out[u] = j?.error ? { xeta: String(j.error.message || "").split(tok || "\0").join("***").slice(0, 160) } : j?.business_discovery?.media?.data || [];
  }
  return out;
}

async function main() {
  const env = process.env;
  let state = {};
  try { state = JSON.parse(fs.readFileSync(env.VIDEO_STATE || ".sosial-video/state.json", "utf8")) || {}; } catch {}
  const qv = state.qv || {};
  const m = Object.keys(qv).length && env.FB_PAGE_TOKEN ? await medialar(env, globalThis.fetch) : Object.fromEntries(HESABLAR.map(u => [u, { xeta: env.FB_PAGE_TOKEN ? "hadisə yoxdur" : "FB_PAGE_TOKEN yoxdur" }]));
  const rows = muqayise(qv, m), text = cedvel(rows);
  console.log(text);
  for (const r of rows) console.log(`qaynar-hesabat: ${r.title} — ilk ${baku(r.ilk)}, biz +${r.bizDeq} dəq, yerimiz ${r.yer}/${r.cemi}`);
  if (env.GITHUB_STEP_SUMMARY) fs.appendFileSync(env.GITHUB_STEP_SUMMARY, text);
  fs.writeFileSync("qaynar-hesabat.json", JSON.stringify({ at: new Date().toISOString(), rows }, null, 1));
}

module.exports = { HESABLAR, eyni, muqayise, cedvel };
if (require.main === module) main().catch(e => { console.error(`qaynar-hesabat: ${String(e?.message || e).slice(0, 300)}`); process.exitCode = 1; });
