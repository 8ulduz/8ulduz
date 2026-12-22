// Gemini kvota dəftəri (koordinator, 2026-11-29; sahib: «pullu heç nə olmasın»). Səbəb: 29 noyabrda pulsuz günlük limit (gemini-3.5-flash-lite
// 500 sorğu, flash modelləri 20) 18:17 UTC-də bitdi; jurnalda cəmi ~226 sorğu görünürdü — qalan ~350-ni kimin etdiyi bilinmirdi (yad örtük
// modulu və kadr yoxlamaları jurnalı susdurur). Hədəf (saatda ≥ 3 video) bu limitə söykənir, ona görə hər sorğu sayılır:
//   - hər uğurlu sorğu məqsədi ilə (çağıranın faylı və funksiyası — məqsəd xəritəsi MEQSED) və modeli ilə yazılır;
//   - dəftər .sosial-video/gemini.json-dadır (canlı iş onu keşə yazır, gündəlik hesabat oxuyur): kvota günü üzrə — bu gün və son 7 gün;
//   - günlük limiti bitən model (429 PerDay) bir saat soruşulmur (hər çağırışda 4–5 boş sorğu və gözləmə getmir), sonra bir də sınanır;
//   - dəftər yalnız GEMINI_SAY_FAYL verilən yerdə işləyir (iş faylı verir); testlərdə və yerli işdə heç nə yazılmır;
//   - hər addımın sonunda bir sətir jurnala və iş xülasəsinə: neçə sorğu, nə üçün, kvota günündə cəmi.
// Kvota günü: Google pulsuz səviyyənin günlük limitini Sakit okean vaxtı ilə gecəyarısı sıfırlayır (America/Los_Angeles; qışda 08:00 UTC).
// Qeyri-vacib iş (GEMINI_QEYRI_VACIB=1: arxiv yoxlaması, lüğət, ölçü) kvotanın VACIB_PAY-ı (80%) dolanda Gemini-ni çağırmır — pay canlı
// video xəttinə qalır. PR yoxlamaları canlı açarı heç almır (sosial-video.yml).
"use strict";
const fs = require("fs"), path = require("path");

const SAXLA_GUN = 7, VACIB_PAY = 0.8;
// Məlum pulsuz günlük limitlər (2026-11-29, 429 cavablarından): lite 500, flash 20. Yeni model: 429-un quotaValue-su dəftərə yazılır.
// Gemma (son ehtiyat, video-ssenari.cjs FALLBACK_GEMMA): açıq model, pulsuz səviyyədə ayrıca və böyük gündəlik limit (14 400).
const LIMIT = m => (/gemma/.test(m) ? 14400 : /lite/.test(m) ? 500 : 20);
// İkinci açar (sahib, 2026-12-03: «biz 2 cisini açmalıydıq limitə takılmayaq deyə» — riski bilərək; açar ayrıca Google layihəsindədir,
// GEMINI_API_KEY_2): yalnız birinci açar həmin model üçün 429 «günlük limit» verəndən sonra işlənir. Dəftərdə ayrıca sayılır — modelin
// adına « (açar 2)» əlavə olunur (bitib, limit də ayrıdır). acarlar: [{ key, n }] — ikinci açar yoxdursa (və ya birinci ilə eynidirsə) biri.
const ACAR2 = " (açar 2)";
const acarAdi = (model, n = 1) => (n === 2 ? `${model}${ACAR2}` : n > 2 ? `${model} (açar ${n})` : model);
// Üçüncü açar (sahib, 2026-12-09): GEMINI_API_KEY_3 varsa açar 2 kimi — əvvəlki açarlar həmin model üçün günlük limiti bitirəndən sonra; dəftərdə « (açar 3)».
const acarlar = (key, env = process.env) => {
  const out = [{ key, n: 1 }];
  for (const n of [2, 3]) { const k = env[`GEMINI_API_KEY_${n}`]; if (k && !out.some(a => a.key === k)) out.push({ key: k, n }); }
  return out;
};
// Saat: testlər sabit vaxt verir (_saat) — kvota günü 08:00 UTC-də dəyişir, «indi + 30 dəq» testi 07:30–08:00 UTC arasında yeni günə
// düşürdü (koordinator, 2026-12-01). Canlıda həmişə Date.now().
let saat = () => Date.now();
const _saat = fn => { saat = typeof fn === "function" ? fn : () => Date.now(); };
const gunOf = now => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Los_Angeles", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(now));
const faylOf = env => env.GEMINI_SAY_FAYL || path.join(path.dirname(env.VIDEO_STATE || ".sosial-video/state.json"), "gemini.json");

