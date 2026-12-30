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

function nitqPcm(saniye, dolu) {
  const pcm = Buffer.alloc(saniye * 16000);
  for (let s = 0; s < saniye; s++) if (dolu(s)) {
    for (let i = 0; i < 8000; i++) pcm.writeInt16LE(i % 320 < 160 ? 2500 : 200, (s * 8000 + i) * 2);
  }
  return pcm;
}
function sabitPcm(pcm, bas, son, deyer) {
  for (let s = bas; s < son; s++) for (let i = 0; i < 8000; i++) pcm.writeInt16LE(deyer, (s * 8000 + i) * 2);
}
function kesSinaq(pcm, duration) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "8u-kes-"));
  const file = path.join(dir, "in.mp4");
  fs.writeFileSync(file, "mənbə");
  const cagri = [];
  const kes = MD.xeberKes(file, duration, 59, (cmd, args) => {
    cagri.push(args);
    if (args.includes("s16le")) return { status: 0, stdout: pcm };
    fs.writeFileSync(file + ".kes.mp4", "kəsik");
    return { status: 0 };
  });
  const netice = { kes, cagri, file, dir };
  return netice;
}

test("uzun xəbər kəsimi 59 saniyə həddini və danışıq pəncərəsini işlədir", () => {
  const pcm = nitqPcm(70, s => s >= 11);
  const { kes, cagri, file, dir } = kesSinaq(pcm, 70);
  assert.equal(kes.ok, true);
  assert.equal(kes.bas, 11);
  assert.ok(cagri[1].includes("-t") && cagri[1][cagri[1].indexOf("-t") + 1] === "59");
  assert.equal(fs.readFileSync(file, "utf8"), "kəsik");
  fs.rmSync(dir, { recursive: true, force: true });
});

test("sabit uca səs danışıqdan üstün tutulmur, girişdəki xəbər qalır", () => {
  const gurultu = nitqPcm(80, s => s >= 21);
  sabitPcm(gurultu, 0, 21, 12000);
  const a = kesSinaq(gurultu, 80);
  assert.equal(a.kes.bas, 21);
  fs.rmSync(a.dir, { recursive: true, force: true });
  const giris = nitqPcm(80, () => true);
  sabitPcm(giris, 60, 80, 16000);
  const b = kesSinaq(giris, 80);
  assert.equal(b.kes.bas, 0);
  fs.rmSync(b.dir, { recursive: true, force: true });
});

test("uzun xəbər ağır montajdan əvvəl 59 saniyəyə kəsilir", { skip: require("node:child_process").spawnSync("ffmpeg", ["-version"]).status !== 0 }, () => {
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
