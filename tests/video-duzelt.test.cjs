// Örtmək və ya kəsmək (koordinator, 2026-12-01; sahibin qaydası: yad loqo və yazı «ört və ya sil», rədd yalnız mümkün olmayanda).
// TMZ (iş 46712808036): sağ yuxarıdakı «MrBeast's "Drive Around Earth in Lamborghini, Keep It"» klip boyu — örtülür.
// Ms. Rachel (iş 46711079206): 28,5–30,5 s-də videoya qoyulmuş «WE NEED TO TALK ABOUT ZOHRAN» kartı («HMDK») — kəsilib çıxarılır,
// kəsim səs fasiləsindədir, söz vaxtları sürüşür. video-ortuk.cjs duzelt, yaziAraligi, kesSerhed, kesFayl; sosial-video.cjs ortukluSec.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs"), os = require("os"), path = require("path");
const VO = require("../.github/scripts/video-ortuk.cjs");
const SV = require("../.github/scripts/sosial-video.cjs");
test("eyni saniyələr iki dəfə kəsilmir və səs keçidləri kənarlarda qalır",()=>{
  const q=[{bas:8,son:15,sonme:1,giris:2},{bas:5,son:10,sonme:3,giris:4},{bas:6,son:7},{bas:20,son:21}];
  assert.deepEqual(VO.kesBirlesdir(q),[{bas:5,son:15,sonme:3,giris:2},{bas:20,son:21}]);
  assert.equal(VO.vaxtXeritesi(q)(25),14);
  assert.equal(VO.vaxtXeritesi(q)(12),null);
  const b={x0:.1,x1:.3,y0:.1,y1:.17,tip:"yazi"}, m={sx:1080,sy:1920,ox:0,oy:0};
  assert.equal(VO.yamaqlar([b,b,b],m,1080,1920,1500).length,1);
  assert.equal(VO.filtr([b,b],m,1080,1920,1500,"000000"),VO.filtr([b],m,1080,1920,1500,"000000"));
});

const TMZ = "MrBeast's \"Drive Around Earth in Lamborghini, Keep It\"";
// 640×360 klip, montajın kəsimi sağda (cx 0,8): çıxış kadrının sağ yuxarısı mənbənin sağ yuxarısıdır.
const plan = cx => ({ file: "k.mp4", w: 640, h: 360, cx, d: 1 });

test("duzelt: OCR box on the output frame maps back to the source frame through the montage crop", () => {
  const q = VO.menbeQutu([60, 700, 160, 980], plan(0.8));
  // 640×360 → hündürlüyə görə 3413×1920 (sx), pəncərə 1080 px, cx 0,8 → ox ≈ 2190: x ≈ (756 + 2190) / 3413 ≈ 0,86 … (1058 + 2190) / 3413 ≈ 0,95.
  assert.ok(q.x0 > 0.83 && q.x0 < 0.88 && q.x1 > 0.93 && q.x1 <= 0.97, JSON.stringify(q));
  assert.ok(q.y0 > 0.04 && q.y0 < 0.06 && q.y1 > 0.16 && q.y1 < 0.18, JSON.stringify(q));
  assert.equal(VO.menbeQutu([1, 2], plan(0.5)), null);
});

test("duzelt: a text on 2+ frames at the same place is static — it is added to the boxes to clean; on a face or huge — refused", async () => {
  const yad = [{ metn: TMZ, t: 0.3, box: [60, 700, 160, 980] }, { metn: "MrBeast's \"Drive Around Lamborghini,", t: 20.1, box: [62, 698, 158, 978] }];
  const d = await VO.duzelt({ file: "k.mp4", dur: 25.1, yad, sil: [{ x0: 0.91, y0: 0.07, x1: 0.96, y1: 0.17, tip: "statik" }], planAt: () => plan(0.8),
    deps: { qutuItir: () => 0, kadrSor: async () => { throw new Error("statikdə əlavə sorğu yoxdur"); } } });
  assert.equal(d.redd, undefined, d.redd);
  assert.equal(d.kes.length, 0);
  assert.equal(d.sil.length, 2);
  assert.ok(d.sil.some(b => b.tip === "yazi" && b.yazi.startsWith("MrBeast") && b.x0 < 0.88));
  assert.match(d.izah, /statik \(0\.3, 20\.1 s\) — örtülür/);
  // Üzün üstündədir — örtmək üzü korlayar: rədd.
  const u = await VO.duzelt({ file: "k.mp4", dur: 25.1, yad, uzler: [{ x0: 0.8, y0: 0.0, x1: 1, y1: 0.3 }], planAt: () => plan(0.8), deps: { qutuItir: () => 0 } });
  // Yalnız bəzi planlarda görünən «statik» yazı (studiyanın ekranı) — səhnədir, örtülmür.
  const s2 = await VO.duzelt({ file: "k.mp4", dur: 25.1, yad, planAt: () => plan(0.8), deps: { qutuItir: () => 3 } });
  assert.equal(s2.sil.length, 0);
  assert.match(s2.izah, /plan dəyişəndə yerində olmur \(3 kadrda yox\) — səhnə yazısıdır, örtülmür/);
  assert.match(u.redd, /örtülə bilmir: .*üzün üstündədir/);
});

