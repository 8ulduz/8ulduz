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
  assert.deepEqual([...DY.SERT].sort(), ["adyaz", "ahenk", "dil", "feil", "herf", "idman", "il", "qisaltma", "say", "turk", "yazilis"]);   // feil: eyni kökdən iki feil (2026-12-03)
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
  // Qısa düzgün azərbaycanca mətn (2026-12-08, @tomek525 videosu: ~130 hərfdə 2 «ə» = 1,5%) «dil» ilə rədd olunmur; 0–1 «ə» olan qısa mətn yenə rədd olunur.
  const qisa = DY.yaziYoxla("Çində avtomobilin oturacağının avtomatik qatlanması kameraya düşüb. Avtomobilin salonunda oturacaq avtomatik olaraq qatlanır.");
  assert.ok(!sinifler(qisa).includes("dil"), JSON.stringify(qisa.subheli));
  assert.ok(sinifler(DY.yaziYoxla("Cinde otomobilin koltugunun otomatik olarak katlanmasi kameraya yansidi. Otomobilin icinde koltuk otomatik olarak katlaniyor ve yolcular sasirdi.")).includes("dil"));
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
  // Qarşılığı bilinən türk sözləri («dere», «Taşkın») Gemini-dən əvvəl deterministik düzəlir (sahib, 2026-12-08) — Gemini sorğusu yoxdur.
  assert.equal(g.sorgular.length, 0, "deterministik düzəliş: Gemini-yə getmir");
  assert.ok(jurnal.some(x => /^video: türkcə söz düzəlişi — «dere» → «dərə»; «Taşkın» → «Daşqın»/.test(x)), jurnal.join("\n"));
  assert.ok(jurnal.some(x => /^video: dil qapısı — keçdi, \d+ söz/.test(x)), jurnal.join("\n"));
  // 2) Gemini düzəltmir: DIL_CEHD cəhd, sonra video yoxdur. Qarşılığı bilinən türk sözləri («dere», «Taşkın») artıq Gemini-dən əvvəl
  // deterministik düzəlir (sahib, 2026-12-08) — burada qarşılığı olmayan «binlerce» sınanır.
  const pis2 = pis.replace("Taşkın nəticəsində", "Binlerce sakin");
  g = gemini([{ title: a.title, text: pis2 }, { title: a.title, text: pis2 + " " }]); jurnal = [];
  r = await VS.dilDovresi(a.title, pis2, S, yoxla, { env, fetch: g.f, log: x => jurnal.push(x) });
  assert.match(r.why, /^dil: «Binlerce»/);
  assert.ok(g.sorgular.length >= 1 && g.sorgular.length <= VS.DIL_CEHD, `sorğu ${g.sorgular.length}`);   // deterministik düzəlişdən sonra Gemini mətni dəyişmirsə dövrə dayanır
  assert.ok(jurnal.some(x => /^video: dil qapısı — saxlandı: «Binlerce»/.test(x)));
  // 3) Gemini cavab vermir: qarşılığı bilinən türk sözləri deterministik düzəlib, mətn keçir (sahib, 2026-12-08).
  g = gemini([null]);
  r = await VS.dilDovresi(a.title, pis, S, yoxla, { env, fetch: g.f, log: () => {} });
  assert.deepEqual([r.why, r.text], ["", yaxsi]);
  // 3b) Qarşılığı olmayan türk sözü («binlerce») və Gemini cavab vermir: mətn keçmir (bağlı qapı).
  g = gemini([null]);
  r = await VS.dilDovresi(a.title, pis2, S, yoxla, { env, fetch: g.f, log: () => {} });
  assert.match(r.why, /^dil: /);
  // 4) Düzəliş başqa yoxlamanı pozur (mənbədə olmayan rəqəm): qəbul olunmur.
  g = gemini([{ title: a.title, text: yaxsi.replace("küçələr", "25 küçə") }]);
  r = await VS.dilDovresi(a.title, pis2, S, yoxla, { env, fetch: g.f, log: () => {} });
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
    // qisaSigan (sahib, 2026-12-06: 2 sətir) qisaDilli-dən keçir, sığmayanı bir dəfə yenidən istəyir.
    assert.ok(/qisa = (?:await )?(?:VS\.)?(?:qisaDilli|qisaSigan)\(/.test(src) && !/qisa = (?:VS\.)?qisaBasliq\(/.test(src), ad + ": qısa başlıq dil qapısından keçmir");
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
  // 2026-12-02: çağırış «dovre» köməkçisindən keçir (cümlə sayının yenidən sorğusu da eyni dövrədən, eyni mənbə ilə keçir).
  assert.match(read(".github/scripts/video-dunya.cjs"), /const dilMenbe = \[esli, yazi\]\.filter\(Boolean\)\.join\(" "\);\s+const yoxla = [^\n]+\n\s+const dovre = async \(b, t\) => await VS\.dilDovresi\(b, t, dilMenbe, yoxla,[^\n]+\n\s+let d = await dovre\(a\.title, `\$\{izah\} \$\{elave\}`\);/);
  assert.match(read(".github/scripts/video-dunya.cjs"), /const d2 = await dovre\(d\.title, t2\);/);
  // 7) Söndürmə yalnız dəyişənlə: VIDEO_DIL_QAPI=0.
  assert.equal(VS.dilQapi(a.title, pis, S, { VIDEO_DIL_QAPI: "0" }), null);
  assert.equal(VS.dilQapi(a.title, pis, S, {}).kecir, false);
  // Göstəriş (prompt): hər mətn göstərişində dil qaydası var; yalnız ona güvənilmir.
  const vd = read(".github/scripts/video-dunya.cjs"), vk = read(".github/scripts/video-kanal.cjs"), vh = read(".github/scripts/video-hesab.cjs");
  assert.match(VS.promptOf(), /Dil qaydası\. Mətn yalnız Azərbaycan ədəbi dilində/);
  assert.match(VS.promptOf(), /«taşkın» → «daşqın», «dere» → «dərə»/);
  // video-dunya.cjs: 6 göstəriş (sahibin elementinin kadrdan təmiri — 2026-12-09, danışıq videosunun təmiri — 2026-12-12; dünya, X, X-in cümlə sayı sorğusu — 2026-12-02, X-in qısa başlıq sorğusu — 2026-12-03; onun cavabı başlıq
  // yoxlamasının dil qapısından keçir — basliqYoxOf), 2 dil dövrəsi (dünya, X; sayı sorğusu X-in dövrəsindən keçir).
  for (const [ad, src, n, dd = n] of [["video-dunya.cjs", vd, 6, 2], ["video-kanal.cjs", vk, 1], ["video-hesab.cjs", vh, 1]]) {
    assert.equal((src.match(/\{dilqayda\}\n/g) || []).length, n, `${ad}: göstərişdə {dilqayda} yoxdur`);
    assert.equal((src.match(/replace\("\{dilqayda\}", \(\) => VS\.dilGosteris\(D\)\)/g) || []).length, n, `${ad}: {dilqayda} doldurulmur`);
    assert.ok((src.match(/await VS\.dilDovresi\(/g) || []).length >= dd, `${ad}: mətn dil dövrəsindən keçmir`);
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
  const m3 = m2.replace("şoses kənarında", "binlerce kənarında");
  g = gemini([{ title: b2, text: m3.replace("O, hakimlərin", "O və Pedro Nettu hakimlərin") }]); jurnal = [];
  r = await VS.dilDovresi(b2, m3, S2, yoxla(S2), { env, fetch: g.f, log: x => jurnal.push(x) });
  assert.match(r.why, /^dil: «binlerce»/);
  assert.equal(g.sorgular.length, VS.DIL_CEHD);
  assert.equal(r.text, m3);
  // Göstəriş də bunu deyir, amma qapı göstərişə güvənmir.
  assert.match(VS.DIL_PROMPT, /Siyahıda olmayan sözə və ada toxunma/);
});

test("say qapısı: a phrase that needs a number cannot stay without one — «il ötür» is filled from the source or the date, or the video is held", async () => {
  // Sahib, 2026-11-30: «Qaraheybət hadisəsi videosunda "il ötür" yazılır. Neçə il ötür???? Belə səhv olmasın bir daha.» İş 46401015253
  // (Facebook və Instagram-a getdi): mənbə «…qəzaya uğramasından 5 il ötür» yazmışdı; Gemini başlıqda «illər ötür», qısa başlıqda
  // «il ötür» yazdı. Hər söz lüğətdə var — dil qapısı keçirmişdi.
  const esli = "DSX hərbi helikopterinin Xızı rayonu ərazisində yerləşən “Qaraheybət” aviasiya poliqonunda qəzaya uğramasından 5 il ötür.\nHadisə 2021-ci il noyabrın 30-u, saat 10:40 radələrində təlim uçuşları yerinə yetirərkən baş verib.\nHəmin gün 14 hərbçimiz şəhid olub.";
  const b = "Qaraheybət aviasiya poliqonunda hərbi helikopterin qəzaya uğramasından illər ötür";
  const m = "Dövlət Sərhəd Xidmətinin hərbi helikopteri Xızı rayonu ərazisində yerləşən Qaraheybət aviasiya poliqonunda qəzaya uğrayıb. Hadisə 2021-ci il noyabrın 30-u, saat 10:40 radələrində təlim uçuşları yerinə yetirərkən baş verib. Qəza nəticəsində 14 hərbçi şəhid olub.";
  const q = "Qaraheybət qəzasından il ötür", tarix = Date.parse("2026-11-30T10:36:00Z"), S = DY.DS;
  const say = (t, o = {}) => S.yoxla(t, { tarix, ...o }).map(x => x.soz);

  // 1) Sinif: sərtdir, Gemini-yə düzəlişə getmir (modeldən rəqəm istənilmir).
  const r0 = DY.yaziYoxla("Bu gün ağır qəzadan il ötür. Hadisə şəhərin mərkəzində baş verib və polis araşdırma aparıb.");
  assert.deepEqual([r0.kecir, sinifler(r0), r0.duzelt], [false, ["say"], false]);
  assert.match(r0.sebeb, /^«il ötür» — say tələb edən ifadə rəqəmsizdir$/);

  // 2) Quruluş: müddət vahidi + «ötür / keçir / sonra / əvvəl», sayğac («nəfər», «dəfə»), «illiyi» — önündə say olmalıdır.
  for (const [t, soz] of [["Qəzadan il ötür", "il ötür"], ["Faciədən il keçir", "il keçir"], ["Hadisədən gün sonra açıqlama yayılıb", "gün sonra"],
    ["Yanğın saat əvvəl söndürülüb", "saat əvvəl"], ["Qəzada nəfər ölüb", "nəfər ölüb"], ["Dağıntılar altından nəfər xilas edildi", "nəfər xilas"],
    ["Qiymətlər dəfə artıb", "dəfə artıb"], ["Şairin illiyi qeyd olunub", "illiyi"], ["İl ötür, yara sağalmır", "İl ötür"]]) assert.deepEqual(say(t), [soz], t);
  // Düzgün yazılanlar: rəqəm, say sözü, qeyri-müəyyən kəmiyyət, vaxtın adı («bu il», «ötən gün»), dırnaqdakı ad. Xəbər arxivində
  // (112 568 xəbər, başlıq və xülasə) qayda 14 dəfə işə düşür — hamısı mənbənin öz səhvi və ya sayı bilinən «ildönümü»dür.
  for (const t of ["Qəzadan 5 il ötür", "Faciədən beş il keçir", "Bir neçə gün sonra açıqlama yayılıb", "İki-üç gün sonra qayıdacaq", "Yanğın 2 saat əvvəl söndürülüb",
    "Qəzada 3 nəfər ölüb", "20-dən çox nəfər xəsarət alıb", "Zalda 20-dək nəfər olub", "Balina 40 metrik ton ağırlığa çatır", "Bir il yarım sonra qayıdıb", "Minlərlə nəfər küçələrə çıxıb", "3 min nəfər təxliyə olunub", "Bir nəfər xilas edildi", "Hər nəfərə 50 manat veriləcək",
    "Qiymətlər 2 dəfə artıb", "İlk dəfə Bakıda keçiriləcək", "Bu dəfə fərqli olacaq", "Şairin 100 illiyi qeyd olunub", "Tədbir bu il keçir", "Ötən gün sonra məlum oldu",
    "İl ərzində 5 min turist gəlib", "Xalq artistindən “Gün keçdi” filmi ilə bağlı təklif", "Aktyor illər sonra səhnəyə qayıtdı", "Üstündən illər keçsə də unudulmur",
    "Zəfərin ildönümü qeyd olunur", "Saat 10:40 radələrində baş verib", "2021-ci il noyabrın 30-u"]) assert.deepEqual(say(t), [], t);

  // 3) Say haradan bilinir: mənbədə eyni quruluş sayla yazılıb və ya tək bir tam tarixdən hesablanır. Uydurulmur.
  assert.deepEqual(S.doldur(b, { istinad: [m], menbe: esli, tarix }).text, b.replace("illər ötür", "5 il ötür"));
  assert.match(S.doldur(b, { istinad: [m], menbe: esli, tarix }).duzelis[0].esas, /sayla yazılıb; tarixdən də 5 \(2021-11-30 → 2026-11-30\)/);
  assert.equal(S.doldur(q, { istinad: [b, m], tarix }).text, "Qaraheybət qəzasından 5 il ötür", "mənbəsiz: mətndəki tarixdən");
  assert.equal(S.doldur(q, { istinad: [m], tarix: tarix - 86400e3 }).text, "Qaraheybət qəzasından 4 il ötür", "ildönümündən bir gün əvvəl 4 il dolub");
  assert.equal(S.doldur(q, { istinad: ["Hadisə 2021-ci ildə baş verib."], tarix }).text, q, "yalnız il bilinir: dolan illərin sayı bilinmir");
  assert.equal(S.doldur(q, { istinad: ["Hadisə 2021-ci il noyabrın 30-da baş verib. Təmir 2023-cü il mayın 5-də bitib."], tarix }).text, q, "iki il — hansı?");
  assert.equal(S.doldur(q, { istinad: [m], menbe: "Qəzadan 4 il ötür.", tarix }).text, q, "mənbə 4, tarix 5 deyir: say bilinmir");
  assert.equal(S.doldur(q, { menbe: "Qəzadan 5 il ötür. Başqa hadisədən 7 il ötür.", tarix }).text, q, "mənbədə iki say");
  assert.equal(S.doldur("Qəzada nəfər ölüb", { istinad: ["Qəzada 3 nəfər ölüb, 5 nəfər yaralanıb."] }).text, "Qəzada 3 nəfər ölüb", "sayğac: eyni felin sayı");
  assert.equal(S.doldur("Faciənin ildönümüdür", { istinad: ["Faciə 2021-ci ildə baş verib."], tarix }).text, "Faciənin 5-ci ildönümüdür");
  assert.equal(S.doldur("Faciənin ildönümüdür", { istinad: ["Faciə barədə məlumat yayılıb."], tarix }).text, "Faciənin ildönümüdür", "say bilinmir — olduğu kimi qalır və keçir");
  assert.deepEqual([1, 3, 4, 5, 6, 9, 10, 20, 30, 40, 50, 60, 80, 90, 100, 1000].map(n => `${n}-${S.siraSek(n)}`),
    ["1-ci", "3-cü", "4-cü", "5-ci", "6-cı", "9-cu", "10-cu", "20-ci", "30-cu", "40-cı", "50-ci", "60-cı", "80-ci", "90-cı", "100-cü", "1000-ci"]);
  // Qeyri-müəyyən «illər ötür»: say bilinəndə keçmir, bilinməyəndə olar.
  assert.deepEqual(say(b, { istinad: [m] }), ["illər ötür"]);
  assert.deepEqual(say(b), []);

  // 4) Seçim (dilDovresi): bilinən say yerinə yazılır — Gemini-yə sorğu getmir.
  const env = { GEMINI_API_KEY: "k", VIDEO_GEMINI_WAIT_MS: "0" };
  const gemini = cavablar => { const sorgular = []; let i = 0; return { sorgular, f: async (u, o) => {
    if (!o?.method) return { ok: true, json: async () => ({ models: [{ name: "models/gemini-9-flash", supportedGenerationMethods: ["generateContent"] }] }) };
    sorgular.push(JSON.parse(o.body).contents[0].parts[0].text);
    const c = cavablar[Math.min(i++, cavablar.length - 1)];
    return { ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text: JSON.stringify(c) }] } }] }) };
  } }; };
  const yoxla = M => (bb, t) => { const d = VS.dilQapi(bb, t, M, env); return d && !d.kecir ? "dil: " + d.sebeb : ""; };
  let g = gemini([{ title: "x", text: "x" }]), jurnal = [];
  let r = await VS.dilDovresi(b, m, esli, yoxla(esli), { env, fetch: g.f, log: x => jurnal.push(x), tarix });
  assert.deepEqual([r.why, r.title, r.text, g.sorgular.length], ["", b.replace("illər ötür", "5 il ötür"), m, 0]);
  assert.ok(jurnal.some(x => x.startsWith("video: say düzəlişi — başlıq: «illər ötür» → «5 il ötür» (")), jurnal.join("\n"));
  // Say bilinmir: video yoxdur, Gemini-yə sorğu getmir (mətndə başqa şübhəli söz olsa da).
  const M2 = "Şəhərdə ağır qəzanın ildönümü ilə bağlı anım tədbiri keçirilib. Tədbirdə rəsmilər və sakinlər iştirak edib.";
  const m2 = "Şəhərdə ağır qəzanın qurbanları anılıb. Tədbirdə rəsmilər və sakinlər iştirak edib. Komandanın avtobusu şoses kənarında uzun müddət gözləyib.";
  g = gemini([{ title: "Qəzadan 7 il ötür", text: m2.replace("şoses", "şose") }]); jurnal = [];
  r = await VS.dilDovresi("Ağır qəzadan il ötür", m2, M2, yoxla(M2), { env, fetch: g.f, log: x => jurnal.push(x), tarix });
  assert.match(r.why, /^dil: «il ötür» — say tələb edən ifadə rəqəmsizdir$/);
  assert.deepEqual([r.title, g.sorgular.length], ["Ağır qəzadan il ötür", 0]);
  assert.ok(jurnal.includes("video: dil qapısı — saxlandı: «il ötür» — say tələb edən ifadə rəqəmsizdir"), jurnal.join("\n"));
  // Başqa sözün düzəlişi başlığa rəqəm əlavə edə bilməz.
  g = gemini([{ title: "Qəzanın 7 qurbanı anılıb", text: m2.replace("şoses", "şose") }]); jurnal = [];
  r = await VS.dilDovresi("Qəzanın qurbanları anılıb", m2, M2, yoxla(M2), { env, fetch: g.f, log: x => jurnal.push(x), tarix });
  assert.deepEqual([r.why, r.title, r.text], ["", "Qəzanın qurbanları anılıb", m2]);
  assert.ok(jurnal.includes("video: dil düzəlişi 1 — rədd edildi: başlıqda əvvəlki mətndə və mənbədə olmayan rəqəm (7)"), jurnal.join("\n"));
  // Düzəliş göstərişində «say» sinfi yoxdur: modeldən rəqəm istənilmir.
  assert.ok(!VS.dilPromptOf("b", "m", { subheli: [{ soz: "il ötür", nov: "say" }, { soz: "dere", nov: "turk" }] }).includes("il ötür"));
  // Xəbər videosu: başlıq mənbənindir (dəyişmir) — saysız başlıqla video olmur.
  r = await VS.dilDovresi("Ağır qəzadan il ötür", m2.replace("şoses", "şose"), M2, yoxla(M2), { env, fetch: g.f, log: () => {}, basliq: false, tarix });
  assert.match(r.why, /say tələb edən ifadə rəqəmsizdir/);

  // 5) Qısa başlıq başlıqdan ayrı yaranır: say doldurulur; bilinmirsə, yeni rəqəm və ya ad varsa, yarımçıq bitirsə atılır.
  jurnal = [];
  const ctx = { title: b.replace("illər ötür", "5 il ötür"), text: m, tarix, log: x => jurnal.push(x) };
  assert.equal(VS.qisaDilli(q, esli, {}, ctx), "Qaraheybət qəzasından 5 il ötür");
  assert.ok(jurnal[0].startsWith("video: say düzəlişi — qısa başlıq: «il ötür» → «5 il ötür» ("), jurnal.join("\n"));
  const T = "Bakıda yol qəzası baş verib", MT = "Bakının Nərimanov rayonunda iki avtomobil toqquşub. Qəzada 3 nəfər xəsarət alıb. Polis araşdırma aparır.";
  const qd = s => VS.qisaDilli(s, "", {}, { title: T, text: MT, tarix, log: x => jurnal.push(x) });
  assert.equal(qd("Bakıda qəzada 3 nəfər yaralanıb"), "Bakıda qəzada 3 nəfər yaralanıb", "sinonim («xəsarət alıb» → «yaralanıb») uyğunsuzluq deyil");
  assert.equal(qd("Bakıda qəzada nəfər xəsarət alıb"), "Bakıda qəzada 3 nəfər xəsarət alıb");
  jurnal = [];
  assert.equal(qd("Bakıda qəzadan gün sonra açıqlama"), "");
  assert.equal(jurnal[0], "video: qısa başlıq atıldı — «Bakıda qəzadan gün sonra açıqlama»: «gün sonra» — say tələb edən ifadə rəqəmsizdir");
  assert.equal(qd("Bakıda qəzada 5 nəfər xəsarət alıb"), "", "başlıqda, mətndə və mənbədə olmayan rəqəm");
  assert.equal(qd("Bakıda Sumqayıt yolunda qəza olub"), "", "başlıqda, mətndə və mənbədə olmayan ad");
  assert.equal(qd("Bakıda iki avtomobil toqquşub və"), "", "yarımçıq bitir");
  assert.match(jurnal.join("\n"), /olmayan rəqəm: 5[\s\S]*olmayan ad: «Sumqayıt»[\s\S]*yarımçıq bitir: «və»/);

  // 6) Son qapı (iş axını): qısa başlıq jurnala yazılır; saysız ifadə ilə video getmir. Paylaşımın mətni xeber.json-dadır (esli.metn).
  const { spawnSync } = require("child_process");
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "say-")), vf = path.join(d, "video.json"), xf = path.join(d, "xeber.json");
  const calis = (v, x) => { fs.writeFileSync(vf, JSON.stringify(v)); fs.writeFileSync(xf, JSON.stringify(x)); return spawnSync(process.execPath, [path.join(root, ".github/scripts/dil-yoxla.cjs"), "video", vf, xf], { encoding: "utf8" }); };
  let c = calis({ lang: "az", title: b.replace("illər ötür", "5 il ötür"), text: m }, { qisa: q, esli: { metn: esli } });
  assert.equal(c.status, 1);
  assert.match(c.stdout, /dil qapısı: qısa başlıq — «Qaraheybət qəzasından il ötür»/);
  assert.match(c.stdout, /::error::Dil qapısı: video getmir — «il ötür» — say tələb edən ifadə rəqəmsizdir/);
  c = calis({ lang: "az", title: b, text: m.replace("Hadisə 2021-ci il noyabrın 30-u, saat 10:40 radələrində", "Hadisə") }, { esli: { metn: esli.replace(/Hadisə 2021[^\n]*\n/, "") } });
  assert.equal(c.status, 1, "«illər ötür»: say paylaşımın mətnindən bilinir");
  assert.equal(calis({ lang: "az", title: b.replace("illər ötür", "5 il ötür"), text: m }, { qisa: "Qaraheybət qəzasından 5 il ötür", esli: { metn: esli } }).status, 0);

  // Oxunan hissələr cümlənin ortasından bölünür («…qəzadan 5» / «il ötür.»): say əvvəlki hissədədir — yalan həyəcan olmamalıdır.
  const bolunmus = { title: "Ağır qəzadan 5 il ötür", text: "Bu gün ağır qəzadan 5 il ötür. Qəzada 3 nəfər xəsarət alıb.", oxunan: ["Bu gün ağır qəzadan 5", "il ötür.", "Qəzada 3", "nəfər xəsarət alıb."] };
  assert.equal(DY.videoYoxla(bolunmus).kecir, true);
  assert.equal(DY.videoYoxla({ ...bolunmus, oxunan: ["Bu gün ağır qəzadan", "il ötür."] }).kecir, false, "oxunan hissədə say yoxdur");

  // 7) Qaydalar verilənlərdir (say.txt): fayl oxunmasa qapı bağlıdır; lüğəti olmayan dildə yoxlanmır.
  const k = fs.mkdtempSync(path.join(os.tmpdir(), "saykok-"));
  assert.throws(() => S.qayda("az", { kok: k }), /say\.txt oxunmadı/);
  assert.equal(S.qayda("xx", { kok: k }), null);
  fs.mkdirSync(path.join(k, "az"));
  fs.writeFileSync(path.join(k, "az", "say.txt"), "vahid: il=illər\n");
  assert.throws(() => S.qayda("az", { kok: k }), /say\.txt: «kecid» sətri yoxdur/);
  const Q = S.qayda("az");
  assert.ok(Q.vahid.has("il") && Q.cem.get("illər") === "il" && Q.aile.get("ötür") === "kecid" && Q.saygac.has("nəfər") && Q.ay.length === 12);
  assert.match(read(".github/dil/az/LISENZIYA.md"), /say\.txt/);
  // Göstəriş də bunu deyir, amma qapı göstərişə güvənmir.
  assert.match(read(".github/dil/az/gosteris.txt"), /«5 il ötür»/);
  // Sənəd: sahibin sözü, iş, ölçü, sərhəd.
  const sened = read("docs/sosial-video.md");
  for (const s of ["### Say qapısı", "Neçə il ötür", "46401015253", "say.txt", "112 568"]) assert.ok(sened.includes(s), `sənəddə «${s}» yoxdur`);
});

