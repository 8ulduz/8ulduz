#!/usr/bin/env node
// Avtomatik tıxac ölçüsü (sahib, 2026-11-14: «avtomatik tıxac xəbərləri hazırlayıb verən sistem qur», sonra «Bəli, Mapbox»).
// Mənbə: Mapbox Directions API, «driving-traffic» profili (Azərbaycan Mapbox-un tıxac örtüyündədir). Sahib 2026-11-14 hesaba kart
// bağladı («hazır»): ayda 100 000 sorğu pulsuzdur, artığı pullu (≈ 2 $ / 1 000). Mapbox-da xərc həddi yoxdur — qoruma DAILY_CAP-dır.
// TomTom yoxlanıb (2026-11-14): açar işləyir, amma Bakıda (və Tbilisidə) yol məlumatı yoxdur — «Point too far from nearest
// existing segment»; İstanbulda var. Waze-in xəritəsindən məlumat çəkmək onun şərtlərinə ziddir: qurulmur.
//
// Bir dövrə = 35 sorğu: Bakının 12 rayonunu (Abşeronla) əhatə edən 35 marşrut (hər biri 3 nöqtə). Mapbox marşrutu hissələrə bölüb hər hissənin tıxac dərəcəsini verir
// (low/moderate/heavy/severe); hissələr addımların (küçələrin) adı ilə toplanır, beləcə marşrut boyu tıxac olan hər küçə adı ilə
// çıxır. Səhər (Bakı 14:00-dək) marşrut şəhərə doğru, sonra şəhərdən çıxışa doğrudur.
// Büdcə: pik saatlarda (07–10, 17–20) hər 6 dəq = 60 dövrə, qalan vaxt (10–17, 20–22) hər 30 dəq = 18 dövrə;
// 78 × 35 = 2 730/gün. Sakit vaxt proqnozu gündə 2 × 35, ehtiyatla ən çox 84 əlavə sorğu. Dövrə yalnız bütöv gedir: gündə 3 000 sorğunu keçəcəksə heç başlamır
// (DAILY_CAP, vəziyyət faylında sayılır) — ən pis halda ayda 93 000.
// Açar yalnız MAPBOX_TOKEN mühit dəyişənindədir; heç vaxt çap olunmur, xətada yalnız HTTP kodu və açarsız səbəb yazılır.
// Nəticə: tixac.json (marşrutlar, tıxaclı küçələr, son 12 saatın avtomatik xəbərləri) → «tixac» budağı → saytın Tıxac səhifəsi.
// İstifadə: node tixac.cjs <çıxış qovluğu> [əvvəlki tixac.json] [tarix.json] [hafta.json]   |   node tixac.cjs --yoxla
"use strict";
const fs = require("node:fs"), path = require("node:path");
const { createHash } = require("node:crypto");

