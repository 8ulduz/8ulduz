// Dil qapısı (sahib, 2026-11-29: «Türk videoda daşqın yerinə taşkın yazır və oxuyur. Başqa videoda COP 31 cop oxuyur və digər çoxlu
// səhvlər var. … Düzgün yazan və oxuyan birdəfəlik həll tap.»). Sabit nümunələr tests/fixtures/dil-qapi.json-dadır: bir dəfə tutulan
// səhv bir də keçməsin. Oxunuş tərəfi (dil_oxu.py) tests/test_dil_oxu.py-dədir.
"use strict";
const test = require("node:test"), assert = require("node:assert/strict");
const fs = require("fs"), path = require("path"), os = require("os");
const root = path.join(__dirname, "..");
const read = f => fs.readFileSync(path.join(root, f), "utf8");
const DY = require("../.github/scripts/dil-yoxla.cjs");
const DL = require("../.github/scripts/dil-lugat.cjs");
const VS = require("../.github/scripts/video-ssenari.cjs");
const F = require("./fixtures/dil-qapi.json");
const L = DY.lugat("az");
const sinifler = r => [...new Set(r.subheli.map(x => x.nov))];

test("dil qapısı: every recorded mistake is refused — the owner's «taşkın», «dere», Turkish sentences, text without ə ı ö ü ş ç ğ, unknown abbreviations", () => {
  assert.ok(F.sehv.length >= 25, "sabit səhv nümunələri azalıb");
  let sonda = 0;
  for (const x of F.sehv) {
    const r = DY.metnYoxla({ basliq: x.basliq, metn: x.metn });
    assert.equal(r.kecir, false, `keçdi: ${x.basliq}`);
    if (!DY.videoYoxla({ title: x.basliq, text: x.metn }).kecir) sonda++;
    for (const s of x.sinif) assert.ok(sinifler(r).includes(s), `${x.basliq}: «${s}» sinfi tapılmadı (${sinifler(r)})`);
    const tapilan = new Set(r.subheli.map(q => q.soz));
    for (const w of x.soz) assert.ok(tapilan.has(w), `${x.basliq}: «${w}» tapılmadı`);
    assert.match(r.sebeb, /«/);
  }
  // Son qapı (mənbəsiz; cümlə başındakı böyük hərfli sözü ad sayır) da demək olar hamısını saxlayır — seçimdən yan keçən yol üçün.
  assert.ok(sonda >= F.sehv.length - 2, `son qapı ${F.sehv.length} nümunədən yalnız ${sonda}-ni saxlayır`);
  const tgrt = F.sehv.find(x => x.basliq.startsWith("Sanliurfada"));
  assert.ok(tgrt && !DY.videoYoxla({ title: tgrt.basliq, text: tgrt.metn }).kecir, "12:17 videosu (nöqtəsiz mətn) son qapıda saxlanmalıdır");
  // Sahibin iki sözü: qarşılığı ilə (Gemini-yə düzəliş üçün gedir).
  const r = DY.yaziYoxla("Güclü yağışdan sonra dere daşıb. Taşkın nəticəsində avtomobillər suya qərq olub.");
  assert.deepEqual(r.subheli.map(x => [x.soz, x.nov, x.teklif]), [["dere", "turk", "dere → dərə"], ["Taşkın", "turk", "taşkın → daşqın"]]);
  // Şəkilçili forma da tutulur; düzgün yazılışı keçir.
  assert.equal(DY.yaziYoxla("Taşkından sonra yollar bağlanıb.").subheli[0].nov, "turk");
  assert.equal(DY.yaziYoxla("Daşqından sonra dərə kənarındakı yollar bağlanıb.").subheli.length, 0);
});

test("dil qapısı: correct texts pass — a week of real videos and hard but correct spellings (no false alarm)", () => {
  assert.ok(F.duz.length >= 40, "düzgün nümunələr azalıb");
  for (const x of F.duz) {
    const r = DY.metnYoxla({ basliq: x.basliq, metn: x.metn, menbe: x.menbe || "" });
    assert.equal(r.kecir, true, `saxlandı: ${x.basliq} — ${r.sebeb}`);
  }
});

test("dil qapısı: a word is known only if it is built from a dictionary root with Azerbaijani suffixes in Azerbaijani order", () => {
  const taniyir = w => DY.taniyir(L, w);
  for (const w of ["evlərimizdədir", "gəlmədiklərini", "görməkdədir", "uşaqlarının", "babasıgilə", "tonadək", "evdəkilər", "gələcəyəm", "oxuyurdum",
    "təşkilatlandırılmış", "zərərsizləşdirilməsi", "yaxınlaşdıqca", "keçiriləcək", "oğlu", "ağzı", "gedir", "edir", "gəldim", "gəlsək", "gəlsinlər",
    "qadınlararası", "administrasiyanı", "bildirib", "açıqlanıb", "daşqın", "dərə", "üçün"]) assert.ok(taniyir(w), `tanımadı: ${w}`);
  // Türk şəkilçisi (-yor, -ler, -ecek, -mek), sıranı pozan düzülüş, ahəngi pozan şəkilçi, nöqtəsiz yazılış.
  for (const w of ["geliyor", "evler", "gelecek", "gelmek", "evlar", "kitablər", "xakasıya", "muddetde", "surucusunun", "taşkın", "dere", "kaza", "hastane", "yapıyor"])
    assert.ok(!taniyir(w), `tanıdı: ${w}`);
  assert.deepEqual(DY.yol(L, "evlərimizdədir"), ["ev(ad)", "+lər", "+imiz", "+də", "+dir"]);
  assert.deepEqual(DY.yol(L, "gəlmədiklərini"), ["gəl(fel)", "+mə", "+dik", "+lər", "+in", "+i"]);
  // Nöqtəsiz yazılış yalnız e i o u s c g → ə ı ö ü ş ç ğ istiqamətində bərpa olunur («furşet» «fürsət» deyil).
  assert.equal(DY.noqteli(L, "muddetde"), "müddətdə");
  assert.equal(DY.noqteli(L, "ıstanbul"), "istanbul");
  assert.equal(DY.noqteli(L, "furşet"), "");
  // Yazı səhvi: bir hərf fərqi, yalnız uzun sözdə və arxivdə tez-tez keçən formaya görə (korpus.txt, tezlik.txt).
  assert.equal(DY.oxsar(L, "prezidneti"), "prezidenti");
  assert.equal(DY.oxsar(L, "istiandla"), "istinadla");
  assert.equal(DY.oxsar(L, "program"), "proqram");
  assert.equal(DY.oxsar(L, "malahov"), "", "nadir soyad yazı səhvinin düzgün forması sayılmır");
  // Lüğətdən düzələn, amma arxivdə işlənməyən forma təklif olunmur: təsadüfi oxşarlıq düzgün sözü pozur («hepardlar» → «gepardlar»).
  assert.equal(DY.oxsar(L, "hepardlar"), "");
  assert.equal(DY.oxsar(L, "stadondan"), "", "nadir forma təklif olunmur — söz yenə şübhəlidir, Gemini təklifsiz düzəldir");
  assert.ok(L.tezlik.size > 3000, "tezlik.txt oxunmayıb");
  // 2026-11-29, iş 46296001211: düzgün «proyektoru» baza lüğətin köhnə «projektor» kökünə görə «yazı səhvi ola bilər (projektoru)»
  // sayıldı və Gemini başlığı pozdu («…portativ projektoru imkanları»). «proyektor» elave.txt-də, «projektor» cixar.txt-dədir.
  const pr = DY.metnYoxla({ basliq: "Çin istehsalı olan kiçik ölçülü portativ proyektorun imkanları",
    metn: "Çin istehsalı olan kiçik ölçülü portativ proyektoru sınaqdan keçiriblər. Proyektorun parlaqlığı kifayət qədər yüksəkdir və qiyməti münasibdir. Cihaz divara böyük təsvir verir və batareya ilə işləyir." });
  assert.deepEqual([pr.subheli.length, pr.kecir, pr.duzelt], [0, true, false]);
  assert.equal(DY.taniyir(L, "projektoru"), false, "köhnə yazılış lüğətdən çıxarılıb");
  const kohne = DY.yaziYoxla("Hadisə şəhərin mərkəzində baş verib. Köhnə projektoru satışa çıxarıblar və polis araşdırma aparır.");
  assert.deepEqual(kohne.subheli.map(x => [x.soz, x.nov]), [["projektoru", "namelum"]]);
  assert.ok(DY.taniyir(L, "skandalı") && !DY.turkdur(L, "skandalı", true), "«skandal» Azərbaycan sözüdür");
});

