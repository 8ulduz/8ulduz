// Sahibin növbəsi (sahib, 2026-12-01: Videolentin 14 «Çox baxılan» videosu — «Bunların hamısına keyfiyyətli video hazırlansın. Əskiksiz
// olmalarına diqqət et. Növbə ilə bütün hesablarda paylaşılar.»): .github/video-sahib.json, video-dunya.cjs sahibNovbe, sosial-video.cjs sahibSec.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs"), path = require("path"), os = require("os");
const VD = require("../.github/scripts/video-dunya.cjs");
const SV = require("../.github/scripts/sosial-video.cjs");
const { dil } = require("../.github/scripts/video-dil.cjs");

const root = path.join(__dirname, "..");
const NOW = Date.UTC(2026, 11, 2, 8, 0);   // 12:00 Bakı
const it = (id, o = {}) => ({ id: String(id), a: "Rainmaker1973", n: "Massimo", u: `https://video.twimg.com/amplify_video/${id}/vid/avc1/480x852/a.mp4?tag=29`, t: "2026-12-01T10:00:00+00:00", v: 50000, m: "maraqli",
  c: "Ağ-qara pişik hündür divara dəfələrlə dırmaşmağa çalışır və sonunda divarın üstünə çıxır.", movzu: "heyvan", dur: 30, ...o });

test("sahib queue file: every item carries what the X path needs, an Azerbaijani neutral explanation, a topic and a length; shipped by the sparse checkout", () => {
  const j = JSON.parse(fs.readFileSync(path.join(root, ".github", "video-sahib.json"), "utf8")), D = dil();
  assert.equal(j.items.length, 31, "14 video + Ms. Rachel (sahibin əvvəlki seçimi, 2026-12-02) + sahibin 2026-12-06 siyahısından 16 video");
  // Ms. Rachel: koordinator altyazılı kadr vərəqini görənə qədər dayandırılıb; başlıqda paylaşımçının çərçivəsi yoxdur.
  const rachel = j.items.find(x => x.id === "2127477400355422401");
  assert.match(rachel.dayan, /kadr vərəqi/);
  assert.doesNotMatch(rachel.c, /islamlaş|xristian fəal/);
  const ids = new Set();
  for (const x of j.items) {
    assert.match(x.id, /^\d{5,25}$/); assert.ok(!ids.has(x.id), `təkrar ${x.id}`); ids.add(x.id);
    assert.match(x.a, /^[A-Za-z0-9_]{1,20}$/);
    assert.match(x.u, /^https:\/\/video\.twimg\.com\/[^\s]+\.mp4(\?[^\s]*)?$/, x.id);
    assert.ok(Number.isFinite(Date.parse(x.t)), x.id);
    assert.ok(Number(D.x.movzular[x.m]) > 0, `${x.id}: X mövzusu ${x.m}`);
    assert.ok(x.c.length >= 40 && x.c.length <= 420, `${x.id}: izah ${x.c.length}`);
    assert.doesNotMatch(x.c, /\b(?:gösteril|edilecek|çektiren|temizlendi|ülkesi|bir usta|ortalık)\b/i, `${x.id}: izah türkcə qalıb`);
    assert.ok(x.movzu, x.id); assert.ok(Number(x.dur) > 0, x.id);
    assert.ok(VD.xBasliq(x.c).length <= 100, `${x.id}: başlıq`);
  }
  // Koordinator: 8 (balıq) və 13 (Muş) Türkiyədir, 12 (baca, özbək usta) deyil.
  const by = Object.fromEntries(j.items.map(x => [x.id, x]));
  assert.equal(by["2127628762195886092"].tr, true); assert.equal(by["2127752929318993967"].tr, true); assert.equal(by["2127724137548329003"].tr, false);
  // Sahibin 2026-12-06 siyahısı (ekran şəkilləri 19–38; koordinator): 19, 20, 22, 25 Türkiyədir, qalanı deyil (türk hesabı paylaşsa da).
  // Türkiyə elementləri dalbadal deyil — gündəlik pay (VIDEO_TURKIYE_GUNDE) onları günlərə paylayır. Hamısı 176 s-ə bütöv sığır (kəsim yox).
  const yeni = j.items.filter(x => /ekran şəkli \d+\./.test(x.qeyd || ""));
  assert.equal(yeni.length, 16);
  const trYeni = new Set(["2129156311875223951", "2128834729830977882", "2128790076159103419", "2128757856010654034"]);
  for (const x of yeni) {
    assert.equal(x.tr, trYeni.has(x.id), `${x.id}: Türkiyə bayrağı`);
    assert.ok(Number(x.dur) <= 176, `${x.id}: ${x.dur} s`);
    assert.ok(!VD.xKesilir(x.c), `${x.id}: başlıq kəsilir`);
  }
  for (let i = 1; i < yeni.length; i++) assert.ok(!(yeni[i].tr && yeni[i - 1].tr), `${yeni[i].id}: Türkiyə dalbadal`);
  // 34 (sürücüsüz taksi): içində başqa şirkətin reklam hissəsi var — sahib, 2026-12-06: «getsin». Növbədədir, dayandırılmayıb,
  // bütöv gedir (kəsilmir); qapılar qalır.
  const taksi = by["2128752881151131809"];
  assert.ok(taksi, "34 növbədədir");
  assert.equal(taksi.dayan, undefined, "34 dayandırılmayıb");
  assert.ok(Number(taksi.dur) <= 176, "34 bütöv sığır");
  assert.equal(VD.sahibNovbe({}, NOW, { items: [taksi], maxS: 176 }).item?.id, taksi.id, "34 seçilə bilir");
  // Növbəyə düşməyənlər: 29 (qan), 35 (döyüş — yaralanma/ölüm anı istisna olunmur), 36 (real görüntü deyil); 31 tapılmadı.
  for (const id of ["2128693273665642773", "2126622854632661149", "2126677540186271991"]) assert.equal(by[id], undefined, id);
  // Dalbadal eyni mövzu yoxdur (faylın sırası).
  for (let i = 1; i < j.items.length; i++) assert.notEqual(j.items[i].movzu, j.items[i - 1].movzu, `${j.items[i].id}: mövzu təkrarı`);
  const yml = fs.readFileSync(path.join(root, ".github", "workflows", "sosial-video.yml"), "utf8");
  assert.equal(yml.split("            .github/video-sahib.json\n").length, 2, "sparse-checkout siyahısında");
  assert.equal(VD.SAHIB, path.join(root, ".github", "video-sahib.json"));
});

