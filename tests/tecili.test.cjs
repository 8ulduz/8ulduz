"use strict";
// Təcili xəbər yolu (video-tecili.cjs, sosial-video.cjs teciliSec; sahib, 2026-12-09: «ilk çıxandan 1-5 dəqiqədə»).
const test = require("node:test"), assert = require("node:assert");
const fs = require("fs"), os = require("os"), path = require("path");
const T = require("../.github/scripts/video-tecili.cjs");
const SV = require("../.github/scripts/sosial-video.cjs");
const now = Date.parse("2026-12-09T08:00:00Z");   // Bakı 12:00
const iso = deq => new Date(now - deq * 60e3).toISOString();
const o = T.options({ TECILI: "1" });

test("təsnif: təzə təcili başlıq tutulur; rəsmi, idman, köhnə və xülasədəki söz tutulmur", () => {
  assert.equal(T.options({}).on, false);
  assert.match(T.meqale({ title: "Sumqayıtda anbar yandı - Video", publishedAt: iso(4) }, now, o), /«yandı» — mənbədə 4 dəq/);
  assert.match(T.meqale({ title: "Yasamalda maşın dərəyə aşdı, üç nəfər xəsarət aldı", publishedAt: iso(1) }, now, o), /aşdı/);
  assert.equal(T.meqale({ title: "Sumqayıtda anbar yandı", publishedAt: iso(40) }, now, o), "", "15 dəqiqədən köhnə");
  assert.equal(T.meqale({ title: "İspaniya millisinin hücumçusu ilə maraqlanır", publishedAt: iso(2) }, now, o), "");
  assert.equal(T.meqale({ title: "Günün qoroskopu", summary: "Kiçik qəzalara qarşı ehtiyatlı olun", publishedAt: iso(2) }, now, o), "");
  const alts = ["B", "C", "D", "E"].map(s => ({ source: s, publishedAt: iso(3) }));
  assert.match(T.meqale({ title: "Xətaidə 124 illik bina sökülür", source: "A", alts, publishedAt: iso(5) }, now, o), /5 sayt/);
  assert.equal(T.meqale({ title: "Prezident Fransa səfirini qəbul edib", source: "A", alts, publishedAt: iso(5) }, now, o), "", "rəsmi tədbir");
  assert.match(T.kanal({ at: now - 3 * 60e3, metn: "Bakıda yanğın\nətraflı", baxis: 10 }, now, o), /yanğın/);
  assert.match(T.kanal({ at: now - 4 * 60e3, metn: "Konsertdən görüntülər", baxis: 6000 }, now, o), /dəqiqədə 1500 baxış/);
  assert.equal(T.kanal({ at: now - 40 * 60e3, metn: "Bakıda yanğın", baxis: 99999 }, now, o), "");
});

test("teciliSec: TECILI=1 olmadan heç nə etmir; kanalın yalnız təcili paylaşımı seçilir və «tecili» xeber.json-a yazılır", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "tecili-"));
  const state = { v: {}, skip: {}, t: {} }, logs = [], log = l => logs.push(String(l));
  const base = { articles: [], now, state, f: async () => ({ ok: false }), policy: () => false, cats: [], dir, log, arxiv: [], opt: { from: 8, to: 23, gapMin: 15, perDay: 64, minSources: 4, maxAgeH: 3 }, post: true, menbe: null, kadr: null, sekil: null };
  let gorulen = [];
  const kanal = async o => {
    const pool = [{ id: "k1", at: now - 30 * 60e3, metn: "Bakıda yanğın", baxis: 50 }, { id: "k2", at: now - 2 * 60e3, metn: "Konsert", baxis: 20 }, { id: "k3", at: now - 3 * 60e3, metn: "Xırdalanda qəza baş verib", baxis: 40 }];
    gorulen = pool.filter(c => !o.suz || o.suz(c)).map(c => c.id);
    if (!gorulen.length) return null;
    return { id: gorulen[0], tur: "kanal", platforma: "telegram", title: "Xırdalanda qəza baş verib", text: "Mətn.", source: "Kanal", sourceUrl: "https://t.me/k/1", publishedAt: iso(3) };
  };
  assert.equal(await SV.teciliSec({ ...base, env: {}, kanal }), null);
  const x = await SV.teciliSec({ ...base, env: { TECILI: "1", VIDEO_ACAR: "1" }, kanal });
  assert.deepEqual(gorulen, ["k3"]);
  assert.equal(x.id, "k3");
  assert.match(x.tecili, /qəza/);
  assert.match(JSON.parse(fs.readFileSync(path.join(dir, "xeber.json"), "utf8")).tecili, /qəza/);
  assert.ok(logs.some(l => /TƏCİLİ — .*qapılar qalır/.test(l)));
  // Gecə (Bakı 02:00) — təcili yol da işləmir (gecə pəncərəsi qalır).
  assert.equal(await SV.teciliSec({ ...base, now: Date.parse("2026-12-08T22:00:00Z"), env: { TECILI: "1" }, kanal }), null);
});

