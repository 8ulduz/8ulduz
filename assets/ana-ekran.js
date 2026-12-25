// «Ana ekrana əlavə et» ipucu: brauzer quraşdırma təklifi verməyəndə (sahib, 2026-11-10: düymə telefonda həmişə görünsün).
// Yalnız düyməyə basanda yüklənir (app.min.js 170 000 bayt büdcəsi). Daxili brauzer (Facebook, Instagram, Android WebView)
// ana ekrana əlavə etmir: əvvəl Safari / Chrome-da açılır. chrome — Android-də Chrome-da açan intent:// ünvanı (app.js appLink kimi).
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const here = globalThis.location;
const chromeOf = (ua, l = here) => l && /Android/.test(ua) ? `intent://${l.host}${l.pathname}${l.search}#Intent;scheme=https;package=com.android.chrome;S.browser_fallback_url=${encodeURIComponent(l.href)};end` : "";
const IN_APP = /FBAN|FBAV|FB_IAB|Instagram|Line\/|; wv\)|GSA\/|Snapchat|TikTok|musical_ly|BytedanceWebview|LinkedInApp|Twitter/;
export function hint(ua, ios, chrome = chromeOf(ua)) {
  const A = "<b>Ana ekrana əlavə et</b>", inApp = IN_APP.test(ua);
  if (ios) return `<p>${inApp ? "Yuxarıdakı <b>⋯</b> → <b>Safari-də aç</b>, sonra " : ""}<b>Paylaş</b> ⬆ → ${A}.</p>`;
  const how = /SamsungBrowser/.test(ua) ? "Aşağıdakı <b>≡</b> menyusu → <b>Səhifəni əlavə et</b> → <b>Ana ekran</b>"
    : /Firefox/.test(ua) ? `Brauzerin <b>⋮</b> menyusu → <b>Quraşdır</b> (və ya ${A})`
    : `Brauzerin <b>⋮</b> menyusu → ${A} (və ya <b>Tətbiqi quraşdır</b>)`;
  if (!inApp) return `<p>${how}.</p>`;
  return `<p>Bu pəncərə tətbiqin daxili brauzeridir, ana ekrana buradan əlavə olunmur.</p>${chrome ? `<p><a class="btn" href="${esc(chrome)}">Chrome-da aç</a></p>` : ""}<p>Chrome-da <b>⋮</b> → ${A}.</p>`;
}

// iPhone/iPad (sahib, 2026-12-25: «Safari-də yol çox qəlizdir»). iOS saytın əvəzinə əlavə etmir, ona görə bələdçi
// Safari-nin düyməsini oxla göstərir və düymələrin adını telefonun öz dilində yazır (iOS-da Azərbaycan dili yoxdur:
// telefon rus, türk və ya ingilis dilində olur). Daxili brauzerdən Safari x-safari-https:// ilə birbaşa açılır (iOS 17+).
const WORDS = {
  en: { share: "Share", add: "Add to Home Screen", ok: "Add", more: "More" },
  ru: { share: "Поделиться", add: "На экран „Домой“", ok: "Добавить", more: "Ещё" },
  tr: { share: "Paylaş", add: "Ana Ekrana Ekle", ok: "Ekle", more: "Daha Fazla" },
  uk: { share: "Поширити", add: "На початковий екран", ok: "Додати", more: "Більше" },
  de: { share: "Teilen", add: "Zum Home-Bildschirm", ok: "Hinzufügen", more: "Mehr" },
};
const SHARE_SVG = '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M12 3v12M7.5 7.5 12 3l4.5 4.5M7 10H5.5A1.5 1.5 0 0 0 4 11.5v8A1.5 1.5 0 0 0 5.5 21h13a1.5 1.5 0 0 0 1.5-1.5v-8A1.5 1.5 0 0 0 18.5 10H17" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const PLUS_SVG = '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><rect x="3.5" y="3.5" width="17" height="17" rx="4" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M12 8v8M8 12h8" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>';
const MORE_SVG = '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><circle cx="5" cy="12" r="2" fill="currentColor"/><circle cx="12" cy="12" r="2" fill="currentColor"/><circle cx="19" cy="12" r="2" fill="currentColor"/></svg>';
const key = (t, svg) => `<span class="ae-k">${svg ? svg + " " : ""}«${esc(t)}»</span>`;