test("duzelt: a text on one frame is looked up on the frames around it; the card's span is cut out (Ms. Rachel)", async () => {
  const sor = [];
  // Kart 28,5–30,5 s-də görünür.
  const kadrSor = async (prompt, jpg) => {
    const vaxt = jpg.map(b => Number(String(b)));
    sor.push(vaxt);
    return { j: { kadrlar: vaxt.map((t, i) => ({ kadr: i + 1, yazilar: t >= 28.5 && t <= 30.5 ? [{ metn: "WE NEED TO TALK ABOUT ZOHRAN", sehne: false }, { metn: "HMDK", sehne: false }] : [{ metn: "HASAN MINHAJ DOESN'T KNOW", sehne: true }] })) } };
  };
  const deps = { cek: t => Buffer.from(String(t)), kadrSor };
  const yad = [{ metn: "HMDK", t: 29.5, box: [400, 650, 430, 720] }, { metn: "WE NEED TO TALK ABOUT ZOHRAN", t: 29.5, box: [560, 250, 640, 700] }];
  const d = await VO.duzelt({ file: "k.mp4", dur: 74.3, yad, planAt: () => plan(0.5), deps });
  assert.equal(d.redd, undefined, d.redd);
  assert.deepEqual(d.kes.map(k => [k.bas, k.son]), [[28, 31]], "eyni kartda iki yazı üçün 28–31 aralığı bir dəfə çıxır");
  assert.equal(sor.length, 2, "hər yazı üçün bir sorğu (13 kadr)");
  assert.equal(sor[0].length, 13);
  // Klip boyu görünən yazı (pəncərənin hər iki kənarında) — statik sayılır, örtülür.
  const hep = await VO.yaziAraligi("k.mp4", "HMDK", 10, 74.3, { planAt: () => plan(0.5), deps: { cek: t => Buffer.from(String(t)),
    kadrSor: async (p, jpg) => ({ j: { kadrlar: jpg.map((_, i) => ({ kadr: i + 1, yazilar: [{ metn: "HMDK", sehne: false }] })) } }) } });
  assert.equal(hep.statik, true);
});

test("duzelt: the cut ends are pulled to audio pauses (no word cut in half); times after the cut shift back", () => {
  // Səs hər yerdə var, 27,0–27,5 və 31,5–32,0 s-də fasilə (sakit an); 27,1 s-də cümlə bitir.
  const enerjiFn = (a, b) => {
    const step = 0.02, db = [];
    for (let t = a; t < b; t += step) db.push((t > 27.0 && t < 27.5) || (t > 31.5 && t < 32.0) ? -60 : -20);
    return { t0: a, step, db };
  };
  const sozler = [[26.5, 26.8], [26.8, 27.1, 1], [27.5, 30.9], [32.0, 32.3]];
  const ks = VO.kesSerhed("k.mp4", 74.3, [{ bas: 28, son: 31 }], sozler, { enerjiFn });
  assert.equal(ks.redd, undefined, ks.redd);
  const [k] = ks.araliq;
  assert.ok(k.bas >= 27.1 && k.bas <= 27.5, JSON.stringify(k));
  assert.ok(k.son >= 31.5 && k.son <= 32.0, JSON.stringify(k));
  const xt = VO.vaxtXeritesi(ks.araliq);
  assert.equal(xt(10), 10);
  assert.equal(xt(29), null, "kəsilən hissə");
  assert.equal(xt(40), Math.round((40 - (k.son - k.bas)) * 100) / 100);
  // Fasilə yoxdur və söz sərhəddən keçir — kəsilmir (rədd).
  const daim = (a, b) => ({ t0: a, step: 0.02, db: Array.from({ length: Math.round((b - a) / 0.02) }, () => -20) });
  assert.ok(VO.kesSerhed("k.mp4", 74.3, [{ bas: 28, son: 31 }], [[20, 28.5], [28.5, 40]], { enerjiFn: daim }).redd);
});

