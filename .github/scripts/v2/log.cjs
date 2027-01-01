"use strict";
// Jurnal: hər mərhələ bir sətir. Sirr (açar, token) heç vaxt yazılmır.
const GIZLI = /KEY|TOKEN|SECRET|PASSWORD|TELEGRAM_API_HASH/i;
function gizle(s, env = process.env) {
  let o = String(s ?? "");
  for (const [k, v] of Object.entries(env)) {
    if (typeof v === "string" && v.length > 8 && GIZLI.test(k)) o = o.split(v).join("***");
  }
  return o.replace(/https:\/\/api\.telegram\.org\/bot[^/\s]+/g, "https://api.telegram.org/bot***");
}
function setir(log, merhele, metn, env = process.env) {
  log(`v2 ${merhele}: ${gizle(metn, env)}`);
}
module.exports = { gizle, setir };
