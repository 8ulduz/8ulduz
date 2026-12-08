// Kino: YouTube Shorts üçün ≤ 59 s (sondan təbii sərhəddə kəsim) və yad dildə səsə azərbaycanca altyazı (sahib, 2026-12-08).
const test = require("node:test");
const assert = require("node:assert/strict");
const K = require("../.github/scripts/video-kino.cjs");

test("shortsKesim: klip həddi hazır video ≤ 59 s üçün 55,4 s", () => {
  assert.equal(K.KINO_SHORTS_S, 59);
  assert.equal(K.KINO_KLIP_MAX_S, 55.4);
});

test("shortsKesim: qısa səhnə kəsilmir", () => {
  assert.equal(K.shortsKesim([{ b: 0, s: 10, m: "Salam." }], 50), null);
});

test("shortsKesim: uzun səhnə — ən gec cümlə sonu (hədd içində)", () => {
  const seg = [
    { b: 0, s: 12, m: "Birinci cümlə." },
    { b: 12.1, s: 30, m: "İkinci cümlə." },
    { b: 30.1, s: 52, m: "Üçüncü cümlə." },
    { b: 52.1, s: 60, m: "Dördüncü cümlə davam" },
  ];
  const r = K.shortsKesim(seg, 60.5);
  assert.equal(r.sebeb, "cümlə sonu");
  assert.ok(r.s >= 52 && r.s <= 55.4, `s=${r.s}`);
});

test("shortsKesim: cümlə sonu yoxdursa danışıq fasiləsi", () => {
  const seg = [
    { b: 0, s: 20, m: "bir iki üç" },
    { b: 20.2, s: 40, m: "dörd beş" },
    { b: 42, s: 54.5, m: "altı yeddi" },
    { b: 54.6, s: 62, m: "səkkiz" },
  ];
  const r = K.shortsKesim(seg, 62);
  assert.equal(r.sebeb, "danışıq fasiləsi");
  assert.ok(r.s >= 40 && r.s <= 42, `s=${r.s}`);
});

test("shortsKesim: hədd içində təbii sərhəd yoxdursa səbəb", () => {
  const seg = [{ b: 0, s: 70, m: "uzun fasiləsiz danışıq" }];
  const r = K.shortsKesim(seg, 70);
  assert.match(r.yox, /təbii sərhəd/);
});

test("kino kodu: yad dildə səs üçün tərcümə altyazısı YOXDUR, diktor yoxdur — ekranda yalnız film adı (sahib, 2026-12-08)", () => {
  const src = require("node:fs").readFileSync(require("node:path").join(__dirname, "../.github/scripts/video-kino.cjs"), "utf8");
  assert.doesNotMatch(src, /x\.tercume = \{ dil: dilKod/);
  assert.doesNotMatch(src, /delete x\.yalniz_basliq/);
});