test("dil qapısı: classes — hard ones stop one word, soft ones allow two, names only note; the title is not read aloud", () => {
  assert.deepEqual([...DY.SERT].sort(), ["dil", "herf", "qisaltma", "turk", "yazilis"]);
  assert.equal(DY.YUMSAQ_MAX, 2);
  const T = "Hadisə şəhərin mərkəzində baş verib. Polis araşdırma aparır. Yaralılar xəstəxanaya çatdırılıb. ";
  assert.equal(DY.yaziYoxla(T + "Qonaqlara tosterlərlə hədiyyə verilib.").kecir, true, "bir naməlum söz keçir");
  const uc = DY.yaziYoxla(T + "Orada zumbalaq, bırtıldaq və kəpşəndir satılır.");
  assert.equal(uc.kecir, false);
  assert.deepEqual(sinifler(uc), ["namelum"]);
  // Ad: cümlə ortasında böyük hərflə — saxlamır; mənbədə varsa heç qeyd də olmur. Türk siyahısı addan üstündür.
  const ad = DY.yaziYoxla(T + "Hadisəni Kvarçelidze və Mtskhetiani açıqlayıb.");
  assert.equal(ad.kecir, true);
  assert.deepEqual(sinifler(ad), ["ad"]);
  assert.equal(DY.yaziYoxla(T + "Hadisəni Kvarçelidze açıqlayıb.", { menbe: "Police chief Kvarchelidze said" }).subheli.length, 0);
  // Xarici yazılışlı ad: saxlamır, amma mətn Gemini-yə bir dəfə qaytarılır (duzelt).
  const x = DY.yaziYoxla(T + "Mahnını Whitehouse ifa edib.");
  assert.equal(x.kecir, true);
  assert.equal(x.duzelt, true);
  assert.deepEqual(sinifler(x), ["xarici"]);
  // Başlıq oxunmur: böyük hərfli vurğu və naməlum qısaltma yalnız mətndə (oxunan yerdə) saxlayır.
  assert.equal(DY.metnYoxla({ basliq: "ŞOK: CGT tətil elan etdi", metn: T }).kecir, true);
  assert.equal(DY.metnYoxla({ basliq: "Tətil", metn: T + "CGT tətil elan edib." }).kecir, false);
  // Azərbaycan hərfli qısaltma (ÜDM, ƏDV), oxunuş lüğətindəki qısaltma, tək hərf + rəqəm tanınır.
  assert.equal(DY.yaziYoxla(T + "ÜDM və ƏDV artıb. NATO, UEFA, DTX, G20, F-16, 5G, COP31, Cop31 və Covid-19 müzakirə olunub.").subheli.length, 0);
  // «ə» payı: türkcə və nöqtəsiz mətn bütöv saxlanır.
  const tr = DY.yaziYoxla("Üsküdar sahilinde lodosun etkisiyle denizde yükselen dalgaları gören üç genç, hatıra fotoğrafı çekilmek için kıyıda poz verdi. Bu sırada metrelerce yükselen bir dalga aniden kıyıya vurdu ve gençler sular altında kaldı.");
  assert.ok(sinifler(tr).includes("dil") && sinifler(tr).includes("turk"));
  // Ad türk xəbərlərinin söz siyahısına görə türkcə sayılmır («Muhtar», «Özel»), qısa söz uzun adı tutmur («abd» — «Abdullazadə»),
  // ingilis sözü nöqtəsiz yazılış deyil («Investment»). turk.txt-yə dəqiq uyğunluq adda da saxlayır («Gürcistan»).
  assert.equal(DY.yaziYoxla(T + "Bunu Özgür Özel, Muhtar Abdullazadənin vəkili və Pasha Investment şirkəti bildirib.").kecir, true);
  assert.deepEqual(sinifler(DY.yaziYoxla(T + "Oyun Gürcistan paytaxtında keçirilib.")), ["turk"]);
  // Yumşaq sinif kökə görə sayılır; azərbaycanca mənbənin öz sözü naməlum deyil, türkcə mənbənin sözü isə güzəşt almır.
  const dord = T + "Zumbalaq, zumbalağı, zumbalaqdan və zumbalaqlar barədə danışılıb.";
  assert.equal(DY.yaziYoxla(dord).kecir, true, "bir kökün dörd forması bir naməlum sözdür");
  const azMenbe = "Bakının mərkəzindəki restoranda kəpşəndir, bırtıldaq və zumbalaq bişirilir. Restoranın sahibi deyir ki, xəmiri hər səhər əl ilə yoğururlar, içliyi isə təzə göyərtidən hazırlayırlar. Görüntülər sosial şəbəkələrdə geniş yayılıb və maraqla qarşılanıb.";
  assert.equal(DY.yaziYoxla(T + "Orada zumbalaq, bırtıldaq və kəpşəndir satılır.", { menbe: azMenbe }).subheli.length, 0);
  const trMenbe = "Kazada iki kişi yaralandı. Olay yerine sağlık ve polis ekipleri sevk edildi. Kazada hafif yaralanan iki sürücü hastaneye kaldırıldı. Polis ekipleri kazayla ilgili inceleme başlattı.";
  assert.deepEqual(sinifler(DY.yaziYoxla(T + "Kazada iki nəfər yaralanıb.", { menbe: trMenbe })), ["turk"], "türk mənbəsinin cümlə başındakı sözü ad deyil");
  // Hərfi tərcümə (kalka.txt): saxlamır, düzəlişə gedir.
  const k = DY.yaziYoxla(T + "Yaralı xəstəxanaya qaldırılıb.");
  assert.equal(k.kecir, true);
  assert.equal(k.duzelt, true);
  assert.match(k.subheli[0].teklif, /xəstəxanaya çatdırıl/);
});

