// Azərbaycan payı mövzu ilə (koordinator, 2026-12-06, «D»: «Kim Çen İn Azərbaycan payına düşməməlidir»; düstur və nəzarətçi eyni funksiya).
// Başlıqlar 05.12 13:00 – 06.12 13:00 UTC arasında Instagram-a gedən real videolardır (ölçmə işi 47653937833). Köhnə qayda (növ mənbədən)
// onları Azərbaycan payına sayırdı.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const AM = require("../.github/scripts/az-movzu.cjs");
const N = require("../.github/scripts/paylasim-nezaret.cjs");
const SV = require("../.github/scripts/sosial-video.cjs");

// Dünya: yerli kanal və ya sayt xəbəri, mövzusu Azərbaycan deyil.
const DUNYA = [
  { tur: "kanal", title: "Mançester Yunayted azarkeşləri klub avtobusunun çıxışına mane olublar" },
  { tur: "xeber", title: "Putin nüvə buzqıran gəmisinin suya salınması əmrini verdi", category: "dunya" },
  { tur: "kanal", title: "Hörmüz boğazında qanunsuz neft transferi zamanı 5 tankerdə partlayış baş verib" },
  { tur: "kanal", title: "Leon Panetta Hörmüz boğazı ilə bağlı açıqlama verib" },
  { tur: "kanal", title: "Volodimir Zelenski Rusiyanın uğurlarının yalnız hesabatlarda olduğunu bildirib" },
  { tur: "kanal", title: "Ağ Evin rəsmisi Ukraynanın 1991-ci il sərhədlərinə qayıtmasına şübhə edir" },
  { tur: "kanal", title: "Elon Mask Texas ştatında nəhəng çip istehsalı zavodunun tikintisini elan edib" },
  // Boks faciəsi: sayt kateqoriyası idman, mənbə (Milli.az, news.milli.az/sport/1353604) — Polşanın Pionki şəhəri; yoxlanıb, dünyadır.
  { tur: "xeber", title: "Boks yarışında faciə: 38 yaşlı idmançı ilk raundda aldığı zərbədən öldü", category: "idman",
    text: "Polşanın Pionki şəhərində keçirilən çılpaq yumruq boks turnirində 38 yaşlı polşalı idmançı ağır çəkidə qarşılaşmanın ilk raundunda həyatını itirib." },
];
// Azərbaycan: başlıqdakı yer adı tək başına bunları dünyaya salırdı (6 səhv keçid).
const AZ = [
  { tur: "kanal", title: "Belqradda tək qalan məscid İlham Əliyevin dəstəyi ilə bərpa olunub" },           // rəhbərlik
  { tur: "kanal", title: "Məhəmmədli qəsəbəsində güclü yağışlar yolları su altında qoyub" },                // Bakı qəsəbəsi
  { tur: "kanal", title: "Biləcəridə güclü yağışdan sonra küçəni su basıb" },
  { tur: "xeber", title: "Qurban Qurbanov baba oldu", category: "idman", summary: "\"Qarabağ\"ın baş məşqçisi Qurban Qurbanovun ailəsinə yeni üzv qoşulub." },
  { tur: "xeber", title: "Simonyan Xan bağını gəzdi", category: "gundem" },                                // sayt kateqoriyası
  { tur: "xeber", title: "“Bunu özümdə saxlamaq istəyirəm, çox gözəl kürəkdir”", category: "gundem" },
  { tur: "kanal", title: "Bakıda leysan yağış Masazır qəsəbəsini yenidən suya qərq edib" },
  { tur: "kanal", title: "Zelenski Rusiyanın uğurları barədə danışıb", esli: { metn: "Prezident İlham Əliyev Kiyevdə görüşdə..." } },   // mənbənin öz mətni
];

