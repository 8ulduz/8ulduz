"use strict";
// İtmiş dərc cavabını yalnız öz hesabımızdakı hazır videodan bərpa et.
// Bu modulun dərc sorğusu, yeni icazə vermək və ya cəhdi açmaq yolu yoxdur.
const Q = require("./qayda.cjs"), C = require("./catdir.cjs");
const Meta = require("./qebz-meta.cjs");
const {createHash} = require("node:crypto");
const GUN=86400e3, DEQ=60000;
const hesablar=["telegram","instagram","facebook","youtube"];
const duz = text => String(text || "").normalize("NFC").replace(/\r\n?/g,"\n")
  .split("\n").map(s=>s.trim().replace(/[ \t\u00a0]+/g," ")).filter(Boolean).join("\n");
const iz = s=>createHash("sha256").update(duz(s)).digest("hex");
function izler(x) {
  const value={};
  for (const net of ["facebook","instagram"]) {
    const hash=Meta.iz(net,x);
    if (hash) value[net]=hash;
  }
  if (x.sahib) {
    const cap=require("./kanal.cjs").kanalYazisi(x);
    if (cap) value.telegram=iz(cap);
  }
  return value;
}
function yoxla(ok) {
  if (!ok) throw Error("Hesabın dərc siyahısı təsdiqlənmədi");
}
async function telegram({env,fetch:f,since,state,now,metadata}) {
  const ad=require("./kanal.cjs").KANAL.slice(1), chat=String(env.TELEGRAM_CHAT||"").trim();
  const VK=require("../video-kanal.cjs"), signal=AbortSignal.timeout(18000);
  const get=url=>f(url,{method:"GET",redirect:"error",signal});
  // Rəqəmlə göstərilən kanalı da əvvəl məhz açıq hesabla tutuşdur.
  if (chat.toLowerCase()!=="@"+ad) {
    yoxla(/^-100\d{6,}$/.test(chat) && env.TELEGRAM_BOT_TOKEN);
    const r=await get("https://api.telegram.org/bot"+env.TELEGRAM_BOT_TOKEN+"/getChat?chat_id="+chat);
    const j=r.ok && await r.json();
    yoxla(j?.ok && j.result?.type==="channel" && String(j.result.id)===chat &&
      j.result.username?.toLowerCase()===ad);
  }
  const rows=[], sira=new Map();
  let before=Infinity, son=Infinity, yoxlanan=0;
  for (let i=0;i<10;i++) {
    const r=await get("https://t.me/s/"+ad+(i ? "?before="+before : ""));
    yoxla(r.ok);
    const data=VK.tgKanal(await r.text(),{qebz:true});
    yoxla(data.kanal.toLowerCase()===ad && data.postlar.length);
    let min=before;
    for (const p of data.postlar) {
      yoxla(p.kanal.toLowerCase()===ad && Number(p.id)>0 && p.at>0);
      min=Math.min(min,Number(p.id));
      son=Math.min(son,p.at);
      const metn=duz(p.text);
      const row={net:"telegram",id:p.id,t:p.at,title:metn.split("\n")[0],iz:iz(metn)};
      const media=!!(p.video || p.dur>0 || p.media), once=sira.get(p.id);
      if (once) {
        yoxla(once.t===row.t && once.iz===row.iz && once.media===media && !p.deyisib && !p.fwd);
        continue;
      }
      sira.set(p.id,{...row,media,subhe:!!(p.fwd || p.deyisib || !metn)});
      if (p.fwd || !p.text || p.at<since) continue;
      if (!p.video && !(p.dur>0)) {
        // «Media is too big» video olduğunu sübut etmir. Faylı
        // endirmədən yalnız uyğun ola biləcək postun özünü soruş.
        if (!state?.posted.some(a=>gozleyir(a,"telegram",now) && vaxt("telegram",a,row) &&
            metnUygun("telegram",a,row))) continue;
        const info=++yoxlanan<=3 && await (metadata || require("./tg-api.cjs").qebz)(p.id,{env}).catch(()=>null);
        if (info?.id!==p.id || info.t!==p.at || duz(info.text)!==metn) row.namelum=true;
      }
      rows.push(row);
    }
    if (son<since || min===1) return {rows,ilk:since,sira};
    if (min>=before) break;
    before=min;
  }
  // Yalnız oxunmuş aralıq üzrə müsbət nəticə qəbul edilir.
  return {rows,ilk:son,sira};
}
async function youtube({env,fetch:f,since}) {
  const Y=require("../youtube.cjs");
  const signal=AbortSignal.timeout(18000);
  const sor=(u,o)=>f(u,{...o,signal,redirect:"error"});
  const {access}=await Y.token(sor,env), ch=await Y.channel(sor,access);
  yoxla(!ch.error && ch.id && ch.uploads && Array.isArray(ch.items));
  const ids=ch.items.filter(v=>v.t>=since && /^[\w-]{11}$/.test(v.id)).map(v=>v.id);
  if (!ids.length) return {rows:[],ilk:since};
  const r=await sor("https://www.googleapis.com/youtube/v3/videos?"+new URLSearchParams({
    part:"status,snippet",id:ids.join(",")
  }),{headers:{authorization:"Bearer "+access}});
  const j=r.ok && await r.json();
  yoxla(Array.isArray(j?.items) && !j.error);
  const rows=j.items.filter(v=>ids.includes(v.id) && v.snippet?.channelId===ch.id &&
    v.status?.privacyStatus==="public" && v.status.uploadStatus==="processed")
    .map(v=>({net:"youtube",id:v.id,t:Date.parse(v.snippet.publishedAt),title:duz(v.snippet.title)}));
  return {rows,ilk:since};
}
async function oxu(net,d) {
  if (net==="telegram") return telegram(d);
  if (net==="youtube") return youtube(d);
  return {rows:await Meta.oxu(net,d),ilk:d.since};
}
function metnUygun(net,p,r) {
  if (r.net!==net || !p.title || !r.title) return false;
  if (net==="instagram" || net==="facebook") return Meta.uygun(net,p,r);
  if (net==="youtube") return /^[\w-]{11}$/.test(r.id) &&
    p.title.length<100 && Q.deqiqBasliq(p.title,p.title) && require("../youtube.cjs").titleOf(p)===r.title;
  if (net!=="telegram" || !/^[1-9]\d{0,9}$/.test(r.id)) return false;
  if (p.qebzIz?.telegram) return p.qebzIz.telegram===r.iz;
  return p.title.length<180 && Q.deqiqBasliq(p.title,p.title) && duz(Q.linksiz(p.title))===r.title;
}
const basla=p=>p.t*1000;
const son=(net,p)=>Math.max(basla(p),p.cehdVaxt?.[net]||0)+
  (p.pay==="sahib" ? Q.PROSES_SAHIB_MS : Q.PROSES_XEBER_MS);
