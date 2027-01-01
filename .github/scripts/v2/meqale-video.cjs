"use strict";
// Telegram elanı təkbaşına fayl və ya redaksiya təsdiqi deyil.
// Məqalənin ünvanı, başlığı, dərc vaxtı və pleyeri ayrıca yoxlanır.
const {createHash}=require("node:crypto");
const Q=require("./qayda.cjs"), VK=require("../video-kanal.cjs"), VM=require("../video-menbe.cjs");
const vaxt=x=>Date.parse(x.publishedAt);
function uygun(a,b) {
  const reqem=s=>(s.match(/\d+/g)||[]).join(" ");
  return !!a && !!b && a.length>=12 && b.length>=12 && Q.eyniBasliq(a,b) && reqem(a)===reqem(b);
}
function elan(p,m,now) {
  if (!p || p.video || p.fwd || !p.text || !Q.tezePenceresinde(now-p.at) ||
      !m.ad || m.aktiv===false || p.kanal?.toLowerCase()!==m.kanal.toLowerCase() ||
      !(p.dur>0 || /v[iİ]deo|görüntü/iu.test(p.text))) return;
  const title=Q.menbeSetri(p.text).basliq;
  if (!title || title.length<12 || Q.proqnoz({title,text:p.text}) ||
      VK.muxalifet([m.ad,m.kanal]) || VK.muxalifetMetn([p.text,...(p.links||[])].join(" "))) return;
  return title;
}
// Sosial şəbəkənin ünvansız videosu təkbaşına nə URL yaradır, nə
// də saytın məqaləsinə yerli status verir. Bir başlığa iki məqalə
// düşürsə, onların hansının klipə aid olduğu bilinmir.
function igIzleri(rss,elanlar,now,yerliSayt) {
  if (!elanlar?.length) return rss;
  const secim=new Map();
  for (const e of elanlar) {
    if (!e.title || !Q.tezePenceresinde(now-vaxt(e))) continue;
    const rows=rss.filter(a=>a?.source===e.source && a.id && a.lang==="az" &&
      a.category!=="dunya" && a.sourceUrl && yerliSayt(a.source,a.sourceUrl) &&
      Number.isFinite(vaxt(a)) && vaxt(a)<=now && uygun(e.title,a.title));
    if (new Set(rows.map(a=>a.sourceUrl)).size!==1) continue;
    const ilk=Math.min(vaxt(e),...rows.map(vaxt));
    for (const a of rows) secim.set(a,Math.min(secim.get(a)??Infinity,ilk));
  }
  if (!secim.size) return rss;
  return rss.map(a=>{
    const t=secim.get(a);
    if (!t || !Q.tezePenceresinde(now-vaxt(a))) return a;
    return {...a,video:true,...(!a.video && {igIz:true}),publishedAt:new Date(t).toISOString()};
  });
}
function izler(rss,kanallar,kes,now,yerliSayt) {
  if (!kes) return rss;
  const elave=new Map();
  for (const m of kanallar) for (const p of kes.get(m.kanal.toLowerCase())||[]) {
    const title=elan(p,m,now);
    if (!title) continue;
    const links=[...new Set((p.links||[]).filter(u=>{
      if (!yerliSayt(m.ad,u) || u.length>2048 || VM.YAD.test(u) || VM.REKLAM.test(u)) return false;
      const url=new URL(u);
      return !url.hash && !url.search && /[\p{L}\d_-]{5,}/u.test(url.pathname) &&
        !/\/(?:ru|en|dunyaa?|world|xarici)\/|\.(?:mp4|jpg|jpeg|png|webp|pdf|js|xml|mp3)$/i.test(url.pathname);
    }))];
    // Lentdə olan məqalənin başlığı və bütün qaydaları olduğu kimi qalır.
    const tapilan=rss.filter(a=>a.source===m.ad && a.lang==="az" && a.category!=="dunya" &&
      a.id && a.sourceUrl && [title,p.text.trim().split(/\r?\n/)[0]].some(t=>uygun(t,a.title)) && (!links.length || links.includes(a.sourceUrl)));
    if (tapilan.length) {
      for (const a of tapilan) {
        const t=Math.min(vaxt(a),p.at,vaxt(elave.get(a.sourceUrl)||a));
        if (Q.tezePenceresinde(now-t)) elave.set(a.sourceUrl,{...a,video:true,publishedAt:new Date(t).toISOString()});
      }
    } else if (links.length===1 && !rss.some(a=>a.sourceUrl===links[0])) {
      const sourceUrl=links[0];
      if (vaxt(elave.get(sourceUrl)||{})<=p.at) continue;
      elave.set(sourceUrl,{id:createHash("sha256").update(sourceUrl).digest("hex").slice(0,20),
        source:m.ad,sourceUrl,lang:"az",title,summary:p.text.slice(0,500),category:"xeber",
        video:true,publishedAt:new Date(p.at).toISOString(),tgIz:true});
    }
  }
  return elave.size ? [...rss,...elave.values()] : rss;
}
const temiz=s=>s.replace(/<!--[\s\S]*?-->|<(script|style|template|noscript)\b[^>]*>[\s\S]*?<\/\1\s*>/gi,"");
function meqale(html,x,now) {
  const s=temiz(html), head=s.split(/<\/head>/i,1)[0];
  const meta=new Map();
  for (const [tag] of head.matchAll(/<meta\s[^>]*>/gi)) {
    const ad=tag.match(/\sproperty=["'](og:url|og:title|article:published_time)["']/i)?.[1]?.toLowerCase();
    const v=tag.match(/\scontent=(["'])(.*?)\1/is)?.[2]?.replace(/&amp;/g,"&").replace(/&quot;/g,'"');
    if (!ad || !v) continue;
    if (meta.has(ad) && meta.get(ad)!==v) return;
    meta.set(ad,v);
  }
  const pub=meta.get("article:published_time"), title=meta.get("og:title");
  if (meta.get("og:url")!==x.sourceUrl || !uygun(x.title,title) || !/(?:Z|[+-]\d\d:?\d\d)$/.test(pub) ||
      !Q.tezePenceresinde(now-Date.parse(pub)) || !Q.tezePenceresinde(now-vaxt(x))) return;
  return {title,publishedAt:new Date(Math.min(vaxt(x),Date.parse(pub))).toISOString()};
}

const frame=/^https:\/\/newstube\.az\/embed\/([1-9]\d{0,11})$/;
function variant(url,embed) {
  const id=embed?.match(frame)?.[1];
  const m=url?.match(/^https:\/\/newstube\.az\/get_file\/1\/[a-f0-9]{32}\/(\d{1,12})\/(\d{1,12})\/(\d{1,12})_(360|480|720|1080)p\.mp4\/$/);
  if (id && m && m[1]===String(Math.floor(Number(id)/1000)*1000) && m[2]===id && m[3]===id) return Number(m[4]);
}
// Pleyer yalnız adı yazılan saytın öz məqaləsində, mətn blokunun içində oxunur.
const SAYTLAR={
  "Milli.az":{unvan:/^https:\/\/news\.milli\.az\/[\w-]+\/[1-9]\d{0,11}\.html$/,blok:/<div\s+class=["']article_text["']\s*>/i},
  "Day.Az":{unvan:/^https:\/\/news\.day\.az\/azerinews\/[1-9]\d{0,11}\.html$/,blok:/<div\s+class=["']article-body["']\s*>/i},
  "Medianews.az":{unvan:/^https:\/\/medianews\.az\/[\w-]+$/,blok:/<div\s+id=["']news-content["']\s+class=["']news-content-wrapper["']\s*>/i}
};
function newsTubeSayt(x) {
  const s=Object.hasOwn(SAYTLAR,x.source) && SAYTLAR[x.source];
  return s && s.unvan.test(x.sourceUrl) ? s : null;
}
// Açılmış <div>-in öz bağlanışına qədər olan hissə.
function blokSonu(s) {
  let d=1;
  for (const m of s.matchAll(/<(\/?)div\b[^>]*>/gi)) if (!(d+=m[1]?-1:1)) return s.slice(0,m.index);
  return "";
}
async function newsTube(html,x,now,sehife) {
  const sayt=newsTubeSayt(x);
  if (!sayt) return;
  const info=meqale(html,x,now);
  if (!info) return;
  const bolme=temiz(html).split(sayt.blok);
  if (x.source==="Milli.az" ? bolme.length!==2 : bolme.length<2) return;
  // Day.Az mətndən əvvəl şrift düymələrini iç-içə <div>-də, mətndən sonra isə
  // reklamı eyni adlı ikinci blokda verir. Yalnız birinci blok oxunur.
  const body=blokSonu(bolme[1]);
  const tags=[...body.matchAll(/<iframe\b[^>]*>/gi)];
  if (tags.length!==1) return;
  const pleyer=tags[0][0].match(/\ssrc=["']([^"']+)["']/i)?.[1];
  if (!frame.test(pleyer)) return;
  // Yalnız pleyerin elan etdiyi açıq MP4-lər. Səhifədəki kod işə salınmır.
  const js=(await sehife(pleyer)).replace(/<!--[\s\S]*?-->/g,"");
  const bloklar=[...js.matchAll(/<script\s*>([\s\S]*?)<\/script>/gi)].map(a=>a[1])
    .filter(s=>/\bnew Playerjs\(/.test(s) && /\bid:\s*"daytube_player"/.test(s) && /\bfile:\s*video_url\.toString\(\)/.test(s));
  if (bloklar.length!==1 || bloklar[0].match(/\bembed:\s*"([^"]+)"/)?.[1]!==pleyer) return;
  const list=bloklar[0].match(/var video_url\s*=\s*\[\];([\s\S]{1,3000}?)\s*function makeCorrelator\(/)?.[1]?.trim();
  if (!list) return;
  let url,best=0;
  for (const line of list.split(/\r?\n/)) {
    if (!line.trim()) continue;
    const v=line.trim().match(/^video_url\.push\("\[(\d+)p\]([^"]+)"\);$/);
    if (!v || variant(v[2],pleyer)!==Number(v[1])) return;
    if (Number(v[1])>best) {best=Number(v[1]);url=v[2];}
  }
  if (url) return {url,pleyer,publishedAt:info.publishedAt};
}
module.exports={elan,izler,igIzleri,meqale,newsTube,newsTubeSayt,variant};