// Çağıranın faylı:funksiyası → məqsəd. Tapılmayan çağırış «fayl:funksiya» kimi yazılır (gizli qalmır).
const MEQSED = [
  // Keçici yazının aralığı (video-ortuk.cjs yaziAraligi — duzelt-in OCR sorğusu): 02.12-də canlıda 15, önizləmədə 13 sorğu adsız
  // («video-ortuk.cjs:yaziAraligi») sayılırdı (koordinator, kvota tədbiri 7; ad audit-sosial ilə razılaşdırılıb).
  [/video-ortuk\.cjs:yaziAraligi$/, "yad örtük: keçici yazının aralığı"],
  [/video-ortuk\.cjs:gemini$/, "yad örtük: tapma"], [/video-ortuk\.cjs:onYoxla$/, "yad örtük: montajdan əvvəl"], [/video-ortuk\.cjs:(yoxla|main)$/, "yad örtük: son qapı"],
  [/video-ssenari\.cjs:dilDuzelt$/, "dil düzəlişi"], [/video-ssenari\.cjs:ssenari$/, "mətn: xəbər"], [/video-ssenari\.cjs:redaktor$/, "görüntü redaktoru"],
  [/video-hesab\.cjs:metnYaz$/, "mətn: hesab"], [/video-hesab\.cjs:yadDuzelt$/, "kiril düzəlişi"], [/video-kanal\.cjs:metnYaz$/, "mətn: kanal"],
  [/video-dunya\.cjs:xMetn$/, "mətn: X"], [/video-dunya\.cjs:sec$/, "mətn: dünya"], [/video-dunya\.cjs:dunyaTercume$/, "tərcümə: dünya"], [/video-maraqli\.cjs:/, "mətn: maraqlı"],
  [/video-menbe\.cjs:kadrYoxla$/, "kadr yoxlaması: mənbə/hesab"], [/video-dunya\.cjs:xKadrYoxla$/, "kadr yoxlaması: X"], [/video-kanal\.cjs:kadrYoxla$/, "kadr yoxlaması: kanal"],
  [/video-sekil\.cjs:/, "kadr yoxlaması: şəkil"], [/video-futbol\.cjs:/, "futbol: qol sayı"], [/video-arxiv\.cjs:/, "arxiv yoxlaması"], [/ses-lugat\.cjs:/, "səs lüğəti"],
  // Başqa iş axınları (koordinator, 2026-12-03): son dəqiqə kartının ehtiyat modeli (Decision API cavab verməyəndə). X yazıçısı Python-dadır —
  // öz dəftərini «X yazıçısı» məqsədi ilə yazır (x_yazici.py defter_qeyd).
  [/son-deqiqe\.cjs:/, "son dəqiqə: ehtiyat model"],
];
// Yığından çağıran: video-ssenari.cjs gemini() və video-menbe.cjs kadrSor() özləri sayılmır (onlar boru xəttidir).
// Bütün zəncir lazımdır (yaxından uzağa): yad örtüyün montajdan əvvəlki yoxlaması (onYoxla) son qapının funksiyasını (yoxla) çağırır — yalnız
// ən yaxın çağırana baxılsa ikisi də «son qapı» sayılardı. Eyni səbəbdən dil düzəlişi onu çağıran mətn funksiyasından ayrı sayılır.
function zencir(stack) {
  let yigin = stack;
  if (yigin == null) { const evvel = Error.stackTraceLimit; Error.stackTraceLimit = 30; yigin = new Error().stack; Error.stackTraceLimit = evvel; }
  const out = [];
  for (const l of String(yigin || "").split("\n").slice(1)) {
    const m = l.match(/at (?:async )?(?:Object\.|Module\.)?([\w$.<>]+)?\s*\(?(?:.*[\\/])?([\w.-]+\.cjs):\d+/);
    if (!m) continue;
    const fn = (m[1] || "").replace(/^.*\./, ""), f = m[2];
    if (f === "gemini-say.cjs" || (f === "video-ssenari.cjs" && fn === "gemini") || (f === "video-menbe.cjs" && fn === "kadrSor")) continue;
    out.push(`${f}:${fn || "?"}`);
  }
  return out;
}
const cagiran = stack => { const z = zencir(stack); return z.length ? z : ["?"]; };
// kim: zəncir (massiv) və ya tək «fayl:funksiya». Xəritə sıra ilə yoxlanır; hər sətir zəncirin istənilən halqasına baxır (yaxın halqa üstün
// deyil — sıra üstündür: montajdan əvvəlki yoxlama son qapıdan, dil düzəlişi mətn funksiyasından əvvəl yazılıb).
function meqsedOf(kim) {
  const z = Array.isArray(kim) ? kim : [String(kim || "?")];
  return (MEQSED.find(([re]) => z.some(x => re.test(x))) || [null, z[0] || "?"])[1];
}

const bos = gun => ({ gun, n: {}, m: {}, bitib: {}, alinmadi: 0 });
let yaddas = null, addim = { n: 0, m: {}, eh: {}, sebeb: "", acar: {} }, yazildi = false;
const faylIzi = env => { try { const s = fs.statSync(faylOf(env)); return s.mtimeMs + ":" + s.size; } catch { return ""; } };
// Dəftər: { gun, n: {model: say}, m: {məqsəd: say}, bitib: {model: limit}, alinmadi, kecmis: {gün: {cem, m}}, limit: {model: say} }.
function oxu(env = process.env, now = saat()) {
  const gun = gunOf(now);
  // Montaj işçiləri ayrı proseslərdir. Dəftəri başqası yeniləyibsə yaddaşdakı
  // köhnə nüsxə onun sayını və «bitib» qeydini silməsin.
  if (yaddas && yaddas._fayl === faylOf(env) && yaddas.gun === gun && yaddas._iz === faylIzi(env)) return yaddas;
  let d = null;
  const iz = faylIzi(env);
  try { d = JSON.parse(fs.readFileSync(faylOf(env), "utf8")); } catch {}
  if (!d || typeof d !== "object") d = bos(gun);
  if (d.gun !== gun) {   // yeni kvota günü: dünənki cəm keçmişə
    const kecmis = { ...(d.kecmis || {}) };
    if (d.gun) kecmis[d.gun] = { cem: sayi(d), m: d.m || {}, bitib: Object.keys(d.bitib || {}) };   // tarixçə: sayılan sorğular (limitlər «bitib»-dədir)
    d = { ...bos(gun), kecmis: Object.fromEntries(Object.entries(kecmis).sort().slice(-SAXLA_GUN)), limit: d.limit || {} };
  }
  for (const k of ["n", "m", "bitib"]) if (!d[k] || typeof d[k] !== "object") d[k] = {};
  Object.defineProperty(d, "_fayl", { value: faylOf(env), enumerable: false, writable: true });
  Object.defineProperty(d, "_iz", { value: iz, enumerable: false, writable: true });
  return (yaddas = d);
}
function yaz(d, env = process.env) {
  try { fs.mkdirSync(path.dirname(faylOf(env)), { recursive: true }); fs.writeFileSync(faylOf(env), JSON.stringify(d)); d._iz = faylIzi(env); } catch {}
}
// Cəm (effektiv): günlük limiti bitən model (bu kvota günü 429 PerDay — bitib) limitinə bərabər sayılır, dəftərdə az görünsə də
// (koordinator, 2026-12-03: 02.12-də dəftər 340 göstərirdi, Google 3.5-flash-lite-ın 500-ünü bitmiş sayırdı — sonrakı işlər də bilsin).
// Sayğac (n) dəyişmir: fərq artefaktı yalnız artımı daşıyır, iki işin «limitə qaldırması» iki dəfə toplanmır. re: yalnız bu modellər.
// sayi: yalnız sayılan sorğular (tarixçə və hesabat üçün).
const sayi = d => Object.values(d?.n || {}).reduce((a, b) => a + (Number(b) || 0), 0);
const cemi = (d, re = null) => {
  const modeller = new Set([...Object.keys(d?.n || {}), ...Object.keys(d?.bitib || {})].filter(m => !re || re.test(m)));
  let c = 0;
  for (const m of modeller) c += Math.max(Number(d?.n?.[m]) || 0, d?.bitib?.[m] ? Number(d?.limit?.[m]) || LIMIT(m) : 0);
  return c;
};
// Uğurlu sorğu: model və məqsəd üzrə.
// ehtiyat: əvvəlki modellər cavab vermədi (günlük limit, 429, 5xx) — sorğu ehtiyat modelə getdi; səbəb addımın xülasəsində görünür
// (koordinator, 2026-11-30: «ehtiyat modelə keçid jurnalda görünsün»). Qapılar modeldən asılı deyil: eyni sorğu, eyni hökm qaydası.
function qeyd(model, { env = process.env, now = saat(), kim = cagiran(), ehtiyat = "" } = {}) {
  const d = oxu(env, now), meqsed = meqsedOf(kim);
  d.n[model] = (d.n[model] || 0) + 1; d.m[meqsed] = (d.m[meqsed] || 0) + 1;
  addim.n++; addim.m[meqsed] = (addim.m[meqsed] || 0) + 1;
  if (ehtiyat) { addim.eh[model] = (addim.eh[model] || 0) + 1; addim.sebeb = String(ehtiyat).slice(0, 160); }
  yaz(d, env); xulaseQur(env);
  return meqsed;
}
// Modelin günlük limiti bitdi (429 PerDay): bu kvota günü bir də soruşulmur; limitin özü yadda qalır.
function bitdi(model, limit, { env = process.env, now = saat() } = {}) {
  const d = oxu(env, now), n = Number(limit) || 0;
  d.bitib[model] = Math.floor(now / 1000);
  if (n) (d.limit ||= {})[model] = n;
  yaz(d, env);
}
// Bitən model YOXLA_DEQ dəqiqədən bir yenidən sınanır (boş 429 kvotadan yemir): sıfırlanma vaxtı fərz olunandan fərqlidirsə model itməsin.
const YOXLA_DEQ = 60;
// Təcili yol (2026-12-09): kvota günü ərzində 429 PerDay verən model/açar bir də soruşulmur (60 dəqiqəlik təkrar sınaq yoxdur) — kvota günü dəftərdə
// özü sıfırlanır (oxu).
// Google-un bağladığı model (404) limit deyil: cəmə qatılmır, yalnız bu kvota günü bir də soruşulmur.
function yoxdur(model, { env = process.env, now = saat() } = {}) { const d = oxu(env, now); (d.yox ||= {})[model] = Math.floor(now / 1000); yaz(d, env); }
const yoxMu = (model, env, now) => Number(oxu(env, now).yox?.[model]) > 0;
const bitibGun = (model, { env = process.env, now = saat() } = {}) => yoxMu(model, env, now) || Number(oxu(env, now).bitib[model]) > 0;
const bitib = (model, { env = process.env, now = saat() } = {}) => { if (yoxMu(model, env, now)) return true; const t = Number(oxu(env, now).bitib[model]) || 0; return t > 0 && now / 1000 - t < YOXLA_DEQ * 60; };
// Açar işləmir (video-ssenari.cjs acarXetasi: etibarsız, müddəti bitib, API söndürülüb): addımın xülasəsində və jurnalda görünür.
function acarXeta(n, sebeb, { env = process.env } = {}) { addim.acar[n] = String(sebeb).slice(0, 80); xulaseQur(env); }
function alinmadi({ env = process.env, now = saat() } = {}) { const d = oxu(env, now); d.alinmadi = (d.alinmadi || 0) + 1; yaz(d, env); xulaseQur(env); }
// Günün tutumu: «lite» modellərin limitlərinin cəmi (video xətti onlara söykənir; flash limitlərini X yazıçısı bitirir) — verilən modellər üzrə.
function tutum(modeller, d) {
  const lite = (modeller || []).filter(m => /lite/.test(m));
  return (lite.length ? lite : ["gemini-flash-lite"]).reduce((a, m) => a + (Number(d?.limit?.[m]) || LIMIT(m)), 0);
}
// Qeyri-vacib iş üçün: kvotanın payı dolubmu → səbəb və ya "".
// Əsas «lite» model (sıranın birinci lite-ı) də ayrıca: öz limitinin VACIB_PAY-ı dolubsa və ya bitibsə qeyri-vacib iş dayanır — ehtiyat
// model (3.1-flash-lite: vaxt aşımı verir) canlı xəttə qalır. 2026-12-02: cəm qaydası (iki lite × 500 → 800) əsas model bitəndə də
// açıq qalırdı; həmin gün önizləmələr 118 sorğu etdi, canlı video 14:41 UTC-dən (Bakı 18:41) dayandı (koordinator: önizləmə qeyri-vacibdir).
// Hər açar öz tutumu ilə (koordinator, 2026-12-03 — Muşun önizləməsi «kvota günündə 1047 sorğu (tutum ~1000, hədd 80%)» ilə dayandı:
// tutum bir açarınkı idi, sayğac açar 2-nin sərfini də toplayırdı; kvotaTemp-dəki #631 səhvinin eynisi). Qeyri-vacib iş hansı açarı
// işlədəcəksə yalnız onun payını yeyir: açar 1 — tutumunun VACIB_PAY-ı (80%), açar 2 — QEYRI_ACAR2_PAY-ı (50%; açar 2 əsas video yolunun
// ehtiyatıdır). Əvvəl açar 1, dolubsa açar 2. → { acar: 1|2 } və ya { yox: səbəb } (hər iki açarın səbəbi ilə).
const QEYRI_ACAR2_PAY = 0.5;
function qeyriVacibAcar(modeller, { env = process.env, now = saat() } = {}) {
  const d = oxu(env, now), lite = (modeller || []).filter(m => /lite/.test(m)), esas = lite[0];
  const yoxla = n => {
    const pay = n > 1 ? QEYRI_ACAR2_PAY : VACIB_PAY, p = Math.round(pay * 100), ad = m => acarAdi(m, n);
    const t = (lite.length ? lite : ["gemini-flash-lite"]).reduce((a, m) => a + (Number(d?.limit?.[ad(m)]) || Number(d?.limit?.[m]) || LIMIT(m)), 0);
    const re = n > 1 ? new RegExp(`lite.*\\(açar ${n}\\)$`) : /^(?!.*\(açar [23]\)).*lite/, c = cemi(d, re);
    if (c >= t * pay) return `kvota günündə ${c} sorğu (tutum ~${t}, qeyri-vacib iş üçün hədd ${p}%)`;
    if (!esas) return "";
    const n0 = Number(d.n?.[ad(esas)]) || 0, L = Number(d.limit?.[ad(esas)]) || Number(d.limit?.[esas]) || LIMIT(esas);
    if (bitib(ad(esas), { env, now })) return `${esas}: günlük limit bitib — qeyri-vacib iş ehtiyat modeli işlətmir`;
    return n0 >= L * pay ? `${esas}: ${n0} sorğu (limit ${L}, qeyri-vacib iş üçün hədd ${p}%)` : "";
  };
  const s1 = yoxla(1);
  if (!s1) return { acar: 1 };
  const sebeb = [`açar 1 — ${s1}`];
  for (const n of [2, 3]) {   // açar 3 (varsa) açar 2 kimi: öz payı (50%)
    if (!env[`GEMINI_API_KEY_${n}`]) continue;
    const sn = yoxla(n);
    if (!sn) return { acar: n };
    sebeb.push(`açar ${n} — ${sn}`);
  }
  return { yox: sebeb.length === 1 ? s1 : sebeb.join("; ") };
}
// Dəftərdə görünən «lite» modellər (açar şəkilçisi olmadan).
const liteler = d => [...new Set([...Object.keys(d?.n || {}), ...Object.keys(d?.bitib || {})].map(m => m.replace(/ \(açar \d+\)$/, "")).filter(m => /lite/.test(m)))];
// Önbaxışın payı bitibmi: səbəb və ya "". Qalan pay kvota günü sıfırlanana qədər təzə xəbər və sahibin videosu üçündür.
function onbaxisDolu({ env = process.env, now = saat() } = {}) {
  if (!env.GEMINI_SAY_FAYL) return "";
  return qeyriVacibAcar(liteler(oxu(env, now)), { env, now }).yox || "";
}
// Jurnal üçün bir sətir: model və açar üzrə say. Sorğunun və cavabın mətni yoxdur.
function qisa({ env = process.env, now = saat() } = {}) {
  const d = oxu(env, now), bit = Object.keys(d.bitib || {});
  return "kvota günü " + d.gun + ", " + (sirala(d.n) || "sorğu yoxdur") + (bit.length ? ", bitən " + bit.join(", ") : "") + (d.alinmadi ? ", cavabsız " + d.alinmadi : "");
}
// Köhnə imza: səbəb və ya "" (keçir).
function doludur(modeller, o = {}) { return qeyriVacibAcar(modeller, o).yox || ""; }
const sirala = o => Object.entries(o || {}).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v}`).join(", ");
function xulase(env = process.env, now = saat()) {
  const d = oxu(env, now), bit = Object.keys(d.bitib || {});
  const eh = Object.keys(addim.eh).length ? `; EHTİYAT MODEL: ${sirala(addim.eh)} (əsas cavab vermədi: ${addim.sebeb})` : "";
  const ax = Object.keys(addim.acar || {}).length ? `; İŞLƏMƏYƏN AÇAR: ${Object.entries(addim.acar).map(([n, s]) => `açar ${n} (${s})`).join(", ")}` : "";
  return `gemini: bu addımda ${addim.n} sorğu${addim.n ? ` (${sirala(addim.m)})` : ""}${eh}${ax}; kvota günü ${d.gun} (Sakit okean vaxtı): cəmi ${cemi(d)}${cemi(d) ? ` — ${sirala(d.m)}` : ""}`
    + `${bit.length ? `; günlük limiti bitən: ${bit.join(", ")}` : ""}${d.alinmadi ? `; cavabsız qalan çağırış: ${d.alinmadi}` : ""}`;
}
// Addımın sonunda bir dəfə: jurnal və iş xülasəsi (GITHUB_STEP_SUMMARY). Sorğu olmayıbsa heç nə yazılmır.
function xulaseQur(env = process.env) {
  if (yazildi) return;
  yazildi = true;
  process.once("exit", () => {
    if (!addim.n && !oxu(env).alinmadi && !Object.keys(addim.acar || {}).length) return;
    const s = xulase(env);
    console.log(s);
    if (env.GITHUB_STEP_SUMMARY) { try { fs.appendFileSync(env.GITHUB_STEP_SUMMARY, `\n${s}\n`); } catch {} }
  });
}
// Gündəlik hesabat üçün: bu gün və son günlər (qaynar-hesabat.cjs).
function hesabat(env = process.env, now = saat()) {
  const d = oxu(env, now), L = ["### Gemini kvotası (pulsuz səviyyə; kvota günü Sakit okean vaxtı ilə, Bakı 12:00-da sıfırlanır)", "", "| Kvota günü | Sorğu | Nə üçün | Limiti bitən model |", "|---|---|---|---|"];
  const sat = (gun, cem, m, bit) => `| ${gun} | ${cem} | ${sirala(m) || "—"} | ${bit.length ? bit.join(", ") : "—"} |`;
  L.push(sat(`${d.gun} (bu gün)`, cemi(d), d.m, Object.keys(d.bitib || {})));
  for (const [g, o] of Object.entries(d.kecmis || {}).sort().reverse()) L.push(sat(g, o.cem || 0, o.m, o.bitib || []));
  L.push("", "Sayılan: sosial-video işinin canlı çağırışları (seçim, montaj, qapılar). X yazıçısı, önizləmə və başqa işlər öz xülasəsinə yazır.");
  return L;
}
const _sifirla = () => { yaddas = null; addim = { n: 0, m: {}, eh: {}, sebeb: "", acar: {} }; };

// Başqa işin dəftər fərqi (video-durum.cjs, 2026-12-01: işlər üst-üstə düşür — montaj mərhələsinin sorğuları növbəti seçənin dəftərinə
// toplanır, üstünə yazılmır). evvel → sonra: { gun, n, m, alinmadi, bitib, limit } və ya null (fərq yoxdur). Kvota günü dəyişibsə — yeni
// günün sayğacları bütövlükdə.
function ferqOf(evvel, sonra) {
  if (!sonra || typeof sonra !== "object" || !sonra.gun) return null;
  const eyni = evvel && evvel.gun === sonra.gun, art = (a, b) => Object.fromEntries(Object.entries(b || {}).map(([k, v]) => [k, (Number(v) || 0) - (eyni ? Number(a?.[k]) || 0 : 0)]).filter(([, v]) => v > 0));
  const f = { gun: sonra.gun, n: art(evvel?.n, sonra.n), m: art(evvel?.m, sonra.m), alinmadi: Math.max(0, (Number(sonra.alinmadi) || 0) - (eyni ? Number(evvel.alinmadi) || 0 : 0)),
    bitib: Object.fromEntries(Object.entries(sonra.bitib || {}).filter(([k, v]) => !eyni || evvel.bitib?.[k] !== v)), limit: Object.fromEntries(Object.entries(sonra.limit || {}).filter(([k, v]) => evvel?.limit?.[k] !== v)) };
  return Object.keys(f.n).length || Object.keys(f.m).length || f.alinmadi || Object.keys(f.bitib).length || Object.keys(f.limit).length ? f : null;
}
// Fərqi dəftərə toplayır (audit-sosial, 2026-12-01): n, m, alinmadi — artım toplanır (kimin yazdığı yox, ikisinin cəmi); bitib — daha təzə
// vaxt; limit — son dəyər. Fərq keçmiş kvota gününündürsə sayğacları kecmis[gün]-ə düşür (oxu-dakı keçid kimi). → bu günə yazıldımı.
function ferqTetbiq(f, { env = process.env, now = saat() } = {}) {
  if (!f || typeof f !== "object" || !env.GEMINI_SAY_FAYL) return false;
  const d = oxu(env, now), cem = o => Object.values(o || {}).reduce((a, b) => a + (Number(b) || 0), 0);
  Object.assign((d.limit ||= {}), f.limit || {});
  if (f.gun === d.gun) {
    for (const k of ["n", "m"]) for (const [x, v] of Object.entries(f[k] || {})) d[k][x] = (d[k][x] || 0) + (Number(v) || 0);
    d.alinmadi = (d.alinmadi || 0) + (Number(f.alinmadi) || 0);
    for (const [x, t] of Object.entries(f.bitib || {})) if (!(Number(d.bitib[x]) >= Number(t))) d.bitib[x] = Number(t);
  } else if (f.gun && f.gun < d.gun) {
    const kecmis = (d.kecmis ||= {}), o = (kecmis[f.gun] ||= { cem: 0, m: {}, bitib: [] });
    o.cem = (Number(o.cem) || 0) + cem(f.n);
    o.m = { ...(o.m || {}) };
    for (const [x, v] of Object.entries(f.m || {})) o.m[x] = (Number(o.m[x]) || 0) + (Number(v) || 0);
    o.bitib = [...new Set([...(o.bitib || []), ...Object.keys(f.bitib || {})])];
    d.kecmis = Object.fromEntries(Object.entries(kecmis).sort().slice(-SAXLA_GUN));
  }
  yaz(d, env);
  return f.gun === d.gun;
}

module.exports = { yoxdur, bitibGun, ACAR2, acarAdi, acarlar, gunOf, faylOf, cagiran, meqsedOf, MEQSED, oxu, qeyd, bitdi, bitib, alinmadi, acarXeta, tutum, doludur, qeyriVacibAcar, onbaxisDolu, qisa, QEYRI_ACAR2_PAY, cemi, xulase, hesabat, ferqOf, ferqTetbiq, VACIB_PAY, LIMIT, _sifirla, _saat };
