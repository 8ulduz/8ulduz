// Liqanın oyunları və canlı hesab (sahib 2026-11-26: «İstənilən liqanı seçəndə cədvəlin altında və bölmədə oyunlar və canlı skorlar
// olsun. Bu bütün turnirlərdə bu cür olsun»). Tənbəl modul: liqa səhifəsi (komanda.js) və futbol bloku (futbol.js: /bolme/cedvel/,
// ana səhifənin idman paneli) yükləyir, ilk açılışa düşmür. Qayda hər turnirdə eynidir, liqaya xüsusi xəritə yoxdur:
// - oyunlar liqanın öz faylındandır (data/futbol/<liqa>.json, main, 10 dəqiqədən bir);
// - liqa istidirsə (oyunun başlaması [indi − 30 dəq, indi + 4 saat], saatsız oyunda o gecə; updater.league_hot ilə eyni) dəqiqəlik
//   canlı kanaldan liqa-<liqa>.json gəlir: təzə cədvəl və yaxın günlərin oyunları canlı hesabla (updater.write_live_leagues);
// - blok səhifədə və vərəq görünən ikən liqa isti qaldıqca fayl dəqiqədə bir yenidən oxunur, dəyişəndə səhifə yenidən çəkilir.
// Yerləşdirmə oxuması yoxdur (tests/cpu-guard): blokun səhifədə olduğunu yalnız querySelector yoxlayır.
const LIVE = "https://raw.githubusercontent.com/8ulduz/8ulduz/live/m/";
const MIN = 60e3, HOUR = 60 * MIN, BAKU = 4 * HOUR;
const MON = ["yan", "fev", "mar", "apr", "may", "iyn", "iyl", "avq", "sen", "okt", "noy", "dek"];
const MONTH = ["yanvar", "fevral", "mart", "aprel", "may", "iyun", "iyul", "avqust", "sentyabr", "oktyabr", "noyabr", "dekabr"];
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const at = g => Date.parse(g?.date || "");
const byKick = (a, b) => at(a) - at(b);
const bk = t => new Date(t + BAKU); // Bakı vaxtı (yay vaxtı yoxdur): UTC alıcıları ilə oxunur
const dayKey = t => bk(t).toISOString().slice(0, 10);
const hm = t => bk(t).toISOString().slice(11, 16);
const dm = t => `${bk(t).getUTCDate()} ${MON[bk(t).getUTCMonth()]}`;
export const isLive = g => !g.played && (g.live?.s === "live" || g.live?.s === "ht");
const isDone = g => !!g.played || g.live?.s === "ft";

// Oyunun «isti» pəncərəsi: updater._live_window ilə eyni.
export function windowOf(g) {
  const t = at(g);
  if (!Number.isFinite(t) || g.state === "off") return null;
  return g.day ? [t + 8 * HOUR, t + 20 * HOUR] : [t - 30 * MIN, t + 4 * HOUR];
}
export const hot = (doc, now = Date.now()) => (doc?.games || []).some(g => { const w = windowOf(g); return !!w && w[0] <= now && now <= w[1]; });

// Canlı nüsxə liqanın faylına: cədvəl ondan, [from, to] aralığının oyunları ondan, qalan oyunlar fayldan.
const MERGED = new WeakMap();
export function merge(doc, patch) {
  if (!doc || !patch || patch.id !== doc.id || !Array.isArray(patch.games)) return doc;
  const hit = MERGED.get(doc);
  if (hit?.patch === patch) return hit.out;
  const from = Date.parse(patch.from), to = Date.parse(patch.to);
  const keep = (doc.games || []).filter(g => { const t = at(g); return !(t >= from && t <= to); });
  const out = { ...doc, groups: patch.groups?.length || !doc.groups?.length ? patch.groups || [] : doc.groups, games: [...keep, ...patch.games].sort(byKick), liveAt: patch.at };
  MERGED.set(doc, { patch, out });
  return out;
}

