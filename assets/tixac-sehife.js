// Tıxac-İndi. Bu modul və onun stilləri yalnız yol məlumatları üçün yüklənir.
const ROADS = new WeakMap();
const OFFICIAL_ROAD = /NİİM|İntellektual İdarəetmə|Nəqliyyat Agentliyi|\bBNA\b|\bDYP\b|yol polisi|Daxili İşlər Nazirliyi|Avtomobil Yolları/iu;
const LEVEL = { bagli: "Bağlı", sixtixac: "Sıx tıxac", tixac: "Tıxac", leng: "Ləng hərəkət", serbest: "Sərbəst" };
const ORDER = Object.keys(LEVEL);
const arr = v => Array.isArray(v) ? v : [];
const km = v => Number(String(v).replace(",", ".")) * 1000;
const clock = t => new Date(t + 144e5).toISOString().slice(11, 16);
const lengthText = m => m < 1000 ? Math.round(m) + " m" : String(m / 1000).replace(".", ",") + " km";
// Yeni ölçüdə fərq saniyələrdən hesablanır. Yalnız köhnə JSON-da
// dəqiqələrin fərqini göstəririk. null müqayisə üçün məlumatın olmamasıdır.
const delay = r => r?.extra === undefined && r?.typ > 0 && Number.isFinite(r.typ) && Number.isFinite(r.min)
  ? Math.max(0, r.min - r.typ) : Number.isInteger(r?.extra) && r.extra >= 0 ? r.extra : 0;
const delayText = r => delay(r) > 0 ? delay(r) + " dəq gecikmə" : r?.extra === null ? "Gecikmə məlum deyil" : "";
// 0,0 km əvvəlki formatda 50 metrdən qısa hissəni də ifadə edə bilər.
function jamText(m, old) {
  if (Number.isInteger(m) && m >= 0) return m ? lengthText(m) + " tıxac" : "Tıxac yoxdur";
  if (m === undefined && old != null && old !== "" && km(old) >= 0) return km(old) ? "Təxminən " + lengthText(Math.round(km(old))) + " tıxac" : "0–50 m";
  return "Tıxacın uzunluğu ölçülməyib";
}
// Marşrutun ümumi məsafəsi ilə tıxac vəziyyəti məlum olan məsafə fərqlənir.
const coverage = m => Number.isInteger(m) && m > 0 ? `<small class="tx-coverage">Ölçülən hissə · ${lengthText(m)}</small>` : "";
const badge = (level, m) => {
  const key = ORDER.includes(level) ? level : "unknown";
  return `<strong class="tx-level tx-${key}">${key === "serbest" && m > 0 ? "Əsasən sərbəst" : LEVEL[key] || "Ölçülməyib"}</strong>`;
};

// Yeni ölçü metrlədir. Əvvəlki JSON-da baldan dəqiq məsafə çıxarmaq olmur.
// 0 bal da yuvarlaqlaşdırma nəticəsi ola bilər. Bilinməyən uzunluğu uydurma.
function district(d, [name, score, jamKm], esc) {
  const z = d.districts?.[name], fresh = z?.known >= 2000 && Number.isInteger(z.jam) && z.jam >= 0 && Number.isInteger(z.mod) && z.mod >= 0;
  const jam = fresh ? z.jam : z != null ? NaN : Math.round(km(jamKm));
  const lines = [];
  if (jam > 0) lines.push((fresh ? "" : "Təxminən ") + lengthText(jam) + " boyunca tıxac var.");
  if (fresh && !jam) lines.push("Tıxac yoxdur.");
  if (fresh && z.mod > 0) lines.push(lengthText(z.mod) + " boyunca hərəkət ləngdir.");
  if (!lines.length) {
    if (!Number.isFinite(score) || z != null) lines.push("Ölçülməyib");
    else if (score >= 7) lines.push("Ölçülən yollarda sıx tıxac var.");
    else if (score >= 4) lines.push("Ölçülən yollarda tıxac var.");
    else if (score > 0) lines.push("Bəzi hissələrdə hərəkət ləngdir.");
    else lines.push("Ciddi tıxac qeydə alınmayıb.");
  }
  if (!fresh && jam === 0 && jamKm != null && Number.isFinite(score)) lines.push("Tıxacın uzunluğu 0–50 m arasındadır.");
  // Gecikmə bütün rayon üçün deyil, adı çəkilən marşrut üçündür.
  let slow;
  for (const r of arr(d.routes)) {
    if (r?.rayon === name && r.name && delay(r) > delay(slow)) slow = r;
  }
  const example = slow ? `<small>${esc(slow.name)} · ${esc(slow.dir)} · ${delay(slow)} dəq gecikmə${Number.isFinite(slow.jamM) ? " · " + jamText(slow.jamM) : ""}</small>` : "";
  return `<li><b>${esc(name)} rayonu</b><span>${lines.join(" ")}</span>${fresh ? coverage(z.known) : ""}${example}</li>`;
}

