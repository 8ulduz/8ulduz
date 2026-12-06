// Futbol nəticəsi = bütün qollar (sahib, 2026-11-29: «qarabağ 5 oyun sonra qələbə qazandı videosunda sumqayıtın qolu göstərilir.
// Məntiqsizdir axı… futbolda nəticə haqqında videolarda bütün qollar verilsin»; başlıq klipə uyğunlaşdırılmır; yalnız eyni matçın real
// görüntüsü). .github/scripts/video-futbol.cjs. Şəbəkə, Gemini və ffmpeg yoxdur: cavablar və montaj əvəzlənir.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs"), os = require("os"), path = require("path");
const F = require("../.github/scripts/video-futbol.cjs");

// İş 46283197337 (2026-11-29): başlıq «“Qarabağ” 5 oyun sonra qələbə qazandı», hesab 4:2; klip Bizim.Media-nın tək faylı (60052.mp4,
// 11,6 s) — kadrda «Sumqayıt»ın (sarı forma) qol sevinci.
const QARABAG = { id: "q".repeat(16), category: "idman", title: "“Qarabağ” 5 oyun sonra qələbə qazandı", source: "Bizim.Media", sourceUrl: "https://bizim.media/x",
  summary: "Azərbaycan Premyer Liqasının XV turunda «Qarabağ» «Sumqayıt»ı 4:2 hesabı ilə məğlub edib." };
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), "futbol-"));
const klip = (dir, i, kredit) => { const file = `klip-menbe-${i}.mp4`; fs.writeFileSync(path.join(dir, file), "v"); return { file, url: `https://${kredit}/${i}.mp4`, sehife: `https://${kredit}/x`, kredit }; };

test("futbol: a result with a score is recognised (4:2 → 6 goals); kick-off times, dates and other sports are not", () => {
  assert.deepEqual(F.futbolNetice(QARABAG, ""), { ev: 4, qonaq: 2, n: 6, yazi: "4:2" });
  assert.deepEqual(F.hesabOf("«Neftçi» – «Sabah» 1-1 bitdi"), { ev: 1, qonaq: 1, n: 2, yazi: "1-1" });
  assert.equal(F.hesabOf("Matç saat 19:00-da başlayacaq"), null);
  assert.equal(F.hesabOf("Oyun 20:45-də başlayır, «Qarabağ» hazırlaşır"), null);
  assert.equal(F.futbolNetice({ ...QARABAG, category: "siyaset" }, ""), null);
  assert.equal(F.futbolNetice({ ...QARABAG, title: "Basketbol: «Sabah» 89:76 qalib gəldi", summary: "" }, ""), null);
  assert.deepEqual(F.futbolNetice({ ...QARABAG, title: "«Sabah» «Kəpəz»lə heç-heçə oynadı", summary: "Premyer Liqa matçı 0:0 bitib." }, ""), { ev: 0, qonaq: 0, n: 0, yazi: "0:0" });
  assert.deepEqual(F.futbolNetice({ ...QARABAG, title: "“Şamaxı” öz meydanında qələbə qazandı", summary: "Premyer Liqanın XV turunda «Şamaxı» «Qəbələ»ni 2:0 hesabı ilə məğlub edib." }, ""), { ev: 2, qonaq: 0, n: 2, yazi: "2:0" });
  // İş 46052110688: başlıq nəticə deyil (mübahisə), mətndə hesab olsa da — adi qayda.
  assert.equal(F.futbolNetice({ ...QARABAG, title: "Rəşad Sadıqovla Vernidub bir-birinə barmaq silkələdi", summary: "«Qarabağ» – «Zirə» matçı 1:0 hesabı ilə başa çatıb, oyundan sonra məşqçilər mübahisə edib." }, ""), null);
});

