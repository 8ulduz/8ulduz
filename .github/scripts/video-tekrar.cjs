// Video təkrarı — hadisənin izi və platformanın öz siyahısı (sosial-video.cjs, youtube.cjs, tiktok.cjs). Asılılığı yoxdur: YouTube və
// TikTok işlərinin seyrək checkout-u yalnız bu faylı əlavə edir (2026-12-02, hava videosunun 4+8 təkrarından sonra).
"use strict";
const clean = s => String(s ?? "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();   // social.cjs clean ilə eyni
const cut = (s, n) => { s = clean(s); return s.length <= n ? s : s.slice(0, n - 1).replace(/\s+\S*$/, "") + "…"; };   // social.cjs cut ilə eyni
const adi = s => clean(s).toLocaleLowerCase("az");

// 13.12.2026, sahib: texnologiya videosu heç bir hesaba getməsin.
// «hesab» və «maraqli» də texnika ola bilər. Yazılı xəbər lentinə aid deyil.
const texHesab = new Set(["placitech_", "misteralexandross", "stellan.lab", "rozetked_tg", "hakki_alkan", "shiftdeletenet", "setupspawn", "carl_bugeja"]);
const texAd = s => adi(s).replaceAll("ı","i");
function texnologiya(x) {
  if (!x || x.sinaq) return "";
  const sebeb = "texnologiya videosu sahibin qərarı ilə dayandırılıb";
  if ([x.movzu,x.m,x.category,x.tur,x.kind,x.istiqamet].some(k =>
      /^(?:texnika|texnologiya(?:lar)?|texnoloji|qad[cj]et(?:lər)?|texnologi|gadgets?|technology|tech|teknoloji|технологии|гаджеты)$/u.test(texAd(k)))) return sebeb;
  const h = x.hesab || x.esli?.hesab || x.a || clean(x.source).match(/^@([\w.]+)/)?.[1];
  if (texHesab.has(adi(h).replace(/^@/,""))) return sebeb;
  const title = adi([x.title,x.qisa,x.c,x.izah].filter(Boolean).join(" ")).replace(/süni intellektlə hazırlan[\p{L}]*/gu, "");
  if (/(?:qadcet|qadjet|gadget|смартфон|гаджет|технологи|smartfon|smartphone|ağıllı (?:saat|telefon|eynək|cihaz|ev sistemi)|texnologiya|teknoloji|technology|prosessor|mikroçip|mikrosxem|elektronika|robototexnika|robotexnika|3d printer|neyron şəbəkə|süni intellekt|chatgpt|iphone|android əməliyyat)/iu.test(title)) return sebeb;
  const text = adi([title, x.text, x.src, x.metn].filter(Boolean).join(" "));
  if (/(?:kompüter|kompyuter|computer|robot|elektron cihaz|sensor|proqram təminatı|mexanizm|rəqəmsal cihaz|ağıllı cihaz|telefon|avtomatlaşdır|texniki qurğu)/u.test(text) &&
      /(?:necə|idarə edir|iş prinsipi|funksiy|təqdim ed|ixtira|hazırla|sınaq|işləyir|quraşdır|nümayiş|yenilik|istifadə qaydası|imkanları|izah)/u.test(text)) return sebeb;
  return "";
}

// --- Hadisə təkrarı bütün yollarda (koordinator, 2026-12-02) ----------------------------------------------------------------------
// Sarıyerdə fırtınada sahilə oturan «Alya Beren» gəmisi (göyərtədə azərbaycanlılar) ~15 dəqiqə arayla iki dəfə getdi: iş 46874390825
// «Azərbaycanlıların da olduğu gəmidə təhlükəli anlar» (Axar.az; IG Dgch5nrh_2M, FB 1725048469209768) və iş 46876252970
// «Azərbaycanlıların olduğu gəmi fırtınaya düşdü» (Day.Az/Konkret.az; IG Dgci0PdzlDV). Başlıqlarda 2 ortaq kök var idi, birincinin
// xülasəsi tək «İstanbul» sözü idi — başlığa/xülasəyə baxan qayda (sameTopic, eyniHadise) tutmadı. Burada izi videonun özünün mətni verir
// (başlıq + diktor/şərh mətni): xüsusi adlar (cümlənin ilk sözü deyil; ölkə, böyük şəhər, ümumi adlar sayılmır — ZEIF_AD). Gedən hər video
// (hava xaric) izi ilə HADISE_H saat yadda qalır (state.hd). Yeni namizəd eyni hadisədir: ən azı 2 güclü ad ortaqdır və başlığında köhnə
// videoda olmayan güclü ad yoxdur (eyni nazirin başqa adamla görüşü başqa hadisədir). Eyni hadisədən ikinci video yalnız gerçək yeni
// inkişafla (başlıqda köhnə videoda olmayan nəticə: xilas edildi, təxliyə edildi, tapıldı, saxlanıldı, həlak oldu …) və ən tezi
// HADISE_YENI_H saat sonra gedir. Söndürmək: VIDEO_HADISE=0.
const HADISE_H = 24, HADISE_YENI_H = 3;
const ZEIF_AD = new Set(("azərb türki türkə rusiy ukray iran gürcü ermən ameri avrop istan ankar izmir bakı gəncə sumqa moskv tehra londo " +
  "paris berli itali alman frans ispan israi fələs qəzza çin yapon koreya pakis hindi ərəbi səudi misir suriy iraq qazax özbək türkm " +
  "qırğı belar polşa prezi ilham əliye mehri respu nazir dövlə milli şəhər rayon kənd azərbaycanlı " +
  // Qurum adlarının sözləri (iki ayrı FHN/DİN hadisəsi «Fövqəladə Hallar», «Daxili İşlər» ilə birləşməsin):
  "daxil işlər fövqə hallar polis idarə xidmə komit mərkə şirkə məhkə proku təhlü sərhə gömrü müdaf qüvvə xaric parla məcli " +
  "hökum kabin birlə millə şura assam fond bank akade agent depar baş ali səhiy təhsi nəqli energ iqtis ekolo mədən idman gənclə " +
  "xəstə unive məktə bələd icra ofis " +
  // Görüş yeri (2026-12-02, Paşinyan: «Putin və Paşinyan Kremldə …» — «Kreml» Moskva kimi yerdir, hadisənin adamı deyil):
  "kreml " +
  // Adın içindəki ümumi söz və yer (2026-12-03, 8 günün şəkilli postları): «Böyük Britaniya», «Amerika Birləşmiş Ştatları», «Ağ Evdə»,
  // «Vitse-prezident» adam deyil.
  "böyük ştatl vitse evdə evin evi " +
  // Qurum, region və liqa sözləri (8 günün postları: iki fərqli hava xəbərdarlığı «Milli Hidrometeorologiya Xidməti» ilə, Naxçıvan nazirinin
  // qəbulu işıq kəsilməsi ilə, Premyer Liqanın fərqli oyunları «Premyer Liqa» ilə birləşirdi):
  "ölkə hidro meteo media yayım muxta naxçı premy liqa çempi").split(" ").map(w => w.slice(0, 5)));
// 4 hərfli zəif kök şəkilçili formanı da tutur: «Bakıda» (bakıd), «İranın» (iranı), «Şurası» (şuras), «İraqda».
const ZEIF4 = [...ZEIF_AD].filter(w => w.length === 4);
const zeif = k => ZEIF_AD.has(k) || ZEIF4.some(z => k.startsWith(z));
const INKISAF = [["xilas", /xilas (edil|olun)|qurtarıl/u], ["təxliyə", /təxliyə (edil|olun)/u], ["tapıldı", /(?<!\p{L})tapıl/u],
  ["saxlanıldı", /saxlanıl|həbs (edil|olun)|(?<!\p{L})tutul(ub|du)/u], ["ölüm", /həlak|(?<!\p{L})öl(üb|dü|ən)(?!\p{L})|vəfat/u],
  ["yaralı", /yaralan/u], ["söndürüldü", /söndürül/u], ["hökm", /hökm|məhkum/u], ["istefa", /istefa/u], ["açıldı", /yenidən açıl|bərpa (edil|olun)/u]];
// Adın kökü: ilk 5 hərf — şəkilçili formalar bir kökdür (Paşinyan, Paşinyana, Paşinyanın → «paşin»; Putin, Putinə, Putindən → «putin»;
// Kremldə → «kreml»).
const kok = w => w.toLocaleLowerCase("az").slice(0, 5);
// Mətnin adları və ad zəncirləri. Zəncir — yan-yana duran böyük hərfli sözlər: bir adamın adı və soyadı («Vladimir Putin», «Cey Di Vens»,
// «Alya Beren»). Zəif ad (ZEIF_AD) və kiçik hərfli söz zənciri qırır; 2 hərfli söz («Di») zəncirdə qalır, amma ad deyil. Cümlənin ilk sözü
// ad sayılmır (başlıq böyük hərflə başlayır) — Azərbaycanın yer adından başqa (aşağıda).
// Cümlənin ilk sözü Azərbaycan yer adıdırsa (az-movzu.cjs azYer — düsturla eyni siyahı; zəif adlar — Bakı, Gəncə, Sumqayıt — yenə sayılmır)
// addır (koordinator, 2026-12-06, sahib: «masallı yanğını 2 video var niyə?»): iş 47653574176 «Masallıda mebel sexində yanğın olub» və
// 4 dəqiqə sonra iş 47657005426 «Masallı rayonunda mebel sexi yanub» — hər iki başlıq və gövdə «Masallı…» ilə başlayırdı, izdə yalnız
// «Kosagül» qalırdı (1 ortaq ad < 2), paylaşımdan əvvəlki platforma yoxlaması keçirdi. Nəzarətçi postun başqa yerində «Masallı»nı görüb tutdu.
const yerAdi = w => require("./az-movzu.cjs").azYer(w);
function adZenciri(metn) {
  const ad = new Set(), z = [], yer = new Set();
  // Cümlə başı: nöqtə, sual, nida, iki nöqtə və başlıqdakı tire («… qəza - Ölənlər var»: «Ölənlər» ad deyil).
  for (const c of clean(metn).split(/(?<=[.!?…:])\s+|\s+[-–—]\s+/u)) {
    let cari = [];
    const bagla = () => { if (cari.length) z.push(cari); cari = []; };
    // Dırnaqdakı söz cümlənin əvvəlində də addır: «"Sabah" - "Barselona" matçının …», «“Sabah” bu gün …» (komanda, şirkət).
    [...c.matchAll(/[\p{L}\p{N}]+/gu)].forEach((m, i) => {
      const w = m[0];
      if (!/^\p{Lu}\p{Ll}*$/u.test(w) || zeif(kok(w))) return bagla();
      if ((i === 0 && !/[«"“„']$/u.test(c.slice(0, m.index)) && !yerAdi(w)) || w.length < 3) return;
      const k = kok(w);
      ad.add(k);
      if (yerAdi(w)) yer.add(k);
      if (!cari.includes(k)) cari.push(k);
    });
    bagla();
  }
  return { ad: [...ad], z, yer: [...yer] };
}
const hadiseAdlari = metn => adZenciri(metn).ad;
// Videonun (postun) izi: { ad: güclü adlar (başlıq + mətn), b: başlığın güclü adları, i: mətndəki inkişaf nişanları, z: ad zəncirləri,
// y: Azərbaycan yer adlarının kökləri (adam deyil — eyniIz 2-ci qayda) }.
function hadiseIzi(x) {
  const basliq = clean(x?.title), tam = `${basliq}. ${clean(x?.text || x?.summary || "")}`, metn = tam.toLocaleLowerCase("az");
  // Başlığın da ilk sözü sayılmır: başlıq həmişə böyük hərflə başlayır («Gəmi fırtınaya düşdü» — «gəmi» ad deyil).
  const b = hadiseAdlari(basliq), { ad, z, yer } = adZenciri(tam);
  return { ad: ad.slice(0, 60), b, i: INKISAF.filter(([, re]) => re.test(metn)).map(([k]) => k), z: z.filter(c => c.length > 1).slice(0, 30), y: yer.slice(0, 20) };
}
// İki izin eyni hadisə olub-olmadığı → { ortaq, qrup, niye } və ya null. kohne — əvvəl gedən post (state.hd və ya platformanın siyahısı).
//   1) Ən azı 2 ortaq adam/yer və yeni başlıqda köhnədə olmayan güclü ad yoxdur. Bir adamın adı və soyadı («Vladimir Putin») iki izdə də
//      eyni zəncirdədirsə bir sayılır: Putinin Paşinyanla və Mirziyoyevanın qızı ilə görüşü «vladi, putin» ilə birləşmir.
//   2) Başlıqların güclü adları eynidir (boş deyil) və onlardan biri adamdır — mətnlərdən birində ad-soyad zəncirindədir: «Nikol Paşinyan
//      Rusiyaya səfər edib», «Putin Paşinyana bunu təklif etdi», «Putin və Paşinyan Kremldə …» — üçünün də başlığında yalnız «paşin», mətndə
//      «Nikol Paşinyan» (2026-12-02: üç dəfə getdi, sahib: «bezdirdin məni»). Ölkə adı adam deyil: «Prezidentin səfəri Britaniya mətbuatında»
//      və «Britaniya polisi …» birləşmir (8 günün real postları).
// Köhnə izdə zəncir (z) yoxdursa hər ad ayrıca sayılır (əvvəlki qayda).
function eyniIz(kohne, yeni) {
  const kad = Array.isArray(kohne?.ad) ? kohne.ad : [], ortaq = (yeni?.ad || []).filter(k => kad.includes(k));
  if (!ortaq.length) return null;
  const kb = Array.isArray(kohne?.b) ? kohne.b : [], yb = Array.isArray(yeni?.b) ? yeni.b : [];
  // Yer adı adam deyil (2026-12-06): «Lənkəranda avtomobil 10 yaşlı uşağı vuraraq öldürüb» və «Lənkəranda maşın hasara çırpıldı» —
  // başlıqda yalnız «Lənkəran», mətndə «Lənkəran-Astara» zənciri; ayrı hadisələrdir (8 günün real postları).
  const yer = new Set([...(kohne?.y || []), ...(yeni?.y || [])]);
  const adam = k => !yer.has(k) && [kohne?.z, yeni?.z].some(z => (z || []).some(c => c.length > 1 && c.includes(k)));
  if (yb.length && yb.length === kb.length && yb.every(k => kb.includes(k)) && yb.some(adam)) return { ortaq, qrup: 1, niye: "başlıqda eyni adam" };
  if (yb.some(k => !kad.includes(k))) return null;
  const qosa = (z, a, b) => (z || []).some(c => c.includes(a) && c.includes(b));
  const ana = new Map(ortaq.map(k => [k, k])), tap = k => (ana.get(k) === k ? k : tap(ana.get(k)));
  for (let i = 0; i < ortaq.length; i++) for (let j = i + 1; j < ortaq.length; j++)
    if (qosa(kohne.z, ortaq[i], ortaq[j]) && qosa(yeni.z, ortaq[i], ortaq[j])) ana.set(tap(ortaq[j]), tap(ortaq[i]));
  const qrup = new Set(ortaq.map(tap)).size;
  return qrup >= 2 ? { ortaq, qrup, niye: "ortaq adlar" } : null;
}
// Adsız hadisə (2026-12-09, təcili yolun sınağı: Bizim.Media «Bakıda yol çökdü, avtomobil çuxura düşdü» 09:13 və Axar.az «Bakıda yolun
// çökməsi nəticəsində sürücü avtomobili ilə çuxura düşüb» 09:14 — iki ayrı mənbədən eyni hadisə, 1 dəqiqə arayla IG-yə getdi, nəzarətçi
// bütün paylaşımı dayandırdı). Başlıqlarda xüsusi ad yoxdur (hadiseIzi tutmur), Jaccard da (0,3) az. Ortaq söz kökü (5 hərf, «yol»
// kimi qısa sözlər sayılmır) ən azı 3 və qısa başlığın ən azı 60%-i: eyni hadisə. Yalnız son HADISE_H saatın videoları (state.hd).
// Yalnız son OXSAR_DEQ (45) dəqiqə: iki mənbənin eyni hadisəni paralel verməsi; gündəlik oxşar mövzular (tur nəticələri, proqnozlar) birləşmir.
const OXSAR_DEQ = 45, BASLIQ_ORTAQ_MIN = 3, BASLIQ_ORTAQ_PAY = 0.6;
function basliqOxsar(a, b) {
  const k = t => [...new Set((clean(t).toLocaleLowerCase("az").match(/[\p{L}\p{N}]{4,}/gu) || []).map(w => w.slice(0, 5)))];
  const A = k(a), B = new Set(k(b));
  if (!A.length || !B.size) return null;
  const ortaq = A.filter(w => B.has(w));
  return ortaq.length >= BASLIQ_ORTAQ_MIN && ortaq.length / Math.min(A.length, B.size) >= BASLIQ_ORTAQ_PAY ? { ortaq, qrup: 1, niye: "oxşar başlıq" } : null;
}
// Namizəd son HADISE_H saatda gedən videonun hadisəsidirsə səbəb, deyilsə "".
function hadiseTekrar(x, state, now, env = process.env, { oxsar = false } = {}) {
  if (env.VIDEO_HADISE === "0" || !x || x.tur === "hava") return "";
  const sec = Math.floor(now / 1000), iz = hadiseIzi(x), basliqIz = INKISAF.filter(([, re]) => re.test(clean(x.title).toLocaleLowerCase("az"))).map(([k]) => k);
  for (const [id, o] of Object.entries(state?.hd || {})) {
    if (!o || id === String(x.id) || sec - Number(o.t) >= HADISE_H * 3600) continue;
    const ey = eyniIz(o, iz) || (oxsar && sec - Number(o.t) < OXSAR_DEQ * 60 ? basliqOxsar(o.title, x.title) : null);
    if (!ey) continue;
    const ortaq = ey.ortaq;
    const deq = Math.round((sec - Number(o.t)) / 60), yeni = basliqIz.filter(k => !(o.i || []).includes(k));
    const nece = `${deq} dəq əvvəl «${clean(o.title).slice(0, 80)}» getdi (ortaq adlar: ${ortaq.slice(0, 5).join(", ")})`;
    if (!yeni.length) return `eyni hadisədən video ${nece}; yeni inkişaf yoxdur`;
    if (sec - Number(o.t) < HADISE_YENI_H * 3600) return `eyni hadisədən video ${nece}; yeni inkişaf («${yeni.join(", ")}») var, amma ${HADISE_YENI_H} saat keçməyib`;
  }
  return "";
}

// Platforma postunun gövdəsindən iz üçün yalnız əvvəli (lid, 300 simvol): uzun mətnin dərinliyindəki adlar (əmlak siyahısında «Şəki, Göyçay»)
// başqa xəbərlə birləşməsin.
const GOVDE = 300;
// Postun mətni → başlıq və gövdə. Bizim sabit sətirlər (abunə çağırışı, «Ətraflı: …», səhifə keçidi, kredit, teqlər, son dəqiqə kartının
// «🔴 Son dəqiqə · 16:05» başlığı) çıxarılır: onlar hər postda var, başlıq deyil və hadisə izinə «ortaq ad» kimi düşərdi.
const SABIT = /8ulduz\.az|^#|^(👉\s*)?(Ətraflı|Daha çox|Görüntü|Məlumat|Mənbə)\s*:|https?:\/\/|^🔴\s*Son dəqiqə|^🔔|^👍/iu;
function postHisseleri(metn, { cagiris = "" } = {}) {
  const c = adi(cagiris), s = String(metn || "").split(/\n/).map(clean).filter(x => x && !SABIT.test(x) && (!c || adi(x) !== c));
  return { basliq: s[0] || "", govde: s.slice(1).join(" ") };
}

// Günün icmalı (social.cjs: «Səhər icmalı · 26 noyabr 2026») hadisə deyil: hər gün eyni başlıqla gedir, içində günün bütün adları var.
const ICMAL = /^(Səhər|Axşam) icmalı(?!\p{L})/u;

// Platformanın öz siyahısında təkrar (koordinator, 2026-12-02: «bu gün hesablara 4 eyni hava videosu getmişdi» — paralel seçənlərin hər
// biri öz vəziyyəti ilə hava videosunu hazırladı; vəziyyət yarışından asılı olmayan yoxlama). postlar: platformanın öz son postları
// [{ t (ms), metn }]. Son HADISE_H saatda: eyni başlıq; hava videosunda eyni günün proqnozu (başlığın «:»-dan əvvəlki hissəsi — rəqəmlər
// sonrakı yoxlamada dəyişə bilər); başqa videoda eyni hadisə (hadiseTekrar — başlıq və mətnin ilk abzası). → səbəb və ya "".
// eyniBasliq: false — eyni başlıqlı post təkrar sayılmır, ötürülür (bütün şəbəkələrin birgə siyahısı: eyni xəbər başqa şəbəkədə də gedib).
// sekilsiz: true — şəkilli postlar (p.tip === "sekil") sayılmır. Bir hadisədən 24 saatda ən çox bir şəkilli post və bir video (koordinator,
// 2026-12-03 — real kadrlı video əsas məhsuldur): video yolu yalnız videolara baxır (şəkilli postdan sonra video bir dəfə gedə bilər), şəkilli
// post yolları (social.cjs, son-deqiqe.cjs) hamısına (videodan və ya şəkilli postdan sonra şəkilli post getmir).
// net: postun gedəcəyi şəbəkə (social.cjs, son-deqiqe.cjs; koordinator, 2026-12-06 — nəzarətçinin #675, #679, #681 issue-ları: Facebook-a eyni
// başlıq iki dəfə getdi). eyniBasliq: false yalnız BAŞQA şəbəkədəki eyni başlığı ötürür (eyni xəbər Instagram-da da gedib); eyni şəbəkədə
// eyni başlıq — təkrardır (#679: reel 09:36, link postu 10:04). Eyni şəbəkədə oxşar başlıq da (nəzarətçinin ölçüsü: söz köklərinin Jaccard-ı
// ≥ BASLIQ_J, hər başlıqda ən az BASLIQ_MIN_SOZ kök; #681: «… yağacaq» → «… yağacaq - Xəbərdarlıq», 0,83; #675: «TƏBİB: …» → «… - TƏBİB», 1,00).
const BASLIQ_J = 0.8, BASLIQ_MIN_SOZ = 3;   // paylasim-nezaret.cjs hedd.basliqJ, hedd.basliqMinSoz
function platformaTekrar(x, postlar, now, env = process.env, { cagiris: cg = "", eyniBasliq = true, sekilsiz = false, net = "" } = {}) {
  if (!x || !Array.isArray(postlar)) return "";
  // Sahibin sildiyi video (silinibTekrar): silinən post platformanın siyahısında görünmür, ona görə ayrıca siyahı.
  const sl = silinibTekrar(x, silinibOxu(env), now);
  if (sl) return sl;
  const basliq = adi(cut(x.title, 300)), hava = x.tur === "hava" ? adi(String(x.title || "").split(":")[0]) : "";
  const VB = net ? require("./video-blok.cjs") : null, soz = VB ? VB.sozler(x.title) : [];
  const hd = {};
  for (const [i, p] of postlar.entries()) {
    const t = Number(p?.t);
    if (!Number.isFinite(t) || now - t >= HADISE_H * 3600e3 || t - now > 600e3 || (sekilsiz && p.tip === "sekil")) continue;
    const h = postHisseleri(p.metn, { cagiris: cg }), b = adi(h.basliq);
    if (!b || ICMAL.test(h.basliq)) continue;
    const deq = Math.max(0, Math.round((now - t) / 60e3));
    const bu = net && p.net === net;
    if (b === basliq || adi(cut(h.basliq, 300)) === basliq) {
      if (eyniBasliq) return `eyni başlıqlı post ${deq} dəq əvvəl paylaşılıb`;
      if (bu) return `eyni başlıqlı ${p.tip === "video" ? "video" : "post"} ${deq} dəq əvvəl bu şəbəkədə (${net}) paylaşılıb`;
      continue;
    }
    if (bu && soz.length >= BASLIQ_MIN_SOZ) {
      const ps = VB.sozler(h.basliq), j = ps.length >= BASLIQ_MIN_SOZ ? VB.jaccard(soz, ps) : 0;
      if (j >= BASLIQ_J) return `oxşar başlıqlı ${p.tip === "video" ? "video" : "post"} («${h.basliq.slice(0, 80)}», oxşarlıq ${j.toFixed(2)}) ${deq} dəq əvvəl bu şəbəkədə (${net}) paylaşılıb`;
    }
    if (hava && b.startsWith(hava)) return `bu günün hava videosu («${h.basliq.slice(0, 80)}») ${deq} dəq əvvəl paylaşılıb`;
    hd[`platforma-${i}`] = { t: Math.floor(t / 1000), title: h.basliq, ...hadiseIzi({ title: h.basliq, text: h.govde.slice(0, GOVDE) }) };
  }
  const h = hadiseTekrar(x, { hd }, now, env, { oxsar: true });
  return h ? `platformada ${h}` : "";
}

// --- Sahibin sildiyi videolar və köhnə hadisə (sahib, 2026-12-09) -------------------------------------------------------------------------
// «Yük maşını» videosu (iş 48226026206, Oxu.az Instagram klipi, IG DgttUfwAQzp): başqa saytlar onu bir gün əvvəl vermişdi, sahib postu sildi.
// Silinən post platformanın siyahısında artıq görünmür (platformaTekrar onu tutmur) — elementi yenə paylaşmamaq üçün əl ilə siyahı:
// .github/video-silinib.json { items: [{ id, title, text, urls: [...], tarix, qeyd }] }. Nömrə və ünvan uyğunluğu həmişəlikdir; eyni hadisə
// (eyniXeber) SILINIB_GUN gün ərzində tutulur — eyni yerdə sonrakı başqa hadisə həmişəlik bağlanmasın. Söndürmək: VIDEO_SILINIB=0.
const SILINIB_FAYL = require("path").join(__dirname, "..", "video-silinib.json"), SILINIB_GUN = 14;
function silinibOxu(env = process.env) {
  if (env.VIDEO_SILINIB === "0") return [];
  try { const j = JSON.parse(require("fs").readFileSync(env.VIDEO_SILINIB_FAYL || SILINIB_FAYL, "utf8")); return Array.isArray(j?.items) ? j.items.filter(o => o && typeof o === "object") : []; }
  catch { return []; }
}
// Ünvanın müqayisə forması: sxemsiz, «www.»-suz, sorğusuz, sonda «/»-suz, kiçik hərflə (Instagram qısa kodu böyük-kiçik hərfə həssasdır — saxlanır).
const unvan = u => String(u || "").trim().replace(/^https?:\/\//i, "").replace(/^(www|m|mobile)\./i, "").replace(/[?#].*$/, "").replace(/\/+$/, "");
const unvanlar = x => [x?.url, x?.link, x?.sourceUrl, x?.menbeUrl, x?.menbeVideo?.url, x?.menbeVideo?.link, x?.esli?.url, ...(Array.isArray(x?.urls) ? x.urls : [])].map(unvan).filter(Boolean);
// Eyni xəbər (başqa saytın eyni hadisə haqqında başlığı): hadiseIzi/eyniIz tutursa və ya ən azı 1 ortaq güclü ad (yer, adam) və onun
// yanında ən azı 2 ortaq məzmun kökü (4 hərf; ümumi sözlər sayılmır). «Buzovnada küçəni su basdı, kamaz hasarı uçurdu» (Report.az) və
// «Bakıda yük maşınının yaratdığı dalğa hasarı uçurub» (mətndə Buzovna) — buzo + hasa, uçur. «Lənkəranda maşın hasara çırpıldı» ortaq adsızdır.
const UMUMI4 = new Set(("vide olub edib veri baş etdi olan kimi üçün daha sonr zama görü kame hadi qəsə şəhə rayo kənd əraz yerd yerl " +
  "bild xəbə məlu ilə barə artı haqq gün saat dəqi ayın ilin bu gü").split(" "));
const kok4 = s => [...new Set((clean(s).toLocaleLowerCase("az").match(/[\p{L}\p{N}]{4,}/gu) || []).map(w => w.slice(0, 4)).filter(w => !UMUMI4.has(w)))];
function eyniXeber(a, b) {
  if (!a || !b) return null;
  const ia = hadiseIzi(a), ib = hadiseIzi(b), ey = eyniIz(ia, ib) || eyniIz(ib, ia);
  if (ey) return { niye: `ortaq adlar: ${ey.ortaq.slice(0, 4).join(", ")}` };
  const ad = ia.ad.filter(k => ib.ad.includes(k));
  if (!ad.length) return null;
  const adK = new Set(ad.map(k => k.slice(0, 4)));
  const ka = kok4(`${clean(a.title)} ${clean(a.text || a.summary || "").slice(0, GOVDE)}`), kb = new Set(kok4(`${clean(b.title)} ${clean(b.text || b.summary || "").slice(0, GOVDE)}`));
  const ortaq = ka.filter(k => kb.has(k) && !adK.has(k));
  return ortaq.length >= 2 ? { niye: `ortaq ad ${ad.slice(0, 2).join(", ")}, ortaq sözlər ${ortaq.slice(0, 4).join(", ")}` } : null;
}
// Namizəd sahibin sildiyi elementdirsə səbəb, deyilsə "".
function silinibTekrar(x, list, now = Date.now()) {
  if (!x || !Array.isArray(list) || !list.length) return "";
  const id = String(x.id || ""), xu = new Set(unvanlar(x));
  for (const o of list) {
    const ad = clean(o.title).slice(0, 80) || String(o.id || "");
    if (id && o.id && String(o.id) === id) return `sahib bu videonu silib («${ad}», ${o.tarix || "?"}) — bir də paylaşılmır`;
    const ou = unvanlar(o).find(u => xu.has(u));
    if (ou) return `sahib bu mənbə videosunu silib («${ad}», ${ou}) — bir də paylaşılmır`;
    const t = Date.parse(o.tarix || "");
    if (x.tur === "hava" || (Number.isFinite(t) && now - t > SILINIB_GUN * 86400e3)) continue;
    const e = eyniXeber(o, x);
    if (e) return `sahibin sildiyi videonun hadisəsidir («${ad}»; ${e.niye}) — bir də paylaşılmır`;
  }
  return "";
}

// Köhnə hadisə (sahib, 2026-12-09: «yük maşını» səhər 08:21-də getdi, mənbədə gecə 00:39-da, başqa saytlarda bir gün əvvəl çıxmışdı):
// avtomatik seçilən xəbər videosu hadisənin İLK görünməsindən VIDEO_KOHNE_DEQ (180) dəqiqə sonra getmir. İlk görünmə — namizədin öz dərc
// vaxtı, onun lentdəki qrupu (alts) və eyni hadisə haqqında lentdəki (data/news.json) və saytların YouTube videolarındakı (data/video.json)
// ən erkən dərc. Sahibin göndərdiyi (sahib) və xəbər olmayan videolar (hava, kino, maraqlı, hesab, futbol) sayılmır. Söndürmək: VIDEO_KOHNE_DEQ=0.
const KOHNE_TUR = new Set(["", "xeber", "kanal", "x", "dunya", "qaynar"]);
function ilkGorunme(x, { articles = [], videolar = [] } = {}) {
  let ilk = { t: Date.parse(x?.publishedAt || ""), menbe: x?.source || x?.channel || "mənbə", title: clean(x?.title) };
  if (!Number.isFinite(ilk.t)) ilk = { t: Infinity, menbe: "", title: "" };
  const bax = (o, menbe) => { const t = Date.parse(o?.publishedAt || ""); if (Number.isFinite(t) && t < ilk.t) ilk = { t, menbe, title: clean(o.title) }; };
  for (const a of Array.isArray(x?.alts) ? x.alts : []) bax(a, a?.source || "lentdəki qrup");
  for (const a of [...(articles || []), ...(videolar || [])]) {
    if (!a || !(Date.parse(a.publishedAt || "") < ilk.t)) continue;
    if ((a.id && a.id === x?.id) || unvanlar(a).some(u => unvanlar(x).includes(u)) || eyniXeber(x, a)) bax(a, a.source || a.channel || "?");
  }
  return Number.isFinite(ilk.t) ? ilk : null;
}

/* İlk mənbədən 120 s hədəf. 4 dəqiqəlik sərt kəsim (2026-12-12) seçimi boşaldırdı: saatın zəmanəti
   axtarışı 180/720 dəqiqəyə açır, namizəd isə 4 dəqiqədən köhnə və ya vaxtı bilinməyən kimi atılırdı.
   Hazırlıq həddi AZ_YAS_DEQ / DX_YAS_DEQ-dir, heç vaxt VIDEO_KOHNE_DEQ-dən (180) dar deyil.
   Vaxtı olmayan namizəd ilk görünmə (gs) təzədirsə qalır. Saatlarla əvvəl çıxmış hadisə kohneRedd ilə düşür.
   XEBER_MS təcili lentin və 120 s ölçüsünün həddi olaraq qalır. */
const XEBER_MS = 240000;
const numE = (v, d) => { const n = Number(v); return Number.isFinite(n) ? n : d; };
function muddetMs(env = process.env, xLent = false) {
  const teze = numE(xLent ? env.DX_YAS_DEQ : env.AZ_YAS_DEQ, xLent ? 180 : 30);
  const kohne = env.VIDEO_KOHNE_DEQ == null || env.VIDEO_KOHNE_DEQ === "" ? 180 : numE(env.VIDEO_KOHNE_DEQ, 180);
  if (!(kohne > 0)) return teze > 0 ? teze * 60e3 : 0;
  return Math.max(teze > 0 ? teze : 0, kohne) * 60e3;
}
function gorulmeMs(c, now = Infinity) {
  const g = Number(c?.gs);
  if (!Number.isFinite(g) || g <= 0) return 0;
  const ms = g < 1e12 ? g * 1000 : g;
  return ms > 0 && ms <= now ? ms : 0;
}
// Avtomatik namizədləri fayl endirmədən və mətn hazırlamadan əvvəl süz.
// X lentində xəbər və vaxtdan asılı olmayan videolar birlikdədir. Mövzusu
// naməlum, hadisə bildirən və ya son vaxtı əvvəldən qoyulmuş video xəbər sayılır.
const DAIMI_X = new Set(["maraqli", "elm", "yemek", "kino"]);

// Təsdiq üçün təklif də seçim tarixçəsidir. Şəxsi linklər və xəbərlər bu sıraya daxil deyil.
const daimiNov = [
 ["temir",/təmir|təmirçi|bərpa (?:üçün|et|ed)|xamıt|santexnik|təkər|şinlər|tikinti|ustanın|usta\s|məişət fənd|repair|plumb|restor(?:e|ation)|fixing|tamir|ремонт/u],
 ["metbex",/aşpaz|mətbəx|yemək|resept|bişir|şirniyyat|cooking|recipe|yemek/u],
 ["tebiet",/təbiət|heyvan|quşlar|balina|zürafə|sualtı|dəniz canlı|vəhşi|wildlife|animals?|nature|hayvan/u],
 ["kino",/teatr|kinosu|filmdən|kino|aktyor|səhnə|tamaşa/u],
 ["yumor",/yumor|gülməli|zarafat|komedi|funny|comedy/u],
 ["senet",/rəssam|heykəl|rəsm|sənət|xalça|toxuculuq|ustalıq|əl işi|origami|painting|sculpture/u],
 ["idman",/idman|futbol|gimnast|akrobat|basketbol|məşq|rekord/u],
 ["elm",/təcrübə|riyazi|fizika|illüziya|elmi|izah|experiment|illusion/u],
 ["seyahet",/səyahət|gəzinti|mənzərə|şəlalə|turizm|tarixi|muzey|landscape/u]
];
function teklif(x) {
  if(!x || x.sahibId || x.sahibBot || (x.sahib && x.tur!=="hesab") || x.elIle || x.sinaq ||
     x.tur==="hava" || avtomatikXeber(x)) return null;
  const metn=[x.title,x.qisa,x.text,x.izah,x.menbeMetn,x.esli?.metn,x.movzu].filter(Boolean).join(" ").toLocaleLowerCase("az");
  const k=daimiNov.find(([,r])=>r.test(metn))?.[0] || ({yemek:"metbex",avto:"avto",tikinti:"temir",kino:"kino",elm:"elm",idman:"idman"})[x.movzu||x.tur] || "diger";
  const h=String(x.muellif || x.esli?.hesab || String(x.sourceUrl||"").match(/(?:x\.com|twitter\.com|t\.me)\/([\w.]+)\//i)?.[1] ||
    x.menbeVideo?.kredit?.match(/@([\w.]+)/)?.[1] || x.source || "").toLowerCase().replace(/^@/,"").replace(/\s*\(x\)$/,"").trim().slice(0,60);
  return {k,h};
}
function teklifSay(state,now) {
  const t=Math.floor(now/1000),gun=s=>Math.floor((s+14400)/86400);
  const say=new Map(),hesab=new Set(),son=[];
  const rows=Object.entries(state.pn||{}), done=new Set(rows.map(([,e])=>Number(e?.sc)));
  for(const [ts,e] of Object.entries(state.sn||{}))if(e.teklif && t-ts<5400 && !done.has(Number(ts)))rows.push([ts,e]);
  for(const [ts,e] of rows.sort((a,b)=>+b[0]-a[0])) {
    if(!e?.teklif || +ts>t || t-ts>=86400)continue;
    const {k,h}=e.teklif;
    if(son.length<3)son.push(e.teklif);
    if(gun(+ts)!==gun(t))continue;
    if(h)hesab.add(h);
    say.set(k,(say.get(k)||0)+1);
  }
  return {say,hesab,son};
}
function teklifBal(q,tarix) {
  if (!q) return 0;
  const {say,hesab,son}=tarix, n=say.get(q.k)||0;
  if(q.h && (hesab.has(q.h)||son.some(z=>z.h===q.h)))return Infinity;
  if(son[0]?.k===q.k || n >= (q.k==="temir"?1:2))return Infinity;
  return n*4+Number(son.some(z=>z.k===q.k));
}
function teklifSira(list,sec,state,now) {
  const tarix=teklifSay(state,now);
  const ranked=list.map(c=>({c,b:teklifBal(teklif(sec(c)),tarix)}));
  const onde=ranked.filter(o=>Number.isFinite(o.b)).sort((a,b)=>a.b-b.b).map(o=>o.c);
  const sonda=ranked.filter(o=>!Number.isFinite(o.b)).map(o=>o.c);
  return [...onde,...sonda];
}
function teklifBlok() {
  return "";
}

function daimiX(x) {
  if ((x.tur || x.kind) !== "x" || !DAIMI_X.has(x.movzu) || x.qaynar || x.tecili || x.xeberSon != null) return false;
  const text = clean([x.title, x.text, x.izah, x.menbeMetn].filter(Boolean).join(" ")).toLocaleLowerCase("az");
  if (!text || !(x.movzu === "yemek" || /(?:heyvanlar|təbiət mənzər|sualtı həyat|quşların|vəhşi təbiət|rəssam|heykəl|xalça|əl işi|rəsm çək|gülməli|yumor|komediya|teatr|filmdən|akrobat|gimnast|tarixi abidə|muzey|səyahət|şəlalə|origami|wildlife|sculpture|painting|necə|təmir|üsul|bacarıq|hazırlan|mexanizm|nümayiş|zarafat|məişət|əyləncəli|təcrübə|praktik|faydalı|iş prinsipi|riyazi|izah|texnika|məsləhət|sənət|illüziya|ixtira|animasiya|səhnə)/u.test(text))) return false;
  return !/(?:son dəqiqə|bu gün|dünən|sabah|hazırda|az əvvəl|təcili|xəbər|hadisə|baş ver|qəza|hücum|partlayış|yanğın|zəlzələ|həlak|yaralan|həbs|müharibə|bəyanat|elan etd|açıqla|təqdim et|prezident|nazir|breaking news)/u.test(text);
}
function vaxtindaOlanlar(pool, now, env, log, xLent = false) {
  if (env.VIDEO_XEBER_CANLI !== "1") return pool;
  const pencere = muddetMs(env, xLent);
  const list = pool.filter(c => {
    const at = Number(c.at), var_ = Number.isFinite(at) && at > 0 && at <= now;
    if (xLent && var_ && daimiX({ tur: "x", movzu: c.x?.m, title: c.c || c.title })) return true;
    const vaxt = var_ ? at : gorulmeMs(c, now);
    if (!(vaxt > 0) || vaxt > now) return false;
    return !(pencere > 0 && now - vaxt > pencere);
  });
  log("video: hovuz vaxt — " + list.length + "/" + pool.length + (xLent ? " (X)" : ""));
  if (xLent && list.length) log("video: X vaxt yoxlamasından keçdi — " + list.length + " / " + pool.length);
  if (list.length < pool.length) log("video: dərc vaxtı keçmiş və ya bilinməyən " + (pool.length - list.length) + " namizəd hazırlıqdan əvvəl ötürüldü");
  return list;
}
function xeberSon(x, env = process.env, context) {
  if (!x || x.sinaq || x.sahib || x.sahibId || !KOHNE_TUR.has(String(x.tur || x.kind || "")) || daimiX(x)) return null;
  if (env.VIDEO_XEBER_CANLI !== "1" && x.xeberSon == null) return null;
  const ilk = ilkGorunme(x, context)?.t;
  const qaynar = Date.parse(x.qaynar?.ilk || "");
  const gs = gorulmeMs(x);
  let vaxt = Math.min(Number.isFinite(ilk) ? ilk : Infinity, Number.isFinite(qaynar) ? qaynar : Infinity);
  if (!Number.isFinite(vaxt) && gs) vaxt = gs;
  const pencere = muddetMs(env, ["dunya", "x"].includes(String(x.tur || x.kind || "")));
  if (!(pencere > 0)) return x.xeberSon ?? null;
  const son = Math.min((Number.isFinite(vaxt) ? vaxt : NaN) + pencere, x.xeberSon ?? Infinity);
  return Number.isFinite(son) ? son : 0;
}
function vaxtRedd(son, now = Date.now(), env = process.env) {
  if (son == null) return "";
  const ufuk = Math.max(muddetMs(env, false), muddetMs(env, true), numE(env.ZEMANET_DX_DEQ, 720) * 60e3) + 600e3;
  if (!son || son > now + ufuk) return "xəbərin ilk dərc vaxtı etibarsızdır";
  return now >= son ? "dərc vaxtı keçib — gecikmiş paylaşım dayandırıldı" : "";
}
function kohneRedd(x, { articles = [], videolar = [], now = Date.now(), env = process.env } = {}) {
  const hedd = Number(env.VIDEO_KOHNE_DEQ ?? 180);
  if (!x || x.sahib || x.sahibId || !(hedd > 0) || !KOHNE_TUR.has(String(x.tur || "")) || daimiX(x)) return "";
  const ilk = ilkGorunme(x, { articles, videolar });
  if (!ilk) return "";
  const deq = Math.round((now - ilk.t) / 60e3);
  if (deq <= hedd) return "";
  const kim = ilk.title && ilk.title !== clean(x.title) ? `${ilk.menbe}: «${ilk.title.slice(0, 80)}»` : ilk.menbe;
  return `köhnə hadisə — ilk dəfə ${deq} dəq əvvəl çıxıb (${kim}), hədd ${hedd} dəq`;
}

// Avtomatik dərc üçün müsbət xəbər əlaməti tələb olunur. Sahibin tapşırığı
// və ya "təcili" işarəsi ayrıca paylaşım razılığı deyil.
function avtomatikXeber(x) {
  if (!x?.id || x.sahibId || x.sahib || x.sahibBot || x.elIle || x.sinaq || !Date.parse(x.publishedAt)) return false;
  if (x.tur==="hava") return (!x.kind || x.kind==="hava") && x.id==="hava-"+x.day && /^\d{4}-\d{2}-\d{2}$/.test(x.day) &&
    x.link==="https://8ulduz.az/bolme/hava/" && !!x.baki && Array.isArray(x.bolgeler) && x.bolgeler.length>0 && x.kredit==="Hava: Open-Meteo, model proqnozu";
  if (!x.sourceUrl) return false;
  const tur = x.tur || x.kind || "";
  if (x.kind && x.tur && x.kind !== x.tur) return false;
  if (["kino","elm","maraqli","yemek","texnologiya"].includes(x.movzu)) return false;
  if (tur === "x") return x.movzu === "xeber";
  if (tur === "kanal") return Boolean(x.xeber || x.qaynar || x.movzu === "xeber");
  return ["xeber","dunya","qaynar"].includes(tur) || (!tur && Boolean(x.category && x.source));
}
function paketIz(file, run) {
  const fs = require("node:fs"), path = require("node:path");
  if (!/^\d{5,25}$/.test(String(run)) || path.basename(file) !== "video.mp4") throw Error("Paket tanınmadı");
  const h = require("node:crypto").createHash("sha256").update(String(run));
  for (const name of ["xeber.json","video.json","video.mp4"]) {
    const b = fs.readFileSync(path.join(path.dirname(file),name));
    h.update(":" + b.length + ":").update(b);
  }
  return h.digest("hex");
}
function icaze(x, file, env = process.env) {
  if (env.GITHUB_ACTIONS !== "true" && !env.VIDEO_TESDIQ) return true;
  try {
    if (env.VIDEO_TESDIQ) return env.VIDEO_TESDIQ === paketIz(file,env.SONRA_RUN);
    const dir = require("node:path").dirname(file);
    const original = JSON.parse(require("node:fs").readFileSync(require("node:path").join(dir,"xeber.json"),"utf8"));
    if (!avtomatikXeber(original) || original.id !== x.id || x.sahib || x.sahibId || x.sahibBot) return false;
    if (x.kind && x.kind !== (original.kind || original.tur || "xeber")) return false;
    return true;
  } catch { return false; }
}
module.exports = { teklif, teklifSay, teklifBlok, teklifSira, avtomatikXeber, paketIz, icaze,  texnologiya, vaxtindaOlanlar, xeberSon, vaxtRedd, XEBER_MS, muddetMs, basliqOxsar, silinibOxu, silinibTekrar, eyniXeber, ilkGorunme, kohneRedd, SILINIB_GUN, unvan, HADISE_H, HADISE_YENI_H, ZEIF_AD, INKISAF, kok, adZenciri, hadiseAdlari, hadiseIzi, eyniIz, hadiseTekrar, SABIT, postHisseleri, GOVDE, ICMAL, platformaTekrar, BASLIQ_J, BASLIQ_MIN_SOZ, clean, adi };