// [en, enlik] cütləri (Mapbox sırası). Ad oxucu üçündür; küçə adları Mapbox-dan gəlir.
const ROUTES = [
  { id: "simal", rayon: "Binəqədi", name: "Bakı–Sumqayıt yolu — 20 Yanvar — Tbilisi prospekti", pts: [[49.7050, 40.5360], [49.8090, 40.4040], [49.8140, 40.3760]] },
  { id: "qerb", rayon: "Nərimanov", name: "Binəqədi — Moskva prospekti — Ziya Bünyadov prospekti", pts: [[49.8150, 40.4500], [49.8460, 40.4150], [49.8700, 40.4240]] },
  { id: "aeroport", rayon: "Nizami", name: "Aeroport yolu — Heydər Əliyev prospekti — Gənclik", pts: [[50.0300, 40.4400], [49.9180, 40.4180], [49.8513, 40.4006]] },
  { id: "cenub", rayon: "Xətai", name: "Zığ şossesi — Babək prospekti — Neftçilər prospekti", pts: [[49.9600, 40.3700], [49.8900, 40.3940], [49.8400, 40.3660]] },
  { id: "sebail", rayon: "Səbail", name: "Fəvvarələr — Azneft — Neftçilər prospekti", pts: [[49.8375, 40.3720], [49.8480, 40.3620], [49.8680, 40.3770]] },
  { id: "bayil", rayon: "Səbail", name: "Badamdar — Bayıl", pts: [[49.8000, 40.3400], [49.8300, 40.3450], [49.8470, 40.3600]] },
  { id: "qaradag", rayon: "Qaradağ", name: "Lökbatan — Şıx — Bayıl", pts: [[49.7250, 40.3300], [49.7900, 40.3150], [49.8250, 40.3300]] },
  { id: "yasamal", rayon: "Yasamal", name: "Yasamal — İnşaatçılar — Hüsü Hacıyev", pts: [[49.7900, 40.3900], [49.8150, 40.3800], [49.8350, 40.3780]] },
  { id: "cavid", rayon: "Yasamal", name: "Hüseyn Cavid prospekti — Elmlər Akademiyası — 28 May", pts: [[49.7950, 40.3700], [49.8150, 40.3770], [49.8400, 40.3790]] },
  { id: "serifzade", rayon: "Yasamal", name: "Badamdar — Şərifzadə — Yasamal", pts: [[49.8100, 40.3500], [49.8150, 40.3700], [49.8000, 40.3850]] },
  { id: "merkez", rayon: "Nəsimi", name: "Mərkəz — 28 May — Xətai", pts: [[49.8300, 40.3800], [49.8490, 40.3790], [49.8650, 40.3800]] },
  { id: "fuzuli", rayon: "Nəsimi", name: "Füzuli — Səməd Vurğun — Xətai", pts: [[49.8400, 40.3850], [49.8600, 40.3830], [49.8750, 40.3780]] },
  { id: "azadliq", rayon: "Nəsimi", name: "Azadlıq prospekti", pts: [[49.8400, 40.3850], [49.8430, 40.4100], [49.8430, 40.4300]] },
  { id: "dernegul", rayon: "Binəqədi", name: "20 Yanvar — Nəsimi — Dərnəgül", pts: [[49.8100, 40.4040], [49.8300, 40.4220], [49.8600, 40.4250]] },
  { id: "ataturk", rayon: "Nərimanov", name: "Təbriz — Atatürk prospekti — Nərimanov", pts: [[49.8550, 40.3900], [49.8700, 40.4040], [49.8850, 40.4150]] },
  { id: "kor", rayon: "Nərimanov", name: "Ziya Bünyadov — Koroğlu dairəsi", pts: [[49.8700, 40.4240], [49.9000, 40.4250], [49.9180, 40.4180]] },
  { id: "nobel", rayon: "Xətai", name: "Nobel prospekti — Əhmədli", pts: [[49.8700, 40.3700], [49.9000, 40.3720], [49.9400, 40.3750]] },
  // Səhər köhnə nöqtələrdən 1 828 km dolama yol alınırdı. Nobel, Xocalı
  // və Füzuli marşrutlarında ölçülən nöqtələrdən şəhərə doğru gedirik.
  { id: "agseher", rayon: "Xətai", name: "Ağ şəhər — Xətai", pts: [[49.9000, 40.3720], [49.8950, 40.3880], [49.8750, 40.3780]] },
  { id: "xocali", rayon: "Xətai", name: "Xocalı prospekti — Həzi Aslanov", pts: [[49.8700, 40.3830], [49.8950, 40.3880], [49.9250, 40.3950]] },
  { id: "qarayev", rayon: "Nizami", name: "Koroğlu — Qara Qarayev — Əhmədli", pts: [[49.9000, 40.4200], [49.9300, 40.4050], [49.9550, 40.3900]] },
  { id: "bineqedi", rayon: "Binəqədi", name: "Binəqədi qəsəbəsi — Moskva prospekti", pts: [[49.8300, 40.4650], [49.8400, 40.4400], [49.8450, 40.4250]] },
  { id: "xirdalan", rayon: "Abşeron", name: "Xırdalan — Biləcəri — 20 Yanvar", pts: [[49.7550, 40.4480], [49.7900, 40.4250], [49.8100, 40.4050]] },
  { id: "masazir", rayon: "Abşeron", name: "Novxanı — Masazır — Xırdalan", pts: [[49.7500, 40.4900], [49.7600, 40.4600], [49.7550, 40.4480]] },
  { id: "sumqayit", rayon: "Abşeron", name: "Sumqayıt — Corat — Bakı yolu", pts: [[49.6500, 40.5850], [49.6900, 40.5550], [49.7200, 40.5200]] },
  { id: "novxani", rayon: "Abşeron", name: "Novxanı — Binəqədi yolu", pts: [[49.7900, 40.5300], [49.8200, 40.4900], [49.8300, 40.4600]] },
  { id: "bakixanov", rayon: "Sabunçu", name: "Bakıxanov — Koroğlu dairəsi", pts: [[49.9700, 40.4250], [49.9400, 40.4250], [49.9200, 40.4180]] },
  { id: "mastaga", rayon: "Sabunçu", name: "Maştağa — Zabrat — Bakı", pts: [[49.9900, 40.5300], [49.9550, 40.4800], [49.9250, 40.4300]] },
  { id: "bilgeh", rayon: "Sabunçu", name: "Bilgəh — Nardaran — Maştağa", pts: [[50.0400, 40.5700], [49.9900, 40.5600], [49.9600, 40.5150]] },
  { id: "merdekan", rayon: "Xəzər", name: "Mərdəkan — Qala — Aeroport yolu", pts: [[50.1400, 40.4900], [50.0800, 40.4700], [50.0300, 40.4400]] },
  { id: "buzovna", rayon: "Xəzər", name: "Buzovna — Maştağa", pts: [[50.1100, 40.5200], [50.0500, 40.5300], [49.9900, 40.5300]] },
  { id: "turkan", rayon: "Xəzər", name: "Türkan — Zirə — Aeroport", pts: [[50.2100, 40.3650], [50.1300, 40.4000], [50.0500, 40.4400]] },
  { id: "qaracuxur", rayon: "Suraxanı", name: "Qaraçuxur — Əhmədli", pts: [[49.9900, 40.4000], [49.9700, 40.3900], [49.9500, 40.3850]] },
  { id: "hovsan", rayon: "Suraxanı", name: "Hövsan — Zığ", pts: [[50.0700, 40.3700], [50.0100, 40.3650], [49.9600, 40.3700]] },
  { id: "suraxani", rayon: "Suraxanı", name: "Suraxanı — Bülbülə — Əmircan", pts: [[50.0100, 40.4300], [49.9800, 40.4100], [49.9500, 40.4050]] },
  { id: "neftciler", rayon: "Nizami", name: "Keşlə — Neftçilər metrosu — Qara Qarayev", pts: [[49.8900, 40.4000], [49.9100, 40.4000], [49.9430, 40.4105]] },
];
const DAILY_CAP = 3000;
const PARALLEL = 5;          // eyni anda sorğu (Mapbox həddi dəqiqədə 300)
// Səkkiz əsas yol (sahib 2026-11-14: «pik saat bülletenləri səkkiz əsas yol üzrə»): adlar Mapbox-un küçə adlarıdır, marşrutlar
// bunların hamısından keçir (2026-11-14 yoxlaması). Bülletendə hər biri, sərbəst olsa da, yazılır.
const WATCH = ["Moskva prospekti", "Heydər Əliyev prospekti", "Ziya Bünyadov prospekti", "Tbilisi prospekti", "Babək prospekti",
  "Neftçilər prospekti", "Binəqədi şosesi", "Koroğlu Rəhimov küçəsi"];
