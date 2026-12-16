"use strict";
// Baku TV-nin açıq pleyerindəki əsas MP4. Səhifədəki skripti icra etmirik.
// Reklam, önizləmə və pleyerin sonrakı videoları sources siyahısına girmir.
const Q = require("./qayda.cjs");
const LINK = /^https:\/\/baku\.tv\/(?!dunya\/|world\/|ru\/|en\/|embed\/)[\w-]+\/[\w-]+$/;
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
async function oxu(html,x,{now,sehife}) {
  let link=x.sourceUrl, ilkin;
  if (x.source==="Oxu.az") {
    const urls=[...html.matchAll(/<meta\s+itemprop="embedUrl"\s+content="(https:\/\/baku\.tv\/embed\/\d{1,12})"\s*\/?>/gi)];
    if (urls.length!==1) return;
    const embed=urls[0][1];
    ilkin=pleyer(await sehife(embed));
    if (!ilkin || ilkin.embed!==embed) return;
    link=ilkin.link;
    html=await sehife(link);
  } else if (x.source!=="Baku TV") return;
  const video=pleyer(html);
  if (!video || video.link!==link || (ilkin && (ilkin.id!==video.id || ilkin.url!==video.url))) return;
  const vaxt=html.match(/<meta\s+property="article:published_time"\s+content="([^"]+)"/i)?.[1];
  if (!/(?:Z|[+-]\d\d:\d\d)$/.test(vaxt) || !Q.tezePenceresinde(now-Date.parse(vaxt))) return;
  const title=html.match(/<h1\b[^>]*>\s*([^<>]{8,400})\s*<\/h1>/i)?.[1]?.replace(/&amp;/g,"&").replace(/&quot;/g,'"').trim();
  if (!title || !Q.eyniBasliq(title,x.title)) return;
  return {id:"rss-bakutv-"+video.id,url:video.url,source:"Baku TV",link,sourceUrl:link,
    title,text:title,publishedAt:new Date(Math.min(Date.parse(x.publishedAt),Date.parse(vaxt))).toISOString()};
}
module.exports={oxu};
