// İstənilən hesabdan video (sahib, 2026-11-29: «istənilən hesabdan götürək»; riskləri — Instagram aggregator, Facebook unoriginal,
// YouTube strike, TikTok — eşidib qərar verib). Hesablar: .github/video-hesablar.json (başlanğıc — sahibin göndərdikləri).
//
// Çərçivə (koordinator, 2026-11-29):
//   - fayl yalnız rəsmi yolla: Instagram Business Discovery media_url; faylı bağlı olan götürülmür, pəncərədən fayl çıxarılmır;
//   - Telegram (koordinator, 2026-11-29: Instagram-da faylı bağlı olan extremestars_pro üçün ikinci yol): hesabın ictimai kanalının
//     t.me/s/<kanal> səhifəsi (video-kanal.cjs tgKanal, açarsız); yalnız birbaşa mp4 verən post (telesco.pe və s., VK.TG_FAYL) — «Media is
//     too big» postu fayl vermir və ötürülür, qoruma aşılmır; başqa kanaldan yönləndirilmiş post götürülmür (müəllifin özü deyil);
//     kanalın istifadəçi adı siyahıdakı ilə eyni olmalıdır. Bütün süzgəclər, Gemini şərhi, dil qapısı və qan qapısı eynidir;
//   - müəllifin adı ekranda («Görüntü: @hesab (Instagram)») və paylaşım mətnindədir;
//   - 15 istiqamətdən biri (video-dil.cjs istiqamet, azərbaycanca şərhə görə); film, serial, klip kadrı yox (lent.yayim); heyvan/təbiət/
//     kosmos yox (x.cixar); xarici mənbə qaydası (topics.cjs xariciPozur — qırmızı xətt 2: Azərbaycan və rəhbərliyi mövzusu yox) və
//     müxalifət adı yox; qan, meyit, ölüm anı yoxlaması (video-menbe.cjs kadrYoxla) — yoxlanmasa video GETMİR (bağlı qapı);
//   - eyni video bir dəfə (state.hv, state.v); gündə ən çox HESAB_GUNDE (6), ara HESAB_ARA_MIN (120) — öz xəbər videolarımızdan sonra;
//   - söndürmə: HESAB_VIDEO=0 (hamısı), hər şəbəkə ayrıca: HESAB_FACEBOOK=0, HESAB_INSTAGRAM=0, HESAB_TIKTOK=0, HESAB_YOUTUBE=0.
// Şərh: Gemini paylaşımın öz mətnindən (rusca və s.) azərbaycanca 3–5 cümlə yazır (27.11 qaydası, VS.serhAzdir); mətndə fakt azdırsa
// video olmur. Səs: video_qrup.py (xarici dil → oxunuş ↔ altyazı sınağı).
"use strict";
const fs = require("fs"), path = require("path"), crypto = require("crypto");
const S = require("./social.cjs");
const VS = require("./video-ssenari.cjs");
const M = require("./video-menbe.cjs");
const VK = require("./video-kanal.cjs");
const VQ = require("./video-qayda.cjs");
const { dil, istiqamet, cixarilir } = require("./video-dil.cjs");

const FAYL = path.join(__dirname, "..", "video-hesablar.json");
const clean = S.clean;
const num = (v, d) => (Number.isFinite(Number(v)) && String(v ?? "").trim() !== "" ? Number(v) : d);
const kohne = env => env.VIDEO_TEZLIK === "kohne";   // tezlik: sosial-video.cjs options (2026-11-29: saatda 3–4; köhnə — bir dəyişənlə)
const idOf = s => crypto.createHash("sha1").update(String(s)).digest("hex").slice(0, 16);
const OXU_SAY = 3, CEHD = 3, METN_MIN = 60, KLIP_BOYU = 60, MIN_S = 5, MAX_S = 180;
const HED = { min: VS.SERH_MIN.simvol, max: 650, sentMin: VS.SERH_MIN.cumle, sentMax: 6 };
const SEBEKE = ["facebook", "instagram", "tiktok", "youtube"];

function options(env = process.env) {
  return { on: env.HESAB_VIDEO !== "0", perDay: num(env.HESAB_GUNDE, kohne(env) ? 6 : 8), gapMin: num(env.HESAB_ARA_MIN, kohne(env) ? 120 : 90), maxAgeH: num(env.HESAB_MAX_SAAT, 24 * 21) };
}
// Şəbəkə bu növ üçün söndürülübmü (paylas, youtube.cjs, tiktok.cjs).
const sebekeSondu = (net, env = process.env) => env[`HESAB_${String(net).toUpperCase()}`] === "0";

