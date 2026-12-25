// Sayt adı axtarışda (2026-11-15, sahib: «düzəlt, hətta səkkiz ulduz və səkkizulduz da əlavə et»).
// Search Console-da sayta gələn yeganə sorğu «8 ulduz» idi, Google isə «namaz vaxtları 8ulduz»
// sorğusunda «8ulduz» sözünü tanımırdı. Baş səhifənin WebSite nişanı adın yazılışlarını Google-a deyir.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs"), path = require("path");

const HTML = fs.readFileSync(path.join(__dirname, "..", "index.html"), "utf8");

test("sayt adı: WebSite və təşkilat nişanı adın bütün yazılışlarını verir", () => {
  const m = HTML.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
  assert.ok(m, "baş səhifədə ld+json bloku var");
  const graph = JSON.parse(m[1])["@graph"];
  for (const type of ["WebSite", "NewsMediaOrganization"]) {
    const node = graph.find(n => n["@type"] === type);
    assert.ok(node, `${type} nişanı var`);
    assert.equal(node.name, "8ulduz");
    assert.equal(node.url, "https://8ulduz.az/");
    for (const alt of ["8 Ulduz", "Səkkiz Ulduz", "Səkkizulduz", "8ulduz.az"])
      assert.ok(node.alternateName.includes(alt), `${type}: «${alt}» yazılışı`);
  }
});

// Sahib, 2026-12-25: «saytın tanınması»: Bing-də «8ulduz.az» sorğusunda baş səhifə ilk 10-da yox idi, profillər isə var idi.
// sameAs təşkilatı onun rəsmi profillərinə bağlayır (axtarış sistemi bilik panelini və adı onlardan tanıyır).
test("təşkilat nişanı rəsmi profilləri sameAs ilə göstərir", () => {
  const graph = JSON.parse(HTML.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1])["@graph"];
  const org = graph.find(n => n["@type"] === "NewsMediaOrganization");
  for (const url of ["https://www.instagram.com/8ulduz.az/", "https://www.facebook.com/8ulduz.az", "https://www.tiktok.com/@8ulduz.az",
                     "https://www.youtube.com/@8ULDUZ", "https://t.me/sekkizulduz_az", "https://play.google.com/store/apps/details?id=az.ulduz8.app"])
    assert.ok((org.sameAs || []).includes(url), `sameAs: ${url}`);
  for (const url of org.sameAs) assert.match(url, /^https:\/\//);
});
