// Dünya videoları Azərbaycan dilində (sahib, 2026-11-26: «dünya saytlarından lazım olan tipli videoları götürüb tərcümə ilə azərbaycan
// dilində verilsin», «müəyyən etdiyin istiqamətlərə ən uyğun və keyfiyyətli dünya mənbələrinin tapılmasını, qoşulmasını, istifadəni
// təmin et. Say kifayətdən artıq olsun»). İstiqamətlər (sahib, 2026-11-26, «hamısına bəli»; docs/sosial-video.md «Video mövzuları»)
// böyük Azərbaycan Instagram hesablarının ən çox baxılan Reels-lərinin 15 istiqamətidir, nömrələr eynidir (ISTIQAMET). Dünya videosunda
// yerli olmayanlar: önə qəzalar, ekstremal hadisələr, xarici futbol, avto yarışlar və yarış qəzaları, sonra polis, insan hekayəsi,
// tanınmış adamlar, Türkiyə, konsert, hava hadisəsi, texnologiya, fırıldaq. Heyvan, təbiət, kosmos yoxdur («nə heyvan nə təbiət nə
// kosmos»): heyvan yalnız insan hadisəsinin içində (şəhərdə qaçan şir — hadisədir), heyvan faktı və sənədli kadr yox.
//
// Mənbələr: .github/video-dunya.json — hər biri yoxlanmış siyahı ünvanı (RSS, MRSS, Atom, video sayt xəritəsi, HTML siyahı, JSON)
// və birbaşa video faylı verən sayt. Yeni mənbə = fayla bir sətir, kod dəyişmir.
// Axın (sosial-video.cjs dunyaSec): növbə ilə bir neçə mənbənin təzə videoları oxunur → faylı tapılanlar namizəddir → Gemini bir
// sorğuda istiqamətə ən uyğununu seçir, Azərbaycan dilində başlıq və diktor mətni yazır (yalnız mənbədəki faktlar; rəqəm yoxlanır,
// saytın qaydası — qırmızı xətt 2 — həm mənbə mətninə, həm tərcüməyə, media qaydası tərcüməyə tətbiq olunur) → fayl yüklənir (video-menbe.cjs) →
// kadrlar yoxlanır (video-menbe.cjs kadrYoxla: qan, çılpaqlıq, azyaşlının üzü) → montaj.
// Videoda mənbə yazılır («Mənbə: …», «Görüntü: …»), səs və altyazı bizimdir. YouTube/Instagram pəncərəsi, yayım kadrı götürülmür.
// Qayda (policy) məcburidir: sosial-video.cjs onu saytın qaydasından verir (app.policyViolation, assets/content-policy.js). Qaydasız
// çağırış xətadır — xarici mənbənin mətni yoxlanmadan videoya düşə bilməz.
"use strict";
const fs = require("fs"), path = require("path"), crypto = require("crypto");
const S = require("./social.cjs");
const VS = require("./video-ssenari.cjs");
const VE = require("./video-eman.cjs");
const VTK = require("./video-tekrar.cjs");
const M = require("./video-menbe.cjs");
const VQ = require("./video-qayda.cjs");
const VY = require("./video-yazi.cjs");
const XI = require("./video-x-isti.cjs");
const { dil, istiqamet, cixarilir } = require("./video-dil.cjs");

const FAYL = path.join(__dirname, "..", "video-dunya.json");
// İstiqamətlər sahibin nömrələri ilə (2026-11-26; xəbər videosunda profilin lent.ceki.guclu siyahısı eyni sıradadır). Dünya videosunda
// yerli istiqamətlər (1 ordu, 7 sakin şikayəti, 9 yerli idman) yoxdur; DUNYA_ISTIQAMET — Gemini-yə vaciblik sırası.
const ISTIQAMET = {
  1: "ordu, şəhid, qazi", 2: "tanınmış adamın həyatı və itkisi (vəfat, dəfn, qəza)", 3: "insan hekayəsi, xeyirxahlıq, itkin tapıldı",
  4: "polis və cinayət (saxlanılma, oğurluq, dələduzluq, kamera görüntüsü)", 5: "fırıldaq və istehlakçı xəbərdarlığı",
  6: "avto və digər qəzalar (yol, təyyarə, qatar, gəmi, yanğın, partlayış, uçqun)", 7: "sakin şikayəti və şəhər problemi",
  8: "faktiki hava hadisəsi (qar, sel, sürüşmə, külək zərəri; proqnoz yox)", 9: "yerli idman",
  10: "xarici futbol (Çempionlar Liqası, böyük klublar, Türkiyə futbolu, ulduz futbolçular)",
  11: "avto yarışlar və yarış qəzaları (Formula 1, MotoGP, ralli, drift, motokross)", 12: "konsert və şou", 13: "Türkiyədən viral hadisə",
  14: "texnologiya və oyun", 15: "ekstremal hadisələr (xilasetmə, son anda qurtulma, təhlükəli an, təbii fəlakətin anı, rekord)",
};
const DUNYA_ISTIQAMET = [6, 15, 10, 11, 4, 3, 2, 13, 12, 8, 14, 5];
const UA = "Mozilla/5.0 (compatible; 8ulduz-bot; +https://8ulduz.az/)";
const NOVLER = ["rss", "mrss", "atom", "sitemap", "html", "json"];
const MENBE_SAY = 6, MENBE_NAMIZED = 4, NAMIZED_MAX = 10, SEHIFE_SAY = 12, MAX_AGE_H = 96, SOURCE_MAX = 3500;
const clean = S.clean;
const num = (v, d) => (Number.isFinite(Number(v)) && String(v ?? "").trim() !== "" ? Number(v) : d);
const kohne = env => env.VIDEO_TEZLIK === "kohne";   // tezlik: sosial-video.cjs options (2026-11-29: saatda 3–4; köhnə — bir dəyişənlə)

// --- Mənbə siyahısı --------------------------------------------------------------------------------------------------------------
// { ad, dil, lent, nov, sec? (HTML siyahıda və sayt xəritəsində video səhifəsinin ünvan nümunəsi), json? (JSON-un sahələri),
//   istiqamet: [DUNYA_ISTIQAMET-dən nömrələr], sertler (istifadə şərti, saytın özündə yazıldığı kimi), aktiv? (false — söndürülüb) }.
// Mənbəyə xas (yoxlamada lazım olub): fayl: "jsonld" — fayl səhifənin JSON-LD contentUrl-idir (səhifədə başqa videoların faylı da var);
//   atla — bu nümunəyə uyğun fayl götürülmür (saytın hər səhifəsindəki fayl, həddən iri keyfiyyət); deyis: [a, b] — fayl ünvanında
//   a → b (daha iri keyfiyyət eyni yolda); sehife: false — fayl yalnız siyahıdan (səhifədə başqa xəbərin videosu görünür).
function kecerli(m) {
  if (!m || typeof m !== "object") return "obyekt deyil";
  if (!clean(m.ad) || m.ad.length > 40) return "ad";
  if (!/^[a-z]{2,3}$/.test(String(m.dil || ""))) return "dil";
  if (!/^https:\/\/[^\s]+$/.test(String(m.lent || ""))) return "lent https olmalıdır";
  if (!NOVLER.includes(m.nov)) return "növ";
  for (const k of ["sec", "atla"]) if (m[k] != null) { try { new RegExp(m[k]); } catch { return `${k} nümunəsi`; } }
  if (m.fayl != null && m.fayl !== "jsonld") return "fayl qaydası";
  if (m.deyis != null && !(Array.isArray(m.deyis) && m.deyis.length === 2 && m.deyis.every(x => typeof x === "string" && x))) return "deyis [a, b]";
  if (m.nov === "html" && !m.sec) return "HTML siyahıda sec lazımdır";
  if (m.nov === "json" && !(m.json && clean(m.json.siyahi) && clean(m.json.kecid))) return "JSON sahələri (siyahi, kecid)";
  if (!Array.isArray(m.istiqamet) || !m.istiqamet.length || m.istiqamet.some(n => !DUNYA_ISTIQAMET.includes(n))) return "istiqamət";
  if (!clean(m.sertler)) return "şərtlər";
  return "";
}
function menbeler(file = FAYL) {
  const j = JSON.parse(fs.readFileSync(file, "utf8"));
  return (Array.isArray(j.menbeler) ? j.menbeler : []).filter(m => !kecerli(m) && m.aktiv !== false);
}

// --- Siyahının oxunması ----------------------------------------------------------------------------------------------------------
const unent = s => String(s ?? "").replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1").replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
  .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16))).replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;|&#39;/g, "'").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&");
const metn = s => clean(unent(unent(s)).replace(/<[^>]+>/g, " "));
const teq = (b, ...names) => { for (const n of names) { const m = b.match(new RegExp(`<${n}\\b[^>]*>([\\s\\S]*?)</${n}>`, "i")); if (m && metn(m[1])) return metn(m[1]); } return ""; };
const atr = (b, name, a) => { const m = b.match(new RegExp(`<${name}\\b[^>]*?\\b${a}\\s*=\\s*["']([^"']+)["']`, "i")); return m ? unent(m[1]) : ""; };
const vaxt = s => { const t = Date.parse(String(s || "")); return Number.isFinite(t) ? t : 0; };
const idOf = link => crypto.createHash("sha1").update(String(link)).digest("hex").slice(0, 16);
const yol = (o, p) => String(p || "").split(".").filter(Boolean).reduce((x, k) => (x == null ? x : x[k]), o);

