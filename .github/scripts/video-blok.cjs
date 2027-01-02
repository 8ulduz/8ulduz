// Nəzarətçinin blokları (paylasim-nezaret.cjs yazır, sosial-video.cjs oxuyur; koordinator, 2026-12-02). Fayl video-dayan budağındadır
// (tarixçəsiz, x-novbe kimi): dayan.json. Repo dəyişənini (Variables) iş axınının açarı yaza bilmir — ona görə budaq.
//
// dayan.json: { v: 1, yenilendi, bloklar: [{ acar, tip, sebeb, bitir, gun?, iz?, soz?, postlar }], gorulen: { <pozuntu açarı>: t } }
//   tip   hava    — həmin Bakı günü (gun) hava videosu getmir; bitir — günün sonu
//         turkiye — həmin Bakı günü Türkiyə videosu getmir
//         iz      — bu hadisə izinə (iz: { ad, b }, sosial-video hadiseIzi) və ya başlığa (soz — söz kökləri) uyğun video 24 saat getmir
//         fasile  — heç bir video getmir (60 dəqiqə). sebeke varsa yalnız o hesabda: AGENTS.md qayda 3, «Bir hesabın məhdudiyyəti
//                   digərlərini saxlamır». Hesabları ayırmayan köhnə sosial-video belə blokda əvvəlki kimi tam gözləyir.
//                   berpa=video-v1 olan hesab fasiləsi yalnız eyni hesabın təkrar yoxlamasından sonra götürülür.
//         tam     — heç bir video getmir; bitir: null — yalnız əl ilə açılır (paylasim-nezaret.yml, ac=true)
//         kino    — kino videosu (video-kino.cjs) bu şəbəkədə (sebeke: facebook, instagram, youtube, tiktok) getmir — hüquq xəbərdarlığı
//                   (koordinator, 2026-12-06); bitir: null — yalnız sahibin qərarı ilə açılır
//   bitir — Unix saniyə; keçmiş bloklar nəzərə alınmır.
// Önizləmə (VIDEO_PAYLAS=0) bloklara baxmır. Fayl oxunmasa (GitHub cavab vermədi) paylaşım bloksuz davam edir, jurnalda xəbərdarlıq qalır.
"use strict";

const BUDAQ = "video-dayan", FAYL = "dayan.json";
const BAKU = 4 * 3600e3;
const bakuGun = ms => new Date(ms + BAKU).toISOString().slice(0, 10);
// Bakı gününün sonu (Unix saniyə).
const bakuGunSonu = ms => (Math.floor((ms + BAKU) / 86400e3) + 1) * 86400 - BAKU / 1000;
const bos = () => ({ v: 1, yenilendi: 0, bloklar: [], gorulen: {} });
function normal(d) {
  const o = d && typeof d === "object" ? d : {};
  return { v: 1, yenilendi: Number(o.yenilendi) || 0, ...(Number(o.qv) ? { qv: Number(o.qv) } : {}), bloklar: Array.isArray(o.bloklar) ? o.bloklar.filter(b => b && b.tip) : [],
    gorulen: o.gorulen && typeof o.gorulen === "object" ? o.gorulen : {} };
}
const aktiv = (d, now = Date.now()) => (d?.bloklar || []).filter(b => b.bitir == null || Number(b.bitir) > now / 1000);
const videoFasilesi = b => b?.tip === "fasile" && b.berpa === "video-v1" && b.sebeke === "instagram" && b.bitir === null;
const basliqAcar = s => String(s || "").normalize("NFC").toLocaleLowerCase("az").replace(/[^\p{L}\p{N}]+/gu, " ").trim();

// Eyni hadisə — video-tekrar.cjs eyniIz (sosial-video hadiseTekrar ilə eyni qayda): ortaq adlar və ya null.
const izEyni = (kohne, yeni) => require("./video-tekrar.cjs").eyniIz(kohne, yeni)?.ortaq || null;
// Başlığın söz kökləri (4+ hərfli sözlərin ilk 5 hərfi) və Jaccard oxşarlığı.
const sozler = s => [...new Set((String(s || "").toLocaleLowerCase("az").match(/[\p{L}\p{N}]{4,}/gu) || []).map(w => w.slice(0, 5)))];
function jaccard(a, b) {
  const A = new Set(a), B = new Set(b);
  if (!A.size || !B.size) return 0;
  let n = 0;
  for (const w of A) if (B.has(w)) n++;
  return n / (A.size + B.size - n);
}

