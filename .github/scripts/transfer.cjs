#!/usr/bin/env node
// Futbol transferləri (sahib 2026-12-25: «transferləri də mümkündürsə»). Mənbə: ingiliscə Vikipediyanın «List of … football transfers …» siyahıları
// (CC BY-SA 4.0): kim, haradan, hara, icarə, tarix və məbləğ. Heç nə hesablanmır və təxmin edilmir: siyahıda yazılmayan sahə boş qalır.
// Yazır: data/transfer/<liqa>-<il>-<yay|qis>.json (hər siyahı ayrıca və yalnız sətirləri dəyişəndə: repo tarixçəsi şişməsin).
// Oxuyur: transfer-bolme.cjs (komanda səhifəsinin «Transferlər» bölməsi, idman/transfer/<liqa>/).
// Pipeline-ın yavaş dövrəsində işləyir (pipeline.sh milli_step), xəbər axınına toxunmur. Hər EVERY_MS-dən bir kiçik sorğu bütün siyahıların
// versiyasını soruşur; mətn yalnız versiyası dəyişən siyahı üçün, bir dövrədə ən çox MAX_FETCH ədəd endirilir. Alınmayan siyahının əvvəlki sətirləri qalır.
"use strict";
const fs = require("node:fs"), path = require("node:path");

const UA = "8ulduz.az/1.0 (https://8ulduz.az) transfers"; // milli.cjs ilə eyni qayda
const QUERY = "https://en.wikipedia.org/w/api.php?format=json&formatversion=2&action=query", API = `${QUERY}&prop=revisions&rvslots=main`;
const EVERY_MS = 3 * 3600e3, RETRY_MS = 30 * 60e3, MAX_FETCH = 4, KEEP = 0.7;
// data/futbol-dakı liqa → siyahının adındakı söz (siyahısı olmayan liqa: Səudiyyə, Braziliya, ABŞ).
const LEAGUES = { "premyer-liqa": "Azerbaijan", ingiltere: "English", ispaniya: "Spanish", italiya: "Italian", almaniya: "German", fransa: "French", turkiye: "Turkish",
  portuqaliya: "Portuguese", hollandiya: "Dutch", belcika: "Belgian", rusiya: "Russian", sotlandiya: "Scottish" };
// Mövsüm iyunda dəyişir: yay siyahısı həmin ilin, qış siyahısı növbəti ilə keçən mövsümündür.
function windows(now) {
  const d = new Date(now), y = d.getUTCFullYear() - (d.getUTCMonth() < 5 ? 1 : 0), next = String((y + 1) % 100).padStart(2, "0");
  return [{ id: `${y}-yay`, name: `Yay ${y}`, title: `summer ${y}`, from: `${y}-02-01`, to: `${y}-12-31` },
    { id: `${y}-qis`, name: `Qış ${y}/${next}`, title: `winter ${y}–${next}`, from: `${y}-10-01`, to: `${y + 1}-06-30` }];
}

