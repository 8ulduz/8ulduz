// Çərçivə qaydası (koordinator, 2026-12-02; sahib iki videonu Instagram-dan sildi: «kadrda hər şey yarım düşür… bəs düzəlmişdi bu məsələ?»).
// Bahar Muradova (iş 46853559973, Bizim.Media, reel DgcTFGNhybk): tapma «üzlər: yoxdur» dedi, ağıllı kəsim 40 s boyu boş divara və
// müxbirin telefonuna baxdı, danışan yalnız 22–26 s-də sağ kənarda yarım üzlə göründü. PUA (iş 46846633403, 5-tv.ru, reel DgcRLRUBRwA):
// «üzlər: yoxdur», pəncərə ortadakı böyük «50» gerbinə baxdı, dronlar kənarlarda yarı kəsildi.
// Qayda: üfüqi mənbənin standartı tam endir; 9:16 kəsim yalnız üz pəncərəyə tam sığanda. Son qapı kəsilmiş kadrda kəsik obyekti saxlayır.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs"), os = require("os"), path = require("path");
const V = require("../.github/scripts/video-xeber.cjs");
const VO = require("../.github/scripts/video-ortuk.cjs");
const SV = require("../.github/scripts/sosial-video.cjs");

// Hər iki mənbə 16:9 (xeber.json-dakı tapma: Bahar — loqo «BİZİM MEDIA», uzler []; PUA — loqo «5», zolaq, uzler []).
const BAHAR = { file: "klip-menbe.mp4", w: 1920, h: 1080, dur: 114.6 };
const BAHAR_SIL = [{ x0: 0.52, y0: 0.62, x1: 0.66, y1: 0.91, tip: "loqo", hereketli: false, yazi: "BİZİM MEDIA" }];
const PUA = { file: "klip-menbe.mp4", w: 1920, h: 1080, dur: 62.5 };
const PUA_SIL = [{ x0: 0.897, y0: 0.075, x1: 0.947, y1: 0.155, tip: "loqo", hereketli: false, yazi: "5" },
  { x0: 0.048, y0: 0.778, x1: 0.948, y1: 0.957, tip: "zolaq", hereketli: false, yazi: "РАСЧЕТЫ ВАРЯГА СБИЛИ ДРО", zolaq: true }];

const KESIM = /\[0:v\][^;]*crop=1080:1920:\d+:0/;
const fc = a => a[a.indexOf("-filter_complex") + 1];
const BLOK = V.blok(V.prepare(require("./fixtures/video-xeber.json"), { footage: true })), BLOK_UST = BLOK.fadeTop;
// Kadrın altı blokun yuxarısıdır — loqo sətrinin üstü, lineTop (sahib, 2026-12-06: «2 sətir olanda altda xeyli boş yer qalır. qalmasın»; əvvəl fadeTop idi).
const KADR_ALT = Math.floor(BLOK.lineTop / 2) * 2;
// Tam en kadrının (1920×1080 → 1080×608) altı blokun yuxarı sərhədinə dirənir; blokun yeri altyazının ölçüsündən asılıdır (sahib, 2026-12-06:
// altyazı 42 → 84 — blok ~100 px hündür, kadr 496-dan 397-yə qalxdı), ona görə rəqəm blokdan hesablanır.
const TAM_EN = new RegExp(String.raw`split=2\[f0a\]\[f0b\];\[f0b\]scale=1080:1920:force_original_aspect_ratio=increase:flags=bicubic,crop=1080:1920,scale=270:480,boxblur=8:2,scale=1080:1920:flags=bicubic,eq=brightness=-0\.08\[f0g\];\[f0a\]scale=1080:608:flags=bicubic\[f0o\];\[f0g\]\[f0o\]overlay=0:${KADR_ALT - 608}(?![0-9])`);
const montaj = (clip, uz, sil) => {
  const fixture = require("./fixtures/video-xeber.json"), p = V.prepare(fixture, { footage: true }), tl = V.timeline(p, null);
  let fokus = 0;
  const args = V.ffmpegArgs({ tl, assFile: "v.ass", logo: "L.png", out: "o.mp4", clips: [clip], p, focus: () => { fokus++; return 0.8; }, uz,
    ortuk: sil ? { file: clip.file, sil } : null });
  return { fc: fc(args), fokus };
};

