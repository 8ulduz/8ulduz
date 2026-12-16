"use strict";
// YouTube yalnız xəbər siqnalıdır. Nə pleyer, nə də izləmə ünvanı fayl
// deyil. Məqalənin öz videosunu ayrıca menbe.cjs yoxlayır və endirir.
const Q = require("./qayda.cjs");
const VK = require("../video-kanal.cjs");
const VM = require("../video-menbe.cjs");
const HOST = "https://www.youtube.com";
const ID = /^UC[\w-]{22}$/;
const yol = /^(?:@|c\/|user\/)?[\w.-]{3,64}$/;
const kes = new WeakMap();
let pozur;

const rows = require("../../video-yerli-yt.json").kanallar.flatMap(r => {
  const policy = VK.qayda(), domen = policy.azSources[r.ad]?.[0];
  if (!domen || r.aktiv === false || r.ad === "8ULDUZ" || !yol.test(r.kanal) ||
      VK.muxalifet([r.ad,r.kanal]) || policy.blockedHosts.some(h=>domen===h || domen.endsWith("."+h))) return [];
  return [Object.freeze({...r,nov:"yt",sayt:"https://"+domen+"/"})];
});
function kanallar() { return rows.slice(); }

// Köhnə /user/ və /c/ ünvanları həmin YouTube kanalının yeni @ad-ına
// yönləndirilə bilər. Başqa hosta, giriş və razılıq səhifələrinə getmə.
async function oxuMetn(url, f, signal, max, hops = 0) {
  signal.throwIfAborted();
  const r = await f(url,{redirect:"manual",signal,headers:{
    "user-agent":"Mozilla/5.0 (compatible; 8ulduz-bot; +https://8ulduz.az/)",
    "accept-language":"en-US,en;q=0.9",
  }});
  if (!r.ok || r.redirected || Number(r.headers?.get("content-length")) > max) {
    await r.body?.cancel?.();
    if ([301,302,303,307,308].includes(r.status) && hops < 2 && !url.startsWith(HOST+"/feeds/")) {
      const u = new URL(r.headers.get("location"),url);
      if (u.origin===HOST && !u.username && !u.password && /^\/(?:@[\w.-]+|channel\/UC[\w-]{22})(?:\/videos)?\/?$/.test(u.pathname))
        return oxuMetn(HOST+u.pathname,f,signal,max,hops+1);
    }
    throw Error(r.status===429 ? "limit" : [401,403,451].includes(r.status) ? "icaze" : r.status===404 ? "404" : "xeta");
  }
  let s;
  if (r.body?.[Symbol.asyncIterator]) {
    const buf = [];
    let len = 0;
    for await (const b of r.body) {
      signal.throwIfAborted();
      if ((len+=b.length)>max) throw Error("xeta");
      buf.push(b);
    }
    s = Buffer.concat(buf).toString("utf8");
  } else {
    s = await r.text();
    if (Buffer.byteLength(s)>max) throw Error("xeta");
  }
  signal.throwIfAborted();
  return {s,date:Date.parse(r.headers?.get("date"))};
}

