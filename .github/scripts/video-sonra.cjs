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
async function dispatch({ env = process.env, fetch: f = globalThis.fetch, run, net, gecikme, pt = "", cehd = "", girisler = {} }) {
  const token = env.GH_TOKEN || env.GITHUB_TOKEN || "";
  if (!token) return "GH_TOKEN yoxdur";
  const url = `${env.GITHUB_API_URL || "https://api.github.com"}/repos/${env.GITHUB_REPOSITORY || "8ulduz/8ulduz"}/actions/workflows/${WF}/dispatches`;
  try {
    const r = await f(url, { method: "POST", headers: { accept: "application/vnd.github+json", authorization: `Bearer ${token}`, "content-type": "application/json", "user-agent": "8ulduz-video" },
      body: JSON.stringify({ ref: "main", inputs: { run_id: String(run), ...(env.VIDEO_TESDIQ && String(env.SONRA_RUN) === String(run) ? { tesdiq: env.VIDEO_TESDIQ } : {}), sebeke: net, gecikme_deq: String(gecikme), sonra: "true", ...Object.fromEntries(Object.entries(girisler || {}).filter(([, v]) => v != null && v !== "").map(([k, v]) => [k, String(v)])), ...(pt ? { pt: String(pt) } : {}), ...(cehd ? { cehd: String(cehd) } : {}) } }), signal: AbortSignal.timeout(20000) });
    return r.status === 204 || r.ok ? "" : `GitHub ${r.status}`;
  } catch (e) { return String(e?.message || e).slice(0, 120); }
}
// Planla: sahibin elementi (m.sahib) və ya açıq səbəb (sebeb: "xeta" — audit-sosial f) — növbəyə yaz və video-yeniden-i gecikmə ilə
// dispatch et. gozle — ritmin boşalmasına qalan dəqiqə. → { plan: true, gecikme } | { yox: səbəb }.
// Facebook/Instagram (audit-sosial f — uğursuz şəbəkəyə ikinci cəhd): ritm yoxdur (fbNovbe göndərişin özündədir), pt — ilk paylaşımın
// pəncərə jurnalı açarı, cehd — 1 və ya 2 (2-dən sonra yazılmır), e — xəta; gecikmə FB_IG_DEQ. Hansı xətanın növbəyə düşdüyünü
// (fbNovbe, məhdudiyyət, «dərc olunub, görünmür» xaric) paylas seçir; ikinci cəhdi video-yeniden-in FB/IG işi özü planlayır.
const FB_IG = new Set(["facebook", "instagram"]), NETS = new Set(["youtube", "tiktok", ...FB_IG]), FB_IG_DEQ = 15, FB_IG_CEHD = 2;
async function planla(state, { run, net, m = {}, sebeb = "", gozle, env = process.env, fetch: f, log = console.log, now = Date.now(), hamisi = false, pt = "", cehd = "", e: xeta = "", girisler = {}, maxCehd } = {}) {
  // audit-sosial (f) çağırış forması: girisler { pt, cehd } və maxCehd (FB/IG üçün 2) — pt/cehd ilə eynidir.
  pt = pt || girisler?.pt || ""; cehd = cehd || girisler?.cehd || "";
  if (!acik(env)) return { yox: "VIDEO_SONRA=0" };
  if (!NETS.has(net)) return { yox: `şəbəkə tanınmır: ${net}` };
  const fbig = FB_IG.has(net);
  if (fbig && !(Number(cehd) >= 1)) return { yox: "FB/IG: cehd (1 və ya 2) verilməyib" };
  const fbMax = Math.min(FB_IG_CEHD, Number(maxCehd) || FB_IG_CEHD), max = fbig ? fbMax : Number(maxCehd) || SONRA_CEHD;
  if (fbig && Number(cehd) > fbMax) return { yox: `FB/IG: ${fbMax} cəhddən sonra yazılmır` };
  if (gozle == null) gozle = fbig ? FB_IG_DEQ - PAY_DEQ : 60;
  if (!hamisi && !fbig && !m.sahib && !m.sahibId && !m.sahibBot) return { yox: "sahibin elementi deyil" };   // FB/IG xətası (f) — hər element
  if (!/^\d{5,25}$/.test(String(run || ""))) return { yox: "iş nömrəsi yoxdur" };
  const sec = now / 1000, e = yaz(state, { run, net, id: m.id, title: m.title, sebeb, now });
  if (!fbig && m.pay) e.pay = m.pay;
  if (fbig) Object.assign(e, { pt: String(pt), c: Number(cehd), ...(xeta ? { e: String(xeta).slice(0, 120) } : {}) });
  if (e.gonderildi) return { yox: "artıq göndərilib" };
  if (sec - Number(e.t) > SONRA_SAAT * 3600) { log(`::warning::${net}: sonra göndər — ${e.title || e.id} (iş ${run}) ${SONRA_SAAT} saatdan köhnədir, artefakt silinir; düşür`); return { yox: "köhnədir" }; }
  // FB/IG: daha yüksək cəhd (1 → 2) planlanmış olsa da keçir — ikinci cəhdi birincinin işi özü planlayır; eyni cəhd ikinci dəfə yox.
  const yeniCehd = fbig && Number(cehd) > (Number(e.planC) || 0);
  if (fbig && !yeniCehd) return { yox: `FB/IG: ${cehd}-ci cəhd artıq planlanıb` };
  // video-yeniden-in özü (SONRA_RUN verilib) planlanmış vaxt çatandan sonra ritm yenə tutulubsa özünü yenidən planlaya bilməlidir: əvvəl
  // «artıq planlanıb» (gecikmə + 30 dəq) onu bloklayırdı — tomek525 2128386777404858812 YouTube-a heç vaxt getmədi (iş 48133724143).
  const yeniden = Boolean(env.SONRA_RUN) && sec >= Number(e.planT) + Number(e.gecikme) * 60 - 60;
  if (!fbig && !yeniden && Number(e.planT) > 0 && sec < Number(e.planT) + (Number(e.gecikme) + 30) * 60) return { yox: `artıq planlanıb (${Math.round((Number(e.planT) + Number(e.gecikme) * 60 - sec) / 60)} dəq sonra)` };
  // Sakit itmir (koordinator, 2026-12-03): jurnala «koordinatora» sətri.
  if (Number(e.cehd) >= max) { log(`::warning::${net}: sonra göndər — ${e.title || e.id} (iş ${run}) ${max} dəfə planlandı, ritm boşalmadı; düşür — koordinatora bildirilməlidir`); return { yox: "cəhd bitdi" }; }
  const gecikme = Math.max(0, Math.min(MAX_GECIKME, Math.ceil(num(gozle, 60)) + PAY_DEQ));
  const x = await dispatch({ env, fetch: f, run, net, gecikme, girisler: fbig ? {} : girisler, ...(fbig ? { pt, cehd } : {}) });
  if (x) { log(`::warning::${net}: sonra göndər — dispatch alınmadı (${x}); növbəti dövrədə yenidən`); return { yox: x }; }
  Object.assign(e, { planT: Math.floor(sec), gecikme, cehd: (Number(e.cehd) || 0) + 1, sebeb: String(sebeb || e.sebeb).slice(0, 200), ...(fbig ? { planC: Number(cehd) } : {}) });
  // FB/IG: pt və cehd jurnalda — video-yeniden-i əl ilə işlətmək üçün (meta işi onlarsız işləmir; koordinator, 2026-12-06).
  log(`${net}: sonra göndər — ${e.title || e.id} (iş ${run}) ${gecikme} dəq sonra (video-yeniden, ${e.cehd}-ci plan${fbig ? `, pt ${pt}, cehd ${cehd}` : ""}; səbəb: ${String(sebeb).slice(0, 120)})`);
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

module.exports = { FB_IG, NETS, FB_IG_DEQ, FB_IG_CEHD, SONRA_SAAT, SONRA_CEHD, MAX_GECIKME, PAY_DEQ, WF, acar, acik, yaz, temizle, dispatch, planla, bitdi, isOf };
