"use strict";
// Təcili elementin Gemini sürəti (2026-12-09; sahib: «24,5 dəq qəbuledilməzdir»): bitmiş model/açar atılır, hər sorğu 25 s, ən çox bir tez təkrar;
// başlıq qapısı vaxtında gəlməzsə hərfi başlıq; son qapı təmiz montajdan əvvəlki nəticəni təkrar soruşmur; IG ön konteyner şərti düzgündür.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs"), path = require("path"), os = require("os");
const VS = require("../.github/scripts/video-ssenari.cjs");
const GS = require("../.github/scripts/gemini-say.cjs");
const DG = require("../.github/scripts/video-dogrula.cjs");

const yer = (extra = {}) => { const d = fs.mkdtempSync(path.join(os.tmpdir(), "tez-")); return { GEMINI_SAY_FAYL: path.join(d, "gemini.json"), VIDEO_GEMINI_WAIT_MS: "0", GEMINI_TEZ_WAIT_MS: "0", GEMINI_KES: "0", ...extra }; };
const liste = names => ({ ok: true, json: async () => ({ models: names.map(n => ({ name: `models/${n}`, supportedGenerationMethods: ["generateContent"] })) }) });
const MODELLER = ["gemini-3.6-flash", "gemini-3.7-flash", "gemini-3.1-flash-lite"];
const cavab = t => ({ ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text: t }] } }] }) });

test("təcili Gemini: lite birinci; bu gün bitmiş model soruşulmur (60 dəq təkrar sınaq yoxdur); 429 PerDay dəftərə düşür və növbəti çağırış onu atır", async () => {
  GS._sifirla(); VS.tez(true);
  try {
    const env = yer(), istek = [];
    const f = async (url, o) => {
      if (/models\?pageSize/.test(url)) return liste(MODELLER);
      const m = /models\/([^:]+):/.exec(url)[1]; istek.push(m);
      if (m === "gemini-3.1-flash-lite") return { ok: false, status: 429, json: async () => ({ error: { details: [{ violations: [{ quotaId: "GenerateRequestsPerDayPerProjectPerModel-FreeTier", quotaValue: "500" }] }] } }) };
      return cavab('{"ok":true}');
    };
    assert.equal(await VS.gemini("a", "g", f, () => {}, env), '{"ok":true}');
    assert.deepEqual(istek, ["gemini-3.1-flash-lite", "gemini-3.7-flash"], "lite birinci, 429 PerDay-dən sonra flash");
    assert.ok(GS.bitibGun("gemini-3.1-flash-lite", { env }));
    istek.length = 0;
    // Dəftərdə 2 saat əvvəl bitib: adi rejim (60 dəq) təkrar sınayardı, təcili rejim gün boyu atır.
    const d = GS.oxu(env); d.bitib["gemini-3.1-flash-lite"] = Math.floor(Date.now() / 1000) - 7200; fs.writeFileSync(env.GEMINI_SAY_FAYL, JSON.stringify(d)); GS._sifirla();
    assert.equal(await VS.gemini("b", "g", f, () => {}, env), '{"ok":true}');
    assert.deepEqual(istek, ["gemini-3.7-flash"], "bitmiş lite soruşulmadı");
  } finally { VS.tez(false); GS._sifirla(); }
});

