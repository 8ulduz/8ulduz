"use strict";
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("node:fs"), path = require("node:path");
const read = f => fs.readFileSync(path.join(__dirname, "..", f), "utf8");

test("platformalar: manual run can skip YouTube and TikTok jobs; default and scheduled behaviour unchanged", () => {
  const y = read(".github/workflows/sosial-video.yml");
  assert.match(y, /platformalar:\n\s+description:[^\n]+\n\s+type: string\n\s+default: 'hamisi'/);
  for (const job of ["tiktok", "youtube"]) {
    const m = y.match(new RegExp(`\\n  ${job}:\\n    needs: video[\\s\\S]*?\\n    if: \\$\\{\\{([^\\n]+)\\}\\}`));
    assert.ok(m, job);
    assert.match(m[1], new RegExp(`github\\.event_name != 'workflow_dispatch' \\|\\| inputs\\.platformalar == '' \\|\\| inputs\\.platformalar == 'hamisi' \\|\\| contains\\(inputs\\.platformalar, '${job}'\\)`));
  }
});

test("meta-post-status: read-only Graph reads, token never printed", async () => {
  const M = require("../.github/scripts/meta-post-status.cjs"), urls = [], logs = [];
  const f = async (u, o) => { urls.push([u, o?.method || "GET"]); return { json: async () => (/fields=access_token/.test(u) ? { access_token: "PAGE-SECRET" } : /copyright_check/.test(u) ? { copyright_check_information: { status: { matches_found: false } } } : { error: { message: "no perm" } }) }; };
  const r = await M.oxu({ env: { FB_PAGE_TOKEN: "USER-SECRET" }, f, ids: { instagram: "1", facebook: "2" }, log: s => logs.push(s) });
  assert.ok(urls.every(([, m]) => m === "GET"));
  assert.ok(!logs.join("\n").includes("SECRET"));
  assert.match(r.instagram.copyright_check_information, /matches_found/);
  assert.match(r.facebook.status, /^xəta/);
});
