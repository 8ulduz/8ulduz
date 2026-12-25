// Transferlər (2026-12-25): .github/scripts/transfer.cjs (Vikipediyadan yığır), transfer-bolme.cjs və komanda-sehife.cjs (səhifələr).
// 1-ci hissə yığanı, 2-ci hissə səhifələri kiçik məlumatla, 3-cü hissə repodakı real siyahıların HƏR sətrini gəzir. Səhifələr həmişə istehsaldakı kimi run() ilə yazılır.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs"), os = require("os"), path = require("path");
const root = path.join(__dirname, "..");
const C = require("../.github/scripts/transfer.cjs"), B = require("../.github/scripts/transfer-bolme.cjs"), K = require("../.github/scripts/komanda-sehife.cjs"), T = require("../.github/scripts/topics.cjs");

const NOW = Date.parse("2026-12-25T12:00:00Z"), DAY = 864e5, SITE = "https://8ulduz.az/", app = T.loadApp(root);
const temp = () => fs.mkdtempSync(path.join(os.tmpdir(), "transfer-"));
const read = (dir, f) => fs.readFileSync(path.join(dir, f), "utf8"), page = (dir, rel) => read(dir, rel + "index.html"), exists = (dir, f) => fs.existsSync(path.join(dir, f));
const unesc = s => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&amp;/g, "&");
const W = C.windows(NOW)[0], fsp = (name, other, pos = "DF") => `{{fs player|no=|nat=ENG|pos=${pos}|name=${name}|other=${other}}}`;

// ================================================================== 1. Yığan
test("transfer: the note on a player line gives the last move, its kind and club; an unclear note is dropped, not guessed", () => {
  const m = (raw, side) => { const r = C.move(raw, side); return r ? [r.kind, r.text, r.c, r.side || side] : r; };
  for (const [raw, side, want] of [
    ["from {{flagicon|ESP}} [[Real Madrid CF|Real Madrid]]", "in", ["", "Real Madrid", "ESP", "in"]], ["to [[Zira FK|Zira]]", "out", ["", "Zira", "", "out"]],
    ["on loan from [[Porto]]", "in", ["icare", "Porto", "", "in"]], ["loan return to [[Porto]]", "out", ["qayidis", "Porto", "", "out"]], ["end of loan to [[Porto]]", "out", ["qayidis", "Porto", "", "out"]],
    ["free agent, previously on loan at [[Porto]]", "in", ["azad", "", "", "in"]], ["end of contract", "out", ["azad", "", "", "out"]], ["retired", "out", ["son", "", "", "out"]],
    ["was on loan to [[Lens]], now sold to [[Nice]]", "out", ["", "Nice", "", "out"]], ["loan return to [[Lens]], later loaned to {{flagicon|ITA}} [[Pisa]]", "out", ["icare", "Pisa", "ITA", "out"]],
    ["loan return from [[Lens]], later sold to [[Nice]]", "in", ["", "Nice", "", "out"]], ["", "out", ["", "", "", "out"]], ["to TBD", "out", ["", "", "", "out"]],
    ["promoted from [[Lens B]]", "in", false], ["Al-Qadsiah", "out", null], ["from [[Lens]]", "out", null], ["sold to [[Lens]], then returned on loan", "out", null],
  ]) assert.deepEqual(m(raw, side), want, `${side}: ${raw}`);
});

test("transfer: club lists are read with In and Out blocks, also when both headings stand before the two blocks (Spain)", () => {
  const usual = `== Liqa ==\n=== [[Zira FK|Zira]] ===\n'''In:'''\n{{fs start}}\n${fsp("[[Ali Veli]]", "from [[Lens]]", "GK")}\n{{fs end}}\n'''Out:'''\n{{fs start}}\n${fsp("Bob", "to [[Nice]]")}\n{{fs end}}`;
  const spain = usual.replace("\n{{fs start}}", "\n'''Out'''\n{{fs start}}").replace("\n'''Out:'''\n", "\n");
  for (const text of [usual, spain]) {
    const { rows, bad } = C.parse(text, W);
    assert.equal(bad, 0);
    assert.deepEqual(rows.map(r => [r.p, r.o, r.a, r.b, r.s]), [["Ali Veli", "GK", "Lens", "Zira", "in"], ["Bob", "DF", "Zira", "Nice", "out"]]);
  }
});

