// Tıxac-İndi. Bu modul və onun stilləri yalnız yol məlumatları üçün yüklənir.
const ROADS = new WeakMap();
const OFFICIAL_ROAD = /NİİM|İntellektual İdarəetmə|Nəqliyyat Agentliyi|\bBNA\b|\bDYP\b|yol polisi|Daxili İşlər Nazirliyi|Avtomobil Yolları/iu;
const LEVEL = { bagli: "Bağlı", sixtixac: "Sıx tıxac", tixac: "Tıxac", leng: "Ləng hərəkət", serbest: "Sərbəst" };
const ORDER = Object.keys(LEVEL);
const arr = v => Array.isArray(v) ? v : [];
const km = v => Number(String(v).replace(",", ".")) * 1000;
const clock = t => new Date(t + 144e5).toISOString().slice(11, 16);
const lengthText = m => m < 1000 ? Math.round(m) + " m" : String(m / 1000).replace(".", ",") + " km";
const positive = v => Number.isFinite(v) && v > 0;
const timed = r => r?.travelSec !== undefined || r?.delayMin !== undefined || r?.quietSec !== undefined || r?.normalSec !== undefined;
// Yeni ölçüdə 03:30 proqnozu ayrıca müqayisədir. Köhnə sənəddəki
// extra yalnız adi vaxtdan fərqdir. Gecə proqnozu çatmayanda onu işlətmə.
function delay(r) {
  if (timed(r)) {
    if (!positive(r.travelSec) || !positive(r.quietSec) || !Number.isInteger(r.delayMin)) return null;
    const minutes = Math.max(0, Math.round((r.travelSec - r.quietSec) / 60));
    return minutes === r.delayMin ? minutes : null;
  }
  if (r?.extra === undefined && positive(r?.typ) && positive(r.min)) return Math.max(0, r.min - r.typ);
  return Number.isInteger(r?.extra) && r.extra >= 0 ? r.extra : null;
}
function delayText(r) {
  const n = delay(r);
  if (!timed(r)) return n > 0 ? n + " dəq gecikmə (adi vaxta görə)" : r?.extra === null ? "Gecikmə məlum deyil" : "";
  if (n == null) return "Gecikmə məlum deyil";
  if (n > 0) return "≈ " + n + " dəq gecikmə";
  return r.travelSec > r.quietSec ? "Gecikmə 1 dəq-dən azdır" : "03:30 proqnozunu aşmır";
}
const byDelay = (a, b) => (delay(b) ?? -1) - (delay(a) ?? -1);
const minutes = s => !positive(s) ? "məlum deyil" : s < 60 ? "1 dəq-dən az" : Math.round(s / 60) + " dəq";
// 0,0 km əvvəlki formatda 50 metrdən qısa hissəni də ifadə edə bilər.
function jamText(m, old, measured) {
  if (measured === 0) return "Tıxacın uzunluğu ölçülməyib";
  if (m === 0 && measured) return "Ölçülən hissədə ağır tıxac qeydə alınmayıb";
  if (Number.isInteger(m) && m >= 0) return m ? lengthText(m) + " tıxac" : "Tıxac yoxdur";
  if (m === undefined && old != null && old !== "" && km(old) >= 0) return km(old) ? "Təxminən " + lengthText(Math.round(km(old))) + " tıxac" : "0–50 m";
  return "Tıxacın uzunluğu ölçülməyib";
}
// Marşrutun ümumi məsafəsi ilə tıxac vəziyyəti məlum olan məsafə fərqlənir.
const coverage = (m, total) => Number.isInteger(m) && m > 0 ? `<small class="tx-coverage">Ölçülən hissə · ${lengthText(m)}${Number.isInteger(total) && total > m ? " / " + lengthText(total) : ""}</small>` : "";
const badge = (level, m) => {
  const key = ORDER.includes(level) ? level : "unknown";
  return `<strong class="tx-level tx-${key}">${key === "serbest" && m > 0 ? "Əsasən sərbəst" : LEVEL[key] || "Ölçülməyib"}</strong>`;
};

// Küçənin vaxtını onun daxil olduğu marşrutun vaxtından götürmürük.
// Küçədə way yalnız istiqaməti bildirir. Marşrutda özü başlıqdır.
function timedRow(r, esc, route = false) {
  const way = r.way || r.dir || "", label = route && r.way || r.name;
  const direction = way && way !== label ? `<small>${esc(way)}</small>` : "";
  const n = delay(r);
  const levels = route ? "" : badge(r.knownM === 0 ? "?" : r.level, r.jamM);
  const status = jamText(r.jamM, null, r.knownM ?? true);
  return `<li class="tx-trip">
    <div class="tx-title"><b>${esc(label)}</b>${levels}</div>${direction}
    <div class="tx-times"><span>Yol vaxtı <b>${minutes(r.travelSec)}</b></span>
      <strong${n > 0 ? ' class="tx-lag"' : ""}>${delayText(r)}</strong></div>
    <small>${positive(r.normalSec) ? "Adətən " + minutes(r.normalSec) : "Adi vaxt məlum deyil"}${n == null ? "" : " · 03:30 proqnozu " + minutes(r.quietSec)}</small>
    <div class="tx-length"><small>${status}</small>${coverage(r.knownM, r.partM)}</div></li>`;
}

