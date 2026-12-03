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
//    Yeni seçən görür: vəziyyəti son yazan işdən (state.sv) sonra başlamış, uğurla bitmiş, video hazırlamaq qədər uzun (≥ minS) iş var,
//    onun nəticəsi (video-durum fərqi) birləşdirilməyib və o, yeniS saniyədən təzədir → seçmir; xəbər axınının döngüsü az sonra yenə
//    başladır. yeniS-dən köhnə iş artıq gözlənilmir (keşi heç gəlməyəcək): seçim fərqlər və platformanın öz siyahısı ilə davam edir.
"use strict";

const num = (v, d) => (Number.isFinite(Number(v)) && String(v ?? "").trim() !== "" ? Number(v) : d);
const FIRLANMA = { pencereS: 900, max: 10 };
const KOHNE = { yeniS: 1800, minS: 300 };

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

// state: keşdən gələn vəziyyət (sv — onu son yazan seçən; fr — birləşdirilmiş fərqlərin iş nömrələri). runs: iş siyahısı.
function kohneKes(state, runs, now = Date.now(), { yeniS = KOHNE.yeniS, minS = KOHNE.minS, me = "" } = {}) {
  const svT = Number(state?.sv?.t) || 0, fr = state?.fr || {};
  if (!svT) return { kohne: false };
  for (const r of runs || []) {
    if (!r || r.event === "pull_request" || r.status !== "completed" || r.conclusion !== "success" || String(r.id) === String(me)) continue;
    if (String(r.id) === String(state.sv.run) || fr[r.id]) continue;
    const bas = Date.parse(r.run_started_at || r.created_at), son = Date.parse(r.updated_at);
    if (!(bas > svT * 1000) || son - bas < minS * 1000 || now - son > yeniS * 1000) continue;
    return { kohne: true, run: String(r.id), sebeb: `keşdəki vəziyyət köhnədir: iş ${r.id} (${new Date(son).toISOString().slice(11, 16)} UTC bitib) vəziyyəti son yazan işdən (${state.sv.run}) sonra işləyib, nəticəsi bu vəziyyətdə yoxdur` };
  }
  return { kohne: false };
}
// sosial-video.cjs «vaxt»: iş siyahısı (video-durum api, ETag — rolTap-ın eyni sorğusu təkrar sayılmır). Siyahı alınmasa — köhnə deyil.
async function kohneKesYoxla({ state, env = process.env, fetch: f = globalThis.fetch, now = Date.now() } = {}) {
  try {
    const VDR = require("./video-durum.cjs");
    const runs = (await VDR.api(env, f, `/actions/workflows/${VDR.WF}/runs?branch=main&per_page=100`))?.workflow_runs || [];
    return kohneKes(state, runs, now, { yeniS: num(env.VIDEO_KOHNE_S, KOHNE.yeniS), me: env.GITHUB_RUN_ID });
  } catch { return { kohne: false }; }
}

module.exports = { FIRLANMA, KOHNE, firlanma, fbAcar, kohneKes, kohneKesYoxla };
