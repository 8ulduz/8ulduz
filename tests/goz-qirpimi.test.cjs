// «Gözqırpımı» hər hissədə (sahib, 2026-11-24: «sürət qırmızı cizgimizdir. "gözqırpımında" ölçüsü saytın istisnasız hər bir hissəsində
// olsun! bunu ən peşəkar və innovativ üsullarla təmin et»). Toxunuşları ucuzladan üsullar və onları ölçən alət yerində qalsın.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');
const B = JSON.parse(read('tests/budce.json'));

test('gözqırpımı: ekrandan kənar bloklar və kartlar çəkilmir, açıq pəncərəli kart kəsilmir', () => {
  const css = read('assets/app.css');
  assert.ok(css.includes('#view>section,#view>.lazy-sec,#view>details,#footer,.grid>.card,.latest-grid>.card{content-visibility:auto;contain-intrinsic-block-size:auto 360px}'),
    'content-visibility: hər toxunuşda üslub və yerləşdirmə yalnız görünən hissəyə (tema, geri, «daha çox», kart → xəbər)');
  assert.ok(css.includes('#view>:has(details[open]),#view>#vlent,.card:has(details[open]){content-visibility:visible}'), '«N mənbə» pəncərəsi kartın sərhədində kəsilməsin');
  // content-visibility daxilindəki position:fixed üçün çərçivə yaradır: video lentinin tam ekranı bölmənin qutusuna sığırdı (2026-11-24).
  assert.ok(/#view>:has\(details\[open\]\),#view>#vlent,/.test(css), 'video lenti (tam ekran kartı) content-visibility-siz qalır');
  const v = read('assets/vlent.js');
  assert.ok(v.includes('import * as lentNs from "./lent.js?v=1";') && !/import \{[^}]*\} from "\.\/lent\.js/.test(v), 'köhnə keşlənmiş lent.js modulu sındırmır (adlı import yox)');
  assert.ok(v.includes('if (!L.list || !L.load) { const m = await freshLent();'), 'ad yoxdursa təzə nüsxə soruşulur');
  assert.ok(!/\.ytrow>\.card\{content-visibility/.test(css), 'üfüqi zolaqda (eni kartdan) content-visibility yoxdur: sürüşəndə kart eni sıçrayardı');
});

test('gözqırpımı: axtarış hərfi dərhal boyanır, nəticə kadrdan sonra və yalnız sonuncu hərf üçün', () => {
  const app = read('assets/app.js');
  assert.ok(/const tok = \+\+qTok;\s*afterFrame\(\(\) => \{ if \(tok !== qTok\) return; renderNav\(\); renderView\(\); \}\);/.test(app));
});

test('gözqırpımı: «daha çox» yalnız yeni kartları əlavə edir, tema yalnız düyməni yeniləyir', () => {
  const app = read('assets/app.js');
  assert.ok(app.includes('if (act === "latest-more") { const was = S.latestCount || 8; S.latestCount = was + 8; if (!moreLatest(was)) renderView(); }'));
  assert.ok(/function moreLatest\(was\) \{[\s\S]*?grid\.append\(t\.content\);[\s\S]*?sec\._src = fresh\.outerHTML;[\s\S]*?idle\(renderView, 300, 2000\);/.test(app), 'bölmənin sətri növbəti çəkilişlə eynidir, aşağı bölmələr boş anda');
  const pref = app.slice(app.indexOf('function setPref(act)'), app.indexOf('} else {', app.indexOf('function setPref(act)')));
  assert.ok(pref.includes('applyPrefs();') && pref.includes('return;') && !pref.includes('setupMarquees') && !pref.includes('fitNav'), 'rəng yerləşdirməni dəyişmir');
});

test('gözqırpımı: xəbər açılanda lent yenidən təhlil olunmur, məzənnə formatlayıcısı bir dəfə qurulur', () => {
  const app = read('assets/app.js');
  assert.ok(/function relatedOf\(a\) \{\s*const all = S\.data\?\.articles \|\| \[\], df = titleDf\(\)/.test(app));
  assert.ok(app.includes('const df = titleDf(); // sözün neçə başlıqda olduğu'), 'tvOf eyni statistikanı işlədir');
  assert.ok(app.includes('NUM_FMT.set(dec, f = new Intl.NumberFormat("en-US"') && !/toLocaleString\("en-US", \{ minimumFractionDigits/.test(app));
  const f = new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 4 });
  assert.equal(f.format(1.7), (1.7).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 4 }), 'çıxış eynidir');
});

test('gözqırpımı: tənbəl modul barmaq toxunan an soruşulur, ilk açılışa sorğu əlavə olunmur', () => {
  const app = read('assets/app.js');
  assert.ok(app.includes('document.addEventListener("pointerdown", intent, { capture: true, passive: true });'));
  for (const m of ['import("./lent.js?v=1")', 'import("./follow.js?v=8")', 'dinle.js`)', 'tixLoad']) assert.ok(app.slice(app.indexOf('const INTENT = ['), app.indexOf('function intent(e)')).includes(m), m);
});

test('gözqırpımı: ölçü aləti giriş qapılarını və toxunuşları ölçür, büdcələr bir yerdə', () => {
  const s = read('.github/scripts/speed.cjs');
  for (const n of ['Google: xəbər səhifəsi', 'Google: bölmə səhifəsi', 'paylaşma keçidi (www → sayt)', 'hava səhifəsi', 'namaz səhifəsi', 'məzənnə səhifəsi', 'icmal səhifəsi', 'rayon səhifəsi', 'komanda səhifəsi', 'haqqında səhifəsi'])
    assert.ok(s.includes(`"${n}"`), `giriş: ${n}`);
  for (const n of ['☰ menyu', 'hava pəncərəsi', 'namaz pəncərəsi', 'məzənnə pəncərəsi', 'dil seçimi', 'tema', 'izlə pəncərəsi', 'İdman (bölmə cərgəsi)', '«daha çox» xəbər', 'ulduz (seçilmişlərə)', 'kart → xəbər', 'paylaş pəncərəsi', 'geri: xəbər → ana səhifə', 'Videolent (alt panel)', 'Tıxac (alt panel)', 'idman alt düyməsi', 'axtarışa yazmaq (hər hərf)'])
    assert.ok(s.includes(`"${n}"`), `toxunuş: ${n}`);
  assert.ok(s.includes('Input.dispatchTouchEvent') && s.includes('type: "event", durationThreshold: 16'), 'həqiqi toxunuş və Event Timing (el.click() INP yazmır)');
  assert.ok(/await giris\(\);\s*await klik\(\);/.test(s), 'tam dövrədə (PR, main, gecə) hər ikisi işləyir');
  for (const k of ['inp', 'klik.gorunme', 'klik.sebeke', 'giris.sehife', 'yeni.sert2']) assert.ok(k in B.speed, k);
  assert.ok(!/SPEED_PROF|SPEED_BLOCK|SPEED_DIAG/.test(s), 'müvəqqəti diaqnostika qalmayıb');
});

// Sahib 2026-11-29: «bölmələrin və altbölmələrin ani açılması … ümumiyyətlə gecikmə olmasın». Toxunuşla açılan futbol bloku («İdman
// nəticələri və cədvəllər», liqa səhifəsi) və komanda səhifəsi modul gələndən sonra requestRender-in «oxucu məşğuldur» fasiləsinə düşürdü:
// son toxunuşdan 8,5 s, səhifə 400 px-dən aşağıdırsa yuxarı qayıdana qədər boş qalırdı.
test('gözqırpımı: oxucunun açdığı blok çəkilişi gözləmir (skelet və «Yüklənir…» ekrandadırsa təxirə salınmır)', () => {
  const app = read('assets/app.js');
  assert.ok(app.includes('if (readerBusy() && !$("#view .skel,#view [data-w]")) { S.renderPending = true;'), 'gözləmə yer tutucusu ekrandadırsa çəkiliş təxirə düşmür');
  assert.ok(app.includes(`: '<p class="empty" data-w>Yüklənir…</p>';`), 'futbol blokunun yer tutucusu nişanlıdır');
  assert.ok(app.includes('S.fbView = m.view; renderView(); })'), 'futbol modulu gələn kimi çəkilir');
  assert.ok(app.includes('if (e.target.open) renderView(); }'), 'panel açılan kimi məzmunu çəkilir');
  assert.ok(/mountTeam\(\{[^\n]*requestRender: teamRender \}\);\s*teamRender\(\);/.test(app), 'komanda səhifəsi qurulan kimi çəkilir');
  assert.ok(app.includes('teamModule().catch(() => { S.teamMod = S.teamPre = null; });'), 'alınmayan öncədən yükləmə növbəti toxunuşu 30 s bağlamır');
  // skelet yalnız gözləmə üçündür: daimi bloklarda işlənsə requestRender heç vaxt gözləməz
  const css = read('assets/app.css');
  assert.ok(!/class=["'][^"']*\bskel\b/.test(app.replace(/function skeleton\(kind\) \{[\s\S]*?\n\}/, '')), 'skel sinfi yalnız skeleton()-dadır');
  assert.ok(css.includes('.skel{'));
});

// Audit 2026-11-29: Tıxac səhifəsində avtomatik ölçü (tixac.json) yalnız səhifə çəkiləndə soruşulurdu; xəritə (iframe) açıq ikən çəkiliş
// həmişə təxirə düşür (readerBusy), ona görə səhifə açıq qaldıqca «HH:MM ölçüsü» və hadisələr köhnəlirdi.
test('audit 2026-11-29: the open Tıxac page refreshes its measurement by itself (every minute tick, loadTixac throttles to 5 minutes)', () => {
  const app = read('assets/app.js');
  const tick = app.slice(app.indexOf('let rushWas = bakuRush();'), app.indexOf("// Köməkçi və sürücü rejimi (config.js"));
  assert.ok(/const rush = bakuRush\(\), n = route\(\)\.name;[\s\S]*?if \(n === "traffic"\) loadTixac\(\);\s*if \(rush === rushWas\) return;/.test(tick), 'dəqiqəlik sayğac pik saat dəyişməsə də ölçünü soruşur');
  assert.ok(tick.includes('}, 60e3);'));
  const load = app.slice(app.indexOf('function loadTixac() {'), app.indexOf('// Yalnız dəyişən blok yenilənir.'));
  assert.ok(load.includes('if (S.tixLoading || Date.now() - (S.tixAt || 0) < 5 * 60e3) return;'), '5 dəqiqədən tez sorğu getmir');
  assert.ok(load.includes('if (route().name === "traffic") { if (ok) renderView(); }'), 'gələn ölçü səhifəni özü çəkir (təxirə düşmür)');
});

// 2026-11-29: S.svcOpen istənilən «service-panel» açılanda qoyulurdu — «Yol və hava»nı açan oxucuda üstündəki «İdman nəticələri və
// cədvəllər» paneli də açılır, futbol modulu yüklənirdi (əvvəl növbəti çəkilişdə, panel dərhal çəkiləndən bəri həmin an: tapılan panel
// aşağı itələnirdi). Bayraq yalnız futbol panelinindir.
test('gözqırpımı: opening «Yol və hava» does not open the football panel — S.svcOpen belongs to the football panel only', () => {
  const app = read('assets/app.js');
  assert.ok(app.includes('`<details class="service-panel" data-fb${S.svcOpen ? " open" : ""}><summary>İdman nəticələri və cədvəllər ▾</summary>'), 'futbol paneli nişanlıdır');
  assert.ok(app.includes('`<details class="service-panel"><summary>Yol və hava ▾</summary>'), '«Yol və hava» nişansızdır');
  assert.equal((app.match(/data-fb(?![a-z])/g) || []).length, 3, 'şablon + iki işləyici (data-fbtab ayrıdır)');
  assert.ok(app.includes('if (d.matches?.("[data-fb]")) S.svcOpen = d.open;'), 'bayrağı yalnız futbol paneli dəyişir');
  assert.ok(app.includes('if (e.target.matches?.("[data-fb]")) { wantSports(); if (e.target.open) renderView(); } }, true);'), 'idman faylı və çəkiliş yalnız futbol paneli üçün');
  assert.ok(!/classList\?\.contains\("service-panel"\)|matches\?\.\("\.service-panel"\)/.test(app), 'köhnə ümumi yoxlama qalmayıb');
});

// Audit 2026-11-29: «Mənbə vəziyyəti» səhifəsində axtarış süzgəci yalnız sətirlərin hidden atributunda idi; dəqiqəlik yeniləmə siyahını
// təzədən quranda xanadakı söz qalır, siyahı isə tam görünürdü.
test('audit 2026-11-29: the source search filter survives a re-render — rows are drawn hidden by the word still in the box', async () => {
  const { sourcesView } = await import(require('node:url').pathToFileURL(path.join(root, 'assets/sehife.js')).href);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const d = { S: { sources: { sources: [{ name: 'APA', url: 'https://apa.az/rss', count: 12, okAt: '2026-11-29T10:00:00Z' }, { name: 'Report', url: 'https://report.az/rss', count: 0, error: 'vaxt bitdi' }, { name: 'İdman.biz', url: 'https://idman.biz/rss', count: 5 }] } },
    esc, sourceName: esc, shownSource: a => a.source, removedSource: () => false, sourceLevel: s => s.error ? 'bad' : 'ok', ago: () => '5 dəq əvvəl', trackedSources: () => [], sectionPref: () => ({}), CATS: [], ASSISTANT_ON: false, DRIVER_ON: false, config: {} };
  const rows = html => [...html.matchAll(/<li class="src-row [a-z]+"( hidden)?>.*?<b>([^<]*)<\/b>/g)].map(m => m[2] + (m[1] ? ' (gizli)' : ''));
  const was = Object.getOwnPropertyDescriptor(globalThis, 'document');
  const box = value => Object.defineProperty(globalThis, 'document', { configurable: true, writable: true, value: value == null ? { querySelector: () => null } : { querySelector: s => s === '[data-source-search]' ? { value } : null } });
  try {
    box(null);
    assert.deepEqual(rows(sourcesView(d)), ['APA', 'Report', 'İdman.biz'], 'ilk çəkiliş: xana yoxdur, hamısı görünür');
    box('report');
    assert.deepEqual(rows(sourcesView(d)), ['APA (gizli)', 'Report', 'İdman.biz (gizli)'], 'yenidən çəkiliş: xanadakı söz tətbiq olunur');
    box('İDMAN');
    assert.deepEqual(rows(sourcesView(d)), ['APA (gizli)', 'Report (gizli)', 'İdman.biz'], 'böyük-kiçik hərf (az) fərq etmir');
    box('vaxt bitdi');
    assert.deepEqual(rows(sourcesView(d)), ['APA (gizli)', 'Report', 'İdman.biz (gizli)'], 'sətrin bütün görünən mətni: xəta yazısı da');
    box('span');
    assert.deepEqual(rows(sourcesView(d)), ['APA (gizli)', 'Report (gizli)', 'İdman.biz (gizli)'], 'etiket adları mətn sayılmır');
    box('');
    assert.deepEqual(rows(sourcesView(d)), ['APA', 'Report', 'İdman.biz'], 'boş xana: hamısı');
    assert.ok(!sourcesView(d).includes('value='), 'xananın dəyəri HTML-ə yazılmır: yenidən çəkiliş xananı əvəz etmir (yazarkən fokus itmir)');
  } finally { if (was) Object.defineProperty(globalThis, 'document', was); else delete globalThis.document; }
  delete globalThis.document;
  assert.deepEqual(rows(sourcesView(d)), ['APA', 'Report', 'İdman.biz'], 'sənədsiz mühitdə (test, prerender) sınmır');
  if (was) Object.defineProperty(globalThis, 'document', was);
});