test("sahib queue: file order, posted items out, a failed try waits an hour, three failures are final, Turkey cap waits until tomorrow, long clips wait for the montage, no topic twice in a row", () => {
  const items = [it(1, { movzu: "polis" }), it(2, { movzu: "heyvan" }), it(3, { movzu: "heyvan", dur: 88.8 }), it(4, { movzu: "yemek" })];
  const sec = NOW / 1000;
  assert.equal(VD.sahibNovbe({}, NOW, { items }).item.id, "1");
  assert.equal(VD.sahibNovbe({ sq: { 1: { s: 1, t: sec - 60, movzu: "polis" } } }, NOW, { items }).item.id, "2");
  assert.equal(VD.sahibNovbe({ xv: { [VD.xId("1")]: sec } }, NOW, { items }).item.id, "2", "X yolu ilə seçilib (state.xv)");
  // Uğursuz cəhd: bir saat gözləyir, sonra yenidən; 3 cəhddən sonra rədd.
  const st = {};
  assert.equal(VD.sahibRedd(st, "1", "X videosu: ötürülür (kadr: …)", NOW), false);
  assert.equal(VD.sahibNovbe(st, NOW + 10 * 60e3, { items }).item.id, "2");
  assert.equal(VD.sahibNovbe(st, NOW + 61 * 60e3, { items }).item.id, "1");
  VD.sahibRedd(st, "1", "b", NOW); assert.equal(VD.sahibRedd(st, "1", "c", NOW), true);
  assert.equal(VD.sahibNovbe(st, NOW + 5 * 3600e3, { items }).item.id, "2");
  assert.equal(st.sq["1"].sebeb, "c");
  // Türkiyə payı: cəhd sayılmır, bu Bakı günü gözləyir, sabah gedir.
  const tr = {};
  assert.equal(VD.sahibRedd(tr, "1", "Türkiyə payı", NOW, { tr: true }), false);
  assert.equal(tr.sq["1"].n, undefined);
  assert.equal(VD.sahibNovbe(tr, NOW + 3600e3, { items }).item.id, "2");
  assert.equal(VD.sahibNovbe(tr, NOW + 13 * 3600e3, { items }).item.id, "1", "Bakı vaxtı ilə ertəsi gün");
  // Uzun klip: montajın bütöv göstərdiyindən uzundursa gözləyir; mövzu dalbadal təkrarlanmır.
  const st2 = { sq: { 1: { s: 1, t: sec - 60, movzu: "polis" }, 2: { s: 1, t: sec - 30, movzu: "heyvan" } } };
  assert.equal(VD.sahibNovbe(st2, NOW, { items }).item.id, "4", "3 uzundur (88,8 s)");
  assert.equal(VD.sahibNovbe(st2, NOW, { items, maxS: 90 }).item.id, "4", "3 bütöv göstərilə bilər, amma heyvan dalbadal olardı");
  assert.equal(VD.sahibNovbe({ sq: { 1: { s: 1, t: sec, movzu: "polis" } } }, NOW, { items: [items[2]], maxS: 90 }).item.id, "3");
  const bos = VD.sahibNovbe({ sq: { 1: { s: 1, t: sec, movzu: "polis" } } }, NOW, { items: [it(1, { movzu: "polis" }), it(5, { movzu: "polis" })] });
  assert.equal(bos.item, null);
  assert.match(bos.sebeb, /1 video gözləyir — 5: mövzu «polis» — dalbadal getmir/);
  assert.deepEqual(VD.sahibNovbe({}, NOW, { items: [] }), { item: null, qalan: 0, sebeb: "" });
  // dayan: növbədə qalır, sınanmır, cəhd sayılmır.
  const d = VD.sahibNovbe({}, NOW, { items: [it(7, { dayan: "sahibin cavabı gözlənilir" })] });
  assert.deepEqual([d.item, d.qalan], [null, 1]);
  assert.match(d.sebeb, /7: dayandırılıb — sahibin cavabı gözlənilir/);
  // Ms. Rachel dayandırılıb (koordinatorun «aç»ına qədər). Muş artıq dayandırılmayıb — sahib, 2026-12-03: «uşaq niyə buraxılmır?» (sahibIcaze).
  const fayl = JSON.parse(fs.readFileSync(path.join(root, ".github", "video-sahib.json"), "utf8")).items;
  assert.match(fayl.find(x => x.id === "2127477400355422401").dayan, /koordinator/, "Rachel dayandırılıb");
  assert.deepEqual([fayl.find(x => x.id === "2127752929318993967").dayan, fayl.find(x => x.id === "2127752929318993967").sahibIcaze], [undefined, true], "Muş — sahibin icazəsi");
});

test("Siyahıdakı eyni mövzu yalnız arada başqa video dərc ediləndən sonra yenidən seçilir", () => {
  const t = NOW / 1000, items = [it(1), it(2)];
  const state = { sq: { 1: { s: 1, t, movzu: "heyvan" } }, pn: { [t]: { n: ["instagram"] }, [t + 60]: { n: [] } } };
  assert.equal(VD.sahibNovbe(state, NOW + 90000, { items }).item, null);
  state.pn[t + 60] = { n: ["facebook"], tur: "xeber" };
  assert.equal(VD.sahibNovbe(state, NOW + 90000, { items }).item, items[1]);
});

test("sahib queue: the X path takes the item with our explanation even when it is not in data/reels.json — manual arm, second sentence from the frames, old rejection trace not read", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "sahib-")), file = path.join(dir, "reels.json"), logs = [];
  // Siyahıda eyni video türkcə izahla var — növbənin izahı onu əvəz edir; ikinci video siyahıda ümumiyyətlə yoxdur.
  fs.writeFileSync(file, JSON.stringify({ items: [{ ...it("2127752929318993967"), c: "Muş'ta oto galerinin önündeki araçlarla hatıra fotoğrafı çektiren aileye araba hediye edilecek." }] }));
  const D = dil(), gem = async url => (/models\?pageSize/.test(url) ? { ok: true, json: async () => ({ models: [{ name: "models/gemini-3.5-flash-lite", supportedGenerationMethods: ["generateContent"] }] }) }
    : { ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text: "{}" }] } }] }) });
  const kadrEnv = [];
  const run = sahib => VD.xHazirla({ now: NOW, state: {}, env: { GEMINI_API_KEY: "g", VIDEO_GEMINI_WAIT_MS: "0", VIDEO_YAZI: "1", X_ESLI_GOZLE_MS: "0" }, policy: () => false, dir, log: s => logs.push(s), file, sahib,
    deps: { xEsli: async () => "", indir: async (u, f) => (fs.writeFileSync(f, "x"), ""), yaz: () => ({ audio: true, soz: 0, nitq_s: 0 }), erkenRedd: () => "", isti: () => [],
      xMetn: (cc, o) => VD.xMetn(cc, { ...o, fetch: gem, D }), kadrYoxla: async (o, k) => { kadrEnv.push(k.env.VIDEO_IZ); return { ok: true, kadrCumle: "Ailə üzvləri avtomobillərin yanında dayanıb şəkil çəkdirir." }; } } });
  const muş = { ...it("2127752929318993967"), c: "Muşda avtosalonun qarşısındakı maşınlarla xatirə şəkli çəkdirən ailəyə avtomobil hədiyyə ediləcək.", movzu: "gundelik", tr: true, qeyd: "«Kaynak: IG/akhan.auto» örtülsün" };
  const x = await run(muş);
  assert.ok(x, logs.join(" | "));
  assert.equal(x.title, "Muşda avtosalonun qarşısındakı maşınlarla xatirə şəkli çəkdirən ailəyə avtomobil hədiyyə ediləcək");
  assert.equal(x.text, "Muşda avtosalonun qarşısındakı maşınlarla xatirə şəkli çəkdirən ailəyə avtomobil hədiyyə ediləcək. Ailə üzvləri avtomobillərin yanında dayanıb şəkil çəkdirir.");
  assert.deepEqual([x.sahib, x.turkiyeSahib, x.qol, x.sahib_qeyd, x.sourceUrl], ["2127752929318993967", true, "orijinal", "«Kaynak: IG/akhan.auto» örtülsün", "https://x.com/Rainmaker1973/status/2127752929318993967"]);
  assert.deepEqual(kadrEnv, ["0"], "köhnə rədd izi oxunmur");
  assert.ok(logs.some(s => /sahibin növbəsi → Muşda/.test(s)), logs.join(" | "));
  // Siyahıda olmayan video (puma — saytda öz xəbərimiz).
  const puma = { ...it("2127731435633311882"), c: "Pataqoniyanın vəhşi təbiətində Petaka adlı puma görüntülənib.", movzu: "heyvan", m: "maraqli" };
  const p = await run(puma);
  assert.ok(p, logs.join(" | "));
  assert.equal(p.sahib, "2127731435633311882");
  assert.equal(p.turkiyeSahib, undefined);
  // Heyvan profili (cixar) sahibin seçiminə tətbiq olunmur, qan sözü (kenar) isə qalır.
  assert.equal(await run({ ...puma, c: "Pataqoniyada puma ovunu qanlı halda yeyir, kadrlar vəhşi təbiətdə çəkilib." }), null);
});

