"use strict";
// Birinci hesabın qəbzi olan montaj boş yer gözləyən ikinci Meta
// hesabı üçün saxlanır. Xəbər, hava, təsdiq və sahib bu yola düşmür.
const fs=require("node:fs"), path=require("node:path");
const V=require("../veziyyet.cjs"), H=require("./hal.cjs"), R=require("./ritm.cjs");
const Q=require("./qayda.cjs"), Son=require("./son-kadr.cjs"), C=require("./catdir.cjs");
const ad=g=>"kino-"+g.iz;
const yol=(g,env,dir)=>path.join(env.GITHUB_ACTIONS==="true"?".video-v2":dir,ad(g)+".enc");
const meta=["facebook","instagram"];
function saxla(state,x,file,{env,dir,log}) {
  if (!x.kino || x.sahib || x.tesdiqli || !Q.avtomatik(x) || !env.TELEGRAM_BOT_TOKEN) return;
  const p=state.posted.findLast(p=>p.id===String(x.id));
  if (!p?.hedefler || p.proses || !meta.some(n=>p.nets.includes(n)) || p.kinoIz!==x.temizIz) return;
  const net=meta.find(n=>R.hedefler(env,x).includes(n) && !p.hedefler.includes(n) && !p.nets.includes(n) && !p.cehdVaxt?.[n]);
  if (!net || !Son.temiz(x,file)) return;
  const g={id:p.id,net,rezT:p.t,iz:p.kinoIz};
  const enc=yol(g,env,dir);
  fs.mkdirSync(path.dirname(enc),{recursive:true});
  fs.writeFileSync(enc,V.seal({...g,x,video:fs.readFileSync(file,"base64")},env.TELEGRAM_BOT_TOKEN,ad(g)),{mode:0o600});
  state.kinoNovbe=g;
  log("v2 montaj: səhnə saxlanıldı, növbədə "+net);
}
async function isle({state,env,dir,log,now,f,opts,blokla,gozle}) {
  const g=state.kinoNovbe;
  if (!g) return;
  if (!/^[a-f0-9]{64}$/.test(g.iz) || !meta.includes(g.net)) { delete state.kinoNovbe; return; }
  const enc=yol(g,env,dir);
  const sil=()=>{
    if (state.kinoNovbe===g) delete state.kinoNovbe;
    fs.rmSync(enc,{force:true});
  };
  const p=state.posted.findLast(p=>p.id===g.id);
  if (!p || p.t!==g.rezT || now-p.t*1000>=1800000 || Q.gunBasi(now)!==Q.gunBasi(p.t*1000) ||
      p.kinoIz!==g.iz || p.nets.includes(g.net) || p.cehdVaxt?.[g.net] || p.hedefler?.includes(g.net)) return sil();
  if (gozle || g.sonra>now || !R.plan(state,now,env,{kino:true}).diger.includes(g.net)) return;
  // Hər dövrədə böyük faylı açma. Eyni işçinin ikinci cəhdini də saxla.
  g.sonra=now+30000;
  const file=path.join(dir,ad(g)+".mp4");
  try {
    const a=V.unseal(fs.readFileSync(enc,"utf8"),env.TELEGRAM_BOT_TOKEN,ad(g)), x=a?.x;
    if (!x || String(x.id)!==g.id || a.net!==g.net || a.rezT!==g.rezT || a.iz!==g.iz ||
        x.temizIz!==g.iz || p.hash!==x.hash || !x.kino || x.sahib || x.tesdiqli || !Q.avtomatik(x)) return sil();
    fs.writeFileSync(file,Buffer.from(a.video,"base64"),{mode:0o600});
    if (!Son.temiz(x,file) || blokla(x,file)) return sil();
    const r=await H.rezerv(state,x,{env,fetch:f,now,kinoQalan:g});
    if (!r.ok) return;
    C.basla(file,async copy=>{
      if (R.gonderisBagli(state,g.net,x,Math.max(now,state.nezaretFasile?.t || 0))) return;
      const nets=await (opts.paylas || require("./paylas.cjs").paylas)(copy,x,{
        env,fetch:f,log,state,yalniz:r.yalniz,qebz:H.qebz(state,x,env,f)});
      const catdi=nets?.some(n=>n.net===g.net);
      if (catdi) await H.bitir(state,x,now,[g.net],env,f);
      log("v2 post: səhnə "+g.net+(catdi?" çatdı":" qəbz yoxdur"));
    },log);
    sil();
    return g.id;
  } catch {
    log("v2 montaj: səhnənin növbəsi yoxlanmadı");
  } finally { fs.rmSync(file,{force:true}); }
}
module.exports={saxla,isle};