test("dil qapısı: closed — an unreadable dictionary means «not checked» is never «passed»", () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "dil-"));
  assert.throws(() => DY.lugat("az", { kok: d }), /ENOENT/);
  fs.mkdirSync(path.join(d, "az"));
  fs.writeFileSync(path.join(d, "az", "az.dic"), "3\nev/N1\nat/N1\n");
  assert.throws(() => DY.lugat("az", { kok: d }), /natamamdır/);
  assert.equal(DY.varmi("az", { kok: d }), true, "azərbaycanca üçün lüğət məcburidir");
  assert.equal(DY.varmi("xx"), false, "lüğəti olmayan dildə qapı işləmir (yeni dil öz lüğəti ilə açılır)");
  // Komanda sətri (iş axınının son qapısı): keçmir → 1, yoxlama alınmadı → 3.
  const { spawnSync } = require("child_process");
  const f = path.join(d, "video.json"), cjs = path.join(root, ".github/scripts/dil-yoxla.cjs");
  const calis = m => { fs.writeFileSync(f, JSON.stringify(m)); return spawnSync(process.execPath, [cjs, "video", f], { encoding: "utf8" }); };
  const ok = calis({ lang: "az", title: "Bakıda yağış yağıb", text: "Paytaxtda axşam saatlarında güclü yağış yağıb.", oxunan: ["Paytaxtda axşam saatlarında güclü yağış yağıb."] });
  assert.equal(ok.status, 0);
  assert.match(ok.stdout, /dil qapısı: keçdi — \d+ söz/);
  const pis = calis({ lang: "az", title: "Çatalcada dərə daşıb", text: "Taşkın nəticəsində avtomobillər suya qərq olub." });
  assert.equal(pis.status, 1);
  assert.match(pis.stdout, /::error::Dil qapısı: video getmir — «Taşkın» — türkcə söz \(taşkın → daşqın\)/);
  // Qısa başlıq (xeber.json) son qapıda da yoxlanır.
  const xf = path.join(d, "xeber.json");
  fs.writeFileSync(xf, JSON.stringify({ qisa: "Bagcilarda qeza: iki nefer olub" }));
  fs.writeFileSync(f, JSON.stringify({ lang: "az", title: "Bakıda yağış yağıb", text: "Paytaxtda axşam saatlarında güclü yağış yağıb." }));
  assert.equal(spawnSync(process.execPath, [cjs, "video", f, xf], { encoding: "utf8" }).status, 1);
  // Son qapıda mənbə yoxdur: böyük hərfli naməlum söz ad sayılır (seçimdə mənbə ilə yoxlanıb), kiçik hərfli türk sözü yenə saxlayır.
  assert.equal(calis({ lang: "az", title: "Piterboroda hadisə", text: "Piterboro şəhərində hadisə baş verib. Sempls bu barədə məlumat verib." }).status, 0);
});

