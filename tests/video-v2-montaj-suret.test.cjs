"use strict";
const test = require("node:test"), assert = require("node:assert/strict");
const fs = require("node:fs"), path = require("node:path"), os = require("node:os");
const MD = require("../.github/scripts/v2/media.cjs");

test("montaj kodlaması maşının sap sayını işlədir, təzə xəbər superfast yığılır", () => {
  assert.equal(MD.sap(), Math.max(2, Math.min(4, os.cpus().length || 2)));
  const args = MD.renderArgs({ file: "in.mp4", out: "out.mp4", width: 1080, height: 1920, duration: 20 });
  assert.equal(args[args.indexOf("-threads:v") + 1], String(MD.sap()));
  const src = fs.readFileSync(path.join(__dirname, "../.github/scripts/v2/media.cjs"), "utf8");
  assert.match(src, /o\.teze \|\|/);
  assert.match(src, /"-crf", "28"/);
  const berpa = fs.readFileSync(path.join(__dirname, "../.github/scripts/video-berpa.py"), "utf8");
  assert.match(berpa, /os\.cpu_count\(\)/);
  assert.doesNotMatch(berpa, /-threads','1'/);
});

test("uzun xəbər kadr və nitqdən əvvəl kəsilir", () => {
  const src = fs.readFileSync(path.join(__dirname, "../.github/scripts/v2/boru.cjs"), "utf8");
  const kes = src.indexOf("MD.xeberKes");
  const kadr = src.indexOf("opts.kadrlar || MD.kadrlar");
  const nitq = src.indexOf("A.yazAsync");
  assert.ok(kes > 0 && kes < kadr && kes < nitq);
});

test("uzun xəbər ağır montajdan əvvəl 59 saniyəyə kəsilir", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "8u-kes-"));
  const file = path.join(dir, "in.mp4");
  const r = require("node:child_process").spawnSync("ffmpeg", ["-nostdin", "-v", "error", "-y",
    "-f", "lavfi", "-i", "testsrc2=size=320x240:rate=10:duration=70",
    "-f", "lavfi", "-i", "sine=frequency=440:duration=70", "-c:v", "libx264", "-preset", "ultrafast", "-c:a", "aac", file], { timeout: 30000 });
  assert.equal(r.status, 0);
  const kes = MD.xeberKes(file, 70, 59);
  assert.equal(kes.ok, true);
  const info = MD.probe(file);
  assert.ok(info.duration <= 59.5, String(info.duration));
  fs.rmSync(dir, { recursive: true, force: true });
});

test("nitq yazısı ayrıca prosesdə eyni nəticəni qaytarır", async () => {
  const A = require("../.github/scripts/v2/altyazi.cjs");
  const y = await A.yazAsync("yoxdur.mp4", { env: { VIDEO_YAZI: "0" } });
  assert.deepEqual(y, { audio: false, soz: 0, dil: "", metn: "", hisseler: [] });
});

test("Facebook və Instagram eyni hazır faylı paralel göndərir", () => {
  const src = fs.readFileSync(path.join(__dirname, "../.github/scripts/v2/paylas.cjs"), "utf8");
  assert.match(src, /Promise\.all\(nets\.map/);
  assert.match(src, /\["meta", fbIg/);
});
