"use strict";
// Mənbənin sonradan vurduğu başlıq lövhəsi, xəbər zolağı və qaçan yazı. Sahibin
// qaydası bütün videolara aiddir: bu yazı ya kəsilir, ya da tam örtülür.
// Sahələr [sol, üst, en, hündürlük] şəklində 0–1 aralığındadır.
const W=1080, H=1920;
const sahe=b=>b[2]*b[3];
const ortaq=(a,b)=>Math.max(0,Math.min(a[0]+a[2],b[0]+b[2])-Math.max(a[0],b[0]))*
  Math.max(0,Math.min(a[1]+a[3],b[1]+b[3])-Math.max(a[1],b[1]));
// b sahəsinin list ilə örtülən ən böyük payı.
const ortulur=(b,list)=>Math.max(0,...list.map(a=>ortaq(a,b)/sahe(b)));
// Lövhənin sətirləri və fonu ayrı-ayrı ölçülə bilər. Toxunan və ya aralarında
// ən çoxu bir sətirarası boşluq olan hissələr bir lövhədir.
function birlesdir(list,ara=.03) {
  const out=[];
  for (let b of list) {
    for (let i=0;i<out.length;i++) {
      const a=out[i];
      if (Math.min(a[0]+a[2],b[0]+b[2])<=Math.max(a[0],b[0]) ||
          Math.max(a[1],b[1])-Math.min(a[1]+a[3],b[1]+b[3])>ara) continue;
      const l=Math.min(a[0],b[0]), t=Math.min(a[1],b[1]);
      b=[l,t,Math.max(a[0]+a[2],b[0]+b[2])-l,Math.max(a[1]+a[3],b[1]+b[3])-t];
      out.splice(i,1);i=-1;
    }
    out.push(b);
  }
  return out;
}
const PAY=.012, KENAR=.86, QALAN=.55;
// Ehtiyat payı danışıq altyazısına girməsin.
function genis(b,danisiq) {
  const l=Math.max(0,b[0]-PAY), t=Math.max(0,b[1]-PAY);
  const q=[l,t,Math.min(1,b[0]+b[2]+PAY)-l,Math.min(1,b[1]+b[3]+PAY)-t];
  return danisiq.some(d=>ortaq(q,d)>ortaq(b,d)) ? b : q;
}
// Çəkilişin yuxarı və ya aşağı kənarındakı enli lövhə kəsilir. Kəsim 9:16
// çəkilişə tətbiq olunmur: o, ekranı tam doldurur. Kəsim danışıq altyazısını
// aparırsa və ya çəkilişin 45%-dən çoxunu götürürsə, lövhə yerində örtülür.
function qur(zolaqlar,{width,height,ic,danisiq=[]}) {
  const c=ic || {x:0,y:0,w:width,h:height,W0:width,H0:height};
  const pencerede=list=>list.flatMap(([x,y,w,h])=>{
    const l=Math.max(0,(x*width-c.x)/c.w), t=Math.max(0,(y*height-c.y)/c.h);
    const r=Math.min(1,((x+w)*width-c.x)/c.w), b=Math.min(1,((y+h)*height-c.y)/c.h);
    return r-l>.002 && b-t>.002 ? [[l,t,r-l,b-t]] : [];
  });
  const nitq=pencerede(danisiq), list=pencerede(zolaqlar).map(b=>genis(b,nitq));
  if (!list.length) return {ic:ic || null,ortulen:[]};
  let ust=0, alt=1;
  if (c.w/c.h>.6) for (const [,y,w,h] of list) {
    if (w<.55) continue;
    if (y+h>=KENAR && y>=.5) alt=Math.min(alt,y);
    else if (y<=1-KENAR && y+h<=.4) ust=Math.max(ust,y+h);
  }
  const itir=(t,b)=>nitq.some(d=>ortaq([0,t,1,b-t],d)>0);
  if (alt<1 && itir(alt,1)) alt=1;
  if (ust>0 && itir(0,ust)) ust=0;
  if (alt-ust<QALAN) { ust=0; alt=1; }
  if (ust===0 && alt===1) return {ic:ic || null,ortulen:list};
  const y=c.y+2*Math.ceil(ust*c.h/2), son=c.y+2*Math.floor(alt*c.h/2);
  const yeni={...c,y,h:son-y,W0:width,H0:height,pay:Math.round(100*(son-y)/height),zolaq:true};
  // Kəsimdən sonra çəkilişdə qalan lövhələr yeni pəncərənin nisbəti ilə.
  const qalan=list.flatMap(([x,t,w,h])=>{
    const a=Math.max(0,(c.y+t*c.h-y)/yeni.h), b=Math.min(1,(c.y+(t+h)*c.h-y)/yeni.h);
    return b-a>.004 ? [[x,a,w,b-a]] : [];
  });
  return {ic:yeni,ortulen:qalan};
}
// Ekrandakı [x0,y0,x1,y1] sahələri üçün lövhə. Bizim blokun yerinə düşən
// lövhə bloku da əhatə edir ki, iki dizayn yarımçıq üst-üstə qalmasın.
const BLOK=[1376,1640];
function lovheler(list,cekilis,nitq=[]) {
  return list.map(([x0,y0,x1,y1])=>{
    if (x1-x0>=.55*(cekilis[2]-cekilis[0])) { x0=cekilis[0]; x1=cekilis[2]; }
    if (y0<BLOK[1] && y1>BLOK[0]-40) {
      const t=Math.min(y0,BLOK[0]), b=Math.max(y1,BLOK[1]);
      if (!nitq.some(q=>q && q[1]<b && q[3]>t && (q[1]<y0 || q[3]>y1))) { x0=0; x1=W; y0=t; y1=b; }
    }
    const x=2*Math.floor(Math.max(0,x0)/2), y=2*Math.floor(Math.max(0,y0)/2);
    return [x,y,2*Math.ceil(Math.min(W,x1)/2)-x,2*Math.ceil(Math.min(H,y1)/2)-y];
  }).filter(([, ,w,h])=>w>=8 && h>=8);
}
// Hazır 9:16 kadrda 8ulduz.az blokunun yeri. Son yoxlama bəzən bizim öz
// loqomuzu və başlığımızı mənbə yazısı kimi göstərir.
const OZ=[0,.705,.88,.16];
const ozYeri=b=>ortaq(b,OZ)/sahe(b)>=.85;
// Blokun arxasında mənbə yazısı görünə bilməz: ora örtülüb və ya çəkiliş
// blokdan yuxarıda bitir. Məlum deyilsə false.
function blokOrtulu(plakalar,m) {
  if ((plakalar || []).some(([x,y,w,h])=>x<=0 && w>=W && y<=BLOK[0] && y+h>=BLOK[1])) return true;
  return Number.isFinite(m?.dy) && Number.isFinite(m?.sy) && Math.min(m.dy+m.sy,m.sahe?.[3] ?? H)<=BLOK[0]+16;
}
// Əvvəl hərflər bulanıqlaşır, sonra 8ulduz-un tünd rəngi üstünə düşür.
function suzgec(plakalar) {
  return (plakalar || []).map(([x,y,w,h],i)=>{
    const r=Math.max(1,Math.min(24,Math.floor(Math.min(w,h)/5)));
    return `split[za${i}][zb${i}];[zb${i}]crop=${w}:${h}:${x}:${y},boxblur=${r}:3,drawbox=color=0x0b1426@0.88:t=fill[zc${i}];[za${i}][zc${i}]overlay=${x}:${y}`;
  });
}
module.exports={birlesdir,ortaq,ortulur,qur,lovheler,suzgec,ozYeri,blokOrtulu,OZ};
