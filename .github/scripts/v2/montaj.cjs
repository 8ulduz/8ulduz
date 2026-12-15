"use strict";
// Montajçılar yalnız fayl qaytarır. Telegram, hesablar, rezerv və göndəriş jurnalı əsas prosesdə qalır.
const fs = require("node:fs"), path = require("node:path");
const Q = require("./qayda.cjs");
const isler = new Map();
const sira = ["sahib", "xeber", "kino", "baxis"];
const nov = x => x.sahib ? "sahib" : x.kino || x.m === "kino" ? "kino" : Q.azSayilir(x) ? "xeber" : "baxis";
function hazirla(list, { state, dir, env, now, log, blok, saxla = false, f = globalThis.fetch, baslat = require("node:child_process").fork }) {
  const sec = new Map();
  const pay = require("./ritm.cjs").plan(state,now,env);
  const teklif = require("./tesdiq.cjs").yerVar(state,now);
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
    if ([...isler.values(), ...sec.values()].some(v => v.id === x.id)) continue;
    sec.set(k, x);
  }
  // İki montaj yeri təcili işlər üçündür. Adi baxış və səhnə bir yeri bölüşür.
  for (const k of sira) {
    const x = sec.get(k);
    if (!x || (["kino","baxis"].includes(k) && (isler.has("kino") || isler.has("baxis")))) continue;
    const yer = path.join(dir, k);
    fs.mkdirSync(yer, {recursive:true});
    const e = Object.fromEntries(Object.entries(env).filter(([n]) => !/TOKEN|SECRET|PASSWORD|^GH_|^FB_|^IG_|^YOUTUBE_|^TIKTOK_/.test(n)));
    const job = { id:x.id, yer };
    isler.set(k,job);
    if (x._kataloq) require("./sahne.cjs").goturuldu(x);
    const basla = item => {
      const child = baslat(__filename, [], { env:e, timeout:300000, execArgv:[], stdio:["ignore","ignore","ignore","ipc"] });
      child.once("message", msg => { job.msg = msg; });
      child.once("error", () => { job.msg = { sebeb:"montaj işə düşmədi" }; });
      child.once("exit", () => { job.msg ||= { sebeb:"montaj yarımçıq qaldı" }; });
      child.send({ x:item, dir:yer, filmDir:dir, state:{ posted:state.posted, hash:state.hash, kino:state.kino, emn:state.emn } });
    };
    if (x.sahib && ["tgfile","kanal"].includes(x.tur)) {
      require("./sahib.cjs").hazirla(x,{env,dir:yer,f}).then(r=>{
        if (r.ok) basla(r.x);
        else job.msg = {sebeb:r.sebeb, qati:r.qati};
      }).catch(()=>{job.msg = {sebeb:"video mənbəyi cavab vermədi"};});
    } else basla(x);
    log("v2 montaj: " + k + " " + x.id);
  }
  for (const k of sira) {
    const job = isler.get(k);
    if (!job?.msg || (saxla && (job.msg.hazir || k !== "sahib"))) continue;
    if (k === "kino" && (blok || !pay.tesdiqYer || Q.kinoYeri(state,now))) continue;
    const { hazir, sebeb, emn, red } = job.msg;
    isler.delete(k);
    if (emn) state.emn[job.id] = emn;
    if (!hazir || hazir.sec.id !== job.id) {
      const say = (state.cehd ||= {})[job.id] = (state.cehd[job.id] || 0) + 1;
      (state.baxildi ||= {})[job.id] = now + (job.msg.qati ? 86400e3 : k === "sahib" ? Math.min(30000 * say,300000) : 300000);
      if (k === "sahib" && !red && (job.msg.qati && say === 1 || !job.msg.qati && say === 3)) {
        const metn = job.msg.qati ? "Video alınmadı. " + sebeb : "Videonu hələ hazırlamaq mümkün olmadı. Yenidən yoxlayacağam.";
        require("../sahib-bot.cjs").bildir(env,metn,f).catch(()=>{});
      }
      log("v2 montaj: " + job.id + " — " + String(sebeb || "alınmadı").slice(0,120));
      if (red && k === "sahib") require("../sahib-bot.cjs").bildir(env,Q.sahibMesaji(red),f).catch(()=>{});
      continue;
    }
    if (state.cehd) delete state.cehd[job.id];
    return { ...hazir, out:path.join(job.yer,"video.mp4") };
  }
  return null;
}
if (require.main === module) process.once("message", async ({x,dir,filmDir,state}) => {
  try {
    const r = await require("./boru.cjs").emal(x, { env:process.env, log:()=>{}, now:Date.now(), f:globalThis.fetch, state,
      dir, VE:require("../video-eman.cjs"), opts:{ hazirla:true, filmDir, bildir:async()=>false }, canli:true, hesabat:{red:[]} });
    const eyni = /^eyni (media|video|danışıq|hadisə)/.test(r.sebeb || "");
    process.send({ hazir:r.hazir, qati:eyni, sebeb:eyni ? "Bu video artıq göndərilib və ya göndərilir. Təkrarlamadım." : r.sebeb, emn:state.emn[x.id], red:state.emn[x.id]?.red }, () => process.exit(0));
  } catch { process.exitCode = 1; process.disconnect(); }
});
module.exports = { hazirla, nov };