// Video kartının sahibini və ya tövsiyə edilən kanalı götürmə. Kanalın
// öz RSS keçidi və öz channelMetadataRenderer.externalId-si üstünlük daşıyır.
function kanalId(s) {
  const head = s.split(/<\/head>/i,1)[0];
  const rss = head.match(/<link\b[^>]*\bhref=["'](?:https:\/\/www\.youtube\.com)?\/feeds\/videos\.xml\?channel_id=(UC[\w-]{22})["']/i)?.[1];
  const meta = s.match(/"channelMetadataRenderer"\s*:\s*\{.{0,25000}?"externalId"\s*:\s*"(UC[\w-]{22})"/s)?.[1];
  const item = head.match(/<meta\b[^>]*\bitemprop=["']channelId["'][^>]*\bcontent=["'](UC[\w-]{22})["']/i)?.[1];
  const ids = new Set([rss,meta,item].filter(Boolean));
  return ids.size===1 ? [...ids][0] : "";
}
async function idTap(row, f, now, signal) {
  if (ID.test(row.kanal)) return row.kanal;
  if (!kes.has(f)) kes.set(f,new Map());
  const cache = kes.get(f), hit = cache.get(row);
  if (hit && hit.son > now) return hit.id;
  const {s} = await oxuMetn(HOST+"/"+row.kanal,f,signal,3200000);
  const id = kanalId(s);
  if (!ID.test(id)) throw Error("xeta");
  cache.set(row,{id,son:now+12*3600e3});
  return id;
}

function xml(s, key) {
  const raw = s.match(new RegExp("<"+key+"(?:\\s[^>]*)?>([\\s\\S]*?)</"+key+">","i"))?.[1]?.trim() || "";
  if (raw.startsWith("<![CDATA[") && raw.endsWith("]]>")) return raw.slice(9,-3);
  return raw.replace(/&(quot|apos|amp|gt|lt|#\d{1,7}|#x[\da-f]{1,6});/gi,(_,k)=>{
    if (!k.startsWith("#")) return {quot:'"',apos:"'",amp:"&",gt:">",lt:"<"}[k.toLowerCase()];
    const n = k[1].toLowerCase()==="x" ? parseInt(k.slice(2),16) : Number(k.slice(1));
    return n>0 && n<=0x10ffff ? String.fromCodePoint(n) : "";
  });
}
function meqale(ad, url) {
  try {
    if (typeof url!=="string" || /[\s\\]/.test(url)) return "";
    const u = new URL(url), p = VK.qayda();
    const uygun = h=>u.hostname===h || u.hostname.endsWith("."+h);
    if (u.protocol==="https:" && !u.username && !u.password && !u.port && !u.hash &&
        !u.searchParams.has("access_token") && !VM.REKLAM.test(u.pathname) &&
        p.azSources[ad]?.some(uygun) && !p.blockedHosts.some(uygun) &&
        !/\.(?:mp4|mov|m4v|webm|m3u8|pdf|png|jpg)$/i.test(u.pathname) &&
        /[\p{L}\d][\p{L}\d_-]{4,}/u.test(u.pathname)) return u.href;
  } catch { /* Keçid məqalə deyil. */ }
  return "";
}
function elan(row, videoId, title, desc, date, now) {
  title = title.replace(/\s+/g," ").trim();
  if (!/^[\w-]{11}$/.test(videoId) || !Q.tezePenceresinde(now-date) ||
      !Q.azBasliq(title) || VK.muxalifetMetn(title+" "+desc)) return;
  const link = HOST+"/watch?v="+videoId;
  const x = {id:"yt-"+videoId,videoId,nov:"yt",m:"xeber",sahib:false,source:row.ad,lang:"az",
    title,text:title,summary:title,publishedAt:new Date(date).toISOString(),link,sourceUrl:link,kanal:row.kanal,sayt:row.sayt};
  if (Q.proqnoz(x) || Q.azHadise(x)===false || VM.yayim(x)) return;
  // Standart sosial keçidlər, kanal reklamı və bir neçə xəbər keçidi
  // olan təsvir videonun hansı məqaləyə aid olduğunu sübut etmir.
  const links = new Set((desc.match(/https:\/\/[^\s<>"'…]+/g)||[]).map(l=>meqale(row.ad,l.replace(/[.,;)]+$/,""))).filter(Boolean));
  if (links.size===1) x.meqale = [...links][0];
  pozur ||= require("../topics.cjs").loadApp(require("node:path").resolve(__dirname,"../../..")).policyViolation;
  if (pozur({...x,sourceUrl:x.meqale || x.sayt})) return;
  return x;
}
function atom(s, row, id, now) {
  const [head,...parts] = s.split(/<entry\b[^>]*>/i);
  if (!/<feed\b/i.test(head) || !/<\/feed>/i.test(s) ||
      (xml(head,"yt:channelId")||xml(head,"id").replace(/^yt:channel:/,""))!==id ||
      VK.muxalifet(xml(head,"title"))) throw Error("xeta");
  const list = [];
  for (const part of parts.slice(0,20)) {
    if (!part.includes("</entry>") || xml(part,"yt:channelId")!==id) continue;
    const at = xml(part,"published");
    if (!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?(?:Z|[+-]\d\d:\d\d)$/.test(at)) continue;
    const x = elan(row,xml(part,"yt:videoId"),xml(part,"title"),xml(part,"media:description"),Date.parse(at),now);
    if (x) list.push(x);
  }
  return list;
}

// Yalnız TV-nin açıq Atom lenti 404 verirsə ictimai video siyahısı.
// Kartda vaxt nisbidirsə serverin tarixi və intervalın ən köhnə ucu
// götürülür. Vaxtı bilinməyən klip heç vaxt "indi" kimi işarələnmir.
function kartlar({s,date},row,id,now) {
  if (kanalId(s)!==id || !Number.isFinite(date)) throw Error("xeta");
  const list = [];
  for (const part of s.split('{"lockupViewModel":').slice(1,7)) {
    const vid = part.match(/"contentId":"([\w-]{11})","contentType":"LOCKUP_CONTENT_TYPE_VIDEO"/)?.[1];
    const title = part.match(/"lockupMetadataViewModel":\{"title":\{"content":("(?:[^"\\]|\\.)*")/)?.[1];
    const rel = part.match(/"accessibilityLabel":"(\d{1,2}) (second|minute)s? ago"/);
    if (!vid || !title || !rel) continue;
    const age = (Number(rel[1])+1)*(rel[2]==="minute"?60000:1000);
    const x = elan(row,vid,JSON.parse(title),"",Math.min(date,now)-age,now);
    if (x) list.push(x);
  }
  return list;
}
async function oxu(row,{f=globalThis.fetch,now=Date.now(),signal,hal=()=>{}}={}) {
  try {
    const m = rows.find(r=>r.ad===row?.ad && r.kanal===row?.kanal && r.sayt===row?.sayt);
    if (!m) throw Error("icaze");
    if (!Number.isFinite(now)) throw Error("xeta");
    const limit = AbortSignal.timeout(5500);
    const stop = signal ? AbortSignal.any([signal,limit]) : limit;
    const id = await idTap(m,f,now,stop);
    let list;
    try {
      const {s} = await oxuMetn(HOST+"/feeds/videos.xml?channel_id="+id,f,stop,600000);
      list = atom(s,m,id,now);
    } catch(e) {
      if (!m.tv || e.message!=="404") throw e;
      list = kartlar(await oxuMetn(HOST+"/channel/"+id+"/videos",f,stop,3200000),m,id,now);
    }
    const unique = new Map();
    for (const x of list) if (!unique.has(x.id) || unique.get(x.id).publishedAt>x.publishedAt) unique.set(x.id,x);
    hal("ok");
    return [...unique.values()].sort((a,b)=>b.publishedAt.localeCompare(a.publishedAt));
  } catch(e) {
    hal(["icaze","limit"].includes(e?.message)?e.message:"xeta");
    return [];
  }
}
function meqaleler(items,rss=[]) {
  const out = [];
  for (const x of items) {
    if (x?.nov!=="yt" || x.sahib!==false || x.lang!=="az" || x.url || !Number.isFinite(Date.parse(x.publishedAt)) ||
        !rows.some(m=>m.ad===x.source && m.kanal===x.kanal && m.sayt===x.sayt)) continue;
    // Tanınan məqalə başqa xəbərdirsə YouTube vaxtı ilə onu yeniləmə.
    const a = rss.find(r=>r?.source===x.source && (x.meqale ? r.sourceUrl===x.meqale :
      r.lang==="az" && r.category!=="dunya" && Q.eyniBasliq(x.title,r.title) && meqale(x.source,r.sourceUrl)));
    if (a) {
      if (a.lang!=="az" || a.category==="dunya" || !Q.eyniBasliq(x.title,a.title) || !meqale(x.source,a.sourceUrl)) continue;
      const t = Math.min(Date.parse(x.publishedAt),Date.parse(a.publishedAt));
      if (Number.isFinite(t)) out.push({...a,video:true,publishedAt:new Date(t).toISOString()});
    } else if (x.meqale && meqale(x.source,x.meqale)) {
      out.push({id:x.id,source:x.source,lang:"az",title:x.title,summary:x.summary,
        publishedAt:x.publishedAt,sourceUrl:x.meqale,video:true});
    }
  }
  return out;
}
module.exports = {kanallar,oxu,meqaleler};
