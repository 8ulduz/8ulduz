// movzu/<bölmə>/<mövzu>/, bolmeler/, menbeler/, videolent/, tixac/ (2026-12-25): əvvəl yalnız #/bolme/dunya?m=ABŞ, #/bolmeler, #/menbeler,
// #/videolent, #/tixac idi, axtarış sistemi onları görmürdü. .github/scripts/topics.cjs.
const test = require("node:test"), assert = require("node:assert/strict");
const fs = require("fs"), os = require("os"), path = require("path"), vm = require("vm");
const root = path.join(__dirname, ".."), T = require("../.github/scripts/topics.cjs");
const NOW = Date.parse("2026-12-25T12:00:00Z"), SITE = "https://8ulduz.az/", H = 3600e3;
const app = T.loadApp(root, true), all = T.topics(app), subs = all.filter(t => t.kind === "movzu");
const TABS = vm.runInNewContext(fs.readFileSync(path.join(root, "assets/bolme.js"), "utf8").replace(/^export /gm, "") + ";TABS");
const art = (id, category, tp, h, more = {}) => ({ id, title: "Başlıq " + id, summary: "", category, tp, source: "APA", sourceUrl: "https://apa.az/" + id, publishedAt: new Date(NOW - h * H).toISOString(), lang: "az", ...more });
const SRC = { sources: [{ name: "APA", url: "https://apa.az/rss" }, { name: "AZƏRTAC", url: "https://t.me/s/azertacnews" }, { name: "APA", url: "https://apa.az/x" }, { name: "Vox", url: "https://news.google.com/rss" }, { name: "BBC News", url: "https://feeds.bbci.co.uk/a" }, { name: "<b>X</b>", url: "javascript:alert(1)" }, { name: "YouTube · 8ULDUZ", url: "https://www.youtube.com/feeds" }, null] };
function site(articles, sources = SRC) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "altmovzu-"));
  for (const d of ["assets", "data", "xeber"]) fs.mkdirSync(path.join(dir, d));
  for (const f of ["app.js", "content-policy.js", "bolme.js"]) fs.copyFileSync(path.join(root, "assets", f), path.join(dir, "assets", f));
  fs.writeFileSync(path.join(dir, "assets/config.js"), "window.SITE_CONFIG = { tgBot: \"sinaq_bot\" };");
  fs.writeFileSync(path.join(dir, "data/news.json"), JSON.stringify({ articles }));
  if (sources) fs.writeFileSync(path.join(dir, "data/sources.json"), JSON.stringify(sources));
  return dir;
}
const read = (dir, f) => fs.readFileSync(path.join(dir, f), "utf8"), items = h => (h.match(/<li>/g) || []).length;
const go = (dir, now = NOW) => T.run(dir, { now });

