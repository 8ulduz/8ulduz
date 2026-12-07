// Tərcümənin mənası və başlığın tamlığı (koordinator, 2026-12-02; Ms. Rachel önizləməsi, iş 46897832219, video.ass-in 25 sətri).
// Altyazılar həmin işin xeber.json-undandır (tercume.seqmentler). Orijinal ingiliscə sətirlər artefaktda saxlanmır (yalnız sözlərin vaxtı):
// burada onlar altyazının mənasından və koordinatorun izahından bərpa olunub (təxmini) — yoxlanan axındır, model hökmü deyil.
const test = require("node:test");
const assert = require("node:assert/strict");
const VY = require("../.github/scripts/video-yazi.cjs");
const VD = require("../.github/scripts/video-dunya.cjs");

// Koordinatorun 7 sətri (+ başlıq) — real altyazılar, orijinal təxmini.
const RACHEL = [
  { b: 12.4, s: 14.8, m: "I like Zohran, he's so cool.", az: "Zoranı xoşlayıb, necə də sərin." },
  { b: 15.6, s: 16.9, m: "I really like you, Zohran.", az: "Mən səni həqiqətən xoşlayıram, Zoran." },
  { b: 16.9, s: 17.9, m: "But he's one of you.", az: "Amma o, səndəndir." },
  { b: 31.52, s: 34.62, m: "because of their culture.", az: "çünki onların mədəniyyəti kimi." },
  { b: 49.12, s: 52.12, m: "or call him names in preschool, because that's wrong.", az: "və ya məktəbəqədər sinifdə ona zəng etməzdin, çünki bu səhvdir." },
  { b: 58.32, s: 60.72, m: "Yes, baby, there is.", az: "Bəli, körpə var." },
  { b: 65.02, s: 68.42, m: "Adults shouldn't call each other names and be racist.", az: "Böyüklər bir-birlərini adla çağırmamalı və irqçi olmamalıdırlar." },
];
const YAXSI = [
  { b: 0.2, s: 4.7, m: "Why don't people know about Palestinians?", az: "Niyə insanlar fələstinlilər haqqında bilmirlər?" },
  { b: 17.9, s: 19.8, m: "I gotta call him Mayor Mamdani.", az: "Sənə mer Məmdani deməliyəm." },
];
const SETIR = [...YAXSI, ...RACHEL].sort((x, y) => x.b - y.b);
const SEGS = SETIR.map(({ b, s, m }) => ({ b, s, m }));
const TR = { seqmentler: SETIR.map(({ b, s, az }) => ({ b, s, az })), ehate: 1 };
const BASLIQ = "Məktəbəqədər təhsil müəllimi Reyçel adların ələ salınmasının və islamofobiyanın yolverilməz";   // iş 46897832219
const LUGAT = VY.adLugeti([{ o: "Zohran Mamdani", az: "Zöhran Məmdani" }]);
const DUZGUN = new Map([
  ["I like Zohran, he's so cool.", "Zöhranı xoşlayıram, o, çox sərindir."], ["I really like you, Zohran.", "Səni çox bəyənirəm, Zöhran."],
  ["But he's one of you.", "Amma o da sizlərdəndir."], ["because of their culture.", "onların mədəniyyətinə görə."],
  ["or call him names in preschool, because that's wrong.", "və ya bağçada onu ələ salmazdın, çünki bu, yanlışdır."],
  ["Yes, baby, there is.", "Bəli, əzizim, var."], ["Adults shouldn't call each other names and be racist.", "Böyüklər bir-birini ələ salmamalı və irqçi olmamalıdır."],
]);
const YENI_BASLIQ = "Məktəbəqədər təhsil müəllimi Reyçel adların ələ salınmasının yolverilməz olduğunu bildirib";
const sayN = p => (p.match(/^\[\d+\] orijinal:/gm) || []).length;
// Model: redaktor sorğusu (MENA) hər sətrə hökm verir; tərcüməçi sorğusu (YENIDEN) səhv sətirləri yenidən yazır.
function model({ ikinciDeSehv = false, cavabsiz = false, natamam = false } = {}) {
  const sorgu = [];
  const gemini = async p => {
    sorgu.push(p);
    if (cavabsiz) return null;
    if (/tərcümə redaktorusan/.test(p)) {
      const ikinci = sorgu.filter(x => /tərcümə redaktorusan/.test(x)).length > 1;
      const setirler = [...p.matchAll(/^\[(\d+)\] orijinal: «(.*)» \| altyazı: «(.*)»$/gm)].map(([, n, m, az]) => {
        const sehv = RACHEL.some(x => x.az === az) || (ikinci && ikinciDeSehv && /Bəli, əzizim/.test(az));
        return { n: Number(n), ok: !sehv, sebeb: sehv ? `mənası tam deyil («${m}»)` : "" };
      });
      const basSehv = /yolverilməz»/.test(p);
      return JSON.stringify({ basliq: { ok: !basSehv, sebeb: basSehv ? "feili yoxdur, cümlə yarımçıqdır" : "" }, setirler: natamam ? setirler.slice(0, 2) : setirler });
    }
    if (/tərcüməçisisən/.test(p)) {
      const sehvler = [...p.matchAll(/^\[(\d+)\] — /gm)].map(([, n]) => Number(n));
      const orij = [...p.matchAll(/^\[(\d+)\] «(.*)» → «/gm)].reduce((m, [, n, o]) => m.set(Number(n), o), new Map());
      return JSON.stringify({ setirler: sehvler.map(n => ({ n, az: DUZGUN.get(orij.get(n)) || "" })), ...(/başlığı da redaktordan keçmədi/.test(p) ? { basliq: YENI_BASLIQ } : {}) });
    }
    return null;
  };
  return { gemini, sorgu };
}
const ENV = { GEMINI_API_KEY: "g" };

