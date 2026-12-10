// Liqanın oyunları və canlı hesab (assets/oyunlar.js; sahib 2026-11-26: «İstənilən liqanı seçəndə cədvəlin altında və bölmədə oyunlar
// və canlı skorlar olsun. Bu bütün turnirlərdə bu cür olsun»). Fikstur: 2026-11-25 ÇL axşamının real məlumatı (tests/fixtures/canli_liqa):
// main-dəki cl.json (21:41, 20:00 oyunları hələ oynanmayıb) və updater.live_league_doc-un o fayldan qurduğu canlı nüsxələr
// (21:40 — 7 oyun gedir, data/canli.json; 22:12 — 7 oyun bitib, TheSportsDB livescore). tests/test_canli_liqa.py eyni nüsxəni
// Python-da qurub bu fayllarla tutuşdurur: iki tərəfin müqaviləsi bir yerdədir.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { pathToFileURL } = require("node:url");

const root = path.join(__dirname, "..");
const read = f => fs.readFileSync(path.join(root, f), "utf8");
const fix = f => JSON.parse(read("tests/fixtures/canli_liqa/" + f));
const mod = () => import(pathToFileURL(path.join(root, "assets/oyunlar.js")).href);
const T = s => Date.parse(s);
const { istinad } = require("./qabiq.cjs");

test("oyunlar: «isti» liqa qaydası updater.py ilə eynidir (30 dəq əvvəl — 4 saat sonra; saatsız oyun o gecə)", async () => {
  const { windowOf, hot } = await mod();
  const py = read("updater.py");
  assert.match(py, /LIVE_HOT_BEFORE = datetime\.timedelta\(minutes=30\)/);
  assert.match(py, /LIVE_HOT_AFTER = datetime\.timedelta\(hours=4\)/);
  assert.match(py, /LIVE_DAY_FROM, LIVE_DAY_TO = datetime\.timedelta\(hours=8\), datetime\.timedelta\(hours=20\)/);
  const g = { date: "2026-11-25T20:00:00+00:00" };
  assert.deepEqual(windowOf(g), [T("2026-11-25T19:30:00Z"), T("2026-11-26T00:00:00Z")]);
  assert.deepEqual(windowOf({ date: "2026-11-25T12:00:00+00:00", day: true }), [T("2026-11-25T20:00:00Z"), T("2026-11-26T08:00:00Z")]);
  assert.equal(windowOf({ ...g, state: "off" }), null, "təxirə salınan oyun liqanı isitmir");
  const doc = { games: [g] };
  assert.ok(!hot(doc, T("2026-11-25T19:29:00Z")) && hot(doc, T("2026-11-25T19:31:00Z")) && hot(doc, T("2026-11-25T23:59:00Z")) && !hot(doc, T("2026-11-26T00:01:00Z")));
});

test("oyunlar: canlı nüsxə cədvəli və öz aralığının oyunlarını əvəz edir, qalan oyunlar liqanın faylındandır", async () => {
  const { merge } = await mod();
  const cl = fix("cl.json"), patch = fix("liqa-cl-2212.json");
  const out = merge(cl, patch);
  assert.equal(merge(cl, patch), out, "eyni giriş — eyni obyekt (komanda.js-in oyun yaddaşı hər çəkilişdə sıfırlanmasın)");
  assert.equal(out.groups, patch.groups);
  assert.equal(out.games.length, cl.games.length, "aralıqdakı oyun təkrarlanmır");
  const psg = out.games.find(g => g.home === "paris-saint-germain" && g.round === "5");
  assert.deepEqual(psg.live, { s: "ft", hs: 2, as: 2 });
  assert.ok(out.games.some(g => g.round === "6") && out.games.some(g => g.round === "4"), "aralıqdan kənar turlar fayldan qalır");
  assert.equal(merge(cl, { ...patch, id: "al" }), cl, "başqa liqanın nüsxəsi qəbul olunmur");
  assert.equal(merge(cl, null), cl);
});