test("movzu: every sub-topic of every section has its own page with only its own Azerbaijani news", () => {
  const want = Object.entries(TABS).flatMap(([s, l]) => l.map(([tp]) => s + "/" + tp));
  assert.deepEqual(subs.map(t => t.slug).sort(), [...want].sort(), "saytdakı hər alt mövzu, artığı yox");
  assert.equal(new Set(all.map(t => t.kind + "/" + t.slug)).size, all.length);
  // Hər mövzuya öz 3 xəbəri; başqa bölmənin eyni etiketli xəbəri (gundem/ordu və siyaset/ordu) və xarici dilli xəbər düşməməlidir.
  const rows = [], id = (k, n) => k.replace(/[^a-z]/g, "") + n;
  for (const k of want) { const [s, tp] = k.split("/"); for (let n = 1; n < 4; n++) rows.push(art(id(k, n), s, [tp], n)); rows.push(art(id(k, 9), s, [tp], 1, { lang: "ru", title: "Новость " + id(k, 9) })); }
  const dir = site(rows); go(dir);
  const map = read(dir, "sitemap-movzu.xml");
  for (const t of subs) {
    const html = read(dir, "movzu/" + t.slug + "/index.html"), url = SITE + "movzu/" + t.slug + "/", [s] = t.slug.split("/");
    assert.equal(items(html), 3, t.slug + ": öz xəbərləri");
    for (let n = 1; n < 4; n++) assert.ok(html.includes("Başlıq " + id(t.slug, n) + "<"), t.slug);
    assert.ok(!html.includes("Новость"), t.slug + ": səhifə azərbaycancadır");
    assert.ok(html.includes('<link rel="canonical" href="' + url + '" />') && map.includes("<loc>" + url + "</loc>") && !html.includes("noindex"), t.slug);
    assert.ok(html.includes('<a href="' + SITE + "bolme/" + s + '/">' + app.CATS.find(c => c.slug === s).label + "</a>") && html.includes('href="' + SITE + "bolmeler/" + '"'), t.slug + ": bölməyə və siyahıya keçid");
    assert.ok(html.includes('class="go" href="' + SITE + "#/bolme/" + s + "?m=" + encodeURIComponent(t.name) + '"'), t.slug + ": saytda həmin mövzu açılır");
    for (const x of subs) assert.equal(html.includes('<a href="' + SITE + "movzu/" + x.slug + '/"'), x !== t && x.section === t.section, t.slug + " → " + x.slug);
    assert.ok(!html.includes("?start="), t.slug + ": botda bu mövzu yoxdur, düymə qoyulmur");
    assert.ok(!/__[A-Z_]+__/.test(html) && !/<script(?![^>]*type="application\/(?:ld\+)?json")/.test(html), t.slug);
    const ld = JSON.parse(html.match(/ld\+json">([\s\S]*?)<\/script>/)[1]);
    assert.deepEqual(ld.breadcrumb.itemListElement.map(x => x.item), [SITE, SITE + "bolme/" + s + "/", url]);
  }
});

test("movzu: the region and sport pages keep the bot button", () => {
  const dir = site([]); go(dir);
  assert.ok(read(dir, "rayon/quba/index.html").includes("t.me/sinaq_bot?start=r_quba"));
});

test("movzu: few news → noindex and not in the sitemap; pages are rewritten at most every 6 hours", () => {
  const dir = site([art("a1", "dunya", ["abs"], 1), art("a2", "dunya", ["abs"], 2), art("a3", "dunya", ["abs"], 3), art("b1", "dunya", ["asiya"], 1)]);
  go(dir);
  assert.ok(read(dir, "movzu/dunya/asiya/index.html").includes("noindex, follow") && !read(dir, "sitemap-movzu.xml").includes("movzu/dunya/asiya/"));
  fs.writeFileSync(path.join(dir, "data/news.json"), JSON.stringify({ articles: [art("a4", "dunya", ["abs"], 0)] }));
  go(dir, NOW + 5 * H); assert.equal(items(read(dir, "movzu/dunya/abs/index.html")), 3, "6 saat keçməyib (repo həcmi)");
  go(dir, NOW + 6 * H); assert.equal(items(read(dir, "movzu/dunya/abs/index.html")), 4);
  assert.equal(go(dir, NOW + 13 * H).written, 0, "xəbər dəyişməyibsə yazılmır");
});

test("bolmeler: every section and topic page is listed and really exists; a missing service is not linked", () => {
  const dir = site([]);
  for (const c of app.CATS) if (c.slug !== "video") { fs.mkdirSync(path.join(dir, "bolme", c.slug), { recursive: true }); fs.writeFileSync(path.join(dir, "bolme", c.slug, "index.html"), "x"); }
  go(dir);
  const html = read(dir, "bolmeler/index.html"), links = [...html.matchAll(/href="https:\/\/8ulduz\.az\/([^"#]*)"/g)].map(m => m[1]);
  for (const t of all) assert.ok(links.includes(t.kind + "/" + t.slug + "/"), t.kind + "/" + t.slug);
  for (const c of app.CATS) assert.equal(links.includes("bolme/" + c.slug + "/"), c.slug !== "video", c.slug);
  for (const rel of links) if (rel && /\/$/.test(rel) && !/^(haqqinda)\/$/.test(rel)) assert.ok(fs.existsSync(path.join(dir, rel, "index.html")), "keçid 404 verməsin: " + rel);
  assert.ok(html.includes('<link rel="canonical" href="' + SITE + 'bolmeler/" />') && read(dir, "sitemap-movzu.xml").includes("<loc>" + SITE + "bolmeler/</loc>"));
  assert.equal(go(dir, NOW + 60e3).written, 0, "eyni məlumat yenidən yazılmır");
});

test("menbeler: each source once with the site from the registry, not the feed address; unknown, blocked and unreadable lists never reach the page", () => {
  const dir = site([]);
  const pol = path.join(dir, "assets/content-policy.js"); // bağlı sayt reyestrdə qalsa da siyahıda görünmür
  fs.writeFileSync(pol, fs.readFileSync(pol, "utf8").replace(/"?Vox"?:\s*\[[^\]]*\]/, '"Vox": ["meydan.tv"]'));
  assert.ok(fs.readFileSync(pol, "utf8").includes('"Vox": ["meydan.tv"]')); go(dir);
  const html = read(dir, "menbeler/index.html"), [az, world] = html.split("<h2>Dünya mətbuatı</h2>");
  assert.equal(items(html), 3);
  assert.ok(az.includes('<li>APA <a href="https://apa.az/" rel="noopener">apa.az</a></li>') && az.includes('<li>AZƏRTAC <a href="https://azertag.az/" rel="noopener">azertag.az</a></li>'));
  assert.ok(world.includes('<li>BBC News <a href="https://bbc.co.uk/"') && !/Vox|YouTube|javascript:|<b>X|meydan|t\.me\/s/.test(html));
  assert.ok(html.includes("8ulduz 3 saytın"), "say siyahı ilə eynidir");
  fs.writeFileSync(path.join(dir, "data/sources.json"), "{pozuq"); go(dir, NOW + H);
  assert.equal(read(dir, "menbeler/index.html"), html, "siyahı oxunmayanda əvvəlki səhifə qalır");
  const none = site([], null); go(none);
  assert.ok(!fs.existsSync(path.join(none, "menbeler/index.html")) && !read(none, "sitemap-movzu.xml").includes("menbeler/"), "boş səhifə yazılmır");
});

test("movzu: videolent and tixac addresses lead to the real pages; the Telegram bot keeps its own topic list; section pages link the topics", () => {
  for (const [from, to] of [["videolent", "bolme/video/"], ["tixac", "bolme/tixac/"]]) {
    const html = read(root, from + "/index.html");
    assert.ok(html.includes('rel="canonical" href="' + SITE + to + '"') && html.includes('content="0;url=/' + to + '"') && html.includes('<a href="/' + to + '">'), from);
    assert.ok(read(root, "updater.py").includes('("' + to.split("/")[1] + '", "'), from + ": hədəf səhifəni updater yazır");
  }
  const { catalog } = require("../.github/scripts/izle.cjs"), cat = catalog(T.loadApp(root));
  assert.ok(![...cat.keys()].some(k => /abs$|rusiyaukrayna|kommunal/.test(k)), "bölmənin alt mövzusu bota idman mövzusu kimi düşmür");
  const py = read(root, "updater.py");
  assert.ok(py.includes("movzu.SECTION_TOPICS.get(slug, [])") && py.includes('href="../../movzu/{slug}/{tp}/"') && py.includes('href="../../bolmeler/"'));
});

test("movzu real data: the committed feed gives most topics enough news, every page is small and carries no blocked source", () => {
  const dir = site([]);
  for (const f of ["news.json", "sources.json"]) fs.copyFileSync(path.join(root, "data", f), path.join(dir, "data", f));
  if (fs.existsSync(path.join(root, "data/arxiv"))) fs.cpSync(path.join(root, "data/arxiv"), path.join(dir, "data/arxiv"), { recursive: true });
  const now = Date.parse(JSON.parse(read(dir, "data/news.json")).updatedAt) || Date.now(); go(dir, now);
  let full = 0;
  for (const t of subs) { const html = read(dir, "movzu/" + t.slug + "/index.html"); if (!html.includes("noindex")) full++; assert.ok(html.length < 40e3, t.slug + " " + html.length); }
  assert.ok(full > subs.length / 2, full + " / " + subs.length);
  assert.ok(items(read(dir, "menbeler/index.html")) > 50 && read(dir, "menbeler/index.html").length < 60e3);
});
