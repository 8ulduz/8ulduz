// Videodakı danışığın yazısı seçimin içində (koordinator, 2026-11-29; sahib: «səsini kəsib tərcüməsini Az dilində verə bilərikmi (yazı
// ilə də olarmı təkcə — oxunuşsuz)»; «Material çatmır — … Qəbul etmirəm»). Ölçü: sahibin hesablarında və X hovuzunda video çoxdur, amma
// mətn paylaşımın izahından götürülürdü — izah bir-iki sözdür, dəyər videonun danışığındadır («mətn qısadır», «şərhə yetən fakt yoxdur»).
// Burada: video_yazi.py (faster-whisper, pulsuz) faylın ilk 60 saniyəsini yazır; azərbaycanca mətn o yazının faktlarından qurulur
// (video-hesab.cjs, video-dunya.cjs xMetn). Python və model yalnız lazım olanda qurulur (seçim addımı ondan əvvəldir); alınmasa null —
// çağıran əvvəlki yolla (yalnız paylaşımın mətni) davam edir. Söndürmək: VIDEO_YAZI=0.
"use strict";
const { spawnSync } = require("child_process"), path = require("path"), fs = require("fs");
const PY = path.join(__dirname, "video_yazi.py");
// Danışıq sayılır: ən azı 12 söz, 4 saniyə nitq, dilin əminliyi 0,5 (video_qrup.py-da qrup üçün 4 söz bəs edir; burada mətn faktı
// daşımalıdır). Yazının mətni METN_MIN-dən (60 simvol — video-hesab.cjs-in izah həddi) qısa olmamalıdır.
const DANISIQ = { soz: 12, nitq_s: 4, dil_p: 0.5, simvol: 60 };
const YAZI_MAX = 1800;

let hazir = null;
// python3 + faster-whisper: varsa işlədilir, yoxdursa bir dəfə qurulur (~20 s). → true/false.
function qur(log = () => {}, run = spawnSync) {
  if (hazir != null) return hazir;
  const var_ = () => run("python3", ["-c", "import faster_whisper, numpy"], { timeout: 60000 }).status === 0;
  if (var_()) return (hazir = true);
  // Testdə (node --test: NODE_TEST_CONTEXT) şəbəkədən quraşdırma yoxdur — seçim yolları (sayt xəbəri, kanal) yazını həqiqi faylla
  // çağırır; test yazını deps.yaz ilə verir. Başqa run ötürülübsə (testin öz saxta run-u) qayda işləyir.
  if (process.env.NODE_TEST_CONTEXT && run === spawnSync) return (hazir = false);
  for (const elave of [[], ["--user"], ["--break-system-packages"]]) {
    const r = run("python3", ["-m", "pip", "install", "-q", ...elave, "faster-whisper", "numpy"], { timeout: 300000 });
    if (r.status === 0 && var_()) { log("video: danışığın yazısı — faster-whisper quruldu"); return (hazir = true); }
  }
  log("video: danışığın yazısı — faster-whisper qurulmadı; mətn yalnız paylaşımdan");
  return (hazir = false);
}
// İkinci rəy (2026-12-01, iş 46624553264): seçimdə «small» kanal klipinin danışığını «az» saydı (tərcümə hazırlanmadı), montajın səs
// qrupu isə (video_qrup.py: base əmin deyil → large-v3-turbo) «tr 0.95» dedi — xarici danışıqlı video tərcüməsiz hazırlanmır, pəncərə itdi.
// Whisper az və tr-ni qarışdırır: dil az/tr və əminlik IKINCI_REY.dil_p-dən (0,7 — video_qrup.py DIL_P_MIN) aşağıdırsa yazı montajın
// modeli ilə (large-v3-turbo, geri dinləmənin keşi VIDEO_DINLE_QOVLUQ — yeni yükləmə yoxdur) bir də alınır və qərar onunla verilir.
// Keş yoxdursa ikinci rəy yoxdur. Söndürmək: YAZI_IKINCI=0.
const IKINCI_REY = { model: "large-v3-turbo", dil_p: 0.7, soz: 4 };
const ikinciLazim = (y, env = process.env) => env.YAZI_IKINCI !== "0" && Boolean(y?.audio) && ["az", "tr"].includes(y?.dil) && (y.dil_p || 0) < IKINCI_REY.dil_p
  && (y.soz || 0) >= IKINCI_REY.soz && Boolean(env.VIDEO_DINLE_QOVLUQ) && fs.existsSync(env.VIDEO_DINLE_QOVLUQ);
