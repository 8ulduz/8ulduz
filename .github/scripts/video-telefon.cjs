"use strict";
// Hər iki montajda eyni telefon pəncərəsi. Ölçülər döndürmədən sonrakıdır.
const W = 1080, H = 1920;
const telefon = (w,h) => w > 0 && h > 0 && w / h <= 0.6;
const cut = x => 2 * Math.floor(x / 2);
// Ekrana sığan ən böyük bütöv kadr. Mənfi ox/oy fonun payıdır.
// 480×852 kimi yuvarlaqlaşdırılmış 9:16 çəkiliş də tam ekran qalır.
function xerite(w,h) {
  if (!(w>0 && h>0) || Math.abs(w-h*W/H)<=1) return {sx:W,sy:H,ox:0,oy:0};
  const k = Math.min(W/w,H/h);
  const sx = Math.max(2,2*Math.round(w*k/2)), sy = Math.max(2,2*Math.round(h*k/2));
  return {sx,sy,ox:-cut((W-sx)/2)||0,oy:-cut((H-sy)/2)||0};
}

// Yazını kəsmə və ayrı yerə yapışdırma. Mənbənin öz ölçüsündə
// yalnız təsdiqlənmiş sətirləri kənar piksellərlə doldur.
// Sahələr [sol, üst, en, hündürlük] şəklində 0–1 aralığındadır.
function altyaziSil(boxes, w, h, qorunan = []) {
  if (!Number.isInteger(w) || !Number.isInteger(h) || w<16 || h<16) return "";
  const duz = b => Array.isArray(b) && b.length===4 && b.every(v=>Number.isFinite(v)&&v>=0) &&
    b[2]>0 && b[3]>0 && b[0]+b[2]<=1.000001 && b[1]+b[3]<=1.000001;
  const saxla = qorunan.filter(duz).map(([x,y,en,hund])=>
    [Math.floor(x*w),Math.floor(y*h),Math.ceil((x+en)*w),Math.ceil((y+hund)*h)]);
  const dx = Math.ceil(w*.005), dy = Math.ceil(h*.004), filters = new Set();
  for (const [x,y,en,hund] of boxes.filter(duz)) {
    // Böyük və yaxud yanlış sahə bütün görüntünü korlamamalıdır.
    if (hund>.22 || en*hund>.16) continue;
    let l=Math.max(2,Math.floor(x*w)-dx), t=Math.max(2,Math.floor(y*h)-dy);
    let r=Math.min(w-2,Math.ceil((x+en)*w)+dx), b=Math.min(h-2,Math.ceil((y+hund)*h)+dy);
    for (const [u,v,a,c] of saxla) {
      if (u>=r || a<=l || v>=b || c<=t) continue;
      if (a<=x*w) l=a;
      else if (u>=(x+en)*w) r=u;
      else if (c<=y*h) t=c;
      else if (v>=(y+hund)*h) b=v;
      else { r=l; break; }
    }
    if (r-l<4 || b-t<4) continue;
    filters.add(`delogo=x=${l}:y=${t}:w=${r-l}:h=${b-t}`);
  }
  return [...filters].join(",");
}
// Hazır xəbər şablonunda çəkilişin sərhədi bütün en boyu sabitdir.
// Tək kadr, yazı qutusu, fonun rəngi və ya nisbət kəsim üçün əsas deyil.
function pencere(buf,w,h) {
  const size=w*h, n=buf.length/size;
  if (!Number.isInteger(n) || n<4 || n>8 || w<80 || h<120) return null;
  const hereket=new Float64Array(h), hamar=new Float64Array(h), xett=[];
  for (let y=0;y<h;y++) {
    let minimum=1, guc=0;
    for (let k=0;k<n;k++) {
      const j=k*size+y*w;
      let duz=0, ferq=0, say=0;
      for (let x=1;x<w;x++) {
        const i=j+x, v=buf[i];
        if (k && Math.abs(v-buf[i-size])>12) hereket[y]++;
        if (Math.abs(v-buf[i-1])<6) duz++;
        if (y && Math.abs(v-buf[i-w])>=5) {
          say++;
          ferq+=Math.abs(v-buf[i-w]);
        }
      }
      hamar[y]+=duz/(n*(w-1));
      minimum=Math.min(minimum,say/(w-1));
      guc+=ferq/(n*(w-1));
    }
    hereket[y]/=(n-1)*(w-1);
    if (minimum>=.48 && guc>=9) xett.push({y,guc,minimum});
  }
  const orta=(a,l,r)=>{
    let s=0;
    for(let i=l;i<r;i++) s+=a[i];
    return s/Math.max(1,r-l);
  };
  // Paneldə hərf, xətt və loqo ola bilər. Kadr boyu dəyişən küçə,
  // insan, səma və ya ikinci çəkiliş panel sayılmır.
  function panel(l,r) {
    if (r-l<Math.max(12,h*.025) || r-l>h*.55) return false;
    if (orta(hereket,l,r)>=.035 || orta(hamar,l,r)<=.78) return false;
    for (let i=l;i+7<r;i+=4) if (orta(hereket,i,i+8)>.11) return false;
    return true;
  }
  const yaxin=Math.max(6,Math.round(h*.035));
  function kenar(ust) {
    const namized=xett.filter(({y})=>{
      const [l,r]=ust ? [0,y-2] : [y+2,h];
      if (!panel(l,r)) return false;
      // Başlıq hərflərinin üst və alt tərəfini çəkilişin sərhədi sayma.
      const u=ust ? Math.max(0,r-10) : l;
      if (orta(hamar,u,u+10)<.94 || orta(hereket,u,u+10)>.018) return false;
      const a=ust ? y+2 : y-yaxin, b=ust ? y+yaxin : y-2;
      if (a<0 || b>h) return false;
      return orta(hereket,a,b)>.02 || orta(hamar,a,b)<.91;
    });
    return namized.sort((a,b)=>b.guc-a.guc)[0];
  }
  // Qara şablonda loqo aşağıdan yuxarıya keçə bilər. Bir neçə
  // sətirdəki hərəkətə görə bütün paneli çəkiliş sayma. Bu yol üçün
  // hər nümunədə iki tam sərhəd, qara ara və ortada hərəkət lazımdır.
  function qaraKenar(ust) {
    const min=Math.max(12,Math.ceil(h*.1));
    for (const e of [...xett].sort((a,b)=>b.guc-a.guc)) {
      const y=e.y, l=ust ? 0 : y+2, r=ust ? y-2 : h;
      if (e.minimum<.75 || e.guc<18 || r-l<min || r-l>h*.5 ||
          orta(hereket,l,r)>.04 || orta(hamar,l,r)<.78) continue;
      let ok=true;
      for (let k=0;k<n && ok;k++) {
        const o=k*size;
        let qara=0, deyisen=0;
        for (let i=o+l*w;i<o+r*w;i++) {
          if (buf[i]<16) qara++;
          if (k && Math.abs(buf[i]-buf[i-size])>12) deyisen++;
        }
        if (qara<.8*w*(r-l) || deyisen>.055*w*(r-l)) ok=false;
        for (let j=ust?r-4:l;j<(ust?r:l+4) && ok;j++) {
          let fon=0;
          for(let i=o+j*w;i<o+(j+1)*w;i++) if (buf[i]<16) fon++;
          if (fon<.94*w) ok=false;
        }
      }
      if (ok) return e;
    }
  }
  const top=kenar(true), bottom=kenar(false);
  if ((!top || !bottom) && n>=6 && h>w) {
    const u=qaraKenar(true), d=qaraKenar(false);
    if (u && d && d.y-u.y>=.24*h && orta(hereket,u.y,d.y)>.10 &&
        orta(hereket,u.y+2,u.y+yaxin)>.05 && orta(hereket,d.y-yaxin,d.y-2)>.05 &&
        (qrafika(0,u.y-2) || qrafika(d.y+2,h))) {
      return {a:u.y,b:d.y,xett:Math.min(u.minimum,d.minimum),qaraPanel:true};
    }
  }
  if (!top && !bottom) return null;
  if (top && bottom && Math.max(top.minimum,bottom.minimum)<.70) return null;
  const a=top?.y ?? 0, b=bottom?.y ?? h;
  if (b-a<h*.24 || orta(hereket,a,b)<.012) return null;
  // Hərəkətsiz divar və ya səma da hamar ola bilər. Qara haşiyə
  // və ya sabit, kontrastlı qrafika üçün ayrıca dəlil axtar.
  function qrafika(l,r) {
    let qara=0, setir=0;
    for (let y=l;y<r;y++) {
      let kenarlar=0;
      for (let x=0;x<w;x++) {
        const i=y*w+x;
        if (buf[i]<12) qara++;
        if (x>=2 && Math.abs(buf[i]-buf[i-2])>60 &&
            Math.abs(buf[i]-buf[i+(n-1)*size])<16) kenarlar++;
      }
      if (kenarlar>=10) setir++;
    }
    return qara>.98*w*(r-l) || setir>=4;
  }
  if (!(top && qrafika(0,a-2)) && !(bottom && qrafika(b+2,h))) return null;
  // Tək sərhəd üfüq xətti də ola bilər. Yalnız hamar, aydın ayrılan
  // əlavə sahəni götür, şübhədə çəkilişi bütöv saxla.
  if (!top || !bottom) {
    const k=top || bottom, [l,r]=top ? [0,a-2] : [b+2,h];
    if (k.minimum<.87 || k.guc<22 || orta(hamar,l,r)<.89 || orta(hereket,l,r)>.008) return null;
  }
  return {a,b,xett:Math.min(top?.minimum ?? 1,bottom?.minimum ?? 1)};
}

module.exports = { telefon, xerite, altyaziSil, pencere };
