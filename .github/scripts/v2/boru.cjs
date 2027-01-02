"use strict";
// Bir boru: gətir → təkrar/təzəlik → təhlükəsizlik → montaj → başlıq → (kölgə | paylaş) → vəziyyət.
const fs = require("fs"), path = require("path");
const Q = require("./qayda.cjs");
const MV = require("./movzu.cjs");
const H = require("./hal.cjs");
const M = require("./menbe.cjs");
const MD = require("./media.cjs");
const Y = require("./yoxla.cjs");
const A = require("./altyazi.cjs");
const P = require("./paylas.cjs");
const C = require("./catdir.cjs");
const N = require("./novbe.cjs");
const T = require("./tesdiq.cjs");
const YB = require("./yeni-basliq.cjs");
const R = require("./ritm.cjs");
const Son = require("./son-kadr.cjs");
const Sahib = require("./sahib.cjs");
const Hava = require("./hava.cjs");
const { setir } = require("./log.cjs");
const Z = require("./zolaq.cjs");
const kohneYazildi = new Set();
const sonDovr = new WeakMap();
const Nezaret = require("./nezaret.cjs");

// TikTok qaralaması təkbaşına gündəlik kino yerini tutmur.
function kinoBagli(blok,env,now) {
  return !blok || !R.hedefler(env,{}).some(n=>n!=="tiktok" && !Nezaret.kinoBagli(null,n,now,blok));
}

function yerliKanal(x) { return (x?.nov === "fb" && M.urlOlur(x.url,x)) || M.reportajTesdiqli(x) || x?.nov === "tg" || (x?.nov === "ig" && x?.m !== "hesab") || (x?.nov === "rss" && M.saytTesdiqli(x)); }
function siyasetVarsayilan() {
  let app, VK, xeta = "";
  return x => {
    if (xeta) return xeta;
    try {
      if (!app) {
        app = require("../topics.cjs").loadApp(process.cwd());
        VK = require("../video-kanal.cjs");
      }
    } catch (e) { xeta = "siyasi qayda oxunmadı"; return xeta; }
    return Q.siyasiMetn(x, {
      muxalifet: ad => VK.muxalifet(ad),
      muxalifetMetn: metn => VK.muxalifetMetn(metn),
      xarici: row => Hava.ozumuz(row) || yerliKanal(row) ? false : app.xariciPozur({ title: row.title, summary: row.text, source: row.source, sourceUrl: row.sayt || row.sourceUrl || row.link, sahibBot: row.sahib ? 1 : 0 }),
    });
  };
}
function bosHesabat(canli) { return { canli, namized: 0, say: {}, secildi: "", post: [], links: [], quru: false, geriye: false, skip: [], red: [], ms: 0, secimMs: 0, hovuz: {}, gecikmeMs: 0, teze: false }; }
function bildir(env, text, f) { return require("../sahib-bot.cjs").bildir(env, text, f); }
// Bir «yenidən paylaş» əmri üçün bir mesaj. Səbəbin dəqiqəsi dəyişəndə təkrar yazılmır.
function berpaXeber(x, sebeb, state, now, env, f, opts) {
  const metn = !state.sahibBildiris?.[x.id]?.startsWith(x.gelib + "|") && Q.berpaMesaji(x,sebeb,state,now);
  if (!metn) return;
  (state.sahibBildiris ||= {})[x.id] = [x.gelib,x.id,"berpa"].join("|");
  void (opts.bildir || bildir)(env,metn,f).catch(()=>false);
}
// Əmr 24 saata bitir və növbədən səssiz düşürdü. Son dəqiqələrədək növbədə olub
// heç bir hesaba verilməyibsə, sahibə yazılır. Geri götürülən əmrə mesaj yoxdur.
function berpaMuddeti(list, state, now, env, f, opts) {
  for (const x of list) if (x._berpa && x.sahib) (state.berpaEmr ||= {})[x.id] = {son:Date.parse(x.gelib)+86400e3,gorulub:now,
    ad:String(x._tgBasliq || x.title || x.text || "").split("\n")[0].trim().slice(0,120),link:/^https:/.test(x.link || "") ? x.link : ""};
  for (const [id,e] of Object.entries(state.berpaEmr || {})) {
    if (now < e.son) continue;
    delete state.berpaEmr[id];
    // Qəti rəddin (15 günlük qeyd) və ya təhlükəsizlik rəddinin səbəbi artıq yazılıb.
    const red = state.emn?.[id]?.red;
    if (state.baxildi?.[id] - now > 86400e3 || red && state.sahibBildiris?.[id]?.endsWith("|" + red)) continue;
    if (e.son - e.gorulub > 1800e3 || now - e.son > 86400e3 || state.sahibBitdi?.includes(id) || state.posted?.some(p=>p?.id===id)) continue;
    void (opts.bildir || bildir)(env,"⚠️ " + (e.ad ? "«" + e.ad + "» yenidən" : "Video yenidən") + " paylaşılmadı, tapşırığın 24 saatlıq vaxtı bitdi.\n" +
      "Hələ lazımdırsa, linki yenidən göndərin və düyməni basın." + (e.link ? "\n" + e.link : ""),f).catch(()=>false);
  }
}
async function sahibNetice(x, r, nets, {state,env,f,opts,log}) {
  if (r.tam) {
    state.sahibBitdi = [...new Set([...(state.sahibBitdi || []),String(x.id)])];
    await M.novbeBitir(env,f,[x.id]).catch(()=>false);
  }
  const adlar = {instagram:"Instagram",facebook:"Facebook",youtube:"YouTube",telegram:"Telegram",tiktok:"TikTok (qaralama)"};
  const siyahi = list => list.map(n => adlar[n] || n).join(", ");
  const tik = require("./qaralama.cjs").bildiris(state,x,r,nets);
  // Sahib «paylaşıldı» bildirişi istəmir. Uğurlu dərc səssiz qalır.
  // Çatmayan və ya təsdiqlənməyən hesabın səbəbi yazılır.
  const problem = r.tekrar.length || r.qeyriMueyyen.length;
  if (!problem) {
    setir(log,"sahib",x.id + (r.tam ? " tam" : " natamam") + ", paylaşıldı mesajı göndərilmir",env);
    return;
  }
  const metn = [
    "Video: " + (x.title || x.id),
    tik,
    r.tekrar.length ? (r.gozleyir ? "Yenidən yoxlanacaq: " : "Çatmadı: ") + siyahi(r.tekrar) : "",
    r.qeyriMueyyen.length ? "Qəbul təsdiqlənmədi: " + siyahi(r.qeyriMueyyen) : "",
  ].filter(Boolean).join("\n");
  const ok = await (opts.bildir || bildir)(env,metn,f).catch(()=>false);
  setir(log,"sahib",x.id + (r.tam ? " tam" : " natamam") + (ok ? ", nəticə çatdı" : ", nəticə çatmadı"),env);
}
const CEHD = 4;
let novbeBaglandi = false;

// Son kadr xidməti cavab vermədikdə hazır fayl həmin işçinin qovluğunda
// qalır. Eyni tapşırıq yenidən yoxlanarkən montajı təkrarlamaq lazım deyil.
// Burada təsdiq saxlanmır. Hər dəfə son kadrlar yenidən yoxlanır.
// Silmənin büdcəsi, saniyə. 24 dekabrda üç real videoda (20–25 s) 40 və 20
// saniyəlik büdcənin şəkli eyni səviyyədə idi, montaj isə 50–59 s əvəzinə
// 32–39 s çəkdi. 10 saniyədə loqonun izi daha aydın qalır, vaxt isə azalmır.
function silVaxti({teze,sahib,duration}, qal) {
  const bes = Math.max(20,.8*duration);
  if (teze) return Math.round(Math.max(10,Math.min(45,bes,qal-125-1.2*duration)));
  // Önbaxış ən aşağı prioritetlə işləyir. Uzun videoda rəsmə az vaxt qalır.
  // Sahibin videosunda vaxt həddi yoxdur, keyfiyyət tam qalır.
  return sahib ? 90 : Math.round(Math.max(20,Math.min(90,bes,165-1.35*duration)));
}
// 25 dekabrda 6 dəqiqəyə çatmayan xəbər son saniyəyə qədər kodlandı. Yanındakı
// xəbərin nitq yoxlaması buna görə 3 saniyə əvəzinə 109 saniyə çəkdi, ikisi də
// itdi. Ən yaxşı canlı ölçü: nişan silinəndə videonun 1,25 misli, silinmədən
// 0,7 misli. Hədd bundan aşağıdır, çata bilən xəbəri saxlamır.
const sigmir = ({teze,duration,ortuk}, qal) => !!teze && duration > 0 && duration*(ortuk?.length ? .9 : .4) >= qal;
function sahibMontaji(o, sec, cues, render, dir) {
  const acar = require("node:crypto").createHash("sha256").update(JSON.stringify([
    "butov-basliq-6","orijinal",Boolean(o.subs),Son.VERSIYA,sec.id,sec.hash,o.title,o.trim,o.duration,o.ortuk,o.ortukSon,o.yazilar,o.zolaqlar,o.zolaqGuc,o.danisiq,o.siyahi,o.fonsuz,o.mezmun,o.obyektler,cues
  ])).digest("hex");
  const qeyd = path.join(dir,"montaj-izi.json"), iz = require("./qaralama.cjs").iz;
  try {
    const saved = JSON.parse(fs.readFileSync(qeyd,"utf8"));
    if (saved.acar === acar && saved.iz === iz(o.out)) return {ok:true,cevirme:saved.cevirme,subAlt:saved.subAlt,silinen:saved.silinen,anlar:saved.anlar};
  } catch { /* ilk montaj və ya yarımçıq fayl */ }
  const r = render(o);
  if (r.ok) {
    try { fs.writeFileSync(qeyd,JSON.stringify({acar,iz:iz(o.out),cevirme:r.cevirme,subAlt:r.subAlt,silinen:r.silinen,anlar:r.anlar}),{mode:0o600}); }
    catch { /* keş qeydi olmasa da son yoxlama məcburidir */ }
  }
  return r;
}