test("futbol: goals are merged by the score after each goal, one each; another match of the same team is refused; one clip with exactly n goals (unreadable scoreboard) is the whole match", () => {
  const mac = { ev: 4, qonaq: 2, n: 6 };
  // Qarabağ halı: tək klip, yalnız «Sumqayıt»ın qolu (3:2) — 1/6.
  assert.deepEqual(F.birlesdir([{ j: { bu_mac: true, qollar: [{ t: 4, hesab: "3:2" }] } }], mac), { eksik: [1, 2, 3, 4, 6], var: 1 });
  // Altı qol üç klipdən (icmal + ayrıca qollar), təkrar qol (eyni hesab) bir dəfə, xronoloji sıra.
  const c = [{ j: { bu_mac: true, qollar: [{ t: 3, hesab: "1:0" }, { t: 20, hesab: "1:1" }, { t: 41, hesab: "2:1" }] } },
    { j: { bu_mac: true, qollar: [{ t: 8, hesab: "2:1" }, { t: 15, hesab: "3:1" }] } },
    { j: { bu_mac: true, qollar: [{ t: 2, hesab: "3:2" }, { t: 9, hesab: "4:2" }] } }];
  assert.deepEqual(F.birlesdir(c, mac).plan.map(q => [q.klip, q.hesab]), [[0, "1:0"], [0, "1:1"], [0, "2:1"], [1, "3:1"], [2, "3:2"], [2, "4:2"]]);
  // Eyni komandanın başqa matçı (Gemini: bu matç deyil) — qolları sayılmır.
  const basqa = [{ j: { bu_mac: false, sebeb: "tabloda «Qarabağ» – «Neftçi» 1:0, başqa matç", qollar: [{ t: 3, hesab: "1:0" }] } }, ...c.slice(1)];
  assert.deepEqual(F.birlesdir(basqa, mac), { eksik: [1, 2], var: 4 });
  assert.deepEqual(F.birlesdir([{ j: { bu_mac: false, qollar: Array.from({ length: 6 }, (_, i) => ({ t: i * 5, hesab: "" })) } }], mac).var, 0);
  // Tablo oxunmur, amma bir klipdə düz 6 qol (icmal): klipin öz sırası.
  assert.equal(F.birlesdir([{ j: { bu_mac: true, qollar: [30, 5, 12, 50, 41, 22].map(t => ({ t, hesab: "" })) } }], mac).plan.map(q => q.t).join(","), "5,12,22,30,41,50");
  // Hesabdan kənar və mənasız hesablar atılır.
  assert.deepEqual(F.birlesdir([{ j: { bu_mac: true, qollar: [{ t: 1, hesab: "5:0" }, { t: 2, hesab: "0:0" }, { t: -1, hesab: "1:0" }] } }], mac), { eksik: [1, 2, 3, 4, 5, 6], var: 0 });
});