test("sahib queue: Facebook does not drop the owner's pick for the weak-type gap (it would never reach Facebook); the 24-hour cap stays", () => {
  const sec = NOW / 1000, st = { facebook: { a: sec - 10 * 60 } };
  assert.match(SV.fbNovbe(st, NOW, { tur: "x" }), /zəif növ — ara 40 dəq/);
  assert.equal(SV.fbNovbe(st, NOW, { tur: "x", sahib: "1" }), "");
  const dolu = { facebook: Object.fromEntries(Array.from({ length: 30 }, (_, i) => [`v${i}`, sec - 3600 - i])) };
  assert.match(SV.fbNovbe(dolu, NOW, { tur: "x", sahib: "1" }), /24 saatda 30 Reels/);
});

test("sahib queue: Turkey items count against the daily cap (2 for the owner's pick), an item marked not-Turkey is not counted", () => {
  const gb = Math.floor((NOW + 4 * 3600e3) / 86400e3) * 86400 - 4 * 3600;
  // Hər Türkiyə videosundan sonra Azərbaycan videosu gedib (turkiyeSira keçir) — burada yalnız pay yoxlanır.
  const az = t => ({ [t]: { n: ["instagram"], tur: "xeber" } });
  const bir = { pn: { [gb + 100]: { tr: 1, n: ["instagram"] }, ...az(gb + 150) } }, iki = { pn: { [gb + 100]: { tr: 1, n: ["instagram"] }, [gb + 200]: { tr: 1, n: ["instagram"] }, ...az(gb + 250) } };
  const x = { tur: "x", title: "Muşda ailəyə avtomobil hədiyyə ediləcək", sahib: "2127752929318993967", turkiyeSahib: true, baxis: 474397 };
  assert.equal(SV.turkiyeRedd(x, bir, NOW, {}).redd, "", "sahibin seçimi: ikincisi də gedir");
  assert.match(SV.turkiyeRedd(x, iki, NOW, {}).redd, /Türkiyə payı: bu gün 2/);
  assert.match(SV.turkiyeRedd({ ...x, sahib: undefined }, bir, NOW, {}).redd, /Türkiyə payı/, "adi X videosu: gündə 1");
  const baca = { tur: "x", title: "Özbəkistanlı usta benzinli cihazla bacanı təmizləyib", source: "Kupür Haber (X)", sahib: "2127724137548329003", turkiyeSahib: false };
  assert.deepEqual(SV.turkiyeRedd(baca, iki, NOW, {}), { tr: false, sebeb: "", redd: "" });
});

test("sahib queue: in the automatic pick the item takes the world/X place after Azerbaijani news; a failure is logged as a warning with its reason, a success marks the item", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "sahibsec-")), ilk = JSON.parse(fs.readFileSync(path.join(root, ".github", "video-sahib.json"), "utf8")).items[0];
  const env = { VIDEO_ACAR: "1", MARAQLI_VIDEO: "0", HESAB_VIDEO: "0", X_VIDEO: "0", DUNYA_VIDEO: "0", TELEGRAM_VIDEO: "0", INSTAGRAM_VIDEO: "0" };
  const yox = name => async () => { throw new Error(`${name} soruşulmamalıdır`); };
  const calls = [], logs = [];
  let state = SV.readState("/yoxdur", NOW);
  const xvideo = cavab => async a => { calls.push(a.sahib?.id || "-"); if (a.sahib) { a.log("X videosu: ötürülür (kadr: yad örtük təmizlənmir) — @Rainmaker1973: …"); } return a.sahib ? cavab : null; };
  let x = await SV.sec({ articles: [], env, now: NOW, state, dir, log: s => logs.push(s), xvideo: xvideo(null), kanal: async () => null, hesab: async () => null, dunya: yox("dünya"), maraqli: async () => null });
  assert.equal(x, null);
  assert.equal(calls[0], ilk.id, logs.join(" | "));
  assert.equal(state.sq[ilk.id].n, 1);
  assert.ok(logs.some(s => s.startsWith(`::warning::sahibin növbəsi: ${ilk.id} — alınmadı (1/3), 60 dəq sonra yenidən: X videosu: ötürülür (kadr: yad örtük təmizlənmir)`)), logs.join(" | "));
  // Uğur: element seçildi — «paylaşılır» (sq.p; «getdi» — sq.s — yalnız paylas uğurlu olanda, 2026-12-03), mövzusu yadda qalır.
  state = SV.readState("/yoxdur", NOW); calls.length = 0;
  const out = { id: VD.xId(ilk.id), tur: "x", title: "Polis dronu", text: "Polis dronu.", sahib: ilk.id, menbeVideo: { file: "x.mp4" } };
  x = await SV.sec({ articles: [], env, now: NOW, state, dir, log: () => {}, xvideo: xvideo(out), kanal: async () => null, hesab: async () => null, dunya: yox("dünya"), maraqli: async () => null });
  assert.equal(x.sahib, ilk.id);
  assert.deepEqual([state.sq[ilk.id].s, state.sq[ilk.id].p, state.sq[ilk.id].movzu], [undefined, Math.floor(NOW / 1000), ilk.movzu]);
  assert.ok(state.xv[VD.xId(ilk.id)]);
  // Söndürülüb: SAHIB_NOVBE=0.
  state = SV.readState("/yoxdur", NOW); calls.length = 0;
  await SV.sec({ articles: [], env: { ...env, SAHIB_NOVBE: "0" }, now: NOW, state, dir, log: () => {}, xvideo: xvideo(null), kanal: async () => null, hesab: async () => null, dunya: yox("dünya"), maraqli: async () => null });
  assert.ok(!calls.includes(ilk.id));
  // Ümumi hədd 90 s (sahib, 2026-12-06): montaj 90-a sığmayan klipi də göstərir — sonu saxlanır, başı fasiləyə çəkilir. Sahibin 88,8, 97,7
  // və 103,1 s-lik klipləri növbədə gözləmir; növbə yalnız 180 s-dən (YouTube-un sahib həddi) uzun mənbəni gözlədir.
  const VX = require("../.github/scripts/video-xeber.cjs");
  assert.equal(VX.SAHIB_MAX_S, 176, "3 dəqiqə qaydası: sonluqla 180 s");
  assert.equal(SV.sahibMaxS(), 176);
  for (const d of [88.8, 97.7, 103.1]) assert.ok(d <= SV.sahibMaxS(), String(d));
});

