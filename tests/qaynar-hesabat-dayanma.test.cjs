// YouTube dayanması gündəlik hesabatda (sahib, 2026-12-06: «Dayansın» — «kanal:Axar.az» 01.12-dən, «dunya» 05.12-dən dayanıb, açılmayacaq):
// «Qaynar hadisə — rəqiblərlə müqayisə» işi 3 gün qırmızı idi. İndi sahibə xəbər verilməmiş dayanma ::error + sahibə yazı + qırmızı iş;
// xəbər verilmiş — ::warning. «Yeni» saatla yox, yaddaşla (koordinator): hesabatın vaxtı sabit deyil (12-04 05:34 → 12-05 13:44, 32 saat).
// Saat dondurulub: hər test öz NOW-u ilə (real saata baxmır).
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs"), os = require("os"), path = require("path");
const QH = require("../.github/scripts/qaynar-hesabat.cjs");

const NOW = Date.parse("2026-12-06T13:57:00Z");   // 12-06-nın hesabatı
const AXAR = ["kanal:Axar.az", { t: 1796150226, sebeb: "video rədd edilib", v: "aXr01" }];   // 2026-12-01 18:37 UTC
const DUNYA = ["dunya", { t: 1796484908, sebeb: "video ölkələrdə bloklanıb", v: "dNy05" }];  // 2026-12-05 15:35 UTC

test("the two known stops (Axar.az, dunya — owner: «Dayansın») with an empty memory → ::warning, still in the report, no message, the job is green", () => {
  const r = QH.ytDayanma([AXAR, DUNYA], NOW, new Set());
  assert.equal(r.qirmizi, false);
  assert.deepEqual(r.sahibe, []);
  for (const l of r.log) assert.match(l, /^::warning::YouTube: «(kanal:Axar\.az|dunya)» dayandırılıb/);
  const t = r.L.join("\n");
  assert.match(t, /\*\*YouTube: «kanal:Axar\.az» DAYANDIRILIB\*\* \(12-01 22:37\)/);
  assert.match(t, /\*\*YouTube: «dunya» DAYANDIRILIB\*\*.*Sahibə əvvəl xəbər verilib: iş qırmızı olmur, təkrar yazılmır\./);
});

test("32-hour gap between reports (12-04 05:34 → 12-05 13:44): a stop from 25 hours before the second run is red; on the next run it is ::warning", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "dayanma-")), fayl = path.join(dir, ".qaynar-hesabat", "dayanma.json");
  const ilk = Date.parse("2026-12-04T05:34:00Z"), ikinci = Date.parse("2026-12-05T13:44:00Z"), ucuncu = Date.parse("2026-12-06T13:57:00Z");
  const yeni = ["x", { t: ikinci / 1000 - 25 * 3600, sebeb: "video silinib", v: "xX05" }];   // 12-04 12:44 — iki işin arasında
  assert.ok(yeni[1].t * 1000 > ilk, "dayanma birinci işdən sonradır");
  // 1-ci iş: dayanma hələ yoxdur.
  let r = QH.ytDayanma([AXAR], ilk, QH.dayanmaOxu(fayl));
  assert.equal(r.qirmizi, false);
  QH.dayanmaYaz(r.yaddas, fayl);
  // 2-ci iş (32 saat sonra): dayanma 25 saatlıqdır, sahibə xəbər verilməyib → qırmızı.
  r = QH.ytDayanma([AXAR, yeni], ikinci, QH.dayanmaOxu(fayl));
  assert.equal(r.qirmizi, true);
  assert.equal(r.sahibe.length, 1);
  assert.match(r.sahibe[0], /YouTube: «x» videoları avtomatik DAYANDIRILDI/);
  assert.deepEqual(r.log.map(l => l.slice(0, 11)), ["::warning::", "::error::Yo"]);
  QH.dayanmaYaz(r.yaddas, fayl);
  // 3-cü iş: həmin dayanma artıq xəbər verilib → ::warning, yaşıl.
  r = QH.ytDayanma([AXAR, DUNYA, yeni], ucuncu, QH.dayanmaOxu(fayl));
  assert.equal(r.qirmizi, false);
  assert.deepEqual(r.sahibe, []);
  assert.ok(r.log.every(l => l.startsWith("::warning::")), r.log.join("\n"));
  assert.deepEqual(JSON.parse(fs.readFileSync(fayl, "utf8")).bildirilib, ["1796150226", String(yeni[1].t)]);
});

test("memory lost (no cache): a stop older than 72 hours counts as reported, a younger one is red", () => {
  const d = saat => [["hesab", { t: NOW / 1000 - saat * 3600, sebeb: "rədd", v: "h1" }]];
  assert.equal(QH.KOHNE_DAYANMA_S, 72 * 3600);
  assert.equal(QH.ytDayanma(d(71), NOW, new Set()).qirmizi, true);
  assert.equal(QH.ytDayanma(d(72), NOW, new Set()).qirmizi, false);
  assert.deepEqual(QH.dayanmaOxu(path.join(os.tmpdir(), "yoxdur-dayanma", "dayanma.json")), new Set());
  const bos = QH.ytDayanma([], NOW, new Set());
  assert.equal(bos.qirmizi, false);
  assert.deepEqual(bos.log, []);
});
