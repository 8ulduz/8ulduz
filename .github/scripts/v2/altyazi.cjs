"use strict";
// Danışıq: faster-whisper (video-yazi.cjs). Azərbaycan, türk və danışıqsız səs altyazısız qalır. Xarici nitq tərcümə olunmalıdır.
const { tercumesiz } = require("../video-yazi.cjs");
function lazim(y) {
  if (!y?.audio) return false;
  const soz = Number(y.soz) || 0, dil = String(y.dil || "");
  if (!dil || tercumesiz(dil)) return false;
  return soz >= 4 || hisseler(y).some(h => /\p{L}/u.test(h.m));
}
function yaz(file, { env = process.env, log = () => {}, fn = null } = {}) {
  if (env.VIDEO_YAZI === "0") return { audio: false, soz: 0, dil: "", metn: "", hisseler: [] };
  const f = fn || (p => require("../video-yazi.cjs").yaz(p, { env, log }));
  return f(file) || null;
}
// Limit bir tərcümə sorğusuna aiddir. İlkin vaxtı və bütün sözləri saxla.
function hisseler(y, son=180) {
  const out=[];
  for (const h of Array.isArray(y?.hisseler) ? y.hisseler : []) {
    const b=Number(h?.b), s=Math.min(son,Number(h?.s));
    const m=String(h?.m || "").replace(/\s+/gu," ").trim();
    if (!Number.isFinite(b) || b<0 || !Number.isFinite(s) || s<=b || !/[\p{L}\p{N}]/u.test(m)) continue;
    const parts=[];
    let rest=m;
    while (rest.length>160) {
      const k=rest.lastIndexOf(" ",160);
      const cut=k>0?k:160;
      parts.push(rest.slice(0,cut));
      rest=rest.slice(cut).trim();
    }
    parts.push(rest);
    let t=b, n=0;
    for (const [i,text] of parts.entries()) {
      n+=text.length;
      const end=i===parts.length-1?s:b+(s-b)*n/m.length;
      out.push({b:t,s:end,m:text});
      t=end;
      n++;
    }
  }
  return out;
}
function metn(y) { return hisseler(y).map(h => "["+h.b.toFixed(1)+"-"+h.s.toFixed(1)+"] "+h.m).join("\n"); }
// Ümumi başlıq cavabında vaxtlar onda bir saniyəyə yuvarlaqdır.
// Yalnız uyğun sətiri qəbul et, montaja orijinal vaxtı qaytar.
function uygun(h,c) {
  return typeof c?.m==="string" && /[\p{L}\p{N}]/u.test(c.m) &&
    Math.abs(c.b-h.b)<=.051 && Math.abs(c.s-h.s)<=.051 && c.s>c.b &&
    !/(?:\.\.\.|…)\s*$/u.test(c.m) && !/https?:\/\/|www\./iu.test(c.m) &&
    !(c.m.toLowerCase()===h.m.toLowerCase() && /\p{L}{3,}\s+\p{L}{3,}/u.test(h.m));
}
async function tamamla(src,cues,al) {
  if (!src.length) return [];
  const out=Array(src.length).fill(null), bos=[];
  for (const [i,h] of src.entries()) {
    const c=cues[i];
    if (uygun(h,c)) out[i]={...h,m:c.m};
    else bos.push(i);
  }
  for (let i=0;i<bos.length;i+=12) {
    const ids=bos.slice(i,i+12), rows=ids.map(j=>src[j]);
    const got=await al(rows);
    if (got?.length!==ids.length || !rows.every((h,k)=>uygun(h,got[k]))) return [];
    ids.forEach((j,k)=>{out[j]={...src[j],m:got[k].m};});
  }
  return out;
}
module.exports = { lazim, yaz, hisseler, metn, tamamla };
