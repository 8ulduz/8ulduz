// Müvəqqəti sınaq: heç nə paylaşmır, model xidmətinə sorğu yoxdur.
const fs=require("fs"),path=require("path"),{spawnSync}=require("child_process"),D=process.env.NUMUNE;fs.mkdirSync(D,{recursive:true});
const MD=require("./media.cjs"),VB=require("../video-berpa.cjs"),ZL=require("./zolaq.cjs");
const al=async u=>Buffer.from(await (await fetch(u)).arrayBuffer());
(async()=>{
 {const r=spawnSync("python3",["-m","unittest","tests.test_video_sil","tests.test_video_silinme"],{encoding:"utf8"});console.log((r.stderr||"").split("\n").filter(x=>/^(FAIL|ERROR|Ran|OK|FAILED|\w*Error)/.test(x)).map(x=>"SINAQ test "+x).join("\n"));}
 const h=await (await fetch("https://t.me/azxeber1/66878?embed=1&single")).text();
 fs.writeFileSync("/tmp/a.mp4",await al(/<video[^>]*src="([^"]+)"/.exec(h)[1].replace(/&amp;/g,"&")));
 const j=await (await fetch("https://api.fxtwitter.com/status/2136158715157926391")).json();
 fs.writeFileSync("/tmp/f.mp4",await al(j.tweet.media.videos[0].url));
 const ff=(...a)=>spawnSync("ffmpeg",["-loglevel","error","-y",...a],{stdio:"inherit"});
 for(const [v,z,o,ya,t0] of [["a",[[0,.605,1,.14]],[[0,.515,.5,.05],[0,.49,.07,.035]],[[.53,.515,.25,.05]],2.6],["f",[],[[.16,.88,.68,.11]],[],20.5]]){
  const f="/tmp/"+v+".mp4",p=MD.probe(f),ol=VB.olc({file:f,zolaqlar:[...z,...o],duration:p.duration}),b=ZL.butov({zolaqlar:z,ortuk:o,danisiq:ya,sehne:[]},ol);
  console.log("SINAQ olc",v,p.width+"x"+p.height,p.duration,JSON.stringify(ol),JSON.stringify(b));
  for(const u of v==="a"?["yeni"]:["yeni","duz"])try{if(u==="duz")process.env.SIL_DUZ="1";
   const ad=v+"-"+u,out="/tmp/"+ad+".mp4",t=Date.now();let err="";const run=(c,a,op)=>{const r=spawnSync(c,a,op);if(c==="python3")err=String(r.stderr||"").slice(-420);return r;};
   const r=MD.render({file:f,out,title:"Sınaq videosu üçün başlıq yazısı",duration:p.duration,kadrlar:MD.kadrlar(f,"/tmp/kd"+ad),yazilar:[],danisiq:b.danisiq,obyektler:[],zolaqlar:b.zolaqlar,ortuk:b.ortuk,guc:0,zolaqGuc:0,silVaxt:Math.round(Math.max(10,Math.min(45,Math.max(20,.8*p.duration)))),teze:true},run);
   console.log("SINAQ",ad,r.ok?"OK":r.sebeb,((Date.now()-t)/1000).toFixed(0)+"s",err.replace(/\s+/g," "));
   if(!r.ok)continue;
   const k=v==="a"?"scale=540:-2,crop=540:330:0:300":"scale=540:-2,crop=540:420:0:230",fps=v==="a"?"1":"9/"+Math.floor(p.duration);
   ff("-i",out,"-vf","fps="+fps+","+k+",tile=3x3","-frames:v","1","-q:v","3",D+"/"+ad+".jpg");
   ff("-ss",String(t0),"-i",out,"-vf",k+",tile=3x3","-frames:v","1","-q:v","3",D+"/"+ad+"-ard.jpg");
  }catch(e){console.log("SINAQ",v,u,"səhv",e.message);}
 }})();