// Koordinator, 2026-12-01: «#1 (97,7 s) və #12 (103,1 s) … kəsmə yoxdur … Facebook-a bu iki klip Reels kimi yox, adi səhifə videosu kimi getsin».
test("Facebook: a finished video longer than the Reels limit (90 s) goes up as a page video (/{page}/videos), a shorter one stays a Reel; VIDEO_FB_UZUN=0 skips it", async () => {
  const env = { FB_PAGE_ID: "111", FB_PAGE_TOKEN: "ACAR-12345678", VIDEO_POLL_MS: "0", VIDEO_FB_WAIT_S: "0", VIDEO_FB_SERH: "0" };
  const calls = [];
  const f = async (u, o = {}) => { calls.push({ u: String(u), body: o.body }); return { ok: true, status: 200, json: async () => (/\/videos$/.test(u) ? { id: "9001" } : /video_reels/.test(u) ? { video_id: "77", success: true } : { success: true }) }; };
  const fb = SV.networks(env).find(n => n.name === "facebook");
  const x = { tur: "x", title: "Ağ-qara pişik hündür divara dəfələrlə dırmaşmağa çalışır", text: "Ağ-qara pişik.", sourceUrl: "https://x.com/a/status/1", duration: 101.4 };
  const logs = [];
  const r = await fb.post(x, Buffer.from("mp4"), f, s => logs.push(s));
  assert.deepEqual([r.ok, r.id, r.link, r.sehife], [true, "9001", "https://www.facebook.com/111/videos/9001", true]);
  assert.equal(calls[0].u, "https://graph-video.facebook.com/v27.0/111/videos");
  assert.ok(calls[0].body instanceof FormData);
  assert.equal(calls[0].body.get("published"), "true");
  assert.ok(calls[0].body.get("source") instanceof Blob);
  assert.ok(!calls.some(c => /video_reels/.test(c.u)));
  assert.ok(logs.some(s => /video 101 s — Reels həddindən \(90 s\) uzundur, səhifə videosu kimi yükləndi/.test(s)), logs.join(" | "));
  calls.length = 0;
  const qisa = await fb.post({ ...x, duration: 58 }, Buffer.from("mp4"), f, () => {});
  assert.equal(qisa.link, "https://www.facebook.com/reel/77");
  assert.ok(calls.some(c => /video_reels/.test(c.u)) && !calls.some(c => /\/videos$/.test(c.u)));
  const fb0 = SV.networks({ ...env, VIDEO_FB_UZUN: "0" }).find(n => n.name === "facebook");
  assert.match((await fb0.post(x, Buffer.from("mp4"), f, () => {})).skip, /səhifə videosu söndürülüb/);
  const sv = fs.readFileSync(path.join(root, ".github", "scripts", "sosial-video.cjs"), "utf8");
  assert.match(sv, /duration: Number\(meta\.duration\) \|\| 0 \}, video, f, log, tekrar\)/, "paylas uzunluğu video.json-dan verir");
});

// Bütöv klip (koordinator, 2026-12-01: «kəsmə yoxdur … axıradək»; audit-sosial #595 — montaj və ortukluSec xeber.json «tam»-ı oxuyur).
test("owner's picks are whole clips: tam: true in xeber.json, speech transcribed and translated over the whole window, frame check over the whole window", async () => {
  const M = require("../.github/scripts/video-menbe.cjs"), VY = require("../.github/scripts/video-yazi.cjs");
  const TAM_S = Number(M.TAM_PENCERE_S) || VY.TERCUME.pencere_s;
  // Kadr yoxlaması: tam klipdə kadrlar { tam: true } ilə və TAM_KADR_SAY qədər.
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "tam-")), arg = [];
  const kadrlar = (f, o) => { arg.push(o); return []; };
  const x = { metn: "paylasim", text: "Bir. İki.", gorunti: true, kadrCumle: true, tam: true, menbeVideo: { file: "menbe.mp4" } };
  assert.deepEqual(await VD.xKadrYoxla(x, { dir, env: { GEMINI_API_KEY: "g" }, log: () => {}, deps: { kadrlar } }), { gec: "kadr yoxdur" });
  await VD.xKadrYoxla({ ...x, tam: undefined }, { dir, env: { GEMINI_API_KEY: "g" }, log: () => {}, deps: { kadrlar } });
  assert.deepEqual(arg, [{ tam: true }, undefined]);
  // Danışığın yazısı və tərcümə pəncərəsi: yaz YAZI_SANIYE = pəncərə; 59 s-dən sonrakı hissə də tərcüməyə düşür.
  const file = path.join(dir, "reels.json"), yazEnv = [], segs = [];
  fs.writeFileSync(file, JSON.stringify({ items: [] }));
  const hisseler = [{ b: 0, s: 30, m: "First part of the speech here." }, { b: 30, s: 58, m: "Second part of the speech here." }, { b: 58, s: 73, m: "Third part said at the very end." }];
  await VD.xHazirla({ now: NOW, state: {}, env: { GEMINI_API_KEY: "g", VIDEO_YAZI: "1", X_ESLI_GOZLE_MS: "0" }, policy: () => false, dir, log: () => {}, file, sahib: { ...it("2127477400355422401"), dur: 74.3 },
    deps: { xEsli: async () => "Ms. Rachel speaks about children and names in the classroom today", indir: async (u, f) => (fs.writeFileSync(f, "x"), ""), isti: () => [], erkenRedd: () => "",
      yaz: (f, o) => { yazEnv.push(o.env.YAZI_SANIYE); return { audio: true, dil: "en", dil_p: 0.99, soz: 20, nitq_s: 70, metn: hisseler.map(h => h.m).join(" "), hisseler }; },
      xMetn: async (cc, o) => { segs.push(o.seqmentler); return { yox: "sınaq" }; } } });
  assert.deepEqual(yazEnv, [String(TAM_S)]);
  assert.equal(segs[0].length, TAM_S > 58 ? 3 : 2);
  if (TAM_S >= 73) assert.equal(segs[0][2].s, 73, "sonuncu hissə kəsilmir");
  // xeber.json-da tam: true (montaj üçün) — növbə və əl ilə X.
  const sv = fs.readFileSync(path.join(root, ".github", "scripts", "video-dunya.cjs"), "utf8");
  assert.match(sv, /\.\.\.\(yid \? \{ qol: "orijinal", tam: true \} : \{\}\)/);
});

