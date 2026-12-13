"use strict";
// Şəxsi baxış. Orijinal paket dəyişmir. Təsdiq yalnız orijinalın izi ilə bağlıdır.
const fs=require("node:fs"),path=require("node:path"),os=require("node:os");
const {spawnSync}=require("node:child_process");
const V=require("./video-tekrar.cjs");
const MAX=44_000_000;
function yoxla(dir,run) {
  const json=file=>JSON.parse(fs.readFileSync(path.join(dir,file),"utf8"));
  const x=json("xeber.json"),m=json("video.json"),file=path.join(dir,"video.mp4");
  if(!x.id || m.id!==x.id || x.sinaq || x.dayan || Object.keys(x.paylasim||{}).length || Object.keys(m.paylasim||{}).length || V.avtomatikXeber(x) || V.texnologiya(x) || V.texnologiya(m))
    throw Error("Paket şəxsi baxış üçün uyğun deyil");
  if(!fs.statSync(file).size || !(m.duration>0 && m.duration<=181))throw Error("Görüntü və ya müddət yoxdur");
  return {x,m,file,iz:V.paketIz(file,run)};
}
function kicilt(p,dest) {
  const rate=Math.min(1800,Math.floor(38000*8/p.m.duration)-128);
  const r=spawnSync("ffmpeg",["-nostdin","-hide_banner","-loglevel","error","-y","-i",p.file,
    "-map","0:v:0","-map","0:a:0?","-vf","scale=720:-2:flags=lanczos","-c:v","libx264","-preset","veryfast",
    "-pix_fmt","yuv420p","-b:v",rate+"k","-maxrate",rate+"k","-bufsize",2*rate+"k",
    "-c:a","aac","-b:a","96k","-movflags","+faststart",dest],{timeout:240000,windowsHide:true});
  if(r.status!==0||!fs.existsSync(dest)||!fs.statSync(dest).size||fs.statSync(dest).size>MAX)throw Error("Önizləmə kiçildilə bilmədi");
  const q=spawnSync("ffprobe",["-v","error","-show_entries","format=duration:stream=codec_type,width,height","-of","json",dest],{encoding:"utf8",timeout:12000,windowsHide:true});
  if(q.status!==0)throw Error("Önizləmə yoxlanmadı");
  const j=JSON.parse(q.stdout),s=j.streams.find(t=>t.codec_type==="video");
  if(!s || !(Math.abs(Number(j.format.duration)-p.m.duration)<0.5) || (p.m.acodec && !j.streams.some(t=>t.codec_type==="audio")))
    throw Error("Önizləmə natamamdır");
  return {file:dest,width:s.width,height:s.height};
}
function videoGonder({token,chat,file,caption,entities,m}) {
  // Bot açarı əmr sətrinə, cəhdin cavabı və chat nömrəsi jurnala çıxmır.
  if(!/^\d+:[\w-]+$/.test(token))throw Error("Bot açarı düzgün deyil");
  const args=["-q","--config","-","--silent","--http1.1","--connect-timeout","12","--max-time","150",
    "--header","Expect:","--form","video=@"+file+";type=video/mp4;filename=8ulduz.mp4"];
  for(const [k,v] of Object.entries({chat_id:chat,caption,caption_entities:JSON.stringify(entities),
    supports_streaming:"true",duration:Math.round(m.duration),width:m.width,height:m.height}))
    if(v!=null)args.push("--form-string",k+"="+v);
  const r=spawnSync("curl",args,{encoding:"utf8",timeout:155000,windowsHide:true,
    input:'url = "https://api.telegram.org/bot'+token+'/sendVideo"\n'});
  if(r.status!==0)return {code:"curl-"+(r.status??"timeout")};
  try{return JSON.parse(r.stdout);}catch{return {code:"format"};}
}
function catdi(r,chat,duration) {
  const m=r?.result;
  return !!(r?.ok===true && m?.message_id && m.chat?.type==="private" && String(m.chat.id)===String(chat)
    && m.video?.file_id && Number(m.video.duration)>0 && Math.abs(m.video.duration-duration)<2);
}
async function goster(dir,{env=process.env,run=env.BAXIS_RUN || env.GITHUB_RUN_ID,send=videoGonder,encode=kicilt,log=console.log,
    wait=ms=>new Promise(r=>setTimeout(r,ms))}={}) {
  const chat=env.SAHIB_TELEGRAM,token=env.TELEGRAM_BOT_TOKEN;
  if(!/^\d{3,20}$/.test(chat||"") || !token)throw Error("Şəxsi təsdiq çatı qurulmayıb");
  const p=yoxla(dir,run);
  const ad=String(p.x.title||"").replace(/\s+/g," ").slice(0,145);
  const son=Number(env.BAXIS_SON)||Date.now()+70*3600000;
  const vaxt=new Date(son+14400000).toISOString();
  const text="🎬 "+ad+"\nBaxdıqdan sonra paylaşmaq üçün bu videoya cavab olaraq Təsdiq yazın.\nSon vaxt "+vaxt.slice(8,10)+"."+vaxt.slice(5,7)+" "+vaxt.slice(11,16)+" (Bakı).";
  const kod="8U#"+run+"."+p.iz+"."+son;
  const caption=text+"\n"+kod,entities=[{type:"spoiler",offset:text.length+1,length:kod.length}];
  const tmp=fs.mkdtempSync(path.join(os.tmpdir(),"8u-baxis-"));
  try{
    let q=fs.statSync(p.file).size<=MAX ? {file:p.file} : null;
    for(let i=0;i<3;i++){
      if(!q)q=encode(p,path.join(tmp,"baxis.mp4"));
      if(Date.now()>=son)throw Error("Baxış vaxtı bitib");
      const r=await send({token,chat,caption,entities,file:q.file,m:{...p.m,...q}});
      if(catdi(r,chat,p.m.duration)){
        log("video: Telegram şəxsi video təsdiqləndi, "+r.result.video.duration+" s, "+(q.file===p.file?"orijinal":"yığcam nüsxə"));
        return true;
      }
      const code=Number(r?.error_code)||r?.code||"video-yoxdur";
      log("video: şəxsi video təsdiqlənmədi, cəhd "+(i+1)+", kod "+code);
      if([401,403].includes(code)||i===2)break;
      if(q.file===p.file && code!==429)q=null;
      const ara=Math.max(2,Number(r?.parameters?.retry_after)||3);
      if(ara>90)break;
      await wait(ara*1000);
    }
    throw Error("Telegram videonu qəbul etmədi. Təsdiq və yayım bağlıdır.");
  }finally{fs.rmSync(tmp,{recursive:true,force:true});}
}
module.exports={goster,catdi,yoxla,kicilt,videoGonder,MAX};
if(require.main===module)goster("video-out").catch(()=>{console.error("Önizləmə videosu çatdırılmadı");process.exitCode=1;});
