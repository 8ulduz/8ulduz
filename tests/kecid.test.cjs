// Keçidlər (sahib, 2026-11-09: «keçidlər gözqırpımında»): ana səhifənin DOM-u kənara çıxanda saxlanır, bölmə hovuzu yaddaşda qalır,
// axtarış mətni id ilə saxlanır, tarix sırası sadə sətir müqayisəsi ilə, keçidə toxunan anda lazım olan fayl istənir.
// Ölçülər və səbəblər docs/qirmizi-xetler.md §3-də (2026-11-09, keçidlər).
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"), vm = require("node:vm"), path = require("node:path");
const root = path.join(__dirname, "..");
const read = f => fs.readFileSync(path.join(root, f), "utf8").replace(/\r\n/g, "\n");
const APP = read("assets/app.js");
const ISO = /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\+00:00$/;

// Testlərin saxta brauzeri: DOM yoxdur, yalnız HTML və vəziyyət. timers: setTimeout çağırışları (idle-in ehtiyat yolu) buraya yazılır.
function app({ phone = false, timers = [], extra = {} } = {}) {
  const ctx = vm.createContext({
    console, URL, AbortController, TextEncoder, btoa,
    setTimeout: (f, ms) => timers.push([f, ms]), clearTimeout() {}, setInterval: () => 0, clearInterval() {},
    addEventListener() {}, localStorage: { getItem() { return null; }, setItem() {}, removeItem() {} },
    location: { hash: "#/" }, navigator: { onLine: true }, window: { addEventListener() {} }, history: { replaceState() {} },
    document: { documentElement: { dataset: {} }, hidden: false, addEventListener() {}, querySelector() { return null; }, querySelectorAll() { return []; },
      createElement() { return { _v: "", set innerHTML(v) { this._v = String(v); }, get innerHTML() { return this._v; }, get value() { return this._v; }, get content() { return { html: this._v, children: [] }; }, children: [] }; },
      createDocumentFragment() { return { nodes: [], append(...n) { this.nodes.push(...n); } }; } },
    matchMedia: q => ({ matches: phone && String(q).includes("hover:none") }), requestAnimationFrame: () => 0,
    ...extra,
  });
  vm.runInContext(APP.split("\napplyPrefs();\n")[0], ctx);
  vm.runInContext("render = () => {}; renderTopbar = () => {}; checkBreaking = () => {}; primeHeroImage = () => {}; requestRender = () => {}; loadArchive = async () => {};", ctx);
  return ctx;
}
const run = (ctx, code) => vm.runInContext(code, ctx);

test("keçid: every publishedAt in the shipped data has one UTC format, so the plain string order of newest() equals the old localeCompare order", () => {
  const files = ["data/news.json", "data/latest.json", "data/first.json", ...fs.readdirSync(path.join(root, "data/arxiv")).filter(f => f.endsWith(".json")).map(f => "data/arxiv/" + f)];
  let n = 0;
  for (const f of files) for (const a of JSON.parse(read(f)).articles || []) for (const v of [a.publishedAt, ...(a.alts || []).map(x => x.publishedAt)]) {
    n++;
    assert.match(String(v), ISO, `${f}: «${v}» — updater.py (_norm_iso) bütün tarixləri UTC, saniyə dəqiqliyi ilə yazır; başqa format sətir sırasını pozar`);
  }
  assert.ok(n > 1000, "məlumat faylları oxundu");
  assert.ok(read("updater.py").includes('return dt.astimezone(datetime.timezone.utc).isoformat(timespec="seconds")'), "updater.py _norm_iso formatı saxlayır");
  const newest = run(app(), "newest");
  const rows = ["2026-11-09T12:00:00+00:00", "2026-11-09T12:00:01+00:00", "", undefined, "2025-01-01T00:00:00+00:00", "2026-11-09T11:59:59+00:00", "2026-11-09T12:00:00+00:00"].map((publishedAt, i) => ({ i, publishedAt }));
  const old = (x, y) => (y.publishedAt || "").localeCompare(x.publishedAt || "");
  assert.deepEqual([...rows].sort(newest).map(a => a.i), [...rows].sort(old).map(a => a.i), "eyni sıra (boş tarix sonda, bərabərlər yerində)");
  assert.ok(!/publishedAt \|\| ""\)\.localeCompare/.test(APP), "publishedAt sırasında localeCompare qalmayıb (4 100 sətirdə 2,7 → 0,9 ms)");
});

test("keçid: byDate caches each row's timestamp and still orders like a fresh Date parse, also after a row's date changes", () => {
  const byDate = run(app(), "byDate");
  const rows = [["a", "2026-11-09T12:00:00+00:00"], ["b", "2026-11-09T12:00:00.500Z"], ["c", "2026-11-08T23:00:00+04:00"], ["d", "yanlış"], ["e", "2026-11-09T12:00:01+00:00"], ["f", undefined]].map(([id, publishedAt]) => ({ id, publishedAt }));
  const naive = list => [...list].sort((x, y) => new Date(y.publishedAt).getTime() - new Date(x.publishedAt).getTime());
  assert.deepEqual(Array.from(byDate(rows), a => a.id), naive(rows).map(a => a.id));
  assert.deepEqual(Array.from(byDate(rows), a => a.id), naive(rows).map(a => a.id), "ikinci çağırış (yaddaşdan) eyni");
  rows[0].publishedAt = "2030-01-01T00:00:00+00:00";
  assert.equal(byDate(rows)[0].id, "a", "tarixi dəyişən sətir yeni yerinə düşür (yaddaş sahəni yoxlayır)");
});

