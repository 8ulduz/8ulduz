// Təcili xəbər videosu (sahib, 2026-12-09: «Verilmə vaxtının önəmli olduğu xəbər videolarını ilk çıxandan 1-5 dəqiqədə vermək lazımdır»).
// Ayrıca iş yoxdur: isti iş (sosial-video.cjs istiOptions — ffmpeg, səs və dinləmə modelləri qurulmuş runner, seçən + gözləyən zənciri)
// VIDEO_ISTI_ADDIM_S (30) saniyədən bir lenti (canlı lent dəqiqəlik), Telegram (30–120 s) və Instagram (150 s) kanallarını oxuyur. TECILI=1
// olanda isti iş fasilədə də dayanmır (gecə və 24 saatlıq hədd qalır) və hər yoxlamada əvvəl təcili namizəd axtarılır:
//   — mənbədə TECILI_YAS_DEQ (15) dəqiqədən təzə və
//   — başlıqda/mətndə təcili xəbər sözü (partlayış, yanğın, zəlzələ, qəza, həlak …) və ya qısa müddətdə çox mənbə (TECILI_MENBE, 5 sayt; rəsmi tədbir sayılmır) və ya
//     kanal paylaşımında sürətli baxış (TECILI_BAXIS_DEQ, dəqiqədə 300).
// Təcili namizəd videolar arası fasiləni, saatın hədəfini (düstur), Türkiyə payını, sahibin növbəsini, Facebook arasını, YouTube və TikTok
// ritmini gözləmir. Qalır: bütün təhlükəsizlik qapıları (çılpaqlıq/uşaq, qan/meyit, siyasi qırmızı xətt), sahibin sildiyi videolar
// (video-silinib.json), köhnə hadisə (VIDEO_KOHNE_DEQ), hadisə təkrarı, gecə və 24 saatlıq hədlər. Montaj tək keçidli superfast ilədir.
"use strict";
const clean = s => String(s ?? "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
const num = (v, d) => { const n = Number(v); return v === undefined || v === null || v === "" || !Number.isFinite(n) ? d : n; };

function options(env = process.env) {
  return { on: env.TECILI === "1", yas: num(env.TECILI_YAS_DEQ, 15), menbe: Math.max(2, num(env.TECILI_MENBE, 5)), baxis: num(env.TECILI_BAXIS_DEQ, 300) };
}
// Təcili xəbər sözləri (kök; söz başında). Rəsmi tədbir, idman nəticəsi, hava proqnozu bura düşmür.
// Ölçü (data/news.json, 799 Azərbaycan dilli xəbər): ilk siyahı 18,8% tuturdu — «hücumçu», «qol vurub», tıxac, saxlanılma, rəsmi
// xəbərin 3 saytı; bunlar çıxarıldı.
const SOZ = /(?<!\p{L})(son dəqiqə|təcili|partla|yanğın|yandı|yanır|alovlan|zəlzələ|qəza|toqquş|aşıb|aşdı|çökdü|çöküb|uçqun|daşqın|su basdı|su basıb|həlak|ölüb|ölən|öldü|öldürül|yaralan|xəsarət|atışma|atəş aç|güllələn|bıçaqla|girov|terror|hücum(?!ç)|zərbə endir|vurulub|qəzaya uğra|itkin düş|təxliyə|evakua|qaz sızma|zəhərlən)/iu;
// Rəsmi tədbir (çox sayt eyni anda verir, amma təcili deyil).
const RESMI = /(?<!\p{L})(prezident|təbrik|sərəncam|təltif|qəbul edib|qəbul etdi|görüşüb|görüşdü|səfər|iclas|bəyanat|açıqlama|müsahibə|forum|sammit|konfrans)/iu;
const sozu = s => (clean(s).toLocaleLowerCase("az").match(SOZ) || [])[1] || "";
const yasDeq = (at, now) => (Number.isFinite(at) ? (now - at) / 60e3 : Infinity);
// Lent xəbəri (sayt) təcilidirmi → səbəb və ya "".
function meqale(a, now, o = options()) {
  const at = Date.parse(a?.publishedAt || ""), yas = yasDeq(at, now);
  if (!(yas >= -2 && yas <= o.yas)) return "";
  const s = sozu(a.title);   // yalnız başlıq: xülasədəki söz («kiçik qəzalara» — bürclər) tutmasın
  if (s) return `«${s}» — mənbədə ${Math.max(0, Math.round(yas))} dəq əvvəl`;
  const menbe = new Set([a.source, ...(Array.isArray(a.alts) ? a.alts : []).filter(z => yasDeq(Date.parse(z?.publishedAt || "") || at, now) <= o.yas).map(z => z?.source)].filter(Boolean));
  return menbe.size >= o.menbe && !RESMI.test(clean(a.title)) ? `${menbe.size} sayt ${o.yas} dəqiqədə — mənbədə ${Math.max(0, Math.round(yas))} dəq əvvəl` : "";
}
// Kanal paylaşımı (video-kanal.cjs namizədi: at, metn, baxis) təcilidirmi → səbəb və ya "".
function kanal(c, now, o = options()) {
  const yas = yasDeq(Number(c?.at), now);
  if (!(yas >= -2 && yas <= o.yas)) return "";
  const s = sozu(String(c.metn || c.esli || "").split("\n").find(l => clean(l)) || "");   // paylaşımın ilk sətri (başlığı)
  if (s) return `«${s}» — mənbədə ${Math.max(0, Math.round(yas))} dəq əvvəl`;
  const suret = Number(c.baxis) / Math.max(1, yas);
  return o.baxis > 0 && suret >= o.baxis ? `dəqiqədə ${Math.round(suret)} baxış — mənbədə ${Math.max(0, Math.round(yas))} dəq əvvəl` : "";
}
module.exports = { options, meqale, kanal, sozu, SOZ };