function due(state, now, o = options()) {
  if (!o.on) return "hesab videosu söndürülüb (HESAB_VIDEO=0)";
  const sec = now / 1000, times = Object.values(state?.hv || {});
  const day = times.filter(t => sec - t < 86400).length;
  if (day >= o.perDay) return `24 saatda ${day} hesab videosu (hədd ${o.perDay})`;
  const ago = Math.floor((sec - Math.max(0, ...times)) / 60);
  if (ago < o.gapMin) return `son hesab videosu ${ago} dəq əvvəl (ara ${o.gapMin} dəq)`;
  return "";
}

// Siyahı: { hesablar: [{ hesab, ad?, dil?, aktiv?, platforma?, kanal? }] } — aktiv: false olan və adı müxalifət siyahısında olan götürülmür.
// platforma: "instagram" (standart, Business Discovery) və ya "telegram" (kanal: t.me/<kanal>).
function hesablar(file = FAYL) {
  const j = JSON.parse(fs.readFileSync(file, "utf8"));
  const out = [], atilan = [];
  for (const m of j.hesablar || []) {
    const h = String(m?.hesab || "").replace(/^@/, "").trim();
    if (!/^[a-z0-9._]{2,30}$/i.test(h)) { atilan.push(`${h || "?"}: ad düzgün deyil`); continue; }
    if (m.aktiv === false) continue;
    const platforma = m.platforma === "telegram" ? "telegram" : "instagram", kanal = String(m.kanal || "").replace(/^@/, "").trim();
    if (platforma === "telegram" && !/^[A-Za-z][A-Za-z0-9_]{3,31}$/.test(kanal)) { atilan.push(`${h}: Telegram kanalının adı düzgün deyil`); continue; }
    const mx = VK.muxalifet([h, m.ad || "", kanal]);
    if (mx) { atilan.push(`${h}: müxalifət (${mx})`); continue; }
    out.push({ hesab: h, ad: clean(m.ad) || `@${h}`, dil: m.dil || "", ...(platforma === "telegram" ? { platforma, kanal } : {}) });
  }
  return { list: out, atilan };
}

// Telegram postu (VK.tgPostlar) → namizəd (Instagram-ınkı ilə eyni sahələr). Video yalnız birbaşa fayl (VK.TG_FAYL) olanda.
function tgNamized(p, m) {
  return { id: idOf(`hs:tg:${String(p.post).toLowerCase()}`), m, link: p.link, video: VK.TG_FAYL.test(p.video || "") ? p.video : "", at: p.at || 0,
    baxis: Number(p.baxis) || 0, dur: Number(p.dur) || 0, fwd: p.fwd || null, esli: String(p.text || ""), metn: VK.metnTemiz(p.text) };
}
function namized(x, m) {
  const text = String(x?.caption || "");
  return { id: idOf(`hs:${x?.id}`), m, link: /^https:\/\/(www\.)?instagram\.com\//.test(x?.permalink || "") ? x.permalink : `https://www.instagram.com/${m.hesab}/`,
    video: /^https:\/\//.test(x?.media_url || "") ? x.media_url : "", at: Date.parse(x?.timestamp || "") || 0,
    baxis: Number(x?.view_count ?? x?.like_count ?? 0) || 0, esli: text, metn: VK.metnTemiz(text) };
}
// → {} uyğundur | { bos } (sakit) | { yox } (bir də yoxlanmır).
function suz(c, { now, o, state, policy, D = dil() }) {
  if (!c.video) return { bos: "fayl bağlıdır" };
  if (state?.hv?.[c.id] || state?.v?.[c.id] || state?.skip?.[c.id]) return { bos: "işlənib" };
  if (c.fwd) return { bos: "başqa kanaldan yönləndirilib (müəllifin özünün deyil)" };
  if (c.dur && (c.dur < MIN_S || c.dur > MAX_S)) return { yox: `video ${c.dur} s (${MIN_S}–${MAX_S} s olmalıdır)` };
  if (!c.at || now - c.at > o.maxAgeH * 3600e3) return { bos: "köhnədir" };
  if (c.metn.length < METN_MIN) return { yox: `mətn qısadır (${c.metn.length} simvol) — şərhə fakt yoxdur` };
  if (M.yayim({ title: c.metn }, D)) return { yox: "film, serial, klip kadrı ola bilər" };
  if (cixarilir(c.metn, D)) return { yox: "heyvan, təbiət, kosmos" };
  const mx = VK.muxalifetMetn(c.esli);
  if (mx) return { yox: `müxalifət (${mx})` };
  if (policy({ id: c.id, title: c.metn.slice(0, 160), summary: c.metn, source: `@${c.m.hesab}`, sourceUrl: c.link, category: "", kind: "hesab" })) return { yox: "xarici mənbə qaydasından keçmir" };
  return {};
}
const bal = (c, now) => c.baxis / Math.max(1, (now - c.at) / 3600e3) ** 0.5;   // köhnə, çox baxılan video da yarışır (yaradıcı hesablar seyrək yazır)