test("oyunlar: 21:40 — gedən 7 oyun «Canlı»da hesabla, bu günün bitən oyunları, növbəti tur və son nəticələr", async () => {
  const { merge, block } = await mod();
  const html = block(merge(fix("cl.json"), fix("liqa-cl-2140.json")), { now: T("2026-11-25T21:40:00Z") });
  assert.ok(html.startsWith('<section class="tm-sec oy" data-oy="cl">'));
  assert.ok(html.includes("● 7 canlı"));
  // Bakı UTC+4-dür: 20:00 UTC oyunları Bakıda 26 noyabr 00:00-dadır, 21:40 UTC isə 01:40 — «bu gün» 26 noyabrdır.
  const live = html.slice(html.indexOf("<h3>Canlı</h3>"), html.indexOf("<h3>Növbəti"));
  assert.ok(!html.includes("<h3>Bu gün"), "bu günün (26 noyabr) 7 oyununun hamısı gedir — «Canlı»dadır");
  assert.equal(live.split('<a class="oc on"').length - 1, 7);
  assert.ok(live.includes('<span class="oc-n">PSG</span><b>2</b>') && live.includes('<span class="oc-n">Roma</span><b>1</b>'), "PSG — Roma 2:1 (gedir)");
  assert.ok(html.includes("<h3>Növbəti oyunlar</h3>") && html.includes("9 dek"), "növbəti tur (9–10 dekabr) liqanın faylından");
  const past = html.slice(html.indexOf("<h3>Son nəticələr</h3>"));
  assert.ok(past.includes("<small>Dünən</small>") && past.includes('<span class="oc-n">Sabah</span><b>1</b>'), "dünən (Bakı vaxtı 21:45): Sabah — Barselona 1:4");
  assert.ok(past.split('<a class="oc').length - 1 <= 6, "baxışda ən çox 6 nəticə; qalanı «Bütün oyunlar» pəncərəsində (video kimi)");
  assert.ok(html.includes('href="#/komanda/cl/oyun/'), "kart oyunun səhifəsinə aparır (sahib 2026-12-09, video)");
  assert.ok(html.includes('data-oy-all="cl"'), "«Bütün oyunlar» düyməsi");
  assert.ok(html.includes("Canlı hesab: UEFA, BBC Sport, LiveScore, TheSportsDB, football-data.org · yoxlanıb 01:40"), "mənbə və yoxlama vaxtı (Bakı)");
});

test("oyunlar: 22:12 — oyunlar bitəndə «Canlı» yoxdur, hesab «Bitdi» ilə; cədvəl canlı nüsxədən gəlir", async () => {
  const { merge, block } = await mod();
  const doc = merge(fix("cl.json"), fix("liqa-cl-2212.json"));
  const html = block(doc, { now: T("2026-11-25T22:12:00Z") });
  assert.ok(!html.includes("<h3>Canlı</h3>") && !html.includes("canlı</span>"));
  const today = html.slice(html.indexOf("<h3>Bu gün, 26 noyabr</h3>"), html.indexOf("<h3>Növbəti"));
  assert.equal(today.split('<a class="oc').length - 1, 7, "Bakı günü 26 noyabrın 7 oyunu (00:00)");
  assert.equal(today.split("<b>Bitdi</b>").length - 1, 7);
  assert.ok(today.includes('<span class="oc-n">Sporting</span><b>2</b>'), "Sportinq — MU: TheSportsDB 2:2 (football-data.org 2:3 deyirdi)");
});

