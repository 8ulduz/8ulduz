// Bölmələrin rəngi və alt bölmələri, Zuğulba zolağı, dayanan son dəqiqə zolağı (sahib 2026-12-10, video «düzəliş_yeni_şəfəq.mp4»:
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

test("bölmə: alt bölmələr app.js-in SUB_TABS və mövzu xəritəsinə serverin etiketi (tp) ilə qoşulur; İdman və Bölgələrə toxunulmur", async () => {
  const { add, TABS } = await mod("assets/bolme.js");
  const SUB = { idman: [{ name: "Futbol" }] }, MAP = new Map([["Türkiyə", { name: "Türkiyə", keys: ["süper lig"] }]]);
  assert.equal(add("dunya", SUB, MAP), true);
  assert.equal(add("dunya", SUB, MAP), false, "ikinci dəfə əlavə olunmur");
  assert.equal(add("idman", SUB, MAP), false, "idmanın öz alt bölmələri var");
  assert.deepEqual(SUB.dunya.map(t => t.tp), TABS.dunya.map(t => t[0]));
  assert.equal(MAP.get("ABŞ").tp, "abs");
  assert.ok(MAP.get("Türkiyə").keys && MAP.get("Türkiyə · dunya").tp === "turkiye", "idmanın «Türkiyə»si ilə qarışmır");
  add("gundem", SUB, MAP); add("cemiyyet", SUB, MAP);
  assert.equal(SUB.gundem.find(t => t.tp === "hadise"), SUB.cemiyyet.find(t => t.tp === "hadise"), "eyni alt bölmə bir obyektdir");
  const js = read("assets/app.js");
  assert.ok(js.includes('if (topic.tp) return !!a.tp?.includes(topic.tp);'), "çip serverin etiketi ilə süzür");
  assert.ok(js.includes('if (slug !== "bolgeler") { // idman və alt bölməsi olan hər bölmə'), "süzgəc hər bölmədə");
  assert.ok(js.includes('if (r.name === "section") { de.dataset.bolme = r.slug; if (S.data) setTimeout(() => import("./bolme.js?v=1")'), "işarə dərhal, modul yalnız bölmədə və xəbərlərdən sonra");
  assert.ok(read("index.html").includes('var bm = location.hash.match(/^#\\/bolme\\/([a-z]+)/); if (bm) document.documentElement.dataset.bolme = bm[1];'), "birbaşa keçiddə işarə ilk boyadan əvvəl (valyuta sətri sıçramır)");
  assert.ok(read("updater.py").includes('<script>document.documentElement.dataset.bolme="__SLUG__";location.hash||'), "statik bölmə səhifəsində də");
  assert.ok(read("assets/app.css").includes("[data-bolme]:not([data-bolme=iqtisadiyyat]) #markets{display:none}"), "bölmədə valyuta sətri örtülür (İqtisadiyyatdan başqa)");
  assert.ok(!read("index.html").includes("bolme.js"), "ilk açılışa düşmür");
});

// Sahib 2026-12-10 (ikinci baxış): «Zuğulba xronikası kartını dəyişmisən. Dəyişməməli idin. Bölmələri seçəndə saytın baş tərəfində o rəngdə
// xətt mən deməmişəm»; «Fubol və basketbolun altmenyusunu tamam korlamısan»; «Bölməni açanda rəng dəyişsin Yeni şəfəqdəki kimi».
test("bölmə rəngi: Yeni Şafak kimi bütün başlıq bölmənin rəngində, seçilmiş bölmə qara; üst xətt, başlıq zolağı, alt bölmə rəngi yoxdur; rəng ilk boyadan", () => {
  const css = read("assets/app.css"), js = read("assets/bolme.js");
  for (const slug of ["sondeqiqe", "gundem", "siyaset", "iqtisadiyyat", "idman", "bolgeler", "sosial", "prezident", "cemiyyet", "dunya", "medeniyyet", "heyat", "tehsil", "video"])
    assert.match(css, new RegExp(`\\[data-bolme=${slug}\\]\\{--sec:#[0-9a-f]{6}\\}`), slug);
  assert.ok(css.includes("[data-bolme] #sitehead{background:var(--sec)}[data-bolme] nav.main>a{background:#0003;color:#fff}[data-bolme] nav.main a.on{background:#111;color:#fff}"));
  assert.ok(!/inset 0 4px 0 var\(--sec\)|border-left:5px solid var\(--sec\)|sub-rows \.pill\.on\{background:var\(--sec\)/.test(css + js), "mənim əlavə etdiyim xətt, zolaq, çip rəngi qalmayıb");
  assert.ok(!/sub-rows \.chips\{flex-wrap:nowrap/.test(css), "İdmanın alt menyusu əvvəlki kimi bir neçə sətirdir");
  assert.ok(!/COLOR|createElement\("style"\)/.test(js), "bolme.js yalnız alt bölmə əlavə edir");
});

test("Zuğulba: telefonda «Videolentə bax» sətrinin yerində kartın öz zolağı (olduğu kimi); toxunanda Zuğulba bölməsi açılır, «geri» ana səhifəyə qaytarır", () => {
  const js = read("assets/app.js"), css = read("assets/app.css");
  assert.ok(js.includes('`<div class="nav-tg">${PREZ_BAR_GET()}</div>`'));
  assert.ok(js.includes('const PREZ_BAR_GET = () => (PREZ_BAR_HTML ||= `<section class="prez"><div class="prez-h">${PREZ_H2()}</div></section>`);'), "menyudakı zolaq kartın başlığının özüdür");
  assert.ok(js.includes('return `<section class="prez"><div class="prez-h">${PREZ_H2()}'), "kart dəyişməyib — eyni başlıq");
  assert.ok(!js.includes("<span>Videolentə bax</span>") && !js.includes("zugulba.js") && !fs.existsSync(path.join(root, "assets/zugulba.js")), "Videolent sətri və pəncərə yoxdur");
  assert.ok(!js.includes("S.prezOpen") && !js.includes('classList.toggle("open"'), "zolaq açılıb-qalmır: «geri» bir addımda ana səhifədir");
  assert.ok(css.includes(".top2 .prez{display:none}") && css.includes('.nav-tg .prez-h h2::after{content:"▾"'), "telefonda kart menyunun altındadır, əvvəlki zolaq görünüşü ilə");
  assert.ok(!css.includes("#ffe39a"), "qızılı düymə yoxdur");
});

test("son dəqiqə: dayandırılan zolaq barmaqla və siçanla yana sürüşür", () => {
  const css = read("assets/app.css");
  assert.ok(css.includes(".ticker .run.still{overflow-x:auto;scrollbar-width:none;touch-action:pan-x pan-y;cursor:auto}"),
    "əvvəl .ticker .run{touch-action:pan-y} barmaqla yana sürüşdürməni bağlayırdı");
});
