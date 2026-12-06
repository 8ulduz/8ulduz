// Futbol nəticəsi videosu = matçın bütün qolları (sahib, 2026-11-29: «qarabağ 5 oyun sonra qələbə qazandı videosunda sumqayıtın qolu
// göstərilir. Məntiqsizdir axı… futbolda nəticə haqqında videolarda bütün qollar verilsin»; başlıq klipə uyğunlaşdırılmır — «bunu etmək
// olmaz»; yalnız real görüntü: EYNİ matçın videosu, onu yazan başqa saytın səhifəsindən — oxşar, arxiv, başqa matç heç vaxt).
//
//   futbolNetice(a, metn)  xəbər hesablı futbol matçıdırmı → { ev, qonaq, n } (4:2 → 6 qol) və ya null.
//   qollar(...)            hadisə qrupunun mənbə səhifələrindəki real kliplər (video-menbe.cjs menbeVideo { hamisi }) → hər klipdə Gemini
//                          (video özü, kiçildilmiş): bu matçdırmı (tablo, titr, komandalar, hesab), hansı qollar görünür (qoldan sonrakı
//                          hesab, klipdə saniyə). Qollar hesabla birləşdirilir (1:0, 1:1 … — hər qol bir dəfə), bütün qollar varsa
//                          xronoloji montaj (hər qol: qoldan 5 s əvvəl, 2 s sonra; 59 s-ə sığmırsa 3 və 1), yoxdursa video hazırlanmır.
// Klip təkrarlanmır, şəkillə uzadılmır; montajdan sonra yad örtük təmizliyi və qapılar (video-ortuk.cjs) adi qaydadadır.
"use strict";
const fs = require("fs"), path = require("path"), { spawnSync } = require("child_process");

const MAX_S = 180,   // ümumi hədd 90 s (video-xeber.cjs MAX_S; 2026-12-06)
  KLIP_MAX = 5, FAYL = "klip-futbol.mp4";
