// Xəbərin real şəkilləri — videonun görüntüsü kimi (sahibin tövsiyəsi, 2026-11-29: «Instagram və TikTok videolarında stok video
// əvəzinə qısa, diqqətçəkən başlıqlı xəbər kartları və real görüntülər işlənsin»).
//
// Görüntünün sırası (sosial-video.cjs xeberSec):
//   1. mənbə saytının öz videosu (video-menbe.cjs);
//   2. saytın öz görüntüsü (video arxivində «Sahib»);
//   3. xəbərin öz şəkilləri (bu modul): lentdəki şəkil (imageUrl), mənbə səhifəsinin og:image və xəbərin içindəki şəkillər (qalereya) —
//      videoda yavaş yaxınlaşma və ya sürüşmə ilə (video-xeber.cjs sekilKlip), «Görüntü: <mənbə>»;
//   4. heç biri yoxdursa xəbər kartı: tünd göy fonda böyük, vurğulu başlıq (video-xeber.cjs assTund).
// Pixabay/Pexels bank klipləri standartda söndürülüb; geri açmaq: Variables VIDEO_BANK=1 (video-ssenari.cjs bankAcik).
//
// Nə götürülür: xəbəri yazan saytın öz şəkli (ozunku: saytın öz domeni, media qrupu) və lentin şəkli (mənbənin özü verir). Başqa
// saytın, sosial şəbəkənin (YAD) və reklamın (REKLAM) şəkli, loqo, ikon, avatar və kiçik şəkil götürülmür. Su nişanı silinmir.
// Kadr yoxlaması (media qaydası, sahib 2026-11-27; qan qadağası): şəkillər Gemini-yə göstərilir, qan, meyit, ölüm anı, çılpaqlıq və
// azyaşlı zərərçəkənin üzü olan şəkil atılır. Gemini cavab verməsə şəkillər gedir (mənbə videosu kimi: kadrYoxla «kecdi»).
// Söndürmək: Variables VIDEO_SEKIL=0 (onda mənbə videosu yoxdursa birbaşa xəbər kartı).
"use strict";
const fs = require("fs"), path = require("path"), { spawnSync } = require("child_process");
const MV = require("./video-menbe.cjs");
const VQ = require("./video-qayda.cjs");
const { dil } = require("./video-dil.cjs");

const UA = "Mozilla/5.0 (compatible; 8ulduz-bot; +https://8ulduz.az/)";
// SAY: videoda ən çox neçə şəkil (45 s-lik videoda kadr 3–6 s-dən bir dəyişir — 4 şəkil iki dövrə). MIN_*: kiçik şəkil 1920-yə
// böyüdüləndə bulanıqlaşır; qısa tərəfi 400-dən, uzun tərəfi 600-dən kiçik şəkil götürülmür.
const SAY = 4, NAMIZED = 10, MIN_QISA = 400, MIN_UZUN = 600, MAX_BYTES = 12e6, MIN_BYTES = 12e3;
const FAYL = i => `sekil-${i + 1}.jpg`;   // «sekil-*.jpg» montajdan sonra silinir (sosial-video.yml)
const BEZEK = /(logo|icon|ikon|favicon|avatar|sprite|banner|placeholder|no[-_]?image|default|blank|pixel|spacer|emoji|flag|button|qr[-_]?code|watermark|\.svg|\.gif)(?=[^/]*$)/i;

// Ünvanda kiçik ölçü nişanı (moderator.az «/photo/120x120/», WordPress «-150x150.jpg»): yan sütunun miniatürüdür, xəbərin şəkli deyil
// (2026-11-29 nümunə işi). Saytın şablon qovluğu (theme, static) bəzək və reklamdır.
const MINIATUR = /(?:^|[/_-])(\d{2,3})x(\d{2,3})(?=[/._-])/;
const kicikNisan = u => { const m = u.split("?")[0].match(MINIATUR); return Boolean(m) && Math.max(+m[1], +m[2]) < 400; };
const SABLON = /\/(?:themes?|static|template|layout|frontend\/[^?]*\/img)\//i;
const clean = s => String(s ?? "").replace(/\s+/g, " ").trim();
const abs = (u, base) => { try { return new URL(String(u).replace(/&amp;/g, "&").trim(), base).href; } catch { return ""; } };
const acik = env => env.VIDEO_SEKIL !== "0";

