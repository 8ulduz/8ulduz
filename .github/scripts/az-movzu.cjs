"use strict";
// Videonun mövzusu Azərbaycandırmı (koordinator, 2026-12-06, «D»: sahib «əsas Azərbaycan» deyir — Kim Çen İn Azərbaycan payına düşməməlidir).
// Əvvəl düstur (sosial-video.cjs saatBolgu) payı mənbənin növündən götürürdü: yerli kanalın Putin, Hörmüz, Elon Mask videosu da «Azərbaycan»
// sayılırdı; nəzarətçi (paylasim-nezaret.cjs saatHesabati) isə yalnız mətndəki yer adına baxırdı — iki ayrı qayda. İndi ikisi də bu funksiyanı
// işlədir. Siqnal (24 saatın ölçüsü, ölçmə işi 47653937833: başlıqdakı yer adı tək başına 14 keçid verirdi, 6-sı səhv idi):
//   1) qaynar hadisə, hava videosu və sahibin seçimi — həmişə Azərbaycan;
//   2) mətndə (başlıq, izah, mənbənin öz mətni) Azərbaycan, onun şəhər, rayon və Bakı qəsəbəsi adı (AZ_YER);
//   3) Azərbaycan rəhbərliyinin adı — saytın öz qaydasından (assets/content-policy.js leaderTerms; Belqrad məscidi — İlham Əliyev);
//   4) sayt xəbərinin kateqoriyası: yerli bölmələr (AZ_KAT) — Azərbaycan; «dunya», «idman» və başqaları yalnız 2–3 ilə (Boks faciəsi: idman,
//      Polşa — dünya; Qurban Qurbanov: idman, mətndə «Qarabağ» — Azərbaycan).
// Qalan hər şey dünyadır. Video-dil istiqaməti siqnal deyil (Mançester Yunayted azarkeşlərinin kanal videosu «seher» almışdı).
const fs = require("fs"), path = require("path");

const AZ_YER = new RegExp("(?<![\\p{L}])(?:azərbaycan|azerbaycan|bakı|baku|abşeron|xırdalan|sumqayıt|gəncə|mingəçevir|şirvan|naxçıvan|lənkəran|şəki|quba|qusar|xaçmaz|" +
  "şamaxı|qəbələ|şabran|siyəzən|xızı|qobustan|ismayıllı|ağsu|kürdəmir|göyçay|ucar|zərdab|ağdaş|yevlax|bərdə|tərtər|ağdam|ağcabədi|beyləqan|füzuli|" +
  // Başqa sözün başı olan adlara mənfi baxış (koordinator, 2026-12-06; mətn azYer-də kiçik hərfə çevrilir, ona görə yalnız kiçik hərf):
  // Qazax — Qazaxıstan, qazaxlar (xalq) yox; Qax — qaxac, qaxınc yox; Oğuz — Oğuzhan, oğuzlar yox; Astara — İranın Astarası yox.
  // Bakı-Qazax, Qazaxda, Qaxda, Oğuzda, Astarada qalır.
  "cəbrayıl|zəngilan|qubadlı|laçın|kəlbəcər|şuşa|xankəndi|xocalı|xocavənd|ağdərə|goranboy|samux|şəmkir|tovuz|qazax(?!ıstan|ıst|stan|lar)|ağstafa|" +
  "daşkəsən|gədəbəy|göygöl|zaqatala|balakən|qax(?!ac|ınc)|oğuz(?!han|lar)|salyan|neftçala|biləsuvar|saatlı|sabirabad|hacıqabul|imişli|cəlilabad|" +
  "masallı|yardımlı|lerik|(?<!iran(?:ın)?[\\s-]+)astara|naftalan|qarabağ|" +
  // Bakının rayon və qəsəbələri (Biləcəri, Məhəmmədli — 24 saatın səhv sayılan iki videosu); ümumi söz olanlar (qala, Xəzər, Qaradağ —
  // həm də Monteneqro) yoxdur.
  "biləcəri|məhəmmədli|masazır|zabrat|sabunçu|suraxanı|binəqədi|xətai|nəsimi|nərimanov|yasamal|səbail|pirallahı|mərdəkan|buzovna|bilgəh|" +
  "maştağa|hövsan|lökbatan|şağan|nardaran|novxanı|ramana|bülbülə|əhmədli|günəşli|badamdar|qaraçuxur|keşlə|binə|şüvəlan|hökməli)", "iu");