// ------------------------------------------------------------------ vikimətn
const POS = { GK: "qapıçı", DF: "müdafiəçi", MF: "yarımmüdafiəçi", FW: "hücumçu" };
const MON = { january: 1, february: 2, march: 3, april: 4, may: 5, june: 6, july: 7, august: 8, september: 9, october: 10, november: 11, december: 12 };
const strip = s => String(s || "").replace(/<!--[\s\S]*?-->/g, "").replace(/<ref[^>]*\/>/gi, "").replace(/<ref[^>]*>[\s\S]*?<\/ref>/gi, "");
// Şablonun parametrləri (daxili şablon və keçidlərdəki «|» bölmür).
function params(body) {
  const out = []; let depth = 0, cur = "";
  for (let i = 0; i < body.length; i++) {
    const two = body.slice(i, i + 2);
    if (two === "{{" || two === "[[") { depth++; cur += two; i++; } else if (two === "}}" || two === "]]") { depth--; cur += two; i++; }
    else if (body[i] === "|" && !depth) { out.push(cur); cur = ""; } else cur += body[i];
  }
  out.push(cur); return out;
}
// Mətnin birinci səviyyə şablonları: [başlanğıc, son, gövdə].
function templates(s) {
  const out = []; let depth = 0, from = 0;
  for (let i = 0; i < s.length - 1; i++) {
    const two = s.slice(i, i + 2);
    if (two === "{{") { if (!depth++) from = i; i++; } else if (two === "}}" && depth) { if (!--depth) out.push([from, i + 2, s.slice(from + 2, i)]); i++; }
  }
  return out;
}
const FLAG = /^(?:#invoke:\s*flag|flag|fbicon|fb\b|fbw\b)/i, DROP = /^(?:ntsh|nts|dunno|citation needed|cn|efn|refn|small|hs|sfn|cite|webarchive|dead link|cref|note)\b/i;
function expand(s) { // şablonu mətnə çevirir
  let out = "", at = 0;
  for (const [a, b, body] of templates(s)) {
    out += s.slice(at, a); at = b;
    const p = params(body), name = p[0].trim().toLowerCase(), pos = p.slice(1).filter(x => !/^\s*[a-z_ -]+=/i.test(x)).map(x => x.trim());
    if (FLAG.test(name)) { // «{{flagu|…}}», «{{flagg|cxx|TUR}}» yalnız bayraqdır; adı da göstərən variantlar (fbw, fb) klub deyil
      out += " ";
    } else if (name === "sortname") out += `${pos[0] || ""} ${pos[1] || ""}`.trim();
    else if (name === "sort") out += expand(pos[1] ?? pos[0] ?? "");
    else if (/^(?:abbr|nowrap|nobr|nobold|ill|interlanguage link|lang|small|tooltip|hover title|sortname2)$/.test(name)) out += expand((name === "lang" ? pos[1] : pos[0]) || "");
    else if (/^dts|^start date|^date$/.test(name)) { const n = pos.map(Number); out += n.length >= 3 && n.every(Number.isFinite) ? `${n[0]}-${String(n[1]).padStart(2, "0")}-${String(n[2]).padStart(2, "0")}` : pos.join(" "); }
    else if (!DROP.test(name)) out += " ";
  }
  return out + s.slice(at);
}
const ent = s => s.replace(/&nbsp;/g, " ").replace(/&ndash;/g, "–").replace(/&amp;/g, "&").replace(/&#0?39;/g, "'");
// Hüceyrənin mətni, birinci keçidin hədəfi və klubun ölkəsi (bayraq şablonunun kodu; siyahının öz ölkəsinin klubu bayraqsızdır).
const COUNTRY = /\{\{\s*(?:#invoke:\s*flagg\s*\|\s*main\s*\|[^|}]*\||flagg\s*\|[^|}]*\||(?:flagicon|flags?|flagu|fbicon)\s*\|)\s*([A-Z]{3})\b/;
function cell(raw) {
  const s = expand(strip(raw)), link = s.match(/\[\[([^\]|]+)(?:\|([^\]]*))?\]\]/);
  const text = ent(s.replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, "$1").replace(/\[https?:\S+\s*([^\]]*)\]/g, "$1").replace(/'{2,}/g, "").replace(/<br\s*\/?>/gi, " ").replace(/<[^>]+>/g, "")).replace(/\s+/g, " ").trim();
  return { text, link: link ? link[1].replace(/#.*/, "").trim() : "", c: String(raw || "").match(COUNTRY)?.[1] || "" };
}
function dateOf(text) {
  let m = text.match(/(\d{4})-(\d{2})-(\d{2})/); if (m) return m[0];
  m = text.match(/(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})/) ; if (m && MON[m[2].toLowerCase()]) return `${m[3]}-${String(MON[m[2].toLowerCase()]).padStart(2, "0")}-${m[1].padStart(2, "0")}`;
  return "";
}
const NONE = /^(?:tbd|tba|tbc|unknown|unknown club|\?+|free agent|unattached|released|without club|none|n\/a|–|-|—|)$/i;
// Sətrin izahı («on loan from X», «was on loan to X, now sold to Y», «end of contract»). Son vəziyyət sayılır; «previously …» keçmişdir.
// { kind, text, link, c }; false: transfer deyil (öz ehtiyat və ya gənclər komandasından keçid); null: tanınmayan yazılış (sətir atılır).
function move(raw, side) {
  const r = read(raw, side); if (!r?.dir) return r;
  const { dir, ...m } = r;
  if (dir === side) return m;
  // «In» bölməsində «loan return from X, later sold to Y»: oyunçu gedib. Tək cümlədə istiqamət bölməyə uyğun deyilsə yazılış səhvdir.
  return /,/.test(raw) && side === "in" ? { ...m, side: dir } : null;
}
function read(raw, side) {
  const parts = strip(raw).split(/,\s*(?=(?:previously|later|now|then|buy clause)\b)/i).filter(p => !/^previously\b/i.test(p.trim())), first = cell(parts[0] || ""), lastRaw = parts.at(-1) || "", last = cell(lastRaw);
  const club = (rawPart, whole) => { const i = rawPart.search(/\b(?:from|to|by|at)\s/i); if (i < 0) return null; const x = cell(rawPart.slice(i).replace(/^\w+\s+/, "").split(/, | \(|; /)[0].replace(/^(?:loan (?:at|to|from)) /i, "")); const dir = /^to\b/i.test(rawPart.slice(i)) ? "out" : /^from\b/i.test(rawPart.slice(i)) ? "in" : ""; return NONE.test(x.text) ? { text: "", link: "", c: "", dir } : { ...x, dir }; };
  const o = last.text, end0 = parts.length > 1, none = { text: "", link: "", c: "" };
  if (/\b(?:promoted|demoted)\b/i.test(o)) return false;
  if (end0 && /\breturned\b/i.test(o)) return null;
  if (/\bretire/i.test(o)) return { kind: "son", ...none };
  const end = parts.length > 1, to = club(lastRaw) || (end ? club(parts[0]) : null);
  if (end && /\b(?:sold|bought|signed|joined|buy clause|permanent)\b/i.test(o)) return to ? { kind: "", text: to.text, link: to.link, c: to.c, dir: to.dir } : null;
  if (/loan return|return(?:ed|s)?\b|end of loan|loan (?:end|spell end|expired)|back from/i.test(o) && !end) return to ? { kind: "qayidis", text: to.text, link: to.link, c: to.c, dir: side } : null;
  if (/\b(?:re)?loan(?:ed)?\b/i.test(o)) return to ? { kind: "icare", text: to.text, link: to.link, c: to.c, dir: to.dir } : null;
  if (/\b(?:from|to|by)\s/i.test(o)) return to ? { kind: "", text: to.text, link: to.link, c: to.c, dir: to.dir } : null;
  if (/\b(?:free age|unattached|released|contract|without club)/i.test(o)) return { kind: "azad", ...none };
  return NONE.test(o) || side === "out" && !first.text ? { kind: "", ...none } : null;
}
// Klub üzrə siyahı: «=== Klub ===» … «In:» / «Out:» … {{Fs player|…|other=from X}}.
function clubLists(text) {
  const rows = []; let club = null, side = "", bad = 0, heads = [];
  const src = strip(text);
  const mark = /^(={2,5})\s*(.+?)\s*\1\s*$|^\W*(In|Out)\s*:?\W*$|\{\{\s*fs (start|player)/gim;
  for (let m; (m = mark.exec(src));) {
    if (m[1]) { club = cell(m[2]); side = ""; heads = []; continue; }
    if (m[3]) { side = m[3].toLowerCase(); heads.push(side); continue; }
    // İspaniya siyahısı: «In» və «Out» başlıqları ardıcıldır, oyunçular sonrakı iki blokdadır (birinci blok gələnlərdir).
    if (m[4].toLowerCase() === "start") { side = heads.shift() || side; continue; }
    const t = templates(src.slice(m.index, m.index + 4000))[0]; if (!t) { bad++; continue; }
    const f = {}; for (const p of params(t[2]).slice(1)) { const i = p.indexOf("="); if (i > 0) f[p.slice(0, i).trim().toLowerCase()] = p.slice(i + 1).trim(); }
    const who = cell(f.name), player = who.text;
    if (!player || !club || !side) { bad++; continue; }
    const mv = move(f.other || "", side);
    if (mv === null) { bad++; continue; }
    if (mv) rows.push({ club: club.text, clubLink: club.link, side: mv.side || side, player, link: who.link, pos: String(f.pos || "").toUpperCase(), other: mv.text, otherLink: mv.link, otherC: mv.c, kind: mv.kind });
  }
  return { rows, bad };
}
// Tarixli cədvəl: Date | Player | Moving from | Moving to | Fee (icarə: Start | End | Player | from | to).
function tables(text) {
  const rows = []; let bad = 0, sec = "";
  const src = strip(text);
  for (const part of src.split(/^(?===[^=])/m)) {
    sec = part.match(/^==\s*(.+?)\s*==/)?.[1] || sec;
    for (const tab of part.split(/^\{\|/m).slice(1)) {
      const lines = tab.split(/^\|\}/m)[0].split(/^\|-.*$/m), head = []; let start = 0;
      for (; start < lines.length; start++) { const hs = [...lines[start].matchAll(/^!(.*)$/gm)].flatMap(m => m[1].split("!!")); if (hs.length) { head.push(...hs.map(h => cell(h.replace(/^[^|\[{]*\|(?!\|)/, "")).text.toLowerCase())); start++; break; } }
      const col = re => head.findIndex(h => re.test(h)), C = { date: col(/^(?:start )?date|^start/), end: col(/^end/), player: col(/player|name/), from: col(/from/), to: col(/\bto\b/), fee: col(/fee/) };
      if (C.player < 0 || C.from < 0 || C.to < 0) continue;
      const span = []; // rowspan: sütun → [qalan, hüceyrə]
      for (const line of lines.slice(start)) {
        const cells = []; let raw = []; // hüceyrələr: sətir başı «|», sətir içi «||»
        let cur = null, depth = 0;
        for (const l of line.split("\n")) { if (/^\|(?!\})/.test(l) && !depth) { if (cur != null) raw.push(cur); cur = l.slice(1); } else if (/^!/.test(l) && !depth) { if (cur != null) raw.push(cur); cur = l.slice(1); } else if (cur != null) cur += "\n" + l; depth = ((cur || "").match(/\{\{/g) || []).length - ((cur || "").match(/\}\}/g) || []).length; }
        if (cur != null) raw.push(cur);
        raw = raw.flatMap(r => { const o = []; let d = 0, c = ""; for (let i = 0; i < r.length; i++) { const two = r.slice(i, i + 2); if (two === "{{" || two === "[[") { d++; c += two; i++; } else if (two === "}}" || two === "]]") { d--; c += two; i++; } else if (two === "||" && !d) { o.push(c); c = ""; i++; } else c += r[i]; } o.push(c); return o; });
        if (!raw.length) continue;
        let i = 0;
        for (let c = 0; c < head.length; c++) {
          if (span[c]?.[0] > 0) { span[c][0]--; cells[c] = span[c][1]; continue; }
          let r = raw[i++]; if (r == null) { cells[c] = ""; continue; }
          const attr = r.match(/^\s*((?:[a-z-]+\s*=\s*(?:"[^"]*"|'[^']*'|[\w%#.;:-]+)\s*)+)\|(?!\|)/i); if (attr) { r = r.slice(attr[0].length); const n = Number(attr[1].match(/rowspan\s*=\s*["']?(\d+)/i)?.[1] || 1); if (n > 1) span[c] = [n - 1, r]; }
          cells[c] = r;
        }
        const player = cell(cells[C.player]).text, from = cell(cells[C.from]), to = cell(cells[C.to]);
        if (!player || (!from.text && !to.text)) { bad++; continue; }
        rows.push({ date: dateOf(cell(cells[C.date] || "").text), player, from: NONE.test(from.text) ? "" : from.text, fromLink: from.link, fromC: from.c, to: NONE.test(to.text) ? "" : to.text, toLink: to.link, toC: to.c, fee: C.fee >= 0 ? cell(cells[C.fee] || "").text : "", loan: C.end >= 0 || /loan/i.test(sec) || (C.fee >= 0 && /\bloan/i.test(cells[C.fee] || "")), sec });
      }
    }
  }
  return { rows, bad };
}

// ------------------------------------------------------------------ sətirlər
// Vikipediyanı hər kəs dəyişə bilər: ad yalnız ad kimi görünürsə götürülür (keçid, uzun mətn, işarə düşmür).
const NAME = /^[\p{L}\p{M}][\p{L}\p{M}\d .,'’ʻ`&/()-]{0,58}$/u, okName = s => NAME.test(s) && !/https?|www\.|\.com/i.test(s), okClub = s => okName(String(s).replace(/^\d+\. ?/, "")); // «1. FC Nürnberg»
const fee = s => { // «€1.60m», «£12,500,000», «Free» …: başqa hər şey boşdur
  const m = String(s || "").match(/([€£$])\s?([\d.,]+)\s*(m(?:illion)?\b|k\b|bn\b)?/i);
  if (!m) return /^free\b/i.test(s) ? "0" : "";
  const n = Number(m[3] ? m[2].replace(",", ".") : m[2].replace(/,/g, "")) * (/^m/i.test(m[3] || "") ? 1e6 : /^k/i.test(m[3] || "") ? 1e3 : 1);
  return Number.isFinite(n) && n >= 1000 && n < 5e8 && !/bn/i.test(m[3] || "") ? `${m[1]}${Math.round(n)}` : "";
};
// Sətir: { p: oyunçu, o: mövqe, d: tarix, a: haradan, b: hara, al/bl: klubun Vikipediya adı, k: "" | icare | qayidis | azad | son, f: məbləğ }.
function parse(text, w) {
  let late = 0;
  const out = [], add = r => { if (w && r.d && (r.d < w.from || r.d > w.to)) { late++; return; } if (!okName(r.p) || r.a && !okClub(r.a) || r.b && !okClub(r.b) || !r.a && !r.b) return; out.push(Object.fromEntries(Object.entries(r).filter(([, v]) => v))); };
  const list = clubLists(text), tab = tables(text);
  for (const r of list.rows) {
    const inn = r.side === "in", me = { n: r.club, l: r.clubLink }, he = { n: r.other, l: r.otherLink, c: r.otherC }, a = inn ? he : me, b = inn ? me : he;
    add({ p: r.player, pl: r.link, o: POS[r.pos] ? r.pos : "", a: a.n, b: b.n, al: a.l, bl: b.l, ac: a.c, bc: b.c, k: r.kind, s: inn ? "in" : "out" });
  }
  for (const r of tab.rows) add({ p: r.player, d: r.date, a: r.from, b: r.to, al: r.fromLink, bl: r.toLink, ac: r.fromC, bc: r.toC, k: r.loan ? "icare" : !r.from || !r.to ? "azad" : "", f: r.loan ? "" : fee(r.fee) });
  return { rows: out, bad: list.bad + tab.bad + list.rows.length + tab.rows.length - out.length - late, late };
}

// Azərbaycan klublarının oyunçuları: adın azərbaycanca yazılışı Azərbaycan Vikipediyasındakı məqalənin adıdır («Rufat Ahmadov» → «Rüfət Əhmədov»).
// Məqaləsi olmayan oyunçu siyahıdakı yazılışla qalır, çevirmə edilmir. Sorğu alınmasa əvvəlki sətirlərin adları işlədilir.
async function azNames(rows, was, fetchJson) {
  const titles = [...new Set(rows.map(r => r.pl).filter(Boolean))], names = new Map((was || []).filter(r => r.n && r.pl).map(r => [r.pl, r.n])); let ok = true;
  try {
    for (let i = 0; i < titles.length; i += 50) {
      const part = titles.slice(i, i + 50), j = await fetchJson(`${QUERY}&prop=langlinks&lllang=az&lllimit=500&redirects=1&titles=${encodeURIComponent(part.join("|"))}`);
      for (const [t, page] of pagesOf(j, part)) { const n = String(page?.langlinks?.[0]?.title || "").replace(/\s*\([^)]*\)\s*$/, ""); if (okName(n)) names.set(t, n); }
    }
  } catch { ok = false; }
  for (const r of rows) { const n = names.get(r.pl); if (n && n !== r.p) r.n = n; }
  return ok;
}

async function defaultFetch(url) {
  const r = await fetch(url, { headers: { "user-agent": UA, accept: "application/json" }, signal: AbortSignal.timeout(20000) });
  if (!r.ok) throw new Error("HTTP " + r.status);
  return r.json();
}
const pagesOf = (j, titles) => { // cavabdakı səhifələr soruşulan adla (viki adı normallaşdıra və ya yönləndirə bilər)
  const via = new Map([...(j?.query?.normalized || []), ...(j?.query?.redirects || [])].map(x => [x.from, x.to])), by = new Map((j?.query?.pages || []).map(p => [p.title, p]));
  return new Map(titles.map(t => { let x = t; for (let i = 0; i < 3 && via.has(x); i++) x = via.get(x); return [t, by.get(x)]; }));
};

async function run(root, { now = Date.now(), fetchJson = defaultFetch, log = console.log } = {}) {
  const dir = path.join(root, "data", "transfer"), fileOf = key => path.join(dir, key.replace("/", "-") + ".json"), stateFile = path.join(root, "data", "futbol", "transfer-yoxlama.json");
  const readJson = f => { try { return JSON.parse(fs.readFileSync(f, "utf8")); } catch { return null; } };
  const state = readJson(stateFile) || {}, revs = { ...state.rev }, wins = windows(now);
  if (now - Date.parse(state.at || 0) < (state.fail ? RETRY_MS : EVERY_MS)) return { asked: 0 };
  const want = Object.entries(LEAGUES).flatMap(([liga, word]) => wins.map(w => ({ liga, w, title: `List of ${word} football transfers ${w.title}` })));
  const lists = new Map(want.map(x => `${x.liga}/${x.w.id}`).map(key => [key, readJson(fileOf(key))]).filter(([, l]) => Array.isArray(l?.rows))), keep = {};
  // Yarımçıq fayl oxunmasın deyə (publish_main eyni vaxtda köçürə bilər) əvvəl yan fayla yazılır.
  const write = (f, text) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f + ".tmp", text); fs.renameSync(f + ".tmp", f); };
  let asked = 0, left = 0, fail = false, wrote = 0;
  try {
    const titles = want.map(x => x.title), seen = pagesOf(await fetchJson(`${API}&redirects=1&rvprop=ids%7Ctimestamp&titles=${encodeURIComponent(titles.join("|"))}`), titles);
    asked++;
    const due = want.filter(x => { const rev = seen.get(x.title)?.revisions?.[0]?.revid; x.rev = rev; return rev && (rev !== revs[x.title] || !lists.has(`${x.liga}/${x.w.id}`)) && rev !== state.bad?.[x.title]; });
    left = Math.max(0, due.length - MAX_FETCH);
    for (const x of due.slice(0, MAX_FETCH)) {
      const key = `${x.liga}/${x.w.id}`, was = lists.get(key);
      try {
        asked++;
        const page = pagesOf(await fetchJson(`${API}&redirects=1&rvprop=ids%7Ctimestamp%7Ccontent&titles=${encodeURIComponent(x.title)}`), [x.title]).get(x.title), rev = page?.revisions?.[0], text = rev?.slots?.main?.content;
        if (typeof text !== "string") throw new Error("mətn yoxdur");
        const r = parse(text, x.w);
        // Siyahı birdən qısalıbsa və ya sətirlərin çoxu oxunmursa kimsə səhifəni pozub (və ya yazılış dəyişib): əvvəlki sətirlər qalır.
        if (r.late > r.rows.length / 4 || r.rows.length < (was?.rows.length || 0) * KEEP || r.bad > 20 && r.bad > r.rows.length / 4) { keep[x.title] = rev.revid; throw new Error(`şübhəli mətn: ${r.rows.length} sətir, ${r.bad} oxunmadı, ${r.late} başqa pəncərənin, əvvəl ${was?.rows.length || 0}`); }
        if (x.liga === "premyer-liqa") { if (!await azNames(r.rows, was?.rows, fetchJson)) fail = true; } else for (const q of r.rows) delete q.pl;
        const doc = { liga: x.liga, w: x.w.id, name: x.w.name, source: "Vikipediya", license: "CC BY-SA 4.0", url: "https://en.wikipedia.org/wiki/" + encodeURIComponent(page.title.replace(/ /g, "_")), rows: r.rows };
        if (r.rows.length && JSON.stringify(doc) !== JSON.stringify(was)) { write(fileOf(key), JSON.stringify(doc)); wrote++; }
        revs[x.title] = rev.revid;
        log(`transfer: ${x.title} — ${r.rows.length} sətir${r.bad ? `, ${r.bad} oxunmadı` : ""}${r.late ? `, ${r.late} başqa pəncərənin` : ""}`);
      } catch (e) { log(`transfer: ${x.title} alınmadı — ${String(e?.message || e).slice(0, 80)}`); fail = fail || !keep[x.title]; }
    }
  } catch (e) { log(`transfer: siyahılar alınmadı — ${String(e?.message || e).slice(0, 80)}`); fail = true; }
  // Yalnız bu mövsümün siyahılarının vəziyyəti saxlanır. Keçən mövsümün faylları qalır: yeni siyahı açılana qədər səhifədə onlar görünür.
  const mine = o => Object.fromEntries(want.filter(x => o[x.title]).map(x => [x.title, o[x.title]]));
  write(stateFile, JSON.stringify({ at: new Date(now).toISOString(), ...(fail || left ? { fail: true } : {}), rev: mine(revs), bad: mine({ ...state.bad, ...keep }) }));
  return { asked, left, fail, wrote };
}

module.exports = { run, parse, move, windows, clubLists, tables, fee, LEAGUES, EVERY_MS, RETRY_MS, MAX_FETCH };
if (require.main === module) run(process.argv[2] || ".").catch(e => { console.error("transfer:", String(e?.message || e)); process.exitCode = 1; });
