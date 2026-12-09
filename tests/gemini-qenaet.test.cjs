// Gemini qənaəti (koordinator, 2026-11-30; sahib: «Instagrama çalış 4 video getsin saatda» — gündə 64, pulsuz pay 500/gün). Dəftərə görə
// paylaşılan videoya ~12 sorğu gedirdi. Üç dəyişiklik, qapılar yumşalmır: (1) kadr yoxlaması ilə yad örtük tapması eyni 6 kadrı bir sorğuda
// soruşur; (2) yad örtüyə görə rədd edilən klipin izi qalır — eyni klip başqa mənbədən gələndə Gemini soruşulmur; (3) ehtiyat modelə keçid
// addımın xülasəsində görünür. Şəbəkə və ffmpeg yoxdur: Gemini saxtadır, iz hazır verilir.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs"), os = require("os"), path = require("path");
const M = require("../.github/scripts/video-menbe.cjs");
const VO = require("../.github/scripts/video-ortuk.cjs");
const VS = require("../.github/scripts/video-ssenari.cjs");
const GS = require("../.github/scripts/gemini-say.cjs");
const SV = require("../.github/scripts/sosial-video.cjs");

// Saxta Gemini: hər generateContent sorğusunun mətni `asked`-ə düşür, cavab — verilən JSON.
const net = (json, asked = []) => async (url, o) => {
  if (/models\?pageSize/.test(url)) return { ok: true, json: async () => ({ models: [{ name: "models/gemini-3.5-flash-lite", supportedGenerationMethods: ["generateContent"] }] }) };
  asked.push(JSON.parse(o.body).contents[0].parts[0].text);
  return { ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text: JSON.stringify(json) }] } }] }) };
};
const klip = (ad = "klip-menbe.mp4", icerik = "video") => { const d = fs.mkdtempSync(path.join(os.tmpdir(), "qenaet-")); fs.writeFileSync(path.join(d, ad), icerik); return d; };
const KADR_TEMIZ = { qan: false, meyit: false, cilpaq: false, usaq: false, uygunsuz: false, sebeb: "" };
const LOQO = { tip: "loqo", x0: 0.04, y0: 0.4, x1: 0.2, y1: 0.48, hereketli: false, yazi: "REPORT.AZ" };
const env0 = { GEMINI_API_KEY: "g", VIDEO_GEMINI_WAIT_MS: "0" };

