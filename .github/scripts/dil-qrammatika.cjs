// Azərbaycan dili qrammatikası: hal şəkilçisi (yönlük) yoxlaması və düzəlişi (sahib, 2026-12-08: Şanlıurfa/bpthaber —
// «xəstəxanaya çatdırıb» əvəzinə «xəstəxana çatdırıb»). Deterministik qayda: hərəkət bildirən feildən (çatdırmaq, aparmaq,
// göndərmək, getmək, gəlmək, yollanmaq, yola düşmək) əvvəl gələn istiqamət ismi (xəstəxana, məktəb, ev, hava limanı …) yönlük
// şəkilçisi almalıdır. Gemini düzəliş keçidi (qrammatikaDuzelt) varsa o da çağırılır, amma onun dəyişikliyi yalnız bu qayda ilə
// yoxlanılıb qəbul olunur (sözlər dəyişmir, yalnız şəkilçi).
"use strict";

const YER = ["xəstəxana", "məktəb", "ev", "klinika", "polis", "məhkəmə", "hava limanı", "vağzal", "aeroport", "universitet", "bağça",
  "idarə", "nazirlik", "həbsxana", "cəbhə", "meydan", "stadion", "ölkə", "şəhər", "kənd", "rayon", "bazar", "iş", "təcili yardım"];
const FEIL = "(?:çatdır\\p{L}*|apar\\p{L}*|göndər\\p{L}*|get\\p{L}*|gəl\\p{L}*|yollan\\p{L}*|yola\\s+düş\\p{L}*|köçür\\p{L}*)";
const SAIT = "aıoueiöüə";
const sonSait = w => [...w.toLocaleLowerCase("az")].reverse().find(c => SAIT.includes(c)) || "a";
const qalin = w => "aıou".includes(sonSait(w));
// Yönlük: saitlə bitən → -ya/-yə, samitlə bitən → -a/-ə.
function yonluk(w) {
  const son = w.slice(-1).toLocaleLowerCase("az"), sait = SAIT.includes(son);
  return w + (sait ? (qalin(w) ? "ya" : "yə") : (qalin(w) ? "a" : "ə"));
}
const qac = s => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const YER_RE = new RegExp(`(?<![\\p{L}])(${YER.map(qac).sort((a, b) => b.length - a.length).join("|")})(\\s+(?:${FEIL}))(?![\\p{L}])`, "giu");

// { text, duzelis: [{evvel, sonra}] }
function halDuzelt(text) {
  const duzelis = [];
  const t = String(text ?? "").replace(YER_RE, (m, yer, feil) => {
    const yeni = yonluk(yer) + feil;
    duzelis.push({ evvel: m.trim(), sonra: yeni.trim() });
    return yeni;
  });
  return { text: t, duzelis };
}