async function get(url) {
  try { const r = await fetch(url, { cache: "no-store", mode: "cors", credentials: "omit" }); if (r.ok) return await r.json(); } catch {}
  return null;
}
const COPY = new Map();
const visible = () => globalThis.document?.visibilityState !== "hidden";
function pull(id, rerender) {
  let c = COPY.get(id);
  if (!c) COPY.set(id, c = { t: 0, patch: null, busy: false });
  if (c.busy || Date.now() - c.t < 55e3 || !visible()) return;
  c.busy = true; c.t = Date.now();
  const slot = Math.floor((Date.now() / 1000 - 45) / 60); // pipeline dəqiqənin faylını ~5–35-ci saniyədə yazır
  (async () => {
    let d = null;
    for (const m of [slot, slot - 1]) if (!d) d = await get(`${LIVE}${m}/liqa-${id}.json`);
    c.busy = false;
    if (d?.id === id && Array.isArray(d.games) && d.at !== c.patch?.at) { c.patch = d; rerender?.(false); }
  })();
}
// Canlı dəqiqə ekranda 10 saniyədən bir öz saatı ilə yenilənir (sahib 2026-12-10: «hər 10 saniyədə olsun ki dəqiqə yaxın olsun»):
// şəbəkə sorğusu yoxdur, yalnız .oc-m yazıları; yerləşdirmə oxuması yoxdur. Səhifədə canlı dəqiqə qalmayanda dayanır.
let ticker = null;
export function tick(now = Date.now()) {
  const els = globalThis.document?.querySelectorAll?.(".oc-m") || [];
  for (const el of els) {
    const c = clock(+el.dataset.m, +el.dataset.k, +el.dataset.s || NaN, now);
    if (c && el.textContent !== c) el.textContent = c;
  }
  return els.length;
}
function ticking() {
  if (ticker || !globalThis.document?.querySelectorAll) return;
  const run = () => { ticker = null; if (visible() ? tick() : 1) { ticker = setTimeout(run, 10e3); ticker?.unref?.(); } };
  ticker = setTimeout(run, 10e3);
  ticker?.unref?.();
}
// Blok səhifədədirsə dəqiqədə bir; səhifədən çıxanda dayanır.
let timer = null, watch = null;
function keep(id, rerender) {
  watch = { id, rerender };
  if (timer || !globalThis.document?.querySelector) return;
  const run = () => {
    timer = null;
    if (!watch || !globalThis.document?.querySelector(`[data-oy="${watch.id}"],.tm-games`)) return; // .tm-games: komanda səhifəsinin oyun kartları
    pull(watch.id, watch.rerender);
    timer = setTimeout(run, MIN);
    timer?.unref?.(); // Node (testlər): proses taymeri gözləməsin
  };
  timer = setTimeout(run, MIN);
  timer?.unref?.();
}
// Liqanın faylı (isti ikən canlı nüsxə ilə). İsti deyilsə fayl olduğu kimi.
export function use(doc, rerender) {
  // Komanda səhifəsinin gətirdiyi fayl futbol blokuna da yarayır (ikinci dəfə yüklənmir).
  if (doc?.id && Array.isArray(doc.games) && !FILES.get(doc.id)?.doc) FILES.set(doc.id, { t: Date.now(), doc, busy: false });
  if (!doc?.id || !hot(doc)) return doc;
  pull(doc.id, rerender);
  keep(doc.id, rerender);
  ticking();
  return merge(doc, COPY.get(doc.id)?.patch);
}
// Futbol bloku üçün liqanın faylı (komanda.js öz faylını özü gətirir), 10 dəqiqə yaddaşda. Fayl və ya canlı nüsxə gələndə blok
// yerində yenilənir (draw): bütöv səhifə çəkilişi oxucu səhifə ilə işləyərkən təxirə düşür (requestRender), blok isə gözləməsin.
const FILES = new Map();
// Əks istiqamət: futbol blokunun gətirdiyi fayl komanda səhifəsinə (komanda.js fileOf; yol data/futbol/<liqa>.json). Əvvəl iki modul eyni
// 40–86 KB-lıq faylı ayrı-ayrı saxlayır, cədvəldən liqa və ya komanda səhifəsinə keçəndə yenidən yükləyirdi (audit 2026-11-29).
export function peek(path) {
  const f = FILES.get((/futbol\/([a-z0-9-]+)\.json$/.exec(path) || [])[1]);
  return f?.doc ? { at: f.t, doc: f.doc, failed: false } : null;
}
export function league(id) {
  if (!/^[a-z0-9-]+$/.test(id || "")) return null;
  let f = FILES.get(id);
  if (!f || (!f.busy && Date.now() - f.t > 10 * MIN)) {
    FILES.set(id, f = { t: Date.now(), doc: f?.doc || null, busy: true });
    const mine = f;
    get(new URL(`../data/futbol/${id}.json`, import.meta.url).href).then(d => {
      mine.busy = false;
      if (d && Array.isArray(d.games)) { mine.doc = d; draw(id); } else mine.t = Date.now() - 10 * MIN + 30e3;
    });
  }
  return f.doc ? use(f.doc, () => draw(id)) : null;
}
function draw(id) {
  const el = globalThis.document?.querySelector(`[data-oy="${id}"]`), doc = FILES.get(id)?.doc;
  if (el && doc) el.outerHTML = block(use(doc, () => draw(id))) || `<div data-oy="${id}"></div>`;
}

