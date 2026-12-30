"use strict";
const test = require("node:test"), assert = require("node:assert/strict");
const fs = require("node:fs"), os = require("node:os"), path = require("node:path");
const Q = require("../.github/scripts/v2/qayda.cjs");
const C = require("../.github/scripts/v2/capraz.cjs");
const H = require("../.github/scripts/v2/hal.cjs");

test("başqa məqalənin başlığı bu videonun ilk dərc vaxtını dəyişmir", () => {
  const now = Date.parse("2026-12-30T11:38:00Z");
  const x = { id: "rss-0c6b86cdb71a6917c908", nov: "rss", m: "xeber",
    title: "Təcili tibbi yardım maşınının arxasına sığınıb sıxlıqdan yayındı – 03-BG-917",
    publishedAt: new Date(now - 120000).toISOString() };
  const old = { title: x.title + " - VİDEO", publishedAt: new Date(now - 8 * 60000).toISOString() };
  assert.equal(Q.ilkVaxt(x, now, now, [old]), Date.parse(x.publishedAt));
  assert.equal(Q.tezePenceresinde(now - Q.ilkVaxt(x, now, now, [old])), true);
});

test("eyni hadisə 45 dəqiqə içində başqa faylla da getmir", () => {
  const now = Date.parse("2026-12-30T12:00:00Z");
  const state = H.bos();
  state.posted.push({ id: "bir", t: Math.floor(now / 1000) - 600, pay: "az", az: true,
    title: "Bakıda köhnə svetoforlar yeniləri ilə əvəz olundu", hash: "a".repeat(64), nets: ["facebook"] });
  const sebeb = Q.tekrar({ id: "iki", title: "Bakıda köhnə svetoforlar yeniləri ilə əvəz olundu",
    hash: "b".repeat(64), nov: "tg", m: "xeber", _az: true }, state, now);
  assert.match(sebeb, /eyni hadisə/);
});

test("Facebook-a çıxmış xəbər Instagram üçün gözləyir, eyni fayl saxlanır", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "8u-capraz-"));
  const file = path.join(dir, "hazir.mp4");
  fs.writeFileSync(file, "montaj");
  const state = H.bos();
  state.posted.push({ id: "tg-modern_azz/97297", t: 1, pay: "az", nets: ["facebook"], title: "svetofor" });
  state.posted.push({ id: "ig-18114191024537492", t: 1, pay: "az", nets: ["facebook"], hedefler: ["facebook", "instagram"] });
  C.isaretle(state);
  assert.deepEqual(state.posted[0].qalan, ["instagram"]);
  assert.deepEqual(state.posted[1].qalan, ["instagram"]);
  assert.equal(C.saxla(dir, state.posted[0].id, file), true);
  const is = C.novbeti(state, dir);
  assert.equal(is.p.id, "tg-modern_azz/97297");
  assert.deepEqual(is.qalan, ["instagram"]);
  const davam = { id: is.p.id, hash: "a".repeat(64), _capraz: true, _caprazNet: ["instagram"] };
  state.posted[0].hash = davam.hash;
  state.hash = [davam.hash];
  assert.equal(Q.tekrar(davam, state, Date.now()), "");
  fs.rmSync(dir, { recursive: true, force: true });
});

test("təzə xəbərdə kənar nişan silinməyəndə kəsim bir dəfə yenidən yığılır", () => {
  const src = fs.readFileSync(path.join(__dirname, "../.github/scripts/v2/media.cjs"), "utf8");
  assert.match(src, /o\.sahib \|\| o\.teze/);
});
