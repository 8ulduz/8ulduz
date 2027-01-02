"use strict";
// Canlı paylaşım (VIDEO_V2_CANLI=1). Facebook və Instagram — mövcud Graph yolu. YouTube — resumable yükləmə.
// TikTok yalnız qaralama (inbox). Kölgə rejimində bu modul çağırılmır.
const fs = require("fs");
const C = require("./catdir.cjs");
const Son = require("./son-kadr.cjs");
const Hava = require("./hava.cjs");
const { gizle } = require("./log.cjs");

// Hesab növbəsində gözləmiş faylı da məhz göndəriş üçün oxunanda tutuşdur.
function temizMontaj(file,x,{env,log,tesdiq}) {
  if (env.GITHUB_ACTIONS !== "true" && env.VIDEO_V2_CANLI !== "1") return true;
  if (Son.temiz(x,file) && (!tesdiq || tesdiq === x.temizIz)) return true;
  log("v2 post: son kadr yoxlaması bu fayla aid deyil");
  return false;
}

function metaOf(x, { metaKredit = false } = {}) {
  const hava = !x.sahib && Hava.ozumuz(x);
  // TikTok son həddi ilkin dərc vaxtı ilə birlikdə yoxlayır.
  // Eyni xəbərin daha erkən vaxtı tapılıbsa, onu saxla. Montajın
  // yaranma vaxtı mənbədə çatışmayan tarixin əvəzi deyil.
  const at = Date.parse(x.publishedAt || "");
  const publishedAt = !hava && Number.isFinite(x._derc) && x._derc > 0 && x._derc < at
    ? new Date(x._derc).toISOString() : x.publishedAt;
  // FB və Instagram özləri kredit əlavə edir. YouTube və TikTok üçün
  // diktor mətni ilə yanaşı Open-Meteo atribusiyasını da saxla.
  const text = hava && metaKredit ? x.summary : x.text || x.title;
  return {
    id: String(x.id).slice(0, 80), title: x.title, text, summary: hava ? text : x.tesvir || x.text || "",
    publishedAt, xeberSon: x.xeberSon, duration: x.duration, link: x.link || "https://8ulduz.az/", sourceUrl: x.sayt || x.link || "", source: x.source || "8ulduz",
    tur: x.kino ? "kino" : "xeber", kind: x.nov === "x" ? "x" : x.nov === "hesab" ? "hesab" : x.kino ? "kino" : "kanal",
    ...(hava ? { tur:"hava", kind:"hava", category:"hava", day:x.day, hashtags:x.hashtags } : {}),
    // lang paylaşımın dilidir. dil isə boru.cjs-də yoxlanmış orijinal danışıqdır.
    ...(x.kino && x.dil === "az" && x.film ? { kino:true, dil:x.dil, film:x.film } : {}),
    sayt: x.sayt || "", lang: "az", own: true, createdAt: new Date().toISOString(), cover_s: 1.5, aigc: false,
    sahib: x.sahib ? 1 : 0, sahibBot: x.sahib ? 1 : 0,
  };
}
const { hedefler, fbSehife, qaralamaYeri, gonderisBagli, serbestXeber } = require("./ritm.cjs");
// Hazır video bir şəbəkəyə çıxıbsa və ya 10 dəqiqə içində göndəriş
// başlayıbsa, qalan hesablar gecikməyə görə kəsilmir. Təkrar və təhlükəsizlik qalır.
const vaxtBitdi = x => Boolean(x.xeberSon && !x.davam && Date.now() >= x.xeberSon);
function qebzVar(x,state,net) {
  const uygun = p => p.id===String(x.id) && (!p.hash || !x.hash || p.hash===x.hash) &&
    p.nets?.some(n=>net ? n===net : ["instagram","facebook","youtube"].includes(n));
  return state?.posted?.some(uygun) || state?.evvel?.some(uygun);
}
function davamEt(x, state) {
  if (!x || x.sahib) return;
  // Vaxtında başlamış yükləmə tamamlanır. Faktiki ilk dərcdən
  // dərhal əvvəl vaxt və həmin vaxtadək gələn qəbzlər yenidən yoxlanır.
  if (qebzVar(x,state) || (x.xeberSon && Date.now() < x.xeberSon)) x.davam = true;
}
function fbLimit(e) {
  const msg = e?.message || "";
  return [4,17,32,613].includes(Number(e?.code)) ||
    /\b(?:too many requests|rate[ -]limit(?:ed|ing)?|limit how often you can (?:post|publish))\b/i.test(msg) ||
    /\b(?:request|publishing|publication|reels?) limit (?:reached|exceeded)\b/i.test(msg) ||
    /\b(?:reached|exceeded) (?:(?:the|your|its|a|daily|hourly|page|content) ){0,4}(?:request|publishing|publication|reels?) limit\b/i.test(msg);
}
function retrySon(r, now) {
  const s = String(r.headers?.get?.("retry-after") || "").trim();
  const vaxt = /^\d+$/.test(s) ? now + Number(s)*1000 : /^[a-z]{3}, /i.test(s) ? Date.parse(s) : NaN;
  return vaxt > now && Number.isFinite(new Date(vaxt).getTime()) ? vaxt : 0;
}
function fbFasile(state, r, log) {
  const now = Date.now(), son = retrySon(r,now) || now + 3600e3;
  const fasilə = state.fasileSon ||= {};
  fasilə.facebook = Math.max(fasilə.facebook || 0, son);
  log(`v2 post: facebook — sorğu həddi, ${Math.ceil((fasilə.facebook-now)/60000)} dəq fasilə`);
}
// Graph köməkçiləri HTTP statusunu və başlıqları nəticəyə daşımır.
// Yalnız Facebook cavabının error sahəsinə bax, dərc mətninə yox.
function fbSorqu(f, state, log) {
  return async (...args) => {
    if (state.fasileSon?.facebook > Date.now()) throw Error("Facebook sorğu həddinə görə gözləyir");
    const r = await f(...args);
    if (r.status === 429) { fbFasile(state,r,log); return r; }
    return { ok:r.ok, status:r.status, headers:r.headers, json:async () => {
      const j = await r.json();
      if (fbLimit(j?.error)) fbFasile(state,r,log);
      return j;
    } };
  };
}
// Meta-da artıq emal olunan faylı 60-cı saniyədə atıb eyni videonu
// sıfırdan yükləmə. Son vaxt ilk mənbədən hesablanır.
function metaEnv(env,x) {
  const e = { ...env, VIDEO_XEBER_CANLI:"1" };
  // Yerli xəbərlər, şəxsi əmrlər və imzalı təsdiqlər son API yerlərindən də
  // istifadə edir. Hesabın öz 24 saatlıq həddi dərcdən qabaq yoxlanır.
  const yerli = x.yerliXeber===true && serbestXeber(env,x);
  if (yerli || (env.VIDEO_META_REDAKSIYA==="1" && (x.sahib || x.botTesdiq))) e.IG_KVOTA_PAY="0";
  if (yerli) e.VIDEO_FB_QEBZ="1";
  if (x.xeberSon && (!x.davam || x.xeberSon>Date.now()) && !e.VIDEO_IG_WAIT_S)
    e.VIDEO_IG_WAIT_S=String(Math.max(1,Math.ceil((x.xeberSon-Date.now())/1000)));
  return e;
}
// Yalnız Meta-da dərc edilməmiş konteyner hazırla. Növbə və qəbz
// dəyişmir. Əsl dərc yenə sahibCehd rezervindən sonra gedir.
async function igHazirla(file,x,{env,fetch:f,log,state}) {
  if (!x.sahib || gonderisBagli(state,"instagram",x) || !Son.temiz(x,file) || !require("../ig-url.cjs").cfgOf(env)) return null;
  const buf=fs.readFileSync(file), iz=x.temizIz;
  const n=require("../sosial-video.cjs").networks(metaEnv(env,x)).find(n=>n.name==="instagram");
  if (!n || await n.prepare(f,log)===false || gonderisBagli(state,"instagram",x)) return null;
  const r=await n.post(metaOf(x,{metaKredit:true}),buf,f,log,async()=>"yalnız hazırlıq",{konteynerYalniz:true});
  if (!r?.ok || !r.konteyner || !r.cap) return null;
  log("v2 post: instagram — növbə üçün konteyner hazırdır");
  return {id:r.konteyner,cap:r.cap,t:Date.now(),iz,ig:n.ig};
}
async function fbIg(file, x, deps) {
  if (!temizMontaj(file,x,deps)) return [];
  davamEt(x, deps.state);
  const { env, fetch: f, log, qebz, yalniz, derc, state } = deps;
  const buf = fs.readFileSync(file), meta = metaOf(x,{metaKredit:true}), posted = [];
  const envIg = metaEnv(env,x);
  const nets = require("../sosial-video.cjs").networks(envIg).filter(n => !yalniz || yalniz.includes(n.name));
  // Yerli qəbzi dərhal qeyd et. Uzaq yazının bitməsini göndərişin
  // yekununda gözlə ki, hesab növbəsi növbəti videoya açılsın.
  const qebzler = [];
  async function qebziYaz(net, id) {
    try { await qebz?.(net, id); }
    catch { log(`v2 post: ${net} — qəbz saxlanılmadı`); }
  }
  await Promise.all(nets.map(n => {
    // Bir təzə xəbər sahibi gözləyərkən də emal oluna bilər. İctimai
    // yazı isə yalnız hesabın ortaq növbəsində və öz rezervi ilə gedir.
    const tez=n.name==="instagram" && !x.sahib && Number.isFinite(x.xeberSon) && x.xeberSon>0;
    const bas=Date.now();
    let dercBasladi=false;
    const dercSira=tez ? fn=>{
      const hazir=Date.now();
      return C.hesab(n.name,x,async()=>{
        if ((vaxtBitdi(x) && !x.davam) || gonderisBagli(state,n.name,x)) return {skip:"dərc vaxtı bağlıdır"};
        if (!temizMontaj(file,x,deps)) return {skip:"montaj dəyişib"};
        log(`v2 merhele: instagram hazırlıq ${Math.round((hazir-bas)/1000)} s, növbə ${Math.round((Date.now()-hazir)/1000)} s, qalıb ${Math.floor((x.xeberSon-Date.now())/1000)} s`);
        return fn();
      });
    } : undefined;
    // Yükləmə on dəqiqəni keçə bilməz. Başlamış dərcin cavabı,
    // görünmə yoxlaması və müvəqqəti faylın silinməsi isə tamamlanmalıdır.
    const igSorqu=async (url,opt={})=>{
      if (dercBasladi || opt.method==="DELETE") return f(url,opt);
      const qalan=x.xeberSon-Date.now();
      if (qalan<=0 && !x.davam) throw Error("10 dəqiqə həddi");
      if (x.davam) return f(url,opt);
      const son=AbortSignal.timeout(Math.ceil(qalan));
      return f(url,{...opt,signal:opt.signal ? AbortSignal.any([son,opt.signal]) : son});
    };
    return C.hesab(tez ? "instagram-hazirliq" : n.name,x,async () => {
      try {
        // Rezervdən bəri əvvəlki göndəriş bu hesabı fasiləyə sala bilər.
        if (gonderisBagli(state,n.name,x)) return;
        const basladi=Date.now();
        const sor = n.name === "facebook" && state ? fbSorqu(f,state,log) : tez ? igSorqu : f;
        if (await n.prepare(sor, log) === false) { log(`v2 post: ${n.name} — hazır deyil`); return; }
        if (vaxtBitdi(x) || gonderisBagli(state,n.name,x)) return;
        const qadağa = () => {
          if (x.xeberSon && Date.now()>=x.xeberSon && (x.yerliXeber || (!posted.length && !qebzVar(x,state)))) return "10 dəqiqə həddi";
          if (!x.sahib && !x._berpa && qebzVar(x,state,n.name)) return "hesabın qəbzi artıq var";
          if (gonderisBagli(state,n.name,x)) return "hesab fasiləsi";
          if (!temizMontaj(file,x,deps)) return "montaj dəyişib";
          if (state && require("./ritm.cjs").xeberHeddi(state,n.name,x,env,Date.now())) return "əvvəlki videodan 15 dəqiqə keçməyib";
          return "";
        };
        const dercOnu = async () => {
          const sebeb = qadağa();
          if (sebeb) return sebeb;
          if (x.yerliXeber && x.xeberSon) {
            const t=Date.now();
            log("v2 merhele: "+n.name+" ilk növbə "+(basladi-bas)+" ms, dərcə hazırlıq "+(t-basladi)+" ms, qalıb "+Math.floor((x.xeberSon-t)/1000)+" s");
          }
          dercBasladi=true;
          derc?.(n.name);
          return "";
        };
        const dercOpts = tez ? {dercSira,sonVaxt:x.davam ? undefined : x.xeberSon,fon:C.izle} : {};
        // Uzun Facebook videosu birbaşa dərc olunur. Reels və Instagram isə
        // konteyneri hazırlayandan sonra, məhz dərc sorğusundan əvvəl yoxlanır.
        if (n.name === "facebook" && fbSehife(x) && await dercOnu()) return;
        const on = n.name==="instagram" && x.sahib && deps.igOn ? await deps.igOn : null;
        if (deps.igOn && n.name==="instagram" && gonderisBagli(state,n.name,x)) return;
        const onKonteyner = on && on.ig===n.ig && on.iz===x.temizIz &&
          Date.now()-on.t<6*3600e3 && Son.temiz(x,file) ? on : null;
        const r = await n.post({ ...meta }, buf, sor, log, dercOnu, {onKonteyner,...dercOpts});
        if (r?.ok && (r.id || r.link)) {
          posted.push({ net: n.name, id: r.id || "", link: r.link || "" });
          qebzler.push(qebziYaz(n.name, r.id));
          log(`v2 post: ${n.name} — ${r.link || r.id}`);
        }
        else {
          if (state && n.name==="instagram" && r?.igDolu) {
            // Kvota sürüşəndir. Növbəti cəhddə yenə hesabın özündən soruş.
            const son=state.fasileSon ||= {};
            son.instagram=Math.max(son.instagram || 0,Date.now()+60000);
          }
          const sebeb = String(r?.skip || r?.error || (vaxtBitdi(x)?"10 dəqiqə həddi":"alınmadı"));
          log(`v2 post: ${n.name} — ${gizle(sebeb, env).slice(0, 180)}`);
          if (n.name === "instagram" && /ProcessingFailedError/.test(sebeb) && !dercBasladi && !x._igYeniden && !qadağa()) {
            x._igYeniden = true;
            const olcu = require("./media.cjs").probe(file);
            const kod = await require("../sosial-video.cjs").igKodla(buf, Math.min(buf.length, 12e6), olcu?.duration || Number(x.duration) || 30, log, {
              argsOf: (inp, out, hedefB, dur) => require("../sosial-video.cjs").igKodlaArgs(inp, out, hedefB, dur).flatMap(a => a === "copy" ? ["aac", "-b:a", "128k"] : [a]),
            });
            if (kod && !qadağa()) {
              log("v2 post: instagram — fayl IG formatına yenidən kodlandı, bir dəfə təkrar");
              const r2 = await n.post({ ...meta }, kod, sor, log, dercOnu, dercOpts);
              if (r2?.ok && (r2.id || r2.link)) {
                posted.push({ net: n.name, id: r2.id || "", link: r2.link || "" });
                qebzler.push(qebziYaz(n.name, r2.id));
                log(`v2 post: ${n.name} — ${r2.link || r2.id}`);
              } else log(`v2 post: ${n.name} — təkrar alınmadı: ${gizle(r2?.skip || r2?.error || "alınmadı", env).slice(0, 140)}`);
            }
          }
        }
      } catch (e) { log(`v2 post: ${n.name} — ${gizle(e.message || e, env).slice(0, 160)}`); }
    });
  }));
  await Promise.all(qebzler);
  return posted;
}
// API-nin error.errors və error.details sahələri eyni hədd üçün fərqli
// kodlar qaytara bilər. Cavabın sərbəst mətnindən rədd qərarı çıxarma.
function ytHedd(r) {
  const kod = typeof r?.reason==="string" ? r.reason.replaceAll("_","").toLowerCase() : "";
  if (kod==="uploadlimitexceeded") return "uploadLimitExceeded";
  if (kod==="quotaexceeded" || kod==="dailylimitexceeded") return "quotaExceeded";
  if (kod==="ratelimitexceeded" || kod==="userratelimitexceeded" || r?.status===429) return "rateLimitExceeded";
  return "";
}
// Kanalın gündəlik yükləmə həddi 24 saatlıq pəncərədir, ən köhnə yükləmə
// çıxanda yer açılır (docs/youtube.md). Həddin dəqiq vaxtı məlum olmadığı
// üçün ən gec iki saatdan bir yoxlanır. Digər hesablar gözləmir.
function ytFasile(state, sebeb, YT, log, now = Date.now()) {
  if (!state || !sebeb) return;
  if (sebeb==="rateLimitExceeded") {
    const fasilə=state.fasileSon ||= {};
    if (!(fasilə.youtube>now)) fasilə.youtube=now+60000;
    log(`v2 post: youtube — sorğu həddi, ${Math.ceil((fasilə.youtube-now)/60000)} dəq fasilə`);
    return;
  }
  const gun = 86400e3, vaxtlar = [...(state.evvel || []),...(state.posted || [])]
    .map(p => p.nets?.includes("youtube") ? p.vaxt?.youtube || 0 : 0).filter(t => t > now-gun);
  const son = sebeb === "quotaExceeded" ? YT.quotaReset(now)
    : Math.max(now+1800e3, Math.min(now+7200e3, vaxtlar.length ? Math.min(...vaxtlar)+gun+300e3 : 0));
  (state.fasileSon ||= {}).youtube = Math.max(state.fasileSon.youtube || 0, son);
  log(`v2 post: youtube — gündəlik yükləmə həddi, 24 saatda ${vaxtlar.length} video, ${Math.ceil((state.fasileSon.youtube-now)/60000)} dəq fasilə`);
}
// OAuth və yükləmə cavabında məxfi məlumat ola bilər. Yalnız tanınan
// kodları qeyd et, xəta mətnini və sessiya ünvanını jurnala çıxarma.
const ytMuveqqeti = new Set(["network","TimeoutError","ETIMEDOUT","ECONNRESET","EAI_AGAIN","EPIPE",
  "UND_ERR_CONNECT_TIMEOUT","UND_ERR_HEADERS_TIMEOUT","UND_ERR_BODY_TIMEOUT","UND_ERR_SOCKET",
  "temporarily_unavailable","server_error","http_500","http_502","http_503","http_504"]);
