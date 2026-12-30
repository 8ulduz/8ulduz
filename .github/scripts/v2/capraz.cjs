"use strict";
// Bir Meta hesabına çıxmış xəbər o biri hesabın yeri açılanda eyni faylla gedir.
const fs = require("fs"), path = require("path");
const ADLAR = ["tg-modern_azz/97297", "ig-18114191024537492"];
const faylAd = id => String(id).replace(/[^a-zA-Z0-9._-]+/g, "_") + ".mp4";
function yol(dir, id) { return path.join(dir, "capraz", faylAd(id)); }
function saxla(dir, id, file) {
  if (!dir || !id || !file || !fs.existsSync(file)) return false;
  fs.mkdirSync(path.join(dir, "capraz"), { recursive: true });
  fs.copyFileSync(file, yol(dir, id));
  return true;
}
function qalan(p) {
  if (!p || p.pay !== "az" || !p.nets?.length) return [];
  return ["facebook", "instagram"].filter(n => !p.nets.includes(n) && !p.cehdVaxt?.[n]);
}
function isaretle(state) {
  for (const p of state.posted || []) {
    if (ADLAR.includes(p.id) || qalan(p).length) {
      const q = qalan(p);
      if (q.length) p.qalan = q; else delete p.qalan;
    }
  }
}
function novbeti(state, dir) {
  isaretle(state);
  for (const p of state.posted || []) {
    const q = qalan(p);
    if (!q.length) continue;
    const file = yol(dir, p.id);
    if (fs.existsSync(file) && fs.statSync(file).size > 0) return { p, file, qalan: q };
  }
  return null;
}
module.exports = { yol, saxla, qalan, isaretle, novbeti, ADLAR };
