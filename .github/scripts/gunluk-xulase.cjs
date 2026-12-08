// Gündəlik xülasə (sahib, 2026-12-07: «qəsdən rədd xəta kimi görünməsin; gündə bir dəfə Telegram-da xülasə»). İş axını:
// .github/workflows/gunluk-xulase.yml (gündə bir, 22:05 Bakı). YALNIZ OXUYUR: GitHub API-dən son 24 saatın video işlərini sayır —
// paylaşılan, qapıda ötürülən (səbəbi ilə — «Montaj qapısı» addımının ::notice::-i) və xəta ilə bitən (düşən addımla) — və mətni sahibin
// Telegram söhbətinə (SAHIB_TELEGRAM, TELEGRAM_BOT_TOKEN) yazır — yalnız GUNLUK_XULASE=1 olanda (standart söndürülü). GONDER=1 olmasa (əl ilə sınaq) yalnız jurnala və işin xülasəsinə yazır.
"use strict";
const fs = require("fs");

const IS_AXINLARI = [["sosial-video.yml", "Video"], ["video-yeniden.yml", "Təkrar paylaşım"], ["youtube.yml", "YouTube"], ["tiktok.yml", "TikTok"]];
const GUN_S = 86400;

function api(env, f = globalThis.fetch) {
  const repo = env.GITHUB_REPOSITORY, base = `${env.GITHUB_API_URL || "https://api.github.com"}/repos/${repo}`;
  return async p => {
    const r = await f(`${base}${p}`, { headers: { authorization: `Bearer ${env.GITHUB_TOKEN}`, accept: "application/vnd.github+json" }, signal: AbortSignal.timeout(20000) });
    if (!r.ok) throw new Error(`GitHub API ${r.status}: ${p}`);
    return r.json();
  };
}

// Bir işin (job) nəticəsi: paylasildi | oturuldu (qapı) | xeta | bos (namizəd yox / vaxtı deyil).
function isNeticesi(job) {
  const st = Object.fromEntries((job.steps || []).map(s => [s.name, s.conclusion]));
  const qapi = Object.entries(st).find(([n, c]) => /^Montaj qapısı/.test(n) && (c === "success" || c === "failure"));
  if (st["Paylaş"] === "success") return { n: "paylasildi" };
  if (qapi) return { n: "oturuldu" };
  if (job.conclusion === "failure") return { n: "xeta", addim: (job.steps || []).find(s => s.conclusion === "failure")?.name || "?" };
  return { n: "bos" };
}

async function topla(env, { f = globalThis.fetch, now = Date.now() } = {}) {
  const get = api(env, f), since = new Date(now - GUN_S * 1000).toISOString();
  const out = {};
  for (const [wf, ad] of IS_AXINLARI) {
    const r = { ad, paylasildi: 0, oturuldu: [], xeta: [], bos: 0, cem: 0 };
    let runs = [];
    try { runs = (await get(`/actions/workflows/${wf}/runs?branch=main&per_page=100&created=%3E%3D${since}`)).workflow_runs || []; }
    catch (e) { r.oxunmadi = String(e?.message || e).slice(0, 120); out[wf] = r; continue; }
    runs = runs.filter(x => x.event !== "pull_request" && x.status === "completed");
    for (const run of runs) {
      r.cem++;
      if (wf !== "sosial-video.yml") { if (run.conclusion === "failure") r.xeta.push({ run: run.id, addim: "" }); else r.paylasildi++; continue; }
      let jobs = [];
      try { jobs = (await get(`/actions/runs/${run.id}/jobs?per_page=50`)).jobs || []; } catch { continue; }
      for (const j of jobs.filter(j => /^video/.test(j.name))) {
        const n = isNeticesi(j);
        if (n.n === "paylasildi") r.paylasildi++;
        else if (n.n === "bos") r.bos++;
        else if (n.n === "xeta") r.xeta.push({ run: run.id, addim: n.addim });
        else {
          let sebeb = "";
          try { sebeb = ((await get(`/check-runs/${j.id}/annotations`)) || []).map(a => String(a.message || "")).find(m => /Montaj qapısı/.test(m)) || ""; } catch {}
          r.oturuldu.push({ run: run.id, sebeb: sebeb.replace(/^.*?Montaj qapısı: video hazırlanmadı — /, "").slice(0, 140) });
        }
      }
    }
    out[wf] = r;
  }
  return out;
}