test("translation meaning: the 7 Rachel lines and the verbless title are sent to the editor with their originals and the rules; the faulty ones are retranslated once, checked again and replaced", async () => {
  const { gemini, sorgu } = model(), logs = [];
  const r = await VY.tercumeMena(TR, SEGS, { title: BASLIQ, lugat: LUGAT, kod: "en", env: ENV, gemini, log: s => logs.push(s), basliqYoxla: b => (b.length > 100 ? "uzun" : "") });
  assert.ok(r.seqmentler, JSON.stringify(r) + " | " + logs.join(" | "));
  // Redaktor sorğusu: hər sətir orijinalı ilə, ad lüğəti, idiom qaydası, başlığın sualı.
  const p = sorgu[0];
  assert.match(p, /azərbaycanca mənası tam və düzgündürmü/);
  assert.match(p, /«call someone names» — «ələ salmaq, ləqəb qoymaq» deməkdir; «adla çağırmaq»,\n  «zəng etmək» səhvdir/);
  assert.match(p, /Ad lüğəti: Zohran Mamdani — Zöhran Məmdani/);
  assert.match(p, /tam xəbər cümləsidirmi \(kim nə edib — sonunda feil var, yarımçıq deyil\)/);
  assert.ok(p.includes(`Başlıq: «${BASLIQ}»`));
  assert.equal(sayN(p), SETIR.length);
  for (const x of RACHEL) assert.ok(p.includes(`orijinal: «${x.m}» | altyazı: «${x.az}»`), x.az);
  // Yenidən tərcümə: yalnız səhv sətirlər, səbəbləri və bütün danışıq kontekst kimi; başlıq da.
  const y = sorgu[1];
  assert.match(y, /tərcüməçisisən/);
  assert.equal((y.match(/^\[\d+\] — /gm) || []).length, RACHEL.length);
  assert.match(y, /Videonun başlığı da redaktordan keçmədi \(feili yoxdur, cümlə yarımçıqdır\)/);
  assert.equal(sorgu.length, 3, "redaktor + tərcüməçi + redaktor");
  // Nəticə: 7 sətir yeni tərcümə ilə, qalanlar olduğu kimi; başlıq yeni.
  const az = new Map(r.seqmentler.map(s => [s.b, s.az]));
  for (const x of RACHEL) assert.equal(az.get(x.b), DUZGUN.get(x.m));
  for (const x of YAXSI) assert.equal(az.get(x.b), x.az);
  assert.equal(r.title, YENI_BASLIQ);
  assert.equal(r.duzelis, 7);
  assert.ok(logs.some(s => s === "tərcümə (birinci yoxlama): [2] «Zoranı xoşlayıb, necə də sərin.» — mənası tam deyil («I like Zohran, he's so cool.»)"), logs.join(" | "));
  assert.ok(logs.some(s => s.startsWith("tərcümə (yenidən): [7] «və ya məktəbəqədər sinifdə ona zəng etməzdin, çünki bu səhvdir.» → «və ya bağçada onu ələ salmazdın")), logs.join(" | "));
  assert.ok(logs.some(s => /^tərcümə \(birinci yoxlama\): başlıq «.*yolverilməz» — feili yoxdur/.test(s)));
  assert.ok(logs.some(s => s === "tərcümə: 7 sətir yenidən tərcümə olundu, ikinci yoxlama keçdi"));
});

