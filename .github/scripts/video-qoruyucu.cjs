// Video zəncirinin qoruyucuları (2026-12-03 auditi, docs/proses-xeritesi.md boşluq 4). Növbənin özü video-durum.cjs-dədir, seçim
// sosial-video.cjs-də; bu modul onlara üç yoxlama verir (ayrı modul: o fayllara toxunuş minimal qalsın).
//
// 1. Fırlanma (firlanma). 2026-12-02 GitHub insidentində (16:26–19:12) növbənin görünüşü köhnəldi, hər iş seçən oldu və növbəti işi özü
//    başlatdı: 15 dəqiqədə 28-ə qədər video işi (ölçü, 02.12 07:54 – 03.12 07:11: insidentdən kənarda ən çoxu 6). Hər iş runner tutur
//    (eyni anda 20 iş — xəbər işinin növbə dəyişməsini də gecikdirə bilər) və GitHub API-yə sorğu edir. Son FIRLANMA.pencereS saniyədə
//    FIRLANMA.max-dan çox iş yaranıbsa seçən növbəti işi başlatmır; zənciri xəbər axınının döngüsü (3 dəqiqə, gedən iş yoxdursa) bərpa edir.
// 2. Facebook açarı (fbAcar). Açar ölüb (OAuth 190) amma seçim davam edirdi: Gemini sərf olunur, namizəd «getdi» sayılıb itirdi. Seçən
//    seçimdən əvvəl bir Graph sorğusu ilə yoxlayır; açar ölübsə seçmir. Limit (#4, #17, #32, #613) və şəbəkə xətası açarın ölümü deyil.
// 3. Köhnə keş (kohneKes). Seçən vəziyyəti keşdən götürür (sosial-video-<iş>), keşin yaşına baxılmırdı. Seçənin keşi yazılmayıbsa (GitHub
//    insidenti: «Cache save failed») növbəti seçən köhnə vəziyyətlə seçir: arada gedən videoları bilmir (2026-12-02: hava videosu 4+8 dəfə).
//    Sübut müsbətdir (koordinator, 2026-12-03: «fərqi birləşdirilməyib» şərti işləmir — 24 saatda uğurlu ≥5 dəq 119 işdən 82-si fərq
//    artefaktı yükləməmişdi, hər birindən sonra seçim 30 dəqiqə dayanardı): vəziyyəti son yazan işdən (state.sv) sonra başlamış, bitmiş iş
//    var, onun «Seçimi saxla» addımı uğurla işləyib, amma keşi (sosial-video-<iş>-*) YOXDUR — yəni seçən öz vəziyyətini yazmayıb.
//    Ölçü (02.12 08:00 – 03.12 08:00, uzun uğurlu 118 iş): «saxla uğurlu, keş var» 78, «saxla ötürülüb, keş yox» 40 (seçən deyildi),
//    «saxla uğurlu, keş yox» 0 — adi gündə yalnış həyəcan yoxdur. Belə iş tapılarsa seçən seçmir; xəbər axınının döngüsü az sonra yenə
//    başladır. Bitəndən 2 dəqiqə keçməyibsə (keş siyahısı bir an gecikə bilər) və yeniS-dən köhnədirsə (keşi heç gəlməyəcək — seçim
//    fərqlər və platformanın öz siyahısı ilə davam edir) iş sayılmır. Sorğu: namizəd iş başına 2 (addımlar, keş), adətən 0–2 namizəd;
//    «köhnə» hökmündə +2 — keşin niyə olmadığı (kesSebebi: yazılmayıb və ya həddə görə silinib) sətrə yazılır.
"use strict";

const num = (v, d) => (Number.isFinite(Number(v)) && String(v ?? "").trim() !== "" ? Number(v) : d);
const FIRLANMA = { pencereS: 900, max: 10 };
const KOHNE = { yeniS: 1800, gecikmeS: 120, maxNamized: 5 };

