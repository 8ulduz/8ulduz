// X yazıçısının sətirləri üçün dil qapısı (koordinator, 2026-12-03, PR #659): Gemma-nın yazdığı mətn dil qapısından keçmədən sayta
// düşməməlidir. oz_x.turkce yalnız qısa videonun izahına (c) baxırdı, X xəbərinin başlığı, lead-i və mətni heç bir dil yoxlamasından
// keçmirdi; Gemma-nın azərbaycancası flash-dan zəifdir. x_yazici.py (dil_suzgec) bu skripti bir dəfə çağırır, bütün sətirlər birlikdə:
//   stdin:  [{ "acar": "<id>:title", "metn": "...", "menbe": "<paylaşımın mətni>" }, ...]
//   stdout: { "<acar>": { "kecir": bool, "sert": [«nov: söz»], "qeyd": [«nov: söz»], "kocurme": { say, cemi, faiz, cox } } }
// kecir: sərt sinifdən (dil-yoxla.cjs SERT — türk sözü, nöqtəsiz yazı, feil təkrarı və s.) söz yoxdur VƏ mənbəni köçürmür. Yumşaq qeydlər
// (naməlum söz, yazı səhvinə oxşayan) yalnız jurnala gedir — X xəbəri xarici adlarla doludur. Köçürmə video-ssenari.cjs kocurme ilə eyni
// qaydadır (6 və çox sözlü cümlənin 4 sözlük ardıcıllıqlarının ≥80%-i mənbədə; belə cümlə yarıdan çoxdursa — köçürmə); X-də mənbə
// adətən ingiliscədir, köçürmə nadirdir. Şəbəkə yoxdur, model yoxdur.
"use strict";
const DY = require("./dil-yoxla.cjs");

const KOCURME = { n: 4, cumle: 0.8, max: 0.5, minSoz: 6 };   // video-ssenari.cjs KOCURME ilə eyni
function kocurme(text, source) {
  const sozler = s => String(s ?? "").toLocaleLowerCase("az").replace(/[^\p{L}\p{N}]+/gu, " ").trim().split(" ").filter(Boolean);
  const ard = w => Array.from({ length: Math.max(0, w.length - KOCURME.n + 1) }, (_, i) => w.slice(i, i + KOCURME.n).join(" "));
  const var_ = new Set(ard(sozler(source)));
  const cumleler = String(text ?? "").split(/(?<=[.!?…])\s+/u).map(sozler).filter(w => w.length >= KOCURME.minSoz);
  const say = cumleler.filter(w => { const a = ard(w); return a.filter(x => var_.has(x)).length / a.length >= KOCURME.cumle; }).length;
  return { say, cemi: cumleler.length, faiz: cumleler.length ? Math.round((100 * say) / cumleler.length) : 0, cox: cumleler.length > 0 && say / cumleler.length > KOCURME.max };
}

function yoxla(setirler) {
  const out = {};
  for (const s of Array.isArray(setirler) ? setirler : []) {
    const metn = String(s?.metn ?? ""), menbe = String(s?.menbe ?? "");
    const r = DY.yaziYoxla(metn, { menbe }), k = kocurme(metn, menbe);
    const sert = r.subheli.filter(x => DY.SERT.has(x.nov)).map(x => `${x.nov}: ${x.soz}`);
    const qeyd = r.subheli.filter(x => !DY.SERT.has(x.nov)).map(x => `${x.nov}: ${x.soz}`);
    out[String(s?.acar ?? "")] = { kecir: !sert.length && !k.cox, sert, qeyd, kocurme: k };
  }
  return out;
}

module.exports = { yoxla, kocurme, KOCURME };
if (require.main === module) {
  try { process.stdout.write(JSON.stringify(yoxla(JSON.parse(require("fs").readFileSync(0, "utf8") || "[]")))); }
  catch (e) { console.error(`x-dil: ${String(e?.message || e).slice(0, 200)}`); process.exitCode = 1; }
}
