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
//   - eyni video bir dəfə (state.hv — 400 gün saxlanır, state.v); öz xəbər videolarımızdan sonra;
//   - söndürmə: HESAB_VIDEO=0 (hamısı), hər şəbəkə ayrıca: HESAB_FACEBOOK=0, HESAB_INSTAGRAM=0, HESAB_TIKTOK=0, HESAB_YOUTUBE=0.
//
// Mətn videonun özündən (koordinator, 2026-11-29; sahib: «Material çatmır — … Qəbul etmirəm», ilkin istək: «səsini kəsib tərcüməsini Az
// dilində verə bilərikmi (yazı ilə də olarmı təkcə — oxunuşsuz)»). Ölçü: 14 canlı işdə bu yol bir dəfə işləmiş, altı hesabdan heç nə
// çıxmamışdı — «mətn qısadır», «15 istiqamətdən heç biri deyil», «kiril hərfi». Hesabların dəyəri danışıqdadır, izah bir-iki sözdür:
//   - danışığın yazısı (video-yazi.cjs → video_yazi.py, faster-whisper) mətnin əsas mənbəyidir; paylaşımın izahı köməkçidir. «Mətn ≥ 60
//     simvol» həddi yazıya tətbiq olunur. Danışıq yoxdursa əvvəlki qayda: izah ≥ 60 simvol (kadr təsviri şərh sayılmır — 27.11);
//   - mövzu: hesabı sahib özü seçib (avto, qadcet, texnika izahı, tikinti, yumor, qeyri-adi real kadr) — 15 istiqamət şərti bu növə
//     aid deyil. Qadağalar qalır: qan/meyit, film/serial/klip, heyvan/təbiət/kosmos, siyasət, Azərbaycan və rəhbərliyi (qırmızı xətt 2),
//     müxalifət, qumar/mərc (QUMAR), reklam;
//   - azərbaycanca mətndə kiril qalırsa mətn bir dəfə düzəlişə qayıdır (yadDuzelt); mənbənin rusca olması rədd səbəbi deyil;
//   - arxiv: hesabın son 50 mediası, təzəsi qalmayıbsa bir səhifə dərinə (state.hc: kursor); sıra baxışa görə, hesablar növbə ilə
//     (eyni hesab dalbadal getmir — state.hs); rədd olunan 60 gün bir də yoxlanmır (state.hx);
//   - tezlik (sahib, 2026-11-30: «Rus saytlarından seçilən videolar əsasən mənasız idi… Arabir paylaşın»; koordinatorun düsturu): gündə
//     HESAB_GUNDE (5), ara HESAB_ARA_MIN (180), dalbadal iki hesab videosu getmir; boş pəncərə hesabla DOLDURULMUR (29 noyabrın «saatda
//     hədəfdən az gedibsə ara gözlənmir» qaydası ləğv olunub — boş yeri Azərbaycan hadisəsi, sonra dünya/X tutur: sosial-video.cjs dustur);
//   - sıra: əvvəl sahibin özünün göndərdiyi hesablar (siyahıda sahib: true), sonra oxşar hesablar; oxşar hesabın videosu «maraq»
//     qapısından keçməlidir (MARAQ — mətn sorğusunun əlavə sahəsi, ayrıca sorğu yoxdur): Azərbaycan tamaşaçısı üçün bal 1–5, hədd
//     HESAB_MARAQ_MIN (4). Maraq qapısından dalbadal MARAQ_DAYAN (3) dəfə keçməyən hesab MARAQ_GUN (7) gün oxunmur (state.hm).
// Səs: video_qrup.py (xarici dil → oxunuş ↔ altyazı sınağı).
"use strict";
const fs = require("fs"), path = require("path"), crypto = require("crypto");
const S = require("./social.cjs");
const VS = require("./video-ssenari.cjs");
const M = require("./video-menbe.cjs");
const VK = require("./video-kanal.cjs");
const VQ = require("./video-qayda.cjs");
const VY = require("./video-yazi.cjs");
const { dil, istiqamet, cixarilir } = require("./video-dil.cjs");

const FAYL = path.join(__dirname, "..", "video-hesablar.json");
const clean = S.clean;
const num = (v, d) => (Number.isFinite(Number(v)) && String(v ?? "").trim() !== "" ? Number(v) : d);
const kohne = env => env.VIDEO_TEZLIK === "kohne";   // tezlik: sosial-video.cjs options (2026-11-29: saatda 3–4; köhnə — bir dəyişənlə)
const idOf = s => crypto.createHash("sha1").update(String(s)).digest("hex").slice(0, 16);
const OXU_SAY = 3, IG_OXU_SAY = 2, CEHD = 4, SAHIB_ON = 2, METN_MIN = 60, KLIP_BOYU = 60, MIN_S = 8, MAX_S = 180, SEHIFE = 25;
// Graph API-nin saatlıq büdcəsi (x-app-usage; ölçü 2026-11-29: 50 medialıq bir Business Discovery sorğusu vaxt büdcəsinin ~1,6%-i, 40
// sorğu → 66%). Paylaşım da bu açarla gedir: 100%-də (#4) paylaşım dayanar və tezliyin sığortası (sosial-video.cjs GERI_KOD) işə düşər.
// Ona görə dövrədə IG_OXU_SAY hesab, səhifədə SEHIFE media; istifadə YUK_HEDD-ə çatıbsa hesablar YUK_DEQ dəqiqə oxunmur (state.hu).
// Hədd video-kanal.cjs ilə eynidir (75%; sahib, 2026-12-10 — saatın zəmanəti): eyni state.hu, eyni ehtiyat.
const YUK_HEDD = 75, YUK_DEQ = 20;
// Bir çağırışın vaxt büdcəsi (saniyə): hər namizəd fayl + danışığın yazısı + Gemini deməkdir (~1 dəq); iş 25 dəqiqə ilə məhduddur və
// yad örtük rədd edəndə seçim iki dəfə də təkrarlanır (sosial-video.cjs ortukluSec). Büdcə bitəndə qalan namizədlər növbəti dövrəyə qalır.
const VAXT_S = 210;
// Bir çağırışda Gemini-yə gedən namizəd (koordinator, 2026-11-29: kvota). Rədd olunan hər namizəd 1 sorğudur; yad örtük rədd edəndə seçim
// iki dəfə də təkrarlanır (ortukluSec) — yəni dövrədə ən çox 3 × GEMINI_CEHD sorğu.
const GEMINI_CEHD = 2;
// Klipi dalbadal rədd olunan hesab (koordinator, 2026-11-29; önizləmə 46295070697: stellan.lab-ın üç animasiyası dalbadal seçildi və üçü də
// yad örtükdən rədd olundu — rus yazısı kadrın özündədir, pəncərə boş qaldı). Seçimdən sonrakı rədd (yad örtük, son qapı) hesab üzrə sayılır
// (state.ho: hesab → { n, t }); rədd alan hesab sırada arxaya keçir, ORTUK_DAYAN rəddən sonra 24 saat oxunmur. Videosu paylaşılanda sıfırlanır.
const ORTUK_DAYAN = 3;
// Maraq qapısı (sahib, 2026-11-30): 30 noyabrda gedən hesab videoları — məhsul reklamı (mühərrik qatqısı), şəxsi vloq (tayqaya balıq
// ovu) — «mənasız» sayıldı. Bal mətn sorğusunun içində gəlir; video HESAB_MARAQ_MIN-dən (4) aşağıdırsa getmir. 2026-12-01-dən hədd
// sahibin hesablarına da aiddir (sahib: «Rusiyada sığorta işinin bizə nə dəxli. Sildim» — @lebedkoss, bal 2/5, sahibin hesabı olduğu üçün
// keçmişdi; 1 dekabrda @misteralexandross-un proyektor reklamı da 2/5 ilə getmişdi): sahibin hesabları yalnız sırada öndədir. Müəllifin
// ölkəsinə xas daxili mövzu (qanun, sığorta, cərimə, qiymət, yerli yol və qaydalar, bazar) baldan asılı olmayaraq getmir ("daxili": true).
const MARAQ_MIN = 4, MARAQ_DAYAN = 3, MARAQ_GUN = 7;
const DAXILI = /ölkəsinə xas|daxili (?:mövzu|məsələ|qayda|qanun)/iu;
const maraqMin = (env = process.env) => Math.min(5, Math.max(1, num(env.HESAB_MARAQ_MIN, MARAQ_MIN)));
function maraqReddi(state, hesab, now) { const t = Math.floor(now / 1000); if (hesab) (state.hm ||= {})[hesab] = { n: (Number(state.hm[hesab]?.n) || 0) + 1, t }; }
function maraqSifirla(state, hesab) { if (hesab && state?.hm) delete state.hm[hesab]; }
const maraqDayanib = (state, hesab, sec) => { const o = state?.hm?.[hesab]; return Boolean(o) && Number(o.n) >= MARAQ_DAYAN && sec - Number(o.t) < MARAQ_GUN * 86400; };
const hesabAdi = x => String(x?.esli?.hesab || "").trim();
function ortukReddi(state, x, now) {
  const k = hesabAdi(x), t = Math.floor(now / 1000);
  if (!k) return;
  (state.ho ||= {})[k] = { n: (Number(state.ho[k]?.n) || 0) + 1, t };
  if (x.id) (state.hx ||= {})[x.id] = t;
}
function ortukSifirla(state, x) { const k = hesabAdi(x); if (k && state?.ho) delete state.ho[k]; }
const dayanib = (state, hesab, sec) => { const o = state?.ho?.[hesab]; return Boolean(o) && Number(o.n) >= ORTUK_DAYAN && sec - Number(o.t) < 86400; };
// Qumar və mərc reklamı (koordinator, 2026-11-29): paylaşımın mətnində, danışığın yazısında və ya bizim mətndə — video olmur.
const QUMAR = /(?<![\p{L}])(?:qumar|mərc oyun|mərc şirkət|bukmeker|kazino|casino|1xbet|melbet|mostbet|pin-?up|букмекер|казино|ставки на спорт|ставок на спорт|bahis sit|iddaa|sportsbook|betting)/iu;
// Bu növün mövzu profili: Gemini mətnlə birlikdə mövzunu da yazır; qadağan mövzu — video olmur (söz süzgəcləri ayrıca işləyir).
const MOVZU = ["avto", "texnika", "qadcet", "tikinti", "izah", "yumor", "qeyri_adi", "diger"], MOVZU_YOX = ["heyvan", "tebiet", "kosmos", "siyaset", "qumar", "film", "reklam"];
const HED = { min: VS.SERH_MIN.simvol, max: 650, sentMin: VS.SERH_MIN.cumle, sentMax: 6 };
const SEBEKE = ["facebook", "instagram", "tiktok", "youtube"];

