// Müvəqqəti diaqnostika (bu budaqda): nitq mərhələsi hansı yoxlamada dayanır. Heç nə yazılmır və paylaşılmır.
"use strict";
const fs=require("fs"),R=require("./v2/replika.cjs"),A=require("./v2/altyazi.cjs"),Y=require("./v2/yoxla.cjs"),VS=require("./video-ssenari.cjs");
const D=process.env.HOME+"/.cache/dil-asr",log=s=>console.log("  LOG",String(s).slice(0,220));
const niye=(j,v)=>{ if(!j)return "JSON yox"; if(j.tam!==true)return "tam="+j.tam; let i=0;const r=j.setirler||[];
  for(const x of v){ if(r[i]?.sira!==x.sira) return `sira ${x.sira} yerində ${r[i]?.sira}`; let st=x.b;
    do{const c=r[i++],n=r[i],e=n?.sira===x.sira?n.b:x.s; const p=[]; if(Math.abs(c.b-st)>.45)p.push(`vaxt ${c.b}/${st}`); if(!(e>st&&e<=x.s))p.push(`son ${e}/${x.s}`);
      if(!/^[a-z]{2,3}$/.test(c.dil)||/^(az|tr|aze|tur|und)$/.test(c.dil))p.push("dil "+c.dil); if(!c.m?.trim())p.push("boş"); if(e-st>3&&(c.m||"").replace(/\s/g,"").length<e-st)p.push("qısa mətn");
      if(p.length)return `sira ${x.sira}: ${p.join(", ")}`; st=e;}while(r[i]?.sira===x.sira);} return i===r.length?"KEÇDİ":"artıq sətir"; };
(async()=>{ for(const [id,u,san] of JSON.parse(process.env.VIDEOLAR)){
  console.log("VIDEO",id); fs.writeFileSync("k.mp4",Buffer.from(await (await fetch(u)).arrayBuffer()));
  const env={...process.env,YAZI_MODEL:"small",YAZI_SANIYE:String(san),VIDEO_DINLE_QOVLUQ:D,YAZI_DEQIQ_QOVLUQ:D};
  const t=Date.now(),y=A.yaz("k.mp4",{env,log}); console.log("YAZI",Date.now()-t,"ms",y&&JSON.stringify({...y,metn:(y.metn||"").slice(0,200),hisseler:y.hisseler?.length}));
  if(!y?.xarici_aralar?.length) continue;
  for(let k=0;k<2;k++) try{ const r=await R.dinle("k.mp4",y,san,{env,log,al:async parts=>{
    const v=JSON.parse(parts[1].text.slice(parts[1].text.lastIndexOf("[{")));
    let son=""; for(let c=0;c<3;c++){ const info={kadrSchema:R.sxem,canliKadr:true}; const raw=await VS.gemini(parts,env.GEMINI_API_KEY,fetch,log,Y.yoxlaMuhit(env),info);
      const q=niye(Y.jsonOxu(raw),v); console.log("CAVAB",info.model,q,"aralıq",JSON.stringify(v),q==="KEÇDİ"?"":String(raw).replace(/\s+/g," ").slice(0,900)); son=raw; if(q==="KEÇDİ")break; }
    return son; }}); console.log("NƏTİCƏ",!!r,r&&r.hisseler.length); }catch(e){console.log("XƏTA",e.code,e.message);}
}})();