async function boru(opts = {}) {
  const env = opts.env || process.env, log = opts.log || console.log, f = opts.fetch || globalThis.fetch;
  let now = opts.now || Date.now();
  const state = opts.state || H.bos(), dir = opts.dir || path.join(process.cwd(), "video-v2-out"), run = env.GITHUB_RUN_ID || "yerli";
  const t0 = Date.now(), canli = env.VIDEO_V2_CANLI === "1", hesabat = bosHesabat(canli);
  // Demon nəticə gələndə oyanır. Birdəfəlik çağırış isə öz cavabını gözləyir.
  const paralel = canli && env.VIDEO_V2_MONTAJ === "1" && typeof opts.oyat === "function";
  fs.mkdirSync(dir, { recursive: true });
  H.temize(state, now);
  const acilan = H.azadSiyasi(state);
  if (acilan.length) setir(log, "az", `yapışıq siyasi açıldı (${acilan.length}): ${acilan.join(" | ")}`, env);
  const VE = opts.eman || require("../video-eman.cjs");
  const VTK = opts.tekrar || require("../video-tekrar.cjs");
  let silinib;
  const siyaset = opts.siyaset || siyasetVarsayilan();
  let list = [], rss = [];
  // Yoxlanmış yerli fayl növbəti lent sorğularına görə gözləməsin.
  // Şəxsi əmr hazırdırsa hər ikisini adi qaydada eyni dövrədə götür.
  const montaj = require("./montaj.cjs");
  if (paralel && !sonDovr.get(state)?.fasilə && R.serbestXeber(env,{}) && montaj.xeberHazir() &&
      !montaj.isler.get("sahib")?.msg?.hazir) {
    const VB = require("../video-blok.cjs");
    const b = env.GITHUB_ACTIONS==="true" ? await VB.oxuTez(env,{f,log,now,tekrar:true}) : VB.bos();
    const t = saatOf(opts,now)();
    if (b && !VB.umumiBlok(b,t,true)) {
      R.nezaretYenile(state,b,t);
      // Yalnız işçinin hazır nəticəsini götür. Hesablar, fayl, təkrar,
      // son vaxt və uzaq rezerv adi göndərişlə eyni yerdə yoxlanır.
      if (R.plan(state,t,env).az.some(n=>n==="instagram" || n==="facebook")) {
        silinib = VTK.silinibOxu(env);
        montaj.hazirla([], { state,dir,env,now:t,log,f,oyat:opts.oyat,blok:true,yalnizHazir:true,
          catdir:h=>montajCatdir(h,saatOf(opts,t)(),bosHesabat(true),true) });
      }
    }
  }
  // Gətirmədən sonra da vaxt lazımdır. İlk dərc, hadisə və hesab
  // yoxlamaları da həmin 10 saniyəlik seçimə daxildir.
  const budceMs = Math.min(Q.SECIM_MS - 2500, Number(opts.budceMs) > 0 ? Number(opts.budceMs) : Q.SECIM_MS);
  const basSec = Date.now();
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), budceMs);
  let paket = { namized: [], rss: [], say: {} };
  const secimSaati = opts.tgLent && saatOf(opts,now);
  try { paket = await (opts.topla || (o => M.topla(o)))({ root: opts.root, env, fetch: f, now, log, signal: ac.signal, budceMs, bas: basSec, tgLent:opts.tgLent, saat:secimSaati, menbeQaliq:state.menbeQaliq, havaYoxla:Hava.proqnoz }) || paket; }
  catch (e) { if (!ac.signal.aborted) setir(log, "fetch", `alınmadı (${e.message})`, env); }
  clearTimeout(timer);
  if (secimSaati) now = secimSaati();
  const kohneSahib = env.VIDEO_SAHIB_BASLA ? [] : await M.sahibKohne(env, f).catch(() => []);
  state.sahibBitdi = [...new Set([...(state.sahibBitdi || []), ...kohneSahib].map(String))];
  if (kohneSahib.length && !novbeBaglandi) {
    novbeBaglandi = true;
    M.novbeBitir(env, f, kohneSahib).catch(() => { novbeBaglandi = false; });
  }
  rss = paket.rss || [];
  list = canli ? YB.qat(state,paket.namized || [],{env,now}) : paket.namized || [];
  hesabat.namized = list.length; hesabat.say = paket.say || {};
  setir(log, "fetch", `${list.length} namizəd (sahib ${paket.say?.sahib || 0}, x ${paket.say?.x || 0}, tg ${paket.say?.tg || 0}, ig ${paket.say?.ig || 0}, rss ${paket.say?.rss || 0})`, env);
  silinib = VTK.silinibOxu(env);
  const hovuz = { gelen: list.length, blok: 0, kohne: 0, tekrar: 0, sahib: 0, tecili: 0, az: 0, hava: 0, dunya: 0, genis: 0, qalan: 0 };
  const kecen = [];
  const azJurnal = [];
  const azDeq = x => { const t = x._derc ?? Date.parse(x.publishedAt || ""); return Number.isFinite(t) ? Math.round((now - t) / 60000) : null; };
  const azYaz = (x, sebeb) => { if (Q.azHadise(x) === true) azJurnal.push(`${x.id} ${azDeq(x) == null ? "?" : azDeq(x) + "dəq"} ${sebeb}`.slice(0, 160)); };
  for (const [id, until] of Object.entries(state.baxildi || {})) if (until <= now) delete state.baxildi[id];
  if (canli) berpaMuddeti(list,state,now,env,f,opts);
  const suzgec = list.length && VE.secimUcun ? VE.secimUcun(env) : VE;
  for (const x of list) {
    if (!canli && env.GITHUB_ACTIONS === "true" && x.sahib) continue;
    // Mənbənin ölkəsi yalnız axtarış üçündür. Yerli xəbər icazəsi
    // həmin videonun kadrları yoxlanandan sonra verilir.
    if (env.VIDEO_YERLI_XEBER==="1" && !x.sahib && !x.kino && !Q.havadir(x)) {
      delete x.yerliXeber;
      const Y=require("./yerli-xeber.cjs");
      // Xatirə materialı yalnız adi baxışa gedə bilər. Təzə hadisənin
      // kadr yoxlaması və montajı üçün ayrılan yeri tutmasın.
      x._yerli=Y.kohneMovzu(x) ? false : Y.mekan(x);
    }
    const {icaze,emn} = Sahib.yoxlama(x,state,env,true);
    if (canli && icaze) {
      // Köhnə redaksiya rəddi yeni, birbaşa əmri bir sutka gözlətməsin.
      // Eyni əmrin texniki fasiləsini hər dövrədə yenidən açma.
      const tarix = x.gelib || x.id;
      if ((state.sahibEmr ||= {})[x.id] !== tarix) {
        if (state.baxildi) delete state.baxildi[x.id];
        if (state.cehd) delete state.cehd[x.id];
        state.sahibEmr[x.id] = tarix;
      }
    }
    if (canli && x.sahib && !x._berpa && state.gozle?.length) {
      N.sahibUstun(state, x, env, dir);
    }
    if (canli && x._berpa && state.gozle?.length) N.berpaUstun(state, x, env, dir, now);
    if (canli && suzgec.istisnaVar(x, env) && state.emn?.[x.id] && state.baxildi?.[x.id] > now + 20 * 60e3) delete state.baxildi[x.id];
    if (canli && (state.baxildi?.[x.id] > now || T.gozleyen(state,now,x))) continue;
    const ilk = H.gor(state, x.id, now);
    if (Hava.proqnoz(x)) continue;
    const derc = Q.ilkDerc(x, now, ilk, rss);
    x._derc = derc.vaxt;
    // Təzə post başqa başlığa görə köhnə sayılırsa, səbəbi bir dəfə yaz.
    if (derc.menbe && !x.sahib && Q.azHadise(x) === true && !kohneYazildi.has(x.id) &&
        Q.tezePenceresinde(now - Date.parse(x.publishedAt)) && !Q.tezePenceresinde(now - x._derc)) {
      if (kohneYazildi.size > 500) kohneYazildi.clear();
      kohneYazildi.add(x.id);
      setir(log, "yas", `${x.id} — ${Math.round((now - x._derc) / 60000)} dəq əvvəl: ${String(derc.menbe.source || "kanal")}, ${String(derc.menbe.title || "").replace(/\s+/g, " ").slice(0, 120)}`, env);
    }
    // Eyni postun vaxtını redaktə ilə irəli çəkmək olmaz.
    if (!x.sahib && Q.azSayilir(x) && !Q.havadir(x) && x._derc <= now)
      state.goren[x.id] = x._derc = Math.min(ilk,x._derc);
    if (!x.sahib && /(?:tamaşasından|filmindən|teletamaşa|kinofilmdən)/iu.test(x.text || x.title)) x.m = "kino";
    if (!x.sahib && Q.mahni(x)) x.m = "maraqli";
    let s = "", nov = "";
    if (x.sahib && Q.yeniden(x,state,env)) x._yeniden = Date.parse(env.VIDEO_SAHIB_BASLA);
    if (x.sahib && !x._yeniden && ((state.sahibBitdi || []).includes(String(x.id)) || (state.posted || []).some(p => p && String(p.id) === String(x.id)))) { s = state.posted.some(p=>p.id===x.id && p.nets?.length) ? "sahibin videosu artıq paylaşılıb" : "əvvəlki göndəriş bağlanıb və ya cavab gözlənilir"; nov = "tekrar"; }
    else if (x._berpa && !Q.berpa(x,env,true,now)) { s="təkrar əmri təsdiqlənmədi"; nov="blok"; }
    else if (x._berpa && (s=VTK.silinibTekrar(Q.menbe(x),silinib,now) ||
        suzgec.blokSebebi(Q.menbe(x),{env,state:{emn}}))) nov="blok";
    else if (!MV.uygun(x,state,now,Q.avtomatik(x))) { s="mövzu seçimi bağlıdır"; nov="blok"; }
    else if (!x.sahib && (s = VTK.texnologiya?.(x))) nov = "blok";
    else if (emn[x.id] && !suzgec.istisnaVar(x, env)) { const e = emn[x.id]; s = `təhlükəsizlik rəddi yapışıqdır (${e.red || "qapı"}: ${e.sebeb || ""})`; nov = "blok"; }
    else if ((s = VTK.silinibTekrar(x, silinib, now))) nov = "blok";
    else if ((s = suzgec.blokSebebi(x, { env, state: { emn } }))) nov = "blok";
    else if (!icaze && !suzgec.istisnaVar(x, env) && (s = siyaset(x))) { nov = "blok"; if (!/oxunmadı/.test(s)) H.qeydEmn(state, x.id, s, "siyasi", now); }
    else if (!x.sahib && (s = Q.havaKohne(x, now))) nov = "kohne";
    else if (!x.sahib && Q.azSayilir(x) && (!Number.isFinite(Date.parse(x.publishedAt)) || !Q.tezePenceresinde(saatOf(opts,now)() - x._derc))) {
      s = "10 dəqiqə həddi və ya dərc vaxtı məlum deyil"; nov = "kohne";
    } else if (!x.sahib && (s = Q.teze(x, now, ilk, rss))) nov = "kohne";
    if (!s && canli && env.VIDEO_V2_MONTAJ === "1" && Q.azSayilir(x) && Q.montajQal(saatOf(opts,now)() - x._derc) <= 0) { s = "yükləməyə vaxt qalmayıb"; nov="kohne"; }
    if (!s && (s = Q.tekrar({ ...x, title: x.title || x.text }, state, now, {ilkin:true,env}))) nov = "tekrar";
    if (!s && (s=MV.novbe(x,state,now))) nov = "movzu";
    // Seçilmiş hesabların hamısı bağlıdırsa, montaj rezervdə atılacaq. Açılmasını gözlə.
    if (!s && canli && x._berpa && !R.plan(state,now,env,x).sahib.length) { s = Q.FASILEDE + ": " + x._berpa.nets.join(", "); nov = "tekrar"; }
    if (s && canli && x.sahib && nov === "blok" && emn[x.id]?.red) {
      const melumat = Q.sahibXeber(emn[x.id].red, x);
      const acar = [x.gelib,x.id,emn[x.id].red].join("|");
      if (melumat && (state.sahibBildiris ||= {})[x.id] !== acar) {
        state.sahibBildiris[x.id] = acar;
        void (opts.bildir || bildir)(env,melumat,f).catch(()=>false);
      }
    }
    if (s && canli) berpaXeber(x,s,state,now,env,f,opts);
    if (s) { hovuz[nov] = (hovuz[nov] || 0) + 1; hesabat.skip.push({ id: x.id, sebeb: s }); setir(log, "skip", `${x.id} — ${s}`, env); azYaz(x, s); continue; }
    x._ilk = ilk; x._tecili = Q.tecilidir(x, now, ilk); x._pille = Q.pilleOf(x); hovuz[x._pille] += 1; kecen.push(x); azYaz(x, "keçdi");
  }
  let pay = R.plan(state, now, env);
  const teklif = T.yerVar(state,now) && R.teklifYeri(state,now,env,pay);
  const hovuzSir = Q.secimHovuzu(kecen.filter(x => !canli || Q.avtomatik(x) || teklif), now, rss, state, pay);
  hesabat.ehtiyat = hovuzSir.ehtiyat;
  hesabat.tezeAz = hovuzSir.tezeAz || 0;
  hesabat.kvotaAz = hovuzSir.kvotaAz || 0;
  const sira = MV.sira(Q.siraQur(hovuzSir.list,state,now),state,now,Q.azSayilir);
  hovuz.qalan = sira.length;
  hesabat.hovuz = hovuz;
  hesabat.secimMs = Date.now() - basSec;
  setir(log, "mix", R.hesabat(pay), env);
  const azSay = {};
  for (const s of azJurnal) {
    const seb = / keçdi$/.test(s) ? "keçdi" : (/təhlükəsizlik/.test(s) ? "təhlükəsizlik" : /eyni/.test(s) ? "eyni" : /köhnə/.test(s) ? "köhnə" : "başqa");
    azSay[seb] = (azSay[seb] || 0) + 1;
  }
  const azHesab = Object.entries(azSay).map(([k, n]) => `${k} ${n}`).join(", ");
  setir(log, "az", `${azJurnal.length} namizəd${azHesab ? ` (${azHesab})` : ""}${azJurnal.length ? ": " + azJurnal.join(" | ") : ""}`, env);
  const sahibSay = kecen.filter(x => x.sahib);
  const sahibTeze = sahibSay.filter(x => { const g = Date.parse(x.gelib || x.publishedAt || ""); return Number.isFinite(g) && now - g <= Q.SAHIB_TEZE_DEQ * 60e3 && now - g >= -60e3; });
  setir(log, "sahib", `${sahibSay.length} növbədə, təzə ${sahibTeze.length}${sahibTeze.length ? ": " + sahibTeze.map(x => x.id).join(" ") : ""}`, env);
  setir(log, "secim", `${hesabat.secimMs} ms — gələn ${hovuz.gelen}, blok ${hovuz.blok}, köhnə ${hovuz.kohne}, təkrar ${hovuz.tekrar}, sahib ${hovuz.sahib}, təcili ${hovuz.tecili}, az ${hovuz.az}, dünya ${hovuz.dunya}, geniş ${hovuz.genis}, 10dəq-az ${hesabat.tezeAz}, kvota-az ${hesabat.kvotaAz}`, env);
  let blok, film;
  // Növbə müvəqqəti oxunmasa belə gedən şəxsi montaj öz yerini saxlayır.
  const sahibGozleyir = sira.some(x => x.sahib) ||
    (canli && env.VIDEO_V2_MONTAJ === "1" && require("./montaj.cjs").sahibGedir());
  // Yer bağlı olanda da təzə xəbər hazırlanır. Hazır fayl yer açılanda
  // gözləyir; 10 dəqiqə keçibsə paylaşılmır.
  const sexsiNovbe = () => [...sira.filter(x=>x.sahib), ...MV.sira(kecen.filter(x=>!x.sahib &&
    (Q.azSayilir(x) || (pay.xeberYer && require("./montaj.cjs").namelum(x,now)))),state,now,Q.azSayilir)];
  if (canli) {
    const VB = require("../video-blok.cjs");
    blok = env.GITHUB_ACTIONS === "true" ? await VB.oxuTez(env, { f, log, now, tekrar:env.VIDEO_YERLI_XEBER==="1" }) : VB.bos();
    const fasilə = !blok || VB.umumiBlok(blok, now, true);
    if (paralel) sonDovr.set(state,{fasilə,blok,emrler:list.filter(x=>x.sahib).map(({id,gelib,_budaq})=>({id,gelib,_budaq}))});
    // YouTube-un saatlıq fasiləsi Instagram və Facebook-un xəbərini
    // saxlamasın. Hər hesab öz fasiləsini gözləyir.
    const ayriFasile = R.nezaretYenile(state,blok,now);
    for (const [net,son] of ayriFasile) {
      setir(log, "sec", net + " — nəzarətçinin fasiləsi " + Math.ceil((son-now)/60000) + " dəq, digər hesablar davam edir", env);
    }
    // Boş cavab da dəyişiklikdir — əvvəlki fasilə götürülmüş ola bilər.
    pay = R.plan(state, now, env);
    if (!fasilə) {
      // Digər hesabın arxiv sorğusu, montajı və yükləməsi bu dövrəni saxlamır.
      const qalan = () => caprazGonder({state,dir,env,log,now,f,opts,blok});
      if (paralel) C.fon(state,"capraz",qalan,log);
      else await qalan().catch(()=>setir(log,"post","qalan hesab yoxlanmadı",env));
    }
    // Ayrı işçi arxivi şəxsi montaj zamanı da axtarır. Hazır səhnə
    // şəxsi işin növbəsini tutmadan öz qovluğunda gözləyir.
    if (!fasilə && (!sahibGozleyir || env.VIDEO_V2_MONTAJ === "1") && !kinoBagli(blok,env,now)) {
      try {
        const namized = require("./sahne.cjs").namized(state,now,dir,env,log);
        if (!sahibGozleyir) film = namized;
      }
      catch { setir(log,"kino","arxiv alınmadı, növbəti dövrədə yoxlanacaq",env); }
    }
    let hava;
    if (!fasilə && env.VIDEO_V2_MONTAJ === "1") {
      try { hava = (opts.havaNovbe || Hava.novbe)({state,env,now,dir,log,oyat:opts.oyat}); }
      catch { setir(log,"hava","buraxılış hazırlanmadı, növbəti dövrədə yoxlanacaq",env); }
    }
    const kinoHazir = !fasilə && env.VIDEO_V2_MONTAJ === "1" && require("./montaj.cjs").kinoHazir() &&
      !Q.kinoYeri(state,now) && R.kinoYeri(R.plan(state,now,env,{kino:true}),now) &&
      !kinoBagli(blok,env,now);
    const xeberHazir = env.VIDEO_V2_MONTAJ === "1" && pay.xeberYer && require("./montaj.cjs").xeberHazir();
    const ustun = sahibGozleyir || xeberHazir || kinoHazir || (sira.some(Q.azSayilir) && pay.ustun);
    // Təkrar montajın öz yeri qalır. İlk cəhd gözləmirsə, imzalı
    // qərar və hazır şəxsi qaralama montajın bitməsini gözləməsin.
    const ilkEmr = sira.some(x=>x.sahib && !state.cehd?.[x.id]) ||
      (env.VIDEO_V2_MONTAJ==="1" && require("./montaj.cjs").sahibGedir() && !(state.montaj?.sahib?.cehd>1));
    const novbe = { state, env, f, dir, now, log, opts, VE, VTK, silinib, siyaset, ustun, sahibGozleyir:ilkEmr, fasilə,
      sahibNetice: (x,r,nets) => sahibNetice(x,r,nets,{state,env,f,opts,log}) };
    if (paralel) N.izle(novbe);
    else {
      const hazir = await N.isle(novbe);
      if (hazir) return Object.assign(hesabat, hazir);
    }
    if (hava && !sahibGozleyir && Hava.ozumuz(hava.sec) && !Nezaret.sebeb(state,hava.sec,now) &&
        !siyaset(hava.sec) && !VTK.silinibTekrar(hava.sec,silinib,now)) {
      const burax = () => catdir(hava,{env,log,now,f,state,dir,opts,canli,hesabat:paralel ? bosHesabat(true) : hesabat});
      if (paralel) C.fon(state,"hava",async()=>{
        const r = await burax();
        if (!r.ok) setir(log,"hava",r.sebeb,env);
      },log);
      else {
        const r = await burax();
        if (r.ok) { hesabat.secildi = hava.sec.id; return hesabat; }
        setir(log,"hava",r.sebeb,env);
      }
    }
    const yerVar = pay.xeberYer || (sahibGozleyir ? pay.sahib.length : pay.tesdiqYer);
    if (fasilə || !yerVar) {
      if (!fasilə && env.VIDEO_V2_MONTAJ === "1") require("./montaj.cjs").hazirla(
        sexsiNovbe(), { state,dir,env,now,log,f,saxla:true,oyat:opts.oyat });
      setir(log, "sec", fasilə || "hesablarda uyğun yer yoxdur, növbə saxlanır", env);
      return hesabat;
    }
  }
  if (film) sira.splice(sira.some(Q.azSayilir) ? 1 : 0, 0, film);
  if (canli && env.VIDEO_V2_MONTAJ === "1") {
    const kinoBlok = kinoBagli(blok,env,now);
    // Şəxsi video daima birinci çatdırılır. Onun montajı gedərkən
    // ayrıca xəbər işçisinin 10 dəqiqəlik pəncərəsi boş keçməsin.
    const namizedler = sahibGozleyir ? sexsiNovbe() :
      MV.sira([...new Set([...sira,...kecen])],state,now,Q.azSayilir);
    const gonder = hazir => {
      hesabat.secildi ||= hazir.sec.id;
      return montajCatdir(hazir,saatOf(opts,now)(),paralel ? bosHesabat(true) : hesabat,kinoBlok);
    };
    // Xəbər həddi dolu, təsdiq yeri açıq olanda da təzə xəbər hazırlanır.
    // Hazır fayl yer açılana qədər saxlanır.
    const hazir = require("./montaj.cjs").hazirla(namizedler, { state, dir, env, now, log, f, blok:kinoBlok,oyat:opts.oyat,
      saxla: !pay.xeberYer && "xeber", catdir:paralel ? gonder : undefined });
    if (hazir) await gonder(hazir);
    else if (state.kinoNovbe) {
      const kino = ()=>require("./kino-novbe.cjs").isle({state,env,dir,log,now:saatOf(opts,now)(),f,opts,
        gozle:sahibGozleyir || kinoBlok || !!hesabat.secildi || kecen.some(Q.azSayilir) || require("./montaj.cjs").xeberHazir(),
        blokla:(x,file)=>VTK.silinibTekrar(x,silinib,now) || Nezaret.sebeb(state,x,now) ||
          VE.blokSebebi(x,{env,state,fayl:file}) || siyaset(x)});
      if (paralel) C.fon(state,"kino",kino,log);
      else hesabat.secildi = await kino() || "";
    }
    return hesabat;
  }
  async function montajCatdir(hazir,now,hesabat,kinoBlok) {
    const x = hazir.sec;
    const {icaze,emn} = Sahib.yoxlama(x,state,env);
    // Montaj gedərkən növbədən geri götürülmüş və ya yenilənmiş
    // tapşırığın əvvəlki versiyasını göndərmə.
    if (!emrQalir(x,list)) {
      setir(log,"sahib","montajın tapşırığı artıq növbədə yoxdur və ya dəyişib",env);
      return hesabat;
    }
    const red = Q.tekrar(x, state, now,{env}) || MV.novbe(x,state,now) || VTK.silinibTekrar(x, silinib, now) ||
      (x._berpa && (VTK.silinibTekrar(Q.menbe(x),silinib,now) ||
       VE.blokSebebi(Q.menbe(x),{env,state:{emn},fayl:hazir.out}))) ||
      VE.blokSebebi(x,{env,state:{emn},fayl:hazir.out}) || (!icaze && !VE.istisnaVar(x,env) && siyaset(x)) ||
      (x.kino && !x.sahib && (kinoBlok || Q.kinoYeri(state,now) || !R.plan(state,now,env,{kino:true}).tesdiqYer)) ||
      Nezaret.sebeb(state,x,now);
    if (red || !fs.existsSync(hazir.out) || require("./qaralama.cjs").iz(hazir.out) !== hazir.iz) {
      if (x._kataloq) require("./sahne.cjs").yeniden(state,now,x.id);
      (state.baxildi ||= {})[x.id] = now + (red ? 300000 : 30000);
      setir(log,"post",x.id + " — hazır video getmədi: " + (red || "montaj dəyişib"),env);
      setir(log,"skip",x.id + " — " + (red || "montaj dəyişib"),env);
      if (red && canli) berpaXeber(x,red,state,now,env,f,opts);
      return hesabat;
    }
    const r = await catdir(hazir,{env,log,now,f,state,dir,opts,canli,hesabat,rss});
    if (!r.ok) {
      setir(log,"post",x.id + " — hazır video getmədi: " + r.sebeb,env);
      setir(log,"skip",x.id + " — " + r.sebeb,env);
      // Rədd olunan şəxsi video dərhal yenidən hazırlanıb o birilərin yerini tutmasın.
      if (canli && x.sahib && emrQalir(x,sonDovr.get(state)?.emrler || list)) {
        if (!(state.baxildi?.[x.id] > now)) (state.baxildi ||= {})[x.id] = now + 30000;
        berpaXeber(x,r.sebeb,state,now,env,f,opts);
      }
    }
    return hesabat;
  }
  if (!sira.length) { setir(log, "sec", "uyğun namizəd qalmadı", env); hesabat.ms = Date.now() - t0; return hesabat; }
  let oldu = false;
  for (const sec of sira.slice(0, CEHD)) {
    const kilid = H.tut(state, sec, now, run);
    if (kilid) { setir(log, "skip", `${sec.id} — ${kilid}`, env); continue; }
    setir(log, "sec", `${sec.id} — ${sec._pille}${sec.sahib ? " sahib" : ""}${sec._tecili ? " təcili" : ""}`, env);
    hesabat.secildi = sec.id;
    const r = await emal(sec, { env, log, now, f, state, dir, run, VE, opts, canli, hesabat, rss });
    if (r.geriye) hesabat.geriye = true;
    if (r.ok) { oldu = true; hesabat.geriye = false; break; }
    setir(log, "skip", `${sec.id} — ${r.sebeb}`, env);
    H.burax(state, sec.id);
  }
  if (canli && !sira.some(x => x.sahib) && teklif) {
    const yad = kecen.find(x => x.id !== hesabat.secildi && !Q.avtomatik(x));
    if (yad) {
      setir(log, "sec", `${yad.id} — təsdiq növbəsi`, env);
      await emal(yad, { env, log, now, f, state, dir, run, VE, opts, canli, hesabat: { ...hesabat, post: [], links: [], red: [] } }).catch(() => {});
    }
  }
  if (!oldu) setir(log, "sec", "bu dövrədə namizədlərin sonrakı qapısı keçmədi", env);
  hesabat.ms = Date.now() - t0;
  if (oldu) setir(log, "vaxt", `${Math.round(hesabat.ms / 1000)} s`, env);
  return hesabat;
}

