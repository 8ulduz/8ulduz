"use strict";
const path = require("node:path");
const MD = require("./media.cjs"), Y = require("./yoxla.cjs");

// Mənbəni tapmaqla iş bitmir. Montajdan çıxan faylın özündə yoxla.
// Keşdə əvvəlki versiyadan qalan təsdiqli montaj da bu yoxlamadan keçməlidir.
async function yoxla(file, { env, log, f, opts }) {
  try {
    const kadrlar = (opts.kadrlar || MD.kadrlar)(file, path.join(path.dirname(file), "son-kadr"));
    if (kadrlar.length < 3) return "son kadrlar oxunmadı";
    const cavab = await (opts.sorgu || Y.sorgu)(Y.ORTUK_YOXLA, kadrlar, { env, fetch:f, log, gemini:opts.gemini });
    if (cavab?.yad === false) return "";
    if (cavab?.yad === true) return "mənbənin loqosu və ya yazısı montajda qalıb";
  } catch { /* cavab təsdiqlənmədi */ }
  return "mənbə örtüyü yoxlanmadı";
}
module.exports = { yoxla };
