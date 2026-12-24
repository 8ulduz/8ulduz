// Müvəqqəti sınaq: heç nə paylaşmır, model xidmətinə sorğu yoxdur.
const fs=require("fs"),{spawnSync}=require("child_process"),K=require("./son-kart.cjs"),MD=require("./media.cjs");
const D=process.env.NUMUNE;fs.mkdirSync(D,{recursive:true});
const KAN="aztv_resmi oxuaze lent_az bakuplus apa_az Axaraz vesti_az baku_es demokrataz cenublu_az gencexeberaz publika_az1 xqazeti bakutvxeber operativmedia unikal_az mediaaznews redaktoraaz kulis_az".split(" ");
const UA={headers:{"User-Agent":"Mozilla/5.0"}};
(async()=>{
  const s=[];
  for(const e of ["aztv_resmi/50589","Axaraz/144403","xqazeti/43237","bakutvxeber/138665"])try{
    const h=await (await fetch("https://t.me/"+e+"?embed=1",UA)).text(),m=h.match(/<video[^>]*src="([^"]+)"/);fs.writeFileSync("/tmp/v.mp4",Buffer.from(await (await fetch(m[1].replace(/&amp;/g,"&"),UA)).arrayBuffer()));
    const p=MD.probe("/tmp/v.mp4");console.log("SINAQ kart",e,p.duration,K.kes("/tmp/v.mp4",p.duration).toFixed(2));}catch(x){console.log("SINAQ kart",e,x.message);}
  for(const k of KAN){let u=[],once="";
    try{for(let p=0;p<4;p++){const h=await (await fetch("https://t.me/s/"+k+(once?"?before="+once:""),UA)).text(),b=h.split('data-post="').slice(1);if(!b.length)break;once=b[0].match(/\/(\d+)/)[1];
      for(const x of b){const m=x.match(/<video[^>]*src="([^"]+)"/);if(m)u.push([x.split('"')[0],m[1].replace(/&amp;/g,"&")]);}}}catch{}
    for(const [id,url] of u)try{fs.writeFileSync("/tmp/v.mp4",Buffer.from(await (await fetch(url,UA)).arrayBuffer()));const p=MD.probe("/tmp/v.mp4");
      if(!p?.duration||p.width/p.height>.6)continue;const f="/tmp/p"+s.length+".png";
      spawnSync("ffmpeg",["-loglevel","error","-y","-ss",(p.duration*.45).toFixed(2),"-i","/tmp/v.mp4","-frames:v","1","-vf","scale=180:320,drawtext=fontfile=/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf:text='"+id.replace("/"," ")+"':fontsize=13:fontcolor=yellow:box=1:boxcolor=black:x=2:y=300",f]);
      if(fs.existsSync(f)){s.push(id);console.log("SINAQ şaquli",id,p.width+"x"+p.height);}}catch{}
  }
  for(let a=0;a<s.length;a+=32){const l=s.slice(a,a+32).map((_,i)=>"/tmp/p"+(a+i)+".png");fs.rmSync("/tmp/t",{recursive:true,force:true});fs.mkdirSync("/tmp/t");l.forEach((x,i)=>fs.copyFileSync(x,"/tmp/t/"+String(i).padStart(2,"0")+".png"));
    spawnSync("ffmpeg",["-loglevel","error","-y","-i","/tmp/t/%02d.png","-vf","tile=8x4","-frames:v","1",D+"/s"+a/32+".jpg"]);}
})();
