"use strict";
// Montajçılar yalnız fayl qaytarır. Telegram, hesablar, rezerv və göndəriş jurnalı əsas prosesdə qalır.
const fs = require("node:fs"), path = require("node:path");
const Q = require("./qayda.cjs");
const T = require("./tesdiq.cjs");
const R = require("./ritm.cjs");
const isler = new Map();
const sira = ["sahib", "xeber", "kino", "baxis"];
// İctimai jurnala yalnız mərhələ və sabit xəta kodu gedir.
// Şəxsi videonun mətni, keçidi və modelin cavabı burada saxlanmır.
const addimlar = new Set(["endirme","kadr","yoxlama","nitq","basliq","ffmpeg","son-kadr"]);
function xetaKodu(s = "") {
  if (/yarımçıq|timeout|ETIMEDOUT/i.test(s)) return "vaxt";
  if (/limit|429/.test(s)) return "limit";
  if (/cavab vermədi|yoxlanmadı/.test(s)) return "xidmet";
  if (/koordinat|örtük|örtüyü|kəsişir/.test(s)) return "sahe";
  if (/loqosu və ya yazısı/.test(s)) return "menbe";
  if (/aşağı blok|sayt nişanı/.test(s)) return "blok";
  if (/təkrar|eyni |artıq göndərilib/.test(s)) return "tekrar";
  if (/başlıq|altyazı/.test(s)) return "metn";
  if (/4 dəqiqə|gecikmə/.test(s)) return "kohne";
  return "alinmadi";
}
const nov = x => x.sahib ? "sahib" : x.kino || x.m === "kino" ? "kino" : Q.azSayilir(x) ? "xeber" : "baxis";
function hazirla(list, { state, dir, env, now, log, blok, saxla = false, f = globalThis.fetch, baslat = require("node:child_process").fork }) {
  const sec = new Map();
  const pay = R.plan(state,now,env);
  const teklif = T.yerVar(state,now);
  // Başlıqda şəhər yoxdursa, yerli kanalın təzə görüntüsünü kadrdan
  // yoxlaya bilərik. Nəticə yalnız emaldan sonra Azərbaycan xəbəri sayılır.
  const namelum = x => nov(x) === "baxis" && ["tg","ig"].includes(x.nov) && x.m === "xeber" &&
    Q.azHadise(x) === null && Number.isFinite(Date.parse(x.publishedAt)) &&
    Q.tezePenceresinde(now - (x._derc || Date.parse(x.publishedAt)));
  const yoxlanacaq = pay.xeberYer && !list.some(Q.azSayilir) && list.find(namelum);
  for (const x of list) {
    const k = x === yoxlanacaq ? "xeber" : nov(x);
    if (sec.has(k) || isler.has(k) || (k === "xeber" && !pay.xeberYer)) continue;
    if (k === "kino" && (!pay.tesdiqYer || Q.kinoYeri(state, now) || blok)) continue;
    if (k === "baxis" && (!pay.tesdiqYer || !teklif)) continue;
    if (T.gozleyen(state,now,x) || [...isler.values(), ...sec.values()].some(v => T.eyni(v,x))) continue;
    sec.set(k, x);
  }
  // İki montaj yeri təcili işlər üçündür. Adi baxış və səhnə bir yeri bölüşür.
  for (const k of sira) {
    const x = sec.get(k);
    if (!x || (["kino","baxis"].includes(k) && (isler.has("kino") || (isler.has("baxis") && !isler.get("baxis").msg)))) continue;
    const yer = path.join(dir, k);
    fs.mkdirSync(yer, {recursive:true});
    const e = Object.fromEntries(Object.entries(env).filter(([n]) => !/TOKEN|SECRET|PASSWORD|^GH_|^FB_|^IG_|^YOUTUBE_|^TIKTOK_/.test(n)));
    const job = { id:x.id, ...T.izler(x), gelib:x.gelib, yer, kataloq:!!x._kataloq };
    isler.set(k,job);
    const iz = (state.montaj ||= {})[k] = { t:now, cehd:(state.cehd?.[job.id] || 0)+1, addim:"endirme" };
    if (x._kataloq) require("./sahne.cjs").goturuldu(x);
    const basla = item => {
      const child = baslat(__filename, [], { env:e, timeout:300000, execArgv:[], stdio:["ignore","ignore","ignore","ipc"] });
      child.on("message", msg => {
        if (addimlar.has(msg?.addim)) { iz.addim = msg.addim; return; }
        job.msg = msg;
        if (msg?.hazir) iz.addim = "hazir";
      });
      child.once("error", () => { job.msg = { sebeb:"montaj işə düşmədi" }; });
      child.once("exit", () => { job.msg ||= { sebeb:"montaj yarımçıq qaldı" }; });
      child.send({ x:item, dir:yer, filmDir:dir, state:{ posted:state.posted, hash:state.hash, kino:state.kino, emn:state.emn,
        gozle:state.gozle?.map(g => ({id:g.id,until:g.until,...T.izler(g)})) } });
    };
    if (x.sahib && ["tgfile","kanal"].includes(x.tur)) {
      require("./sahib.cjs").hazirla(x,{env,dir:yer,f}).then(r=>{
        if (r.ok) basla(r.x);
        else job.msg = {sebeb:r.sebeb, qati:r.qati};
      }).catch(()=>{job.msg = {sebeb:"video mənbəyi cavab vermədi"};});
    } else basla(x);
    log("v2 montaj: " + k + " cəhd " + iz.cehd);
  }
  for (const k of sira) {
    const job = isler.get(k);
    if (!job?.msg || (saxla && (job.msg.hazir || k !== "sahib"))) continue;
    if (k === "kino" && job.msg.hazir && (blok || !R.kinoYeri(pay,now) || Q.kinoYeri(state,now))) continue;
    const { hazir, sebeb, emn, red } = job.msg;
    // Montaj gedərkən yer dolubsa eyni faylı yenidən hazırlama.
    if (hazir && k === "sahib" && !pay.sahib.length) continue;
    if (hazir && !Q.avtomatik(hazir.sec) && !teklif && !T.gozleyen(state,now,hazir.sec)) continue;
    isler.delete(k);
    if (emn) state.emn[job.id] = emn;
    if (!hazir || hazir.sec.id !== job.id) {
      if (k === "kino" && job.kataloq) require("./sahne.cjs").yeniden(state,now);
      const say = (state.cehd ||= {})[job.id] = (state.cehd[job.id] || 0) + 1;
      (state.baxildi ||= {})[job.id] = now + (job.msg.qati ? 86400e3 : k === "sahib" ? Math.min(30000 * say,300000) : 300000);
      if (k === "sahib" && !red && (job.msg.qati && say === 1 || !job.msg.qati && say === 3)) {
        const metn = job.msg.qati ? "Video alınmadı. " + sebeb : "Videonu hələ hazırlamaq mümkün olmadı. Yenidən yoxlayacağam.";
        require("../sahib-bot.cjs").bildir(env,metn,f).catch(()=>{});
      }
      const iz = state.montaj[k];
      iz.xeta = xetaKodu(sebeb);
      iz.novbeti = state.baxildi[job.id];
      log("v2 montaj: " + k + " " + iz.addim + " " + iz.xeta + " cəhd " + say);
      if (red && k === "sahib") {
        (state.sahibBildiris ||= {})[job.id] = [job.gelib,job.id,red].join("|");
        require("../sahib-bot.cjs").bildir(env,Q.sahibMesaji(red),f).catch(()=>{});
      }
      continue;
    }
    if (state.cehd) delete state.cehd[job.id];
    return { ...hazir, out:path.join(job.yer,"video.mp4") };
  }
  return null;
}
if (require.main === module) process.once("message", async ({x,dir,filmDir,state}) => {
  try {
    const evvel = state.emn[x.id];
    const r = await require("./boru.cjs").emal(x, { env:process.env, log:()=>{}, now:Date.now(), f:globalThis.fetch, state,
      dir, VE:require("../video-eman.cjs"), opts:{ hazirla:true, filmDir, bildir:async()=>false,
        merhele:addim => process.send({addim}) }, canli:true, hesabat:{red:[]} });
    const eyni = /^eyni (media|video|danışıq|hadisə)/.test(r.sebeb || "");
    const emn = state.emn[x.id] !== evvel ? state.emn[x.id] : undefined;
    process.send({ hazir:r.hazir, qati:eyni || (!x.sahib && r.qati === true), sebeb:eyni ? "Bu video artıq göndərilib və ya göndərilir. Təkrarlamadım." : r.sebeb, emn, red:emn?.red }, () => process.exit(0));
  } catch { process.exitCode = 1; process.disconnect(); }
});
const kinoHazir = () => Boolean(isler.get("kino")?.msg?.hazir);
module.exports = { hazirla, nov, kinoHazir };