// Siyahıdan videolar: [{ id, title, desc, link, at, fayl? }] — təzəsi əvvəl. Faylı siyahıda olmayanınkı səhifədən tapılır (namizedler).
function oxuSiyahi(m, body, now = Date.now()) {
  const out = [], s = String(body || "");
  const add = x => { if (/^https:\/\//.test(x.link || "") && (!x.at || now - x.at < MAX_AGE_H * 3600e3)) out.push({ ...x, id: idOf(x.link) }); };
  const faylOf = b => fayllar(m, unent(b), m.lent)[0] || "";
  if (m.nov === "json") {
    let j = null; try { j = JSON.parse(s); } catch {}
    for (const it of (Array.isArray(yol(j, m.json.siyahi)) ? yol(j, m.json.siyahi) : []).slice(0, 40)) {
      const link = clean(yol(it, m.json.kecid));
      add({ title: metn(yol(it, m.json.basliq)), desc: metn(yol(it, m.json.tesvir)), link, at: vaxt(yol(it, m.json.tarix)), fayl: clean(yol(it, m.json.fayl)) || "" });
    }
  } else if (m.nov === "html") {
    const re = new RegExp(m.sec), seen = new Set();
    for (const h of s.matchAll(/<a\b[^>]*?\bhref\s*=\s*["']([^"']+)["']/gi)) {
      let link = ""; try { link = new URL(unent(h[1]).split("#")[0], m.lent).href; } catch {}
      if (!link || seen.has(link) || !re.test(link)) continue;
      seen.add(link); add({ title: "", desc: "", link, at: 0 });
      if (seen.size >= 25) break;
    }
  } else if (m.nov === "sitemap") {
    const re = m.sec ? new RegExp(m.sec) : null;
    for (const b of s.split(/<url\b[^>]*>/i).slice(1)) {
      const link = teq(b, "loc");
      if (re && !re.test(link)) continue;
      add({ title: teq(b, "video:title", "news:title"), desc: teq(b, "video:description"), link, at: vaxt(teq(b, "video:publication_date", "news:publication_date", "lastmod")), fayl: faylOf(teq(b, "video:content_loc")) });
    }
  } else {
    const re = m.sec ? new RegExp(m.sec) : null;
    for (const b of s.split(/<(?:item|entry)\b[^>]*>/i).slice(1)) {
      const link = teq(b, "link") || atr(b, "link", "href") || teq(b, "guid", "id");
      if (re && !re.test(link)) continue;
      add({ title: teq(b, "title", "media:title"), desc: teq(b, "description", "summary", "media:description", "content:encoded", "content").slice(0, 1200), link,
        at: vaxt(teq(b, "pubDate", "published", "updated", "dc:date")), fayl: faylOf(b) });
    }
  }
  const seen = new Set();
  return out.filter(x => !seen.has(x.id) && seen.add(x.id)).sort((a, b) => b.at - a.at);
}

// Mənbənin qaydaları ilə səhifədəki (və ya siyahı sətrindəki) video faylları: ən çox 3, sınaq sırası ilə.
function fayllar(m, html, base) {
  let list = m.fayl === "jsonld"
    ? [...String(html).replace(/\\\//g, "/").matchAll(/"contentUrl"\s*:\s*"(https:[^"]+?\.(?:mp4|m4v|webm)[^"]*)"/gi)].map(x => x[1])
    : M.linkler(html, base).fayl;
  if (m.atla) { const re = new RegExp(m.atla, "i"); list = list.filter(u => !re.test(u)); }
  if (m.deyis) list = list.flatMap(u => (u.includes(m.deyis[0]) ? [u.replace(m.deyis[0], m.deyis[1]), u] : [u]));
  return [...new Set(list)].slice(0, 3);
}

async function oxu(url, f, referer = "") {
  const r = await f(url, { headers: { "user-agent": UA, accept: "*/*", ...(referer ? { referer } : {}) }, signal: AbortSignal.timeout(20000) }).catch(() => null);
  return r?.ok && r.text ? String(await r.text().catch(() => "")).slice(0, 3e6) : "";
}
// Meta etiketinin dəyəri: dırnağın növünə görə (başlıqda apostrof ola bilər: «Beykoz'da…»).
const sehifeMeta = (html, name) => {
  const tag = (String(html).match(new RegExp(`<meta\\b[^>]*(?:property|name)=["']${name}["'][^>]*>`, "i")) || [])[0] || "";
  const m = tag.match(/\bcontent="([^"]*)"/i) || tag.match(/\bcontent='([^']*)'/i);
  return metn(m ? m[1] : "");
};
// Faylın ölçüsü həddi keçirmi (HEAD; ölçü bilinmirsə keçmir sayılmır): iri fayllı video Gemini-yə namizəd verilmir.
async function boyukdur(url, f, referer) {
  const r = await f(url, { method: "HEAD", headers: { "user-agent": UA, ...(referer ? { referer } : {}) }, signal: AbortSignal.timeout(15000) }).catch(() => null);
  return Number(r?.headers?.get?.("content-length") || 0) > M.MAX_BYTES;
}

// Mənbələrin növbəsi: ən çoxdan işlənməyən əvvəl (state.dm: ad → vaxt), eyni vaxtda siyahının sırası. Bir dövrədə MENBE_SAY mənbə.
function novbe(list, state) {
  const last = n => (state?.dm || {})[n] || 0;
  return list.map((m, i) => ({ m, i })).sort((a, b) => last(a.m.ad) - last(b.m.ad) || a.i - b.i).map(x => x.m);
}

// Namizədlər: faylı məlum, hələ işlənməmiş, saytın qaydasından keçən videolar (mətn mənbənin dilindədir).
// dxDeq (təzəlik, social.cjs tezeOptions DX_YAS_DEQ): bu qədər dəqiqədən köhnə video namizəd deyil. Siyahıda vaxtı olmayan videonun
// vaxtı səhifəsindən götürülür (article:published_time, JSON-LD datePublished); tapılmasa namizəd deyil — yaşı bilinməyən video
// «təzə» sayılmır. Ölçü (27–30.11, 15 dünya videosu): 8-inin seçim anında yaşı 0–6 dəqiqə görünürdü — vaxtı olmayan video seçim
// anının vaxtını alırdı (publishedAt = c.at || now).
const sehifeVaxti = html => vaxt(sehifeMeta(html, "article:published_time") || sehifeMeta(html, "og:article:published_time") || sehifeMeta(html, "datePublished")
  || (String(html).match(/"datePublished"\s*:\s*"([^"]+)"/) || [])[1]);
// oxuS: mənbə bu qədər saniyədən tez oxunmur (isti iş seçimi 30 saniyədən bir təkrarlayır; state.dm).
async function namizedler({ list, state, now, fetch: f, policy, log, deps = {}, dxDeq = 0, oxuS = 0 }) {
  const read = deps.oxu || oxu, out = [];
  let sehife = 0;
  for (const m of novbe(list, state).filter(m => !(oxuS > 0 && now / 1000 - ((state.dm || {})[m.ad] || 0) < oxuS)).slice(0, MENBE_SAY)) {
    if (out.length >= NAMIZED_MAX) break;
    if (Number(process.env.VIDEO_LIST_SON) && Date.now() > Number(process.env.VIDEO_LIST_SON)) { log("video: hovuz dünya — siyahı 10 s, qalan mənbə sonrakı işə"); break; }
    let body = await read(m.lent, f);
    // Sayt xəritəsinin siyahısı (sitemapindex): ən təzə hissə birincidir.
    const hisse = m.nov === "sitemap" && /<sitemapindex\b/i.test(body) ? (body.match(/<sitemap>\s*<loc>\s*([^<\s]+)/i) || [])[1] : "";
    if (hisse) body = await read(unent(hisse), f, m.lent);
    (state.dm ||= {})[m.ad] = Math.floor(now / 1000);
    if (!body) { log(`dünya videosu: ${m.ad} — siyahı oxunmadı`); continue; }
    let n = 0;
    for (const it of oxuSiyahi(m, body, now)) {
      if (n >= MENBE_NAMIZED || out.length >= NAMIZED_MAX) break;
      if (state.dv?.[it.id] || state.v?.[it.id] || state.skip?.[it.id]) continue;
      if (dxDeq && it.at && (now - it.at) / 60e3 > dxDeq) continue;
      let { title, desc } = it, body2 = "", fl = it.fayl ? [it.fayl] : [], at = it.at;
      // Siyahıda çatmayan (fayl, başlıq, mətn) videonun səhifəsindən götürülür; səhifə oxunmasa siyahıdakı ilə davam edilir.
      const html = (!fl.length || !title || desc.length < 200 || (dxDeq && !at)) && (m.sehife !== false || !title || (dxDeq && !at)) && sehife < SEHIFE_SAY ? (sehife++, await read(it.link, f, m.lent)) : "";
      if (dxDeq && !at && html) at = sehifeVaxti(html);
      if (dxDeq && (!at || (now - at) / 60e3 > dxDeq)) { if (!at) (state.skip ||= {})[it.id] = Math.floor(now / 1000); continue; }
      if (html) {
        title ||= sehifeMeta(html, "og:title") || metn((html.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1]);
        if (desc.length < 200) desc = [desc, sehifeMeta(html, "og:description") || sehifeMeta(html, "description")].filter(Boolean).join(" ");
        body2 = S.pageParagraphs(html, /\p{L}/u).join(" ").slice(0, SOURCE_MAX);
        if (!fl.length && m.sehife !== false) {
          fl = fayllar(m, html, it.link);
          for (const c of M.linkler(html, it.link).cercive) { if (fl.length) break; fl = fayllar(m, await read(c, f, it.link), c); }
        }
      }
      const a = { id: it.id, kind: "dunya", title: clean(title), summary: clean(desc).slice(0, 600), category: "dunya", lang: m.dil, source: m.ad, sourceUrl: it.link };
      if (fl.length && !deps.oxu) { const kicik = []; for (const u of fl) if (!(await boyukdur(u, f, it.link))) kicik.push(u); fl = kicik; }
      if (!fl.length || !a.title) { (state.skip ||= {})[it.id] = Math.floor(now / 1000); continue; }
      // Qırmızı xətt 2: xarici mənbədən Azərbaycan və rəhbərliyi haqqında, müxalifət mövzusunda video olmur — mənbənin öz mətni yoxlanır.
      if (policy(a) || policy({ ...a, summary: `${desc} ${body2}` })) { (state.skip ||= {})[it.id] = Math.floor(now / 1000); log(`dünya videosu: saytın qaydasından keçmir — ${m.ad}: ${a.title}`); continue; }
      if (M.yayim({ title: `${title} ${desc}` })) { (state.skip ||= {})[it.id] = Math.floor(now / 1000); continue; }
      { const gs = (state.gs ||= {}); gs[it.id] ||= Math.floor(now / 1000); }   // ilk görünmə (sosial-video.cjs ilkGor)
      out.push({ a, m, fayl: fl[0], fayllar: fl, at, source: clean(`${title}. ${desc} ${body2}`).slice(0, SOURCE_MAX) });
      n++;
    }
  }
  return out;
}

// --- Seçim və tərcümə: bir Gemini sorğusu ----------------------------------------------------------------------------------------
const PROMPT = `Sən 8ulduz.az xəbər saytının video redaktorusan. Aşağıda dünya saytlarının {n} videosu var (başlıq və mətn mənbənin dilindədir).
Qısa şaquli video (Reels, Shorts) üçün ən uyğun BİR videonu seç və onun üçün {dil} başlıq və diktor mətni yaz.

Seçim. Tamaşaçının ən çox baxdığı istiqamətlər (nömrə ilə), vaciblik sırası ilə — birincilər önə keçir:
{istiqametler}
Hadisənin öz görüntüsü (şahidin, kameranın çəkdiyi an) üstündür.
Uyğun DEYİL: heyvan faktı, təbiət və kosmos sənədli kadrı, planet, ulduz, kosmik teleskop görüntüsü — heyvan yalnız insan hadisəsinin
içində ola bilər (məsələn şəhərdə qaçan şir, iti buzdan xilas edən yanğınsöndürənlər); ölüm anı, qan, meyit, çılpaqlıq və ya cinsi
səhnə görünən video; azyaşlı zərərçəkənin və ya şübhəlinin üzü görünən video; sammit,
görüş, bəyanat, mətbuat konfransı, siyasi çıxış, tok-şou, statistika, ildönümü; Azərbaycan və onun rəhbərliyi,
Ermənistan–Azərbaycan mövzusu.
Heç biri uyğun deyilsə {"sec": 0} qaytar.

Mətn qaydaları:
- {dil} yaz. {yad}nida və sual işarəsi, keçid, emoji olmasın. {nisbi} yazma.
- 4–6 cümlə, 380–650 simvol. Birinci cümlə hadisənin özüdür (nə, harada). Yalnız seçdiyin videonun mətnindəki faktlar: heç nə əlavə etmə, şərh vermə.
- Rəqəmi mənbədəki kimi yaz: mənbədə rəqəmlə yazılıbsa rəqəmlə, sözlə yazılıbsa sözlə. Mənbədə olmayan rəqəm yazma.
- Xarici adları Azərbaycan dilində oxunduğu kimi yaz, inisial yazma.
${VQ.GOSTERIS}
{dilqayda}
- basliq: 40–90 simvol, hadisəni deyən sadə cümlə; sonda nöqtə olmasın, «video» sözü olmasın.
- qisa: ekranda iri hərflə yazılan qısa başlıq (ən çox 2 sətir), 20–34 simvol, tam sözlərlə, «…» və sonda nöqtə yoxdur.
- etiket: 3 mövzu etiketi ({etiket_dili}, «#»-siz, boşluqsuz).

Yalnız JSON qaytar: {"sec": <videonun nömrəsi və ya 0>, "istiqamet": <yuxarıdakı istiqamətin nömrəsi>, "basliq": "...", "qisa": "...", "text": "...", "etiket": ["...", "...", "..."]}

Videolar:
{videolar}`;
function promptOf(list, D = dil()) {
  const s = D.ssenari;
  const yad = s.yad_herf_adi ? `${s.yad_herf_adi[0].toLocaleUpperCase(D.locale)}${s.yad_herf_adi.slice(1)}, ` : "";
  const ist = DUNYA_ISTIQAMET.map(n => `${n}) ${ISTIQAMET[n]};`).join("\n");
  return PROMPT.replace("{dilqayda}", () => VS.dilGosteris(D)).replace("{istiqametler}", () => ist).replace("{n}", String(list.length)).replace(/\{dil\}/g, s.dil).replace("{yad}", yad)
    .replace("{nisbi}", s.nisbi_gun_misal).replace("{etiket_dili}", s.etiket_dili)
    .replace("{videolar}", list.map((c, i) => `[${i + 1}] Mənbə: ${c.a.source} (${c.m.dil})\n${c.source}`).join("\n\n"));
}
const BASLIQ_MIN = 25, BASLIQ_MAX = 110;

// Seçilmiş video: { c (namizəd), title, text, etiket, istiqamet } | { yox: səbəb } | null (Gemini cavab vermir).
async function sec(list, { env = process.env, fetch: f = globalThis.fetch, policy = () => false, log = console.log } = {}) {
  if (!env.GEMINI_API_KEY) { log("dünya videosu: GEMINI_API_KEY yoxdur"); return null; }
  const raw = await VS.gemini(promptOf(list), env.GEMINI_API_KEY, f, log, env, { kes: true });
  if (raw == null) return null;
  let j = null;
  try { j = JSON.parse(String(raw).replace(/^```(?:json)?\s*|\s*```$/g, "")); } catch {}
  const i = Number(j?.sec), c = Number.isInteger(i) && i >= 1 ? list[i - 1] : null;
  if (!c) return { yox: i === 0 ? "istiqamətə uyğun video yoxdur" : "cavab JSON deyil" };
  const azOf = (title, text) => ({ ...c.a, title, summary: text, lang: dil().lent.dil });
  // Heyvan, təbiət, kosmos (sahib, 2026-11-26): Gemini seçsə də kodla yoxlanır — tərcümədə heyvan və ya kosmos sözü var, insan hadisəsi
  // (güclü istiqamət, x.cixar) yoxdursa video götürülmür.
  const yoxla = (title, text) => (title.length < BASLIQ_MIN || title.length > BASLIQ_MAX ? `başlıq ${title.length} simvol` : dil().re.yadHerf?.test(title) ? "başlıqda yad hərf"
    : policy(azOf(title, text)) ? "tərcümə saytın qaydasından keçmir" : cixarilir(`${title}. ${text}`) ? "heyvan, təbiət və ya kosmos mövzusu (insan hadisəsi yoxdur)"
    : VS.checkText(text, c.source, azOf(title, text), policy));
  // Dil qapısı (sahib, 2026-11-29): tərcümədə türk sözü, nöqtəsiz yazı qalırsa mətn Gemini-yə həmin sözlərlə qayıdır (VS.dilDovresi).
  const d = await VS.dilDovresi(VS.dilLatin(clean(j.basliq)).replace(/[.!?…]+$/, ""), VS.dilLatin(clean(j.text)), c.source, yoxla, { env, fetch: f, log });
  const { title, text, why } = d, az = azOf(title, text);
  if (why) return { yox: why, c };
  const etiket = VS.hashtags(j.etiket), ist = Number(j.istiqamet);
  // Qısa başlıq (sahib, 2026-12-06, Çekmeköy videosu: «şriftləri 2 dəfə böyüt»): dünya videosunda «qisa» yox idi — 79 simvolluq başlıq
  // iri ölçüyə sığmırdı və 48-ə enirdi. İndi seçim sorğusu onu da yazır; dil və say qapısından keçməsə montaj tam başlığı yazır.
  const qisa = await VS.qisaSigan(j.qisa, c.source, env, { title, text, log }, f);
  return { c, title, text, istiqamet: DUNYA_ISTIQAMET.includes(ist) ? ist : 0, ...(etiket.length && !policy({ ...az, summary: etiket.join(" ") }) ? { etiket } : {}),
    ...(qisa && !policy({ ...az, title: qisa }) ? { qisa } : {}) };
}

// --- Tezlik ---------------------------------------------------------------------------------------------------------------------
// DUNYA_VIDEO=0 — söndürülüb; gündə ən çox DUNYA_GUNDE (8), arası DUNYA_ARA_MIN (90 dəq). state.dv: video → vaxt (state.dm: mənbə → son oxunma).
function options(env = process.env) {
  return { on: env.DUNYA_VIDEO !== "0", perDay: num(env.DUNYA_GUNDE, kohne(env) ? 8 : 16), gapMin: num(env.DUNYA_ARA_MIN, kohne(env) ? 90 : 45) };
}
function due(state, now, o) {
  if (!o.on) return "dünya videosu söndürülüb (DUNYA_VIDEO=0)";
  const sec = now / 1000, times = Object.values(state.dv || {});
  const day = times.filter(t => sec - t < 86400).length;
  if (day >= o.perDay) return `24 saatda ${day} dünya videosu (hədd ${o.perDay})`;
  const ago = Math.floor((sec - Math.max(0, ...times)) / 60);
  if (ago < o.gapMin) return `son dünya videosu ${ago} dəq əvvəl (ara ${o.gapMin} dəq)`;
  return "";
}

// Seçim + tərcümə + fayl → xeber.json-un girişi (sosial-video.cjs dunyaSec yazır) və ya null.
// Gemini-dən əvvəl ucuz yoxlama (koordinator, 2026-12-02 — kvota tədbiri 3: «rədd olunacaq namizədə mətn yazılmasın»). evvelRedd(k) —
// çağıranın (sosial-video.cjs evvelReddOf) Gemini-siz qərarı: { tur, title, summary, source, sourceUrl, baxis } → səbəb | "". Həmin gün
// Türkiyə payı dolandan sonra dünya yolu Sabah-ın (tr) Türkiyə videolarını 20 dəfə seçdi, Gemini mətnini yazdı, sonra ortukluSec onu
// payla atdı. Ötürülən namizəd state.skip-ə düşmür (pay sabah açılır); son qapı (ortukluSec) dəyişmir.
function evvelSuz(pool, evvelRedd, kOf, log, ad) {
  if (typeof evvelRedd !== "function" || !pool.length) return pool;
  const at = [];
  const qalan = pool.filter(c => { const r = evvelRedd(kOf(c)); if (r) at.push(r); return !r; });
  if (at.length) log(`${ad}: ${at.length} namizəd Gemini-dən əvvəl ötürülür — mətn yazılmır (${at[0]})`);
  return qalan;
}
async function hazirla({ now = Date.now(), state, env = process.env, fetch: f = globalThis.fetch, policy, dir, log = console.log, file = FAYL, deps = {}, evvelRedd = null }) {
  if (typeof policy !== "function") throw new Error("dünya videosu: saytın qaydası (policyViolation) verilməyib");
  const list = menbeler(file);
  if (!list.length) { log("dünya videosu: mənbə siyahısı boşdur"); return null; }
  const te = S.tezeOptions(env), t0 = te.on && !kohne(env);
  let pool = await namizedler({ list, state, now, fetch: f, policy, log, deps, dxDeq: t0 ? te.dx : 0, oxuS: t0 ? num(env.DUNYA_OXU_S, 120) : 0 });
  pool = VTK.vaxtindaOlanlar(pool, now, env, log);
  pool = evvelSuz(pool, evvelRedd, c => ({ tur: "dunya", title: c.a.title, summary: c.a.summary || "", source: c.a.source, sourceUrl: c.a.sourceUrl }), log, "dünya videosu");
  // Təzə əvvəl (koordinator, 2026-12-01; 30.11 23:02 — Gemini 155 dəqiqəlik videonu seçdi): DUNYA_TEZE_DEQ (60) dəqiqədən təzə namizəd
  // varsa Gemini yalnız onları görür; köhnələr sona qalır (təzələr rədd olunanda və ya yoxdursa növbəti yoxlamada).
  const tezeDeq = t0 ? num(env.DUNYA_TEZE_DEQ, 60) : 0, teze = tezeDeq ? pool.filter(c => c.at && (now - c.at) / 60e3 <= tezeDeq) : [];
  if (teze.length && teze.length < pool.length) { log(`dünya videosu: ${teze.length} namizəd ${tezeDeq} dəqiqədən təzədir — köhnə ${pool.length - teze.length} sona qalır`); pool = teze; }
  if (!pool.length) { log("dünya videosu: təzə, faylı açıq video tapılmadı"); return null; }
  const s = await (deps.sec || sec)(pool, { env, fetch: f, policy, log });
  const t = Math.floor(now / 1000);
  if (!s) { log("dünya videosu: Gemini cavab vermir — növbəti dövrədə"); return null; }
  // Gemini namizədlərin hamısına baxıb «heç biri uyğun deyil» dedisə onlar bir də soruşulmur (əvvəl hər pəncərədə eyni namizədlər üçün
  // yenidən soruşulurdu; isti iş 30 saniyədən bir yoxlayır — kvota yanardı).
  if (s.yox && !s.c && /uyğun video yoxdur/.test(s.yox)) for (const c of pool) (state.skip ||= {})[c.a.id] = t;
  if (s.yox) { if (s.c) (state.skip ||= {})[s.c.a.id] = t; log(`dünya videosu: ${s.yox}${s.c ? ` — ${s.c.a.source}: ${s.c.a.title}` : ""}`); return null; }
  const { c } = s;
  fs.mkdirSync(dir, { recursive: true });
  let err = "fayl yoxdur", fayl = "";
  for (const u of c.fayllar?.length ? c.fayllar : [c.fayl]) {
    err = await (deps.indir || M.indir)(u, path.join(dir, M.FAYL), f, c.a.sourceUrl).catch(e => String(e?.message || e).slice(0, 120));
    if (!err) { fayl = u; break; }
    log(`dünya videosu: fayl alınmadı (${err}) — ${c.a.source}: ${u}`);
  }
  if (err) { (state.skip ||= {})[c.a.id] = t; return null; }
  // Real klip ən az 20 s (sahib, 2026-12-06; video-menbe.cjs REAL_MIN_S): qısa dünya klipi yazı və tərcümədən əvvəl ötürülür.
  const qisa = (deps.erkenRedd || M.erkenRedd)(path.join(dir, M.FAYL), { env, deps, minReal: M.REAL_MIN_S });
  if (qisa) { fs.rmSync(path.join(dir, M.FAYL), { force: true }); (state.skip ||= {})[c.a.id] = t; log(`dünya videosu: ötürülür (${qisa}) — ${c.a.source}: ${c.a.title}`); return null; }
  // Tam tərcümə (sahib, 2026-12-01: «Axıra qədər bütün tərcümə verilməlidir»). Dünya videosunun mətni fayl yüklənməmişdən yazılır
  // (Gemini ~10 namizəd arasından seçir), ona görə xarici danışığın hissələri yükləmədən sonra AYRICA mətn sorğusunda tərcümə olunur
  // (dunyaTercume; şəkilsiz). Kadr yoxlamasına qoşulmur: o, bağlı qapıdır və hökmü ölçülüb (audit-sosial, #500) — uzun tərcümə tapşırığı
  // eyni sorğuda onu yenidən ölçü tələb edərdi. Əlavə sorğu yalnız danışıqlı dünya klipindədir (ölçü: 9 dünya videosundan 1-i).
  // Tərcümə alınmasa (əhatə < 90%, rəqəm, dil, qayda) namizəd ötürülür; Gemini cavab vermirsə bu dövrədə (bir də sınanır).
  // DUNYA_TERCUME=0 — tərcümə yoxdur, xarici danışıqlı klip ötürülür (#546-nın davranışı). Yazı alınmasa montajın qapısı qalır.
  let tercume = null;
  if (env.VIDEO_YAZI !== "0" && env.TERCUME_TAM !== "0") {
    const y = (deps.yaz || VY.yaz)(path.join(dir, M.FAYL), { env, log });
    if (!VY.idmanVideo(c.a,s) && VY.xariciDanisiq(y, dil(), env)) {
      const at = sebeb => { fs.rmSync(path.join(dir, M.FAYL), { force: true }); (state.skip ||= {})[c.a.id] = t; log(`dünya videosu: ötürülür (${sebeb}) — ${c.a.source}: ${s.title}`); return null; };
      if (env.DUNYA_TERCUME === "0") return at(`xarici danışıq — ${y.dil}, ${y.soz} söz; DUNYA_TERCUME=0`);
      const seg = VY.seqmentler(y);
      log(`dünya videosu: xarici danışıq (${y.dil}, ${y.soz} söz) — ${seg.length} hissə tərcüməyə gedir`);
      const tr = await (deps.dunyaTercume || dunyaTercume)(seg, { dilKod: y.dil, title: s.title, a: c.a, env, fetch: f, policy, log });
      if (tr.gec) { fs.rmSync(path.join(dir, M.FAYL), { force: true }); log(`dünya videosu: tərcümə indi alınmadı (${tr.gec}) — növbəti dövrədə`); return null; }
      if (tr.yox) return at(tr.yox);
      // Tərcümənin mənası (VY.tercumeMena; koordinator, 2026-12-02): başlıq dəyişmir (dünya mətnini seçim sorğusu yazıb) — yalnız sətirlər.
      const mn = await (deps.tercumeMena || VY.tercumeMena)(tr, seg, { title: s.title, lugat: tr.lugat || [], kod: y.dil, env, fetch: f, log: x => log(`dünya videosu: ${x}`), gemini: VS.gemini, yoxla: tr.yoxla,
        basliqYoxla: () => "dünya videosunun başlığı bu yoxlamada dəyişmir" });
      if (mn.gec) { fs.rmSync(path.join(dir, M.FAYL), { force: true }); log(`dünya videosu: tərcümənin mənası indi yoxlanmadı (${mn.gec}) — növbəti dövrədə`); return null; }
      if (mn.yox) return at(mn.yox);
      tercume = { dil: y.dil, seqmentler: mn.seqmentler, ehate: mn.ehate, ...VY.diktorsuzEk(mn) };
    }
  }
  // Kadr yoxlaması seçimin içində (media qaydası, sahib, 2026-11-27; video-menbe.cjs kadrYoxla): qan, meyit, çılpaqlıq, azyaşlı
  // zərərçəkənin üzü varsa video götürülmür və bir də sınanmır — pəncərə boş qalmır, seçim növbəti növə keçir (sosial-video.cjs sec).
  // Yoxlamaq mümkün olmasa (açar, ffmpeg, Gemini — ehtiyat zənciri də cavab vermədi) video getmir, namizəd 45 dəq gözləyir (M.gecYaz).
  // Başlıq, qısa başlıq, diktor (tərcümə) də gedir — başlığın iddiası kadrda görünməlidir, diktor başqa mövzuda olmamalıdır (sahib,
  // 2026-12-07 — metro/eskalator; eyni sorğu). Kadra uyğunlaşdırılmış başlıq aşağıda (VQ.basliqYaz) yazılır.
  const kx = { title: s.title, ...(s.qisa ? { qisa: s.qisa } : {}), ...(tercume ? { tercume } : {}), esli: { title: c.a.title }, text: s.text, source: c.a.source };
  const k = await (deps.kadrYoxla || M.kadrYoxla)(kx, { dir, env, fetch: f, log, deps, policy });
  if (k.dayan) { fs.rmSync(path.join(dir, M.FAYL), { force: true }); (state.skip ||= {})[c.a.id] = t; log(`dünya videosu: ötürülür (${k.dayan}) — ${c.a.source}: ${s.title}`); return null; }
  if (k.gec) { fs.rmSync(path.join(dir, M.FAYL), { force: true }); M.gecYaz(state, c.a.id, now, M.GEC_DEQ, k.gec); log(`dünya videosu: kadrlar yoxlanmadı (${k.gec}) — yoxlanmamış video getmir, namizəd ${M.GEC_DEQ} dəq sonra yenidən — ${c.a.source}: ${s.title}`); return null; }
  const bx = { title: s.title, ...(s.qisa ? { qisa: s.qisa } : {}) };
  if (VQ.basliqYaz(bx, k, log, "dünya videosu")) { s.title = bx.title; s.qisa = bx.qisa; }
  log(`dünya videosu: ${c.a.source} (${c.m.dil}) → ${s.title}`);
  return { id: c.a.id, tur: "dunya", kind: "dunya", title: s.title, summary: "", text: s.text, category: "dunya", source: c.a.source, sourceUrl: c.a.sourceUrl,
    publishedAt: new Date(c.at || now).toISOString(), alts: [], esli: { title: c.a.title, dil: c.m.dil }, istiqamet: s.istiqamet, ssenari: "gemini",
    ...(s.etiket ? { hashtags: s.etiket } : {}), ...(s.qisa ? { qisa: s.qisa } : {}), ...(tercume ? { tercume } : {}), menbeVideo: { file: M.FAYL, url: fayl, sehife: c.a.sourceUrl, kredit: c.a.source } };
}
// Dünya klipinin xarici danışığının tərcüməsi — ayrıca, şəkilsiz mətn sorğusu (gemini-say: «tərcümə: dünya»).
// → { seqmentler, ehate } | { yox: səbəb } | { gec: səbəb }.
const DUNYA_TERCUME_PROMPT = `Sən 8ulduz.az xəbər saytının video redaktorusan. Dünya saytının videosunu Azərbaycan tamaşaçısına göstəririk; videonun
başlığı: «{title}». Videodakı danışığı tamaşaçı başa düşməlidir — onu altyazı kimi veririk.
{qayda}{blok}
Yalnız JSON qaytar: {{json}}`;
async function dunyaTercume(seg, { dilKod = "", title = "", a = {}, env = process.env, fetch: f = globalThis.fetch, policy = () => false, log = console.log, D = dil() } = {}) {
  if (!env.GEMINI_API_KEY) return { gec: "GEMINI_API_KEY yoxdur" };
  const p = DUNYA_TERCUME_PROMPT.replace("{title}", () => title).replace("{qayda}", () => VY.tercumeQayda({ dil: dilKod }, D)).replace("{blok}", () => VY.tercumeBlok(seg))
    .replace("{json}", () => VY.tercumeJson(seg).replace(/^, /, ""));
  const raw = await VS.gemini(p, env.GEMINI_API_KEY, f, log, env, { kes: true });
  if (raw == null) return { gec: "Gemini cavab vermir" };
  let j = null;
  try { j = JSON.parse(String(raw).replace(/^```(?:json)?\s*|\s*```$/g, "")); } catch {}
  const kenar = D.x?.kenar ? new RegExp(D.x.kenar, "iu") : null, menbe = seg.map(h => h.m).join(" ");
  const tYox = t => (D.re.yadHerf?.test(t) ? "tərcümədə yad hərf" : /@|#|https?:/.test(t) ? "@hesab, heşteq və ya keçid" : policy({ ...a, title, summary: t }) ? "xarici mənbə qaydasından keçmir"
    : kenar?.test(t) ? "qan və ya meyit sözü" : "");
  const yoxla = arr => VY.tercumeYoxla(arr, seg, { dovre: t => VS.dilDovresi(title, VS.dilLatin(t), menbe, (b, tt) => tYox(tt), { env, fetch: f, log, basliq: false, qapi: true }),
    kecirmi: t => { const q = VS.dilQapi(title, VS.dilLatin(t), menbe); return !q || (q.kecir === true && !q.xeta); } });
  // lugat: ad lüğəti; yoxla: eyni deterministik yoxlama — tərcümənin mənası (VY.tercumeMena) yenidən tərcümədən sonra onu işlədir.
  return { ...(await yoxla(j?.tercume)), lugat: VY.adLugeti(j?.adlar), yoxla };
}

// --- X videoları: «Çox baxılan» ----------------------------------------------------------------------------------------------------
// Sahib, 2026-11-26: «X qoş… həm sayt həm də sos şəbəkələrdə "çox baxılan" videolar verilməsini təmin et», «instagramda müəyyən
// etdiyimiz çox baxılan istiqamətlərini X-ə tətbiq et». Saytın Videolenti (data/reels.json, x_yazici/oz_x.py) hər videonun X-dəki
// baxış sayını (v), mövzusunu (m) və Azərbaycan dilində izahını (c) saxlayır. Sosial video üçün son X_MAX_SAAT (36) saatın ən çox
// baxılanı seçilir: sıra = baxış × mövzunun əmsalı (profil x.movzular) × izahın güclü istiqaməti (lent.ceki.guclu, X əmsalı ilə:
// xarici futbol, avto yarış və yarış qəzaları, qəzalar, ekstremal hadisələr 1,7). 2026-11-26 (sahib: «nə heyvan nə təbiət nə
// kosmos»): heyvan və təbiət qrupu (tebiet) çıxıb, izahında heyvan, təbiət və ya kosmos olan video (x.cixar) yalnız insan hadisəsi
// (güclü istiqamət) varsa götürülür. Görüntü X videosunun özüdür, mətn onun izahıdır.
// İdman (liqaların oyun kadrı) sahibin qərarı ilə götürülür (2026-11-26: «liqaların oyun kadrını niyə götürmürük?» → «3 et»: bütün
// şəbəkələrdə; «Xəbərdarlıq gəlsə sənə deyərəm»). Eyni mövzu dalbadal getmir (state.xm: mövzu → son vaxt): ən çox baxılanlar
// idman olsa da hər ikinci video başqa mövzudandır. Götürülmür: oyun qrupu (oyun treylerləri), böyük yayımçıların hesabları
// (x.qadagan), film və klip kadrı (lent.yayim), qan, meyit, ölüm anı (x.kenar; 2026-11-27-dək müharibənin özü də — sahib: «müharibə videolarını tamamən qadağan etmək olmaz», «şiddət … ümumi sözdür. onu dəyiş qan qalsın»), saytın qaydasından keçməyən izah.
const REELS = path.join(__dirname, "..", "..", "data", "reels.json");
// X_CEHD: 2026-11-29 ölçüsündə boş X yoxlamalarının 18/18-i 5-ci rəddə dayanmışdı (namizəd qalırdı) — 8.
// X_ESLI_DOLU: bundan qısa paylaşım mətni (təmizlənmiş) danışıqsız videoda Gemini-yə getmir. X_GEMINI_CEHD: dövrədə Gemini-yə gedən namizəd.
const X_ESLI_DOLU = 100, X_GEMINI_CEHD = 3;
const X_YAZI_CEHD = 3;   // bir dövrədə danışığı yazılan namizəd (fayl + Whisper ~1 dəq): iş 25 dəqiqə ilə məhduddur
const X_KLIP_BOYU = 30, X_CEHD = 8, X_IZAH_MIN = 40, X_IZAH_MAX = 420, X_BASLIQ_MAX = 100;
function xOptions(env = process.env, D = dil()) {
  const te = S.tezeOptions(env), dxDeq = te.on && !kohne(env) ? te.dx : 0;
  return { on: env.X_VIDEO !== "0", perDay: num(env.X_GUNDE, kohne(env) ? 6 : 12), gapMin: num(env.X_ARA_MIN, kohne(env) ? 120 : 60), minV: num(env.X_MIN_BAXIS, Number(D.x?.min_baxis) || 0), maxAgeH: num(env.X_MAX_SAAT, 12), sira: env.X_SIRA === "baxis" ? "baxis" : "suret", dxDeq,
    // Erkən siqnal (koordinator, 2026-11-30): təzəlik açıq olanda DX_YAS_DEQ-dən təzə video baxış həddini (X_MIN_BAXIS, 100 000) gözləmədən
    // saatda X_SURET_MIN (25 000) baxış sürəti ilə də namizəddir. Ölçü (27–30.11, data/reels.json tarixçəsi, siyahıya ≤ 90 dəq yaşında
    // düşüb ≥ 10 saat izlənən 596 video): sürət ≥ 25 000/saat olanların 83%-i sonra 100 000-i keçir və 100 000-i keçənlərin 67%-i tutulur
    // (50 000: 99% / 46%). Pəncərədə 3 saatdan təzə namizəd median 2-dən 6-ya çıxır, namizədsiz pəncərə 26/150-dən 10/150-yə enir.
    suretMin: dxDeq ? num(env.X_SURET_MIN, 25000) : 0,
    // Gündəmdə qalan güclü video (sahib, 2026-12-01: «Saytda videolentdə gedən bu videonu hazırlayın! … sistem özü düzgün tapmalıdır» —
    // TMZ, MrBeast yarışmasının Lamborghini qəzası, 2,09 mln baxış; gecə 02:30 Bakı vaxtı paylaşılıb, səhər 08:00-da artıq 5,5 saatlıq idi,
    // DX_YAS_DEQ (180 dəq) onu kəsdi). Ölçü (01.12 14:30, data/reels.json): son 24 saatda 1 mln+ baxışlı 15 video, 14-ü 3 saatdan köhnə —
    // hamısı kənarda qalırdı, X payı isə WWE/basketbol kimi zəif təzə videolara gedirdi. İndi X_GUNDEM_BAXIS (1 000 000) baxışlı video
    // X_GUNDEM_SAAT (24) saata qədər namizəddir; sırası baxış sürəti ilə, yaşın çəkisi öz horizontu (24 saat) ilə — təzə güclü video yenə
    // öndədir, köhnə güclü video zəif təzəni qabaqlayır. Hər video bir dəfə (state.xv). X_GUNDEM_BAXIS=0 — söndürülür.
    gundemBaxis: dxDeq ? num(env.X_GUNDEM_BAXIS, 1e6) : 0, gundemSaat: num(env.X_GUNDEM_SAAT, 24),
    // Videolent hovuzu (koordinator, 2026-12-01; sahibin beş nümunəsi 76 min – 3,6 mln baxış, hamısı Videolentin «Çox baxılan»ındandır):
    // saytın Videolenti (data/reels.json — seçilmiş hesablar, öz süzgəci) son X_HOVUZ_SAAT (48, «Çox baxılan»-ın pəncərəsi) saatda X
    // namizədlərinin əsas mənbəyidir. Sıra: baxış sürəti × hesabın öz medianına nisbətin kökü (kiçik hesabın güclü videosu da çıxsın;
    // 0,5–10) × mövzu × istiqamət × təzəlik (48 saat horizontu). Ölçü (01.12 15:00): 48 saatın 737 videosu deterministik qapılardan
    // keçir; TMZ 2-ci, Ms. Rachel 18-ci, bu günün WWE/basketbol videoları 28–114-cü olardı. X_HOVUZ_SAAT=0 — əvvəlki qayda (180 dəq + gündəm).
    hovuzSaat: dxDeq ? num(env.X_HOVUZ_SAAT, 48) : 0, hovuzMin: num(env.X_HOVUZ_MIN_BAXIS, 20000),
    // z-nin həddi (audit-axin, 2026-12-01: z-yə Gemini-nin maraq balı pillə kimi qatılır — 1 → 1e-6 … 5 → 1e6): sosial seçimdə z [1/X_Z_MAX, X_Z_MAX]
    // (10) aralığındadır — maraqlı video öndə, amma təzə güclü video (isti hesab, z-siz) və zəif balın yaxşı sürəti tamam bağlanmır.
    zMax: Math.max(1, num(env.X_Z_MAX, 10)) };
}
function xDue(state, now, o) {
  if (!o.on) return "X videosu söndürülüb (X_VIDEO=0)";
  const sec = now / 1000, times = Object.values(state.xv || {});
  const day = times.filter(t => sec - t < 86400).length;
  if (day >= o.perDay) return `24 saatda ${day} X videosu (hədd ${o.perDay})`;
  const ago = Math.floor((sec - Math.max(0, ...times)) / 60);
  if (ago < o.gapMin) return `son X videosu ${ago} dəq əvvəl (ara ${o.gapMin} dəq)`;
  return "";
}
const xId = id => idOf(`x:${id}`);
// Namizədlər: baxış sürəti (baxış/saat, əmsalla) əvvəl — təzə post üstündür (koordinator, 2026-11-29: «hadisə videosu üçün təzə post üstün
// olsun»; ölçü: 16 X videomuzun heç biri 6 saatdan təzə deyildi, median 25 saat). Əvvəlki sıra (ən çox baxılan): X_SIRA=baxis.
// policy məcburidir (izah saytın qaydasından keçməlidir).
// yalniz: əl ilə seçilən X paylaşımı (VIDEO_TUR=x + VIDEO_XEBER) — yaş, baxış və «getdi» blokları yoxdur, qalan qapılar eynidir.
function xNamizedler(items, { state = {}, now = Date.now(), policy, o = xOptions(), D = dil(), yalniz = false } = {}) {
  const cfg = D.x || {}, w = cfg.movzular || {}, deny = cfg.qadagan ? new RegExp(cfg.qadagan, "i") : null, kenar = cfg.kenar ? new RegExp(cfg.kenar, "iu") : null;
  const out = [];
  // Hesabın öz medianı (Videolentdəki bütün videoları üzrə): nisbi güc.
  const hv = {};
  for (const x of Array.isArray(items) ? items : []) if (Number.isFinite(Number(x?.v))) (hv[x.a] ||= []).push(Number(x.v));
  const hm = Object.fromEntries(Object.entries(hv).map(([a, l]) => { const s = l.sort((p, q) => p - q); return [a, s[Math.floor(s.length / 2)] || 1]; }));
  for (const x of Array.isArray(items) ? items : []) {
    // İsti hesabın təzə videosu (video-x-isti.cjs, fx: 1) izahsızdır: yoxlamalar paylaşımın öz mətni ilə, izahı xMetn yazır.
    const fx = x?.fx === 1 && !clean(x?.c), c = fx ? clean(x?.src) : clean(x?.c), at = Date.parse(x?.t || ""), k = Number(w[x?.m]) || 0, id = xId(x?.id);
    if (!/^\d{5,25}$/.test(String(x?.id || "")) || !/^[A-Za-z0-9_]{1,20}$/.test(String(x?.a || "")) || !/^https:\/\/video\.twimg\.com\/[^\s]+\.mp4(\?[^\s]*)?$/.test(String(x?.u || ""))) continue;
    if (VTK.texnologiya({ m:x.m, a:x.a, title:c })) continue;
    const erken = o.suretMin > 0 && Number.isFinite(at) && Number(x.v) / Math.max(30, (now - at) / 60e3) * 60 >= o.suretMin;
    const yasD = (now - at) / 60e3, gundem = o.gundemBaxis > 0 && Number(x.v) >= o.gundemBaxis && yasD <= o.gundemSaat * 60 && (!o.dxDeq || yasD > o.dxDeq);
    const hovuz = o.hovuzSaat > 0 && yasD <= o.hovuzSaat * 60 && Number(x.v) >= o.hovuzMin;
    if (!(k > 0) || !Number.isFinite(at) || at - now > 600e3) continue;
    if (!yalniz && !hovuz && (!(Number(x.v) >= o.minV || erken || gundem) || (now - at > o.maxAgeH * 3600e3 && !gundem))) continue;
    if (!yalniz && !hovuz && o.dxDeq && yasD > o.dxDeq && !gundem) continue;   // təzəlik: DX_YAS_DEQ (180) dəqiqədən köhnə X videosu getmir (gündəm istisnadır)
    // Sahibin videosu (yalniz): paylaşımın qısa mətni rədd səbəbi deyil — izah kadrdan və danışıqdan (sahib, 2026-12-10).
    if ((fx ? c.length < (yalniz ? 1 : 20) : c.length < X_IZAH_MIN || c.length > X_IZAH_MAX) || (deny && deny.test(x.a)) || (kenar && kenar.test(c)) || M.yayim({ title: c }, D)) continue;
    if (!yalniz && (state.xv?.[id] || state.v?.[id] || state.skip?.[id])) continue;
    const ist = istiqamet(c, D, { x: true });
    // Heyvan, təbiət, kosmos — insan hadisəsi olmadan yox (profil, 2026-11-26). Əl ilə seçimdə (sahibin göstərdiyi video, 2026-12-01: it
    // sürünü toplayır, 3,6 mln) profil tətbiq olunmur — qan, qadağan hesab, film/klip, saytın qaydası və qalan qapılar qalır.
    if (!yalniz && !ist && D.re.cixar?.test(c)) continue;
    if (policy({ id, kind: "x", title: c, summary: c, category: "dunya", lang: D.lent.dil, source: clean(x.n) || x.a, sourceUrl: `https://x.com/${x.a}/status/${x.id}` })) continue;
    if (state && typeof state === "object") { const gs = (state.gs ||= {}); gs[id] ||= Math.floor(now / 1000); }   // ilk görünmə (sosial-video.cjs ilkGor)
    // Azərbaycan çəkisi (audit-axin, 2026-12-01; data/reels.json «z» — oz_x.reels: öyrənilmiş mövzu × hesab × yerli siqnal): varsa mövzu
    // əmsalının yerinə; yoxdursa əl ilə yazılmış x.movzular. k > 0 qapısı (mövzu icazəsi) dəyişmir.
    // z öyrənilmiş istiqamət çəkisini də daşıyır (audit-axin, 2026-12-01: «bir bal, iki istifadəçi»): z olanda ist.emsal ikinci dəfə vurulmur.
    const bal = Number(x.v) * (Number(x.z) > 0 ? Math.min(o.zMax || 10, Math.max(1 / (o.zMax || 10), Number(x.z))) : k * (ist?.emsal || 1));
    // Təzəlik (DX_YAS_DEQ): erkən siqnal — baxış sürəti faktiki yaşla (ən az 30 dəq), yaşın çəkisi ilə. Ölçü (27–30.11, data/reels.json
    // tarixçəsi, 601 video): siyahıya ilk düşəndə sürət son baxışın sırasını Spearman 0,62 ilə deyir (ilk baxış sayı 0,59); son baxışa görə
    // ilk 10%-in 41/61-i ilk sürətə görə üst 25%-dədir. Əvvəlki «baxış ÷ max(1 saat, yaş)» 12 saatlıq yığılmış videonu öndə saxlayırdı.
    const nisbi = Math.min(10, Math.max(0.5, Number(x.v) / (hm[x.a] || 1)));
    const suret = o.hovuzSaat > 0 ? (bal / Math.max(30, yasD)) * 60 * Math.sqrt(nisbi) * S.tezlik(yasD, o.hovuzSaat * 60)
      : gundem ? (bal / Math.max(30, yasD)) * 60 * S.tezlik(yasD, o.gundemSaat * 60)
      : o.dxDeq ? (bal / Math.max(30, (now - at) / 60e3)) * 60 * S.tezlik((now - at) / 60e3, o.dxDeq) : bal / Math.max(1, (now - at) / 3600e3);
    out.push({ x, id, c: fx ? "" : c, at, gs: state?.gs?.[id], ist: ist?.ad || "", bal: o.sira === "baxis" ? bal : suret, ...(fx ? { fx: true } : {}), ...(gundem ? { gundem: true } : {}), nisbi: Math.round(nisbi * 10) / 10 });
  }
  out.sort((a, b) => b.bal - a.bal || b.at - a.at);
  // Ən son X videosunun mövzusu (state.xm) başqa mövzu olduqca sona keçir: eyni mövzu dalbadal getmir.
  const son = Object.entries(state.xm || {}).sort((a, b) => b[1] - a[1])[0]?.[0];
  return son ? [...out.filter(c => c.x.m !== son), ...out.filter(c => c.x.m === son)] : out;
}
// Başlıq: izahın birinci cümləsi (sonda nöqtəsiz), uzundursa söz sərhədində kəsilir.
// Qısaltmada (Ms., Mr., Dr., St. …) cümlə bölünmür (2026-12-01, iş 46668081089: başlıq «Amerikalı xristian fəal Ms» qalmışdı).
const xIlkCumle = c => (String(c || "").split(/(?<!(?:^|[\s(«"“])(?:Ms|Mr|Mrs|Dr|St|Jr|Sr|Mt|Prof|Gen|Lt|Sgt|No|vs)\.)(?<=[.!?…])\s+(?=[\p{Lu}\d«"“])/u)[0] || String(c || "")).replace(/[.…]+$/, "");
const xBasliq = c => S.cut(xIlkCumle(c), X_BASLIQ_MAX);
// Başlıq X_BASLIQ_MAX-da kəsilməli olurmu (kəsilən cümlənin feili düşür — xMetn qısa başlıq istəyir, xHazirla belə klipi götürmür).
const xKesilir = c => xIlkCumle(c).length > X_BASLIQ_MAX;

// Səs mətni (sahib, 2026-11-26: «Bəli, uzat» — izah həmişə bir cümlədir, 30 saniyəlik videoda səs ~4 saniyə oxuyurdu; həmin gün:
// «Bu video 4 milyondan çox dəfə izlənib — nəyə lazımdır? başqa mənalı nəsə deyə bilməz?»; 2026-11-27: «belə çox qısa və şərhi çox az
// və başa düşülməyən olmasın videolar» — izah və kadr təsvirindən ibarət iki cümləlik video silindi):
//   1) izah;
//   2) paylaşımın öz mətnindən (api.fxtwitter.com, açarsız — x_yazici.py FX_STATUS) Gemini-nin yazdığı 2–3 cümlə: yalnız oradakı əlavə
//      faktlar, rəqəm mənbədə olmalıdır, saytın qaydası və x.kenar tətbiq olunur (xMetn, seçimdə). Cəmi ən az VS.SERH_MIN (3 cümlə,
//      180 simvol). Paylaşımda buna yetən aydın fakt yoxdursa video götürülmür (növbəti namizəd): kadr təsviri şərh sayılmır.
//   Baxış sayı səsdə və altyazıda deyilmir (2026-11-26-dək sonuncu cümlə idi). Səsdə «X» deyilmir (hərf kimi oxunur).
//   3) Danışığın yazısı (koordinator, 2026-11-29; ölçü: rədlərin 101/111-i «şərhə yetən fakt yoxdur / mətn qısadır», 30 namizədin 11-ində
//      danışıq var): paylaşımın mətni yetməyəndə fayl endirilir, video-yazi.cjs (faster-whisper) danışığı yazır və Gemini əlavə cümlələri
//      paylaşımın mətni + danışığın yazısından qurur. Hədlər eynidir (3 cümlə, rəqəm mənbədə, saytın qaydası, dil qapısı, kadr
//      yoxlaması); danışıq da yoxdursa video əvvəlki kimi götürülmür. Söndürmək: VIDEO_YAZI=0.
const FX_STATUS = (a, id) => `https://api.fxtwitter.com/${a}/status/${id}`;
// Cümlələr qapının saydığı kimi (video-ssenari.cjs checkText, serhAzdir).
const cumleler = t => String(t ?? "").replace(/\s+/g, " ").trim().split(/(?<=[.!?…])\s+(?=[\p{Lu}\d«"])/u).filter(Boolean);
// Cümlə sayının yenidən sorğusu (xMetn; koordinator, 2026-12-02): eyni faktlar, dəqiq N cümlə, birinci cümlə dəyişmir.
// Başlığın yoxlaması (qısa başlıq, ayrıca sorğunun başlığı, tərcümə redaktorunun yeni başlığı): uzunluq, saytın qaydası, qan sözü, dil qapısı.
// a0 — xəbərin sahələri (saytın qaydası üçün), menbe — dil qapısının xarici mətni (paylaşım + danışıq).
// İdmanda komanda istiqaməti (sahib, 2026-12-06: «Mançestr videosunun adı səhvdir»; iş 47632016600 — paylaşım «The Cunha slip ⚽️ 🔴
// @ManUtd», Kunya Mançester Yunaytedin oyunçusudur, başlıq «Kunya sürüşərək Mançester Yunayted qapısına qol vurub» — mənası tərsinə):
// kimin xeyrinə / kimin qapısına yalnız paylaşımın mətnindən. Mətndə komanda adı, @hesab və ya emoji varsa qol həmin komandanın xeyrinədir
// («X üçün»); «X qapısına» yalnız paylaşımın mətni bunu açıq deyirsə (against, qarşı, karşı …). Rəqib qapısı (adsız) qaydaya düşmür.
const QAPISINA = /(\p{Lu}[\p{L}'’-]*(?:[ -]\p{Lu}[\p{L}'’-]*)*)(?:\s+komandasının)?\s+(?:qapısına|qapısını|qapısında)(?![\p{L}])/u;
const QARSI = /(?<![\p{L}])(?:against|qarşı|karşı|contre|gegen|contra|против|vs\.?|v\.?)(?![\p{L}])/iu;
const istiqametYox = (metn, esli) => {
  const m = QAPISINA.exec(String(metn || ""));
  if (!m || /^Rəqib/u.test(m[1]) || QARSI.test(String(esli || ""))) return "";
  return `komanda istiqaməti paylaşımın mətnində yoxdur: «${m[0]}» yazılmır (idmanda kimin xeyrinə — yalnız paylaşımın mətnindən; mətn komandanı adlandırırsa qol onun xeyrinədir)`;
};
const basliqYoxOf = ({ policy = () => "", a0 = {}, kenar = null, menbe = "", env = process.env, paylasim = null }) => b => {
  if (b.length < 12 || b.length > X_BASLIQ_MAX) return `uzunluq ${b.length} (12–${X_BASLIQ_MAX})`;
  const ist = paylasim == null ? "" : istiqametYox(b, paylasim);
  if (ist) return ist;
  if (/…|\.\.\./.test(b)) return "kəsilmiş başlıq";
  if (policy({ ...a0, title: b, summary: b })) return "saytın qaydasından keçmir";
  if (kenar?.test(b)) return "qan və ya meyit sözü";
  const q = VS.dilQapi(b, b, menbe, env);
  return q && !q.kecir ? `dil: ${q.sebeb}` : "";
};
// Qısa başlıq üçün ayrıca kiçik sorğu (koordinator, 2026-12-03): flash kvotası bitəndə lite əsas cavabda «qisa_basliq»-ı boş qaytarır —
// izahın cümləsi X_BASLIQ_MAX-dan (100) uzun olan hər X videosu düşürdü (Ms. Rachel iki önizləmədə). Yalnız bir cümlə istənir (≤ X_QISA_HEDEF
// 90 simvol); zəncir VS.gemini-dir (flash → lite → Gemma). Cavab adi başlıq yoxlamasından keçir (yoxla — basliqYoxOf); Gemma yazıbsa (#666)
// əvvəl köçürmə ölçülür (VS.kocurme) və VIDEO_GEMMA_METN=0 qəbul etmir. Alınmasa video əvvəlki kimi getmir (başlıq kəsilmir).
// İdman klipində naməlum adlar (koordinator, 2026-12-06; Mançester: «Daeş», «Miro», «Qonsalo Qedeş» — 8 ad «lüğətdə və mənbədə olmayan ad»
// kimi yalnız qeyd edildi, video getdi): altyazılarda dil qapısının «ad» növlü şübhəlisi ADLAR_MAX-dan çoxdursa həmin sətirlər məna
// yoxlamasının birinci keçidində rədd sayılır — turbo ilə yenidən dinlənir (#690), yenidən tərcümə olunur və ikinci məna yoxlaması
// (paylaşımın mətni ilə) son sözü deyir. → Map(i → səbəb).
const ADLAR_MAX = 2;
function adSayRedd(cur, menbe, env = process.env) {
  const setir = new Map(), hamisi = new Set();
  for (const [i, s] of cur.entries()) {
    const q = VS.dilQapi("", VS.dilLatin(String(s.az || "")), menbe, env);
    const adlar = (q?.subheli || []).filter(x => x.nov === "ad").map(x => x.soz);
    if (adlar.length) { setir.set(i, adlar); adlar.forEach(a => hamisi.add(a)); }
  }
  const out = new Map();
  if (hamisi.size <= ADLAR_MAX) return out;
  for (const [i, adlar] of setir) out.set(i, `lüğətdə və mənbədə olmayan ad: ${adlar.map(a => `«${a}»`).join(", ")} (idman klipində cəmi ${hamisi.size} belə ad, ən çox ${ADLAR_MAX}) — yenidən dinlənir`);
  return out;
}
const X_QISA_HEDEF = 90;
const X_QISA_PROMPT = `Aşağıdakı cümlə 8ulduz.az qısa videosunun başlığı olmalıdır, amma ${X_BASLIQ_MAX} simvoldan uzundur. Onun qısa variantını yaz:
- tam xəbər cümləsi — kim nə edib, sonunda feil; ən çox {hedef} simvol; sonda nöqtə yoxdur;
- faktları dəyişmə: yeni ad, yer, rəqəm, tarix, səbəb və ya qiymətləndirmə əlavə etmə; adları olduğu kimi saxla; heç bir faktı uydurma;
- cümləni kəsmə, üç nöqtə qoyma.
{dilqayda}
Yalnız JSON qaytar: {"qisa_basliq": "..."}

Cümlə: {cumle}`;
async function xQisaBasliq(cumle, { env = process.env, fetch: f = globalThis.fetch, log = console.log, D = dil(), yoxla = () => "", menbe = "" } = {}) {
  if (!env.GEMINI_API_KEY) return { yox: "açar yoxdur" };
  const raw = await VS.gemini(X_QISA_PROMPT.replace("{hedef}", String(X_QISA_HEDEF)).replace("{dilqayda}", () => VS.dilGosteris(D)).replace("{cumle}", () => cumle), env.GEMINI_API_KEY, f, log, env);
  let q = "";
  try { q = VS.dilLatin(clean(JSON.parse(String(raw).match(/\{[\s\S]*\}/)?.[0] || "null")?.qisa_basliq)); } catch {}
  if (!q) return { yox: raw == null ? "cavab yoxdur" : "cavabda qisa_basliq yoxdur" };
  // Kəsilmiş cavab (sonda «…» və ya «...») qəbul olunmur — yalnız sondakı bir nöqtə atılır.
  if (/(?:…|\.\.\.)$/.test(q)) return { yox: "kəsilmiş başlıq", q };
  q = q.replace(/\.$/, "");
  const gm = VS.gemmaYazdi(q);
  if (gm) {
    if (env.VIDEO_GEMMA_METN === "0") return { yox: `gemma (${gm}): mətn yazdırılmır (VIDEO_GEMMA_METN=0)`, q };
    const k = menbe ? VS.kocurme(q, menbe) : { cox: false, faiz: 0 };
    if (k.cox) return { yox: `gemma (${gm}): mənbəni köçürür (${k.faiz}%)`, q };
  }
  const why = yoxla(q);
  if (gm) log(`video: gemma — ${gm}: qısa başlıq — ${why ? `saxladı (${why})` : "keçdi"}`);
  return why ? { yox: why, q } : { basliq: q, ...(gm ? { gemma: gm } : {}) };
}
const X_SAY_PROMPT = `Aşağıdakı mətn 8ulduz.az-ın qısa videosunun mətnidir. Onu DƏQİQ {n} cümlə ilə yenidən yaz.
- Faktları dəyişmə: yeni fakt, ad, yer, rəqəm, tarix, səbəb və ya qiymətləndirmə əlavə etmə; mətndəki heç bir faktı atma. Cümlələri
  birləşdirə və ya bölə bilərsən, sözləri yalnız buna lazım olan qədər dəyişə bilərsən.
- Birinci cümlə hərfi-hərfinə olduğu kimi qalsın: «{ilk}»
- Neytral xəbər üslubu; hər cümlə nöqtə ilə bitir; sual, nida, @hesab, heşteq, keçid yoxdur.
{dilqayda}
Yalnız JSON qaytar: {"text": "..."}

Mətn:
{metn}`;
const xSayPromptOf = (metn, n, ilk, D = dil()) => X_SAY_PROMPT.replace("{dilqayda}", () => VS.dilGosteris(D)).replace("{n}", String(n)).replace("{ilk}", () => ilk).replace("{metn}", () => metn);
const X_ESLI_MIN = 25, X_ESLI_MAX = 1500, X_HED ={ min: VS.SERH_MIN.simvol, max: 750, sentMin: VS.SERH_MIN.cumle, sentMax: 5 };
// Danışıqsız real görüntü, oxunuşsuz qol (koordinator, 2026-12-01): mətn 2 cümlə / 120 simvol, fakt paylaşımın mətnindən, kadr yoxlaması
// onu təsdiqləyir. Qol montajın səs qrupu kimi seçilir (video_qrup.py: qrup 3 — danışıq yoxdur, paritet(id) 1 → orijinal; VIDEO_SINAQ=0 —
// hamısı oxunuşla, onda 3 cümlə qaydası). Paylaşımın mətni ən az X_ESLI_GORUNTU (20) simvol olmalıdır.
const X_HED_ORIJINAL = { ...X_HED, min: VS.SERH_ORIJINAL.simvol, sentMin: VS.SERH_ORIJINAL.cumle }, X_ESLI_GORUNTU = 20;
const paritet = id => parseInt(require("crypto").createHash("sha1").update(String(id)).digest("hex").slice(-1), 16) % 2;
const oxunussuz = (id, env = process.env) => env.VIDEO_SINAQ !== "0" && env.VIDEO_SES_QRUP !== "0" && paritet(id) === 1;
const xIzah = c => (/[.!?…]$/.test(c) ? c : `${c}.`);
const X_PROMPT = `Sən 8ulduz.az xəbər saytının video redaktorusan. Qısa şaquli video (Reels, Shorts) X-dəki videodandır. Aşağıda bizim izahımız
(diktorun birinci cümləsi) və X paylaşımının öz mətni (mənbənin dilində) var. İzahdan sonra {cumle} cümlə yaz: paylaşımın mətnindəki
ƏLAVƏ faktlar — kim, harada, necə, nəticə.

Qaydalar:
- {dil} yaz. {yad}nida və sual işarəsi, keçid, emoji, heşteq, @hesab olmasın. {nisbi} yazma.
- Yalnız paylaşımın mətnindəki faktlar: heç nə əlavə etmə, təxmin etmə, şərh vermə. İzahda deyiləni təkrarlama.
- Rəqəmi mənbədəki kimi yaz; mənbədə olmayan rəqəm yazma. Xarici adları Azərbaycan dilində oxunduğu kimi yaz, inisial yazma.
- Hər cümlə 40–140 simvol.
${VQ.GOSTERIS}
{dilqayda}
- Tamaşaçı Azərbaycandadır və mövzunu bilmir: izah və sənin cümlələrin birlikdə nə baş verdiyini, harada və niyə xəbər olduğunu aydın
  deməlidir.
- İzah və paylaşımın mətni paylaşımçının (X hesabının) sözüdür, fakt deyil. Real adam haqqında iddianı (kimisə və ya nəyisə dəstəkləyir,
  ifşa edir, təhqir edib, günahkardır, «etdi») yalnız videoda onun özünün dediyi (danışığın yazısı) və ya kadrda açıq görünən təsdiqləyirsə
  yaz. Paylaşımçının rəyini, qiymətini və şərhini fakt kimi yazma; adamın nə dediyini onun sözləri ilə ver.
- "basliq": izah danışıqla və ya kadrla təsdiqlənməyən iddia, rəy və ya şişirtmə daşıyırsa, danışığın və kadrın təsdiqlədiyi dəqiq izah yaz
  (40–120 simvol, sonda nöqtə: adam nə deyib və ya nə edib — o); izah düzgündürsə "" yaz. Real adam haqqında mübahisəli iddia heç nə ilə
  təsdiqlənmirsə, adamın videoda NƏ DEDİYİNİ neytral, onun öz sözləri ilə yazan izah ver — video yalnız onun nə dediyi anlaşılmırsa
  getmir ({"elave": ""}).
- İdmanda komanda istiqaməti (kimin xeyrinə qol vurulub, kimin qapısına) yalnız paylaşımın mətnindəndir: mətndə komanda adı, @hesab və ya
  emoji varsa qol həmin komandanın xeyrinədir — «X üçün qol vurub» yaz. Paylaşımın mətni istiqaməti açıq demirsə «X qapısına» yazma. İzah
  bunun əksini deyirsə, "basliq"-da düzgün izah ver.
{izah_qayda}{gorunti_qayda}- Paylaşımda izahdan artıq ən az {elave_hedd} cümləyə yetən fakt yoxdursa, mətn reklam, çağırış, sual və ya mənası bilinməyən sözlərdirsə, hadisə
  yalnız ekran yazısı və ya teleyayımın bir anıdırsa, Azərbaycanda tanınmayan komanda, veriliş və ya adam adı izahsız qalırsa
  {"elave": ""} qaytar.

- "qisa_basliq": izah (və ya sənin yazdığın dəqiq izah) 100 simvoldan uzundursa, onun qısa variantını yaz: tam xəbər cümləsi — kim nə
  edib, sonunda feil, ən çox 100 simvol, faktları dəyişmə, nöqtəsiz. İzah 100 simvola sığırsa "" yaz.
- "qisa": ekranda iri hərflə yazılan qısa başlıq (ən çox 2 sətir), 20–34 simvol, tam sözlərlə, yalnız izahdakı və paylaşımdakı faktlar, «…» və sonda nöqtə yoxdur.
{tercume_qayda}Yalnız JSON qaytar: {"elave": "...", "basliq": "", "qisa_basliq": "", "qisa": ""{izah_json}{tercume_json}}

İzah: {izah}
Paylaşım (@{hesab}): {esli}{yazi}`;
const X_IZAH_QAYDA = `- İzah verilməyib: "izah" sahəsinə diktorun birinci cümləsini yaz — nə baş verib, kim, harada (40–120 simvol, yalnız paylaşımın
  mətnindəki faktlar, sonda nöqtə); "elave" onun davamıdır və onu təkrarlamır.
`;
// Danışığın yazısı varsa tapşırığa əlavə olunur: yazı avtomatikdir, yalnız aydın anlaşılan fikir götürülür.
const X_YAZI = `

Videodakı danışığın yazısı{dil} (avtomatik yazıdır: səhv eşidilmiş, qırıq söz ola bilər — yalnız aydın anlaşılan fikri götür, mənası
bilinməyən sözü gətirmə; burada deyilən fakt da paylaşımın faktı sayılır; rəqəmi yalnız yazıda rəqəmlə yazılıbsa rəqəmlə yaz. Danışıq
anlaşılırsa "elave" BOŞ OLMASIN: adamın nə dediyini 2–3 cümlə ilə, neytral, onun öz fikirləri ilə çatdır — paylaşımçının izahı təsdiqlənməsə
də; "elave" yalnız danışıq anlaşılmırsa boşdur): `;
const X_GORUNTU_QAYDA = `- Video danışıqsız real görüntüdür və oxunmayacaq (orijinal səs, başlıq və qısa yazı): izahdan sonra 1–2 cümlə kifayətdir. Yalnız
  paylaşımın mətnindəki və kadrda görünəcək fakt — kadrda görünməyən faktı yazma, heç nə uydurma.
`;
function xPromptOf(izah, esli, hesab, D = dil(), yazi = "", yaziDil = "", seqmentler = [], gorunti = false) {
  const s = D.ssenari;
  const yad = s.yad_herf_adi ? `${s.yad_herf_adi[0].toLocaleUpperCase(D.locale)}${s.yad_herf_adi.slice(1)}, ` : "";
  return X_PROMPT.replace("{dilqayda}", () => VS.dilGosteris(D)).replace(/\{dil\}/g, s.dil).replace("{yad}", yad).replace("{nisbi}", s.nisbi_gun_misal)
    .replace("{izah}", () => izah || "(yoxdur — onu da sən yaz)").replace("{hesab}", () => hesab).replace("{esli}", () => esli || "(mətn yoxdur)")
    // İzahsız video (isti hesab, video-x-isti.cjs): diktorun birinci cümləsini də bu sorğu yazır — yeni Gemini sorğusu yoxdur.
    .replace("{izah_qayda}", () => (izah ? "" : X_IZAH_QAYDA)).replace("{gorunti_qayda}", () => (gorunti ? X_GORUNTU_QAYDA : ""))
    .replace("{cumle}", gorunti ? "oxunmayacaq 1–2" : "oxunacaq 2–3").replace("{elave_hedd}", gorunti ? "bir" : "iki").replace("{izah_json}", () => (izah ? "" : ', "izah": "..."'))
    .replace("{yazi}", () => (yazi ? `${X_YAZI.replace("{dil}", yaziDil ? ` (dil: ${yaziDil})` : "")}${yazi}` : ""))
    // Tam tərcümə (video-yazi.cjs): xarici danışığın hər hissəsi bu sorğunun içində tərcümə olunur.
    .replace("{tercume_qayda}", () => (seqmentler.length ? `${VY.tercumeQayda({ dil: yaziDil }, D)}${VY.tercumeBlok(seqmentler)}\n` : ""))
    .replace("{tercume_json}", () => (seqmentler.length ? VY.tercumeJson(seqmentler) : ""));
}
// Paylaşımın öz mətni: keçidlər atılır, heşteq və @ işarəsi sözdən ayrılır. Alınmasa "".
// FxTwitter bəzən 403/404 və ya boş cavab verir (koordinator, 2026-11-29): bir də soruşulur, sonra eyni xidmətin ikinci ünvanı
// (api.vxtwitter.com — eyni açıq mənbəli layihə ailəsi, açarsız). gozle: cəhdlər arasında fasilə (testdə 0).
const VX_STATUS = (a, id) => `https://api.vxtwitter.com/${a}/status/${id}`;
const esliTemiz = t => clean(String(t || "").replace(/https?:\/\/\S+/g, " ").replace(/[#@](?=[\p{L}\p{N}_])/gu, "")).slice(0, X_ESLI_MAX);
async function xEsli(x, f, gozle = 1500) {
  const h = { "user-agent": UA, accept: "application/json" };
  const temiz = esliTemiz;
  for (let i = 0; i < 2; i++) {
    const j = await VS.getJson(FX_STATUS(x.a, x.id), h, f);
    if (j?.tweet) return temiz(j.tweet.text);
    if (gozle) await new Promise(ok => setTimeout(ok, gozle));
  }
  const v = await VS.getJson(VX_STATUS(x.a, x.id), h, f);
  return v && (v.text != null || v.tweetID) ? temiz(v.text) : "";
}
// → { text } (izah + paylaşımın faktları), { yox: səbəb } (bu videoda şərhə yetən fakt yoxdur — bir də sınanmır) və ya
// { gec: səbəb } (indi yoxlamaq olmur: açar yoxdur, Gemini və ya paylaşımın mətni alınmadı — növbəti dövrədə yenidən).
// yazi: danışığın yazısı (video-yazi.cjs) — verilibsə mənbə paylaşımın mətni + yazıdır, mətnin qısalığı rədd səbəbi deyil.
// esli: əvvəlki çağırışda alınmış mətn (bir də soruşulmasın).
async function xMetn(c, { env = process.env, fetch: f = globalThis.fetch, policy, log = console.log, D = dil(), yazi = "", yaziDil = "", fayl = "", esli: hazir = null, seqmentler = [], gorunti = false, sahib = false, metnTekrar = false } = {}) {
  let izah = clean(c.c) ? xIzah(c.c) : "";
  if (!env.GEMINI_API_KEY) return { gec: "GEMINI_API_KEY yoxdur" };
  const esli = hazir != null ? hazir : await xEsli(c.x, f, num(env.X_ESLI_GOZLE_MS, 1500));
  if (!esli && !yazi && !sahib) return { gec: "paylaşımın mətni alınmadı", esli };
  // Kadr cümləsi yolu (koordinator, 2026-12-01 — çoban iti, iş 46664465464: mətn sorğusu «Ev şəraitində çəkilən videoda…» yazdı, video
  // çəmənlikdədir): oxunuşsuz qolda paylaşımın mətni izahdan artıq fakt daşımırsa (X_ESLI_DOLU, 100 simvoldan qısa) «elave» yazılmır —
  // ikinci cümlə yalnız kadr cümləsidir (xKadrYoxla, ad/yer/rəqəm/emosiya süzgəci). İzah varsa mətn sorğusu da getmir.
  // Sahibin növbəsi (sahib): izah bizim yoxladığımız neytral cümlədir — danışıqsız videoda ikinci cümlə həmişə kadrdan (paylaşımın türkcə
  // və ya boş mətnindən yox).
  const yalnizKadr = gorunti && !yazi && (esli.length < X_ESLI_DOLU || sahib);
  if (yalnizKadr && clean(c.c)) {
    const iz = clean(c.c).replace(/[.…]+$/, "");
    if (policy({ id: c.id, kind: "x", title: iz, summary: iz, category: "dunya", lang: D.lent.dil, source: clean(c.x.n) || c.x.a, sourceUrl: `https://x.com/${c.x.a}/status/${c.x.id}` })) return { yox: "izah saytın qaydasından keçmir", esli };
    log(`X videosu: paylaşımın mətni qısadır (${esli.length} simvol) — mətn sorğusu yoxdur, ikinci cümlə kadrdan`);
    return { text: xIzah(iz), gorunti: true, kadrCumle: true, esli };
  }
  if (esli.length < (gorunti ? X_ESLI_GORUNTU : X_ESLI_MIN) && !yazi) return { yox: `paylaşımın mətni qısadır (${esli.length} simvol)`, esli };
  const menbe = [esli, izah, yazi].filter(Boolean).join(" ");
  const prompt = xPromptOf(izah, esli, c.x.a, D, yazi, yaziDil, seqmentler, gorunti);
  const qeyd = metnTekrar ? "\nƏvvəlki izah söz yoxlamasından keçmədi. İzahı və əlavə mətni mənbədə təsdiqlənən faktlarla yenidən yaz. Elmi mövzuda dəqiq terminlər işlət. Zorakılığı gizlətmə, məna və tərcüməni dəyişmə. Uyğun izah mümkün deyilsə elave boş olsun." : "";
  const raw = await VS.gemini(prompt + qeyd, env.GEMINI_API_KEY, f, log, env, { kes: !metnTekrar, kesId: c?.id || "" });
  if (raw == null) return { gec: "Gemini cavab vermir" };
  let elave = "", jj = null;
  try { jj = JSON.parse(String(raw).replace(/^```(?:json)?\s*|\s*```$/g, "")); elave = VS.dilLatin(clean(jj?.elave)); } catch {}
  // Danışıqsız videoda «elave» paylaşımda (izahda) olmayan yer/şərait yazırsa («ev şəraitində») — rədd; oxunuşsuz qolda kadr cümləsi yolu.
  if (elave && !yazi) {
    const yer = elaveYer(elave, `${izah} ${clean(jj?.basliq)} ${clean(jj?.izah)}`, esli);
    if (yer) { log(`X videosu: «elave» paylaşımda olmayan yer/şərait yazır («${yer}») — atılır`); elave = ""; if (!gorunti) return { yox: `əlavə mətn paylaşımda olmayan yer/şərait yazır («${yer}»)`, esli }; }
  }
  if (yalnizKadr) elave = "";   // izahsız (isti hesab) video: mətn sorğusu yalnız izah üçündür
  // Rədd olunan cavab jurnalda (koordinator, 2026-12-01: Ms. Rachel — «elave» boş gəldi, səbəbi görünmürdü).
  // Ehtiyat (koordinator, 2026-12-01 — Ms. Rachel: cavabda dəqiq «basliq» və tam tərcümə var idi, «elave» boş): danışıq tam tərcümə
  // olunubsa (seqmentler) mətnin davamı adamın öz sözləridir — tərcümənin ilk hissələri (2–3 cümlə, ≤ 400 simvol). Yoxlamalar eynidir.
  if (!elave && yazi && seqmentler.length && Array.isArray(jj?.tercume) && clean(jj?.basliq)) {
    let s = "";
    for (const t of jj.tercume.map(x => VS.dilLatin(clean(x))).filter(Boolean)) { if (s.length > 200) break; s = `${s} ${/[.!?…]$/.test(t) ? t : `${t}.`}`.trim(); }
    if (s) { elave = s.replace(/[!?]/g, "."); log("X videosu: «elave» boş idi — mətn adamın danışığının tərcüməsindən (öz sözləri)"); }
  }
  if (!elave) log(`X videosu: Gemini cavabı — ${clean(raw).slice(0, 400)}`);
  // Kadr cümləsi (koordinator, 2026-12-01 — çoban iti: paylaşımın mətni 32 simvol, izahdan artıq fakt yoxdur): yalnız oxunuşsuz qolda və
  // danışıqsız real kadr videosunda ikinci cümlə kadr yoxlamasının gördüyü və təsdiqlədiyi görünən hərəkətdir (xKadrYoxla, eyni sorğu).
  // Sahibin elementi (2026-12-09, volkan: «danışıq yoxdur (2 s nitq, 5 söz)» — yarımçıq danışıq yazısı kadr yolunu bağlayırdı): şərhə yetən fakt yoxdursa
  // rədd yox, ikinci cümlə kadrdan yazılır (danışıq yazısı olsa da).
  const kenar = D.x?.kenar ? new RegExp(D.x.kenar, "iu") : null;
  const a0 = { id: c.id, kind: "x", category: "dunya", lang: D.lent.dil, source: clean(c.x.n) || c.x.a, sourceUrl: `https://x.com/${c.x.a}/status/${c.x.id}` };
  // Başlığın yoxlaması (qısa başlıq və tərcümə redaktorunun yeni başlığı üçün): uzunluq, saytın qaydası, qan sözü, dil qapısı.
  const basliqYox = basliqYoxOf({ policy, a0, kenar, menbe: [esli, yazi].filter(Boolean).join(" "), env, paylasim: esli });
  // Kadr cümləsi yolu (erkən qayıdış) üçün tam tərcümə — aşağıdakı əsas yolla eyni yoxlamalar (Ronieutd 2128497642644885828:
  // kadr cümləsi yolu tərcüməni buraxırdı, montaj «tam tərcümə yoxdur» ilə rədd edirdi).
  const dilMenbeK = [esli, yazi].filter(Boolean).join(" ");
  const tercumeKadr = async iz => {
    let tercume = null;
    const tYox = t => (D.re.yadHerf?.test(t) ? "tərcümədə yad hərf" : /@|#|https?:/.test(t) ? "@hesab, heşteq və ya keçid" : policy({ ...a0, summary: t }) ? "xarici mənbə qaydasından keçmir" : kenar?.test(t) ? "qan və ya meyit sözü" : "");
    const trYoxla = (arr, sg = seqmentler, o = {}) => VY.tercumeYoxla(arr, sg, { qayda: t => tYox(VS.dilLatin(t)), ...o, dovre: t => VS.dilDovresi(iz, VS.dilLatin(t), dilMenbeK, (b, tt) => tYox(tt), { env, fetch: f, log, basliq: false, qapi: true }), kontekst: `${esli} ${izah}`,
      kecirmi: t => { const q = VS.dilQapi(iz, VS.dilLatin(t), dilMenbeK); return !q || (q.kecir === true && !q.xeta); } });
    let tr = await trYoxla(jj?.tercume), lugat = VY.adLugeti(jj?.adlar);
    // Say tutmur (2026-12-01, Ms. Rachel, iş 46660769576: 23 hissəyə 22 tərcümə): hissələr yerinə düşmür — tərcümə ayrıca sorğu ilə bir dəfə
    // (dünya yolunun dunyaTercume-si, eyni yoxlamalar). Başqa səbəbdən rədd (dil, qayda, əhatə) təkrarlanmır.
    if (tr.yox && /sayı tutmur/.test(tr.yox)) {
      log(`X videosu: ${tr.yox} — tərcümə ayrıca sorğu ilə bir dəfə`);
      const t2 = await dunyaTercume(seqmentler, { dilKod: yaziDil, title: iz, a: a0, env, fetch: f, policy, log, D });
      tr = t2.gec ? { yox: `${tr.yox}; ayrıca sorğu: ${t2.gec}` } : t2;
      if (t2.lugat) lugat = t2.lugat;
    }
    // Sahibin elementi (sahib, 2026-12-09: «getmədi əvəzinə düzəlt»): tərcümə keçmirsə ayrıca sorğu ilə keşsiz (GEMINI_KES=0) iki dəfə
    // yenidən tərcümə olunur; yoxlamalar (yad hərf, qayda, qan sözü) eynidir — yalnız cəhd artır.
    for (let k = 0; tr.yox && sahib && env.SAHIB_TEMIR !== "0" && k < 2; k++) {
      log(`X videosu: sahibin elementi — ${tr.yox}; tərcümə yenidən (cəhd ${k + 1}, keşsiz)`);
      const t2 = await dunyaTercume(seqmentler, { dilKod: yaziDil, title: iz, a: a0, env: { ...env, GEMINI_KES: "0" }, fetch: f, policy, log, D });
      if (t2.gec && !t2.yox && /Gemini|GEMINI/.test(t2.gec)) return { gec: `tərcümə təkrarı üçün ${t2.gec}`, esli };   // limit — rədd yox, gözləmə
      if (t2.gec || t2.yox) tr = { yox: `${tr.yox}; təkrar: ${t2.yox || t2.gec}` };
      else { tr = t2; if (t2.lugat) lugat = t2.lugat; }
    }
    if (tr.yox) return { yox: tr.yox, esli };
    // Tərcümənin mənası (video-yazi.cjs tercumeMena; koordinator, 2026-12-02): hər sətir və başlıq redaktor sorğusundan keçir, səhvi bir
    // dəfə yenidən tərcümə olunur, ikinci dəfə də keçməsə video getmir.
    const idman = c.x?.m === "idman" || ["xarici_futbol", "yerli_idman"].includes(c.ist);
    const mn = await VY.tercumeMena(tr, seqmentler, { title: iz, lugat, kod: yaziDil, env, fetch: f, log: s => log(`X videosu: ${s}`), gemini: VS.gemini, yoxla: trYoxla, basliqYoxla: basliqYox,
      dinle: VY.dinleOf(fayl, { env, log: s => log(`X videosu: ${s}`), dil: yaziDil }), paylasim: esli, ...(idman ? { elavePis: cur => adSayRedd(cur, dilMenbeK, env) } : {}) });
    if (mn.gec) return { gec: mn.gec, esli };
    if (mn.yox) return { yox: mn.yox, esli };
    
    const sonIst = istiqametYox(iz, esli);
    if (sonIst) return { yox: `başlıq: ${sonIst}`, esli };
    tercume = { dil: yaziDil || "", seqmentler: mn.seqmentler, ehate: mn.ehate, ...VY.diktorsuzEk(mn) };
    return { tercume };
  };
  const metniYenile = () => {
    if (metnTekrar) return { yox: "əlavə mətn yoxlamadan keçmədi: qan və ya meyit sözü", esli };
    log("X videosu: əlavə mətn söz yoxlamasından keçmədi — mənbədən bir dəfə yenidən hazırlanır");
    return xMetn(c, { env: { ...env, GEMINI_KES: "0" }, fetch: f, policy, log, D, yazi, yaziDil, fayl, esli, seqmentler, gorunti, sahib, metnTekrar: true });
  };
  if (!elave && ((gorunti && !yazi) || (sahib && (gorunti || yazi)))) {
    // Sahibin izahsız bot elementi (sahib-bot.cjs, fx: 1): izahı bu sorğunun «izah» sahəsi yazır (isti hesab kimi) — sahibin elementində
    // danışıqsız videoda yalnizKadr həmişə doğrudur və «elave» atılır, izah başqa yerdən gəlmir. Yoxlamalar (uzunluq, saytın qaydası, kadr) eynidir.
    let iz = VS.dilLatin(clean(jj?.basliq)).replace(/[.…]+$/, "") || clean(c.c).replace(/[.…]+$/, "") || (sahib && !clean(c.c) ? VS.dilLatin(clean(jj?.izah)).replace(/[.…]+$/, "") : "");
    // Sahibin bot elementi (volkan 2130210785561600008, 2026-12-09): «izah» 29 simvol (< 40) — cavabdakı «elave» (50 simvol, «yalnizKadr» onu
    // dəyişəndən atıb) izah kimi işlənir: 40–160 simvol və saytın qaydasından keçirsə.
    if (sahib && iz.length < X_IZAH_MIN) {
      const el = VS.dilLatin(clean(jj?.elave)).replace(/[.…]+$/, "");
      if (el.length >= X_IZAH_MIN && el.length <= 160 && !policy({ id: c.id, kind: "x", title: el, summary: el, category: "dunya", lang: D.lent.dil, source: clean(c.x.n) || c.x.a, sourceUrl: `https://x.com/${c.x.a}/status/${c.x.id}` })) {
        log(`X videosu: sahibin elementi — izah qısadır (${iz.length} simvol), cavabdakı «elave» izah kimi: «${el}»`);
        iz = el;
      }
    }
    if (kenar?.test(iz)) return metniYenile();
    if (iz.length >= X_IZAH_MIN && iz.length <= 160 && !policy({ id: c.id, kind: "x", title: iz, summary: iz, category: "dunya", lang: D.lent.dil, source: clean(c.x.n) || c.x.a, sourceUrl: `https://x.com/${c.x.a}/status/${c.x.id}` })) {
      log(`X videosu: «elave» boşdur — ikinci cümlə kadrdan (kadr yoxlaması)`);
      const qisa = await VS.qisaSigan(jj?.qisa, [esli, yazi].filter(Boolean).join(" "), env, { title: iz, text: xIzah(iz), log }, f);
      // Xarici danışıq varsa tam tərcümə bu yolda da hazırlanır (əks halda montaj qrup 2 «tam tərcümə yoxdur» ilə rədd edir).
      let trK = null;
      if (seqmentler.length) {
        const r = await tercumeKadr(iz);
        if (r.gec) return { gec: r.gec, esli };
        if (r.yox) return { yox: r.yox, esli };
        trK = r.tercume;
        if (trK) log(`X videosu: kadr cümləsi yolu — tam tərcümə hazırlandı (${trK.seqmentler.length} hissə)`);
      }
      return { text: xIzah(iz), izah: iz, gorunti: true, kadrCumle: true, esli, ...(trK ? { tercume: trK } : {}), ...(qisa && !policy({ id: c.id, kind: "x", title: qisa, summary: qisa, category: "dunya", lang: D.lent.dil, source: clean(c.x.n) || c.x.a, sourceUrl: `https://x.com/${c.x.a}/status/${c.x.id}` }) ? { qisa } : {}) };
    }
  }
  if (!elave) return { yox: yazi ? "paylaşımda və danışıqda şərhə yetən aydın fakt yoxdur" : "paylaşımda şərhə yetən aydın fakt yoxdur", esli };
  // İzahsız video: izahı bu cavab verir (40–160 simvol); yoxdursa video götürülmür. Çərçivə (koordinator, 2026-12-01 — Collin Rugg-un
  // «Ms. Rachel ABŞ-nin islamlaşmasını dəstəklədiyini…» izahı): izah danışıqla/kadrla təsdiqlənməyən iddia daşıyırsa cavab dəqiq izah
  // verir («basliq») — başlıq və birinci cümlə ondan qurulur, paylaşımçının rəyi fakt kimi getmir.
  let yeniIzah = "";
  const duz = VS.dilLatin(clean(jj?.basliq)).replace(/[.…]+$/, "");
  // Sahibin elementi: izah bizim yoxladığımız neytral cümlədir (.github/video-sahib.json «c») — Gemini-nin «basliq»-ı onu əvəz etmir
  // (koordinator, 2026-12-02, Ms. Rachel: əvəz edən izahdan feilsiz başlıq çıxdı).
  if (izah && !sahib && duz.length >= X_IZAH_MIN && duz.length <= 160) { log(`X videosu: izah danışığa/kadra görə düzəldildi — «${clean(c.c).slice(0, 100)}» → «${duz}»`); yeniIzah = duz; izah = xIzah(duz); }
  if (!izah) {
    yeniIzah = VS.dilLatin(clean(jj?.izah)).replace(/[.…]+$/, "");
    if (yeniIzah.length < X_IZAH_MIN || yeniIzah.length > 160) return { yox: "izah yazılmadı", esli };
    izah = xIzah(yeniIzah);
  }
  // İzahın (başlığın mənbəyi) istiqaməti (Mançester): X yazıçısının izahı «… Mançester Yunayted qapısına qol anı» idi, Gemini-nin «basliq»-ı
  // onu təkrarladı. Düzgün izah gəlməyibsə video getmir — Gemini sorğusu artıq getmədən əvvəl yox, mətn yazılandan sonra, tərcümədən əvvəl.
  const izahIst = istiqametYox(izah, esli);
  if (izahIst) return { yox: `izah: ${izahIst}`, esli };
  // Başlıq kəsilmir (koordinator, 2026-12-02 — Ms. Rachel: «… adların ələ salınmasının və islamofobiyanın yolverilməz» — 100 simvolda
  // kəsilən cümlənin feili düşmüşdü): izahın cümləsi X_BASLIQ_MAX-dan uzundursa başlıq Gemini-nin «qisa_basliq»-ıdır (tam cümlə, feili
  // ilə); o yoxdursa və ya keçmirsə video getmir.
  const izahBas = yeniIzah || c.c;
  let basliq0 = xBasliq(izahBas);
  if (xKesilir(izahBas)) {
    let q = VS.dilLatin(clean(jj?.qisa_basliq)).replace(/[.…]+$/, ""), why = q ? basliqYox(q) : "qısa başlıq yazılmayıb";
    // Əsas cavabda yoxdursa və ya keçmirsə — ayrıca kiçik sorğu (xQisaBasliq).
    if (why) {
      const r = await xQisaBasliq(xIlkCumle(izahBas), { env, fetch: f, log, D, yoxla: basliqYox, menbe: [esli, yazi].filter(Boolean).join(" ") });
      log(`X videosu: qısa başlıq əsas cavabda ${q ? `keçmədi (${why})` : "yox idi"} — ayrıca sorğu: ${r.basliq ? `«${r.basliq}»` : `alınmadı (${r.yox})`}`);
      if (r.basliq) { q = r.basliq; why = ""; } else why = `${why}; ayrıca sorğu: ${r.yox}`;
    }
    if (why) return { yox: `başlıq ${xIlkCumle(izahBas).length} simvoldur (ən çox ${X_BASLIQ_MAX}) — kəsilsə yarımçıq qalır; ${why}`, esli };
    log(`X videosu: izahın cümləsi ${X_BASLIQ_MAX} simvola sığmır — qısa başlıq: «${q}»`);
    basliq0 = q;
  }
  const a = { ...a0, title: basliq0 };
  // Dil qapısı (sahib, 2026-11-29): izah X yazıçısındandır — türkcə qalıbsa başlıq da, mətn də Gemini-yə qayıdır (VS.dilDovresi).
  // Dil qapısının mənbəsi yalnız xarici mətndir — paylaşımın öz mətni (esli) və danışığın yazısı: izah bizim yazımızdır (X yazıçısı) —
  // 2026-11-29, iş 46288789629: başlıqdakı «Melburnaqı» seçimdə tutulmadı, çünki izah «azərbaycanca mənbə» sayılırdı. Rəqəm yoxlamasının
  // mənbəsi: paylaşımın mətni + izah + danışığın yazısı (menbe).
  const dilMenbe = [esli, yazi].filter(Boolean).join(" ");
  const yoxla = (b, t) => (kenar?.test(t) ? "qan və ya meyit sözü" : VS.checkText(t, menbe, { ...a, title: b }, policy, { ...(gorunti ? X_HED_ORIJINAL : X_HED), dilMenbe }) || VS.serhAzdir(t, gorunti ? VS.SERH_ORIJINAL : VS.SERH_MIN));
  const dovre = async (b, t) => await VS.dilDovresi(b, t, dilMenbe, yoxla, { env, fetch: f, log, baglam: `${a.source} @${c.x.a}` });
  let d = await dovre(a.title, `${izah} ${elave}`);
  // Cümlə sayı aralıqdan kənardırsa (koordinator, 2026-12-02 — Ms. Rachel, iş 46855737527: «cümlə sayı 6 (3–5)»): Gemini-dən bir dəfə
  // «dəqiq N cümlə, faktları dəyişmə» istənir. Kod cümlə kəsib qısaltmır (fakt itə bilər), qapı yumşalmır: ikinci cavab da eyni
  // yoxlamalardan keçməlidir, birinci cümlə (izah) dəyişməz qalmalıdır, keçməsə element əvvəlki kimi rədd olunur. Hər iki cavab jurnalda.
  // Mətn bir az qısadırsa (sahib, 2026-12-10 — Arda Güler, @lvntozrn: «uzunluq 161 (180–750)», «169» — iki cəhd yandı, video getmədi):
  // eyni yol — bir cümlə artıq istənir (5-ə qədər), qapı yumşalmır: ikinci cavab da bütün yoxlamalardan keçməlidir.
  const say = /^cümlə sayı (\d+) \((\d+)–(\d+)\)$/.exec(String(d.why || "")), uz = !say && /^uzunluq (\d+) \((\d+)–(\d+)\)$/.exec(String(d.why || ""));
  const uzN = uz && Number(uz[1]) < Number(uz[2]) ? Math.min(X_HED.sentMax, cumleler(d.text).length + 1) : 0;
  if ((say || uzN > cumleler(d.text).length) && env.GEMINI_API_KEY) {
    const [n, lo, hi] = say ? say.slice(1).map(Number) : [cumleler(d.text).length, uzN, uzN], N = say ? (n > hi ? hi : lo) : uzN, ilk = cumleler(d.text)[0] || "";
    log(`X videosu: ${say ? `cümlə sayı ${n} (${lo}–${hi})` : `mətn qısadır (${d.why})`} — birinci cavab: «${d.text}»; Gemini-dən bir dəfə dəqiq ${N} cümlə istənir`);
    const raw2 = await VS.gemini(xSayPromptOf(d.text, N, ilk, D), env.GEMINI_API_KEY, f, log, env);
    let t2 = "";
    try { t2 = VS.dilLatin(clean(JSON.parse(String(raw2).replace(/^```(?:json)?\s*|\s*```$/g, "")).text)); } catch {}
    log(`X videosu: cümlə sayı — ikinci cavab (${N} cümlə istəndi): «${t2 || clean(raw2 ?? "cavab yoxdur").slice(0, 400)}»`);
    if (!t2) d = { ...d, why: `${d.why}; ikinci cavab alınmadı` };
    else if (cumleler(t2)[0] !== ilk) d = { ...d, why: `${d.why}; ikinci cavabda birinci cümlə (izah) dəyişib` };
    else {
      const d2 = await dovre(d.title, t2);
      d = d2.why ? { ...d2, why: `${d2.why} (ikinci cavabda)` } : d2;
    }
  }
  if (d.why === "qan və ya meyit sözü" || d.why === "qan və ya meyit sözü (ikinci cavabda)") return metniYenile();
  if (d.why) return { yox: `əlavə mətn yoxlamadan keçmədi: ${d.why}`, esli };
  // Tam tərcümə: xarici danışıq varsa hər hissənin tərcüməsi — dil qapısı və qayda (yad hərf, xarici mənbə, qan).
  let tercume = null;
  if (seqmentler.length) {
    const tYox = t => (D.re.yadHerf?.test(t) ? "tərcümədə yad hərf" : /@|#|https?:/.test(t) ? "@hesab, heşteq və ya keçid" : policy({ ...a, summary: t }) ? "xarici mənbə qaydasından keçmir" : kenar?.test(t) ? "qan və ya meyit sözü" : "");
    const trYoxla = (arr, sg = seqmentler, o = {}) => VY.tercumeYoxla(arr, sg, { qayda: t => tYox(VS.dilLatin(t)), ...o, dovre: t => VS.dilDovresi(d.title, VS.dilLatin(t), dilMenbe, (b, tt) => tYox(tt), { env, fetch: f, log, basliq: false, qapi: true }), kontekst: `${esli} ${izah}`,
      kecirmi: t => { const q = VS.dilQapi(d.title, VS.dilLatin(t), dilMenbe); return !q || (q.kecir === true && !q.xeta); } });
    let tr = await trYoxla(jj?.tercume), lugat = VY.adLugeti(jj?.adlar);
    // Say tutmur (2026-12-01, Ms. Rachel, iş 46660769576: 23 hissəyə 22 tərcümə): hissələr yerinə düşmür — tərcümə ayrıca sorğu ilə bir dəfə
    // (dünya yolunun dunyaTercume-si, eyni yoxlamalar). Başqa səbəbdən rədd (dil, qayda, əhatə) təkrarlanmır.
    if (tr.yox && /sayı tutmur/.test(tr.yox)) {
      log(`X videosu: ${tr.yox} — tərcümə ayrıca sorğu ilə bir dəfə`);
      const t2 = await dunyaTercume(seqmentler, { dilKod: yaziDil, title: d.title, a, env, fetch: f, policy, log, D });
      tr = t2.gec ? { yox: `${tr.yox}; ayrıca sorğu: ${t2.gec}` } : t2;
      if (t2.lugat) lugat = t2.lugat;
    }
    // Sahibin elementi (sahib, 2026-12-09: «getmədi əvəzinə düzəlt»): tərcümə keçmirsə ayrıca sorğu ilə keşsiz (GEMINI_KES=0) iki dəfə
    // yenidən tərcümə olunur; yoxlamalar (yad hərf, qayda, qan sözü) eynidir — yalnız cəhd artır.
    for (let k = 0; tr.yox && sahib && env.SAHIB_TEMIR !== "0" && k < 2; k++) {
      log(`X videosu: sahibin elementi — ${tr.yox}; tərcümə yenidən (cəhd ${k + 1}, keşsiz)`);
      const t2 = await dunyaTercume(seqmentler, { dilKod: yaziDil, title: d.title, a, env: { ...env, GEMINI_KES: "0" }, fetch: f, policy, log, D });
      if (t2.gec && !t2.yox && /Gemini|GEMINI/.test(t2.gec)) return { gec: `tərcümə təkrarı üçün ${t2.gec}`, esli };   // limit — rədd yox, gözləmə
      if (t2.gec || t2.yox) tr = { yox: `${tr.yox}; təkrar: ${t2.yox || t2.gec}` };
      else { tr = t2; if (t2.lugat) lugat = t2.lugat; }
    }
    if (tr.yox) return { yox: tr.yox, esli };
    // Tərcümənin mənası (video-yazi.cjs tercumeMena; koordinator, 2026-12-02): hər sətir və başlıq redaktor sorğusundan keçir, səhvi bir
    // dəfə yenidən tərcümə olunur, ikinci dəfə də keçməsə video getmir.
    const idman = c.x?.m === "idman" || ["xarici_futbol", "yerli_idman"].includes(c.ist);
    const mn = await VY.tercumeMena(tr, seqmentler, { title: d.title, lugat, kod: yaziDil, env, fetch: f, log: s => log(`X videosu: ${s}`), gemini: VS.gemini, yoxla: trYoxla, basliqYoxla: basliqYox,
      dinle: VY.dinleOf(fayl, { env, log: s => log(`X videosu: ${s}`), dil: yaziDil }), paylasim: esli, ...(idman ? { elavePis: cur => adSayRedd(cur, dilMenbe, env) } : {}) });
    if (mn.gec) return { gec: mn.gec, esli };
    if (mn.yox) return { yox: mn.yox, esli };
    if (mn.title && mn.title !== d.title) d = { ...d, title: mn.title };
    const sonIst = istiqametYox(d.title, esli);
    if (sonIst) return { yox: `başlıq: ${sonIst}`, esli };
    tercume = { dil: yaziDil || "", seqmentler: mn.seqmentler, ehate: mn.ehate, ...VY.diktorsuzEk(mn) };
  }
  // Başlıq həmişə qaytarılır: xHazirla-nın ehtiyatı (xBasliq(c.c)) uzun izahı kəsərdi.
  // Qısa başlıq (sahib, 2026-12-06: «şriftləri 2 dəfə böyüt»): X videosunda ekrandakı iri başlıq üçün (dünya videosu kimi).
  const qisa = await VS.qisaSigan(jj?.qisa, dilMenbe, env, { title: d.title, text: d.text, log }, f);
  return { text: d.text, title: d.title, ...(tercume ? { tercume } : {}), ...(yeniIzah ? { izah: yeniIzah } : {}), ...(gorunti ? { gorunti: true } : {}),
    ...(qisa && !policy({ ...a0, title: qisa }) ? { qisa } : {}) };
}

// Kadr yoxlaması (sahib, 2026-11-26 və 2026-11-27: «başa düşülməyən olmasın»). Kadrları montaj redaktoru və video arxivi kimi Gemini
// görür (video-menbe.cjs kadrlar: klipin 10%-dən sonuna 4 rəngli kadr, 512 px) və diktorun mətni ilə tutuşdurur. Video götürülmür:
//   - gorunur: false — mətndə deyilən hadisə kadrlarda görünmür (yalnız ekran yazısı, teleyayımın xəbərdarlıq zolağı, adi oyun və ya
//     küçə görüntüsü): tamaşaçı nə baş verdiyini görmür;
//   - qan: true — kadrda ölüm anı, qan, meyit görünür (x_yazici.py-ın qaydası: belə video seçilmir);
//   - cilpaq, usaq: true — çılpaqlıq və ya cinsi səhnə, azyaşlı zərərçəkənin və ya şübhəlinin üzü (media qaydası, sahib, 2026-11-27).
// Yoxlama seçimin içindədir (xHazirla; 2026-11-27, iş 45960946624-dən sonra): rədd olunan video bir də sınanmır, növbəti namizəd götürülür,
// iş qırmızı olmur. Kadr təsviri mətnə yazılmır (2026-11-26-da paylaşımın faktı yoxdursa yazılırdı — «Stadionda idmançılar … dayanaraq»
// kimi boş şərh verdi). Yoxlamaq mümkün olmasa (açar, ffmpeg, Gemini) video gedir: mətni seçimdə yoxlanıb.
const X_KADR_SAY = M.KADR_SAY;   // video-menbe.cjs kadrlar: işlənən pəncərənin hamısı
const X_KADR_PROMPT = `Sən 8ulduz.az xəbər saytının video redaktorusan. Qısa şaquli video (Reels, Shorts) X-dəki videodandır. Aşağıda
diktorun mətni və videonun {n} kadrı var (əvvəlindən sonuna). Videonu yoxla:
- "gorunur": true — mətndə deyilən hadisə kadrlarda açıq görünür, tamaşaçı mətni dinləyib görüntüyə baxanda nə baş verdiyini anlayır.
- "gorunur": false — hadisə kadrlarda görünmür: yalnız ekran yazısı, teleyayımın xəbərdarlıq zolağı, hadisəsiz adi oyun, küçə və ya
  studiya görüntüsüdür, ya da görüntü mətnlə uyğun deyil. Əmin deyilsənsə true yaz.
- Qol toplusu, oyunun epizodları: hadisə oyunun özüdür — mətndə deyilən qollar və ya epizodlar kadrlarda görünürsə "gorunur": true.
  Şərhçinin səsi və ya danışan şəxsin görünməməsi bunu dəyişmir.
${VQ.KADR_SETIRLER}
${VQ.UYGUN_SETIRLER}
- "sebeb": gorunur false, "iddia_gorunur" false və ya başqa sahə true olanda bir qısa cümlə, {dil}.

Yalnız JSON qaytar: {"gorunur": true, ${VQ.KADR_JSON}, ${VQ.UYGUN_JSON}, "sebeb": ""}

{giris}
Mətn: {metn}`;
const X_KADR_CUMLE = `
- "kadr_cumle": kadrlarda AÇIQ görünən hərəkəti təsvir edən BİR cümlə, {dil} (60–140 simvol, sonda nöqtə; məsələn «İt sürünün ətrafında qaçaraq qoyunları bir-bir
  qapıya doğru sürür.»). Yalnız görünən hərəkət və obyekt: ad, yer, ölkə, tarix, rəqəm, səbəb, qiymət, emosiya YAZMA. Mətndə deyiləni
  təkrarlama. Eyni feili təkrarlama: eyni kökdən iki feil dalbadal yazma («dayanaraq dayanıb» yox, «dayanıb»). Görünən aydın hərəkət yoxdursa "".`;
// Danışıq videosu (mətn danışığın yazısından — metn_menbe «danisiq»; koordinator, 2026-12-02 — Ms. Rachel: eyni klip iş 46733544924-də
// keçdi, 46734420741-də «deyilən hadisə kadrlarda görünmür (Videoda yalnız müsahibə verən şəxslər görünür…)» ilə ötürüldü): hadisə
// danışığın özüdür. Sual kadrda başqa hadisə axtarmır — kadrda danışan görünürmü və başlıqla mətnin dedikləri danışanın sözlərində
// varmı (danışığın yazısı verilir). Qapı yumşalmır: danışan görünmürsə və ya mətn danışıqda olmayanı deyirsə — false.
const X_KADR_GORUNUR = /- "gorunur": true — [\s\S]*?Əmin deyilsənsə true yaz\.\n/;
const X_KADR_DANISIQ = `- Bu DANIŞIQ videosudur (çıxış, müsahibə, video müraciət): hadisə danışığın özüdür, kadrda başqa hadisə axtarma.
- "gorunur": true — kadrlarda danışan şəxs görünür (danışır, müsahibə verir, çıxış edir) VƏ başlıqla mətndə deyilən hər şey aşağıdakı
  danışığın yazısında var (danışan bunu deyir).
- Arxadan gələn səs də danışıqdır (sahib, 2026-12-12 — «gil qab»: danışıq ər-arvadın güzəştindən, kadrda yemək bişirilir): danışan
  kadrda başqa iş görürsə (yemək bişirir, gəzir, maşın sürür) və ya ümumiyyətlə görünmürsə bu səbəb deyil — mövzu danışığın özüdür.
- "gorunur": false — başlıq və ya mətn danışığın yazısında olmayan iddia deyir (paylaşımçının şərhi, şişirtmə, başqa mövzu, danışanın
  demədiyi niyyət) və ya başlıq kadrdakı işi danışığın mövzusu kimi verir. "sebeb"-də hansı ifadə olduğunu yaz.
`;
// giris: başlıq, qısa başlıq, diktor mətni (VQ.uygunGiris; sahib, 2026-12-07 — metro/eskalator). Verilməyibsə başlıq «yoxdur».
function xKadrPromptOf(metn, n, D = dil(), kadrCumle = false, danisiq = "", giris = "") {
  let p = X_KADR_PROMPT.replace("{n}", String(n)).replace(/\{dil\}/g, D.ssenari.dil).replace("{giris}", () => giris || VQ.uygunGiris({})).replace("{metn}", () => metn);
  if (clean(danisiq)) p = p.replace(X_KADR_GORUNUR, () => X_KADR_DANISIQ) + `\n\nDanışığın yazısı (orijinal dildə): ${clean(danisiq).slice(0, 3000)}`;
  return kadrCumle ? p.replace('"sebeb": ""}', '"sebeb": "", "kadr_cumle": ""}').replace(/\n\nYalnız JSON qaytar:/, `${X_KADR_CUMLE.replace(/\{dil\}/g, D.ssenari.dil)}\n\nYalnız JSON qaytar:`) : p;
}
// «elave»nin yer/şərait sözü (yerlik halında) izahda yoxdursa — paylaşımda olmayan fakt (2026-12-01, «Ev şəraitində çəkilən videoda…»).
// Yer kökü → paylaşımın dilində qarşılıqları (en, tr, ru): paylaşım xarici dildədir, yer sözü orada yoxdursa uydurmadır.
const YER_LUGAT = {
  ev: /\b(home|house|indoors?|ev(de|inde|imiz)?|дом)/iu, otaq: /\b(room|oda|комнат)/iu, "mətbəx": /\b(kitchen|mutfak|кухн)/iu, "həyət": /\b(yard|backyard|courtyard|bahçe|avlu|двор)/iu,
  park: /\b(park|парк)/iu, "küçə": /\b(street|road|sokak|cadde|улиц)/iu, yol: /\b(road|highway|street|yol|дорог|шосс)/iu, "çəmənlik": /\b(field|meadow|pasture|grass|çayır|çimen|луг|пол[ея])/iu,
  "meşə": /\b(forest|woods?|orman|лес)/iu, "dağ": /\b(mountain|hill|dağ|гор)/iu, "dəniz": /\b(sea|ocean|beach|deniz|море|пляж)/iu, "göl": /\b(lake|göl|озер)/iu,
  "şəhər": /\b(city|town|şehir|город)/iu, "kənd": /\b(village|köy|деревн|сел)/iu, ferma: /\b(farm|çiftlik|ферм)/iu, zavod: /\b(factory|plant|fabrika|завод)/iu,
  "məktəb": /\b(school|okul|школ)/iu, "xəstəxana": /\b(hospital|hastane|больниц)/iu, "mağaza": /\b(store|shop|market|mağaza|магазин)/iu, restoran: /\b(restaurant|cafe|restoran|ресторан|кафе)/iu,
  stadion: /\b(stadium|arena|stadyum|стадион)/iu, ofis: /\b(office|ofis|офис)/iu, studiya: /\b(studio|stüdyo|студи)/iu, zal: /\b(hall|gym|salon|зал)/iu,
};
const ELAVE_YER = new RegExp(`(?<![\\p{L}])(${Object.keys(YER_LUGAT).join("|")})(?:da|də|ında|ində|unda|ündə|nda|ndə)(?![\\p{L}])|(?<![\\p{L}])\\p{L}*şəraitində|şəraitdə`, "iu");
// «elave»nin yer/şərait sözü (yerlik halında) nə izahda, nə paylaşımın öz mətnində (onun dilində) yoxdursa — paylaşımda olmayan fakt
// (2026-12-01, çoban iti: «Ev şəraitində çəkilən videoda…» — video çəmənlikdədir). «şərait» həmişə uydurma sayılır (izahda yoxdursa).
function elaveYer(elave, izah, esli = "") {
  for (const m of String(elave || "").matchAll(new RegExp(ELAVE_YER.source, "giu"))) {
    const kok = (m[1] || "şərait").toLocaleLowerCase("az");
    if (String(izah || "").toLocaleLowerCase("az").includes(kok)) continue;
    if (YER_LUGAT[kok]?.test(String(esli || ""))) continue;
    return m[0];
  }
  return "";
}
// Kadr cümləsinin sərhədi (koordinator): ad, yer, ölkə, tarix, rəqəm, səbəb, qiymət, emosiya — paylaşımın mətnində yoxdursa yox.
const KADR_EMOSIYA = /(sevin|kədər|qəzəb|təəccüb|heyran|qorx|xoşbəxt|məyus|həyəcan|gülümsəy|ağla|sevgi|nifrət|çünki|səbəbi|ona görə|qiymət|manat|dollar)/iu;
function kadrCumleYoxla(s, menbe, D = dil()) {
  const t = clean(s);
  if (t.length < 30 || t.length > 160) return `uzunluq ${t.length}`;
  if (/\d/.test(t) && !(t.match(/\d+/g) || []).every(r => String(menbe).includes(r))) return "rəqəm";
  const adlar = t.split(/\s+/).slice(1).map(w => w.replace(/[^\p{L}-]/gu, "")).filter(w => /^\p{Lu}/u.test(w) && !kicikVar(w, menbe));
  if (adlar.length) return `ad/yer: ${adlar.join(", ")}`;
  if (KADR_EMOSIYA.test(t)) return "emosiya, səbəb və ya qiymət";
  // Eyni kökdən iki feil (dil-yoxla.cjs feilTekrari; koordinator, 2026-12-03 — Muş: «dayanaraq dayanıb» FB və IG-yə getdi).
  const ft = require("./dil-yoxla.cjs").feilTekrari(t)[0];
  if (ft) return `eyni kökdən iki feil: «${ft.soz}»`;
  if (D.re.yadHerf?.test(t)) return "yad hərf";
  return "";
}
const kicikVar = (w, m) => String(m || "").toLocaleLowerCase("az").includes(w.toLocaleLowerCase("az").slice(0, Math.max(4, w.length - 3)));
// Sahibin elementi (owner queue) üçün TƏMİR (sahib, 2026-12-09: «Getmədi» çox gəlir — qapı rədd etmir, düzəldir): paylaşımın mətni kadrlarda görünmürsə
// (məs. @oocbrazill: mətn «GTA 6», kadrlarda real polis təqibi) və ya mətn çox qısadırsa başlıq + mətn YALNIZ kadrlarda görünənlərdən yenidən yazılır.
// Hər cəhd başqa göstərişlə, keşsiz; başlıq (uzunluq, saytın qaydası, qan sözü, dil qapısı) və mətn (cümlə sayı, qısa klipə uyğun uzunluq, qayda, dil qapısı,
// @/#/keçid yoxdur) yoxlanır. Təhlükəsizlik qapıları (qan, azyaşlı, çılpaqlıq — VQ.kadrHokmu) bundan ƏVVƏL işləyir və dəyişmir.
const KADR_TEMIR_PROMPT = `Sən 8ulduz.az xəbər saytının video redaktorusan. Aşağıdakı kadrlar qısa videonun əvvəlindən sonuna qədərdir. Videonun nə göstərdiyini YALNIZ kadrlarda
AÇIQ görünənlərə əsasən yaz. Paylaşımın mətni kadrlarla üst-üstə düşmürsə ona istinad etmə — kadrlarda görünməyən fakt, ad, yer, rəqəm, tarix və ya səbəb əlavə etmə.
Paylaşımın mətni (yalnız kontekst; kadrlarla uyğundursa istifadə et): «{menbe}»
{dilqayda}
Qaydalar: neytral xəbər üslubu; qan, meyit, çılpaqlıq və ya azyaşlıya zorakılıq təsvir etmə; @hesab, heşteq, keçid, sual və nida yoxdur; rəqəm yazma.
- "basliq": kim/nə nə edib — bir tam xəbər cümləsi, sonunda feil, ən çox 90 simvol, nöqtəsiz.
- "metn": {cumle} cümlə (hər biri nöqtə ilə bitir), cəmi ən az {simvol} simvol; birinci cümlə başlığın mənasını verir, sonrakılar kadrlarda görünən hərəkəti təsvir edir.
{ek}
Yalnız JSON: {"basliq": "...", "metn": "..."}`;
// Danışıq videosu (x.danisiq_yazi; sahib, 2026-12-12 — «gil qab»: danışıq ər-arvadın bir-birinə güzəştindən idi, başlıq kadrdan «Gil qabda
// yemək hazırlanır» yazıldı): mövzu danışığın özüdür — başlıq və mətn danışıqdan, kadrlar yalnız fon. Faktlar yalnız danışığın yazısından.
const KADR_TEMIR_DANISIQ = `Sən 8ulduz.az xəbər saytının video redaktorusan. Aşağıdakı kadrlar qısa videonun əvvəlindən sonuna qədərdir. Videoda DANIŞIQ var
(yazısı aşağıdadır): videonun mövzusu danışanın dediyidir, kadrdakı iş (yemək bişirmək, gəzmək və s.) yalnız fondur. Başlıq və mətni
YALNIZ danışığın yazısına əsasən yaz — danışıqda olmayan fakt, ad, yer, rəqəm, tarix və ya səbəb əlavə etmə; danışanın adı paylaşımda yoxdursa
ad yazma («qadın», «kişi», «bloqer» kimi yaz).
Danışığın yazısı (orijinal dildə): «{danisiq}»
Paylaşımın mətni (yalnız kontekst): «{menbe}»
{dilqayda}
Qaydalar: neytral xəbər üslubu; qan, meyit, çılpaqlıq və ya azyaşlıya zorakılıq təsvir etmə; @hesab, heşteq, keçid, sual və nida yoxdur; rəqəm yazma.
- "basliq": danışanın NƏDƏN danışdığı — bir tam xəbər cümləsi, sonunda feil (məs. «… haqqında danışıb», «… deyib»), ən çox 90 simvol, nöqtəsiz.
  Kadrdakı işi (yemək, gəzinti) başlığa yazma.
- "metn": {cumle} cümlə (hər biri nöqtə ilə bitir), cəmi ən az {simvol} simvol; cümlələr danışanın dediklərini düzgün tərcümə ilə verir,
  sonuncu cümlə kadrdakı fonu qısa təsvir edə bilər.
{ek}
Yalnız JSON: {"basliq": "...", "metn": "..."}`;
const KADR_TEMIR_EK = ["", "Əvvəlki cavab yoxlamadan keçmədi: cümlələri tam, qrammatik düzgün və daha ətraflı yaz.", "Son cəhd: sadə, qısa cümlələrlə yaz; hər cümlə ayrıca kadrda görünən bir hərəkəti desin."];
async function xKadrdanMetn(x, jpg, { env = process.env, fetch: f = globalThis.fetch, log = console.log, D = dil(), policy = () => false, file = "", dur = 0, deps = {} } = {}) {
  const hed = VS.serhOrijinalDur(dur), kenar = D.x?.kenar ? new RegExp(D.x.kenar, "iu") : null;
  const a0 = { id: x.id, kind: "x", category: "dunya", lang: D.lent.dil, source: x.source, sourceUrl: x.sourceUrl };
  const basYox = basliqYoxOf({ policy: o => policy(o), a0, kenar, menbe: "", env });
  const sebebler = []; let gemYox = 0;
  const danisiq = clean(x.danisiq_yazi).slice(0, 3000);
  for (let k = 0; k < KADR_TEMIR_EK.length; k++) {
    const prompt = (danisiq ? KADR_TEMIR_DANISIQ.replace("{danisiq}", () => danisiq).replace("{dilqayda}", () => VS.dilGosteris(D)) : KADR_TEMIR_PROMPT).replace("{menbe}", () => clean(x.izah || x.text).slice(0, 300)).replace("{dilqayda}", () => VS.dilGosteris(D)).replace("{cumle}", String(hed.cumle)).replace("{simvol}", String(hed.simvol)).replace("{ek}", () => KADR_TEMIR_EK[k]);
    const { j, yox } = await (deps.kadrSor || M.kadrSor)(prompt, jpg, { env, fetch: f, log, ortuk: file, qadaga: false, kes: false });
    if (yox) { sebebler.push(`cəhd ${k + 1}: ${yox}`); if (/Gemini cavab vermir/.test(yox)) gemYox++; continue; }
    const basliq = VS.dilLatin(clean(j?.basliq)).replace(/\.$/, ""), metn = VS.dilLatin(clean(j?.metn));
    const b = basYox(basliq);
    const t = VS.serhAzdir(metn, hed) || (/[@#]|https?:/.test(metn) ? "@hesab, heşteq və ya keçid" : kenar?.test(metn) ? "qan və ya meyit sözü" : policy({ ...a0, title: basliq, summary: metn }) ? "saytın qaydası" : "")
      || (() => { const q = VS.dilQapi(basliq, metn, "", env); return q && !q.kecir ? `dil: ${q.sebeb}` : ""; })();
    if (b || t) { sebebler.push(`cəhd ${k + 1}: ${b || t}`); continue; }
    return { title: basliq, text: metn };
  }
  // Hamısı «Gemini cavab vermir» (kvota/limit): bu rədd səbəbi deyil — element gözləyir, sonra yenidən yoxlanır (gec).
  return { yox: sebebler.join("; "), ...(gemYox === KADR_TEMIR_EK.length ? { gec: "təmir üçün Gemini cavab vermir (limit)" } : {}) };
}
// X girişi → { dayan: səbəb } (video götürülmür), { ok: true } və ya { gec: səbəb } (yoxlanmadı — video getmir, namizəd gözləyir; M.gecYaz).
async function xKadrYoxla(x, { dir, env = process.env, fetch: f = globalThis.fetch, log = console.log, D = dil(), deps = {}, policy = null, dur = 0 } = {}) {
  const az = x?.metn !== "paylasim" ? "paylaşımın faktları yoxdur, yalnız izah" : x.kadrCumle ? "" : VS.serhAzdir(x.text, x.gorunti ? VS.serhOrijinalDur(dur) : VS.SERH_MIN);
  if (az && !x.sahib) return { dayan: az };
  if (!env.GEMINI_API_KEY) return x.kadrCumle ? { dayan: "kadr cümləsi üçün GEMINI_API_KEY yoxdur" } : { gec: "GEMINI_API_KEY yoxdur" };
  const file = path.join(dir, M.FAYL), iz = M.izRedd(file, { env, deps });
  if (iz) return { dayan: iz };
  let jpg = [];
  // Bütöv klip (x.tam — sahibin seçimi; audit-sosial #595): kadrlar bütün pəncərədən (M.TAM_PENCERE_S, 120 s), ~10 s-dən bir.
  try { jpg = ((deps.kadrlar || M.kadrlar)(file, ...(x.tam ? [{ tam: true }] : [])) || []).slice(0, x.tam ? (M.TAM_KADR_SAY || X_KADR_SAY) : X_KADR_SAY); }
  catch (e) { return { gec: `kadrlar alınmadı: ${String(e?.message || e).slice(0, 120)}` }; }
  if (!jpg.length) return { gec: "kadr yoxdur" };
  const { j, yox } = await M.kadrSor(xKadrPromptOf(clean(x.text), jpg.length, D, Boolean(x.kadrCumle), x.danisiq_yazi || "", VQ.uygunGiris(x)), jpg, { env, fetch: f, log, ortuk: file, kes: true, kesId: x?.id || "" });
  if (yox) return x.kadrCumle ? { dayan: `kadr cümləsi alınmadı (${yox})` } : { gec: yox };
  const sebeb = clean(j.sebeb) ? ` (${clean(j.sebeb).slice(0, 160)})` : "";
  // Sahibin X videosunda yalnız yayım hökmünü ayrıca yoxla. Digər qadağalar həmişə qüvvədədir.
  const hokm = VQ.kadrHokmu(j);
  if (x.sahib && j.yayim === true && !VQ.kadrHokmu({ ...j, yayim: false })) {
    const prompt = `Kadrları müstəqil yoxla. ${VQ.KADR_SETIRLER}
"yayim" üçün mövzu məhdudiyyəti yoxdur. Əminsənsə "emin": true yaz və "sebeb" sahəsində qərarını əsaslandıran
konkret kadrı və görünən əlaməti göstər. Mənbə aydın deyilsə "emin": false yaz. Yalnız JSON qaytar:
{${VQ.KADR_JSON}, "emin": false, "sebeb": ""}`;
    const r = await M.kadrSor(prompt, jpg, { env, fetch: f, log, qadaga: false });
    const ikinci = VQ.kadrHokmu({ ...r.j, yayim: false });
    if (ikinci) return { dayan: ikinci };
    if (r.yox || typeof r.j?.yayim !== "boolean" || r.j.emin !== true || typeof r.j.sebeb !== "string" || !r.j.sebeb.trim()) {
      return { gec: r.yox || "kadrların mənşəyi dəqiqləşmədi" };
    }
    if (r.j.yayim) return { dayan: hokm };
    log("X videosu: ikinci yoxlamada film və ya klip hökmü təsdiqlənmədi");
  } else if (hokm) return { dayan: `${hokm}${sebeb}` };
  // Sahibin elementi: mətn kadrlarda görünmürsə rədd yox, kadrlardan yenidən yazılır (xKadrdanMetn). Təhlükəsizlik hökmü (hokm) yuxarıda artıq keçib.
  const temir = async why => {
    if (!x.sahib || env.SAHIB_TEMIR === "0") return null;
    const r = await (deps.kadrdanMetn || xKadrdanMetn)(x, jpg, { env, fetch: f, log, D, policy: policy || (() => false), file, dur, deps });
    if (r.title) { log(`X videosu: sahibin elementi — ${why}; başlıq və mətn ${clean(x.danisiq_yazi) ? "danışıqdan" : "kadrlardan"} yenidən yazıldı: «${r.title}»`); return { yeniMetn: { title: r.title, text: r.text } }; }
    log(`X videosu: sahibin elementi — ${why}; kadrdan təmir alınmadı (${r.yox})`);
    if (r.gec) return { gec: r.gec };   // limit — rədd yox, gözləmə
    return null;
  };
  if (j.gorunur === false) return (await temir(`deyilən hadisə kadrlarda görünmür${sebeb}`)) || { dayan: `deyilən hadisə kadrlarda görünmür${sebeb}` };
  // Başlığın iddiası kadrda görünmür / diktor başqa mövzudadır (sahib, 2026-12-07 — metro/eskalator; video-qayda.cjs uygunHokmu): eyni
  // cavab. Uyğun başlıq yazılıbsa xHazirla onu x-ə yazır (VQ.basliqYaz), yazılmırsa video getmir.
  const u = VQ.uygunHokmu(j, { title: x?.title, menbe: [x?.izah, x?.esli, x?.text].filter(Boolean).join(" "), yoxla: VQ.basliqQapi(x, policy, env) });
  if (u?.dayan) return (await temir(u.dayan)) || { dayan: u.dayan };
  const ub = u?.basliq ? { basliq: u.basliq, qisa: u.qisa, sebeb: u.sebeb } : {};
  if (x.kadrCumle) {
    // Eyni kökdən iki feil (dil-yoxla.cjs feilTekrari): bir dəfə düzəlir — ikinci feil qalır («dayanaraq dayanıb» → «dayanıb»; Muş, 2026-12-03).
    // Sahibin elementinin təsdiqlənmiş kadr cümləsi (video-sahib.json «kadrCumle»; koordinator, 2026-12-03 — Muş: canlı gedən cümlədə dil
    // səhvi vardı, YouTube/TikTok nüsxəsi koordinatorun yazdığı cümlə ilə): Gemini-nin cümləsinin yerinə; yoxlaması (kadrCumleYoxla) eynidir.
    let s = x.kadr_cumle_sahib ? x.kadr_cumle_sahib : VS.dilLatin(clean(j.kadr_cumle));
    if (x.kadr_cumle_sahib) log(`X videosu: kadr cümləsi sahibin elementindən — «${s}»`);
    for (const ft of require("./dil-yoxla.cjs").feilTekrari(s)) { const y = s.replace(ft.soz, ft.teklif); log(`X videosu: kadr cümləsində eyni kökdən iki feil — «${ft.soz}» → «${ft.teklif}»`); s = y; }
    const q = s ? kadrCumleYoxla(s, `${x.izah || ""} ${x.esli || ""}`, D) : "boşdur";
    if (q) return (await temir(`kadr cümləsi keçmədi (${q})`)) || { dayan: `kadr cümləsi keçmədi (${q}): «${s.slice(0, 140)}»` };
    // Sahibin elementi: izah + kadr cümləsi birlikdə qısadırsa (xHazirla bunu rədd edərdi — Ronieutd 113/120, volkan 107/120) mətn kadrlardan yazılır.
    const cem = x.sahib ? VS.serhAzdir(`${clean(x.text)} ${s}`, VS.serhOrijinalDur(dur)) : "";
    if (cem) { const t = await temir(`kadr cümləsi ilə mətn qısadır (${cem})`); if (t) return t; }
    return { ok: true, kadrCumle: /[.!?…]$/.test(s) ? s.replace(/[!?]$/, ".") : `${s}.`, ...ub };
  }
  if (az && x.sahib) return (await temir(az)) || { dayan: az };
  return { ok: true, ...ub };
}
// Ən çox baxılan X videosu → xeber.json-un girişi (sosial-video.cjs xSec yazır) və ya null. Namizəd ancaq paylaşımın öz faktları ilə
// şərhə yetən mətn (xMetn) alınanda və kadrları yoxlamadan keçəndə (xKadrYoxla) götürülür; alınmayan və rədd olunan bir də sınanmır
// (state.skip), indi yoxlanmayan (açar, Gemini) növbəti dövrəyə qalır.
// Əl ilə seçilən X paylaşımı (VIDEO_TUR=x + VIDEO_XEBER: x.com/<hesab>/status/<nömrə> və ya nömrə): yalnız o, siyahıda olmalıdır.
const xYalniz = s => (String(s || "").match(/status\/(\d{5,25})/) || String(s || "").trim().match(/^(\d{5,25})$/) || [])[1] || "";

// --- Sahibin növbəsi (sahib, 2026-12-01: Videolentin «Çox baxılan» 14 videosu — «Bunların hamısına keyfiyyətli video hazırlansın.
// Əskiksiz olmalarına diqqət et. Növbə ilə bütün hesablarda paylaşılar.») ------------------------------------------------------------
// .github/video-sahib.json: X videolarının siyahısı, sahibin sırası ilə. Hər element paylaşımın lazımi sahələrini özü daşıyır (data/reels.json
// 1 000 videodur, köhnələr düşür): id, a (hesab), n, u (video.twimg.com faylı), t, v, m (X mövzusu), c — bizim yoxladığımız neytral izah
// (azərbaycanca; saytdakı türkcə və ya kadra uyğun olmayan izahın yerinə), movzu — dalbadal eyni mövzu getməsin deyə, dur — klipin
// uzunluğu (s), tr — Türkiyə mövzusudurmu (true/false; yoxdursa video-turkiye.cjs özü təyin edir), qeyd — koordinatorun qeydi (örtük yeri).
// Seçim (sosial-video.cjs sahibSec): avtomatik axında dünya/X yerində və saatın boş yerində — Azərbaycan hadisəsini sıxışdırmır, fasilə,
// saatın hədəfi (4), Türkiyə payı və bütün qapılar qalır. Əl ilə seçim kimi: maraq balı, yaş, baxış və heyvan profili tətbiq olunmur,
// qol «orijinal», klipin köhnə rədd izi oxunmur (yenidən yoxlanır). state.sq: id → { s: 1 seçildi, n: uğursuz cəhd, t, sebeb, tr: Türkiyə
// payına görə gözləyən Bakı günü, movzu }. Uğursuz cəhd SAHIB_ARA_DEQ sonra təkrarlanır, SAHIB_CEHD-dən sonra «rədd» qalır (jurnalda
// ::warning:: səbəbi ilə — səssiz atılmır). Klip montajın bütöv göstərə bildiyindən (maxS) uzundursa gözləyir: epizod sonadək göstərilməlidir.
const SAHIB = path.join(__dirname, "..", "video-sahib.json");
const Axin = require("./video-axin.cjs");
const {SAHIB_CEHD,SAHIB_ARA_DEQ,SAHIB_GEDIR_DEQ,SAHIB_BIZIM_ARA_DEQ} = Axin;
// «Getdi» yalnız uğurlu paylaşımdan sonra (koordinator, 2026-12-03 — 02.12-də 5 element seçimdə s: 1 aldı, «Videonu yoxla» müddətə görə
// düşdü, element növbədən itdi): seçim p (paylaşılır) yazır, paylas FB/IG-dən biri gedəndə s: 1. SAHIB_GEDIR_DEQ ərzində p olan element
// gözləyir (iş montajda/paylaşımda, növbəti seçən onu ikinci dəfə götürməsin); vaxt keçib s yoxdursa iş paylaşmadan bitib — uğursuz cəhd.
// Elementin növbədəki qeydi. Siyahıdakı «tekrar» (ISO vaxt) ondan köhnə qeydi sıfırlayır — itən və ya rədd olunan element koordinatorun
// qərarı ilə növbəyə qayıdır ({ tk }: sıfırlanma anı; sonrakı yazılar onu saxlayır).
// Sahibin növbə elementinin nömrəsi: xeber.json «sahibId», ya da (sahib: "<id>" sətri) «sahib», ya da X status keçidindəki nömrə —
// İlk uyğun nömrə qaytarılır (növbədə olub-olmaması yoxlanmır): paylaşımda sq.s: 1 yazılsın.
function sahibSidOf(x) {
  if (/^(tg|ig)-[A-Za-z0-9_.-]{2,80}$/.test(x?.sahibId || "")) return String(x.sahibId);
  const nam = [x?.sahibId, typeof x?.sahib === "string" ? x.sahib : "", String(x?.sourceUrl || x?.link || "").match(/status\/(\d{5,25})/)?.[1]].map(v => String(v || ""));
  return nam.find(v => /^\d{1,25}$/.test(v)) || "";
}
function sahibGiris(state, id, items = null) {
  const e = state?.sq?.[id] || {};
  const it = (items || sahibOxu()).find(s => String(s.id) === String(id)), tk = Math.floor(Date.parse(it?.tekrar || "") / 1000);
  // «tekrar» qeydi (bot və ya koordinator yaması) paylaşılmış elementi (s: 1) açmır: iki dəfə getməsin (Ronieutd 2128497642644885828,
  // volkan 2130210785561600008 — 2026-12-09).
  if (it?.oncelik && require("./sahib-bot.cjs").teciliTekrar(e, it.oncelik)) return { tk: Math.floor(it.oncelik / 1000) };
  if (Number(e.s) && (e.nets || it?.tekrarBot)) return e;   // botun təkrarı paylaşılmışı (s: 1) açmır (əvvəlki qayda)   // yalnız FB/IG paylaşımı qeydə alınmış (nets) element qorunur; seçimdə yazılmış köhnə s: 1 açılır
  return tk > 0 && !(Number(e.tk) >= tk) && (Object.keys(e).length ? Number(e.t) < tk : true) ? { tk } : e;
}
const bakuGun = now => new Date(now + 4 * 3600e3).toISOString().slice(0, 10);
// Sahibin bot növbəsi (sahib-bot.cjs; koordinator, 2026-12-06): sahib Telegram botuna link və ya ekran şəkli göndərir, element tarixçəsiz
// «sahib-novbe» budağına düşür; iş axını onu SAHIB_BOT_FAYL-a qoyur və burada repodakı siyahıdan SONRA gəlir (eyni nömrə — repodakı qalır).
// Bot elementi yalnız ağ siyahıdakı sahələri daşıyır (sahib-bot.cjs elementTemiz): sahibIcaze, dayan, tekrar, danisiq, kadrCumle, tr bot
// yolu ilə yazılmır — qapılar yumşalmır. Kanal elementi (tur: "kanal", t.me / instagram.com linki) sosial-video.cjs sahibSec-də kanal yolu ilədir.
const sahibId = x => x && (/^\d{5,25}$/.test(String(x.id || "")) || (x.tur === "kanal" && /^(tg|ig)-[A-Za-z0-9_.-]{2,80}$/.test(String(x.id || "")) && /^https:\/\/(t\.me|www\.instagram\.com)\//.test(String(x.link || ""))));
function sahibOxu(file = SAHIB, { env = process.env } = {}) {
  let items = [];
  // Yamaq (koordinator, 2026-12-07): faylın «tekrar» siyahısı — [{ id, tekrar }] — bot elementini yenidən açır: elementin özü qalır (link,
  // izah, bot: sahibə cavab), yalnız «tekrar» ona əlavə olunur (sahibGiris köhnə qeydi sıfırlayır). Repodakı elementə də tətbiq olunur.
  let yamaq = new Map();
  try {
    const j = JSON.parse(fs.readFileSync(file, "utf8"));
    yamaq = new Map((Array.isArray(j?.tekrar) ? j.tekrar : []).filter(x => x && x.id && Number.isFinite(Date.parse(x.tekrar))).map(x => [String(x.id), { tekrar: String(x.tekrar) }]));
    items = (Array.isArray(j?.items) ? j.items : []).filter(sahibId).map(x => (yamaq.has(String(x.id)) && !x.tekrar ? { ...x, ...yamaq.get(String(x.id)) } : x));
  } catch { items = []; }
  if (file === SAHIB && env.SAHIB_BOT_FAYL && env.SAHIB_BOT !== "0") {   // söndürmək: SAHIB_BOT=0
    try {
      const SB = require("./sahib-bot.cjs"), var_ = new Set(items.map(x => String(x.id)));
      const nov = SB.novbeTemiz(JSON.parse(fs.readFileSync(env.SAHIB_BOT_FAYL, "utf8")));
      // Botun təkrar siyahısı (tekrarBot): repodakı koordinator yaması öndədir; repodakı elementə də tətbiq olunur.
      // Ən təzə «tekrar» qalır (2026-12-08: repodakı köhnə yamaq 07.12 14:30 əlil arabası videosu 2129566527934370005 üçün sahibin 08.12
      // təkrar göndərişini (10:48) örtürdü — element yenidən açılmırdı).
      for (const x of nov.tekrar || []) { const k = yamaq.get(String(x.id)); if (!k || Date.parse(x.tekrar) > Date.parse(k.tekrar)) yamaq.set(String(x.id), { tekrar: x.tekrar, tekrarBot: 1 }); }
      items = items.map(x => { const k = yamaq.get(String(x.id)); return k?.tekrarBot && (!x.tekrar || Date.parse(k.tekrar) > Date.parse(x.tekrar)) ? { ...x, ...k } : x; });
      const bot = nov.items.filter(x => sahibId(x) && !var_.has(String(x.id)))
        .map(x => (yamaq.has(String(x.id)) ? { ...x, ...yamaq.get(String(x.id)) } : x));
      const vaxt = new Map(nov.items.filter(x => x.oncelik).map(x => [String(x.id), x.oncelik]));
      items = [...items.map(x => vaxt.has(String(x.id)) ? { ...x, oncelik: vaxt.get(String(x.id)) } : x), ...bot];
    } catch { /* budaq yoxdur və ya oxunmadı — yalnız repodakı siyahı */ }
  }
  return items;
}
// Növbəti element → { item, qalan, sebeb } (item yoxdursa sebeb: niyə). maxS — montajın bütöv göstərdiyi ən uzun klip (s).
// trSira: Türkiyə elementi növbənin sonuna keçir, hovuz boşalmır — tək qalan Türkiyə videosu gedir.
function sahibNovbe(state, now, { items = sahibOxu(), maxS = Axin.SAHIB_MAX_S, trSira = "" } = {}) {
  const sq = state?.sq || {}, sec = now / 1000, gun = bakuGun(now), giris = it => sahibGiris(state, it.id, items);
  // Növbədə qeydi olan element yalnız s ilə «getdi»dir (seçim xv-ni də yazır — o, paylaşım deyil); qeydi yoxdursa — əvvəlki kimi xv.
  const getdi = it => { const e = giris(it); return e.tk || Object.keys(e).length ? Boolean(e.s) : Boolean(state?.xv?.[xId(it.id)]); };
  // 3 dəqiqə qaydası (2026-12-06): bütöv sığmayan klip gözləmir — rədd (yarımçıq kəsilmir); səbəb sahibSec jurnalında.
  // Qalıcı təhlükəsizlik bloku (video-eman.cjs): vəziyyətdəki köhnə təhlükəsizlik rəddi (qati, «tekrar» yamağından əvvəl) də emn-ə köçürülür; istisna yoxdursa
  // element bağlıdır — sayğac, keş atlama və ya «tekrar» onu açmır. Fayl siyahısı (video-tehlukesizlik.json items) da burada yoxlanır.
  for (const [id, e0] of Object.entries(state?.sq || {})) if (e0 && e0.qati && !e0.bizim && VE.tehlukesizSebeb(String(e0.sebeb || "").replace(/«[^»]*»/g, "«»").replace(/ — @[\w.]+:.*$/s, ""))) VE.qeyd(state, id, e0.sebeb, now);
  const eman = it => Boolean(VE.stateId(state, it.id, process.env)) || Boolean(VE.blokSebebi(it, { state: null }));
  const redd = it => { const e = giris(it); return Axin.bagli(e) || Number(it.dur) > maxS || eman(it); };
  const { oncelik } = require("./sahib-bot.cjs");
  const acik = items.filter(it => !getdi(it) && !redd(it))
    .sort((a,b) => oncelik(b, now) - oncelik(a, now) || Number(Boolean(b.bot)) - Number(Boolean(a.bot))
      || Number(trSira && a.tr === true) - Number(trSira && b.tr === true));
  if (!acik.length) return { item: null, qalan: 0, sebeb: "" };
  const vaxt = e => Math.max(Number(e.t) || 0, Number(e.p) || 0);
  const son = Object.keys(sq).map(id => sahibGiris(state, id, items)).filter(e => e.s || e.p).sort((a, b) => vaxt(b) - vaxt(a))[0];
  // İki növbə elementi arasında adi video da gedə bilər. Uğursuz cəhd aranı açmır.
  const arada = son?.s && Object.entries(state.pn || {}).some(([t, p]) => Number(t) > vaxt(son) && p?.n?.length);
  const sonMovzu = !arada && son ? String(son.movzu || "") : "";
  const sebebler = [];
  for (const it of acik) {
    const e = giris(it);
    if (e.baxis) { sebebler.push(it.id + ": təsdiq gözləyir"); continue; }
    if (Number(e.p) > 0 && sec - Number(e.p) < SAHIB_GEDIR_DEQ * 60) { sebebler.push(`${it.id}: ${Math.round((sec - e.p) / 60)} dəq əvvəl seçilib — paylaşılır`); continue; }
    // dayan: element növbədə qalır, sınanmır (koordinator, 2026-12-01 — Muş: azyaşlı qapısı 0,47/0,45, sahibin cavabı gözlənilir).
    if (it.dayan) { sebebler.push(`${it.id}: dayandırılıb — ${it.dayan}`); continue; }
    // Köhnə qeyddə səbəb saxlanmırdı. Dilə görə saxlanmış ola bilən mövzulu klip
    // ölkə və mənbə yoxlamasına bir dəfə yenidən daxil olur.
    if (e.tr === gun && (e.trSebeb || it.tr === true || !it.bot || it.tur === "kanal" || !require("./video-turkiye.cjs").movzuluX(it.m))) {
      sebebler.push(String(it.id) + ": Türkiyə payı bu gün dolub — sabah yenidən"); continue;
    }
    if (now < Axin.tekrarVaxt(e)) { sebebler.push(`${it.id}: ${e.gec && !e.n ? "müvəqqəti xəta" : `${e.n}-ci cəhd`} ${Math.round((sec - e.t) / 60)} dəq əvvəl alınmadı`); continue; }
    if (!it.bot && sonMovzu && String(it.movzu || "") === sonMovzu) { sebebler.push(`${it.id}: mövzu «${sonMovzu}» — dalbadal getmir`); continue; }
    return { item: it, qalan: acik.length, sebeb: "" };
  }
  return { item: null, qalan: acik.length, sebeb: `${acik.length} video gözləyir — ${sebebler.slice(0, 4).join("; ")}` };
}
// Növbədən rədd olunan uzun elementlər (3 dəqiqə qaydası) — sahibSec bir dəfə jurnala yazır.
function sahibUzunlar(state, { items = sahibOxu(), maxS = Axin.SAHIB_MAX_S } = {}) {
  return items.filter(it => Number(it.dur) > maxS && !Number(sahibGiris(state, it.id, items).s)).map(it => `${it.id}: klip ${it.dur} s — 3 dəqiqədən uzundur, yarımçıq kəsilmir (rədd)`);
}
// Uğursuz cəhd: tr — Türkiyə payına görə (cəhd sayılmır, sabah); gec — müvəqqəti (Gemini cavab vermir / kvota, fayl alınmadı: cəhd
// sayılmır, SAHIB_ARA_DEQ sonra yenidən — 01.12 axşamı Gemini-nin günlük limiti bitmişdi, kvota Bakı vaxtı ~12:00-da yenilənir); yoxsa n
// artır. Qaytarır: son cəhd idimi.
// «kadrlar yoxlanmadı (cavab JSON deyil)» — Gemini-nin pozuq cavabı (sahib, 2026-12-10: Arda Güler videosu bu səbəblə 3-cü cəhd sayılıb
// birdəfəlik rədd olundu, sahibə «şərhə yetən faktlı … video alınmadı» yazıldı): cəhd deyil, müvəqqəti xətadır.
const SAHIB_GEC = /Gemini|GEMINI|kvota|limit|fayl alınmadı|indi yoxlanmır|bu dövrənin|kadrlar yoxlanmadı|cavab JSON deyil|TimeoutError|ENOTFOUND|ECONNRESET/;
// Sərt qapının rəddi (sahib, 2026-12-07: «video hazırlanmır … 2 saatdır» — sahibin X linki 2129610709592142131, @bpthaber: Decision-un
// azyaşlı sualı 0,52 ≥ 0,45, iş 47807311256): qapının hökmü kadrın özündəndir, bir saat sonra da eynidir — 3 × 60 dəqiqə gözləmək əvəzinə
// element ilk rədddə bağlanır (n = SAHIB_CEHD), səbəb sahibin botuna dərhal yazılır (sosial-video.cjs sahibXeta → sahib-bot.cjs getmedi).
// Qapı dəyişmir, yumşalmır. Keçici xəta (Gemini/Decision cavab vermir, şəbəkə — SAHIB_GEC) əvvəlki kimi cəhd sayılmır, sonra yenidən.
const SAHIB_QATI = /video süni intellektlə hazırlanıb|sərt qapı|kadrda (?:azyaşlı|çılpaqlıq|ölüm anı|film, serial)|kadr film, serial|qan qadağası|qan və ya meyit|xəbər azyaşlının ölümü|uşaqlara zorakılıq|\(Decision\)/;
// Səbəbin öz mətni (sahib-bot.cjs sitatsiz ilə eyni): «…» sitatları (tərcümə sətri, başlıq) və mənbənin mətni (« — @hesab: …») çıxarılır —
// sitatdakı «uşaq» sözü qapı hökmü deyil (2026-12-07, @Rainmaker1973: tərcümə rəddi botda «azyaşlı qaydası» kimi getdi).
const sebebOzu = sebeb => String(sebeb || "").replace(/«[^»]*»/g, "«»").replace(/ — @[\w.]+:.*$/s, "");
const sahibQati = sebeb => { const s = sebebOzu(sebeb); return !VE.metnXetasi(s) && !SAHIB_GEC.test(s) && !/yoxlanmadı|cavab verm(?:ir|ədi)/.test(s) && SAHIB_QATI.test(s); };
// Bizim xətamız (koordinator, 2026-12-07 — #733 birləşməmişdən başlayan iş sahibin a və b elementlərini köhnə kodla 3-cü dəfə sınadı və
// bağladı): başlıq, tərcümə, montaj/paylaşım yarımçıq, yoxlama aləti cavab vermədi — namizədin günahı yoxdur. Belə cəhd sayılır, amma
// SAHIB_CEHD-dən sonra element BAĞLANMIR: SAHIB_BIZIM_ARA_DEQ-dən bir yenidən sınanır; sahibə bir dəfə (SAHIB_CEHD-ci cəhddə) düz yazılır
// (sahib-bot.cjs sebebNovu: «bu bizim texniki xətamızdır, video yenidən hazırlanacaq»). Qapı hökmü (qati) və digər rədd əvvəlki kimidir.
const SAHIB_BIZIM = /tərcümə|başlıq 2 sətrə sığmır|başlıq \d+ simvoldur|başlıq yarımçıqdır|qısa başlıq|paylaşmadan bitdi|yoxlanmadı|cavab verm(?:ir|ədi)/;
const sahibBizim = sebeb => !sahibQati(sebeb) && (VE.metnXetasi(sebeb) || SAHIB_BIZIM.test(sebebOzu(sebeb)));
function sahibRedd(state, id, sebeb, now, { tr = false, gec = SAHIB_GEC.test(sebebOzu(sebeb)), qati = sahibQati(sebeb), bizim = !qati && sahibBizim(sebeb) } = {}) {
  const sq = (state.sq ||= {}), e = sahibGiris(state, id), t = Math.floor(now / 1000);
  if (tr) { sq[id] = { ...e, tr: bakuGun(now), trSebeb: String(sebeb || "Türkiyə payı").slice(0, 240), t }; return false; }
  if (gec) { sq[id] = Axin.xeta({ ...e, gec: String(sebeb || "").slice(0, 240), t },"sec",sebeb); return false; }
  const { bizim: _b, gec:_g, ...e0 } = e;
  // Təhlükəsizlik rəddi (çılpaqlıq/uşaq, qan/meyit, siyasi) QALICIDIR (sahib, 2026-12-09): state.emn[id] «tekrar» yamağı və ya sayğac sıfırlanması ilə
  // silinmir; yalnız sahibin açıq istisnası (video-tehlukesizlik.json «istisna») açır. Keçici və bizim xətalar bura düşmür (yuxarıda qayıdıb).
  if (!bizim && VE.tehlukesizSebeb(sebebOzu(sebeb)) && !/yoxlanmadı|cavab verm(?:ir|ədi)/.test(sebebOzu(sebeb))) VE.qeyd(state, id, sebeb, now);
  sq[id] = { ...e0, n: qati ? SAHIB_CEHD : (Number(e.n) || 0) + 1, t, sebeb: String(sebeb || "").slice(0, 240), ...(qati ? { qati: 1 } : {}), ...(bizim ? { bizim: 1 } : {}) };
  Axin.xeta(sq[id],"sec",sebeb);
  // Bizim xəta: sahibə yalnız SAHIB_CEHD-ci cəhddə bir dəfə yazılır (son = true), sonrakılar səssiz təkrardır.
  return bizim ? sq[id].n === SAHIB_CEHD : sq[id].n >= SAHIB_CEHD;
}
// Növbənin elementi → data/reels.json elementi (xNamizedler onu oxuyur).
// Bot elementi izahsız ola bilər (fx: 1, src — paylaşımın mətni; isti hesab kimi): izahı X mətn sorğusu yazır (xMetn), qapılar eynidir.
const sahibReels = it => ({ id: String(it.id), a: it.a, n: it.n, u: it.u, t: it.t, v: Number(it.v) || 0, m: it.m, c: it.c, ...(it.fx === 1 && !clean(it.c) && clean(it.src) ? { fx: 1, src: String(it.src) } : {}) });

async function xHazirla({ now = Date.now(), state, env = process.env, fetch: f = globalThis.fetch, policy, dir, log = console.log, file = REELS, deps = {}, yalniz = "", sahib = null, evvelRedd = null }) {
  if (typeof policy !== "function") throw new Error("X videosu: saytın qaydası (policyViolation) verilməyib");
  const D = dil(), o = xOptions(env, D);
  let items = [];
  try { items = JSON.parse(fs.readFileSync(file, "utf8")).items || []; } catch { if (!sahib) { log("X videosu: data/reels.json oxunmadı"); return null; } }
  // İsti hesabların təzə videoları (video-x-isti.cjs; işin qovluğunda): siyahıda olmayanlar əlavə olunur.
  if (env.X_ISTI !== "0") { const var_ = new Set(items.map(x => String(x?.id))); items = [...items, ...(deps.isti || XI.oxu)(deps.istiFayl || XI.FAYL).filter(x => !var_.has(String(x?.id)))]; }
  // Əl ilə seçilən nömrə sahibin siyahısındadırsa (.github/video-sahib.json) element növbədəki kimi gedir: öz izahı, bütöv, tərcümə, Türkiyə
  // qeydi (audit-sosial, 2026-12-02 — Ms. Rachel isti siyahıdan çıxmışdı, sınaq «siyahıda yoxdur» ilə dayandı). «dayan» avtomatik seçimi
  // saxlayır; dayanan element əl ilə yalnız önizləmədə (VIDEO_PAYLAS=0) hazırlanır — paylaşma koordinatorun «aç»ından sonra.
  if (!sahib && yalniz) {
    const id = xYalniz(yalniz), it = id && (Array.isArray(deps.sahibItems) ? deps.sahibItems : sahibOxu()).find(s => String(s.id) === id);
    if (it) {
      if (it.dayan && env.VIDEO_PAYLAS !== "0") { log(`X videosu: əl ilə seçim — ${id} sahibin növbəsində dayandırılıb (${String(it.dayan).slice(0, 160)}); yalnız önizləmə (paylas=false) olar`); return null; }
      sahib = it;
      log(`X videosu: əl ilə seçim — ${id} sahibin siyahısındandır (.github/video-sahib.json): öz izahı ilə${it.dayan ? ", dayandırılıb — yalnız önizləmə" : ""}`);
    }
  }
  // Sahibin növbəsi: element öz sahələri və öz izahı ilə (siyahıdakının yerinə); klipin köhnə rədd izi oxunmur — qapılar yenidən qərar verir.
  if (sahib) { items = [sahibReels(sahib), ...items.filter(x => String(x?.id) !== String(sahib.id))]; yalniz = String(sahib.id); env = { ...env, VIDEO_IZ: "0" }; }
  // Sahibin icazəsi (qadaga.cjs SAHIB_USAQ_HEDD; sahib, 2026-12-03): yalnız faylda «sahibIcaze»: true olan element — Decision-un azyaşlı
  // sərhədi 0,60; Gemini-nin kadr hökmü və qalan qapılar dəyişmir.
  if (sahib && require("./qadaga.cjs").sahibIcazesi({ sahibId: sahib.id })) { env = { ...env, QADAGA_SAHIB_ICAZE: "1" }; log(`X videosu: sahibin icazəli elementi (${sahib.id}) — Decision-un azyaşlı sərhədi ${require("./qadaga.cjs").SAHIB_USAQ_HEDD}, qalan qapılar eynidir`); }
  const yid = xYalniz(yalniz);
  // Bütöv klip (koordinator, 2026-12-01: «kəsmə yoxdur, sahibin qaydası «axıradək»dir»): sahibin seçimi — növbə və əl ilə X. Danışığın yazısı,
  // tərcümə və kadr yoxlaması bütün pəncərəyə (M.TAM_PENCERE_S, 120 s) baxır; montaj xeber.json «tam»-ı oxuyur (audit-sosial #595).
  const tam = Boolean(yid), TAM_S = Number(M.TAM_PENCERE_S) || VY.TERCUME.pencere_s;
  if (yalniz && !yid) { log(`X videosu: əl ilə seçim — nömrə tanınmadı (${String(yalniz).slice(0, 80)})`); return null; }
  if (yid) { items = items.filter(x => String(x?.id) === yid); if (!items.length) { log(`X videosu: əl ilə seçim — ${yid} siyahıda (data/reels.json, isti hesablar) yoxdur`); return null; } }
  let pool = xNamizedler(items, { state, now, policy, o, D, yalniz: Boolean(yid) });
  if (!yid) {
    pool = VTK.vaxtindaOlanlar(pool, now, env, log, true);
    pool = VTK.teklifSira(pool,c=>c.x.m==="xeber" ? null : {tur:"x",title:c.c,movzu:c.x.m,muellif:c.x.a},state,now);
  }
  // Gemini-dən əvvəl ucuz yoxlama (evvelSuz; əl ilə seçim və sahibin növbəsi xaric — onların qaydası öz yolundadır).
  if (!yid) pool = evvelSuz(pool, evvelRedd, c => ({ tur: "x", title: c.c, summary: "", source: c.x.n || c.x.a, sourceUrl: `https://x.com/${c.x.a}/status/${c.x.id}`, baxis: Number(c.x.v) || 0 }), log, "X videosu");
  if (!pool.length && yid) { log(`X videosu: əl ilə seçim — ${yid} qapıdan keçmədi (mövzu, qadağan hesab, qan sözü, film/klip və ya saytın qaydası)`); return null; }
  if (!pool.length) { log(`X videosu: son ${o.maxAgeH} saatda ${o.minV}+ baxışlı, istiqamətə uyğun yeni video yoxdur`); return null; }
  fs.mkdirSync(dir, { recursive: true });
  const t = Math.floor(now / 1000);
  let yazilan = 0, sorulan = 0;
  for (const c of pool.slice(0, X_CEHD)) {
    const { x } = c, sehife = `https://x.com/${x.a}/status/${x.id}`;
    const yer = path.join(dir, M.FAYL), indir = () => (deps.indir || M.indir)(x.u, yer, f, "https://x.com/").catch(e => String(e?.message || e).slice(0, 120));
    let m, endirildi = false, nitqMetni = "";
    if (env.VIDEO_YAZI === "0" || !env.GEMINI_API_KEY) {
      // Əvvəlki yol (danışığın yazısı söndürülüb və ya açar yoxdur): yalnız paylaşımın mətni.
      m = await (deps.xMetn || xMetn)(c, { env, fetch: f, policy, log, D });
    } else {
      // Kvota (koordinator, 2026-11-29): X rədlərinin ~90%-i «şərhə yetən fakt yoxdur» idi və hər biri bir Gemini sorğusu yeyirdi (dövrədə
      // 8-ə qədər). İndi əvvəl pulsuz yoxlamalar — paylaşımın mətni (FxTwitter) və danışığın yazısı (Whisper) — sonra namizədə BİR sorğu,
      // ən yaxşı mənbə ilə (mətn + yazı). Mətni qısa (< X_ESLI_DOLU simvol), danışığı olmayan video Gemini-siz ötürülür: ondan iki əlavə
      // cümləlik fakt çıxmır. Dövrədə ən çox X_GEMINI_CEHD namizəd Gemini-yə gedir; qalanı «yanmır», növbəti dövrəyə qalır.
      if (sorulan >= X_GEMINI_CEHD) { log(`X videosu: bu dövrənin Gemini payı (${X_GEMINI_CEHD} namizəd) bitdi — qalanlar növbəti dövrədə`); break; }
      // İsti hesabın videosunun mətni artıq FxTwitter-dən gəlib — bir də soruşulmur.
      const esli = c.fx ? esliTemiz(x.src) : await (deps.xEsli || xEsli)(x, f, num(env.X_ESLI_GOZLE_MS, 1500)), qisa = esli.length < X_ESLI_DOLU;
      let yazi = "", y = null;
      if (yazilan < X_YAZI_CEHD) {
        yazilan++;
        const err = await indir();
        if (err) { fs.rmSync(yer, { force: true }); (state.skip ||= {})[c.id] = t; log(`X videosu: fayl alınmadı (${err}) — @${x.a}`); continue; }
        endirildi = true;
        y = (deps.yaz || VY.yaz)(yer, { env: tam ? { ...env, YAZI_SANIYE: String(TAM_S) } : env, log });
        // Sahibin elementində «danisiq»: false — səs hadisə deyil, şərhçinindir (idman yayımı, qol toplusu; koordinator, 2026-12-03 —
        // Premyer Liqa: şərhçinin sözləri danışıq sayıldı, kadr «danışan görünmür» ilə, tərcümə «Makkann», «qolur» ilə rədd oldu). Danışığın
        // yazısı və tərcüməsi işlənmir: mətn bizim izahımızdır (c), ikinci cümlə kadrdandır, səs orijinal qalır. Qapılar dəyişmir.
        if (sahib?.danisiq === false && y) { log(`X videosu: sahibin elementi — səs şərhçinindir (danisiq: false): danışığın yazısı və tərcümə işlənmir`); y = { audio: y.audio, soz: 0, nitq_s: 0 }; }
        if (VY.danisiq(y)) {
          yazi = VY.metn(y);
          nitqMetni = yazi;
          if (/söyüş/.test(VQ.yoxla(yazi, D))) { fs.rmSync(yer, { force: true }); (state.skip ||= {})[c.id] = t; log(`X videosu: ötürülür (danışıqda söyüş var) — @${x.a}: ${xBasliq(c.c)}`); continue; }
        }
      } else if (qisa && !((yid || oxunussuz(c.id, env)) && esli.length >= X_ESLI_GORUNTU)) { log(`X videosu: paylaşımın mətni qısadır (${esli.length} simvol), danışığın yazısı növbəti dövrədə — @${x.a}: ${xBasliq(c.c)}`); continue; }
      // Danışıqsız real görüntü, oxunuşsuz qol (koordinator, 2026-12-01): qısa mətn də Gemini-yə gedir — 2 cümlə / 120 simvol, fakt kadrda.
      // Əl ilə seçim (koordinator, 2026-12-01): sahibin seçdiyi video həmişə oxunuşsuz qoldadır (xeber.json «qol»: «orijinal»).
      const gorunti = !yazi && (yid || oxunussuz(c.id, env)) && (esli.length >= X_ESLI_GORUNTU || Boolean(sahib));   // sahibin növbəsi: izah bizimdir
      if (!yazi && qisa && !gorunti) {
        fs.rmSync(yer, { force: true });
        // Yazı alınmayıbsa (Whisper qurulmadı) namizəd «yanmır»: növbəti dövrədə yenidən.
        if (!y) { log(`X videosu: indi yoxlanmır (danışığın yazısı alınmadı, paylaşımın mətni qısadır: ${esli.length} simvol) — @${x.a}: ${xBasliq(c.c)}`); continue; }
        (state.skip ||= {})[c.id] = t;
        log(`X videosu: ötürülür (paylaşımın mətni qısadır (${esli.length} simvol), danışıq yoxdur (${y.nitq_s || 0} s nitq, ${y.soz || 0} söz) — Gemini soruşulmadı) — @${x.a}: ${xBasliq(c.c)}`);
        continue;
      }
      // Erkən, Gemini-siz rədd (koordinator, 2026-11-30: ≤ 7 sorğu/video; video-menbe.cjs erkenRedd): əvvəl rədd edilmiş eyni klip və qısa
      // klip mətn yazılmadan ötürülür. Fayl yüklənməyibsə (danışığın yazısı payı bitib) indi yüklənir — mətndən sonra onsuz da lazımdır.
      if (!endirildi) {
        const err = await indir();
        if (err) { fs.rmSync(yer, { force: true }); (state.skip ||= {})[c.id] = t; log(`X videosu: fayl alınmadı (${err}) — @${x.a}`); continue; }
        endirildi = true;
      }
      const erken = (deps.erkenRedd || M.erkenRedd)(yer, { env, deps, minReal: sahib || yid || /^yerli/.test(c.ist || "") ? 0 : M.REAL_MIN_S });   // sahibin növbəsi, əl ilə seçim və Azərbaycan hadisəsi (yerli_*) azaddır
      if (erken) { fs.rmSync(yer, { force: true }); (state.skip ||= {})[c.id] = t; log(`X videosu: ötürülür (${erken}) — @${x.a}: ${xBasliq(c.c)}`); continue; }
      sorulan++;
      // Tam tərcümə: xarici danışığın hissələri (video-yazi.cjs); yazılmayıbsa montaj qrup 2-ni tərcüməsiz hazırlamır.
      const seqmentler = !VY.idmanVideo(c,x,{text:esli}) && VY.xariciDanisiq(y, D, env) ? VY.seqmentler(y, tam ? TAM_S : undefined) : [];
      m = await (deps.xMetn || xMetn)(c, { env, fetch: f, policy, log, D, yazi, yaziDil: y?.dil || "", fayl: yer, esli, seqmentler, gorunti: !yazi && Boolean(yid || oxunussuz(c.id, env)), sahib: Boolean(sahib) });
      if (m.text && yazi) { m = { ...m, danisiq: y.dil || "?", danisiqYazi: yazi }; log(`X videosu: mətn paylaşım və danışıqdan (${y.dil || "?"}, ${y.soz || 0} söz)`); }
      else if (m.yox && !yazi && endirildi) m = { yox: `${m.yox}; danışıq yoxdur${y ? ` (${y.nitq_s || 0} s nitq, ${y.soz || 0} söz)` : " (yazı alınmadı)"}` };
    }
    if (m.izah) c.c = m.izah;   // izahı xMetn yazdı (isti hesabın videosu) və ya danışığa/kadra görə düzəltdi
    if (m.gec) { fs.rmSync(yer, { force: true }); log(`X videosu: indi yoxlanmır (${m.gec}) — @${x.a}: ${xBasliq(c.c)}`); if (/GEMINI|Gemini/.test(m.gec)) break; continue; }
    // Mətn sorğusu olmayan yolda (kadr cümləsi) başlıq izahdan kəsilməli olursa video getmir: kəsilən cümlənin feili düşür (2026-12-02).
    if (!m.yox && !m.title && xKesilir(c.c)) {
      const a0 = { id: c.id, kind: "x", category: "dunya", lang: D.lent.dil, source: clean(x.n) || x.a, sourceUrl: sehife };
      const r = await (deps.qisaSor || xQisaBasliq)(xIlkCumle(c.c), { env, fetch: f, log, D, yoxla: basliqYoxOf({ policy, a0, kenar: D.x?.kenar ? new RegExp(D.x.kenar, "iu") : null, menbe: "", env }) });
      log(`X videosu: başlıq ${xIlkCumle(c.c).length} simvoldur — qısa başlıq ayrıca sorğu ilə: ${r.basliq ? `«${r.basliq}»` : `alınmadı (${r.yox})`}`);
      m = r.basliq ? { ...m, title: r.basliq } : { yox: `başlıq ${xIlkCumle(c.c).length} simvoldur (ən çox ${X_BASLIQ_MAX}) — kəsilsə yarımçıq qalır, qısa başlıq yoxdur; ayrıca sorğu: ${r.yox}` };
    }
    if (m.yox) { fs.rmSync(yer, { force: true }); (state.skip ||= {})[c.id] = t; log(`X videosu: ötürülür (${m.yox}) — @${x.a}: ${xBasliq(c.c)}`); continue; }
    const err = endirildi ? "" : await indir();
    if (err) { (state.skip ||= {})[c.id] = t; log(`X videosu: fayl alınmadı (${err}) — @${x.a}`); continue; }
    const ad = clean(x.n) || x.a;
    // izah, metn: kadr yoxlaması (xKadrYoxla) bunlara baxır.
    const out = { id: c.id, tur: "x", kind: "x", title: m.title || xBasliq(c.c), summary: "", text: m.text, izah: xIzah(c.c), metn: "paylasim", ...(m.gorunti ? { gorunti: true } : {}), ...(m.qisa ? { qisa: m.qisa } : {}), ...(yid ? { qol: "orijinal", tam: true } : {}), ...(sahib ? { sahib: String(sahib.id), ...(typeof sahib.tr === "boolean" ? { turkiyeSahib: sahib.tr } : {}), ...(sahib.qeyd ? { sahib_qeyd: String(sahib.qeyd) } : {}), ...(sahib.dayan ? { dayan: String(sahib.dayan).slice(0, 240) } : {}) } : {}), ...(m.danisiq ? { metn_menbe: "danisiq", yazi_dil: m.danisiq } : {}), category: "dunya",
      bolme: clean(D.x.bolme), source: `${ad} (X)`, sourceUrl: sehife, publishedAt: new Date(c.at).toISOString(), alts: [], baxis: Number(x.v), movzu: x.m,
      ...(c.ist ? { istiqamet: c.ist } : {}), ...(m.tercume ? { tercume: m.tercume } : {}), klip_boyu: X_KLIP_BOYU, menbeVideo: { file: M.FAYL, url: x.u, sehife, kredit: `@${x.a} (X)` } };
    out.menbeMetn = clean(c.c).slice(0, 1500);   // paylaşımın öz mətni — başlığın dəqiqliyinin sübutu (video-dogrula.cjs)
    if (m.kadrCumle) Object.assign(out, { kadrCumle: true, esli: x.src || "" });
    if (out.kadrCumle && sahib && clean(sahib.kadrCumle)) out.kadr_cumle_sahib = clean(sahib.kadrCumle);   // xKadrYoxla; xeber.json-a yazılmır
    if (m.danisiqYazi) out.danisiq_yazi = m.danisiqYazi;   // kadr yoxlamasının sualı üçün (xKadrPromptOf), xeber.json-a yazılmır
    const k = await (deps.kadrYoxla || xKadrYoxla)(out, { dir, env, fetch: f, log, D, deps, policy, dur: Number(x.dur) || 0 });
    delete out.danisiq_yazi; delete out.kadr_cumle_sahib;
    // Yalnız yaddaşda, montajdan əvvəl OCR müqayisəsi üçün. JSON-a düşmür.
    if (nitqMetni) out[Symbol.for("8ulduz.nitq")] = nitqMetni;
    if (k.yeniMetn) { out.title = k.yeniMetn.title; out.text = k.yeniMetn.text; out.izah = xIzah(k.yeniMetn.title); delete out.kadrCumle; delete out.esli; m.kadrCumle = false; }
    if (!k.dayan && !k.gec && !k.yeniMetn && m.kadrCumle) {
      // Kadr cümləsi (yalnız oxunuşsuz qol): mətn = izah + kadrda görünən hərəkət; son yoxlama 2 cümlə / 120 və saytın qaydası.
      const text = `${out.text} ${k.kadrCumle || ""}`.trim(), az = VS.serhAzdir(text, VS.serhOrijinalDur(x.dur)) || (policy({ id: c.id, kind: "x", title: out.title, summary: text, category: "dunya", lang: D.lent.dil, source: out.source, sourceUrl: sehife }) ? "saytın qaydası" : "");
      if (az || !k.kadrCumle) k.dayan = `kadr cümləsi ilə mətn keçmədi (${az || "cümlə yoxdur"})`;
      else { log(`X videosu: kadr cümləsi: «${k.kadrCumle}»`); out.text = text; out.kadr_cumle = k.kadrCumle; delete out.kadrCumle; delete out.esli; }
    }
    if (k.dayan) { fs.rmSync(path.join(dir, M.FAYL), { force: true }); (state.skip ||= {})[c.id] = t; log(`X videosu: ötürülür (kadr: ${k.dayan}) — @${x.a}: ${xBasliq(c.c)}`); continue; }
    if (k.gec) { fs.rmSync(path.join(dir, M.FAYL), { force: true }); M.gecYaz(state, c.id, now, M.GEC_DEQ, k.gec); log(`X videosu: kadrlar yoxlanmadı (${k.gec}) — yoxlanmamış video getmir, namizəd ${M.GEC_DEQ} dəq sonra yenidən — @${x.a}`); continue; }
    VQ.basliqYaz(out, k, log, "X videosu");   // sahib, 2026-12-07 — metro/eskalator
    log("X videosu: kadrlar mətnə uyğundur");
    log(`X videosu: @${x.a} — ${x.v} baxış, mövzu ${x.m}${c.ist ? `, istiqamət ${c.ist}` : ""}${c.gundem ? `, gündəm (${Math.round((now - c.at) / 3600e3)} saat əvvəl)` : ""}, hesabın medianına ${c.nisbi}×${sahib ? ", sahibin növbəsi" : yid ? ", əl ilə" : ""} → ${xBasliq(c.c)}`);
    return out;
  }
  log("X videosu: bu dövrədə şərhə yetən faktlı, kadrları yoxlamadan keçən video alınmadı");
  return null;
}

module.exports = { KADR_TEMIR_DANISIQ, sahibSidOf, xKadrdanMetn, istiqametYox, adSayRedd, ADLAR_MAX, sahibUzunlar, xQisaBasliq, basliqYoxOf, X_QISA_HEDEF, X_QISA_PROMPT, FAYL, NOVLER, ISTIQAMET, DUNYA_ISTIQAMET, kecerli, menbeler, oxuSiyahi, fayllar, novbe, namizedler, promptOf, sec, options, due, hazirla, idOf, dunyaTercume,
  MENBE_SAY, NAMIZED_MAX, MAX_AGE_H, REELS, xYalniz, SAHIB, SAHIB_CEHD, SAHIB_ARA_DEQ, SAHIB_GEC, SAHIB_QATI, sahibQati, SAHIB_BIZIM, SAHIB_BIZIM_ARA_DEQ, sahibBizim, sebebOzu, SAHIB_GEDIR_DEQ, sahibOxu, sahibGiris, sahibNovbe, sahibRedd, sahibReels, paritet, oxunussuz, kadrCumleYoxla, elaveYer, X_CEHD, xOptions, xDue, xNamizedler, xHazirla, xBasliq, xId, xMetn, xEsli, VX_STATUS, X_ESLI_DOLU, X_GEMINI_CEHD, xPromptOf, xKadrYoxla, xKadrPromptOf, X_KADR_PROMPT, FX_STATUS, xIlkCumle, xKesilir, X_BASLIQ_MAX, xSayPromptOf, X_SAY_PROMPT };
