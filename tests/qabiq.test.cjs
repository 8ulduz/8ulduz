// Testlər canlı xəbər mətnindən asılı olmamalıdır (koordinator, 2026-11-29: «oyunlar» testi ilk ekranda «…oyunları…» başlığı olanda
// bütün PR-ları qırmızı etdi; eyni gün «sekil-isit 7» canlı first.json-a görə düşmüşdü). Bot index.html-in üç blokunu hər 10 dəqiqədə
// yenidən yazır; tests/qabiq.cjs onları çıxarır. Burada köməkçinin özü sabit nümunə və həqiqi prerender ilə yoxlanır.
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"), os = require("node:os"), path = require("node:path");
const root = path.join(__dirname, "..");
const P = require("../.github/scripts/prerender.cjs");
const { qabiq, istinad } = require("./qabiq.cjs");
const read = f => fs.readFileSync(path.join(root, f), "utf8");

// Sabit qabıq: həqiqi index.html-in botun yazdığı üç blokunun yerləşməsi (prerender.cjs VIEW_RE / TOPBAR_RE / MARKETS_RE).
const sehife = ({ head = "", top = "", mk = "", view = "", foot = "" } = {}) => [
  `<head><link rel="modulepreload" href="./assets/app.min.js" />${head}</head>`,
  `  <div class="topbar"><div class="wrap" id="topbar">${top}</div></div>`,
  `<div class="markets" id="markets"><div class="wrap mk-wrap"><div class="mk-grid" id="mk">${mk}</div><p class="mk-note" id="mk-note" hidden></p>`,
  `  <main><div class="wrap" id="view" tabindex="-1">${view}${P.NOSCRIPT}</div></main>`,
  `  <footer id="footer">${foot}</footer>`].join("\n");
const XEBER = '<div class="pre-skel" data-prerender="2026-11-29T17:00:00Z"><article class="card"><img src="https://x.az/olimpiya-oyunlari.jpg" alt=""><h2>Olimpiya oyunlarının proqramı açıqlandı</h2></article></div>';

test("qabiq: the three blocks the bot rewrites are cut out, the rest of index.html stays byte for byte", () => {
  const bos = sehife();
  assert.equal(qabiq(sehife({ top: "Bakı 12°", mk: '<div class="mk">USD 1.70</div>', view: XEBER })), bos, "blokların içi çıxır, teqləri qalır");
  assert.equal(qabiq(bos), bos, "boş qabıq dəyişmir");
  assert.equal(qabiq(sehife({ head: "<meta name=x>", foot: "altlıq" })), sehife({ head: "<meta name=x>", foot: "altlıq" }), "blokdan kənar heç nə silinmir");
  // Həqiqi fayl: üç ifadənin hər biri tutur (tutmasa köməkçi səssizcə heç nə kəsməzdi və testlər yenə xəbərdən asılı qalardı).
  const index = read("index.html");
  for (const [ad, re] of [["#view", P.VIEW_RE], ["#topbar", P.TOPBAR_RE], ["#mk", P.MARKETS_RE]]) assert.ok(re.test(index), "index.html-də blok tapılmadı: " + ad);
  const q = qabiq(index);
  assert.ok(!q.includes("data-prerender=") && q.includes('id="view" tabindex="-1">' + P.NOSCRIPT), "hazır ilk ekran qabıqda yoxdur");
  assert.ok(q.includes('id="topbar"></div></div>') && q.includes('id="mk"></div>'), "yuxarı zolaq və valyuta zolağı boşdur");
  assert.ok(q.includes("<script>") && q.includes('rel="modulepreload"') && q.includes('<nav class="tabbar"'), "kod və menyu yerindədir");
});

test("istinad: a headline or picture address with the word does not count; the module's file anywhere and the word in the shell do", () => {
  // Əks nümunə 1 (koordinator): başlığında «Olimpiya oyunları» olan hazır ilk ekran — modul «bilinmir».
  assert.equal(istinad(sehife({ view: XEBER, top: "oyunlar", mk: "oyunlar" }), "oyunlar"), false, "xəbər mətni və şəkil ünvanı istinad deyil");
  // Əks nümunə 2: modulun faylına istinad — harada olursa olsun tutulur.
  assert.equal(istinad(sehife({ head: '<link rel="modulepreload" href="./assets/oyunlar.js" />' }), "oyunlar"), true, "modulepreload");
  assert.equal(istinad(sehife({ foot: '<script type="module" src="./assets/oyunlar.js"></script>' }), "oyunlar"), true, "skript");
  assert.equal(istinad(sehife({ view: XEBER.replace("</article>", '</article><script src="./assets/oyunlar.js"></script>') }), "oyunlar"), true, "hazır blokun içində də fayl adı tutulur");
  assert.equal(istinad(sehife({ foot: '<link rel="stylesheet" href="./assets/oyunlar.css" />' }), "oyunlar"), true, "stil faylı");
  // Sabit qabıqda sözün özü də əvvəlki kimi sərtdir.
  assert.equal(istinad(sehife({ foot: '<a href="#/oyunlar">Oyunlar</a>' }), "oyunlar"), true, "qabıqdakı söz");
  assert.equal(istinad(sehife({ view: XEBER }), "komanda"), false);
});

test("istinad: a real prerender whose headlines carry «oyunları» passes; the same page with the module file fails", () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "8ulduz-qabiq-"));
  try {
    for (const d of ["assets", "data"]) fs.mkdirSync(path.join(tmp, d), { recursive: true });
    for (const f of ["index.html", "assets/app.js", "assets/content-policy.js"]) fs.copyFileSync(path.join(root, f), path.join(tmp, f));
    const now = Date.parse("2026-11-29T17:00:00Z"), stamp = new Date(now - 5 * 60e3).toISOString();
    const art = i => ({ id: "b0b0b0b0b0b0b0b" + i.toString(16), title: `Olimpiya oyunları: mövzu${i} barədə yeni${i} açıqlama${i}`, summary: "", source: "APA", sourceUrl: "https://apa.az/oyunlar-" + i,
      publishedAt: stamp, category: i % 3 ? "sosial" : "idman", lang: "az", imageUrl: "https://apa.az/oyunlar-" + i + ".jpg" });
    fs.writeFileSync(path.join(tmp, "data/first.json"), JSON.stringify({ updatedAt: stamp, count: 16, og: {}, articles: [...Array(16)].map((_, i) => art(i)) }));
    assert.equal(P.prerender(tmp, { now, width: 390, markets: null }).changed, true);
    const html = fs.readFileSync(path.join(tmp, "index.html"), "utf8");
    assert.ok(html.includes("Olimpiya oyunları") && html.includes("oyunlar-"), "nümunə: söz hazır ilk ekrandadır (başlıq və şəkil ünvanı)");
    assert.equal(istinad(html, "oyunlar"), false, "xəbər başlığı testi qırmızı etmir");
    assert.equal(istinad(html.replace("</head>", '<link rel="modulepreload" href="./assets/oyunlar.js" /></head>'), "oyunlar"), true, "modul ilk açılışa düşsə tutulur");
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});