async function namizedler({ list, state, now, o, env, fetch: f, policy, log, deps = {} }) {
  const sec = Math.floor(now / 1000), out = [];
  const al = c => {
    const s = suz(c, { now, o, state, policy });
    if (s.bos) return;
    if (s.yox) { (state.skip ||= {})[c.id] = sec; return; }
    out.push({ ...c, bal: bal(c, now) });
  };
  // Telegram hesabları (açarsız, ictimai səhifə).
  for (const m of VK.novbe(list.filter(x => x.platforma === "telegram"), state, "hs").slice(0, OXU_SAY)) {
    const html = await (deps.oxu || VK.oxu)(`https://t.me/s/${m.kanal}`, f);
    (state.km ||= {})[`hs:${m.hesab}`] = sec;
    if (!html) { log(`hesab videosu: t.me/s/${m.kanal} oxunmadı`); continue; }
    const info = VK.tgKanal(html);
    if (String(info.kanal || "").toLowerCase() !== m.kanal.toLowerCase()) { log(`hesab videosu: t.me/${m.kanal} — kanalın adı fərqlidir («${info.kanal || "?"}»), götürülmür`); continue; }
    const vid = info.postlar.filter(p => p.video || p.dur);
    log(`hesab videosu: t.me/${m.kanal} (Telegram) — ${vid.length} video, ${vid.filter(p => VK.TG_FAYL.test(p.video || "")).length}-i faylla`);
    for (const p of vid) al(tgNamized(p, m));
  }
  const igList = list.filter(x => x.platforma !== "telegram");
  if (!igList.length) return out.sort((a, b) => b.bal - a.bal);
  if (!env.FB_PAGE_TOKEN) { log("hesab videosu: FB_PAGE_TOKEN yoxdur, Instagram ötürülür"); return out.sort((a, b) => b.bal - a.bal); }
  const ig = await (deps.igHesab || VK.igHesab)(env, f);
  if (!ig) { log("hesab videosu: bizim Instagram hesabının nömrəsi tapılmadı"); return out.sort((a, b) => b.bal - a.bal); }
  for (const m of VK.novbe(igList, state, "hs").slice(0, OXU_SAY)) {
    const r = await (deps.igMedia || VK.igMedia)(m.hesab, { ig, env, fetch: f });
    (state.km ||= {})[`hs:${m.hesab}`] = sec;
    if (r.error) { log(`hesab videosu: @${m.hesab} oxunmadı — ${r.error}`); if (r.limit) break; continue; }
    const reels = r.media.filter(x => x?.media_product_type === "REELS" || x?.media_type === "VIDEO");
    log(`hesab videosu: @${m.hesab} — ${reels.length} video, ${reels.filter(x => x.media_url).length}-i faylla`);
    for (const x of reels) {
      const c = namized(x, m), s = suz(c, { now, o, state, policy });
      if (s.bos) continue;
      if (s.yox) { (state.skip ||= {})[c.id] = sec; continue; }
      out.push({ ...c, bal: bal(c, now) });
    }
  }
  return out.sort((a, b) => b.bal - a.bal);
}

