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
// - nəticəsi PAST_D gündə mənbəyə yazılmayan oyunun səhifəsi də silinir (tarixi səhv yazılmış və ya oynanmamış oyundur);
// - saatı bilinməyən oyunun (NBA: yalnız Amerika tarixi, Bakıda ertəsi gün) və hər iki tərəfi cədvəlsiz olan kubok oyununun səhifəsi yoxdur;
// - səhifə yalnız məzmunu dəyişəndə yazılır; yalnız xəbəri dəyişən komanda səhifəsi NEWS_MS-dən bir.
// Liqanın faylı oxunmursa onun səhifələrinə toxunulmur; bir işləmədə ən çox MAX_DEL oyun səhifəsi silinir (zədəli məlumat saytı boşaltmasın).
"use strict";
const fs = require("node:fs"), path = require("node:path"), vm = require("node:vm");
const { loadApp, sportTeams, slugify } = require("./topics.cjs");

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
// Oyun başlayıb? Saatı elan olunmayan oyun həmin günün sonuna qədər «qarşıdadır».
const begun = (k, now) => now >= k.t + (k.time ? 0 : DAY);
const baku = t => new Date(t + BAKU);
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
function aliases(docs) {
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
  return out;
}
function rename(doc, kind, map) {
  const to = s => map.get(`${kind}/${s}`) || s;
  if (!Object.keys(doc.teams).some(s => to(s) !== s)) return doc;
  return { ...doc, teams: Object.fromEntries(Object.entries(doc.teams).map(([s, x]) => [to(s), x])), groups: (doc.groups || []).map(g => ({ ...g, rows: (g.rows || []).map(r => ({ ...r, team: to(r.team) })) })),
    games: (doc.games || []).map(g => ({ ...g, home: to(g.home), away: to(g.away), app: [g.home, g.away] })) };
}

// Bütün yarışlar bir modeldə. Əvəzedicilər liqası götürülmür: komanda əsas liqasının səhifəsindədir.
function load(root) {
  const dir = path.join(root, "data/futbol"), index = readJson(path.join(dir, "index.json"));
  if (!Array.isArray(index?.leagues) || !index.leagues.length) throw new Error("data/futbol/index.json oxunmadı");
  const leagues = [], broken = [], docs = [];
  for (const l of index.leagues) {
    if (l.reserve || !SAFE.test(l.id || "")) continue;
    const doc = readJson(path.join(dir, l.id + ".json"));
    if (!doc?.teams || !Object.keys(doc.teams).length || !Array.isArray(doc.games || [])) { broken.push(l); continue; }
    docs.push({ l, doc, kind: kindOf({ ...l, sport: l.sport || doc.sport }) });
  }
  const same = aliases(docs);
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
    const seen = new Map(), tur = g => /^\d+$/.test(g.round || "") ? Number(g.round) : 0;
    l.games = (l.doc.games || []).filter(g => g?.home && g.away && l.doc.teams[g.home]?.name && l.doc.teams[g.away]?.name).map(g => ({ g, l, k: kick(g) }))
      .sort((a, b) => tur(a.g) - tur(b.g) || (a.k?.t ?? Infinity) - (b.k?.t ?? Infinity));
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
  return { index, leagues, broken, teams, same };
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
  const round = g => !g.round ? "" : /^\d+$/.test(g.round) ? `${ordinal(g.round)} tur` : String(g.round);
  // Uzaq oyunun saatı hələ dəqiqləşməyib (liqalar təxmini saat yazır): yalnız tarix göstərilir.
  const when = x => !x.k ? "Vaxtı elan olunmayıb" : dateText(x.k.t) + (x.k.time && x.k.t < now + AHEAD_D * DAY ? `, ${timeText(x.k.t)}` : "");
  const score = g => scored(g) ? `${g.hs}:${g.as}${g.pen ? ` (penaltilər ${g.pen})` : ""}` : "";
  const status = x => scored(x.g) ? "Bitib" : x.g.state === "off" ? "Təxirə salınıb" : !x.k || !begun(x.k, now) ? "Qarşıdadır" : now - x.k.t > WAIT_D * DAY ? "Nəticə məlum deyil" : "Nəticə gözlənilir";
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
  // Mənbə qeydi (lisenziyanın tələbi; komanda.js source() ilə eyni sahələr).
  function source(ls) {
    const out = new Map();
    for (const { doc } of ls) {
      const src = String(doc.source || "");
      if (!src) continue;
      const a = (url, text) => /^https:\/\//.test(url || "") ? `<a href="${esc(url)}" rel="noopener">${esc(text)}</a>` : esc(text);
      if (!out.has(src)) out.set(src, src === "pfl.az" ? a("https://pfl.az/", src) : a(doc.source_url || doc.url, src) + (/^Vikipediya/.test(src) ? ` (${a("https://creativecommons.org/licenses/by-sa/4.0/", "CC BY-SA 4.0")})` : ""));
    }
    return out.size ? `<p><small>Mənbə: ${[...out.values()].join(", ")}. Vaxtlar Bakı vaxtıdır.</small></p>` : "";
  }
  const standing = (l, r) => l.kind === "bb" ? `${ordinal(r.pos)} yer, ${r.p} oyunda ${r.w} qələbə, ${r.l} məğlubiyyət`
    : `${ordinal(r.pos)} yer, ${r.pts} xal (${r.p} oyun: ${r.w} qələbə, ${r.d} heç-heçə, ${r.l} məğlubiyyət)`;
  return { link, team, round, when, score, status, line, list, cap, ahead, wait, table, source, standing };
}

