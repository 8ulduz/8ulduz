// .github/scripts/komanda-sehife.cjs: komanda, oyun və liqa səhifələri (2026-12-25: hash ünvanlarını axtarış sistemi görmürdü).
// 1-ci hissə reponun real data/futbol faylları ilə HƏR komandanı və HƏR oyunu gəzir (bir neçə nümunə yox); 2-ci hissə qaydaları kiçik
// məlumatla yoxlayır. Heç bir sınaq səhifənin vəziyyətini əllə yazmır: hamısı istehsaldakı kimi run() ilə, ard-arda işləmələrlədir.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs"), os = require("os"), path = require("path"), { pathToFileURL } = require("url");
const root = path.join(__dirname, "..");
const K = require("../.github/scripts/komanda-sehife.cjs"), T = require("../.github/scripts/topics.cjs");

const SITE = "https://8ulduz.az/", DAY = 864e5;
const app = T.loadApp(root);
const read = (dir, f) => fs.readFileSync(path.join(dir, f), "utf8");
const page = (dir, rel) => read(dir, rel + "index.html");
const exists = (dir, rel) => fs.existsSync(path.join(dir, rel, "index.html"));
const unesc = s => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&amp;/g, "&");
const h1 = html => unesc(html.match(/<h1>(.*?)<\/h1>/)[1]);
const lds = html => [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map(m => JSON.parse(m[1]));
const links = html => [...html.matchAll(/href="https:\/\/8ulduz\.az\/([^"]*)"/g)].map(m => unesc(m[1]));
const sitemap = dir => new Map([...read(dir, "sitemap-idman.xml").matchAll(/<url><loc>https:\/\/8ulduz\.az\/([^<]+)<\/loc><lastmod>([^<]+)<\/lastmod><\/url>/g)].map(m => [m[1], m[2]]));
const stamp = html => html.match(/<meta name="dcterms\.modified" content="([^"]+)" \/>/)[1];
function walk(dir, rel, out = []) {
  for (const e of fs.existsSync(path.join(dir, rel)) ? fs.readdirSync(path.join(dir, rel), { withFileTypes: true }) : []) {
    if (e.isDirectory()) walk(dir, `${rel}${e.name}/`, out); else out.push(rel);
  }
  return out;
}
const pagesOf = dir => ["idman/komanda/", "idman/oyun/", "idman/liqa/"].flatMap(d => walk(dir, d)).sort();
function base() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "komanda-"));
  for (const d of ["assets", "data/arxiv", "data/futbol", "xeber"]) fs.mkdirSync(path.join(dir, d), { recursive: true });
  for (const f of ["app.js", "komanda.js", "content-policy.js", "config.js"]) fs.copyFileSync(path.join(root, "assets", f), path.join(dir, "assets", f));
  return dir;
}