test("çərçivə: Bahar Muradova and PUA (no faces found) come out full width over a blurred copy — no 9:16 crop, the smart crop is not even computed", () => {
  for (const [ad, c, sil] of [["Bahar", BAHAR, BAHAR_SIL], ["PUA", PUA, PUA_SIL]]) {
    const { fc: f, fokus } = montaj(c, { file: c.file, uzler: [] }, sil);
    assert.match(f, TAM_EN, `${ad}: tam en`);
    assert.doesNotMatch(f, KESIM, `${ad}: 9:16 kəsimi yoxdur`);
    assert.equal(fokus, 0, `${ad}: hərəkətə görə pəncərə hesablanmır`);
  }
});

test("çərçivə: faces unknown (no tapma, another clip of the montage) — full width too", () => {
  assert.match(montaj(BAHAR, null).fc, TAM_EN);
  assert.match(montaj({ ...BAHAR, file: "arxiv-1.mp4" }, { file: BAHAR.file, uzler: [{ x0: 0.45, y0: 0.2, x1: 0.55, y1: 0.4 }] }).fc, TAM_EN, "üz başqa klipindir");
  const c = V.cerceve(BAHAR, null);
  assert.equal(c.tamEn, true);
  assert.match(c.uzSebeb, /bilinmir/);
  assert.match(V.cerceve(BAHAR, []).uzSebeb, /üz yoxdur/);
});

// Kəsim həddi 15% (koordinator, 2026-12-03; Muş, iş 47063199239 — 540×540, bir üz pəncərədə idi, kəsim 44% atdı, qadın sağ kənarda yarım):
// üfüqi, kvadrat, 4:5, 3:4 mənbə üz sığsa da tam endir; kəsim yalnız 9:16-ya yaxın şaquli mənbədə (itən pay ≤ 15%).
const YAXIN = { file: "klip-menbe.mp4", w: 700, h: 1080, dur: 60 };   // en/hündürlük 0,65 — 9:16 kəsim 13% atır
test("çərçivə: the crop is allowed only when ≤15% of the source is lost and the face fits — then the window holds it whole", () => {
  const uz = [{ x0: 0.42, y0: 0.15, x1: 0.56, y1: 0.45 }];
  // 16:9, 4:3, kvadrat, 4:5, 3:4 — üz sığsa da tam en, pəncərə hesablanmır.
  for (const [w, h] of [[1920, 1080], [1440, 1080], [540, 540], [480, 600], [720, 960]]) {
    const { fc: f, fokus } = montaj({ ...BAHAR, w, h }, { file: BAHAR.file, uzler: uz });
    assert.doesNotMatch(f, KESIM, `${w}×${h}: 9:16 kəsimi yoxdur`);
    assert.equal(fokus, 0, `${w}×${h}: hərəkətə görə pəncərə hesablanmır`);
    assert.match(V.cerceve({ ...BAHAR, w, h }, uz).uzSebeb, /^9:16 kəsim mənbə kadrının \d+%-ni atardı \(hədd 15%\)$/);
  }
  assert.equal(V.KESIM_HEDD, 0.15);
  assert.equal(V.kesimFaizi(YAXIN), 13);
  const { fc: f, fokus } = montaj(YAXIN, { file: YAXIN.file, uzler: uz });
  assert.ok(fokus > 0, "üz sığanda pəncərənin yeri hərəkətə görə seçilir");
  const x = +f.match(/scale=1244:1920:flags=bicubic,crop=1080:1920:(\d+):0/)[1];
  assert.ok(x / 1244 <= uz[0].x0 - V.UZ_KENAR + 0.005 && (x + 1080) / 1244 >= uz[0].x1 + V.UZ_KENAR - 0.005, `pəncərə ${x}: üz 0,42–0,56 tam içindədir`);
  // Üz kənardadır, iki üz pəncərəyə sığmır — tam en.
  assert.equal(V.cerceve(BAHAR, [{ x0: 0.86, y0: 0.2, x1: 0.99, y1: 0.5 }]).tamEn, true, "üz kadrın kənarındadır");
  assert.equal(V.cerceve(BAHAR, [{ x0: 0.1, y0: 0.2, x1: 0.2, y1: 0.4 }, { x0: 0.8, y0: 0.2, x1: 0.9, y1: 0.4 }]).tamEn, true, "iki üz sığmır");
  // 9:16 klip (koordinator, 2026-12-06; Marksofon 720×1280): ekranı doldurmur, tam endədir (blokun altına girmir). Şəkil klipi dəyişmir.
  assert.deepEqual(V.cerceve({ file: "v.mp4", w: 720, h: 1280 }, []), { file: "v.mp4", w: 720, h: 1280, uzler: [], tamEn: true, uzSebeb: "9:16 və ya daha hündür kadr — tam en, blokun altına düşən hündürlük kəsilir" });
  assert.deepEqual(V.cerceve({ file: "s.mp4", w: 1080, h: 1920, sekil: "zoom" }, []), { file: "s.mp4", w: 1080, h: 1920, sekil: "zoom" });
});

