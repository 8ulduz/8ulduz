#!/usr/bin/env node
// Rayon və idman mövzu səhifələri (sahib, 2026-11-06): Google «Quba xəbərləri», «Qarabağ futbol xəbərləri» kimi axtarışlarda
// bizi tapsın. Saytda rayon/idman seçimi yalnız düymə ilə idi (ünvan dəyişmirdi), axtarış sistemi onu görmürdü.
// pipeline.sh publish_main hər main yazılışında işlədir: node .github/scripts/topics.cjs <repo>
//   rayon/<slug>/index.html  — Bölgələrin hər bölgəsi və rayonu (app.js REGION_TABS)
//   idman/<slug>/index.html  — İdmanın hər alt bölməsi və komandası (app.js SPORT_TABS)
//   movzu/<bölmə>/<mövzu>/   — bölmənin alt mövzusu («Dünya» → «ABŞ»; assets/bolme.js TABS, serverin etiketi movzu.py; 2026-12-25): saytda
//                              yalnız #/bolme/dunya?m=ABŞ idi
//   bolmeler/, menbeler/     — bütün bölmə və mövzuların siyahısı; xəbəri götürülən mənbələr (data/sources.json)
//   sitemap-movzu.xml        — yalnız ən azı MIN_INDEX xəbəri olan səhifələr (boş səhifə Google-da saytın dəyərini salır)
// Xəbər seçimi app.js-in öz clubMatches()-i ilədir: səhifədəki siyahı saytdakı düymə ilə eynidir, qayda iki yerdə yazılmır.
// Arxiv 1-2 günlükdür; hər səhifə öz siyahısını saxlayır (KEEP_DAYS gün, KEEP xəbər), səhifənin içindəki JSON-dan oxunur.
// Səhifələr skriptsizdir (yüngül, sürət qırmızı xətti); bir səhifə ən çox REWRITE_MS-dən bir yazılır (repo tarixçəsi şişməsin).
// JSON (~7 KB) </main>-dən sonradır (2026-11-24): başlıqda olanda brauzer h1-ə və siyahıya çatmamış onu oxuyurdu. TPL şablonun
// versiyasıdır: dəyişəndə hər səhifə bir dəfə, REWRITE_MS-i gözləmədən yenidən yazılır (xəbəri dəyişməyən səhifə köhnə qalmasın).
"use strict";
const fs = require("node:fs"), path = require("node:path"), vm = require("node:vm");

const SITE = "https://8ulduz.az/";
// «Telegram-da izlə» botu (izle.cjs): adı assets/config.js tgBot-dadır; boşdursa düymə yoxdur.
const botOf = root => { try { return (fs.readFileSync(path.join(root, "assets/config.js"), "utf8").match(/tgBot:\s*"([A-Za-z0-9_]{5,32})"/) || [])[1] || ""; } catch { return ""; } };
const KEEP_DAYS = 30, KEEP = 30, MIN_INDEX = 3, REWRITE_MS = 60 * 60e3, SUB_REWRITE_MS = 6 * 3600e3, TPL = 3; // alt mövzu səhifəsi 6 saatdan bir: 58 səhifə hər saat yazılsa repo tarixçəsi şişər
const KINDS = { rayon: { tabs: "REGION_TABS", section: "bolgeler", label: "Bölgələr" }, idman: { tabs: "SPORT_TABS", section: "idman", label: "İdman" } };
const placeOf = t => t.kind === "movzu" ? t : KINDS[t.kind]; // { section, label }: mövzunun bölməsi

