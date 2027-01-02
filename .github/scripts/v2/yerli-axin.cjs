"use strict";
// Bu iş yalnız video demonunda işləyir. Saytın yenilənməsi, sahib əmri
// və montaj heç bir kanalın şəbəkə cavabını gözləmir.
const Q = require("./qayda.cjs");
const VK = require("../video-kanal.cjs");
const TV = require("./tv-menbe.cjs"), YT = require("./yt-menbe.cjs"), FB = require("./fb-menbe.cjs");
const kataloq=require("../../video-yerli-tg.json");
const siyasət=VK.qayda();
function icaze(m) {
  return m.aktiv!==false && siyasət.azSources[m.ad]?.some(h=>m.sayt==="https://"+h+"/" &&
    !siyasət.blockedHosts.some(b=>h===b || h.endsWith("."+b))) &&
    !VK.muxalifet([m.ad,m.kanal || m.hesab,m.basliq || ""]);
}
const TG=kataloq.telegram.filter(m=>/^[a-z][a-z0-9_]{4,31}$/i.test(m.kanal) && m.basliq && icaze(m));
const IG=(kataloq.instagram || []).filter(m=>m.hesab && /^[a-z0-9_][a-z0-9_.]{0,29}$/i.test(m.hesab) &&
  m.fayl!==false && icaze(m)).map(m=>({...m,elaveYerli:true}));