test("translation meaning: a line still wrong after the second check gets a third translation with the editor's reason; still wrong → it stays without the dubbing voice (the wrong text never goes out); no answer → later, an incomplete answer → no video", async () => {
  // Sahib, 2026-12-07 (iş 47807311256, @Rainmaker1973): əvvəl bütün video düşürdü; indi üçüncü cəhd, yenə keçməyən sətir diktorsuz.
  let m = model({ ikinciDeSehv: true }), logs = [];
  let r = await VY.tercumeMena(TR, SEGS, { title: BASLIQ, lugat: LUGAT, kod: "en", env: ENV, gemini: m.gemini, log: s => logs.push(s) });
  assert.ok(r.seqmentler, JSON.stringify(r) + " | " + logs.join(" | "));
  assert.ok(logs.some(s => s.startsWith("tərcümə (ikinci yoxlama): ")), logs.join(" | "));
  assert.equal(m.sorgu.length, 5, "redaktor + tərcüməçi + redaktor + tərcüməçi (üçüncü) + redaktor");
  assert.match(m.sorgu[3], /tərcüməçisisən/);
  assert.equal((m.sorgu[3].match(/^\[\d+\] — /gm) || []).length, 1, "üçüncü tərcüməyə yalnız ikinci yoxlamadan keçməyən sətir gedir");
  assert.ok(!r.seqmentler.some(x => /Bəli, əzizim/.test(x.az)), "rədd olunmuş tərcümə getmir");
  assert.equal(r.seqmentler.length, SETIR.length - 1);
  assert.deepEqual(r.diktorsuz.map(x => [x.b, x.s]), [[58.32, 60.72]]);
  assert.ok(r.diktorsuz_pay > 0 && r.ehate >= VY.DIKTORSUZ.ehate && Math.abs(r.ehate + r.diktorsuz_pay - 1) < 0.02, JSON.stringify(r));
  assert.ok(logs.some(s => /sətir üçüncü dəfə də keçmədi — diktorsuz qalır \(orijinal səs\): \[\d+\] 58\.3–60\.7 s/.test(s)), logs.join(" | "));
  assert.deepEqual(VY.diktorsuzEk(r), { diktorsuz: [{ b: 58.32, s: 60.72 }], diktorsuz_pay: r.diktorsuz_pay });
  assert.deepEqual(VY.diktorsuzEk({ seqmentler: [] }), {});
  m = model({ cavabsiz: true });
  assert.match((await VY.tercumeMena(TR, SEGS, { title: BASLIQ, env: ENV, gemini: m.gemini })).gec, /Gemini cavab vermir/);
  m = model({ natamam: true });
  assert.match((await VY.tercumeMena(TR, SEGS, { title: BASLIQ, env: ENV, gemini: m.gemini })).yox, /redaktorun cavabı natamamdır \(2\/9 sətir\) — video getmir/);
  // Açar yoxdursa yoxlanmır — gec (video sonra); TERCUME_MENA=0 — söndürülür.
  assert.match((await VY.tercumeMena(TR, SEGS, { env: {}, gemini: m.gemini })).gec, /GEMINI_API_KEY/);
  assert.deepEqual((await VY.tercumeMena(TR, SEGS, { title: "B", env: { ...ENV, TERCUME_MENA: "0" }, gemini: m.gemini })).seqmentler, TR.seqmentler);
});