const KEEP_MS = 12 * 3600e3;
const MIN_M = 600;            // bundan qısa küçə hissəsi xəbər vermir (kəsişmə, döngə)
const INCIDENT = { accident: "Qəza", road_closure: "Yol bağlıdır", construction: "Təmir işləri", disabled_vehicle: "Nasaz maşın", lane_restriction: "Zolaq bağlıdır", road_hazard: "Yolda təhlükə", planned_event: "Tədbir səbəbilə məhdudiyyət" };

const meters = ([x1, y1], [x2, y2]) => { // iki nöqtə arası düz məsafə (m)
  const r = Math.PI / 180, a = Math.sin((y2 - y1) * r / 2) ** 2 + Math.cos(y1 * r) * Math.cos(y2 * r) * Math.sin((x2 - x1) * r / 2) ** 2;
  return 12742e3 * Math.asin(Math.sqrt(a));
};
// Sahib 2026-11-17 («tıxac xəbərlərimiz niyə Googla getmir»): GitHub cron-u «*/6»-nı saatda bir işlədirdi, pik saat bülleteninə
// 6 ölçü əvəzinə 2 çatırdı. İndi ölçünü xəbər işi də başladır (pipeline.sh tixac_loop). İki başladan eyni vaxta düşsə Mapbox sorğusu
// ikiqat getməsin: son ölçüdən pik saatda (Bakı 07–10, 17–20) 4, qalan vaxt 20 dəqiqə keçməyibsə ölçü buraxılır.
const peakHour = t => [3, 4, 5, 13, 14, 15].includes(new Date(t).getUTCHours());
const tooSoon = (prev, now) => { const t = Date.parse(prev?.updatedAt || ""); return t > 0 && now - t >= 0 && now - t < (peakHour(now) ? 4 : 20) * 60e3; };
const bakuClock = t => new Date(t + 4 * 3600e3).toISOString().slice(11, 16);
const bakuHour = t => new Date(t + 4 * 3600e3).getUTCHours();
const km = m => (m / 1000).toFixed(1).replace(".", ",");
const bad = id => id === "tixac" || id === "sixtixac";
const RANK = { serbest: 0, leng: 1, tixac: 2, sixtixac: 3 };

async function getJson(url, token, fetchFn = fetch, signal = AbortSignal.timeout(15000)) {
  const r = await fetchFn(url + (url.includes("?") ? "&" : "?") + "access_token=" + encodeURIComponent(token), { headers: { "User-Agent": "8ulduz-tixac" }, signal });
  if (!r.ok) {
    let why = ""; try { why = (await r.text()).split(token).join("***").replace(/\s+/g, " ").slice(0, 160); } catch {}
    throw new Error("HTTP " + r.status + (why ? " " + why : ""));
  }
  return r.json();
}

function directed(route, now) { // səhər şəhərə doğru, günorta və axşam şəhərdən çıxış
  const out = bakuHour(now) >= 14;
  return { ...route, pts: out ? [...route.pts].reverse() : route.pts, dir: out ? "şəhərdən çıxış" : "şəhərə doğru" };
}

async function directions(route, token, fetchFn, depart = "", signal) {
  const coords = route.pts.map(p => p.join(",")).join(";");
  const url = `https://api.mapbox.com/directions/v5/mapbox/driving-traffic/${coords}?annotations=congestion,distance&overview=full&geometries=geojson&steps=true&language=en`;
  const d = await getJson(url + (depart ? "&depart_at=" + encodeURIComponent(depart) : ""), token, fetchFn, signal);
  if (d.code !== "Ok" || !d.routes?.length) throw new Error("marşrut yoxdur: " + (d.code || "?"));
  const r = d.routes[0];
  // İlkin yoxlama bu marşrutun öz sorğusundadır. Bir pozulmuş cavab
  // ümumi küçə və rayon hesabını yarıda saxlamasın.
  if (!positive(r?.duration) || !positive(r.distance) || !Array.isArray(r.legs) || !r.legs.length) throw new Error("marşrut ölçüsü natamamdır");
  for (const leg of r.legs) {
    const a = leg?.annotation;
    if (!Array.isArray(leg?.steps) || leg.steps.some(s => !s || typeof (s.name || s.ref || "") !== "string")
      || !Array.isArray(a?.distance) || !Array.isArray(a.congestion) || a.distance.length !== a.congestion.length
      || a.distance.some(m => !Number.isFinite(m) || m < 0)
      || leg.incidents != null && (!Array.isArray(leg.incidents) || leg.incidents.some(i => !i)))
      throw new Error("marşrut hissəsi natamamdır");
  }
  // Nöqtə dənizə və ya yolsuz yerə düşəndə Mapbox çox uzaq yol tapır (2026-11-14 sınağı: Bayıl → bərə → İran, 1 830 km).
  // Düz xətdən 3 dəfədən çox uzun marşrut ölçülmür.
  const line = route.pts.slice(1).reduce((a, p, i) => a + meters(route.pts[i], p), 0);
  if (r.distance > line * 3 + 5000) throw new Error(`marşrut yolunu azıb: ${km(r.distance)} km`);
  // Hər iki sorğuda eyni üç nöqtənin həqiqətən eyni yola düşdüyünü yoxla.
  // Bir nöqtənin yeri məlum deyilsə, cari yol vaxtı qalır.
  const stops = d.waypoints?.map(w => w?.location);
  if (stops?.length === route.pts.length && stops.every(validPoint)) r.stops = stops;
  return r;
}

