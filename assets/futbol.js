// Futbol bloku (ana səhifənin «İdman nəticələri və cədvəllər» paneli, liqa səhifəsi): tənbəl modul — yalnız panel açılanda və ya
// liqa səhifəsində yüklənir (sahib 2026-11-19: «kodu … təmizləyib yer açmaq»). Kod app.js-dən olduğu kimi köçürülüb;
// əsas koddakı köməkçilər app.js-in fbHelpers() funksiyası ilə verilir.

// «Bu gün» (sahib 2026-11-20: canlı hesab, «pulsuz həll»): data/canli.json — yeniləyici football-data.org-un pulsuz planından yazır
// (13 turnir, vəziyyət və hesab), alınmayanda OpenLigaDB; Türkiyə, Rusiya, Azərbaycan API-Football-dan dəqiqə ilə. Fayl əvvəl dəqiqəlik canlı kanaldan, alınmasa saytdan; panel açıq və canlı oyun
// varsa dəqiqədə bir yenidən oxunur. Açar yoxdursa fayl yoxdur, blok çıxmır.
const LIVE_URL = "https://raw.githubusercontent.com/8ulduz/8ulduz/live/m/";
let live = null, liveAt = 0, liveBusy = false, pickWired = false;
// «Bu gün» bloku yerində yenilənir (audit 2026-11-29). Əvvəl canlı fayl yalnız blok ÇƏKİLƏNDƏ soruşulurdu (liveTick) və gələn hesab bütöv
// səhifə çəkilişinə (requestRender) düşürdü; oxucu bloka baxarkən (panel ana səhifənin sonundadır) çəkiliş təxirdədir — hesab donurdu.
// İndi blok sənəddə ikən sayğac faylı özü soruşur (canlı oyun varsa dəqiqədə, yoxsa 5 dəqiqədə bir) və yalnız bloku əvəz edir.
let poll = null, draw = null, tr = null, timer = 0;
const BUGUN = "#view [data-bugun]";
function apply() {
  const el = globalThis.document?.querySelector?.(BUGUN);
  if (!el || !draw) return false;
  const t = document.createElement("template");
  t.innerHTML = draw() || "<div data-bugun></div>"; tr?.(t.content);
  el.replaceWith(t.content);
  return true;
}
function watch() {
  if (timer || !globalThis.document?.querySelector) return;
  timer = setInterval(() => { if (document.querySelector(BUGUN)) poll?.(); else { clearInterval(timer); timer = 0; } }, 30e3);
}
async function liveGet(url, opt) {
  try { const r = await fetch(url, opt); if (r.ok) { const d = await r.json(); if (Array.isArray(d?.matches)) return d; } } catch {}
  return null;
}
async function liveLoad(rerender) {
  if (liveBusy) return;
  liveBusy = true; liveAt = Date.now();
  const slot = Math.floor((Date.now() / 1000 - 45) / 60);
  let d = null;
  for (const m of [slot, slot - 1]) if (!d) d = await liveGet(`${LIVE_URL}${m}/canli.json`, { cache: "no-store", mode: "cors", credentials: "omit" });
  d ||= await liveGet(`${new URL("../data/canli.json", import.meta.url).href}?t=${Math.floor(Date.now() / 6e4)}`);
  liveBusy = false;
  if (d && JSON.stringify(d.matches) !== JSON.stringify(live?.matches)) { live = d; if (!apply()) rerender?.(false); } // blok ekrandadırsa yerində, yoxdursa adi çəkiliş
}
export function view(h, list) {
  const { S, MONTHS, esc, sized, decode, lc, byDate, teamHref, safeHref, clubAz, ordTur, shortDT, OUT, txt, fbLeagues, FL, LIQA, teamSlug } = h;   // bayraqlar və liqa adları app.js-dədir (menyu modulsuz da eyni görünür)
  const asofLabel = d => { const [, m, day] = String(d).split("-").map(Number); return m && day ? `${day} ${MONTHS[m - 1]} oyunlarına qədər` : ""; };
  const GROUP_AZ = { "Eastern Conference": "Şərq", "Western Conference": "Qərb", "League Phase": "Liqa mərhələsi" };
  const FB_HEAD = '<table class="fb-table"><thead><tr><th>#</th><th>Komanda</th><th>O</th><th>Q</th><th>H</th><th>M</th><th>Qol</th><th>F</th><th>Xal</th></tr></thead><tbody>'; // futbol cədvəlinin başlığı (iki yerdə)
  function worldTable(l, g) {
    const rows = g.rows || [];
    if (l.sport === "basketball") return `<table class="fb-table"><thead><tr><th>#</th><th>Komanda</th><th>Q</th><th>M</th><th>%</th><th>Geridə</th></tr></thead><tbody>${rows.map(t => `<tr><td>${esc(t.pos)}</td><td class="nm">${t.logo ? `<img src="${esc(sized(t.logo, 96, 1))}" alt="" loading="lazy" referrerpolicy="no-referrer" data-fail="rm">` : ""}${esc(t.team)}</td><td>${esc(t.w)}</td><td>${esc(t.l)}</td><td>${(t.pct * 100).toFixed(1)}</td><td>${esc(String(t.gb ?? "-"))}</td></tr>`).join("")}</tbody></table>`;
    return `${FB_HEAD}${rows.map(t => `<tr>${/^#[0-9a-f]{3,8}$/i.test(t.color || "") ? `<td style="box-shadow:inset 3px 0 0 ${t.color}" title="${esc(t.note || "")}">` : "<td>"}${esc(t.pos)}</td><td class="nm">${t.logo ? `<img src="${esc(sized(t.logo, 96, 1))}" alt="" loading="lazy" referrerpolicy="no-referrer" data-fail="rm">` : ""}${esc(t.team)}</td><td>${esc(t.p)}</td><td>${esc(t.w)}</td><td>${esc(t.d)}</td><td>${esc(t.l)}</td><td>${esc(t.gf)}:${esc(t.ga)}</td><td>${t.gd > 0 ? "+" : ""}${esc(t.gd)}</td><td><b>${esc(t.pts)}</b></td></tr>`).join("")}</tbody></table>`;
  }
  function footballBlock(list) {
    const all = fbLeagues();
    const fb = all[Math.min(S.fbLeague || 0, Math.max(0, all.length - 1))];
    const news = byDate(list.filter(a => {
      const title = lc(decode(a.title));
      if (/(?:basketbol|voleybol|həndbol|tennis|cüdo|güləş|boks|futzal)/u.test(title)) return false;
      return a.category === "idman" && /futbol|premyer|liqa|qarabağ|neftçi|qarabag|sabah fk|mill[iı]/iu.test(title);
    })).slice(0, 4);
    // Liqa məlumatı yoxdursa blok yoxdur.
    if (!fb) return "";
    const tab = (S.fbTab === "table" && !fb.table?.length) ? "results" : (S.fbTab || "results");
    const picker = leaguePicker(all, fb);
    if (fb.world) {
      const groups = fb.groups || [];
      const gi = Math.min(Number(S.fbTab) || 0, groups.length - 1);
      const gtabs = groups.length > 1 ? `<div class="fb-groups">${groups.map((g, i) => `<button type="button" class="pill${i === gi ? " on" : ""}" data-fbtab="${i}">${esc(GROUP_AZ[g.name] || g.name)}</button>`).join("")}</div>` : "";
      const wteams = (groups[gi]?.rows || []).slice(0, 12).map(t => `<a href="${teamHref(fb, t.full || t.team)}" class="fb-team" title="${esc(t.full || t.team)}"><b class="pos">${esc(t.pos)}</b>${t.logo ? `<img src="${esc(sized(t.logo, 96, 1))}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" data-fail="rm">` : ""}<span class="nm">${esc(t.team)}</span><span class="pts"><b>${fb.sport === "basketball" ? `${esc(t.w)}-${esc(t.l)}` : t.pts}</b> ${fb.sport === "basketball" ? "" : "xal"}</span></a>`).join("");
      return `<section class="foot"><div class="sec-h"><h2>${fb.sport === "basketball" ? "Basketbol" : "Futbol"}</h2><span class="cnt">${esc(fb.league)}${fb.season ? ` · ${esc(fb.season)}` : ""}${fb.asof ? ` · ${esc(asofLabel(fb.asof))}` : ""}${fb.stale ? " · köhnə məlumat" : ""}</span><a class="more" href="${safeHref(fb.link)}" target="_blank" rel="noopener noreferrer">Vikipediya ↗</a></div>
        ${picker}
        <div class="strip"><div class="fb-teams">${wteams}</div></div>
        ${gtabs}
        <div class="fb-pane">${groups[gi] ? worldTable(fb, groups[gi]) : ""}</div>${games(fb)}</section>`;
    }
    const teams = fb.table.map(t => `<a href="${teamHref(fb, t.team)}" class="fb-team" title="${esc(t.team)}: ${esc(t.p)} oyun, ${esc(t.w)} Q · ${esc(t.d)} H · ${esc(t.l)} M, qol ${esc(t.gf)}:${esc(t.ga)}"><b class="pos">${esc(t.pos)}</b>${t.logo ? `<img src="${esc(sized(t.logo, 96, 1))}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" data-fail="rm">` : ""}<span class="nm">${esc(clubAz(t.team))}</span><span class="pts"><b>${esc(t.pts)}</b> xal</span></a>`).join("");
    const tabs = [["results", "Nəticələr", fb.roundPlayed], ["fixtures", "Təqvim", fb.roundNext], ["table", "Turnir cədvəli", ""], ["scorers", "Bombardirlər", ""]]
      .filter(([k]) => k !== "table" || fb.table?.length)
      .map(([k, l, r]) => `<button type="button" class="fb-tab${tab === k ? " on" : ""}" data-fbtab="${k}"><span>${l}${r ? `<small>${esc(/^\d+$/.test(String(r)) ? ordTur(r) + " tur" : String(r))}</small>` : ""}</span><i>→</i></button>`).join("");
    const game = g => `<li><b>${esc(clubAz(g.home))}</b><span>${g.played ? `${esc(g.hs ?? "–")} : ${esc(g.as ?? "–")}` : "–"}</span><b>${esc(clubAz(g.away))}</b><time datetime="${esc(g.date || "")}" title="${esc(g.stadium || "")}">${esc(shortDT(g.date))}</time></li>`;
    let pane = "";
    if (tab === "results") pane = fb.results?.length ? `<ul class="games">${fb.results.map(game).join("")}</ul>` : `<p class="muted foot-note">Nəticə hələ yoxdur.</p>`;
    else if (tab === "fixtures") pane = fb.fixtures?.length ? `<ul class="games">${fb.fixtures.map(game).join("")}</ul>` : `<p class="muted foot-note">Növbəti tur hələ elan olunmayıb.</p>`;
    else if (tab === "table") pane = `${FB_HEAD}${fb.table.map(t => `<tr><td>${esc(t.pos)}</td><td class="nm"><a href="${teamHref(fb, t.team)}">${esc(clubAz(t.team))}</a></td><td>${esc(t.p)}</td><td>${esc(t.w)}</td><td>${esc(t.d)}</td><td>${esc(t.l)}</td><td>${esc(t.gf)}:${esc(t.ga)}</td><td>${t.gd > 0 ? "+" : ""}${esc(t.gd)}</td><td><b>${esc(t.pts)}</b></td></tr>`).join("")}</tbody></table>`;
    else if (tab === "scorers") pane = fb.scorers?.length ? `<ol class="fb-scorers">${fb.scorers.map(s => `<li><b>${esc(s.name)}</b> <span class="muted">${esc(clubAz(s.club))}</span><em>${esc(s.goals)} qol</em></li>`).join("")}</ol>` : `<p class="muted foot-note">Bombardir siyahısı alınmadı.</p>`;
    return `<section class="foot"><div class="sec-h"><h2>Futbol</h2><span class="cnt">${esc(fb.league || "")}${fb.season ? ` · ${esc(fb.season)}` : ""}${fb.stale ? " · köhnə məlumat" : ""}</span><a class="more" href="${safeHref(fb.link || "https://pfl.az/")}" target="_blank" rel="noopener noreferrer">pfl.az ↗</a></div>
      ${picker}
      <div class="fb-top${teams ? "" : " noteams"}">${teams ? `<div class="strip"><div class="fb-teams">${teams}</div></div>` : ""}<nav class="fb-links" aria-label="Futbol bölmələri">${tabs}</nav></div>
      <div class="fb-pane">${pane}</div>${games(fb)}
      ${news.length ? `<div class="foot-news">${news.map(a => `<a href="${safeHref(a.sourceUrl)}" ${OUT}>${txt(a.title)}</a>`).join("")}</div>` : ""}</section>`;
  }
  // 9-cu, 10-cu, 1-ci, 3-cü, 6-cı tur: sıra sayı şəkilçisi


  // Liqa düyməsi (sahib 2026-11-19: «liqaların adları səliqəli yazılsın: ölkənin adı qalın, liqa adı nazik, ölkə bayrağı olsun»).
  // Bayraq SVG-dir (Windows-da bayraq emojisi hərf kimi görünür); app.css-də yer olmadığı üçün stil burada.
  const leagueLabel = l => {
    const [fl, country, name] = l.world ? (LIQA[l.id] || ["", "", l.league || l.short || ""]) : ["az", "Azərbaycan", l.short || l.league || ""];
    return `<span style="display:inline-flex;align-items:center;gap:5px;white-space:nowrap">${FL[fl] || ""}${country ? `<b style="font-weight:800">${esc(country)}</b>` : ""}<span style="font-weight:400">${esc(name)}</span></span>`;
  };
  // Bu günün oyunları: canlılar əvvəl, sonra başlayacaqlar, sonra bitənlər (sıranı yeniləyici qoyur)
  const LIVE_FL = { PL: "eng", ELC: "eng", PD: "esp", SA: "ita", BL1: "ger", FL1: "fra", DED: "ned", PPL: "por", BSA: "bra", TSL: "tur", RPL: "rus", AZE: "az" };
  const LIVE_COMP = { PL: "Premyer Liqa", ELC: "Çempionşip", PD: "La Liqa", SA: "Seriya A", BL1: "Bundesliqa", FL1: "Liqa 1", DED: "Eredivizie",
    PPL: "Primeyra Liqa", CL: "Çempionlar Liqası", BSA: "Braziliya", CLI: "Libertadores", WC: "Dünya çempionatı", EC: "Avropa çempionatı", TSL: "Süper Liq", RPL: "Rusiya", AZE: "Premyer Liqa" };
  const bakuDay = d => { const x = new Date(d); return Number.isNaN(+x) ? "" : x.toLocaleDateString("en-CA", { timeZone: "Asia/Baku" }); };
  const isLive = m => m.s === "live" || m.s === "ht";
  function liveTick() {
    const on = (live?.matches || []).some(isLive);
    if (globalThis.document?.visibilityState === "visible" && Date.now() - liveAt > (on ? 60e3 : 5 * 60e3)) liveLoad(h.requestRender);
    return on;
  }
  const tm = d => { const x = new Date(d); if (Number.isNaN(+x)) return ""; const t = x.toLocaleTimeString("az-AZ", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Baku" });
    const [, mo, dd] = bakuDay(x).split("-").map(Number); return bakuDay(x) === bakuDay(Date.now()) ? t : `${dd} ${String(MONTHS[mo - 1] || "").slice(0, 3)}, ${t}`; };
  // Seçilmiş liqanın oyunları və canlı hesab cədvəlin altında (sahib 2026-11-26: «İstənilən liqanı seçəndə cədvəlin altında və
  // bölmədə oyunlar və canlı skorlar olsun. Bu bütün turnirlərdə bu cür olsun»): hər liqa eyni qayda ilə oyunlar.js-dən (liqa
  // səhifəsi də onu işlədir): liqanın faylı data/futbol/<liqa>.json, isti ikən dəqiqəlik canlı nüsxə. Əvvəlki 12 liqalıq
  // xəritə (2026-11-20, yalnız canli.json-un turnirləri) çıxdı.
  // Fayl gələnə qədər boş yer tutucu: modul faylı gətirib bloku onun yerinə özü qoyur (bütöv səhifə yenidən çəkilmir).
  const oyun = id => S.oyun || void (S.oyunP ||= import("./oyunlar.js").then(m => { S.oyun = m; m.setup?.({ sized }); m.league(id); }, () => { S.oyunP = null; }));
  function games(l) {
    const id = teamSlug(l.short || "Premyer Liqa"), O = oyun(id), doc = O?.league(id);
    return doc ? O.block(doc) : `<div data-oy="${esc(id)}"></div>`;
  }
  // Dəqiqə oyunlar.js clock() ilə (yüklənibsə): donmuş və ya bitmiş oyunun köhnə dəqiqəsi qalmır (sahib 2026-12-10).
  const mn = m => { const c = S.oyun?.clock ? S.oyun.clock(m.min, Date.parse(m.t), Date.parse(live?.checkedAt)) : m.min || ""; return c === null ? null : c ? esc(c) + "'" : "Canlı"; };
  const st = m => m.s === "live" ? (mn(m) === null ? "Nəticə gözlənilir" : `<b style="color:#e11d48">● ${mn(m)}</b>`) : m.s === "ht" ? '<b style="color:#e11d48">Fasilə</b>' : m.s === "ft" ? "Bitdi" : m.s === "pp" ? "Təxirə salınıb" : esc(tm(m.t));
  const sc = m => m.hs == null ? "–" : `${esc(m.hs)} : ${esc(m.as)}`;
  const li = m => `<li style="display:grid;grid-template-columns:92px 1fr auto 1fr;gap:8px;align-items:center;padding:6px 0;border-bottom:1px solid var(--border)"><small style="display:flex;flex-direction:column;line-height:1.2"><span style="display:inline-flex;gap:4px;align-items:center">${FL[LIVE_FL[m.c]] || ""}<span style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(LIVE_COMP[m.c] || m.c)}</span></span>${st(m)}</small><b style="text-align:right">${esc(m.h)}</b><span style="font-weight:800;min-width:44px;text-align:center">${sc(m)}</span><b>${esc(m.a)}</b></li>`;
  function liveBlock() {
    const on = liveTick(), today = bakuDay(Date.now());
    const rows = (live?.matches || []).filter(m => bakuDay(m.t) === today).slice(0, 14);
    poll = liveTick; draw = liveBlock; tr = S.tr; watch();
    if (!rows.length) return "";
    return `<section class="foot" data-bugun><div class="sec-h"><h2>Bu gün</h2><span class="cnt">${on ? "canlı hesab" : "oyunlar və nəticələr"}</span><a class="more" href="https://www.football-data.org/" target="_blank" rel="noopener noreferrer" title="football-data.org, OpenLigaDB, API-Football">Mənbə ↗</a></div><ul style="list-style:none;margin:0;padding:0;font-size:14px">${rows.map(li).join("")}</ul></section>`;
  }
  // Liqa seçimi (sahib 2026-11-19: «liqaların adları səliqəli … ölkənin adı qalın, liqa adı nazik, ölkə bayrağı»; 2026-11-20:
  // «liqaların adları olan yeri nizamlamaq»): 27 liqa telefonda bir uzun sürüşən sətirdə idi, 1,5-i görünürdü. İndi seçilmiş liqa bir
  // düymədir; açanda ölkələr sətir-sətir: bayraq və qalın ölkə adı bir dəfə, liqalar nazik düymələr. Azərbaycan və UEFA əvvəl,
  // basketbol sonda. Stil burada (app.css büdcəsi doludur); <details> açılıb-bağlanmanı JS-siz edir, seçim mövcud data-fbleague ilə.
  function leaguePicker(all, fb) {
    if (all.length < 2) return "";
    // Açıq siyahı təkrar çəkilişdə (dəqiqəlik yenilənmə) bağlanmasın; liqa seçiləndə bağlanır
    if (!pickWired && globalThis.document) {
      pickWired = true;
      document.addEventListener("toggle", e => { if (e.target.classList?.contains("fbp")) S.fbPick = e.target.open; }, true);
      document.addEventListener("click", e => { if (e.target.closest?.(".fbp [data-fbleague]")) S.fbPick = false; }, true);
    }
    const groups = new Map();
    all.forEach((l, i) => {
      const [fl, country, name] = l.world ? (LIQA[l.id] || ["", "", l.league || l.short || ""]) : ["az", "Azərbaycan", l.short || l.league || ""];
      const bb = l.sport === "basketball", key = bb ? "bb" : country;
      if (!groups.has(key)) groups.set(key, { fl: bb ? "" : fl, country: bb ? "Basketbol" : country, rank: bb ? 3 : country === "Azərbaycan" ? 0 : country === "UEFA" ? 1 : 2, at: i, items: [] });
      groups.get(key).items.push(`<button type="button" class="pill${l === fb ? " on" : ""}" data-fbleague="${i}" aria-pressed="${l === fb}">${esc(bb ? `${name}` : name)}</button>`);
    });
    const rows = [...groups.values()].sort((a, b) => a.rank - b.rank || a.at - b.at)
      .map(g => `<div class="fbp-row"><b>${FL[g.fl] || ""}${esc(g.country)}</b><span>${g.items.join("")}</span></div>`).join("");
    return `<style>.fbp{margin:0 0 10px}.fbp>summary{list-style:none;cursor:pointer;display:flex;align-items:center;justify-content:space-between;gap:8px;padding:9px 14px;border:1px solid var(--border);border-radius:12px;font-size:15px}.fbp>summary::-webkit-details-marker{display:none}.fbp>summary small{color:var(--muted);white-space:nowrap}.fbp[open]>summary small i{display:inline-block;transform:rotate(180deg)}.fbp-list{margin-top:6px;border:1px solid var(--border);border-radius:12px;padding:2px 12px}.fbp-row{display:grid;grid-template-columns:minmax(118px,max-content) 1fr;gap:6px 10px;align-items:center;padding:7px 0;border-bottom:1px solid var(--border)}.fbp-row:last-child{border:0}.fbp-row>b{display:flex;align-items:center;gap:6px;font-weight:800;font-size:14px}.fbp-row>span{display:flex;flex-wrap:wrap;gap:6px}.fbp-row .pill{font-weight:400;font-size:13px;padding:4px 11px}@media(max-width:420px){.fbp-row{grid-template-columns:104px 1fr}.fbp-row>b{font-size:13px;line-height:1.2}}</style><details class="fbp"${S.fbPick ? " open" : ""}><summary>${leagueLabel(fb)}<small>${all.length} liqa <i>▾</i></small></summary><div class="fbp-list">${rows}</div></details>`;
  }
  // Bu gün oyun yoxdursa (və ya fayl hələ gəlməyib) boş yer tutucu: fayl gələndə blok onun yerinə qoyulur. Cədvəl də yoxdursa blok bütöv gizlidir.
  const lv = liveBlock(), fb = footballBlock(list);
  return (lv || (fb ? "<div data-bugun></div>" : "")) + fb;
}