const played = xs => xs.filter(x => scored(x.g) && x.k);
const appLink = (hash, text) => `<a class="go" href="${SITE}#/komanda/${hash}">${esc(text)}</a>`;

function teamPage(t, items, stories, topic, u) {
  const name = t.kind === "nat" ? `${t.name} millisi` : t.kind === "bb" ? `${t.name} (basketbol)` : t.name, rel = teamPath(t.kind, t.slug), first = t.home?.l || t.leagues[0];
  const done = played(t.games).reverse(), ahead = u.ahead(t.games), wait = u.wait(t.games);
  const where = t.leagues.map(l => { for (const g of l.groups) { const r = g.rows.find(y => y.team === t.slug); if (r && r.p) return `<li>${u.link(leaguePath(l.id), l.name)}: ${esc(u.standing(l, r))}</li>`; } return `<li>${u.link(leaguePath(l.id), l.name)}</li>`; }).join("");
  const next = ahead[0], last = done[0];
  const desc = `${name}: ${[last && `son oyun ${nameIn(last.l, last.g.home)} — ${nameIn(last.l, last.g.away)} ${u.score(last.g)}`, next && `növbəti oyun ${u.when(next)}, ${nameIn(next.l, next.g.home)} — ${nameIn(next.l, next.g.away)}`].filter(Boolean).join("; ") || "oyunlar və nəticələr"}. Cədvəl, nəticələr və xəbərlər.`;
  const href = i => stories[i.i] ? `${SITE}xeber/${i.i}/` : i.i ? `${SITE}#/xeber/${encodeURIComponent(i.i)}?b=idman` : i.u;
  const body = `<p>${esc(first.name)}${first.season ? `, ${esc(first.season)}` : ""}. Səhifə hər oyundan sonra yenilənir.</p>
${appLink(`${first.id}/${encodeURIComponent(t.slug)}`, "Canlı hesab saytda")}${topic ? `<a class="go" href="${SITE}idman/${topic}/">${esc(t.name)} xəbərləri: son 30 gün</a>` : ""}
<h2>Yarışlar</h2><ul>${where}</ul>
<h2>Qarşıdakı oyunlar</h2>${ahead.length || wait.length ? u.list([...wait, ...u.cap(ahead, NEXT)], true) : "<p>Növbəti oyun hələ elan olunmayıb.</p>"}
${done.length ? `<h2>Nəticələr</h2>${u.list(u.cap(done, RESULTS), true)}` : ""}
${t.home ? `<h2>${esc(t.home.l.name)}: turnir cədvəli${t.home.group.name && t.home.l.groups.length > 1 ? ` (${esc(t.home.group.name)})` : ""}</h2>${u.table(t.home.l, t.home.group, t.slug)}` : ""}
${items.length ? `<h2>Xəbərlər</h2><ul>${items.map(i => `<li><a href="${esc(href(i))}">${esc(i.t)}</a> <small>${esc([i.s, i.d && dateText(Date.parse(i.d))].filter(Boolean).join(" · "))}</small></li>`).join("")}</ul>` : ""}
${u.source(t.leagues)}`;
  const ld = { "@context": "https://schema.org", "@type": "SportsTeam", name, sport: t.kind === "bb" ? "Basketball" : "Soccer", url: SITE + rel,
    memberOf: t.leagues.map(l => ({ "@type": "SportsOrganization", name: l.name, url: SITE + leaguePath(l.id) })) };
  return { rel, title: `${name}: oyunlar, nəticələr və cədvəl${first.season ? ` ${first.season}` : ""}`, desc, h1: `${name}: oyunlar, nəticələr, cədvəl`, crumbs: [[first.name, SITE + leaguePath(first.id)]], ld: [ld], body, data: { items } };
}

