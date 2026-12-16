"use strict";
// Bu iş yalnız video demonunda işləyir. Saytın yenilənməsi, sahib əmri
// və montaj heç bir kanalın şəbəkə cavabını gözləmir.
const Q = require("./qayda.cjs");
const VK = require("../video-kanal.cjs");
const TV = require("./tv-menbe.cjs"), YT = require("./yt-menbe.cjs"), FB = require("./fb-menbe.cjs");
const TG = require("../../video-yerli-tg.json").telegram.filter(m => {
  const p=VK.qayda();
  return m.aktiv!==false && /^[a-z][a-z0-9_]{4,31}$/i.test(m.kanal) && !!m.basliq &&
    p.azSources[m.ad]?.some(h=>m.sayt==="https://"+h+"/" && !p.blockedHosts.some(b=>h===b || h.endsWith("."+b))) &&
    !VK.muxalifet([m.ad,m.kanal,m.basliq]);
});
function telegram(list) {
  const varIdi = new Set(list.map(m=>m.kanal.toLowerCase()));
  return [...list,...TG.filter(m=>!varIdi.has(m.kanal.toLowerCase()))];
}
const teze = (x,now) => x?.id && Q.tezePenceresinde(now-Date.parse(x.publishedAt));
function izle({f=globalThis.fetch,env={},indi=Date.now,oyat=()=>{},log=()=>{},tv=TV,yt=YT,fb=FB}) {
  const kes={tv:new Map(),yt:new Map(),fb:new Map()};
  const saytlar=tv.kanallar(), kanallar=yt.kanallar(), sehifeler=fb.kanallar();
  const sonra=new Map();
  // Hesab sırası konfiqurasiyadakı kimidir. Son dövrədə soruşulmayan
  // hesabın əvvəlki nəticəsi saxlanır. Naməlum cavab mətni jurnala getmir.
  const netice=new Map(), tezeMenbe=new Map();
  const ehtiyat=yt.ehtiyat?.({env:{YOUTUBE_CLIENT_ID:env.YOUTUBE_CLIENT_ID,
    YOUTUBE_CLIENT_SECRET:env.YOUTUBE_CLIENT_SECRET,YOUTUBE_REFRESH_TOKEN:env.YOUTUBE_REFRESH_TOKEN},f});
  let ytHal="—";
  let kanal=0,sehife=0,metaVaxt=0,metaHal="",gedir,dayandi=false;
  function temiz(now) {
    // Əvvəl başlamış seçim daha yeni sorğunun cavabını silməsin.
    for (const m of Object.values(kes)) for (const [id,x] of m)
      if (Date.parse(x.publishedAt)<=now && !teze(x,now)) m.delete(id);
  }
  function oxu(now,rss) {
    temiz(now);
    const gorunen = m => [...m.values()].filter(x=>teze(x,now));
    const b=gorunen(kes.fb), y=gorunen(kes.yt), a=gorunen(kes.tv);
    // İlkin vaxt həm cari lentlə, həm də həmin redaksiyanın
    // saytındakı elanla tutuşdurulur. Pleyer fayl kimi ötürülmür.
    const lent=[...a,...rss];
    for (const x of lent) if (x?.source && x.lang==="az" && x.category!=="dunya" &&
        teze(x,now) && !Q.proqnoz(x) && Q.azHadise(x)===true) tezeMenbe.set(x.source,Date.parse(x.publishedAt));
    return {meqaleler:[...a,...yt.meqaleler(y,lent),...fb.meqaleler(b,lent)],
      fayllar:b.filter(fb.tesdiqli).map(x=>({...x}))};
  }
  async function yenile() {
    if (dayandi || gedir) return;
    const now=indi(), ac=gedir=new AbortController(), timer=setTimeout(()=>ac.abort(),22500);
    timer.unref?.();
    const say={tv:0,yt:0,icaze:0,limit:0,xeta:0};
    const alinmadi=[], saytXeta=[], ytXeta=new Map();
    let yeni=false;
    temiz(now);
    function saxla(nov,items) {
      for (const x of items) {
        if (!teze(x,indi())) continue;
        const old=kes[nov].get(x.id);
        if (!old && !yeni) { yeni=true; queueMicrotask(()=>{if(!dayandi) oyat();}); }
        kes[nov].set(x.id,old && Date.parse(old.publishedAt)<Date.parse(x.publishedAt) ? {...x,publishedAt:old.publishedAt} : x);
      }
    }
    async function sor(nov,mod,m) {
      if (dayandi || ac.signal.aborted) return;
      let status="xeta", sebeb="";
      try {
        const items=await mod.oxu(m,{f,now,signal:ac.signal,env:nov==="fb"?{FB_PAGE_TOKEN:env.FB_PAGE_TOKEN,FB_GRAPH_VERSION:env.FB_GRAPH_VERSION}:{},
          hal:(k,s)=>{status=k; sebeb=s;}});
        if (dayandi || ac.signal.aborted) return;
        saxla(nov,items);
      } catch { status="xeta"; }
      if (status!=="gozle") {
        const kod=status==="xeta" && /^(kanal|lent|kart)_(\d{3}|vaxt|format|sebeke)$/.test(sebeb) ?
          sebeb[0]+sebeb.split("_")[1] : status;
        netice.set(m,kod);
      }
      if (nov==="fb") {
        if (status!=="gozle") metaHal=status;
      } else if (status==="ok") say[nov]++;
      else {
        if (nov==="yt" && status==="xeta") {
          alinmadi.push(m);
          if (sebeb) ytXeta.set(sebeb,(ytXeta.get(sebeb)||0)+1);
        }
        if (nov==="tv") saytXeta.push(m.kanal+" "+status);
        say[status==="icaze"?"icaze":status==="limit"?"limit":"xeta"]++;
        if (status==="icaze" || status==="limit") sonra.set(m,now+(status==="limit"?15:30)*60e3);
      }
    }
    try {
      const isler=saytlar.filter(m=>!(sonra.get(m)>now)).map(m=>()=>sor("tv",tv,m));
      const tvSay=isler.length;
      if(sehifeler.length && now>=metaVaxt) {
        metaVaxt=now+60000;
        const m=sehifeler[sehife];
        isler.push(async()=>{
          await sor("fb",fb,m);
          sehife=(sehife+1)%sehifeler.length;
          if(metaHal==="icaze" || metaHal==="acar") metaVaxt=now+3600e3;
        });
      }
      const ytSay=isler.length;
      // Hər dövrədə növbəti 15 kanal, eyni kanalın iki paralel oxunuşu yoxdur.
      for(let i=0;i<Math.min(15,kanallar.length);i++) {
        const m=kanallar[kanal];
        kanal=(kanal+1)%kanallar.length;
        if (!(sonra.get(m)>now)) isler.push(()=>sor("yt",yt,m));
      }
      let j=0;
      await Promise.all(Array.from({length:Math.min(10,isler.length)},async()=>{
        while(j<isler.length && !ac.signal.aborted) await isler[j++]();
      }));
      if (dayandi) return;
      if (ehtiyat && alinmadi.length && !ac.signal.aborted) {
        const cari=indi();
        for (const [ad,t] of tezeMenbe) if (!Q.tezePenceresinde(cari-t)) tezeMenbe.delete(ad);
        const items=await ehtiyat(alinmadi,{now,signal:ac.signal,teze:tezeMenbe,
          hal:(k,m)=>{ytHal=k+(m?" #"+(kanallar.indexOf(m)+1):"");}});
        if (dayandi) return;
        if (!ac.signal.aborted) saxla("yt",items);
      }
      const sebebler=[...saytXeta,...Array.from(ytXeta,([s,n])=>s+" "+n)];
      log(`v2 fetch: yerli sayt ${say.tv}/${tvSay}, YouTube ${say.yt}/${isler.length-ytSay} (${kanallar.length}), YT API ${ytHal}, Facebook ${metaHal || "—"} (${sehifeler.length}), icazə ${say.icaze}, limit ${say.limit}, xəta ${say.xeta}, təzə sayt/yt/fb ${kes.tv.size}/${kes.yt.size}/${kes.fb.size}${sebebler.length?", "+sebebler.join(", "):""}`);
      const sira=arr=>arr.map(m=>netice.get(m)||"-").join(",");
      if (env.VIDEO_YERLI_AXIN==="1") {
        log("v2 fetch: YT sıra "+sira(kanallar));
        log("v2 fetch: TV sıra "+sira(saytlar)+" FB sıra "+sira(sehifeler));
      }
    } finally { clearTimeout(timer); gedir=null; }
  }
  function dayan() { dayandi=true; gedir?.abort(); }
  return {oxu,yenile,dayan,telegram};
}
module.exports={telegram,izle};
