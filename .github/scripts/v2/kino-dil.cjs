"use strict";
const fs = require("node:fs"), path = require("node:path"), os = require("node:os");
const VY = require("../video-yazi.cjs"), K = require("../video-kino.cjs");

// Yalnız avtomatik kino. Adi yazı ikinci modelin xətasında birinci rəyi
// qaytarır. Burada həmin xəta klipə qəti dil rəddi kimi yazılmamalıdır.
function yaz(file, { env = process.env, log = () => {}, yaz: oxu = VY.yaz } = {}) {
  if (env.VIDEO_YAZI === "0") return null;
  const ilk = { ...env, YAZI_IKINCI: "0", YAZI_YALNIZ_DIL: "1" };
  try {
    const y = oxu(file, { env: ilk, log });
    if (!y || y.xeta) return null;
    if (y.ikinci || env.YAZI_MODEL === VY.IKINCI_REY.model || env.YAZI_IKINCI === "0" ||
        !y.audio || !["az", "tr"].includes(y.dil) || y.dil_p >= VY.IKINCI_REY.dil_p ||
        !VY.ikinciNitq(y)) return y;
    // İlk işdə keş hələ yoxdur. Qovluq xəbərlərin env-inə keçmir.
    const dir = env.KINO_DINLE_QOVLUQ || env.VIDEO_DINLE_QOVLUQ || env.YAZI_QOVLUQ ||
      path.join(os.homedir(), ".cache", "huggingface", "hub");
    fs.mkdirSync(dir, { recursive: true });
    if (!VY.ikinciLazim(y, { ...env, VIDEO_DINLE_QOVLUQ: dir })) return y;
    const env2 = { ...ilk, YAZI_MODEL: VY.IKINCI_REY.model, YAZI_QOVLUQ: dir };
    const ik = oxu(file, { env: env2, log });
    if (!ik || ik.xeta) return null;
    return { ...ik, ikinci: { dil: y.dil, dil_p: y.dil_p } };
  } catch {
    return null;
  }
}

function yoxla(file, opts = {}) {
  const yox = { ok: false, qati: true, kod: "nitq_yox", sebeb: "səhnədə danışıq yoxdur" };
  if (opts.audio === false) return yox;
  const y = yaz(file, opts);
  if (y?.audio === false || (y?.soz === 0 && !(y.yalniz_dil === true && y.nitq_s > 0))) return yox;
  if (y?.audio !== true || !Number.isInteger(y.soz) || y.soz < 0 || !y.dil ||
      !Number.isFinite(y.dil_p) || y.dil_p < 0 || y.dil_p > 1)
    return { ok: false, qati: false, kod: "xidmet", sebeb: "səhnədə danışıq xidməti cavab vermədi" };
  if (K.dilHokmu(y).dil !== "az")
    return { ok: false, qati: true, kod: "dil", sebeb: "səhnədə Azərbaycan dilində danışıq təsdiqlənmədi" };
  return { ok: true, danisiq: y };
}

module.exports = { yaz, yoxla };
