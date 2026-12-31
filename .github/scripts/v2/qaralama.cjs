"use strict";
// Eyni hesabın bütün göndərişləri eyni şifrəli token zəncirini və publish_id jurnalını işlədir.
const V = require("../veziyyet.cjs"), TT = require("../tiktok.cjs");
const Q = require("./qayda.cjs");
const { gonderisBagli } = require("./ritm.cjs");
const fs = require("node:fs"), crypto = require("node:crypto");
const iz = file => crypto.createHash("sha256").update(fs.readFileSync(file)).digest("hex");

async function anbar(env, f) {
  const token = env.GITHUB_TOKEN || env.VIDEO_V2_GH_TOKEN;
  const key = env.TIKTOK_CLIENT_SECRET;
  if (!token || !key) throw Error("TikTok bağlantısı natamamdır");
  const url = "https://api.github.com/repos/8ulduz/8ulduz/contents/tiktok.json";
  const headers = { authorization: "Bearer " + token, "user-agent": "8ulduz-video-v2", "content-type": "application/json" };
  const oxu = async () => {
    const r = await f(url + "?ref=tiktok-veziyyet", { headers, signal: AbortSignal.timeout(12000) });
    if (!r.ok) throw Error("TikTok vəziyyəti oxunmadı");
    return r.json();
  };
  let { content, sha } = await oxu();
  const old = V.ac(JSON.parse(Buffer.from(content, "base64").toString()), key, "tiktok");
  if (typeof sha !== "string" || !sha || !old?.state) throw Error("TikTok vəziyyəti açılmadı");
  const state = old.state;
  let last = JSON.stringify(state);
  async function save() {
    const next = JSON.stringify(state);
    if (last === next) return;
    if (!V.tesdiq("tiktok", state, JSON.parse(last)).ok || !state.auth) throw Error("TikTok vəziyyəti qorundu");
    const content = Buffer.from(JSON.stringify(V.paket(state, key, "tiktok"))).toString("base64");
    let updated;
    try {
      const w = await f(url, { method: "PUT", headers, signal: AbortSignal.timeout(15000),
        body: JSON.stringify({ message: "TikTok qaralama vəziyyəti", branch: "tiktok-veziyyet", sha, content }) });
      if (w.ok) updated = (await w.json()).content?.sha;
    } catch { /* cavab itə bilər */ }
    if (typeof updated!=="string" || !updated.trim()) {
      // Başqasının SHA-sı ilə öz köhnə vəziyyətimizi yenidən yazmırıq.
      // Yalnız bu cəhdin şifrəli baytları tam eynidirsə yazı baş tutub.
      const son = await oxu();
      if (typeof son.sha!=="string" || !son.sha.trim() || typeof son.content!=="string" ||
          son.content.replace(/\s/g,"")!==content) throw Error("TikTok vəziyyəti təsdiqlənmədi");
      updated=son.sha;
    }
    if (!updated) throw Error("TikTok vəziyyəti yazılmadı");
    sha = updated;
    last = next;
  }
  return { state, save };
}
const C = require("./catdir.cjs"), H = require("./hal.cjs");
const sorgu = new WeakMap();
const hesabKes = new WeakMap();
async function hesabiYoxla(hal,state,env,f,now) {
  const kes=hesabKes.get(hal);
  if (kes && kes.bagli===state.auth && now<kes.son) return;
  const auth=TT.unseal(state.auth,env.TIKTOK_CLIENT_SECRET);
  const netice=await TT.hesabUyumu(f,auth).catch(()=>"yoxlanmadi");
  hesabKes.set(hal,{bagli:state.auth,son:now+(netice==="yoxlanmadi"?300000:1800000),netice});
}
const xetaSon = new WeakMap();
// Yalnız sahibin şəxsi nəticə mesajı üçündür. hal faylı ictimaidir.
const destek = new WeakMap();
const ayar = env => ({ ...env, TIKTOK_MODE:"inbox", VIDEO_SONRA:"0", GUNLUK_PLAN:"1",
  TIKTOK_POLLS:"3", TIKTOK_POLL_MS:"2000" });
