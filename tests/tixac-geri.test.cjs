// Sahibin şikayəti (2026-12-06, telefon, Android Chrome; ekranda Tıxac əvəzinə ana səhifənin boz skeleti): «sayt ümumiyyətlə gec işləyir.
// bu tıxacı basanda oldu. geri də çox çətin qayıdır». Ölçü (.github/scripts/speed.cjs «tixac» hissəsi, 4× prosessor, Android proses modeli):
//  • lent hələ qismən (first.json) olanda #/tixac tam lenti gözləyirdi və ana səhifənin skeletini göstərirdi (keçid 1,6–2,1 s);
//  • Tıxac modulu gələnə qədər (bir RTT) də yenə həmin skelet çıxırdı (hər dəfə);
//  • qismən lentdə ana səhifə saxlanmırdı: geri qayıdanda yenidən qurulurdu (0,7–1,0 s, sürüşmə yeri itirdi);
//  • Tıxac səhifəsi hər çəkilişdə bütün lenti roadKind-dan keçirirdi (~80 ms), Videolent zolağı qayıdış anında siyahını yoxlayırdı (~150 ms);
//  • xarici xəritə Android-də əsas axını yükləyirdi. İndi səhifə birbaşa yol ölçülərini göstərir.
// Bu test həmin geriləmələri tutur. Ana səhifənin saxlanması tests/kecid.test.cjs-dədir.
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"), vm = require("node:vm"), path = require("node:path"), url = require("node:url");
const root = path.join(__dirname, "..");
const read = f => fs.readFileSync(path.join(root, f), "utf8").replace(/\r\n/g, "\n");
const APP = read("assets/app.js");

function app() {
  const ctx = vm.createContext({
    console, URL, AbortController, TextEncoder, btoa,
    setTimeout() {}, clearTimeout() {}, setInterval: () => 0, clearInterval() {},
    addEventListener() {}, localStorage: { getItem() { return null; }, setItem() {}, removeItem() {} },
    location: { hash: "#/" }, navigator: { onLine: true }, window: { addEventListener() {} }, history: { replaceState() {} },
    document: { documentElement: { dataset: {} }, hidden: false, addEventListener() {}, querySelector() { return null; }, querySelectorAll() { return []; },
      createElement() { return { innerHTML: "", children: [] }; }, createDocumentFragment() { return { append() {} }; } },
    matchMedia: () => ({ matches: false }), requestAnimationFrame: () => 0,
  });
  vm.runInContext(APP.split("\napplyPrefs();\n")[0], ctx);
  return ctx;
}
const run = (ctx, code) => vm.runInContext(code, ctx);

test("tıxac → geri: Tıxac does not wait for the full feed and never shows the home skeleton", () => {
  const ctx = app();
  run(ctx, 'location.hash = "#/tixac"; S.lang = "az"');
  assert.equal(run(ctx, "partialOk()"), true, "qismən lent (first.json) Tıxac üçün kifayətdir: renderView skelet çəkmir");
  run(ctx, 'S.lang = "ru"');
  assert.equal(run(ctx, "partialOk()"), false, "first.json yalnız azərbaycancadır");
  run(ctx, 'S.lang = "az"; S.tixView = null; S.tixMod = Promise.resolve()'); // modul hələ gəlməyib
  const shell = run(ctx, "trafficView()");
  assert.ok(!shell.includes("skel") && shell.includes("<h1>Tıxac-İndi</h1>"), "modul gələnə qədər Tıxacın başlığı, ana səhifənin skeleti yox");
  assert.ok(APP.includes("const onlyFirst = S.partial && !partialOk();"), "renderView qismən lenti partialOk ilə yoxlayır");
});

test("Tıxac: the direct route renders traffic even when the news feed is missing or failed", async () => {
  const ctx = app();
  ctx.traffic = (await import(url.pathToFileURL(path.join(root, "assets/tixac-sehife.js")).href)).view;
  run(ctx, `location.hash = "#/tixac"; S.tixView = traffic; S.data = null;
    S.tix = {updatedAt: new Date().toISOString(), events: [], streets: [], watch: [["Moskva prospekti", "serbest", "0,0"]]};
    const box = { innerHTML: "" }; document.querySelector = s => s === "#view" ? box : null;
    document.documentElement.classList = {toggle() {}};
    syncQuery = pageMeta = countVisit = highlightSearch = () => {};
    patchView = (v, html) => { v.innerHTML = html }; renderView();`);
  assert.match(run(ctx, "box.innerHTML"), /tix-data[^]*Moskva prospekti/);
  assert.match(run(ctx, 'S.error = "offline"; renderView(); box.innerHTML'), /tix-data[^]*Moskva prospekti/);
});