// Görünüş (sahib 2026-12-09, video: «videodakı kimi et bizdəki sistemi bütün liqa və çempionat və oyunlarda. şrift ölçüsü də iri olsun
// oyunlarda»): hər oyun bir kartdır — iki sətir (loqo, ad, hesab), sağda vəziyyət (canlı dəqiqə qırmızı, saat, «Bitdi»); karta basanda oyunun
// səhifəsi (#/komanda/<liqa>/oyun/<id>): böyük loqolar və hesab, stadion, forma, cədvəl, qarşılıqlı oyunlar, turun digər oyunları.
const CSS = ".oy{margin:16px 0}.oy .sec-h{display:flex;align-items:center;gap:10px;flex-wrap:wrap}.oy .sec-h .more{margin-left:auto}.oy-on{color:#e11d48;font-weight:800;font-size:15px}.oy h3{margin:16px 0 8px;font-size:15px;font-weight:800;color:var(--muted)}"
  + ".oc-g{display:grid;grid-template-columns:repeat(auto-fill,minmax(360px,1fr));gap:10px}.oy-h{font-size:20px;margin:8px 0 4px}.om,.om~.tm-sec{max-width:760px;margin-left:auto;margin-right:auto}"
  + ".oc{display:grid;grid-template-columns:minmax(0,1fr) auto;grid-template-rows:auto auto;column-gap:12px;row-gap:8px;align-items:center;padding:14px 16px;border:1px solid var(--border);border-radius:16px;background:var(--card);color:var(--fg);text-decoration:none}"
  + ".oc:hover{border-color:hsl(43 96% 56%/.6)}.oc.on{border-color:#e11d48aa}"
  + ".oc-t{display:flex;align-items:center;gap:12px;min-width:0;font-size:18px;line-height:1.2}.oc-t .oc-n{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:600}"
  + ".oc-t b{font-size:21px;font-weight:800;font-variant-numeric:tabular-nums;min-width:22px;text-align:right}.oc.fin .oc-t:not(.w){color:var(--muted)}.oc.fin .oc-t.w .oc-n{font-weight:800}"
  + ".oc-w{grid-column:2;grid-row:1/3;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;min-width:74px;padding-left:12px;border-left:1px solid var(--border);text-align:center;font-size:15px;font-weight:700;font-variant-numeric:tabular-nums}"
  + ".oc-w small{font-size:13px;font-weight:500;color:var(--muted)}.oc.on .oc-w b{color:#e11d48}.oc-m{font-style:normal}"
  + ".oc-l,.om-team .oc-l{flex:none;border-radius:50%;object-fit:contain}.oc-x{display:inline-flex;align-items:center;justify-content:center;flex:none;border-radius:50%;background:var(--card2);color:var(--muted);font-weight:800}"
  + ".oy-src{color:var(--muted);font-size:13px;margin:10px 0 0}"
  + ".oc-e{grid-column:1/-1;display:grid;grid-template-columns:1fr 1fr;gap:4px 12px;padding-top:8px;border-top:1px dashed var(--border);font-size:14px;color:var(--muted);line-height:1.35}.oc-e span:last-child{text-align:right}"
  + ".ev{list-style:none;margin:0;padding:0;font-size:17px}.ev li{display:grid;grid-template-columns:1fr 58px 1fr;align-items:center;gap:10px;padding:9px 0;border-bottom:1px solid var(--border)}.ev li>b{text-align:center;font-variant-numeric:tabular-nums;color:var(--muted)}.ev li>span:first-child{text-align:right}.ev i{font-style:normal}.ev small{color:var(--muted)}"
  + ".om{margin:8px 0 18px;padding:18px 16px;border:1px solid var(--border);border-radius:18px;background:var(--card)}.om-comp{margin:0 0 14px;font-size:15px;color:var(--muted);text-align:center}.om-comp a{color:inherit;font-weight:700}"
  + ".om-board{display:grid;grid-template-columns:minmax(0,1fr) auto minmax(0,1fr);gap:10px;align-items:start}"
  + ".om-team{display:flex;flex-direction:column;align-items:center;gap:8px;min-width:0;color:var(--fg);text-decoration:none;text-align:center;font-size:18px;font-weight:700;line-height:1.2}.om-team small{font-size:13px;font-weight:500;color:var(--muted)}"
  + ".om-mid{display:flex;flex-direction:column;align-items:center;gap:6px;padding-top:6px;min-width:110px}.om-sc{font-size:48px;font-weight:800;line-height:1;font-variant-numeric:tabular-nums;white-space:nowrap}"
  + ".om-st{font-size:14px;font-weight:800;padding:3px 10px;border-radius:999px;background:var(--card2);color:var(--fg)}.om-st.on{background:#e11d48;color:#fff}.om-mid small{font-size:14px;color:var(--muted)}"
  + ".om-info{display:grid;grid-template-columns:auto 1fr;gap:6px 14px;margin:18px 0 0;font-size:16px}.om-info dt{color:var(--muted)}.om-info dd{margin:0;font-weight:600}"
  + ".om-form{display:grid;gap:10px}.om-form div{display:flex;align-items:center;gap:10px;font-size:17px;font-weight:600}.om-form div span{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}"
  + ".om-form i{display:inline-flex;align-items:center;justify-content:center;width:26px;height:26px;border-radius:50%;font-size:13px;font-style:normal;font-weight:800;color:#fff;background:#6b7280}.om-form i.w{background:#15803d}.om-form i.l{background:#b91c1c}"
  + ".om-tb{width:100%;border-collapse:collapse;font-size:16px}.om-tb td,.om-tb th{padding:8px 6px;text-align:center;border-bottom:1px solid var(--border)}.om-tb th{font-size:13px;color:var(--muted)}.om-tb td.nm{text-align:left;font-weight:700}.om-tb tr.me td{background:var(--card2)}"
  + "@media(max-width:760px){.oc-g{grid-template-columns:1fr}}@media(max-width:560px){.om-sc{font-size:40px}.om-team{font-size:16px}.om-mid{min-width:92px}}";