function options(env = process.env) {
  // maxAgeH: 0 — yaş həddi yoxdur (arxiv); hedef: Instagram-da saatın hədəfi (sosial-video.cjs: X-in arası və düstur buna baxır — hesab
  // videosu baxmır: «arabir», gündə 5, 3 saatda ən çox 1).
  return { on: env.HESAB_VIDEO !== "0", perDay: num(env.HESAB_GUNDE, kohne(env) ? 6 : 5), gapMin: num(env.HESAB_ARA_MIN, kohne(env) ? 120 : 180),
    maxAgeH: num(env.HESAB_MAX_SAAT, kohne(env) ? 24 * 21 : 0), hedef: num(env.VIDEO_SAAT_HEDEF, kohne(env) ? 0 : 4) };
}
// Bu saatda (Bakı və UTC saat sərhədi eynidir) Instagram-a gedən video sayı — pəncərə jurnalından (state.pn; sosial-video.cjs paylas).
function saatdaSay(state, now) {
  const bas = Math.floor(now / 3600e3) * 3600;
  return Object.entries(state?.pn || {}).filter(([t, o]) => Number(t) >= bas && Array.isArray(o?.n) && o.n.includes("instagram")).length;
}
// Şəbəkə bu növ üçün söndürülübmü (paylas, youtube.cjs, tiktok.cjs).
const sebekeSondu = (net, env = process.env) => env[`HESAB_${String(net).toUpperCase()}`] === "0";

