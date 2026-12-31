"use strict";
// Yalnız öz səhifəmizin artıq dərc olunmuş videolarını oxu. Burada
// konteynerin yaradılması, dərc, təkrar göndəriş və jurnal yazısı yoxdur.
const crypto = require("node:crypto");
const Q = require("./qayda.cjs");
const GUN = 86400000, SEHIFE = 6;
const duz = s => typeof s === "string" ? s.normalize("NFC").replace(/\r\n?/g,"\n")
  .split("\n").map(t=>t.trim().replace(/[ \t\u00a0]+/g," ")).filter(Boolean).join("\n") : "";
const nomre = s => typeof s === "string" && /^[1-9]\d{0,24}$/.test(s);
const hesab = net => net === "instagram" || net === "facebook";
const imza = (net,metn) => metn ? crypto.createHash("sha256").update(net+"\n"+metn).digest("hex") : "";

// Rezerv zamanı dərc edən modulun öz mətnini götür. Açıq jurnala
// videonun təsvirini və sahibin mətnini köçürmək lazım deyil.
function iz(net,x) {
  if (!hesab(net) || !x?.title) return "";
  const meta = require("./paylas.cjs").metaOf(x,{metaKredit:true});
  const S = require("../sosial-video.cjs");
  return imza(net,duz(net==="instagram" ? S.igText(meta) : S.fbText(meta)));
}

// Vaxt pəncərəsi, iki eyni namizəd və artıq istifadə edilmiş qəbz
// bütün hesabın siyahısı üzrə çağıran tərəfindən yoxlanılır.
function uygun(net,p,row) {
  if (!hesab(net) || row?.net !== net || !nomre(row.id) || !row.title || !p?.title) return false;
  const hash = p.qebzIz?.[net];
  if (hash != null) return /^[a-f0-9]{64}$/.test(hash) && row.iz === hash;
  // Köhnə rezerv yalnız başlığı saxlayır (180 simvola qədər).
  // Oxşar başlıq, gövdədəki cümlə və ya ümumi qısa ad sübut deyil.
  const title = duz(Q.linksiz(p.title));
  if (p.title.length >= 180 || title !== row.title || !Q.deqiqBasliq(title,title)) return false;
  if (net==="facebook" && row.fbTitle && duz(require("../social.cjs").cut(p.title,100)) !== row.fbTitle) return false;
  return row.etiket === true;
}

function yoxla(ok) {
  if (!ok) throw Error("Meta video siyahısı natamamdır");
}
const tarix = s => {
  const t=typeof s==="string" && /^\d{4}-\d{2}-\d{2}T\d\d:\d\d:\d\d(?:\.\d+)?(?:Z|[+-]\d\d:?\d\d)$/.test(s) ? Date.parse(s) : NaN;
  yoxla(Number.isSafeInteger(t));
  return t;
};
function video(net,m,t) {
  const ig = net==="instagram";
  if (ig) {
    yoxla(["VIDEO","IMAGE","CAROUSEL_ALBUM"].includes(m.media_type));
    if (m.media_type!=="VIDEO") return null;
    yoxla(typeof m.media_product_type==="string" && m.media_product_type);
    if (m.media_product_type!=="REELS") return null;
  } else {
    // Facebook-da yükləmə nömrəsi hələ emal zamanı yarana bilər.
    // Dərc mərhələsi bitməyibsə bu nömrə ilə rezerv bağlanmır.
    const s=m.status, phase=s?.publishing_phase?.status;
    yoxla(typeof s?.video_status==="string" && s.video_status);
    if (m.published===false || s?.video_status!=="ready" || (phase && phase!=="complete") ||
        (!phase && !m.permalink_url)) return null;
  }
  const cap=duz(ig ? m.caption : m.description);
  if (!cap) return null;
  const lines=cap.split("\n");
  const etiket=lines.at(-1)===(ig ? "#8ulduz #xəbərlər #Azərbaycan #video" : "#8ulduz #xəbərlər #Azərbaycan");
  return {net,id:m.id,t,title:lines[0],iz:imza(net,cap),etiket,...(!ig && m.title && {fbTitle:duz(m.title)})};
}

async function oxu(net,{env=process.env,fetch:f=globalThis.fetch,now=Date.now(),since=now-GUN,state}={}) {
  const page=env.FB_PAGE_ID, ig=net==="instagram", VK=require("../video-kanal.cjs");
  yoxla(hesab(net) && nomre(page) && env.FB_PAGE_TOKEN && Number.isSafeInteger(now) &&
    Number.isSafeInteger(since) && since<=now && !(state && VK.metaYuk(state,now)));
  const ver=/^v\d{1,2}\.\d$/.test(env.FB_GRAPH_VERSION) ? env.FB_GRAPH_VERSION : "v27.0";
  const signal=AbortSignal.timeout(15000);
  async function get(path,query,key) {
    const url="https://graph.facebook.com/"+ver+"/"+path+"?"+new URLSearchParams(query);
    try {
      const r=await f(url,{method:"GET",headers:{authorization:"Bearer "+key},redirect:"error",signal});
      yoxla(r.ok && VK.yukOf(r.headers?.get?.("x-app-usage"))<VK.YUK_HEDD);
      const j=await r.json();
      yoxla(j && !j.error);
      return j;
    } catch { throw Error("Meta video siyahısı oxunmadı"); }
  }
  const profil=await get(page,{fields:ig ? "id,access_token,instagram_business_account" : "id,access_token"},env.FB_PAGE_TOKEN);
  yoxla(profil.id===page);
  const id=ig ? profil.instagram_business_account?.id : page;
  yoxla(nomre(id) && (!ig || !env.IG_USER_ID || env.IG_USER_ID===id));
  // Adi açıq səhifəni oxumaq onun sahibi olduğumuzu sübut etmir.
  // Graph ayrıca səhifə açarı vermirsə göndəricinin kimliyini yoxla.
  if (!profil.access_token) yoxla((await get("me",{fields:"id"},env.FB_PAGE_TOKEN)).id===page);
  const key=profil.access_token || env.FB_PAGE_TOKEN;
  yoxla(typeof key==="string" && key.trim());
  const fields=ig ? "id,caption,timestamp,media_type,media_product_type" : "id,title,description,created_time,permalink_url,status";
  const out=new Map();
  for (const edge of ig ? ["media"] : ["video_reels","videos"]) {
    let after="";
    const seen=new Set();
    for (let n=0;n<SEHIFE;n++) {
      const j=await get(id+"/"+edge,{fields,limit:"50",...(after && {after})},key);
      yoxla(Array.isArray(j.data));
      let son=Infinity, sirali=true;
      for (const m of j.data) {
        yoxla(nomre(m?.id));
        const t=tarix(ig ? m.timestamp : m.created_time);
        if (t>son) sirali=false;
        son=t;
        if (t<since || t>now) continue;
        const row=video(net,m,t);
        if (!row) continue;
        const old=out.get(row.id);
        // Eyni Facebook videosu hər iki siyahıda ola bilər.
        yoxla(!old || (old.t===t && old.iz===row.iz && !(old.fbTitle && row.fbTitle && old.fbTitle!==row.fbTitle)));
        if (!old || row.fbTitle) out.set(row.id,row);
      }
      if (!j.paging?.next || (sirali && son<since)) break;
      // Graph-ın verdiyi ünvanı izləmirik. Açar yalnız eyni hesaba gedir.
      after=j.paging.cursors?.after;
      yoxla(j.data.length && typeof after==="string" && after && !seen.has(after) && n+1<SEHIFE);
      seen.add(after);
    }
  }
  return [...out.values()];
}
module.exports={oxu,uygun,iz};