const PROMPT = `Sən 8ulduz.az xəbər saytının video redaktorusan. Qısa şaquli video (Reels) {platforma}-da @{hesab} müəllifinin paylaşımıdır. Aşağıda
paylaşımın öz mətni var (müəllifin dilində). Video üçün azərbaycanca başlıq və diktor mətni yaz.

Qaydalar:
- {dil} yaz. {yad}nida və sual işarəsi, keçid, emoji, heşteq, @hesab olmasın. {nisbi} yazma.
- 3–5 cümlə, 200–600 simvol. Birinci cümlə videoda nə olduğudur. Yalnız paylaşımın mətnindəki faktlar: heç nə əlavə etmə, təxmin etmə.
- Rəqəmi mənbədəki kimi yaz. Reklam, endirim, promokod, müəllifin xidmətləri, abunə çağırışı mətnə düşməsin.
${VQ.GOSTERIS}
{dilqayda}
- basliq: 30–100 simvol, sadə cümlə; sonda nöqtə olmasın, «video» sözü olmasın.
- qisa: ekranda iri hərflə yazılan qısa başlıq, 20–40 simvol, tam sözlərlə, «…» və sonda nöqtə yoxdur.
- etiket: 3 mövzu etiketi ({etiket_dili}, «#»-siz, boşluqsuz).
- "uygun": false — paylaşım reklamdırsa, mətndə üç cümləyə yetən aydın fakt yoxdursa, siyasətdirsə, Azərbaycan və ya onun rəhbərliyi
  haqqındadırsa, videoda ölüm anı, qan, meyit, ağır yaralı, çılpaqlıq varsa, film, serial və ya musiqi klipinin kadrıdırsa.

Yalnız JSON qaytar: {"uygun": true, "basliq": "...", "qisa": "...", "text": "...", "etiket": ["...", "...", "..."]}

Paylaşım (@{hesab}, {platforma}): {metn}`;
const platformaAdi = m => (m?.platforma === "telegram" ? "Telegram" : "Instagram");
function promptOf(c, D = dil()) {
  const s = D.ssenari, yad = s.yad_herf_adi ? `${s.yad_herf_adi[0].toLocaleUpperCase(D.locale)}${s.yad_herf_adi.slice(1)}, ` : "";
  return PROMPT.replace("{dilqayda}", () => VS.dilGosteris(D)).replace(/\{hesab\}/g, () => c.m.hesab).replace(/\{platforma\}/g, () => platformaAdi(c.m)).replace("{dil}", s.dil).replace("{yad}", yad).replace("{nisbi}", s.nisbi_gun_misal)
    .replace("{etiket_dili}", s.etiket_dili).replace("{metn}", () => c.metn.slice(0, 1500));
}
async function metnYaz(c, { env = process.env, fetch: f = globalThis.fetch, policy, log = console.log, D = dil() } = {}) {
  if (!env.GEMINI_API_KEY) return { gec: "GEMINI_API_KEY yoxdur" };
  const raw = await VS.gemini(promptOf(c, D), env.GEMINI_API_KEY, f, log, env);
  if (raw == null) return { gec: "Gemini cavab vermir" };
  let j = null;
  try { j = JSON.parse(String(raw).replace(/^```(?:json)?\s*|\s*```$/g, "")); } catch {}
  if (!j || typeof j !== "object") return { yox: "cavab JSON deyil" };
  if (j.uygun === false) return { yox: "Gemini: bu paylaşımdan video olmur" };
  const aOf = (title, text) => ({ id: c.id, kind: "hesab", title, summary: text, source: `@${c.m.hesab}`, sourceUrl: c.link, category: "", lang: D.lent.dil });
  const kenar = D.x?.kenar ? new RegExp(D.x.kenar, "iu") : null;
  const yoxla = (title, text) => (!text ? "mətn boşdur" : title.length < 25 || title.length > 110 ? `başlıq ${title.length} simvol` : D.re.yadHerf?.test(title) ? "başlıqda yad hərf"
    : /@|#|https?:/.test(`${title} ${text}`) ? "@hesab, heşteq və ya keçid" : policy(aOf(title, text)) ? "xarici mənbə qaydasından keçmir" : VK.muxalifetMetn(`${title} ${text}`) ? "müxalifət"
    : kenar?.test(text) ? "qan və ya meyit sözü" : cixarilir(`${title}. ${text}`, D) ? "heyvan, təbiət və ya kosmos"
    : !istiqamet(`${title} ${text}`, D) ? "15 istiqamətdən heç biri deyil"
    : VS.checkText(text, c.metn, aOf(title, text), policy, HED) || VS.serhAzdir(text));
  // Dil qapısı (sahib, 2026-11-29): şübhəli söz varsa mətn Gemini-yə həmin sözlərlə qayıdır (VS.dilDovresi).
  const d = await VS.dilDovresi(VS.dilLatin(clean(j.basliq)).replace(/[.!?…]+$/, ""), VS.dilLatin(clean(j.text)), c.metn, yoxla, { env, fetch: f, log });
  const { title, text, why } = d, a = aOf(title, text);
  if (why) return { yox: `mətn yoxlamadan keçmədi: ${why}` };
  const etiket = VS.hashtags(j.etiket), qisa = VS.qisaDilli(j.qisa, c.metn, env);
  return { title, text, ...(etiket.length ? { etiket } : {}), ...(qisa && !policy({ ...a, title: qisa }) ? { qisa } : {}) };
}

