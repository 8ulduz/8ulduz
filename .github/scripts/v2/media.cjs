"use strict";
// Endirmə, kadr, hash, montaj. Videonun səsi həmişə orijinaldır, tərcümə yazı ilə verilir.
const fs = require("fs"), path = require("path"), crypto = require("crypto");
const { spawnSync } = require("child_process");
const { urlOlur } = require("./menbe.cjs");
const Q = require("./qayda.cjs");
const Tel = require("../video-telefon.cjs"), Z = require("./zolaq.cjs");
const MAX_BAYT = 40_000_000;
const TAMASA_BAYT = 96 * 1024 * 1024;
// Montaj maşınında 4 nüvə var. Kodlama 2 sapla qalanda xəbər vaxtında çatmırdı.
const sap = () => Math.max(2, Math.min(4, require("node:os").cpus().length || 2));
function probe(file, run = spawnSync) {
  const r = run("ffprobe", ["-v", "error", "-show_entries", "format=duration:stream=codec_type,width,height,avg_frame_rate:stream_side_data=rotation:stream_tags=rotate", "-of", "json", file], { encoding: "utf8", timeout: 15000 });
  if (r.status !== 0) return null;
  let j = {};
  try { j = JSON.parse(r.stdout || "{}"); } catch { return null; }
  const v = (j.streams || []).find(s => s.codec_type === "video");
  // Kadr çıxaranda və montajda FFmpeg telefonun döndürmə işarəsini tətbiq edir.
  const bucaq = Number(v?.side_data_list?.find(o => o.rotation != null)?.rotation ?? v?.tags?.rotate);
  const donub = Math.abs(bucaq % 180) === 90;
  const [n,d] = String(v?.avg_frame_rate).split("/").map(Number);
  return { duration: Number(j.format?.duration) || 0, audio: (j.streams || []).some(s => s.codec_type === "audio"),
    ...(n/d >= 23.95 && n/d <= 25.01 ? {fps:25} : {}),
    width: Number(donub ? v.height : v?.width) || 0, height: Number(donub ? v.width : v?.height) || 0 };
}
function hash(file) {
  const h = crypto.createHash("sha256");
  // İri TV faylını ikinci dəfə bütöv yaddaşa köçürmə.
  const fd=fs.openSync(file,"r");
  try {
    const buf=Buffer.allocUnsafe(1024*1024);
    let n;
    while ((n=fs.readSync(fd,buf,0,buf.length,null))>0) h.update(buf.subarray(0,n));
  } finally { fs.closeSync(fd); }
  return h.digest("hex");
}
const sebekedeFasile = new Set(["ECONNRESET","ETIMEDOUT","EAI_AGAIN","UND_ERR_SOCKET",
  "UND_ERR_CONNECT_TIMEOUT","UND_ERR_HEADERS_TIMEOUT","UND_ERR_BODY_TIMEOUT"]);
