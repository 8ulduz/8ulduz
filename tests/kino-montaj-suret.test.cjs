// Kino montajı (sahib, 2026-12-08: kino işi 48029191723 — 138,9 s bütöv klip «ffmpeg: spawnSync ffmpeg ETIMEDOUT», 15 dəqiqəlik hədd).
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs"), path = require("path");
const V = require("../.github/scripts/video-xeber.cjs");

test("Montaj fonu bulanıqlaşdırmır və vaxt həddini qoruyur", () => {
  assert.equal(V.MONTAJ_TIMEOUT_MS, 1200000);
  const src = fs.readFileSync(path.join(__dirname, "..", ".github/scripts/video-xeber.cjs"), "utf8");
  assert.doesNotMatch(src, /FON_BULANIQ|scale=270:480,boxblur/);
  assert.ok(!/boxblur=30:3,eq=brightness/.test(src), "tam ölçülü boxblur=30:3 qalmayıb");
  assert.match(src, /timeout: (?:a\.tecili \? TECILI_MONTAJ_MS : )?MONTAJ_TIMEOUT_MS \}\)/);
  assert.equal(V.TECILI_MONTAJ_MS, 300000, "təcili montajın həddi 5 dəqiqə");
  assert.ok(/killSignal: "SIGKILL"/.test(src), "asılan ffmpeg SIGKILL ilə dayandırılır (iş 48234587899)");
});