test("qənaət: the frame check asks the overlay question in the same request; the overlay search then takes the answer and sends nothing", async () => {
  const dir = klip(), file = path.join(dir, "klip-menbe.mp4"), asked = [];
  const r = await M.kadrYoxla({ title: "Sumqayıtda avtobus yanıb", text: "Avtobus yanıb.", menbeVideo: { file: "klip-menbe.mp4" } },
    { dir, env: env0, fetch: net({ ...KADR_TEMIZ, ortukler: [LOQO], uzler: [] }, asked), log: () => {}, deps: { kadrlar: () => [Buffer.from("jpg")] } });
  assert.deepEqual(r, { ok: true });
  assert.equal(asked.length, 1);
  assert.match(asked[0], /media qaydası/, "kadr yoxlamasının tapşırığı yerindədir");
  assert.match(asked[0], /ƏLAVƏ TAPŞIRIQ \(eyni kadrlarda; yuxarıdakı yoxlamanın sahələri dəyişmir/);
  assert.ok(asked[0].includes(VO.ORTUK_TAPSIRIQ) && asked[0].includes(VO.ORTUK_JSON), "tapmanın tapşırığı sözbəsöz");
  // Tapma: sorğu yoxdur — kadrSor çağırılsa test düşür.
  const t = await VO.tap(file, { env: env0, deps: { statik: () => ({ qutular: [] }), kadrSor: async () => { throw new Error("ikinci sorğu getməməlidir"); } } });
  assert.equal(t.qutular.length, 1);
  assert.equal(t.qutular[0].yazi, "REPORT.AZ");
  assert.deepEqual(t.uzler, []);
  assert.match(t.yol, /^gemini \(kadr yoxlaması ilə bir sorğuda\)\+statik$/);
});

test("qənaət: the joint answer counts only for the same file — a changed file, a missing field or VIDEO_BIRGE=0 send the separate overlay request as before", async () => {
  const dir = klip(), file = path.join(dir, "klip-menbe.mp4"), x = { title: "b", text: "t", menbeVideo: { file: "klip-menbe.mp4" } };
  const deps = { kadrlar: () => [Buffer.from("jpg")] };
  let ayri = 0;
  const tapDeps = { statik: () => ({ qutular: [] }), kadrlar: () => [Buffer.from("jpg")], kadrSor: async () => { ayri++; return { j: { ortukler: [], uzler: [] } }; } };
  // Model əlavə sahəni buraxdı.
  await M.kadrYoxla(x, { dir, env: env0, fetch: net(KADR_TEMIZ), log: () => {}, deps });
  await VO.tap(file, { env: env0, deps: tapDeps });
  assert.equal(ayri, 1, "sahə yoxdur — ayrıca tapma");
  // Birgə cavab var, amma fayl dəyişib (növbəti namizəd eyni adla yükləndi).
  await M.kadrYoxla(x, { dir, env: env0, fetch: net({ ...KADR_TEMIZ, ortukler: [LOQO], uzler: [] }), log: () => {}, deps });
  fs.writeFileSync(file, "başqa klip, başqa ölçü");
  await VO.tap(file, { env: env0, deps: tapDeps });
  assert.equal(ayri, 2, "fayl dəyişib — ayrıca tapma");
  // Söndürülüb: sorğuda əlavə tapşırıq yoxdur.
  const asked = [];
  await M.kadrYoxla(x, { dir, env: { ...env0, VIDEO_BIRGE: "0" }, fetch: net({ ...KADR_TEMIZ, ortukler: [LOQO] }, asked), log: () => {}, deps });
  assert.doesNotMatch(asked[0], /ƏLAVƏ TAPŞIRIQ/);
  await VO.tap(file, { env: { ...env0, VIDEO_BIRGE: "0" }, deps: tapDeps });
  assert.equal(ayri, 3);
});

test("qənaət: the frame verdict is unchanged by the joint question — blood, a child's face, a wrong event still stop the clip", async () => {
  const x = { title: "b", text: "t", menbeVideo: { file: "klip-menbe.mp4" } }, deps = { kadrlar: () => [Buffer.from("jpg")] };
  for (const [k, re] of [["qan", /qan|meyit/i], ["usaq", /azyaşlı/i], ["uygunsuz", /başlığın dediyini göstərmir/]]) {
    const dir = klip();
    const r = await M.kadrYoxla(x, { dir, env: env0, fetch: net({ ...KADR_TEMIZ, [k]: true, sebeb: "s", ortukler: [], uzler: [] }), log: () => {}, deps });
    assert.match(r.dayan || "", re, `${k}: ${JSON.stringify(r)}`);
  }
});

test("qənaət: a clip rejected for an overlay leaves a fingerprint; the same clip from another source is stopped without Gemini — only rejects are kept, nothing is let through", () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "iz-")), env = { VIDEO_IZ_FAYL: path.join(d, "klip-iz.json") }, now = Date.parse("2026-11-30T10:00:00Z");
  const iz = { d: 24.1, h: ["f0f0f0f0f0f0f0f0", "0123456789abcdef", "ffff0000ffff0000"] };
  VO.izYaz("a.mp4", "montajdan əvvəl: təmizlənmiş kadrda yad örtük qalıb: «REPORT.AZ»", { env, now, iz });
  // Eyni klip yenidən kodlaşdırılıb (bir neçə bit fərq), uzunluğu 0,3 s fərqli — tapılır.
  const yaxin = { d: 24.4, h: ["f0f0f0f0f0f0f0f1", "0123456789abcdee", "ffff0000ffff0001"] };
  const t = VO.izTap("b.mp4", { env, now: now + 3600e3, iz: yaxin });
  assert.ok(t && /REPORT\.AZ/.test(t.sebeb) && t.mesafe <= VO.IZ_HEDD, JSON.stringify(t));
  // Başqa klip (çox bit fərqli) və ya başqa uzunluq — tapılmır.
  assert.equal(VO.izTap("c.mp4", { env, now, iz: { d: 24.1, h: ["0f0f0f0f0f0f0f0f", "fedcba9876543210", "0000ffff0000ffff"] } }), null);
  assert.equal(VO.izTap("c.mp4", { env, now, iz: { ...iz, d: 30 } }), null);
  // IZ_GUN gündən sonra unudulur; fayl verilməyibsə (testlər, PR nümunəsi) iz yoxdur.
  assert.equal(VO.izTap("b.mp4", { env, now: now + (VO.IZ_GUN + 0.1) * 86400e3, iz }), null);
  assert.equal(VO.izTap("b.mp4", { env: {}, now, iz }), null);
  assert.equal(VO.izYaz("a.mp4", "s", { env: {}, now, iz }), null);
  assert.equal(VO.izTap("b.mp4", { env: { ...env, VIDEO_IZ: "0" }, now, iz }), null);
  assert.equal(VO.izMesafe(iz, iz), 0);
});

