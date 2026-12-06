// Video işlərinin uğursuzluqları: qapı rəddi və ya real xəta (2026-12-03 auditi, docs/proses-xeritesi.md boşluq 10; koordinator: iş axınının
// semantikasına toxunma — təsnifat hesabat tərəfində).
//
// Niyə: 7 gündə 54 qırmızı video işinin 43-ü qapının rəddi idi (yad örtük, oxunuş, tərcümə pəncərəsi) — qapı düzgün işləyib, video getməyib.
// Real xətalar (Instagram ProcessingFailed, Facebook 403, ffmpeg quraşdırılmadı) bunların arasında görünmürdü. İş axını olduğu kimi qalır
// (qapı addımı düşür — «Paylaş» işləmir; continue-on-error rədd olunmuş videonu paylaşdırardı). Bu skript qırmızı işin HANSI ADDIMDA
// düşdüyünə baxır:
//   qapı  — QAPI addımları: video tələbə uyğun deyil, qapı düzgün bağlanıb; nasazlıq sayılmır;
//   xəta  — qalan addımlar (paylaşım: Graph 4xx/5xx, ProcessingFailed, token; quraşdırma; seçim; TikTok/YouTube yükləməsi): real nasazlıq.
// Son PENCERE_DEQ (60) dəqiqədə XETA_HEDD (2) və ya çox real xəta — «[sağlamlıq] Video işlərində xəta» issue-su (saglamliq.cjs: işlərin
// keçidləri və addımları ilə), real xəta qalmayanda özü bağlanır. Eyni qapı ardıcıl QAPI_ARDICIL (6) dəfə düşürsə (qapı özü sınıb ola bilər —
// məs. tərcümə pəncərəsinin hesabı) o da bildirilir. paylasim-nezaret.yml hər yoxlamada (15 dəqiqə) işlədir. VIDEO_XETA=0 — söndür.
"use strict";
const SQ = require("./saglamliq.cjs");

// «Video hazırla» qapı deyil (koordinator, 2026-12-06): montajın qəsdən rəddi «Montaj qapısı (bağlı qapı)» addımındadır (video-xeber.cjs
// qapiXeta, kod 3), «Video hazırla»nın düşməsi həmişə həqiqi xətadır (ffmpeg, çöküş) — əvvəl qapı sayılıb gizlənirdi.
const QAPI = new Set(["Videonu yoxla", "Real kadr (bağlı qapı)", "Yad örtük (bağlı qapı)", "Montaj qapısı (bağlı qapı)", "Kanal: kadrları yoxla"]);
const PENCERE_DEQ = 60, XETA_HEDD = 2, QAPI_ARDICIL = 6;
const num = (v, d) => (Number.isFinite(Number(v)) && String(v ?? "").trim() !== "" ? Number(v) : d);

// Bir işin işləri (jobs) → { nov: "qapi" | "xeta" | "bilinmir", addim, is }. Düşən ilk addım hökm verir.
function tesnif(jobs) {
  for (const j of jobs || []) {
    if (j?.conclusion !== "failure") continue;
    const s = (j.steps || []).find(x => x?.conclusion === "failure");
    if (!s) return { nov: "bilinmir", addim: "", is: j.name || "" };
    return { nov: QAPI.has(s.name) ? "qapi" : "xeta", addim: s.name, is: j.name || "" };
  }
  return { nov: "bilinmir", addim: "", is: "" };
}

async function gh(env, f, yol) {
  const r = await f(`${env.GITHUB_API_URL || "https://api.github.com"}/repos/${env.GITHUB_REPOSITORY || "8ulduz/8ulduz"}${yol}`, {
    headers: { accept: "application/vnd.github+json", "user-agent": "8ulduz-video-xeta", authorization: `Bearer ${env.GH_TOKEN || env.GITHUB_TOKEN}` }, signal: AbortSignal.timeout(20000) });
  if (!r.ok) throw new Error(`GitHub ${r.status}`);
  return r.json();
}