// runs: GitHub-un iş siyahısı (workflow_runs). PR işləri sayılmır.
function firlanma(runs, now = Date.now(), { pencereS = FIRLANMA.pencereS, max = FIRLANMA.max } = {}) {
  const say = (runs || []).filter(r => r && r.event !== "pull_request" && now - Date.parse(r.created_at) < pencereS * 1000).length;
  return { say, coxdur: max > 0 && say > max, max, pencereS };
}

// → { hal: "saglam" | "olu" | "limit" | "bilinmir" | "yox", sebeb }. Açar heç vaxt jurnala yazılmır.
const OLU = new Set([190, 102, 463, 467]), LIMIT = new Set([4, 17, 32, 613]);
async function fbAcar(env = process.env, f = globalThis.fetch) {
  if (!env.FB_PAGE_TOKEN) return { hal: "yox", sebeb: "FB_PAGE_TOKEN yoxdur" };
  const ver = env.FB_GRAPH_VERSION || "v27.0";
  try {
    const r = await f(`https://graph.facebook.com/${ver}/me?fields=id&access_token=${encodeURIComponent(env.FB_PAGE_TOKEN)}`, { signal: AbortSignal.timeout(15000) });
    const j = await r.json().catch(() => ({}));
    if (r.ok && j?.id) return { hal: "saglam" };
    const kod = Number(j?.error?.code), mesaj = String(j?.error?.message || `HTTP ${r.status}`).split(env.FB_PAGE_TOKEN).join("***").slice(0, 160);
    if (OLU.has(kod)) return { hal: "olu", sebeb: `Facebook açarı etibarsızdır (OAuth ${kod}: ${mesaj})` };
    if (LIMIT.has(kod)) return { hal: "limit", sebeb: `Meta sorğu həddi (#${kod}) — açar yoxlanmadı` };
    return { hal: "bilinmir", sebeb: `Facebook açarı yoxlanmadı (${mesaj})` };
  } catch (e) { return { hal: "bilinmir", sebeb: `Facebook açarı yoxlanmadı (${String(e?.message || e).slice(0, 120)})` }; }
}