test("say qapısı: a date cannot lose its year — «2021-ci il noyabrın 30-u» in the source stays a 2021 date in the text, the year comes from the source", async () => {
  // Koordinator, 2026-11-30 (önizləmə 46406753395, 11:10 UTC): mənbə «Hadisə 2021-ci il noyabrın 30-u, saat 10:40 radələrində…» yazmışdı,
  // Gemini-nin mətni «Hadisə noyabrın otuzu, saat on radələrində… baş verib» oldu — beş il əvvəlki qəza bu günün hadisəsi kimi oxunur.
  const esli = "DSX hərbi helikopterinin Xızı rayonu ərazisində yerləşən “Qaraheybət” aviasiya poliqonunda qəzaya uğramasından 5 il ötür.\nHadisə 2021-ci il noyabrın 30-u, saat 10:40 radələrində təlim uçuşları yerinə yetirərkən baş verib.\nHəmin gün 14 hərbçimiz şəhid olub.";
  const b = "Qaraheybət poliqonunda Dövlət Sərhəd Xidmətinin helikopterinin qəzaya uğramasından 5 il ötür";
  const m = "Dövlət Sərhəd Xidmətinin hərbi helikopteri Xızı rayonu ərazisində yerləşən Qaraheybət aviasiya poliqonunda qəzaya uğrayıb. Hadisə noyabrın otuzu, saat on radələrində təlim uçuşları yerinə yetirərkən baş verib. Qəza nəticəsində on dörd hərbçi şəhid olub.";
  const tarix = Date.parse("2026-11-30T11:10:00Z"), S = DY.DS, Q = S.qayda("az");
  const il = (t, o = {}) => S.yoxla(t, { tarix, menbe: esli, ...o }).filter(x => x.nov === "il").map(x => [x.soz, x.teklif]);

  // 1) Sinif sərtdir və qapının özü düzəldir (Gemini-yə getmir): il mənbədən yerinə yazılır.
  assert.ok(DY.SERT.has("il") && DY.OZU.has("il") && DY.OZU.has("say"));
  assert.deepEqual(il(m), [["noyabrın otuzu", "2021-ci il noyabrın otuzu"]]);
  assert.equal(S.doldur(m, { menbe: esli, tarix }).text, m.replace("noyabrın otuzu", "2021-ci il noyabrın otuzu"));
  const r0 = DY.metnYoxla({ basliq: b, metn: m, menbe: esli }, { tarix });
  assert.deepEqual([r0.kecir, sinifler(r0), r0.duzelt], [false, ["il"], false]);
  assert.match(r0.sebeb, /^«noyabrın otuzu» — tarixin ili düşüb \(2021-ci il noyabrın otuzu\)$/);

  // 2) Tarix rəqəmlə və sözlə, iki düzülüşdə oxunur; il önündə («2021-ci il», «iki min iyirmi birinci il») və ya ardınca ola bilər.
  const oxu = t => S.tarixSozleri(t, Q).map(q => [q.y, q.m, q.d]);
  assert.deepEqual(oxu("Hadisə 2021-ci il noyabrın 30-u baş verib"), [[2021, 11, 30]]);
  assert.deepEqual(oxu("İki min iyirmi birinci il noyabrın otuzunda baş verən hadisə"), [[2021, 11, 30]]);
  assert.deepEqual(oxu("30 noyabr 2021-ci ildə; 2020-ci il 27 sentyabrda; 05.05.2020"), [[2021, 11, 30], [2020, 9, 27], [2020, 5, 5]]);
  assert.deepEqual(oxu("noyabrın 30-da, iyirmi beş dekabrda, mayın birindən"), [[null, 11, 30], [null, 12, 25], [null, 5, 1]]);
  assert.deepEqual(oxu("keçən ilin 1 noyabr tarixində"), [[0, 11, 1]], "il nisbi verilib — ilsiz deyil");
  assert.deepEqual(oxu("on dörd hərbçi şəhid olub, saat on radələrində"), []);
  for (const [t, s] of [["Qəza noyabrın 30-da təlim uçuşları zamanı baş verib.", "2021-ci il noyabrın 30-da"], ["Hadisə 30 noyabrda təlim uçuşları yerinə yetirərkən baş verib.", "2021-ci il 30 noyabrda"],
    ["Noyabrın 30-u təlim uçuşları yerinə yetirərkən hadisə baş verib.", "2021-ci il noyabrın 30-u"]]) assert.equal(il(t)[0]?.[1], s, t);

  // 3) Yalan həyəcan olmamalıdır.
  for (const [t, o, niye] of [
    [m.replace("noyabrın otuzu", "2021-ci il noyabrın otuzu"), {}, "il yerindədir"],
    ["Qəza təlim uçuşu zamanı baş verib. İki min iyirmi birinci il noyabrın otuzunda baş verən hadisə nəticəsində on dörd hərbi qulluqçu şəhid olub.", {}, "il sözlə yazılıb (iş 46352336005)"],
    ["Qəza 2021-ci ildə baş verib. Hadisə noyabrın 30-da təlim uçuşları yerinə yetirərkən baş verib.", {}, "il mətnin özündə var"],
    ["Beş il əvvəl noyabrın 30-da təlim uçuşları yerinə yetirərkən hadisə baş verib.", {}, "cümlədə saylı «il» var"],
    ["Noyabrın 30-da şəhidlərin anım mərasimi keçirilib.", {}, "bu ilin günü ola bilər: cümlə mənbənin illi cümləsinə oxşamır, gün bu gündür"],
    ["Hadisə noyabrın 28-də qeydə alınıb.", { menbe: "Noyabrın 28-də Batumi hava limanında azarkeşlər arasında qarşıdurma baş verib." }, "mənbədə il yoxdur"],
    ["Hadisə noyabrın 30-da təlim uçuşları yerinə yetirərkən baş verib.", { menbe: esli.replace("2021-ci", "2026-cı") }, "mənbədəki il bu ildir"],
    ["Təlim uçuşları dekabrın 5-də keçiriləcək.", {}, "mənbədə belə gün yoxdur"],
  ]) assert.deepEqual(il(t, o), [], niye);
  // Mənbədə həmin gün iki fərqli illə yazılıb: il yerinə yazıla bilmir — mətn keçmir.
  const iki = esli + "\nOxşar hadisə 2019-cu il noyabrın 30-da təlim uçuşları yerinə yetirərkən baş vermişdi.";
  const r2 = S.yoxla("Hadisə noyabrın 30-da təlim uçuşları yerinə yetirərkən baş verib.", { menbe: iki, tarix });
  assert.deepEqual([r2.length, r2[0].nov, r2[0].evez, r2[0].teklif], [1, "il", null, ""]);
  // Gələcək il də ildir: «2027-ci il yanvarın 1-dən» → «yanvarın 1-dən» olmur.
  assert.equal(S.doldur("Yeni qayda yanvarın 1-dən qüvvəyə minir.", { menbe: "Yeni qayda 2027-ci il yanvarın 1-dən qüvvəyə minir.", tarix }).text, "Yeni qayda 2027-ci il yanvarın 1-dən qüvvəyə minir.");

  // 4) Seçim (dilDovresi): il yerinə yazılır, Gemini-yə sorğu getmir; yazıla bilmirsə video yoxdur.
  const env = { GEMINI_API_KEY: "k", VIDEO_GEMINI_WAIT_MS: "0" };
  let sorgu = 0;
  const f = async (u, o) => { if (o?.method) sorgu++; return { ok: true, status: 200, json: async () => ({ models: [{ name: "models/gemini-9-flash", supportedGenerationMethods: ["generateContent"] }], candidates: [{ content: { parts: [{ text: "{}" }] } }] }) }; };
  const yoxla = M => (bb, t) => { const d = VS.dilQapi(bb, t, M, env); return d && !d.kecir ? "dil: " + d.sebeb : ""; };
  let jurnal = [];
  let r = await VS.dilDovresi(b, m, esli, yoxla(esli), { env, fetch: f, log: x => jurnal.push(x), tarix });
  assert.deepEqual([r.why, r.title, r.text, sorgu], ["", b, m.replace("noyabrın otuzu", "2021-ci il noyabrın otuzu"), 0]);
  assert.ok(jurnal.includes("video: say düzəlişi — mətn: «noyabrın otuzu» → «2021-ci il noyabrın otuzu» (mənbədə 2021-ci il)"), jurnal.join("\n"));
  r = await VS.dilDovresi(b, m.replace("noyabrın otuzu", "noyabrın 30-da"), iki, yoxla(iki), { env, fetch: f, log: () => {}, tarix });
  assert.match(r.why, /^dil: «noyabrın 30-da» — tarixin ili düşüb$/);
  assert.equal(sorgu, 0);

  // 5) Son qapı: kanal və hesab videosunda paylaşımın mətni xeber.json-dadır.
  const { spawnSync } = require("child_process");
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "il-")), vf = path.join(d, "video.json"), xf = path.join(d, "xeber.json");
  const calis = (v, x) => { fs.writeFileSync(vf, JSON.stringify(v)); fs.writeFileSync(xf, JSON.stringify(x)); return spawnSync(process.execPath, [path.join(root, ".github/scripts/dil-yoxla.cjs"), "video", vf, xf], { encoding: "utf8" }); };
  const c = calis({ lang: "az", title: b, text: m }, { esli: { metn: esli } });
  assert.equal(c.status, 1);
  assert.match(c.stdout, /::error::Dil qapısı: video getmir — «noyabrın otuzu» — tarixin ili düşüb \(2021-ci il noyabrın otuzu\)/);
  assert.equal(calis({ lang: "az", title: b, text: m.replace("noyabrın otuzu", "2021-ci il noyabrın otuzu") }, { esli: { metn: esli } }).status, 0);

  // 6) Sözlə yazılan say mənbədə yoxdursa yalnız qeyd olunur (ölçü üçün; saxlamır). Rəqəmlə yazılan sayı checkText yoxlayır.
  const M6 = esli + "\nQəza nəticəsində yaralanan iki nəfər hazırda xidmətini davam etdirir. Hadisə ilə bağlı cinayət işi başlanıb və araşdırma aparılıb.";
  const qeyd = t => DY.yaziYoxla(t, { menbe: M6, tarix }).subheli.filter(x => x.nov === "sozsay").map(x => x.soz);
  assert.deepEqual(qeyd("Qəza nəticəsində on dörd hərbçi şəhid olub, iki nəfər yaralanıb."), []);
  assert.deepEqual(qeyd("Qəza nəticəsində on beş hərbçi şəhid olub."), ["on beş"]);
  assert.deepEqual(qeyd("Hadisə noyabrın iyirmi səkkizində qeydə alınıb, 300 min manat ziyan dəyib, bir nəfər saxlanılıb."), [], "şəkilçili say, «300 min» və «bir» sayılmır");
  const r6 = DY.yaziYoxla("Qəza nəticəsində on beş hərbçi şəhid olub. Hadisə ilə bağlı cinayət işi başlanıb və araşdırma aparılıb.", { menbe: M6, tarix });
  assert.deepEqual([r6.kecir, r6.duzelt], [true, false]);
  assert.deepEqual(DY.yaziYoxla("Qəza nəticəsində on beş hərbçi şəhid olub.", { menbe: "Fifteen servicemen were killed in the helicopter crash, officials said on Monday.", tarix }).subheli.filter(x => x.nov === "sozsay"), [], "yalnız Azərbaycan dilindəki mənbə ilə");

  const sened = read("docs/sosial-video.md");
  for (const s of ["### Tarixin ili", "46406753395", "noyabrın otuzu", "sözlə yazılan say"]) assert.ok(sened.includes(s), `sənəddə «${s}» yoxdur`);
});

