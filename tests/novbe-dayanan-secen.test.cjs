// 2026-12-03 səhəri (koordinator: «Bakı 08:50-dir, bu gün IG-yə hələ video getməyib»):
//   1) seçən iş 47025898539 «Xəbər seç»-də ilişdi, sahib onu dayandırdı; gözləyən 47032071331 keşdə onun vəziyyətini tapmadı və «iki dəfə
//      seçməmək üçün» heç nə etmədi — dayandırılan seçən heç nə paylaşmır (Paylaş seçimin uğurundan asılıdır), gözləyən seçməlidir;
//   2) kvota tempi açar 1-in bitmiş iki lite modelini limitlə 1 000 sayırdı, pay iki açarla 880 idi — açar 2 təzə olsa da dünya/X və hesab
//      videosu gözləyirdi. Hər açar öz lite limitindən çox sayılmır.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs"), os = require("os"), path = require("path");
const GS = require("../.github/scripts/gemini-say.cjs");
const D = require("../.github/scripts/video-durum.cjs");
const SV = require("../.github/scripts/sosial-video.cjs");

const yeni = () => path.join(fs.mkdtempSync(path.join(os.tmpdir(), "dayanan-")), "gemini.json");
const yaz = (f, d) => { fs.writeFileSync(f, JSON.stringify(d)); GS._sifirla(); };

test("pace with two keys: key 1's spent lite models count once at the key's limit — key 2's fresh quota opens world/X and account videos in the Baku morning", () => {
  const now = Date.parse("2026-12-03T05:00:00Z"), gun = GS.gunOf(now), f = yeni(), t0 = Math.floor(now / 1000) - 3600;
  yaz(f, { gun, n: { "gemini-3.5-flash-lite": 340, "gemini-3.1-flash-lite": 12, "gemini-3.5-flash-lite (açar 2)": 6 }, m: {},
    bitib: { "gemini-3.5-flash-lite": t0, "gemini-3.1-flash-lite": t0 }, limit: { "gemini-3.5-flash-lite": 500, "gemini-3.1-flash-lite": 500 } });
  const iki = SV.kvotaTemp(now, { GEMINI_SAY_FAYL: f, GEMINI_API_KEY_2: "k2" });
  assert.equal(iki.used, 506, "açar 1 — 500 (iki bitmiş model 1 000 yox), açar 2 — 6");
  assert.ok(iki.used < iki.icaze, iki.izah);
  assert.deepEqual([iki.dx, iki.hesab, iki.az], [false, false, false]);
  // Açar 2 də bitəndə — yenə gözləyir.
  yaz(f, { ...JSON.parse(fs.readFileSync(f, "utf8")), bitib: { "gemini-3.5-flash-lite": t0, "gemini-3.1-flash-lite": t0, "gemini-3.5-flash-lite (açar 2)": t0 } });
  const bitdi = SV.kvotaTemp(now, { GEMINI_SAY_FAYL: f, GEMINI_API_KEY_2: "k2" });
  assert.equal(bitdi.used, 1000);
  assert.equal(bitdi.dx, true);
  // İkinci açar yoxdursa — əvvəlki qayda: açar 1 bitib, pay 440 — dünya/X və hesab gözləyir.
  const tek = SV.kvotaTemp(now, { GEMINI_SAY_FAYL: f });
  assert.deepEqual([tek.B, tek.used, tek.dx, tek.hesab], [440, 500, true, true]);
});

test("the picker the waiting run waited for was cancelled or failed in its picking step → it posted nothing, the waiting run picks; a picker that picked keeps the old guard", async () => {
  const isler = { 1: "cancelled", 2: "failure", 3: "success" };
  const f = async url => {
    const m = String(url).match(/runs\/(\d+)\/jobs/);
    if (!m) throw new Error("gözlənilməyən sorğu");
    if (m[1] === "4") return { ok: false, status: 502, json: async () => ({}) };
    return { ok: true, status: 200, headers: { get: () => null }, json: async () => ({ jobs: [{ name: "video (avto)", status: "completed", steps: [{ name: "Xəbər seç", status: "completed", conclusion: isler[m[1]] }, { name: "Seçimi saxla", status: "completed", conclusion: "success" }] }] }) };
  };
  const env = { GITHUB_REPOSITORY: "8ulduz/8ulduz", GH_TOKEN: "t" };
  D._sifirla();
  assert.equal(await D.secenDusdu({ env, fetch: f, secen: "1" }), "cancelled");
  assert.equal(await D.secenDusdu({ env, fetch: f, secen: "2" }), "failure");
  assert.equal(await D.secenDusdu({ env, fetch: f, secen: "3" }), "", "seçib — paylaşa bilər: köhnə qoruyucu qalır");
  assert.equal(await D.secenDusdu({ env, fetch: f, secen: "4" }), "", "sorğu alınmadı — ehtiyatla heç nə etmir");
  // Seçim yolu: vəziyyət uyğun deyilsə əvvəlcə seçənin halına baxır; yalnız düşməyibsə «pozuldu».
  const src = fs.readFileSync(path.join(__dirname, "../.github/scripts/sosial-video.cjs"), "utf8");
  assert.match(src, /const dusdu = canli && secen && String\(state\.sv\?\.run \|\| ""\) !== secen \? await VDR\.secenDusdu\(\{ secen \}\) : "";/);
  assert.match(src, /if \(canli && secen && !dusdu && String\(state\.sv\?\.run \|\| ""\) !== secen\) \{/);
  // Paylaş seçimin uğurundan asılıdır (always() yoxdur) — dayandırılan/düşən seçən paylaşmır.
  const wf = fs.readFileSync(path.join(__dirname, "../.github/workflows/sosial-video.yml"), "utf8");
  const paylas = wf.slice(wf.indexOf("- name: Paylaş\n")).split("\n").find(s => /^\s+if:/.test(s));
  assert.ok(paylas && !/always\(\)|failure\(\)|cancelled\(\)/.test(paylas), paylas);
});
