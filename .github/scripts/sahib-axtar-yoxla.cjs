// Sahibin ekran şəkli axtarışının canlı yoxlaması (.github/workflows/sahib-axtar-yoxla.yml). Hər halda hədəf element sahibin növbəsindən
// çıxarılır — «artıq növbədədir» qısa yolu sınağı yalançı keçirməsin; növbənin qalan hesabları tanış hesab kimi qalır (bot da onları görür).
"use strict";
const fs = require("fs"), path = require("path");
const SB = require("./sahib-bot.cjs");
let novbe = [];
try { novbe = JSON.parse(fs.readFileSync(process.env.SAHIB_NOVBE_FAYL || "", "utf8")).items || []; } catch {}
const CASES = [
  ["gazetory-volkan", "2130210785561600008", { ekran: "x", hesab: "Gazetory", istifadeci: "gazetory", metn: "Endonezya'da bir yanardağın patlama anı." }],
  ["gazetory-otobus", "2130006930521526761", { ekran: "x", hesab: "Gazetory", istifadeci: "gazetory", metn: "Vietnam'da yolcu otobüsünün lastikleri patlayıp frenleri devre dışı kalınca, şoför direksiyonu bırakıp otobüsün arkasına k" }],
  ["tomek525", "2128386777404858812", { ekran: "x", hesab: "Tomek Niewęgłowski", istifadeci: "tomek525", metn: "Chiny chyba trochę przesadzają… 😜" }],
  ["oocbrazill", "2129984296559460591", { ekran: "x", hesab: "", istifadeci: "oocbrazill", metn: "ainda não vi nenhuma gameplay de gta 6 tão insana quanto essa perseguição na vida real aqui" }],
  ["birazmedellin", "2128377421598425255", { ekran: "x", hesab: "aylin", istifadeci: "birazmedellin", metn: "Hayran hayran izledim…" }],
  ["gazetory-hesabsiz-volkan", "2130210785561600008", { ekran: "x", hesab: "", istifadeci: "", metn: "Endonezya'da bir yanardağın patlama anı." }],
];
(async () => {
  let ok = 0;
  for (const [ad, id, ek] of CASES) {
    const items = novbe.filter(x => String(x.id) !== id);
    const ctx = { env: { ...process.env, SAHIB_TARIXCE: "0" }, fetch: globalThis.fetch, now: () => Date.now(), say: { gemini: 0 }, log: s => console.log("  log:", s),
      root: path.join(__dirname, "..", ".."), novbe: { oxu: () => ({ data: { items } }) }, gonderilen: [], app: null };
    const t0 = Date.now();
    let r; try { r = await SB.axtar(ctx, ek); } catch (e) { r = { yox: "İSTİSNA " + e.message }; }
    const got = r.item ? String(r.item.id) : "", good = got === id;
    if (good) ok++;
    console.log(`CASE ${ad}: ${good ? "TAPILDI" : "TAPILMADI"} ${got} menbe=${r.menbe || ""} ${((Date.now() - t0) / 1000).toFixed(1)}s ${r.yox ? "yox=" + r.yox : ""} ${(r.sinaq || []).join(" | ")}`);
  }
  console.log(`NƏTİCƏ ${ok}/${CASES.length}`);
  if (ok < CASES.length) process.exitCode = 1;
})();