// Mapbox driving-traffic saniyə verir. Ayrı yuvarlaqlaşdırılmış dəqiqələrin
// fərqi 1 dəqiqə yanıla bilər. Müqayisə vaxtı yoxdursa gecikmə də məlum deyil.
const positive = s => Number.isFinite(s) && s > 0;
const validPoint = p => Array.isArray(p) && p.length === 2 && p.every(Number.isFinite) && Math.abs(p[0]) <= 180 && Math.abs(p[1]) <= 90;
const extraMinutes = (s, typ) => positive(s) && positive(typ) ? Math.max(0, Math.round((s - typ) / 60)) : null;
function travelTime(r, id, log) {
  const typical = positive(r.duration_typical) ? r.duration_typical :
    r.legs.length && r.legs.every(l => positive(l.duration_typical)) ? r.legs.reduce((v, l) => v + l.duration_typical, 0) : null;
  const extra = extraMinutes(r.duration, typical);
  // Təkrar sorğu olmadan yoxlamaq üçün yalnız sabit marşrut kodu və saniyələr.
  log?.(`  marşrut id=${id} duration_s=${r.duration} typical_s=${typical} delay_min=${extra}`);
  return { min: Math.round(r.duration / 60), typ: typical ? Math.round(typical / 60) : null, extra, normalSec: typical };
}

const samePoint = (a,b) => a[0]===b[0] && a[1]===b[1];
// Düz hissəyə sonradan salınan aralıq koordinatları çıxar. Altı onluq
// işarəli koordinatlarda yuvarlaqlaşdırma payı 0,2 metrdən azdır.
// Hər nöqtəni bütöv parçaya görə yoxla ki, əyridə xəta yığılmasın.
function straightSections(line) {
  if (line.length < 3) return line;
  const keep = new Set([0,line.length-1]), pending = [[0,line.length-1]];
  while (pending.length) {
    const [a,b] = pending.pop(), [x,y] = line[a];
    const scale = Math.cos(y*Math.PI/180), dx = (line[b][0]-x)*scale, dy = line[b][1]-y;
    const square = dx*dx+dy*dy;
    let max = (0.18/111320)**2, split = -1, previous = 0;
    for (let i=a+1; i<b; i++) {
      const px = (line[i][0]-x)*scale, py = line[i][1]-y;
      const t = square ? Math.max(0,Math.min(1,(px*dx+py*dy)/square)) : 0;
      if (t<previous) { split=i; break; } // geri dönüşü düz xəttə çevirmə
      previous=t;
      const d = (px-t*dx)**2+(py-t*dy)**2;
      if (d>max) { max=d; split=i; }
    }
    if (split>=0) {
      keep.add(split);
      pending.push([a,split],[split,b]);
    }
  }
  return line.filter((_,i)=>keep.has(i));
}
// Eyni istiqamətli yol manevrlərə fərqli bölünə bilər. Qonşu addımların
// ortaq nöqtəsini bir dəfə saxla. Ayrı parçaları bir-birinə bağlama.
function streetShape(name, parts) {
  const lines = [];
  for (const pts of parts) {
    let line = lines.at(-1);
    if (!line || !samePoint(line.at(-1),pts[0])) {
      line = [pts[0]];
      lines.push(line);
    }
    for (let i=1; i<pts.length; i++)
      if (!samePoint(line.at(-1),pts[i])) line.push(pts[i]);
  }
  if (lines.some(line=>line.length<2)) return null;
  return fingerprint([name,lines.map(straightSections)]);
}

// Marşrutun hissələrini küçə adlarına görə toplayır: məsafə, ağır/çox ağır tıxac məsafəsi, vaxt və adi vaxt.
function streets(route) {
  const by = new Map(), segments = new Map();
  for (const leg of route.legs || []) {
    const cong = leg.annotation?.congestion || [], dist = leg.annotation?.distance || [];
    let i = 0;
    for (const s of leg.steps || []) {
      const n = Math.max(0, (s.geometry?.coordinates?.length || 1) - 1), name = (s.name || s.ref || "").trim();
      // Çatma göstərişi xəritədə [son, son] kimi də verilir. Onun 0 saniyəsi
      // keçilən küçənin vaxtını silməsin. Hərəkət və dayanma vaxtını saxla.
      const pts = s.geometry?.coordinates;
      if (s.maneuver?.type==="arrive" && s.distance===0 && (s.duration===0 || s.duration==null)
          && Array.isArray(pts) && pts.every(p=>validPoint(p) && samePoint(p,pts[0]))) continue;
      const row = name && (by.get(name) || by.set(name, { name, m: 0, heavy: 0, severe: 0, moderate: 0, known: 0, dur: 0, typ: 0 }).get(name));
      for (let k = 0; k < n && i < cong.length; k++, i++) {
        if (!row) continue;
        const m = dist[i] || 0, c = cong[i];
        row.m += m;
        if (["low","moderate","heavy","severe"].includes(c)) row.known += m;
        if (c === "heavy") row.heavy += m; else if (c === "severe") row.severe += m; else if (c === "moderate") row.moderate += m;
      }
      // Sıfır uzunluqlu çatma addımının vaxtı olmaya bilər. Yolun hər
      // hissəsi üçün isə hər iki vaxt lazımdır ki, cəm müqayisə olunsun.
      if (row && n) {
        row.dur = row.dur !== null && positive(s.duration) ? row.dur + s.duration : null;
        row.typ = row.typ !== null && positive(s.duration_typical) ? row.typ + s.duration_typical : null;
        if (!segments.has(name)) segments.set(name, []);
        segments.get(name).push(s.geometry.coordinates);
      }
    }
  }
  for (const row of by.values()) {
    const parts = segments.get(row.name);
    if (parts?.length && parts.every(a => Array.isArray(a) && a.every(validPoint))) {
      row.shape = streetShape(row.name,parts);
      // Cari günün əvvəlki formatlı proqnozunu yenidən soruşmadan oxu.
      if (row.shape) row.stepShape = fingerprint([row.name,parts]);
    }
  }
  return [...by.values()];
}

