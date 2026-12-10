// Sahibin şikayəti (2026-12-07 15:20 UTC): «saatlardır normal video getmir hesablara» — 11:47-dən 14:39-a qədər heç bir video getmədi.
// Jurnallardan (sosial-video.yml) iki səbəb bu testlərə çevrilib:
//  1. Getməyən seçim fasiləni tuturdu: _last seçim anında yazılır; iş 47819943033 12:58-də kanal klipini seçdi (204 s, rədd), 12:59-da
//     «saxlandı» nəticəsi birləşdi, amma 47820594691 yenə 12 dəqiqə «son video 2 dəq əvvəl» gözlədi; eyni 47825675829 → 47833963728.
//  2. Instagram Business Discovery Meta tətbiqinin saatlıq həddini (#4) yeyirdi: IG_USER_ID qoyulmayıb — hər ~45 s-lik dövrədə hesabın
//     nömrəsi soruşulurdu, #4-dən sonra ~45 s sonra yenə oxunurdu (13:54–14:02: 6 dəfə #4). Həddi paylaşım da işlədir.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs"), os = require("os"), path = require("path");

const K = require("../.github/scripts/video-kanal.cjs");
const SV = require("../.github/scripts/sosial-video.cjs");
const root = path.resolve(__dirname, "..");
const app = require("../.github/scripts/topics.cjs").loadApp(root);
const policy = a => app.policyViolation(a);
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), "bosluq-"));

// 2026-12-07 13:00 UTC — Bakı 17:00 (video pəncərəsinin içində).
const NOW = Date.parse("2026-12-07T13:00:00Z"), T = NOW / 1000;

test("fasilə: a pick that ended without a post (montage or last gate) no longer holds the gap — it counts from the last video that went (run 47819943033 → 47820594691, 7.12)", () => {
  const opt = SV.options({});
  // 12:10-da video getdi; 12:58-də seçilən kanal klipi (204 s) montajda düşdü.
  const base = () => ({ ...SV.readState("/yoxdur", NOW), _last: T - 120, v: { kecen: T - 50 * 60, dusen: T - 120 },
    pn: { [T - 48 * 60]: { n: ["instagram", "facebook"], tur: "kanal", sc: T - 50 * 60 } } });
  // Nəticə hələ yoxdur (montaj gedir) — əvvəlki kimi fasilə.
  let s = base();
  assert.match(SV.due(s, NOW, opt), /^son video 2 dəq əvvəl, növbəti \d+ dəq sonra/);
  assert.equal(SV.sonVideo(s), T - 120);
  // «Saxlanan namizəd» nəticəsi birləşib: n boş, sc — seçim anı. Fasilə 12:10-dakı videodan sayılır — keçib.
  s = base(); s.pn[T - 60] = { n: [], tur: "kanal", s: "seçildi, son qapıda saxlandı — Ana məhkəmə qərarına baxmayaraq", sc: T - 118 };
  assert.equal(SV.sonVideo(s), T - 50 * 60);
  assert.equal(SV.due(s, NOW, opt), "");
  // Əvvəlki video da təzədirsə fasilə ondan qalır.
  s = base(); s.pn = { [T - 5 * 60]: { n: ["instagram"], tur: "xeber", sc: T - 6 * 60 }, [T - 60]: { n: [], tur: "kanal", sc: T - 118 } };
  assert.match(SV.due(s, NOW, opt), /^son video 6 dəq əvvəl/);
  // Paylaşım alınmayan video (şəbəkə xətası x) öz qaydasındadır — sığorta və təkrar: fasilə qalır. Gedən video — fasilə qalır.
  s = base(); s.pn[T - 60] = { n: [], tur: "kanal", x: ["instagram"], sc: T - 118 };
  assert.match(SV.due(s, NOW, opt), /^son video 2 dəq əvvəl/);
  s = base(); s.pn[T - 60] = { n: ["instagram"], tur: "kanal", sc: T - 118 };
  assert.match(SV.due(s, NOW, opt), /^son video 2 dəq əvvəl/);
  // Seçimsiz dövrənin yazısı (sc yoxdur) və hava videosu fasiləni dəyişmir.
  s = base(); s.pn[T - 60] = { n: [], s: "uyğun xəbər yoxdur" };
  assert.match(SV.due(s, NOW, opt), /^son video 2 dəq əvvəl/);
  s = base(); s.pn = { [T - 4 * 60]: { n: ["instagram"], tur: "hava", sc: T - 5 * 60 }, [T - 60]: { n: [], tur: "kanal", sc: T - 118 } };
  assert.equal(SV.sonVideo(s), 0);
  // Gündəlik hədd dəyişmir: v-də düşən seçim də sayılır (əvvəlki kimi).
  s = base(); s.pn[T - 60] = { n: [], tur: "kanal", sc: T - 118 }; s.v = Object.fromEntries(Array.from({ length: opt.perDay }, (_, i) => [`v${i}`, T - 3600 - i]));
  assert.match(SV.due(s, NOW, opt), /^24 saatda/);
});

