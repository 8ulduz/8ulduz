"use strict";
// Rəsmi xəbər səhifəsi, veriliş və sosial elan yalnız ilk vaxt və
// axtarış siqnalıdır. Faylı kanalın öz oxuyucusu ayrıca təsdiqləyir.
const Q = require("./qayda.cjs");
const VK = require("../video-kanal.cjs");
const redaksiyalar = require("../../video-anewz.json").filter(r=>
  VK.qayda().azSources[r.source]?.includes(r.host) &&
  !VK.qayda().blockedHosts.some(h=>r.host===h || r.host.endsWith("."+h)) &&
  !VK.muxalifet(r.source));
const taninir = source => redaksiyalar.some(r=>r.source===source);

function uyqun(title, t, now) {
  return title && title.length<=500 && Q.tezePenceresinde(now-t) &&
    !VK.muxalifetMetn(title) && !Q.proqnoz({title});
}
function rss(r, s, now) {
  if (!/<rss\b/i.test(s) || !/<\/rss>/i.test(s)) throw Error("rss");
  const rows=[];
  for (const [,body] of s.matchAll(/<item\b[^>]*>([\s\S]*?)<\/item>/gi)) {
    const get=key=>(body.match(new RegExp("<"+key+">([\\s\\S]*?)</"+key+">","i"))?.[1]||"").trim()
      .replace(/^<!\[CDATA\[([\s\S]*)\]\]>$/,"$1").replace(/&amp;/g,"&").replace(/&quot;/g,'"');
    const title=get("title"), date=get("pubDate"), t=Date.parse(date), link=get("link");
    if (!/(?:[+-]\d{4}|GMT|UTC|Z)$/i.test(date) || !uyqun(title,t,now)) continue;
    let u;
    try { u=new URL(link); } catch { continue; }
    if (u.origin!=="https://"+r.host || u.username || u.password ||
        !/^\/[a-z0-9-]+\/[a-z0-9-]+\/\d+\/[\w%-]+\/news\/?$/i.test(u.pathname)) continue;
    rows.push({source:r.source,title,publishedAt:new Date(t).toISOString(),link:u.origin+u.pathname});
  }
  return rows;
}
function player(s,x,now) {
  const meta=s.match(/<meta\s+property="article:published_time"\s+content="([^"]+)"/i)?.[1];
  const t=Math.min(Date.parse(meta),Date.parse(x.publishedAt));
  const canonical=s.match(/<link\s+rel="canonical"\s+href="([^"]+)"/i)?.[1];
  if(canonical!==x.link || !Q.tezePenceresinde(now-t)) return;
  const id=s.match(/<iframe\b[^>]*\ssrc=["']https:\/\/www\.youtube(?:-nocookie)?\.com\/embed\/([\w-]{11})(?=[?"'\/])/i)?.[1];
  if(id) return {...x,id:"yt-"+id,publishedAt:new Date(t).toISOString()};
}
function tiktok(r,s,now) {
  const raw=s.match(/<script\b[^>]*\bid=["']SIGI_STATE["'][^>]*>([\s\S]*?)<\/script>/i)?.[1];
  if (!raw) throw Error("profil");
  const items=JSON.parse(raw).ItemModule;
  if (!items || typeof items!=="object") throw Error("profil");
  const rows=[];
  for (const x of Object.values(items)) {
    if (x?.author!==r.tiktok || !/^\d{15,22}$/.test(x.id) || !x.video || x.imagePost) continue;
    const t=Number(x.createTime)*1000;
    if (typeof x.desc==="string" && uyqun(x.desc,t,now))
      rows.push({id:"tt-"+x.id,title:x.desc,source:r.source,publishedAt:new Date(t).toISOString()});
  }
  return rows;
}
function izle({f,indi,log,oyat}) {
  const cache=new Map(), posts=new Map(), seen=new Map(), pause=new Map();
  let turn=0;
  async function get(url,signal) {
    const k=cache.get(url);
    const res=await f(url,{signal:AbortSignal.any([signal,AbortSignal.timeout(5000)]),redirect:"error",
      headers:{"user-agent":"Mozilla/5.0 (compatible; 8ulduz-bot; +https://8ulduz.az/)",...(k?{"if-none-match":k}:{})}});
    if (res.status===304) return "";
    if (res.status===429 || res.status===403) pause.set(new URL(url).hostname,indi()+900000);
    if (!res.ok || res.redirected || Number(res.headers?.get("content-length"))>2e6) {
      await res.body?.cancel?.(); throw Error("http");
    }
    let s="";
    if (res.body?.[Symbol.asyncIterator]) {
      const blocks=[];let bytes=0;
      for await(const b of res.body) {
        if ((bytes+=b.length)>2e6) throw Error("ölçü");
        blocks.push(b);
      }
      s=Buffer.concat(blocks).toString();
    } else s=await res.text();
    if (s.length>2e6 || signal.aborted) throw Error("ölçü");
    const tag=res.headers?.get("etag");
    if(tag && tag.length<200 && url.includes("/rss/")) cache.set(url,tag);
    return s;
  }
  function add(x) {
    if(!x) return;
    const old=posts.get(x.id);
    if (!old || x.publishedAt<old.publishedAt) posts.set(x.id,x);
    if(!old) oyat();
  }
  async function yenile(signal) {
    const now=indi(), index=turn++;
    for (const [url,time] of seen) if (now-time>300000) seen.delete(url);
    for (const [id,x] of posts) if (now-Date.parse(x.publishedAt)>7200000) posts.delete(id);
    await Promise.all(redaksiyalar.map(async r=>{
      const host="https://"+r.host;
      let ok=0, count=0, tt="fasilə";
      // Hər 30 saniyə ümumi lent. Alt lentlər eyni xəbəri təkrarlayır.
      // Onları növbə ilə ən çox 6 dövrədə yoxla, təkrar səhifəni yükləmə.
      const feeds=r.feeds.filter(k=>k!=="live");
      const list=["live",...feeds.filter((_,i)=>i%6===index%6)];
      const social=async()=>{
        if(pause.get("www.tiktok.com")>now) return;
        try {
          const s=await get("https://www.tiktok.com/@"+r.tiktok,signal);
          if(s) tiktok(r,s,indi()).forEach(add);
          tt="ok";
        } catch {tt="bağlı";pause.set("www.tiktok.com",now+900000);}
      };
      const worker=async()=>{
        while(list.length && !signal.aborted && !(pause.get(r.host)>indi())) {
          const key=list.shift();
          if (!/^[\w-]+(?:\/[\w-]+)?$/.test(key)) continue;
          count++;
          try {
            const body=await get(host+"/rss/"+key,signal);
            const rows=body ? rss(r,body,indi()) : [];
            ok++;
            for (const x of rows) {
              if(signal.aborted || pause.get(r.host)>indi() || seen.get(x.link)>indi()-30000) continue;
              seen.set(x.link,indi());
              try { add(player(await get(x.link,signal),x,indi())); } catch { /* növbəti dövrədə */ }
            }
          } catch { /* ayrı lentlər müstəqildir */ }
        }
      };
      await Promise.all([worker(),worker(),social()]);
      log("v2 fetch: "+r.source+" RSS "+ok+"/"+count+", TikTok "+tt);
    }));
  }
  function oxu(now) {
    return [...posts.values()].filter(x=>Q.tezePenceresinde(now-Date.parse(x.publishedAt)));
  }
  return {yenile,oxu};
}
module.exports={izle,rss,player,tiktok,taninir};
