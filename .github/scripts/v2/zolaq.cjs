"use strict";
// Mənbənin sonradan vurduğu başlıq lövhəsi, xəbər zolağı və qaçan yazı. Sahibin
// qaydası bütün videolara aiddir: bu yazı ya kəsilir, ya da görüntüdən silinir.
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
const ENLI=.35, PAY=.012, KENAR=.86, QALAN=.55, DAR=.6, DAR_EN=.9, DAR_HUND=.08, TOXUN=.03;
// Ehtiyat payı danışıq altyazısına girməsin.
function genis(b,danisiq) {
  const l=Math.max(0,b[0]-PAY), t=Math.max(0,b[1]-PAY);
  const q=[l,t,Math.min(1,b[0]+b[2]+PAY)-l,Math.min(1,b[1]+b[3]+PAY)-t];
  return danisiq.some(d=>ortaq(q,d)>ortaq(b,d)) ? b : q;
}
// Çəkilişin yuxarı və ya aşağı kənarındakı enli lövhə kəsilir. 9:16 çəkilişdə
// bütün eni tutan böyük zolaq ondan kənardakı hissə ilə birlikdə kəsilir (sahib,
// 2026-12-24), kiçik yazı yerində silinir. Kəsim danışıq altyazısını aparırsa və ya çəkilişin 45%-dən
// çoxunu götürürsə, yazı yenə yerində silinir.
function kes(zolaqlar,{width,height,ic,danisiq=[],fonsuz=[],son=false,darKenar=false}) {
  const c=ic || {x:0,y:0,w:width,h:height,W0:width,H0:height};
  const pencerede=list=>list.flatMap(([x,y,w,h])=>{
    const l=Math.max(0,(x*width-c.x)/c.w), t=Math.max(0,(y*height-c.y)/c.h);
    const r=Math.min(1,((x+w)*width-c.x)/c.w), b=Math.min(1,((y+h)*height-c.y)/c.h);
    return r-l>.002 && b-t>.002 ? [[l,t,r-l,b-t]] : [];
  });
  // Fonsuz iri yazının altında əsl görüntü var, ona görə ondan kəsim keçmir.
  const acig=pencerede(fonsuz), nitq=[...pencerede(danisiq),...acig], list=pencerede(zolaqlar).map(b=>genis(b,nitq));
  if (!list.length) return {ic:ic || null,silinen:[]};
  let ust=0, alt=1;
  const dar=c.w/c.h<=DAR;
  for (const b of list) {
    const [,y,w,h]=b;
    // Saxlanan yazı kəsimin yerini seçmir. Ondan aşağıdakı lövhə yenə kəsilir.
    if (acig.length && ortulur(b,acig)>.5) continue;
    if (son) {
      // Sahibin videosunda silinməyən dar kənar nişanı (anindanet: yuxarı solda
      // qırmızı vaxt və «anında» loqosu, eni 0,294 < 0,35) yalnız ehtiyat
      // kəsimdə (darKenar) kənar zolaq kimi kəsilir. Nişan yuxarı və ya aşağı
      // kənarın DAR_KENAR hissəsində olmalıdır, ortadakı kiçik yazı kəsilmir.
      const darNisan=darKenar && w<ENLI && (y+h<=DAR_KENAR || y>=1-DAR_KENAR);
      if (w<ENLI && !darNisan) continue;
      // Ehtiyat kənar kəsimində ortadan başlayan və aşağı (yuxarı) kənara
      // çatmayan enli zolaq kənar zolaq sayılmır: aninda videosunda kadrın
      // ortasındakı [0.329,0.556,0.347,0.166] (dibi 0,722) aşağı kəsim kimi
      // götürülür, yuxarı kəsimlə birlikdə kadrın yarısından çoxu itdiyi üçün
      // hər iki kəsim ləğv olunurdu.
      if (y>=.5) { if (!(darKenar && y+h<=1-DAR_KENAR && y<1-DAR_KENAR)) alt=Math.min(alt,y); }
      else if (y+h<=.5) { if (!(darKenar && y>DAR_KENAR)) ust=Math.max(ust,y+h); }
      continue;
    }
    if (dar ? w<DAR_EN || h<DAR_HUND : w<.55) continue;
    if ((dar || y+h>=KENAR) && y>=.5) alt=Math.min(alt,y);
    else if (y<=1-KENAR && y+h<=(dar ? .3 : .4)) ust=Math.max(ust,y+h);
  }
  // Zolağın lap üstündəki altyazı yarıdan bölünmür, kəsim onun altından keçir.
  if (alt<1) for (const [,y,,h] of nitq) if (y<alt && y+h>alt && y+h<=alt+TOXUN) alt=y+h;
  const itir=(t,b)=>nitq.some(d=>ortaq([0,t,1,b-t],d)>0);
  if (alt<1 && itir(alt,1)) alt=1;
  if (ust>0 && itir(0,ust)) ust=0;
  if (alt-ust<(son ? COX_KESIM : QALAN)) { ust=0; alt=1; }
  if (ust===0 && alt===1) return {ic:ic || null,silinen:list};
  const y=c.y+2*Math.ceil(ust*c.h/2), dib=c.y+2*Math.floor(alt*c.h/2);
  const yeni={...c,y,h:dib-y,W0:width,H0:height,pay:Math.round(100*(dib-y)/height),zolaq:true};
  // Kəsimdən sonra çəkilişdə qalan lövhələr yeni pəncərənin nisbəti ilə.
  const qalan=list.flatMap(([x,t,w,h])=>{
    const a=Math.max(0,(c.y+t*c.h-y)/yeni.h), b=Math.min(1,(c.y+(t+h)*c.h-y)/yeni.h);
    return b-a>.004 ? [[x,a,w,b-a]] : [];
  });
  return {ic:yeni,silinen:qalan};
}
// Aşağı lövhə kəsiləndən sonra ikinci lövhə yeni kənarda qala bilər
// (tg-azxeber1/66878: çəkilişin altında ayrıca qırmızı yazı). Əvvəl görüntüdən
// silinir. Təmiz alınmasa və ya iz qalsa ("kesik"), yeni kənardan da kəsilir.
// "son": yazı heç bir üsulla təmiz silinmir. Lövhə kənarda olmasa da, onun
// yuxarısındakı (və ya aşağısındakı) əsl görüntü saxlanır, video itmir
// (tg-aztv_resmi/50607: sinənin üstündə üç sətirlik mavi lövhə). Lövhəyə bitişik
// kiçik nişan silinir: onunla birlikdə kəsiləndə danışanın ağzı da gedirdi.
const COX_KESIM=.45, DAR_KENAR=.22;
function qur(zolaqlar,o) {
  const bir=kes(zolaqlar,{...o,son:false});
  if (!o.kesik || !bir.silinen.length || !o.son && !bir.ic?.zolaq) return bir;
  const iki=kes(bir.ic?.zolaq ? menbede(bir.silinen,bir.ic,o.width,o.height) : zolaqlar,{...o,ic:bir.ic});
  const evvel=bir.ic?.h || o.height;
  return iki.ic?.zolaq && iki.ic.h<evvel && iki.ic.h>=COX_KESIM*(o.ic?.h || o.height) ? iki : bir;
}
// Mənbənin sabit sətri ya bütöv silinir, ya da heç. İlk baxış bəzən lövhənin
// yalnız əvvəlini nişan, qalanını isə altyazı sayır. Bütün video boyu
// dəyişməyən sətir danışıq altyazısı ola bilməz.
const SETIR=1.25;
function butov({ortuk=[],zolaqlar=[],danisiq=[],sehne=[]},olculer,siyahi=[]) {
  const out={ortuk:[],zolaqlar:[...zolaqlar],danisiq,sehne,say:0}, setirler=[];
  for (const [i,b] of [...zolaqlar,...ortuk].entries()) {
    const q=olculer?.[i], x=q?.xett;
    const var_=q?.metn===1 && Array.isArray(x) && x.length===4 && x.every(Number.isFinite) && x[2]>0 && x[3]>0 && sahe(x)<=.3;
    const nisan=i>=zolaqlar.length;
    // Saxlanan siyahının içindəki loqo öz yerində silinir, siyahının sətri ona qatılmır.
    if (nisan && ortulur(b,siyahi)>.5) { out.ortuk.push(b); continue; }
    if (var_) setirler.push(x);
    if (!nisan) { if (var_ && x[2]>=SETIR*b[2]) { out.zolaqlar[i]=birlesdir([b,x],1)[0] || b; out.say++; } continue; }
    if (var_ && q.lovhe && x[2]>=ENLI) { out.zolaqlar.push(x); out.say++; }
    else if (var_ && x[2]>=SETIR*b[2]) {
      const l=Math.min(b[0],x[0]), t=Math.min(b[1],x[1]);
      out.ortuk.push([l,t,Math.max(b[0]+b[2],x[0]+x[2])-l,Math.max(b[1]+b[3],x[1]+x[3])-t]);
      out.say++;
    } else out.ortuk.push(b);
  }
  const saxla=list=>list.filter(d=>ortulur(d,setirler)<=.5);
  out.danisiq=saxla(danisiq); out.sehne=saxla(sehne);
  out.say+=danisiq.length+sehne.length-out.danisiq.length-out.sehne.length;
  return out;
}
// Silinəcək sahələrin birlikdə çəkilişdə tutduğu pay. Bütöv qrafika
// kartlarından ibarət videoda (tg-redaktoraaz/17819) yazını silmək kadrı
// dağıdır, ona görə HEDD-dən çoxu silinməli olan video dərc edilmir.
const HEDD=.3;
function pay(list) {
  let n=0;
  for (let i=0;i<100;i++) for (let j=0;j<100;j++)
    if (list.some(([x,y,w,h])=>(i+.5)/100>=x && (i+.5)/100<=x+w && (j+.5)/100>=y && (j+.5)/100<=y+h)) n++;
  return n/1e4;
}
// Danışığın altyazısı ilk baxışda başlıq kimi ölçülə bilər. 2135737208216723460
// videosunda türkcə tərcümə belə yarımçıq silinmişdi. Eyni yerdə bir-birini tez-tez
// əvəz edən yazı altyazıdır və bütöv qalır. Səsdə nitq yoxdursa, o, müəllifin
// şərhidir və bütöv silinir. nitq naməlumdursa (undefined), altyazı sayılır.
function altyaziAyir(zolaqlar,olculer,danisiq=[],nitq) {
  const qalan=[], saxlanan=[];
  for (const [i,b] of zolaqlar.entries()) {
    const q=olculer?.[i];
    const altyazi=nitq!==false && q?.metn>=3 && q.san<=6 && !(q.pay>.5) && Array.isArray(q.qutu) && q.qutu.length===4 &&
      q.qutu.every(v=>Number.isFinite(v) && v>=0) && q.qutu[0]<1 && q.qutu[1]<1 && q.qutu[2]>0 && q.qutu[3]>0;
    if (altyazi) saxlanan.push([q.qutu[0],q.qutu[1],Math.min(q.qutu[2],1-q.qutu[0]),Math.min(q.qutu[3],1-q.qutu[1])]);
    else qalan.push(b);
  }
  return {zolaqlar:qalan,danisiq:[...danisiq,...saxlanan],saxlanan};
}
// Sahib, 2026-12-25 və 26: videonun öz məzmunu olan siyahı (qolların 1–10
// sırası, reytinq, cədvəl) bütöv qalır, epizod onun üstündən kəsilmir. İlk baxış
// siyahını adı ilə göstərir, ölçü isə alt-alta düzülən sətirləri sayır.
// 26 dekabrda siyahı silinməyən lövhə sayılmış və kadrın aşağısı kəsilmişdi.
// Adı göstərilməyən yazı yalnız fonsuzdursa siyahıdır: beş sətirlik xəbər
// lövhəsinin sətirləri də alt-alta düzülür.
const SIYAHI=5, SILINEN=.45;
function siyahiAyir(zolaqlar,olculer,secilen=[]) {
  const list=zolaqlar || [], olur=list.map((b,i)=>{
    const q=olculer?.[i];
    if (secilen.some(s=>ortulur(b,[s])>.5))
      return sahe(b)>SILINEN || !q || q.setir>3 || q.setir===3 && q.fon!==true && q.lovhe!==true;
    return q?.sira===true && q.setir>=SIYAHI && q.fon===false && q.lovhe!==true;
  });
  const siyahi=birlesdir(list.filter((_,i)=>olur[i]).map(b=>{
    // Adlar bir-bir açılır, ona görə bütün sətirlərin tutduğu yer götürülür.
    const x=olculer?.[list.indexOf(b)]?.yer;
    if (!Array.isArray(x) || x.length!==4 || !x.every(v=>Number.isFinite(v) && v>=0)) return b;
    const l=Math.min(b[0],x[0]), r=Math.min(1,Math.max(b[0]+b[2],x[0]+x[2])), dib=b[1]+b[3];
    let t=Math.min(b[1],x[1]), a=Math.min(1,Math.max(dib,x[1]+x[3]));
    // Altındakı və ya üstündəki fonlu lövhənin sətri siyahının sətri deyil.
    for (const [i,q] of list.entries()) {
      if (Math.min(q[0]+q[2],r)<=Math.max(q[0],l)) continue;
      if (olur[i] || !(olculer[i]?.fon===true || olculer[i]?.lovhe===true) || ortulur(q,[b])>.5) continue;
      if (q[1]+q[3]/2>b[1]+b[3]/2) a=Math.max(dib,Math.min(a,q[1]-PAY));
      else t=Math.min(b[1],Math.max(t,q[1]+q[3]+PAY));
    }
    return [l,t,r-l,a-t];
  }));
  // Siyahının ayrıca ölçülmüş sətri başlıq deyil.
  const yer=list.map((b,i)=>!olur[i] && !(siyahi.length && ortulur(b,siyahi)>.5));
  return {siyahi,qalan:list.filter((_,i)=>yer[i]),olculer:olculer ? list.map((_,i)=>olculer[i]).filter((_,i)=>yer[i]) : olculer};
}
// Saxlanan siyahının içindəki loqo yenə silinir. Onun yeri qorunan sahədən çıxılır.
// Siyahının yarıdan çoxunu tutan işarə loqo deyil, siyahının özüdür.
const LOQO_PAY=.5;
const cixar=(list,nisanlar)=>nisanlar.reduce((out,n)=>out.flatMap(b=>{
  if (!(ortaq(b,n)>0)) return [b];
  const [x,y,w,h]=b, l=Math.max(x,n[0]), t=Math.max(y,n[1]), r=Math.min(x+w,n[0]+n[2]), a=Math.min(y+h,n[1]+n[3]);
  return [[x,y,w,t-y],[x,a,w,y+h-a],[x,t,l-x,a-t],[r,t,x+w-r,a-t]].filter(q=>q[2]>.002 && q[3]>.002);
}),list);
// Pəncərədəki sahələri mənbənin tam kadrına qaytar.
const menbede=(list,ic,width,height)=>ic ? list.map(([x,y,w,h])=>
  [(ic.x+x*ic.w)/width,(ic.y+y*ic.h)/height,w*ic.w/width,h*ic.h/height]) : list;