test("çərçivə: the pre-montage check sees the same full-width frame the montage will make (every moment)", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "cerceve-")), now = Date.parse("2026-12-02T12:00:00Z");
  const x = { id: "bahar".padEnd(16, "0"), tur: "menbe", kind: "xeber", title: "Bahar Muradova", text: "Mətn.", menbeVideo: { file: "klip-menbe.mp4", kredit: "Bizim.Media" } };
  let verildi = false;
  const hesab = async ({ dir: d }) => { if (verildi) return null; verildi = true; fs.writeFileSync(path.join(d, "klip-menbe.mp4"), "klip"); return x; };
  const logs = [], planlar = [];
  const args = { articles: [], env: { VIDEO_ACAR: "1", VIDEO_TUR: "hesab", GEMINI_API_KEY: "g" }, now, state: SV.readState("/yoxdur", now), dir, log: s => logs.push(s), hesab, dunya: async () => null, maraqli: async () => null };
  const got = await SV.ortukluSec(args, { log: s => logs.push(s), olcuFn: () => ({ w: 1920, h: 1080, dur: 114.6 }),
    tapFn: async () => ({ sil: BAHAR_SIL, qutular: BAHAR_SIL, uzler: [], yol: "gemini+statik", ms: 900 }),
    onFn: async (f, p, dur, o) => { planlar.push(p, o.planOf(30)); return { ok: true }; } });
  assert.equal(got?.id, x.id, logs.join("\n"));
  assert.equal(planlar.length, 2);
  for (const p of planlar) {
    assert.equal(p.tamEn, true, JSON.stringify(p));
    assert.equal(p.kesim, undefined, "örtük üçün böyütmə də yoxdur");
  }
});

test("çərçivə: the final gate stops a cropped video whose frame cuts a face or the main object at the side edge (same OCR request)", async () => {
  assert.match(VO.YOXLA_OCR, /"kesik": true/);
  assert.match(VO.YOXLA_OCR, /SOL və ya SAĞ kənarı/);
  assert.doesNotMatch(VO.ON_PROMPT, /\{kesik\}|"kesik"/, "montajdan əvvəlki yoxlamada sual yoxdur");
  const bizim = [{ metn: "Bahar Muradova", t0: 0, t1: 40, y0: 0.7, y1: 0.75, stil: "Head" }];
  const j = { kadrlar: [{ kadr: 1, kesik: false, yazilar: [{ metn: "Bahar Muradova", box: [700, 100, 750, 900] }] },
    { kadr: 2, kesik: true, kesik_ne: "qadının üzü sağ kənarda yarımdır", yazilar: [{ metn: "Bahar Muradova", box: [700, 100, 750, 900] }] }] };
  const deps = { kadrlar: () => [Buffer.from("a"), Buffer.from("b")], kadrSor: async () => ({ j }) };
  const r = await VO.yoxla("v.mp4", { env: { GEMINI_API_KEY: "g" }, vaxtlar: [5, 24], bizim, deps, kesim: true });
  assert.match(r.gecmir, /kəsik obyekt: kadr 2 24 s — qadının üzü sağ kənarda yarımdır/);
  // Tam en videosunda kənar mənbənin öz kənarıdır — montaj kəsməyib, hökm yoxdur.
  assert.equal((await VO.yoxla("v.mp4", { env: { GEMINI_API_KEY: "g" }, vaxtlar: [5, 24], bizim, deps })).ok, true);
});

test("çərçivə: a big semi-transparent emblem across the middle (5-tv «50») is a watermark — named in the tapma; it cannot be cleaned, so the clip is refused", () => {
  assert.match(VO.ORTUK_TAPSIRIQ, /kadrın ortasında, böyük, bütün kadrı tutan yarımşəffaf\s+gerb, emblem, rəqəm və ya kanal nişanı da su_nisani/);
  assert.match(VO.YOXLA_OCR, /ortasındakı\s+böyük yarımşəffaf gerb, emblem və ya rəqəm də nişandır/);
  const gerb = { tip: "su_nisani", x0: 0.3, y0: 0.15, x1: 0.7, y1: 0.85, hereketli: false, yazi: "50" };
  assert.ok(VO.qerar([gerb], []).redd, "təmizlənmir — klip getmir");
});