function routeTimes(data, esc) {
  const routes = arr(data.routes).filter(r => r?.name && Number.isFinite(r.min) && r.min > 0);
  if (!routes.length) return "";
  routes.sort((a, b) => delay(b) - delay(a));
  const row = r => `<li><div><b>${esc(r.name)}</b><small>${esc(r.dir)}${r.typ > 0 && Number.isFinite(r.typ) ? " · adətən " + r.typ + " dəq" : ""}</small><small>${jamText(r.jamM)}</small>${coverage(r.knownM)}</div>
    <div class="tx-duration"><b>${r.min} dəq</b>${delayText(r) ? `<small>${delayText(r)}</small>` : ""}</div></li>`;
  const head = routes.slice(0, 3).map(row).join("");
  const rest = routes.length > 3 ? `<details><summary>Digər marşrutlar (${routes.length - 3})</summary><ul>${routes.slice(3).map(row).join("")}</ul></details>` : "";
  return `<section class="tix-olcu tx-rows"><h2>Marşrutlar üzrə vaxt</h2><ul>${head}</ul>${rest}</section>`;
}

function measure(S, esc) {
  const d = S.tix, at = Date.parse(d?.updatedAt), age = Date.now() - at;
  if (!Number.isFinite(at) || age < -60000 || age >= 3 * 3600e3) {
    const state = S.tixLoading ? "Yenilənir…" : S.tixError ? "Məlumat alınmadı" : "Yeni ölçü yoxdur";
    const note = S.tixLoading ? "" : "<p>Yollarda hərəkətin vəziyyəti hazırda məlum deyil. Ölçmələr Bakı vaxtı ilə 07:00–22:00 arasında aparılır.</p>";
    return `<section class="tix-data tix-olcu" role="status"><h2>Yolların vəziyyəti</h2><b>${state}</b>${note}</section>`;
  }
  const hour = new Date(at + 144e5).getUTCHours();
  const late = age > ((hour >= 7 && hour < 10 || hour >= 17 && hour < 20) ? 15 : 45) * 60e3;
  const alerts = [];
  if (S.tixError || late) alerts.push("Yeni ölçü yoxdur. Yollarda vəziyyət dəyişmiş ola bilər.");
  if (d.errors > 0) alerts.push("Bəzi marşrutlar üzrə məlumat alınmayıb.");
  const streets = arr(d.streets).filter(s => s?.name && (s.at == null || s.at === at) && (s.level !== "serbest" || s.jamM > 0));
  const rank = s => ORDER.includes(s.level) ? ORDER.indexOf(s.level) : ORDER.length;
  streets.sort((a, b) => rank(a) - rank(b) || delay(b) - delay(a) || (b.jamM ?? km(b.jamKm)) - (a.jamM ?? km(a.jamKm)));
  const street = s => {
    const note = [esc(s.dir), jamText(s.jamM, s.jamKm), delayText(s)].filter(Boolean);
    return `<li><div><b>${esc(s.name)}</b><small>${note.join(" · ")}</small>${coverage(s.knownM)}</div>${badge(s.level, s.jamM)}</li>`;
  };
  const more = streets.length > 3 ? `<details><summary>Digər küçələr (${streets.length - 3})</summary><ul>${streets.slice(3).map(street).join("")}</ul></details>` : "";
  const list = streets.length ? `<ul>${streets.slice(0, 3).map(street).join("")}</ul>${more}` :
    d.counted > 0 && !d.jammed ? "<p>Ölçülən küçələrdə ciddi tıxac qeydə alınmayıb.</p>" : "<p>Küçələr üzrə yeni məlumat yoxdur.</p>";
  const districts = arr(d.rayons).filter(Array.isArray);
  const ray = districts.length ? `<section class="tix-olcu tix-districts"><h2>Rayonlar üzrə vəziyyət</h2>
    <p>Yalnız ölçülən marşrutlar üzrə</p><ul>${districts.map(z => district(d, z, esc)).join("")}</ul></section>` : "";
  const watch = arr(d.watch).filter(Array.isArray);
  const eight = watch.length ? `<section class="tix-olcu tx-rows"><h2>Səkkiz əsas yol</h2><ul>${watch.map(([name, level, k]) => {
    const travel = d.watchTravel?.[name], metres = d.watchMetres?.[name];
    const note = [esc(travel?.dir || ""), jamText(metres, k), delayText(travel)].filter(Boolean);
    return `<li><div><b>${esc(name)}</b>${level === "?" ? "" : `<small>${note.join(" · ")}</small>${coverage(d.watchKnownM?.[name])}`}</div>${badge(level, metres)}</li>`;
  }).join("")}</ul></section>` : "";
  const events = arr(d.events).filter(e => Number.isFinite(e?.t) && e.t <= at && at - e.t < 43200e3).slice(0, 10);
  const feed = events.length ? `<section class="tix-olcu"><h2>Son dəyişikliklər</h2><ul class="tix-ev">${events.map(e => `<li><time>${clock(e.t)}</time> ${esc(e.text)}</li>`).join("")}</ul></section>` : "";
  return `<div class="tix-data"><div class="tx-stamp"><span>Ölçü vaxtı <b>${clock(at)}</b></span><span>Mapbox · 8ulduz.az</span></div>
    ${alerts.length ? `<div class="tx-alert" role="status">${alerts.join(" ")}</div>` : ""}
    <div class="tx-grid"><div><section class="tix-olcu tx-rows"><h2>Yolların vəziyyəti</h2>${list}</section>${routeTimes(d, esc)}${eight}</div><div>${ray}${feed}</div></div>
    <p class="tix-src">8ulduz.az gecikməni Mapbox-un həmin istiqamət üzrə cari və adi yol vaxtı təxminlərinin fərqindən hesablayır. Vaxtlar dəqiqəyə yuvarlaqlaşdırılır. Ölçmə Bakı vaxtı ilə 07:00–22:00 arasında aparılır.</p></div>`;
}