// Hansı brauzer, düymə harada: «arrow» — ox ekranın hansı küncünü göstərir (bottom, bottom-right, top-right, none).
export function iosKind(ua, touchMac = false) {
  const ipad = /iPad/.test(ua) || touchMac;
  if (IN_APP.test(ua)) return { kind: "inapp", arrow: "none" };
  if (/CriOS/.test(ua)) return { kind: "chrome", arrow: "top-right" };
  if (/FxiOS|EdgiOS|OPiOS|YaBrowser|DuckDuckGo/.test(ua)) return { kind: "other", arrow: "none" };
  const v = +(ua.match(/Version\/(\d+)/)?.[1] || 0);
  if (ipad) return { kind: "ipad", arrow: "top-right" };
  return v >= 26 ? { kind: "safari26", arrow: "none" } : { kind: "safari", arrow: "bottom" };
}

export function iosGuide(ua, lang = "en", href = here?.href || "https://8ulduz.az/", touchMac = false) {
  const w = WORDS[String(lang).toLowerCase().slice(0, 2)] || WORDS.en, { kind, arrow } = iosKind(ua, touchMac);
  const fin = `${key(w.add, PLUS_SVG)} seçin, sonra yuxarıda ${key(w.ok)} basın.`;
  const scroll = "Açılan siyahını <b>aşağı sürüşdürün</b>, ";
  const safari = `x-safari-${String(href).replace(/^https?:\/\//, "https://")}`;
  const steps = {
    safari26: [`Ekranın aşağısında ${key(w.share, SHARE_SVG)} düyməsi görünürsə ona basın. Görünmürsə, aşağı sağdakı ${key(w.more, MORE_SVG)} düyməsinə, sonra ${key(w.share, SHARE_SVG)} seçin.`, scroll + fin],
    safari: [`Aşağıdakı ${key(w.share, SHARE_SVG)} düyməsinə basın.`, scroll + fin],
    ipad: [`Yuxarı sağdakı ${key(w.share, SHARE_SVG)} düyməsinə basın.`, scroll + fin],
    chrome: [`Ünvan sətrinin sağındakı ${key(w.share, SHARE_SVG)} düyməsinə basın.`, scroll + fin],
    other: ["Ana ekrana ən asan Safari-dən əlavə olunur.", `Safari-də ${key(w.share, SHARE_SVG)} → ${fin}`],
    inapp: ["Bu pəncərə tətbiqin daxili brauzeridir: ana ekrana buradan əlavə olunmur.", "Aşağıdakı düymə saytı Safari-də açır, orada yenidən «Ana ekrana» basın."],
  }[kind];
  const btn = kind === "inapp" || kind === "other" ? `<a class="btn ae-safari" href="${esc(safari)}">Safari-də aç</a><p class="ae-note">Açılmasa: yuxarıdakı <b>⋯</b> → «Safari-də aç» / «Open in Safari».</p>` : "";
  const html = `<div class="ae-sheet ae-${arrow}" role="dialog" aria-modal="true" aria-label="Ana ekrana əlavə et">` +
    `<button type="button" class="ae-x" aria-label="Bağla">✕</button>` +
    `<p class="ae-h">📲 8ulduz-u ana ekrana əlavə edin</p>` +
    `<ol>${steps.map(s => `<li>${s}</li>`).join("")}</ol>${btn}` +
    `<p class="ae-note">Sonra 8ulduz ana ekranda tətbiq kimi açılacaq.</p></div>` +
    (arrow === "none" ? "" : `<div class="ae-arrow ae-${arrow}" aria-hidden="true">${arrow.startsWith("top") ? `<i>⬆</i><span>${esc(w.share)}</span>` : `<span>${kind === "safari26" ? "⋯" : esc(w.share)}</span><i>⬇</i>`}</div>`);
  return { kind, arrow, html };
}