// 01.12 axşamı (Mayami, iş 46716919698): Gemini-nin günlük limiti bitmişdi — müvəqqəti xəta sahibin elementini «rədd»ə aparmamalıdır.
// Çiyələk (iş 46715883331): Instagram-a getdi; Facebook «zəif növ — ara 40 dəq», TikTok «düstur», YouTube «ritm 144 dəq» ilə ötürüldü.
test("owner's picks: a temporary failure (Gemini quota, download) is retried without counting; Facebook, YouTube and TikTok do not drop them for the weak-type rules", () => {
  const items = [it(1, { movzu: "polis" }), it(2, { movzu: "heyvan" })], st = {};
  for (let i = 0; i < 5; i++) assert.equal(VD.sahibRedd(st, "1", "X videosu: indi yoxlanmır (Gemini cavab vermir) — @a: …", NOW + i * 3600e3), false);
  assert.equal(st.sq["1"].n, undefined);
  assert.equal(VD.sahibNovbe(st, NOW + 4 * 3600e3 + 10 * 60e3, { items }).item.id, "2", "bir saat gözləyir");
  assert.equal(VD.sahibNovbe(st, NOW + 5 * 3600e3 + 60e3, { items }).item.id, "1", "sonra yenidən — rədd deyil");
  assert.equal(VD.sahibRedd(st, "1", "X videosu: ötürülür (kadr: deyilən hadisə kadrlarda görünmür)", NOW), false);
  assert.equal(st.sq["1"].n, 1, "qapının rəddi sayılır");
  // Facebook: əl ilə X (tam) da aranı gözləmir.
  const sec = NOW / 1000;
  assert.equal(SV.fbNovbe({ facebook: { a: sec - 600 } }, NOW, { tur: "x", tam: true }), "");
  // YouTube: sahibin videosu Azərbaycan pilləsində; TikTok: düsturdan istisna.
  const YT = require("../.github/scripts/youtube.cjs");
  assert.equal(YT.pilleOf({ kind: "x", sahib: 1 }), 1);
  assert.equal(YT.pilleOf({ kind: "x" }), 2);
  const tk = fs.readFileSync(path.join(root, ".github", "scripts", "tiktok.cjs"), "utf8");
  assert.match(tk, /\.includes\(m\.kind\) && !m\.qaynar && !m\.sahib && !m\.sinaq && !opt\.el && env\.TIKTOK_DUSTUR !== "0"/);
});

// 01.12, 19:22 (iş 46721145018): jurnala «bu dövrədə … video alınmadı» yazılırdı, əsl səbəb («kadr cümləsi alınmadı (Gemini cavab vermir)»)
// itirdi — müvəqqəti xəta cəhd kimi sayılırdı.
test("sahib queue: the specific skip line is the reason, not the generic end-of-cycle line; a Gemini outage is not counted", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "sebeb-")), logs = [];
  const state = SV.readState("/yoxdur", NOW), ilk = JSON.parse(fs.readFileSync(path.join(root, ".github", "video-sahib.json"), "utf8")).items[0];
  const hazirla = async a => { a.log("X videosu: ötürülür (kadr: kadr cümləsi alınmadı (Gemini cavab vermir)) — @a: …"); a.log("X videosu: bu dövrədə şərhə yetən faktlı, kadrları yoxlamadan keçən video alınmadı"); return null; };
  assert.equal(await SV.sahibSec({ now: NOW, state, env: {}, policy: () => false, dir, log: s => logs.push(s), post: true, hazirla }), null);
  assert.equal(state.sq[ilk.id].n, undefined, "cəhd sayılmır");
  assert.match(state.sq[ilk.id].gec, /kadr cümləsi alınmadı \(Gemini cavab vermir\)/);
  assert.ok(logs.some(s => /müvəqqəti xəta \(cəhd sayılmır\).*kadr cümləsi alınmadı/.test(s)), logs.join(" | "));
});

// Koordinator, 2026-12-01: Oklahoma (iş 46717757156) YouTube və TikTok-a getmədi (#597-dən əvvəl) — hazır videonu sonradan göndərmə yolu.
test("re-post: video-yeniden.yml takes another run's finished video; YOUTUBE_EL/TIKTOK_EL drop age, rhythm, gap and the TikTok formula but keep the caps", () => {
  const Y = require("../.github/scripts/youtube.cjs"), T = require("../.github/scripts/tiktok.cjs");
  assert.equal(Y.options({ YOUTUBE_EL: "1" }).el, true);
  assert.equal(Y.options({}).el, false);
  assert.equal(T.options({ TIKTOK_EL: "1" }).el, true);
  const yt = fs.readFileSync(path.join(root, ".github", "scripts", "youtube.cjs"), "utf8"), tk = fs.readFileSync(path.join(root, ".github", "scripts", "tiktok.cjs"), "utf8");
  assert.match(yt, /if \(!m\.sinaq && !opt\.el && now - at > opt\.maxAgeH \* 3600e3\)/);
  assert.match(yt, /\(opt\.el \? "" : atlaReason\(m, opt\)\) \|\| hesabReason\(m, env, state\.dur\)/, "siqnal dayanması qalır");
  // Sonra göndər (video-sonra.cjs, YOUTUBE_SONRA=1): əl ilə rejimin üstündə, amma ritm gözlənir — pillə öz pilləsidir (2026-12-03).
  assert.match(yt, /pille: opt\.el && !opt\.sonra \? 0 : pilleOf\(m\)/, "pillə 0: ritm yox, kanalın həddi qalır (sonra rejimi xaric)");
  assert.match(tk, /if \(!m\.sinaq && !opt\.el && \(now - at > opt\.maxAgeH \* 3600e3\)\)/);
  // TikTok-un arası: əl ilə göndərmədə yox, sonra göndərmədə (TIKTOK_SONRA=1) gözlənir.
  assert.match(tk, /if \(\(!gunPlan \|\| gunPlan\.nov\(v\.m\) !== "sahib"\) && !v\.m\.sinaq && !v\.m\.tecili && !son && \(!opt\.el \|\| opt\.sonra\) && lastAgo < opt\.minGapMin\)/);
  assert.deepEqual([Y.options({ YOUTUBE_EL: "1", YOUTUBE_SONRA: "1" }).sonra, Y.options({ YOUTUBE_EL: "1" }).sonra, T.options({ TIKTOK_SONRA: "1" }).sonra], [true, false, true]);
  assert.match(tk, /if \(day\.length >= opt\.maxDay\)/, "gündəlik hədd qalır");
  const wf = fs.readFileSync(path.join(root, ".github", "workflows", "video-yeniden.yml"), "utf8");
  assert.match(wf, /workflow_dispatch:/); assert.doesNotMatch(wf, /schedule:|pull_request:/, "yalnız əl ilə");
  assert.match(wf, /actions: read/);
  assert.equal(wf.split("run-id: ${{ inputs.run_id }}").length, 5, "youtube, tiktok, təsdiq kilidi və FB/IG eyni işin paketini alır");
  assert.match(wf, /YOUTUBE_EL: '1'/); assert.match(wf, /TIKTOK_EL: '1'/);
  assert.match(wf, /group: youtube\n/); assert.match(wf, /group: tiktok\n/);
});