test("oyunlar: qayda bütün turnirlərdə eynidir — saytdakı hər liqanın faylı eyni blokla çəkilir", async () => {
  const { block } = await mod();
  const index = JSON.parse(read("data/futbol/index.json"));
  let checked = 0;
  for (const l of index.leagues) {
    const file = path.join(root, "data/futbol", l.id + ".json");
    if (!fs.existsSync(file)) continue;
    const doc = JSON.parse(fs.readFileSync(file, "utf8"));
    const html = block(doc, { now: T("2026-11-25T21:40:00Z") });
    if ((doc.games || []).some(g => g.date && g.home && g.away)) assert.ok(html.includes(`data-oy="${l.id}"`), `${l.id}: oyunları var, blok çıxmalıdır`);
    else assert.equal(html, "", `${l.id}: oyun yoxdur — blok yoxdur`);
    assert.ok(!/<script|javascript:/i.test(html), l.id);
    checked++;
  }
  // Say canlı məlumatın mövsümündən asılı olmamalıdır: əvvəl «oyunu olan ≥ 40 turnir» sayılırdı (2026-11-29: 49 fayldan 43-ü; mövsüm
  // bitib 4 liqanın təqvimi boşalsa, test kodla bağlı olmayan səbəbdən düşərdi). İndi sayılan yoxlanan fayldır — saytın liqa siyahısı;
  // «oyunu var → blok çıxır» qolunun boş keçmədiyini sabit nümunə təmin edir (yuxarıdakı testlərin ÇL faylı).
  assert.ok(checked >= 40, `qayda ${checked} turnirin faylında yoxlandı`);
  const cl = fix("cl.json");
  assert.ok(cl.games.some(g => g.date && g.home && g.away) && block(cl, { now: T("2026-11-25T21:40:00Z") }).includes('data-oy="cl"'), "sabit nümunə: oyunu olan liqada blok çıxır");
  assert.equal(block({ ...cl, games: [] }, { now: T("2026-11-25T21:40:00Z") }), "", "sabit nümunə: oyunsuz liqada blok yoxdur");
});

test("oyunlar: isti liqa dəqiqəlik canlı kanaldan oxunur, soyuq liqaya sorğu getmir", async () => {
  const { use, hot } = await mod();
  const asked = [], real = globalThis.fetch;
  const kick = new Date(Date.now() - 20 * 60e3).toISOString();
  const doc = { id: "sinaq-liqa", groups: [{ name: "", rows: [{ team: "a", pos: 1 }] }], teams: { a: { name: "A" }, b: { name: "B" } }, games: [{ date: kick, home: "a", away: "b", played: false }] };
  const patch = { id: "sinaq-liqa", at: "x", from: new Date(Date.now() - 864e5).toISOString(), to: new Date(Date.now() + 864e5).toISOString(),
    groups: [{ name: "", rows: [{ team: "b", pos: 1 }] }], games: [{ ...doc.games[0], live: { s: "live", hs: 0, as: 1, min: 20 } }] };
  globalThis.fetch = async url => { asked.push(String(url)); return { ok: true, json: async () => patch }; };
  try {
    let renders = 0;
    assert.ok(hot(doc));
    assert.equal(use(doc, () => renders++), doc, "nüsxə gələnə qədər fayl olduğu kimi");
    await new Promise(r => setTimeout(r, 10));
    assert.match(asked[0], /^https:\/\/raw\.githubusercontent\.com\/8ulduz\/8ulduz\/live\/m\/\d+\/liqa-sinaq-liqa\.json$/);
    assert.equal(renders, 1, "nüsxə gələndə səhifə bir dəfə yenidən çəkilir");
    const out = use(doc, () => renders++);
    assert.deepEqual(out.games[0].live, { s: "live", hs: 0, as: 1, min: 20 });
    assert.equal(out.groups[0].rows[0].team, "b", "cədvəl canlı nüsxədən");
    assert.equal(asked.length, 1, "dəqiqə dolmamış təkrar sorğu yoxdur");
    const cold = { id: "soyuq", games: [{ date: "2026-01-01T18:00:00+00:00", home: "a", away: "b", played: true, hs: 1, as: 0 }] };
    assert.equal(use(cold, () => {}), cold);
    assert.equal(asked.length, 1, "oyunu getməyən liqaya canlı kanal soruşulmur");
  } finally { globalThis.fetch = real; }
});

