"use strict";
// Danışıq: faster-whisper (video-yazi.cjs). Azərbaycan, türk və danışıqsız səs altyazısız qalır. Xarici nitq tərcümə olunmalıdır.
const { tercumesiz } = require("../video-yazi.cjs");
function lazim(y) {
  if (!y?.audio) return false;
  const soz = Number(y.soz) || 0, dil = String(y.dil || "");
  if (!dil || tercumesiz(dil)) return false;
  return soz >= 4 || hisseler(y).length>0;
}
function yaz(file, { env = process.env, log = () => {}, fn = null } = {}) {
  if (env.VIDEO_YAZI === "0") return { audio: false, soz: 0, dil: "", metn: "", hisseler: [] };
  const f = fn || (p => require("../video-yazi.cjs").yaz(p, { env, log }));
  return f(file) || null;
}
const nitqUsaqlari = new Set();
process.once("exit", () => { for (const c of nitqUsaqlari) try { c.kill("SIGKILL"); } catch { /* artıq çıxıb */ } });
// Təhlükəsizlik baxışı gözlənilərkən nitq ayrıca prosesdə yazılır.
function yazAsync(file, { env = process.env } = {}) {
  if (env.VIDEO_YAZI === "0") return Promise.resolve({ audio: false, soz: 0, dil: "", metn: "", hisseler: [] });
  return new Promise(resolve => {
    const child = require("node:child_process").fork(require("node:path").join(__dirname, "../video-yazi.cjs"), [], {
      env, execArgv: [], stdio: ["ignore", "ignore", "ignore", "ipc"]
    });
    nitqUsaqlari.add(child);
    const bitir = y => { nitqUsaqlari.delete(child); resolve(y || null); };
    child.once("message", bitir);
    child.once("error", () => bitir(null));
    child.once("exit", code => { if (code) bitir(null); });
    child.send({ file, env });
  });
}
// İkinci dinləmədə birinci modelin aşkar etdiyi nitq itməməlidir.
// video_yazi.py natamam() ilə eyni VAD sərhədi.
function ehate(aralar=[],his=[],son=180) {
  return aralar.every(([b,s])=>{
    if (b>=son) return true;
    s=Math.min(s,son);
    let t=b;
    for (const h of his) {
      if (h.s<=b || h.b>=s || !h.m?.trim()) continue;
      if (h.b-t>1.25) return false;
      t=Math.max(t,h.s);
    }
    return t>b && s-t<=1.25;
  });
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
      out.push({b:t,s:end,m:text,...(h.danisan ? {danisan:h.danisan,registr:h.registr} : {})});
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
  return Math.abs(c?.b-h.b)<=.051 && Math.abs(c?.s-h.s)<=.051 && c.s>c.b &&
    require("./yoxla.cjs").tercumeSetri(h.m,c.m);
}
// Qonşu cümlələri kontekst kimi ver. Vaxtı, başlığı və sıra nömrəsini model seçmir.
async function tamamla(src,cues,al,redakte=false) {
  if (!src.length) return [];
  const out=Array(src.length).fill(null);
  function yerlesdir(ids,got) {
    if (!Array.isArray(got)) return;
    const qalan=got.slice();
    for (const j of ids) {
      const k=qalan.findIndex(c=>uygun(src[j],c));
      if (k>=0) out[j]={...src[j],m:qalan.splice(k,1)[0].m.trim()};
    }
  }
  const hamisi=src.map((_,i)=>i);
  yerlesdir(hamisi,cues);
  async function alVeYoxla(ids,qaralama,yeniden=false) {
    const ctx={evvel:src[ids[0]-1]?.m,sonra:src[ids.at(-1)+1]?.m};
    if (qaralama) ctx.qaralama=ids.map(i=>qaralama[i]);
    if (yeniden) ctx.yeniden=true;
    const got=await al(ids.map(i=>src[i]),ctx);
    ids.forEach(i=>{out[i]=null;});
    yerlesdir(ids,got);
  }
  for (const baxis of redakte?[false,true]:[false]) {
    const qaralama=baxis ? out.map(c=>c.m) : null;
    const ids=hamisi.filter(i=>baxis || !out[i]);
    for (let i=0;i<ids.length;) {
      const qrup=[ids[i++]];
      while (qrup.length<12 && ids[i]===qrup.at(-1)+1) qrup.push(ids[i++]);
      await alVeYoxla(qrup,qaralama);
      // Ayrı-ayrı sətirlər boşdursa yalnız onları öz konteksti ilə bərpa et.
      const bos=qrup.filter(j=>!out[j]);
      if (bos.length && (bos.length<qrup.length || redakte)) {
        // Bir-birindən uzaq iki itki eyni söhbətin qonşu sətirləri deyil.
        for (let j=0;j<bos.length;) {
          const start=j++;
          while (j<bos.length && bos[j]===bos[j-1]+1) j++;
          await alVeYoxla(bos.slice(start,j),qaralama,true);
        }
      }
      if (qrup.some(j=>!out[j])) return [];
    }
  }
  return out;
}
// Yalnız həmin xarici replikaların səsini redaktə sorğusuna əlavə et.
// Texniki səbəbdən səs açılmasa mətn üzrə ikinci yoxlama qüvvədədir.
function sesHissesi(file, rows, run=require("node:child_process").spawnSync, vaxtiSaxla=false) {
  if (!rows?.length || rows.length>12 || !rows.every(({b,s})=>Number.isFinite(b) &&
      Number.isFinite(s) && b>=0 && s>b && s<=180)) return null;
  const end=rows.at(-1).s, start=rows[0].b;
  if (end<=start) return null;
  const select=rows.map(({b,s})=>"between(t,"+(b-start).toFixed(3)+","+(s-start).toFixed(3)+")").join("+");
  // Replikaları axtaranda aradakı vaxt yerində qalsın. Seçilməyən səs
  // (o cümlədən yerli danışıq) dinləmə xidmətinə verilməsin.
  const filter=vaxtiSaxla ? "volume=0:enable='not("+select+")'" : "aselect='"+select+"',asetpts=N/SR/TB";
  const r=run("ffmpeg",["-nostdin","-v","error","-ss",String(start),"-t",String(end-start),"-i",file,
    "-map","0:a:0","-af",filter,"-ac","1","-ar","16000",
    "-b:a","48k","-f","mp3","pipe:1"],{maxBuffer:1500000,timeout:5000,killSignal:"SIGKILL"});
  if(r.status!==0 || !r.stdout?.length) return null;
  return {mime_type:"audio/mpeg",data:r.stdout.toString("base64")};
}
module.exports = { sesHissesi, lazim, yaz, yazAsync, hisseler, metn, tamamla, ehate };
