"use strict";
// Sahib təsdiq gözləyən videonun başlığını dəyişir. Video orijinal mənbədən
// yeni başlıqla hazırlanır və YENİDƏN təsdiqə gedir. Başlıq dərc icazəsi deyil.
const D = require("./duyme.cjs"), T = require("./tesdiq.cjs"), Q = require("./qayda.cjs");
const V = require("../veziyyet.cjs");
const GUN = 86400e3;
const kilid = q => "onbaxis-" + q.token + "-" + q.mesaj;
const SAHE = ["id","url","link","source","hesab","kanal","sayt","text","publishedAt","_avtoId","_tgApi"];
const islenib = (state,id) => [...(state.posted || []).map(p=>p?.id),...(state.sahibBitdi || [])].some(v=>String(v)===String(id));
function menbe(state,q,env) {
  const qeyd = state.onbaxis?.[kilid(q)];
  try {
    const x = qeyd && V.unseal(qeyd,env.TELEGRAM_BOT_TOKEN,kilid(q))?.x;
    return x && T.tokenOf(x.id) === q.token ? x : null;
  } catch { return null; }
}
// Yeni imzalı əmrləri vəziyyətə yazır. Mətn orada da şifrəli qalır.
function qebul(state,list,{env,now,log=()=>{},bildir=async()=>{}}) {
  const hal = state.basliqEmr ||= {};
  for (const [k,e] of Object.entries(hal)) if (now-e.q.t > 2*GUN) delete hal[k];
  if (!env.SAHIB_TELEGRAM || !env.TELEGRAM_BOT_TOKEN) return;
  for (const q of list) {
    if (q?.qerar !== "basliq" || now-q.t > GUN || q.t > now+30000 || hal[kilid(q)]?.q.t >= q.t) continue;
    const title = D.basliqAc(q,env);
    if (!title) continue;
    const k = kilid(q), x = menbe(state,q,env), e = hal[k] = {q};
    const red = !x ? "Bu önbaxışın mənbəyi artıq saxlanmır. Videonun linkini yeni başlıqla göndərin." :
      islenib(state,x.id) ? "Bu video artıq göndərilib. Başlığı dəyişmədim." :
      x.kino || x._kataloq || !x.url ? "Bu videonun başlığını dəyişmək olmur. Linkini yeni başlıqla göndərin." :
      !Q.menaliBasliq(title, { sahib: true }) ? "Başlıq dil və məzmun yoxlamasından keçmədi. Videoya cavab olaraq başqa başlıq yazın." :
      !require("../video-xeber.cjs").sabitBasliq(title) ? "Başlıq uzundur, bütöv yerləşmir. Videoya cavab olaraq daha qısa başlıq yazın." : "";
    if (red) {
      e.bitdi = true;
      void Promise.resolve(bildir(env,red)).catch(()=>false);
    } else {
      // Yer gözləyən əvvəlki təsdiq köhnə başlığa aid idi.
      if (state.botEmr?.[k] && state.botEmr[k].t < q.t) state.botEmr[k].bitdi = true;
      // Eyni videonun əvvəlki başlıq əmri bağlanır.
      for (const [ad,v] of Object.entries(hal)) if (ad !== k && v.q.token === q.token) v.bitdi = true;
    }
    log("v2 başlıq: " + q.token + " " + (red ? "qəbul edilmədi" : "qəbul edildi"));
  }
  for (const q of list) if (q?.qerar === "redd" && hal[kilid(q)]?.q.t < q.t &&
    q.imza === D.imza(env.TELEGRAM_BOT_TOKEN,q)) hal[kilid(q)].bitdi = true;
}
// Gözləyən əmrləri namizəd siyahısının əvvəlinə qoyur, eyni postun adi nüsxəsini çıxarır.
function qat(state,list,{env,now}) {
  const yeni = [];
  for (const [k,e] of Object.entries(state.basliqEmr || {})) {
    if (e.bitdi || now-e.q.t > GUN) continue;
    const x = menbe(state,e.q,env), title = D.basliqAc(e.q,env);
    if (!x || !title || islenib(state,x.id)) { e.bitdi = true; continue; }
    const y = Object.fromEntries(SAHE.filter(s=>x[s]!=null).map(s=>[s,x[s]]));
    yeni.push({...y,title,_tgBasliq:title,sahib:true,sahibBot:1,nov:"sahib",_sahibImzali:true,
      gelib:new Date(e.q.t).toISOString(),_yeniBasliq:k,_asl:{nov:x.nov,m:x.m}});
  }
  return yeni.length ? [...yeni,...list.filter(x=>!yeni.some(y=>y.id===x.id))] : list;
}
// Hazır videonun önbaxış nüsxəsi adi təsdiq videosudur, şəxsi tapşırıq deyil.
function onbaxis(sec) {
  const {sahib,sahibBot,_sahibImzali,_yeniBasliq,_asl,_yeniden,gelib,...x} = sec;
  return {...x,nov:_asl?.nov,m:_asl?.m,_az:false};
}
function bitdi(state,k) { if (state.basliqEmr?.[k]) state.basliqEmr[k].bitdi = true; }
module.exports = { qebul, qat, onbaxis, bitdi };
