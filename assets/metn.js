// Xəbərin öz sözümüzlə qısa mətni (sahib, 2026-12-25: «paylaşılmış linklə bizim saytda açılan xəbər haqqında məlumat daha çox olsun»).
// Tənbəl modul: yalnız xəbər səhifəsi açılanda yüklənir (app.js articleView), ilk ekranı gözlətmir. Mətnləri .github/scripts/metn.cjs yazır,
// «metn» budağındadır (<id-nin ilk iki hex rəqəmi>.json, ~5 KB); aparıcı da həmin mətni oxuyur. Mətn yoxdursa mənbənin xülasəsi göstərilir,
// o da yoxdursa və ya başlığın təkrarıdırsa heç nə. Yer app.css-də saxlanır (.mt:empty): mətn gələnə qədər aşağıdakı hissə görünmür,
// ona görə mətn gələndə səhifə sıçramır; 1,2 saniyəyə gəlməsə aşağısı onsuz da açılır.
const YER = "https://raw.githubusercontent.com/8ulduz/8ulduz/metn/";
const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const duz = s => { const t = document.createElement("textarea"); t.innerHTML = String(s ?? "").replace(/<[^>]*>/g, " "); return t.value.replace(/\s+/g, " ").trim(); };
const soz = s => s.toLocaleLowerCase("az").match(/[\p{L}\p{N}]+/gu) || [];
const BOS = "<i hidden></i>";

// Oxunaqlı abzas: iki-üç cümlə.
export function abzas(m) {
  const c = m.split(/(?<=[.!?…])\s+(?=[\p{Lu}\d«"])/u), out = [], n = c.length > 3 ? Math.ceil(c.length / Math.round(c.length / 2.5)) : c.length;
  for (let i = 0; i < c.length; i += n) out.push(c.slice(i, i + n).join(" "));
  return out;
}
// Azyaşlının ölümü, xəsarəti və ya cinayət işi: mənbənin xülasəsində adı ola bilər (Media haqqında Qanun 15.1.5) — xülasə göstərilmir. Öz
// mətnimiz adsız yazılır (metn.cjs azyasliAd).
const USAQ = /(^|[^\p{L}\p{N}])(uşa[qğ]|azyaşlı|körpə|yeniyetmə|şagird|məktəbli|qızcığaz|(1[0-7]|[1-9])[ -]?(yaşlı|yaşında|aylıq))/u;
const ZERER = /(^|[^\p{L}])(öl[düəm]|həlak|boğul|dünyasını dəyiş|meyit|cəsəd|vəfat|can ver|zorakı|zorla|təcavüz|istismar|döy[üm]|bıçaq|güllə|xəsarət|yaralan|zəhərlən|qəza|vurul|yıxıl|yan[ğı]|itkin|itib|yoxa çıx|xəstə|hücum|intihar|narkotik|cinayət|məhkəmə|saxlanıl|şübhəli|həbs|qaçırıl|dəfn)/u;
// Mənbənin xülasəsi başlıqdan artıq bir şey deyirmi: başlıqda olmayan azı 6 söz.
export function xulase(a) {
  const x = duz(a.summary), b = new Set(soz(duz(a.title))), k = `${duz(a.title)} ${x}`.toLocaleLowerCase("az");
  if (USAQ.test(k) && ZERER.test(k)) return "";
  return soz(x).filter(w => !b.has(w)).length >= 6 ? x : "";
}
export function html(a, d, qadagan = () => false) {
  const oz = d?.m && !qadagan({ ...a, summary: d.m }) ? d.m : "", m = oz || xulase(a);
  if (!m) return BOS;
  const son = oz ? `Mənbə: ${esc(d.s)}${d.n > 1 ? ` və daha ${d.n - 1} mənbə` : ""}` : `Mənbə: ${esc(a.source)}`;
  return `<section lang="${esc(a.lang || "az")}"><h2>Xəbərin məzmunu</h2>${(oz ? abzas(m) : [m]).map(p => `<p>${esc(p)}</p>`).join("")}<small>${son}</small></section>`;
}
// S.mt(a): xəbərin mətn hissəsi (articleView çağırır). render: səhifəni yenidən çəkən funksiya; qadagan: saytın mənbə qaydası (policyViolation) — göstəriləndə də yoxlanır.
export function start(S, render, qadagan) {
  if (S.mt) return;
  const hazir = new Map();
  const yukle = async a => {
    let d = null;
    try {
      const r = await fetch(YER + a.id.slice(0, 2) + ".json", { signal: AbortSignal.timeout(4000) });
      if (r.ok) d = (await r.json())[a.id];
    } catch {}
    hazir.set(a.id, html(a, d, qadagan));
    if (document.querySelector(".mt")) render();
  };
  S.mt = a => {
    if (!hazir.has(a.id)) {
      hazir.set(a.id, "");
      if (/^[0-9a-f]{16}$/.test(a.id) && a.source !== "8ULDUZ") yukle(a); else hazir.set(a.id, html(a, null, qadagan));
    }
    return hazir.get(a.id);
  };
  render();
}
