// Sahib, 2026-12-03 (koordinator vasitəsilə): «uşaq niyə buraxılmır? türkiyə videoları az olmalıdır axı və ilk də olmalı deyil. əsas
// azərbaycan deyilmi».
//   1) Muş və Qarlı küçə — sahibin seçimi, səhnələr zərərsizdir (Decision balları 0,46–0,50 ≥ 0,45). Yalnız bu iki elementdə «sahibIcaze»:
//      Decision-un azyaşlı sərhədi 0,60. Gemini-nin kadr hökmü (usaq_zorakiliq, cilpaq, qan) və 0,60-dan yuxarı bal yenə rədd; avtomatik
//      seçimdə qapı eynidir.
//   2) Bakı gününün ilk videosu Türkiyə olmur; iki Türkiyə videosu arasında ən azı bir Azərbaycan videosu (bütün yollar, sahibin növbəsi də).
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs"), os = require("os"), path = require("path");
const QD = require("../.github/scripts/qadaga.cjs");
const M = require("../.github/scripts/video-menbe.cjs");
const VQ = require("../.github/scripts/video-qayda.cjs");
const VD = require("../.github/scripts/video-dunya.cjs");
const SV = require("../.github/scripts/sosial-video.cjs");

const MUS = "2127752929318993967", QAR = "2127422874570874967", PUMA = "2127731435633311882";
// Decision API: hər şəklə eyni bal.
const decision = (usaq, cilpaq = 0.05, usaqVar = 0.95) => async url => (/decisions/.test(url) ? { ok: true, json: async () => ({ answers: { usaq: { noul: usaq }, cilpaq: { noul: cilpaq }, usaq_var: { noul: usaqVar } } }) } : { ok: false, json: async () => ({}) });

test("Decision: the child rule needs a confirmed child and high harm (sahib, 2026-12-07); the owner's permitted items get 0.85; nudity and a lower override are unchanged", async () => {
  assert.equal(QD.hedd("usaq", {}), 0.75);
  assert.equal(QD.hedd("usaq", { QADAGA_SAHIB_ICAZE: "1" }), 0.85);
  assert.equal(QD.hedd("cilpaq", { QADAGA_SAHIB_ICAZE: "1" }), 0.45, "çılpaqlıq həddi dəyişmir");
  assert.equal(QD.hedd("usaq", { QADAGA_SAHIB_ICAZE: "1", QADAGA_USAQ: "0.3" }), 0.3, "sərtləşdirmə üstündür");
  const j = [Buffer.from("jpg")], jj = [Buffer.from("a"), Buffer.from("b")], env = { GEMINI_API_KEY: "g" };
  // Muşun balı (0,47) artıq heç yerdə rədd deyil; iki kadrda 0,8 (uşaq təsdiqli) — adi yolda rədd, icazəli elementdə (0,85) keçir.
  assert.equal((await QD.sekiller(j, { env, fetch: decision(0.47) })).ok, true);
  assert.match((await QD.sekiller(jj, { env, fetch: decision(0.8) })).dayan, /2 kadrda/);
  assert.equal((await QD.sekiller(jj, { env: { ...env, QADAGA_SAHIB_ICAZE: "1" }, fetch: decision(0.8) })).ok, true);
  assert.match((await QD.sekiller(jj, { env: { ...env, QADAGA_SAHIB_ICAZE: "1" }, fetch: decision(0.88) })).dayan, /azyaşlıya zorakılıq/);
  // Uşaq yoxdursa (usaq_var aşağı) yüksək zərər balı da rədd etmir.
  assert.equal((await QD.sekiller(jj, { env, fetch: decision(0.95, 0.05, 0.1) })).ok, true);
  assert.match((await QD.sekiller(j, { env: { ...env, QADAGA_SAHIB_ICAZE: "1" }, fetch: decision(0.1, 0.5) })).dayan, /çılpaqlıq/);
});

test("the permission comes from .github/video-sahib.json itself (Muş, Qarlı küçə) — not from what xeber.json claims; both are back in the queue without «dayan»", () => {
  assert.equal(QD.sahibIcazesi({ sahibId: MUS }), true);
  assert.equal(QD.sahibIcazesi({ sahib: QAR }), true);
  assert.equal(QD.sahibIcazesi({ sahibId: PUMA }), false);
  assert.equal(QD.sahibIcazesi({ sahibId: "999999999999", sahibIcaze: true }), false, "xeber.json-un öz sözü yetmir");
  assert.equal(QD.sahibIcazesi({}), false);
  const items = VD.sahibOxu(), m = items.find(x => x.id === MUS), q = items.find(x => x.id === QAR);
  assert.deepEqual([m.dayan, m.sahibIcaze, q.sahibIcaze], [undefined, true, true]);
  assert.deepEqual(items.filter(x => x.sahibIcaze).map(x => x.id).sort(), [MUS, QAR].sort(), "yalnız bu iki element");
  // Qarlı küçə 3 cəhddən sonra rədd idi, Muş 1/3 — tekrar qeydi sıfırlayır.
  const t0 = Math.floor(Date.parse("2026-12-02T06:15:29Z") / 1000);
  assert.equal(VD.sahibNovbe({ sq: { [QAR]: { n: 3, t: t0 } } }, Date.parse("2026-12-03T07:00:00Z"), { items: [q] }).item?.id, QAR);
});

