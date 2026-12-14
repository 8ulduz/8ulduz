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

// Paylaşım kilidi (video-kilid.cjs): iki paralel iş eyni hadisəni seçəndə yalnız biri paylaşır (repo budağında atomik yazı: sha uyğun deyilsə 409).
test("kilid: iki paralel iş eyni hadisəni tutur — yalnız birincisi paylaşır; fərqli hadisə keçir; sahibin elementi bloklanmır", async () => {
  const K = require("../.github/scripts/video-kilid.cjs");
  // GitHub-un «contents» və «git» yollarının sınaq nüsxəsi: sha dəyişirsə 409; budaq yoxdursa 404.
  let fayl = null, sha = 0, yarishVer = 0, agac = "";
  const f = async (url, o = {}) => {
    const cvb = (st, b) => ({ status: st, ok: st < 300, json: async () => b, text: async () => JSON.stringify(b) });
    const m = o.method || "GET", u = String(url);
    if (m === "GET" && u.includes("/contents/")) return fayl ? cvb(200, { content: Buffer.from(fayl).toString("base64"), sha: `s${sha}` }) : cvb(404, {});
    if (m === "GET" && u.includes("/git/ref/")) return fayl ? cvb(200, {}) : cvb(404, {});
    if (u.endsWith("/git/trees")) { agac = JSON.parse(o.body).tree[0].content; return cvb(201, { sha: "t" }); }
    if (u.endsWith("/git/commits")) return cvb(201, { sha: "c" });
    if (u.endsWith("/git/refs")) { if (fayl) return cvb(422, {}); fayl = agac; sha = 1; return cvb(201, {}); }
    if (m === "PUT") {
      const b = JSON.parse(o.body);
      if (yarishVer > 0) { yarishVer--; fayl = JSON.stringify({ v: 1, items: [{ id: "zzz", run: "R9", t: Math.floor(Date.now() / 1000), title: "Başqa iş", ad: [], b: [], i: [], z: [], y: [] }] }); sha++; }
      if (b.sha !== `s${sha}`) return cvb(409, {});
      fayl = Buffer.from(b.content, "base64").toString("utf8"); sha++; return cvb(200, {});
    }
    return cvb(500, {});
  };
  const now = Date.now(), env = { GITHUB_TOKEN: "x", GITHUB_REPOSITORY: "o/r" }, log = () => {};
  const A = { id: "a1", title: "Bakıda yol çökdü, avtomobil çuxura düşdü", text: "" };
  const B = { id: "b2", title: "Bakıda yolun çökməsi nəticəsində sürücü avtomobili ilə çuxura düşüb", text: "" };
  const C = { id: "c3", title: "Fövqəladə Hallar Nazirliyi Qəbələdə yanğını söndürüb", text: "" };
  const r1 = await K.tut(A, { env, f, now, log, run: "R1" });
  assert.equal(r1.ok, true);
  assert.equal(JSON.parse(fayl).items.length, 1);
  const r2 = await K.tut(B, { env, f, now: now + 5000, log, run: "R2" });
  assert.equal(r2.ok, false, "başqa işdən oxşar başlıq");
  assert.match(r2.sebeb, /paralel iş/);
  assert.equal((await K.tut(A, { env, f, now: now + 6000, log, run: "R2" })).ok, false, "eyni nömrə başqa işdə");
  assert.equal((await K.tut(A, { env, f, now: now + 7000, log, run: "R1" })).ok, true, "eyni iş təkrar çağırsa problem yox");
  assert.equal((await K.tut(C, { env, f, now: now + 8000, log, run: "R2" })).ok, true, "fərqli hadisə");
  assert.equal((await K.tut({ ...B, id: "b3", sahibId: "9" }, { env, f, now: now + 9000, log, run: "R3" })).ok, true, "sahibin elementi bloklanmır");
  assert.equal((await K.tut({ ...B, id: "b3", sahibId: "9" }, { env, f, now: now + 10000, log, run: "R4" })).ok, false, "eyni video iki paralel işdə getmir");
  assert.equal((await K.tut(C, { env: { ...env, VIDEO_XEBER_CANLI: "1" }, f: async () => { throw Error("offline"); }, now, log })).ok, false);
  // Yarış: oxuduqdan sonra başqa iş yazır → PUT 409 → fayl yenidən oxunur və qalibin yazısı yoxlanır.
  fayl = null; sha = 0;
  await K.tut({ id: "s0", title: "Tamam başqa xəbər: Şuşada konsert keçiriləcək", text: "" }, { env, f, now, log, run: "R0" });
  yarishVer = 1;
  const D = { id: "d4", title: "Zərdabda toqquşma: iki nəfər xəsarət alıb", text: "" };
  const rd = await K.tut(D, { env, f, now: now + 1000, log, run: "R1" });
  assert.equal(rd.ok, true);
  assert.deepEqual(JSON.parse(fayl).items.map(o => o.id).sort(), ["d4", "zzz"], "qalibin yazısı itmir, bizimki əlavə olunur");
  // GitHub əlçatmazdırsa paylaşım dayanmır.
  const bad = async () => { throw new Error("şəbəkə"); };
  assert.deepEqual(await K.tut(A, { env, f: bad, now, log, run: "R1" }), { ok: true, kilidsiz: true });
  // VIDEO_KILID=0 — söndürülüb.
  assert.deepEqual(await K.tut(A, { env: { ...env, VIDEO_KILID: "0" }, f: bad, now, log, run: "R1" }), { ok: true });
});

