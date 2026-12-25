// Video xəbərin ssenarisi və görüntüsü. Sahib, 2026-11-22: «Videolar tam olaraq biabırçılıqdır. Belə video olmaz. Xəbər uzun
// olsun biraz və videogörüntü olsun o xəbərə uyğun.» Əvvəl video tünd fonda başlıq və bir cümlə idi (~15 s).
//
//   ssenari()  Gemini mənbə səhifəsinin mətnindən 5–7 cümləlik diktor mətni (ən az 4 cümlə, 450–700 simvol, ~35–45 s; sahib: «4-7 cümlədə olsun. uzun da olsun») və video bankı üçün 4–6 ingiliscə
//              axtarış ifadəsi yazır; «uygun: false» — xəbəri ümumi kadrla göstərmək olmur (görüş, qəbul), başqa xəbər seçilir. Mətn yoxlanır: hər rəqəm mənbədə olmalıdır, kiril/keçid/nida yoxdur, media qaydasından
//              (video-qayda.cjs, başlıqla birlikdə) və saytın qaydasından (policyViolation) keçir. Keçməsə başqa xəbər; Gemini işləməsə (limit) bu dövrədə video hazırlanmır.
//   goruntu()  Pexels və ya Pixabay video bankından (pulsuz lisenziya: kommersiya istifadəsi, dəyişdirmə, sosial şəbəkə —
//              https://www.pexels.com/license/, https://pixabay.com/service/license-summary/) ifadələrə uyğun 4–5 klip yükləyir.
//              2026-11-22: Pexels yeni API açarı vermir, ona görə Pixabay da var (açarı olan mənbə işləyir). Əvvəl şaquli (portrait), yoxdursa üfüqi klip (video modulu onu tam enində ortada göstərir).
//              Pexels lisenziyası tanınan insanı pis işıqda göstərməyi qadağan edir: mənfi xəbərdə (cinayət, qəza, ölüm) ifadələr
//              insansız səhnələrdir (Gemini-yə tapşırıq + kateqoriya ehtiyatı). Videoda «Görüntü: Pixabay» (və ya Pexels) yazılır.
// Açarlar: GEMINI_API_KEY (x_yazici.py ilə eyni), PIXABAY_API_KEY və/və ya PEXELS_API_KEY. Biri yoxdursa həmin hissə ötürülür, video yenə hazırlanır.
// Gemini və Pexels açarı başlıqda gedir; Pixabay yalnız ünvanda qəbul edir — ünvan heç vaxt jurnala yazılmır.
// Dil profili (2026-11-26, video-dil.cjs): diktor mətninin dili, yoxlaması (hərflər, yad əlifba, nisbi gün sözləri), etiketlər və
// protokol xəbərinin sözləri .github/video-dil/<VIDEO_DIL>.json-dandır. Montaj redaktorunun (kadr yoxlaması) göstərişi daxili işdir, azərbaycancadır.
"use strict";
const fs = require("fs"), path = require("path");
const S = require("./social.cjs");
const { dil, fmt } = require("./video-dil.cjs");
const VQ = require("./video-qayda.cjs");
const DY = require("./dil-yoxla.cjs");