// --- Reqressiya dəsti (koordinator, 2026-12-02; sahib: «bu dəfə elə et təkrarlanmasın düzəltdiyin səhvlər») ---------------------------
// Sahibin şikayət etdiyi hər real kəsim halı (tests/fixtures/cerceve-hallari.json — işin xeber.json-undakı tapma olduğu kimi) bütün montaj
// kadrlarında yoxlanır: gözlənən «tam_en» — heç bir kadr 9:16 kəsilmir; «kesim_uz_tam» — hər kəsilmiş kadrda üz pəncərənin içində tamdır.
// Bu testlər yumşaldılmır: gözlənəni yalnız sahibin açıq qərarı dəyişə bilər.
const HALLAR = require("./fixtures/cerceve-hallari.json").hallar;
const kadrlarOf = f => [...f.matchAll(/\[(\d+):v\]fps=30,trim=duration=[\d.]+,setpts=PTS-STARTPTS,([^;]*)/g)].map(m => ({ i: +m[1], filtr: m[2] }));

for (const h of HALLAR) {
  test(`reqressiya: ${h.tarix} iş ${h.is} «${h.ad}» — ${h.gozle}`, () => {
    for (const [w, hh] of h.olcu) {
      const klip = { file: "klip-menbe.mp4", w, h: hh, dur: 60 };
      const { fc: f } = montaj(klip, { file: klip.file, uzler: h.ortuk.uzler, plan: h.plan || 0 }, h.ortuk.sil);
      const kadrlar = kadrlarOf(f);
      assert.ok(kadrlar.length >= 3, `${w}×${hh}: montajın kadrları oxunmadı`);
      for (const k of kadrlar) {
        const kes = k.filtr.match(/^scale=(\d+):(\d+):flags=bicubic,crop=1080:1920:(\d+):(\d+)/);
        if (h.gozle === "tam_en") {
          assert.equal(kes, null, `${w}×${hh} kadr ${k.i}: 9:16 kəsim — ${k.filtr.slice(0, 80)}`);
          assert.match(k.filtr, /^split=2\[f\d+a\]\[f\d+b\]$/, `${w}×${hh} kadr ${k.i}: tam en`);
          assert.ok(f.includes(`[f${k.i}b]scale=1080:1920:force_original_aspect_ratio=increase:flags=bicubic,crop=1080:1920,scale=270:480,boxblur=8:2,scale=1080:1920:flags=bicubic`), `${w}×${hh} kadr ${k.i}: bulanıq fon`);
          // Tam en kadrı bizim blokla kəsişmir (koordinator, 2026-12-02; Bahar önizləməsi iş 46864691637 — kadr ortada idi, blok aşağı
          // üçdə birini örtdü): enə sığan kadrın altı blokun yuxarı sərhədinə (blok().fadeTop) dirənir. Hündür kadr (kvadrat, 4:5, 3:4) yazısız
          // keçid zonasına düşür, yazının və xəttin başlanğıcından (blok().lineTop) aşağı düşmür (sahib, 2026-12-06: «bəzi videolar çox kiçik
          // olur. belə olmasın» — altyazı 84 olanda kadr fadeTop-a qədər kiçilirdi).
          // Hündür kadr (tam endə lineTop-u keçən: 4:5, 3:4) kiçildilmir — eni 1080, artıq hündürlük kəsilir, üzlər görünür (sahib, 2026-12-06:
          // «Tam en, artığı kəsilsin»; Stratolaunch 720×1088 kiçildilib enin ~60%-ni tutmuşdu: «videonun sağı solu aşağısı niyə görünmür?»).
          const yer = f.match(new RegExp(`\\[f${k.i}a\\]scale=(\\d+):(\\d+):flags=bicubic(?:,crop=1080:(\\d+):0:(\\d+))?\\[f${k.i}o\\];\\[f${k.i}g\\]\\[f${k.i}o\\]overlay=(\\d+):(\\d+)`));
          assert.ok(yer, `${w}×${hh} kadr ${k.i}: tam en kadrının yeri oxunmadı`);
          const [kw, kh, ch, cy, kx, ky] = yer.slice(1).map(v => (v === undefined ? null : Number(v)));
          const fh = Math.round(1080 * hh / w / 2) * 2, alt = KADR_ALT, gor = ch ?? kh;   // cüt ölçü (yuv420)
          assert.ok(ky >= 0 && ky + gor <= BLOK.lineTop, `${w}×${hh} kadr ${k.i}: kadr ${ky}–${ky + gor} blokun yazısı ilə (${BLOK.lineTop}-dən) kəsişir`);
          assert.equal(ky + gor, alt, `${w}×${hh} kadr ${k.i}: kadrın altı blokun sərhədinə dirənir`);
          assert.equal(Math.abs(kw / kh - w / hh) < 0.01, true, `${w}×${hh} kadr ${k.i}: böyütmədə nisbət ${kw}×${kh}`);
          if (fh > BLOK.lineTop) {
            assert.deepEqual([kw, kh, kx, ky, ch], [1080, fh, 0, 0, alt], `${w}×${hh} kadr ${k.i}: hündür kadr tam endədir, artığı kəsilir`);
            for (const u of h.ortuk.uzler) assert.ok(u.y0 * kh - cy >= 0 && u.y1 * kh - cy <= ch, `${w}×${hh} kadr ${k.i}: üz kəsimdə görünmür (${cy})`);
          } else {
            // Enə sığan kadr bütövdür (heç nə kəsilmir), üfüqi ortadadır.
            assert.equal(ch, null, `${w}×${hh} kadr ${k.i}: kadr kəsilib`);
            assert.ok(kx + kw <= 1080 && Math.abs(kx - (1080 - kw - kx)) <= 1, `${w}×${hh} kadr ${k.i}: üfüqi yer ${kx}, en ${kw}`);
          }
        } else {
          assert.ok(kes, `${w}×${hh} kadr ${k.i}: kəsim gözlənirdi — ${k.filtr.slice(0, 80)}`);
          const [sx, sy, ox, oy] = kes.slice(1).map(Number);
          for (const u of h.ortuk.uzler) {
            const sol = u.x0 * sx - ox, sag = u.x1 * sx - ox, ust = u.y0 * sy - oy, alt = u.y1 * sy - oy;
            assert.ok(sol >= 0 && sag <= 1080 && ust >= 0 && alt <= 1920, `${w}×${hh} kadr ${k.i}: üz pəncərədən çıxır (${[sol, sag, ust, alt].map(Math.round)})`);
          }
        }
      }
      // Montajdan əvvəlki yoxlamanın planı da eyni çərçivədədir.
      const p = V.ortukKlip(V.cerceve({ ...klip, cx: h.kohne_fokus, d: 1 }, h.ortuk.uzler, { plan: h.plan || 0 }), { sil: h.ortuk.sil }, null);
      assert.equal(Boolean(p.tamEn), h.gozle === "tam_en", `${w}×${hh}: montajdan əvvəlki plan`);
      // Jurnal sətri rejimi düz deyir.
      const meta = { menbeVideo: true, kadr: kadrlar.length, kesilen: h.gozle === "tam_en" ? 0 : kadrlar.length,
        cerceve: { rejim: h.gozle === "tam_en" ? "tam_en" : "kesim", sebeb: V.cerceve(klip, h.ortuk.uzler, { plan: h.plan || 0 }).uzSebeb, menbe: `${w}×${hh}` } };
      assert.match(VO.cerceveSetri(meta, true), h.gozle === "tam_en" ? /rejim: tam en \(.+\); mənbə \d+×\d+; 0\/\d+ kadr kəsilib; son qapı: keçdi/ : /rejim: kəsim 9:16 \(.+\); mənbə/);
    }
    if (h.gerb) assert.ok(VO.qerar([...h.ortuk.sil, h.gerb], h.ortuk.uzler).redd, "ortadakı böyük gerb — klip getmir");
  });
}

