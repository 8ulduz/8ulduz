"use strict";
// Sahibin sildiyi video (video-silinib.json) və köhnə hadisə qapısı (sahib, 2026-12-09: «yük maşını» videosu).
const test = require("node:test"), assert = require("node:assert");
const fs = require("fs"), os = require("os"), path = require("path");
const T = require("../.github/scripts/video-tekrar.cjs");

const yuk = { id: "660b24c814c87eea", tur: "kanal", source: "Oxu.az", title: "Bakıda yük maşınının yaratdığı dalğa hasarı uçurub",
  text: "Bakı şəhəri Buzovna qəsəbəsində yağışdan sonra su basmış ərazidə yük maşınının təhlükəli hərəkəti kameraya düşüb.",
  url: "https://www.instagram.com/reel/Dgs4b1WIPhH/", publishedAt: "2026-12-08T20:39:02Z" };
const now = Date.parse("2026-12-09T04:19:39Z");

test("silinib: repodakı siyahıda yük maşını videosu var, nömrə, ünvan və eyni hadisə tutulur", () => {
  const L = T.silinibOxu({});
  assert.ok(L.some(o => o.id === "660b24c814c87eea"));
  assert.match(T.silinibTekrar({ id: "660b24c814c87eea", title: "başqa" }, L, now), /sahib bu videonu silib/);
  assert.match(T.silinibTekrar({ id: "yeni", title: "Başqa başlıq", url: "https://instagram.com/reel/Dgs4b1WIPhH?igsh=1" }, L, now), /mənbə videosunu silib/);
  assert.match(T.silinibTekrar({ id: "r", title: "Buzovnada küçəni su basdı, kamaz hasarı uçurdu" }, L, now), /hadisəsidir/);
  assert.equal(T.silinibTekrar({ id: "y", title: "Buzovnada yanğın baş verib" }, L, now), "");
  assert.equal(T.silinibTekrar({ id: "l", title: "Lənkəranda maşın hasara çırpıldı" }, L, now), "");
  // Hadisə uyğunluğu 14 gündən sonra düşür, nömrə qalır.
  const gec = now + 20 * 86400e3;
  assert.equal(T.silinibTekrar({ id: "r", title: "Buzovnada küçəni su basdı, kamaz hasarı uçurdu" }, L, gec), "");
  assert.match(T.silinibTekrar({ id: "660b24c814c87eea", title: "x" }, L, gec), /silib/);
});

test("silinib: platformaTekrar (bütün şəbəkələrin ümumi təkrar yoxlaması) siyahıya baxır; VIDEO_SILINIB=0 söndürür", () => {
  assert.match(T.platformaTekrar({ id: "660b24c814c87eea", title: "a" }, [], now, {}), /silib/);
  assert.equal(T.platformaTekrar({ id: "660b24c814c87eea", title: "a" }, [], now, { VIDEO_SILINIB: "0" }), "");
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "sil-")), f = path.join(d, "s.json");
  fs.writeFileSync(f, "pozuq");
  assert.equal(T.platformaTekrar({ id: "660b24c814c87eea", title: "a" }, [], now, { VIDEO_SILINIB_FAYL: f }), "");
});

test("köhnə hadisə: başqa sayt bir gün əvvəl veribsə avtomatik video getmir; sahibinki və hava keçir", () => {
  const videolar = [{ id: "9f83104f6530e31d", channel: "Report.az", title: "Buzovnada küçəni su basdı, kamaz hasarı uçurdu", publishedAt: "2026-12-08T09:07:11+00:00" }];
  const r = T.kohneRedd(yuk, { videolar, now, env: {} });
  assert.match(r, /köhnə hadisə — ilk dəfə 1152 dəq əvvəl çıxıb \(Report\.az/);
  // Lent olmasa da öz dərc vaxtı 7,7 saatdır.
  assert.match(T.kohneRedd(yuk, { now, env: {} }), /461 dəq.*\(Oxu\.az\)/);
  assert.equal(T.kohneRedd({ ...yuk, sahib: { id: 1 } }, { videolar, now, env: {} }), "");
  assert.equal(T.kohneRedd({ ...yuk, tur: "hava" }, { videolar, now, env: {} }), "");
  assert.equal(T.kohneRedd(yuk, { videolar, now, env: { VIDEO_KOHNE_DEQ: "0" } }), "");
  assert.equal(T.kohneRedd(yuk, { videolar, now, env: { VIDEO_KOHNE_DEQ: "1440" } }), "");
});

test("köhnə hadisə: təzə xəbər keçir, başqa hadisə ilk görünməni dəyişmir", () => {
  const taze = { ...yuk, id: "t", publishedAt: "2026-12-09T04:00:00Z" };
  const articles = [{ id: "a", source: "Lent", title: "Buzovnada yanğın baş verib", publishedAt: "2026-12-08T01:00:00Z" }];
  assert.equal(T.kohneRedd(taze, { articles, now, env: {} }), "");
  const ilk = T.ilkGorunme(taze, { articles: [...articles, { id: "b", source: "News24.az", title: "Biləcəridə yağış suyu hasarı aşırdı - VİDEO", summary: "Bakının Buzovna qəsəbəsində güclü yağış nəticəsində hasar aşıb.", publishedAt: "2026-12-08T19:24:00Z" }] });
  assert.equal(ilk.menbe, "News24.az");
});