const GEMINI = "https://generativelanguage.googleapis.com/v1beta/models";
let GS = null;
try { GS = require("./gemini-say.cjs"); } catch { /* seyrək checkout-da fayl yoxdur: sayğacsız işləyir */ }
const FALLBACK_MODELS = ["gemini-3.6-flash", "gemini-3.5-flash", "gemini-flash-latest", "gemini-flash-lite-latest"];   // siyahı alınmasa
// Son ehtiyat — Gemma (2026-12-03 auditi, boşluq 7; koordinator: «Gemini açar və model ehtiyatı Gemma-ya qədər getsin»). Flash və lite
// modellərinin hamısı cavab verməyəndə (günlük limit, 429, 5xx) mətn sorğusu açıq Gemma modelinə gedir: eyni API və açar, ayrıca və
// böyük pulsuz kvota. Yalnız MƏTN sorğusu: şəkilli sorğu (kadr yoxlaması — qan qadağası, yad örtük) Gemma-ya getmir — onun hökmü
// yoxlanmayıb, qapı bağlı qalır (video getmir). Gemma JSON rejimini (responseMimeType) dəstəkləmir: cavab adi mətndir, çağıranlar
// JSON-u mətndən çıxarır; oxunmasa cavab yoxdur kimidir. Söndürmək: GEMINI_GEMMA=0.
// Canlı siyahı (2026-12-03, PR #658 sınağı): gemma-4-31b-it, gemma-4-26b-a4b-it — siyahı alınmasa bu adlar.
const FALLBACK_GEMMA = ["gemma-4-31b-it", "gemma-4-26b-a4b-it"];
const TEXT_MIN = 350, TEXT_MAX = 750, SOURCE_MAX = 5000, SENT_MIN = 4, SENT_MAX = 8;
const KLIP_SAY = 8, SPARE_MIN = 3, KLIP_MAX_BYTES = 60e6;   // 8 klip: ~45 s-lik videoda kadr 3–6 s-dən bir dəyişir (video-xeber.cjs shotPlan)
const wait = ms => new Promise(ok => setTimeout(ok, ms));
const clean = s => String(s ?? "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();

// --- Gemini ------------------------------------------------------------------------------------------------------------------
// Açarın gördüyü modellər: { flash: [ən yeni 3 flash, sonra 2 flash-lite], gemma: [ən böyük 2 Gemma] }. Alınmasa boş siyahılar.
const nomreSira = (a, b) => { const n = s => (s.match(/\d+/g) || []).map(Number), x = n(a), y = n(b); for (let i = 0; i < Math.max(x.length, y.length); i++) { const d = (y[i] || 0) - (x[i] || 0); if (d) return d; } return 0; };
// Təcili rejim (2026-12-09; sahib: «24,5 dəq qəbuledilməzdir»): təcili elementin bütün Gemini sorğuları — bitmiş model/açar atılır (gün boyu),
// lite modellər birinci, hər sorğu GEMINI_TEZ_MS (25 s), ən çox bir tez təkrar, bir çağırışın büdcəsi GEMINI_TEZ_BUTCE_MS (60 s). tez(true) — bu prosesdə;
// GEMINI_TEZ=1 — başqa addımlarda (yad örtük, paylaş). Qapıların özü eynidir: cavab gəlməsə «yoxlanmadı» (video getmir), yalnız gözləmə qısadır.
let tezRejim = false;
const tez = v => { if (v !== undefined) tezRejim = Boolean(v); return tezRejim; };
const tezMi = env => tezRejim || (env && env.GEMINI_TEZ === "1");
const modelKes = new Map();   // açar → { t, v }: model siyahısı prosesdə 30 dəqiqə saxlanır (hər sorğuda 20 s-lik siyahı sorğusu yox)
async function modelSiyahisi(key, f, kadr = false) {
  const k = (kadr ? "kadr:" : "") + String(key || ""), h = modelKes.get(k);
  if (h && h.f === f && Date.now() - h.t < 30 * 60e3) return h.v;   // eyni fetch ilə (testlərdə hər testin öz f-i var)
  const v = await modelSiyahisiAl(key, f, kadr);
  if (v.flash.length) modelKes.set(k, { t: Date.now(), v, f });
  return v;
}
async function modelSiyahisiAl(key, f, kadr) {
  try {
    const r = await f(`${GEMINI}?pageSize=200`, { headers: { "x-goog-api-key": key }, signal: AbortSignal.timeout(kadr ? 4000 : tezRejim ? 8000 : 20000) });
    const j = r?.ok ? await r.json() : {};
    const gen = (j.models || []).filter(m => (m.supportedGenerationMethods || []).includes("generateContent")).map(m => String(m.name || "").split("/").pop());
    const names = gen.filter(n => /flash/.test(n) && !/image|tts|audio|live|exp|preview|thinking/.test(n)).sort(nomreSira);
    if (kadr) return { flash:names, gemma:[] };
    // Əvvəl ən yeni 3 flash, sonra 2 flash-lite. 2026-11-22: pulsuz səviyyənin gündəlik limitini X yazıcısı (hər 20 dəqiqə, lite
    // işlətmir) axşama qədər bitirir — lite modellərin limiti ayrıdır, video üçün qalır.
    const gemma = gen.filter(n => /^gemma-/.test(n) && !/embed|tts|audio|vision-only/.test(n)).sort(nomreSira).slice(0, 2);
    return { flash: [...names.filter(n => !/lite/.test(n)).slice(0, 3), ...names.filter(n => /lite/.test(n)).slice(0, 2)], gemma };
  } catch { return { flash: [], gemma: [] }; }
}
// Kadrlar yalnız sabit Flash modellərinə gedir. Eyni versiyanın nömrəli
// adı və "latest" ayrıca ehtiyat və ya ayrıca kvota yaratmır.
function kadrSirasi(names, bitmis) {
  const versiya = new Map();
  for (const n of names) {
    if (!/^gemini-(?:\d+(?:\.\d+)?-flash(?:-lite)?(?:-\d{3})?|flash(?:-lite)?-latest)$/.test(n)) continue;
    const ad = n.replace(/-\d{3}$/,"");
    if (!versiya.has(ad) || ad === n) versiya.set(ad,n);
  }
  const sec = lite => {
    const qrup = [...versiya.values()].filter(m => m.includes("-lite") === lite);
    return qrup.filter(m => (qrup.length === 1 || !m.endsWith("-latest")) && !bitmis(m));
  };
  const lite = sec(true), flash = sec(false);
  // Kvotası bitənləri əvvəl çıxar. Üçüncü lite da növbəyə düşə bilər.
  return [...lite.slice(0,3), ...flash.slice(0,2), ...lite.slice(3), ...flash.slice(2)].slice(0,5);
}
async function models(key, f) { return (await modelSiyahisi(key, f)).flash; }

// Açar işləmir (etibarsız, müddəti bitib, layihədə API söndürülüb, sızma kimi bağlanıb): bu açarla başqa model də cavab verməyəcək —
// qalan modellər o açarla sınanmır (əvvəl hər model «növbəti model» sayılırdı: 5–6 boş sorğu və heç bir siqnal). → səbəb və ya "".
async function acarXetasi(r) {
  if (![400, 401, 403].includes(r.status)) return "";
  const e = await r.json().catch(() => ({}));
  const err = e?.error || {}, reasons = (err.details || []).map(d => d?.reason).filter(Boolean);
  const reason = reasons.find(x => /API_KEY_INVALID|API_KEY_EXPIRED|SERVICE_DISABLED|CONSUMER_SUSPENDED|API_KEY_SERVICE_BLOCKED/.test(x));
  if (reason) return reason;
  return /API key (not valid|expired)|reported as leaked|has not been used in project|is disabled|suspended|UNAUTHENTICATED/i.test(`${err.message || ""} ${err.status || ""}`)
    ? String(err.status || `HTTP ${r.status}`) : "";
}
const pisAcar = new Map();   // bu prosesdə işləməyən açarlar: n → səbəb
// Son cavab (model, xam mətn) — dil qapısı (dilDovresi) mətni Gemma-nın yazdığını buradan tanıyır (gemmaYazdi).
let sonCavab = null;

// 429-un səbəbi: gündəlik limit (o model bu gün daha cavab verməz — dərhal növbəti model) və ya dəqiqəlik (gözləyib təkrar).
async function quota(r) {
  const e = await r.json().catch(() => ({}));
  const det = e?.error?.details || [];
  const v = det.flatMap(d => d?.violations || []);
  return { daily: v.some(x => /PerDay/i.test(x?.quotaId || "")), limit: v.map(x => x?.quotaValue).find(Boolean) || "" };
}

// Mətn və ya null (heç bir model cavab vermədi: açar, limit, şəbəkə). Boş sətir — model cavab verdi, amma mətn yoxdur.
// prompt: mətn və ya hazır hissələr ([{ text }, { inline_data }] — redaktorun şəkilləri).
// info: cavab verən modelin adı (info.model) — video arxivinin yoxlama sübutu üçün (video-arxiv.cjs).
// Kvota dəftəri (gemini-say.cjs; koordinator, 2026-11-29): GEMINI_SAY_FAYL verilibsə hər uğurlu sorğu məqsədi (çağıranın faylı və funksiyası)
// və modeli ilə sayılır, günlük limiti bitən model bir saat soruşulmur, qeyri-vacib iş (GEMINI_QEYRI_VACIB=1) pay dolanda çağırmır.
// --- Cavab keşi (koordinator, 2026-12-02 — kvota tədbiri 4: «namizəd üzrə cavab keşi») --------------------------------------------
// Eyni namizədin eyni sorğusu (mətn + kadrlar — bütün gövdənin heşi) KES_SAAT saat ərzində Gemini-yə ikinci dəfə getmir: namizəd sonrakı
// qapıda (pay, fasilə, örtük) dayananda növbəti dövrədə eyni sual yenidən verilirdi. Yalnız çağıran açıq istəyəndə (info.kes — ilk sual:
// seçim/mətn sorğuları və kadr yoxlaması; düzəliş, təkrar və redaktor sorğuları keşlənmir, onlar fərqli cavab üçün təkrarlanır) və yalnız
// JSON kimi oxunan cavab saxlanır. Keşdən cavab sayılmır (kvotadan yemir), jurnalda «keşdən». Dəftərin yanında (.sosial-video/gemini-kes.json:
// canlı iş yazır, önizləmə keşdən oxuyur); GEMINI_SAY_FAYL yoxdursa (testlər, yerli iş) keş yoxdur. Söndürmək: GEMINI_KES=0.
const KES_SAAT = 6, KES_MAX = 300, KES_RAW_MAX = 30000;
const kesFayl = env => (env.GEMINI_SAY_FAYL && env.GEMINI_KES !== "0" ? path.join(path.dirname(env.GEMINI_SAY_FAYL), "gemini-kes.json") : "");
const kesAcar = body => require("crypto").createHash("sha1").update(body).digest("hex").slice(0, 24);
function kesOxu(fayl, now = Date.now()) {
  let j = {};
  try { j = JSON.parse(fs.readFileSync(fayl, "utf8")) || {}; } catch {}
  return Object.fromEntries(Object.entries(j).filter(([, v]) => v && typeof v.raw === "string" && now / 1000 - Number(v.t) < KES_SAAT * 3600));
}
function kesYaz(fayl, acar, raw, model, now = Date.now()) {
  try { JSON.parse(String(raw).replace(/^```(?:json)?\s*|\s*```$/g, "")); } catch { return; }   // JSON deyil — saxlanmır (növbəti dəfə yenidən soruşulsun)
  if (String(raw).length > KES_RAW_MAX) return;
  const j = kesOxu(fayl, now);
  j[acar] = { t: Math.floor(now / 1000), model, raw };
  const son = Object.entries(j).sort((a, b) => b[1].t - a[1].t).slice(0, KES_MAX);
  try { fs.mkdirSync(path.dirname(fayl), { recursive: true }); fs.writeFileSync(fayl, JSON.stringify(Object.fromEntries(son))); } catch {}
}
async function gemini(prompt, key, f, log, env = process.env, info = {}) {
  const say = Boolean(GS && env.GEMINI_SAY_FAYL), kim = say ? GS.cagiran() : "";   // çağıran: ilk gözləmədən əvvəl (yığın sonra itir)
  const kf = info?.kes ? kesFayl(env) : "";
  const kesBody = kf ? JSON.stringify(Array.isArray(prompt) ? prompt : [{ text: prompt }]) : "", acar = kf ? kesAcar(info?.kesId ? `${info.kesId}\u0001${kesBody}` : kesBody) : "";   // kesId: elementin nömrəsi (2026-12-09 — keş elementə bağlıdır)
  // Yoxlama köhnə keşə də aiddir. Yeni cavab qəbul olunmasa belə, onu
  // çağırana qaytarırıq ki, öz rədd və ya təkrar qaydasını tətbiq etsin.
  const kesQebul = raw => {
    if (typeof info?.kesQebul !== "function") return true;
    try { return info.kesQebul(raw) === true; } catch { return false; }
  };
  if (acar) {
    const h = kesOxu(kf)[acar];
    if (h && kesQebul(h.raw)) { log(`video: Gemini cavabı keşdən (${Math.round((Date.now() / 1000 - h.t) / 60)} dəq əvvəlki eyni sorğu, ${h.model}) — kvotadan yemir`); info.model = h.model; info.kes = "hit"; sonCavab = { model: h.model, raw: h.raw }; return h.raw; }
  }
  // Canlı montajda ayrı-ayrı 120 saniyəlik gözləmələr bütün işi
  // öldürə bilər. Vaxt bütün modellərə və açarlara birlikdə ayrılır.
  const kadr = info?.canliKadr === true;
  const son = kadr ? Date.now() + 55000 : Infinity;
  let natamam = false;
  const ms = await modelSiyahisi(key, f, kadr), listed = ms.flash;
  const TEZ = tezMi(env), tezMs = Number(env.GEMINI_TEZ_MS) || 25000, tezSon = Date.now() + (Number(env.GEMINI_TEZ_BUTCE_MS) || 60000);
  let order = [...new Set([env.GEMINI_MODEL, ...(listed.length ? listed : FALLBACK_MODELS)].filter(Boolean))];
  if (!kadr) order = order.slice(0,6);
  // Təcili: lite (ən sürətli, 500/gün) birinci, sonra flash; bu kvota günü hər açar üçün bitmiş modellər siyahıdan çıxır.
  if (TEZ || kadr) {
    const bitmis = m => say && (GS.acarlar(key, env) || [{ n: 1 }]).every(a => GS.bitibGun(adi0(m, a.n), { env }));
    const adi0 = (m, n) => (GS ? GS.acarAdi(m, n) : n > 1 ? `${m} (açar ${n})` : m);
    const lite = order.filter(m => /lite/.test(m)), flash = order.filter(m => !/lite/.test(m));
    order = kadr ? kadrSirasi(order,bitmis) : [...lite, ...flash].filter(m => !bitmis(m));
  }
  // Gemma — yalnız mətn sorğusu üçün son ehtiyat (FALLBACK_GEMMA-ya bax).
  const sekilli = Array.isArray(prompt) && prompt.some(p => p && (p.inline_data || p.inlineData));
  const gemmaOrder = kadr || env.GEMINI_GEMMA === "0" || sekilli || TEZ ? [] : (ms.gemma.length ? ms.gemma : FALLBACK_GEMMA);
  // Qeyri-vacib iş (gemini-say.cjs qeyriVacibAcar; koordinator, 2026-12-03): hər açar öz tutumu ilə — açar 1-in 80%-i, açar 2-nin 50%-i.
  // Seçilən açardan başqasına keçmir (429-da da): payı yalnız öz açarındandır.
  let qAcar = 0;
  if (say && env.GEMINI_QEYRI_VACIB === "1") {
    const q = GS.qeyriVacibAcar(order, { env });
    if (q.yox) { log(`video: Gemini çağırılmır (qeyri-vacib iş) — ${q.yox}`); return null; }
    qAcar = q.acar;
    if (qAcar === 2) log("video: qeyri-vacib iş — açar 1-in payı dolub, açar 2 ilə (onun ən çox 50%-i)");
  }
  const body = JSON.stringify({ contents: [{ role: "user", parts: Array.isArray(prompt) ? prompt : [{ text: prompt }] }],
    generationConfig: { temperature: 0.3, maxOutputTokens: 8000, responseMimeType: "application/json",
      ...(kadr && info.kadrSchema ? { responseSchema:info.kadrSchema } : {}) } });
  const bodyGemma = JSON.stringify({ contents: [{ role: "user", parts: Array.isArray(prompt) ? prompt : [{ text: prompt }] }],
    generationConfig: { temperature: 0.3, maxOutputTokens: 8000 } });   // JSON rejimi yoxdur
  const tried = [];
  // İkinci açar (gemini-say.cjs acarlar; sahib, 2026-12-03): yalnız birinci açar bu model üçün 429 «günlük limit» veribsə (indi və ya
  // dəftərdə) — ayrı say, ayrı «bitib». Secret yoxdursa siyahıda bir açar var, davranış əvvəlki kimidir.
  const acarList = (GS ? GS.acarlar(key, env) : [{ key, n: 1 }]).filter(a => !qAcar || a.n === qAcar);
  const adi = (model, n) => (GS ? GS.acarAdi(model, n) : n > 1 ? `${model} (açar ${n})` : model);
  for (const model of [...order, ...gemmaOrder]) for (const { key: kAcar, n: nAcar } of acarList) {
    const ad = adi(model, nAcar), gemma = /^gemma-/.test(model);
    if (pisAcar.has(nAcar)) continue;   // bu açar bu prosesdə işləmir (etibarsız və s.)
    // Açar 2: birinci açarın bu model üçün günlük limiti bitəndə — və ya birinci açar ümumiyyətlə işləmirsə.
    // Açar 3 (varsa) eyni qayda ilə: ondan əvvəlki açarlardan biri bu model üçün günlük limiti bitiribsə və ya işləmirsə.
    if (nAcar > 1 && qAcar !== nAcar && !acarList.some(a => a.n < nAcar && (pisAcar.has(a.n) || tried.some(t => t.startsWith(`${adi(model, a.n)}: 429 günlük limit`) || t === `${adi(model, a.n)}: günlük limit bitib (dəftər)`)))) continue;
    if (say && (TEZ || kadr ? GS.bitibGun(ad, { env }) : GS.bitib(ad, { env }))) { tried.push(`${ad}: günlük limit bitib (dəftər)`); continue; }
    if (TEZ && Date.now() > tezSon) { tried.push(`${ad}: təcili büdcə bitib`); break; }
    // Ehtiyat lite model (əsas lite bu çağırışda cavab vermədi — limit, 429, 5xx): 503-də daha çox təkrar (koordinator, 2026-12-02 — kvota
    // tədbiri 6). Ölçü (iş 46918387190, 16:00 UTC, gemini-3.1-flash-lite-a 24 sorğu, hədd 300 s): 3 uğurlu (9–49 s), 20 dəfə 503 «high
    // demand» (0,2–26 s-də), 1 dəfə 300 s-də də cavab yoxdur. Vaxt həddi (120 s) darboğaz deyil — uğurlu cavabların hamısı 50 s-dən tezdir,
    // ona görə dəyişmir; darboğaz 503-dür: 3 cəhddə uğur ~33%, 5 cəhddə ~49% (hər cəhd ~12,5%). Vaxt aşımı yenə təkrarlanmır.
    const ehtiyat = /lite/.test(model) && tried.some(t => /lite/.test(t)), cehd = TEZ ? 2 : gemma ? 2 : ehtiyat ? Math.max(3, Number(env.GEMINI_EHTIYAT_CEHD) || 5) : 3;
    const gozle = a => (TEZ ? wait(Number(env.GEMINI_TEZ_WAIT_MS ?? 1000)) : wait(Number(env.VIDEO_GEMINI_WAIT_MS ?? 10000) * (a + 1)));
    for (let attempt = 0; attempt < (kadr ? 1 : cehd); attempt++) {
      if (kadr && Date.now() >= son) break;
      if (TEZ && Date.now() > tezSon) { tried.push(`${ad}: təcili büdcə bitib`); break; }
      let r;
      const t0 = Date.now(), cagriLog = d => { if (env.GITHUB_ACTIONS === "true" || env.GEMINI_VAXT_LOG === "1") { const l = `video: Gemini çağırışı ${ad}${TEZ ? " (tez rejim)" : ""} cəhd ${attempt + 1} — ${((Date.now() - t0) / 1000).toFixed(1)} s: ${d}\n`; try { fs.writeSync(1, l); } catch {} } };
      try {
        // Birinci model ilişəndə 55 saniyənin ən azı 20 saniyəsi ehtiyata qalır.
        // Adi cavab 3–8 saniyə çəkir. Təzə xəbərdə ilk iki model uzun gözlənilmir:
        // 24 dekabrda asılı qalan birinci model hər dəfə 45–60 saniyə apardı.
        const tezHedd = Number(env.GEMINI_KADR_MS) || 0;
        const hedd = !kadr || model === order.at(-1) ? 45000 : tezHedd && order.indexOf(model) < 2 ? tezHedd : 30000;
        const vaxt = kadr ? { signal: AbortSignal.timeout(Math.max(1, Math.min(hedd, son - Date.now()))) }
          : { signal: AbortSignal.timeout(TEZ ? tezMs : 120000) };
        r = await f(`${GEMINI}/${model}:generateContent`, { method: "POST", body: gemma ? bodyGemma : body, ...vaxt,
          headers: { "x-goog-api-key": kAcar, "content-type": "application/json" } });
      } catch (e) { cagriLog(e?.name || "xəta"); tried.push(`${ad}: ${e?.name || "xəta"}`); break; }
      cagriLog(String(r.status));
      if (r.status === 429) {
        const q = await quota(r);
        tried.push(`${ad}: 429${q.daily ? ` günlük limit${q.limit ? ` ${q.limit}` : ""}` : ""}`);
        if (q.daily && say) GS.bitdi(ad, q.limit, { env });
        if (q.daily || kadr) break;
        await gozle(attempt); continue;
      }
      if (r.status >= 500) { tried.push(`${ad}: ${r.status}`); if (kadr) break; await gozle(attempt); continue; }
      if (!r.ok) {
        const ax = await acarXetasi(r);
        if (ax) {
          pisAcar.set(nAcar, ax);
          tried.push(`${ad}: açar işləmir (${ax})`);
          log(`::error::Gemini açarı ${nAcar} işləmir (${ax}) — bu işdə o açarla sorğu yoxdur${nAcar === 1 && env.GEMINI_API_KEY_2 ? ", açar 2 işlənir" : ""}; açarı yeniləyin (GEMINI_API_KEY${nAcar === 2 ? "_2" : ""})`);
          if (say) GS.acarXeta?.(nAcar, ax, { env });
        } else {
          tried.push(`${ad}: ${r.status}`);
          if (r.status === 404 && say) GS.yoxdur(ad, { env });   // bağlanmış model ehtiyat yerini tutmasın
        }
        break;
      }
      const j = await r.json().catch(() => ({}));
      const namized = j?.candidates?.[0];
      const parts = Array.isArray(namized?.content?.parts) ? namized.content.parts : [];
      // Ehtiyat model: əvvəlki «lite» model cavab vermədi (video xətti lite payına söykənir; flash modellərinin 20/günlük payını X yazıçısı
      // bitirir, onların keçilməsi adi haldır və sayılmır) — jurnalda və addımın xülasəsində görünür. Gemma: Gemini modellərinin hamısı.
      const eh = (gemma ? tried : tried.filter(t => /lite/.test(t))).join(", ");
      log(`video: ssenari modeli ${model}${gemma ? " — EHTİYAT GEMMA (Gemini modelləri cavab vermədi)" : ""}${nAcar === 2 ? (pisAcar.has(1) ? " — AÇAR 2 (birinci açar işləmir)" : " — AÇAR 2 (birinci açarın bu model üçün günlük limiti bitib)") : ""}${eh ? ` (ehtiyat: ${eh})` : ""}`);
      info.model = model; info.acar = nAcar; if (gemma) info.gemma = true;
      if (say) info.meqsed = GS.qeyd(ad, { env, kim, ehtiyat: eh });
      const cavab = parts.filter(p => p && !p.thought && typeof p.text === "string").map(p => p.text).join("");
      if (kadr && info.natamam) {
        // Xidmətin öz rəddi mətnsiz 200 ola bilər. Başqa modelə ötürmə.
        if (j?.promptFeedback?.blockReason || namized?.safetyRatings?.some(r => r?.blocked) ||
            (namized?.finishReason && !["STOP","MAX_TOKENS"].includes(namized.finishReason)))
          throw Object.assign(Error("Gemini kadr sorğusunu rədd etdi"), {code:"KADR_REDD"});
        if (info.natamam(cavab)) {
          // Eyni vaxt həddində yalnız bir əlavə cavab al. Boş 200-dən
          // sonra digər model də işləməsə, bunu xidmət kəsintisi sayma.
          if (natamam) throw Object.assign(Error("Gemini kadr cavabı natamamdır"), {code:"KADR_NATAMAM"});
          natamam = true;
          tried.push(`${ad}: natamam cavab`);
          break;
        }
      }
      sonCavab = { model, raw: cavab };
      if (acar && kesQebul(cavab)) kesYaz(kf, acar, cavab, model);
      return cavab;
    }
  }
  if (say) GS.alinmadi({ env });
  if (natamam) throw Object.assign(Error("Gemini kadr cavabı natamamdır"), {code:"KADR_NATAMAM"});
  log(`video: Gemini cavab vermədi (${tried.join(", ") || "model yoxdur"})`);
  return null;
}

// Mənbə səhifəsinin xəbər mətni: abzaslar (social.cjs pageParagraphs), başlığa yaxın yerdən; yoxdursa xülasə + izah.
function sourceText(a, page, fallback = "") {
  const paras = page ? S.pageParagraphs(page, dil().re.herf) : [];
  const text = clean(paras.join("\n"));
  return (text.length >= 200 ? text : clean([a.summary, fallback].filter(Boolean).join("\n"))).slice(0, SOURCE_MAX);
}

// Göstəriş azərbaycancadır (redaksiyanın dili); diktor mətninin dili, yad əlifba və nisbi gün sözləri profildən: {dil}, {yad}, {nisbi}, {etiket_dili}.
const PROMPT_SABLON = `Sən 8ulduz.az xəbər saytının video redaktorusan. Aşağıdakı xəbərdən qısa video xəbər (Reels, Shorts) üçün diktor mətni yaz.
Qaydalar:
- {dil}, 5–7 aydın cümlə (ən az 4), cəmi 450–700 simvol: xəbərin əsas faktları, təfərrüatları və nəticəsi. Başlığı təkrarlama: başlıq ekranda yazılır, oxunmur — birinci cümlə xəbərin əsasını özü desin.
- Yalnız aşağıdakı mənbə mətnindəki faktlar. Mətndə olmayan ad, rəqəm, tarix, səbəb, qiymət və ya rəy ƏLAVƏ ETMƏ.
- Rəqəmləri mənbədəki kimi rəqəmlə yaz. Keçid, emoji, nida və sual işarəsi{yad} yoxdur. {nisbi} yoxdur.
- Neytral xəbər dili. Ən vacib fakt birinci cümlədə. Şərh və qiymətləndirmə yoxdur.
- Adları inisialsız yaz: «Cey. Di. Vens» yox, «ABŞ vitse-prezidenti Vens»; «İ. Əliyev» yox, «İlham Əliyev».
${VQ.GOSTERIS}
{dilqayda}
Videonun görüntüsü üçün 6–8 ingiliscə axtarış ifadəsi də yaz (Pixabay video bankı, 2–4 söz) — montaj planı kimi, SIRA İLƏ: birinci
ifadə xəbərin əsas səhnəsidir (başlıq ekranda olanda, birinci cümlə ilə görünür), sonra diktor mətninin hər cümləsinə bir səhnə, cümlələrin sırası ilə.
Video bankında çox olan sadə səhnə yaz: 2–3 söz, adi isimlər ("police car lights", "crime scene tape", "night village road") —
çox xüsusi ifadə ("bullet holes car window") tapılmır, onda yanlış kadr gəlir. Hər ifadə xəbərin məkanını, mövzusunu, əşyalarını göstərən səhnədir, məsələn "Baku city skyline", "Hanoi street traffic", "cargo ship port", "oil pump jack", "snow mountain road".
Yer adı varsa onu yaz ("Istanbul Bosphorus", "Baku boulevard"). Bayraq yalnız ölkə adı ilə ("Azerbaijan flag"), "national flags" yox.
İnsanların xəbərdəki hərəkətini (görüş, əl sıxma, imza, çıxış) göstərən səhnə yazma: tamaşaçı onları xəbərin qəhrəmanı sanar.
Konkret tanınan insanların adını yazma. Xəbər cinayət, qəza, ölüm, xəstəlik, fəlakət, məhkəmə və ya münaqişə haqqındadırsa, yalnız
insansız səhnələr seç (bina, yol, polis maşınının işıqları, şəhər, təbiət, texnika).
"uygun": false YALNIZ xəbər protokol hadisəsidirsə: rəsmi görüş, qəbul, danışıqlar, telefon danışığı, təbrik, başsağlığı, təyinat, məktub
(ümumi kadr həmin adamları göstərirmiş kimi görünər). Qalan hər xəbər — true: cinayət, qəza, ölüm, yanğın, hadisə, idman, bəyanat, müsahibə,
iqtisadiyyat, qiymət, hava, təbiət, nəqliyyat, tikinti, texnologiya, müharibənin gedişi. Xəbər konkret bir adam haqqında olsa belə, səhnə
onu yox, mövzunu göstərir (atışma — "police car lights night", bəyanat sərhəd haqqında — "US Mexico border wall"). Şübhə olanda true.
"yer": xəbərin baş verdiyi və mətndə adı çəkilən konkret yerlər ingiliscə, Pixabay/Wikipedia yazılışı ilə, dəqiqdən ümumiyə:
məsələn ["Ganja City Stadium", "Ganja", "Azerbaijan"], ["Qardabani", "Georgia"], ["White House", "Washington", "United States"].
Yer yoxdursa []. Video əvvəlcə bu yerlərin əsl görüntüsü ilə axtarılır, başqa ölkənin və şəhərin tanınan görüntüsü götürülmür.
"etiket": postun 3 mövzu etiketi (hashtag), {etiket_dili} və ya xəbərdəki xüsusi adla, boşluqsuz, məsələn "futbol", "PremyerLiqa",
"Qarabağ", "neft", "hava". Partiya, siyasi şüar və təhqir yoxdur.
"qisa": ekranda iri hərflə yazılan qısa başlıq (sahib, 2026-11-29: başlıq 2 dəfə böyük; 2026-12-06: ən çox 2 sətir) — {dil}, 20–34 simvol, xəbərin əsası, tam sözlərlə, «…» və sonda nöqtə yoxdur.
Yalnız JSON qaytar, başqa heç nə: {"uygun": true, "text": "<diktor mətni>", "qisa": "<qısa başlıq>", "axtar": ["...", "..."], "yer": ["...", "..."], "etiket": ["...", "...", "..."]}

Başlıq: {title}
Bölmə: {bolme}
Mənbə mətni:
{source}`;
// Dil göstərişi (sahib, 2026-11-29): hər mətn göstərişinə düşür ({dilqayda}) — .github/dil/<kod>/gosteris.txt. Yalnız göstərişə güvənilmir:
// mətn onsuz da dil qapısından keçir (dilQapi). Bu dilin faylı yoxdursa boşdur.
const dilGosteris = (D = dil()) => { try { return fs.readFileSync(path.join(DY.KOK, D.kod, "gosteris.txt"), "utf8").trim(); } catch { return ""; } };
// Profilin dili ilə göstəriş ({title}, {bolme}, {source} ssenari()-də doldurulur). PROMPT — az profilininki (testlər oxuyur).
const yadQeyd = s => (s.yad_herf ? `, ${s.yad_herf_adi}` : "");
// Qısa başlıq (montaj iri başlığa sığmayanda işlədir; video-xeber.cjs prepare): 12–44 simvol, «…» yoxdur, sonda nöqtə yoxdur.
function qisaBasliq(s) {
  const t = dilLatin(clean(s)).replace(/[.!?;:,–—-]+$/u, "").trim();
  // Ekrana sığma (sahib, 2026-12-06: «başlığa 2 sətir (şrift ona uyğunlaşsın)»): video-xeber.cjs basliqSigir ilə 2 sətrə (ən kiçik ölçü
  // BASLIQ.min) sığmayan atılır (kəsilmir, «…» yoxdur) — qisaSigan yenisini istəyir.
  // Simvol həddi 44 → 70 (sahib, 2026-12-08: Şanlıurfa/bpthaber — Gemini-nin tam cümləsi «Motosikletçi barmağı qopan qızı xəstəxanaya
  // çatdırdı» (52 simvol) 44 həddinə görə atıldı, sonra söz sərhədində yarımçıq kəsildi). Əsl hədd ekrana sığmadır (basliqSigir, 2 sətir).
  return t.length >= 12 && t.length <= 70 && !/…|\.\.\./.test(t) && require("./video-xeber.cjs").basliqSigir(t) ? t : "";
}
// Qısa başlıq ekranda iri yazılır — dil qapısından keçməlidir (sahib, 2026-11-29: «Düzgün yazan … həll tap»). Böyük hərflə başlayır;
// sərt sinifdən söz, yazı səhvinə oxşayan və ya naməlum söz varsa qısa başlıq atılır: montaj tam başlığı (o, qapıdan keçib) yazır.
// Say qapısı (sahib, 2026-11-30: «"il ötür" yazılır. Neçə il ötür???? Belə səhv olmasın bir daha.»; iş 46401015253 — mənbə «5 il ötür»,
// Gemini-nin qısa başlığı «Qaraheybət qəzasından il ötür»). Qısa başlıq Gemini cavabının ayrı sahəsidir, başlıqdan ayrı yaranır:
//   - sayı bilinən saysız ifadə doldurulur («il ötür» → «5 il ötür»: say başlıqda, mətndə və ya mənbədə yazılıb, ya da tarixdən hesablanır);
//   - sayı bilinməyən saysız ifadə, başlıqda, mətndə və mənbədə olmayan rəqəm və ya ad, bağlayıcı ilə yarımçıq bitən cümlə — qısa başlıq
//     atılır: montaj tam başlığı yazır (o, qapıdan keçib).
// ctx: { title, text } — videonun başlığı və mətni (verilməsə yalnız mənbə ilə tutuşdurulur), log, tarix.
function qisaDilli(s, menbe = "", env = process.env, { title = "", text = "", log = () => {}, tarix } = {}) {
  const q = qisaBasliq(s), kod = dil().kod;
  if (!q || env.VIDEO_DIL_QAPI === "0" || !DY.varmi(kod)) return q;
  let b = q;
  try {
    const istinad = [title, text].filter(Boolean);
    b = DY.boyukBasla(q, { dil: kod });
    const d = DY.DS.doldur(b, { dil: kod, istinad, menbe, tarix });
    for (const x of d.duzelis) log(`video: say düzəlişi — qısa başlıq: «${x.evvel}» → «${x.sonra}» (${x.esas})`);
    b = d.text;
    const r = DY.yaziYoxla(b, { dil: kod, menbe, oxunus: false, istinad, tarix }), yumsaq = r.subheli.filter(x => DY.YUMSAQ.has(x.nov));
    const why = !qisaBasliq(b) ? `uzunluq ${b.length}` : !r.kecir ? r.sebeb : yumsaq.length ? DY.izah({ subheli: yumsaq })
      : istinad.length ? DY.DS.qisaUygun(b, { title, text, menbe, dil: kod }) : "";
    if (!why) return b;
    log(`video: qısa başlıq atıldı — «${b}»: ${why}`);
  } catch (e) { log(`video: qısa başlıq atıldı — «${b}»: yoxlama alınmadı (${String(e?.message || e).slice(0, 100)})`); }
  return "";
}
// Qısa başlığın ikinci cəhdi (sahib, 2026-12-06): cavabın «qisa»-sı atılıbsa (2 sətrə sığmır, dil qapısı, uzunluq) və tam başlıq da
// ən kiçik ölçüdə 2 sətrə sığmırsa — Gemini-dən bir dəfə daha qısa başlıq istənir, o da eyni qapılardan keçir (qisaDilli). Alınmasa "":
// seçim namizədi atır (sosial-video.cjs basliqXeta), montaj sığmayan başlıqla video hazırlamır.
const QISA_YENI = `Videonun ekranında iri hərflə yazılan qısa başlıq lazımdır. Əvvəlki variant qəbul olunmadı ({sebeb}).
Qayda: {dil}, 16–60 simvol, ekranda ən çox 2 sətir, xəbərin əsası, tam sözlərlə, yalnız aşağıdakı başlıq və mətndəki faktlar,
«…» və sonda nöqtə yoxdur. TAM CÜMLƏ olsun: kim nə etdi — sonunda feil (məs. «çatdırdı», «baş verdi»); feilsiz yarımçıq ifadə
(«…barmağı qopan qız uşağını») olmaz. Hal şəkilçiləri düzgün olsun (xəstəxanaya çatdırdı). Yalnız JSON qaytar: {"qisa": "..."}

Başlıq: {title}
Mətn: {text}`;
async function qisaSigan(s, menbe = "", env = process.env, ctx = {}, f = globalThis.fetch) {
  const log = ctx.log || (() => {}), q = qisaDilli(s, menbe, env, ctx), XV = require("./video-xeber.cjs");
  if (q) return q;
  if (XV.basliqSigir(ctx.title || "") || !env.GEMINI_API_KEY || !clean(ctx.title)) return "";   // tam başlıq sığırsa sorğu yoxdur (kvota)
  const evvel = clean(s), sebeb = !evvel ? "boş idi" : !qisaBasliq(evvel) ? `«${evvel}» ekranda 2 sətrə sığmır və ya uzunluğu uyğun deyil` : `«${evvel}» yoxlamadan keçmədi`;
  const prompt = QISA_YENI.replace("{sebeb}", sebeb).replace("{dil}", dil().ssenari.dil).replace("{title}", clean(ctx.title)).replace("{text}", clean(ctx.text).slice(0, 600));
  let raw = null;
  try { raw = await gemini(prompt, env.GEMINI_API_KEY, f, log, env); } catch {}
  let j = null;
  try { j = JSON.parse(String(raw ?? "").replace(/^```(?:json)?\s*|\s*```$/g, "")); } catch {}
  const yeni = qisaDilli(j?.qisa, menbe, env, ctx);
  log(yeni ? `video: qısa başlıq yenidən istənildi — «${yeni}»` : `video: qısa başlıq yenidən istənildi, alınmadı (${clean(j?.qisa) || "cavab yoxdur"})`);
  return yeni;
}
const promptOf = (D = dil()) => fmt(PROMPT_SABLON, { dilqayda: dilGosteris(D), dil: D.ssenari.dil, yad: yadQeyd(D.ssenari), nisbi: D.ssenari.nisbi_gun_misal, etiket_dili: D.ssenari.etiket_dili });
const PROMPT = promptOf(dil("az"));

// Kiril hərfinin latın oxşarı (lite modellər «ə» yerinə kiril «ә» yazır, 2026-11-22 beşinci nümunə). Qalan kiril hərfi yoxlamada düşür.
const LATIN = { "ә": "ə", "Ә": "Ə", "ө": "ö", "Ө": "Ö", "ү": "ü", "Ү": "Ü", "һ": "h", "Һ": "H", "ғ": "ğ", "Ғ": "Ğ", "а": "a", "е": "e", "о": "o",
  "р": "p", "с": "c", "у": "y", "х": "x", "і": "i", "ј": "j", "А": "A", "В": "B", "Е": "E", "К": "K", "М": "M", "Н": "H", "О": "O", "Р": "P",
  "С": "C", "Т": "T", "Х": "X", "І": "I", "Ј": "J" };
const latin = s => String(s).replace(/[әӘөӨүҮһҺғҒаеорсухіјАВЕКМНОРСТХІЈ]/g, ch => LATIN[ch]);
// Yalnız latın əlifbalı dildə (profil: ssenari.latin): kiril əlifbalı dildə «а», «е» öz hərfidir.
const dilLatin = s => (dil().ssenari.latin ? latin(s) : String(s));

// Diktor mətninin yoxlanması. Səbəb (sətir) və ya "" — keçdi.
const RQ = require("./reqem.cjs");   // 70,000 = 70 000 = 70 min; mənbədə sözlə yazılan rəqəm də sayılır (reqem.cjs)
// Rum rəqəmi (I–LXXXIX) → ədəd; düzgün yazılmayıbsa 0.
function roman(s) {
  const v = { I: 1, V: 5, X: 10, L: 50 };
  let n = 0;
  for (let i = 0; i < s.length; i++) n += v[s[i]] < (v[s[i + 1]] || 0) ? -v[s[i]] : v[s[i]];
  const back = x => [["L", 50], ["XL", 40], ["X", 10], ["IX", 9], ["V", 5], ["IV", 4], ["I", 1]].reduce((acc, [r, k]) => { while (x >= k) { acc += r; x -= k; } return acc; }, "");
  return n > 0 && back(n) === s ? n : 0;
}
// Şərh həddi (sahib, 2026-11-27: «belə çox qısa və şərhi çox az və başa düşülməyən olmasın videolar» — iki cümləlik X videosu
// Instagram və Facebook-dan silindi): diktor mətni ən az SERH_MIN.cumle cümlə və SERH_MIN.simvol simvol. X videosu seçimdə
// (video-dunya.cjs xHazirla) və «Videonu yoxla» addımında (sosial-video.yml, hava videosundan başqa hər video) yoxlanır.
const SERH_MIN = { cumle: 3, simvol: 180 };
// Oxunuşsuz video (orijinal səs + başlıq + qısa yazı; koordinator, 2026-12-01 — sahibin danışıqsız real kadr nümunələri: TMZ, çoban iti,
// çiyələk ferması): 27.11-in 3 cümlə / 180 simvol qaydası diktor oxuyan videoya aiddir, oxunuşsuz videoda 2 cümlə / 120 simvol.
const SERH_ORIJINAL = { cumle: 2, simvol: 120 };
// Qısa klip (sahib, 2026-12-09: @gazetory 15 s-lik yanardağ videosu «şərh azdır: 2 cümlə, 107 simvol» ilə düşdü): ən az simvol klipin uzunluğuna
// görə azalır — saniyədə 6 simvol (tamaşaçı 15 s-də ~90 simvol oxuyub dinləyir), 60-dan az olmaz, SERH_ORIJINAL-dan çox olmaz.
// Cümlə sayı dəyişmir. dur yoxdursa (≤ 0) əvvəlki hədd.
const serhOrijinalDur = dur => ({ ...SERH_ORIJINAL, simvol: Number(dur) > 0 ? Math.max(60, Math.min(SERH_ORIJINAL.simvol, Math.round(Number(dur) * 6))) : SERH_ORIJINAL.simvol });
function serhAzdir(text, h = SERH_MIN) {
  const t = String(text ?? "").replace(/\s+/g, " ").trim(), n = t ? t.split(/(?<=[.!?…])\s+(?=[\p{Lu}\d«"])/u).filter(Boolean).length : 0;
  return n < h.cumle || t.length < h.simvol ? `şərh azdır: ${n} cümlə, ${t.length} simvol (ən az ${h.cumle} cümlə, ${h.simvol} simvol)` : "";
}
// hed: başqa ölçülü mətn üçün hədlər (X videosunun qısa mətni, video-dunya.cjs xGenislet): { min, max, sentMin, sentMax }.
function checkText(text, source, a, policy = () => false, hed = {}) {
  const { min = TEXT_MIN, max = TEXT_MAX, sentMin = SENT_MIN, sentMax = SENT_MAX } = hed;
  if (text.length < min || text.length > max) return `uzunluq ${text.length} (${min}–${max})`;
  // «Cey. Di. Vens»: altyazı hər nöqtədə bölünür, «Di.» ekranda tək qalır (2026-11-22 nümunə videosu).
  if (/(?:^|[\s(])\p{Lu}\p{Ll}{0,2}\.\s+\p{Lu}\p{Ll}{0,2}\./u.test(text)) return "inisial";
  const sent = text.split(/(?<=[.!?…])\s+(?=[\p{Lu}\d«"])/u).filter(Boolean).length;
  if (sent < sentMin || sent > sentMax) return `cümlə sayı ${sent} (${sentMin}–${sentMax})`;
  const D = dil();
  if (D.re.yadHerf?.test(text)) return D.ssenari.yad_herf_adi;
  if (/https?:|www\.|[!?]/.test(text)) return "keçid, nida və ya sual";
  if (D.re.nisbiGun.test(text)) return "nisbi gün sözü";
  if (!D.re.herf.test(text)) return D.ssenari.dil_xetasi;
  // Mənbədəki rum rəqəmi də rəqəmdir: «XII turunda» → «12-ci tur» (2026-11-23: lite model belə yazdı, mətn rədd olunmuşdu).
  const have = new Set([...RQ.menbeReqem(source), ...(source.match(/\b[IVXL]{1,7}\b/g) || []).map(roman).filter(Boolean).map(String)]);
  const extra = RQ.reqemler(text).filter(n => !have.has(n));
  if (extra.length) return `mənbədə olmayan rəqəm: ${extra.slice(0, 3).join(", ")}`;
  // Media qaydası (sahib, 2026-11-27: «Hamısını əlavə et»; video-qayda.cjs): diktor mətni və videonun başlığı birlikdə. Xəbər videosunun
  // başlığı mənbədəndir — qaydanı pozan başlıqla video olmur.
  const mq = VQ.yoxla([clean(a?.title), text].filter(Boolean).join(". "), D);
  if (mq) return `media qaydası: ${mq}`;
  if (policy({ ...a, summary: text })) return "saytın qaydasından keçmir";
  // Dil qapısı (sahib, 2026-11-29; dil-yoxla.cjs): ən sonda — düzəlişə yalnız qalan hər yoxlamadan keçən mətn qayıdır (dilDovresi).
  // hed.dilMenbe: dil qapısının mənbəsi rəqəm yoxlamasının mənbəsindən fərqlidirsə (X videosu: rəqəm öz izahımızda da ola bilər, amma
  // izah yoxlanan mətnin özüdür — onun sözü «mənbədə var» sayılmamalıdır).
  const dq = dilQapi(clean(a?.title), text, hed.dilMenbe ?? source, undefined, clean(a?.source));
  if (dq && !dq.kecir) return `dil: ${dq.sebeb}`;
  return "";
}

// --- Dil qapısı ----------------------------------------------------------------------------------------------------------------
// Sahib, 2026-11-29: «Türk videoda daşqın yerinə taşkın yazır və oxuyur. Başqa videoda COP 31 cop oxuyur və digər çoxlu səhvlər var.
// … Düzgün yazan və oxuyan birdəfəlik həll tap.» Ölçü (22–29.11, 179 video): 18-də türkcə söz, nöqtəsiz yazı və ya hərf səhvi vardı,
// beşi bütöv türkcə və ya «ə»-siz idi. Göstəriş (prompt) bunu saxlamır — qapı deterministikdir (dil-yoxla.cjs: lüğət, şəkilçi
// qaydaları, türk söz siyahısı; model və şəbəkə yoxdur). Başlıq və mətn yoxlanır; ad mənbə mətnində varsa şübhəli sayılmır.
//   dilQapi()     { kecir, sebeb, subheli, duzelt } | null (bu dilin lüğəti yoxdur və ya VIDEO_DIL_QAPI=0). Lüğət oxunmasa keçmir.
//   dilDovresi()  «dil: …» ilə rədd olunan mətn Gemini-yə şübhəli sözlərlə qayıdır (DIL_CEHD dəfə), sonra çağıranın BÜTÜN
//                 yoxlamaları yenidən işləyir (rəqəm mənbədə olmalıdır, media qaydası, saytın qaydası). Yenə keçmirsə video yoxdur.
const DIL_CEHD = 2;
// baglam: hesabın və ya mənbənin adı («NBA (X)») — idman növünü tanımaq üçün (dil-yoxla.cjs «İdman terminləri»).
function dilQapi(title, text, source, env = process.env, baglam = "") {
  if (env.VIDEO_DIL_QAPI === "0") return null;
  const kod = dil().kod;
  if (!DY.varmi(kod)) return null;
  try { return DY.metnYoxla({ basliq: title || "", metn: text || "", menbe: `${source || ""}\n${title || ""}` }, { dil: kod, baglam }); }
  catch (e) { return { kecir: false, sebeb: `yoxlama alınmadı (${String(e?.message || e).slice(0, 120)})`, subheli: [], xeta: true }; }
}
const DIL_PROMPT = `Sən 8ulduz.az saytının Azərbaycan dili redaktorusan. Aşağıda qısa video xəbərin başlığı və diktor mətni var (mətn ekranda yazılır və oxunur).
Yoxlama bu sözləri tapıb:
{sozler}
Yalnız bu sözləri düzəlt:
- türkcə söz: Azərbaycan ədəbi dilindəki qarşılığı ilə əvəz et («taşkın» → «daşqın», «dere» → «dərə», «ilçe» → «rayon», «için» → «üçün»). Türk yer və şəxs adları Azərbaycan yazılışı ilə: «Gürcistan» → «Gürcüstan», «Filistin» → «Fələstin».
- hərf səhvi və ya nöqtəsiz yazılış: ə, ı, ö, ü, ş, ç, ğ hərflərini yerinə qoy («muddetde» → «müddətdə», «Istanbulun» → «İstanbulun»).
- mətn Azərbaycan dilində deyil: bütün mətni Azərbaycan ədəbi dilinə çevir, faktları dəyişmə.
- oxunuşu bilinməyən qısaltma: qısaltmanın özünü yazma, açılışını Azərbaycan dilində tam yaz («CGT» → «Ümumi Əmək Konfederasiyası»); açılışını bilmirsənsə ümumi adla əvəz et («həmkarlar ittifaqı»). Böyük hərflə yazılmış adi sözü kiçik hərflə yaz.
- oxunuşu bilinməyən yazılış, xarici yazılışlı ad: Azərbaycan hərfləri ilə, deyildiyi kimi yaz («Beach Boys» → «Biç Boyz», «Juniors» → «Xuniors»).
- yazı səhvi ola bilər, lüğətdə yoxdur: səhvdirsə düzəlt; düzgün söz və ya düzgün addırsa toxunma.
Qalan hər şey olduğu kimi qalsın: faktlar, rəqəmlər, adlar, cümlələrin sayı və sırası. Siyahıda olmayan sözə və ada toxunma: şəxs, klub və yer adının hərflərini dəyişmə («Enzo» «Enzo» qalır). Yeni fakt, rəqəm, ad və ya söz əlavə etmə.{yad}
Yalnız JSON qaytar: {"title": "<başlıq>", "text": "<mətn>"}

Başlıq: {title}
Mətn: {text}`;
const dilPromptOf = (title, text, r, D = dil()) => DIL_PROMPT.replace("{sozler}", () => r.subheli.filter(x => !DY.OZU.has(x.nov)).map(x => `- «${x.soz}»: ${DY.NOV_AD[x.nov]}${x.teklif ? ` (ola bilsin: ${x.teklif})` : ""}`).join("\n"))
  .replace("{yad}", yadQeyd(D.ssenari) ? ` Yad əlifba${yadQeyd(D.ssenari)} yoxdur.` : "").replace("{title}", () => title).replace("{text}", () => text);
// Gemini-dən düzəliş: { title, text } və ya null (cavab yoxdur, JSON deyil).
async function dilDuzelt(title, text, r, { env = process.env, fetch: f = globalThis.fetch, log = console.log } = {}) {
  if (!env.GEMINI_API_KEY) return null;
  const raw = await gemini(dilPromptOf(title, text, r), env.GEMINI_API_KEY, f, log, env);
  if (raw == null) return null;
  let j = null;
  try { j = JSON.parse(String(raw).replace(/^```(?:json)?\s*|\s*```$/g, "")); } catch {}
  const t = dilLatin(clean(j?.text)), b = dilLatin(clean(j?.title)).replace(/[.!?…]+$/, "");
  return t ? { title: b || title, text: t } : null;
}
// yoxla(title, text) → səbəb və ya "" (çağıranın bütün yoxlamaları, checkText daxil). basliq: false — başlıq mənbənindir, dəyişmir.
// → { title, text, why, duzeldi }. Jurnal sətirləri həftəlik hesabatın (dil-lugat.cjs hesabat) mənbəyidir: «video: dil qapısı — …».
// Say qapısının doldurması (dil-yoxla.cjs DS.doldur): sayı bilinən saysız ifadəyə say yazılır — «illər ötür» → «5 il ötür». Say yalnız
// mənbədə, mətndə və ya başlıqda yazılandan və ya tarixdən hesablanandan gəlir; bilinmirsə mətn dəyişmir və qapıda «say» sinfi ilə
// saxlanır. Deterministikdir, Gemini-yə getmir. Mətndə hesablanmış (mənbədə yazılmayan) rəqəm checkText-in «mənbədə olmayan rəqəm»
// qaydasından keçmir — belə mətnlə video olmur; başlıqda hesablanmış say yazılır. basliq: false — başlıq mənbənindir, dəyişmir.
function sayDoldur(title, text, source, { env = process.env, log = console.log, basliq = true, tarix, baglam = "" } = {}) {
  if (env.VIDEO_DIL_QAPI === "0" || !DY.varmi(dil().kod)) return { title, text };
  try {
    const kod = dil().kod, yaz = (ad, d) => { for (const x of d.duzelis) log(`video: say düzəlişi — ${ad}: «${x.evvel}» → «${x.sonra}» (${x.esas})`); return d.text; };
    text = yaz("mətn", DY.DS.doldur(text, { dil: kod, istinad: [title], menbe: source, tarix, baglam }));
    if (basliq) title = yaz("başlıq", DY.DS.doldur(title, { dil: kod, istinad: [text], menbe: source, tarix, baglam }));
  } catch {}                                                                             // say.txt oxunmasa doldurulmur; qapı (dilQapi) onsuz da bağlıdır
  return { title, text };
}
const sayQalir = r => Boolean(r?.subheli?.some(x => DY.OZU.has(x.nov)));
// qapi: true — dil qapısının hökmü bağlayıcıdır (çağıranın yoxla()-sı onu özü yoxlamır). Tərcümə altyazıları üçün: 2026-12-01, iş
// 46621986757 — altyazının yoxla()-sı yalnız qaydaları (yad hərf, qan, müxalifət) yoxlayırdı, dil qapısı «vurarsə»ni (və daha üç
// naməlum sözü) tapıb düzəlişə göndərdi, model «mətn dəyişmədi» dedi və altyazı qapıdan keçməmiş halda videoya getdi.
// --- Gemma-nın mətni (koordinator, 2026-12-03, PR #658: «ehtiyat kimi həm mətn, həm hə/yox üçün qalsın, şərtlə: Gemma-nın yazdığı mətn
// adi dil qapısından keçsin, mənbəni sözbəsöz köçürmə yoxlamasından da; mətndə "mənbənin cümləsi" çoxdursa yalnız hə/yox üçün işlət;
// jurnalda ölçmək üçün "gemma" işarəsi»). Canlı sınaq (iş 47065858170): Gemma düzgün azərbaycanca yazır, amma cümləni çox vaxt
// mənbədən götürür. Hər mətn yolu (ssenari, dünya, hesab, kanal, mənbə, yazı) dilDovresi-dən keçir — yoxlama burada, bir yerdədir:
//   - mətn son Gemma cavabının içindədirsə (gemmaYazdi) əvvəl köçürmə ölçülür (kocurme): mənbənin cümləsi — 6 və daha çox sözlü
//     cümlənin 4 sözlük ardıcıllıqlarının ən az 80%-i mənbədə var. Belə cümlə yarıdan çoxdursa (VIDEO_GEMMA_KOCURME, 0,5) mətn rədd
//     olunur: Gemma bu xəbərdə yalnız hə/yox cavabı vermiş olur, video bu mətnlə olmur. VIDEO_GEMMA_METN=0 — Gemma-nın heç bir mətni.
//   - qalan mətn adi dil qapısından keçir (dəyişməyib), sonda bir sətir: «video: gemma — <model>: dil qapısı keçdi/saxladı, mənbənin
//     cümləsi a/b (p%)». Hə/yox cavabı mətn deyil, bu yoldan keçmir; onu modelin sətri göstərir («EHTİYAT GEMMA»).
const KOCURME = { n: 4, cumle: 0.8, max: 0.5, minSoz: 6 };
function kocurme(text, source, { max = KOCURME.max } = {}) {
  const loc = dil().locale || "az";
  const sozler = s => String(s ?? "").toLocaleLowerCase(loc).replace(/[^\p{L}\p{N}]+/gu, " ").trim().split(" ").filter(Boolean);
  const m = sozler(source), var_ = new Set(), ard = w => Array.from({ length: Math.max(0, w.length - KOCURME.n + 1) }, (_, i) => w.slice(i, i + KOCURME.n).join(" "));
  for (const x of ard(m)) var_.add(x);
  const cumleler = String(text ?? "").split(/(?<=[.!?…])\s+/u).map(sozler).filter(w => w.length >= KOCURME.minSoz);
  const say = cumleler.filter(w => { const a = ard(w); return a.filter(x => var_.has(x)).length / a.length >= KOCURME.cumle; }).length;
  return { say, cemi: cumleler.length, faiz: cumleler.length ? Math.round((100 * say) / cumleler.length) : 0, cox: cumleler.length > 0 && say / cumleler.length > max };
}
// Mətn son cavabın (Gemma) içindədirsə modelin adı, yoxsa "". Müqayisə hərf və rəqəmlə (JSON qaçışı, boşluq, çərçivə fərq etmir).
const herfli = s => String(s ?? "").toLocaleLowerCase("az").replace(/[^\p{L}\p{N}]+/gu, "");
function gemmaYazdi(text) {
  if (!sonCavab || !/^gemma-/.test(sonCavab.model)) return "";
  const t = herfli(text).slice(0, 60);
  return t.length >= 20 && herfli(sonCavab.raw).includes(t) ? sonCavab.model : "";
}
async function dilDovresi(title, text, source, yoxla, o = {}) {
  const gm = gemmaYazdi(text);
  if (!gm) return dilDovresiIc(title, text, source, yoxla, o);
  const env = o.env || process.env, log = o.log || console.log;
  const k = kocurme(text, source, { max: Number(env.VIDEO_GEMMA_KOCURME) > 0 ? Number(env.VIDEO_GEMMA_KOCURME) : KOCURME.max });
  const olcu = `mənbənin cümləsi ${k.say}/${k.cemi} (${k.faiz}%)`;
  const yox = env.VIDEO_GEMMA_METN === "0" ? "Gemma-ya mətn yazdırılmır (VIDEO_GEMMA_METN=0)" : k.cox ? `${olcu} — mənbəni köçürür` : "";
  if (yox) { log(`video: gemma — ${gm}: mətn rədd, ${yox}; Gemma bu xəbərdə yalnız hə/yox üçündür`); return { title, text, why: `gemma: ${yox}`, duzeldi: false }; }
  const d = await dilDovresiIc(title, text, source, yoxla, o);
  log(`video: gemma — ${gm}: dil qapısı ${d.why ? `saxladı (${String(d.why).replace(/^dil: /, "").slice(0, 160)})` : `keçdi${d.duzeldi ? " (düzəlişlə)" : ""}`}, ${olcu}`);
  return d;
}
async function dilDovresiIc(title, text, source, yoxla, { env = process.env, fetch: f = globalThis.fetch, log = console.log, basliq = true, tarix, baglam = "", qapi = false } = {}) {
  if (qapi) {
    const oz = yoxla;
    yoxla = (b, t) => { const w = oz(b, t); if (w) return w; const q = dilQapi(b, t, source, env, baglam); return q && !q.kecir ? `dil: ${q.sebeb}` : ""; };
  }
  // Başlıq böyük hərflə başlayır (2026-11-29, canlı: «aktyor Şahin Nəsirov küçə həyatı yaşayır» paylaşıldı) — deterministik düzəliş.
  if (basliq && env.VIDEO_DIL_QAPI !== "0" && DY.varmi(dil().kod)) title = DY.boyukBasla(title, { dil: dil().kod });
  ({ title, text } = sayDoldur(title, text, source, { env, log, basliq, tarix, baglam }));
  // Türkcə sözün bilinən Azərbaycan qarşılığı (dil-yoxla.cjs turkDuzelt, turk.txt «tünel → tunel»): Gemini-dən əvvəl deterministik
  // dəyişir — «tünelin» → «tunelin». Qarşılığı olmayan türk sözü əvvəlki kimi Gemini düzəlişinə gedir (sahib, 2026-12-08).
  let turkDuzeldi = false;
  if (env.VIDEO_DIL_QAPI !== "0") {
    const td = x => { try { return DY.turkDuzelt(x, { dil: dil().kod }); } catch { return { text: x, duzelis: [] }; } };
    const tt = td(text); text = tt.text;
    const tb = basliq ? td(title) : { title, duzelis: [] }; if (basliq) title = tb.text;
    const dz = [...(basliq ? tb.duzelis : []), ...tt.duzelis];
    if (dz.length) log(`video: türkcə söz düzəlişi — ${dz.slice(0, 6).map(x => `«${x.evvel}» → «${x.sonra}»`).join("; ")}`);
    turkDuzeldi = dz.length > 0;
  }
  let why = yoxla(title, text), n = 0, duzeldi = false;
  if (why && !/^dil: /.test(why)) return { title, text, why, duzeldi };
  let r = dilQapi(title, text, source, env);
  if (!r) return { title, text, why, duzeldi };
  if (r.xeta) { log(`video: dil qapısı — saxlandı: ${r.sebeb}`); return { title, text, why: why || `dil: ${r.sebeb}`, duzeldi }; }
  if (r.subheli.length) log(`video: dil qapısı — şübhəli: ${DY.izah(r)}`);
  // Sərt sinif: DIL_CEHD dəfə. Yalnız qeyd (yazı səhvinə oxşayan, naməlum söz, xarici yazılışlı ad): bir dəfə, alınmasa əvvəlki mətn qalır.
  // Sayı bilinməyən saysız ifadə («il ötür») qalıbsa mətn Gemini-yə getmir: modeldən rəqəm istənilmir, sorğu da xərclənmir.
  while (r.duzelt && !sayQalir(r) && n < (r.kecir ? 1 : DIL_CEHD)) {
    n++;
    const g = await dilDuzelt(title, text, r, { env, fetch: f, log });
    if (!g) { log("video: dil düzəlişi alınmadı (Gemini cavab vermir və ya JSON deyil)"); break; }
    let b2 = basliq ? g.title : title, t2 = g.text;
    // Adların qorunması (dil-yoxla.cjs adQoru; 2026-11-30, iş 46350760548: «Enzo» → «Enso»): düzəliş istənməyən sözün sübutsuz əvəzi
    // geri qaytarılır; əvvəlki mətndə və mənbədə olmayan yeni ad yaranıbsa düzəliş rədd olunur. Alət işləməsə düzəliş qəbul olunmur.
    let q;
    try { q = DY.adQoru({ title, text }, { title: b2, text: t2 }, { subheli: r.subheli, menbe: `${source || ""}\n${title || ""}`, dil: dil().kod }); }
    catch (e) { log(`video: dil düzəlişi ${n} — rədd edildi: adların yoxlanması alınmadı (${String(e?.message || e).slice(0, 100)})`); break; }
    if (q.qaytarildi.length) log(`video: dil düzəlişi ${n} — ad qorundu: ${q.qaytarildi.slice(0, 6).map(([y, x]) => `«${y}» → «${x}»`).join("; ")}`);
    if (q.yeni.length) {
      log(`video: dil düzəlişi ${n} — rədd edildi: əvvəlki mətndə və mənbədə olmayan yeni ad (${q.yeni.slice(0, 6).map(x => `«${x}»`).join(", ")})`);
      if (r.kecir) break;
      continue;
    }
    // Müraciət adın hissəsidir (dil-yoxla.cjs MURACIET; 2026-12-01, iş 46711079206: «Ms. Rachel» → «Mister Rachel»).
    if (q.muraciet?.length) {
      log(`video: dil düzəlişi ${n} — rədd edildi: müraciət dəyişdi (${q.muraciet.slice(0, 3).join("; ")})`);
      if (r.kecir) break;
      continue;
    }
    b2 = q.title; t2 = q.text;
    // Düzəliş başlığa rəqəm əlavə edə bilməz (mətnin rəqəmini checkText mənbə ilə yoxlayır; başlığınkını — bu sətir).
    if (basliq) {
      const var_ = DY.DS.reqemler(`${title}\n${text}\n${source || ""}`), yeni = [...DY.DS.reqemler(b2)].filter(x => !var_.has(x));
      if (yeni.length) {
        log(`video: dil düzəlişi ${n} — rədd edildi: başlıqda əvvəlki mətndə və mənbədə olmayan rəqəm (${yeni.slice(0, 3).join(", ")})`);
        if (r.kecir) break;
        continue;
      }
    }
    ({ title: b2, text: t2 } = sayDoldur(b2, t2, source, { env, log, basliq, tarix, baglam }));
    // Gemini düzəlişi türk sözünü geri qaytara bilər: bilinən qarşılıq yenə deterministik yazılır.
    if (env.VIDEO_DIL_QAPI !== "0") { try { t2 = DY.turkDuzelt(t2, { dil: dil().kod }).text; if (basliq) b2 = DY.turkDuzelt(b2, { dil: dil().kod }).text; } catch {} }
    if (b2 === title && t2 === text) { log(`video: dil düzəlişi ${n} — mətn dəyişmədi`); break; }
    const why2 = yoxla(b2, t2), r2 = dilQapi(b2, t2, source, env);
    if (!why2) {
      title = b2; text = t2; why = ""; duzeldi = true; r = r2 || r;
      log(`video: dil düzəlişi ${n} — keçdi`);
      break;
    }
    log(`video: dil düzəlişi ${n} — yenə keçmir (${why2})`);
    if (r.kecir || !/^dil: /.test(why2) || !r2 || r2.xeta) break;         // əvvəlki mətn keçirdi və ya yeni mətn başqa yoxlamadan düşdü
    title = b2; text = t2; why = why2; r = r2;
  }
  if (why) log(`video: dil qapısı — saxlandı: ${why.replace(/^dil: /, "")}`);
  else log(`video: dil qapısı — keçdi${duzeldi ? " (düzəlişlə)" : ""}, ${r.soz} söz${r.subheli.length ? `; qeyd: ${DY.izah(r)}` : ""}`);
  return { title, text, why, duzeldi: duzeldi || turkDuzeldi };
}

// Mövzu etiketləri (sahib 2026-11-23: «tam professional»; kəşf üçün): «#» atılır, yalnız hərf, rəqəm, «_», 2–30 simvol, ən çox 3,
// təkrarsız; ümumi etiketlər (#8ulduz #xəbərlər #Azərbaycan) postda onsuz da var. Kiril oxşarı latına çevrilir, qalan kiril atılır.
// Ümumi etiketlər, yad əlifba və kiril→latın çevirməsi profildəndir (ssenari.etiket_umumi, yad_herf, latin).
function hashtags(list) {
  const D = dil(), lc = s => s.toLocaleLowerCase(D.locale), base = new Set(D.ssenari.etiket_umumi), out = [];
  for (const x of Array.isArray(list) ? list : []) {
    const t = dilLatin(String(x ?? "")).replace(/^#+/, "").replace(/[^\p{L}\p{N}_]/gu, "");
    if (t.length < 2 || t.length > 30 || D.re.yadHerf?.test(t) || base.has(lc(t))) continue;
    if (!out.some(o => lc(o) === lc(t))) out.push(t);
  }
  return out.slice(0, 3);
}

// Axtarış ifadələri: yalnız latın hərfi, 2–5 söz, ən çox 8 (montaj planı: başlıq + hər cümlə), sıra saxlanır, təkrarsız.
function queries(list) {
  const out = [];
  for (const q of Array.isArray(list) ? list : []) {
    const s = clean(q).replace(/[^A-Za-z \-']/g, " ").replace(/\s+/g, " ").trim().toLowerCase();
    const n = s.split(" ").length;
    if (s.length >= 3 && s.length <= 60 && n <= 5 && !out.includes(s)) out.push(s);
  }
  return out.slice(0, 8);
}
// Gemini olmayanda bölməyə görə ümumi səhnələr (insansız; Pexels-də çox klip olanlar).
const EHTIYAT = {
  // Yer adı yoxdur: ehtiyat səhnə xəbərin harada olduğunu bilmir (2026-11-23: Gürcüstan xəbərinin başlığında Bakı göründü).
  siyaset: ["government building", "parliament building", "city skyline night", "conference microphones"],
  prezident: ["government building", "parliament building", "city skyline night", "conference microphones"],
  iqtisadiyyat: ["business district skyline", "cargo ship port", "stock market screen", "factory production line"],
  idman: ["football stadium", "sports stadium lights", "running track", "football ball grass"],
  dunya: ["world globe", "city skyline night", "airport airplane", "world map"],
  texnologiya: ["technology circuit", "data center servers", "smartphone screen", "code on screen"],
  elm: ["science laboratory", "microscope laboratory", "space stars", "technology circuit"],
  hadise: ["police car lights night", "city street night", "emergency lights", "road traffic night"],
  cemiyyet: ["city street people walking", "city lights night", "residential buildings", "city street traffic"],
  medeniyyet: ["theater stage lights", "museum hall", "old city architecture", "concert stage lights"],
  // Maraqlı video (video-maraqli.cjs): ümumi səhnə yoxdur — gepard haqqında videoda şəhər görünməsin; klip azdırsa mövzu ötürülür.
  maraqli: [],
};
const ehtiyat = a => EHTIYAT[a.category] || ["city skyline night", "city street traffic", "city lights night", "clouds timelapse"];

// Protokol xəbəri (görüş, qəbul, telefon danışığı, təbrik, başsağlığı): ümumi kadr həmin adamları göstərirmiş kimi görünər —
// belə xəbərdən video hazırlanmır (2026-11-22 nümunə videosu: Prezidentin qəbulu, fonda yad əl sıxma və göy). Gemini də yoxlayır («uygun»).
// Sözlər profildədir (ssenari.protokol): başlıq videonun dilindədir.
const protokol = a => a?.category === "prezident" || dil().re.protokol.test(clean(a?.title));

// Ssenari: { text, axtar, uygun: true } — mətn hazırdır; { uygun: false, sebeb } — bu xəbərdən video olmur (kadrla göstərilmir,
// mənbə qısadır, mətn yoxlamadan keçmədi), başqa xəbər seçilir; null — Gemini işləmir (açar yoxdur, limit bitib): bu dövrədə video yoxdur.
// Sahib, 2026-11-22: mənbənin öz cümlələri və ümumi kadrla video «biabırçılıqdır» — Gemini-siz video paylaşılmır.
// seqmentler, yaziDil: mənbə klipində xarici danışıq (video-yazi.cjs) — hər hissəsi bu sorğunun içində tərcümə olunur (sahib, 2026-12-01:
// «Axıra qədər bütün tərcümə verilməlidir»); tərcümə alınmasa (əhatə < 90%, rəqəm, dil, qayda) xəbər videosu olmur.
async function ssenari(a, page, { env = process.env, fetch: f = globalThis.fetch, policy = () => false, log = console.log, fallback = "", seqmentler = [], yaziDil = "", fayl = "" } = {}) {
  const key = env.GEMINI_API_KEY;
  if (!key) { log("video: GEMINI_API_KEY yoxdur — ssenari yazılmır"); return null; }
  const source = sourceText(a, page, fallback);
  if (source.length < 120) { log("video: mənbə mətni qısadır — başqa xəbər"); return { uygun: false, sebeb: "mənbə qısadır" }; }
  const VY = require("./video-yazi.cjs");
  const tq = seqmentler.length ? `\n${VY.tercumeQayda({ dil: yaziDil }, dil())}${VY.tercumeBlok(seqmentler)}\nJSON cavaba "tercume" massivini də əlavə et: [${seqmentler.map(() => '"..."').join(", ")}].\n` : "";
  const prompt = promptOf().replace("{title}", clean(a.title)).replace("{bolme}", clean(a.bolme || a.category || "")).replace("{source}", source) + tq;
  const raw = await gemini(prompt, key, f, log, env, { kes: true, kesId: a?.id || "" });   // cavab keşi: xəbərin ilk ssenari sualı
  if (raw == null) return null;
  let j = null;
  try { j = JSON.parse(String(raw).replace(/^```(?:json)?\s*|\s*```$/g, "")); } catch {}
  if (j?.uygun === false) { log("video: Gemini — xəbəri ümumi kadrla yanıltmadan göstərmək olmur (görüş, qəbul), başqa xəbər"); return { uygun: false, sebeb: "kadrla göstərilmir" }; }
  let text = dilLatin(clean(j?.text));
  // Dil qapısı: başlıq mənbənindir (dəyişmir), mətn şübhəli sözlərlə Gemini-yə qayıda bilər (dilDovresi).
  const src = `${source}\n${clean(a.title)}`;
  const d = text ? await dilDovresi(clean(a.title), text, src, (b, t) => checkText(t, src, a, policy), { env, fetch: f, log, basliq: false }) : { why: "cavab boşdur və ya JSON deyil" };
  const why = d.why;
  if (why) { log(`video: Gemini mətni qəbul olunmadı (${why}) — başqa xəbər`); return { uygun: false, sebeb: why }; }
  text = d.text;
  let tercume = null;
  if (seqmentler.length) {
    const yad = dil().re?.yadHerf;
    const tYox = t => (yad?.test(t) ? "tərcümədə yad hərf" : /@|#|https?:/.test(t) ? "@hesab, heşteq və ya keçid" : policy({ ...a, summary: t }) ? "saytın qaydasından keçmir" : "");
    const menbe = seqmentler.map(h => h.m).join(" ");
    const trYoxla = (arr, sg = seqmentler, o = {}) => VY.tercumeYoxla(arr, sg, { qayda: t => tYox(dilLatin(t)), ...o, dovre: t => dilDovresi(clean(a.title), dilLatin(t), menbe, (b, tt) => tYox(tt), { env, fetch: f, log, basliq: false, qapi: true }),
      kecirmi: t => { const q = dilQapi(clean(a.title), dilLatin(t), menbe); return !q || (q.kecir === true && !q.xeta); } });
    const tr = await trYoxla(j?.tercume);
    if (tr.yox) { log(`video: ${tr.yox} — başqa xəbər`); return { uygun: false, sebeb: tr.yox }; }
    // Tərcümənin mənası (VY.tercumeMena; koordinator, 2026-12-02 — sahibin qaydası «Axıra qədər bütün tərcümə verilməlidir ki, mənası olsun
    // videonun», 2026-12-01): 2026-12-03-ə qədər yalnız X, dünya və hesab yolunda idi (docs/sahib-video-qaydalari.md №6). Sətirlər redaktor
    // sorğusundan keçir, səhvi bir dəfə yenidən tərcümə olunur, ikinci dəfə də keçməsə video yoxdur. Başlıq sayt xəbərinindir — dəyişmir.
    // Gemini cavab vermirsə (gec) mətn yoxdur — bu dövrədə video hazırlanmır, növbəti dövrədə yenidən (çağıranın «Gemini mətni yoxdur» yolu).
    const mn = await VY.tercumeMena(tr, seqmentler, { title: clean(a.title), kod: yaziDil, env, fetch: f, log: x => log(`video: ${x}`), gemini, yoxla: trYoxla, dinle: VY.dinleOf(fayl, { env, log: x => log(`video: ${x}`), dil: yaziDil }),
      basliqYoxla: () => "sayt xəbərinin başlığı bu yoxlamada dəyişmir" });
    if (mn.gec) { log(`video: ${mn.gec} — növbəti dövrədə`); return null; }
    if (mn.yox) { log(`video: ${mn.yox} — başqa xəbər`); return { uygun: false, sebeb: mn.yox }; }
    tercume = { dil: yaziDil, seqmentler: mn.seqmentler, ehate: mn.ehate, ...VY.diktorsuzEk(mn) };
  }
  const etiket = hashtags(j?.etiket), qisa = await qisaSigan(j?.qisa, src, env, { title: clean(a.title), text, log }, f);
  return { text, axtar: queries(j?.axtar), yer: places(j?.yer), uygun: true, ...(tercume ? { tercume } : {}), ...(etiket.length && !policy({ ...a, summary: etiket.join(" ") }) ? { etiket } : {}),
    ...(qisa && !policy({ ...a, title: qisa }) ? { qisa } : {}) };
}

// --- Görüntü: Pexels və Pixabay ------------------------------------------------------------------------------------------------------------------
// Klipin ən uyğun faylı: şaquli klipdə hündürlüyü 1920-yə ən yaxın (≥1280), üfüqidə hündürlüyü 1440-a ən yaxın (≥1080). Üfüqi klip
// 9:16-ya kəsilir (video-xeber.cjs, ağıllı kəsim): 1080p-dən kəsilən hissə 608×1080-dir və 1,8 dəfə böyüyüb bulanıqlaşırdı; Pixabay-da 4K.
function bestFile(v, portrait) {
  const files = (v?.video_files || []).filter(x => x?.link && /mp4/.test(x.file_type || "") && x.width > 0 && x.height > 0);
  const ok = portrait ? files.filter(x => x.height > x.width && x.height >= 1280) : files.filter(x => x.width >= x.height && x.height >= 1080);
  const want = portrait ? 1920 : 1440;   // Pexels faylın ölçüsünü vermir: 4K adətən KLIP_MAX_BYTES-dan böyükdür, 1440p (810×1440 kəsim) sığır
  ok.sort((x, y) => Math.abs(x.height - want) - Math.abs(y.height - want) || x.width - y.width);
  return ok[0] || null;
}

const enc = encodeURIComponent;
async function getJson(u, headers, f) {
  try {
    const r = await f(u, { headers, signal: AbortSignal.timeout(20000) });
    return r?.ok ? await r.json() : null;
  } catch { return null; }   // ünvan jurnala yazılmır: Pixabay açarı ünvandadır
}
// Pixabay faylı: hər iki ölçüsü ən azı 1080 olan ilk nüsxə (medium adətən 1920×1080, large 3840×2160), ≤ KLIP_MAX_BYTES. Üfüqi klipdə
// əvvəl large: kəsiləcək (bestFile-a bax).
function pixabayFile(v) {
  const s = v?.videos || {};
  return (s.large?.width > s.large?.height ? [s.large, s.medium, s.small] : [s.medium, s.large, s.small]).find(x => x?.url && x.width > 0 && x.height > 0 && Math.min(x.width, x.height) >= 1080
    && !(x.size > KLIP_MAX_BYTES)) || null;
}
// Klipin axtarışa uyğunluğu: klipin təsviri (Pixabay etiketləri, səhifə ünvanının sözləri) axtarış sözləri ilə tutuşdurulur.
// 2026-11-22 üçüncü nümunə: «us mexico border wall» → dələ, «washington dc capitol building» → Yaponiya qalası çıxdı (şaquli klipi
// uyğunluqdan üstün tutmuşdum). 3+ mənalı sözdə ən az 2-si, az sözdə 1-i üst-üstə düşməlidir; düşməsə 0 — klip götürülmür.
const STOP = new Set(["the", "and", "with", "for", "from", "into", "over", "near"]);
const stem = w => (w.length > 4 ? w.replace(/ies$/, "y").replace(/(?<!s)s$/, "") : w);
const words = s => String(s || "").toLowerCase().split(/[^a-z]+/).filter(w => w.length > 2 && !STOP.has(w)).map(stem);
// Qayda: ifadənin əsas sözü — sonuncu konkret (ümumi olmayan) söz, ingiliscədə ad birləşməsinin özəyi («border WALL», «capitol»,
// «baku city skyline»-da «baku») — klipin təsvirində olmalıdır və konkret sözlərin ən az 60%-i (1→1, 2–3→2, 4→3) üst-üstə düşməlidir; 2026-11-23: «bullet holes car window» 2 sözlə tikinti işçisinə keçmişdi.
// Dördüncü nümunə: «Mexico City» etiketli dələ «us mexico border wall»-a, Empire State «united states capitol»-a keçmişdi.
const UMUMI = new Set(["city", "building", "street", "road", "night", "view", "aerial", "people", "traffic", "light", "sky", "skyline",
  "background", "office", "outdoor", "water", "landscape", "modern", "old", "new", "urban", "center", "exterior", "interior", "drone",
  "united", "state", "usa", "america", "american", "world", "international", "national", "country", "global"]);
function relevance(q, desc) {
  const want = [...new Set(words(q))], have = new Set(words(desc));
  if (!want.length) return 1;
  const n = want.filter(w => have.has(w)).length, spec = want.filter(w => !UMUMI.has(w));
  if (!spec.length) return n >= Math.min(2, want.length) ? n : 0;   // yalnız ümumi sözlər («city street traffic»)
  const m = spec.filter(w => have.has(w)).length;
  return have.has(spec[spec.length - 1]) && m >= Math.ceil(spec.length * 0.6) ? n + m : 0;   // 1→1, 2–3→2, 4→3
}
const slug = u => String(u || "").split("?")[0].split("/").filter(Boolean).pop() || "";

// --- Yer (sahib, 2026-11-23: «həqiqi Gəncənin yeni stadionu olan videolardan istifadə etmək lazımdır. digərləri də belə») --------
// Gemini xəbərin konkret yerlərini verir (yer: dəqiqdən ümumiyə). Axtarış əvvəlcə bu yerlərlə aparılır (şəhər həmişə ölkə ilə:
// «ganja» ingiliscədə həm də kənafdır), tapılan əsl yer görüntüsü başlıq kadrına düşür. Etiketində xəbərə aid olmayan ölkə və
// ya şəhər olan klip götürülmür (2026-11-23: Gəncə xəbərində Batumi stadionu, Gürcüstan xəbərində Bakı göründü).
const OLKELER = ["afghanistan", "albania", "algeria", "argentina", "armenia", "australia", "austria", "azerbaijan", "bahrain", "bangladesh",
  "belarus", "belgium", "bolivia", "bosnia", "brazil", "bulgaria", "cambodia", "canada", "chile", "china", "colombia", "croatia", "cuba",
  "cyprus", "czech", "denmark", "egypt", "england", "estonia", "ethiopia", "finland", "france", "georgia", "germany", "greece", "hungary",
  "iceland", "india", "indonesia", "iran", "iraq", "ireland", "israel", "italy", "jamaica", "japan", "jordan", "kazakhstan", "kenya",
  "kosovo", "kuwait", "kyrgyzstan", "latvia", "lebanon", "libya", "lithuania", "luxembourg", "malaysia", "maldives", "malta", "mexico",
  "moldova", "monaco", "mongolia", "montenegro", "morocco", "nepal", "netherlands", "holland", "new zealand", "nigeria", "norway", "oman",
  "pakistan", "palestine", "panama", "peru", "philippines", "poland", "portugal", "qatar", "romania", "russia", "saudi arabia", "scotland",
  "serbia", "slovakia", "slovenia", "somalia", "spain", "sri lanka", "sudan", "sweden", "switzerland", "syria", "taiwan", "tajikistan",
  "tanzania", "thailand", "tunisia", "turkey", "turkiye", "turkmenistan", "uganda", "ukraine", "united arab emirates", "uae", "usa",
  "united states", "america", "american", "united kingdom", "britain", "uruguay", "uzbekistan", "venezuela", "vietnam", "wales", "yemen"];
const SEHERLER = ["new york", "manhattan", "brooklyn", "los angeles", "hollywood", "san francisco", "chicago", "las vegas", "miami", "seattle",
  "boston", "washington", "london", "paris", "rome", "venice", "florence", "milan", "naples", "berlin", "munich", "hamburg", "frankfurt",
  "amsterdam", "rotterdam", "brussels", "barcelona", "madrid", "seville", "lisbon", "porto", "prague", "vienna", "budapest", "warsaw",
  "krakow", "istanbul", "ankara", "antalya", "izmir", "dubai", "abu dhabi", "doha", "riyadh", "mecca", "jerusalem", "tel aviv", "cairo",
  "moscow", "saint petersburg", "kyiv", "kiev", "odesa", "odessa", "kharkiv", "minsk", "tbilisi", "batumi", "yerevan", "tehran", "tabriz",
  "baku", "ganja", "sheki", "shusha", "lankaran", "sumgait", "sumqayit", "nakhchivan", "gabala", "beijing",
  // Azərbaycanın başqa şəhər və yerləri (video arxivi, 2026-11-23): Quba xəbərinə Şəki, Bakı xəbərinə Qəbələ kadrı düşməsin.
  "qabala", "shaki", "nakhichevan", "lenkoran", "quba", "guba", "qusar", "gusar", "khinalug", "shahdag", "mingachevir", "mingechevir",
  "shamakhi", "shamakha", "khankendi", "aghdam", "agdam", "zaqatala", "zagatala", "masalli", "astara", "lerik", "shirvan", "naftalan",
  "gobustan", "qobustan", "fuzuli", "lachin", "kalbajar", "jabrayil", "zangilan", "khachmaz", "balakan", "ismayilli", "goychay", "goygol",
  "barda", "yevlakh", "khizi", "siyazan", "tovuz", "gazakh", "agstafa", "salyan", "neftchala", "imishli", "sabirabad", "beylagan", "shanghai", "hong kong",
  "shenzhen", "tokyo", "osaka", "kyoto", "seoul", "busan", "taipei", "kaohsiung", "bangkok", "phuket", "hanoi", "ho chi minh", "saigon",
  "bali", "jakarta", "manila", "kuala lumpur", "sydney", "melbourne", "toronto", "vancouver", "montreal", "rio de janeiro", "sao paulo",
  "buenos aires", "mexico city", "cancun", "havana", "bogota", "mumbai", "delhi", "kolkata", "kathmandu", "cape town", "johannesburg",
  "nairobi", "marrakech", "oslo", "stockholm", "copenhagen", "helsinki", "reykjavik", "dublin", "edinburgh", "zurich", "geneva",
  "salzburg", "athens", "santorini", "dubrovnik", "belgrade", "bucharest", "sofia", "almaty", "astana", "tashkent", "samarkand",
  "bishkek", "ashgabat", "dushanbe",
  // ABŞ ştatları: «washington» axtarışına Vaşinqton ştatının (Oreqon sərhədi) mənzərəsi gəlmişdi (2026-11-23).
  "oregon", "california", "texas", "florida", "alaska", "hawaii", "colorado", "arizona", "utah", "nevada", "montana", "idaho"];
// Adı başqa yerlə eyni olan yer: axtarışda dəqiq adı (Vaşinqton şəhəri, ştat yox).
const DEQIQ = { washington: "washington dc" };
// Eyni yerin başqa adları; ölkə yeganə yerdirsə (şəhər yoxdur) paytaxtının görüntüsü də uyğundur.
const LAQEB = { "united states": ["usa", "america", "american", "united states"], usa: ["usa", "america", "american", "united states"],
  "united kingdom": ["united kingdom", "britain", "england", "uk"], turkiye: ["turkey", "turkiye"], turkey: ["turkey", "turkiye"],
  ukraine: ["ukraine"], kyiv: ["kyiv", "kiev"], sumqayit: ["sumqayit", "sumgait"], sumgait: ["sumqayit", "sumgait"],
  gabala: ["gabala", "qabala"], qabala: ["gabala", "qabala"], sheki: ["sheki", "shaki"], shaki: ["sheki", "shaki"],
  nakhchivan: ["nakhchivan", "nakhichevan"], nakhichevan: ["nakhchivan", "nakhichevan"], lankaran: ["lankaran", "lenkoran"], lenkoran: ["lankaran", "lenkoran"],
  quba: ["quba", "guba", "khinalug"], guba: ["quba", "guba", "khinalug"], qusar: ["qusar", "gusar", "shahdag"], gusar: ["qusar", "gusar", "shahdag"], shahdag: ["shahdag", "qusar", "gusar"],
  mingachevir: ["mingachevir", "mingechevir"], mingechevir: ["mingachevir", "mingechevir"], shamakhi: ["shamakhi", "shamakha"], shamakha: ["shamakhi", "shamakha"],
  aghdam: ["aghdam", "agdam"], agdam: ["aghdam", "agdam"], zaqatala: ["zaqatala", "zagatala"], zagatala: ["zaqatala", "zagatala"],
  gobustan: ["gobustan", "qobustan"], qobustan: ["gobustan", "qobustan"] };
const PAYTAXT = { azerbaijan: ["baku"], turkey: ["istanbul", "ankara"], turkiye: ["istanbul", "ankara"], russia: ["moscow"], georgia: ["tbilisi"],
  ukraine: ["kyiv", "kiev"], "united states": ["washington", "new york"], usa: ["washington", "new york"], france: ["paris"],
  "united kingdom": ["london"], germany: ["berlin"], iran: ["tehran"], china: ["beijing"], japan: ["tokyo"], italy: ["rome"], israel: ["jerusalem", "tel aviv"] };
const YERLER = [...SEHERLER, ...OLKELER];   // əvvəl şəhər: jurnalda dəqiq ad
const lat = s => clean(s).toLowerCase().replace(/[^a-z\s'-]/g, " ").replace(/\s+/g, " ").trim();
const hasName = (text, name) => new RegExp(`(^|[^a-z])${name.replace(/ /g, "[\\s-]")}([^a-z]|$)`).test(text);
// Gemini-nin yer siyahısı: yalnız latın, 1–5 söz, ən çox 5, sıra saxlanır.
function places(list) {
  const out = [];
  for (const x of Array.isArray(list) ? list : []) {
    const s = clean(x).replace(/[^A-Za-z \-']/g, " ").replace(/\s+/g, " ").trim();
    if (s.length >= 3 && s.length <= 60 && s.split(" ").length <= 5 && !out.some(o => o.toLowerCase() === s.toLowerCase())) out.push(s);
  }
  return out.slice(0, 5);
}
// { axtar: yer ifadələri (şəhər + ölkə), icaze: Set(xəbərə aid yer adları) }.
function yerPlan(yer) {
  const names = places(yer).map(lat);
  const country = names.find(n => OLKELER.includes(n)) || "";
  const icaze = new Set();
  for (const n of names) for (const g of YERLER) if (hasName(n, g)) { icaze.add(g); (LAQEB[g] || []).forEach(x => icaze.add(x)); }
  if (names.length && names.every(n => OLKELER.includes(n))) for (const n of names) (PAYTAXT[n] || []).forEach(x => icaze.add(x));
  const axtar = names.filter(n => !OLKELER.includes(n)).map(n => DEQIQ[n] || (country && !n.includes(country) ? `${n} ${country}` : n));
  return { axtar: queries(axtar), icaze };
}
// Klipin təsvirində xəbərə aid olmayan ölkə və ya şəhər varmı.
function yadYer(desc, icaze) {
  const t = lat(desc);
  return YERLER.find(g => !icaze.has(g) && hasName(t, g)) || "";
}
// Uyğunluğa görə (ən uyğun əvvəl), bərabər olanda şaquli əvvəl; uyğun olmayan atılır.
const rank = list => list.filter(x => x.score > 0).sort((a, b) => b.score - a.score || (b.h > b.w) - (a.h > a.w));

// Mənbələr: açarı olan hər biri, sıra ilə. Pexels (2026-11-22: yeni açar verilmir, köhnə açar işləyir) və Pixabay
// (https://pixabay.com/service/license-summary/: pulsuz, kommersiya istifadəsi; API: «nəticənin haradan olduğunu göstərin»).
const MENBELER = [
  { name: "Pexels", env: "PEXELS_API_KEY", async find(q, key, f) {
    for (const orient of ["portrait", "landscape"]) {   // əvvəl şaquli; yoxdursa üfüqi (video modulu tam enində göstərir)
      const j = await getJson(`https://api.pexels.com/videos/search?query=${enc(q)}&orientation=${orient}&size=medium&per_page=15`, { authorization: key }, f);
      // Pexels etiket vermir: təsvir səhifə ünvanındadır (…/video/drone-view-of-baku-123/); ünvan yoxdursa axtarışın sırasına güvənilir.
      const out = rank((j?.videos || []).filter(v => v.duration >= 4).map(v => ({ v, file: bestFile(v, orient === "portrait") })).filter(x => x.file)
        .map(({ v, file }) => ({ id: v.id, user: clean(v.user?.name || ""), link: file.link, w: file.width, h: file.height,
          score: words(slug(v.url)).length ? relevance(q, slug(v.url)) : 1, tags: slug(v.url).replace(/-\d+$/, "").replace(/-/g, ", "),
          thumb: v.image || "" })));
      if (out.length) return out;
    }
    return [];
  } },
  { name: "Pixabay", env: "PIXABAY_API_KEY", async find(q, key, f) {
    const j = await getJson(`https://pixabay.com/api/videos/?key=${enc(key)}&q=${enc(q.slice(0, 100))}&video_type=film&safesearch=true&per_page=20`, {}, f);
    return rank((j?.hits || []).filter(v => v.duration >= 4).map(v => ({ v, file: pixabayFile(v) })).filter(x => x.file)
      .map(({ v, file }) => ({ id: v.id, user: clean(v.user || ""), link: file.url, w: file.width, h: file.height,
        score: relevance(q, `${v.tags || ""} ${slug(v.pageURL)}`), tags: clean(v.tags || ""),
        thumb: v.videos?.tiny?.thumbnail || v.videos?.small?.thumbnail || file.thumbnail || "" })));   // redaktor üçün kadr
  } },
];

// Klipləri <qovluq>/klip-N.mp4-ə yükləyir. Nəticə montaj sırasıdır: [{ file, id, user, q, p (mənbə), w, h }] (bəlkə boş).
// Sıra Gemini-nin ifadələrinin sırasıdır (başlıq, sonra cümlələr; video-xeber.cjs shotPlan kadrları bu sıra ilə götürür), sonra
// eyni ifadələrin ikinci klipləri. Uyğun klip tapılmayan ifadənin yeri ümumi səhnə ilə DOLDURULMUR: yanlış yerin kadrı (2026-11-23:
// Gürcüstan xəbərinin başlığında Bakı) uyğun klipin təkrarından pisdir — montaj klipin başqa hissəsini göstərir. Bölmənin ümumi
// səhnələri yalnız uyğun klip SPARE_MIN-dən azdırsa.
// istifade: son günlərin videolarında işlənmiş kliplər («Pixabay:123») — eyni kadr hər gün təkrarlanmasın (sosial-video.cjs state.klip).
// xeber: { title, text, yer } — varsa namizədləri montaj redaktoru (Gemini, redaktor()) seçir; yoxdursa və ya Gemini cavab vermirsə
// ifadə sırası ilə (hər ifadədən birinci, sonra ikinci…).
const NAMIZED_MAX = 3, SERIYA = 60;
// Öz video arxivi (video-arxiv.cjs, data/video-arxiv.json): yeri kadrlarla yoxlanmış kliplər və sahibin öz görüntüsü. Xəbərin yeri
// məlumdursa əvvəl arxiv, sonra adi axtarış. Yer qaydası (yadYer) arxivə də şamildir. arxiv: kitabxananın klipləri (VA.yukle()),
// hava: arxiv klipinin icazəli havaları (video-hava.cjs arxivSecim) — hava videosunda yalnız sabahkı havada çəkilmiş Bakı klipi.
async function goruntu(axtar, dir, { env = process.env, fetch: f = globalThis.fetch, log = console.log, say = KLIP_SAY, category = "", istifade = new Set(), yer = [], xeber = null, arxiv = [], hava = null } = {}) {
  // Bank klipləri (Pixabay, Pexels; arxivdəki bank klipləri də) standartda söndürülüb (bankAcik): yalnız saytın öz görüntüsü (Sahib).
  const bank = bankAcik(env), menbeler = bank ? MENBELER.filter(m => env[m.env]) : [];
  if (!bank) arxiv = (arxiv || []).filter(e => e?.menbe === "Sahib");
  if (!menbeler.length && !(arxiv || []).some(e => e?.menbe === "Sahib")) { log(bank ? "video: görüntü açarı yoxdur (PEXELS_API_KEY, PIXABAY_API_KEY) — görüntüsüz (köhnə fon)" : "video: bank klipləri söndürülüb (VIDEO_BANK=1 açır), saytın öz görüntüsü yoxdur"); return []; }
  // Əvvəl xəbərin yerləri (əsl yer görüntüsü başlıq kadrına), sonra Gemini-nin montaj ifadələri.
  const Y = yerPlan(yer), own = [...new Set([...Y.axtar, ...queries(axtar)])], spare = ehtiyat({ category }).filter(q => !own.includes(q));
  if (Y.axtar.length) log(`video: yer — ${Y.axtar.join("; ")}`);
  const cand = [], seen = new Set(istifade), yadlar = [];
  // 0) Arxiv: xəbərin yerinin yoxlanmış klipləri (əvvəl sahibin öz görüntüsü, sonra dəqiq obyekt, sonra şəhər). Klipin indiki faylı
  // bankdan ID ilə soruşulur (silinibsə ötürülür), sahibinki öz Release-dən.
  const arx = [];
  if (arxiv?.length) {
    const VA = require("./video-arxiv.cjs");
    const menfi = VA.menfi({ category, title: xeber?.title });
    const nm = VA.namizedler(arxiv, { yer: xeber?.yer?.length ? xeber.yer : yer, icaze: Y.icaze, axtar: own, istifade: seen, hava, menfi });
    for (const n of nm) {
      if (arx.length >= VA.ARXIV_NAMIZED) break;
      const c = await VA.hazirla(n.e, { env, fetch: f });
      if (!c) { log(`video: arxiv klipi alınmadı — ${n.e.id} (bankda silinib və ya açar yoxdur)`); continue; }
      seen.add(`${c.p}:${c.id}`);
      arx.push({ m: { name: c.p }, c, q: n.e.obyekt || n.e.yer[0], sira: -1, arxiv: n });
    }
    if (arx.length) log(`video: arxiv — ${arx.map(x => `${x.c.p} ${x.c.id} (${x.arxiv.level}: ${x.q})`).join("; ")}`);
    else if (Y.icaze.size) log("video: arxivdə bu yerin klipi yoxdur — adi axtarış");
  }
  // 1) Namizədlər: hər ifadədən ən uyğun NAMIZED_MAX klip; işlənmiş və yad yerin klipi atılır. Ifadə bir dəfə soruşulur.
  const collect = async (list, per) => {
    for (const q of list) for (const m of menbeler) {
      let k = 0;
      for (const c of await m.find(q, env[m.env], f)) {
        if (k >= per) break;
        const id = `${m.name}:${c.id}`;
        if (seen.has(id)) continue;
        seen.add(id);
        const yad = yadYer(c.tags || "", Y.icaze);
        if (yad) { yadlar.push({ p: m.name, user: c.user, id: Number(c.id) }); log(`video: klip ötürüldü — «${q}» ${m.name} ${c.id}: başqa yer (${yad})`); continue; }
        cand.push({ m, c, q, sira: k++ });
      }
    }
  };
  await collect(own, NAMIZED_MAX);
  if (cand.length + arx.length < SPARE_MIN) await collect(spare, 2);   // ümumi səhnə yalnız uyğun klip azdırsa (arxiv klipləri də sayılır)
  // Yad yerin klipi ilə eyni çəkilişdən olan klip (eyni müəllif, yaxın nömrə — bir seriya kimi yüklənib): etiketində yer adı
  // olmasa da həmin yeri göstərir (2026-11-23: Batumi stadionu 239973 rədd edildi, eyni seriyadan 239964 keçdi).
  const eyniSeriya = x => yadlar.some(y => y.p === x.m.name && y.user && y.user === x.c.user && Math.abs(y.id - Number(x.c.id)) <= SERIYA);
  for (let i = cand.length - 1; i >= 0; i--) if (eyniSeriya(cand[i])) { log(`video: klip ötürüldü — «${cand[i].q}» ${cand[i].m.name} ${cand[i].c.id}: yad yerin seriyası`); cand.splice(i, 1); }
  // 2) Seçim: montaj redaktoru və ya ifadə sırası. Arxivin dəqiq yer klipi (obyekt; şəhər — mənfi xəbər deyilsə) redaktordan asılı
  // olmadan başlıq kadrıdır (ən çox 2): yeri artıq kadrlarla yoxlanıb. Qalan arxiv klipləri redaktorun siyahısında birincidir.
  const all = [...arx, ...cand];
  const ilk = arx.filter(x => x.arxiv.ilk).slice(0, 2);
  let pick = xeber && env.GEMINI_API_KEY && all.length ? await redaktor(all, xeber, say, { env, fetch: f, log }) : null;
  if (!pick) pick = [...all].sort((a, b) => a.sira - b.sira || all.indexOf(a) - all.indexOf(b)).slice(0, say);
  pick = [...ilk, ...pick.filter(x => !ilk.includes(x))];
  // 3) Yükləmə, seçim sırası ilə.
  const got = [];
  for (const { m, c, q, arxiv: n } of pick) {
    if (got.length >= say) break;
    try {
      const r = await f(c.link, { signal: AbortSignal.timeout(c.maxBytes ? 300000 : 90000) });
      const buf = r?.ok ? Buffer.from(await r.arrayBuffer()) : null;
      if (!buf || buf.length < 10000 || buf.length > (c.maxBytes || KLIP_MAX_BYTES)) continue;
      const name = `klip-${got.length + 1}.mp4`;
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(path.join(dir, name), buf);
      got.push({ file: name, id: c.id, user: c.user, q, p: m.name, w: c.w, h: c.h, ...(c.kredit ? { kredit: c.kredit } : {}),
        ...(n ? { arxiv: n.e.id, yer: n.e.yer.join(", "), level: n.level } : {}) });
      log(`video: görüntü ${got.length} — ${n ? `ARXİV ${n.level} «${q}» (${n.e.id}; ` : `«${q}» (`}${m.name} ${c.id}, ${c.w}×${c.h}, ${c.user}${c.tags ? `; ${c.tags}` : ""})`);
    } catch {}
  }
  if (!got.length) log(`video: ${menbeler.map(m => m.name).join(", ")}-dən uyğun klip alınmadı`);
  return got;
}

// Montaj redaktoru (2026-11-23): söz uyğunluğu yad şəhəri (siyahıda olmayan «lech poznan»), mənası başqa klipi («empty stadium seats»
// → köhnə divan) buraxırdı. Gemini xəbəri, hər namizədin etiketlərini və bir kadrını (şəkil) görüb montaj sırası ilə seçir; uyğun
// deyilsə az seçir. Yer qaydası kodla da yoxlanır: redaktor hər klipdə gördüyü yeri adlandırır (yerler), xəbərin yeri deyilsə klip
// seçilsə də atılır — ilk canlı videoda (2026-11-23, Bakının tıxacları) redaktor etiketində «kettering» (İngiltərə) olan dairəvi
// yolu seçmişdi; Petrobras məntəqəli (Braziliya) və Asiya yazılı şose kliplərinin isə etiketində yer yox idi, yalnız şəkildə görünürdü.
// Nəticə: seçilmiş namizədlər (bəlkə boş) və ya null — Gemini cavab vermədi, sadə qayda işləsin.
const REDAKTOR = `Sən 8ulduz.az xəbər videosunun montaj redaktorusan. Aşağıda xəbər və video bankında tapılmış kliplər var: nömrə, axtarış
ifadəsi və bankın klipə yazdığı etiketlər; sonra hər klipin bir kadrı şəkil kimi («Klip N»). Videonun kadrları üçün ən çox {n} klip seç,
MONTAJ SIRASI İLƏ: əvvəl xəbərin yerini və ya əsas səhnəsini göstərən, sonra diktor mətninin cümlələrinin sırası ilə.
Əvvəlcə hər klipin yerini müəyyən et (yerler), sonra seç (klip).
- yerler: etiketində və ya şəklində konkret yer görünən HƏR klip üçün bir sətir. Yer: şəhər, ölkə, region, tanınan bina, stadion;
  şəkildə ölkəni göstərən əlamət də sayılır — lövhə və yazının dili (heroqlif, ərəb, kiril…), brend və yanacaq şirkəti, bayraq,
  nömrə nişanı, memarlıq, maşınların yolun hansı tərəfi ilə getməsi (Azərbaycanda sağ tərəf). "yer" — ingiliscə ad (dəqiq yer
  bilinmirsə ölkə: "china", "brazil", "united kingdom"); "xeberin_yeri" — bu yer xəbərin yeridir və ya onun içindədir (true/false).
  Heç bir yer əlaməti olmayan ümumi klipi yazma.
Seçim qaydaları:
- Klip etiketlərinə görə həqiqətən lazım olan səhnəni göstərməlidir. Mənası başqa olan klipi SEÇMƏ (stadion oturacağı əvəzinə divan,
  güllə izi əvəzinə tikinti, futbol əvəzinə uşaq oyunu).
- Yer klipini yalnız etiketləri məhz xəbərin yerini göstərirsə seç: ad eyni olsa da yer başqa ola bilər (Vaşinqton şəhəri xəbərinə
  "washington, oregon, columbia river" — ştatın təbiəti — SEÇMƏ). Şübhə olanda yer klipi əvəzinə mövzu klipini seç.
- Xəbərin yeri olmayan konkret yeri — başqa şəhəri, ölkəni, stadionu, klubu, komandanı, brendi — göstərən klipi SEÇMƏ
  (məsələn Gəncə xəbərinə "lech poznan", "batumi", "barcelona"). Etiketində heç bir yer olmayan ümumi klip olar.
- Klipin əhvalı xəbərə uyğun olmalıdır: partlayış, qəza, müharibə, cinayət, ölüm, fəlakət xəbərində istirahət, turizm, bayram,
  romantika klipini (yelkənli qayıq, çimərlik, gün batımı, "holiday", "peaceful", "tropical") SEÇMƏ.
- Cinayət, qəza, ölüm xəbərində tanınan insan üzü olan klipi seçmə.
- "xeberin_yeri": false olan klipi SEÇMƏ.
- Uyğun klip azdırsa az seç: yanlış kadr qoymaqdansa klipin təkrarı yaxşıdır. Heç biri uyğun deyilsə boş siyahı.
Yalnız JSON qaytar: {"yerler": [{"klip": nömrə, "yer": "ad", "xeberin_yeri": true}], "klip": [nömrələr]}

Xəbər: {title}
Yer: {yer}
Diktor mətni: {text}
Kliplər:
{list}`;
// Namizədin kadrı (bankın önizləmə şəkli) Gemini üçün: { mime_type, data } və ya null (yoxdur, şəkil deyil, böyükdür).
const SEKIL_MAX = 400000;
async function sekil(url, f) {
  if (!/^https:\/\//.test(url || "")) return null;
  try {
    const r = await f(url, { signal: AbortSignal.timeout(15000) });
    if (!r?.ok) return null;
    const type = String(r.headers?.get?.("content-type") || "").split(";")[0].trim().toLowerCase()
      || ({ jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp" })[(url.match(/\.(\w+)(?:\?|$)/) || [])[1]?.toLowerCase()] || "";
    if (!/^image\/(jpeg|png|webp)$/.test(type)) return null;
    const buf = Buffer.from(await r.arrayBuffer());
    return buf.length >= 500 && buf.length <= SEKIL_MAX ? { mime_type: type, data: buf.toString("base64") } : null;
  } catch { return null; }
}
// Redaktorun klipdə gördüyü yer xəbərə aiddirmi. Ad xəbərin yerlərindən birini daşıyırsa (və ya əksinə) və ya klipin etiketində
// xəbərin yeri varsa — bəli; ad tanınan yad yerdirsə — xeyr; yoxsa redaktorun öz cavabı (xeberin_yeri).
const BOS_YER = new Set(["unknown", "none", "yoxdur", "naməlum", "ümumi", "generic", "n/a"].map(lat));
function yerUygun(e, tags, x) {
  const ad = lat(e?.yer || "");
  if (ad.length < 3 || BOS_YER.has(ad)) return true;
  const P = yerPlan(x?.yer), bizim = [...new Set([...P.icaze, ...places(x?.yer).map(lat)])].filter(Boolean), t = lat(tags || "");
  if (bizim.some(b => hasName(ad, b) || hasName(b, ad) || hasName(t, b))) return true;
  if (yadYer(ad, P.icaze)) return false;
  return e?.xeberin_yeri !== false;
}
async function redaktor(cand, x, n, { env = process.env, fetch: f = globalThis.fetch, log = console.log } = {}) {
  // Arxiv klipi: yeri kadrlarla yoxlanıb (video-arxiv.cjs) — redaktor bunu bilir, kod onu yer qaydası ilə yenidən atmır.
  const list = cand.map((k, i) => `${i + 1}. ${k.arxiv ? `[ARXİV: yeri yoxlanıb — ${k.arxiv.e.yer.join(", ")}${k.arxiv.e.menbe === "Sahib" ? "; saytın öz görüntüsü" : ""}] ` : ""}«${k.q}» — ${clean(k.c.tags || "etiket yoxdur").slice(0, 160)}`).join("\n");
  const prompt = REDAKTOR.replace("{n}", () => String(n)).replace("{title}", () => clean(x.title)).replace("{yer}", () => places(x.yer).join(", ") || "—")
    .replace("{text}", () => clean(x.text).slice(0, 900)).replace("{list}", () => list);
  const imgs = await Promise.all(cand.map(k => sekil(k.c.thumb, f)));
  const parts = [{ text: prompt }];
  imgs.forEach((img, i) => { if (img) parts.push({ text: `Klip ${i + 1}:` }, { inline_data: img }); });
  let raw = await gemini(parts.length > 1 ? parts : prompt, env.GEMINI_API_KEY, f, log, env);
  if (raw == null && parts.length > 1) { log("video: redaktor şəkilli sorğuya cavab vermədi — yalnız etiketlərlə"); raw = await gemini(prompt, env.GEMINI_API_KEY, f, log, env); }
  if (raw == null) return null;
  let j = null;
  try { j = JSON.parse(String(raw).replace(/^```(?:json)?\s*|\s*```$/g, "")); } catch {}
  if (!Array.isArray(j?.klip)) { log("video: montaj redaktorunun cavabı JSON deyil — sadə qayda"); return null; }
  // Yer qaydası kodla: redaktorun özü seçsə də, xəbərin yeri olmayan yer görünən klip atılır.
  const yad = new Map();
  for (const e of Array.isArray(j.yerler) ? j.yerler : []) {
    const k = Number(e?.klip);
    if (Number.isInteger(k) && k >= 1 && k <= cand.length && !cand[k - 1].arxiv && !yerUygun(e, cand[k - 1].c.tags, x)) yad.set(k, lat(e.yer));
  }
  const secdi = [...new Set(j.klip.map(Number).filter(k => Number.isInteger(k) && k >= 1 && k <= cand.length))];
  for (const k of secdi) if (yad.has(k)) log(`video: klip ötürüldü — «${cand[k - 1].q}» ${cand[k - 1].m.name} ${cand[k - 1].c.id}: redaktor başqa yer gördü (${yad.get(k)})`);
  const idx = secdi.filter(k => !yad.has(k)).slice(0, n);
  log(`video: montaj redaktoru ${cand.length} namizəddən (${imgs.filter(Boolean).length} kadr) ${idx.length} klip seçdi`);
  return idx.map(k => cand[k - 1]);
}

// Bank klipləri (sahibin tövsiyəsi, 2026-11-29: «stok video əvəzinə qısa, diqqətçəkən başlıqlı xəbər kartları və real görüntülər»):
// standartda söndürülüb — görüntü mənbə videosu, saytın öz görüntüsü, xəbərin şəkilləri (video-sekil.cjs), yoxdursa xəbər kartı.
// Geri açmaq: Variables VIDEO_BANK=1.
const bankAcik = (env = process.env) => env.VIDEO_BANK === "1";
// Görüntü axtarmağa dəyərmi: açıq bank (açarı ilə) və ya arxivdə saytın öz görüntüsü.
const goruntuVar = (env = process.env, arxiv = []) => (bankAcik(env) && MENBELER.some(m => env[m.env])) || (arxiv || []).some(e => e?.menbe === "Sahib");

// Videoda və post mətnində «Görüntü: …»: əvvəl saytın öz görüntüsünün krediti (sahib), sonra bank (Pixabay, Pexels).
const BANK = ["Pixabay", "Pexels"];
const kredit = klip => [...new Set((klip || []).map(k => clean(k.kredit || k.p)).filter(Boolean))]
  .sort((a, b) => BANK.includes(a) - BANK.includes(b)).join(", ");

module.exports = { tez, tezMi, serhOrijinalDur, gemini, qisaSigan, QISA_YENI, modelSiyahisi, acarXetasi, FALLBACK_GEMMA, _gemSifirla: () => { pisAcar.clear(); sonCavab = null; }, KOCURME, kocurme, gemmaYazdi, kesFayl, kesAcar, KES_SAAT, qisaDilli, dilGosteris, dilQapi, dilDovresi, dilDuzelt, dilPromptOf, DIL_PROMPT, DIL_CEHD, qisaBasliq, bankAcik, goruntuVar, ssenari, promptOf, dilLatin, goruntu, kredit, OLKELER, SEHERLER, LAQEB, PAYTAXT, hasName, lat, getJson, slug, words, redaktor, REDAKTOR, sekil, yerUygun, roman, protokol, relevance, latin, hashtags, places, yerPlan, yadYer, EHTIYAT, checkText, SERH_MIN, SERH_ORIJINAL, serhAzdir, queries, bestFile, pixabayFile, MENBELER, sourceText, ehtiyat, gemini, PROMPT, TEXT_MIN, TEXT_MAX };