test("reqressiya: the final-gate log line names the mode, the reason and the verdict", () => {
  const m = { menbeVideo: true, kadr: 7, kesilen: 0, cerceve: { rejim: "tam_en", sebeb: "kadrda üz yoxdur — əsas obyekt bilinmir", menbe: "1920×1080" } };
  assert.equal(VO.cerceveSetri(m, true), "video: çərçivə və son qapı — rejim: tam en (kadrda üz yoxdur — əsas obyekt bilinmir); mənbə 1920×1080; 0/7 kadr kəsilib; son qapı: keçdi");
  assert.match(VO.cerceveSetri({ ...m, kesilen: 7, cerceve: { ...m.cerceve, rejim: "kesim", sebeb: "üzlər hərəkətin pəncərəsindədir" } }, false, "kəsik obyekt: kadr 2 24 s"),
    /rejim: kəsim 9:16 \(üzlər hərəkətin pəncərəsindədir\); mənbə 1920×1080; 7\/7 kadr kəsilib; son qapı: getmir — kəsik obyekt: kadr 2 24 s/);
  assert.match(VO.cerceveSetri({}, true), /rejim: mənbə videosu yoxdur/);
  // Real kəsim faizi (iş 46874390825: 4:5 «şaquli» doldurulanda enin 30%-i gedirdi): tam en 0%, 9:16 kəsim 68%, 9:16-ya yaxın şaquli ~6%.
  assert.equal(V.kesimFaizi({ w: 480, h: 600 }), 30, "köhnə doldurma 4:5-in 30%-ni kəsirdi");
  assert.equal(V.kesimFaizi({ w: 480, h: 600, tamEn: true }), 0);
  assert.equal(V.kesimFaizi({ w: 1920, h: 1080 }), 68);
  assert.equal(V.kesimFaizi({ w: 720, h: 1200 }), 6);
  assert.equal(V.fitsWide({ w: 480, h: 600 }), true, "4:5 şaquli sayılmır");
  assert.equal(V.fitsWide({ w: 720, h: 1200 }), false, "0,6 — şaquli");
  assert.match(VO.cerceveSetri({ ...m, cerceve: { ...m.cerceve, menbe: "480×600", kesim_faiz: 0 } }, true), /mənbə 480×600; mənbə kadrının 0%-i kəsilib; 0\/7 kadr kəsilib/);
});

