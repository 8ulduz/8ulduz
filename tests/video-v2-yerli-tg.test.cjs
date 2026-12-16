"use strict";
const test = require("node:test"), assert = require("node:assert/strict");
const VK = require("../.github/scripts/video-kanal.cjs");
const esas = require("../.github/video-kanal.json");
const yerli = require("../.github/video-yerli-tg.json");

test("Əlavə yerli kanallar əsas siyahını, o cümlədən söndürülmüş hesabları təkrarlamır", () => {
  const adlar = new Set(esas.telegram.map(m => m.kanal.toLowerCase()));
  assert.ok(yerli.telegram.length > 0);
  for (const m of yerli.telegram) {
    assert.match(m.kanal, /^[a-zA-Z][a-zA-Z0-9_]{4,31}$/);
    const k = m.kanal.toLowerCase();
    assert.ok(!adlar.has(k), m.kanal);
    adlar.add(k);
    assert.ok(m.ad.trim() && m.basliq.trim());
    const host = new URL(m.sayt).hostname;
    assert.equal(m.sayt, "https://" + host + "/");
    assert.equal(VK.muxalifet([m.ad, m.kanal, m.basliq, host]), "", m.kanal);
    assert.ok(m.yoxlama.includes("t.me/" + m.kanal) || m.yoxlama.includes("t.me/s/" + m.kanal), m.ad);
  }
});

test("Kataloqda yoxlama vaxtına yaxın hər kanalın öz MP4 nümunəsi göstərilib", () => {
  const gun = 86400000;
  const son = Date.parse(yerli.yoxlanib + "T00:00:00Z") + gun;
  for (const m of yerli.telegram) {
    assert.match(m.numune, new RegExp("^" + m.kanal + "/[1-9][0-9]*$"));
    const yas = son - Date.parse(m.sonVideo);
    assert.ok(yas > 0 && yas <= 30 * gun, m.numune);
    assert.ok(Number.isSafeInteger(m.bayt) && m.bayt > 10000 && m.bayt < 40000000, m.numune);
  }
});
