"use strict";
// Mənbənin çəkilişdən sonra gələn loqo kartı (sahib, 2026-12-24). Yalnız düz
// fonda hərəkətsiz loqo ilə bitən və çəkilişdən kəskin ayrılan hissə kartdır.
const fs=require("node:fs"), path=require("node:path"), {spawnSync}=require("node:child_process");
const N=64, KADR=N*N*3, FPS=10, PENCERE=10, MIN=.8, MAX=8, QALAN=5, YAXIN=26;

// Kadrın əsas rəngi və ondan fərqlənən hissə.
function fon(b,k) {
  const say=new Map(), o=k*KADR;
  for (let i=0;i<KADR;i+=3) {
    const a=(b[o+i]>>4)<<8 | (b[o+i+1]>>4)<<4 | b[o+i+2]>>4;
    say.set(a,(say.get(a) || 0)+1);
  }
  const a=[...say].sort((x,y)=>y[1]-x[1])[0][0], cem=[0,0,0];
  let n=0;
  for (let i=0;i<KADR;i+=3) if (((b[o+i]>>4)<<8 | (b[o+i+1]>>4)<<4 | b[o+i+2]>>4)===a) {
    n++; for (let c=0;c<3;c++) cem[c]+=b[o+i+c];
  }
  return cem.map(v=>v/n);
}
function bax(b,k,reng) {
  const o=k*KADR;
  let ayri=0,kenar=0,l=N,t=N,r=-1,a=-1;
  for (let y=0;y<N;y++) for (let x=0;x<N;x++) {
    const i=o+(y*N+x)*3;
    if (Math.max(...reng.map((v,c)=>Math.abs(b[i+c]-v)))<=YAXIN) continue;
    ayri++;
    if (x<4 || y<4 || x>=N-4 || y>=N-4) kenar++;
    l=Math.min(l,x);r=Math.max(r,x);t=Math.min(t,y);a=Math.max(a,y);
  }
  return {pay:ayri/(N*N),kenar:kenar/(N*N-(N-8)**2),sahe:r<0 ? 0 : (r-l+1)*(a-t+1)/(N*N),orta:(l+r+1)/2/N};
}
function ferq(b,k,m) {
  let s=0;
  for (let i=0;i<KADR;i++) s+=Math.abs(b[k*KADR+i]-b[m*KADR+i]);
  return s/KADR;
}
// Kartın ilk kadrının nömrəsi. Kart yoxdursa -1.
function tap(b) {
  const n=Math.floor(b.length/KADR), sakit=Math.round(MIN*FPS);
  if (n<=sakit+2) return -1;
  const son=n-1, reng=fon(b,son), s=bax(b,son,reng);
  // Loqo kiçikdir və ortadadır, kənarlar boşdur. Çoxsətirli məlumat kartı qalır.
  if (s.pay<.004 || s.pay>.2 || s.sahe>.3 || s.kenar>.02 || Math.abs(s.orta-.5)>.12) return -1;
  for (let k=son;k>son-sakit;k--) if (ferq(b,k-1,son)>2.5) return -1;
  let ilk=son;
  while (ilk>0 && bax(b,ilk-1,reng).pay<=.45) ilk--;
  const uzun=(n-ilk)/FPS;
  if (ilk<3 || uzun<MIN || uzun>MAX) return -1;
  // Kəskin keçid olmasa, bu, çəkilişin öz davamıdır.
  return ferq(b,ilk-3,Math.min(son,ilk+2))>=25 ? ilk : -1;
}
// Kartın başladığı saniyə, yoxdursa 0.
function basla(file,duration,run=spawnSync) {
  if (!(duration>QALAN+MIN)) return 0;
  const bas=Math.max(0,duration-PENCERE);
  const r=run("ffmpeg",["-nostdin","-hide_banner","-loglevel","error","-ss",bas.toFixed(2),"-threads:v","2","-i",file,"-an",
    "-vf",`fps=${FPS},scale=${N}:${N}:flags=area`,"-pix_fmt","rgb24","-f","rawvideo","pipe:1"],{timeout:15000,killSignal:"SIGKILL",maxBuffer:16e6});
  if (r.status!==0 || !Buffer.isBuffer(r.stdout)) return 0;
  const k=tap(r.stdout), t=bas+k/FPS;
  return k>0 && t>=QALAN && t>=duration*.6 ? t : 0;
}
// Çəkiliş yenidən kodlaşdırılmır. Alınmasa orijinal olduğu kimi qalır.
function kes(file,duration,run=spawnSync) {
  const t=basla(file,duration,run);
  if (!t) return 0;
  const out=path.join(path.dirname(file),"kartsiz.mp4"), son=t-.15;
  try {
    const r=run("ffmpeg",["-nostdin","-hide_banner","-loglevel","error","-y","-i",file,"-t",son.toFixed(2),
      "-map","0:v:0","-map","0:a:0?","-c","copy","-movflags","+faststart",out],{timeout:15000,killSignal:"SIGKILL"});
    const p=r.status===0 && require("./media.cjs").probe(out,run);
    if (!p || !p.width || Math.abs(p.duration-son)>.6) return 0;
    fs.renameSync(out,file);
    return duration-son;
  } catch { return 0; }
  finally { fs.rmSync(out,{force:true}); }
}
module.exports={tap,basla,kes,N,FPS};