test("çərçivə: a fitting face does not allow the crop when the clip changes shots (Rachel — the face box is from one shot)", () => {
  // Rachel-in klipi 640×360-dır (kəsim həddi ilə onsuz da tam en); plan qaydası 9:16-ya yaxın şaquli mənbədə yoxlanır.
  assert.equal(V.cerceve({ file: "k.mp4", w: 640, h: 360 }, [{ x0: 0.44, y0: 0.12, x1: 0.61, y1: 0.52 }]).tamEn, true);
  const c = { file: "k.mp4", w: 700, h: 1080 }, uz = [{ x0: 0.44, y0: 0.12, x1: 0.61, y1: 0.52 }];
  assert.equal(V.cerceve(c, uz).tamEn, undefined, "bir planda üz sığır, itən pay 13% — kəsimə icazə var");
  const t = V.cerceve(c, uz, { plan: 6 });
  assert.equal(t.tamEn, true);
  assert.match(t.uzSebeb, /klipdə plan dəyişir \(6 kəsim\) — üzün yeri hər planda bilinmir/);
  assert.equal(V.uzSigir(c, uz, { plan: 6 }), false, "pəncərənin yeri (focusOf) hesablanmır");
  let args = null;
  assert.equal(V.planDeyisir("yox-plan.mp4", { run: (cmd, a) => { args = a; return { stderr: "pts_time:14.0 … pts_time:20.1 … pts_time:27.3" }; } }), 3);
  assert.equal(args[args.indexOf("-vf") + 1], "scale=160:-2,select=gt(scene\\,0.35),showinfo");
});

// --- Tam en, artığı kəsilir (sahib, 2026-12-06: «Tam en, artığı kəsilsin») -------------------------------------------------------------
// Stratolaunch (sahib növbəsi, .github/video-sahib.json; mənbə 720×1088): hündür kadr kadrAlt-a sığana qədər kiçildilirdi, Instagramda enin
// ~60%-ni tutdu, yanlar bulanıq, altı boş idi — «videonun sağı solu aşağısı niyə görünmür?». İndi eni 1080-dir, görünən hissə yuxarıdan
// blokun xəttinə (lineTop) qədərdir, artıq hündürlük kəsilir; üz varsa tam görünür, yoxsa mərkəz.
const { mock } = require("node:test");
const tamEnKadr = (f, i = 0) => {
  const m = f.match(new RegExp(`\\[f${i}a\\]scale=(\\d+):(\\d+):flags=bicubic(?:,crop=(\\d+):(\\d+):(\\d+):(\\d+))?\\[f${i}o\\];\\[f${i}g\\]\\[f${i}o\\]overlay=(-?\\d+):(-?\\d+)`));
  assert.ok(m, "tam en kadrı oxunmadı");
  const [sx, sy, cw, ch, cx, cy, x, y] = m.slice(1).map(v => (v === undefined ? null : Number(v)));
  return { sx, sy, cw, ch, cx, cy, x, y, en: cw ?? sx, alt: y + (ch ?? sy) };
};