test("with the permission Decision passes, but Gemini's own frame verdict still stops the video (child violence, nudity, blood)", async () => {
  const gem = verdict => async (url, o = {}) => {
    if (/decisions/.test(url)) return { ok: true, json: async () => ({ answers: { usaq: { noul: 0.47 }, cilpaq: { noul: 0.05 } } }) };
    if (/models\?pageSize/.test(url)) return { ok: true, json: async () => ({ models: [{ name: "models/gemini-3.5-flash-lite", supportedGenerationMethods: ["generateContent"] }] }) };
    return { ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text: JSON.stringify({ gorunur: true, qan: false, cilpaq: false, usaq: false, usaq_zorakiliq: false, yayim: false, ...verdict }) }] } }] }) };
  };
  const env = { GEMINI_API_KEY: "g", VIDEO_GEMINI_WAIT_MS: "0", QADAGA_SAHIB_ICAZE: "1", VIDEO_BIRGE: "0" };
  for (const [v, re] of [[{ usaq_zorakiliq: true, usaq_var: true }, /azyaşlıya zorakılıq/], [{ cilpaq: true }, /çılpaqlıq/], [{ qan: true }, /qan/]]) {
    const r = await M.kadrSor("Sual.", [Buffer.from("jpg")], { env, fetch: gem(v), log: () => {} });
    assert.match(VQ.kadrHokmu(r.j), re, JSON.stringify(v));
  }
  const ok = await M.kadrSor("Sual.", [Buffer.from("jpg")], { env, fetch: gem({}), log: () => {} });
  assert.equal(VQ.kadrHokmu(ok.j), "", "zərərsiz səhnə keçir");
  // İcazəsiz (avtomatik yol): tək kadrda 0,47 artıq rədd deyil (sahib, 2026-12-07) — Gemini-nin hökmü həlledicidir.
  const adi = await M.kadrSor("Sual.", [Buffer.from("jpg")], { env: { ...env, QADAGA_SAHIB_ICAZE: undefined }, fetch: gem({}), log: () => {} });
  assert.equal(VQ.kadrHokmu(adi.j), "");
});

test("the X path raises the limit only for a permitted item (frame check and the final gate read the item itself)", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "icaze-")), file = path.join(dir, "reels.json"), seen = [];
  fs.writeFileSync(file, JSON.stringify({ items: [] }));
  const run = sahib => VD.xHazirla({ now: Date.parse("2026-12-03T07:00:00Z"), state: {}, env: { GEMINI_API_KEY: "g", VIDEO_YAZI: "1", X_ESLI_GOZLE_MS: "0" }, policy: () => false, dir, log: () => {}, file, sahib,
    deps: { xEsli: async () => "", indir: async (u, f) => (fs.writeFileSync(f, "x"), ""), yaz: () => ({ audio: true, soz: 0, nitq_s: 0 }), erkenRedd: () => "", isti: () => [],
      xMetn: async () => ({ text: "Mətn. İkinci cümlə.", title: "Başlıq" }), kadrYoxla: async (o, k) => { seen.push(k.env.QADAGA_SAHIB_ICAZE); return { dayan: "sınaq" }; } } });
  const items = VD.sahibOxu();
  await run(items.find(x => x.id === MUS));
  await run(items.find(x => x.id === PUMA));
  assert.deepEqual(seen, ["1", undefined]);
  const vo = fs.readFileSync(path.join(__dirname, "../.github/scripts/video-ortuk.cjs"), "utf8");
  assert.match(vo, /const icaze = QD\.sahibIcazesi\(xj\);/);
  assert.match(vo, /sekiller\(jpg, \{ env: icaze \? \{ \.\.\.process\.env, QADAGA_SAHIB_ICAZE: "1" \} : process\.env, qan: true \}\)/);
});