test("dil qapısı: every text path asks it, and a refused text goes back to Gemini with the words — fixed → passes, not fixed → no video", async () => {
  const S = "İstanbul'un Çatalca ilçesinde dere taştı. Araçlar su altında kaldı. 11 kişi kurtarıldı. Olay Çatalca ilçesinde yaşandı.";
  const pis = "İstanbulun Çatalca rayonunda güclü yağış səbəbindən dere daşıb və küçələr su altında qalıb. Taşkın nəticəsində park edilmiş avtomobillər suya qərq olub. "
    + "Əraziyə xilasetmə qrupları cəlb edilib və sakinlərə kömək göstərilir. Hadisə yerinə gələn qurumlar təhlükəsizlik tədbirləri görüblər. Sel sularının vurduğu ziyanın aradan qaldırılması üçün işlər aparılır.";
  const yaxsi = pis.replace("dere", "dərə").replace("Taşkın", "Daşqın");
  const a = { title: "Çatalcada güclü yağış dərəni daşdırdı", category: "dunya" };
  // checkText: dil qapısı sonuncu yoxlamadır.
  assert.match(VS.checkText(pis, S, a), /^dil: «dere» — türkcə söz \(dere → dərə\); «Taşkın» — türkcə söz \(taşkın → daşqın\)$/);
  assert.equal(VS.checkText(yaxsi, S, a), "");
  const yoxla = (b, t) => VS.checkText(t, S, { ...a, title: b });
  const env = { GEMINI_API_KEY: "k", VIDEO_GEMINI_WAIT_MS: "0" };
  const gemini = cavablar => { const sorgular = []; let i = 0; return { sorgular, f: async (u, o) => {
    if (!o?.method) return { ok: true, json: async () => ({ models: [{ name: "models/gemini-9-flash", supportedGenerationMethods: ["generateContent"] }] }) };
    sorgular.push(JSON.parse(o.body).contents[0].parts[0].text);
    const c = cavablar[Math.min(i++, cavablar.length - 1)];
    return c == null ? { ok: false, status: 400, json: async () => ({}) } : { ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text: JSON.stringify(c) }] } }] }) };
  } }; };
  // 1) Düzəliş alınır.
  let g = gemini([{ title: a.title, text: yaxsi }]), jurnal = [];
  let r = await VS.dilDovresi(a.title, pis, S, yoxla, { env, fetch: g.f, log: x => jurnal.push(x) });
  assert.deepEqual([r.why, r.text, r.duzeldi], ["", yaxsi, true]);
  assert.match(g.sorgular[0], /«dere»: türkcə söz \(ola bilsin: dere → dərə\)/, "Gemini-yə konkret sözlər gedir");
  assert.match(g.sorgular[0], /«Taşkın»: türkcə söz \(ola bilsin: taşkın → daşqın\)/);
  assert.ok(jurnal.some(x => /^video: dil qapısı — şübhəli: .*«dere» — türkcə söz/.test(x)) && jurnal.includes("video: dil düzəlişi 1 — keçdi") && jurnal.some(x => /^video: dil qapısı — keçdi \(düzəlişlə\), \d+ söz/.test(x)));
  // 2) Gemini düzəltmir: DIL_CEHD cəhd, sonra video yoxdur.
  g = gemini([{ title: a.title, text: pis.replace("dere", "dərə") }, { title: a.title, text: pis.replace("dere", "dərə") + " " }]); jurnal = [];
  r = await VS.dilDovresi(a.title, pis, S, yoxla, { env, fetch: g.f, log: x => jurnal.push(x) });
  assert.match(r.why, /^dil: «Taşkın»/);
  assert.equal(g.sorgular.length, VS.DIL_CEHD);
  assert.ok(jurnal.some(x => /^video: dil qapısı — saxlandı: «Taşkın»/.test(x)));
  // 3) Gemini cavab vermir: mətn keçmir (bağlı qapı).
  g = gemini([null]);
  r = await VS.dilDovresi(a.title, pis, S, yoxla, { env, fetch: g.f, log: () => {} });
  assert.match(r.why, /^dil: /);
  // 4) Düzəliş başqa yoxlamanı pozur (mənbədə olmayan rəqəm): qəbul olunmur.
  g = gemini([{ title: a.title, text: yaxsi.replace("küçələr", "25 küçə") }]);
  r = await VS.dilDovresi(a.title, pis, S, yoxla, { env, fetch: g.f, log: () => {} });
  assert.match(r.why, /^dil: /);
  // 5) Keçən mətn: Gemini çağırılmır; yalnız qeydi olan mətn bir dəfə qaytarılır, alınmasa əvvəlki mətn qalır.
  g = gemini([{ title: a.title, text: yaxsi }]);
  r = await VS.dilDovresi(a.title, yaxsi, S, yoxla, { env, fetch: g.f, log: () => {} });
  assert.deepEqual([r.why, r.duzeldi, g.sorgular.length], ["", false, 0]);
  const kalka = yaxsi.replace("cəlb edilib", "cəlb edilib, yaralılar xəstəxanaya qaldırılıb");
  g = gemini([{ title: a.title, text: "pozuq" }]);
  r = await VS.dilDovresi(a.title, kalka, S, yoxla, { env, fetch: g.f, log: () => {} });
  assert.deepEqual([r.why, r.text, g.sorgular.length], ["", kalka, 1]);
  // 6) Başlıq mənbənindirsə (xəbər videosu) dəyişmir.
  g = gemini([{ title: "Başqa başlıq", text: yaxsi }]);
  r = await VS.dilDovresi(a.title, pis, S, yoxla, { env, fetch: g.f, log: () => {}, basliq: false });
  assert.deepEqual([r.why, r.title], ["", a.title]);
  // 6a) Bizim yazdığımız başlıq böyük hərflə başlayır (deterministik; Gemini çağırılmır); xarici ad («iPhone») olduğu kimi qalır.
  g = gemini([{ title: "x", text: yaxsi }]);
  r = await VS.dilDovresi("çatalcada güclü yağış dərəni daşdırdı", yaxsi, S, yoxla, { env, fetch: g.f, log: () => {} });
  assert.deepEqual([r.why, r.title, g.sorgular.length], ["", "Çatalcada güclü yağış dərəni daşdırdı", 0]);
  assert.equal(DY.boyukBasla("aktyor Şahin Nəsirov küçə həyatı yaşayır"), "Aktyor Şahin Nəsirov küçə həyatı yaşayır");
  assert.equal(DY.boyukBasla("istanbulda qar yağıb"), "İstanbulda qar yağıb");
  assert.equal(DY.boyukBasla("«ığdırda» yeni yol"), "«Iğdırda» yeni yol");
  assert.equal(DY.boyukBasla("iPhone 17 satışa çıxıb"), "iPhone 17 satışa çıxıb");
  assert.equal(DY.boyukBasla("5 nəfər xilas edilib"), "5 nəfər xilas edilib");
  assert.equal(DY.boyukBasla("Bakıda yağış"), "Bakıda yağış");
  // 6b) Qısa başlıq (ekranda iri yazılır) dil qapısından keçir: böyük hərflə başlayır; türkcə söz, nöqtəsiz yazı və ya naməlum söz
  // varsa atılır (montaj tam başlığı yazır). Uzunluq qaydası (qisaBasliq) dəyişmir.
  assert.equal(VS.qisaDilli("çatalcada dərə daşıb.", S), "Çatalcada dərə daşıb");
  assert.equal(VS.qisaDilli("Çatalcada dere daşıb", S), "", "türkcə söz");
  assert.equal(VS.qisaDilli("Sanliurfada borc davasi pala ile bitdi", ""), "", "nöqtəsiz yazı");
  assert.equal(VS.qisaDilli("Bakıda zumbalaq satışı başlayıb", ""), "", "naməlum söz iri başlıqda olmur");
  assert.equal(VS.qisaDilli("Qısa", S), "", "uzunluq qaydası qalır");
  assert.equal(VS.qisaDilli("Çatalcada dere daşıb", S, { VIDEO_DIL_QAPI: "0" }), "Çatalcada dere daşıb");
  for (const ad of ["video-ssenari.cjs", "video-kanal.cjs", "video-hesab.cjs"]) {
    const src = read(".github/scripts/" + ad);
    assert.ok(/qisa = (?:VS\.)?qisaDilli\(/.test(src) && !/qisa = (?:VS\.)?qisaBasliq\(/.test(src), ad + ": qısa başlıq dil qapısından keçmir");
  }
  // 6c) Canlıda tutulan yazı səhvləri (2026-11-29, işlər 46277527771 və 46283197337): tək naməlum söz saxlamır, amma Gemini-yə qayıdır.
  for (const w of ["şoses", "qarşılaşlaşıb"]) {
    const q = DY.yaziYoxla(`Hadisə şəhərin mərkəzində baş verib. Avtomobil ${w} və polis araşdırma aparır.`);
    assert.deepEqual([q.kecir, q.duzelt, q.subheli.map(x => x.soz)], [true, true, [w]]);
  }
  // 6d) X videosu: öz izahımız «mənbə» deyil (2026-11-29, iş 46288789629: başlıqdakı «Melburnaqı» seçimdə tutulmamışdı). hed.dilMenbe —
  // dil qapısının mənbəsi; rəqəm yoxlamasının mənbəsi dəyişmir.
  const xIzah = "Melburnaqı konsertdə şəkil çəkdirmək istəyən azarkeş eyvandan yıxılıb və xəstəxanaya yerləşdirilib. Hadisə axşam saatlarında baş verib, konsert bir müddət dayandırılıb. Təşkilatçılar hadisə ilə bağlı araşdırma aparıldığını bildiriblər.";
  const xA = { title: "Melburnaqı konsertdə azarkeş eyvandan yıxılıb", category: "dunya" };
  const xEsli = "A fan fell from a balcony at a concert in Melbourne while trying to take a photo. The show was paused and organizers said they are investigating the incident together with the venue and the local police.";
  assert.equal(DY.metnYoxla({ basliq: xA.title, metn: xIzah, menbe: xEsli + " " + xIzah }).subheli.length, 0, "izah mənbə sayılanda səhv görünmür");
  const xq = VS.dilQapi(xA.title, xIzah, xEsli);
  assert.deepEqual([xq.kecir, xq.duzelt, xq.subheli.map(x => x.soz)], [true, true, ["Melburnaqı"]]);
  // dilMenbe: paylaşımın öz mətni (esli) + videodakı danışığın yazısı (2026-11-29, video-yazi.cjs) — izah (bizim yazımız) mənbə sayılmır.
  assert.match(read(".github/scripts/video-dunya.cjs"), /const dilMenbe = \[esli, yazi\]\.filter\(Boolean\)\.join\(" "\);\s+const d = await VS\.dilDovresi\(a\.title, `\$\{izah\} \$\{elave\}`, dilMenbe,/);
  // 7) Söndürmə yalnız dəyişənlə: VIDEO_DIL_QAPI=0.
  assert.equal(VS.dilQapi(a.title, pis, S, { VIDEO_DIL_QAPI: "0" }), null);
  assert.equal(VS.dilQapi(a.title, pis, S, {}).kecir, false);
  // Göstəriş (prompt): hər mətn göstərişində dil qaydası var; yalnız ona güvənilmir.
  const vd = read(".github/scripts/video-dunya.cjs"), vk = read(".github/scripts/video-kanal.cjs"), vh = read(".github/scripts/video-hesab.cjs");
  assert.match(VS.promptOf(), /Dil qaydası\. Mətn yalnız Azərbaycan ədəbi dilində/);
  assert.match(VS.promptOf(), /«taşkın» → «daşqın», «dere» → «dərə»/);
  for (const [ad, src, n] of [["video-dunya.cjs", vd, 2], ["video-kanal.cjs", vk, 1], ["video-hesab.cjs", vh, 1]]) {
    assert.equal((src.match(/\{dilqayda\}\n/g) || []).length, n, `${ad}: göstərişdə {dilqayda} yoxdur`);
    assert.equal((src.match(/replace\("\{dilqayda\}", \(\) => VS\.dilGosteris\(D\)\)/g) || []).length, n, `${ad}: {dilqayda} doldurulmur`);
    assert.ok((src.match(/await VS\.dilDovresi\(/g) || []).length >= n, `${ad}: mətn dil dövrəsindən keçmir`);
  }
});

test("dil qapısı: the fix round cannot respell a name — «Enzo» stays «Enzo», an invented name refuses the fix", async () => {
  // 2026-11-30, iş 46350760548 (Facebook və Instagram-a getdi): paylaşım «Enzo Maresca: …» ilə başlayırdı. «Enzo» cümlə başında olduğu
  // üçün ad sayılmadı («lüğətdə yoxdur»), düzəlişə getdi, model «Enso Mareska» yazdı və başlıq belə paylaşıldı.
  const esli = "🚨🔵 Enzo Maresca: “We expect apologies. After the Manchester United game they apologised, so we expect the same now”.";
  const b = "Enzo Maresca Mançester Yunayted oyunu sonrası üzr gözlədiklərini bildirib";
  const m = "Enzo Maresca Mançester Yunayted oyunu sonrası üzr gözlədiklərini bildirib. Baş məşqçi hakimlərin qərarları ilə bağlı rəsmi üzrxahlıq gözlədiklərini vurğulayıb. O, Mançester Yunayted ilə matçdan sonra analoji addımın atıldığını xatırladıb.";
  // 1) Mənbədə cümlə başında ad-soyad kimi yazılan söz addır: şübhəli sayılmır, düzəlişə getmir.
  assert.ok(DY.menbeAdlari(esli).bas.has("enzo") && DY.menbeAdlari(esli).has("mareska"));
  const r1 = DY.metnYoxla({ basliq: b, metn: m, menbe: esli });
  assert.deepEqual([r1.subheli.length, r1.kecir, r1.duzelt], [0, true, false]);
  // Türk mənbəsində cümlə başındakı adi söz («Kazada İstanbul…») bu yolla ad olmur: türk siyahısındadır.
  const tr = DY.yaziYoxla("Kazada iki nəfər xəsarət alıb. Hadisə şəhərin mərkəzində baş verib və polis araşdırma aparır.", { menbe: "Kazada İstanbul trafiği kilitlendi. İki kişi yaralandı." });
  assert.deepEqual(tr.subheli.map(x => [x.soz, x.nov]), [["Kazada", "turk"]]);
  // Tək söz (ardınca böyük hərfli söz yoxdur) cümlə başında ad sayılmır.
  assert.equal(DY.menbeAdlari("Zumbalaq satışı başladı. Qiymətlər artıb.").bas.size, 0);

  // 2) adQoru: düzəliş istənməyən sözün sübutsuz əvəzi geri qaytarılır; eyni adın başqa yazılışı («Maresca» → «Mareska») qalır.
  const q = DY.adQoru({ title: b, text: m }, { title: b.replace("Enzo Maresca", "Enso Mareska"), text: m.replace("Enzo Maresca", "Enso Mareska") },
    { subheli: [{ soz: "Enzo", nov: "namelum" }], menbe: "" });
  assert.equal(q.title, "Enzo Mareska Mançester Yunayted oyunu sonrası üzr gözlədiklərini bildirib");
  assert.ok(q.text.startsWith("Enzo Mareska Mançester"));
  assert.deepEqual([q.qaytarildi, q.yeni], [[["Enso", "Enzo"], ["Enso", "Enzo"]], []]);
  // yazı səhvinin düzəlişi (yeni söz lüğətdədir) qəbul olunur
  const t1 = "Hadisə şəhərin mərkəzində baş verib. Avtomobil şoses kənarında aşıb və polis araşdırma aparır.";
  assert.deepEqual(DY.adQoru({ text: t1 }, { text: t1.replace("şoses", "şose") }, { subheli: [{ soz: "şoses", nov: "namelum" }] }),
    { text: t1.replace("şoses", "şose"), qaytarildi: [], yeni: [] });
  // yenidən yazılması istənən siniflər (türkcə söz, xarici yazılış, qısaltma, kalka) dəyişə bilər
  const t2 = "Konsertdə Juniors qrupu çıxış edib. CGT-nin üzvləri dere kənarında toplaşıb.";
  const s2 = "Konsertdə Xuniors qrupu çıxış edib. Ümumi Əmək Konfederasiyasının üzvləri dərə kənarında toplaşıb.";
  assert.deepEqual(DY.adQoru({ text: t2 }, { text: s2 }, { subheli: [{ soz: "Juniors", nov: "xarici" }, { soz: "CGT", nov: "qisaltma" }, { soz: "dere", nov: "turk" }] }),
    { text: s2, qaytarildi: [], yeni: [] });
  // istənən sözün yanındakı ad eyni hissəyə düşsə də yoxlanır
  const t6 = "Hadisə dere Enzo küçəsində baş verib və polis araşdırma aparır.";
  assert.deepEqual(DY.adQoru({ text: t6 }, { text: t6.replace("dere Enzo", "dərə Enso") }, { subheli: [{ soz: "dere", nov: "turk" }] }),
    { text: t6.replace("dere", "dərə"), qaytarildi: [["Enso", "Enzo"]], yeni: [] });
  // mətn bütöv başqa dildədirsə (sinif «dil») hər söz dəyişə bilər
  assert.deepEqual(DY.adQoru({ text: "Arac suya dusdu" }, { text: "Avtomobil suya düşüb" }, { subheli: [{ soz: "ə 0.0%", nov: "dil" }] }).qaytarildi, []);
  // toxunulmamalı ad: mənbədəki yazılış və eyni skelet qəbul olunur, başqa ad — yox
  const t4 = "Bu gün Kilian Mbappe məşqə qatılmayıb. Klub rəsmi açıqlama yayıb və səbəbi açıqlamayıb.";
  assert.equal(DY.adQoru({ text: t4 }, { text: t4.replace("Kilian", "Kylian") }, { subheli: [], menbe: "Today Kylian Mbappe missed training." }).text, t4.replace("Kilian", "Kylian"));
  assert.deepEqual(DY.adQoru({ text: t4 }, { text: t4.replace("Mbappe", "Mbabe") }, { subheli: [] }).qaytarildi, [["Mbabe", "Mbappe"]]);
  // 3) Düzəliş yeni ad uydurur (əvvəlki mətndə və mənbədə yoxdur): «yeni».
  const t3 = "Baş məşqçi oyundan sonra açıqlama verib. O, hakimlərin qərarlarından narazı qaldığını bildirib.";
  assert.deepEqual(DY.adQoru({ text: t3 }, { text: t3.replace("Baş məşqçi", "Baş məşqçi Enso Mareska") }, { subheli: [] }).yeni, ["Enso", "Mareska"]);
  assert.deepEqual(DY.adQoru({ text: t3 }, { text: t3.replace("Baş məşqçi", "Baş məşqçi Enzo Maresca") }, { subheli: [], menbe: esli }).yeni, [], "mənbədəki ad uydurma deyil");

  // 4) dilDovresi: qoruma düzəliş dövrəsinin içindədir.
  const env = { GEMINI_API_KEY: "k", VIDEO_GEMINI_WAIT_MS: "0" };
  const gemini = cavablar => { const sorgular = []; let i = 0; return { sorgular, f: async (u, o) => {
    if (!o?.method) return { ok: true, json: async () => ({ models: [{ name: "models/gemini-9-flash", supportedGenerationMethods: ["generateContent"] }] }) };
    sorgular.push(JSON.parse(o.body).contents[0].parts[0].text);
    const c = cavablar[Math.min(i++, cavablar.length - 1)];
    return { ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text: JSON.stringify(c) }] } }] }) };
  } }; };
  const yoxla = S => (bb, t) => { const d = VS.dilQapi(bb, t, S, env); return d && !d.kecir ? "dil: " + d.sebeb : ""; };
  // canlı hal: mənbə ilə «Enzo» addır — Gemini-yə sorğu getmir, mətn olduğu kimi qalır
  let g = gemini([{ title: "Enso Mareska", text: "x" }]), jurnal = [];
  let r = await VS.dilDovresi(b, m, esli, yoxla(esli), { env, fetch: g.f, log: x => jurnal.push(x) });
  assert.deepEqual([r.why, r.title, r.text, g.sorgular.length], ["", b, m, 0]);
  // mətndə əsl yazı səhvi var; model onu düzəldir, amma adı da dəyişir: səhv düzəlir, ad qalır
  const S2 = "Chelsea manager spoke after the match. Enzo Maresca said the referee made mistakes on the road to the stadium.";
  const b2 = "Mareska hakimlərdən narazıdır";
  const m2 = "Çelsinin baş məşqçisi Enzo Maresca oyundan sonra açıqlama verib. O, hakimlərin səhv qərarlar verdiyini bildirib. Komandanın avtobusu şoses kənarında uzun müddət gözləyib.";
  g = gemini([{ title: b2, text: m2.replace("şoses", "şose").replace("Enzo Maresca", "Enso Mareska") }]); jurnal = [];
  r = await VS.dilDovresi(b2, m2, S2, yoxla(S2), { env, fetch: g.f, log: x => jurnal.push(x) });
  assert.deepEqual([r.why, r.text, r.duzeldi], ["", m2.replace("şoses", "şose").replace("Maresca", "Mareska"), true]);
  assert.ok(jurnal.includes("video: dil düzəlişi 1 — ad qorundu: «Enso» → «Enzo»"), jurnal.join("\n"));
  // model yeni ad əlavə edir: düzəliş rədd olunur, əvvəlki (keçən) mətn qalır
  g = gemini([{ title: b2, text: m2.replace("şoses", "şose").replace("O, hakimlərin", "O və Pedro Nettu hakimlərin") }]); jurnal = [];
  r = await VS.dilDovresi(b2, m2, S2, yoxla(S2), { env, fetch: g.f, log: x => jurnal.push(x) });
  assert.deepEqual([r.why, r.text, r.duzeldi, g.sorgular.length], ["", m2, false, 1]);
  assert.ok(jurnal.some(x => /^video: dil düzəlişi 1 — rədd edildi: əvvəlki mətndə və mənbədə olmayan yeni ad \(«Nettu»\)$/.test(x)), jurnal.join("\n"));
  // əvvəlki mətn keçmirdisə (sərt sinif) və düzəliş ad uydurursa: ikinci cəhd, yenə uydurursa video yoxdur
  const m3 = m2.replace("şoses kənarında", "dere kənarında");
  g = gemini([{ title: b2, text: m3.replace("dere", "dərə").replace("O, hakimlərin", "O və Pedro Nettu hakimlərin") }]); jurnal = [];
  r = await VS.dilDovresi(b2, m3, S2, yoxla(S2), { env, fetch: g.f, log: x => jurnal.push(x) });
  assert.match(r.why, /^dil: «dere»/);
  assert.equal(g.sorgular.length, VS.DIL_CEHD);
  assert.equal(r.text, m3);
  // Göstəriş də bunu deyir, amma qapı göstərişə güvənmir.
  assert.match(VS.DIL_PROMPT, /Siyahıda olmayan sözə və ada toxunma/);
});

