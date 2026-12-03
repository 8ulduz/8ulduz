// PR yoxlamaları canlı Gemini açarı almır (koordinator, 2026-12-03: PR ortaq kvotadan yeməsin). sosial-video.yml artıq belədir; dil-hesabat.yml-in
// «Ölç» addımı PR-da açarı alırdı (standart dəst yalnız Whisper-dir — Gemini çağırılmırdı, amma matrisə gemini-* düşsə kvota gedərdi).
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"), path = require("node:path");
const read = f => fs.readFileSync(path.join(__dirname, "..", f), "utf8");

test("dil-hesabat: the measurement step gets no live Gemini key in a pull request; the default set is Whisper only", () => {
  const wf = read(".github/workflows/dil-hesabat.yml");
  const olc = wf.slice(wf.indexOf("      - name: Ölç\n"), wf.indexOf("\n      - ", wf.indexOf("      - name: Ölç\n") + 5));
  assert.match(olc, /GEMINI_API_KEY: \$\{\{ github\.event_name != 'pull_request' && secrets\.GEMINI_API_KEY \|\| '' \}\}/);
  const standart = JSON.parse(wf.match(/fromJSON\(inputs\.modeller \|\| '(\[[^']*\])'\)/)[1]);
  assert.ok(standart.length && standart.every(m => !/^gemini/.test(m)), "PR-da ölçülən standart dəstdə Gemini modeli yoxdur");
  for (const l of wf.split("\n").filter(l => /GEMINI_API_KEY: \$\{\{/.test(l))) assert.match(l, /github\.event_name != 'pull_request'/, l.trim());
});
