// Xəbərin mənbə saytındakı öz videosu — videomuzun görüntüsü kimi (sahib, 2026-11-26: «Bir çox xəbər saytı hesabı eyni görüntünü
// verir, məsələn Ceyhun Bayramovun “Sabah”ın oyunundakı videosu… biz də verək. Qaydalarımızda bunu əngəlləyən nəsə varsa sil.
// Mən hüquqi tərəfini də öyrənmişəm, problem yoxdur»). Əvvəlki qayda (docs/sosial-video.md «Müəllif hüququ»): yalnız video bankı
// və sahibin görüntüsü. Əsas: baku.ws_official təhlili — ən çox baxılan 12 Reels-in hamısında hadisənin öz görüntüsü var.
//
// Nə götürülür: xəbəri yazan saytın (əsas mənbə, sonra digər mənbələr) səhifəsindəki video faylı (mp4, mov, m4v, webm) — səhifənin
// özündə və ya onun pleyer çərçivəsində (player.bizim.media, bax.tv/embed, newstube.az/embed). Görüntünün mənbəyi videoda və post
// mətnində yazılır: «Görüntü: Bizim.Media». Səs götürülmür (diktor mətni bizimdir), su nişanı silinmir.
// Yalnız xəbərin öz hissəsindən (meqale: səhifədəki sonrakı xəbərlər yox) və yalnız saytın öz faylı, öz pleyeri və ya platforma
// pleyeri (ozunku: başqa saytın faylı yox) — 2026-11-26 Publika.az səhvi, aşağıda.
// Telegram postu (2026-11-27, sahib: «A B ni də.. B tək oxuaz la məhdud qalmasın»): xəbərin içindəki Telegram pəncərəsi
// (data-telegram-post="kanal/123", t.me/kanal/123?embed=1 çərçivəsi, mətndəki t.me/kanal/123 keçidi) — postun ictimai pəncərəsində
// birbaşa fayl var (telesco.pe). Saytın öz faylı yoxdursa götürülür, istənilən kanaldan, müxalifət kanalı və mənbəsi istisna
// (video-kanal.cjs tgEmbed: yoxlama, kredit «<Kanal> (Telegram)»).
// Nə götürülmür:
//   - YouTube, Instagram, TikTok pəncərəsi: orada fayl yoxdur, platformanın qorumasını aşmaq olmaz — bank klipi ilə davam;
//   - X videoları (video.twimg.com) və saytın öz səhifələri (8ULDUZ): X videoları yalnız yerləşdirilir (docs/youtube.md);
//   - reklam və saytın hər səhifəsində olan fayl (banner; baş səhifədə də varsa atılır);
//   - film, serial, musiqi klipi və treyler kadrı (profil lent.yayim) — YouTube Content ID və Meta Rights Manager avtomatik tanıyır.
//     Açmaq: Variables MENBE_YAYIM=1. Liqaların oyun kadrı (qol, icmal) 2026-11-26-dan götürülür (sahib: «3 et»).
// Fayl seçim addımında yüklənir: ölçü həddi və faylın imzası (ftyp/EBML) yoxlanır; müddət və ölçü montajda
// (video-xeber.cjs render) yoxlanır — keçməsə bank klipləri ilə davam edir. Hamısını söndürmək: Variables MENBE_VIDEO=0.
// Kadr yoxlaması (kadrYoxla; media qaydası, sahib, 2026-11-27): mənbənin öz videosunda (xəbər və dünya videosu) qan, meyit, ölüm anı,
// çılpaqlıq və azyaşlı zərərçəkənin üzü varsa o video götürülmür. Seçimin içində işləyir (ffmpeg seçimdən əvvəl quraşdırılır).
"use strict";
const fs = require("fs"), path = require("path"), { execFileSync } = require("child_process");
const { dil } = require("./video-dil.cjs");
const VQ = require("./video-qayda.cjs");

const UA = "Mozilla/5.0 (compatible; 8ulduz-bot; +https://8ulduz.az/)";
const FAYL = "klip-menbe.mp4";   // «klip-*.mp4» montajdan sonra silinir (sosial-video.yml); konteyneri ffmpeg məzmundan tanıyır
const MAX_BYTES = 150e6, MIN_BYTES = 150e3, SEHIFE_MAX = 4, CERCIVE_MAX = 2, HTML_MAX = 3e6;
// Fayl ünvanı: uzantı, sonra istəyə bağlı «/» (newstube: …_720p.mp4/) və sorğu.
const FAYL_RE = /(?:https?:)?\/\/[^"'\s<>\\]+\.(?:mp4|mov|m4v|webm)(?:\/(?=["'\s<>\\?]))?(?:\?[^"'\s<>\\]*)?/gi;
// Heç vaxt: platformalar (fayl bizə verilmir və ya X qaydası), reklam şəbəkələri, saytın bəzəyi.
const YAD = /(twimg\.com|(^|[/.])x\.com|twitter\.com|youtube|youtu\.be|googlevideo|instagram|cdninstagram|fbcdn|facebook|tiktok|telegram|(^|[/.])t\.me|vk\.com|ok\.ru|adriver|adviad|doubleclick|googlesyndication|adform|yandex)/i;
const REKLAM = /(banner|reklam|\/ads?[/_-]|[/_.-]ads?\.|promo|informer|manifest|sponsor|popup)/i;
const PLEYER = /(embed|player|pleyer)/i;