test("fasilə: a pick held by a tool error (Gemini 503, listening model) writes its result too, so the gap and the hour count do not wait for it (run 47825675829)", () => {
  const dir = tmp();
  fs.writeFileSync(path.join(dir, "xeber.json"), JSON.stringify({ id: "abcdef0123456789", tur: "kanal", title: "Bəxtiyar Dalidən şikayətçi olan şəxs", secildi: T - 118 }));
  const y = SV.secimNeticesi(dir, NOW);
  assert.deepEqual({ n: y.n, tur: y.tur, sc: y.sc }, { n: [], tur: "kanal", sc: T - 118 });
  assert.match(y.s, /yoxlama aləti işləmədi/);
  const s = { ...SV.readState("/yoxdur", NOW), _last: T - 120, pn: { [T - 48 * 60]: { n: ["instagram"], tur: "xeber", sc: T - 50 * 60 }, [T - 60]: y } };
  assert.equal(SV.due(s, NOW, SV.options({})), "");
  // Saatın sayı: seçilib nəticəsi gözlənən video (sn) nəticə yazılandan sonra yer tutmur.
  s.sn = { [T - 118]: { tur: "kanal", az: 1 } };
  assert.equal(SV.saatBolgu(s, NOW, {}).cem, 1, "yalnız gedən video");
  // Hava videosu, seçim anı olmayan və oxunmayan xeber.json — yazı yoxdur.
  fs.writeFileSync(path.join(dir, "xeber.json"), JSON.stringify({ id: "x", tur: "hava", secildi: T }));
  assert.equal(SV.secimNeticesi(dir, NOW), null);
  fs.writeFileSync(path.join(dir, "xeber.json"), JSON.stringify({ id: "x", tur: "kanal" }));
  assert.equal(SV.secimNeticesi(dir, NOW), null);
  assert.equal(SV.secimNeticesi(path.join(dir, "yoxdur"), NOW), null);
  // saxla addımı nəticəni yazır (iş axınında «Saxlanan namizəd» addımı).
  const src = fs.readFileSync(path.join(root, ".github/scripts/sosial-video.cjs"), "utf8");
  assert.match(src, /const y = secimNeticesi\(a1, now\);\s*\n\s*if \(y\) \{ \(state\.pn \|\|= \{\}\)\[Math\.floor\(now \/ 1000\)\] = y; writeState\(stateFile, state\)/);
});

// --- Meta #4 -----------------------------------------------------------------------------------------------------------------------
function cfgFile() {
  const base = JSON.parse(fs.readFileSync(path.join(root, ".github/video-kanal.json"), "utf8"));
  const j = { ...base, telegram: [], instagram: [{ ad: "Baku.ws", hesab: "baku.ws_official", fayl: true, yoxlama: "sınaq" }, { ad: "Oxu.az", hesab: "oxuaz", fayl: true, yoxlama: "sınaq" }] };
  const f = path.join(tmp(), "video-kanal.json");
  fs.writeFileSync(f, JSON.stringify(j));
  return f;
}
const ENV = { GEMINI_API_KEY: "g", TELEGRAM_VIDEO: "0", FB_PAGE_TOKEN: "EAAsinaqTOKEN1234567890", FB_PAGE_ID: "1470" };
const qadagan = async u => { throw new Error(`şəbəkə çağırılmamalı: ${u}`); };
async function dovre(state, now, igMedia, seen) {
  const logs = [];
  await K.hazirla({ now, state, env: ENV, fetch: qadagan, policy, dir: tmp(), log: s => logs.push(s), file: seen.file,
    deps: { igHesab: async () => { seen.hesab++; return "17841"; }, igMedia: async (h, a) => { seen.ig.push(h); return igMedia(h, a); } } });
  return logs;
}

test("Meta #4: after the limit answer Instagram accounts are not read for 20 minutes (the app limit is shared with posting) — before, the next ~45 s cycle asked again", async () => {
  const seen = { file: cfgFile(), hesab: 0, ig: [] }, state = SV.readState("/yoxdur", NOW);
  let logs = await dovre(state, NOW, () => ({ error: "Application request limit reached (#4)", limit: true }), seen);
  assert.deepEqual(seen.ig, ["baku.ws_official"], "həddən sonra o dövrədə ikinci hesab oxunmur");
  assert.deepEqual(state.hu, { t: T, p: 100 });
  assert.ok(logs.some(s => /oxunmadı — Application request limit reached \(#4\); Meta həddi — Instagram hesabları 20 dəq oxunmur, paylaşım qorunur/.test(s)), logs.join(" | "));
  // 45 s sonra: @oxuaz hələ oxunmayıb (vaxtıdır), amma Meta-ya heç bir sorğu (hesabın nömrəsi də) getmir.
  seen.ig = []; seen.hesab = 0;
  logs = await dovre(state, NOW + 45e3, () => ({ media: [] }), seen);
  assert.deepEqual([seen.ig, seen.hesab], [[], 0]);
  assert.ok(logs.some(s => /kanal videosu: Meta istifadəsi həddə çatıb \(hədd 75%\) — Instagram hesabları 20 dəq oxunmur/.test(s)), logs.join(" | "));
  // 21 dəqiqə sonra yenə oxunur.
  logs = await dovre(state, NOW + 21 * 60e3, () => ({ media: [], yuk: 12 }), seen);
  assert.deepEqual(seen.ig, ["baku.ws_official", "oxuaz"]);
  assert.deepEqual(state.hu, { t: T + 21 * 60, p: 12 });
});

test("Meta #4: x-app-usage at 75% stops the reads (same budget as the account videos, video-hesab.cjs); no Meta request at all when every account was read within INSTAGRAM_OXU_S", async () => {
  const seen = { file: cfgFile(), hesab: 0, ig: [] }, state = SV.readState("/yoxdur", NOW);
  await dovre(state, NOW, () => ({ media: [], yuk: 80 }), seen);
  assert.deepEqual(seen.ig, ["baku.ws_official"]);
  assert.deepEqual(state.hu, { t: T, p: 80 });
  assert.equal(K.metaYuk(state, NOW + 60e3).startsWith("Meta istifadəsi 80% (hədd 75%)"), true);
  assert.equal(K.metaYuk(state, NOW + 21 * 60e3), "");
  // Hesab videosu (video-hesab.cjs) eyni state.hu-nu oxuyur və #4-də onu yazır.
  const H = fs.readFileSync(path.join(root, ".github/scripts/video-hesab.cjs"), "utf8");
  assert.match(H, /if \(r\.limit\) \{ state\.hu = \{ t: sec, p: 100 \}; break; \}/);
  assert.equal(K.YUK_HEDD, 75); assert.equal(K.YUK_DEQ, 20);
  // Hər iki hesab 60 s əvvəl oxunub (INSTAGRAM_OXU_S 150): hesabın nömrəsi də soruşulmur.
  const s2 = SV.readState("/yoxdur", NOW), seen2 = { file: seen.file, hesab: 0, ig: [] };
  s2.km = { "ig:baku.ws_official": T - 60, "ig:oxuaz": T - 60 };
  await dovre(s2, NOW, () => ({ media: [] }), seen2);
  assert.deepEqual([seen2.ig, seen2.hesab], [[], 0]);
});

test("Meta #4: our Instagram account number is asked once per process (IG_USER_ID is not set — it was ~80 requests an hour), and igMedia reads x-app-usage", async () => {
  let n = 0;
  const f = async () => { n++; return { ok: true, json: async () => ({ instagram_business_account: { id: "17841499" } }) }; };
  const env = { FB_PAGE_ID: "memo-1", FB_PAGE_TOKEN: "t" };
  assert.equal(await K.igHesab(env, f), "17841499");
  assert.equal(await K.igHesab(env, f), "17841499");
  assert.equal(n, 1);
  // Tapılmayan nömrə yadda qalmır (növbəti dövrə yenə soruşur).
  let m = 0;
  const bos = async () => { m++; return { ok: true, json: async () => ({}) }; };
  assert.equal(await K.igHesab({ FB_PAGE_ID: "memo-2", FB_PAGE_TOKEN: "t" }, bos), "");
  assert.equal(await K.igHesab({ FB_PAGE_ID: "memo-2", FB_PAGE_TOKEN: "t" }, bos), "");
  assert.equal(m, 2);
  const hdr = v => ({ get: k => (k === "x-app-usage" ? v : null) });
  const ok = await K.igMedia("oxuaz", { ig: "1", env: { FB_PAGE_TOKEN: "t" }, fetch: async () => ({ headers: hdr('{"call_count":72,"total_cputime":5,"total_time":9}'), json: async () => ({ business_discovery: { media: { data: [{ id: "1" }] } } }) }) });
  assert.deepEqual(ok, { media: [{ id: "1" }], yuk: 72 });
  const lim = await K.igMedia("oxuaz", { ig: "1", env: { FB_PAGE_TOKEN: "t" }, fetch: async () => ({ headers: hdr(null), json: async () => ({ error: { message: "Application request limit reached", code: 4 } }) }) });
  assert.deepEqual(lim, { error: "Application request limit reached (#4)", limit: true, yuk: 0 });
});

// Koordinator (2026-12-07): IG_USER_ID Variables-da yoxdur, nömrə məlum deyil. igHesab tapdığı nömrəni state-də 24 saat saxlayır
// (işlər arasında yenidən soruşulmur) və jurnala bir dəfə açıq yazır; token jurnala düşmür.
test("Meta #4: our Instagram account number is kept in the state for 24 h across jobs and logged once in the open (not the token)", async () => {
  const TOKEN = "EAAsinaqTOKEN-gizli-999";
  let n = 0;
  const f = async () => { n++; return { ok: true, json: async () => ({ instagram_business_account: { id: "17841400123" } }) }; };
  const env = { FB_PAGE_ID: "keş-1", FB_PAGE_TOKEN: TOKEN }, log = [], st = SV.readState("/yoxdur", NOW);
  assert.equal(await K.igHesab(env, f, { state: st, now: NOW, log: m => log.push(m) }), "17841400123");
  assert.deepEqual(st.ig, { p: "keş-1", id: "17841400123", t: T });
  assert.deepEqual(log, ["instagram: bizim hesabın nömrəsi 17841400123 — IG_USER_ID Variables-a yazıla bilər"]);
  assert.ok(!log.join(" ").includes(TOKEN), "token jurnala düşmür");
  // Növbəti iş (yeni proses — yaddaşdakı keş boşdur): state saxlanıb oxunur, Meta-ya sorğu yoxdur, jurnal təkrarlanmır.
  const dir = tmp(), file = path.join(dir, "st.json");
  fs.writeFileSync(file, JSON.stringify(st));
  K.IG_HESAB.clear();
  const s2 = SV.readState(file, NOW + 3600e3), log2 = [];
  assert.equal(await K.igHesab(env, f, { state: s2, now: NOW + 3600e3, log: m => log2.push(m) }), "17841400123");
  assert.equal(n, 1);
  assert.deepEqual(log2, []);
  // 24 saatdan sonra yenə soruşulur; nömrə dəyişməyibsə jurnal təkrarlanmır.
  K.IG_HESAB.clear();
  const s3 = SV.readState(file, NOW + 25 * 3600e3), log3 = [];
  assert.equal(s3.ig, undefined, "24 saatdan köhnə keş düşür");
  s3.ig = { ...st.ig };
  assert.equal(await K.igHesab(env, f, { state: s3, now: NOW + 25 * 3600e3, log: m => log3.push(m) }), "17841400123");
  assert.equal(n, 2);
  assert.deepEqual(log3, []);
  // Başqa səhifənin (FB_PAGE_ID) keşi işlənmir; IG_USER_ID yazılıbsa heç bir sorğu yoxdur.
  K.IG_HESAB.clear();
  assert.equal(await K.igHesab({ ...env, FB_PAGE_ID: "keş-2" }, f, { state: { ig: { p: "keş-1", id: "17841400123", t: T } }, now: NOW }), "17841400123");
  assert.equal(n, 3);
  assert.equal(await K.igHesab({ ...env, IG_USER_ID: "17841400999" }, qadagan, { state: {}, now: NOW }), "17841400999");
});
