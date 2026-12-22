// Müvəqqəti diaqnostika (bu budaqda): canlı sxemlərin hər modeldə HTTP statusu. Heç nə yazılmır və paylaşılmır.
"use strict";
const fs=require("fs"),{execFileSync}=require("child_process"),VS=require("./video-ssenari.cjs"),Y=require("./v2/yoxla.cjs");
const U="https://generativelanguage.googleapis.com/v1beta/models",key=process.env.GEMINI_API_KEY;
(async()=>{
  const b=await (await fetch(process.argv[2])).arrayBuffer(); fs.writeFileSync("k.mp4",Buffer.from(b));
  execFileSync("ffmpeg",["-y","-v","error","-ss","5","-i","k.mp4","-frames:v","1","-vf","scale=360:-2","k.jpg"]);
  const img={inline_data:{mime_type:"image/jpeg",data:fs.readFileSync("k.jpg").toString("base64")}};
  const sira=[];
  const saxta=async(u,o)=>{ if(!/generateContent/.test(u)) return fetch(u,o); sira.push(u.match(/models\/([^:]+)/)[1]); return new Response("{}",{status:500}); };
  const S={},asl=VS.gemini;
  await asl([img,{text:"x"}],key,saxta,()=>{},{...process.env,GEMINI_API_KEY_2:"",GEMINI_API_KEY_3:""},{canliKadr:true});
  console.log("SIRA",sira.join(" "));
  VS.gemini=async(p,k,f,l,e,i)=>{S.son=i.kadrSchema;return null;};
  for(const [ad,t] of [["kadr",Y.PROMPT],["basliq",Y.YOXLA],["sonkadr",Y.ORTUK_YOXLA]]){await Y.defaultGemini([img,{text:t}],process.env,fetch,()=>{});S[ad]=S.son;}
  delete S.son;
  const m={type:"STRING"},sx={type:"STRING",enum:["1t","2t","3t","1c","2c","3c","0"]};
  for(const n of [12,25,40]){const N=String(n);
    S["tercume"+n]={type:"OBJECT",required:["setirler"],properties:{setirler:{type:"ARRAY",minItems:N,maxItems:N,items:m}}};
    S["yoxlama"+n]={type:"OBJECT",required:["setirler","yoxlama"],properties:{setirler:{type:"ARRAY",minItems:N,maxItems:N,items:m},yoxlama:{type:"ARRAY",minItems:N,maxItems:N,items:{type:"OBJECT",required:["menbe","ceviri","tam"],properties:{menbe:sx,ceviri:sx,tam:{type:"BOOLEAN"}}}}}};
  }
  for(const model of [...new Set(sira)]) for(const [ad,s] of Object.entries(S)){
    if(!/lite/.test(model)&&!["kadr","yoxlama12"].includes(ad)) continue;
    const n=+(ad.match(/\d+/)||[0])[0],t=Date.now();
    const parts=n?[{text:`${n} qısa cümləni Azərbaycan dilinə çevir, JSON ver: `+JSON.stringify(Array.from({length:n},(_,i)=>`Line ${i+1} is ready.`))}]:[img,{text:"Kadrı təsvir et, JSON ver."}];
    let q="";
    try{const r=await fetch(`${U}/${model}:generateContent`,{method:"POST",signal:AbortSignal.timeout(45000),headers:{"x-goog-api-key":key,"content-type":"application/json"},
      body:JSON.stringify({contents:[{role:"user",parts}],generationConfig:{temperature:.3,maxOutputTokens:8000,responseMimeType:"application/json",responseSchema:s}})});
      const j=await r.json();q=r.status+" "+(r.ok?j.candidates?.[0]?.finishReason:JSON.stringify(j.error?.message).slice(0,170));}catch(e){q=e.name;}
    console.log("SONUC",model,ad,(Date.now()-t)+"ms",q);
    await new Promise(r=>setTimeout(r,4300));
  }
})();
