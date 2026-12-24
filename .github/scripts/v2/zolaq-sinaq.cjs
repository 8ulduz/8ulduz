// Müvəqqəti sınaq: heç nə paylaşmır, model xidmətinə sorğu yoxdur.
const fs=require("fs"),{spawnSync}=require("child_process"),D=process.env.NUMUNE;fs.mkdirSync(D,{recursive:true});
(async()=>{for(const id of ["2135217969022353852","2129477512694473003"]){
  const j=await (await fetch("https://api.fxtwitter.com/status/"+id)).json(),v=j.tweet.media.videos[0],f="/tmp/"+id+".mp4";
  fs.writeFileSync(f,Buffer.from(await (await fetch(v.url)).arrayBuffer()));
  console.log("SINAQ",id,v.duration,v.width,v.height);
  for(const [n,fps,ss,c] of [["b","1/"+Math.max(1,v.duration/24).toFixed(2),0,"6x4"],["s","4",v.duration*.1,"6x4"]])
    spawnSync("ffmpeg",["-loglevel","error","-y","-ss",String(ss),"-i",f,"-vf",`fps=${fps},scale=300:-2,tile=${c}`,"-frames:v","1","-q:v","3",D+"/"+id+"-"+n+".jpg"],{stdio:"inherit"});
}})();
