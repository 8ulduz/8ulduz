// YouTube dayanması gündəlik hesabatda (sahib, 2026-12-06: «Dayansın» — «kanal:Axar.az» 01.12-dən, «dunya» 05.12-dən dayanıb, açılmayacaq):
// «Qaynar hadisə — rəqiblərlə müqayisə» işi 3 gün qırmızı idi. İndi yalnız ilk 24 saat ::error + sahibə yazı + qırmızı iş; sonra ::warning.
// Saat dondurulub: hər test öz NOW-u ilə (real saata baxmır).
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const QH = require("../.github/scripts/qaynar-hesabat.cjs");

const NOW = Date.parse("2026-12-06T12:00:00Z");
const s = iso => Date.parse(iso) / 1000;
const AXAR = ["kanal:Axar.az", { t: s("2026-12-01T09:40:00Z"), sebeb: "video rədd edilib (rejected: duplicate)", v: "aXr01" }];
const DUNYA = ["dunya", { t: s("2026-12-05T07:15:00Z"), sebeb: "video ölkələrdə bloklanıb", v: "dNy05" }];

test("old stops (Axar.az since 01.12, dunya since 05.12, owner: «Dayansın») → ::warning, still in the report, no message to the owner, the job is not red", () => {
  const r = QH.ytDayanma([AXAR, DUNYA], NOW);
  assert.equal(r.qirmizi, false);
  assert.deepEqual(r.sahibe, []);
  assert.equal(r.log.length, 2);
  for (const l of r.log) assert.match(l, /^::warning::YouTube: «(kanal:Axar\.az|dunya)» dayandırılıb/);
  const t = r.L.join("\n");
  assert.match(t, /\*\*YouTube: «kanal:Axar\.az» DAYANDIRILIB\*\* \(12-01 13:40\)/);
  assert.match(t, /\*\*YouTube: «dunya» DAYANDIRILIB\*\*.*24 saatdan köhnədir: iş qırmızı olmur, sahibə təkrar yazılmır\./);
});

test("a new stop (under 24 hours) next to the old ones → ::error, the owner is told, the job is red", () => {
  const yeni = ["x", { t: NOW / 1000 - 3 * 3600, sebeb: "video silinib", v: "xX06" }];
  const r = QH.ytDayanma([AXAR, DUNYA, yeni], NOW);
  assert.equal(r.qirmizi, true);
  assert.equal(r.sahibe.length, 1);
  assert.match(r.sahibe[0], /YouTube: «x» videoları avtomatik DAYANDIRILDI/);
  assert.deepEqual(r.log.map(l => l.slice(0, 11)), ["::warning::", "::warning::", "::error::Yo"]);
  assert.ok(!r.L.join("\n").match(/«x» DAYANDIRILIB.*24 saatdan köhnədir/));
});

test("the 24-hour edge: 23:59 old is still new, 24:00 old is not", () => {
  const d = t => [["hesab", { t, sebeb: "rədd", v: "h1" }]];
  assert.equal(QH.ytDayanma(d(NOW / 1000 - QH.YENI_DAYANMA_S + 60), NOW).qirmizi, true);
  assert.equal(QH.ytDayanma(d(NOW / 1000 - QH.YENI_DAYANMA_S), NOW).qirmizi, false);
  assert.deepEqual(QH.ytDayanma([], NOW), { L: [], log: [], sahibe: [], qirmizi: false });
});
