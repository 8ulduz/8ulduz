// Müvəqqəti diaqnostika (bu budaqda): nitq sorğusunun HTTP statusu və xəta mətni. Heç nə yazılmır və paylaşılmır.
"use strict";
const fs=require("fs"),R=require("./v2/replika.cjs"),A=require("./v2/altyazi.cjs"),Y=require("./v2/yoxla.cjs");
const VS=require("./video-ssenari.cjs");
const U="https://generativelanguage.googleapis.com/v1beta/models";
const key=process.env.GEMINI_API_KEY;
const src=fs.readFileSync(require.resolve("./v2/replika.cjs"),"utf8");
const qayda=eval(src.match(/const qayda = (`[\s\S]*?`);/)[1]), sxem=eval("("+src.match(/const sxem=(\{[\s\S]*?\n\}\});/)[1]+")");
(async()=>{
  const ms=await (await fetch(U+"?pageSize=200",{headers:{"x-goog-api-key":key}})).json();
  const names=ms.models.map(m=>m.name.split("/").pop()).filter(n=>/flash/.test(n));
  console.log("MODELLER",names.join(" "));
  const b=await (await fetch(process.argv[2])).arrayBuffer(); fs.writeFileSync("k.mp4",Buffer.from(b));
  const rows=[{b:0.5,s:8},{b:8.4,s:16},{b:16.4,s:24}];
  const ses=A.sesHissesi("k.mp4",rows,undefined,true); console.log("SES",ses?.data?.length);
  const vaxt=rows.map((r,k)=>({sira:k+1,b:+(r.b-.5).toFixed(2),s:+(r.s-.5).toFixed(2)}));
  const parts=[{inline_data:ses},{text:qayda+JSON.stringify(vaxt)}];
  const kopya=f=>{const s=JSON.parse(JSON.stringify(sxem));f(s.properties.setirler);return s;};
  const V={cari:sxem,sxemsiz:null,maxsiz:kopya(s=>{delete s.maxItems}),max12:kopya(s=>{s.maxItems="12"})};
  const lite=names.filter(n=>/^gemini-\d.*flash-lite$/.test(n)).slice(-2), flash=names.filter(n=>/^gemini-\d+(\.\d+)?-flash$/.test(n)).slice(-1);
  for(const model of [...lite,...flash]) for(const [ad,s] of Object.entries(V)) {
    if(flash.includes(model)&&!["cari","sxemsiz"].includes(ad)) continue;
    const t=Date.now();
    try{
      const r=await fetch(`${U}/${model}:generateContent`,{method:"POST",signal:AbortSignal.timeout(60000),headers:{"x-goog-api-key":key,"content-type":"application/json"},
        body:JSON.stringify({contents:[{role:"user",parts}],generationConfig:{temperature:.3,maxOutputTokens:8000,responseMimeType:"application/json",...(s?{responseSchema:s}:{})}})});
      const j=await r.json();
      const m=(j.candidates?.[0]?.content?.parts||[]).filter(p=>!p.thought).map(p=>p.text).join("");
      console.log("SONUC",model,ad,r.status,(Date.now()-t)+"ms",r.ok?`${j.candidates?.[0]?.finishReason} ${m.length} simvol, oxundu=${!!R.oxu(Y.jsonOxu(m),rows.map(x=>[x.b,x.s]),0)} ${m.replace(/\s+/g," ").slice(0,500)}`:JSON.stringify(j.error).slice(0,600));
    }catch(e){console.log("SONUC",model,ad,e.name,(Date.now()-t)+"ms");}
    await new Promise(r=>setTimeout(r,4500));
  }
})();
