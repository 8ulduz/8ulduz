"use strict";
const aktiv = new WeakSet();
const C = require("./catdir.cjs");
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
    id: String(x.id), iz: iz(file), yalnizTikTok };
  const data = V.seal({ x, video: fs.readFileSync(file).toString("base64") }, env.TELEGRAM_BOT_TOKEN, "montaj-" + g.iz);
  fs.writeFileSync(path.join(yer, g.iz + ".enc"), data);
  (state.gozle ||= []).push(g);
}
function yoxla(g, q, env, now) {
  return !!(env.TELEGRAM_BOT_TOKEN && q && q.token === g.token && q.mesaj === g.mesaj && q.mesaj > 0 &&
    q.t >= g.t - 30000 && q.t <= now + 30000 && q.t < g.until && q.imza === imza(env.TELEGRAM_BOT_TOKEN, q));
}
async function isle({ state, env, f, dir, now, log, opts, VE, VTK, silinib, siyaset, ustun, fasilə }) {
  if (!state.gozle?.length) return;
  const list = state.gozle;
  const qerarlar = list.some(g => !g.yalnizTikTok && !g.q && g.mesaj) ? await (opts.qerarAl || T.qerarAl)(env, f) : [];
  let netice;
  for (const g of [...list].sort((a,b) => Number(a.yalnizTikTok) - Number(b.yalnizTikTok))) {
    if (aktiv.has(g)) continue;
    const yer = env.GITHUB_ACTIONS === "true" ? ".video-v2" : dir;
    const enc = /^[0-9a-f]{64}$/.test(g.iz) && path.join(yer, g.iz + ".enc");
    const sil = () => {
      state.gozle = state.gozle.filter(item => item !== g);
      if (enc) fs.rmSync(enc, { force: true });
      (state.baxildi ||= {})[g.id] = now + 86400e3;
    };
    if (now >= g.until) { sil(); continue; }
    if (!enc || !fs.existsSync(enc)) {
      // Əvvəlki versiyada başqa işin diskinə aid fayl adı qala bilər. Köhnə qərarı qəbul etmə.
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
      if (ustun || !Q.bolgu(state, now).tesdiqYer || H.dolub(state, now)) continue;
    }
    if (netice || fasilə || now < g.sonra) continue;
    const file = path.join(dir, g.iz + ".mp4");
    try {
      const data = V.unseal(fs.readFileSync(enc, "utf8"), env.TELEGRAM_BOT_TOKEN, "montaj-" + g.iz);
      const x = data?.x;
      if (!x || String(x.id) !== g.id || T.tokenOf(x.id) !== g.token || (!g.q && !Q.avtomatik(x)) ||
        (g.q && !yoxla(g, g.q, env, now)) || VTK.silinibTekrar(x, silinib, now) ||
        VE.blokSebebi(x, { env, state: { emn: state.emn } }) || (!VE.istisnaVar(x, env) && siyaset(x))) { sil(); continue; }
      fs.writeFileSync(file, Buffer.from(data.video, "base64"));
      if (iz(file) !== g.iz) { sil(); continue; }
      const deps = { env, fetch: f, log, qebz:H.qebz(state,x,env,f), tesdiq: g.q ? g.iz : "", now };
      const tekrar = g.yalnizTikTok;
      if (!tekrar) {
        x.tesdiqli = true;
        if (x.kino && Q.kinoYeri(state, now)) continue;
        if (Q.tekrar(x, state, now)) { sil(); continue; }
        const rez = await (opts.rezerv || H.rezerv)(state, x, { env, fetch: f, now });
        if (!rez.ok) continue;
        g.yalnizTikTok = true;
        g.until = now + 6 * 3600e3;
      }
      g.sonra = now + (tekrar ? 300000 : 180000);
      async function gonder(fayl) {
        try {
          if (tekrar) {
            const t = await (opts.tiktok || P.tiktok)(fayl, x, deps);
            if (t) { await deps.qebz("tiktok"); sil(); }
            return;
          }
          const nets = await (opts.paylas || P.paylas)(fayl, x, deps);
          const post = nets.map(n => n.net);
          await H.bitir(state, x, now, post, env, f);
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
module.exports = { paket, yoxla, isle };