function ytKod(e) {
  if (e?.name==="AbortError" || e?.name==="TimeoutError") return e.name;
  const k = e?.cause?.code || e?.code || e?.reason;
  if (ytMuveqqeti.has(k) || ["invalid_grant","invalid_client","unauthorized_client","invalid_request",
      "access_denied","invalid_scope","insufficientPermissions","forbidden","invalidMetadata","quotaExceeded",
      "uploadLimitExceeded","rateLimitExceeded","userRateLimitExceeded","sessiya_yoxdur","sessiya_köhnəlib",
      "range","upload","vaxt","fasilə","ENOENT","EACCES"].includes(k) || (typeof k==="string" && /^http_[1-5]\d\d$/.test(k))) return k;
  return e instanceof SyntaxError ? "cavab oxunmadı" : e instanceof TypeError ? "sorğu alınmadı" : "tanınmayan cavab";
}
async function youtube(file, x, deps) {
  const { env, fetch: f, log, derc, state } = deps;
  const bagli = (ara=0) => (x.xeberSon && Date.now()+ara >= x.xeberSon) || gonderisBagli(state,"youtube",x);
  if (bagli() || !temizMontaj(file,x,deps)) return null;
  if (!env.YOUTUBE_CLIENT_ID || !env.YOUTUBE_CLIENT_SECRET || !env.YOUTUBE_REFRESH_TOKEN) { log("v2 post: youtube — açar yoxdur"); return null; }
  let merhele="hazırlıq", sebeb="", gozle=false;
  const xeta = (kod,tekrar=false) => log(`v2 post: youtube — ${merhele} — ${kod}` +
    (["uploadLimitExceeded","quotaExceeded"].includes(kod) ? ": hədd" : "") + (tekrar ? ", bir dəfə təkrar" : ""));
  // Eyni hesabda növbəti tapşırıq da Retry-After müddətini gözləsin.
  const vaxtVer = r => {
    if (!(r.status>=400)) return false;
    const now=Date.now(), son=retrySon(r,now) || (r.status===429 ? now+60000 : 0);
    if (son && state) {
      const fasilə=state.fasileSon ||= {};
      fasilə.youtube=Math.max(fasilə.youtube || 0,son);
    }
    return !!son;
  };
  // token() şəbəkə xətalarını birləşdirir. Əsl növü burada ayır ki,
  // ləğv edilmiş sorğu və ya sertifikat xətası avtomatik təkrarlanmasın.
  const sor = async (...args) => {
    if (gozle || bagli()) {
      sebeb ||= "fasilə";
      throw Error("bağlıdır");
    }
    sebeb="";
    try {
      const r = await f(...args);
      gozle = vaxtVer(r) || (r.status>=400 && r.status<500);
      return r;
    } catch (e) {
      sebeb=ytKod(e);
      gozle=!ytMuveqqeti.has(sebeb);
      throw e;
    }
  };
  try {
    const YT = require("../youtube.cjs"), buf = fs.readFileSync(file);
    const opt = { ...YT.options(env), xeberSon: x.xeberSon || null, retryMs: 1000, notify: false };
    merhele="token";
    let tok;
    try { tok=await YT.token(sor,env); }
    catch (e) {
      const kod=sebeb || ytKod(e);
      if (gozle || !ytMuveqqeti.has(kod) || bagli(opt.retryMs)) throw e;
      xeta(kod,true);
      await new Promise(r=>setTimeout(r,opt.retryMs));
      if (bagli()) return null;
      tok=await YT.token(sor,env);
    }
    if (bagli()) return null;
    // startUpload özü bir dəfə təkrarlayır. Hər iki sorğunun qabağında
    // vaxt və fasilə sor() daxilində yenidən yoxlanır.
    merhele="sessiya";
    const session = await YT.startUpload(sor, tok.access, YT.resourceOf(metaOf(x), opt), buf.length, opt);
    if (!session?.session) {
      const hedd = ytHedd(session);
      ytFasile(state,hedd,YT,log);
      xeta(hedd || sebeb || ytKod(session));
      return null;
    }
    if (bagli()) return null;
    // Yalnız bu sessiyada qalan baytları sendFile özü yoxlayır. Cavab
    // itəndə yeni sessiya və ya yeni ictimai göndəriş açılmır.
    merhele="fayl";
    derc?.("youtube");
    const faylSor = async (...args) => {
      const r=await f(...args);
      gozle=vaxtVer(r);
      return r;
    };
    const sent = await YT.sendFile(faylSor, session.session, buf, {...opt,v2Fasile:probe=>gozle || (!probe && bagli())});
    if (!sent?.ok) {
      const hedd = ytHedd(sent);
      if (hedd && !sent.probe && (sent.status==null || (sent.status>=400 && sent.status<500)))
        deps.dercYox?.("youtube");
      ytFasile(state,hedd,YT,log);
      xeta(hedd || ytKod(sent));
      return null;
    }
    const id = sent.video?.id || "", status = sent.video?.status || {};
    if (!id || ["rejected","failed","deleted"].includes(status.uploadStatus) ||
        (status.privacyStatus && status.privacyStatus !== "public")) {
      log("v2 post: youtube — açıq dərc təsdiqlənmədi");
      return null;
    }
    log(`v2 post: youtube — ${id}`);
    return { net: "youtube", id, link: `https://youtu.be/${id}` };
  } catch (e) {
    xeta(sebeb || ytKod(e));
    return null;
  }
}
const tiktok = (file,x,deps) => C.hesab("tiktok",x,() => {
  if (gonderisBagli(deps.state,"tiktok",x) || !temizMontaj(file,x,deps)) return null;
  // Əvvəlki yükləmə gözləyərkən son yer dolmuş ola bilər. Yalnız
  // ayrıca gələn təsdiqli qaralamanın öz rezervi yoxdur.
  if (deps.qaralamaSon) {
    const now = Date.now();
    if (now >= deps.qaralamaSon || !qaralamaYeri(deps.state,now,deps.env,x)) return null;
    deps = {...deps,now};
  }
  return require("./qaralama.cjs").tiktok(file,x,deps);
});
// Yalnız xətanın növü: ünvan, açar və cavabın mətni qeydə düşmür.
const xetaNovu = e => /^(TimeoutError|AbortError)$/.test(e?.name) ? "vaxt bitdi" :
  e instanceof SyntaxError ? "cavab oxunmadı" : /^Kanalın cavabı/.test(e?.message) ? "cavab dəqiq deyil" :
  e instanceof TypeError ? "şəbəkə xətası" : "naməlum xəta";
