"use strict";
// Mənbələr: sahibin növbəsi, X (data/reels.json), Telegram və Instagram kanalları, saytın RSS lenti (dərc vaxtı).
const fs = require("fs"), path = require("path");
const { gizle } = require("./log.cjs");
const Q = require("./qayda.cjs");
const Meqale = require("./meqale-video.cjs");
const TgApi = require("./tg-api.cjs");
const Y = require("../sahib-yeniden.cjs");
const HOST_RE = /^(?:video\.twimg\.com|(?:[a-z0-9-]+\.)*(?:telesco\.pe|cdn-telegram\.org|telegram-cdn\.org|cdninstagram\.com|fbcdn\.net))$/i;
function urlOlur(u,x) {
  if (x?._tgApi) return TgApi.tesdiqli(u,x);
  if (x?.nov === "fb") return x.url === u && require("./fb-menbe.cjs").tesdiqli(x);
  if (x?.nov === "rss") return x.url === u && saytTesdiqli(x);
  try { const h = new URL(u); return h.protocol === "https:" && HOST_RE.test(h.hostname); } catch { return false; }
}
function reelsOxu(file) {
  try { const j = JSON.parse(fs.readFileSync(file, "utf8")); return Array.isArray(j?.items) ? j.items : []; } catch { return []; }
}
function sahibFayl(file) {
  try {
    const j=JSON.parse(fs.readFileSync(file,"utf8"));
    return [...(Array.isArray(j?.items) ? j.items : []),
      ...(Array.isArray(j?.berpa) ? j.berpa.filter(x=>x?.berpa===true) : [])];
  } catch { return []; }
}
function rssOxu(file) {
  try { const j = JSON.parse(fs.readFileSync(file, "utf8")); return Array.isArray(j?.articles) ? j.articles : []; } catch { return []; }
}
// main-dəki news.json on dəqiqədən bir dəyişir. On dəqiqəlik pəncərə üçün
// saytın dəqiqəlik lentini də oxu. 45-ci saniyədən əvvəl həmin yol hələ 404 verə bilər.
const sonLent = new WeakMap();
async function canliRss(f, now, signal, erkənToken, yerli=false) {
  const deq = Math.floor((now - (erkənToken ? 0 : 45000)) / 60000);
  const kes = sonLent.get(f);
  if (kes?.deq >= deq) return kes.articles;
  // Yaranmamış raw yoluna erkən sorğu sayt oxucuları üçün də 404-ü keşləyər.
  // Cari dəqiqəni yalnız ayrıca Contents API-dən oxu, açarı yönləndirmə.
  const yol = `m/${deq}/latest.az.json`;
  try {
    const r = erkənToken ? await f("https://api.github.com/repos/8ulduz/8ulduz/contents/"+yol+"?ref=live", {
      signal, redirect:"error", headers:{authorization:"Bearer "+erkənToken, accept:"application/vnd.github.raw+json","user-agent":"8ulduz-video-v2"}
    }) : await f("https://raw.githubusercontent.com/8ulduz/8ulduz/live/"+yol, { signal });
    const j = r?.ok && await r.json();
    if (Array.isArray(j?.articles) && j.articles.length && !signal.aborted) {
      const esas = j.articles.filter(a => a?.id && a.lang === "az" && a.title && a.sourceUrl);
      const articles = yerli ? altMenbeler(esas,now) : esas;
      if (articles.length && !(sonLent.get(f)?.deq >= deq)) sonLent.set(f, { deq, articles });
      return articles;
    }
  } catch { /* Vaxtında cavab gəlməyəndə əsas lent və son sağlam nüsxə qalır. */ }
  return kes?.deq === deq - 1 ? kes.articles : [];
}
function xAday(x) {
  if (!x?.id || !urlOlur(x.u)) return null;
  return { id: String(x.id), nov: "x", m: x.m || "xeber", sahib: false, title: String(x.c || "").slice(0, 300), text: String(x.src || x.c || "").slice(0, 600),
    url: x.u, link: `https://x.com/${x.a || "i"}/status/${x.id}`, sourceUrl: `https://x.com/${x.a || "i"}/status/${x.id}`,
    publishedAt: x.t || "", hesab: x.a || "", source: x.n || x.a || "X" };
}
const REPORTAJ = "Reportaj_biz", REPORTAJ_ID = "2050157446988005376";
// Əsas xəbərə aid olmayan sabit əlaqə və keçid hissəsini ayır.
// Qalan faktlar, yerlər və saylar tam müqayisəyə daxil olur.
function reportajMetn(s) {
  return String(s||"").normalize("NFC").split(/(?:━{3,}|🔔\s*Son xəbərlər\s*\||Ətraflı məlumat və bütün detallar\s*:\s*(?:🔗\s*)?https?:\/\/reportaj\.biz\/)/iu)[0]
    .replace(/^[\s🔴🔵🟢‼️]+/u,"").trim();
}
function reportajStatus(x) {
  return x?.nov === "x" && x.hesab === REPORTAJ && /^[1-9]\d{5,24}$/.test(x.id) &&
    x.sourceUrl === `https://x.com/${REPORTAJ}/status/${x.id}` && x.link === x.sourceUrl &&
    /^https:\/\/video\.twimg\.com\/[^\s]+\.mp4(?:\?[^\s]*)?$/.test(x.url);
}
function yerliSayt(ad, link) {
  try {
    const policy = require("../video-kanal.cjs").qayda();
    const hosts = policy.azSources[ad], url = new URL(link);
    if (!Array.isArray(hosts) || url.protocol !== "https:" || url.username || url.password || url.port ||
        (url.pathname === "/" && !url.search)) return false;
    const uygun = host => url.hostname === host || url.hostname.endsWith("." + host);
    return hosts.some(uygun) && !policy.blockedHosts.some(uygun);
  } catch { return false; }
}
// Yalnız redaksiyanın icazəli xəbər səhifəsi, onun öz videosu və
// həmin səhifəyə yerləşdirilmiş tanınmış pleyerin açıq video faylı.
// Sosial şəbəkələrə verilən ümumi ünvan icazəsi genişləndirilmir.
function pleyer(url,x) {
  if (!url) return false;
  return /^https:\/\/bax\.tv\/embed\/\d+\.html$/.test(url) ||
    (x.source === "Bizim.Media" && /^https:\/\/player\.bizim\.media\/\?v=\d+$/.test(url));
}
function saytTesdiqli(x) {
  if (x?.nov !== "rss" || x.sahib || !x.url || x.source === "8ULDUZ" ||
      !yerliSayt(x.source,x.sourceUrl)) return false;
  try {
    const u = new URL(x.url), VM = require("../video-menbe.cjs");
    if (x.pleyer && Meqale.newsTubeSayt(x) && Meqale.variant(x.url,x.pleyer)) return true;
    if (u.protocol !== "https:" || u.port || u.username || u.password || u.hash ||
        !/\.(?:mp4|m4v|mov|webm)$/i.test(u.pathname) || VM.YAD.test(x.url) || VM.REKLAM.test(x.url)) return false;
    if (x.pleyer) {
      if (!pleyer(x.pleyer,x)) return false;
      if (x.pleyer.startsWith("https://bax.tv/"))
        // Platforma faylı nömrəli serverlərə köçürür (2026-12: cdn2.bax.tv).
        return /^(?:video|cdn\d{0,2})\.bax\.tv$/.test(u.hostname) && /^\/\d+\/\d+\.mp4$/.test(u.pathname);
      return u.hostname === "cdn.bizim.media" && u.pathname.endsWith("/"+new URL(x.pleyer).searchParams.get("v")+".mp4");
    }
    return yerliSayt(x.source,x.url) || (x.source === "Lent.az" && u.hostname === "cdn.apa.az" && u.pathname.startsWith("/storage/apa.az/video-cdn/"));
  } catch { return false; }
}
async function saytSehife(url, f, signal) {
  const r = await f(url,{redirect:"error", signal, headers:{"user-agent":"Mozilla/5.0 (compatible; 8ulduz-bot; +https://8ulduz.az/)"}});
  if (!r?.ok || r.redirected || signal.aborted || Number(r.headers?.get?.("content-length")) > 3e6) {
    await r?.body?.cancel?.();
    return "";
  }
  if (r.body?.[Symbol.asyncIterator]) {
    const hisseler = [];
    let bayt = 0;
    for await (const hisse of r.body) {
      bayt += hisse.length;
      if (bayt > 3e6 || signal.aborted) return "";
      hisseler.push(hisse);
    }
    return Buffer.concat(hisseler).toString("utf8");
  }
  const html = await r.text();
  return Buffer.byteLength(html) <= 3e6 ? html : "";
}
// APA-nın xəbər pleyerində iframe-in özü MP4 ola bilir. Səhifədəki
// reklamları və başqa xəbərləri skan etmirik. RSS /incident/, JSON-LD
// /hadise/ kimi müxtəlif bölmə adları ilə eyni məqaləni göstərə bilər.
function apaVideo(html,x,now) {
  const esas = html.replace(/<!--[\s\S]*?-->/g,"");
  const articles=[];
  for (const [,raw] of esas.matchAll(/<script\b[^>]*\stype=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      const a=JSON.parse(raw);
      if (a?.["@type"]==="NewsArticle") articles.push(a);
    } catch { /* Digər sxemlər xəbərin mənbəyi deyil. */ }
  }
  if (articles.length!==1) return;
  const [a]=articles;
  const ad=s=>String(s||"").normalize("NFC").toLocaleLowerCase("az").replace(/[^\p{L}\p{N}]+/gu," ").trim();
  const slug=u=>new URL(u).pathname.split("/").pop();
  if (!yerliSayt("APA",a.url) || !/-\d+$/.test(slug(x.sourceUrl)) || slug(a.url)!==slug(x.sourceUrl) ||
      !ad(a.headline) || ad(a.headline)!==ad(x.title) || !/(?:Z|[+-]\d\d:\d\d)$/.test(a.datePublished)) return;
  const at=Date.parse(a.datePublished);
  if (!Q.tezePenceresinde(now-at)) return;
  const body=esas.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,"");
  const tabs=body.split(/<div\b[^>]*\sid=["']video["'][^>]*>/i);
  if (tabs.length!==2) return;
  const block=tabs[1].match(/^\s*<div\s+class=["']video_block(?:\s[^"']*)?["']\s*>([\s\S]*?)<\/div>/i)?.[1];
  const url=block?.match(/^\s*<iframe\s+src=["'](https:\/\/cdn\.apa\.az\/storage\/apa\.az\/video-cdn\/[\da-f]{32}\.mp4)["'][^>]*>\s*<\/iframe>\s*$/i)?.[1];
  if (url && saytTesdiqli({...x,url}))
    return {url,publishedAt:new Date(Math.min(at,Date.parse(x.publishedAt))).toISOString()};
}
async function saytFayli(x,f,signal,now,kanallar,isare,tgIz) {
  const VM = require("../video-menbe.cjs");
  const sehife = u=>saytSehife(u,f,signal);
  const tam = await sehife(x.sourceUrl);
  let info;
  if (tgIz) {
    info=Meqale.meqale(tam,x,now);
    if (!info) return;
    x={...x,...info};
  }
  if (Meqale.newsTubeSayt(x) && tam.includes("newstube.az/embed/"))
    return Meqale.newsTube(tam,x,now,sehife);
  if (x.source==="Baku TV" || (x.source==="Baku.ws" && tam.includes("player-area-")))
    return require("./baku-tv.cjs").oxu(tam,x,{now,sehife});
  const esas=VM.meqale(tam);
  // VM.meqale növbəti xəbərin <h1>-ində kəsir. Publika.az-da bu, </article>-dən
  // əvvəldir: məqalə kəsilən yerə qədər götürülür, köhnə xəbər ona düşmür.
  const govde=esas.match(/<article\b[^>]*>([\s\S]*?)<\/article>/i)?.[1] ??
    (esas.length<tam.length ? esas.match(/<article\b[^>]*>([\s\S]*)$/i)?.[1] : undefined);
  // Başlıqda VİDEO yoxdursa səhifənin menyusu, başqa xəbər və
  // alt hissəsi heç vaxt mənbə sayılmır.
  if (!isare && !govde) return;
  const html = x.source==="Oxu.az" || !isare || tgIz ? govde || "" : esas;
  if (x.source==="APA" && html.includes("cdn.apa.az/storage/apa.az/video-cdn/")) {
    const video=apaVideo(html,x,now);
    if (video) return video;
  }
  if (x.source==="Oxu.az" && html.includes("https://baku.tv/embed/"))
    return require("./baku-tv.cjs").oxu(html,x,{now,sehife});
  if (html.includes("data-telegram-post") && kanallar.length) {
    const widget=await require("./tg-meqale.cjs").oxu(html,x,{f,signal,kanallar,now});
    if (widget) {
      const a=tgAday(widget.post,widget.m);
      if (a) return {...a,az:true, publishedAt:new Date(Math.min(widget.post.at,Date.parse(x.publishedAt))).toISOString()};
    }
  }
  // Səhifənin bəzəyi, reklamı, şəkli, pleyerdəki növbəti klip alınmır.
  const yoxla = (s, base) => {
    const video = s.match(/<video\b[^>]*>[\s\S]*?<\/video>/i)?.[0] || "";
    for (const tag of video.match(/<(?:video|source)\b[^>]*>/gi) || []) {
      const src = tag.match(/\ssrc\s*=\s*["']([^"']+)["']/i)?.[1];
      if (!src) continue;
      const url = new URL(src.replace(/&amp;/gi,"&"),base).href;
      const fayl = {url,pleyer:base === x.sourceUrl ? "" : base};
      if (saytTesdiqli({...x,...fayl})) return {...info,...fayl};
    }
  };
  const video = yoxla(html,x.sourceUrl);
  if (video) return video;
  const base = VM.linkler(html,x.sourceUrl).cercive.find(u => pleyer(u,x));
  if (base && !signal.aborted) return yoxla(await saytSehife(base,f,signal),base);
}
// Qafqazinfo «video» işarəsini bəzən yalnız ünvanda saxlayır (…-qaldi-video-533184).
const videoUnvan = u => /[-_/]video(?:[-_/]|$)/i.test(String(u||"").split(/[?#]/,1)[0].replace(/^https:\/\/[^/]+/,""));
// Eyni xəbər bir neçə redaksiyadan gəlir. Əsas kartın videosu olmaya
// bilər. Hər alt məqalənin yalnız öz ünvanı, vaxtı və başlığı etibarlıdır.
// Dərc icazəsi və media ünvanı lentdən köçürülmür.
function altMenbeler(rows,now) {
  const elave=new Map(), esas=new Set(rows.map(a=>a?.sourceUrl));
  for(const a of rows) {
    if (a?.lang!=="az" || a.category==="dunya" || !Array.isArray(a.alts)) continue;
    for(const alt of a.alts) {
      const {source,sourceUrl,title,publishedAt}=alt || {};
      if (typeof sourceUrl!=="string" || sourceUrl.length>2048 || esas.has(sourceUrl) ||
          typeof source!=="string" || source==="8ULDUZ" || typeof title!=="string" || !title.trim() ||
          (alt.lang??a.lang)!=="az" || alt.category==="dunya" || typeof publishedAt!=="string" ||
          !/(?:Z|[+-]\d\d:?\d\d)$/.test(publishedAt)) continue;
      const t=Date.parse(publishedAt);
      if (!(t<=now) || !yerliSayt(source,sourceUrl) ||
          (elave.has(sourceUrl) && Date.parse(elave.get(sourceUrl).publishedAt)<=t)) continue;
      const u=new URL(sourceUrl);
      if (u.hash || u.search || /\/(?:ru|en|dunyaa?|world|xarici)\/|\.(?:mp4|m4v|mov|webm|jpe?g|png|pdf|js|xml)$/i.test(u.pathname)) continue;
      elave.set(sourceUrl,{source,sourceUrl,title,publishedAt,lang:"az",category:"xeber",altMenbe:true});
    }
  }
  const out=rows.slice();
  for(const a of elave.values()) {
    if (!Q.tezePenceresinde(now-Date.parse(a.publishedAt))) continue;
    // Eyni URL sabah əsas karta keçsə də updater.py ilə eyni ID qalır.
    a.id=require("node:crypto").createHash("sha1").update(a.sourceUrl).digest("hex").slice(0,16);
    out.push(a);
  }
  return out;
}
const saytKes = new WeakMap();
async function saytVideolari(rss, { now, f, signal, havaYoxla, elave, say, kanallar, yerliAxin, tam, qabaq }) {
  if (!saytKes.has(f)) saytKes.set(f,new Map());
  const kes = saytKes.get(f), VK = require("../video-kanal.cjs"), VM = require("../video-menbe.cjs");
  for (const [u, k] of kes) if (now-k.ilk>3600e3) kes.delete(u);
  const siyahi = new Map();
  for (const a of rss) {
    const at = Date.parse(a?.publishedAt);
    if (!a?.id || a.lang !== "az" || a.category === "dunya" || a.source === "8ULDUZ" ||
        !a.title || !Q.tezePenceresinde(now-at)) continue;
    const x = {id:"rss-"+a.id,nov:"rss",m:"xeber",sahib:false,source:a.source,category:a.category,
      title:a.title,text:[a.title,a.summary].filter(Boolean).join("\n\n").slice(0,900),
      sourceUrl:a.sourceUrl,link:a.sourceUrl,publishedAt:a.publishedAt};
    // Proqnozu yalnız 8ulduz özü hazırlayır. Başqa saytın proqnozu
    // təsdiqə də göndərilmir, məqalə və pleyer sorğusu açılmır.
    const isare=!!a.video || /v[iİ]deo|görüntü/iu.test(x.title) || videoUnvan(x.sourceUrl);
    if (!isare && (!yerliAxin || Q.azHadise(x)!==true)) continue;
    if (havaYoxla(x) || Q.proqnoz(a)) continue;
    if (Q.azHadise(x) === false || !yerliSayt(x.source,x.sourceUrl) || VM.yayim(a)) continue;
    lentQaydasi ||= require("../topics.cjs").loadApp(path.resolve(__dirname,"../../..")).policyViolation;
    if (lentQaydasi(a) || VK.muxalifet(a.source) || VK.muxalifetMetn(x.text)) continue;
    const k = kes.get(x.sourceUrl) || {ilk:at,sonra:0};
    k.ilk = Math.min(k.ilk,Q.ilkVaxt(x,now,at,rss));
    kes.set(x.sourceUrl,k);
    if (!Q.tezePenceresinde(now-k.ilk)) continue;
    x.publishedAt = new Date(k.ilk).toISOString();
    if (isare || !siyahi.has(x.sourceUrl)) siyahi.set(x.sourceUrl,{x,k,isare,alt:a.altMenbe,tgIz:a.tgIz===true || a.igIz===true,bax:a.bax});
  }
  // Ayrı oxunuşda əvvəl hər redaksiyanın ən yeni video xəbərinə
  // yer ayır. Eyni səhifənin ikinci sorğusu ilk sorğunu gözləyir.
  let yer = qabaq ? qabaq.qalan : tam ? 12 : 3;
  const list = [...siyahi.values()].sort((a,b)=>Number(b.isare)-Number(a.isare) ||
    Number(!!a.k.sonra)-Number(!!b.k.sonra) || b.k.ilk-a.k.ilk);
  if (tam) {
    const sira=new Map();
    for(const row of list) {
      const {x,k,isare}=row;
      if (isare && k.isare===false) k.sonra=0;
      if (k.fayl || now<k.sonra) continue;
      row.sira=sira.get(x.source)||0;
      sira.set(x.source,row.sira+1);
    }
    const Y=require("./yerli-xeber.cjs");
    for (const row of list) {
      const yer=Y.mekan(row.x);
      row.yerli=yer===true;
      row.son=yer===false || Y.kohneMovzu(row.x);
    }
    list.sort((a,b)=>Number(a.son)-Number(b.son) ||
      Number(b.yerli && b.isare)-Number(a.yerli && a.isare) ||
      Number(b.isare)-Number(a.isare) || (a.sira||0)-(b.sira||0));
  }
  await Promise.allSettled(list.map(async ({x,k,isare,tgIz,bax,alt}) => {
    // Portalın lentində fayl artıq var, səhifə sorğusu lazım deyil.
    if (bax && !k.fayl && saytTesdiqli({...x,...bax})) k.fayl={url:bax.url,pleyer:bax.pleyer};
    if (isare && k.isare===false) k.sonra=0;
    const sor=!k.fayl && !k.gedir && now >= k.sonra && yer > 0 && !signal.aborted;
    if (qabaq && !sor) return;
    if (sor) {
      yer--;
      if (qabaq) qabaq.qalan--;
      say.saytSorgu = (say.saytSorgu || 0)+1;
      if (alt) say.altSorgu=(say.altSorgu||0)+1;
      k.gedir=true;
      k.sonra = now+30000;
      k.isare=isare;
      try {
        // Arxa planda məqalə və onun pleyeri iki ayrı şəbəkə cavabıdır.
        // Seçim dövrəsinin vaxtını uzatmadan ikisinə də imkan ver.
        const stop=AbortSignal.any([signal,AbortSignal.timeout(qabaq ? 10000 : 3500)]);
        const fayl=await saytFayli(x,f,stop,now,kanallar,isare,tgIz);
        if (!stop.aborted) k.fayl=fayl;
      } finally { k.gedir=false; }
      if (!k.fayl && !isare) k.sonra = now+60000;
    }
    if (!signal.aborted && k.fayl) {
      const a={...x,...k.fayl};
      if (!urlOlur(a.url,a) || havaYoxla(a) || Q.proqnoz(a) || Q.azHadise(a)===false ||
          VK.muxalifetMetn(a.text) || lentQaydasi({...a,lang:"az",summary:a.text})) return;
      k.ilk=Math.min(k.ilk,Q.ilkVaxt(a,now,k.ilk,rss));
      if (Q.tezePenceresinde(now-k.ilk)) {
        if (alt) say.altVideo=(say.altVideo||0)+1;
        elave({...a,publishedAt:new Date(k.ilk).toISOString()});
      }
    }
  }));
}
function reportajTesdiqli(x) {
  return reportajStatus(x) && x._reportajTesdiq === true && yerliSayt(x._reportajMenbe, x.sayt);
}
const xeberSetri = s => String(s || "").normalize("NFC").toLocaleLowerCase("az")
  .replace(/https?:\/\/\S+/gu," ").replace(/[^\p{L}\p{N}]+/gu," ").trim()
  .replace(/^(?:təcili|son dəqiqə|video) +/u,"").replace(/(?: +(?:video|foto|yenilənib))+$/u,"");
let lentQaydasi;
// Reportaj təkbaşına yerli mənbə deyil. Etibarlı lentdə eyni, fərqləndirici
// başlıq və uyğun vaxt olmalıdır. Videonun ilkin dərc vaxtı irəli çəkilmir.
function reportajAday(x, rss, now) {
  const t = Date.parse(x.publishedAt);
  if (!reportajStatus(x) || !Q.tezePenceresinde(now - t)) return null;
  const metn = reportajMetn(x.text), soz = xeberSetri(metn);
  if (soz.length < 22 || new Set(soz.split(" ")).size < 4) return null;
  const uygun = rss.filter(a => a?.lang === "az" && a.category !== "dunya" &&
    xeberSetri(a.title) === soz && yerliSayt(a.source, a.sourceUrl));
  if (!uygun.length) return null;
  try {
    const VK = require("../video-kanal.cjs");
    lentQaydasi ||= require("../topics.cjs").loadApp(path.resolve(__dirname,"../../..")).policyViolation;
    if (VK.muxalifetMetn(x.text)) return null;
    let ilk = t, menbe;
    for (const a of uygun) {
      const at = Date.parse(a.publishedAt);
      if (!(at > 0 && at <= now) || lentQaydasi(a) || VK.muxalifet(a.source) ||
          VK.muxalifetMetn(`${a.title} ${a.summary || ""}`)) continue;
      if (!menbe || at < ilk) menbe = a;
      ilk = Math.min(ilk, at);
    }
    if (!menbe || !Q.tezePenceresinde(now - ilk)) return null;
    return { ...x, title:menbe.title, text:metn, sayt:menbe.sourceUrl, publishedAt:new Date(ilk).toISOString(),
      _reportajTesdiq:true, _reportajMenbe:menbe.source };
  } catch { return null; }
}
function sahibAday(it, now = Date.now()) {
  if (!it?.id) return null;
  const id = String(it.id), url = String(it.v2u || it.u || it.url || "");
  const tgfile = it.tur === "tgfile" && /^tgfile-[a-f0-9]{32}$/.test(id) && !!it.tgenc;
  const kanal = it.tur === "kanal" && /^(tg|ig)-/.test(id) && !!it.link;
  const aciq = it.tur==="aciq" && require("../sahib-bot.cjs").aciqLink(it.link)?.id===id;
  if (!tgfile && !kanal && !aciq && !urlOlur(url)) return null;
  const link = tgfile ? "" : it.link || `https://x.com/${it.a || "i"}/status/${id}`;
  return { id, nov: "sahib", m: it.m || "xeber", sahib: true, sahibBot: 1,
    title: String(it.c || it.title || "").slice(0, 300), text: String(it.src || it.c || "").slice(0, 600),
    url: tgfile || kanal || aciq ? "" : url, link, sourceUrl: link, publishedAt: it.t || "", gelib: it.gelib || "",
    hesab: it.a || "", source: tgfile ? "Telegram" : it.n || "sahib",
    tecili: Boolean(it.tecili || (it.oncelik <= now && now - it.oncelik < 3600000)),
    tekrar: it.tekrar || "", ...(tgfile ? { tur:"tgfile", tgenc:it.tgenc } : kanal ? { tur:"kanal" } : aciq ? {tur:"aciq"} : {}) };
}
function siradakilar(j) {
  if (!Array.isArray(j?.items)) return null;
  const tekrar = new Map();
  for (const x of Array.isArray(j.tekrar) ? j.tekrar : []) {
    if (Date.parse(x.tekrar) > (Date.parse(tekrar.get(x.id)) || 0)) tekrar.set(x.id, x.tekrar);
  }
  return j.items.map(x => tekrar.has(x.id) ? { ...x, tekrar:tekrar.get(x.id) } : x);
}
function sahibGit() {
  if (process.env.GITHUB_ACTIONS !== "true" && process.env.VIDEO_V2_SAHIB_GIT !== "1") return null;
  const { execFileSync } = require("child_process");
  try {
    const raw = execFileSync("git", ["show", "refs/remotes/origin/sahib-novbe:video-sahib.json"], { encoding: "utf8", timeout: 4000 });
    const items = siradakilar(JSON.parse(raw));
    return Array.isArray(items) ? items : null;
  } catch { return null; }
}
async function sahibBudaq(env, f, signal) {
  if (env.VIDEO_V2_SAHIB_BUDAQ === "0") return null;
  const gitden = sahibGit();
  if (Array.isArray(gitden)) return gitden;
  if (typeof f !== "function") return null;
  const repo = env.GITHUB_REPOSITORY || "8ulduz/8ulduz";
  const headers = { accept: "application/vnd.github+json", "user-agent": "8ulduz-video-v2", ...((env.GH_TOKEN || env.GITHUB_TOKEN) ? { authorization: `Bearer ${env.GH_TOKEN || env.GITHUB_TOKEN}` } : {}) };
  const vaxt = AbortSignal.timeout(8000);
  const oz = signal ? AbortSignal.any([signal, vaxt]) : vaxt;
  let r = null;
  for (const yol of ["video-sahib.json", ".github/video-sahib.json"]) {
    r = await f(`https://api.github.com/repos/${repo}/contents/${yol}?ref=sahib-novbe`, { headers, signal: oz }).catch(() => null);
    if (r?.ok || oz.aborted) break;
  }
  if (!r?.ok) return null;
  const j = await r.json().catch(() => null);
  try { return siradakilar(JSON.parse(Buffer.from(String(j?.content || ""), "base64").toString("utf8"))); } catch { return null; }
}
// Açıq fayl yoxdursa və Telegram açarları qoyulubsa, faylı bot özü götürür.
function tgAday(p, m, env) {
  if (p?.fwd && m.basliq) return null;
  const api = !p?.video && TgApi.hazir(env) && TgApi.uygun(p);
  if (!api && (!p?.video || !urlOlur(p.video))) return null;
  return { id: `tg-${p.post}`, nov: "tg", m: "xeber", sahib: false, title: Q.menbeSetri(p.text).basliq.slice(0, 300), text: String(p.text || "").slice(0, 600),
    url: api ? p.link : p.video, ...(api ? {_tgApi:true,_tgApiAt:p.at} : {}), link: p.link, sourceUrl: p.link, publishedAt: p.at ? new Date(p.at).toISOString() : "", hesab: m.kanal, kanal: m.kanal,
    source: m.ad || m.kanal, sayt: m.sayt || "", ...(p.oxundu ? {_tgOxundu:p.oxundu} : {}) };
}
function igAday(x, m, nov) {
  const url = String(x?.media_url || "");
  if (!urlOlur(url) || x?.media_type === "IMAGE") return null;
  return { id: `ig-${x.id}`, nov, m: nov === "hesab" ? "hesab" : "xeber", sahib: false, title: Q.menbeSetri(x.caption).basliq.slice(0, 300),
    text: String(x.caption || "").slice(0, 600), url, link: x.permalink || `https://www.instagram.com/${m.hesab}/`,
    sourceUrl: x.permalink || "", publishedAt: x.timestamp || "", hesab: m.hesab, source: m.ad || m.hesab, sayt: m.sayt || "" };
}
// Instagram: rəsmi Business Discovery. Hesab nömrəsi IG_USER_ID, yoxsa /me/accounts → instagram_business_account,
// yoxsa səhifənin nömrəsi. Axtarış və dərc eyni Meta həddini bölüşür.
// İlk siyahıdan sonra 36 saniyədə bir hesab yenilənir (saatda 100 sorğu).
// Fayl verməyən və xətalı hesablar hər 12 saniyədə yenidən soruşulmur.
const IG_ARA = 36e3, IG_SUS = 20 * 60e3, IG_SAHE = "id,media_type,media_product_type,media_url,permalink,caption,timestamp";
const igKec = new Map();
let igNomreYaddas = "", igSusUntil = 0, igNomreSonra = 0, igNovbeti = 0, igIreli = 0;
const igLimit = (status, j) => {
  const c = Number(j?.error?.code);
  if (status === 429 || [4, 17, 32, 613].includes(c)) return true;
  return /request limit|rate limit|too many/i.test(String(j?.error?.message || ""));
};
function igSifirla() { igKec.clear(); igNomreYaddas = ""; igSusUntil = igNomreSonra = igNovbeti = igIreli = 0; }
// Eyni paylaşımın yeni CDN ünvanını götür, amma ilk dərc vaxtını irəli çəkmə.
function igYenile(media, evvel) {
  const ilk = new Map((evvel || []).filter(x=>x?.id).map(x=>[x.id,x.timestamp]));
  return media.map(x=>{
    const vaxt = ilk.get(x?.id);
    return Date.parse(vaxt) < Date.parse(x?.timestamp) ? {...x,timestamp:vaxt} : x;
  });
}
// Sorğu sayını artırmadan, təzə yerli videolar verən hesaba və həmin
// mənbənin yeni yerli xəbərinə üstünlük ver. Üçüncü yer ümumi sıranındır.
// Mənbə siqnalı yalnız sorğu sırasını dəyişir, videoya yerli status vermir.
function igNovbe(kanallar, now, rss, havaYoxla) {
  if (now < igNovbeti || now < igSusUntil) return;
  const list = kanallar.filter(m=>m.aktiv !== false && igKec.get(m.hesab)?.sonra <= now)
    .sort((a,b)=>igKec.get(a.hesab).sonra - igKec.get(b.hesab).sonra);
  if (!list.length) return;
  if (igIreli < 2) {
    const yeni = new Set();
    for (const a of rss) {
      const yas = now - Date.parse(a?.publishedAt);
      if (a?.source && a.lang === "az" && a.category !== "dunya" && yas >= 0 && Q.montajQal(yas)>0 &&
          Q.azHadise(a) === true && !havaYoxla({...a,nov:"rss",m:"xeber",text:a.summary}) && yerliSayt(a.source,a.sourceUrl)) yeni.add(a.source);
    }
    const aktiv = list.find(m=>yeni.has(m.ad) || igKec.get(m.hesab).media?.some(x=>{
      const yas = now - Date.parse(x?.timestamp);
      if (!Q.tezePenceresinde(yas)) return false;
      const a = igAday(x,m,"ig");
      return a && Q.azHadise({title:x.caption}) === true && !havaYoxla(a);
    }));
    if (aktiv && aktiv !== list[0]) {
      igIreli++;
      return aktiv;
    }
  }
  igIreli = 0;
  return list[0];
}
// Yalnız Business Discovery vasitəsilə alınmış eyni hesabın və eyni
// paylaşımın faylı. Profil səhifəsindən alınan ehtiyatda bu kod yoxdur.
function igKecPost(m, id, kod, now = Date.now()) {
  const kes = igKec.get(m.hesab);
  if (!id || !kes?.alindi || now - kes.alindi >= IG_SUS) return null;
  const VK = require("../video-kanal.cjs");
  const media = kes.media?.find(v => "ig-"+v.id === id && VK.elIle(v.permalink)?.kod === kod);
  return media ? igAday(media,m,"ig") : null;
}
async function igJson(url, f, signal, now) {
  const r = await f(url, { signal }).catch(() => null);
  const j = r?.json ? await r.json().catch(() => null) : null;
  const VK = require("../video-kanal.cjs");
  if (VK.yukOf(r?.headers?.get?.("x-app-usage")) >= VK.YUK_HEDD || igLimit(r?.status, j))
    igSusUntil = now + IG_SUS;
  return { r, j, status: r?.status || 0 };
}
async function igNomre(env, f, signal, now = Date.now()) {
  const hazir = String(env.IG_USER_ID || "");
  if (/^\d{5,25}$/.test(hazir)) return { id: hazir };
  if (/^\d{5,25}$/.test(igNomreYaddas)) return { id: igNomreYaddas };
  if (now < igSusUntil) return { sus: true };
  if (!env.FB_PAGE_TOKEN || signal?.aborted || now < igNomreSonra) return { id: "" };
  igNomreSonra = now + 5 * 60e3;
  const ver = env.FB_GRAPH_VERSION || "v27.0";
  const q = fields => new URLSearchParams({ fields, access_token: env.FB_PAGE_TOKEN });
  const me = await igJson(`https://graph.facebook.com/${ver}/me/accounts?${q("id,instagram_business_account")}`, f, signal, now);
  if (now < igSusUntil) return { sus: true };
  const tap = (me.j?.data || []).map(p => String(p?.instagram_business_account?.id || "")).find(id => /^\d{5,25}$/.test(id));
  if (tap) { igNomreYaddas = tap; return { id: tap, menbe: "me" }; }
  if (env.FB_PAGE_ID) {
    const pg = await igJson(`https://graph.facebook.com/${ver}/${encodeURIComponent(env.FB_PAGE_ID)}?${q("instagram_business_account")}`, f, signal, now);
    if (now < igSusUntil) return { sus: true };
    const id = String(pg.j?.instagram_business_account?.id || "");
    if (/^\d{5,25}$/.test(id)) { igNomreYaddas = id; return { id, menbe: "sehife" }; }
  }
  return { id: "", tapilmadi:true };
}
function igHtml(html, hesab) {
  const raw = String(html || "").slice(0, 400000);
  const ts = raw.match(/"taken_at_timestamp":(\d{9,12})/);
  const timestamp = ts ? new Date(Number(ts[1]) * 1000).toISOString() : "";
  if (!timestamp) return [];
  const out = [];
  for (const m of raw.matchAll(/https?:\\?\/\\?\/[^"'\\\s]+(?:cdninstagram\.com|fbcdn\.net)[^"'\\\s]+?\.mp4/gi)) {
    const url = m[0].replace(/\\\//g, "/").replace(/\\u0026/g, "&").replace(/&amp;/g, "&");
    if (!urlOlur(url)) continue;
    out.push({ id: `sc-${hesab}-${out.length}`, media_type: "VIDEO", media_product_type: "REELS", media_url: url, permalink: `https://www.instagram.com/${hesab}/`, caption: "", timestamp });
    if (out.length >= 2) break;
  }
  return out;
}
async function igScrape(hesab, f, signal) {
  const r = await f(`https://www.instagram.com/${encodeURIComponent(hesab)}/`, { headers: { "user-agent": "Mozilla/5.0 (compatible; 8ulduz-bot; +https://8ulduz.az/)", accept: "text/html" }, signal }).catch(() => null);
  if (!r?.ok || typeof r.text !== "function") return [];
  return igHtml(await r.text().catch(() => ""), hesab);
}
function gozle(signal) {
  return new Promise(res => {
    if (!signal || signal.aborted) return res();
    signal.addEventListener("abort", () => res(), { once: true });
  });
}
function sozAcar(s) {
  return String(s || "").toLocaleLowerCase("az").replace(/[^\p{L}\p{N}\s]/gu, " ").split(/\s+/).filter(w => w.length > 2).slice(0, 14);
}
// Yalnız bir seçim ərzində saxla. Redaktə olunan başlıqlar növbəti
// seçimdə yenidən hesablanır. Hər cüt üçün eyni mətni təkrar parçalama.
function muqayiseHazirla() {
  const kes = new Map();
  function acar(title) {
    if (!kes.has(title)) {
      const soz = sozAcar(title);
      kes.set(title, {soz, ad: soz.length >= 3 && Q.yalnizAd(title)});
    }
    return kes.get(title);
  }
  return (a,b) => {
    const A = acar(a?.title), B = acar(b?.title);
    return A.soz.length >= 3 && B.soz.length >= 3 && A.ad === B.ad &&
      Q.ortaqSozler(A.soz,B.soz) && !Q.ferqliHadise(a.title,b.title);
  };
}
function eyniHadise(a,b) {
  return muqayiseHazirla()(a,b);
}
// Eyni xəbərin ən erkən mənbəsi qalır. Yeni məlumat ayrıca yoxlamaya keçir.
function tekrarSil(list, eyni = muqayiseHazirla()) {
  const qal = [];
  for (const a of [...(list || [])].sort((p, q) => Date.parse(p.publishedAt || 0) - Date.parse(q.publishedAt || 0))) {
    if (qal.some(b => eyni(a, b) && !Q.yeniInkisaf(a.title, b.title))) continue;
    qal.push(a);
  }
  return qal;
}
// 10 dəqiqəlik video varsa o, yoxsa ən təzə. Sıra ən təzədən.
function secSira(list, now = Date.now(), deq = 4, qaliq = []) {
  const eyni = muqayiseHazirla();
  const hamisi = qaliq.length ? ehtiyatMenbe(list,now,qaliq,eyni) : list;
  const by = (a, b) => Date.parse(b.publishedAt || 0) - Date.parse(a.publishedAt || 0);
  const uygun = a => {
    const t = Date.parse(a.publishedAt || "");
    return t > 0 && now - t <= Q.TEZE_MAX_SAN * 1000;
  };
  const fayllar = (hamisi || []).filter(uygun).sort(by);
  const unik = tekrarSil(hamisi,eyni).map(a => {
    if (uygun(a)) return a;
    // Köhnə nüsxə 10 dəqiqədən çıxıbsa, eyni hadisənin təzə faylı qalır.
    return fayllar.find(b => eyni(a,b) && !Q.yeniInkisaf(a.title,b.title)) || a;
  });
  const qap = deq * 60e3, teze = [], qalan = [];
  for (const a of unik) {
    const t = Date.parse(a.publishedAt || "");
    if (t > 0 && now >= t - 60e3 && now - t <= qap) teze.push(a);
    else qalan.push(a);
  }
  return [...teze.sort(by), ...qalan.sort(by)];
}

// Faylı alınmayan və ya təmirdən sonra da nişan qalan orijinalı dəyiş. Bir hadisəyə
// bir ehtiyat verilir. İlk kanal artıq lentdə olmasa da saat sıfırlanmır.
function ehtiyatMenbe(list,now,qaliq,eyni) {
  const secim = [], qruplar = new Map();
  for (const x of list) {
    const ilk = qaliq.find(a => a.id === x.id || (eyni(x,a) && !Q.yeniInkisaf(x.title,a.title)));
    if (!ilk) { secim.push(x); continue; }
    if (ilk.bagli) continue;
    if (!qruplar.has(ilk)) qruplar.set(ilk,{vaxt:ilk.vaxt,at:Infinity});
    const q = qruplar.get(ilk);
    const at = Date.parse(x.publishedAt);
    if (!Number.isFinite(at) || at>now) continue;
    q.vaxt = Math.min(q.vaxt,at);
    if (x.id === ilk.id || !x.source || x.source === ilk.source || at >= q.at ||
        !["tg","ig","fb","rss"].includes(x.nov) || !Q.azSayilir(x) || !urlOlur(x.url,x)) continue;
    q.x=x; q.at=at;
  }
  for (const [ilk,q] of qruplar) {
    if (q.x && Q.tezePenceresinde(now-q.vaxt)) secim.push({...q.x, _ehtiyat:ilk.id,
      _evvelkiHash:ilk.hash, publishedAt:new Date(q.vaxt).toISOString()});
  }
  return secim;
}

// Dövrə 12 saniyə çəkir, eyni profili hər dəfə yenidən soruşmuruq.
// Daimi izləyicidə hər hesab 30 saniyədə bir, tək icrada qısa keş işləyir.
// Cavabın özü saxlanır, lentlə tutuşdurma hər dövrədə yenidən aparılır.
const xKes = new WeakMap();
function xSorular(hesablar, {env, now, f, qisa, say, elave, dovrSay=0}) {
  const XI = require("../video-x-isti.cjs"), o = XI.options(env);
  if (!o.on || !hesablar.length) return [];
  if (!xKes.has(f)) xKes.set(f, {hesab:new Map(), vaxt:[], sus:0});
  const k = xKes.get(f);
  k.vaxt = k.vaxt.filter(t => now - t < 3600000);
  const tutum=dovrSay ? dovrSay*120 : 300;
  const max = Math.max(0, Math.min(tutum, env.X_ISTI_SAAT ? Math.floor(o.saat) : tutum));
  const isler = [], sor = [];
  for (const h of hesablar) {
    const ad = h.a.toLowerCase();
    if (!k.hesab.has(ad)) k.hesab.set(ad,{novbeti:0, cehd:0, posts:[]});
    const kes = k.hesab.get(ad);
    for (const p of kes.posts) elave(p);
    if (now >= kes.novbeti && !kes.gedir) sor.push({h,kes});
  }
  if (now < k.sus) return [];
  sor.sort((a,b)=>Number(b.h.a===REPORTAJ)-Number(a.h.a===REPORTAJ) || a.kes.novbeti-b.kes.novbeti);
  for (const {h,kes} of sor.slice(0,Math.min(o.addim,Math.max(0,max-k.vaxt.length)))) {
    if (kes.gedir) continue;
    kes.gedir = true;
    k.vaxt.push(now);
    say.xSorgu = (say.xSorgu || 0) + 1;
    // Ayrı taymerdə hər hesaba bir dəfə növbə gəlir. Serverin
    // verdiyi daha uzun fasilə həmişə üstün qalır.
    const ara = dovrSay ? 0 : h.a === REPORTAJ ? 30000 : Math.max(300,o.araS)*1000;
    kes.novbeti = now + ara;
    isler.push((async()=>{
      const signal = qisa();
      try {
        const oxu = ad => f(XI.FX(ad), {headers:{"user-agent":"Mozilla/5.0 (compatible; 8ulduz-bot; +https://8ulduz.az/)",accept:"application/json"},redirect:"error",signal});
        const reportaj = h.a===REPORTAJ, ad=h.a.toLowerCase();
        let r = await oxu(kes.ad || h.a);
        // Eyni profil bəzən boş 404 və ya 500 verir. İlk 500-də bir dəfə
        // saytın da işlətdiyi ikinci yazılışı sına. Fasilə və saat həddi ortaqdır.
        const alternativ=r?.status===404 || (r?.status===500 && kes.cehd===0);
        if (reportaj && alternativ && !r.headers?.get?.("retry-after") &&
            !signal.aborted && k.vaxt.length<max && now>=k.sus) {
          const diger = kes.ad===ad ? REPORTAJ : ad;
          k.vaxt.push(now);
          say.xSorgu++;
          const ikinci=await oxu(diger);
          // İkinci 404 ilk server xətasından sonrakı fasiləni ləğv etmir.
          if (r.status!==500 || ikinci?.status!==404) r=ikinci;
          if (r?.ok) kes.ad=diger;
        }
        kes.hal=/^[1-5]\d\d$/.test(r?.status)?String(r.status):"xəta";
        if (r?.status===429 || r?.status>=500) {
          const s = r.headers?.get?.("retry-after");
          const retry = Number(s)>0 ? Number(s)*1000 : Math.max(0,(Date.parse(s)||0)-now);
          const sus = Math.max(retry, Math.min(3600000,120000*2**Math.min(5,kes.cehd++)));
          kes.novbeti = now + Math.max(ara,sus);
          if (r.status===429) k.sus = Math.max(k.sus,now+sus);
          return;
        }
        if (!r?.ok || !r.json || signal.aborted) return;
        const j = await r.json();
        if (!Array.isArray(j?.results) || signal.aborted) {kes.hal="format";return;}
        kes.cehd = 0;
        kes.posts = [];
        for (const p of j.results) {
          if (reportaj && (p?.author?.id!=null || env.VIDEO_YERLI_AXIN==="1") && String(p?.author?.id)!==REPORTAJ_ID) continue;
          const x = XI.setir(h,p,now,env);
          if (!x) continue;
          if (reportaj && p.url && !["https://x.com/","https://twitter.com/"].some(b=>p.url.toLowerCase()===b+ad+"/status/"+x.id)) continue;
          kes.posts.push(x);
          elave(x);
        }
      } catch { kes.hal="xəta"; }
      finally { kes.gedir = false; }
    })());
  }
  return isler;
}
async function tgOxu(m, f, signal, log, adFerqli) {
  const r = await f(`https://t.me/s/${m.kanal}`, { headers: { "user-agent": "Mozilla/5.0 (compatible; 8ulduz-bot; +https://8ulduz.az/)", referer: "https://t.me/" }, signal });
  if (!r?.ok || signal.aborted || typeof r.text !== "function") return null;
  if (m.aktiv === false) return [];
  const html = await r.text();
  if (signal.aborted) return null;
  // Ən yeni postlar səhifənin sonundadır. Yarımçıq və ya giriş
  // səhifəsini uğurlu oxunuş kimi sayma.
  if (Buffer.byteLength(html) > 3e6) return null;
  const info = require("../video-kanal.cjs").tgKanal(html);
  const ad = m.kanal.toLowerCase();
  if ((m.basliq && (!info.kanal || info.ad!==m.basliq)) || (info.kanal && info.kanal.toLowerCase() !== ad)) {
    if (m.basliq && info.kanal && info.ad && info.postlar.length) adFerqli?.();
    log(`v2 skip: tg-${m.kanal} — kanal saytın adı deyil`);
    return [];
  }
  const posts = info.postlar.filter(p => p.kanal.toLowerCase() === ad && p.at && (!m.basliq || !p.fwd));
  return posts;
}
// Yalnız açıq kanalın xam postlarını saxla. Əmr, seçim, hadisə və
// dərc vaxtı hər dövrədə yenidən yoxlanır. Montajın növbəsini gözləmirik.
function tgIzle({ yerli, env = {}, f = globalThis.fetch, log = () => {}, indi = Date.now, oyat = () => {} } = {}) {
  const reportaj = yerli && env.X_ISTI!=="0" && env.X_VIDEO!=="0";
  const tam=!!yerli && env.VIDEO_MENBE_30==="1";
  const instagram=tam ? require("./ig-axin.cjs").izle({env,f,log,indi,oyat,igKec,igNomre,igAday,igYenile,
    yerliSayt,igSus:()=>igSusUntil,sus:t=>{igSusUntil=Math.max(igSusUntil,t);}}) : null;
  // Başlığı dəyişmiş ictimai hesab avtomatik etibarlı sayılmır.
  // Yalnız həmin kanalın sorğularını seyrəlt. Şəbəkə xətasına tətbiq etmə.
  const uyusmayan=new Map();
  let profiller=[];
  const xTaymer=new Set();
  const dayandir = new AbortController();
  async function xIzle(h={a:REPORTAJ,n:"Reportaj.biz",m:"xeber"}) {
    const now=indi(), kod=h.a.toLowerCase();
    const evvel=new Set(xKes.get(f)?.hesab.get(kod)?.posts.map(p=>p.id));
    const isler=xSorular([h],{env,now,f,say:{},elave:()=>{},dovrSay:tam?profiller.length:0,
      qisa:()=>AbortSignal.any([dayandir.signal,AbortSignal.timeout(7500)])});
    await Promise.allSettled(isler);
    if (!dayandir.signal.aborted && xKes.get(f)?.hesab.get(kod)?.posts.some(p=>
        !evvel.has(p.id) && Q.tezePenceresinde(indi()-Date.parse(p.t)))) oyat();
  }
  function xBasla() {
    if (!tam) { void xIzle().catch(()=>log("v2 fetch: Reportaj oxunmadı")); return; }
    // Reportaj birinci gəlir. Qalan hesabların sorğuları 26 saniyəyə yayılır.
    profiller.forEach((h,i)=>{
      const basla=()=>{if(!dayandi) void xIzle(h).catch(()=>log("v2 fetch: X oxunmadı"));};
      if (!i) return basla();
      const t=setTimeout(()=>{xTaymer.delete(t);basla();},Math.floor(26000*i/profiller.length));
      t.unref?.();
      xTaymer.add(t);
    });
  }
  let kanallar = new Map(), kes = new Map(), timer, gedir, dayandi = false, evvelki;
  // Dəqiqəlik lent yalnız tutuşdurma və əlavə mənbədir. Cari nüsxə
  // hazır olana qədər son sağlam nüsxə ilə işlə, eyni sorğunu təkrarlama.
  let lentGedir=false, erkənDeq=-1;
  const canliVideolar=new Map();
  const izlensin=tam && env.VIDEO_YERLI_XEBER==="1" && env.VIDEO_V2_MONTAJ==="1" &&
    env.GITHUB_ACTIONS==="true" && env.MENBE_VIDEO!=="0" && env.QAYNAR_CANLI!=="0";
  let qabaq={qalan:12}, islenen=-1;
  // Dəqiqəlik lentin video işarəsi bəzən yalnız linkdədir. Ayrı
  // redaksiya lenti işləməyəndə və ya tarix sonradan yenilənəndə belə
  // ilk görünən vaxtı saxla. Bir keçid bir dəfə növbəyə düşür.
  function lentVideolari(now) {
    if (!izlensin) return [];
    const son=sonLent.get(f);
    if (son && son.deq>islenen) {
      islenen=son.deq;
      for (const a of son.articles) {
        const b=canliVideolar.get(a.sourceUrl);
        if (!b && !(a.video || videoUnvan(a.sourceUrl) || /v[iİ]deo|görüntü/iu.test(a.title) ||
            (a.altMenbe && Q.azHadise(a)===true))) continue;
        const t=Date.parse(a.publishedAt);
        if (!Number.isFinite(t) || t>now || !yerliSayt(a.source,a.sourceUrl)) continue;
        // Son mətn və kateqoriya qüvvədədir. Redaktə saatı sıfırlamır.
        canliVideolar.set(a.sourceUrl,b && Date.parse(b.publishedAt)<t ? {...a,publishedAt:b.publishedAt} : a);
      }
      for (const [u,a] of canliVideolar)
        if (now-Date.parse(a.publishedAt)>3600e3) canliVideolar.delete(u);
    }
    return [...canliVideolar.values()].filter(a=>Q.tezePenceresinde(now-Date.parse(a.publishedAt)));
  }
  function lentHazir() {
    if (izlensin && lentVideolari(indi()).length) ilkMenbe(qabaq);
    oyat();
  }
  function rssKes(now) {
    const deq=Math.floor((now-45000)/60000), son=sonLent.get(f);
    const cari=Math.floor(now/60000);
    // 23–45-ci saniyələrdə ən çox bir əlavə oxunuş. Hazır deyilsə,
    // 45-ci saniyədə adi yol yenə açılır. Köhnə nüsxə bu vaxt işləyir.
    if (!dayandi && env.GITHUB_ACTIONS==="true" && env.GITHUB_TOKEN && env.QAYNAR_CANLI!=="0" &&
        cari>deq && now%60000>=23000 && cari>erkənDeq && !(son?.deq>=cari)) {
      erkənDeq=cari;
      const stop=AbortSignal.any([dayandir.signal,AbortSignal.timeout(4000)]);
      void canliRss(f,now,stop,env.GITHUB_TOKEN,izlensin).then(()=>{
        if (!dayandi && sonLent.get(f)?.deq===cari && indi() < cari*60000+45000) {
          log("v2 fetch: dəqiqəlik lent "+Math.floor((indi()-cari*60000)/1000)+"-ci saniyədə hazırdır");
          lentHazir();
        }
      });
    }
    if (!dayandi && !lentGedir && !(son?.deq>=deq)) {
      lentGedir=true;
      const stop=AbortSignal.any([dayandir.signal,AbortSignal.timeout(7000)]);
      void canliRss(f,now,stop,undefined,izlensin).then(()=>{
        if (!dayandi && sonLent.get(f)?.deq===deq) lentHazir();
      }).finally(()=>{lentGedir=false;});
    }
    const list=son && son.deq>=deq-1 && son.deq<=cari ? son.articles : [];
    const qal=lentVideolari(now);
    if (!canliVideolar.size) return list;
    const varIdi=new Set(list.map(x=>x.sourceUrl));
    return [...list.map(x=>canliVideolar.get(x.sourceUrl) || x),...qal.filter(x=>!varIdi.has(x.sourceUrl))];
  }
  // Yalnız məqalə və pleyerin ünvanı qabaqcadan yoxlanır. Faylı endirən,
  // montaj edən və dərcə rezerv açan yenə əsas seçimdir. Eyni URL üçün
  // hər iki yol saytKes-də eyni sorğunu və ilk tarixi bölüşür.
  function ilkMenbe(qabaq) {
    if (dayandi || !tam || env.MENBE_VIDEO==="0" || env.VIDEO_V2_MONTAJ!=="1" ||
        env.QAYNAR_CANLI==="0" || env.GITHUB_ACTIONS!=="true" || !qabaq.qalan || qabaq.gozle) return;
    qabaq.gozle=true;
    queueMicrotask(async()=>{
      qabaq.gozle=false;
      if (dayandi) return;
      try {
        const now=indi(), {meqaleler,tarix=[]}=yerli.oxu(now,[]);
        const rows=[...meqaleler.filter(x=>x.video),...lentVideolari(now)];
        if (!rows.length) return;
        await saytVideolari([...rows,...tarix],{now,f,signal:dayandir.signal,kanallar:[...kanallar.values()],
          say:{},yerliAxin:true,tam:true,qabaq,havaYoxla:Q.proqnoz,elave:x=>{
            const yas=indi()-Date.parse(x.publishedAt);
            if (dayandi || !Q.tezePenceresinde(yas)) return;
            log("v2 fetch: ilk mənbə "+x.source+", video "+Math.round(yas/1000)+" s");
            oyat();
          }});
      } catch { if (!dayandi) log("v2 fetch: ilkin video yoxlaması alınmadı"); }
    });
  }
  async function yenile() {
    if (dayandi || gedir || !kanallar.size) return;
    const bas = indi(), ara = evvelki == null ? "ilk" : (bas-evvelki) + " ms";
    evvelki = bas;
    gedir = new AbortController();
    const { signal } = gedir;
    // Yeddi saniyə həddi hər kanalın özünə aiddir. Son qrup da
    // növbəti 30 saniyəlik dövrədən əvvəl vaxtını alır.
    const son = setTimeout(() => gedir.abort(), 24000);
    son.unref?.();
    const yeni = new Map();
    let teze = false;
    try {
      const list=[...kanallar];
      const sor=async ([ad,m],index)=>{
          const gozle=uyusmayan.get(ad);
          if (gozle?.sonra>indi() && gozle.basliq===m.basliq) { yeni.set(ad,[]); return; }
          if (tam && index) {
            // Növbəti kanalı yavaş cavab saxlamır. Telegram sorğularını
            // mərhələli yay. Əlavə kanallar ilk 79 hesabı ləngitmir.
            await new Promise(r=>setTimeout(r,Math.floor(2000*index/Math.min(79,list.length))).unref?.());
          }
          if (signal.aborted || dayandi) return;
          const vaxt=new AbortController();
          const stop=AbortSignal.any([signal,vaxt.signal]);
          const limit=setTimeout(()=>vaxt.abort(),7000);
          limit.unref?.();
          try {
            let ferqli=false;
            const posts = await tgOxu(m,f,stop,log,()=>{ferqli=true;});
            if (stop.aborted || !kanallar.has(ad)) return;
            // Uğursuz sorğu son sağlam kanal nüsxəsini silmir. Hovuz boş qalmasın.
            if (!posts) return;
            if (ferqli) {
              const say=Math.min(7,(gozle?.say||0)+1);
              uyusmayan.set(ad,{basliq:m.basliq,say,sonra:indi()+Math.min(1800000,30000*2**(say-1))});
            } else if (posts.length) uyusmayan.delete(ad);
            const evvel=kes.get(ad)||[];
            const indiMs=indi();
            for (const p of posts) if (p.video)
              p.oxundu = evvel.find(v=>v.post===p.post && v.video)?.oxundu || indiMs;
            yeni.set(ad,posts);
            // Yeni xəbər uzaq kanalın cavabını gözləmədən seçilə bilər.
            kes.set(ad,posts);
            if ((!teze || tam) && posts.some(p=>Q.tezePenceresinde(indiMs-p.at) &&
                (tgAday(p,m,env) ? !evvel.some(v=>v.post===p.post && (v.video || !p.video)) :
                  tam && Meqale.elan(p,m,indiMs) && !evvel.some(v=>v.post===p.post && v.text===p.text && v.dur===p.dur)))) {
              teze=true;
              oyat();
            }
          } catch { /* Digər kanallar oxunur. */ }
          finally { clearTimeout(limit); }
      };
      let i=0;
      if(tam) await Promise.allSettled(list.map(sor));
      else await Promise.allSettled(Array.from({length:Math.min(list.length,24)},async()=>{
        while(i<list.length && !signal.aborted) await sor(list[i++],0);
      }));
      if (dayandi) return;
      const now = indi();
      const cavab=list.filter(([ad])=>yeni.get(ad)?.length).length;
      for (const [ad, posts] of kes) if (!yeni.has(ad) && posts?.length) yeni.set(ad, posts);
      kes = yeni;
      const eksik=list.filter(([ad])=>!yeni.get(ad)?.length).map(([ad])=>ad);
      log(`v2 fetch: TG axtarışı ${ara}, cavab ${cavab}/${list.length}, keş ${list.length-eksik.length-cavab}, müddət ${now-bas} ms, yeni video ${teze ? "var" : "yoxdur"}${eksik.length?", əskik "+eksik.join(","):""}`);
    } finally {
      clearTimeout(son);
      gedir = null;
    }
  }
  function oxu(list,hesablar=[]) {
    if (dayandi) return new Map();
    if(tam) profiller=[...new Map(hesablar.map(h=>[h.a.toLowerCase(),h])).values()]
      .sort((a,b)=>Number(b.a===REPORTAJ)-Number(a.a===REPORTAJ));
    kanallar = new Map(list.filter(m => m.aktiv !== false).map(m => [m.kanal.toLowerCase(),m]));
    if (!timer) {
      const basla=()=>{
        if (reportaj) xBasla();
        void yenile().catch(()=>log("v2 fetch: Telegram oxunmadı"));
        const dovr={qalan:12};
        qabaq=dovr;
        if (lentVideolari(indi()).length) ilkMenbe(dovr);
        void yerli?.yenile(()=>ilkMenbe(dovr)).catch(()=>log("v2 fetch: yerli lent oxunmadı"));
      };
      timer = setInterval(basla, 30000);
      timer.unref?.();
      basla();
    }
    return kes;
  }
  function dayan() {
    dayandi = true;
    clearInterval(timer);
    gedir?.abort();
    dayandir.abort();
    for (const t of xTaymer) clearTimeout(t);
    xTaymer.clear();
    instagram?.dayan();
    yerli?.dayan();
    kes.clear();
  }
  return { oxu, dayan, yerli, reportaj, tam, instagram, son:()=>kes, rssKes:tam ? rssKes : null };
}
// Yalnız yeni sahib əmri gələn dövrədə ləng kanallara az vaxt verilir.
let sonSahib = "";
const faylsiz = new Set();
async function topla({ root = path.resolve(__dirname, "../../.."), env = process.env, fetch: f = globalThis.fetch, now = Date.now(), log = () => {},
  tgSay, igSay, pencerDeq = 180, signal, budceMs = 10000, bas = Date.now(), tgTimeoutMs = 7000, tgLent, saat, menbeQaliq, havaYoxla = () => false } = {}) {
  const out = [], say = { sahib: 0, x: 0, tg: 0, ig: 0, rss: 0 };
  const repoSahib = sahibFayl(path.join(root, ".github/video-sahib.json"));
  const repoId = new Map(repoSahib.map(it => [String(it?.id || ""), it]));
  const sahibElave = (it, budaq) => {
    if (!it?.id || it.edildi || it.dayan) return;
    // İmza yalnız botun yazdığı budaqda yoxlanır. İmzalı əmrin mənbə
    // ünvanı da daxil olmaqla yalnız yoxlanmış sahələr namizədə keçir.
    const imzali = budaq && Object.hasOwn(it,"imza");
    if (it.tur==="aciq" && !imzali) return;
    const berpa = Object.hasOwn(it,"berpa");
    if (berpa && (budaq ? !imzali : it.berpa!==true || !it.v2u || !it.link || it.u || it.url || it.t || it.tekrar)) return;
    if (imzali) {
      it = require("../sahib-bot.cjs").imzaliElement(it,env);
      if (!it || (berpa && !Y.yoxla(it,env))) { log("v2 sahib: tapşırığın imzası təsdiqlənmədi"); return; }
      if (berpa && !Q.berpaVaxti(it,now)) return;
    }
    const old = repoId.get(String(it.id));
    const yeniden = it?.tekrar && String(it.tekrar) !== String(old?.tekrar || "");
    const t = Date.parse(it?.t || "");
    const tezePost = Number.isFinite(t) && now - t <= pencerDeq * 60e3;
    // Bot növbəsi (sahib-novbe) gözləyən tapşırıqdır: yaşı 3 saatı keçsə də götürülür.
    const cutoff = Date.parse(env.VIDEO_SAHIB_BASLA || "");
    const gonderis = Math.max(Date.parse(it?.gelib) || 0, Number(it?.oncelik) || 0, Date.parse(it?.tekrar) || 0);
    if (old?.dayan || (cutoff && (budaq || gonderis) && gonderis < cutoff)) return;
    if (!budaq && !(berpa || yeniden || tezePost)) return;
    if (!budaq && cutoff && !gonderis && !(t >= cutoff)) return;
    const a = sahibAday(it, now);
    if (!a) { log("v2 sahib: tapşırıqda video ünvanı yoxdur"); return; }
    if (budaq) a._budaq = true;
    if (imzali) {
      a._sahibImzali = true;
      if (it.basliqEnc) {
        try { a._tgBasliq = require("../sahib-bot.cjs").basliqAc(it,env); }
        catch { log("v2 sahib: başlıq açıla bilmədi"); return; }
      }
    }
    if (berpa) {
      const r = budaq ? {id:Y.acar(it,env),berpa:Y.yoxla(it,env)}
        : Y.operator(a,env,true,now);
      if (!r?.id || !r.berpa) return;
      Object.assign(a,{_ilkinId:a.id,id:r.id,_berpa:r.berpa});
    } else if (budaq && gonderis && gonderis > (Date.parse(a.gelib)||0)) a.gelib = new Date(gonderis).toISOString();
    const idx = out.findIndex(x => x.id === a.id);
    if (idx >= 0) {
      if (!out[idx].sahib) say.sahib++;
      out[idx] = a;
      return;
    }
    out.push(a); say.sahib++;
  };
  for (const it of repoSahib) sahibElave(it, false);
  const yerliLent=env.VIDEO_YERLI_XEBER==="1" && env.VIDEO_V2_MONTAJ==="1" && env.MENBE_VIDEO!=="0";
  const esasLent=rssOxu(path.join(root, "data/news.json"));
  const rss=yerliLent ? altMenbeler(esasLent,now) : esasLent;
  const gorulen = new Set(), reportajlar = [];
  const xElave = x => {
    const t = Date.parse(x?.t || "");
    if (!Number.isFinite(t) || now - t > pencerDeq * 60e3 || t - now > 10 * 60e3) return;
    const a = xAday(x);
    if (!a || gorulen.has(a.id) || out.some(v=>v.id===a.id)) return;
    if (String(a.hesab).toLowerCase() === REPORTAJ.toLowerCase()) {
      if ((x.link && x.link !== a.link) || (x.sourceUrl && x.sourceUrl !== a.sourceUrl)) return;
      reportajlar.push(a);
      return;
    }
    gorulen.add(a.id);
    out.push(a); say.x++;
  };
  for (const file of ["data/reels.json", "data/x-isti.json"]) {
    for (const x of reelsOxu(path.join(root, file))) xElave(x);
  }
  const ac = new AbortController();
  signal = signal ? AbortSignal.any([signal, ac.signal]) : ac.signal;
  const timer = setTimeout(() => ac.abort(), Math.max(0, budceMs - (Date.now() - bas)));
  let sahibTimer;
  const qaldi = () => budceMs - (Date.now() - bas);
  const qisa = () => { const u = AbortSignal.timeout(tgTimeoutMs); return signal ? AbortSignal.any([signal, u]) : u; };
  const isler = [];
  const aktivIlk = (a,b) => Number(a.aktiv === false) - Number(b.aktiv === false);
  tgSay ??= tgLent?.tam ? Infinity : 43;
  igSay ??= tgLent?.tam ? Infinity : 15;
  const esas = telegramKanallar(root).filter(m=>!tgLent?.tam || m.aktiv!==false).sort(aktivIlk).slice(0, tgSay);
  const tgKanallar = tgLent?.yerli && tgSay>0 ? tgLent.yerli.telegram(esas) : esas;
  // Söndürülmüş hesabı əlavə siyahı yenidən aça bilməz. Yeni hesablar
  // yalnız ümumi sorğu büdcəsi olan 30 saniyəlik oxuyucuya verilir.
  const igEsas=instagramKanallar(root);
  const igSira=tgLent?.tam && tgLent.instagram && tgLent.yerli?.instagram
    ? tgLent.yerli.instagram(igEsas) : igEsas;
  const igKanallar = igSira.filter(m=>!tgLent?.tam || m.aktiv!==false).sort(aktivIlk).slice(0, igSay);
  const xHesablar = xIstiler(root);
  say.tgKanal = tgKanallar.length; say.igHesab = igKanallar.length; say.xHesab = xHesablar.length;
  let tgKes;
  const tgElave = (m, posts) => {
    if (!posts?.length || m.aktiv === false) return;
    say.tgCavab = (say.tgCavab || 0) + 1;
    for (const p of posts) {
      if (!p.at || now - p.at > pencerDeq * 60e3 || p.at - now > 10 * 60e3) continue;
      const a = tgAday(p,m,env);
      // Açıq faylı olmayan video elanı yalnız ilk vaxtı sübut edir.
      if (tgLent?.tam && !p.video && p.dur>0 && p.text && p.at<=now) {
        const title=Q.menbeSetri(p.text).basliq.slice(0,300);
        if (title) rss.push({title,publishedAt:new Date(p.at).toISOString()});
        // «Media is too big»: Telegramın veb səhifəsi böyük faylı vermir.
        // İtən yerli xəbəri bir dəfə yaz ki, sayı jurnalda görünsün.
        const id="tg-"+p.post;
        if (title && !a && Q.tezePenceresinde(now-p.at) && !faylsiz.has(id) &&
            Q.azHadise({id,nov:"tg",m:"xeber",title,text:p.text})===true) {
          if (faylsiz.size>500) faylsiz.clear();
          faylsiz.add(id);
          log(`v2 faylsiz: ${id} — ${p.dur} s, Telegram açıq fayl vermir: ${title.replace(/\s+/g," ").slice(0,120)}`);
        }
      }
      if (!a) continue;
      const eyni = out.find(x=>x.id===a.id);
      if (eyni) {
        if (!eyni.sahib) {
          if (p.at < Date.parse(eyni.publishedAt)) eyni.publishedAt=a.publishedAt;
          if (p.oxundu) eyni._tgOxundu=p.oxundu;
        }
        continue;
      }
      out.push({ ...a, az: true }); say.tg++;
    }
  };
  if (qaldi() > 200 && !signal.aborted) {
    if (env.GITHUB_ACTIONS === "true" && env.QAYNAR_CANLI !== "0") {
      const lent = tgLent?.rssKes ? Promise.resolve(tgLent.rssKes(now)) : canliRss(f,now,qisa(),undefined,yerliLent);
      const canli = lent.then(articles => {
        if (signal.aborted) return;
        // Əvvəlki dərc vaxtını yeni nüsxə ilə əvəz etmə.
        const kohne = new Map(rss.map(a => [a?.id, a?.publishedAt]));
        for (const a of articles) if (kohne.get(a.id) !== a.publishedAt) rss.push(a);
      });
      isler.push(canli);
      if (env.VIDEO_V2_MONTAJ === "1" && env.MENBE_VIDEO !== "0") {
        isler.push(canli.then(()=>{
          if (signal.aborted) return;
          const yerli=tgLent?.yerli?.oxu(now,rss);
          if (yerli) {
            rss.push(...yerli.meqaleler,...(yerli.tarix||[]));
            for(const x of yerli.fayllar) if (urlOlur(x.url,x) && !havaYoxla(x) &&
              !out.some(y=>x.id===y.id || y.url===x.url)) {
              out.push(x);
              say.fb=(say.fb||0)+1;
            }
          }
          const tgIzleri=tgLent?.tam && env.VIDEO_YERLI_AXIN==="1"
            ? Meqale.izler(rss,tgKanallar,tgLent.son?.() || tgKes,now,yerliSayt) : rss;
          const igElan=tgLent?.tam && env.VIDEO_YERLI_AXIN==="1" ? tgLent.instagram?.elanlar?.(now) : [];
          const izler=Meqale.igIzleri(tgIzleri,igElan,now,yerliSayt);
          return saytVideolari(izler,{now,f,signal,havaYoxla,say,kanallar:tgKanallar,
            yerliAxin:env.VIDEO_YERLI_AXIN==="1",tam:tgLent?.tam,elave:x=>{
            const varIdi=out.find(y=>x.id===y.id || y.url===x.url);
            if (varIdi) {
              if (!varIdi.sahib && Date.parse(x.publishedAt)<Date.parse(varIdi.publishedAt)) varIdi.publishedAt=x.publishedAt;
              return;
            }
            out.push(x);
            say.sayt=(say.sayt || 0)+1;
          }});
        }));
      }
    }
    isler.push((async () => {
      const budaq = await sahibBudaq(env, f, qisa());
      if (signal.aborted) return;
      if (!Array.isArray(budaq)) {
        if (env.GITHUB_TOKEN || env.GH_TOKEN || env.GITHUB_ACTIONS === "true") log("v2 fetch: sahib növbəsi budağı oxunmadı");
        return;
      }
      log(`v2 fetch: sahib növbəsi ${budaq.length}`);
      for (const it of budaq) sahibElave(it, true);
      const acar = out.filter(x=>x.sahib).map(x=>[x.id,x.gelib,x.tekrar,x.tecili].join("/")).join("|");
      if (acar && acar !== sonSahib) sahibTimer = setTimeout(() => ac.abort(), 1000);
      sonSahib = acar;
    })());
    if (tgLent) tgKes = tgLent.oxu(tgKanallar,xHesablar);
    else for (const m of tgKanallar) isler.push(tgOxu(m,f,qisa(),log).then(posts => {
      if (!signal.aborted) tgElave(m,posts);
    }));
    isler.push((async () => {
      if (!igKanallar.length) return;
      if (tgLent?.instagram) return tgLent.instagram.oxu({kanallar:igKanallar,rss,now,say,out,pencerDeq,
        havaYoxla,tg:tgLent.son,tgKanallar,yerli:tgLent.yerli});
      const VK = require("../video-kanal.cjs");
      const igSig = () => { const u = AbortSignal.timeout(8000); return signal ? AbortSignal.any([signal, u]) : u; };
      if (now < igSusUntil) { say.igXeta = "sorğu həddi, paylaşım qorunur"; }
      const nom = await igNomre(env, f, igSig(), now);
      const ig = nom.id || "";
      if (nom.sus) say.igXeta = "sorğu həddi, paylaşım qorunur";
      if (!ig || !env.FB_PAGE_TOKEN) {
        if (nom.tapilmadi) log("v2 fetch: instagram hesab nömrəsi yoxdur — /me/accounts və səhifə boşdur");
        return;
      }
      let scrape = 0;
      const yenile = igNovbe(igKanallar,now,[...rss,...(tgLent?.yerli?.oxu?.(now,[])?.meqaleler||[])],havaYoxla);
      await Promise.all(igKanallar.map(async m => {
        const kec = igKec.get(m.hesab);
        let media = kec?.media, alindi = kec?.alindi;
        if (!signal.aborted && now >= igSusUntil && (!kec || m === yenile)) {
          igNovbeti = now + IG_ARA;
          igKec.set(m.hesab, { sonra: now + 90e3, media, alindi });
          say.igSorgu = (say.igSorgu || 0) + 1;
          const fields = `business_discovery.username(${m.hesab}){media.limit(${VK.IG_MEDIA}){${IG_SAHE}}}`;
          const url = `https://graph.facebook.com/${env.FB_GRAPH_VERSION || "v27.0"}/${encodeURIComponent(ig)}?${new URLSearchParams({ fields, access_token: env.FB_PAGE_TOKEN })}`;
          const { r, j, status } = await igJson(url, f, igSig(), now);
          if (now < igSusUntil) say.igXeta = "sorğu həddi, paylaşım qorunur";
          let ara = IG_SUS;
          if (signal.aborted) return;
          if (r?.ok && !j?.error && Array.isArray(j?.business_discovery?.media?.data)) {
            media = igYenile(j.business_discovery.media.data,media);
            alindi = now;
            if (m.fayl || media.some(x => igAday(x, m, "ig"))) ara = 90e3;
          } else if (m.aktiv !== false && now >= igSusUntil) {
            if (!say.igXeta) say.igXeta = gizle(`${m.hesab} ${status || "?"} ${j?.error?.code || ""} ${j?.error?.message || j?.error?.type || ""}`, env).replace(/\s+/g, " ").trim().slice(0, 140);
            if (!media && scrape < 2) { scrape++; media = await igScrape(m.hesab, f, igSig()); }
          }
          igKec.set(m.hesab, { sonra: now + ara, media, alindi,hal:alindi===now?"ok":media&&!alindi?"html":"xeta" });
        }
        if (m.aktiv === false || !media) return;
        say.igCavab = (say.igCavab || 0) + 1;
        for (const x of media || []) {
          const at = Date.parse(x.timestamp || "");
          if (!Number.isFinite(at) || now - at > pencerDeq * 60e3) continue;
          const a = igAday(x, m, "ig");
          if (a && !out.some(z => z.id === a.id)) { out.push(a); say.ig++; }
          else if (!a && x?.media_type !== "IMAGE") say.igUrlYox = (say.igUrlYox || 0) + 1;
        }
      }));
    })());
    const sor=tgLent?.reportaj ? xHesablar.filter(h=>h.a!==REPORTAJ) : xHesablar;
    if(!tgLent?.tam) isler.push(...xSorular(sor,{env,now,f,qisa,say,elave:xElave}));
  }
  if (isler.length) await Promise.race([Promise.allSettled(isler), gozle(signal)]);
  clearTimeout(timer);
  clearTimeout(sahibTimer);
  // Digər sorğular gedərkən gələn son qrup da bu seçimə düşür.
  // Əlavə şəbəkə sorğusu etmirik, sahib əmri əvvəlki kimi birincidir.
  if (tgKes) {
    if (saat) now = saat();
    const son = tgLent.son?.() || tgKes;
    for (const m of tgKanallar) tgElave(m,son.get(m.kanal.toLowerCase()));
  }
  say.rss = rss.filter(a => now - Date.parse(a?.publishedAt || "") < pencerDeq * 60e3 && now >= Date.parse(a?.publishedAt || "")).length;
  if (tgLent?.reportaj) for (const h of tgLent.tam ? xHesablar : [{a:REPORTAJ}]) {
    for (const p of xKes.get(f)?.hesab.get(h.a.toLowerCase())?.posts || []) xElave(p);
  }
  for (const x of reportajlar) {
    if (out.some(v => v.id === x.id)) continue;
    const a = reportajAday(x, rss, now);
    if (a) { out.push(a); say.x++; say.reportaj=(say.reportaj||0)+1; }
  }
  // Eyni Telegram keçidinin lentdə tg-Kanal/123, botda tg-kanal-123
  // nömrəsi var. Instagram da lentdə rəqəm, keçiddə isə kod verir.
  const berpaId = new Set(out.filter(x=>x._berpa).map(x=>x._ilkinId));
  const sahib = out.filter(x => x.sahib && !berpaId.has(x.id));
  say.sahib = sahib.length;
  const kanalId = x => {
    const y = require("../video-kanal.cjs").elIle(x.link);
    return y?.platforma === "telegram" ? "tg-" + y.kanal.toLowerCase() + "-" + y.post : y?.kod && "ig-" + y.kod;
  };
  const kanallar = new Map(sahib.filter(x => x.tur === "kanal" && kanalId(x) === Q.menbe(x).id).map(x => [Q.menbe(x).id,x]));
  const avtomatik = out.filter(x => {
    if (x.sahib || berpaId.has(x.id)) return false;
    if (!kanallar.size || !["tg","ig"].includes(x.nov)) return true;
    const emir = kanallar.get(kanalId(x));
    if (!emir || (emir.hesab && String(emir.hesab).toLowerCase() !== String(x.hesab).toLowerCase())) return true;
    emir._avtoId = x.id;
    say[x.nov]--;
    return false;
  });
  // Köhnə yerli post yalnız təkrarlar tutuşdurulandan sonra çıxır. Yoxsa
  // başqa kanalın eyni videonu yeni vaxtla verməsi onu təzə xəbər kimi göstərir.
  const sirali = [...sahib, ...secSira(avtomatik, now, Q.AZ_KVOTA_DEQ, menbeQaliq)
    .filter(x => !["tg","ig"].includes(x.nov) || Q.tezePenceresinde(now - Date.parse(x.publishedAt)) || Q.azHadise(x) !== true)];
  const dord = sirali.filter(a => { const t = Date.parse(a.publishedAt || ""); return t > 0 && now >= t && now - t <= 4 * 60e3; }).length;
  const rx=xKes.get(f)?.hesab.get(REPORTAJ.toLowerCase());
  if (env.VIDEO_YERLI_AXIN==="1" && (say.igSorgu || tgLent?.tam)) {
    const ig=igKanallar.map(m=>{
      const k=igKec.get(m.hesab);
      if (!k?.media) return "-";
      const videolar=k.media.filter(x=>x.media_type!=="IMAGE");
      return [k.hal, k.alindi?Math.round((now-k.alindi)/1000):"-", k.media.length,
        videolar.length,videolar.filter(x=>igAday(x,m,"ig")).length].join("/");
    });
    const x=xHesablar.map(h=>{
      const k=xKes.get(f)?.hesab.get(h.a.toLowerCase());
      return k?.hal?k.hal+"/"+k.posts.length:"-";
    });
    log("v2 fetch: IG sıra "+ig.join(",")+" X sıra "+x.join(","));
  }
  if (yerliLent && (say.altSorgu || say.altVideo))
    log("v2 fetch: alt mənbə səhifə "+(say.altSorgu||0)+", video "+(say.altVideo||0));
  log(`v2 fetch: tg ${say.tgCavab || 0}/${say.tgKanal} kanal, video ${say.tg}, ig ${say.igCavab || 0}/${say.igHesab} hesab, video ${say.ig}, ${tgLent?.tam ? "keş "+(say.igKes||0) : "sorğu "+(say.igSorgu||0)}${say.igXeta ? ` (${say.igXeta})` : ""}${say.igUrlYox ? `, ig ünvansız ${say.igUrlYox}` : ""}, x ${say.x} (isti ${say.xHesab}), 4 dəq ${dord}, rss ${say.rss}, sayt videosu ${say.sayt||0}, səhifə ${say.saytSorgu||0}, fb ${say.fb||0}, Reportaj ${rx?.hal||"—"} video ${reportajlar.length}, uyğun ${say.reportaj||0}`);
  if (signal?.aborted) log("v2 fetch: seçim vaxtı bitdi, gələn namizədlərlə davam");
  // Montaj davam edərkən gec cavab verən kanaldan daha erkən dərc
  // gələ bilər. Seçimdən çıxan postun da tarixi son yoxlamaya çatır.
  if (tgLent?.tam) for (const x of avtomatik) {
    if (["tg","ig","fb"].includes(x.nov) && x.title && Q.azHadise(x)!==false)
      rss.push({title:x.title,publishedAt:x.publishedAt});
  }
  return { namized: sirali, rss, say };
}
function kanalSiyahisi(root) {
  try { return JSON.parse(fs.readFileSync(path.join(root, ".github/video-kanal.json"), "utf8")); } catch { return {}; }
}
function telegramKanallar(root) {
  return (kanalSiyahisi(root).telegram || []).filter(m => m && /^[A-Za-z][A-Za-z0-9_]{3,31}$/.test(String(m.kanal || "")));
}
function instagramKanallar(root) {
  return (kanalSiyahisi(root).instagram || []).filter(m => m && /^[A-Za-z0-9._]{1,30}$/.test(String(m.hesab || "")));
}
function xIstiler(root) {
  try {
    const j = JSON.parse(fs.readFileSync(path.join(root, ".github/x-isti-hesablar.json"), "utf8"));
    const list = (j.hesablar || []).filter(h => h && /^[A-Za-z0-9_]{1,20}$/.test(String(h.a || "")));
    if (!list.some(h => String(h.a).toLowerCase() === "reportaj_biz")) list.push({ a: REPORTAJ, n: "Reportaj", m: "xeber" });
    return list;
  } catch { return [{ a: "Reportaj_biz", n: "Reportaj", m: "xeber" }]; }
}
const arxivKes = new WeakMap();
async function sahibKohne(env, f = globalThis.fetch) {
  const token = env.GH_TOKEN || env.GITHUB_TOKEN;
  if (!token || typeof f !== "function") return [];
  const repo = env.GITHUB_REPOSITORY || "8ulduz/8ulduz";
  // Köhnə işin paketi artıq yaranmır. Boş nəticə və şəbəkə xətası hər seçimdə vaxt aparmasın.
  const kes = arxivKes.get(f);
  if (kes?.repo === repo && kes.son > Date.now()) return kes.is;
  const yeni = { repo, son:Date.now() + 60000, is:arxivOxu(repo, token, f).catch(() => null) };
  arxivKes.set(f,yeni);
  yeni.is = yeni.is.then(ids => {
    if (ids) yeni.son = ids.length ? Infinity : Date.now() + 5 * 60000;
    return ids || [];
  });
  return yeni.is;
}
async function arxivOxu(repo, token, f) {
  const headers = { authorization: `Bearer ${token}`, accept: "application/vnd.github+json", "user-agent": "8ulduz-video-v2" };
  const signal = AbortSignal.timeout(3000);
  const siyah = await f(`https://api.github.com/repos/${repo}/actions/artifacts?name=video-novbe&per_page=5`, { headers, signal });
  const j = siyah?.ok ? await siyah.json().catch(() => null) : null;
  if (!Array.isArray(j?.artifacts)) return null;
  const a = j.artifacts.find(x => x && !x.expired && x.name === "video-novbe");
  if (!a?.id) return [];
  const zip = await f(`https://api.github.com/repos/${repo}/actions/artifacts/${a.id}/zip`, { headers, signal });
  if (!zip?.ok || typeof zip.arrayBuffer !== "function") return null;
  const { zipFayl } = require("../video-paket-oxu.cjs");
  const buf = Buffer.from(await zip.arrayBuffer());
  const sq = JSON.parse(zipFayl(buf, "novbe.json")).sq || {};
  return Object.keys(sq).filter(id => Number(sq[id]?.s) && sq[id]?.nets);
}
function videoBasliqlar(root) {
  try {
    const j = JSON.parse(fs.readFileSync(path.join(root, "data/video.json"), "utf8"));
    return (j.items || []).filter(x => /8ulduz/i.test(x.channel || "")).map(x => ({ title: x.title, link: x.url || "" }));
  } catch { return []; }
}
async function evvelPaylasilib(x, { env = process.env, fetch: f = globalThis.fetch, root = path.resolve(__dirname, "../../..") } = {}) {
  if (Q.berpa(x,env)) return null;
  const ad = x.title || x.text;
  const yerli = videoBasliqlar(root).find(v => v.link && Q.deqiqBasliq(ad, v.title));
  if (yerli) return { link: yerli.link, haradan: "video.json" };
  const token = env.FB_PAGE_TOKEN, page = env.FB_PAGE_ID;
  if (!token || !page || typeof f !== "function") return null;
  const ver = env.FB_GRAPH_VERSION || "v21.0";
  const sor = async u => { const r = await f(u, { signal: AbortSignal.timeout(8000) }).catch(() => null); return r?.ok ? r.json().catch(() => null) : null; };
  const vid = await sor(`https://graph.facebook.com/${ver}/${encodeURIComponent(page)}/videos?fields=description,permalink_url,length&limit=25&access_token=${encodeURIComponent(token)}`);
  for (const v of vid?.data || []) {
    if (Q.deqiqBasliq(ad, v.description || "")) return { link: v.permalink_url || `https://www.facebook.com/${page}/videos/${v.id || ""}`, haradan: "facebook" };
  }
  const ig = env.IG_USER_ID;
  if (ig) {
    const media = await sor(`https://graph.facebook.com/${ver}/${encodeURIComponent(ig)}/media?fields=caption,permalink&limit=25&access_token=${encodeURIComponent(token)}`);
    for (const m of media?.data || []) {
      if (Q.deqiqBasliq(ad, m.caption || "")) return { link: m.permalink || "", haradan: "instagram" };
    }
  }
  return null;
}
async function novbeBitir(env, f, ids) {
  const token = env.GH_TOKEN || env.GITHUB_TOKEN;
  const lazım = [...new Set((ids || []).map(String).filter(Boolean))];
  if (!token || !lazım.length || typeof f !== "function") return false;
  const repo = env.GITHUB_REPOSITORY || "8ulduz/8ulduz";
  const url = `https://api.github.com/repos/${repo}/contents/video-sahib.json`;
  const headers = { authorization: `Bearer ${token}`, accept: "application/vnd.github+json", "content-type": "application/json", "user-agent": "8ulduz-video-v2" };
  for (let c = 0; c < 3; c++) {
    const varOlan = await f(`${url}?ref=sahib-novbe`, { headers, signal: AbortSignal.timeout(8000) }).catch(() => null);
    if (!varOlan?.ok) return false;
    const evvel = await varOlan.json().catch(() => null);
    let j;
    try { j = JSON.parse(Buffer.from(String(evvel?.content || "").replace(/\n/g, ""), "base64").toString("utf8")); } catch { return false; }
    const set = new Set(lazım);
    let deyis = 0;
    for (const it of j.items || []) {
      if (it.edildi) continue;
      let id = String(it.id);
      if (Object.hasOwn(it,"berpa")) {
        const e = require("../sahib-bot.cjs").imzaliElement(it,env);
        id = e && Y.acar(e,env);
      }
      if (id && set.has(id)) { it.edildi = 1; deyis++; }
    }
    if (!deyis) return true;
    const put = await f(url, { method: "PUT", headers, body: JSON.stringify({ message: "Sahibin paylaşılmış növbəsi bağlandı", content: Buffer.from(JSON.stringify(j)).toString("base64"), sha: evvel.sha, branch: "sahib-novbe" }), signal: AbortSignal.timeout(8000) }).catch(() => null);
    if (put?.status === 200 || put?.status === 201 || put?.ok) return true;
    if (put?.status !== 409) return false;
  }
  return false;
}
module.exports = { altMenbeler, saytTesdiqli, saytFayli, reportajTesdiqli, siradakilar, urlOlur, reelsOxu, sahibFayl, rssOxu, xAday, sahibAday, sahibBudaq, tgAday, igAday, igHtml, igNomre, igSifirla, igKecPost, tgIzle, topla, tekrarSil, secSira, eyniHadise, telegramKanallar, instagramKanallar, xIstiler, sahibKohne, evvelPaylasilib, novbeBitir };