// Lentdəki başlıqlarda HTML işarələri qala bilir (&quot;): əvvəl açılır, sonra bir dəfə qaçırılır.
const NAMED = { amp: "&", lt: "<", gt: ">", quot: "\"", apos: "'", nbsp: " ", ndash: "–", mdash: "—", laquo: "«", raquo: "»", hellip: "…", ldquo: "“", rdquo: "”", lsquo: "‘", rsquo: "’" };
const unent = s => String(s ?? "").replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => e[0] === "#" ? (n => n > 0 && n < 0x110000 ? String.fromCodePoint(n) : m)(e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10)) : NAMED[e.toLowerCase()] ?? m);
const esc = s => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
function slugify(s) {
  return String(s).toLocaleLowerCase("az").replace(/ə/g, "e").replace(/ı/g, "i").replace(/ö/g, "o").replace(/ü/g, "u").replace(/ş/g, "s")
    .replace(/ç/g, "c").replace(/ğ/g, "g").normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

// app.js brauzer mühitində (prerender.cjs ilə eyni üsul): yalnız mövzu siyahıları və seçim funksiyası lazımdır.
function loadApp(root, sub = false) {
  const context = vm.createContext({
    console: { ...console, log() {}, warn() {}, info() {} }, Map, Set, URL, Date, AbortController, setTimeout, clearTimeout, performance,
    addEventListener() {}, localStorage: { getItem() { return null; }, setItem() {}, removeItem() {} },
    location: { hash: "#/", href: SITE }, navigator: { onLine: true }, history: { replaceState() {} },
    document: { documentElement: { dataset: {}, style: {} }, addEventListener() {}, querySelector() { return null; }, querySelectorAll() { return []; },
      createElement() { return { _v: "", set innerHTML(v) { this._v = String(v); }, get innerHTML() { return this._v; }, get value() { return this._v; }, content: {}, children: [] }; } },
    matchMedia: () => ({ matches: false }), requestAnimationFrame: () => 0, SITE_CONFIG: {},
  });
  context.window = context;
  vm.runInContext(fs.readFileSync(path.join(root, "assets/content-policy.js"), "utf8"), context);
  vm.runInContext(fs.readFileSync(path.join(root, "assets/app.js"), "utf8").split(/\r?\napplyPrefs\(\);\r?\n/)[0], context);
  // xariciPozur: lentin mənbə siyahısında (content-policy.js azSources/worldSources) OLMAYAN xarici mənbənin mətni — dünya videoları və X
  // videoları (video-dunya.cjs). policyViolation belə mənbəni bütünlüklə rədd edir (siyahı lent üçündür); burada qırmızı xətt 2-nin xarici
  // mənbə qaydası tətbiq olunur: mətndə Azərbaycan və rəhbərliyi (azTerms) olmamalı, ünvan bağlı sayt (blockedHosts) olmamalıdır.
  // Qayda faylı yüklənməyibsə hər şey rədd olunur.
  // Bölmələrin alt mövzuları (assets/bolme.js): saytda bölmə açılanda əlavə olunur (app.js import), burada hamısı birdən. Yalnız səhifə yazan
  // run() istəyir (sub): Telegram izləmə botu (izle.cjs), video və sosial skriptlər topics()/clubMatches-i əvvəlki siyahı ilə oxuyur.
  const bolme = path.join(root, "assets/bolme.js");
  if (sub && fs.existsSync(bolme)) vm.runInContext(`${fs.readFileSync(bolme, "utf8").replace(/^export /gm, "")};\nfor (const s of Object.keys(TABS)) add(s, SUB_TABS, SPORT_BY_NAME);`, context);
  const app = vm.runInContext(`({ SUB_TABS, clubMatches, policyViolation, REGION_TABS, SPORT_TABS, SPORT_TEAMS, CATS, CITIES, wxCode, decode, byDate, ordTur,
    menbe: name => { const az = POLICY?.azSources[name], host = (az || POLICY?.worldSources[name])?.[0]; return host && !onHost(host, POLICY.blockedHosts) ? { az: !!az, host } : null; },
    xariciPozur: a => !POLICY || !POLICY_AZ || onHost(hostOf(String(a?.sourceUrl ?? "")), POLICY.blockedHosts || []) || policyTest(POLICY_AZ, \`\${a?.title || ""} \${a?.summary || ""}\`) })`, context);
  // Sahibin istisnası (sahib, 2026-12-11: Heydər Əliyev videoları bota göndərildi, «Müxalifət deyil»; seçim: «Yalnız mənim göndərdiyim»):
  // sahibin Telegram botuna ÖZÜ göndərdiyi video Azərbaycan və rəhbərliyi mövzusunda olsa da xarici mənbə qaydasından keçir. Bağlı sayt
  // (blockedHosts) yenə rədd olunur; müxalifət hesabı və mətni sahib-bot.cjs-də və video yollarında ayrıca yoxlanır. Avtomatik seçimə aid deyil.
  // Tanınma: xeber.json-da sahibBot (montaj, YouTube, TikTok) və ya seçim anında SAHIB_IZIN_ID (sosial-video.cjs sahibSec) — X status nömrəsi.
  const xarici = app.xariciPozur;
  app.xariciPozur = a => (sahibIzin(a) ? xarici({ ...a, title: "", summary: "" }) : xarici(a));
  return app;
}
function sahibIzin(a, env = process.env) {
  if (Number(a?.sahibBot) === 1) return true;
  const id = String(env.SAHIB_IZIN_ID || "");
  return /^\d{5,25}$/.test(id) && new RegExp(`/status/${id}(?!\\d)`).test(String(a?.sourceUrl ?? a?.link ?? ""));
}

// Klub mövzuları: app.js-in komanda.js-ə verdiyi siyahı ilə eynidir (mountTeam topics).
const sportTeams = app => app.SPORT_TEAMS.flatMap(g => g.items).filter(t => t.name !== "Milli komanda");

// Hər mövzu: bölgə/alt bölmə və onun içindəki rayonlar/komandalar. parent: üst mövzu (keçidlər üçün).
function topics(app) {
  const out = [];
  for (const [kind, k] of Object.entries(KINDS)) {
    for (const t of app[k.tabs]) {
      const top = { kind, name: t.name, label: t.label || t.name, slug: slugify(t.name), parent: null };
      out.push(top);
      for (const g of t.groups || []) for (const i of g.items) out.push({ kind, name: i.name, label: i.name, slug: slugify(i.name), parent: top, group: g.group || "" });
    }
  }
  for (const c of app.CATS || []) if (!Object.values(KINDS).some(k => k.section === c.slug)) for (const t of app.SUB_TABS?.[c.slug] || [])
    if (t.tp) out.push({ kind: "movzu", name: t.name, label: t.label, slug: `${c.slug}/${t.tp}`, parent: null, section: c.slug, sectionLabel: c.label });
  const seen = new Set();
  return out.filter(t => t.slug && !seen.has(t.kind + "/" + t.slug) && seen.add(t.kind + "/" + t.slug));
}

function readRows(root) {
  const rows = new Map();
  const add = list => { for (const a of list || []) if (a?.sourceUrl && a.title && !rows.has(a.sourceUrl)) rows.set(a.sourceUrl, a); };
  const read = f => { try { return JSON.parse(fs.readFileSync(path.join(root, f), "utf8")).articles; } catch { return []; } };
  add(read("data/news.json"));
  let arx = [];
  try { arx = fs.readdirSync(path.join(root, "data/arxiv")).filter(f => f.endsWith(".json")); } catch {}
  for (const f of arx) add(read("data/arxiv/" + f));
  return [...rows.values()];
}

function heading(t) {
  if (t.kind === "rayon") return { h1: `${t.label} xəbərləri`, title: `${t.label} xəbərləri — son xəbərlər`, desc: `${t.label}: rayon və şəhərdən son xəbərlər, hadisələr, açılışlar. Azərbaycan saytlarından bir yerdə — 8ulduz.` };
  if (t.kind === "movzu") return { h1: `${t.label} xəbərləri`, title: `${t.label} xəbərləri — ${t.sectionLabel}`, desc: `${t.label}: «${t.sectionLabel}» bölməsinin bu mövzuda son xəbərləri, mənbələri ilə bir yerdə — 8ulduz.` };
  const what = t.parent && t.parent.name === "Futbol" ? `${t.label} futbol klubu` : t.parent ? `${t.label} (${t.parent.label})` : t.label;
  return { h1: `${what} xəbərləri`, title: `${what} xəbərləri — son idman xəbərləri`, desc: `${what}: son xəbərlər, nəticələr və transferlər bir yerdə — 8ulduz.` };
}

const PAGE = `<!doctype html>
<html lang="az">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>__TITLE__ — 8ulduz</title>
<meta name="description" content="__DESC__" />
__ROBOTS__<link rel="canonical" href="__URL__" />
<meta name="theme-color" content="#15233b" />
<meta property="og:type" content="website" /><meta property="og:site_name" content="8ulduz" /><meta property="og:title" content="__TITLE__" />
<meta property="og:description" content="__DESC__" /><meta property="og:url" content="__URL__" /><meta property="og:image" content="${SITE}assets/og-default.png" />
<meta property="og:locale" content="az_AZ" />
<link rel="icon" href="${SITE}assets/icon-192.png" sizes="192x192" />
<script type="application/ld+json">__LD__</script>
<style>body{margin:0;font:17px/1.5 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;background:#15233b;color:#d5deeb}main{max-width:760px;margin:0 auto;padding:16px}a{color:#d6bd80}h1{font-size:1.5em;margin:.4em 0 .2em;color:#fff}ul{padding-left:1.2em}li{margin:0 0 1em}li>a{font-weight:600;text-decoration:none}small{display:block;color:#aabbd2}.go{display:inline-block;margin:.6em 0 1em;padding:8px 14px;border-radius:999px;background:#d6bd80;color:#15233b;font-weight:700;text-decoration:none}.rel a{display:inline-block;margin:0 10px 6px 0}@media(prefers-color-scheme:light){body{background:#f6f4ee;color:#172b4d}h1{color:#172b4d}a{color:#19385f}small{color:#465773}.go{background:#19385f;color:#fff}}</style>
</head>
<body><main>
<p><a href="${SITE}">8ULDUZ</a> › <a href="${SITE}bolme/__SECTION__/">__SECTION_LABEL__</a>__CRUMB__</p>
<h1>__H1__</h1>
<p>__INTRO__</p>
<a class="go" href="__APP__">Son xəbərləri saytda aç</a>__TG__
__ITEMS__
__SVC__
__REL__
<p><a href="${SITE}bolmeler/">Bütün bölmələr və mövzular</a> · <a href="${SITE}icmal/">Günün icmalı</a> · <a href="https://t.me/sekkizulduz_az">Telegram kanalımız</a> · <a href="${SITE}">8ULDUZ — bütün xəbərlər</a></p>
</main>
<script type="application/json" id="movzu">__DATA__</script>
</body>
</html>
`;

const AZ_MONTHS = ["yanvar", "fevral", "mart", "aprel", "may", "iyun", "iyul", "avqust", "sentyabr", "oktyabr", "noyabr", "dekabr"];
function bakuDate(iso) {
  const d = new Date(Date.parse(iso) + 4 * 3600e3);
  return isNaN(d) ? "" : `${d.getUTCDate()} ${AZ_MONTHS[d.getUTCMonth()]}, ${String(d.getUTCHours()).padStart(2, "0")}:${String(d.getUTCMinutes()).padStart(2, "0")}`;
}

function oldItems(file) {
  try {
    const m = fs.readFileSync(file, "utf8").match(/<script type="application\/json" id="movzu">([\s\S]*?)<\/script>/);
    const d = JSON.parse(m[1].replace(/\\u003c/g, "<"));
    return { items: Array.isArray(d.items) ? d.items : [], at: Number(d.at) || 0, svc: String(d.svc || ""), v: Number(d.v) || 1 };
  } catch { return { items: [], at: 0, svc: "", v: 0 }; }
}

// Rayonun namaz və hava səhifələri (updater.py write_subpages; sahib 2026-11-13): yalnız səhifəsi yazılmış olanlara keçid verilir.
// Şəhər ünvanı defissizdir (updater.city_slug); «abseron-xizi» kimi bölgənin öz səhifəsi yoxdur, keçid də çıxmır.
const SERVICES = [["namaz", t => `${t.label}: namaz vaxtları`], ["hava", t => `${t.label}: hava proqnozu`]];
// Klubun və ya liqanın səhifəsi (oyunlar, nəticələr, cədvəl; komanda-sehife.cjs): uyğunluğu o skript hesablayıb siyahı səhifəsində saxlayır.
function teamPages(root) {
  try { return JSON.parse(fs.readFileSync(path.join(root, "idman/komanda/index.html"), "utf8").match(/<script type="application\/json" id="xeber">([\s\S]*?)<\/script>/)[1]).topics || {}; } catch { return {}; }
}
function services(root, t, teams = {}) {
  if (t.kind !== "rayon") {
    const rel = t.kind === "idman" && Object.hasOwn(teams, t.slug) ? String(teams[t.slug]) : "";
    return /^idman\/(?:komanda\/(?:[a-z0-9-]+\/)?|liqa\/[a-z0-9-]+\/|transfer\/)$/.test(rel) && fs.existsSync(path.join(root, rel, "index.html")) ? rel : "";
  }
  const slug = t.slug.replace(/-/g, "");
  return SERVICES.filter(([dir]) => fs.existsSync(path.join(root, "bolme", dir, slug, "index.html"))).map(([dir]) => dir).join(",");
}

function page(t, items, all, stories, now, bot = "", svc = "") {
  const { h1, title, desc } = heading(t);
  const url = `${SITE}${t.kind}/${t.slug}/`, k = { section: placeOf(t).section, label: t.sectionLabel || placeOf(t).label };
  const app = `${SITE}#/bolme/${k.section}?m=${encodeURIComponent(t.name)}`;
  const href = i => stories[i.i] ? `${SITE}xeber/${i.i}/` : i.i ? `${SITE}#/xeber/${encodeURIComponent(i.i)}?b=${encodeURIComponent(i.c || k.section)}` : i.u;
  const list = items.length
    ? `<ul>${items.map(i => `<li><a href="${esc(href(i))}">${esc(i.t)}</a><small>${esc(i.s)}${i.d ? " · " + esc(bakuDate(i.d)) : ""}</small></li>`).join("")}</ul>`
    : `<p>Son ${KEEP_DAYS} gündə bu mövzuda xəbər yoxdur. Yeni xəbər çıxan kimi burada görünəcək.</p>`;
  const kin = all.filter(x => x.kind === t.kind && x.section === t.section && x !== t && (t.kind === "movzu" || (t.parent ? x.parent === t.parent || x === t.parent : x.parent === t)));
  const rel = kin.length ? `<p class="rel"><b>${t.parent || t.kind === "movzu" ? "Digər" : "Daxilində"}:</b> ${kin.map(x => `<a href="${SITE}${x.kind}/${x.slug}/">${esc(x.label)}</a>`).join(" ")}</p>` : "";
  const city = t.slug.replace(/-/g, ""), has = svc ? svc.split(",") : [];
  const svcLinks = t.kind === "idman" ? (svc ? `<p class="rel"><b>${svc === "idman/transfer/" ? `Siyahılar:</b> <a href="${SITE}${svc}">Futbol transferləri: klubların gələnləri və gedənləri` : `Oyunlar:</b> <a href="${SITE}${svc}">${svc === "idman/komanda/" ? "Komandalar və liqalar" : esc(t.label)}: oyunlar, nəticələr və cədvəl`}</a></p>` : "") : has.length ? `<p class="rel"><b>Xidmətlər:</b> ${SERVICES.filter(([dir]) => has.includes(dir)).map(([dir, text]) => `<a href="${SITE}bolme/${dir}/${city}/">${esc(text(t))}</a>`).join(" ")}</p>` : "";
  const crumb = t.parent ? ` › <a href="${SITE}${t.kind}/${t.parent.slug}/">${esc(t.parent.label)}</a>` : "";
  const intro = items.length ? `Son ${KEEP_DAYS} gündə ${esc(t.label)} haqqında ${items.length} xəbər. Siyahı avtomatik yenilənir.` : esc(desc);
  const ld = { "@context": "https://schema.org", "@type": "CollectionPage", name: h1, url, inLanguage: "az",
    breadcrumb: { "@type": "BreadcrumbList", itemListElement: [{ "@type": "ListItem", position: 1, name: "8ULDUZ", item: SITE }, { "@type": "ListItem", position: 2, name: k.label, item: `${SITE}bolme/${k.section}/` },
      ...(t.parent ? [{ "@type": "ListItem", position: 3, name: t.parent.label, item: `${SITE}${t.kind}/${t.parent.slug}/` }] : []), { "@type": "ListItem", position: t.parent ? 4 : 3, name: t.label, item: url }] } };
  const json = o => JSON.stringify(o).replace(/</g, "\\u003c");
  // Bir keçid, funksiya ilə: String.replace(sətir, sətir) başlıqdakı «$$», «$'», «$&» işarələrini nümunə kimi oxuyur — «pu$$y»
  // «pu$y» olurdu, «50 milyon $'lık» isə şablonun qalanını JSON blokuna yapışdırıb səhifəni sındırırdı (2026-11-12).
  const fill = { TITLE: esc(title), DESC: esc(desc), URL: url, ROBOTS: items.length >= MIN_INDEX ? "" : '<meta name="robots" content="noindex, follow" />\n',
    LD: json(ld), DATA: json(svc ? { name: t.name, at: now, v: TPL, svc, items } : { name: t.name, at: now, v: TPL, items }), SVC: svcLinks, SECTION: k.section, SECTION_LABEL: k.label,
    CRUMB: crumb, H1: esc(h1), INTRO: intro, APP: esc(app), TG: bot && t.kind !== "movzu" ? ` <a class="go" href="https://t.me/${bot}?start=${t.kind === "rayon" ? "r" : "i"}_${t.slug}" rel="noopener">📩 Telegram-da izlə</a>` : "", ITEMS: list, REL: rel };
  return PAGE.replace(/__([A-Z0-9]+(?:_[A-Z0-9]+)*)__/g, (all, name) => Object.hasOwn(fill, name) ? fill[name] : all);
}

// ------------------------------------------------------------------ bolmeler/, menbeler/ (2026-12-25: yalnız #/bolmeler, #/menbeler idi)
function plain({ rel, title, h1, desc, body }) {
  const url = SITE + rel, ld = { "@context": "https://schema.org", "@type": "CollectionPage", name: h1, url, inLanguage: "az", breadcrumb: { "@type": "BreadcrumbList", itemListElement: [{ "@type": "ListItem", position: 1, name: "8ULDUZ", item: SITE }, { "@type": "ListItem", position: 2, name: h1, item: url }] } };
  const head = PAGE.slice(0, PAGE.indexOf("<body>")).replace(/__([A-Z]+)__/g, (all, n) => ({ TITLE: esc(title), DESC: esc(desc), URL: url, ROBOTS: "", LD: JSON.stringify(ld).replace(/</g, "\\u003c") })[n] ?? all);
  return `${head}<body><main>\n<p><a href="${SITE}">8ULDUZ</a> › ${esc(h1)}</p>\n<h1>${esc(h1)}</h1>\n${body}\n<p><a href="${SITE}bolmeler/">Bölmələr</a> · <a href="${SITE}menbeler/">Mənbələr</a> · <a href="${SITE}haqqinda/">Haqqımızda</a> · <a href="${SITE}">8ULDUZ — bütün xəbərlər</a></p>\n</main>\n</body>\n</html>\n`;
}
function sectionsPage(root, app, all) {
  const a = (rel, text) => `<a href="${SITE}${rel}">${esc(text)}</a>`, has = rel => fs.existsSync(path.join(root, rel, "index.html"));
  const kids = xs => xs.length ? `<p class="rel">${xs.map(t => a(`${t.kind}/${t.slug}/`, t.label)).join(" ")}</p>` : "";
  const cats = app.CATS.filter(c => has(`bolme/${c.slug}/`)).map(c => {
    const own = all.filter(t => placeOf(t).section === c.slug), tops = own.filter(t => !t.parent), low = tops.filter(t => own.some(x => x.parent === t));
    return `<h2>${a(`bolme/${c.slug}/`, c.label)}</h2>\n<p>${esc(c.description || "")}</p>\n${kids(tops)}${low.map(t => `<h3>${esc(t.label)}</h3>${kids(own.filter(x => x.parent === t))}`).join("\n")}`;
  });
  const services = [["bolme/video/", "Videolent"], ["bolme/tixac/", "Tıxac xəritəsi və yol vəziyyəti"], ["bolme/valyuta/", "Valyuta məzənnəsi"], ["bolme/namaz/", "Namaz vaxtları"], ["bolme/hava/", "Hava proqnozu"], ["bolme/cedvel/", "Premyer Liqa cədvəli"],
    ["idman/komanda/", "Komandalar və liqalar"], ["idman/transfer/", "Futbol transferləri"], ["icmal/", "Günün icmalı"], ["xeber/gun/", "Xəbər arxivi"], ["menbeler/", "Mənbələr"]].filter(([rel]) => rel === "menbeler/" || has(rel));
  return { rel: "bolmeler/", title: "Bölmələr və mövzular", h1: "Bölmələr və mövzular", desc: "8ulduz-un bütün bölmələri, mövzuları, bölgələri və xidmətləri bir siyahıda.", body: `${cats.join("\n")}\n<h2>Xidmətlər</h2>\n<ul>${services.map(([rel, t]) => `<li>${a(rel, t)}</li>`).join("")}</ul>` };
}
function sourcesPage(root, app) {
  let rows = []; try { rows = JSON.parse(fs.readFileSync(path.join(root, "data/sources.json"), "utf8")).sources || []; } catch {}
  // Saytın adı və ünvanı reyestrdəndir (content-policy.js), lentin ünvanından yox: AZƏRTAC Telegram, Xalq qəzeti Google News lentindən
  // oxunur. Reyestrdə olmayan (YouTube kanalı) və bağlı sayt (qırmızı xətt 2) siyahıya düşmür.
  const az = new Map(), world = new Map();
  for (const s of rows) { const m = app.menbe(s?.name); if (m) (m.az ? az : world).set(s.name, m.host); }
  const n = az.size + world.size;
  if (!n) return null;
  const list = m => `<ul>${[...m].sort(([x], [y]) => x.localeCompare(y, "az")).map(([name, host]) => `<li>${esc(name)} <a href="https://${esc(host)}/" rel="noopener">${esc(host)}</a></li>`).join("")}</ul>`;
  return { rel: "menbeler/", title: "Xəbər mənbələri", h1: "Xəbər mənbələri", desc: `8ulduz-un xəbər götürdüyü ${n} sayt: Azərbaycan və dünya mətbuatı.`,
    body: `<p>8ulduz ${n} saytın xəbərlərini avtomatik toplayır, hər xəbərdə mənbənin adını və keçidini göstərir. Mətnlərin hüququ mənbələrə aiddir.</p>\n${az.size ? `<h2>Azərbaycan mətbuatı</h2>\n${list(az)}\n` : ""}${world.size ? `<h2>Dünya mətbuatı</h2>\n${list(world)}` : ""}` };
}

function run(root, { now = Date.now(), app = loadApp(root, true) } = {}) {
  const rows = readRows(root).filter(a => !app.policyViolation(a));
  let stories = {};
  try { stories = JSON.parse(fs.readFileSync(path.join(root, "xeber/index.json"), "utf8")) || {}; } catch {}
  const all = topics(app), cutoff = now - KEEP_DAYS * 86400e3, map = [], bot = botOf(root), teams = teamPages(root);
  let written = 0;
  for (const t of all) {
    const pool = t.kind === "rayon" ? rows.filter(a => a.category !== "idman") : rows.filter(a => a.category === placeOf(t).section && (t.kind === "idman" || (a.lang || "az") === "az"));
    const fresh = pool.filter(a => app.clubMatches(a, t.name)).map(a => ({ i: a.id || "", t: unent(a.title).replace(/<[^>]+>/g, "").trim(), u: a.sourceUrl, s: unent(a.source || ""), d: a.publishedAt || "", c: a.category || "" }));
    const file = path.join(root, t.kind, t.slug, "index.html"), old = oldItems(file);
    // Qırmızı xətt 2: səhifədə saxlanan köhnə xəbərlər də hər dəfə qaydadan keçir (2026-11-29 auditi). Əvvəl yalnız lentin təzə
    // xəbəri yoxlanırdı: sonradan bağlanan mənbə və ya silinən xəbər səhifədə 30 gün qalırdı. Belə xəbər çıxanda səhifə dərhal yazılır.
    const oldOk = old.items.filter(i => !app.policyViolation({ title: i?.t, summary: "", source: i?.s, sourceUrl: i?.u, category: i?.c }));
    const byUrl = new Map();
    for (const i of [...fresh, ...oldOk]) if (i?.u && i.t && !byUrl.has(i.u) && (Date.parse(i.d) || now) >= cutoff) byUrl.set(i.u, i);
    const items = [...byUrl.values()].sort((a, b) => String(b.d).localeCompare(String(a.d))).slice(0, KEEP);
    const same = JSON.stringify(items) === JSON.stringify(old.items);
    const exists = fs.existsSync(file), svc = services(root, t, teams);
    // Xidmət keçidi yarananda (və ya itəndə) və şablon dəyişəndə səhifə bir dəfə gözləmədən yazılır: yoxsa xəbəri dəyişməyən rayon
    // keçidsiz (və ya köhnə düzülüşdə) qalardı.
    const write = !exists || svc !== old.svc || old.v !== TPL || oldOk.length !== old.items.length || (!same && now - old.at >= (t.kind === "movzu" ? SUB_REWRITE_MS : REWRITE_MS));
    if (write) {
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, page(t, items, all, stories, now, bot, svc));
      written++;
    }
    const kept = write ? items : old.items;
    if (kept.length >= MIN_INDEX) map.push({ loc: `${SITE}${t.kind}/${t.slug}/`, last: String(kept[0]?.d || "").slice(0, 10) });
  }
  for (const p of [sectionsPage(root, app, all), sourcesPage(root, app)]) {
    if (!p) continue; // mənbə siyahısı oxunmur: əvvəlki səhifə qalır
    const file = path.join(root, p.rel, "index.html"), html = plain(p);
    if (!fs.existsSync(file) || fs.readFileSync(file, "utf8") !== html) { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, html); written++; }
  }
  for (const rel of ["bolmeler/", "menbeler/"]) if (fs.existsSync(path.join(root, rel, "index.html"))) map.push({ loc: SITE + rel, last: "" });
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
    map.map(u => `<url><loc>${u.loc}</loc>${u.last ? `<lastmod>${u.last}</lastmod>` : ""}<changefreq>hourly</changefreq></url>`).join("\n") + `\n</urlset>\n`;
  fs.writeFileSync(path.join(root, "sitemap-movzu.xml"), xml);
  return { topics: all.length, written, indexed: map.length };
}

module.exports = { run, slugify, topics, loadApp, sportTeams, sahibIzin, KEEP_DAYS, MIN_INDEX };
if (require.main === module) {
  const r = run(path.resolve(process.argv[2] || "."));
  console.log(`mövzu səhifələri: ${r.topics} mövzu, ${r.written} yazıldı, ${r.indexed} sitemap-də`);
}
