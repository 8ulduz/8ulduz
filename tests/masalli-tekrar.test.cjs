// Masallı təkrarı (sahib, 2026-12-06: «masallı yanğını 2 video var niyə? … birdə təkrarlanmasın»; nəzarətçi issue #710). İş 47653574176
// kanal yolu ilə «Masallıda mebel sexində yanğın olub» (Baku.ws IG DgnCVuhOhn-) — FB reel 1891565875536604 14:17:11 UTC, IG DgnDPvDhTfv
// 14:20:17. Paralel iş 47657005426 14:18:19-da eyni hadisəni seçdi: «Masallı rayonunda mebel sexi yanub» (Baku.es IG DgnCnWdMkPy) — FB
// 4501090440131995 14:21:27, IG DgnD-USCueY 14:25:07. Paylaşımdan əvvəlki platforma yoxlaması (platformaTekrar) hər iki şəbəkədə keçdi:
// iki başlıq da, iki gövdə də «Masallı…» ilə başlayırdı, cümlənin ilk sözü ad sayılmırdı — izdə yalnız «Kosagül» qalırdı (1 ortaq ad).
// Saat dondurulub (real vaxtlar).
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs"), os = require("os"), path = require("path");
const SV = require("../.github/scripts/sosial-video.cjs");
const VTK = require("../.github/scripts/video-tekrar.cjs");
const N = require("../.github/scripts/paylasim-nezaret.cjs");

const BIRINCI = { id: "225cc93852cb62c2", tur: "kanal", title: "Masallıda mebel sexində yanğın olub",
  text: "Masallı rayonunun Kosagül kəndində yerləşən mebel sexində yanğın baş verib. Hadisə yerinə Fövqəladə Hallar Nazirliyinin Dövlət Yanğından Mühafizə Xidmətinin qüvvələri cəlb olunub. Yanğın nəticəsində istehsalat sexlərinin boyama hissəsində boyalar, mebel materialları və yanar konstruksiyalar yanıb. Yanğınsöndürənlərin çevik müdaxiləsi sayəsində alovun digər sahələrə keçməsinin qarşısı alınıb və yanğın söndürülüb. Hadisə zamanı xəsarət alan olmayıb." };
const IKINCI = { id: "b89647169c44c18a", tur: "kanal", title: "Masallı rayonunda mebel sexi yanub",
  text: "Masallı rayonunun Kosagül kəndində mebel sexinin 400 kvadratmetrlik sahəsi yanıb. Yanğın Fövqəladə Hallar Nazirliyi əməkdaşları tərəfindən söndürülüb. Alovun digər sahələrə keçməsinin qarşısı alınıb. Hadisə zamanı xəsarət alan olmayıb." };
const FB1 = Date.parse("2026-12-06T14:17:11Z"), IG1 = Date.parse("2026-12-06T14:20:17Z");
const FB2_YOXLA = Date.parse("2026-12-06T14:20:42Z"), IG2_YOXLA = Date.parse("2026-12-06T14:24:21Z");

test("Masallı: the second video 4 minutes later is blocked by each network's own list (Facebook and Instagram) — shared names Masallı + Kosagül", () => {
  const fb = SV.platformaTekrar(IKINCI, [{ t: FB1, metn: SV.fbText(BIRINCI), tip: "video" }], FB2_YOXLA, {});
  assert.match(fb, /^platformada eyni hadisədən video 4 dəq əvvəl «Masallıda mebel sexində yanğın olub» getdi \(ortaq adlar: masal, kosag\); yeni inkişaf yoxdur$/);
  const ig = SV.platformaTekrar(IKINCI, [{ t: IG1, metn: SV.igText(BIRINCI), tip: "video" }], IG2_YOXLA, {});
  assert.match(ig, /ortaq adlar: masal, kosag\); yeni inkişaf yoxdur$/);
});

test("Masallı: the same rule at selection (state) and in the controller — one function (hadiseIzi/eyniIz)", () => {
  const iz = VTK.hadiseIzi(BIRINCI);
  assert.deepEqual(iz.ad.slice(0, 2), ["masal", "kosag"], "cümlənin ilk sözü olan rayon adı addır");
  assert.deepEqual(iz.y, ["masal"]);
  assert.match(SV.hadiseTekrar(IKINCI, { hd: { [BIRINCI.id]: { t: FB1 / 1000, title: BIRINCI.title, ...iz } } }, FB2_YOXLA, {}), /ortaq adlar: masal, kosag/);
  const postlar = N.novler([{ id: "fb1", net: "facebook", t: FB1 / 1000, metn: SV.fbText(BIRINCI), tip: "video" }, { id: "fb2", net: "facebook", t: FB2_YOXLA / 1000 + 45, metn: SV.fbText(IKINCI), tip: "video" }]);
  const poz = N.pozuntular(postlar, FB2_YOXLA + 3600e3).filter(p => p.qayda === "iz");
  assert.equal(poz.length, 1);
  assert.match(poz[0].sebeb, /ortaq adlar: masal, kosag/);
});

