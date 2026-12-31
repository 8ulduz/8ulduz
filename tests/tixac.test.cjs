// Avtomatik tıxac ölçüsü (.github/scripts/tixac.cjs, sahib 2026-11-14: «Bəli, Mapbox»).
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("node:fs"), path = require("node:path");
const T = require("../.github/scripts/tixac.cjs");
const root = path.join(__dirname, "..");

// Mapbox cavabı: hər addımın həndəsəsi n nöqtədir → n-1 hissə; ayaqdakı congestion/distance massivləri hissələrə uyğundur.
const step = (name, n, extra = {}) => ({ name, geometry: { coordinates: Array.from({ length: n }, (_, i) => [49.8 + i / 1000, 40.4]) }, duration: 60, duration_typical: 60, ...extra });
function route(parts, incidents = []) {
  const steps = [], cong = [], dist = [];
  for (const [name, list, extra] of parts) { steps.push(step(name, list.length + 1, extra)); for (const c of list) { cong.push(c); dist.push(300); } }
  return { code: "Ok", routes: [{ distance: dist.reduce((a, b) => a + b, 0), duration: 900, duration_typical: 600, legs: [{ steps, incidents, annotation: { congestion: cong, distance: dist } }] }] };
}
function withDistances(sample, distances, coordinates) {
  const r = sample.routes[0];
  r.legs[0].annotation.distance = distances;
  r.distance = distances.reduce((sum, m) => sum + m, 0);
  if (coordinates) r.geometry = {type: "LineString", coordinates};
  return sample;
}
const pathOf = r => r.pts.map(p => p.join(",")).join(";");
function morningRun(samples, fallback, log = () => {}) {
  const now = Date.parse("2026-11-16T05:00:00Z"); // Bakı 09:00
  const paths = new Map(T.ROUTES.map(r => [pathOf(T.directed(r, now)), r.id]));
  const fetchFn = async u => {
    const id = paths.get(new URL(u).pathname.split("/").pop());
    return {ok: true, json: async () => samples[id] || fallback};
  };
  return T.run({ token: "pk.x", prev: {}, now, fetchFn, log });
}

test("tixac: segments are summed per street and graded by the share of heavy and severe traffic", () => {
  const r = route([["Heydər Əliyev prospekti", ["heavy", "heavy", "severe", "low"]], ["Babək prospekti", ["low", "low", "moderate", "low"]], ["Dalan", ["severe"]]]).routes[0];
  const s = T.streets(r), by = Object.fromEntries(s.map(x => [x.name, x]));
  assert.equal(by["Heydər Əliyev prospekti"].m, 1200); assert.equal(by["Heydər Əliyev prospekti"].heavy + by["Heydər Əliyev prospekti"].severe, 900);
  assert.equal(T.levelOf(by["Heydər Əliyev prospekti"]).id, "sixtixac");
  assert.equal(T.levelOf(by["Babək prospekti"]).id, "serbest");
  assert.equal(T.levelOf(by["Dalan"]), null, "600 m-dən qısa küçə xəbər vermir");
  assert.equal(T.levelOf({ m: 2000, known: 400, heavy: 2000, severe: 0, moderate: 0 }), null, "məlumatı az olan küçə xəbər vermir");
});

