// Birdəfəlik ölçü (birləşmir; koordinator, 2026-12-06 — sahib: «Videolar biraz uzun olsa da tam verilsin ki, anlaşılsın»).
// Son 24 saatın sosial-video (main) işləri: yalnız lazım olan jurnal sətirləri (süzgəc) + addımların vaxtı. Heç nə paylaşmır.
"use strict";
const fs = require("fs"), path = require("path"), { execFile, spawnSync } = require("child_process");
const REPO = process.env.GITHUB_REPOSITORY, OUT = path.resolve("olc-out");
fs.mkdirSync(OUT, { recursive: true });
const api = p => JSON.parse(spawnSync("gh", ["api", p], { encoding: "utf8", maxBuffer: 1 << 28 }).stdout || "{}");
const logOf = id => new Promise(res => execFile("gh", ["run", "view", String(id), "-R", REPO, "--log"], { maxBuffer: 1 << 29 }, (e, out) => res(out || "")));
const SUZ = /video: klip |seçildi —|oxunuş|diktor|səs(in)? uzunluğu|danışığın yazısı|sərhəd|serhed|tam klip|bütöv|video: hazır|duration|uzunluq|kəsil|qısald|instagram: video (paylaşıldı|alınmadı)|facebook: video|youtube: |tiktok: |hissə tərcüməyə|xarici danışıq|ssenari|video\.json|Video hazırla|montaj/i;
(async () => {
  const since = new Date(Date.now() - 24 * 3600e3).toISOString(), runs = [];
  for (let p = 1; p <= 6; p++) {
    const l = api(`/repos/${REPO}/actions/workflows/sosial-video.yml/runs?branch=main&per_page=100&page=${p}&created=>=${since}`).workflow_runs || [];
    runs.push(...l.map(r => ({ id: r.id, at: r.created_at, son: r.conclusion })));
    if (l.length < 100) break;
  }
  const out = [];
  for (let i = 0; i < runs.length; i += 8) await Promise.all(runs.slice(i, i + 8).map(async r => {
    const t = await logOf(r.id);
    const setir = t.split("\n").filter(l => SUZ.test(l) && !/^\S+\t\S+\t\S+Z {2,}\S+: /.test(l)).map(l => l.replace(/^[^\t]*\t/, "").slice(0, 600));
    if (!setir.some(l => /video: klip |paylaşıldı|seçildi/.test(l))) return;
    const jobs = api(`/repos/${REPO}/actions/runs/${r.id}/jobs?per_page=30`).jobs || [];
    const addim = [];
    for (const j of jobs) for (const s of j.steps || []) if (s.started_at && s.completed_at && /Video hazırla|Montaj|Paylaş|Xəbər seç|yoxla|örtük|Real/i.test(s.name)) addim.push({ ad: s.name, s: Math.round((Date.parse(s.completed_at) - Date.parse(s.started_at)) / 1000), n: s.conclusion });
    out.push({ ...r, addim, setir });
  }));
  fs.writeFileSync(path.join(OUT, "uzun.json"), JSON.stringify(out));
  console.log(`${runs.length} iş, ${out.length} video işi`);
})().catch(e => { console.error(e); process.exitCode = 1; });
