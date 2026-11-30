// Köməkçi və sürücü rejiminin qoşulması (assets/rejim.js). Koordinator/sahib 2026-11-29: «ölü kodu SİLMƏDƏN yer aç … config.js-də
// assistant: true yazılanda yenə işləməlidir». Qoşulma app.js-dən tənbəl modula köçdü: rejimlər söndürülü ikən heç bir oxucuya getmir,
// açılanda əvvəlki kimi qurulur.
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const root = path.join(__dirname, "..");
const read = f => fs.readFileSync(path.join(root, f), "utf8");

test("rejim: app.js loads the wiring module only when a mode is switched on, and passes everything it needs", () => {
  const app = read("assets/app.js");
  assert.ok(app.includes('if (ASSISTANT_ON || DRIVER_ON) afterNews(() => import("./rejim.js").then(m => m.start({ S, CATS, CITIES, localRoadItems, fbLeagues, wxCode, savedList, storage, renderLangs, assistant: ASSISTANT_ON, driver: DRIVER_ON })).catch(() => {}));'));
  assert.ok(app.includes("const ASSISTANT_ON = window.SITE_CONFIG?.assistant === true;") && app.includes("const DRIVER_ON = window.SITE_CONFIG?.driver === true;"), "açar config.js-dədir");
  assert.ok(!app.includes("mountAssistant") && !app.includes("mountReader") && !app.includes("reader.js"), "qoşulma əsas kodda qalmayıb");
  assert.ok(app.includes("import('./assistant.js').then(({mountVoiceSearch})"), "səsli axtarış (açıq xüsusiyyət) yerindədir");
  assert.ok(app.includes("data-driver-mode"), "sürücü düyməsi (DRIVER_ON) yerindədir");
  const cfg = read("assets/config.js");
  assert.ok(/assistant: false, driver: false/.test(cfg), "rejimlər hələlik söndürülüdür: modul heç kimə yüklənmir");
  assert.ok(!read("sw.js").includes("rejim"), "service worker-in ilkin keşində deyil");
  assert.ok(!read("index.html").includes("rejim.js"), "ilk açılışda yoxdur");
  for (const f of ["assets/assistant.js", "assets/reader.js"]) assert.ok(fs.existsSync(path.join(root, f)), f + " silinməyib");
  assert.ok(read("assets/assistant.js").includes("export function mountAssistant") || /export\s*\{[^}]*mountAssistant/.test(read("assets/assistant.js")) || read("assets/assistant.js").includes("mountAssistant"), "assistant.js mountAssistant verir");
  assert.ok(read("assets/reader.js").includes("mountReader"), "reader.js mountReader verir");
});

test("rejim: with assistant on the assistant is mounted with a live snapshot; with driver on the reader is mounted and the toggle is saved", async () => {
  const { start } = await import(pathToFileURL(path.join(root, "assets/rejim.js")).href);
  const S = { data: { articles: [{ id: "a" }], updatedAt: "2026-11-29T10:00:00Z" }, sports: { updatedAt: "s" }, football: { updatedAt: "f" } };
  const kept = {}, calls = [], loaded = [];
  const deps = { S, CATS: [{ slug: "gundem" }], CITIES: [["Bakı"]], localRoadItems: list => list.map(a => a.id), fbLeagues: () => [{ id: "pl" }, { id: "nba", world: true }], wxCode: c => "hava" + c,
    savedList: () => [{ id: "saxlanmis" }], storage: { getItem: k => kept[k] ?? null, setItem: (k, v) => { kept[k] = v; } }, renderLangs: () => calls.push("renderLangs") };
  const load = file => { loaded.push(file); return Promise.resolve({ mountAssistant: o => calls.push(["assistant", o]), mountReader: o => calls.push(["reader", o]) }); };

  await start({ ...deps, assistant: false, driver: false }, load);
  assert.deepEqual(loaded, [], "hər ikisi söndürülü: heç nə yüklənmir");

  await start({ ...deps, assistant: true, driver: false }, load);
  assert.deepEqual(loaded, ["./assistant.js"]);
  const a = calls.find(c => c[0] === "assistant")[1];
  assert.equal(a.wxCode(3), "hava3");
  const snap = a.getSnapshot();
  assert.deepEqual(snap.articles, S.data.articles);
  assert.equal(snap.newsAt, "2026-11-29T10:00:00Z");
  assert.deepEqual(snap.road, ["a"]);
  assert.deepEqual(snap.leagues, [{ id: "pl", updatedAt: "f" }, { id: "nba", world: true, updatedAt: "s" }], "yerli liqa football.json-un, dünya liqası sports.json-un vaxtı ilə");
  assert.equal(snap.categories, deps.CATS); assert.equal(snap.cities, deps.CITIES);
  S.data = null;
  assert.deepEqual(a.getSnapshot().articles, [], "lent hələ yoxdursa boş siyahı");

  loaded.length = 0;
  await start({ ...deps, assistant: false, driver: true }, load);
  assert.deepEqual(loaded, ["./reader.js"]);
  const r = calls.find(c => c[0] === "reader")[1];
  assert.deepEqual(r.getArticles(), [{ id: "saxlanmis" }], "lent + saxlanmışlar");
  assert.equal(r.driverEnabled(), false);
  r.setDriver(true);
  assert.equal(kept["8ulduz-driver"], "on"); assert.equal(r.driverEnabled(), true);
  assert.ok(calls.includes("renderLangs"), "düymə yenilənir");
  r.setDriver(false);
  assert.equal(kept["8ulduz-driver"], "off");

  // modul yüklənməsə sayt sınmır
  await start({ ...deps, assistant: true, driver: true }, () => Promise.reject(new Error("şəbəkə")));
});
