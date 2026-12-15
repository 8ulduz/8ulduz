"use strict";
// Saatlıq hədd hər hesabın öz qəbzlərinə aiddir. Eyni montaj Facebook-da
// paylaşıla bilər, Instagram-ın növbəti yeri üçün təzə xəbər seçiləcək.
const Q = require("./qayda.cjs");
const SAAT = 3600e3;
function hedefler(env, x) {
  const adlar = [];
  if (env.VIDEO_FACEBOOK !== "0") adlar.push("facebook");
  if (env.INSTAGRAM !== "0" && env.VIDEO_INSTAGRAM !== "0") adlar.push("instagram");
  adlar.push("youtube");
  if (env.TIKTOK !== "0") adlar.push("tiktok");
  if (x.sahib) adlar.push("telegram");
  return adlar;
}
const payOf = x => x.sahib ? "sahib" : Q.azSayilir(x) && !x.tesdiqli ? "az" : "diger";
function hesab(state, net, now) {
  const hedd = Q.HEDD[net], posted = [];
  let say = 0, rezerv = 0, son = 0;
  for (const p of state.posted || []) {
    const catdi = p.nets?.includes(net);
    const t = p.t * 1000;
    // Köhnə rezervlər bütün hesablara açılıb. Yeni rezerv yalnız seçilmiş
    // hədəfləri tutur. Qəti uğursuzluq başqa videonun yerini bağlamır.
    const gedir = p.proses && (!p.hedefler || p.hedefler.includes(net)) && now-t < 900e3;
    const cehd = p.cehdVaxt?.[net] || 0;
    const vaxt = catdi ? p.vaxt?.[net] || p.bitdi || t : gedir ? t : cehd;
    if (vaxt && vaxt > now-SAAT) {
      if (catdi) say++;
      else rezerv++;
      son = Math.max(son, vaxt);
    }
    if ((catdi || gedir) && vaxt > now - 86400e3) {
      posted.push({ t:vaxt / 1000, pay:p.pay, nets:p.nets, proses:p.proses });
    }
  }
  // Hesabın günü gecə yarısından əvvəlki rezervlə deyil, qəbzlə başlayır.
  posted.sort((a,b) => a.t - b.t);
  const pay = Q.bolgu({posted}, now);
  const yer = say + rezerv < hedd;
  // Instagram üçün hər 15 dəqiqədə bir yer. Tək-tək gələn xəbərlər saatın
  // əvvəlində bütün yerləri tutmasın. Sahib yalnız saatlıq həddi gözləyir.
  const ara = SAAT / hedd;
  const redaksiya = yer && (net !== "instagram" || son < Math.floor(now / ara) * ara);
  // Onluğun altı xəbərinin ardınca dörd başqa videonu bir saatda
  // yığmamaq üçün Instagram-da əvvəlcə nisbətdən geri qalan növü gözlə.
  // Vaxtın ikinci yarısında onluğun hər iki boş yeri istifadə oluna bilər.
  const azUstun = pay.az < Math.round((pay.az + pay.tesdiq + 1) * Q.TEZE_PAY);
  const sec = net === "instagram" && now % ara < ara / 2;
  return { ...pay, say, rezerv, hedd, yer, redaksiya, azUstun,
    xeberYer:pay.xeberYer && (!sec || azUstun),
    tesdiqYer:pay.tesdiqYer && (!sec || !azUstun) };
}
function plan(state, now, env) {
  const adlar = hedefler(env, {sahib:true});
  const hesablar = Object.fromEntries(adlar.map(n => [n, hesab(state, n, now)]));
  const aciq = adlar.filter(n => n !== "telegram" && hesablar[n].redaksiya);
  // Təkcə TikTok qaralaması üçün xəbər və ya hazır təsdiq sərf etmə.
  const redaksiya = nov => {
    const nets = aciq.filter(n => hesablar[n][nov]);
    return nets.some(n => n !== "tiktok") ? nets : [];
  };
  const az = redaksiya("xeberYer");
  const diger = redaksiya("tesdiqYer");
  const sahib = adlar.filter(n => hesablar[n].yer);
  const ustun = diger.length && diger.every(n => hesablar[n].azUstun);
  return { hesablar, az, diger, sahib, xeberYer:!!az.length, tesdiqYer:!!diger.length, ustun };
}
function hesabat(plan) {
  return Object.entries(plan.hesablar).filter(([ad]) => ad !== "telegram").map(([ad, h]) =>
    ad + " " + h.say + "/" + h.hedd + (h.rezerv ? " (rezerv " + h.rezerv + ")" : "") +
    " AZ " + h.az + "/" + Q.AZ_SAY + " digər " + h.tesdiq + "/" + (Q.AZ_ONLUQ-Q.AZ_SAY)
  ).join(", ");
}
module.exports = { hedefler, payOf, hesab, plan, hesabat };
