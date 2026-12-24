// Müvəqqəti sınaq: heç nə paylaşmır, model xidmətinə sorğu yoxdur.
const fs=require("fs"),path=require("path"),{spawnSync}=require("child_process");
const yeni=require("./zolaq.cjs"),kohne=require("./zolaq-kohne.cjs"),qur=yeni.qur,MD=require("./media.cjs"),D=process.env.NUMUNE;fs.mkdirSync(D,{recursive:true});
const L=[.6,.08,.39,.06],B=[.02,.655,.96,.17];
const V=[["demokrataz/22531",[B],[L]],["demokrataz/22502",[B],[L]],["demokrataz/22476",[B],[L]],["demokrataz/22491",[B],[L]],["lent_az/85063",[[.02,.72,.98,.18]],[]]];
(async()=>{for(const [id,z,o] of V)try{
  const h=await (await fetch("https://t.me/"+id+"?embed=1",{headers:{"User-Agent":"Mozilla/5.0"}})).text(),m=h.match(/<video[^>]*src="([^"]+)"/);
  const f="/tmp/v.mp4",ad=id.replace(/.*\//,"");fs.writeFileSync(f,Buffer.from(await (await fetch(m[1].replace(/&amp;/g,"&"))).arrayBuffer()));
  const p=MD.probe(f),d=Math.min(p.duration,15);const s=[f];
  for(const [n,fn] of [["yeni",qur]]){yeni.qur=fn;const out="/tmp/"+n+".mp4",t=Date.now();fs.rmSync(out,{force:true});
    const r=MD.render({file:f,out,title:"Sınaq videosu üçün başlıq yazısı",teze:true,trim:d<p.duration?d:0,duration:d,kadrlar:MD.kadrlar(f,"/tmp/kd"),yazilar:[],danisiq:[],obyektler:[],zolaqlar:z,ortuk:o,silVaxt:40});
    console.log("SINAQ",id,p.width+"x"+p.height,n,r.ok?"OK":r.sebeb,JSON.stringify(r.ic),((Date.now()-t)/1000).toFixed(1)+"s");s.push(out);}
  for(const [i,q] of [.25,.7].entries())spawnSync("ffmpeg",["-loglevel","error","-y",...s.flatMap(x=>["-ss",(d*q).toFixed(2),"-i",x]),"-filter_complex","[0:v]scale=360:640,setsar=1[a];[1:v]scale=360:640,setsar=1[b];[a][b]hstack=2","-frames:v","1","-q:v","3",D+"/"+ad+"-"+i+".jpg"],{stdio:"inherit"});
}catch(e){console.log("SINAQ",id,"səhv",e.message);}})();