test("paylas: kilid itirilibsə heç bir şəbəkəyə getmir və «blok» qaytarır (YouTube/TikTok da dayanır)", async () => {
  const fs = require("node:fs"), os = require("node:os"), path = require("node:path");
  const V = require("../.github/scripts/sosial-video.cjs");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "kilid-"));
  const now = Date.now();
  fs.writeFileSync(path.join(dir, "xeber.json"), JSON.stringify({ id: "b2", title: "Bakıda yolun çökməsi nəticəsində sürücü avtomobili ilə çuxura düşüb", text: "" }));
  fs.writeFileSync(path.join(dir, "video.mp4"), Buffer.alloc(10));
  fs.writeFileSync(path.join(dir, "video.json"), JSON.stringify({ menbeVideo: true, klip: 1, goruntu: "Telegram" }));
  const cvb = (st, b) => ({ status: st, ok: st < 300, json: async () => b, text: async () => JSON.stringify(b) });
  const kilid = { v: 1, items: [{ id: "a1", run: "R1", t: Math.floor(now / 1000) - 30, title: "Bakıda yol çökdü, avtomobil çuxura düşdü" }] };
  let cagri = [];
  const f = async (url, o = {}) => {
    cagri.push(String(url));
    if (String(url).includes("/contents/kilid.json")) return cvb(200, { content: Buffer.from(JSON.stringify(kilid)).toString("base64"), sha: "s1" });
    return cvb(404, {});
  };
  const env = { VIDEO_BLOK: "1", VIDEO_PAYLAS: "1", GITHUB_TOKEN: "x", GITHUB_REPOSITORY: "o/r", GITHUB_RUN_ID: "R2", VIDEO_SILINIB: "0", FB_PAGE_TOKEN: "t", FB_PAGE_ID: "1" };
  const res = await V.paylas({ dir, env, now, state: { v: {}, skip: {} }, fetch: f, log: () => {}, blokOxu: async () => null });
  assert.match(res.blok, /^kilid: paralel iş/);
  assert.deepEqual(res.posted, []);
  assert.ok(cagri.every(u => /contents\/kilid\.json/.test(u) || /dayan/.test(u)), "yalnız kilid oxunub, şəbəkə yükləməsi yoxdur: " + cagri.join(" "));
});

test("təcili yol saatın həddini («saatın 4 yeri dolub») keçir; tecili çıxışı yaddaşdakı seçimdən yazılır", () => {
  const sv = fs.readFileSync(".github/scripts/sosial-video.cjs", "utf8");
  const sec = sv.slice(sv.indexOf("async function sec({"), sv.indexOf("\nasync function", sv.indexOf("async function sec({") + 20));
  const iT = sec.indexOf("const tx = await teciliSec("), iD = sec.indexOf("dustur(state, now, env)");
  assert.ok(iT > 0 && iD > 0 && iT < iD, "teciliSec düsturdan (saat həddi) əvvəl çağırılır");
  const ts = sv.slice(sv.indexOf("async function teciliSec("), sv.indexOf("async function kanalSec("));
  assert.doesNotMatch(ts, /dustur/, "təcili seçim saat həddinə baxmır");
  assert.match(sv, /if \(x\.tecili \|\| j\.tecili\) output\("tecili", "1"\);/);
  assert.doesNotMatch(sv, /\} catch \{\}\n\s*\}\n\s*\/\/ Pəncərə jurnalı/);
});

test("klip həddi 8,0 s: 8,1 s klip keçir, montaj planı videonu ≥ 8 s edir", () => {
  const M = require("../.github/scripts/video-menbe.cjs"), VX = require("../.github/scripts/video-xeber.cjs");
  assert.equal(M.ERKEN_MIN_S, 8);
  assert.equal(M.erkenRedd("x.mp4", { env: {}, deps: { izTap: () => null, muddet: () => "8.1" } }), "");
  assert.match(M.erkenRedd("x.mp4", { env: {}, deps: { izTap: () => null, muddet: () => "7.9" } }), /^klip 7\.9 s — videonun ən azı 8 s-i olmalıdır/);
  const p = VX.prepare(JSON.parse(fs.readFileSync("tests/fixtures/video-xeber.json", "utf8")), { cats: [], footage: true });
  for (const d of [8.0, 8.1, 8.2]) assert.ok(VX.timeline({ ...p, klip_s: d - 0.25 }, null).duration >= VX.MIN_S, `klip ${d}`);
});
