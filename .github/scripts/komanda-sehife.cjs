#!/usr/bin/env node
// Komanda, oyun və liqa səhifələri (2026-12-25): saytda onlar yalnız #/komanda/<liqa>/<komanda> və #/komanda/<liqa>/oyun/<id> idi, axtarış
// sistemi hash ünvanını ayrıca səhifə saymır. pipeline.sh publish_main topics.cjs-dən sonra işlədir: node .github/scripts/komanda-sehife.cjs <repo>
//   idman/komanda/<slug>/           — cədvəldə yeri olan komanda: qarşıdakı oyunlar, nəticələr, cədvəl, xəbərlər (klub; <slug>-basketbol; <slug>-millisi)
//   idman/oyun/<liqa>/<ev>-<qonaq>-<mövsüm>/ — oyun: komandalar, hesab, tarix, yarış, qollar, son oyunlar. Tarix dəyişəndə ünvan dəyişmir
//   idman/liqa/<liqa>/, idman/komanda/ — liqanın cədvəli və oyunları; bütün komandaların siyahısı (hər səhifəyə saytın içindən keçid)
//   sitemap-idman.xml               — hamısı, lastmod səhifənin həqiqi dəyişmə vaxtıdır
// Məlumat saytın öz faylındandır (data/futbol, updater.py və milli.cjs), şəbəkə sorğusu yoxdur. Komandanın xəbərləri və forması tətbiqin öz
// qaydası ilə (komanda.js newsOf, formOf) seçilir: qayda iki yerdə yazılmır. Səhifələr skriptsizdir, şəkil yükləmir (loqoların lisenziyası yoxdur).
//
// Hədd (repo və sayt şişməsin; ölçü PR-dadır):
// - oyun səhifəsi başlamasına AHEAD_D gün qalmış yaranır, PAST_D gün sonra silinir; Azərbaycan yarışlarında (pfl.az) mövsüm boyu qalır;
// - yaranmış səhifə oyun başqa tarixə keçəndə də qalır (təxirə salınan oyunun ünvanı 404 olmur); mövsüm dəyişəndə keçən mövsümün oyunu öz müddətini
//   (PAST_D) diskdəki halında gözləyir; mənbə komandanın açarını dəyişəndə ünvan köhnə adla qalır (idman/komanda/adlar.json);
// - nəticəsi PAST_D gündə mənbəyə yazılmayan oyunun səhifəsi də silinir (tarixi səhv yazılmış və ya oynanmamış oyundur);
// - saatı bilinməyən oyunun (NBA: yalnız Amerika tarixi, Bakıda ertəsi gün) və hər iki tərəfi cədvəlsiz olan kubok oyununun səhifəsi yoxdur;
// - səhifə yalnız məzmunu dəyişəndə yazılır; yalnız xəbəri dəyişən komanda səhifəsi NEWS_MS-dən bir.
// Vaxt: mənbə cədvəli təsdiqlənməmiş bütün tura bir vaxt yazır (provisional). Belə tur təxminidir: saatı göstərilmir, tarix «təxmini» yazılır, oyunun səhifəsi yaranmır.
// Ölçü (main, 2026-11-08 … 12-25): qaydanın tutduğu 109 oyunun hamısının vaxtı sonra dəyişib, vaxtı düz olan oyun tutulmayıb.
// Liqanın faylı oxunmursa onun səhifələrinə toxunulmur; bir işləmədə ən çox MAX_DEL oyun səhifəsi silinir (zədəli məlumat saytı boşaltmasın).
"use strict";
const fs = require("node:fs"), path = require("node:path"), vm = require("node:vm");
const { loadApp, sportTeams, slugify } = require("./topics.cjs");

const SITE = "https://8ulduz.az/", DAY = 864e5, BAKU = 4 * 3600e3;
const AHEAD_D = 14, PAST_D = 60, MIN_GAMES = 3, MIN_NEWS = 3, NEWS = 12, NEWS_D = 30, NEWS_MS = 6 * 3600e3, MAX_DEL = 300, RESULTS = 40, NEXT = 12, OFF_D = 7, WAIT_D = 3;
const MONTHS = ["yanvar", "fevral", "mart", "aprel", "may", "iyun", "iyul", "avqust", "sentyabr", "oktyabr", "noyabr", "dekabr"];
const CSP = "default-src 'none'; style-src 'unsafe-inline'; img-src 'self'; base-uri 'none'; form-action 'none'"; // bolme/hava/, bolme/namaz/ ilə eynidir

const esc = s => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const json = o => JSON.stringify(o).replace(/</g, "\\u003c");
const readJson = f => { try { return JSON.parse(fs.readFileSync(f, "utf8")); } catch { return null; } };
const readText = f => { try { return fs.readFileSync(f, "utf8"); } catch { return ""; } };
const iso = t => new Date(t).toISOString().slice(0, 19) + "+00:00";
// Ünvanın hissəsi: yalnız a-z, 0-9, defis (komanda açarlarında «bodø-glimt», «preußen-munster» var).
const LETTERS = { ø: "o", ß: "ss", œ: "oe", æ: "ae", ł: "l", đ: "d", ð: "d", þ: "th" };
const urlSlug = s => slugify(String(s ?? "").toLowerCase().replace(/[øßœæłđðþ]/g, c => LETTERS[c]));
const SAFE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

const kindOf = l => l.nat ? "nat" : l.sport === "basketball" ? "bb" : "fb";
const SUFFIX = { nat: "-millisi", bb: "-basketbol", fb: "" };
const teamPath = (kind, slug) => `idman/komanda/${urlSlug(slug)}${SUFFIX[kind]}/`;
const leaguePath = id => `idman/liqa/${id}/`;
const seasonOf = doc => String(doc.season || doc.key || "").trim();

