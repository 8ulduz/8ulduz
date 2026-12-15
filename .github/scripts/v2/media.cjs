"use strict";
// Endirmə, kadr, hash, montaj. Səs olduğu kimi qalır: diktor və səs örtüyü yoxdur.
const fs = require("fs"), path = require("path"), crypto = require("crypto");
const { spawnSync } = require("child_process");
const { urlOlur } = require("./menbe.cjs");
const Tel = require("../video-telefon.cjs");
const MAX_BAYT = 40_000_000;
function probe(file, run = spawnSync) {
  const r = run("ffprobe", ["-v", "error", "-show_entries", "format=duration:stream=codec_type,width,height:stream_side_data=rotation:stream_tags=rotate", "-of", "json", file], { encoding: "utf8", timeout: 15000 });
  if (r.status !== 0) return null;
  let j = {};
  try { j = JSON.parse(r.stdout || "{}"); } catch { return null; }
  const v = (j.streams || []).find(s => s.codec_type === "video");
  // Kadr çıxaranda və montajda FFmpeg telefonun döndürmə işarəsini tətbiq edir.
  const bucaq = Number(v?.side_data_list?.find(o => o.rotation != null)?.rotation ?? v?.tags?.rotate);
  const donub = Math.abs(bucaq % 180) === 90;
  return { duration: Number(j.format?.duration) || 0, audio: (j.streams || []).some(s => s.codec_type === "audio"),
    width: Number(donub ? v.height : v?.width) || 0, height: Number(donub ? v.width : v?.height) || 0 };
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
function kadrlar(file, dir, run = spawnSync, montaj = false) {
  fs.mkdirSync(dir, { recursive: true });
  const p = probe(file, run);
  const dur = p?.duration || 1;
  // Qısa giriş loqosu və sondakı kanal lövhəsi ortadakı kadrlarda görünməyə bilər.
  const son = Math.max(0, dur - Math.min(0.3, Math.max(0.08, 0.1 * dur)));
  // İlk və son kadrlar hər iki dəfə, aralıq kadrlar fərqli anlarda yoxlanır.
  const ara = montaj ? [.08,.27,.52,.76] : [.15,.4,.65,.85];
  const anlar = [0,...ara.map(v=>v*dur),son].map(t => Math.min(t, son).toFixed(2));
  const out = [];
  for (const [i, t] of anlar.entries()) {
    const dest = path.join(dir, `k${i}.jpg`);
    // Bəzi axtarışlarda FFmpeg 0 ilə çıxır, amma heç bir kadr yazmır.
    fs.rmSync(dest, { force: true });
    const r = run("ffmpeg", ["-nostdin", "-hide_banner", "-loglevel", "error", "-y", "-filter_threads", "1",
      "-ss", t, "-threads:v", "2", "-i", file, "-frames:v", "1", "-vf", "scale=512:-2", "-threads:v", "1", dest],
      { timeout: 20000, killSignal: "SIGKILL" });
    if (r.status === 0 && fs.existsSync(dest) && fs.statSync(dest).size > 0) out.push(dest);
  }
  return out;
}
function fontTap() {
  for (const p of ["/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf", "/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf"]) if (fs.existsSync(p)) return p;
  return "";
}
const fontDir = path.join(__dirname, "../fonts");
function assVaxt(s) {
  const t = Math.round(Math.max(0, Number(s) || 0) * 100);
  const iki = n => String(Math.floor(n)).padStart(2,"0");
  return Math.floor(t/360000) + ":" + iki(t/6000%60) + ":" + iki(t/100%60) + "." + iki(t%100);
}
const assQac = s => String(s || "").replace(/[{}]/g, "").replace(/\\/g, "/").replace(/\s+/g, " ").trim();
function assYaz(cues, file) {
  const V = require("../video-xeber.cjs");
  const { SABIT, TERCUME, TERCUME_ALT } = V;
  // Tərcümə həmişə blokun üstündədir. Uzun replikanı öz vaxtı daxilində
  // böl, yazıya görə nə başlıq yuxarı qalxsın, nə də kadr kiçilsin.
  const seq = (cues || []).map(c => ({b:Math.max(0,Number(c?.b)), s:Number(c?.s), az:assQac(c?.m)}))
    .filter(c => c.az && Number.isFinite(c.s) && c.s > c.b && c.b < 180)
    .map(c => ({...c,s:Math.min(c.s,180)}));
  const setir = V.tercumeParcala(seq, TERCUME).map(c => {
    const txt = V.wrap(c.az, TERCUME.size, "black", TERCUME.w).join("\\N");
    return "Dialogue: 0," + assVaxt(c.b) + "," + assVaxt(c.s) + ",Default,,0,0,0,," + txt;
  }).join("\n");
  if (!setir) return "";
  const body = `[Script Info]
ScriptType: v4.00+
PlayResX: 1080
PlayResY: 1920
WrapStyle: 2
[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Default,Roboto Black,${TERCUME.size},&H00FFFFFF,&H00FFFFFF,&H00000000,&HFF000000,-1,0,0,0,100,100,0,0,1,${TERCUME.outline},0,2,${SABIT.textX},${1080 - SABIT.right},${1920 - TERCUME_ALT},1
[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
${setir}
`;
  fs.writeFileSync(file, body);
  return file;
}
const qutular = ortuk => (Array.isArray(ortuk) ? ortuk : []).filter(b => Array.isArray(b) && b.length === 4 && b.every(n => Number.isFinite(n) && n >= 0 && n <= 1) && b[2] > 0 && b[3] > 0 && b[0]+b[2] <= 1.000001 && b[1]+b[3] <= 1.000001);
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
function kadrFon(w, h, band, panel, tel) {
  if (tel) {
    const {sx,sy,ox,oy} = tel;
    const kes = sx > 1080 || sy > 1920 ? `,crop=1080:1920:${ox}:${oy}` : "";
    return `scale=${sx}:${sy}:flags=lanczos${kes},setsar=1`;
  }
  const yer = kadrYer(w, h, band, panel);
  if (panel) return `scale=${yer.sx}:${yer.sy}:flags=lanczos,setsar=1,pad=1080:1920:(ow-iw)/2:0:color=0x0b1421`;
  if (!yer) return "scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,setsar=1";
  return `split[fg][bg];[bg]scale=270:480:force_original_aspect_ratio=increase,crop=270:480,boxblur=8:2,scale=1080:1920,eq=brightness=-0.2[bg];[fg]scale=1080:${yer.sy}:flags=lanczos,setsar=1[fg];[bg][fg]overlay=0:${yer.y}[vfit]`;
}
// Mətn və loqo eyni çevirmədən keçsin. Kadr ya ortadan kəsilir, ya da boş sahəyə yerləşir.
function cevirme(w, h, band, panel, tel) {
  const yer = kadrYer(w, h, band, panel);
  const k = w > 0 && h > 0 ? Math.max(1080 / w, 1920 / h) : 0;
  const sx = tel ? tel.sx : yer || !k ? (yer?.sx || 1080) : w * k;
  const sy = tel ? tel.sy : yer ? yer.sy : k ? h * k : 1920;
  const dx = tel ? -tel.ox : (1080 - sx) / 2, dy = tel ? -tel.oy : yer ? yer.y : (1920 - sy) / 2;
  return {sx,sy,dx,dy};
}
function ekranda([x, y, en, hund], w, h, band, panel, tel) {
  const {sx,sy,dx,dy}=cevirme(w,h,band,panel,tel);
  const x0 = Math.max(0, x * sx + dx), y0 = Math.max(0, y * sy + dy);
  const x1 = Math.min(1080, (x + en) * sx + dx), y1 = Math.min(1920, (y + hund) * sy + dy);
  return x1 > x0 && y1 > y0 ? [x0, y0, x1, y1] : null;
}
// 0.1 + 0.2 kimi cəmlərdə tam pikselə düşən sərhədi bir piksel
// sürüşdürmə. Həqiqətən kəsr olan sərhədi yuvarlaqlaşdırmaq olmaz.
const EPS = 4*Number.EPSILON;
function piksel(pay, olcu) {
  const p = pay*olcu, n = Math.round(p);
  return Math.abs(p-n) <= EPS*olcu ? n : p;
}
// Xam kadrı ölçü dəyişmədən təmizlə. Beləcə üfüqi videonun arxa fonuna da
// mənbə loqosu düşmür. Kənarları və geniş zolağı tam qeyri-şəffaf ört,
// içəridəki nişanın yerini qonşu piksellərlə doldur. Tək bulanıqlıqla
// iri və yarımşəffaf yazını oxumaq olurdu.
function menbeFiltri([x,y,en,hund], w, h, yazilar) {
  const sol = Math.floor(piksel(x,w)), sag = Math.ceil(piksel(x+en,w));
  const ust = Math.floor(piksel(y,h)), alt = Math.ceil(piksel(y+hund,h));
  const dx = Math.ceil(w*0.012), dy = Math.ceil(h*0.008);
  let l = Math.max(0,sol-dx), r = Math.min(w,sag+dx);
  let t = Math.max(0,ust-dy), b = Math.min(h,alt+dy);
  // Qonşuluğu pikselə çevirməzdən əvvəl müəyyən et. Ortaq sərhəd
  // pikselin içindən keçirsə, həmin piksel qorunan yazıda qalır.
  for (const [sx,sy,sw,sh] of yazilar) {
    if (sx+sw <= x+EPS) l = Math.max(l,Math.ceil(piksel(sx+sw,w)));
    if (sx >= x+en-EPS) r = Math.min(r,Math.floor(piksel(sx,w)));
    if (sy+sh <= y+EPS) t = Math.max(t,Math.ceil(piksel(sy+sh,h)));
    if (sy >= y+hund-EPS) b = Math.min(b,Math.floor(piksel(sy,h)));
  }
  // FFmpeg drawbox sıfır eni və ya hündürlüyü bütün kadr kimi qəbul edir.
  if (r<=l || b<=t) throw new RangeError("mənbə örtüyü üçün qorunan yazıdan kənar piksel yoxdur");
  const yer = `x=${l}:y=${t}:w=${r-l}:h=${b-t}`;
  if (l < 2 || t < 2 || r > w-2 || b > h-2 || (en >= 0.65 && y >= 0.55))
    return `drawbox=${yer}:color=0x0b1426@1:t=fill`;
  return `delogo=${yer}`;
}
function loqoFiltri(ortuk, w, h, band, panel, yazilar = [], tel, altyazi = "", ortukSon) {
  const gorunen = b => ekranda(b, w, h, band, panel, tel);
  const list = qutular(ortuk).filter(gorunen);
  if (!list.length && !altyazi) return null;
  const vaxt=Number.isFinite(ortukSon) && ortukSon>0 && ortukSon<181 ?
    ":enable='lt(t,"+ortukSon.toFixed(3)+")'" : "";
  const sil = list.map(b => menbeFiltri(b, w || 1080, h || 1920, yazilar)+vaxt);
  if (altyazi) sil.unshift(altyazi);
  const fon = kadrFon(w, h, band, panel, tel);
  let z = `[0:v]${sil.join(",")},${fon}`;
  z = fon.includes("[vfit]") ? z.replace("[vfit]", "[v0]") : z + "[v0]";
  // Yalnız kiçik yamaqlarda kənar izlərini yumşalt. Tam zolaqlar
  // və bir neçə piksel hündürlüyündəki ünvanlar yuxarıda artıq silinib.
  const q = list.filter(b => !vaxt && b[2]*b[3] < 0.1).map(gorunen)
    .map(([l, t, r, b]) => [2*Math.ceil(l/2), 2*Math.ceil(t/2), 2*Math.floor(r/2), 2*Math.floor(b/2)])
    .filter(([l, t, r, b]) => r - l >= 4 && b - t >= 4);
  q.forEach(([x, y, r, b], i) => {
    const en = r - x, hund = b - y, radius = Math.min(18, Math.floor(Math.min(en, hund) / 4));
    // YUV 4:2:0-da rəng kanallarının eni və hündürlüyü yarıdır.
    z += `;[v${i}]split[a${i}][c${i}];[c${i}]crop=${en}:${hund}:${x}:${y},boxblur=${radius}:cr=${Math.floor(radius/2)}[b${i}];[a${i}][b${i}]overlay=${x}:${y}[v${i + 1}]`;
  });
  return { z, son: `v${q.length}` };
}
function blur(ortuk, w, h, band) {
  return loqoFiltri(ortuk, w, h, band, 0, [], Tel.telefon(w,h) && Tel.xerite(w,h))?.z || "";
}
// Sarı gediş xətti: iz, dolan hissə (t/müddət) və nöqtə. Köhnə montajdakı xəttin rəngi və qalınlığı (F5A30A, 6 px).
function gedisVf(dur) {
  const d = Math.max(0.2, Number(dur) || 1);
  const x = 106, y = 1608, w = 774, h = 6;
  const iz = `drawbox=x=${x}:y=${y}:w=${w}:h=${h}:color=white@0.30:t=fill`;
  const dol = `drawbox=x=${x}:y=${y}:w='max(1\\,${w}*t/${d})':h=${h}:color=0xF5A30A@1:t=fill`;
  return { iz, dol, x, y, w, h, d };
}
function renderArgs({ file, out, subs = "", ortuk = [], ortukSon, yazilar = [], danisiq = [], trim = 0, font = "", duration = 0, width = 0, height = 0, band = 0, panel = 0, maxBytes = 0, drawBar = true, subMargin = 160 }) {
  const nitq = qutular(danisiq);
  const tel = Tel.telefon(width,height) && Tel.xerite(width,height,nitq);
  if (tel) panel = 0;
  const altyazi = Tel.altyaziSil(nitq,width,height,yazilar);
  const filtr = loqoFiltri(ortuk, width, height, band, panel, yazilar, tel, altyazi, ortukSon);
  const extra = [];
  const gedis = drawBar && duration > 0 ? gedisVf(duration) : null;
  if (gedis) extra.push(gedis.iz, gedis.dol);
  if (font) extra.push(`drawtext=fontfile=${filterYol(font)}:text='8ulduz.az':fontsize=42:fontcolor=white:borderw=2:bordercolor=black@0.6:x=40:y=48:enable='lt(t,3)'`);
  if (subs) {
    const margin = Math.max(1920 - require("../video-xeber.cjs").TERCUME_ALT, subMargin);
    extra.push("subtitles=" + filterYol(subs) + ":charenc=UTF-8:fontsdir=" + filterYol(fontDir) + ":force_style=MarginV=" + margin);
  }
  const args = ["-nostdin", "-hide_banner", "-loglevel", "error", "-y", "-filter_complex_threads", "1", "-threads:v", "2", "-i", file];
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
    const vf = [kadrFon(width, height, band, panel, tel), ...extra];
    args.push("-vf", vf.join(","), "-map", "0:v:0");
  }
  // Tək video girişi. Səs orijinal axındır (0:a). Diktor yoxdur, səs silinmir, saxta səssizlik əlavə olunmur.
  args.push("-map", "0:a:0?", "-c:v", "libx264", "-threads:v", "2", "-preset", "veryfast", "-pix_fmt", "yuv420p", "-r", "30");
  const san = trim > 0 ? Math.min(180, trim, duration || trim) : duration;
  if (maxBytes > 0 && Number.isFinite(maxBytes) && san > 0 && Number.isFinite(san)) {
    // Eyni kodlaşmada Telegram üçün 128 kbit/s səs, iki saniyəlik VBV buferi və 5% ehtiyat.
    const kbps = Math.max(512, Math.min(12000, Math.floor((maxBytes * 8 * 0.95 / 1000 - 128 * san) / (san + 2))));
    args.push("-maxrate", `${kbps}k`, "-bufsize", `${2 * kbps}k`);
  }
  args.push("-c:a", "aac", "-b:a", "128k", "-movflags", "+faststart", "-metadata", "comment=8ulduz.az", out);
  return args;
}
// Telefon kadrında danışıq tərcüməsi üçün əvvəlcə aşağıdakı adi yeri
// sına. Əsas obyekt və ya səhnə yazısı ora düşürsə, yuxarıda ona
// ən yaxın boş yeri seç. Yalnız şəffaf mətnin mövqeyi dəyişir.
function tercumeYeri(son, hund, saheler, sabit) {
  const ara=24, yuxari=192;
  let alt=son;
  for (const [x,y,r,b] of saheler.filter(Boolean).sort((a,b)=>b[1]-a[1])) {
    if (r <= sabit.textX || x >= sabit.right || y >= alt+ara || b <= alt-hund-ara) continue;
    alt=Math.floor(y)-ara;
  }
  return alt-hund >= yuxari ? alt : son;
}
function altBlok(title, duration, dest, { width, height, yazilar = [], danisiq = [], obyektler = [], subs }) {
  const V = require("../video-xeber.cjs");
  const { SABIT } = V;
  const head = V.sabitBasliq(title);
  if (!head) return null;
  const p = { footage:true, head, sabitBlok:SABIT, tur:"xeber", tercumeVaxt:Boolean(subs) };
  const fade = V.blok(p).fadeTop;
  // Tərcüməni brenddən yuxarı saxla. Mövcud altyazı ilə yer bölüşmür.
  let subBottom = V.TERCUME_ALT;
  let subHeight = 0;
  if (subs && fs.existsSync(subs)) {
    const setirler = fs.readFileSync(subs, "utf8").split(/\r?\n/).filter(s => s.startsWith("Dialogue:"));
    const n = Math.max(1, ...setirler.map(s => s.split("\\N").length));
    subHeight = n * 64;
  }
  // Tərcümənin arxasında əsas kadr görünür. Yalnız mənbənin öz
  // yazısı ilə toqquşma olduqda onun üçün ayrıca sahə ayır.
  if (subHeight && Tel.telefon(width,height)) {
    const nitq = qutular(danisiq), tel = Tel.xerite(width,height,nitq);
    const sahə = [...qutular(obyektler),...qutular(yazilar)].map(b=>ekranda(b,width,height,0,0,tel));
    subBottom = tercumeYeri(subBottom,subHeight,sahə,SABIT);
  }
  const normal = fade - 8;
  const ust = subHeight ? subBottom - subHeight - 24 : normal;
  // Telefon kadrı həmişə ekranı doldurur. Yazıya görə panel
  // yalnız başqa nisbətli videolarda seçilə bilər.
  const telefon = Tel.telefon(width,height);
  const yer = kadrYer(width,height,normal);
  const toxunur = !telefon && yazilar.some(b => {
    const q = ekranda(b,width,height,normal);
    return !q || q[3] > ust || (!yer && (q[0] <= 0 || q[2] >= 1080));
  });
  const band = toxunur ? ust : normal;
  const panel = (yer ? yer.sy > band : toxunur) ? band : 0;
  const d = Math.max(0.5, Number(duration) || 1);
  const tl = { duration: d, head: [0, 0.35], lead: 0.35, chunks: [], outro: [d, d], cumle: 0, voiceCut: null };
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.writeFileSync(dest, V.ass(p, tl));
  const b = V.blok(p);
  return { ass: dest, logoY: b.logoY, band, panel, subMargin: 1920 - subBottom, logo: path.join(path.resolve(__dirname, "../../.."), V.LOGO.file), logoH: V.LF.logoH, textX: SABIT.textX, fonts: fs.existsSync(fontDir) ? fontDir : "" };
}
function render(o, run = spawnSync) {
  if (!String(o.title || "").trim()) return { ok:false, sebeb:"8ulduz.az başlığı yoxdur" };
  const olcu = o.file && fs.existsSync(o.file) ? probe(o.file, run) : null;
  const width = o.width || olcu?.width || 0, height = o.height || olcu?.height || 0;
  let duration = Number(o.duration) || Number(olcu?.duration) || 0;
  if (o.trim > 0) duration = Math.min(duration || Number(o.trim), Number(o.trim));
  const alt = o.title && duration > 0 ? altBlok(o.title, duration, path.join(path.dirname(o.out || "."), "alt.ass"), { ...o, width, height }) : null;
  if (!alt || !fs.existsSync(alt.logo)) return { ok:false, sebeb:"8ulduz.az aşağı bloku hazır deyil" };
  if ([o.ortuk,o.danisiq].some(a=>a?.length && (!width || !height || qutular(a).length !== a.length)))
    return { ok:false, sebeb:"mənbə örtüyünün ölçüsü məlum deyil" };
  let args;
  try {
    args = renderArgs({ ...o, font:"", duration, drawBar:false, width, height, band:alt.band, panel:alt.panel, subMargin:alt.subMargin });
  } catch (e) {
    if (e instanceof RangeError) return {ok:false,sebeb:e.message};
    throw e;
  }
  // Bütün yollar bir qrafikdə bitir. FFmpeg yalnız başlıq və loqo əlavə
  // olunmuş çıxışı xəritələyir. Yazısız ehtiyat montaj yaradılmır.
  // PNG bir dəfə açılır. Onu overlay saxlayır, müddəti əsas video müəyyən edir.
  args.splice(args.indexOf("-i") + 2, 0, "-threads:v", "1", "-i", alt.logo);
  const vi = args.indexOf("-vf"), fi = args.indexOf("-filter_complex"), mi = args.indexOf("-map");
  const chain = vi >= 0 ? "[0:v]" + args[vi+1] + "," : args[fi+1] + ";" + args[mi+1];
  const fonts = alt.fonts ? ":fontsdir=" + filterYol(alt.fonts) : "";
  // 30 kadr/s həddini böyütmə və yazılardan əvvəl tətbiq et. Tam kadrı hər dəfə
  // RGB-yə və geri çevirmək əvəzinə yalnız loqonu alfa kanallı YUV-a çevir.
  const graph = chain.replace(/^\[0:v\]/, "[0:v]fps=30:eof_action=pass,") +
    "setsar=1,ass=" + filterYol(alt.ass) + ":shaping=simple" + fonts + "[t];" +
    "[1:v]scale=-1:" + alt.logoH + ":flags=lanczos,format=yuva420p[lg];" +
    "[t][lg]overlay=" + alt.textX + ":" + alt.logoY + ":format=yuv420:eof_action=repeat:repeatlast=1[branded]";
  args.splice(vi >= 0 ? vi : fi, 2, "-filter_complex", graph);
  args[mi+1] = "[branded]";
  const r = run("ffmpeg", args, { timeout: 120000, killSignal: "SIGKILL" });
  const hazir = r.status === 0 && fs.existsSync(o.out) && fs.statSync(o.out).size > 0;
  if (!hazir) {
    const xeta = String(r.stderr || r.error || r.signal || "").replace(/\s+/g, " ").trim().slice(0, 160);
    return { ok: false, sebeb: `aşağı blok alınmadı (${r.status ?? r.signal ?? "?"}${xeta ? `: ${xeta}` : ""})` };
  }
  const tel = Tel.telefon(width,height) && Tel.xerite(width,height,qutular(o.danisiq));
  return { ok: true, args, cevirme:cevirme(width,height,alt.band,alt.panel,tel) };
}
function hereketYoxdur(yollar) {
  if (!Array.isArray(yollar) || yollar.length < 2) return false;
  const h = yollar.map(p => { try { return crypto.createHash("sha256").update(fs.readFileSync(p)).digest("hex"); } catch { return ""; } }).filter(Boolean);
  return new Set(h).size < 2;
}
module.exports = { probe, hash, endir, kadrlar, fontTap, assYaz, assVaxt, blur, renderArgs, render, hereketYoxdur, MAX_BAYT };