// Koordinator, 2026-12-02 (Ms. Rachel: iş 46733544924 keçdi, 46734420741 «deyilən hadisə kadrlarda görünmür (Videoda yalnız müsahibə
// verən şəxslər görünür…)»): danışıq videosunda hadisə danışığın özüdür — sual dəqiqləşir, qapı yumşalmır.
test("X frame check: a speech video asks whether the speaker is seen and whether the title and text are in the speaker's words (transcript given)", async () => {
  const p = VD.xKadrPromptOf("Rachel uşaqlara fərqli münasibəti tənqid edib.", 8, dil(), false, "As a preschool teacher I have seen children treated differently because of their names.");
  assert.match(p, /Bu DANIŞIQ videosudur/);
  assert.match(p, /kadrlarda danışan şəxs görünür[\s\S]*VƏ başlıqla mətndə deyilən hər şey aşağıdakı\s+danışığın yazısında var/);
  assert.match(p, /"gorunur": false — başlıq və ya mətn danışığın yazısında olmayan iddia/);
  assert.doesNotMatch(p, /mətndə deyilən hadisə kadrlarda açıq görünür/);
  assert.match(p, /Danışığın yazısı \(orijinal dildə\): As a preschool teacher/);
  assert.match(p, /"qan": true/, "qalan qapılar eynidir");
  const adi = VD.xKadrPromptOf("İt qoyunları sürür.", 8);
  assert.match(adi, /mətndə deyilən hadisə kadrlarda açıq görünür/);
  assert.doesNotMatch(adi, /DANIŞIQ|Danışığın yazısı/);
  // xKadrYoxla: out.danisiq_yazi sualın içinə gedir (xHazirla qoyur, xeber.json-a yazılmır).
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "dan-"));
  fs.writeFileSync(path.join(dir, "menbe.mp4"), "x");
  const sorgu = [];
  const f = async (u, o) => { if (/models\?pageSize/.test(u)) return { ok: true, json: async () => ({ models: [{ name: "models/gemini-3.5-flash-lite", supportedGenerationMethods: ["generateContent"] }] }) };
    sorgu.push(JSON.parse(o.body).contents[0].parts[0].text); return { ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text: JSON.stringify({ gorunur: true, sebeb: "" }) }] } }] }) }; };
  await VD.xKadrYoxla({ metn: "paylasim", gorunti: true, text: "Məktəbəqədər təhsil müəllimi Rachel uşaqlara adlarına görə fərqli münasibəti tənqid edib. O, hər uşağın sinifdə özünü xoş qarşılanmış hiss etməli olduğunu deyib.", danisiq_yazi: "children treated differently", menbeVideo: { file: "menbe.mp4" } },
    { dir, env: { GEMINI_API_KEY: "g", VIDEO_GEMINI_WAIT_MS: "0" }, fetch: f, log: () => {}, deps: { kadrlar: () => [Buffer.from("jpg")] } });
  assert.ok(sorgu.some(t => /Danışığın yazısı \(orijinal dildə\): children treated differently/.test(t)), sorgu.join(" | ").slice(0, 300));
  const vd = fs.readFileSync(path.join(root, ".github", "scripts", "video-dunya.cjs"), "utf8");
  assert.match(vd, /if \(m\.danisiqYazi\) out\.danisiq_yazi = m\.danisiqYazi;[\s\S]{0,300}delete out\.danisiq_yazi;/);
});

test("manual X pick of an owner's item: taken from .github/video-sahib.json when it is not in data/reels.json, with our explanation; «dayan» allows only a preview; a manual post marks the item in the queue", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "sahibel-")), file = path.join(dir, "reels.json"), logs = [];
  fs.writeFileSync(file, JSON.stringify({ items: [] }));
  // İzah 100 simvola sığır (başlıq kəsilmir); faylın 114 simvolluq izahı kadr cümləsi yolunda başlıqsız qalır — aşağıda ayrıca.
  const rachel = { ...it("2127477400355422401"), c: "Məktəbəqədər təhsil müəllimi Rachel insanların ərəb adlarına qarşı irqçi münasibətini tənqid edib.", movzu: "danisiq", dur: 74.3, tr: false, dayan: "koordinator kadr vərəqini görənə qədər" };
  const gem = async url => (/models\?pageSize/.test(url) ? { ok: true, json: async () => ({ models: [{ name: "models/gemini-3.5-flash-lite", supportedGenerationMethods: ["generateContent"] }] }) }
    : { ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text: "{}" }] } }] }) });
  const D = dil();
  // qisaSor: qısa başlığın ayrıca sorğusu (VD.xQisaBasliq; 2026-12-03) — saxta, şəbəkə yoxdur.
  const run = (yalniz, env = {}, sahibItems = [rachel], qisaSor = async () => ({ yox: "sınaq: cavab yoxdur" })) => VD.xHazirla({ now: NOW, state: {}, env: { GEMINI_API_KEY: "g", VIDEO_GEMINI_WAIT_MS: "0", VIDEO_YAZI: "1", X_ESLI_GOZLE_MS: "0", ...env }, policy: () => false, dir, log: s => logs.push(s), file, yalniz,
    deps: { sahibItems, qisaSor, xEsli: async () => "", indir: async (u, f) => (fs.writeFileSync(f, "x"), ""), yaz: () => ({ audio: true, soz: 0, nitq_s: 0 }), erkenRedd: () => "", isti: () => [],
      xMetn: (cc, o) => VD.xMetn(cc, { ...o, fetch: gem, D }), kadrYoxla: async () => ({ ok: true, kadrCumle: "Müəllim kameraya baxaraq danışır." }) } });
  // Önizləmə (paylas=false): dayanan element də hazırlanır — öz izahı, bütöv, Türkiyə deyil.
  const x = await run("https://x.com/MsRachel/status/2127477400355422401", { VIDEO_PAYLAS: "0" });
  assert.ok(x, logs.join(" | "));
  assert.deepEqual([x.sahib, x.turkiyeSahib, x.qol, x.tam], ["2127477400355422401", false, "orijinal", true]);
  assert.match(x.text, /^Məktəbəqədər təhsil müəllimi Rachel/);
  assert.equal(x.title, "Məktəbəqədər təhsil müəllimi Rachel insanların ərəb adlarına qarşı irqçi münasibətini tənqid edib");
  assert.ok(logs.some(s => /sahibin siyahısındandır .*dayandırılıb — yalnız önizləmə/.test(s)), logs.join(" | "));
  // Faylın öz izahı (114 simvol): mətn sorğusu olmayan yolda başlıq kəsilməli olur — feili düşərdi, video getmir (2026-12-02).
  logs.length = 0;
  const uzun = { ...rachel, c: "Məktəbəqədər təhsil müəllimi Rachel insanların ərəb adlarına və mədəniyyətinə qarşı irqçi münasibətini tənqid edib." };
  assert.equal(await run("2127477400355422401", { VIDEO_PAYLAS: "0" }, [uzun]), null);
  assert.ok(logs.some(s => /ötürülür \(başlıq 114 simvoldur \(ən çox 100\) — kəsilsə yarımçıq qalır, qısa başlıq yoxdur; ayrıca sorğu: sınaq: cavab yoxdur\)/.test(s)), logs.join(" | "));
  // Ayrıca sorğu qısa başlıq yazdı (və yoxlamadan keçdi): video həmin başlıqla hazırlanır, izah dəyişmir.
  logs.length = 0;
  const QISA = "Müəllim Rachel ərəb adlarına qarşı irqçi münasibəti tənqid edib";
  const sorulan = [], xq = await run("2127477400355422401", { VIDEO_PAYLAS: "0" }, [uzun], async (cumle, o) => { sorulan.push([cumle, typeof o.yoxla]); return { basliq: QISA }; });
  assert.ok(xq, logs.join(" | "));
  assert.equal(xq.title, QISA);
  assert.deepEqual(sorulan, [["Məktəbəqədər təhsil müəllimi Rachel insanların ərəb adlarına və mədəniyyətinə qarşı irqçi münasibətini tənqid edib", "function"]]);
  assert.ok(logs.some(s => s === `X videosu: başlıq 114 simvoldur — qısa başlıq ayrıca sorğu ilə: «${QISA}»`), logs.join(" | "));
  // Paylaşma ilə: dayanan element getmir (koordinatorun «aç»ı lazımdır).
  logs.length = 0;
  assert.equal(await run("2127477400355422401"), null);
  assert.ok(logs.some(s => /sahibin növbəsində dayandırılıb .*yalnız önizləmə \(paylas=false\) olar/.test(s)), logs.join(" | "));
  // Dayanmayan element paylaşma ilə də gedir.
  const { dayan, ...acik } = rachel;
  assert.equal((await run("2127477400355422401", {}, [acik]))?.sahib, "2127477400355422401", logs.join(" | "));
  // Nə siyahıda, nə sahibin siyahısında: əvvəlki kimi.
  logs.length = 0;
  assert.equal(await run("2127477400355422401", { VIDEO_PAYLAS: "0" }, []), null);
  assert.ok(logs.some(s => /siyahıda \(data\/reels\.json, isti hesablar\) yoxdur/.test(s)), logs.join(" | "));
  // Əl ilə seçilən sahib elementi növbədə «paylaşılır» olur (sq.p, faylın mövzusu ilə; «getdi» — paylas uğurlu olanda) — növbədən ikinci dəfə getmir.
  const ilk = VD.sahibOxu()[0], st = SV.readState("/yoxdur", NOW);
  const out = { id: VD.xId(ilk.id), tur: "x", title: "Polis dronu", text: "Polis dronu.", sahib: ilk.id, menbeVideo: { file: "x.mp4" } };
  const env = { VIDEO_ACAR: "1", VIDEO_TUR: "x", VIDEO_XEBER: ilk.id };
  const y = await SV.sec({ articles: [], env, now: NOW, state: st, dir, log: () => {}, xvideo: async a => (a.yalniz === ilk.id ? out : null) });
  assert.equal(y?.sahib, ilk.id);
  assert.deepEqual([st.sq[ilk.id].p, st.sq[ilk.id].movzu], [Math.floor(NOW / 1000), ilk.movzu]);
  assert.equal(VD.sahibNovbe(st, NOW + 3600e3, { maxS: 116 }).item?.id === ilk.id, false);
});

