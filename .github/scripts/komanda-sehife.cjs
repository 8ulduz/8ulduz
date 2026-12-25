#!/usr/bin/env node
// Komanda, oyun və liqa səhifələri (2026-12-25): saytda onlar yalnız #/komanda/<liqa>/<komanda> və #/komanda/<liqa>/oyun/<id> idi, axtarış
// sistemi hash ünvanını ayrıca səhifə saymır. pipeline.sh publish_main topics.cjs-dən sonra işlədir: node .github/scripts/komanda-sehife.cjs <repo>
//   idman/komanda/<slug>/           — cədvəldə yeri olan komanda: qarşıdakı oyunlar, nəticələr, cədvəl, xəbərlər (klub; <slug>-basketbol; <slug>-millisi)
//   idman/oyun/<liqa>/<ev>-<qonaq>-<mövsüm>/ — oyun: komandalar, hesab, tarix, yarış, qollar, son oyunlar. Tarix dəyişəndə ünvan dəyişmir
//   idman/liqa/<liqa>/, idman/komanda/ — liqanın cədvəli və oyunları; bütün komandaların siyahısı (hər səhifəyə saytın içindən keçid)
//   idman/transfer/<liqa>/, idman/transfer/ — liqanın klubları üzrə gələnlər və gedənlər (transfer-bolme.cjs, data/transfer; mənbə Vikipediya)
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
const { loadApp, sportTeams, slugify } = require("./topics.cjs"), TR = require("./transfer-bolme.cjs");

