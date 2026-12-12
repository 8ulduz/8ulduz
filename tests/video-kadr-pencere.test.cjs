"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"), path = require("node:path"), os = require("node:os");
const { execFileSync, spawnSync } = require("node:child_process");
const M = require("../.github/scripts/video-menbe.cjs");
const varMi = ["ffmpeg", "ffprobe"].every(c => spawnSync(c, ["-version"]).status === 0);
const ffmpeg = (args, input) => execFileSync("ffmpeg", ["-v", "error", ...args], { input, timeout: 60000 });

// Birinci klip qısa pəncərəyə qayıdışı, ikinci isə 180 saniyə həddinin aşılmasını tutur.
for (const [muddet, serhed] of [[150, 60], [240, 180]]) {
  test("FFmpeg ilə kadr yoxlaması — " + muddet + " saniyəlik klip, rəng " + serhed + " saniyədən sonra dəyişir", { skip: !varMi && "FFmpeg və FFprobe tələb olunur" }, t => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "video-kadr-"));
    const file = path.join(dir, "v.mp4");
    t.after(() => { fs.rmSync(file, { force: true }); fs.rmdirSync(dir); });
    const reng = (c, d) => ["-f", "lavfi", "-i", "color=c=" + c + ":s=320x568:r=5:d=" + d];
    ffmpeg([...reng("red", serhed), ...reng("blue", muddet - serhed),
      "-filter_complex", "[0:v][1:v]concat=n=2:v=1[v]", "-map", "[v]", "-c:v", "libx264", "-pix_fmt", "yuv420p", file]);
    const jpg = M.kadrlar(file);
    assert.equal(jpg.length, M.KADR_SAY);
    assert.ok(jpg.length >= 18);
    const colors = jpg.map(b => {
      const [r, , blue] = ffmpeg(["-i", "pipe:0", "-vf", "scale=1:1", "-frames:v", "1", "-f", "rawvideo", "-pix_fmt", "rgb24", "-"], b);
      return r > 150 && blue < 100 ? "red" : blue > 150 && r < 100 ? "blue" : "unknown";
    });
    const vaxt = M.kadrVaxtlari(muddet);
    assert.equal(vaxt.at(-1), Math.min(muddet, 180) - 0.3);
    assert.deepEqual(colors, vaxt.map(s => s < serhed ? "red" : "blue"));
    assert.equal(colors[0], "red");
    assert.equal(colors.at(-1), muddet === 150 ? "blue" : "red");
  });
}
