// Bölmələrin rəngi və alt bölmələri (sahib 2026-12-10, video: «bölmələri seçəndə fərqli rəng olsun və altbölmələr çıxsın videodakı kimi.
// Xəbərlərin həmin bölmələr üzrə toplananda düzgün qruplaşdırılması təmin edilsin»; «bölmələri basanda valyuta cərgəsinin üstü örtülsün»).
// Tənbəl modul: yalnız bölmə səhifəsində, xəbərlərdən sonra yüklənir (app.js renderView → afterNews), ilk açılışa düşmür.
// - Rəng: <html data-bolme="<bölmə>">-ə görə; başlıqda zolaq, seçilmiş bölmə, bölmənin adı və seçilmiş alt bölmə həmin rəngdədir.
//   Valyuta sətri bölmədə gizlidir (İqtisadiyyatdan başqa) — qayda app.css-dədir ki, modul gələnə qədər də işləsin.
// - Alt bölmələr: xəbərə serverdə, gəldiyi anda yazılan etiket (tp, movzu.SECTION_TOPICS) ilə seçilir; burada yalnız ad və etiket var.
//   Ad və etiketlər movzu.py ilə eynidir (tests/test_movzu.py tutuşdurur). İdman və Bölgələrin alt bölmələri app.js-dədir.
export const TABS = {
  gundem: [["hadise", "Hadisə"], ["polis", "Polis və məhkəmə"], ["hava", "Hava"], ["neqliyyat", "Nəqliyyat"], ["ordu", "Ordu və təhlükəsizlik"],
    ["qida-nezaret", "Qida təhlükəsizliyi"], ["qayda", "Qanun və qaydalar"], ["kommunal", "Kommunal"]],
  siyaset: [["meclis", "Milli Məclis"], ["xarici", "Xarici siyasət"], ["qarabag", "Qarabağ və sülh"], ["ordu", "Ordu və təhlükəsizlik"], ["secki", "Partiya və seçki"]],
  iqtisadiyyat: [["valyuta", "Valyuta və bank"], ["birja", "Birja və kripto"], ["neft", "Neft və enerji"], ["qiymet", "Qiymətlər"], ["vergi", "Vergi və büdcə"],
    ["ticaret", "Ticarət və ixrac"], ["emlak", "Əmlak və avtomobil"], ["aqrar", "Kənd təsərrüfatı"]],
  dunya: [["rusiya-ukrayna", "Rusiya və Ukrayna"], ["yaxin-serq", "Yaxın Şərq"], ["abs", "ABŞ"], ["avropa", "Avropa"], ["turkiye", "Türkiyə"],
    ["qafqaz", "Gürcüstan və Ermənistan"], ["asiya", "Asiya"]],
  cemiyyet: [["hadise", "Hadisə"], ["polis", "Polis və məhkəmə"], ["neqliyyat", "Nəqliyyat"], ["aile", "Ailə və uşaq"], ["din", "Din"], ["ekologiya", "Ekologiya"]],
  medeniyyet: [["kino", "Kino və serial"], ["musiqi", "Musiqi"], ["teatr", "Teatr və səhnə"], ["edebiyyat", "Kitab və ədəbiyyat"], ["incesenet", "Muzey və incəsənət"],
    ["sou", "Şou-biznes"]],
  heyat: [["sehiyye", "Səhiyyə"], ["xestelik", "Xəstəliklər"], ["qida", "Qidalanma"], ["psixologiya", "Psixologiya"], ["gozellik", "Gözəllik"], ["burc", "Bürclər"]],
  tehsil: [["mekteb", "Məktəb"], ["universitet", "Ali təhsil"], ["imtahan", "İmtahan və qəbul"], ["elm", "Elm və texnologiya"]],
  sosial: [["pensiya", "Pensiya"], ["muavinet", "Müavinət və yardım"], ["emek", "Əmək və maaş"], ["elillik", "Əlillik"], ["sehid", "Şəhid ailələri və qazilər"]],
  prezident: [["ilham-eliyev", "İlham Əliyev"], ["mehriban-eliyeva", "Mehriban Əliyeva"], ["sefer", "Səfərlər"], ["ferman", "Fərman və sərəncamlar"], ["gorus", "Görüş və qəbullar"]],
};
// Bölmənin rəngi (Yeni Şafak nümunəsindəki kimi hər bölmənin öz rəngi; açıq və qaranlıq fonda oxunur).
export const COLOR = { sondeqiqe: "#d32f2f", gundem: "#c62828", siyaset: "#283593", iqtisadiyyat: "#1565c0", idman: "#2e7d32", bolgeler: "#6d4c41",
  sosial: "#00838f", prezident: "#a8770a", cemiyyet: "#ad1457", dunya: "#00695c", medeniyyet: "#6a1b9a", heyat: "#e65100", tehsil: "#4527a0", video: "#c62828" };

let styled = false;
function css() {
  if (styled || !globalThis.document?.head) return;
  styled = true;
  const st = document.createElement("style");
  st.textContent = Object.entries(COLOR).map(([k, c]) => `:root[data-bolme=${k}]{--sec:${c}}`).join("")
    + ":root[data-bolme] #sitehead{box-shadow:inset 0 4px 0 var(--sec)}"
    + ":root[data-bolme] #nav>a.on,:root[data-bolme] #nav .nav-more-pop a.on{background:var(--sec);border-color:var(--sec);color:#fff}"
    + ":root[data-bolme] #view>.page-h h1{color:var(--sec)}:root[data-bolme] #view>.page-h{border-left:5px solid var(--sec);padding-left:10px}"
    + ":root[data-bolme] .sub-rows .pill.on{background:var(--sec);border-color:var(--sec);color:#fff}"
    + ":root[data-bolme] .sub-rows .pill:not(.on){border-color:color-mix(in srgb,var(--sec) 35%,transparent)}"
    // Telefonda alt bölmələr bir sətirdə, yana sürüşür (videodakı kimi).
    + "@media(max-width:720px){:root[data-bolme] .sub-rows .chips{flex-wrap:nowrap;overflow-x:auto;scrollbar-width:none;-webkit-overflow-scrolling:touch}"
    + ":root[data-bolme] .sub-rows .chips::-webkit-scrollbar{display:none}:root[data-bolme] .sub-rows .pill{flex:none}}";
  document.head.append(st);
}

// Bölmənin alt bölmələrini app.js-in SUB_TABS və mövzu xəritəsinə (sportTopic) əlavə edir. true: yeni əlavə olundu (səhifə yenidən çəkilsin).
// Ad başqa mövzunun adı ilə üst-üstə düşsə (idmanın və ya yerin adı) bölmənin adı ilə ayrılır.
export function add(slug, SUB, MAP) {
  css();
  const list = TABS[slug];
  if (!list || SUB[slug]) return false;
  SUB[slug] = list.map(([tp, label]) => {
    const old = MAP.get(label);
    const name = old && old.tp !== tp ? `${label} · ${slug}` : label;
    const topic = old?.tp === tp ? old : { name, label, tp };
    MAP.set(name, topic);
    return topic;
  });
  return true;
}