// Tarix. Ofsetsiz vaxt Bakı vaxtıdır. Bakı ilə gecə yarısı (pfl.az: «T00:00+04:00») «saat elan olunmayıb» deməkdir; başqa ofsetlə 00:00
// həqiqi vaxtdır (Braziliyada 21:00).
function kick(g) {
  const s = String(g.date || "");
  if (!/^\d{4}-\d{2}-\d{2}/.test(s)) return null;
  const local = !/(?:Z|[+-]\d{2}:?\d{2})$/.test(s.slice(10));
  const t = Date.parse(local ? `${s.length > 10 ? s : s + "T00:00:00"}+04:00` : s);
  return Number.isFinite(t) ? { t, time: !g.day && !/^(?:|T00:00(?::00)?(?:\+04:00)?)$/.test(s.slice(10)) } : null;
}
// Mövsümün aralığı: «2026/27» və ya «2026». Millinin seçmə mərhələsi bir neçə ildə keçir, orada hədd yoxdur.
function span(kind, season) {
  const y = Number(String(season).slice(0, 4)), two = /^\d{4}[/-]\d{2,4}$/.test(season);
  if (kind === "nat" || !two && !/^\d{4}$/.test(season)) return () => true;
  const from = two ? Date.UTC(y, 5, 15) : Date.UTC(y, 0, 1) - DAY, to = two ? Date.UTC(y + 1, 6, 15) : Date.UTC(y + 1, 0, 1) + DAY;
  return t => t >= from && t < to;
}
// Hesab yalnız oyun bitə biləndən sonra hesabdır: mənbə başlamamış oyuna «bitdi, 0:0» yaza bilir (Virtus — Real Madrid, 2026-12-22), kubok
// səhifəsində gedən oyunun aralıq hesabı olur. Basketbolda 0:0 nəticə yoxdur.
// Kubokda əlavə vaxt və penalti ola bilər: penalti hesabı yazılıbsa oyun bitib.
const LENGTH = { fb: 120 * 6e4, nat: 120 * 6e4, bb: 150 * 6e4 }, CUP_LENGTH = 170 * 6e4;
function settled(g, k, kind, now, cup = false) {
  if (!g.played || !(k && now < k.t + (!k.time ? 0 : cup && !g.pen ? CUP_LENGTH : LENGTH[kind])) && !(kind === "bb" && !g.hs && !g.as)) return g;
  const { hs, as, pen, ...rest } = g;
  return { ...rest, played: false };
}
// Turun bütün oyunları eyni dəqiqədədirsə bu, yer tutan vaxtdır (bir oyunun vaxtı ayrılıbsa cədvəl artıq işlənib). İstisna: son iki tur (oyunlar
// həqiqətən birgə başlayır) və bu mövsüm belə turu oynanmış liqa (Şotlandiyanın həftəiçi turu). Saatsız tarix də belədir: pfl.az qalan turların
// hər birinin bütün oyunlarına bir gün yazır, 2026/27-də oynanmış 42 turun isə heç biri bir gündə keçməyib. Orada son turlar istisna deyil.
const SLOT_MIN = 4;
function provisional(xs) {
  const num = r => /^\d+$/.test(r) ? Number(r) : NaN, rounds = new Map(), last = Math.max(0, ...xs.map(x => num(x.g.round || "")).filter(Number.isFinite));
  for (const x of xs) if (x.g.round && x.g.state !== "off" && x.k && !x.g.day && !(x.k.time && num(x.g.round) > last - 2)) rounds.set(x.g.round, [...(rounds.get(x.g.round) || []), x]);
  const same = [...rounds.values()].filter(all => all.length >= SLOT_MIN && all.every(x => x.k.t === all[0].k.t));
  for (const time of [true, false]) {
    const own = same.filter(all => all[0].k.time === time);
    if (own.some(all => all.every(x => x.g.played))) continue;
    for (const all of own) if (!all.some(x => x.g.played)) for (const x of all) x.k = { ...x.k, time: false, soft: true };
  }
}
// Oyun başlayıb? Saatı elan olunmayan oyun həmin günün sonuna qədər «qarşıdadır».
const begun = (k, now) => now >= k.t + (k.time ? 0 : DAY);
const baku = t => new Date(t + BAKU);
const softText = k => dateText(k.t) + (k.soft ? " (təxmini)" : "");
const dateText = t => { const d = baku(t); return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`; };
const timeText = t => baku(t).toISOString().slice(11, 16);
const bakuIso = (t, time) => { const s = baku(t).toISOString(); return time ? s.slice(0, 19) + "+04:00" : s.slice(0, 10); };

// ------------------------------------------------------------------ səhifənin çərçivəsi
const CSS = `body{margin:0;font:17px/1.5 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;background:#15233b;color:#d5deeb}main{max-width:760px;margin:0 auto;padding:16px}a{color:#d6bd80}h1{font-size:1.5em;margin:.4em 0 .2em;color:#fff}h2{font-size:1.15em;margin:1.4em 0 .4em;color:#fff}ul{padding-left:1.2em}li{margin:0 0 .6em}small{color:#aabbd2}.go{display:inline-block;margin:.6em .4em .6em 0;padding:8px 14px;border-radius:999px;background:#d6bd80;color:#15233b;font-weight:700;text-decoration:none}.sc{font-size:2em;font-weight:800;margin:.2em 0;color:#fff}.t{overflow-x:auto}table{border-collapse:collapse;width:100%;font-size:.94em}td,th{padding:6px;text-align:center;border-bottom:1px solid #33456a}td:nth-child(2),th:nth-child(2){text-align:left}.me td{background:#22355a;font-weight:700}dt{color:#aabbd2}dd{margin:0 0 .4em}.l a{display:inline-block;margin:0 10px 6px 0}@media(prefers-color-scheme:light){body{background:#f6f4ee;color:#172b4d}h1,h2,.sc{color:#172b4d}a{color:#19385f}small,dt{color:#465773}.go{background:#19385f;color:#fff}td,th{border-color:#d9d5c8}.me td{background:#e9e4d4}}`;
// __MOD__-un yeri (ilk 200 bayt, xəbər mətnindən əvvəl): səhifənin dəyişmə vaxtı (sitemap-ın lastmod-u, xeber/gun/ səhifələri kimi).
const STAMP = /<meta name="dcterms\.modified" content="([^"]*)" \/>/;
const stampTag = at => `<meta name="dcterms.modified" content="${at}" />`;
function frame({ rel, title, desc, h1, crumbs, ld = [], body, data }, at) {
  const url = SITE + rel, all = [["8ULDUZ", SITE], ["İdman", `${SITE}bolme/idman/`], ...crumbs];
  const list = { "@context": "https://schema.org", "@type": "BreadcrumbList", itemListElement: [...all, [h1, url]].map(([name, item], i) => ({ "@type": "ListItem", position: i + 1, name, item })) };
  return `<!doctype html>
<html lang="az">
<head>
<meta charset="UTF-8" />
${stampTag(at)}
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<meta http-equiv="Content-Security-Policy" content="${CSP}" />
<title>${esc(title)} — 8ulduz</title>
<meta name="description" content="${esc(desc)}" />
<link rel="canonical" href="${url}" />
<meta name="theme-color" content="#15233b" />
<meta property="og:type" content="website" /><meta property="og:site_name" content="8ulduz" /><meta property="og:title" content="${esc(title)}" />
<meta property="og:description" content="${esc(desc)}" /><meta property="og:url" content="${url}" /><meta property="og:image" content="${SITE}assets/og-default.png" />
<meta property="og:locale" content="az_AZ" />
<link rel="icon" href="${SITE}assets/icon-192.png" sizes="192x192" />
${[list, ...ld].map(o => `<script type="application/ld+json">${json(o)}</script>`).join("\n")}
<style>${CSS}</style>
</head>
<body><main>
<p>${all.map(([name, href]) => `<a href="${href}">${esc(name)}</a>`).join(" › ")}</p>
<h1>${esc(h1)}</h1>
${body}
<p><a href="${SITE}idman/komanda/">Bütün komandalar və liqalar</a> · <a href="${SITE}bolme/idman/">İdman xəbərləri</a> · <a href="${SITE}">8ULDUZ — bütün xəbərlər</a></p>
</main>${data ? `\n<script type="application/json" id="xeber">${json(data)}</script>` : ""}
</body>
</html>
`;
}