// Ümumi dayanma (tam, fasilə): səbəb və ya "". ayri — çağıran hesab fasilələrini (fasileler) özü tətbiq edir.
function umumiBlok(d, now = Date.now(), ayri = false) {
  const b = aktiv(d, now).find(x => x.tip === "tam") || aktiv(d, now).find(x => x.tip === "fasile" && !(ayri && x.sebeke));
  if (!b) return "";
  const nece = videoFasilesi(b) ? "yenidən yoxlanana qədər" : b.bitir == null ? "əl ilə açılana qədər" : `${Math.max(1, Math.ceil((Number(b.bitir) - now / 1000) / 60))} dəqiqə`;
  return `nəzarətçi paylaşımı dayandırıb (${b.tip === "tam" ? "tam" : "fasilə"}, ${nece}): ${String(b.sebeb || "").slice(0, 200)}`;
}
// Hesabların ayrıca fasilələri → { youtube: bitmə vaxtı (ms) }.
function fasileler(d, now = Date.now()) {
  const out = {};
  for (const b of aktiv(d, now)) if (b.tip === "fasile" && b.sebeke) {
    // Gözləmə vaxtı icazə deyil. Uğurlu yoxlama bloku silənədək bir
    // dəqiqəlik oxuma keşindən uzun fasiləni hər dövrədə yenilə.
    const son = b.bitir == null ? Math.max(now + 120000, (videoFasilesi(b) ? b.yoxlaSonra || 0 : 0)*1000) : Number(b.bitir)*1000;
    if (son > 0) out[b.sebeke] = Math.max(out[b.sebeke] || 0, son);
  }
  return out;
}
// Kino bu şəbəkədə dayandırılıbmı → səbəb və ya "" (video-kino.cjs; paylaşımda hər şəbəkə üçün ayrıca).
function kinoBlok(d, sebeke, now = Date.now()) {
  const b = aktiv(d, now).find(x => x.tip === "kino" && x.sebeke === sebeke);
  return b ? `nəzarətçi: kino ${sebeke}-da dayandırılıb — ${String(b.sebeb || "").slice(0, 160)}` : "";
}
// Bu video bloklanıbmı → səbəb və ya "". x: namizəd (tur, title); o.tr — Türkiyə videosudur; o.iz — hadiseIzi(x); o.basliqJ — başlıq həddi.
function blokSebebi(x, d, now = Date.now(), { tr = false, iz = null, basliqJ = 0.8, ayri = false } = {}) {
  const u = umumiBlok(d, now, ayri);
  if (u) return u;
  if (!x) return "";
  const gun = bakuGun(now);
  for (const b of aktiv(d, now)) {
    if (b.tip === "hava" && x.tur === "hava" && b.gun === gun) return `nəzarətçi: bu gün hava videosu bağlanıb — ${String(b.sebeb || "").slice(0, 160)}`;
    if (b.tip === "turkiye" && tr && x.tur !== "hava" && b.gun === gun) return `nəzarətçi: bu gün Türkiyə videosu bağlanıb — ${String(b.sebeb || "").slice(0, 160)}`;
    if (b.tip !== "iz" || x.tur === "hava") continue;
    if (b.video && (b.video.id?.includes(String(x.id)) || b.video.iz?.some(h => h===x.hash || h===x.temizIz) ||
        b.video.basliq?.includes(basliqAcar(x.title)))) return "nəzarətçi: təkrar video bağlıdır";
    const ortaq = b.iz && iz ? izEyni(b.iz, iz) : null;
    if (ortaq) return `nəzarətçi: bu hadisə 24 saat bağlanıb (ortaq adlar: ${ortaq.slice(0, 5).join(", ")}) — ${String(b.sebeb || "").slice(0, 160)}`;
    if (Array.isArray(b.soz) && b.soz.length && jaccard(sozler(x.title), b.soz) >= basliqJ) return `nəzarətçi: bu başlıq 24 saat bağlanıb — ${String(b.sebeb || "").slice(0, 160)}`;
  }
  return "";
}

// --- GitHub ------------------------------------------------------------------------------------------------------------------------
const apiOf = env => `${env.GITHUB_API_URL || "https://api.github.com"}/repos/${env.GITHUB_REPOSITORY || "8ulduz/8ulduz"}`;
const basliqlar = (env, extra = {}) => ({ "user-agent": "8ulduz-video", accept: "application/vnd.github+json",
  ...((env.GH_TOKEN || env.GITHUB_TOKEN) ? { authorization: `Bearer ${env.GH_TOKEN || env.GITHUB_TOKEN}` } : {}), ...extra });
