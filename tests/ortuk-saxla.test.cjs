// Sahibin qərarı (2026-12-08): quruluşlu örtük (reytinq siyahısı) rədd edilmir və təmizlənmir; sahibin linkində qalan yad yazı örtülür.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const VO = require("../.github/scripts/video-ortuk.cjs");

test("qerar: a tall vertical «subtitle» that is the video's own ranking list (Ronieutd, 29% area, 65% high, left side) is kept, not rejected and not cleaned", () => {
  const siyahi = { tip: "altyazi", x0: 0.03, x1: 0.47, y0: 0.2, y1: 0.85, yazi: "1: 2: 3:" };
  const q = VO.qerar([siyahi], []);
  assert.equal(q.redd, undefined, q.redd);
  assert.deepEqual(q.sil, []);
  assert.equal(q.saxla.length, 1);
  // Ortadakı geniş ≥25% blok da saxlanır.
  const orta = { tip: "zolaq", x0: 0.05, x1: 0.95, y0: 0.3, y1: 0.62, yazi: "x" };
  assert.equal(VO.qerar([orta], []).saxla?.length, 1);
  // Kadrı tamam örtən (74%+, tapma səhvi) rədd qalır; üzün üstündə olan da.
  assert.match(VO.qerar([{ tip: "altyazi", x0: 0, x1: 1, y0: 0, y1: 0.82 }], []).redd, /kadrın 82%|kadrın/);
  assert.match(VO.qerar([siyahi], [{ x0: 0.1, y0: 0.4, x1: 0.3, y1: 0.6 }]).redd, /üzün üstündədir/);
  // Kənardakı ≤45% zolaq əvvəlki kimi təmizlənir (#757).
  const alt = VO.qerar([{ tip: "altyazi", x0: 0.1, x1: 0.9, y0: 0.7, y1: 0.97 }], []);
  assert.equal(alt.sil.length, 1); assert.equal(alt.saxla, undefined);
});

test("saxlaIcinde: text inside the kept overlay is not a foreign caption; text outside it is", () => {
  const saxla = [{ x0: 0.03, x1: 0.47, y0: 0.2, y1: 0.85 }];
  assert.equal(VO.saxlaIcinde({ x0: 0.05, x1: 0.2, y0: 0.3, y1: 0.4 }, saxla), true);
  assert.equal(VO.saxlaIcinde({ x0: 0.6, x1: 0.9, y0: 0.05, y1: 0.12 }, saxla), false);
  assert.equal(VO.saxlaIcinde({ x0: 0.05, x1: 0.2, y0: 0.3, y1: 0.4 }, []), false);
});