test("futbol: the same match's pages in the feed (outside the event group) are searched too — both team names, video or goals in the title, within 36 h; another match of the same team is not", async () => {
  const a = { ...QARABAG, id: "a38af8b9e3bda445", publishedAt: "2026-11-29T15:36:20Z", sourceUrl: "https://konkret.az/qarabag-5-oyun-sonra-qelebe-qazandi/",
    summary: "Azərbaycan Premyer Liqasının XV turunda «Qarabağ» «Sumqayıt»ı 4:2 hesabı ilə məğlub edib.",
    alts: [{ source: "Bizim.Media", sourceUrl: "https://bizim.media/az/idman/650308/qarabag-5-oyundan-sonra-qelebe-qazandi-video/", title: "“Qarabağ” 5 oyundan sonra qələbə qazandı - Video" }] };
  assert.deepEqual(F.komandalar(a), ["qarabağ", "sumqayıt"]);
  // Lentin real sətirləri (data/arxiv/idman.json, 2026-11-29).
  const lent = [
    { id: "1e64171dde7e7af3", category: "idman", publishedAt: "2026-11-29T15:23:32Z", title: "“Qarabağ” - “Sumqayıt” matçında vurulan 6 qol - Video", source: "Qol.az", sourceUrl: "https://qol.az/news/233726-qarabag-sumqayit-matcinda-vurulan-6-qol-video" },
    { id: "138537f1e2732e1e", category: "idman", publishedAt: "2026-11-29T13:48:00Z", title: "\"Qarabağ\" - \"Sumqayıt\" matçında 6-cı qol - Yenilənir", source: "Qol.az", sourceUrl: "https://qol.az/news/233701-qarabag-sumqayit-matcinda-6-ci-qol-yenilenir" },
    { id: "1219c4a085eb5d7c", category: "idman", publishedAt: "2026-11-29T10:53:00Z", title: "\"Qarabağ\" - \"Sumqayıt\": Heyətlər", source: "Qol.az", sourceUrl: "https://qol.az/news/233716-qarabag-sumqayit-heyetler" },
    { id: "x1", category: "idman", publishedAt: "2026-11-22T15:00:00Z", title: "“Qarabağ” - “Sumqayıt” matçında vurulan qollar - Video", source: "Qol.az", sourceUrl: "https://qol.az/news/kohne" },
    { id: "x2", category: "idman", publishedAt: "2026-11-29T15:00:00Z", title: "“Qarabağ” - “Neftçi” matçının qolları - Video", source: "Qol.az", sourceUrl: "https://qol.az/news/neftci" },
    { id: "6ab1338b43d5aac2", category: "idman", publishedAt: "2026-11-29T15:07:05Z", title: "«Qarabağ» «Sumqayıt»ı 4:2 hesabı ilə məğlub edib", source: "8ULDUZ", sourceUrl: "https://8ulduz.az/xeber/6ab1338b43d5aac2/" },
    { id: a.id, category: "idman", title: a.title, source: "Konkret.az", sourceUrl: a.sourceUrl }];
  assert.deepEqual(F.macSehifeleri(a, lent).map(z => z.sourceUrl), [lent[0].sourceUrl, lent[1].sourceUrl]);
  // qollar: əlavə səhifələr menbeVideo-ya alts-ın önündə gedir.
  const dir = tmp(), logs = [];
  let alts = null;
  await F.qollar({ a, mac: { ...F.futbolNetice(a, ""), basliq: a.title }, page: "", mv: klip(dir, 0, "Bizim.Media"), dir, env: { GEMINI_API_KEY: "g" }, log: s => logs.push(s), articles: lent,
    menbe: async x => { alts = x.alts.map(z => z.source); return []; }, deps: { qolSor: async () => ({ j: { bu_mac: true, qollar: [{ t: 4, hesab: "0:1" }] } }), montaj: () => assert.fail() } });
  assert.deepEqual(alts, ["Qol.az", "Qol.az", "Bizim.Media"]);
  assert.ok(logs.some(s => /futbol: lentdə eyni matçın 2 səhifəsi də — Qol\.az, Qol\.az/.test(s)), logs.join("\n"));
  // Komanda adları tapılmırsa (dırnaq yoxdur) — əlavə səhifə yoxdur.
  assert.deepEqual(F.macSehifeleri({ ...a, title: "Qarabağ qalib gəldi", summary: "" }, lent), []);
});

test("futbol: each goal's moment fits 180 s — 5 s before, 2 after; shortened (never dropped) when the goals don't fit", () => {
  const plan = Array.from({ length: 6 }, (_, i) => ({ klip: 0, t: 10 + i * 20 }));
  const p = F.parcalar(plan, () => 200);
  assert.deepEqual(p.map(q => [q.ss, q.to]).slice(0, 2), [[5, 12], [25, 32]]);
  // 30 qol (7 s-lik an 210 s edər) 180 s-ə sığmır: an qısalır, qol atılmır.
  const on = F.parcalar(Array.from({ length: 30 }, (_, i) => ({ klip: 0, t: 10 + i * 20 })), () => 700);
  assert.equal(on.length, 30, "qol atılmır");
  assert.ok(on.reduce((s, q) => s + q.to - q.ss, 0) <= 180 && on[0].ss < 10 && on[0].to > 10 && on[0].to - on[0].ss < 7, JSON.stringify(on.slice(0, 2)));
  assert.equal(F.parcalar(Array.from({ length: 80 }, (_, i) => ({ klip: 0, t: 10 + i * 20 })), () => 2000), null, "80 qol (ən qısası 2,5 s — 200 s) sığmır");
  assert.equal(F.MAX_S, 180);
});

