"use strict";
// Hədd hər hesabın öz qəbzlərinə aiddir. Eyni montaj Facebook-da
// paylaşıla bilər, Instagram-ın növbəti yeri üçün təzə xəbər seçiləcək.
const Q = require("./qayda.cjs");
const VB = require("../video-blok.cjs");
const Nezaret = require("./nezaret.cjs");
const SAAT = 3600e3, GUN = 24 * SAAT;
// 31 dekabr: hər Meta hesabının öz son avtomatik dərci əsasdır.
// Şəxsi tapşırıq, imzalı təsdiq və sabit vaxtlı proqnoz bu saatı dəyişmir.
const META_ARA = 15 * 60000;
// YouTube dərc vaxtını bizim qəbzdən bir neçə saniyə fərqli yazır. Dolu
// saatın ilk yeri dərhal açılanda nəzarətçi 60 dəqiqədə altı video görürdü.
const YT_PAY = 2 * 60000;
const metadir = n => n === "facebook" || n === "instagram";
const ayri = (env,n) => env.VIDEO_META_REDAKSIYA==="1" && metadir(n);
// 2 yanvar: xəbərin öz 10 dəqiqəlik vaxtı var. Yalnız uyğun yerli
// xəbər və onun ilkin montaj planı redaksiya fasiləsini gözləmir.
const serbestXeber = (env,x) => env.VIDEO_META_SERBEST==="1" &&
  env.VIDEO_YERLI_XEBER==="1" && env.VIDEO_META_REDAKSIYA==="1" &&
  (x.id==null || x.yerliXeber===true) && require("./yerli-xeber.cjs").adi(x);
// Yalnız dərc sorğusundan ƏVVƏL bitdiyi təsdiqlənmiş həmin cəhd.
// Sonrakı yükləmə, cavabsız dərc və qəbz öz yerini saxlayır.
const bosaldi = (p,n) => p.pay==="sahib" && !!p.cehdVaxt?.[n] &&
  p.derceCatmadi?.[n]===p.cehdVaxt[n];