test("transfer: dated tables are read with rowspans, sort templates, loan sections and money; another window's rows and unsafe text are refused", () => {
  const text = `== Transfers ==\n{| class="wikitable"\n! Date !! Player !! Moving from !! Moving to !! Fee\n|-\n| rowspan="3" | {{dts|format=dmy|2026|7|1}}\n| {{Sort|Aa, Bb|[[Bb Aa]]}}\n| [[Lens]]\n| {{flagicon|URU}} [[Liverpool F.C. (Montevideo)|Liverpool]]\n| £12.5m\n|-\n| rowspan=2 | Cc\n| [[Lens]] || [[Nice]] || Undisclosed\n|-\n| [[Nice]] || [[Lyon]] || Free\n|-\n| 3 January 2025 || Old Man || [[Lens]] || [[Nice]] || €1m\n|-\n| 2 July 2026 || [https://x.y Buy now www.x.com] || [[Lens]] || [[Nice]] || €1m\n|}\n== Loans ==\n{| class="wikitable"\n! Start date !! End date !! Player !! From !! To\n|-\n| 5 July 2026 || End of season || Dd || [[Lens]] || [[Nice]]\n|}`;
  const r = C.parse(text, W);
  assert.deepEqual(r.rows.map(x => [x.d, x.p, x.a, x.b, x.k || "", x.f || "", x.bc || ""]), [["2026-07-01", "Bb Aa", "Lens", "Liverpool", "", "£12500000", "URU"], ["2026-07-01", "Cc", "Lens", "Nice", "", "", ""],
    ["2026-07-01", "Cc", "Nice", "Lyon", "", "0", ""], ["2026-07-05", "Dd", "Lens", "Nice", "icare", "", ""]]);
  assert.equal(r.late, 1); assert.equal(r.bad, 1, "keçid və ünvan olan ad götürülmür");
  assert.deepEqual(["€1.60m", "£12,500,000", "€500k", "Free transfer", "Undisclosed", "€2bn", "€5", ""].map(C.fee), ["€1600000", "£12500000", "€500000", "0", "", "", "", ""]);
  assert.deepEqual([C.windows(NOW).map(w => w.title), C.windows(Date.parse("2027-02-01")).map(w => w.id), C.windows(Date.parse("2027-06-02")).map(w => w.name)], [["summer 2026", "winter 2026–27"], ["2026-yay", "2026-qis"], ["Yay 2027", "Qış 2027/28"]]);
});

// Vikipediyanın cavabı: { ad: { rev, text } }. calls — sorğuların sayı.
function wiki(pages, calls, az = {}) {
  return async url => {
    const q = new URL(url).searchParams, titles = q.get("titles").split("|"); calls.push(q.get("prop") === "langlinks" ? "ad" : /content/.test(q.get("rvprop")) ? "mətn: " + titles[0] : "versiya");
    if (q.get("prop") === "langlinks") return { query: { pages: titles.map(t => ({ title: t, ...(az[t] ? { langlinks: [{ lang: "az", title: az[t] }] } : {}) })) } };
    if (pages.down) throw new Error("HTTP 503");
    return { query: { pages: titles.map(t => pages[t] ? { title: t, revisions: [{ revid: pages[t].rev, slots: { main: { content: pages[t].text } } }] } : { title: t, missing: true }) } };
  };
}
const TITLE = w => `List of ${w} football transfers summer 2026`;
const listText = (n, club = "Zira FK|Zira") => `=== [[${club}]] ===\n'''In:'''\n{{fs start}}\n${Array.from({ length: n }, (_, i) => fsp(`[[Player ${"ABCDEFGHIJKLMNOPQRSTUVWXYZ"[i % 26]}${"abcdefghijklmnopqrstuvwxyz"[Math.floor(i / 26)]}]]`, "from [[Lens]]")).join("\n")}\n{{fs end}}`;