async function endir(url, dest, f = globalThis.fetch, x, xeber = false, {tamasaArxivi = false} = {}) {
  // Bu seçim yalnız arxiv işçisinin yoxladığı Telegram səhnəsi üçündür.
  // Mənbənin verdiyi məlumat və ya adi xəbər ona icazə verə bilməz.
  const arxiv = tamasaArxivi === true;
  if (!urlOlur(url,x) || (arxiv && (x || xeber || !require("../video-kanal.cjs").TG_FAYL.test(url))))
    return { ok: false, sebeb: "video ünvanı tanınmır" };
  // Eyni xəbər faylını oxuyarkən qısa kəsinti üçün bir əlavə GET.
  // Ümumi hədd hər iki cəhdə birlikdə aiddir. Ehtiyat mənbəyə
  // və montaja vaxt qalsın deyə ikinci oxunuş ən çox 6 saniyə çəkir.
  // Baku TV-nin 289 saniyəlik 1080p orijinalı 612 MB idi. Yalnız
  // təsdiqli pleyerin əsas faylına, vaxt çatanda əlavə müddət verilir.
  const yasMs=Date.now()-Math.min(Date.parse(x?.publishedAt),x?._derc ?? Infinity);
  const boyukTv=xeber && x?.nov==="rss" && x.source==="Baku TV" && !x.sahib && !x._capraz &&
    !x.kino && !x.tesdiqli && !x.proqnoz && x._yerli!==false && Q.tezePenceresinde(yasMs) &&
    Q.montajQal(yasMs)>=240000 && /^https:\/\/cdn\.baku\.tv\/videos\/[a-f0-9]{32}\.mp4$/.test(url);
  const son = AbortSignal.timeout(boyukTv ? 90000 : 40000);
  for (let i=0;;i++) {
    const signal = i ? AbortSignal.any([son,AbortSignal.timeout(6000)]) : son;
    const r = await f(url, { headers: { "user-agent": "Mozilla/5.0 (compatible; 8ulduz-bot; +https://8ulduz.az/)" }, signal, redirect: arxiv || ["rss","fb"].includes(x?.nov) ? "error" : "follow" }).catch(e => ({ err: e }));
    let err=r?.err, sebeb;
    if (r?.ok) {
      const axin = (arxiv || xeber && !x?.sahib) && r.body?.[Symbol.asyncIterator];
      // Yalnız təsdiqli xəbər saytının axını, yönləndirməsiz və eyni müddət daxilində.
      const sayt=!!axin && xeber && !x?.sahib && x?.nov==="rss";
      try { return await fayliYaz(r,dest,axin,arxiv || sayt ? signal : null,sayt,boyukTv); }
      catch (e) {
        if (arxiv) return {ok:false,sebeb:"fayl alınmadı (axın)"};
        if (!axin) throw e;
        err=e;
        sebeb="fayl alınmadı (axın)";
      }
    } else {
      r?.body?.cancel?.()?.catch(()=>{});
      sebeb=`fayl alınmadı (${r?.status || err?.name || "şəbəkə"})`;
    }
    const yas=Date.now()-Math.min(Date.parse(x?.publishedAt),x?._derc ?? Infinity);
    const kecici = err ? err.name!=="AbortError" && (err.name==="TimeoutError" || sebekedeFasile.has(err.cause?.code || err.code)) :
      [408,500,502,503,504].includes(r?.status);
    if (i || !kecici || son.aborted || !xeber || x?.sahib || x?._capraz || x?.tesdiqli || x?.proqnoz || Q.havadir(x) ||
        !Q.azSayilir(x) || !Q.tezePenceresinde(yas) || Q.montajQal(yas)<90000 ||
        r?.redirected || r?.headers?.get?.("retry-after")!=null) return {ok:false,sebeb};
  }
}
async function fayliYaz(r,dest,axin,tamSignal,sayt,boyukTv) {
  const boyuk = {ok:false,sebeb:"fayl böyükdür"};
  const natamam = {ok:false,sebeb:"fayl natamamdır"};
  // Böyük orijinal yalnız axınla diskə yazılır. Yaddaşa alınan
  // fayllar üçün əvvəlki hədd hər iki işçidə qalır.
  let limit = !axin ? MAX_BAYT : sayt ? 192_000_000 : tamSignal ? TAMASA_BAYT : 96_000_000;
  const uzunluq = r.headers?.get?.("content-length");
  if (tamSignal && (r.redirected || r.status === 206 || r.headers?.get?.("content-range"))) {
    await r.body?.cancel?.();
    return natamam;
  }
  if (sayt && boyukTv && Number(uzunluq)>limit && Number(uzunluq)<=640_000_000 &&
      Number.isSafeInteger(Number(uzunluq)) && r.status===200 && !r.headers.get("content-encoding") &&
      /^video\/mp4(?:;|$)/i.test(r.headers.get("content-type"))) {
    // İki işçi yanaşı işləyə bilər. Diskin son iki GB-ı sərf olunmur.
    try {
      const disk=fs.statfsSync(path.dirname(dest));
      if (disk.bavail*disk.bsize>=3_280_000_000) limit=Number(uzunluq);
    } catch { /* Boş yer bilinmirsə adi hədd qalır. */ }
  }
  if (Number(uzunluq) > limit) {
    await r.body?.cancel?.();
    return boyuk;
  }
  const yoxla = tamSignal && uzunluq != null && (!r.headers?.get?.("content-encoding") ||
    r.headers.get("content-encoding").toLowerCase()==="identity");
  if (axin || tamSignal) {
    // Adi fetch cavabında axın var. Yalnız arrayBuffer verən kiçik
    // mənbədə də əvvəlki faylı tam nəticə hazır olduqda əvəz et.
    const hisseler = axin ? r.body : [Buffer.from(await r.arrayBuffer())];
    const tmp = dest + "." + crypto.randomUUID() + ".part";
    let bayt = 0;
    const fd = fs.openSync(tmp,"wx",0o600);
    try {
      try {
        for await (const hisse of hisseler) {
          tamSignal?.throwIfAborted();
          bayt += hisse.length;
          if (bayt > limit) return boyuk;
          fs.writeFileSync(fd,hisse);
        }
      } finally { fs.closeSync(fd); }
      tamSignal?.throwIfAborted();
      if (!bayt) return {ok:false,sebeb:"fayl boşdur"};
      if (yoxla && Number(uzunluq)!==bayt) return natamam;
      fs.renameSync(tmp,dest);
      return {ok:true,bayt};
    } finally { fs.rmSync(tmp,{force:true}); }
  }
  const hisseler = [];
  let bayt = 0;
  if (r.body?.[Symbol.asyncIterator]) {
    for await (const hisse of r.body) {
      bayt += hisse.length;
      if (bayt > MAX_BAYT) return boyuk;
      hisseler.push(hisse);
    }
  }
  const buf = r.body?.[Symbol.asyncIterator] ? Buffer.concat(hisseler,bayt) : Buffer.from(await r.arrayBuffer());
  if (!buf.length) return { ok: false, sebeb: "fayl boşdur" };
  if (buf.length > MAX_BAYT) return { ok: false, sebeb: `fayl böyükdür (${Math.round(buf.length / 1e6)} MB)` };
  fs.writeFileSync(dest, buf);
  return { ok: true, bayt: buf.length };
}
function anlar(dur,montaj,xususi) {
  // Qısa giriş loqosu və sondakı kanal lövhəsi ortadakı kadrlarda görünməyə bilər.
  const son = Math.max(0, dur - Math.min(0.3, Math.max(0.08, 0.1 * dur)));
  // Başlıq üçün hadisənin başlanğıcını və ilk baxışda görünməyən anları yoxla.
  if (montaj === "basliq")
    return [Math.min(2,dur*.05),Math.min(4,dur*.12),dur*.3,dur*.52,dur*.76,dur*.94].map(t=>Math.min(t,son).toFixed(2));
  // İlk və son kadrlar hər iki dəfə, aralıq kadrlar fərqli anlarda yoxlanır.
  const ara = (montaj ? [.08,.27,.52,.76] : [.15,.4,.65,.85]).map(v=>v*dur);
  // Silinən yazının ən uzun olduğu anlar qonşu adi anların yerini tutur.
  for (const t of (montaj && Array.isArray(xususi) ? xususi : []).filter(t=>t>0 && t<son).slice(0,3)) {
    const bos=ara.map((v,i)=>[Array.isArray(v) ? Infinity : Math.abs(v-t),i]).sort((a,b)=>a[0]-b[0])[0];
    ara[bos[1]]=[t];
  }
  return [0,...ara.flat().sort((a,b)=>a-b),son].map(t => Math.min(t, son).toFixed(2));
}
function kadrlar(file, dir, run = spawnSync, montaj = false, xususi) {
  fs.mkdirSync(dir, { recursive: true });
  const p = probe(file, run);
  const out = [];
  for (const [i, t] of anlar(p?.duration || 1,montaj,xususi).entries()) {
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
  const dialoq=[];
  let son=0;
  for (const c of cues || []) {
    const b=Math.round(c?.b*100), s=Math.round(c?.s*100), az=assQac(c?.m);
    if (!az || !Number.isFinite(b) || !Number.isFinite(s) || b<son || s<=b || s>18000) return "";
    son=s;
    const lines=[];
    let line="";
    const sigir=t=>V.textWidth(t,TERCUME.size,"black")<=TERCUME.w;
    for (const word of az.split(" ")) {
      if (line && !sigir(line+" "+word)) { lines.push(line); line=""; }
      if (line) line+=" ";
      for (const ch of word) {
        if (!sigir(line+ch)) { lines.push(line); line=""; }
        line+=ch;
      }
    }
    if (line) lines.push(line);
    const parts=[];
    for (let i=0;i<lines.length;i+=TERCUME.lines) parts.push(lines.slice(i,i+TERCUME.lines));
    const n=parts.reduce((sum,part)=>sum+part.join("").length,0);
    let t=b, say=0;
    for (const part of parts) {
      say+=part.join("").length;
      // Yuvarlaqlaşdırma xətasını hissədən hissəyə ötürmə.
      const end=b+Math.round((s-b)*say/n);
      if (end<=t) return "";
      dialoq.push("Dialogue: 0,"+assVaxt(t/100)+","+assVaxt(end/100)+",Default,,0,0,0,,"+part.join("\\N"));
      t=end;
    }
  }
  const setir=dialoq.join("\n");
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
// Mənbədəki [sol,üst,en,hündürlük] → çəkilişdəki qutu.
function icQutular(list,ic) {
  if(!ic) return list;
  return (list || []).flatMap(([x,y,w,h])=>{
    const l=Math.max(0,(x*ic.W0-ic.x)/ic.w), t=Math.max(0,(y*ic.H0-ic.y)/ic.h);
    const r=Math.min(1,((x+w)*ic.W0-ic.x)/ic.w), b=Math.min(1,((y+h)*ic.H0-ic.y)/ic.h);
    return r>l && b>t ? [[l,t,r-l,b-t]] : [];
  });
}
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
function kadrFon(w, h, band, panel, tel, ic) {
  const yer = kadrYer(w, h, band, panel);
  if (!yer) {
    const {sx,sy,ox,oy}=tel || Tel.xerite(w,h);
    const fon = sx<1080 || sy<1920 ? `,pad=1080:1920:${-ox}:${-oy}:color=0x0b1426` : "";
    return `scale=${sx}:${sy}:flags=lanczos${fon},setsar=1`;
  }
  if (panel) return `scale=${yer.sx}:${yer.sy}:flags=lanczos,setsar=1,pad=1080:1920:${2*Math.floor((1080-yer.sx)/4)}:0:color=0x0b1426`;
  // Fona ancaq ayrılmış çəkiliş gedir. Kəsim ön planda tətbiq edilmir.
  const reng = ic ? ",drawbox=color=0x0b1426@0.52:t=fill" : "";
  return `split[fg][bg];[bg]scale=270:480:force_original_aspect_ratio=increase,crop=270:480,boxblur=8:2${reng},scale=1080:1920,eq=brightness=-0.2[bg];[fg]scale=1080:${yer.sy}:flags=lanczos,setsar=1[fg];[bg][fg]overlay=0:${yer.y}[vfit]`;
}
function cevirme(w, h, band, panel, tel) {
  const yer = kadrYer(w,h,band,panel);
  if (yer) return {sx:yer.sx || 1080,sy:yer.sy,dx:yer.sx ? 2*Math.floor((1080-yer.sx)/4) : 0,dy:yer.y};
  const {sx,sy,ox,oy}=tel || Tel.xerite(w,h);
  return {sx,sy,dx:-ox || 0,dy:-oy || 0};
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
// Qorunan mətnə bitişik nişanın bərpası üçün həqiqətən boş piksel olmalıdır.
function menbePikseli([x,y,en,hund], w, h, yazilar) {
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
  if (r<=l || b<=t) throw new RangeError("mənbə örtüyü üçün qorunan yazıdan kənar piksel yoxdur");
  return {l,r,t,b};
}
// Əvvəlki montaj qeydlərində nitq sətirləri ayrıca danisiq sahəsində
// gələ bilər. Hər iki siyahı kəsim, tərcümə və bərpa zamanı qorunur.
function qorunan(yazilar,danisiq) {
  const hamisi = [...qutular(yazilar),...qutular(danisiq)];
  return [...new Map(hamisi.map(b=>[b.join(","),b])).values()];
}
// Sarı gediş xətti: iz, dolan hissə (t/müddət) və nöqtə. Köhnə montajdakı xəttin rəngi və qalınlığı (F5A30A, 6 px).
function gedisVf(dur) {
  const d = Math.max(0.2, Number(dur) || 1);
  const x = 106, y = 1608, w = 774, h = 6;
  const iz = `drawbox=x=${x}:y=${y}:w=${w}:h=${h}:color=white@0.30:t=fill`;
  const dol = `drawbox=x=${x}:y=${y}:w='max(1\\,${w}*t/${d})':h=${h}:color=0xF5A30A@1:t=fill`;
  return { iz, dol, x, y, w, h, d };
}
// Loqo bərpası render() daxilində yalnız mənbənin öz ölçüsündə gedir.
// FFmpeg qrafiki artıq hazırlanmış görüntünü çərçivələyir və brendi əlavə edir.
function renderArgs({ file, out, ic, subs = "", yazilar = [], danisiq = [], obyektler = [], trim = 0, font = "", duration = 0, width = 0, height = 0, band = 0, panel = 0, maxBytes = 0, drawBar = true, subMargin }) {
  const saxla = qorunan(yazilar,danisiq);
  const tel = Tel.telefon(width,height) && Tel.xerite(width,height,saxla);
  if (tel) panel = 0;
  const crop = ic ? `crop=${ic.w}:${ic.h}:${ic.x}:${ic.y},` : "";
  const extra = [];
  const gedis = drawBar && duration > 0 ? gedisVf(duration) : null;
  if (gedis) extra.push(gedis.iz, gedis.dol);
  if (font) extra.push(`drawtext=fontfile=${filterYol(font)}:text='8ulduz.az':fontsize=42:fontcolor=white:borderw=2:bordercolor=black@0.6:x=40:y=48:enable='lt(t,3)'`);
  if (subs) {
    const V = require("../video-xeber.cjs");
    const alt = subMargin ?? (1920 - tercumeAlt(V,subs,width,height,saxla,obyektler,tel).subBottom);
    const margin = Math.max(1920 - V.TERCUME_ALT, alt);
    extra.push("subtitles=" + filterYol(subs) + ":charenc=UTF-8:fontsdir=" + filterYol(fontDir) + ":force_style=MarginV=" + margin);
  }
  const args = ["-nostdin", "-hide_banner", "-loglevel", "error", "-y", "-filter_complex_threads", "1", "-threads:v", String(sap()), "-i", file];
  if (trim > 0) args.push("-t", String(Math.min(180, trim)));
  if (!panel && kadrSigir(width, height)) {
    const z = `[0:v]${crop}${kadrFon(width, height, band, panel, tel, ic).replace("[vfit]", extra.length ? "[vpre]" : "[v0]")}`;
    if (extra.length) args.push("-filter_complex", `${z};[vpre]${extra.join(",")}[vout]`, "-map", "[vout]");
    else args.push("-filter_complex", z, "-map", "[v0]");
  } else {
    const vf = [crop + kadrFon(width, height, band, panel, tel), ...extra];
    args.push("-vf", vf.join(","), "-map", "0:v:0");
  }
  // Əsas səs orijinaldır. Yalnız hazır, bütöv miks olduqda yig onu seçir.
  args.push("-map", "0:a:0?", "-c:v", "libx264", "-threads:v", String(sap()), "-preset", "veryfast", "-pix_fmt", "yuv420p", "-r", "30");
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
  return alt-hund >= yuxari ? alt : null;
}
function tercumeAlt(V,subs,width,height,yazilar,obyektler,tel) {
  let subBottom = V.TERCUME_ALT;
  let subHeight = subs ? 64 : 0;
  if (subs && fs.existsSync(subs)) {
    const setirler = fs.readFileSync(subs, "utf8").split(/\r?\n/).filter(s => s.startsWith("Dialogue:"));
    const n = Math.max(1, ...setirler.map(s => s.split("\\N").length));
    subHeight = n * 64;
  }
  if (subHeight && tel) {
    const yer = b=>ekranda(b,width,height,0,0,tel);
    const metn = yazilar.map(yer);
    // Obyekt bütün ekranı tutanda da yazının üstündə boş yer axtar.
    subBottom = tercumeYeri(subBottom,subHeight,[...metn,...qutular(obyektler).map(yer)],V.SABIT) ??
      tercumeYeri(subBottom,subHeight,metn,V.SABIT) ?? subBottom;
  }
  return {subBottom,subHeight};
}
// Libass başlığın arxasındakı 9 yarımşəffaf qatı hər kadrda yenidən
// çəkir. Təzə xəbər üçün qonşu qatları qruplaşdırırıq. Üst-üstə düşən
// n qatın buraxdığı işıq Tⁿ-dir. Mətn, loqo və gediş xətti dəyişmir.
function yigisdir(ass, lf) {
  if (lf.fadeLayers !== 9 || !/^&H[0-9A-F]{2}&$/i.test(lf.fadeAlpha)) return ass;
  const alpha = "\\1a" + lf.fadeAlpha;
  const rows = ass.split("\n");
  const fon = s => s.startsWith("Dialogue: 0,") && s.includes(",Shape,") &&
    s.includes("\\blur24") && s.includes(alpha);
  if (rows.filter(fon).length !== lf.fadeLayers) return ass;
  const t = parseInt(lf.fadeAlpha.slice(2,4),16) / 255;
  const qat = [1,0,3,0,0,3,0,0,2];
  let i = 0;
  return rows.flatMap(s => {
    if (!fon(s)) return [s];
    const n = qat[i++];
    if (!n) return [];
    const a = Math.round(255 * t ** n).toString(16).toUpperCase().padStart(2,"0");
    return [s.replace(alpha,"\\1a&H" + a + "&")];
  }).join("\n");
}
function altBlok(title, duration, dest, { width, height, yazilar, obyektler = [], subs, teze }) {
  const V = require("../video-xeber.cjs");
  const { SABIT } = V;
  const head = V.sabitBasliq(title);
  if (!head) return null;
  const p = { footage:true, head, sabitBlok:SABIT, tur:"xeber", tercumeVaxt:Boolean(subs) };
  const fade = V.blok(p).fadeTop;
  const telefon = Tel.telefon(width,height);
  const tel = telefon && Tel.xerite(width,height,yazilar);
  const {subBottom,subHeight} = tercumeAlt(V,subs,width,height,yazilar,obyektler,tel);
  const normal = fade - 8;
  const ust = subHeight ? subBottom - subHeight - 24 : normal;
  // 9:16 dəyişmir. 3:4 və 4:5 kimi kliplər başlığın üstündə bütöv qalır.
  const yer = kadrYer(width,height,normal);
  const toxunur = !telefon && yazilar.some(b => {
    const q = ekranda(b,width,height,normal);
    return !q || q[3] > ust || (!yer && (q[0] <= 0 || q[2] >= 1080));
  });
  const band = toxunur ? ust : normal;
  let panel = (yer ? yer.sy > band : toxunur) ? band : 0;
  // 3:4 və 4:5 videolarda başlığı hərəkətin altına sal.
  if (!yer && !panel && width/height>=.70) panel = subHeight ? ust : V.blok(p).lineTop-8;
  const d = Math.max(0.5, Number(duration) || 1);
  const tl = { duration: d, head: [0, 0.35], lead: 0.35, chunks: [], outro: [d, d], cumle: 0, voiceCut: null };
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  const ass = V.ass(p, tl);
  fs.writeFileSync(dest, teze ? yigisdir(ass, V.LF) : ass);
  const b = V.blok(p);
  return { ass: dest, logoY: b.logoY, band, panel, subMargin: 1920 - subBottom, logo: path.join(path.resolve(__dirname, "../../.."), V.LOGO.file), logoH: V.LF.logoH, textX: SABIT.textX, fonts: fs.existsSync(fontDir) ? fontDir : "" };
}
// Yazı görüntüdən təmiz silinmirsə, video itmir: lövhənin olduğu hissə
// kəsilir, əsl görüntünün qalanı göstərilir.
function render(o, run = spawnSync) {
  if (o.teze && !o.sahib && Number.isFinite(o.qalanMs)) {
    // İkinci kəsim və FFprobe birinci cəhdlə eyni müddəti bölüşür.
    // 85 saniyə qalanda sabit 45 saniyəlik ehtiyat 54 saniyəlik
    // çəkilişin bərpasını erkən kəsirdi. Son yoxlama və ilk dərc üçün
    // qalan vaxtın beşdə birini (15–45 s) saxla. Əsas hədd dəyişmir.
    const ehtiyat = Math.max(15000, Math.min(45000, Math.ceil(o.qalanMs/5)));
    // 134 saniyəlik çəkilişdə 120 saniyəlik sabit hədd bərpanı yarıda
    // saxlayırdı. Uzun klipin son yoxlaması və yüklənməsi də vaxt alır.
    const san = Number.isFinite(o.duration) && o.duration>0 ? o.duration : 0;
    const derc = san>=90 ? Math.max(ehtiyat,Math.min(90000,Math.ceil(o.qalanMs/4))) : ehtiyat;
    const agir=san<=59 && (o.ortuk?.length || o.zolaqlar?.length);
    const tutum = Math.min(360000,Math.max(o.tekrarTemizlik ? 180000 : 120000,Math.ceil((agir?3000:2000)*san+15000)));
    const ms = Math.min(tutum, Math.floor(o.qalanMs)-derc);
    if (ms<=0) return {ok:false,sebeb:"10 dəqiqə həddi"};
    o = {...o, montajSon:Date.now()+ms};
  }
  const r = cek(o,run);
  if (r.ok) return r;
  if (r.kesile && r.sebeb === require("../video-berpa.cjs").AGIR) return cek({...o,kesik:true},run);
  // Sahibin videosunda kənardakı dar nişan (loqo ortuk siyahısında ola bilər)
  // hərəkətli kadrda silinmir. Nişan kənar zolaqla kəsilə bilirsə, video rədd
  // edilmir, kəsilmiş çəkilişlə bir dəfə yenidən yığılır.
  if ((o.sahib || o.teze) && !o.kesik && /təmiz silinmir$/.test(r.sebeb || "") && kenarKesilir(o,run)) {
    const yeni = cek({...o,kesik:true,darKenar:true},run);
    if (yeni.ok) return yeni;
  }
  return r;
}
function kenarKesilir(o, run) {
  try {
    const olcu = probe(o.file,run);
    if (!olcu?.width || !olcu?.height) return false;
    const nisan = [...qutular(o.zolaqlar),...qutular(o.ortuk)];
    return !!Z.qur(nisan,{width:olcu.width,height:olcu.height,kesik:true,son:true,darKenar:true,
      danisiq:qutular(o.danisiq),fonsuz:[...qutular(o.siyahi),...qutular(o.fonsuz)]}).ic?.zolaq;
  } catch { return false; }
}
function cek(o, run) {
  if (o.montajSon!=null && Date.now()>=o.montajSon) return {ok:false,sebeb:"10 dəqiqə həddi"};
  if (!String(o.title || "").trim()) return { ok:false, sebeb:"8ulduz.az başlığı yoxdur" };
  const xeta = {ok:false,sebeb:"orijinal video oxunmadı"};
  const stat = () => o.file && fs.statSync(o.file,{throwIfNoEntry:false});
  const ilk = stat();
  if (!ilk?.isFile() || !ilk.size) return xeta;
  const olcu = probe(o.file,run);
  if (!olcu || ![olcu.width,olcu.height].every(n=>Number.isSafeInteger(n) && n>0) ||
      !Number.isFinite(olcu.duration) || olcu.duration<=0) return xeta;
  const {width,height} = olcu;
  const duration = o.trim > 0 ? Math.min(olcu.duration, Number(o.trim)) : olcu.duration;
  if ([o.ortuk,o.danisiq,o.yazilar,o.zolaqlar].some(a=>a!=null && (!Array.isArray(a) || qutular(a).length !== a.length)) ||
      o.ortuk?.some(b=>b[2]*b[3]>.5) || o.zolaqlar?.some(b=>b[2]*b[3]>.45))
    return { ok:false, sebeb:"mənbə örtüyünün ölçüsü məlum deyil" };
  const nitq = qutular(o.danisiq);
  const oz = qutular(o.mezmun), sozler = nitq.filter(b=>!oz.some(m=>m.join()===b.join()));
  o = { ...o, ic:null, yazilar:qorunan(o.yazilar,[...sozler,...Z.cixar(oz,qutular(o.ortuk))]), danisiq:[] };
  // Şəxsi video da bir keçiddə yığılır. Xəbərin ilk dərc vaxtı və
  // hesab bölgüsü burada dəyişmir. Bütün kadr və səs yoxlamaları qalır.
  // Yazısı silinən dünya videosu da belədir: eyni maşında ölçülən 5 real
  // videoda bir keçid iki keçiddən 13–26 % tez bitdi, şəkil eynidir.
  const birbasa = o.teze || o.sahib || o.zolaqlar?.length > 0 || o.ortuk?.length > 0;
  // Həm bərpa, həm də montaj ölçüsü yoxlanmış eyni mənbədən başlamalıdır.
  const eyni = () => {
    const son = stat();
    return son && son.dev===ilk.dev && son.ino===ilk.ino && son.size===ilk.size && son.ctimeMs===ilk.ctimeMs;
  };
  if (!eyni()) return xeta;
  // Bərpa orijinal ölçüdədir. Çərçivə yalnız göstərilən kadrın və
  // tərcümənin yerini dəyişir. Orijinaldan kənar paneli bərpa etmə.
  const sablon = ilk.size>=1024 && require("../video-xeber.cjs").sablonOf({file:o.file,w:width,h:height,dur:olcu.duration,kadrlar:o.kadrlar},run);
  // Mənbənin başlıq lövhəsi kənardadırsa kəsilir, içəridədirsə görüntüdən silinir.
  const kesik = !!o.kesik || o.zolaqGuc>0, darKenar = !!o.darKenar && !!(o.sahib || o.teze) && kesik;
  const yer = {width,height,ic:sablon,danisiq:nitq,fonsuz:[...qutular(o.siyahi),...qutular(o.fonsuz)],...(darKenar && {darKenar})};
  // Ehtiyat kəsimdə kənardakı loqo (ortuk) da kəsilən nişan sayılır.
  const kesilen = darKenar ? [...(o.zolaqlar || []),...qutular(o.ortuk)] : o.zolaqlar || [];
  const zolaq = Z.qur(kesilen,{...yer,kesik,son:!!o.kesik}), ic = zolaq.ic;
  const kesile = !kesik && Z.qur(o.zolaqlar || [],{...yer,kesik:true,son:true}).ic?.h !== ic?.h;
  // Təzə xəbərdə kəsim mümkündürsə, silinməyəcəyi bilinən lövhəyə vaxt getmir.
  o.kesile = kesile && !!o.teze;
  if (ic) {
    o.ic = ic;
    o.ortuk = (o.ortuk || []).filter(q=>icQutular([q],ic).length);
  }
  const goruntu = ic ? {width:ic.w,height:ic.h,yazilar:icQutular(o.yazilar,ic),
    obyektler:icQutular(qutular(o.obyektler),ic)} : {width,height};
  const alt = altBlok(o.title, duration, path.join(path.dirname(o.out), "alt.ass"), { ...o, ...goruntu, teze:o.teze || o.sahib });
  if (!alt || !fs.existsSync(alt.logo)) return { ok:false, sebeb:"8ulduz.az aşağı bloku hazır deyil" };
  // Hədd ilk ölçməyə aiddir. Son yoxlamanın əlavə etdiyi sahələr sayılmır.
  const cox = !o.sahib && !o.payBaxildi && Z.pay(zolaq.silinen)>Z.HEDD;
  o.payBaxildi = true;
  if (cox) return { ok:false, sebeb:"mənbənin qrafikası çəkilişin çoxunu tutur, təmiz silinmir" };
  o.sil = Z.menbede(zolaq.silinen,ic,width,height);
  o.guc = o.zolaqGuc || 0;
  if (o.sil.length) {
    const {width:w,height:h} = goruntu, tel = Tel.telefon(w,h) && Tel.xerite(w,h);
    o.silinen = zolaq.silinen.map(q=>ekranda(q,w,h,alt.band,tel ? 0 : alt.panel,tel)).filter(Boolean);
  }
  try {
    for (const q of o.ortuk || []) menbePikseli(q,width,height,o.yazilar || []);
  } catch (e) {
    if (e instanceof RangeError) return {ok:false,sebeb:e.message};
    throw e;
  }
  // Bərpa edilmiş kadrı birbaşa son montaja ötür.
  // Aralıq H.264 faylı yazılmır.
  if (birbasa) {
    const netice = yig({...o,birbasa,width,height,duration,fps:olcu.fps || 30},alt,run);
    return eyni() ? {...netice,...(kesile && {kesile})} : xeta;
  }
  const b = require("../video-berpa.cjs").berpa({...o,dir:path.dirname(o.out)},run);
  if (!b.ok) return b;
  try {
    if (!eyni()) return xeta;
    const netice = yig({...o,file:b.file,width,height,duration},alt,run);
    return eyni() ? netice : xeta;
  } finally { b.temizle(); }
}
// Dünya videosu ən aşağı prioritetlə, ayrıca yerdə yığılır və xəbəri
// gözlətmir. Yüklü maşında 100 saniyəlik video 260 saniyə çəkdi.
// Təzə xəbər yığılanda önbaxış ən çox 120 saniyə dayandırılır (montaj.cjs),
// ona görə həddə həmin vaxt da əlavə olunub.
const DUNYA_MS = 440000;
// 24 dekabrda sahibin videosu eyni 185–210 saniyəlik həddə 13 dəfə yarımçıq
// qaldı: yazının silinməsi və kodlama birlikdə sığmırdı. Vaxt videonun
// uzunluğu ilə artır, ümumi hədd montajın öz həddindən qısadır.
const sahibMs = san => Math.round(Math.min(900,240+4*(san>0 ? san : 60))*1000);
function yig(o,alt,run) {
  const {width,height} = o;
  const ic=o.ic, w=ic?.w || width, h=ic?.h || height;
  const args = renderArgs({ ...o, width:w, height:h, font:"", drawBar:false, band:alt.band, panel:alt.panel, subMargin:alt.subMargin });
  // Bütün yollar bir qrafikdə bitir. FFmpeg yalnız başlıq və loqo əlavə
  // olunmuş çıxışı xəritələyir. Yazısız ehtiyat montaj yaradılmır.
  // PNG bir dəfə açılır. Onu overlay saxlayır, müddəti əsas video müəyyən edir.
  args.splice(args.indexOf("-i") + 2, 0, "-threads:v", "1", "-i", alt.logo);
  const vi = args.indexOf("-vf"), fi = args.indexOf("-filter_complex"), mi = args.indexOf("-map");
  const chain = vi >= 0 ? "[0:v]" + args[vi+1] + "," : args[fi+1] + ";" + args[mi+1];
  const fonts = alt.fonts ? ":fontsdir=" + filterYol(alt.fonts) : "";
  // 30 kadr/s həddini böyütmə və yazılardan əvvəl tətbiq et. Tam kadrı hər dəfə
  // RGB-yə və geri çevirmək əvəzinə yalnız loqonu alfa kanallı YUV-a çevir.
  const axin = o.birbasa && (o.ortuk?.length || o.sil?.length);
  const fps = o.birbasa && o.fps===25 ? 25 : 30;
  const uzun = o.sahib && o.duration >= 60;
  if (uzun || o.teze) {
    args[args.indexOf("-preset")+1] = "superfast";
    // Superfast susmaya görə veryfastdan böyük fayl yazır və Meta emalı uzanır.
    // CRF 28 eyni sınaq kadrında veryfast keyfiyyətini saxlayır, faylı kiçildir.
    if (o.teze && !args.includes("-crf")) args.splice(args.indexOf("-pix_fmt"), 0, "-crf", "28");
  }
  args[args.indexOf("-r")+1] = String(fps);
  const giris = axin ? "[2:v]format=yuv420p," : "[0:v]fps="+fps+":eof_action=pass,";
  const graph = chain.replace(/^\[0:v\]/, giris) +
    "setsar=1,ass=" + filterYol(alt.ass) + ":shaping=simple" + fonts + "[t];" +
    "[1:v]scale=-1:" + alt.logoH + ":flags=lanczos,format=yuva420p[lg];" +
    "[t][lg]overlay=" + alt.textX + ":" + alt.logoY + ":format=yuv420:eof_action=repeat:repeatlast=1[branded]";
  args.splice(vi >= 0 ? vi : fi, 2, "-filter_complex", graph);
  args[mi+1] = "[branded]";
  const xeberMs = o.montajSon == null ? 120000 : o.montajSon-Date.now();
  // Node üçün timeout=0 müddətsiz proses deməkdir.
  if (xeberMs<=0) return {ok:false,sebeb:"10 dəqiqə həddi"};
  let r;
  if (axin) {
    // -t çıxış seçimidir, son -i parametrindən sonra qalmalıdır.
    args.splice(args.indexOf(alt.logo)+1,0,"-f","rawvideo","-pix_fmt","bgr24",
      "-s",width+"x"+height,"-r",String(fps),"-threads:v","1","-i","pipe:0");
    r = run("python3", [path.join(__dirname,"../video-berpa.py"),path.resolve(o.file),o.out,...args], {
      input:JSON.stringify({ortuk:o.ortuk || [],zolaqlar:o.sil,guc:o.guc,setirler:o.ic ? [o.ic.y,o.ic.y+o.ic.h] : null,pencere:o.ic ? [o.ic.x,o.ic.y,o.ic.w,o.ic.h] : null,duration:o.duration,yazilar:o.yazilar,ortukSon:o.ortukSon,trim:o.trim,fps,width,height,teze:!!o.teze,sahib:!!o.sahib,vaxt:o.silVaxt,...(o.kesile && {kesile:true})}),
      encoding:"utf8",timeout:o.sahib ? sahibMs(o.duration) : o.teze ? xeberMs : DUNYA_MS,killSignal:"SIGKILL"
    });
    // Montajın hansı addımda ləngidiyi jurnalda görünsün.
    const olcu=/^OLCU ([\w .,()]{1,160})$/m.exec(r.stderr || "")?.[1];
    if (olcu) module.exports.olcu?.(olcu);
    if (r.error?.code==="ETIMEDOUT") return {ok:false,sebeb:"Bərpa və montaj vaxtı bitdi (timeout)"};
    if (/^AGIR/.test(r.stdout || "")) return {ok:false,sebeb:require("../video-berpa.cjs").AGIR};
    if (!/^OK [1-9]\d*/.test(r.stdout || "")) return {ok:false,sebeb:"mənbə nişanının kadrlar üzrə bərpası alınmadı"};
    o.anlar = (/ ANLAR ([\d. ]+)/.exec(r.stdout)?.[1] || "").split(" ").map(Number).filter(t=>t>0);
  } else r = run("ffmpeg", args, { timeout: uzun ? 210000 : o.teze ? xeberMs : o.sahib ? 120000 : 240000, killSignal: "SIGKILL" });
  if (r.error?.code==="ETIMEDOUT") return {ok:false,sebeb:"FFmpeg vaxtı bitdi (timeout)"};
  const hazir = r.status === 0 && fs.existsSync(o.out) && fs.statSync(o.out).size > 0;
  if (!hazir) {
    const xeta = String(r.stderr || r.error || r.signal || "").replace(/\s+/g, " ").trim().slice(0, 160);
    return { ok: false, sebeb: `aşağı blok alınmadı (${r.status ?? r.signal ?? "?"}${xeta ? `: ${xeta}` : ""})` };
  }
  const m=cevirme(w,h,alt.band,alt.panel);
  // Son yoxlamanın koordinatları yenidən ilkin fayla aiddir.
  const xerite=ic ? {sx:m.sx*width/w,sy:m.sy*height/h,dx:m.dx-ic.x*m.sx/w,dy:m.dy-ic.y*m.sy/h,
    sahe:[m.dx,m.dy,m.dx+m.sx,m.dy+m.sy]} : m;
  return {ok:true,args,subAlt:1920-alt.subMargin,cevirme:xerite,ic:ic || null,silinen:o.silinen || [],...(o.anlar?.length && {anlar:o.anlar})};
}
// Bir saniyənin nitqə oxşarlığı. Sabit uğultu, siqnal və zərbə yüksək olsa da
// heca kimi dəyişmir. Xəbərin danışığı 20 ms çərçivələrdə enib-qalxır.
function saniyeNitq(buf, s) {
  const ener = [];
  for (let k = 0; k < 50; k++) {
    let cem = 0;
    for (let i = 0; i < 160; i++) cem += Math.abs(buf.readInt16LE((s * 8000 + k * 160 + i) * 2));
    ener.push(cem / 160);
  }
  const orta = ener.reduce((a, e) => a + e, 0) / ener.length;
  if (orta < 180) return 0;
  const sapma = Math.sqrt(ener.reduce((a, e) => a + (e - orta) ** 2, 0) / ener.length);
  const deyisme = sapma / orta;
  if (deyisme < 0.18) return 0;
  return deyisme;
}
// Uzun xəbəri ağır montajdan əvvəl 59 saniyəyə endir.
// Başlanğıcda danışıq varsa xəbərin girişi saxlanır. Yoxdursa ən çox
// danışıq dəyişməsi olan pəncərə götürülür, ən uca səs yox.
function xeberKes(file, duration, maxS = 59, run = spawnSync) {
  const uzun = Number(duration) || 0, hedef = Math.min(maxS, uzun);
  if (!(uzun > maxS)) return { ok: true, bas: 0, evvel: uzun };
  let bas = 0;
  if (uzun > maxS) {
    const pcm = run("ffmpeg", ["-nostdin", "-v", "error", "-i", file, "-ac", "1", "-ar", "8000", "-f", "s16le", "-"],
      { encoding: "buffer", timeout: 20000, maxBuffer: 20_000_000, killSignal: "SIGKILL" });
    const buf = pcm.status === 0 && pcm.stdout ? pcm.stdout : null;
    if (buf?.length >= 16000) {
      const saniye = Math.floor(buf.length / 16000), bal = [];
      for (let s = 0; s < saniye; s++) bal.push(saniyeNitq(buf, s));
      const pencere = s => { let cem = 0; for (let i = 0; i < hedef; i++) cem += bal[s + i] || 0; return cem; };
      let en = pencere(0);
      for (let s = 1; s + hedef <= bal.length; s++) {
        const cem = pencere(s);
        if (cem > en) { en = cem; bas = s; }
      }
      // Danışıq ilk saniyələrdə başlayırsa xəbərin girişi saxlanır.
      // Başdakı sükut və ya sabit səs sonrakı danışığı kənarda qoymur.
      const giris = bal.slice(0, 3).some(v => v > 0);
      if (giris && pencere(0) >= en * 0.7) bas = 0;
      if (!(en > 0)) bas = 0;
    }
  }
  const tmp = file + ".kes.mp4";
  const r = run("ffmpeg", ["-nostdin", "-v", "error", "-y", "-ss", String(bas), "-t", String(hedef), "-i", file,
    // Son kadrın və AAC paketinin yuvarlaqlaşdırılması 59 s həddini aşmasın.
    "-t", String(Math.max(0.1,hedef-0.1)), "-c:v", "libx264", "-threads:v", String(sap()), "-preset", "superfast", "-crf", "23", "-c:a", "aac", "-movflags", "+faststart", tmp],
    { timeout: 60000, killSignal: "SIGKILL" });
  if (r.status !== 0 || !fs.existsSync(tmp) || !fs.statSync(tmp).size) return { ok: false, sebeb: "uzun xəbər kəsilmədi" };
  fs.renameSync(tmp, file);
  return { ok: true, bas, evvel: uzun };
}
function hereketYoxdur(yollar) {
  if (!Array.isArray(yollar) || yollar.length < 2) return false;
  const h = yollar.map(p => { try { return crypto.createHash("sha256").update(fs.readFileSync(p)).digest("hex"); } catch { return ""; } }).filter(Boolean);
  return new Set(h).size < 2;
}
// Kadr çıxarışı eyni şəkli təkrarlayanda real video şəkil sayılmasın.
// Videoun öz kadr izləri fərqlidirsə hərəkət var.
function hereketVar(file, run = spawnSync) {
  const r = run("ffmpeg", ["-nostdin","-v","error","-i",file,"-vf","fps=2,scale=64:64,format=gray","-f","framemd5","-"], { encoding:"utf8", timeout:20000, killSignal:"SIGKILL" });
  if (r.status !== 0) return false;
  const iz = String(r.stdout || "").split("\n").map(s => s.split(",").pop().trim()).filter(s => /^[0-9a-f]{32}$/.test(s));
  return new Set(iz).size > 1;
}
module.exports = { sahibMs, probe, hash, endir, anlar, kadrlar, fontTap, assYaz, assVaxt, menbePikseli, renderArgs, render, hereketYoxdur, hereketVar, xeberKes, sap, MAX_BAYT };
