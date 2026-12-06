// Video təkrarı — hadisənin izi və platformanın öz siyahısı (sosial-video.cjs, youtube.cjs, tiktok.cjs). Asılılığı yoxdur: YouTube və
// TikTok işlərinin seyrək checkout-u yalnız bu faylı əlavə edir (2026-12-02, hava videosunun 4+8 təkrarından sonra).
"use strict";
const clean = s => String(s ?? "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();   // social.cjs clean ilə eyni
const cut = (s, n) => { s = clean(s); return s.length <= n ? s : s.slice(0, n - 1).replace(/\s+\S*$/, "") + "…"; };   // social.cjs cut ilə eyni
const adi = s => clean(s).toLocaleLowerCase("az");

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
// Namizəd son HADISE_H saatda gedən videonun hadisəsidirsə səbəb, deyilsə "".
function hadiseTekrar(x, state, now, env = process.env) {
  if (env.VIDEO_HADISE === "0" || !x || x.tur === "hava") return "";
  const sec = Math.floor(now / 1000), iz = hadiseIzi(x), basliqIz = INKISAF.filter(([, re]) => re.test(clean(x.title).toLocaleLowerCase("az"))).map(([k]) => k);
  for (const [id, o] of Object.entries(state?.hd || {})) {
    if (!o || id === String(x.id) || sec - Number(o.t) >= HADISE_H * 3600) continue;
    const ey = eyniIz(o, iz);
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
  const h = hadiseTekrar(x, { hd }, now, env);
  return h ? `platformada ${h}` : "";
}

module.exports = { HADISE_H, HADISE_YENI_H, ZEIF_AD, INKISAF, kok, adZenciri, hadiseAdlari, hadiseIzi, eyniIz, hadiseTekrar, SABIT, postHisseleri, GOVDE, ICMAL, platformaTekrar, BASLIQ_J, BASLIQ_MIN_SOZ, clean, adi };