const vaxt=(net,p,r)=>Number.isSafeInteger(r.t) && basla(p)<=r.t && r.t<=son(net,p);
const dercId=(p,n)=>p.metaId?.[n] || p.dercId?.[n];
// Limit bitəndə başqa hesabın gecikmiş qəbzi ümumi bitdi vaxtını
// dəyişir. Yalnız həmin qəbzlə sübut olunan uzanmanı kənarlaşdır.
// Naməlum bağlanma vaxtında əvvəlki geniş aralıq qüvvədə qalır.
function kanalSon(p) {
  const vaxt=son("telegram",p);
  if (p.bitdi>vaxt && p.nets?.some(n=>n!=="telegram" &&
      p.cehdVaxt?.[n]>vaxt && p.vaxt?.[n]===p.bitdi)) return vaxt;
  return Math.max(vaxt,p.bitdi||0);
}
// Kanalda görünməmək dərc sorğusunun getmədiyini sübut etmir.
// Yalnız iki tam, eyni oxunuşdan sonra araşdırmanı bağla. Dərcə
// icazə, derceCatmadi və qəbul edilmiş hesabların siyahısı dəyişmir.
function kanalAraligi(p,sira,tarix,now) {
  if (!sira?.size || !p.title || p.title.length>=180 || dercId(p,"telegram")) return "";
  // Qısa başlıq təkbaşına heç bir qəbzi sübut etmir. Bu halda aralıqdakı
  // hər video başqa göndərişə məhz kanal nömrəsi ilə bağlı olmalıdır.
  const qisa=!Q.deqiqBasliq(p.title,p.title);
  const ad=s=>duz(Q.linksiz(s)).toLocaleLowerCase("az").replace(/[^\p{L}\p{N}]+/gu," ").trim();
  if (qisa && !ad(p.title)) return "";
  const ilk=basla(p), bitdi=kanalSon(p);
  if (now<bitdi+10*DEQ) return "";
  const posts=[...sira.values()].sort((a,b)=>Number(a.id)-Number(b.id));
  if (posts.some((r,i)=>!/^[1-9]\d{0,9}$/.test(r.id) || r.t>now || (i && r.t<posts[i-1].t))) return "";
  const a=posts.findLastIndex(r=>r.t<ilk), b=posts.findIndex(r=>r.t>bitdi);
  if (a<0 || b<=a || Number(posts[b].id)-Number(posts[a].id)!==b-a) return "";
  for (const r of posts.slice(a+1,b)) {
    if (r.subhe || !r.title || Q.deqiqBasliq(p.title,r.title) || metnUygun("telegram",p,r)) return "";
    if (qisa && ad(r.title)===ad(p.title)) return "";
    if (!r.media) continue;
    // Başqa videonu yalnız həmin hesabın ayrıca qəbzi tanıda bilər.
    const diger=tarix.filter(q=>q!==p && q.hash && q.hash!==p.hash && q.nets?.includes("telegram") &&
      (dercId(q,"telegram") ? dercId(q,"telegram")===r.id :
        !qisa && Math.abs(q.vaxt?.telegram-r.t)<=120000 && metnUygun("telegram",q,r)));
    if (diger.length!==1) return "";
  }
  return iz(JSON.stringify(posts.slice(a,b+1).map(r=>[r.id,r.t,r.iz,r.media])));
}
function gozleyir(p,net,now) {
  const t=p.cehdVaxt?.[net];
  return p.id && p.hash && p.title && !p.proses && Number.isSafeInteger(t) && t>0 &&
    t<=now-30000 && basla(p)>now-GUN && basla(p)<=now && !p.nets?.includes(net) &&
    !Q.dercsiz(p,net) && (net!=="telegram" || p.pay==="sahib");
}
function vaxtidir(p,n,now) {
  if (!gozleyir(p,n,now)) return false;
  const a=p.qebzYoxla?.[n];
  if (!a || a.cehd!==p.cehdVaxt[n]) return true;
  if (n==="telegram" && a.hal==="kanalda_yox") return false;
  if (n==="telegram" && (a.araliq || !a.kanalBaxisi ||
      (a.kanalSon!==kanalSon(p) && kanalSon(p)<p.bitdi) ||
      (a.hal==="oxunmadi" && a.oxuCehd<3))) return now-a.t>=3*DEQ;
  return now-a.t >= DEQ*(a.say<2 ? 3 : a.say<4 ? 10 : 30);
}
// Hər iki istiqamətdə tək uyğunluq lazımdır. Bir ictimai nömrə iki
// rezervə yazılmır. Tapılmaması heç vaxt göndəriş icazəsi vermir.
function tutusdur(yer,remote,net,list,data,now,yaz) {
  let say=0,tapildi=0,baglandi=0;
  const tarix=remote && [...(remote.evvel || []),...remote.posted];
  for (const a of list) {
    const eyni=p=>p.id===a.id && p.t===a.t && p.hash===a.hash && p.rezIz===a.rezIz &&
      p.title===a.title && p.cehdVaxt?.[net]===a.cehd && gozleyir(p,net,now);
    const p=yer.posted.find(eyni);
    if (!p || (tarix && !tarix.some(eyni))) continue;
    const evvel=p.qebzYoxla?.[net];
    if (evvel?.t>=now) continue;
    let hal="oxunmadi", araliq="";
    if (data) {
      hal="natamam";
      if (basla(p)>=data.ilk) {
        const rows=data.rows.filter(r=>r.t<=now && vaxt(net,p,r) && metnUygun(net,p,r));
        hal=rows.length ? "ziddiyyet" : "tapilmadi";
        if (!rows.length && net==="telegram") {
          araliq=kanalAraligi(p,data.sira,yer.posted,now);
          if (araliq && evvel?.cehd===a.cehd && evvel.araliq===araliq &&
              evvel.hal==="tapilmadi" && now-evvel.t>=3*DEQ) {
            hal="kanalda_yox";
            baglandi++;
          }
        }
        if (rows.some(r=>r.namelum)) hal="natamam";
        else if (rows.length===1) {
          const r=rows[0];
          const basqa=yer.posted.some(q=>q!==p && (dercId(q,net)===r.id ||
            (vaxt(net,q,r) && (q.title===p.title || q.hash===p.hash || metnUygun(net,q,r)))));
          if (!basqa && (!dercId(p,net) || dercId(p,net)===r.id)) {
            yaz(p,r.id,r.t); hal="tapildi"; tapildi++;
          }
        }
      }
    }
    (p.qebzYoxla ||= {})[net]={t:now,cehd:a.cehd,hal,say:evvel?.cehd===a.cehd ? evvel.say+1 : 1,
      ...(net==="telegram" && {kanalBaxisi:true,kanalSon:kanalSon(p),oxuCehd:data ? 0 : (evvel?.oxuCehd||0)+1}),...(araliq && {araliq})};
    say++;
  }
  return {say,tapildi,...(baglandi && {baglandi})};
}
const plan=new WeakMap();
function izle(state,{env,fetch:f=globalThis.fetch,now=Date.now(),log=()=>{}}) {
  if (env.VIDEO_V2_CANLI!=="1") return;
  let sonlar=plan.get(state);
  if (!sonlar) { sonlar={}; plan.set(state,sonlar); }
  for (const net of hesablar) {
    if (now<sonlar[net] || (net==="youtube" && (state.fasileSon?.youtube>now || !env.YOUTUBE_REFRESH_TOKEN)) ||
        (net==="telegram" && !env.TELEGRAM_CHAT) || (["facebook","instagram"].includes(net) && !env.FB_PAGE_TOKEN)) continue;
    const list=state.posted.filter(p=>vaxtidir(p,net,now)).map(p=>({
      id:p.id,t:p.t,hash:p.hash,title:p.title,rezIz:p.rezIz,cehd:p.cehdVaxt[net]
    }));
    if (!list.length) continue;
    sonlar[net]=now+DEQ;
    C.fon(state,"qebz-"+net,async()=>{
      const since=Math.min(...list.map(basla));
      const data=await oxu(net,{env,fetch:f,now,since,state}).catch(()=>null);
      const cavab=await require("./hal.cjs").qebzleriYaz(state,env,f,net,
        (yer,remote,yaz)=>tutusdur(yer,remote,net,list,data,now,yaz));
      if (cavab?.say) log("v2 post: "+net+" — qəbz yoxlaması "+cavab.say+
        ", bərpa "+cavab.tapildi+(cavab.baglandi ? ", kanalda yoxdur "+cavab.baglandi : "")+
        (data ? "" : ", siyahı alınmadı"));
    },log);
  }
}
module.exports={izle,izler,oxu,tutusdur,vaxtidir};
