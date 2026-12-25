// Müvəqqəti sınaq: heç nə paylaşmır, model xidmətinə sorğu yoxdur.
const fs=require("fs"),path=require("path"),{spawnSync}=require("child_process"),D=process.env.NUMUNE;fs.mkdirSync(D,{recursive:true});
const kok=process.cwd(),Z=[.16,.88,.68,.11];
(async()=>{const id="2136158715157926391",f="/tmp/"+id+".mp4";
 const j=await (await fetch("https://api.fxtwitter.com/status/"+id)).json();fs.writeFileSync(f,Buffer.from(await (await fetch(j.tweet.media.videos[0].url)).arrayBuffer()));
 const vid=(ad,file)=>spawnSync("ffmpeg",["-loglevel","error","-y","-ss","2","-i",file,"-vf","fps=1/3,scale=420:-2,tile=6x2","-frames:v","1","-q:v","3",D+"/"+ad+".jpg"],{stdio:"inherit"});
 const six=(ad,file)=>spawnSync("ffmpeg",["-loglevel","error","-y","-ss","20.5","-i",file,"-vf","fps=4,scale=420:-2,tile=6x2","-frames:v","1","-q:v","3",D+"/"+ad+"-six.jpg"],{stdio:"inherit"});
 vid("asl",f);six("asl",f);
 for(const [v,yer] of [["yeni",kok],["kohne",kok+"/kohne"]]){
  const MD=require(path.join(yer,".github/scripts/v2/media.cjs")),VB=require(path.join(yer,".github/scripts/video-berpa.cjs")),ZL=require(path.join(yer,".github/scripts/v2/zolaq.cjs"));
  const p=MD.probe(f),q=VB.olc({file:f,zolaqlar:[Z],duration:p.duration});
  console.log("SINAQ",v,p.width+"x"+p.height,p.duration,"olc",JSON.stringify(q),"nitq",JSON.stringify(ZL.altyaziAyir([Z],q,[],true)));
  for(const [ad,z,o] of [["zolaq",[Z],[]],["nisan",[],[Z]]])try{
   const out="/tmp/"+v+ad+".mp4",t=Date.now();let err="";const run=(c,a,op)=>{const r=spawnSync(c,a,op);if(c==="python3")err=String(r.stderr||"").slice(-300);return r;};
   const r=MD.render({file:f,out,title:"Sınaq videosu üçün başlıq yazısı",duration:p.duration,kadrlar:MD.kadrlar(f,"/tmp/kd"+v+ad),yazilar:[],danisiq:[],obyektler:[],zolaqlar:z,ortuk:o,guc:0,zolaqGuc:0,silVaxt:90},run);
   console.log("SINAQ",v,ad,r.ok?"OK":r.sebeb,((Date.now()-t)/1000).toFixed(0)+"s",err.replace(/\s+/g," "));
   if(r.ok){vid(v+"-"+ad,out);six(v+"-"+ad,out);}
  }catch(e){console.log("SINAQ",v,ad,"səhv",e.message);}
 }})();
