// Sahibin iki şikayəti (2026-12-06): «Mançestr videosunun adı səhvdir. sürətli qatar videosu çox qısadır.»
// 1) Mançester — iş 47632016600, X @premierleague/status/2129497321499185159: paylaşım «The Cunha slip ⚽️ 🔴 @ManUtd», başlıq
//    «Kunya sürüşərək Mançester Yunayted qapısına qol vurub» (mənası tərsinə), altyazıda «Daeş» (Whisper «Dalot»-u «Daesh» eşitdi),
//    «Miro», «Qonsalo Qedeş». Jurnal: birinci məna yoxlaması «Daesh altyazıda əks olunmayıb» dedi → yenidən tərcümə «… Daeş və Kunya
//    mübarizə aparır!» yazdı → ikinci yoxlama onu ASR orijinalı ilə tutuşdurub buraxdı (paylaşımın mətnini görmürdü).
// 2) Qısa qatar — iş 47634037513, @Rainmaker1973: real klip 10,9 s, video 14,3 s.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const VY = require("../.github/scripts/video-yazi.cjs");
const VD = require("../.github/scripts/video-dunya.cjs");
const M = require("../.github/scripts/video-menbe.cjs");
const H = require("../.github/scripts/video-hesab.cjs");

const PAYLASIM = "The Cunha slip ⚽️ 🔴 @ManUtd";
const SEHV = "Kunya sürüşərək Mançester Yunayted qapısına qol vurub";   // iş 47632016600-ün başlığı
const IZAH = "Kunya sürüşərək vurduğu Mançester Yunayted qapısına qol anı";   // X yazıçısının izahı (başlığın mənbəyi)

test("Manchester: the team direction comes only from the post text — «Mançester Yunayted qapısına» is rejected, «… üçün» passes", () => {
  assert.match(VD.istiqametYox(SEHV, PAYLASIM), /komanda istiqaməti paylaşımın mətnində yoxdur: «Mançester Yunayted qapısına»/);
  assert.match(VD.istiqametYox(IZAH, PAYLASIM), /Mançester Yunayted qapısına/, "izah da tutulur");
  for (const b of ["Kunya sürüşərək Mançester Yunayted üçün qol vurub", "Kunya sürüşərək rəqib qapısına qol vurub", "Kunya Mançester Yunayted üçün sürüşərək hesabı açıb"])
    assert.equal(VD.istiqametYox(b, PAYLASIM), "", b);
  // Paylaşımın mətni istiqaməti açıq deyirsə yazıla bilər.
  assert.equal(VD.istiqametYox("Kunya Çelsi qapısına qol vurub", "Cunha scores against Chelsea"), "");
  // Başlıq yoxlaması (Gemini «basliq»-ı və məna yoxlamasının yeni başlığı ondan keçir) paylaşımla.
  const yox = VD.basliqYoxOf({ paylasim: PAYLASIM });
  assert.match(yox(SEHV), /komanda istiqaməti/);
  assert.equal(yox("Kunya sürüşərək Mançester Yunayted üçün qol vurub").includes("komanda istiqaməti"), false);
  // Kodda: izah, Gemini-nin başlığı və məna yoxlamasından sonrakı son başlıq — üçü də yoxlanır; X sorğusunda qayda var.
  const src = fs.readFileSync(path.join(__dirname, "..", ".github", "scripts", "video-dunya.cjs"), "utf8");
  assert.match(src, /const izahIst = istiqametYox\(izah, esli\);/);
  assert.match(src, /paylasim: esli \}\);/);
  assert.match(src, /const sonIst = istiqametYox\(d\.title, esli\);/);
  assert.match(src, /mətndə komanda adı, @hesab və ya\n  emoji varsa qol həmin komandanın xeyrinədir — «X üçün qol vurub» yaz/);
});

