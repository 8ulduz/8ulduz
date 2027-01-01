"use strict";
// Yalnız xəbər saytlarının öz Facebook səhifələri. Graph icazə
// vermədikdə profil HTML-i, pleyer və ya başqa açar sınanmır.
const path = require("node:path");
const Q = require("./qayda.cjs");
const VK = require("../video-kanal.cjs");
const VM = require("../video-menbe.cjs");
const { metaFasile, gosterici } = require("./ig-axin.cjs");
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
  return x?.nov === "fb" && x.sahib === false && (x.lang === "az" || (x.lang==="en" && x.source==="AnewZ TV")) &&
    typeof x.id==="string" && /^fb-[1-9]\d{5,24}$/.test(x.id) &&
    x.link === "https://www.facebook.com/watch/?v="+x.id.slice(3) &&
    x.sourceUrl===x.link && !!tap(x.source,x.kanal,x.sayt);
}
const tesdiqli = x => video(x) && fayl(x.url);
function aday(v,p,m,now,token,meta) {
  if (!NOMRE.test(v?.id) || v.from?.id!==p.id || v.is_crosspost_video ||
      (v.published!==true && !(meta && v.published===undefined)) ||
      !Q.tezePenceresinde(now-Date.parse(v.created_time))) return;
  const raw = [v.title,v.description].filter(t=>typeof t==="string").join("\n\n");
  const beynelxalq=Q.beynelxalqVideo(m.ad);
  const lang=m.ad==="AnewZ TV"?"en":"az";
  // Sətirlər təmizləmədən əvvəl birləşir: siyahı nişanı və ayırıcı sətir silinəndə
  // ayrı maddələr bir cümlə kimi görünməsin.
  const text = Q.butovSetirler(raw).map(x=>VK.metnTemiz(x.s)).filter(Boolean).join("\n\n");
  const muellif = VK.muellifOf(raw,[m.ad,m.kanal]);
  if (raw.includes(token) || (lang==="az" ? !Q.azBasliq(text) : !/[a-z]{3,}/i.test(text)) ||
      VK.muxalifetMetn(raw) || VK.muxalifet(muellif)) return;
  const link = "https://www.facebook.com/watch/?v="+v.id;
  const x = {id:"fb-"+v.id,nov:"fb",m:"xeber",sahib:false,source:m.ad,lang,
    title:Q.menbeSetri(text).basliq.slice(0,300),text,summary:text,publishedAt:new Date(v.created_time).toISOString(),
    link,sourceUrl:link,kanal:m.kanal,sayt:m.sayt,muellif};
  if ((!beynelxalq && Q.azHadise(x)===false) || VM.yayim(x) || Q.proqnoz(x)) return;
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
const idOf = m => m.nomre || m.kanal;
const kodOf = p => /^[1-9]\d{0,7}$/.test(p?.error?.code) ? Number(p.error.code) : 0;
function icazeYox(p) {
  const code=kodOf(p);
  return [10,190,200].includes(code) || (code===100 && (Number(p.error.error_subcode)===33 ||
    /permission|access token|unsupported get request|not authorized|page[ _]public[ _](?:content|metadata)[ _]access|pages_read_(?:engagement|user_content)/i.test(p.error.message)));
}
// Graph bir obyektin mövcud olmamasını da "missing permissions"
// ehtimalı ilə birlikdə bildirir. Yalnız soruşulan ID açıq göstərilirsə
// bu cavab həmin səhifəyə aiddir. Ümumi icazə xətası ayrıca qalır.
function tekObyekt(error,m) {
  const text=String(error?.message || "");
  if (/access token|not authorized|requires? .*permission/i.test(text)) return false;
  const id=text.match(/unsupported get request\.\s*object with id ['"]([a-z\d.]+)['"] does not exist\b/i)?.[1];
  if (id) return id.toLowerCase()===String(idOf(m)).toLowerCase();
  return !/permission/i.test(text) &&
    (Number(error?.error_subcode)===33 || /unsupported get request/i.test(text));
}
// Meta xətasında sorğunun mətni ola bilər. Yalnız əvvəlcədən məlum
// kateqoriyanı qaytar. Konkret bir icazənin verildiyini təxmin etmə.
function imtinaSebebi(imtina,status) {
  const c=kodOf(imtina), e=imtina?.error, msg=String(e?.message||"");
  if (c===190 || status===401) return "token";
  if (/page public content access|page_public_content_access/i.test(msg)) return "public_content_access";
  if (/page public metadata access|page_public_metadata_access/i.test(msg)) return "public_metadata_access";
  if (/pages_read_engagement/i.test(msg)) return "pages_read_engagement";
  if (/pages_read_user_content/i.test(msg)) return "pages_read_user_content";
  if (c===100 && Number(e?.error_subcode)===33) return "obyekt_100_33";
  if (c===100 && /unsupported get request/i.test(msg)) return "obyekt_100";
  return [10,100,200].includes(c) ? "graph_"+c : "http_403";
}
function sehifeOxu(m,p,now,token,meta,hal) {
  if (p?.error || !Array.isArray(p?.videos?.data)) {
    hal(kodOf(p) ? "graph_"+kodOf(p) : "format");
    return [];
  }
  if (!sehife(m,p)) { hal("sayt"); return []; }
  const items=p.videos.data.slice(0,5).map(v=>aday(v,p,m,now,token,meta)).filter(Boolean);
  hal(meta ? "meta" : "ok");
  return items;
}
// ids sorğusunda cavabın sırası mənbəni göstərmir. Adla soruşulan
// səhifə rəqəmli açarla gəlsə də həm açarı, həm username-i yoxla.
function cavab(m,j) {
  const id=idOf(m);
  if (Object.hasOwn(j,id)) return j[id];
  if (NOMRE.test(id)) return;
  return Object.entries(j).find(([k,v])=>(k.toLowerCase()===id.toLowerCase() || (NOMRE.test(k) && v?.id===k)) &&
    typeof v?.username==="string" && v.username.toLowerCase()===id.toLowerCase())?.[1];
}
async function sorgu(rows,{f=globalThis.fetch,now=Date.now(),signal,env=process.env,hal=()=>{},diaqnoz=()=>{}},birge) {
  const bos = kod => { for (const m of rows) hal(m,kod); return []; };
  // Ayrıca oxu icazəsi varsa yalnız elanı və mənbəni soruş.
  // İmtinadan sonra paylaşım açarı ilə yenidən cəhd edilməsin.
  const token=env.FB_SOURCE_TOKEN || env.FB_PAGE_TOKEN;
  if (!token) return bos("acar");
  if (signal?.aborted || !Number.isFinite(now)) return [];
  const etibarli=new Map();
  for (const row of rows) {
    const m=tap(row?.ad,row?.kanal,row?.sayt);
    if (!m || row.aktiv===false) { hal(row,"sayt"); continue; }
    etibarli.set(idOf(m),m);
  }
  rows=[...etibarli.values()];
  if (!rows.length) return [];
  // Eyni prosesdə adi və toplu sorğular ortaq fasiləyə tabedir.
  const rejim=fasile.get(f) || {sonra:0,meta:false,sira:0};
  if (now < rejim.sonra || rejim.gedir || metaFasile(f,now)) return bos("gozle");
  const aciq=m=>!(rejim.bagli?.get(idOf(m))>now);
  const dayan = (ms,kod)=>{rejim.sonra=now+ms;return bos(kod);};
  const tekNovbe = () => { rejim.tekSonra=now+3600e3; delete rejim.yuk; };
  if (birge && now<rejim.tekSonra) {
    let m;
    for (let i=0;i<rows.length;i++) {
      const s=rows[rejim.sira++ % rows.length];
      if (aciq(s)) {m=s;break;}
    }
    if (!m) return bos("gozle");
    for (const row of rows) if (row!==m) hal(row,"gozle");
    rows=[m];
    birge=false;
  } else if (rejim.bagli) {
    for (const row of rows) if (!aciq(row)) hal(row,"gozle");
    rows=rows.filter(aciq);
    if (!rows.length) return [];
  }
  rejim.gedir=true;
  rejim.sonra=now+(birge ? 30000 : ARALIQ);
  fasile.set(f,rejim);
  const ver=/^v\d{1,2}\.\d$/.test(env.FB_GRAPH_VERSION) ? env.FB_GRAPH_VERSION : "v27.0";
  const url = new URL("https://graph.facebook.com/"+ver+"/"+(birge ? "" : idOf(rows[0])));
  // Bir GET, əlavə batch alt-sorğuları, səhifələmə və dərhal təkrar yoxdur.
  if (birge) url.searchParams.set("ids",rows.map(idOf).join(","));
  const since = Math.floor(now/1000)-Q.TEZE_MAX_SAN;
  const meta=!!env.FB_SOURCE_TOKEN || rejim.meta;
  const fields=meta ? "id,created_time,from{id},description" :
    "id,created_time,from{id},published,is_crosspost_video,title,description,source";
  url.searchParams.set("fields","id,name,username,website,videos.limit(5).since("+since+"){"+fields+"}");
  const deadline=AbortSignal.timeout(6500);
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
    // İcazə və yük əlamətləri cavabın bir hissəsində də olsa,
    // bütün oxunuş dayanır. Graph xəta mətni jurnala yazılmır.
    const kodlar=[p];
    if (birge && p && typeof p==="object") {
      for (const seh of Object.values(p)) {
        if (seh?.error) kodlar.push(seh);
        if (seh?.videos?.error) kodlar.push(seh.videos);
      }
    }
    const code=kodOf(p);
    const imtina=kodlar.find(icazeYox);
    if (imtina || [401,403].includes(r.status)) {
      // Yalnız məhdud sayda məlum kod. Mətn, səhifə adı və açar yazılmır.
      diaqnoz(imtinaSebebi(imtina,r.status));
    }
    const headers=["x-app-usage","x-page-usage"].map(k=>r.headers?.get?.(k));
    const yuk=gosterici(r);
    const limit=r.status===429 || kodlar.some(j=>[4,17,32,613].includes(kodOf(j))) || yuk>=VK.YUK_HEDD;
    if (limit) {
      // İki oxucu yalnız fasilənin sonunu paylaşır. FB səhifə
      // icazəsinin olmaması Instagram-ı dayandırmır.
      const retry=r.headers?.get?.("retry-after");
      const vaxt=Number(retry)>0 ? Number(retry)*1000 : Math.max(0,(Date.parse(retry)||0)-now);
      const ara=Math.max(VK.YUK_DEQ*60e3,vaxt);
      metaFasile(f,now,now+ara);
      if ([401,403].includes(r.status) || kodlar.some(icazeYox)) return dayan(Math.max(3600e3,ara),"icaze");
      return dayan(ara,"limit");
    }
    // Tək səhifə tapılmayanda ona bir saat qayıtma. Ortaq icazə,
    // istifadə həddi və toplu sorğudakı rədd bütün növbəyə aiddir.
    if (!birge && r.status===400 && code===100 && imtina && tekObyekt(p.error,rows[0])) {
      (rejim.bagli ||= new Map()).set(idOf(rows[0]),now+3600e3);
      return dayan(ARALIQ,"icaze");
    }
    if ([401,403].includes(r.status) || imtina) return dayan(3600e3,"icaze");
    if (birge && (code===803 || (code===100 && /\bids?\b|username|numeric/i.test(p.error.message)))) {
      tekNovbe();
      return dayan(ARALIQ,"graph_"+code);
    }
    // Sahə dəstəklənmirsə, növbəti dəqiqədə yalnız xəbərin izini axtar.
    if (code===100 && !meta && (r.status===400 || r.ok)) {
      rejim.meta=true;
      return dayan(ARALIQ,"graph_100");
    }
    if (code) return dayan(5*60e3,"graph_"+code);
    if (!r.ok && /^[45]\d\d$/.test(r.status)) return dayan(5*60e3,"http_"+r.status);
    if (!r.ok || !p || p.error || typeof p!=="object" || Array.isArray(p) || (!birge && !Array.isArray(p.videos?.data)))
      return dayan(5*60e3,"format");
    if (!birge) return sehifeOxu(rows[0],p,now,token,meta,k=>hal(rows[0],k));
    // Meta yüklənməni ayrıca hesablaya bilər. Ölçü yoxdursa və ya
    // bir dövrədə yük sürətlə artırsa, adi dəqiqəlik növbəni saxla.
    const cavablar=rows.map(m=>[m,cavab(m,p)]);
    const adlar=cavablar.filter(([m])=>!NOMRE.test(idOf(m)));
    const adsiz=adlar.length && !adlar.some(([,data])=>data?.id);
    const olculdu=headers.some(h=>{
      try {
        const j=JSON.parse(h);
        return ["call_count","total_time","total_cputime"].some(k=>Number.isFinite(j?.[k]));
      } catch { return false; }
    });
    if (!olculdu || adsiz || (rejim.yuk != null && yuk-rejim.yuk>=2) || kodlar.some(j=>kodOf(j)===803)) {
      tekNovbe();
      rejim.sonra=now+ARALIQ;
    } else rejim.yuk=yuk;
    const items=new Map();
    for (const [m,data] of cavablar) {
      try {
        for (const x of sehifeOxu(m,data,now,token,meta,k=>hal(m,k))) items.set(x.id,x);
      } catch { hal(m,"xeta"); }
    }
    return [...items.values()];
  } catch { return bos(signal?.aborted || deadline.aborted ? "vaxt" : alindi ? "xeta" : "sebeke"); }
  finally { rejim.gedir=false; }
}
function oxu(row,opts={}) {
  return sorgu([row],{...opts,hal:(_,k)=>opts.hal?.(k)},false);
}
function oxuHamisi(list,opts={}) {
  return sorgu(list,opts,true);
}
module.exports={kanallar,oxu,oxuHamisi,tesdiqli,meqaleler};
