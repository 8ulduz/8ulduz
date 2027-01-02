"use strict";
// Filmin axtarışı ayrıca prosesdədir. Xəbər və sahibin növbəsi bu işi gözləmir.
const fs = require("node:fs"), path = require("node:path");
const Q = require("./qayda.cjs");
const fayl = dir => path.join(dir, "sahne", require("../video-menbe.cjs").FAYL);
const arxivId = s => typeof s === "string" && /^tg-[a-zA-Z0-9_]{1,64}\/[1-9]\d{0,9}$/.test(s) ? s : "";
let is = null, hazir = null, nisan = "";
// Əvvəlki seçim yalnız ilk 120 saniyəyə baxırdı. Yeni qayda
// əvvəllər montaja çatmayan uzun tamaşalara bir dəfə tətbiq edilir.
const KESIM = 2;
const DEQ = 60000;
// İlkin baxışın 180 saniyəsinə post, yükləmə, səs və kadr yoxlaması daxildir.
const {TG_FAYL_MS}=require("./tg-api.cjs");
const TG_BAXIS_MS=110000, TG_CAVAB_MS=2000;
function tgNetice(sebeb) {
  if (sebeb==="fayl böyükdür") return "boyuk";
  if (sebeb==="Telegram: vaxt bitdi") return "vaxt";
  if (sebeb==="diskdə yer çatmır") return "disk";
  if (sebeb==="fayl yarımçıqdır") return "natamam";
  if (sebeb==="Telegram postunun ilkin vaxtı uyğun gəlmir") return "tarix";
  if (sebeb==="Telegram fasilədədir" || sebeb==="Telegram: FloodWaitError") return "fasile";
  return "sebeke";
}
// Altı saatlıq fasilə yalnız dərcə aiddir. Son günlər tamaşa çıxmayıbsa
// mənbəni və nitqi ayrıca yoxla. Bu iş nə montaj, nə də rezerv yaradır.
function tamasaSinaq(state,now,env,vaxtiYoxla=true) {
  if (!env.YAZI_KES_FAYL || env.VIDEO_V2_MONTAJ!=="1" || env.VIDEO_YAZI==="0") return false;
  const son = state.kino?.reduce((a,b)=>!a || b.t>a.t ? b : a,null), t=state.montaj?.tamasa;
  if (!son || son.tamasa!==false || now<son.t*1000 || now-son.t*1000>=(Q.KINO_ARA_S-1800)*1000 ||
      state.kino.some(p=>p.tamasa && now-p.t*1000<86400e3)) return false;
  return !vaxtiYoxla || !(t?.sonra>now);
}
// Kataloq dəyişəndə demon işçini yeniləyir. Nişan kod versiyasından,
// sətirlərin sırasından və işçinin nömrəsindən asılı deyil.
function kataloqNisani() {
  if (!nisan) {
    const kat=require("../video-kino.cjs").siyahi();
    const sehneler=kat.sehneler.map(s=>JSON.stringify([id(s),s.ad,!!s.tamasa,!!s.uzun])).sort();
    nisan=require("node:crypto").createHash("sha256")
      .update(JSON.stringify([KESIM,kat.arxivKanallari.slice().sort(),sehneler])).digest("hex").slice(0,16);
  }
  return nisan;
}
// Montaja götürülmüş, amma rədd olunmuş səhnə bütün axtarışı
// yarım saat dayandırmasın. Eyni klip ayrıca bağlı qalır.
function yeniden(state,now,menbe,xeta) {
  if (Q.kinoYeri(state,now)) return;
  // Yalnız montaj işçisinin ilk texniki xətası. Nə dil və görüntü
  // rəddi, nə də göndəriş cəhdi bu yoldan yenidən açıla bilər.
  if (arxivId(menbe) && xeta?.qati===false && ["xidmet","limit","vaxt"].includes(xeta.xeta) &&
      state.cehd?.[menbe]===1 && !baglidir(state,menbe)) {
    (state.kinoTexniki ||= {})[menbe]=now+15*60e3;
  }
  if (!(state.kinoSonra > now)) return;
  const qebz = Math.max(0,...(state.kino || []).map(x=>Number(x.t)||0));
  const son = state.kinoXeta;
  const say = son && son.qebz===qebz && son.menbe===menbe && now-son.t<3600e3 ? Math.min(son.say+1,5) : 1;
  state.kinoXeta = {say,t:now,qebz,menbe};
  // Başqa hazır namizəd varsa, uğursuz işin fasiləsi ona keçmir.
  const basqa = menbe && state.montaj?.arxiv?.uygun>1;
  state.kinoSonra = basqa ? now : Math.min(state.kinoSonra,now+Math.min(30,3*2**(say-1))*60e3);
}
function baglidir(state,id) {
  return !!(Object.hasOwn(state.sahneIz || {},id) || state.emn?.[id] || state.posted?.some(p=>p.id===id) || state.evvel?.some(p=>p.id===id) || state.kino?.some(p=>p.id===id));
}
function texnikiNovbe(state,now) {
  for (const [id,t] of Object.entries(state.kinoTexniki || {})) {
    if (!arxivId(id) || !Number.isSafeInteger(t) || now-t>=86400e3 || state.cehd?.[id]!==1 ||
        baglidir(state,id) || state.baxildi?.[id]>t) {
      delete state.kinoTexniki[id];
      continue;
    }
    if (t<=now) return id;
  }
  return "";
}
// Yalnız həqiqətən montaja girmiş, dərc və təhlükəsizlik rəddi
// olmayan arxiv postları. Əvvəlki cəhdin vaxtı da dəyişməməlidir.
function dinlemeSirasi(state,now) {
  return Object.fromEntries(Object.entries(state.baxildi || {}).filter(([id,t])=>
    arxivId(id) && t>now && state.cehd?.[id]>0 && !state.emn?.[id] &&
    !state.kino?.some(k=>k.id===id) && !state.posted?.some(p=>p.id===id)));
}
function namized(state, now, dir, env, log) {
  if (env.KINO_VIDEO !== "1") return null;
  const { min, day } = Q.baku(now);
  // Onluqdakı dörd yer dolanda arxiv axtarışını dayandırma. Bir
  // orijinalı qabaqcadan hazır saxla. Dərc yerini yalnız həqiqətən
  // boşaldıqdan sonra götür. Gecə yarısınadək ikinci səhnəyə vaxt var.
  const yer = min>=9*60 && !Q.kinoYeri(state,now);
  // 09:00-dan və ikinci səhnənin altı saatlıq arasının bitməsindən
  // əvvəl faylı götür. Gözləyən səhnə başqa faylla əvəz olunmasın.
  const sonra = now + 20*60e3;
  const qabaq = env.VIDEO_V2_MONTAJ === "1" && min>=9*60-20 &&
    Q.baku(sonra).day === day && !Q.kinoYeri(state,sonra);
  if (hazir && !fs.existsSync(fayl(dir))) hazir=null;
  if (yer && hazir) {
    if (!Q.kinoYeri(state,now,hazir.film) && !baglidir(state,hazir.id) && !(state.baxildi?.[hazir.id]>now))
      return require("./ritm.cjs").plan(state,now,env).tesdiqYer ? hazir : null;
    goturuldu(hazir,state);
    state.kinoSonra=now;
  }
  // Əvvəlki işçinin boş arxiv üçün qoyduğu uzun gözləməni daşıma.
  // İşçi dəyişəndə də son ölçüdən ən azı on dəqiqə keçməlidir.
  const sonArxiv=state.montaj?.arxiv;
  const bosArxiv=(yer || qabaq) && !hazir && sonArxiv?.uygun===0 && now-sonArxiv.t>=10*60e3;
  const yenile = bosArxiv || !(now < state.arxivSonra);
  if (state.kinoEhtiyat && baglidir(state,state.kinoEhtiyat)) delete state.kinoEhtiyat;
  const montaj = require("./montaj.cjs");
  const ehtiyat = arxivId(state.kinoEhtiyat) || montaj.kinoQaytar(state,now) || texnikiNovbe(state,now);
  const yeniRey = env.YAZI_KES_FAYL && state.sesSirasi!==2 && state.montaj?.arxiv?.uygun!=null;
  // İlk keçiddə köhnə boş seçim və ya tarama da görünür. Yeni
  // səhnələrə dərhal bax, tam film üçün əvvəlki fasiləni saxla.
  const yeniKataloq = !ehtiyat && !yeniRey && now<state.kinoSonra &&
    (state.kinoKataloq || sonArxiv?.addim==="tapilmadi" || Number.isSafeInteger(sonArxiv?.yeni)) &&
    state.kinoKataloq!==kataloqNisani();
  const sec = (yer || qabaq) && !hazir && !(now < state.kinoBaslatSonra) &&
    (ehtiyat || yeniRey || yeniKataloq || !(now < state.kinoSonra)) && !montaj.kinoHazir();
  if (is) return null;
  const sinaq = !yer && !qabaq && !hazir && !montaj.kinoHazir() && tamasaSinaq(state,now,env);
  if (!(sec || yenile || sinaq)) return null;
  const dinle = sec && env.YAZI_KES_FAYL ? dinlemeSirasi(state,now) : {};
  state.montaj ||= {};
  const iz = sinaq ? state.montaj.tamasa = {t:now,addim:"sinaq",sonra:now+30*DEQ} :
    state.montaj.arxiv = {t:now, addim:sec ? "axtaris" : "tarama"};
  // Tarama nəticəsi gəlməyibsə, arxiv boş sayılmır. Tam filmin
  // növbəsi və məhdudiyyətləri dəyişmədən tarama ayrıca bərpa olunur.
  const yarimciq = () => {
    if (yenile && !Number.isSafeInteger(iz.yeni)) state.arxivSonra=now+10*60e3;
    if (sec) yeniden(state,Date.now());
    iz.addim="yarimciq";
    iz.novbeti=sinaq ? iz.sonra : sec ? state.kinoSonra : state.arxivSonra;
  };
  if (sec && !yeniKataloq) state.kinoSonra = now + (yer ? 30 : 5)*60e3;
  if (yenile) state.arxivSonra = now + 60*60e3;
  try {
    is = require("node:child_process").fork(__filename, [dir,sec ? "sec" : sinaq ? "sinaq" : "tara",yenile ? "yenile" : "",sec ? ehtiyat : "",sec && yeniKataloq ? "kataloq" : ""], {
      env: Object.fromEntries(Object.entries(env).filter(([n]) => !/TOKEN|SECRET|PASSWORD|^OPEN_METEO_API_KEY$|^TELEGRAM_API_|^R2_|^GH_|^FB_|^IG_|^TIKTOK_|^YOUTUBE_/.test(n))), execArgv: [], timeout: sec ? 320000 : sinaq ? 180000 : 35000, stdio: ["ignore","ignore","ignore","ipc"]
    });
  } catch {
    yarimciq();
    // Ehtiyatın nömrəsi itməsin və nasaz işçi hər dövrədə çağırılmasın.
    if (sec) state.kinoBaslatSonra=state.kinoSonra;
    log("v2 kino: arxiv işçisi başlamadı");
    return null;
  }
  // Təzə işçinin öz boş cavabı növbəti dövrədə köhnə keş kimi
  // görünməsin. Dəyişmiş kataloqu işarələmək üçün isə nəticə gözlə.
  if (!state.kinoKataloq && !yeniKataloq) state.kinoKataloq=kataloqNisani();
  if (sec) {
    delete state.kinoBaslatSonra;
    if (env.YAZI_KES_FAYL) state.sesSirasi=2;
    montaj.kinoQayitdi(state,ehtiyat,now);
    delete state.kinoEhtiyat;
    if (ehtiyat && state.kinoTexniki) delete state.kinoTexniki[ehtiyat];
  }
  const cari = is;
  const tg = require("./tg-api.cjs");
  const bot = !!(sec || sinaq) && tg.hazir(env);
  // Uşaq prosesdən nə ünvan, nə də fayl yolu qəbul edilir. Postu
  // əsas proses öz kataloqundan seçir. Açarlar yalnız botda qalır.
  const gorulen = new Set();
  let gedir = false;
  async function arxivFayli({tgPost:key,at,son}) {
    if (!arxivId(key)) return;
    const cavab=data=>{
      if (is===cari && cari.connected) cari.send({tgCavab:key,...data},()=>{});
    };
    if (!bot || gedir || gorulen.size>=3 || gorulen.has(key) ||
        !Number.isSafeInteger(at) || at<=0 || at>Date.now() || baglidir(state,key)) return cavab();
    const kat=require("../video-kino.cjs").siyahi();
    const s=kat.sehneler.find(s=>s.tamasa && id(s)===key && kat.arxivKanallari.includes(s.kanal));
    if (!s || !uygunAd(s.ad,state.kino || [],Date.now(),kat)) return cavab();
    gorulen.add(key);
    gedir=true;
    let tmp, iz, kod;
    const sil=()=>{
      try { if(tmp) fs.rmSync(tmp,{recursive:true,force:true}); }
      catch { log("v2 kino: müvəqqəti fayl təmizlənmədi"); }
    };
    try {
      tmp=fs.mkdtempSync(path.join(dir,"tg-tamasa-"));
      const link="https://t.me/"+s.kanal+"/"+s.post;
      const bas=Date.now();
      // İşçi artıq cavab gözləmirsə bot sessiyasını tutma. Gələn vaxt
      // həddi yalnız yerli limiti qısalda bilər.
      const bitir=Math.min(bas+TG_FAYL_MS,Number.isSafeInteger(son) ? son-TG_CAVAB_MS : Infinity);
      const r=await tg.arxiv({id:key,nov:"tg",_tgApi:true,_tgApiAt:at,link,url:link},
        {env,dir:tmp,qalan:()=>bitir-Date.now()});
      if (r.ok && is===cari && !baglidir(state,key)) iz=r.x._tgApiHash;
      kod=iz ? "alındı" : tgNetice(r.sebeb);
      log("v2 kino: Telegram arxivi "+key+" — "+kod+", "+(Date.now()-bas)+" ms");
      if (iz) cari.once("exit",sil);
    } finally {
      gedir=false;
      if (!iz) sil();
      cavab(iz ? {iz,tmp} : {kod});
    }
  }
  const kino = (state.kino || []).map(({id,film,t,tamasa}) => ({id,film,t,...(typeof tamasa === "boolean" ? {tamasa} : {})}));
  is.on("message", x => {
    if (is!==cari) return;
    if (x?.tgPost) { void arxivFayli(x).catch(()=>log("v2 kino: arxiv faylı alınmadı")); return; }
    if (x?.sebeb && ["postYox","uygunsuz","boyuk","natamam","sebeke","disk","tarix","fasile","olcu","sesYox","dialoq","vaxt","texniki","dil","nitq_yox","xidmet","qeyriMueyyen","uygun"].includes(x.sebeb)) {
      const say = iz.netice ||= {};
      say[x.sebeb]=(say[x.sebeb] || 0)+1;
    }
    if (sinaq) {
      if (Number.isSafeInteger(x?.yeni)) iz.yeni=x.yeni;
      if (Number.isSafeInteger(x?.tamasa)) iz.say=x.tamasa;
      if (x?.bitdi===true) {
        iz.addim="yoxlanildi";
        const id=arxivId(x.namized);
        if (id && !baglidir(state,id)) iz.namized=id;
        const ehtiyat=arxivId(x.ehtiyat);
        if (!iz.namized && ehtiyat && !baglidir(state,ehtiyat)) iz.ehtiyat=ehtiyat;
        iz.sonra=now+(iz.namized ? 360 : x.davam ? 10 : 60)*DEQ;
        if (!iz.namized && !x.davam) state.arxivSonra=Math.min(state.arxivSonra,now+10*DEQ);
        log("v2 kino: ilkin tamaşa yoxlaması, namizəd "+(iz.namized ? "var" : "yoxdur"));
      }
      return;
    }
    if (Number.isSafeInteger(x?.uygun) && Number.isSafeInteger(x.tamasa)) {
      if (sec) state.kinoKataloq=kataloqNisani();
      iz.uygun=x.uygun;
      iz.tamasa=x.tamasa;
      // Arxivdə yerli tamaşa qalmayıbsa növbəti səhifə üçün bir saat
      // gözləmə. Tam film, montaj və dərcin öz fasilələri qalır.
      if (!x.uygun || (!x.tamasa && !kino.some(k=>k.tamasa && Q.baku(k.t*1000).day===day)))
        state.arxivSonra=Math.min(state.arxivSonra,now+10*60e3);
    }
    if (Number.isSafeInteger(x?.yeni)) {
      iz.yeni=x.yeni;
      if (!sec && !hazir && !state.montaj.tamasa?.namized && tamasaSinaq(state,now,env,false)) {
        if (x.tamasaTapildi && state.montaj.tamasa) state.montaj.tamasa.sonra=now;
        else if (x.davamEt) state.arxivSonra=now+20*DEQ;
      }
      if (!sec && x.yeni>0 && (yer || qabaq) && !hazir) state.kinoSonra=now;
      if (!sec && x.davamEt && (yer || qabaq) && !hazir) state.arxivSonra=now+10*60e3;
    }
    if (x?.arxivQal) state.kinoSonra = Math.min(state.kinoSonra,now+120000);
    if (sec && x?.tamasaNovbe===true) {
      state.kinoSonra=Math.min(state.kinoSonra,now+2*DEQ);
      iz.tamasaNovbe=true;
    }
    if (["post","fayl","media","dil","yeniden","texniki","kesim","sesYox","olcu","vaxt","dialoq"].includes(x?.yoxlama)) {
      const say = iz.yoxlama ||= {};
      say[x.yoxlama]=(say[x.yoxlama] || 0)+1;
    }
    if (x?.film && x._kataloq) iz.addim = x.tamasa ? "tamasa" : "film";
    if (x?.jurnal) log("v2 kino: " + x.jurnal);
    if (x?.davam) state.kinoSonra = Math.min(state.kinoSonra,now + 10*60e3);
    if (sec && x?.film && x._kataloq) {
      if (sec) state.kinoKataloq=kataloqNisani();
      if (x._sesRey && x._tgSahne && dinle[x.id] &&
          dinlemeSirasi(state,now)[x.id]===dinle[x.id]) {
        delete state.baxildi[x.id];
        iz.yenidenDinle=true;
      }
      hazir = x;
      // Runner dəyişəndə iş qovluğu itir. Yalnız açıq postun nömrəsi
      // qalır, imzalı ünvan, video və yoxlama nəticəsi saxlanmır.
      if (x._tgSahne && arxivId(x.id)) state.kinoEhtiyat=x.id;
    }
  });
  // Proses heç başlamadıqda Node yalnız error qaytara bilər. Növbəni
  // aç, eyni prosesin gecikmiş exit hadisəsi yeni işi sıfırlamasın.
  const bitdi = code => {
    if (is !== cari) return;
    is = null;
    if (sec && yeniKataloq && !hazir && !Number.isSafeInteger(iz.uygun)) state.kinoBaslatSonra=now+3*60e3;
    const natamam = sinaq ? iz.addim!=="yoxlanildi" : sec ? code!==0 && !hazir : !Number.isSafeInteger(iz.yeni);
    if (natamam) yarimciq();
    else if (sec && !hazir) {
      iz.addim="tapilmadi";
      iz.novbeti=state.kinoSonra;
    }
    if (sec) log("v2 kino: " + (hazir ? "səhnə hazırdır" : "növbəti cəhd gözlənilir " + code));
  };
  is.on("error", () => { log("v2 kino: səhnə axtarışı alınmadı"); bitdi(1); });
  is.on("exit", bitdi);
  // Montaj, redaksiya rəddi, rezerv və ya dərc izi olan postun
  // fasiləsini kəsim yeniliyi açmır. Yalnız post nömrələri ötürülür.
  const kesim = sec && env.YAZI_KES_FAYL ? require("../video-kino.cjs").siyahi().sehneler
    .filter(s=>s.tamasa && s.uzun).map(id).filter(k=>!baglidir(state,k) &&
      !state.cehd?.[k] && !state.baxildi?.[k] && !state.evvel?.some(p=>p.id===k)) : [];
  const gozleyen = Q.kinoGozleyen(state);
  const ilkin=state.montaj.tamasa;
  const ustun=sec && now-ilkin?.t<86400e3 && arxivId(ilkin.namized || ilkin.ehtiyat);
  const bagli=(sec || sinaq) ? [...new Set([
    ...Object.keys(state.sahneIz || {}).filter(id=>!kino.some(k=>k.id===id)),
    ...Object.keys(state.emn || {}).filter(k=>state.emn[k]),
    ...[...(state.posted || []),...(state.evvel || [])].map(p=>p.id),
    ...Object.entries(state.baxildi || {}).filter(([k,t])=>t>now && !dinle[k]).map(([k])=>k)
  ].filter(arxivId))] : [];
  try { is.send(bot || sinaq || ustun || bagli.length || kesim.length || Object.keys(dinle).length || gozleyen.length ?
    {kino,dinle,kesim,gozleyen,ustun,bagli,...(bot && {bot:true})} : kino); }
  catch { bitdi(1); }
  return null;
}
function goturuldu(x,state,now) {
  if (hazir && x._kataloq === hazir._kataloq) hazir = null;
  if (state && state.kinoEhtiyat === x.id) delete state.kinoEhtiyat;
  // Öncədən yükləndiyi üçün ilk axtarışın vaxtı artıq bitmiş ola
  // bilər. Montaj faylı götürənə qədər yeni axtarış onu əzməsin.
  if (state && Number.isFinite(now)) state.kinoSonra = now + 30*60e3;
}
function gotur(x, dir, dest) {
  const src = fayl(dir);
  if (!x._kataloq || !fs.existsSync(src) || require("./qaralama.cjs").iz(src) !== x._kataloq) return { ok:false, sebeb:"səhnə dəyişib" };
  fs.copyFileSync(src, dest);
  return {ok:true};
}
const id = s => "tg-" + s.kanal + "/" + s.post;
const MAX_MENBE_S = 300, SEHIFE_SAY = 5;
const MOVZULAR = ["teletamaşa","televiziya tamaşası","teletamaşasından","tamaşasından","tamaşadan","filmindən",
  "teletamaşası","tamaşa","tamaşası","teletamaşadan","Azərbaycanfilm"];
