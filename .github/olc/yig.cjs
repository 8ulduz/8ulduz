// Birdəfəlik ölçü (birləşmir; koordinator, 2026-12-03): Azərbaycan payı, dünya ≤1, şəbəkələr arası boşluq, saatda 3-dən az — səbəblər.
// Yığır: son 26 saatın sosial-video (main) işlərinin jurnalları, video vəziyyəti (state.json — keşdən), platformaların öz postları
// (paylasim-nezaret.cjs topla). Təhlil yerli aparılır. Heç nə paylaşmır, heç nə yazmır.
"use strict";
const fs = require("fs"), path = require("path"), { execFile, spawnSync } = require("child_process");
const REPO = process.env.GITHUB_REPOSITORY, OUT = path.resolve("olc-out"), LOG = path.join(OUT, "log");
fs.mkdirSync(LOG, { recursive: true });
const api = p => JSON.parse(spawnSync("gh", ["api", p], { encoding: "utf8", maxBuffer: 1 << 28 }).stdout || "{}");
const logOf = id => new Promise(res => execFile("gh", ["run", "view", String(id), "-R", REPO, "--log"], { maxBuffer: 1 << 29 }, (e, out) => res(out || "")));
(async () => {
  const since = new Date(Date.now() - 26 * 3600e3).toISOString(), runs = [];
  for (const wf of ["sosial-video.yml", "video-yeniden.yml", "tiktok.yml", "youtube.yml"]) {
    for (let p = 1; p <= 6; p++) {
      const l = api(`/repos/${REPO}/actions/workflows/${wf}/runs?per_page=100&page=${p}&created=>=${since}`).workflow_runs || [];
      runs.push(...l.filter(r => r.head_branch === "main").map(r => ({ wf, id: r.id, at: r.created_at, ev: r.event, son: r.conclusion })));
      if (l.length < 100) break;
    }
  }
  fs.writeFileSync(path.join(OUT, "isler.json"), JSON.stringify(runs, null, 1));
  for (let i = 0; i < runs.length; i += 8) await Promise.all(runs.slice(i, i + 8).map(async r => {
    const t = await logOf(r.id);
    // Yalnız vaxtlı mətn sətirləri, env və qrup sətirləri atılır (ölçü kiçik qalsın).
    const s = t.split("\n").map(l => l.replace(/^([^\t]*)\t([^\t]*)\t/, "$1\t$2\t")).filter(l => !/\t\d{4}-[^ ]+Z {2,}\S+: /.test(l) && !/##\[(end)?group\]/.test(l));
    fs.writeFileSync(path.join(LOG, `${r.wf.replace(".yml", "")}-${r.id}.txt`), s.join("\n"));
  }));
  console.log(`${runs.length} iş jurnalı yazıldı`);
})().catch(e => { console.error(e); process.exitCode = 1; });