test("a held («dayan») owner's item is locked twice: the pick refuses it when posting, and every posting step (Facebook/Instagram, YouTube, TikTok, site web copy) refuses a video marked «dayan»", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "sahibdayan-")), logs = [];
  // video-xeber.cjs: xeber.json «dayan» → video.json «dayan».
  const VX = require("../.github/scripts/video-xeber.cjs");
  const sf = VX.storyFields || null;
  if (sf) assert.equal(sf({ title: "a", text: "b", kind: "x", dayan: "koordinator" }).dayan, "koordinator");
  else assert.match(fs.readFileSync(path.join(root, ".github", "scripts", "video-xeber.cjs"), "utf8"), /\.\.\.\(a\.dayan \? \{ dayan: String\(a\.dayan\)/);
  // Facebook/Instagram (sosial-video paylas): heç bir sorğu getmir.
  fs.writeFileSync(path.join(dir, "xeber.json"), JSON.stringify({ id: "x1", tur: "x", title: "Rachel", text: "Rachel.", sahib: "2127477400355422401", dayan: "koordinator «aç» deyənə qədər" }));
  fs.writeFileSync(path.join(dir, "video.json"), JSON.stringify({ title: "Rachel", dayan: "koordinator «aç» deyənə qədər", duration: 74, menbeVideo: true, klip: 1, goruntu: "Telegram" }));
  fs.writeFileSync(path.join(dir, "video.mp4"), "x");
  let sorgu = 0;
  const r = await SV.paylas({ dir, env: { FB_PAGE_TOKEN: "tok", FB_PAGE_ID: "1", IG_USER_ID: "2" }, now: NOW, state: SV.readState("/yoxdur", NOW), fetch: async () => { sorgu++; throw new Error("sorğu getməməlidir"); }, log: s => logs.push(s) });
  assert.deepEqual([r.posted, r.dayan, sorgu], [[], true, 0]);
  assert.ok(logs.some(s => /^::error::video: sahibin növbəsində dayandırılıb — paylaşılmır/.test(s)), logs.join(" | "));
  // YouTube və TikTok: video oxunmur (heç nə yüklənmir), sayılır — CLI işi qırmızı edir.
  for (const U of [require("../.github/scripts/youtube.cjs"), require("../.github/scripts/tiktok.cjs")]) {
    const say = {};
    assert.deepEqual(U.readVideos(dir, say), []);
    assert.equal(say.dayan, 1);
  }
  for (const f of ["youtube.cjs", "tiktok.cjs"]) assert.match(fs.readFileSync(path.join(root, ".github", "scripts", f), "utf8"), /\|\| oxu\.dayan\) process\.exitCode = 1;/);
  // Sayt (veb-video yukle): R2-yə yazılmır.
  const VV = require("../.github/scripts/veb-video.cjs");
  fs.writeFileSync(path.join(dir, "veb.mp4"), "x");
  const v = await VV.yukle({ file: path.join(dir, "veb.mp4"), id: "iy5qB92E53w", env: { R2_ENDPOINT: "https://abc.r2.cloudflarestorage.com", R2_ACCESS_KEY_ID: "k", R2_SECRET_ACCESS_KEY: "s" }, fetch: async () => { throw new Error("sorğu getməməlidir"); }, log: s => logs.push(s) });
  assert.equal(v.skipped, "dayan");
  // Dayanmayan video adi yolla oxunur.
  fs.writeFileSync(path.join(dir, "video.json"), JSON.stringify({ title: "Rachel", duration: 74 }));
  assert.equal(require("../.github/scripts/youtube.cjs").readVideos(dir).length, 1);
});