function emrQalir(x,list) {
  return !x.sahib || !(x._budaq || x._berpa) || list.some(a=>a._budaq===x._budaq && a.id===x.id && a.gelib===x.gelib);
}
function saatOf(opts, now) {
  if (typeof opts.saat === "function") return opts.saat;
  if (opts.now) return () => opts.now;
  return () => Date.now();
}
async function emal(sec, { env, log, now, f, state, dir, VE, opts, canli, hesabat, rss }) {
  const saat = saatOf(opts, now);
  const ilk = sec._derc || Date.parse(sec.publishedAt || "") || Number(sec._ilk) || now;
  const gec = () => Math.max(0, saat() - ilk);
  // Yer boş olsa da 10 dəqiqəni keçmiş xəbəri buraxma.
  if (canli && !sec._capraz && Q.azSayilir(sec) && !Q.tezePenceresinde(gec())) return { ok: false, sebeb: "10 dəqiqə həddi" };

  const tEnd = saat();
  opts.merhele?.("endirme");
  const is = path.join(dir, "in.mp4");
  const en = sec.tur === "tgfile" || sec._aciqHash ? require("./sahib.cjs").gotur(sec,dir,is) : sec._tgApi ? require("./tg-api.cjs").gotur(sec,dir,is) : sec._kataloq ? require("./sahne.cjs").gotur(sec, opts.filmDir || dir, is) : await (opts.endir || MD.endir)(sec.url, is, f, sec);
  const endirme = saat() - tEnd;
  if (!en.ok) return { ok: false, sebeb: en.sebeb };
  let info = (opts.probe || MD.probe)(is);
  if (!info?.duration) return { ok: false, sebeb: "video oxunmadı" };
  const asli = sec._capraz && sec.davam ? sec.hash : null;
  sec.duration = info.duration; sec.audio = info.audio; sec.hash = (opts.hash || MD.hash)(is);
  if (sec._capraz && (!asli || asli !== sec.hash)) return {ok:false,sebeb:"qalan hesabın mənbə faylı dəyişib"};
  if (sec._ehtiyat && sec.hash && sec._evvelkiHash === sec.hash)
    return {ok:false,sebeb:"eyni video başqa kanalda təkrar edilib"};
  // Uzun xəbər kadr, nitq, yazı silmə və kodlamadan əvvəl 59 saniyəyə düşür.
  // Canlı işçi vaxtla məhdudlaşdırılmış probe verir. Kəsimi həmin
  // işçinin öz funksiyası ilə apar, orijinal faylın izi dəyişməsin.
  const kesilen=(!opts.probe || opts.xeberKes) && !sec.sahib && !sec.kino && !sec._berpa;
  if (kesilen && info.duration > Q.KINO_MAX_S) {
    const kes = (opts.xeberKes || MD.xeberKes)(is, info.duration, Q.KINO_MAX_S);
    if (!kes?.ok) return { ok: false, sebeb: kes?.sebeb || "uzun xəbər kəsilmədi" };
    info = (opts.probe || MD.probe)(is);
    if (!info?.duration) return { ok: false, sebeb: "video oxunmadı" };
    if (info.duration>Q.KINO_MAX_S) return {ok:false,sebeb:"uzun xəbər kəsilmədi"};
    sec.duration = info.duration;
    setir(log, "render", `${sec.id} — uzun mənbə ${Math.round(kes.evvel)} s, ${Math.round(kes.bas)} saniyədən ${Math.round(info.duration)} s kəsildi`, env);
  }
  if (!opts.probe || opts.goruntuIzi) sec.goruntuIzi = (opts.goruntuIzi || require("./goruntu-izi.cjs").iz)(is);
  const icra = sec._berpa?.operator ? env : undefined;
  const hs = Q.tekrar(sec, state, now, {ilkin:true,env:icra});
  if (hs) return { ok: false, sebeb: hs };
  const {icaze,emn} = Sahib.yoxlama(sec,state,env);
  if (!icaze && Sahib.birbasa({...sec,hash:""},env,true)) return {ok:false,sebeb:"tapşırıqdakı fayl dəyişib"};
  const blokFayl = VE.blokSebebi(sec, { env, state: { emn }, fayl: is }) ||
    (sec._berpa && VE.blokSebebi(Q.menbe(sec), {env,state:{emn},fayl:is}));
  if (blokFayl) return { ok: false, sebeb: blokFayl };
  // Təkrar və blok orijinal faylla yoxlanıb. Sahibin öz faylı və səhnə bütöv qalır.
  if (!sec.sahib && !sec._berpa && !sec._kataloq && sec.m !== "kino" && (opts.sonKart || !opts.probe)) {
    const kart = (opts.sonKart || require("./son-kart.cjs").kes)(is,info.duration);
    if (kart > 0) {
      info = (opts.probe || MD.probe)(is);
      if (!info?.duration) return { ok: false, sebeb: "video oxunmadı" };
      sec.duration = info.duration;
      setir(log, "render", `${sec.id} — sondakı loqo kartı kəsildi, ${kart.toFixed(1)} s`, env);
    }
  }

  const tTr = saat();
  opts.merhele?.("kadr");
  const yollar = (opts.kadrlar || MD.kadrlar)(is, path.join(dir, "kadr"));
  if (!yollar.length) return { ok: false, sebeb: "kadr çıxmadı" };
  // Nitq yazısı kadr baxışını gözləmir. Rədd olsa nəticə atılır.
  const nitqSan = sec.sahib && info.duration > 180 ? 90 : info.duration;
  const nitqQovluq = env.VIDEO_DINLE_QOVLUQ || env.KINO_DINLE_QOVLUQ;
  const nitqGozle = !opts.yaz && canli && info.audio && env.VIDEO_YAZI !== "0" && Q.azSayilir(sec)
    ? A.yazAsync(is, { env: { ...env, YAZI_SANIYE: String(Math.ceil(nitqSan)), VIDEO_DINLE_QOVLUQ: nitqQovluq,
      YAZI_DEQIQ_QOVLUQ: nitqQovluq, YAZI_YERLI_CEM: "1" } }) : null;
  const sorgu = opts.sorgu || Y.sorgu;
  sec.evvelkiBasliq = Q.evvelkiBasliq(sec, state, now);
  const muqayise = sec.evvelkiBasliq ? "\nƏvvəlki xəbərin başlığı (yalnız müqayisə üçün): " + JSON.stringify(sec.evvelkiBasliq) : "";
  const yoxlaBir = async (elave = "") => {
    try {
      const h = Y.tehlukesizlikOxu(await sorgu(`${Y.PROMPT}${elave}${sec.text || sec.title || ""}${muqayise}`, yollar, { env, fetch: f, log, gemini: opts.gemini }));
      if (sec.sahib || !h.siyahiXeta) return h;
      // Başqa videoda siyahının ölçü xətası adi başlığın xətası kimidir, bir dəfə yenidən ölçülür.
      const dar = b => b[2]*b[3] <= .45;
      return {...h,siyahiXeta:"",ortukXeta:h.siyahiXeta,nisanlar:undefined,siyahi:h.siyahi.filter(dar),zolaqlar:h.zolaqlar.filter(dar)};
    }
    catch (e) { return { ok: false, sebeb: Y.kadrXetasi(e) }; }
  };
  opts.merhele?.("yoxlama");
  let hokm = await yoxlaBir();
  if (!hokm?.ok && /cavab oxunmadı|cavab vermədi|timeout|aborted|abort/i.test(`${hokm?.sebeb || ""}`)) {
    setir(log, "yoxla", `${sec.id} — xidmət cavab vermədi, bir də`, env);
    hokm = await yoxlaBir();
  }
  if (canli && !sec.sahib && hokm?.ok && !hokm.red && hokm.goruntu !== "kart" && hokm.ortukXeta &&
      (sec._kataloq || ((Q.azSayilir(sec) || opts.xeber) && Q.montajQal(gec()) > 30000))) {
    // Yalnız texniki qutu xətasını eyni altı kadrdan bir dəfə yenidən ölç.
    // İlkin rədd dəyişmir. Yeni ölçü səhvdirsə, sonrakı qapını keçmir.
    const qorunan = hokm.yazilar.slice(0,24).map(([x,y,w,h])=>
      [y,x,y+h,x+w].map(v=>Math.round(v*1000)));
    const qeyd = qorunan.length ? "\nƏvvəl ölçülmüş qorunan yazılar (box_2d) " + JSON.stringify(qorunan) +
      ". Nişanı ayrıca ölç. Yazını daraltma, nişanı buraxma.\n" : "";
    const evvel = hokm;
    const olcu = await yoxlaBir(qeyd + Y.ORTUK_DUZELT);
    if (olcu?.ok && !olcu.red && olcu.goruntu !== "kart" && !olcu.ortukXeta) {
      const {ortuk,ortukXeta} = olcu;
      // Siyahı yanındakı başlıqla birləşsə, siyahı kimi tanınmır.
      const adli = [...(hokm.siyahi||[]),...(olcu.siyahi||[])], siyahi = Z.birlesdir(adli);
      const zolaqlar = [...Z.birlesdir([...(hokm.zolaqlar||[]),...(olcu.zolaqlar||[])].filter(b=>!adli.includes(b))),...siyahi];
      if (!ortuk.some(b => hokm.yazilar.some(y => Y.kesisir(y,b))))
        hokm = {...hokm,ortuk,ortukXeta,zolaqlar,siyahi,yazilar:hokm.yazilar.concat(olcu.yazilar),
          danisiq:hokm.danisiq.concat(olcu.danisiq),sehne:hokm.sehne.concat(olcu.sehne)};
    } else {
      hokm = olcu;
      // İkinci ölçüdə də nişan yazıya toxunur. Hər iki ölçünün yazılarını
      // qoru, qutunu onlardan ayır. Ayrılmırsa video rədd olunur.
      const ortuk = olcu?.ok && !olcu.red && olcu.nisanlar && Y.nisaniAyir(olcu.nisanlar,[...olcu.yazilar,...evvel.yazilar]);
      if (ortuk) hokm = {...olcu,ortuk,ortukXeta:"",yazilar:olcu.yazilar.concat(evvel.yazilar),
        danisiq:olcu.danisiq.concat(evvel.danisiq),sehne:olcu.sehne.concat(evvel.sehne)};
    }
  }
  if (!hokm?.ok) {
    const sebeb = hokm?.sebeb || "";
    if (sebeb.startsWith("Kadr ")) return {ok:false,sebeb,qati:sebeb === "Kadr rəddi"};
    return {ok:false,sebeb:sebeb === "cavab oxunmadı" ? "yoxlama xidməti cavab vermədi" : "Kadr cavabı natamamdır"};
  }
  if (!sec.sahib && hokm.goruntu === "kart") return { ok: false, sebeb: "real görüntü deyil: kart, şəkil, slayd və ya stok" };
  if (!sec.sahib && (opts.hereket || MD.hereketYoxdur)(yollar) && !(opts.hereketVar || MD.hereketVar)(is)) return { ok: false, sebeb: "hərəkət yoxdur, şəkil və ya kart" };
  const istisna = VE.istisnaVar(sec, env) || (icaze && Sahib.redaksiya(hokm.red));
  if (hokm.red && !istisna) {
    if (hokm.red !== "siyasi" || Q.siyasiHucum(hokm.sebeb)) H.qeydEmn(state, sec.id, hokm.sebeb || hokm.red, hokm.red, now);
    setir(log, "red", `${sec.id} — ${hokm.red}: ${hokm.sebeb}`, env);
    hesabat.red.push({ id: sec.id, red: hokm.red });
    if (sec.sahib) {
      const ok = await (opts.bildir || bildir)(env, Q.sahibXeber(hokm.red, sec), f).catch(() => false);
      setir(log, "sahib", ok ? "rədd səbəbi göndərildi" : "rədd səbəbi göndərilmədi", env);
    }
    // Qalıcı olmayan siyasi hökm jurnalda ümumi xəta kimi itməsin.
    return { ok: false, sebeb: (state.emn?.[sec.id] ? "" : "siyasi hökm: ") + (hokm.sebeb || hokm.red) };
  }
  if (hokm.sehneNovu) sec.sehneNovu=hokm.sehneNovu;
  const emr = Sahib.faylEmri(sec,env);
  // Mənbəyə əl ilə baxış yalnız imzaya uyğun orijinal faylın sahələrini
  // müəyyən edir. Modelin təhlükəsizlik hökmü və son yoxlama qüvvədədir.
  if (emr?.saheler && Array.isArray(emr.saheler.ortuk) && Array.isArray(emr.saheler.yazilar)) {
    const {ortuk,yazilar,danisiq,sehne,zolaqlar,siyahi,ortukXeta} = Y.tehlukesizlikOxu({ortuk:emr.saheler.ortuk,yazilar:emr.saheler.yazilar,zolaqlar:emr.saheler.zolaqlar});
    if (ortukXeta) return {ok:false,sebeb:ortukXeta};
    const {obyektler}=Y.tehlukesizlikOxu({obyektler:emr.saheler.obyektler});
    hokm = {...hokm,ortuk,yazilar,danisiq,sehne,zolaqlar,siyahi,ortukXeta,obyektler:obyektler.length ? obyektler : hokm.obyektler};
  }
  if (hokm.ortukXeta) return {ok:false,sebeb:hokm.ortukXeta};
  if (!sec.sahib && hokm.siyahiXeta) return {ok:false,sebeb:hokm.siyahiXeta};
  // Bütöv qrafik montajda yazını silmək görüntünü dağıdır (tg-redaktoraaz/17819).
  if (hokm.qrafika && hokm.zolaqlar?.length && !sec.sahib) return {ok:false,sebeb:"mənbənin qrafik montajıdır, yazısı təmiz silinmir"};
  setir(log, "yoxla", `${sec.id} — ${hokm.red && istisna ? `istisna, ${hokm.red} tətbiq olunmur` : "keçdi"}`, env);
  if (!sec.sahib && !sec._kataloq) {
    sec.coxMuhum = hokm.coxMuhum;
    sec.yeniFakt = hokm.yeniFakt;
    const yerli = Q.azHadise(sec) !== false;
    if (hokm.hava || Hava.proqnoz(sec)) return {ok:false,qati:true,sebeb:"kənar hava proqnozu"};
    if (env.VIDEO_YERLI_XEBER==="1") {
      sec._az=sec._yerli=sec.yerliXeber=require("./yerli-xeber.cjs").tesdiq(sec,hokm);
      if (opts.xeber && sec.yerliXeber && Q.azSayilir(sec)) opts.mekanTesdiq?.();
    } else sec._az = yerli && (hokm.azXeber || (Q.etibarliAz(sec) && Q.azHadise(sec) !== false));
  }
  if (!sec.sahib && sec.m === "kino" && (!sec._kataloq || sec._tgSahne) &&
      (!hokm.kino || (sec._tgSahne && require("../video-kino.cjs").normal(hokm.film) !== require("../video-kino.cjs").normal(sec.film))))
    return { ok:false, qati:true, sebeb:"səhnə təsdiqlənmədi" };
  if ((!sec.sahib && hokm.kino) || sec._kataloq) {
    sec.kino = true; sec.film = Q.kinoBasliq(sec._kataloq ? sec.film : hokm.film);
    if (!sec.sahib && Q.kinoYeri(state, now)) return { ok: false, sebeb: Q.kinoYeri(state, now) };
    if (!sec.film) return { ok: false, sebeb: "kino klipinin film adı yoxdur" };
    if (!sec.sahib && !sec._kataloq && !require("./sahne.cjs").uygunAd(sec.film,state.kino,now))
      return { ok:false, qati:true, sebeb:"əsər qadağandır və ya bu yaxınlarda verilib" };
  }
  if (!MV.uygun({...sec,title:hokm.basliq,tesvir:hokm.tesvir},state,now,Q.avtomatik(sec))) return {ok:false,sebeb:"mövzu seçimi bağlıdır"};
  // Təsdiq növbəsi dolu olanda qeyri-yerli videonun nitqini və
  // montajını xəbər işçisində başlatma. Sahib və səhnə öz yolunda qalır.
  if (canli && opts.hazirla && opts.xeber && opts.yalnizXeber &&
      !sec.sahib && !sec.kino && !Q.azSayilir(sec)) return {ok:false,kod:"baxis"};
  const trim = sec.kino && !sec.sahib && info.duration > Q.KINO_MAX_S ? Q.KINO_MAX_S :
    sec.sahib && info.duration > 180 ? 90 : 0;
  if (kesilen && info.duration > Q.KINO_MAX_S)
    return { ok: false, sebeb: "uzun xəbər kəsilmədi" };
  const sonS = trim || info.duration;
  // Yalnız yerli olduğu kadr və mənbə ilə təsdiqlənmiş təzə xəbər
  // də səsin növünü yenidən yoxlaya bilər. Vaxt və qadağalar dəyişmir.
  const nitqBerpaOlur=()=>sec.sahib || (env.VIDEO_YERLI_XEBER==="1" &&
    sec.yerliXeber===true && sec._yerli===true && !sec.kino && Q.azSayilir(sec) && Q.montajQal(gec())>0);
  let danisiq = null;
  if (canli && !asli && Q.azSayilir(sec) && Q.montajQal(gec()) <= 0) return { ok: false, sebeb: `gecikmə ${Math.round(gec() / 1000)} s, yükləməyə vaxt qalmayıb` };
  // Yalnız SHA-256 ilə tutuşdurulmuş orijinalın redaktə edilmiş
  // tərcüməsini qəbul et. Hər sətir həmin faylın vaxtına sığmalıdır.
  const { idmanVideo } = require("../video-yazi.cjs");
  const idman = idmanVideo(sec,hokm,emr);
  const hazirMetn=!idman && info.audio && emr?.tercume;
  const setirler=hazirMetn?.setirler;
  if (sec.kino && !sec.sahib) {
    opts.merhele?.("nitq");
    const D = require("./kino-dil.cjs");
    const dinle = {audio:info.audio,env,log,yaz:opts.yaz || A.yaz};
    const r = sec._kataloq && sec._tgSahne && info.duration<=Q.KINO_MAX_S
      ? await D.arxiv(is,{...dinle,duration:info.duration,fetch:f,gemini:opts.gemini}) : D.yoxla(is,dinle);
    if (!r.ok) return r;
    danisiq = r.danisiq;
  } else if (hazirMetn && Array.isArray(setirler) && setirler.length && setirler.length<=100 &&
      /^[a-z]{2}$/.test(hazirMetn.dil) && A.lazim({audio:true,dil:hazirMetn.dil,soz:4}) &&
      setirler.every((c,i)=>Number.isFinite(c?.b) && Number.isFinite(c?.s) &&
        c.b>=(i?setirler[i-1].s:0) && c.s>c.b && c.s<=sonS &&
        typeof c.m==="string" && c.m.trim() && c.m.length<=240)) {
    danisiq={audio:true,dil:hazirMetn.dil,soz:4, hisseler:setirler};
  } else if (!idman && info.audio && env.VIDEO_YAZI !== "0") {
    opts.merhele?.("nitq");
    const qovluq=env.VIDEO_DINLE_QOVLUQ || env.KINO_DINLE_QOVLUQ;
    const dinle = e => (opts.yaz || A.yaz)(is,{env:{...e,YAZI_SANIYE:String(Math.ceil(sonS))},log});
    try {
      // Sahibin film səhnəsində adı az nitqi təsdiqləyir. Orada az və tr ayrı qalır.
      danisiq=nitqGozle ? await nitqGozle : dinle({...env,VIDEO_DINLE_QOVLUQ:qovluq,YAZI_DEQIQ_QOVLUQ:qovluq,...(sec.sahib && hokm.kino ? {} : {YAZI_YERLI_CEM:"1"})});
      // Dil üzrə ikinci rəy nitqin özünü daşımır. Xarici səsdirsə
      // onu da dinlə. Boş hissəli nəticəni keşdən uğur kimi götürmə.
      const bos = y => y?.bos_xarici>0 || (y?.yalniz_dil && y.ikinci && y.dil && !require("../video-yazi.cjs").tercumesiz(y.dil));
      // Eyni dildə məcburi ikinci tanıma fərqli dildəki bütöv cavabı
      // qonşu natiqin son sözləri ilə əvəz edə bilər.
      const RP=require("./replika.cjs");
      const nitqBerpa=async ilkin=>{
        if (!nitqBerpaOlur() || !ilkin?.audio) return null;
        const y=await RP.sahibNitq(is,ilkin,sonS,{env,fetch:f,log,qisa:opts.nitqNovu,dinle:opts.replikaDinle});
        if (y && !(y.hisseler||[]).length) setir(log,"ses","mənalı nitq yoxdur, orijinal səs, altyazı yoxdur",env);
        else if (y) setir(log,"ses",(sec.sahib ? "sahib" : "yerli xəbər")+" nitqi bərpa olundu, dil "+(y.dil||"")+" "+(y.dil_p||""),env);
        return y;
      };
      if (sorgu===Y.sorgu && !opts.gemini && danisiq?.audio && !danisiq.yalniz_dil &&
          !require("../video-yazi.cjs").tercumesiz(danisiq.dil) && danisiq.xarici_aralar?.length &&
          (danisiq.replika_aralari?.length || danisiq.xarici_aralar.length>1 || danisiq.bos_xarici)) {
        const ilkin=danisiq;
        try { danisiq=await RP.dinle(is,ilkin,sonS,{env,fetch:f,log}); }
        catch(e) { if (e?.code==="KADR_REDD") throw e; danisiq=null; }
        if (!danisiq) danisiq=await nitqBerpa(ilkin);
        else if (RP.latinca(danisiq)) {
          const duz=RP.berpa(ilkin,danisiq,sonS);
          setir(log,"ses","ikinci dinləmə nitqi latın hərfləri ilə yazıb, "+(duz ? "kiril yazısı dəqiq modeldən götürüldü" : "dəqiq modelin yazısı uyğun gəlmir"),env);
          if (duz) danisiq=duz;
        }
        if (!danisiq) return {ok:false,sebeb:"xarici replikalar səslə tutuşmadı"};
      } else if (bos(danisiq)) {
        const model=require("../video-yazi.cjs").IKINCI_REY.model;
        const ilkin=danisiq;
        let tekrar=null;
        try {
          tekrar=dinle({...env,YAZI_IKINCI:"0",YAZI_YALNIZ_DIL:"0",YAZI_KES_FAYL:"",
            ...(qovluq ? {YAZI_QOVLUQ:qovluq,YAZI_MODEL:model} : {})});
        } catch(e) { if (e?.code==="KADR_REDD") throw e; }
        if (!tekrar || bos(tekrar) || !A.lazim(tekrar) || !A.ehate(ilkin.xarici_aralar,tekrar.hisseler)) {
          danisiq=await nitqBerpa(tekrar || ilkin);
          if (!danisiq) return {ok:false,sebeb:"xarici nitqin yazısı yarımçıqdır"};
        } else danisiq=tekrar;
      }
    }
    catch (e) {
      if (e?.code==="KADR_REDD") return {ok:false,sebeb:Y.kadrXetasi(e),qati:true};
      if (nitqBerpaOlur() && danisiq?.audio) {
        try {
          danisiq=await require("./replika.cjs").sahibNitq(is,danisiq,sonS,{env,fetch:f,log,qisa:opts.nitqNovu,dinle:opts.replikaDinle});
        } catch(err) {
          if (err?.code==="KADR_REDD") return {ok:false,sebeb:Y.kadrXetasi(err),qati:true};
          danisiq=null;
        }
        if (danisiq) {
          if (!(danisiq.hisseler||[]).length) setir(log,"ses","mənalı nitq yoxdur, orijinal səs, altyazı yoxdur",env);
        } else return { ok: false, sebeb: "danışıq yazılmadı və ya təkrar dinləmə alınmadı" };
      } else return { ok: false, sebeb: "danışıq yazılmadı və ya təkrar dinləmə alınmadı" };
    }
    if (danisiq == null) return { ok: false, sebeb: "danışıq yazılmadı, xarici nitq ola bilər" };
  }
  if (sec.kino && !sec.sahib) {
    sec.dil = "az";
    if (!R.plan(state,now,env,{kino:true}).tesdiqYer) return { ok:false, sebeb:"kino üçün yer yoxdur" };
    if (!opts.hazirla && env.GITHUB_ACTIONS === "true") {
      const VB = require("../video-blok.cjs"), d = await VB.oxuTez(env, {f, log, now});
      if (kinoBagli(d,env,now)) return {ok:false,sebeb:"kino üzrə aktiv blok"};
    }
  }
  danisiq = require("../video-yazi.cjs").yazisiz(danisiq);
  if (!idman && sorgu===Y.sorgu && !opts.gemini && danisiq?.hisseler!==setirler && A.lazim(danisiq)) {
    const rows=A.hisseler(danisiq,sonS);
    if (rows.length===1 && rows[0].m.split(/\s+/u).length<=4) {
      const h=rows[0];
      // Qısa klipdə nitqin əvvəlini və sonunu da eşit. Başlığı və
      // ilk tanımanın cavabını bu sorğuya göndərmə.
      const ses=A.sesHissesi(is,[{b:Math.max(0,h.b-.25),s:Math.min(sonS,h.s+.35)}]);
      let m;
      try { m=await Y.qisaSes(ses,{env,fetch:f,log}); }
      catch(e) { return {ok:false,sebeb:Y.kadrXetasi(e)}; }
      if (m==null) return {ok:false,sebeb:"qısa nitq səsdə təsdiqlənmədi"};
      danisiq={...danisiq,metn:m,soz:m?m.split(/\s+/u).length:0,hisseler:m?[{...h,m}]:[]};
      if (!m) danisiq.dil="";
    }
  }
  if (danisiq) sec.nitqIzi = MV.nitqIzi(danisiq.metn || A.hisseler(danisiq).map(h=>h.m).join(" "));
  let hisseler = A.hisseler(danisiq,sonS);
  let xarici = !idman && A.lazim(danisiq);
  if (xarici && !A.ehate(danisiq.xarici_aralar,hisseler,sonS)) {
    if (nitqBerpaOlur()) {
      const berpa=await require("./replika.cjs").sahibNitq(is,danisiq,sonS,{env,fetch:f,log,qisa:opts.nitqNovu,dinle:opts.replikaDinle});
      if (berpa && !(berpa.hisseler||[]).length) {
        danisiq=berpa;
        setir(log,"ses","mənalı nitq yoxdur, orijinal səs, altyazı yoxdur",env);
      } else if (berpa && A.ehate(berpa.xarici_aralar,A.hisseler(berpa,sonS),sonS)) danisiq=berpa;
      else return {ok:false,sebeb:"xarici nitqin yazısı yarımçıqdır"};
      hisseler=A.hisseler(danisiq,sonS);
      xarici=!idman && A.lazim(danisiq);
      sec.nitqIzi=MV.nitqIzi(danisiq.metn || hisseler.map(h=>h.m).join(" "));
    } else return {ok:false,sebeb:"xarici nitqin yazısı yarımçıqdır"};
  }
  const hazirTercume = !!(xarici && setirler && danisiq.hisseler===setirler);
  setir(log, "ses", info.audio && idman ? "idman, orijinal səs" : info.audio ? `orijinal səs, dil ${danisiq?.dil || "nitq yox"}` : "səs axını yoxdur", env);
  const menbe = (Q.linksiz(sec.text) || Q.linksiz(sec.title)).slice(0,1500);
  const nitq = (A.hisseler(danisiq).map(h => h.m).join(" ") || danisiq?.metn || "").slice(0,2500);
  const forma = Y.menbeFormasi(menbe);
  let yox = null;
  const ozBasliq = sec.sahib && sec.sahibBot && sec._sahibImzali && sec._tgBasliq &&
    (sec.tur!=="tgfile" || Sahib.fayldir(sec)) ? sec._tgBasliq : "";
  delete sec._tgBasliq;
  const secilmis = ozBasliq || emr?.basliq;
  const eser = sec.sahib && hokm.kino && Q.kinoBasliq(hokm.film);
  // Qısa əsər adında Azərbaycan hərfi olmaya bilər. Sahibin öz
  // təsdiqli səhnəsi redaksiyanın iki yerindən istifadə etmir.
  if (eser && !secilmis && require("../video-kino.cjs").dilHokmu(danisiq).dil === "az") {
    sec.kino = true; sec.film = eser; sec.dil = "az";
  }
  if (!secilmis && !sec.kino && hokm.menbeHal==="zidd")
    return { ok:false, sebeb:"mənbə başlığı başqa hadisəyə aiddir" };
  const menbeEsas = !secilmis && !sec.kino && Y.menbeEsasdir(forma,hokm.menbeHal);
  const vaxtlar = xarici && !hazirTercume && !secilmis && hisseler.length<=12 ? A.metn({hisseler}) : "";
  const birge = !!vaxtlar && vaxtlar.length<=1500;
  const hesab = Y.menbeHesabi(sec);
  const melumat = { basliq:hokm.basliq, menbe, ...forma, menbeEsas, nitq, tercume:birge, vaxtlar:birge ? vaxtlar : "", ...(hesab ? {hesab} : {}) };
  // Təsdiqli faylın hazır başlığı və yoxlanmış arxiv adı dəyişmir.
  // Xarici nitq varsa tərcüməni yenə al.
  let basliqKadrlari = yollar;
  if (!secilmis && !sec.kino) try {
    opts.merhele?.("basliq");
    // Başlıq hazır mənbə mətnindən gəlirsə əlavə kadr çıxarma.
    // Mətn çatmırsa ilk saniyələri və aralıq anları ayrıca yoxla.
    if (!menbeEsas && !secilmis && !sec.kino && (menbe.length < 80 || forma.sual || !Y.menaliBasliq(hokm.basliq)) &&
        (!canli || sec.sahib || !Q.azSayilir(sec) || Q.montajQal(gec()) > 20000)) {
      const ara = (opts.kadrlar || MD.kadrlar)(is,path.join(dir,"basliq-kadr"),undefined,"basliq");
      if (ara.length >= 3) basliqKadrlari = ara;
    }
    const j = await sorgu(Y.YOXLA + JSON.stringify(melumat), basliqKadrlari, { env, fetch: f, log, gemini: opts.gemini });
    if (j == null) return {ok:false,sebeb:"başlıq xidməti cavab vermədi"};
    yox = Y.basliqOxu(j);
    if (!yox) return {ok:false,sebeb:"Kadr cavabı natamamdır"};
  } catch (e) {
    return {ok:false,sebeb:Y.kadrXetasi(e),qati:e?.code === "KADR_REDD"};
  }
  // Mənbə başlığı olan yerdə kadrın ehtimalı və filmin təxmin edilən adı onu əvəz etməsin.
  const ilkin = menbeEsas && hokm.menbeHal ? "" : hokm.basliq;
  let title = ozBasliq || (sec.kino ? sec.film : secilmis || (!menbeEsas && Y.menaliBasliq(eser) && eser) || Y.basliqSec(ilkin,yox,menbe,nitq));
  let cues = hazirTercume ? setirler : birge ? yox?.altyazi || [] : [];
  const uyusmur = () => !sec.sahib && !sec.kino && sec._az && Q.azHadise({title}) === false;
  const basliqLazim = !sec.kino && !secilmis && (!Y.menaliBasliq(title) || uyusmur());
  if (canli && basliqLazim && (sec.sahib || !Q.azSayilir(sec) || Q.montajQal(gec())>20000)) {
    const sor = { ...melumat, basliq:"", tercume:false, vaxtlar:"", duzelt:true };
    try {
      const j = await sorgu(Y.YOXLA + JSON.stringify(sor), basliqKadrlari, { env, fetch:f, log, gemini:opts.gemini });
      const netice = Y.basliqOxu(j);
      if (netice && basliqLazim) title = Y.basliqSec("",netice,menbe,nitq);
    } catch (e) {
      return {ok:false,sebeb:Y.kadrXetasi(e),qati:e?.code === "KADR_REDD"};
    }
  }
  if (sec.tur === "tgfile") sec.text = "";
  if (ozBasliq && !require("../video-xeber.cjs").sabitBasliq(title))
    return {ok:false,kod:"oz_basliq",sebeb:"Başlıq bütöv yerləşmir. Daha qısa başlıqla videonu yenidən göndərin."};
  if (ozBasliq && !Q.menaliBasliq(title, { sahib: true }))
    return {ok:false,kod:"oz_basliq",sebeb:"Göndərdiyiniz başlıq dil və məzmun yoxlamasından keçmədi. Başlığı dəqiqləşdirib video ilə birlikdə yenidən göndərin."};
  if (!title || (!sec.kino && !ozBasliq && !Y.menaliBasliq(title))) return { ok: false, sebeb: "başlıq azərbaycanca deyil və ya əsas fakt təsdiqlənmədi" };
  if (idman || idmanVideo({title})) cues = [];
  else if (xarici && !hazirTercume) {
    try {
      cues=await A.tamamla(hisseler,cues,async (rows,ctx)=>{
        const sor={basliq:title,duzelt:true,tercume:true,hisseler:rows,qismen:true,...ctx};
        const ses=ctx.qaralama && sorgu===Y.sorgu && !opts.gemini ? A.sesHissesi(is,rows) : null;
        const j=await sorgu(Y.YOXLA+JSON.stringify(sor),[],{env,fetch:f,log,gemini:opts.gemini,ses});
        return Y.basliqOxu(j)?.altyazi;
      },sorgu===Y.sorgu);
    } catch(e) {
      return {ok:false,sebeb:Y.kadrXetasi(e),qati:e?.code==="KADR_REDD"};
    }
    if (!cues.length) return { ok: false, sebeb: "xarici danışıq üçün altyazı alınmadı" };
    setir(log,"tercume",cues.length+"/"+hisseler.length+" hissə, son nitq "+cues.at(-1).s.toFixed(2)+" s",env);
  }
  if (uyusmur() || (sec.yerliXeber && require("./yerli-xeber.cjs").mekan({title})===false))
    return {ok:false,sebeb:"başlıqdakı ölkə yerli xəbərlə uyğun gəlmir"};
  const tercume = saat() - tTr;
  setir(log, "basliq", `${sec.id} — ${secilmis ? "sahib" : title === hokm.basliq || sec.kino ? "uyğun" : "düzəliş"}: ${title}`, env);
  if (!sec.sahib && require("../video-tekrar.cjs").texnologiya({ ...sec,title })) return {ok:false,sebeb:"texnologiya seçimi bağlıdır"};
  if (!sec.sahib) sec.text ||= sec.title;
  if (!sec.sahib) sec._menbeBasliq ||= sec.title;
  if (ozBasliq) sec.text="";
  sec.title = title;
  sec.tesvir = !ozBasliq && title === hokm.basliq && !forma.sual && Y.neticeEsasli(hokm.tesvir,menbe) ? hokm.tesvir || "" : "";
  const tt = Q.tekrar(sec, state, now,{env:icra}) || MV.novbe(sec,state,now);
  if (tt) return { ok: false, sebeb: tt };
  if (!sec.sahib && T.gozleyen(state,saat(),sec)) return {ok:false,sebeb:"eyni video təsdiq növbəsindədir"};
  // Xarici danışığın tərcüməsi yalnız yazı ilə verilir, səs orijinaldır.
  delete sec.sesSebeb;
  if (cues.length && xarici) sec.tercumeNovu="yazi";
  else delete sec.tercumeNovu;
  const subs = cues.length ? MD.assYaz(cues, path.join(dir, "sub.ass")) : "";
  if (cues.length && !subs) return {ok:false,sebeb:"altyazı faylı boşdur"};
  const out = path.join(dir, "video.mp4");
  const tMo = saat();
  opts.merhele?.("ffmpeg");
  const render = opts.render || MD.render;
  // İlk baxış danışığın altyazısını başlıq saya bilər. Belə yazını yarımçıq
  // silmə: tez-tez dəyişən sətirlər nitqlə birlikdə olduğu kimi qalır.
  const olc = opts.olc || (opts.render ? () => null : require("../video-berpa.cjs").olc);
  const baxilan = [...(hokm.zolaqlar || []),...(hokm.ortuk || [])];
  let olcu = canli && !emr?.saheler && baxilan.length ? olc({file:is,zolaqlar:baxilan,trim,duration:info.duration}) : null;
  // Sahibin ehtiyat kəsimi üçün tam ölçü (zolaqlar və ortuk) saxlanır.
  const olcuTam = Array.isArray(olcu) && olcu.length===baxilan.length ? olcu : null, olcSahe = baxilan.map(b=>b);
  if (olcu) {
    const {say,...yeni} = Z.butov(hokm,olcu,sec.sahib ? Z.siyahiAyir(hokm.zolaqlar,olcu,hokm.siyahi).siyahi : []);
    if (say) setir(log,"yoxla",sec.id+" — mənbənin sabit sətri bütöv götürülür, sahə "+say,env);
    // Nişandan lövhəyə keçən sahənin ölçüsü siyahıda öz yerində deyil.
    olcu = olcu.slice(0,(hokm.zolaqlar || []).length);
    hokm = {...hokm,...yeni};
  }
  // Videonun öz siyahısı lövhə və altyazı kimi yoxlanmır. Sahibin videosunda
  // ilk montajdan bütöv qalır, heç bir videoda epizod onun üstündən kəsilmir.
  const cedvel = Z.siyahiAyir(hokm.zolaqlar,olcu,hokm.siyahi), siyahiQalir = canli && !!sec.sahib && cedvel.siyahi.length>0;
  const yazi = Z.altyaziAyir(cedvel.qalan,cedvel.olculer,hokm.danisiq,!info.audio ? false : danisiq ? Boolean(nitq.trim()) : undefined);
  if (yazi.saxlanan.length) setir(log,"yoxla",sec.id+" — danışıq altyazısı bütöv saxlanır, sahə "+yazi.saxlanan.length,env);
  if (siyahiQalir) setir(log,"yoxla",sec.id+" — siyahı videonun öz məzmunudur, bütöv qalır, sahə "+cedvel.siyahi.length,env);
  const montajOpts = { file:is, out, subs, kadrlar:yollar, teze:canli && Q.azSayilir(sec), sahib:canli && !!sec.sahib, ortuk:siyahiQalir ? hokm.ortuk.filter(b=>!cedvel.siyahi.some(m=>Z.ortulur(m,[b])>Z.LOQO_PAY)) : hokm.ortuk, ortukSon:emr?.saheler?.ortukSon, yazilar:hokm.sehne, zolaqlar:siyahiQalir ? yazi.zolaqlar : [...yazi.zolaqlar,...cedvel.siyahi], danisiq:siyahiQalir ? [...yazi.danisiq,...cedvel.siyahi] : yazi.danisiq, saxlanan:yazi.saxlanan,
    siyahi:cedvel.siyahi, fonsuz:canli && sec.sahib ? Z.fonsuzlar(cedvel.qalan,cedvel.olculer) : [], obyektler:hokm.obyektler, trim, duration:trim || info.duration, maxBytes:Q.avtomatik(sec) ? 45e6 : 19e6, font:MD.fontTap(), title };
  const kes = canli && opts.hazirla && sec.sahib && sec.hash;
  let mezmun = montajOpts.mezmun = siyahiQalir ? cedvel.siyahi : [], kenarYeniden = false;
  const fonlu = cedvel.qalan.filter((_,i)=>cedvel.olculer?.[i]?.fon!==false || cedvel.olculer[i].lovhe===true);
  for (let cehd=0; ; cehd++) {
    // Yazının arxası nə qədər çox kadrda çəkilsə, nəticə o qədər təmizdir.
    // Son yoxlama və yükləmə üçün vaxtı media.render qalan müddətdən ayırır.
    const qalan = asli ? Q.TEZE_MAX_SAN : Q.montajQal(gec())/1000;
    montajOpts.qalanMs = Math.max(0, qalan*1000);
    montajOpts.tekrarTemizlik = cehd>0;
    if (montajOpts.teze) MD.olcu?.("başlayır, video "+Math.round(montajOpts.duration)+" s, nişan "+montajOpts.ortuk.length+", başlıq "+montajOpts.zolaqlar.length+", qalan "+Math.round(qalan)+" s");
    if (sigmir(montajOpts,qalan)) return {ok:false,sebeb:"10 dəqiqə həddi"};
    montajOpts.silVaxt = silVaxti(montajOpts,qalan);
    const rend = kes ? sahibMontaji(montajOpts,sec,cues,render,dir) : render(montajOpts);
    // 24 dekabrda sahibin iki videosu ləkəli çıxdı: onlarda bu qoruma sönük
    // idi. Təmiz silinməyən görüntü heç kimdən getmir, təkrar da kömək etmir.
    if (!rend.ok && montajOpts.sahib && /təmiz silinmir$/.test(rend.sebeb || "")) {
      // Əvvəl fonsuz yazı saxlanır, yanındakı lövhə isə yenə silinir və ya kəsilir.
      const lovheler = montajOpts.zolaqlar.filter(b=>fonlu.includes(b));
      let ayri = Z.mezmunAyir(montajOpts.zolaqlar.filter(b=>!lovheler.includes(b)));
      ayri = ayri.mezmun.length ? {...ayri,qalan:[...ayri.qalan,...lovheler]} : Z.mezmunAyir(montajOpts.zolaqlar);
      if (ayri.mezmun.length) {
        mezmun = montajOpts.mezmun = [...mezmun,...ayri.mezmun];
        montajOpts.zolaqlar = ayri.qalan;
        montajOpts.danisiq = [...(montajOpts.danisiq || []),...ayri.mezmun];
        setir(log,"render",sec.id+" — böyük yazı videonun məzmunu kimi qalır, sahə "+ayri.mezmun.length,env);
        cehd--;
        continue;
      }
      // Ortadakı və mərkəzdəki yalançı sahələr (ölçüdə yazı tapılmayıb) ehtiyat
      // kəsimi poza və ya hərəkətli kadrda silinməyə bilər. Ölçüdə yazısı olan
      // sahələr ölçülmüş qutusu ilə birlikdə qalır, yazısız ortadakı sahələr
      // çıxarılır və kənar kəsimlə bir dəfə yenidən yığılır. Ölçü yoxdursa və ya
      // heç bir sahədə yazı tapılmayıbsa, yalnız kənardakı sahələr qalır.
      // Qalan iz son-kadr yoxlamasında tutulur.
      if (!kenarYeniden && !montajOpts.kesik) {
        const kenarda = b => b[1]<=Z.KENAR_PAY || b[1]+b[3]>=1-Z.KENAR_PAY;
        const olc = b => {
          if (!olcuTam) return undefined;
          let en=-1, pay=0;
          olcSahe.forEach((a,i)=>{ const p=Math.max(Z.ortulur(b,[a]),Z.ortulur(a,[b])); if (p>pay) { pay=p; en=i; } });
          return pay>.5 ? olcuTam[en] || null : undefined;
        };
        const hamisi = [...montajOpts.zolaqlar,...(montajOpts.ortuk || [])];
        const yazili = hamisi.some(b=>olc(b));
        const birles = (b,q) => {
          const k=q?.qutu;
          if (!Array.isArray(k) || k.length!==4 || !k.every(v=>Number.isFinite(v) && v>=0) || !(k[2]>0 && k[3]>0)) return b;
          const l=Math.min(b[0],k[0]), t=Math.min(b[1],k[1]);
          return [l,t,Math.min(1,Math.max(b[0]+b[2],k[0]+k[2]))-l,Math.min(1,Math.max(b[1]+b[3],k[1]+k[3]))-t];
        };
        const secim = b => {
          const o=olc(b);
          if (yazili && o!==undefined) return o ? birles(b,o) : null;
          return kenarda(b) ? b : null;
        };
        const zolaqlar = montajOpts.zolaqlar.map(secim).filter(Boolean);
        const ortuk = (montajOpts.ortuk || []).map(secim).filter(Boolean);
        const deyisdi = JSON.stringify([zolaqlar,ortuk])!==JSON.stringify([montajOpts.zolaqlar,montajOpts.ortuk || []]);
        if (deyisdi && (zolaqlar.length || ortuk.length)) {
          kenarYeniden = true;
          montajOpts.zolaqlar = zolaqlar;
          montajOpts.ortuk = ortuk;
          montajOpts.kesik = true;
          montajOpts.darKenar = true;
          setir(log,"render",sec.id+" — yazısız ortadakı sahələr çıxarılır, kənar kəsimlə yenidən yığılır, sahə "+(zolaqlar.length+ortuk.length),env);
          continue;
        }
      }
    }
    if (!rend.ok) return { ok: false, sebeb: rend.sebeb, ...(/təmiz silinmir$/.test(rend.sebeb || "") && {kod:"silinmir"}) };
    if (montajOpts.zolaqlar.length) setir(log,"render",sec.id+" — mənbə başlığı "+(rend.ic?.zolaq ? "kəsildi" : "silindi")+", sahə "+montajOpts.zolaqlar.length,env);
    if (rend.ic) setir(log,"render",sec.id+" — şablondan ayrılan çəkiliş "+rend.ic.w+"×"+rend.ic.h+", y="+rend.ic.y,env);
    if (!canli) break;
    opts.merhele?.("son-kadr");
    let qaliq;
    const sebeb = await (opts.sonYoxla || Son.yoxla)(out,{env,log,f,opts,mezmun:mezmun.length && rend.cevirme ? Z.kadrda(mezmun,rend.cevirme) : [],
      yenidenOlc:cehd===0 && (sec.sahib || (Q.azSayilir(sec) && Q.montajQal(gec())>60000)),
      blokOrtulu:Z.blokOrtulu(rend.silinen,rend.cevirme),redaksiya:{...Son.ozYazimiz(title,subs,rend.subAlt,montajOpts.duration,rend.anlar),...(montajOpts.saxlanan.length && {sesMetni:nitq.slice(0,1500)})},anlar:rend.anlar,
      qaliq:q=>{ qaliq=q; }, tercume:cues.map(c=>c.m).join(" "),
      menbe:emr && !subs && !trim && !montajOpts.ortuk.length && !montajOpts.zolaqlar.length && !montajOpts.danisiq.length ? {sec,file:is} : null});
    if (!sebeb) { Son.qeyd(sec,out); break; }
    if (!qaliq) return {ok:false,sebeb,qati:sebeb === "Kadr rəddi"};
    // Təsdiqə və paylaşım növbəsinə yalnız son təmiz fayl gedir.
    // Xidmət cavabsız olanda keş qalır, aşkar iz olduqda isə yenilənir.
    if (kes) fs.rmSync(path.join(dir,"montaj-izi.json"),{force:true});
    if (cehd >= 2 || !Son.duzelt(montajOpts,rend.cevirme,qaliq,cehd)) {
      // Göstərilən yalnız bizim blok idi və arxası örtülə bilmədi: yad iz yoxdur.
      if (qaliq.length && qaliq.every(e=>e?.oz===true)) { Son.qeyd(sec,out); break; }
      return {ok:false,sebeb};
    }
    delete montajOpts.ortukSon;
    setir(log,"render",sec.id+" — mənbə nişanı orijinalda təkrar təmizlənir ("+(cehd+1)+")",env);
    opts.merhele?.("ffmpeg");
  }
  const montaj = saat() - tMo;
  const son = (opts.probe || MD.probe)(out);
  if (info.audio && son && son.audio === false) return { ok: false, sebeb: "montaj səsi itirdi" };
  sec.duration = son?.duration || trim || info.duration;
  setir(log, "render", `${sec.id} — ${Math.round(sec.duration)} s${trim ? `, kəsildi ${trim} s` : ""}${sec.duration > Q.REELS_MAX_S ? ", səhifə videosu" : ""}${subs ? ", altyazı" : ""}`, env);
  const hazir = { sec, out, ilk, tEnd, endirme, tercume, montaj };
  if (opts.hazirla) return { ok:true, hazir:{...hazir, iz:require("./qaralama.cjs").iz(out)} };
  return catdir(hazir,{env,log,now,f,state,dir,opts,canli,hesabat,rss});
}
async function catdir({sec,out,ilk,tEnd,endirme,tercume,montaj},{env,log,now,f,state,dir,opts,canli,hesabat,rss}) {
  if (!MV.uygun(sec,state,now,Q.avtomatik(sec))) return {ok:false,sebeb:"mövzu seçimi bağlıdır"};
  const title = sec.title, saat = saatOf(opts, now), gec = () => Math.max(0, saat() - ilk);
  // Montajda dəqiqləşən başlığı və bu arada gələn xəbərləri də tutuşdur.
  // Vaxt yalnız əvvələ çəkilə bilər. Şəxsi əmr və hava ayrıca işləyir.
  if (rss?.length && Q.azSayilir(sec) && !Q.havadir(sec)) {
    const derc = Q.ilkDerc(sec,now,ilk,rss), evvel = derc.vaxt;
    if (evvel < ilk) {
      // Başlıq uyğunluğu bu medianın öz vaxtını dəyişmir.
      setir(log,"sec",sec.id+" — başlıq uyğunluğu ilk dərci dəyişmir",env);
    }
  }
  if (canli) {
    if (sec._berpa && !Q.berpa(sec,env,false,now)) return {ok:false,sebeb:"təkrar əmri təsdiqlənmədi"};
    if (env.GITHUB_ACTIONS === "true" && !Son.temiz(sec,out)) return {ok:false,sebeb:"yoxlamadan sonra montaj dəyişib"};
    if (sec.sahib && !sec._berpa) N.sahibUstun(state,sec,env,dir);
    const gozleyen = T.gozleyen(state,saat(),sec);
    if (gozleyen) {
      (state.baxildi ||= {})[sec.id] = sec.sahib ? Math.min(gozleyen.until,saat()+900000) : gozleyen.until;
      return {ok:false,sebeb:"eyni video artıq növbədədir"};
    }
  }
  if (canli && sec._yeniBasliq) {
    // Sahib yalnız başlığı dəyişib. Dərc üçün onun yeni təsdiqi lazımdır.
    const x = YB.onbaxis(sec), mesaj = await (opts.tesdiq || T.gonder)(env,out,x,f);
    if (!mesaj) { (state.baxildi ||= {})[sec.id] = saat()+60000; return {ok:false,sebeb:"yeni başlıqlı önbaxış sahibə getmədi"}; }
    N.paket(state,env,dir,out,x,mesaj,saat());
    YB.bitdi(state,sec._yeniBasliq);
    setir(log,"tesdiq",sec.id+" — yeni başlıq, mesaj "+mesaj,env);
    hesabat.post = ["gozle"];
    return {ok:true};
  }
  if (!Q.avtomatik(sec)) {
    if (!canli) {
      hesabat.quru = true; hesabat.post = ["quru"];
      setir(log, "quru", `${sec.id} — təsdiq lazımdır, quru rejimdə sahibə getmir. Başlıq: ${title}`, env);
      return { ok: true };
    }
    if (!T.yerVar(state,saat(),sec) || !R.teklifYeri(state,saat(),env)) return { ok: false, sebeb: "təsdiq gözlənilir" };
    const mesaj = await (opts.tesdiq || T.gonder)(env, out, sec, f);
    if (mesaj) {
      N.paket(state, env, dir, out, sec, mesaj, saat());
      MV.teklifler(state,sec,saat());
    }
    else (state.baxildi ||= {})[sec.id] = saat() + 60000;
    setir(log, "tesdiq", `${sec.id} — ${title} — ${mesaj ? `mesaj ${mesaj}` : "sahibə getmədi"}`, env);
    hesabat.post = ["gozle"];
    return { ok: true };
  }
  hesabat.gecikmeMs = gec();
  hesabat.teze = Q.xeberdir(sec) && Q.tezePenceresinde(hesabat.gecikmeMs);
  const askar = Math.max(0, tEnd - ilk);
  const tgVaxt = sec.nov==="tg" && !sec.sahib && sec._tgOxundu>=ilk && sec._tgOxundu<=tEnd ?
    ` (ilk oxunuş ${Math.round((sec._tgOxundu-ilk)/1000)} s, növbə ${Math.round((tEnd-sec._tgOxundu)/1000)} s)` : "";
  const merhele = () => `aşkar ${Math.round(askar / 1000)} s${tgVaxt}, endirmə ${Math.round(endirme / 1000)} s, tərcümə ${Math.round(tercume / 1000)} s, montaj ${Math.round(montaj / 1000)} s`;
  const artiqCatib = (state.posted || []).some(p => p.id === String(sec.id) &&
    p.nets?.some(n=>["facebook","instagram","youtube"].includes(n)));
  if (artiqCatib) sec.davam = true;
  if (canli && Q.azSayilir(sec) && !artiqCatib && (!Q.tezePenceresinde(hesabat.gecikmeMs) || !Number.isFinite(Date.parse(sec.publishedAt)))) return { ok: false, sebeb: `gecikmə ${Math.round(hesabat.gecikmeMs / 1000)} s, 10 dəqiqə həddi` };
  if (!canli) {
    hesabat.quru = true; hesabat.post = ["quru"];
    setir(log, "merhele", `${sec.id} — ${merhele()}, cəmi ${Math.round(hesabat.gecikmeMs / 1000)} s`, env);
    setir(log, "quru", `${sec.id} — paylaşılmadı, sahibə mesaj yoxdur. Başlıq: ${title}. Gecikmə ${Math.round(hesabat.gecikmeMs / 1000)} s`, env);
    return { ok: true };
  }
  if (sec.sahib) {
    const evvel = await M.evvelPaylasilib(sec, { env, fetch: f, root: opts.root }).catch(() => null);
    if (evvel) {
      // Başlıq uyğunluğu yeni göndəriş və ya hesab qəbzi deyil.
      (state.baxildi ||= {})[sec.id] = now + 24*3600e3;
      await (opts.bildir || bildir)(env, "Bu başlıqda video artıq var. Təkrarlamadım. " + evvel.link, f).catch(() => false);
      return { ok:false,sebeb:"əvvəlki paylaşımın başlığı tam eynidir" };
    }
  }
  const rezBas = saat();
  let rezervVaxt = rezBas;
  if (Q.azSayilir(sec) && !sec.davam) {
    sec.xeberSon = ilk + Q.TEZE_MAX_SAN * 1000;
    if (rezervVaxt >= sec.xeberSon) return {ok:false,sebeb:"10 dəqiqə həddi"};
  } else if (sec.davam) sec.xeberSon = undefined;
  // Başlıq yoxlaması və ya əvvəlki qəbz uzanarsa, növbəti dövrədəki
  // geri götürülmüş əmr və ümumi fasilə köhnə qərardan üstündür.
  const yoxla = () => {
    if (sec.xeberSon && saat() >= sec.xeberSon) return "10 dəqiqə həddi";
    const son = sonDovr.get(state);
    if (son?.fasilə) return "ümumi fasilə";
    const sebeb = Nezaret.sebeb(state,sec,saat());
    if (sebeb) return sebeb;
    if (son && !emrQalir(sec,son.emrler)) return "tapşırıq artıq növbədə yoxdur və ya dəyişib";
    return "";
  };
  const sebeb = yoxla();
  if (sebeb) return {ok:false,sebeb};
  const rez = await (opts.rezerv || H.rezerv)(state, sec, { env, fetch: f, now:rezervVaxt, run: env.GITHUB_RUN_ID || "yerli", yoxla, saat });
  if (rez.ok && rez.rezervVaxt) rezervVaxt=rez.rezervVaxt;
  if (!rez.ok) return { ok: false, sebeb: rez.sebeb };
  const tYu = saat(), sonSebeb = yoxla();
  if (sec.yerliXeber && sec.xeberSon) setir(log,"merhele",
    "yerli rezerv "+(tYu-rezBas)+" ms, qalıb "+Math.floor((sec.xeberSon-tYu)/1000)+" s",env);
  if (sonSebeb) {
    await H.bitir(state,sec,rezervVaxt,[],env,f);
    return {ok:false,sebeb:sonSebeb};
  }
  async function gonder(fayl) {
    // Demon artıq kök qovluğu ötürür. Ayrı montajçı isə alt qovluqda işləyir.
    // Arxivə yazı dərcdən əvvəl başlayır, onun şəbəkə cavabı 10 dəqiqəni yemir.
    if (!sec.sahib && !sec.proqnoz && Q.azSayilir(sec)) {
      const Cpr = require("./capraz.cjs");
      const kok = path.dirname(out) === dir && env.VIDEO_V2_MONTAJ === "1"
        ? (opts.filmDir || path.dirname(dir)) : (opts.filmDir || dir);
      try { Cpr.saxla(kok,sec.id,fayl); }
      catch { setir(log,"post",sec.id+" — yerli arxiv yazılmadı",env); }
      const yaz = Cpr.saxlaUzaq(sec.id,fayl,{env,f,log:s=>setir(log,"post",s,env)})
        .catch(()=>null).then(r=>setir(log,"post",sec.id+" — dərcdən əvvəl R2 "+(r?.ok ? "yazıldı" : "yazılmadı"),env));
      C.izle(yaz);
    }
    let nets = [];
    const hedd = sec.sahib ? Q.PROSES_SAHIB_MS : Q.PROSES_XEBER_MS;
    let saatci;
    try {
      nets = await Promise.race([
        (opts.paylas || P.paylas)(fayl, sec, { env, fetch: f, log, state, yalniz:rez.yalniz, qebz:H.qebz(state,sec,env,f) }),
        new Promise((_, rej) => { saatci = setTimeout(() => rej(Error("göndəriş vaxtı bitdi")), hedd); }),
      ]) || [];
    } catch (e) {
      // Rezerv açıq qalmasın. Başlamış sorğunun cavabı bilinmirsə, eyni video təkrar getmir.
      await H.bitir(state, sec, rezervVaxt, [], env, f, rez.yalniz || []);
      return { ok: false, sebeb: `paylaşım: ${String(e.message || e).slice(0, 160)}`, geriye: true };
    } finally { clearTimeout(saatci); }
    await H.bitir(state, sec, rezervVaxt, nets.map(n => n.net), env, f, nets.qeyriMueyyen, nets.tekrar);
    if (!sec.sahib && nets.length && !nets.some(n=>n.net==="tiktok")) {
      try {
        if (N.avtoPaket(state,env,dir,fayl,sec,saat()))
          setir(log,"post","tiktok — hazır montaj qaralama növbəsindədir",env);
      } catch { setir(log,"post","tiktok — hazır montaj saxlanmadı",env); }
    }
    if (sec.kino && !sec.sahib && env.VIDEO_V2_MONTAJ==="1") {
      try { require("./kino-novbe.cjs").saxla(state,sec,fayl,{env,dir,log}); }
      catch { setir(log,"montaj","səhnənin ikinci hesab üçün nüsxəsi saxlanmadı",env); }
    }
    if (sec.sahib) {
      const r = N.sahibPaket(state,env,dir,fayl,sec,saat(),nets,rez.yalniz);
      await sahibNetice(sec,r,nets,{state,env,f,opts,log});
    }
    if (!nets.length) return { ok: false, sebeb: "heç bir şəbəkəyə getmədi", geriye: true };
    hesabat.post = nets.map(n => n.net);
    hesabat.links = nets.map(n => ({ net: n.net, id: String(n.id || ""), link: String(n.link || "") }));
    const yukleme = saat() - tYu;
    hesabat.gecikmeMs = gec();
    hesabat.teze = Q.xeberdir(sec) && Q.tezePenceresinde(hesabat.gecikmeMs);
    setir(log, "post", `${sec.id} — ${title} — ${hesabat.post.join(", ")}`, env);
    setir(log, "merhele", `${sec.id} — ${merhele()}, yükləmə ${Math.round(yukleme / 1000)} s, cəmi ${Math.round(hesabat.gecikmeMs / 1000)} s`, env);
    setir(log, "gecikme", `${sec.id} — ${title} — ${merhele()}, yükləmə ${Math.round(yukleme / 1000)} s, cəmi ${Math.round(hesabat.gecikmeMs / 1000)} s, ${hesabat.teze ? "təzə" : "təzə deyil"}${hesabat.links.map(l => ` ${l.net}=${l.link || l.id}`).join("")}`, env);
    return { ok: true };
  }
  if (env.VIDEO_V2_MONTAJ !== "1") return gonder(out);
  try {
    C.basla(out, async file => {
      const r = await gonder(file);
      if (!r.ok) setir(log,"post",sec.id + " — " + r.sebeb,env);
    },log);
  } catch {
    await H.bitir(state,sec,rezervVaxt,[],env,f);
    return {ok:false,sebeb:"göndəriş nüsxəsi hazırlanmadı"};
  }
  return {ok:true};
}
async function caprazGonder({state,dir,env,log,now,f=globalThis.fetch,opts={},blok}) {
  const Cpr = require("./capraz.cjs");
  const VTK = opts.tekrar || require("../video-tekrar.cjs"), VE = opts.eman || require("../video-eman.cjs");
  const saat = saatOf(opts,now), siyaset = opts.siyaset || siyasetVarsayilan();
  const berpaOpts = { env,f,log:s=>setir(log,"post",s,env) };
  const kec = [];
  Cpr.isaretle(state);
  // Əvvəl artıq hazır və yeri açıq fayllar. Bağlı hesab üçün fayl
  // endirmə, ilk bağlı hesabdan sonra da qalan növbəyə bax.
  const aciq = p => {
    const vaxt = saat(), qalan = Cpr.aciqHesablar(p,vaxt,state,env);
    if (!qalan.length) return [];
    const pay = R.plan(state,vaxt,env,{id:p.id,yerliXeber:p.yerliXeber});
    return qalan.filter(n=>pay.az.includes(n));
  };
  const namized = (state.posted || []).filter(p=>p.nets?.length && aciq(p).length);
  const yerli = p => !!p.caprazIz && fs.existsSync(Cpr.yol(dir,p.id));
  namized.sort((a,b)=>Number(yerli(b))-Number(yerli(a)));
  for (const p of namized) {
    if (kec.includes(p.id) || !aciq(p).length) continue;
    if (sonDovr.get(state)?.fasilə) return;
    const is = {p,file:Cpr.yol(dir,p.id)};
    kec.push(is.p.id);
    const faylVar = await Cpr.berpa(dir,p,berpaOpts).catch(()=>false);
    if (!faylVar) {
      if (Cpr.birDefe(p.id)) setir(log,"post",p.id+" — qalan hesab üçün hazır fayl tapılmadı",env);
      // Yalnız təsdiqli ilkin fayldan bərpa et. Başqa məzmunlu eyni
      // keçidə və ya dəyişmiş montaja birinci dərcin icazəsi aid deyil.
      if (!/^[a-f0-9]{64}$/.test(p.hash) || !aciq(p).length || sonDovr.get(state)?.fasilə) continue;
      const src = await Cpr.menbe(p,f).catch(()=>null);
      if (!src?.url || !aciq(p).length || sonDovr.get(state)?.fasilə) continue;
      setir(log,"post",p.id+" — mənbədən eyni montaj yenidən hazırlanır",env);
      const sec = {id:p.id,title:p.title,text:p.title,url:src.url,link:src.link,nov:src.nov,m:"xeber",_az:true,
        _capraz:true,_caprazNet:aciq(p),davam:true,hash:p.hash,publishedAt:new Date(p.t*1000).toISOString()};
      const yer = fs.mkdtempSync(path.join(dir,"capraz-is-"));
      try {
        const hazir = await require("./montaj.cjs").caprazMontaj(sec,{env,dir:yer,state});
        if (!hazir || hazir.sec.hash!==p.hash || !Q.azSayilir(hazir.sec) || !Son.temiz(hazir.sec,hazir.out) ||
            (p.caprazIz && p.caprazIz!==hazir.sec.temizIz) || !Cpr.saxla(dir,p.id,hazir.out)) continue;
        p.caprazIz = hazir.sec.temizIz;
      } finally { fs.rmSync(yer,{recursive:true,force:true}); }
    }
    // YouTube ilk qəbzi veribsə, açıq Meta hesablarını eyni faylla
    // paralel başlat. Son rezerv hər hesabın jurnalını yenidən yoxlayır.
    const hedef = aciq(p);
    if (!hedef.length) continue;
    const iz = MD.hash(is.file);
    if (!iz || p.caprazIz!==iz) { setir(log,"post",p.id+" — qalan hesab faylı dəyişib",env); continue; }
    const x = {id:p.id,title:p.title,hash:p.hash,nov:p.nov,m:"xeber",pay:"az",_az:true,davam:true,
      ...(p.yerliXeber && {_yerli:true,yerliXeber:true,xeberSon:p.xeberSon}),
      _capraz:true,_caprazNet:hedef,_catib:[...(p.nets || [])],ortukYoxlanib:true,blokYoxlanib:true,
      yoxlamaVersiyasi:Son.VERSIYA,temizIz:iz,publishedAt:new Date(p.t*1000).toISOString()};
    const yoxla = () => {
      const son = sonDovr.get(state);
      return son?.fasilə || Nezaret.sebeb(state,x,saat(),son?.blok || blok) ||
        VTK.silinibTekrar(x,VTK.silinibOxu(env),saat()) || VE.blokSebebi(x,{env,state,fayl:is.file}) || siyaset(x);
    };
    if (yoxla()) continue;
    let vaxt = saat();
    const rez = await H.rezerv(state,x,{env,fetch:f,now:vaxt,run:env.GITHUB_RUN_ID || "yerli",yoxla,saat});
    if (rez.ok && rez.rezervVaxt) vaxt=rez.rezervVaxt;
    if (!rez.ok) { setir(log,"post",p.id+" — qalan "+hedef.join(", ")+" getmədi: "+rez.sebeb,env); continue; }
    let nets = [], saatci;
    try {
      if (!yoxla() && Son.temiz(x,is.file))
        nets = await Promise.race([
          (opts.paylas || P.paylas)(is.file,x,{env,fetch:f,log,state,yalniz:rez.yalniz,qebz:H.qebz(state,x,env,f)}),
          new Promise((_,rej)=>{saatci=setTimeout(()=>rej(Error("göndəriş vaxtı bitdi")),Q.PROSES_XEBER_MS);})
        ]) || [];
    } catch {
      nets.qeyriMueyyen = rez.yalniz;
    } finally { clearTimeout(saatci); }
    await H.bitir(state,x,vaxt,nets.map(n=>n.net),env,f,nets.qeyriMueyyen,nets.tekrar);
    setir(log,"post",p.id+" — qalan hesab "+(nets.map(n=>n.net).join(", ") || "getmədi"),env);
    if (nets.some(n=>hedef.includes(n.net))) {
      if (!Cpr.qalan(p,saat(),state).length) await Cpr.silUzaq(p.id,{env,f}).catch(()=>false);
      return;
    }
  }
}
module.exports = { sigmir, silVaxti, boru, emal, siyasetVarsayilan, yerliKanal, caprazGonder };