async function paylas(file, x, deps) {
  if (!x?.sahib && Hava.proqnoz(x)) {
    if (!Hava.ozumuz(x) || !Son.temiz(x,file)) {
      deps.log("v2 post: yalnız 8ulduz.az-ın yoxlanmış hava buraxılışı paylaşılır");
      return [];
    }
  } else if (!(x?._capraz && Son.temiz(x, file)) && !require("./sahib.cjs").fayldir(x) && !(x?._kataloq && x.kino && x.dil === "az" && x.film) && !require("./menbe.cjs").urlOlur(x?.url || "",x)) {
    deps.log("v2 post: " + (x?.id || "") + " — real görüntü deyil, capraz " + (x?._capraz ? "1" : "0") + ", təmiz " + (Son.temiz(x, file) ? "1" : "0"));
    return [];
  }
  davamEt(x, deps.state);
  if (vaxtBitdi(x)) return [];
  const yalniz = hedefler(deps.env, x).filter(n => !deps.yalniz || deps.yalniz.includes(n));
  // Dərc sorğusunun cavabı itəndə ikinci ictimai paylaşım təhlükəlidir.
  // Qaralama isə əvvəlcədən saxlanmış publish_id ilə yenidən yoxlanır.
  const sorusuldu = new Set();
  const d = { ...deps, yalniz, derc: n => sorusuldu.add(n), dercYox: n => sorusuldu.delete(n) };
  const catdi = async r => {
    if (r?.net) {
      try { await deps.qebz?.(r.net,r.net==="youtube" || r.net==="telegram" ? r.id : undefined); }
      catch { deps.log("v2 post: " + r.net + " — qəbz saxlanılmadı"); }
    }
    return r;
  };
  const isler = [];
  if (yalniz.some(n => n === "facebook" || n === "instagram")) isler.push(["meta", fbIg(file,x,d)]);
  if (yalniz.includes("youtube")) isler.push(["youtube", C.hesab("youtube",x,() => youtube(file,x,d)).then(catdi)]);
  if (yalniz.includes("tiktok")) isler.push(["tiktok", tiktok(file,x,d).then(catdi)]);
  if (x.sahib && yalniz.includes("telegram")) isler.push(["telegram", C.hesab("telegram",x,async () => {
    if (!d.env.TELEGRAM_BOT_TOKEN || !d.env.TELEGRAM_CHAT) return null;
    if (gonderisBagli(d.state,"telegram",x) || !temizMontaj(file,x,d)) return null;
    d.derc("telegram");
    const r = await require("./kanal.cjs").gonder(file,x,d);
    if (!r) sorusuldu.delete("telegram"); // API açıq şəkildə qəbul etmədi
    return r;
  }).then(catdi)]);
  const results = await Promise.allSettled(isler.map(([,is]) => is));
  const posted = [];
  for (const [i,r] of results.entries()) {
    if (r.status === "rejected") deps.log("v2 post: " + isler[i][0] + " — göndəriş alınmadı (" + xetaNovu(r.reason) + ")");
    else if (r.value) posted.push(...[r.value].flat());
  }
  const qalan = yalniz.filter(n => !posted.some(p => p.net === n));
  Object.defineProperties(posted, {
    tekrar: { value: qalan.filter(n => !sorusuldu.has(n)) },
    qeyriMueyyen: { value: qalan.filter(n => sorusuldu.has(n)) },
  });
  return posted;
}
module.exports = { metaOf, paylas, fbIg, youtube, tiktok, hedefler, igHazirla };
