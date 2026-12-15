"use strict";
const Q = require("./qayda.cjs");

// Yalnız lentdəki real videoya üstünlük verilir. Mətn, saytın hava
// kartı və arxiv görüntüsü yeni proqnoz üçün video mənbəyi deyil.
function vaxt(env,now) {
  const hhmm = /^(?:[01]?\d|2[0-3]):[0-5]\d$/.test(env.HAVA_VAXT) ? env.HAVA_VAXT : "20:45";
  const [s,d] = hhmm.split(":").map(Number);
  return env.HAVA_VIDEO !== "0" && Q.baku(now).min >= s*60+d;
}
function proqnoz(x) {
  if (!x || x.sahib || x.kino || !["tg","ig","x","kanal","hava"].includes(x.nov) ||
      ["hesab","maraqli","kino"].includes(x.m) || Q.azHadise(x) === false) return false;
  const t = (x.title+" "+(x.text || "")).toLocaleLowerCase("az");
  return (Q.azHadise(x) === true || /milli hidrometeorologiya xidməti/.test(t)) &&
    /hava proqnozu|gözlənilən hava|hava şəraiti|sabah[^.!?]{0,45}(?:yağış|külək|yağıntı|qar yağ|hava|dərəcə)/u.test(t);
}
function gun(x) {
  return Q.baku(Date.parse(x.publishedAt)+86400e3).day;
}
function sabah(x) {
  return proqnoz(x) && /(?:^|[^\p{L}])sabah(?:kı)?(?!\p{L})/iu.test(x.title+" "+(x.text || "")) &&
    Number.isFinite(Date.parse(x.publishedAt)) ? gun(x) : "";
}
function tutulub(state,gun,now) {
  return !!gun && state.posted.some(p => p.proqnoz === gun &&
    (p.nets?.some(n=>["facebook","instagram","youtube"].includes(n)) ||
     (p.proses && now-p.t*1000 < 900e3) || Object.keys(p.cehdVaxt||{}).some(n=>n!=="tiktok")));
}
function sirala(list,state,env,now) {
  if (!vaxt(env,now) || !list.length || list[0].sahib) return list;
  const gun = Q.baku(now+86400e3).day;
  if (tutulub(state,gun,now)) return list;
  const i = list.findIndex(x => sabah(x)===gun && Q.montajQal(now-(x._derc || Date.parse(x.publishedAt)))>0);
  if (i>0) list.unshift(...list.splice(i,1));
  return list;
}
module.exports = { vaxt, proqnoz, sabah, tutulub, sirala };