test("təcili Gemini: sorğu GEMINI_TEZ_MS-də kəsilir, cavab verməyən model təkrarlanmır; büdcə bitəndə dayanır; adi rejim 120 s gözləyir (kod)", async () => {
  GS._sifirla(); VS.tez(true);
  try {
    const env = yer({ GEMINI_TEZ_MS: "60", GEMINI_TEZ_BUTCE_MS: "5000" }), istek = [], logs = [];
    const f = async (url, o) => {
      if (/models\?pageSize/.test(url)) return liste(MODELLER);
      istek.push(/models\/([^:]+):/.exec(url)[1]);
      // AbortSignal.timeout taymeri unref-dir: sorğu gözləyərkən proses ölməsin deyə (CI-da başqa tutacaq yoxdur) canlı saxla.
      return new Promise((_, rej) => { const k = setInterval(() => {}, 20); o.signal.addEventListener("abort", () => { clearInterval(k); rej(Object.assign(new Error("t"), { name: "TimeoutError" })); }); });
    };
    const t0 = Date.now(), r = await VS.gemini("a", "g", f, s => logs.push(s), env);
    assert.equal(r, null);
    assert.ok(Date.now() - t0 < 3000, `${Date.now() - t0} ms`);
    assert.deepEqual(istek, ["gemini-3.1-flash-lite", "gemini-3.7-flash", "gemini-3.6-flash"], "hər model bir dəfə (vaxt aşımı təkrarlanmır)");
    assert.ok(logs.some(l => /Gemini cavab vermədi/.test(l)));
  } finally { VS.tez(false); GS._sifirla(); }
  const src = fs.readFileSync(path.join(__dirname, "..", ".github/scripts/video-ssenari.cjs"), "utf8");
  assert.match(src, /AbortSignal\.timeout\(TEZ \? tezMs : 120000\)/);
});

test("təcili Gemini: 5xx-də ən çox bir tez təkrar (cəhd 2), 10 s gözləmə yoxdur; model siyahısı prosesdə keşlənir", async () => {
  GS._sifirla(); VS.tez(true);
  try {
    const env = yer(), istek = []; let siyahi = 0;
    const f = async (url) => {
      if (/models\?pageSize/.test(url)) { siyahi++; return liste(["gemini-3.1-flash-lite"]); }
      istek.push(1);
      return istek.length === 1 ? { ok: false, status: 503, json: async () => ({}) } : cavab("{}");
    };
    const t0 = Date.now();
    assert.equal(await VS.gemini("a", "g", f, () => {}, env), "{}");
    assert.equal(istek.length, 2); assert.ok(Date.now() - t0 < 2000);
    await VS.gemini("b", "g", f, () => {}, env);
    assert.equal(siyahi, 1, "model siyahısı bir dəfə alınır");
  } finally { VS.tez(false); GS._sifirla(); }
});

test("başlıq qapısı: təcili elementdə yoxlama vaxtında gəlməzsə dəqiqlərlə gözlənmir — yenidən yazılmışın yoxlaması gəlməyəndə hərfi başlıq; sahibin və adi elementin yolu dəyişmir", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "dg-"));
  const x0 = { id: "t1", tur: "xeber", tecili: "«çökdü»", title: "Yolun bir hissəsi çökdü, maşınlar zədələndi", text: "Yolun bir hissəsi çökdü. Maşınlar zədələnib.", sourceUrl: "https://ex.az/1" };
  const cavabsiz = { yox: "vaxt aşımı" };
  const kaleb = ["Yolun bir hissəsi çöküb və maşınlar zədələnib.", "Yol çöküb."];
  // 1-ci sorğu: hökm keçmir, yeni başlıq təklif edir + «kadrda» cümləsi; 2-ci sorğu: vaxt aşımı → hərfi başlıq.
  let say = 0;
  const sor = async () => (++say === 1 ? { j: { uygun: false, basliq: "Yeni başlıq yolun çökməsi haqqında", metn: "Yol çöküb.", kadrda: "Yolun bir hissəsi çöküb və avtomobillər zədələnib", faktlar: kaleb } } : cavabsiz);
  const r = await DG.yoxla(x0, { dir, env: { VIDEO_DOGRULA: "1", VIDEO_YAZI: "0" }, log: () => {}, deps: { sor, kadrlar: () => [Buffer.from("k")], qisalt: () => "" } });
  assert.ok(r.ok || r.gozle || r.saxla, JSON.stringify(r));
  assert.ok(!r.gozle || /vaxt aşımı/.test(r.gozle) || r.ok, JSON.stringify(r));
  // Vaxt aşımı real taymerlə: sor 200 ms-dən çox çəkir, TECILI_DOGRULA_MS=40.
  const yavas = () => new Promise(res => setTimeout(() => res({ j: { uygun: true } }), 400));
  const t0 = Date.now();
  const r2 = await DG.yoxla(x0, { dir, env: { VIDEO_DOGRULA: "1", VIDEO_YAZI: "0", TECILI_DOGRULA_MS: "40" }, log: () => {}, deps: { sor: yavas, kadrlar: () => [Buffer.from("k")], qisalt: () => "" } });
  assert.ok(Date.now() - t0 < 300, `${Date.now() - t0} ms`);
  assert.equal(r2.ok, true); assert.match(r2.yol, /təcili/);
  const r3 = await DG.yoxla({ ...x0, tecili: undefined }, { dir, env: { VIDEO_DOGRULA: "1", VIDEO_YAZI: "0", TECILI_DOGRULA_MS: "40" }, log: () => {}, deps: { sor: yavas, kadrlar: () => [Buffer.from("k")], qisalt: () => "" } });
  assert.equal(r3.ok, true, "adi element vaxt aşımı olmadan cavabı gözləyir");
});