// → { d, sha } (fayl yoxdursa d boş, sha ""); oxunmasa xəta atır.
async function oxuXam(env = process.env, f = globalThis.fetch, ilk = true) {
  const r = await f(`${apiOf(env)}/contents/${FAYL}?ref=${BUDAQ}`, { headers: basliqlar(env), signal: AbortSignal.timeout(15000) });
  if (r.status === 404 && ilk) {
    // Yalnız ilkin quraşdırmada budaq da yoxdur. Mövcud budaqdakı itmiş
    // faylı sıfırlamaq həm əl bloklarını, həm də pozuntu tarixini itirər.
    const ref = await f(`${apiOf(env)}/git/ref/heads/${BUDAQ}`, { headers: basliqlar(env), signal: AbortSignal.timeout(15000) });
    if (ref.status === 404) return { d: bos(), sha: "" };
  }
  if (!r.ok) throw new Error(`GitHub ${r.status}`);
  const j = await r.json();
  if (typeof j?.content !== "string" || !j.content.trim() || typeof j.sha !== "string" || !j.sha.trim() ||
      (j.encoding && j.encoding !== "base64")) throw new Error("GitHub: dayan.json cavabı natamamdır");
  const d = JSON.parse(Buffer.from(j.content, "base64").toString("utf8"));
  if ((d?.v !== undefined && d.v !== 1) || !Array.isArray(d?.bloklar) || !d.gorulen || typeof d.gorulen !== "object" ||
      Array.isArray(d.gorulen) || Object.values(d.gorulen).some(t => !Number.isFinite(t)) ||
      d.bloklar.some(b => !["hava","turkiye","iz","fasile","tam","kino"].includes(b?.tip) ||
        !(b.bitir === null || Number.isFinite(b.bitir)) ||
        (b.berpa && !(videoFasilesi(b) && Number.isFinite(b.t) && Number.isFinite(b.yoxlaSonra) && /^[0-9a-f]{64}$/.test(b.hesab) &&
          b.gozlenen && !Array.isArray(b.gozlenen) && Object.keys(b.gozlenen).length>=2 && Object.values(b.gozlenen).every(Number.isFinite)))))
    throw new Error("GitHub: dayan.json quruluşu yanlışdır");
  return { d: normal(d), sha: j.sha };
}
// Sosial-video üçün: oxunmasa null (bloksuz davam), jurnala xəbərdarlıq.
async function oxu(env = process.env, { f = globalThis.fetch, log = console.log } = {}) {
  try { return (await oxuXam(env, f, false)).d; }
  catch (e) { log(`::warning::video: nəzarətçinin blokları oxunmadı (${String(e?.message || e).slice(0, 120)})`); return null; }
}
// Bir dəqiqəlik yaddaş (isti işdə seçim 30 s-dən bir təkrarlanır).
let yaddas = null, sira = 0;
async function oxuTez(env = process.env, { f = globalThis.fetch, log = console.log, now = Date.now(), ms = 60000, tekrar = false } = {}) {
  const api = apiOf(env);
  // Uğursuz cavabı bütöv dəqiqə saxlama. Yavaş köhnə cavab sonradan
  // gəlsə, yeni qadağanı nə cari montajdan, nə də keşdən silə bilər.
  const muddet = yaddas?.d ? ms : Math.min(10000,ms);
  if (yaddas?.api === api && now >= yaddas.t && now - yaddas.t < muddet) return yaddas.d;
  const no = ++sira;
  // Qısa şəbəkə xətası hazır Meta konteynerini itirməsin. Yalnız
  // oxunuş təkrarlanır. İcazə, limit və yararsız blok cavabı açılmır.
  const sor = async (u,o) => {
    const get=()=>f(u,{...o,signal:AbortSignal.any([o.signal,AbortSignal.timeout(3500)])});
    let r;
    try { r=await get(); }
    catch(e) {
      if (o.signal.aborted || !(e instanceof TypeError || ["TimeoutError","AbortError"].includes(e?.name))) throw e;
    }
    if (r && (r.ok || r.status!==408 && !(r.status>=500 && r.status<600) || r.headers?.get?.("retry-after"))) return r;
    if (yaddas?.api===api && yaddas.no>no) return r;
    log("v2 durum: nəzarətçi oxunuşu bir dəfə yenilənir");
    return get();
  };
  const d = await oxu(env, { f:tekrar ? sor : f, log });
  if (yaddas?.api === api && yaddas.no > no) return yaddas.d;
  yaddas = { api, t: now, no, d };
  return d;
}
// Yazmaq (nəzarətçi): budaq yoxdursa tarixçəsiz yaranır.
async function yaz(env, d, sha, mesaj, f = globalThis.fetch) {
  const content = Buffer.from(JSON.stringify(d, null, 1) + "\n").toString("base64"), h = basliqlar(env, { "content-type": "application/json" });
  const req = (yol, method, body) => f(`${apiOf(env)}${yol}`, { method, headers: h, body: JSON.stringify(body), signal: AbortSignal.timeout(20000) })
    .then(async r => { if (!r.ok) throw new Error(`GitHub ${r.status} ${yol}: ${(await r.text().catch(() => "")).slice(0, 160)}`); return r.json(); });
  const ref = await f(`${apiOf(env)}/git/ref/heads/${BUDAQ}`, { headers: basliqlar(env), signal: AbortSignal.timeout(15000) });
  if (ref.status === 404) {
    const tree = await req("/git/trees", "POST", { tree: [{ path: FAYL, mode: "100644", type: "blob", content: JSON.stringify(d, null, 1) + "\n" }] });
    const c = await req("/git/commits", "POST", { message: mesaj, tree: tree.sha, parents: [] });
    await req("/git/refs", "POST", { ref: `refs/heads/${BUDAQ}`, sha: c.sha });
    return;
  }
  await req(`/contents/${FAYL}`, "PUT", { message: mesaj, content, branch: BUDAQ, ...(sha ? { sha } : {}) });
}

module.exports = { BUDAQ, FAYL, bakuGun, bakuGunSonu, bos, normal, aktiv, izEyni, sozler, jaccard, umumiBlok, fasileler, blokSebebi, kinoBlok, oxuXam, oxu, oxuTez, yaz, videoFasilesi, basliqAcar,
  _sifirla: () => { yaddas = null; } };