test("keçid: search text is cached by story id across re-merged clones and rebuilt when the title, summary or source count changes", () => {
  const ctx = app(), searchText = run(ctx, "searchText");
  const a = { id: "x1", title: "Bakıda yeni yol", summary: "Xülasə", source: "APA", sourceUrl: "https://apa.az/1", alts: [{ source: "Report" }] };
  const s1 = searchText(a);
  assert.equal(searchText({ ...a }), s1, "klon eyni yaddaşı alır (collapseExact hər qurmada sətri klonlayır, obyekt açarı boşa düşürdü)");
  assert.equal(s1.t, "bakida yeni yol");
  assert.ok(s1.rest.includes("report") && s1.rest.includes("xulase"));
  assert.notEqual(searchText({ ...a, title: "Bakıda köhnə yol" }), s1, "başlıq dəyişdi");
  assert.notEqual(searchText({ ...a, summary: "Başqa" }), s1, "xülasə dəyişdi");
  assert.notEqual(searchText({ ...a, alts: [] }), s1, "mənbə sayı dəyişdi");
  assert.equal(run(ctx, "SEARCH_TEXT instanceof Map"), true);
  assert.ok(APP.includes("if (SEARCH_TEXT.size >= 2e4) SEARCH_TEXT.clear();"), "yaddaş sərhədsiz böyümür");
});

test("keçid: a section pool is rebuilt only when its own rows, its archive or the withdrawals change — a minute refresh with the same content reuses it", () => {
  const ctx = app();
  const at = new Date().toISOString().replace(/\.\d+Z$/, "+00:00");
  const row = (id, category) => ({ id, title: "Xəbər " + id, summary: "", category, source: "APA", sourceUrl: "https://apa.az/" + id, publishedAt: at, lang: "az" });
  ctx.rows = [row("g1", "gundem"), row("s1", "siyaset"), row("i1", "idman")];
  run(ctx, 'S.data = { articles: rows }; S.archive = { gundem: { at: Date.now(), rows: [{ ...rows[0], id: "g1a" }, { id: "g0", title: "Köhnə gündəm xəbəri", category: "gundem", source: "Report", sourceUrl: "https://report.az/g0", publishedAt: "2026-11-01T10:00:00+00:00", lang: "az" }] } };');
  const pool = s => run(ctx, `catPool(${JSON.stringify(s)}, S.data.articles.filter(a => a.category === ${JSON.stringify(s)}))`);
  const p1 = pool("gundem");
  assert.deepEqual(Array.from(p1, a => a.id), ["g1", "g0"], "lent + arxiv birləşir, eyni keçid bir dəfə, ən yenisi üstdə");
  run(ctx, "S.data = { articles: S.data.articles.map(a => ({ ...a })) }"); // dəqiqəlik lent: yeni obyektlər, eyni məzmun
  assert.equal(pool("gundem"), p1, "məzmun eynidirsə hovuz yenidən qurulmur (collapseExact 1×-də 10–14 ms idi)");
  run(ctx, "globalThis.__json = 0; const J = JSON.stringify; JSON.stringify = (...a) => (__json++, J(...a));");
  assert.equal(pool("gundem"), p1);
  assert.equal(run(ctx, "__json"), 0, "eyni S.data: məzmun müqayisəsi də edilmir («Daha çox», alt düymə)");
  run(ctx, "S.data = { articles: [...S.data.articles, { ...S.data.articles[1], id: 's2', sourceUrl: 'https://apa.az/s2' }] }");
  assert.equal(pool("gundem"), p1, "başqa bölmənin yeni xəbəri gündəmin hovuzuna toxunmur");
  run(ctx, "S.data = { articles: [...S.data.articles, { ...S.data.articles[0], id: 'g2', sourceUrl: 'https://apa.az/g2' }] }");
  const p2 = pool("gundem");
  assert.notEqual(p2, p1);
  assert.ok(p2.some(a => a.id === "g2"), "bölmənin yeni xəbəri hovuza düşür");
  run(ctx, "S.data = { articles: S.data.articles.map(a => a.id === 'g1' ? { ...a, title: 'Başlıq düzəldi' } : a) }");
  const p3 = pool("gundem");
  assert.ok(p3 !== p2 && p3.some(a => a.title === "Başlıq düzəldi"), "başlıq düzəlişi görünür");
  run(ctx, "S.archive.gundem.rows = [...S.archive.gundem.rows]");
  const p4 = pool("gundem");
  assert.notEqual(p4, p3, "arxiv gələndə yenidən");
  run(ctx, "removedIds.add('yox')");
  assert.notEqual(pool("gundem"), p4, "silinmə siyahısı dəyişəndə yenidən");
  assert.notEqual(pool("sondeqiqe"), pool("sondeqiqe"), "«son dəqiqə» saatla dəyişir: yaddaşda saxlanmır");
  assert.ok(APP.includes("list = catPool(slug, list);") && !APP.includes("list = byDate(withArchive(slug, list));"), "sectionView hovuzu buradan alır");
});