const clean = s => String(s ?? "").replace(/\s+/g, " ").trim();
const FUTBOL = /futbol|matç|qol(?:u|lar|la)?\b|liqa|turu(?:nda)?\b|kubok|premyer|çempionat|UEFA|FIFA|Konfrans|Avropa Liqası|Çempionlar Liqası|Superliqa|Topaz/iu;
const BASQA_IDMAN = /basketbol|voleybol|həndbol|tennis|güləş|boks|cüdo|şahmat|futzal|hokkey|formula|atletika|gimnastika/iu;
// Hesab: «4:2», «4-2», «(4:2)», «2:2 hesabı ilə». Vaxt (19:00, 20:45) və tarix sayılmır.
function hesabOf(...metnler) {
  for (const m of metnler) {
    const s = clean(m);
    const re = /(?<![\d:.])(\d{1,2})\s*[:–-]\s*(\d{1,2})(?![\d:.])/g;
    let x;
    while ((x = re.exec(s))) {
      const ev = +x[1], qonaq = +x[2];
      if (/^0\d$/.test(x[2]) || /^\d{2}$/.test(x[2]) && +x[2] >= 10 && /^\d{2}$/.test(x[1])) continue;   // 19:00, 20:45
      if (ev > 15 || qonaq > 15) continue;
      const yan = s.slice(Math.max(0, x.index - 40), x.index + x[0].length + 40);
      if (/hesab|qalib|qələbə|məğlub|heç-heçə|uduz|matç|oyun|qarşılaş|bitdi|başa çatdı|[«“"]/iu.test(yan)) return { ev, qonaq, n: ev + qonaq, yazi: x[0].replace(/\s/g, "") };
    }
  }
  return null;
}
// Nəticə xəbəri = başlıq nəticədən danışır (hesab və ya nəticə sözü). Ölçü (2026-11-29, iş 46052110688): «Rəşad Sadıqovla Vernidub
// bir-birinə barmaq silkələdi» — mətndə 1:0 var, amma xəbər mübahisədir, qollar deyil; ona adi qayda (klip başlığın dediyini göstərməli).
const NETICE_BASLIQ = /qələbə|qalib|məğlub|uduz|heç-heçə|bərabər(?:lik)?\b|xal\b|xalı|xalla|darmadağın|üstün gəl|hesab|bitdi|başa vurdu|əzdi|yendi|yenildi|rövanş/iu;
function futbolNetice(a, metn = "") {
  if (a?.category !== "idman") return null;
  const t = `${clean(a.title)} ${clean(a.summary)} ${clean(metn)}`;
  if (!FUTBOL.test(t) || BASQA_IDMAN.test(clean(a.title))) return null;
  if (!NETICE_BASLIQ.test(clean(a.title)) && !hesabOf(a.title)) return null;
  return hesabOf(a.title, a.summary, metn);
}

// Gemini: klipin özü (360p, səssiz, ≤ 18 MB) — bu matçdırmı, hansı qollar görünür.
const QOL_PROMPT = `Sən futbol redaktorusan. Video xəbər saytının səhifəsindəki klipdir. Matç: {basliq}. Yekun hesab: {hesab} ({n} qol).
Bu klip HƏMİN matçdandırmı (tablodakı komanda adları və hesab, titr, formalar, stadion — eyni komandanın başqa matçı, başqa gün,
məşq, mətbuat konfransı, studiya — həmin matç deyil)? Klipdə görünən hər QOLU yaz: top qapıya girən an (klipin əvvəlindən saniyə) və
qoldan SONRAKI hesab ev:qonaq ardıcıllığı ilə (yekun hesab {hesab} kimi yazılır; tablo görünmürsə, titrdən və ya qolların sırasından,
əmin deyilsənsə "hesab": ""). Təkrar göstərilən (replay) qolu bir dəfə yaz. Qol olmayan təhlükəli an, qeyri-qanuni qol yazılmır.
Yalnız JSON: {"bu_mac": true, "sebeb": "", "qollar": [{"t": 12.5, "hesab": "1:0", "komanda": "..."}]}`;
function kicilt(file, out) {
  const r = spawnSync("ffmpeg", ["-v", "error", "-y", "-i", file, "-t", "600", "-vf", "scale=-2:360", "-r", "15", "-an", "-c:v", "libx264", "-preset", "veryfast", "-crf", "32", out], { timeout: 300000 });
  return r.status === 0 && fs.existsSync(out) ? out : null;
}
async function qolSor(file, mac, { env = process.env, fetch: f = globalThis.fetch, log = () => {} } = {}) {
  if (!env.GEMINI_API_KEY) return { yox: "GEMINI_API_KEY yoxdur" };
  const kic = kicilt(file, `${file}.360.mp4`);
  if (!kic) return { yox: "klip kiçildilmədi (ffmpeg)" };
  const buf = fs.readFileSync(kic);
  fs.rmSync(kic, { force: true });
  if (buf.length > 18e6) return { yox: `klip böyükdür (${(buf.length / 1e6).toFixed(1)} MB)` };
  const prompt = QOL_PROMPT.replace("{basliq}", () => clean(mac.basliq)).replace(/\{hesab\}/g, mac.yazi).replace("{n}", String(mac.n));
  const parts = [{ text: prompt }, { inline_data: { mime_type: "video/mp4", data: buf.toString("base64") } }];
  const raw = await require("./video-ssenari.cjs").gemini(parts, env.GEMINI_API_KEY, f, log, env);
  if (raw == null) return { yox: "Gemini cavab vermir" };
  try { return { j: JSON.parse(String(raw).replace(/^```(?:json)?\s*|\s*```$/g, "")) }; } catch { return { yox: "cavab JSON deyil" }; }
}

// Kliplərin cavabları → qol planı: hər qol (k = 1..n) bir dəfə, hesabla. { plan: [{ klip, t, hesab }] } və ya { eksik: [...k] }.
function birlesdir(cavablar, mac) {
  const qol = new Map();
  const hesabla = [];
  cavablar.forEach((c, i) => {
    if (c?.j?.bu_mac !== true) return;
    const qs = (Array.isArray(c.j.qollar) ? c.j.qollar : []).filter(q => Number.isFinite(+q?.t) && +q.t >= 0);
    hesabla.push({ i, qs });
    for (const q of qs) {
      const m = /^(\d{1,2}):(\d{1,2})$/.exec(String(q.hesab || "").replace(/\s|-/g, ":"));
      if (!m) continue;
      const x = +m[1], y = +m[2], k = x + y;
      if (k < 1 || k > mac.n || x > mac.ev || y > mac.qonaq) continue;
      if (!qol.has(k)) qol.set(k, { klip: i, t: +q.t, hesab: `${x}:${y}` });
    }
  });
  // Tablo oxunmayıbsa: bir klipdə düz n qol varsa (icmal) — klipin öz sırası ilə.
  if (qol.size < mac.n) {
    const icmal = hesabla.find(h => h.qs.length === mac.n);
    if (icmal) return { plan: icmal.qs.map(q => ({ klip: icmal.i, t: +q.t, hesab: String(q.hesab || "") })).sort((a, b) => a.t - b.t) };
  }
  const eksik = Array.from({ length: mac.n }, (_, i) => i + 1).filter(k => !qol.has(k));
  return eksik.length ? { eksik, var: qol.size } : { plan: [...qol.keys()].sort((a, b) => a - b).map(k => qol.get(k)) };
}
// Hər qolun parçası; 59 s-ə sığmırsa qısaldılır (qol atılmır).
function parcalar(plan, durOf) {
  for (const [once, sonra] of [[5, 2], [3, 1], [2, 0.5]]) {
    const p = plan.map(q => ({ ...q, ss: Math.max(0, q.t - once), to: Math.min(durOf(q.klip) || q.t + sonra, q.t + sonra) }));
    if (p.reduce((s, q) => s + (q.to - q.ss), 0) <= MAX_S) return p;
  }
  return null;
}
function montaj(parca, files, out) {
  const args = ["-v", "error", "-y"];
  parca.forEach(q => args.push("-ss", q.ss.toFixed(2), "-t", (q.to - q.ss).toFixed(2), "-i", files[q.klip]));
  // Hamısı ilk klipin istiqamətində (üfüqi 1280×720 və ya şaquli 720×1280), səs varsa — yoxdursa sükut.
  const VA = require("./video-arxiv.cjs"), p0 = VA.probe(files[parca[0].klip]), dik = p0.h > p0.w;
  const W = dik ? 720 : 1280, H = dik ? 1280 : 720;
  const fc = parca.map((q, i) => `[${i}:v]scale=${W}:${H}:force_original_aspect_ratio=decrease,pad=${W}:${H}:(ow-iw)/2:(oh-ih)/2,setsar=1,fps=30,format=yuv420p[v${i}]`);
  const sesli = parca.map(q => { try { return Boolean(VA.probe(files[q.klip]).acodec); } catch { return false; } });
  parca.forEach((q, i) => fc.push(sesli[i] ? `[${i}:a]aresample=48000,aformat=channel_layouts=stereo[a${i}]` : `anullsrc=r=48000:cl=stereo,atrim=0:${(q.to - q.ss).toFixed(2)}[a${i}]`));
  fc.push(`${parca.map((_, i) => `[v${i}][a${i}]`).join("")}concat=n=${parca.length}:v=1:a=1[v][a]`);
  args.push("-filter_complex", fc.join(";"), "-map", "[v]", "-map", "[a]", "-c:v", "libx264", "-crf", "18", "-c:a", "aac", "-b:a", "128k", out);
  const r = spawnSync("ffmpeg", args, { timeout: 600000 });
  if (r.status !== 0) throw new Error(`montaj alınmadı: ${String(r.stderr || "").slice(-200)}`);
}

// a, page: seçilən xəbər; mv: seçimin tapdığı ilk klip (video-menbe.cjs). → { mv: yeni menbeVideo } | { redd: səbəb, n, var }.
// Eyni matçın lentdəki başqa səhifələri (hadisə qrupuna düşməyənlər də). Ölçü (2026-11-29): Qarabağ 4:2 xəbərinin qrupunda yalnız
// Bizim.Media-nın tək qollu klipi idi, lentdə isə Qol.az-ın «“Qarabağ” - “Sumqayıt” matçında vurulan 6 qol - Video» xəbəri ayrıca dururdu.
// Şərt: başlıqda matçın iki komandasının adı (dırnaqdakı adlar, başlıq + xülasə), 36 saat içində, başlıq video və ya qoldan danışır.
// Klip yenə Gemini-də «bu matçdırmı» yoxlamasından keçir — başqa matçın qolu sayılmır.
const VIDEO_QOL = /video|görüntü|qol(?:u|lar|ları)?\b|icmal/iu;
const komandalar = a => [...new Set([...`${clean(a?.title)} ${clean(a?.summary)}`.matchAll(/[«“"„]([^»”"“]{2,30})[»”"“]/gu)].map(m => clean(m[1]).toLocaleLowerCase("az")))].filter(s => !/\d/.test(s));
function macSehifeleri(a, articles = [], hedd = 8) {
  const ad = komandalar(a);
  if (ad.length < 2) return [];
  const t0 = Date.parse(a?.publishedAt || "") || 0;
  const urls = new Set([a?.sourceUrl, ...(a?.alts || []).map(z => z?.sourceUrl)].filter(Boolean));
  const out = [];
  for (const b of Array.isArray(articles) ? articles : []) {
    if (!b?.sourceUrl || b.id === a.id || b.source === "8ULDUZ" || b.category !== "idman") continue;
    const tb = clean(b.title).toLocaleLowerCase("az");
    if (ad.filter(x => tb.includes(x)).length < 2 || !VIDEO_QOL.test(tb)) continue;
    const t = Date.parse(b.publishedAt || "") || 0;
    if (t0 && t && Math.abs(t - t0) > 36 * 3600e3) continue;
    for (const z of [b, ...(b.alts || [])]) if (z?.sourceUrl && !urls.has(z.sourceUrl)) { urls.add(z.sourceUrl); out.push({ source: z.source, sourceUrl: z.sourceUrl, title: z.title || b.title, publishedAt: z.publishedAt || b.publishedAt }); }
  }
  // Başlığında «video» olan səhifə öndə.
  return [...out.filter(z => /video|görüntü|icmal/iu.test(z.title)), ...out.filter(z => !/video|görüntü|icmal/iu.test(z.title))].slice(0, hedd);
}

async function qollar({ a, mac, page, mv, dir, env = process.env, fetch: f = globalThis.fetch, log = console.log, menbe, articles = [], deps = {} }) {
  const MV = require("./video-menbe.cjs");
  const sor = deps.qolSor || qolSor;
  const elave = macSehifeleri(a, articles);
  if (elave.length) { log(`futbol: lentdə eyni matçın ${elave.length} səhifəsi də — ${elave.map(z => z.source).join(", ")}`); a = { ...a, alts: [...elave, ...(a.alts || [])] }; }
  const diger = await (menbe || MV.menbeVideo)(a, page, { env, fetch: f, log, dir, hamisi: KLIP_MAX }).catch(e => { log(`futbol: kliplər yığılmadı — ${String(e?.message || e).slice(0, 120)}`); return []; });
  const kl = [mv, ...(Array.isArray(diger) ? diger : [])].filter(Boolean).filter((k, i, all) => all.findIndex(z => z.url === k.url) === i).slice(0, KLIP_MAX);
  const cavab = [];
  for (const k of kl) {
    const r = await sor(path.join(dir, k.file), { ...mac, basliq: a.title }, { env, fetch: f, log });
    cavab.push(r);
    const j = r.j || {};
    log(`futbol: ${k.kredit} — ${r.yox ? `yoxlanmadı (${r.yox})` : j.bu_mac !== true ? `bu matç deyil${clean(j.sebeb) ? ` (${clean(j.sebeb).slice(0, 100)})` : ""}` : `${(j.qollar || []).length} qol (${(j.qollar || []).map(q => q.hesab || "?").join(", ")})`}`);
  }
  const b = birlesdir(cavab, mac);
  const sil = () => kl.forEach(k => { if (k.file !== mv?.file) fs.rmSync(path.join(dir, k.file), { force: true }); });
  if (!b.plan) { sil(); return { redd: `futbol nəticəsi ${mac.yazi}: bütün qollar yığılmadı — ${b.var}/${mac.n} qol (${kl.length} klip; çatmayan: ${b.eksik.map(k => `${k}-ci`).join(", ")}) — sahib: «bütün qollar verilsin»`, n: mac.n, var: b.var, klip: kl.length }; }
  const VA = require("./video-arxiv.cjs"), files = kl.map(k => path.join(dir, k.file));
  const pc = parcalar(b.plan, i => { try { return VA.probe(files[i]).dur; } catch { return 0; } });
  if (!pc) { sil(); return { redd: `futbol nəticəsi ${mac.yazi}: ${mac.n} qol ${MAX_S} s-ə sığmır`, n: mac.n, var: mac.n, klip: kl.length }; }
  try { (deps.montaj || montaj)(pc, files, path.join(dir, FAYL)); } catch (e) { sil(); return { redd: `futbol: ${String(e?.message || e).slice(0, 160)}`, n: mac.n, var: mac.n, klip: kl.length }; }
  const istifade = [...new Set(pc.map(q => q.klip))];
  const kredit = [...new Set(istifade.map(i => kl[i].kredit))].join(", ");
  log(`futbol: ${mac.yazi} — bütün ${mac.n} qol, ${istifade.length} klipdən (${kredit}), ${pc.reduce((s, q) => s + (q.to - q.ss), 0).toFixed(1)} s`);
  kl.forEach(k => fs.rmSync(path.join(dir, k.file), { force: true }));
  return { mv: { file: FAYL, url: kl[istifade[0]].url, sehife: kl[istifade[0]].sehife, kredit, futbol: { hesab: mac.yazi, qol: mac.n, klip: istifade.length } } };
}

module.exports = { hesabOf, futbolNetice, macSehifeleri, komandalar, QOL_PROMPT, qolSor, birlesdir, parcalar, montaj, qollar, FAYL, KLIP_MAX, MAX_S };
