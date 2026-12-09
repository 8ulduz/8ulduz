const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs"), os = require("os"), path = require("path");
const VD = require("../.github/scripts/video-dunya.cjs");

const items = [{ id: "2130210785561600008" }, { id: "2128497642644885828" }];

test("posted owner item (s: 1) is never reopened by a newer «tekrar» (bot or coordinator patch)", () => {
  const state = { sq: { "2128497642644885828": { s: 1, n: 1, t: 1000, nets: "facebook+instagram" } } };
  for (const bot of [1, undefined]) {
    const its = [{ id: "2128497642644885828", tekrar: new Date(5000e3).toISOString(), ...(bot ? { tekrarBot: 1 } : {}) }];
    assert.equal(VD.sahibGiris(state, "2128497642644885828", its).s, 1);
  }
  // unposted item is still reopened by a newer tekrar
  const st2 = { sq: { "2130210785561600008": { n: 2, t: 1000 } } };
  assert.equal(VD.sahibGiris(st2, "2130210785561600008", [{ id: "2130210785561600008", tekrar: new Date(5000e3).toISOString() }]).n, undefined);
});

test("sahibSidOf finds the owner-queue id from sahibId, string sahib, or the X status link; ignores unknown ids", () => {
  assert.equal(VD.sahibSidOf({ sahibId: "2130210785561600008" }), "2130210785561600008");
  assert.equal(VD.sahibSidOf({ sahib: "2128497642644885828" }), "2128497642644885828");
  assert.equal(VD.sahibSidOf({ sourceUrl: "https://x.com/gazetory/status/2130210785561600008" }), "2130210785561600008");
  assert.equal(VD.sahibSidOf({ sahib: 1, sourceUrl: "https://x.com/a/status/111111111111" }), "111111111111");
  assert.equal(VD.sahibSidOf({ sahib: 1 }), "");
});
