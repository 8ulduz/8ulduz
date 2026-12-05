// Studiyanın ekranı (koordinator, 2026-12-02; Ms. Rachel, iş 46867513732): tam en kadrında 14-cü saniyədə «HASAN MINHAJ DOESN'T KNOW» —
// şou qrafikasıdır, mühit deyil: örtülür (yalnız göründüyü anlarda — geniş planlar). Təkrar yoxlama yeni yad yazı tapsa duzelt bir dəfə də
// işləyir (B); ondan sonra yoxlama sərtdir. Fixture: tests/fixtures/rachel-ekran (real klipin boz kadrları və 14 s kadrı). Yumşaldılmır.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs"), os = require("os"), path = require("path"), zlib = require("zlib");
const VO = require("../.github/scripts/video-ortuk.cjs");
const VX = require("../.github/scripts/video-xeber.cjs");
const SV = require("../.github/scripts/sosial-video.cjs");

const DIR = path.join(__dirname, "fixtures", "rachel-ekran"), N = require("./fixtures/rachel-ekran/numune.json");
const xam = zlib.gunzipSync(fs.readFileSync(path.join(DIR, "rachel-boz.bin.gz"))), olcu = N.fw * N.fh;
const BOZ = { frames: Array.from({ length: xam.length / olcu }, (_, i) => xam.subarray(i * olcu, (i + 1) * olcu)), fw: N.fw, fh: N.fh, fps: N.fps };
const boz = () => BOZ;
const RACHEL = { file: "k.mp4", w: 640, h: 360 };
const P = VX.prepare(require("./fixtures/video-xeber.json"), { footage: true });
// Montajın tam en planı (üz bilinmir) və OCR-un çıxış kadrındakı qutusu (0–1000) — mənbənin qutusundan.
const plan = VX.ortukKlip({ ...VX.cerceve({ ...RACHEL, cx: 0.5, d: 1 }, null) }, { sil: [] }, P);
const m = VX.tamEnXerite(plan), q = N.qutu;
const box = [(q.y0 * m.sy - m.oy) / 1920 * 1000, (q.x0 * m.sx - m.ox) / 1080 * 1000, (q.y1 * m.sy - m.oy) / 1920 * 1000, (q.x1 * m.sx - m.ox) / 1080 * 1000].map(Math.round);

test("ekran: the fixture is the real clip (14 s wide shot, the screen title is there)", () => {
  assert.equal(BOZ.frames.length, 80, "40 s × 2 kadr/s");
  assert.ok(fs.statSync(path.join(DIR, "rachel-14s.jpg")).size > 10000);
  assert.equal(N.gozle, "ortulur");
});

test("ekran: the screen title is found only where it is on screen — the wide shots 14–20 s and 27–29 s (pixels, no Gemini)", () => {
  const vx = VO.qutuVaxtlari("k.mp4", q, 14, { dur: 74.3, deps: { boz } });
  assert.equal(vx.length, 2, JSON.stringify(vx));
  const icinde = t => vx.some(([a, e]) => t >= a && t <= e);
  for (const t of [14, 16, 18, 19.5, 27, 28, 29]) assert.ok(icinde(t), `${t} s örtülməlidir — ${JSON.stringify(vx)}`);
  for (const t of [0, 5, 10, 12.5, 21.5, 23, 24.5, 31, 35, 39]) assert.ok(!icinde(t), `${t} s-də (yaxın plan) örtük olmamalıdır — ${JSON.stringify(vx)}`);
});