// ================================================================== 1. Real məlumat: hər səhifə
let real = null; // yalnız real məlumat sınağı işləyəndə qurulur
const REAL = () => real ||= (async () => {
  const dir = base(), now = Date.now();
  for (const f of fs.readdirSync(path.join(root, "data/futbol"))) fs.copyFileSync(path.join(root, "data/futbol", f), path.join(dir, "data/futbol", f));
  for (const f of ["data/news.json", "data/arxiv/idman.json", "xeber/index.json"]) if (fs.existsSync(path.join(root, f))) fs.copyFileSync(path.join(root, f), path.join(dir, f));
  T.run(dir, { now, app });
  const r = await K.run(dir, { now, app });
  const index = JSON.parse(read(dir, "data/futbol/index.json"));
  const docs = index.leagues.filter(l => !l.reserve).map(l => ({ l, doc: JSON.parse(read(dir, `data/futbol/${l.id}.json`)) }));
  const html = new Map(pagesOf(dir).map(rel => [rel, page(dir, rel)]));
  return { dir, now, r, docs, html, map: sitemap(dir) };
})();
// Bakı vaxtı generatordan ayrı hesablanır (Intl).
const bakuParts = t => Object.fromEntries(new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Baku", year: "numeric", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date(t)).map(p => [p.type, p.value]));
const MONTHS = ["yanvar", "fevral", "mart", "aprel", "may", "iyun", "iyul", "avqust", "sentyabr", "oktyabr", "noyabr", "dekabr"];
const bakuDate = t => { const p = bakuParts(t); return `${Number(p.day)} ${MONTHS[p.month - 1]} ${p.year}`; };
const hasOffset = s => /(?:Z|[+-]\d{2}:?\d{2})$/.test(s);
const instant = g => Date.parse(hasOffset(g.date) ? g.date : g.date + "+04:00");

test("komanda real: every page has one address, a canonical, the static-page CSP, no script, valid JSON-LD, and is in the sitemap with its own change time", async () => {
  const { html, map, r } = await REAL();
  assert.ok(r.komanda > 100 && r.oyun > 100 && r.liqa > 20, `real məlumat gəzilir: ${JSON.stringify([r.komanda, r.oyun, r.liqa])}`);
  assert.deepEqual([...map.keys()].sort(), [...html.keys()], "sitemap = diskdəki səhifələr, artıq və əskik yoxdur");
  const titles = new Map();
  for (const [rel, h] of html) {
    assert.match(rel, /^idman\/(?:komanda|liqa|oyun\/[a-z0-9-]+)\/(?:[a-z0-9]+(?:-[a-z0-9]+)*\/)?$/, rel);
    assert.ok(h.includes(`<link rel="canonical" href="${SITE}${rel}" />`), rel + ": canonical");
    assert.ok(h.includes(`<meta http-equiv="Content-Security-Policy" content="${K.CSP}" />`), rel + ": CSP");
    assert.ok(!/<script(?![^>]*type="application\/(?:ld\+)?json")/.test(h) && !/<img|<iframe|\son[a-z]+=/.test(h), rel + ": skript və şəkil yoxdur");
    assert.equal(map.get(rel), stamp(h), rel + ": lastmod səhifənin vaxtıdır");
    const crumb = lds(h).find(x => x["@type"] === "BreadcrumbList").itemListElement;
    assert.deepEqual(crumb.map(c => c.position), crumb.map((_, i) => i + 1), rel);
    assert.equal(crumb.at(-1).item, SITE + rel, rel + ": sonuncu halqa səhifənin özüdür");
    assert.ok(crumb.length >= 3 && crumb[1].item === SITE + "bolme/idman/", rel);
    assert.ok(!/undefined|\[object|NaN|>null</.test(h), rel + ": boş dəyər mətnə düşməyib");
    const title = h.match(/<title>(.*?)<\/title>/)[1];
    assert.ok(!titles.has(title), `${rel} və ${titles.get(title)}: başlıq eynidir`);
    titles.set(title, rel);
  }
});

test("komanda real: every internal link on every page opens an existing page, and every page is reachable from the list page", async () => {
  const { dir, html } = await REAL(), seen = new Set([K.HUB]), queue = [K.HUB];
  for (const [rel, h] of html) for (const to of links(h)) {
    if (/^idman\//.test(to)) assert.ok(exists(dir, to), `${rel} → ${to} yoxdur`);
    else assert.match(to, /^(?:$|#\/|bolme\/idman\/$|xeber\/[0-9a-f]{16}\/$|assets\/)/, `${rel} → ${to}`);
  }
  while (queue.length) for (const to of links(html.get(queue.pop()))) if (html.has(to) && !seen.has(to)) { seen.add(to); queue.push(to); }
  assert.deepEqual([...html.keys()].filter(rel => !seen.has(rel)), [], "saytın içindən keçidi olmayan səhifə");
});

test("komanda real: every match in the data that must have a page has one with the right teams, score, Baku time and app link — and no other page exists", async () => {
  const { html, docs, now } = await REAL(), { gid, findGame } = await import(pathToFileURL(path.join(root, "assets/oyunlar.js")).href);
  const events = new Map([...html].filter(([rel]) => rel.startsWith("idman/oyun/")).map(([rel, h]) => [rel, { h, ev: lds(h).find(x => x["@type"] === "SportsEvent"), hash: links(h).find(x => x.includes("/oyun/") && x.startsWith("#/komanda/")) }]));
  const byApp = new Map([...events].map(([rel, x]) => [x.hash, rel])), taken = new Set();
  assert.equal(byApp.size, events.size, "iki səhifə eyni oyuna aparmır");
  let walked = 0;
  for (const { l, doc } of docs) for (const g of doc.games || []) {
    if (!g.date || g.day || !doc.teams[g.home]?.name || !doc.teams[g.away]?.name) continue;
    const t = instant(g), hash = `#/komanda/${l.id}/oyun/${encodeURIComponent(gid(g))}`, rel = byApp.get(hash), a = doc.teams[g.home].name, b = doc.teams[g.away].name;
    const inWindow = t <= now + K.AHEAD_D * DAY && (doc.source === "pfl.az" && g.played && g.hs != null || t >= now - K.PAST_D * DAY);
    if (!rel) { // səhifəsi yoxdursa səbəbi olmalıdır: pəncərədən kənar və ya hər iki tərəfin komanda səhifəsi yoxdur
      const own = [g.home, g.away].filter(s => events.size && html.has(K.teamPath(l.nat ? "nat" : doc.sport === "basketball" ? "bb" : "fb", s)));
      assert.ok(!inWindow || !own.length, `${l.id} ${gid(g)}: səhifə yoxdur`);
      continue;
    }
    assert.ok(inWindow, `${rel}: pəncərədən kənardır`);
    const { h, ev } = events.get(rel), score = g.played && g.hs != null ? ` ${g.hs}:${g.as}` : "";
    assert.ok(h1(h).startsWith(`${a} — ${b}${score}`), `${rel}: ${h1(h)}`);
    if (!score) assert.ok(!/\d+:\d+/.test(h1(h)), rel + ": oynanmamış oyunun hesabı yoxdur");
    assert.deepEqual([ev.homeTeam.name, ev.awayTeam.name, ev.url], [a, b, SITE + rel]);
    const noTime = /T00:00(?::00)?(?:\+04:00)?$/.test(g.date), p = bakuParts(t);
    if (noTime) assert.ok(/^\d{4}-\d{2}-\d{2}$/.test(ev.startDate) && h.includes("saatı elan olunmayıb"), rel + ": uydurma saat yoxdur");
    else { assert.equal(Date.parse(ev.startDate), t, rel + ": başlama vaxtı"); assert.ok(h.includes(`${bakuDate(t)}, saat ${p.hour}:${p.minute} (Bakı vaxtı)`), rel + ": Bakı vaxtı"); }
    assert.ok(findGame(doc, decodeURIComponent(hash.split("/oyun/")[1])), rel + ": tətbiq həmin oyunu açır");
    assert.ok(links(h).includes(K.leaguePath(l.id)) && ev.superEvent.name.startsWith(doc.name), rel + ": yarış");
    if (g.stadium) assert.equal(ev.location.name, g.stadium); else assert.ok(!ev.location, rel + ": bilinməyən stadion yazılmır");
    taken.add(rel); walked++;
  }
  assert.deepEqual([...events.keys()].filter(rel => !taken.has(rel)), [], "məlumatda olmayan oyunun səhifəsi");
  assert.equal(walked, events.size);
});

test("komanda real: every team page shows that team's own matches, table row and league; a national team, a club and a basketball club never share a page", async () => {
  const { html, docs } = await REAL(), team = new Map(), same = K.load((await REAL()).dir).same;
  const canon = (kind, s) => same.get(`${kind}/${s}`) || s;
  for (const { l, doc } of docs) {
    const kind = l.nat ? "nat" : doc.sport === "basketball" ? "bb" : "fb";
    for (const [s, t] of Object.entries(doc.teams)) {
      const rel = K.teamPath(kind, canon(kind, s)), x = team.get(rel) || { names: new Set(), games: [], rows: [], leagues: [], kinds: new Set() };
      x.names.add(t.name); x.kinds.add(kind); x.leagues.push(l.id);
      x.games.push(...(doc.games || []).filter(g => (g.home === s || g.away === s) && g.played && g.hs != null && g.date).map(g => ({ g, doc })));
      for (const gr of doc.groups || []) if (gr.rows.some(r => r.p > 0)) for (const r of gr.rows) if (r.team === s && r.p > 0) x.rows.push({ r, l });
      team.set(rel, x);
    }
  }
  let walked = 0;
  for (const [rel, h] of html) {
    if (!rel.startsWith("idman/komanda/") || rel === K.HUB) continue;
    const x = team.get(rel);
    assert.ok(x && x.kinds.size === 1, rel + ": bir komandanın səhifəsidir");
    assert.ok([...x.names].some(n => h1(h).startsWith(n)), `${rel}: ${h1(h)}`);
    for (const id of new Set(x.leagues)) assert.ok(links(h).includes(K.leaguePath(id)), `${rel}: ${id} yarışı`);
    const results = h.split("<h2>Nəticələr</h2>")[1]?.split("</ul>")[0] || "", shown = [...results.matchAll(/<li>(?:<a [^>]*>)?([^<]*)/g)].map(m => unesc(m[1]).trim());
    assert.ok(shown.length >= Math.min(40, x.games.length) && shown.length <= x.games.length, rel + ": nəticələrin sayı"); // 40-dan artığı yalnız səhifəsi olan oyundur
    const all = new Set(x.games.map(({ g, doc }) => `${doc.teams[g.home].name} — ${doc.teams[g.away].name} ${g.hs}:${g.as}`));
    for (const s of shown) assert.ok(all.has(s.replace(/ \(penaltilər .*$/, "")), `${rel}: «${s}» bu komandanın oyunu deyil`);
    for (const { r, l } of x.rows) if (!l.cup) assert.ok(h.includes(r.pts == null ? `${r.p} oyunda ${r.w} qələbə` : `${r.pts} xal (${r.p} oyun: ${r.w} qələbə`), `${rel}: ${l.id} cədvəl sətri`);
    if (x.rows.length && h.includes("turnir cədvəli</h2>")) assert.equal(h.split('<tr class="me">').length - 1, 1, rel + ": öz sətri seçilib");
    walked++;
  }
  assert.ok(walked > 100);
});

test("komanda real: the size stays inside the limit, and a second pass over unchanged data writes nothing", async () => {
  const { dir, html, now } = await REAL(), bytes = [...html.values()].reduce((n, h) => n + Buffer.byteLength(h), 0);
  assert.ok(html.size < 6000 && bytes < 45e6, `səhifələr: ${html.size}, ${(bytes / 1e6).toFixed(1)} MB (sayt 1 GB həddinə sığmalıdır)`);
  for (const [rel, h] of html) assert.ok(Buffer.byteLength(h) < 90e3, rel);
  const map = read(dir, "sitemap-idman.xml"), r = await K.run(dir, { now: now + 1000, app });
  assert.ok(r.written <= 5 && r.removed <= 5, `dəyişməyən məlumatda yazılış: ${r.written}, silinmə: ${r.removed}`); // bir saniyədə başlayan oyun ola bilər
  if (!r.written && !r.removed) assert.equal(read(dir, "sitemap-idman.xml"), map);
});

// ================================================================== 2. Qaydalar
const NOW = Date.parse("2026-12-25T12:00:00Z");
const at = (d, h = 15) => new Date(Date.parse("2026-12-25T00:00:00Z") + d * DAY + h * 3600e3).toISOString().replace(".000Z", "+00:00");
const crest = s => `https://thumb.wikimedia.org/x/120px-${s}.png`;
const names = { arsenal: "Arsenal", chelsea: "Chelsea", everton: "Everton", fulham: "Fulham" };
const teamsOf = o => Object.fromEntries(Object.entries(o).map(([s, n]) => [s, { name: n, logo: crest(s) }]));
const row = (team, pos, p = 3) => ({ team, pos, p, w: p, d: 0, l: 0, gf: p, ga: 0, gd: p, pts: 3 * p });
const game = (home, away, d, hs, as, more = {}) => ({ date: at(d), home, away, round: String(more.round || 1), played: hs != null, ...(hs != null ? { hs, as } : {}), ...more });
function league(id, teams, games, more = {}) {
  return { id, name: more.name || id.toUpperCase(), short: id, sport: "football", source: "TheSportsDB", source_url: "https://www.thesportsdb.com/", key: "2026", season: "2026/27", teams: teamsOf(teams), groups: [{ name: "", rows: Object.keys(teams).map((t, i) => row(t, i + 1)) }], games, ...more };
}
const BASE = () => league("ingiltere", names, [game("arsenal", "chelsea", -20, 2, 1), game("chelsea", "arsenal", -10, 0, 0, { round: 2 }), game("arsenal", "everton", -5, 3, 0, { round: 3 }), game("everton", "chelsea", 5, null, null, { round: 4 }), game("fulham", "arsenal", 6, null, null, { round: 4 }), game("fulham", "chelsea", -30, 1, 1), game("everton", "fulham", -29, 1, 0)]);
function put(dir, docs, extra = {}) {
  for (const d of docs) fs.writeFileSync(path.join(dir, `data/futbol/${d.id}.json`), JSON.stringify(d));
  fs.writeFileSync(path.join(dir, "data/futbol/index.json"), JSON.stringify({ leagues: docs.map(d => ({ id: d.id, name: d.name, short: d.short, source: d.source, teams: Object.keys(d.teams), ready: [{ key: d.key }], ...(d.nat ? { nat: true } : {}), ...(d.cup ? { cup: true } : {}), ...(d.reserve ? { reserve: true } : {}), ...(d.sport === "basketball" ? { sport: d.sport } : {}) })), ...extra }));
}
const news = (dir, articles, stories = {}) => { fs.writeFileSync(path.join(dir, "data/news.json"), JSON.stringify({ articles })); fs.writeFileSync(path.join(dir, "xeber/index.json"), JSON.stringify(stories)); };
const art = (id, title, h, tp, more = {}) => ({ id, title, summary: "", category: "idman", source: "APA", sourceUrl: `https://apa.az/idman/${id}`, publishedAt: new Date(NOW - h * 3600e3).toISOString(), lang: "az", ...(tp ? { tp } : {}), ...more });
const site = (docs, articles = []) => { const dir = base(); put(dir, docs); news(dir, articles); return dir; };
const run = (dir, now = NOW) => K.run(dir, { now, app });
const G = "idman/oyun/ingiltere/";

test("komanda: a moved match keeps its address; the result rewrites only the pages it changes, with a new lastmod", async () => {
  const dir = site([BASE()]);
  assert.equal((await run(dir)).oyun, 7);
  const rel = G + "everton-chelsea-2026-27/", before = sitemap(dir);
  assert.ok(h1(page(dir, rel)) === "Everton — Chelsea" && page(dir, rel).includes("30 dekabr 2026, saat 19:00 (Bakı vaxtı)"));
  const moved = BASE(); moved.games[3].date = at(7, 17);
  put(dir, [moved]); await run(dir, NOW + 3600e3);
  assert.ok(page(dir, rel).includes("1 yanvar 2027, saat 21:00 (Bakı vaxtı)"), "eyni ünvan, yeni tarix");
  const done = structuredClone(moved); Object.assign(done.games[3], { played: true, hs: 1, as: 2, ev: [["12", "g", 0, "Beto"], ["90+3", "p", 1, "Palmer"], ["80", "o", 1, "Tarkowski"]] });
  put(dir, [done]); const r = await run(dir, NOW + 8 * DAY), after = sitemap(dir);
  const h = page(dir, rel);
  assert.equal(h1(h), "Everton — Chelsea 1:2");
  assert.ok(h.includes("<li>90+3′ Palmer <small>qol, penalti · Chelsea</small></li>") && h.includes("<li>80′ Tarkowski <small>öz qapısına qol · Chelsea</small></li>"));
  assert.ok(after.get(rel) > before.get(rel));
  for (const old of ["arsenal-chelsea-2026-27/", "chelsea-arsenal-2026-27/", "arsenal-everton-2026-27/"]) assert.equal(after.get(G + old), before.get(G + old), old + ": oynanmış oyunun səhifəsi sonrakı oyundan dəyişmir");
  assert.ok(r.written < before.size, "hamısı yenidən yazılmır");
});

test("komanda: a match page lists only what happened before it: earlier form and earlier meetings", async () => {
  const dir = site([BASE()]); await run(dir);
  const h = page(dir, G + "chelsea-arsenal-2026-27/");
  assert.ok(h.includes("<h2>Bu mövsüm əvvəlki görüşlər</h2><ul><li>Arsenal — Chelsea 2:1"));
  assert.ok(!h.includes("Arsenal — Everton 3:0"), "sonrakı oyun bu səhifədə yoxdur");
  assert.ok(!page(dir, G + "arsenal-chelsea-2026-27/").includes("əvvəlki görüşlər</h2>"));
});

test("komanda: the same pair meeting twice at home in a season gets two addresses, and the later one never takes the earlier one's", async () => {
  const doc = BASE(); doc.games.push(game("arsenal", "chelsea", 10, null, null, { round: 23 }));
  const dir = site([doc]); await run(dir);
  assert.equal(h1(page(dir, G + "arsenal-chelsea-2026-27/")), "Arsenal — Chelsea 2:1");
  assert.equal(h1(page(dir, G + "arsenal-chelsea-2026-27-2/")), "Arsenal — Chelsea");
  doc.games.find(g => g.round === "1" && g.home === "arsenal").date = at(12); // 1-ci tur 23-cüdən sonraya keçirilir
  put(dir, [doc]); await run(dir, NOW + 3600e3);
  assert.ok(page(dir, G + "arsenal-chelsea-2026-27/").includes("1-ci tur"), "ünvan turla bağlıdır, tarixlə yox");
});

test("komanda: match pages exist from 14 days before to 60 days after; Azerbaijani competitions keep them all season; the team page still lists every match", async () => {
  const far = BASE(); far.games.push(game("chelsea", "everton", 20, null, null, { round: 9 }), game("chelsea", "fulham", -61, 4, 0, { round: 8 }));
  const az = league("premyer-liqa", { sabah: "Sabah", zire: "Zirə", kepez: "Kəpəz" }, [game("sabah", "zire", -120, 1, 0), game("zire", "kepez", -110, 2, 0, { round: 2 }), game("kepez", "sabah", -100, 0, 5, { round: 3 }), game("zire", "sabah", 20, null, null, { round: 4 })], { source: "pfl.az", season: "2026-27", name: "Misli Premyer Liqası" });
  const dir = site([az, far]); await run(dir);
  assert.ok(!exists(dir, G + "chelsea-everton-2026-27/") && !exists(dir, G + "chelsea-fulham-2026-27/"));
  assert.ok(exists(dir, "idman/oyun/premyer-liqa/sabah-zire-2026-27/") && !exists(dir, "idman/oyun/premyer-liqa/zire-sabah-2026-27/"));
  const chelsea = page(dir, "idman/komanda/chelsea/");
  assert.ok(chelsea.includes("<li>Chelsea — Everton <small>14 yanvar 2027 · ") && chelsea.includes("<li>Chelsea — Fulham 4:0 <small>"), "səhifəsi olmayan oyun keçidsiz yazılır; uzaq oyunun saatı təxminidir, yazılmır");
  const r = await run(dir, NOW + 41 * DAY); // 41 gün sonra köhnə oyunların səhifəsi silinir, keçidləri də
  assert.ok(r.removed >= 3 && !exists(dir, G + "arsenal-chelsea-2026-27/") && exists(dir, "idman/oyun/premyer-liqa/sabah-zire-2026-27/"));
  assert.ok(!sitemap(dir).has(G + "arsenal-chelsea-2026-27/") && !page(dir, "idman/komanda/arsenal/").includes(G + "arsenal-chelsea-2026-27/"));
});

test("komanda: Baku midnight (pfl.az) means the kick-off is not announced, so the match stays upcoming all that day; midnight elsewhere is a real time", async () => {
  const az = league("premyer-liqa", { sabah: "Sabah", zire: "Zirə", kepez: "Kəpəz" }, [game("sabah", "zire", -9, 1, 0), game("zire", "kepez", 3, null, null, { date: "2026-12-28T00:00+04:00" }), game("kepez", "sabah", 4, null, null, { date: "2026-12-29T18:30:00" }), game("kepez", "zire", 5, null, null, { date: "2026-12-30T19:30+04:00" }), game("sabah", "kepez", 6, null, null, { date: "2026-12-31T00:00:00" })], { source: "pfl.az", season: "2026-27" });
  const dir = site([az]); await run(dir);
  const ev = s => lds(page(dir, `idman/oyun/premyer-liqa/${s}-2026-27/`)).find(x => x["@type"] === "SportsEvent").startDate;
  assert.equal(ev("zire-kepez"), "2026-12-28"); assert.equal(ev("sabah-kepez"), "2026-12-31");
  assert.ok(page(dir, "idman/oyun/premyer-liqa/zire-kepez-2026-27/").includes("28 dekabr 2026, saatı elan olunmayıb") && !page(dir, "idman/komanda/zire/").split("<body>")[1].includes("00:00"));
  assert.equal(ev("kepez-sabah"), "2026-12-29T18:30:00+04:00"); assert.equal(ev("kepez-zire"), "2026-12-30T19:30:00+04:00");
  const st = async h => { await run(dir, Date.parse("2026-12-28T00:00:00+04:00") + h * 3600e3); return page(dir, "idman/oyun/premyer-liqa/zire-kepez-2026-27/").match(/<dt>Vəziyyət<\/dt><dd>([^<]*)/)[1]; };
  assert.deepEqual([await st(12), await st(25), await st(24 * 4)], ["Qarşıdadır", "Nəticə gözlənilir", "Nəticə məlum deyil"]);
  const br = league("braziliya", { a1: "Santos", b1: "Bahia", c1: "Vasco" }, [game("a1", "b1", 2, null, null, { date: "2026-12-27T00:00:00+00:00" }), game("b1", "c1", -2, 1, 0), game("c1", "a1", -4, 1, 0), game("a1", "c1", -6, 1, 0), game("b1", "a1", -8, 1, 0)]), d2 = site([br]); await run(d2);
  assert.ok(page(d2, "idman/oyun/braziliya/a1-b1-2026-27/").includes("27 dekabr 2026, saat 04:00 (Bakı vaxtı)"));
});

test("komanda: a match whose result never arrives says so and leaves after 60 days; every match page is linked even past the list limits", async () => {
  const o = Object.fromEntries(Array.from({ length: 9 }, (_, i) => [`k${i}`, `Klub ${i}`])), games = [];
  for (let i = 0; i < 48; i++) games.push(game("k0", `k${1 + i % 8}`, -1 - 3 * i, 2, 1, { round: 60 - i }));   // bir komandanın 48 nəticəsi: siyahının həddi 40
  for (let i = 0; i < 16; i++) games.push(game(`k${1 + i % 8}`, "k0", 1 + i % 13, null, null, { round: 70 + i })); // 14 gündə 16 oyun: hədd 12
  games.push(game("k1", "k2", -10, null, null, { round: 90 }), game("k2", "k1", -61, null, null, { round: 91 }));
  const dir = site([league("premyer-liqa", o, games, { source: "pfl.az" })]); await run(dir);
  const rel = "idman/oyun/premyer-liqa/k1-k2-2026-27/";
  assert.ok(page(dir, rel).includes("<dd>Nəticə məlum deyil</dd>") && !exists(dir, "idman/oyun/premyer-liqa/k2-k1-2026-27/"));
  for (const p of ["idman/komanda/k1/", "idman/komanda/k2/", "idman/liqa/premyer-liqa/"]) assert.ok(links(page(dir, p)).includes(rel), p);
  const own = links(page(dir, "idman/komanda/k0/")).filter(x => x.startsWith("idman/oyun/")), all = walk(dir, "idman/oyun/").filter(x => x !== rel);
  assert.equal(all.length, 64); assert.deepEqual([...own].sort(), all.sort());
});

test("komanda: no page for a match known only by its American date, for a cup tie between two clubs without a table, or for a club seen only in a cup", async () => {
  const nba = league("nba", { lakers: "Lakers", celtics: "Celtics" }, [game("lakers", "celtics", -1, 100, 90, { day: true }), game("celtics", "lakers", -3, 99, 90, { day: true }), game("celtics", "lakers", -5, 99, 91, { day: true })], { sport: "basketball" });
  nba.groups[0].rows = nba.groups[0].rows.map(r => ({ team: r.team, pos: r.pos, p: 3, w: 2, l: 1, pct: 0.667, gb: "-" }));
  const cup = league("kubok-x", { arsenal: "Arsenal", kend: "Kənd FK", oba: "Oba FK" }, [game("kend", "oba", -4, 1, 0), game("arsenal", "kend", -2, 5, 0), game("oba", "kend", -8, 1, 0), game("kend", "oba", -9, 2, 0, { round: 2 })], { cup: true, groups: [] });
  const dir = site([BASE(), nba, cup]); await run(dir);
  assert.deepEqual(walk(dir, "idman/oyun/nba/"), []); assert.deepEqual(walk(dir, "idman/oyun/kubok-x/"), ["idman/oyun/kubok-x/arsenal-kend-2026-27/"]);
  assert.ok(!exists(dir, "idman/komanda/kend/") && exists(dir, "idman/komanda/lakers-basketbol/") && !exists(dir, "idman/komanda/lakers/"));
  assert.ok(page(dir, "idman/oyun/kubok-x/arsenal-kend-2026-27/").includes(' · Kənd FK</p>'), "səhifəsi olmayan klub keçidsizdir");
  assert.ok(page(dir, "idman/komanda/lakers-basketbol/").includes("2-ci yer") || page(dir, "idman/komanda/lakers-basketbol/").includes("1-ci yer, 3 oyunda 2 qələbə"));
});

test("komanda: a postponed match says so, in the text and in the structured data", async () => {
  const doc = BASE(); doc.games[3] = { ...doc.games[3], state: "off", date: at(-2) };
  const dir = site([doc]); await run(dir);
  const h = page(dir, G + "everton-chelsea-2026-27/");
  assert.ok(h.includes('<p class="sc">Təxirə salınıb</p>') && lds(h).find(x => x["@type"] === "SportsEvent").eventStatus === "https://schema.org/EventPostponed");
  assert.ok(page(dir, "idman/komanda/everton/").includes("Təxirə salınıb"));
});

test("komanda: a club written under two keys has one page with all its matches; clubs that only share a placeholder crest stay apart", async () => {
  const it = league("italiya", { "ac-milan": "AC Milan", lecce: "Lecce", napoli: "Napoli" }, [game("ac-milan", "lecce", -9, 1, 0), game("napoli", "ac-milan", -8, 1, 1, { round: 2 }), game("lecce", "napoli", -7, 0, 0, { round: 3 }), game("lecce", "ac-milan", -30, 0, 1, { round: 4 })]);
  const al = league("al", { milan: "Milan", porto: "Porto", brann: "Brann" }, [game("milan", "porto", -6, 2, 0), game("porto", "brann", 2, null, null, { round: 2 }), game("brann", "milan", 3, null, null, { round: 3 }), game("brann", "porto", -4, 0, 1, { round: 4 })]);
  it.teams["ac-milan"].logo = al.teams.milan.logo = crest("Logo_of_AC_Milan"); it.teams.lecce.logo = al.teams.porto.logo = crest("placeholder");
  const dir = site([it, al]); await run(dir);
  assert.ok(exists(dir, "idman/komanda/ac-milan/") && !exists(dir, "idman/komanda/milan/") && exists(dir, "idman/komanda/lecce/") && exists(dir, "idman/komanda/porto/"));
  const h = page(dir, "idman/komanda/ac-milan/");
  assert.ok(h.includes("AC Milan — Lecce 1:0") && h.includes("Milan — Porto 2:0") && links(h).includes("idman/liqa/al/"));
  assert.ok(links(page(dir, "idman/oyun/al/ac-milan-porto-2026-27/")).includes(`#/komanda/al/oyun/${encodeURIComponent("milan~porto~20261219")}`), "tətbiqin ünvanı mənbənin öz açarı ilədir");
});

test("komanda news: only the club's own Azerbaijani news, through red line 2; a namesake club and a place name do not match", async () => {
  const doc = BASE(); Object.assign(doc.teams, teamsOf({ celtic: "Celtic", "arsenal-tula": "Arsenal Tula" })); doc.groups[0].rows.push(row("celtic", 5), row("arsenal-tula", 6));
  for (const s of ["celtic", "arsenal-tula"]) for (let i = 0; i < 3; i++) doc.games.push(game(s, ["chelsea", "everton", "fulham"][i], -11 - i, 1, 0, { round: 11 + i }));
  const az = league("ii-liqa", { simal: "Şimal", seki: "Şəki", lerik: "Lerik" }, [game("simal", "seki", -3, 1, 0), game("seki", "lerik", -4, 1, 0, { round: 2 }), game("lerik", "simal", -5, 1, 0, { round: 3 }), game("seki", "simal", -13, 1, 0, { round: 4 }), game("lerik", "seki", -14, 1, 0, { round: 5 })], { source: "pfl.az" });
  const rows = [art("a".repeat(16), "«Arsenal» yeni hücumçu alır", 2, ["arsenal"]), art("b".repeat(16), "NBA-da «Boston Celtics» qalib gəldi", 3), art("c".repeat(16), "Haaqada on min insan Şimal dənizinə atılacaq", 4, ["simal"]),
    art("d".repeat(16), "“Şəki” yeni məşqçi təyin etdi", 5, ["seki"]), art("e".repeat(16), "«Арсенал» купил форварда", 1, ["arsenal"], { lang: "ru" }), art("f".repeat(16), "«Arsenal» qalib gəldi", 6, ["arsenal"], { source: "Azadlıq", sourceUrl: "https://azadliq.org/x" })];
  assert.ok(app.policyViolation(rows[5]), "bağlı sayt nümunəsi həqiqətən bağlıdır");
  const dir = site([doc, az], rows); fs.writeFileSync(path.join(dir, "xeber/index.json"), JSON.stringify({ ["a".repeat(16)]: [0, 3, "idman"] })); await run(dir);
  const newsOf = s => [...(page(dir, `idman/komanda/${s}/`).split("<h2>Xəbərlər</h2>")[1] || "").split("</ul>")[0].matchAll(/<a href="([^"]+)">([^<]+)/g)].map(m => [m[2], m[1]]);
  assert.deepEqual(newsOf("arsenal"), [["«Arsenal» yeni hücumçu alır", `${SITE}xeber/${"a".repeat(16)}/`]]);
  assert.deepEqual(newsOf("celtic"), []); assert.deepEqual(newsOf("arsenal-tula"), []); assert.deepEqual(newsOf("simal"), []);
  assert.deepEqual(newsOf("seki"), [["“Şəki” yeni məşqçi təyin etdi", `${SITE}#/xeber/${"d".repeat(16)}?b=idman`]], "səhifəsi olmayan xəbər saytda açılır");
});

test("komanda news: news alone rewrites a page at most every 6 hours, old news stays 30 days, a deleted story link and a removed source leave at once", async () => {
  const id = "a".repeat(16), id2 = "b".repeat(16), rel = "idman/komanda/arsenal/";
  const dir = site([BASE()], [art(id, "«Arsenal» yeni hücumçu alır", 2, ["arsenal"])]); fs.writeFileSync(path.join(dir, "xeber/index.json"), JSON.stringify({ [id]: [0, 3, "idman"] }));
  await run(dir);
  news(dir, [art(id2, "«Arsenal» stadionunu böyüdür", 1, ["arsenal"])], { [id]: [0, 3, "idman"] });
  await run(dir, NOW + 3600e3); assert.ok(!page(dir, rel).includes("stadionunu"), "bir saatdan sonra yazılmır");
  await run(dir, NOW + K.NEWS_MS); assert.ok(page(dir, rel).includes("stadionunu") && page(dir, rel).includes("yeni hücumçu"), "köhnə xəbər lentdən çıxsa da qalır");
  news(dir, [], {}); await run(dir, NOW + K.NEWS_MS + 60e3);
  assert.ok(!page(dir, rel).includes(`${SITE}xeber/${id}/`) && page(dir, rel).includes(`#/xeber/${id}?b=idman`), "silinmiş xəbər səhifəsinə keçid 6 saatı gözləmir");
  // Mənbə sonradan bağlanır (qayda dəyişir): səhifədə saxlanan xəbər növbəti işləmədə çıxır.
  const strict = { ...app, policyViolation: a => /apa\.az/.test(a.sourceUrl || "") || app.policyViolation(a) };
  await K.run(dir, { now: NOW + K.NEWS_MS + 120e3, app: strict }); assert.ok(!page(dir, rel).includes("<h2>Xəbərlər</h2>"));
});

test("komanda: a league file that cannot be read freezes its pages; a broken index changes nothing; a page created once does not disappear while the team plays", async () => {
  const other = league("fransa", { lyon: "Lyon", nice: "Nice", lens: "Lens" }, [game("nice", "lyon", -8, 1, 0, { round: 4 }), game("lens", "nice", -9, 1, 0, { round: 5 }), game("lyon", "nice", -3, 1, 0), game("nice", "lens", -4, 1, 0, { round: 2 }), game("lens", "lyon", -5, 1, 0, { round: 3 })]);
  const dir = site([BASE(), other]); await run(dir);
  const before = pagesOf(dir), map = sitemap(dir);
  fs.writeFileSync(path.join(dir, "data/futbol/ingiltere.json"), '{"id":"ingil');
  const r = await run(dir, NOW + 3600e3);
  assert.deepEqual(r.broken, ["ingiltere"]); assert.equal(r.removed, 0); assert.deepEqual(pagesOf(dir), before);
  assert.deepEqual([...sitemap(dir).keys()], [...map.keys()]);
  assert.equal(sitemap(dir).get("idman/komanda/arsenal/"), map.get("idman/komanda/arsenal/"));
  const files = before.map(rel => page(dir, rel));
  fs.writeFileSync(path.join(dir, "data/futbol/index.json"), "{}");
  await assert.rejects(run(dir, NOW + 7200e3), /index\.json/); assert.deepEqual(before.map(rel => page(dir, rel)), files);
  const less = BASE(); less.games = less.games.filter(g => g.home !== "fulham" && g.away !== "fulham"); // Fulham-ın oyunları fayldan düşür, cədvəldə qalır
  put(dir, [less, other]); await run(dir, NOW + 3 * 3600e3);
  assert.ok(exists(dir, "idman/komanda/fulham/"), "komandanın ünvanı 404 olmur");
  put(dir, [other]); await run(dir, NOW + 4 * 3600e3);
  assert.ok(!exists(dir, "idman/komanda/fulham/") && !exists(dir, "idman/liqa/ingiltere/") && exists(dir, "idman/komanda/lyon/"), "yarış siyahıdan çıxanda səhifələri də çıxır");
});

test("komanda: one run removes at most MAX_DEL match pages; the rest stay in the sitemap until the next run", async () => {
  const doc = BASE(); for (let i = 0; i < K.MAX_DEL + 40; i++) doc.games.push(game("fulham", "everton", -(i % 50) - 1, 1, 0, { round: 100 + i }));
  const dir = site([doc]); await run(dir);
  const empty = BASE(); put(dir, [empty]);
  const r = await run(dir, NOW + 3600e3);
  assert.equal(r.removed, K.MAX_DEL); assert.deepEqual([...sitemap(dir).keys()].sort(), pagesOf(dir));
  assert.equal((await run(dir, NOW + 7200e3)).removed, 40);
});

test("komanda: names from the data are plain text, and a key that is not a safe address never becomes a path", async () => {
  const doc = BASE(); doc.teams.chelsea.name = 'Chelsea <img src=x onerror=1> "&$\'</script>'; doc.teams["bodø-glimt"] = { name: "Bodø/Glimt" }; doc.groups[0].rows.push(row("bodø-glimt", 5));
  for (let i = 0; i < 3; i++) doc.games.push(game("bodø-glimt", ["arsenal", "everton", "fulham"][i], -12 - i, 1, 0, { round: 20 + i }));
  const evil = league("../../x", { a: "A", b: "B" }, []);
  const dir = site([doc]); const ix = JSON.parse(read(dir, "data/futbol/index.json")); ix.leagues.push({ id: evil.id, name: "X", teams: ["a"], ready: [{ key: "1" }] }); fs.writeFileSync(path.join(dir, "data/futbol/index.json"), JSON.stringify(ix));
  fs.writeFileSync(path.join(dir, "x.json"), JSON.stringify({ ...evil, id: "x" })); // siyahıdakı «../../x» həqiqətən oxuna bilən faylı göstərir
  await run(dir);
  for (const rel of pagesOf(dir)) { const h = page(dir, rel); assert.ok(!h.includes("<img") && lds(h).length >= 1, rel); }
  assert.ok(h1(page(dir, "idman/komanda/chelsea/")).startsWith(doc.teams.chelsea.name));
  assert.ok(exists(dir, "idman/komanda/bodo-glimt/") && exists(dir, G + "bodo-glimt-arsenal-2026-27/"));
  assert.ok(walk(dir, "").every(d => d === "" || /^(?:assets|data|xeber|idman)\//.test(d)) && !fs.existsSync(path.join(dir, "x")) && !read(dir, "sitemap-idman.xml").includes(".."));
  assert.equal(K.urlSlug("Preußen Münster"), "preussen-munster"); assert.equal(K.urlSlug("us-vandœuvre"), "us-vandoeuvre"); assert.equal(K.urlSlug("jagiellonia-białystok"), "jagiellonia-bialystok");
});

test("komanda: the club's topic page and its team page link to each other, and only to pages that exist", async () => {
  const dir = site([BASE()], [1, 2, 3].map(i => art(String(i).repeat(16), `«Arsenal» xəbəri ${i}`, i, ["arsenal"])));
  T.run(dir, { now: NOW, app }); assert.ok(!page(dir, "idman/arsenal/").includes("idman/komanda/"), "komanda səhifəsi hələ yoxdur");
  await run(dir); assert.ok(links(page(dir, "idman/komanda/arsenal/")).includes("idman/arsenal/"));
  const r = T.run(dir, { now: NOW + 60e3, app });
  assert.ok(page(dir, "idman/arsenal/").includes(`<a href="${SITE}idman/komanda/arsenal/">Arsenal: oyunlar, nəticələr və cədvəl</a>`), "bir saatı gözləmir");
  assert.ok(r.written < 6, "yalnız klubu olan mövzular yenidən yazılır");
  assert.equal(T.run(dir, { now: NOW + 120e3, app }).written, 0);
  assert.ok(!page(dir, "idman/qarabag/").includes("<b>Komanda:</b>"));
});

test("komanda: wiring — pipeline writes, adds and rolls the pages back on failure; topic addresses cannot collide; robots and IndexNow read the sitemap", async () => {
  const sh = read(root, ".github/scripts/pipeline.sh").replace(/\r\n/g, "\n");
  assert.ok(sh.includes("    topic_pages\n    team_pages\n") && sh.includes('node "$REPO_DIR/.github/scripts/komanda-sehife.cjs" "$REPO_DIR"'));
  assert.ok(sh.includes("for name in rayon idman sitemap-movzu.xml sitemap-idman.xml; do"));
  assert.ok(sh.includes('checkout -q HEAD -- idman/komanda idman/oyun idman/liqa sitemap-idman.xml') && sh.includes('clean -fdq -- idman/komanda idman/oyun idman/liqa sitemap-idman.xml'));
  assert.ok(!T.topics(app).some(t => t.kind === "idman" && ["komanda", "oyun", "liqa"].includes(t.slug)), "mövzu ünvanı komanda qovluğunun üstünə yazılmır");
  assert.ok(read(root, "assets/app.js").includes('<a href="/idman/komanda/">Komandalar</a>'), "tətbiqin altbilgisindən keçid");
  assert.ok(read(root, "updater.py").includes(String.raw`"Sitemap: " + SITE + "sitemap-idman.xml\n"`), "robots.txt");
  assert.ok(read(root, ".github/scripts/indexnow.cjs").includes('read("sitemap-idman.xml")'), "IndexNow");
});
