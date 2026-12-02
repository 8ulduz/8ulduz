// Birdəfəlik ölçü (birləşmir): Ms. Rachel mənbəsinin kadr vərəqi — «HASAN MINHAJ» yazısı harada, nə vaxt (Gemini-siz).
"use strict";
const fs = require("fs"), path = require("path"), { spawnSync } = require("child_process");
const OUT = path.resolve("olc-out"); fs.mkdirSync(OUT, { recursive: true });
(async () => {
  const f = path.join(OUT, "rachel.mp4");
  fs.writeFileSync(f, Buffer.from(await (await fetch(process.env.RACHEL)).arrayBuffer()));
  console.log(spawnSync("ffprobe", ["-v", "error", "-show_entries", "stream=width,height:format=duration", "-of", "csv=p=0", f], { encoding: "utf8" }).stdout);
  for (const [ad, a, b] of [["0-35", 0, 35], ["35-74", 35, 74]]) {
    const r = spawnSync("ffmpeg", ["-v", "error", "-y", "-ss", String(a), "-t", String(b - a), "-i", f, "-vf",
      "fps=1,scale=320:-2,drawtext=fontfile=/usr/share/fonts/truetype/roboto/unhinted/RobotoTTF/Roboto-Bold.ttf:text='%{pts\:hms\:" + a + "}':x=4:y=4:fontsize=18:fontcolor=yellow:box=1:boxcolor=black@0.6,tile=5x7", "-frames:v", "1", path.join(OUT, `rachel-${ad}.jpg`)], { encoding: "utf8" });
    console.log(ad, r.status, r.stderr.slice(0, 300));
  }
  fs.rmSync(f);
})().catch(e => { console.error(e); process.exit(1); });
