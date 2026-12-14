"use strict";
// Bir boru: gətir → təkrar/təzəlik → təhlükəsizlik → montaj → başlıq → (kölgə | paylaş) → vəziyyət.
const fs = require("fs"), path = require("path");
const Q = require("./qayda.cjs");
const H = require("./hal.cjs");
const M = require("./menbe.cjs");
const MD = require("./media.cjs");
const Y = require("./yoxla.cjs");
const A = require("./altyazi.cjs");
const P = require("./paylas.cjs");
const N = require("./novbe.cjs");
const { setir } = require("./log.cjs");

function yerliKanal(x) { return x?.nov === "tg" || (x?.nov === "ig" && x?.m !== "hesab"); }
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
      xarici: row => yerliKanal(row) ? false : app.xariciPozur({ title: row.title, summary: row.text, source: row.source, sourceUrl: row.sayt || row.sourceUrl || row.link, sahibBot: row.sahib ? 1 : 0 }),
    });
  };
}
function bosHesabat(canli) { return { canli, namized: 0, say: {}, secildi: "", post: [], links: [], quru: false, geriye: false, skip: [], red: [], ms: 0, secimMs: 0, hovuz: {}, gecikmeMs: 0, teze: false }; }
function bildir(env, text, f) { return require("../sahib-bot.cjs").bildir(env, text, f); }
const CEHD = 4;
let novbeBaglandi = false;