test("oyunlar: sürət — tənbəl moduldur, ilk açılışa düşmür, yerləşdirmə oxumur, büdcəyə sığır", () => {
  const src = read("assets/oyunlar.js"), app = read("assets/app.js"), sw = read("sw.js"), budce = JSON.parse(read("tests/budce.json"));
  assert.ok(Buffer.byteLength(src) < budce.kod["tenbel.js"], "tənbəl modul büdcəsi");
  // index.html-in hazır ilk ekranını bot hər 10 dəqiqədə xəbər başlıqları ilə yazır: «oyunlar» adi sözdür (2026-11-29: ilk ekranda
  // «…oyunları…» başlığı olanda bu test bütün PR-ları qırmızı etdi). Modulun faylı bütün səhifədə, söz yalnız sabit qabıqda axtarılır.
  const index = read("index.html");
  assert.ok(!app.includes("oyunlar.js") && !istinad(index, "oyunlar") && !sw.includes("oyunlar"), "app.js, index.html, service worker onu bilmir");
  for (const f of ["assets/komanda.js", "assets/futbol.js"]) assert.equal(read(f).split('import("./oyunlar.js")').length - 1, 1, f + " modulu bir yerdən yükləyir");
  assert.ok(!/getBoundingClientRect|offset(?:Top|Left|Width|Height)|client(?:Width|Height)|inner(?:Width|Height)|scroll[XY]|getComputedStyle/.test(src), "çəkilişdə yerləşdirmə oxuması yoxdur");
  assert.ok(!/setInterval/.test(src), "dövri iş yalnız blok səhifədə olanda (setTimeout + querySelector)");
});

test("oyunlar: futbol blokunda liqaya xüsusi xəritə yoxdur — seçilən hər liqa eyni yolla", () => {
  const fb = read("assets/futbol.js");
  assert.ok(!fb.includes("LIVE_OF") && !fb.includes("leagueLive"), "12 liqalıq canli.json xəritəsi çıxıb");
  assert.ok(fb.includes('const id = teamSlug(l.short || "Premyer Liqa"), O = oyun(id), doc = O?.league(id);'));
  assert.equal(fb.split("${games(fb)}").length - 1, 2, "dünya liqası və Azərbaycan liqası: ikisində də cədvəlin altında");
});

test("pipeline: main yayımı dayaz fetch edir (PR birləşəndən sonra 45 dəqiqəlik dayanma), canlı liqa nüsxələri live budağına gedir", () => {
  const sh = read(".github/scripts/pipeline.sh");
  const pub = sh.slice(sh.indexOf("publish_main() {"), sh.indexOf("\nmilli_step() {"));
  assert.ok(pub.includes('timeout 90 git -C "$REPO_DIR" fetch -q --depth=1 origin "$BRANCH"'), "fetch-depth 1 klonda adi fetch birləşmədən sonra bütün tarixçəni çəkir");
  assert.ok(!/fetch -q origin "\$BRANCH"/.test(pub));
  assert.ok(pub.includes('echo "::warning::main-ə yazılmadı'), "alınmayan yayım logda görünür (əvvəl səssiz idi)");
  const live = sh.slice(sh.indexOf("push_live() {"), sh.indexOf("\n}\n", sh.indexOf("push_live() {")));
  assert.ok(live.includes('for name in "$WORK"/canli/*.json; do') && live.includes('cp "$name" "$dir/liqa-$(basename "$name")"'));
  assert.ok(!/git -C "\$REPO_DIR" add[^\n]*canli/.test(sh), "canlı liqa nüsxələri main-ə yazılmır");
  assert.match(read("updater.py"), /^LIVE_LEAGUE_DIR = ROOT \/ "canli"$/m, "data/-dan kənar: publish_main onu main-ə köçürmür");
});

test("oyunlar: futbol blokunda fayl gələndə yalnız blok yerində dəyişir — oxucu səhifə ilə işləyərkən də gözləmir", async () => {
  const { league } = await mod();
  const real = { fetch: globalThis.fetch, document: globalThis.document }, asked = [];
  const el = { outerHTML: '<div data-oy="cl"></div>' };
  globalThis.document = { querySelector: sel => sel === '[data-oy="cl"]' ? el : null, getElementById: () => null, head: null, visibilityState: "visible" };
  globalThis.fetch = async url => { asked.push(String(url)); return { ok: true, json: async () => fix("cl.json") }; };
  try {
    assert.equal(league("cl"), null, "fayl hələ yoxdur: futbol.js yer tutucu qoyur");
    await new Promise(r => setTimeout(r, 10));
    const files = () => asked.filter(u => u.includes("/data/futbol/"));
    assert.match(files()[0], /\/data\/futbol\/cl\.json$/);
    assert.ok(el.outerHTML.startsWith('<section class="tm-sec oy" data-oy="cl">'), "blok yer tutucunun yerinə qoyuldu");
    assert.ok(league("cl").games.length, "növbəti çəkilişdə fayl yaddaşdandır");
    assert.equal(files().length, 1, "fayl bir dəfə (isti saatda canlı nüsxə də soruşula bilər)");
    assert.equal(league("../x"), null);
  } finally { globalThis.fetch = real.fetch; if (real.document === undefined) delete globalThis.document; else globalThis.document = real.document; }
});

