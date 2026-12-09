// Kino montajı (sahib, 2026-12-08: kino işi 48029191723 — 138,9 s bütöv klip «ffmpeg: spawnSync ffmpeg ETIMEDOUT», 15 dəqiqəlik hədd).
// Bulanıq fon 1/4 ölçüdə bulanır (görünüş eyni, ~4 dəfə sürətli); montaj ffmpeg-inin həddi 30 dəqiqə. Klip kəsilmir.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs"), path = require("path");
const V = require("../.github/scripts/video-xeber.cjs");

test("kino montaj: the blurred background is blurred at quarter size and scaled back; the montage ffmpeg timeout is 20 minutes", () => {
  assert.equal(V.FON_BULANIQ, "scale=270:480,boxblur=8:2,scale=1080:1920:flags=bicubic");
  assert.equal(V.MONTAJ_TIMEOUT_MS, 1200000);
  const src = fs.readFileSync(path.join(__dirname, "..", ".github/scripts/video-xeber.cjs"), "utf8");
  assert.ok(src.includes("${FON_BULANIQ},eq=brightness=-0.08"), "tam en fonu yeni bulanıqla");
  assert.ok(!/boxblur=30:3,eq=brightness/.test(src), "tam ölçülü boxblur=30:3 qalmayıb");
  assert.match(src, /timeout: (?:a\.tecili \? TECILI_MONTAJ_MS : )?MONTAJ_TIMEOUT_MS \}\)/);
  assert.equal(V.TECILI_MONTAJ_MS, 300000, "təcili montajın həddi 5 dəqiqə");
  assert.ok(/killSignal: "SIGKILL"/.test(src), "asılan ffmpeg SIGKILL ilə dayandırılır (iş 48234587899)");
});
