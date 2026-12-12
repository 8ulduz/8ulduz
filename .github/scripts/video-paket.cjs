"use strict";
const fs = require("fs"), path = require("path");

// Yalnız uyğun adlı cütləri götür. veb.mp4 və xeber.json ayrıca xidmət fayllarıdır.
function readVideos(dir, say = {}, net = "video") {
  if (!fs.existsSync(dir)) return [];
  const videos = [];
  for (const name of fs.readdirSync(dir, { recursive: true })) {
    if (!name.endsWith(".json")) continue;
    const file = path.join(dir, name.slice(0, -5) + ".mp4");
    if (!fs.existsSync(file)) continue;
    let meta;
    try { meta = JSON.parse(fs.readFileSync(path.join(dir, name), "utf8")); } catch { continue; }
    if (!meta || typeof meta !== "object" || Array.isArray(meta)) continue;
    if (meta.dayan) {
      console.log("::error::" + net + ": sahibin növbəsində dayandırılıb — göndərilmir");
      say.dayan = (say.dayan || 0) + 1;
      continue;
    }
    if (fs.statSync(file).size > 0) videos.push({ meta, file });
  }
  return videos;
}
function readState(file) {
  if (!fs.existsSync(file)) return {};
  let state;
  try { state = JSON.parse(fs.readFileSync(file, "utf8")); }
  catch { throw new Error("Paylaşım tarixçəsi oxunmadı"); }
  const object = v => v && typeof v === "object" && !Array.isArray(v);
  if (!object(state) || ("posted" in state && !object(state.posted))) throw new Error("Paylaşım tarixçəsi zədəlidir");
  return state;
}

function saveState(file, state) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = file + "." + process.pid + ".tmp";
  fs.writeFileSync(tmp, JSON.stringify(state), { mode: 0o600 });
  fs.renameSync(tmp, file);
}

function input(dir, say, net, optional = false) {
  const videos = readVideos(dir, say, net);
  if (!optional && !say.dayan && !videos.length) throw new Error(net + ": video paketi boşdur və ya zədəlidir");
  if (videos.some(v => !String(v.meta.id || "").trim() || !String(v.meta.title || "").trim()))
    throw new Error(net + ": videonun nömrəsi və ya başlığı yoxdur");
  return videos;
}
module.exports = { readVideos, input, readState, saveState };
