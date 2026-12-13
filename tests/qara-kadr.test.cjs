// Qara ekran (koordinator, 2026-12-01; sahib: «Bal yarmarkası qara ekrandır» — iş 46637852479, Patrul.az reel). Səbəb: Gemini «altyazi»
// qutusunu kadrın 77%-i kimi verdi (y 0–0,82), təmizləmə onu tünd panellə örtdü, bütün klip bizim fon rəngində getdi (YAVG 22; mənbə 135–180).
// Üz yoxlaması da keçmişdi: kəsişmə qutunun sahəsinə görə ölçülürdü. Qapılar: nəhəng zolaq/altyazı qutusu klipi rədd edir, üzün örtülməsi
// üzün sahəsinə görə də ölçülür, hazır videoda qara/donmuş kadr payı 20%-dən çoxdursa video getmir (Gemini-siz, ffmpeg).
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const VO = require("../.github/scripts/video-ortuk.cjs");

const BAL = [{ x0: 0.05, y0: 0.31, x1: 0.12, y1: 0.38, tip: "loqo" }, { x0: 0.05, y0: 0.55, x1: 0.95, y1: 0.59, tip: "zolaq" },
  { x0: 0.05, y0: 0.000063, x1: 0.95, y1: 0.82, tip: "altyazi" }], UZ = [{ x0: 0.37, y0: 0.35, x1: 0.53, y1: 0.61 }];

test("qara: a 'subtitle' box over most of the frame (Bal yarmarkası) refuses the clip instead of painting it over; a covered face counts by the face too", () => {
  assert.match(VO.qerar(BAL, UZ).redd, /altyazi üzün üstündədir/, "üz örtülürdü — əvvəl «üzün üstündə deyil» deyilirdi");
  assert.match(VO.qerar(BAL, []).redd, /altyazi kadrın 74%-ni tutur \(hündürlük 82%\) — təmizləmə görüntünü örtər/);
  assert.deepEqual(VO.qerar(BAL.slice(0, 2), []).sil.map(b => b.tip), ["loqo", "zolaq"], "adi loqo və xəbər zolağı təmizlənir");
  assert.ok(VO.uzUstunde({ x0: 0, y0: 0, x1: 1, y1: 0.9 }, UZ), "böyük qutu kiçik üzü tam örtür");
  assert.ok(!VO.uzUstunde({ x0: 0.05, y0: 0.85, x1: 0.95, y1: 0.95 }, UZ), "aşağıdakı altyazı üzə toxunmur");
});

test("qara: the finished video's clip part — black or frozen frames over 20% stop it before any network; a dark card video is not checked", () => {
  const hep = "[blackdetect @ 0x55] black_start:0 black_end:52.4 black_duration:52.4\n";
  assert.match(VO.qaraHokm(hep, 52.42).gecmir, /qara\/donmuş kadr klip hissəsi 52\.4 s: qara 52\.4 s, donmuş 0\.0 s — 100%/);
  const donma = "[freezedetect @ 0x] lavfi.freezedetect.freeze_start: 10\n[freezedetect @ 0x] lavfi.freezedetect.freeze_duration: 2\n[freezedetect @ 0x] lavfi.freezedetect.freeze_end: 12\n";
  assert.ok(!VO.qaraHokm(donma, 40).gecmir, "2 s donma (5%) keçir");
  assert.ok(VO.qaraHokm("[freezedetect @ 0x] lavfi.freezedetect.freeze_start: 25\n", 40).gecmir, "sona qədər donma (15 s, 38%)");
  assert.ok(VO.qaraHokm("[blackdetect @ 0x] black_start:30\n", 40).gecmir, "bağlanmamış qaralma sona qədər sayılır");
  let cagrildi = false;
  assert.deepEqual(VO.qaraDonmus("v.mp4", { duration: 20 }, { run: () => { cagrildi = true; } }), {}, "görüntüsüz (tünd kart) video");
  assert.equal(cagrildi, false);
  const r = VO.qaraDonmus("v.mp4", { duration: 56, klipSon: 52.42, menbeVideo: true }, { run: (c, a) => { assert.equal(a[a.indexOf("-t") + 1], "52.42"); assert.match(a[a.indexOf("-vf") + 1], /^crop=1080:1000:0:0,blackdetect=.*freezedetect/); return { stderr: hep }; } });
  assert.ok(r.gecmir, "yalnız klip hissəsi (sonluğun donmuş kadrı sayılmır), yuxarı 1000 px (bizim blok aşağıdadır)");
});

test("danışıq klipində qara kadr yoxlaması başlığın hər iki tərəfinə baxır",()=>{
  for(const [nitqBlok,re] of [[[801,1321],/crop=1080:800:0:0.*crop=1080:598:0:1322.*vstack=inputs=2,blackdetect/],[[],/^blackdetect/],[[9999,0],/^crop=1080:1000/]]){
    const res=VO.qaraDonmus("v.mp4",{duration:24,menbeVideo:true,nitqBlok},{run:(c,a)=>{
      assert.match(a[a.indexOf("-vf")+1],re);
      return {stderr:"[blackdetect @ 0x55] black_start:0 black_end:12 black_duration:12\n"};
    }});
    assert.ok(res.gecmir);
  }
});

test("zolaq: a wide text band hugging the bottom or top edge (29–40%) is cleaned, not refused (Ronieutd football clip, 2026-12-08); middle or huge bands still refuse", () => {
  const alt = { x0: 0, y0: 0.71, x1: 1, y1: 1, tip: "altyazi" };       // 29% — əvvəl «kadrın 29%-ni tutur» ilə düşürdü
  const r = VO.qerar([alt], [{ x0: 0.35, y0: 0.2, x1: 0.6, y1: 0.5 }]);
  assert.equal(r.redd, undefined);
  assert.equal(r.sil.length, 1);
  assert.equal(r.sil[0].zolaq, true);
  assert.equal(VO.qerar([{ x0: 0, y0: 0.6, x1: 1, y1: 1, tip: "altyazi" }], []).redd, undefined, "40% aşağıda");
  assert.equal(VO.qerar([{ x0: 0, y0: 0, x1: 1, y1: 0.3, tip: "zolaq" }], []).sil.length, 1, "yuxarıdakı 30% başlıq zolağı");
  assert.match(VO.qerar([{ x0: 0, y0: 0.5, x1: 1, y1: 1, tip: "altyazi" }], []).redd, /kadrın 50%-ni tutur/, "yarısı — rədd");
  const orta = VO.qerar([{ x0: 0, y0: 0.3, x1: 1, y1: 0.6, tip: "altyazi" }], []);
  assert.equal(orta.redd, undefined, "ortadakı 30% blok — videonun quruluşlu örtüyüdür (sahib, 2026-12-08): rədd yox, saxlanır");
  assert.equal(orta.saxla.length, 1); assert.deepEqual(orta.sil, []);
  assert.match(VO.qerar([alt], [{ x0: 0.3, y0: 0.7, x1: 0.7, y1: 0.98 }]).redd, /üzün üstündədir/, "üzü örtürsə — rədd");
});