const EVENT = { g: "qol", p: "qol, penalti", o: "öz qapısına qol", y: "sarı vərəqə", r: "qırmızı vərəqə" };
function gamePage(x, model, u, rules) {
  const { g, l, k } = x, a = nameIn(l, g.home), b = nameIn(l, g.away), sc = u.score(g), round = u.round(g), st = u.status(x);
  const teams = [[g.home, a], [g.away, b]], time = k.time ? `, ${timeText(k.t)}` : "";
  // Yalnız bu oyundan əvvəlki oyunlar: oynanmış oyunun səhifəsi sonrakı turlarda dəyişmir (repo tarixçəsi şişmir).
  const before = slug => played(model.teams.get(`${l.kind}/${slug}`)?.games || []).filter(y => y !== x && y.k.t < k.t);
  const form = teams.map(([slug, name]) => { const xs = before(slug).slice(-5).reverse(); return xs.length ? `<h3>${u.team(l, slug, name)}</h3><ul>${xs.map(y => { const r = rules.resultOf(y.g, slug); return `<li>${esc(`${nameIn(y.l, y.g.home)} — ${nameIn(y.l, y.g.away)} ${u.score(y.g)}`)} <small>${esc(`${r === "w" ? "qələbə" : r === "l" ? "məğlubiyyət" : "heç-heçə"} · ${dateText(y.k.t)} · ${y.l.name}`)}</small></li>`; }).join("")}</ul>` : ""; }).join("");
  const h2h = before(g.home).filter(y => y.g.home === g.away || y.g.away === g.away).reverse();
  const rows = scored(g) ? [] : teams.map(([slug, name]) => { for (const gr of l.groups) { const r = gr.rows.find(y => y.team === slug); if (r?.p) return `<li>${esc(name)}: ${esc(u.standing(l, r))}</li>`; } return ""; }).filter(Boolean);
  const events = (g.ev || []).filter(e => EVENT[e[1]]).map(e => `<li>${e[0] ? `${esc(e[0])}′ ` : ""}${esc(e[3])} <small>${EVENT[e[1]]} · ${esc(e[2] === 0 ? a : b)}</small></li>`).join("");
  const info = [["Yarış", u.link(leaguePath(l.id), l.name) + (l.season ? `, ${esc(l.season)}` : "")], round && ["Mərhələ", esc(round)], ["Tarix", esc(dateText(k.t) + (k.time ? `, saat ${timeText(k.t)} (Bakı vaxtı)` : ", saatı elan olunmayıb"))],
    g.stadium && ["Stadion", esc(g.stadium)], ["Vəziyyət", st]].filter(Boolean);
  const hash = `${l.id}/oyun/${encodeURIComponent(`${(g.app || [g.home, g.away]).join("~")}~${String(g.date).slice(0, 10).replace(/-/g, "")}`)}`; // oyunlar.js gid() ilə eyni
  const h1 = `${a} — ${b}${sc ? ` ${sc}` : ""}`;
  const body = `<p class="sc">${esc(sc || (st === "Təxirə salınıb" ? st : k.time ? timeText(k.t) : dateText(k.t)))}</p>
<dl>${info.map(([n, v]) => `<dt>${n}</dt><dd>${v}</dd>`).join("")}</dl>
${appLink(hash, sc ? "Oyunun tam səhifəsi saytda" : "Canlı hesab saytda")}
<p class="l">${teams.map(([slug, name]) => u.team(l, slug, name)).join(" · ")}</p>
${events ? `<h2>Oyunun gedişi</h2><ul>${events}</ul>` : ""}
${rows.length ? `<h2>Cədvəldə</h2><ul>${rows.join("")}</ul>` : ""}
${form ? `<h2>Oyundan əvvəlki son nəticələr</h2>${form}` : ""}
${h2h.length ? `<h2>Bu mövsüm əvvəlki görüşlər</h2><ul>${h2h.map(y => `<li>${esc(`${nameIn(y.l, y.g.home)} — ${nameIn(y.l, y.g.away)} ${u.score(y.g)}`)} <small>${esc(`${dateText(y.k.t)} · ${y.l.name}`)}</small></li>`).join("")}</ul>` : ""}
${u.source([l])}`;
  const side = ([slug, name]) => ({ "@type": "SportsTeam", name, ...(u.has(teamPath(l.kind, slug)) ? { url: SITE + teamPath(l.kind, slug) } : {}) });
  const ld = { "@context": "https://schema.org", "@type": "SportsEvent", name: `${a} — ${b}`, url: SITE + x.rel, startDate: bakuIso(k.t, k.time), sport: l.kind === "bb" ? "Basketball" : "Soccer",
    eventStatus: `https://schema.org/${g.state === "off" ? "EventPostponed" : "EventScheduled"}`, homeTeam: side(teams[0]), awayTeam: side(teams[1]),
    superEvent: { "@type": "EventSeries", name: `${l.name}${l.season ? ` ${l.season}` : ""}`, url: SITE + leaguePath(l.id) }, ...(g.stadium ? { location: { "@type": "Place", name: String(g.stadium) } } : {}) };
  return { rel: x.rel, h1, crumbs: [[l.name, SITE + leaguePath(l.id)]], ld: [ld], body,
    title: sc ? `${a} — ${b} ${sc}, ${dateText(k.t)}` : st === "Təxirə salınıb" ? `${a} — ${b}: oyun təxirə salınıb` : `${a} — ${b}: ${dateText(k.t)}${time}`,
    desc: `${a} — ${b}${sc ? `, hesab ${sc}` : ""}. ${l.name}${round ? `, ${round}` : ""}, ${dateText(k.t)}${time}${g.stadium ? `, ${g.stadium}` : ""}. ${events ? "Qollar, s" : "S"}on nəticələr və əvvəlki görüşlər.` };
}