test("tixac: exact heavy and severe metres survive the street, route, district and eight-road summaries", async () => {
  const [a, b, clear, unknown] = T.WATCH;
  const sample = withDistances(route([[a, ["heavy", "severe"]], [b, ["heavy", "moderate"]], [clear, ["low"]], [unknown, ["unknown"]]]),
    [617, 617, 912, 530, 895, 700]);
  const unmeasured = route([[unknown, ["unknown", "unknown"]]]);
  const d = await morningRun({simal: unmeasured}, sample);
  assert.deepEqual(Object.fromEntries(d.streets.map(s => [s.name, s.jamM])), { [a]: 1234, [b]: 912 });
  assert.ok(d.events.some(e => e.text.includes("1,234 km")) && d.events.some(e => e.text.includes("912 m")), "dəyişikliklərdə də eyni ölçülər verilir");
  assert.deepEqual(Object.keys(d.watchMetres).sort(), [...T.WATCH].sort());
  assert.deepEqual(T.WATCH.map(name => d.watchMetres[name]), [1234, 912, 0, null, null, null, null, null],
    "sərbəst yol 0, məlumatı olmayan yol null");
  assert.equal(d.routes.find(r => r.id === "simal").jamM, null);
  assert.equal(d.routes.find(r => r.id === "simal").knownM, 0);
  assert.equal(d.routes.find(r => r.id === "qerb").knownM, 3571);
  assert.equal(d.watchKnownM[b], 1442);
  assert.equal(d.watchKnownM[unknown], null);
  assert.equal(d.streets.find(s => s.name === b).knownM, 1442);
  const center = d.routes.filter(r => r.rayon === "Nəsimi");
  assert.ok(center.length > 1 && center.every(r => r.jamM === 2146 && r.min === 15 && r.typ === 10));
  assert.deepEqual(d.districts["Nəsimi"], {jam: center.length * 2146, mod: center.length * 530, known: center.length * 3571},
    "rayon məsafələri yuvarlaq kilometrlərdən deyil, ölçülmüş metrlərdən yığılır");
});

test("tixac: route, street and watched-road delays use seconds before rounding and only matched observations", async () => {
  const [street, partial] = T.WATCH;
  const sample = route([[street, ["heavy"], {duration: 90.1, duration_typical: 60.2}],
    [street, ["heavy"], {duration: 90.1, duration_typical: 60.2}],
    [partial, ["severe"], {duration: 325, duration_typical: 60}],
    [partial, ["heavy"], {duration_typical: undefined}]]);
  Object.assign(sample.routes[0], {duration: 631, duration_typical: 629});
  const different = (duration, duration_typical) => {
    const v = route([["Dalan", ["unknown"]]]);
    Object.assign(v.routes[0], {duration, duration_typical});
    return v;
  };
  const legs = different(740);
  legs.routes[0].legs[0].duration_typical = 620;
  const logs = [];
  const d = await morningRun({simal: different(629, 571), qerb: different(740), merkez: legs,
    fuzuli: different(590, 630), aeroport: different(null, 620)}, sample, line => logs.push(line));
  assert.match(logs.join("\n"), /id=simal duration_s=629 typical_s=571 delay_min=1/);
  assert.match(logs.join("\n"), /id=qerb duration_s=740 typical_s=null delay_min=null/);
  assert.match(logs.join("\n"), /küçələr measured=2 missing=1 mismatch=0/);
  const byId = Object.fromEntries(d.routes.map(r => [r.id, r]));
  assert.equal(byId.simal.min, byId.simal.typ);
  assert.equal(byId.simal.extra, 1, "58 saniyə gizlənmir");
  assert.equal(byId.azadliq.extra, 0, "2 saniyə bir dəqiqə sayılmır");
  assert.equal(byId.fuzuli.extra, 0, "adi vaxtdan tez çatmaq mənfi gecikmə deyil");
  assert.equal(byId.merkez.extra, 2, "marşrut üzrə adi vaxt çatmırsa bütün hissələrin adi vaxtından hesablamaq olar");
  assert.equal(byId.qerb.typ, null);
  assert.equal(byId.qerb.extra, null, "adi vaxtı cari vaxtla doldurma");
  assert.equal(byId.aeroport, undefined);
  assert.equal(d.errors, 1, "bir marşrutun ölçüsü səhv olanda digər nəticələr saxlanır");
  assert.equal(d.streets.find(s => s.name === street).extra, 1);
  const watched=d.watchTravel[street];
  assert.equal(watched.dir, "şəhərə doğru");
  assert.equal(watched.extra, 1);
  assert.equal(watched.travelSec,180.2);
  assert.equal(watched.normalSec,120.4);
  assert.equal(watched.delayMin,null);
  assert.equal(d.watchTravel[partial].extra, null, "küçənin tək addımının fərqi hamısına aid edilmir");
  assert.equal(d.watchTravel[T.WATCH[2]], null);
  const now = Date.parse(d.updatedAt);
  d.streets.push({name: "Köhnə küçə", level: "sixtixac", at: now - 60e3});
  const snap = T.snapshot(d, now);
  assert.ok(!snap.r.some(([id]) => id === "qerb"), "bülletenə natamam vaxt cütü keçmir");
  assert.ok(!snap.s.some(([name]) => name === "Köhnə küçə"));
  assert.equal(T.week({}, d, now).days[d.day].s["Köhnə küçə"], undefined);
});

