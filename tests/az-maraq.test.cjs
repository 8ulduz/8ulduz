// Azərbaycan maraq balı: ölçü və öyrənmə (.github/scripts/az-maraq.cjs). Sahib, 2026-12-01: «Dünyada çox izlənənlə Azərbaycanda çox
// izlənən fərqlidir» — çəkilər bizim öz videolarımızın ölçüsündən öyrənilir, ölçü azdırsa əl ilə yazılmış əmsala çəkilir.
"use strict";
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("fs"), path = require("path"), os = require("os");
const AZ = require("../.github/scripts/az-maraq.cjs");
const { dil } = require("../.github/scripts/video-dil.cjs");
const read = f => fs.readFileSync(path.join(__dirname, "..", f), "utf8");

const NOW = Date.parse("2026-12-01T12:00:00Z"), SEC = NOW / 1000, D = dil("az");
const v = (id, o = {}) => ({ t: SEC - 30 * 3600, tur: "x", title: "Sınaq videosu", dur: 30, ig: { views: 300, reach: 250, shares: 0, saved: 0, avg_ms: 9000 }, ...o, id });
const anbar = list => ({ v: 1, videolar: Object.fromEntries(list.map(({ id, ...r }) => [id, r])) });

test("az-maraq: the X video id is the same hash the video job uses", () => {
  const VD = require("../.github/scripts/video-dunya.cjs");
  for (const id of ["2127530677977362717", "1999999999999999999"]) assert.equal(AZ.xId(id), VD.xId(id));
});

test("az-maraq: a posted video gets its X account and topic from the row, else from the site list; the direction from the title", () => {
  const reels = [{ id: "2127530677977362717", a: "TMZ", m: "kino" }, { id: "2127000000000000001", a: "WWE", m: "idman" }];
  const state = { sx: {
    [AZ.xId("2127530677977362717")]: { t: SEC - 90000, tur: "x", title: "MrBeast yarışmasında Lamborghini qəzaya uğrayıb", dur: 31, ids: { instagram: "17900001" } },
    [AZ.xId("2127000000000000001")]: { t: SEC - 80000, tur: "x", title: "Güləş gecəsi", dur: 20, ids: { instagram: "17900002" }, a: "WWERaw", m: "idman", ist: "" },
    abc: { t: SEC - 70000, tur: "xeber", title: "Bakıda polis narkotik satan şəxsi saxlayıb", dur: 40, ids: { instagram: "17900003" } },
    pozuq: { tur: "x" },
  } };
  const list = AZ.videolar(state, { reels, D });
  assert.deepEqual(list.map(x => [x.tur, x.a || "", x.m || "", x.ist || "", x.ig]), [
    ["xeber", "", "", "polis", "17900003"], ["x", "WWERaw", "idman", "", "17900002"], ["x", "TMZ", "kino", "qeza", "17900001"]],
    "sətirdəki hesab siyahıdakından üstündür; boş «ist» sətri başlıqdan yenidən çıxarılmır; vaxtsız sətir atılır");
});

