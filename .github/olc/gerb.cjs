// Birdəfəlik ölçü (birləşmir): Ms. Rachel — testin fixture-u: boz kadrlar (VO.VAXT) və 14-cü saniyənin kadrı; vaxtlı örtüyün aralıqları.
"use strict";
const fs = require("fs"), path = require("path"), zlib = require("zlib"), { spawnSync } = require("child_process");
const VO = require("../scripts/video-ortuk.cjs");
const OUT = path.resolve("olc-out"); fs.mkdirSync(OUT, { recursive: true });
(async () => {
  const f = path.join(OUT, "rachel.mp4");
  fs.writeFileSync(f, Buffer.from(await (await fetch(process.env.RACHEL)).arrayBuffer()));
  const b = VO.bozKadrlar(f, { dur: 80 });
  console.log("boz", b.frames.length, b.fw, b.frames[0].length / b.fw, b.fps);
  const n = Math.min(b.frames.length, 40 * b.fps);
  fs.writeFileSync(path.join(OUT, "rachel-boz.bin.gz"), zlib.gzipSync(Buffer.concat(b.frames.slice(0, n)), { level: 9 }));
  spawnSync("ffmpeg", ["-v", "error", "-y", "-ss", "14", "-i", f, "-frames:v", "1", "-q:v", "4", path.join(OUT, "rachel-14s.jpg")]);
  for (const q of [{ x0: 0.40, y0: 0.18, x1: 0.66, y1: 0.33 }, { x0: 0.36, y0: 0.14, x1: 0.70, y1: 0.37 }]) console.log("vaxt", JSON.stringify(q), JSON.stringify(VO.qutuVaxtlari(f, q, 14, { dur: 74.3 })));
  fs.rmSync(f);
})().catch(e => { console.error(e); process.exit(1); });