// ------------------------------------------------------------------ məlumat
// Eyni klub iki mənbədə iki açarla gələ bilər («ac-milan» Seriya A-da, «milan» Avropa Liqasında): səhifəsi birdir. Eyni klub: loqosu eyni
// fayldır, adında ortaq söz var (4+ hərf), heç bir yarışda birlikdə deyil və o loqo yalnız ikisindədir (ümumi yer tutucu şəkil klubları
// birləşdirməsin). Əsas açar əvvəldən tanınandır (səhifəsi var), ikisi də yenidirsə siyahıda birinci gələn yarışdakı. Milli komandalara aid deyil:
// açarları bizimdir, loqoları qarışıqdır.
const TYPE = new Set(["fc", "cf", "afc", "fk", "sk", "kv", "kaa", "krc"]); // «KAA Gent» = «Gent», «DC United» = «D.C. United»
const plain = s => urlSlug(s).split("-").filter(w => !TYPE.has(w)).join("");
const nameWords = s => new Set(urlSlug(s).split("-").filter(w => w.length > 3));
const common = (a, b) => { const w = nameWords(a); return [...nameWords(b)].some(x => w.has(x)); };
const nested = (a, b) => { const x = nameWords(a), y = nameWords(b), [s, l] = x.size < y.size ? [x, y] : [y, x]; return s.size > 0 && [...s].every(w => l.has(w)); };
function aliases(docs, mem = {}) {
  const crest = new Map(), where = new Map(), out = new Map();
  for (const { l, doc, kind } of docs) if (kind !== "nat") for (const [slug, t] of Object.entries(doc.teams)) {
    const key = `${kind}/${slug}`, file = String(t?.logo || "").split("/").pop().replace(/^\d+px-/, "");
    if (!where.has(key)) where.set(key, { slug, name: String(t?.name || ""), leagues: new Set() });
    where.get(key).leagues.add(l.id);
    if (file) { const c = `${kind}/${file}`; if (!crest.has(c)) crest.set(c, new Set()); crest.get(c).add(key); }
  }
  const apart = (x, y) => ![...x.leagues].some(id => y.leagues.has(id)), known = k => !!mem.crest?.[k] && !mem.same?.[k];
  for (const keys of crest.values()) {
    if (keys.size !== 2) continue;
    let [a, b] = [...keys];
    if (known(b) && !known(a)) [a, b] = [b, a]; // mənbə açarı əvvəlcə liqa faylında dəyişib: indekslənmiş ünvan köhnə açardadır
    const x = where.get(a), y = where.get(b);
    if (apart(x, y) && common(x.name, y.name)) out.set(b, x.slug);
  }
  // Loqosuz kubok klubu öz ölkəsinin liqasındakı klubdur: adları klub növü qısaltmasından başqa eynidir («KAA Gent» — «Gent»).
  for (const { l, doc, kind } of docs) {
    const home = /-kuboku$/.test(l.id) && docs.find(d => d.l.id === l.id.replace(/-kuboku$/, "") && d.kind === kind);
    if (home) for (const [slug, t] of Object.entries(doc.teams)) {
      const key = `${kind}/${slug}`, x = where.get(key);
      if (t?.logo || home.doc.teams[slug] || [...x.leagues].some(id => id !== l.id) || out.has(key)) continue;
      const twins = Object.keys(home.doc.teams).filter(s => plain(home.doc.teams[s]?.name) === plain(t?.name));
      if (twins.length === 1 && plain(t?.name) && apart(x, where.get(`${kind}/${twins[0]}`))) out.set(key, twins[0]);
    }
  }
  // Yaddaş (adlar.json): əvvəl birləşdirilmiş iki açar liqalardan birinin faylı oxunmayanda da birdir. Mənbə klubun açarını dəyişəndə (loqosu
  // eyni, köhnə açar heç yerdə yoxdur, adda ortaq söz var) ünvan köhnə açarla qalır: indekslənmiş səhifə 404 olmur.
  const crests = {};
  for (const [c, keys] of crest) for (const k of keys) crests[k] = c;
  out.drop = [];
  for (const [key, slug] of Object.entries(mem.same || {})) {
    const main = `${key.split("/")[0]}/${slug}`, a = where.get(key), b = where.get(main);
    // Səhv birləşmə (iki klubun loqosu bir müddət eyni ümumi şəkil olub): loqoları ayrılıb, adları da ayrıdır — yaddaşdan çıxır.
    if (a && b && crests[key] && crests[main] && crests[key] !== crests[main] && !nested(a.name, b.name)) { out.drop.push(key); continue; }
    if (a && !out.has(key) && !(b && !apart(a, b))) out.set(key, slug);
  }
  const taken = new Set([...out].map(([k, s]) => `${k.split("/")[0]}/${s}`));
  for (const [key, x] of where) {
    if (out.has(key) || taken.has(key) || mem.crest?.[key] || !crests[key] || crest.get(crests[key]).size !== 1) continue;
    const was = Object.keys(mem.crest || {}).filter(k => mem.crest[k] === crests[key] && !where.has(k));
    if (was.length === 1 && common(was[0].split("/")[1], `${x.slug} ${x.name}`)) out.set(key, was[0].split("/")[1]);
  }
  out.crest = { ...mem.crest, ...crests };
  return out;
}
function rename(doc, kind, map) {
  const to = s => map.get(`${kind}/${s}`) || s;
  if (!Object.keys(doc.teams).some(s => to(s) !== s)) return doc;
  return { ...doc, orig: new Map(Object.keys(doc.teams).map(s => [to(s), s])), teams: Object.fromEntries(Object.entries(doc.teams).map(([s, x]) => [to(s), x])), groups: (doc.groups || []).map(g => ({ ...g, rows: (g.rows || []).map(r => ({ ...r, team: to(r.team) })) })),
    games: (doc.games || []).map(g => ({ ...g, home: to(g.home), away: to(g.away), app: [g.home, g.away] })) };
}

const NAMES = "idman/komanda/adlar.json"; // { same: { açar: əsas slug }, crest: { açar: loqo faylı } }
// Bütün yarışlar bir modeldə. Əvəzedicilər liqası götürülmür: komanda əsas liqasının səhifəsindədir.
function load(root, now = Date.now(), learned = {}) {
  const dir = path.join(root, "data/futbol"), index = readJson(path.join(dir, "index.json"));
  if (!Array.isArray(index?.leagues) || !index.leagues.length) throw new Error("data/futbol/index.json oxunmadı");
  const leagues = [], broken = [], docs = [];
  for (const l of index.leagues) {
    if (l.reserve || !SAFE.test(l.id || "")) continue;
    const doc = readJson(path.join(dir, l.id + ".json"));
    if (!doc?.teams || !Object.keys(doc.teams).length || !Array.isArray(doc.games || [])) { broken.push(l); continue; }
    docs.push({ l, doc, kind: kindOf({ ...l, sport: l.sport || doc.sport }) });
  }
  const stored = readJson(path.join(root, NAMES)) || {}, memory = { ...stored, same: { ...stored.same, ...learned } }, same = aliases(docs, memory);
  for (const key of same.drop) delete memory.same[key];
  for (const { l, doc: raw, kind } of docs) {
    const doc = rename(raw, kind, same);
    // Cədvəl yalnız oyun oynanandan sonra cədvəldir (Kubokun və Asiya Kubokunun faylında sıfır sətirlər var).
    const groups = (doc.groups || []).filter(g => (g.rows || []).some(r => r.p > 0));
    leagues.push({ id: l.id, doc, kind, groups, cup: !!l.cup, az: doc.source === "pfl.az", name: String(doc.name || l.name), season: seasonOf(doc) });
  }
  const teams = new Map(); // "fb/qarabag" -> { kind, slug, name, leagues: [], games: [{ g, l, k }] }
  for (const l of leagues) {
    for (const [slug, t] of Object.entries(l.doc.teams)) {
      const key = `${l.kind}/${slug}`;
      if (!urlSlug(slug) || !t?.name) continue;
      if (!teams.has(key)) teams.set(key, { key, kind: l.kind, slug, name: String(t.name), leagues: [], games: [], home: null });
      const x = teams.get(key);
      x.leagues.push(l);
      if (!x.home) for (const g of l.groups) { const row = g.rows.find(r => r.team === slug); if (row && !l.cup) { x.home = { l, group: g, row }; break; } }
    }
    // Oyunlar: ünvan ev sahibi, qonaq və mövsümdür. Eyni cüt mövsümdə ikinci dəfə (üç dövrəli liqa) «-2» alır; sıra turladır, tarix dəyişəndə pozulmur.
    const seen = new Map(), within = span(l.kind, l.season), tur = g => /^\d+$/.test(g.round || "") ? Number(g.round) : 0;
    l.games = (l.doc.games || []).filter(g => g?.home && g.away && l.doc.teams[g.home]?.name && l.doc.teams[g.away]?.name).map(g => { const k = kick(g); return { g: settled(g, k, l.kind, now, l.cup), l, k }; })
      // Mövsümdən kənar tarix: oynanmış oyun keçən mövsümündür (fayl yeni mövsümə keçəndə köhnə oyunları daşıya bilər), oynanmamışın tarixi səhv yazılıb.
      .filter(x => !x.k || within(x.k.t) || !x.g.played).map(x => x.k && !within(x.k.t) ? { ...x, k: null } : x);
    // Təxirə salınan oyun yeni sətirlə verilibsə köhnə sətir götürülmür: oyun birdir, ünvanı da bir.
    const pair = x => `${x.g.home}~${x.g.away}~${x.g.round || ""}`, live = new Set(l.games.filter(x => x.g.state !== "off").map(pair));
    l.games = l.games.filter(x => x.g.state !== "off" || !live.has(pair(x))).sort((a, b) => tur(a.g) - tur(b.g) || (a.k?.t ?? Infinity) - (b.k?.t ?? Infinity));
    if (l.kind !== "nat") provisional(l.games);
    for (const x of l.games) {
      const base = `${urlSlug(x.g.home)}-${urlSlug(x.g.away)}-${urlSlug(l.season)}`, n = (seen.get(base) || 0) + 1;
      seen.set(base, n);
      x.rel = `idman/oyun/${l.id}/${base}${n > 1 ? "-" + n : ""}/`;
    }
    l.games.sort((a, b) => (a.k?.t ?? Infinity) - (b.k?.t ?? Infinity) || a.rel.localeCompare(b.rel));
    for (const x of l.games) for (const s of [x.g.home, x.g.away]) teams.get(`${l.kind}/${s}`)?.games.push(x);
  }
  for (const t of teams.values()) t.games.sort((a, b) => (a.k?.t ?? Infinity) - (b.k?.t ?? Infinity) || a.rel.localeCompare(b.rel));
  // Millinin səhifəsi son (və ya növbəti) oyununun yarışı ilə açılır: bitmiş Dünya Çempionatı siyahıda Millətlər Liqasından əvvəldir.
  for (const t of teams.values()) if (t.kind === "nat") {
    const last = l => Math.max(0, ...t.games.filter(x => x.l === l && x.k).map(x => x.k.t));
    t.leagues.sort((a, b) => last(b) - last(a));
    const l = t.leagues[0], group = l.groups.find(g => g.rows.some(r => r.team === t.slug));
    t.home = group ? { l, group, row: group.rows.find(r => r.team === t.slug) } : null;
  }
  for (const [key, slug] of same) { const t = teams.get(`${key.split("/")[0]}/${slug}`); if (t) (t.also ||= []).push(key.split("/")[1]); }
  return { index, leagues, broken, teams, same, memory };
}