// Nəzarətçi qaydanı erkən götürə və ya qısalda bilər. Hər uğurlu oxunuş
// yalnız onun öz fasilələrini əvəz edir. Platformanın həddi jurnalda qalır.
function nezaretYenile(state, blok, now) {
  const evvel = state.nezaretFasile;
  if (evvel?.t > now) return [];
  Nezaret.yenile(state,blok,now);
  if (!blok) {
    state.nezaretFasile = {...evvel, t:now, bagli:true};
    return [];
  }
  const sonlar = VB.fasileler(blok,now);
  const daimi = VB.aktiv(blok,now).filter(b=>b.tip==="fasile" && b.sebeke && b.bitir==null).map(b=>b.sebeke);
  const kino = VB.aktiv(blok,now).filter(b=>b.tip==="kino").map(({tip,sebeke,bitir})=>({tip,sebeke,bitir}));
  state.nezaretFasile = {t:now, sonlar, daimi, kino, bagli:!!VB.umumiBlok(blok,now,true)};
  return Object.entries(sonlar).filter(([n,t]) => evvel?.sonlar?.[n] !== t);
}
function nezaretSonu(state,n,now) {
  const b = state?.nezaretFasile;
  // Təkrar yoxlama vaxtı icazə deyil. İşçi gecikəndə də daimi fasilə
  // və ya oxunmayan nəzarətçi yalnız yeni düzgün cavabla açıla bilər.
  return Math.max(b?.sonlar?.[n] || 0, b?.bagli || b?.daimi?.includes(n) ? now+120000 : 0);
}
function fasileSonu(state,n,now) {
  return Math.max(state?.fasileSon?.[n] || 0, nezaretSonu(state,n,now));
}
function gonderisBagli(state,n,x,now=Date.now()) {
  // Qaralama qutusunun yerli gözləməsini TikTok özü yenidən yoxlayır.
  const son = n==="tiktok" ? nezaretSonu(state,n,now) : fasileSonu(state,n,now);
  return son>now || !!(x?.kino && Nezaret.kinoBagli(state,n,now)) || !!Nezaret.sebeb(state,x,now);
}
function hedefler(env, x) {
  const adlar = [];
  if (env.VIDEO_FACEBOOK !== "0" && !(env.VIDEO_FB_UZUN === "0" && fbSehife(x))) adlar.push("facebook");
  if (env.INSTAGRAM !== "0" && env.VIDEO_INSTAGRAM !== "0") adlar.push("instagram");
  adlar.push("youtube");
  if (env.TIKTOK !== "0") adlar.push("tiktok");
  if (x.sahib) adlar.push("telegram");
  if (x._berpa) {
    if (!Q.berpa(x,env,!x.hash)) return [];
    return adlar.filter(n=>x._berpa.nets.includes(n) && !x._catib?.includes(n));
  }
  return adlar;
}
const payOf = x => x.sahib ? "sahib" : Q.azSayilir(x) && !x.tesdiqli ? "az" : "diger";
// Yalnız montajı 90 saniyədən uzun olan video /videos ünvanına gedir.
const fbSehife = x => Number(x?.duration) > Q.REELS_MAX_S;
function hesab(state, net, now, minimum = false, ayrica = false, serbest = false) {
  const hedd = Q.HEDD[net], posted = [];
  const gunluk = { az:0, diger:0, tesdiq:0, sahib:0 };
  const fb = net === "facebook", meta = fb || net === "instagram", gun = Q.gunBasi(now);
  const vaxtlar = [], xeberler = [], digerler = [];
  const pencere = SAAT + (net === "youtube" ? YT_PAY : 0);
  let say = 0, rezerv = 0, reels = 0, elave = 0;
  for (const p of state.posted || []) {
    const catdi = p.nets?.includes(net);
    const t = p.t * 1000;
    // Köhnə rezervlər bütün hesablara açılıb. Yeni rezerv yalnız seçilmiş
    // hədəfləri tutur. Qəti uğursuzluq başqa videonun yerini bağlamır.
    const prosesHedd = p.pay === "sahib" || p.nov === "sahib" ? Q.PROSES_SAHIB_MS : Q.PROSES_XEBER_MS;
    const gedir = p.proses && (!p.hedefler || p.hedefler.includes(net)) && now-t < prosesHedd;
    // Qaralama növbəsinə baxmaq yükləmə deyil. TikTok-da naməlum
    // yükləmənin yerini ayrıca şifrəli publish_id jurnalı qoruyur.
    const cehd = net === "tiktok" || bosaldi(p,net) ? 0 : p.cehdVaxt?.[net] || 0;
    const vaxt = catdi ? p.vaxt?.[net] || p.bitdi || t : gedir ? t : cehd;
    // Köhnə jurnalda format yazılmayıb. Təkrar cəhd, rezerv və cavabı
    // itən dərc də qəbz gələnə qədər yalnız bir yer tutur.
    if (fb && !p.fbSehife && vaxt && vaxt > now-GUN) reels++;
    const pay = Q.payNovu(p);
    const kenar = ayrica && Q.elavePaylasim(p, pay);
    if (vaxt && vaxt > now-pencere && kenar) {
      if (catdi) elave++;
    } else if (vaxt && vaxt > now-pencere) {
      if (catdi) say++;
      else rezerv++;
      vaxtlar.push(vaxt);
      // Hesabatda ancaq qəbz sayılır. Aktiv rezerv və naməlum nəticə
      // eyni hesaba paralel dərc göndərilməsinin qarşısını alır.
      if (ayrica && catdi) (pay==="az" ? xeberler : digerler).push(vaxt);
    }
    if ((catdi && vaxt >= gun) || (gedir && !catdi)) {
      // Gecə yarısını keçən montaj hələ yoldadırsa, yeni günün yerini də tut.
      // Hava 60%-ə daxildir. Təsdiq və şəxsi tapşırıq ayrıca sayılır.
      if (catdi && Object.hasOwn(gunluk,pay)) gunluk[pay]++;
      if (pay !== "az" && pay !== "diger") continue;
      posted.push({ t:Math.max(gun,vaxt) / 1000, pay, nets:p.nets, proses:p.proses });
    }
  }
  // Hesabın günü gecə yarısından əvvəlki rezervlə deyil, qəbzlə başlayır.
  posted.sort((a,b) => a.t - b.t);
  const pay = Q.bolgu({posted}, now, minimum);
  const fasileSon = fasileSonu(state,net,now);
  // Qəbzlər montaj sırasından fərqli gələ bilər. Əlavə göndərişlər
  // redaksiyanın son qəbzini və sürüşən saatını irəli çəkmir.
  vaxtlar.sort((a,b) => b-a);
  const son = vaxtlar[0] || 0;
  const ardicil = meta && ayrica;
  const saatYeri = Math.max(fasileSon, !ardicil && vaxtlar.length >= hedd ? vaxtlar[hedd-1]+pencere : 0);
  const novbeti = Math.max(saatYeri, meta && son ? son+META_ARA : 0);
  const yer = now >= novbeti;
  // Dərc sorğularını hər hesabın öz növbəsi ardıcıl icra edir.
  // Əvvəlki videonun qəbzi və ya başqa işin rezervi taymer yaratmır.
  const xeberVaxt = ardicil && !serbest ? novbeti : saatYeri;
  const digerVaxt = ardicil ? novbeti : Math.max(novbeti,...digerler.map(t=>t+SAAT));
  const ara = SAAT / hedd, kecen = now - gun;
  // Pəncərənin əvvəlində 60/40 bölgüsündən geri qalan növü gözlə.
  // Vaxtın ikinci yarısında onluğun hər iki boş yeri istifadə oluna bilər.
  const azUstun = pay.az < Math.round((pay.az + pay.tesdiq + 1) * Q.TEZE_PAY);
  // Növbə açıldıqdan sonra iki dəqiqə təzə xəbərə üstünlük ver.
  // Hazır kino varsa, əlavə 7,5 dəqiqəlik blok başlamasın.
  const sec = meta && (son ? now-son < META_ARA+120000 : kecen % ara < ara / 2);
  return { ...pay, gunluk, minimum, say, rezerv, hedd, yer, redaksiya:yer, azUstun, reels, fasileSon,
    novbeti, son, vaxtlar, ayrica, serbest, elave, xeberVaxt, xeberAciq:now>=xeberVaxt, digerVaxt, xeberSay:xeberler.length,
    xeberYer:pay.xeberYer && (!sec || azUstun),
    tesdiqYer:pay.tesdiqYer && (!sec || !azUstun) };
}
// Konteyner hazır olana qədər başqa dərcin gecikmiş qəbzi gələ bilər.
// Öz rezervini çıxar, digər videoların faktiki vaxtını yenidən oxu.
function xeberHeddi(state,net,x,env,now) {
  if (!ayri(env,net) || Q.elavePaylasim(x)) return false;
  if (serbestXeber(env,x)) return fasileSonu(state,net,now)>now;
  const posted=(state.posted||[]).filter(p=>!x.id || p.id!==String(x.id) || p.nets?.includes(net));
  return now < hesab({...state,posted},net,now,true,true).novbeti;
}
// İmzalı paket ilk göndərişdə və bərpada eyni yer qaydasına tabedir.
function sahibQutu(state,now,env) {
  const d = state.tiktok;
  if (!env.TIKTOK_MAX_DAY && d?.dolu && !d.emal && !d.statusXeta && !d.qutuFasilesi &&
      !d.fasilə && !d.saatSon && d.sonra===state.fasileSon?.tiktok && d.sonra>now) {
    // Yalnız qəbzlərə əsaslanan yerli gözləməni ayır. Saatlıq hədd,
    // rezervlər və TikTok-un öz cavabı yenə yoxlanır.
    return hesab({...state,fasileSon:{...state.fasileSon,tiktok:0}},"tiktok",now);
  }
  return hesab(state,"tiktok",now);
}
function sahibVaxti(state,n,now,env) {
  if (n==="tiktok") return sahibQutu(state,now,env).novbeti;
  return ayri(env,n) ? fasileSonu(state,n,now) : hesab(state,n,now).novbeti;
}
// TikTok-un gələnlər qutusundakı qaralama açıq paylaşım deyil.
// Artıq təsdiq edilmiş montajı ayrıca çatdıranda ictimai 60/40
// bölgüsünü ikinci dəfə tətbiq etmirik. Hesabın fasiləsi və həddi qalır.
function avtoQutuYeri(state,now,env) {
  const d=state.tiktok;
  if (env.TIKTOK==="0" || d?.emal || d?.statusXeta || d?.sahibYeri ||
      d?.saatSay>=Q.HEDD.tiktok-1 || d?.fasilə>now || d?.saatSon>now) return false;
  // Köhnə işçinin natamam halında əvvəlcə şifrəli jurnalı yenilə.
  if ((d?.dolu || d?.qutu>=4) && (env.TIKTOK_MAX_DAY || !Number.isInteger(d.saatSay))) return false;
  const h=sahibQutu(state,now,env);
  return h.yer && h.say + h.rezerv < h.hedd-1;
}
function qaralamaYeri(state, now, env, x) {
  if (x?.kino && Nezaret.kinoBagli(state,"tiktok",now)) return false;
  const hazir = state.posted?.findLast(p=>p.id===String(x?.id) && !p.capraz);
  const avto = x && Q.avtomatik(x) && hazir?.hash && hazir.hash===x.hash &&
    !hazir.nets.includes("tiktok") && hazir.nets.some(n=>["instagram","facebook","youtube"].includes(n));
  if (x?.tesdiqli || x?.sahib) return env.TIKTOK !== "0" && sahibQutu(state,now,env).yer;
  return Boolean(avto && avtoQutuYeri(state,now,env));
}
function plan(state, now, env, x = {}) {
  const adlar = hedefler(env, x._berpa ? x : {sahib:true, duration:x?.duration})
    .filter(n=>!x.kino || !Nezaret.kinoBagli(state,n,now));
  const minimum = env.VIDEO_AZ_BOLGU === "minimum";
  const serbest = serbestXeber(env,x);
  const hesablar = Object.fromEntries(adlar.map(n => [n, hesab(state, n, now, minimum,ayri(env,n),serbest && metadir(n))]));
  if (hesablar.tiktok && avtoQutuYeri(state,now,env)) hesablar.tiktok=sahibQutu(state,now,env);
  // Hazır şəxsi montajın növbəsini sonrakı rezerv tutmasın. Başqa
  // hesaba çatmış qəbz və tək TikTok qaralaması bu hesabı saxlamır.
  const gozleyen = n => (metadir(n) || n==="youtube") && state.gozle?.find(g => g.sahib &&
    g.until>now && g.t+6*SAAT>now && g.tekrar?.includes(n) &&
    state.posted?.some(p=>p.id===g.id && p.t===g.rezT && !p.nets?.includes(n) &&
      (n!=="youtube" || ((g.sonra<=now || g.id===String(x.id)) &&
        (p.sahibCehd || 0)===g.cehd && (!p.cehdVaxt?.[n] || bosaldi(p,n)))) &&
      !(bosaldi(p,n) && g.sonra>now)));
  const ilk = Object.fromEntries(adlar.map(n=>[n,gozleyen(n)]));
  const bos = adlar.filter(n => n !== "telegram" && (!ilk[n] || ayri(env,n)));
  const aciq = bos.filter(n => hesablar[n].yer);
  const elave = adlar.filter(n=>ayri(env,n) && hesablar[n].fasileSon<=now);
  // Yalnız sabit 6/4 rejimində proqnoza altıncı yer lazımdır.
  // Saatlıq son yeri yalnız buraxılışdan əvvəlki 60 dəqiqədə qoru.
  const hava = env.HAVA_VIDEO === "1" && !Q.havadir(x);
  const gun = Q.baku(now+GUN).day;
  const kecmis = hava ? (state.posted || []).filter(p=>p.proqnoz===gun) : [];
  const buraxilis = hava && require("./hava.cjs").basla(env,now);
  // Məsələn YouTube qəbzi gələndə Instagram üçün saxlanan yeri itirmə.
  const saxla = (n,teze) => {
    if (ayri(env,n)) return false;
    if (!hava || kecmis.some(p=>p.nets?.includes(n) || p.cehdVaxt?.[n] || p.proses || !p.havaQalan?.includes(n)) ||
        kecmis.filter(p=>p.hedefler?.includes(n)).length>=3) return false;
    const h=hesablar[n];
    return (!minimum && teze && h.az===Q.AZ_SAY-1 && h.tesdiq<Q.AZ_ONLUQ-Q.AZ_SAY) ||
      (metadir(n) && now < buraxilis && buraxilis-now <= META_ARA) ||
      (now >= buraxilis-SAAT && h.vaxtlar.filter(t=>t>Math.max(now,buraxilis)-SAAT).length>=h.hedd-1);
  };
  // Təkcə TikTok qaralaması üçün xəbər və ya hazır təsdiq sərf etmə.
  const redaksiya = nov => {
    // 7,5 dəqiqəlik üstünlük iki açıq hesabı ayırmasın. Hesablardan
    // biri bu növü seçibsə, digərində də saatlıq və onluq hədlərini yoxla.
    // Sahibin təsdiq etdiyi montaj artıq seçilib. Hər iki hesabda
    // yumşaq üstünlük xəbərdə olsa belə təsdiq yalnız YouTube-a getməsin.
    const hazir = nov === "tesdiqYer" && x.tesdiqli === true && !x.kino;
    // Xəbər və hava on dəqiqəyə köhnəlir. Namizəd hələ seçilməmiş
    // montaj planında da rezervdəki kimi bütün boş AZ yerlərini göstər.
    const teze = nov === "xeberYer";
    const secilib = hazir || teze || aciq.some(n => metadir(n) && hesablar[n][nov]);
    const sigir = h => teze ? minimum || h.az < Q.AZ_SAY : h.tesdiq < Q.AZ_ONLUQ-Q.AZ_SAY;
    const nets = (teze ? bos : aciq).filter(n => (n!=="tiktok" || hazir || avtoQutuYeri(state,now,env)) && now>=(teze ? hesablar[n].xeberVaxt : hesablar[n].digerVaxt) && !saxla(n,teze) &&
      (hesablar[n][nov] || (secilib && metadir(n) && sigir(hesablar[n]))));
    if (elave.length && (teze ? Q.havadir(x) : x.tesdiqli && x.botTesdiq))
      return adlar.filter(n=>elave.includes(n) || nets.includes(n));
    return nets.some(n => n !== "tiktok") ? nets : [];
  };
  const az = redaksiya("xeberYer");
  const diger = redaksiya("tesdiqYer");
  // Yalnız botun şəxsi əmri və imzalı düymə. Kanala bir-bir göndər,
  // Telegram-ın öz fasiləsini gözlə. Adi rezervlərin həddi dəyişmir.
  const bot = x.sahib === true && x.sahibBot === 1;
  const sahib = adlar.filter(n => (n==="telegram" && bot ? hesablar[n].fasileSon<=now :
    n==="tiktok" && x.sahib ? sahibQutu(state,now,env).yer :
    ayri(env,n) ? elave.includes(n) : hesablar[n].yer) && (!ilk[n] || ilk[n].id===String(x.id)) &&
    !(metadir(n) && now < buraxilis && saxla(n,false)));
  const ustun = diger.length && diger.every(n => hesablar[n].azUstun);
  // Açılışa qədər montajı qabaqcadan başlat. Hazır fayl üçün rezerv
  // yalnız növbə çatanda və ilk dərcin on dəqiqəsi bitməyibsə açılır.
  const meta = adlar.filter(n => metadir(n) && (!ilk[n] || ayri(env,n)) && !saxla(n,true) &&
    hesablar[n].fasileSon<=now && (minimum || hesablar[n].az<Q.AZ_SAY));
  const vaxtlar = meta.map(n => Math.max(now,hesablar[n].xeberVaxt)).sort((a,b)=>a-b);
  // Hər hesabın öz qəbzlərini və açılışını nəzərə al. Son dəqiqə yükləməyə qalır.
  const hazirla = x.id==null && !az.length && env.VIDEO_V2_MONTAJ==="1" && meta.some(n=>{
    const ara=hesablar[n].xeberVaxt-now;
    return ara<=180000 || (env.VIDEO_YERLI_XEBER==="1" && ara<=Q.montajQal(60000) &&
      require("./yerli-xeber.cjs").hesab(state.posted,now,n).qalan>0);
  });
  const xeberYer = !!az.length || (x.id == null && hazirla);
  const tesdiqYer=!!diger.length || (x.id==null && elave.length>0);
  return { hesablar, az, diger, sahib, xeberYer, metaVaxt:vaxtlar, tesdiqYer, ustun };
}
// Instagram və Facebook qəbzləri bir neçə saniyə fərqlənə bilər.
// On dəqiqənin son dəqiqəsini yükləməyə saxla. Vaxt azdırsa açıq
// hesabı o birinin növbəsinə görə gözlətmə.
function xeberGozlesin(pay, now, ilk) {
  const [a,b] = pay.metaVaxt;
  const son = ilk + Q.montajQal(60000);
  const vaxt = b-a <= 30000 && b<=son ? b : a;
  return vaxt>now && vaxt<=son;
}
// Səhnə təzə xəbər kimi 10 dəqiqəyə köhnəlmir. Hazır faylı saxla ki,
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
  // Təsdiq ayrıca gedir, önbaxış kino üçün ayrılan yeri tutmur.
  if (env.VIDEO_META_REDAKSIYA==="1") return true;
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
    ad + " son 60 dəq " + h.say + (h.serbest ? "" : "/" + h.hedd) + (h.rezerv ? " (rezerv " + h.rezerv + ")" : "") +
    (h.ayrica ? (h.serbest ? " fasiləsiz yerli xəbər " : " redaksiya, 15 dəq ara, xəbər ") + h.xeberSay + ", əlavə qəbz " + h.elave : "") +
    (ad === "facebook" ? " Reels və naməlum format (24 saat, rezerv daxil) " + h.reels : "") +
    (metadir(ad) ? (h.ayrica ? " xəbər" : "") +
      (h.xeberAciq ? " açıq" : " növbə " + new Date(h.xeberVaxt+4*SAAT).toISOString().slice(11,19)) : "") +
    (h.minimum ? " gün AZ " + h.gunluk.az + " digər " + h.gunluk.diger +
      " təsdiq " + h.gunluk.tesdiq + " şəxsi " + h.gunluk.sahib :
      " AZ " + h.az + "/" + Q.AZ_SAY + " digər " + h.tesdiq + "/" + (Q.AZ_ONLUQ-Q.AZ_SAY))
  ).join(", ");
}
module.exports = { serbestXeber, nezaretYenile, fasileSonu, gonderisBagli, avtoQutuYeri, hedefler, payOf, fbSehife, hesab, sahibVaxti, qaralamaYeri, plan, kinoYeri, teklifYeri, hesabat, xeberGozlesin, xeberHeddi };