test("tam en, artığı kəsilir: 720×1088 (Stratolaunch) və 4:5 (720×900) — çıxışın eni 1080, kadrın altı kadrAlt-ı keçmir, kəsim mərkəzdədir", () => {
  mock.timers.enable({ apis: ["Date"], now: Date.parse("2026-12-06T10:00:00Z") });
  try {
    const kadrAlt = Math.floor(BLOK.lineTop / 2) * 2;
    for (const [w, h] of [[720, 1088], [720, 900]]) {
      const { fc: f } = montaj({ file: "k.mp4", w, h, dur: 23.4 }, { file: "k.mp4", uzler: [] });
      const k = tamEnKadr(f), fh = Math.round(1080 * h / w / 2) * 2;
      assert.equal(k.en, 1080, `${w}×${h}: en ${k.en}`);
      assert.deepEqual([k.sx, k.sy, k.cw, k.ch, k.cx, k.x, k.y], [1080, fh, 1080, kadrAlt, 0, 0, 0], `${w}×${h}: ${JSON.stringify(k)}`);
      assert.ok(k.alt <= BLOK.lineTop, `${w}×${h}: kadrın altı ${k.alt} > kadrAlt ${BLOK.lineTop}`);
      assert.ok(Math.abs(k.cy - (fh - kadrAlt) / 2) <= 2, `${w}×${h}: üz yoxdur — kəsim mərkəzdə (${k.cy})`);
      // Jurnal: kəsilən hündürlük payı.
      const faiz = V.kesimFaizi({ w, h, tamEn: true, blokUst: BLOK_UST, kadrAlt: BLOK.lineTop });
      assert.equal(faiz, Math.round((1 - kadrAlt / fh) * 100));
      assert.ok(faiz > 0);
    }
    assert.equal(V.kesimFaizi({ w: 720, h: 1088, tamEn: true, blokUst: BLOK_UST, kadrAlt: BLOK.lineTop }), 30, "Stratolaunch: hündürlüyün 30%-i kəsilir (#716-da 32% idi — altyazısız blok aşağıdadır, kadr bloka qədər uzanır)");
    // Mövcud şaquli fokus (c.cy) verilibsə kəsim onun ətrafındadır.
    const m = V.tamEnXerite({ w: 720, h: 1088, blokUst: BLOK_UST, kadrAlt: BLOK.lineTop, cy: 0 });
    assert.equal(m.oy, 0);
    assert.equal(V.tamEnXerite({ w: 720, h: 1088, blokUst: BLOK_UST, kadrAlt: BLOK.lineTop, cy: 1 }).oy, 1632 - kadrAlt);
  } finally { mock.timers.reset(); }
});

