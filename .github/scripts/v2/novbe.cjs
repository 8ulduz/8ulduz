"use strict";
const aktiv = new WeakSet();
// Dərcsiz konteyner yalnız cari prosesdə və həmin imzalı paket üçün yaşayır.
const igOn = new WeakMap();
const sonQerar = new WeakMap();
const C = require("./catdir.cjs");
const R = require("./ritm.cjs");
const Sahib = require("./sahib.cjs");
const Emr = require("./bot-emr.cjs");
const Son = require("./son-kadr.cjs");
const { createHmac, randomBytes } = require("node:crypto");
const fs = require("node:fs"), path = require("node:path");
const H = require("./hal.cjs"), Q = require("./qayda.cjs"), T = require("./tesdiq.cjs");
const P = require("./paylas.cjs"), V = require("../veziyyet.cjs");
const { imza } = require("./duyme.cjs"), { iz } = require("./qaralama.cjs");
// TikTok vaxtı bitsə də digər hesablara verilmiş icazə qüvvədə qalır.
const DERC_MS = 6 * 3600e3;
const tikVaxt = g => g.q?.t ?? (g.rezT ? g.rezT * 1000 : g.t);
const yalnizQutu = g => g.yalnizTikTok && (!g.sahib || (g.tekrar?.length === 1 && g.tekrar[0] === "tiktok"));

