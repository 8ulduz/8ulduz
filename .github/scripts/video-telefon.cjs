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

// Danışığın videoya yazılmış sətirlərini yalnız toqquşanda öz pikselləri
// ilə köçür. Filtr mənbə loqosu silinəndən sonra, yeni yazılardan əvvəl gəlir.
function nitqFiltri(boxes,top,bottom,prefix) {
  const rows = boxes.filter(b=>b && b[0]<W && b[2]>0 && b[1]<bottom && b[3]>top);
  if (!rows.length) return "";
  const x = Math.max(0, cut(Math.min(...rows.map(b=>b[0]))-4));
  const y = Math.max(0, cut(Math.min(...rows.map(b=>b[1]))-4));
  const r = Math.min(W, yukari(Math.max(...rows.map(b=>b[2]))+4));
  const b = Math.min(H, yukari(Math.max(...rows.map(b=>b[3]))+4));
  const w = r-x, h = b-y;
  // Tam səhnəni əhatə edən səhv qutunu ikinci kadr kimi çəkmə.
  if (!(w >= 8 && h >= 8 && h <= H/4)) return "";
  let dest = cut(Math.min(y,top)-h-12);
  for (const s of boxes.filter(Boolean).sort((a,b)=>b[1]-a[1])) {
    if (s[0]<r && s[2]>x && s[1]<dest+h && s[3]>dest) dest = cut(s[1]-h-12);
  }
  if (dest<0) return "";
  const a = prefix+"bg", c = prefix+"crop", n = prefix+"yazi", d = prefix+"fon";
  const left = Math.max(2,x), up = Math.max(2,y);
  const sw = Math.min(r,W-2)-left, sh = Math.min(b,H-2)-up;
  return `,split=2[${a}][${c}];[${c}]crop=${w}:${h}:${x}:${y}[${n}];` +
    `[${a}]delogo=x=${left}:y=${up}:w=${sw}:h=${sh}[${d}];[${d}][${n}]overlay=${x}:${dest}`;
}

module.exports = { telefon, xerite, nitqFiltri };