test("idman qapısı: a sport has its own words — basketball has no «qol»; the term is replaced or the video is held, and a name keeps the source's reading", async () => {
  // Sahib, 2026-11-30 (Instagram ekran şəkli): «Basketə qol deyir». İş 46419262421 (12:30 UTC, X @NBA, Instagram-a getdi): başlıq
  // «Qıy Santosun son saniyə qolu və komanda yoldaşlarının reaksiyası». İzah (X yazıçısı) «Qiy Santosun son saniyə qolu…» idi; mənbədə
  // «Gui Santos». «Qiy» cümlə başında olduğu üçün dil qapısı onu «nöqtəsiz yazılış (Qıy)» saydı və düzəliş «Qıy» yazdı.
  const esli = "Gui Santos for the win! The bench goes wild as Gui Santos hits the game-winner at the buzzer on a bad knee.";
  const b = "Qiy Santosun son saniyə qolu və komanda yoldaşlarının reaksiyası";
  const m = `${b}. Qiy Santos zədəli dizi ilə oyuna çıxmağa qərar verib. Komanda yoldaşları və ehtiyat oyunçular skamyası qələbəni böyük sevinclə qarşılayıb.`;
  const S = DY.DS, I = S.idmanQayda("az"), NBA = "NBA @NBA";
  const duz = (t, o = {}) => S.doldur(t, { baglam: NBA, ...o }).text;
  const qalan = (t, o = {}) => S.yoxla(t, { baglam: NBA, ...o }).filter(x => !x.evez).map(x => [x.soz, x.nov]);

  // 1) Növ hesabın adından, mənbədəki və mətndəki sözlərdən tanınır; iki növ tanınırsa yoxlama işləmir.
  assert.equal(S.idmanNovu(I, "NBA (X) https://x.com/NBA/status/1"), "basketbol");
  assert.equal(S.idmanNovu(I, "Basketbolçular meydana çıxıb"), "basketbol");
  assert.equal(S.idmanNovu(I, "Formula 1 pilotu Corc Rassell"), "avtoyaris");
  assert.equal(S.idmanNovu(I, "Yeni dərmanın formulası açıqlanıb"), "", "«formula!» yalnız özüdür");
  assert.equal(S.idmanNovu(I, "Futbol üzrə Azərbaycan Premyer Liqası"), "futbol");
  assert.equal(S.idmanNovu(I, "Futbolçu NBA oyununa baxıb"), "", "iki növ");
  assert.equal(S.idmanNovu(I, "Bakıda yağış yağıb"), "");

  // 2) Yad termin qarşılığı ilə əvəz olunur; şəkilçi yeni kökün ahənginə uyğunlaşır.
  for (const [t, s] of [
    ["Santosun son saniyə qolu və komandanın reaksiyası", "Santosun son saniyə atışı və komandanın reaksiyası"],
    ["Qələbə qolunun möhtəşəm anı", "Qələbə atışının möhtəşəm anı"],
    ["Basketbol matçında son saniyə qolu ilə qələbə anı", "Basketbol matçında son saniyə atışı ilə qələbə anı"],
    ["Santos son saniyədə qol vurub və komandasına qələbə qazandırıb", "Santos son saniyədə xal qazanıb və komandasına qələbə qazandırıb"],
    ["Kürri qələbə qolunu vuraraq oyunu bitirib", "Kürri qələbə atışını yerinə yetirərək oyunu bitirib"],
    ["Qollar hesabı dəyişdi", "Atışlar hesabı dəyişdi"],
    ["Gui Santos son saniyə zərbəsi ilə komandasına qələbə qazandırdı", "Gui Santos son saniyə atışı ilə komandasına qələbə qazandırdı"],
    ["Zərbənin dəqiqliyi yüksək idi, zərbələrdən sonra hesab dəyişdi", "Atışın dəqiqliyi yüksək idi, atışlardan sonra hesab dəyişdi"],
  ]) assert.equal(duz(t), s, t);
  assert.equal(S.sekUygun("unun", "atış") + S.sekUygun("ub", "qazan") + S.sekUygun("araq", "yetir"), "ınınıbərək");
  // Öz mənasında işlənən söz, başqa söz və başqa növ: toxunulmur.
  for (const t of ["Kürri sağ qolundan zədə alıb və oyunu tərk edib", "Komanda ağır zərbə aldı", "“Qolden Steyt” səfərdə qalib gəlib", "Oyunçu topu qoltuğunun altında saxlayıb"]) assert.deepEqual([duz(t), qalan(t)], [t, []], t);
  assert.equal(S.doldur("Ronaldo 987-ci qolunu vurdu", { baglam: "Bizim.Media", menbe: "Futbol üzrə çempionatda Əl Nəsr qalib gəlib." }).text, "Ronaldo 987-ci qolunu vurdu", "futbolda «qol» var");
  assert.equal(S.doldur("Messi qol vurdu, NBA ulduzu tribunada idi", { menbe: "Futbol matçı" }).text, "Messi qol vurdu, NBA ulduzu tribunada idi", "iki növ");
  assert.equal(S.doldur("Santosun son saniyə qolu", {}).text, "Santosun son saniyə qolu", "növ bilinmir");
  assert.equal(S.doldur("Zverev qol vurub", { baglam: "ATP Tour" }).text, "Zverev xal qazanıb");
  // Qarşılığı olmayan yad termin əvəz olunmur — mətn keçmir.
  assert.deepEqual(qalan("Oyunçu penaltini dəqiq yerinə yetirib"), [["penaltini", "idman"]]);
  assert.deepEqual(qalan("Hemilton yarışda qol vurub", { baglam: "Formula 1 (X)" }), [["qol", "idman"]]);
  const r1 = DY.yaziYoxla("Basketbol matçında oyunçu penaltini dəqiq yerinə yetirib. Komanda qələbə qazanıb və azarkeşlər sevinib.");
  assert.deepEqual([r1.kecir, sinifler(r1), r1.duzelt], [false, ["idman"], false]);
  assert.ok(DY.SERT.has("idman") && DY.OZU.has("idman") && DY.SERT.has("adyaz") && DY.OZU.has("adyaz"));

  // 3) Ad. Ad-soyad cütü: böyük hərfli naməlum söz, ardınca mənbədəki ad — addır, «nöqtəsiz yazılış» sayılmır (Qiy → Qıy olmur).
  const r3 = DY.metnYoxla({ basliq: b.replace("Qiy", "Giy"), metn: m.replace(/Qiy/g, "Giy"), menbe: esli });
  assert.deepEqual(r3.subheli.filter(x => x.nov === "herf"), []);
  assert.deepEqual(DY.metnYoxla({ basliq: b, metn: m, menbe: esli }).subheli.filter(x => x.nov === "herf"), [], "«Qiy» — ad-soyad cütü");
  assert.equal(DY.yaziYoxla("Qiy vuran quşlar göyə qalxıb. Hadisə şəhərin mərkəzində baş verib və polis araşdırma aparır.").subheli.some(x => x.nov === "herf" && x.soz === "Qiy"), true, "mənbədə ad yoxdursa qayda qalır");
  // Səssiz «u» (portuqal, ispan, fransız): «Gui» → «Gi», «Miguel» → «Migel», «Enrique» → «Enrike» — mətn də adı «u»-suz yazıbsa.
  assert.equal(S.doldur(b, { menbe: esli }).text, b.replace("Qiy", "Gi"));
  assert.equal(S.doldur("Mıgel Santos oyunu bitirib", { menbe: "Miguel Santos ended the game." }).text, "Migel Santos oyunu bitirib");
  assert.equal(S.doldur("Enrıke Peres qalib gəlib", { menbe: "Enrique Perez won." }).text, "Enrike Peres qalib gəlib");
  for (const [t, M] of [["Qvido Santos qalib gəlib", "Guido Santos won."], ["Gi Santos qalib gəlib", "Gui Santos won."], ["Gilyermo Peres qalib gəlib", "Guillermo Perez won."], ["Qiy quşlar göyə qalxıb", "Gui Santos won."]])
    assert.equal(S.doldur(t, { menbe: M }).text, t, t);

  // 4) Seçim (dilDovresi): termin və ad yerinə yazılır, Gemini-yə sorğu getmir.
  const env = { GEMINI_API_KEY: "k", VIDEO_GEMINI_WAIT_MS: "0" };
  let sorgu = 0;
  const f = async (u, o) => { if (o?.method) sorgu++; return { ok: true, status: 200, json: async () => ({ models: [{ name: "models/gemini-9-flash", supportedGenerationMethods: ["generateContent"] }], candidates: [{ content: { parts: [{ text: "{}" }] } }] }) }; };
  const yoxla = (bb, t) => { const d = VS.dilQapi(bb, t, esli, env, NBA); return d && !d.kecir ? "dil: " + d.sebeb : ""; };
  const jurnal = [];
  let r = await VS.dilDovresi(b, m, esli, yoxla, { env, fetch: f, log: x => jurnal.push(x), baglam: NBA });
  assert.deepEqual([r.why, r.title, sorgu], ["", "Gi Santosun son saniyə atışı və komanda yoldaşlarının reaksiyası", 0]);
  assert.equal(r.text, m.replace(/Qiy/g, "Gi").replace("qolu", "atışı"));
  assert.ok(jurnal.includes("video: say düzəlişi — başlıq: «Qiy» → «Gi» (mənbədə «Gui»: səssiz «u»)") && jurnal.includes("video: say düzəlişi — başlıq: «qolu» → «atışı» (basketbol: «qol» yoxdur)"), jurnal.join("\n"));
  // Hesabın adı yoxlamaya da çatır (checkText → dilQapi): əvəzi olmayan terminlə video yoxdur.
  r = await VS.dilDovresi("Oyunçu penaltini dəqiq yerinə yetirib", m.replace(/Qiy/g, "Gi").replace("qolu", "atışı"), esli, yoxla, { env, fetch: f, log: () => {}, baglam: NBA });
  assert.match(r.why, /^dil: «penaltini» — idman növünə yad termin$/);
  assert.equal(sorgu, 0);
  for (const [ad, src] of [["video-dunya.cjs", read(".github/scripts/video-dunya.cjs")], ["video-ssenari.cjs", read(".github/scripts/video-ssenari.cjs")]]) assert.match(src, /baglam/, ad);
  assert.match(read(".github/scripts/video-ssenari.cjs"), /dilQapi\(clean\(a\?\.title\), text, hed\.dilMenbe \?\? source, undefined, clean\(a\?\.source\)\)/);

  // 5) Son qapı: hesabın adı video.json-dadır (source, sourceUrl).
  const { spawnSync } = require("child_process");
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "idman-")), vf = path.join(d, "video.json");
  const calis = v => { fs.writeFileSync(vf, JSON.stringify(v)); return spawnSync(process.execPath, [path.join(root, ".github/scripts/dil-yoxla.cjs"), "video", vf], { encoding: "utf8" }); };
  const c = calis({ lang: "az", title: b.replace("Qiy", "Gi"), text: m.replace(/Qiy/g, "Gi"), source: "NBA (X)", sourceUrl: "https://x.com/NBA/status/2127252740166529081" });
  assert.equal(c.status, 1);
  assert.match(c.stdout, /::error::Dil qapısı: video getmir — «qolu» — idman növünə yad termin \(atışı\)/);
  assert.equal(calis({ lang: "az", title: b.replace("Qiy", "Gi").replace("qolu", "atışı"), text: m.replace(/Qiy/g, "Gi").replace("qolu", "atışı"), source: "NBA (X)" }).status, 0);

  // 6) Terminlər verilənlərdir (idman.txt): fayl oxunmasa qapı bağlıdır.
  assert.deepEqual([I.get("basketbol").yad.get("qol"), I.get("basketbol").yad.get("penalti"), I.get("basketbol").fel.get("qol vur"), I.get("futbol").yad.has("qol")], ["atış", "", "xal qazan", false]);
  const k = fs.mkdtempSync(path.join(os.tmpdir(), "idmankok-"));
  assert.throws(() => S.idmanQayda("az", { kok: k }), /idman\.txt oxunmadı/);
  assert.equal(S.idmanQayda("xx", { kok: k }), null);
  assert.match(read(".github/dil/az/LISENZIYA.md"), /idman\.txt/);
  assert.match(read(".github/dil/az/gosteris.txt"), /son saniyə atışı/);
  const sened = read("docs/sosial-video.md");
  for (const s of ["### İdman terminləri", "Basketə qol deyir", "46419262421", "idman.txt", "Gui Santos"]) assert.ok(sened.includes(s), `sənəddə «${s}» yoxdur`);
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
  assert.ok(hazirla.indexOf("VIDEO_SES_ALT=1 yigim montaj") > 0 && hazirla.indexOf("VIDEO_SES_ALT=1 yigim montaj") < hazirla.indexOf("rm -f video-out/klip-"));   // yigim: qəsdən rədd — kod 3 (montaj qapısı)
  assert.match(wf, /key: dil-asr-large-v3-turbo-v1/);
  // video-ssenari.cjs dil-yoxla.cjs-i yükləyir: onu qismən yükləyən hər iş axını modulu da yükləməlidir; video işi lüğəti və oxunuş modulunu da.
  for (const f of fs.readdirSync(path.join(root, ".github/workflows")).filter(f => f.endsWith(".yml"))) {
    const y = read(".github/workflows/" + f);
    if (/sparse-checkout:/.test(y) && /\.github\/scripts\/video-ssenari\.cjs\n/.test(y)) assert.match(y, /\.github\/scripts\/dil-yoxla\.cjs\n/, `${f}: dil-yoxla.cjs yüklənmir`);
  }
  for (const p of [".github/dil/\n", ".github/scripts/dil_oxu.py\n", ".github/ses-server/ses-lugat.json\n"]) assert.ok(wf.includes("            " + p), `sosial-video.yml: ${p.trim()} yüklənmir`);
  // Son qapıda saxlanan videonun namizədi ötürülənlərə yazılır: növbəti dövrədə yenidən seçilib növbəni tutmasın.
  const saxla = addim("Saxlanan namizəd (bir də seçilməsin)");
  assert.match(saxla, /if: \$\{\{ \(failure\(\) \|\| steps\.montajqapi\.outputs\.atla == '1'\) && steps\.sec\.outputs\.hazir == '1' && \(steps\.montaj\.outcome == 'failure' \|\| steps\.yoxla\.outcome == 'failure' \|\| steps\.real\.outcome == 'failure' \|\| steps\.ortuk\.outcome == 'failure' \|\| steps\.montajqapi\.outcome == 'failure' \|\| steps\.montajqapi\.outputs\.atla == '1'\) && github\.event_name != 'pull_request'/);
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

// 2026-12-01, iş 46621986757 (hesab videosu @lebedkoss, rusca danışıq): tərcümə altyazısında «vurarsə» getdi. Altyazının yoxlaması dil
// qapısının hökmünü saymırdı, son qapı altyazını heç oxumurdu; lüğət isə şəkilçinin içindəki ahəngi yoxlamırdı («gələcaq» söz sayılırdı).
test("ahəng qapısı: a suffix follows the vowels of its root — «vurarsə» becomes «vurarsa»; translated subtitles pass the language gate in full", async () => {
  // 1) Lüğət: şəkilçinin içində və dodaq ahəngi.
  for (const w of ["gələcaq", "gəlməlı", "gözin", "evün", "vurarsə", "görüntülərü"]) assert.equal(DY.taniyir(L, w), false, w);
  for (const w of ["gələcək", "gəlməli", "gözün", "evin", "vurarsa", "alarkən", "gələrkən", "kitabların", "oxumalı", "radiosu", "saatlar", "kitablar", "deyilsənsə", "bilmiriksə", "lazımdırsa", "vəssalam", "oferta"]) assert.equal(DY.taniyir(L, w), true, w);
  assert.equal(DY.taniyir(L, "evsəsə"), false, "«isə» ədatı iki dəfə gəlmir");

  // 2) Düzəliş: kök lüğətdədir, şəkilçi kökün ahənginə görə yazılanda söz tanınır — yerinə yazılır.
  for (const [a, b] of [["vurarsə", "vurarsa"], ["görüntülərü", "görüntüləri"], ["keçirildı", "keçirildi"], ["cəmiyyətinün", "cəmiyyətinin"], ["olinub", "olunub"], ["orkestrın", "orkestrin"], ["evlərda", "evlərdə"]])
    assert.deepEqual(DY.ahengDuzelt(L, a), [b], a);
  const S = DY.DS, alt = "əgər səni icbari sığortası olmayan şəxs vurarsə, sənin sığortan sənə ziyanı tam həcmdə ödəyir";
  assert.deepEqual(S.doldur(alt), { text: alt.replace("vurarsə", "vurarsa"), duzelis: [{ evvel: "vurarsə", sonra: "vurarsa", esas: "şəkilçi kökün ahənginə uyğunlaşdı" }], qalan: [] });
  assert.equal(S.doldur("Güləşçimuz finalda qalib gəlib.").text, "Güləşçimiz finalda qalib gəlib.", "cümlə başında");

  // 3) Yalançı tutma (arxivdə ölçülüb): alınma söz, mürəkkəb söz, qısa kök, nöqtəsiz yazılış, ad — toxunulmur.
  for (const w of ["oferta", "sanitariya", "klassika", "metrikaları", "təhsilalanlar", "kabində", "diva", "humani", "irfani", "xəyalət"]) assert.deepEqual(DY.ahengDuzelt(L, w), [], w);
  const adlar = "Keçmiş katib Artur Baqdasaryan danışıb. Qaşim qızıl, Minayə bürünc medal qazandı. Qız adları: Melisa, Zeynəb. Sandu bəyanat verib.";
  assert.equal(S.doldur(adlar).text, adlar);
  assert.deepEqual(S.doldur("Artur bəyanat verib.", { menbe: "Артур Багдасарян" }).duzelis, [], "mənbədəki ad");

  // 4) Hökm: «ahenk» sərt sinifdir, qapının özü düzəldir — Gemini-yə getmir.
  assert.ok(DY.SERT.has("ahenk") && DY.OZU.has("ahenk"));
  const r = DY.metnYoxla({ basliq: "Sığorta qaydası", metn: alt + "." });
  assert.deepEqual([r.kecir, sinifler(r), r.duzelt], [false, ["ahenk"], false]);

  // 5) Tərcümə yolu (dilDovresi qapi): dil qapısının hökmü bağlayıcıdır, ahəng yerinə yazılır; düzələ bilməyən mətn getmir.
  const VY = require("../.github/scripts/video-yazi.cjs");
  const env = { GEMINI_API_KEY: "k", VIDEO_GEMINI_WAIT_MS: "0" };
  let sorgu = 0;
  const f = async (u, o) => {
    if (!o?.method) return { ok: true, json: async () => ({ models: [{ name: "models/gemini-9-flash", supportedGenerationMethods: ["generateContent"] }] }) };
    sorgu++;
    const p = JSON.parse(o.body).contents[0].parts[0].text, t = p.slice(p.lastIndexOf("Mətn: ") + 6);
    return { ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text: JSON.stringify({ title: "Sığorta qaydası", text: t }) }] } }] }) };
  };
  const seg = [{ b: 0, s: 5, m: "если тебя ударит человек без страховки" }, { b: 5, s: 9, m: "твоя страховка всё оплатит" }];
  const jurnal = [], dovre = qapi => t => VS.dilDovresi("Sığorta qaydası", t, "", () => "", { env, fetch: f, log: x => jurnal.push(x), basliq: false, qapi });
  let x = await VY.tercumeYoxla(["əgər səni sığortası olmayan şəxs vurarsə", "sənin sığortan ziyanı ödəyir"], seg, { dovre: dovre(true) });
  assert.deepEqual(x.seqmentler.map(q => q.az), ["əgər səni sığortası olmayan şəxs vurarsa", "sənin sığortan ziyanı ödəyir"]);
  assert.ok(jurnal.includes("video: say düzəlişi — mətn: «vurarsə» → «vurarsa» (şəkilçi kökün ahənginə uyğunlaşdı)"), jurnal.join("\n"));
  assert.equal(sorgu, 0);
  const pis = ["şmarqa blüqa vurdu", "zorpaq tımbıl qaçdı"];
  x = await VY.tercumeYoxla(pis, seg, { dovre: dovre(true) });
  assert.match(x.yox || "", /^tərcümə yoxlamadan keçmədi: dil: «/);
  assert.ok(sorgu > 0, "düzəlişə göndərildi");
  x = await VY.tercumeYoxla(pis, seg, { dovre: dovre(false) });
  assert.ok(x.seqmentler, "qapi olmadan (köhnə yol) dil qapısı yalnız məsləhət idi");
  for (const ad of ["video-hesab.cjs", "video-kanal.cjs", "video-dunya.cjs", "video-ssenari.cjs"])
    assert.match(read(`.github/scripts/${ad}`), /tercumeYoxla\([\s\S]{0,200}basliq: false, qapi: true \}\)/, ad);

  // 6) Son qapı: altyazılar xeber.json-dan («tercume.seqmentler[].az») oxunur və ayrıca yoxlanır.
  const { spawnSync } = require("child_process");
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "ahenk-")), vf = path.join(d, "video.json"), xf = path.join(d, "xeber.json");
  const calis = az => {
    fs.writeFileSync(vf, JSON.stringify({ lang: "az", title: "Avtomobilə dəyən ziyanın sığorta ilə ödənilməsi qaydası", text: "Sürücünün sığortası olmayanda ziyan necə ödənilir." }));
    fs.writeFileSync(xf, JSON.stringify({ tercume: { dil: "ru", seqmentler: az.map((a, i) => ({ b: i * 5, s: i * 5 + 4, az: a })), ehate: 1 } }));
    return spawnSync(process.execPath, [path.join(root, ".github/scripts/dil-yoxla.cjs"), "video", vf, xf], { encoding: "utf8" });
  };
  let c = calis(["əgər səni sığortası olmayan şəxs vurarsə", "sənin sığortan ziyanı ödəyir"]);
  assert.equal(c.status, 1, c.stdout);
  assert.match(c.stdout, /dil qapısı: altyazı — 2 seqment: «əgər səni/);
  assert.match(c.stdout, /::error::Dil qapısı: video getmir — altyazıda: «vurarsə» — saitlərin ahəngi pozulub \(vurarsa\)/);
  c = calis(["əgər səni sığortası olmayan şəxs vurarsa", "sənin sığortan ziyanı ödəyir"]);
  assert.equal(c.status, 0, c.stdout);

  const sened = read("docs/sosial-video.md");
  for (const s of ["### Saitlərin ahəngi", "46621986757", "vurarsə", "qapi: true", "altyazı"]) assert.ok(sened.includes(s), `sənəddə «${s}» yoxdur`);
});