// Yol xəbərlərini bir dəfə seç. Yaş və Bakı filtrini hər çəkilişdə yenilə.
export function view(h) {
  const { S, localRoadItems, roadItems, esc, txt, safeHref, OUT, sourceName, shownSource, ago, HOUR, loadTixac } = h;
  loadTixac();
  const list = S.data?.articles || [];
  let hit = ROADS.get(list);
  if (!hit || hit[0] !== S.lang) ROADS.set(list, hit = [S.lang, roadItems(list)]);
  const roads = hit[1];
  const items = localRoadItems(roads).slice(0, 40);
  const official = roads.filter(a => Date.now() - Date.parse(a.publishedAt) < 12 * HOUR && OFFICIAL_ROAD.test(`${a.title} ${a.summary || ""}`)).slice(0, 6);
  const rows = news => `<ul class="tix-list">${news.map(a => `<li><a href="${safeHref(a.sourceUrl || "#")}" ${OUT}><span class="ic" aria-hidden="true">${a.icon}</span><span class="tt">${txt(a.title)}</span><span class="meta">${sourceName(shownSource(a))} · ${ago(a.publishedAt)}</span></a></li>`).join("")}</ul>`;
  return `<div class="page-h"><div><h1>Tıxac-İndi</h1><p class="sec-desc">Bakı və Abşeron</p></div>${items.length ? `<span class="cnt">${items.length} xəbər</span>` : ""}</div>
    ${measure(S, esc)}
    ${official.length ? `<section class="tix-olcu"><h2>Rəsmi elanlar</h2>${rows(official)}</section>` : ""}
    <section class="tix-olcu"><h2>Yol xəbərləri</h2>${items.length ? rows(items) : '<p>Son 2 saatda Bakı və Abşeron üzrə uyğun yol xəbəri tapılmadı.</p>'}</section>`;
}

// Ümumi səhifənin CSS yükü artmır. Yeni sorğu olmadan modul ilə gəlir.
if (globalThis.document?.head?.append) {
  const style = document.createElement("style");
  style.textContent = `
.tix-data{font-variant-numeric:tabular-nums;overflow-wrap:anywhere}
.tix-data .tix-olcu{padding:14px 16px}
.tix-data h2{font-size:18px}
.tx-stamp,.tx-rows li{display:flex;justify-content:space-between;align-items:center;gap:10px}
.tx-stamp,.tix-src,.tix-data small{font-size:14px;line-height:1.45;color:var(--muted)}
.tx-stamp{margin:0 0 12px;flex-wrap:wrap}
.tx-stamp b,.tx-duration small,.tx-alert,.tx-rows summary{color:var(--primary)}
.tx-alert{font-size:15px;margin:0 0 12px}
.tix-data li{font-size:16px;line-height:1.4;padding:10px 0;margin:0}
.tix-data li+li{border-top:1px solid var(--border)}
.tix-data li:last-child{padding-bottom:0}
.tx-level,.tx-duration{flex:none;text-align:right;font-size:14px}
.tx-level:before{content:"";background:var(--signal,var(--muted));width:8px;height:8px;display:inline-block;border-radius:50%;margin-right:6px}
.tx-bagli,.tx-sixtixac{--signal:#f05252}.tx-tixac{--signal:#ef8622}.tx-leng{--signal:#ecb81a}.tx-serbest{--signal:#19b287}
.tix-data small,.tix-districts span{display:block;margin-top:3px}
.tix-districts span{font-size:15px}
.tx-duration b{font-size:16px}
.tix-data .tx-coverage{font-size:13px}
.tx-rows summary{padding:12px 0 2px;cursor:pointer;font-size:15px;font-weight:600}
.tix-data .tix-ev li{font-size:15px}
.tix-ev time{margin-right:6px}
.tix-src{margin:0 0 18px}
@media(min-width:830px){.tx-grid{display:grid;grid-template-columns:minmax(0,1.15fr) minmax(0,1fr);gap:16px}}
@media(max-width:829px){.tx-grid,.tx-grid>div{display:contents}.tix-data:has(.tx-grid){display:flex;flex-direction:column}.tix-districts{order:1}.tx-grid .tx-rows:not(:first-child),.tx-grid .tix-olcu:not(.tx-rows,.tix-districts),.tix-src{order:2}}
@media(max-width:365px){.tix-data .tix-olcu{padding:10px}.tx-rows li{flex-wrap:wrap}.tx-duration{text-align:left}}
`;
  document.head.append(style);
}