test("duzelt: the cut file joins the parts with a short audio fade at the joins", () => {
  let args = null;
  const r = VO.kesFayl("in.mp4", "out.mp4", [{ bas: 27.6, son: 31.8, sonme: 0.5, giris: 0.3 }], 74.3, { run: (c, a) => { args = a; return { status: 0 }; } });
  assert.ok(r.ok);
  assert.deepEqual(r.hisse.map(h => [h.a, h.b]), [[0, 27.6], [31.8, 74.3]]);
  const fc = args[args.indexOf("-filter_complex") + 1];
  assert.match(fc, /\[0:v\]trim=start=0\.000:end=27\.600,setpts=PTS-STARTPTS\[v0\]/);
  assert.match(fc, /atrim=start=0\.000:end=27\.600,asetpts=PTS-STARTPTS,afade=t=out:st=27\.100:d=0\.5\[a0\]/);
  assert.match(fc, /atrim=start=31\.800:end=74\.300,asetpts=PTS-STARTPTS,afade=t=in:st=0:d=0\.3\[a1\]/);
  assert.match(fc, /\[v0\]\[a0\]\[v1\]\[a1\]concat=n=2:v=1:a=1\[v\]\[a\]/);
});

test("duzelt: in the pick a failed pre-montage check is fixed (cover or cut) and checked once more; the clip goes ahead with shifted times", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "duzelt-")), now = Date.parse("2026-12-01T12:00:00Z");
  const x = { id: "rachel".padEnd(16, "0"), tur: "hesab", kind: "hesab", title: "Ms. Rachel", text: "Mətn.", menbeVideo: { file: "klip-menbe.mp4", kredit: "@a (X)" },
    ses_qrup: { grup: 3, qol: "orijinal", dur: 74.3, sozler: [[10, 10.4], [40, 40.5]] },
    tercume: { dil: "en", ehate: 0.95, seqmentler: [{ b: 9, s: 12, az: "Birinci." }, { b: 28.5, s: 30, az: "Kartın içi." }, { b: 40, s: 43, az: "Sonra." }] } };
  let verildi = false;
  const hesab = async ({ dir: d }) => { if (verildi) return null; verildi = true; fs.writeFileSync(path.join(d, "klip-menbe.mp4"), "köhnə"); return x; };
  const logs = [], onCalls = [];
  const args = { articles: [], env: { VIDEO_ACAR: "1", VIDEO_TUR: "hesab", GEMINI_API_KEY: "g" }, now, state: SV.readState("/yoxdur", now), dir, log: s => logs.push(s), hesab, dunya: async () => null, maraqli: async () => null };
  const got = await SV.ortukluSec(args, { log: s => logs.push(s), olcuFn: () => ({ w: 640, h: 360, dur: 74.3 }),
    tapFn: async () => ({ sil: [], qutular: [], uzler: [], yol: "gemini+statik", ms: 900 }),
    onFn: async (f, p, dur) => { onCalls.push([path.basename(f), dur]); return onCalls.length === 1 ? { gecmir: "yad örtük qalıb: bizim olmayan yazı «HMDK»; kadr 2 29.5 s", yad: [{ metn: "HMDK", t: 29.5, box: [400, 650, 430, 720] }] } : { ok: true }; },
    duzeltFn: async () => ({ sil: [], kes: [{ bas: 28, son: 31, metn: "HMDK" }], izah: "«HMDK» 28.5–30.5 s-də — kəsilir" }),
    kesSerhedFn: () => ({ araliq: [{ bas: 28, son: 31, sonme: 0.5, giris: 0.3 }] }),
    kesFn: (f, out) => { fs.writeFileSync(out, "yeni"); return { ok: true }; } });
  assert.equal(got?.id, x.id, logs.join("\n"));
  assert.deepEqual(onCalls[1], ["klip-menbe.mp4.kesik.mp4", 71.3]);
  assert.equal(fs.readFileSync(path.join(dir, "klip-menbe.mp4"), "utf8"), "yeni", "kəsilmiş fayl köhnənin yerinə");
  const j = JSON.parse(fs.readFileSync(path.join(dir, "xeber.json"), "utf8"));
  assert.deepEqual(j.kesilen, [{ bas: 28, son: 31 }]);
  assert.deepEqual(j.ses_qrup.sozler, [[10, 10.4], [37, 37.5]]);
  // Tərcümə seqmentləri də sürüşür (kəsilən hissənin içindəki düşür) — altyazılar danışığın anında qalır.
  assert.deepEqual(j.tercume.seqmentler.map(x => [x.b, x.s, x.az]), [[9, 12, "Birinci."], [37, 40, "Sonra."]]);
  assert.ok(logs.some(s => /klipdən kəsildi: 28\.0–31\.0 s \(səs fasiləsində\); təkrar yoxlama keçdi/.test(s)), logs.join("\n"));
});