test("Türkiye order: not the first video of the Baku day; at least one Azerbaijan video since the last Türkiye video; weather, world, X and account videos do not count as Azerbaijan", () => {
  const now = Date.parse("2026-12-03T10:00:00Z"), s = now / 1000, gb = Date.parse("2026-12-02T20:00:00Z") / 1000;
  const p = (t, o) => ({ [t]: { n: ["instagram"], ...o } });
  assert.equal(SV.turkiyeSira({}, now), "Bakı gününün ilk videosu Türkiyə ola bilməz");
  assert.equal(SV.turkiyeSira({ pn: p(gb - 60, { tur: "xeber" }) }, now), "Bakı gününün ilk videosu Türkiyə ola bilməz", "dünənki sayılmır");
  assert.equal(SV.turkiyeSira({ pn: p(s - 900, { tur: "dunya" }) }, now), "bu gün hələ Azərbaycan videosu getməyib — Türkiyə ondan sonra");
  assert.equal(SV.turkiyeSira({ pn: p(s - 900, { tur: "xeber" }) }, now), "");
  assert.equal(SV.turkiyeSira({ pn: p(s - 900, { tur: "kanal" }) }, now), "");
  assert.equal(SV.turkiyeSira({ pn: { ...p(s - 900, { tur: "xeber" }), ...p(s - 600, { tur: "x", tr: 1 }) } }, now), "son Türkiyə videosundan sonra hələ Azərbaycan videosu getməyib");
  assert.equal(SV.turkiyeSira({ pn: { ...p(s - 900, { tur: "xeber" }), ...p(s - 600, { tur: "x", tr: 1 }), ...p(s - 300, { tur: "hava" }) } }, now), "son Türkiyə videosundan sonra hələ Azərbaycan videosu getməyib", "hava Azərbaycan sayılmır");
  assert.equal(SV.turkiyeSira({ pn: { ...p(s - 900, { tur: "xeber" }), ...p(s - 600, { tur: "x", tr: 1 }), ...p(s - 300, { tur: "xeber" }) } }, now), "");
  assert.equal(SV.turkiyeSira({ pn: { ...p(s - 900, { tur: "xeber", tr: 1 }) } }, now), "son Türkiyə videosundan sonra hələ Azərbaycan videosu getməyib", "Türkiyə haqqında xəbər Azərbaycan sayılmır");
  // Paylaşılmayan sayılmır; seçilib nəticəsi gözlənən (sn) Azərbaycan videosu sayılır.
  assert.equal(SV.turkiyeSira({ pn: { [s - 900]: { n: [], tur: "xeber" } } }, now), "Bakı gününün ilk videosu Türkiyə ola bilməz");
  assert.equal(SV.turkiyeSira({ sn: { [s - 120]: { tur: "xeber" } } }, now), "");
  // turkiyeRedd: sıra rəddi «sira» ilə (gözləmə); pay dolubsa pay səbəbi; əl ilə seçim keçir; söndürmə.
  const x = { id: "a", tur: "dunya", title: "İstanbulda yanğın baş verib" };
  const r = SV.turkiyeRedd(x, {}, now, {});
  assert.deepEqual([r.tr, r.sira], [true, true]);
  assert.equal(r.redd, "Türkiyə sırası: Bakı gününün ilk videosu Türkiyə ola bilməz (mətndə «istanbul»)");
  assert.match(SV.turkiyeRedd(x, { pn: { ...p(s - 900, { tur: "xeber" }), ...p(s - 600, { tr: 1, tur: "x" }), ...p(s - 300, { tur: "xeber" }) } }, now, {}).redd, /^Türkiyə payı: bu gün 1/);
  assert.equal(SV.turkiyeRedd(x, {}, now, { VIDEO_XEBER: "abc" }).redd, "");
  assert.equal(SV.turkiyeRedd(x, {}, now, { VIDEO_TURKIYE: "0" }).tr, false);
  assert.equal(SV.turkiyeRedd({ ...x, title: "Bakıda yanğın" }, {}, now, {}).redd, "", "Türkiyə deyilsə sıra yoxdur");
});

test("owner's queue: a Türkiye item (Muş) is skipped while the order does not allow it — the next item goes, the wait is not a failed attempt", async () => {
  const now = Date.parse("2026-12-03T10:00:00Z"), items = VD.sahibOxu().filter(x => [MUS, PUMA].includes(x.id));
  const n = VD.sahibNovbe({}, now, { items, trSira: "Bakı gününün ilk videosu Türkiyə ola bilməz" });
  assert.equal(n.item?.id, PUMA);
  const yalniz = VD.sahibNovbe({}, now, { items: [items.find(x => x.id === MUS)], trSira: "Bakı gününün ilk videosu Türkiyə ola bilməz" });
  assert.equal(yalniz.item, null);
  assert.match(yalniz.sebeb, new RegExp(`${MUS}: Türkiyə sırası — Bakı gününün ilk videosu`));
  assert.equal(VD.sahibNovbe({}, now, { items: [items.find(x => x.id === MUS)] }).item?.id, MUS, "sıra olanda gedir");
  // sahibSec sıranı özü hesablayır (boş gün — Muş seçilmir).
  const secilen = [];
  await SV.sahibSec({ now, state: SV.readState("/yoxdur", now), env: {}, policy: () => "", dir: os.tmpdir(), log: () => {}, post: false, hazirla: async () => null,
    novbe: (st, t, o) => { secilen.push(o.trSira); return { item: null, qalan: 0, sebeb: "" }; } });
  assert.equal(secilen[0], "Bakı gününün ilk videosu Türkiyə ola bilməz");
  // Sonrakı qapıda (ortukluSec) sıra rəddi gözləmədir: cəhd sayılmır.
  const st = {}, logs = [];
  SV.sahibXeta(st, MUS, "Türkiyə sırası: …", now, s => logs.push(s), { sira: true });
  assert.equal(st.sq[MUS].n, undefined);
  assert.match(logs[0], /müvəqqəti xəta \(cəhd sayılmır\)/);
});