test("tıxac → geri: the home page is kept on the first screen too, so going back is not a rebuild", () => {
  assert.ok(APP.includes("  if (!S.data || !S.viewPage || !v.firstChild) return;"), "keepHome qismən lentdə də saxlayır");
  assert.ok(APP.includes("const d = S.data && Date.now() - k.at < NEWS_FULL_MS ? keyDiff(homeKey(), k.key) : 2;"), "restoreHome qismən lentdə də qaytarır");
  assert.ok(APP.includes("S.viewHome = home;"), "ilk ekran da ana səhifə sayılır");
});

test("tıxac → geri: the Tıxac page filters the feed for road news once per feed, not on every render", async () => {
  const { view } = await import(url.pathToFileURL(path.join(root, "assets/tixac-sehife.js")).href);
  const ctx = app(), h = run(ctx, "tixHelpers")();
  const at = new Date(Date.now() - 20 * 60e3).toISOString();
  h.S.lang = "az";
  h.S.data = { articles: [{ id: "1", title: "Bakıda Babək prospektində tıxac yaranıb", lang: "az", source: "APA", sourceUrl: "https://apa.az/1", publishedAt: at, category: "cemiyyet" }] };
  let calls = 0; const roadItems = h.roadItems;
  const hh = { ...h, roadItems: l => { calls++; return roadItems(l); } };
  const first = view(hh);
  assert.ok(first.includes("Babək prospektində tıxac") && first.includes("1 xəbər"), "yol xəbəri görünür");
  const big = calls;
  view(hh); view(hh);
  const rows = hh.S.data.articles;
  assert.ok(big >= 1, "ilk çəkiliş lenti süzür");
  // Sonrakı çəkilişlərdə roadItems yalnız artıq süzülmüş (az) sətirlərlə çağırılır, bütün lentlə yox.
  let whole = 0; const spy = { ...h, roadItems: l => { if (l === rows) whole++; return roadItems(l); } };
  view(spy); view(spy);
  assert.equal(whole, 0, "eyni lentdə bütün lent yenidən süzülmür");
  h.S.data = { articles: [...rows] };
  view(spy);
  assert.equal(whole, 0, "yeni lent (başqa massiv) — öz yaddaşı");
  let fresh = 0; const spy2 = { ...h, roadItems: l => { if (l === h.S.data.articles) fresh++; return roadItems(l); } };
  h.S.data = { articles: [...rows] }; view(spy2);
  assert.equal(fresh, 1, "yeni lent bir dəfə süzülür");
});

test("Yol xəbəri eyni başlıq üçün bir dəfə yoxlanır, dil, tarix və başlıq dəyişəndə nəticə yenilənir", () => {
  const ctx = app();
  run(ctx, `S.lang="az"; let calls=0; const kind=roadKind;
    roadKind = t => { calls++; return kind(t); };
    const a = {title:"Bakıda tıxac", publishedAt:"2026-12-15T08:00:00Z"};
    const b = {title:"Yeni kitab", publishedAt:"2026-12-15T07:00:00Z"};
    roadItems([a,b]); roadItems([b,a])`);
  assert.equal(run(ctx, "calls"), 2);
  assert.equal(run(ctx, 'S.lang="ru"; roadItems([a,b]).length'), 0);
  assert.equal(run(ctx, 'S.lang="az"; b.title="Bakıda metro"; roadItems([b,a])[0].kind'), "tixac");
  assert.equal(run(ctx, 'b.publishedAt="2026-12-15T09:00:00Z"; roadItems([a,b])[0].kind'), "metro");
  assert.equal(run(ctx, "calls"), 3);
  assert.equal(run(ctx, 'a.title="Yeni kitab"; roadItems([a]).length'), 0);
  assert.equal(run(ctx, "calls"), 4);
});