const scored = g => g.played && g.hs != null && g.as != null;
const seasonText = l => l.season && !l.name.includes(l.season) ? `, ${l.season}` : ""; // «Dünya Çempionatı 2026» adında mövsüm var
const nameIn = (l, slug) => String(l.doc.teams[slug]?.name || slug);

// Tətbiqin qaydaları: komanda.js (xəbər seçimi, forma) və app.js-in bir neçə funksiyası.
async function loadRules(root, app) {
  const src = fs.readFileSync(path.join(root, "assets/komanda.js"), "utf8");
  // data: ünvanı modul kimi hər Node versiyasında açılır (repoda package.json yoxdur). komanda.js faylları özü yalnız çəkilişdə oxuyur.
  const km = await import("data:text/javascript;base64," + Buffer.from(src).toString("base64"));
  return { newsFinder: rows => finder(km, app, rows), resultOf: km.resultOf, ordinal: app.ordTur };
}
function finder(km, app, rows) {
  const had = globalThis.document;
  if (!had) globalThis.document = { addEventListener() {} }; // mountTeam səhifənin düymələrini dinləyir
  try {
    return km.mountTeam({ S: { data: { articles: rows } }, decode: app.decode, clubMatches: app.clubMatches, byDate: app.byDate, topics: sportTeams(app),
      withArchive: (_c, list) => list, loadArchive() {} });
  } finally { if (!had) delete globalThis.document; }
}

// ------------------------------------------------------------------ hissələr
function tools(model, sets, rules, now) {
  const { ordinal } = rules;
  const link = (rel, text) => sets.pages.has(rel) ? `<a href="${SITE}${rel}">${esc(text)}</a>` : esc(text);
  const team = (l, slug, text) => link(teamPath(l.kind, slug), text ?? nameIn(l, slug));
  const LEG = { ilk: "birinci oyun", cavab: "cavab oyunu" }; // pfl.az kuboku: «1/4 ilk»
  const round = g => !g.round ? "" : /^\d+$/.test(g.round) ? `${ordinal(g.round)} tur` : String(g.round).replace(/^(1\/\d+) (ilk|cavab)$/, (_, r, leg) => `${r} final, ${LEG[leg]}`);
  // Uzaq oyunun saatı hələ dəqiqləşməyib (liqalar təxmini saat yazır): yalnız tarix göstərilir.
  const when = x => !x.k ? "Vaxtı elan olunmayıb" : softText(x.k) + (x.k.time && x.k.t < now + AHEAD_D * DAY ? `, ${timeText(x.k.t)}` : "");
  const score = g => scored(g) ? `${g.hs}:${g.as}${g.pen ? ` (penaltilər ${g.pen})` : ""}` : "";
  const status = x => scored(x.g) ? "Bitib" : x.g.state === "off" ? off(x.g)[0] : !x.k || !begun(x.k, now) ? "Qarşıdadır" : now - x.k.t > WAIT_D * DAY ? "Nəticə məlum deyil" : "Nəticə gözlənilir";
  const line = (x, comp) => { // siyahının sətri: oyunun səhifəsi varsa ora aparır
    const text = `${nameIn(x.l, x.g.home)} — ${nameIn(x.l, x.g.away)}${scored(x.g) ? ` ${score(x.g)}` : ""}`, note = scored(x.g) || status(x) === "Qarşıdadır" ? "" : status(x);
    return `<li>${link(x.rel, text)} <small>${esc([when(x), comp ? x.l.name : "", round(x.g), note].filter(Boolean).join(" · "))}</small></li>`;
  };
  const list = (xs, comp) => `<ul>${xs.map(x => line(x, comp)).join("")}</ul>`;
  // Siyahının həddindən kənarda qalan oyunun səhifəsi varsa yenə yazılır: keçidi olmayan səhifə qalmasın.
  const cap = (xs, n) => xs.filter((x, i) => i < n || sets.pages.has(x.rel));
  const ahead = xs => xs.filter(x => x.k && !scored(x.g) && x.g.state !== "off" && !begun(x.k, now));
  const wait = xs => xs.filter(x => x.k && !scored(x.g) && (x.g.state === "off" ? now - x.k.t < PAST_D * DAY || sets.pages.has(x.rel) : begun(x.k, now) && (now - x.k.t < WAIT_D * DAY || sets.pages.has(x.rel))));
  // Qarşıdakı oyunlar: nəticəsi gözlənilən və bu həftə təxirə salınan əvvəldə, köhnə təxirə salınan sonda.
  const soon = (xs, next) => { const w = wait(xs), old = x => now - x.k.t > OFF_D * DAY; return [...w.filter(x => !old(x)), ...next, ...w.filter(old)]; };
  function table(l, group, me = "") {
    const bb = l.kind === "bb", head = bb ? ["#", "Komanda", "O", "Q", "M", "%"] : ["#", "Komanda", "O", "Q", "H", "M", "Qol", "Xal"];
    const rows = group.rows.map(r => `<tr${r.team === me ? ' class="me"' : ""}><td>${esc(r.pos)}</td><td>${team(l, r.team)}</td>` +
      (bb ? [r.p, r.w, r.l, (Number(r.pct || 0) * 100).toFixed(1)] : [r.p, r.w, r.d, r.l, `${r.gf}:${r.ga}`, r.pts]).map(v => `<td>${esc(v)}</td>`).join("") + "</tr>").join("");
    return `<div class="t"><table><thead><tr>${head.map(h => `<th>${h}</th>`).join("")}</tr></thead><tbody>${rows}</tbody></table></div>`;
  }
  // Saatsız tarix (g.day: NBA, saatı yazılmayan oyun) mənbədəki yerli tarixdir, Bakıda növbəti gün ola bilər: Bakı vaxtı kimi təqdim olunmur.
  function clock(ls) {
    const xs = ls.flatMap(l => l.games).filter(x => x.k);
    return `${xs.some(x => x.k.time) ? " Vaxtlar Bakı vaxtıdır." : ""}${xs.some(x => x.g.day) ? ` ${ls.some(l => l.id === "nba") ? "NBA oyunlarının" : "Saatsız oyunların"} tarixi oyunun keçirildiyi yerin vaxtı ilədir, Bakıda növbəti günə düşə bilər.` : ""}`;
  }
  // Mənbə qeydi (lisenziyanın tələbi; komanda.js source() ilə eyni sahələr).
  function source(ls) {
    const out = new Map();
    for (const { doc } of ls) {
      const src = String(doc.source || "");
      if (!src) continue;
      const a = (url, text) => /^https:\/\//.test(url || "") ? `<a href="${esc(url)}" rel="noopener">${esc(text)}</a>` : esc(text);
      if (!out.has(src)) out.set(src, src === "pfl.az" ? a("https://pfl.az/", src) : a(doc.source_url || doc.url, src) + (/^Vikipediya/.test(src) ? ` (${a("https://creativecommons.org/licenses/by-sa/4.0/", "CC BY-SA 4.0")})` : ""));
    }
    return out.size ? `<p><small>Mənbə: ${[...out.values()].join(", ")}.${clock(ls)}</small></p>` : "";
  }
  const standing = (l, r) => l.kind === "bb" ? `${ordinal(r.pos)} yer, ${r.p} oyunda ${r.w} qələbə, ${r.l} məğlubiyyət`
    : `${ordinal(r.pos)} yer, ${r.pts} xal (${r.p} oyun: ${r.w} qələbə, ${r.d} heç-heçə, ${r.l} məğlubiyyət)`;
  return { link, team, round, when, score, status, line, list, cap, ahead, soon, table, source, clock, standing };
}