function birlesdir(list,elave,acar) {
  const varIdi=new Set(list.map(m=>m[acar].toLowerCase()));
  const out=[...list];
  for(const m of elave) {
    const k=m[acar].toLowerCase();
    if(varIdi.has(k)) continue;
    varIdi.add(k);
    out.push(m);
  }
  return out;
}
const telegram=list=>birlesdir(list,TG,"kanal");
const instagram=list=>birlesdir(list,IG,"hesab");
const teze = (x,now) => x?.id && Q.tezePenceresinde(now-Date.parse(x.publishedAt));
function izle({f=globalThis.fetch,env={},indi=Date.now,oyat=()=>{},log=()=>{},tv=TV,yt=YT,fb=FB,
    lent=require("./yerli-lent.cjs"),gozle=ms=>new Promise(r=>setTimeout(r,ms))}) {
  const tam=env.VIDEO_MENBE_30==="1";
  const fasilə=new Map(), tarix=new Map();
  const kes={tv:new Map(),yt:new Map(),fb:new Map()};
  const anewz=tam && env.VIDEO_YERLI_AXIN==="1" && tv===TV ?
    require("./anewz.cjs").izle({f,indi,log,oyat}) : null;
  const saytlar=tv.kanallar(), kanallar=yt.kanallar(), sehifeler=fb.kanallar();
  const fbEnv={FB_GRAPH_VERSION:env.FB_GRAPH_VERSION,...(env.FB_SOURCE_TOKEN ?
    {FB_SOURCE_TOKEN:env.FB_SOURCE_TOKEN} : {FB_PAGE_TOKEN:env.FB_PAGE_TOKEN})};
  const fbRedaksiya=new Set(sehifeler.map(m=>m.ad).filter(Boolean));
  // Sosial elanın ünvanı və ya mətni fayl icazəsi vermir. Yalnız öz
  // siyahımızda təsdiqlənən redaksiyanın videosu növbəyə təsir edə bilər.
  const elan=x=>x?.sahib===false && (x.lang==="az" || (x.lang==="en" && x.source==="AnewZ TV")) && x.title &&
    (x.nov==="yt"?kanallar:x.nov==="fb"?sehifeler:[]).some(m=>
      m.aktiv!==false && m.ad===x.source && m.kanal===x.kanal && m.sayt===x.sayt);
  const sonra=new Map();
  // Hesab sırası konfiqurasiyadakı kimidir. Son dövrədə soruşulmayan
  // hesabın əvvəlki nəticəsi saxlanır. Naməlum cavab mətni jurnala getmir.
  const netice=new Map(), tezeMenbe=new Map();
  const ehtiyat=yt.ehtiyat?.({izle:tam,env:{YOUTUBE_CLIENT_ID:env.YOUTUBE_CLIENT_ID,
    YOUTUBE_CLIENT_SECRET:env.YOUTUBE_CLIENT_SECRET,YOUTUBE_REFRESH_TOKEN:env.YOUTUBE_REFRESH_TOKEN},f});
  let ytHal="—",fbSebeb="";
  let kanal=0,sehife=0,metaVaxt=0,metaHal="",gedir,dayandi=false,sonBas;
  function temiz(now) {
    for (const [id,x] of tarix) if (now-Date.parse(x.publishedAt)>7200e3) tarix.delete(id);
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
    const elanlar=anewz?.oxu(now) || [];
    const sosial=[...y,...b].filter(x=>!x.url && elan(x));
    return {meqaleler:[...a,...yt.meqaleler(y,lent),...fb.meqaleler(b,lent)],
      ...(tam ? {
        siqnallar:[...sosial,...elanlar].map(({source,title,publishedAt})=>({source,title,publishedAt})),
        tarix:[...elanlar.map(({title,publishedAt})=>({title,publishedAt,sosial:true})),...tarix.values()].filter(x=>x.sosial || now-Date.parse(x.publishedAt)>Q.TEZE_MAX_SAN*1000)
          .map(({title,publishedAt})=>({title,publishedAt}))
      } : {}),
      fayllar:b.filter(fb.tesdiqli).map(x=>({...x}))};
  }
  async function yenile(ilkMenbe) {
    if (dayandi || gedir) return;
    const now=indi(), ac=gedir=new AbortController(), timer=setTimeout(()=>ac.abort(),tam?28500:22500);
    const ara=sonBas==null?"ilk":(now-sonBas)+" ms";
    sonBas=now;
    timer.unref?.();
    const say={tv:0,yt:0,icaze:0,limit:0,xeta:0};
    const alinmadi=[], saytXeta=[], ytXeta=new Map();
    const fbEhtiyat=new Set(),fbCavab=new Set();
    let yeni=false,sonOyanis=0;
    temiz(now);
    function saxla(nov,items) {
      let meqale=false;
      for (const x of items) {
        if (!teze(x,indi())) continue;
        // On dəqiqə keçəndə fayl seçimdən çıxır. İlk vaxtı müqayisə
        // üçün saxla. ID və ünvanı olmayan sətir namizəd ola bilməz.
        if (tam && (nov==="tv" ? x.title && x.video : x.nov===nov && elan(x))) {
          const ilk=tarix.get(x.id);
          if (!ilk || Date.parse(x.publishedAt)<Date.parse(ilk.publishedAt))
            tarix.set(x.id,{title:x.title,publishedAt:x.publishedAt,sosial:nov!=="tv"});
          if (tarix.size>512) tarix.delete(tarix.keys().next().value);
        }
        const old=kes[nov].get(x.id);
        const deyisdi=!old || (x.video && !old.video) || (x.url && !old.url) || (x.meqale && !old.meqale);
        if (deyisdi && (!yeni || (tam && (x.video || x.url) && indi()-sonOyanis>=2000))) {
          yeni=true; sonOyanis=indi(); queueMicrotask(()=>{if(!dayandi) oyat();});
        }
        kes[nov].set(x.id,old && Date.parse(old.publishedAt)<Date.parse(x.publishedAt) ? {...x,publishedAt:old.publishedAt} : x);
        if (nov==="tv" ? x.video : !x.url) meqale=true;
      }
      // Hər lentin cavabı öz vaxtında çatır. Pleyeri axtarmaq üçün
      // qalan saytların və ümumi xəbər lentinin cavabı tələb olunmur.
      if (tam && meqale && ilkMenbe) ilkMenbe();
    }
    async function sor(nov,mod,m) {
      if (dayandi || ac.signal.aborted) return;
      let status="xeta", sebeb="",bitir;
      if(tam) netice.set(m,"vaxt");
      try {
        const yerliEhtiyat=tam && nov==="tv" && m.nov==="rss" && fbRedaksiya.has(m.ad) &&
          ![...kes.fb.values()].some(x=>x.source===m.ad && x.url && teze(x,now));
        const items=await mod.oxu(m,{f,now:tam?indi():now,indi,signal:ac.signal,yerliEhtiyat,env:nov==="fb"?fbEnv:{},
          hal:(k,s,t)=>{status=k; sebeb=s; bitir=t;}});
        if (dayandi || ac.signal.aborted) return;
        if (yerliEhtiyat && status==="ok") fbEhtiyat.add(m.ad);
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
        if (Number.isFinite(bitir) && bitir>now) sonra.set(m,bitir);
        else if (status==="icaze" || status==="limit") sonra.set(m,now+(status==="limit"?15:30)*60e3);
      }
    }
    async function digerLentler() {
      const skip=[],ok=[],xeta=[];
      for(const [ad,t] of fasilə) {
        if(t>now) skip.push(ad); else fasilə.delete(ad);
      }
      const bitdi=await lent.oxu({now,skip,signal:ac.signal,netice:(ad,hal,rows)=>{
        if(dayandi || ac.signal.aborted) return;
        if(hal==="ok") {
          ok.push(ad);
          if (fbRedaksiya.has(ad)) fbEhtiyat.add(ad);
          saxla("tv",rows);
        }
        else {
          xeta.push(ad+" "+hal);
          if(hal==="icaze" || hal==="limit") fasilə.set(ad,now+(hal==="limit"?15:30)*60e3);
        }
      }}).catch(()=>false);
      log(`v2 fetch: əlavə lent ${ok.length}/${ok.length+xeta.length}, fasilə ${skip.length}, müddət ${indi()-now} ms${bitdi?"":", natamam"}${xeta.length?", "+xeta.join(", "):""}`);
    }
    try {
      const isler=saytlar.filter(m=>!(sonra.get(m)>now)).map(m=>()=>sor("tv",tv,m));
      const tvSay=isler.length;
      if(tam && sehifeler.length && fb.oxuHamisi) {
        isler.push(async()=>{
          const items=await fb.oxuHamisi(sehifeler,{f,now,signal:ac.signal,
            env:fbEnv,
            diaqnoz:s=>{
              if (fbSebeb!==s) log("v2 icaze: FB "+s);
              fbSebeb=s;
            },
            hal:(m,k)=>{if(k!=="gozle"){
              metaHal=k;netice.set(m,k);
              if (k==="ok" || k==="meta") { fbCavab.add(m.ad); fbSebeb=""; }
            }}
          }).catch(()=>{metaHal="xeta";return [];});
          if(!dayandi && !ac.signal.aborted) saxla("fb",items);
        });
      } else if(sehifeler.length && now>=metaVaxt) {
        metaVaxt=now+60000;
        const m=sehifeler[sehife];
        isler.push(async()=>{
          await sor("fb",fb,m);
          sehife=(sehife+1)%sehifeler.length;
          if(metaHal==="icaze" || metaHal==="acar") metaVaxt=now+3600e3;
        });
      }
      const ytSay=isler.length;
      // Hər kanalın dövrə daxilində öz sabit başlanğıcı olur. Bir kanalın
      // gecikməsi digərlərinin sorğusunu növbəti dövrəyə saxlamır.
      for(let i=0;i<(tam?kanallar.length:Math.min(15,kanallar.length));i++) {
        const m=kanallar[kanal];
        kanal=(kanal+1)%kanallar.length;
        if (!(sonra.get(m)>now)) isler.push(async()=>{
          if(tam && i) await gozle(i*180);
          await sor("yt",yt,m);
        });
      }
      async function ytEhtiyat() {
        if (dayandi || ac.signal.aborted || !ehtiyat || !alinmadi.length) return;
        const cari=indi();
        for (const [ad,t] of tezeMenbe) if (!Q.tezePenceresinde(cari-t)) tezeMenbe.delete(ad);
        const items=await ehtiyat(alinmadi,{now,signal:ac.signal,teze:tezeMenbe,
          olcu:(oxundu,hamisi,artim)=>{
            const idler=oxundu.map(m=>kanallar.indexOf(m)+1).sort((a,b)=>a-b);
            log(`v2 fetch: YT say ${oxundu.length}/${hamisi}, artım ${artim}, sıra ${idler.join(",")}`);
          },
          hal:(k,m)=>{ytHal=k+(m?" #"+(kanallar.indexOf(m)+1):"");
            if (k==="ad_ok") sonra.delete(m);
            if (k==="ad_ok" || k==="ad_yox") log("v2 fetch: YouTube "+ytHal);
          }});
        if (dayandi) return;
        if (!ac.signal.aborted) saxla("yt",items);
      }
      if(tam) {
        // Digər lentlər gecikəndə YouTube-un ehtiyat sorğusuna ayrılan
        // vaxt itməsin. Eyni dövrənin dayandırma siqnalı hamısına aiddir.
        const youtube=Promise.all(isler.slice(ytSay).map(is=>is())).then(ytEhtiyat);
        await Promise.all([youtube,digerLentler(),anewz?.yenile(ac.signal),
          ...isler.slice(0,ytSay).map(is=>is())]);
      } else {
        let j=0;
        await Promise.all(Array.from({length:Math.min(10,isler.length)},async()=>{
          while(j<isler.length && !ac.signal.aborted) await isler[j++]();
        }));
        await ytEhtiyat();
      }
      if (dayandi) return;
      const sebebler=[...saytXeta,...Array.from(ytXeta,([s,n])=>s+" "+n)];
      if (tam && sehifeler.length) {
        const gozle=kanallar.filter(m=>sonra.get(m)>now).length;
        log(`v2 fetch: FB təzə cavab ${fbCavab.size}/${sehifeler.length}, redaksiya lenti ${fbEhtiyat.size}, YT fasilədə ${gozle}/${kanallar.length}`);
      }
      if (metaHal==="icaze" && fbSebeb) sebebler.push("FB "+fbSebeb);
      log(`v2 fetch: yerli sayt ${say.tv}/${tvSay}, YouTube ${say.yt}/${isler.length-ytSay} (${kanallar.length}), YT API ${ytHal}, Facebook ${metaHal || "—"} (${sehifeler.length}), icazə ${say.icaze}, limit ${say.limit}, xəta ${say.xeta}, təzə sayt/yt/fb ${kes.tv.size}/${kes.yt.size}/${kes.fb.size}${sebebler.length?", "+sebebler.join(", "):""}`);
      const sira=arr=>arr.map(m=>netice.get(m)||"-").join(",");
      if (env.VIDEO_YERLI_AXIN==="1") {
        if(tam) log(`v2 fetch: yerli dövrə ${ara}, müddət ${indi()-now} ms, sayt fasilə ${saytlar.length-tvSay}, YT fasilə ${kanallar.length-(isler.length-ytSay)}`);
        log("v2 fetch: YT sıra "+sira(kanallar));
        log("v2 fetch: TV sıra "+sira(saytlar)+" FB sıra "+sira(sehifeler));
      }
    } finally { clearTimeout(timer); gedir=null; }
  }
  function dayan() { dayandi=true; gedir?.abort(); }
  return {oxu,yenile,dayan,telegram,instagram};
}
module.exports={telegram,instagram,izle};
