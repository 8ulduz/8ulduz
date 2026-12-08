// Dil qapısı (sahib, 2026-12-08): «biraz» Azərbaycan sözüdür — türkcə sayılıb əlil arabası videosu rədd olunmuşdu; «tünelin» kimi türk sözü
// rədd edilmədən əvvəl Azərbaycan qarşılığı ilə deterministik düzəlir.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const DY = require("../.github/scripts/dil-yoxla.cjs");

test("language gate: «biraz»/«birazdan» are Azerbaijani and pass; Turkish words with a known equivalent are corrected deterministically, Azerbaijani look-alikes are untouched", () => {
  const L = DY.lugat("az");
  for (const w of ["biraz", "birazdan"]) assert.equal(DY.taniyir(L, w), true, w);
  assert.equal(DY.metnYoxla("Oğlan biraz yaxınlaşdı.", { dil: "az" }).kecir, true);
  assert.deepEqual(DY.turkDuzelt("Tünelin içində maşınlar var, bu iş için lazımdır."), { text: "Tunelin içində maşınlar var, bu iş üçün lazımdır.", duzelis: [{ evvel: "Tünelin", sonra: "Tunelin" }, { evvel: "için", sonra: "üçün" }] });
  assert.equal(DY.turkDuzelt("Maşın tüneldən keçdi.").text, "Maşın tuneldən keçdi.");
  assert.equal(DY.turkDuzelt("O hele gəlməyib.").text, "O hələ gəlməyib.");
  assert.equal(DY.turkDuzelt("Evin içindən səs gəldi.").text, "Evin içindən səs gəldi.");
});