// Audit 2026-11-29: futbol bloku (oyunlar.js FILES) və komanda səhifəsi (komanda.js S.tmFiles) eyni 40–86 KB-lıq liqa faylını ayrı-ayrı
// saxlayır, cədvəldən liqa və ya komanda səhifəsinə (və əksinə) keçəndə yenidən yükləyirdi.
test("oyunlar audit 2026-11-29: the league file is shared both ways — what the team page loaded serves the football block, what the block loaded serves the team page", async () => {
  const m = await import(pathToFileURL(path.join(root, "assets/oyunlar.js")).href + "?paylas=1");
  const doc = { id: "sinaq-liqa", name: "Sınaq", games: [{ home: "a", away: "b", date: "2020-01-01T10:00:00Z", played: true, hs: 1, as: 0 }], groups: [] };
  assert.equal(m.peek("data/futbol/sinaq-liqa.json"), null, "hələ heç kim gətirməyib");
  const was = globalThis.fetch; let asked = 0;
  globalThis.fetch = async () => { asked++; throw Error("şəbəkə yoxdur"); };
  try {
    assert.equal(m.use(doc), doc, "isti olmayan fayl olduğu kimi qayıdır");
    const got = m.peek("data/futbol/sinaq-liqa.json");
    assert.ok(got && got.doc === doc && got.failed === false && Date.now() - got.at < 1000, "komanda səhifəsi üçün: { at, doc, failed }");
    assert.ok(m.league("sinaq-liqa"), "futbol bloku faylı hazır tapır");
    assert.equal(asked, 0, "şəbəkəyə sorğu getmir");
  } finally { globalThis.fetch = was; }
  for (const p of ["data/futbol/yoxdur.json", "data/futbol/../x.json", "sinaq-liqa", "data/futbol/SINAQ.json", ""]) assert.equal(m.peek(p), null, p);
  const src = read("assets/oyunlar.js");
  assert.ok(src.includes('`[data-oy="${watch.id}"],.tm-games`'), "komanda səhifəsində (data-oy yoxdur) canlı sayğac dayanmır");
  assert.ok(read("assets/komanda.js").includes("let f = files.get(path) || S.oyun?.peek?.(path);"), "komanda.js paylaşılan faylı soruşur");
});