test("tixac: malformed legs cannot interrupt or contaminate measurements from other routes", async () => {
  const broken = route([["Yanlış", ["heavy", "heavy"]]]);
  broken.routes[0].legs.push(null);
  const shifted = route([["Natamam", ["severe", "low"]]]);
  shifted.routes[0].legs[0].annotation.distance.pop();
  const d = await morningRun({simal: broken, qerb: shifted}, route([["Sağlam", ["heavy", "heavy"]]]));
  assert.equal(d.errors, 2);
  assert.equal(d.routes.length, T.ROUTES.length - 2);
  assert.deepEqual(d.streets.map(s => s.name), ["Sağlam"]);
  assert.equal(d.used, T.ROUTES.length);
});

test("tixac: a short jam below 50 m is not rounded down to clear traffic", async () => {
  const name = T.WATCH[0];
  const sample = withDistances(route([[name, ["heavy", "low"]]]), [28, 1200]);
  const d = await morningRun({}, sample);
  assert.equal(d.streets.find(s => s.name === name).jamM, 28);
  assert.equal(d.watchMetres[name], 28);
  assert.equal(d.routes[0].jamM, 28);
});

test("tixac: overlapping directed segments count once per district, while reverse travel remains distinct", async () => {
  const [a, b, c] = [[49.84, 40.38], [49.85, 40.38], [49.86, 40.38]];
  const forward = withDistances(route([["Küçə", ["heavy", "moderate"]]]), [1234, 1000], [a, b, c]);
  const reverse = withDistances(route([["Küçə", ["moderate", "heavy"]]]), [1000, 1234], [c, b, a]);
  const d = await morningRun({merkez: forward, fuzuli: forward, azadliq: reverse, qaradag: forward},
    route([["Dalan", ["unknown"]]]));
  assert.deepEqual(d.districts["Nəsimi"], {jam: 2468, mod: 2000, known: 4468});
  assert.deepEqual(d.districts["Qaradağ"], {jam: 1234, mod: 1000, known: 2234});
  assert.equal(d.routes.filter(r => r.jamM === 1234).length, 4, "rayon filtri fərdi marşrutları dəyişmir");
});

test("tixac: identical street names select the worst level, then the longest unrounded jam", async () => {
  const name = T.WATCH[0];
  const street = (jam, free) => withDistances(route([[name, ["heavy", "low"]]]), [jam, free]);
  const d = await morningRun({simal: street(900, 700), qerb: street(912, 700), aeroport: street(1500, 2200)},
    route([["Dalan", ["unknown"]]]));
  assert.deepEqual(d.streets.map(s => [s.name, s.level, s.jamM]), [[name, "sixtixac", 912]]);
  assert.equal(d.watchMetres[name], 912);
});

