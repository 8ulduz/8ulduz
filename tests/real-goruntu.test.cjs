"use strict";
// Sahib, 2026-12-14: «Videolar yalnız real görüntü». Foto, kart, slayd, stok və bank heç bir növdə, heç bir sistemdə paylaşılmır.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs"), path = require("path");
const os = require("os");
const SV = require("../.github/scripts/sosial-video.cjs");
const P = require("../.github/scripts/v2/paylas.cjs");

const root = path.join(__dirname, "..");
const oxu = f => fs.readFileSync(path.join(root, f), "utf8");

test("qayda mətnləri hər növü və hər iki sistemi bağlayır", () => {
  for (const f of ["AGENTS.md", ".cursor/rules/8ulduz-video.mdc"]) {
    const t = oxu(f);
    assert.match(t, /Videolar yalnız real görüntüdür/);
    assert.match(t, /maraqli-gepard-2026-11-24/);
    assert.match(t, /köhnə sistem/);
    assert.match(t, /v2/);
  }
});

test("real qapı kartı, şəkli, stoku, havanı, maraqlını, kinonu və idmanı buraxmır", () => {
  const kart = { duration: 20 };
  for (const tur of ["xeber", "hava", "maraqli", "kino", "idman"])
    assert.equal(SV.realQapi({ tur }, kart).ok, false, tur);
  assert.equal(SV.realQapi({ tur: "xeber" }, { sekil: 2, klip: 2 }).ok, false);
  assert.equal(SV.realQapi({ tur: "xeber" }, { klip: 3, goruntu: "Pexels" }).ok, false);
  assert.equal(SV.realQapi({ numune: true }, kart).ok, false);
  assert.equal(SV.realQapi({ tur: "xeber" }, kart, { VIDEO_REAL: "0" }).ok, false);
  assert.equal(SV.realQapi({ tur: "kanal" }, { menbeVideo: true, klip: 1, goruntu: "Telegram" }).ok, true);
});

test("paylaşım kart videosunu heç bir şəbəkəyə göndərmir", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "real-"));
  fs.writeFileSync(path.join(dir, "xeber.json"), JSON.stringify({ id: "maraqli-gepard-2026-11-24", tur: "maraqli", title: "Gepard", text: "Mətn" }));
  fs.writeFileSync(path.join(dir, "video.mp4"), Buffer.alloc(1000));
  fs.writeFileSync(path.join(dir, "video.json"), JSON.stringify({ duration: 20 }));
  let sorgu = 0;
  const logs = [];
  const r = await SV.paylas({ dir, env: { FB_PAGE_TOKEN: "tok", FB_PAGE_ID: "1" }, now: Date.parse("2026-12-14T11:00:00Z"), state: { v: {} }, fetch: async () => { sorgu++; return { ok: true, json: async () => ({}) }; }, log: s => logs.push(s) });
  assert.deepEqual(r.posted, []);
  assert.equal(sorgu, 0);
  assert.match(logs.join("\n"), /real görüntüsü yoxdur/);
  assert.match(SV.maraqliKohne({ id: "maraqli-gepard-2026-11-24", movzu: "gepard", tur: "maraqli" }, Date.parse("2026-12-14T11:00:00Z")), /evergreen maraqlı seçilmir/);
});

test("v2 paylaşımı birbaşa video ünvanı olmayan faylı göndərmir", async () => {
  const logs = [];
  const posted = await P.paylas("/tmp/yox.mp4", { id: "kart", title: "Kart", url: "https://cdn.pixabay.com/a.mp4" }, { env: {}, fetch: async () => { throw new Error("şəbəkəyə getməməlidir"); }, log: s => logs.push(s) });
  assert.deepEqual(posted, []);
  assert.match(logs.join("\n"), /real görüntü deyil/);
});
