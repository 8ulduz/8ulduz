// Xəbərin mətni (sahib, 2026-12-25: «paylaşılmış linklə bizim saytda açılan xəbər haqqında məlumat daha çox olsun», «mənbədən copy paste»).
// Tənbəl modul: yalnız xəbər səhifəsi açılanda yüklənir (app.js articleView), ilk ekranı gözlətmir. Mətn mənbənin yazısının əvvəlidir, olduğu
// kimi; .github/scripts/metn.cjs götürür, «metn» budağındadır (<id-nin ilk iki hex rəqəmi>.json), aparıcı da onu oxuyur. Mətn yoxdursa
// lentdəki xülasə göstərilir, o da yoxdursa və ya başlığın təkrarıdırsa heç nə. Yer app.css-də saxlanır (.mt:empty): mətn gələnə qədər
// aşağıdakı hissə görünmür, ona görə mətn gələndə səhifə sıçramır; 1,2 saniyəyə gəlməsə aşağısı onsuz da açılır.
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
// Azyaşlının (18 yaşdan kiçik) ölümü, xəsarəti və ya cinayət işi: mənbə onun adını yaza bilər (Media haqqında Qanun 15.1.5), ona görə belə
// xəbərdə mənbənin mətni göstərilmir. Bütöv mövzu saxlanır, ad axtarılmır: adın yazılışı çoxdur (2026-12-25: ad axtaran qapıdan 20 yazılış
// keçirdi), belə xəbər isə azdır (lentdə 788-dən 4). metn.cjs də bu funksiya ilə yoxlayır.
const USAQ = /(^|[^\p{L}\p{N}])(uşa[qğ]|azyaşlı|körpə|yeniyetmə|şagird|məktəbli|qızcığaz|çağa(?!\p{L})|yetkinlik yaşına çat|(1[0-7]|[1-9])[ -]?(yaşlı|yaşında|yaşlarında|yaşı|aylıq)|(1[01]|[1-9])-c[iıuü] sini?f)|20(09|[1-9]\d)-c[iıuü] il(də|in)?( \p{L}+)? (təvəllüd|anadan ol|doğul)/u;
const HADISE = /(^|[^\p{L}])(öl(üb|dü|ən|üm|ür|müş)|həlak|boğul|batıb|dünyasını dəyiş|həyatını(n)? it|həyatdan köç|meyit|cəsəd|vəfat|can ver|zorakı|zorlan(ıb|m)|zorlayıb|təcavüz|istismar(?!a (ver|burax))|döyül|döyüb|bıçaq|güllə|xəsarət|yaralan|zədələn|zəhərlən|qəza(?!lı| vəziyyət)|vurul|(maşın|avtomobil|qatar)[^.]{0,40} vur|yıxıl|yanğın|yanıb|yanaraq|itkin|itib|yoxa çıx|tapılmır|intihar|narkotik|cinayət|məhkəmə|saxlanılıb|şübhəli|həbs|qaçırıl|dəfn|qətl|qarət|oğurl|partlayış|faciə)/u;
export function usaqHadise(...m) { const k = m.map(x => String(x ?? "").replace(/<[^>]*>|\s+/g, " ")).join(". ").toLocaleLowerCase("az"); return USAQ.test(k) && HADISE.test(k); }
// Mənbənin xülasəsi başlıqdan artıq bir şey deyirmi: başlıqda olmayan azı 6 söz.
export function xulase(a) {
  const x = duz(a.summary), b = new Set(soz(duz(a.title)));
  return soz(x).filter(w => !b.has(w)).length >= 6 ? x : "";
}
export function html(a, d, qadagan = () => false) {
  const oz = d?.m && !qadagan({ ...a, summary: d.m }) ? d.m : "", m = oz || xulase(a);
  if (!m || usaqHadise(a.title, m)) return BOS;
  return `<section lang="${esc(a.lang || "az")}"><h2>Xəbərin məzmunu</h2>${(oz ? abzas(m) : [m]).map(p => `<p>${esc(p)}</p>`).join("")}<small>Mənbə: ${esc(oz ? d.s : a.source)}</small></section>`;
}
// S.mt(a): xəbərin mətn hissəsi (articleView çağırır). render: səhifəni yenidən çəkən funksiya; qadagan: saytın mənbə qaydası (policyViolation) — göstəriləndə də yoxlanır.
export function start(S, render, qadagan) {
  if (S.mt) return;
  const hazir = new Map(), efir = new Map();
  document.addEventListener?.("click", async e => {
    const btn = e.target.closest?.("[data-efir]");
    if (!btn || btn.disabled || btn.dataset.efir !== S.art?.id) return;
    const a = S.art, url = efir.get(a.id);
    if (!url || qadagan(a)) return;
    const pic = btn.closest("article")?.querySelector(".img img,.xv img");
    const pictures = [...new Set([pic?.currentSrc || pic?.src, a.imageUrl, ...(a.alts || []).map(b => b.imageUrl)]
      .filter(s => typeof s === "string" && /^https:\/\//i.test(s)))].slice(0, 4);
    btn.disabled = true;
    try {
      const { openStudio } = await import("./studiya.js");
      if (!btn.isConnected || S.art?.id !== a.id) return;
      S.dinle?.then(p => p.stop()).catch(() => {});
      await openStudio(a, url, pictures);
    } catch { btn.textContent = "Yenidən sına"; }
    finally { btn.disabled = false; }
  });
  const yukle = async a => {
    let d = null;
    try {
      const r = await fetch(YER + a.id.slice(0, 2) + ".json", { signal: AbortSignal.timeout(4000) });
      if (r.ok) d = (await r.json())[a.id];
    } catch {}
    const body = html(a, d, qadagan);
    const summary = d?.m || d?.x;
    const ready = summary && (d.m || d.x === String(a.summary || "").replace(/\s+/g, " ").trim().replace(/<[^>]*>/g, " "))
      && /^[a-f0-9]{16}-\d{13}\.json$/.test(d.efir) && d.efir.startsWith(a.id + "-")
      && !usaqHadise(a.title, summary) && !qadagan({ ...a, summary, source: d.s, sourceUrl: d.u });
    if (ready) efir.set(a.id, YER + "studiya/" + d.efir);
    const button = ready ? `<button type="button" class="btn" data-efir="${a.id}">▶ Videoxəbərə bax</button>` : "";
    hazir.set(a.id, button + body);
    if (document.querySelector(".mt")) render();
  };
  S.mt = a => {
    if (!hazir.has(a.id)) {
      hazir.set(a.id, "");
      if (/^[0-9a-f]{16}$/.test(a.id) && (a.source !== "8ULDUZ" || a.xv || a.imageUrl)) yukle(a); else hazir.set(a.id, html(a, null, qadagan));
    }
    return hazir.get(a.id);
  };
  render();
}