// Ms. Rachel, 12 kadrlıq tapma (bütöv klip): Gemini kartı bir kadrda gördü, adını səhv yazdı («HASAN MINHAJ DOESN'T KNOW» — studiya ekranı)
// və «altyazı» qutusu verdi; əvvəl bu qutu klip boyu təmizlənirdi, kadr böyüdü, danışan kadrdan çıxdı (son qapı: donmuş 44%).
test("duzelt: a tapma box seen on 1–2 of the frames is transient — not cleaned for the whole clip, found by its place and cut", async () => {
  const kart = { tip: "altyazi", x0: 0.36, y0: 0.78, x1: 0.61, y1: 0.87, yazi: "HASAN MINHAJ DOESN'T KNOW" };
  assert.deepEqual(VO.qutularOf({ ortukler: [{ ...kart, kadrlar: [5, "5", 0, 99] }] })[0].kadrlar, [5], "nömrələr təmizlənir");
  const N = [0.3, 7, 13.7, 20.4, 27.1, 33.8, 40.5, 47.2, 53.9, 60.6, 67.3, 74];
  const r = await VO.tap("k.mp4", { env: {}, deps: { kadrSay: () => N, statik: () => ({ qutular: [] }),
    gemini: async () => ({ qutular: [{ ...kart, kadrlar: [5] }, { tip: "loqo", x0: 0.02, y0: 0.02, x1: 0.1, y1: 0.08, kadrlar: N.map((_, i) => i + 1) }], uzler: [] }) } });
  assert.equal(r.kecici.length, 1);
  assert.equal(r.kecici[0].t, 27.1);
  assert.deepEqual(r.sil.map(b => b.tip), ["loqo"], "klip boyu yalnız daimi loqo təmizlənir");
  // kadrlar yoxdursa (köhnə cavab) — əvvəlki kimi daimi.
  const k = await VO.tap("k.mp4", { env: {}, deps: { kadrSay: () => N, statik: () => ({ qutular: [] }), gemini: async () => ({ qutular: [kart], uzler: [] }) } });
  assert.equal(k.kecici, undefined);
  // Yer üzrə tapılır: OCR kartın yazısını başqa oxuyur, amma qutusu eyni yerdədir.
  const plan = { file: "k.mp4", w: 640, h: 360, cx: 0.5, d: 1 };
  const out = VO.menbeQutu([700, 0, 900, 1000], plan);   // çıxış kadrının aşağısı
  const a = await VO.yaziAraligi("k.mp4", "HASAN MINHAJ DOESN'T KNOW", 27.1, 74.3, { planAt: () => plan, qutu: { x0: out.x0, y0: 0.78, x1: out.x1, y1: 0.87 },
    deps: { cek: t => Buffer.from(String(t)), kadrSor: async (p, jpg) => ({ j: { kadrlar: jpg.map((b, i) => { const t = Number(String(b)); return { kadr: i + 1, yazilar: t >= 28.5 && t <= 30.5 ? [{ metn: "WE NEED TO TALK ABOUT ZOHRAN", box: [700, 100, 900, 900], sehne: false }] : [] }; }) } }) } });
  assert.deepEqual([a.bas, a.son], [28.1, 30.6], "kartın görünmədiyi ən yaxın kadrlar (24,1 + 0,5·n)");
});

