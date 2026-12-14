#!/usr/bin/env node
"use strict";
// Həmişə işləyən dövrə. Seçim 10 saniyədir (boru). Boş dövrədə 12 saniyədən bir yenidən baxır.
// Üç ardıcıl təzə quru dövrədən sonra canlı açılır. Canlı paylaşım alınmasa köhnə sistemə qayıdır.
const path = require("path");
const Q = require("./qayda.cjs");
const H = require("./hal.cjs");
const { boru } = require("./boru.cjs");
const K = require("./kecid.cjs");
const { setir } = require("./log.cjs");

const SERI = 3;
function yaxsiQuru(h) {
  return Boolean(h && h.quru && h.secimMs <= Q.SECIM_MS && h.teze && h.gecikmeMs <= Q.TEZE_MAX_SAN * 1000);
}
function gozle(ms) { return new Promise(r => setTimeout(r, Math.max(0, ms))); }

async function birDovr({ state, env, log, boruFn = boru, kecid = K.yaz, dir, now } = {}) {
  const canli = state.rejim === "canli";
  const mühit = { ...env, VIDEO_V2_CANLI: canli ? "1" : "0" };
  let hesabat;
  try { hesabat = await boruFn({ state, env: mühit, log, dir, now }); }
  catch (e) { hesabat = { xeta: String(e.message || e).slice(0, 200), canli, geriye: canli }; }
  if (canli && hesabat && (hesabat.geriye || hesabat.xeta)) {
    state.rejim = "quru"; state.seri = 0;
    const k = await kecid("quru", { env, log }).catch(e => ({ ok: false, sebeb: String(e.message || e).slice(0, 160) }));
    setir(log, "geri", `${hesabat.xeta || "paylaşım alınmadı"}. Köhnə sistem: ${k.ok ? "açıldı" : k.sebeb}`, env);
    return hesabat;
  }
  if (!canli) {
    state.seri = yaxsiQuru(hesabat) ? (Number(state.seri) || 0) + 1 : 0;
    setir(log, "seri", `${state.seri}/${SERI}${yaxsiQuru(hesabat) ? "" : " — bu dövrə sayılmadı"}`, env);
    if (state.seri >= SERI && state.rejim !== "canli") {
      const k = await kecid("canli", { env, log }).catch(e => ({ ok: false, sebeb: String(e.message || e).slice(0, 160) }));
      if (k.ok) { state.rejim = "canli"; setir(log, "canli", "növbəti dövrə paylaşır, köhnə sistem dayanıb", env); }
      else setir(log, "canli", `açılmadı: ${k.sebeb}`, env);
    }
    return hesabat;
  }
  return hesabat;
}

async function main() {
  const fayl = process.env.VIDEO_V2_HAL || "/var/lib/8ulduz-video/state.json";
  const dir = process.env.VIDEO_V2_DIR || path.join(process.cwd(), "video-v2-out");
  let dayan = false;
  process.on("SIGTERM", () => { dayan = true; });
  process.on("SIGINT", () => { dayan = true; });
  while (!dayan) {
    const bas = Date.now();
    const state = H.oxu(fayl);
    try { await birDovr({ state, env: process.env, log: console.log, dir }); }
    finally { try { H.yaz(fayl, state); } catch (e) { console.error(`v2 hal: ${String(e.message || e).slice(0, 120)}`); } }
    await gozle(Q.POLL_MS - (Date.now() - bas));
  }
}
if (require.main === module) main().catch(e => { console.error(`v2: ${String(e.message || e).slice(0, 300)}`); process.exitCode = 1; });
module.exports = { birDovr, yaxsiQuru, gozle, SERI };