test("Manchester: the meaning check sees the post text (direction rule, context-alien name) in both the editor and the translator prompt", () => {
  const cur = [{ b: 0, s: 2, m: "Now with Daesh Kunya!", az: "İndi isə Daeş və Kunya!" }];
  const p = VY.menaPromptOf(cur, SEHV, VY.adLugeti([]), "en", PAYLASIM);
  assert.ok(p.includes(`Paylaşımın mətni (videonun konteksti — mövzu, adlar, komanda): «${PAYLASIM}»`));
  assert.match(p, /«X qapısına» yalnız mətn bunu açıq deyirsə yazıla bilər/);
  assert.match(p, /orijinalda səhv eşidilmiş ad/);
  assert.equal(VY.menaPromptOf(cur, SEHV, VY.adLugeti([]), "en").includes("Paylaşımın mətni"), false, "paylaşımsız yol dəyişmir");
});

const KONTEKST = `${PAYLASIM} ${IZAH}`;
const SEGS = [
  { b: 0, s: 2.4, m: "Cunha on the ball." },
  { b: 2.4, s: 5.1, m: "Could be made to want to catch some Miro, now with Daesh Kunya!" },
  { b: 5.1, s: 7.6, m: "And it's in!" },
];

test("«Daeş»: a terror organisation name in a football clip is a hard rejection of the line — the video does not go", async () => {
  const arr = ["Kunya topla.", "Miroya topu ötürmək istəyir, indi isə Daeş və Kunya mübarizə aparır!", "Və qol!"];
  const r = await VY.tercumeYoxla(arr, SEGS, { kontekst: KONTEKST });
  assert.match(r.yox, /^kontekstə yad ad «Daeş» \(\[2\] «Miroya topu ötürmək istəyir, indi isə Daeş/);
  assert.match(r.yox, /video getmir$/);
  assert.equal(VY.kontekstYad("İŞİD-in hücumu", KONTEKST), "İŞİD-in");
  assert.equal(VY.kontekstYad("Əl-Qaidə", "Cunha goal"), "Əl-Qaidə");
  // Mövzu terror və ya müharibədirsə ad qalır; kontekst verilməyibsə (köhnə yol) yoxlama yoxdur.
  assert.equal(VY.kontekstYad("Daeş yaraqlıları kəndə hücum edib", "ISIS militants attack a village in Syria"), "");
  assert.equal((await VY.tercumeYoxla(arr, SEGS, {})).yox || "", "");
  // Bütün tərcümə yolları kontekst verir: X (paylaşım + izah), hesab, kanal.
  for (const f of ["video-dunya", "video-hesab", "video-kanal"]) {
    const src = fs.readFileSync(path.join(__dirname, "..", ".github", "scripts", `${f}.cjs`), "utf8");
    assert.match(src, /VY\.tercumeYoxla\(arr, sg, \{ qayda: t => tYox\(VS\.dilLatin\(t\)\), \.\.\.o, dovre: t => VS\.dilDovresi\([^\n]*qapi: true \}\), kontekst: `\$\{/, f);
  }
});

test("«Daeş» through tercumeMena: the retranslation that adds «Daeş» (iş 47632016600) is stopped by the second pass — the video does not go", async () => {
  const sorgu = [];
  const gemini = async p => {
    sorgu.push(p);
    if (/tərcümə redaktorusan/.test(p)) {
      const n = [...p.matchAll(/^\[(\d+)\] orijinal:/gm)].map(([, n]) => Number(n));
      return JSON.stringify({ basliq: { ok: true }, setirler: n.map(n => ({ n, ok: n !== 2, sebeb: n === 2 ? "Daeş adı altyazıda əks olunmayıb" : "" })) });
    }
    if (/tərcüməçisisən/.test(p)) return JSON.stringify({ setirler: [{ n: 2, az: "Miroya topu ötürmək istəyir, indi isə Daeş və Kunya mübarizə aparır!" }] });
    return null;
  };
  const tr = { seqmentler: [{ b: 0, s: 2.4, az: "Kunya topla." }, { b: 2.4, s: 5.1, az: "Miroya ötürmək istəyir, indi Kunya!" }, { b: 5.1, s: 7.6, az: "Və qol!" }], ehate: 1 };
  const logs = [];
  const r = await VY.tercumeMena(tr, SEGS, { title: "Kunya sürüşərək Mançester Yunayted üçün qol vurub", lugat: VY.adLugeti([]), kod: "en", env: { GEMINI_API_KEY: "g" }, gemini,
    log: s => logs.push(s), paylasim: PAYLASIM, yoxla: (a, s, o) => VY.tercumeYoxla(a, s, { ...o, kontekst: KONTEKST }) });
  assert.match(r.yox || "", /^yenidən tərcümə: kontekstə yad ad «Daeş»/, JSON.stringify(r) + " | " + logs.join(" | "));
  assert.ok(sorgu[0].includes(`«${PAYLASIM}»`) && sorgu[1].includes(`«${PAYLASIM}»`), "redaktor və tərcüməçi paylaşımın mətnini görür");
  assert.ok(logs.some(s => s.startsWith("tərcümə (ikinci keçid): düşdü — kontekstə yad ad «Daeş»")), logs.join(" | "));
});

test("sport clip with more than 2 unknown names: the lines are marked for re-listening in the first check only (elavePis), then the second check decides", async () => {
  assert.equal(VD.ADLAR_MAX, 2);
  const cur = [
    { b: 0, s: 2, m: "a", az: "Topu Miroya ötürür." },
    { b: 2, s: 4, m: "b", az: "Daeş və Kunya mübarizə aparır." },
    { b: 4, s: 6, m: "c", az: "Qonsalo Qedeş vurur." },
  ];
  const red = VD.adSayRedd(cur, PAYLASIM, {});
  assert.ok(red.size >= 2, [...red].join(" | "));
  for (const s of red.values()) assert.match(s, /^lüğətdə və mənbədə olmayan ad: .* — yenidən dinlənir$/);
  // Mənbədə olan adlar sayılmır; 2 ad və az — qayda düşmür.
  assert.equal(VD.adSayRedd([{ b: 0, s: 2, m: "a", az: "Kunya topla." }], PAYLASIM, {}).size, 0);
  // tercumeMena: elavePis yalnız birinci yoxlamada; redaktor hamısını «ok» desə də həmin sətirlər yenidən dinlənir və tərcümə olunur.
  const sorgu = [], dinlenen = [];
  const gemini = async p => {
    sorgu.push(p);
    if (/tərcümə redaktorusan/.test(p)) return JSON.stringify({ basliq: { ok: true }, setirler: [...p.matchAll(/^\[(\d+)\] orijinal:/gm)].map(([, n]) => ({ n: Number(n), ok: true })) });
    if (/tərcüməçisisən/.test(p)) return JSON.stringify({ setirler: [...p.matchAll(/^\[(\d+)\] — /gm)].map(([, n]) => ({ n: Number(n), az: "Və qol!" })) });
    return null;
  };
  const segs = [{ b: 0, s: 2, m: "To Miro." }, { b: 2, s: 4, m: "Daesh and Cunha." }];
  const tr = { seqmentler: [{ b: 0, s: 2, az: "Miroya." }, { b: 2, s: 4, az: "Daeş və Kunya." }], ehate: 1 };
  let cagiris = 0;
  const r = await VY.tercumeMena(tr, segs, { title: "Kunya Mançester Yunayted üçün qol vurub", kod: "en", env: { GEMINI_API_KEY: "g" }, gemini, log: () => {},
    yoxla: (a, s, o) => VY.tercumeYoxla(a, s, o), dinle: async hs => { dinlenen.push(...hs.map(h => h.b)); return hs.map(() => null); },
    elavePis: c => { cagiris++; return new Map(c.map((_, i) => [i, "lüğətdə və mənbədə olmayan ad: «X» — yenidən dinlənir"])); } });
  assert.ok(r.seqmentler, JSON.stringify(r));
  assert.equal(cagiris, 1, "yalnız birinci yoxlamada");
  assert.deepEqual(dinlenen, [0, 2], "sətirlər yenidən dinlənir");
  assert.equal(sorgu.filter(p => /tərcümə redaktorusan/.test(p)).length, 2, "ikinci məna yoxlaması son sözü deyir");
  // video-dunya: idman klipində (mövzu idman və ya futbol istiqaməti) adSayRedd qoşulur.
  const src = fs.readFileSync(path.join(__dirname, "..", ".github", "scripts", "video-dunya.cjs"), "utf8");
  assert.match(src, /const idman = c\.x\?\.m === "idman" \|\| \["xarici_futbol", "yerli_idman"\]\.includes\(c\.ist\);/);
  assert.match(src, /paylasim: esli, \.\.\.\(idman \? \{ elavePis: cur => adSayRedd\(cur, dilMenbe, env\) \} : \{\}\)/);
});

test("short clip: X, dünya and hesab need at least 20 s of real clip — Rainmaker 10.9 s is skipped, 25 s goes, a 12 s qaynar clip goes", () => {
  assert.equal(M.REAL_MIN_S, 20);
  const er = (dur, minReal) => M.erkenRedd("x.mp4", { env: {}, deps: { izTap: () => null, muddet: () => String(dur) }, minReal });
  // Rainmaker (iş 47634037513): klip 10,9 s — mətn yazılmadan ötürülür.
  assert.match(er(10.9, M.realMinS({ kind: "x" })), /^klip 10\.9 s — X, dünya və hesab videosunun real klipi ən az 20 s olmalıdır .*\(mətn yazılmadı\)$/);
  assert.equal(er(25, M.realMinS({ kind: "x" })), "");
  assert.equal(er(19.9, M.realMinS({ kind: "dunya" })).startsWith("klip 19.9 s"), true);
  // Azad: qaynar, Azərbaycan hadisəsi (xəbər yolu, istiqamət yerli_*), sahibin növbəsi, əl ilə seçim. Hesab növündə «sahib» azad etmir.
  assert.equal(er(12, M.realMinS({ kind: "x", qaynar: 1 })), "");
  for (const a of [{ kind: "xeber" }, { kind: "kanal" }, { kind: "x", istiqamet: "yerli_idman" }, { kind: "x", sahib: "2129" }, { kind: "x", elIle: true }, { kind: "x", qol: "orijinal" }])
    assert.equal(M.realMinS(a), 0, JSON.stringify(a));
  assert.equal(M.realMinS({ kind: "hesab", sahib: true }), 20);
  // 8 s-lik köhnə hədd qalır (azad növlər üçün).
  assert.match(er(7.9, 0), /^klip 7\.9 s — videonun ən azı 8 s-i olmalıdır/);
  // Hesab: siyahıda 10,9 s — bir də yoxlanmır; 25 s keçir.
  const c = dur => ({ id: "h1", video: true, dur, at: Date.now(), metn: "Sürətli qatar tuneldən keçir", esli: "Fast train", m: { hesab: "rainmaker" }, link: "https://t.me/x/1" });
  const o = { now: Date.now(), o: { maxAgeH: 0 }, state: {}, policy: () => "" };
  assert.match(H.suz(c(10.9), o).yox || "", /^klip 10\.9 s — X, dünya və hesab videosunun real klipi ən az 20 s/);
  assert.equal(/real klipi/.test(H.suz(c(25), o).yox || ""), false);
  // Klip uzadılmır, birləşdirilmir: montajın son qapısı (video-xeber.cjs) da qısa real klipi rədd edir; X və dünya yolu erkən ötürür.
  const xs = fs.readFileSync(path.join(__dirname, "..", ".github", "scripts", "video-xeber.cjs"), "utf8");
  assert.match(xs, /if \(mv && mv\.dur > 0 && realMin && mv\.dur < realMin\) throw qapiXeta\(/);
  const ds = fs.readFileSync(path.join(__dirname, "..", ".github", "scripts", "video-dunya.cjs"), "utf8");
  assert.match(ds, /minReal: sahib \|\| yid \|\| \/\^yerli\/\.test\(c\.ist \|\| ""\) \? 0 : M\.REAL_MIN_S/);
  assert.match(ds, /const qisa = \(deps\.erkenRedd \|\| M\.erkenRedd\)\(path\.join\(dir, M\.FAYL\), \{ env, deps, minReal: M\.REAL_MIN_S \}\);/);
});
