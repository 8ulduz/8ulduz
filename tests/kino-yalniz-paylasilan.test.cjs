// Kino arası (360 dəq) və gündəlik hədd yalnız PAYLAŞILAN kino kliplərini sayır (sahib, 2026-12-08: «Azərbaycan kinosu?»).
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const K = require("../.github/scripts/video-kino.cjs");

const NOW = Date.parse("2026-12-08T13:30:00Z"), SEC = Math.floor(NOW / 1000);
const o = K.options({ KINO_VIDEO: "1" });
const sel = SEC - 222 * 60;   // 48029191723: 09:48Z seçim

test("seçilib montajda düşən kino (pn: n boş, sc = seçim) «son kino videosu» sayılmır", () => {
  const state = { kv: { k1: sel }, pn: { [sel + 16 * 60]: { n: [], tur: "kino", s: "seçildi, son qapıda saxlandı — Arşın mal alan", sc: sel } } };
  assert.equal(K.due(state, NOW, o), "");
});

test("sc olmayan köhnə nəticə: nəticə anı seçimdən 45 dəq içindədirsə tapılır", () => {
  const state = { kv: { k1: sel }, pn: { [sel + 30 * 60]: { n: [], tur: "kino", s: "seçildi, son qapıda saxlandı" } } };
  assert.equal(K.due(state, NOW, o), "");
});

test("paylaşılan kino sayılır (pn-də şəbəkə var)", () => {
  const state = { kv: { k1: sel }, pn: { [sel + 20 * 60]: { n: ["instagram", "facebook"], tur: "kino", sc: sel } } };
  assert.match(K.due(state, NOW, o), /son kino videosu 222 dəq əvvəl \(ara 360 dəq\)/);
});

test("pn-də izi olmayan kv yazısı (jurnal 3 gündən köhnə) əvvəlki kimi sayılır", () => {
  assert.match(K.due({ kv: { k1: sel } }, NOW, o), /ara 360 dəq/);
  // Başqa növün (xəbər) boş nəticəsi kinonu ləğv etmir.
  assert.match(K.due({ kv: { k1: sel }, pn: { [sel + 60]: { n: [], tur: "xeber", sc: sel } } }, NOW, o), /ara 360 dəq/);
});

test("id ilə uyğunluq: başqa kino klipinin boş nəticəsi bu klipi ləğv etmir", () => {
  const state = { kv: { k1: sel }, pn: { [sel + 60]: { n: [], tur: "kino", id: "k2", sc: sel } } };
  assert.match(K.due(state, NOW, o), /ara 360 dəq/);
});

test("gündəlik hədd: yalnız paylaşılanlar", () => {
  const a = SEC - 7 * 3600, b = SEC - 20 * 3600;
  const state = { kv: { a, b }, pn: { [a + 60]: { n: ["facebook"], tur: "kino", sc: a }, [b + 60]: { n: [], tur: "kino", sc: b } } };
  assert.doesNotMatch(K.due(state, NOW, o), /24 saatda/);
});

test("kinoSec seçimdə kv yazmır (kv yalnız paylaşım nəticəsində)", () => {
  const src = fs.readFileSync(path.join(__dirname, "../.github/scripts/sosial-video.cjs"), "utf8");
  const i = src.indexOf("async function kinoSec("), j = src.indexOf("\n}\n", i);
  const body = src.slice(i, j);
  assert.doesNotMatch(body, /yazGeden/);
  assert.match(src, /if \(x\.tur === "kino"\) \{ state\.v\[x\.id\] = state\.v\[x\.id\] \|\| t; if \(res\.posted\.length\) VKN\.yazGeden\(state, x, t\); return res; \}/);
});