test("Masallı: a hot story without a new development does not go either; a real development after 3 hours does", () => {
  const fb = [{ t: FB1, metn: SV.fbText(BIRINCI), tip: "video" }];
  assert.match(SV.platformaTekrar({ ...IKINCI, qaynar: { say: 5 } }, fb, FB2_YOXLA, {}), /yeni inkişaf yoxdur/);
  const yeni = { ...IKINCI, title: "Masallıda yanan mebel sexində bir nəfər həlak oldu" };
  assert.match(SV.platformaTekrar(yeni, fb, FB2_YOXLA, {}), /yeni inkişaf \(«ölüm»\) var, amma 3 saat keçməyib/);
  assert.equal(SV.platformaTekrar(yeni, fb, FB1 + 3.5 * 3600e3, {}), "");
});

test("Masallı: another event in the same district is not a repeat (one shared place is not enough); Bakı at the start is still weak", () => {
  const fb = [{ t: FB1, metn: SV.fbText(BIRINCI), tip: "video" }];
  assert.equal(SV.platformaTekrar({ tur: "kanal", title: "Masallıda yol qəzası olub", text: "Masallı-Lənkəran yolunda iki avtomobil toqquşub, sürücülər xəstəxanaya aparılıb." }, fb, FB2_YOXLA, {}), "");
  assert.deepEqual(VTK.hadiseIzi({ title: "Bakıda yağış yağıb", text: "Bakıda gün ərzində yağış gözlənilir." }).ad, []);
  // Lənkəranda iki ayrı hadisə (8 günün real postları): yer adı «başlıqda eyni adam» deyil.
  const a = VTK.hadiseIzi({ title: "Lənkəranda avtomobil 10 yaşlı uşağı vuraraq öldürüb", text: "Lənkəran-Astara yolunda qəza baş verib." });
  const b = VTK.hadiseIzi({ title: "Lənkəranda maşın hasara çırpıldı: ölü və yaralılar var", text: "Lənkəran-Astara yolunda avtomobil hasara çırpılıb." });
  assert.equal(VTK.eyniIz(a, b), null);
});

test("Masallı (paylas): the second job's Facebook step reads the page's own Reels, finds the first video and does not upload", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "masalli-"));
  fs.writeFileSync(path.join(dir, "xeber.json"), JSON.stringify({ ...IKINCI, link: "https://8ulduz.az/" }));
  fs.writeFileSync(path.join(dir, "video.mp4"), "v");
  fs.writeFileSync(path.join(dir, "video.json"), JSON.stringify({ menbeVideo: true, klip: 1, goruntu: "Telegram" }));
  const calls = [], logs = [];
  const fetch = async (url, init = {}) => {
    const u = String(url);
    calls.push(u);
    if (u.includes("?fields=access_token")) return { ok: true, json: async () => ({ id: "1470250006171917" }) };
    if (u.includes("/video_reels?fields=description")) return { ok: true, json: async () => ({ data: [{ description: SV.fbText(BIRINCI), created_time: new Date(FB1).toISOString() }] }) };
    if (u.includes("/videos?fields=description")) return { ok: true, json: async () => ({ data: [] }) };
    return { ok: true, status: 200, json: async () => ({}), text: async () => "" };
  };
  const state = SV.readState("/yoxdur", FB2_YOXLA);
  const res = await SV.paylas({ dir, env: { FB_PAGE_ID: "1470250006171917", FB_PAGE_TOKEN: "EAAtok1234567890", INSTAGRAM: "0" }, now: FB2_YOXLA, state, fetch, log: s => logs.push(s) });
  assert.deepEqual(res.posted, [], logs.join("\n"));
  assert.deepEqual(res.failed, []);
  assert.ok(!calls.some(u => /video_reels\?|rupload/.test(u) && !u.includes("fields=description")), calls.join("\n"));
  assert.ok(logs.some(s => /^facebook: video ötürülür \(platformada eyni hadisədən video \d+ dəq əvvəl «Masallıda mebel sexində yanğın olub» getdi \(ortaq adlar: masal, kosag\)/.test(s)), logs.join("\n"));
});
