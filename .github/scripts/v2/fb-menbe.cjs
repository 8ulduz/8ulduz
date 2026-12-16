"use strict";
// Yalnız xəbər saytlarının öz Facebook səhifələri. Graph icazə
// vermədikdə profil HTML-i, pleyer və ya başqa açar sınanmır.
const path = require("node:path");
const Q = require("./qayda.cjs");
const VK = require("../video-kanal.cjs");
const VM = require("../video-menbe.cjs");
const NOMRE = /^[1-9]\d{5,24}$/;
const ARALIQ = 60e3;
const fasile = new WeakMap();
let siyahi, pozur;
function unvan(s) {
  if (typeof s !== "string" || !s.startsWith("https://") || /[\s\\]/.test(s)) return null;
  try {
    const u = new URL(s);
    if (u.username || u.password || u.port || u.hash || u.searchParams.has("access_token")) return null;
    return u;
  } catch { return null; }
}
function ozSayti(ad,s) {
  const u = unvan(s), p = VK.qayda();
  const host = a => u.hostname === a || u.hostname.endsWith("."+a);
  return !!u && p.azSources[ad]?.some(host) && !p.blockedHosts.some(host);
}
function kanallar() {
  if (!siyahi) {
    const rows = require("../../video-yerli-fb.json").facebook;
    siyahi = rows.filter(m=>m.aktiv !== false && m.ad !== "8ULDUZ" &&
      /^[a-z0-9][a-z0-9.]{2,49}$/i.test(m.kanal) && (m.nomre == null || NOMRE.test(m.nomre)) &&
      ozSayti(m.ad,m.sayt) && !VK.muxalifet([m.ad,m.kanal])).map(m=>Object.freeze({...m,nov:"fb"}));
  }
  return siyahi.slice();
}
const tap = (ad,kanal,sayt) => kanallar().find(m=>m.ad===ad && m.kanal===kanal && m.sayt===sayt);
function sehife(m,p) {
  if (!NOMRE.test(p?.id) || VK.muxalifet([p.name,p.username])) return false;
  const id = m.nomre || (NOMRE.test(m.kanal) && m.kanal);
  if (id ? id !== p.id : p.username?.toLowerCase() !== m.kanal.toLowerCase()) return false;
  // Saytın göstərdiyi hesab bağlı saytını dəyişibsə, onu işlətmə.
  if (p.website) return String(p.website).split(/[\s,;]+/).some(s=>
    ozSayti(m.ad,/^https?:\/\//i.test(s) ? s.replace(/^http:/i,"https:") : "https://"+s));
  return VK.bizimdir({kanal:m.kanal,ad:p.name,tesvir:""},{...m,domen:new URL(m.sayt).hostname.replace(/^www\./,"")});
}
function fayl(url) {
  const u = unvan(url);
  return !!u && /^(?:[a-z0-9-]+\.)+fbcdn\.net$/.test(u.hostname) &&
    /\.mp4$/i.test(u.pathname) && !VM.REKLAM.test(u.pathname);
}
function meqale(m,s) {
  const u = unvan(s);
  return !!u && ozSayti(m.ad,s) && !VM.REKLAM.test(u.pathname) &&
    !/\.(?:mp4|mov|m4v|webm|m3u8|pdf|png|jpg)$/i.test(u.pathname) &&
    /[\p{L}\d][\p{L}\d_-]{4,}/u.test(u.pathname);
}
function video(x) {
  return x?.nov === "fb" && x.sahib === false && x.lang === "az" &&
    typeof x.id==="string" && /^fb-[1-9]\d{5,24}$/.test(x.id) &&
    x.link === "https://www.facebook.com/watch/?v="+x.id.slice(3) &&
    x.sourceUrl===x.link && !!tap(x.source,x.kanal,x.sayt);
}
const tesdiqli = x => video(x) && fayl(x.url);
function aday(v,p,m,now,token,meta) {
  if (!NOMRE.test(v?.id) || v.from?.id!==p.id || v.is_crosspost_video ||
      (v.published!==true && !(meta && v.published===undefined)) ||
      !Q.tezePenceresinde(now-Date.parse(v.created_time))) return;
  const raw = [v.title,v.description].filter(t=>typeof t==="string").join("\n");
  const text = VK.metnTemiz(raw);
  const muellif = VK.muellifOf(raw,[m.ad,m.kanal]);
  if (raw.includes(token) || !Q.azBasliq(text) ||
      VK.muxalifetMetn(raw) || VK.muxalifet(muellif)) return;
  const link = "https://www.facebook.com/watch/?v="+v.id;
  const x = {id:"fb-"+v.id,nov:"fb",m:"xeber",sahib:false,source:m.ad,lang:"az",
    title:text.split("\n")[0].slice(0,300),text,summary:text,publishedAt:new Date(v.created_time).toISOString(),
    link,sourceUrl:link,kanal:m.kanal,sayt:m.sayt,muellif};
  if (Q.azHadise(x)===false || VM.yayim(x) || Q.proqnoz(x)) return;
  const urls = (raw.match(/https:\/\/[^\s<>"']+/gi) || []).map(u=>u.replace(/[).,;]+$/,""));
  const articles = [...new Set(urls.filter(u=>meqale(m,u)))];
  const article = articles.length===1 ? articles[0] : "";
  pozur ||= require("../topics.cjs").loadApp(path.resolve(__dirname,"../../..")).policyViolation;
  if (pozur({...x,sourceUrl:article || m.sayt})) return;
  if (article) x.meqale=article;
  // İcazəli video sahəsi yoxdursa yalnız öz xəbər səhifəsindəki
  // orijinal fayl ümumi sayt yoxlamalarından keçə bilər.
  if (!meta && v.source) {
    if (!fayl(v.source) || v.source.includes(token)) return;
    x.url=v.source;
  }
  return x;
}
function meqaleler(items,rss=[]) {
  const rows=[];
  for (const x of items) {
    if (!video(x) || x.url) continue;
    const m=tap(x.source,x.kanal,x.sayt);
    const a=rss.find(r=>r?.source===x.source && r.lang==="az" && r.category!=="dunya" &&
      meqale(m,r.sourceUrl) && (x.meqale ? x.meqale===r.sourceUrl : Q.eyniBasliq(x.title,r.title)));
    if (a) {
      const t=Math.min(Date.parse(x.publishedAt),Date.parse(a.publishedAt));
      if (Number.isFinite(t)) rows.push({...a,video:true,publishedAt:new Date(t).toISOString()});
    } else if (meqale(m,x.meqale)) rows.push({id:x.id,source:m.ad,title:x.title,summary:x.summary,
      sourceUrl:x.meqale,lang:"az",video:true,publishedAt:x.publishedAt});
  }
  return rows;
}
async function oxu(row,{f=globalThis.fetch,now=Date.now(),signal,env=process.env,hal=()=>{}}={}) {
  const bos = kod => { hal(kod); return []; };
  const token=env.FB_PAGE_TOKEN;
  if (!token) return bos("acar");
  if (signal?.aborted || !Number.isFinite(now)) return [];
  const m=tap(row?.ad,row?.kanal,row?.sayt);
  if (!m) return bos("sayt");
  // Bir işçinin bütün səhifələrinə ortaqdır. Dərc və Instagram
  // axtarışı eyni Meta həddinə düşür. İcazə rəddində saatda bir sınaq.
  const rejim=fasile.get(f) || {sonra:0,meta:false};
  if (now < rejim.sonra) return bos("gozle");
  const dayan = (ms,kod)=>{rejim.sonra=now+ms;return bos(kod);};
  rejim.sonra=now+ARALIQ;
  fasile.set(f,rejim);
  const ver=/^v\d{1,2}\.\d$/.test(env.FB_GRAPH_VERSION) ? env.FB_GRAPH_VERSION : "v27.0";
  const url = new URL("https://graph.facebook.com/"+ver+"/"+(m.nomre || m.kanal));
  const since = Math.floor(now/1000)-Q.TEZE_MAX_SAN;
  const fields=rejim.meta ? "id,created_time,from{id},description" :
    "id,created_time,from{id},published,is_crosspost_video,title,description,source";
  url.searchParams.set("fields","id,name,username,website,videos.limit(5).since("+since+"){"+fields+"}");
  const deadline=AbortSignal.timeout(3000);
  let alindi=false;
  try {
    const r=await f(url.href,{redirect:"error",headers:{Authorization:"Bearer "+token},
      signal:signal ? AbortSignal.any([signal,deadline]) : deadline});
    if (!r) return bos("sebeke");
    if (r.redirected || (r.status>=300 && r.status<400)) return bos("yon");
    if (signal?.aborted || deadline.aborted) return bos("vaxt");
    const p=await r.json().catch(()=>null);
    if (signal?.aborted || deadline.aborted) return bos("vaxt");
    alindi=true;
    // Graph xəta mətni açar və sorğu ünvanı saxlaya bilər. Yalnız rəqəmli kod çıxır.
    const code=/^[1-9]\d{0,7}$/.test(p?.error?.code) ? Number(p.error.code) : 0;
    if ([401,403].includes(r.status) || [10,190,200].includes(code) ||
        (code===100 && (Number(p.error.error_subcode)===33 ||
          /permission|access token|unsupported get request|not authorized/i.test(p.error.message))))
      return dayan(3600e3,"icaze");
    if (r.status===429 || [4,17,32,613].includes(code) ||
        ["x-app-usage","x-page-usage"].some(k=>VK.yukOf(r.headers?.get?.(k))>=VK.YUK_HEDD))
      return dayan(VK.YUK_DEQ*60e3,"limit");
    // Sahə dəstəklənmirsə, növbəti dəqiqədə yalnız xəbərin izini axtar.
    // Bu rejimdə fayl götürülmür, redaksiyanın öz saytı ayrıca yoxlanır.
    if (code===100 && !rejim.meta && (r.status===400 || r.ok)) {
      rejim.meta=true;
      return bos("graph_100");
    }
    if (code) return dayan(5*60e3,"graph_"+code);
    if (!r.ok && /^[45]\d\d$/.test(r.status)) return dayan(5*60e3,"http_"+r.status);
    if (!r.ok || p?.error || !Array.isArray(p?.videos?.data)) return dayan(5*60e3,"format");
    if (!sehife(m,p)) return bos("sayt");
    const items=p.videos.data.slice(0,5).map(v=>aday(v,p,m,now,token,rejim.meta)).filter(Boolean);
    hal(rejim.meta ? "meta" : "ok");
    return items;
  } catch { return bos(signal?.aborted || deadline.aborted ? "vaxt" : alindi ? "xeta" : "sebeke"); }
}
module.exports={kanallar,oxu,tesdiqli,meqaleler};
