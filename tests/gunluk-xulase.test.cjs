// Gündəlik xülasə (gunluk-xulase.cjs) və qəsdən rəddin «ötürüldü» olması (sosial-video.yml «Montaj qapısı»).
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs"), path = require("path");
const G = require("../.github/scripts/gunluk-xulase.cjs");

test("xülasə: a job is published, skipped at the gate, failed (with its step) or empty", () => {
  assert.equal(G.isNeticesi({ steps: [{ name: "Paylaş", conclusion: "success" }] }).n, "paylasildi");
  assert.equal(G.isNeticesi({ conclusion: "success", steps: [{ name: "Montaj qapısı (bağlı qapı)", conclusion: "success" }, { name: "Paylaş", conclusion: "skipped" }] }).n, "oturuldu");
  assert.deepEqual(G.isNeticesi({ conclusion: "failure", steps: [{ name: "Montaj qapısı (bağlı qapı)", conclusion: "skipped" }, { name: "Yad örtük (bağlı qapı)", conclusion: "failure" }] }), { n: "xeta", addim: "Yad örtük (bağlı qapı)" });
  assert.equal(G.isNeticesi({ conclusion: "success", steps: [{ name: "Montaj qapısı (bağlı qapı)", conclusion: "skipped" }] }).n, "bos");
});

test("xülasə: collects from the GitHub API and writes an Azerbaijani summary with grouped reasons", async () => {
  const now = Date.parse("2026-12-07T18:05:00Z");
  const f = async url => {
    const j = x => ({ ok: true, json: async () => x });
    if (/workflows\/sosial-video\.yml\/runs/.test(url)) return j({ workflow_runs: [{ id: 1, event: "schedule", status: "completed", conclusion: "success" }, { id: 2, event: "schedule", status: "completed", conclusion: "success" }, { id: 3, event: "schedule", status: "completed", conclusion: "failure" }, { id: 4, event: "pull_request", status: "completed", conclusion: "failure" }] });
    if (/workflows\/.*\/runs/.test(url)) return j({ workflow_runs: [{ id: 9, event: "schedule", status: "completed", conclusion: "failure" }] });
    if (/runs\/1\/jobs/.test(url)) return j({ jobs: [{ id: 11, name: "video (avto)", conclusion: "success", steps: [{ name: "Paylaş", conclusion: "success" }] }] });
    if (/runs\/2\/jobs/.test(url)) return j({ jobs: [{ id: 12, name: "video (avto)", conclusion: "success", steps: [{ name: "Montaj qapısı (bağlı qapı)", conclusion: "success" }] }] });
    if (/runs\/3\/jobs/.test(url)) return j({ jobs: [{ id: 13, name: "video (avto)", conclusion: "failure", steps: [{ name: "Paylaş", conclusion: "failure" }] }] });
    if (/check-runs\/12\/annotations/.test(url)) return j([{ message: "Montaj qapısı: video hazırlanmadı — klip 200.0 s — 3 dəqiqədən uzundur" }]);
    return { ok: false, status: 404, json: async () => ({}) };
  };
  const t = await G.topla({ GITHUB_REPOSITORY: "o/r", GITHUB_TOKEN: "t" }, { f, now });
  const v = t["sosial-video.yml"];
  assert.equal(v.paylasildi, 1); assert.equal(v.oturuldu.length, 1); assert.equal(v.xeta.length, 1); assert.equal(v.cem, 3, "PR sayılmır");
  const m = G.metn(t, now);
  assert.match(m, /Video: 1 paylaşıldı, 1 qapıda ötürüldü, 1 xəta \(3 dövrə\)/);
  assert.match(m, /ötürüldü ×1: klip 200\.0 s — 3 dəqiqədən uzundur/);
  assert.match(m, /xəta ×1: Paylaş/);
  assert.match(m, /YouTube: 1 iş, 1 xəta/);
});

test("xülasə: the Telegram message is off by default (GUNLUK_XULASE=1 turns it on); nothing is sent without it", async () => {
  const src = fs.readFileSync(path.join(__dirname, "..", ".github", "scripts", "gunluk-xulase.cjs"), "utf8");
  assert.match(src, /if \(env\.GUNLUK_XULASE !== "1"\)/);
  const wf = fs.readFileSync(path.join(__dirname, "..", ".github", "workflows", "gunluk-xulase.yml"), "utf8");
  assert.match(wf, /GUNLUK_XULASE: \$\{\{ vars\.GUNLUK_XULASE \}\}/);
  assert.match(wf, /actions: read/);
  assert.doesNotMatch(wf, /contents: write/);
});

test("ötürüldü: a deliberate montage rejection is a notice (not red) on live runs, still red on PRs; later checks skip, the candidate is saved", () => {
  const wf = fs.readFileSync(path.join(__dirname, "..", ".github", "workflows", "sosial-video.yml"), "utf8");
  const i = wf.indexOf("- name: Montaj qapısı (bağlı qapı)"), blok = wf.slice(i, wf.indexOf("- name:", i + 10));
  assert.match(blok, /::notice title=Ötürüldü::Montaj qapısı/);
  assert.match(blok, /if \[ "\$EVENT" = "pull_request" \]; then echo "::error::Montaj qapısı.*exit 1; fi/);
  assert.match(blok, /echo "atla=1" >> "\$GITHUB_OUTPUT"/);
  assert.match(wf, /id: yoxla\n\s+if: steps\.sec\.outputs\.hazir == '1' && steps\.montajqapi\.outputs\.atla != '1'/);
  assert.match(wf, /\$\{\{ \(failure\(\) \|\| steps\.montajqapi\.outputs\.atla == '1'\) && steps\.sec\.outputs\.hazir == '1'/);
});