// Faylın yazısı: { audio, db, dil, dil_p, nitq_s, soz, metn, hisseler } və ya null (söndürülüb, qurulmadı, alınmadı).
function yaz(file, { env = process.env, log = () => {}, run = spawnSync } = {}) {
  if (env.VIDEO_YAZI === "0") return null;
  if (!qur(log, run)) return null;
  const y = yazBir(file, { env, log, run });
  if (!ikinciLazim(y, env)) return y;
  const ik = yazBir(file, { env: { ...env, YAZI_MODEL: IKINCI_REY.model, YAZI_QOVLUQ: env.VIDEO_DINLE_QOVLUQ }, log, run });
  if (!ik?.audio || !ik.dil) { log(`video: danışığın yazısı — ikinci rəy alınmadı, birinci ilə (${y.dil} ${y.dil_p})`); return y; }
  log(`video: danışığın yazısı — ${y.dil} ${y.dil_p} əmin deyil, ikinci rəy ${IKINCI_REY.model}: ${ik.dil} ${ik.dil_p}, ${ik.soz} söz`);
  return { ...ik, ikinci: { dil: y.dil, dil_p: y.dil_p } };
}
function yazBir(file, { env, log, run }) {
  const t0 = Date.now();
  const r = run("python3", [PY, file], { encoding: "utf8", maxBuffer: 16 << 20, timeout: 300000, env: { ...env, YAZI_SANIYE: String(env.YAZI_SANIYE || 60) } });
  let j = null;
  try { j = JSON.parse(String(r.stdout || "").trim().split("\n").filter(Boolean).pop()); } catch {}
  if (!j || j.xeta) { log(`video: danışığın yazısı alınmadı — ${String(j?.xeta || r.stderr || r.error?.message || "cavab yoxdur").trim().slice(-160)}`); return null; }
  log(`video: danışığın yazısı — ${j.audio ? `dil ${j.dil || "?"} ${j.dil_p ?? ""}, nitq ${j.nitq_s ?? 0} s, ${j.soz ?? 0} söz${j.atilan ? `, ${j.atilan} hissə atıldı` : ""}` : "səs yoxdur"} (${Math.round((Date.now() - t0) / 100) / 10} s)`);
  return j;
}
const metn = y => String(y?.metn || "").replace(/\s+/g, " ").trim().slice(0, YAZI_MAX);
// Yazı mətnə mənbə ola bilərmi (danışıq var və faktı daşıyacaq qədərdir).
const danisiq = y => Boolean(y?.audio) && (y.soz || 0) >= DANISIQ.soz && (y.nitq_s || 0) >= DANISIQ.nitq_s && (y.dil_p || 0) >= DANISIQ.dil_p && metn(y).length >= DANISIQ.simvol;

// --- Tam tərcümə (sahib, 2026-12-01, proyektor videosu, iş 46590117336: «Axıra qədər bütün tərcümə verilməlidir ki, mənası olsun
// videonun») ------------------------------------------------------------------------------------------------------------------------
// Ölçü (29.11–01.12, xarici danışıqlı 23 video): mətn danışığın tərcüməsi deyil, 3–6 cümləlik xülasə idi — söz nisbəti median 79%, 13
// videoda 90%-dən az (proyektor 32%: 94 sözlük rusca danışığa 30 söz); oxunuş 10,7 s, klip 51,5 s. İndi xarici danışığın (Whisper-in
// dili lentin dili deyil) HƏR hissəsi (video_yazi.py hisseler: b, s, m — vaxtı ilə) mövcud mətn sorğusunun içində tərcümə olunur
// (video-hesab.cjs metnYaz, video-dunya.cjs xMetn: ayrıca Gemini sorğusu yoxdur). Tərcümə dil, rəqəm və qayda yoxlamasından keçir,
// danışığın ən azı TERCUME.ehate-sini (90%) əhatə etməlidir — yoxsa video getmir. Montaj (video-xeber.cjs) xeber.json «tercume»-ni
// danışığın vaxtına bağlı altyazı kimi göstərir. Söndürmək: TERCUME_TAM=0.
const TERCUME = { pencere_s: 59, ehate: 0.9, max: 40, soz: 3, dil_p: 0.5 };
// Tərcümə lazımdır: səs var, xarici dildə ən azı 3 söz (qısa danışıq da tərcüməsiz qalmasın), dilin əminliyi 0,5.
const xariciDanisiq = (y, D, env = process.env) => env.TERCUME_TAM !== "0" && Boolean(y?.audio) && Boolean(y?.dil) && y.dil !== (D?.lent?.dil || "az")
  && (y.soz || 0) >= TERCUME.soz && (y.dil_p || 0) >= TERCUME.dil_p && seqmentler(y).length > 0;