function levelOf(st) {
  if (st.m < MIN_M || st.known < st.m * 0.5) return null; // qısa və ya məlumatı azdır
  // Pay və uzunluq birlikdə: 16 km-lik yolda 3 km ağır tıxac payla 18%-dir, amma sürücü üçün tıxacdır (2026-11-14, Moskva prospekti).
  const jam = st.heavy + st.severe, heavy = jam / st.m, severe = st.severe / st.m, slow = (jam + st.moderate) / st.m;
  if (severe >= 0.3 || heavy >= 0.5 || st.severe >= 1000 || jam >= 4000) return { id: "sixtixac", text: "sıx tıxac" };
  if (heavy >= 0.25 && jam >= 400 || jam >= 1500) return { id: "tixac", text: "tıxac" };
  if (slow >= 0.4 || jam + st.moderate >= 2500) return { id: "leng", text: "hərəkət ləngdir" };
  return { id: "serbest", text: "hərəkət sərbəstdir" };
}

// Marşrutun bütün hissələri üzrə: ağır+çox ağır, orta və tıxac dərəcəsi məlum olan məsafə (rayon balı üçün).
function loadOf(route, seen) {
  // overview=full olduqda annotation-dakı hər məsafə iki yanaşı nöqtə
  // arasındadır. Eyni rayonda üst-üstə düşən yolları bir dəfə sayırıq.
  // Əks istiqamət ayrı hərəkət zolağıdır.
  const points = route.geometry?.coordinates;
  const count = (route.legs || []).reduce((n,l) => n + (l.annotation?.distance?.length || 0), 0);
  const unique = seen && points?.length === count + 1;
  let offset = 0;
  const o = { jam: 0, mod: 0, known: 0 };
  for (const leg of route.legs || []) {
    const cong = leg.annotation?.congestion || [], dist = leg.annotation?.distance || [];
    cong.forEach((c, i) => {
      const m = dist[i] || 0;
      if (!m || !["low","moderate","heavy","severe"].includes(c)) return;
      if (unique) {
        const key = points[offset+i] + ">" + points[offset+i+1];
        if (seen.has(key)) return;
        seen.add(key);
      }
      o.known += m;
      if (c === "heavy" || c === "severe") o.jam += m; else if (c === "moderate") o.mod += m;
    });
    offset += dist.length;
  }
  return o;
}

// Rayon balı 0–10: rayonun marşrutlarında ağır tıxaclı yolun payı (orta tıxac yarım sayılır); 40% və çoxu = 10.
// Sıra: ən tıxaclı rayon əvvəl. Məlumatı 2 km-dən az olan rayon yazılmır.
function rayonLoads(routes) {
  const by = new Map();
  for (const r of routes) {
    if (!r.rayon) continue;
    const z = by.get(r.rayon) || by.set(r.rayon, { jam: 0, mod: 0, known: 0 }).get(r.rayon);
    z.jam += r.jam || 0; z.mod += r.mod || 0; z.known += r.known || 0;
  }
  return [...by].filter(([, z]) => z.known >= 2000);
}
function rayonScores(routes, loads = rayonLoads(routes)) {
  return loads.map(([name, z]) => [name, Math.min(10, Math.round((z.jam + z.mod / 2) / z.known * 25)), km(z.jam)])
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "az"));
}

async function pool(items, n, fn) {
  const out = new Array(items.length);
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => {
    while (next < items.length) { const i = next++; out[i] = await fn(items[i], i); }
  }));
  return out;
}

// duration_typical pik saatın adət edilmiş sıxlığını da ehtiva edir.
// Eyni həftə gününün 03:30 Bakı vaxtı üçün ayrıca gediş proqnozu alırıq.
// Başlanğıc, aralıq nöqtəsi və son eynidir. Seçilən yol dəyişə bilər.
// Bir küçə üçün yalnız eyni istiqamət və tam eyni hissələr müqayisə olunur.
const fingerprint = a => createHash("sha256").update(JSON.stringify(a)).digest("hex").slice(0,24);
const QUIET_CAP = 84;
const quietTime = day => new Date(Date.parse(day+"T03:30:00+04:00")+7*86400e3).toISOString().replace(".000Z","Z");
const wayOf = (route, now) => {
  const names = route.name.split(" — ");
  if (names.length===1) return route.name+(route.pts.at(-1)[1]>route.pts[0][1] ? " → şimal" : " → cənub");
  return (bakuHour(now) >= 14 ? names.reverse() : names).join(" → ");
};
function quietRecord(r) {
  if (!r.stops) return null;
  const parts = {};
  for (const st of streets(r)) {
    if (st.shape && positive(st.dur) && st.m >= MIN_M)
      parts[st.shape] = [st.dur,Math.round(st.m)];
  }
  return { stops:r.stops, sec:r.duration, parts };
}
function matched(r, ref) {
  return positive(ref?.sec) && r.stops?.length && Array.isArray(ref.stops) &&
    r.stops.length===ref.stops.length && ref.stops.every((p,i)=>validPoint(p) && meters(p,r.stops[i])<=30);
}
function durations(route, now, travel, normal, distance, night) {
  const travelSec=positive(travel) ? travel : null, quietSec=positive(night) ? night : null;
  return { travelSec, normalSec:positive(normal) ? normal : null, quietSec,
    delayMin:extraMinutes(travelSec,quietSec), routeId:route.id, partM:Math.round(distance), way:wayOf(route,now) };
}
// Köməkçi proqnoz gündə bir dəfə hər istiqamət üçün tarix.json-da qalır.
// Sorğu başlamazdan əvvəl hər cəhd sayılır. Şəbəkə xətası cari ölçünü
// dayandırmır. Hər istiqamətdə bir uğursuz nöqtəyə ən çox bir təkrar.
async function prepareQuiet({ got, day, now, token, fetchFn, cache, prev, used, log }) {
  const dir = bakuHour(now)<14 ? "in" : "out", depart = quietTime(day);
  const previous = prev.day===day && Number.isSafeInteger(prev.quietUsed) && prev.quietUsed>=0 ? prev.quietUsed : 0;
  if (cache.depart!==depart || cache.dir!==dir || !cache.records || typeof cache.records!=="object" || Array.isArray(cache.records))
    Object.assign(cache,{depart,dir,records:{}});
  const remaining = Math.min(DAILY_CAP-used-ROUTES.length,QUIET_CAP-previous);
  const due = [];
  for (const g of got) {
    if (!g.r?.stops) continue;
    const key = fingerprint(g.route.pts), ref = cache.records[g.route.id];
    if (ref?.key===key && positive(ref.sec)) {
      if (matched(g.r,ref)) g.ref=ref;
      continue;
    }
    const tries = ref?.key===key ? ref.tries||0 : 0;
    if (!tries || (tries===1 && now-ref.at>=20*60e3)) due.push({g,key,tries});
  }
  // Əvvəl hər marşruta bir cəhd. Ehtiyat sorğuları hələ ölçülməmiş
  // əks istiqamətin və ya əsas ölçünün hesabına artırma.
  due.sort((a,b)=>a.tries-b.tries);
  const end = Date.now()+12000;
  let sent = 0, retries = 0;
  await pool(due,PARALLEL,async ({g,key,tries})=>{
    const left=end-Date.now();
    if (sent>=remaining || left<300 || (tries && retries>=7)) return;
    sent++;
    if (tries) retries++;
    const entry=cache.records[g.route.id]={key,tries:tries+1,at:now};
    try {
      const ref=quietRecord(await directions(g.route,token,fetchFn,depart,AbortSignal.timeout(Math.min(4500,left))));
      if (matched(g.r,ref)) g.ref=Object.assign(entry,ref);
    } catch { /* Cari vaxt saxlanır. URL və açar jurnala çıxmır. */ }
  });
  log(`  sakit saat 03:30 istiqamət=${dir} sorğu=${sent} uyğun=${got.filter(g=>g.ref).length} günlük=${previous+sent}`);
  return {sent, total:previous+sent};
}
function streetRow(st, dir, now) {
  const lvl = levelOf(st);
  if (!lvl) return null;
  return { id: `${st.name}|${dir}`, name: st.name, dir, level: lvl.id, text: lvl.text, km: km(st.m), jamKm: km(st.heavy + st.severe), jamM: Math.round(st.heavy + st.severe), knownM: Math.round(st.known), extra: extraMinutes(st.dur, st.typ), at: now };
}

