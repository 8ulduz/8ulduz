// Sahibin elementinin «seçilib — paylaşılır» işarəsi (sq.p): iş paylaşmadan bitəndə silinir, 100 dəqiqə gözlənmir
// (sahib, 2026-12-08: bpthaber 2129610709592142131 — iş 48062166193 seçdi, son qapıda saxlandı, p qaldı).
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const SV = require("../.github/scripts/sosial-video.cjs");

const NOW = Date.parse("2026-12-08T13:50:00Z"), SEC = Math.floor(NOW / 1000);
const BP = "2129610709592142131";
function qovluq(xeber, video) {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "sahib-p-"));
  if (xeber) fs.writeFileSync(path.join(d, "xeber.json"), JSON.stringify(xeber));
  if (video) fs.writeFileSync(path.join(d, "video.json"), JSON.stringify(video));
  return d;
}

test("iş bitəndə: seçdiyi sahib elementi paylaşılmayıbsa p silinir", () => {
  const d = qovluq({ id: "x1", sahibId: BP });
  const state = { sq: { [BP]: { p: SEC - 600, t: SEC - 600, run: "111" } } };
  assert.equal(SV.sahibIsBitdi(d, state, { env: { GITHUB_RUN_ID: "111" }, log: () => {} }), true);
  assert.equal(state.sq[BP].p, 0);
});

test("iş bitəndə: paylaşılıbsa (video.json paylasim və ya sq.s) p-yə toxunulmur", () => {
  const d1 = qovluq({ sahibId: BP }, { paylasim: { instagram: { id: "1" } } });
  const s1 = { sq: { [BP]: { p: SEC - 600, run: "111" } } };
  assert.equal(SV.sahibIsBitdi(d1, s1, { env: { GITHUB_RUN_ID: "111" }, log: () => {} }), false);
  assert.equal(s1.sq[BP].p, SEC - 600);
  const d2 = qovluq({ sahibId: BP });
  const s2 = { sq: { [BP]: { p: SEC - 600, s: 1, run: "111" } } };
  assert.equal(SV.sahibIsBitdi(d2, s2, { env: { GITHUB_RUN_ID: "111" }, log: () => {} }), false);
});

test("iş bitəndə: başqa işin qoyduğu işarə və sahib elementi olmayan seçim toxunulmur", () => {
  const d = qovluq({ sahibId: BP });
  const s = { sq: { [BP]: { p: SEC - 60, run: "222" } } };
  assert.equal(SV.sahibIsBitdi(d, s, { env: { GITHUB_RUN_ID: "111" }, log: () => {} }), false);
  assert.equal(SV.sahibIsBitdi(qovluq({ id: "x" }), { sq: {} }, { env: {}, log: () => {} }), false);
});

const apiOf = runs => async (env, f, yol) => { const id = yol.split("/").pop(); if (!runs[id]) throw new Error("404"); return runs[id]; };

test("seçən: işarəni qoyan iş bitib və fərqi birləşibsə p silinir", async () => {
  const state = { sq: { [BP]: { p: SEC - 55 * 60, t: SEC - 55 * 60, run: "48062166193" } }, fr: { 48062166193: SEC - 50 * 60 } };
  const n = await SV.sahibBitmisIsare(state, NOW, { env: { GITHUB_RUN_ID: "999" }, log: () => {}, api: apiOf({ 48062166193: { status: "completed", conclusion: "failure" } }) });
  assert.equal(n, 1);
  assert.equal(state.sq[BP].p, 0);
});

test("seçən: iş hələ gedirsə, ya da bitib amma fərqi birləşməyibsə — toxunulmur", async () => {
  const gedir = { sq: { [BP]: { p: SEC - 600, run: "5" } }, fr: { 5: 1 } };
  assert.equal(await SV.sahibBitmisIsare(gedir, NOW, { env: {}, log: () => {}, api: apiOf({ 5: { status: "in_progress" } }) }), 0);
  assert.equal(gedir.sq[BP].p, SEC - 600);
  const birlesmeyib = { sq: { [BP]: { p: SEC - 600, run: "6" } }, fr: {} };
  assert.equal(await SV.sahibBitmisIsare(birlesmeyib, NOW, { env: {}, log: () => {}, api: apiOf({ 6: { status: "completed", conclusion: "success" } }) }), 0);
  assert.equal(birlesmeyib.sq[BP].p, SEC - 600);
  // API alınmadı: toxunulmur (100 dəqiqəlik köhnə qayda qalır).
  const apiYox = { sq: { [BP]: { p: SEC - 600, run: "7" } }, fr: { 7: 1 } };
  assert.equal(await SV.sahibBitmisIsare(apiYox, NOW, { env: {}, log: () => {}, api: apiOf({}) }), 0);
});

test("seçən: paylaşılmış element (s) və run-suz köhnə işarə toxunulmur", async () => {
  const state = { sq: { a: { p: SEC - 600, s: 1, run: "8" }, b: { p: SEC - 600 } }, fr: { 8: 1 } };
  assert.equal(await SV.sahibBitmisIsare(state, NOW, { env: {}, log: () => {}, api: apiOf({ 8: { status: "completed" } }) }), 0);
});

test("iş axını: «Vəziyyət fərqi» addımı fərqdən əvvəl sahib-bitir işlədir", () => {
  const y = fs.readFileSync(path.join(__dirname, "../.github/workflows/sosial-video.yml"), "utf8");
  const i = y.indexOf("sosial-video.cjs sahib-bitir video-out"), j = y.indexOf("video-durum.cjs ferq", i);
  assert.ok(i > 0 && j > i);
});