function repertuar(kat,file=path.join(__dirname, "../../video-eserler.json")) {
  let j = {};
  try { j = JSON.parse(fs.readFileSync(file,"utf8")); } catch {}
  const tamasalar=Array.isArray(j?.tamasalar) ? j.tamasalar.slice() : [];
  for (const s of kat.sehneler || []) {
    if (!s.tamasa || !s.ad) continue;
    const uygun=tamasalar.filter(e=>Q.kinoAcar(e.ad)===Q.kinoAcar(s.ad));
    if (!uygun.length || (s.il && uygun.every(e=>e.il && Number(e.il)!==Number(s.il))))
      tamasalar.push({ad:s.ad,...(s.il && {il:s.il})});
  }
  return {filmler:Array.isArray(j?.filmler) && j.filmler.length ? j.filmler : kat.filmler,
    tamasalar};
}
function qadagalar(kat,kino,now) {
  const K = require("../video-kino.cjs"), gun = K.options().filmGun;
  const adlar = new Set([...kat.qadagan,...kat.yumor].map(Q.kinoAcar));
  for (const f of kat.filmler) if (K.qadaganmi(kat,f)) adlar.add(Q.kinoAcar(f.ad));
  for (const x of kino || []) if (now - x.t*1000 < gun*86400e3) adlar.add(Q.kinoAcar(x.film));
  return adlar;
}
function uygunAd(ad, kino, now, kat = require("../video-kino.cjs").siyahi()) {
  const acar = Q.kinoAcar(ad);
  return !!acar && !qadagalar(kat,kino,now).has(acar);
}
// Filmin adı ifaçının mahnısında, xəbərdə və ya səhnənin sonradan
// canlandırılmasında da çəkilir. Bunlar əsərin öz dialoqu deyil.
function kenarMetn(s) {
  if (/(?:^|[^\p{L}])(?:[iİ]fa edir|[iİ]façı|bəstəkar)\s*[:–—-]/iu.test(s) &&
      !/rollarda|quruluşçu rejissor/iu.test(s)) return true;
  return /treyler|anons|müsahibə|premyera|qala nümayiş|çəkiliş meydan|səhnəarxası|süni intellekt|yenidən canlandırıl|cizgi film|animasiya film|(?:^|[^\p{L}])(?:mahnı|nəğmə|soundtrack|saundtrek|videoklip|konsert)\p{L}*|(?:film|tamaşa)(?:inin|in|nın|sının)\s+musiqisi/iu.test(s);
}
// «Ad» filmindən, «Ad» – 1982-ci ildə ... tamaşası və ya
// «... tamaşalarından biri olan “Ad”». Bir neçə ada aid qeyri-müəyyən mətn keçmir.
function eser(text, siyahi) {
  const s = String(text || "").slice(0,600);
  if (kenarMetn(s)) return null;
  const adlar = [...s.matchAll(/[«“"]([^"«»“”\n]{2,80})[»”"]/gu)];
  // Bəzi arxivlərdə səhnənin adı dırnaqsız yazılır və ya ancaq
  // buraxılış ili göstərilir. Adla yanaşı növ və ya il də uyğun olmalıdır.
  if (siyahi && adlar.length<=1) {
    const il = s.match(/^\s*[«“"]([^"«»“”\n]{2,80})[»”"]\s*[-–—:]?\s*\(?(19\d{2})(?!\d)/u);
    const nov = !adlar.length && s.match(/^\s*(.{2,80}?)\s+((?:kino)?film(?:indən|dən)|(?:tele[- ]?)?tamaşa(?:sından|dan))(?!\p{L})/iu);
    if (il || nov) {
      const norm = require("../video-kino.cjs").normal;
      const ad = norm((il || nov)[1]);
      if (nov && /(?:^|[^\p{L}])(?:(?:kino)?film|(?:tele[- ]?)?tamaşa)(?!çı)/iu.test(s.slice(nov[0].length))) return null;
      const uygun = [];
      for (const tamasa of [false,true]) {
        if (nov && tamasa!==/tamaşa/iu.test(nov[2])) continue;
        for (const e of siyahi[tamasa ? "tamasalar" : "filmler"] || []) {
          if (ad && norm(e.ad)===ad && (!il || Number(e.il)===Number(il[2]))) uygun.push({ad:e.ad,tamasa});
        }
      }
      if (uygun.length===1) return uygun[0];
      if (uygun.length>1) return null;
    }
  }
  const adli = adlar.filter(m => /^\s*(?:(?:adlı|televiziya|teatr|bədii|komediya|musiqili)\s+)*(?:kinofilm|film|(?:tele[- ]?)?tamaşa)\p{L}*/iu.test(s.slice(m.index + m[0].length)));
  const illi = adlar.filter(m => /^\s*[-–—:]?\s*\(?19\d{2}(?!\d)/u.test(s.slice(m.index+m[0].length)));
  const adlarBir = new Map();
  for (const m of adli.length ? adli : illi.length ? illi : adlar)
    adlarBir.set(require("../video-kino.cjs").normal(m[1]),m);
  const secim = [...adlarBir.values()];
  if (secim.length !== 1) return null;
  const ad = Q.kinoBasliq(secim[0][1]);
  if (!/\p{L}/u.test(ad) || /[^\p{Script=Latin}\p{N}\p{P}\p{Zs}]/u.test(ad) || /https?|@|www\./iu.test(ad)) return null;
  const qalan = s.replace(secim[0][0]," ");
  const tamasa = /(?:^|[^\p{L}])(?:tele[- ]?)?tamaşa(?!çı)\p{L}*/iu.test(qalan);
  if (!tamasa && !/(?:^|[^\p{L}])(?:kino)?film\p{L}*/iu.test(qalan)) return null;
  // Kataloqda olmayan əsərə ayrıca səhnə və ya yerli ekranlaşdırma
  // göstəricisi lazımdır. Məsələn, “şəhərində tamaşa, tamaşanın adı...”
  // tipli tədbir xəbəri əsərin öz videosu deyil.
  if (siyahi && !(siyahi[tamasa ? "tamasalar" : "filmler"] || []).some(e=>Q.kinoAcar(e.ad)===Q.kinoAcar(ad)) &&
      !/(?:kino)?film(?:indən|dən)|(?:tele[- ]?)?tamaşa(?:sından|dan)|azərbaycan(?:film| televiziyası| kinosu)|aztv|televiziya tamaşa|teletamaşa/iu.test(qalan)) return null;
  return {ad,tamasa};
}
function kanallar(kat) {
  const adlar = new Set([...(kat.arxivKanallari || []), ...kat.sehneler.map(s=>s.kanal)]);
  const etibarli = require("../video-kanal.cjs").menbeler().telegram;
  return [...adlar].map(ad=>etibarli.find(m=>m.kanal===ad)).filter(Boolean);
}
// Əsas arxiv tükənəndə yalnız saytın təsdiqlənmiş aktiv kanallarına
// baxılır. Ad repertuardan, mətn tamaşanın özündən fraqment olmalıdır.
function ehtiyatKanallar(kat,list) {
  if (!kat.arxivKanallari?.length || !kat.eserler?.tamasalar?.length || !kat.sehneler.some(s=>s.tamasa)) return [];
  const esas=new Set(list.map(m=>m.kanal));
  return require("../video-kanal.cjs").menbeler().telegram.filter(m=>!esas.has(m.kanal));
}
function tamasaFraqmenti(x,p,kat) {
  return x?.tamasa && kat.eserler.tamasalar.some(e=>Q.kinoAcar(e.ad)===Q.kinoAcar(x.ad)) &&
    /(?:^|[^\p{L}])(?:tele[- ]?)?tamaşa(?:sından|dan)(?!\p{L})/iu.test(p.text) &&
    !/xəbər|reportaj|mərasim|reklam|müsabiqə|biletlər|tamaşaçı|təqdimat|məşq|səhnələşdir|qastrol|konsert|musiqi/iu.test(p.text);
}
const vaxtli = (f,son,limit=15000) => (url,opts) => {
  const t=AbortSignal.timeout(Math.max(1,Math.min(limit,son-Date.now())));
  return f(url,{...opts,redirect:"error",signal:opts?.signal ? AbortSignal.any([t,opts.signal]) : t});
};
async function sehife(m, endir, sorgu="") {
  const VK = require("../video-kanal.cjs");
  const info = VK.tgKanal(await VK.oxu("https://t.me/s/"+m.kanal+sorgu,endir));
  return VK.bizimdir(info,m) ? info.postlar.filter(p=>p.kanal===m.kanal) : null;
}
function postUygun(p,now,api=false) {
  return (p?.video || api) && !p.fwd && p.at && p.at <= now && p.dur >= require("../video-kino.cjs").MIN_S &&
    p.dur <= MAX_MENBE_S && !require("../video-kanal.cjs").muxalifetMetn([p.text,...p.links].join(" "));
}
// Kanalın ilkin siyahıda səhnəsi olmasa da taranır. URL-lər və video
// faylları keşə düşmür. Seçilən anda ünvan və mətn yenidən yoxlanır.
async function tara({state,kat,now=Date.now(),f=globalThis.fetch,saxla=()=>{}}) {
  const list = kanallar(kat);
  if (!list.length) return 0;
  // Mədəniyyət arxivinin ardıcıl taraması davam edir. Süjetləri
  // qarışıq olan təsdiqli xəbər kanallarında yalnız əsər axtarılır.
  const esas = list.filter(m=>kat.arxivKanallari?.includes(m.kanal));
  const elave = esas.length ? list.filter(m=>!esas.includes(m)) : [];
  const arxivler = esas.length ? esas : list;
  const m = arxivler[(state.kanalNo || 0)%arxivler.length];
  state.kanalNo = (state.kanalNo || 0)+1;
  const evvel = (state.evvel ||= {}), tapilan = (state.tapilan ||= {}), movzu = (state.movzu ||= {});
  const son = Date.now()+25000, endir = vaxtli(f,son);
  const qadagan = qadagalar(kat,[],now);
  let say = 0, sorgular = 0;
  const oxu = async (sorgu,kanal=m) => {
    if (Date.now() >= son || sorgular>=4+SEHIFE_SAY) return null;
    sorgular++;
    const posts = await sehife(kanal,endir,sorgu);
    if (!posts) return null;
    for (const p of posts) {
      const x = eser(p.text,kat.eserler);
      if (!x || qadagan.has(Q.kinoAcar(x.ad)) || !postUygun(p,now)) continue;
      if (!list.includes(kanal) && !tamasaFraqmenti(x,p,kat)) continue;
      const row = {kanal:kanal.kanal,post:p.id,...x,uzun:p.dur>Q.KINO_MAX_S};
      if (!tapilan[id(row)]) say++;
      tapilan[id(row)] = row;
    }
    return posts;
  };
  const n = movzu[m.kanal] || 0;
  // Hər axtarış öz səhifəsindən davam edir. İlk səhifənin eyni
  // videoları köhnə tamaşaların qarşısını kəsməsin. Keşdə yalnız
  // kataloq açarı və post nömrəsi qalır, müvəqqəti ünvan saxlanmır.
  const sira = (state.axtaris ||= {})[m.kanal] ||= {};
  sira.tamasalar ??= n;
  sira.filmler ??= n;
  const axtar = async (acar,ad,kanal=m) => {
    const yer = kanal===m ? sira : ((state.axtaris[kanal.kanal] ||= {}).sorgu ||= {});
    const once = yer[acar];
    const rows = await oxu("?q="+encodeURIComponent(ad)+(once ? "&before="+once : ""),kanal);
    if (!rows) return;
    const sonId = Math.min(...rows.map(p=>Number(p.id)));
    if (Number.isSafeInteger(sonId) && sonId>1 && (!once || sonId<once)) yer[acar]=sonId;
    else delete yer[acar];
  };
  const yoxlanan = new Set();
  const adla = async bolme => {
    const eserler = kat.eserler?.[bolme] || [];
    if (!eserler.length) return;
    const i = sira[bolme] % eserler.length, ad = eserler[i]?.ad;
    if (!ad || yoxlanan.has(ad) || Date.now()>=son || sorgular>=4+SEHIFE_SAY) return;
    yoxlanan.add(ad);
    sira[bolme]++;
    await axtar(bolme+i,ad);
  };
  // Hər əlavə mənbə və axtarış öz səhifəsində qalır. Ümumi 9 sorğu
  // büdcəsində zəif arxivə iki, normal vaxtda bir sorğu ayır. İlk
  // kanalın gecikməsi digərlərinin sorğusuna mane olmasın.
  const sozler=["filmindən","teletamaşasından","tamaşasından","filmdən","tamaşadan"];
  const sehifeler=[oxu("")];
  for (let j=0;j<Math.min(elave.length,state.tamasaAxtar ? 2 : 1) && Date.now()<son;j++) {
    const no=state.elaveNo || 0;
    state.elaveNo=no+1;
    const kanal=elave[no%elave.length], ad=sozler[Math.floor(no/elave.length)%sozler.length];
    sehifeler.push(axtar(ad,ad,kanal));
  }
  const [yeni]=await Promise.all(sehifeler);
  if (state.tamasaAxtar && Date.now()<son) {
    // Eyni doqquz sorğu daxilində kanalları və ifadələri növbə ilə dəyiş.
    const diger=ehtiyatKanallar(kat,list);
    if (diger.length) {
      const no=state.tamasaKanalNo || 0;
      state.tamasaKanalNo=no+1;
      const soz=["teletamaşasından","tamaşasından","tamaşadan","teletamaşadan"][Math.floor(no/diger.length)%4];
      await axtar(soz,soz,diger[no%diger.length]);
    }
  }
  const i=n%MOVZULAR.length;
  await axtar("movzu"+i,MOVZULAR[i]);
  await adla("tamasalar");
  await adla("filmler");
  movzu[m.kanal] = n+1;
  let once = evvel[m.kanal] ?? Math.min(...(yeni || []).map(p=>Number(p.id)));
  // Səhnə tükənəndə də ardıcıl tarama irəliləyir. Qalan sorğuları
  // əlavə əsərlərə ayır. Hər taramada əvvəlki 9 sorğu və 25 s həddi qalır.
  const sayHedd = state.tamasaAxtar ? 2 : SEHIFE_SAY;
  for (let i=0;i<sayHedd && Number.isFinite(once) && once>1;i++) {
    const kohne = await oxu("?before="+once) || [];
    const davam = Math.min(...kohne.map(p=>Number(p.id)));
    if (davam >= once) break; // şəbəkə xətasında yer itmir
    evvel[m.kanal] = once = davam;
  }
  for (const bolme of ["tamasalar","tamasalar","filmler","tamasalar","filmler"]) await adla(bolme);
  saxla();
  return say;
}
function tamasaLazim({kino,kat,state,now}) {
  const gun = Q.baku(now).day;
  return !kino.some(k => Q.baku(k.t*1000).day===gun &&
    (k.tamasa ?? state.tapilan?.[k.id]?.tamasa ?? kat.sehneler.some(s=>s.tamasa && id(s)===k.id)));
}
// Uzun səhnənin təbii danışıq fasiləsində bitən Azərbaycan dilində hissəsi.
// Kəsilmiş faylın da səsi, kadrları, adı və dili montajdan əvvəl yoxlanır.
function qisaSahne(dest,media) {
  if (media.duration<=Q.KINO_MAX_S) return true;
  const K = require("../video-kino.cjs");
  // Başda musiqi və titrlər ola bilər. İlk dəqiqəyə bağlanma.
  // Kəsilmiş dialoqun dili və kadrları ayrıca təsdiqlənəcək.
  const y = require("./kino-dil.cjs").namized(dest,{audio:media.audio,duration:media.duration,env:{...process.env,YAZI_SANIYE:"120"},yaz:require("./altyazi.cjs").yaz});
  if (!y) return y===undefined ? null : false;
  const h = K.hisseler(y,media.duration);
  const kes = y.yalniz_dil ? K.fasileSec(y,media.duration) : K.shortsKesim(h,media.duration);
  if (!kes?.s || (!y.yalniz_dil && !h.some(a=>a.s<=kes.s && a.s>=kes.s-0.51 && /[.!?…]["»”')]?$/u.test(a.m)))) return false;
  const qisa = dest+".qisa.mp4";
  const bas = y.yalniz_dil ? kes.b : 0;
  if (K.sahneKes(dest,bas,kes.s,qisa)) return null;
  const yeni = require("./media.cjs").probe(qisa);
  if (!yeni) return null;
  if (!yeni.audio || yeni.duration < K.MIN_S || yeni.duration > Q.KINO_MAX_S || Math.abs(yeni.duration-(kes.s-bas))>1) return false;
  fs.renameSync(qisa,dest);
  return true;
}
// Təsdiqli kanalın səhifəsində iri videonun yalnız müddəti görünə bilər.
function botFayli(p,dest,ms) {
  return new Promise(resolve=>{
    const key="tg-"+p.post;
    const son=r=>{
      clearTimeout(timer);
      process.off("message",qebul);
      resolve(r);
    };
    function qebul(r) {
      if (r?.tgCavab!==key) return;
      if (!r.tmp || !r.iz) return son({ok:false,kod:r.kod});
      try {
        son(require("./tg-api.cjs").gotur({id:key,nov:"tg",_tgApi:true,_tgApiHash:r.iz,
          link:p.link,url:p.link},r.tmp,dest));
      } catch { son(null); }
    }
    const gozle=Math.max(1,Math.min(ms,TG_FAYL_MS+TG_CAVAB_MS));
    const timer=setTimeout(()=>son({ok:false,kod:"vaxt"}),gozle);
    process.on("message",qebul);
    try { process.send({tgPost:key,at:p.at,son:Date.now()+gozle},err=>{if(err) son(null);}); }
    catch { son(null); }
  });
}
async function arxiv({state,kino,dir,tgAl,now=Date.now(),f=globalThis.fetch,kat,saxla=()=>{},ehtiyat="",hesabat=()=>{},dinle={},kesim=[],
  gozleyen=[],bagli=[],ustun="",netice=()=>{},yalnizTamasa=false,dinleIlkin,ilkinCehd}) {
  const K = require("../video-kino.cjs"), MD = require("./media.cjs");
  const list = kanallar(kat), iz = (state.arxiv ||= {}), bas=Date.now();
  let son=bas+45000;
  const diger=ehtiyatKanallar(kat,list);
  const endir = (...args)=>vaxtli(f,son)(...args), fasilə = (state.arxivFasile ||= {});
  for (const k of kino) if (/^tg-/.test(k.id)) iz[k.id] = -1;
  const qadagan = qadagalar(kat,kino,now), tamasa = tamasaLazim({state,kat,kino,now});
  const kecme=new Set([...bagli,...gozleyen.map(g=>g.id)]);
  for (const g of gozleyen) if (g.film) qadagan.add(Q.kinoAcar(g.film));
  const gun = Q.baku(now).day;
  const pool = new Map(Object.entries(state.tapilan || {}));
  for (const s of kat.sehneler) pool.set(id(s),{...pool.get(id(s)),...s});
  const taninan = ["filmler","tamasalar"].map(b=>new Set((kat.eserler?.[b] || []).map(e=>Q.kinoAcar(e.ad))));
  const kataloq = new Set(kat.sehneler.map(id));
  const sira = [];
  for (const s of pool.values()) {
    if (kecme.has(id(s)) || (yalnizTamasa && !s.tamasa)) continue;
    // Yenidən götürmək yalnız kataloqda qalan, hələ montaja verilməmiş
    // posta aiddir. Kanal, post, ad, fayl və səs yenə yoxlanır.
    const berpa = id(s) === arxivId(ehtiyat);
    const bagli = now - (iz[id(s)] || 0) < 86400e3;
    const sesRey = !berpa && bagli && iz[id(s)]>0 && dinle[id(s)]>now && state.sesRey?.[id(s)]!==2;
    const yeniKesim = !berpa && bagli && iz[id(s)]>0 && iz[id(s)]<=now &&
      s.tamasa && s.uzun && kataloq.has(id(s)) && kesim.includes(id(s)) &&
      !(state.kesim?.[id(s)]>=KESIM);
    if (fasilə[id(s)]>now || iz[id(s)]===-1 || (!berpa && bagli && !sesRey && !yeniKesim) || qadagan.has(Q.kinoAcar(s.ad))) continue;
    const m = list.find(x=>x.kanal===s.kanal) || (s.tamasa && diger.find(x=>x.kanal===s.kanal));
    if (!m || !/^[1-9]\d{0,9}$/.test(s.post)) continue;
    // Dünən yoxlanmış tamaşa yüzlərlə yeni filmin arxasında qalmasın.
    // Eyni növdə hələ sınanmayan, sonra ən çox gözləyən gəlir.
    const sonCehd = Math.max(iz[id(s)] || 0,fasilə[id(s)] || 0);
    const yerli = kataloq.has(id(s)) || taninan[s.tamasa ? 1 : 0].has(Q.kinoAcar(s.ad));
    const novBal = Boolean(s.tamasa)===tamasa ? 0 : 12;
    const bal = novBal + (berpa ? -2 : id(s)===ustun && s.tamasa ? -1 :
      (sonCehd ? 4 : 0) + (yerli ? 0 : 2) + (s.uzun ? 1 : 0));
    const siraNo = require("node:crypto").createHash("sha256").update(gun+"|"+id(s)).digest().readUInt32BE();
    sira.push({s,m,bal,siraNo,sonCehd,sesRey,yeniKesim});
  }
  sira.sort((a,b)=>a.bal-b.bal || a.sonCehd-b.sonCehd || a.siraNo-b.siraNo);
  const tamasaSay = sira.filter(a=>a.s.tamasa).length;
  state.tamasaAxtar = !sira.length || (tamasa && !tamasaSay);
  hesabat({uygun:sira.length,tamasa:tamasaSay});
  let cehd=0;
  for (const {s,m,sesRey,yeniKesim} of sira.slice(0,3)) {
    if (Date.now() >= son || (son>bas+45000 && son-Date.now()<35000)) break;
    cehd++;
    ilkinCehd?.(id(s));
    if (yeniKesim) hesabat({yoxlama:"kesim"});
    // Müvəqqəti şəbəkə xətasında imzalı ünvanı 15 dəqiqədən
    // sonra yenilə. Hələ sınanmamış digər səhnələr öndə qalır.
    fasilə[id(s)] = now + 15*60e3;
    saxla();
    hesabat({yoxlama:"post"});
    const p = (await sehife(m,endir,"?before="+(Number(s.post)+1)))?.find(x=>x.id===String(s.post));
    const api=!!(p && !p.video && tgAl && s.tamasa && kataloq.has(id(s)) &&
      kat.arxivKanallari?.includes(m.kanal) && "tg-"+p.post===id(s) && require("./tg-api.cjs").uygun(p));
    if (!p || (!p.video && !api)) { netice("postYox"); continue; }
    if (!postUygun(p,now,api) || !(" "+K.normal(p.text)+" ").includes(" "+K.normal(s.ad)+" ")) {
      netice("uygunsuz");
      continue;
    }
    const x = eser(p.text,kat.eserler);
    if (kenarMetn(p.text) || (!list.includes(m) && !tamasaFraqmenti(x,p,kat)) || (!x && !kataloq.has(id(s))) ||
        (x && (K.normal(x.ad)!==K.normal(s.ad) || x.tamasa!==Boolean(s.tamasa)))) {
      // Yeni qaydaya uyğun olmayan köhnə keş hər 15 dəqiqə geri qayıtmasın.
      netice("uygunsuz");
      iz[id(s)]=now;
      if (s.tamasa && s.uzun) (state.kesim ||= {})[id(s)]=KESIM;
      delete fasilə[id(s)];
      saxla();
      continue;
    }
    const dest = fayl(dir);
    fs.mkdirSync(path.dirname(dest),{recursive:true});
    hesabat({yoxlama:"fayl"});
    const uzun=Boolean(s.tamasa && p.dur>Q.KINO_MAX_S);
    // Botun birinci iri faylı bütün 45 saniyəni tuta bilər. Digər
    // mənbələrin vaxtını yalnız təsdiqlənmiş arxiv faylı üçün genişləndir.
    if (api) son=bas+TG_BAXIS_MS;
    const yuk=api ? await tgAl(p,dest,son-Date.now()) : await MD.endir(p.video,dest,uzun ? vaxtli(f,son,35000) : endir,undefined,false,{tamasaArxivi:uzun}).catch(()=>null);
    if (!yuk?.ok) {
      netice(api && yuk?.kod ? yuk.kod : yuk?.sebeb==="fayl böyükdür" ? "boyuk" : /natamam|boşdur/.test(yuk?.sebeb) ? "natamam" : "sebeke");
      continue;
    }
    const baxilib = state.sesRey?.[id(s)] === true;
    hesabat({yoxlama:"media"});
    const media = MD.probe(dest);
    const uygun = media && media.audio && media.width && media.height >= K.options().minH &&
      media.duration >= K.MIN_S && media.duration <= MAX_MENBE_S && Math.abs(p.dur-media.duration)<=2 &&
      qisaSahne(dest,media);
    // ffprobe, dil xidməti və ya kəsim yarımçıq qalıbsa bir dəfə
    // məhz bu postu yenidən oxu. Aşkar keyfiyyət və dil rəddi qətidir.
    if (uygun==null && !sesRey && !state.mediaXeta?.[id(s)]) {
      (state.mediaXeta ||= {})[id(s)]=now;
      netice("texniki");
      hesabat({yoxlama:"texniki"});
      saxla();
      continue;
    }
    if (state.mediaXeta) delete state.mediaXeta[id(s)];
    if (s.tamasa && s.uzun) (state.kesim ||= {})[id(s)]=KESIM;
    if (!uygun) {
      const sebeb=uygun==null ? "texniki" : !media.audio ? "sesYox" :
        !media.width || !(media.height>=K.options().minH) ? "olcu" :
        !(media.duration>=K.MIN_S && media.duration<=MAX_MENBE_S && Math.abs(p.dur-media.duration)<=2) ? "vaxt" : "dialoq";
      netice(sebeb);
      if (media) hesabat({yoxlama:sebeb});
    }
    delete fasilə[id(s)];
    (state.sesRey ||= {})[id(s)]=2;
    if (!sesRey) iz[id(s)] = now;
    saxla();
    if (!uygun) continue;
    if (dinleIlkin && !dinleIlkin(dest,id(s))) continue;
    if (sesRey) {
      const D=require("./kino-dil.cjs");
      hesabat({yoxlama:"dil"});
      if (D.kohneRey(dest)) {
        if (baxilib) { netice("dil"); continue; }
      } else {
        hesabat({yoxlama:"yeniden"});
        if (!D.yenidenOlc(dest)) { netice("dil"); continue; }
      }
    }
    return {id:id(s),...(sesRey && {_sesRey:true}),kino:true,film:s.ad,tamasa:Boolean(s.tamasa),nov:"tg",m:"kino",kanal:m.kanal,source:m.ad,sayt:m.sayt,
      title:s.ad,text:p.text.slice(0,600),link:p.link,sourceUrl:p.link,publishedAt:new Date(p.at).toISOString(),
      _kataloq:require("./qaralama.cjs").iz(dest),_tgSahne:true};
  }
  if (cehd<sira.length) hesabat({davam:true,arxivQal:true});
  return null;
}
// Günün ilk seçimində bir gecikmiş fayl bütün tamaşa növbəsini filmə
// verməsin. İlk 20 dəqiqədə alternativləri yoxla. Pəncərə işçi
// dəyişəndə uzanmır, gecə yarısına yaxın son dərc yerini tutmur.
function tamasaNovbesi({state,kino,kat,now}) {
  if (!tamasaLazim({state,kino,kat,now})) return false;
  const {day,min} = Q.baku(now);
  // İlk yer filmə gedibsə, ikinci yer üçün də tamaşa axtar. Təkrar
  // cəhd və işçi dəyişikliyi eyni dərc pəncərəsini uzatmır.
  const son=Math.max(0,...kino.map(k=>k.t))*1000;
  if (state.tamasaPencere?.gun!==day || state.tamasaPencere.bas<son) {
    const seher=now-now%DEQ+(9*60-min)*DEQ;
    const acilis=Math.max(seher,son+Q.KINO_ARA_S*1000);
    state.tamasaPencere={gun:day,bas:Math.max(now,Math.min(acilis,now+20*DEQ))};
  }
  const yas=now-state.tamasaPencere.bas;
  return min<23*60+35 && yas>=-20*DEQ && yas<20*DEQ;
}
// Yalnız ilkin diaqnostika. Sınaq öz qovluğunda və tarixçənin surətində
// işləyir. Nəticə dərc icazəsi vermir, seçimdə orijinal yenidən yoxlanır.
async function ilkinBaxis({dir,state,kino,kat,gozleyen,bagli,tgAl,now=Date.now(),f,send,saxla=()=>{}}) {
  const D = require("./kino-dil.cjs");
  fs.mkdirSync(dir,{recursive:true});
  const yer=fs.mkdtempSync(path.join(dir,"tamasa-"));
  try {
    const s=structuredClone(state);
    const info=state.tamasaBaxis ||= {};
    const gozle=[];
    for (const [key,t] of Object.entries(info)) {
      if (!arxivId(key) || !Number.isSafeInteger(t) || t<=now-86400e3) delete info[key];
      else if (t>now) gozle.push(key);
      else {
        // Fasiləsi bitmiş mənbə yoxlanmamış namizədlərin arxasında qalır.
        const fasile=s.arxivFasile ||= {};
        fasile[key]=Math.max(fasile[key] || 0,t);
      }
    }
    const ilkinCehd=key=>{
      // Post cavab verməsə və ya işçi dəyişsə eyni üçlük növbəni tutmasın.
      info[key]=now+30*DEQ;
      saxla();
    };
    // Sonradan yeni qaydaya uyğun ola biləcək mənbə də yalnız diaqnostika
    // üçün ölçülür. Dərc edilmiş postun -1 nişanına toxunulmur.
    for (const [key,t] of Object.entries(s.arxiv || {})) if (t>0) delete s.arxiv[key];
    let davam=false, ehtiyat="";
    const muveqqeti=new Set();
    const netice=sebeb=>send({sebeb});
    const dinleIlkin=(file,key)=>{
      const y=D.yaz(file,{env:{...process.env,YAZI_IKINCI:"0"}});
      const r=D.netice(y), qeyri=D.qeyriMueyyen(y);
      netice(r.ok ? "uygun" : qeyri ? "qeyriMueyyen" : r.kod);
      if (qeyri && !ehtiyat) ehtiyat=key;
      if (!r.ok && (!r.qati || qeyri)) muveqqeti.add(key);
      return r.ok;
    };
    const x=await arxiv({state:s,kino,dir:yer,kat,now,f,tgAl,gozleyen,bagli:[...bagli,...gozle],ilkinCehd,
      yalnizTamasa:true,netice,dinleIlkin,hesabat:r=>{
        if (Number.isSafeInteger(r.tamasa)) send({tamasa:r.tamasa});
        if (r.arxivQal) davam=true;
      }});
    const namized=x?.id;
    for (const [key,t] of Object.entries(s.arxiv || {}))
      if (t===now && !muveqqeti.has(key)) info[key]=now+6*3600e3;
    if (namized) delete info[namized];
    if (namized || !davam) state.tamasaAxtar=!namized;
    return namized ? {bitdi:true,namized} : {bitdi:true,davam,...(ehtiyat && {ehtiyat})};
  } finally { fs.rmSync(yer,{recursive:true,force:true}); }
}
async function hazirla(dir, mesaj, rejim, yenile, ehtiyat, yalnizKataloq) {
  const tgAl = mesaj?.bot===true ? botFayli : null;
  const {kino,dinle,kesim,gozleyen=[],bagli=[],ustun} = Array.isArray(mesaj) ? {kino:mesaj} : mesaj;
  const K = require("../video-kino.cjs"), app = require("../topics.cjs").loadApp(process.cwd());
  const stateFile = path.join(".video-v2", "sahne.json");
  const state = fs.existsSync(stateFile) ? JSON.parse(fs.readFileSync(stateFile, "utf8")) : {};
  const saxla = () => {
    fs.mkdirSync(".video-v2",{recursive:true});
    fs.writeFileSync(stateFile + ".tmp", JSON.stringify(state));
    fs.renameSync(stateFile + ".tmp", stateFile);
  };
  // İmzalı ünvanları və xidmətlərin cavab mətnini jurnala çıxarma.
  const log = s => {
    const sebeb = s.match(/fayl ünvanı alınmadı|filmin uzunluğu oxunmadı|yüklənmədi|Azərbaycan dilində uyğun nüsxə təsdiqlənmədi|son səhnədə Azərbaycan dili təsdiqlənmədi|danışığın yazısı alınmadı|səhnə indi seçilmir|uyğun səhnə yoxdur|gündəlik pay|təkrar arası|vaxt büdcəsi bitdi|istinad yazıla bilmir|uyğun nüsxə yoxdur|verilə bilən film yoxdur/);
    if (sebeb) process.send({ jurnal:sebeb[0] });
  };
  const basla = Date.now(), say = K.geminiSay(state, basla);
  let qalan = 0;
  const kat = K.siyahi();
  kat.eserler = repertuar(kat);
  let arxivQal=false, yalnizTamasa=false;
  const kanal = async () => {
    const x = await arxiv({state,kino,dir,kat,tgAl,saxla,ehtiyat,dinle,kesim,gozleyen,bagli,ustun,yalnizTamasa,
      netice:sebeb=>process.send({sebeb}),hesabat:x=>{
      if (x.arxivQal) arxivQal=true;
      process.send(x);
    }});
    if (x) {
      process.send({jurnal:"yoxlamaya göndərilir "+x.id+" — "+x.film});
      process.send(x);
    }
    return x;
  };
  try {
    for (const k of kino) if (/^tg-/.test(k.id)) (state.arxiv ||= {})[k.id] = -1;
    if (yenile) {
      const kohne=new Set(Object.keys(state.tapilan || {}));
      const say = await tara({state,kat,saxla});
      const tamasaTapildi=Object.entries(state.tapilan || {}).some(([id,x])=>x.tamasa && !kohne.has(id));
      process.send({yeni:say,tamasaTapildi,davamEt:!!state.tamasaAxtar,jurnal:"arxivdə "+say+" yeni namizəd, cəmi "+Object.keys(state.tapilan || {}).length});
    }
    if (rejim==="sinaq") {
      const r=await ilkinBaxis({dir,state,kino,kat,tgAl,gozleyen,bagli,saxla,send:x=>process.send(x)});
      saxla();
      process.send(r);
      return;
    }
    if (rejim !== "sec") return;
    yalnizTamasa=tamasaNovbesi({state,kino,kat,now:basla});
    if (yalnizTamasa) {
      saxla();
      if (!await kanal()) process.send({tamasaNovbe:true});
      return;
    }
    if (yalnizKataloq==="kataloq") {
      await kanal();
      return;
    }
    // İkinci dərcdə tam filmin sorğusu vaxtı aşsa, növbəti dəfə
    // gözləmədən hazır kanal səhnələrinə keç.
    const gun = Q.baku(basla).day;
    const kanalIlk = arxivId(ehtiyat) || tamasaLazim({state,kino,kat,now:basla}) || state.filmCehdi === gun;
    if (kanalIlk && await kanal()) return;
    // Ayrı arxiv namizədləri qaldıqda hər üçlükdən sonra uzun
    // film yükləməsi ilə növbəni saxlama. Tam filmlərə də yol saxla.
    if (arxivQal && (state.arxivSeriya || 0)<2) {
      state.arxivSeriya=(state.arxivSeriya || 0)+1;
      return;
    }
    state.arxivSeriya=0;
    state.filmCehdi = gun;
    saxla();
    const x = await K.hazirla({ state, dir:path.join(dir,"sahne"), policy: a => app.xariciPozur(a), log,
      kino:kino.map(k=>({...k,film:Q.kinoAcar(k.film)})),
      deps:{ yaz:require("./kino-dil.cjs").yaz, cehd:(film, sonra) => {
        qalan = sonra;
        saxla();
        process.send({ jurnal:"yoxlanılır – " + film.ad });
      } } });
    if (!x && !kanalIlk && await kanal()) return;
    // Fayl tapılmayıbsa və sorğu payı işlənməyibsə başqa filmləri
    // daha tez yoxla. Gemini cavabsız qaldıqda 90 dəqiqə gözlənilir.
    if (!x && qalan > 0 && K.geminiSay(state, basla) === say && !K.due(state, Date.now()))
      process.send({ davam:true, jurnal:"digər mənbələr 10 dəqiqə sonra yoxlanacaq" });
    if (!x?.film?.ad || !x.esli || !x.orijinal_ses || !x.menbeVideo || !K.SAYT[x.esli.sayt]) return;
    process.send({ id:x.id, kino:true, film:x.film.ad, tamasa:false, nov:"kino", m:"kino", source:x.source,
      title:x.title, text:x.text, link:x.sourceUrl, sourceUrl:x.sourceUrl, publishedAt:x.publishedAt,
      _kataloq:require("./qaralama.cjs").iz(fayl(dir)) });
  } finally { saxla(); }
}
if (require.main === module) process.once("message", kino => hazirla(process.argv[2], kino, process.argv[3], process.argv[4], process.argv[5], process.argv[6]).catch(() => { process.exitCode=1; }));
module.exports = { namized, yeniden, gotur, goturuldu, uygunAd, tara, arxiv, eser, tamasaLazim, repertuar, tamasaNovbesi, ilkinBaxis };
