"use strict";
// Montajçılar yalnız fayl qaytarır. Telegram, hesablar, rezerv və göndəriş jurnalı əsas prosesdə qalır.
const fs = require("node:fs"), path = require("node:path");
const Q = require("./qayda.cjs");
const T = require("./tesdiq.cjs");
const R = require("./ritm.cjs");
const MV = require("./movzu.cjs");
const isler = new Map();
// İki yerdən ən çox biri naməlum hadisəni kadrdan yoxlaya bilər.
// Rezerv və paylaşım əsas prosesdə təkdir.
const xeberler = ["xeber", "xeber2"];
const sira = ["sahib", ...xeberler, "kino", "baxis"];
// Xəbər kimi yoxlanıb təsdiq tələb edən nəticə ayrıca gözləyir.
// Faylı yerində saxlayırıq. Növbəti xəbər yalnız boş qovluğa yazılır.
const ehtiyat = "xeber-baxis";
function isciMuhiti(env) {
  return Object.fromEntries(Object.entries(env).filter(([n]) => !/TOKEN|SECRET|PASSWORD|^OPEN_METEO_API_KEY$|^TELEGRAM_API_|^GH_|^FB_|^IG_|^YOUTUBE_|^TIKTOK_|^R2_/.test(n)));
}
// Birinci hesabın qəbzi var, amma arxivdə video yoxdur. Mənbədən bərpa
// əsas prosesdə FFmpeg və OpenCV işlətməsin. Bütün yoxlamalar işçidə qalır.
function caprazMontaj(x,{env,dir,state}) {
  return new Promise(resolve=>{
    const child = require("node:child_process").fork(__filename,[],{
      env:{...isciMuhiti(env),GEMINI_QEYRI_VACIB:"1"}, timeout:360000,killSignal:"SIGKILL",
      execArgv:[],stdio:["ignore","ignore","ignore","ipc"]
    });
    let hazir;
    const dayan=()=>{ try { child.kill("SIGKILL"); } catch {} resolve(null); };
    child.on("error",dayan);
    child.on("message",msg=>{ if (msg?.hazir) hazir=msg.hazir; });
    child.once("exit",code=>resolve(code===0 && hazir?.sec?.hash===x.hash && hazir.sec.id===x.id ? hazir : null));
    if (process.platform==="linux" && child.pid>1) try { require("node:os").setPriority(child.pid,prioritet("baxis")); } catch {}
    try {
      const {posted,hash,kino,basketbolSon,emn}=state;
      child.send({x,dir,xeber:false,state:{posted,hash,kino,basketbolSon,emn}},err=>{if(err) dayan();});
    } catch { dayan(); }
  });
}
function baxisaAyir(k, state, now) {
  const job = isler.get(k), x = job?.msg?.hazir?.sec;
  if (!x || x.id !== job.id || Q.avtomatik(x)) return;
  isler.delete(k);
  if (T.gozleyen(state,now,x) || [...isler.values()].some(v => T.eyni(v,x))) return;
  if (isler.has(ehtiyat)) {
    // Əvvəlki nəticəni əzmə. Yeni namizəd adi seçimə qayıda bilər.
    (state.baxildi ||= {})[x.id] = now + 60000;
    return;
  }
  Object.assign(job, T.izler(x));
  isler.set(ehtiyat,job);
}
// İctimai jurnala yalnız mərhələ və sabit xəta kodu gedir.
// Şəxsi videonun mətni, keçidi və modelin cavabı burada saxlanmır.
const addimlar = new Set(["endirme","kadr","yoxlama","nitq","basliq","ffmpeg","son-kadr"]);
// Montaj və Meta növbəsi işçi ilə birlikdə itə bilər. Yalnız açıq
// tamaşa postunun nömrəsini saxla. Yeni işçi faylı, dili və kadrları
// başdan yoxlayır. Rədd, rezerv və göndəriş bu yolla bərpa olunmur.
const tamasaId = id => typeof id === "string" && /^tg-[a-zA-Z0-9_]{1,64}\/[1-9]\d{0,9}$/.test(id);
function kinoIziVar(state,id) {
  const eyni = p => p?.id===id || p?._avtoId===id || p?.berpaAsli===id;
  return !!(state.emn?.[id] || state.cehd?.[id] || state.baxildi?.[id] ||
    state.posted?.some(eyni) || state.evvel?.some(eyni) || state.kino?.some(eyni));
}
function kinoQaytar(state,now) {
  const g=state.kinoKecid;
  if (!g || isler.has("kino")) return "";
  const iz=state.montaj?.kino;
  if (!tamasaId(g.id) || !Number.isSafeInteger(g.t) || g.t<=0 || now<g.t || now-g.t>=86400e3 ||
      iz?.t!==g.t || iz.nov!=="tamasa" || iz.cehd!==1 || iz.xeta ||
      !(addimlar.has(iz.addim) || iz.addim==="hazir") || kinoIziVar(state,g.id)) {
    delete state.kinoKecid;
    return "";
  }
  return g.qayitdi ? "" : g.id;
}
function kinoQayitdi(state,id,now) {
  if (id && id===kinoQaytar(state,now)) state.kinoKecid.qayitdi=true;
}
// Tapşırığın sahibə görünən qısa adı: açılmış başlıq, yoxdursa link, o da yoxdursa nömrə.
function tapshiriqAdi(x) {
  const ad = String(x?._tgBasliq || x?.title || x?.text || "").split("\n")[0].replace(/\s+/g," ").trim().slice(0,120).trim();
  if (ad) return ad;
  const link = [x?.link, x?.sourceUrl].find(u => /^https:\/\//.test(u || ""));
  return link ? String(link).slice(0,200) : String(x?.id || "");
}
const adla = (job, metn) => job?.ad ? "«" + job.ad + "»: " + metn : metn;
function xetaKodu(s = "") {
  if (/^kənar hava/.test(s)) return "hava";
  if (/^səhnə təsdiqlənmədi/.test(s)) return "sehne";
  if (/^kino\b/.test(s)) return "kino";
  if (/^siyasi hökm/.test(s)) return "siyasi";
  if (/^xarici replikalar/.test(s)) return "replika";
  if (/^qısa nitq/.test(s)) return "qisa_nitq";
  if (/^Prezident mövzusundan/.test(s)) return "novbe";
  if (/^əsər qadağandır/.test(s)) return "eser";
  if (/^real görüntü deyil|^hərəkət yoxdur/.test(s)) return "sekil";
  if (/^fayl böyükdür/.test(s)) return "olcu";
  if (/^fayl alınmadı|^video oxunmadı|^fayl boşdur/.test(s)) return "fayl";
  if (/^(texnologiya|mövzu) seçimi/.test(s)) return "movzu";
  if (/^xarici nitqin yazısı yarımçıqdır/.test(s)) return "nitq_bos";
  if (/^danışıq yazılmadı/.test(s)) return "nitq";
  if (/^Kadr rəddi/.test(s)) return "redd";
  if (/^Kadr cavabı natamam/.test(s)) return "natamam";
  if (/^Kadr emalı/.test(s)) return "emal";
  if (/təmiz silinmir$/.test(s)) return "yazi";
  if (/^Bərpa və montaj vaxtı/.test(s)) return "berpa";
  if (/yarımçıq|timeout|ETIMEDOUT/i.test(s)) return "vaxt";
  if (/limit|429/.test(s)) return "limit";
  if (s === "montaj işə düşmədi" || /cavab vermədi|yoxlanmadı/.test(s)) return "xidmet";
  if (/^qorunan yazının koordinatları/.test(s)) return "sahe_yazi";
  if (/^mənbə örtüyünün koordinatları/.test(s)) return "sahe_menbe";
  if (/^mənbə örtüyü qorunan yazı ilə kəsişir/.test(s)) return "sahe_kesisme";
  if (/^mənbə örtüyü kadrın çoxunu/.test(s)) return "sahe_olcu";
  if (/^mənbə örtüklərinin sayı/.test(s)) return "sahe_say";
  if (/koordinat|örtük|örtüyü|kəsişir/.test(s)) return "sahe";
  if (/loqosu və ya yazısı/.test(s)) return "menbe";
  if (/^aşağı blok alınmadı/.test(s)) return "kodlama";
  if (/aşağı blok|sayt nişanı/.test(s)) return "blok";
  if (/təkrar|eyni |artıq göndərilib/.test(s)) return "tekrar";
  if (/başlıqdakı ölkə/.test(s)) return "olke";
  if (/altyazı alınmadı/.test(s)) return "tercume";
  if (/əsas fakt təsdiqlənmədi/.test(s)) return "fakt";
  if (/bərpası/.test(s)) return "berpa";
  if (/başlıq|altyazı/.test(s)) return "metn";
  if (/10 dəqiqə|gecikmə/.test(s)) return "kohne";
  return "alinmadi";
}
// 23 dekabrda eyni rədd olunmuş videolar 5 dəqiqədən bir, 20 dəfəyə qədər
// yenidən yoxlandı. Pulsuz kvota 20:20-də doldu, səhərə qədər yeni dünya
// videosu baxılmadı. Yaşı keçmiş xəbər cavanlaşmır, bağlı mövzu və kart
// ikinci baxışda da eynidir. Silinməyən iri yazı və vaxta sığmayan bərpa da
// belədir: 24 dekabrda onların təkrarı hər dəfə 2–5 dəqiqə yer tutdu.
// Digər səbəblərdə fasilə hər dəfə iki qat artır.
function baxisAra(kod, say) {
  if (kod === "kohne" || say > 1 && ["sekil","movzu","yazi","berpa"].includes(kod)) return 86400e3;
  const hedd = ["xidmet","limit","vaxt"].includes(kod) ? 1800e3 : 21600e3;
  return Math.min(hedd, 300000 * 2 ** Math.min(say-1,10));
}
const nov = x => x.sahib ? "sahib" : x.kino || x.m === "kino" ? "kino" : Q.azSayilir(x) ? "xeber" : "baxis";
function namelum(x,now) {
  const at=Date.parse(x.publishedAt);
  if (x._yerli===false) return false;
  return !x.sahib && !x.kino && x._az == null && x.m==="xeber" && ["tg","ig","rss","fb"].includes(x.nov) &&
    now>=at && Q.tezePenceresinde(now-(x._derc || at)) && Q.montajQal(now-(x._derc || at))>0 &&
    (x._yerli===null || Q.azHadise(x)===null);
}
const prioritet = k => k==="baxis" ? 19 : k==="kino" ? 15 : k==="sahib" ? 10 : 0;
// Eyni maşında yanda önbaxış yığılanda xəbərin montajı 42 saniyə əvəzinə 64
// saniyə çəkdi: prioritet prosessorun ortaq hissəsini ayırmır. Xəbər
// kodlananda önbaxışın yalnız FFmpeg və silmə prosesləri dayanır, Node işləyir.
// Bir önbaxış ən çox 120 saniyə dayanır, sonra xəbərlə yanaşı davam edir.
const DAYAN_MS = 120000, DAYAN_ADDIM = 500;
function ovladlar(pid) {
  const out = [];
  const bax = p => {
    let tid = [];
    try { tid = fs.readdirSync("/proc/"+p+"/task"); } catch { return; }
    for (const t of tid) {
      let s = "";
      try { s = fs.readFileSync("/proc/"+p+"/task/"+t+"/children","utf8"); } catch { continue; }
      for (const n of s.split(/\s+/).map(Number)) if (n > 1 && !out.includes(n)) { out.push(n); bax(n); }
    }
  };
  if (Number.isInteger(pid) && pid > 1) bax(pid);
  return out;
}
const dayanan = new Map();
function yolVer({ kill = process.kill, tap = ovladlar } = {}) {
  const gonder = (pid,s) => { try { kill(pid,s); } catch {} };
  const mesgul = xeberler.some(k => { const j = isler.get(k); return j && !j.msg && j.addim === "ffmpeg"; });
  let say = 0;
  for (const job of new Set([...dayanan.keys(),...["kino","baxis"].map(k=>isler.get(k)).filter(Boolean)])) {
    const saxla = mesgul && [...isler.values()].includes(job) && !job.msg && job.addim === "ffmpeg" && (job.dayandi || 0) < DAYAN_MS;
    if (saxla) {
      const pids = dayanan.get(job) || new Set();
      for (const pid of tap(job.pid)) if (!pids.has(pid)) { pids.add(pid); gonder(pid,"SIGSTOP"); }
      if (pids.size) { dayanan.set(job,pids); job.dayandi = (job.dayandi || 0) + DAYAN_ADDIM; say++; }
    } else if (dayanan.has(job)) {
      for (const pid of dayanan.get(job)) gonder(pid,"SIGCONT");
      dayanan.delete(job);
    }
  }
  return {mesgul,say};
}
yolVer.basla = log => {
  if (process.platform !== "linux" || yolVer.saat) return;
  let yazildi = false;
  const bax = () => {
    const {mesgul,say} = yolVer();
    if (say && !yazildi) { yazildi = true; log("v2 montaj: önbaxış xəbərə yol verir"); }
    if (!mesgul && !dayanan.size) { clearInterval(yolVer.saat); yolVer.saat = null; }
  };
  yolVer.saat = setInterval(bax,DAYAN_ADDIM);
  yolVer.saat.unref();
  bax();
};
function hazirla(list, { state, dir, env, now, log, blok, oyat, catdir, yalnizHazir = false, saxla = false, f = globalThis.fetch, baslat = require("node:child_process").fork }) {
  const sec = new Map();
  const pay = R.plan(state,now,env);
  const kino = state.nezaretFasile?.kino?.length ? R.plan(state,now,env,{kino:true}) : pay;
  const onbaxisGedir = () => [...isler.values()].some(j=>j.catdirilir && !Q.avtomatik(j.msg.hazir.sec));
  const teklif = !onbaxisGedir() && T.yerVar(state,now) && R.teklifYeri(state,now,env,pay);
  for (const k of xeberler) baxisaAyir(k,state,now);
  // Kadrda yerli hadisə təsdiqlənmədisə, eyni video yalnız adi
  // baxış növbəsinə qayıdır. Bu qeyd dərc icazəsi vermir.
  const baxis = state.yalnizBaxis ||= {};
  const G = require("../gemini-say.cjs");
  // 22 dekabrda Bakı vaxtı ilə 10:00-dan kvota sıfırlanana (12:00) qədər
  // 68 xəbər cəhdinin hamısı cavabsız qaldı. Son pay xəbər üçün saxlanır.
  const kvotaDolu = G.onbaxisDolu({env});
  if (env.GEMINI_SAY_FAYL && !(now-state.kvotaYazildi < 1800000)) {
    state.kvotaYazildi = now;
    log("v2 kvota: "+G.qisa({env})+(kvotaDolu ? ", önbaxış dayanıb" : ""));
  }
  for (const [id,son] of Object.entries(baxis)) if (son <= now) delete baxis[id];
  // Başlıqda şəhər yoxdursa, yerli kanalın təzə görüntüsünü kadrdan
  // yoxlaya bilərik. Nəticə yalnız emaldan sonra Azərbaycan xəbəri sayılır.
  // Əvvəl real boş yerləri böl. Artıq işlənən və ya fasilədə olan
  // bir yerli xəbər ikinci yeri bağlamasın. Sahib həmişə birincidir.
  const ustun = [], diger = [];
  for (const x of list) (x.sahib || (nov(x)==="xeber" && !baxis[x.id]) ? ustun : diger).push(x);
  const sexsi = sahibGedir() || ustun.some(x=>x.sahib);
  // İki montaj yeri eyni mövzu ilə dolmasın. Fərqli uyğun xəbər
  // yoxdursa, ikinci yeri sırf mövzuya görə boş saxlamırıq.
  const mesgul = new Set(xeberler.map(k=>isler.get(k)?.bolme).filter(Boolean));
  const ferqli=[], oxsar=[];
  for (const x of ustun) {
    const q=x.sahib ? "" : MV.bolme(x);
    (q && mesgul.has(q) ? oxsar : ferqli).push(x);
    if (q && !(state.baxildi?.[x.id]>now)) mesgul.add(q);
  }
  // Açıq məkan adı olmayan təzə daxili xəbəri xarici və köhnə
  // önbaxışlardan əvvəl kadr üzrə yoxla. Yalnız bir işçi ayrılır.
  if (env.VIDEO_YERLI_XEBER==="1" && pay.xeberYer && diger.length>1) {
    const Y=require("./yerli-xeber.cjs");
    const ireli=diger.filter(x=>x._yerli===null && !baxis[x.id] && namelum(x,now) && Y.yoxlamaSirasi(x));
    if (ireli.length) {
      const secilmis=new Set(ireli);
      diger.splice(0,diger.length,...ireli,...diger.filter(x=>!secilmis.has(x)));
    }
  }
  let yoxlanacaq;
  const metaXeber=env.VIDEO_YERLI_XEBER==="1" && pay.metaVaxt.length>0 &&
    pay.xeberYer && ["instagram","facebook"].some(n=>pay.hesablar[n]?.fasileSon<=now &&
      require("./yerli-xeber.cjs").hesab(state.posted,now,n).qalan>0);
  const yoxlanir = xeberler.some(k=>isler.get(k)?.yoxlanir && !isler.get(k).tesdiqlendi);
  for (const x of [...ferqli,...oxsar,...diger]) {
    if (state.baxildi?.[x.id] > now) continue;
    let k = nov(x);
    if (k === "xeber" && baxis[x.id]) k = "baxis";
    const yoxla = k==="baxis" && pay.xeberYer && !baxis[x.id] && !yoxlanir && !yoxlanacaq &&
      xeberler.some(ad=>!isler.has(ad) && !sec.has(ad)) && namelum(x,now);
    // Növbəti araşdırılacaq videonu aşağı prioritetli önbaxışa
    // vermə. Orada təsdiqlənənə qədər Meta üçün vaxt bitə bilər.
    if (metaXeber && k==="baxis" && !yoxla && !baxis[x.id] && namelum(x,now)) continue;
    if (yoxla) k="xeber";
    if (k === "xeber") {
      // saxla: yer bağlıdır, montaj yenə başlayır və hazır fayl saxlanır.
      if (!pay.xeberYer && !saxla) continue;
      k = xeberler.find(ad => !sec.has(ad) && !isler.has(ad));
      if (!k) continue;
    }
    if (sec.has(k) || isler.has(k)) continue;
    if (k === "kino" && (!kino.tesdiqYer || Q.kinoYeri(state, now) || blok)) continue;
    if (k === "baxis" && (sexsi || !pay.tesdiqYer || !teklif || kvotaDolu || state.baxisSonra > now)) continue;
    if (T.gozleyen(state,now,x) || [...isler.values(), ...sec.values()].some(v => T.eyni(v,x))) continue;
    if (yoxla) yoxlanacaq=x;
    sec.set(k, x);
  }
  // Adi baxış və səhnə bir montaj yeri bölüşür. Hazır fayl öz
  // qovluğunda hesab gözləyəndə prosessor artıq boşdur.
  for (const k of sira) {
    const x = sec.get(k);
    if (!x || (["kino","baxis"].includes(k) && ["kino","baxis"].some(ad=>isler.has(ad) && !isler.get(ad).msg))) continue;
    const xeber = xeberler.includes(k);
    // Gözləyən önbaxış hər iki xəbər qovluğundan birində qala bilər.
    const yer = !xeber ? path.join(dir,k) : [k,ehtiyat,...xeberler].map(ad=>path.join(dir,ad))
      .find(yol=>![...isler.values()].some(v=>v.yer===yol));
    const job = { id:x.id, ilk:x._derc || Date.parse(x.publishedAt), ...T.izler(x), gelib:x.gelib, yer, kataloq:!!x._kataloq };
    if (xeber) job.bolme=MV.bolme(x);
    // Növbədə gözləyən əvvəlki tapşırığın təkrar mesajı yeni göndərilən işlə
    // qarışmasın: mesajda tapşırığın qısa adı (başlıq, link və ya nömrə) olur.
    if (k === "sahib") { job.ad = tapshiriqAdi(x); job.link = x.link || x.sourceUrl || ""; }
    if (x===yoxlanacaq) job.yoxlanir=true;
    if (xeber && x._ehtiyat) {
      const ilk = state.menbeQaliq?.find(a=>a.id === x._ehtiyat);
      if (ilk) ilk.bagli = true;
      log("v2 montaj: başqa mənbə, ilk dərcdən "+Math.round((now-job.ilk)/1000)+" s");
    } else if (xeber && (Q.azSayilir(x) || job.yoxlanir) && x.source && x.title && !Q.havadir(x)) {
      job.menbe = {id:x.id,title:x.title,source:x.source,vaxt:job.ilk};
    }
    isler.set(k,job);
    const iz = (state.montaj ||= {})[k] = { t:now, cehd:(state.cehd?.[job.id] || 0)+1, addim:"endirme" };
    // Yükləmə, işçiyə göndəriş və çıxış eyni cəhdi yalnız bir dəfə bitirir.
    // Köhnə cavab boşalmış yerə gələn növbəti işə toxunmur.
    let child;
    const aktiv = () => isler.get(k) === job && !job.msg;
    const bitir = msg => {
      if (!aktiv()) return;
      job.msg = msg || {sebeb:"montaj yarımçıq qaldı"};
      if (k==="kino" && (msg?.hazir?.sec?.id!==job.id || msg?.emn || msg?.red || msg?.qati))
        delete state.kinoKecid;
      if (msg?.hazir) {
        iz.addim = "hazir";
        if (xeber && msg.hazir.sec?.yerliXeber) {
          job.hazirAt=Date.now();
          log("v2 mərhələ: "+k+" hazır, ilk dərcdən "+Math.round((job.hazirAt-job.ilk)/1000)+" s");
        }
      }
      if (!child || msg?.hazir || xeber || x.sahib) oyat?.();
    };
    const xeta = () => {
      if (!aktiv()) return;
      bitir({sebeb:"montaj işə düşmədi"});
      // IPC açılmayıbsa işçi ilk mesajı boş yerə gözləməsin.
      try { child?.kill(); } catch { /* artıq çıxıb */ }
    };
    const basla = (item, vaxt = now) => {
      if (!aktiv()) return;
      const timeout = xeber && Number.isFinite(job.ilk) ? Q.montajQal(vaxt-job.ilk) :
        // Montajın öz həddi 440 saniyədir. Baxış və son yoxlama da sığmalıdır.
        // Sahibin videosunda silmə 15 dəqiqəyə qədər çəkə bilər.
        k === "baxis" ? 600000 : k === "sahib" ? 1200000 : 420000;
      if (timeout <= 0) return bitir({sebeb:"10 dəqiqə həddi"});
      const e = isciMuhiti(env);
      // Önbaxış kvotanın yalnız qeyri-vacib payını işlədir (gemini-say.cjs).
      if (k === "baxis") e.GEMINI_QEYRI_VACIB = "1";
      // Asılı qalan bir model təzə xəbərin 30–60 saniyəsini aparmasın.
      if (xeber) e.GEMINI_KADR_MS = "12000";
      child = baslat(__filename, [], { env:e, timeout, execArgv:[], stdio:["ignore","ignore","ignore","ipc"] });
      // Arxa plandakı önbaxış xəbər və sahibin montajı ilə yarışmasın.
      // Sahibin videosunun vaxt həddi genişdir: təzə xəbər gedəndə ona yol verir,
      // xəbər yoxdursa tam sürətlə işləyir.
      const novbe = prioritet(k);
      if (novbe && process.platform==="linux" && Number.isInteger(child.pid) && child.pid>1) {
        try { require("node:os").setPriority(child.pid,novbe); }
        catch { log("v2 montaj: "+k+" prioriteti dəyişmədi"); }
      }
      job.pid = child.pid;
      const start = performance.now();
      child.on("message", msg => {
        if (!aktiv()) return;
        if (typeof msg?.olcu === "string") { log("v2 ölçü: "+k+" "+msg.olcu.slice(0,160)); return; }
        // Kadr artıq yerli hadisəni təsdiqləyib. Nitq, montaj və
        // növbə davam edərkən boş işçi növbəti məkanı araşdıra bilər.
        // Bu siqnal heç vaxt dərc icazəsi və ya hazır fayl sayılmır.
        if (msg?.mekanTesdiq===true) {
          if (metaXeber && job.yoxlanir && !job.tesdiqlendi) {
            job.tesdiqlendi=true;
            oyat?.();
          }
          return;
        }
        if (addimlar.has(msg?.addim)) {
          iz.addim = job.addim = msg.addim;
          if (xeber && msg.addim === "ffmpeg") yolVer.basla(log);
          if (xeber || k === "sahib") {
            const indi = performance.now();
            log("v2 mərhələ: "+k+" "+iz.addim+" +"+(job.addimMs ? Math.round(indi-job.addimMs) : 0)+" ms, cəm "+Math.round(indi-start)+" ms");
            job.addimMs = indi;
          }
          return;
        }
        bitir(msg);
      });
      child.on("error", xeta);
      child.once("exit", () => bitir({ sebeb:"montaj yarımçıq qaldı" }));
      const yalnizXeber = xeber && (metaXeber || sexsi || !teklif || !pay.tesdiqYer || isler.has(ehtiyat) || isler.has("baxis") || sec.has("baxis"));
      child.send({ x:item, xeber, yalnizXeber, dir:yer, filmDir:dir, state:{ posted:state.posted, hash:state.hash, kino:state.kino, basketbolSon:state.basketbolSon, emn:state.emn,
        nezaretFasile:state.nezaretFasile,
        gozle:state.gozle?.map(g => ({id:g.id,until:g.until,...T.izler(g),
          ...(item._berpa && {sahib:g.sahib,yalnizTikTok:g.yalnizTikTok,tekrar:g.tekrar})})) } }, err => { if (err) xeta(); });
    };
    try {
      fs.mkdirSync(yer, {recursive:true});
      if (x._kataloq) {
        iz.nov=x.tamasa ? "tamasa" : "film";
        iz.eser=Q.kinoBasliq(x.film);
        if (k==="kino") {
          const qayitdi=state.kinoKecid?.qayitdi && state.kinoKecid.id===x.id;
          delete state.kinoKecid;
          if (!qayitdi && x._tgSahne===true && x.kino===true && x.tamasa===true && x.nov==="tg" && iz.eser &&
              !x.sahib && !x.tesdiqli && !x._berpa && /^[a-f0-9]{64}$/.test(x._kataloq) &&
              tamasaId(x.id) && x.id.startsWith("tg-"+x.kanal+"/") && !kinoIziVar(state,x.id))
            state.kinoKecid={id:x.id,t:now};
        }
        require("./sahne.cjs").goturuldu(x,state,now);
      }
      if (x.sahib && (x._yeniBasliq || ["tgfile","kanal","aciq"].includes(x.tur))) {
        require("./sahib.cjs").hazirla(x,{env,dir:yer,f}).then(r=>{
          if (r.ok) basla(r.x);
          else bitir({sebeb:r.sebeb, qati:r.qati, link:x.tur!=="tgfile"});
        },()=>bitir({sebeb:"video mənbəyi cavab vermədi"})).catch(xeta);
      } else if (x._tgApi) {
        // Açarlar montaj prosesinə verilmir, fayl burada alınır.
        const bas = Date.now();
        require("./tg-api.cjs").hazirla(x,{env,dir:yer,...(xeber && {qalan:()=>Q.montajQal(Date.now()-job.ilk)})}).then(r=>{
          if (!aktiv()) return;
          const indi = Date.now();
          log("v2 Telegram faylı: "+x.id+" — "+(r.ok ? "alındı" : r.sebeb)+", "+(indi-bas)+" ms");
          if (r.ok) basla(r.x,indi); else bitir({sebeb:r.sebeb});
        },()=>bitir({sebeb:"Telegram faylı alınmadı"})).catch(xeta);
      } else basla(x);
    } catch { xeta(); }
    if (xeber && env.VIDEO_YERLI_XEBER==="1" && /^(?:tg-[a-z0-9_]+\/\d+|ig-\d+|rss-[a-f0-9]+|fb-\d+)$/i.test(job.id))
      log("v2 yoxlama: "+k+" "+job.id+" "+(job.yoxlanir?"məkan araşdırılır":"məkan tanındı"));
    log("v2 montaj: " + k + " cəhd " + iz.cehd +
      (xeber ? " " + (Q.azSayilir(x) ? "yerli" : "yoxlanır") + ", ilk dərcdən " + Math.round((now-job.ilk)/1000) + " s" : ""));
  }
  // İkisi də hazırdırsa, ilk dərc vaxtı daha erkən olanın vaxtı azdır.
  const hazirSira = [...xeberler].sort((a,b)=>(isler.get(a)?.ilk ?? Infinity)-(isler.get(b)?.ilk ?? Infinity));
  // Hazır səhnə üçün gündə iki imkan var. Uyğun növbəni götürsün.
  // Arxiv və ya dil yoxlanarkən xəbər heç vaxt səhnəni gözləmir.
  const hazirKino=kinoHazir() && !blok && !Q.kinoYeri(state,now) && R.kinoYeri(kino,now);
  const redaksiya=hazirKino && !metaXeber ? ["kino",...hazirSira] : [...hazirSira,"kino"];
  for (const k of ["sahib",...redaksiya,"baxis",ehtiyat]) {
    const job = isler.get(k);
    if (job?.catdirilir) continue;
    if (yalnizHazir && (!xeberler.includes(k) || !job?.msg?.hazir?.sec?.yerliXeber ||
        !Q.avtomatik(job.msg.hazir.sec) || !Q.azSayilir(job.msg.hazir.sec))) continue;
    // Hazır redaksiya işi yüklənən şəxsi videonun son boş yerini tutmasın.
    // Hazır təzə xəbəri isə gözlətmir: o, 10 dəqiqəyə köhnəlir və Meta-da yeri
    // ayrıdır. 25 dekabrda hazır xəbər şəxsi montajı 142 saniyə gözlədi və
    // Instagram-a çatmadı. İkisi də hazırdırsa, şəxsi video birinci gedir.
    if (k !== "sahib" && sahibGedir() && !(xeberler.includes(k) && job?.msg &&
        (!job.msg.hazir || Q.azSayilir(job.msg.hazir.sec)))) continue;
    if (!job?.msg) continue;
    if (xeberler.includes(k) && job.msg.hazir && Q.montajQal(now-job.ilk) <= 0) {
      log("v2 post: " + job.id + " — hazır video getmədi: 10 dəqiqə həddi");
      isler.delete(k);
      continue;
    }
    // Təkcə xəbər həddi dolanda hazır şəxsi tapşırıq və önbaxış açıq qalır.
    if (job.msg.hazir && (saxla === true || (saxla === "xeber" && xeberler.includes(k)))) continue;
    if (k === ehtiyat && T.gozleyen(state,now,job.msg.hazir.sec)) { isler.delete(k); continue; }
    if (k === ehtiyat && !pay.tesdiqYer) continue;
    if (k === "kino" && job.msg.hazir && (blok || !R.kinoYeri(kino,now) || Q.kinoYeri(state,now))) continue;
    const { hazir, sebeb, emn, red } = job.msg;
    if (hazir && xeberler.includes(k) && Q.azSayilir(hazir.sec)) {
      // İki mənbənin eyni fayl olması bəzən yalnız montajdan sonra bilinir.
      // Sahibin yoxlaması gedirsə, yalnız həmin videonun nüsxəsi gözləyir.
      if (T.eyni(isler.get("sahib")?.msg?.hazir?.sec,hazir.sec)) continue;
      if (!pay.az.length || R.xeberGozlesin(pay,now,job.ilk)) continue;
    }
    // Montaj gedərkən yer dolubsa eyni faylı yenidən hazırlama.
    if (hazir && k === "sahib" && !pay.sahib.length) continue;
    if (hazir && !Q.avtomatik(hazir.sec) && (!teklif || onbaxisGedir()) && !T.gozleyen(state,now,hazir.sec)) continue;
    if (k==="kino") delete state.kinoKecid;
    isler.delete(k);
    if (emn) state.emn[job.id] = emn;
    const xeber = xeberler.includes(k);
    if (xeber && !hazir && !emn && !red && job.msg.kod === "baxis") {
      baxis[job.id] = job.ilk + Q.TEZE_MAX_SAN*1000;
      state.montaj[k].addim = "baxis";
      log("v2 montaj: " + k + " yerli hadisə təsdiqlənmədi, baxışa ayrıldı");
      oyat?.();
      continue;
    }
    if (!hazir || hazir.sec.id !== job.id) {
      const say = (state.cehd ||= {})[job.id] = (state.cehd[job.id] || 0) + 1;
      const iz = state.montaj[k];
      const kodVar = k === "sahib" && job.msg.kod==="oz_basliq" ||
        k === "kino" && ["nitq_yox","dil","xidmet"].includes(job.msg.kod);
      iz.xeta = red || emn ? "redd" : kodVar ? job.msg.kod : xetaKodu(sebeb);
      if (sebeb) log("v2 montaj: " + k + " " + job.id + " — " + String(sebeb).slice(0, 160));
      if (job.msg.sorgular) iz.sorgular = job.msg.sorgular;
      // Xidmət yüklənəndə qeyri-təcili önbaxışları seyrəlt. Sahib və
      // təzə xəbərlər başqa montaj yerində gözləmədən davam edir.
      const xidmet = ["xidmet","limit","vaxt"].includes(iz.xeta);
      if (k === "baxis" && xidmet) state.baxisSonra = now + 60000;
      // 5 dəqiqəlik fasilə bu xəbərin vaxtını tam itirirdi.
      // Başqa namizəd də seçilə bilər. Yalnız qısa texniki xətada bir dəfə qayıt.
      const tekrar = xeber && xidmet && say === 1 && Q.montajQal(now-job.ilk) >= 90000;
      const ara = k === "sahib" ? (say < 10 ? Math.min(30000 * say,300000) : job.msg.sorgular?.server ? 120000 : 900000) : tekrar ? Q.POLL_MS :
        k === "baxis" ? baxisAra(iz.xeta,say) :
        xeber && iz.xeta==="sekil" ? Q.TEZE_MAX_SAN*1000 : 300000;
      // Son rədd sahibə yazılır və bitir. Növbədəki sətir (14 gün) hər gün eyni montajı
      // və eyni mesajı təkrarlayırdı. Linkin yeni göndərişi bu qeydi silir.
      (state.baxildi ||= {})[job.id] = now + (job.msg.qati ? (k === "sahib" ? 15 : 1) * 86400e3 : ara);
      // Montaj gedərkən sahib linki yenidən göndəribsə, rədd əvvəlki əmrə aiddir.
      if (k === "sahib" && state.sahibEmr?.[job.id] && state.sahibEmr[job.id] !== (job.gelib || job.id)) delete state.baxildi[job.id];
      const faylYox = iz.addim === "endirme" && ["fayl","olcu"].includes(iz.xeta);
      // Yeri yalnız kadrlardan təsdiqlənən xəbər də eyni ehtiyat
      // qaydasına tabedir. Təsdiqsiz video əlavə mənbə açmır.
      const yerli = !job.yoxlanir || job.msg.yerli===true;
      // Qorunan altyazını kəsmə. Təkrar ölçü də yararsızdırsa, başqa
      // redaksiyanın fərqli orijinalı bütün yoxlamalardan yenidən keçir.
      const saheYox = iz.addim==="yoxlama" && ["sahe_kesisme","sahe_menbe","sahe_yazi","sahe_say","sahe_olcu"].includes(iz.xeta);
      const berpaBitdi = iz.addim==="ffmpeg" && iz.xeta==="berpa" && /^Bərpa və montaj vaxtı bitdi/.test(sebeb);
      const basqaMenbe = yerli && job.menbe && (faylYox || saheYox || berpaBitdi || iz.xeta==="replika" || iz.xeta==="sekil" || iz.xeta === "yazi" || iz.addim === "son-kadr" && iz.xeta === "menbe") &&
        !emn && !red && !job.msg.qati && Q.montajQal(now-job.ilk)>0;
      if (basqaMenbe) (state.menbeQaliq ||= []).push({...job.menbe,hash:job.msg.menbeHash});
      if (k === "sahib" && !red && (job.msg.qati || say === (job.msg.link ? 1 : 3))) {
        const metn = iz.xeta==="menbe" && !job.msg.qati ?
          adla(job,"Son yoxlamada videoda mənbə nişanı qalıb. Montajı yenidən yoxlayacağam. Digər tapşırıqlar davam edir.") :
          job.msg.qati ? adla(job,"Video alınmadı. " + sebeb) : job.msg.link ? adla(job,sebeb+" Yenidən yoxlayacağam.") : adla(job,"Videonu hələ hazırlamaq mümkün olmadı. Yenidən yoxlayacağam.");
        require("../sahib-bot.cjs").bildir(env,metn,f).catch(()=>{});
      }
      // Uzun uğursuzluq gizli qalmasın və fasiləsiz cəhd kvotanı yeməsin.
      if (k === "sahib" && !red && !job.msg.qati && say === 10)
        require("../sahib-bot.cjs").bildir(env,adla(job,"Göndərdiyin videonu 10 cəhddə hazırlaya bilmədim. İndi 15 dəqiqədən bir yoxlayacağam."),f).catch(()=>{});
      iz.novbeti = state.baxildi[job.id];
      if (k === "kino" && job.kataloq) {
        require("./sahne.cjs").yeniden(state,now,job.id,{xeta:iz.xeta,qati:!!(job.msg.qati || red || emn)});
        if (state.kinoSonra<=now) oyat?.();
      }
      log("v2 montaj: " + k + " " + iz.addim + " " + iz.xeta + " cəhd " + say);
      // Yeni tapşırıq seçiləndə bu yer hələ dolu idi. Digər yerli xəbər
      // varsa, boşalan yer üçün növbəti planlı dövrəni gözləmə.
      if (basqaMenbe || xeber && list.some(x=>x.id!==job.id && Q.azSayilir(x) &&
          !(state.baxildi?.[x.id]>now) && !T.gozleyen(state,now,x))) oyat?.();
      if (red && k === "sahib") {
        (state.sahibBildiris ||= {})[job.id] = [job.gelib,job.id,red].join("|");
        require("../sahib-bot.cjs").bildir(env,Q.sahibXeber(red,{link:job.link || job.msg?.hazir?.sec?.link || job.msg?.hazir?.sec?.sourceUrl}),f).catch(()=>{});
      }
      continue;
    }
    if (state.cehd) delete state.cehd[job.id];
    const netice = { ...hazir, out:path.join(job.yer,"video.mp4") };
    if (!catdir) return netice;
    // İki hazır xəbər eyni oyanışda, vaxtı az olandan başlayaraq
    // rezervə keçir. Fayl kopyalanana qədər onun yerini təkrar vermə.
    job.catdirilir = true;
    if (job.hazirAt) log("v2 mərhələ: "+k+" hazırdan rezervə "+Math.max(0,Date.now()-job.hazirAt)+" ms");
    Object.assign(job,T.izler(hazir.sec));
    isler.set(k,job);
    const is = Promise.resolve().then(()=>catdir(netice)).catch(()=>{
      const baxildi = state.baxildi ||= {};
      baxildi[job.id] = Math.max(baxildi[job.id] || 0,now+30000);
      log("v2 montaj: "+k+" — çatdırılma tamamlanmadı, jurnal yenidən yoxlanacaq");
    }).finally(()=>{
      if (isler.get(k) !== job) return;
      isler.delete(k);
      oyat?.();
    });
    require("./catdir.cjs").izle(is);
  }
  return null;
}
// Vaxtı bitən xəbərin şəbəkə sorğusu, FFmpeg-i və dinləməsi növbəti
// xəbərin yerini tutmasın. Dərc, sahib və kino bu həddə daxil deyil.
function xeberVaxti(x, saat = Date.now, f = globalThis.fetch, run = require("node:child_process").spawnSync, xeber = false) {
  const ilk = x._derc || Date.parse(x.publishedAt);
  const qal = () => Number.isFinite(ilk) && (xeber || Q.azSayilir(x)) && !(x._capraz && x.davam) ? Q.montajQal(saat()-ilk) : Infinity;
  const bitdi = () => qal() <= 0;
  const vaxt = () => {
    const ms = qal();
    if (ms <= 0) throw Error("10 dəqiqə həddi");
    return ms;
  };
  const sorgular = {limit:0,server:0,diger:0,cavab:0};
  const sor = async (url, init = {}) => {
    const ms = vaxt();
    if (Number.isFinite(ms)) {
      const son = AbortSignal.timeout(ms);
      init = {...init,signal:init.signal ? AbortSignal.any([son,init.signal]) : son};
    }
    if (!String(url).endsWith(":generateContent")) return f(url,init);
    // Yalnız say: açar, modelin cavabı, URL və şəxsi video qeydə düşmür.
    try {
      const r = await f(url,init);
      sorgular[r.status === 429 ? "limit" : r.status >= 500 ? "server" : r.ok ? "cavab" : "diger"]++;
      if (!r.ok && r.status !== 429 && r.status < 500) sorgular.kod = r.status;   // 400 və 404 qeyddə görünsün
      return r;
    } catch(e) { sorgular.diger++; throw e; }
  };
  const icra = (cmd,args,opt) => {
    const ms = vaxt();
    return run(cmd,args,Number.isFinite(ms) ? {...opt,timeout:Math.min(ms,opt.timeout || ms),killSignal:"SIGKILL"} : opt);
  };
  const MD = require("./media.cjs");
  return {bitdi, sor, sorgular, opts:{
    endir:(url,dest,fetch,item) => MD.endir(url,dest,fetch,item,xeber),
    probe:file => MD.probe(file,icra),
    ...(xeber && {xeberKes:(file,duration,maxS)=>MD.xeberKes(file,duration,maxS,icra)}),
    goruntuIzi:file => require("./goruntu-izi.cjs").iz(file,{run:icra}),
    kadrlar:(file,dir,_,montaj) => MD.kadrlar(file,dir,icra,montaj),
    yaz:(file,o) => require("../video-yazi.cjs").yaz(file,{...o,run:icra}),
    render:o => MD.render(o,icra)
  }};
}
if (require.main === module) process.once("message", async ({x,xeber,yalnizXeber,dir,filmDir,state}) => {
  const vaxt = xeberVaxti(x,undefined,undefined,undefined,xeber);
  try {
    const evvel = state.emn[x.id];
    require("./media.cjs").olcu = olcu => process.send({olcu});
    const r = await require("./boru.cjs").emal(x, { env:process.env, log:()=>{}, now:Date.now(), f:vaxt.sor, state,
      dir, VE:require("../video-eman.cjs"), opts:{ ...vaxt.opts, hazirla:true, xeber, yalnizXeber, filmDir, bildir:async()=>false,
        mekanTesdiq:()=>process.send({mekanTesdiq:true}), merhele:addim => process.send({addim}) }, canli:true, hesabat:{red:[]} });
    if (vaxt.bitdi() && !r.hazir && state.emn[x.id] === evvel) r.sebeb = "10 dəqiqə həddi";
    const eyni = /^eyni (media|video|danışıq|hadisə)/.test(r.sebeb || "");
    const emn = state.emn[x.id] !== evvel ? state.emn[x.id] : undefined;
    // Ehtiyat mənbə də eyni yararsız faylı verirsə, ikinci dəfə emal etmə.
    const menbeHash = xeber && !r.hazir ? x.hash : undefined;
    process.send({ sorgular:vaxt.sorgular, hazir:r.hazir, kod:r.kod, menbeHash, yerli:x._az===true && Q.azSayilir(x), qati:eyni || r.kod==="oz_basliq" || (x.sahib && r.kod==="silinmir") || (!x.sahib && r.qati === true), sebeb:eyni ? "Bu video artıq göndərilib və ya göndərilir. Təkrarlamadım." : r.sebeb, emn, red:emn?.red }, () => process.exit(0));
  } catch {
    if (vaxt.bitdi()) process.send({sebeb:"10 dəqiqə həddi"}, () => process.exit(0));
    else { process.exitCode = 1; process.disconnect(); }
  }
});
const kinoHazir = () => Boolean(isler.get("kino")?.msg?.hazir);
const xeberHazir = () => xeberler.some(k=>!isler.get(k)?.catdirilir && Q.azSayilir(isler.get(k)?.msg?.hazir?.sec));
// Gedən və ya hazır olub göndərilməyən sahib və xəbər montajı.
const yarimciq = () => ["sahib",...xeberler].some(k => { const j = isler.get(k); return j && (!j.msg || j.msg.hazir); });
// Proses bağlananda montajçılar onu açıq saxlamasın: nəticəni alan yoxdur.
function dayandir({ kill = process.kill, tap = ovladlar } = {}) {
  let say = 0;
  // Faylı hələ endirilən işin PID-i yoxdur. Gecikmiş cavab işçi açmasın.
  const qalan = [...isler.values()];
  isler.clear();
  for (const job of qalan) {
    if (job.msg || !Number.isInteger(job.pid) || job.pid <= 1) continue;
    for (const pid of [job.pid,...tap(job.pid)]) try { kill(pid,"SIGKILL"); } catch {}
    say++;
  }
  return say;
}
const sahibGedir = () => isler.has("sahib");
module.exports = { yarimciq, dayandir, yolVer, ovladlar, isler, hazirla, prioritet, baxisAra, nov, namelum, kinoHazir, kinoQaytar, kinoQayitdi, xeberHazir, sahibGedir, xeberVaxti, caprazMontaj };