const H = {}; // köməkçilər: sized (şəkil proksisi), ordinal — çağıran modul verir (setup)
export function setup(h) { Object.assign(H, h); }
let clicks = false;
function css() {
  const d = globalThis.document;
  if (!d?.head || d.getElementById("oy-css")) return;
  const s = d.createElement("style");
  s.id = "oy-css"; s.textContent = CSS;
  d.head.append(s);
  if (!clicks && d.addEventListener) {
    clicks = true;
    d.addEventListener("click", e => {
      const b = e.target?.closest?.("[data-oy-all]"), doc = b && SHOWN.get(b.dataset.oyAll);
      if (doc) sheet({ title: `${doc.name}: bütün oyunlar`, html: allGames(doc) }, esc);
    });
  }
}
// Bütöv günlər: ən çox `days` oyun günü, `max` oyuna çatanda dayanır (gün yarımçıq kəsilmir).
function wholeDays(list, days, max) {
  const out = [];
  let seen = 0, last = "";
  for (const g of list) {
    const k = dayKey(at(g));
    if (k !== last) { if (seen >= days || out.length >= max) break; seen++; last = k; }
    out.push(g);
  }
  return out;
}
// Oyunun ünvanı: ev sahibi, qonaq, tarix (faylın yazdığı gün) — komanda.js eyni qaydanı işlədir.
export const gid = g => `${g.home}~${g.away}~${String(g.date || "").slice(0, 10).replace(/-/g, "")}`;
export const gameHref = (id, g) => `#/komanda/${encodeURIComponent(id)}/oyun/${encodeURIComponent(gid(g))}`;
function dayWord(t, now) {
  const d = Math.round((Date.parse(dayKey(t)) - Date.parse(dayKey(now))) / 864e5);
  return d === 0 ? "Bu gün" : d === 1 ? "Sabah" : d === -1 ? "Dünən" : dm(t);
}
// Canlı dəqiqə (sahib 2026-12-10: «maç bitib, bizdə 43 dəq yazır»). Mənbənin dəqiqəsi yoxlanma anından (seen) bəri keçən vaxt qədər
// irəli çəkilir, hissənin sonunda «45+», «90+», «120+» olur; dəqiqə yoxdursa başlama saatından təxmin (fasilə ~17 dəq). Başlamadan
// 2 saat 50 dəqiqə (əlavə vaxtda 3 saat 10 dəqiqə) keçib mənbə hələ «gedir» deyirsə dəqiqə yazılmır: oyun çox güman ki bitib, mənbə gecikir.
// null — köhnəlib. futbol.js-in «Bu gün» siyahısı eyni funksiyanı işlədir.
export function clock(min, kick, seen, now = Date.now()) {
  const base = Number(min) > 0 ? Number(min) : 0, past = (now - kick) / MIN;
  if (Number.isFinite(past) && past > (base > 90 ? 190 : 170)) return null;
  const est = Number.isFinite(past) ? Math.floor(past <= 45 ? past : past < 62 ? 46 : past - 17) : 0;
  // Donmuş mənbə (dəqiqəsi dəyişmir, yoxlanma vaxtı isə hər dəqiqə təzədir) saatdan 3 dəqiqədən çox geri qalmır.
  const m = base ? Math.max(base + (seen ? Math.max(0, Math.floor((now - seen) / MIN)) : 0), est - 3) : est;
  const cap = base > 90 ? 120 : base > 45 || past >= 62 ? 90 : 45;
  return m > cap ? `${cap}+` : String(Math.max(1, m));
}
// Vəziyyət: [əsas yazı, alt yazı, canlıdır]
function state(g, now, seen) {
  const t = at(g), l = g.live || {};
  if (isLive(g) && l.s === "ht") return ["Fasilə", "", true];
  if (isLive(g)) { const c = clock(l.min, t, seen, now); return c ? [`● <i class="oc-m" data-k="${t}" data-m="${Number(l.min) || 0}" data-s="${seen || 0}">${esc(c)}</i>'`, "Canlı", true] : ["Nəticə", "gözlənilir"]; }
  if (g.state === "off" || l.s === "pp") return ["Təxirə", "salınıb"];
  if (isDone(g)) return ["Bitdi", (g.pen ? `pen ${esc(g.pen)} · ` : "") + dayWord(t, now)];
  if (g.day) return [dayWord(t, now), "gecə"];
  return t <= now ? ["Gözlənilir", hm(t)] : [hm(t), dayWord(t, now)];
}
function scores(g) {
  if (g.played && g.hs != null) return [g.hs, g.as];
  if (g.live?.hs != null && g.live.s !== "pp") return [g.live.hs, g.live.as];
  return null;
}
function badge(doc, slug, size) {
  const t = doc.teams?.[slug] || {}, nm = t.short || t.name || slug;
  return t.logo && H.sized ? `<img class="oc-l" src="${esc(H.sized(t.logo, size > 40 ? 168 : 36, 1))}" alt="" width="${size}" height="${size}" loading="lazy" decoding="async" referrerpolicy="no-referrer" data-fail="hide">`
    : `<span class="oc-x" style="width:${size}px;height:${size}px;font-size:${Math.round(size * 0.45)}px" aria-hidden="true">${esc([...String(nm)][0] || "")}</span>`;
}
// Hadisələr (updater: g.ev = [[dəqiqə, növ, tərəf, ad]]; sahib 2026-12-10). Kartda qollar və qırmızı kartlar, oyun səhifəsində hamısı.
const EV = { g: ["⚽", ""], p: ["⚽", "pen."], o: ["⚽", "öz qapısına"], y: ["🟨", ""], r: ["🟥", ""] };
const evMin = e => e[0] ? `${esc(e[0])}'` : "";
function evLine(g) {
  const ev = (g.ev || []).filter(e => e[1] !== "y");
  if (!ev.length) return "";
  const side = n => ev.filter(e => e[2] === n).map(e => `${e[1] === "r" ? "🟥 " : ""}${esc(e[3])} ${evMin(e)}${EV[e[1]][1] ? ` (${EV[e[1]][1]})` : ""}`).join(", ");
  return `<span class="oc-e"><span>${side(0)}</span><span>${side(1)}</span></span>`;
}
function timeline(g) {
  if (!g.ev?.length) return "";
  return `<ul class="ev">${g.ev.map(e => { const [ic, note] = EV[e[1]] || ["", ""], who = `<span><i>${ic}</i> ${esc(e[3])}${note ? ` <small>(${note})</small>` : ""}</span>`; return `<li>${e[2] === 0 ? who : "<span></span>"}<b>${evMin(e)}</b>${e[2] === 1 ? who : "<span></span>"}</li>`; }).join("")}</ul>`;
}
const teamName = (doc, slug) => { const t = doc.teams?.[slug] || {}; return esc(t.short || t.name || slug); };
// Oyunun kartı (liqa səhifəsi, futbol bloku, «Bütün oyunlar», oyun səhifəsinin siyahıları).
export function card(doc, g, now = Date.now()) {
  const [top, sub, live] = state(g, now, Date.parse(doc.liveAt)), sc = scores(g), fin = isDone(g) && sc;
  const side = (slug, mine, other) => `<span class="oc-t${fin && mine > other ? " w" : ""}">${badge(doc, slug, 26)}<span class="oc-n">${teamName(doc, slug)}</span>${sc ? `<b>${esc(mine)}</b>` : ""}</span>`;
  return `<a class="oc${live ? " on" : ""}${fin ? " fin" : ""}" href="${gameHref(doc.id, g)}">${side(g.home, sc?.[0], sc?.[1])}${side(g.away, sc?.[1], sc?.[0])}<span class="oc-w"><b>${top}</b>${sub ? `<small>${sub}</small>` : ""}</span>${evLine(g)}</a>`;
}
const cards = (doc, list, now) => `<div class="oc-g">${list.map(g => card(doc, g, now)).join("")}</div>`;
const SHOWN = new Map(); // «Bütün oyunlar» düyməsi: səhifədəki blokun faylı
const usable = doc => (doc?.games || []).filter(g => Number.isFinite(at(g)) && g.home && g.away);
// «Bütün oyunlar» pəncərəsi: əvvəl canlı və qarşıdakılar (yaxından uzağa), sonra nəticələr (yenidən köhnəyə), günlər üzrə; hərəsi ən çox 80.
function allGames(doc, now = Date.now()) {
  const list = usable(doc), today = dayKey(now);
  const ahead = list.filter(g => !isDone(g) && (isLive(g) || dayKey(at(g)) >= today)).sort(byKick).slice(0, 80);
  const done = list.filter(g => !ahead.includes(g) && isDone(g)).sort((a, b) => at(b) - at(a)).slice(0, 80);
  const days = gs => { const m = new Map(); for (const g of gs) { const k = dayKey(at(g)); if (!m.has(k)) m.set(k, []); m.get(k).push(g); } return [...m].map(([k, x]) => { const [, mo, d] = k.split("-").map(Number); return `<h3 class="tm-month">${k === today ? "Bu gün, " : ""}${d} ${MONTH[mo - 1]}</h3>${cards(doc, x, now)}`; }).join(""); };
  return (ahead.length ? `<h2 class="oy-h">Qarşıdakı oyunlar</h2>${days(ahead)}` : "") + (done.length ? `<h2 class="oy-h">Nəticələr</h2>${days(done)}` : "") || `<p class="muted">Oyun yoxdur.</p>`;
}
// HTML: canlılar, bu gün, növbəti oyun günləri, son nəticələr. Oyun yoxdursa boş sətir.
export function block(doc, { now = Date.now() } = {}) {
  const games = usable(doc);
  if (!doc?.id || !games.length) return "";
  css();
  SHOWN.set(doc.id, doc);
  const today = dayKey(now);
  const live = games.filter(isLive).sort(byKick), rest = games.filter(g => !isLive(g));
  const todays = rest.filter(g => dayKey(at(g)) === today).sort(byKick);
  const next = wholeDays(rest.filter(g => dayKey(at(g)) > today && !isDone(g) && g.state !== "off").sort(byKick), 3, 12).slice(0, 6);
  const past = wholeDays(rest.filter(g => dayKey(at(g)) < today && isDone(g)).sort((a, b) => at(b) - at(a)), 2, 10).slice(0, 6);
  const part = (title, list) => list.length ? `<h3>${title}</h3>${cards(doc, list, now)}` : "";
  const [, m, d] = today.split("-").map(Number);
  const body = part("Canlı", live) + part(`Bu gün, ${d} ${MONTH[m - 1]}`, todays) + part("Növbəti oyunlar", next) + part("Son nəticələr", past);
  if (!body) return "";
  const src = doc.liveAt && games.some(g => g.live) ? `<p class="oy-src">Canlı hesab: UEFA, BBC Sport, LiveScore, TheSportsDB, football-data.org · yoxlanıb ${hm(Date.parse(doc.liveAt))}</p>` : "";
  return `<section class="tm-sec oy" data-oy="${esc(doc.id)}"><div class="sec-h"><h2>Oyunlar</h2>${live.length ? `<span class="oy-on">● ${live.length} canlı</span>` : ""}<button type="button" class="more" data-oy-all="${esc(doc.id)}">Bütün oyunlar →</button></div>${body}${src}</section>`;
}
// komanda.js-in oyun ünvanı: tapılmasa izah, tapılsa səhifənin adı da yazılır.
export function page(doc, id) {
  const g = findGame(doc, id), nm = s => doc.teams?.[s]?.name || s;
  if (!g) return `<div class="empty"><h1 style="color:var(--fg)">Oyun tapılmadı</h1><p>Bu oyun liqanın təqvimində yoxdur və ya dəyişib.</p><a href="#/komanda/${esc(doc.id)}" style="color:var(--primary);font-weight:700">← ${esc(doc.name)}</a></div>`;
  if (globalThis.document) document.title = `${nm(g.home)} — ${nm(g.away)} · ${doc.name} — 8ulduz`;
  return match(doc, id);
}
export function findGame(doc, id) {
  return usable(doc).find(g => gid(g) === id) || null;
}
// Oyunun səhifəsi (#/komanda/<liqa>/oyun/<id>). Tapılmasa "".
export function match(doc, id, { now = Date.now() } = {}) {
  const g = findGame(doc, id);
  if (!g) return "";
  css();
  const lg = `#/komanda/${encodeURIComponent(doc.id)}`, t = at(g), sc = scores(g), [top, sub, live] = state(g, now, Date.parse(doc.liveAt));
  const ord = n => H.ordinal ? H.ordinal(n) : `${n}.`;
  const round = g.round ? /^\d+$/.test(g.round) ? `${ord(g.round)} tur` : esc(g.round) : "";
  const rows = (doc.groups || []).flatMap(x => x.rows || []), row = slug => rows.find(r => r.team === slug);
  const team = slug => { const r = row(slug); return `<a class="om-team" href="${lg}/${encodeURIComponent(slug)}">${badge(doc, slug, 64)}<span>${esc(doc.teams?.[slug]?.name || teamName(doc, slug))}</span>${r && r.p ? `<small>${ord(r.pos)} yer · ${esc(r.pts ?? r.w)} ${r.pts != null ? "xal" : "qələbə"}</small>` : ""}</a>`; };
  const mid = `<div class="om-mid"><span class="om-st${live ? " on" : ""}">${top}</span><b class="om-sc">${sc ? `${esc(sc[0])} : ${esc(sc[1])}` : g.day ? "–" : hm(t)}</b><small>${g.day ? dm(t) : `${dayWord(t, now)}${sc ? "" : ", " + dm(t)}`}</small></div>`;
  const [, m, d] = dayKey(t).split("-").map(Number), y = bk(t).getUTCFullYear();
  const info = [["Tarix", `${d} ${MONTH[m - 1]} ${y}${g.day ? "" : `, ${hm(t)} (Bakı vaxtı)`}`], g.stadium && ["Stadion", esc(g.stadium)], round && ["Mərhələ", round], g.pen && ["Penaltilər", esc(g.pen)]].filter(Boolean);
  const all = usable(doc), played = slug => all.filter(x => (x.home === slug || x.away === slug) && isDone(x) && scores(x)).sort(byKick).slice(-5);
  const res = (x, slug) => { const [a, b] = scores(x), mine = x.home === slug ? a : b, oth = x.home === slug ? b : a; return mine > oth ? "w" : mine < oth ? "l" : "d"; };
  const form = [g.home, g.away].map(slug => { const list = played(slug); return list.length ? `<div>${badge(doc, slug, 28)}<span>${teamName(doc, slug)}</span>${list.map(x => { const r = res(x, slug); return `<i class="${r}" title="${esc(teamName(doc, x.home))} ${esc(scores(x).join(":"))} ${esc(teamName(doc, x.away))}">${r === "w" ? "Q" : r === "d" ? "H" : "M"}</i>`; }).join("")}</div>` : ""; }).join("");
  const both = [row(g.home), row(g.away)].filter(Boolean).sort((a, b) => a.pos - b.pos);
  const table = both.length ? `<table class="om-tb"><thead><tr><th>#</th><th style="text-align:left">Komanda</th><th>O</th><th>Q</th>${both[0].pts != null ? "<th>H</th>" : ""}<th>M</th><th>${both[0].pts != null ? "Xal" : "%"}</th></tr></thead><tbody>${both.map(r => `<tr><td>${esc(r.pos)}</td><td class="nm">${teamName(doc, r.team)}</td><td>${esc(r.p)}</td><td>${esc(r.w)}</td>${r.pts != null ? `<td>${esc(r.d)}</td>` : ""}<td>${esc(r.l)}</td><td><b>${r.pts != null ? esc(r.pts) : esc(((r.pct || 0) * 100).toFixed(1))}</b></td></tr>`).join("")}</tbody></table><p class="oy-src"><a href="${lg}">Bütün cədvəl →</a></p>` : "";
  const h2h = all.filter(x => x !== g && ((x.home === g.home && x.away === g.away) || (x.home === g.away && x.away === g.home))).sort(byKick);
  const same = all.filter(x => x !== g && (g.round ? x.round === g.round : dayKey(at(x)) === dayKey(t))).sort(byKick).slice(0, 12);
  const sec = (title, html) => html ? `<section class="tm-sec"><div class="sec-h"><h2>${title}</h2></div>${html}</section>` : "";
  return `<section class="om oy" data-oy="${esc(doc.id)}"><p class="om-comp"><a href="${lg}">${esc(doc.name)}</a>${round ? ` · ${round}` : ""}</p><div class="om-board">${team(g.home)}${mid}${team(g.away)}</div><dl class="om-info">${info.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join("")}</dl></section>`
    + sec("Oyunun gedişi", timeline(g)) + sec("Son 5 oyun", form ? `<div class="om-form">${form}</div>` : "") + sec("Cədvəldə", table) + sec("Qarşılıqlı oyunlar", h2h.length ? cards(doc, h2h, now) : "")
    + sec(g.round ? "Turun digər oyunları" : "Həmin günün digər oyunları", same.length ? cards(doc, same, now) : "")
    + (doc.liveAt && g.live ? `<p class="oy-src">Canlı hesab: UEFA, BBC Sport, LiveScore, TheSportsDB, football-data.org · yoxlanıb ${hm(Date.parse(doc.liveAt))}</p>` : "");
}