test("tam en, artığı kəsilir: üzlü hündür klipdə üz kəsilmir (aşağıda, yuxarıda, iki üz), 9:16 da (Marksofon) — en 1080, altı kadrAlt-ı keçmir", () => {
  mock.timers.enable({ apis: ["Date"], now: Date.parse("2026-12-06T10:00:00Z") });
  try {
    const hallar = [
      [[{ x0: 0.4, y0: 0.78, x1: 0.6, y1: 0.95 }], "aşağıda"],
      [[{ x0: 0.4, y0: 0.02, x1: 0.6, y1: 0.18 }], "yuxarıda"],
      [[{ x0: 0.1, y0: 0.2, x1: 0.3, y1: 0.35 }, { x0: 0.6, y0: 0.55, x1: 0.8, y1: 0.7 }], "iki üz"],
    ];
    for (const [w, h] of [[720, 1088], [720, 900], [600, 800], [720, 1280], [1080, 1920]]) {
      for (const [uzler, ad] of hallar) {
        // 720×1088-də sığan bir üz 9:16 kəsim verir (itən en ≤ KESIM_HEDD — uzKesim); plan dəyişən klip həmişə tam endir.
        const { fc: f } = montaj({ file: "k.mp4", w, h, dur: 20 }, { file: "k.mp4", uzler, plan: h === 1088 ? 2 : 0 });
        const k = tamEnKadr(f);
        assert.equal(k.en, 1080, `${w}×${h} ${ad}`);
        assert.ok(k.alt <= BLOK.lineTop, `${w}×${h} ${ad}: kadrın altı ${k.alt}`);
        for (const u of uzler) {
          const ust = u.y0 * k.sy - k.cy, alt = u.y1 * k.sy - k.cy;
          assert.ok(ust >= 0 && alt <= k.ch, `${w}×${h} ${ad}: üz ${Math.round(ust)}–${Math.round(alt)}, görünən 0–${k.ch}`);
        }
        const m = V.tamEnXerite({ w, h, blokUst: BLOK_UST, kadrAlt: BLOK.lineTop, uzler });
        assert.ok(V.uzlerGorunur(m, uzler), `${w}×${h} ${ad}: uzlerGorunur`);
      }
    }
    // 9:16 (Marksofon, 720×1280; koordinator, 2026-12-06): əvvəl ekranı doldururdu, alt üçdə biri blokun altında qalırdı — indi tam en,
    // görünən hissə kadrAlt-a qədər; üz yoxdursa kəsim mərkəzdədir, şəkil klipi (sekil) ekranı əvvəlki kimi doldurur.
    {
      const { fc: f } = montaj({ file: "k.mp4", w: 720, h: 1280, dur: 20 }, { file: "k.mp4", uzler: [] });
      const k = tamEnKadr(f), kadrAlt = Math.floor(BLOK.lineTop / 2) * 2;
      assert.deepEqual([k.en, k.sy, k.ch, k.x, k.y], [1080, 1920, kadrAlt, 0, 0], JSON.stringify(k));
      assert.ok(k.alt <= BLOK.lineTop && Math.abs(k.cy - (1920 - kadrAlt) / 2) <= 2, `9:16: kadrın altı ${k.alt}, kəsim ${k.cy}`);
      assert.ok(!/crop=1080:1920,setsar=1\[c0\]/.test(f), "9:16 klip ekranı doldurmur");
      assert.equal(V.kesimFaizi({ w: 720, h: 1280, tamEn: true, blokUst: BLOK_UST, kadrAlt: BLOK.lineTop }), Math.round((1 - kadrAlt / 1920) * 100));
      const sekil = fc(V.ffmpegArgs({ tl: V.timeline(V.prepare(require("./fixtures/video-xeber.json"), { footage: true }), null), assFile: "v.ass", logo: "L.png", out: "o.mp4",
        clips: [{ file: "s.mp4", w: 1080, h: 1920, dur: 20, sekil: "zoom" }], p: V.prepare(require("./fixtures/video-xeber.json"), { footage: true }) }));
      assert.match(sekil, /\[0:v\][^;]*crop=1080:1920,setsar=1\[c0\]/, "şəkil klipi ekranı doldurur");
    }
    // Üzlər pəncərəyə sığmırsa yuxarıdakı üz tam görünür (başı kəsilmir).
    const iki = [{ x0: 0.1, y0: 0.1, x1: 0.3, y1: 0.3 }, { x0: 0.6, y0: 0.75, x1: 0.8, y1: 0.95 }];
    const mi = V.tamEnXerite({ w: 720, h: 1088, blokUst: BLOK_UST, kadrAlt: BLOK.lineTop, uzler: iki });
    assert.ok(V.uzlerGorunur(mi, iki.slice(0, 1)) && !V.uzlerGorunur(mi, iki), JSON.stringify(mi));
    // Kəsimdən kənarda qalan üz uzlerGorunur-da görünmür sayılır (m.kh).
    const m = V.tamEnXerite({ w: 720, h: 1088, blokUst: BLOK_UST, kadrAlt: BLOK.lineTop, cy: 0 });
    assert.equal(V.uzlerGorunur(m, [{ x0: 0.4, y0: 0.85, x1: 0.6, y1: 0.98 }]), false);
  } finally { mock.timers.reset(); }
});

test("tam en: üfüqi və kvadrat klip bütövdür, altı blokun yuxarısına (lineTop) dirənir — arada boş zolaq yoxdur (sahib, 2026-12-06), kəsim faizi 0", () => {
  for (const [w, h] of [[1920, 1080], [1280, 720], [540, 540]]) {
    const { fc: f } = montaj({ file: "k.mp4", w, h, dur: 20 }, { file: "k.mp4", uzler: [] });
    const k = tamEnKadr(f), fh = Math.round(1080 * h / w / 2) * 2;
    assert.equal(k.ch, null, `${w}×${h}: kəsim olmamalıdır`);
    assert.deepEqual([k.sx, k.sy, k.x], [1080, fh, 0]);
    assert.equal(k.alt, KADR_ALT, `${w}×${h}: altı ${k.alt} — blokun yuxarısına dirənir, arada boş zolaq yoxdur`);
    assert.equal(V.kesimFaizi({ w, h, tamEn: true, blokUst: BLOK_UST, kadrAlt: BLOK.lineTop }), 0);
  }
  assert.deepEqual(V.tamEnXerite({ w: 1920, h: 1080, blokUst: BLOK_UST, kadrAlt: BLOK.lineTop }), { sx: 1080, sy: 608, ox: 0, oy: -(KADR_ALT - 608) });
});
