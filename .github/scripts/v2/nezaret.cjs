"use strict";
// Hər işçi son uğurlu seçimdə alınan qaydaları paylaşır. Gözləyən
// montaj, bot və yükləmə köhnə planla icazə ala bilməz. Burada I/O yoxdur.
const VB = require("../video-blok.cjs");
const son = new WeakMap();
const hesablar = ["instagram","facebook","youtube","tiktok","telegram"];

// Hesab göstərilməyibsə və ya adı tanınmırsa, hüquq xəbərdarlığı
// bütün səhnələrə aiddir. Rezervin nüsxəsi WeakMap-ə daxil deyil.
function kinoBagli(state, net, now, ilkin) {
  const plan = son.get(state);
  const d = plan ? plan.blok : ilkin;
  if (d === null) return true;
  const aktiv = VB.aktiv(d || {bloklar:state?.nezaretFasile?.kino},now);
  return aktiv.some(b=>b.tip==="kino" && (!hesablar.includes(b.sebeke) || b.sebeke===net));
}

function yenile(state, blok, now) {
  if (son.get(state)?.t > now) return;
  son.set(state, {t:now, blok});
}
function sebeb(state, x, now = Date.now(), ilkin) {
  const plan = son.get(state);
  const d = plan ? plan.blok : ilkin;
  if (d === undefined) return "";
  if (!d) return "nəzarətçinin cavabı gözlənilir";
  const aktiv = VB.aktiv(d,now);
  if (!aktiv.length) return "";
  if (x?.kino && kinoBagli(state,undefined,now,d)) return "kino üzrə aktiv blok";
  const hadise = aktiv.some(b=>b.tip==="iz" && b.iz);
  const turkiye = aktiv.some(b=>b.tip==="turkiye");
  const yoxla = v => VB.blokSebebi(v,d,now,{
    ayri:true,
    iz:hadise ? require("../video-tekrar.cjs").hadiseIzi(v) : null,
    tr:turkiye && require("../video-turkiye.cjs").turkiyeHaqqinda(v).tr
  });
  return yoxla(x) || (x?._berpa ? yoxla(require("./qayda.cjs").menbe(x)) : "");
}
module.exports = { yenile, sebeb, kinoBagli };