// Yeni ölçü metrlədir. Əvvəlki JSON-da baldan dəqiq məsafə çıxarmaq olmur.
// 0 bal da yuvarlaqlaşdırma nəticəsi ola bilər. Bilinməyən uzunluğu uydurma.
function district(d, [name, score, jamKm], esc, compared) {
  const z = d.districts?.[name], fresh = z?.known >= 2000 && Number.isInteger(z.jam) && z.jam >= 0 && Number.isInteger(z.mod) && z.mod >= 0;
  const jam = fresh ? z.jam : z != null ? NaN : Math.round(km(jamKm));
  const lines = [];
  if (jam > 0) lines.push((fresh ? "" : "Təxminən ") + lengthText(jam) + " boyunca tıxac var.");
  if (fresh && !jam) lines.push(compared ? "Ölçülən hissələrdə ağır tıxac qeydə alınmayıb." : "Tıxac yoxdur.");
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
  const example = slow ? `<small>${esc(slow.way || slow.name)}${!slow.way && slow.dir ? " · " + esc(slow.dir) : ""} · ${delayText(slow)}${slow.jamM > 0 ? " · " + jamText(slow.jamM) : ""}</small>` : "";
  return `<li><b>${esc(name)} rayonu</b><span>${lines.join(" ")}</span>${fresh ? coverage(z.known) : ""}${example}</li>`;
}