// Son pəncərənin uğursuz video işləri (PR-sız, main) → təsnifat. Sorğu: siyahı 1 + uğursuz iş başına 1.
async function topla({ env = process.env, f = globalThis.fetch, now = Date.now() } = {}) {
  const pencere = num(env.VIDEO_XETA_DEQ, PENCERE_DEQ) * 60e3;
  const runs = ((await gh(env, f, "/actions/workflows/sosial-video.yml/runs?branch=main&status=completed&per_page=50"))?.workflow_runs || [])
    .filter(r => r.event !== "pull_request" && r.conclusion === "failure" && now - Date.parse(r.updated_at) <= pencere);
  const out = [];
  for (const r of runs) {
    try { out.push({ run: r.id, link: r.html_url, t: r.updated_at, ...tesnif((await gh(env, f, `/actions/runs/${r.id}/jobs?per_page=30`))?.jobs) }); }
    catch { out.push({ run: r.id, link: r.html_url, t: r.updated_at, nov: "bilinmir", addim: "", is: "" }); }
  }
  return out;
}

// Təsnifatdan hökm: problem mətni və ya "" (testlənir).
function hokm(list, { xetaHedd = XETA_HEDD, qapiArdicil = QAPI_ARDICIL, pencereDeq = PENCERE_DEQ } = {}) {
  const xeta = list.filter(x => x.nov !== "qapi"), qapi = list.filter(x => x.nov === "qapi");
  const setir = x => `- ${String(x.t).slice(11, 16)} UTC — ${x.is ? `${x.is}: ` : ""}${x.addim || "addım bilinmir"} — ${x.link}`;
  const say = {};
  for (const x of qapi) say[x.addim] = (say[x.addim] || 0) + 1;
  const ardicil = Object.entries(say).filter(([, n]) => n >= qapiArdicil);
  const hisse = [];
  if (xeta.length >= xetaHedd) hisse.push(`Son ${pencereDeq} dəqiqədə ${xeta.length} video işi real xəta ilə düşüb (qapı rəddi sayılmır):`, ...xeta.map(setir));
  if (ardicil.length) hisse.push("", `Eyni qapı ${pencereDeq} dəqiqədə ${qapiArdicil} və ya çox dəfə rədd edib — qapının özü yoxlanmalıdır: ${ardicil.map(([a, n]) => `${a} (${n})`).join(", ")}.`);
  return { problem: hisse.length ? `${hisse.join("\n")}\n\nQapı rəddi (video tələbə uyğun deyil — nasazlıq deyil): ${qapi.length}. Bu issue real xəta qalmayanda özü bağlanır.` : "",
    xeta: xeta.length, qapi: qapi.length };
}

async function yoxla({ env = process.env, f = globalThis.fetch, now = Date.now(), log = console.log } = {}) {
  if (env.VIDEO_XETA === "0") { log("video xətaları: söndürülüb"); return null; }
  const list = await topla({ env, f, now });
  const h = hokm(list, { pencereDeq: num(env.VIDEO_XETA_DEQ, PENCERE_DEQ) });
  log(`video xətaları: son ${num(env.VIDEO_XETA_DEQ, PENCERE_DEQ)} dəqiqədə qırmızı iş ${list.length} — qapı rəddi ${h.qapi}, real xəta ${h.xeta}`);
  for (const x of list) log(`  ${x.nov === "qapi" ? "qapı" : "XƏTA"}: ${x.run} ${x.is} — ${x.addim || "?"}`);
  if (h.problem) log(`::warning::video xətaları: ${h.problem.split("\n")[0]}`);
  const issue = await SQ.bildir(env, { ad: "Video işlərində xəta", problem: h.problem, berpa: "Bərpa olundu: son saatda real xəta yoxdur." }, f)
    .catch(e => { log(`::warning::video xətaları: issue — ${e.message}`); return null; });
  return { list, ...h, issue: issue?.hal || "" };
}

module.exports = { QAPI, tesnif, topla, hokm, yoxla, PENCERE_DEQ, XETA_HEDD, QAPI_ARDICIL };
if (require.main === module) yoxla().catch(e => console.log(`::warning::video xətaları: ${String(e?.message || e).slice(0, 200)}`));