test("tixac: Ağ şəhər runs east to west in the morning and a 1,828 km detour cannot distort valid routes", async () => {
  const now = Date.parse("2026-11-16T05:00:00Z"), base = T.ROUTES.find(r => r.id === "agseher");
  const morning = T.directed(base, now), afternoon = T.directed(base, now + 8 * 3600e3);
  assert.ok(morning.pts[0][0] > morning.pts.at(-1)[0], "səhər şərqdən qərbə, mərkəzə doğru");
  assert.deepEqual(afternoon.pts, [...morning.pts].reverse());
  const far = route([["Bərə yolu", ["heavy", "severe"]]]), good = route([[T.WATCH[0], ["low", "low"]]]);
  far.routes[0].distance = 1828000;
  const d = await morningRun({agseher: far}, good);
  assert.equal(d.errors, 1);
  assert.equal(d.routes.length, T.ROUTES.length - 1);
  assert.ok(d.routes.every(r => r.id !== "agseher" && r.jamM === 0));
  assert.equal(d.streets.length, 0);
});

test("tixac: news only when a street changes — jam starts, gets worse, clears; never on every cycle", () => {
  const row = (level, text) => ({ name: "Tbilisi prospekti", dir: "şəhərə doğru", level, text, jamKm: "1,8", extra: 4 });
  assert.match(T.eventFor(row("tixac", "tıxac"), undefined), /^Tbilisi prospekti \(şəhərə doğru\): tıxac, 1,8 km hissədə hərəkət çətindir, yol adi haldan təxminən 4 dəq çox çəkir\.$/);
  assert.match(T.eventFor(row("sixtixac", "sıx tıxac"), "tixac"), /sıx tıxac/);
  assert.equal(T.eventFor(row("tixac", "tıxac"), "tixac"), null, "dəyişməyibsə xəbər yoxdur");
  assert.equal(T.eventFor(row("tixac", "tıxac"), "sixtixac"), null, "sıxdan adi tıxaca düşmək ayrıca xəbər deyil");
  assert.match(T.eventFor(row("serbest", "hərəkət sərbəstdir"), "sixtixac"), /tıxac azalıb, hərəkət sərbəstdir/);
  assert.equal(T.eventFor(row("leng", "hərəkət ləngdir"), undefined), null);
});