// Audit 2026-11-29: «Bütün oyunlar» pəncərəsində oyuna basanda keçid pəncərənin tarixçə addımının ÜSTÜNƏ yazılırdı — sonra «geri» bir dəfə
// boşa gedirdi (eyni ünvan, pəncərəsiz). İndi əvvəl pəncərənin addımı geri alınır, sonra keçid edilir.
test("oyunlar audit 2026-11-29: a game picked inside the «all games» sheet leaves no dead Back step; ✕ and the Back button close it as before", async () => {
  const m = await import(pathToFileURL(path.join(root, "assets/oyunlar.js")).href + "?sheet=1");
  const saved = {}; for (const k of ["document", "history", "location", "addEventListener"]) saved[k] = Object.getOwnPropertyDescriptor(globalThis, k);
  const open = () => {
    const win = [], stack = [{ url: "#/komanda/premyer-liqa/qarabag", state: null }]; let at = 0, dlg;
    const fire = type => win.filter(l => l.type === type && !l.off).slice().forEach(l => { if (l.once) l.off = true; l.fn(); });
    const location = { get href() { return stack[at].url; }, get hash() { return stack[at].url; }, set hash(v) { stack.length = at + 1; stack.push({ url: v, state: null }); at++; fire("hashchange"); } };
    const history = { get state() { return stack[at].state; }, pushState(state, _, url) { stack.length = at + 1; stack.push({ url, state }); at++; }, back() { if (at > 0) { const was = stack[at].url; at--; fire("popstate"); if (stack[at].url !== was) fire("hashchange"); } } };
    const document = { body: { append() {} }, createElement: tag => { assert.equal(tag, "dialog"); const on = {}; return dlg = { on, open: false, addEventListener: (t, f) => { on[t] = f; }, showModal() { this.open = true; }, close() { if (this.open) { this.open = false; on.close(); } }, remove() { this.removed = true; } }; } };
    const addEventListener = (type, fn, o = {}) => { const l = { type, fn, once: !!o.once }; win.push(l); o.signal?.addEventListener("abort", () => { l.off = true; }); };
    for (const [k, v] of Object.entries({ document, history, location, addEventListener })) Object.defineProperty(globalThis, k, { value: v, configurable: true, writable: true });
    m.sheet({ title: "Qarabağ: bütün oyunlar", html: "<a class=\"tm-game\" href=\"#/komanda/premyer-liqa/sabah\">oyun</a>" }, s => String(s));
    return { stack, get at() { return at; }, get dlg() { return dlg; }, history, live: () => win.filter(l => !l.off).length };
  };
  const urls = h => h.stack.map(e => e.url + (e.state ? "*" : ""));
  try {
    let h = open();
    assert.ok(h.dlg.open && h.dlg.innerHTML.includes("Qarabağ: bütün oyunlar") && h.dlg.className === "tm-sheet");
    assert.deepEqual(urls(h), ["#/komanda/premyer-liqa/qarabag", "#/komanda/premyer-liqa/qarabag*"], "pəncərə tarixçəyə bir addım qoyur");
    // pəncərədəki oyuna basılır
    let stopped = false;
    h.dlg.on.click({ target: { closest: s => s === "a[href^='#']" ? { getAttribute: () => "#/komanda/premyer-liqa/sabah" } : null }, preventDefault() { stopped = true; } });
    assert.ok(stopped && !h.dlg.open && h.dlg.removed);
    assert.deepEqual(urls(h), ["#/komanda/premyer-liqa/qarabag", "#/komanda/premyer-liqa/sabah"], "pəncərənin addımı qalmır: komanda → digər komanda");
    assert.equal(h.at, 1);
    h.history.back();
    assert.equal(h.stack[h.at].url, "#/komanda/premyer-liqa/qarabag", "bir «geri» əvvəlki komandaya qaytarır (boşa getmir)");
    assert.equal(h.live(), 0, "dinləyicilər sökülüb");
    // ✕ düyməsi
    h = open();
    h.dlg.on.click({ target: { closest: s => s === "[data-tm-close]" ? {} : null }, preventDefault() {} });
    assert.ok(!h.dlg.open); assert.equal(h.at, 0, "✕: pəncərənin addımı geri alınır, ünvan dəyişmir"); assert.equal(h.live(), 0);
    // telefonun «geri» düyməsi
    h = open();
    h.history.back();
    assert.ok(!h.dlg.open && h.dlg.removed); assert.equal(h.at, 0, "«geri»: pəncərə bağlanır, ikinci addım atılmır"); assert.equal(h.live(), 0);
    // boş pəncərə açılmır
    assert.equal(m.sheet(null, String), undefined);
  } finally { for (const [k, d] of Object.entries(saved)) { if (d) Object.defineProperty(globalThis, k, d); else delete globalThis[k]; } }
  const km = read("assets/komanda.js");
  assert.ok(km.includes('if (e.target.closest?.("[data-tm-sheet]")) { const O = oyun(); O ? O.sheet(S.teamSheet, esc) : S.oyunP?.then(() => S.oyun?.sheet(S.teamSheet, esc)); }'), "komanda.js pəncərəni oyunlar.js-dən açır (modul hələ gəlməyibsə gələndə)");
  assert.ok(!km.includes("function openSheet"), "köhnə nüsxə qalmayıb");
});