test("transfer run: one small question every 3 hours, only changed lists are downloaded (4 a pass, the rest in 30 minutes), an edit without new rows writes nothing", async () => {
  const dir = temp(), calls = [], pages = Object.fromEntries(["Azerbaijan", "English", "Spanish", "Italian", "German", "French"].map((w, i) => [TITLE(w), { rev: i + 1, text: listText(30) }]));
  const run = now => C.run(dir, { now, fetchJson: wiki(pages, calls, { "Player Aa": "Əli Vəliyev (futbolçu)" }), log: () => {} }), files = () => fs.readdirSync(path.join(dir, "data/transfer")).sort();
  assert.equal((await run(NOW)).left, 2); assert.deepEqual(calls.filter(c => c !== "ad").length, 5);
  assert.deepEqual(await run(NOW + 29 * 60e3), { asked: 0 }); await run(NOW + 31 * 60e3);
  assert.deepEqual(files(), ["almaniya", "fransa", "ingiltere", "ispaniya", "italiya", "premyer-liqa"].map(x => x + "-2026-yay.json"), "yan fayl qalmır");
  const az = JSON.parse(read(dir, "data/transfer/premyer-liqa-2026-yay.json"));
  assert.deepEqual([az.license, az.source, az.rows[0].n, az.rows[1].n, az.rows.length], ["CC BY-SA 4.0", "Vikipediya", "Əli Vəliyev", undefined, 30], "ad Azərbaycan Vikipediyasındandır, olmayanda çevrilmir");
  assert.equal(JSON.parse(read(dir, "data/transfer/ingiltere-2026-yay.json")).rows[0].pl, undefined);
  calls.length = 0; assert.deepEqual(await run(NOW + 60 * 60e3), { asked: 0 }); assert.equal((await run(NOW + 4 * 3600e3)).asked, 1); assert.deepEqual(calls, ["versiya"], "heç nə dəyişməyib");
  const stat = () => fs.statSync(path.join(dir, "data/transfer/ingiltere-2026-yay.json")).mtimeMs, was = stat(); calls.length = 0;
  pages[TITLE("English")] = { rev: 90, text: listText(30) + "\n<!-- mənbə düzəlişi -->" };
  assert.equal((await run(NOW + 8 * 3600e3)).wrote, 0); assert.equal(stat(), was); assert.deepEqual(calls, ["versiya", "mətn: " + TITLE("English")]);
  calls.length = 0; await run(NOW + 12 * 3600e3); assert.deepEqual(calls, ["versiya"], "eyni versiya ikinci dəfə endirilmir");
});

test("transfer run: a blanked, shortened or wrong-year list keeps the old rows and is not asked again until edited; a network error keeps everything and retries in 30 minutes", async () => {
  const dir = temp(), calls = [], t = TITLE("English"), pages = { [t]: { rev: 1, text: listText(100) } }, run = now => C.run(dir, { now, fetchJson: wiki(pages, calls), log: () => {} }), rows = () => JSON.parse(read(dir, "data/transfer/ingiltere-2026-yay.json")).rows.length;
  await run(NOW); let now = NOW;
  for (const text of ["pozulub", listText(60), `== T ==\n{|\n! Date !! Player !! From !! To\n${Array.from({ length: 90 }, (_, i) => `|-\n| 1 July 2025 || Ab ${"abcdefghij"[i % 10]} || [[Lens]] || [[Nice]]`).join("\n")}\n|}` + listText(80)]) {
    pages[t] = { rev: pages[t].rev + 1, text }; calls.length = 0; await run(now += 4 * 3600e3); assert.equal(rows(), 100, text.slice(0, 20));
    await run(now += 4 * 3600e3); assert.equal(calls.filter(c => c.startsWith("mətn")).length, 1, "pozulmuş versiya bir dəfə endirilir");
  }
  pages.down = true; assert.equal((await run(now += 4 * 3600e3)).fail, true); assert.equal(rows(), 100); delete pages.down;
  pages[t] = { rev: 50, text: listText(110) }; assert.equal((await run(now + 20 * 60e3)).asked, 0); await run(now + 31 * 60e3); assert.equal(rows(), 110);
});