const visible = html => html.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
async function traffic() {
  const ctx = app(), h = run(ctx, "tixHelpers")();
  const { view } = await import(url.pathToFileURL(path.join(root, "assets/tixac-sehife.js")).href);
  const article = (id, title, age) => ({id, title, lang: "az", source: "APA", sourceUrl: "https://apa.az/" + id,
    publishedAt: new Date(Date.now() - age * 60e3).toISOString(), category: "cemiyyet"});
  h.S.lang = "az";
  h.S.data = { articles: [
    article("1", "Bakıda Babək prospektində tıxac yaranıb", 20),
    article("2", "DYP: Bakıda bəzi küçələr bağlanacaq", 5 * 60),
    article("3", "DYP: Bakıda köhnə yol bağlanacaq", 13 * 60),
    article("4", "Bakıda Tbilisi prospektində qəza", 3 * 60),
  ] };
  return { S: h.S, draw: () => view(h) };
}

test("Tıxac: streets, actual route delays, districts, watched roads and official news appear in the first render", async () => {
  const { S, draw } = await traffic();
  const t = Date.now() - 3 * 60e3, watch = require("../.github/scripts/tixac.cjs").WATCH;
  S.tix = { updatedAt: new Date(t).toISOString(), counted: 120, jammed: 1, errors: 0,
    streets: [{name: "Təbriz <b>küçəsi</b>", dir: "şəhərə doğru", level: "sixtixac", text: "sıx tıxac", jamKm: "0,9", jamM: 912, extra: 5, at: t}],
    routes: [{name: "Mərkəz — 28 May — Xətai", dir: "şəhərə doğru", rayon: "Nəsimi", min: 27, typ: 16, km: "9,4", jamM: 1234, knownM: 5170},
      {name: "Mərdəkan — Qala", dir: "şəhərə doğru", rayon: "Xəzər", min: 18, typ: 18, jamM: 0},
      {name: "Badamdar — Bayıl", dir: "şəhərə doğru", rayon: "Səbail", min: 13, typ: 13, jamM: null}],
    rayons: [["Nəsimi", 7, "1,2"], ["Xəzər", 2, "0,0"], ["Yasamal <b>", 0, "0,0"]],
    districts: { "Nəsimi": {jam: 1234, mod: 0, known: 4300}, "Xəzər": {jam: 0, mod: 823, known: 5000}, "Yasamal <b>": {jam: 0, mod: 0, known: 3000} },
    watch: watch.map((name, i) => [name, ["?", "leng", "tixac", "sixtixac"][i] || "serbest", i === 2 || i === 3 ? "1,7" : "0,0"]),
    watchMetres: Object.fromEntries(watch.map((name, i) => [name, [null, 0, 1712, 1734, 0, 28, 0, 0][i]])),
    events: [{t, kind: "pis", text: "Yolda <b>təmir</b> gedir"}] };
  const html = draw(), text = visible(html);
  assert.match(html, /\btix-data\b[^]*\btix-districts\b/);
  assert.doesNotMatch(html, /<iframe\b|Waze|Yandex|xəritə|vtomatik|undefined|NaN/iu);
  assert.doesNotMatch(text, /\d+\s*\/\s*10|0[–-]10|\bbal(?:ı)?\b/iu);
  for (const s of ["Yolların vəziyyəti", "Rayonlar üzrə vəziyyət", "Səkkiz əsas yol", "Marşrutlar üzrə vaxt", "Son dəyişikliklər", "Rəsmi elanlar", "Yol xəbərləri", "Mapbox", ...watch])
    assert.ok(text.includes(s), s);
  assert.ok(text.indexOf("Yolların vəziyyəti") < text.indexOf("Yol xəbərləri"), "ölçülər xəbər lentindən əvvəl görünür");
  assert.match(text, /Təbriz &lt;b&gt;küçəsi&lt;\/b&gt;/);
  assert.match(text, /Yolda &lt;b&gt;təmir&lt;\/b&gt; gedir/);
  assert.match(text, /Yasamal &lt;b&gt;/);
  assert.match(text, /şəhərə doğru/);
  assert.match(text, /912 m/);
  assert.match(text, /5 dəq/);
  assert.match(text, /Mərkəz — 28 May — Xətai/);
  assert.match(text, /27 dəq/);
  assert.match(text, /11 dəq/, "27 dəqiqəlik yol adi vaxtdan 11 dəqiqə çox çəkir");
  assert.match(text, /Nəsimi rayonu 1,234 km boyunca tıxac var/);
  assert.match(text, /Xəzər rayonu Tıxac yoxdur. 823 m boyunca hərəkət ləngdir/);
  const rows = [...html.matchAll(/<li\b[^>]*>([^]*?)<\/li>/g)].map(m => visible(m[1]));
  const row = name => rows.find(s => s.startsWith(name + " ")) || "";
  assert.match(row("Mərkəz — 28 May — Xətai"), /1,234 km/, "marşrutun tıxac uzunluğu ümumi yol məsafəsindən ayrıdır");
  assert.match(row("Mərkəz — 28 May — Xətai"), /Ölçülən hissə · 5,17 km/, "bütün 9,4 km ölçülmüş kimi görünmür");
  assert.match(row("Mərdəkan — Qala"), /Tıxac yoxdur/);
  assert.match(row("Badamdar — Bayıl"), /ölçülməyib/iu);
  assert.doesNotMatch(row("Badamdar — Bayıl"), /Tıxac yoxdur/);
  assert.match(row(watch[0]), /Ölçülməyib/, "ölçülməyən əsas yol sərbəst sayılmır");
  assert.doesNotMatch(row(watch[0]), /Tıxac yoxdur/);
  assert.match(row(watch[2]), /1,712 km/);
  assert.match(row(watch[3]), /1,734 km/);
  assert.match(row(watch[4]), /Tıxac yoxdur/);
  assert.match(row(watch[5]), /28 m/);
  assert.doesNotMatch(text, /təxminən|1,7 km|900 m/iu, "təzə ölçülər yuvarlaq kilometrdən bərpa edilmir");
  assert.match(text, /Rəsmi elanlar.*DYP: Bakıda bəzi küçələr bağlanacaq/);
  assert.match(text, /Yol xəbərləri.*Babək prospektində tıxac/);
  assert.match(html, /href="https:\/\/apa\.az\/2"/);
  assert.doesNotMatch(text, /köhnə yol|Tbilisi prospektində qəza/, "rəsmi elan 12 saat, yerli xəbər 2 saat qalır");
});