// Sahib 2026-12-09 (video): «videodakı kimi et bizdəki sistemi bütün liqa və çempionat və oyunlarda. şrift ölçüsü də iri olsun oyunlarda».
test("oyunlar 2026-12-09: oyunun səhifəsi — böyük hesab, canlı dəqiqə, stadion, forma, cədvəl, qarşılıqlı və turun digər oyunları", async () => {
  const { merge, match, findGame, gid, card, setup } = await mod();
  setup({ ordinal: n => `${n}-ci` });
  const doc = merge(fix("cl.json"), fix("liqa-cl-2140.json")), now = T("2026-11-25T21:40:00Z");
  const g = doc.games.find(x => x.live?.s === "live" && x.home === "paris-saint-germain");
  const id = gid(g);
  assert.match(id, /^paris-saint-germain~[a-z0-9-]+~\d{8}$/);
  assert.equal(findGame(doc, id), g);
  const html = match(doc, id, { now });
  assert.ok(html.includes('<b class="om-sc">2 : 1</b>'), "böyük hesab");
  assert.ok(html.includes('<span class="om-st on">● '), "canlı dəqiqə qırmızı nişanda");
  assert.ok(html.includes("(Bakı vaxtı)") && html.includes("<dt>Mərhələ</dt><dd>5-ci tur</dd>"));
  assert.ok(html.includes('href="#/komanda/cl/paris-saint-germain"'), "komandanın adı onun səhifəsinə aparır");
  assert.ok(html.includes("<h2>Son 5 oyun</h2>") && html.includes("<h2>Cədvəldə</h2>") && html.includes("<h2>Turun digər oyunları</h2>"));
  assert.equal(match(doc, "yox~yox~20260101", { now }), "", "tapılmayan oyun");
  const { page } = await mod();
  assert.ok(page(doc, "yox~yox~20260101").includes("Oyun tapılmadı"));
  // Kart: iki sətir (ad + hesab), sağda vəziyyət; bitən oyunda qalib qalın
  const done = doc.games.find(x => x.played && x.hs > x.as);
  const c = card(doc, done, now);
  assert.ok(c.startsWith('<a class="oc fin" href="#/komanda/cl/oyun/') && c.includes('<span class="oc-t w">') && c.includes("<b>Bitdi</b>"));
  assert.ok(!/<script|javascript:/i.test(html + c));
});

