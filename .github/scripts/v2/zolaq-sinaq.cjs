// Müvəqqəti sınaq: heç nə paylaşmır, model xidmətinə sorğu yoxdur.
const fs=require("fs"),{spawnSync}=require("child_process"),D=process.env.NUMUNE;fs.mkdirSync(D,{recursive:true});
const MD=require("./media.cjs"),VB=require("../video-berpa.cjs"),ZL=require("./zolaq.cjs");
const al=async u=>Buffer.from(await (await fetch(u)).arrayBuffer());
(async()=>{
 const h=await (await fetch("https://t.me/aztv_resmi/50607?embed=1&single")).text(),f="/tmp/q.mp4";
 fs.writeFileSync(f,await al(/<video[^>]*src="([^"]+)"/.exec(h)[1].replace(/&amp;/g,"&")));
 const p=MD.probe(f),z=[[.045,.66,.76,.145]],o=[[.045,.615,.22,.045]];
 const ff=(...a)=>spawnSync("ffmpeg",["-loglevel","error","-y",...a],{stdio:"inherit"});
 const ol=VB.olc({file:f,zolaqlar:[...z,...o],duration:p.duration}),b=ZL.butov({zolaqlar:z,ortuk:o,danisiq:[],sehne:[]},ol);
 console.log("SINAQ olc",JSON.stringify(ol),JSON.stringify(b));
 {const r=spawnSync("python3",["-m","unittest","tests.test_video_sil","tests.test_video_silinme"],{encoding:"utf8"});console.log((r.stderr||"").split("\n").filter(x=>/^(FAIL|ERROR|Ran|OK|FAILED|\w*Error)/.test(x)).map(x=>"SINAQ test "+x).join("\n"));}
 for(const kesik of [undefined])try{
  const ad="q-"+(kesik?"kesik":"yeni"),out="/tmp/"+ad+".mp4",t=Date.now();const errs=[];
  const run=(c,a,op)=>{const r=spawnSync(c,a,op);if(c==="python3"){const s0=String(r.stderr||"").replace(/^.*onnxruntime.*$/gm,"");console.log("SINAQ py",String(r.stdout||"").slice(0,30).trim(),(s0.match(/(agir|OLCU|boya)[^\n]*/g)||[]).join(" ~ ").slice(0,600));}return r;};
  const r=MD.render({file:f,out,title:"Qrip tüğyan edir: özümüzü necə qoruyaq?",duration:p.duration,kadrlar:MD.kadrlar(f,"/tmp/kd"+ad),yazilar:b.sehne,danisiq:b.danisiq,obyektler:[],zolaqlar:b.zolaqlar,ortuk:b.ortuk,guc:0,zolaqGuc:0,kesik,silVaxt:10,teze:true},run);
  console.log("SINAQ",ad,r.ok?"OK":r.sebeb,((Date.now()-t)/1000).toFixed(0)+"s",errs.join(" ## ").replace(/\s+/g," "));
  if(!r.ok)continue;
  ff("-i",out,"-vf","fps=12/"+Math.floor(p.duration)+",scale=360:-2,tile=6x2","-frames:v","1","-q:v","3",D+"/"+ad+".jpg");
 }catch(e){console.log("SINAQ səhv",kesik,e.message);}
})();