test("azMovzu: the 24 hours' world videos leave the Azerbaijan share (Manchester, Putin, Hormuz, Panetta, Zelensky, White House–Ukraine, Musk, the boxing death in Poland); Belgrade mosque — Ilham Aliyev — stays", () => {
  for (const x of DUNYA) assert.equal(AM.azMovzu(x), false, x.title);
  for (const x of AZ) assert.equal(AM.azMovzu(x), true, x.title);
  // Qaynar hadisə, hava videosu, sahibin seçimi — həmişə Azərbaycan.
  for (const x of [{ ...DUNYA[0], qaynar: true }, { ...DUNYA[1], tur: "hava" }, { ...DUNYA[2], sahib: "sahib-1" }, { basliq: "Sabah yağış", hava: true }]) assert.equal(AM.azMovzu(x), true, JSON.stringify(x));
  // Sayt kateqoriyası: yerli bölmə Azərbaycandır; dunya və idman yer adı olmadan dünyadır.
  assert.equal(AM.azMovzu({ title: "Yeni qayda təsdiqlənib", category: "cemiyyet" }), true);
  assert.equal(AM.azMovzu({ title: "Yeni qayda təsdiqlənib", category: "dunya" }), false);
  assert.equal(AM.azMovzu({ title: "Real Madrid qalib gəlib", category: "idman" }), false);
  assert.equal(AM.azMovzu({ title: "Neftçi qalib gəlib", category: "idman", text: "Bakıda keçirilən oyunda" }), true);
  assert.equal(AM.azMovzu({}), false);
  assert.equal(AM.azMovzu(null), false);
  // Rəhbərliyin adı saytın öz qaydasındandır (assets/content-policy.js leaderTerms).
  assert.ok(AM.liderRe() instanceof RegExp);
  assert.ok(AM.liderRe().test("Mehriban Əliyeva"));
});

test("the controller and the formula use one function: azMi is azMovzu on the platform's text, AZ_YER is the same object", () => {
  assert.equal(N.AZ_YER, AM.AZ_YER);
  for (const x of [...DUNYA, ...AZ].filter(x => !x.category && !x.esli)) assert.equal(N.azMi({ basliq: x.title, govde: "" }), AM.azMovzu(x), x.title);
  assert.equal(N.azMi({ basliq: "Zelenski danışıb", govde: "Görüşdə Azərbaycan nümayəndəsi də iştirak edib" }), true, "gövdə də oxunur");
});

const NOW = Date.parse("2026-12-06T08:40:00Z"), BAS = Math.floor(NOW / 3600e3) * 3600;
test("saatBolgu: a world-topic kanal or site video (az: 0) counts in the world/X share; az: 1 in Azerbaijan; old entries without az keep the type rule", () => {
  const pn = {
    [BAS + 60]: { n: ["instagram"], tur: "kanal", az: 0 },     // Hörmüz tankerləri
    [BAS + 900]: { n: ["instagram"], tur: "kanal", az: 1 },    // Biləcəri
    [BAS + 1800]: { n: ["instagram"], tur: "kanal" },          // köhnə yazı — növdən: Azərbaycan
    [BAS + 2000]: { n: ["instagram"], tur: "x" },              // köhnə yazı — növdən: dünya/X
    [BAS + 2100]: { n: ["instagram"], tur: "hesab", az: 0 },   // hesab öz payında
  };
  assert.deepEqual(SV.saatBolgu({ pn }, NOW), { cem: 5, az: 2, dx: 2, hesab: 1, qaynar: 0 });
  // Seçilib nəticəsi gözlənən (sn) də eyni sahə ilə.
  assert.deepEqual(SV.saatBolgu({ sn: { [Math.floor(NOW / 1000) - 60]: { tur: "kanal", az: 0 } } }, NOW), { cem: 1, az: 0, dx: 1, hesab: 0, qaynar: 0 });
  // Saatda 2 Azərbaycan videosu kimi sayılan Hörmüz + Panetta indi dünya/X-dir: düstur Azərbaycan payını açıq saxlayır, saatın 4 yeri dəyişmir.
  const iki = { pn: { [BAS + 60]: { n: ["instagram"], tur: "kanal", az: 0 }, [BAS + 900]: { n: ["instagram"], tur: "kanal", az: 0 } } };
  const D = SV.dustur(iki, NOW, {});
  assert.deepEqual(D.sira, ["az", "dx", "hesab"]);
  assert.deepEqual([D.b.az, D.b.dx, D.d.saatda], [0, 2, 4]);
  // Türkiyə sırası: dünya mövzulu kanal videosu Türkiyədən əvvəlki Azərbaycan videosu sayılmır.
  const gb = Math.floor((NOW + 4 * 3600e3) / 86400e3) * 86400 - 4 * 3600;
  assert.match(SV.turkiyeSira({ pn: { [gb + 600]: { n: ["instagram"], tur: "kanal", az: 0 } } }, NOW), /hələ Azərbaycan videosu getməyib/);
  assert.equal(SV.turkiyeSira({ pn: { [gb + 600]: { n: ["instagram"], tur: "kanal", az: 1 } } }, NOW), "");
});

