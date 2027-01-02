"use strict";
// Hər hesab 30 saniyədən bir növbəyə baxır. Business Discovery-də hər
// hesab ayrıca sorğudur. Keşə baxmaq yeni API cavabı sayılmır.
// https://developers.facebook.com/docs/graph-api/overview/rate-limiting/
// https://developers.facebook.com/docs/graph-api/batch-requests/
const Q = require("./qayda.cjs");
const VK = require("../video-kanal.cjs");
const ARA = 30000, SAAT = 3600000, FASILE = VK.YUK_DEQ*60000;
const SAHE = "id,media_type,media_product_type,media_url,permalink,caption,timestamp";

// Eyni işçinin Facebook və Instagram oxunuşları ortaq həddi bölüşür.
const fasileler=new WeakMap();
function metaFasile(f,now,until=0) {
  const t=Math.max(fasileler.get(f)||0,Number.isFinite(until)?until:0);
  if (t<=now) {fasileler.delete(f);return 0;}
  fasileler.set(f,t);
  return t;
}
function gosterici(r) {
  const get = ad=>r?.headers?.get?.(ad);
  let yuk = Math.max(VK.yukOf(get("x-app-usage")),VK.yukOf(get("x-page-usage")));
  try {
    for (const a of Object.values(JSON.parse(get("x-business-use-case-usage") || "{}")))
      if (Array.isArray(a)) for (const v of a) yuk=Math.max(yuk,VK.yukOf(JSON.stringify(v)));
  } catch { /* Digər başlıqlar qüvvədədir. */ }
  return yuk;
}
function fayl(x) {
  if (x.media_type!=="VIDEO") return false;
  try {
    const u=new URL(x.media_url);
    return u.protocol==="https:" && !u.port && !u.username && !u.password && !u.searchParams.has("access_token") &&
      /^(?:[a-z0-9-]+\.)*(?:cdninstagram\.com|fbcdn\.net)$/.test(u.hostname);
  } catch { return false; }
}
// Albomun üz qabığı şəkil ola bilər. Yalnız həmin rəsmi cavabda
// tək videosu olan albomdan istifadə et. Dərc tarixi və mətn ana postundur.
function albom(x) {
  if (x.media_type!=="CAROUSEL_ALBUM") return x;
  const {children,...post}=x;
  const clips=children?.data;
  if (!Array.isArray(clips) || children.paging?.next || clips.length>20 ||
      clips.some(a=>!["IMAGE","VIDEO"].includes(a?.media_type))) return post;
  const v=clips.filter(a=>a.media_type==="VIDEO");
  if (v.length!==1 || !v[0].id || !fayl(v[0])) return post;
  return {...post,media_type:"VIDEO",media_url:v[0].media_url};
}
function izle({env={}, f=globalThis.fetch, log=()=>{}, indi=Date.now, oyat=()=>{},
  igKec, igNomre, igAday, igYenile, yerliSayt, igSus=()=>0, sus=()=>{}}) {
  // IG_OXU_SAAT yalnız Meta-da təsdiqlənmiş, digər oxunuşlar və dərc
  // ehtiyatı çıxıldıqdan sonra qalan saatlıq axtarış büdcəsidir.
  const limit=/^[1-9]\d{0,3}$/.test(env.IG_OXU_SAAT) ? Math.min(1800,Number(env.IG_OXU_SAAT)) : 100;
  const token=env.FB_PAGE_TOKEN;
  const ver=/^v\d{1,2}\.\d$/.test(env.FB_GRAPH_VERSION) ? env.FB_GRAPH_VERSION : "v27.0";
  let list=[], axin={}, timer, gedir, bitdi=false, bas, son, kredit=0, ireli=0, novbeNo=0, fasile=0, hal="";
  const vaxt=[];
  const sonUstunluk=new Map();
  let albomOlur=true;
  const kes=m=>igKec.get(m.hesab);
  const gozle=now=>now < Math.max(fasile,igSus(),metaFasile(f,now));
  const saxla=(t,kod)=>{
    fasile=Math.max(fasile,t);
    hal=kod;
    sus(fasile);
    if (kod==="limit") metaFasile(f,indi(),t);
  };

  function novbe(now) {
    const {rss=[],tg,tgKanallar=[],yerli,havaYoxla=()=>false}=axin;
    // Video bəzən xəbər səhifəsindən sonra Instagram-a qoyulur.
    // Yalnız təsdiqli yerli video elanı ikinci baxış ala bilər.
    const yeni=new Map(), video=new Map(), gec=new Map(), yerliVideo=new Map();
    const qeyd=(ad,t,x,isare=false)=>{
      if (!(t<=now && Q.montajQal(now-t)>0) || havaYoxla(x) || Q.proqnoz(x)) return;
      const az=Q.azHadise(x);
      if (env.VIDEO_YERLI_XEBER==="1") {
        const Y=require("./yerli-xeber.cjs");
        if (Y.mekan(x)===false || Y.kohneMovzu(x)) return;
      }
      // Beynəlxalq reportaj hesabın oxunuşunu tezləşdirir. Dərc qaydası ayrıca qalır.
      if ((az===false && !Q.beynelxalqVideo(ad)) || (!isare && az!==true)) return;
      // Təsdiqli yerli video elanı xarici xəbərlərdən əvvəl oxunur.
      // İlk seçim növbəsi dəyişir, sorğu büdcəsi və təsdiq şərtləri qalır.
      if (isare && env.VIDEO_YERLI_XEBER==="1" && require("./yerli-xeber.cjs").mekan(x)===true)
        yerliVideo.set(ad,Math.max(yerliVideo.get(ad)||0,t));
      const set=isare ? video : yeni;
      // Dəqiqə ilə göstərilən tarix oxunuşdan 59 saniyə geridə qala bilər.
      const son=t+(x.nov==="rss" && t%60000===0 ? 59999 : 0);
      set.set(ad,Math.max(set.get(ad)||0,son));
      if (isare && az===true && t>(gec.get(ad)?.t??-1)) gec.set(ad,{t,title:x.title});
    };
    const lent=typeof tg==="function" ? tg() : tg;
    for (const m of tgKanallar) if (m.ad && m.aktiv!==false)
      for (const p of lent?.get(m.kanal.toLowerCase()) || [])
        if (!p.video && p.text && p.at<=now && Q.montajQal(now-p.at)>0) {
          // Telegram iri klipin özünü verməsə də, müddəti görünür.
          const title=Q.menbeSetri(p.text).basliq;
          if (title) qeyd(m.ad,p.at,{title,text:p.text,nov:"tg",m:"xeber"},p.dur>0);
        }
    const yerliLent=yerli?.oxu?.(now,[]);
    for (const x of [...rss,...(yerliLent?.meqaleler || [])]) {
      if (x?.lang==="az" && x.category!=="dunya" && x.source && yerliSayt(x.source,x.sourceUrl)) {
        const isare=x.video===true || (env.VIDEO_YERLI_XEBER==="1" &&
          (/v[iİ]deo|görüntü/iu.test(x.title) || /[-_]video(?:[-_.\/]|$)/i.test(x.sourceUrl.split(/[?#]/,1)[0])));
        qeyd(x.source,Date.parse(x.publishedAt),{...x,nov:"rss",m:"xeber",text:x.summary},isare);
      }
    }
    for (const x of yerliLent?.siqnallar || [])
      qeyd(x.source,Date.parse(x.publishedAt),{...x,nov:"elan",m:"xeber",lang:"az"},true);
    // Hər üçüncü yer ən çox gözləyən hesabındır. Fayl verməyən hesab
    // növbədən çıxmır. Mənbə siqnalı videoya yerli status vermir.
    const aktiv=set=>m=>set.has(m.ad) && (kes(m)?.alindi ?? -1)<set.get(m.ad);
    const ikinci=m=>{
      const x=gec.get(m.ad), k=kes(m);
      if (!x || k?.hal!=="ok" || k.alindi<x.t || k.alindi>=x.t+90000 ||
          now-x.t<90000 || now-k.alindi<60000 || Q.montajQal(now-x.t)<75000) return false;
      return !k.media?.some(v=>v.media_url && Q.eyniBasliq(x.title,v.caption));
    };
    // İşçi yenilənəndə ilk yoxlanacaq əlavə hesab da dəyişsin.
    const elave=list.filter(m=>m.elaveYerli);
    const basla=elave.length ? Math.floor(now*limit/(6*SAAT))%elave.length : 0;
    const esas=m=>!m.elaveYerli;
    const qalan=[...list.filter(esas),...elave.slice(basla),...elave.slice(0,basla)]
      .filter(m=>!(kes(m)?.sonra>now))
      .sort((a,b)=>(kes(a)?.sorgu ?? -1)-(kes(b)?.sorgu ?? -1));
    const sira=[], say=Math.min(Math.floor(kredit+1e-9),limit-vaxt.length);
    // Əlavə hesabları sadəcə siyahının sonuna calasaq əsas mənbəyə
    // növbə çatana qədər xəbər köhnələr. Təzə siqnala dərhal bax,
    // siqnalsız hesablar üçün altı sorğudan birini növbə ilə bölüşdür.
    // Məhdud büdcədə son lentində yalnız bağlı videolar olan hesabı
    // 20 dəqiqə seyrəlt. Yeni xəbər siqnalı bu fasiləni gözləmir.
    const bagli=m=>{
      const k=kes(m);
      return elave.length>0 && limit<list.length*6 && k?.alindi!=null && now-k.alindi<1200000 &&
        !k.albom && k.media?.some(v=>v.media_type==="VIDEO") && !k.media.some(v=>v.media_url);
    };
    const seyrek=qalan.some(m=>esas(m) && bagli(m));
    // Fayl verməyən eyni hesab fasiləsiz elanla hər yeri tutmasın.
    // Üç dəqiqəlik ara yalnız onun növbədənkənar oxunuşuna aiddir.
    const ustun=sec=>m=>sec(m) && (!bagli(m) || now-(sonUstunluk.get(m.hesab)??-Infinity)>=180000);
    while (qalan.length && sira.length<say) {
      let i=-1;
      const pay=novbeNo%6===5;
      if (ireli<2 && !(pay && qalan.some(m=>m.elaveYerli))) {
        i=qalan.findIndex(ustun(aktiv(yerliVideo)));
        if (i<0) i=qalan.findIndex(ustun(aktiv(video)));
        if (i<0) i=qalan.findIndex(ustun(ikinci));
        if (i<0) i=qalan.findIndex(ustun(aktiv(yeni)));
      }
      if (i>=0) {
        ireli++;
        sonUstunluk.set(qalan[i].hesab,now);
      }
      else {
        // İki siqnaldan sonra əsas və əlavə hesab növbə ilə yer alır.
        const bosYer=ireli===0 && seyrek && novbeNo%6===2;
        ireli=0;
        if (pay || bosYer) i=qalan.findIndex(m=>m.elaveYerli && !bagli(m));
        if (i<0) i=qalan.findIndex(m=>esas(m) && !bagli(m));
        if (i<0) i=qalan.findIndex(m=>!bagli(m));
        if (i<0) i=qalan.findIndex(esas);
      }
      novbeNo++;
      sira.push(qalan.splice(Math.max(0,i),1)[0]);
    }
    return sira;
  }
  async function yenile() {
    const now=indi();
    if (bitdi || gedir || !list.length || !token || (son!=null && now-son<ARA)) return;
    while (vaxt.length && vaxt[0]<=now-SAAT) vaxt.shift();
    // Demonu yenidən başladanda və Meta fasiləsindən sonra növbələri
    // birləşdirmə. Hər dövrədə yalnız həmin 30 saniyənin payını götür.
    const ilk=Math.min(list.length,Math.ceil(limit*ARA/SAAT));
    bas??=now;
    const suret=now-bas<SAAT ? (limit-ilk)/(SAAT-ARA) : limit/SAAT;
    const pay=son==null ? ilk : kredit+(now-son)*suret;
    kredit=pay>=ilk+1-1e-9 ? ilk : pay;
    son=now;
    if (gozle(now)) {kredit=ilk;return;}
    const sira=novbe(now);
    if (!sira.length) return;
    const ac=gedir=new AbortController(), bitir=AbortSignal.any([ac.signal,AbortSignal.timeout(24000)]);
    let say=0;
    const graph=async (address,opt={})=>{
      const u=new URL(address);
      if (u.origin!=="https://graph.facebook.com" || u.username || u.password || bitir.aborted || gozle(indi()))
        throw Error("Meta oxunuşu dayandı");
      u.searchParams.delete("access_token");
      const r=await f(u.href,{signal:opt.signal,redirect:"error",headers:{Authorization:"Bearer "+token}});
      if (r?.status===429 || gosterici(r)>=VK.YUK_HEDD) {
        const saniye=Number(r?.headers?.get?.("retry-after"));
        saxla(indi()+Math.max(FASILE,Number.isFinite(saniye)?saniye*1000:0),"limit");
      }
      return r;
    };
    // Az hesablı dövrədə gec cavabı da qəbul et. Ümumi 24 saniyəlik hədd qalır.
    const siqnal=()=>AbortSignal.any([bitir,AbortSignal.timeout(sira.length<=2 ? 16000 : 4500)]);
    try {
      const nom=await igNomre({...env,FB_GRAPH_VERSION:ver},graph,siqnal(),now);
      if (nom.sus) saxla(indi()+FASILE,"limit");
      if (gozle(indi())) {hal="limit";return;}
      if (!/^\d{5,25}$/.test(nom.id)) {hal="nomre";return;}
      hal="";
      async function sor(m) {
        if (bitir.aborted || gozle(indi())) return;
        const evvel=kes(m), start=indi();
        const genis=albomOlur && evvel?.albom;
        const sahe=SAHE+(genis?",children.limit(20){id,media_type,media_url}":"");
        const fields="business_discovery.username("+m.hesab+"){username,media.limit("+VK.IG_MEDIA+"){"+sahe+"}}";
        const url="https://graph.facebook.com/"+ver+"/"+nom.id+"?"+new URLSearchParams({fields});
        const signal=siqnal();
        const k={...evvel,sorgu:start,sonra:now+ARA,hal:"xeta"};
        vaxt.push(start);kredit=Math.max(0,kredit-1);say++;
        try {
          const r=await graph(url,{signal});
          const j=await r.json().catch(()=>null);
          if (bitir.aborted || signal.aborted) throw Error("vaxt");
          const d=j?.business_discovery, kod=Number(j?.error?.code);
          if (r.status===429 || [4,17,32,613].includes(kod) || /request limit|rate limit|too many/i.test(j?.error?.message)) {
            k.hal="limit"; saxla(indi()+FASILE,k.hal);
          } else if ([401,403].includes(r.status) || [10,190,200].includes(kod)) {
            k.hal="icaze"; saxla(indi()+FASILE,k.hal);
          } else if (!r.ok || r.redirected || j?.error || !Array.isArray(d?.media?.data) ||
              String(d.username).toLowerCase()!==m.hesab.toLowerCase()) {
            // Dəstəklənməyən sahəni burax, dərhal ikinci sorğu göndərmə.
            if (genis && kod===100) albomOlur=false;
            k.hal=kod===110?"hesab":"xeta";
            // Təkrar 110 yalnız bu hesaba aiddir. Bərpa olunanda
            // uğurlu cavab fasiləni və sayğacı sıfırlayır.
            k.ardicil=kod===110 ? Math.min(4,(evvel?.ardicil||0)+1) : 0;
            k.sonra=now+(kod===110?Math.min(2*SAAT,FASILE*2**(k.ardicil-1)):90000);
          } else {
            // Lisenziyalı səs və ya yükləməyə bağlı Reels üçün Meta
            // media_url verməyə bilər. Başqa yoldan fayl axtarılmır.
            const rows=d.media.data.slice(0,VK.IG_MEDIA).filter(x=>x?.id && !JSON.stringify(x).includes(token));
            k.albom=rows.some(x=>x.media_type==="CAROUSEL_ALBUM");
            const media=rows.map(albom).map(x=>fayl(x)?x:{...x,media_url:""});
            k.media=igYenile(media,evvel?.media);
            k.hal="ok";k.alindi=start;k.ardicil=0;
            igKec.set(m.hesab,k);
            if (k.media.some(x=>x.media_url && Q.tezePenceresinde(indi()-Date.parse(x.timestamp)) &&
                !evvel?.media?.some(y=>y.id===x.id && y.media_url))) oyat();
            return;
          }
        } catch {
          k.hal=signal.aborted?"vaxt":"sebeke";
          k.sonra=now+90000;
        }
        if (!bitdi) igKec.set(m.hesab,k);
      }
      // Birinci cavabın istifadə həddini görmədən qalan sorğuları açma.
      await sor(sira[0]);
      let i=1;
      await Promise.all(Array.from({length:Math.min(3,sira.length-1)},async()=>{
        while(i<sira.length && !bitir.aborted && !gozle(indi())) await sor(sira[i++]);
      }));
    } finally {
      gedir=null;
      if (!bitdi) {
        const sira=list.map(m=>{
          const k=kes(m), video=k?.media?.filter(x=>x.media_type==="VIDEO")||[];
          return k?[k.hal==="ok" && k.alindi<now?"kes":k.hal,k.alindi==null?"-":Math.round((indi()-k.alindi)/1000),k.media?.length||0,
            video.length,video.filter(x=>x.media_url).length].join("/"):"-";
        });
        const elave=list.filter(m=>m.elaveYerli).map(kes);
        const fayllar=elave.flatMap(k=>k?.media?.filter(x=>x.media_url)||[]);
        const teze=fayllar.filter(x=>Q.tezePenceresinde(indi()-Date.parse(x.timestamp)));
        const iz=elave.length ? ", əlavə "+elave.filter(k=>k?.sorgu!=null).length+"/"+elave.length+
          ", cavab "+elave.filter(k=>k?.alindi!=null).length+", fayl "+fayllar.length+", təzə "+teze.length : "";
        log("v2 fetch: IG sıra "+sira.join(",")+", sorğu "+say+", saat "+vaxt.length+"/"+limit+(hal?", "+hal:"")+iz);
      }
    }
  }
  function oxu({kanallar,now,say,out,pencerDeq,...melumat}) {
    if (bitdi) return;
    if (!token) {say.igXeta="acar";return;}
    axin=melumat;
    const aktiv=kanallar.filter(m=>m.aktiv!==false && typeof m.hesab==="string" && /^[a-z0-9_.]{1,30}$/i.test(m.hesab));
    list=[...new Map(aktiv.map(m=>[m.hesab.toLowerCase(),m])).values()];
    if (!timer && list.length) {
      const basla=()=>{
        if (bitdi) return;
        // Vaxtölçən 1 ms tez oyansa, növbəti dövrəni itirmə.
        const qaldi=son==null ? 0 : son+ARA-indi();
        timer=setTimeout(basla,qaldi>0 ? qaldi : ARA);
        timer.unref?.();
        if (qaldi<=0) void yenile().catch(()=>log("v2 fetch: Instagram oxunmadı"));
      };
      basla();
    }
    if (gozle(now) || hal==="nomre") say.igXeta=hal || "limit";
    for (const m of list) {
      const k=kes(m);
      if (!k?.media || k.alindi==null) continue;
      if (k.hal==="ok" && k.alindi>=son && k.alindi<=now && now-k.alindi<ARA)
        say.igCavab=(say.igCavab||0)+1;
      else say.igKes=(say.igKes||0)+1;
      for (const x of k.media) {
        const at=Date.parse(x.timestamp);
        if (!Number.isFinite(at) || now-at>pencerDeq*60000) continue;
        const a=x.media_type==="VIDEO" && igAday(x,m,"ig");
        if (a && !out.some(y=>y.id===a.id)) {out.push(a);say.ig=(say.ig||0)+1;}
        else if (!a && x.media_type==="VIDEO") say.igUrlYox=(say.igUrlYox||0)+1;
      }
    }
  }
  // Ünvansız Reel yalnız redaksiyanın öz lentindəki xəbərin vaxtını
  // və yoxlama sırasını dəqiqləşdirir. Keçid, hesab və fayl ötürülmür.
  function elanlar(now) {
    const out=[];
    if (!bitdi) for (const m of list) {
      const k=kes(m);
      // Müvəqqəti vaxt xətası əvvəlki uğurlu elanla eyni redaksiyanın
      // açıq məqaləsini tutuşdurmağa mane olmasın.
      if (!m.ad || !["ok","vaxt","sebeke"].includes(k?.hal) || !(k.alindi<=now)) continue;
      for (const x of k.media||[]) {
        if (x.media_type!=="VIDEO" || x.media_url || !x.caption ||
            !Q.tezePenceresinde(now-Date.parse(x.timestamp)) || VK.muxalifetMetn(x.caption)) continue;
        const title=Q.menbeSetri(x.caption).basliq.slice(0,300);
        if (title.length>=12 && !Q.proqnoz({title}) && Q.azHadise({title})===true)
          out.push({source:m.ad,title,publishedAt:x.timestamp});
      }
    }
    return out;
  }
  function dayan() {bitdi=true;clearTimeout(timer);gedir?.abort();}
  return {oxu,yenile,dayan,elanlar};
}
module.exports={izle,metaFasile,gosterici};