const CSS = `.ae-wrap{position:fixed;inset:0;z-index:2147483000;background:rgba(0,0,0,.45);-webkit-tap-highlight-color:transparent}
.ae-sheet{position:absolute;left:10px;right:10px;max-width:460px;margin:0 auto;background:var(--card,#1c2c46);color:var(--fg,#d5deeb);border:1px solid var(--border,#3e5370);border-radius:18px;padding:18px 18px 14px;box-shadow:0 12px 40px rgba(0,0,0,.45);font-size:16px;line-height:1.45}
.ae-sheet.ae-bottom,.ae-sheet.ae-bottom-right,.ae-sheet.ae-none{top:max(16px,env(safe-area-inset-top))}
.ae-sheet.ae-top-right{bottom:max(16px,env(safe-area-inset-bottom))}
.ae-h{margin:0 28px 10px 0;font-weight:700;font-size:18px}
.ae-sheet ol{margin:0;padding-left:22px}.ae-sheet li{margin:8px 0}
.ae-k{display:inline-flex;align-items:center;gap:2px;padding:1px 7px;border-radius:8px;background:var(--card2,#263952);font-weight:600;white-space:nowrap;vertical-align:middle}
.ae-k svg{color:var(--primary,#d6bd80)}
.ae-note{margin:10px 0 0;color:var(--muted,#aabbd2);font-size:14px}
.ae-x{position:absolute;top:8px;right:8px;width:36px;height:36px;border:0;border-radius:50%;background:var(--card2,#263952);color:inherit;font-size:16px}
.ae-safari{display:block;margin:14px 0 0;padding:12px;border-radius:12px;background:var(--primary,#d6bd80);color:var(--primary-fg,#15233b);text-align:center;font-weight:700;text-decoration:none}
.ae-arrow{position:absolute;display:flex;flex-direction:column;align-items:center;gap:2px;color:var(--primary,#d6bd80);animation:ae-b 1s ease-in-out infinite}
.ae-arrow i{font-style:normal;font-size:56px;line-height:1;text-shadow:0 2px 10px rgba(0,0,0,.7)}
.ae-arrow span{padding:4px 10px;border-radius:10px;background:var(--primary,#d6bd80);color:var(--primary-fg,#15233b);font-weight:700;font-size:15px;white-space:nowrap}
.ae-arrow.ae-bottom{left:0;right:0;bottom:max(4px,env(safe-area-inset-bottom))}
.ae-arrow.ae-bottom-right{right:8px;bottom:max(4px,env(safe-area-inset-bottom))}
.ae-arrow.ae-top-right{right:8px;top:max(4px,env(safe-area-inset-top))}
.ae-arrow.ae-top-right{animation-name:ae-t}
@media (orientation:landscape){.ae-arrow{display:none}}
@keyframes ae-b{50%{transform:translateY(10px)}}@keyframes ae-t{50%{transform:translateY(-10px)}}
@media (prefers-reduced-motion:reduce){.ae-arrow{animation:none}}`;

// Bələdçini açır; ✕, kənara basmaq və ya Esc bağlayır. Açıq qalır ki, oxucu Safari-nin düyməsinə basarkən addımları görsün.
export function openIOS(ua, lang, doc = document, touchMac = false) {
  doc.querySelector(".ae-wrap")?.remove();
  if (!doc.getElementById("ae-css")) { const st = doc.createElement("style"); st.id = "ae-css"; st.textContent = CSS; doc.head.append(st); }
  const g = iosGuide(ua, lang, doc.location?.href, touchMac), wrap = doc.createElement("div");
  wrap.className = "ae-wrap";
  wrap.innerHTML = g.html;
  const close = () => { wrap.remove(); doc.removeEventListener("keydown", onKey); };
  const onKey = e => { if (e.key === "Escape") close(); };
  wrap.addEventListener("click", e => { if (e.target === wrap || e.target.closest(".ae-x")) close(); });
  doc.addEventListener("keydown", onKey);
  doc.body.append(wrap);
  wrap.querySelector(".ae-x")?.focus?.();
  return g;
}

// app.js installApp: iPhone/iPad-da tam bələdçi, qalanlarda düymənin yanında qısa ipucu. iPadOS özünü Mac kimi təqdim edir.
export function show(btn, showPop, nav = navigator, doc = document) {
  const ua = nav.userAgent || "", touchMac = nav.platform === "MacIntel" && nav.maxTouchPoints > 1;
  if (/iPhone|iPad|iPod/.test(ua) || touchMac) return openIOS(ua, nav.language, doc, touchMac);
  return showPop(btn, hint(ua, false));
}
