// Mənbənin sonradan əlavə etdiyi altyazı və nişanlar təmizlənir. Səhnənin öz yazıları qorunur.
//
//   tap()     montajdan əvvəl, seçimin sonunda (sosial-video.cjs main → sec): iki yol birlikdə, biri alınmasa o biri —
//             (a) statik(): pulsuz, deterministik — kadrlar arasında yerini dəyişməyən kəskin kənarlar (loqo, zolaq, su nişanı);
//                 səhnə özü hərəkətsizdirsə (tripod kadrı) bu yol işləmir, yalnız (b);
//             (b) gemini(): mövcud kadr yoxlamasının kadrları ilə qutular (loqo, su nişanı, altyazı, başlıq zolağı, kanal adı).
//             Statikdən yalnız kənara yaxın kiçik qutular götürülür (səhnənin hərəkətsiz binası örtük sayılmasın).
//   qerar()   qutular → { sil: [...] } (montaj təmizləyir) və ya { redd: səbəb } (klip götürülmür, növbəti namizəd).
//   yerlesdir() montajda (video-xeber.cjs clipFilter): kəsmə pəncərəsi örtükdən yayınır; bizim blokun altına düşən zolaq qeyri-şəffaf
//             fonla tam örtülür; kadrın içində qalan kiçik loqo/su nişanı delogo ilə silinir.
//   yoxla()   bağlı qapı: hazır videonun kadrları — yad örtük qalıbsa və ya yoxlanmadısa (Gemini) video getmir.
// Bizim «8ulduz.az» loqomuz və «Mənbə: … · Görüntü: …» kredit sətri qalır (müəllif göstərilir).
"use strict";
const fs = require("fs"), path = require("path"), { spawnSync } = require("child_process");

// Mənbə yazıları, sxemlər, lentlər və naməlum qutular örtülmür.
const {loqodur,yalnizLoqo,menbeYazisi,sehne,ozNisan} = require("./video-axin.cjs");
const TIPLER = ["danisiq", "loqo", "su_nisani", "altyazi", "zolaq", "kanal_adi", "basliq", "reklam", "sehne"];
const H = { fw: 160, say: 12, kenar: 24, davam: 0.9, std: 10, hereket: 5, kenarPay: 0.22, kicik: 0.04, boyuk: 0.12, merkezBoyuk: 0.03, zolaqH: 0.14, zolaqMax: 0.3, zolaqSahe: 0.25, statikMax: 4, sehneKadr: 2, sehneVar: 0.5 };

// --- (a) Statik örtük: kadrlar (boz, fw×fh, n ədəd) → normallaşmış qutular [{ x0, y0, x1, y1, tip: "statik" }] -----------------
function statikQutular(frames, fw, fh, o = H) {
  const n = frames.length, N = fw * fh;
  if (n < 4) return { qutular: [], hereket: 0 };
  const persist = new Uint16Array(N), sum = new Float64Array(N), sq = new Float64Array(N);
  for (const fr of frames) {
    for (let y = 0; y < fh; y++) for (let x = 0; x < fw; x++) {
      const i = y * fw + x, v = fr[i];
      sum[i] += v; sq[i] += v * v;
      const g = (x + 1 < fw ? Math.abs(fr[i + 1] - v) : 0) + (y + 1 < fh ? Math.abs(fr[i + fw] - v) : 0);
      if (g > o.kenar) persist[i]++;
    }
  }
  let motion = 0;
  const mask = new Uint8Array(N);
  for (let i = 0; i < N; i++) {
    const m = sum[i] / n, s = Math.sqrt(Math.max(0, sq[i] / n - m * m));
    motion += s;
    if (persist[i] >= o.davam * n && s < o.std) mask[i] = 1;
  }
  motion /= N;
  if (motion < o.hereket) return { qutular: [], hereket: motion };   // səhnə hərəkətsizdir: statik yol nəyi ayırd etməz
  // Genişləndirmə (2 px) və bağlı hissələr.
  const dil = new Uint8Array(N);
  for (let y = 0; y < fh; y++) for (let x = 0; x < fw; x++) if (mask[y * fw + x])
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const X = x + dx, Y = y + dy; if (X >= 0 && Y >= 0 && X < fw && Y < fh) dil[Y * fw + X] = 1; }
  const seen = new Uint8Array(N), out = [], sehne = [];
  for (let i = 0; i < N; i++) {
    if (!dil[i] || seen[i]) continue;
    let x0 = fw, y0 = fh, x1 = 0, y1 = 0, cnt = 0;
    const st = [i]; seen[i] = 1;
    while (st.length) {
      const j = st.pop(), x = j % fw, y = (j / fw) | 0;
      cnt++; if (x < x0) x0 = x; if (y < y0) y0 = y; if (x > x1) x1 = x; if (y > y1) y1 = y;
      for (const k of [j - 1, j + 1, j - fw, j + fw]) if (k >= 0 && k < N && dil[k] && !seen[k] && Math.abs((k % fw) - x) <= 1) { seen[k] = 1; st.push(k); }
    }
    const a = ((x1 - x0 + 1) * (y1 - y0 + 1)) / N;
    if (!(cnt >= 12 && a >= 0.002 && a <= 0.3)) continue;
    const q = { x0: x0 / fw, y0: y0 / fh, x1: (x1 + 1) / fw, y1: (y1 + 1) / fh, tip: "statik" };
    const cx = (q.x0 + q.x1) / 2, cy = (q.y0 + q.y1) / 2, ic = [cx, cy].every(c => c > o.kenarPay && c < 1 - o.kenarPay);
    const itir = ic ? sehneItir(frames, fw, x0, y0, x1, y1, o) : 0;
    if (itir >= o.sehneKadr) sehne.push({ ...q, itir }); else out.push(q);
  }
  return { qutular: out, hereket: motion, ...(sehne.length ? { sehne } : {}) };
}
// Səhnə obyekti (koordinator, 2026-12-01; iş 46668081089, Ms. Rachel — tripod kadrında mikrofonun sarı yazılı kubu «statik kadrın
// mərkəzindədir (4%)» sayıldı, Gemini kadrda örtük görmədi). Yad örtük kadrın ÜSTÜNDƏDİR: səhnə dəyişəndə (geniş plana keçid) də bütün
// konturu ilə yerində qalır. Qutunun konturu (kadrların ≥ yarısında kənar olan piksellər) neçə kadrda yarıdan çox itir — ≥ sehneKadr-dırsa
// qutu səhnənin əşyasıdır (həmin kadrlarda yerində başqa görüntü var), örtük deyil. Kontur 11/12 kadrda olan örtük bu sayla heç vaxt düşmür
// (davam həddi). Yalnız kadrın içindəki qutu (mərkəzi kənar zolaqlardan kənarda): küncdəki hesab lövhəsi təkrarda gizlənir, saatı dəyişir —
// o da «itir» (MLS ölçüsü, 33 X klipi), amma örtükdür, qalır. Plan dəyişməyən tripod kadrında əşya da dəyişmir — orada ayrım yoxdur,
// qutu qalır (Gemini, montajdan əvvəlki yoxlama).
function sehneItir(frames, fw, x0, y0, x1, y1, o = H) {
  const n = frames.length, bw = x1 - x0 + 1, bh = y1 - y0 + 1, fh = frames[0].length / fw;
  const kenar = (fr, x, y) => { const i = y * fw + x, v = fr[i]; return (x + 1 < fw ? Math.abs(fr[i + 1] - v) : 0) + (y + 1 < fh ? Math.abs(fr[i + fw] - v) : 0) > o.kenar; };
  const say = new Uint8Array(bw * bh);
  for (const fr of frames) for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (kenar(fr, x, y)) say[(y - y0) * bw + (x - x0)]++;
  const kontur = [];
  for (let j = 0; j < say.length; j++) if (say[j] * 2 >= n) kontur.push(j);
  if (kontur.length < 12) return 0;
  let itir = 0;
  for (const fr of frames) {
    let var_ = 0;
    for (const j of kontur) if (kenar(fr, x0 + (j % bw), y0 + ((j / bw) | 0))) var_++;
    if (var_ < o.sehneVar * kontur.length) itir++;
  }
  return itir;
}
const kenaraYaxin = (b, p = H.kenarPay) => b.x0 < p || b.y0 < p || b.x1 > 1 - p || b.y1 > 1 - p;
const sahe = b => Math.max(0, b.x1 - b.x0) * Math.max(0, b.y1 - b.y0);

function statik(file, { probe, tam = false } = {}) {
  const VA = require("./video-arxiv.cjs"), p = probe || VA.probe(file);
  if (!(p.w > 0 && p.h > 0)) return { qutular: [], hereket: 0, xeta: "ölçü oxunmadı" };
  const fw = H.fw, fh = Math.max(16, Math.round(fw * p.h / p.w / 2) * 2), d = Math.min(Number(p.dur) || 30, tam ? require("./video-menbe.cjs").TAM_PENCERE_S : require("./video-menbe.cjs").KADR_PENCERE_S);
  const r = spawnSync("ffmpeg", ["-v", "error", "-t", String(d), "-i", file, "-vf", `fps=${(H.say / d).toFixed(4)},scale=${fw}:${fh},format=gray`, "-frames:v", String(H.say),
    "-f", "rawvideo", "pipe:1"], { maxBuffer: 64 << 20, timeout: 60000 });
  if (r.status !== 0 || !r.stdout?.length) return { qutular: [], hereket: 0, xeta: "ffmpeg" };
  const frames = [];
  for (let o = 0; o + fw * fh <= r.stdout.length; o += fw * fh) frames.push(r.stdout.subarray(o, o + fw * fh));
  return statikQutular(frames, fw, fh);
}

// --- (b) Gemini: kadrlarda yad örtüyün qutuları ---------------------------------------------------------------------------------
const DANISIQ = "Yalnız ayrıca qrafik loqoya loqo tipi ver. Dili, əlifbası, yeri və rəngi nə olursa olsun danışığı, dialoqu, diktor nitqini göstərən mənbə altyazısını və onun tərcüməsini tap. Tək sözlü və hərəkətli danışıq yazıları da buna daxildir. Loqo, su nişanı, @hesab, reklam, başlıq və xəbər lentini ayrı qutularda göstər. Kadrın öz yazısını, sxemi, yol lövhəsini, maşının nömrəsini, bayrağı, gerbi və çəkilən əşyanın üzərindəki real nişanı ayrıca tip: sehne, sehne: true kimi göstər, sonradan əlavə edilmiş yazı ilə birləşdirmə.";
const ORTUK_TAPSIRIQ = `Videoya SONRADAN əlavə olunmuş
örtükləri tap: kanal və ya saytın loqosu, su nişanı (yarımşəffaf yazı və ya nişan — kadrın ortasında, böyük, bütün kadrı tutan yarımşəffaf
gerb, emblem, rəqəm və ya kanal nişanı da su_nisani-dir; qutusu onun tutduğu bütün sahədir), başlıq və ya xəbər zolağı (ticker), @hesab, kanal
adı, ekrandakı reklam. Hadisənin özünə aid olan yazılar (küçə lövhəsi, maşın nömrəsi, köynəkdəki yazı, mağaza adı) örtük DEYİL.
${DANISIQ} Danışıq altyazısını "tip": "danisiq" kimi ayrıca göstər, eyni sahədə dəyişən cümlələr üçün bir ümumi qutu və bütün kadr nömrələrini ver. "altyazi" yalnız danışığa aid olmayan sabit redaksiya yazısıdır.
Hər örtük üçün qutu ver — kadrın enində və hündürlüyündə 0–1 kəsrlə (x0, y0 sol yuxarı, x1, y1 sağ aşağı), bütün kadrlarda tutduğu sahə.
Yeri kadrdan kadra dəyişirsə hereketli: true. "yazi" — örtükdəki yazının ən çox 30 simvolu, dırnaq işarəsi olmadan; ən çox 8 örtük
(eyni yerdəki yazıları bir qutuya birləşdir). "kadrlar" — örtüyün göründüyü kadrların nömrələri (1-dən); hamısındadırsa hamısını yaz.
Ayrıca "uzler": kadrlarda görünən insan üzlərinin (danışanın, hadisənin iştirakçısının) qutuları, eyni 0–1 kəsrlə, bütün kadrlarda tutduğu
sahə; ən çox 4. Üz yoxdursa "uzler": [].
Qorunacaq səhnə yazılarını da "ortukler" siyahısına ayrıca daxil et. Heç biri yoxdursa "ortukler": [].`;
const ORTUK_JSON = `"ortukler": [{"tip": "loqo|su_nisani|altyazi|zolaq|kanal_adi|danisiq|basliq|reklam|sehne", "sehne": false, "x0": 0.05, "y0": 0.03, "x1": 0.2, "y1": 0.11, "hereketli": false, "yazi": "...", "kadrlar": [1, 2, 3]}], "uzler": [{"x0": 0.3, "y0": 0.1, "x1": 0.7, "y1": 0.5}]`;
const PROMPT = `Sən 8ulduz.az xəbər saytının video redaktorusan. Kadrlar başqa müəllifin videosundandır. ${ORTUK_TAPSIRIQ}
Yalnız JSON qaytar: {${ORTUK_JSON}}
Örtük yoxdursa: {"ortukler": [], "uzler": [...]}.`;

// --- Kadr yoxlaması ilə birgə (koordinator, 2026-11-30: Instagram-a saatda 4 video, Gemini-nin pulsuz payı 500/gün) -------------------
// Kadr yoxlaması (qan, çılpaqlıq, azyaşlı; video-menbe.cjs kadrYoxla, video-kanal.cjs, video-dunya.cjs xKadrYoxla) və yad örtük tapması
// eyni klipin EYNİ 6 kadrını (video-menbe.cjs kadrlar) iki ayrı sorğu ilə göndərirdi. İndi kadr yoxlamasının sorğusuna tapşırıq əlavə
// olunur (birgePrompt), cavabın «ortukler»/«uzler» sahələri klipin faylına görə yadda qalır (birgeYaz), tapma onu götürür — sorğu getmir.
// Kadr yoxlamasının sahələri və hökmü dəyişmir. Cavabda sahə yoxdursa (model əlavə tapşırığı buraxdı) tapma əvvəlki kimi ayrıca soruşur.
// Söndürmək: VIDEO_BIRGE=0. Ölçü: docs/sosial-video.md «Gemini qənaəti».
const birgeAcik = (env = process.env) => env.VIDEO_BIRGE !== "0" && env.VIDEO_ORTUK !== "0";
const birgePrompt = prompt => `${prompt}

ƏLAVƏ TAPŞIRIQ (eyni kadrlarda; yuxarıdakı yoxlamanın sahələri dəyişmir, eyni JSON cavabına iki sahə əlavə et): ${ORTUK_TAPSIRIQ}
Əlavə sahələr: ${ORTUK_JSON}`;
const BIRGE = new Map();
const faylAcari = file => { try { const st = fs.statSync(file); return `${path.resolve(file)}|${st.size}|${Math.round(st.mtimeMs)}`; } catch { return ""; } };
function birgeYaz(file, j) {
  const k = faylAcari(file);
  if (k && Array.isArray(j?.ortukler)) BIRGE.set(k, { qutular: qutularOf(j), uzler: uzlerOf(j) });
}
const birgeOxu = file => BIRGE.get(faylAcari(file)) || null;

