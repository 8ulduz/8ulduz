"use strict";
// YouTube yalnız xəbər siqnalıdır. Nə pleyer, nə də izləmə ünvanı fayl
// deyil. Məqalənin öz videosunu ayrıca menbe.cjs yoxlayır və endirir.
const Q = require("./qayda.cjs");
const VK = require("../video-kanal.cjs");
const VM = require("../video-menbe.cjs");
const HOST = "https://www.youtube.com";
const ID = /^UC[\w-]{22}$/;
const yol = /^(?:@|c\/|user\/)?[\p{L}\p{N}_.-]{3,64}$/u;
const kes = new WeakMap();
const yuklemeler = new WeakMap();
// Hər oxuyucu və təsdiqli kanal üçün yalnız lent, yükləmələr və TV
// kartlarının süzgəcdən keçmiş nəticələri. HTML, XML və açar saxlanmır.
const sebeke = new WeakMap();
let pozur;

function fasilə(value,now,say) {
  const s=String(value||"").trim();
  if (/^\d+$/.test(s)) {
    const ms=Number(s)*1000;
    if (Number.isSafeInteger(now+ms)) return now+Math.max(ms,30000);
  }
  const date=/^[A-Za-z]{3}, /.test(s) ? Date.parse(s) : NaN;
  if (Number.isFinite(date)) return Math.max(now+30000,date);
  // Retry-After gəlməyəndə yarım dəqiqədən 15 dəqiqəyədək.
  return now+Math.min(900000,30000*2**Math.min(say,5));
}

const rows = require("../../video-yerli-yt.json").kanallar.flatMap(r => {
  const policy = VK.qayda(), domen = policy.azSources[r.ad]?.[0];
  if (!domen || r.aktiv === false || r.ad === "8ULDUZ" || !yol.test(r.kanal) ||
      VK.muxalifet([r.ad,r.kanal]) || policy.blockedHosts.some(h=>domen===h || domen.endsWith("."+h))) return [];
  return [Object.freeze({...r,nov:"yt",sayt:"https://"+domen+"/"})];
});
function kanallar() { return rows.slice(); }

