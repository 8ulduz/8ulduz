// index.html-in sabit qabığı — testlər üçün köməkçi (2026-11-29).
// Bot index.html-in üç blokunu hər 10 dəqiqədən bir canlı məlumatla yenidən yazır (.github/scripts/prerender.cjs): hazır ilk ekran
// (#view), yuxarı zolaq (#topbar) və valyuta zolağı (#mk). Onların içində xəbər başlığı, mənbə adı və şəkil ünvanı olur — yəni
// istənilən adi söz. «index.html-də X sözü yoxdur» kimi yoxlama bütün faylda aparılanda xəbərdən asılı düşür (2026-11-29: ilk
// ekranda «…oyunları…» başlığı olanda oyunlar testi bütün PR-ları qırmızı etdi).
// Qayda: adi söz yalnız qabiq()-da axtarılır; kod istinadı (fayl adı, teq) bütün faylda — istinad() bunu birləşdirir.
const P = require("../.github/scripts/prerender.cjs");

// Botun yazdığı üç blokun içi çıxarılır (blokların öz teqləri qalır). Kəsim prerender.cjs-in öz ifadələri ilədir: bot nəyi
// yazırsa, burada məhz o çıxır.
const qabiq = html => String(html).replace(P.VIEW_RE, "$1$3").replace(P.TOPBAR_RE, "$1$3").replace(P.MARKETS_RE, "$1$2$4");

// Səhifə modulu «bilirmi»: modulun faylı (ad.js / ad.css) hər yerdə, adın özü isə yalnız sabit qabıqda axtarılır.
const istinad = (html, ad) => new RegExp(ad.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\\.(?:js|css)\\b").test(html) || qabiq(html).includes(ad);

module.exports = { qabiq, istinad };