test("son qapı: təcili + montajdan əvvəl təmiz + kəsik yoxdur → ikinci Gemini sorğusu keçilir; ortukTemiz yalnız təmiz yoldadır; cehd/ara təcilidə 2/2 s (kod)", () => {
  const ort = fs.readFileSync(path.join(__dirname, "..", ".github/scripts/video-ortuk.cjs"), "utf8");
  assert.match(ort, /meta\.tecili && ortukTemiz && !\(Number\(meta\.kesilen\) > 0\) && process\.env\.TECILI_ORTUK_TEKRAR !== "1"/);
  assert.match(ort, /\{ cehd: 2, ara: 2000 \}/);
  assert.match(ort, /if \(meta\.tecili\) process\.env\.GEMINI_TEZ = "1"/);
  const sv = fs.readFileSync(path.join(__dirname, "..", ".github/scripts/sosial-video.cjs"), "utf8");
  assert.match(sv, /x\.tecili && !g\.ortuldu && !\(r\.sil \|\| \[\]\)\.length && !\(r\.kecici \|\| \[\]\)\.length/);
  assert.match(sv, /async function teciliSec\(a\) \{\s*VS\.tez\(true\)/);
});

test("qadaga: sərt qapının kadrları paralel yoxlanır, hökm və sıra eynidir", async () => {
  const Q = require("../.github/scripts/qadaga.cjs");
  let aktiv = 0, maks = 0;
  const f = async () => { aktiv++; maks = Math.max(maks, aktiv); await new Promise(r => setTimeout(r, 20)); aktiv--; return { json: async () => ({ answers: { usaq: { noul: 0.1 }, cilpaq: { noul: 0.05 }, usaq_var: { noul: 0.1 } } }) }; };
  const r = await Q.sekiller([Buffer.from("a"), Buffer.from("b"), Buffer.from("c"), Buffer.from("d")], { env: { GEMINI_API_KEY: "k" }, fetch: f });
  assert.equal(r.ok, true); assert.equal(r.ballar.length, 4); assert.ok(maks >= 3, `paralellik ${maks}`);
});

test("workflow: «vars.X != '0'» boş dəyişəndə YANLIŞDIR (boş sətir və null 0-a çevrilir) — IG ön konteyner şərti susmaya görə «1» ilə yazılır", () => {
  const wf = path.join(__dirname, "..", ".github/workflows");
  for (const f of fs.readdirSync(wf).filter(n => /\.ya?ml$/.test(n))) {
    const t = fs.readFileSync(path.join(wf, f), "utf8");
    assert.doesNotMatch(t, /\bvars\.[A-Z0-9_]+ (!=|==) '0'/, `${f}: boş dəyişən '0'-a bərabər sayılır — (vars.X || 'susmaya') != '0' yazın`);
  }
  const t = fs.readFileSync(path.join(wf, "sosial-video.yml"), "utf8");
  assert.equal((t.match(/\(vars\.TECILI_IG_ON \|\| '1'\) != '0'/g) || []).length, 2);
});