function eventFor(row, was) {
  if (!row || row.level === was) return null;
  const where = `${row.name} (${row.routeId && row.way ? row.way : row.dir})`;
  const extra = row.travelSec===undefined
    ? (row.extra>=2 ? `, yol adi haldan təxminən ${row.extra} dəq çox çəkir` : "")
    : (row.delayMin>0 ? `, ölçülən hissədə gediş 03:30 proqnozundan təxminən ${row.delayMin} dəq çox çəkir` : "");
  const length = Number.isFinite(row.jamM) ? (row.jamM < 1000 ? row.jamM + " m" : String(row.jamM / 1000).replace(".", ",") + " km") : row.jamKm + " km";
  if (bad(row.level) && (!bad(was) || row.level === "sixtixac" && was === "tixac"))
    return `${where}: ${row.text}, ${length} hissədə hərəkət çətindir${extra}.`;
  if (bad(was) && !bad(row.level)) return `${where}: tıxac azalıb, ${row.level === "serbest" ? "hərəkət sərbəstdir" : "hərəkət hələ ləngdir"}.`;
  return null;
}

function incidentEvents(route, seen, now) {
  const out = [];
  for (const leg of route.legs || []) for (const inc of leg.incidents || []) {
    const kind = INCIDENT[inc.type];
    if (!kind || !inc.id || seen.has(inc.id)) continue;
    seen.add(inc.id);
    const street = (inc.affected_road_names || [])[0] || "", impact = inc.impact === "critical" || inc.impact === "major" ? " Təsiri böyükdür." : "";
    out.push({ t: now, kind: "hadise", id: inc.id, text: `${kind}${street ? `: ${street}` : ""}.${impact}` });
  }
  return out;
}

