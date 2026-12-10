// Zuğulba Xronikası pəncərəsi (sahib 2026-12-10: «videolentə bax sətirinin yerinə zuğulba xronikasını keçirt»; «Zuğulbanı açandan sonra
// ikinci dəfə geriyə basanda səhvən saytdan çıxır. Əslində pəncərə bağlanmalıdır»). Tənbəl modul: yalnız «Zuğulba Xronikası» düyməsinə
// basanda yüklənir. Pəncərə açılanda tarixçəyə bir addım qoyulur: telefonun «geri» düyməsi pəncərəni bağlayır, saytdan çıxarmır.
// Pəncərənin içindəki saytdaxili keçid (Hamısı →, bölmə) əvvəl keçidi edir, sonra pəncərə bağlanır — addım geri alınmır.
const CSS = "dialog.zg{width:min(720px,100vw);max-width:100vw;height:100dvh;max-height:100dvh;margin:0 auto;padding:0;border:0;background:var(--bg);color:var(--fg)}"
  + "dialog.zg::backdrop{background:#0008}.zg-h{position:sticky;top:0;z-index:2;display:flex;align-items:center;gap:10px;padding:10px 14px;"
  + "background:linear-gradient(#ffe39a,#f0bd45);color:#3b2a00;font-size:18px;font-weight:800;text-transform:uppercase}.zg-h b{flex:1}"
  + ".zg-h button{width:40px;height:40px;border:0;border-radius:50%;background:#0000001f;color:inherit;font-size:26px;line-height:1;cursor:pointer}"
  + ".zg-b{padding:10px 12px 24px}.zg-b .prez{margin:0;border:0;box-shadow:none}.zg-b .prez-lent{max-height:none;overflow:visible;height:auto}"
  + ".zg-b .prez-pause{display:none}";
let styled = false;

export function open(html) {
  const doc = globalThis.document;
  if (!doc) return null;
  if (!styled) { styled = true; const st = doc.createElement("style"); st.textContent = CSS; doc.head.append(st); }
  doc.querySelector("dialog.zg")?.remove();
  const dlg = doc.createElement("dialog");
  dlg.className = "zg";
  dlg.setAttribute("aria-label", "Zuğulba Xronikası");
  dlg.innerHTML = `<div class="zg-h"><b>★ Zuğulba Xronikası</b><button type="button" data-zg-x aria-label="Bağla">×</button></div><div class="zg-b">${html}</div>`;
  // Gec yüklənən şəkillər (data-src) pəncərədə dərhal (brauzerin öz lazy-si ilə).
  dlg.querySelectorAll("img[data-src]").forEach(img => { img.src = img.dataset.src; img.removeAttribute("data-src"); });
  doc.body.append(dlg);
  history.pushState({ zg: 1 }, "", location.href);
  const onPop = () => dlg.open && dlg.close();
  addEventListener("popstate", onPop);
  dlg.addEventListener("click", e => {
    if (e.target === dlg || e.target.closest("[data-zg-x]")) { dlg.close(); return; }
    const a = e.target.closest("a[href]");
    // Saytdaxili keçid: app.js-in keçid tutucusu ünvanı artıq dəyişib (yeni addım) — pəncərə sadəcə bağlanır.
    if (a && a.target !== "_blank") setTimeout(() => dlg.open && dlg.close());
  });
  dlg.addEventListener("close", () => {
    removeEventListener("popstate", onPop);
    dlg.remove();
    if (history.state?.zg) history.back(); // × ilə bağlananda pəncərənin addımı geri alınır («geri» bir dəfə boşa getməsin)
  });
  dlg.showModal();
  return dlg;
}