// Mənbənin «oyun olmadı» sətri: təxirə salınıb, ləğv edilib və ya yarımçıq qalıb (updater.py tsdb_games, milli.cjs: g.why).
const OFF = { canc: ["Ləğv edilib", "EventCancelled"], abd: ["Yarımçıq dayandırılıb", ""] }, off = g => OFF[g.why] || ["Təxirə salınıb", "EventPostponed"];
const played = xs => xs.filter(x => scored(x.g) && x.k);
const appLink = (hash, text) => `<a class="go" href="${SITE}#/komanda/${hash}">${esc(text)}</a>`;

const words = xs => { const a = xs.filter(Boolean); return a.length > 1 ? `${a.slice(0, -1).join(", ")} və ${a.at(-1)}` : a.join(""); };
const upper = s => s.slice(0, 1).toLocaleUpperCase("az") + s.slice(1);
function teamPage(t, items, stories, topic, u) {
  const name = t.kind === "nat" ? `${t.name} millisi` : t.kind === "bb" ? `${t.name} (basketbol)` : t.name, rel = teamPath(t.kind, t.slug), first = t.home?.l || t.leagues[0];
  const done = played(t.games).reverse(), ahead = u.ahead(t.games), coming = u.soon(t.games, u.cap(ahead, NEXT));
  const where = t.leagues.map(l => { for (const g of l.groups) { const r = g.rows.find(y => y.team === t.slug); if (r && r.p) return `<li>${u.link(leaguePath(l.id), l.name)}: ${esc(u.standing(l, r))}</li>`; } return `<li>${u.link(leaguePath(l.id), l.name)}</li>`; }).join("");
  const next = ahead[0], last = done[0], what = words(["oyunlar", done.length && "nəticələr", t.home && "cədvəl"]);
  const desc = `${name}: ${[last && `son oyun ${nameIn(last.l, last.g.home)} — ${nameIn(last.l, last.g.away)} ${u.score(last.g)}`, next && `növbəti oyun ${u.when(next)}, ${nameIn(next.l, next.g.home)} — ${nameIn(next.l, next.g.away)}`].filter(Boolean).join("; ") || "oyunlar"}. ${upper(words([t.home && "cədvəl", done.length && "nəticələr", "oyun təqvimi", items.length && "xəbərlər"]))}.`;
  const href = i => stories[i.i] ? `${SITE}xeber/${i.i}/` : i.i ? `${SITE}#/xeber/${encodeURIComponent(i.i)}?b=idman` : i.u;
  const body = `<p>${esc(first.name + seasonText(first))}. Səhifə hər oyundan sonra yenilənir.</p>
${appLink(`${first.id}/${encodeURIComponent(first.doc.orig?.get(t.slug) || t.slug)}`, "Canlı hesab saytda")}${topic ? `<a class="go" href="${SITE}idman/${topic}/">${esc(t.name)} xəbərləri: son 30 gün</a>` : ""}
<h2>Yarışlar</h2><ul>${where}</ul>
<h2>Qarşıdakı oyunlar</h2>${coming.length ? u.list(coming, true) : "<p>Növbəti oyun hələ elan olunmayıb.</p>"}
${done.length ? `<h2>Nəticələr</h2>${u.list(u.cap(done, RESULTS), true)}` : ""}
${t.home ? `<h2>${esc(t.home.l.name)}: turnir cədvəli${t.home.group.name && t.home.l.groups.length > 1 ? ` (${esc(t.home.group.name)})` : ""}</h2>${u.table(t.home.l, t.home.group, t.slug)}` : ""}
${items.length ? `<h2>Xəbərlər</h2><ul>${items.map(i => `<li><a href="${esc(href(i))}">${esc(i.t)}</a> <small>${esc([i.s, i.d && dateText(Date.parse(i.d))].filter(Boolean).join(" · "))}</small></li>`).join("")}</ul>` : ""}
${u.source(t.leagues)}`;
  const ld = { "@context": "https://schema.org", "@type": "SportsTeam", name, sport: t.kind === "bb" ? "Basketball" : "Soccer", url: SITE + rel,
    memberOf: t.leagues.map(l => ({ "@type": "SportsOrganization", name: l.name, url: SITE + leaguePath(l.id) })) };
  return { rel, title: `${name}: ${what}${first.season ? ` ${first.season}` : ""}`, desc, h1: `${name}: ${what}`, crumbs: [[first.name, SITE + leaguePath(first.id)]], ld: [ld], body, data: { items } };
}

