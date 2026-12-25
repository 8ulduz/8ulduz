// Müvəqqəti sınaq: heç nə paylaşmır, model xidmətinə sorğu yoxdur.
const fs=require("fs"),{spawnSync}=require("child_process"),D=process.env.NUMUNE;fs.mkdirSync(D,{recursive:true});
const MD=require("./media.cjs");
const al=async u=>Buffer.from(await (await fetch(u)).arrayBuffer());
(async()=>{
 const h=await (await fetch("https://t.me/aztv_resmi/50607?embed=1&single")).text();
 fs.writeFileSync("/tmp/q.mp4",await al(/<video[^>]*src="([^"]+)"/.exec(h)[1].replace(/&amp;/g,"&")));
 const p=MD.probe("/tmp/q.mp4");console.log("SINAQ",JSON.stringify({w:p.width,h:p.height,d:p.duration,fps:p.fps}));
 const ff=(...a)=>spawnSync("ffmpeg",["-loglevel","error","-y",...a],{stdio:"inherit"});
 ff("-i","/tmp/q.mp4","-vf","fps=12/"+Math.floor(p.duration)+",scale=480:-2,tile=4x3","-frames:v","1","-q:v","3",D+"/q-asl.jpg");
 ff("-ss","30","-i","/tmp/q.mp4","-vf","scale=960:-2","-frames:v","1","-q:v","2",D+"/q-tek.jpg");
})();