test("futbol: the real case (run 46283197337) — one clip with only the opponent's goal → no video, the reason is logged; all 6 goals from the event's pages → a chronological cut", async () => {
  const mac = { ...F.futbolNetice(QARABAG, ""), basliq: QARABAG.title };
  // (a) Yalnız Bizim.Media-nın klipi (rəqibin qolu), başqa mənbədə video yoxdur → video hazırlanmır.
  let dir = tmp(), logs = [];
  const mv = klip(dir, 0, "Bizim.Media");
  let r = await F.qollar({ a: QARABAG, mac, page: "", mv, dir, env: { GEMINI_API_KEY: "g" }, log: s => logs.push(s), menbe: async () => [],
    deps: { qolSor: async () => ({ j: { bu_mac: true, qollar: [{ t: 4.2, hesab: "3:2", komanda: "Sumqayıt" }] } }), montaj: () => assert.fail("montaj olmamalı") } });
  assert.match(r.redd, /futbol nəticəsi 4:2: bütün qollar yığılmadı — 1\/6 qol \(1 klip; çatmayan: 1-ci, 2-ci, 3-ci, 4-ci, 6-ci\) — sahib: «bütün qollar verilsin»/);
  assert.ok(logs.some(s => /futbol: Bizim\.Media — 1 qol \(3:2\)/.test(s)), logs.join("\n"));
  // (b) Eyni hadisənin səhifələrində: başqa matçın klipi (rədd), icmal (4 qol), son iki qolun klipi → 6/6, montaj.
  dir = tmp(); logs = [];
  const mv2 = klip(dir, 0, "Bizim.Media"), diger = [klip(dir, 1, "Report"), klip(dir, 2, "Oxu.az"), klip(dir, 3, "APA")];
  const cavab = { "klip-menbe-0.mp4": { bu_mac: true, qollar: [{ t: 4.2, hesab: "3:2" }] }, "klip-menbe-1.mp4": { bu_mac: false, sebeb: "«Qarabağ» – «Neftçi», başqa matç", qollar: [{ t: 3, hesab: "1:0" }] },
    "klip-menbe-2.mp4": { bu_mac: true, qollar: [{ t: 6, hesab: "1:0" }, { t: 21, hesab: "1:1" }, { t: 33, hesab: "2:1" }, { t: 47, hesab: "3:1" }] }, "klip-menbe-3.mp4": { bu_mac: true, qollar: [{ t: 5, hesab: "4:2" }] } };
  let parca = null;
  r = await F.qollar({ a: QARABAG, mac, page: "", mv: mv2, dir, env: { GEMINI_API_KEY: "g" }, log: s => logs.push(s), menbe: async (a, p, o) => (assert.equal(o.hamisi, F.KLIP_MAX), diger),
    deps: { qolSor: async file => ({ j: cavab[path.basename(file)] }), montaj: (p, files, out) => { parca = p.map(q => [path.basename(files[q.klip]), q.hesab]); fs.writeFileSync(out, "v"); } } });
  assert.deepEqual(parca, [["klip-menbe-2.mp4", "1:0"], ["klip-menbe-2.mp4", "1:1"], ["klip-menbe-2.mp4", "2:1"], ["klip-menbe-2.mp4", "3:1"], ["klip-menbe-0.mp4", "3:2"], ["klip-menbe-3.mp4", "4:2"]]);
  assert.deepEqual(r.mv, { file: F.FAYL, url: "https://Oxu.az/2.mp4", sehife: "https://Oxu.az/x", kredit: "Oxu.az, Bizim.Media, APA", futbol: { hesab: "4:2", qol: 6, klip: 3 } });
  assert.ok(logs.some(s => /futbol: Report — bu matç deyil \(«Qarabağ» – «Neftçi», başqa matç\)/.test(s)));
  assert.ok(logs.some(s => /futbol: 4:2 — bütün 6 qol, 3 klipdən/.test(s)));
  assert.ok(!fs.existsSync(path.join(dir, "klip-menbe-1.mp4")), "işlənməyən klip silinir");
});
