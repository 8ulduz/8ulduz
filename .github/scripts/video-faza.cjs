"use strict";
// Faza vaxtları (2026-12-09): hər sətir dərhal, buferlənmədən (fs.writeSync) yazılır — addımın jurnalı sonda toplu çıxsa da faza müddəti görünür.
const fs = require("fs");
function yaz(l) { try { fs.writeSync(1, `${l}\n`); } catch { console.log(l); } }
function fazaYaz(ad, t0, qeyd = "") { yaz(`video: faza ${ad} — ${((Date.now() - t0) / 1000).toFixed(1)} s${qeyd ? ` (${qeyd})` : ""}`); }
// Faza ilə işləyən funksiya: await faza("ad", () => iş()) — xəta olsa da vaxt yazılır.
async function faza(ad, fn, qeyd = "") { const t0 = Date.now(); try { return await fn(); } finally { fazaYaz(ad, t0, qeyd); } }
module.exports = { fazaYaz, faza, yaz };
