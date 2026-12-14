"use strict";
// Endirmə, kadr, hash, montaj. Səs olduğu kimi qalır: diktor və səs örtüyü yoxdur.
const fs = require("fs"), path = require("path"), crypto = require("crypto");
const { spawnSync } = require("child_process");
const { urlOlur } = require("./menbe.cjs");
const MAX_BAYT = 40_000_000;
function probe(file, run = spawnSync) {
  const r = run("ffprobe", ["-v", "error", "-show_entries", "format=duration:stream=codec_type,width,height", "-of", "json", file], { encoding: "utf8", timeout: 15000 });
  if (r.status !== 0) return null;
  let j = {};
  try { j = JSON.parse(r.stdout || "{}"); } catch { return null; }
  const v = (j.streams || []).find(s => s.codec_type === "video");
  return { duration: Number(j.format?.duration) || 0, audio: (j.streams || []).some(s => s.codec_type === "audio"), width: Number(v?.width) || 0, height: Number(v?.height) || 0 };
}
function hash(file) {
  const h = crypto.createHash("sha256");
  h.update(fs.readFileSync(file));
  return h.digest("hex");
}
async function endir(url, dest, f = globalThis.fetch) {
  if (!urlOlur(url)) return { ok: false, sebeb: "video ünvanı tanınmır" };
  const r = await f(url, { headers: { "user-agent": "Mozilla/5.0 (compatible; 8ulduz-bot; +https://8ulduz.az/)" }, signal: AbortSignal.timeout(40000), redirect: "follow" }).catch(e => ({ err: e }));
  if (r?.err || !r?.ok) return { ok: false, sebeb: `fayl alınmadı (${r?.status || r?.err?.name || "şəbəkə"})` };
  const buf = Buffer.from(await r.arrayBuffer());
  if (!buf.length) return { ok: false, sebeb: "fayl boşdur" };
  if (buf.length > MAX_BAYT) return { ok: false, sebeb: `fayl böyükdür (${Math.round(buf.length / 1e6)} MB)` };
  fs.writeFileSync(dest, buf);
  return { ok: true, bayt: buf.length };
}
function kadrlar(file, dir, run = spawnSync) {
  fs.mkdirSync(dir, { recursive: true });
  const p = probe(file, run);
  const dur = Math.max(1, p?.duration || 1);
  const anlar = [0.15, 0.4, 0.65, 0.85].map(q => Math.min(dur - 0.1, Math.max(0, dur * q)).toFixed(2));
  const out = [];
  for (const [i, t] of anlar.entries()) {
    const dest = path.join(dir, `k${i}.jpg`);
    const r = run("ffmpeg", ["-nostdin", "-hide_banner", "-loglevel", "error", "-y", "-ss", t, "-i", file, "-frames:v", "1", "-vf", "scale=512:-2", dest], { timeout: 20000 });
    if (r.status === 0 && fs.existsSync(dest) && fs.statSync(dest).size > 0) out.push(dest);
  }
  return out;
}
function fontTap() {
  for (const p of ["/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf", "/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf"]) if (fs.existsSync(p)) return p;
  return "";
}
function assVaxt(s) {
  const t = Math.max(0, Number(s) || 0), h = Math.floor(t / 3600), m = Math.floor(t / 60) % 60, sec = t - h * 3600 - m * 60;
  return `${h}:${String(m).padStart(2, "0")}:${sec.toFixed(2).padStart(5, "0")}`;
}
const assQac = s => String(s || "").replace(/[{}]/g, "").replace(/\s+/g, " ").trim();
function assYaz(cues, file) {
  const setir = (cues || []).filter(c => c && assQac(c.m) && Number(c.s) > Number(c.b)).map(c =>
    `Dialogue: 0,${assVaxt(c.b)},${assVaxt(c.s)},Default,,0,0,160,,${assQac(c.m)}`).join("\n");
  if (!setir) return "";
  const body = `[Script Info]
ScriptType: v4.00+
PlayResX: 1080
PlayResY: 1920
WrapStyle: 0
[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, OutlineColour, BackColour, Bold, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Default,DejaVu Sans,52,&H00FFFFFF,&H00000000,&H80000000,-1,1,3,0,2,40,40,160,1
[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
${setir}
`;
  fs.writeFileSync(file, body);
  return file;
}
const qutular = ortuk => (Array.isArray(ortuk) ? ortuk : []).filter(b => Array.isArray(b) && b.length === 4 && b.every(n => Number(n) >= 0 && Number(n) <= 1) && b[2] > 0.02 && b[3] > 0.02).slice(0, 3);
const filterYol = p => String(p).replace(/\\/g, "\\\\").replace(/:/g, "\\:").replace(/'/g, "\\'");
// Qutu: [x,y,w,h] 0..1. Yad loqo bulanıqlaşır, kəsilmir.
function blur(ortuk) {
  const q = qutular(ortuk);
  if (!q.length) return "";
  let z = "[0:v]scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,setsar=1[v0]";
  q.forEach((b, i) => {
    const x = Math.round(b[0] * 1080), y = Math.round(b[1] * 1920), w = Math.max(2, Math.round(b[2] * 1080)), h = Math.max(2, Math.round(b[3] * 1920));
    z += `;[v${i}]split[a${i}][c${i}];[c${i}]crop=${w}:${h}:${x}:${y},boxblur=18[b${i}];[a${i}][b${i}]overlay=${x}:${y}[v${i + 1}]`;
  });
  return z;
}
function renderArgs({ file, out, subs = "", ortuk = [], trim = 0, font = "" }) {
  const q = qutular(ortuk);
  const extra = [];
  if (font) extra.push(`drawtext=fontfile=${filterYol(font)}:text='8ulduz.az':fontsize=42:fontcolor=white:borderw=2:bordercolor=black@0.6:x=40:y=48:enable='lt(t,3)'`);
  if (subs) extra.push(`subtitles=${filterYol(subs)}:charenc=UTF-8`);
  const args = ["-nostdin", "-hide_banner", "-loglevel", "error", "-y", "-i", file];
  if (trim > 0) args.push("-t", String(Math.min(180, trim)));
  if (q.length) {
    let z = blur(q);
    const son = `v${q.length}`;
    if (extra.length) z += `;[${son}]${extra.join(",")}[vout]`;
    args.push("-filter_complex", z, "-map", extra.length ? "[vout]" : `[${son}]`);
  } else {
    const vf = ["scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,setsar=1", ...extra];
    args.push("-vf", vf.join(","), "-map", "0:v:0");
  }
  // Tək video girişi. Səs orijinal axındır (0:a). Diktor yoxdur, səs silinmir, saxta səssizlik əlavə olunmur.
  args.push("-map", "0:a:0?", "-c:v", "libx264", "-preset", "veryfast", "-pix_fmt", "yuv420p", "-r", "30", "-c:a", "aac", "-b:a", "128k", "-movflags", "+faststart", "-metadata", "comment=8ulduz.az", out);
  return args;
}
function render(o, run = spawnSync) {
  const args = renderArgs(o);
  const r = run("ffmpeg", args, { timeout: 120000 });
  if (r.status !== 0 || !fs.existsSync(o.out) || !fs.statSync(o.out).size) return { ok: false, sebeb: `montaj alınmadı (${String(r.stderr || r.error || "").slice(0, 160)})` };
  return { ok: true, args };
}
function hereketYoxdur(yollar) {
  if (!Array.isArray(yollar) || yollar.length < 2) return false;
  const h = yollar.map(p => { try { return crypto.createHash("sha256").update(fs.readFileSync(p)).digest("hex"); } catch { return ""; } }).filter(Boolean);
  return new Set(h).size < 2;
}
module.exports = { probe, hash, endir, kadrlar, fontTap, assYaz, assVaxt, blur, renderArgs, render, hereketYoxdur, MAX_BAYT };