test("az-maraq: each video is measured once, at 24 hours or older, within the per-run limit; a rate-limit answer stops the run", async () => {
  const calls = [];
  const fetch = async u => {
    const url = new URL(u), p = url.pathname.split("/").slice(2).join("/");
    calls.push(p);
    assert.ok(!url.searchParams.get("access_token").includes(" "), "açar sorğudadır");
    if (p === "1470") return { json: async () => ({ access_token: "sehife-acari" }) };
    if (p === "17900009/insights") return { json: async () => ({ error: { code: 4, message: "Application request limit reached" } }) };
    if (p === "17900005/insights") return { json: async () => ({ error: { code: 100, message: "media silinib" } }) };
    return { json: async () => ({ data: [{ name: "views", values: [{ value: 420 }] }, { name: "reach", values: [{ value: 300 }] }, { name: "shares", values: [{ value: 2 }] },
      { name: "saved", values: [{ value: 1 }] }, { name: "ig_reels_avg_watch_time", values: [{ value: 12000 }] }] }) };
  };
  const row = (id, saat, ig) => ({ id, t: SEC - saat * 3600, tur: "x", title: "t", dur: 30, ig, a: "TMZ", m: "kino" });
  const list = [row("teze", 5, "17900001"), row("a", 25, "17900002"), row("b", 30, "17900003"), row("olculub", 40, "17900004"), row("xeta", 41, "17900005"), row("c", 50, "17900006")];
  const store = { v: 1, videolar: { olculub: { t: SEC - 40 * 3600, tur: "x", ig: { views: 7 }, at: SEC - 3600 }, kohne: { t: SEC - 30 * 86400, tur: "x", ig: { views: 1 } } } };
  const env = { FB_PAGE_TOKEN: "tok", FB_PAGE_ID: "1470" };
  const r = await AZ.olc(list, store, { env, fetch, now: NOW, max: 3, log: () => {} });
  assert.deepEqual(calls, ["1470", "17900002/insights", "17900003/insights", "17900005/insights"], "təzə (5 saat) və artıq ölçülən video soruşulmur; həddən artıq sorğu yoxdur");
  assert.deepEqual(r, { olculdu: 2, qaldi: 1, xeta: "100 media silinib" });
  assert.deepEqual(Object.keys(store.videolar).sort(), ["a", "b", "olculub"], "21 gündən köhnə ölçü silinir; xətalı video anbara düşmür (növbəti işdə yenidən)");
  assert.deepEqual(store.videolar.a.ig, { views: 420, reach: 300, shares: 2, saved: 1, avg_ms: 12000 });
  assert.equal(store.videolar.a.a, "TMZ");
  assert.equal(store.videolar.olculub.m, "kino", "ölçülmüş sətrin mövzusu sonradan tamamlanır, ölçüsü dəyişmir");
  assert.equal(store.videolar.olculub.ig.views, 7);
  // Hədd cavabı: iş dayanır, qalan videolar soruşulmur.
  calls.length = 0;
  const r2 = await AZ.olc([row("h1", 26, "17900009"), row("h2", 27, "17900010")], { v: 1, videolar: {} }, { env, fetch, now: NOW, max: 5, log: () => {} });
  assert.deepEqual(calls, ["1470", "17900009/insights"]);
  assert.equal(r2.olculdu, 0);
  // Açar yoxdursa sorğu getmir.
  calls.length = 0;
  assert.equal((await AZ.olc([row("q", 26, "17900011")], { v: 1, videolar: {} }, { env: {}, fetch, now: NOW, log: () => {} })).xeta, "FB_PAGE_TOKEN yoxdur");
  assert.deepEqual(calls, []);
});

test("az-maraq: with no measurements a weight is the hand-written coefficient; measurements move it, small samples only a little", () => {
  const bos = AZ.oyren(anbar([]), { now: NOW, D });
  assert.deepEqual(bos.m, D.x.movzular, "ölçü yoxdur: mövzu çəkisi profilin əmsalıdır (x.movzular)");
  assert.deepEqual(bos.ist, Object.fromEntries(D.lent.ceki.guclu.map(g => [g.ad, g.emsal])), "istiqamət çəkisi profilin əmsalıdır");
  assert.deepEqual(bos.a, {});
  // İdman (WWE) zəif, yerli maraq (kino) güclü baxılıb: 12 videoluq ölçü çəkini əmsaldan uzaqlaşdırır.
  const wwe = Array.from({ length: 12 }, (_, i) => v(`w${i}`, { a: "WWE", m: "idman", ig: { views: 80, reach: 70, shares: 0, saved: 0, avg_ms: 4000 } }));
  const kino = Array.from({ length: 12 }, (_, i) => v(`k${i}`, { a: "TMZ", m: "kino", ig: { views: 900, reach: 700, shares: 3, saved: 1, avg_ms: 14000 } }));
  const o = AZ.oyren(anbar([...wwe, ...kino]), { now: NOW, D });
  assert.ok(o.m.idman < 0.75 && o.m.idman < D.x.movzular.idman, `idman: ${o.m.idman}`);
  assert.ok(o.m.kino > 1.6 && o.m.kino > D.x.movzular.kino, `kino: ${o.m.kino}`);
  assert.equal(o.m.yemek, D.x.movzular.yemek, "ölçüsü olmayan mövzu əmsalında qalır");
  // Bir video çəkini az tərpədir: əmsal 1,3-dən 6 ehtiyat video ilə çəkilir.
  const bir = AZ.oyren(anbar([...kino, v("tek", { a: "NBA", m: "idman", ig: { views: 9, reach: 9, shares: 0, saved: 0, avg_ms: 1000 } })]), { now: NOW, D });
  assert.ok(bir.m.idman > 0.6 && bir.m.idman < D.x.movzular.idman, `bir zəif video: ${bir.m.idman}`);
  // Hədd: çəki 0,4–2,5 arasındadır (bir həftənin ölçüsü sıranı tam çevirməsin).
  const ucqar = AZ.oyren(anbar([...Array.from({ length: 40 }, (_, i) => v(`z${i}`, { a: "WWE", m: "idman", ig: { views: 1, reach: 1, shares: 0, saved: 0, avg_ms: 500 } })), ...kino.map(k => ({ ...k, ig: { ...k.ig, views: 90000 } }))]), { now: NOW, D });
  assert.equal(ucqar.m.idman, AZ.HED[0]);
  assert.equal(ucqar.m.kino, AZ.HED[1]);
});