test("keçid: on a phone late() keeps the deferred cards in LATE_HTML and leaves only a keyed empty template in the page; lateContent rebuilds them", () => {
  const ctx = app({ phone: true });
  const html = run(ctx, 'late(["<b>1</b>", "<b>2</b>", "<b>3</b>"], 1)');
  const key = (html.match(/<template data-late="([^"]+)"><\/template>$/) || [])[1];
  assert.ok(key, html);
  assert.equal(html, `<b>1</b><template data-late="${key}"></template>`, "səhifə sətrində yalnız açar");
  assert.equal(run(ctx, `LATE_HTML.get(${JSON.stringify(key)})`), "<b>2</b><b>3</b>");
  assert.equal(run(ctx, 'late(["<b>1</b>", "<b>2</b>", "<b>3</b>"], 1)'), html, "eyni məzmun eyni açar: S.viewPage müqayisəsi dəyişmir");
  ctx.t = { dataset: { late: key } };
  assert.equal(run(ctx, "lateContent(t).html"), "<b>2</b><b>3</b>", "doldurma yaddaşdan");
  assert.equal(run(ctx, 'late(["a", "b"], 5)'), "ab", "sayı azdırsa şablon yoxdur");
  assert.equal(run(app(), 'late(["<b>1</b>", "<b>2</b>"], 1)'), "<b>1</b><b>2</b>", "kompüterdə hamısı birdən");
  assert.ok(APP.includes("recent(LATE_HTML, k, h, 40);"), "yaddaş həddi");
  assert.ok(APP.includes('next.content.querySelectorAll?.("template[data-late]").forEach(t => { const c = lateContent(t); if (c) lateSwap(t, c); });'), "dolmuş səhifənin yenidən çəkilişi şablonu yaddaşdan açır");
  // Bölmə səhifəsi (sahib 2026-11-26: «sıçramalar»): sonraya saxlanan kartların yeri boş saxlanır (yığcam kart 206 px), doldurulanda boşluq
  // gedir — əvvəl 6 kartdan sonra altbilgi görünürdü və 42 kart gələndə onu itələyirdi (CLS 1,0). Oxucu sürüşdürməyə başlayan kimi doldurulur.
  const padded = run(ctx, 'late(["<b>1</b>", "<b>2</b>", "<b>3</b>"], 1, 206)');
  assert.ok(padded.startsWith(html) && padded.endsWith('<div class="late-pad" style="height:412px"></div>'), padded);
  assert.equal(run(ctx, 'late(["<b>1</b>", "<b>2</b>", "<b>3</b>"], 1, 0)'), html, "slayderdə (üfüqi) boşluq yoxdur");
  const box = { removed: 0, remove() { this.removed++; } }, tpl = { nextElementSibling: { className: "late-pad", remove: () => box.remove() }, with: null, replaceWith(c) { this.with = c; } };
  ctx.tpl = tpl; run(ctx, 'lateSwap(tpl, "C")');
  assert.deepEqual([box.removed, tpl.with], [1, "C"], "doldurma boşluğu silir");
  assert.ok(APP.includes("late(shown.map((a, i) => cardAt(a, \"h2\", \"\", i < FIRST_PICS)), LATE_LIST, 206)") && APP.includes('addEventListener("scroll", lateFill, { once: true, passive: true })'));
});

test("keçid: the home DOM is kept when leaving and put back on return; a changed feed refreshes it in idle time, a changed language or 10 minutes discard it", () => {
  const timers = [], ctx = app({ timers });
  const node = () => ({ matches: () => false, querySelector: () => null, querySelectorAll: () => [], closest: () => null });
  const kids = [node(), node()];
  ctx.v = { childNodes: kids, firstChild: kids[0], children: kids, got: null, replaceChildren(f) { this.got = f; }, querySelector: () => null, querySelectorAll: () => [] };
  run(ctx, 'S.data = { articles: [] }; S.partial = false; S.viewPage = "<p>ev</p>"; S.lang = "az";');
  const K = n => Array.from({ length: 18 }, (_, i) => i === n ? "x" : i);
  assert.deepEqual(Array.from(run(ctx, `[keyDiff(${JSON.stringify(K(-1))}, ${JSON.stringify(K(-1))}), keyDiff(${JSON.stringify(K(0))}, ${JSON.stringify(K(-1))}), keyDiff(${JSON.stringify(K(9))}, ${JSON.stringify(K(-1))}), keyDiff(${JSON.stringify(K(10))}, ${JSON.stringify(K(-1))})]`)), [0, 1, 1, 2], "ilk on sahə (lent, arxiv, dəqiqə, sonradan gələn məlumat faylları) yumşaq, qalanı sərt");
  assert.equal(run(ctx, "homeKey().length"), 18); // S.prezOpen çıxdı (2026-12-10: Zuğulba telefonda pəncərədir)
  // 2026-12-06: qismən lentdə Tıxaca keçən oxucu qayıdanda video, futbol, sosial… artıq gəlmiş olur — DOM atılmır, boş anda yamanır.
  run(ctx, 'globalThis.__k = homeKey(); S.video = { items: [] }; S.football = {}; S.sports = {}; S.social = {}; S.warn = []; S.ads = {}; S.og = {}');
  assert.equal(run(ctx, "keyDiff(homeKey(), __k)"), 1, "sonradan gələn məlumat faylları yumşaqdır");
  run(ctx, 'S.video = S.football = S.sports = S.social = S.warn = S.ads = undefined; S.og = undefined');
  run(ctx, 'globalThis.__k = homeKey(); S.lang = "ru"');
  assert.equal(run(ctx, "keyDiff(homeKey(), __k)"), 2, "dil dəyişibsə atılır");
  run(ctx, 'S.lang = "az"');
  run(ctx, 'globalThis.__k = homeKey(); S.error = "şəbəkə"');
  assert.equal(run(ctx, "keyDiff(homeKey(), __k)"), 2, "xəta zolağı yaranıb: saxlanan DOM-da yoxdur, yenidən qurulur");
  run(ctx, "S.error = null");
  run(ctx, "keepHome(v)");
  assert.equal(run(ctx, "S.viewPage"), null, "yeni səhifə boş qutuya çəkilir");
  assert.equal(run(ctx, "S.homeKeep.frag.nodes.length"), 2, "üst düyünlər parçaya köçdü");
  assert.equal(run(ctx, "S.homeKeep.page"), "<p>ev</p>");
  const frag = run(ctx, "S.homeKeep.frag");
  assert.equal(run(ctx, "restoreHome(v)"), true, "eyni açar: geri qoyulur");
  assert.equal(ctx.v.got, frag);
  assert.equal(run(ctx, "S.viewPage"), "<p>ev</p>", "səhifə sətri qayıdır: növbəti eyni çəkiliş DOM-a toxunmur");
  assert.equal(run(ctx, "S.homeKeep"), null);
  assert.equal(run(ctx, "S.lateDone"), run(ctx, "lateKey()"), "dolmuş siyahı dolmuş sayılır");
  assert.equal(timers.length, 0, "açar eynidirsə boş anda çəkiliş yoxdur");
  run(ctx, "keepHome(v); S.data = { articles: [] };");
  assert.equal(run(ctx, "restoreHome(v)"), true, "lent dəyişib: köhnə DOM dərhal, təzəsi boş anda");
  assert.deepEqual(timers.map(t => [t[0].name, t[1]]), [["renderView", 500]]);
  ctx.v.got = null;
  run(ctx, 'keepHome(v); S.lang = "ru";');
  assert.equal(run(ctx, "restoreHome(v)"), false, "dil dəyişib: saxlanan atılır");
  assert.equal(ctx.v.got, null);
  assert.equal(run(ctx, "S.homeKeep"), null);
  run(ctx, 'S.viewPage = "<p>ev</p>"; keepHome(v); S.homeKeep.at -= NEWS_FULL_MS + 1;');
  assert.equal(run(ctx, "restoreHome(v)"), false, "10 dəqiqədən köhnə saxlanmış atılır");
  // Sahib 2026-12-06 (telefon, «bu tıxacı basanda oldu. geri də çox çətin qayıdır»): ilk ekran (natamam lent, first.json) da saxlanır.
  // Əvvəl saxlanmırdı: tam lentdən əvvəl Tıxaca keçib qayıdan oxucunun ana səhifəsi yenidən qurulurdu (4×-də 0,7–1,0 s, sürüşmə yeri itirdi).
  timers.length = 0; ctx.v.got = null;
  run(ctx, 'S.viewPage = "<p>ev</p>"; S.partial = true; keepHome(v);');
  assert.ok(run(ctx, "S.homeKeep"), "ilk ekran (natamam lent) da saxlanır");
  run(ctx, "S.partial = false; S.data = { articles: [] };"); // arada tam lent gəldi
  assert.equal(run(ctx, "restoreHome(v)"), true, "tam lent arada gəlib: ilk ekranın DOM-u dərhal qayıdır");
  assert.deepEqual(timers.map(t => [t[0].name, t[1]]), [["renderView", 500]], "tam lent boş anda çəkilir");
  assert.ok(APP.includes("if (S.viewHome && !home) keepHome(v);") && APP.includes("if (!home || !restoreHome(v)) {") && APP.includes("S.viewHome = home;"), "renderView-da yer");
});