// ================================================================== 2. Səhifələr
const at = d => new Date(NOW + d * DAY).toISOString().slice(0, 19) + "+00:00";
function league(id, name, teams, more = {}) {
  const k = Object.keys(teams), games = k.flatMap((s, i) => [1, 2, 3].map(r => ({ date: at(-3 * i - r), home: s, away: k[(i + r) % k.length] === s ? k[(i + r + 1) % k.length] : k[(i + r) % k.length], round: String(10 * i + r), played: true, hs: 1, as: 0 })));
  return { id, name, short: id, sport: "football", source: "TheSportsDB", source_url: "https://www.thesportsdb.com/", key: "2026", season: "2026/27", teams: Object.fromEntries(k.map(s => [s, { name: teams[s] }])), groups: [{ name: "", rows: k.map((t, i) => ({ team: t, pos: i + 1, p: 3, w: 3, d: 0, l: 0, gf: 3, ga: 0, gd: 3, pts: 9 })) }], games, ...more };
}
const list = (liga, w, rows) => ({ liga, w, name: w === "2026-yay" ? "Yay 2026" : w === "2026-qis" ? "Qış 2026/27" : w, source: "Vikipediya", license: "CC BY-SA 4.0", url: `https://en.wikipedia.org/wiki/${liga}-${w}`, rows });
const fill = (club, n = 10) => Array.from({ length: n }, (_, i) => ({ p: `Dolğu ${"abcdefghijklmnopqrstuvwxyz"[i % 26]}${"abcdefghijklmnopqrstuvwxyz"[Math.floor(i / 26)]}`, a: "Uzaq FK", ac: "BRA", b: club, s: "in" }));
const ENG = () => league("ingiltere", "Premyer Liqa (İngiltərə)", { liverpool: "Liverpool", arsenal: "Arsenal" }), SCO = () => league("sotlandiya", "Şotlandiya Premyerşipi", { celtic: "Celtic", hearts: "Hearts" });
function put(dir, docs, lists) {
  for (const d of docs) fs.writeFileSync(path.join(dir, `data/futbol/${d.id}.json`), JSON.stringify(d));
  fs.writeFileSync(path.join(dir, "data/futbol/index.json"), JSON.stringify({ leagues: docs.map(d => ({ id: d.id, name: d.name, teams: Object.keys(d.teams), ready: [{ key: d.key }] })) }));
  fs.rmSync(path.join(dir, "data/transfer"), { recursive: true, force: true }); if (lists) fs.mkdirSync(path.join(dir, "data/transfer"));
  for (const l of lists || []) fs.writeFileSync(path.join(dir, `data/transfer/${l.liga}-${l.w}.json`), JSON.stringify(l));
}
function site(docs, lists) {
  const dir = temp(); for (const d of ["assets", "data/arxiv", "data/futbol", "xeber"]) fs.mkdirSync(path.join(dir, d), { recursive: true });
  for (const f of ["app.js", "komanda.js", "content-policy.js", "config.js"]) fs.copyFileSync(path.join(root, "assets", f), path.join(dir, "assets", f));
  put(dir, docs, lists); fs.writeFileSync(path.join(dir, "data/news.json"), JSON.stringify({ articles: [] })); fs.writeFileSync(path.join(dir, "xeber/index.json"), "{}"); return dir;
}
const run = (dir, now = NOW) => K.run(dir, { now, app });
const block = h => (h.match(/<section id="transfer">([\s\S]*?)<\/section>/) || ["", ""])[1], items = h => [...h.matchAll(/<li>([^<]*) <small>(.*?)<\/small><\/li>/g)].map(m => [unesc(m[1]), unesc(m[2].replace(/<[^>]+>/g, ""))]);
const ROWS = () => [...fill("Liverpool"), { p: "Adi Bir", o: "FW", a: "Celtic", al: "Celtic F.C.", ac: "SCO", b: "Liverpool", bl: "Liverpool F.C.", s: "in" }, { p: "Adi İki", a: "Liverpool", b: "Liverpool", bc: "URU", bl: "Liverpool F.C. (Montevideo)", s: "out", k: "icare" },
  { p: "Adi Üç", a: "Liverpool", s: "out", k: "azad" }, { p: "Adi Dörd", a: "Liverpool", s: "out" }, { p: "Adi <b>Beş", a: "Arsenal", b: "Arsenal U21", s: "out" }, { p: "Adi Altı", d: "2026-07-03", a: "Arsenal", b: "Liverpool", f: "£12500000" }];

