"use strict";
// Danışıq: faster-whisper (video-yazi.cjs). Azərbaycan, türk və danışıqsız səs altyazısız qalır. Xarici nitq tərcümə olunmalıdır.
const { tercumesiz } = require("../video-yazi.cjs");
function lazim(y) {
  if (!y?.audio) return false;
  const soz = Number(y.soz) || 0, dil = String(y.dil || "");
  if (!dil || tercumesiz(dil)) return false;
  return soz >= 4 || hisseler(y).some(h => /\p{L}/u.test(h.m));
}
function yaz(file, { env = process.env, log = () => {}, fn = null } = {}) {
  if (env.VIDEO_YAZI === "0") return { audio: false, soz: 0, dil: "", metn: "", hisseler: [] };
  const f = fn || (p => require("../video-yazi.cjs").yaz(p, { env, log }));
  return f(file) || null;
}
function hisseler(y) {
  return (Array.isArray(y?.hisseler) ? y.hisseler : []).filter(h => h && String(h.m || "").trim() && Number(h.s) > Number(h.b)).slice(0, 12)
    .map(h => ({ b: Number(h.b), s: Number(h.s), m: String(h.m).replace(/\s+/g, " ").trim().slice(0, 240) }));
}
function metn(y) { return hisseler(y).map(h => `[${h.b.toFixed(1)}-${h.s.toFixed(1)}] ${h.m}`).join("\n").slice(0, 1500); }
module.exports = { lazim, yaz, hisseler, metn };
