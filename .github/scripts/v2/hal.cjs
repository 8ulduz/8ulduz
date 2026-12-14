"use strict";
// V2-nin öz vəziyyəti. Köhnə .sosial-video/state.json-a toxunmur.
const fs = require("fs"), path = require("path");
const SAXLA_SAN = 14 * 86400;
function bos() { return { v: 1, goren: {}, posted: [], hash: [], emn: {}, kino: [], tutulub: null, seri: 0, rejim: "quru" }; }
function oxu(file) {
  try {
    const j = JSON.parse(fs.readFileSync(file, "utf8"));
    return { ...bos(), ...j, goren: j.goren || {}, emn: j.emn || {}, posted: Array.isArray(j.posted) ? j.posted : [], hash: Array.isArray(j.hash) ? j.hash : [], kino: Array.isArray(j.kino) ? j.kino : [] };
  } catch { return bos(); }
}
function yaz(file, state) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(state));
  fs.renameSync(tmp, file);
}
function gor(state, id, now) {
  const k = String(id || "");
  if (!k) return now;
  if (!Number.isFinite(Number(state.goren[k]))) state.goren[k] = now;
  return Number(state.goren[k]);
}
function temize(state, now) {
  const sec = Math.floor(now / 1000);
  state.posted = (state.posted || []).filter(p => p && sec - Number(p.t) < SAXLA_SAN);
  state.kino = (state.kino || []).filter(p => p && sec - Number(p.t) < SAXLA_SAN);
  for (const [id, t] of Object.entries(state.goren || {})) if (sec - Math.floor(Number(t) / 1000) > 2 * 86400) delete state.goren[id];
  const emn = Object.entries(state.emn || {});
  if (emn.length > 2000) state.emn = Object.fromEntries(emn.slice(-2000));
  state.hash = [...new Set(state.hash || [])].slice(-5000);
}
// İki iş eyni şeyi götürməsin. Kilid 10 dəqiqəyə köhnəlir (iş düşsə, növbəti açılsın).
function tut(state, x, now, run) {
  const k = state.tutulub;
  if (k && String(k.id) === String(x.id) && String(k.run || "") !== String(run || "") && now - Number(k.t) < 10 * 60e3) return `başqa iş tutur (${k.run || "?"})`;
  state.tutulub = { id: String(x.id), run: String(run || ""), t: now };
  return "";
}
function burax(state, id) { if (state.tutulub && String(state.tutulub.id) === String(id)) state.tutulub = null; }
function qeydPost(state, x, now, nets) {
  const t = Math.floor(now / 1000);
  state.posted.push({ id: String(x.id), t, title: String(x.title || "").slice(0, 180), hash: String(x.hash || ""), nov: x.nov || "", nets: nets || [] });
  if (x.hash) state.hash.push(String(x.hash));
  if (x.kino) state.kino.push({ id: String(x.id), t, film: String(x.film || x.title || "").slice(0, 120) });
  burax(state, x.id);
  temize(state, now);
}
function qeydEmn(state, id, sebeb, red, now) {
  const k = String(id || "");
  if (!k || state.emn[k]) return;
  state.emn[k] = { t: Math.floor(now / 1000), sebeb: String(sebeb || "").slice(0, 200), red: String(red || "") };
}
module.exports = { bos, oxu, yaz, gor, temize, tut, burax, qeydPost, qeydEmn };