test("transfer pages: the club page shows only its own moves, exactly as listed: who, from where, loan, fee, date; what the source leaves out stays out", async () => {
  const dir = site([ENG(), SCO()], [list("ingiltere", "2026-yay", ROWS()), list("sotlandiya", "2026-yay", [...fill("Celtic"), { p: "Adi Bir", d: "2026-07-10", a: "Celtic", b: "Liverpool", bc: "ENG", f: "€1500000" }])]);
  await run(dir); const h = page(dir, "idman/komanda/liverpool/"), [inn, out] = block(h).split(/<h3>Gedənlər/).map(items);
  assert.deepEqual(inn.filter(x => x[0].startsWith("Adi")), [["Adi Bir", "hücumçu · haradan: Celtic · 1,5 mln avro · 10 iyul 2026"], ["Adi Altı", "haradan: Arsenal · 12,5 mln funt sterlinq · 3 iyul 2026"]]);
  assert.deepEqual(out, [["Adi Dörd", "yeni klubu mənbədə yazılmayıb"], ["Adi İki", "hara: Liverpool · icarə"], ["Adi Üç", "azad agent"]]);
  assert.equal(block(h).match(/<h3>[^<]*/g).join(), "<h3>Gələnlər: 12,<h3>Gedənlər: 3"); assert.ok(h.includes(`haradan: <a href="${SITE}idman/komanda/celtic/">Celtic</a>`));
  assert.ok(!/hara: <a[^>]*>Liverpool/.test(h), "Uruqvayın eyni adlı klubu bizim Liverpool deyil");
  assert.ok(block(h).includes('İngiltərə, yay 2026: <a href="https://en.wikipedia.org/wiki/ingiltere-2026-yay" rel="noopener">Vikipediya</a> (<a href="https://creativecommons.org/licenses/by-sa/4.0/" rel="noopener">CC BY-SA 4.0</a>)') && block(h).includes("Şotlandiya, yay 2026: ") && block(h).includes("uyğunlaşdırılıb"), "tarixi verən siyahı da göstərilir");
  const a = page(dir, "idman/komanda/arsenal/"); assert.deepEqual(items(block(a)), [["Adi Altı", "hara: Liverpool · 12,5 mln funt sterlinq · 3 iyul 2026"], ["Adi <b>Beş", "hara: Arsenal U21"]]); assert.ok(!/hara: <a[^>]*>Arsenal/.test(a), "gənclər komandası əsas komanda deyil"); assert.ok(!block(a).includes("Şotlandiya"));
  assert.ok(/<title>Arsenal: oyunlar, nəticələr, cədvəl və transferlər 2026\/27/.test(a) && /description" content="[^"]*transferlər/.test(a));
});

test("transfer pages: league page, list page, sitemap and links; the same data writes nothing; one changed list rewrites only its pages", async () => {
  const L = [list("ingiltere", "2026-yay", ROWS()), list("ingiltere", "2026-qis", [{ p: "Qış Adam", a: "Arsenal", b: "Liverpool" }])], dir = site([ENG(), SCO()], L); const first = await run(dir);
  const rel = "idman/transfer/ingiltere/", h = page(dir, rel), map = read(dir, "sitemap-idman.xml");
  assert.ok(h.indexOf('<h2 id="2026-qis">Qış 2026/27</h2>') < h.indexOf('<h2 id="2026-yay">Yay 2026</h2>') && h.includes(`<h3><a href="${SITE}idman/komanda/liverpool/">Liverpool</a></h3><h4>Gələnlər: `));
  assert.ok(h.includes(`<link rel="canonical" href="${SITE}${rel}" />`) && h.includes(K.CSP) && !/<img|<script(?![^>]*json)/.test(h) && h.includes("<title>Premyer Liqa (İngiltərə): transferlər, yay 2026 və qış 2026/27"));
  for (const p of [rel, "idman/transfer/"]) assert.ok(map.includes(`<loc>${SITE}${p}</loc>`), p);
  assert.ok(!map.includes("transfer/sotlandiya") && !exists(dir, "idman/transfer/sotlandiya") && !page(dir, "idman/transfer/").includes("sotlandiya") && !block(page(dir, "idman/komanda/celtic/")));
  assert.ok(page(dir, "idman/liqa/ingiltere/").includes(`href="${SITE}${rel}">Transferlər</a>`) && !page(dir, "idman/liqa/sotlandiya/").includes("Transferlər</a>") && page(dir, "idman/transfer/").includes(`<li><a href="${SITE}${rel}">Premyer Liqa (İngiltərə)</a></li>`));
  assert.ok(first.written > 5); assert.equal((await run(dir, NOW + 1000)).written, 0);
  L[1].rows.push({ p: "Qış İki", a: "Uzaq", ac: "BRA", b: "Arsenal" }); put(dir, [ENG(), SCO()], L); assert.equal((await run(dir, NOW + 2000)).written, 2, "Arsenal və liqanın transfer səhifəsi");
  T.run(dir, { now: NOW, app }); assert.ok(page(dir, "idman/futbol-transferleri/").includes(`<b>Siyahılar:</b> <a href="${SITE}idman/transfer/">Futbol transferləri: klubların gələnləri və gedənləri</a>`));
});

test("transfer pages: an unreadable list or league file freezes what is written; a nearly empty summer list is not shown; last season stays until the new list opens", async () => {
  const L = [list("ingiltere", "2026-yay", ROWS()), list("sotlandiya", "2026-yay", fill("Celtic", 9))], dir = site([ENG(), SCO()], L); await run(dir);
  assert.ok(!exists(dir, "idman/transfer/sotlandiya") && !block(page(dir, "idman/komanda/celtic/")), "2 klubda 9 sətir: siyahı natamamdır");
  const rels = ["idman/transfer/", "idman/transfer/ingiltere/", "idman/komanda/liverpool/"], was = rels.map(r => page(dir, r)), map = read(dir, "sitemap-idman.xml");
  fs.writeFileSync(path.join(dir, "data/transfer/ingiltere-2026-yay.json"), '{"liga":"ing'); let r = await run(dir, NOW + 1000);
  assert.deepEqual([r.written, r.removed], [0, 0]); assert.deepEqual(rels.map(x => page(dir, x)), was); assert.equal(read(dir, "sitemap-idman.xml"), map);
  put(dir, [ENG(), SCO()], L); fs.writeFileSync(path.join(dir, "data/futbol/ingiltere.json"), "{"); r = await run(dir, NOW + 2000);
  assert.equal(r.removed, 0); assert.deepEqual(rels.map(x => page(dir, x)), was);
  // İyun: yeni yay siyahısı hələ demək olar boşdur, keçən mövsümün siyahıları qalır; dolanda köhnəsi çıxır.
  const empty = list("ingiltere", "2027-yay", fill("Liverpool", 3)); empty.name = "Yay 2027"; put(dir, [ENG(), SCO()], [L[0], empty]); await run(dir, NOW + 3000); assert.ok(page(dir, rels[1]).includes("Yay 2026") && !page(dir, rels[1]).includes("Yay 2027"));
  empty.rows = fill("Liverpool", 12); put(dir, [ENG(), SCO()], [L[0], empty]); await run(dir, NOW + 4000); assert.ok(!page(dir, rels[1]).includes("Yay 2026") && page(dir, rels[1]).includes("Yay 2027"));
  put(dir, [ENG(), SCO()], null); r = await run(dir, NOW + 5000); assert.equal(r.removed, 2); assert.ok(!exists(dir, "idman/transfer") && !read(dir, "sitemap-idman.xml").includes("transfer") && !page(dir, "idman/liqa/ingiltere/").includes("Transferlər</a>"));
});

test("transfer: wiring — the slow loop collects, main gets the data, a failed page step is rolled back, the worker does not cache the pages, IndexNow sees changes", () => {
  const sh = read(root, ".github/scripts/pipeline.sh").replace(/\r\n/g, "\n"), slow = sh.slice(sh.indexOf("slow_loop() {"));
  assert.ok(slow.slice(0, slow.indexOf("\n}\n")).includes("    milli_step\n    transfer_step\n") && sh.includes('node "$REPO_DIR/.github/scripts/transfer.cjs" "$WORK"'));
  assert.ok(sh.includes("for name in idman/komanda idman/oyun idman/liqa idman/transfer sitemap-idman.xml; do") && sh.includes('git -C "$REPO_DIR" add data '));
  assert.ok(/idman\\\/\(\?:komanda\|oyun\|liqa\|transfer\)/.test(read(root, "sw.js"))); assert.ok(read(root, "updater.py").includes('<a href="../../idman/transfer/">Futbol transferləri</a>'));
  const I = require("../.github/scripts/indexnow.cjs"), xml = `<url><loc>${SITE}idman/transfer/ingiltere/</loc><lastmod>2026-12-25T10:00:00+00:00</lastmod></url>`; assert.deepEqual(Object.keys(I.archiveChanges(xml)), ["idman/transfer/ingiltere/"]);
});

// ================================================================== 3. Real siyahılar: hər sətir
test("transfer real: every row of every shown list is on its club's page and on the league page, with the same club name, and nothing else is there", async () => {
  const dir = temp(); for (const d of ["assets", "data", "xeber"]) fs.mkdirSync(path.join(dir, d));
  for (const f of ["app.js", "komanda.js", "content-policy.js", "config.js"]) fs.copyFileSync(path.join(root, "assets", f), path.join(dir, "assets", f));
  for (const d of ["data/futbol", "data/transfer"]) fs.cpSync(path.join(root, d), path.join(dir, d), { recursive: true }); fs.writeFileSync(path.join(dir, "xeber/index.json"), "{}"); fs.writeFileSync(path.join(dir, "data/news.json"), '{"articles":[]}');
  await run(dir, Date.now()); const model = K.load(dir), files = B.load(dir); assert.equal(files.broken, false); assert.ok(files.lists.length >= 10);
  const built = B.build(model, files.lists, K.urlSlug); let rows = 0, clubs = 0;
  for (const l of built.lists) {
    const teams = model.leagues.find(x => x.id === l.liga).doc.teams, text = page(dir, `idman/transfer/${l.liga}/`), part = text.split(`<h2 id="${l.w}">`)[1].split("<h2 id=")[0], want = [];
    // Klubun adı siyahıda bölmənin başlığıdır (s: in/out) və ya cədvəlin iki sütunundan biri: hansı komandaya düşdüyünü buradan ayrıca hesablayırıq.
    for (const r of l.rows) for (const side of ["in", "out"]) { if (r.s && r.s !== side) continue; const club = side === "in" ? r.b : r.a, key = club && (side === "in" ? r.bc : r.ac) !== undefined && r.s ? "" : club ? built.find(club, side === "in" ? r.bl : r.al, (side === "in" ? r.bc : r.ac) || B.HOME[l.liga]) : ""; if (key && teams[key.slice(3)]) want.push([key, side, r]); }
    const li = items(part); rows += li.length;
    assert.ok(li.length >= want.length * 0.98 && li.length <= want.length * 1.02 + 2, `${l.liga} ${l.w}: səhifədə ${li.length}, siyahıda ${want.length}`);
    const names = new Set(li.map(x => x[0]));
    for (const [key, side, r] of want) { assert.ok(names.has(r.n || r.p), `${l.liga}: ${r.p}`); const h = block(page(dir, K.teamPath("fb", key.slice(3)))); assert.ok(h.includes(`<li>${(r.n || r.p).replace(/&/g, "&amp;")} <small>`), `${key} ${side}: ${r.p}`); }
    const all = new Set(l.rows.map(r => r.n || r.p)); for (const n of names) assert.ok(all.has(n), `${l.liga}: siyahıda olmayan ad ${n}`);
    clubs += new Set(want.map(x => x[0])).size; assert.ok(Buffer.byteLength(text) < 200e3);
  }
  assert.ok(rows > 2000 && clubs > 100, `${rows} sətir, ${clubs} klub`);
});