test("the window log writes az from the same function at selection (sn) and at share (pn)", () => {
  const src = require("fs").readFileSync(require("path").join(__dirname, "..", ".github", "scripts", "sosial-video.cjs"), "utf8");
  assert.match(src, /const azPay = x => \(AM\.azMovzu\(x\) \? 1 : 0\);/);
  assert.match(src, /\(state\.sn \|\|= \{\}\)\[secildi\] = \{ tur: j\.tur \|\| "xeber", az: azPay\(j\),/);
  assert.equal((src.match(/az: azPay\(x\)/g) || []).length, 2, "pn: ilk paylaşım və təkrar cəhd");
  assert.match(src, /e\.az === 0 \|\| \(e\.az !== 1 && DX_NOV\.has\(tur\)\)/);
});

// Başqa sözün başı olan yer adları (koordinator, 2026-12-06): «qazax» «Qazaxıstan»ı da tuturdu, səhv əvvəl də nəzarətçidə vardı, D-dən sonra
// düstura da keçdi. Real mətnlər: «Qazaxıstanda yanğınsöndürən…» (.github/video-sahib.json), «Qazaxıstan Milli…», «Qazaxda…», «Bakı-Qazax…»,
// «Astarada…», «Oğuzda…» (sayt xəbərləri); qalanları (böyük hərf, İranın Astarası, Oğuzhan, qaxac, qazaxlar, Qax) sərhəd halı üçün qurulub.
test("place names that start other words: Kazakhstan, Iran's Astara, Oğuzhan, qaxac are world; Qazax, Qax, Oğuz, Astara districts stay Azerbaijan", () => {
  for (const title of [
    "Qazaxıstanda yanğınsöndürən alovun içində qalsa da binadakı insanları xilas etməyə davam edib",
    "Qazaxıstan Milli Təhlükəsizlik Komitəsi sədrinin müavini vəzifəsindən azad edilib",
    "QAZAXISTANDA YANĞINSÖNDÜRƏN ALOVUN İÇİNDƏN İNSANLARI ÇIXARIB",
    "Qazaxlar Novruzu Nauruz adı ilə qeyd edir",
    "İranın Astara şəhərində zəlzələ olub",
    "Oğuzhan Özyakup karyerasını başa vurub",
    "Qaxac hazırlamağın üç üsulu",
  ]) {
    assert.equal(AM.azYer(title), false, title);
    assert.equal(AM.azMovzu({ tur: "kanal", title }), false, title);
    assert.equal(N.azMi({ basliq: title }), false, `nəzarətçi: ${title}`);
  }
  for (const title of [
    "Qazaxda Vətən müharibəsi şəhidinin xatirəsi yad edilib",
    "Qazax rayonunda yol təmiri başa çatıb",
    "Bakı-Qazax yolunda TIR aşdı - Video",
    "Astarada qəza nəticəsində 5 kəndin qaz təchizatı dayandırılıb",
    "3 Dekabr – Beynəlxalq Əlillər Günü münasibətilə Oğuzda ziyarətlər həyata keçirilib",
    "Qaxda yol təmiri aparılır",
  ]) {
    assert.equal(AM.azMovzu({ tur: "kanal", title }), true, title);
    assert.equal(N.azMi({ basliq: title }), true, `nəzarətçi: ${title}`);
  }
});

// Böyük hərfli başlıq (koordinator, 2026-12-06): JS-in «iu» bayrağında I ı ilə, İ i ilə üst-üstə düşmür — «BAKIDA» tutulmurdu. Mətn bir
// yerdə (azYer) Azərbaycan qaydası ilə kiçik hərfə çevrilir. Real başlıq: «BAKIDA SİLAHLI ŞƏXS…» (sayt xəbəri); qalanları sərhəd halıdır.
test("upper-case titles: BAKIDA, GƏNCƏDƏ, QAZAXDA are Azerbaijan, QAZAXISTANDA and İRANIN ASTARA stay world — one lowercasing for the whole list", () => {
  for (const title of [
    "BAKIDA SİLAHLI ŞƏXS ALİ MƏKTƏBƏ HÜCUM EDİB",
    "GƏNCƏDƏ YAŞAYIŞ BİNASINDA YANĞIN OLUB",
    "QAZAXDA YOL QƏZASI: YARALILAR VAR",
    "SUMQAYITDA SU KƏSİLƏCƏK",
    "İSMAYILLIDA GÜCLÜ QAR YAĞIB",
  ]) {
    assert.equal(AM.azYer(title), true, title);
    assert.equal(AM.azMovzu({ tur: "kanal", title }), true, title);
    assert.equal(N.azMi({ basliq: title }), true, `nəzarətçi: ${title}`);
  }
  for (const title of ["QAZAXISTANDA YANĞINSÖNDÜRƏN ALOVUN İÇİNDƏN İNSANLARI ÇIXARIB", "İRANIN ASTARA ŞƏHƏRİNDƏ ZƏLZƏLƏ", "OĞUZHAN ÖZYAKUP KARYERASINI BİTİRİB"]) {
    assert.equal(AM.azYer(title), false, title);
    assert.equal(AM.azMovzu({ tur: "kanal", title }), false, title);
  }
  assert.equal(AM.azYer("Bakıda yağış"), true, "kiçik hərf əvvəlki kimi");
});

test("upper-case leader name: «İLHAM ƏLİYEV» is Azerbaijan like «İlham Əliyev» (same Azerbaijani lowercasing)", () => {
  assert.equal(AM.azMovzu({ tur: "kanal", title: "Belqradda məscidin açılışında İlham Əliyevin adı çəkilib" }), true);
  assert.equal(AM.azMovzu({ tur: "kanal", title: "BELQRADDA MƏSCİDİN AÇILIŞINDA İLHAM ƏLİYEVİN ADI ÇƏKİLİB" }), true);
  assert.equal(AM.azMovzu({ tur: "x", title: "ILHAM ALIYEV MEETS THE SERBIAN PRESIDENT IN BELGRADE" }), true, "ingiliscə böyük hərf: xam mətn");
});

// Sahib, 2026-12-06: «Sumqayıtda 34 yaşlı kişinin meyiti tapıldı» saytda Dünya bölməsində idi. Sayt bölməsini updater.py verir: yerli mənbənin
// başlığında Azərbaycan yer adı varsa xəbər Dünyaya düşmür (categorize, AZ_YER_NAMES). Adlar bu faylın AZ_YER siyahısı ilə eyni olmalıdır:
// birinə ad əlavə olunub o birinə yazılmasa video payı ilə saytın bölməsi ayrı qayda ilə işləyər.
test("updater.py AZ_YER_NAMES and az-movzu.cjs AZ_YER list the same Azerbaijani place names", () => {
  const py = require("fs").readFileSync(require("path").join(__dirname, "..", "updater.py"), "utf8");
  const block = py.match(/^AZ_YER_NAMES = \(([\s\S]*?)\)\n/m);
  assert.ok(block, "updater.py-də AZ_YER_NAMES var");
  const pyNames = [...block[1].matchAll(/"([^"]+)"/g)].map(m => m[1]).sort();
  const js = AM.AZ_YER.source
    .replace(/^\(\?<!\[\\p\{L\}\]\)\(\?:/, "").replace(/\)$/, "")
    .replace(/\(\?<!iran\(\?:ın\)\?\[\\s-\]\+\)/g, "")
    .replace(/\(\?!.*?\)/g, "");
  const jsNames = js.split("|").sort();
  assert.ok(jsNames.includes("sumqayıt") && jsNames.includes("astara") && jsNames.includes("qazax"), js.slice(0, 80));
  assert.deepEqual(pyNames, jsNames);
  // Hər iki tərəf eyni başlıqları Azərbaycan sayır (Python tərəfi sonluğa da baxır: «şəkil» Şəki deyil — tests/test_sumqayit_kart.py).
  for (const t of ["Sumqayıtda 34 yaşlı kişinin meyiti tapıldı", "BAKIDA güclü külək", "Masazır qəsəbəsində"]) assert.equal(AM.azYer(t), true, t);
  for (const t of ["İranın Astara şəhərində zəlzələ", "Qazaxıstanda seçki", "Oğuzhan Özyakup"]) assert.equal(AM.azYer(t), false, t);
});