test("dil qapısı: the dictionaries are data — one line per word, licence stated, built from the archive, weekly additions on a branch", () => {
  const d = ".github/dil/az/";
  assert.ok(L.ad.size > 30000 && L.fel.size > 5000, "kök lüğəti");
  assert.ok(L.korpus.size > 5000 && L.tr.size > 10000 && L.turk.size >= 80 && L.kalka.size >= 15);
  assert.match(read(d + "LISENZIYA.md"), /MPL-2\.0/);
  assert.match(read(d + "LISENZIYA.md"), /mozillaz\/spellchecker/);
  // Əl ilə əlavə olunan söz türk siyahısında ola bilməz; türk siyahısının qarşılığı Azərbaycan lüğətində tanınmalıdır.
  for (const [w] of L.turk) assert.ok(!L.korpus.has(w), `turk.txt sözü arxiv siyahısındadır: ${w}`);
  for (const w of ["taşkın", "dere", "için", "ilçe", "kaza", "hastane"]) assert.ok(L.turk.get(w), `turk.txt: ${w}`);
  for (const w of ["olarak", "kullandığını", "görüntülerin", "tarafından"]) assert.ok(L.turk.has(w) || L.tr.has(w), `türk sözü siyahıda yoxdur: ${w}`);
  // Arxiv siyahısına qısaltma (DTX) və nöqtəsiz böyük İ («ıstanbul») düşmür.
  for (const w of ["dtx", "cgt", "ıstanbul", "için", "olarak"]) assert.ok(!L.korpus.has(w), `korpus.txt: ${w}`);
  // Lüğət qurucusu: sayğac və siyahılar.
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "arxiv-"));
  const setir = (i, lang, source, title) => ({ id: `${lang}${i}`.padEnd(16, "0"), lang, source, title, summary: "" });
  const az = ["A", "B", "C"].flatMap((s, i) => [setir(`a${i}`, "az", s, "Hadisəni Zumbalakov açıqlayıb, DTX məlumat yayıb"), setir(`b${i}`, "az", s, "Polis için sözünü sitat gətirib, DTX bildirib")]);
  const tr = ["X", "Y"].flatMap((s, i) => [0, 1, 2].map(k => setir(`t${i}${k}`, "tr", s, "Vatandaşlar için yapılan açıklamada kullandığını söyledi")));
  fs.writeFileSync(path.join(dir, "26112900.json"), JSON.stringify({ articles: [...az, ...tr] }));
  const q = DL.qur(DL.say(dir), DL.kokLugati());
  assert.deepEqual(q.korpus.map(x => x[0]), ["zumbalakov"], "ad düşür; qısaltma, türkcə sitat və lüğətdəki söz düşmür");
  assert.ok(q.tr.includes("kullandığını") && q.tr.includes("söyledi") && !q.tr.includes("zumbalakov"));
  // Video işi əlavələri budaqdan gətirir; oxunmasa baza ilə işləyir.
  const wf = read(".github/workflows/sosial-video.yml");
  assert.match(wf, /git fetch -q --depth 1 origin refs\/heads\/dil-lugat/);
  assert.match(wf, /for f in korpus-elave\.txt tr-elave\.txt/);
  assert.match(read(".github/workflows/dil-hesabat.yml"), /git push -q --force origin "\$commit:refs\/heads\/dil-lugat"/);
});