test("owner's item repair: a short text / unseen claim is rewritten from the frames instead of rejected; scaled by clip duration; a non-owner item still stops; safety verdict is never repaired", async () => {
  const VSn = require("../.github/scripts/video-ssenari.cjs");
  assert.equal(VSn.serhOrijinalDur(15).simvol, 90);
  assert.equal(VSn.serhOrijinalDur(40).simvol, 120);
  assert.equal(VSn.serhOrijinalDur(3).simvol, 60);
  assert.equal(VSn.serhOrijinalDur(0).simvol, VSn.SERH_ORIJINAL.simvol);
  assert.equal(VSn.serhAzdir("Vulkan qalın kül buludu ilə püskürür. Dağın başında alov, tüstü və közərmiş kül görünür, ətraf qaranlıqdır.", VSn.serhOrijinalDur(15)), "", "15 s klip üçün 90 simvol yetər");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "temir-"));
  fs.writeFileSync(path.join(dir, "menbe.mp4"), "x");
  const yeni = { title: "Polis helikopteri avtomobili təqib edir", text: "Polis helikopteri yüksəkdən yolda gedən avtomobili təqib edir. Avtomobil sürətlə magistralla irəliləyir və arxasında polis maşınları görünür." };
  const o = { dir, env: { GEMINI_API_KEY: "g", VIDEO_GEMINI_WAIT_MS: "0" }, log: () => {}, deps: { kadrlar: () => [Buffer.from("jpg")] } };
  const gemF = j => async u => (/models\?pageSize/.test(u) ? { ok: true, json: async () => ({ models: [{ name: "models/gemini-3.5-flash-lite", supportedGenerationMethods: ["generateContent"] }] }) }
    : { ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text: JSON.stringify(j) }] } }] }) });
  const dep = (j, cagir) => ({ ...o.deps, kadrdanMetn: async () => { cagir.n++; return yeni; } });
  const x = { metn: "paylasim", gorunti: true, text: "GTA 6 oyunundan kadr kimi görünür. Paylaşımda yeni oyunun qrafikası və ətraf mühiti müzakirə olunur, istifadəçilər şərh yazır.", title: "GTA 6", sahib: true, menbeVideo: { file: "menbe.mp4" } };
  const say = { n: 0 };
  let r = await VD.xKadrYoxla(x, { ...o, fetch: gemF({ gorunur: false, sebeb: "real təqib" }), deps: dep({ gorunur: false, sebeb: "real təqib" }, say) });
  assert.deepEqual(r.yeniMetn, { title: yeni.title, text: yeni.text }, JSON.stringify(r));
  assert.equal(say.n, 1);
  r = await VD.xKadrYoxla({ ...x, sahib: false }, { ...o, fetch: gemF({ gorunur: false, sebeb: "real təqib" }), deps: dep({ gorunur: false, sebeb: "real təqib" }, say) });
  assert.match(r.dayan, /deyilən hadisə kadrlarda görünmür/);
  r = await VD.xKadrYoxla(x, { ...o, fetch: gemF({ gorunur: true, qan: true, sebeb: "qan" }), deps: dep({ gorunur: true, qan: true, sebeb: "qan" }, say) });
  assert.ok(r.dayan && !r.yeniMetn, "qan hökmü təmir olunmur");
  assert.equal(say.n, 1, "təhlükəsizlik hökmündə yenidən yazma çağırılmır");
  // SAHIB_TEMIR=0 → təmir söndürülüb
  r = await VD.xKadrYoxla(x, { ...o, env: { ...o.env, SAHIB_TEMIR: "0" }, fetch: gemF({ gorunur: false }), deps: dep({ gorunur: false }, say) });
  assert.match(r.dayan, /görünmür/);
});

test("xKadrdanMetn: the rewrite is retried with a varied prompt until it passes the text checks; gives the reasons when none passes", async () => {
  const sorgu = [];
  const kadrSor = async p => { sorgu.push(p); return sorgu.length < 2 ? { j: { basliq: "Vulkan", metn: "Qısa." } } : { j: { basliq: "Vulkan püskürür", metn: "Vulkan qalın kül buludu ilə püskürür. Dağın başında alov, tüstü və közərmiş kül görünür, ətraf qaranlıqdır." } }; };
  const r = await VD.xKadrdanMetn({ id: "1", izah: "Vulkan", text: "Vulkan" }, [Buffer.from("j")], { env: { GEMINI_API_KEY: "g" }, log: () => {}, dur: 15, deps: { kadrSor } });
  assert.equal(r.title, "Vulkan püskürür");
  assert.equal(sorgu.length, 2);
  assert.notEqual(sorgu[0], sorgu[1], "ikinci cəhddə sorğu dəyişir");
  const r2 = await VD.xKadrdanMetn({ id: "1", izah: "Vulkan", text: "Vulkan" }, [Buffer.from("j")], { env: { GEMINI_API_KEY: "g" }, log: () => {}, dur: 15, deps: { kadrSor: async () => ({ j: { basliq: "Vulkan", metn: "Qısa." } }) } });
  assert.match(r2.yox, /cəhd 1:.*cəhd 3:/);
});

test("owner's item repair: when Gemini does not answer at all (quota) the item waits (gec), it is not rejected", async () => {
  const r = await VD.xKadrdanMetn({ id: "1", izah: "Vulkan", text: "Vulkan" }, [Buffer.from("j")], { env: { GEMINI_API_KEY: "g" }, log: () => {}, dur: 15, deps: { kadrSor: async () => ({ yox: "Gemini cavab vermir" }) } });
  assert.match(r.gec, /Gemini cavab vermir/);
});

test("owner's item repair of a speech video (sahib, 2026-12-12 — «gil qab»): title and text come from the speech, not from the frames", async () => {
  const sorgu = [];
  const kadrSor = async p => { sorgu.push(p); return { j: { basliq: "Qadın ər-arvadın bir-birinə güzəştindən danışıb", metn: "Qadın ailədə mübahisənin qaçılmaz olduğunu deyir. O, ər-arvadın bir-birinə güzəştə getməli olduğunu bildirir. Bu vaxt mətbəxdə yemək bişirir." } }; };
  const x = { id: "1", izah: "Evlilik", text: "Evlilik", danisiq_yazi: "Evlilikte tartışma olur ama kim önce susarsa o kazanır" };
  const r = await VD.xKadrdanMetn(x, [Buffer.from("j")], { env: { GEMINI_API_KEY: "g" }, log: () => {}, dur: 30, deps: { kadrSor } });
  assert.match(r.title, /güzəşt/);
  assert.match(sorgu[0], /DANIŞIQ var/);
  assert.match(sorgu[0], /kim önce susarsa/, "danışığın yazısı sorğuya düşür");
  assert.match(sorgu[0], /Kadrdakı işi \(yemək, gəzinti\) başlığa yazma/);
  // Danışıq yoxdursa köhnə (kadrdan) sorğu qalır.
  sorgu.length = 0;
  await VD.xKadrdanMetn({ id: "1", izah: "Vulkan", text: "Vulkan" }, [Buffer.from("j")], { env: { GEMINI_API_KEY: "g" }, log: () => {}, dur: 30, deps: { kadrSor } });
  assert.doesNotMatch(sorgu[0], /DANIŞIQ var/);
});

test("speech frame check: a voice-over over another activity is still a speech video, not «not visible» (sahib, 2026-12-12)", () => {
  const p = VD.xKadrPromptOf("Ailədə güzəşt", 6, undefined, false, "Evlilikte kim önce susarsa o kazanır");
  assert.match(p, /Arxadan gələn səs də danışıqdır/);
  assert.match(p, /başlıq kadrdakı işi danışığın mövzusu kimi verir/);
  assert.doesNotMatch(p, /kadrlarda danışan görünmür \(başqa səhnə/);
});

test("Bot təkrarında rədd sayı sıfırlansa da əvvəlki film hökmü keşdən oxunmur", async () => {
  for (const tekrarBot of [0, 1]) {
    const item = it("2131788201690038502", { bot: 1, tekrarBot });
    let kes;
    await SV.sahibSec({ now: NOW, state: { sq: {} }, env: { GEMINI_KES: "1" }, log: () => {}, post: false,
      novbe: () => ({ item }), hazirla: async ({ env }) => { kes = env.GEMINI_KES; return null; } });
    assert.equal(kes, tekrarBot ? "0" : "1");
  }
});

test("Botda eyni mövzudan fərqli videolar ardıcıl gedir, artıq yayımlanan seçilmir",()=>{
  const items=[it(101),it(102,{bot:1}),it(103,{bot:1})];
  const state={sq:{102:{s:1,t:NOW/1000,movzu:"heyvan"}}};
  assert.equal(VD.sahibNovbe(state,NOW,{items}).item.id,"103");
});