// Sahib, 2026-12-25: onun videosunda kadrın böyük hissəsini tutan yazı (məsələn,
// qolların 1–10 siyahısı) oyunçuları korlamadan silinmirsə, videonun öz məzmunu
// kimi bütöv qalır. Kiçik başlıq, lövhə və loqo bu istisnaya düşmür.
const MEZMUN=.08;
function mezmunAyir(zolaqlar) {
  const mezmun=(zolaqlar || []).filter(b=>sahe(b)>=MEZMUN);
  return {mezmun,qalan:(zolaqlar || []).filter(b=>sahe(b)<MEZMUN)};
}
// Belə yazının öz fonu yoxdursa, altında epizodun özü görünür. O, kəsilmir.
const fonsuzlar=(zolaqlar,olculer)=>(zolaqlar || []).filter((b,i)=>sahe(b)>=MEZMUN && olculer?.[i]?.fon===false && olculer[i].lovhe!==true);
// Orijinaldakı sahələrin hazır 9:16 kadrdakı yeri.
const kadrda=(list,m)=>list.flatMap(([x,y,w,h])=>{
  const l=Math.max(0,(m.dx+x*m.sx)/W), t=Math.max(0,(m.dy+y*m.sy)/H);
  const r=Math.min(1,(m.dx+(x+w)*m.sx)/W), b=Math.min(1,(m.dy+(y+h)*m.sy)/H);
  return r>l && b>t ? [[l,t,r-l,b-t]] : [];
});
// Hazır 9:16 kadrda 8ulduz.az blokunun yeri. Son yoxlama bəzən bizim öz
// loqomuzu və başlığımızı mənbə yazısı kimi göstərir.
const OZ=[0,.705,.88,.16];
const ozYeri=b=>ortaq(b,OZ)/sahe(b)>=.85;
// Blokun arxasında mənbə yazısı görünə bilməz: ora artıq təmizlənib və ya
// çəkiliş blokdan yuxarıda bitir. Sahələr ekranda [x0,y0,x1,y1] şəklindədir.
function blokOrtulu(silinen,m) {
  const oz=[OZ[0]*W,OZ[1]*H,OZ[2]*W,OZ[3]*H];
  if ((silinen || []).some(([x0,y0,x1,y1])=>ortaq([x0,y0,x1-x0,y1-y0],oz)/sahe(oz)>=.9)) return true;
  return Number.isFinite(m?.dy) && Number.isFinite(m?.sy) && Math.min(m.dy+m.sy,m.sahe?.[3] ?? H)<=1392;
}
module.exports={KENAR_PAY:DAR_KENAR,LOQO_PAY,altyaziAyir,butov,siyahiAyir,cixar,fonsuzlar,mezmunAyir,kadrda,birlesdir,ortaq,ortulur,qur,menbede,ozYeri,blokOrtulu,pay,HEDD,OZ};