// Namizədlər (testlənir): vəziyyəti son yazan işdən (state.sv) sonra başlamış, bitmiş (istənilən nəticə — seçib sonra qapıda düşən iş də
// vəziyyəti dəyişib), bitəndən gecikmeS keçmiş və yeniS-dən təzə işlər. state.sv yoxdursa (ilk iş) — heç biri.
function kohneNamizedler(state, runs, now = Date.now(), { yeniS = KOHNE.yeniS, gecikmeS = KOHNE.gecikmeS, me = "", max = KOHNE.maxNamized } = {}) {
  const svT = Number(state?.sv?.t) || 0;
  if (!svT) return [];
  return (runs || []).filter(r => {
    if (!r || r.event === "pull_request" || r.status !== "completed" || String(r.id) === String(me) || String(r.id) === String(state.sv.run)) return false;
    const bas = Date.parse(r.run_started_at || r.created_at), son = Date.parse(r.updated_at);
    return bas > svT * 1000 && now - son >= gecikmeS * 1000 && now - son <= yeniS * 1000;
  }).slice(0, max);
}
const videoIsi = jobs => (jobs || []).find(j => /^video\b/.test(String(j?.name || "")));   // video-durum.cjs ilə eyni
// Keşin olmamağının səbəbi (koordinator, 2026-12-03: «keş tükənəndə GitHub keşi silə bilər — yalançı köhnə; səbəbi sətrə yaz, sonra
// ölçək»). Həcm həddi (10 GB) aşılanda GitHub ən az işlənmiş keşləri silir (son toxunuşa görə). Repoda bu iş başlamazdan əvvəl toxunulmuş
// keş hələ yerindədirsə hədd bu işin keşini silməzdi — keş yazılmayıb (saxlama alınmayıb). Belə keş qalmayıbsa — həddə görə silinmiş ola
// bilər (yalançı «köhnə» ehtimalı). Sorğu: 2, yalnız «köhnə» hökmündə. Ölçü (03.12 09:00): 3,4 GB, 1689 keş, ən az işlənmişi 29.11-dən.
const KES_HEDD_GB = 10;
async function kesSebebi(api, r) {
  try {
    const [u, k] = await Promise.all([api("/actions/cache/usage"), api("/actions/caches?sort=last_accessed_at&direction=asc&per_page=1")]);
    const b = Number(u?.active_caches_size_in_bytes);
    const gb = Number.isFinite(b) && u?.active_caches_size_in_bytes != null ? `keş ${(b / 1024 ** 3).toFixed(1).replace(".", ",")} GB / ${KES_HEDD_GB} GB, ${Number(u?.active_caches_count) || 0} keş` : "keş həcmi bilinmir";
    const en = (k?.actions_caches || [])[0], enT = Date.parse(en?.last_accessed_at || ""), bas = Date.parse(r.run_started_at || r.created_at);
    if (enT && bas && enT < bas) return `səbəb: yazılmayıb — ${gb}; bu işdən əvvəl toxunulmuş keş yerindədir (${String(en.key).slice(0, 60)}, ${new Date(enT).toISOString().slice(5, 16).replace("T", " ")} UTC), hədd onu silməzdi`;
    return `səbəb: həddə görə silinmiş ola bilər (yalançı «köhnə» ehtimalı) — ${gb}; bu işdən əvvəl toxunulmuş keş qalmayıb`;
  } catch (e) { return `səbəb: bilinmir — keş həcmi soruşulmadı (${String(e?.message || e).slice(0, 80)})`; }
}
// Bir namizədin hökmü: «Seçimi saxla» uğurlu + keşi yox → köhnə. api: video-durum.cjs api (ETag). Sorğu alınmasa — köhnə deyil.
async function kohneKes(state, runs, { api, now = Date.now(), yeniS, me = "" } = {}) {
  const VDR = require("./video-durum.cjs");
  for (const r of kohneNamizedler(state, runs, now, { yeniS, me })) {
    try {
      const saxla = (videoIsi((await api(`/actions/runs/${r.id}/jobs?per_page=30`))?.jobs)?.steps || []).find(x => x.name === VDR.ADDIM.saxla);
      if (saxla?.conclusion !== "success") continue;
      const kes = await api(`/actions/caches?key=sosial-video-${r.id}-&per_page=5`);
      if ((kes?.actions_caches || []).length || Number(kes?.total_count) > 0) continue;
      const niye = await kesSebebi(api, r);
      return { kohne: true, run: String(r.id), niye, sebeb: `keşdəki vəziyyət köhnədir: iş ${r.id} (${String(r.updated_at).slice(11, 16)} UTC bitib) seçimini saxladı, amma keşi yoxdur (${niye}) — vəziyyəti son yazan iş ${state.sv.run}` };
    } catch { /* sorğu alınmadı: bu namizəd üçün hökm yoxdur */ }
  }
  return { kohne: false };
}
// sosial-video.cjs «vaxt»: iş siyahısı (video-durum api, ETag — rolTap-ın eyni sorğusu təkrar sayılmır). Siyahı alınmasa — köhnə deyil.
async function kohneKesYoxla({ state, env = process.env, fetch: f = globalThis.fetch, now = Date.now() } = {}) {
  try {
    const VDR = require("./video-durum.cjs");
    const runs = (await VDR.api(env, f, `/actions/workflows/${VDR.WF}/runs?branch=main&per_page=100`))?.workflow_runs || [];
    return await kohneKes(state, runs, { api: yol => VDR.api(env, f, yol), now, yeniS: num(env.VIDEO_KOHNE_S, KOHNE.yeniS), me: env.GITHUB_RUN_ID });
  } catch { return { kohne: false }; }
}

module.exports = { FIRLANMA, KOHNE, firlanma, fbAcar, kohneNamizedler, kesSebebi, kohneKes, kohneKesYoxla };
