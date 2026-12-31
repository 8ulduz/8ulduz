"use strict";
const fs = require("node:fs"), path = require("node:path"), os = require("node:os");
const VY = require("../video-yazi.cjs"), K = require("../video-kino.cjs");

// Yalnız avtomatik kino. Adi yazı ikinci modelin xətasında birinci rəyi
// qaytarır. Burada həmin xəta klipə qəti dil rəddi kimi yazılmamalıdır.
function yaz(file, { env = process.env, log = () => {}, yaz: oxu = VY.yaz } = {}) {
  if (env.VIDEO_YAZI === "0") return null;
  const ilk = { ...env, YAZI_IKINCI: "0", YAZI_YALNIZ_DIL: "1", YAZI_YERLI_CEM:"0" };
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
    // Xəbərdə az və tr cəmi yetərli ola bilər. Kino üçün dili ayır:
    // qısa replikaları yazıya çevirmədən dolu nitq pəncərələrində dinlə.
    if (!VY.ikinciLazim(y, { ...env, YAZI_YERLI_CEM:"0", VIDEO_DINLE_QOVLUQ: dir })) return y;
    const env2 = { ...ilk, YAZI_MODEL: VY.IKINCI_REY.model, YAZI_QOVLUQ: dir, YAZI_PENCERE:"1" };
    const ik = oxu(file, { env: env2, log });
    if (!ik || ik.xeta) return null;
    return { ...ik, ikinci: { dil: y.dil, dil_p: y.dil_p } };
  } catch {
    return null;
  }
}

function netice(y) {
  const yox = { ok: false, qati: true, kod: "nitq_yox", sebeb: "səhnədə danışıq yoxdur" };
  if (y?.audio === false || (y?.soz === 0 && !(y.yalniz_dil === true && y.nitq_s > 0))) return yox;
  if (y?.audio !== true || !Number.isInteger(y.soz) || y.soz < 0 || !y.dil ||
      !Number.isFinite(y.dil_p) || y.dil_p < 0 || y.dil_p > 1)
    return { ok: false, qati: false, kod: "xidmet", sebeb: "səhnədə danışıq xidməti cavab vermədi" };
  if (K.dilHokmu(y).dil !== "az")
    return { ok: false, qati: true, kod: "dil", sebeb: "səhnədə Azərbaycan dilində danışıq təsdiqlənmədi" };
  return { ok: true, danisiq: y };
}

function yoxla(file, opts = {}) {
  return netice(opts.audio === false ? {audio:false} : yaz(file, opts));
}

// Arxivdə qısa dialoqlarda az/tr ehtimalları parçalanır. Bu siqnal
// yalnız ayrıca dinləməyə əsasdır, dilin təsdiqi deyil.
function qeyriMueyyen(y) {
  return y?.audio === true && y.yalniz_dil === true && y.soz === 0 &&
    Number.isFinite(y.nitq_s) && y.nitq_s>=8 && ["az","tr"].includes(y.dil) &&
    Number.isFinite(y.dil_p) && y.dil_p>=0 && y.dil_p<VY.IKINCI_REY.dil_p;
}

// Kəsimdən əvvəl yalnız namizəd seçilir. Montajda məhz kəsilmiş
// faylın bütün dialoqu yoxlanmadan dil qərarı verilmir.
function namized(file, opts) {
  const env={...opts.env,YAZI_IKINCI:"0",YAZI_PENCERE:"1"};
  let y = yaz(file,{...opts,env});
  // Arxivdə giriş, titrlər və musiqi ilk iki dəqiqəni tuta bilir.
  // Yalnız nitqə və ya təbii kəsimə yer çatmayıbsa sona qədər ölç.
  // Xidmət xətası və aydın yad dil ikinci cəhdə əsas vermir.
  const son = opts.duration;
  if (son>Number(env.YAZI_SANIYE) && son<=300 && y?.audio===true && y.yalniz_dil===true &&
      ((!y.dil && y.nitq_s===0) || ((y.dil==="az" || qeyriMueyyen(y)) &&
      (y.nitq_s<8 || K.fasileSec(y,son).yox)))) {
    y=yaz(file,{...opts,env:{...env,YAZI_SANIYE:String(Math.ceil(son))}});
  }
  // Xidmət nəticə qaytarmayıbsa klipi dilə görə rədd edilmiş sayma.
  if (!y && opts.env?.VIDEO_YAZI!=="0") return undefined;
  return netice(y).ok || qeyriMueyyen(y) ? y : null;
}

async function arxiv(file, opts) {
  if (opts.audio === false || (!opts.env?.GEMINI_API_KEY && !opts.gemini)) return yoxla(file,opts);
  const y = yaz(file,{...opts,env:{...opts.env,YAZI_IKINCI:"0"}});
  if (!qeyriMueyyen(y)) return netice(y);
  // Başlıq, kanal və ilkin modelin rəyi dinləyənə verilmir. Bir
  // sorğu yalnız qeyri-müəyyən, kadrları təsdiqlənmiş səhnəyə gedir.
  const ses = require("./altyazi.cjs").sesHissesi(file,[{b:0,s:opts.duration}]);
  const dil = await require("./yoxla.cjs").kinoSes(ses,opts).catch(()=>null);
  if (!dil) return netice(null);
  if (dil!=="az") return netice(y);
  return {ok:true,danisiq:{...y,dil,ilkinDil:y.dil,ilkinEhtimal:y.dil_p,dil_p:undefined,sesTesdiqi:true}};
}
// Eyni faylın köhnə iki dil rəyi zəif və ya zidd olubsa yeni
// yoxlamaya namizəddir. Bu qərar dərc üçün dil təsdiqi vermir.
function kohneRey(file, env=process.env) {
  if (!env.YAZI_KES_FAYL) return false;
  const tap = model => VY.kesTap(env.YAZI_KES_FAYL,VY.yaziAcar(file,
    {...env,YAZI_YALNIZ_DIL:"1",YAZI_MODEL:model}));
  const ilk=tap(env.YAZI_MODEL);
  if (!qeyriMueyyen(ilk)) return false;
  const son=tap(VY.IKINCI_REY.model);
  return qeyriMueyyen(son) || (son?.yalniz_dil===true && son.audio===true &&
    son.nitq_s>=8 && son.dil==="tr" && son.dil_p>=VY.IKINCI_REY.dil_p && son.dil_p<=1);
}
// İşçi dəyişəndə hər iki ölçü keşdə qalmaya bilər. Hazırkı
// fayldan nitqi yenidən ölç, aydın dil hökmünü ləğv etmə.
function yenidenOlc(file,env=process.env) {
  if (env.VIDEO_YAZI==="0" || !env.YAZI_KES_FAYL || !env.GEMINI_API_KEY) return false;
  const son=VY.kesTap(env.YAZI_KES_FAYL,VY.yaziAcar(file,
    {...env,YAZI_YALNIZ_DIL:"1",YAZI_MODEL:VY.IKINCI_REY.model}));
  if (son && !["az","tr"].includes(son.dil)) return false;
  if (son && K.dilHokmu(son).dil==="az") return false;
  return qeyriMueyyen(yaz(file,{env:{...env,YAZI_IKINCI:"0"}}));
}
module.exports = { yaz, yoxla, netice, qeyriMueyyen, arxiv, namized, kohneRey, yenidenOlc };