test("az-maraq: an account weight is what the account adds over its topic, and needs two videos", () => {
  const idman = (id, a, views) => v(id, { a, m: "idman", ig: { views, reach: views, shares: 0, saved: 0, avg_ms: 9000 } });
  const list = [...Array.from({ length: 6 }, (_, i) => idman(`g${i}`, "GalatasaraySK", 900)), ...Array.from({ length: 6 }, (_, i) => idman(`n${i}`, "NBA", 100)), idman("t1", "Tek", 5000)];
  const o = AZ.oyren(anbar(list), { now: NOW, D });
  assert.ok(o.a.galatasaraysk > 1.3, JSON.stringify(o.a));
  assert.ok(o.a.nba < 0.8, JSON.stringify(o.a));
  assert.ok(!("tek" in o.a), "bir videolu hesabın çəkisi yazılmır");
  assert.deepEqual(Object.keys(o.a), Object.keys(o.a).map(k => k.toLowerCase()), "hesab adı kiçik hərflə (oz_x.load_az belə oxuyur)");
});

test("az-maraq: a direction weight compares with videos that have no direction; the window is the last seven days", () => {
  const xeber = (id, ist, views, gun = 2) => v(id, { tur: "xeber", ist, t: SEC - gun * 86400, ig: { views, reach: views, shares: 0, saved: 0, avg_ms: 9000 } });
  const list = [...Array.from({ length: 10 }, (_, i) => xeber(`a${i}`, "", 200)), ...Array.from({ length: 10 }, (_, i) => xeber(`q${i}`, "qeza", 800)), ...Array.from({ length: 10 }, (_, i) => xeber(`e${i}`, "qeza", 5, 9))];
  const o = AZ.oyren(anbar(list), { now: NOW, D });
  assert.equal(o.say, 20, "9 günlük ölçü pəncərədə deyil");
  assert.ok(o.ist.qeza > 2.2, `qəza videoları adi xəbərdən 4 dəfə çox baxılıb: ${o.ist.qeza}`);
  assert.equal(o.tur.xeber, 1, "bir növ varsa çəkisi 1-dir");
  const text = AZ.cedvel(o, { olcu: { olculdu: 3, qaldi: 1, xeta: "" } });
  assert.match(text, /\| qeza \| 10 \| 800 \|/);
  assert.match(text, /Bu işdə ölçüldü: 3; növbədə qaldı: 1\./);
});

