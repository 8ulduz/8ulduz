// Bölmələrin rəngi və alt bölmələri, Zuğulba pəncərəsi, dayanan son dəqiqə zolağı (sahib 2026-12-10, video «düzəliş_yeni_şəfəq.mp4»:
// «Saytda videolentə bax sətirinin yerinə zuğulba xronikasını keçirt onu isə sil»; «Zuğulbanı açandan sonra ikinci dəfə geriyə basanda
// səhvən saytdan çıxır, əslində pəncərə bağlanmalıdır»; «son dəqiqə lentini dayandıranda dayanır lakin əllə sürüşmür lent»; «bölmələri
// basanda valyuta cərgəsinin üstü örtülsün»; «bölmələri seçəndə fərqli rəng olsun və altbölmələr çıxsın videodakı kimi»).
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs"), path = require("path");
const { pathToFileURL } = require("node:url");
const root = path.join(__dirname, "..");
const read = f => fs.readFileSync(path.join(root, f), "utf8");
const mod = f => import(pathToFileURL(path.join(root, f)).href);

test("bölmə: alt bölmələr app.js-in SUB_TABS və mövzu xəritəsinə serverin etiketi (tp) ilə qoşulur; rəng hər bölmədə fərqlidir", async () => {
  const { add, TABS, COLOR } = await mod("assets/bolme.js");
  const SUB = { idman: [{ name: "Futbol" }] }, MAP = new Map([["Türkiyə", { name: "Türkiyə", keys: ["süper lig"] }]]);
  assert.equal(add("dunya", SUB, MAP), true);
  assert.equal(add("dunya", SUB, MAP), false, "ikinci dəfə əlavə olunmur");
  assert.equal(add("idman", SUB, MAP), false, "idmanın öz alt bölmələri var");
  assert.deepEqual(SUB.dunya.map(t => t.tp), TABS.dunya.map(t => t[0]));
  assert.equal(MAP.get("ABŞ").tp, "abs");
  assert.ok(MAP.get("Türkiyə").keys && MAP.get("Türkiyə · dunya").tp === "turkiye", "idmanın «Türkiyə»si ilə qarışmır");
  add("gundem", SUB, MAP); add("cemiyyet", SUB, MAP);
  assert.equal(SUB.gundem.find(t => t.tp === "hadise"), SUB.cemiyyet.find(t => t.tp === "hadise"), "eyni alt bölmə bir obyektdir");
  for (const slug of ["gundem", "siyaset", "iqtisadiyyat", "dunya", "cemiyyet", "medeniyyet", "heyat", "tehsil", "sosial", "prezident", "idman", "bolgeler"]) assert.match(COLOR[slug], /^#[0-9a-f]{6}$/, slug);
  assert.equal(new Set(Object.values(COLOR).filter((c, i, a) => a.indexOf(c) === i)).size, Object.values(COLOR).filter((c, i, a) => a.indexOf(c) === i).length);
  const js = read("assets/app.js");
  assert.ok(js.includes('if (topic.tp) return !!a.tp?.includes(topic.tp);'), "çip serverin etiketi ilə süzür");
  assert.ok(js.includes('if (slug !== "bolgeler") { // idman və alt bölməsi olan hər bölmə'), "süzgəc hər bölmədə");
  assert.ok(js.includes('if (r.name === "section") { de.dataset.bolme = r.slug; if (S.data) setTimeout(() => import("./bolme.js?v=1")'), "işarə dərhal, modul yalnız bölmədə və xəbərlərdən sonra");
  assert.ok(read("index.html").includes('var bm = location.hash.match(/^#\\/bolme\\/([a-z]+)/); if (bm) document.documentElement.dataset.bolme = bm[1];'), "birbaşa keçiddə işarə ilk boyadan əvvəl (valyuta sətri sıçramır)");
  assert.ok(read("updater.py").includes('<script>document.documentElement.dataset.bolme="__SLUG__";location.hash||'), "statik bölmə səhifəsində də");
  assert.ok(read("assets/app.css").includes("[data-bolme]:not([data-bolme=iqtisadiyyat]) #markets{display:none}"), "bölmədə valyuta sətri örtülür (İqtisadiyyatdan başqa)");
  assert.ok(!read("index.html").includes("bolme.js"), "ilk açılışa düşmür");
});

test("Zuğulba: menyunun altındakı sətir pəncərə açır; «geri» pəncərəni bağlayır, saytdan çıxarmır; × addımı geri alır", async () => {
  const { open } = await mod("assets/zugulba.js");
  const listeners = {}, states = [];
  let backs = 0;
  class El {
    constructor(tag) { this.tag = tag; this.children = []; this.attrs = {}; this.open = false; this.ev = {}; this.className = ""; this.textContent = ""; }
    setAttribute(k, v) { this.attrs[k] = v; } addEventListener(t, f) { (this.ev[t] ||= []).push(f); }
    querySelectorAll() { return []; } querySelector() { return null; } append(c) { this.children.push(c); } remove() { this.removed = true; }
    showModal() { this.open = true; } close() { if (!this.open) return; this.open = false; (this.ev.close || []).forEach(f => f()); }
  }
  const head = new El("head"), body = new El("body");
  globalThis.document = { head, body, createElement: t => new El(t), querySelector: () => null };
  globalThis.location = { href: "https://8ulduz.az/" };
  globalThis.history = { get state() { return states.at(-1) || null; }, pushState: s => states.push(s), back: () => { backs++; states.pop(); } };
  globalThis.addEventListener = (t, f) => { (listeners[t] ||= []).push(f); };
  globalThis.removeEventListener = (t, f) => { listeners[t] = (listeners[t] || []).filter(x => x !== f); };
  try {
    const dlg = open("<section class=\"prez\"></section>");
    assert.equal(dlg.open, true);
    assert.deepEqual(states, [{ zg: 1 }], "pəncərə tarixçəyə bir addım qoyur");
    // «geri»: brauzer addımı özü götürür, popstate gəlir → pəncərə bağlanır, ikinci geri yoxdur
    states.pop(); listeners.popstate.forEach(f => f());
    assert.equal(dlg.open, false); assert.equal(backs, 0, "saytdan çıxmır: əlavə «geri» edilmir");
    assert.equal((listeners.popstate || []).length, 0, "tutucu silinir");
    // ×: addım geri alınır ki, növbəti «geri» boşa getməsin
    const d2 = open("<p></p>");
    d2.close();
    assert.equal(backs, 1);
  } finally { delete globalThis.document; delete globalThis.location; delete globalThis.history; delete globalThis.addEventListener; delete globalThis.removeEventListener; }
});

test("son dəqiqə: dayandırılan zolaq barmaqla və siçanla yana sürüşür", () => {
  const css = read("assets/app.css");
  assert.ok(css.includes(".ticker .run.still{overflow-x:auto;scrollbar-width:none;touch-action:pan-x pan-y;cursor:auto}"),
    "əvvəl .ticker .run{touch-action:pan-y} barmaqla yana sürüşdürməni bağlayırdı");
});