test("qənaət: the frame check stops a clip whose fingerprint was rejected before — no Gemini request", async () => {
  const asked = [], dir = klip();
  const r = await M.kadrYoxla({ title: "b", text: "t", menbeVideo: { file: "klip-menbe.mp4" } },
    { dir, env: env0, fetch: net(KADR_TEMIZ, asked), log: () => {}, deps: { kadrlar: () => [Buffer.from("jpg")], izTap: () => ({ sebeb: "loqo «REPORT.AZ» qalıb", mesafe: 2.3 }) } });
  assert.match(r.dayan, /^eyni klip əvvəl rədd edilib \(loqo «REPORT\.AZ» qalıb; iz fərqi 2\.3 bit\) — Gemini soruşulmadı$/);
  assert.equal(asked.length, 0);
  const vk = fs.readFileSync(path.join(__dirname, "..", ".github", "scripts", "video-kanal.cjs"), "utf8"), vd = fs.readFileSync(path.join(__dirname, "..", ".github", "scripts", "video-dunya.cjs"), "utf8");
  for (const s of [vk, vd]) {
    assert.match(s, /iz = M\.izRedd\(file, \{ env, deps \}\);\n  if \(iz\) return \{ dayan: iz \};/, "kanal və X kadr yoxlaması da izə baxır");
    assert.match(s, /\{ env, fetch: f, log, ortuk: file(, kes: true(, kesId: [^}]*)?)? \}\);/, "kanal və X kadr yoxlaması birgə sorğudadır (2026-12-02-dən cavab keşi ilə)");
  }
});

test("qənaət: in the pick a fingerprinted clip goes to the next candidate without the overlay requests; a new overlay reject writes its fingerprint", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "iz-sec-")), old = process.env.GITHUB_OUTPUT;
  process.env.GITHUB_OUTPUT = path.join(dir, "out.txt");
  try {
    const now = Date.parse("2026-11-30T10:00:00Z"), state = SV.readState("/yoxdur", now);
    const x = id => ({ id: id.padEnd(16, "0"), tur: "hesab", kind: "hesab", title: `Klip ${id}`, text: "Mətn.", menbeVideo: { file: "klip-menbe.mp4", kredit: "@a (Instagram)" } });
    const verilen = [x("a1"), x("b2"), x("c3")];
    const hesab = async ({ dir: d }) => { const v = verilen.shift(); if (!v) return null; fs.writeFileSync(path.join(d, "klip-menbe.mp4"), v.id); return v; };
    let tap = 0;
    const yazilan = [];
    const tapFn = async () => { tap++; return tap === 1 ? { redd: "loqo kadrın mərkəzindədir (8%)", qutular: [] } : { sil: [], qutular: [], yol: "gemini+statik", ms: 900, uzler: [] }; };
    const logs = [];
    const args = { articles: [], env: { VIDEO_ACAR: "1", VIDEO_TUR: "hesab", VIDEO_ON_YOXLA: "0" }, now, state, dir, log: s => logs.push(s), hesab, dunya: async () => null, maraqli: async () => null };
    // b2 — əvvəl rədd edilmiş klipin izi.
    const izTap = file => (fs.readFileSync(file, "utf8") === x("b2").id ? { sebeb: "su nişanı qalıb", mesafe: 1.5 } : null);
    const got = await SV.ortukluSec(args, { log: s => logs.push(s), tapFn, izTap, izYaz: (f, s) => yazilan.push(s), olcuFn: () => ({ w: 720, h: 1280, dur: 20 }) });
    assert.equal(got?.id, x("c3").id, logs.join("\n"));
    assert.equal(tap, 2, "b2 üçün tapma sorğusu getmədi");
    assert.deepEqual(yazilan, ["loqo kadrın mərkəzindədir (8%)"], "yalnız yeni rədd iz yazır");
    assert.ok(logs.some(s => /klip götürülmür \(eyni klip əvvəl rədd edilib \(su nişanı qalıb; iz fərqi 1\.5 bit\) — Gemini soruşulmadı\)/.test(s)), logs.join("\n"));
  } finally { if (old === undefined) delete process.env.GITHUB_OUTPUT; else process.env.GITHUB_OUTPUT = old; }
});

