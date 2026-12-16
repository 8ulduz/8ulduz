"use strict";
// Yeganə avtomatik hava buraxılışı 8ulduz.az-ın sabah üçün öz proqnozudur.
// Xarici namizədin özünü "hava" və ya "own" adlandırması icazə vermir.
const Q = require("./qayda.cjs"), path = require("node:path");
const oz = new WeakSet();
const ozumuz = x => oz.has(x);
const sabah = now => Q.baku(now+86400e3).day;
function basla(env,now) {
  const hhmm = /^(?:[01]?\d|2[0-3]):[0-5]\d$/.test(env.HAVA_VAXT) ? env.HAVA_VAXT : "20:45";
  const [h,m] = hhmm.split(":").map(Number);
  return Q.gunBasi(now)+(60*h+m)*60000;
}
const vaxt = (env,now) => env.HAVA_VIDEO !== "0" && now >= basla(env,now);
function proqnoz(x) {
  if (!x || x.sahib || x.kino) return false;
  if (Q.havadir(x) || x.category === "hava") return true;
  const t = Q.linksiz([x.title,x.text || x.summary].filter(Boolean).join(" ")).toLocaleLowerCase("az");
  return /(?<!\p{L})(?:hava(?:nın)? (?:proqnoz|necə olacaq)|gözlənilən hava|(?:sabahın|günün) havası|weather forecast|прогноз погоды|hava durumu)/u.test(t) ||
    (/(?<!\p{L})(?:hava(?:nın)? (?:şərait|temperatur|yağıntılı|yağmursuz|dəyiş|sərinlə|soyuy)|yağış|leysan|sulu qar|qar yağ|yağıntı|külək(?! enerj)|dərəcə (?:isti|şaxta)|şaxta|duman)/u.test(t) &&
    /gözlənilir|yağacaq|əsəcək|olacaq|dəyişəcək|keçəcək|soyuyacaq|xəbərdarlıq|proqnoz/u.test(t));
}
function tutulub(state,gun,now) {
  return !!gun && state.posted.some(p => p.proqnoz === gun &&
    (p.nets?.some(n=>["facebook","instagram","youtube"].includes(n)) ||
     (p.proses && now-p.t*1000 < 900e3) || Object.keys(p.cehdVaxt||{}).some(n=>n!=="tiktok")));
}
// FFmpeg və səs ayrıca prosesdədir. Sosial hesabların açarlarını almır.
function buraxilis({fork = require("node:child_process").fork} = {}) {
  let is, hazir, sonra = 0;
  return ({state,env,now,dir,log,oyat}) => {
    const gun = sabah(now), start = basla(env,now);
    if (env.HAVA_VIDEO !== "1" || now < start-15*60000 || tutulub(state,gun,now)) return null;
    if (hazir && hazir.sec.proqnoz !== gun) hazir = null;
    if (hazir) {
      if (now < start || now < sonra) return null;
      if (!require("node:fs").existsSync(hazir.out) || !require("./son-kadr.cjs").temiz(hazir.sec,hazir.out)) hazir=null;
      else {
        // İlk açıq dərc üçün vaxt mənbə xəbərindən asılı deyil.
        // Qəbz və ya qeyri-müəyyən cavab alınanda tutulub() bağlayır.
        const sec = {...hazir.sec,publishedAt:new Date(now).toISOString(),_derc:now};
        oz.add(sec);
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
module.exports = { proqnoz, tutulub, vaxt, basla, sabah, ozumuz, buraxilis, novbe:buraxilis() };
