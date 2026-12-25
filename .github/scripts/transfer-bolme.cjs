// Transferlərin səhifə hissəsi (komanda-sehife.cjs çağırır): data/transfer/*.json (transfer.cjs, ingiliscə Vikipediya) → komanda səhifəsinin
// «Transferlər» bölməsi və idman/transfer/<liqa>/. Sətir komandaya yalnız birmənalı uyğunluqla bağlanır: ad + ölkə (bayraq). Tanınmayan klub
// keçidsiz, mənbədəki adı ilə yazılır.
"use strict";
const fs = require("node:fs"), path = require("node:path");
// Liqanın ölkəsi (Vikipediyanın bayraq kodu): eyni adlı başqa ölkənin klubu («Liverpool», Uruqvay) komandamıza bağlanmır.
const HOME = { "premyer-liqa": "AZE", ingiltere: "ENG", ispaniya: "ESP", italiya: "ITA", almaniya: "GER", fransa: "FRA", turkiye: "TUR", portuqaliya: "POR", hollandiya: "NED", belcika: "BEL", rusiya: "RUS", sotlandiya: "SCO" };
const EXTRA = { MON: "FRA" }; // Monako Fransa liqasındadır, Vikipediya öz bayrağını yazır
// Klubun hüquqi forması adın hissəsi sayılmır («Beşiktaş J.K.», «Angers SCO»).
const FORM = new Set("a ac afc as bk bsc bv ca cd cf club de do e ev f fc fk futbol football jk k kaa kv kvc pfc pfk rc rcd rsc s sc sco sd sk ss ssc sv tsg ud us v".split(" "));
const ALIAS = { gabala: "qebele", kapaz: "kepez", shafa: "sefa", shamakhi: "samaxi", sumgayit: "sumqayit", zira: "zire", "istanbul-basaksehir": "basaksehir", "caykur-rizespor": "rizespor" };
// Ehtiyat və gənclər komandası başqa komandadır («Barcelona B», «Jong Genk», «Zenit-2», «PSG Youth Academy»).
const YOUTH = /(?:^SL16\b|\byouth\b|\bacademy\b|\breserves?\b|\bjong\b|\bcastilla\b|\batl[eè]tic$|\b(?:u|under)-?\s?\d\ds?\b|\s(?:b|c|ii|iii|2|3)$|-[23]\b|\s2\s)/i;
const MIN_ROWS = 5; // yay siyahısında komandaya orta hesabla bundan az sətir düşürsə siyahı natamamdır və göstərilmir (Portuqaliya)
const MONEY = { "€": "avro", "£": "funt sterlinq", $: "dollar" }, POS = { GK: "qapıçı", DF: "müdafiəçi", MF: "yarımmüdafiəçi", FW: "hücumçu" };
const KIND = { icare: "icarə", qayidis: "icarədən qayıdış", azad: "azad agent", son: "karyerasını bitirib" };
const money = f => {
  if (!f) return ""; if (f === "0") return "pulsuz";
  const n = Number(f.slice(1)); return `${n >= 1e6 ? `${String(+(n / 1e6).toFixed(2)).replace(".", ",")} mln` : `${Math.round(n / 1e3)} min`} ${MONEY[f[0]]}`;
};

// Fayllar. broken: heç olmasa biri oxunmur (o dövrədə yazılmış transfer hissələri olduğu kimi qalır).
function load(root) {
  const dir = path.join(root, "data/transfer"), lists = []; let broken = false;
  for (const f of fs.existsSync(dir) ? fs.readdirSync(dir).sort() : []) {
    if (!/^[a-z-]+-\d{4}-(?:yay|qis)\.json$/.test(f)) continue;
    try { const l = JSON.parse(fs.readFileSync(path.join(dir, f), "utf8")); if (!Array.isArray(l.rows) || `${l.liga}-${l.w}.json` !== f) throw 0; lists.push(l); } catch { broken = true; }
  }
  return { lists, broken };
}