test("az-maraq.yml: read-only, its own cache, the token only in the measuring step", () => {
  const wf = read(".github/workflows/az-maraq.yml");
  assert.match(wf, /^permissions:\n  contents: read$/m);
  assert.ok(!/contents: write|git push|pages: write|issues: write/.test(wf), "repoya yazmır");
  assert.equal(wf.match(/secrets\.FB_PAGE_TOKEN/g).length, 1, "açar yalnız ölçü addımında");
  assert.ok(wf.includes("restore-keys: sosial-video-") && wf.includes("actions/cache/restore"), "video siyahısı yalnız oxunur");
  assert.ok(wf.includes("actions/cache/save") && wf.includes("key: az-maraq-${{ github.run_id }}"), "ölçü öz keşində yığılır");
  assert.ok(!/GEMINI|YOUTUBE|TIKTOK/.test(wf));
  // Xəbər axınından ayrıdır (qırmızı xətt 1): pipeline.sh və update.yml bu işi tanımır.
  assert.ok(!/az-maraq/.test(read(".github/scripts/pipeline.sh") + read(".github/workflows/update.yml")));
});

test("az-maraq: X videos get the direction table with the profile's X coefficient; queue rows get the direction name once", () => {
  const bos = AZ.oyren(anbar([]), { now: NOW, D });
  const x = Object.fromEntries(D.lent.ceki.guclu.map(g => [g.ad, g.x || g.emsal]));
  assert.deepEqual(bos.istx, x, "ölçü yoxdur: X istiqamət çəkisi profilin X əmsalıdır");
  assert.ok(bos.istx.qeza > bos.ist.qeza, "qəza: X-də 1,7, xəbərdə 1,5");
  // Növbə faylı: izahı olan və istiqaməti yazılmamış sətirlərə ad; boş ad da yazılır (bir də yoxlanmır); izahsız sətir toxunulmur.
  const { istiqamet } = require("../.github/scripts/video-dil.cjs");
  const doc = { v: 1, items: [], reels: [
    { id: "1", c: "MrBeast yarışmasında Lamborghini sürən iştirakçı motosikletlə toqquşub." },
    { id: "2", c: "Usta laminat parketi səliqə ilə kəsir." },
    { id: "3", c: "Polis oğurluq edən şəxsi saxlayıb.", ist: "" },
    { id: "4" }, { id: "5", c: "  " }, null] };
  assert.equal(AZ.istYaz(doc, D), 2);
  assert.deepEqual(doc.reels.slice(0, 5).map(r => r.ist), ["qeza", "", "", undefined, undefined]);
  assert.equal(doc.reels[0].ist, istiqamet(doc.reels[0].c, D, { x: true }).ad, "sosial seçimlə eyni funksiya");
  assert.equal(AZ.istYaz(doc, D), 0, "ikinci dəfə heç nə yazılmır");
  assert.equal(AZ.istYaz({ v: 1 }, D), 0);
  // X yazıçısının iş axını: cədvəl keşdən yalnız oxunur, istiqamət addımı yazıdan sonra və göndərişdən əvvəldir, ikisi də işi dayandırmır.
  const wf = read(".github/workflows/x-yazici.yml");
  const keş = wf.indexOf("- name: Azərbaycan çəkiləri (yalnız oxu)"), yaz = wf.indexOf("- name: Yaz"), ist = wf.indexOf("- name: İstiqamət"), gonder = wf.indexOf("- name: Növbəni x-novbe budağına göndər");
  assert.ok(keş > 0 && keş < yaz && yaz < ist && ist < gonder, "sıra: keş → yaz → istiqamət → göndər");
  assert.ok(wf.slice(keş, yaz).includes("actions/cache/restore") && wf.slice(keş, yaz).includes("continue-on-error: true") && !wf.includes("actions/cache/save"));
  assert.ok(wf.slice(ist, gonder).includes("continue-on-error: true") && wf.slice(ist, gonder).includes("node .github/scripts/az-maraq.cjs ist oz_x.json"));
  assert.ok(!/FB_PAGE_TOKEN/.test(wf), "Meta açarı yazıcıya getmir");
});

test("az-maraq: the store survives a round trip and a broken file starts empty", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "az-maraq-")), f = path.join(dir, "olcu.json");
  assert.deepEqual(AZ.anbarOxu(f), { v: 1, videolar: {} });
  fs.writeFileSync(f, "{pozuq");
  assert.deepEqual(AZ.anbarOxu(f), { v: 1, videolar: {} });
  fs.writeFileSync(f, JSON.stringify(anbar([v("a")])));
  assert.equal(AZ.anbarOxu(f).videolar.a.ig.views, 300);
});
