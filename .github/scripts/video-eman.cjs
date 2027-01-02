"use strict";
// Qalıcı təhlükəsizlik bloku (sahib, 2026-12-09): təhlükəsizlik səbəbilə (çılpaqlıq/uşaq, qan/meyit, siyasi qırmızı xətt) rədd olunan element
// bir daha avtomatik sınanmır — «tekrar» sayğacı, Gemini keşinin atlanması və ya botun «tekrar» yamağı onu açmır. Yalnız sahibin açıq
// istisnası (video-tehlukesizlik.json «istisna») açır. İki mənbə: (1) fayl — id/link/hash, hər iş üçün qalıcı (YouTube/TikTok-un sonra
// göndəri də oxuyur); (2) vəziyyət — state.emn[id] (sahibRedd yazır), seçimdə və FB/IG paylaşımından əvvəl.
const fs = require("fs"), path = require("path"), crypto = require("crypto");
const FAYL = path.join(__dirname, "..", "video-tehlukesizlik.json");
// Təhlükəsizlik rəddi (səbəb mətni): qapının hökmü kadrdandır (sitatlar/mənbə mətni sayılmır — sebebOzu ilə təmizlənmiş mətn verilir).
const TEHLUKESIZ = /kadrda (?:azyaşlı|çılpaqlıq|ölüm anı)|çılpaq|qan qadağası|qan və ya meyit|xəbər azyaşlının ölümü|uşaqlara zorakılıq|azyaşlı|siyasi|qırmızı xətt|\(Decision\)/i;
// Ssenari mətninin söz süzgəci görüntüyə verilən hökm deyil.
// Yalnız generatorun dəqiq xəta sətri tanınır, kadr və mənbə rədləri qüvvədə qalır.
const metnXetasi = s => /^(?:X videosu: ötürülür \()?əlavə mətn yoxlamadan keçmədi: qan və ya meyit sözü(?: \(ikinci cavabda\))?(?:; danışıq yoxdur(?: \([^)]*\))?)?\)?$/.test(String(s || "").split(" — @")[0].trim());
const tehlukesizSebeb = s => !metnXetasi(s) && TEHLUKESIZ.test(String(s || "").replace(/«[^»]*»/g, "«»").replace(/ — @[\w.]+:.*$/s, ""));
function budaqIstisna(env = process.env) {
  if (env.VIDEO_TEHLUKESIZLIK || env.VIDEO_ISTISNA_BUDAQ === "0") return [];
  try {
    const { execFileSync } = require("child_process");
    const raw = execFileSync("git", ["show", "refs/remotes/origin/sahib-novbe:video-sahib.json"], { encoding: "utf8", timeout: 4000 });
    const j = JSON.parse(raw);
    return Array.isArray(j?.istisna) ? j.istisna : [];
  } catch { return []; }
}
function oxu(env = process.env) {
  try {
    const j = JSON.parse(fs.readFileSync(env.VIDEO_TEHLUKESIZLIK || FAYL, "utf8"));
    const istisna = [...(Array.isArray(j.istisna) ? j.istisna : []), ...budaqIstisna(env)];
    return { items: Array.isArray(j.items) ? j.items : [], istisna };
  } catch { return { items: [], istisna: budaqIstisna(env) }; }
}
const statusId = s => String(s || "").match(/status\/(\d{5,25})/)?.[1] || "";
// Elementin bütün nömrələri/ünvanları: id, sahibId, sahib (sətir), X status nömrəsi, mənbə ünvanı.
function adlar(x) {
  const ids = new Set(), urls = new Set();
  for (const v of [x?.id, x?.sahibId, typeof x?.sahib === "string" ? x.sahib : "", statusId(x?.sourceUrl), statusId(x?.link), statusId(x?.url)]) if (v && /^(?:\w{5,40}|(?:tg|ig)-[A-Za-z0-9_.-]{2,80})$/.test(String(v))) ids.add(String(v));
  for (const v of [x?.sourceUrl, x?.link, x?.url, x?.mUrl]) if (v) urls.add(String(v).replace(/[?#].*$/, "").replace(/\/+$/, ""));
  return { ids, urls };
}
const istisnadir = (x, siyahi) => { const { ids, urls } = adlar(x); return siyahi.istisna.some(o => (o.id && ids.has(String(o.id))) || (o.link && urls.has(String(o.link).replace(/[?#].*$/, "").replace(/\/+$/, "")))); };
const istisnaVar = (x, env) => istisnadir(x, oxu(env));
// Yalnız sinxron seçim dövrəsi üçün. Vəziyyətdəki rədlər hər namizəddə
// ayrıca yoxlanır. Fayl, montaj və paylaşım bu nüsxədən istifadə etmir.
function secimUcun(env) {
  const siyahi = oxu(env);
  return {
    istisnaVar: x => istisnadir(x, siyahi),
    blokSebebi: (x, {state} = {}) => yoxla(x, siyahi, state)
  };
}
const sha = fayl => { try { return crypto.createHash("sha256").update(fs.readFileSync(fayl)).digest("hex"); } catch { return ""; } };
// → "" (keçir) və ya səbəb. x: xeber.json/video.json; opts.state — state.emn; opts.dir — video.mp4 qovluğu (hash üçün); opts.fayl — video faylı.
function blokSebebi(x, { env = process.env, state = null, dir = "", fayl = "" } = {}) {
  return x ? yoxla(x, oxu(env), state, dir, fayl) : "";
}
function yoxla(x, siyahi, state, dir = "", fayl = "") {
  if (!x || istisnadir(x, siyahi)) return "";
  const { ids, urls } = adlar(x), { items } = siyahi;
  let h = null;
  for (const o of items) {
    const ad = o.link || o.id || "?", niye = o.sebeb ? `, ${String(o.sebeb).slice(0, 80)}` : "";
    if (o.id && ids.has(String(o.id))) return `təhlükəsizlik bloku (${ad}${niye}) — yalnız sahibin açıq istisnası açır`;
    if (o.link && urls.has(String(o.link).replace(/[?#].*$/, "").replace(/\/+$/, ""))) return `təhlükəsizlik bloku (${ad}${niye}) — yalnız sahibin açıq istisnası açır`;
    if (o.hash && (fayl || dir)) { h ??= sha(fayl || path.join(dir, "video.mp4")); if (h && h === String(o.hash)) return `təhlükəsizlik bloku (eyni video faylı, ${ad}${niye}) — yalnız sahibin açıq istisnası açır`; }
  }
  for (const id of ids) { const e = state?.emn?.[id]; if (e) return `təhlükəsizlik rəddi (${id}: ${String(e.sebeb || "").slice(0, 80)}) — avtomatik təkrar yoxdur, yalnız sahibin açıq istisnası açır`; }
  return "";
}
const stateId = (state, id, env) => { const e = state?.emn?.[String(id)]; return e && !istisnaVar({ id }, env) ? e : null; };
// Vəziyyətə qalıcı qeyd: səbəb təhlükəsizlikdirsə (tehlukesizSebeb) state.emn[id].
function qeyd(state, id, sebeb, now = Date.now()) { if (!state || !id) return false; (state.emn ||= {})[String(id)] ||= { t: Math.floor(now / 1000), sebeb: String(sebeb || "").slice(0, 200) }; return true; }
function istisnaTemiz(l) {
  return (Array.isArray(l) ? l : []).filter(o => o && (o.id || o.link) && Number.isFinite(Date.parse(o.tarix || ""))).map(o => ({
    id: String(o.id || "").slice(0, 80), link: String(o.link || "").replace(/[?#].*$/, "").slice(0, 240),
    qeyd: String(o.qeyd || "sahib istisnası").slice(0, 200), tarix: new Date(Date.parse(o.tarix)).toISOString()
  })).filter(o => o.id || o.link).slice(-80);
}
module.exports = { secimUcun, metnXetasi, FAYL, oxu, blokSebebi, istisnaVar, tehlukesizSebeb, stateId, qeyd, adlar, sha, istisnaTemiz, budaqIstisna };