test("qənaət: a switch to the fallback model shows in the step summary; skipping the exhausted flash models (an ordinary day) is not a fallback", async () => {
  GS._sifirla();
  const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "eh-")), "gemini.json"), env = { ...env0, GEMINI_SAY_FAYL: f };
  const modeller = ["gemini-3.8-flash", "gemini-3.5-flash-lite", "gemini-3.1-flash-lite"];
  const gunluk = { status: 429, body: { error: { details: [{ violations: [{ quotaId: "GenerateRequestsPerDayPerProjectPerModel-FreeTier", quotaValue: "500" }] }] } } };
  const tamam = { status: 200, body: { candidates: [{ content: { parts: [{ text: "{}" }] } }] } };
  const netM = cavab => async url => {
    if (/models\?pageSize/.test(url)) return { ok: true, json: async () => ({ models: modeller.map(n => ({ name: `models/${n}`, supportedGenerationMethods: ["generateContent"] })) }) };
    const r = cavab(String(url).match(/models\/([^:]+):/)[1]);
    return { ok: r.status === 200, status: r.status, json: async () => r.body };
  };
  const logs = [];
  // Adi gün: flash-ın payı bitib, lite cavab verir — ehtiyat deyil.
  await VS.gemini("a", "g", netM(m => (/lite/.test(m) ? tamam : gunluk)), s => logs.push(s), env);
  assert.doesNotMatch(GS.xulase(env), /EHTİYAT/);
  assert.ok(logs.includes("video: ssenari modeli gemini-3.5-flash-lite"), logs.join("\n"));
  // Əsas lite-ın da payı bitdi: 3.1-flash-lite cavab verir — jurnalda və xülasədə görünür.
  await VS.gemini("b", "g", netM(m => (m === "gemini-3.1-flash-lite" ? tamam : gunluk)), s => logs.push(s), env);
  assert.ok(logs.some(s => /^video: ssenari modeli gemini-3\.1-flash-lite \(ehtiyat: gemini-3\.5-flash-lite: 429 günlük limit 500\)$/.test(s)), logs.join("\n"));
  assert.match(GS.xulase(env), /; EHTİYAT MODEL: gemini-3\.1-flash-lite 1 \(əsas cavab vermədi: gemini-3\.5-flash-lite: 429 günlük limit 500\); kvota günü/);
});

// Erkən, Gemini-siz rədd (koordinator, 2026-11-30: ≤ 7 sorğu/video; #500-dən sonra canlı 7,25): əvvəl rədd edilmiş eyni klip və qısa klip
// mətn (ssenari, dil düzəlişi) yazılmadan ötürülür. Qayda montajdan əvvəlkinin (ortukluSec) eynisidir — yalnız tez işə düşür.
test("qənaət: a fingerprinted or short clip is dropped before any text is written — no Gemini request", async () => {
  const izTap = () => ({ sebeb: "loqo kadrın mərkəzindədir (4%)", mesafe: 0 });
  assert.match(M.erkenRedd("x.mp4", { env: {}, deps: { izTap, muddet: () => "20" } }), /eyni klip əvvəl rədd edilib \(loqo kadrın mərkəzindədir \(4%\); iz fərqi 0 bit\) — Gemini soruşulmadı/);
  assert.match(M.erkenRedd("x.mp4", { env: {}, deps: { izTap: () => null, muddet: () => "7.9" } }), /^klip 7\.9 s — videonun ən azı 8 s-i olmalıdır/);
  assert.equal(M.erkenRedd("x.mp4", { env: {}, deps: { izTap: () => null, muddet: () => "12.4" } }), "");
  assert.equal(M.erkenRedd("x.mp4", { env: {}, deps: { izTap: () => null, muddet: () => { throw new Error("ffprobe yoxdur"); } } }), "", "ölçülə bilmirsə montajdakı qayda qalır");
  assert.equal(M.ERKEN_MIN_S, require("../.github/scripts/video-xeber.cjs").MIN_S, "montajın həddi ilə eyni (sosial-video.cjs KLIP_MIN_S; 2026-12-09: 8,0 s)");
  // Kanal: fayl mətndən əvvəl yüklənir; erkən rədd olunan paylaşıma metnYaz çağırılmır.
  const K = require("../.github/scripts/video-kanal.cjs"), src = fs.readFileSync(path.join(__dirname, "..", ".github/scripts/video-kanal.cjs"), "utf8");
  const h = src.slice(src.indexOf("async function hazirla("));
  assert.ok(h.indexOf("erkenRedd") > 0 && h.indexOf("erkenRedd") < h.indexOf("metnYaz)("), "kanal: erkən rədd mətndən əvvəl");
  const d = fs.readFileSync(path.join(__dirname, "..", ".github/scripts/video-dunya.cjs"), "utf8"), xh = d.slice(d.indexOf("async function xHazirla("));
  assert.ok(xh.indexOf("erkenRedd") > 0 && xh.indexOf("erkenRedd") < xh.indexOf("sorulan++"), "X: erkən rədd Gemini-dən əvvəl");
  const sv = fs.readFileSync(path.join(__dirname, "..", ".github/scripts/sosial-video.cjs"), "utf8"), xs = sv.slice(sv.indexOf("async function xeberSec("));
  assert.ok(xs.indexOf("MV.erkenRedd") > 0 && xs.indexOf("MV.erkenRedd") < xs.indexOf("VS.ssenari("), "xəbər: erkən rədd ssenaridən əvvəl");
  assert.equal(typeof K.hazirla, "function");
});
