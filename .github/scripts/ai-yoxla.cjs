// Müvəqqəti diaqnostika (bu budaqda): tərcümənin hansı sətri hansı yoxlamada düşür. Heç nə yazılmır və paylaşılmır.
"use strict";
const fs=require("fs"),A=require("./v2/altyazi.cjs"),Y=require("./v2/yoxla.cjs");
const D=process.env.HOME+"/.cache/dil-asr",log=()=>{};
(async()=>{ for(const [id,u,san] of JSON.parse(process.env.VIDEOLAR)){
  fs.writeFileSync("k.mp4",Buffer.from(await (await fetch(u)).arrayBuffer()));
  const env={...process.env,YAZI_MODEL:"small",YAZI_SANIYE:String(san),VIDEO_DINLE_QOVLUQ:D,YAZI_DEQIQ_QOVLUQ:D};
  const y=A.yaz("k.mp4",{env,log}),his=A.hisseler(y,san); console.log("SETIRLER",JSON.stringify(his));
  for(let k=0;k<4;k++) try{ const cues=await A.tamamla(his,[],async(rows,ctx)=>{
      const ses=ctx.qaralama?A.sesHissesi("k.mp4",rows):null; let raw=null;
      const j=await Y.sorgu(Y.YOXLA+JSON.stringify({basliq:"Manqalda alovu söndürməyin üsulu",duzelt:true,tercume:true,hisseler:rows,qismen:true,...ctx}),[],{env,fetch,log,ses,
        gemini:async(p,e,f,l)=>raw=await Y.defaultGemini(p,e,f,l)});
      const r=Y.jsonOxu(raw),az=Y.basliqOxu(j)?.altyazi;
      console.log("SORGU",k,"sətir",rows.length,ctx.qaralama?"redaktə":"ilkin",ctx.yeniden?"yenidən":"",raw==null?"CAVABSIZ":"", "ses",!!ses);
      rows.forEach((h,i)=>{ if(!az?.[i]?.m) console.log("  DÜŞDÜ",i,JSON.stringify(h.m),"=>",JSON.stringify(r?.setirler?.[i]),JSON.stringify(r?.yoxlama?.[i]),"mətn yoxlaması:",!!Y.tercumeSetri(h.m,r?.setirler?.[i])); });
      return az; },true); console.log("NƏTİCƏ",k,cues.length+"/"+his.length); }catch(e){console.log("XƏTA",k,e.code,e.message);}
}})();
