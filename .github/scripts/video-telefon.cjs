"use strict";
// Hər iki montajda eyni telefon pəncərəsi. Ölçülər döndürmədən sonrakıdır.
const W = 1080, H = 1920;
const telefon = (w,h) => w > 0 && h > 0 && w / h <= 0.6;
const cut = x => 2 * Math.floor(x / 2);
const yukari = x => 2 * Math.ceil(x / 2);

// 480×852 kimi cüt pikselə yuvarlaqlaşdırılmış 9:16 mənbə də tam kadrdır.
// Uzun ekranda yalnız artıq hissəni kəs, danışıq yazısı kənardadırsa ona yer ver.
function xerite(w,h,nitq = []) {
  if (Math.abs(w-h*W/H)<=1) return {sx:W,sy:H,ox:0,oy:0};
  const k = Math.max(W/w,H/h);
  const sx = Math.max(W,2*Math.round(w*k/2)), sy = Math.max(H,2*Math.round(h*k/2));
  function yer(i,olcu,hedef) {
    const art = olcu-hedef, orta = cut(art/2);
    if (!art || !nitq.length) return orta;
    let lo = 0, hi = art;
    for (const b of nitq) {
      lo = Math.max(lo,yukari((b[i]+b[i+2])*olcu-hedef));
      hi = Math.min(hi,cut(b[i]*olcu));
    }
    return lo <= hi ? Math.min(hi,Math.max(lo,orta)) : orta;
  }
  return {sx,sy,ox:yer(0,sx,W),oy:yer(1,sy,H)};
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
module.exports = { telefon, xerite, altyaziSil };