const qisaSebeb = s => String(s || "səbəb jurnalda").replace(/\s+/g, " ").replace(/ — video hazırlanmır$/, "").slice(0, 90);
function metn(t, now = Date.now()) {
  const gun = new Date(now + 4 * 3600e3).toISOString().slice(0, 10);
  const L = [`8ULDUZ video — gündəlik xülasə (${gun}, son 24 saat)`];
  const v = t["sosial-video.yml"];
  if (v) {
    if (v.oxunmadi) L.push(`Video: oxunmadı (${v.oxunmadi})`);
    else {
      L.push(`Video: ${v.paylasildi} paylaşıldı, ${v.oturuldu.length} qapıda ötürüldü, ${v.xeta.length} xəta (${v.cem} dövrə)`);
      const say = {};
      for (const o of v.oturuldu) { const k = qisaSebeb(o.sebeb); say[k] = (say[k] || 0) + 1; }
      for (const [k, n] of Object.entries(say).sort((a, b) => b[1] - a[1]).slice(0, 5)) L.push(`  • ötürüldü ×${n}: ${k}`);
      const xs = {};
      for (const x of v.xeta) xs[x.addim] = (xs[x.addim] || 0) + 1;
      for (const [k, n] of Object.entries(xs).sort((a, b) => b[1] - a[1]).slice(0, 5)) L.push(`  • xəta ×${n}: ${k}`);
    }
  }
  for (const [wf, ad] of IS_AXINLARI.slice(1)) {
    const r = t[wf];
    if (!r) continue;
    L.push(r.oxunmadi ? `${ad}: oxunmadı` : `${ad}: ${r.cem} iş, ${r.xeta.length} xəta`);
  }
  const xetaCem = Object.values(t).reduce((n, r) => n + (r.xeta?.length || 0), 0);
  L.push(xetaCem ? `Xətalar: https://github.com/${process.env.GITHUB_REPOSITORY || "8ulduz/8ulduz"}/actions?query=is%3Afailure` : "Xəta yoxdur.");
  return L.join("\n");
}

async function gonder(env, text, f = globalThis.fetch) {
  if (!env.SAHIB_TELEGRAM || !env.TELEGRAM_BOT_TOKEN) { console.log("gunluk-xulase: SAHIB_TELEGRAM və ya TELEGRAM_BOT_TOKEN yoxdur — göndərilmir"); return false; }
  try {
    const r = await f(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/sendMessage`, { method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ chat_id: env.SAHIB_TELEGRAM, text: text.slice(0, 4000), link_preview_options: { is_disabled: true } }), signal: AbortSignal.timeout(15000) });
    return r.ok;
  } catch { return false; }
}

async function main(env = process.env) {
  const t = await topla(env), m = metn(t);
  console.log(m);
  if (env.GITHUB_STEP_SUMMARY) fs.appendFileSync(env.GITHUB_STEP_SUMMARY, "```\n" + m + "\n```\n");
  // Telegram mesajı standart söndürülüdür (sahibin təsdiqinə qədər): yalnız vars.GUNLUK_XULASE=1 olanda göndərilir.
  if (env.GUNLUK_XULASE !== "1") console.log("gunluk-xulase: Telegram mesajı söndürülüdür (GUNLUK_XULASE=1 açır) — yalnız jurnal");
  else if (env.GONDER === "1") console.log(`gunluk-xulase: Telegram — ${(await gonder(env, m)) ? "göndərildi" : "göndərilmədi"}`);
  else console.log("gunluk-xulase: sınaq — Telegram-a göndərilmir (GONDER=1 deyil)");
}

if (require.main === module) main().catch(e => { console.log(`::warning::gunluk-xulase: ${String(e?.message || e).slice(0, 200)}`); });
module.exports = { IS_AXINLARI, isNeticesi, topla, metn, gonder, main };