const EVENT = { g: "qol", p: "qol, penalti", o: "öz qapısına qol", y: "sarı vərəqə", r: "qırmızı vərəqə" };
const EVENTS = /<h2>Oyunun gedişi<\/h2>.*$/m;
function gamePage(x, model, u, rules, was = "", now = Date.now()) {
  const { g, l, k } = x, a = nameIn(l, g.home), b = nameIn(l, g.away), sc = u.score(g), round = u.round(g), st = u.status(x);
  const teams = [[g.home, a], [g.away, b]], time = k?.time ? `, ${timeText(k.t)}` : "", day = k ? softText(k) : "";
  // Yalnız bu oyundan əvvəlki oyunlar: oynanmış oyunun səhifəsi sonrakı turlarda dəyişmir (repo tarixçəsi şişmir).
  const before = slug => played(model.teams.get(`${l.kind}/${slug}`)?.games || []).filter(y => y !== x && y.k.t < (k?.t ?? now));
  const form = teams.map(([slug, name]) => { const xs = before(slug).slice(-5).reverse(); return xs.length ? `<h3>${u.team(l, slug, name)}</h3><ul>${xs.map(y => { const r = rules.resultOf(y.g, slug); return `<li>${esc(`${nameIn(y.l, y.g.home)} — ${nameIn(y.l, y.g.away)} ${u.score(y.g)}`)} <small>${esc(`${r === "w" ? "qələbə" : r === "l" ? "məğlubiyyət" : "heç-heçə"} · ${dateText(y.k.t)} · ${y.l.name}`)}</small></li>`; }).join("")}</ul>` : ""; }).join("");
  const h2h = before(g.home).filter(y => y.g.home === g.away || y.g.away === g.away).reverse();
  const rows = scored(g) ? [] : teams.map(([slug, name]) => { for (const gr of l.groups) { const r = gr.rows.find(y => y.team === slug); if (r?.p) return `<li>${esc(name)}: ${esc(u.standing(l, r))}</li>`; } return ""; }).filter(Boolean);
  const goals = (g.ev || []).filter(e => /^[gpo]$/.test(e[1])).length, list = !sc ? "" : (g.ev || []).filter(e => EVENT[e[1]]).map(e => `<li>${e[0] ? `${esc(e[0])}′ ` : ""}${esc(e[3])} <small>${EVENT[e[1]]} · ${esc(e[2] === 0 ? a : b)}</small></li>`).join("");
  // Mənbə hadisələri 30 gün saxlayır (updater.py EV_STORE_DAYS), səhifə 60 gün və ya mövsüm boyu qalır: hesab eynidirsə yazılmış siyahı itmir.
  const kept = !list && sc && was.includes(`<p class="sc">${esc(sc)}</p>`) ? EVENTS.exec(was)?.[0] || "" : "";
  const events = list ? `<h2>Oyunun gedişi</h2><ul>${list}</ul>${goals === Number(g.hs) + Number(g.as) ? "" : "<p><small>Mənbədəki qol siyahısı hesabla tam uyğun gəlmir.</small></p>"}` : kept;
  const info = [["Yarış", u.link(leaguePath(l.id), l.name) + esc(seasonText(l))], round && ["Mərhələ", esc(round)], ["Tarix", !k ? "elan olunmayıb" : `<time datetime="${bakuIso(k.t, k.time)}">${esc(day + (k.time ? `, saat ${timeText(k.t)} (Bakı vaxtı)` : ", saatı elan olunmayıb"))}</time>`],
    g.stadium && ["Stadion", esc(g.stadium)], ["Vəziyyət", st]].filter(Boolean);
  const hash = `${l.id}/oyun/${encodeURIComponent(`${(g.app || [g.home, g.away]).join("~")}~${String(g.date || "").slice(0, 10).replace(/-/g, "")}`)}`; // oyunlar.js gid() ilə eyni
  const h1 = `${a} — ${b}${sc ? ` ${sc}` : ""}`;
  const body = `<p class="sc">${esc(sc || (g.state === "off" ? st : !k ? "Vaxtı elan olunmayıb" : k.time ? timeText(k.t) : day))}</p>
<dl>${info.map(([n, v]) => `<dt>${n}</dt><dd>${v}</dd>`).join("")}</dl>
${appLink(hash, sc ? "Oyunun tam səhifəsi saytda" : "Canlı hesab saytda")}
<p class="l">${teams.map(([slug, name]) => u.team(l, slug, name)).join(" · ")}</p>
${events}
${rows.length ? `<h2>Cədvəldə</h2><ul>${rows.join("")}</ul>` : ""}
${form ? `<h2>Oyundan əvvəlki son nəticələr</h2>${form}` : ""}
${h2h.length ? `<h2>Bu mövsüm əvvəlki görüşlər</h2><ul>${h2h.map(y => `<li>${esc(`${nameIn(y.l, y.g.home)} — ${nameIn(y.l, y.g.away)} ${u.score(y.g)}`)} <small>${esc(`${dateText(y.k.t)} · ${y.l.name}`)}</small></li>`).join("")}</ul>` : ""}
${u.source([l])}`;
  const side = ([slug, name]) => ({ "@type": "SportsTeam", name, ...(u.has(teamPath(l.kind, slug)) ? { url: SITE + teamPath(l.kind, slug) } : {}) });
  const status = g.state === "off" ? off(g)[1] : "EventScheduled", has = words([/<small>(?:qol|öz qapısına qol)/.test(events) && "qollar", form && "son nəticələr", h2h.length && "əvvəlki görüşlər", rows.length && "cədvəldəki yer"]);
  const ld = { "@context": "https://schema.org", "@type": "SportsEvent", name: `${a} — ${b}`, url: SITE + x.rel, startDate: k && bakuIso(k.t, k.time), sport: l.kind === "bb" ? "Basketball" : "Soccer",
    ...(status ? { eventStatus: `https://schema.org/${status}` } : {}), homeTeam: side(teams[0]), awayTeam: side(teams[1]),
    superEvent: { "@type": "EventSeries", name: `${l.name}${seasonText(l).slice(1)}`, url: SITE + leaguePath(l.id) }, ...(g.stadium ? { location: { "@type": "Place", name: String(g.stadium) } } : {}) };
  return { rel: x.rel, h1, crumbs: [[l.name, SITE + leaguePath(l.id)]], ld: k && !k.soft ? [ld] : [], body, // tarixi dəqiq olmayan oyun hadisə kimi elan edilmir
    title: sc ? `${a} — ${b} ${sc}, ${day}` : g.state === "off" ? `${a} — ${b}: oyun ${st.toLocaleLowerCase("az")}` : `${a} — ${b}: ${k ? day + time : l.name}`,
    desc: `${a} — ${b}${sc ? `, hesab ${sc}` : ""}. ${l.name}${round ? `, ${round}` : ""}${k ? `, ${day}${time}` : ""}${g.stadium ? `, ${g.stadium}` : ""}.${has ? ` ${upper(has)}.` : ""}` };
}

function leaguePage(l, u) {
  const done = played(l.games).reverse().slice(0, 20), ahead = u.soon(l.games, u.ahead(l.games).slice(0, 20));
  const teams = Object.keys(l.doc.teams).filter(s => urlSlug(s) && l.doc.teams[s]?.name).sort((a, b) => nameIn(l, a).localeCompare(nameIn(l, b), "az")), own = teams.filter(s => u.has(teamPath(l.kind, s)));
  const tables = l.groups.map(g => `${l.groups.length > 1 && g.name ? `<h3>${esc(g.name)}</h3>` : ""}${u.table(l, g)}`).join("");
  const has = [tables && "turnir cədvəli", done.length && "nəticələr", ahead.length && "qarşıdakı oyunlar"].filter(Boolean).join(", ") || "komandalar";
  const season = l.season && !l.name.includes(l.season) ? l.season : "", sep = l.name.includes(":") ? " —" : ":";
  const body = `<p>${esc(l.name)}${season ? `, ${esc(season)}` : ""}${sep} ${esc(has)}.</p>
${appLink(l.id, "Canlı hesab saytda")}
${tables ? `<h2>Turnir cədvəli</h2>${tables}` : ""}
${ahead.length ? `<h2>Qarşıdakı oyunlar</h2>${u.list(ahead)}` : ""}
${done.length ? `<h2>Son nəticələr</h2>${u.list(done)}` : ""}
${own.length ? `<h2>Komandalar</h2><p class="l">${own.map(s => u.team(l, s)).join(" ")}</p>` : ""}
${u.source([l])}`;
  return { rel: leaguePath(l.id), title: `${l.name}${season ? ` ${season}` : ""}${sep} ${has}`, h1: `${l.name}${sep} ${has}`, crumbs: [["Komandalar və liqalar", `${SITE}idman/komanda/`]], body,
    desc: `${l.name}${season ? `, ${season}` : ""}${sep} ${has}.${u.clock([l])}` };
}

const HUB = "idman/komanda/";
function hubPage(leagues, u) {
  const part = l => { const own = Object.keys(l.doc.teams).filter(s => u.has(teamPath(l.kind, s))).sort((a, b) => nameIn(l, a).localeCompare(nameIn(l, b), "az")); return `<h2>${u.link(leaguePath(l.id), l.name)}</h2>${own.length && !l.cup ? `<p class="l">${own.map(s => u.team(l, s)).join(" ")}</p>` : ""}`; };
  return { rel: HUB, title: "Komandalar və liqalar: oyunlar, nəticələr, cədvəllər", h1: "Komandalar və liqalar", crumbs: [], body: `<p>Hər liqanın cədvəli və oyunları, hər komandanın təqvimi, nəticələri və xəbərləri.</p>\n${leagues.map(part).join("\n")}`,
    desc: "Azərbaycan və dünya liqalarının komandaları: təqvim, nəticələr, turnir cədvəli və xəbərlər bir yerdə." };
}

// ------------------------------------------------------------------ yazılış
const unent = s => { const m = { amp: "&", lt: "<", gt: ">", quot: "\"", apos: "'", nbsp: " " }; return String(s ?? "").replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (all, e) => e[0] === "#" ? (n => n > 0 && n < 0x110000 ? String.fromCodePoint(n) : all)(/x/i.test(e[1]) ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10)) : m[e.toLowerCase()] ?? all); };
const toItem = a => ({ i: a.id || "", t: unent(a.title).replace(/<[^>]+>/g, "").trim(), u: a.sourceUrl, s: unent(a.source || ""), d: a.publishedAt || "" });
const asRow = i => ({ id: i?.i, title: i?.t, summary: "", source: i?.s, sourceUrl: i?.u, category: "idman", publishedAt: i?.d });

function newsRows(root, app, urls) { // urls: fayllardakı bütün ünvanlar, qaydadan keçməyənlər də
  const rows = new Map();
  for (const f of ["data/news.json", "data/arxiv/idman.json"]) for (const a of readJson(path.join(root, f))?.articles || []) {
    if (a?.sourceUrl) urls.add(a.sourceUrl);
    // Səhifə azərbaycancadır: xarici dilli başlıq (lentdə idman mənbələri ruscadır) buraya düşmür. Qırmızı xətt 2: qayda topics.cjs ilə eynidir.
    if (a?.category === "idman" && (a.lang || "az") === "az" && a.sourceUrl && a.title && !rows.has(a.sourceUrl) && !app.policyViolation(a)) rows.set(a.sourceUrl, a);
  }
  return [...rows.values()];
}

