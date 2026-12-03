// Birdəfəlik ölçü (birləşmir; koordinator, 2026-12-03): tərcümə yazısı small → large-v3-turbo (VY.yaz). Gemini yoxdur.
// 1) Canlı sübut: Ms. Rachel mənbəsi, YAZI_SANIYE=120 (tam tərcümə) — [26] «Yes, Habibi» olmalıdır.
// 2) Əlavə vaxt: son tərcüməli 3 videonun (video-xeber artefaktı) small və turbo yazısının vaxtı.
"use strict";
const fs = require("fs"), path = require("path"), { spawnSync } = require("child_process");
const VY = require("../scripts/video-yazi.cjs");
const OUT = path.resolve("olc-out"); fs.mkdirSync(OUT, { recursive: true });
const L = [], log = s => { L.push(s); console.log(s); };
const env = { ...process.env, VIDEO_DINLE_QOVLUQ: path.join(process.env.HOME, ".cache/dil-asr") };
const olc = (ad, file, saniye) => {
  log(`## ${ad}`);
  const e = { ...env, YAZI_SANIYE: String(saniye) }, t0 = Date.now();
  const y = VY.yaz(file, { env: e, log });
  const s = (Date.now() - t0) / 1000;
  log(`cəmi ${s.toFixed(1)} s; model ${y?.model || "small"}; dil ${y?.dil} ${y?.dil_p}; hissə ${VY.seqmentler(y || {}, saniye).length}`);
  return y;
};
// 1) Rachel
spawnSync("curl", ["-sSL", "-o", "rachel.mp4", "https://video.twimg.com/amplify_video/2127456784017436672/vid/avc1/640x360/oTJG7KuZ4gNmQZQJ.mp4?tag=29"]);
const yr = olc("Ms. Rachel (mənbə, 120 s)", "rachel.mp4", 120);
const seg = VY.seqmentler(yr || {}, 120);
seg.forEach((h, i) => log(`[${i + 1}] ${h.b.toFixed(2)}–${h.s.toFixed(2)} ${h.m}`));
log(`[26] → «${seg[25]?.m || "yoxdur"}»`);
// 2) Son tərcüməli 3 video
for (const run of (process.env.RUNS || "").split(",").filter(Boolean)) {
  const dir = path.resolve(`art-${run}`);
  spawnSync("gh", ["run", "download", run, "-R", process.env.GITHUB_REPOSITORY, "-n", "video-xeber", "-D", dir]);
  const f = path.join(dir, "video.mp4");
  if (!fs.existsSync(f)) { log(`## iş ${run}: artefakt yoxdur`); continue; }
  let t = ""; try { t = JSON.parse(fs.readFileSync(path.join(dir, "xeber.json"), "utf8")).title; } catch {}
  olc(`iş ${run}: ${t}`, f, 60);
}
fs.writeFileSync(path.join(OUT, "turbo.md"), L.join("\n") + "\n");