function build(model, files, urlSlug) {
  const core = s => urlSlug(String(s || "").replace(/\s*\([^)]*\)\s*$/, "")), short = s => core(s).split("-").filter(w => w && !FORM.has(w) && !/^\d\d?$/.test(w)).join("-");
  const by = new Map(), put = (k, key) => { if (!by.has(k)) by.set(k, new Set()); by.get(k).add(key); }, leagues = new Map(model.leagues.filter(l => HOME[l.id]).map(l => [l.id, l]));
  for (const l of leagues.values()) for (const [slug, t] of Object.entries(l.doc.teams || {})) if (model.teams.has(`fb/${slug}`)) for (const k of new Set([core(slug), core(t.name), short(t.name)])) if (k) put(`${HOME[l.id]}/${k}`, `fb/${slug}`);
  const find = (name, link, c) => { // əvvəl tam ad, sonra hüquqi formasız ad; hamısı klubun öz ölkəsində
    if (!name) return "";
    const spareLink = YOUTH.test(link || ""), spare = spareLink || /\(youth\)/i.test(link || "") || YOUTH.test(name);
    for (const k of spare ? [core(/\(youth\)/i.test(link || "") ? "" : spareLink ? link : name)] : [core(name), core(link), short(name), short(link)]) { const a = k && by.get(`${EXTRA[c] || c}/${ALIAS[k] || k}`); if (a?.size === 1) return [...a][0]; }
    return "";
  };
  const flat = l => String(l || "").toLowerCase().replace(/[.\s]+/g, ""); // «Liverpool F.C.» = «Liverpool FC»
  const full = files.filter(l => leagues.has(l.liga) && l.rows.length && (!/-yay$/.test(l.w) || l.rows.length >= MIN_ROWS * Object.keys(leagues.get(l.liga).doc.teams).length));
  const last = new Map(); for (const l of full) last.set(l.liga, Math.max(last.get(l.liga) || 0, parseInt(l.w, 10))); // liqanın ən yeni mövsümü
  const lists = full.filter(l => parseInt(l.w, 10) === last.get(l.liga));
  // Klubun ölkəsi: bayrağı; bayraqsızdırsa siyahının ölkəsi. İspaniya siyahısı xarici klubu da bayraqsız yazır: orada klub yalnız Vikipediya
  // ünvanından tanınır (öz bölməsi olan klub və ya başqa siyahıda bayrağı ilə yazılan klub), qalanı keçidsiz qalır.
  const known = new Map(), learn = (n, l, c) => { const key = l && find(n, l, c); if (key && !known.has(flat(l))) known.set(flat(l), key); };
  const own = r => r.s === "in" ? [r.b, r.bl] : r.s === "out" ? [r.a, r.al] : null;
  for (const l of lists) for (const r of l.rows) { if (own(r)) learn(...own(r), HOME[l.liga]); if (r.ac) learn(r.a, r.al, r.ac); if (r.bc) learn(r.b, r.bl, r.bc); }
  const bare = new Map(lists.map(l => { const far = l.rows.filter(r => r.s && (r.s === "in" ? r.a : r.b)); return [l, far.length > 20 && far.filter(r => r.s === "in" ? r.ac : r.bc).length < far.length / 10]; }));
  const club = (n, link, c, l, mine) => !c && !mine && bare.get(l) || !c && known.has(flat(link)) ? known.get(flat(link)) || "" : find(n, link, c || HOME[l.liga]);
  const who = r => core(r.p), rowOf = (r, l) => ({ ...r, from: club(r.a, r.al, r.ac, l, r.s === "out"), into: club(r.b, r.bl, r.bc, l, r.s === "in") });
  // Başqa liqanın siyahısı yalnız tarix və məbləği tamamlayır (eyni oyunçu, eyni iki tanınan klub, eyni pəncərə): ad fərqli yazılanda sətir təkrarlanmasın.
  const extra = new Map(), rows = lists.map(l => [l, l.rows.map(r => rowOf(r, l))]);
  for (const [l, rs] of rows) for (const r of rs) if (r.from && r.into && (r.d || r.f) && r.k !== "qayidis") extra.set(`${l.w}/${who(r)}/${r.from}/${r.into}`, { ...r, list: l });
  const out = new Map(), all = new Map();
  for (const [l, rs] of rows) for (const r of rs) for (const side of ["in", "out"]) {
    const key = side === "in" ? r.into : r.from; if (!key || r.s && r.s !== side || !leagues.get(l.liga).doc.teams[key.slice(3)]) continue;
    const more = r.k !== "qayidis" && r.from && r.into ? extra.get(`${l.w}/${who(r)}/${r.from}/${r.into}`) : null;
    if (!out.has(key)) out.set(key, new Map());
    const w = out.get(key); if (!w.has(l.w)) w.set(l.w, { list: l, also: new Set(), in: [], out: [] });
    if (more && more.list !== l && (!r.d && more.d || !r.f && more.f)) w.get(l.w).also.add(more.list); // tarixi və ya məbləği verən siyahı da mənbədir
    w.get(l.w)[side].push({ p: r.n || r.p, o: POS[r.o] || "", d: r.d || more?.d || "", k: KIND[r.k] || "", f: money(r.f || more?.f), n: side === "in" ? r.a : r.b, to: side === "in" ? r.from : r.into, side });
  }
  for (const w of out.values()) for (const g of w.values()) for (const s of ["in", "out"]) g[s].sort((x, y) => y.d.localeCompare(x.d) || x.p.localeCompare(y.p, "az"));
  for (const l of lists) { const teams = Object.keys(leagues.get(l.liga).doc.teams).filter(s => out.get(`fb/${s}`)?.has(l.w)); if (teams.length) (all.get(l.liga) || all.set(l.liga, []).get(l.liga)).push({ list: l, teams }); }
  const newest = (a, b) => a.list.w < b.list.w ? 1 : -1; // «2026-yay» > «2026-qis»: qış həmişə yaydan yenidir
  const order = (a, b) => a.list.w.slice(0, 4) === b.list.w.slice(0, 4) ? (/-qis$/.test(a.list.w) ? -1 : 1) : newest(a, b);
  return { find, lists, of: key => [...(out.get(key)?.values() || [])].sort(order), league: id => (all.get(id) || []).sort(order) };
}