test("tixac: a run makes one request per route (35 routes, all districts), keeps the token out of logs, respects the daily cap and keeps 12 hours of news", async () => {
  const urls = [], logs = [], token = "pk.SIRRITOKEN123";
  const jam = route([["Ziya Bünyadov prospekti", ["heavy", "heavy", "heavy", "moderate"]]], [{ id: "i1", type: "accident", affected_road_names: ["Ziya Bünyadov prospekti"], impact: "major" }]);
  const fetchFn = async url => { urls.push(url); return { ok: true, json: async () => jam }; };
  const now = Date.parse("2026-11-16T05:00:00Z"); // Bakı 09:00, şəhərə doğru
  const d = await T.run({ token, prev: { events: [{ t: now - 13 * 3600e3, text: "köhnə" }, { t: now - 3600e3, text: "təzə" }] }, now, fetchFn, log: s => logs.push(s) });
  assert.equal(urls.length, T.ROUTES.length); assert.equal(T.ROUTES.length, 35); assert.ok(urls.every(u => u.includes("/driving-traffic/") && u.includes("annotations=congestion,distance")));
  assert.ok(!logs.join("\n").includes(token), "açar jurnala düşmür");
  assert.equal(logs.filter(s => s.includes("duration_s=900 typical_s=600 delay_min=5")).length, 35);
  assert.match(logs.join("\n"), /küçələr measured=1 missing=0 mismatch=0/);
  assert.equal(d.used, 35); assert.ok(!("jam" in d.routes[0]), "ara ölçü sayları fayla düşmür"); assert.equal(d.routes[0].rayon, "Binəqədi"); assert.equal(d.routes[0].dir, "şəhərə doğru"); assert.equal(d.routes[0].typ, 10); assert.equal(d.routes[0].min, 15);
  assert.deepEqual(d.streets.map(s => s.level), ["sixtixac"], "eyni küçə 35 marşrutda: bir sətir");
  assert.equal(d.counted, 1); assert.equal(d.jammed, 1);
  assert.equal(d.rayons.length, 11, "bir marşrutlu Qaradağ (1,2 km məlumat) bal almır"); assert.ok(d.rayons.every(z => z[1] === 10));
  assert.deepEqual(Object.keys(d.districts).sort(), d.rayons.map(([name]) => name).sort(), "yalnız ən azı 2 km ölçülmüş rayonların məsafələri verilir");
  for (const [name] of d.rayons) {
    const n = T.ROUTES.filter(r => r.rayon === name).length;
    assert.deepEqual(d.districts[name], { jam: n * 900, mod: n * 300, known: n * 1200 }, name);
  }
  assert.deepEqual(Array.from(d.watch[2]), ["Ziya Bünyadov prospekti", "sixtixac", "0,9"], "səkkiz yoldan biri"); assert.equal(d.watch.length, 8); assert.equal(d.watch[0][1], "?", "ölçülməyən yol «?»");
  const h = T.history([{ t: now - 31 * 3600e3 }, { t: now - 3600e3, r: [] }], d, now);
  assert.equal(h.length, 2, "30 saatdan köhnə nüsxə düşür"); assert.deepEqual(h[1].w, d.watch); assert.deepEqual(h[1].i, ["Qəza: Ziya Bünyadov prospekti. Təsiri böyükdür."]); assert.deepEqual(h[1].r[0], ["simal", 15, 10]);
  assert.ok(d.events.some(e => e.text.startsWith("Qəza: Ziya Bünyadov")) && d.events.some(e => e.text.startsWith("Ziya Bünyadov prospekti ("+d.streets[0].way+"): sıx tıxac")) && d.events.some(e => e.text === "təzə") && !d.events.some(e => e.text === "köhnə"), "12 saatdan köhnə xəbər çıxır");
  // ikinci dövrə: dəyişiklik yoxdur → yeni xəbər yoxdur, eyni hadisə təkrarlanmır
  const again = await T.run({ token, prev: d, now: now + 300e3, fetchFn, log: () => {} });
  assert.equal(again.events.length, d.events.length); assert.equal(again.used, 70);
  // gündəlik hədd
  urls.length = 0;
  const capped = await T.run({ token, prev: { ...d, used: T.DAILY_CAP - T.ROUTES.length + 1 }, now: now + 600e3, fetchFn, log: () => {} });
  assert.equal(urls.length, 0, "dövrə həddi keçəcəksə heç bir sorğu getmir (yarımçıq ölçü yoxdur)"); assert.equal(capped.capped, true);
  const nextDay = await T.run({ token, prev: { ...d, used: T.DAILY_CAP }, now: now + 86400e3, fetchFn, log: () => {} });
  assert.equal(nextDay.used, 35, "yeni gündə say sıfırdan başlayır"); urls.length = 0;
  // axşam: şəhərdən çıxış (marşrut tərsinə)
  urls.length = 0;
  const eve = await T.run({ token, prev: {}, now: Date.parse("2026-11-16T14:00:00Z"), fetchFn, log: () => {} });
  assert.equal(eve.routes[0].dir, "şəhərdən çıxış"); assert.ok(urls[0].includes(T.ROUTES[0].pts[2].join(",") + ";"), "axşam marşrut mərkəzdən başlayır");
  // xəta: açar xətada görünmür, əvvəlki tıxac bir saat qalır (yalançı «açıldı» xəbəri yoxdur)
  const failing = async url => ({ ok: false, status: 401, text: async () => `{"message":"Not Authorized - Invalid Token","url":"${url}"}` });
  const errLogs = [];
  const err = await T.run({ token, prev: d, now: now + 900e3, fetchFn: failing, log: s => errLogs.push(s) });
  assert.ok(!errLogs.join("\n").includes(token) && errLogs.join("\n").includes("HTTP 401"));
  assert.deepEqual(err.streets.map(s => s.level), ["sixtixac"]); assert.equal(err.events.length, d.events.length);
  assert.ok(err.watch.length === 8 && err.watch.every(([, level]) => level === "?"), "köhnə ölçü səkkiz əsas yolda cari vəziyyət kimi verilmir");
  assert.deepEqual(T.WATCH.map(name => err.watchMetres[name]), Array(8).fill(null), "əvvəlki tıxacın uzunluğu saxlanmış sətirdən götürülmür");
  assert.deepEqual(Object.keys(err.districts), [], "uğursuz ölçüdə rayonların əvvəlki məsafələri təzə sayılmır");
});

