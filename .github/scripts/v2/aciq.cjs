"use strict";
const fs=require("node:fs"), path=require("node:path"), os=require("node:os");
const exec=require("node:util").promisify(require("node:child_process").execFile);
const cache=()=>fs.mkdtempSync(path.join(os.tmpdir(),"8u-aciq-"));
let yer;
async function al(x,{dir,icra=exec}) {
  const sebeb="Açıq video faylı alınmadı. Keçidi yoxlayın və ya videonu fayl kimi göndərin.";
  const id=x._ilkinId||x.id;
  const a=require("../sahib-bot.cjs").aciqLink(x.link);
  const ok=x.tur==="aciq" ? a && a.id===id && a.link===x.link :
    x.tur==="kanal" && /^ig-[\w-]{5,40}$/.test(id) && x.link==="https://www.instagram.com/reel/"+id.slice(3)+"/";
  if(!ok || !x._sahibImzali || !x.sahibBot || !x.sahib) return {ok:false,sebeb,qati:true};
  const cwd=fs.mkdtempSync(path.join(dir,"aciq-"));
  try {
    const {stdout}=await icra("python3",["-I",path.join(__dirname,"aciq_video.py"),x.link,yer ||= cache()],{
      cwd,timeout:85000,killSignal:"SIGKILL",maxBuffer:65536,
      env:{PATH:process.env.PATH,HOME:cwd,LANG:"C.UTF-8",XDG_CACHE_HOME:cwd}
    });
    const j=JSON.parse(stdout.trim().split("\n").at(-1));
    if(j.size) return {ok:false,qati:true,sebeb:"Video 40 MB həddini keçir. Qısa versiyanı göndərin."};
    if(!j.ok)return {ok:false,sebeb};
    const src=path.join(cwd,"clip.mp4");
    const st=fs.lstatSync(src), MD=require("./media.cjs");
    if(!st.isFile() || !st.size || st.size>MD.MAX_BAYT)return {ok:false,sebeb};
    const m={...x,hesab:j.account||x.hesab,source:j.source||x.source,title:j.title,text:j.title};
    const SB=require("../sahib-bot.cjs");
    const app=require("../topics.cjs").loadApp(path.resolve(__dirname,"../../.."));
    const red=SB.qaydaYox({app,root:path.resolve(__dirname,"../../..")},{id,title:j.title,a:m.hesab,n:m.source,link:x.link});
    if(red)return {ok:false,qati:true,sebeb:red};
    m._aciqHash=MD.hash(src);
    fs.renameSync(src,path.join(dir,"aciq.mp4"));
    return {ok:true,x:m};
  } catch {return {ok:false,sebeb};}
  finally {fs.rmSync(cwd,{recursive:true,force:true});}
}
module.exports={al};
