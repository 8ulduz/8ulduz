"use strict";
// Hədd hər hesabın öz qəbzlərinə aiddir. Eyni montaj Facebook-da
// paylaşıla bilər, Instagram-ın növbəti yeri üçün təzə xəbər seçiləcək.
const Q = require("./qayda.cjs");
const SAAT = 3600e3, GUN = 24 * SAAT;
function hedefler(env, x) {
  const adlar = [];
  if (env.VIDEO_FACEBOOK !== "0" && !(env.VIDEO_FB_UZUN === "0" && fbSehife(x))) adlar.push("facebook");
  if (env.INSTAGRAM !== "0" && env.VIDEO_INSTAGRAM !== "0") adlar.push("instagram");
  adlar.push("youtube");
  if (env.TIKTOK !== "0") adlar.push("tiktok");
  if (x.sahib) adlar.push("telegram");
  if (x._berpa) {
    if (!Q.berpa(x,env,!x.hash)) return [];
    return adlar.filter(n=>x._berpa.nets.includes(n));
  }
  return adlar;
}
const payOf = x => x.sahib ? "sahib" : Q.azSayilir(x) && !x.tesdiqli ? "az" : "diger";
// Yalnız montajı 90 saniyədən uzun olan video /videos ünvanına gedir.
const fbSehife = x => Number(x?.duration) > Q.REELS_MAX_S;
function hesab(state, net, now, minimum = false) {
  const hedd = Q.HEDD[net], posted = [];
  const gunluk = { az:0, diger:0, tesdiq:0, sahib:0 };
  const fb = net === "facebook", meta = fb || net === "instagram", gun = Q.gunBasi(now);
  let say = 0, rezerv = 0, son = 0, reels = 0, gedirBuHesaba = false;
  for (const p of state.posted || []) {
    const catdi = p.nets?.includes(net);
    const t = p.t * 1000;
    // Köhnə rezervlər bütün hesablara açılıb. Yeni rezerv yalnız seçilmiş
    // hədəfləri tutur. Qəti uğursuzluq başqa videonun yerini bağlamır.
    const gedir = p.proses && (!p.hedefler || p.hedefler.includes(net)) && now-t < 900e3;
    if (gedir && !catdi) gedirBuHesaba = true;
    // Qaralama növbəsinə baxmaq yükləmə deyil. TikTok-da naməlum
    // yükləmənin yerini ayrıca şifrəli publish_id jurnalı qoruyur.
    const cehd = net === "tiktok" ? 0 : p.cehdVaxt?.[net] || 0;
    const vaxt = catdi ? p.vaxt?.[net] || p.bitdi || t : gedir ? t : cehd;
    // Köhnə jurnalda format yazılmayıb. Təkrar cəhd, rezerv və cavabı
    // itən dərc də qəbz gələnə qədər yalnız bir yer tutur.
    if (fb && !p.fbSehife && vaxt && vaxt > now-GUN) reels++;
    if (vaxt && vaxt > now-SAAT) {
      if (catdi) say++;
      else rezerv++;
      // Pəncərə dəyişəndə yolda olan video üçün ikinci montaj açma.
      son = Math.max(son, gedir && !catdi ? now : vaxt);
    }
    if ((catdi && vaxt >= gun) || (gedir && !catdi)) {
      // Gecə yarısını keçən montaj hələ yoldadırsa, yeni günün yerini də tut.
      // Saatlıq hədd hamıya aiddir. Günlük statistika yalnız qəbzləri,
      // avtomatik seçim isə yalnız redaksiya qəbzlərini və rezervlərini sayır.
      const pay = Q.payNovu(p);
      if (catdi && Object.hasOwn(gunluk,pay)) gunluk[pay]++;
      if (pay !== "az" && pay !== "diger") continue;
      posted.push({ t:Math.max(gun,vaxt) / 1000, pay, nets:p.nets, proses:p.proses });
    }
  }
  // Hesabın günü gecə yarısından əvvəlki rezervlə deyil, qəbzlə başlayır.
  posted.sort((a,b) => a.t - b.t);
  const pay = Q.bolgu({posted}, now, minimum);
  const fasileSon = state.fasileSon?.[net] || 0;
  const yer = say + rezerv < hedd && now >= fasileSon;
  // Eyni 15 dəqiqəlik pəncərədə eyni montajı hər iki hesaba seç.
  // Bir hesabın gecikmiş qəbzi və ya dolu kvotası digərini saxlamır.
  const ara = SAAT / hedd, kecen = now - gun;
  const redaksiya = yer && (!meta || son < gun + Math.floor(kecen / ara) * ara);
  // Pəncərənin əvvəlində 60/40 bölgüsündən geri qalan növü gözlə.
  // Vaxtın ikinci yarısında onluğun hər iki boş yeri istifadə oluna bilər.
  const azUstun = pay.az < Math.round((pay.az + pay.tesdiq + 1) * Q.TEZE_PAY);
  const sec = meta && kecen % ara < ara / 2;
  return { ...pay, gunluk, minimum, say, rezerv, hedd, yer, redaksiya, azUstun, reels, fasileSon,
    tezeYer:meta && yer && !gedirBuHesaba && pay.xeberYer,
    xeberYer:pay.xeberYer && (!sec || azUstun),
    tesdiqYer:pay.tesdiqYer && (!sec || !azUstun) };
}
// TikTok-un gələnlər qutusundakı qaralama açıq paylaşım deyil.
// Artıq təsdiq edilmiş montajı ayrıca çatdıranda ictimai 60/40
// bölgüsünü ikinci dəfə tətbiq etmirik. Hesabın fasiləsi və həddi qalır.
function qaralamaYeri(state, now, env, x) {
  return env.TIKTOK !== "0" && (x?.tesdiqli === true || x?.sahib === true) &&
    hesab(state, "tiktok", now).yer;
}
function plan(state, now, env, x = {}) {
  const adlar = hedefler(env, x._berpa ? x : {sahib:true, duration:x?.duration});
  const minimum = env.VIDEO_AZ_BOLGU === "minimum";
  const hesablar = Object.fromEntries(adlar.map(n => [n, hesab(state, n, now, minimum)]));
  const aciq = adlar.filter(n => n !== "telegram" && hesablar[n].redaksiya);
  const meta = n => n === "facebook" || n === "instagram";
  // Təzə xəbər 15 dəqiqəlik növbəsini gözləsə köhnələr. Seçimdə
  // boş yeri göstər, rezervdə ilk dərci və hesabın hədlərini yenidən yoxla.
  const derc = Date.parse(x.publishedAt);
  const tezeAz = payOf(x) === "az" && Q.tezePenceresinde(now-derc) &&
    Q.tezePenceresinde(now-(x._derc ?? derc));
  // Yalnız sabit 6/4 rejimində proqnoza altıncı yer lazımdır.
  // Saatlıq son yeri yalnız buraxılışdan əvvəlki 60 dəqiqədə qoru.
  const hava = env.HAVA_VIDEO === "1" && !Q.havadir(x);
  const gun = Q.baku(now+GUN).day;
  const kecmis = hava ? (state.posted || []).filter(p=>p.proqnoz===gun) : [];
  const yaxindir = hava && now >= require("./hava.cjs").basla(env,now)-SAAT;
  // Məsələn YouTube qəbzi gələndə Instagram üçün saxlanan yeri itirmə.
  const saxla = (n,teze) => {
    if (!hava || kecmis.some(p=>p.nets?.includes(n) || p.cehdVaxt?.[n] || p.proses || !p.havaQalan?.includes(n)) ||
        kecmis.filter(p=>p.hedefler?.includes(n)).length>=3) return false;
    const h=hesablar[n];
    return (!minimum && teze && h.az===Q.AZ_SAY-1 && h.tesdiq<Q.AZ_ONLUQ-Q.AZ_SAY) ||
      (yaxindir && h.say+h.rezerv>=h.hedd-1);
  };
  // Təkcə TikTok qaralaması üçün xəbər və ya hazır təsdiq sərf etmə.
  const redaksiya = nov => {
    // 7,5 dəqiqəlik üstünlük iki açıq hesabı ayırmasın. Hesablardan
    // biri bu növü seçibsə, digərində də saatlıq və onluq hədlərini yoxla.
    // Sahibin təsdiq etdiyi montaj artıq seçilib. Hər iki hesabda
    // yumşaq üstünlük xəbərdə olsa belə təsdiq yalnız YouTube-a getməsin.
    const hazir = nov === "tesdiqYer" && x.tesdiqli === true && !x.kino;
    // Xəbər və hava dörd dəqiqəyə köhnəlir. Namizəd hələ seçilməmiş
    // montaj planında da rezervdəki kimi bütün boş AZ yerlərini göstər.
    const teze = nov === "xeberYer";
    const secilib = hazir || teze || aciq.some(n => meta(n) && hesablar[n][nov]);
    const sigir = h => teze ? minimum || h.az < Q.AZ_SAY : h.tesdiq < Q.AZ_ONLUQ-Q.AZ_SAY;
    const nets = adlar.filter(n => !saxla(n,teze) && ((teze && tezeAz && hesablar[n].tezeYer) ||
      (aciq.includes(n) && (hesablar[n][nov] || (secilib && meta(n) && sigir(hesablar[n]))))));
    return nets.some(n => n !== "tiktok") ? nets : [];
  };
  const az = redaksiya("xeberYer");
  const diger = redaksiya("tesdiqYer");
  const sahib = adlar.filter(n => hesablar[n].yer);
  const ustun = diger.length && diger.every(n => hesablar[n].azUstun);
  // Seçimdən əvvəl yalnız imkan məlumdur. Konkret hədəflər ilk
  // dərc vaxtı yoxlanmış namizədin rezervində əlavə olunur.
  const xeberYer = !!az.length || (x.id == null && adlar.some(n => hesablar[n].tezeYer && !saxla(n,true)));
  return { hesablar, az, diger, sahib, xeberYer, tesdiqYer:!!diger.length, ustun };
}
// Səhnə təzə xəbər kimi 4 dəqiqəyə köhnəlmir. Hazır faylı saxla ki,
// günün iki yerindən biri sırf YouTube üçün sərf olunmasın. Meta
// fasiləsi olan və ya bağlanmış hesab digər hesabları saxlamır.
function kinoYeri(pay, now) {
  if (!pay.tesdiqYer) return false;
  const meta = ["facebook","instagram"].filter(n => pay.hesablar[n]?.fasileSon <= now);
  return !meta.length || meta.some(n => pay.diger.includes(n));
}
// Önbaxış sıxlığını qalan kino və tamaşa sayına görə tənzimlə. Əvvəldən verilmiş
// təsdiq və sahibin birbaşa əmri bu süzgəcdən keçmir.
function teklifYeri(state, now, env, pay = plan(state,now,env)) {
  if (env.KINO_VIDEO !== "1") return true;
  const gun = Q.gunBasi(now);
  const buGun = (state.kino || []).filter(k => k.t*1000 >= gun).length;
  const qalan = Math.max(0,Q.KINO_GUN - buGun);
  if (!qalan) return true;
  const gozleyen = (state.gozle || []).filter(g => !g.sahib && !g.yalnizTikTok && g.until > now && g.q?.qerar !== "redd").length;
  const meta = ["facebook","instagram"].map(n => pay.hesablar[n]).filter(h => h && h.fasileSon <= now);
  return meta.every(h => h.tesdiq + gozleyen + qalan < Q.AZ_ONLUQ - Q.AZ_SAY);
}
function hesabat(plan) {
  return Object.entries(plan.hesablar).filter(([ad]) => ad !== "telegram").map(([ad, h]) =>
    ad + " son 60 dəq " + h.say + "/" + h.hedd + (h.rezerv ? " (rezerv " + h.rezerv + ")" : "") +
    (ad === "facebook" ? " Reels və naməlum format (24 saat, rezerv daxil) " + h.reels : "") +
    (h.minimum ? " gün AZ " + h.gunluk.az + " digər " + h.gunluk.diger +
      " təsdiq " + h.gunluk.tesdiq + " şəxsi " + h.gunluk.sahib :
      " AZ " + h.az + "/" + Q.AZ_SAY + " digər " + h.tesdiq + "/" + (Q.AZ_ONLUQ-Q.AZ_SAY))
  ).join(", ");
}
module.exports = { hedefler, payOf, fbSehife, hesab, qaralamaYeri, plan, kinoYeri, teklifYeri, hesabat };