test("keçid: touching a link preloads what that page will need (archive, sports file, rare-page module, team module); startup is untouched", () => {
  const ctx = app();
  run(ctx, 'globalThis.calls = []; loadArchive = s => calls.push("arxiv:" + s); wantSports = () => calls.push("idman"); preTeam = () => calls.push("komanda"); loadPages = () => calls.push("sehife"); S.data = { articles: [] }; S.partial = false;');
  for (const h of ["#/bolme/sehiyye", "#/bolme/gundem?m=Quba", "#/bolme/cedvel", "#/bolme/valyuta", "#/haqqinda", "#/bolmeler", "#/menbeler?x=1", "#/komanda/premyer-liqa/qarabag", "#/xeber/abc", "#/", "#/secilmis", null]) run(ctx, `preload(${JSON.stringify(h)})`);
  assert.deepEqual(Array.from(run(ctx, "calls")), ["arxiv:heyat", "arxiv:gundem", "idman", "sehife", "sehife", "sehife", "komanda"], "«bolmeler» «bolme» ilə qarışmır");
  run(ctx, "calls.length = 0; S.partial = true; preload('#/bolme/gundem')");
  assert.deepEqual(Array.from(run(ctx, "calls")), [], "ilk ekran hələ dolmayıbsa arxiv istənmir (tam lentlə yarışmasın)");
  assert.ok(APP.includes(String.raw`const hashOf = a => a?.getAttribute("href")?.replace(/^\/(bolme\/(?!(?:namaz|hava|mezenne)\/)[^/?#]+).*/, "#/$1");`), 'əsl keçid (/bolme/<ad>/) daxili ünvana çevrilir: toxunuş və kursor eyni köməkçini işlədir');
  assert.ok(APP.includes(String.raw`document.addEventListener("pointerdown", e => { const h = hashOf(e.target.closest?.("a[href]")); if (h?.[0] == "#") preload(h); else preClub(e.target.closest?.("[data-club]")); }, { passive: true, capture: true });`), 'telefonda barmaq toxunan anda (keçid: preload, alt bölmə düyməsi: preClub)');
  assert.ok(APP.includes('const h = hashOf(item);') && APP.includes('preT = setTimeout(() => preload(h), 120);'), "kompüterdə kursor menyuda dayananda (keçid /bolme/<ad>/ olsa da)");
  assert.ok(APP.includes('if (["sources", "about", "sections"].includes(route().name)) renderView();'), "modul gələndə yalnız həmin səhifədəsə çəkilir");
});