// Seçim + şərh + fayl + kadr yoxlaması → xeber.json-un girişi və ya null.
async function hazirla({ now = Date.now(), state, env = process.env, fetch: f = globalThis.fetch, policy, dir, log = console.log, zorla = false, file = FAYL, deps = {} }) {
  // Qırmızı xətt 2: siyahıda olmayan mənbə — lentin qaydası (policyViolation) onu bütünlüklə rədd edir, ona görə xarici mənbə qaydası
  // (topics.cjs xariciPozur, assets/content-policy.js) verilir; verilməyibsə heç nə seçilmir.
  if (typeof policy !== "function") throw new Error("hesab videosu: xarici mənbə qaydası (xariciPozur) verilməyib");
  const o = options(env), why = zorla ? (o.on ? "" : "hesab videosu söndürülüb (HESAB_VIDEO=0)") : due(state, now, o);
  if (why) { log(`video: ${why}`); return null; }
  const { list, atilan } = hesablar(file);
  for (const x of atilan) log(`hesab videosu: siyahıdan atıldı — ${x}`);
  const pool = await namizedler({ list, state, now, o, env, fetch: f, policy, log, deps });
  if (!pool.length) { log("hesab videosu: faylı açıq, mətni yetən yeni video yoxdur"); return null; }
  const t = Math.floor(now / 1000);
  fs.mkdirSync(dir, { recursive: true });
  for (const c of pool.slice(0, CEHD)) {
    if (state.skip?.[c.id]) continue;
    const s = await (deps.metnYaz || metnYaz)(c, { env, fetch: f, policy, log });
    if (s.gec) { log(`hesab videosu: indi yazılmır (${s.gec}) — növbəti dövrədə`); return null; }
    if (s.yox) { (state.skip ||= {})[c.id] = t; log(`hesab videosu: ötürülür (${s.yox}) — ${c.link}`); continue; }
    const tg = c.m.platforma === "telegram";
    const err = await (deps.indir || M.indir)(c.video, path.join(dir, M.FAYL), f, tg ? "https://t.me/" : "https://www.instagram.com/").catch(e => String(e?.message || e).slice(0, 120));
    if (err) { (state.skip ||= {})[c.id] = t; log(`hesab videosu: fayl alınmadı (${err}) — ${c.link}`); continue; }
    // Kredit: kadrda və mətndə yoxdur (sahib, 2026-11-29: «heç harda saxlama», VIDEO_MENBE=1 qaytarır); video.json və jurnal üçün qalır.
    const kredit = tg ? `t.me/${c.m.kanal} (Telegram)` : `@${c.m.hesab} (Instagram)`, ist = istiqamet(`${s.title} ${s.text}`);
    const x = { id: c.id, tur: "hesab", kind: "hesab", title: s.title, summary: "", text: s.text, category: "", source: kredit, sourceUrl: c.link,
      publishedAt: new Date(c.at).toISOString(), alts: [], esli: { metn: c.metn.slice(0, 600), hesab: c.m.hesab, ...(tg ? { platforma: "telegram", kanal: c.m.kanal } : {}) }, ssenari: "gemini", baxis: c.baxis,
      ...(ist ? { istiqamet: ist.ad } : {}), ...(s.etiket ? { hashtags: s.etiket } : {}), ...(s.qisa ? { qisa: s.qisa } : {}), muellif: `@${c.m.hesab}`, klip_boyu: KLIP_BOYU,
      menbeVideo: { file: M.FAYL, url: c.video, sehife: c.link, kredit } };
    // Qan qadağası (sahib, 2026-11-27): başqa müəllifin videosunda yoxlama bağlı qapıdır — yoxlanmasa (açar, Gemini, ffmpeg) video getmir.
    const k = await (deps.kadrYoxla || M.kadrYoxla)(x, { dir, env, fetch: f, log });
    if (!k.ok) {
      fs.rmSync(path.join(dir, M.FAYL), { force: true });
      if (!k.dayan) { log(`hesab videosu: kadrlar yoxlanmadı (${k.kecdi}) — bu dövrədə hesab videosu yoxdur`); return null; }
      (state.skip ||= {})[c.id] = t; log(`hesab videosu: ötürülür (kadr: ${k.dayan}) — ${c.link}`); continue;
    }
    log(`hesab videosu: @${c.m.hesab}${tg ? ` (Telegram t.me/${c.m.kanal})` : ""} — ${c.baxis} baxış${ist ? `, istiqamət ${ist.ad}` : ""} → ${s.title}`);
    return x;
  }
  return null;
}

module.exports = { FAYL, SEBEKE, options, sebekeSondu, due, hesablar, namized, tgNamized, platformaAdi, suz, bal, namizedler, promptOf, metnYaz, hazirla, METN_MIN, KLIP_BOYU };