test("Tıxac: partial or late measurements are labelled, and older street rows are not shown as current", async () => {
  const { S, draw } = await traffic();
  const t = Date.now() - 60 * 60e3;
  S.tix = { updatedAt: new Date(t).toISOString(), counted: 4, jammed: 1, errors: 1,
    streets: [{name: "Təzə küçə", level: "tixac", at: t}, {name: "Əvvəlki küçə", level: "sixtixac", at: t - 60e3}],
    events: [{t: t - 13 * 3600e3, text: "Köhnə hadisə"}],
    rayons: [["Nəsimi", 0, "0,2"], ["Xəzər", 2, "0,0"]] };
  const text = visible(draw());
  assert.match(text, /Yeni ölçü yoxdur.*vəziyyət dəyişmiş ola bilər/);
  assert.match(text, /Bəzi marşrutlar üzrə məlumat alınmayıb/);
  assert.match(text, /Təzə küçə/);
  assert.match(text, /Nəsimi rayonu .*təxminən 200 m/iu);
  assert.match(text, /Xəzər rayonu Bəzi hissələrdə hərəkət ləngdir/);
  assert.doesNotMatch(text, /Əvvəlki küçə|Köhnə hadisə|sərbəst|\/10/iu);
});

test("Tıxac: stale or unavailable measurements never imply clear roads, and news still works", async () => {
  const { S, draw } = await traffic();
  for (const state of ["loading", "error", "stale", "invalid"]) {
    S.tixLoading = state === "loading"; S.tixError = state === "error";
    S.tix = S.tixLoading || S.tixError ? null : { updatedAt: state === "invalid" ? "?" : new Date(Date.now() - 3 * 3600e3).toISOString(),
      streets: [{name: "Köhnə küçə", level: "tixac", jamKm: "3,1"}], events: [{t: Date.now(), text: "Köhnə hadisə"}] };
    const html = draw(), text = visible(html);
    assert.match(html, /\btix-data\b/, state);
    assert.doesNotMatch(text, /Köhnə küçə|Köhnə hadisə|sərbəst|ciddi tıxac yoxdur|xəritə/iu, state);
    assert.match(text, /DYP: Bakıda bəzi küçələr bağlanacaq/, state);
    assert.match(text, /Babək prospektində tıxac/, state);
    assert.match(text, state === "loading" ? /Yenilənir/ : state === "error" ? /Məlumat alınmadı/ : /Yeni ölçü yoxdur/, state);
  }
});

