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
  const qruplar=[]; await R.dinle("k.mp4",y,san,{env,log,al:async p=>{qruplar.push(p);const v=JSON.parse(p[1].text.slice(p[1].text.lastIndexOf("[{")));return JSON.stringify({tam:true,setirler:v.map(x=>({sira:x.sira,b:x.b,dil:"en",m:"x".repeat(60),danisan:1,registr:"aşağı"}))});}});
  const {execSync}=require("child_process");
  const kohne=execSync("git show origin/main:.github/scripts/v2/replika.cjs",{encoding:"utf8"}).match(/const qayda = `([\s\S]*?)`;/)[1];
  for(const [g,p] of qruplar.entries()) for(const [ad,m,q] of [["kohne-3.5","gemini-3.5-flash-lite",1],["yeni-3.5","gemini-3.5-flash-lite",0],["kohne-3.1","gemini-3.1-flash-lite",1],["yeni-3.1","gemini-3.1-flash-lite",0]]) for(let k=0;k<4;k++){
    const v=p[1].text.slice(p[1].text.lastIndexOf("[{")),parts=q?[p[0],{text:kohne+v}]:p; let n;
    try{const r=await fetch("https://generativelanguage.googleapis.com/v1beta/models/"+m+":generateContent",{method:"POST",signal:AbortSignal.timeout(30000),headers:{"x-goog-api-key":process.env.GEMINI_API_KEY,"content-type":"application/json"},body:JSON.stringify({contents:[{role:"user",parts}],generationConfig:{temperature:.3,maxOutputTokens:8000,responseMimeType:"application/json",responseSchema:R.sxem}})});
      n=r.ok?niye(Y.jsonOxu(((await r.json()).candidates?.[0]?.content?.parts||[]).map(x=>x.text).join("")),JSON.parse(v)):r.status;}catch(e){n=e.name;}
    console.log("OLCU",id,"qrup"+g,ad,n); await new Promise(r=>setTimeout(r,2500)); }
}})();
