"use strict";
// Yalnız öz hesabımızın Reels baxışları. Şəkil, bəyənmə və rəqibin
// auditoriyası seçimə qarışmır. Mətnlər və Meta açarı saxlanmır.
const MV=require("./movzu.cjs");
const mesgul=new WeakSet(), gun=86400000;
async function yenile(state,{env,fetch:f=globalThis.fetch,now=Date.now(),log=()=>{}}) {
  if (!env.FB_PAGE_TOKEN || !env.FB_PAGE_ID || mesgul.has(state) || state.igSonra>now && (state.igArxiv?.v===2 || state.igBaxisHal?.k==="xeta")) return;
  const VK=require("../video-kanal.cjs");
  if (VK.metaYuk(state,now)) return;
  mesgul.add(state);
  let yuk=0;
  const ver=/^v\d{1,2}\.\d$/.test(env.FB_GRAPH_VERSION)?env.FB_GRAPH_VERSION:"v27.0";
  const get=async (path,q,key)=>{
    const r=await f("https://graph.facebook.com/"+ver+"/"+path+"?"+new URLSearchParams(q),{
      headers:{authorization:"Bearer "+key},redirect:"error",signal:AbortSignal.timeout(12000)});
    yuk=Math.max(yuk,VK.yukOf(r.headers?.get?.("x-app-usage")));
    if(yuk>=VK.YUK_HEDD) throw Error("4");
    const j=await r.json();
    if (!r.ok || j.error) throw Error(String(j.error?.code||r.status));
    return j;
  };
  try {
    const p=await get(encodeURIComponent(env.FB_PAGE_ID),{fields:"instagram_business_account,access_token"},env.FB_PAGE_TOKEN);
    const id=env.IG_USER_ID||p.instagram_business_account?.id;
    if (!/^\d{5,25}$/.test(id)) throw Error("hesab");
    const key=p.access_token||env.FB_PAGE_TOKEN;
    const a=state.igArxiv ||= {rows:{}};
    if(a.v!==2){a.v=2;delete a.after;}
    // Bir sorğu ilə 25 video. Hər dəfə bir səhifə, sonuncudan sonra
    // siyahı yenilənir. Cursor yalnız daxili keşdə qalır.
    const fields="id,media_product_type,caption,timestamp";
    if(!a.after) a.until=Math.floor((now-gun)/1000);
    const page={until:String(a.until),...(a.after?{after:a.after}:{})};
    const query={fields:fields+",insights.metric(views)",limit:"25",...page};
    let j;
    if (!a.ferdi) try { j=await get(id+"/media",query,key); }
    catch(e) {
      if(e.message!=="100")throw e;
      delete page.after;
      delete a.after;
      // Sahə genişlənməsi dəstəklənmirsə tək-tək soruş.
      a.ferdi=true;
    }
    if(a.ferdi) j=await get(id+"/media",{fields,limit:"4",...page},key);
    if (!Array.isArray(j.data)) throw Error("siyahı");
    let say=0, tapildi=0;
    for (const m of j.data) {
      if (m.media_product_type!=="REELS" || !/^\d{5,25}$/.test(m.id) || !m.caption) continue;
      const vaxt=Date.parse(m.timestamp);
      if (!Number.isFinite(vaxt) || now-vaxt<gun) continue;
      let views=m.insights?.data?.find(x=>x.name==="views")?.values?.[0]?.value;
      if (!Number.isSafeInteger(views) && say<4 && !(a.rows[m.id]?.t>now-gun)) {
        say++;
        const b=await get(m.id+"/insights",{metric:"views"},key).catch(e=>{if(e.message==="100")return {};throw e;});
        views=b.data?.find(x=>x.name==="views")?.values?.[0]?.value;
      }
      if(!Number.isSafeInteger(views)||views<0)continue;
      tapildi++;
      // Başlıqda mövzu yoxdursa təsviri də oxu. Reklam, kanal
      // keçidləri və ümumi həştəqlər seçimə təsir etməsin.
      const text=m.caption.replace(/(?:https?:\/\/|www\.|[@#])\S+/gi," ").trim().slice(0,800);
      const title=text.split("\n")[0];
      const q=MV.istiqamet({title}) || MV.istiqamet({text});
      a.rows[m.id]={q,v:views,t:now};
    }
    if (!a.ferdi && say && tapildi<=say && !j.data.some(m=>m.insights?.data?.length)) {a.ferdi=true;delete a.after;}
    else a.after=j.paging?.next && j.paging.cursors?.after || "";
    const icmal=topla(Object.values(a.rows));
    if (icmal.say && (tapildi || !state.igBaxis)) state.igBaxis={...icmal,t:now};
    state.igBaxisHal={t:now,k:icmal.say?"ok":"bos",ferdi:!!a.ferdi};
    // İlk 100 nümunəni az yükdə tez topla. Sonra saatda altı səhifə.
    const ara=a.ferdi?300000:icmal.say<100 && yuk<50?120000:600000;
    state.igSonra=now+(a.after || a.ferdi && say && j.data.length>4 ?ara:6*3600000);
    log("v2 mix: Instagram Reels baxışları "+icmal.say+", mövzular "+Object.keys(icmal.bal).length);
  } catch(e) {
    if(e.message==="100")delete state.igArxiv?.after;
    state.igBaxisHal={t:now,k:"xeta",kod:/^\d+$/.test(e.message)?e.message:"sorgu"};
    state.igSonra=now+1800000;
    log("v2 mix: Instagram baxışları alınmadı "+(/^\d+$/.test(e.message)?e.message:""));
  } finally {mesgul.delete(state);}
}
// Tək viral video bütün sıralamanı dəyişməsin. Medianı kiçik
// nümunələrdə ümumi mediana yaxınlaşdır, mövzu təkrarı cəzasını saxla.
function topla(rows) {
  const qruplar=new Map();
  const median=a=>{
    a.sort((a,b)=>a-b);
    const i=Math.floor(a.length/2);
    return !a.length?0:a.length%2?a[i]:(a[i-1]+a[i])/2;
  };
  const umum=median(rows.map(r=>r.v));
  for(const {q,v} of rows) {
    if(!q || ["pisik","futbol","kino","hava"].includes(q)) continue;
    if(!qruplar.has(q))qruplar.set(q,[]);
    qruplar.get(q).push(v);
  }
  const bal={},orta={};
  for(const [q,list] of qruplar) {
    const m=median(list),n=list.length;
    orta[q]=[n,m];
    if(n>=2 && umum>0)bal[q]=Math.round(Math.min(6,Math.max(-3,4*Math.log2((m*n/umum+3)/(n+3))))*10)/10;
  }
  return {say:rows.length,umum,orta,bal};
}
module.exports={yenile,topla};
