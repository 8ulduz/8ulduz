// Birdəfəlik ölçü (birləşmir; koordinator, 2026-12-06 — C2: kanal klipində yad örtük seçimdə erkən; D: Azərbaycan payı mövzuya görə).
// Son 24 saatın sosial-video (main) işləri: yalnız lazım olan jurnal sətirləri (süzgəc). Heç nə paylaşmır.
"use strict";
const fs = require("fs"), path = require("path"), { execFile, spawnSync } = require("child_process");
const REPO = process.env.GITHUB_REPOSITORY, OUT = path.resolve("olc-out");
fs.mkdirSync(OUT, { recursive: true });
const api = p => JSON.parse(spawnSync("gh", ["api", p], { encoding: "utf8", maxBuffer: 1 << 28 }).stdout || "{}");
const logOf = id => new Promise(res => execFile("gh", ["run", "view", String(id), "-R", REPO, "--log"], { maxBuffer: 1 << 29 }, (e, out) => res(out || "")));
const SUZ = /kanal videosu:|yad örtük|örtük|montajdan əvvəl|video: düstur|seçildi|instagram: video (paylaşıldı|alınmadı)|facebook: video paylaşıldı|video: (bu dövrədə|seçim)|xəbər videosu:|X videosu: .*→|dünya videosu: .*→|hesab videosu: .*→|video: klip |istiqamət|qaynar hadisə|video: hazır|video: uyğun|Türkiyə haqqında|turkiye/i;
(async () => {
  const since = new Date(Date.now() - 26 * 3600e3).toISOString(), runs = [];
  for (let p = 1; p <= 10; p++) {
    const l = api(`/repos/${REPO}/actions/workflows/sosial-video.yml/runs?branch=main&per_page=100&page=${p}&created=>=${since}`).workflow_runs || [];
    runs.push(...l.map(r => ({ id: r.id, at: r.created_at, son: r.conclusion, ev: r.event })));
    if (l.length < 100) break;
  }
  const out = [];
  for (let i = 0; i < runs.length; i += 8) await Promise.all(runs.slice(i, i + 8).map(async r => {
    const t = await logOf(r.id);
    const setir = t.split("\n").filter(l => SUZ.test(l) && !/^\S+\t\S+\t\S+Z {2,}\S+: /.test(l) && !/^\S+\t\S+\t\S+Z\s+(#|\x1b|node |if |run:)/.test(l)).map(l => l.replace(/^[^\t]*\t/, "").slice(0, 700));
    if (!setir.length) return;
    out.push({ ...r, setir });
  }));
  fs.writeFileSync(path.join(OUT, "c2d.json"), JSON.stringify(out));
  console.log(`${runs.length} iş, ${out.length} sətirli iş`);
})().catch(e => { console.error(e); process.exitCode = 1; });