test("oyunlar 2026-12-09: şrift iri — kartda ad 18px, hesab 21px, oyun səhifəsində hesab 48px", () => {
  const src = read("assets/oyunlar.js");
  assert.match(src, /\.oc-t\{[^}]*font-size:18px/);
  assert.match(src, /\.oc-t b\{font-size:21px/);
  assert.match(src, /\.om-sc\{font-size:48px/);
  const km = read("assets/komanda.js");
  assert.ok(km.includes('if (slug === "oyun" && !seasonKey) return O ? O.page('), "komanda.js oyun səhifəsini oyunlar.js-ə verir");
  assert.ok(km.includes('<a class="tm-game" href="#/komanda/${doc.id}/oyun/${g.home}~${g.away}~'), "komanda səhifəsinin kartı da oyunun səhifəsinə aparır");
});

test("oyunlar 2026-12-10: canlı dəqiqə donmur — yoxlanmadan bəri irəli gedir, hissənin sonunda 45+/90+, bitmiş oyunda dəqiqə yox", async () => {
  const { clock, card } = await mod();
  const k = T("2026-12-09T20:00:00Z"), M = 60e3;
  assert.equal(clock(43, k, k + 43 * M, k + 43 * M), "43");
  assert.equal(clock(43, k, k + 43 * M, k + 50 * M), "45+", "birinci hissə 45+ ilə bitir");
  assert.equal(clock(0, k, NaN, k + 30 * M), "30", "dəqiqəsiz mənbə: başlama saatından");
  assert.equal(clock(0, k, NaN, k + 80 * M), "63", "fasilə çıxılır");
  assert.equal(clock(43, k, k + 95 * M, k + 95 * M), "75", "donmuş mənbə saatdan 3 dəqiqədən çox geri qalmır");
  assert.equal(clock(88, k, k + 110 * M, k + 115 * M), "90+");
  assert.equal(clock(43, k, k + 175 * M, k + 175 * M), null, "2 saat 50 dəqiqədən sonra «gedir» köhnədir (sahib: «maç bitib, bizdə 43 dəq yazır»)");
  assert.equal(clock(95, k, k + 175 * M, k + 175 * M), "120+", "əlavə vaxt");
  const doc = { id: "cl", teams: {}, liveAt: "2026-12-09T22:55:00Z" };
  const old = card(doc, { date: "2026-12-09T20:00:00+00:00", home: "a", away: "b", played: false, live: { s: "live", hs: 1, as: 0, min: 43 } }, T("2026-12-09T22:55:00Z"));
  assert.ok(old.includes("<b>Nəticə</b><small>gözlənilir</small>") && !old.includes("43'"), old);
  const futbol = read("assets/futbol.js");
  assert.ok(futbol.includes("S.oyun.clock(m.min, Date.parse(m.t), Date.parse(live?.checkedAt))"), "«Bu gün» siyahısı da eyni saatla");
});

test("oyunlar 2026-12-10: qol vuranlar kartda, bütün hadisələr (sarı/qırmızı kart, dəqiqə) oyun səhifəsində", async () => {
  const { card, match, gid } = await mod();
  const g = { date: "2026-12-06T17:30:00+00:00", home: "bayern", away: "bvb", played: true, hs: 2, as: 1, round: "13",
    ev: [["12", "p", 0, "Kane"], ["30", "y", 1, "Can"], ["50", "o", 1, "Upamecano"], ["90+2", "g", 0, "Olise"], ["88", "r", 1, "Schlotterbeck"]] };
  const doc = { id: "almaniya", name: "Bundesliqa", teams: { bayern: { name: "Bavariya" }, bvb: { name: "Borussiya D." } }, games: [g], groups: [] };
  const c = card(doc, g, T("2026-12-07T10:00:00Z"));
  assert.ok(c.includes('<span class="oc-e"><span>Kane 12\' (pen.), Olise 90+2\'</span><span>Upamecano 50\' (öz qapısına), 🟥 Schlotterbeck 88\'</span></span>'), c);
  assert.ok(!c.includes("Can 30"), "sarı kart kartda yox, oyun səhifəsində");
  const html = match(doc, gid(g), { now: T("2026-12-07T10:00:00Z") });
  assert.ok(html.includes("<h2>Oyunun gedişi</h2>") && html.includes("🟨</i> Can") && html.includes("<b>90+2'</b>") && html.includes("🟥</i> Schlotterbeck"));
  assert.ok(html.indexOf("Oyunun gedişi") < html.indexOf("Son 5 oyun") || !html.includes("Son 5 oyun"));
  const esc = card(doc, { ...g, ev: [["1", "g", 0, "<img src=x onerror=1>"]] });
  assert.ok(!esc.includes("<img src=x"), "ad qaçırılır");
});

test("oyunlar 2026-12-10: canlı dəqiqə ekranda 10 saniyədən bir öz saatı ilə yenilənir (sorğusuz)", async () => {
  const { card, tick } = await mod();
  const k = T("2026-12-09T20:00:00Z"), M = 60e3;
  const doc = { id: "cl", teams: {}, liveAt: "2026-12-09T20:30:00Z" };
  const html = card(doc, { date: "2026-12-09T20:00:00+00:00", home: "a", away: "b", played: false, live: { s: "live", hs: 0, as: 1, min: 30 } }, k + 30 * M);
  const m = /<i class="oc-m" data-k="(\d+)" data-m="(\d+)" data-s="(\d+)">30<\/i>'/.exec(html);
  assert.ok(m, html);
  const el = { dataset: { k: m[1], m: m[2], s: m[3] }, textContent: "30" };
  const saved = globalThis.document;
  globalThis.document = { querySelectorAll: sel => sel === ".oc-m" ? [el] : [] };
  try {
    assert.equal(tick(k + 32 * M + 10e3), 1);
    assert.equal(el.textContent, "32", "iki dəqiqə sonra 32'");
    tick(k + 49 * M);
    assert.equal(el.textContent, "45+");
  } finally { globalThis.document = saved; }
  assert.doesNotMatch(read("assets/oyunlar.js").match(/export function tick[\s\S]*?\n}\n/)[0], /fetch|getBoundingClientRect|offset/, "şəbəkə və yerləşdirmə oxuması yoxdur");
});
