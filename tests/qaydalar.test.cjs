"use strict";
// Sahibin video qaydalarının rəqəmləri kodla eyni qalmalıdır. Testi yumşaltmayın.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs"), path = require("path");
const Q = require("../.github/scripts/v2/qayda.cjs");

const root = path.join(__dirname, "..");
const oxu = f => fs.readFileSync(path.join(root, f), "utf8");

test("sahibin rəqəm hədləri kodda sabitdir", () => {
  assert.equal(Q.TEZE_MIN_SAN, 60);
  assert.equal(Q.TEZE_MAX_SAN, 10 * 60);
  assert.equal(Q.PROSES_XEBER_MS, 10 * 60 * 1000);
  assert.equal(Q.PROSES_SAHIB_MS, 12 * 60 * 1000);
  assert.equal(Q.AZ_KVOTA_DEQ, 4);
  assert.equal(Q.SAHIB_TEZE_DEQ, 120);
  assert.equal(Q.HEDD.facebook, 4);
  assert.equal(Q.HEDD.instagram, 4);
  assert.equal(Q.FB_REELS_24, undefined, "Facebook üçün sabit gündəlik Reels həddi qoyulmur");
  assert.equal(Q.TEZE_PAY, 0.6);
  assert.equal(Q.AZ_ONLUQ, 10);
  assert.equal(Q.AZ_SAY, 6);
  assert.equal(Q.TESDIQ_XEBER_SAN, 30 * 60);
  assert.equal(Q.TESDIQ_UZUN_SAN, 6 * 3600);
  assert.equal(Q.tezePenceresinde(6 * 60 * 1000), true);
  assert.equal(Q.tezePenceresinde(6 * 60 * 1000 + 1), true);
  assert.equal(Q.tezePenceresinde(10 * 60 * 1000), true);
  assert.equal(Q.tezePenceresinde(10 * 60 * 1000 + 1), false);
  assert.equal(Q.SECIM_MS, 10 * 1000);
  assert.equal(Q.POLL_MS >= 10 * 1000 && Q.POLL_MS <= 15 * 1000, true);
  assert.equal(Q.TEKRAR_DEQ, 45);
  assert.equal(Q.KINO_GUN, 2);
  assert.equal(Q.KINO_ARA_S, 6 * 3600);
  assert.equal(Q.KINO_MAX_S, 59);
  assert.match(oxu(".github/scripts/v2/boru.cjs"), /Q\.SECIM_MS/);
  assert.match(oxu(".github/scripts/v2/boru.cjs"), /tezePenceresinde/);
});

test("qayda mətnləri eyni rəqəmləri daşıyır", () => {
  for (const f of ["AGENTS.md", ".cursor/rules/8ulduz-video.mdc"]) {
    const t = oxu(f);
    assert.match(t, /1–10 dəqiqə/);
    assert.match(t, /60%/);
    assert.match(t, /Instagram və Facebook üçün saatda 3–4 video/);
    assert.match(t, /10 saniyə/);
    assert.match(t, /45 dəqiqə/);
    assert.match(t, /gündə 2/);
    assert.match(t, /6 saat/);
    assert.match(t, /59 saniyə/);
    assert.match(t, /İstisna istəsəniz, bildirin\./);
    assert.match(t, /Hər 10 videonun 6-sı/);
    assert.match(t, /sahibin birbaşa göndərişi ilk sıradadır/);
    assert.match(t, /Yazıda keçid yoxdur/);
    assert.match(t, /saytına baxın/);
    assert.match(t, /Köhnə xəbərlə boş yer doldurulmur/);
    assert.match(t, /Azərbaycan dilində kino və tamaşa təsdiqsiz gedir/);
    assert.match(t, /Təsdiq/);
    assert.match(t, /Rədd/);
    assert.match(t, /Hava təsdiqsiz gedir/);
    assert.match(t, /çığırtı, gülüş, musiqi və mühit səsi mənalı nitq sayılmır/);
  }
  assert.match(oxu(".cursor/rules/8ulduz-video.mdc"), /alwaysApply:\s*true/);
});
