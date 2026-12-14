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
const KADR_ALT = 1320;
function kadrSigir(w, h) { return w > 0 && h > 0 && w / h >= 0.9; }
function kadrYer(w, h, band) {
  if (!kadrSigir(w, h)) return null;
  const sy = Math.max(2, 2 * Math.round(1080 * h / w / 2));
  const alt = Number(band) > 200 ? Number(band) : KADR_ALT;
  const y = sy <= alt ? alt - sy : 0;
  return { sy, y };
}
function kadrFon(w, h, band) {
  const yer = kadrYer(w, h, band);
  if (!yer) return "scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,setsar=1";
  return `split[fg][bg];[bg]scale=270:480:force_original_aspect_ratio=increase,crop=270:480,boxblur=8:2,scale=1080:1920,eq=brightness=-0.2[bg];[fg]scale=1080:${yer.sy}:flags=lanczos,setsar=1[fg];[bg][fg]overlay=0:${yer.y}[vfit]`;
}
// Qutu: [x,y,w,h] 0..1. Yad loqo bulanıqlaşır, kəsilmir.
function blur(ortuk, w, h, band) {
  const q = qutular(ortuk);
  if (!q.length) return "";
  const fon = kadrFon(w, h, band);
  let z = fon.includes("[vfit]") ? `[0:v]${fon}` : `[0:v]${fon}[v0]`;
  if (fon.includes("[vfit]")) z = z.replace("[vfit]", "[v0]");
  q.forEach((b, i) => {
    const x = Math.round(b[0] * 1080), y = Math.round(b[1] * 1920), w = Math.max(2, Math.round(b[2] * 1080)), h = Math.max(2, Math.round(b[3] * 1920));
    z += `;[v${i}]split[a${i}][c${i}];[c${i}]crop=${w}:${h}:${x}:${y},boxblur=18[b${i}];[a${i}][b${i}]overlay=${x}:${y}[v${i + 1}]`;
  });
  return z;
}
// Sarı gediş xətti: iz, dolan hissə (t/müddət) və nöqtə. Köhnə montajdakı xəttin rəngi və qalınlığı (F5A30A, 6 px).
function gedisVf(dur) {
  const d = Math.max(0.2, Number(dur) || 1);
  const x = 106, y = 1608, w = 774, h = 6;
  const iz = `drawbox=x=${x}:y=${y}:w=${w}:h=${h}:color=white@0.30:t=fill`;
  const dol = `drawbox=x=${x}:y=${y}:w='max(1\\,${w}*t/${d})':h=${h}:color=0xF5A30A@1:t=fill`;
  return { iz, dol, x, y, w, h, d };
}
function renderArgs({ file, out, subs = "", ortuk = [], trim = 0, font = "", duration = 0, width = 0, height = 0, band = 0 }) {
  const q = qutular(ortuk);
  const extra = [];
  const gedis = duration > 0 ? gedisVf(duration) : null;
  if (gedis) extra.push(gedis.iz, gedis.dol);
  if (font) extra.push(`drawtext=fontfile=${filterYol(font)}:text='8ulduz.az':fontsize=42:fontcolor=white:borderw=2:bordercolor=black@0.6:x=40:y=48:enable='lt(t,3)'`);
  if (subs) extra.push(`subtitles=${filterYol(subs)}:charenc=UTF-8`);
  const args = ["-nostdin", "-hide_banner", "-loglevel", "error", "-y", "-i", file];
  if (trim > 0) args.push("-t", String(Math.min(180, trim)));
  if (q.length) {
    let z = blur(q, width, height, band);
    const son = `v${q.length}`;
    if (extra.length) z += `;[${son}]${extra.join(",")}[vout]`;
    args.push("-filter_complex", z, "-map", extra.length ? "[vout]" : `[${son}]`);
  } else if (kadrSigir(width, height)) {
    const z = `[0:v]${kadrFon(width, height, band).replace("[vfit]", extra.length ? "[vpre]" : "[v0]")}`;
    if (extra.length) args.push("-filter_complex", `${z};[vpre]${extra.join(",")}[vout]`, "-map", "[vout]");
    else args.push("-filter_complex", z, "-map", "[v0]");
  } else {
    const vf = ["scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,setsar=1", ...extra];
    args.push("-vf", vf.join(","), "-map", "0:v:0");
  }
  // Tək video girişi. Səs orijinal axındır (0:a). Diktor yoxdur, səs silinmir, saxta səssizlik əlavə olunmur.
  args.push("-map", "0:a:0?", "-c:v", "libx264", "-preset", "veryfast", "-pix_fmt", "yuv420p", "-r", "30", "-c:a", "aac", "-b:a", "128k", "-movflags", "+faststart", "-metadata", "comment=8ulduz.az", out);
  return args;
}
// Köhnə montajın aşağı bloku (loqo, XƏBƏR nişanı, başlıq, gediş xətti). Xəttin dolması video-xeber.cjs-dədir.
function altBlok(title, duration, dest) {
  let V;
  try { V = require("../video-xeber.cjs"); } catch { return null; }
  let p;
  try { p = V.prepare({ title, text: title, category: "xeber", bolme: "Xəbər" }, { footage: true }); } catch { return null; }
  const d = Math.max(0.5, Number(duration) || 1);
  const tl = { duration: d, head: [0, 0.35], lead: 0.35, chunks: [], outro: [d, d], cumle: 0, voiceCut: null };
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.writeFileSync(dest, V.ass(p, tl));
  const b = V.blok(p);
  const fonts = path.join(__dirname, "../fonts");
  return { ass: dest, logoY: b.logoY, lineTop: b.lineTop, fadeTop: b.fadeTop, logo: path.join(path.resolve(__dirname, "../../.."), V.LOGO.file), logoH: V.LF.logoH, textX: V.LF.textX, fonts: fs.existsSync(fonts) ? fonts : "" };
}
function render(o, run = spawnSync) {
  let duration = Number(o.duration) || 0;
  if (!(duration > 0) && o.file && fs.existsSync(o.file)) {
    const info = probe(o.file, run);
    duration = Number(info?.duration) || 0;
  }
  if (o.trim > 0) duration = Math.min(duration || Number(o.trim), Number(o.trim));
  const alt = o.title && duration > 0 ? altBlok(o.title, duration, path.join(path.dirname(o.out || "."), "alt.ass")) : null;
  const altVar = Boolean(alt && fs.existsSync(alt.logo));
  const olcu = o.file && fs.existsSync(o.file) ? probe(o.file, run) : null;
  const args = renderArgs({ ...o, font: altVar ? "" : o.font, duration: 0, width: o.width || olcu?.width || 0, height: o.height || olcu?.height || 0, band: alt?.fadeTop ? Math.max(0, alt.fadeTop - 8) : 0 });
  if (altVar) {
    const at = args.indexOf("-i") + 2;
    args.splice(at, 0, "-loop", "1", "-i", alt.logo);
    const fonts = alt.fonts ? `:fontsdir=${filterYol(alt.fonts)}` : "";
    const ass = `ass=${filterYol(alt.ass)}:shaping=simple${fonts}`;
    const logo = `[1:v]scale=-1:${alt.logoH}:flags=lanczos,format=rgba[lg]`;
    const qoy = chain => `${chain},${ass}[t];${logo};[t][lg]overlay=${alt.textX}:${Math.round(alt.logoY)}:format=auto:shortest=1[vout]`;
    const vi = args.indexOf("-vf");
    const fi = args.indexOf("-filter_complex");
    if (vi >= 0) {
      args.splice(vi, 2, "-filter_complex", `[0:v]${qoy(args[vi + 1])}`);
      for (let i = 0; i < args.length; i++) if (args[i] === "-map" && args[i + 1] === "0:v:0") args[i + 1] = "[vout]";
    } else if (fi >= 0) {
      const m = args[fi + 1].match(/\[(v\d+|vout)\]$/);
      if (m) {
        args[fi + 1] = args[fi + 1].replace(new RegExp(`\\[${m[1]}\\]$`), "[vpre]") + `;[vpre]${ass}[t];${logo};[t][lg]overlay=${alt.textX}:${Math.round(alt.logoY)}:format=auto:shortest=1[vout]`;
        for (let i = 0; i < args.length; i++) if (args[i] === "-map" && args[i + 1] === `[${m[1]}]`) args[i + 1] = "[vout]";
      }
    }
  } else if (duration > 0) {
    const g = gedisVf(duration);
    const at = args.indexOf("-i") + 2;
    args.splice(at, 0, "-f", "lavfi", "-i", `color=c=0xF5A30A:s=16x16:r=30:d=${g.d},format=rgba,geq=r='r(X,Y)':g='g(X,Y)':b='b(X,Y)':a='if(lte(hypot(X-7.5,Y-7.5),8),255,0)'`);
    const knob = `[1:v]overlay=x='${g.x}+${g.w}*t/${g.d}-8':y=${g.y - 5}:eval=frame:shortest=1`;
    const vi = args.indexOf("-vf");
    const fi = args.indexOf("-filter_complex");
    if (vi >= 0) {
      const chain = `${args[vi + 1]},${g.iz},${g.dol}`;
      args.splice(vi, 2, "-filter_complex", `[0:v]${chain}[vbar];[vbar]${knob}[vout]`);
      for (let i = 0; i < args.length; i++) if (args[i] === "-map" && args[i + 1] === "0:v:0") args[i + 1] = "[vout]";
    } else if (fi >= 0) {
      const m = args[fi + 1].match(/\[(v\d+|vout)\]$/);
      const son = m ? m[1] : "vout";
      args[fi + 1] = args[fi + 1].replace(new RegExp(`\\[${son}\\]$`), "[vbar]") + `;[vbar]${g.iz},${g.dol}[vdol];[vdol]${knob}[vout]`;
      for (let i = 0; i < args.length; i++) if (args[i] === "-map" && (args[i + 1] === `[${son}]` || args[i + 1] === "0:v:0")) args[i + 1] = "[vout]";
    }
  }
  const r = run("ffmpeg", args, { timeout: 120000 });
  const hazir = r.status === 0 && fs.existsSync(o.out) && fs.statSync(o.out).size > 0;
  if (!hazir && altVar) {
    const xeta = String(r.stderr || r.error || r.signal || "").replace(/\s+/g, " ").trim().slice(0, 160);
    return { ok: false, sebeb: `aşağı blok alınmadı (${r.status ?? r.signal ?? "?"}${xeta ? `: ${xeta}` : ""})` };
  }
  if (!hazir) {
    const xeta = String(r.stderr || r.error || r.signal || "").replace(/\s+/g, " ").trim().slice(0, 160);
    return { ok: false, sebeb: `montaj alınmadı (${r.status ?? r.signal ?? "?"}${xeta ? `: ${xeta}` : ""})` };
  }
  return { ok: true, args };
}
function hereketYoxdur(yollar) {
  if (!Array.isArray(yollar) || yollar.length < 2) return false;
  const h = yollar.map(p => { try { return crypto.createHash("sha256").update(fs.readFileSync(p)).digest("hex"); } catch { return ""; } }).filter(Boolean);
  return new Set(h).size < 2;
}
module.exports = { probe, hash, endir, kadrlar, fontTap, assYaz, assVaxt, blur, renderArgs, render, hereketYoxdur, MAX_BAYT };