test("təcili video: Türkiyə payı, Facebook arası, YouTube/TikTok ritmi keçilir; montaj superfast; qapılar yerindədir (kod)", () => {
  const sv = fs.readFileSync(".github/scripts/sosial-video.cjs", "utf8"), vx = fs.readFileSync(".github/scripts/video-xeber.cjs", "utf8");
  assert.match(sv, /const trk = x && !x\.tecili \? turkiyeRedd/);
  assert.match(sv, /x\?\.elIle \|\| x\?\.sahib \|\| x\?\.tam \|\| x\?\.tecili \? 0/);
  assert.match(sv, /usq = VTK\.silinibTekrar/); assert.match(sv, /usq = VTK\.kohneRedd/);
  assert.match(sv, /VQ\.qadaganMetn/, "uşaq/çılpaqlıq qapısı ortukluSec-də qalır");
  assert.match(fs.readFileSync(".github/scripts/youtube.cjs", "utf8"), /m\?\.qaynar \|\| m\?\.tecili \|\|/);
  assert.match(vx, /tecili && process\.env\.TECILI_PRESET !== "0" \? \(process\.env\.TECILI_PRESET \|\| "superfast"\)/);
  assert.match(vx, /\.\.\.\(a\.tecili \? \{ tecili: 1 \} : \{\}\)/);
  // vaxtLazim: TECILI=1 və isti iş — fasilədə də iş qalır (gecə yox).
  const st = { v: {}, _last: Math.floor(now / 1000) - 60, pn: {} };
  const L = [];
  assert.equal(SV.vaxtLazim(st, now, { TECILI: "1", VIDEO_ISTI: "1", HAVA_VIDEO: "0" }, l => L.push(l)), true);
  assert.ok(L.some(l => /təcili xəbər üçün isti iş davam edir/.test(l)));
});

test("adsız hadisə: iki mənbənin eyni yol çökməsi başlığı təkrardır (2026-12-09 təcili sınağı), fərqli hadisələr deyil", () => {
  const T2 = require("../.github/scripts/video-tekrar.cjs");
  assert.ok(T2.basliqOxsar("Bakıda yol çökdü, avtomobil çuxura düşdü", "Bakıda yolun çökməsi nəticəsində sürücü avtomobili ilə çuxura düşüb"));
  assert.equal(T2.basliqOxsar("Sumqayıtda anbar yandı", "Xaçmazda evdə yanğın baş verib"), null);
  assert.equal(T2.basliqOxsar("Lənkəranda maşın hasara çırpıldı", "Bakıda yük maşını hasarı uçurdu"), null);
  const state = { hd: { a: { t: Math.floor(now / 1000) - 60, title: "Bakıda yol çökdü, avtomobil çuxura düşdü", ad: [], b: [], i: [], z: [], y: [] } } };
  assert.match(T2.hadiseTekrar({ id: "b", title: "Bakıda yolun çökməsi nəticəsində sürücü avtomobili ilə çuxura düşüb", text: "Yol çöküb." }, state, now, {}, { oxsar: true }), /eyni hadisədən video/);
});