// Keşdə yalnız şifrəli montaj. Hər videonun Telegram mesajı və baytları birlikdə yoxlanır.
function paket(state, env, dir, file, x, mesaj, now, yalnizTikTok = false, sahib = false, avto = null) {
  if (!env.TELEGRAM_BOT_TOKEN || (!mesaj && !yalnizTikTok)) return;
  const token = T.tokenOf(x.id);
  const yer = env.GITHUB_ACTIONS === "true" ? ".video-v2" : dir;
  fs.mkdirSync(yer, { recursive: true });
  const g = { token, mesaj, t: now, until: now + (yalnizTikTok ? 6 * 3600 : Q.tesdiqSan(x)) * 1000,
    id: String(x.id), ...T.izler(x), iz: iz(file), yalnizTikTok };
  if (avto) Object.assign(g, { avto:true, rezT:avto.rezT, until:avto.until });
  if (x.temizIz && x.temizIz !== g.iz) throw Error("Yoxlanmış montaj dəyişib");
  const data = V.seal({ x, video: fs.readFileSync(file).toString("base64"),
    ...(!yalnizTikTok && {tesdiq:{mesaj,t:now}}), ...(sahib && {sahib:true}), ...(avto && {avto}) }, env.TELEGRAM_BOT_TOKEN, "montaj-" + g.iz);
  // Müxtəlif mesajlar eyni baytları daşıya bilər, icazələri isə ayrıdır.
  // Əvvəlki keşin adını saxla, eyni faylın yeni paketinə ayrıca ad ver.
  if (state.gozle?.some(v=>v.iz===g.iz && !v.nusxe)) g.nusxe=randomBytes(8).toString("hex");
  fs.writeFileSync(Emr.paketYolu(g,env,dir), data);
  if (!yalnizTikTok) Emr.yaddaSaxla(state,g,x,env);
  (state.gozle ||= []).push(g);
  return g;
}
// Artıq dərc edilmiş, redaksiya yoxlamasından keçmiş montajdır.
// İlkin dərc vaxtı dəyişmir. Paket yalnız TikTok inbox üçün açılır.
function avtoSon(p,x) {
  if (!p || !p.hash || p.hash!==x.hash || p.pay==="sahib" || p.botTesdiq || p.proses ||
      x.sahib || x._berpa || x.tesdiqli || !Q.avtomatik(x) || p.nets.includes("tiktok") ||
      !p.nets.some(n=>["facebook","instagram","youtube"].includes(n))) return 0;
  const t=p.t*1000;
  if (x.kino) return t+Q.QARALAMA_MS;
  if (!Number.isSafeInteger(x.xeberSon) || t>=x.xeberSon) return 0;
  const ilk=x.xeberSon-Q.TEZE_MAX_SAN*1000;
  return t>=ilk-1000 ? Math.min(t,ilk)+Q.QARALAMA_MS : 0;
}
// Sonrakı Meta göndərişinin ayrıca rezervi ilkin TikTok icazəsini əvəz etmir.
const avtoRezerv = (state,id)=>state.posted.findLast(p=>p.id===id && !p.capraz);
function avtoPaket(state,env,dir,file,x,now) {
  if (env.TIKTOK==="0" || !env.TIKTOK_CLIENT_KEY || !env.TIKTOK_CLIENT_SECRET || !env.TELEGRAM_BOT_TOKEN) return;
  const p=avtoRezerv(state,String(x.id));
  const until=avtoSon(p,x);
  if (until<=now || !Son.temiz(x,file) ||
      state.gozle?.some(g=>g.id===p.id || g.iz===x.temizIz)) return;
  return paket(state,env,dir,file,x,0,now,true,false,{rezT:p.t,until});
}
// Eyni videoya aid, hələ cavablandırılmamış avtomatik önbaxış şəxsi sorğunu saxlamır.
function sahibUstun(state, x, env, dir) {
  if (!x.sahib || !x.sahibBot || !Array.isArray(state.gozle)) return;
  for (const g of [...state.gozle]) {
    if (g.yalnizTikTok || g.sahib || g.q || aktiv.has(g)) continue;
    if (!T.eyni(g,x)) continue;
    Emr.temizle(state,g,env,dir);
  }
}
// Sahib təkrar videonu silib yenisini sifariş edibsə, əvvəlki montaj növbədə
// gözləyən hesablara getmir. Göndərişi başlanmış hesaba toxunulmur.
function berpaUstun(state, x, env, dir, now = Date.now()) {
  if (!env.TELEGRAM_BOT_TOKEN || !x._berpa || !Q.berpa(x,env,true,now)) return;
  for (const g of [...(state.gozle || [])]) {
    if (!g.sahib || g.id === x.id || aktiv.has(g) || !Array.isArray(g.tekrar) || g.icaze !== sahibImza(g,env)) continue;
    const p = state.posted.findLast(p=>p.id === g.id && p.t === g.rezT);
    if (!p || p.berpaAsli !== x._ilkinId || !(p.t*1000 < Date.parse(x.gelib))) continue;
    g.tekrar = g.tekrar.filter(n=>!x._berpa.nets.includes(n) || p.cehdVaxt?.[n] && !Q.dercsiz(p,n));
    g.icaze = sahibImza(g,env);
    if (g.tekrar.length) continue;
    Emr.temizle(state,g,env,dir);
  }
}
function sahibHal(state, g, nets, tekrar) {
  const p = state.posted.findLast(p => p.id === g.id && p.t === g.rezT);
  const post = [...new Set([...(p?.nets || []), ...nets.map(n => n.net)])];
  const qalan = g.hedefler.filter(n => !post.includes(n));
  return { tam: !qalan.length, post, tekrar: qalan.filter(n => tekrar.includes(n)),
    qeyriMueyyen: qalan.filter(n => !tekrar.includes(n)), gozleyir:false };
}
function sahibYenidir(x, env) {
  const basla = Date.parse(env.VIDEO_SAHIB_BASLA);
  return !Number.isFinite(basla) ||
    Math.max(Date.parse(x.gelib)||0,Date.parse(x.tekrar)||0,Number(x.oncelik)||0) >= basla;
}
// Keşdən bərpa olunan hesab siyahısı son təsdiqli cəhddən sonra genişləndirilə bilməz.
function sahibImza(g, env) {
  return createHmac("sha256",env.TELEGRAM_BOT_TOKEN).update(JSON.stringify([
    "sahib-v2",g.id,g.iz,g.rezT,g.t,g.until,g.cehd,g.hedefler,g.tekrar,...(g.qutuLimit ? ["qutu-limit"] : [])
  ])).digest("hex");
}
function qaralamaImza(g, env) {
  return createHmac("sha256",env.TELEGRAM_BOT_TOKEN).update(JSON.stringify([
    "tesdiq-tiktok-v2",g.id,g.iz,g.rezT,g.t,g.until,g.q.imza,...(g.qutuLimit ? ["qutu-limit"] : [])
  ])).digest("hex");
}
// Yalnız TikTok-un pending_share cavabı, hazırda qüvvədə olan imzalı
// paket və sahibin öz əmri və ya Təsdiq. Telefonun görünən sayını təxmin etmirik.
function qutuMuddeti(state,g,env,now,ilkSon) {
  const d=state.tiktok;
  if (!d?.qutuFasilesi || !(d.fasilə>now) || !(d.t<=now && now-d.t<=300000) ||
      (!yalnizQutu(g) && !(now<ilkSon)) || g.qutuLimit || !g.yalnizTikTok || g.avto || !env.TELEGRAM_BOT_TOKEN ||
      !Number.isSafeInteger(g.rezT) || !(g.until>now && now<tikVaxt(g)+Q.QARALAMA_MS)) return false;
  if (g.sahib) {
    if (g.q || !g.tekrar?.includes("tiktok") || g.icaze!==sahibImza(g,env)) return false;
  } else if (g.q?.qerar!=="tesdiq" || !yoxla(g,g.q,env,now) || g.icaze!==qaralamaImza(g,env)) return false;
  const p=state.posted.findLast(p=>p.id===g.id);
  if (!p || p.t!==g.rezT || p.nets.includes("tiktok") || (g.sahib && p.pay!=="sahib")) return false;
  g.qutuLimit=true;
  // Bir neçə hesab gözləyirsə ictimai icazənin sonuna toxunma.
  if (yalnizQutu(g)) g.until=Math.min(g.until+Q.QUTU_LIMIT_MS-Q.QARALAMA_MS,tikVaxt(g)+Q.QUTU_LIMIT_MS);
  g.icaze=g.sahib ? sahibImza(g,env) : qaralamaImza(g,env);
  return true;
}
const tikHedd = g => tikVaxt(g)+(g.qutuLimit && !g.avto ? Q.QUTU_LIMIT_MS : Q.QARALAMA_MS);
// Vaxtı çatmayan hesab uğursuz cəhd deyil. Yalnız həmin hesab üçün
// cəhdlərarası fasiləni növbənin açıldığı vaxta qədər qısalt.
function metaVaxti(state, saxla, now, sonra, env) {
  for (const n of saxla) if (n==="instagram" || n==="facebook" || n==="youtube") {
    const t = R.sahibVaxti(state,n,now,env);
    if (t>now) sonra = Math.min(sonra,t);
  }
  return sonra;
}
// İlk göndərişin qəbzlərini saxla. Yalnız dərcə çatmayan şəbəkələr və
// publish_id ilə yoxlanılan qaralama eyni şifrəli montajla davam edir.
function sahibPaket(state, env, dir, file, x, now, nets, ayrilmis) {
  if (!x.sahib) throw Error("sahib göndərişi deyil");
  const id = String(x.id), p = state.posted.findLast(p => p.id === id);
  const g = { sahib:true, id, rezT:p?.t, cehd:0, hedefler:P.hedefler(env,x) };
  const saxla = ayrilmis ? g.hedefler.filter(n => !ayrilmis.includes(n)) : [];
  const r = sahibHal(state, g, nets, [...saxla, ...(nets.tekrar || ["tiktok"])]);
  if (!r.tekrar.length || p?.pay !== "sahib" || !env.TELEGRAM_BOT_TOKEN || !sahibYenidir(x,env)) return r;
  const son = Q.qaralamaSon(x,p.t*1000);
  if (now >= son) r.tekrar = r.tekrar.filter(n=>n!=="tiktok");
  if (!r.tekrar.length) return r;
  const varOlan = state.gozle?.find(item => item.sahib && item.id === id);
  if (varOlan) return { ...r, gozleyir:true };
  try {
    const paketim = paket(state,env,dir,file,x,0,now,true,true);
    Object.assign(paketim, g, { tekrar:r.tekrar, sonra:metaVaxti(state,saxla,now,now+60000,env) });
    if (yalnizQutu(paketim)) paketim.until = son;
    paketim.icaze = sahibImza(paketim,env);
    qutuMuddeti(state,paketim,env,now,son);
    r.gozleyir = true;
  } catch { /* natamam göndəriş sahibə bildiriləcək */ }
  return r;
}
async function qerarOxu(state, env, f, opts, now) {
  if (!env.SAHIB_TELEGRAM && !state.gozle?.some(g => !g.yalnizTikTok && !g.q && g.mesaj)) return [];
  if (env.GITHUB_ACTIONS === "true") {
    const son=sonQerar.get(state);
    // Ardıcıl seçimləri növbəti GitHub oxunuşunadək ləngitmə.
    if (son && now - son.t < 30000) return son.list;
    const list=await (opts.qerarAl || T.qerarAl)(env,f);
    sonQerar.set(state,{t:now,list});
    return list;
  }
  return (opts.qerarAl || T.qerarAl)(env, f);
}
function yoxla(g, q, env, now) {
  return !!(env.TELEGRAM_BOT_TOKEN && q && q.token === g.token && q.mesaj === g.mesaj && q.mesaj > 0 &&
    q.t >= g.t - 30000 && q.t <= now + 30000 && q.t < g.until && q.imza === imza(env.TELEGRAM_BOT_TOKEN, q));
}
// Təkcə faylın izi və ya tesdiqli işarəsi sahibin qərarı deyil.
// Düymənin imzası, montajın imzası və cari rezerv birlikdə yoxlanır.
function qutuTesdiqi(g,state,env,now) {
  if (g.sahib || g.avto || !g.yalnizTikTok || g.q?.qerar!=="tesdiq" ||
      !Number.isSafeInteger(g.rezT) || !yoxla(g,g.q,env,now) ||
      !(now<Math.min(g.until,tikHedd(g))) || g.icaze!==qaralamaImza(g,env)) return false;
  const p=state.posted?.findLast(p=>p.id===g.id);
  return p?.botTesdiq===true && p.t===g.rezT && !p.nets.includes("tiktok");
}
// Qərar, köhnə montajın yoxlanması və botun cavabı ayrıca işləyir.
// Gözləyərkən gələn yeni fasilə və ya şəxsi əmr də nəzərə alınır.
const sonPlan = new WeakMap();
function izle(ctx) {
  const {state,log,opts,now,ustun,sahibGozleyir,fasilə} = ctx;
  sonPlan.set(state,{ustun,sahibGozleyir,fasilə});
  const saat = opts.saat || (opts.now ? ()=>now : Date.now);
  const plan = {...ctx,saat,cari:()=>sonPlan.get(state)};
  C.fon(state,"tesdiq",()=>isle(plan),log);
  // İcazəsi artıq alınmış hesablar yeni düymə əmrinin faylını gözləmir.
  if (state.gozle?.some(g=>g.yalnizTikTok))
    C.fon(state,"post",()=>paketler(plan,[],true),log);
}
async function isle(ctx) {
  const { state, env, f, dir, log, opts, VE, VTK, silinib, siyaset, sahibNetice, saat, cari } = ctx;
  let {now,sahibGozleyir,fasilə} = ctx;
  const qerarlar = await qerarOxu(state,env,f,opts,now);
  if (saat) now=saat();
  if (cari) ({sahibGozleyir,fasilə}=cari());
  // Başlıq dəyişikliyi köhnə başlığın gözləyən təsdiqindən əvvəl oxunur.
  const qebul = (list,t)=>{
    require("./yeni-basliq.cjs").qebul(state,list,{env,now:t,log,bildir:(e,s)=>(opts.bildir || require("../sahib-bot.cjs").bildir)(e,s,f)});
    Emr.bagla(state,env,dir,list,t);
  };
  qebul(qerarlar,now);
  // Hazır faylın ilk dərci üçün 30 saniyəlik keşə arxalanma. Jurnal
  // əlçatmazdırsa paketi saxla. Digər hesabların qəbzləri bunu gözləmir.
  const tezele = cari && (async()=>{
    const list=await (opts.qerarAl || T.qerarAl)(env,f,{deqiq:true});
    if (!Array.isArray(list)) return false;
    const t=saat();
    sonQerar.set(state,{t,list});
    qebul(list,t);
    return true;
  });
  // Botun yeni əmri hətta əvvəlki işçinin önbaxış keşi bitəndə də oxunur.
  if (qerarlar.some(q=>q?.emr)) {
    const r=await Emr.isle({state,env,f,dir,now,log,opts,VE,VTK,silinib,siyaset,sahibGozleyir,
      fasilə,sahibNetice,sahibPaket,cari,saat,sonQerar:tezele},qerarlar);
    if (r) return r;
  }
  return paketler(ctx,qerarlar,cari ? false : undefined,tezele);
}
async function paketler({ state, env, f, dir, now, log, opts, VE, VTK, silinib, siyaset, ustun, sahibGozleyir, fasilə, sahibNetice, saat, cari },qerarlar,hazir,tezele) {
  if (!state.gozle?.length) return;
  const list = state.gozle;
  let netice;
  const sıra = g => g.sahib ? (yalnizQutu(g) ? 1 : 0) : g.avto ? 4 : g.yalnizTikTok ? 3 : 2;
  for (const g of [...list].sort((a,b) => sıra(a) - sıra(b) || (yalnizQutu(a) ? tikVaxt(b)-tikVaxt(a) : 0))) {
    if (hazir !== undefined && !!g.yalnizTikTok !== hazir) continue;
    if (aktiv.has(g) || !state.gozle.includes(g)) continue;
    if (saat) now=saat();
    if (cari) ({ustun,sahibGozleyir,fasilə}=cari());
    const enc = Emr.paketYolu(g,env,dir);
    const sil = () => {
      Emr.temizle(state,g,env,dir);
      (state.baxildi ||= {})[g.id] = now + 86400e3;
    };
    const yekun = async (x, nets = [], tekrar = g.tekrar) => {
      sil();
      if (!g.sahib) return;
      const p = state.posted.findLast(p => p.id === g.id && p.t === g.rezT);
      const r = sahibHal(state,g,nets,tekrar);
      log("v2 post: sahib " + g.id + " — " + (r.tam ? "tam" : "natamam") + ", qəbz " + r.post.join(", "));
      await sahibNetice?.(x || {id:g.id,title:p?.title,sahib:true},r,nets);
    };
    if (g.sahib && (!env.TELEGRAM_BOT_TOKEN || g.icaze !== sahibImza(g,env))) {
      log("v2 post: sahib — montajın hesab siyahısı təsdiqlənmədi");
      sil();
      continue;
    }
    if (qutuMuddeti(state,g,env,now))
      log("v2 post: tiktok — hesab limitinə görə imzalı montaj ilk tapşırıqdan "+Q.QUTU_LIMIT_MS/60000+" dəqiqəyədək növbədədir");
    // Köhnə 25 saatlıq imzalı keş də yeni həddə tabedir.
    if (yalnizQutu(g) && now >= Math.min(g.until,tikHedd(g))) {
      log("v2 post: tiktok — qaralama vaxtı bitdi, gecikmiş göndəriş ləğv edildi");
      await yekun();
      continue;
    }
    if (now >= g.until) {
      if (!g.yalnizTikTok) log("v2 tesdiq: " + g.id + " — təsdiq müddəti bitdi");
      await yekun();
      continue;
    }
    // Qutu dolanda eyni videonu hər dövrədə açıb yeni cəhd yazma.
    // Gecikmiş qəbz artıq gəlibsə, göndərişə qayıtmadan növbəni bağla.
    if (g.sahib && g.tekrar.length === 1 && g.tekrar[0] === "tiktok") {
      if (state.posted.some(p => p.id === g.id && p.t === g.rezT && p.nets.includes("tiktok"))) {
        await yekun();
        continue;
      }
      if (sahibGozleyir || now < R.sahibVaxti(state,"tiktok",now,env)) continue;
    }
    if (g.avto) {
      const p=avtoRezerv(state,g.id);
      if (!g.yalnizTikTok || g.sahib || g.q || env.TIKTOK==="0" ||
          !p || p.t!==g.rezT || p.nets.includes("tiktok")) { sil(); continue; }
      if (sahibGozleyir || !R.avtoQutuYeri(state,now,env) || state.tiktok?.emal) continue;
    }
    if (!enc || !fs.existsSync(enc)) {
      // Əvvəlki versiyada başqa işin diskinə aid fayl adı qala bilər. Köhnə qərarı qəbul etmə.
      if (g.sahib) { await yekun(); continue; }
      state.gozle = state.gozle.filter(item => item !== g);
      continue;
    }
    if (!g.yalnizTikTok) {
      g.q ||= qerarlar.find(q => !q.emr && yoxla(g, q, env, now));
      if (!yoxla(g, g.q, env, now)) continue;
      if (g.q.qerar !== "tesdiq") { sil(); continue; }
      if (!g.uzadildi) {
        g.uzadildi = true;
        if (g.until - g.t >= 6 * 3600e3) g.until = g.q.t + 6 * 3600e3;
      }
      const plan = R.plan(state,now,env,{tesdiqli:true,botTesdiq:true});
      if (ustun || !plan.tesdiqYer) continue;
      // Təsdiqli montaj bir dəfə istifadə olunur. Meta üçün yer tezliklə
      // açılırsa, həmin faylı təkcə YouTube-a vermə. Müddəti ötürmə.
      if (g.until - now > 60000 && !R.kinoYeri(plan,now)) continue;
    }
    // Qutuda yer açılıbsa, başqa hesabların fasiləsini pozmadan yalnız
    // imzalı siyahıdakı TikTok göndərişini vaxtından əvvəl yoxla.
    const tikErken = g.sahib && g.tikOyat && now < g.sonra && g.tekrar.includes("tiktok") &&
      !sahibGozleyir && now < tikHedd(g) && R.sahibVaxti(state,"tiktok",now,env)<=now;
    if (netice || fasilə || (now < g.sonra && !tikErken) || (sahibGozleyir && !g.sahib)) continue;
    // Hazır şəxsi videonu hər dəqiqə diskdən açıb yenidən yoxlama.
    // Yeri açılan hesab ilk dövrədə imzalı növbədən eyni montajı alır.
    let qabaqcadan=false, gozle=false;
    if (g.sahib && !tikErken && g.tekrar.some(n=>n!=="tiktok")) {
      const p = state.posted.findLast(p=>p.id===g.id && p.t===g.rezT);
      const qalan = g.tekrar.filter(n=>!p?.nets.includes(n));
      if (p && qalan.includes("instagram") && !p.cehdVaxt?.instagram && !igOn.has(g) &&
          env.VIDEO_V2_CANLI==="1" && env.VIDEO_V2_MONTAJ==="1" && env.VIDEO_INSTAGRAM!=="0" && env.INSTAGRAM!=="0") {
        const t=R.sahibVaxti(state,"instagram",now,env);
        qabaqcadan=R.fasileSonu(state,"instagram",now)<=now && t-now>=60000 && t-now<=900000;
      }
      // Kanalın dəqiq icazəsi imzalı paket açıldıqdan sonra sahibCehd-də yoxlanır.
      gozle=p && qalan.length && !qalan.some(n=>(p.cehdVaxt?.[n] && !Q.dercsiz(p,n)) ||
        (n==="telegram" ? R.fasileSonu(state,n,now)<=now : R.sahibVaxti(state,n,now,env)<=now));
      if (gozle && !qabaqcadan) continue;
    }
    const file = path.join(dir, (hazir ? "hazir-" : "") + g.iz + ".mp4");
    const ilkinIcaze = g.icaze;
    try {
      const data = V.unseal(fs.readFileSync(enc, "utf8"), env.TELEGRAM_BOT_TOKEN, "montaj-" + g.iz);
      const x = data?.x;
      if (data?.avto || g.avto) {
        const p=avtoRezerv(state,g.id);
        if (!x || !g.avto || !data?.avto || !g.yalnizTikTok || g.q || g.sahib ||
            data.avto.rezT!==g.rezT || data.avto.until!==g.until || g.until!==avtoSon(p,x) ||
            now>=g.until || x.temizIz!==g.iz) { sil(); continue; }
      }
      if (x?.sahib && !sahibYenidir(x,env)) { sil(); continue; }
      const {icaze,emn} = x ? Sahib.yoxlama(x,state,env) : {};
      if (!x || String(x.id) !== g.id || T.tokenOf(x.id) !== g.token || (!g.q && !Q.avtomatik(x)) ||
        (g.sahib && (!x.sahib || !g.yalnizTikTok || g.q)) || (data.sahib && !g.sahib) ||
        (data.tesdiq && (!g.q || data.tesdiq.t !== g.t || data.tesdiq.mesaj !== g.mesaj)) ||
        (g.q && (g.q.qerar !== "tesdiq" || !yoxla(g, g.q, env, now) || g.q.t >= g.t + Q.tesdiqSan(x)*1000)) ||
        (x._berpa && (!Q.berpa(x,env,false,now) || VTK.silinibTekrar(Q.menbe(x),silinib,now) ||
          VE.blokSebebi(Q.menbe(x),{env,state:{emn}}))) ||
        VTK.silinibTekrar(x, silinib, now) ||
        VE.blokSebebi(x, { env, state: { emn } }) || (!icaze && !VE.istisnaVar(x, env) && siyaset(x))) { await yekun(); continue; }
      // Qarışıq növbənin altı saatlıq sonu TikTok üçün əsas ola bilməz.
      // İlk əmrin vaxtı yalnız yoxlanmış şifrəli paketdədir.
      if (g.sahib && !yalnizQutu(g)) qutuMuddeti(state,g,env,now,Q.qaralamaSon(x,tikVaxt(g)));
      const tikSon = g.sahib ? Q.qaralamaSon(x,tikVaxt(g),g.qutuLimit) : tikHedd(g);
      if (tikErken && now >= tikSon) { delete g.tikOyat; continue; }
      if (yalnizQutu(g) && now >= tikSon) { await yekun(x); continue; }
      if (g.yalnizTikTok && !g.sahib && g.q) {
        // Əvvəlki keşdə olan 6 saatlıq qaralamanın vaxtı uzadılmır.
        const imzali = data.tesdiq || g.icaze || g.rezT != null;
        const p = state.posted.findLast(p => p.id === g.id);
        if ((imzali ? g.icaze !== qaralamaImza(g,env) || p?.t !== g.rezT : g.until > g.q.t + 2 * DERC_MS) ||
            !p || (p.hash && p.hash !== x.hash) || p.nets.includes("tiktok") ||
            !p.nets.some(n => ["facebook","instagram","youtube"].includes(n)) || env.TIKTOK === "0") {
          sil(); continue;
        }
        x.tesdiqli = true;
        if (!R.qaralamaYeri(state,now,env,x)) { g.sonra = now + 60000; continue; }
      }
      if (!x.kino && !Q.menaliBasliq(x.title, { sahib: !!x.sahib })) {
        log("v2 tesdiq: " + g.id + " — köhnə montajın başlığında xəbər yoxdur");
        await yekun(); continue;
      }
      fs.writeFileSync(file, Buffer.from(data.video, "base64"));
      if (iz(file) !== g.iz) { await yekun(); continue; }
      if (!Son.temiz(x,file)) {
        let yad = false;
        const sebeb = await (opts.sonYoxla || Son.yoxla)(file,{env,log,f,opts,qaliq:()=>{ yad=true; }});
        if (yad || sebeb) {
          log("v2 tesdiq: " + g.id + " — " + sebeb);
          if (yad) await yekun(x,[],[]);
          else g.sonra = now + 300000;
          continue;
        }
        Son.qeyd(x,file);
        if (x.temizIz !== g.iz) { await yekun(); continue; }
      }
      if (!g.yalnizTikTok && tezele && !await tezele()) continue;
      const icazeniYoxla=()=>{
        const blok = require("./nezaret.cjs").sebeb(state,x,saat ? saat() : now);
        if (blok) return blok;
        if (!cari) return;
        const plan = cari();
        const t=saat();
        if (!state.gozle.includes(g) || ilkinIcaze !== g.icaze || t >= g.until ||
            (yalnizQutu(g) && t >= tikSon) || plan.fasilə || (plan.sahibGozleyir && !g.sahib) ||
            (plan.ustun && !g.yalnizTikTok)) return "növbədəki icazə dəyişib və ya vaxtı bitib";
      };
      if (icazeniYoxla()) continue;
      if (saat) now=saat();
      const deps = { env, fetch: f, log, state, tikSon, qutuLimit:g.qutuLimit, qebz:H.qebz(state,x,env,f), tesdiq: g.q ? g.iz : "", now };
      if (qabaqcadan) {
        const is=P.igHazirla(file,x,deps).catch(()=>null);
        igOn.set(g,is);
        C.izle(is);
        if (gozle) continue;
      }
      const tekrar = g.yalnizTikTok;
      if (!tekrar) {
        x.tesdiqli = true;
        // Köhnə imzalı önbaxış da sahibin qərarıdır. İcazələri dəyişmirik.
        x.botTesdiq = true;
        if (x.kino && Q.kinoYeri(state, now)) continue;
        if (Q.tekrar(x, state, now)) { sil(); continue; }
        const rez = await (opts.rezerv || H.rezerv)(state, x, { env, fetch: f, now, yoxla:icazeniYoxla });
        if (!rez.ok) continue;
        // Rezervin cavabı geciksə, köhnə icazəni qaralamaya çevirmə.
        if (icazeniYoxla()) {
          await H.bitir(state,x,now,[],env,f);
          if (state.gozle.includes(g)) sil();
          continue;
        }
        deps.yalniz = rez.yalniz;
        g.yalnizTikTok = true;
        g.rezT = Math.floor(now/1000);
        g.until = tikSon;
        if (now >= tikSon) deps.yalniz = deps.yalniz.filter(n=>n!=="tiktok");
        g.icaze = qaralamaImza(g,env);
      }
      const evvelkiVaxt = g.sonra;
      delete g.tikOyat;
      if (!tikErken) g.sonra = now + 60000;
      async function gonder(fayl) {
        try {
          if (g.sahib) {
            const icazeli = {...g,tekrar:g.tekrar.filter(n=>n==="tiktok" ? now < tikSon : !tikErken && now < g.t + DERC_MS)};
            const r = await H.sahibCehd(state,icazeli,x,{env,f,now,yoxla:icazeniYoxla});
            if (!r) { if (!tikErken) g.sonra = now + 60000; return; }
            if (tikErken && !r.dayan) {
              if (!r.yalniz.length) return;
              r.saxla.push(...g.tekrar.filter(n=>n!=="tiktok"));
            }
            if (r.dayan || !r.yalniz.length) { await yekun(x,[],[]); return; }
            if (icazeniYoxla()) {
              // Jurnal cəhd nömrəsini artıq artırıb, amma dərc başlamayıb.
              // Qəbzləri saxla, yalnız həmin rezervin yerini boşalt.
              const p=state.posted.findLast(p=>p.id===g.id && p.t===g.rezT);
              for (const n of r.yalniz) if (p?.cehdVaxt?.[n]===now && !p.nets.includes(n))
                (p.derceCatmadi ||= {})[n]=now;
              if (state.gozle.includes(g) && ilkinIcaze===g.icaze && p?.sahibCehd===g.cehd+1) {
                g.cehd=p.sahibCehd;
                g.icaze=sahibImza(g,env);
              }
              return;
            }
            let nets = [];
            try {
              const on = r.yalniz.includes("instagram") && igOn.get(g);
              if (on) igOn.delete(g);
              nets = await (opts.paylas || P.paylas)(fayl,x,{...deps,yalniz:r.yalniz,igOn:on}) || [];
            } catch { log("v2 post: sahib — dərc cavabı alınmadı"); }
            for (const n of nets) if (r.yalniz.includes(n.net)) await deps.qebz(n.net, n.id);
            const qalan = sahibHal(state,g,nets,[...r.saxla, ...r.yalniz.filter(n => (nets.tekrar || ["tiktok"]).includes(n))]);
            // Əvvəlki rezervin vaxtını silmə. Dərcə çatmayan məhz bu
            // yükləmə yenidən sınanana qədər hazır video irəli keçə bilər.
            const p = state.posted.findLast(p => p.id===g.id && p.t===g.rezT);
            const bos = r.yalniz.filter(n => n!=="tiktok" &&
              nets.tekrar?.includes(n) && !nets.qeyriMueyyen?.includes(n) &&
              qalan.tekrar.includes(n) && p?.cehdVaxt?.[n]===now);
            for (const n of bos) {
              (p.derceCatmadi ||= {})[n] = now;
              log("v2 post: " + n + " — dərcə çatmayan yükləmə növbəni saxlamır");
            }
            // Növbənin nəslini yalnız nəticə bəlli olandan sonra artır.
            // İş ortada düşsə, jurnaldakı böyük nömrə ikinci dərci dayandırır.
            g.tekrar = qalan.tekrar;
            g.cehd++;
            g.until = Math.min(g.until,yalnizQutu(g) ? tikSon : g.t + DERC_MS);
            g.icaze = sahibImza(g,env);
            g.sonra = now + (g.tekrar.length === 1 && g.tekrar[0] === "tiktok" ?
              60000 : Math.min(300000, 60000 * 2 ** g.cehd));
            g.sonra = metaVaxti(state,[...r.saxla,...bos.filter(n=>n==="youtube")],now,g.sonra,env);
            if (tikErken) g.sonra = evvelkiVaxt;
            if (bos.length) g.sonra = Math.max(g.sonra, (env.GITHUB_ACTIONS==="true" ? Date.now() : now) + 60000);
            if (!g.tekrar.length) await yekun(x,nets);
            return;
          }
          if (tekrar) {
            if (g.q || g.avto) deps.qaralamaSon = deps.tikSon = Math.min(g.until,tikSon);
            // Yalnız imzalı şəxsi qaralama mərhələsi. Altı dəqiqəlik
            // ictimai dərc artıq tamamlanıb və yenidən çağırılmır.
            const v = g.avto ? {...x,xeberSon:undefined} : x;
            const t = await (opts.tiktok || P.tiktok)(fayl, v, deps);
            if (t?.net==="tiktok") {
              if (g.avto) await H.qebz(state,x,env,f,{rezT:g.rezT})("tiktok");
              else await deps.qebz("tiktok");
              sil();
              opts.oyat?.();
            }
            return;
          }
          const nets = await (opts.paylas || P.paylas)(fayl, x, deps);
          const post = nets.map(n => n.net);
          await H.bitir(state, x, now, post, env, f, nets.qeyriMueyyen);
          // İlk rezervdə TikTok üçün yer olmaması təsdiqli montajı silmir.
          if (post.includes("tiktok") || env.TIKTOK === "0") sil();
          log("v2 post: təsdiq " + g.id + " — " + post.join(", "));
          return { secildi: g.id, post, links: nets };
        } finally { aktiv.delete(g); }
      }
      if (env.VIDEO_V2_MONTAJ === "1") {
        C.basla(file, gonder, log);
        aktiv.add(g);
      } else netice = await gonder(file);
      break;
    } catch { log("v2 tesdiq: növbə yenidən yoxlanacaq"); }
    finally { fs.rmSync(file, { force: true }); }
  }
  return netice;
}
module.exports = { qutuTesdiqi, sahibUstun, berpaUstun, sahibImza, paket, avtoPaket, sahibPaket, yoxla, isle, izle };