test("tixac: the workflow only writes the «tixac» branch, the token is only in the measuring steps, the budget fits the free plan", () => {
  const y = fs.readFileSync(path.join(root, ".github/workflows/tixac.yml"), "utf8");
  assert.equal((y.match(/secrets\.MAPBOX_TOKEN/g) || []).length, 2);
  assert.ok(/git push -q --force "\$URL" HEAD:refs\/heads\/tixac\n/.test(y) && !/refs\/heads\/main\b(?!')/.test(y.replace("github.ref == 'refs/heads/main'", "")));
  assert.ok(y.includes("- cron: '*/6 3-5,13-15 * * *'") && y.includes("- cron: '0,30 6-12,16-17 * * *'"));
  const perDay = (3 * 10 * 2) + (7 * 2 + 2 * 2); // pik: 6 saat × 10; qalan: 9 saat × 2
  assert.equal(perDay, 78); assert.ok(perDay * T.ROUTES.length * 31 < 90000, "31 günlük ayda 90 000-dən az (pulsuz hədd 100 000)");
  assert.ok(T.DAILY_CAP >= perDay * T.ROUTES.length && T.DAILY_CAP * 31 <= 93000, "gündəlik hədd ayı 100 000-dən aşağı saxlayır");
  assert.ok(y.includes("[ -f out/tixac.json ] || {") && y.includes("git add tixac.json tarix.json hafta.json"), "hədd günü heç nə yazılmır");
});

// Təzəlik, qaçırılmış mətnlər və rayon adları render olunan səhifədə yoxlanır (tixac-geri.test.cjs).
test("tixac: the site's data source and page title remain intact after removing the map", () => {
  const mod = fs.readFileSync(path.join(root, "assets/tixac-sehife.js"), "utf8"); // Tıxac səhifəsi tənbəl modulda (2026-11-19)
  const src = fs.readFileSync(path.join(root, "assets/app.js"), "utf8") + mod;
  assert.ok(src.includes('const TIX_URL = "https://raw.githubusercontent.com/8ulduz/8ulduz/tixac/tixac.json";'));
  assert.ok(src.includes("<h1>Tıxac-İndi</h1>") && src.includes("name = \"Tıxac-İndi\""), "başlıq «Tıxac-İndi»");
  assert.doesNotMatch(mod, /<iframe\b|waze\.com|yandex\.com|tix-(?:map|tpl|ph)|loadMap\(/i, "xəritə dərhal və ya sonra yüklənmir");
  assert.ok(!src.includes("Bakıda tıxaclı küçə"), "sahib 2026-11-16: «Bakıda tıxaclı küçə: N (ölçülən M küçədən)» sətri silinib");
});

test("tixac: routes cover every district, a lost route is rejected, district scores and the weekly tally", async () => {
  assert.deepEqual([...new Set(T.ROUTES.map(r => r.rayon))].sort(), ["Abşeron", "Binəqədi", "Nərimanov", "Nəsimi", "Nizami", "Qaradağ", "Sabunçu", "Suraxanı", "Səbail", "Xətai", "Xəzər", "Yasamal"].sort());
  assert.equal(new Set(T.ROUTES.map(r => r.id)).size, 35);
  // 2026-11-14 sınağı: dənizə düşən nöqtə bərə ilə İrana gedən 1 830 km-lik marşrut verdi
  const far = route([["Bakı - Türkmənbaşı Bərəsi", ["unknown"]]]); far.routes[0].distance = 1829700;
  const d = await T.run({ token: "pk.x", prev: {}, now: Date.parse("2026-11-16T05:00:00Z"), fetchFn: async () => ({ ok: true, json: async () => far }), log: () => {} });
  assert.equal(d.routes.length, 0); assert.equal(d.errors, 35);
  assert.deepEqual(T.rayonScores([{ rayon: "Nəsimi", jam: 1000, mod: 0, known: 2500 }, { rayon: "Yasamal", jam: 0, mod: 1000, known: 5000 }, { rayon: "Qaradağ", jam: 1000, mod: 0, known: 1500 }]),
    [["Nəsimi", 10, "1,0"], ["Yasamal", 3, "0,0"]], "40% ağır = 10; orta yarım sayılır; 2 km-dən az məlumat bal almır");
  const snap = { day: "2026-11-16", updatedAt: "2026-11-16T04:00:00Z", rayons: [["Nəsimi", 6, "1,0"]],
    streets: [{ name: "Təbriz küçəsi", level: "tixac", jamKm: "1,2" }, { name: "Təbriz küçəsi", level: "sixtixac", jamKm: "2,5" }, { name: "Füzuli küçəsi", level: "leng", jamKm: "0,0" }] };
  let w = T.week({ days: { "2026-11-16": { n: 1, s: {}, z: {} } } }, snap); // köhnə formatlı gün (m, k yoxdur)
  w = T.week(w, { ...snap, updatedAt: "2026-11-16T08:00:00Z" });
  assert.deepEqual(w.days["2026-11-16"], { n: 3, s: { "Təbriz küçəsi": 2 }, m: { "Təbriz küçəsi": 36 }, k: { "Təbriz küçəsi": 2.5 }, z: { "Nəsimi": 12 } },
    "Bakı 08:00 pik (6 dəq), 12:00 adi (30 dəq); iki istiqamət bir dəfə; ən uzun tıxac km");
  for (let i = 1; i <= 9; i++) w = T.week(w, { ...snap, day: `2026-11-${16 + i}` });
  assert.equal(Object.keys(w.days).length, 8, "8 gün saxlanır"); assert.ok(!w.days["2026-11-16"]);
});

test("tixac: the news job starts the measurement every 6 minutes at peak (GitHub cron ran it hourly, 2026-11-17: bulletins got 2 of 6 measurements), a double start is skipped", () => {
  const sh = fs.readFileSync(path.join(root, ".github/scripts/pipeline.sh"), "utf8");
  const loop = sh.slice(sh.indexOf("tixac_loop() {"), sh.indexOf("\n}\n", sh.indexOf("tixac_loop() {")));
  assert.ok(loop.includes("3|4|5|13|14|15) every=360") && loop.includes("6|7|8|9|10|11|12|16|17) every=1800"), "pik 6 dəq, qalan 30 dəq");
  assert.ok(loop.includes('gh_t workflow run tixac.yml --ref "$BRANCH"') && !/MAPBOX|node |curl /.test(loop), "yalnız dispatch, açar və sorğu yoxdur");
  assert.ok(sh.includes("tixac_loop &\nTIXAC_PID=$!") && sh.includes('kill "$TIXAC_PID"'));
  const y = fs.readFileSync(path.join(root, ".github/workflows/tixac.yml"), "utf8");
  assert.ok(y.includes("workflow_dispatch:") && y.includes("git fetch -q --depth=1 origin tixac"), "əvvəlki ölçü budağın özündən");
  const peak = Date.parse("2026-11-17T04:00:00Z"), day = Date.parse("2026-11-17T09:00:00Z");
  const at = (t, min) => ({ updatedAt: new Date(t - min * 60e3).toISOString() });
  assert.equal(T.tooSoon(at(peak, 3), peak), true); assert.equal(T.tooSoon(at(peak, 5), peak), false);
  assert.equal(T.tooSoon(at(day, 15), day), true); assert.equal(T.tooSoon(at(day, 25), day), false);
  assert.equal(T.tooSoon({}, peak), false); assert.equal(T.tooSoon({ updatedAt: "pozuq" }, peak), false);
});