test("translation meaning: the name glossary catches «Zoran» for «Zohran» even when the editor misses it; the retranslation must pass the deterministic checks too", async () => {
  assert.deepEqual(VY.adYoxla([{ m: "I like Zohran, he's so cool.", az: "Zoranı xoşlayıb, necə də sərin." }, { m: "I gotta call him Mayor Mamdani.", az: "Sənə mer Məmdani deməliyəm." }], LUGAT),
    [{ i: 0, sebeb: "ad lüğətdəki kimi yazılmayıb: «Zohran» — «Zöhran»" }]);
  // Redaktor hər şeyi «düzgün» desə də lüğət sətri səhvə yazır; yeni tərcümədə rəqəm uydurulubsa deterministik yoxlama saxlayır.
  const segs = [{ b: 0, s: 3, m: "I like Zohran." }, { b: 3, s: 6, m: "He is so cool." }];
  const tr = { seqmentler: [{ b: 0, s: 3, az: "Zoranı xoşlayıram." }, { b: 3, s: 6, az: "O, çox sərindir." }], ehate: 1 };
  const sorgu = [];
  const gemini = async p => { sorgu.push(p); return /redaktorusan/.test(p) ? JSON.stringify({ basliq: { ok: true }, setirler: [{ n: 1, ok: true }, { n: 2, ok: true }] }) : JSON.stringify({ setirler: [{ n: 1, az: "Zöhranı 2 dəfə gördüm." }] }); };
  const r = await VY.tercumeMena(tr, segs, { title: "Başlıq", lugat: LUGAT, env: ENV, gemini });
  assert.match(sorgu[1], /\[1\] — ad lüğətdəki kimi yazılmayıb: «Zohran» — «Zöhran»/);
  assert.match(r.yox, /^yenidən tərcümə: tərcümədə hissənin mənbəsində olmayan rəqəm: 2/);
});

test("translation: a punctuation-only segment («...», 8 s on screen in Rachel #11) is not speech — dropped from the segments, and a «...» translation counts as empty", async () => {
  assert.deepEqual(VY.seqmentler({ hisseler: [{ b: 21.1, s: 29.1, m: "..." }, { b: 29.9, s: 31.5, m: "You don't make fun of anyone's name" }] }), [{ b: 29.9, s: 31.5, m: "You don't make fun of anyone's name" }]);
  const segs = [{ b: 0, s: 8, m: "Something was said here." }, { b: 8, s: 9, m: "Yes." }];
  assert.match((await VY.tercumeYoxla(["...", "Bəli."], segs)).yox, /əhatə edir/);
  assert.match(VY.tercumeQayda({ dil: "en" }), /«\.\.\.» yazma/);
  assert.match(VY.tercumeQayda({ dil: "en" }), /«call someone names» — «ələ salmaq, ləqəb qoymaq»/);
  assert.match(VY.tercumeJson(segs), /"adlar": \[\{"o": "\.\.\.", "az": "\.\.\."\}\]$/);
});

