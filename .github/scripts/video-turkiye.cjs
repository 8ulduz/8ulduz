// Türkiyə payı (sahib, 2026-12-01: «Türkiyə haqqında gündə 1 maks. 2 video bəsdir»; koordinator: düsturda Türkiyə payı, bütün yollar —
// dünya, X, kanal, hesab, xəbər). Video «Türkiyə haqqında»dırmı — deterministik, qaydalar və siyahılar .github/video-turkiye.json-dadır:
//   1) başlıqda/mətndə Türkiyə, onun şəhər və bölgə adı, Türkiyə rəsmisi, türk klubu → bəli;
//   2) mənbə Türkiyə mediası (sayt) və ya hesabı (X, Instagram) → bəli, mətndə başqa ölkə/mövzu adı yoxdursa (TRT-nin Ukrayna xəbəri yox);
//   3) türkcə danışıq xarici xəbərdə əlavə əlamətdir. Maarifləndirici və mövzulu X kliplərində dil ölkəni göstərmir.
//   istisna: Azərbaycan–Türkiyə ikitərəfli xəbəri (Azərbaycan, Bakı, azərbaycanlı, Azərbaycan rəsmisi; məs. Azərbaycan rəsmisinin Türkiyə
//   səfəri) — Azərbaycan xəbəridir, paya düşmür.
// Pay (sosial-video.cjs turkiyeRedd): Bakı günü ərzində VIDEO_TURKIYE_GUNDE (2) video; ikincisi yalnız qaynar və ya çox güclü hadisə
// (VIDEO_TURKIYE_ADI (1) — adi halda). Hədd dolanda Türkiyə namizədi atılır, yer başqa növə gedir.
"use strict";
const fs = require("fs"), path = require("path");

const FAYL = path.join(__dirname, "..", "video-turkiye.json");
let cache = null;
function data(file = FAYL) {
  if (cache && cache.file === file) return cache;
  const j = JSON.parse(fs.readFileSync(file, "utf8"));
  const re = s => new RegExp(`(?<![\\p{L}\\p{N}])(?:${s})`, "iu");
  cache = { file, yer: re(j.yer), diger: re(j.diger), az: re(j.az), menbe: new Set(j.menbe.map(d => d.toLowerCase())), hesab: new Set(j.hesab.map(h => h.toLowerCase())) };
  return cache;
}
// Türk dilinin I/İ hərfləri: kiçik hərflə müqayisə üçün.
const kicik = s => String(s || "").replace(/İ/g, "i").replace(/I/g, "ı").toLowerCase();
const host = u => { try { return new URL(u).hostname.replace(/^www\./, "").toLowerCase(); } catch { return ""; } };
// Mənbənin hesabı: X (sourceUrl x.com/<hesab>), Instagram/Telegram kanalı (esli.hesab), krediti (@hesab).
function hesabOf(x) {
  const u = String(x?.sourceUrl || x?.menbeVideo?.sehife || "");
  const m = u.match(/^https:\/\/(?:x|twitter)\.com\/([A-Za-z0-9_]{1,20})\//) || u.match(/^https:\/\/(?:www\.)?instagram\.com\/([A-Za-z0-9_.]{1,30})\/?$/);
  return (m?.[1] || x?.esli?.hesab || String(x?.menbeVideo?.kredit || "").match(/@([A-Za-z0-9_.]{1,30})/)?.[1] || "").toLowerCase();
}
function turkMenbe(x, D = data()) {
  const h = host(x?.sourceUrl || x?.link);
  if (h && [...D.menbe].some(d => h === d || h.endsWith(`.${d}`))) return h;
  const a = hesabOf(x);
  return a && D.hesab.has(a) ? `@${a}` : "";
}
const movzuluX = m => ["maraqli", "elm", "texnika", "yemek", "kino"].includes(m);
// → { tr: true/false, sebeb }. dil: danışığın dili (bilinirsə).
function turkiyeHaqqinda(x, { dil = "", D = data() } = {}) {
  if (!x) return { tr: false, sebeb: "" };
  const metn = kicik([x.title, x.summary, x.izah, x.text].filter(Boolean).join(" "));
  if (D.az.test(metn)) return { tr: false, sebeb: "Azərbaycan xəbəri (ikitərəfli də)" };
  const yer = metn.match(D.yer);
  if (yer) return { tr: true, sebeb: `mətndə «${yer[0]}»` };
  // Türkcə danışıq yalnız xarici yolda (dünya, X, hesab): Whisper azərbaycanca danışığı tez-tez «tr» tanıyır — 7 günün ölçüsündə yerli kanal və
  // xəbər videolarının 7-si yalnız buna görə tutulurdu (metro, Xızı, Qaradağ…).
  const diger = D.diger.test(metn), menbe = turkMenbe(x, D), xarici = ["dunya", "x", "hesab"].includes(String(x.tur || ""));
  const turkce = xarici && [dil, x.yazi_dil, x.tercume?.dil].some(d => String(d || "").toLowerCase() === "tr");
  if (!diger && menbe) return { tr: true, sebeb: `Türkiyə mənbəsi (${menbe})` };
  if (!diger && turkce && !(x.tur === "x" && movzuluX(x.movzu))) return { tr: true, sebeb: "türkcə danışıq" };
  return { tr: false, sebeb: "" };
}

module.exports = { FAYL, data, kicik, hesabOf, turkMenbe, turkiyeHaqqinda, movzuluX };
