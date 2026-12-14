"use strict";
// Bir boru: gətir → təkrar/təzəlik → təhlükəsizlik → montaj → başlıq → (kölgə | paylaş) → vəziyyət.
const fs = require("fs"), path = require("path");
const Q = require("./qayda.cjs");
const H = require("./hal.cjs");
const M = require("./menbe.cjs");
const MD = require("./media.cjs");
const Y = require("./yoxla.cjs");
const A = require("./altyazi.cjs");
const O = require("./onizle.cjs");
const P = require("./paylas.cjs");
const { setir } = require("./log.cjs");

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
      xarici: row => app.xariciPozur({ title: row.title, summary: row.text, source: row.source, sourceUrl: row.sayt || row.sourceUrl || row.link, sahibBot: row.sahib ? 1 : 0 }),
    });
  };
}
function bosHesabat(canli) { return { canli, namized: 0, say: {}, secildi: "", post: [], kolge: false, skip: [], red: [], ms: 0 }; }

async function boru(opts = {}) {
  const env = opts.env || process.env, log = opts.log || console.log, now = opts.now || Date.now(), f = opts.fetch || globalThis.fetch;
  const state = opts.state || H.bos(), dir = opts.dir || path.join(process.cwd(), "video-v2-out"), run = env.GITHUB_RUN_ID || "yerli";
  const t0 = Date.now(), canli = env.VIDEO_V2_CANLI === "1", hesabat = bosHesabat(canli);
  fs.mkdirSync(dir, { recursive: true });
  H.temize(state, now);
  let paket;
  try { paket = await (opts.topla || (o => M.topla(o)))({ root: opts.root, env, fetch: f, now, log }); }
  catch (e) { setir(log, "fetch", `alınmadı (${e.message})`, env); hesabat.ms = Date.now() - t0; return hesabat; }
  const rss = paket.rss || [], list = paket.namized || [];
  hesabat.namized = list.length; hesabat.say = paket.say || {};
  setir(log, "fetch", `${list.length} namizəd (sahib ${paket.say?.sahib || 0}, x ${paket.say?.x || 0}, tg ${paket.say?.tg || 0}, ig ${paket.say?.ig || 0}, rss ${paket.say?.rss || 0})`, env);
  const VE = opts.eman || require("../video-eman.cjs");
  const silinib = (opts.tekrar || require("../video-tekrar.cjs")).silinibOxu(env);
  const siyaset = opts.siyaset || siyasetVarsayilan();
  const kecen = [];
  for (const x of list) {
    const ilk = H.gor(state, x.id, now);
    let s = "";
    if (state.emn[x.id] && !VE.istisnaVar(x, env)) s = `təhlükəsizlik rəddi yapışıqdır (${state.emn[x.id].red || "qapı"})`;
    else if ((s = (opts.tekrar || require("../video-tekrar.cjs")).silinibTekrar(x, silinib, now))) { /* silinib */ }
    else if ((s = VE.blokSebebi(x, { env, state: { emn: state.emn } }))) { /* fayl bloku */ }
    else if (!VE.istisnaVar(x, env) && (s = siyaset(x))) { if (!/oxunmadı/.test(s)) H.qeydEmn(state, x.id, s, "siyasi", now); }
    else if ((s = Q.teze(x, now, ilk, rss))) { /* köhnə */ }
    else if ((s = Q.tekrar({ ...x, title: x.title || x.text }, state, now))) { /* təkrar */ }
    if (s) { hesabat.skip.push({ id: x.id, sebeb: s }); setir(log, "skip", `${x.id} — ${s}`, env); continue; }
    x._ilk = ilk; x._tecili = Q.tecilidir(x, now, ilk); kecen.push(x);
  }
  const sira = [
    ...kecen.filter(x => x.sahib).sort((a, b) => a._ilk - b._ilk),
    ...kecen.filter(x => !x.sahib && x._tecili).sort((a, b) => a._ilk - b._ilk),
    ...kecen.filter(x => !x.sahib && !x._tecili).sort((a, b) => a._ilk - b._ilk),
  ];
  let sec = null, gozle = "";
  for (const x of sira) {
    const h = Q.hecm(state, now, { tecili: x._tecili, sahib: Boolean(x.sahib) });
    if (h) { gozle = h; continue; }
    sec = x; break;
  }
  if (!sec) {
    setir(log, kecen.length ? "skip" : "sec", kecen.length ? `seçim — ${gozle}` : "paylaşılacaq namizəd yoxdur", env);
    hesabat.ms = Date.now() - t0; return hesabat;
  }
  const kilid = H.tut(state, sec, now, run);
  if (kilid) { setir(log, "skip", `${sec.id} — ${kilid}`, env); hesabat.ms = Date.now() - t0; return hesabat; }
  setir(log, "sec", `${sec.id} — ${sec.nov}${sec.sahib ? " sahib" : ""}${sec._tecili ? " təcili" : ""}`, env);
  hesabat.secildi = sec.id;
  const dayandir = sebeb => { setir(log, "skip", `${sec.id} — ${sebeb}`, env); H.burax(state, sec.id); hesabat.ms = Date.now() - t0; return hesabat; };

  const is = path.join(dir, "in.mp4");
  const en = await (opts.endir || MD.endir)(sec.url, is, f);
  if (!en.ok) return dayandir(en.sebeb);
  const info = (opts.probe || MD.probe)(is);
  if (!info?.duration) return dayandir("video oxunmadı");
  sec.duration = info.duration; sec.audio = info.audio; sec.hash = (opts.hash || MD.hash)(is);
  const hs = Q.tekrar(sec, state, now);
  if (hs) return dayandir(hs);
  const blokFayl = VE.blokSebebi(sec, { env, state: { emn: state.emn }, fayl: is });
  if (blokFayl) return dayandir(blokFayl);

  const yollar = (opts.kadrlar || MD.kadrlar)(is, path.join(dir, "kadr"));
  if (!yollar.length) return dayandir("kadr çıxmadı");
  const sorgu = opts.sorgu || Y.sorgu;
  let hokm;
  try { hokm = Y.tehlukesizlikOxu(await sorgu(`${Y.PROMPT}${sec.text || sec.title || ""}`, yollar, { env, fetch: f, log, gemini: opts.gemini })); }
  catch (e) { hokm = { ok: false, sebeb: e.message }; }
  if (!hokm?.ok) return dayandir(`yoxlama xidməti cavab vermədi (${hokm?.sebeb || "?"})`);
  const istisna = VE.istisnaVar(sec, env);
  if (hokm.red && !istisna) {
    H.qeydEmn(state, sec.id, hokm.sebeb || hokm.red, hokm.red, now);
    setir(log, "red", `${sec.id} — ${hokm.red}: ${hokm.sebeb}`, env);
    hesabat.red.push({ id: sec.id, red: hokm.red });
    if (sec.sahib) {
      const ok = await (opts.bildir || O.bildir)(env, Q.sahibMesaji(hokm.red), f).catch(() => false);
      setir(log, "sahib", ok ? "rədd səbəbi göndərildi" : "rədd səbəbi göndərilmədi", env);
    }
    H.burax(state, sec.id); hesabat.ms = Date.now() - t0; return hesabat;
  }
  setir(log, "yoxla", `${sec.id} — ${hokm.red && istisna ? `istisna, ${hokm.red} tətbiq olunmur` : "keçdi"}`, env);
  if (hokm.kino) {
    sec.kino = true; sec.film = Q.kinoBasliq(hokm.film);
    const ky = Q.kinoYeri(state, now);
    if (ky) return dayandir(ky);
    if (!sec.film) return dayandir("kino klipinin film adı yoxdur");
  }
  let danisiq = null;
  if (info.audio && env.VIDEO_YAZI !== "0") {
    try { danisiq = (opts.yaz || A.yaz)(is, { env, log }); }
    catch (e) { return dayandir(`danışıq yazılmadı (${String(e.message || e).slice(0, 80)})`); }
    if (danisiq == null) return dayandir("danışıq yazılmadı, xarici nitq ola bilər");
  }
  const xarici = A.lazim(danisiq);
  setir(log, "ses", info.audio ? `orijinal səs, dil ${danisiq?.dil || "nitq yox"}` : "səs axını yoxdur", env);
  let yox = null;
  try {
    yox = Y.basliqOxu(await sorgu(`${Y.YOXLA}\nBaşlıq: ${hokm.basliq}\nTəsvir: ${hokm.tesvir}\nMənbə: ${sec.text || ""}\n${xarici ? `Xarici danışıq:\n${A.metn(danisiq)}` : "Danışıq yoxdur."}`, yollar, { env, fetch: f, log, gemini: opts.gemini }));
  } catch { yox = null; }
  let title = sec.kino ? sec.film : (yox?.uygun && hokm.basliq ? hokm.basliq : (yox?.tesvir || hokm.tesvir || "").trim());
  const cues = yox?.altyazi || [];
  if (!title) return dayandir("başlıq yoxdur");
  if (xarici && !cues.length) return dayandir("xarici danışıq üçün altyazı alınmadı");
  setir(log, "basliq", `${sec.id} — ${yox?.uygun && !sec.kino ? "uyğun" : "literal"}: ${title}`, env);
  sec.title = title; sec.tesvir = hokm.tesvir || "";
  const tt = Q.tekrar(sec, state, now);
  if (tt) return dayandir(tt);
  let trim = 0;
  if (sec.kino && info.duration > Q.KINO_MAX_S) trim = Q.KINO_MAX_S;
  else if (sec.sahib && info.duration > 180) trim = 90;
  const subs = cues.length ? MD.assYaz(cues, path.join(dir, "sub.ass")) : "";
  const out = path.join(dir, "video.mp4");
  const rend = (opts.render || MD.render)({ file: is, out, subs, ortuk: hokm.ortuk, trim, font: MD.fontTap() });
  if (!rend.ok) return dayandir(rend.sebeb);
  const son = (opts.probe || MD.probe)(out);
  if (info.audio && son && son.audio === false) return dayandir("montaj səsi itirdi");
  sec.duration = son?.duration || trim || info.duration;
  setir(log, "render", `${sec.id} — ${Math.round(sec.duration)} s${trim ? `, kəsildi ${trim} s` : ""}${sec.duration > Q.REELS_MAX_S ? ", səhifə videosu" : ""}${subs ? ", altyazı" : ""}`, env);
  if (!canli) {
    const r = await (opts.onizle || O.gonder)({ file: out, meta: sec, env, log });
    if (!r?.ok) return dayandir(`önizləmə: ${r?.sebeb || "göndərilmədi"}`);
    H.qeydPost(state, sec, now, ["kolge"]);
    hesabat.kolge = true; hesabat.post = ["kolge"];
    setir(log, "onizle", `${sec.id} — sahibə getdi, canlı paylaşım yoxdur. Başlıq: ${title}`, env);
  } else {
    const nets = await (opts.paylas || P.paylas)(out, sec, { env, fetch: f, log });
    if (!nets?.length) return dayandir("heç bir şəbəkəyə getmədi");
    H.qeydPost(state, sec, now, nets.map(n => n.net));
    hesabat.post = nets.map(n => n.net);
    setir(log, "post", `${sec.id} — ${hesabat.post.join(", ")}`, env);
  }
  hesabat.ms = Date.now() - t0;
  setir(log, "vaxt", `${Math.round(hesabat.ms / 1000)} s`, env);
  return hesabat;
}
module.exports = { boru, siyasetVarsayilan };