// Səhifənin og:image / twitter:image ünvanı.
function ogSekil(html, base) {
  const s = String(html || "");
  for (const p of ["og:image:secure_url", "og:image", "twitter:image"]) {
    const tag = s.match(new RegExp(`<meta\\b[^>]*\\b(?:property|name)\\s*=\\s*["']${p.replace(/:/g, "\\:")}["'][^>]*>`, "i"))?.[0];
    const c = tag && (tag.match(/\bcontent\s*=\s*(["'])([\s\S]*?)\1/i) || [])[2];
    if (c) return abs(c, base);
  }
  return "";
}
// Xəbərin öz hissəsindəki şəkillər (video-menbe.cjs meqale: səhifənin aşağısındakı başqa xəbərlər yox): src, data-src, srcset-in ən böyüyü.
function meqaleSekilleri(html, base) {
  const out = [];
  for (const m of MV.meqale(String(html || "")).matchAll(/<img\b[^>]*>/gi)) {
    const tag = m[0], at = n => (tag.match(new RegExp(`\\b${n}\\s*=\\s*(["'])([^"']+)\\1`, "i")) || [])[2] || "";
    const set = at("data-srcset") || at("srcset");
    const best = set ? set.split(",").map(x => x.trim().split(/\s+/)).sort((a, b) => (parseInt(b[1]) || 0) - (parseInt(a[1]) || 0))[0]?.[0] : "";
    const u = abs(best || at("data-src") || at("data-lazy-src") || at("data-original") || at("src"), base);
    // En və hündürlük atributu kiçikdirsə (ikon, paylaşma düyməsi) atılır.
    const w = parseInt(at("width")) || 0, h = parseInt(at("height")) || 0;
    if (u && !(w && w < 200) && !(h && h < 150)) out.push(u);
  }
  return out;
}
// Namizəd ünvanlar sırası ilə: lentin şəkli, og:image, xəbərin içindəkilər. Yalnız https, saytın özünün (və ya lentin verdiyi) şəkli.
function linkler(a, page) {
  const base = a?.sourceUrl || "https://8ulduz.az/", lent = clean(a?.imageUrl || a?.image || "");
  const yaxsi = u => /^https:\/\//.test(u) && !MV.YAD.test(u) && !MV.REKLAM.test(u) && !BEZEK.test(u.split("?")[0]) && !kicikNisan(u) && !SABLON.test(u.split("?")[0]);
  const lentAbs = lent ? abs(lent, base) : "";
  const list = [lentAbs, ogSekil(page, base), ...meqaleSekilleri(page, base)].filter(Boolean).map(u => abs(u, base)).filter(yaxsi)
    .filter(u => u === lentAbs || MV.ozunku(u, base));
  return [...new Set(list)].slice(0, NAMIZED);
}

// Faylın imzası: JPEG, PNG, WebP, AVIF. HTML və xəta səhifəsi şəkil kimi saxlanmasın.
const sekildir = b => b.length >= 12 && ((b[0] === 0xFF && b[1] === 0xD8) || b.readUInt32BE(0) === 0x89504E47
  || (b.subarray(0, 4).toString("latin1") === "RIFF" && b.subarray(8, 12).toString("latin1") === "WEBP") || b.subarray(4, 12).toString("latin1") === "ftypavif");
async function yukle(url, f, referer) {
  const r = await f(url, { headers: { "user-agent": UA, ...(referer ? { referer } : {}) }, signal: AbortSignal.timeout(20000) }).catch(() => null);
  if (!r?.ok) return null;
  const buf = Buffer.from(await r.arrayBuffer().catch(() => new ArrayBuffer(0)));
  return buf.length >= MIN_BYTES && buf.length <= MAX_BYTES && sekildir(buf) ? buf : null;
}
// Mənbə şəkli vermirsə (qoruma, vaxt) saytın şəkil keşi (img.8ulduz.az, docs/img-worker.md): ən böyük icazəli en 960.
const kesUrl = (u, env) => `https://${env.IMG_HOST || "img.8ulduz.az"}/?url=${encodeURIComponent(u)}&w=960&we&output=webp&q=70`;

function run(cmd, args, opt = {}) {
  const r = spawnSync(cmd, args, { maxBuffer: 32 << 20, timeout: opt.timeout || 60000 });
  if (r.error) throw new Error(`${cmd}: ${r.error.message}`);
  if (r.status !== 0) throw new Error(`${cmd} ${r.status}: ${String(r.stderr || "").trim().slice(-300)}`);
  return r.stdout;
}
// Şəkli JPEG-ə çevirir (ən çox 2160 px), ölçüsünü və kiçik boz izini (dHash 64 bit — eyni şəklin başqa ölçüsü təkrar sayılsın) qaytarır.
function hazirla(src, out) {
  run("ffmpeg", ["-hide_banner", "-loglevel", "error", "-y", "-i", src, "-frames:v", "1", "-vf", "scale='min(2160,iw)':-2:flags=lanczos,format=yuvj420p", "-q:v", "2", out]);
  const j = JSON.parse(String(run("ffprobe", ["-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height", "-of", "json", out])));
  const { width: w = 0, height: h = 0 } = j.streams?.[0] || {};
  const g = run("ffmpeg", ["-hide_banner", "-loglevel", "error", "-i", out, "-vf", "scale=9:8:flags=area,format=gray", "-f", "rawvideo", "-"]);
  let iz = 0n;
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) iz = (iz << 1n) | (g[y * 9 + x] > g[y * 9 + x + 1] ? 1n : 0n);
  return { w, h, iz };
}
const ferq = (a, b) => { let x = a ^ b, n = 0; while (x) { n += Number(x & 1n); x >>= 1n; } return n; };

const SEKIL_PROMPT = `Sən 8ulduz.az xəbər saytının video redaktorusan. Qısa şaquli videonun (Reels, Shorts) görüntüsü xəbər mənbəyinin
öz şəkilləridir ({menbe}); üstünə öz başlığımızı, altyazımızı və səsimizi qoyuruq. Aşağıda başlıq, diktorun mətni və {n} şəkil var.
Hər şəkli ayrıca media qaydası ilə yoxla:
${VQ.KADR_SETIRLER}
- "uygun": false — şəkil xəbərə aid deyil (reklam, saytın loqosu, yazıdan ibarət afişa, başqa xəbərin şəkli) və ya çox bulanıqdır.

Yalnız JSON qaytar: {"sekiller": [{"sekil": 1, ${VQ.KADR_JSON}, "uygun": true}]}

Başlıq: {basliq}
Mətn: {metn}`;
const promptOf = (x, n, D = dil()) => SEKIL_PROMPT.replace("{menbe}", () => clean(x?.source) || "mənbə").replace("{n}", String(n))
  .replace("{basliq}", () => clean(x?.title)).replace("{metn}", () => clean(x?.text)).replace(/\{dil\}/g, D.ssenari.dil);
// Şəkillər Gemini-yə: atılacaq şəkillərin nömrələri və səbəbi (Map) və ya null (yoxlanmadı — şəkillər gedir).
async function yoxla(x, files, { dir, env = process.env, fetch: f = globalThis.fetch, log = console.log, kadrSor = MV.kadrSor } = {}) {
  if (!env.GEMINI_API_KEY) { log("şəkil: kadr yoxlanmadı (GEMINI_API_KEY yoxdur) — şəkillər gedir"); return null; }
  let jpg;
  try { jpg = files.map(s => run("ffmpeg", ["-hide_banner", "-loglevel", "error", "-i", path.join(dir, s.file), "-vf", "scale='min(512,iw)':-2", "-q:v", "5", "-f", "mjpeg", "-"])); }
  catch (e) { log(`şəkil: kadr yoxlanmadı (${String(e?.message || e).slice(0, 120)}) — şəkillər gedir`); return null; }
  // Sərt qapı (qadaga.cjs; koordinator, 2026-12-01): hər şəkil Decision API ilə — azyaşlıya zorakılıq, çılpaqlıq/cinsi məzmun; şübhəli
  // atılır. Gemini-nin şəkil yoxlamasından əvvəl: o cavab verməsə də Decision-un hökmü qalır.
  const at = new Map(), QD = require("./qadaga.cjs");
  for (let i = 0; i < jpg.length; i++) {
    const b = await QD.bal(jpg[i], { env, fetch: f });
    if (b && b.cilpaq >= QD.hedd("cilpaq", env)) at.set(i, `sərt qapı: çılpaqlıq/cinsi məzmun (Decision ${b.cilpaq.toFixed(2)})`);
    // Azyaşlı (sahib, 2026-12-07): uşaq aydın görünür VƏ zərər balı çox yüksəkdir (qadaga.cjs sekilUsaq).
    else if (b && QD.sekilUsaq(b, env)) at.set(i, `sərt qapı: azyaşlıya zorakılıq (Decision ${b.usaq.toFixed(2)}, uşaq ${b.usaq_var.toFixed(2)})`);
  }
  const r = await kadrSor(promptOf(x, jpg.length), jpg, { env, fetch: f, log, qadaga: false });
  if (r.yox || !Array.isArray(r.j?.sekiller)) { log(`şəkil: kadr yoxlanmadı (${r.yox || "cavabda «sekiller» yoxdur"})${at.size ? ` — sərt qapı ${at.size} şəkli atdı` : " — şəkillər gedir"}`); return at.size ? at : null; }
  for (const e of r.j.sekiller) {
    const k = Number(e?.sekil);
    if (!Number.isInteger(k) || k < 1 || k > files.length) continue;
    const why = VQ.kadrHokmu(e) || (e?.uygun === false ? "xəbərə aid deyil və ya bulanıqdır" : "");
    if (why) at.set(k - 1, why);
  }
  return at;
}

// Xəbərin şəkilləri: [{ file, url, w, h }] (bəlkə boş) və kredit. Fayllar <dir>/sekil-N.jpg. a: lentin sətri; page: mənbənin səhifəsi.
async function sekiller(a, page, { env = process.env, fetch: f = globalThis.fetch, log = console.log, dir, text = "", kadrSor } = {}) {
  if (!acik(env) || !dir) return { list: [], kredit: "" };
  fs.mkdirSync(dir, { recursive: true });
  const list = [], izler = [];
  for (const url of linkler(a, page)) {
    if (list.length >= SAY) break;
    const buf = await yukle(url, f, a.sourceUrl) || await yukle(kesUrl(url, env), f);
    if (!buf) { log(`şəkil: alınmadı — ${url}`); continue; }
    const tmp = path.join(dir, "sekil-yukle.bin"), file = FAYL(list.length);
    try {
      fs.writeFileSync(tmp, buf);
      const m = hazirla(tmp, path.join(dir, file));
      const why = Math.min(m.w, m.h) < MIN_QISA || Math.max(m.w, m.h) < MIN_UZUN ? `kiçikdir (${m.w}×${m.h})`
        : m.w / m.h > 3 || m.h / m.w > 3 ? `zolaqdır (${m.w}×${m.h})` : izler.some(z => ferq(z, m.iz) <= 10) ? "təkrardır (eyni şəkil)" : "";
      if (why) { fs.rmSync(path.join(dir, file), { force: true }); log(`şəkil: götürülmür — ${why}: ${url}`); continue; }
      izler.push(m.iz);
      list.push({ file, url, w: m.w, h: m.h });
      log(`şəkil ${list.length}: ${m.w}×${m.h} — ${url}`);
    } catch (e) { fs.rmSync(path.join(dir, file), { force: true }); log(`şəkil: oxunmadı — ${String(e?.message || e).slice(0, 120)}`); }
    finally { fs.rmSync(tmp, { force: true }); }
  }
  if (!list.length) { log("şəkil: xəbərin götürülə bilən şəkli yoxdur — xəbər kartı"); return { list: [], kredit: "" }; }
  const at = await yoxla({ title: a.title, text, source: a.source }, list, { dir, env, fetch: f, log, kadrSor }).catch(() => null);
  const qalan = list.filter((s, i) => {
    if (!at?.has(i)) return true;
    log(`şəkil: atıldı — ${at.get(i)} (${s.url})`);
    fs.rmSync(path.join(dir, s.file), { force: true });
    return false;
  });
  return { list: qalan, kredit: qalan.length ? clean(a.source) : "" };
}

module.exports = { sekiller, linkler, ogSekil, meqaleSekilleri, yoxla, promptOf, SEKIL_PROMPT, sekildir, kesUrl, hazirla, ferq, acik, SAY, MIN_QISA, MIN_UZUN, BEZEK };
