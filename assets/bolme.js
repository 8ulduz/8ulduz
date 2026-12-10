// Bölmələrin rəngi və alt bölmələri (sahib 2026-12-10, video: «bölmələri seçəndə fərqli rəng olsun və altbölmələr çıxsın videodakı kimi.
// Xəbərlərin həmin bölmələr üzrə toplananda düzgün qruplaşdırılması təmin edilsin»; «bölmələri basanda valyuta cərgəsinin üstü örtülsün»).
// Tənbəl modul: yalnız bölmə səhifəsində, xəbərlərdən sonra yüklənir (app.js renderView → afterNews), ilk açılışa düşmür.
// - Rəng (Yeni Şafak kimi bütün başlıq bölmənin rəngində) və valyuta sətrinin örtülməsi app.css-dədir: <html data-bolme> ilk boyadan
//   əvvəl qoyulur, rəng modul gələnə qədər də görünür. Bu modul yalnız alt bölmələri əlavə edir; İdman və Bölgələrə toxunmur.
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
// Bölmənin alt bölmələrini app.js-in SUB_TABS və mövzu xəritəsinə (sportTopic) əlavə edir. true: yeni əlavə olundu (səhifə yenidən çəkilsin).
// Ad başqa mövzunun adı ilə üst-üstə düşsə (idmanın və ya yerin adı) bölmənin adı ilə ayrılır.
export function add(slug, SUB, MAP) {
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