// Köhnə /user/ və /c/ ünvanları həmin YouTube kanalının yeni @ad-ına
// yönləndirilə bilər. Başqa hosta, giriş və razılıq səhifələrinə getmə.
async function oxuMetn(url, f, signal, max, hops = 0, saved) {
  signal.throwIfAborted();
  const r = await f(url,{redirect:"manual",signal,headers:{
    "user-agent":"Mozilla/5.0 (compatible; 8ulduz-bot; +https://8ulduz.az/)",
    "accept-language":"en-US,en;q=0.9",
    ...saved?.headers,
  }});
  if (r.status===304 && !r.redirected && saved) {
    await r.body?.cancel?.();
    signal.throwIfAborted();
    return {eyni:true,headers:r.headers};
  }
  if (!r.ok || r.redirected || Number(r.headers?.get("content-length")) > max) {
    await r.body?.cancel?.();
    const wait=r.headers?.get?.("retry-after");
    if (r.status===429 || wait) throw Object.assign(Error("limit"),{wait});
    if ([301,302,303,307,308].includes(r.status) && hops < 2 && !url.startsWith(HOST+"/feeds/")) {
      const u = new URL(r.headers.get("location"),url);
      if (u.origin===HOST && !u.username && !u.password && /^\/(?:@[\w.-]+|channel\/UC[\w-]{22})(?:\/videos)?\/?$/.test(u.pathname))
        return oxuMetn(HOST+u.pathname,f,signal,max,hops+1);
    }
    throw Error([401,403,451].includes(r.status) ? "icaze" : /^[45]\d\d$/.test(r.status) ? String(r.status) : "xeta");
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
  return {s,date:Date.parse(r.headers?.get("date")),headers:hops ? null : r.headers};
}

// ETag eyni kanalın müxtəlif ünvanları arasında da daşınmır.
async function lent(state,key,url,f,signal,max,now,parse) {
  const saved=state[key]?.url===url ? state[key] : undefined;
  const response=await oxuMetn(url,f,signal,max,0,saved);
  const h=response.headers;
  const saxla=h && !/\bno-store\b/i.test(h.get("cache-control")) && h.get("vary")!=="*";
  if (response.eyni) {
    if (!saxla) delete state[key];
    // HTTP Date sorğunun vaxtıdır. Nisbi kart vaxtı birinci cavabda
    // hesablanıb, 304 cavabında təzələnməməlidir.
    return saved.list.filter(x=>Q.tezePenceresinde(now-Date.parse(x.publishedAt))).map(x=>({...x}));
  }
  delete state[key];
  const list=parse(response);
  if (saxla) {
    const etag=h.get("etag"), modified=h.get("last-modified"), headers={};
    if (/^(?:W\/)?"[!#-~]{0,512}"$/.test(etag)) headers["if-none-match"]=etag;
    if (Number.isFinite(Date.parse(modified))) headers["if-modified-since"]=new Date(modified).toUTCString();
    if (Object.keys(headers).length) state[key]={url,headers,list:list.map(x=>({...x}))};
  }
  return list;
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
  const beynelxalq=Q.beynelxalqVideo(row.ad);
  const lang=row.ad==="AnewZ TV"?"en":"az";
  title = title.replace(/\s+/g," ").trim();
  if (!/^[\w-]{11}$/.test(videoId) || !Q.tezePenceresinde(now-date) ||
      (lang==="az" ? !Q.azBasliq(title) : !/[a-z]{3,}/i.test(title)) || VK.muxalifetMetn(title+" "+desc)) return;
  const link = HOST+"/watch?v="+videoId;
  const x = {id:"yt-"+videoId,videoId,nov:"yt",m:"xeber",sahib:false,source:row.ad,lang,
    title,text:title,summary:title,publishedAt:new Date(date).toISOString(),link,sourceUrl:link,kanal:row.kanal,sayt:row.sayt};
  if (Q.proqnoz(x) || (!beynelxalq && Q.azHadise(x)===false) || VM.yayim(x)) return;
  // Standart sosial keçidlər, kanal reklamı və bir neçə xəbər keçidi
  // olan təsvir videonun hansı məqaləyə aid olduğunu sübut etmir.
  const links = new Set((desc.match(/https:\/\/[^\s<>"'…]+/g)||[]).map(l=>meqale(row.ad,l.replace(/[.,;)]+$/,""))).filter(Boolean));
  if (links.size===1) x.meqale = [...links][0];
  pozur ||= require("../topics.cjs").loadApp(require("node:path").resolve(__dirname,"../../..")).policyViolation;
  if (pozur({...x,sourceUrl:x.meqale || x.sayt})) return;
  return x;
}
// Bəzi Atom lentlərində identifikatorun əvvəlindəki UC yazılmır.
const eyniId = (s,id) => ID.test(id) && (s===id || s===id.slice(2));
function atom(s, row, id, now, playlist) {
  const [head,...parts] = s.split(/<entry\b[^>]*>/i);
  const owner=xml(head,"yt:channelId"), feed=xml(head,"id");
  const uploads="UU"+id.slice(2), pid=xml(head,"yt:playlistId");
  const siyahi=playlist && (pid===uploads || feed==="yt:playlist:"+uploads);
  if (!/<feed\b/i.test(head) || !/<\/feed>/i.test(s) || (pid && pid!==uploads) ||
      (feed.startsWith("yt:playlist:") && feed!=="yt:playlist:"+uploads) ||
      (feed.startsWith("yt:channel:") && !eyniId(feed.slice(11),id)) ||
      (owner ? !eyniId(owner,id) : !siyahi && !eyniId(feed.replace(/^yt:channel:/,""),id)) ||
      VK.muxalifet(xml(head,"title"))) throw Error("xeta");
  const list = [];
  for (const part of parts.slice(0,20)) {
    if (!part.includes("</entry>") || !eyniId(xml(part,"yt:channelId"),id)) continue;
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
  let merhele="kanal",state;
  try {
    const m = rows.find(r=>r.ad===row?.ad && r.kanal===row?.kanal && r.sayt===row?.sayt);
    if (!m) throw Error("icaze");
    if (!Number.isFinite(now)) throw Error("xeta");
    if (!sebeke.has(f)) sebeke.set(f,new Map());
    const cache=sebeke.get(f);
    if (!cache.has(m)) cache.set(m,{say:0});
    state=cache.get(m);
    if (now<state.son) {hal("gozle","",state.son);return [];}
    const limit = AbortSignal.timeout(8500);
    const stop = signal ? AbortSignal.any([signal,limit]) : limit;
    const id = await idTap(m,f,now,stop);
    state.ad404=false;
    merhele="lent";
    // 503 və TV-dən kənar 404 üçün növbəti planlı yoxlamada açıq yükləmələr
    // lentinə keçir. İkinci paralel sorğu yoxdur, müəllif yenə yoxlanır.
    if (!yuklemeler.has(f)) yuklemeler.set(f,new Set());
    const kecid=yuklemeler.get(f), playlist=kecid.has(id);
    let list;
    try {
      const q=playlist ? "playlist_id=UU"+id.slice(2) : "channel_id="+id;
      list = await lent(state,playlist?"playlist":"feed",HOST+"/feeds/videos.xml?"+q,f,stop,600000,now,
        ({s})=>atom(s,m,id,now,playlist));
    } catch(e) {
      if (playlist) {
        kecid.delete(id);
        if (e.message==="404") state.ikiLentYox=true;
        throw e;
      }
      // Atom lent GitHub runner-dən 503 verir, yükləmə siyahısı da eyni
      // cavabı alır. Kanalın açıq video səhifəsi işləyir. Yalnız dəqiqəsi
      // bilinən və 10 dəqiqəlik pəncərədə olan kart götürülür.
      if (e.message==="503") {
        merhele="kart";
        list = await lent(state,"kart",HOST+"/channel/"+id+"/videos",f,stop,3200000,now,
          data=>kartlar(data,m,id,now));
      } else {
        if (!m.tv && e.message==="404") kecid.add(id);
        if (!m.tv || e.message!=="404") throw e;
        merhele="kart";
        list = await lent(state,"kart",HOST+"/channel/"+id+"/videos",f,stop,3200000,now,
          data=>kartlar(data,m,id,now));
      }
    }
    const unique = new Map();
    for (const x of list) if (!unique.has(x.id) || unique.get(x.id).publishedAt>x.publishedAt) unique.set(x.id,x);
    state.say=0;
    state.ikiLentYox=false;
    state.itki=0;
    state.son=0;
    hal("ok");
    return [...unique.values()].sort((a,b)=>b.publishedAt.localeCompare(a.publishedAt));
  } catch(e) {
    const kod=["icaze","limit"].includes(e?.message)?e.message:"xeta";
    if (state) state.ad404=merhele==="kanal" && e?.message==="404";
    // Ad, yaxud kanal və yükləmələr birlikdə yoxdursa yarım dəqiqədən
    // bir 404 sorğusu təkrarlama. Redaksiyanın saytı ayrıca oxunur.
    if (state && (state.ad404 || (e?.message==="404" && state.ikiLentYox))) {
      state.itki=Math.min(5,(state.itki||0)+1);
      // İlk üç dövrədə fərqli @ad-lar üçün növbə ilə forHandle işləyə bilər.
      if (!state.ad404 || state.itki>=3)
        state.son=now+Math.min(3600000,300000*2**(state.itki-1));
      state.ikiLentYox=false;
    }
    const sebeb=/^[45]\d\d$/.test(e?.message)?e.message :
      e?.name==="TimeoutError" || e?.name==="AbortError" ? "vaxt" : e?.message==="xeta"?"format":"sebeke";
    if (state && kod==="limit") state.son=fasilə(e.wait,now,state.say++);
    if (state && kod==="icaze") state.son=now+30*60000;
    hal(kod,merhele+"_"+sebeb,state?.son>now ? state.son : undefined);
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
// Rəsmi Data API yalnız açıq lent texniki xəta verəndə işə düşür.
// Hər sorğuda 50-yə qədər təsdiqli kanalın açıq video sayı oxunur.
// Artım yalnız növbə siqnalıdır. Dərc tarixi yenə playlistItems-dən gəlir.
// 30 saniyədə ən çox 2 toplu sorğu. Pleylist üçün hər 2 dəqiqəyə bir
// adi yer, yeni video siqnalına dəqiqədə ən çox 1 əlavə yer ayrılır.
function ehtiyat({env,f=globalThis.fetch,izle=false}) {
  let novbeti=0, access="", son=0, sayVaxt=0, artimVaxt=0, apiFasile=0;
  const sonOxu=new Map(), saylar=new Map(), artim=new Map();
  const adSoruldu=new Map();
  return async (failed,{now,signal,hal,teze=new Set(),olcu=()=>{}})=>{
    // Ayrı dövrənin 1–2 ms tez başlaması tam bir yoxlamanı itirməsin.
    if (signal.aborted || now<apiFasile || (izle ? now+10<sayVaxt : now<novbeti) || !failed.length) return [];
    // Kanalın özündən oxunmuş nömrə də keçərlidir. İstifadəçi adını
    // playlistId kimi işlətmə, vaxtı keçmiş uyğunluğu təkrar qəbul etmə.
    const nomre=r=>{
      if (ID.test(r.kanal)) return r.kanal;
      const k=kes.get(f)?.get(r);
      return k && k.son>now ? k.id : "";
    };
    const aktiv=r=>teze.has(r.ad) && now-(sonOxu.get(r)||0)>=240000;
    const uygun=[...new Set(failed)].filter(r=>rows.includes(r) && ID.test(nomre(r)));
    // Yalnız @ad səhifəsi 404 verəndə YouTube-un rəsmi forHandle
    // sorğusu. Hər dövrədə bir hesab, eyni ad üçün 12 saatda bir.
    const ad=izle && failed.find(r=>rows.includes(r) && /^@/.test(r.kanal) &&
      sebeke.get(f)?.get(r)?.ad404 && !nomre(r) && !(adSoruldu.get(r)>now));
    if (!uygun.length && !ad) return [];
    if (izle) sayVaxt=now+30000;
    if (!env.YOUTUBE_CLIENT_ID || !env.YOUTUBE_CLIENT_SECRET || !env.YOUTUBE_REFRESH_TOKEN) {
      hal("açar"); return [];
    }
    const stop=AbortSignal.any([signal,AbortSignal.timeout(6500)]);
    try {
      if (!access || now>=son) {
        const secure=(url,init)=>{
          if (url!=="https://oauth2.googleapis.com/token") throw Error("url");
          return f(url,{...init,redirect:"error",signal:stop});
        };
        const tok=await require("../youtube.cjs").token(secure,env);
        if (!/(^|\s)https:\/\/www\.googleapis\.com\/auth\/youtube(?:\.readonly|\.force-ssl)?(?:\s|$)/.test(tok.scope)) {
          hal("icaze"); apiFasile=Infinity; return [];
        }
        access=tok.access; son=now+45*60000;
      }
      const api=async(yol,q)=>{
        const r=await f("https://www.googleapis.com/youtube/v3/"+yol+"?"+q,{
          redirect:"error",signal:stop,headers:{authorization:"Bearer "+access}});
        if ([401,403,429].includes(r.status)) {
          // İstifadə həddi açılanda ehtiyat növbəsi özü davam etsin.
          // 401 zamanı köhnə giriş açarı növbəti dövrədə təzələnir.
          const tarix=r.headers?.get?.("retry-after");
          const gozle=r.status===429 && !tarix ? now+3600000 : fasilə(tarix,now,0);
          apiFasile=r.status===403 ? Infinity : Math.max(now+15*60000,gozle);
          if (r.status===401) access="";
          hal("http_"+r.status);
          return;
        }
        if (!r.ok || r.redirected || Number(r.headers?.get("content-length"))>600000) {
          // Bir kanalın yükləmə siyahısı 404 olsa da digər kanallar oxunur.
          if (r.status===404 && yol==="playlistItems") { hal("playlist_404"); return; }
          hal(r.status===404?"http_404":"xeta"); return;
        }
        const data=await r.json();
        if (!stop.aborted && yol==="channels" && q.has("forHandle") && data &&
            !Array.isArray(data) && typeof data==="object" && !Object.keys(data).length) return [];
        if (!Array.isArray(data?.items) || stop.aborted) {hal("format");return;}
        return data.items;
      };
      if (ad) {
        adSoruldu.set(ad,now+12*3600e3);
        const items=await api("channels",new URLSearchParams({part:"snippet",forHandle:ad.kanal,
          maxResults:"1",fields:"items(id,snippet/customUrl)"}));
        if (apiFasile>now || stop.aborted) return [];
        const row=items?.length===1 && items[0];
        if (row && ID.test(row.id) && typeof row.snippet?.customUrl==="string" &&
            row.snippet.customUrl.toLowerCase()===ad.kanal.toLowerCase()) {
          if (!kes.has(f)) kes.set(f,new Map());
          kes.get(f).set(ad,{id:row.id,son:now+12*3600e3});
          sebeke.get(f).get(ad).son=0;
          hal("ad_ok",ad);
          uygun.unshift(ad);
        } else if (items) hal("ad_yox",ad);
        if (!uygun.length) return [];
      }
      if (izle) {
        const ids=[...new Set(uygun.map(nomre))], oxundu=new Set();
        for (const [id,t] of artim) if (!Q.tezePenceresinde(now-t)) artim.delete(id);
        for (let i=0;i<Math.min(100,ids.length);i+=50) {
          const qrup=ids.slice(i,i+50);
          const items=await api("channels",new URLSearchParams({part:"statistics",id:qrup.join(","),
            maxResults:"50",fields:"items(id,statistics/videoCount)"}));
          if (!items) {
            if (apiFasile>now || stop.aborted) return [];
            sayVaxt=now+120000;
            break;
          }
          for (const v of items) {
            const id=v?.id, say=v?.statistics?.videoCount;
            if (!qrup.includes(id) || oxundu.has(id) || typeof say!=="string" || !/^\d{1,14}$/.test(say)) continue;
            const n=Number(say);
            if (saylar.has(id) && n>saylar.get(id)) artim.set(id,now);
            saylar.set(id,n);
            oxundu.add(id);
          }
        }
        olcu(uygun.filter(r=>oxundu.has(nomre(r))),uygun.length,artim.size);
      }
      const yeni=r=>artim.has(nomre(r));
      const m=uygun.sort((a,b)=>Number(yeni(b))-Number(yeni(a)) || Number(aktiv(b))-Number(aktiv(a)) ||
        (sonOxu.get(a)||0)-(sonOxu.get(b)||0)||Number(!!b.tv)-Number(!!a.tv))[0];
      if (now<novbeti && (!yeni(m) || now<artimVaxt)) return [];
      if (yeni(m)) artimVaxt=now+60000;
      novbeti=now+120000;
      sonOxu.set(m,now);
      const id=nomre(m), playlistId="UU"+id.slice(2);
      const q=new URLSearchParams({part:"snippet,contentDetails,status",playlistId,maxResults:"5",
        fields:"items(snippet(playlistId,channelId,videoOwnerChannelId,title,description,resourceId/videoId),contentDetails(videoId,videoPublishedAt),status/privacyStatus)"});
      const items=await api("playlistItems",q);
      if (!items) return [];
      artim.delete(id);
      const list=[];
      for (const a of items.slice(0,5)) {
        const s=a?.snippet,c=a?.contentDetails;
        if (s?.channelId!==id || s.videoOwnerChannelId!==id || s.playlistId!==playlistId ||
            !c?.videoId || s.resourceId?.videoId!==c.videoId || a.status?.privacyStatus!=="public" ||
            typeof s.title!=="string" || !/Z$/.test(c.videoPublishedAt)) continue;
        const x=elan(m,c.videoId,s.title,String(s.description||""),Date.parse(c.videoPublishedAt),now);
        if (x) list.push(x);
      }
      hal("ok",m);
      return list;
    } catch (e) {
      // Dövrənin bitməsi icazə və ya kvota rəddi deyil. Növbəti
      // yoxlamanı saxlamadan mövcud sorğu hədlərini qoru.
      if (stop.aborted || e?.name==="TimeoutError" || e?.name==="AbortError") {
        hal("vaxt");
      } else {
        hal("xeta");
        apiFasile=Math.max(apiFasile,now+15*60000);
      }
      return [];
    }
  };
}
module.exports = {kanallar,oxu,meqaleler,ehtiyat};
