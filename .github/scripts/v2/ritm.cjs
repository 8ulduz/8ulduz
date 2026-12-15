"use strict";
// Hədd hər hesabın öz qəbzlərinə aiddir. Eyni montaj Facebook-da
// paylaşıla bilər, Instagram-ın növbəti yeri üçün təzə xəbər seçiləcək.
const Q = require("./qayda.cjs");
const SAAT = 3600e3, GUN = 24 * SAAT;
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
  const fb = net === "facebook", muddet = fb ? GUN : SAAT, gun = Q.gunBasi(now);
  let say = 0, rezerv = 0, son = 0, bugun = 0;
  for (const p of state.posted || []) {
    const catdi = p.nets?.includes(net);
    const t = p.t * 1000;
    // Köhnə rezervlər bütün hesablara açılıb. Yeni rezerv yalnız seçilmiş
    // hədəfləri tutur. Qəti uğursuzluq başqa videonun yerini bağlamır.
    const gedir = p.proses && (!p.hedefler || p.hedefler.includes(net)) && now-t < 900e3;
    const cehd = p.cehdVaxt?.[net] || 0;
    const vaxt = catdi ? p.vaxt?.[net] || p.bitdi || t : gedir ? t : cehd;
    if (vaxt && vaxt > now-muddet) {
      if (catdi) say++;
      else rezerv++;
      if (vaxt >= gun || (gedir && !catdi)) bugun++;
      son = Math.max(son, vaxt);
    }
    if ((catdi && vaxt >= gun) || (gedir && !catdi)) {
      // Gecə yarısını keçən montaj hələ yoldadırsa, yeni günün yerini də tut.
      const pay = p.pay ?? (p.nov === "sahib" ? "sahib" : p.az === true ? "az" : p.az === false ? "diger" : undefined);
      posted.push({ t:Math.max(gun,vaxt) / 1000, pay, nets:p.nets, proses:p.proses });
    }
  }
  // Hesabın günü gecə yarısından əvvəlki rezervlə deyil, qəbzlə başlayır.
  posted.sort((a,b) => a.t - b.t);
  const pay = Q.bolgu({posted}, now);
  const yer = say + rezerv < hedd;
  // Instagram-da 15, Facebook-da 48 dəqiqəlik pəncərə. Facebook-da
  // buraxılmış yerləri tədricən doldur, iki paylaşım arasında ən azı
  // yarım pəncərə saxla. Sahibin göndərişi də ümumi həddə daxildir.
  const ara = muddet / hedd, kecen = now - gun, sira = Math.floor(kecen / ara);
  const ig = net === "instagram";
  const redaksiya = yer && (fb ? bugun <= sira && now - son >= ara / 2 :
    !ig || son < gun + sira * ara);
  // Pəncərənin əvvəlində 60/40 bölgüsündən geri qalan növü gözlə.
  // Vaxtın ikinci yarısında onluğun hər iki boş yeri istifadə oluna bilər.
  const azUstun = pay.az < Math.round((pay.az + pay.tesdiq + 1) * Q.TEZE_PAY);
  const sec = (ig || fb) && kecen % ara < ara / 2;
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
    ad + (ad === "facebook" ? " son 24 saat " : " son 60 dəq ") + h.say + "/" + h.hedd + (h.rezerv ? " (rezerv " + h.rezerv + ")" : "") +
    " AZ " + h.az + "/" + Q.AZ_SAY + " digər " + h.tesdiq + "/" + (Q.AZ_ONLUQ-Q.AZ_SAY)
  ).join(", ");
}
module.exports = { hedefler, payOf, hesab, plan, hesabat };