// Son paylaşılan videonun növü (pəncərə jurnalı, state.pn) — dalbadal iki hesab videosu getmir.
function sonNov(state) {
  const k = Object.entries(state?.pn || {}).filter(([, o]) => Array.isArray(o?.n) && o.n.length).map(([t]) => Number(t)).filter(t => t > 0).sort((a, b) => b - a)[0];
  return k ? String(state.pn[k]?.tur || "xeber") : "";
}
function due(state, now, o = options()) {
  if (!o.on) return "hesab videosu söndürülüb (HESAB_VIDEO=0)";
  const sec = now / 1000, times = Object.values(state?.hv || {});
  const day = times.filter(t => sec - t < 86400).length;
  if (day >= o.perDay) return `24 saatda ${day} hesab videosu (hədd ${o.perDay})`;
  const ago = Math.floor((sec - Math.max(0, ...times)) / 60);
  if (ago < o.gapMin) return `son hesab videosu ${ago} dəq əvvəl (ara ${o.gapMin} dəq)`;
  if (sonNov(state) === "hesab") return "son paylaşılan video hesab videosudur (dalbadal iki hesab videosu getmir)";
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
    out.push({ hesab: h, ad: clean(m.ad) || `@${h}`, dil: m.dil || "", ...(m.sahib === true ? { sahib: true } : {}), ...(platforma === "telegram" ? { platforma, kanal } : {}) });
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
  if (state?.hv?.[c.id] || state?.v?.[c.id] || state?.skip?.[c.id] || state?.hx?.[c.id]) return { bos: "işlənib" };
  if (c.fwd) return { bos: "başqa kanaldan yönləndirilib (müəllifin özünün deyil)" };
  if (c.dur && c.dur < M.REAL_MIN_S && c.dur >= MIN_S) return { yox: M.qisaKlip(c.dur, M.REAL_MIN_S) };   // sahib, 2026-12-06: real klip ≥ 20 s
  if (c.dur && (c.dur < MIN_S || c.dur > MAX_S)) return { yox: `video ${c.dur} s (${MIN_S}–${MAX_S} s olmalıdır)` };
  if (!c.at || (o.maxAgeH > 0 && now - c.at > o.maxAgeH * 3600e3)) return { bos: "köhnədir" };
  // Mətnin uzunluğu burada yoxlanmır: mətn danışığın yazısından gələ bilər (hazirla — danışıq yoxdursa izah ≥ METN_MIN olmalıdır).
  if (QUMAR.test(c.esli)) return { yox: "qumar və ya mərc reklamı" };
  if (M.yayim({ title: c.metn }, D)) return { yox: "film, serial, klip kadrı ola bilər" };
  if (cixarilir(c.metn, D)) return { yox: "heyvan, təbiət, kosmos" };
  const mx = VK.muxalifetMetn(c.esli);
  if (mx) return { yox: `müxalifət (${mx})` };
  if (policy({ id: c.id, title: c.metn.slice(0, 160), summary: c.metn, source: `@${c.m.hesab}`, sourceUrl: c.link, category: "", kind: "hesab" })) return { yox: "xarici mənbə qaydasından keçmir" };
  return {};
}
// Sıra baxışa görədir (arxiv də yarışır); son 7 günün videosu 1,5 qat.
const bal = (c, now) => c.baxis * (now - c.at < 7 * 86400e3 ? 1.5 : 1);
// Hesablar növbə ilə: hər hesabın ən yaxşısı, sonra ikincilər…; ən son video gedən hesab (state.hs) axıra — eyni hesab dalbadal getmir.
function sirala(pool, state) {
  const son = Object.entries(state?.hs || {}).sort((a, b) => b[1] - a[1])[0]?.[0] || "";
  const qrup = new Map();
  for (const c of [...pool].sort((a, b) => b.bal - a.bal)) { const k = c.m.hesab; if (!qrup.has(k)) qrup.set(k, []); qrup.get(k).push(c); }
  const redd = k => Number(state?.ho?.[k]?.n) || 0;   // klipi rədd olunan hesab arxaya
  // Sahibin özünün göndərdiyi hesablar (sahib: true) öndədir, oxşar hesablar onlardan sonra (sahib, 2026-11-30).
  const sahib = q => (q[0].m.sahib ? 0 : 1);
  const sira = [...qrup.entries()].sort((a, b) => sahib(a[1]) - sahib(b[1]) || redd(a[0]) - redd(b[0]) || (a[0] === son) - (b[0] === son) || b[1][0].bal - a[1][0].bal).map(x => x[1]);
  const novbe = l => { const o = []; for (let i = 0; l.some(q => q[i]); i++) for (const q of l) if (q[i]) o.push(q[i]); return o; };
  // Bir dövrədə CEHD (4) namizəd sınanır: əvvəl sahibin hesablarından SAHIB_ON (2), sonra oxşar hesablardan 2 — sahibin hesabında uyğun
  // video çıxmayanda növbə elə həmin dövrədə oxşar hesaba çatır; qalanlar eyni qayda ilə arxada.
  const oz = novbe(sira.filter(q => q[0].m.sahib)), yad = novbe(sira.filter(q => !q[0].m.sahib));
  return [...oz.slice(0, SAHIB_ON), ...yad.slice(0, CEHD - SAHIB_ON), ...oz.slice(SAHIB_ON), ...yad.slice(CEHD - SAHIB_ON)];
}
// Dövrədə oxunacaq hesablar: ən çoxdan oxunmayan əvvəl (VK.novbe), amma sahibin hesablarından ən azı biri həmişə içindədir.
function oxunacaq(list, state, n) {
  const oz = VK.novbe(list.filter(m => m.sahib), state, "hs"), yad = VK.novbe(list.filter(m => !m.sahib), state, "hs");
  const ozSay = oz.length ? Math.max(1, n - Math.min(yad.length, n - 1)) : 0;
  return [...oz.slice(0, ozSay), ...yad.slice(0, n - Math.min(ozSay, oz.length))].slice(0, n);
}
// Rədd: bu dövrədə (state.skip — sosial-video.cjs ortukluSec onu saxlayır) və 60 gün (state.hx) bir də yoxlanmır.
function redd(state, id, t) { (state.skip ||= {})[id] = t; (state.hx ||= {})[id] = t; }
// Business Discovery: hesabın 50 mediası (after — növbəti səhifənin kursoru). → { media, after } və ya { error, limit }.
// Açar yalnız sorğunun ünvanındadır; ünvan jurnala yazılmır, xəta mətnindən açar silinir (VK.gizle).
const IG_SAHE = "id,caption,media_product_type,media_type,media_url,permalink,timestamp,like_count,comments_count,view_count";
// x-app-usage başlığı ({"call_count":…,"total_cputime":…,"total_time":…}, faizlə) → ən böyüyü; oxunmasa 0.
function yukOf(h) {
  try { const j = JSON.parse(String(h || "")); return Math.max(0, ...["call_count", "total_cputime", "total_time"].map(k => Number(j?.[k]) || 0)); } catch { return 0; }
}
async function igSehife(hesab, { ig, env, fetch: f, after = "" }) {
  const m = /^[A-Za-z0-9_=-]{4,400}$/.test(after) ? `media.after(${after}).limit(${SEHIFE})` : `media.limit(${SEHIFE})`;
  const url = `https://graph.facebook.com/${env.FB_GRAPH_VERSION || "v27.0"}/${encodeURIComponent(ig)}?${new URLSearchParams({ fields: `business_discovery.username(${hesab}){username,followers_count,${m}{${IG_SAHE}}}`, access_token: env.FB_PAGE_TOKEN })}`;
  const r = await f(url, { signal: AbortSignal.timeout(20000) }).catch(() => null);
  const j = r?.json ? await r.json().catch(() => ({})) : {}, yuk = yukOf(r?.headers?.get?.("x-app-usage"));
  if (j?.error || !j?.business_discovery) {
    const code = Number(j?.error?.code);
    return { error: VK.gizle(`${j?.error?.message || "cavab yoxdur"}${code ? ` (#${code})` : ""}`, env).slice(0, 200), limit: [4, 17, 32, 613].includes(code), yuk };
  }
  const md = j.business_discovery.media;
  return { media: Array.isArray(md?.data) ? md.data : [], after: String(md?.paging?.cursors?.after || ""), yuk };
}

// Namizədlər: dövrədə OXU_SAY Telegram və OXU_SAY Instagram hesabı (ən çoxdan oxunmayan əvvəl). Hər hesabın təzə səhifəsi; orada
// namizəd qalmayıbsa bir səhifə arxivə (state.hc: kursor; boş çıxan səhifədən sonra irəliləyir, arxiv bitəndə "-").
async function namizedler({ list, state, now, o, env, fetch: f, policy, log, deps = {} }) {
  const sec = Math.floor(now / 1000), out = [], hc = (state.hc ||= {});
  const dayanan = list.filter(m => dayanib(state, m.hesab, sec));
  if (dayanan.length) log(`hesab videosu: klipləri dalbadal rədd olunub, 24 saat oxunmur — ${dayanan.map(m => `@${m.hesab}`).join(", ")}`);
  const maraqsiz = list.filter(m => maraqDayanib(state, m.hesab, sec));
  if (maraqsiz.length) log(`hesab videosu: maraq qapısından dalbadal ${MARAQ_DAYAN} dəfə keçməyib, ${MARAQ_GUN} gün oxunmur — ${maraqsiz.map(m => `@${m.hesab}`).join(", ")}`);
  list = list.filter(m => !dayanan.includes(m) && !maraqsiz.includes(m));
  const al = c => {
    const s = suz(c, { now, o, state, policy });
    if (s.bos) return 0;
    if (s.yox) { redd(state, c.id, sec); return 0; }
    out.push({ ...c, bal: bal(c, now) });
    return 1;
  };
  // Telegram hesabları (açarsız, ictimai səhifə; arxiv: ?before=<post nömrəsi>).
  for (const m of oxunacaq(list.filter(x => x.platforma === "telegram"), state, OXU_SAY)) {
    const html = await (deps.oxu || VK.oxu)(`https://t.me/s/${m.kanal}`, f);
    (state.km ||= {})[`hs:${m.hesab}`] = sec;
    if (!html) { log(`hesab videosu: t.me/s/${m.kanal} oxunmadı`); continue; }
    const info = VK.tgKanal(html);
    if (String(info.kanal || "").toLowerCase() !== m.kanal.toLowerCase()) { log(`hesab videosu: t.me/${m.kanal} — kanalın adı fərqlidir («${info.kanal || "?"}»), götürülmür`); continue; }
    const vid = info.postlar.filter(p => p.video || p.dur);
    log(`hesab videosu: t.me/${m.kanal} (Telegram) — ${vid.length} video, ${vid.filter(p => VK.TG_FAYL.test(p.video || "")).length}-i faylla`);
    let n = 0;
    for (const p of vid) n += al(tgNamized(p, m));
    const k = `tg:${m.kanal}`, nomreler = info.postlar.map(p => Number(p.id)).filter(x => x > 0), evvel = Number(hc[k]) || (nomreler.length ? Math.min(...nomreler) : 0);
    if (n || hc[k] === "-" || !(evvel > 1)) continue;
    const h2 = await (deps.oxu || VK.oxu)(`https://t.me/s/${m.kanal}?before=${evvel}`, f);
    if (!h2) continue;
    const p2 = VK.tgKanal(h2).postlar.filter(p => Number(p.id) > 0 && Number(p.id) < evvel);
    let n2 = 0;
    for (const p of p2.filter(p => p.video || p.dur)) n2 += al(tgNamized(p, m));
    hc[k] = n2 ? evvel : p2.length ? Math.min(...p2.map(p => Number(p.id))) : "-";
    log(`hesab videosu: t.me/${m.kanal} arxivi (${evvel}-dən əvvəl) — ${p2.length} post, ${n2} namizəd${hc[k] === "-" ? " (arxiv bitdi)" : ""}`);
  }
  const igList = list.filter(x => x.platforma !== "telegram");
  if (!igList.length) return sirala(out, state);
  if (!env.FB_PAGE_TOKEN) { log("hesab videosu: FB_PAGE_TOKEN yoxdur, Instagram ötürülür"); return sirala(out, state); }
  const ig = await (deps.igHesab || VK.igHesab)(env, f, { state, now, log });
  if (!ig) { log("hesab videosu: bizim Instagram hesabının nömrəsi tapılmadı"); return sirala(out, state); }
  const reelsOf = r => (r.media || []).filter(x => x?.media_product_type === "REELS" || x?.media_type === "VIDEO");
  const hu = state.hu;
  if (hu && Number(hu.p) >= YUK_HEDD && sec - Number(hu.t) < YUK_DEQ * 60) { log(`hesab videosu: Graph API istifadəsi ${hu.p}% (hədd ${YUK_HEDD}%) — Instagram hesabları ${YUK_DEQ} dəqiqə oxunmur, paylaşım qorunur`); return sirala(out, state); }
  let dolu = false;
  const oxu = async (h, a) => { const r = await (deps.igMedia || igSehife)(h, a); if (r.yuk > 0) { state.hu = { t: sec, p: r.yuk }; dolu = r.yuk >= YUK_HEDD; } return r; };
  for (const m of oxunacaq(igList, state, IG_OXU_SAY)) {
    if (dolu) { log(`hesab videosu: Graph API istifadəsi ${state.hu.p}% — bu dövrədə daha oxunmur`); break; }
    const r = await oxu(m.hesab, { ig, env, fetch: f });
    (state.km ||= {})[`hs:${m.hesab}`] = sec;
    // Həddin cavabı (#4 …): YUK_DEQ dəqiqə Instagram hesabları oxunmur — kanal videosu (video-kanal.cjs metaYuk) da eyni state.hu-nu oxuyur.
    if (r.error) { log(`hesab videosu: @${m.hesab} oxunmadı — ${r.error}`); if (r.limit) { state.hu = { t: sec, p: 100 }; break; } continue; }
    const reels = reelsOf(r);
    let n = 0;
    for (const x of reels) n += al(namized(x, m));
    log(`hesab videosu: @${m.hesab} — ${reels.length} video, ${reels.filter(x => x.media_url).length}-i faylla, ${n} yeni namizəd`);
    const kursor = hc[m.hesab] && hc[m.hesab] !== "-" ? hc[m.hesab] : r.after;
    if (n || hc[m.hesab] === "-" || !kursor || dolu) continue;
    const r2 = await oxu(m.hesab, { ig, env, fetch: f, after: kursor });
    if (r2.error) { delete hc[m.hesab]; log(`hesab videosu: @${m.hesab} arxivi oxunmadı — ${r2.error}`); if (r2.limit) break; continue; }
    const v2 = reelsOf(r2);
    let n2 = 0;
    for (const x of v2) n2 += al(namized(x, m));
    hc[m.hesab] = n2 ? kursor : r2.after || "-";
    log(`hesab videosu: @${m.hesab} arxivi — ${v2.length} video, ${v2.filter(x => x.media_url).length}-i faylla, ${n2} namizəd${hc[m.hesab] === "-" ? " (arxiv bitdi)" : ""}`);
  }
  return sirala(out, state);
}

// Tapşırıq: mənbə — videodakı danışığın yazısı (varsa) və paylaşımın öz mətni. Yazı avtomatikdir (Whisper): səhv eşidilən söz ola bilər,
// ona görə Gemini yalnız aydın anlaşılan faktı götürür; rəqəm yalnız mənbədə rəqəmlə yazılıbsa rəqəmlə yazılır (VS.checkText hər rəqəmi
// mənbədə axtarır — sözlə deyilən rəqəm sözlə qalır).
// Hesabın adı tapşırığa düşmür (önizləmə 46296001211: mətn «Mister Aleksandros adlı istifadəçi…» ilə başladı — Gemini adı tapşırıqdakı
// @hesabdan götürmüşdü və oxunuş qapısı videonu saxladı; müəllif adı nə kadrda, nə mətndə yazılır — sahib, 2026-11-29).
const PROMPT = `Sən 8ulduz.az xəbər saytının video redaktorusan. Qısa şaquli video (Reels) {platforma}-da bir müəllifin paylaşımıdır. Aşağıda
{menbe_izah}. Video üçün azərbaycanca başlıq və mətn yaz: tamaşaçı rus və ya ingilis dilini bilmir, mətn videoda deyilənləri və göstəriləni
ona Azərbaycan dilində çatdırır.

Qaydalar:
- {dil} yaz. {yad}nida və sual işarəsi, keçid, emoji, heşteq, @hesab olmasın. {nisbi} yazma.
- 3–5 cümlə, 200–600 simvol. Birinci cümlə videoda nə olduğudur. Yalnız {menbe_ad} faktlar: heç nə əlavə etmə, təxmin etmə.
- Rəqəmi yalnız mənbədə rəqəmlə yazılıbsa rəqəmlə yaz; sözlə deyilibsə sözlə yaz. Mənbədə olmayan rəqəm yazma.
- Xarici adı və markanı latın əlifbası ilə, Azərbaycan dilində oxunduğu kimi yaz; mətndə kiril hərfi qalmasın.
- Reklam, endirim, promokod, müəllifin xidmətləri, abunə çağırışı mətnə düşməsin. Söyüş və təhqir mətnə düşməsin.
- Müəllifin adını, ləqəbini, hesabının və kanalının adını başlıqda və mətndə yazma: «usta», «bloger», «müəllif» de.
{yazi_qayda}${VQ.GOSTERIS}
{dilqayda}
- basliq: 30–100 simvol, sadə cümlə; sonda nöqtə olmasın, «video» sözü olmasın.
- qisa: ekranda iri hərflə yazılan qısa başlıq (ən çox 2 sətir), 20–34 simvol, tam sözlərlə, «…» və sonda nöqtə yoxdur.
- etiket: 3 mövzu etiketi ({etiket_dili}, «#»-siz, boşluqsuz).
- movzu: biri — avto, texnika, qadcet, tikinti, izah, yumor, qeyri_adi, diger; video əsasən heyvan, təbiət və ya kosmos haqqındadırsa
  heyvan, tebiet, kosmos; siyasətdirsə siyaset; qumar və ya mərc reklamıdırsa qumar; film, serial, musiqi klipi kadrıdırsa film;
  bütövlüklə reklamdırsa reklam.
{maraq_qayda}- "uygun": false — mənbədə üç cümləyə yetən aydın fakt yoxdursa, paylaşım bütövlüklə reklamdırsa, siyasətdirsə, Azərbaycan və ya onun
  rəhbərliyi haqqındadırsa, qumar və ya mərc reklamıdırsa, videoda ölüm anı, qan, meyit, ağır yaralı, çılpaqlıq varsa, film, serial və
  ya musiqi klipinin kadrıdırsa.

{kadr_qayda}
{tercume_qayda}Yalnız JSON qaytar: {"uygun": true, "movzu": "...", "maraq": "1-5 arası ədəd", "maraq_sebeb": "...", "daxili": false, "basliq": "...", "qisa": "...", "text": "...", "etiket": ["...", "...", "..."]{kadr_json}{tercume_json}}
{yazi}
Paylaşımın mətni ({platforma}): {metn}`;
// Maraq qapısının qaydası (sahib, 2026-11-30; koordinatorun siyahısı). Ölçü də (hesabların yoxlanması) bu mətni işlədir.
const MARAQ_QAYDA = `- maraq: bu videonun Azərbaycan tamaşaçısı üçün maraq balı, 1-dən 5-ə tam ədəd. Tamaşaçı müəllifi tanımır, onun dilini bilmir,
  onun ölkəsində yaşamır. 5 — kadrdan özü anlaşılan, hər kəsə maraqlı real görüntü: avtomobil və yol, qadcet və texnologiya, tikinti və
  təmir, yumor, qeyri-adi real kadr. 4 — maraqlıdır, bizim mətnimizlə birlikdə aydın olur. 3 — orta. 1–2 — bu tamaşaçıya lazım deyil.
  Bal 2-dən yuxarı OLA BİLMƏZ, əgər video: məhsulun reklamı və ya brendin təqdimatıdır (qatqı, alət, mağaza, xidmət tərifi); müəllifin
  şəxsi vloqu və ya səyahət gündəliyidir; müəllifin ölkəsinə xas daxili mövzudur (oranın qanunu, cəriməsi, qiymətləri, yolları, bazarı);
  oyun, hədiyyə, uduş, tapmaca və ya sorğudur; kadrda əsasən danışan adamdır və göstərilən bir şey yoxdur; müəllifin dilini bilmədən
  anlaşılmır.
- maraq_sebeb: balın səbəbi, bir qısa cümlə, {dil}.
- daxili: true — video müəllifin ölkəsinə xas daxili mövzudur (oranın qanunu, sığortası, cəriməsi, vergisi, qiymətləri, yerli yolları və
  qaydaları, bazarı, dövlət xidməti); yoxsa false.
`;
const YAZI_QAYDA = `- Danışığın yazısı avtomatikdir: səhv eşidilmiş, qırıq söz ola bilər. Yalnız aydın anlaşılan fikri götür; mənası bilinməyən sözü
  mətnə gətirmə. Yazıdan nə deyildiyi anlaşılmırsa "uygun": false.
- Mətn danışanın dediklərinin çatdırılmasıdır (kim nə göstərir, nə izah edir, nəticə nədir), sözbəsöz tərcümə deyil.
`;
// Kadr yoxlaması mətnlə BİR sorğuda — HESAB_KADR_BIR=1 ilə (koordinator, 2026-11-29: Gemini-nin pulsuz günlük limiti bitdi — bir videoya
// düşən sorğu azalsın). Susmaya görə söndürülüb: ayrıca yoxlama ilə real müqayisədən sonra açılır.
// Əvvəl hər namizədə iki sorğu gedirdi: mətn, sonra qan/çılpaqlıq/azyaşlı yoxlaması (video-menbe.cjs kadrYoxla). İndi kadrlar mətn
// sorğusuna qoşulur və cavabda eyni sahələr gəlir (VQ.KADR_SETIRLER, VQ.kadrHokmu — qayda dəyişmir). Bağlı qapı qalır: cavabda kadr
// sahələri yoxdursa və ya kadrlar çıxarıla bilməyibsə, əvvəlki ayrıca yoxlama işləyir; o da alınmasa video getmir.
const KADR_QAYDA = `- Aşağıda videonun {n} kadrı da var (əvvəlindən sonuna). Kadrları media qaydası ilə yoxla və cavabda bu sahələri mütləq ver:
${VQ.KADR_SETIRLER}
- "uygunsuz": true — yalnız kadrlar yazdığın başlığın dediyini göstərmirsə (başqa hadisə, başqa əşya). Əmin olmayanda false.
- Aşağıdakı suallarda «başlıq» yazdığın "basliq"-dır, «Diktor mətni» videodakı danışığın yazısıdır (varsa):
${VQ.UYGUN_SETIRLER}
- "sebeb": true olan sahə üçün (və ya "iddia_gorunur" false olanda) bir qısa cümlə, {dil}.
`;
const KADR_JSON = `, ${VQ.KADR_JSON}, "uygunsuz": false, "sebeb": "", ${VQ.UYGUN_JSON}`;
const kadrParts = (prompt, jpg) => [{ text: prompt }, ...jpg.flatMap((b, i) => [{ text: `Kadr ${i + 1}:` }, { inline_data: { mime_type: "image/jpeg", data: Buffer.from(b).toString("base64") } }])];
// Birləşmiş cavabdan kadr hökmü: { ok } | { ok, basliq, qisa } | { dayan } | { kecdi } (sahələr yoxdur — ayrıca yoxlama lazımdır).
// u: başlıq/kadr/diktor uyğunluğunun parametrləri (VQ.uygunHokmu — title, menbe, yoxla; sahib, 2026-12-07 — metro/eskalator).
function kadrCavabi(j, u = {}) {
  if (!["qan", "cilpaq", "usaq"].every(k => typeof j?.[k] === "boolean")) return { kecdi: "cavabda kadr sahələri yoxdur" };
  const sebeb = clean(j.sebeb) ? ` (${clean(j.sebeb).slice(0, 160)})` : "", hokm = VQ.kadrHokmu(j);
  if (hokm) return { dayan: `${hokm}${sebeb}` };
  if (j.uygunsuz === true) return { dayan: `klip başlığın dediyini göstərmir${sebeb}`, uygunsuz: true };
  const h = VQ.uygunHokmu(j, { title: clean(j.basliq), ...u });
  if (h?.dayan) return h;
  return h?.basliq ? { ok: true, basliq: h.basliq, qisa: h.qisa, sebeb: h.sebeb } : { ok: true };
}
const platformaAdi = m => (m?.platforma === "telegram" ? "Telegram" : "Instagram");
// c.yazi: danışığın yazısı (video-yazi.cjs; boşdursa mənbə yalnız paylaşımın mətnidir), c.yaziDil: Whisper-in tanıdığı dil.
function promptOf(c, D = dil()) {
  const s = D.ssenari, yad = s.yad_herf_adi ? `${s.yad_herf_adi[0].toLocaleUpperCase(D.locale)}${s.yad_herf_adi.slice(1)}, ` : "";
  const yazi = String(c.yazi || "").trim();
  return PROMPT.replace("{dilqayda}", () => VS.dilGosteris(D)).replace(/\{platforma\}/g, () => platformaAdi(c.m)).replace("{dil}", s.dil).replace("{yad}", yad).replace("{nisbi}", s.nisbi_gun_misal)
    .replace("{menbe_izah}", yazi ? "videodakı danışığın yazısı (müəllifin dilində) və paylaşımın öz mətni var" : "paylaşımın öz mətni var (müəllifin dilində)")
    .replace("{menbe_ad}", yazi ? "danışığın yazısındakı və paylaşımın mətnindəki" : "paylaşımın mətnindəki").replace("{yazi_qayda}", yazi ? YAZI_QAYDA : "")
.replace("{maraq_qayda}", () => MARAQ_QAYDA.replace("{dil}", s.dil))
    .replace("{etiket_dili}", s.etiket_dili).replace("{yazi}", () => (yazi ? `\nVideodakı danışığın yazısı${c.yaziDil ? ` (dil: ${c.yaziDil})` : ""}: ${yazi.slice(0, VY.YAZI_MAX)}\n` : ""))
    .replace("{kadr_qayda}", () => (c.kadrlar?.length ? KADR_QAYDA.replace("{n}", String(c.kadrlar.length)).replace("{dil}", s.dil) : ""))
    .replace("{kadr_json}", () => (c.kadrlar?.length ? KADR_JSON : ""))
    // Tam tərcümə (video-yazi.cjs): xarici danışığın hissələri — hər biri tərcümə olunur (mətn sorğusunun içində).
    .replace("{tercume_qayda}", () => (c.seqmentler?.length ? `${VY.tercumeQayda({ dil: c.yaziDil }, D)}${VY.tercumeBlok(c.seqmentler)}\n` : ""))
    .replace("{tercume_json}", () => (c.seqmentler?.length ? VY.tercumeJson(c.seqmentler) : ""))
    .replace("{metn}", () => c.metn.slice(0, 1500) || "(yoxdur)");
}
// Azərbaycanca mətndə yad əlifba (kiril) qalıb: rədd yox, bir dəfə düzəliş (koordinator, 2026-11-29: «mənbənin rusca olması rədd səbəbi
// deyil»). → { title, text } və ya null.
const YAD_PROMPT = `Aşağıdakı başlıq və mətn {dil} yazılmalıdır, amma içində {yad_ad} qalıb. Həmin sözləri latın əlifbası ilə yaz: xüsusi adı və
markanı Azərbaycan dilində oxunduğu kimi, adi sözü Azərbaycan dilindəki qarşılığı ilə. Başqa heç nəyi dəyişmə, heç nə əlavə etmə.

Yalnız JSON qaytar: {"title": "...", "text": "..."}

Başlıq: {title}
Mətn: {text}`;
async function yadDuzelt(title, text, { env = process.env, fetch: f = globalThis.fetch, log = console.log, D = dil() } = {}) {
  const p = YAD_PROMPT.replace("{dil}", D.ssenari.dil).replace("{yad_ad}", D.ssenari.yad_herf_adi || "yad hərf").replace("{title}", () => title).replace("{text}", () => text);
  const raw = await VS.gemini(p, env.GEMINI_API_KEY, f, log, env);
  let j = null;
  try { j = JSON.parse(String(raw ?? "").replace(/^```(?:json)?\s*|\s*```$/g, "")); } catch {}
  const t = VS.dilLatin(clean(j?.text)), b = VS.dilLatin(clean(j?.title)).replace(/[.!?…]+$/, "");
  return t && b ? { title: b, text: t } : null;
}
const maraqOf = j => { const n = Math.round(Number(j?.maraq)); return Number.isFinite(n) && n >= 1 && n <= 5 && String(j?.maraq ?? "").trim() !== "" ? n : 0; };
async function metnYaz(c, { env = process.env, fetch: f = globalThis.fetch, policy, log = console.log, D = dil() } = {}) {
  if (!env.GEMINI_API_KEY) return { gec: "GEMINI_API_KEY yoxdur" };
  // c.kadrlar (JPEG-lər) verilibsə kadr yoxlaması bu sorğunun içindədir (kadrCavabi) — ayrıca sorğu getmir.
  const jpg = Array.isArray(c.kadrlar) ? c.kadrlar : [];
  const raw = await VS.gemini(jpg.length ? kadrParts(promptOf(c, D), jpg) : promptOf(c, D), env.GEMINI_API_KEY, f, log, env, { kes: true, kesId: c?.id || "" });
  if (raw == null) return { gec: "Gemini cavab vermir" };
  let j = null;
  try { j = JSON.parse(String(raw).replace(/^```(?:json)?\s*|\s*```$/g, "")); } catch {}
  if (!j || typeof j !== "object") return { yox: "cavab JSON deyil" };
  if (j.uygun === false) return { yox: "Gemini: bu paylaşımdan video olmur" };
  const kadr = jpg.length ? kadrCavabi(j, { menbe: [c.yazi, c.metn].filter(Boolean).join(" "), yoxla: VQ.basliqQapi({ kind: "hesab", source: `@${c.m?.hesab || ""}`, sourceUrl: c.link, esli: { metn: c.metn, yazi: c.yazi } }, policy, env) }) : null;
  if (kadr?.dayan) return { yox: `kadr: ${kadr.dayan}` };
  // Başlığın iddiası kadrda görünmür (sahib, 2026-12-07 — metro/eskalator): eyni cavabdakı kadra uyğun başlıq yazılan başlığın yerinə
  // keçir və mətnin bütün yoxlamalarından (dil dövrəsi, qayda) keçir; köhnə qısa başlıq atılır.
  if (kadr?.basliq) { log(`hesab videosu: başlığın iddiası kadrda görünmür${kadr.sebeb ? ` (${kadr.sebeb})` : ""} — başlıq kadra uyğunlaşdırıldı: «${clean(j.basliq)}» → «${kadr.basliq}»`); j.basliq = kadr.basliq; j.qisa = kadr.qisa || ""; }
  const movzu = MOVZU.includes(String(j.movzu || "")) ? String(j.movzu) : MOVZU_YOX.includes(String(j.movzu || "")) ? String(j.movzu) : "diger";
  if (MOVZU_YOX.includes(movzu)) return { yox: `qadağan mövzu (${movzu})` };
  // Maraq qapısı: bal cavabda olmalıdır (1–5); video hədd-dən aşağıdırsa getmir — sahibin hesabı da (2026-12-01). Ölkəyə xas daxili mövzu
  // baldan asılı olmayaraq getmir: cavabın «daxili» sahəsi və ya balın səbəbi («ölkəsinə xas», «daxili mövzu»).
  const maraq = maraqOf(j), mSebeb = clean(j.maraq_sebeb).slice(0, 160), mMin = maraqMin(env);
  if (!maraq) return { yox: "maraq balı cavabda yoxdur" };
  if (j.daxili === true || DAXILI.test(mSebeb)) return { yox: `ölkəyə xas daxili mövzu (maraq balı ${maraq}/5)${mSebeb ? ` — ${mSebeb}` : ""}`, maraq };
  if (maraq < mMin) return { yox: `maraq balı ${maraq}/5 (hədd ${mMin})${mSebeb ? ` — ${mSebeb}` : ""}`, maraq };
  // Mənbə: danışığın yazısı + paylaşımın mətni — rəqəm yoxlaması (checkText) və dil qapısı buna baxır.
  const menbe = [c.yazi, c.metn].filter(Boolean).join("\n");
  const aOf = (title, text) => ({ id: c.id, kind: "hesab", title, summary: text, source: `@${c.m.hesab}`, sourceUrl: c.link, category: "", lang: D.lent.dil });
  const kenar = D.x?.kenar ? new RegExp(D.x.kenar, "iu") : null;
  const yoxla = (title, text) => (!text ? "mətn boşdur" : title.length < 25 || title.length > 110 ? `başlıq ${title.length} simvol` : D.re.yadHerf?.test(title) ? "başlıqda yad hərf"
    : /@|#|https?:/.test(`${title} ${text}`) ? "@hesab, heşteq və ya keçid" : policy(aOf(title, text)) ? "xarici mənbə qaydasından keçmir" : VK.muxalifetMetn(`${title} ${text}`) ? "müxalifət"
    : kenar?.test(text) ? "qan və ya meyit sözü" : cixarilir(`${title}. ${text}`, D) ? "heyvan, təbiət və ya kosmos" : QUMAR.test(`${title} ${text}`) ? "qumar və ya mərc reklamı"
    : VS.checkText(text, menbe, aOf(title, text), policy, HED) || VS.serhAzdir(text));
  const yadmi = why => Boolean(why) && (/yad hərf/.test(why) || why === D.ssenari.yad_herf_adi);
  // Dil qapısı (sahib, 2026-11-29): şübhəli söz varsa mətn Gemini-yə həmin sözlərlə qayıdır (VS.dilDovresi).
  let d = await VS.dilDovresi(VS.dilLatin(clean(j.basliq)).replace(/[.!?…]+$/, ""), VS.dilLatin(clean(j.text)), menbe, yoxla, { env, fetch: f, log });
  if (yadmi(d.why)) {
    const g = await yadDuzelt(d.title, d.text, { env, fetch: f, log, D });
    log(`hesab videosu: mətndə ${D.ssenari.yad_herf_adi || "yad hərf"} — ${g ? "düzəlişə qaytarıldı" : "düzəliş alınmadı"}`);
    if (g) d = await VS.dilDovresi(g.title, g.text, menbe, yoxla, { env, fetch: f, log });
  }
  const { title, text, why } = d, a = aOf(title, text);
  if (why) return { yox: `mətn yoxlamadan keçmədi: ${why}` };
  // Tam tərcümə: xarici danışıq varsa hər hissənin tərcüməsi — dil qapısı və qayda (yad hərf, xarici mənbə, müxalifət, qan, qumar).
  let tercume = null;
  if (c.seqmentler?.length) {
    const tYox = t => (D.re.yadHerf?.test(t) ? "tərcümədə yad hərf" : /@|#|https?:/.test(t) ? "@hesab, heşteq və ya keçid" : policy(aOf(title, t)) ? "xarici mənbə qaydasından keçmir"
      : VK.muxalifetMetn(t) ? "müxalifət" : kenar?.test(t) ? "qan və ya meyit sözü" : QUMAR.test(t) ? "qumar və ya mərc reklamı" : "");
    const trYoxla = (arr, sg = c.seqmentler, o = {}) => VY.tercumeYoxla(arr, sg, { qayda: t => tYox(VS.dilLatin(t)), ...o, dovre: t => VS.dilDovresi(title, VS.dilLatin(t), menbe, (b, tt) => tYox(tt), { env, fetch: f, log, basliq: false, qapi: true }), kontekst: `${c.metn || ""} ${c.esli || ""}`,
      kecirmi: t => { const q = VS.dilQapi(title, VS.dilLatin(t), menbe); return !q || (q.kecir === true && !q.xeta); } });
    const tr = await trYoxla(j.tercume);
    if (tr.yox) return { yox: tr.yox };
    // Tərcümənin mənası (VY.tercumeMena; koordinator, 2026-12-02): sətirlər redaktor sorğusundan keçir, səhvi bir dəfə yenidən tərcümə
    // olunur, ikinci dəfə də keçməsə video getmir. Başlıq bu mətn sorğusunun öz yoxlamalarından keçib — burada dəyişmir.
    const mn = await VY.tercumeMena(tr, c.seqmentler, { title, lugat: VY.adLugeti(j.adlar), kod: c.yaziDil || "", env, fetch: f, log: x => log(`hesab videosu: ${x}`), gemini: VS.gemini, yoxla: trYoxla, dinle: VY.dinleOf(c.fayl, { env, log: x => log(`hesab videosu: ${x}`), dil: c.yaziDil }),
      basliqYoxla: () => "hesab videosunun başlığı bu yoxlamada dəyişmir" });
    if (mn.gec) return { gec: mn.gec };
    if (mn.yox) return { yox: mn.yox };
    tercume = { dil: c.yaziDil || "", seqmentler: mn.seqmentler, ehate: mn.ehate, ...VY.diktorsuzEk(mn) };
  }
  const etiket = VS.hashtags(j.etiket), qisa = await VS.qisaSigan(j.qisa, menbe, env, { title, text, log }, f);
  return { title, text, movzu, maraq, ...(tercume ? { tercume } : {}), ...(mSebeb ? { maraqSebeb: mSebeb } : {}), ...(etiket.length ? { etiket } : {}), ...(qisa && !policy({ ...a, title: qisa }) ? { qisa } : {}), ...(kadr ? { kadr } : {}) };
}
// Faylın müddəti (ffprobe); oxunmasa null — müddət yoxlanmır, montajın öz həddi (sosial-video.cjs ortukluSec) qalır.
function olc(file) {
  try { const p = require("./video-arxiv.cjs").probe(file); return p.dur > 0 ? p : null; } catch { return null; }
}

let hovuz = null;   // { now, state, file, pool } — bir dövrənin namizədləri
// Seçim + fayl + danışığın yazısı + mətn + kadr yoxlaması → xeber.json-un girişi və ya null.
async function hazirla({ now = Date.now(), state, env = process.env, fetch: f = globalThis.fetch, policy, dir, log = console.log, zorla = false, file = FAYL, deps = {} }) {
  // Qırmızı xətt 2: siyahıda olmayan mənbə — lentin qaydası (policyViolation) onu bütünlüklə rədd edir, ona görə xarici mənbə qaydası
  // (topics.cjs xariciPozur, assets/content-policy.js) verilir; verilməyibsə heç nə seçilmir.
  if (typeof policy !== "function") throw new Error("hesab videosu: xarici mənbə qaydası (xariciPozur) verilməyib");
  const o = options(env), why = zorla ? (o.on ? "" : "hesab videosu söndürülüb (HESAB_VIDEO=0)") : due(state, now, o);
  if (why) { log(`video: ${why}`); return null; }
  const { list: accounts, atilan } = hesablar(file);
  const VTK = require("./video-tekrar.cjs");
  // Canlı seçimdə mövzuya görə vaxt və sorğu sərf etmə. Son dərc yoxlaması bütün yollarda qalır.
  const canli = env.VIDEO_XEBER_CANLI === "1";
  const list = canli ? accounts.filter(m => !VTK.texnologiya(m)) : accounts;
  for (const x of atilan) log(`hesab videosu: siyahıdan atıldı — ${x}`);
  // Eyni dövrədə təkrar çağırış (yad örtük rədd edəndə seçim təkrarlanır — sosial-video.cjs ortukluSec): hesablar bir də oxunmur
  // (Graph API büdcəsi), hovuz yaddaşdan götürülür; rədd olunan və rədd alan hesabın videoları sırada geri çəkilir.
  const sec0 = Math.floor(now / 1000);
  let pool;
  if (hovuz && hovuz.now === now && hovuz.state === state && hovuz.file === file) {
    pool = sirala(hovuz.pool.filter(c => !state.skip?.[c.id] && !state.hx?.[c.id] && !dayanib(state, c.m.hesab, sec0) && !maraqDayanib(state, c.m.hesab, sec0)), state);
    log(`hesab videosu: namizədlər bu dövrənin yaddaşından — ${pool.length}`);
  } else { pool = await namizedler({ list, state, now, o, env, fetch: f, policy, log, deps }); hovuz = { now, state, file, pool }; }
  pool = require("./video-tekrar.cjs").teklifSira(pool,c=>({tur:"hesab",title:c.metn,muellif:c.m.hesab,movzu:c.m.movzu}),state,now);
  if (!pool.length) { log("hesab videosu: faylı açıq yeni video yoxdur"); return null; }
  const t = Math.floor(now / 1000), yer = path.join(dir, M.FAYL);
  fs.mkdirSync(dir, { recursive: true });
  const at = (c, sebeb) => { fs.rmSync(yer, { force: true }); redd(state, c.id, t); log(`hesab videosu: ötürülür (${sebeb}) — ${c.link}`); };
  const bitis = Date.now() + num(env.HESAB_VAXT_S, VAXT_S) * 1000;
  let sorulan = 0;
  for (const c of pool.slice(0, CEHD)) {
    if (state.skip?.[c.id] || state.hx?.[c.id]) continue;
    if (Date.now() > bitis) { log("hesab videosu: bu dövrənin vaxt büdcəsi bitdi — qalan namizədlər növbəti dövrədə"); break; }
    const tg = c.m.platforma === "telegram";
    const err = await (deps.indir || M.indir)(c.video, yer, f, tg ? "https://t.me/" : "https://www.instagram.com/").catch(e => String(e?.message || e).slice(0, 120));
    if (err) { fs.rmSync(yer, { force: true }); redd(state, c.id, t); log(`hesab videosu: fayl alınmadı (${err}) — ${c.link}`); continue; }
    const p = (deps.olc || olc)(yer);
    // 3 dəqiqə qaydası (M.uzunKlip; 2026-12-07): sonluqla 180 s-ə bütöv sığmayan klip (176 s-dən uzun) Gemini-dən əvvəl ötürülür.
    if (p && M.uzunKlip(p.dur)) { at(c, M.uzunKlip(p.dur)); continue; }
    if (p && (p.dur < MIN_S || p.dur > MAX_S)) { at(c, `video ${Math.round(p.dur)} s (${MIN_S}–${MAX_S} s olmalıdır)`); continue; }
    if (p && p.dur < M.REAL_MIN_S) { at(c, M.qisaKlip(p.dur, M.REAL_MIN_S)); continue; }   // sahib, 2026-12-06: real klip ≥ 20 s
    // Mətn videonun özündən: danışığın yazısı (video-yazi.cjs). Danışıq yoxdursa mənbə paylaşımın izahıdır və o, şərhə yetməlidir.
    const y = env.VIDEO_YAZI === "0" ? null : (deps.yaz || VY.yaz)(yer, { env, log }), yazi = VY.danisiq(y) ? VY.metn(y) : "";
    if (yazi && /söyüş/.test(VQ.yoxla(yazi))) { at(c, "danışıqda söyüş var (orijinal səs gedə bilər)"); continue; }
    if (yazi && (QUMAR.test(yazi) || VK.muxalifetMetn(yazi) || policy({ id: c.id, title: yazi.slice(0, 160), summary: yazi, source: `@${c.m.hesab}`, sourceUrl: c.link, category: "", kind: "hesab" }))) {
      at(c, QUMAR.test(yazi) ? "danışıqda qumar və ya mərc reklamı" : "danışıq xarici mənbə qaydasından keçmir"); continue;
    }
    if (!yazi && c.metn.length < METN_MIN) {
      const niye = `mətn qısadır (${c.metn.length} simvol) — şərhə fakt yoxdur`;
      // Yazı alınmadısa (Whisper qurulmadı) namizəd itmir: bu dövrədə ötürülür, növbəti dövrədə yenidən.
      if (!y && env.VIDEO_YAZI !== "0") { fs.rmSync(yer, { force: true }); log(`hesab videosu: indi ötürülür (danışığın yazısı alınmadı, ${niye}) — ${c.link}`); continue; }
      at(c, `danışıq yoxdur${y ? ` (${y.nitq_s || 0} s nitq, ${y.soz || 0} söz)` : ""}, ${niye}`); continue;
    }
    // Gemini payı: bir çağırışda ən çox GEMINI_CEHD namizəd Gemini-yə gedir (pulsuz yoxlamalardan keçənlər); qalanı növbəti dövrəyə.
    if (sorulan >= GEMINI_CEHD) { fs.rmSync(yer, { force: true }); log(`hesab videosu: bu dövrənin Gemini payı (${GEMINI_CEHD} namizəd) bitdi — qalanlar növbəti dövrədə`); break; }
    sorulan++;
    // HESAB_KADR_BIR=1: kadrlar mətn sorğusuna qoşulur (bir sorğu). Susmaya görə SÖNDÜRÜLÜB: qan qapısına toxunur və real Gemini ilə
    // ayrıca yoxlama ilə müqayisə olunmayıb (29 noyabr gecəsi kvota bitmişdi) — ölçüdən sonra açılacaq. Sönülü halda əvvəlki iki sorğu.
    let jpg = [];
    if (env.HESAB_KADR_BIR === "1") { try { jpg = ((deps.kadrlar || M.kadrlar)(yer) || []).slice(0, M.KADR_SAY); } catch { jpg = []; } }
    // Tam tərcümə: xarici danışığın hissələri (video-yazi.cjs). Danışıq yazılmayıbsa montaj qrup 2-ni (səs qrupu) tərcüməsiz hazırlamır.
    const seqmentler = !VY.idmanVideo(c,c.m) && VY.xariciDanisiq(y, dil(), env) ? VY.seqmentler(y) : [];
    const s = await (deps.metnYaz || metnYaz)({ ...c, yazi, yaziDil: y?.dil || "", kadrlar: jpg, seqmentler, fayl: yer }, { env, fetch: f, policy, log });
    if (s.gec) { fs.rmSync(yer, { force: true }); log(`hesab videosu: indi yazılmır (${s.gec}) — növbəti dövrədə`); return null; }
    if (s.yox) { if (s.maraq) maraqReddi(state, c.m.hesab, now); at(c, s.yox); continue; }
    const bagli = canli && VTK.texnologiya(s);
    if (bagli) { at(c, bagli); continue; }
    maraqSifirla(state, c.m.hesab);
    // Kredit: kadrda və mətndə yoxdur (sahib, 2026-11-29: «heç harda saxlama», VIDEO_MENBE=1 qaytarır); video.json və jurnal üçün qalır.
    const kredit = tg ? `t.me/${c.m.kanal} (Telegram)` : `@${c.m.hesab} (Instagram)`, ist = istiqamet(`${s.title} ${s.text}`);
    const x = { id: c.id, tur: "hesab", kind: "hesab", title: s.title, summary: "", text: s.text, category: "", source: kredit, sourceUrl: c.link,
      publishedAt: new Date(c.at).toISOString(), alts: [],
      esli: { metn: c.metn.slice(0, 600), hesab: c.m.hesab, ...(tg ? { platforma: "telegram", kanal: c.m.kanal } : {}), ...(yazi ? { yazi: yazi.slice(0, 900), yazi_dil: y?.dil || "" } : {}) },
      ssenari: "gemini", metn_menbe: yazi ? "danisiq" : "paylasim", baxis: c.baxis, ...(s.tercume ? { tercume: s.tercume } : {}),
      ...(s.movzu ? { movzu: s.movzu } : {}), ...(s.maraq ? { maraq: s.maraq, ...(s.maraqSebeb ? { maraq_sebeb: s.maraqSebeb } : {}) } : {}), ...(c.m.sahib ? { sahib: true } : {}), ...(ist ? { istiqamet: ist.ad } : {}), ...(s.etiket ? { hashtags: s.etiket } : {}), ...(s.qisa ? { qisa: s.qisa } : {}), muellif: `@${c.m.hesab}`, klip_boyu: KLIP_BOYU,
      menbeVideo: { file: M.FAYL, url: c.video, sehife: c.link, kredit } };
    // Qan qadağası (sahib, 2026-11-27): başqa müəllifin videosunda yoxlama bağlı qapıdır — yoxlanmasa (açar, Gemini, ffmpeg) video getmir.
    // Mətn sorğusu kadrları da yoxlayıbsa (s.kadr.ok) ayrıca sorğu getmir; cavabda kadr sahələri yoxdursa ayrıca yoxlama işləyir.
    const k = s.kadr?.ok ? { ok: true } : await (deps.kadrYoxla || M.kadrYoxla)(x, { dir, env, fetch: f, log, policy });
    if (s.kadr?.ok) log("hesab videosu: kadrlar mətnlə bir sorğuda yoxlandı (qan, çılpaqlıq, azyaşlı)");
    if (!k.ok) {
      if (!k.dayan) { fs.rmSync(yer, { force: true }); M.gecYaz(state, c.id, now, M.GEC_DEQ, k.gec || k.kecdi); log(`hesab videosu: kadrlar yoxlanmadı (${k.gec || k.kecdi}) — yoxlanmamış video getmir, namizəd ${M.GEC_DEQ} dəq sonra yenidən`); return null; }
      at(c, `kadr: ${k.dayan}`); continue;
    }
    VQ.basliqYaz(x, k, log, "hesab videosu");   // ayrıca kadr yoxlaması (sahib, 2026-12-07 — metro/eskalator)
    (state.hs ||= {})[c.m.hesab] = t;
    log(`hesab videosu: @${c.m.hesab}${tg ? ` (Telegram t.me/${c.m.kanal})` : ""} — ${c.baxis} baxış, mətn ${yazi ? `danışıqdan (${y?.dil || "?"}, ${y?.soz || 0} söz)` : "paylaşımdan"}${s.movzu ? `, mövzu ${s.movzu}` : ""}${s.maraq ? `, maraq balı ${s.maraq}/5 (hədd ${maraqMin(env)}${c.m.sahib ? ", sahibin hesabı" : ""})${s.maraqSebeb ? ` — ${s.maraqSebeb}` : ""}` : ""} → ${s.title}`);
    return x;
  }
  log(`hesab videosu: bu dövrədə ${Math.min(pool.length, CEHD)} namizəddən video alınmadı (hovuzda ${pool.length})`);
  return null;
}

module.exports = { FAYL, SEBEKE, QUMAR, MOVZU, MOVZU_YOX, DAXILI, MARAQ_MIN, MARAQ_DAYAN, MARAQ_GUN, MARAQ_QAYDA, maraqMin, maraqOf, maraqReddi, maraqSifirla, maraqDayanib, sonNov, oxunacaq, options, sebekeSondu, saatdaSay, due, hesablar, namized, tgNamized, platformaAdi, suz, bal, sirala, igSehife, yukOf, YUK_HEDD, ortukReddi, ortukSifirla, ORTUK_DAYAN, kadrCavabi, GEMINI_CEHD, namizedler, promptOf, metnYaz, yadDuzelt, hazirla,
  METN_MIN, KLIP_BOYU, MIN_S, MAX_S };
