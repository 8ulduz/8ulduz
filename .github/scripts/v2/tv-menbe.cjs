"use strict";

// Rəsmi mənbələrin birbaşa video siyahıları. Hələ namizəddir, fayl deyil.
// Məqalədə faylın mənsubiyyətini, digər lentlərdə ilkin vaxtı menbe.cjs yoxlayır.
const {createHash} = require("node:crypto");
const path = require("node:path");
const VK = require("../video-kanal.cjs");
const VM = require("../video-menbe.cjs");
const Q = require("./qayda.cjs");
const siyahi = require("../../video-yerli-tv.json").tv;
const LIMIT = 1_000_000;
let pozuntu;

function kanallar() {
  const p = VK.qayda();
  return siyahi.filter(r => {
    const uygun = h => r.kanal === h || r.kanal.endsWith("." + h);
    return [r.sayt,r.lent].every(u => new URL(u).origin === "https://" + r.kanal && !new URL(u).username && !new URL(u).password) &&
      p.azSources[r.ad]?.some(uygun) && !p.blockedHosts.some(uygun) && !VK.muxalifet(r.ad);
  }).map(r => ({...r}));
}
async function sehife(row,f,signal,hal) {
  const bas = {signal,redirect:"manual",headers:{"user-agent":"Mozilla/5.0 (compatible; 8ulduz-bot; +https://8ulduz.az/)"}};
  let r = await f(row.lent, bas);
  // Eyni saytın öz yönləndirməsi (məsələn /rss → /rss/) lenti kəsməsin.
  // Başqa hosta keçid izlənmir.
  if (r && [301,302,303,307,308].includes(r.status)) {
    const yer = r.headers?.get?.("location");
    await r.body?.cancel?.();
    let novbeti = "";
    try {
      const u = new URL(yer, row.lent);
      if (u.origin === new URL(row.lent).origin && u.protocol === "https:" && !u.username && !u.password) novbeti = u.href;
    } catch { /* yönləndirmə oxunmadı */ }
    if (!novbeti) { hal("xeta"); return null; }
    r = await f(novbeti, bas);
  }
  if (!r?.ok || r.redirected || signal.aborted || Number(r.headers?.get?.("content-length")) > LIMIT) {
    await r?.body?.cancel?.();
    hal(r?.status===429 ? "limit" : [401,403].includes(r?.status) ? "icaze" : "xeta");
    return null;
  }
  if (!r.body?.[Symbol.asyncIterator]) {
    const s = await r.text();
    if (Buffer.byteLength(s)>LIMIT) throw new Error("Lent böyükdür");
    return s;
  }
  const hisse = [];
  let n = 0;
  for await (const b of r.body) {
    if ((n += b.length) > LIMIT || signal.aborted) throw new Error("Lent yarımçıqdır");
    hisse.push(b);
  }
  return Buffer.concat(hisse).toString("utf8");
}
// Qafqazinfo xülasəni XML-də kodlanmış CDATA ilə verir. Onu HTML
// teqləri ilə birlikdə silsək, hadisənin yerini də itiririk.
const ac = s => String(s || "").replace(/&lt;!\[CDATA\[([\s\S]*?)\]\]&gt;/gi,"$1")
  .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g,"$1").replace(/&#(?:10|13);/g," ").replace(/&amp;/gi,"&")
  .replace(/&(?:quot|#34);/gi,'"').replace(/&(?:apos|#39);/gi,"'")
  .replace(/&#(8\d{3}|17[01]);/g,(_,n)=>String.fromCharCode(Number(n))).replace(/&nbsp;/gi," ")
  .replace(/&lt;/gi,"<").replace(/&gt;/gi,">").replace(/<[^>]*>/g," ").replace(/\s+/g," ").trim();
const video = /v[iİ]deo|görüntü/iu;
const AY = ["yanvar","fevral","mart","aprel","may","iyun","iyul","avqust","sentyabr","oktyabr","noyabr","dekabr"];
const baku = (gun,saat) => gun.split(".").reverse().join("-")+"T"+saat+":00+04:00";

function* xml(s, r) {
  const sitemap = r.nov === "sitemap";
  const ad = sitemap ? "url" : "item";
  for (const h of s.split(new RegExp("<"+ad+">","i")).slice(1)) {
    const i = h.indexOf("</"+ad+">");
    if (i < 0) continue;
    const kart = h.slice(0,i);
    const al = t => ac(kart.match(new RegExp("<"+t+">([\\s\\S]*?)</"+t+">","i"))?.[1]);
    if (sitemap) {
      if (al("news:language") === "az")
        yield [al("loc"),al("news:title"),al("news:publication_date")];
    } else {
      const title = al("title"), link = al("link"), bolme = al("category");
      if (/^(?:dünya|xarici|digər ölkələr)/iu.test(bolme)) continue;
      if (r.ad === "Axar.az" && (/^planet$/i.test(bolme) || /\/news\/planet\//i.test(link))) continue;
      // BakuPost və Qafqazinfo VİDEO işarəsini təkcə ünvanda saxlaya bilir.
      // Oxu.az-ın yerli xəbəri isə video işarəsi olmadan da səhifə yoxlamasına gedir.
      const yol = link.split(/[?#]/,1)[0];
      const isare = video.test(title) || /^(?:veb tv|v[iİ]deolent)$/i.test(bolme) ||
        /(?:^|[-_/])(?:videolent|video)(?:[-_/]|$)/i.test(yol) ||
        /<(?:video\b|(?:media:content|enclosure)\b[^>]*\btype=["']video\/)|\bdata-telegram-post=["']/i.test(kart);
      if (isare || r.yerliMeqale) yield [link,title,al("pubDate"),al("description"),isare];
    }
  }
}

function* siyahiOxu(s, r, now) {
  const {nov} = r;
  if (nov === "rss" || nov === "sitemap") return yield* xml(s,r);
  if (nov === "bakuws") {
    // Kartdakı dəqiqə yalnız seçim siqnalıdır. Məqalənin və Baku TV-nin
    // tam tarixləri ayrıca yoxlanmadan pleyerin faylı istifadə edilmir.
    for (const kart of s.split(/<div class="post-item">/i).slice(1)) {
      const vaxt = kart.match(/<span class="post-item-date-time">([01]\d|2[0-3]):([0-5]\d)<\/span>\s*<span class="post-item-date-day">Bu gün<\/span>/);
      const bas = kart.match(/<h3 class="post-item-title">\s*<a href="([^"]+)"[^>]*>([^<]+)<\/a>/);
      if (!vaxt || !bas || !kart.includes('class="post-item-icon" title="VİDEO"')) continue;
      const t = Q.gunBasi(now) + (Number(vaxt[1])*60+Number(vaxt[2]))*60000;
      yield [bas[1],ac(bas[2]),new Date(t).toISOString()];
    }
  }
  if (nov === "azertac") {
    // Öndəki kartda tarix başlıqdan sonra, son videolarda isə əvvəldir.
    for (const kart of s.split(/<div class="sa-post\b/i).slice(1)) {
      const bas = kart.match(/<h2 class="entry-title[^"]*">\s*<a href="(\/video\/\d+)">([^<]+)/i);
      const vaxt = kart.match(/<li>\s*(\d\d\.\d\d\.\d{4}) \[(\d\d:\d\d)\]\s*<\/li>/);
      if (bas && vaxt) yield [bas[1],ac(bas[2]),baku(vaxt[1],vaxt[2])];
    }
  }
  if (nov === "ntv") {
    const adlar = new Map();
    for (const [,u,metn] of s.matchAll(/<a\b[^>]*\shref="(\/news\/[^"]+)"[^>]*>([\s\S]*?)<\/a>/gi)) {
      const t = ac(metn);
      if (video.test(t)) adlar.set(u,t);
      const v = t.match(/^(\d\d:\d\d) (\d\d\.\d\d\.\d{4})$/);
      if (v && adlar.has(u)) yield [u,adlar.get(u),baku(v[2],v[1])];
    }
  }
  if (nov === "bax") {
    // Redaksiyaların videonu özü yüklədiyi portal. Mənbə media:credit-dədir,
    // siyahıda olmayan ad götürülmür. Fayl elə lentin özündə yazılır.
    for (const kart of s.split("<item>").slice(1)) {
      const al = rx => ac(kart.match(rx)?.[1]);
      const kredit = al(/<media:credit[^>]*>([^<]+)</), ad = Object.hasOwn(r.kreditler,kredit) && r.kreditler[kredit];
      const title = al(/<title>([\s\S]*?)<\/title>/), url = kart.match(/<media:content url="([^"]+)" type="video\/mp4"/)?.[1];
      const pleyer = kart.match(/<media:player url="([^"]+)"/)?.[1];
      if (ad && url && pleyer && title.length >= 12)
        yield [al(/<link>([^<]+)</),title,al(/<pubDate>([^<]+)</),"",true,{ad,bax:{url,pleyer}}];
    }
  }
  if (nov === "avtosfer") {
    // Tarix «25 Dekabr 2026 09:16» formasındadır, Bakı vaxtıdır.
    for (const kart of s.split(/<article class="news_list">/i).slice(1)) {
      const link = kart.match(/<a href="(\/az\/[a-z0-9-]+\/[^"\/]+-\d{4,})"/i)?.[1];
      const title = ac(kart.match(/<div class="headline">([\s\S]*?)<\/div>/i)?.[1]);
      const v = kart.match(/<div class="datetime">\s*(\d{1,2}) (\p{L}+) (\d{4}) (\d\d:\d\d)\s*<\/div>/iu);
      const ay = v ? AY.indexOf(v[2].toLocaleLowerCase("az"))+1 : 0;
      if (link && title && ay && (video.test(title) || /-video-\d+$/.test(link)))
        yield [link,title,baku([v[1].padStart(2,"0"),String(ay).padStart(2,"0"),v[3]].join("."),v[4])];
    }
  }
  if (nov === "gence") {
    for (const kart of s.split(/<div class="post__item"/i).slice(1)) {
      const vaxt = kart.match(/<time\b[^>]*itemprop="datePublished"[^>]*datetime="([^"]+)"/i)?.[1];
      const bas = kart.match(/<h3\b[^>]*>\s*<a\b[^>]*href="([^"]+)"[^>]*>\s*<span itemprop="headline">([^<]+)/i);
      if (bas && vaxt && (video.test(bas[2]) || /class="post-item-icon" title="Video"/i.test(kart)))
        yield [bas[1],ac(bas[2]),vaxt];
    }
  }
}

async function oxu(row,{f=fetch,now=Date.now(),indi,signal,hal=()=>{},yerliEhtiyat=false}={}) {
  const r = kanallar().find(k => k.kanal === row?.kanal && k.ad === row.ad && k.lent === row.lent);
  if (!r || signal?.aborted) { hal(r ? "xeta" : "icaze"); return []; }
  const limit = AbortSignal.timeout(7500);
  const stop = signal ? AbortSignal.any([signal,limit]) : limit;
  let s;
  try { s = await sehife(r,f,stop,hal); } catch { hal("xeta"); return []; }
  if (s === null) return [];
  // Sorğu yolda ikən çıxan video növbəti 30 saniyəlik dövrəyə qalmasın.
  if (indi) now=Math.max(now,indi());
  const format = {rss:/<rss\b/i,sitemap:/<urlset\b/i,bakuws:/class="post-item-date-time"/,azertac:/class="sa-post\b/,ntv:/href="\/news\//,gence:/class="post__item"/,avtosfer:/class="news_list"/,bax:/<media:credit/};
  if (stop.aborted || !format[r.nov]?.test(s)) { hal("xeta"); return []; }
  hal("ok");
  const xeberler = new Map();
  // Facebook işləməyəndə həmin redaksiyanın RSS-dəki yerli xəbərləri
  // də yoxlanır. Video işarəsi uydurulmur. Fayl məqalənin özündən gəlir.
  const lent=yerliEhtiyat && r.nov==="rss" ? {...r,yerliMeqale:true} : r;
  for (const [link,title,vaxt,metn,isare=true,elave] of siyahiOxu(s,lent,now)) {
    if (!link || !title || title.length > 500 || !/(?:Z|GMT|UTC|[+-]\d\d:?\d\d)$/i.test(vaxt)) continue;
    const t = Date.parse(vaxt);
    if (!Number.isFinite(t) || t > now) continue;
    let u;
    try { u = new URL(link,r.lent); } catch { continue; }
    // Bu lentdə məqalənin daimi ünvanı /?p=<nömrə> formasındadır.
    const nomre = r.ad === "Azpolitika.info" && /^\?p=[1-9]\d{0,11}$/.test(u.search);
    if (u.origin !== "https://"+r.kanal || u.username || u.password || (u.pathname === "/" && !nomre) ||
        /\/(?:dunyaa?|world|xarici|ru|en)\//i.test(u.pathname)) continue;
    if (r.kanal === "lent.az") u.pathname = u.pathname.replace(/(-\d+)\/1$/,"$1");
    u.hash = "";
    const sourceUrl = u.href;
    const kohne = xeberler.get(sourceUrl);
    if (kohne && Date.parse(kohne.publishedAt) <= t) {
      kohne.video ||= isare;
      continue;
    }
    const id = createHash("sha256").update(sourceUrl).digest("hex").slice(0,20);
    xeberler.set(sourceUrl,{id,source:elave?.ad || r.ad,...(elave && {bax:elave.bax}),lang:"az",sourceUrl,title,summary:(metn || "").slice(0,500),
      category:"xeber",publishedAt:new Date(t).toISOString(),video:isare || !!kohne?.video});
  }
  return [...xeberler.values()].filter(a => {
    if (!Q.tezePenceresinde(now-Date.parse(a.publishedAt))) return false;
    const text = a.title+" "+a.summary;
    pozuntu ||= require("../topics.cjs").loadApp(path.resolve(__dirname,"../../..")).policyViolation;
    if (pozuntu(a) || VK.muxalifetMetn(text) || VM.yayim(a) || Q.proqnoz(a)) return false;
    const yerli = Q.azHadise({title:a.title,text});
    return a.video ? yerli !== false : yerli === true;
  });
}
module.exports = {kanallar,oxu};
