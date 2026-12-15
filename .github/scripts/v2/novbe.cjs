"use strict";
const aktiv = new WeakSet();
const sonQerar = new WeakMap();
const C = require("./catdir.cjs");
const R = require("./ritm.cjs");
const Sahib = require("./sahib.cjs");
const { createHmac } = require("node:crypto");
const fs = require("node:fs"), path = require("node:path");
const H = require("./hal.cjs"), Q = require("./qayda.cjs"), T = require("./tesdiq.cjs");
const P = require("./paylas.cjs"), V = require("../veziyyet.cjs");
const { imza } = require("./duyme.cjs"), { iz } = require("./qaralama.cjs");

// Keşdə yalnız şifrəli montaj. Hər videonun Telegram mesajı və baytları birlikdə yoxlanır.
function paket(state, env, dir, file, x, mesaj, now, yalnizTikTok = false) {
  if (!env.TELEGRAM_BOT_TOKEN || (!mesaj && !yalnizTikTok)) return;
  const token = T.tokenOf(x.id);
  const yer = env.GITHUB_ACTIONS === "true" ? ".video-v2" : dir;
  fs.mkdirSync(yer, { recursive: true });
  const g = { token, mesaj, t: now, until: now + (yalnizTikTok ? 6 * 3600 : Q.tesdiqSan(x)) * 1000,
    id: String(x.id), ...T.izler(x), iz: iz(file), yalnizTikTok };
  const data = V.seal({ x, video: fs.readFileSync(file).toString("base64") }, env.TELEGRAM_BOT_TOKEN, "montaj-" + g.iz);
  fs.writeFileSync(path.join(yer, g.iz + ".enc"), data);
  (state.gozle ||= []).push(g);
  return g;
}
// Eyni videoya aid, hələ cavablandırılmamış avtomatik önbaxış şəxsi sorğunu saxlamır.
function sahibUstun(state, x, env, dir) {
  if (!x.sahib || !x.sahibBot || !Array.isArray(state.gozle)) return;
  for (const g of [...state.gozle]) {
    if (g.yalnizTikTok || g.sahib || g.q || aktiv.has(g)) continue;
    if (!T.eyni(g,x)) continue;
    state.gozle = state.gozle.filter(v=>v!==g);
    if (/^[0-9a-f]{64}$/.test(g.iz) && !state.gozle.some(v=>v.iz===g.iz))
      fs.rmSync(path.join(env.GITHUB_ACTIONS === "true" ? ".video-v2" : dir, g.iz + ".enc"),{force:true});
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
    "sahib-v2",g.id,g.iz,g.rezT,g.t,g.until,g.cehd,g.hedefler,g.tekrar
  ])).digest("hex");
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
  const varOlan = state.gozle?.find(item => item.sahib && item.id === id);
  if (varOlan) return { ...r, gozleyir:true };
  try {
    const paketim = paket(state,env,dir,file,x,0,now,true);
    Object.assign(paketim, g, { tekrar:r.tekrar, sonra:now+60000 });
    paketim.icaze = sahibImza(paketim,env);
    r.gozleyir = true;
  } catch { /* natamam göndəriş sahibə bildiriləcək */ }
  return r;
}
async function qerarOxu(state, env, f, opts, now) {
  if (!state.gozle.some(g => !g.yalnizTikTok && !g.q && g.mesaj)) return [];
  if (env.GITHUB_ACTIONS === "true") {
    if (now - (sonQerar.get(state) ?? -Infinity) < 30000) return [];
    sonQerar.set(state, now);
  }
  return (opts.qerarAl || T.qerarAl)(env, f);
}
function yoxla(g, q, env, now) {
  return !!(env.TELEGRAM_BOT_TOKEN && q && q.token === g.token && q.mesaj === g.mesaj && q.mesaj > 0 &&
    q.t >= g.t - 30000 && q.t <= now + 30000 && q.t < g.until && q.imza === imza(env.TELEGRAM_BOT_TOKEN, q));
}
async function isle({ state, env, f, dir, now, log, opts, VE, VTK, silinib, siyaset, ustun, fasilə, sahibNetice }) {
  if (!state.gozle?.length) return;
  const list = state.gozle;
  const qerarlar = await qerarOxu(state,env,f,opts,now);
  let netice;
  const sıra = g => g.sahib ? -1 : Number(g.yalnizTikTok);
  for (const g of [...list].sort((a,b) => sıra(a) - sıra(b))) {
    if (aktiv.has(g)) continue;
    const yer = env.GITHUB_ACTIONS === "true" ? ".video-v2" : dir;
    const enc = /^[0-9a-f]{64}$/.test(g.iz) && path.join(yer, g.iz + ".enc");
    const sil = () => {
      state.gozle = state.gozle.filter(item => item !== g);
      if (enc && !state.gozle.some(item => item.iz === g.iz)) fs.rmSync(enc, { force: true });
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
    if (now >= g.until) {
      if (!g.yalnizTikTok) log("v2 tesdiq: " + g.id + " — təsdiq müddəti bitdi");
      await yekun();
      continue;
    }
    if (!enc || !fs.existsSync(enc)) {
      // Əvvəlki versiyada başqa işin diskinə aid fayl adı qala bilər. Köhnə qərarı qəbul etmə.
      if (g.sahib) { await yekun(); continue; }
      state.gozle = state.gozle.filter(item => item !== g);
      continue;
    }
    if (!g.yalnizTikTok) {
      g.q ||= qerarlar.find(q => yoxla(g, q, env, now));
      if (!yoxla(g, g.q, env, now)) continue;
      if (g.q.qerar !== "tesdiq") { sil(); continue; }
      if (!g.uzadildi) {
        g.uzadildi = true;
        if (g.until - g.t >= 6 * 3600e3) g.until = g.q.t + 6 * 3600e3;
      }
      const plan = R.plan(state,now,env,{tesdiqli:true});
      if (ustun || !plan.tesdiqYer) continue;
      // Təsdiqli montaj bir dəfə istifadə olunur. Meta üçün yer tezliklə
      // açılırsa, həmin faylı təkcə YouTube-a vermə. Müddəti ötürmə.
      if (g.until - now > 60000 && !R.kinoYeri(plan,now)) continue;
    }
    if (netice || fasilə || now < g.sonra) continue;
    const file = path.join(dir, g.iz + ".mp4");
    try {
      const data = V.unseal(fs.readFileSync(enc, "utf8"), env.TELEGRAM_BOT_TOKEN, "montaj-" + g.iz);
      const x = data?.x;
      if (x?.sahib && !sahibYenidir(x,env)) { sil(); continue; }
      const {icaze,emn} = x ? Sahib.yoxlama(x,state,env) : {};
      if (!x || String(x.id) !== g.id || T.tokenOf(x.id) !== g.token || (!g.q && !Q.avtomatik(x)) ||
        (g.sahib && (!x.sahib || !g.yalnizTikTok || g.q)) ||
        (g.q && !yoxla(g, g.q, env, now)) || VTK.silinibTekrar(x, silinib, now) ||
        VE.blokSebebi(x, { env, state: { emn } }) || (!icaze && !VE.istisnaVar(x, env) && siyaset(x))) { await yekun(); continue; }
      if (!x.kino && !Q.menaliBasliq(x.title)) {
        log("v2 tesdiq: " + g.id + " — köhnə montajın başlığında xəbər yoxdur");
        await yekun(); continue;
      }
      fs.writeFileSync(file, Buffer.from(data.video, "base64"));
      if (iz(file) !== g.iz) { await yekun(); continue; }
      if (!x.ortukYoxlanib || !x.blokYoxlanib) {
        const sebeb = await (opts.sonYoxla || require("./son-kadr.cjs").yoxla)(file,{env,log,f,opts});
        if (sebeb) {
          log("v2 tesdiq: " + g.id + " — " + sebeb);
          g.sonra = now + 300000;
          continue;
        }
      }
      const deps = { env, fetch: f, log, state, qebz:H.qebz(state,x,env,f), tesdiq: g.q ? g.iz : "", now };
      const tekrar = g.yalnizTikTok;
      if (!tekrar) {
        x.tesdiqli = true;
        if (x.kino && Q.kinoYeri(state, now)) continue;
        if (Q.tekrar(x, state, now)) { sil(); continue; }
        const rez = await (opts.rezerv || H.rezerv)(state, x, { env, fetch: f, now });
        if (!rez.ok) continue;
        deps.yalniz = rez.yalniz;
        g.yalnizTikTok = true;
        g.until = now + 6 * 3600e3;
      }
      g.sonra = now + (tekrar ? 300000 : 180000);
      async function gonder(fayl) {
        try {
          if (g.sahib) {
            const r = await H.sahibCehd(state,g,x,{env,f,now});
            if (!r) { g.sonra = now + 60000; return; }
            if (r.dayan || !r.yalniz.length) { await yekun(x,[],[]); return; }
            let nets = [];
            try {
              nets = await (opts.paylas || P.paylas)(fayl,x,{...deps,yalniz:r.yalniz}) || [];
            } catch { log("v2 post: sahib — dərc cavabı alınmadı"); }
            for (const n of nets) if (r.yalniz.includes(n.net)) await deps.qebz(n.net);
            const qalan = sahibHal(state,g,nets,[...r.saxla, ...r.yalniz.filter(n => (nets.tekrar || ["tiktok"]).includes(n))]);
            // Növbənin nəslini yalnız nəticə bəlli olandan sonra artır.
            // İş ortada düşsə, jurnaldakı böyük nömrə ikinci dərci dayandırır.
            g.tekrar = qalan.tekrar;
            g.cehd++;
            g.icaze = sahibImza(g,env);
            g.sonra = now + Math.min(900000, 60000 * 2 ** g.cehd);
            if (!g.tekrar.length) await yekun(x,nets);
            return;
          }
          if (tekrar) {
            const t = await (opts.tiktok || P.tiktok)(fayl, x, deps);
            if (t) { await deps.qebz("tiktok"); sil(); }
            return;
          }
          const nets = await (opts.paylas || P.paylas)(fayl, x, deps);
          const post = nets.map(n => n.net);
          await H.bitir(state, x, now, post, env, f, nets.qeyriMueyyen);
          if (post.includes("tiktok") || env.TIKTOK === "0" || (deps.yalniz && !deps.yalniz.includes("tiktok"))) sil();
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
module.exports = { sahibUstun, paket, sahibPaket, yoxla, isle };