// Sahib 2026-11-29: «bölmələrin və altbölmələrin ani açılması, oradakı şəkillərin ani yüklənməsi». Barmaq bölmə keçidinə toxunan andan klikə
// ~100 ms var: o anda bölmənin ilk kartlarının şəkilləri istənir və hovuzu qurulur; bölmə səhifəsinin ilk kartları tənbəl deyil.
test("keçid: touching a section link warms the pictures of its first cards and builds its pool; the first cards of a section page are not lazy (owner 2026-11-29)", () => {
  const made = [];
  class Img { constructor() { made.push(this); } set src(u) { this.u = u; this.policyAtSrc = this.referrerPolicy; } decode() { return Promise.resolve(); } }
  const ctx = app({ phone: true, extra: { Image: Img } });
  const row = (i, category, extra = {}) => ({ id: category + i, title: "Başlıq " + category + " " + i, summary: "", category, source: "Report", sourceUrl: "https://report.az/" + category + "/" + i, publishedAt: new Date(Date.now() - i * 6e4).toISOString(), imageUrl: "https://report.az/img/" + category + i + ".jpg", lang: "az", ...extra });
  ctx.rows = [...Array.from({ length: 9 }, (_, i) => row(i, "gundem")), ...Array.from({ length: 3 }, (_, i) => row(i, "dunya")), row(20, "gundem", { imageUrl: "" }), row(1, "idman", { lang: "en" }), row(2, "idman")];
  run(ctx, 'loadArchive = () => {}; S.lang = "az"; S.rawNews = rows; S.partial = false; publishNews();');
  run(ctx, 'preload("#/bolme/gundem")');
  const want = Array.from(run(ctx, 'catPool("gundem", S.data.articles.filter(a => a.category === "gundem")).slice(0, LATE_LIST).map(a => sized(imgUrl(a), 360))'));
  assert.equal(want.length, 6, "ilk LATE_LIST kart");
  assert.deepEqual(made.map(i => i.u), want, "kartdakı ünvanla eyni (sized(…, 360)): brauzer ikinci dəfə istəmir");
  assert.ok(made.every(i => i.policyAtSrc === "no-referrer"), "əvvəl siyasət, sonra ünvan: kartdakı sorğu ilə eyni");
  assert.equal(run(ctx, "S.warm.length"), 6, "isidilən şəkillər çəkilişə qədər saxlanır");
  assert.ok(run(ctx, 'POOLS.get("gundem").d === S.data'), "hovuz toxunuşda qurulub: klikdəki çəkiliş onu hazır tapır");
  made.length = 0; run(ctx, 'preload("#/bolme/idman")');
  assert.equal(made.length, 2, "idman bütün dillərdədir (səhifədəki kimi): ingiliscə kart da");
  made.length = 0; run(ctx, 'S.partial = true; preload("#/bolme/dunya")');
  assert.equal(made.length, 0, "ilk ekran hələ dolmayıbsa heç nə istənmir");
  made.length = 0; run(ctx, 'S.partial = false; preload("#/bolme/valyuta"); preload("#/bolme/cedvel"); preload("#/haqqinda")');
  assert.equal(made.length, 0, "xidmət səhifələrində şəkil yoxdur");
  // bölmə səhifəsi: ilk LATE_LIST kart tənbəl deyil (şəkil HTML təhlilində istənir, yerləşdirməni gözləmir), qalanı tənbəl
  const html = run(ctx, 'location.hash = "#/bolme/gundem"; sectionView("gundem")') + Array.from(run(ctx, "[...LATE_HTML.values()]")).join("");
  const imgs = [...html.matchAll(/<img [^>]*>/g)].map(m => m[0]);
  assert.equal(imgs.length, 9);
  assert.ok(imgs.slice(0, 6).every(i => !i.includes('loading="lazy"') && i.includes('fetchpriority="low"')), "ilk 6 kart");
  assert.ok(imgs.slice(6).every(i => i.includes('loading="lazy"')), "sonrakılar tənbəl");
});