test("duzelt: if the transient box cannot be cut, the old rule stays — it is cleaned for the whole clip and checked again (the card never slips through)", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "duzelt2-")), now = Date.parse("2026-12-01T12:00:00Z");
  const x = { id: "kart".padEnd(16, "0"), tur: "hesab", kind: "hesab", title: "Kart", text: "Mətn.", menbeVideo: { file: "klip-menbe.mp4", kredit: "@a (X)" } };
  let verildi = false;
  const hesab = async ({ dir: d }) => { if (verildi) return null; verildi = true; fs.writeFileSync(path.join(d, "klip-menbe.mp4"), "x"); return x; };
  const kart = { tip: "altyazi", x0: 0.36, y0: 0.78, x1: 0.61, y1: 0.87, yazi: "KART", kadrlar: [5], t: 27.1 };
  const logs = [], onCalls = [];
  const args = { articles: [], env: { VIDEO_ACAR: "1", VIDEO_TUR: "hesab", GEMINI_API_KEY: "g" }, now, state: SV.readState("/yoxdur", now), dir, log: s => logs.push(s), hesab, dunya: async () => null, maraqli: async () => null };
  const got = await SV.ortukluSec(args, { log: s => logs.push(s), olcuFn: () => ({ w: 640, h: 360, dur: 74.3 }),
    tapFn: async () => ({ sil: [], qutular: [], kecici: [kart], uzler: [], yol: "gemini+statik", ms: 900 }),
    onFn: async (f, p) => { onCalls.push(p.ortuk); return { ok: true }; },
    duzeltFn: async () => ({ redd: "kəsimin başı: söz ortasında" }) });
  assert.equal(got?.id, x.id, logs.join("\n"));
  assert.equal(onCalls.length, 2, "yoxlama bir də — kart təmizlənmiş planla");
  assert.ok(logs.some(s => /örtmək\/kəsmək alınmadı: kəsimin başı/.test(s)) && logs.some(s => /keçici örtük \(«KART» 27\.1 s\) kəsilmədi: klip boyu təmizlənir/.test(s)), logs.join("\n"));
  const j = JSON.parse(fs.readFileSync(path.join(dir, "xeber.json"), "utf8"));
  assert.equal(j.ortuk.sil.length, 1);
});

test("duzelt: in the dense check a card seen on two close frames (28.3 and 30.3 s) is transient — its span is looked up and cut, not covered for the whole clip", async () => {
  const deps = { cek: t => Buffer.from(String(t)), kadrSor: async (p, jpg) => ({ j: { kadrlar: jpg.map((b, i) => { const t = Number(String(b)); return { kadr: i + 1, yazilar: t >= 28.3 && t <= 30.3 ? [{ metn: "HMDK", sehne: false }] : [] }; }) } }) };
  const d = await VO.duzelt({ file: "k.mp4", dur: 74.3, yad: [{ metn: "HMDK", t: 28.3, box: [400, 650, 430, 720] }, { metn: "HMDK", t: 30.3, box: [400, 650, 430, 720] }], planAt: () => plan(0.5), deps });
  assert.equal(d.redd, undefined, d.redd);
  assert.equal(d.kes.length, 1);
  assert.ok(d.kes[0].bas < 28.3 && d.kes[0].son > 30.3, JSON.stringify(d.kes));
});

test("duzelt: a transient tapma box that the dense OCR reads only as scene text (the studio screen) is not an overlay — skipped, the card is still cut", async () => {
  const deps = { cek: t => Buffer.from(String(t)), kadrSor: async (p, jpg) => ({ j: { kadrlar: jpg.map((b, i) => { const t = Number(String(b)); return { kadr: i + 1,
    yazilar: [{ metn: "HASAN MINHAJ DOESN'T KNOW", box: [100, 300, 200, 700], sehne: true }, ...(t >= 28.3 && t <= 30.3 ? [{ metn: "HMDK", sehne: false }] : [])] }; }) } }) };
  const d = await VO.duzelt({ file: "k.mp4", dur: 74.3, planAt: () => plan(0.5), deps,
    yad: [{ metn: "HASAN MINHAJ DOESN'T KNOW", t: 18.5, qutu: { x0: 0.36, y0: 0.08, x1: 0.64, y1: 0.36 } }, { metn: "HMDK", t: 28.3, box: [400, 650, 430, 720] }] });
  assert.equal(d.redd, undefined, d.redd);
  assert.match(d.izah, /HASAN MINHAJ.*örtük sayılmadı/);
  assert.equal(d.kes.length, 1);
  assert.equal(d.sil.length, 0);
});

// Canlı yol (iş 46733544924, Ms. Rachel, paylaşmadan): statik tapmanın səhnə qutusu (mikrofon) üzə düşdü, klip atıldı.
test("duzelt: a static-only box (Gemini did not see it) on a face is not cleaned and does not refuse the clip; a Gemini overlay on a face still refuses", () => {
  const uz = [{ x0: 0.45, y0: 0.1, x1: 0.7, y1: 0.75 }];
  const d = VO.qerar([{ x0: 0.575, y0: 0.68, x1: 0.63, y1: 0.79, tip: "statik" }, { x0: 0.02, y0: 0.02, x1: 0.1, y1: 0.08, tip: "loqo" }], uz);
  assert.equal(d.redd, undefined);
  assert.deepEqual(d.sil.map(b => b.tip), ["loqo"]);
  assert.equal(d.atilan.length, 1);
  assert.match(VO.qerar([{ x0: 0.5, y0: 0.2, x1: 0.65, y1: 0.3, tip: "loqo", yazi: "BEANYMAN" }], uz).redd, /üzün üstündədir/);
});