function routeTimes(data, esc) {
  const routes = arr(data.routes).filter(r => r?.name && (timed(r) || positive(r.min)));
  if (!routes.length) return "";
  routes.sort(byDelay);
  const row = r => timed(r) ? timedRow(r, esc, true) : `<li><div><b>${esc(r.name)}</b><small>${esc(r.dir || "")}${positive(r.typ) ? " · adətən " + r.typ + " dəq" : ""}</small><small>${jamText(r.jamM, null, r.knownM)}</small>${coverage(r.knownM)}</div>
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
  const streets = arr(d.streets).filter(s => s?.name && (s.at == null || s.at === at) && (timed(s) || s.level !== "serbest" || s.jamM > 0));
  const rank = s => ORDER.includes(s.level) ? ORDER.indexOf(s.level) : ORDER.length;
  streets.sort((a, b) => rank(a) - rank(b) || byDelay(a, b) || (b.jamM ?? km(b.jamKm)) - (a.jamM ?? km(a.jamKm)));
  const street = s => {
    if (timed(s)) return timedRow(s, esc);
    const note = [esc(s.dir || ""), jamText(s.jamM, s.jamKm, s.knownM), delayText(s)].filter(Boolean);
    return `<li><div><b>${esc(s.name)}</b><small>${note.join(" · ")}</small>${coverage(s.knownM)}</div>${badge(s.level, s.jamM)}</li>`;
  };
  const more = streets.length > 3 ? `<details><summary>Digər küçələr (${streets.length - 3})</summary><ul>${streets.slice(3).map(street).join("")}</ul></details>` : "";
  const list = streets.length ? `<ul>${streets.slice(0, 3).map(street).join("")}</ul>${more}` :
    d.counted > 0 && !d.jammed ? "<p>Ölçülən küçələrdə ciddi tıxac qeydə alınmayıb.</p>" : "<p>Küçələr üzrə yeni məlumat yoxdur.</p>";
  const districts = arr(d.rayons).filter(Array.isArray), watch = arr(d.watch).filter(Array.isArray);
  const compared = streets.some(timed) || arr(d.routes).some(timed) || watch.some(([name]) => timed(d.watchTravel?.[name]));
  const ray = districts.length ? `<section class="tix-olcu tix-districts"><h2>Rayonlar üzrə vəziyyət</h2>
    <p>Yalnız ölçülən marşrutlar üzrə. Bir marşrut bir neçə rayondan keçə bilər.</p><ul>${districts.map(z => district(d, z, esc, compared)).join("")}</ul></section>` : "";
  const eight = watch.length ? `<section class="tix-olcu tx-rows"><h2>Səkkiz əsas yol</h2><ul>${watch.map(([name, level, k]) => {
    const travel = d.watchTravel?.[name], metres = d.watchMetres?.[name];
    if (level !== "?" && timed(travel)) return timedRow({ ...travel, name, level, jamM: metres, knownM: d.watchKnownM?.[name] ?? travel.knownM }, esc);
    const note = [esc(travel?.dir || ""), jamText(metres, k), delayText(travel)].filter(Boolean);
    return `<li><div><b>${esc(name)}</b>${level === "?" ? "" : `<small>${note.join(" · ")}</small>${coverage(d.watchKnownM?.[name])}`}</div>${badge(level, metres)}</li>`;
  }).join("")}</ul></section>` : "";
  const events = arr(d.events).filter(e => Number.isFinite(e?.t) && e.t <= at && at - e.t < 43200e3).slice(0, 10);
  const feed = events.length ? `<section class="tix-olcu"><h2>Son dəyişikliklər</h2><ul class="tix-ev">${events.map(e => `<li><time>${clock(e.t)}</time> ${esc(e.text)}</li>`).join("")}</ul></section>` : "";
  const guide = compared ? `<details class="tx-method"><summary>Gecikmə necə hesablanır?</summary>
    <p>Yol vaxtı ölçü anındakı gediş proqnozudur. «Adətən» həftənin həmin günü və saatı üçün gözlənilən vaxtdır. Canlı məlumat çatmayanda Mapbox adi trafikdən istifadə edə bilər.</p>
    <p>Gecikmə yol vaxtının həftənin eyni günü Bakı saatı ilə 03:30 üçün proqnozdan nə qədər çox olduğunu göstərir. Bu, təxmini fərqdir. Vaxtlar və fərq saniyə ilə hesablanır, ayrıca dəqiqəyə yuvarlaqlaşdırılır.</p>
    <p>Marşrutda başlanğıc, ara və son nöqtələr eynidir, seçilən yol dəyişə bilər. Küçədə yalnız eyni istiqamətli uyğun hissələr müqayisə olunur. Uyğun proqnoz yoxdursa gecikmə məlum deyil.</p>
    <p>Tıxacın uzunluğu hərəkətin çox çətin olduğu hissələrin cəmidir. Yol vaxtı və gecikmə göstərilən yol hissəsinin tamamına aiddir. Ölçülən hissə tıxacın vəziyyəti məlum olan məsafədir.</p></details>` : "";
  return `<div class="tix-data"><div class="tx-stamp"><span>Ölçü vaxtı <b>${clock(at)}</b></span><span>Mapbox · 8ulduz.az</span></div>
    ${alerts.length ? `<div class="tx-alert" role="status">${alerts.join(" ")}</div>` : ""}
    ${guide}
    <div class="tx-grid"><div><section class="tix-olcu tx-rows"><h2>Yolların vəziyyəti</h2>${list}</section>${routeTimes(d, esc)}${eight}</div><div>${ray}${feed}</div></div>
    <p class="tix-src">Ölçmə Bakı vaxtı ilə 07:00–22:00 arasında aparılır. Mənbə — Mapbox.</p></div>`;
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
.tx-stamp,.tx-rows li,.tx-title,.tx-times{display:flex;justify-content:space-between;align-items:center;gap:10px}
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
.tx-rows li.tx-trip{display:block;padding-block:14px}
.tx-title{align-items:baseline;gap:4px 12px;flex-wrap:wrap}
.tx-title b{flex:1 1 150px;text-wrap:pretty}
.tx-title .tx-level{font-weight:500}
.tx-times{flex-wrap:wrap;gap:4px 10px;margin:6px 0 4px;font-size:14px}
.tx-times b{font-size:17px;white-space:nowrap}
.tx-times .tx-lag{background:var(--card2);color:var(--primary);padding:3px 8px;border-radius:6px}
.tx-method{margin-bottom:12px;color:var(--muted);font-size:14px}
.tx-method summary{color:var(--primary);cursor:pointer;font-weight:600;padding:5px 0}
.tx-method p{margin:5px 0;max-width:84ch;line-height:1.5}
.tx-length{display:flex;flex-wrap:wrap;justify-content:space-between;column-gap:10px}
.tix-data .tix-districts p{font-size:14px;line-height:1.45}
.tix-data .tx-coverage{font-size:13px}
.tx-rows summary{padding:12px 0 2px;cursor:pointer;font-size:15px;font-weight:600}
.tix-data .tix-ev li{font-size:15px}
.tix-ev time{margin-right:6px}
.tix-src{margin:0 0 18px}
@media(min-width:830px){.tx-grid{display:grid;grid-template-columns:minmax(0,1.15fr) minmax(0,1fr);gap:16px}}
@media(max-width:365px){.tix-data .tix-olcu{padding:10px}.tx-rows li{flex-wrap:wrap}.tx-duration{text-align:left}}
`;
  document.head.append(style);
}
