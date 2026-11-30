// Videodakı danışığın yazısı seçimin içində (koordinator, 2026-11-29; sahib: «səsini kəsib tərcüməsini Az dilində verə bilərikmi (yazı
// ilə də olarmı təkcə — oxunuşsuz)»; «Material çatmır — … Qəbul etmirəm»). Ölçü: sahibin hesablarında və X hovuzunda video çoxdur, amma
// mətn paylaşımın izahından götürülürdü — izah bir-iki sözdür, dəyər videonun danışığındadır («mətn qısadır», «şərhə yetən fakt yoxdur»).
// Burada: video_yazi.py (faster-whisper, pulsuz) faylın ilk 60 saniyəsini yazır; azərbaycanca mətn o yazının faktlarından qurulur
// (video-hesab.cjs, video-dunya.cjs xMetn). Python və model yalnız lazım olanda qurulur (seçim addımı ondan əvvəldir); alınmasa null —
// çağıran əvvəlki yolla (yalnız paylaşımın mətni) davam edir. Söndürmək: VIDEO_YAZI=0.
"use strict";
const { spawnSync } = require("child_process"), path = require("path");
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
  for (const elave of [[], ["--user"], ["--break-system-packages"]]) {
    const r = run("python3", ["-m", "pip", "install", "-q", ...elave, "faster-whisper", "numpy"], { timeout: 300000 });
    if (r.status === 0 && var_()) { log("video: danışığın yazısı — faster-whisper quruldu"); return (hazir = true); }
  }
  log("video: danışığın yazısı — faster-whisper qurulmadı; mətn yalnız paylaşımdan");
  return (hazir = false);
}
// Faylın yazısı: { audio, db, dil, dil_p, nitq_s, soz, metn, hisseler } və ya null (söndürülüb, qurulmadı, alınmadı).
function yaz(file, { env = process.env, log = () => {}, run = spawnSync } = {}) {
  if (env.VIDEO_YAZI === "0") return null;
  if (!qur(log, run)) return null;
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

module.exports = { DANISIQ, YAZI_MAX, qur, yaz, metn, danisiq, _sifirla: () => { hazir = null; } };
