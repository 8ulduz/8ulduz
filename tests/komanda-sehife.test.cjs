// .github/scripts/komanda-sehife.cjs: komanda, oyun və liqa səhifələri (2026-12-25: hash ünvanlarını axtarış sistemi görmürdü).
// 1-ci hissə reponun real data/futbol faylları ilə HƏR komandanı və HƏR oyunu gəzir (bir neçə nümunə yox); 2-ci hissə qaydaları kiçik
// məlumatla yoxlayır. Heç bir sınaq səhifənin vəziyyətini əllə yazmır: hamısı istehsaldakı kimi run() ilə, ard-arda işləmələrlədir.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs"), os = require("os"), path = require("path"), { pathToFileURL } = require("url"), { execFileSync, spawnSync } = require("child_process");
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
    if (e.isDirectory()) walk(dir, `${rel}${e.name}/`, out); else if (e.name === "index.html") out.push(rel);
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
  // «İndi» məlumatın öz vaxtıdır: eyni commit hər gün eyni nəticəni verir.
  const dir = base(), now = Date.parse(JSON.parse(fs.readFileSync(path.join(root, "data/news.json"), "utf8")).updatedAt) || Date.now();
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
const overAt = (l, doc, g) => instant(g) + (l.cup && !g.pen ? 170 : doc.sport === "basketball" ? 150 : 120) * 6e4; // oyun bu vaxtdan əvvəl bitə bilməz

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
  // Səhifəsiz qala bilən oyun: tarixi təxmini tur (provisional) və ya mövsümdən kənar tarix. Bunu model deyir, qalan hər şey məlumatın özündən yoxlanır.
  const unsure = new Set(K.load((await REAL()).dir, now).leagues.flatMap(l => l.games.filter(x => !x.k || x.k.soft).map(x => `${l.id}/${x.g.round}/${(x.g.app || [x.g.home, x.g.away]).join("~")}`)));
  let walked = 0;
  for (const { l, doc } of docs) for (const g of doc.games || []) {
    if (!g.date || g.day || !doc.teams[g.home]?.name || !doc.teams[g.away]?.name) continue;
    const t = instant(g), hash = `#/komanda/${l.id}/oyun/${encodeURIComponent(gid(g))}`, rel = byApp.get(hash), a = doc.teams[g.home].name, b = doc.teams[g.away].name;
    const inWindow = t <= now + K.AHEAD_D * DAY && (doc.source === "pfl.az" && g.played && g.hs != null || t >= now - K.PAST_D * DAY);
    if (!rel) { // səhifəsi yoxdursa səbəbi olmalıdır: pəncərədən kənar və ya hər iki tərəfin komanda səhifəsi yoxdur
      const own = [g.home, g.away].filter(s => events.size && html.has(K.teamPath(l.nat ? "nat" : doc.sport === "basketball" ? "bb" : "fb", s)));
      assert.ok(!inWindow || !own.length || g.state === "off" || unsure.has(`${l.id}/${g.round}/${g.home}~${g.away}`), `${l.id} ${gid(g)}: səhifə yoxdur`);
      continue;
    }
    assert.ok(inWindow, `${rel}: pəncərədən kənardır`);
    const { h, ev } = events.get(rel), done = g.played && g.hs != null && now >= overAt(l, doc, g), score = done ? ` ${g.hs}:${g.as}` : ""; // başlamamış oyunun «hesabı» hesab deyil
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
  const { html, docs, now } = await REAL(), team = new Map(), same = K.load((await REAL()).dir, (await REAL()).now).same;
  const canon = (kind, s) => same.get(`${kind}/${s}`) || s;
  for (const { l, doc } of docs) {
    const kind = l.nat ? "nat" : doc.sport === "basketball" ? "bb" : "fb";
    for (const [s, t] of Object.entries(doc.teams)) {
      const rel = K.teamPath(kind, canon(kind, s)), x = team.get(rel) || { names: new Set(), games: [], rows: [], leagues: [], kinds: new Set() };
      x.names.add(t.name); x.kinds.add(kind); x.leagues.push(l.id);
      x.games.push(...(doc.games || []).filter(g => (g.home === s || g.away === s) && g.played && g.hs != null && g.date && (g.day || now >= overAt(l, doc, g)) && (kind !== "bb" || g.hs || g.as)).map(g => ({ g, doc })));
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
  const r = await run(dir, NOW + 62 * DAY); // hamısının 60 günü birdən bitib
  assert.equal(r.removed, K.MAX_DEL); assert.deepEqual([...sitemap(dir).keys()].sort(), pagesOf(dir));
  assert.equal((await run(dir, NOW + 62 * DAY + 3600e3)).removed, 45, "qalan 40 oyun və BASE-in 60 gündən köhnə 5 oyunu");
});

// ================================================================== 3. İki təftişin tapıntıları (2026-12-25)
const st = h => h.match(/<dt>Vəziyyət<\/dt><dd>([^<]*)/)[1], sc = h => unesc(h.match(/<p class="sc">([^<]*)/)[1]), ev = h => lds(h).find(x => x["@type"] === "SportsEvent");
const descOf = h => unesc(h.match(/<meta name="description" content="([^"]*)"/)[1]);
const BR = { santos: "Santos", bahia: "Bahia", vasco: "Vasco" };

test("komanda: when the season changes, last season's matches never appear under the new one, and their pages live out their 60 days", async () => {
  const games = [game("santos", "bahia", -40, 3, 0), game("bahia", "vasco", -30, 1, 0), game("vasco", "santos", -5, 2, 2), game("bahia", "santos", -70, 0, 0), game("vasco", "bahia", -80, 0, 1), game("santos", "vasco", -90, 1, 1)], old = league("braziliya", BR, games, { season: "2026", name: "Seriya A (Braziliya)" });
  const dir = site([old]); await run(dir);
  const was = "idman/oyun/braziliya/vasco-santos-2026/", text = page(dir, was);
  // İstehsal halı: cədvəl yeni mövsümə keçib, fayl köhnə oyunları daşıyır (updater.py bunu daha etmir, köhnə fayl isə ola bilər).
  put(dir, [league("braziliya", BR, [...games, { date: "2027-04-10T19:00:00+00:00", home: "santos", away: "vasco", round: "1", played: false }], { season: "2027", key: "2027", name: "Seriya A (Braziliya)", groups: [{ name: "", rows: Object.keys(BR).map((t, i) => row(t, i + 1, 0)) }] })]);
  await run(dir, NOW + 7 * DAY);
  assert.deepEqual(walk(dir, "idman/oyun/").filter(r => /-2027\//.test(r)), [], "köhnə oyun yeni mövsümün ünvanını almır");
  assert.equal(page(dir, was), text, "keçən mövsümün səhifəsi olduğu kimi qalır"); assert.ok(sitemap(dir).has(was));
  for (const rel of ["idman/liqa/braziliya/", "idman/komanda/santos/"]) assert.ok(!page(dir, rel).includes("3:0") && !page(dir, rel).includes("turnir cədvəli</h2>"), rel + ": 2027 başlığı altında 2026 nəticəsi yoxdur");
  await run(dir, NOW + 56 * DAY); assert.ok(!exists(dir, was) && !sitemap(dir).has(was), "müddəti bitəndə silinir");
  await run(dir, Date.parse("2027-04-01T12:00:00Z")); assert.deepEqual(walk(dir, "idman/oyun/"), ["idman/oyun/braziliya/santos-vasco-2027/"], "faylda qalan köhnə Santos — Vasco yeni oyunun ünvanını «-2» etmir");
});

test("komanda: a score counts only when the match can be over: not before kick-off, not while it is played, never 0:0 in basketball", async () => {
  const doc = BASE(); Object.assign(doc.games[3], { date: "2026-12-25T13:00:00+00:00", played: true, hs: 0, as: 0 });
  const bb = league("avroliqa", { real: "Real Madrid", virtus: "Virtus Bologna", zal: "Zalgiris" }, [game("virtus", "real", -2, 0, 0), game("real", "zal", -3, 90, 80), game("zal", "virtus", -4, 70, 80), game("zal", "real", -5, 81, 80), game("real", "virtus", -6, 81, 80)], { sport: "basketball" });
  bb.groups[0].rows = bb.groups[0].rows.map(r => ({ team: r.team, pos: r.pos, p: 2, w: 1, l: 1, pct: 0.5, gb: "-" }));
  const dir = site([doc, bb]), rel = G + "everton-chelsea-2026-27/"; await run(dir);
  assert.deepEqual([st(page(dir, rel)), sc(page(dir, rel))], ["Qarşıdadır", "17:00"]); assert.ok(!page(dir, "idman/komanda/everton/").includes("Everton — Chelsea 0:0"));
  await run(dir, NOW + 2 * 3600e3); assert.equal(st(page(dir, rel)), "Nəticə gözlənilir", "başlayandan 1 saat sonra «bitib» yazılmır");
  await run(dir, NOW + 3 * 3600e3); assert.deepEqual([st(page(dir, rel)), sc(page(dir, rel))], ["Bitib", "0:0"]);
  const h = page(dir, "idman/oyun/avroliqa/virtus-real-2026-27/"); assert.ok(st(h) !== "Bitib" && !h1(h).includes("0:0") && !page(dir, "idman/komanda/real-basketbol/").includes("Virtus Bologna — Real Madrid 0:0"));
});

test("komanda: a round where every match has the same slot is provisional: no page, no time, the date marked; a real simultaneous round is not", async () => {
  const o = Object.fromEntries("abcdefgh".split("").map((c, i) => ["k" + c, "Klub " + (i + 1)])), k = Object.keys(o), slot = (r, d, h, more = {}) => [0, 1, 2, 3].map(i => { const xs = [k[i], k[4 + (i + r) % 4]], [a, b] = r > 4 ? xs.reverse() : xs; return { ...game(a, b, d, null, null, { round: r }), date: at(d, h), ...more }; }); // 8 tur, cütlər təkrarlanmır
  const done = [1, 2, 3].flatMap(r => slot(r, -20 + r, 15).map((g, i) => ({ ...g, date: at(-20 + r, 12 + i), played: true, hs: 1, as: 0 })));
  const mk = extra => league("ingiltere", o, [...done, game("ka", "kb", -400, 1, 0, { round: 4 }), ...slot(4, 5, 16), ...slot(5, 9, 15).map((g, i) => i ? g : { ...g, date: at(9, 18) }), ...slot(7, 12, 15), ...slot(8, 13, 15), ...extra]);
  const dir = site([mk([])]); await run(dir); // faylda qalan keçən mövsüm oyunu (-400 gün) 4-cü turu «təsdiqlənmiş» göstərmir
  assert.ok(!exists(dir, G + "ka-ke-2026-27/") && exists(dir, G + "kf-ka-2026-27/"), "bir oyunun vaxtı ayrılıbsa tur təsdiqlənib");
  assert.ok(exists(dir, G + "kh-ka-2026-27/") && exists(dir, G + "ke-ka-2026-27/"), "son iki turda oyunlar həqiqətən eyni vaxtdadır");
  const team = page(dir, "idman/komanda/ka/"); assert.ok(team.includes("30 dekabr 2026 (təxmini)") && !team.includes("30 dekabr 2026, 20:00") && !page(dir, "idman/liqa/ingiltere/").includes("30 dekabr 2026, 20:00"));
  // Dəqiqləşəndə səhifə yaranır, yenidən təxminiyə qayıtsa ünvan qalır, amma saat və hadisə elanı (startDate) yazılmır.
  const fixed = mk([]); fixed.games.filter(g => String(g.round) === "4").forEach((g, i) => { g.date = at(5, 12 + i); }); put(dir, [fixed]); await run(dir, NOW + 3600e3);
  const rel = G + "ka-ke-2026-27/"; assert.ok(exists(dir, rel), "dəqiqləşən oyunun səhifəsi yaranır"); assert.ok(ev(page(dir, rel)));
  put(dir, [mk([])]); await run(dir, NOW + 7200e3); const h = page(dir, rel);
  assert.ok(h.includes(">30 dekabr 2026 (təxmini), saatı elan olunmayıb</time></dd>") && !ev(h) && !descOf(h).includes("20:00"));
  // Şotlandiya halı: liqada bütün turu eyni vaxtda oynanıb, deməli belə tur orada həqiqidir.
  const d2 = site([mk(slot(6, -1, 15, { played: true, hs: 2, as: 1 }))]); await run(d2); assert.ok(exists(d2, rel) && page(d2, rel).includes("30 dekabr 2026, saat 20:00 (Bakı vaxtı)"));
});

test("komanda: an existing match page survives a far move, a removed date and a re-listed postponed match; cancelled and abandoned are not called postponed", async () => {
  const dir = site([BASE()]), rel = G + "everton-chelsea-2026-27/", step = async (n, f) => { const d = BASE(); f(d.games, d); put(dir, [d]); await run(dir, NOW + n * 3600e3); return page(dir, rel); };
  await run(dir);
  assert.ok((await step(1, g => { g[3].date = at(45); })).includes("8 fevral 2027")); assert.ok(sitemap(dir).has(rel));
  const none = await step(2, g => { g[3].date = ""; }); assert.ok(none.includes("<dt>Tarix</dt><dd>elan olunmayıb</dd>") && sc(none) === "Vaxtı elan olunmayıb" && !ev(none) && !/undefined|NaN|null</.test(none));
  const again = await step(3, g => { g[3].state = "off"; g.push({ ...g[3], state: undefined, date: at(9, 17) }); });
  assert.ok(again.includes("3 yanvar 2027, saat 21:00") && st(again) === "Qarşıdadır" && !exists(dir, G + "everton-chelsea-2026-27-2/"), "yeni sətir eyni ünvandadır");
  const canc = await step(4, g => { Object.assign(g[3], { state: "off", why: "canc" }); }); assert.deepEqual([st(canc), ev(canc).eventStatus], ["Ləğv edilib", "https://schema.org/EventCancelled"]);
  const abd = await step(5, g => { Object.assign(g[3], { state: "off", why: "abd" }); }); assert.ok(st(abd) === "Yarımçıq dayandırılıb" && !("eventStatus" in ev(abd)) && !abd.includes("Təxirə"));
  // Təxirə salınan oyun «növbəti oyun» deyil.
  const off = await step(6, g => { Object.assign(g[3], { state: "off", date: at(1) }); }); assert.equal(st(off), "Təxirə salınıb"); assert.ok(!descOf(page(dir, "idman/komanda/chelsea/")).includes("növbəti oyun"));
});

test("komanda: an unreadable league file changes no other competition's pages and no club address", async () => {
  const it = league("italiya", { "ac-milan": "AC Milan", lecce: "Lecce", napoli: "Napoli" }, [game("ac-milan", "lecce", -9, 1, 0), game("napoli", "ac-milan", -8, 1, 1, { round: 2 }), game("lecce", "napoli", -7, 0, 0, { round: 3 })]);
  const al = league("al", { milan: "Milan", kend: "Kənd FK", oba: "Oba FK" }, [game("milan", "kend", -6, 2, 0), game("kend", "milan", 3, null, null, { round: 2 }), game("oba", "milan", -4, 0, 1, { round: 3 })], { cup: true, groups: [] });
  it.teams["ac-milan"].logo = al.teams.milan.logo = crest("Logo_of_AC_Milan");
  const dir = site([it, al]); await run(dir); const before = pagesOf(dir), map = sitemap(dir);
  assert.ok(before.includes("idman/oyun/al/ac-milan-kend-2026-27/"));
  fs.writeFileSync(path.join(dir, "data/futbol/italiya.json"), '{"id":"ita');
  const r = await run(dir, NOW + 3600e3); assert.deepEqual([r.removed, r.broken], [0, ["italiya"]]); assert.deepEqual(pagesOf(dir), before);
  assert.equal(sitemap(dir).get("idman/komanda/ac-milan/"), map.get("idman/komanda/ac-milan/"), "toxunulmayan səhifənin vaxtı da qalır");
});

test("komanda: when the source renames a club's key, its address stays and the app link uses the new key", async () => {
  const mk = key => { const d = league("belcika", { [key]: "Gent", genk: "Genk", lier: "Lierse" }, [game(key, "genk", -3, 1, 0), game("genk", "lier", -4, 1, 0, { round: 2 }), game("lier", key, 4, null, null, { round: 3 }), game("lier", "genk", -8, 1, 0, { round: 4 }), game("genk", key, -12, 1, 1, { round: 5 })]); d.teams[key].logo = crest("KAA_Gent_logo"); return d; };
  const dir = site([mk("gent")]); await run(dir); const before = pagesOf(dir);
  for (const n of [1, 2]) { put(dir, [mk("kaa-gent")]); await run(dir, NOW + n * 3600e3); assert.deepEqual(pagesOf(dir), before); }
  assert.ok(links(page(dir, "idman/komanda/gent/")).includes("#/komanda/belcika/kaa-gent"));
  assert.ok(links(page(dir, "idman/oyun/belcika/gent-genk-2026-27/")).some(x => x.startsWith("#/komanda/belcika/oyun/kaa-gent~genk~") || x.startsWith("#/komanda/belcika/oyun/kaa-gent%7Egenk")));
});

test("komanda: dates without a time are never called Baku time; the source and its licence are on every page", async () => {
  const nba = league("nba", { lakers: "Lakers", celtics: "Celtics" }, [game("lakers", "celtics", -1, 100, 90, { day: true }), game("celtics", "lakers", -3, 99, 90, { day: true }), game("celtics", "lakers", -5, 99, 91, { day: true })], { sport: "basketball", source: "Vikipediya", source_url: "", url: "https://en.wikipedia.org/wiki/NBA" });
  nba.groups[0].rows = nba.groups[0].rows.map(r => ({ team: r.team, pos: r.pos, p: 3, w: 2, l: 1, pct: 0.667, gb: "-" }));
  const dir = site([BASE(), nba]); await run(dir);
  for (const rel of ["idman/komanda/lakers-basketbol/", "idman/liqa/nba/"]) { const h = page(dir, rel); assert.ok(!h.includes("Bakı vaxtı") && h.includes("NBA oyunlarının tarixi oyunun keçirildiyi yerin vaxtı ilədir"), rel); }
  assert.ok(page(dir, "idman/komanda/lakers-basketbol/").includes('Mənbə: <a href="https://en.wikipedia.org/wiki/NBA" rel="noopener">Vikipediya</a> (<a href="https://creativecommons.org/licenses/by-sa/4.0/" rel="noopener">CC BY-SA 4.0</a>).'));
  for (const rel of [G + "arsenal-chelsea-2026-27/", "idman/komanda/arsenal/", "idman/liqa/ingiltere/"]) assert.ok(page(dir, rel).includes('Mənbə: <a href="https://www.thesportsdb.com/" rel="noopener">TheSportsDB</a>. Vaxtlar Bakı vaxtıdır.'), rel);
});

test("komanda: the match page keeps its goals after the source drops them, says when they do not add up, and labels cards, draws and penalties right", async () => {
  const goals = [["10", "g", 0, "Saka"], ["20", "r", 1, "Caicedo"], ["30", "y", 0, "Rice"], ["40", "g", 0, "Havertz"], ["50", "g", 1, "Palmer"]], rel = G + "arsenal-chelsea-2026-27/", mk = f => { const d = BASE(); f(d.games[0], d.games); return d; };
  const dir = site([mk(g => { g.ev = goals; })]); await run(dir); const h = page(dir, rel);
  assert.ok(h.includes("Caicedo <small>qırmızı vərəqə · Chelsea</small>") && h.includes("Rice <small>sarı vərəqə · Arsenal</small>") && !h.includes("uyğun gəlmir"));
  put(dir, [BASE()]); await run(dir, NOW + 3600e3); assert.equal(page(dir, rel), h, "mənbə 30 gündən sonra hadisələri silir, səhifə dəyişmir");
  put(dir, [mk(g => { g.hs = 3; })]); await run(dir, NOW + 7200e3); assert.ok(!page(dir, rel).includes("Oyunun gedişi"), "hesab dəyişibsə köhnə siyahı saxlanmır");
  put(dir, [mk((g, all) => { g.hs = 3; g.ev = goals; Object.assign(all[1], { pen: "4–3" }); })]); await run(dir, NOW + 10800e3);
  assert.ok(page(dir, rel).includes("Mənbədəki qol siyahısı hesabla tam uyğun gəlmir."));
  assert.equal(h1(page(dir, G + "chelsea-arsenal-2026-27/")), "Chelsea — Arsenal 0:0 (penaltilər 4–3)");
  assert.ok(page(dir, G + "arsenal-everton-2026-27/").includes("Chelsea — Arsenal 0:0 (penaltilər 4–3) <small>heç-heçə · 15 dekabr 2026"));
  assert.ok(!page(dir, rel).includes("<h2>Cədvəldə</h2>") && page(dir, G + "everton-chelsea-2026-27/").includes("<h2>Cədvəldə</h2><ul><li>Everton: 3-cü yer"), "cədvəl sətri yalnız qarşıdakı oyunda");
});

test("komanda: titles and descriptions promise only what the page has; a competition with nothing to show has no page", async () => {
  const asia = { ...league("asiya-kuboku", { iran: "İran", iraq: "İraq" }, [{ date: "", home: "iran", away: "iraq", played: false, round: "Qrup A" }], { nat: true, name: "Asiya Kuboku 2027", season: "2027", key: "2027" }), groups: [{ name: "A", rows: [row("iran", 1, 0), row("iraq", 2, 0)] }] };
  const wc = league("dc", { braziliya: "Braziliya", ispaniya: "İspaniya" }, [game("braziliya", "ispaniya", -9, 1, 0), game("ispaniya", "braziliya", -12, 1, 0, { round: 2 }), game("braziliya", "ispaniya", -20, 2, 0, { round: 3 })], { nat: true, name: "Dünya Çempionatı 2026", season: "2026", groups: [] });
  const kubok = league("kubok", { arsenal: "Arsenal", chelsea: "Chelsea" }, [game("arsenal", "chelsea", 3, null, null, { round: "1/4 ilk" })], { cup: true, source: "pfl.az", groups: [{ name: "", rows: [row("arsenal", 1, 0), row("chelsea", 2, 0)] }] });
  const grup = league("qrup-kubok", { arsenal: "Arsenal", chelsea: "Chelsea" }, [game("chelsea", "arsenal", -6, 0, 1)], { cup: true, groups: [{ name: "", rows: [row("arsenal", 1, 1), row("chelsea", 2, 1)] }] }); // siyahıda birinci, oynanmış qrup cədvəli var
  const dir = site([grup, kubok, BASE(), asia, wc]); await run(dir);
  assert.ok(!exists(dir, "idman/liqa/asiya-kuboku/") && !sitemap(dir).has("idman/liqa/asiya-kuboku/"));
  assert.equal(page(dir, "idman/liqa/dc/").match(/<title>([^<]*)/)[1].split(":")[0], "Dünya Çempionatı 2026");
  assert.ok(page(dir, "idman/oyun/kubok/arsenal-chelsea-2026-27/").includes("<dd>1/4 final, birinci oyun</dd>") && !page(dir, "idman/liqa/kubok/").includes("turnir cədvəli</h2>"));
  const br = page(dir, "idman/komanda/braziliya-millisi/"), ars = page(dir, "idman/komanda/arsenal/");
  assert.ok(!/cədvəl/i.test(h1(br) + descOf(br)) && !/xəbər/i.test(descOf(br) + descOf(ars)));
  assert.ok(ars.includes("<h2>INGILTERE: turnir cədvəli</h2>") && h1(ars) === "Arsenal: oyunlar, nəticələr və cədvəl", "ev liqası kubok deyil");
  for (const rel of walk(dir, "idman/oyun/")) { const h = page(dir, rel); assert.equal(descOf(h).includes("örüşlər"), h.includes("əvvəlki görüşlər</h2>"), rel); assert.equal(/on nəticələr/.test(descOf(h)), h.includes("Oyundan əvvəlki son nəticələr"), rel); }
});

test("komanda: a page needs three matches or three news; two clubs never share an address; one crest on three clubs or inside one league joins nobody", async () => {
  const doc = BASE(); Object.assign(doc.teams, teamsOf({ yeni: "Yeni FK", "bodø": "Bodø", bodo: "Bodo Az" })); doc.groups[0].rows.push(row("yeni", 5), row("bodø", 6), row("bodo", 7));
  doc.games.push(game("yeni", "arsenal", -9, 1, 0, { round: 30 }), game("arsenal", "yeni", -8, 1, 0, { round: 31 }));
  for (const [j, s] of ["bodø", "bodo"].entries()) for (let i = 0; i < 3; i++) doc.games.push(game(s, ["arsenal", "everton", "fulham"][i], -12 - i - 4 * j, 1 + j, 0, { round: 40 + i + 4 * j }));
  doc.teams.everton.logo = doc.teams.fulham.logo = crest("one"); doc.teams.everton.name = "Everton Klubu"; doc.teams.fulham.name = "Fulham Klubu";
  const three = ["x", "y", "z"].map(c => league("l" + c, { ["klub-" + c]: "Klub " + c.toUpperCase(), ["r" + c]: "Rəqib " + c }, [1, 2, 3].map(i => game("klub-" + c, "r" + c, -i, 1, 0, { round: i })))); for (const d of three) d.teams[Object.keys(d.teams)[0]].logo = crest("yer-tutan");
  const dir = site([doc, ...three]); await run(dir);
  assert.ok(!exists(dir, "idman/komanda/yeni/") && exists(dir, "idman/komanda/everton/") && exists(dir, "idman/komanda/fulham/"));
  for (const c of ["x", "y", "z"]) assert.ok(exists(dir, "idman/komanda/klub-" + c + "/"), "üç klubun ortaq loqosu yer tutandır");
  assert.equal(h1(page(dir, "idman/komanda/bodo/")).split(":")[0], "Bodø", "ünvan birinci komandanındır, ikinci üstünə yazmır"); assert.equal((await run(dir, NOW + 1000)).written, 0);
  news(dir, [1, 2, 3].map(i => art(String(i).repeat(16), "«Yeni» xəbəri " + i, i, ["yeni"]))); await run(dir, NOW + 3600e3); assert.ok(exists(dir, "idman/komanda/yeni/"), "üç xəbər də kifayətdir");
});

test("komanda news: news older than 30 days leaves; a place name without an opening quote is not the club; a topic link needs its page", async () => {
  const az = league("premyer-liqa", { qarabag: "Qarabağ", sebail: "Səbail", zire: "Zirə" }, [game("qarabag", "sebail", -3, 1, 0), game("sebail", "zire", -4, 1, 0, { round: 2 }), game("zire", "qarabag", -5, 1, 0, { round: 3 }), game("sebail", "qarabag", -13, 0, 1, { round: 4 }), game("zire", "sebail", -14, 0, 1, { round: 5 })], { source: "pfl.az" });
  const rows = [art("a".repeat(16), "Xankəndidə idman həyatının canlanması Qarabağın dirçəlişidir", 2, ["qarabag"]), art("b".repeat(16), '"Məktəbli Kuboku" Səbail və Xətai rayonlarında', 3, ["sebail"]), art("c".repeat(16), '"Qarabağ"dan böyük yatırım', 4, ["qarabag"]), art("d".repeat(16), "“Səbail” qalib gəldi", 5, ["sebail"]), art("f".repeat(16), '"Məktəbli Kuboku"Səbail rayonunda keçirildi', 5, ["sebail"]), art("e".repeat(16), '""Qarabağ" 6 xal geridə olsa da..."', 6, ["qarabag"])];
  const dir = site([az], rows); await run(dir); const titles = s => [...(page(dir, "idman/komanda/" + s + "/").split("<h2>Xəbərlər</h2>")[1] || "").split("</ul>")[0].matchAll(/<a href="[^"]+">([^<]+)/g)].map(m => unesc(m[1]));
  assert.deepEqual(titles("qarabag"), ['"Qarabağ"dan böyük yatırım', '""Qarabağ" 6 xal geridə olsa da..."']); assert.deepEqual(titles("sebail"), ["“Səbail” qalib gəldi"]);
  assert.ok(!links(page(dir, "idman/komanda/qarabag/")).includes("idman/qarabag/"), "mövzu səhifəsi hələ yoxdur");
  news(dir, []); await run(dir, NOW + 29 * DAY); assert.equal(titles("qarabag").length, 2);
  await run(dir, NOW + 31 * DAY); assert.equal(titles("qarabag").length, 0, "30 gündən köhnə xəbər çıxır");
});

test("komanda: one run also limits how many team and league pages disappear", async () => {
  const many = Array.from({ length: K.MAX_DEL + 20 }, (_, i) => ["klub-" + i, "Klub " + i]), o = Object.fromEntries(many), k = Object.keys(o), games = [1, 2, 3].flatMap(r => k.map((s, i) => game(s, k[(i + r) % k.length], -r, 1, 0, { round: r })));
  const dir = site([BASE(), league("fransa", o, games)]); await run(dir, NOW + 70 * DAY); assert.equal(walk(dir, "idman/oyun/").length, 0);
  put(dir, [BASE()]); const r = await run(dir, NOW + 71 * DAY); assert.equal(r.removed, K.MAX_DEL); assert.deepEqual([...sitemap(dir).keys()].sort(), pagesOf(dir));
});

// ================================================================== 4. İkinci hücumçu təftişin tapıntıları (2026-12-26)
const GENT = (key, more = {}) => { const d = league("belcika", { [key]: "Gent", genk: "Genk", lier: "Lierse" }, [game(key, "genk", -3, 1, 0), game("genk", "lier", -4, 1, 0, { round: 2 }), game("lier", key, 4, null, null, { round: 3 }), game("lier", "genk", -8, 1, 0, { round: 4 }), game("genk", key, -12, 1, 1, { round: 5 })], more); d.teams[key].logo = crest("KAA_Gent_logo"); return d; };
const CUP = (key, logo, id = "al") => { const d = league(id, { [key]: "KAA Gent", kend: "Kənd FK", oba: "Oba FK" }, [game(key, "kend", -6, 2, 0), game("kend", key, 3, null, null, { round: 2 }), game("oba", key, -9, 0, 1, { round: 3 })], { cup: true, groups: [] }); for (const t of Object.values(d.teams)) t.logo = ""; d.teams[key].logo = logo; return d; };

test("komanda: a club renamed in one file before the other keeps the address that is already indexed, whichever file changes first", async () => {
  const L = crest("KAA_Gent_logo");
  for (const steps of [[["kaa-gent", "gent"], ["kaa-gent", "kaa-gent"]], [["gent", "kaa-gent"], ["kaa-gent", "kaa-gent"]]]) {
    const dir = site([GENT("gent"), CUP("gent", L)]); await run(dir); const before = pagesOf(dir); let n = 0;
    assert.ok(before.includes("idman/oyun/al/gent-kend-2026-27/") && before.includes("idman/oyun/belcika/gent-genk-2026-27/"));
    for (const [a, b] of [...steps, ...steps]) { put(dir, [GENT(a), CUP(b, L)]); await run(dir, NOW + ++n * 3600e3); assert.deepEqual(pagesOf(dir), before, a + " / " + b); }
  }
  // Oyun səhifəsi olmayanda (mövsüm başı) sübut loqodur: komandanın ünvanı yenə qalır; siyahıda yarışların yeri dəyişəndə də.
  const far = d => { d.games = d.games.map((g, i) => ({ ...g, date: at(20 + i), played: false, hs: undefined, as: undefined })); return d; }, T = "idman/komanda/gent/", N = "idman/komanda/kaa-gent/";
  const only = async (...docs) => { const dir = site(docs[0]); await run(dir); assert.ok(exists(dir, T) && !pagesOf(dir).some(r => r.startsWith("idman/oyun/"))); let n = 0; for (const d of docs.slice(1)) { put(dir, d); await run(dir, NOW + ++n * 3600e3); assert.ok(exists(dir, T) && !exists(dir, N) && page(dir, T).includes("Kənd FK") === (d.length > 1)); } };
  await only([far(GENT("gent"))], [far(GENT("kaa-gent"))], [far(GENT("kaa-gent"))]);
  await only([far(GENT("gent")), far(CUP("gent", L))], [far(GENT("kaa-gent")), far(CUP("gent", L))], [far(CUP("gent", L)), far(GENT("kaa-gent"))], [far(GENT("kaa-gent")), far(CUP("gent", L))]);
});

test("komanda: a club without a crest that gets a new key is recognised by its own match (same day, same opponent, same side) and keeps every address; another club does not take it", async () => {
  const mk = (key, name, o = {}) => { const d = league("fransa-kuboku", { [key]: name, kend: "Kənd FK", oba: "Oba FK" }, [game(key, "kend", -4, 0, 8), game("oba", key, -9, 1, 2, { round: 2 }), game("kend", key, 5, null, null, { round: 3 })], { cup: true, groups: [] }); for (const t of Object.values(d.teams)) t.logo = ""; Object.assign(d.games[0], o); return d; };
  const liqa = league("fransa", { kend: "Kənd FK", oba: "Oba FK", dag: "Dağ FK" }, [game("kend", "oba", -2, 1, 0), game("oba", "dag", -3, 1, 0, { round: 2 }), game("dag", "kend", -5, 1, 0, { round: 3 })]);
  const C = "idman/oyun/fransa-kuboku/", dir = site([liqa, mk("oberlauterbach-eberbach", "Oberlauterbach")]); await run(dir); const before = pagesOf(dir);
  assert.ok(before.includes(C + "oberlauterbach-eberbach-kend-2026-27/"));
  for (const n of [1, 2]) { put(dir, [liqa, mk("us-oberlauterbach", "US Oberlauterbach")]); await run(dir, NOW + n * 3600e3); assert.deepEqual(pagesOf(dir), before); }
  assert.equal(h1(page(dir, C + "oberlauterbach-eberbach-kend-2026-27/")), "US Oberlauterbach — Kənd FK 0:8", "ad yenidir, ünvan köhnə");
  // Ortaq sözü olmayan klub həmin gün həmin rəqiblə oynayıbsa bu, başqa klubdur: öz səhifəsini alır, köhnə oyun olduğu kimi qalır.
  const d2 = site([liqa, mk("oberlauterbach", "Oberlauterbach")]); await run(d2); put(d2, [liqa, mk("strasbourg", "Strasbourg")]); await run(d2, NOW + 3600e3);
  assert.equal(h1(page(d2, C + "strasbourg-kend-2026-27/")), "Strasbourg — Kənd FK 0:8"); assert.equal(h1(page(d2, C + "oberlauterbach-kend-2026-27/")), "Oberlauterbach — Kənd FK 0:8");
  // Oyunun günü başqadırsa sübut yoxdur; köhnə klub həmin yarışda qalırsa ad ötürülmür.
  const d3 = site([liqa, mk("oberlauterbach", "Oberlauterbach")]); await run(d3); const other = mk("us-oberlauterbach", "US Oberlauterbach"); for (const g of other.games) g.date = at(-12); put(d3, [liqa, other]); await run(d3, NOW + 3600e3);
  assert.ok(exists(d3, C + "us-oberlauterbach-kend-2026-27/"));
  const d4 = site([liqa, mk("oberlauterbach", "Oberlauterbach")]); await run(d4); const two = mk("us-oberlauterbach", "US Oberlauterbach"); two.teams.oberlauterbach = { name: "Oberlauterbach", logo: "" }; put(d4, [liqa, two]); await run(d4, NOW + 3600e3);
  assert.ok(exists(d4, C + "us-oberlauterbach-kend-2026-27/"), "iki klub eyni kubokda");
});

test("komanda: a cup club without a crest is the league club of its own country only when the names differ by the club type alone", async () => {
  const dir = site([GENT("gent"), CUP("kaa-gent", "", "belcika-kuboku")]); await run(dir);
  assert.ok(exists(dir, "idman/oyun/belcika-kuboku/gent-kend-2026-27/") && !exists(dir, "idman/oyun/belcika-kuboku/kaa-gent-kend-2026-27/"));
  assert.ok(page(dir, "idman/komanda/gent/").includes("KAA Gent — Kənd FK 2:0") && links(page(dir, "idman/komanda/gent/")).includes("idman/liqa/belcika-kuboku/"));
  // Başqa ölkənin kuboku, loqosu olan klub, «Olympic Gent» və hər ikisi kubokda olanda birləşmir.
  const apart = async cup => { const d = site([GENT("gent"), cup]); await run(d); return !page(d, "idman/komanda/gent/").includes("Kənd FK"); };
  const olympic = CUP("kaa-gent", "", "belcika-kuboku"); olympic.teams["kaa-gent"].name = "Olympic Gent";
  const both = CUP("kaa-gent", "", "belcika-kuboku"); both.teams.gent = { name: "Gent", logo: "" };
  assert.ok(await apart(CUP("kaa-gent", "", "fransa-kuboku")) && await apart(CUP("kaa-gent", crest("basqa"), "belcika-kuboku")) && await apart(olympic) && await apart(both));
});

test("komanda: two clubs joined by a shared placeholder crest part again when the crests are corrected; the memory of real twins stays", async () => {
  const mk = (id, slug, name, logo, more) => { const d = league(id, { [slug]: name, ["r" + id]: "Rəqib " + id }, [1, 2, 3].map(i => game(slug, "r" + id, -i, i, 0, { round: i })), more); d.teams[slug].logo = crest(logo); return d; };
  const set = (a, b) => [mk("ingiltere", "newcastle-united", "Newcastle United", a), mk("sotlandiya", "dundee-united", "Dundee United", b)], N = "idman/komanda/newcastle-united/", D = "idman/komanda/dundee-united/";
  const dir = site(set("yertutan", "yertutan")); await run(dir); assert.ok(!exists(dir, D), "eyni loqo, ortaq söz: birləşir");
  put(dir, set("nufc", "dufc")); await run(dir, NOW + 3600e3);
  assert.ok(exists(dir, D) && !page(dir, N).includes("Dundee") && !page(dir, D).includes("Newcastle"), "loqolar düzələndə ayrılır");
  assert.ok(!read(dir, K.NAMES).includes('"fb/dundee-united":"newcastle-united"')); assert.equal((await run(dir, NOW + 7200e3)).written, 0);
  const milan = (a, b) => [mk("italiya", "ac-milan", "AC Milan", a), mk("al", "milan", "Milan", b, { cup: true, groups: [] })], d2 = site(milan("m1", "m1")); await run(d2); const before = pagesOf(d2);
  put(d2, milan("m2", "m1")); await run(d2, NOW + 3600e3); assert.deepEqual(pagesOf(d2), before, "klubun loqosu bir faylda əvvəl dəyişir: ad eyni klubu göstərir"); assert.ok(page(d2, "idman/komanda/ac-milan/").includes("Milan — Rəqib al 3:0"));
});

test("komanda: the crest memory joins only what it can prove: one old key, a common word, a crest nobody else has, an old key that is really gone", async () => {
  const mk = (id, clubs, more) => { const names = Object.fromEntries(clubs.map(([s, n]) => [s, n])), far = clubs.some(([s]) => /yeni|wolves/.test(s)) ? 20 : 0, d = league(id, { ...names, ["r" + id]: "Rəqib " + id }, clubs.flatMap(([s], j) => [1, 2, 3].map(i => game(s, "r" + id, -i - 5 * j - far, i, 0, { round: i + 5 * j }))), more); for (const [s, , l] of clubs) d.teams[s].logo = l ? crest(l) : ""; return d; };
  const go = async (was, is) => { const dir = site(was); await run(dir); put(dir, is); await run(dir, NOW + 3600e3); return dir; };
  const T = s => "idman/komanda/" + s + "/";
  assert.ok(exists(await go([mk("x", [["boston-breakers", "Boston Breakers", "bb"]])], [mk("x", [["wolves", "Wolves", "bb"]])]), T("wolves")), "ortaq söz yoxdur: yeni klubdur");
  assert.ok(exists(await go([mk("x", [["kend-klubu", "Kənd Klubu", "one"]])], [mk("x", [["kend-yeni", "Kənd Yeni", "one"], ["basqa", "Başqa", "one"]])]), T("kend-yeni")), "loqo iki klubundur");
  const two = await go([mk("x", [["kend-bir", "Kənd Bir", "one"], ["kend-iki", "Kənd İki", "one"]])], [mk("x", [["kend-yeni", "Kənd Yeni", "one"]])]); assert.ok(exists(two, T("kend-yeni")), "iki köhnə namizəd");
  const still = await go([mk("x", [["kend-bir", "Kənd Bir", "one"]])], [mk("x", [["kend-bir", "Kənd Bir", "two"], ["kend-yeni", "Kənd Yeni", "one"]])]); assert.ok(exists(still, T("kend-yeni")) && exists(still, T("kend-bir")), "köhnə klub yerindədir");
  // Birləşmiş iki açar sonra bir yarışda rəqib olursa, onlar iki klubdur.
  const l = (id, s, n, more) => mk(id, [[s, n, "bir-loqo"]], more), rivals = await go([l("x", "kend-a", "Kənd A"), l("al", "kend-b", "Kənd B", { cup: true })], [mk("x", [["kend-a", "Kənd A", "a"], ["kend-b", "Kənd B", ""]])]); assert.ok(exists(rivals, T("kend-b")));
});

test("komanda: a match the source drops keeps its page until its 60 days end, without promising a kick-off; with a score it stays as written", async () => {
  const rel = G + "everton-chelsea-2026-27/", won = G + "arsenal-everton-2026-27/", dir = site([BASE()]); await run(dir); const scored = page(dir, won);
  const cut = BASE(); cut.games = cut.games.filter(g => !(g.home === "everton" && g.away === "chelsea") && !(g.home === "arsenal" && g.away === "everton")); put(dir, [cut]);
  await run(dir, NOW + 3600e3); const h = page(dir, rel);
  assert.deepEqual([st(h), sc(h), ev(h)], ["Mənbənin cədvəlindən çıxarılıb", "Cədvəldən çıxarılıb", undefined]);
  assert.ok(h.includes("<title>Everton — Chelsea: oyun cədvəldən çıxarılıb — 8ulduz</title>") && h.includes('og:title" content="Everton — Chelsea: oyun cədvəldən çıxarılıb"') && !h.includes("Canlı hesab") && h.includes("30 dekabr 2026"));
  assert.equal(sitemap(dir).get(rel), stamp(h)); assert.equal(page(dir, won), scored, "hesabı yazılan oyun olduğu kimi qalır");
  assert.equal((await run(dir, NOW + 7200e3)).written, 0, "bir dəfə yazılır");
  put(dir, [BASE()]); await run(dir, NOW + 10800e3); assert.equal(st(page(dir, rel)), "Qarşıdadır", "sətir qayıdanda səhifə də qayıdır");
  put(dir, [cut]); await run(dir, NOW + 14400e3); await run(dir, NOW + 64 * DAY); assert.ok(exists(dir, rel)); await run(dir, NOW + 66 * DAY); assert.ok(!exists(dir, rel) && !sitemap(dir).has(rel));
});

test("komanda: a postponed match keeps its page until the new date, however long; a cancelled one leaves after 60 days; old postponed rows go below the coming matches", async () => {
  const mk = f => { const d = BASE(); Object.assign(d.games[4], { state: "off", date: at(-50) }); f?.(d.games); d.games.push(game("arsenal", "everton", 80, null, null, { round: 30 })); return d; }, rel = G + "fulham-arsenal-2026-27/", early = BASE(); early.games[4].date = at(1);
  const dir = site([early]); await run(dir); put(dir, [mk()]); await run(dir, NOW + 3600e3); assert.equal(st(page(dir, rel)), "Təxirə salınıb");
  const order = h => { const l = h.split("<h2>Qarşıdakı oyunlar</h2>")[1].split("</ul>")[0]; return [l.indexOf("Everton — Chelsea"), l.indexOf("Fulham — Arsenal")]; };
  const [next, old] = order(page(dir, "idman/liqa/ingiltere/")); assert.ok(next >= 0 && old > next, "köhnə təxirə salınan sonda");
  for (const n of [9, 11, 25]) { await run(dir, NOW + n * DAY); assert.ok(exists(dir, rel), n + 50 + "-ci gün"); }
  put(dir, [mk(g => { delete g[4].state; g[4].date = at(60); })]); await run(dir, NOW + 26 * DAY); assert.ok(page(dir, rel).includes("23 fevral 2027"), "yeni tarix eyni ünvanda");
  put(dir, [mk(g => { g[4].why = "canc"; })]); await run(dir, NOW + 27 * DAY); assert.ok(!exists(dir, rel) && !page(dir, "idman/liqa/ingiltere/").includes("Fulham — Arsenal"), "ləğv edilən oyun 60 gündən sonra");
});

test("komanda: when a club's page is gone, last season's match pages no longer link to it", async () => {
  const dir = site([BASE()]); await run(dir); const rel = G + "everton-chelsea-2026-27/", was = G + "chelsea-arsenal-2026-27/";
  const next = league("ingiltere", { arsenal: "Arsenal", chelsea: "Chelsea", leeds: "Leeds" }, [game("arsenal", "leeds", 20, null, null), game("leeds", "chelsea", 21, null, null, { round: 2 }), game("chelsea", "arsenal", 22, null, null, { round: 3 }), game("leeds", "arsenal", 23, null, null, { round: 4 })], { season: "2027/28", key: "2027" });
  for (const g of next.games) g.date = g.date.replace("2027-01", "2027-08"); put(dir, [next]); await run(dir, NOW + 20 * DAY);
  assert.ok(!exists(dir, "idman/komanda/everton/") && exists(dir, rel) && exists(dir, was));
  for (const r of walk(dir, "idman/oyun/")) for (const to of links(page(dir, r))) if (/^idman\//.test(to)) assert.ok(exists(dir, to), r + " → " + to);
  assert.ok(page(dir, rel).includes("Everton · <a "), "adı mətn kimi qalır");
});

test("komanda news: a story whose tag was corrected leaves at the next run; one that only left the feed stays", async () => {
  const a = art("a".repeat(16), "Azərbaycan rəqqasları çempionatda", 2, ["everton"]), b = art("b".repeat(16), "Everton qalib gəldi", 3, ["everton"]), dir = site([BASE()], [a, b]); await run(dir);
  const T = "idman/komanda/everton/"; assert.ok(page(dir, T).includes(a.title) && page(dir, T).includes(b.title));
  news(dir, [{ ...a, tp: [] }]); await run(dir, NOW + 600e3); // b lentdən çıxıb, a-nın etiketi düzəlib
  assert.ok(!page(dir, T).includes(a.title) && page(dir, T).includes(b.title));
  news(dir, [{ ...b, category: "dunya" }]); await run(dir, NOW + 1200e3); assert.ok(!page(dir, T).includes(b.title), "bölməsi dəyişən xəbər");
});

test("komanda: a round dated on one day without times is a placeholder too (pfl.az), unless such rounds were really played", async () => {
  const o = Object.fromEntries("abcdefgh".split("").map((c, i) => ["k" + c, "Klub " + (i + 1)])), k = Object.keys(o), day = d => at(d, 0).slice(0, 10) + "T00:00:00+04:00", P = "idman/oyun/premyer-liqa/";
  const round = (r, date, more = {}) => [0, 1, 2, 3].map(i => ({ date: date(i), home: k[i], away: k[4 + (i + r) % 4], round: String(r), played: false, ...more })), mk = games => league("premyer-liqa", o, games, { source: "pfl.az" });
  const won = { played: true, hs: 1, as: 0 }, past = round(1, i => day(-9 + i), won);
  const dir = site([mk([...past, ...round(2, () => day(5)), ...round(3, i => day(6 + (i > 2)))])]); await run(dir);
  assert.ok(!exists(dir, P + "ka-kg-2026-27/") && exists(dir, P + "ka-kh-2026-27/"), "tarixləri ayrılan tur təsdiqlənib");
  assert.ok(page(dir, "idman/komanda/ka/").includes("30 dekabr 2026 (təxmini)") && !page(dir, "idman/komanda/ka/").includes("31 dekabr 2026 (təxmini)"));
  put(dir, [mk([...past, ...round(2, i => at(5 + (i > 1), 14)), ...round(3, i => day(6 + (i > 2)))])]); await run(dir, NOW + 3600e3);
  assert.ok(page(dir, P + "ka-kg-2026-27/").includes("30 dekabr 2026, saat 18:00 (Bakı vaxtı)"), "vaxtı elan olunanda səhifə yaranır");
  const d2 = site([mk([...round(1, () => day(-9), won), ...round(2, () => day(5)), ...round(3, i => day(6 + (i > 2)))])]); await run(d2); assert.ok(exists(d2, P + "ka-kg-2026-27/"), "bu liqada bir günlük tur həqiqətən oynanıb");
  // Bir günlük turun oynanması saatlı yer tutan turu təsdiqləmir (və əksi).
  const slot = i => at(5, 14), d5 = site([mk([...round(1, () => day(-9), won), ...round(2, slot), ...round(3, i => day(6 + (i > 2))), ...round(4, i => day(9 + (i > 2)))])]); await run(d5); assert.ok(!exists(d5, P + "ka-kg-2026-27/"));
  // Oynanmağa başlamış turda qalan oyunlar təxmini deyil: vaxtı məlumdur, nəticəsi gözlənilir.
  const half = round(2, () => at(-1, 14)); Object.assign(half[0], won); Object.assign(half[1], won); const d6 = site([mk([...past, ...half, ...round(3, i => day(6 + (i > 2))), ...round(4, i => day(9 + (i > 2)))])]); await run(d6); assert.ok(page(d6, P + "kc-ke-2026-27/").includes("saat 18:00 (Bakı vaxtı)") && !page(d6, P + "kc-ke-2026-27/").includes("təxmini"));
  // NBA-da «tur» bir gündür, orada tarix həqiqidir.
  const nba = league("nba", o, round(1, () => at(5, 0), { day: true }), { sport: "basketball" }); const d7 = site([nba]); await run(d7); assert.ok(page(d7, "idman/liqa/nba/").includes("30 dekabr 2026") && !page(d7, "idman/liqa/nba/").includes("təxmini"));
  // Üç oyunluq tur həddən azdır; təxirə salınan oyun turun vaxtını «ayırmır».
  const three = mk([...past, ...round(2, () => day(5)).slice(0, 3), ...round(3, i => day(6 + (i > 2)))]), d3 = site([three]); await run(d3); assert.ok(exists(d3, P + "ka-kg-2026-27/"));
  const offs = round(2, () => day(5)); offs.push({ ...offs[0], home: "ke", away: "ka", date: day(4), state: "off" }); const d4 = site([mk([...past, ...offs, ...round(3, i => day(6 + (i > 2)))])]); await run(d4); assert.ok(!exists(d4, P + "ka-kg-2026-27/"));
});

test("komanda: a national team's page opens with the competition it plays now, not with a finished World Cup; the year is written once", async () => {
  const two = { ingiltere: "İngiltərə", ispaniya: "İspaniya" }, wc = league("dc", two, [game("ingiltere", "ispaniya", -170, 1, 0), game("ispaniya", "ingiltere", -165, 0, 0, { round: 2 })], { nat: true, name: "Dünya Çempionatı 2026", season: "2026" });
  const ml = league("ml-a", two, [game("ingiltere", "ispaniya", -40, 2, 0), game("ispaniya", "ingiltere", 90, null, null, { round: 2 })], { nat: true, name: "Millətlər Liqası" });
  const dir = site([wc, ml]); await run(dir); const h = page(dir, "idman/komanda/ingiltere-millisi/");
  assert.ok(h.includes("<p>Millətlər Liqası, 2026/27. ") && h.includes("<h2>Millətlər Liqası: turnir cədvəli</h2>") && h.includes("cədvəl 2026/27 — 8ulduz</title>"));
  assert.equal(lds(h)[0].itemListElement[2].name, "Millətlər Liqası");
  const old = site([wc]); await run(old); for (const r of pagesOf(old)) assert.ok(!page(old, r).includes("2026, 2026") && !page(old, r).includes("2026 2026"), r);
  const g = site([{ ...wc, games: [...wc.games, game("ingiltere", "ispaniya", -9, 3, 1, { round: 3 })] }]); await run(g); for (const r of walk(g, "idman/oyun/")) { const x = page(g, r); assert.ok(!x.includes("2026, 2026") && ev(x).superEvent.name === "Dünya Çempionatı 2026", r); }
});

test("komanda: stoppage time, extra time and overtime are not the end of a match", async () => {
  const one = async (min, more = {}, g = {}) => { const d = league("ingiltere", names, [{ date: new Date(NOW - min * 6e4).toISOString(), home: "arsenal", away: "chelsea", round: "1", played: true, hs: 98, as: 97, ...g }, ...BASE().games.slice(2)], { name: "Yarış", ...more, id: "yaris" }), dir = site([BASE(), d]); await run(dir); return /98:97/.test(h1(page(dir, walk(dir, "idman/oyun/yaris/").find(r => r.includes("arsenal-chelsea"))))); };
  assert.deepEqual([await one(119), await one(121)], [false, true]);
  assert.deepEqual([await one(121, { cup: true }), await one(171, { cup: true }), await one(121, { cup: true }, { pen: "4–3" })], [false, true, true], "kubokda əlavə vaxt");
  assert.deepEqual([await one(119, { nat: true, name: "ML" }), await one(121, { nat: true, name: "ML" })], [false, true]);
  assert.deepEqual([await one(149, { sport: "basketball" }), await one(151, { sport: "basketball" })], [false, true]);
});

test("komanda: a date outside the season is a typing error: the match has no date, and no page is born from it", async () => {
  const d = BASE(); d.games.push(game("chelsea", "everton", 0, null, null, { round: 18, date: "2027-08-10T15:00:00+00:00" }), game("fulham", "everton", 0, 1, 0, { round: 19, date: "2026-06-20T15:00:00+00:00" }), game("chelsea", "arsenal", 0, 7, 7, { round: 1, date: "2026-05-10T15:00:00+00:00" })); const dir = site([d]); await run(dir);
  assert.ok(!exists(dir, G + "chelsea-everton-2026-27/") && !page(dir, "idman/komanda/chelsea/").includes("10 avqust 2027"));
  assert.ok(page(dir, "idman/komanda/everton/").includes("20 iyun 2026"), "iyunun ortasında başlayan mövsüm"); assert.ok(!page(dir, "idman/komanda/chelsea/").includes("7:7") && h1(page(dir, G + "chelsea-arsenal-2026-27/")) === "Chelsea — Arsenal 0:0", "keçən mövsümün oyunu nə səhifədədir, nə də ünvan tutur");
  const s = K.span("fb", "2026/27"); assert.deepEqual(["2026-06-14", "2026-06-16", "2027-07-14", "2027-07-16"].map(x => s(Date.parse(x))), [false, true, true, false]);
  assert.ok(K.span("nat", "2026/27")(Date.parse("2028-01-01")), "millinin seçmə mərhələsi illərlə çəkir");
});

test("komanda: small promises — merged club gets news under both tags, a competition page once made stays, a team with no matches has no table line, the exact club owns its topic", async () => {
  const it = league("italiya", { "ac-milan": "AC Milan", lecce: "Lecce" }, [game("ac-milan", "lecce", -9, 1, 0), game("lecce", "ac-milan", -8, 1, 1, { round: 2 }), game("lecce", "ac-milan", 7, null, null, { round: 3 })]), al = league("al", { milan: "Milan", kend: "Kənd FK" }, [game("milan", "kend", -6, 2, 0)], { cup: true, groups: [] });
  it.teams["ac-milan"].logo = al.teams.milan.logo = crest("Logo_of_AC_Milan"); it.groups[0].rows[0].p = 0;
  const dir = site([it, al], [art("c".repeat(16), "Milan yenə qalib gəldi", 2, ["milan"])]); await run(dir);
  assert.ok(page(dir, "idman/komanda/ac-milan/").includes("Milan yenə qalib gəldi"));
  const m = page(dir, "idman/oyun/italiya/lecce-ac-milan-2026-27-2/"); assert.ok(m.includes("<li>Lecce: ") && !m.includes("<li>AC Milan: "), "oynamayan komandanın «0 xal» sətri yoxdur");
  const ge = GENT("gent"), cu = CUP("kaa-gent", crest("KAA_Gent_logo")), d3 = site([ge, cu], [art("d".repeat(16), "KAA Gent turnirdən çıxdı", 2, ["kaa-gent"]), art("e".repeat(16), "Gent şəhərində sərgi", 2, [])]); await run(d3);
  assert.ok(page(d3, "idman/komanda/gent/").includes("turnirdən çıxdı") && !page(d3, "idman/komanda/gent/").includes("sərgi"));
  put(d3, [ge]); await run(d3, NOW + 3600e3); assert.ok(!pagesOf(d3).some(r => r.includes("/al/")), "siyahıdan çıxarılan yarışın səhifələri dərhal gedir");
  const bare = { ...al, games: [], groups: [], teams: teamsOf({ nobody: "Heç Kim" }) }; put(dir, [it, bare]); await run(dir, NOW + 3600e3); assert.ok(exists(dir, "idman/liqa/al/"), "yaranmış yarış səhifəsi qalır");
  const psg = league("fransa", { "paris-fc": "Paris FC", "paris-saint-germain": "PSJ", "psg-2": "PSJ" }, [1, 2, 3].flatMap(i => [game("paris-fc", "paris-saint-germain", -i, 1, 0, { round: i }), game("psg-2", "paris-fc", -i - 9, 1, 0, { round: i + 9 })])), d2 = site([psg]); await run(d2);
  const topics = JSON.parse(page(d2, K.HUB).match(/id="xeber">([\s\S]*?)<\/script>/)[1]).topics; assert.ok(Object.values(topics).every(rel => exists(d2, rel)));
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
  assert.ok(r.written < 9, "yalnız klubu və ya liqası olan mövzular yenidən yazılır");
  assert.equal(T.run(dir, { now: NOW + 120e3, app }).written, 0);
  assert.ok(!page(dir, "idman/qarabag/").includes("<b>Oyunlar:</b>"));
  assert.ok(page(dir, "idman/futbol/").includes(`<a href="${SITE}idman/komanda/">Komandalar və liqalar: oyunlar, nəticələr və cədvəl</a>`), "futbol mövzusu siyahıya aparır");
  assert.ok(!page(dir, "idman/nba/").includes("<b>Oyunlar:</b>"), "liqası olmayan mövzunun keçidi yoxdur");
});

test("komanda: when the script dies half-way, pipeline.sh restores every page it changed and removes the new ones, even if one of the folders is not in main yet", { skip: spawnSync("bash", ["-c", "command -v git && command -v timeout"]).status !== 0 && "bash yoxdur" }, () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "komanda-sh-")), git = (...a) => execFileSync("git", ["-C", dir, "-c", "user.name=x", "-c", "user.email=x@x", "-c", "core.autocrlf=false", ...a], { stdio: "pipe" });
  const put = (f, s) => { fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true }); fs.writeFileSync(path.join(dir, f), s); };
  // Skript real addımı təqlid edir: köhnə səhifənin üstünə yarımçıq yazır, birini silir, yenisini yaradır və ölür. idman/oyun/ main-də yoxdur.
  put(".github/scripts/komanda-sehife.cjs", 'const fs=require("fs"),r=process.argv[2]+"/";fs.writeFileSync(r+"idman/komanda/a/index.html","yarim");fs.rmSync(r+"idman/liqa/b",{recursive:true});fs.mkdirSync(r+"idman/oyun/x/y",{recursive:true});fs.writeFileSync(r+"idman/oyun/x/y/index.html","yarim");fs.writeFileSync(r+"sitemap-idman.xml","yarim");process.exit(1)');
  for (const f of ["idman/komanda/a/index.html", "idman/liqa/b/index.html", "idman/qarabag/index.html", "sitemap-idman.xml"]) put(f, "tam");
  git("init", "-q"); git("add", "-A"); git("commit", "-qm", "x"); put("idman/qarabag/index.html", "yeni mövzu"); // topic_pages bundan əvvəl yazıb
  const fn = read(root, ".github/scripts/pipeline.sh").replace(/\r\n/g, "\n").match(/^team_pages\(\) \{\n[\s\S]*?\n\}\n/m)[0];
  const r = spawnSync("bash", ["-c", fn + "team_pages; echo rc=$?"], { env: { ...process.env, REPO_DIR: dir.replace(/\\/g, "/") }, encoding: "utf8" });
  assert.ok(r.stdout.includes("rc=0") && r.stdout.includes("əvvəlkilər qalır"), r.stdout + r.stderr);
  assert.deepEqual(["idman/komanda/a/index.html", "idman/liqa/b/index.html", "sitemap-idman.xml", "idman/qarabag/index.html"].map(f => read(dir, f)), ["tam", "tam", "tam", "yeni mövzu"]);
  assert.ok(!fs.existsSync(path.join(dir, "idman/oyun")));
});

test("komanda: wiring — pipeline writes, adds and rolls the pages back on failure; topic addresses cannot collide; robots and IndexNow read the sitemap", async () => {
  const sh = read(root, ".github/scripts/pipeline.sh").replace(/\r\n/g, "\n");
  assert.ok(sh.includes("    topic_pages\n    team_pages\n") && sh.includes('node "$REPO_DIR/.github/scripts/komanda-sehife.cjs" "$REPO_DIR"'));
  assert.ok(sh.includes("for name in rayon idman sitemap-movzu.xml sitemap-idman.xml; do"));
  assert.ok(!T.topics(app).some(t => t.kind === "idman" && ["komanda", "oyun", "liqa"].includes(t.slug)), "mövzu ünvanı komanda qovluğunun üstünə yazılmır");
  assert.ok(read(root, "assets/app.js").includes('<a href="/idman/komanda/">Komandalar</a>'), "tətbiqin altbilgisindən keçid");
  assert.ok(read(root, "updater.py").includes(String.raw`"Sitemap: " + SITE + "sitemap-idman.xml\n"`), "robots.txt");
  assert.ok(read(root, ".github/scripts/indexnow.cjs").includes('read("sitemap-idman.xml")'), "IndexNow");
});