// HTML. h: { esc, dateText, team(key, ad) → keçidli və ya düz mətn }.
const clubText = (x, h) => { const y = String(x.n || "").replace(/\s+youth(?:\s+(?:academy|sector))?$|\s+academy$/i, ""); return x.to ? h.team(x.to) : h.esc(y) + (y && y !== x.n ? " (gənclər)" : ""); };
function item(x, h) {
  const club = clubText(x, h), place = club ? `${x.side === "in" ? "haradan" : "hara"}: ${club}` : x.k === KIND.azad || x.k === KIND.son ? "" : x.side === "in" ? "" : "yeni klubu mənbədə yazılmayıb";
  return `<li>${h.esc(x.p)} <small>${[h.esc(x.o), place, x.k, x.f, x.d && h.dateText(Date.parse(x.d))].filter(Boolean).join(" · ")}</small></li>`;
}
const sides = (g, h, tag) => [["in", "Gələnlər"], ["out", "Gedənlər"]].map(([s, name]) => g[s].length ? `<${tag}>${name}: ${g[s].length}</${tag}><ul>${g[s].map(x => item(x, h)).join("")}</ul>` : "").join("");
const credit = (l, h) => `<a href="${h.esc(l.url)}" rel="noopener">Vikipediya</a> (<a href="https://creativecommons.org/licenses/by-sa/4.0/" rel="noopener">CC BY-SA 4.0</a>)`;
const LIST = { "premyer-liqa": "Azərbaycan", ingiltere: "İngiltərə", ispaniya: "İspaniya", italiya: "İtaliya", almaniya: "Almaniya", fransa: "Fransa", turkiye: "Türkiyə", portuqaliya: "Portuqaliya", hollandiya: "Niderland", belcika: "Belçika", rusiya: "Rusiya", sotlandiya: "Şotlandiya" };
const note = (gs, h) => `<p><small>Transferlərin mənbəyi: ${[...new Set(gs.flatMap(g => [g.list, ...g.also]))].map(l => `${LIST[l.liga]}, ${l.name.toLocaleLowerCase("az")}: ${credit(l, h)}`).join("; ")}. Siyahı seçilib və azərbaycancaya uyğunlaşdırılıb, natamam ola bilər; klubların xarici adı mənbədəki kimidir.</small></p>`;
const section = (gs, h) => gs.length ? `<section id="transfer">\n${gs.map(g => `<h2 id="transfer-${g.list.w}">Transferlər: ${g.list.name.toLocaleLowerCase("az")}</h2>${sides(g, h, "h3")}`).join("\n")}\n${note(gs, h)}\n</section>` : "";

module.exports = { load, build, section, sides, note, money, KIND, POS, YOUTH, HOME, MIN_ROWS };
