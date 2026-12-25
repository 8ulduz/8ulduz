// assets/ana-ekran.js: iPhone-da «Ana ekrana əlavə et» bələdçisi (sahib, 2026-12-25: «Safari-də yol çox qəlizdir»).
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("path"), { pathToFileURL } = require("url");
const load = () => import(pathToFileURL(path.join(__dirname, "../assets/ana-ekran.js")).href);
const UA = {
  safari18: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1",
  safari26: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1",
  ipad: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15",
  chrome: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0 Mobile/15E148 Safari/604.1",
  firefox: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) FxiOS/133.0 Mobile/15E148 Safari/605.1.15",
  instagram: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/22F76 Instagram 360.0.0",
  facebook: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/22F76 [FBAN/FBIOS;FBAV/490.0]",
};

test("ios guide: each browser gets the arrow at its own Share button", async () => {
  const { iosKind, iosGuide } = await load();
  assert.deepEqual(iosKind(UA.safari18), { kind: "safari", arrow: "bottom" }, "iOS 18 Safari: Paylaş aşağıda ortada");
  assert.deepEqual(iosKind(UA.safari26), { kind: "safari26", arrow: "none" }, "iOS 26: Paylaş ortada (Klassik) və ya ⋯ sağda (Kompakt) ola bilər, ox yanıltmasın");
  assert.doesNotMatch(iosGuide(UA.safari26, "ru").html, /ae-arrow/, "iOS 26-da ox yoxdur");
  assert.deepEqual(iosKind(UA.ipad, true), { kind: "ipad", arrow: "top-right" }, "iPadOS özünü Mac kimi göstərir");
  assert.deepEqual(iosKind(UA.chrome), { kind: "chrome", arrow: "top-right" });
  assert.equal(iosKind(UA.firefox).kind, "other");
  assert.equal(iosKind(UA.instagram).kind, "inapp");
  assert.equal(iosKind(UA.facebook).kind, "inapp");
});

test("ios guide: button names are in the phone's language (iOS has no Azerbaijani), steps in Azerbaijani", async () => {
  const { iosGuide } = await load();
  const ru = iosGuide(UA.safari18, "ru-RU").html, tr = iosGuide(UA.safari18, "tr-TR").html, en = iosGuide(UA.safari18, "az-AZ").html;
  assert.match(ru, /«Поделиться»/); assert.match(ru, /На экран „Домой“/); assert.match(ru, /«Добавить»/);
  assert.match(tr, /«Paylaş»/); assert.match(tr, /«Ana Ekrana Ekle»/);
  assert.match(en, /«Share»/); assert.match(en, /«Add to Home Screen»/, "naməlum dil: ingilis");
  assert.match(ru, /aşağı sürüşdürün/);
  assert.equal((ru.match(/<li>/g) || []).length, 2, "iOS 18: 2 addım");
  assert.equal((iosGuide(UA.safari26, "ru").html.match(/<li>/g) || []).length, 2, "iOS 26: hər iki görünüş bir addımda");
  assert.match(iosGuide(UA.safari26, "ru").html, /«Поделиться».*«Ещё»/, "iOS 26: həm Paylaş, həm ⋯ yolu");
  assert.match(iosGuide(UA.safari26, "ru").html, /«Ещё»/);
});

test("ios guide: in-app browsers get a direct Safari button; the address is escaped", async () => {
  const { iosGuide } = await load();
  const g = iosGuide(UA.instagram, "en", "https://8ulduz.az/xeber/abc?b=gundem");
  assert.match(g.html, /href="x-safari-https:\/\/8ulduz\.az\/xeber\/abc\?b=gundem"/);
  assert.ok(!g.html.includes("ae-arrow"), "daxili brauzerdə ox yoxdur");
  assert.ok(!iosGuide(UA.instagram, "en", 'https://8ulduz.az/"><script>').html.includes('"><script>'));
  assert.ok(!iosGuide(UA.safari18, "en").html.includes("x-safari"), "Safari-də Safari düyməsi lazım deyil");
});

function fakeDoc() {
  const nodes = [];
  const el = tag => ({ tag, children: [], className: "", id: "", textContent: "", innerHTML: "", listeners: {},
    append(c) { this.children.push(c); nodes.push(c); }, remove() { this.removed = true; },
    addEventListener(t, f) { this.listeners[t] = f; }, querySelector: () => null });
  const doc = { location: { href: "https://8ulduz.az/" }, head: el("head"), body: el("body"), keys: {},
    createElement: el, getElementById: id => nodes.find(n => n.id === id) || null,
    querySelector: sel => sel === ".ae-wrap" ? nodes.find(n => n.className === "ae-wrap" && !n.removed) || null : null,
    addEventListener(t, f) { this.keys[t] = f; }, removeEventListener(t) { delete this.keys[t]; } };
  return doc;
}

test("ios guide: show() opens the full guide on iPhone/iPad and the short hint elsewhere; one guide at a time", async () => {
  const { show } = await load();
  const doc = fakeDoc(); let pop = null;
  const g = show({}, (b, h) => (pop = h), { userAgent: UA.safari18, language: "ru", platform: "iPhone", maxTouchPoints: 5 }, doc);
  assert.equal(g.kind, "safari"); assert.equal(pop, null);
  assert.ok(doc.getElementById("ae-css"), "stil modulun özündədir (app.css-ə toxunmur)");
  const wrap = doc.body.children[0];
  assert.match(wrap.innerHTML, /ae-arrow ae-bottom/);
  wrap.listeners.click({ target: wrap });
  assert.ok(wrap.removed, "kənara basmaq bağlayır");
  show({}, () => {}, { userAgent: UA.ipad, language: "en", platform: "MacIntel", maxTouchPoints: 5 }, doc);
  show({}, () => {}, { userAgent: UA.ipad, language: "en", platform: "MacIntel", maxTouchPoints: 5 }, doc);
  assert.equal(doc.body.children.filter(n => !n.removed).length, 1, "ikinci basış köhnə bələdçini götürür");
  show({}, (b, h) => (pop = h), { userAgent: "Mozilla/5.0 (Linux; Android 14) Chrome/130.0 Mobile", language: "az", platform: "Linux", maxTouchPoints: 5 }, doc);
  assert.match(pop, /Ana ekrana əlavə et/, "Android: əvvəlki qısa ipucu");
});