// Mətn regex-dən əvvəl Azərbaycan qaydası ilə kiçik hərfə çevrilir (koordinator, 2026-12-06): JS-in «iu» bayrağında I ı ilə, İ i ilə
// üst-üstə düşmür — «BAKIDA», «QAZAXISTANDA» kimi böyük hərfli başlıq tutulmurdu. Bütün siyahı üçün bir yer: AZ_YER yalnız bununla işlədilir.
const azYer = s => AZ_YER.test(String(s || "").toLocaleLowerCase("az"));
const AZ_KAT = new Set(["gundem", "cemiyyet", "siyaset", "prezident", "bolgeler", "tehsil", "iqtisadiyyat", "sosial"]);

let lider;
function liderRe() {
  if (lider !== undefined) return lider;
  try {
    const t = fs.readFileSync(path.join(__dirname, "..", "..", "assets", "content-policy.js"), "utf8");
    lider = new RegExp(JSON.parse(t.slice(t.indexOf("{"), t.lastIndexOf("}") + 1)).leaderTerms, "iu");
  } catch { lider = null; }
  return lider;
}

// p: seçimin namizədi (title, text, summary, esli.metn, category, tur, qaynar, sahib) və ya nəzarətçinin postu (basliq, govde, hava).
function azMovzu(p = {}) {
  if (!p) return false;
  if (p.qaynar || p.q || p.sahib || p.hava === true || String(p.tur || "") === "hava") return true;
  const metn = [p.title, p.basliq, p.summary, p.text, p.govde, p.esli?.metn].filter(s => typeof s === "string" && s).join(" \n ");
  if (azYer(metn)) return true;
  const re = liderRe();
  if (re && (re.test(metn) || re.test(metn.toLocaleLowerCase("az")))) return true;   // «İLHAM ƏLİYEV» də; xam mətn ingiliscə «ILHAM ALIYEV» üçün
  return AZ_KAT.has(String(p.category || ""));
}

// Hallanmış rayon, qəsəbə və turizm mərkəzi adları. Təkcə kanalın,
// klubun, sakinlərin və ya müəssisənin adı hadisənin yerini göstərmir.
const istiqamet=/(?<!\p{L})(?:(?:tufandağ|şahdağ|içərişəhər|böyükşor|qaraçuxur)(?:da|də|dakı|dəki|dan|dən|\s+(?:istiqamətində|yolunda|rayonunda|qəsəbəsində|ərazisində|kurortunda))|(?:səbail|binəqədi|nərimanov|suraxanı|pirallahı|sabunçu|yasamal|qaradağ|xətai)\s+rayonu(?:nda|nun|ndan)?|tufandağa|şahdağa)(?!\p{L})/u;
const rayonRu=/(?<!\p{L})(?:(?:в|из|под|около|возле|вблизи|в направлении)\s+(?:(?:город[еа]|селе|посёлке|поселке|центре|районе)\s+)?(?:сабирабад[ае]?|туфандаг[ае]?|шахдаг[ае]?|хырдалан[ае]?|масазыр[ае]?|гедаб(?:ек|ей)[ае]?|шуш[аеуы]|закатал[аые]|шамах[ыие]|гяндж[аеуы]|баку|сумга(?:йы|и)т[ае]?|шек[ие]|ленкоран[ьи]|габал[аеуы]|гёйча[ея]|нахчыван[ьи]|минг[яе]чевир[ае]?|зангилан[ае]?|лахыдж[ае]?|гёйг[ёе]л[ьея]?)|в\s+(?:гедабей|гедабек|гядабей|шамхор|шамкир|абшерон|сабирабад|сабаил|бинагадин|хатаин|ясамаль|сурахан|сабунчин|нариманов|гарадаг|ленкоран|товуз|габалин|гусар|агдам|кельбаджар|джебраиль|зангилан|лахыдж|шамахин|загаталь|закаталь|исмаиллин|шушин|геранбой|нефтчалин|хаджигабуль|шабран)ском районе)(?!\p{L})/u;
const elaveYer = temiz => istiqamet.test(temiz) || rayonRu.test(temiz);

module.exports = { AZ_YER, elaveYer, AZ_KAT, azYer, azMovzu, liderRe };