test("keçid: without native scroll anchoring (iPhone Safari) a block above the screen that changes height scrolls the page by the same amount; blocks on or below the screen and detached ones do not; images start 2.5 screens ahead (owner 2026-11-26: «sıçramalar», «şəkillərin gec yüklənməsi»)", () => {
  const ios = [], ros = [], scrolls = [], on = {};
  class IO { constructor(cb, o = {}) { this.cb = cb; this.o = o; this.seen = []; ios.push(this); } observe(el) { this.seen.push(el); } unobserve() {} disconnect() {} }
  class RO { constructor(cb) { this.cb = cb; ros.push(this); } observe() {} disconnect() {} }
  const ctx = app({ phone: true, extra: { IntersectionObserver: IO, ResizeObserver: RO, CSS: { supports: () => false }, scrollBy: (x, y) => scrolls.push(y), addEventListener: (t, f, o) => { if (t === "scroll" && o?.once) (on.scroll ||= []).push(f); } } });
  const io = ios.find(x => !x.o.rootMargin), ro = ros[0], eager = ios.find(x => x.o.rootMargin === "250% 0px");
  assert.ok(io && ro && eager && run(ctx, "typeof ANCHOR") === "function", "Safari: lövbər işləyir");
  const above = { isConnected: true }, below = { isConnected: true }, gone = { isConnected: false }, fresh = { isConnected: true };
  const size = (target, h) => ({ target, borderBoxSize: [{ blockSize: h }] });
  io.cb([{ target: above, isIntersecting: false, boundingClientRect: { top: -900 } }, { target: below, isIntersecting: false, boundingClientRect: { top: 1200 } }, { target: gone, isIntersecting: false, boundingClientRect: { top: 0 } }]);
  ro.cb([size(above, 360), size(below, 360), size(gone, 400)]);
  assert.deepEqual(scrolls, [], "ilk ölçü: sürüşmə yoxdur");
  ro.cb([size(above, 1500), size(below, 900), size(gone, 0)]);
  assert.deepEqual(scrolls, [1140], "yalnız ekranın üstündəki blok: 360 → 1500 px, səhifə 1140 px aşağı");
  ctx.a = above; ctx.b = fresh; run(ctx, "ANCHOR.swap(a, b)");
  ro.cb([size(fresh, 1200)]);
  assert.deepEqual(scrolls, [1140, -300], "yenilənən blok köhnəsinin hündürlüyündən hesablanır");
  // Chrome, Firefox (öz lövbəri var): heç nə edilmir.
  const ctx2 = app({ phone: true, extra: { IntersectionObserver: IO, ResizeObserver: RO, CSS: { supports: () => true }, scrollBy() {} } });
  assert.equal(run(ctx2, "ANCHOR"), null);
  // Şəkillər: blok 2,5 ekran qalmış yaxınlaşanda «lazy» şəkilləri dərhal istənir; üfüqi zolaqdakılar brauzerin öz lazy-si ilə qalır.
  const img = { loading: "lazy" };
  eager.cb([{ isIntersecting: true, target: { querySelectorAll: sel => (assert.equal(sel, 'img[loading="lazy"]:not(.strip *,.vl-row *)'), [img]) } }]);
  assert.equal(img.loading, "eager");
  // Açılışda (sürüşmədən əvvəl) blok izlənmir — ilk ekranla yarışan sorğu yoxdur; ilk sürüşmədə bütün bloklar izlənir.
  run(ctx, "document.querySelectorAll = () => [{ id: 1 }, { id: 2 }]; settle()");
  assert.equal(eager.seen.length, 0, "açılışda qabaqcadan şəkil sorğusu yoxdur");
  assert.ok(on.scroll?.length, "ilk sürüşməni gözləyir");
  on.scroll.forEach(f => f());
  assert.equal(eager.seen.length, 2, "ilk sürüşmədə bloklar izlənməyə başlayır");
  run(ctx, "settle()");
  assert.equal(eager.seen.length, 4, "sonrakı çəkilişlərdə yeni bloklar da izlənir");
  assert.ok(APP.includes("if (eagerGo) EAGER.observe(box);"), "tənbəl bölmə dolanda da yalnız sürüşmədən sonra");
});

test("keçid: on opening the minute feed is fetched alongside the full feed and the images of its newest new stories start at once, so «Son xəbərlər» is not redrawn with empty pictures (owner 2026-11-26: «son xəbərlərdə də gec gəlirdi»)", () => {
  const got = [];
  class Img { set src(u) { got.push({ u, ref: this.referrerPolicy }); } }
  const ctx = app({ phone: true, extra: { Image: Img } });
  const at = m => `2026-11-26T14:${String(m).padStart(2, "0")}:00+00:00`;
  const row = (id, m, extra = {}) => ({ id, title: "Xəbər " + id, summary: "", category: "gundem", lang: "az", sourceUrl: `https://apa.az/${id}`, imageUrl: `https://apa.az/${id}.jpg`, publishedAt: at(m), ...extra });
  ctx.feed = {
    articles: [row("kohne", 30), row("prez", 40, { category: "prezident" }), row("agir", 39, { imageUrl: "https://metbuat.az/a.jpg" }), row("idman1", 38, { category: "idman" }),
      row("ru", 37, { lang: "ru", title: "Новости", summary: "" }), row("sekilsiz", 50, { imageUrl: "" }), ...Array.from({ length: 10 }, (_, i) => row("t" + i, 20 + i))],
  };
  run(ctx, 'S.lang = "az"; S.data = { articles: [{ id: "kohne" }] }; location.hash = "#/"; warmLatest(feed)');
  const ids = got.map(x => decodeURIComponent(x.u).match(/apa\.az\/(\w+)\.jpg/)?.[1]);
  // Görünəcək ilk 8 kart: agir(39) idman1(38) t9…t4. Proksisiz «agir» yerini tutur, amma istənmir; ilk ekrandakı, prezident, başqa dil, şəkilsiz kart yox.
  assert.deepEqual(ids, ["idman1", "t9", "t8", "t7", "t6", "t5", "t4"], "ən yeni 8 kartın yeni şəkilləri");
  assert.ok(got.every(x => x.ref === "no-referrer" && x.u.startsWith("https://img.8ulduz.az/?url=") && x.u.includes("&w=360&")), "kartın öz ünvanı (360 px), mənbəyə istinad göndərilmir");
  got.length = 0; run(ctx, 'location.hash = "#/bolme/idman"; warmLatest(feed)');
  assert.deepEqual(got.map(x => decodeURIComponent(x.u).match(/apa\.az\/(\w+)\.jpg/)?.[1]), ["idman1"], "bölmədə yalnız onun xəbərləri");
  got.length = 0; run(ctx, 'location.hash = "#/xeber/abc"; warmLatest(feed)');
  assert.equal(got.length, 0, "xəbər səhifəsində heç nə");
  // Sorğu yenisi deyil: açılışda tam lentdən əvvəl başlayır, dəqiqəlik lentin ilk çağırışı onu bir dəfə işlədir.
  const news = APP.slice(APP.indexOf("async function loadNews("), APP.indexOf("async function loadNews(") + 4000);
  assert.ok(news.indexOf("S.latestPre = latestJSON()") > 0 && news.indexOf("S.latestPre = latestJSON()") < news.indexOf("await newsJSON(force"), "tam lentlə paralel");
  assert.ok(news.includes("if (!force && (!S.data || S.partial)) S.latestPre"), "yalnız açılışda");
  assert.ok(APP.includes("const pre = !force && await S.latestPre; S.latestPre = null;") && APP.includes("const {r, d} = pre || await latestJSON(force);"), "ikinci sorğu yoxdur");
});