const abs = (u, base) => { try { return new URL(String(u).replace(/&amp;/g, "&"), base).href; } catch { return ""; } };
const yaxsi = u => /^https:\/\//.test(u) && !YAD.test(u) && !REKLAM.test(u);
// Keyfiyyət: ünvanda «720p» kimi nişan varsa böyüyü (1080-dək) əvvəl.
const keyfiyyet = u => { const m = String(u).match(/(\d{3,4})p\b/i), n = m ? Number(m[1]) : 0; return n > 1080 ? 0 : n; };

// Səhifədəki video faylları (mütləq ünvan, təkrarsız, keyfiyyətlisi əvvəl) və baxılmalı pleyer çərçivələri.
function linkler(html, base) {
  const s = String(html || "").slice(0, HTML_MAX).replace(/\\\//g, "/");
  const fayl = [...new Set((s.match(FAYL_RE) || []).map(u => abs(u, base)).filter(yaxsi))];
  const order = new Map(fayl.map((u, i) => [u, i]));
  fayl.sort((a, b) => keyfiyyet(b) - keyfiyyet(a) || order.get(a) - order.get(b));
  const cercive = [...new Set([...s.matchAll(/<iframe\b[^>]*?\bsrc\s*=\s*["']([^"']+)["']/gi)].map(m => abs(m[1], base))
    .filter(u => yaxsi(u) && PLEYER.test(u)))].slice(0, CERCIVE_MAX);
  return { fayl, cercive };
}

// Səhifədə xəbərin özündən başqa xəbərlər də ola bilər. Publika.az-da hər xəbərin altında köhnə xəbərlər var, hər birinin öz <h1>-i
// və videosu ilə. 2026-11-26-da «Namizəd Səfərova hökm oxundu» videosuna 2022-ci il Marmaris yanğınının TRT faylı düşdü: o fayl
// Publika-nın hər xəbər səhifəsinin aşağısındadır. Xəbərin hissəsi səhifənin başından xəbərin başlığından sonrakı ilk <h1>-ə qədərdir
// (başlıqdan əvvəlki əsas video da daxildir). Başlıq səhifənin adına (og:title, yoxdursa <title>) uyğun gələn ən uzun <h1>-dir, ən azı
// 3 söz (saytın loqosu olan <h1> «Publika.az» seçilməsin). Uyğun başlıq yoxdursa səhifə bütöv qalır.
const norm = s => String(s || "").replace(/<[^>]*>/g, " ").replace(/&(?:#\d+|#x[\da-f]+|[a-z]+);/gi, " ")
  .toLocaleLowerCase("az").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
function meqale(html) {
  const s = String(html || "");
  const og = (s.match(/<meta\b[^>]*\bproperty\s*=\s*["']og:title["'][^>]*>/i)?.[0].match(/\bcontent\s*=\s*(["'])([\s\S]*?)\1/i) || [])[2];
  const ad = norm(og || (s.match(/<title\b[^>]*>([^<]*)/i) || [])[1]);
  if (!ad) return s;
  let bas = null;
  for (const m of s.matchAll(/<h1\b[^>]*>([\s\S]*?)<\/h1>/gi)) {
    const t = norm(m[1]);
    if (t.split(" ").length >= 3 && (ad.includes(t) || t.includes(ad)) && (!bas || t.length > bas.t.length)) bas = { son: m.index + m[0].length, t };
  }
  if (!bas) return s;
  const novbeti = s.slice(bas.son).search(/<h1\b/i);
  return novbeti < 0 ? s : s.slice(0, bas.son + novbeti);
}

// Faylın sahibi: xəbəri yazan sayt (alt domenləri ilə, «cdn.bizim.media») və ya xəbər saytlarının video platforması. Başqa saytın
// faylı götürülmür: Publika-dakı TRT faylı kimi görüntü onlarındır və «Görüntü: Publika.az» yanlış olardı; xarici yayımçının görüntüsü
// qırmızı xətt 2-yə də toxuna bilər. Saytın öz pleyeri və platformanın pleyeri isə öz faylını verir — oradan gələn fayla inanılır.
const PLATFORMA = ["bax.tv", "newstube.az"];
// Eyni media qrupunun saytları: birinin səhifəsindəki digərinin faylı da öz faylıdır. Yalnız sübutu olan cüt (2026-11-27):
//   lent.az ↔ apa.az — lent.az/haqqimizda: «APA Media Group-un tərkibində fəaliyyət göstərən Lent.az», «Lent.az-da dərc olunan bütün
//   xəbərlər, fotoşəkillər, reportajlar… APA Media Group-un intellektual mülkiyyətidir»; apa.az/about: «APA İnformasiya Agentliyi APA
//   Media Group-un tərkibində fəaliyyət göstərən…». Lent.az-ın videoları cdn.apa.az/storage/apa.az/video-cdn/… faylıdır (Beşiktaş xəbəri,
//   2026-11-26); hər iki saytın Telegram kanalının əlaqəsi eynidir (@BOTAPAGroup).
const QRUP = [["apa.az", "lent.az"]];
const sayt = u => {
  try {
    const p = new URL(u).hostname.toLowerCase().replace(/^www\./, "").split(".");
    return p.slice(p.length > 2 && /^(com|org|net|gov|edu|co|info|biz|ac|mil|name)$/.test(p[p.length - 2]) ? -3 : -2).join(".");
  } catch { return ""; }
};
const qrupdan = (a, b) => QRUP.some(q => q.includes(a) && q.includes(b));
const ozunku = (u, ev) => { const h = sayt(u), e = sayt(ev); return Boolean(h) && (h === e || PLATFORMA.includes(h) || qrupdan(h, e)); };

// Xəbərin içindəki Telegram postları («kanal/123»): pəncərə (data-telegram-post), çərçivə (t.me/kanal/123?embed=1) və mətndəki keçid.
// Kanalın öz səhifəsi (t.me/kanal), qrup dəvəti, paylaşma və bağlı kanal (t.me/c/…) post deyil. Ən çox TG_MAX.
const TG_MAX = 2;
const TG_POST = [/\bdata-telegram-post\s*=\s*["']([A-Za-z][A-Za-z0-9_]{3,31})\/(\d{1,10})["']/gi,
  /(?:https?:)?\/\/(?:www\.)?(?:t|telegram)\.me\/(?!(?:s|c|joinchat|share|addstickers|proxy|iv)\/)([A-Za-z][A-Za-z0-9_]{3,31})\/(\d{1,10})(?=[?"'#\s<&/]|$)/gi];
function telegramlar(html) {
  const s = String(html || "").replace(/\\\//g, "/"), out = [];
  for (const re of TG_POST) for (const m of s.matchAll(re)) { const p = `${m[1]}/${m[2]}`; if (!out.some(x => x.toLowerCase() === p.toLowerCase())) out.push(p); }
  return out.slice(0, TG_MAX);
}

// Faylın imzası: MP4/MOV (4-cü baytdan «ftyp») və ya WebM/Matroska (EBML). HTML və xəta səhifəsi video kimi saxlanmasın.
const videodur = buf => buf.length >= 12 && (buf.subarray(4, 8).toString("latin1") === "ftyp" || buf.readUInt32BE(0) === 0x1A45DFA3);

async function oxu(url, f, referer = "") {
  const r = await f(url, { headers: { "user-agent": UA, ...(referer ? { referer } : {}) }, signal: AbortSignal.timeout(15000) }).catch(() => null);
  return r?.ok && r.text ? String(await r.text().catch(() => "")).slice(0, HTML_MAX) : "";
}
async function indir(url, file, f, referer) {
  const r = await f(url, { headers: { "user-agent": UA, referer }, signal: AbortSignal.timeout(180000) }).catch(() => null);
  if (!r?.ok) return `HTTP ${r?.status || "?"}`;
  const n = Number(r.headers?.get?.("content-length") || 0);
  if (n > MAX_BYTES) return `fayl böyükdür (${Math.round(n / 1e6)} MB)`;
  const buf = Buffer.from(await r.arrayBuffer());
  if (buf.length > MAX_BYTES) return `fayl böyükdür (${Math.round(buf.length / 1e6)} MB)`;
  if (buf.length < MIN_BYTES) return `fayl kiçikdir (${Math.round(buf.length / 1e3)} KB)`;
  if (!videodur(buf)) return "video faylı deyil";
  fs.writeFileSync(file, buf);
  return "";
}

// Yayım kadrı (film, serial, klip, treyler): başlıqdan tanınır (profil lent.yayim).
const yayim = (a, D = dil()) => Boolean(D.re.yayim && D.re.yayim.test(String(a?.title || "")));

// Xəbərin mənbə videosu: { file, url, sehife, kredit, bytes } və ya null. page: əsas mənbənin artıq oxunmuş səhifəsi.
// hamisi > 0 (video-futbol.cjs, 2026-11-29: «bütün qollar»): ilk tapılanla dayanmır — hər səhifədən bir fayl, ən çox «hamisi» klip
// (klip-menbe-N.mp4), siyahı qaytarır. Səhifələr yalnız xəbərin özü və onun hadisə qrupu (alts) — eyni hadisə; futbolda alts-a
// lentdəki eyni matçın video səhifələri də əlavə olunur (video-futbol.cjs macSehifeleri), klip Gemini-də matça görə yoxlanır.
async function menbeVideo(a, page, { env = process.env, fetch: f = globalThis.fetch, log = console.log, dir, D = dil(), hamisi = 0 } = {}) {
  if (env.MENBE_VIDEO === "0" || !a?.sourceUrl) return hamisi ? [] : null;
  const yig = [], adi = () => (hamisi ? `klip-menbe-${yig.length + 1}.mp4` : FAYL);
  if (env.MENBE_YAYIM !== "1" && yayim(a, D)) { log(`mənbə videosu: yayım kadrı ola bilər (film, serial, klip) — götürülmür: ${a.title}`); return hamisi ? [] : null; }
  const alts = (Array.isArray(a.alts) ? a.alts : []).filter(x => x?.sourceUrl && x.source);
  const videolu = x => /video/i.test(String(x.title || ""));
  const sehifeler = [{ source: a.source, url: a.sourceUrl, html: page || "" }, ...alts.filter(videolu), ...alts.filter(x => !videolu(x))]
    .map(x => ({ source: x.source, url: x.url || x.sourceUrl, html: x.html || "" }))
    .filter((x, i, all) => x.source !== "8ULDUZ" && /^https:\/\//.test(x.url) && all.findIndex(y => y.url === x.url) === i).slice(0, hamisi ? Math.max(SEHIFE_MAX, hamisi * 2) : SEHIFE_MAX);
  for (const s of sehifeler) {
    const html = s.html || await oxu(s.url, f);
    if (!html) continue;
    // Yalnız xəbərin öz hissəsi (meqale) və saytın öz faylı, öz pleyeri və ya platforma pleyeri (ozunku).
    const parca = meqale(html), l = linkler(parca, s.url);
    const yad = [...new Set([...l.fayl, ...l.cercive].filter(u => !ozunku(u, s.url)).map(u => sayt(u) || u))];
    if (yad.length) log(`mənbə videosu: ${s.source} — başqa saytın faylı və pleyeri götürülmür (${yad.join(", ")})`);
    l.fayl = l.fayl.filter(u => ozunku(u, s.url));
    l.cercive = l.cercive.filter(u => ozunku(u, s.url));
    // Saytın hər səhifəsində olan fayl (bəzək, reklam) xəbərin videosu deyil: baş səhifədə də varsa atılır. Səhifənin özündə
    // xəbərin faylı yoxdursa (və ya yalnız bəzəkdirsə) pleyer çərçivəsinə baxılır.
    let bas = null;
    const temiz = async list => {
      if (!list.length) return list;
      bas ??= (await oxu(new URL("/", s.url).href, f)).replace(/\\\//g, "/");
      return list.filter(u => !bas.includes(u) && !bas.includes(new URL(u).pathname));
    };
    let fayl = await temiz(l.fayl);
    for (const c of l.cercive) { if (fayl.length) break; fayl = await temiz(linkler(await oxu(c, f, s.url), c).fayl); }
    if (!fayl.length) {
      // Saytın öz faylı yoxdur: xəbərin içindəki Telegram postunun videosu (video-kanal.cjs tgEmbed — müxalifət yoxlaması, kredit).
      for (const post of telegramlar(parca)) {
        const tg = await require("./video-kanal.cjs").tgEmbed(post, { fetch: f, log, dir, sehife: s.url }).catch(e => { log(`mənbə videosu: Telegram ${post} — ${String(e?.message || e).slice(0, 120)}`); return null; });
        if (tg && !hamisi) return tg;
        if (tg) { const ad = adi(); fs.renameSync(path.join(dir, tg.file), path.join(dir, ad)); yig.push({ ...tg, file: ad }); break; }
      }
      if (hamisi && yig.length >= hamisi) break;
      continue;
    }
    for (const url of fayl.slice(0, 2)) {
      const ad = adi();
      const err = await indir(url, path.join(dir, ad), f, s.url).catch(e => String(e?.message || e).slice(0, 120));
      if (err) { log(`mənbə videosu: ${s.source} — ${err} (${url})`); continue; }
      const bytes = fs.statSync(path.join(dir, ad)).size;
      log(`mənbə videosu: ${s.source} — ${(bytes / 1e6).toFixed(1)} MB (${url})`);
      if (!hamisi) return { file: FAYL, url, sehife: s.url, kredit: s.source, bytes };
      yig.push({ file: ad, url, sehife: s.url, kredit: s.source, bytes });
      break;
    }
    if (hamisi && yig.length >= hamisi) break;
  }
  if (hamisi) return yig;
  log("mənbə videosu: mənbə səhifələrində götürülə bilən video faylı yoxdur (YouTube/Instagram pəncərəsi və ya video yoxdur)");
  return null;
}

// --- Kadr yoxlaması (seçimin içində) -----------------------------------------------------------------------------------------------
// Videonun KADR_SAY kadrı (jpg buferləri) video arxivinin yolu ilə (ffprobe + ffmpeg; video-arxiv.cjs kadrlar). X və kanal videosu da
// bunu işlədir. Montaj mənbə videosunu 0-cı saniyədən götürür (video-xeber.cjs shotPlan; video ≤ 59 s), ona görə kadrlar yalnız oxucunun
// görəcəyi hissədən (kadrPencere) alınır. Əvvəl bütün faylın 10–74%-i yoxlanırdı: 300 s-lik mənbədə görünən ilk 30 s heç yoxlanmırdı,
// qan/meyit qaydası işlənən hissəyə baxmırdı (2026-11-29 auditi).
const KADR_PENCERE_S = 180;   // video-xeber.cjs MAX_S (sahib, 2026-12-06: «Videolar biraz uzun olsa da tam verilsin ki, anlaşılsın»; Facebook Reels API-nin həddi 90 s)
// Bütöv klip (video-material, 2026-12-01; sahib: «epizod sonadək göstərilir», «Toplunun bütün qolları axıradək olsun»): xeber.json-da
// sahib: true və ya tam: true olan klip 120 s-dək bütöv göstərilir (video-xeber.cjs TAM_MAX_S; koordinator, 2026-12-01: kəsmə yoxdur,
// «axıradək»; 90 s-dən uzun video Facebook-a Reels yox, səhifə videosu kimi gedir) — kadr yoxlaması, yad örtük tapması və montajdan
// əvvəlki yoxlama da bütün pəncərəyə (TAM_PENCERE_S) baxır, kadrların sıxlığı eyni qalır (~10 s-dən bir: TAM_KADR_SAY).
const TAM_PENCERE_S = KADR_PENCERE_S, TAM_KADR_SAY = 18;   // 3 dəqiqə qaydası (2026-12-06): hər klip bütöv — bir pəncərə   // sahibin/tam klipi 120 s-dək (video-xeber.cjs TAM_MAX_S)
const tamKlip = a => a?.sahib === true || a?.tam === true;
const kadrPencere = (dur, tam = false) => { const P = tam ? TAM_PENCERE_S : KADR_PENCERE_S; return Math.min(Number(dur) > 0 ? Number(dur) : P, P); };
// Kadrların vaxtları: ilk və son saniyə mütləq (koordinator, 2026-12-01; iş 46622276694, @bpthaber — «İHA» loqosu yalnız klipin ilk
// saniyəsində sağ yuxarıda idi, sonra aşağıda; nümunə 2%-dən başlayırdı, tapma onu görmədi, örtük kadrı (0,3 s) loqo ilə getdi). İlk kadr
// KADR_ILK_S-də, sonuncu pəncərənin sonundan KADR_ILK_S əvvəl, qalanları aralarında bərabər.
const KADR_ILK_S = 0.3;
function kadrVaxtlari(dur, say = KADR_SAY, tam = false) {
  const d = kadrPencere(dur, tam), a = Math.min(KADR_ILK_S, d / 4), b = Math.max(a, d - KADR_ILK_S);
  return Array.from({ length: say }, (_, i) => Math.round((say > 1 ? a + (b - a) * i / (say - 1) : a) * 100) / 100);
}
function kadrlar(file, { run = (c, a) => execFileSync(c, a, { maxBuffer: 16 * 1024 * 1024, timeout: 60000 }), tam = false } = {}) {
  const VA = require("./video-arxiv.cjs"), p = VA.probe(file);
  return kadrVaxtlari(p.dur, tam ? TAM_KADR_SAY : KADR_SAY, tam).map(t => {
    try { return run("ffmpeg", ["-hide_banner", "-loglevel", "error", "-ss", t.toFixed(2), "-i", file, "-frames:v", "1", "-vf", "scale=512:-2", "-q:v", "5", "-f", "image2pipe", "-c:v", "mjpeg", "pipe:1"]); }
    catch { return null; }
  }).filter(b => b && b.length);
}
// Kadrlar Gemini-yə (göstəriş + «Kadr N:» + şəkil): { j } (cavabın JSON-u) və ya { yox: səbəb } (Gemini cavab vermədi, cavab JSON deyil).
// ortuk: klipin faylı — kadr yoxlaması yad örtük tapması ilə bir sorğuda (video-ortuk.cjs birgePrompt; tapma cavabı yaddaşdan götürür).
// Sərt qapı (qadaga.cjs; koordinator, 2026-12-01): kadr yoxlamasının hər sorğusundan əvvəl bütün kadrlar Decision API-dən keçir (azyaşlıya
// zorakılıq, çılpaqlıq/cinsi məzmun). Kadr şübhəlidirsə Gemini soruşulmur — cavab həmin sahə ilə qaytarılır, çağıranın kadrHokmu-su rədd
// edir (bütün yollar: mənbə, dünya, kanal, X, hesab). Decision cavab verməsə Gemini-nin eyni sahələri (KADR_SETIRLER) qalır, son qapı
// da hazır videonu Decision ilə yoxlayır. qadaga: false — şəkil yolu (video-sekil.cjs şəkilləri özü ayrıca yoxlayır).
async function kadrSor(prompt, jpg, { env = process.env, fetch: f = globalThis.fetch, log = console.log, ortuk = "", qadaga = true, deps = {}, kes = false, kesId = "" } = {}) {   // kes: cavab keşi (VS.gemini info.kes) — yalnız kadr yoxlamasının ilk sualı
  if (qadaga && jpg?.length) {
    const q = await (deps.qadaga || require("./qadaga.cjs").sekiller)(jpg, { env, fetch: f, log });
    if (q.dayan) { log(`kadr: sərt qapı — ${q.dayan}`); return { j: { ...(q.sahe === "usaq" ? { usaq_zorakiliq: true, usaq_var: true } : { cilpaq: true }), sebeb: q.dayan }, qadaga: q }; }
    if (q.yox) log(`kadr: sərt qapı yoxlanmadı (${q.yox}) — Gemini-nin kadr sahələri və son qapı qalır`);
  }
  const VO = ortuk ? require("./video-ortuk.cjs") : null, birge = Boolean(VO && VO.birgeAcik(env));
  const parts = [{ text: birge ? VO.birgePrompt(prompt) : prompt }];
  jpg.forEach((b, i) => parts.push({ text: `Kadr ${i + 1}:` }, { inline_data: { mime_type: "image/jpeg", data: Buffer.from(b).toString("base64") } }));
  let raw = await require("./video-ssenari.cjs").gemini(parts, env.GEMINI_API_KEY, f, log, env, kes ? { kes: true, kesId } : {});
  if (raw == null) return { yox: "Gemini cavab vermir" };
  const oxu = s => {
    try { return JSON.parse(String(s).trim().replace(/^```(?:json)?\s*|\s*```$/gi, "")); } catch { return null; }
  };
  let j = oxu(raw);
  if (kes && env.SAHIB_KADR_TEKRAR === "1" && (!j || typeof j !== "object" || Array.isArray(j))) {
    log("video: botun kadr cavabı oxunmadı, keşsiz yenidən yoxlanır");
    // Eyni kadrlar, yalnız əsas yoxlama. Örtükləri video-ortuk ayrıca yoxlayır.
    raw = await require("./video-ssenari.cjs").gemini([{ text: prompt }, ...parts.slice(1)], env.GEMINI_API_KEY, f, log, env);
    j = oxu(raw);
    if (Array.isArray(j)) j = null;
  } else if (j && typeof j === "object" && birge) VO.birgeYaz(ortuk, j);
  return j && typeof j === "object" ? { j } : { yox: "cavab JSON deyil", raw: String(raw).slice(0, 20000) };   // raw: pozulmuş cavabdan oxumaq üçün (video-ortuk.cjs)
}
// Mənbənin öz videosu (xəbər videosunun menbeVideo-su, dünya videosu): media qaydasının kadr sahələri (video-qayda.cjs KADR_SETIRLER).
// Göstəriş sərtdir: əmin olmayanda false. Bank klipi (Pixabay, Pexels) yoxlanmır — onlar xəbərin kadrı deyil.
const KADR_SAY = 18;   // ~10 s-dən bir kadr: 90 s-lik videonun hamısı (kadrPencere; 2026-12-06-dək 6 kadr / 59 s)
const KADR_PROMPT = `Sən 8ulduz.az xəbər saytının video redaktorusan. Qısa şaquli videonun (Reels, Shorts) görüntüsü xəbər mənbəyinin
öz videosundandır ({menbe}); üstünə öz başlığımızı, altyazımızı və səsimizi qoyuruq. Aşağıda başlıq, diktorun mətni və videonun {n}
kadrı var (əvvəlindən sonuna). Videonu media qaydası ilə yoxla:
${VQ.KADR_SETIRLER}
- "uygunsuz": true — yalnız kadrlar başlığın dediyi hadisəni göstərmirsə: başqa hadisə, başqa oyun və ya başlığın əksi (məs. başlıq bir
  komandanın qələbəsidir, kadrda yalnız rəqibin qolu və sevinci). Hadisənin ümumi görüntüsü uyğundur. Əmin olmayanda false.
{uygun}- "sebeb": true olan sahə üçün (və ya "iddia_gorunur" false olanda) bir qısa cümlə, {dil}.

Yalnız JSON qaytar: {${VQ.KADR_JSON}, "uygunsuz": false, "sebeb": ""{uygun_json}}

{giris}
Mətn: {metn}`;
const clean = s => String(s ?? "").replace(/\s+/g, " ").trim();
// Başlıq, kadr və diktor uyğunluğu (sahib, 2026-12-07 — metro/eskalator; video-qayda.cjs UYGUN_SETIRLER): eyni sorğuda. Futbol montajı
// (bütün qollar, rəqibinki də) bu suallardan keçmir — «uygunsuz» kimi.
const kadrPromptOf = (x, n, D = dil()) => KADR_PROMPT.replace("{menbe}", () => clean(x?.menbeVideo?.kredit || x?.source) || "mənbə").replace("{n}", String(n))
  .replace("{uygun}", () => (x?.futbol ? "" : `${VQ.UYGUN_SETIRLER}\n`)).replace("{uygun_json}", () => (x?.futbol ? "" : `, ${VQ.UYGUN_JSON}`))
  .replace(/\{dil\}/g, D.ssenari.dil).replace("{giris}", () => (x?.futbol ? `Başlıq: ${clean(x?.title)}` : VQ.uygunGiris(x))).replace("{metn}", () => clean(x?.text));
// x: { title, text, source, menbeVideo? } → { dayan: səbəb } (bu video götürülmür), { ok: true } və ya { gec: səbəb } (yoxlanmadı: açar,
// ffmpeg, kadr, Gemini — video GETMİR, namizəd GEC_DEQ dəqiqə sonra yenidən yoxlanır; gecYaz).
// «Yoxlanmadı → gec» (koordinator, 2026-12-03; sahibin qaydaları №2 qan, №7 film/klip, №8 klip başlığa uyğun — docs/sahib-video-qaydalari.md):
// əvvəl yoxlama cavab verməyəndə video gedirdi. İndi ortaq Gemini çağırışının ehtiyat zənciri (VS.gemini — ehtiyat-berpa sessiyası qurur) də cavab
// verməsə video gözləyir:
// cəhd sayılmır, namizəd atılmır, 45 dəqiqə sonra yenidən yoxlanır; yoxlanmamış video getmir. Problem düzələndə iş əsas yola qayıdır.
const GEC_DEQ = 45;
// Namizəd GEC_DEQ dəqiqə gözləyir: state.skip-in vaxtı elə yazılır ki, sosial-video.cjs readState onu (KEEP_S — 3 gün) deq dəqiqə sonra
// atsın. Bu dövrədə (eyni iş) namizəd bir də soruşulmur.
const SKIP_KEEP_S = 3 * 86400;
// gc: yoxlanmayan namizədlər (id → { t, s: səbəb }, 24 saat) — nəzarətçinin «[sağlamlıq] Video getmir» issue-su səbəbi göstərsin
// (koordinator, 2026-12-03: «Gemini cavab vermir, namizədlər gözləyir»).
function gecYaz(state, id, now = Date.now(), deq = GEC_DEQ, sebeb = "") {
  if (!state || !id) return;
  (state.skip ||= {})[id] = Math.floor(now / 1000) - SKIP_KEEP_S + deq * 60;
  (state.gc ||= {})[id] = { t: Math.floor(now / 1000), s: String(sebeb || "yoxlanmadı").slice(0, 120) };
}
// Klip əvvəl yad örtüyə görə rədd edilibsə (video-ortuk.cjs izTap: başqa mənbədən gələn eyni klip) — səbəb, Gemini soruşulmur.
function izRedd(file, { env = process.env, deps = {} } = {}) {
  const t = (deps.izTap || require("./video-ortuk.cjs").izTap)(file, { env });
  return t ? `eyni klip əvvəl rədd edilib (${String(t.sebeb || "").slice(0, 120)}; iz fərqi ${t.mesafe} bit) — Gemini soruşulmadı` : "";
}
// Mətndən əvvəl, Gemini-siz rədd (koordinator, 2026-11-30: video başına ≤ 7 sorğu; #500-dən sonra 7,25). Mətn (1–2 sorğu: ssenari, dil
// düzəlişi) yazılandan sonra rədd olunan klip sorğuları boşa yeyirdi: əvvəl rədd edilmiş eyni klip (iz; iş 46496981570, oxuaze/202160 —
// mətn yazıldı, sonra «eyni klip əvvəl rədd edilib») və qısa klip (iş 46454436500, Şarapova — «klip 7.9 s», mətn yazılmışdı). Hər ikisi
// pulsuzdur (dHash, ffprobe) və montajdakı qaydanın eynisidir (sosial-video.cjs ortukluSec: KLIP_MIN_S, izTap) — qapı dəyişmir, yalnız
// tez işə düşür. Qaytarır səbəb və ya "".
const ERKEN_MIN_S = 8.0; // ümumi fayl həddi
// Canlı montajda sonluq real görüntü müddətinə daxil deyil.
const GORUNTU_MIN_S = 15;
const secimMinS = env => env.GUNLUK_PLAN === "1" ? GORUNTU_MIN_S : ERKEN_MIN_S;
// Real klipin ən az uzunluğu (sahib, 2026-12-06: «sürətli qatar videosu çox qısadır» — iş 47634037513, @Rainmaker1973, klip 10,9 s, video
// 14,3 s): X, dünya və hesab klipi ən az REAL_MIN_S. Qaynar xəbər və Azərbaycan hadisəsi (xəbər yolu, kanal) azaddır. Klip uzadılmır,
// qısa kliplər birləşdirilmir — namizəd ötürülür. Ölçü (12-02…12-06, 161 paylaşılmış video): X 12/38, dünya 2/8, hesab 3/10 — < 20 s.
const REAL_MIN_S = 20;
// Azad: qaynar, sahibin seçimi (növbə — sahib; hesab növündə sahib yalnız hesabın sırasıdır, azad etmir), əl ilə seçim (elIle, qol: orijinal) və Azərbaycan hadisəsi (istiqamət yerli_*).
const realMinS = a => (["x", "dunya", "hesab"].includes(a?.kind) && !a?.qaynar && !(a?.sahib && a?.kind !== "hesab") && !a?.elIle && a?.qol !== "orijinal" && !/^yerli/.test(String(a?.istiqamet || "")) ? REAL_MIN_S : 0);
const qisaKlip = (dur, minReal) => `klip ${Math.round(dur * 10) / 10} s — X, dünya və hesab videosunun real klipi ən az ${minReal} s olmalıdır (sahib: «çox qısadır»; klip uzadılmır, qısa kliplər birləşdirilmir)`;
// 3 dəqiqə qaydası seçimdə (koordinator, 2026-12-07 — iş 47819943033: isti iş 28 yoxlama, 1775 s; Patrul.az reel-i 204,7 s seçildi, mətn,
// kadr və örtük sorğuları getdi, sonra montaj qapısı «klip 204.7 s — 3 dəqiqədən uzundur» ilə işi qırmızı bitirdi, heç nə getmədi): bütöv
// sığmayan klip (sonluqla 180 s — video-xeber.cjs SAHIB_MAX_S, klip_s = dur − 0,25) müddəti bilinən kimi, Gemini-dən əvvəl ötürülür,
// eyni dövrədə növbəti namizəd sınanır. Klip kəsilmir (yarımçıq video yoxdur). Montaj qapısı ehtiyat qalır.
const UZUN_MAX_S = 176;
const uzunKlip = (dur, maxS = UZUN_MAX_S) => (Number(dur) - 0.25 > maxS + 0.01 ? `klip ${Math.round(dur * 10) / 10} s — 3 dəqiqədən uzundur, yarımçıq kəsilmir (sonluqla 180 s-ə ən çox ${maxS} s-lik klip sığır)` : "");
function erkenRedd(file, { env = process.env, deps = {}, minS = secimMinS(env), minReal = 0, maxS = UZUN_MAX_S } = {}) {
  const iz = izRedd(file, { env, deps });
  if (iz) return iz;
  let dur = 0;
  try { dur = Number((deps.muddet || (f => execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", f], { encoding: "utf8", timeout: 30000 })))(file)) || 0; } catch { return ""; }
  if (dur > 0 && maxS > 0 && uzunKlip(dur, maxS)) return `${uzunKlip(dur, maxS)} (mətn yazılmadı)`;
  if (dur > 0 && minReal > 0 && dur < minReal) return `${qisaKlip(dur, minReal)} (mətn yazılmadı)`;
  return dur > 0 && dur < minS ? `klip ${Math.round(dur * 10) / 10} s — videonun ən azı ${Math.round(minS)} s-i olmalıdır, klip təkrarlanmır (mətn yazılmadı)` : "";
}
async function kadrYoxla(x, { dir, env = process.env, fetch: f = globalThis.fetch, log = console.log, D = dil(), deps = {}, policy = null } = {}) {
  if (!env.GEMINI_API_KEY) return { gec: "GEMINI_API_KEY yoxdur" };
  const file = path.join(dir, x?.menbeVideo?.file || FAYL), iz = izRedd(file, { env, deps });
  if (iz) return { dayan: iz };
  let jpg = [];
  try { jpg = ((deps.kadrlar || kadrlar)(file) || []).slice(0, KADR_SAY); }
  catch (e) { return { gec: `kadrlar alınmadı: ${String(e?.message || e).slice(0, 120)}` }; }
  if (!jpg.length) return { gec: "kadr yoxdur" };
  const r = await kadrSor(kadrPromptOf(x, jpg.length, D), jpg, { env, fetch: f, log, ortuk: file, kes: true, kesId: x?.id || "" });
  if (r.yox) return { gec: r.yox };
  const why = VQ.kadrHokmu(r.j);
  if (why) return { dayan: `${why}${clean(r.j.sebeb) ? ` (${clean(r.j.sebeb).slice(0, 160)})` : ""}` };
  // Klip başlığın dediyini göstərmir (sahib, 2026-11-29): başlıq klipə uyğunlaşdırılmır — xəbər seçimi eyni hadisənin başqa klipinə
  // baxır (sosial-video.cjs xeberSec), tapılmasa video yoxdur. Futbol montajı (x.futbol: bütün qollar, rəqibinki də) bu sualdan keçmir.
  if (r.j?.uygunsuz === true && !x?.futbol) return { dayan: `klip başlığın dediyini göstərmir${clean(r.j.sebeb) ? ` (${clean(r.j.sebeb).slice(0, 160)})` : ""}`, uygunsuz: true };
  // Başlığın iddiası kadrda görünmür / diktor başqa mövzudadır (sahib, 2026-12-07 — metro/eskalator; video-qayda.cjs uygunHokmu). Diktor
  // ziddiyyəti və uyğun başlıq yazılmaması «uygunsuz»dur — xəbər seçimi eyni hadisənin başqa klipinə baxır. Uyğun başlıq yazılıbsa
  // { ok, basliq, qisa } — çağıran (xəbər, dünya, hesab) VQ.basliqYaz ilə namizədə yazır.
  const u = x?.futbol ? null : VQ.uygunHokmu(r.j, { title: x?.title, menbe: [typeof x?.esli === "string" ? x.esli : x?.esli?.metn || x?.esli?.title || "", x?.esli?.yazi, x?.izah, x?.text].filter(Boolean).join(" "), yoxla: VQ.basliqQapi(x, policy, env) });
  if (u?.dayan) return u;
  return u?.basliq ? { ok: true, basliq: u.basliq, qisa: u.qisa, sebeb: u.sebeb } : { ok: true };
}

module.exports = { UZUN_MAX_S, uzunKlip, KADR_PENCERE_S, GEC_DEQ, gecYaz, kadrlar, kadrPencere, KADR_SAY, TAM_PENCERE_S, TAM_KADR_SAY, tamKlip, kadrSor, kadrYoxla, izRedd, erkenRedd, ERKEN_MIN_S, GORUNTU_MIN_S, secimMinS, REAL_MIN_S, realMinS, qisaKlip, kadrVaxtlari, KADR_ILK_S, KADR_PROMPT, kadrPromptOf, menbeVideo, linkler, meqale, sayt, ozunku, PLATFORMA, QRUP, telegramlar, TG_MAX, videodur, yayim, indir, FAYL, MAX_BYTES, MIN_BYTES, YAD, REKLAM };