// Komanda səhifəsinin «Bütün oyunlar» pəncərəsi (komanda.js-dən köçürülüb: o faylın 30 KB həddi var). Pəncərə açılanda tarixçəyə bir addım
// qoyulur ki, telefonun «geri» düyməsi onu bağlasın. Pəncərədəki oyuna basanda (audit 2026-11-29) əvvəl həmin addım geri alınır, sonra keçid
// edilir: əvvəl keçid pəncərənin addımının üstünə yazılırdı və sonra «geri» bir dəfə boşa gedirdi (eyni ünvan, pəncərəsiz).
export function sheet(sheet, esc) {
  if (!sheet) return;
  const dlg = document.createElement("dialog"), ac = new AbortController(), on = { signal: ac.signal }, close = () => dlg.close();
  let go = "";
  dlg.className = "tm-sheet";
  dlg.innerHTML = `<div class="tm-sheet-h"><h2>${esc(sheet.title)}</h2><button type="button" data-tm-close aria-label="Bağla">×</button></div><div class="tm-sheet-b">${sheet.html}</div>`;
  document.body.append(dlg);
  history.pushState({ tmSheet: 1 }, "", location.href);
  addEventListener("popstate", close, on);
  addEventListener("hashchange", close, on);
  dlg.addEventListener("click", e => {
    const a = e.target.closest("a[href^='#']");
    if (a) { e.preventDefault(); go = a.getAttribute("href"); }
    if (a || e.target === dlg || e.target.closest("[data-tm-close]")) close();
  });
  dlg.addEventListener("close", () => {
    const back = !!history.state?.tmSheet, move = () => { location.hash = go; };
    ac.abort();
    dlg.remove();
    if (go) back ? addEventListener("popstate", move, { once: true }) : move();
    if (back) history.back();
  });
  dlg.showModal();
}