test("Tıxac: parallel loads share one request, success refreshes after five minutes, failure retries after one minute", async () => {
  const ctx = app();
  ctx.now = Date.now();
  const calls = [], data = () => ({ updatedAt: new Date(ctx.now).toISOString(), events: [], streets: [] });
  ctx.fetch = async u => { calls.push(u); return {ok: calls.length !== 2, json: async () => data()}; };
  const S = run(ctx, 'Date.now = () => now; location.hash = "#/tixac"; S.tixView = () => ""; let renders = 0; renderView = () => { renders++ }; S');
  const load = run(ctx, "loadTixac");
  await Promise.all([load(), load()]);
  assert.equal(calls.length, 1);
  assert.match(calls[0], /^https:\/\/raw\.githubusercontent\.com\/8ulduz\/8ulduz\/tixac\/tixac\.json\?/);
  const first = S.tix;
  assert.equal(first.updatedAt, data().updatedAt);
  ctx.now += 5 * 60e3 - 1; await load();
  assert.equal(calls.length, 1);
  ctx.now++; await load();
  assert.equal(calls.length, 2);
  assert.ok(S.tixError && !S.tixLoading);
  assert.equal(S.tix, first, "son sağlam ölçü saxlanır");
  assert.equal(run(ctx, "renders"), 2, "xəta dərhal görünür");
  ctx.now += 60e3 - 1; await load();
  assert.equal(calls.length, 2);
  ctx.now++; await load();
  assert.equal(calls.length, 3);
  assert.ok(!S.tixError && !S.tixLoading);
  assert.equal(S.tix.updatedAt, data().updatedAt);
  assert.equal(run(ctx, "renders"), 3);
});

test("tıxac → geri: the video strip checks its list in idle time, not in the frame the home page comes back", () => {
  const v = read("assets/vlent.js");
  assert.ok(v.includes("(globalThis.requestIdleCallback || setTimeout)(fresh, { timeout: 2000 });"), "IntersectionObserver-də fresh() boş anda");
  assert.ok(!/if \(swap\(\)\) return;\n    fresh\(\);/.test(v), "qayıdış kadrında siyahı yoxlanmır");
});

test("tıxac → geri: the speed tool measures the owner's path on a phone (4× CPU, Android process model)", () => {
  const s = read(".github/scripts/speed.cjs"), B = JSON.parse(read("tests/budce.json")).speed;
  assert.ok(s.includes('const ANDROID_FLAGS = ["--disable-site-isolation-trials"') && s.includes("await browser({ android: true, tixac: true })"), "ayrıca Chrome, Android proses modeli");
  assert.ok(s.includes('TIX_FULL = "#view .tix-data"'), "başlıqdan sonra ölçü bölməsinin də çəkilməsi gözlənir");
  assert.ok(s.includes(`'.tabbar [data-tab="traffic"]'`) && s.includes('send("Page.navigateToHistoryEntry"'), "aşağı paneldə həqiqi toxunuş, brauzerin geri düyməsi");
  for (const k of ["tixac.kecid", "tixac.geri", "tixac.uzun"]) { assert.ok(typeof B[k] === "number" && B[k] > 0, `budce.json speed.${k}`); assert.ok(s.includes(`"${k}"`), `speed.cjs ${k}-i yoxlayır`); }
  assert.ok(s.includes('must("tixac.kecid", !r.kecidSkel, "Tıxac basılanda skelet göründü")') && s.includes('"geri qayıdanda skelet göründü"') && s.includes("sürüşmə yeri itdi"), "skelet və sürüşmə yeri də yoxlanır");
  assert.equal(Number(process.env.SPEED_CPU || 4), 4);
  assert.ok(s.includes("const CPU = Number(process.env.SPEED_CPU || 4);"), "bütün ölçülər 4× prosessorla");
});