const dayOf = page => /<time datetime="([^"]+)"/.exec(page)?.[1] || "";
// Məlumatı daha gəlməyən səhifə: silinmiş səhifəyə keçid mətnə çevrilir. Hesabı yazılmamış oyun faylda yoxdursa (left), «qarşıdadır» demir.
function tidy(page, pages, left) {
  let out = page.replace(/<a href="https:\/\/8ulduz\.az\/(idman\/(?:komanda|oyun|liqa)\/[^"]*)">(.*?)<\/a>/g, (all, rel, text) => pages.has(rel) ? all : text);
  const h1 = /<h1>(.*?)<\/h1>/.exec(out)?.[1] || "";
  if (!left || / \d+:\d+(?: \(.*)?$/.test(h1)) return out; // hesabı yazılıb
  const put = (a, z, text) => { const i = out.indexOf(a), j = i < 0 ? -1 : out.indexOf(z, i + a.length); if (j >= 0) out = out.slice(0, i + a.length) + text + out.slice(j); };
  put(`<title>${h1}: `, " — 8ulduz</title>", "oyun cədvəldən çıxarılıb");
  put(`<meta property="og:title" content="${h1}: `, "\"", "oyun cədvəldən çıxarılıb");
  put("<p class=\"sc\">", "</p>", "Cədvəldən çıxarılıb");
  put("<dt>Vəziyyət</dt><dd>", "</dd>", "Mənbənin cədvəlindən çıxarılıb");
  return out.replace(/<script type="application\/ld\+json">\{"@context":"https:\/\/schema\.org","@type":"SportsEvent"[\s\S]*?<\/script>\n?/, "").replace(/<a class="go"[^>]*>.*?<\/a>\n?/, "");
}
// Mənbə klubun açarını dəyişib, loqosu yoxdur və ya o da dəyişib (Fransa Kuboku: «oberlauterbach» → «us-oberlauterbach», 2026-12-22): eyni gün,
// eyni rəqib, eyni meydan — oyun həmin oyundur, adda ortaq söz var. Köhnə açar yaddaşa düşür, komandanın və oyunların ünvanı dəyişmir.
function renamed(model, old, html) {
  const out = {};
  for (const l of model.leagues) {
    if (l.kind === "nat") continue;
    const dir = `idman/oyun/${l.id}/`, tail = `-${urlSlug(l.season)}/`, have = new Set(l.games.map(x => x.rel));
    const lost = [...old].filter(r => r.startsWith(dir) && r.endsWith(tail) && !have.has(r)), fresh = lost.length ? l.games.filter(x => x.k && !old.has(x.rel)) : [];
    for (const rel of lost) {
      const pair = rel.slice(dir.length, -tail.length), day = dayOf(html(rel)).slice(0, 10), hits = new Map();
      for (const x of fresh) if (bakuIso(x.k.t) === day) {
        const h = urlSlug(x.g.home), a = urlSlug(x.g.away), [was, slug] = pair.endsWith("-" + a) ? [pair.slice(0, -a.length - 1), x.g.home] : pair.startsWith(h + "-") ? [pair.slice(h.length + 1), x.g.away] : ["", ""];
        if (was && (l.doc.orig?.get(slug) ?? slug) === slug && common(was, `${slug} ${nameIn(l, slug)}`)) hits.set(slug, was);
      }
      if (hits.size === 1) for (const [slug, was] of hits) out[`${l.kind}/${slug}`] = [...model.teams.values()].find(t => t.kind === l.kind && urlSlug(t.slug) === was)?.slug || was;
    }
  }
  return out;
}
const quoted = name => new RegExp(`(?<![\\p{L}\\p{N}.,!?…)])["«“„'‘]${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?!\\p{L})`, "iu"); // açan dırnaq: «"Kubok" Səbail rayonunda» klub deyil
const dirs = d => { try { return fs.readdirSync(d, { withFileTypes: true }).filter(e => e.isDirectory() && SAFE.test(e.name)).map(e => e.name); } catch { return []; } };
function onDisk(root) {
  const out = new Set();
  for (const kind of ["komanda", "liqa"]) for (const s of dirs(path.join(root, "idman", kind))) out.add(`idman/${kind}/${s}/`);
  for (const l of dirs(path.join(root, "idman/oyun"))) for (const s of dirs(path.join(root, "idman/oyun", l))) out.add(`idman/oyun/${l}/${s}/`);
  return out;
}

async function run(root, { now = Date.now(), app = loadApp(root), aheadD = AHEAD_D, pastD = PAST_D } = {}) {
  let model = load(root, now);
  const rules = await loadRules(root, app), stories = readJson(path.join(root, "xeber/index.json")) || {}, urls = new Set();
  const file = rel => path.join(root, rel, "index.html"), old = onDisk(root), rows = newsRows(root, app, urls), finder = rules.newsFinder(rows);
  const olds = new Map(), html = rel => { if (!olds.has(rel)) olds.set(rel, old.has(rel) || rel === HUB ? readText(file(rel)) : ""); return olds.get(rel); };
  const stampOf = rel => STAMP.exec(html(rel).slice(0, 400))?.[1] || "";
  const oldNews = rel => { try { return JSON.parse(html(rel).match(/<script type="application\/json" id="xeber">([\s\S]*?)<\/script>/)[1]).items || []; } catch { return []; } };

  const learned = renamed(model, old, html);
  if (Object.keys(learned).length) model = load(root, now, learned);

  // 1. Hansı səhifələr var. Komanda: cədvəldə yeri var və ya milli komandadır, üstəlik göstərməyə bir şey var (oyun və ya xəbər). Yaranmış səhifə
  // komanda yarışdan çıxana qədər qalır: xəbəri azalanda ünvan 404 olmasın.
  // Klubun mövzusu (idman/qarabag/, app.js SPORT_TEAMS): bir mövzu bir komandanındır, adı eyni sözlə başlayan başqa klub ona düşmür.
  const topics = {}, topicOf = new Map();
  for (const t of model.teams.values()) {
    const name = t.kind === "fb" && t.home ? finder.topicFor(t.name) : null, s = name ? slugify(name) : "";
    if (s && (!topics[s] || urlSlug(t.slug) === s)) { topics[s] = t; topicOf.set(s, t.key); }
  }
  const topicFor = t => [...topicOf].find(([, key]) => key === t.key)?.[0] || "";
  // Xəbər: tətbiqin qaydası (newsOf); mövzusu olmayan komandada üstəlik serverin etiketi (tp, movzu.py) tələb olunur. Yalnız ad sözü ilə
  // «Celtic» səhifəsinə «Boston Celtics», «Inter Club d'Escaldes»ə İnterin xəbəri düşürdü. Azərbaycan klubunun adı çox vaxt yer adıdır
  // (Qarabağ, Səbail, Şimal, Xankəndi): mətbuat klubu dırnaqda yazır, dırnaqsız ad rayonun xəbəridir.
  const newsOf = t => {
    const l = t.leagues.find(x => x.id === "avroliqa") || t.leagues[0], own = t.kind === "nat" || !!topicFor(t);
    return finder.newsOf(l.doc.teams[t.slug], l.kind === "nat" ? { ...l.doc, nat: true } : l.doc).filter(a => (own || [t.slug, ...(t.also || [])].some(s => a.tp?.includes(s))) && (!l.az || t.kind === "nat" || quoted(t.name).test(app.decode(`${a.title} ${a.summary || ""}`))));
  };
  const pages = new Set(), frozen = new Set(), left = new Set(), news = new Map(), teams = [], used = new Set([HUB]);
  for (const l of model.broken) { // faylı oxunmayan liqa: köhnə səhifələr olduğu kimi
    for (const rel of old) if (rel === leaguePath(l.id) || rel.startsWith(`idman/oyun/${l.id}/`)) frozen.add(rel);
    for (const s of l.teams || []) { const kind = kindOf(l), rel = teamPath(kind, model.same.get(`${kind}/${s}`) || model.memory.same?.[`${kind}/${s}`] || s); if (old.has(rel)) frozen.add(rel); }
  }
  for (const t of model.teams.values()) {
    const rel = teamPath(t.kind, t.slug);
    if (frozen.has(rel) || used.has(rel)) continue;
    const inTable = !!t.home || t.kind === "nat";
    if (!inTable && !old.has(rel)) continue;
    const found = newsOf(t), enough = played(t.games).length + t.games.filter(x => x.k && !scored(x.g)).length >= MIN_GAMES || found.length >= MIN_NEWS;
    if (!enough && !old.has(rel)) continue;
    used.add(rel); pages.add(rel); news.set(t.key, found.map(toItem)); teams.push(t);
  }
  // Göstərməyə heç nəyi olmayan yarışın (cədvəl, tarixli oyun, komanda səhifəsi yoxdur) səhifəsi yaranmır.
  for (const l of model.leagues) if (old.has(leaguePath(l.id)) || l.groups.length || l.games.some(x => x.k) || Object.keys(l.doc.teams).some(s => pages.has(teamPath(l.kind, s)))) pages.add(leaguePath(l.id));
  pages.add(HUB);
  for (const rel of frozen) pages.add(rel); // oxunmayan liqanın klubu da «səhifəsi var» sayılır: kubokdakı oyunu silinməsin
  const games = [];
  for (const l of model.leagues) for (const x of l.games) {
    if (x.g.day || !SAFE.test(x.rel.split("/")[3])) continue;
    // Yaranmış səhifə oyun uzağa keçəndə, tarixi götürüləndə və ya təxmini olanda da qalır; yenisi yalnız dəqiq tarixlə yaranır.
    if (!old.has(x.rel) && (!x.k || x.k.soft || x.k.t > now + aheadD * DAY)) continue;
    // Təxirə salınan oyunun səhifəsi yeni tarixi gözləyir (Dandi — Harts 31 oktyabrdan 12 yanvara keçib): fayldan çıxana qədər qalır.
    const parked = old.has(x.rel) && x.g.state === "off" && !x.g.why;
    if (x.k && !(l.az && scored(x.g)) && !parked && x.k.t < now - pastD * DAY) continue;
    if (!pages.has(teamPath(l.kind, x.g.home)) && !pages.has(teamPath(l.kind, x.g.away))) continue;
    pages.add(x.rel); games.push(x);
  }
  // Oyun faylda yoxdur (keçən mövsüm və ya mənbə sətri çıxarıb: Partizan — Efes, 2026-12-16): səhifəsi müddəti bitənə qədər qalır.
  const inFile = new Set(model.leagues.flatMap(l => l.games.map(x => x.rel))), known = new Set(model.leagues.map(l => l.id));
  for (const rel of old) {
    const [, kind, id] = rel.split("/");
    if (kind !== "oyun" || pages.has(rel) || !known.has(id) || inFile.has(rel)) continue;
    if (Date.parse(dayOf(html(rel))) >= now - pastD * DAY) { frozen.add(rel); pages.add(rel); left.add(rel); }
  }
  const gone = [...old].filter(rel => !pages.has(rel));
  // Zədəli məlumat bir dəfəyə saytı boşaltmasın: artığı sonrakı işləməyə qalır və o vaxta qədər sitemap-dədir.
  const keep = gone.filter(r => r.startsWith("idman/oyun/")).sort().slice(MAX_DEL).concat(gone.filter(r => !r.startsWith("idman/oyun/")).sort().slice(MAX_DEL));
  for (const rel of keep) { pages.add(rel); frozen.add(rel); }

  // 2. Məzmun. Diskdəkinin eynidirsə yazılmır və köhnə vaxtı qalır.
  const u = tools(model, { pages }, rules, now);
  u.has = rel => pages.has(rel);
  const stamps = new Map(), count = { komanda: 0, oyun: 0, liqa: 0 };
  let written = 0;
  const same = (rel, at, p) => !!at && html(rel) === frame(p, at);
  const put = (rel, p) => {
    const at = iso(now);
    fs.mkdirSync(path.dirname(file(rel)), { recursive: true });
    fs.writeFileSync(file(rel), frame(p, at));
    stamps.set(rel, at); written++;
  };
  const step = p => { const at = stampOf(p.rel); if (same(p.rel, at, p)) stamps.set(p.rel, at); else put(p.rel, p); };
  for (const t of teams) {
    const rel = teamPath(t.kind, t.slug), at = stampOf(rel), was = oldNews(rel), name = topicFor(t), topic = name && fs.existsSync(path.join(root, "idman", name, "index.html")) ? name : "", page = items => teamPage(t, items, stories, topic, u);
    // Səhifədə saxlanan köhnə xəbər də hər dəfə qaydadan keçir (topics.cjs 2026-11-29): sonradan bağlanan mənbə səhifədə qalmasın.
    // Lentdə hələ olan xəbər bu komandanın seçimindən çıxıbsa (etiketi düzəldilib), səhifədən də çıxır.
    const own = new Set(news.get(t.key).map(i => i.u)), ok = was.filter(i => i?.u && i.t && !app.policyViolation(asRow(i)) && (own.has(i.u) || !urls.has(i.u))), byUrl = new Map();
    for (const i of [...news.get(t.key), ...ok]) if (!byUrl.has(i.u) && !(Date.parse(i.d) < now - NEWS_D * DAY)) byUrl.set(i.u, i);
    const items = [...byUrl.values()].sort((a, b) => String(b.d).localeCompare(String(a.d))).slice(0, NEWS);
    const soft = ok.length === was.length && same(rel, at, page(was)); // xəbərdən başqa heç nə dəyişməyib
    if (soft && (json(items) === json(was) || now - Date.parse(at) < NEWS_MS)) stamps.set(rel, at); else put(rel, page(items));
    count.komanda++;
  }
  for (const x of games) { step(gamePage(x, model, u, rules, html(x.rel), now)); count.oyun++; }
  for (const l of model.leagues) if (pages.has(leaguePath(l.id))) { step(leaguePage(l, u)); count.liqa++; }
  step({ ...hubPage(model.leagues, u), data: { topics: Object.fromEntries([...Object.entries(topics).map(([s, t]) => [s, teamPath(t.kind, t.slug)]), ...model.leagues.map(l => [l.id, leaguePath(l.id)]), ["milli-komanda", teamPath("nat", "azerbaycan")], ["futbol", HUB], ["basketbol", HUB]].filter(([, rel]) => pages.has(rel))) } });
  for (const rel of frozen) if (stampOf(rel)) {
    const was = html(rel), is = tidy(was, pages, left.has(rel)), at = is === was ? stampOf(rel) : iso(now);
    if (is !== was) { fs.writeFileSync(file(rel), is.replace(STAMP, () => stampTag(at))); written++; }
    stamps.set(rel, at);
  }
  let removed = 0;
  for (const rel of old) if (!pages.has(rel)) { fs.rmSync(path.join(root, rel), { recursive: true, force: true }); removed++; }

  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${[...stamps].sort((a, b) => a[0] < b[0] ? -1 : 1).map(([rel, at]) => `<url><loc>${SITE}${rel}</loc><lastmod>${at}</lastmod></url>`).join("\n")}\n</urlset>\n`;
  const sorted = o => Object.fromEntries(Object.entries(o).sort(([a], [b]) => a < b ? -1 : 1));
  const names = json({ same: sorted({ ...model.memory.same, ...Object.fromEntries(model.same) }), crest: sorted(model.same.crest) }), namesFile = path.join(root, NAMES);
  if (readText(namesFile) !== names) fs.writeFileSync(namesFile, names);
  const map = path.join(root, "sitemap-idman.xml");
  if (readText(map) !== xml) fs.writeFileSync(map, xml);
  return { ...count, written, removed, frozen: frozen.size, broken: model.broken.map(l => l.id), pages: [...stamps.keys()] };
}

module.exports = { run, load, kick, span, settled, provisional, NAMES, urlSlug, teamPath, leaguePath, HUB, AHEAD_D, PAST_D, MAX_DEL, NEWS_MS, CSP };
if (require.main === module) run(path.resolve(process.argv[2] || ".")).then(r => console.log(`komanda səhifələri: ${r.komanda} komanda, ${r.oyun} oyun, ${r.liqa} liqa; ${r.written} yazıldı, ${r.removed} silindi${r.broken.length ? `, oxunmadı: ${r.broken.join(", ")}` : ""}`))
  .catch(e => { console.error("komanda səhifələri:", e?.stack || e); process.exitCode = 1; });