async function run({ token, prev = {}, now = Date.now(), fetchFn = fetch, log = console.log, quietCache }) {
  const day = new Date(now + 4 * 3600e3).toISOString().slice(0, 10);
  let used = prev.day === day ? prev.used || 0 : 0;
  // Dövrə bütöv gedir ya heç getmir: yarımçıq ölçü rayon balını və «açıldı» xəbərlərini korlayardı.
  if (used + ROUTES.length > DAILY_CAP) { log(`  ! gündəlik hədd: bu gün ${used} sorğu, dövrə buraxıldı`); return { capped: true, day, used }; }
  const old = new Map((prev.streets || []).map(r => [r.id, r])), seen = new Set(prev.incIds || []);
  const rows = [], events = [], routes = [], errors = [], regionRows = [], edges = new Map(), timings = new Map();
  used += ROUTES.length;
  const got = await pool(ROUTES, PARALLEL, async base => {
    const route = directed(base, now);
    try { return { route, r: await directions(route, token, fetchFn) }; } catch (e) { return { route, err: e.message }; }
  });
  const quiet = quietCache ? await prepareQuiet({got,day,now,token,fetchFn,cache:quietCache,prev,used,log}) : {sent:0,total:0};
  used += quiet.sent;
  for (const { route, r, err, ref } of got) { // marşrut sırası ilə: nəticə paralel gəlsə də eyni çıxır
    if (err) { errors.push(route.id + ": " + err); continue; }
    if (!edges.has(route.rayon)) edges.set(route.rayon, new Set());
    regionRows.push({ rayon: route.rayon, ...loadOf(r, edges.get(route.rayon)) });
    const load = loadOf(r);
    const normal = travelTime(r, route.id, log);
    const times = durations(route,now,r.duration,normal.normalSec,r.distance,ref?.sec);
    log(`  yol id=${route.id} cari_s=${times.travelSec} sakit_s=${times.quietSec} ferq_deq=${times.delayMin}`);
    routes.push({ id: route.id, name: route.name, rayon: route.rayon, dir: route.dir, ...normal, ...times, km: km(r.distance), knownM: Math.round(load.known), jamM: load.known > 0 ? Math.round(load.jam) : null });
    for (const st of streets(r)) { // eyni küçə iki marşrutda: pis vəziyyət qalır
      const row = streetRow(st, route.dir, now), i = row ? rows.findIndex(x => x.id === row.id) : -1;
      if (!row || i >= 0 && worstFirst(rows[i], row) <= 0) continue;
      const part = st.shape && (ref?.parts?.[st.shape] ?? ref?.parts?.[st.stepShape]);
      const night = Array.isArray(part) && Math.abs(part[1]-st.m)<=2 ? part[0] : null;
      Object.assign(row,durations(route,now,st.dur,st.typ,st.m,night));
      if (i >= 0) rows.splice(i, 1);
      rows.push(row);
      timings.set(row.id, st);
    }
    events.push(...incidentEvents(r, seen, now));
  }
  for (const row of rows) {
    const text = eventFor(row, old.get(row.id)?.level);
    if (text) events.push({ t: now, kind: bad(row.level) ? "pis" : "yaxsi", road: row.id, text });
  }
  // tıxac olan küçə bu dəfə heç ölçülmədisə (marşrut dəyişdi), «açıldı» deyilmir: sadəcə siyahıdan çıxır
  // ölçülməyən marşrutun küçələri əvvəlki vəziyyətində qalır (bir xəta «tıxac açıldı» xəbəri yaratmasın)
  if (errors.length) for (const [id, r] of old) if (!rows.some(x => x.id === id) && now - r.at < 3600e3) rows.push(r);
  const all = [...events.reverse(), ...(prev.events || [])].filter(e => now - e.t < KEEP_MS).slice(0, 80);
  for (const e of events) log(`  + ${bakuClock(e.t)} ${e.text}`);
  if (errors.length) log("  ! " + errors.join("; "));
  const measured = rows.filter(r => r.at === now);
  // Eyni küçənin bir neçə namizədi ola bilər. Yalnız bu dövrədə seçilmiş
  // sətirləri ilkin saniyə cütləri ilə tutuşdur, naməlum vaxtları ayrı say.
  let missing = 0, mismatch = 0;
  for (const row of measured) {
    const st = timings.get(row.id);
    if (!positive(st?.dur) || !positive(st.typ)) {
      missing++;
      if (row.extra !== null) mismatch++;
    } else if (row.extra !== Math.max(0, Math.floor((st.dur - st.typ + 30) / 60))) mismatch++;
  }
  log(`  küçələr measured=${measured.length} missing=${missing} mismatch=${mismatch}`);
  // Rayonun yollarında tıxac və ləng hərəkət ayrı ölçülərdir. Məsafə
  // metrlə verilir. Köhnə arxiv və bülletenlər üçün rayons dəyişmir.
  const loads = rayonLoads(regionRows);
  const districts = Object.fromEntries(loads.map(([name, z]) => [name, {
    jam: Math.round(z.jam), mod: Math.round(z.mod), known: Math.round(z.known)
  }]));
  const watched = WATCH.map(name => [name, worst(measured, name)]);
  return { updatedAt: new Date(now).toISOString(), source: "Mapbox", day, used, quietUsed:quiet.total,
    routes, rayons: rayonScores(regionRows, loads), districts,
    watchMetres: Object.fromEntries(watched.map(([name, row]) => [name, row?.jamM ?? null])),
    watchKnownM: Object.fromEntries(watched.map(([name, row]) => [name, row?.knownM ?? null])),
    watchTravel: Object.fromEntries(watched.map(([name, row]) => {
      if (!row) return [name,null];
      const {dir,extra,travelSec,normalSec,quietSec,delayMin,routeId,partM,way,knownM}=row;
      return [name,{dir,extra,travelSec,normalSec,quietSec,delayMin,routeId,partM,way,knownM}];
    })),
    counted: new Set(measured.map(r => r.name)).size, jammed: new Set(measured.filter(r => bad(r.level)).map(r => r.name)).size,
    streets: rows.filter(r => r.level !== "serbest" || r.jamM > 0).sort(worstFirst),
    watch: watchOf(measured), events: all, incIds: [...seen].slice(-300), errors: errors.length };
}

// Səkkiz yolun vəziyyəti: hər yol üçün ən pis istiqamət; bu dövrədə ölçülməyibsə «?».
const worstFirst = (a,b) => RANK[b.level] - RANK[a.level] || b.jamM - a.jamM;
const worst = (rows, name) => rows.filter(r => r.name === name).sort(worstFirst)[0];
function watchOf(rows) {
  return WATCH.map(name => {
    const mine = worst(rows, name);
    return mine ? [name, mine.level, mine.jamKm] : [name, "?", "0,0"];
  });
}

async function probe(token) {
  console.log(`açar: ${token.length} simvol, ${token.startsWith("pk.") ? "«pk.» ilə başlayır" : "«pk.» ilə başlamır"}`);
  const names = new Set(), got = await pool(ROUTES, PARALLEL, async base => {
    const route = directed(base, Date.now());
    try { return { route, r: await directions(route, token) }; } catch (e) { return { route, err: e.message }; }
  });
  for (const { route, r, err } of got) {
    if (err) { console.log(`${route.id}: ${err}`); continue; }
    const list = streets(r).filter(s => s.m >= MIN_M), l = loadOf(r);
    list.forEach(s => names.add(s.name));
    const {min, typ} = travelTime(r);
    console.log(`${route.id} [${route.rayon}] ${km(r.distance)} km, ${min} dəq (adi ${typ ?? "?"}), məlum ${Math.round(l.known / r.distance * 100)}%, ağır ${km(l.jam)} km: ${list.map(s => `${s.name} ${km(s.m)}${levelOf(s) ? "" : "?"}`).join("; ")}`);
  }
  console.log(`fərqli küçə (≥ ${MIN_M} m): ${names.size}; səkkiz yoldan tapılmayan: ${WATCH.filter(w => !names.has(w)).join(", ") || "yoxdur"}`);
  console.log("rayon balı: " + rayonScores(got.filter(g => g.r).map(g => ({ rayon: g.route.rayon, ...loadOf(g.r) }))).map(z => z.join(" ")).join(" | "));
}

