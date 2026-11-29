// Oxunuş sınağının hesabatı (.github/scripts/sinaq-hesabat.cjs): qrup + qol üzrə median baxış, orta izləmə, izləmə payı.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const SH = require("../.github/scripts/sinaq-hesabat.cjs");

test("sınaq hesabatı: per group and arm — median views, median average watch time, watch share of the video length, shares and saves", () => {
  const rows = [
    { grup: 3, qol: "oxunus", dur: 30, ig: { views: 100, avg_ms: 6000, shares: 1, saved: 0 }, fb: { plays: 2 } },
    { grup: 3, qol: "oxunus", dur: 30, ig: { views: 300, avg_ms: 9000, shares: 0, saved: 1 }, fb: { plays: 4 } },
    { grup: 3, qol: "orijinal", dur: 20, ig: { views: 500, avg_ms: 10000, shares: 3, saved: 2 }, fb: { plays: 1 } },
    { grup: 1, qol: "orijinal", dur: 40, fb: { plays: 0 } },
  ];
  const s = SH.cedvelSatirlari(rows);
  assert.deepEqual(s.map(x => `${x.grup}/${x.qol}`), ["1/orijinal", "3/orijinal", "3/oxunus"]);
  const ox = s.find(x => x.qol === "oxunus" && x.grup === 3), or = s.find(x => x.qol === "orijinal" && x.grup === 3);
  assert.deepEqual([ox.n, ox.views, ox.avg, ox.pay, ox.shares, ox.saved, ox.fb], [2, 200, 7.5, 0.25, 1, 1, 3]);
  assert.deepEqual([or.views, or.avg, or.pay], [500, 10, 0.5]);
  assert.equal(s[0].igN, 0, "IG nömrəsi olmayan video sayılır, amma ölçülmür");
  const t = SH.cedvel(s, { gun: 8, from: "2026-11-29", to: "2026-12-06" });
  assert.match(t, /\| 3 danışıq yoxdur \| oxunus \| 2 \| 2 \| 200 \| 7\.5 \| 25% \| 1 \| 1 \| 3 \|/);
  assert.match(t, /8-ci gün/);
  assert.match(SH.cedvel([], { gun: 1, from: "—", to: "—" }), /sınaq videosu yoxdur/);
});
