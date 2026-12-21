"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const N = require("../.github/scripts/paylasim-nezaret.cjs");

function iz(parlaqliq) {
  return N.kadrIzi("video", { spawn: cmd => cmd === "ffprobe"
    ? { stdout: "8", status: 0 }
    : { stdout: Buffer.from(Array.from({ length: 72 }, (_, i) => parlaqliq + i % 9)), status: 0 } });
}

test("Bir kadr üç dəfə və ya yerləri dəyişdirilmiş kadrlar tam təkrar deyil", () => {
  const h = ["0000000000000000", "ffffffffffffffff", "aaaaaaaaaaaaaaaa"];
  for (const diger of [Array(3).fill(h[0]), [...h].reverse()]) {
    assert.equal(N.eyniVideo({ h }, { h: diger }), 0);
    assert.equal(N.eyniVideo({ h: diger }, { h }), 0);
  }
});

test("Eyni dHash, fərqli səhnə ümumi blok yaratmır, yenidən kodlanmış təkrar tutulur", () => {
  const a = iz(20), b = iz(170), c = iz(25);
  assert.deepEqual(a.h, b.h);
  assert.equal(N.eyniVideo(a, b), 0);
  assert.equal(N.eyniVideo(a, c), 3);
  const now = Date.now();
  const poz = x => N.pozuntular(N.novler([a, x].map((k, i) => ({
    net: "instagram", id: String(i), iz: k, t: Math.floor(now / 1000) - 60 + i,
    metn: i ? "Lənkəran yolunda təmir" : "Krım körpüsündə hadisə"
  }))), now).some(p => p.blok?.tip === "tam");
  assert.equal(poz(b), false);
  assert.equal(poz(c), true);
});

test("Köhnə iz yalnız toqquşanda yenilənir, yeni video və ölçmə limiti qorunur", () => {
  const a = iz(20), b = iz(170);
  const kes = { a: { h: a.h }, c: { h: Array(3).fill("ffffffffffffffff") } };
  const ps = ["a", "b", "c"].map(id => ({ net: "instagram", id, video: id }));
  const cagirilan = [];
  const olc = max => N.izleriTap(ps, kes, { max, iz: id => { cagirilan.push(id); return id === "b" ? b : a; } });
  olc(1);
  assert.deepEqual(cagirilan, ["b"]);
  olc(40);
  olc(40);
  assert.deepEqual(cagirilan, ["b", "a"]);
  assert.equal(N.eyniVideo(ps[0].iz, ps[1].iz), 0);
});