test("ekran: duzelt covers the studio screen in its moments (not cut, not passed); the face rule does not refuse a timed cover", async () => {
  const yad = [{ metn: N.yazi, t: 14, kadr: 8, box }];
  const d = await VO.duzelt({ file: "k.mp4", dur: 74.3, yad, sil: [], uzler: [{ x0: 0.42, y0: 0.12, x1: 0.62, y1: 0.45 }], planAt: () => plan,
    deps: { boz, qutuItir: () => { throw new Error("çağırılmamalıdır"); }, kadrSor: async () => { throw new Error("Gemini çağırılmamalıdır"); } } });
  assert.equal(d.redd, undefined, d.redd);
  assert.deepEqual(d.kes, [], "kəsilmir");
  const b = d.sil.find(x => Array.isArray(x.vaxt));
  assert.ok(b, `örtülür — ${JSON.stringify(d)}`);
  assert.equal(b.vaxt.length, 2);
  assert.ok(b.x0 <= q.x0 && b.x1 >= q.x1 && b.y0 <= q.y0 && b.y1 >= q.y1, JSON.stringify(b));
  assert.match(d.izah, /HASAN MINHAJ DOESN'T KNOW» plan dəyişəndən sonra yenə görünür \(ekran, şou qrafikası\) — göründüyü anlarda örtülür/);
});

test("ekran: the montage blurs the box only inside its moments (ffmpeg enable), shot-local time; a shot without it has no cover", () => {
  const sil = [{ ...q, tip: "yazi", yazi: N.yazi, vaxt: [[13.4, 20.1], [25.9, 30.1]] }];
  const k = VX.ortukKlip({ ...VX.cerceve({ ...RACHEL, cx: 0.5 }, null), ss: 10, d: 8 }, { sil }, P);
  assert.match(k.ortuk, /delogo=x=\d+:y=\d+:w=\d+:h=\d+:enable='between\(t\\,3\.40\\,10\.10\)'/);
  assert.equal(k.yamaq?.length, 1);
  assert.deepEqual(k.yamaq[0].en, [[3.4, 10.1]]);
  assert.match(VX.clipFilter({ ...k, d: 8 }, 0), /overlay=\d+:\d+:enable='between\(t\\,3\.40\\,10\.10\)'/);
  const yox = VX.ortukKlip({ ...VX.cerceve({ ...RACHEL, cx: 0.5 }, null), ss: 0, d: 5 }, { sil }, P);
  assert.equal(yox.ortuk, "", "0–5 s kadrında örtük yoxdur");
  // Montajdan əvvəlki yoxlama: t anının planı (ss = t) — 15 s-də örtük var, 5 s-də yoxdur.
  assert.match(VX.ortukKlip({ ...RACHEL, tamEn: true, cx: 0.5, d: 1, ss: 15 }, { sil }, P).ortuk, /delogo/);
  assert.equal(VX.ortukKlip({ ...RACHEL, tamEn: true, cx: 0.5, d: 1, ss: 5 }, { sil }, P).ortuk, "");
});

test("ekran: timed covers follow a cut, and a moment in the cut clip maps back to the original clip", () => {
  const araliq = [{ bas: 26.58, son: 32.66 }];
  assert.deepEqual(VO.vaxtSurusdur([[13.4, 20.1], [25.9, 30.1]], araliq), [[13.4, 20.1], [25.9, 26.58]]);
  const geri = VO.vaxtGeri(araliq);
  assert.equal(geri(14), 14);
  assert.equal(geri(30), 36.08);
  assert.equal(VO.vaxtXeritesi(araliq)(geri(40)), 40);
});

test("ekran: when the re-check finds a NEW foreign text, duzelt runs once more with all texts on the original clip — only once", async () => {
  const run = async onCavab => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ekran-")), now = Date.parse("2026-12-02T12:00:00Z");
    const x = { id: "rachel".padEnd(16, "0"), tur: "hesab", kind: "hesab", title: "Ms. Rachel", text: "Mətn.", menbeVideo: { file: "klip-menbe.mp4", kredit: "@a (X)" },
      ses_qrup: { grup: 2, qol: "altyazi", dur: 74.3, sozler: [[10, 10.4], [40, 40.5]] } };
    let verildi = false;
    const hesab = async ({ dir: d }) => { if (verildi) return null; verildi = true; fs.writeFileSync(path.join(d, "klip-menbe.mp4"), "köhnə"); return x; };
    const logs = [], dz = [], on = [];
    const args = { articles: [], env: { VIDEO_ACAR: "1", VIDEO_TUR: "hesab", GEMINI_API_KEY: "g" }, now, state: SV.readState("/yoxdur", now), dir, log: s => logs.push(s), hesab, dunya: async () => null, maraqli: async () => null };
    const got = await SV.ortukluSec(args, { log: s => logs.push(s), olcuFn: () => ({ w: 640, h: 360, dur: 74.3 }),
      tapFn: async () => ({ sil: [], qutular: [], uzler: [], yol: "gemini+statik", ms: 900 }),
      onFn: async (f, p, dur, o) => { on.push([path.basename(f), dur, o.planOf(15).ortuk]); return onCavab(on.length); },
      duzeltFn: async a => {
        dz.push(a.yad.map(y => [y.metn, y.t]));
        const ekran = a.yad.some(y => /HASAN/.test(y.metn));
        return { sil: ekran ? [{ ...q, tip: "yazi", yazi: N.yazi, vaxt: [[13.4, 20.1], [25.9, 30.1]] }] : [], kes: [{ bas: 28, son: 31, metn: "ZOHRAN" }],
          izah: ekran ? "«ZOHRAN» kəsilir; «HASAN MINHAJ DOESN'T KNOW» göründüyü anlarda örtülür" : "«ZOHRAN» kəsilir" };
      },
      kesSerhedFn: () => ({ araliq: [{ bas: 26.58, son: 32.66, sonme: 0.5, giris: 0.3 }] }),
      kesFn: (f, out) => { fs.writeFileSync(out, "yeni"); return { ok: true }; } });
    return { got, logs, dz, on, dir };
  };
  const ZOHRAN = { gecmir: "yad örtük qalıb: bizim olmayan yazı «ZOHRAN»", yad: [{ metn: "ZOHRAN", t: 28, box: [800, 100, 850, 400] }] };
  const HASAN = { gecmir: "yad örtük qalıb: bizim olmayan yazı «HASAN MINHAJ DOESN'T KNOW»", yad: [{ metn: N.yazi, t: 14, box }] };
  // 1) yoxlama: kart; 2) kəsimdən sonra: ekran (yeni); 3) ikinci düzəlişdən sonra: keçdi.
  const a = await run(n => (n === 1 ? ZOHRAN : n === 2 ? HASAN : { ok: true }));
  assert.ok(a.got, a.logs.join("\n"));
  assert.equal(a.dz.length, 2, "duzelt iki dəfə");
  assert.deepEqual(a.dz[1], [["ZOHRAN", 28], [N.yazi, 14]], "ikinci dəfə bütün yazılarla; 14 s kəsimdən əvvəldir — orijinal vaxt");
  assert.ok(a.logs.some(s => /təkrar yoxlama yeni yazı tapdı \(«HASAN MINHAJ DOESN'T KNOW» 14 s\) — bir dəfə də düzəldilir/.test(s)), a.logs.join("\n"));
  assert.ok(a.logs.some(s => /təkrar yoxlama keçdi \(ikinci düzəlişdən sonra\)/.test(s)), a.logs.join("\n"));
  assert.match(a.on[2][2], /delogo=[^,]*enable='between/, "ikinci düzəlişin yoxlamasında 15 s-də ekran örtülüdür");
  const j = JSON.parse(fs.readFileSync(path.join(a.dir, "xeber.json"), "utf8"));
  assert.deepEqual(j.ortuk.sil[0].vaxt, [[13.4, 20.1], [25.9, 26.58]], "örtüyün vaxtı kəsilmiş klipə sürüşür");
  assert.deepEqual(j.kesilen, [{ bas: 26.58, son: 32.66 }]);
  // İkinci düzəlişdən sonra da yad yazı qalırsa — üçüncü dəfə yoxdur, klip getmir.
  const b = await run(n => (n === 1 ? ZOHRAN : HASAN));
  assert.equal(b.dz.length, 2, "duzelt yalnız bir dəfə əlavə");
  assert.ok(b.logs.some(s => /klip götürülmür \(montajdan əvvəl/.test(s)), b.logs.join("\n"));
  // Təkrar yoxlama alət xətası ilə qayıdırsa (iş 46892062673: «cavab JSON deyil — yoxlanmadı») düzəliş tətbiq olunur, son qapı yoxlayır.
  const c = await run(n => (n === 1 ? ZOHRAN : { gecmir: "cavab JSON deyil — yoxlanmadı", alet: true }));
  assert.ok(c.got, c.logs.join("\n"));
  assert.equal(c.dz.length, 1);
  assert.ok(c.logs.some(s => /təkrar yoxlama alınmadı \(cavab JSON deyil — yoxlanmadı\) — düzəliş tətbiq olunur, son qapı yoxlayacaq/.test(s)), c.logs.join("\n"));
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(c.dir, "xeber.json"), "utf8")).kesilen, [{ bas: 26.58, son: 32.66 }]);
  // Yalnız açıq alət bayrağı (alet: true); qalan hər səbəb — rədd (koordinator: mətnə mənfi regex yox). Bayraqsız «yoxlanmadı» da rədd.
  for (const sebeb of ["su_nisani kadrın 34%-ni tutur", "real kadr deyil — kart", "kəsik obyekt: kadr 2 24 s", "cavab JSON deyil — yoxlanmadı"]) {
    const x = await run(n => (n === 1 ? ZOHRAN : { gecmir: sebeb }));
    assert.equal(x.got, null, `${sebeb}: klip getməməli idi — ${x.logs.join(" | ")}`);
    assert.ok(!x.logs.some(s => /düzəliş tətbiq olunur/.test(s)), sebeb);
  }
});

test("ekran: the final gate's face geometry ignores a timed cover (only on screen moments) but still stops a whole-clip patch on the face", () => {
  const { spawnSync } = require("child_process");
  const UZ = [{ x0: 0.42, y0: 0.12, x1: 0.62, y1: 0.45 }];
  const yoxla = sil => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ekran-son-"));
    fs.writeFileSync(path.join(dir, "video.json"), JSON.stringify({ title: "x", duration: 9, menbeVideo: true }));
    fs.writeFileSync(path.join(dir, "xeber.json"), JSON.stringify({ id: "e", ortuk: { sil, uzler: UZ, yol: "gemini+statik", say: 1 } }));
    return spawnSync(process.execPath, [path.resolve(".github/scripts/video-ortuk.cjs"), "yoxla", path.join(dir, "video.mp4"), path.join(dir, "video.json")], { env: { ...process.env, GEMINI_API_KEY: "", GITHUB_OUTPUT: "" }, encoding: "utf8" });
  };
  const vaxtli = yoxla([{ ...q, tip: "yazi", yazi: N.yazi, vaxt: [[13.4, 20.1], [25.9, 26.58]] }]);
  assert.doesNotMatch(vaxtli.stdout, /təmizləmə yaması üzün üstündədir/, vaxtli.stdout);
  const butov = yoxla([{ ...q, tip: "yazi", yazi: N.yazi }]);
  assert.equal(butov.status, 1);
  assert.match(butov.stdout, /təmizləmə yaması üzün üstündədir/, "klip boyu yamaq üzün üstündədirsə yenə getmir");
});

test("ekran: a card read as a fragment («ZO») is still found by its place in the dense OCR and cut (iş 46890121897)", async () => {
  // Kart (ZOHRAN …) çıxış kadrının aşağı-solunda; OCR birinci dəfə yalnız «ZO» oxudu, sıx kadrlarda tam adını oxuyur.
  const kart = [820, 60, 880, 420];
  let soruldu = 0;
  const kadrSor = async (prompt, jpg) => {
    soruldu++;
    // cek x-i bufer kimi qaytarır: 28–29,5 s-də kart var.
    return { j: { kadrlar: jpg.map((b, i) => { const x = Number(String(b)); return { kadr: i + 1, yazilar: x >= 28 && x <= 29.5 ? [{ metn: "ZOHRAN THE NEW CITY WE NEED TO TALK ABOUT", box: kart, sehne: false }] : [] }; }) } };
  };
  const d = await VO.duzelt({ file: "k.mp4", dur: 74.3, yad: [{ metn: "ZO", t: 28.5, kadr: 15, box: kart }], sil: [], uzler: [], planAt: () => plan,
    deps: { boz: () => null, cek: x => Buffer.from(String(x)), kadrSor } });
  assert.equal(d.redd, undefined, d.redd);
  assert.equal(d.kes.length, 1, JSON.stringify(d));
  assert.ok(d.kes[0].bas <= 28 && d.kes[0].son >= 29.5, JSON.stringify(d.kes));
  assert.ok(soruldu >= 1);
  // Yerində də heç nə oxunmursa — rədd qalır (səhnə sayılmır: OCR-un yeri tapmanın qutusu deyil).
  const bos = await VO.duzelt({ file: "k.mp4", dur: 74.3, yad: [{ metn: "ZO", t: 28.5, kadr: 15, box: kart }], sil: [], uzler: [], planAt: () => plan,
    deps: { boz: () => null, cek: x => Buffer.from(String(x)), kadrSor: async (p, jpg) => ({ j: { kadrlar: jpg.map((_, i) => ({ kadr: i + 1, yazilar: [] })) } }) } });
  assert.match(bos.redd, /yazı yaxın kadrlarda oxunmadı/);
});

test("ekran: the check marks only real tool failures with alet: true (no key, no frames, no/invalid Gemini answer)", async () => {
  const kadrlar = () => [Buffer.from("a")];
  assert.equal((await VO.yoxla("v.mp4", { env: {}, vaxtlar: [5], bizim: [], deps: { kadrlar } })).alet, true, "açar yoxdur");
  assert.equal((await VO.yoxla("v.mp4", { env: { GEMINI_API_KEY: "g" }, vaxtlar: [5], bizim: [], deps: { kadrlar: () => [] } })).alet, true, "kadr yoxdur");
  assert.equal((await VO.yoxla("v.mp4", { env: { GEMINI_API_KEY: "g" }, vaxtlar: [5], bizim: [], deps: { kadrlar, kadrSor: async () => ({ yox: "Gemini cavab vermir" }) } })).alet, true);
  const yad = await VO.yoxla("v.mp4", { env: { GEMINI_API_KEY: "g" }, vaxtlar: [5], bizim: [], deps: { kadrlar, kadrSor: async () => ({ j: { kadrlar: [{ kadr: 1, yazilar: [{ metn: "ZOHRAN", box: [800, 100, 850, 400] }] }] } }) } });
  assert.match(yad.gecmir, /^yad örtük qalıb/);
  assert.equal(yad.alet, undefined, "yad yazı alət xətası deyil");
});

test("ekran: OCR task — wall posters are the physical scene (pass), the studio screen's show graphics are not (iş 46896238736: «JURASSIC PARK» posteri)", () => {
  for (const p of [VO.ON_PROMPT, VO.YOXLA_OCR]) {
    assert.match(p, /divardakı plakat, poster, afişa və rəsm/);
    assert.match(p, /Studiyanın arxasındakı ekranda və ya monitorda göstərilən verilişin,\s+şounun, kanalın adı və qrafikası da səhnə DEYİL/);
  }
});

test("ekran: static-only boxes Gemini did not see and that are not in a corner are not covered (Rachel's glass and hand, iş 46897832219); corner boxes and a silent Gemini keep the old rule", async () => {
  const rachel = [
    { x0: 0.825, y0: 0.5444, x1: 0.8625, y1: 0.6222, tip: "statik" },
    { x0: 0.21875, y0: 0.6778, x1: 0.275, y1: 0.7333, tip: "statik" },
    { x0: 0.125, y0: 0.7111, x1: 0.1625, y1: 0.7667, tip: "statik" },
  ];
  const tmzKunc = { x0: 0.9125, y0: 0.0667, x1: 0.9625, y1: 0.1667, tip: "statik" };
  const loqo = { x0: 0.02, y0: 0.02, x1: 0.1, y1: 0.08, tip: "loqo", kadrlar: [1, 2, 3, 4, 5, 6] };
  const N = [1, 2, 3, 4, 5, 6];
  const r = await VO.tap("k.mp4", { env: {}, deps: { kadrSay: () => N, statik: () => ({ qutular: [...rachel, tmzKunc] }), gemini: async () => ({ qutular: [loqo], uzler: [] }) } });
  assert.equal(r.gorulmeyen?.length, 3, JSON.stringify(r.gorulmeyen));
  assert.ok(!r.sil.some(b => rachel.some(q => q.x0 === b.x0 && q.y0 === b.y0)), "stəkan, əl — örtülmür");
  assert.ok(r.sil.some(b => b.x0 === tmzKunc.x0), "küncdəki statik qutu örtülür (TMZ loqosu kimi)");
  assert.ok(r.sil.some(b => b.tip === "loqo"));
  // Gemini cavab verməyibsə — əvvəlki kimi hamısı örtülür.
  const x = await VO.tap("k.mp4", { env: {}, deps: { kadrSay: () => N, statik: () => ({ qutular: rachel }), gemini: async () => ({ xeta: "503" }) } });
  assert.equal(x.gorulmeyen, undefined);
  assert.equal(x.sil.length, 3);
});

test("ekran: the full-width background is blurred after the cover (delogo in source pixels) — no yellow smear of the screen text", () => {
  const sil = [{ ...q, tip: "yazi", yazi: N.yazi, vaxt: [[13.4, 20.1]] }];
  const k = VX.ortukKlip({ ...RACHEL, tamEn: true, cx: 0.5, ss: 10, d: 8 }, { sil }, P);
  assert.match(k.ortukFon, /^delogo=x=25\d:y=(6\d|5\d):w=1\d\d:h=\d\d:enable=/);
  assert.match(VX.clipFilter(k, 0), /\[f0b\]delogo=x=\d+:y=\d+:w=\d+:h=\d+:enable='between\(t\\,3\.40\\,10\.10\)',scale=1080:1920:force_original_aspect_ratio=increase[^;]*boxblur=30:3/);
  // Kəsilmiş (9:16) kadrda fon yoxdur — ortukFon da yoxdur.
  assert.equal(VX.ortukKlip({ ...RACHEL, cx: 0.5, ss: 10, d: 8 }, { sil }, P).ortukFon, undefined);
});

test("ekran: a small foreign logo in the middle — covered if Gemini sees it; if Gemini misses it (static only, not in a corner) it is not covered and the unchanged final gate stops the video", async () => {
  const N6 = [1, 2, 3, 4, 5, 6];
  const merkez = { x0: 0.46, y0: 0.42, x1: 0.54, y1: 0.5 };
  // Gemini görür — örtülür.
  const gorur = await VO.tap("k.mp4", { env: {}, deps: { kadrSay: () => N6, statik: () => ({ qutular: [{ ...merkez, tip: "statik" }] }),
    gemini: async () => ({ qutular: [{ ...merkez, tip: "loqo", yazi: "XTV", kadrlar: N6 }], uzler: [] }) } });
  assert.ok(gorur.sil.some(b => b.tip === "loqo" && Math.abs(b.x0 - merkez.x0) < 0.02), JSON.stringify(gorur.sil));
  // Gemini görmür — statik qutu küncdə deyil, örtülmür (stəkan kimi) ...
  const gormur = await VO.tap("k.mp4", { env: {}, deps: { kadrSay: () => N6, statik: () => ({ qutular: [{ ...merkez, tip: "statik" }] }),
    gemini: async () => ({ qutular: [], uzler: [] }) } });
  assert.equal(gormur.sil.length, 0);
  assert.ok(!gormur.sil.some(b => Math.abs(b.x0 - merkez.x0) < 0.02), "mərkəzdəki statik qutu (kənara yaxın deyil) örtülmür — birlesdir onu onsuz da götürmür");
  // ... və son qapı (dəyişməyib) hazır videonun kadrında loqonu görəndə videonu saxlayır — yazısız nişan da, yazılı loqo da.
  const kadrlar = () => [Buffer.from("a")];
  const bizim = [{ metn: "Başlıq", t0: 0, t1: 30, y0: 0.7, y1: 0.75, stil: "Head" }];
  const nisan = await VO.yoxla("v.mp4", { env: { GEMINI_API_KEY: "g" }, vaxtlar: [5], bizim, deps: { kadrlar,
    kadrSor: async () => ({ j: { kadrlar: [{ kadr: 1, yazilar: [{ metn: "Başlıq", box: [700, 100, 750, 900] }], nisanlar: [{ ad: "XTV loqosu", box: [420, 460, 500, 540] }] }] } }) } });
  assert.match(nisan.gecmir, /^yad örtük qalıb: bizim olmayan yazı «nişan: XTV loqosu»/);
  const yazi = await VO.yoxla("v.mp4", { env: { GEMINI_API_KEY: "g" }, vaxtlar: [5], bizim, deps: { kadrlar,
    kadrSor: async () => ({ j: { kadrlar: [{ kadr: 1, yazilar: [{ metn: "Başlıq", box: [700, 100, 750, 900] }, { metn: "XTV", box: [420, 460, 500, 540], sehne: false }] }] } }) } });
  assert.match(yazi.gecmir, /^yad örtük qalıb: bizim olmayan yazı «XTV»/);
});

test("ekran: the glass and the hand boxes (Rachel kadr-3) are not covered — the montage filter has no delogo for them", () => {
  const sil = [];   // tap gorulmeyen-ə düşdü — sil boşdur
  const k = VX.ortukKlip({ ...RACHEL, tamEn: true, cx: 0.5, ss: 0, d: 5 }, { sil }, P);
  assert.equal(k.ortuk, "");
  assert.equal(k.ortukFon, undefined);
  assert.equal(k.yamaq, undefined);
});