async function boru(opts = {}) {
  const env = opts.env || process.env, log = opts.log || console.log, now = opts.now || Date.now(), f = opts.fetch || globalThis.fetch;
  const state = opts.state || H.bos(), dir = opts.dir || path.join(process.cwd(), "video-v2-out"), run = env.GITHUB_RUN_ID || "yerli";
  const t0 = Date.now(), canli = env.VIDEO_V2_CANLI === "1", hesabat = bosHesabat(canli);
  fs.mkdirSync(dir, { recursive: true });
  H.temize(state, now);
  const acilan = H.azadSiyasi(state);
  if (acilan.length) setir(log, "az", `yapışıq siyasi açıldı (${acilan.length}): ${acilan.join(" | ")}`, env);
  const budceMs = Math.min(Q.SECIM_MS, Number(opts.budceMs) > 0 ? Number(opts.budceMs) : Q.SECIM_MS);
  const basSec = Date.now();
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), budceMs);
  let paket = { namized: [], rss: [], say: {} };
  try { paket = await (opts.topla || (o => M.topla(o)))({ root: opts.root, env, fetch: f, now, log, signal: ac.signal, budceMs, bas: basSec }) || paket; }
  catch (e) { if (!ac.signal.aborted) setir(log, "fetch", `alınmadı (${e.message})`, env); }
  clearTimeout(timer);
  const kohneSahib = await M.sahibKohne(env, f).catch(() => []);
  state.sahibBitdi = [...new Set([...(state.sahibBitdi || []), ...kohneSahib].map(String))];
  if (kohneSahib.length && !novbeBaglandi) {
    novbeBaglandi = true;
    M.novbeBitir(env, f, kohneSahib).catch(() => { novbeBaglandi = false; });
  }
  const rss = paket.rss || [], list = paket.namized || [];
  hesabat.namized = list.length; hesabat.say = paket.say || {};
  setir(log, "fetch", `${list.length} namizəd (sahib ${paket.say?.sahib || 0}, x ${paket.say?.x || 0}, tg ${paket.say?.tg || 0}, ig ${paket.say?.ig || 0}, rss ${paket.say?.rss || 0})`, env);
  const VE = opts.eman || require("../video-eman.cjs");
  const VTK = opts.tekrar || require("../video-tekrar.cjs");
  const silinib = VTK.silinibOxu(env);
  const siyaset = opts.siyaset || siyasetVarsayilan();
  const hovuz = { gelen: list.length, blok: 0, kohne: 0, tekrar: 0, sahib: 0, tecili: 0, az: 0, hava: 0, dunya: 0, genis: 0, qalan: 0 };
  const kecen = [];
  const azJurnal = [];
  const azDeq = x => { const t = Date.parse(x.publishedAt || ""); return Number.isFinite(t) ? Math.round((now - t) / 60000) : null; };
  const azYaz = (x, sebeb) => { if (Q.azHadise(x) === true) azJurnal.push(`${x.id} ${azDeq(x) == null ? "?" : azDeq(x) + "dəq"} ${sebeb}`.slice(0, 160)); };
  for (const [id, until] of Object.entries(state.baxildi || {})) if (until <= now) delete state.baxildi[id];
  for (const x of list) {
    if (canli && (state.baxildi?.[x.id] > now || state.gozle?.some(g => g.id === String(x.id)))) continue;
    const ilk = H.gor(state, x.id, now);
    let s = "", nov = "";
    if (x.sahib && ((state.sahibBitdi || []).includes(String(x.id)) || (state.posted || []).some(p => p && String(p.id) === String(x.id)))) { s = "sahibin videosu artıq paylaşılıb"; nov = "tekrar"; }
    else if (state.emn[x.id] && !VE.istisnaVar(x, env)) { const e = state.emn[x.id]; s = `təhlükəsizlik rəddi yapışıqdır (${e.red || "qapı"}: ${e.sebeb || ""})`; nov = "blok"; }
    else if ((s = VTK.silinibTekrar(x, silinib, now))) nov = "blok";
    else if ((s = VE.blokSebebi(x, { env, state: { emn: state.emn } }))) nov = "blok";
    else if (!VE.istisnaVar(x, env) && (s = siyaset(x))) { nov = "blok"; if (!/oxunmadı/.test(s)) H.qeydEmn(state, x.id, s, "siyasi", now); }
    else if ((s = Q.havaKohne(x, now))) nov = "kohne";
    else if (!x.sahib && (s = Q.teze(x, now, ilk, rss))) {
      const deq = azDeq(x);
      if (Q.azPay(state).lazim && Q.azHadise(x) === true && deq != null && deq <= Q.AZ_KVOTA_DEQ) s = "";
      else nov = "kohne";
    }
    if (!s && (s = Q.tekrar({ ...x, title: x.title || x.text }, state, now))) nov = "tekrar";
    if (s) { hovuz[nov] = (hovuz[nov] || 0) + 1; hesabat.skip.push({ id: x.id, sebeb: s }); setir(log, "skip", `${x.id} — ${s}`, env); azYaz(x, s); continue; }
    x._ilk = ilk; x._tecili = Q.tecilidir(x, now, ilk); x._pille = Q.pilleOf(x); hovuz[x._pille] += 1; kecen.push(x); azYaz(x, "keçdi");
  }
  const hovuzSir = Q.secimHovuzu(kecen, now, rss, state);
  hesabat.ehtiyat = hovuzSir.ehtiyat;
  hesabat.tezeAz = hovuzSir.tezeAz || 0;
  hesabat.kvotaAz = hovuzSir.kvotaAz || 0;
  const sira = Q.siraQur(hovuzSir.list, state, now);
  hovuz.qalan = sira.length;
  hesabat.hovuz = hovuz;
  hesabat.secimMs = Date.now() - basSec;
  const pay = Q.azPay(state);
  setir(log, "mix", `az ${pay.az}/${Math.min(pay.n, Q.AZ_ONLUQ)} (hədd ${Q.AZ_SAY}/${Q.AZ_ONLUQ})`, env);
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
  setir(log, "secim", `${hesabat.secimMs} ms — gələn ${hovuz.gelen}, blok ${hovuz.blok}, köhnə ${hovuz.kohne}, təkrar ${hovuz.tekrar}, sahib ${hovuz.sahib}, təcili ${hovuz.tecili}, az ${hovuz.az}, dünya ${hovuz.dunya}, geniş ${hovuz.genis}, 4dəq-az ${hesabat.tezeAz}, kvota-az ${hesabat.kvotaAz}`, env);
  if (canli) {
    const VB = require("../video-blok.cjs");
    const blok = env.GITHUB_ACTIONS === "true" ? await VB.oxuTez(env, { f, log, now }) : VB.bos();
    const fasilə = !blok || VB.umumiBlok(blok, now);
    const ustun = sira.some(x => x.sahib || (Q.azSayilir(x) && Q.tezePenceresinde(now - Q.ilkVaxt(x, now, x._ilk, rss))));
    const hazir = await N.isle({ state, env, f, dir, now, log, opts, VE, VTK, silinib, siyaset, ustun, fasilə });
    if (hazir) return Object.assign(hesabat, hazir);
    if (fasilə || H.dolub(state, now)) {
      const vaxt = saatOf(opts, now)();
      for (const x of sira) {
        const yas = vaxt - Q.ilkVaxt(x, now, x._ilk, rss);
        if (!x.sahib && yas > Q.TEZE_MAX_SAN * 1000) setir(log, "skip", x.id + " — 4 dəqiqə həddi", env);
      }
      setir(log, "sec", fasilə || "son 60 dəqiqədə 5 video, növbə saxlanır", env);
      return hesabat;
    }
  }
  if (!sira.length) { setir(log, "sec", "uyğun namizəd qalmadı", env); hesabat.ms = Date.now() - t0; return hesabat; }
  let oldu = false;
  for (const sec of sira.slice(0, CEHD)) {
    const kilid = H.tut(state, sec, now, run);
    if (kilid) { setir(log, "skip", `${sec.id} — ${kilid}`, env); continue; }
    setir(log, "sec", `${sec.id} — ${sec._pille}${sec.sahib ? " sahib" : ""}${sec._tecili ? " təcili" : ""}`, env);
    hesabat.secildi = sec.id;
    const r = await emal(sec, { env, log, now, f, state, dir, run, VE, opts, canli, hesabat });
    if (r.geriye) hesabat.geriye = true;
    if (r.ok) { oldu = true; hesabat.geriye = false; break; }
    setir(log, "skip", `${sec.id} — ${r.sebeb}`, env);
    H.burax(state, sec.id);
  }
  if (canli && !state.gozle?.some(g => !g.yalnizTikTok)) {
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

function saatOf(opts, now) {
  if (typeof opts.saat === "function") return opts.saat;
  if (opts.now) return () => opts.now;
  return () => Date.now();
}
async function emal(sec, { env, log, now, f, state, dir, VE, opts, canli, hesabat }) {
  const saat = saatOf(opts, now);
  const ilk = Date.parse(sec.publishedAt || "") || Number(sec._ilk) || now;
  const gec = () => Math.max(0, saat() - ilk);
  // Kvota boşdursa 4 dəqiqəni qaçırmış Azərbaycan xəbəri yenə paylaşılır (son 6 saat). Təzə kadr öz 4 dəqiqəsində qalır.
  const kvotaDoldur = Q.azPay(state).lazim && Q.azSayilir(sec) && Q.xeberdir(sec) && !Q.tezePenceresinde(gec());
  const hedd = kvotaDoldur ? Q.AZ_KVOTA_DEQ * 60 * 1000 : (Q.avtomatik(sec) ? Q.TEZE_MAX_SAN * 1000 : Q.tesdiqSan(sec) * 1000);
  if (canli && !sec.sahib && gec() > hedd) return { ok: false, sebeb: `gecikmə ${Math.round(gec() / 1000)} s, ${kvotaDoldur ? "6 saat" : Q.avtomatik(sec) ? "4 dəqiqə" : "təsdiq"} həddi` };

  const tEnd = saat();
  const is = path.join(dir, "in.mp4");
  const en = await (opts.endir || MD.endir)(sec.url, is, f);
  const endirme = saat() - tEnd;
  if (!en.ok) return { ok: false, sebeb: en.sebeb };
  const info = (opts.probe || MD.probe)(is);
  if (!info?.duration) return { ok: false, sebeb: "video oxunmadı" };
  sec.duration = info.duration; sec.audio = info.audio; sec.hash = (opts.hash || MD.hash)(is);
  const hs = Q.tekrar(sec, state, now);
  if (hs) return { ok: false, sebeb: hs };
  const blokFayl = VE.blokSebebi(sec, { env, state: { emn: state.emn }, fayl: is });
  if (blokFayl) return { ok: false, sebeb: blokFayl };

  const tTr = saat();
  const yollar = (opts.kadrlar || MD.kadrlar)(is, path.join(dir, "kadr"));
  if (!yollar.length) return { ok: false, sebeb: "kadr çıxmadı" };
  const sorgu = opts.sorgu || Y.sorgu;
  const yoxlaBir = async () => {
    try { return Y.tehlukesizlikOxu(await sorgu(`${Y.PROMPT}${sec.text || sec.title || ""}`, yollar, { env, fetch: f, log, gemini: opts.gemini })); }
    catch (e) { return { ok: false, sebeb: e.message }; }
  };
  let hokm = await yoxlaBir();
  if (!hokm?.ok && /cavab oxunmadı|cavab vermədi|timeout|aborted|abort/i.test(`${hokm?.sebeb || ""}`)) {
    setir(log, "yoxla", `${sec.id} — xidmət cavab vermədi, bir də`, env);
    hokm = await yoxlaBir();
  }
  if (!hokm?.ok) return { ok: false, sebeb: `yoxlama xidməti cavab vermədi (${hokm?.sebeb || "?"})` };
  if (!sec.sahib && hokm.goruntu === "kart") return { ok: false, sebeb: "real görüntü deyil: kart, şəkil, slayd və ya stok" };
  if (!sec.sahib && (opts.hereket || MD.hereketYoxdur)(yollar)) return { ok: false, sebeb: "hərəkət yoxdur, şəkil və ya kart" };
  const istisna = VE.istisnaVar(sec, env);
  if (hokm.red && !istisna) {
    if (hokm.red !== "siyasi" || Q.siyasiHucum(hokm.sebeb)) H.qeydEmn(state, sec.id, hokm.sebeb || hokm.red, hokm.red, now);
    setir(log, "red", `${sec.id} — ${hokm.red}: ${hokm.sebeb}`, env);
    hesabat.red.push({ id: sec.id, red: hokm.red });
    if (sec.sahib) {
      const ok = await (opts.bildir || bildir)(env, Q.sahibMesaji(hokm.red), f).catch(() => false);
      setir(log, "sahib", ok ? "rədd səbəbi göndərildi" : "rədd səbəbi göndərilmədi", env);
    }
    return { ok: false, sebeb: hokm.sebeb || hokm.red };
  }
  setir(log, "yoxla", `${sec.id} — ${hokm.red && istisna ? `istisna, ${hokm.red} tətbiq olunmur` : "keçdi"}`, env);
  if (hokm.kino) {
    sec.kino = true; sec.film = Q.kinoBasliq(hokm.film);
    if (!sec.film) return { ok: false, sebeb: "kino klipinin film adı yoxdur" };
  }
  let danisiq = null;
  if (canli && !sec.sahib && !kvotaDoldur && gec() > Q.TEZE_MAX_SAN * 1000 - 45000) return { ok: false, sebeb: `gecikmə ${Math.round(gec() / 1000)} s, tərcüməyə vaxt qalmayıb` };
  if (info.audio && env.VIDEO_YAZI !== "0") {
    try { danisiq = (opts.yaz || A.yaz)(is, { env, log }); }
    catch (e) { if (!sec.sahib) return { ok: false, sebeb: `danışıq yazılmadı (${String(e.message || e).slice(0, 80)})` }; }
    if (danisiq == null && !sec.sahib) return { ok: false, sebeb: "danışıq yazılmadı, xarici nitq ola bilər" };
  }
  const xarici = A.lazim(danisiq);
  setir(log, "ses", info.audio ? `orijinal səs, dil ${danisiq?.dil || "nitq yox"}` : "səs axını yoxdur", env);
  let yox = null;
  try {
    yox = Y.basliqOxu(await sorgu(`${Y.YOXLA}\nBaşlıq: ${hokm.basliq}\nTəsvir: ${hokm.tesvir}\nMənbə: ${sec.text || ""}\n${xarici ? `Xarici danışıq:\n${A.metn(danisiq)}` : "Danışıq yoxdur."}`, yollar, { env, fetch: f, log, gemini: opts.gemini }));
  } catch { yox = null; }
  const uygunAz = !sec.kino && yox?.uygun && Q.azBasliq(hokm.basliq);
  let title = sec.kino ? sec.film : (uygunAz ? hokm.basliq : [yox?.tesvir, hokm.tesvir].find(t => Q.azBasliq(t)) || "");
  const cues = yox?.altyazi || [];
  if (sec.sahib && (!title || !Q.azBasliq(title))) title = Q.azBasliq(sec.text) ? String(sec.text).slice(0, 180) : "Sahibin göndərdiyi video";
  if (!title || (!sec.kino && !Q.azBasliq(title))) return { ok: false, sebeb: "başlıq azərbaycanca deyil" };
  if (xarici && !cues.length && !sec.sahib) return { ok: false, sebeb: "xarici danışıq üçün altyazı alınmadı" };
  const tercume = saat() - tTr;
  setir(log, "basliq", `${sec.id} — ${uygunAz ? "uyğun" : "literal"}: ${title}`, env);
  sec.title = title; sec.tesvir = hokm.tesvir || "";
  if (!Q.avtomatik(sec) && Q.azHadise(sec) == null && typeof sorgu === "function") {
    try {
      const cav = await Promise.race([
        sorgu(`Bu hadisə Azərbaycanda baş verir, ya da birbaşa Azərbaycanı və ya azərbaycanlıları əhatə edir? Xarici hadisəni yerli sayt paylaşırsa cavab yox. Yalnız JSON {"az":true} və ya {"az":false}.\n${title}\n${sec.text || ""}`, yollar, { env, fetch: f, log, gemini: opts.gemini }),
        new Promise(r => setTimeout(() => r(null), 4000)),
      ]);
      const j = typeof cav === "string" ? JSON.parse(cav) : cav;
      if (j && j.az === true) sec._az = true;
      if (j && j.az === false) sec._az = false;
    } catch { /* açar söz qalır */ }
  }
  if (sec._az === true) sec.az = true;
  const tt = Q.tekrar(sec, state, now);
  if (tt) return { ok: false, sebeb: tt };
  let trim = 0;
  if (sec.kino && info.duration > Q.KINO_MAX_S) trim = Q.KINO_MAX_S;
  else if (sec.sahib && info.duration > 180) trim = 90;
  const subs = cues.length ? MD.assYaz(cues, path.join(dir, "sub.ass")) : "";
  const out = path.join(dir, "video.mp4");
  const tMo = saat();
  const rend = (opts.render || MD.render)({ file: is, out, subs, ortuk: hokm.ortuk, trim, font: MD.fontTap(), title });
  const montaj = saat() - tMo;
  if (!rend.ok) return { ok: false, sebeb: rend.sebeb };
  const son = (opts.probe || MD.probe)(out);
  if (info.audio && son && son.audio === false) return { ok: false, sebeb: "montaj səsi itirdi" };
  sec.duration = son?.duration || trim || info.duration;
  setir(log, "render", `${sec.id} — ${Math.round(sec.duration)} s${trim ? `, kəsildi ${trim} s` : ""}${sec.duration > Q.REELS_MAX_S ? ", səhifə videosu" : ""}${subs ? ", altyazı" : ""}`, env);
  if (!Q.avtomatik(sec)) {
    if (!canli) {
      hesabat.quru = true; hesabat.post = ["quru"];
      setir(log, "quru", `${sec.id} — təsdiq lazımdır, quru rejimdə sahibə getmir. Başlıq: ${title}`, env);
      return { ok: true };
    }
    const T = require("./tesdiq.cjs");
    if (state.gozle?.some(g => !g.yalnizTikTok)) return { ok: false, sebeb: "təsdiq gözlənilir" };
    const mesaj = await (opts.tesdiq || T.gonder)(env, out, sec, f);
    if (mesaj) N.paket(state, env, dir, out, sec, mesaj, saat());
    else (state.baxildi ||= {})[sec.id] = saat() + 60000;
    setir(log, "tesdiq", `${sec.id} — ${title} — ${mesaj ? `mesaj ${mesaj}` : "sahibə getmədi"}`, env);
    hesabat.post = ["gozle"];
    return { ok: true };
  }
  hesabat.gecikmeMs = gec();
  hesabat.teze = Q.xeberdir(sec) && Q.tezePenceresinde(hesabat.gecikmeMs);
  const askar = Math.max(0, tEnd - ilk);
  const merhele = () => `aşkar ${Math.round(askar / 1000)} s, endirmə ${Math.round(endirme / 1000)} s, tərcümə ${Math.round(tercume / 1000)} s, montaj ${Math.round(montaj / 1000)} s`;
  if (canli && !sec.sahib && !kvotaDoldur && hesabat.gecikmeMs > Q.TEZE_MAX_SAN * 1000) return { ok: false, sebeb: `gecikmə ${Math.round(hesabat.gecikmeMs / 1000)} s, 4 dəqiqə həddi` };
  const qal = (kvotaDoldur ? Q.AZ_KVOTA_DEQ * 60 * 1000 : Q.TEZE_MAX_SAN * 1000) - hesabat.gecikmeMs;
  if (canli && !sec.sahib && !kvotaDoldur && qal < 70000) return { ok: false, sebeb: `gecikmə ${Math.round(hesabat.gecikmeMs / 1000)} s, yükləməyə vaxt qalmayıb` };
  if (!canli) {
    hesabat.quru = true; hesabat.post = ["quru"];
    setir(log, "merhele", `${sec.id} — ${merhele()}, cəmi ${Math.round(hesabat.gecikmeMs / 1000)} s`, env);
    setir(log, "quru", `${sec.id} — paylaşılmadı, sahibə mesaj yoxdur. Başlıq: ${title}. Gecikmə ${Math.round(hesabat.gecikmeMs / 1000)} s`, env);
    return { ok: true };
  }
  const rez = await (opts.rezerv || H.rezerv)(state, sec, { env, fetch: f, now, run: env.GITHUB_RUN_ID || "yerli" });
  if (!rez.ok) return { ok: false, sebeb: rez.sebeb };
  const tYu = saat();
  const envUp = !sec.sahib && !kvotaDoldur && qal < 130000 ? { ...env, VIDEO_INSTAGRAM: "0" } : env;
  if (sec.sahib) {
    const evvel = await M.evvelPaylasilib(sec, { env, fetch: f, root: opts.root }).catch(() => null);
    if (evvel) {
      state.sahibBitdi = [...new Set([...(state.sahibBitdi || []), String(sec.id)])];
      M.novbeBitir(env, f, [sec.id]).catch(() => false);
      return { ok: false, sebeb: `artıq paylaşılıb${evvel.link ? ` ${evvel.link}` : ""}` };
    }
  }
  let nets = [];
  try { nets = await (opts.paylas || P.paylas)(out, sec, { env: envUp, fetch: f, log }) || []; }
  catch (e) { return { ok: false, sebeb: `paylaşım: ${String(e.message || e).slice(0, 160)}`, geriye: true }; }
  await H.bitir(state, sec, now, nets.map(n => n.net), env, f);
  if (sec.sahib && env.TIKTOK !== "0" && !nets.some(n => n.net === "tiktok") && fs.existsSync(out))
    N.paket(state, env, dir, out, sec, 0, saat(), true);
  if (!nets.length) return { ok: false, sebeb: "heç bir şəbəkəyə getmədi", geriye: true };
  hesabat.post = nets.map(n => n.net);
  hesabat.links = nets.map(n => ({ net: n.net, id: String(n.id || ""), link: String(n.link || "") }));
  const yukleme = saat() - tYu;
  hesabat.gecikmeMs = gec();
  hesabat.teze = Q.xeberdir(sec) && Q.tezePenceresinde(hesabat.gecikmeMs);
  setir(log, "post", `${sec.id} — ${title} — ${hesabat.post.join(", ")}`, env);
  setir(log, "merhele", `${sec.id} — ${merhele()}, yükləmə ${Math.round(yukleme / 1000)} s, cəmi ${Math.round(hesabat.gecikmeMs / 1000)} s`, env);
  setir(log, "gecikme", `${sec.id} — ${title} — ${merhele()}, yükləmə ${Math.round(yukleme / 1000)} s, cəmi ${Math.round(hesabat.gecikmeMs / 1000)} s, ${hesabat.teze ? "təzə" : "təzə deyil"}${hesabat.links.map(l => ` ${l.net}=${l.link || l.id}`).join("")}`, env);
  if (sec.sahib) {
    state.sahibBitdi = [...new Set([...(state.sahibBitdi || []), String(sec.id)])];
    M.novbeBitir(env, f, [sec.id]).catch(() => false);
    const metn = `Paylaşıldı: ${title}\n${hesabat.links.map(l => l.link).filter(Boolean).join("\n")}`;
    const ok = await (opts.bildir || bildir)(env, metn, f).catch(() => false);
    setir(log, "sahib", ok ? "paylaşım linki göndərildi" : "paylaşım linki göndərilmədi", env);
  }
  return { ok: true };
}
module.exports = { boru, siyasetVarsayilan, yerliKanal };