test("dil qapısı: the workflow gate is closed — refused video is not shared, sent to TikTok or YouTube; every sparse checkout ships the module", () => {
  const wf = read(".github/workflows/sosial-video.yml");
  const addim = ad => { const i = wf.indexOf("- name: " + ad), j = wf.indexOf("\n      - name: ", i + 10); return wf.slice(i, j < 0 ? wf.length : j); };
  const yoxla = addim("Videonu yoxla");
  assert.match(yoxla, /id: yoxla/);
  assert.match(yoxla, /node \.github\/scripts\/dil-yoxla\.cjs video video-out\/video\.json video-out\/xeber\.json\n/);
  assert.match(yoxla, /python3 \.github\/scripts\/dil_oxu\.py yoxla video-out\/video\.json video-out\/dinleme\.json 240 son\n/);
  assert.ok(!/continue-on-error/.test(yoxla), "qapı addımı xətanı udmamalıdır");
  assert.ok(yoxla.indexOf("dil-yoxla.cjs video") < yoxla.indexOf("node -e '"), "dil qapısı addımın əvvəlindədir");
  // TikTok və YouTube yalnız yoxlamadan keçən videonu götürür; «Paylaş» addımı yoxlamadan sonradır və status funksiyası işlətmir.
  assert.match(wf, /yoxlandi: \$\{\{ steps\.yoxla\.outcome == 'success' && /);
  assert.equal((wf.match(/needs\.video\.outputs\.yoxlandi == '1'/g) || []).length, 2);
  const paylas = addim("Paylaş");
  assert.ok(wf.indexOf("- name: Paylaş") > wf.indexOf("- name: Videonu yoxla") && !/always\(\)|cancelled\(\)|failure\(\)/.test(paylas));
  // Geri dinləmə montajı gözlətmir (arxa planda), səs başqa yazılışla yalnız kliplər silinməzdən əvvəl yenidən hazırlana bilər.
  const hazirla = addim("Video hazırla");
  assert.match(hazirla, /VIDEO_DINLE_FAYL: \$\{\{ github\.workspace \}\}\/video-out\/dinleme\.json/);
  assert.ok(hazirla.indexOf("VIDEO_SES_ALT=1 montaj") > 0 && hazirla.indexOf("VIDEO_SES_ALT=1 montaj") < hazirla.indexOf("rm -f video-out/klip-"));
  assert.match(wf, /key: dil-asr-large-v3-turbo-v1/);
  // video-ssenari.cjs dil-yoxla.cjs-i yükləyir: onu qismən yükləyən hər iş axını modulu da yükləməlidir; video işi lüğəti və oxunuş modulunu da.
  for (const f of fs.readdirSync(path.join(root, ".github/workflows")).filter(f => f.endsWith(".yml"))) {
    const y = read(".github/workflows/" + f);
    if (/sparse-checkout:/.test(y) && /\.github\/scripts\/video-ssenari\.cjs\n/.test(y)) assert.match(y, /\.github\/scripts\/dil-yoxla\.cjs\n/, `${f}: dil-yoxla.cjs yüklənmir`);
  }
  for (const p of [".github/dil/\n", ".github/scripts/dil_oxu.py\n", ".github/ses-server/ses-lugat.json\n"]) assert.ok(wf.includes("            " + p), `sosial-video.yml: ${p.trim()} yüklənmir`);
  // Son qapıda saxlanan videonun namizədi ötürülənlərə yazılır: növbəti dövrədə yenidən seçilib növbəni tutmasın.
  const saxla = addim("Saxlanan namizəd (bir də seçilməsin)");
  assert.match(saxla, /if: failure\(\) && steps\.sec\.outputs\.hazir == '1' && \(steps\.montaj\.outcome == 'failure' \|\| steps\.yoxla\.outcome == 'failure' \|\| steps\.real\.outcome == 'failure' \|\| steps\.ortuk\.outcome == 'failure'\) && github\.event_name != 'pull_request'/);
  assert.match(saxla, /node \.github\/scripts\/sosial-video\.cjs saxla video-out/);
  assert.ok(wf.indexOf("- name: Saxlanan namizəd") < wf.indexOf("- name: Siyahını saxla") && wf.indexOf("- name: Saxlanan namizəd") > wf.indexOf("- name: Paylaş"));
  const SV = require("../.github/scripts/sosial-video.cjs");
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "saxla-")), st = { skip: { kohne: 1 } };
  assert.equal(SV.saxlananNamized(d, st, 5000), null, "xeber.json yoxdur");
  fs.writeFileSync(path.join(d, "xeber.json"), JSON.stringify({ id: "ddf8ff4924f62121", tur: "dunya", title: "Misirdə qəza" }));
  assert.equal(SV.saxlananNamized(d, st, 5000).id, "ddf8ff4924f62121");
  assert.deepEqual(st.skip, { kohne: 1, ddf8ff4924f62121: 5 });
  fs.writeFileSync(path.join(d, "xeber.json"), JSON.stringify({ id: "hava-2026-11-30", tur: "hava", title: "Hava" }));
  assert.equal(SV.saxlananNamized(d, st, 9000), null, "hava videosu günə bağlıdır");
  // Oxunuş qapısını alət saxlayıbsa (dinləmə modeli yüklənmədi) namizədin günahı yoxdur: ötürülənlərə yazılmır.
  fs.writeFileSync(path.join(d, "xeber.json"), JSON.stringify({ id: "aaaabbbbccccdddd", tur: "xeber", title: "Xəbər" }));
  fs.writeFileSync(path.join(d, "dinleme-alet-xetasi"), "alət: səs dinlənmədi\n");
  assert.equal(SV.saxlananNamized(d, st, 9000), null);
  assert.ok(!("aaaabbbbccccdddd" in st.skip));
  // Oxunuş qapısı: diktorsuz video keçir, oxunuşlu + hesabatsız saxlanır — PR-da nümunə videonun öz faylları ilə göstərilir.
  const hallar = addim("Oxunuş qapısının halları (PR)");
  assert.match(hallar, /tətbiq olunmur — oxunuş yoxdur/);
  assert.match(hallar, /\[ "\$kod" = 5 \]/);
  assert.match(yoxla, /VIDEO_DINLE: \$\{\{ vars\.VIDEO_DINLE \}\}/);
  // Sürətli xəbər dövrəsinə (qırmızı xətt 1) heç nə əlavə olunmayıb.
  for (const f of ["updater.py", ".github/scripts/pipeline.sh"]) assert.ok(!/dil-yoxla|dil_oxu|dil-lugat/.test(read(f)), `${f}: dil qapısı xəbər dövrəsinə qoşulmamalıdır`);
});