const SITE = "https://8ulduz.az/", DAY = 864e5, BAKU = 4 * 3600e3;
const AHEAD_D = 14, PAST_D = 60, MIN_GAMES = 3, MIN_NEWS = 3, NEWS = 12, NEWS_D = 30, NEWS_MS = 6 * 3600e3, MAX_DEL = 300, RESULTS = 40, NEXT = 12, WAIT_D = 3;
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
const leaguePath = id => `idman/liqa/${id}/`, TRHUB = "idman/transfer/", movePath = id => `${TRHUB}${id}/`;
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
const LENGTH = { fb: 105 * 6e4, nat: 105 * 6e4, bb: 100 * 6e4 };
function settled(g, k, kind, now) {
  if (!g.played || !(k && now < k.t + (k.time ? LENGTH[kind] : 0)) && !(kind === "bb" && !g.hs && !g.as)) return g;
  const { hs, as, pen, ...rest } = g;
  return { ...rest, played: false };
}
// Turun bütün oyunları eyni dəqiqədədirsə bu, yer tutan vaxtdır (bir oyunun vaxtı ayrılıbsa cədvəl artıq işlənib). İstisna: son iki tur (oyunlar
// həqiqətən birgə başlayır) və bu mövsüm belə turu oynanmış liqa (Şotlandiyanın həftəiçi turu).
const SLOT_MIN = 4;
function provisional(xs) {
  const num = r => /^\d+$/.test(r) ? Number(r) : NaN, rounds = new Map(), last = Math.max(0, ...xs.map(x => num(x.g.round || "")).filter(Number.isFinite));
  for (const x of xs) if (x.g.round && x.g.state !== "off" && !(num(x.g.round) > last - 2)) rounds.set(x.g.round, [...(rounds.get(x.g.round) || []), x]);
  const same = [...rounds.values()].filter(all => all.length >= SLOT_MIN && all.every(x => x.k?.time && x.k.t === all[0].k?.t));
  if (same.some(all => all.every(x => x.g.played))) return;
  for (const all of same) if (!all.some(x => x.g.played)) for (const x of all) x.k = { ...x.k, time: false, soft: true };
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
// birləşdirməsin). Əsas açar siyahıda birinci gələn yarışdakıdır. Milli komandalara aid deyil: açarları bizimdir, loqoları qarışıqdır.
function aliases(docs, mem = {}) {
  const crest = new Map(), where = new Map(), out = new Map();
  for (const { l, doc, kind } of docs) if (kind !== "nat") for (const [slug, t] of Object.entries(doc.teams)) {
    const key = `${kind}/${slug}`, file = String(t?.logo || "").split("/").pop().replace(/^\d+px-/, "");
    if (!where.has(key)) where.set(key, { slug, name: String(t?.name || ""), leagues: new Set() });
    where.get(key).leagues.add(l.id);
    if (file) { const c = `${kind}/${file}`; if (!crest.has(c)) crest.set(c, new Set()); crest.get(c).add(key); }
  }
  const words = s => new Set(urlSlug(s).split("-").filter(w => w.length > 3));
  for (const keys of crest.values()) {
    if (keys.size !== 2) continue;
    const [a, b] = [...keys], x = where.get(a), y = where.get(b), wa = words(x.name);
    if (![...x.leagues].some(id => y.leagues.has(id)) && [...words(y.name)].some(w => wa.has(w))) out.set(b, x.slug);
  }
  // Yaddaş (adlar.json): əvvəl birləşdirilmiş iki açar liqalardan birinin faylı oxunmayanda da birdir. Mənbə klubun açarını dəyişəndə (loqosu
  // eyni, köhnə açar heç yerdə yoxdur, adda ortaq söz var) ünvan köhnə açarla qalır: indekslənmiş səhifə 404 olmur.
  const crests = {};
  for (const [c, keys] of crest) for (const k of keys) crests[k] = c;
  for (const [key, slug] of Object.entries(mem.same || {})) {
    const a = where.get(key), b = where.get(`${key.split("/")[0]}/${slug}`);
    if (a && !out.has(key) && !(b && [...a.leagues].some(id => b.leagues.has(id)))) out.set(key, slug);
  }
  const taken = new Set([...out].map(([k, s]) => `${k.split("/")[0]}/${s}`));
  for (const [key, x] of where) {
    if (out.has(key) || taken.has(key) || mem.crest?.[key] || !crests[key] || crest.get(crests[key]).size !== 1) continue;
    const was = Object.keys(mem.crest || {}).filter(k => mem.crest[k] === crests[key] && !where.has(k)), w = words(`${x.slug} ${x.name}`);
    if (was.length === 1 && [...words(was[0].split("/")[1])].some(y => w.has(y))) out.set(key, was[0].split("/")[1]);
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
function load(root, now = Date.now()) {
  const dir = path.join(root, "data/futbol"), index = readJson(path.join(dir, "index.json"));
  if (!Array.isArray(index?.leagues) || !index.leagues.length) throw new Error("data/futbol/index.json oxunmadı");
  const leagues = [], broken = [], docs = [];
  for (const l of index.leagues) {
    if (l.reserve || !SAFE.test(l.id || "")) continue;
    const doc = readJson(path.join(dir, l.id + ".json"));
    if (!doc?.teams || !Object.keys(doc.teams).length || !Array.isArray(doc.games || [])) { broken.push(l); continue; }
    docs.push({ l, doc, kind: kindOf({ ...l, sport: l.sport || doc.sport }) });
  }
  const memory = readJson(path.join(root, NAMES)) || {}, same = aliases(docs, memory);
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
    l.games = (l.doc.games || []).filter(g => g?.home && g.away && l.doc.teams[g.home]?.name && l.doc.teams[g.away]?.name).map(g => { const k = kick(g); return { g: settled(g, k, l.kind, now), l, k }; })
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
  for (const [key, slug] of same) { const t = teams.get(`${key.split("/")[0]}/${slug}`); if (t) (t.also ||= []).push(key.split("/")[1]); }
  return { index, leagues, broken, teams, same, memory };
}

const scored = g => g.played && g.hs != null && g.as != null;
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
  const wait = xs => xs.filter(x => x.k && !scored(x.g) && (x.g.state === "off" || begun(x.k, now) && (now - x.k.t < WAIT_D * DAY || sets.pages.has(x.rel))));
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
  return { link, team, round, when, score, status, line, list, cap, ahead, wait, table, source, clock, standing };
}

// Mənbənin «oyun olmadı» sətri: təxirə salınıb, ləğv edilib və ya yarımçıq qalıb (updater.py tsdb_games, milli.cjs: g.why).
const OFF = { canc: ["Ləğv edilib", "EventCancelled"], abd: ["Yarımçıq dayandırılıb", ""] }, off = g => OFF[g.why] || ["Təxirə salınıb", "EventPostponed"];
const played = xs => xs.filter(x => scored(x.g) && x.k);
const appLink = (hash, text) => `<a class="go" href="${SITE}#/komanda/${hash}">${esc(text)}</a>`;

const words = xs => { const a = xs.filter(Boolean); return a.length > 1 ? `${a.slice(0, -1).join(", ")} və ${a.at(-1)}` : a.join(""); };
const upper = s => s.slice(0, 1).toLocaleUpperCase("az") + s.slice(1);
function teamPage(t, items, stories, topic, u, moves = "") {
  const name = t.kind === "nat" ? `${t.name} millisi` : t.kind === "bb" ? `${t.name} (basketbol)` : t.name, rel = teamPath(t.kind, t.slug), first = t.home?.l || t.leagues[0];
  const done = played(t.games).reverse(), ahead = u.ahead(t.games), wait = u.wait(t.games);
  const where = t.leagues.map(l => { for (const g of l.groups) { const r = g.rows.find(y => y.team === t.slug); if (r && r.p) return `<li>${u.link(leaguePath(l.id), l.name)}: ${esc(u.standing(l, r))}</li>`; } return `<li>${u.link(leaguePath(l.id), l.name)}</li>`; }).join("");
  const next = ahead[0], last = done[0], what = words(["oyunlar", done.length && "nəticələr", t.home && "cədvəl", moves && "transferlər"]);
  const desc = `${name}: ${[last && `son oyun ${nameIn(last.l, last.g.home)} — ${nameIn(last.l, last.g.away)} ${u.score(last.g)}`, next && `növbəti oyun ${u.when(next)}, ${nameIn(next.l, next.g.home)} — ${nameIn(next.l, next.g.away)}`].filter(Boolean).join("; ") || "oyunlar"}. ${upper(words([t.home && "cədvəl", done.length && "nəticələr", "oyun təqvimi", moves && "transferlər", items.length && "xəbərlər"]))}.`;
  const href = i => stories[i.i] ? `${SITE}xeber/${i.i}/` : i.i ? `${SITE}#/xeber/${encodeURIComponent(i.i)}?b=idman` : i.u;
  const body = `<p>${esc(first.name)}${first.season ? `, ${esc(first.season)}` : ""}. Səhifə hər oyundan sonra yenilənir.</p>
${appLink(`${first.id}/${encodeURIComponent(first.doc.orig?.get(t.slug) || t.slug)}`, "Canlı hesab saytda")}${topic ? `<a class="go" href="${SITE}idman/${topic}/">${esc(t.name)} xəbərləri: son 30 gün</a>` : ""}
<h2>Yarışlar</h2><ul>${where}</ul>
<h2>Qarşıdakı oyunlar</h2>${ahead.length || wait.length ? u.list([...wait, ...u.cap(ahead, NEXT)], true) : "<p>Növbəti oyun hələ elan olunmayıb.</p>"}
${done.length ? `<h2>Nəticələr</h2>${u.list(u.cap(done, RESULTS), true)}` : ""}
${t.home ? `<h2>${esc(t.home.l.name)}: turnir cədvəli${t.home.group.name && t.home.l.groups.length > 1 ? ` (${esc(t.home.group.name)})` : ""}</h2>${u.table(t.home.l, t.home.group, t.slug)}` : ""}
${moves}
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
  const info = [["Yarış", u.link(leaguePath(l.id), l.name) + (l.season ? `, ${esc(l.season)}` : "")], round && ["Mərhələ", esc(round)], ["Tarix", esc(!k ? "elan olunmayıb" : day + (k.time ? `, saat ${timeText(k.t)} (Bakı vaxtı)` : ", saatı elan olunmayıb"))],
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
    superEvent: { "@type": "EventSeries", name: `${l.name}${l.season ? ` ${l.season}` : ""}`, url: SITE + leaguePath(l.id) }, ...(g.stadium ? { location: { "@type": "Place", name: String(g.stadium) } } : {}) };
  return { rel: x.rel, h1, crumbs: [[l.name, SITE + leaguePath(l.id)]], ld: k && !k.soft ? [ld] : [], body, // tarixi dəqiq olmayan oyun hadisə kimi elan edilmir
    title: sc ? `${a} — ${b} ${sc}, ${day}` : g.state === "off" ? `${a} — ${b}: oyun ${st.toLocaleLowerCase("az")}` : `${a} — ${b}: ${k ? day + time : l.name}`,
    desc: `${a} — ${b}${sc ? `, hesab ${sc}` : ""}. ${l.name}${round ? `, ${round}` : ""}${k ? `, ${day}${time}` : ""}${g.stadium ? `, ${g.stadium}` : ""}.${has ? ` ${upper(has)}.` : ""}` };
}

function leaguePage(l, u) {
  const done = played(l.games).reverse().slice(0, 20), ahead = [...u.wait(l.games), ...u.ahead(l.games).slice(0, 20)];
  const teams = Object.keys(l.doc.teams).filter(s => urlSlug(s) && l.doc.teams[s]?.name).sort((a, b) => nameIn(l, a).localeCompare(nameIn(l, b), "az")), own = teams.filter(s => u.has(teamPath(l.kind, s)));
  const tables = l.groups.map(g => `${l.groups.length > 1 && g.name ? `<h3>${esc(g.name)}</h3>` : ""}${u.table(l, g)}`).join("");
  const has = [tables && "turnir cədvəli", done.length && "nəticələr", ahead.length && "qarşıdakı oyunlar"].filter(Boolean).join(", ") || "komandalar";
  const season = l.season && !l.name.includes(l.season) ? l.season : "", sep = l.name.includes(":") ? " —" : ":";
  const body = `<p>${esc(l.name)}${season ? `, ${esc(season)}` : ""}${sep} ${esc(has)}.</p>
${appLink(l.id, "Canlı hesab saytda")}${u.has(movePath(l.id)) ? `<a class="go" href="${SITE}${movePath(l.id)}">Transferlər</a>` : ""}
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

// Liqanın transferləri: klub-klub, ən yeni pəncərə əvvəl.
function movesPage(l, moves, h, u) {
  const ws = moves.league(l.id), when = words(ws.map(x => x.list.name.toLocaleLowerCase("az")).reverse());
  const all = ws.flatMap(x => x.teams.map(s => moves.of(`fb/${s}`).find(g => g.list === x.list)));
  const part = x => `<h2 id="${x.list.w}">${esc(x.list.name)}</h2>${x.teams.sort((a, b) => nameIn(l, a).localeCompare(nameIn(l, b), "az")).map(s => `<h3>${u.team(l, s)}</h3>${TR.sides(moves.of(`fb/${s}`).find(g => g.list === x.list), h, "h4")}`).join("\n")}`;
  return { rel: movePath(l.id), title: `${l.name}: transferlər, ${when}`, h1: `${l.name}: transferlər`, crumbs: [["Transferlər", SITE + TRHUB]],
    desc: `${l.name}, ${when}: hər klubun gələnləri və gedənləri, icarələr${all.some(g => [...g.in, ...g.out].some(r => r.f)) ? ", mənbədə yazılan məbləğlər" : ""}.`,
    body: `<p>${esc(l.name)} klublarının transferləri: ${esc(when)}. Məlumat mənbədə dəyişəndə səhifə yenilənir.</p>
<a class="go" href="${SITE}${leaguePath(l.id)}">Turnir cədvəli və oyunlar</a>\n${ws.map(part).join("\n")}\n${TR.note(all, h)}` };
}
function movesHub(index, u) {
  return { rel: TRHUB, title: "Futbol transferləri: liqalar və klublar üzrə gələnlər, gedənlər", h1: "Futbol transferləri", crumbs: [],
    desc: "Azərbaycan və dünya liqalarında klubların gələnləri və gedənləri: liqalar üzrə siyahılar.",
    body: `<p>Liqanı seçin: hər klubun gələnləri və gedənləri.</p>\n<ul>${index.leagues.filter(l => u.has(movePath(l.id))).map(l => `<li><a href="${SITE}${movePath(l.id)}">${esc(l.name)}</a></li>`).join("")}</ul>` };
}

// ------------------------------------------------------------------ yazılış
const unent = s => { const m = { amp: "&", lt: "<", gt: ">", quot: "\"", apos: "'", nbsp: " " }; return String(s ?? "").replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (all, e) => e[0] === "#" ? (n => n > 0 && n < 0x110000 ? String.fromCodePoint(n) : all)(/x/i.test(e[1]) ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10)) : m[e.toLowerCase()] ?? all); };
const toItem = a => ({ i: a.id || "", t: unent(a.title).replace(/<[^>]+>/g, "").trim(), u: a.sourceUrl, s: unent(a.source || ""), d: a.publishedAt || "" });
const asRow = i => ({ id: i?.i, title: i?.t, summary: "", source: i?.s, sourceUrl: i?.u, category: "idman", publishedAt: i?.d });

function newsRows(root, app) {
  const rows = new Map();
  for (const f of ["data/news.json", "data/arxiv/idman.json"]) for (const a of readJson(path.join(root, f))?.articles || []) {
    // Səhifə azərbaycancadır: xarici dilli başlıq (lentdə idman mənbələri ruscadır) buraya düşmür. Qırmızı xətt 2: qayda topics.cjs ilə eynidir.
    if (a?.category === "idman" && (a.lang || "az") === "az" && a.sourceUrl && a.title && !rows.has(a.sourceUrl) && !app.policyViolation(a)) rows.set(a.sourceUrl, a);
  }
  return [...rows.values()];
}

const quoted = name => new RegExp(`(?<![\\p{L}\\p{N}.,!?…)])["«“„'‘]${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?!\\p{L})`, "iu"); // açan dırnaq: «"Kubok" Səbail rayonunda» klub deyil
const dirs = d => { try { return fs.readdirSync(d, { withFileTypes: true }).filter(e => e.isDirectory() && SAFE.test(e.name)).map(e => e.name); } catch { return []; } };
function onDisk(root) {
  const out = new Set();
  if (fs.existsSync(path.join(root, TRHUB, "index.html"))) out.add(TRHUB);
  for (const kind of ["komanda", "liqa", "transfer"]) for (const s of dirs(path.join(root, "idman", kind))) out.add(`idman/${kind}/${s}/`);
  for (const l of dirs(path.join(root, "idman/oyun"))) for (const s of dirs(path.join(root, "idman/oyun", l))) out.add(`idman/oyun/${l}/${s}/`);
  return out;
}

async function run(root, { now = Date.now(), app = loadApp(root), aheadD = AHEAD_D, pastD = PAST_D } = {}) {
  const model = load(root, now), rules = await loadRules(root, app), stories = readJson(path.join(root, "xeber/index.json")) || {};
  const file = rel => path.join(root, rel, "index.html"), old = onDisk(root), rows = newsRows(root, app), finder = rules.newsFinder(rows), files = TR.load(root), moves = TR.build(model, files.lists, urlSlug);
  const olds = new Map(), html = rel => { if (!olds.has(rel)) olds.set(rel, old.has(rel) || rel === HUB ? readText(file(rel)) : ""); return olds.get(rel); };
  const stampOf = rel => STAMP.exec(html(rel).slice(0, 400))?.[1] || "";
  const oldNews = rel => { try { return JSON.parse(html(rel).match(/<script type="application\/json" id="xeber">([\s\S]*?)<\/script>/)[1]).items || []; } catch { return []; } };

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
  const pages = new Set(), frozen = new Set(), news = new Map(), teams = [], used = new Set([HUB]);
  for (const l of model.broken) { // faylı oxunmayan liqa: köhnə səhifələr olduğu kimi
    for (const rel of old) if (rel === leaguePath(l.id) || rel === movePath(l.id) || rel.startsWith(`idman/oyun/${l.id}/`)) frozen.add(rel);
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
  // Transfer faylı oxunmursa yazılmış transfer hissələri və səhifələri olduğu kimi qalır.
  if (files.broken) { for (const rel of old) if (rel.startsWith(TRHUB)) frozen.add(rel); } else for (const l of model.leagues) if (moves.league(l.id).length) pages.add(movePath(l.id));
  if (!files.broken && [...pages, ...frozen].some(rel => rel.startsWith(TRHUB))) pages.add(TRHUB);
  for (const rel of frozen) pages.add(rel); // oxunmayan liqanın klubu da «səhifəsi var» sayılır: kubokdakı oyunu silinməsin
  const games = [];
  for (const l of model.leagues) for (const x of l.games) {
    if (x.g.day || !SAFE.test(x.rel.split("/")[3])) continue;
    // Yaranmış səhifə oyun uzağa keçəndə, tarixi götürüləndə və ya təxmini olanda da qalır; yenisi yalnız dəqiq tarixlə yaranır.
    if (!old.has(x.rel) && (!x.k || x.k.soft || x.k.t > now + aheadD * DAY)) continue;
    if (x.k && !(l.az && scored(x.g)) && x.k.t < now - pastD * DAY) continue;
    if (!pages.has(teamPath(l.kind, x.g.home)) && !pages.has(teamPath(l.kind, x.g.away))) continue;
    pages.add(x.rel); games.push(x);
  }
  // Keçən mövsümün oyunu artıq faylda yoxdur: səhifəsi müddəti bitənə qədər olduğu kimi qalır.
  const season = new Map(model.leagues.map(l => [l.id, urlSlug(l.season)]));
  for (const rel of old) {
    const [, kind, id, slug] = rel.split("/");
    if (kind !== "oyun" || pages.has(rel) || !season.has(id) || new RegExp(`-${season.get(id)}(?:-\\d+)?$`).test(slug)) continue;
    if (Date.parse(html(rel).match(/"startDate":"([^"]+)"/)?.[1] || "") >= now - pastD * DAY) { frozen.add(rel); pages.add(rel); }
  }
  const gone = [...old].filter(rel => !pages.has(rel));
  // Zədəli məlumat bir dəfəyə saytı boşaltmasın: artığı sonrakı işləməyə qalır və o vaxta qədər sitemap-dədir.
  const keep = gone.filter(r => r.startsWith("idman/oyun/")).sort().slice(MAX_DEL).concat(gone.filter(r => !r.startsWith("idman/oyun/")).sort().slice(MAX_DEL));
  for (const rel of keep) { pages.add(rel); frozen.add(rel); }

  // 2. Məzmun. Diskdəkinin eynidirsə yazılmır və köhnə vaxtı qalır.
  const u = tools(model, { pages }, rules, now);
  u.has = rel => pages.has(rel);
  const h = { esc, dateText, team: key => { const t = model.teams.get(key); return u.link(teamPath(t.kind, t.slug), t.name); } };
  const movesOf = (t, rel) => files.broken ? /<section id="transfer">[\s\S]*?<\/section>/.exec(html(rel))?.[0] || "" : TR.section(moves.of(t.key), h);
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
    const rel = teamPath(t.kind, t.slug), at = stampOf(rel), was = oldNews(rel), name = topicFor(t), topic = name && fs.existsSync(path.join(root, "idman", name, "index.html")) ? name : "", mv = movesOf(t, rel), page = items => teamPage(t, items, stories, topic, u, mv);
    // Səhifədə saxlanan köhnə xəbər də hər dəfə qaydadan keçir (topics.cjs 2026-11-29): sonradan bağlanan mənbə səhifədə qalmasın.
    const ok = was.filter(i => i?.u && i.t && !app.policyViolation(asRow(i))), byUrl = new Map();
    for (const i of [...news.get(t.key), ...ok]) if (!byUrl.has(i.u) && !(Date.parse(i.d) < now - NEWS_D * DAY)) byUrl.set(i.u, i);
    const items = [...byUrl.values()].sort((a, b) => String(b.d).localeCompare(String(a.d))).slice(0, NEWS);
    const soft = ok.length === was.length && same(rel, at, page(was)); // xəbərdən başqa heç nə dəyişməyib
    if (soft && (json(items) === json(was) || now - Date.parse(at) < NEWS_MS)) stamps.set(rel, at); else put(rel, page(items));
    count.komanda++;
  }
  for (const x of games) { step(gamePage(x, model, u, rules, html(x.rel), now)); count.oyun++; }
  for (const l of model.leagues) if (pages.has(leaguePath(l.id))) { step(leaguePage(l, u)); count.liqa++; }
  if (!files.broken) { for (const l of model.leagues) if (pages.has(movePath(l.id)) && !frozen.has(movePath(l.id))) step(movesPage(l, moves, h, u)); if (pages.has(TRHUB)) step(movesHub(model.index, u)); }
  step({ ...hubPage(model.leagues, u), data: { topics: Object.fromEntries([...Object.entries(topics).map(([s, t]) => [s, teamPath(t.kind, t.slug)]), ...model.leagues.map(l => [l.id, leaguePath(l.id)]), ["milli-komanda", teamPath("nat", "azerbaycan")], ["futbol", HUB], ["basketbol", HUB], ["transfer-xeberleri", TRHUB], ["futbol-transferleri", TRHUB]].filter(([, rel]) => pages.has(rel))) } });
  for (const rel of frozen) if (stampOf(rel)) stamps.set(rel, stampOf(rel));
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

module.exports = { run, load, kick, span, settled, provisional, NAMES, urlSlug, teamPath, leaguePath, movePath, HUB, TRHUB, AHEAD_D, PAST_D, MAX_DEL, NEWS_MS, CSP };
if (require.main === module) run(path.resolve(process.argv[2] || ".")).then(r => console.log(`komanda səhifələri: ${r.komanda} komanda, ${r.oyun} oyun, ${r.liqa} liqa; ${r.written} yazıldı, ${r.removed} silindi${r.broken.length ? `, oxunmadı: ${r.broken.join(", ")}` : ""}`))
  .catch(e => { console.error("komanda səhifələri:", e?.stack || e); process.exitCode = 1; });