const catdi = e => Boolean(e?.p && e.v === "inbox" && ["SEND_TO_USER_INBOX","PUBLISH_COMPLETE"].includes(e.s));
const gozleyir = (g,now) => g.until > now && (g.sahib ? g.tekrar?.includes("tiktok") : g.yalnizTikTok && (g.q || g.avto)) &&
  now < (g.q?.t || g.rezT*1000 || g.t || now) + (g.qutuLimit && !g.avto ? Q.QUTU_LIMIT_MS : Q.QARALAMA_MS);
const imzali = (g,hal,env,now) => !!g.q && require("./novbe.cjs").qutuTesdiqi(g,hal,env,now);
// Yalnız artıq açıq jurnalda olan dərc vaxtlarını tutuşdur. API-nin
// bildiriş statusu telefonda görünməni sübut etmir. Yad rezerv, özəl
// video, köhnə və alınmayan status siyahıya düşmür.
function gozleyenVaxtlar(hal,state,now) {
  const vaxtlar=[];
  for (const p of hal.posted || []) {
    const t=p.vaxt?.tiktok, e=state.posted?.[p.id];
    if (!Number.isSafeInteger(t) || !p.nets?.includes("tiktok") ||
        !p.nets.some(n=>["instagram","facebook","youtube"].includes(n)) ||
        !e?.p || e.v!=="inbox" || e.s!=="SEND_TO_USER_INBOX" || e.statusXeta ||
        !Number.isSafeInteger(e.checked) || e.checked*1000>now || now-e.checked*1000>120000 ||
        !Number.isSafeInteger(e.t) || e.t<p.t || now-e.t*1000>=86400000 ||
        (e.rezT!=null ? e.rezT!==p.t : Math.abs(t-e.t*1000)>120000)) continue;
    vaxtlar.push(t);
  }
  return vaxtlar.sort((a,b)=>a-b);
}
function yenile(hal, state, env, now, oyat) {
  const d = TT.inboxDurum(state,now,{...TT.options(ayar(env)),tezYoxla:env.TIKTOK_QUTU_TEZ==="1"});
  if (hal) {
    const bosaldi = ((hal.tiktok?.dolu || hal.tiktok?.qutuFasilesi) && !d.sonra) ||
      (hal.tiktok?.emal && !d.emal && !d.fasilə && !d.saatSon);
    // Beş köhnə qəbz qalanda da fasilə bitən kimi sahibin imzalı
    // tapşırığına hesab üzrə növbəti real cəhdi yoxlamaq imkanı ver.
    const sahibAcildi = hal.tiktok?.qutuFasilesi && !env.TIKTOK_MAX_DAY &&
      !d.fasilə && !d.saatSon && !d.statusXeta && !d.emal;
    let oyandi = false;
    const avtoAciq = !d.emal && !d.statusXeta && !d.fasilə && !d.saatSon &&
      !d.sahibYeri && (!env.TIKTOK_MAX_DAY || d.qutu<4);
    const yerArtib = avtoAciq && (hal.tiktok?.sahibYeri || hal.tiktok?.saatSon || hal.tiktok?.statusXeta);
    if (bosaldi || sahibAcildi || yerArtib) {
      // Təkcə qaralama gözləyirsə, digər hesabın təkrar vaxtına toxunmadan oyat.
      for (const g of hal.gozle || []) {
        if (!gozleyir(g,now) || (g.avto ? !avtoAciq :
            !bosaldi && !yerArtib && !g.sahib && !imzali(g,hal,env,now))) continue;
        oyandi = true;
        if (!g.sahib || g.tekrar.length===1) g.sonra = Math.min(g.sonra || now,now);
        else g.tikOyat = true;
      }
    }
    // Açıq jurnala yalnız say və vaxt çıxır. TikTok açarları və
    // publish_id həmişə şifrəli vəziyyətdə qalır.
    const kes=hesabKes.get(hal);
    hal.tiktok = {t:now, ...d, gozleyenVaxtlar:gozleyenVaxtlar(hal,state,now),
      ...(kes && kes.bagli===state.auth && now<kes.son && {hesab:kes.netice})};
    if (d.qutuFasilesi && state.inboxLog && /^[1-9]\d{2,19}$/.test(String(env.SAHIB_TELEGRAM || "").trim())) destek.set(hal,{t:state.inboxRejectedAt*1000,id:state.inboxLog});
    else destek.delete(hal);
    (hal.fasileSon ||= {}).tiktok = d.sonra;
    if (oyandi) oyat?.();
  }
  return d;
}
const saylar = d => "son 24 saatda dərc gözləyən bildiriş " + d.qutu + ", dərc edilib " + d.derc + ", emalda " + d.emal +
  (d.qutuFasilesi ? ", TikTok pending_share fasiləsi" : d.sahibYeri ? ", saatın son yeri sahib üçündür" : ", son saatda " + d.saatSay);