// --- Rədd edilmiş klipin izi (koordinator, 2026-11-30) ------------------------------------------------------------------------------
// Eyni klip müxtəlif mənbədən təkrar namizəd olurdu: «REPORT.AZ» nişanlı Sumqayıt avtobus klipi 30 noyabrda 5 dəfə (8ulduz-un öz xəbəri,
// Baku TV və Report Telegram) — hər dəfə kadr yoxlaması, tapma və montajdan əvvəlki yoxlama (3–5 Gemini sorğusu), hər dəfə eyni rədd.
// İz: klipin ilk 59 s-indən bərabər aralı IZ_KADR kadrın dHash-ı (9×8 boz, 64 bit; ffmpeg, pulsuz). Yenidən kodlaşdırma və ölçü dəyişməsi
// izi az dəyişir, başqa klip isə çox: kadrların orta Hamming məsafəsi ≤ IZ_HEDD bit və uzunluq ±IZ_SAN s — eyni klip. Yad örtüyə görə
// rədd edilən klipin izi IZ_GUN gün .sosial-video/klip-iz.json-da qalır; eyni klip yenə gəlsə kadr yoxlaması Gemini-siz «dayan» deyir.
// Yalnız rədd qeyd olunur: iz heç vaxt klipi buraxmır (qapı yumşalmır), ən pis halda oxşar klip boş yerə ötürülür. VIDEO_IZ=0 söndürür.
const IZ_KADR = 8, IZ_HEDD = 6, IZ_SAN = 1.5, IZ_GUN = 2, IZ_MAX = 300;
function klipIzi(file, { run = spawnSync } = {}) {
  try {
    const p = run("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", file], { encoding: "utf8", timeout: 30000 });
    const dur = Number(String(p.stdout || "").trim()) || 0;
    if (!(dur > 0)) return null;
    const pen = Math.min(dur, 59), raw = run("ffmpeg", ["-v", "error", "-i", file, "-t", String(pen), "-vf", `fps=${IZ_KADR}/${pen.toFixed(2)},scale=9:8:flags=area,format=gray`,
      "-frames:v", String(IZ_KADR), "-f", "rawvideo", "pipe:1"], { maxBuffer: 1 << 20, timeout: 60000 }).stdout;
    if (!raw || raw.length < 72) return null;
    const h = [];
    for (let o = 0; o + 72 <= raw.length; o += 72) {
      let bits = "";
      for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) bits += raw[o + y * 9 + x] > raw[o + y * 9 + x + 1] ? "1" : "0";
      h.push(BigInt("0b" + bits).toString(16).padStart(16, "0"));
    }
    return { d: Math.round(dur * 10) / 10, h };
  } catch { return null; }
}
const hamming = (a, b) => { let x = BigInt("0x" + a) ^ BigInt("0x" + b), n = 0; while (x) { n += Number(x & 1n); x >>= 1n; } return n; };
function izMesafe(a, b) {
  if (!a?.h?.length || !b?.h?.length || Math.abs(a.d - b.d) > IZ_SAN) return Infinity;
  const n = Math.min(a.h.length, b.h.length);
  let c = 0;
  for (let i = 0; i < n; i++) c += hamming(a.h[i], b.h[i]);
  return c / n;
}
// Yalnız VIDEO_IZ_FAYL verilən yerdə (canlı iş: .sosial-video/klip-iz.json, keşdə): testlərdə və PR nümunəsində heç nə oxunmur, yazılmır.
const izFayl = env => env.VIDEO_IZ_FAYL || "";
function izOxu(env = process.env, now = Date.now()) {
  if (!izFayl(env)) return [];
  try { return (JSON.parse(fs.readFileSync(izFayl(env), "utf8")) || []).filter(x => x && now / 1000 - x.t < IZ_GUN * 86400); } catch { return []; }
}
function izYaz(file, sebeb, { env = process.env, now = Date.now(), iz = null } = {}) {
  if (env.VIDEO_IZ === "0" || !izFayl(env)) return null;
  const z = iz || klipIzi(file);
  if (!z) return null;
  const list = [...izOxu(env, now), { ...z, t: Math.floor(now / 1000), s: String(sebeb || "").slice(0, 160) }].slice(-IZ_MAX);
  try { fs.mkdirSync(path.dirname(izFayl(env)), { recursive: true }); fs.writeFileSync(izFayl(env), JSON.stringify(list)); } catch {}
  return z;
}
// Klip əvvəl rədd edilibsə { sebeb, mesafe }, yoxsa null.
function izTap(file, { env = process.env, now = Date.now(), iz = null } = {}) {
  if (env.VIDEO_IZ === "0") return null;
  const list = izOxu(env, now).filter(x => env.SAHIB_SI_IZ !== "0" || !String(x.s).startsWith("video süni intellektlə hazırlanıb"));
  if (!list.length) return null;
  const z = iz || klipIzi(file);
  if (!z) return null;
  let best = null;
  for (const x of list) { const m = izMesafe(z, x); if (m <= IZ_HEDD && (!best || m < best.mesafe)) best = { sebeb: x.s, mesafe: Math.round(m * 10) / 10 }; }
  return best;
}
const kesr = v => (Number.isFinite(Number(v)) ? Math.max(0, Math.min(1, Number(v))) : NaN);
const danisiqdir = o => o?.tip === "danisiq" || (o?.danisiq === true && (!o.tip || o.tip === "altyazi"));
// Əvvəlki cavablarda danışığın hər sətri ayrıca keçici kart kimi gəlirdi.
// Eyni sətirdə müxtəlif kadrlarda dəyişən mətnə baxırıq. Dil siyahısı yoxdur.
function danisiqSetri(list) {
  const qorunan = new Set(list.filter(danisiqdir)), izler = [];
  for (const b of list) {
    if (!b || b.sehne || b.danisiq === false || (b.tip && !["altyazi", "danisiq", "diger"].includes(b.tip))) continue;
    const s = String(b.yazi || b.metn || "").trim();
    if (!/\p{L}/u.test(s) || /@|https?:|www\.|#|\.com\b|\.az\b/i.test(s)) continue;
    const n = b.kadrlar?.length === 1 ? b.kadrlar[0] : b.kadr;
    if (!Number.isInteger(n)) continue;
    const [y, x, v, u] = Array.isArray(b.box) ? b.box.map(z => z / 1000) : [b.y0, b.x0, b.y1, b.x1];
    if (!(v > y && v - y <= 0.22 && u > x)) continue;
    const cy = (v + y) / 2, cx = (u + x) / 2;
    let track = izler.find(t => Math.abs(t.cy - cy) < 0.05 && Math.abs(t.cx - cx) < 0.18);
    if (!track) { track = { cy, cx, kadr: new Set(), metn: new Set(), qutular: [] }; izler.push(track); }
    track.kadr.add(n); track.metn.add(s); track.qutular.push(b);
  }
  for (const t of izler) if (t.kadr.size >= 3 && t.metn.size >= 3) for (const b of t.qutular) qorunan.add(b);
  return qorunan;
}
function qutularOf(j) {
  const out = [];
  for (const o of Array.isArray(j?.ortukler) ? j.ortukler : []) {
    const tip = sehne(o) ? "sehne" : danisiqdir(o) || o?.danisiq === true ? "danisiq" : TIPLER.includes(o?.tip) ? o.tip : "diger";
    const b = { x0: kesr(o?.x0), y0: kesr(o?.y0), x1: kesr(o?.x1), y1: kesr(o?.y1), tip, ...(tip === "sehne" ? {sehne:true} : {}), hereketli: o?.hereketli === true, yazi: String(o?.yazi || "").slice(0, 80) };
    const kd = Array.isArray(o?.kadrlar) ? [...new Set(o.kadrlar.map(Number).filter(n => Number.isInteger(n) && n >= 1 && n <= 40))].sort((a, b) => a - b) : [];
    if (kd.length) b.kadrlar = kd;
    if ([b.x0, b.y0, b.x1, b.y1].some(Number.isNaN) || b.x1 <= b.x0 || b.y1 <= b.y0) continue;
    out.push(b);
  }
  return out;
}
// Pozulmuş JSON-dan qutular: hər {…"tip"…} parçası ayrıca; rəqəmlər açarına görə.
function qutularXam(raw) {
  const out = [];
  for (const m of String(raw || "").matchAll(/\{[^{}]*"tip"[^{}]*\}/g)) {
    const v = k => { const r = m[0].match(new RegExp(`"${k}"\\s*:\\s*(-?[\\d.]+)`)); return r ? Number(r[1]) : NaN; };
    const tip = (m[0].match(/"tip"\s*:\s*"(\w+)"/) || [])[1];
    out.push({ tip, x0: v("x0"), y0: v("y0"), x1: v("x1"), y1: v("y1"), sehne: /"sehne"\s*:\s*true/.test(m[0]), yazi: (m[0].match(/"yazi"\s*:\s*"([^"]*)"/) || [])[1], hereketli: /"hereketli"\s*:\s*true/.test(m[0]) });
  }
  return qutularOf({ ortukler: out });
}
async function gemini(file, { env = process.env, fetch: f = globalThis.fetch, log = () => {}, deps = {}, tam = false } = {}) {
  const b = birgeAcik(env) && birgeOxu(file);
  if (b) return { ...b, birge: true };
  if (!env.GEMINI_API_KEY) return { xeta: "GEMINI_API_KEY yoxdur" };
  const M = require("./video-menbe.cjs");
  let jpg = [];
  try { jpg = (deps.kadrlar || M.kadrlar)(file, { tam }) || []; } catch (e) { return { xeta: `kadrlar: ${String(e?.message || e).slice(0, 80)}` }; }
  if (!jpg.length) return { xeta: "kadr yoxdur" };
  // Cavab JSON deyilsə bir dəfə də soruşulur (2026-11-29, iş 46276682588: «cavab JSON deyil» → tapma yalnız statik qaldı, ərəbcə yazılar
  // son qapıda tutuldu). Yenə alınmasa xəta — tap statik nəticə ilə davam edir, montajdan əvvəlki yoxlama və son qapı qalır.
  let r = await (deps.kadrSor || M.kadrSor)(PROMPT, jpg, { env, fetch: f, log });
  if (r.yox && r.yox !== "Gemini cavab vermir") r = await (deps.kadrSor || M.kadrSor)(PROMPT, jpg, { env, fetch: f, log });
  // Yenə JSON deyilsə (2026-11-29, Misir klipi: yandırılmış yazı çox idi, iki cəhd də pozuldu) qutular xam cavabdan bir-bir oxunur.
  if (r.yox && r.raw) { const q = qutularXam(r.raw); if (q.length) return { qutular: q, xamdan: true }; }
  if (r.yox) return { xeta: r.yox };
  return { qutular: qutularOf(r.j), uzler: uzlerOf(r.j) };
}
// Üzlərin qutuları (tapma sorğusunun «uzler» sahəsi) — təmizləmə yamasının əsas obyektə düşüb-düşmədiyi üçün.
function uzlerOf(j) {
  if (!Array.isArray(j?.uzler)) return null;   // sahə yoxdur — üzlər bilinmir (ehtiyat həndəsə)
  return j.uzler.map(o => ({ x0: kesr(o?.x0), y0: kesr(o?.y0), x1: kesr(o?.x1), y1: kesr(o?.y1) }))
    .filter(b => ![b.x0, b.y0, b.x1, b.y1].some(Number.isNaN) && b.x1 > b.x0 && b.y1 > b.y0).slice(0, 4);
}

// --- Tapma + qərar ------------------------------------------------------------------------------------------------------------
// Statik qutu Gemini-nin qutusu ilə üst-üstə düşürsə təkrar sayılmır.
const kesisir = (a, b) => Math.min(a.x1, b.x1) > Math.max(a.x0, b.x0) && Math.min(a.y1, b.y1) > Math.max(a.y0, b.y0);
function birlesdir(gem = [], st = []) {
  const s = st.filter(b => kenaraYaxin(b) && sahe(b) <= H.kicik && !gem.some(g => kesisir(g, b)));
  // Çox statik namizəd — hərəkətsiz kamera hissəsidir (dashcam paneli, tarix yazısı ilə 9 qutu, iş 46259581015): statik yol götürülmür.
  return [...gem, ...(s.length > H.statikMax ? [] : s)];
}
// Qutular → { sil } (montaj təmizləyir) və ya { redd: səbəb }. Zolaq/altyazı: kadrın eninə uzanan; aşağıdadırsa bizim blok örtür
// (yerlesdir), ortadadırsa və hündürdürsə görüntünü korlayır — rədd. Mərkəzdəki böyük loqo və kadrın çoxunu tutan örtük — rədd.
// Üz (koordinator, 2026-11-30; iş 46350760548): «BEANYMAN SPORTS» nişanı mənbədə danışanın sağ gözünün üstündə idi (x 0,55–0,85,
// y 0,16–0,26), bulanıq yamaq üzün yarısını örtdü və video getdi. Örtük əsas obyektin üstündədirsə «təmizləndi» sayılmır: yamaq üzü
// korlayır, kəsim isə üzü kəsər — klip götürülmür. Hədd: qutunun ≥ UZ_PAY-ı üzün üstündədir.
const UZ_PAY = 0.2, UZ_ZOLAQ_HUND = 0.22, UZ_ZOLAQ_SAHE = 0.25;
const kesisme = (a, b) => Math.max(0, Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0)) * Math.max(0, Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0));
// Üzün üstündə: kəsişmə qutunun və ya ÜZÜN sahəsinin UZ_PAY-ı qədərdir (2026-12-01, iş 46637852479 — kadrın 77%-ni tutan «altyazi» qutusu
// üzü tam örtürdü, amma kəsişmə qutunun öz sahəsinə görə kiçik idi və «üzün üstündə deyil» sayıldı).
function uzUstunde(b, uzler = []) {
  const a = sahe(b);
  return a > 0 && uzler.some(u => { const k = kesisme(b, u), au = sahe(u); return k / a >= UZ_PAY || (au > 0 && k / au >= UZ_PAY); });
}
// uzler === null: üzlər bilinmir (Gemini cavab vermədi, cavab pozuldu) — ehtiyat həndəsə: kadrın orta-yuxarı hissəsinə (üz adətən oradadır)
// düşən, kadrın ≥ 1%-ni tutan yama riskdir, klip götürülmür.
const ZOLAQ_KENAR_MAX = 0.45;
const ORTA = { x0: 0.25, x1: 0.75, y0: 0.08, y1: 0.6 }, ORTA_SAHE = 0.01;
const SAXLA_HUND = 0.5, SAXLA_MAX = 0.5;
function qerar(qutular, uzler = [], o = {}) {
  const sil = [], atilan = [], saxla = [], danisiq = [];
  for (const b of qutular || []) {
    if (danisiqdir(b) || sehne(b) || ozNisan(b)) { danisiq.push(b); continue; }
    if (uzler === null && !(b.tip === "altyazi" || b.tip === "zolaq" || b.x1 - b.x0 >= 0.6) && sahe(b) >= ORTA_SAHE) {
      const cx = (b.x0 + b.x1) / 2, cy = (b.y0 + b.y1) / 2;
      if (cx > ORTA.x0 && cx < ORTA.x1 && cy > ORTA.y0 && cy < ORTA.y1) return { redd: `${b.tip} kadrın orta hissəsindədir, üzlər bilinmir (Gemini cavab vermədi) — təmizləmə əsas obyekti korlaya bilər` };
    }
    // Yalnız statik tapmanın qutusu (Gemini görməyib) üzün üstündədirsə klip atılmır, qutu təmizlənmir (iş 46733544924, Ms. Rachel —
    // tripod kadrında mikrofonun hissəsi): üz korlanmır; əsl örtük olsa montajdan əvvəlki OCR və son qapı tutur.
    if (b.tip === "statik" && uzUstunde(b, uzler || [])) { atilan.push(b); continue; }
    // Sahibin elementi (sahib, 2026-12-09: «örtmək rədd etməkdən yaxşıdır»; Ronieutd 2128497642644885828 — «JAFARGULIYEV» yazısı üzün üstündə):
    // rədd yox, qutu bulanıq yamaqla örtülür (üzün bir hissəsi yumşaq bulanıqlaşsa da). o.uzOrt olmasa əvvəlki rədd.
    if (uzUstunde(b, uzler || [])) {
      // Geniş «zolaq» (en ≥ 0,6, qruplaşmış OCR qutusu) da örtülür, amma yalnız alçaqdırsa (hündürlük ≤ 0,22) və kiçikdirsə (sahə ≤ 0,25) —
      // Ronieutd 2128497642644885828: «zolaq «JAFARGULIYEV» üzün üstündədir». Hündür/böyük zolaq üzü tam örtər — rədd qalır.
      const zolaqOrt = (b.tip === "altyazi" || b.tip === "zolaq" || b.x1 - b.x0 >= 0.6) && b.y1 - b.y0 <= UZ_ZOLAQ_HUND && sahe(b) <= UZ_ZOLAQ_SAHE;
      if (o.uzOrt && (!(b.tip === "altyazi" || b.tip === "zolaq" || b.x1 - b.x0 >= 0.6) || zolaqOrt)) { sil.push({ ...b, uzUstu: true }); continue; }
      return { redd: `${b.tip}${b.yazi ? ` «${b.yazi.slice(0, 30)}»` : ""} üzün üstündədir — təmizləmə əsas obyekti (üzü) korlayır` };
    }
    const a = sahe(b), cx = (b.x0 + b.x1) / 2, cy = (b.y0 + b.y1) / 2, en = b.x1 - b.x0, hund = b.y1 - b.y0;
    const zolaq = b.tip === "altyazi" || b.tip === "zolaq" || en >= 0.6;
    if (zolaq) {
      // Kadrın böyük hissəsini tutan «zolaq/altyazı» qutusu (2026-12-01, iş 46637852479 «Bal yarmarkası»: Gemini altyazını y 0–0,82 kimi
      // verdi, panel bütün kadrı tünd rəngə boyadı, video qara ekranla getdi) — tapma səhvdir və ya təmizləmə görüntünü örtür: klip götürülmür.
      // Kənara söykənən zolaq (sahib, 2026-12-08: «altyazi kadrın 29%-ni tutur» — X linki 2129582672150405420, futbol klipi, mənasız rədd):
      // kadrın aşağı və ya yuxarı kənarında dayanan geniş yazı zolağı klipi korlamır — aşağıdakını bizim panel/zum örtür, yuxarıdakı bulanıq
      // yamaqla silinir. Ona görə kənardakı zolaq üçün hədd geniş (ZOLAQ_KENAR_MAX); üzün üstündə olsa yuxarıda artıq rədd edilib. Ortadakı
      // və ya kadrın çoxunu tutan (Bal yarmarkası, 74%) rədd qalır.
      const kenarda = b.y1 >= 0.9 || b.y0 <= 0.1, hMax = kenarda ? ZOLAQ_KENAR_MAX : H.zolaqMax, aMax = kenarda ? ZOLAQ_KENAR_MAX : H.zolaqSahe;
      // Quruluşlu örtük (sahib, 2026-12-08: Ronieutd futbol klipi — «altyazı» əslində videonun öz reytinq siyahısıdır «1: 2: 3: …», solda,
      // hündürlük 65%): hündür şaquli zolaq (≥ SAXLA_HUND) və ya kənarda olmayan ≥ 25% sahə mənasız «silinəcək yazı» deyil, videonun məzmunudur —
      // klip rədd edilmir, təmizlənmir: örtük olduğu kimi qalır (saxla), montaj bizim başlıq blokunu/çərçivəsini onun ətrafında qurur. Rədd
      // yalnız kadrı tamam örtəndə (SAXLA_MAX sahədən çox — tapma səhvi) və ya üzün üstündə olanda (yuxarıda artıq rədd edilib).
      const yapisan = !kenarda && (hund >= SAXLA_HUND || a > 0.25) || (hund >= SAXLA_HUND && en < 0.6);
      if ((hund > hMax || a > aMax) && yapisan && a <= SAXLA_MAX) { saxla.push(b); continue; }
      if (hund > hMax || a > aMax) return { redd: `${b.tip} kadrın ${Math.round(a * 100)}%-ni tutur (hündürlük ${Math.round(hund * 100)}%) — təmizləmə görüntünü örtər` };
      if (hund > H.zolaqH && b.y1 < 0.55 && !kenarda) return { redd: `${b.tip} kadrın ortasında, hündür (${Math.round(hund * 100)}%) — təmizləmək görüntünü korlayır` };
      sil.push({ ...b, zolaq: true });
      continue;
    }
    if (a > H.boyuk) return { redd: `${b.tip} kadrın ${Math.round(a * 100)}%-ni tutur` };
    if (a > H.merkezBoyuk && cx > 0.3 && cx < 0.7 && cy > 0.3 && cy < 0.7) return { redd: `${b.tip} kadrın mərkəzindədir (${Math.round(a * 100)}%)` };
    sil.push(b);
  }
  return { sil, ...(danisiq.length ? { danisiq } : {}), ...(atilan.length ? { atilan } : {}), ...(saxla.length ? { saxla } : {}) };
}
// Saxlanan quruluşlu örtüyün içində qalan yazı (saxla qutusunun ≥ 60%-i): yad yazı sayılmır və təmizlənmir.
function saxlaIcinde(q, saxla = []) {
  if (!q || !saxla?.length) return false;
  const a = Math.max(0, (q.x1 - q.x0) * (q.y1 - q.y0));
  return a > 0 && saxla.some(b => kesisme(q, b) / a >= 0.6);
}
// Seçimin sonunda: { qutular, sil, redd, yol } — yol: hansı tapma işlədi ("gemini+statik", "statik", "heç biri").
// tam: bütöv klip (sahib/tam — video-menbe.cjs tamKlip): statik və Gemini tapması bütün pəncərəyə (TAM_PENCERE_S) baxır.
async function tap(file, { env = process.env, fetch: f = globalThis.fetch, log = () => {}, deps = {}, tam = false, uzOrt = false } = {}) {
  const t0 = Date.now();
  const gm = await (deps.gemini || gemini)(file, { env, fetch: f, log, deps, tam });
  const {sil:qutular,danisiq=[]} = yalnizLoqo({sil:gm.qutular || []});
  const yol = gm.xeta ? "OCR" : gm.birge ? "gemini (kadr yoxlaması ilə bir sorğuda)" : "gemini";
  const uzler = gm.uzler || null;
  return { ...qerar(qutular, uzler, { uzOrt }), qutular, uzler, yol,
    ...(danisiq.length ? { danisiq } : {}), ...(gm.xeta ? { gemXeta: gm.xeta } : {}), ms: Date.now() - t0 };
}

// --- Montaj: mənbə qutusu → çıxış kadrının pikselləri və filtr ---------------------------------------------------------------
// c: { w, h, cx } (klip), W×H çıxış; geniş klip hündürlüyə görə böyüdülüb x-dən kəsilir, şaquli klip örtərək böyüdülüb ortadan kəsilir.
function xerite(c, W, Hh, wide) {
  if (wide) {
    const sw = Math.round(Hh * c.w / c.h / 2) * 2, cx = c.cx >= 0 && c.cx <= 1 ? c.cx : 0.5;
    const x = Math.max(0, Math.min(sw - W, Math.round(cx * sw - W / 2)));
    return { sx: sw, sy: Hh, ox: x, oy: 0 };
  }
  const k = Math.max(W / c.w, Hh / c.h), sw = c.w * k, sh = c.h * k;
  return { sx: sw, sy: sh, ox: (sw - W) / 2, oy: (sh - Hh) / 2 };
}
function cixisQutu(b, m, W, Hh) {
  const x0 = Math.max(0, Math.floor(b.x0 * m.sx - m.ox)), x1 = Math.min(W, Math.ceil(b.x1 * m.sx - m.ox));
  const y0 = Math.max(0, Math.floor(b.y0 * m.sy - m.oy)), y1 = Math.min(Hh, Math.ceil(b.y1 * m.sy - m.oy));
  return x1 > x0 && y1 > y0 ? { x0, y0, x1, y1 } : null;
}
// Geniş klipin kəsmə yeri: ağıllı kəsimin cx-i ətrafında, pəncərəyə düşən örtük sahəsi ən az olan yer (bərabərdirsə cx-ə ən yaxın).
function kesmeYeri(c, sil, W, Hh) {
  if (!sil?.length) return c.cx;
  const sw = Math.round(Hh * c.w / c.h / 2) * 2, max = sw - W;
  if (max <= 0) return c.cx;
  const base = Math.max(0, Math.min(max, Math.round((c.cx >= 0 && c.cx <= 1 ? c.cx : 0.5) * sw - W / 2)));
  let best = base, bestCost = Infinity;
  for (let x = 0; x <= max; x += 8) {
    const m = { sx: sw, sy: Hh, ox: x, oy: 0 };
    const cost = sil.filter(b => !b.zolaq).reduce((s, b) => { const q = cixisQutu(b, m, W, Hh); return s + (q ? (q.x1 - q.x0) * (q.y1 - q.y0) : 0); }, 0) * 1000 + Math.abs(x - base);
    if (cost < bestCost) { bestCost = cost; best = x; }
  }
  return (best + W / 2) / sw;
}
// Böyüdüb kəsmə (koordinator, 2026-11-29, avtobus klipi: zolaq üçün tünd panel blokun altında ~270 px boş sahə qoyurdu): blokun zonasına
// düşən zolaq kadrın aşağısındadırsa klip ən çox ZUM_MAX dəfə böyüdülür və yuxarıdan tutulur ki, zolağın üst kənarı kadrın altından
// çıxsın — panel lazım olmur, görüntü bütün kadrı tutur (bizim adi görünüş). Daha çox lazımdırsa (zolaq ortadadır, kəsim kadrın yarısını
// aparardı) panel qalır. Qaytarır: yeni xəritə { sx, sy, ox, oy, z } (xerite kimi) və ya null.
const ZUM_MAX = 1.35;
// Panel və böyütmə yalnız geniş zolaq üçündür (kadr eninin ≥ yarısı: altyazı, xəbər zolağı); kiçik loqo/su nişanı blokun zonasında da
// delogo ilə silinir (avtobus klipində y 0,60-dakı kiçik «MaraqliTV» nişanı bütün klipi panelə salırdı).
const genis = (q, W) => q.x1 - q.x0 >= W * 0.5;
function zum(sil, m, W, Hh, blokUst, max = ZUM_MAX) {
  let top = Infinity;
  for (const b of sil || []) {
    if (danisiqdir(b)) continue;
    const q = cixisQutu(b, m, W, Hh);
    if (q && q.y1 > blokUst - 10 && genis(q, W)) top = Math.min(top, b.y0 * m.sy - 12);   // zolağın üstü (böyüdülmüş klipdə, kəsimdən əvvəl), 12 px ehtiyat
  }
  if (!Number.isFinite(top) || top <= 0) return null;
  const z = Hh / top;
  if (z <= 1 || z > max) return null;
  const sx = Math.round(m.sx * z / 2) * 2, sy = Math.round(m.sy * z / 2) * 2;
  const ox = Math.max(0, Math.min(sx - W, Math.round((m.ox + W / 2) * z - W / 2)));
  return { sx, sy, ox, oy: 0, z: Math.round(z * 100) / 100 };
}
// Kadrdan çıxarma (koordinator, 2026-11-29: delogo görünən zolaqlı iz qoyurdu — yük maşını videosu, iş 46274809532): kiçik böyütmə
// (≤ ZUM_MAX) və pəncərənin sürüşdürülməsi ilə örtükləri kadrdan çıxarmaq. Əvvəl hamısını, sonra kənardakıları (kadrın kənarından
// KENAR qədər) və blokun zonasındakı geniş zolağı sınayır; ən kiçik böyütmə seçilir, pəncərə əvvəlki yerinə ən yaxın. Alınmasa null
// (zum — yalnız zolaq, sonra delogo + bulanıq yamaq). Qaytarır: xəritə { sx, sy, ox, oy, z, cixan } (cixan — kadrdan çıxan qutuların sayı).
const KENAR = 0.2, PAY = 10, CIXAR_MAX = 1.2, YUMSAQ = 18;   // YUMSAQ: yamağın kənarında tədricən şəffaflaşma (px)   // loqo üçün yüngül böyütmə (zolaq üçün zum — ZUM_MAX)
function cixar(sil, m, W, Hh, blokUst, max = CIXAR_MAX) {
  // Böyük qutu (kadrın > 10%-i, məsələn ortadakı geniş altyazı) kadrdan çıxarılmır: pəncərə səhnədən uzaqlaşardı (Misir klipi, 2026-11-29).
  const qs = (sil || []).map(b => ({ b, q: cixisQutu(b, m, W, Hh) })).filter(x => x.q && (sahe(x.b) <= 0.1 || (x.q.y1 > blokUst - 10 && x.q.y0 >= Hh * 0.6 && genis(x.q, W))));
  if (!qs.length) return null;
  const kenar = ({ q }) => q.x0 < W * KENAR || q.x1 > W * (1 - KENAR) || q.y0 < Hh * KENAR || q.y1 > Hh * (1 - KENAR);
  const zona = ({ q }) => q.y1 > blokUst - 10 && q.y0 >= Hh * 0.6 && genis(q, W);   // kadrın aşağısındakı zolaq
  const destler = [qs, qs.filter(x => kenar(x) || zona(x))].filter((d, i, a) => d.length && (i === 0 || d.length < a[0].length));
  for (const dest of destler) {
    for (let z = 1; z <= max + 1e-9; z = Math.round((z + 0.01) * 100) / 100) {
      const sx = Math.round(m.sx * z / 2) * 2, sy = Math.round(m.sy * z / 2) * 2;
      if (sx < W || sy < Hh) continue;
      const qutu = dest.map(({ b }) => ({ x0: b.x0 * sx - PAY, x1: b.x1 * sx + PAY, y0: b.y0 * sy - PAY, y1: b.y1 * sy + PAY }));
      const bx = Math.max(0, Math.min(sx - W, Math.round((m.ox + W / 2) * z - W / 2))), by = Math.max(0, Math.min(sy - Hh, Math.round((m.oy + Hh / 2) * z - Hh / 2)));
      const xs = [bx, ...qutu.flatMap(q => [Math.ceil(q.x1), Math.floor(q.x0 - W)])].map(x => Math.max(0, Math.min(sx - W, x)));
      const ys = [by, ...qutu.flatMap(q => [Math.ceil(q.y1), Math.floor(q.y0 - Hh)])].map(y => Math.max(0, Math.min(sy - Hh, y)));
      let best = null;
      for (const ox of xs) for (const oy of ys) {
        if (qutu.some(q => q.x1 > ox && q.x0 < ox + W && q.y1 > oy && q.y0 < oy + Hh)) continue;
        const d = Math.abs(ox - bx) + Math.abs(oy - by);
        if (!best || d < best.d) best = { ox, oy, d };
      }
      if (best) return { sx, sy, ox: best.ox, oy: best.oy, z: Math.round(z * 100) / 100, cixan: dest.length };
    }
  }
  return null;
}
// Bulanıq yamaq: delogo-dan sonra qalan zolaqlı izin üstünə (kadrda qalan kiçik qutular). Qaytarır: [{ x, y, w, h, r }] (çıxış pikseli).
function yamaqlar(sil, m, W, Hh, blokUst) {
  const out = [];
  for (const b of sil || []) {
    if (danisiqdir(b)) continue;
    const q = cixisQutu(b, m, W, Hh);
    if (!q || (q.y1 > blokUst - 10 && genis(q, W))) continue;   // kadrdan kənar və ya panelin altında
    const e = 6 + YUMSAQ, x = Math.max(0, q.x0 - e), y = Math.max(0, q.y0 - e), w = Math.min(W, q.x1 + e) - x, h = Math.min(Hh, q.y1 + e) - y;   // içi delogo-nu tam örtür, kənarı yumşaq
    const ew = w - (w % 2), eh = h - (h % 2), kic = Math.min(ew, eh);   // boxblur: luma radiusu ≤ ölçünün yarısı, xroma (yuv420) ≤ dörddə biri
    if (kic > 8) {
      const r = Math.max(1, Math.min(40, Math.floor(kic / 2) - 1)), rc = Math.max(1, Math.min(20, Math.floor(kic / 4) - 1));
      // delogo yoxdur (uzUstu) — bulanıqlıq yazını oxunmaz etməlidir, amma üz kəskin zolaq almasın
      if (out.some(p => p.x === x && p.y === y && p.w === ew && p.h === eh)) continue;
      out.push({ x, y, w: ew, h: eh, r: b.uzUstu ? Math.max(3, Math.min(24, Math.floor(kic / 3))) : r, rc: b.uzUstu ? Math.max(2, Math.min(12, Math.floor(kic / 6))) : rc });
    }
  }
  return out;
}
// Filtr hissəsi (crop-dan sonra): blokun zonasına (blokUst-dən aşağı) düşən geniş zolaq üçün qeyri-şəffaf fon blokUst-dən kadrın sonuna qədər;
// qalan kiçik qutular delogo ilə (kadrın kənarından 1 px içəri). rengHex: blokun fon rəngi.
function filtr(sil, m, W, Hh, blokUst, rengHex) {
  const parts = [];
  let ort = Infinity;
  for (const b of sil || []) {
    if (danisiqdir(b)) continue;
    const q = cixisQutu(b, m, W, Hh);
    if (!q) continue;   // kəsmə pəncərəsindən kənardadır
    if (b.uzUstu) continue;   // sahibin elementi: üzün üstündəki yazı yalnız yumşaq bulanıq yamaqla (delogo üzün üstündə zolaqlı iz qoyur)
    if (q.y1 > blokUst - 10 && genis(q, W)) { ort = Math.min(ort, q.y0 - 12); continue; }   // geniş zolaq blokun zonasında: üstündən kadrın sonuna qədər qeyri-şəffaf
    const x = Math.max(1, q.x0 - 4), y = Math.max(1, q.y0 - 4), w = Math.min(W - 2, q.x1 + 4) - x, h = Math.min(Hh - 2, q.y1 + 4) - y;
    if (w > 2 && h > 2) parts.push(`delogo=x=${x}:y=${y}:w=${w}:h=${h}`);
  }
  if (Number.isFinite(ort)) { const y = Math.max(0, Math.floor(ort)); parts.push(`drawbox=x=0:y=${y}:w=${W}:h=${Hh - y}:color=0x${rengHex}@1:t=fill`); }
  return [...new Set(parts)].join(",");
}

// --- Bağlı qapı: hazır videonun kadrları --------------------------------------------------------------------------------------
const YOXLA_PROMPT = `Sən 8ulduz.az xəbər saytının video redaktorusan. Kadrlar bizim hazır videomuzdandır. BİZİM olanlar: «8ulduz.az» loqosu (ağ «8», sarı «ulduz», ağ «.az»),
aşağıdakı blokda ağ/narıncı başlıq və altyazı, «Mənbə: …» və «Görüntü: …» sətri, sonluqdakı abunə yazısı. Bunlardan BAŞQA görünən örtük
varmı: başqa kanalın və ya saytın loqosu, su nişanı, başlıq və ya xəbər zolağı, @hesab, kanal adı, reklam?
${DANISIQ} Mənbədən qalan danışıq altyazısı da yad örtükdür. Öz tərcüməmiz və başlığımız bizə aiddir.
Hadisənin öz yazıları (lövhə, nömrə, köynək) sayılmır. Silinmiş loqonun yerindəki bulanıq və ya yaxılmış sahə də örtük sayılmır, əgər
orada oxunan yazı və ya tanınan nişan qalmayıbsa. Bizim yazılarımızın rəngli fon qutusu YOXDUR (ağ və narıncı hərflər, tünd göy keçid
üstündə): rəngli (qırmızı, çəhrayı, sarı və s.) fonlu və ya bizimkindən fərqli şriftli yazı — blokun içində, bizim altyazının arxasında
və ya üst-üstə olsa da — YAD örtükdür (2026-11-29: «Tanınmış azərbaycanlı aktyor…» altyazısı bizimki sayılıb paylaşılmışdı). Əmin
olmayanda yad: true.
yad: true olanda MÜTLƏQ yaz: sebeb — nə qalıb (yazının özü, loqonun adı), yer — kadrın harasında (sol yuxarı, ortada, aşağıda və s.),
kadr — hansı kadrda (1-dən başlayan nömrə).
Yalnız JSON qaytar: {"yad": false, "sebeb": ""} və ya {"yad": true, "sebeb": "MARAQLI TV loqosu", "yer": "sol yuxarı", "kadr": 2}`;
// --- Bizim yazılar (koordinator, 2026-11-29: «son qapı bizim bloku tanımaq üçün təxminə yox, məlum məlumata söykənsin»; iş 46280397051 —
// mənbənin çəhrayı fonlu altyazısı bizim blokun altında oxunurdu, Gemini onu bizimki saymışdı). Bizim hər yazımız montajın ASS
// faylındadır: mətn, vaxt, yer. Gemini-dən hökm istənmir, kadrdakı BÜTÜN yazılar (OCR) istənir; hökmü kod verir — kadrda o anda, o
// yerdə bizim sətirlərdən biri olmayan hər üst yazı yaddır. Rəng, fon, şrift əlamətinə baxılmır.
const qatla = s => String(s ?? "").toLocaleLowerCase("az").normalize("NFD").replace(/\p{M}/gu, "").replace(/ə/g, "e").replace(/ı/g, "i")
  .replace(/[^\p{L}\p{N}]+/gu, " ").trim();
const sozler = s => qatla(s).split(" ").filter(w => w.length >= 2);
function lev(a, b) {
  let p = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const c = [i];
    for (let j = 1; j <= b.length; j++) c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    p = c;
  }
  return p[b.length];
}
// OCR-un kiçik səhvi (bir-iki hərf) və kəsilmiş söz («Ətraflı» → «raflı», kadrın kənarı, keçid) eyni söz sayılır; qısa sözlər yalnız tam eyni.
// a — kadrda oxunan, b — bizim söz.
const yaxin = (a, b) => a === b || (Math.min(a.length, b.length) >= 4 && (lev(a, b) <= (Math.max(a.length, b.length) >= 8 ? 2 : 1) || b.includes(a)));
const assVaxt = s => { const [h, m, x] = String(s).trim().split(":"); return (+h) * 3600 + (+m) * 60 + (+x); };
// ASS → [{ metn, t0, t1, y0, y1, stil }] (y kadrın hündürlüyünə nisbətən 0–1). Çəkilişlər (\p1: kompas, xətt, fon) yazı deyil.
// Brand: loqo sətri. 2026-11-30-dan loqo bütöv şəkildir, ASS-də onun yerində görünməz «8ulduz.az»; köhnə montajlarda yalnız «.az» idi
// (loqo şəkli «8ULDUZ» ilə birlikdə oxunurdu).
function assYazilar(ass) {
  const st = {}, out = [];
  let resY = 1920;
  for (const l of String(ass ?? "").split(/\r?\n/)) {
    let m;
    if ((m = /^PlayResY:\s*(\d+)/.exec(l))) resY = +m[1];
    else if (l.startsWith("Style:")) { const f = l.slice(6).split(","); st[f[0].trim()] = { fs: +f[2] || 48, an: +f[18] || 7 }; }
    else if (l.startsWith("Dialogue:")) {
      const f = l.slice(9).split(","), text = f.slice(9).join(","), stil = String(f[3] || "").trim();
      if (/\\p[1-9]/.test(text)) continue;
      const metn = text.replace(/\{[^}]*\}/g, "").replace(/\\[Nn]/g, "\n").replace(/\\h/g, " ").trim();
      if (!metn) continue;
      const s = st[stil] || { fs: 48, an: 7 }, olcu = +(/\\fs([\d.]+)/.exec(text)?.[1]) || s.fs, an = +(/\\an(\d)/.exec(text)?.[1]) || s.an;
      const p = /\\(?:pos|move)\(\s*[\d.]+\s*,\s*([\d.]+)/.exec(text), h = olcu * 1.25 * metn.split("\n").length;
      let y0 = 0, y1 = resY;
      if (p) { const y = +p[1]; y0 = an >= 7 ? y : an >= 4 ? y - h / 2 : y - h; y1 = y0 + h; }
      const r = x => Math.round(x / resY * 1000) / 1000;
      out.push({ metn: stil === "Brand" && metn.startsWith(".") ? `8ULDUZ${metn}` : metn.replace(/\n/g, " "), t0: assVaxt(f[1]), t1: assVaxt(f[2]), y0: r(y0), y1: r(y1), stil });
    }
  }
  return out;
}
const qutuY = b => (Array.isArray(b) && b.length === 4 && b.every(Number.isFinite) && b[2] > b[0] ? [b[0] / 1000, b[2] / 1000] : null);
const yerAdi = b => {
  if (!(Array.isArray(b) && b.length === 4)) return "";
  const cy = (b[0] + b[2]) / 2000, cx = (b[1] + b[3]) / 2000;
  return `${cx < 0.33 ? "sol " : cx > 0.67 ? "sağ " : ""}${cy < 0.33 ? "yuxarıda" : cy > 0.67 ? "aşağıda" : "ortada"}`;
};
const BIZIM_NISAN = /8ulduz|ulduz|kompas/;
const ORTUK_UST = 0.75;   // kadrdakı yazının sözlərinin ən azı bu qədəri bizim sətirlərdə olmalıdır
// OCR cavabı + bizim yazılar → { ok, say } | { gecmir } | { yox } (cavab işə yaramır: təkrar soruşulur).
// Hər kadrda o an (±0,4 s) görünən bizim sətirlərin sözləri bir «ehtiyat»dır: kadrdakı hər yazı öz sözlərini oradan götürür (hər söz bir
// dəfə). Sözlərinin ≥ 75%-i tapılmayan yazı yaddır. Bizim mətnin ikinci nüsxəsi (mənbənin öz başlığı çox vaxt bizim başlığın eynisidir)
// ehtiyatda söz tapmır — yaddır. Qutu yalnız sıra üçündür: bizim sətrin yerinə ən yaxın yazı onu birinci götürür (Gemini-nin qutusu
// bəzən 20% sürüşür — iş 46282904142, aktyor, 2-ci cəhd — ona görə yer özü hökm deyil).
function tutusdur(j, bizim, vaxtlar, nitq = [], transkript = "", loqoRejimi = false) {
  if (!Array.isArray(j?.kadrlar)) return { yox: "cavabda kadrlar yoxdur" };
  const yad = [], say = { bizim: 0, sehne: 0 }, danisiq = [];
  const oxunan = j.kadrlar.map((k, i) => Array.isArray(k?.yazilar) ? k.yazilar.map(x => ({ ...x, kadr: Number(k.kadr) || i + 1 })) : []);
  // Hazır videoda bizim dəyişən ASS sətirləri də eyni yerdədir. Onlar mənbə üçün sübut ola bilməz.
  const qorunan = bizim.length ? new Set(oxunan.flat().filter(danisiqdir)) : danisiqSetri(oxunan.flat());
  // Hazır kadrda mənbədən qalan altyazını əvvəlki sətirlə də tanı.
  const setir = s => String(s || "").normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");
  const evvel = new Set(nitq.map(setir).filter(s => s.length >= 4));
  // Mənbə səsində eyni ifadə varsa, OCR-in «digər» saydığı nitq sətrini qoru.
  const soz = s => String(s || "").normalize("NFKC").toLowerCase().match(/[\p{L}\p{N}]+/gu) || [];
  const ses = " " + soz(transkript).join(" ") + " ";
  if (!bizim.length && transkript) for (const x of oxunan.flat()) {
    if (x.sehne || x.danisiq === false || (x.tip && !["diger","altyazi"].includes(x.tip)) ||
        /@|#|https?:|www\.|\.com\b|\.az\b/i.test(x.metn)) continue;
    const s = soz(x.metn);
    if (s.length >= 3 && s.join("").length >= 10 && ses.includes(" " + s.join(" ") + " ")) qorunan.add(x);
  }
  let gozlenen = 0, toqqusma = 0;
  j.kadrlar.forEach((k, i) => {
    const n = Number.isInteger(+k?.kadr) && +k.kadr >= 1 ? +k.kadr : i + 1, t = vaxtlar[n - 1];
    const indi = bizim.filter(b => t == null || (b.t0 - 0.4 <= t && t <= b.t1 + 0.4));
    if (indi.some(b => sozler(b.metn).length)) gozlenen++;
    const yaninda = (box, pay) => { const y = qutuY(box); return y ? indi.filter(b => b.y0 - pay <= y[1] && y[0] <= b.y1 + pay) : indi; };
    const ehtiyat = indi.flatMap(b => sozler(b.metn).map(w => ({ w, y: (b.y0 + b.y1) / 2, alindi: false })));
    const tutar = s => s.filter(w => ehtiyat.some(e => yaxin(w, e.w))).length / s.length >= ORTUK_UST;
    const mesafe = (box, s) => {
      const y = qutuY(box), uy = ehtiyat.filter(e => s.some(w => yaxin(w, e.w)));
      return y && uy.length ? Math.min(...uy.map(e => Math.abs(e.y - (y[0] + y[1]) / 2))) : 0;
    };
    const yazilar = oxunan[i].map(x => ({ x, s: sozler(x?.metn) })).filter(o => o.s.length || qorunan.has(o.x) || (loqoRejimi && (sehne(o.x) || menbeYazisi(o.x) || loqodur(o.x))));
    for (const o of yazilar.filter(o => sehne(o.x))) say.sehne++;
    const ust = yazilar.filter(o => loqoRejimi || !sehne(o.x)).map(o => ({ ...o, d: mesafe(o.x.box, o.s) })).sort((a, b) => a.d - b.d);
    const ozQutu = [], menbeQutu = [];
    for (const { x, s } of ust) {
      const al = [];
      for (const w of s) {
        const e = ehtiyat.filter(e => !e.alindi && !al.includes(e) && yaxin(w, e.w)).sort((a, b) => Math.abs(a.y - (qutuY(x.box)?.[0] ?? a.y)) - Math.abs(b.y - (qutuY(x.box)?.[0] ?? b.y)))[0];
        if (e) al.push(e);
      }
      if (sehne(x) && loqoRejimi) { menbeQutu.push(x); danisiq.push({box:x.box,metn:x.metn,t,kadr:n,tip:"sehne",sehne:true}); continue; }
      if (al.length / s.length >= ORTUK_UST) { al.forEach(e => { e.alindi = true; }); say.bizim++; ozQutu.push(x); continue; }
      const nitqdir = qorunan.has(x) || (x.danisiq !== false && (!x.tip || ["diger", "altyazi"].includes(x.tip)) && evvel.has(setir(x.metn)));
      const tip = nitqdir ? "danisiq" : x.tip || "diger";
      const yadYazi = menbeYazisi({...x,tip});
      if ((!bizim.length && nitqdir) || (loqoRejimi && !loqodur(x) && (!bizim.length || !yadYazi))) {
        menbeQutu.push(x);
        danisiq.push({ box: x.box, metn: String(x.metn || "").slice(0, 180), t, kadr: n, tip });
        continue;
      }
      yad.push({ ...(loqoRejimi ? {tip} : {}), metn: String(x.metn).replace(/\s+/g, " ").trim(), yer: yerAdi(x.box), kadr: n, t, oxsar: tutar(s), ...(Array.isArray(x.box) ? { box: x.box } : {}) });
    }
    // Sonluq kadrı: ekran bizim tünd fonumuzdur, ortada bizim böyük loqo və kompas — yazısız nişan bizimdir (iş 46288789629: «logo_nisan»,
    // qutusuz). Yazılar yenə yoxlanır.
    // Eyni kadrda mənbənin yazısını bizim yazı basırsa, mənbəni silmə.
    if (loqoRejimi && bizim.length) for (const a of menbeQutu) for (const b of ozQutu) {
      if (!qutuY(a.box) || !qutuY(b.box) || setir(a.metn) === setir(b.metn)) continue;
      const [y,x,v,u] = a.box, [p,q,r,s] = b.box;
      const ortaq = Math.max(0,Math.min(u,s)-Math.max(x,q)) * Math.max(0,Math.min(v,r)-Math.max(y,p));
      const kicik = Math.min((u-x)*(v-y),(s-q)*(r-p));
      if (kicik > 0 && ortaq > kicik * 0.4) toqqusma ||= n;
    }
    const sonluqda = indi.some(b => b.stil === "Outro");
    for (const q of Array.isArray(k?.nisanlar) && !sonluqda ? k.nisanlar : []) {
      if (BIZIM_NISAN.test(qatla(q?.ad))) continue;
      if (qutuY(q?.box) && yaninda(q.box, 0.03).some(b => b.stil === "Brand" || b.stil === "Outro")) continue;   // loqo sətri, sonluğun kompası
      if (loqoRejimi && (sehne(q) || (!loqodur(q) && !menbeYazisi(q)))) continue;
      yad.push({ ...(loqoRejimi ? {tip:"loqo",box:q.box} : {}), metn: `nişan: ${String(q?.ad || "adsız").trim()}`, yer: yerAdi(q?.box), kadr: n, t });
    }
  });
  if (toqqusma) return { toqqusma, danisiq, ...(yad.length ? {yad} : {}), gecmir: "mənbə yazısı ilə bizim yazı üst-üstə düşür, kadr " + toqqusma };
  if (yad.length) {
    const y = yad[0], vaxt = y.t != null ? ` ${y.t} s` : "";
    const izah = [`bizim olmayan yazı «${y.metn.slice(0, 80)}»${y.oxsar ? " (bizim sətrin ikinci nüsxəsi — mənbənin öz yazısı)" : ""}`, y.yer && `yer: ${y.yer}`,
      `kadr ${y.kadr}${vaxt}`, yad.length > 1 && `cəmi ${yad.length} yad yazı`].filter(Boolean).join("; ");
    return { gecmir: `yad örtük qalıb: ${izah}`, yad, ...(danisiq.length ? { danisiq } : {}) };
  }
  // Bizim yazılar görünən kadrlarda OCR onları da oxumayıbsa cavab etibarlı deyil (boş siyahı «yad yoxdur» demək deyil).
  if (gozlenen && !say.bizim) return { yox: "OCR bizim yazılarımızı da oxumadı" };
  return { ok: true, say, ...(danisiq.length ? { danisiq } : {}) };
}

const OCR_PROMPT = `Sən video redaktorusan. {kontekst}
Hər kadrda OXUNAN BÜTÜN yazıları ver — videonun üstünə sonradan qoyulmuş hər yazını: başlıq, altyazı, loqonun adı, su nişanı, @hesab,
kanal və ya sayt adı, xəbər zolağı, reklam, sonluq yazıları. Bir yazı başqasının arxasında, altında və ya üst-üstədirsə — hər birini
ayrıca ver. Yazını kadrda gördüyün kimi yaz (düzəltmədən, tərcüməsiz); bir neçə sətirlik altyazı bir yazıdır. Hansı yazının kimin
olduğunu qərar vermə — hamısını ver. Hadisənin içindəki, kamera ilə çəkilmiş yazılar üçün "sehne": true — küçə lövhəsi, maşın
nömrəsi, köynək, səhnədəki ekran, çəkilən əşyanın, cihazın və qablaşdırmanın üzərindəki marka və yazı, cihazın ekranında və ya divara
salınan görüntüdə görünən menyu (səhnə yazısı kadrla birlikdə perspektivdə görünür, əşya ilə hərəkət edir). Videonun üstünə montajda
qoyulan yazı (düz, kadrın kənarına bərkidilmiş) səhnə deyil. Bulanıq sahədə oxunmayan izi yazma, oxunursa yaz. Videonun üstünə qoyulmuş
ayrıca qrafik loqo varsa "nisanlar"-a tip loqo ilə yaz (çəkilən əşyanın üzərindəki loqo nişan deyil){nisan}. Kadrın ortasındakı
böyük yarımşəffaf gerb, emblem və ya rəqəm də nişandır.{kesik}
${DANISIQ} Hər yazını "tip" ilə işarələ. Danışıq altyazısı üçün "danisiq", digərləri üçün "loqo", "su_nisani", "kanal_adi", "reklam", "zolaq", "basliq", "altyazi", "sehne" və ya "diger" yaz. 8ulduz.az-ın öz başlıq və tərcümə blokunu "diger" kimi qaytar.
box: [ymin, xmin, ymax, xmax], 0–1000.
Yalnız JSON qaytar: {"kadrlar": [{"kadr": 1, "yazilar": [{"metn": "...", "tip": "danisiq|altyazi|loqo|su_nisani|kanal_adi|reklam|zolaq|basliq|sehne|diger", "box": [820, 60, 880, 940], "sehne": false}], "nisanlar": [{"tip":"loqo","ad": "...", "box": [40, 820, 90, 960]}]}]}`;
// Kəsik obyekt (koordinator, 2026-12-02; sahib: «kadrda hər şey yarım düşür»): hazır videonun kadrında insanın üzü/başı və ya əsas obyekt
// videonun sol və ya sağ kənarı ilə yarıya bölünürsə — eyni OCR sorğusunda "kesik" (əlavə sorğu yoxdur). Hökm yalnız kəsilmiş (9:16
// pəncərə) kadrlı videoda (yoxla kesim: true): tam en kadrında kənar mənbənin öz kənarıdır, montaj heç nəyi kəsməyib.
const KESIK_TAPSIRIQ = `
Hər kadr üçün "kesik": true yaz, əgər insanın üzü və ya başı, ya da kadrın əsas obyekti (hadisənin özü — maşın, dron, bina və s.) videonun
SOL və ya SAĞ kənarı ilə kəsilib yarımçıq görünürsə (üzün yarısı kadrdan çıxıb); "kesik_ne" — nə kəsilib (ən çox 40 simvol). Yoxsa "kesik": false.`;
const YOXLA_OCR = OCR_PROMPT.replace("{kontekst}", "Kadrlar hazır xəbər videomuzdandır: üstündə bizim yazılarımız və mənbədən qalan yazılar ola bilər.")
  .replace("{nisan}", " (bizim yazısız qrafikamızı yazma: 8 şüalı kompas, narıncı künc xətti, tünd keçid)").replace("{kesik}", KESIK_TAPSIRIQ)
  .replace(`{"kadr": 1, "yazilar"`, `{"kadr": 1, "kesik": false, "yazilar"`);
// OCR cavabında kəsik obyektli kadrlar: [{ kadr, t, ne }].
const kesikKadrlar = (j, vaxtlar) => (Array.isArray(j?.kadrlar) ? j.kadrlar : []).map((k, i) => {
  const n = Number.isInteger(+k?.kadr) && +k.kadr >= 1 ? +k.kadr : i + 1;
  return k?.kesik === true ? { kadr: n, t: vaxtlar[n - 1], ne: String(k.kesik_ne || "").trim().slice(0, 40) } : null;
}).filter(Boolean);

// cehd/ara (koordinator, 2026-12-07 — iş 47813034486 (Gemini 503) və 47825675829 (Baku.ws 77,9 s, «cavabda kadrlar yoxdur»): hazır video
// son qapının ALƏT xətası ilə atılırdı). Alət xətasında (cavab yoxdur, JSON deyil, cavabda kadrlar yoxdur) eyni iş daxilində «ara» ms
// gözləyib yenidən soruşulur (VS.gemini öz model zənciri ilə), təkrarda «cavabı tam yenə ver» əlavəsi ilə; ən çox «cehd» dəfə. HÖKM
// (yad örtük qalıb, kəsik obyekt) dərhal qaytarılır — qapı yumşalmır; təkrarlardan sonra da alət xətasıdırsa video getmir (əvvəlki kimi),
// jurnalda neçə cəhd edildiyi yazılır. Montajdan əvvəlki yoxlama (onYoxla) əvvəlki kimi 2 cəhd, gözləmədən.
const YENE_VER = "\n\nƏvvəlki cavab natamam idi və ya JSON deyildi. Cavabı YENƏ, tam ver: yalnız tələb olunan JSON, «kadrlar» siyahısında hər kadr üçün bir element.";
async function yoxla(videoFile, { env = process.env, fetch: f = globalThis.fetch, log = () => {}, deps = {}, vaxtlar = [], prompt, bizim, nitq = [], transkript = "", kesim = false, cehd = 2, ara = 0 } = {}) {
  if (!env.GEMINI_API_KEY) return { gecmir: "GEMINI_API_KEY yoxdur — yoxlanmadı" };
  const ocr = Array.isArray(bizim);
  prompt ??= ocr ? YOXLA_OCR : YOXLA_PROMPT;
  const M = require("./video-menbe.cjs");
  let jpg = [];
  try {
    jpg = deps.kadrlar ? deps.kadrlar(videoFile, vaxtlar) : vaxtlar.map(t => spawnSync("ffmpeg", ["-v", "error", "-ss", String(t), "-i", videoFile, "-frames:v", "1",
      "-vf", "scale=540:-2", "-q:v", "4", "-f", "image2", "-c:v", "mjpeg", "pipe:1"], { maxBuffer: 16 << 20, timeout: 30000 }).stdout).filter(b => b?.length);
  } catch {}
  if (!jpg.length) return { gecmir: "kadr alınmadı — yoxlanmadı" };
  if (ocr) {
    // Eyni işin son yoxlaması yalnız eyni kadrların xam OCR cavabını götürür.
    // Hazır videonun özündəki mətnlə tutuşdurma hər dəfə yenidən aparılır.
    let kes = "";
    if (bizim.length && env.RUNNER_TEMP && env.VIDEO_BLOK_UYGUN === "1" && !deps.kadrSor) {
      const h = require("node:crypto").createHash("sha256").update(prompt);
      for (const frame of jpg) h.update(frame);
      kes = path.join(env.RUNNER_TEMP,"blok-"+h.digest("hex")+".json");
    }
    let son = "", c = 0;
    const yat = deps.yat || (ms => new Promise(r => setTimeout(r, ms)));
    for (; c < cehd; c++) {   // alət xətası (cavab yoxdur, JSON deyil, kadrsız cavab) — yenidən
      if (c > 0 && ara > 0) { log(`yad örtük: alət xətası (${son}) — ${Math.round(ara / 1000)} s sonra sorğu ${c + 1} (ən çox ${cehd})`); await yat(ara); }
      let r;
      if (!c && kes) try { r = { j: JSON.parse(fs.readFileSync(kes,"utf8")) }; } catch {}
      r ||= await (deps.kadrSor || M.kadrSor)(c > 0 ? prompt + YENE_VER : prompt, jpg, { env, fetch: f, log });
      if (r.yox) { son = r.yox; if (r.yox === "Gemini cavab vermir" && ara <= 0) { c++; break; } continue; }
      const q = tutusdur(r.j, bizim, vaxtlar, nitq, transkript, true);
      if (kes && q.ok) try { fs.writeFileSync(kes, JSON.stringify(r.j),{mode:0o600}); } catch {}
      if (!q.yox && q.ok && kesim) {
        const ks = kesikKadrlar(r.j, vaxtlar);
        if (ks.length) return { gecmir: `kəsik obyekt: ${ks.map(k => `kadr ${k.kadr}${k.t != null ? ` ${k.t} s` : ""}${k.ne ? ` — ${k.ne}` : ""}`).join("; ")} (9:16 kəsim əsas obyekti kənarla bölüb)`, kesik: ks };
      }
      if (!q.yox) return c > 0 && ara > 0 ? { ...q, cehd: c + 1 } : q;
      son = q.yox;
    }
    return { gecmir: `${son} — yoxlanmadı${ara > 0 ? ` (${Math.min(c, cehd)} sorğu)` : ""}` };
  }
  let r = await (deps.kadrSor || M.kadrSor)(prompt, jpg, { env, fetch: f, log });
  if (r.yox && r.yox !== "Gemini cavab vermir") r = await (deps.kadrSor || M.kadrSor)(prompt, jpg, { env, fetch: f, log });   // JSON deyil — bir də
  if (r.yox) return { gecmir: `${r.yox} — yoxlanmadı` };
  if (r.j?.yad === false) return { ok: true };
  // Səbəb (koordinator, 2026-11-29: «səbəb yazılmayıb olmaz»): nə qalıb, harada, hansı kadrda (vaxtı ilə).
  const k = Number(r.j?.kadr), vaxt = Number.isInteger(k) && k >= 1 && k <= vaxtlar.length ? ` ${vaxtlar[k - 1]} s` : "";
  const yer = String(r.j?.yer || "").trim().slice(0, 40), sebeb = String(r.j?.sebeb || "").trim().slice(0, 160);
  const izah = [sebeb || `Gemini nəyin qaldığını yazmadı (kadrlar: ${vaxtlar.join(", ")} s)`, yer && `yer: ${yer}`, Number.isInteger(k) && `kadr ${k}${vaxt}`].filter(Boolean).join("; ");
  return { gecmir: `yad örtük qalıb: ${izah}`, ...(sebeb ? {} : { sebebsiz: true }) };
}

// --- Montajdan əvvəl (koordinator, 2026-11-29: «rədd erkən olsun, gec yox»): mənbə klipinin 3 kadrı montajın təmizləmə planı ilə
// (video-xeber.cjs ortukKlip + clipFilter: kəsmə, böyütmə, delogo, bulanıq yamaq, panel) çəkilir və Gemini-yə verilir. Yad örtük qalıbsa
// klip götürülmür, seçim növbəti namizədə keçir — əvvəl video tam hazırlanır, sonra son qapı saxlayırdı və pəncərə boş keçirdi.
// Yoxlanmasa (açar, Gemini, ffmpeg) davam edir: son qapı (yoxla) sığorta kimi qalır.
const ON_PROMPT = OCR_PROMPT.replace("{kontekst}", "Mənbənin öz yazılarını olduğu kimi göstər. Yalnız ayrıca qrafik loqo üçün loqo tipi yaz.").replace("{nisan}", "").replace("{kesik}", "");
// tam (bütöv klip, ≤ 120 s; sahibin seçimi): bir sorğuda hər ON_TAM_ADDIM s-dən bir kadr — videoya qısa müddətə qoyulan kart da düşür
// (iş 46711079206, Ms. Rachel: 28,5–30,5 s-dəki reklam kartı 6 kadrın arasında qaldı, son qapı tutdu). Sorğu sayı dəyişmir.
// İlk kadr (KADR_ILK_S) və montajın kəsim yeri (koordinator, 2026-12-01; iş 46712808036, TMZ — sağ yuxarıdakı «MrBeast's "Drive Around
// Lamborghini…» yazısı klip boyu idi: bu yoxlama kadrı ortadan (cx 0,5) kəsib yazını görmədi, montajın ağıllı kəsimi isə sağa sürüşdü və
// son qapı onu örtük kadrında, 0,3 s-də tutdu). planOf(t): həmin anın kəsimi montajdakı kimi (focusOf: t ətrafındakı 4 s-in hərəkəti).
const ON_TAM_ADDIM = 2;
async function onYoxla(file, plan, dur, { env = process.env, fetch: f = globalThis.fetch, log = () => {}, deps = {}, tam = false, planOf = null, transkript = "" } = {}) {
  const VX = require("./video-xeber.cjs"), M = require("./video-menbe.cjs");
  const P = tam ? M.TAM_PENCERE_S : M.KADR_PENCERE_S;
  const pd = Math.min(dur, P), sik = [];
  if (tam) for (let t = ON_TAM_ADDIM; t < pd - 0.3; t += ON_TAM_ADDIM) sik.push(t);
  const vaxtlar = [Math.min(M.KADR_ILK_S, dur / 4), ...(tam ? sik : [0.2, 0.5, 0.8].map(k => pd * k))].map(t => Math.round(t * 10) / 10);
  const planAt = t => { try { return (planOf && planOf(t)) || plan; } catch { return plan; } };
  const cek = deps.cek || ((t, pl) => onKadr(file, t, pl));
  const kadrlar = deps.kadrlar || (() => vaxtlar.map(t => cek(t, planAt(t))).filter(b => b?.length));
  // «return await» — kvota dəftəri (gemini-say.cjs) məqsədi asinxron çağırış zəncirindən tapır; təkrar cəhd də «montajdan əvvəl» sayılsın.
  const r = await yoxla(file, { env, fetch: f, log, vaxtlar, prompt: ON_PROMPT, bizim: [], transkript, deps: { ...deps, kadrlar } });
  // Paketə yalnız mənbə koordinatları yazılır. OCR təsnifatı da qutuda
  // qalmalıdır ki, sonradan lövhə və nömrə altyazı kimi silinməsin.
  for (const b of r.danisiq || []) {
    const q = menbeQutu(b.box, planAt(b.t));
    if (q) b.qutu = { ...q, tip:b.tip, ...(b.sehne ? {sehne:true} : {}), yazi:b.metn };
  }
  return r;
}
// Montajın planı ilə t anının kadrı (540 px; jpg buferi).
function onKadr(file, t, pl) {
  const VX = require("./video-xeber.cjs");
  return spawnSync("ffmpeg", ["-v", "error", "-ss", String(t), "-i", file,
    "-filter_complex", `${VX.clipFilter({ ...pl, d: 0.5 }, 0)};[c0]scale=540:-2[o]`, "-map", "[o]", "-frames:v", "1", "-q:v", "4", "-f", "image2", "-c:v", "mjpeg", "pipe:1"],
  { maxBuffer: 16 << 20, timeout: 60000 }).stdout;
}

// --- Örtmək və ya kəsmək (koordinator, 2026-12-01; sahibin qaydası: yad loqo və yazı «ört və ya sil» — rədd yalnız mümkün olmayanda) ---
// Montajdan əvvəlki yoxlama yad yazı tapanda (onYoxla → gecmir, yad) klip dərhal atılmır:
//   statik — eyni yazı ≥ 2 kadrda eyni yerdə (iş 46712808036, TMZ: sağ yuxarıdakı «MrBeast's "Drive Around…» klip boyu; tapma görmədi):
//            OCR-un qutusu (çıxış kadrında, 0–1000) həmin anın montaj planı ilə mənbə kadrına çevrilir və silinəcəklərə (sil) əlavə olunur —
//            montaj onu kəsimlə kadrdan çıxarır və ya delogo + bulanıq yamaqla örtür (qerar: üzün üstündədirsə, mərkəzdə böyükdürsə — rədd);
//   keçici — yazı yalnız bir kadrda (iş 46711079206, Ms. Rachel: 28,5–30,5 s-də videoya qoyulmuş «WE NEED TO TALK ABOUT ZOHRAN» reklam
//            kartı): onun ətrafındakı kadrlar (KES.addim) bir sorğuda oxunur, kartın göründüyü aralıq tapılır, klipdən kəsilib çıxarılır.
//            Kəsimin iki ucu səs fasiləsinə çəkilir (video-serhed.cjs: söz/cümlə ortasında kəsilmir; fasilə yoxdursa rədd).
// Sonra montajdan əvvəlki yoxlama yenidən (bir dəfə); keçməsə klip götürülmür. Son qapı hazır videonu yenə yoxlayır.
const KES = { addim: 0.5, yaricap: 3, maxS: 12, ust: 0.5, pay: 0.012 }, KECICI_MAX = 2;
const ARALIQ_CEHD = 3, ARALIQ_GOZLE_MS = 3000;   // aralıq sorğusu: Gemini cavab verməyəndə 3 s, 6 s gözləyib yenidən
// Çıxış kadrındakı OCR qutusu ([ymin, xmin, ymax, xmax], 0–1000) → mənbə kadrının kəsri (planın xəritəsi ilə; kəsim/zum nəzərə alınır).
function menbeQutu(box, pl, W = 1080, Hh = 1920) {
  if (!(Array.isArray(box) && box.length === 4 && box.every(Number.isFinite) && box[2] > box[0] && box[3] > box[1])) return null;
  const VX = require("./video-xeber.cjs");
  const m = pl.kesim || (pl.tamEn ? VX.tamEnXerite(pl) : xerite(pl, W, Hh, VX.fitsWide(pl)));
  if (!(m?.sx > 0 && m?.sy > 0)) return null;
  const X = v => Math.max(0, Math.min(1, (v / 1000 * W + m.ox) / m.sx)), Y = v => Math.max(0, Math.min(1, (v / 1000 * Hh + m.oy) / m.sy));
  const q = { x0: X(box[1]) - KES.pay, y0: Y(box[0]) - KES.pay, x1: X(box[3]) + KES.pay, y1: Y(box[2]) + KES.pay };
  for (const k of ["x0", "y0"]) q[k] = Math.max(0, q[k]);
  for (const k of ["x1", "y1"]) q[k] = Math.min(1, q[k]);
  return q.x1 > q.x0 && q.y1 > q.y0 ? q : null;
}
// Eyni yazı: sözlərin ≥ KES.ust-u o birində var (OCR kadrdan kadra bir-iki hərf fərqli oxuya bilər).
const eyniYazi = (a, b) => { const sa = sozler(a), sb = sozler(b); return sa.length && sb.length && sa.filter(w => sb.some(v => yaxin(w, v))).length / Math.min(sa.length, sb.length) >= KES.ust; };
function yadQruplari(yad) {
  const qr = [];
  for (const y of yad || []) {
    if (danisiqdir(y)) continue;
    if (/^nişan:/.test(y.metn)) { qr.push({ metn: y.metn, items: [y] }); continue; }
    const g = qr.find(g => !/^nişan:/.test(g.metn) && eyniYazi(g.metn, y.metn));
    if (g) g.items.push(y); else qr.push({ metn: y.metn, items: [y] });
  }
  return qr.map(g => ({ ...g, kadrlar: [...new Set(g.items.map(i => i.t))].sort((a, b) => a - b) }));
}
// Keçici yazının aralığı: t ətrafında hər KES.addim-dən bir kadr (montajın planı ilə), bir OCR sorğusu; kənarda da görünürsə pəncərə
// genişlənir (cəmi ≤ KES.maxS). Qaytarır { bas, son } — yazının görünmədiyi ən yaxın kadrlar arası (onlar da kəsilmir) və ya { statik }.
// qutu (mənbə kəsri; tapmanın keçici qutusu): yazının mətni OCR-dakından fərqli ola bilər — həmin yerdəki istənilən yad yazı sayılır.
const ortusur = (a, b) => { const k = kesisme(a, b), m = Math.min(sahe(a), sahe(b)); return m > 0 && k / m >= 0.3; };
async function yaziAraligi(file, metn, t, dur, { planAt, env, fetch: f, log, deps = {}, qutu = null }) {
  const M = require("./video-menbe.cjs"), cek = deps.cek || ((x, pl) => onKadr(file, x, pl));
  let a = Math.max(0, t - KES.yaricap), b = Math.min(dur - 0.1, t + KES.yaricap);
  const gor = new Map();
  for (let c = 0; c < 3; c++) {
    const vaxtlar = [];
    for (let x = a; x <= b + 1e-6; x += KES.addim) { const r = Math.round(x * 100) / 100; if (!gor.has(r)) vaxtlar.push(r); }
    if (vaxtlar.length) {
      const jpg = vaxtlar.map(x => cek(x, planAt(x)));
      // Gemini cavab vermir: gözləyib yenidən soruşulur (sahib, 2026-12-08: əlil arabası 2129566527934370005 — bir cavabsız sorğu bütün
      // örtməyi dayandırırdı). Yenə cavab yoxdursa, yazı klip boyu örtülür (duzelt).
      let r;
      const gozle = deps.gozle || (ms => new Promise(res => setTimeout(res, ms)));
      for (let t = 0; t < ARALIQ_CEHD; t++) {
        r = await (deps.kadrSor || M.kadrSor)(ON_PROMPT, jpg.filter(Boolean), { env, fetch: f, log, qadaga: false });
        if (!r.yox || !/Gemini cavab vermir/.test(r.yox) || t === ARALIQ_CEHD - 1) break;
        const ms = ARALIQ_GOZLE_MS * 2 ** t;
        log(`video: yad örtük — aralıq sorğusu: ${r.yox}, ${Math.round(ms / 1000)} s sonra yenidən (${t + 2}/${ARALIQ_CEHD})`);
        await gozle(ms);
      }
      if (r.yox) return { yox: `aralıq oxunmadı (${r.yox})` };
      (r.j?.kadrlar || []).forEach((k, i) => {
        const n = Number.isInteger(+k?.kadr) && +k.kadr >= 1 ? +k.kadr - 1 : i, x = vaxtlar[n];
        if (x != null) gor.set(x, (k.yazilar || []).some(y => y?.sehne !== true && !danisiqdir(y) && (eyniYazi(y?.metn, metn) || (qutu && (() => { const q = menbeQutu(y?.box, planAt(x)); return q && ortusur(q, qutu); })()))));
      });
      for (const x of vaxtlar) if (!gor.has(x)) gor.set(x, false);
    }
    const var_ = [...gor].filter(([, v]) => v).map(([x]) => x).sort((p, q) => p - q);
    if (!var_.length) return { yox: "yazı yaxın kadrlarda oxunmadı", bos: true };
    const ilk = var_[0], son = var_.at(-1);
    if (son - ilk > KES.maxS) return { statik: true };
    const solda = ilk <= a + 1e-6 && a > 0, sagda = son >= b - 1e-6 && b < dur - 0.1;
    if (!solda && !sagda) {
      const evvel = [...gor].filter(([x, v]) => !v && x < ilk).map(([x]) => x), sonra = [...gor].filter(([x, v]) => !v && x > son).map(([x]) => x);
      return { bas: evvel.length ? Math.max(...evvel) : 0, son: sonra.length ? Math.min(...sonra) : dur, gorundu: var_ };
    }
    if (solda) a = Math.max(0, a - KES.yaricap * 2);
    if (sagda) b = Math.min(dur - 0.1, b + KES.yaricap * 2);
  }
  return { statik: true };
}
// Qutunun konturu neçə kadrda itir (statik() kadrları, sehneItir) — oxunmasa 0 (örtülür, əvvəlki kimi).
function qutuItir(file, q, { dur = 60 } = {}) {
  try {
    const VA = require("./video-arxiv.cjs"), p = VA.probe(file);
    const fw = H.fw, fh = Math.max(16, Math.round(fw * p.h / p.w / 2) * 2), d = Math.min(Number(p.dur) || dur, 120);
    const r = spawnSync("ffmpeg", ["-v", "error", "-t", String(d), "-i", file, "-vf", `fps=${(H.say / d).toFixed(4)},scale=${fw}:${fh},format=gray`, "-frames:v", String(H.say), "-f", "rawvideo", "pipe:1"], { maxBuffer: 64 << 20, killSignal: "SIGKILL", timeout: 60000 });
    if (r.status !== 0 || !r.stdout?.length) return 0;
    const frames = [];
    for (let o = 0; o + fw * fh <= r.stdout.length; o += fw * fh) frames.push(r.stdout.subarray(o, o + fw * fh));
    const x0 = Math.max(0, Math.floor(q.x0 * fw)), y0 = Math.max(0, Math.floor(q.y0 * fh)), x1 = Math.min(fw - 1, Math.ceil(q.x1 * fw) - 1), y1 = Math.min(fh - 1, Math.ceil(q.y1 * fh) - 1);
    return frames.length >= 4 && x1 > x0 && y1 > y0 ? sehneItir(frames, fw, x0, y0, x1, y1) : 0;
  } catch { return 0; }
}
// Yad yazılar → { sil (əlavə qutularla), kes: [{ bas, son, metn }], izah } və ya { redd }.
async function duzelt({ file, dur, yad, sil = [], uzler = [], planAt, env = process.env, fetch: f = globalThis.fetch, log = () => {}, deps = {}, uzOrt = false }) {
  const yeni = [...sil], kes = [], izah = [];
  for (const g of yadQruplari(yad)) {
    const qutu = g.items.find(i => i.qutu)?.qutu || null;
    // Statik: ən azı iki kadrda və aralarında KES.maxS-dən çox (sıx yoxlamada yaxın iki kadr keçici kart ola bilər — aralığı yoxlanır).
    let statikdir = g.items.every(loqodur) || g.kadrlar.length >= 2 && !qutu && g.kadrlar.at(-1) - g.kadrlar[0] > KES.maxS;
    if (!statikdir) {
      const r = await yaziAraligi(file, g.metn, g.kadrlar[0], dur, { planAt, env, fetch: f, log, deps, qutu });
      // Tapmanın keçici qutusu (qutu) sıx kadrlarda yad yazı kimi oxunmur — səhnə yazısıdır (iş 46711079206: studiyanın ekranı «HASAN
      // MINHAJ DOESN'T KNOW» geniş planda, OCR sehne: true), örtük deyil; son qapı yenə yoxlayır.
      if (r.bos && qutu) { izah.push(`«${g.metn.slice(0, 40)}» — yaxın kadrlarda yad yazı kimi oxunmadı (səhnə), örtük sayılmadı`); continue; }
      // Aralıq oxunmadı (Gemini cavab vermir; sahib, 2026-12-08: əlil arabası 2129566527934370005 — «örtmək/kəsmək alınmadı: … aralıq
      // oxunmadı» və klip rədd edildi): yazı klip boyu örtülür (kəsilmir) — qutusu varsa.
      if (r.yox) { statikdir = true; izah.push(`«${g.metn.slice(0, 40)}» — ${r.yox}, klip boyu örtülür`); }
      if (r.statik || r.yox) statikdir = true;
      else { kes.push({ bas: r.bas, son: r.son, metn: g.metn }); izah.push(`«${g.metn.slice(0, 40)}» ${r.gorundu[0]}–${r.gorundu.at(-1)} s-də — kəsilir`); continue; }
    }
    const qs = g.items.map(i => i.qutu || menbeQutu(i.box, planAt(i.t))).filter(Boolean);
    if (!qs.length) { izah.push(`«${g.metn.slice(0, 40)}» — yeri bilinmir (qutu yoxdur), örtülmür`); continue; }
    const q = { x0: Math.min(...qs.map(b => b.x0)), y0: Math.min(...qs.map(b => b.y0)), x1: Math.max(...qs.map(b => b.x1)), y1: Math.max(...qs.map(b => b.y1)), tip: "altyazi", yazi: g.metn.slice(0, 60) };
    if (qs.length >= 2 && qs.some(b => !(Math.min(b.x1, q.x1) - Math.max(b.x0, q.x0) > 0.5 * (b.x1 - b.x0)))) return { redd: `«${g.metn.slice(0, 40)}» kadrdan kadra yerini dəyişir — örtülmür` };
    q.tip = g.items.every(loqodur) ? "loqo" : q.x1 - q.x0 >= 0.6 ? "zolaq" : "yazi";
    // Yazı videonun üstündədirsə plan dəyişəndə də yerində qalır (sehneItir, #591). Yalnız bəzi planlarda görünən yazı (iş 46711079206:
    // studiyanın ekranı geniş planda; yaxın planda həmin yerdə danışanın başı) səhnənindir — örtülmür, son qapı yoxlayır.
    const itir = (deps.qutuItir || qutuItir)(file, q, { dur });
    if (itir >= H.sehneKadr) { izah.push(`«${g.metn.slice(0, 40)}» plan dəyişəndə yerində olmur (${itir} kadrda yox) — səhnə yazısıdır, örtülmür`); continue; }
    yeni.push(q);
    izah.push(`«${g.metn.slice(0, 40)}» statik (${g.kadrlar.join(", ")} s) — örtülür (x ${q.x0.toFixed(2)}–${q.x1.toFixed(2)}, y ${q.y0.toFixed(2)}–${q.y1.toFixed(2)})`);
  }
  const d = qerar(yeni, uzler, { uzOrt });
  if (d.redd) return { redd: `örtülə bilmir: ${d.redd}` };
  const birge = kesBirlesdir(kes);
  const kesSum = birge.reduce((s, k) => s + (k.son - k.bas), 0);
  if (kesSum > dur * 0.5) return { redd: `kəsiləcək ${kesSum.toFixed(1)} s — klipin yarısından çoxu` };
  return { sil: d.sil, kes: birge, izah: izah.join("; ") };
}
// Kəsimin uclarını səs fasiləsinə çəkir (video-serhed.cjs serhed: birinci hissənin sonu, ikinci hissənin başı) — [{ bas, son }] → { araliq, sonme, giris } | { redd }.
// Müxtəlif yazıların eyni saniyələrini bir dəfə çıx. Ən kənar səs keçidləri qalır.
function kesBirlesdir(kes) {
  const out = [];
  for (const k of [...kes].sort((a,b) => a.bas-b.bas)) {
    const prev = out.at(-1);
    if (!prev || k.bas > prev.son) out.push({...k});
    else if (k.son > prev.son) {
      prev.son = k.son;
      if (k.giris != null) prev.giris = k.giris;
    }
  }
  return out;
}
function kesSerhed(file, dur, kes, sozler, { enerjiFn } = {}) {
  const SR = require("./video-serhed.cjs"), en = enerjiFn || ((a, b) => SR.enerji(file, a, b));
  const out = [];
  for (const k of kes) {
    let A = k.bas, B = k.son, sonme = 0, giris = 0;
    if (A > SR.S.minS) {
      const s = SR.serhed(en(Math.max(0, A - 20), A), sozler, [Math.max(0, A - 20), A]);
      if (s.redd) return { redd: `kəsimin başı: ${s.sebeb}` };
      A = s.son; sonme = s.sonmeS;
    } else A = 0;
    if (dur - B > SR.S.minS) {
      const s = SR.serhed(en(B, Math.min(dur, B + 20)), sozler, [B, Math.min(dur, B + 20)]);
      if (s.redd) return { redd: `kəsimin sonu: ${s.sebeb}` };
      B = s.bas; giris = s.girisS;
    } else B = dur;
    out.push({ bas: Math.round(A * 100) / 100, son: Math.round(B * 100) / 100, sonme, giris });
  }
  const araliq = kesBirlesdir(out);
  if (araliq.reduce((s,k) => s+k.son-k.bas,0) > dur/2) return { redd:"səs sərhədləri ilə klipin yarısından çoxu kəsilir" };
  return { araliq };
}
// Vaxt xəritəsi: kəsilən aralıqlardan sonra köhnə vaxt → yeni vaxt (aralığın içi — null).
function vaxtXeritesi(araliq) {
  araliq = kesBirlesdir(araliq);
  return t => {
    let d = 0;
    for (const k of araliq) { if (t >= k.son) d += k.son - k.bas; else if (t > k.bas) return null; }
    return Math.round((t - d) * 100) / 100;
  };
}
// Kəsilmiş klip faylı: hissələr birləşir, kəsimdə səs yumşaq sönür/girir (afade). Video kodlaşdırılır (CRF 18 — montaj yenə kodlaşdırır).
function kesFayl(file, out, araliq, dur, { hasAudio = true, run = (c, a) => spawnSync(c, a, { encoding: "utf8", maxBuffer: 16 << 20, killSignal: "SIGKILL", timeout: 600000 }) } = {}) {
  const hisse = [];
  araliq = kesBirlesdir(araliq);
  let t = 0;
  for (const k of araliq) { if (k.bas > t + 0.05) hisse.push({ a: t, b: k.bas, sonme: k.sonme, giris: 0 }); t = k.son; }
  if (dur > t + 0.05) hisse.push({ a: t, b: dur, sonme: 0, giris: 0 });
  for (const k of araliq) { const h = hisse.find(x => Math.abs(x.a - k.son) < 1e-6); if (h) h.giris = k.giris; }
  const f = [], cat = [];
  hisse.forEach((h, i) => {
    f.push(`[0:v]trim=start=${h.a.toFixed(3)}:end=${h.b.toFixed(3)},setpts=PTS-STARTPTS[v${i}]`);
    if (hasAudio) {
      const fx = [h.giris > 0 ? `afade=t=in:st=0:d=${h.giris}` : "", h.sonme > 0 ? `afade=t=out:st=${Math.max(0, h.b - h.a - h.sonme).toFixed(3)}:d=${h.sonme}` : ""].filter(Boolean);
      f.push(`[0:a]atrim=start=${h.a.toFixed(3)}:end=${h.b.toFixed(3)},asetpts=PTS-STARTPTS${fx.length ? "," + fx.join(",") : ""}[a${i}]`);
    }
    cat.push(`[v${i}]${hasAudio ? `[a${i}]` : ""}`);
  });
  f.push(`${cat.join("")}concat=n=${hisse.length}:v=1:a=${hasAudio ? 1 : 0}[v]${hasAudio ? "[a]" : ""}`);
  const r = run("ffmpeg", ["-v", "error", "-y", "-i", file, "-filter_complex", f.join(";"), "-map", "[v]", ...(hasAudio ? ["-map", "[a]", "-c:a", "aac", "-b:a", "192k"] : []),
    "-c:v", "libx264", "-preset", "veryfast", "-crf", "18", "-pix_fmt", "yuv420p", out]);
  return { ok: r?.status === 0, hisse, xeta: r?.status === 0 ? "" : String(r?.stderr || "").slice(-300) };
}

// Qara/donmuş kadr qapısı. meta: video.json. Görüntüsüz video (tünd kart; klip, şəkil yoxdur) yoxlanmır — onun fonu qəsdən tünddür.
// Klip hissəsi: 0 … klipSon (hadisə klipi) və ya sonluğun başlanğıcı; yuxarı 1000 px (blok aşağıdadır). Qaytarır { gecmir } | { izah }.
const QARA_PAY = 0.2;
function qaraDonmus(file, meta, { run = (c, a) => spawnSync(c, a, { encoding: "utf8", maxBuffer: 64 << 20, killSignal: "SIGKILL", timeout: 300000 }) } = {}) {
  if (process.env.VIDEO_QARA === "0") return {};
  if (!(meta?.menbeVideo || meta?.klip > 0 || meta?.sekil > 0)) return {};
  const d = Number(meta?.duration) || 0, T = Math.round(Math.min(d, Number(meta?.klipSon) > 0 ? Number(meta.klipSon) : Number(meta?.outroAt) > 0 ? Number(meta.outroAt) : d - 3.5) * 100) / 100;
  if (!(T > 2)) return {};
  let bolge = "crop=1080:1000:0:0,";
  if (Array.isArray(meta.nitqBlok)) {
    const [a,b] = meta.nitqBlok;
    if (!meta.nitqBlok.length) bolge = "";
    else if (Number.isInteger(a) && Number.isInteger(b) && a >= 100 && b > a && b <= 1720) {
      const ust = a - a%2, alt = b + b%2;
      bolge = "split=2[top][bottom];[top]crop=1080:" + ust + ":0:0[u];[bottom]crop=1080:" + (1920-alt) + ":0:" + alt + "[d];[u][d]vstack=inputs=2,";
    }
  }
  const r = run("ffmpeg", ["-hide_banner", "-nostats", "-t", T.toFixed(2), "-i", file, "-an", "-vf", bolge + "blackdetect=d=0.5:pic_th=0.92:pix_th=0.08,freezedetect=n=0.002:d=1.5", "-f", "null", "-"]);
  if (!r || r.error || r.signal || r.status === null || r.status > 0) return { alet: true, gecmir: "ffmpeg kadr yoxlamasını bitirmədi" };
  return qaraHokm(String(r.stderr || ""), T);
}
// Mənbə klipinin qara/donmuş kadr ön yoxlaması (sahib, 2026-12-07: «qara kadrı əvvəlcədən yoxla»): seçimdə (sosial-video.cjs ortukluSec),
// klip endiriləndən sonra, Gemini sorğularından və montajdan əvvəl — qara ekranlı klip son qapıda (qaraDonmus) yox, burada atılır və eyni
// dövrədə növbəti namizəd sınanır. Eyni hökm (qaraHokm, QARA_PAY), bütün kadr kiçildilmiş (sürət üçün). VIDEO_QARA=0 və ya
// VIDEO_QARA_ON=0 söndürür. Qaytarır { gecmir } | { izah } | {}.
function qaraMenbe(file, dur, { run = (c, a) => spawnSync(c, a, { encoding: "utf8", maxBuffer: 64 << 20, killSignal: "SIGKILL", timeout: 180000 }), env = process.env } = {}) {
  if (env.VIDEO_QARA === "0" || env.VIDEO_QARA_ON === "0") return {};
  const T = Math.round(Math.min(Number(dur) || 0, 180) * 100) / 100;
  if (!(T > 2)) return {};
  const r = run("ffmpeg", ["-hide_banner", "-nostats", "-t", T.toFixed(2), "-i", file, "-an", "-vf", "scale=270:-2,blackdetect=d=0.5:pic_th=0.92:pix_th=0.08,freezedetect=n=0.002:d=1.5", "-f", "null", "-"]);
  if (r?.status !== 0) return {};   // oxunmadısa ön yoxlama hökm vermir — son qapı qalır
  return qaraHokm(String(r?.stderr || ""), T);
}
// ffmpeg-in jurnalı → hökm (test edilir).
function qaraHokm(log, T) {
  // Qara ekran eyni zamanda donmuş ola bilər. Ortaq saniyələri yalnız bir dəfə say.
  const intervals = [], start = {}, totals = { black: 0, freeze: 0 };
  function close(kind, end) {
    const a = start[kind], b = Math.min(T, end);
    if (b > a) { intervals.push([a, b]); totals[kind] += b - a; }
    delete start[kind];
  }
  for (const [, kind, event, value] of log.matchAll(/(black|freeze)_(start|end):\s*(-?\d+(?:\.\d+)?(?:e[+-]?\d+)?)/gi)) {
    if (event === "start") start[kind] = Math.max(0, Number(value));
    else close(kind, Number(value));
  }
  for (const kind of Object.keys(start)) close(kind, T);
  let until = 0, bad = 0;
  for (const [a, b] of intervals.sort((x, y) => x[0] - y[0])) {
    bad += Math.max(0, b - Math.max(a, until));
    until = Math.max(until, b);
  }
  const q = totals.black, dn = totals.freeze, pay = Math.min(1, bad / T);
  const izah = `klip hissəsi ${T.toFixed(1)} s: qara ${q.toFixed(1)} s, donmuş ${dn.toFixed(1)} s — ${Math.round(pay * 100)}%`;
  return pay > QARA_PAY ? { gecmir: `qara/donmuş kadr ${izah} (hədd ${QARA_PAY * 100}%)`, pay } : { izah, pay };
}

function qapiVaxtlari(meta, bizim) {
  const sonluq = (bizim || []).filter(b => b.stil === "Outro").map(b => b.t0);
  const d = Number(meta?.duration) || 30, son = Number(meta?.outroAt) || (sonluq.length ? Math.min(...sonluq) : d - 3);
  // Örtük kadrı (cover_s, ~0,3 s) da yoxlanır (koordinator, 2026-12-01; iş 46622276694 — «İHA» loqosu yalnız ilk saniyədə idi, qapı
  // 25–85%-ə baxırdı, lentdə ilk görünən örtük kadrı loqo ilə getdi).
  const ilk = Math.round(Math.max(0.2, Math.min(Number(meta?.cover_s) || 0.3, 1.5)) * 10) / 10;
  // Uzun (bütöv, > 60 s) videoda kadrlar arası ~12 s qalır: 4 əvəzinə 8 nöqtə.
  const pay = d > 60 ? [0.12, 0.23, 0.34, 0.45, 0.56, 0.67, 0.78, 0.89] : [0.25, 0.45, 0.65, 0.85];
  return [ilk, ...pay.map(k => Math.round(Math.min(son - 0.5, d * k) * 10) / 10)].filter((t, i, a) => t > 0 && a.indexOf(t) === i);
}

// Hazır videonun çərçivə sətri (koordinator, 2026-12-02): rejim (tam en / kəsim), səbəbi, mənbənin ölçüsü və son qapının hökmü.
function cerceveSetri(meta, ok, sebeb = "") {
  const c = meta?.cerceve;
  const rejim = !meta?.menbeVideo ? "mənbə videosu yoxdur (şəkil, kart)" : !c ? "bilinmir (video.json-da çərçivə yoxdur)"
    : c.rejim === "kesim" ? `kəsim 9:16 (${c.sebeb || "səbəb yazılmayıb"})` : c.rejim === "tam_en" ? `tam en (${c.sebeb || "üz sığmır və ya bilinmir"})` : `şaquli mənbə (${c.sebeb || "kadrı doldurur"})`;
  const kadr = Number(meta?.kadr) > 0 ? `; ${Number(meta.kesilen) || 0}/${meta.kadr} kadr kəsilib` : "";
  const faiz = Number.isFinite(c?.kesim_faiz) ? `; mənbə kadrının ${c.kesim_faiz}%-i kəsilib` : "";
  return `video: çərçivə və son qapı — rejim: ${rejim}${c?.menbe ? `; mənbə ${c.menbe}` : ""}${faiz}${kadr}; son qapı: ${ok ? "keçdi" : `getmir — ${String(sebeb || "səbəb yoxdur").slice(0, 200)}`}`;
}

async function main() {
  const [cmd, a1, a2] = process.argv.slice(2);
  // Daimi nümunə (koordinator, 2026-11-29: «bu klip daimi test nümunəsi olsun»): tests/fixtures/ortuk-aktyor — iş 46280397051-in
  // paylaşılmış videosunun son qapı kadrları və ASS-i; mənbənin çəhrayı fonlu altyazısı bizim blokun altındadır. Qapı onu
  // buraxsa iş qırmızıdır (sosial-video.yml PR addımı); Gemini cavab verməsə yalnız xəbərdarlıq.
  // İkinci nümunə (video-material, 2026-11-29): tests/fixtures/ortuk-proyektor — önizləmə işi 46297134004, proyektorun gövdəsindəki
  // «DLP TEXAS INSTRUMENTS», «4K ULTRA HD» və divara salınan menyu səhnə yazısıdır; mənbənin örtüyü yoxdur. Qapı onu saxlasa iş qırmızıdır
  // (numune.json «gozle»: "kecir"). Qapı hər iki tərəfə yoxlanır: yad örtüyü buraxmır, səhnəni yad saymır.
  if (cmd === "numune") {
    const kok = path.join(__dirname, "..", "..", "tests", "fixtures");
    for (const dir of a1 ? [a1] : ["ortuk-aktyor", "ortuk-proyektor"].map(d => path.join(kok, d))) {
      const n = JSON.parse(fs.readFileSync(path.join(dir, "numune.json"), "utf8")), kecir = n.gozle === "kecir";
      const jpg = n.vaxtlar.map((_, i) => fs.readFileSync(path.join(dir, `kadr-${i + 1}.jpg`)));
      // Gemini kvotası (koordinator, 2026-11-30): PR-da nümunə qeydə alınmış real cavabla (ocr-1.json) yoxlanır — canlı açarın günlük
      // həddindən yemir. Real Gemini yalnız əl ilə: NUMUNE_CANLI=1 (sosial-video.yml workflow_dispatch «numune» işarəsi).
      const canli = process.env.NUMUNE_CANLI === "1", qeyd = path.join(dir, "ocr-1.json");
      const deps = { kadrlar: () => jpg, ...(canli ? {} : { kadrSor: async () => ({ j: JSON.parse(fs.readFileSync(qeyd, "utf8")) }) }) };
      const r = await yoxla("numune.mp4", { env: canli ? process.env : { GEMINI_API_KEY: "qeyd" }, vaxtlar: n.vaxtlar, bizim: assYazilar(fs.readFileSync(path.join(dir, "video.ass"), "utf8")), deps });
      if (!canli) console.log(`yad örtük nümunəsi (${n.ad}) — qeydə alınmış Gemini cavabı ilə (canlı: NUMUNE_CANLI=1)`);
      if (r.gecmir && /yoxlanmadı/.test(r.gecmir)) { console.log(`::warning::yad örtük nümunəsi (${n.ad}) — ${r.gecmir}`); continue; }
      if (kecir && r.ok) { console.log(`yad örtük nümunəsi (${n.ad}) — keçdi (${r.say ? `${r.say.bizim} bizim, ${r.say.sehne} səhnə yazısı` : "yad örtük yoxdur"})`); continue; }
      if (kecir) { console.log(`::error::yad örtük nümunəsi (${n.ad}) — qapı saxladı: ${r.gecmir}; gözlənən: ${n.gozlenen}`); process.exitCode = 1; continue; }
      if (r.ok) { console.log(`::error::yad örtük nümunəsi (${n.ad}) — qapı buraxdı: ${n.gozlenen}`); process.exitCode = 1; continue; }
      console.log(`yad örtük nümunəsi (${n.ad}) — qapı saxladı: ${r.gecmir}`);
    }
    return;
  }
  if (cmd !== "yoxla") { console.error("İşlədilmə: video-ortuk.cjs yoxla <video.mp4> <video.json>"); process.exitCode = 2; return; }
  const tfz = Date.now();
  process.on("exit", () => { try { require("fs").writeSync(1, `video: faza yad örtük qapısı — ${((Date.now() - tfz) / 1000).toFixed(1)} s\n`); } catch {} });
  let meta = {};
  try { meta = JSON.parse(fs.readFileSync(a2, "utf8")); } catch {}
  if (meta.tecili) process.env.GEMINI_TEZ = "1";   // təcili element: Gemini sorğuları tez rejimdə (25 s, bitmiş model/açar atılır)
  const out = (k, v) => process.env.GITHUB_OUTPUT && fs.appendFileSync(process.env.GITHUB_OUTPUT, `${k}=${v}\n`);
  // Hər çıxışda bir sətir: çərçivə rejimi, səbəbi və son qapının hökmü (koordinator canlıda bununla yoxlayır).
  const bitir = (ok, sebeb) => {
    if (!ok && sebeb) fs.writeFileSync(path.join(path.dirname(path.resolve(a2)), "son-yoxlama.txt"), String(sebeb).slice(0, 240));
    console.log(cerceveSetri(meta, ok, sebeb)); out("ok", ok ? "1" : "0");
  };
  // Yad görüntü yoxdursa (hava, xəbər kartı, şəkil) yoxlanacaq bir şey yoxdur.
  if (!meta.menbeVideo) { console.log("video: yad örtük yoxlaması — mənbə videosu yoxdur, lazım deyil"); bitir(true); return; }
  // Əsas obyekt (koordinator, 2026-11-30; iş 46350760548): təmizləmə yaması üzün üstündədirsə video getmir — Gemini sorğusu yoxdur,
  // seçimin yazdığı qutular (xeber.json ortuk.sil, ortuk.uzler) ilə həndəsə. Seçim bunu artıq rədd edir; bu, başqa yoldan gələnə sığortadır.
  try {
    const o = yalnizLoqo(JSON.parse(fs.readFileSync(path.join(path.dirname(path.resolve(a2)), "xeber.json"), "utf8")).ortuk);
    const b = (o?.sil || []).find(q => !danisiqdir(q) && !q.uzUstu && uzUstunde(q, o?.uzler || []));   // uzUstu: sahibin elementində üzün üstündəki yazı qəsdən bulanıq örtülür
    if (b) {
      console.log(`::error::video: yad örtük yoxlaması — təmizləmə yaması üzün üstündədir (${b.tip}${b.yazi ? ` «${String(b.yazi).slice(0, 30)}»` : ""}); video heç bir şəbəkəyə getmir`);
      bitir(false, "təmizləmə yaması üzün üstündədir"); process.exitCode = 1; return;
    }
  } catch {}
  // Bizim yazılar montajın ASS faylından (sosial-video.yml VIDEO_ASS=1: video.ass videonun yanındadır). Fayl yoxdursa köhnə yol (Gemini hökmü).
  let bizim;
  try { bizim = assYazilar(fs.readFileSync(String(a1).replace(/\.mp4$/i, "") + ".ass", "utf8")); } catch {}
  if (!bizim?.length) { bizim = undefined; console.log("video: yad örtük yoxlaması — video.ass yoxdur, bizim yazılar bilinmir: Gemini hökmü ilə"); }
  // Kadrlar sonluqdan əvvəl (mənbənin görüntüsü): video.json-da outroAt yoxdur, sonluğun başlanğıcı ASS-dəndir. Əvvəl son kadr (d − 3)
  // çox vaxt sonluğa düşürdü: orada mənbə görünmür, Gemini bizim böyük loqonu «nişan» saydı (iş 46288789629, 2026-11-29).
  // Qara/donmuş kadr (koordinator, 2026-12-01; sahib: «Bal yarmarkası qara ekrandır» — iş 46637852479, Patrul.az reel; 9 kadrın hamısı
  // qara idi, yalnız bizim blok görünürdü, OCR qapısı keçdi — qara kadrda yad yazı yoxdur). Gemini-siz: klip hissəsinin (sonluqdan əvvəl)
  // yuxarı tərəfi (bizim blokdan yuxarı) ffmpeg blackdetect + freezedetect ilə; qara və donmuş kadrın payı QARA_PAY-dan çoxdursa video getmir.
  const qd = qaraDonmus(a1, meta);
  if (qd.gecmir) {
    if (qd.alet) fs.writeFileSync(path.join(path.dirname(path.resolve(a2)), "dinleme-alet-xetasi"), qd.gecmir + "\n");
    console.log(`::error::video: kadr qapısı — ${qd.gecmir}; video heç bir şəbəkəyə getmir`);
    bitir(false, `kadr qapısı: ${qd.gecmir}`); process.exitCode = 1; return;
  }
  if (qd.izah) console.log(`video: kadr qapısı — keçdi (${qd.izah})`);
  const vaxtlar = qapiVaxtlari(meta, bizim);
  // Sərt qapı (qadaga.cjs; koordinator, 2026-12-01): hazır videonun eyni kadrları (örtük kadrı daxil) Decision API ilə — azyaşlıya
  // zorakılıq, çılpaqlıq/cinsi məzmun. Bütün yolların (şəkilli video, birləşmiş hesab yoxlaması da) son sığortasıdır. Şübhədə video
  // getmir; Decision cavab verməsə də getmir (alət xətası — namizəd yanmır).
  // Açar yoxdursa (PR) bu qapı da, aşağıdakı OCR qapısı da yoxlaya bilmir — OCR qapısının öz mesajı ilə dayanır.
  if (process.env.QADAGA !== "0" && process.env.GEMINI_API_KEY) {
    const jpg = vaxtlar.map(t => spawnSync("ffmpeg", ["-v", "error", "-ss", String(t), "-i", a1, "-frames:v", "1", "-vf", "scale=512:-2", "-q:v", "5", "-f", "image2pipe", "-c:v", "mjpeg", "pipe:1"], { maxBuffer: 16 << 20 }).stdout).filter(b => b?.length);
    // Sahibin icazəli elementi (qadaga.cjs sahibIcazesi — video-sahib.json-un özündən): yalnız azyaşlı sualının sərhədi.
    const QD = require("./qadaga.cjs");
    let xj = {};
    try { xj = JSON.parse(fs.readFileSync(path.join(path.dirname(path.resolve(a2)), "xeber.json"), "utf8")); } catch {}
    const icaze = QD.sahibIcazesi(xj);
    if (icaze) console.log(`video: sərt qapı — sahibin icazəli elementi (${xj.sahibId || xj.sahib}): azyaşlı sualının sərhədi ${QD.SAHIB_USAQ_HEDD}`);
    // Qan sualı (qadaga.cjs SUAL_QAN; koordinator, 2026-12-03): yalnız jurnal — dayan-a təsir etmir, hədd təsdiq gözləyir.
    const q = await require("./qadaga.cjs").sekiller(jpg, { env: icaze ? { ...process.env, QADAGA_SAHIB_ICAZE: "1" } : process.env, qan: true });
    if (q.qan) console.log(QD.qanSetri(q.qan));
    if (q.dayan || q.yox) {
      console.log(`::error::video: sərt qapı — ${q.dayan || `yoxlanmadı (${q.yox})`}; video heç bir şəbəkəyə getmir`);
      if (q.yox) try { fs.writeFileSync(path.join(path.dirname(path.resolve(a2)), "dinleme-alet-xetasi"), `sərt qapı: ${q.yox}\n`); } catch {}
      bitir(false, `sərt qapı: ${q.dayan || `yoxlanmadı (${q.yox})`}`); process.exitCode = 1; return;
    }
    console.log(`video: sərt qapı — keçdi (${jpg.length} kadr; ən yüksək bal: azyaşlıya zorakılıq ${q.max?.usaq?.toFixed(2)}, çılpaqlıq ${q.max?.cilpaq?.toFixed(2)})`);
  }
  // Kəsik obyekt hökmü yalnız 9:16 kəsilmiş kadrı olan videoda (video-xeber.cjs cerceve; meta.kesilen — kəsilmiş kadr sayı).
  // log: Gemini model zəncirinin xətası (503 və s.) jurnala düşsün — iş 47813034486-da gizli qalmışdı (2026-12-07).
  // Təcili element, montajdan əvvəlki yoxlama TƏMİZ idi (heç bir örtük/yamaq/kəsik yoxdur: xeber.json ortukTemiz) və kadr kəsilməyib: render
  // yalnız bizim yazıları əlavə edir — son qapının ikinci Gemini sorğusu (4–5 dəq) keçilir. Hərdən biri yoxdursa tam qapı (aşağıda). Sərt qapı (Decision)
  // yuxarıda hazır videonun kadrlarında yenə işləyib. Söndürmək: TECILI_ORTUK_TEKRAR=1.
  let ortukTemiz = false, nitq = [];
  try {
    const xeber = JSON.parse(fs.readFileSync(path.join(path.dirname(path.resolve(a2)), "xeber.json"), "utf8"));
    ortukTemiz = xeber.ortukTemiz === 1;
    if (Array.isArray(xeber.ortuk?.nitq)) nitq = xeber.ortuk.nitq;
  } catch {}
  if (meta.tecili && ortukTemiz && !(Number(meta.kesilen) > 0) && process.env.TECILI_ORTUK_TEKRAR !== "1") {
    console.log("video: yad örtük yoxlaması — təcili: montajdan əvvəlki yoxlama təmiz idi (örtük, yamaq və kəsik yoxdur), render yalnız bizim yazıları əlavə edir; son qapının ikinci Gemini sorğusu keçildi");
    bitir(true); return;
  }
  const tezSon = Boolean(meta.tecili);
  const r = await yoxla(a1, { vaxtlar, bizim, nitq, kesim: Number(meta.kesilen) > 0, log: s => console.log(`video: yad örtük — ${s}`), ...(tezSon ? { cehd: 2, ara: 2000 } : SON_TEKRAR) });
  if (r.ok) {
    console.log(`video: yad örtük yoxlaması — keçdi${r.cehd ? ` (sorğu ${r.cehd})` : ""} (${r.say ? `${r.say.bizim} bizim, ${r.say.sehne} səhnə yazısı, ${r.danisiq?.length || 0} danışıq altyazısı; ASS-də ${bizim.length} sətir` : "yad loqo, su nişanı, reklam yoxdur"})`);
    bitir(true); return;
  }
  // Sahibin linki, quruluşlu örtük saxlanıb və ya qalan yazı örtülüb (xeber.json ortuk.saxla / ortuk.ortuldu; sahib, 2026-12-08: «örtmək rədd
  // etməkdən yaxşıdır»): son qapının «yad yazı qalıb» hökmü videonu dayandırmır — xəbərdarlıq. Alət xətası (yoxlanmadı), üz, qan və
  // sərt qapı bu istisnaya aid deyil.
  if (!r.yad?.some(b => loqodur(b) || menbeYazisi(b)) && /^yad örtük qalıb/.test(r.gecmir || "") && process.env.SAHIB_ORT !== "0") {
    let xj = {};
    try { xj = JSON.parse(fs.readFileSync(path.join(path.dirname(path.resolve(a2)), "xeber.json"), "utf8")); } catch {}
    if (!xj.ortuk?.danisiq?.length && (xj.ortuk?.saxla?.length || xj.ortuk?.ortuldu?.length)) {
      console.log(`::warning::video: yad örtük yoxlaması — sahibin linki: ${r.gecmir}; quruluşlu örtük saxlanıb və ya yazı örtülüb (${xj.ortuk.saxla?.length ? "saxla" : "örtülüb"}) — video rədd edilmir`);
      bitir(true); return;
    }
  }
  console.log(`::error::video: yad örtük yoxlaması — ${r.gecmir}; video heç bir şəbəkəyə getmir`);
  // Alət yoxlaya bilmədi (Gemini cavab vermədi, kadr alınmadı): namizədin günahı yoxdur — «Saxlanan namizəd» addımı (sosial-video.cjs
  // saxlananNamized) bu nişanı görəndə namizədi ötürülənlərə yazmır (dil-keyfiyyeti, 2026-11-29; nişanın adı dil_oxu.py ilə ortaqdır).
  if (/yoxlanmadı/.test(r.gecmir || "")) try { fs.writeFileSync(path.join(path.dirname(path.resolve(a2)), "dinleme-alet-xetasi"), `yad örtük: ${r.gecmir}\n`); } catch {}
  bitir(false, r.gecmir);
  process.exitCode = 1;
}

// Son qapının alət xətası təkrarı: 3 sorğu, aralarında 30 s (Gemini 503 adətən dəqiqələrlə çəkir; işin vaxtı ~1 dəq artır).
const SON_TEKRAR = { cehd: 3, ara: 30000 };

module.exports = { loqodur, yalnizLoqo, danisiqdir, danisiqSetri, saxlaIcinde, SAXLA_HUND, SAXLA_MAX, qaraMenbe, SON_TEKRAR, YENE_VER, cerceveSetri, kesikKadrlar, KESIK_TAPSIRIQ, sehneItir, qutuItir, onKadr, KES, menbeQutu, eyniYazi, yadQruplari, yaziAraligi, duzelt, kesBirlesdir, kesSerhed, vaxtXeritesi, kesFayl, birgeAcik, birgePrompt, birgeYaz, birgeOxu, ORTUK_TAPSIRIQ, ORTUK_JSON, klipIzi, izMesafe, izOxu, izYaz, izTap, IZ_HEDD, IZ_GUN, UZ_PAY, uzUstunde, uzlerOf, H, TIPLER, statikQutular, statik, kenaraYaxin, sahe, qutularOf, gemini, birlesdir, qerar, tap, xerite, cixisQutu, kesmeYeri, zum, ZUM_MAX, YUMSAQ, qutularXam, cixar, yamaqlar, genis, filtr, yoxla, onYoxla, ON_PROMPT, PROMPT, YOXLA_PROMPT,
  OCR_PROMPT, YOXLA_OCR, assYazilar, tutusdur, qapiVaxtlari, qatla, sozler, yaxin, qaraDonmus, qaraHokm, QARA_PAY };
if (require.main === module) main().catch(e => { console.error(`video-ortuk: ${String(e?.message || e).slice(0, 300)}`); process.exitCode = 1; });
