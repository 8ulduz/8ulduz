"use strict";
// «Sonra göndər» növbəsi (koordinator, 2026-12-03 — sahib: «Növbə ilə bütün hesablarda paylaşılar»). Muş FB və IG-yə getdi, YouTube
// «ritm 96 dəq», TikTok «növbəti 35 dəq sonra» ilə ötürdü — əl ilə göndərilməli oldu. İndi:
//   - YouTube və ya TikTok sahibin elementini ritm/ara/hədd səbəbindən ötürəndə (youtube.cjs, tiktok.cjs post) növbəyə yazır və
//     video-yeniden.yml-i (iş axınının özü, GitHub-da) həmin şəbəkə üçün dispatch edir: gecikme_deq — ritmin boşalmasına qalan vaxt;
//   - video-yeniden «sonra» rejimində ritmi yenə yoxlayır (arada başqa video yer tutmuş ola bilər): tutulubsa özünü yenidən planlayır,
//     boşdursa göndərir və növbədə «göndərildi» yazır;
//   - eyni video ikinci dəfə getmir: şəbəkənin öz siyahısı (posted[id], başlıq, fayl izi, platformanın öz son postları) qalır, növbənin
//     açarı «iş:şəbəkə»dir, planlanmış element vaxtı keçməmiş ikinci dəfə dispatch olunmur.
// Kompüterdən asılı deyil: gözləmə və təkrar planlama GitHub-dadır. Vəziyyət şəbəkənin öz keşindədir (.youtube, .tiktok — state.sg).
// Başqa yollar (audit-sosial (f): uğursuz şəbəkəyə ikinci cəhd) eyni modulu işlədir: planla({ …, sebeb: "xeta" }).
// Söndürmək: VIDEO_SONRA=0.
const SONRA_SAAT = 60;    // video-xeber artefaktı 3 gün saxlanır; 60 saatdan köhnə element düşür
const SONRA_CEHD = 8;     // bir element ən çox 8 dəfə planlanır (ritm hər dəfə başqa video ilə tutulsa — sonra düşür)
const MAX_GECIKME = 240;  // video-yeniden gecikme_deq həddi
const PAY_DEQ = 2;        // ritmin boşalmasından 2 dəq sonra
const WF = "video-yeniden.yml";
const num = (v, d) => (Number.isFinite(Number(v)) && String(v ?? "").trim() !== "" ? Number(v) : d);
const acar = (run, net) => `${run}:${net}`;
const acik = (env = process.env) => env.VIDEO_SONRA !== "0";

