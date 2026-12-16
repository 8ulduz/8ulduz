"use strict";
// Yeganə avtomatik hava buraxılışı 8ulduz.az-ın sabah üçün öz proqnozudur.
// Xarici namizədin özünü "hava" və ya "own" adlandırması icazə vermir.
const Q = require("./qayda.cjs"), path = require("node:path");
const oz = new WeakMap();
const ozumuz = x => oz.has(x) && oz.get(x)===x.hash && x.hash===x.temizIz;
const sabah = now => Q.baku(now+86400e3).day;
function basla(env,now) {
  const hhmm = /^(?:[01]?\d|2[0-3]):[0-5]\d$/.test(env.HAVA_VAXT) ? env.HAVA_VAXT : "20:45";
  const [h,m] = hhmm.split(":").map(Number);
  return Q.gunBasi(now)+(60*h+m)*60000;
}
const vaxt = (env,now) => env.HAVA_VIDEO !== "0" && now >= basla(env,now);
const proqnoz = Q.proqnoz;
// İlk cəhd də daxil olmaqla hesaba ən çox üç göndəriş. Hər yeni
// cəhddə bütün əvvəlki rezervlərin qəbzlərini birlikdə nəzərə al.
// Yarımçıq, köhnə və ya başqa montaja aid qeydlə təkrar açılmır.
function qalan(state,gun,now,env={},x={}) {
  const evvel = state.posted.filter(p=>p.proqnoz===gun);
  const hedef = require("./ritm.cjs").hedefler(env,x);
  if (!evvel.length) return hedef;
  if (evvel.some(p=>p.proses || p.id!=="hava-"+gun || p.nov!=="hava" || p.pay!=="az" ||
      !p.hash || (x.hash && p.hash!==x.hash) || !Array.isArray(p.havaQalan) ||
      !Array.isArray(p.hedefler) || !Array.isArray(p.nets) || !p.bitdi || now-p.bitdi<60000)) return [];
  const aciq = hedef.filter(n=>evvel.every(p=>p.havaQalan.includes(n) && !p.nets.includes(n) &&
    !Object.hasOwn(p.cehdVaxt||{},n)) && evvel.filter(p=>p.hedefler.includes(n)).length<3);
  return aciq.some(n=>n!=="tiktok") ? aciq : [];
}
function tutulub(state,gun,now,env,x) {
  return !!gun && !qalan(state,gun,now,env,x).length;
}
// FFmpeg və səs ayrıca prosesdədir. Sosial hesabların açarlarını almır.
function buraxilis({fork = require("node:child_process").fork} = {}) {
  let is, hazir, sonra = 0;
  return ({state,env,now,dir,log,oyat}) => {
    const gun = sabah(now), start = basla(env,now);
    if (hazir && hazir.sec.proqnoz !== gun) hazir = null;
    if (env.HAVA_VIDEO !== "1" || now < start-15*60000 || tutulub(state,gun,now,env,hazir?.sec)) return null;
    if (hazir) {
      if (now < start || now < sonra) return null;
      if (!require("node:fs").existsSync(hazir.out) || !require("./son-kadr.cjs").temiz(hazir.sec,hazir.out)) hazir=null;
      else {
        // Bu, öz buraxılışımızdır. Yeni cəhd yalnız hələ göndərilməmiş
        // hesaba gedir. Rezerv zamanı da imza, hesab və hədlər yoxlanır.
        const sec = {...hazir.sec,publishedAt:new Date(now).toISOString(),_derc:now};
        oz.set(sec,sec.hash);
        return {...hazir,sec,ilk:now,tEnd:now};
      }
    }
    if (is || now < sonra) return null;
    const yer = path.resolve(dir,"oz-hava");
    const envIs = Object.fromEntries(["PATH","HOME","LANG","TMPDIR","PYTHONPATH","VIDEO_PYTHON","VIDEO_SES_MOTOR","VIDEO_SES","OPEN_METEO_API_KEY"]
      .filter(k=>env[k]).map(k=>[k,env[k]]));
    envIs.VIDEO_PRESET="superfast";
    sonra=now+60000;
    const child = is = fork(__filename,[yer],{env:envIs,execArgv:[],timeout:720000,stdio:["ignore","ignore","ignore","ipc"]});
    const bitdi = () => {
      if (is!==child) return;
      is=null;
      if (!hazir) log("v2 hava: proqnoz və ya montaj alınmadı, yenidən yoxlanacaq");
      oyat?.();
    };
    child.once("error",bitdi);
    child.once("exit",bitdi);
    child.once("message", x=>{
      if (is!==child || !x || x.id!=="hava-"+gun || x.gun!==Q.baku(now).day || x.proqnoz!==gun ||
          x.source!=="8ULDUZ" || x.tur!=="hava" || x.sahib || x.kino || x.url || !x.own) return;
      const out = path.join(yer,"video.mp4");
      try {
        if (!x.hash || x.hash!==require("./media.cjs").hash(out)) return;
        require("./son-kadr.cjs").qeyd(x,out);
      } catch { return; }
      sonra=0;
      hazir={out,sec:x,endirme:0,tercume:0,montaj:Math.max(0,Date.now()-now)};
      log("v2 hava: hazırdır, proqnoz "+gun);
      oyat?.();
    });
    log("v2 hava: 8ulduz.az proqnozu hazırlanır, "+gun);
  };
}
if (require.main===module) {
  require("./oz-proqnoz.cjs").hazirla({dir:process.argv[2],env:process.env,now:Date.now(),log:()=>{}})
    .then(({sec})=>process.send(sec,()=>process.exit(0)))
    .catch(()=>{process.exitCode=1;});
}
module.exports = { proqnoz, tutulub, qalan, vaxt, basla, sabah, ozumuz, buraxilis, novbe:buraxilis() };