function sebeb(e, res, d, id) {
  const xeta = res.failed.find(([k])=>k===id || k==="token")?.[1];
  const kod = s => /^[a-z0-9_]{1,64}$/.test(s || "") ? s : "naməlum";
  if (e?.s?.startsWith("FAILED:")) return "TikTok rədd etdi (" + kod(e.s.slice(7)) + ")";
  if (e?.s === "upload_failed") return "fayl yüklənmədi";
  if (e?.p && res.statusXeta) return "status alınmadı, mövcud yükləmə yenidən yoxlanacaq";
  if (e?.p) return "yükləmə açılıb, qutu qəbzi gözlənilir";
  if (xeta) return "yükləmə açılmadı (" + kod(xeta) + ")";
  if (res.skipped.length) return "göndəriş yoxlamadan keçmədi";
  if (d.fasilə) return "TikTok fasiləsi " + new Date(d.fasilə).toISOString();
  if (d.saatSon) return "saatlıq hədd " + new Date(d.saatSon).toISOString();
  if (d.dolu && !res.wait) return "yerli qaralama həddi dolub, video növbədədir";
  return res.wait || "yükləmə başlamadı";
}
// Yeni video gəlməsə və ya montajın keşi itmiş olsa belə, açılmış
// yükləmənin statusunu eyni hesab kilidi altında oxu. Fayl göndərilmir.
// Şifrəli jurnaldakı təsdiq artıq etibarlıdır. Yeni status sorğuları və
// başqa videonun yazı xətası bu qəbzi saxlaya bilməz. Uzaq jurnala yazı
// hesabın göndəriş yerini tutmur, işçi çıxanda C.bitir onu gözləyir.
function gecikenQebzler(hal,state,env,f,now,log) {
  for (const [id,e] of Object.entries(state.posted || {})) {
    if (!catdi(e) || !Number.isSafeInteger(e.t) || now - e.t*1000 >= 25*3600e3) continue;
    const p = hal.posted.findLast(p => p.id===id && !p.capraz);
    if (!p || p.nets.includes("tiktok") || e.t < p.t || e.t*1000 > now ||
        (e.rezT != null ? e.rezT !== p.t : !p.hedefler?.includes("tiktok") && !p.cehdVaxt?.tiktok)) continue;
    C.izle(H.qebz(hal,p,env,f,{rezT:p.t,vaxt:e.t*1000})("tiktok"));
    log("v2 post: tiktok — gecikmiş qəbz (" + e.s + ")");
  }
}
function izle(hal, {env, fetch:f, log, now=Date.now(), oyat}) {
  const tez = hal.gozle?.some(g=>gozleyir(g,now));
  const vaxt = sorgu.get(hal);
  if (env.TIKTOK === "0" || !env.TIKTOK_CLIENT_KEY || !env.TIKTOK_CLIENT_SECRET ||
      !(env.GITHUB_TOKEN || env.VIDEO_V2_GH_TOKEN) || vaxt===Infinity || now < xetaSon.get(hal) ||
      (now < vaxt && !(tez && now >= hal.tiktok?.t + 30000))) return;
  if (tez) env={...env,TIKTOK_QUTU_TEZ:"1"};
  sorgu.set(hal,Infinity);
  let addim="jurnalın oxunması";
  return C.izle(C.hesab("tiktok",{},async () => {
    const {state,save} = await anbar(env,f);
    gecikenQebzler(hal,state,env,f,now,log);
    addim="status və hesabın yoxlanması";
    const v2SahibGozleyir = hal.gozle?.some(g=>gozleyir(g,now) && (g.sahib || imzali(g,hal,env,now)));
    const res = await TT.run({ videos:[], state, save, now, env:ayar(env), fetch:f, log:()=>{}, v2Icaze:()=>false, v2SahibGozleyir });
    if (!state.auth || res.failed.some(([k])=>k==="token")) throw Error();
    addim="jurnalın yazılması";
    await save();
    gecikenQebzler(hal,state,env,f,now,log);
    addim="qaralama sayının yenilənməsi";
    if (hal.tiktok?.qutu && !res.statusXeta) await hesabiYoxla(hal,state,env,f,now);
    const d = yenile(hal,state,env,now,oyat);
    if (res.statusXeta) hal.tiktok.statusXeta = true;
    log("v2 post: tiktok — " + (res.statusXeta ? "status natamamdır, " : "") + saylar(d));
    const ara = tez || d.emal || res.statusXeta ? 30000 : d.qutu>=4 || d.dolu || d.sahibYeri || d.qutuFasilesi ? 60000 : 300000;
    sorgu.set(hal, Math.min(now+ara, d.sonra || Infinity));
  }).catch(() => {
    if (hal.tiktok) hal.tiktok.statusXeta = true;
    xetaSon.set(hal,now+60000);
    sorgu.set(hal,now+60000);
    log("v2 post: tiktok — " + addim + " alınmadı, yenidən yoxlanacaq");
  }));
}
async function tiktok(file, x, { env, fetch: f, log, tesdiq, state:hal, tikSon, qutuLimit, now = Date.now() }) {
  if (env.TIKTOK === "0" || !env.TIKTOK_CLIENT_KEY || !env.TIKTOK_CLIENT_SECRET) return null;
  const razi = Boolean(tesdiq && tesdiq === iz(file));
  if (!razi && !Q.avtomatik(x)) return null;
  const meta = require("./paylas.cjs").metaOf(x);
  meta.rezT = hal?.posted?.findLast(p => p.id === String(x.id) && !p.capraz)?.t;
  const saat = () => env.GITHUB_ACTIONS === "true" ? Date.now() : now;
  const son = x.sahib ? Q.qaralamaSon(x,meta.rezT ? meta.rezT*1000 : now,qutuLimit && Number.isFinite(tikSon)) : Infinity;
  const muddet = Math.min(son, tikSon ?? Infinity);
  const aktual = () => {
    const vaxt = saat();
    return vaxt < muddet && !gonderisBagli(hal,"tiktok",x,vaxt);
  };
  if (!aktual()) { log("v2 post: tiktok — göndəriş bağlanıb və ya müddəti keçib"); return null; }
  if (razi) meta.sahibBot = 1;
  const video = { meta, file };
  const v2Berpa = v => v === video && Q.berpa(x,env,false,now) && x._berpa.nets.includes("tiktok") &&
    require("./son-kadr.cjs").temiz(x,file);
  // Eyni ID ilə saxlanan qəbzi də yalnız əsl əmrin özünə qaytar.
  if ((x._berpa || meta.id.startsWith("berpa-")) && !v2Berpa(video)) return null;
  const { state, save } = await anbar(env, f);
  if (!aktual()) return null;
  const opt = ayar(env);
  if (hal?.gozle?.some(g=>gozleyir(g,now))) opt.TIKTOK_QUTU_TEZ="1";
  const once = state.posted?.[meta.id];
  if (once && meta.rezT != null && (once.t < meta.rezT || (once.rezT != null && once.rezT !== meta.rezT))) {
    log("v2 post: tiktok — əvvəlki göndərişin qəbzi yeni rezervə yazılmadı");
    return null;
  }
  // Təzə xəbər və ya önbaxış növbədəki birbaşa əmrin yerini tutmasın.
  if (!x.sahib && !once && hal?.gozle?.some(g => g.sahib && gozleyir(g,now) &&
      !state.posted?.[g.id]?.p && !hal.posted.some(p => p.id===g.id && p.t===g.rezT && p.nets.includes("tiktok")))) {
    log("v2 post: tiktok — sahibin qaralaması əvvəl göndərilir");
    return null;
  }
  // Yalnız borunun verdiyi bu konkret montaj. Artefakt göndərişində adi paket yoxlaması qalır.
  const emr = Math.max(Date.parse(x.gelib)||0,Date.parse(x.tekrar)||0);
  const birbasa = x.sahib===true && x.sahibBot===1 && emr>0 && emr<=now+30000 &&
    hal?.posted?.some(p=>p.id===meta.id && p.t===meta.rezT && p.pay==="sahib" && !p.nets.includes("tiktok"));
  const tesdiqli = razi && x.tesdiqli && !x.sahib && Number.isFinite(tikSon) &&
    hal?.gozle?.some(g=>g.id===meta.id && g.iz===tesdiq && g.rezT===meta.rezT && imzali(g,hal,env,saat()));
  const v2QutuSor = Boolean((birbasa || tesdiqli) && aktual() && require("./son-kadr.cjs").temiz(x,file));
  const v2AvtoSor = Boolean(!razi && !x.sahib && !x.tesdiqli && !x._berpa && x.hash &&
    Q.avtomatik(x) && aktual() && meta.rezT*1000+Q.QARALAMA_MS>saat() &&
    hal?.posted?.some(p=>p.id===meta.id && p.t===meta.rezT && p.hash===x.hash &&
      p.pay!=="sahib" && !p.botTesdiq && !p.nets.includes("tiktok") &&
      ((p.proses && p.hedefler?.includes("tiktok")) ||
       (Number.isFinite(tikSon) && p.nets.some(n=>["instagram","facebook","youtube"].includes(n))))) &&
    require("./son-kadr.cjs").temiz(x,file));
  const res = await TT.run({ videos: [video], v2AvtoSor, state, save, now, env: opt, fetch: f, log:()=>{}, v2Berpa, v2Aktual:aktual, v2QutuSor,
    v2Icaze: v => v === video && (razi || Q.avtomatik(x)) });
  if (state.auth) await save();
  const e = state.posted?.[meta.id];
  const d = yenile(hal,state,opt,now);
  if (hal && res.statusXeta) hal.tiktok.statusXeta = true;
  if (!catdi(e)) {
    if (hal && (e?.p || d.dolu || d.sahibYeri) && sorgu.get(hal) !== Infinity)
      sorgu.set(hal, Math.min(sorgu.get(hal) || Infinity, now + (e?.p ? 30000 : 60000)));
    log("v2 post: tiktok — " + sebeb(e,res,d,meta.id) + ", " + saylar(d));
    return null;
  }
  log("v2 post: tiktok — qəbul edildi (" + e.s + ")");
  return { net: "tiktok", id: String(e.p), link: "" };
}
// Diaqnostika yalnız oxuyur. Token yeniləmir və göndəriş başlatmır.
async function yoxla(env, f) {
  if (!env.TIKTOK_CLIENT_KEY || env.TIKTOK === "0") throw Error();
  const { state } = await anbar(env, f);
  const auth = TT.unseal(state.auth, env.TIKTOK_CLIENT_SECRET);
  if (!auth?.access || !String(auth.scope).includes("video.upload")) throw Error();
  const son = Object.values(state.posted || {}).filter(e => e?.p && e.v === "inbox").sort((a,b) => b.t - a.t).slice(0, 5);
  console.log("TikTok video.upload OK, aktiv token: " + (auth.accessUntil > Date.now()/1000));
  for (const e of son) {
    const r = await f("https://open.tiktokapis.com/v2/post/publish/status/fetch/", {
      method:"POST", headers:{ authorization: "Bearer " + auth.access, "content-type":"application/json" },
      body: JSON.stringify({ publish_id:e.p }), signal:AbortSignal.timeout(12000)
    });
    const j = await r.json();
    if (!r.ok || !/^[A-Z_]+$/.test(j.data?.status || "")) throw Error();
    console.log("TikTok " + new Date(e.t*1000).toISOString() + " " + j.data.status);
  }
}
if (require.main === module) yoxla(process.env, globalThis.fetch).catch(() => {
  console.error("TikTok bağlantısı yoxlanmadı");
  process.exitCode = 1;
});
// Yalnız sahibin mövcud nəticə mesajına əlavə olunur. Qutunun ümumi
// vəziyyəti konkret videonun çatdığını sübut etmir.
function bildiris(state,x,r,nets,now=Date.now()) {
  if (r.post.includes("tiktok")) return "TikTok videonu qəbul etdi. TikTok-da Входящие → Уведомления системы → Платформа TikTok bölməsində 8ulduz bildirişini açın. Telefonda görünüb-görünmədiyi bota bildirilmir.";
  if (!r.tekrar.includes("tiktok") && !r.qeyriMueyyen.includes("tiktok")) return "";
  const p=state.posted.findLast(p=>p.id===String(x.id));
  const limit=p && state.gozle?.some(g=>g.sahib && g.id===p.id && g.rezT===p.t && g.qutuLimit);
  const son=Q.qaralamaSon(x,p ? p.t*1000 : now,limit);
  const vaxt=t=>new Date(t+4*3600000).toISOString().slice(11,16);
  const d=state.tiktok;
  const sonRedd=destek.get(state);
  const qutuBlok = d?.qutuFasilesi && d.fasilə>now && !d.statusXeta && now-d.t<=300000;
  const sebeb=!d || d.statusXeta || now-d.t>300000 ? "TikTok-dan çatdırılma təsdiqi alınmayıb." :
    qutuBlok ? "TikTok hesab üzrə yeni yükləməyə limit qoyub. Telefonda görünən qaralamaların sayını bildirmir." +
      (r.gozleyir && r.tekrar.includes("tiktok") && d.sonra>now && d.sonra<son ? " Növbəti göndəriş cəhdi Bakı vaxtı ilə "+vaxt(d.sonra)+" radələrindədir." : "") :
    d.fasilə>now || d.saatSon>now ? "TikTok göndərişində fasilə var." :
    d.dolu && d.emal ? "TikTok-da "+d.emal+" göndərişin emalı hələ bitməyib." :
    "TikTok-dan çatdırılma təsdiqi alınmayıb.";
  const link=nets.find(n=>n.net==="telegram" && /^https:\/\/t\.me\/sekkizulduz_az\/\d+$/i.test(n.link))?.link;
  const gozle=r.gozleyir && r.tekrar.includes("tiktok") && now<son;
  return [sebeb,gozle ? "Bot Bakı vaxtı ilə "+vaxt(son)+"-dək yenidən yoxlayacaq." :
    now>=son ? "Qaralama üçün vaxt bitdi. Yeni yükləmə başlamayacaq." : "",
    qutuBlok && sonRedd && sonRedd.t<=now && sonRedd.t>now-86400000 ?
      "TikTok dəstəyi üçün " + vaxt(sonRedd.t) + " (Bakı), spam_risk_too_many_pending_share, log_id "+sonRedd.id : "",
    link ? "Hazır videonu Telegram-dan saxlaya bilərsiniz. "+link : ""].filter(Boolean).join("\n");
}
module.exports = { anbar, tiktok, iz, izle, bildiris };