test("title: a sentence longer than 100 characters is never cut (the verb is at the end) — the X text request's short title is used, otherwise no video; the owner's explanation is not replaced", async () => {
  const UZUN = "Məktəbəqədər təhsil müəllimi Reyçel adların ələ salınmasının və islamofobiyanın yolverilməz olduğunu bildirib.";
  assert.equal(VD.xBasliq(UZUN), "Məktəbəqədər təhsil müəllimi Reyçel adların ələ salınmasının və islamofobiyanın yolverilməz…", "köhnə kəsim belə idi (iş 46897832219)");
  assert.equal(VD.xKesilir(UZUN), true);
  assert.equal(VD.xKesilir("Sarıyerdə gəmi fırtınaya düşüb."), false);
  const D = require("../.github/scripts/video-dil.cjs").dil();
  const gem = body => async url => (/models\?pageSize/.test(url) ? { ok: true, json: async () => ({ models: [{ name: "models/gemini-3.5-flash-lite", supportedGenerationMethods: ["generateContent"] }] }) }
    : { ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text: JSON.stringify(body) }] } }] }) });
  const ELAVE = "O, insanların fələstinlilər haqqında az bildiyini və ərəb əleyhinə fikirlərin onu üzdüyünü deyib. Onun sözlərinə görə, uşaqlara öz mədəniyyəti ilə qürur duymağı öyrətmək lazımdır.";
  const c = { id: VD.xId("2127477400355422401"), c: UZUN, x: { id: "2127477400355422401", a: "MsRachel", n: "Ms Rachel" } };
  const opt = (body, sahib = false) => ({ env: { GEMINI_API_KEY: "g", VIDEO_GEMINI_WAIT_MS: "0", TERCUME_MENA: "0" }, fetch: gem(body), policy: () => false, log: () => {}, D, sahib,
    esli: "Ms Rachel says people should not make fun of children's names and talks about Palestinians and Arab culture" });
  const QISA = "Müəllim Reyçel adların ələ salınmasının yolverilməz olduğunu bildirib";
  let m = await VD.xMetn(c, opt({ elave: ELAVE, basliq: "", qisa_basliq: `${QISA}.` }));
  assert.equal(m.title, QISA, JSON.stringify(m));
  m = await VD.xMetn(c, opt({ elave: ELAVE, basliq: "", qisa_basliq: "" }));
  // Əsas cavabda qısa başlıq yoxdur → ayrıca sorğu (VD.xQisaBasliq; 2026-12-03) — saxta Gemini onda da yazmır: video getmir.
  assert.match(m.yox, /^başlıq 109 simvoldur \(ən çox 100\) — kəsilsə yarımçıq qalır; qısa başlıq yazılmayıb; ayrıca sorğu: cavabda qisa_basliq yoxdur$/);
  m = await VD.xMetn(c, opt({ elave: ELAVE, basliq: "", qisa_basliq: "Müəllim Reyçel adların ələ salınmasının və islamofobiyanın yolverilməz olduğunu bildirib, uşaqlara qürur öyrədilsin…" }));
  assert.match(m.yox, /uzunluq|kəsilmiş başlıq/);
  // Sahibin elementi: Gemini-nin «basliq»-ı bizim izahı əvəz etmir.
  const sahibC = { ...c, c: "Məktəbəqədər təhsil müəllimi Rachel insanların ərəb adlarına qarşı irqçi münasibətini tənqid edib" };
  m = await VD.xMetn(sahibC, opt({ elave: ELAVE, basliq: "Uşaq bloqeri Rachel islamlaşmanı dəstəkləyib.", qisa_basliq: "" }, true));
  assert.equal(m.title, "Məktəbəqədər təhsil müəllimi Rachel insanların ərəb adlarına qarşı irqçi münasibətini tənqid edib", JSON.stringify(m));
  assert.equal(m.izah, undefined);
});