function leaguePage(l, u) {
  const done = played(l.games).reverse().slice(0, 20), ahead = [...u.wait(l.games), ...u.ahead(l.games).slice(0, 20)];
  const teams = Object.keys(l.doc.teams).filter(s => urlSlug(s) && l.doc.teams[s]?.name).sort((a, b) => nameIn(l, a).localeCompare(nameIn(l, b), "az")), own = teams.filter(s => u.has(teamPath(l.kind, s)));
  const tables = l.groups.map(g => `${l.groups.length > 1 && g.name ? `<h3>${esc(g.name)}</h3>` : ""}${u.table(l, g)}`).join("");
  const has = [tables && "turnir cədvəli", done.length && "nəticələr", ahead.length && "qarşıdakı oyunlar"].filter(Boolean).join(", ") || "komandalar";
  const body = `<p>${esc(l.name)}${l.season ? `, ${esc(l.season)}` : ""}: ${esc(has)}.</p>
${appLink(l.id, "Canlı hesab saytda")}
${tables ? `<h2>Turnir cədvəli</h2>${tables}` : ""}
${ahead.length ? `<h2>Qarşıdakı oyunlar</h2>${u.list(ahead)}` : ""}
${done.length ? `<h2>Son nəticələr</h2>${u.list(done)}` : ""}
${own.length ? `<h2>Komandalar</h2><p class="l">${own.map(s => u.team(l, s)).join(" ")}</p>` : ""}
${u.source([l])}`;
  return { rel: leaguePath(l.id), title: `${l.name}${l.season ? ` ${l.season}` : ""}: ${has}`, h1: `${l.name}: ${has}`, crumbs: [["Komandalar və liqalar", `${SITE}idman/komanda/`]], body,
    desc: `${l.name}${l.season ? `, ${l.season}` : ""}: ${has}. Oyun vaxtları Bakı vaxtı ilə.` };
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

function newsRows(root, app) {
  const rows = new Map();
  for (const f of ["data/news.json", "data/arxiv/idman.json"]) for (const a of readJson(path.join(root, f))?.articles || []) {
    // Səhifə azərbaycancadır: xarici dilli başlıq (lentdə idman mənbələri ruscadır) buraya düşmür. Qırmızı xətt 2: qayda topics.cjs ilə eynidir.
    if (a?.category === "idman" && (a.lang || "az") === "az" && a.sourceUrl && a.title && !rows.has(a.sourceUrl) && !app.policyViolation(a)) rows.set(a.sourceUrl, a);
  }
  return [...rows.values()];
}

const quoted = name => new RegExp(`["«“„'‘]\\s*${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`, "iu");
const dirs = d => { try { return fs.readdirSync(d, { withFileTypes: true }).filter(e => e.isDirectory() && SAFE.test(e.name)).map(e => e.name); } catch { return []; } };
function onDisk(root) {
  const out = new Set();
  for (const kind of ["komanda", "liqa"]) for (const s of dirs(path.join(root, "idman", kind))) out.add(`idman/${kind}/${s}/`);
  for (const l of dirs(path.join(root, "idman/oyun"))) for (const s of dirs(path.join(root, "idman/oyun", l))) out.add(`idman/oyun/${l}/${s}/`);
  return out;
}

async function run(root, { now = Date.now(), app = loadApp(root), aheadD = AHEAD_D, pastD = PAST_D } = {}) {
  const model = load(root), rules = await loadRules(root, app), stories = readJson(path.join(root, "xeber/index.json")) || {};
  const file = rel => path.join(root, rel, "index.html"), old = onDisk(root), rows = newsRows(root, app), finder = rules.newsFinder(rows);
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
  // (Səbail, Şimal, Xankəndi): mətbuat klubu dırnaqda yazır, dırnaqsız ad rayonun xəbəridir.
  const newsOf = t => {
    const l = t.leagues.find(x => x.id === "avroliqa") || t.leagues[0], own = t.kind === "nat" || !!topicFor(t);
    return finder.newsOf(l.doc.teams[t.slug], l.kind === "nat" ? { ...l.doc, nat: true } : l.doc).filter(a => own || [t.slug, ...(t.also || [])].some(s => a.tp?.includes(s)) && (!l.az || quoted(t.name).test(app.decode(`${a.title} ${a.summary || ""}`))));
  };
  const pages = new Set(), frozen = new Set(), news = new Map(), teams = [], used = new Set([HUB]);
  for (const l of model.broken) { // faylı oxunmayan liqa: köhnə səhifələr olduğu kimi
    for (const rel of old) if (rel === leaguePath(l.id) || rel.startsWith(`idman/oyun/${l.id}/`)) frozen.add(rel);
    for (const s of l.teams || []) { const rel = teamPath(kindOf(l), s); if (old.has(rel)) frozen.add(rel); }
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
  for (const l of model.leagues) pages.add(leaguePath(l.id));
  pages.add(HUB);
  const games = [];
  for (const l of model.leagues) for (const x of l.games) {
    if (!x.k || x.g.day || !SAFE.test(x.rel.split("/")[3])) continue;
    if (x.k.t > now + aheadD * DAY || !(l.az && scored(x.g)) && x.k.t < now - pastD * DAY) continue;
    if (!pages.has(teamPath(l.kind, x.g.home)) && !pages.has(teamPath(l.kind, x.g.away))) continue;
    pages.add(x.rel); games.push(x);
  }
  for (const rel of frozen) pages.add(rel);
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
    const ok = was.filter(i => i?.u && i.t && !app.policyViolation(asRow(i))), byUrl = new Map();
    for (const i of [...news.get(t.key), ...ok]) if (!byUrl.has(i.u) && !(Date.parse(i.d) < now - NEWS_D * DAY)) byUrl.set(i.u, i);
    const items = [...byUrl.values()].sort((a, b) => String(b.d).localeCompare(String(a.d))).slice(0, NEWS);
    const soft = ok.length === was.length && same(rel, at, page(was)); // xəbərdən başqa heç nə dəyişməyib
    if (soft && (json(items) === json(was) || now - Date.parse(at) < NEWS_MS)) stamps.set(rel, at); else put(rel, page(items));
    count.komanda++;
  }
  for (const x of games) { step(gamePage(x, model, u, rules)); count.oyun++; }
  for (const l of model.leagues) { step(leaguePage(l, u)); count.liqa++; }
  step({ ...hubPage(model.leagues, u), data: { topics: Object.fromEntries(Object.entries(topics).map(([s, t]) => [s, teamPath(t.kind, t.slug)]).filter(([, rel]) => pages.has(rel))) } });
  for (const rel of frozen) if (stampOf(rel)) stamps.set(rel, stampOf(rel));
  let removed = 0;
  for (const rel of old) if (!pages.has(rel)) { fs.rmSync(path.join(root, rel), { recursive: true, force: true }); removed++; }

  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${[...stamps].sort((a, b) => a[0] < b[0] ? -1 : 1).map(([rel, at]) => `<url><loc>${SITE}${rel}</loc><lastmod>${at}</lastmod></url>`).join("\n")}\n</urlset>\n`;
  const map = path.join(root, "sitemap-idman.xml");
  if (readText(map) !== xml) fs.writeFileSync(map, xml);
  return { ...count, written, removed, frozen: frozen.size, broken: model.broken.map(l => l.id), pages: [...stamps.keys()] };
}

module.exports = { run, load, kick, urlSlug, teamPath, leaguePath, HUB, AHEAD_D, PAST_D, MAX_DEL, NEWS_MS, CSP };
if (require.main === module) run(path.resolve(process.argv[2] || ".")).then(r => console.log(`komanda səhifələri: ${r.komanda} komanda, ${r.oyun} oyun, ${r.liqa} liqa; ${r.written} yazıldı, ${r.removed} silindi${r.broken.length ? `, oxunmadı: ${r.broken.join(", ")}` : ""}`))
  .catch(e => { console.error("komanda səhifələri:", e?.stack || e); process.exitCode = 1; });