// Klipin göstərilən pəncərəsindəki (video-menbe.cjs KADR_PENCERE_S, 59 s) hissələr: [{ b, s, m }].
function seqmentler(y, pencere = TERCUME.pencere_s) {
  return (Array.isArray(y?.hisseler) ? y.hisseler : []).map(h => ({ b: Number(h?.b), s: Math.min(Number(h?.s), pencere), m: String(h?.m || "").replace(/\s+/g, " ").trim() }))
    .filter(h => h.m && Number.isFinite(h.b) && Number.isFinite(h.s) && h.b < pencere && h.s > h.b).slice(0, TERCUME.max);
}
// Göstərişin parçası: qayda + nömrələnmiş hissələr. dil: lentin dili («Azərbaycan dilinə»).
const TERCUME_QAYDA = `- "tercume": videodakı danışıq xarici dildədir ({kod}). Aşağıdakı nömrələnmiş hissələrin HƏR BİRİNİ {dil} tam tərcümə et: tamaşaçı
  danışığın hamısını başa düşməlidir — mənanı tam ver, xülasə etmə, qısaltma, heç nə əlavə etmə. Hər hissə öz vaxtında ekranda altyazı
  olacaq. Rəqəmi hissədə necə deyilibsə elə yaz, yeni rəqəm yazma. Hissə anlaşılmırsa (qırıq, səhv eşidilmiş sözlər) onun yerinə ""
  yaz. Massivdə element sayı hissələrin sayına bərabər olsun.
`;
const tercumeQayda = (y, D) => TERCUME_QAYDA.replace("{kod}", String(y?.dil || "?")).replace("{dil}", D?.ssenari?.dil || "Azərbaycan dilinə");
const tercumeBlok = segs => `\nDanışığın hissələri (vaxt saniyə ilə, tərcümə üçün):\n${segs.map((h, i) => `[${i + 1}] ${h.b.toFixed(1)}–${h.s.toFixed(1)}: ${h.m}`).join("\n")}\n`;
const reqemler = s => (String(s || "").match(/\d+(?:[.,]\d+)*/g) || []).map(x => x.replace(/[.,](?=\d{3}\b)/g, "").replace(",", "."));
const r2 = n => Math.round(n * 100) / 100;
// Cavabın «tercume» massivi → { seqmentler: [{ b, s, az }], ehate } və ya { yox: səbəb }. dovre(text) → { text, why } — dil qapısı və
// qayda yoxlaması (çağıran VS.dilDovresi ilə verir; hissələr «‖» ilə birləşir — dil qapısı sətir sonunu boşluğa çevirir —
// düzəlişdən sonra yenə bölünür; say tutmursa video getmir).
// kecirmi(text): dil qapısının yalnız yumşaq qeydi varmı (VS.dilQapi kecir) — düzəliş hissələri birləşdirəndə əvvəlki tərcümə qalır.
async function tercumeYoxla(arr, segs, { dovre = async t => ({ text: t, why: "" }), kecirmi = () => false } = {}) {
  if (!Array.isArray(arr) || arr.length !== segs.length) return { yox: `tərcümə hissələrin sayı tutmur (${Array.isArray(arr) ? arr.length : 0}/${segs.length})` };
  let cem = 0, tutulan = 0;
  const out = [];
  for (const [i, h] of segs.entries()) {
    const az = String(arr[i] ?? "").replace(/\s+/g, " ").trim(), d = h.s - h.b;
    cem += d;
    if (!az) continue;
    const yeni = reqemler(az).filter(n => !reqemler(h.m).includes(n));
    if (yeni.length) return { yox: `tərcümədə hissənin mənbəsində olmayan rəqəm: ${yeni.slice(0, 3).join(", ")} ([${i + 1}] ${h.m.slice(0, 60)})` };
    tutulan += d;
    out.push({ b: r2(h.b), s: r2(h.s), az });
  }
  const ehate = cem ? tutulan / cem : 0;
  if (ehate < TERCUME.ehate) return { yox: `tərcümə danışığın ${Math.round(ehate * 100)}%-ni əhatə edir (ən az ${Math.round(TERCUME.ehate * 100)}%) — tərcüməsiz video getmir`, ehate: r2(ehate) };
  const birge = out.map(x => x.az).join(" ‖ "), d = await dovre(birge);
  if (d?.why) return { yox: `tərcümə yoxlamadan keçmədi: ${d.why}` };
  const yeniler = String(d?.text ?? "").split("‖").map(x => x.trim()).filter(Boolean);
  if (yeniler.length !== out.length && kecirmi(birge)) return { seqmentler: out, ehate: r2(ehate) };
  if (yeniler.length !== out.length) return { yox: `tərcümənin dil düzəlişindən sonra hissələr tutmur (${yeniler.length}/${out.length})` };
  return { seqmentler: out.map((x, i) => ({ ...x, az: yeniler[i] })), ehate: r2(ehate) };
}

module.exports = { DANISIQ, YAZI_MAX, qur, yaz, metn, danisiq, _sifirla: () => { hazir = null; },
  IKINCI_REY, ikinciLazim, TERCUME, xariciDanisiq, seqmentler, tercumeQayda, tercumeBlok, tercumeYoxla };
