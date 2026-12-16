"use strict";
// Baku TV-nin açıq pleyerindəki əsas MP4. Səhifədəki skripti icra etmirik.
// Reklam, önizləmə və pleyerin sonrakı videoları sources siyahısına girmir.
const Q = require("./qayda.cjs");
const LINK = /^https:\/\/baku\.tv\/(?!dunyaa?\/|world\/|ru\/|en\/|embed\/)[\w-]+\/[\w-]+$/;
const MP4 = /^https:\/\/cdn\.baku\.tv\/videos\/[a-f0-9]{32}\.mp4$/;
function pleyer(html) {
  const h=html.match(/\bbakuTv\.setting\(\s*\{([\s\S]{1,6000}?)"sources"\s*:\s*\[([^\]]{1,4000})\]/);
  if (!h) return;
  const field = k=>h[1].replaceAll("\\/","/").match(new RegExp('"'+k+'"\\s*:\\s*"([^"]+)"'))?.[1];
  const id=field("id"),link=field("link"),embed=field("embed_link");
  if (!/^\d{1,12}$/.test(id) || !LINK.test(link) || embed!=="https://baku.tv/embed/"+id ||
      field("name")!=="Baku.TV" || field("player")!=="#bakutvplayer") return;
  let clips;
  try { clips=JSON.parse("["+h[2].replace(/,\s*$/,"")+"]"); } catch { return; }
  if (!Array.isArray(clips)) return;
  const clip=clips.length===1 ? clips[0] : clips.find(c=>c?.default===true);
  if (clip?.type!=="video/mp4" || !MP4.test(clip.src)) return;
  return {id,link,embed,url:clip.src};
}
const basliq = html=>html.match(/<h1\b[^>]*>\s*([^<>]{8,400})\s*<\/h1>/i)?.[1]?.replace(/&amp;/g,"&").replace(/&quot;/g,'"').trim();
const vaxt = html=>html.match(/<meta\s+property="article:published_time"\s+content="([^"]+)"/i)?.[1];
const teze = (t,now)=>/(?:Z|[+-]\d\d:\d\d)$/.test(t) && Q.tezePenceresinde(now-Date.parse(t));
function bakuWs(html,x,now) {
  const body=html.split('<div class="post-detail-content resize-area">')[1]?.split('<div class="social-media-banner')[0];
  if (!body || !Q.eyniBasliq(basliq(html)||"",x.title) || !teze(vaxt(html),now)) return;
  const ids=[...body.matchAll(/<div id="player-area-([^"]+)"/g)];
  if (ids.length!==1 || !/^\d{1,12}$/.test(ids[0][1])) return;
  const embed="https://baku.tv/embed/"+ids[0][1];
  const clips=[];
  for (const s of body.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/gi)) {
    try {
      const v=JSON.parse(s[1]);
      if (v?.["@type"]==="VideoObject") clips.push(v);
    } catch { return; }
  }
  const [v]=clips;
  if (clips.length!==1 || v.embedUrl!==embed || typeof v.name!=="string" ||
      !Q.eyniBasliq(v.name,x.title) || !teze(v.uploadDate,now)) return;
  return {embed,at:Math.min(Date.parse(vaxt(html)),Date.parse(v.uploadDate))};
}
async function oxu(html,x,{now,sehife}) {
  let link=x.sourceUrl, ilkin, embed, at=Date.parse(x.publishedAt);
  if (!Q.tezePenceresinde(now-at)) return;
  if (x.source==="Oxu.az") {
    const urls=[...html.matchAll(/<meta\s+itemprop="embedUrl"\s+content="(https:\/\/baku\.tv\/embed\/\d{1,12})"\s*\/?>/gi)];
    if (urls.length!==1) return;
    embed=urls[0][1];
  } else if (x.source==="Baku.ws") {
    const ws=bakuWs(html,x,now);
    if (!ws) return;
    at=Math.min(at,ws.at);
    embed=ws.embed;
  } else if (x.source!=="Baku TV") return;
  if (embed) {
    ilkin=pleyer(await sehife(embed));
    if (!ilkin || ilkin.embed!==embed) return;
    link=ilkin.link;
    html=await sehife(link);
  }
  const video=pleyer(html);
  if (!video || video.link!==link || (ilkin && (ilkin.id!==video.id || ilkin.url!==video.url))) return;
  if (!teze(vaxt(html),now)) return;
  const title=basliq(html);
  if (!title || !Q.eyniBasliq(title,x.title)) return;
  return {id:"rss-bakutv-"+video.id,url:video.url,source:"Baku TV",link,sourceUrl:link,
    title,text:title,publishedAt:new Date(Math.min(at,Date.parse(vaxt(html)))).toISOString()};
}
module.exports={oxu};
