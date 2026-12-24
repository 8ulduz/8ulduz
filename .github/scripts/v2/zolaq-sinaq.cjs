// Müvəqqəti sınaq: heç nə paylaşmır, model xidmətinə sorğu yoxdur.
const fs=require("fs"),{spawnSync}=require("child_process"),MD=require("./media.cjs"),D=process.env.NUMUNE;fs.mkdirSync(D,{recursive:true});
const L=[.6,.08,.39,.06],B=[.02,.655,.96,.17];
const V=[["demokrataz/22502",[B],[L]],["demokrataz/22476",[B],[L]],["demokrataz/22491",[B],[L]]];
(async()=>{for(const [id,z,o] of V)try{
  const h=await (await fetch("https://t.me/"+id+"?embed=1",{headers:{"User-Agent":"Mozilla/5.0"}})).text(),m=h.match(/<video[^>]*src="([^"]+)"/);
  const f="/tmp/v.mp4",ad=id.replace(/.*\//,"");fs.writeFileSync(f,Buffer.from(await (await fetch(m[1].replace(/&amp;/g,"&"))).arrayBuffer()));
  const p=MD.probe(f),d=Math.min(p.duration,25),s=[];
  for(const b of [40,20,10,5]){const out="/tmp/b"+b+".mp4",t=Date.now();fs.rmSync(out,{force:true});
    const r=MD.render({file:f,out,title:"Sınaq videosu üçün başlıq yazısı",teze:true,trim:d<p.duration?d:0,duration:d,kadrlar:MD.kadrlar(f,"/tmp/kd"),yazilar:[],danisiq:[],obyektler:[],zolaqlar:z,ortuk:o,silVaxt:b});
    console.log("SINAQ",id,"tam",p.duration,"götürülən",d,"büdcə",b,r.ok?"OK":r.sebeb,((Date.now()-t)/1000).toFixed(1)+"s");s.push(out);}
  for(const [i,q] of [.25,.7].entries())spawnSync("ffmpeg",["-loglevel","error","-y",...s.flatMap(x=>["-ss",(d*q).toFixed(2),"-i",x]),"-filter_complex",s.map((_,k)=>`[${k}:v]crop=iw*.55:ih*.22:iw*.45:0,scale=520:-2,setsar=1[a${k}]`).join(";")+";"+s.map((_,k)=>`[a${k}]`).join("")+"vstack=4","-frames:v","1","-q:v","2",D+"/"+ad+"-"+i+".jpg"],{stdio:"inherit"});
}catch(e){console.log("SINAQ",id,"səhv",e.message);}})();
