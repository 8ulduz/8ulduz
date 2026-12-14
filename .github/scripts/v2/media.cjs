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
    `Dialogue: 0,${assVaxt(c.b)},${assVaxt(c.s)},Default,,0,0,0,,${assQac(c.m)}`).join("\n");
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
const filterYol = p => String(p).replace(/\\/g, "/").replace(/:/g, "\\\\:").replace(/'/g, "\\'");
const KADR_ALT = 1320;
function kadrSigir(w, h) { return w > 0 && h > 0 && w / h >= 0.9; }
function kadrYer(w, h, band, panel) {
  if (panel) {
    const k = Math.min(1080 / (w || 1080), panel / (h || 1920));
    return { sx: 2 * Math.floor((w || 1080) * k / 2), sy: 2 * Math.floor((h || 1920) * k / 2), y: 0 };
  }
  if (!kadrSigir(w, h)) return null;
  const sy = Math.max(2, 2 * Math.round(1080 * h / w / 2));
  const alt = Number(band) > 200 ? Number(band) : KADR_ALT;
  const y = sy <= alt ? alt - sy : 0;
  return { sy, y };
}
function kadrFon(w, h, band, panel) {
  const yer = kadrYer(w, h, band, panel);
  if (panel) return `scale=${yer.sx}:${yer.sy}:flags=lanczos,setsar=1,pad=1080:1920:(ow-iw)/2:0:color=0x0b1421`;
  if (!yer) return "scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,setsar=1";
  return `split[fg][bg];[bg]scale=270:480:force_original_aspect_ratio=increase,crop=270:480,boxblur=8:2,scale=1080:1920,eq=brightness=-0.2[bg];[fg]scale=1080:${yer.sy}:flags=lanczos,setsar=1[fg];[bg][fg]overlay=0:${yer.y}[vfit]`;
}
// Mətn və loqo eyni çevirmədən keçsin. Kadr ya ortadan kəsilir, ya da boş sahəyə yerləşir.
function ekranda([x, y, en, hund], w, h, band, panel) {
  const yer = kadrYer(w, h, band, panel);
  const k = w > 0 && h > 0 ? Math.max(1080 / w, 1920 / h) : 0;
  const sx = yer || !k ? (yer?.sx || 1080) : w * k, sy = yer ? yer.sy : k ? h * k : 1920;
  const dx = (1080 - sx) / 2, dy = yer ? yer.y : (1920 - sy) / 2;
  const x0 = Math.max(0, x * sx + dx), y0 = Math.max(0, y * sy + dy);
  const x1 = Math.min(1080, (x + en) * sx + dx), y1 = Math.min(1920, (y + hund) * sy + dy);
  return x1 > x0 && y1 > y0 ? [x0, y0, x1, y1] : null;
}
function loqoFiltri(ortuk, w, h, band, panel) {
  const q = qutular(ortuk).map(b => ekranda(b, w, h, band, panel)).filter(Boolean)
    .map(([l, t, r, b]) => [2*Math.ceil(l/2), 2*Math.ceil(t/2), 2*Math.floor(r/2), 2*Math.floor(b/2)])
    .filter(([l, t, r, b]) => r - l >= 4 && b - t >= 4);
  if (!q.length) return null;
  const fon = kadrFon(w, h, band, panel);
  let z = fon.includes("[vfit]") ? `[0:v]${fon}` : `[0:v]${fon}[v0]`;
  if (fon.includes("[vfit]")) z = z.replace("[vfit]", "[v0]");
  q.forEach(([x, y, r, b], i) => {
    const en = r - x, hund = b - y, radius = Math.min(18, Math.floor(Math.min(en, hund) / 4));
    z += `;[v${i}]split[a${i}][c${i}];[c${i}]crop=${en}:${hund}:${x}:${y},boxblur=${radius}[b${i}];[a${i}][b${i}]overlay=${x}:${y}[v${i + 1}]`;
  });
  return { z, son: `v${q.length}` };
}
function blur(ortuk, w, h, band) {
  return loqoFiltri(ortuk, w, h, band)?.z || "";
}
// Sarı gediş xətti: iz, dolan hissə (t/müddət) və nöqtə. Köhnə montajdakı xəttin rəngi və qalınlığı (F5A30A, 6 px).
function gedisVf(dur) {
  const d = Math.max(0.2, Number(dur) || 1);
  const x = 106, y = 1608, w = 774, h = 6;
  const iz = `drawbox=x=${x}:y=${y}:w=${w}:h=${h}:color=white@0.30:t=fill`;
  const dol = `drawbox=x=${x}:y=${y}:w='max(1\\,${w}*t/${d})':h=${h}:color=0xF5A30A@1:t=fill`;
  return { iz, dol, x, y, w, h, d };
}
function renderArgs({ file, out, subs = "", ortuk = [], trim = 0, font = "", duration = 0, width = 0, height = 0, band = 0, panel = 0, maxBytes = 0, drawBar = true, subMargin = 160 }) {
  const filtr = loqoFiltri(ortuk, width, height, band, panel);
  const extra = [];
  const gedis = drawBar && duration > 0 ? gedisVf(duration) : null;
  if (gedis) extra.push(gedis.iz, gedis.dol);
  if (font) extra.push(`drawtext=fontfile=${filterYol(font)}:text='8ulduz.az':fontsize=42:fontcolor=white:borderw=2:bordercolor=black@0.6:x=40:y=48:enable='lt(t,3)'`);
  if (subs) extra.push(`subtitles=${filterYol(subs)}:charenc=UTF-8${subMargin > 160 ? ":force_style=MarginV=" + subMargin : ""}`);
  const args = ["-nostdin", "-hide_banner", "-loglevel", "error", "-y", "-i", file];
  if (trim > 0) args.push("-t", String(Math.min(180, trim)));
  if (filtr) {
    let { z, son } = filtr;
    if (extra.length) z += `;[${son}]${extra.join(",")}[vout]`;
    args.push("-filter_complex", z, "-map", extra.length ? "[vout]" : `[${son}]`);
  } else if (!panel && kadrSigir(width, height)) {
    const z = `[0:v]${kadrFon(width, height, band).replace("[vfit]", extra.length ? "[vpre]" : "[v0]")}`;
    if (extra.length) args.push("-filter_complex", `${z};[vpre]${extra.join(",")}[vout]`, "-map", "[vout]");
    else args.push("-filter_complex", z, "-map", "[v0]");
  } else {
    const vf = [kadrFon(width, height, band, panel), ...extra];
    args.push("-vf", vf.join(","), "-map", "0:v:0");
  }
  // Tək video girişi. Səs orijinal axındır (0:a). Diktor yoxdur, səs silinmir, saxta səssizlik əlavə olunmur.
  args.push("-map", "0:a:0?", "-c:v", "libx264", "-preset", "veryfast", "-pix_fmt", "yuv420p", "-r", "30");
  const san = trim > 0 ? Math.min(180, trim, duration || trim) : duration;
  if (maxBytes > 0 && Number.isFinite(maxBytes) && san > 0 && Number.isFinite(san)) {
    // Eyni kodlaşmada Telegram üçün 128 kbit/s səs, iki saniyəlik VBV buferi və 5% ehtiyat.
    const kbps = Math.max(512, Math.min(12000, Math.floor((maxBytes * 8 * 0.95 / 1000 - 128 * san) / (san + 2))));
    args.push("-maxrate", `${kbps}k`, "-bufsize", `${2 * kbps}k`);
  }
  args.push("-c:a", "aac", "-b:a", "128k", "-movflags", "+faststart", "-metadata", "comment=8ulduz.az", out);
  return args;
}
// Loqo, nişan, başlıq və gediş xətti birlikdə yerini dəyişir.
function altBlok(title, duration, dest, { width, height, yazilar = [], subs }) {
  let V;
  try { V = require("../video-xeber.cjs"); } catch { return null; }
  let p;
  try { p = V.prepare({ title, text: title, category: "xeber", bolme: "Xəbər" }, { footage: true }); } catch { return null; }
  const band = Math.max(0, V.blok(p).fadeTop - 8);
  const bands = yazilar.map(b => ekranda(b, width, height, band)).filter(Boolean)
    .map(([, y, , end]) => [Math.floor(y), Math.ceil(end)]);
  // assYaz-dakı tərcümələr də qorunur. 160 px alt boşluq, sətirə 64 px.
  let subHeight = 0, subBottom = 1760;
  if (subs && fs.existsSync(subs)) {
    const setirler = fs.readFileSync(subs, "utf8").split(/\r?\n/).filter(s => s.startsWith("Dialogue:"));
    const n = Math.max(1, ...setirler.map(s => V.wrap(s.split(",").slice(9).join(","), 52, "bold", 800).length));
    subHeight = n * 64;
    // Əvvəl tərcüməni mövcud altyazıdan yuxarı çək, sonra başlığa yer seç.
    for (const [top, bottom] of bands.slice().sort((a, b) => b[0] - a[0])) {
      if (top < subBottom + 24 && bottom > subBottom - subHeight - 24) subBottom = top - 24;
    }
  }
  const tercume = () => subHeight ? [[subBottom - subHeight, subBottom + 10]] : [];
  let panel = 0;
  if (bands.length || subHeight) {
    const plan = subBottom - subHeight >= 120 && V.uygunBlok(p, [...bands, ...tercume()]);
    if (plan && plan.y != null) p.tamNitq = plan;
    else {
      // Heç yerdə başlıq üçün boşluq yoxdursa ayrıca zolaq ayır. Kadrı kəsmə və vaxtı dəyişmə.
      p.head.size = Math.min(48, p.head.size);
      subBottom = 1760;
      p.tamNitq = V.uygunBlok(p, tercume());
      panel = V.blok(p).lineTop - 12;
      p.tamNitq.top = panel;
    }
  }
  const d = Math.max(0.5, Number(duration) || 1);
  const tl = { duration: d, head: [0, 0.35], lead: 0.35, chunks: [], outro: [d, d], cumle: 0, voiceCut: null };
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.writeFileSync(dest, V.ass(p, tl));
  const b = V.blok(p);
  const fonts = path.join(__dirname, "../fonts");
  return { ass: dest, logoY: b.logoY, band, panel, subMargin: 1920 - subBottom, logo: path.join(path.resolve(__dirname, "../../.."), V.LOGO.file), logoH: V.LF.logoH, textX: V.LF.textX, fonts: fs.existsSync(fonts) ? fonts : "" };
}
function render(o, run = spawnSync) {
  const olcu = o.file && fs.existsSync(o.file) ? probe(o.file, run) : null;
  const width = o.width || olcu?.width || 0, height = o.height || olcu?.height || 0;
  let duration = Number(o.duration) || Number(olcu?.duration) || 0;
  if (o.trim > 0) duration = Math.min(duration || Number(o.trim), Number(o.trim));
  const alt = o.title && duration > 0 ? altBlok(o.title, duration, path.join(path.dirname(o.out || "."), "alt.ass"), { ...o, width, height }) : null;
  const altVar = Boolean(alt && fs.existsSync(alt.logo));
  const args = renderArgs({ ...o, font: altVar ? "" : o.font, duration, drawBar: false, width, height, band: alt?.band, panel: alt?.panel, subMargin: alt?.subMargin });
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
