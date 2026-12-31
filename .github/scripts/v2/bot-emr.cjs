"use strict";
// Yeni, imzalı düymə əmri əvvəlki önbaxışın cavab vaxtından asılı deyil.
// Köhnə jurnaldakı qərar özü-özünə yeni tapşırığa çevrilmir.
const fs = require("node:fs"), path = require("node:path"), crypto = require("node:crypto");
const D = require("./duyme.cjs"), T = require("./tesdiq.cjs"), Q = require("./qayda.cjs");
const H = require("./hal.cjs"), R = require("./ritm.cjs"), P = require("./paylas.cjs");
const V = require("../veziyyet.cjs"), C = require("./catdir.cjs");
const Son = require("./son-kadr.cjs");
const iz = require("./qaralama.cjs").iz;
const GUN = 86400e3;
function yer(env,dir) { return env.GITHUB_ACTIONS === "true" ? ".video-v2" : dir; }
function paketYolu(g,env,dir) {
  if (!/^[a-f0-9]{64}$/.test(g.iz) || (g.nusxe!==undefined && !/^[a-f0-9]{16}$/.test(g.nusxe))) return null;
  return path.join(yer(env,dir),g.iz+(g.nusxe ? "-"+g.nusxe : "")+".enc");
}
function kilid(q) { return "onbaxis-" + q.token + "-" + q.mesaj; }
// Keşdən böyük fayl silinəndə də dəqiq mənbə, silinmə və təkrar yoxlamaları qalır.
function yaddaSaxla(state,g,x,env) {
  const qeyd = V.seal({x,iz:g.iz},env.TELEGRAM_BOT_TOKEN,kilid(g));
  state.onbaxis = {...state.onbaxis,[kilid(g)]:qeyd};
  const adlar = Object.keys(state.onbaxis);
  for (const k of adlar.slice(0,-500)) delete state.onbaxis[k];
}
function fayliTap(q,g,{state,env,dir},file) {
  const key = env.TELEGRAM_BOT_TOKEN;
  const qeyd = state.onbaxis?.[kilid(q)];
  const arxiv = qeyd && V.unseal(qeyd,key,kilid(q));
  if (g && /^[a-f0-9]{64}$/.test(g.iz)) {
    const enc = paketYolu(g,env,dir);
    if (enc && fs.existsSync(enc)) {
      const d = V.unseal(fs.readFileSync(enc,"utf8"),key,"montaj-"+g.iz);
      if (d.tesdiq?.mesaj !== q.mesaj || d.tesdiq.t !== g.t || d.sahib ||
          T.tokenOf(d.x.id) !== q.token || (arxiv && arxiv.iz !== g.iz)) throw Error();
      fs.writeFileSync(file,Buffer.from(d.video,"base64"),{mode:0o600});
      if (iz(file) !== g.iz) throw Error();
      return {x:d.x,iz:g.iz,hazir:true};
    }
  }
  return arxiv || {};
}
function temizle(state,g,env,dir) {
  if (!g) return;
  state.gozle = state.gozle.filter(v=>v!==g);
  const enc=paketYolu(g,env,dir);
  if (!enc || state.gozle.some(v=>v.iz===g.iz && v.nusxe===g.nusxe)) return;
  fs.rmSync(enc,{force:true});
  // Keşin əsas adını qalan ilk paket saxlayır. Köçürmə alınmasa
  // paketin ayrıca adı qüvvədə qalır.
  if (!g.nusxe) {
    const qalan=state.gozle.find(v=>v.iz===g.iz && v.nusxe);
    if (qalan) {
      try {
        fs.renameSync(paketYolu(qalan,env,dir),enc);
        delete qalan.nusxe;
      } catch { /* müvəqqəti fayl artıq ayrıca oxunur */ }
    }
  }
}
// Rədd və qəbul edilmiş başlıq dəyişikliyi köhnə mesaja verilmiş
// icazəni bağlayır. Əmrlər eyni oxunuşda və ya tərs sıra ilə gələ bilər.
function bagla(state,env,dir,list,now) {
  const key=env.TELEGRAM_BOT_TOKEN;
  if (!key) return;
  for (const q of list) {
    if (!q || !["redd","basliq"].includes(q.qerar) || !Number.isSafeInteger(q.t) ||
        !Number.isSafeInteger(q.mesaj) || q.mesaj<=0 || !/^[a-f0-9]{12}$/.test(q.token) ||
        q.t>now+30000 || now-q.t>2*GUN || q.imza!==D.imza(key,q)) continue;
    const k=kilid(q), basliq=state.basliqEmr?.[k];
    if (q.qerar==="basliq" && (!basliq || basliq.bitdi || basliq.q.imza!==q.imza)) continue;
    const e=(state.botEmr ||= {})[k] ||= {t:q.t};
    e.t=Math.max(e.t,q.t);
    e.bitdi=true;
    const g=state.gozle?.find(v=>v.token===q.token && v.mesaj===q.mesaj && !v.yalnizTikTok);
    if (g) {
      temizle(state,g,env,dir);
      if (q.qerar==="redd") (state.baxildi ||= {})[g.id]=now+GUN;
    }
  }
}
function eyniId(id,token) {
  if (!id) return false;
  const s=String(id);
  return T.tokenOf(s)===token || T.tokenOf(s.replace(/^(tg-[\w]+)-(\d+)$/,"$1/$2"))===token;
}
async function isle(ctx, list) {
  const {state,env,f,dir,log,now,opts,VE,VTK,silinib,siyaset,sahibNetice,sahibPaket} = ctx;
  if (!env.SAHIB_TELEGRAM || !env.TELEGRAM_BOT_TOKEN) return;
  const emrler = state.botEmr ||= {};
  for (const [id,e] of Object.entries(emrler)) if (now-e.t > 2*GUN) delete emrler[id];
  // Rədd eyni mesaja bağlıdır. Başqa qabaqcadan göndərilmiş faylı dəyişmir.
  const redd = new Set(list.filter(q=>q?.qerar==="redd" && q.imza===D.imza(env.TELEGRAM_BOT_TOKEN,q)).map(kilid));
  for (const q of list) {
    if (!q?.emr || now-q.t > GUN || q.t > now+30000 || redd.has(kilid(q))) continue;
    const a = D.ac(q,env);
    if (!a || a.date*1000 > q.t+30000) continue;
    const k=kilid(q), e=emrler[k] ||= {t:q.t};
    if (e.bitdi || e.sonra>now) continue;
    const g = state.gozle?.find(v=>v.mesaj===q.mesaj && v.token===q.token && !v.yalnizTikTok);
    const id = "tgfile-" + crypto.createHmac("sha256",env.TELEGRAM_BOT_TOKEN)
      .update("onbaxis|"+q.token).digest("hex").slice(0,32);
    const evvel = state.posted.some(p=>p.id===id || eyniId(p.id,q.token) || eyniId(p._avtoId,q.token)) ||
      state.sahibBitdi?.some(v=>v===id || eyniId(v,q.token));
    if (evvel) { e.bitdi=true; temizle(state,g,env,dir); continue; }
    if (ctx.fasilə || ctx.sahibGozleyir || !R.plan(state,now,env).sahib.length) return;
    const file=path.join(dir,id+".mp4");
    const temizFile=path.join(dir,id+"-temiz.mp4");
    const dayan = async (sebeb,qati=false) => {
      e.sonra=now+60000;
      if (qati) { e.bitdi=true; temizle(state,g,env,dir); }
      log("v2 tesdiq: " + (qati?"dayandı":"yenidən yoxlanacaq") + " — " + sebeb);
      if (!e.bildirildi || qati) {
        e.bildirildi=true;
        await (opts.bildir || require("../sahib-bot.cjs").bildir)(env,
          a.title+"\n"+sebeb+(qati?"":" Yenidən yoxlayacağam."),f).catch(()=>false);
      }
    };
    try {
      const b = fayliTap(q,g,ctx,file);
      if (b.x && (T.tokenOf(b.x.id)!==q.token || b.x.title?.slice(0,180).trim()!==a.title)) throw Error();
      if (!b.hazir) {
        const r=await (opts.tesdiqFayl || require("./tesdiq-fayl.cjs").al)(a,{env,f,file});
        if (!r.ok) { await dayan(r.sebeb,r.qati); continue; }
        if (r.hash!==iz(file) || (b.iz && b.iz!==r.hash)) throw Error();
        b.iz=r.hash;
      }
      // Botun əvvəlki kartında mənbə obyekti qalmayıbsa, imza ilə alınan
      // Telegram faylı şəxsi tapşırıqdır. Onu mənbəyi naməlum xarici
      // xəbər kimi yoxlama. Arxivdəki mənbə varsa ilkin qaydaları saxla.
      const x = b.x || {id,tur:"tgfile",sahib:true,sahibBot:1,nov:"sahib",
        title:a.title,text:a.title,hash:b.iz,_tgHash:b.iz,duration:a.duration};
      if (!Q.menaliBasliq(x.title, { sahib: !!x.sahib }) || VTK.silinibTekrar(x,silinib,now) ||
          VE.blokSebebi(x,{env,state:{emn:state.emn},fayl:file}) ||
          (!VE.istisnaVar(x,env) && siyaset(x))) {
        await dayan("Video başlıq, silinmə və ya təhlükəsizlik yoxlamasından keçmədi.",true); continue;
      }
      let hazir=file;
      if (!Son.temiz(x,file)) {
        let izler;
        const sebeb=await (opts.sonYoxla || Son.yoxla)(file,{env,log,f,opts,qaliq:q=>{ izler=q; }});
        if (iz(file)!==b.iz) throw Error();
        if (izler) {
          // Yalnız yeni, imzalı şəxsi əmr. Köhnə qərar özü işə düşmür.
          if (!await Son.onbaxis(file,temizFile,b.iz,izler,{env,log,f,opts})) {
            await dayan("Mənbənin loqosu və ya yazısı hələ təmizlənir."); continue;
          }
          x.onbaxisIz=b.iz;
          hazir=temizFile;
        } else if (sebeb) { await dayan("Son kadr yoxlaması tamamlanmadı."); continue; }
        Son.qeyd(x,hazir);
        if (iz(file)!==b.iz) throw Error();
      }
      // Hazır videoya ikinci dəfə başlıq vurulmur. Eyni rezerv və hesab
      // qəbzləri birbaşa Telegram faylında olduğu kimi işləyir.
      Object.assign(x,{sahib:true,sahibBot:1,nov:"sahib",tesdiqli:true,botTesdiq:true,
        gelib:new Date(q.t).toISOString()});
      if (Q.tekrar(x,state,now)) { await dayan("Bu video artıq göndərilib və ya göndərilir.",true); continue; }
      const saat=ctx.saat || (()=>env.GITHUB_ACTIONS==="true"?Date.now():now);
      if (ctx.sonQerar && !await ctx.sonQerar()) continue;
      const t=saat();
      // Fayl alınarkən sahibin yeni əmri, fasilə və ya geri götürülmüş
      // paket əvvəlki plan üzrə dərcə çevrilməsin.
      const legv=()=>saat()-q.t>GUN || e.bitdi || (g && !state.gozle?.includes(g));
      const yoxla=()=>{
        const plan=ctx.cari?.();
        if (plan?.fasilə || plan?.sahibGozleyir || legv()) return "düymə əmri artıq qüvvədə deyil";
        return require("./nezaret.cjs").sebeb(state,x,saat());
      };
      if (yoxla()) continue;
      const rez=await (opts.rezerv || H.rezerv)(state,x,{env,fetch:f,now:t,yoxla});
      if (!rez.ok) { e.sonra=now+12000; return {secildi:x.id}; }
      // Uzaq yazı gedərkən qərar dəyişə bilər. Heç bir hesaba sorğu
      // getməyib. Fasilə müvəqqətidirsə qüvvədəki imzalı əmri saxla.
      if (yoxla()) {
        await H.bitir(state,x,t,[],env,f);
        const saxla=!legv();
        e.bitdi=true;
        temizle(state,g,env,dir);
        if (saxla) sahibPaket(state,env,dir,hazir,x,saat(),[],[]);
        return {secildi:x.id,post:[]};
      }
      e.bitdi=true;
      temizle(state,g,env,dir);
      const gonder=async out=>{
        const nets=await (opts.paylas || P.paylas)(out,x,{env,fetch:f,log,state,tesdiq:hazir===file?b.iz:"",
          yalniz:rez.yalniz,qebz:H.qebz(state,x,env,f)});
        const post=nets.map(n=>n.net);
        await H.bitir(state,x,t,post,env,f,nets.qeyriMueyyen);
        const r=sahibPaket(state,env,dir,out,x,saat(),nets,rez.yalniz);
        await sahibNetice?.(x,r,nets);
        log("v2 post: düymə əmri — " + post.join(", "));
        return {secildi:x.id,post,links:nets};
      };
      if (env.VIDEO_V2_MONTAJ!=="1") return await gonder(hazir);
      C.basla(hazir,gonder,log);
      return {secildi:x.id};
    } catch {
      await dayan(e.bitdi?"Dərc cavabı təsdiqlənmədi. Təkrarlamadım.":"Təsdiqlənmiş videonu yoxlamaq alınmadı.",!!e.bitdi);
    } finally { fs.rmSync(file,{force:true}); fs.rmSync(temizFile,{force:true}); }
  }
}
module.exports={isle,yaddaSaxla,bagla,paketYolu,temizle};
