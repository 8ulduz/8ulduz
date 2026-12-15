// Sahibin şikayəti (2026-12-06, telefon, Android Chrome; ekranda Tıxac əvəzinə ana səhifənin boz skeleti): «sayt ümumiyyətlə gec işləyir.
// bu tıxacı basanda oldu. geri də çox çətin qayıdır». Ölçü (.github/scripts/speed.cjs «tixac» hissəsi, 4× prosessor, Android proses modeli):
//  • lent hələ qismən (first.json) olanda #/tixac tam lenti gözləyirdi və ana səhifənin skeletini göstərirdi (keçid 1,6–2,1 s);
//  • Tıxac modulu gələnə qədər (bir RTT) də yenə həmin skelet çıxırdı (hər dəfə);
//  • qismən lentdə ana səhifə saxlanmırdı: geri qayıdanda yenidən qurulurdu (0,7–1,0 s, sürüşmə yeri itirdi);
//  • Tıxac səhifəsi hər çəkilişdə bütün lenti roadKind-dan keçirirdi (~80 ms), Videolent zolağı qayıdış anında siyahını yoxlayırdı (~150 ms);
//  • Waze iframe-i səhifə ilə birlikdə yüklənirdi (Android-də əsas axında): indi səhifə boyandıqdan sonra boş anda (2026-11-14 qərarı
//    «düyməsiz, dərhal» qüvvədədir — tests/browser-logic.test.cjs dəyişmir; koordinator 2026-12-06: «B olsun»).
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

test("tıxac → geri: the Waze map has no button but loads after the page is painted, in idle time, into a same-size frame", async () => {
  const mod = await import(url.pathToFileURL(path.join(root, "assets/tixac-sehife.js")).href);
  const ctx = app(), h = run(ctx, "tixHelpers")();
  h.S.lang = "az"; h.S.data = { articles: [] };
  const calls = [];
  globalThis.requestAnimationFrame = f => { calls.push("raf"); f(); return 1; };
  const realST = globalThis.setTimeout;
  globalThis.setTimeout = f => { calls.push("timeout"); f(); return 1; };
  let idle = null;
  globalThis.requestIdleCallback = (f, o) => { calls.push("idle " + o.timeout); idle = f; return 1; };
  const tpl = { swapped: null, previousElementSibling: { removed: false, matches: s => s === ".tix-ph", remove() { this.removed = true; } }, content: "IFRAME", replaceWith(x) { this.swapped = x; } };
  let asked = null;
  globalThis.document = { querySelector: s => { asked = s; return tpl; } };
  try {
    const html = mod.view(h);
    const at = html.indexOf('<div class="tix-map" id="tix-map">');
    const box = html.slice(at, html.indexOf('<div class="tix-bar">', at));
    assert.ok(box.startsWith('<div class="tix-map" id="tix-map"><iframe class="tix-ph" title="Xəritə yüklənir" tabindex="-1" aria-hidden="true"></iframe><template class="tix-tpl"><iframe title="Waze canlı xəritə" src="https://embed.waze.com/iframe?'), "əvvəl src-siz eyni ölçülü yer, Waze xəritəsi şablonda (düymə yoxdur)");
    assert.ok(!/<button[^>]*tix-(map|open)/.test(html), "xəritə üçün düymə yoxdur");
    assert.deepEqual(calls, ["raf", "timeout", "idle 1500"], "kadrdan sonra, boş anda (ən gec 1,5 s)");
    assert.equal(tpl.swapped, null, "view() özü heç nə yükləmir");
    mod.view(h);
    assert.equal(calls.length, 3, "gözləyən yükləmə varsa ikinci dəfə planlanmır");
    idle();
    assert.equal(asked, "#tix-map template.tix-tpl");
    assert.ok(tpl.previousElementSibling.removed && tpl.swapped === "IFRAME", "boş yer gedir, xəritə yerinə qoyulur");
    globalThis.document = { querySelector: () => null };
    mod.view(h); idle();
    assert.equal(calls.length, 6, "növbəti çəkiliş yenidən planlayır; oxucu çıxıbsa (şablon yoxdur) heç nə yüklənmir");
  } finally { delete globalThis.requestAnimationFrame; delete globalThis.requestIdleCallback; delete globalThis.document; globalThis.setTimeout = realST; }
});

test("tıxac → geri: the video strip checks its list in idle time, not in the frame the home page comes back", () => {
  const v = read("assets/vlent.js");
  assert.ok(v.includes("(globalThis.requestIdleCallback || setTimeout)(fresh, { timeout: 2000 });"), "IntersectionObserver-də fresh() boş anda");
  assert.ok(!/if \(swap\(\)\) return;\n    fresh\(\);/.test(v), "qayıdış kadrında siyahı yoxlanmır");
});

test("tıxac → geri: the speed tool measures the owner's path on a phone (4× CPU, Android process model)", () => {
  const s = read(".github/scripts/speed.cjs"), B = JSON.parse(read("tests/budce.json")).speed;
  assert.ok(s.includes('const ANDROID_FLAGS = ["--disable-site-isolation-trials"') && s.includes("await browser({ android: true, tixac: true })"), "ayrıca Chrome, iframe əsas axında (Android kimi)");
  assert.ok(s.includes(`'.tabbar [data-tab="traffic"]'`) && s.includes('send("Page.navigateToHistoryEntry"'), "aşağı paneldə həqiqi toxunuş, brauzerin geri düyməsi");
  for (const k of ["tixac.kecid", "tixac.geri", "tixac.uzun"]) { assert.ok(typeof B[k] === "number" && B[k] > 0, `budce.json speed.${k}`); assert.ok(s.includes(`"${k}"`), `speed.cjs ${k}-i yoxlayır`); }
  assert.ok(s.includes('must("tixac.kecid", !r.kecidSkel, "Tıxac basılanda skelet göründü")') && s.includes('"geri qayıdanda skelet göründü"') && s.includes("sürüşmə yeri itdi"), "skelet və sürüşmə yeri də yoxlanır");
  assert.equal(Number(process.env.SPEED_CPU || 4), 4);
  assert.ok(s.includes("const CPU = Number(process.env.SPEED_CPU || 4);"), "bütün ölçülər 4× prosessorla");
});
