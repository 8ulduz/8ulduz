// X yazıçısının dil qapısı (.github/scripts/x-dil.cjs; koordinator, 2026-12-03, PR #659): Gemma-nın sətri dil-yoxla.cjs-in sərt
// siniflərindən (türk sözü, feil təkrarı …) və köçürmə yoxlamasından keçməsə x_yazici.py onu atır. Şəbəkə yoxdur.
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path"), { execFileSync } = require("node:child_process");
const X = require("../.github/scripts/x-dil.cjs");
const VS = require("../.github/scripts/video-ssenari.cjs");

const MENBE = "Real Madrid extend Tchouameni contract until 2030.";

test("x-dil: Turkish words and a doubled verb are hard failures; clean Azerbaijani with foreign names passes", () => {
  const r = X.yoxla([
    { acar: "1:title", metn: "Real Madrid Çuameni ile sözleşmeyi uzattı", menbe: MENBE },
    { acar: "2:title", metn: "Transfer: Real Madrid Çuameni ilə müqaviləni uzadıb", menbe: MENBE },
    { acar: "3:lead", metn: "Oyunçu meydanda dayanaraq dayanıb şəkil çəkdirir.", menbe: MENBE },
  ]);
  assert.equal(r["1:title"].kecir, false);
  assert.ok(r["1:title"].sert.includes("turk: ile"), r["1:title"].sert.join(", "));
  assert.equal(r["2:title"].kecir, true, r["2:title"].sert.join(", "));
  assert.equal(r["3:lead"].kecir, false);
  assert.ok(r["3:lead"].sert.some(s => s.startsWith("feil:")));
});

test("x-dil: copying the source is the same rule as video-ssenari.cjs kocurme", () => {
  const m = "Bakının Nəsimi rayonunda 960 şagird yerlik yeni məktəb binası istifadəyə verilib. Dərslər gələn həftədən yeni binada keçiriləcək.";
  const menbe = `${m} Binada 32 sinif otağı var.`;
  for (const t of [m, "Nəsimi rayonunda 960 şagirdin oxuyacağı təzə məktəb açılıb. Burada 32 sinif otağı, idman zalı və kitabxana yaradılıb."]) {
    assert.deepEqual(X.kocurme(t, menbe), VS.kocurme(t, menbe));
  }
  assert.equal(X.yoxla([{ acar: "k", metn: m, menbe }]).k.kecir, false, "mənbəni köçürür");
});

test("x-dil: the CLI reads JSON lines on stdin and writes one verdict per key (x_yazici.py dil_yoxla)", () => {
  const out = execFileSync(process.execPath, [path.join(__dirname, "../.github/scripts/x-dil.cjs")],
    { input: JSON.stringify([{ acar: "9:c", metn: "Futbolçu 40 metreden harika bir gol attı", menbe: "Amazing goal" }]), encoding: "utf8" });
  const j = JSON.parse(out);
  assert.deepEqual(Object.keys(j), ["9:c"]);
  assert.equal(j["9:c"].kecir, false);
});