test("keçid: new «Son xəbərlər» cards are drawn only after their pictures have arrived (at most 1,5 s); on opening the minute feed is applied as soon as it comes, not after the full feed (owner 2026-11-26: «son xəbər şəkilləri anında yüklənmir»)", async () => {
  const decodes = [], timers = [];
  class Img { set src(u) { this.u = u; } decode() { return new Promise(ok => decodes.push({ u: this.u, ok })); } }
  const ctx = app({ phone: true, timers, extra: { Image: Img } });
  const at = m => `2026-11-26T14:${String(m).padStart(2, "0")}:00+00:00`;
  const row = (id, m) => ({ id, title: "Xəbər " + id, summary: "", category: "gundem", lang: "az", source: "APA", sourceUrl: `https://apa.az/${id}`, imageUrl: `https://apa.az/${id}.jpg`, publishedAt: at(m) });
  const tick = async (n = 30) => { for (let i = 0; i < n; i++) await new Promise(r => setImmediate(r)); };
  let draws = 0;
  ctx.draw = () => { draws++; };
  ctx.old = [row("a", 10), row("b", 11)];
  ctx.feed = { articles: [row("c", 20), row("d", 21), row("a", 10)] };
  run(ctx, 'requestRender = () => draw(); renderTicker = () => {}; S.lang = "az"; location.hash = "#/"; S.rawNews = old; S.rawMeta = {}; publishNews();'
    + 'latestJSON = async () => ({ r: { headers: { get: () => null } }, d: feed })');
  const name = x => decodeURIComponent(x.u).match(/apa\.az\/(\w+)\.jpg/)[1];
  // 1) Şəkillər gəlməyib: lent yenidir, ekran gözləyir.
  let done = run(ctx, "loadLatest()");
  await tick();
  assert.deepEqual(decodes.map(name).sort(), ["c", "d"], "yalnız yeni kartların şəkilləri istənir");
  assert.ok(run(ctx, 'S.data.articles.some(a => a.id === "c")'), "lent artıq yenidir");
  assert.equal(draws, 0, "şəkilləri gəlməmiş kartlar çəkilmir");
  decodes.forEach(x => x.ok()); await done;
  assert.equal(draws, 1, "şəkillər gəldi: bir çəkiliş");
  // 2) Şəkil gəlmir (wsrv.nl gecikir): ən çox 1,5 s gözlənilir.
  decodes.length = 0; timers.length = 0;
  ctx.feed = { articles: [row("e", 30), ...ctx.feed.articles] };
  done = run(ctx, "loadLatest()");
  await tick();
  assert.deepEqual(decodes.map(name), ["e"]);
  const cap = timers.find(([, ms]) => ms === 1500);
  assert.ok(cap && draws === 1, "1,5 s-lik hədd qoyulub, hələ çəkilmir");
  cap[0](); await done;
  assert.equal(draws, 2, "hədd dolanda şəkilsiz də çəkilir (xəbər gecikmir — qırmızı xətt 1)");
  // 3) Açılışda (tam lent hələ yoxdur, S.partial): first.json-da olmayan köhnə sətirlər «N yeni xəbər» sayına düşmür.
  ctx.feed = { articles: [row("f", 40), row("kohne", 1), ...ctx.feed.articles] };
  run(ctx, "S.partial = true; readerBusy = () => true; S.pendingNew = 0");
  done = run(ctx, "loadLatest()"); await tick(); decodes.forEach(x => x.ok()); timers.forEach(([f, ms]) => ms === 1500 && f()); await done;
  assert.equal(run(ctx, "(S.pendingNew || []).length"), 0, "açılışda say yoxdur");
  assert.ok(run(ctx, 'S.data.articles.some(a => a.id === "f")'), "lentə yenə düşür");
  // 4) Açılış: dəqiqəlik lent gələn kimi tətbiq olunur; tam lentdən sonra ikinci sorğu yoxdur.
  const news = APP.slice(APP.indexOf("async function loadNews("), APP.indexOf("async function loadNews(") + 4000);
  assert.ok(news.includes("if (!force && (!S.data || S.partial)) S.latestPre = latestJSON().then(got => (loadLatest(), sharedFrom(got), got)).catch(() => null);"), "gələn kimi (tam lenti gözləmir); təzə paylaşılan xəbər də ondan");
  assert.ok(APP.includes("\nconst newsReady = loadNews().then(() => S.latestAt || loadLatest());"), "tam lentdən sonra yalnız hələ gəlməyibsə");
  assert.ok(/const warm = warmLatest\(\{ articles: fresh \}\);[\s\S]{0,700}?await warm;\s*requestRender\(\);/.test(APP.slice(APP.indexOf("async function loadLatest("))), "çəkiliş şəkillərdən sonra");
});

