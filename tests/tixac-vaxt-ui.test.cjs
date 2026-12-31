// Yalnız yerli nümunələr. Mapbox-a və sayta sorğu getmir.
const test = require("node:test"), assert = require("node:assert/strict");
const load = import("../assets/tixac-sehife.js");
const text = html => html.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
const rows = html => [...html.matchAll(/<li\b[^>]*>([^]*?)<\/li>/g)].map(m => text(m[1]));
async function render(sample) {
  const { view } = await load;
  const S = { lang: "az", tix: { updatedAt: new Date().toISOString(), ...sample } };
  return view({ S, loadTixac() {}, roadItems: () => [], localRoadItems: () => [],
    esc: s => String(s).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;") });
}
const street = { name: "Əliağa Vahid küçəsi", dir: "şəhərdən çıxış", way: "Xırdalan → Masazır → Novxanı",
  level: "serbest", routeId: "masazir", travelSec: 720, normalSec: 420, quietSec: 300, delayMin: 7, extra: 5,
  knownM: 3206, partM: 3290, jamM: 29 };
const route = { name: "Keşlə — Neftçilər metrosu — Qara Qarayev", way: "Qara Qarayev → Neftçilər metrosu → Keşlə",
  id: "neftciler", rayon: "Nizami", min: 20, typ: 17, extra: 3, travelSec: 1200, normalSec: 1020,
  quietSec: 720, delayMin: 8, knownM: 2842, partM: 6800, jamM: 0 };

test("Tıxac distinguishes trip duration, typical duration, 03:30 forecast and delay on streets and watched roads", async () => {
  const html = await render({ streets: [street],
    watch: [[street.name, street.level, "0,0"], ["Bakı yolu", "?", "0,0"]],
    watchTravel: {[street.name]: street, "Bakı yolu": street}, watchMetres: {[street.name]: 29} });
  const [road, watched, missing] = rows(html);
  assert.equal(watched, road);
  assert.match(road, /Əliağa Vahid küçəsi.*Xırdalan → Masazır → Novxanı/);
  assert.match(road, /Yol vaxtı 12 dəq.*≈ 7 dəq gecikmə/);
  assert.match(road, /Adətən 7 dəq.*03:30 proqnozu 5 dəq/);
  assert.match(road, /29 m tıxac.*3,206 km \/ 3,29 km/);
  assert.doesNotMatch(road, /şəhərdən çıxış|5 dəq gecikmə/);
  assert.match(missing, /Ölçülməyib/);
  assert.doesNotMatch(missing, /dəq|Sərbəst/);
  assert.match(text(html), /Canlı məlumat çatmayanda.*03:30.*seçilən yol dəyişə bilər.*eyni istiqamətli uyğun hissələr/);
});

test("Tıxac uses the directed route and labels partial coverage, including zero congestion with a nonzero delay", async () => {
  const html = await render({routes: [route], rayons: [["Nizami", 0, "0,0"]],
    districts: {Nizami: {known: 2842, jam: 0, mod: 0}}});
  const [trip, district] = rows(html);
  assert.ok(trip.startsWith(route.way));
  assert.match(trip, /Yol vaxtı 20 dəq.*8 dəq gecikmə.*Adətən 17 dəq.*03:30 proqnozu 12 dəq/);
  assert.match(trip, /Ölçülən hissədə ağır tıxac qeydə alınmayıb.*2,842 km \/ 6,8 km/);
  assert.doesNotMatch(text(html), /Tıxac yoxdur|3 dəq gecikmə|Keşlə — Neftçilər/);
  assert.ok(district.includes(route.way) && district.includes("8 dəq gecikmə"));
});

test("Tıxac ranks by the valid night comparison and never borrows a route delay for its unmatched street", async () => {
  const html = await render({
    streets: [{...street, quietSec: null, delayMin: null}],
    routes: [{...route, way: "A → B", extra: 74, delayMin: null, quietSec: null},
      {...route, way: "C → D", travelSec: 700, delayMin: 0},
      {...route, way: "E → F", id: street.routeId, extra: 0, travelSec: 1320, delayMin: 10}]
  });
  const [road, first, equal, unknown] = rows(html);
  assert.match(road, /Yol vaxtı 12 dəq.*Gecikmə məlum deyil.*Adətən 7 dəq/);
  assert.doesNotMatch(road, /dəq gecikmə|03:30 proqnozu/);
  assert.match(first, /^E → F.*10 dəq gecikmə/);
  assert.match(equal, /^C → D.*03:30 proqnozunu aşmır/);
  assert.match(unknown, /^A → B.*Gecikmə məlum deyil/);
  assert.doesNotMatch(unknown, /74 dəq/);
});

test("Tıxac keeps second-based rounding, unknown current times and invalid comparisons distinct", async () => {
  const html = await render({routes: [
    {...route, way: "Qısa", travelSec: 629, quietSec: 571, delayMin: 1},
    {...route, way: "Fərq", travelSec: 631, quietSec: 629, delayMin: 0},
    {...route, way: "Səhv", delayMin: 9},
    {...route, way: "Natamam <b>yol</b>", travelSec: null, normalSec: null, knownM: 0}
  ]});
  const [short, tiny, invalid, missing] = rows(html);
  assert.match(short, /^Qısa.*1 dəq gecikmə/);
  assert.match(tiny, /^Fərq.*Gecikmə 1 dəq-dən azdır/);
  assert.match(invalid, /^Səhv.*Gecikmə məlum deyil/);
  assert.match(missing, /Natamam &lt;b&gt;yol&lt;\/b&gt;.*Yol vaxtı məlum deyil.*Adi vaxt məlum deyil.*ölçülməyib/);
  assert.doesNotMatch(text(html), /NaN|undefined|null|9 dəq gecikmə|Tıxac yoxdur/);
});