// Növbəyə yazır (və ya mövcudu qaytarır). → giriş.
function yaz(state, { run, net, id = "", title = "", sebeb = "", now = Date.now() }) {
  const sg = (state.sg ||= {}), k = acar(run, net);
  if (!sg[k]) sg[k] = { run: String(run), net, id: String(id).slice(0, 80), title: String(title).slice(0, 120), sebeb: String(sebeb).slice(0, 200), t: Math.floor(now / 1000), cehd: 0 };
  return sg[k];
}
// Köhnə girişlər (SONRA_SAAT-dan köhnə, göndərilən — 3 gün) silinir.
function temizle(state, now = Date.now()) {
  const sec = now / 1000;
  for (const [k, e] of Object.entries(state.sg || {})) if (!e || (e.gonderildi ? sec - e.gonderildi > 3 * 86400 : sec - Number(e.t) > SONRA_SAAT * 3600 + 86400)) delete state.sg[k];
}
// Dispatch: video-yeniden (həmin şəbəkə, gecikmə ilə, «sonra» rejimi). → "" və ya xəta.
async function dispatch({ env = process.env, fetch: f = globalThis.fetch, run, net, gecikme }) {
  const token = env.GH_TOKEN || env.GITHUB_TOKEN || "";
  if (!token) return "GH_TOKEN yoxdur";
  const url = `${env.GITHUB_API_URL || "https://api.github.com"}/repos/${env.GITHUB_REPOSITORY || "8ulduz/8ulduz"}/actions/workflows/${WF}/dispatches`;
  try {
    const r = await f(url, { method: "POST", headers: { accept: "application/vnd.github+json", authorization: `Bearer ${token}`, "content-type": "application/json", "user-agent": "8ulduz-video" },
      body: JSON.stringify({ ref: "main", inputs: { run_id: String(run), sebeke: net, gecikme_deq: String(gecikme), sonra: "true" } }), signal: AbortSignal.timeout(20000) });
    return r.status === 204 || r.ok ? "" : `GitHub ${r.status}`;
  } catch (e) { return String(e?.message || e).slice(0, 120); }
}
// Planla: sahibin elementi (m.sahib) və ya açıq səbəb (sebeb: "xeta" — audit-sosial f) — növbəyə yaz və video-yeniden-i gecikmə ilə
// dispatch et. gozle — ritmin boşalmasına qalan dəqiqə. → { plan: true, gecikme } | { yox: səbəb }.
async function planla(state, { run, net, m = {}, sebeb = "", gozle = 60, env = process.env, fetch: f, log = console.log, now = Date.now(), hamisi = false } = {}) {
  if (!acik(env)) return { yox: "VIDEO_SONRA=0" };
  if (!hamisi && !m.sahib) return { yox: "sahibin elementi deyil" };
  if (!/^\d{5,25}$/.test(String(run || ""))) return { yox: "iş nömrəsi yoxdur" };
  const sec = now / 1000, e = yaz(state, { run, net, id: m.id, title: m.title, sebeb, now });
  if (e.gonderildi) return { yox: "artıq göndərilib" };
  if (sec - Number(e.t) > SONRA_SAAT * 3600) { log(`::warning::${net}: sonra göndər — ${e.title || e.id} (iş ${run}) ${SONRA_SAAT} saatdan köhnədir, artefakt silinir; düşür`); return { yox: "köhnədir" }; }
  if (Number(e.planT) > 0 && sec < Number(e.planT) + (Number(e.gecikme) + 30) * 60) return { yox: `artıq planlanıb (${Math.round((Number(e.planT) + Number(e.gecikme) * 60 - sec) / 60)} dəq sonra)` };
  if (Number(e.cehd) >= SONRA_CEHD) { log(`::warning::${net}: sonra göndər — ${e.title || e.id} (iş ${run}) ${SONRA_CEHD} dəfə planlandı, ritm boşalmadı; düşür`); return { yox: "cəhd bitdi" }; }
  const gecikme = Math.max(0, Math.min(MAX_GECIKME, Math.ceil(num(gozle, 60)) + PAY_DEQ));
  const x = await dispatch({ env, fetch: f, run, net, gecikme });
  if (x) { log(`::warning::${net}: sonra göndər — dispatch alınmadı (${x}); növbəti dövrədə yenidən`); return { yox: x }; }
  Object.assign(e, { planT: Math.floor(sec), gecikme, cehd: (Number(e.cehd) || 0) + 1, sebeb: String(sebeb || e.sebeb).slice(0, 200) });
  log(`${net}: sonra göndər — ${e.title || e.id} (iş ${run}) ${gecikme} dəq sonra (video-yeniden, ${e.cehd}-ci plan; səbəb: ${String(sebeb).slice(0, 120)})`);
  return { plan: true, gecikme };
}
// Göndərildi: növbədə qeyd (bir də planlanmır).
function bitdi(state, { run, net, now = Date.now() }) {
  const e = state.sg?.[acar(run, net)];
  if (e) e.gonderildi = Math.floor(now / 1000);
  return e || null;
}
// Hansı işin videosu: video-yeniden-də artefaktın işi (SONRA_RUN — inputs.run_id), adi işdə çağıranın işi (GITHUB_RUN_ID).
const isOf = (env = process.env) => String(env.SONRA_RUN || env.GITHUB_RUN_ID || "");

module.exports = { SONRA_SAAT, SONRA_CEHD, MAX_GECIKME, PAY_DEQ, WF, acar, acik, yaz, temizle, dispatch, planla, bitdi, isOf };