// ---- Gemini korrektoru (sahib 2026-12-08): ciddi prompt + yoxlama; yoxlamadan keçməsə qayda düzəlişi qalır ----
const PROMPT = `Sən Azərbaycan dili korrektorusan. Aşağıdakı qısa xəbər mətnlərində YALNIZ qrammatik səhvləri düzəlt: hal şəkilçiləri (yönlük -a/-ə/-ya/-yə, təsirlik, yerlik, çıxışlıq), mənsubiyyət və feil şəkilçiləri. Məsələn «xəstəxana çatdırıb» → «xəstəxanaya çatdırıb».
QAYDALAR: heç bir sözü başqa sözlə əvəz etmə, söz əlavə etmə, söz silmə, sıranı dəyişmə, mənanı və faktları (ad, rəqəm, yer) dəyişmə; yalnız söz sonu şəkilçisini düzəlt. Mətn artıq düzgündürsə eynisini qaytar. Qısaltma, «…», nöqtə əlavə etmə.
Cavab yalnız JSON: {"title":"...","qisa":"...","text":"..."} — açarlar yalnız aşağıda verilənlər qədərdir.
GİRİŞ:
`;
const sozler = t => String(t ?? "").trim().split(/\s+/).filter(Boolean);
const kok = w => w.toLocaleLowerCase("az").replace(/[^\p{L}\p{N}]/gu, "");
// Yoxlama: eyni söz sayı, hər sözün kökü (ilk ≥ max(3, uzunluq-4) hərf) eyni, durğu işarələri sayı eyni, «…» yoxdur, uzunluq ±12%.
function eynidirYalnizSekilce(evvel, sonra) {
  const a = sozler(evvel), b = sozler(sonra);
  if (!a.length || a.length !== b.length || /…|\.\.\./.test(sonra) !== /…|\.\.\./.test(evvel)) return false;
  if (Math.abs(String(sonra).length - String(evvel).length) > Math.max(6, String(evvel).length * 0.12)) return false;
  for (let i = 0; i < a.length; i++) {
    const x = kok(a[i]), y = kok(b[i]);
    if (x === y) continue;
    const n = Math.max(3, Math.min(x.length, y.length) - 4);
    if (x.slice(0, n) !== y.slice(0, n)) return false;
    if (/\d/.test(a[i]) || /\d/.test(b[i])) return false;
    if (/^\p{Lu}/u.test(a[i]) !== /^\p{Lu}/u.test(b[i])) return false;
  }
  return true;
}
// obj: { title, qisa, text } (mövcud olanlar). gemini: async prompt → xam cavab (JSON mətni) və ya null. Hər sahə ayrıca yoxlanır.
// → { obj (düzəldilmiş), duzelis: [{sahe, evvel, sonra, yol}] }
async function duzelt(obj, { gemini = null, log = () => {} } = {}) {
  const out = { ...obj }, duzelis = [];
  for (const k of Object.keys(obj)) {
    if (typeof obj[k] !== "string" || !obj[k]) continue;
    const r = halDuzelt(obj[k]);
    if (r.text !== obj[k]) { out[k] = r.text; for (const z of r.duzelis) duzelis.push({ sahe: k, evvel: z.evvel, sonra: z.sonra, yol: "qayda" }); }
  }
  if (typeof gemini === "function") {
    const giris = {}; for (const k of Object.keys(out)) if (typeof out[k] === "string" && out[k]) giris[k] = out[k];
    let j = null;
    try {
      const raw = await gemini(PROMPT + JSON.stringify(giris));
      if (raw != null) j = JSON.parse(String(raw).replace(/^```(?:json)?\s*|\s*```$/g, ""));
    } catch (e) { log(`video: qrammatika — Gemini korrektoru alınmadı (${String(e?.message || e).slice(0, 80)}); qayda düzəlişi qalır`); }
    for (const k of Object.keys(giris)) {
      const y = typeof j?.[k] === "string" ? j[k].trim() : "";
      if (!y || y === giris[k]) continue;
      if (eynidirYalnizSekilce(giris[k], y)) { duzelis.push({ sahe: k, evvel: giris[k], sonra: y, yol: "Gemini" }); out[k] = y; }
      else log(`video: qrammatika — Gemini düzəlişi rədd edildi (${k}: söz/məna dəyişir) — qayda düzəlişi qalır`);
    }
  }
  return { obj: out, duzelis };
}

// Canlı Gemini çağırışı (açar yoxdursa null → yalnız qayda düzəlişi). VIDEO_QRAMMATIKA_GEMINI=0 söndürür.
function geminiOf({ env = process.env, fetch: f = globalThis.fetch, log = () => {} } = {}) {
  if (!env.GEMINI_API_KEY || env.VIDEO_QRAMMATIKA_GEMINI === "0") return null;
  return prompt => require("./video-ssenari.cjs").gemini(prompt, env.GEMINI_API_KEY, f, log, env);
}

module.exports = { geminiOf, halDuzelt, yonluk, YER, duzelt, eynidirYalnizSekilce, PROMPT };