test("dil qapısı: the weekly report counts checked, fixed and held videos and lists the words to add to the dictionary", () => {
  const jurnal = [
    "video (avto)\tXəbər seç\t2026-11-30T10:00:00Z video: dil qapısı — şübhəli: «Taşkın» — türkcə söz (taşkın → daşqın); «dere» — türkcə söz (dere → dərə)",
    "video (avto)\tXəbər seç\t2026-11-30T10:00:05Z video: dil düzəlişi 1 — keçdi",
    "video (avto)\tXəbər seç\t2026-11-30T10:00:05Z video: dil qapısı — keçdi (düzəlişlə), 71 söz; qeyd: «Sempls» — lüğətdə və mənbədə olmayan ad",
    "video (avto)\tXəbər seç\t2026-11-30T10:30:00Z video: dil qapısı — şübhəli: «CGT» — oxunuşu bilinməyən qısaltma",
    "video (avto)\tXəbər seç\t2026-11-30T10:30:04Z video: dil düzəlişi 1 — yenə keçmir (dil: «CGT» — oxunuşu bilinməyən qısaltma)",
    "video (avto)\tXəbər seç\t2026-11-30T10:30:09Z video: dil qapısı — saxlandı: «CGT» — oxunuşu bilinməyən qısaltma",
    "video (avto)\tVideonu yoxla\t2026-11-30T10:05:00Z dil qapısı: keçdi — 80 söz; qeyd: «Sempls» — lüğətdə və mənbədə olmayan ad",
    "video (avto)\tVideonu yoxla\t2026-11-30T10:05:01Z oxunuş qapısı: dinləmə: large-v3-turbo, 6 cümlə, 70 söz, itən 0; model 12.1 s, dinləmə 35.0 s (38.2 s səs)",
    "video (avto)\tVideo hazırla\t2026-11-30T10:04:50Z oxunuş qapısı: dinləmə hesabatı 3.0 s gözlənildi",
    "video (avto)\tVideonu yoxla\t2026-11-30T11:05:00Z ##[error]Dil qapısı: video getmir — «kaza» — türkcə söz (kaza → qəza)",
    "video (avto)\tVideonu yoxla\t2026-11-30T12:05:00Z ##[error]Oxunuş qapısı: səsdə «bağlı» eşidilmir (eşidilən: «—») — «Polis hadisə ilə bağlı araşdırma aparır.»",
  ].join("\n");
  const r = DL.jurnalOxu(jurnal);
  assert.deepEqual([r.subheli, r.secimKecdi, r.secimDuzeldi, r.secimSaxlandi, r.video, r.videoSaxlandi, r.dinlenen, r.dinleSoz], [2, 1, 1, 1, 2, 1, 1, 70]);
  assert.deepEqual([...r.sozler.keys()].sort(), ["oxunuşu bilinməyən qısaltma\tCGT", "türkcə söz\tTaşkın", "türkcə söz\tdere"]);
  assert.deepEqual([...r.iten.keys()], ["bağlı"]);
  const md = DL.hesabatMetni(r, { isler: 3 });
  assert.match(md, /Hazır video \(son qapı\): \*\*2\*\*/);
  assert.match(md, /\| Sempls \| lüğətdə və mənbədə olmayan ad \| 2 \|/);
  assert.match(md, /\| kaza \| türkcə söz \| 1 \|/);
  const wf = read(".github/workflows/dil-hesabat.yml");
  assert.match(wf, /cron: "23 3 \* \* 1"/);
  assert.match(wf, /dil-lugat\.cjs hesabat jurnal budaq\/hesabat\.md/);
  // Düzəlişin dəyişmək istədiyi adlar hesabatda görünür (2026-11-30: «Enzo» → «Enso»).
  const ra = DL.jurnalOxu("x video: dil düzəlişi 1 — ad qorundu: «Enso» → «Enzo»; «Luseyl» → «Lusail»\ny video: dil düzəlişi 1 — rədd edildi: əvvəlki mətndə və mənbədə olmayan yeni ad («Nettu»)\n");
  assert.deepEqual([[...ra.adQorundu.keys()], [...ra.uydurma.keys()], ra.duzelis["rədd edildi"]], [["Enso → Enzo", "Luseyl → Lusail"], ["Nettu"], 1]);
  assert.match(DL.hesabatMetni(ra), /\| Enso → Enzo \| 1 \|[\s\S]*\| yeni ad: Nettu \| 1 \|/);
});

test("dil qapısı: the docs quote the owner, give the measured numbers and say plainly what is not caught", () => {
  const d = read("docs/sosial-video.md");
  const i = d.indexOf("## Dil qapısı");
  assert.ok(i > 0, "docs/sosial-video.md: «Dil qapısı» bölməsi yoxdur");
  const b = d.slice(i, d.indexOf("\n## ", i + 5));
  assert.match(b, /Türk videoda daşqın yerinə taşkın yazır və oxuyur/);
  assert.match(b, /Düzgün yazan və oxuyan birdəfəlik həll tap/);
  assert.match(b, /2026-11-29/);
  for (const s of ["MPL-2.0", "179", "Nə tutulmur", "VIDEO_DIL_QAPI", "VIDEO_DINLE", "large-v3-turbo", "elave.txt", "turk.txt", "ses-lugat.json", "dil-hesabat.yml"]) assert.ok(b.includes(s), `sənəddə «${s}» yoxdur`);
});