// Günün tarixçəsi (tarix.json): hər ölçünün qısa nüsxəsi, 30 saat. oz_tixac.py səhər/axşam pik saatı xəbərini bundan yazır
// (marşrutun ən uzun vaxtı, tıxacın neçə dəqiqə sürdüyü, dünənlə müqayisə). Sayt bu faylı oxumur.
const HIST_MS = 30 * 3600e3;
function snapshot(d, now) {
  return { t: now, r: d.routes.filter(r => positive(r.typ)).map(r => [r.id, r.min, r.typ]), z: d.rayons || [], n: [d.counted || 0, d.jammed || 0], s: d.streets.filter(s => s.at == null || s.at === now).map(s => [s.name, s.dir, s.level, s.jamKm]), w: d.watch || [],
    dir: bakuHour(now)<14 ? "in" : "out",
    times: Object.fromEntries(d.routes.filter(r=>positive(r.travelSec)).map(r=>[r.id,[r.travelSec,r.normalSec,r.quietSec]])),
    i: d.events.filter(e => e.t === now && e.kind === "hadise").map(e => e.text) };
}
function history(prev, d, now) {
  return [...(Array.isArray(prev) ? prev : []).filter(x => x && now - x.t < HIST_MS), ...(d.routes.length ? [snapshot(d, now)] : [])];
}

// Həftəlik yığım (hafta.json): hər gün üçün ölçü sayı (n), hər küçənin neçə ölçüdə (s) və təxminən neçə dəqiqə (m) tıxaclı
// olduğu (iki istiqamət bir dəfə), ən uzun tıxacı km ilə (k) və hər rayonun bal cəmi (z). Bir ölçü pik saatda (07–10, 17–20)
// 6, qalan vaxt 30 dəqiqəni təmsil edir (cron belədir). oz_tixac.py şənbə günü «Həftənin ən tıxaclı küçələri» xəbərini bundan
// yazır; 8 gün saxlanır.
const WEEK_DAYS = 8;
const stepMin = t => { const h = bakuHour(t); return h >= 7 && h < 10 || h >= 17 && h < 20 ? 6 : 30; };
function week(prev, d, now = Date.parse(d.updatedAt)) {
  const days = { ...(prev && typeof prev.days === "object" ? prev.days : {}) };
  const today = days[d.day] = { n: 0, s: {}, m: {}, k: {}, z: {}, ...(days[d.day] || {}) };
  for (const x of ["m", "k"]) today[x] = today[x] || {};
  today.n++;
  const step = stepMin(now), seen = new Set();
  for (const st of d.streets) {
    if (!bad(st.level) || st.at != null && st.at !== now) continue;
    const kmv = parseFloat(String(st.jamKm).replace(",", ".")) || 0;
    today.k[st.name] = Math.max(today.k[st.name] || 0, kmv);
    if (seen.has(st.name)) continue;
    seen.add(st.name);
    today.s[st.name] = (today.s[st.name] || 0) + 1;
    today.m[st.name] = (today.m[st.name] || 0) + step;
  }
  for (const [name, score] of d.rayons || []) today.z[name] = (today.z[name] || 0) + score;
  const keep = Object.keys(days).sort().slice(-WEEK_DAYS);
  return { updatedAt: d.updatedAt, days: Object.fromEntries(keep.map(k => [k, days[k]])) };
}

module.exports = { week, rayonScores, loadOf, pool, WATCH, watchOf, HIST_MS, snapshot, history, ROUTES, DAILY_CAP, directed, streets, levelOf, streetRow, eventFor, incidentEvents, run, bakuClock, tooSoon, peakHour };

if (require.main === module) {
  const token = process.env.MAPBOX_TOKEN;
  if (!token) { console.error("MAPBOX_TOKEN yoxdur"); process.exit(1); }
  const [a, b, c] = process.argv.slice(2);
  if (a === "--yoxla") probe(token).catch(e => { console.error(e.message); process.exit(1); });
  else {
    let prev = {}; try { prev = JSON.parse(fs.readFileSync(b, "utf8")); } catch {}
    let archive = {}; try { archive = JSON.parse(fs.readFileSync(c, 'utf8')) || {}; } catch {}
    const prevHist=archive.snaps, quietCache=archive.quiet && typeof archive.quiet==="object" && !Array.isArray(archive.quiet) ? archive.quiet : {};
    let prevWeek = {}; try { prevWeek = JSON.parse(fs.readFileSync(process.argv[5], "utf8")); } catch {}
    const now = Date.now();
    if (tooSoon(prev, now)) { console.log(`son ölçü təzədir (${prev.updatedAt}), buraxıldı`); process.exit(0); }
    run({ token, prev, now, quietCache }).then(d => {
      if (d.capped) return; // gündəlik hədd: heç nə yazılmır, iş uğurla bitir
      if (!d.routes.length) { console.error("heç bir marşrut ölçülmədi"); process.exit(1); }
      fs.mkdirSync(a, { recursive: true });
      fs.writeFileSync(path.join(a, "tixac.json"), JSON.stringify(d));
      fs.writeFileSync(path.join(a, "tarix.json"), JSON.stringify({ updatedAt: d.updatedAt, snaps: history(prevHist, d, now), quiet:quietCache }));
      fs.writeFileSync(path.join(a, "hafta.json"), JSON.stringify(week(prevWeek, d)));
      console.log(`tixac.json: ${d.routes.length} marşrut, ${d.streets.length} tıxaclı küçə, ${d.events.length} xəbər, bu gün ${d.used} sorğu`);
    }).catch(e => { console.error(e.message); process.exit(1); });
  }
}