// Sahib 2026-11-29: «bölmələrin və altbölmələrin ani açılması, oradakı şəkillərin ani yüklənməsi». Alt bölmə düyməsi (İdman → klub və ya
// idman növü, Bölgələr → region, rayon) keçid deyil, düymədir: toxunan an siyahısı qurulmur, şəkilləri klikdən sonra istənirdi.
test("keçid: touching a sub-section button warms the pictures of its first cards with the list the page will show (owner 2026-11-29)", () => {
  const made = [];
  class Img { constructor() { made.push(this); } set src(u) { this.u = u; } decode() { return Promise.resolve(); } }
  const ctx = app({ phone: true, extra: { Image: Img } });
  const row = (i, category, title, extra = {}) => ({ id: category + i, title, summary: "", category, source: "Report", sourceUrl: "https://report.az/" + category + "/" + i, publishedAt: new Date(Date.now() - i * 6e4).toISOString(), imageUrl: "https://report.az/img/" + category + i + ".jpg", lang: "az", ...extra });
  ctx.rows = [...Array.from({ length: 8 }, (_, i) => row(i, "idman", i % 2 ? "Qarabağ səfərdə qalib gəldi " + i : "Neftçi məşqçisi danışdı " + i)), row(20, "cemiyyet", "Gəncədə yeni məktəb açıldı"), row(21, "gundem", "Gəncədə yol təmir olunur"), row(22, "idman", "Gəncədə futbol turniri"), row(23, "gundem", "Bakıda sərgi")];
  run(ctx, 'loadArchive = () => {}; S.lang = "az"; S.rawNews = rows; S.partial = false; publishNews();');
  const btn = (club, slug, pop) => ({ dataset: { club }, closest: s => s === ".nav-pop" && pop ? { dataset: { slug } } : null });
  // İdman səhifəsində klub düyməsi
  run(ctx, 'location.hash = "#/bolme/idman"'); ctx.t = btn("Qarabağ", "idman"); run(ctx, "preClub(t)");
  const shown = code => Array.from(run(ctx, code));
  const want = shown('S.club = "Qarabağ"; S.shown = 48; [...(sectionView("idman") + [...LATE_HTML.values()].join("")).matchAll(/<img [^>]*src="([^"]+)"/g)].map(m => m[1].split("&amp;").join("&"))');
  run(ctx, "S.club = null");
  assert.ok(want.length >= 3 && made.length === want.length, "klubun bütün kartları: " + made.length + " / " + want.length);
  assert.deepEqual(made.map(i => i.u), want, "səhifədəki kartlarla eyni şəkillər, eyni sıra");
  assert.ok(run(ctx, 'Object.keys(CLUB_HIT).length') >= 8, "süzgəcin nəticəsi yaddaşdadır: klikdəki çəkiliş onu hazır tapır");
  // Bölgələr: menyu pəncərəsindən (başqa səhifədə ikən) region düyməsi — idman xəbəri çıxılır
  made.length = 0; run(ctx, 'location.hash = "#/"'); ctx.t = btn("Gəncə", "bolgeler", true); run(ctx, "preClub(t)");
  assert.equal(made.length, 2, "Gəncə: cəmiyyət və gündəm xəbəri, idman yox");
  assert.ok(made.every(i => /cemiyyet20|gundem21/.test(i.u)), made.map(i => i.u).join(" "));
  // heç nə istənmir: ilk ekran dolmayıb, alt bölməsi olmayan səhifə, boş düymə
  made.length = 0; run(ctx, "S.partial = true; preClub(t); S.partial = false");
  ctx.t = btn("Gəncə", "gundem", true); run(ctx, "preClub(t)");
  ctx.t = btn("", "idman", true); run(ctx, "preClub(t); preClub(null); preClub(undefined)");
  assert.equal(made.length, 0);
  assert.ok(APP.includes('else preClub(e.target.closest?.("[data-club]")); }, { passive: true, capture: true });'), "barmaq düyməyə toxunan anda (keçidlərlə eyni dinləyici)");
});

// 2026-11-29, kompüter ölçüsü (koordinator: «planşet və kompüter ölçüsündə də ölç, fərq varsa düzəlt»). Canlı ölçü (1280 px): bölmə
// səhifəsinin ilk iki cərgəsi 8 kartdır (4 sütun), isidilən və tənbəl olmayan isə 6 idi — 7-ci və 8-ci şəkil ~40 ms gec gəlirdi.
test("keçid: on a computer the first 8 cards of a section (two rows of four) are warmed and not lazy; on a phone 6 (owner 2026-11-29)", () => {
  const made = [];
  class Img { constructor() { made.push(this); } set src(u) { this.u = u; } decode() { return Promise.resolve(); } }
  const row = (i, category) => ({ id: category + i, title: "Başlıq " + category + " " + i, summary: "", category, source: "Report", sourceUrl: "https://report.az/" + category + "/" + i, publishedAt: new Date(Date.now() - i * 6e4).toISOString(), imageUrl: "https://report.az/img/" + category + i + ".jpg", lang: "az" });
  const open = phone => {
    made.length = 0;
    const ctx = app({ phone, extra: { Image: Img } });
    ctx.rows = Array.from({ length: 12 }, (_, i) => row(i, "gundem"));
    run(ctx, 'loadArchive = () => {}; S.lang = "az"; S.rawNews = rows; S.partial = false; publishNews(); preload("#/bolme/gundem")');
    const html = run(ctx, 'location.hash = "#/bolme/gundem"; sectionView("gundem")') + Array.from(run(ctx, "[...LATE_HTML.values()]")).join("");
    const imgs = [...html.matchAll(/<img [^>]*>/g)].map(m => m[0]);
    return { warmed: made.length, eager: imgs.filter(i => !i.includes('loading="lazy"')).length, lazy: imgs.filter(i => i.includes('loading="lazy"')).length, first: run(ctx, "FIRST_PICS") };
  };
  assert.deepEqual(open(false), { warmed: 8, eager: 8, lazy: 4, first: 8 }, "kompüter: ilk iki cərgə");
  assert.deepEqual(open(true), { warmed: 6, eager: 6, lazy: 6, first: 6 }, "telefon və planşet (toxunuş): əvvəlki kimi 6");
});