// 2026-12-01, iş 46711079206 (X videosu, səhnə adı «Ms. Rachel»): qapı «Ms»-i «lüğətdə yoxdur» deyə düzəlişə göndərdi, model başlıqda
// «Mister Rachel» yazdı, «mister» lüğətdə olduğu üçün adQoru əvəzi qəbul etdi — qadın kişi kimi yazıldı (video getmədi).
test("müraciət: «Ms. Rachel» stays as written — Ms./Mrs./Miss mean xanım, Mr. means cənab; a fix that expands or flips it is undone or rejected", async () => {
  assert.equal(DY.MURACIET.get("Ms"), "xanım");
  assert.equal(DY.MURACIET.get("Mrs"), "xanım");
  assert.equal(DY.MURACIET.get("Miss"), "xanım");
  assert.equal(DY.MURACIET.get("Mr"), "cənab");
  assert.deepEqual([...DY.muracietCinsi("Ms. Rachel və Rachel xanım")], ["qadın"]);
  assert.deepEqual([...DY.muracietCinsi("Mister Rachel, cənab Smit, Mr. Beast")], ["kişi"]);
  assert.equal(DY.muracietCinsi("Mismar və Mrsa").size, 0, "sözün başı müraciət deyil");

  // 1) Qapı: addan əvvəlki müraciət şübhəli deyil, nöqtəsi cümləni bölmür (ardındakı ad cümlə başı sayılmır).
  const b = "Amerikalı xristian fəal Ms. Rachel fələstinlilər haqqında kifayət qədər məlumat verilmədiyini bildirib";
  const m = "Uşaqlar üçün tanınmış aparıcı Ms. Rachel çıxışında fələstinlilər barədə danışıb. Mr. Beast və Miss Universe də bu barədə yazıb.";
  for (const o of [{}, { son: true }]) {
    const r = DY.metnYoxla(b, m, o);
    assert.deepEqual(r.subheli.filter(x => /^(?:Ms|Mr|Mrs|Miss|Rachel|Beast)$/.test(x.soz)).map(x => [x.soz, x.nov]), [], JSON.stringify(r.subheli));
  }

  // 2) adQoru: «Ms.» → «Mister» geri qaytarılır (nöqtəsi ilə); söz sayı dəyişibsə və ya cins dəyişibsə — muraciet (rədd).
  const subheli = [{ soz: "Rachel", nov: "namelum" }];
  let q = DY.adQoru({ title: b, text: m }, { title: b.replace("Ms.", "Mister"), text: m }, { subheli, menbe: "" });
  assert.deepEqual([q.title, q.qaytarildi, q.muraciet], [b, [["Mister", "Ms"]], undefined]);
  q = DY.adQoru({ title: b, text: m }, { title: b.replace("Ms.", "Mr."), text: m }, { subheli, menbe: "" });
  assert.deepEqual([q.title, q.muraciet], [b, undefined], "müraciət qaytarıldı, cins dəyişmədi");
  q = DY.adQoru({ title: b, text: m }, { title: b.replace("Ms. Rachel", "Rachel xanım"), text: m }, { subheli, menbe: "" });
  assert.equal(q.muraciet.length, 1);
  q = DY.adQoru({ title: b }, { title: b.replace("Ms. Rachel", "cənab Rachel") }, { subheli: [{ soz: "ə 0.0%", nov: "dil" }], menbe: "" });
  assert.deepEqual(q.muraciet, ["müraciətin cinsi dəyişdi: qadın → kişi"], "bütöv yenidən yazılan mətndə də");
  const t = "Mr. Beast yeni video yayımladı";
  assert.deepEqual(DY.adQoru({ text: t }, { text: t.replace("yayımladı", "yayımlayıb") }, { subheli: [] }), { text: t.replace("yayımladı", "yayımlayıb"), qaytarildi: [], yeni: [] });

  // 3) Düzəliş dövrəsi (canlı yol): model başlıqda «Mister Rachel» yazır — səhv düzəlir, müraciət qalır; cinsi dəyişən düzəliş rədd olunur.
  const env = { GEMINI_API_KEY: "k", VIDEO_GEMINI_WAIT_MS: "0" };
  const gemini = c => ({ f: async (u, o) => o?.method
    ? { ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text: JSON.stringify(c) }] } }] }) }
    : { ok: true, json: async () => ({ models: [{ name: "models/gemini-9-flash", supportedGenerationMethods: ["generateContent"] }] }) } });
  const S = "Ms. Rachel said Palestinians are not covered enough.";
  const yoxla = (bb, tt) => { const d = VS.dilQapi(bb, tt, S, env); return d && !d.kecir ? "dil: " + d.sebeb : ""; };
  const m2 = "Ms. Rachel çıxışında fələstinlilər barədə danışıb. Aparıcının sözləri şoses kənarında çəkilən videoda yayılıb.";
  let jurnal = [];
  let r = await VS.dilDovresi(b, m2, S, yoxla, { env, fetch: gemini({ title: b.replace("Ms.", "Mister"), text: m2.replace("şoses", "şose") }).f, log: x => jurnal.push(x) });
  assert.deepEqual([r.why, r.title, r.text, r.duzeldi], ["", b, m2.replace("şoses", "şose"), true], jurnal.join("\n"));
  assert.ok(jurnal.includes("video: dil düzəlişi 1 — ad qorundu: «Mister» → «Ms»"), jurnal.join("\n"));
  jurnal = [];
  r = await VS.dilDovresi(b, m2, S, yoxla, { env, fetch: gemini({ title: b.replace("Ms. Rachel", "Cənab Rachel"), text: m2.replace("şoses", "şose") }).f, log: x => jurnal.push(x) });
  assert.deepEqual([r.title, r.text], [b, m2.replace("şoses", "şose")]);
  assert.ok(jurnal.includes("video: dil düzəlişi 1 — ad qorundu: «Cənab» → «Ms»"), jurnal.join("\n"));
  // müraciət qaytarıla bilmir («Rachel xanım» — söz sırası dəyişib): düzəliş rədd olunur, başlıq olduğu kimi qalır
  jurnal = [];
  r = await VS.dilDovresi(b, m2, S, yoxla, { env, fetch: gemini({ title: b.replace("Ms. Rachel", "Rachel xanım"), text: m2.replace("şoses", "şose") }).f, log: x => jurnal.push(x) });
  assert.equal(r.title, b);
  assert.ok(jurnal.includes("video: dil düzəlişi 1 — rədd edildi: müraciət dəyişdi (Ms → —)"), jurnal.join("\n"));

  // 4) Göstəriş də bunu deyir (qapı göstərişə güvənmir).
  assert.match(read(".github/dil/az/gosteris.txt"), /«Ms\. Rachel» \(«Mister Rachel» yox\)/);
});

test("dil: a bare verb root is the imperative and a word («Otur, qızım, otur.», «Dur!») — dotless spellings and Turkish words still stop", () => {
  // İş 47651025240 (kino altyazısı): «otur» lüğətdə yalnız fel kökü idi, «ötür»ün nöqtəsiz yazılışı sayılırdı.
  for (const t of ["Otur, qızım, otur.", "Dur!", "Sən get, mən bu saat qayıdıram."]) assert.equal(DY.yaziYoxla(t, {}).kecir, true, t);
  assert.ok(DY.taniyir(L, "otur") && DY.taniyir(L, "dur"));
  assert.match(DY.yaziYoxla("Onun heyatini dəyişdi.", {}).sebeb, /heyatini/);
  assert.match(DY.yaziYoxla("Bu gün yükselen qiymətlər.", {}).sebeb, /türkcə/);
  assert.match(DY.yaziYoxla("Istanbulun küçələri.", {}).sebeb, /Istanbulun/);
});
