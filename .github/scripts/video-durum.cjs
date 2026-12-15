// Kor pəncərə yoxdur: video işlərinin növbəsi və vəziyyətin birləşməsi (koordinator, 2026-12-01: «1 dəqiqə hədəfinə qalan ən böyük
// mərhələyə növbəti PR-ı yönəlt»). Ölçü (Bakı 07:11–12:37, 1 dekabr): Azərbaycan hadisəsinin videosu mənbədən Instagram-a median 6,9 dəq,
// bunun 2,4-ü aşkarlamadır; aşkarlamanın əsas səbəbi işlər arasındakı kor pəncərədir — iş namizədi seçəndən sonra montaj və paylaşımla
// məşğuldur (~3 dəq), növbəti iş isə yalnız o bitəndən sonra dispatch olunur və quraşdırılır (~1,5 dəq). Bu vaxt heç bir mənbə oxunmur:
// 270 dəqiqənin 97-si (36%), 19 pəncərə, median 4,6 dəq.
//
// İndi işlər üst-üstə düşür, amma seçimi yalnız biri edir:
//   seçən    — «Xəbər seç» addımındadır (isti iş: 30 s-dən bir mənbələri oxuyur). Başlayanda növbəti işi özü dispatch edir (novbeYarat).
//   gözləyən — seçən varkən başlayan iş: quraşdırılır (ffmpeg, Python, modellər) və seçənin «Seçimi saxla» addımını gözləyir (gozle);
//              o bitən kimi vəziyyəti keşdən təzə oxuyur və özü seçən olur — montaj gedərkən mənbələr artıq oxunur.
//   artıq    — gözləyən artıq varsa (cron, əlavə dispatch): heç nə etmir, ~15 s-də bitir.
// Sıra işin başlama anı ilədir (eyni anda — kiçik nömrə). Növbəni iş axınının özünün addımları göstərir (GitHub API, ETag ilə: dəyişməyən
// cavab sorğu kvotasından yemir). API cavab verməsə iş «artıq» olur — iki seçən heç vaxt olmur (eyni video iki dəfə getməsin).
//
// Vəziyyət (.sosial-video: state.json, Gemini dəftəri, klip izləri) keşdə yalnız seçən tərəfindən yazılır — seçimdən dərhal sonra. Seçimdən
// sonrakı dəyişikliklər (paylaşım, son qapıda saxlanan namizəd, montajın Gemini sorğuları, rədd olunan klipin izi) fərq kimi «video-durum»
// artefaktına gedir (ferq); növbəti seçən onları dəqiqədə bir birləşdirir (birlesdir) və hansını birləşdirdiyini state.fr-də saxlayır.
// Fərq əlavədir: xəritədə yeni/dəyişən açar, siyahıya yeni element, Gemini sayğacına artım — iki işin yazısı bir-birini silmir.
// Söndürmək: VIDEO_NOVBE=0 (Variables) — əvvəlki kimi: bir növbə, vəziyyət işin sonunda keşə.
"use strict";
const fs = require("fs"), path = require("path");
const GS = require("./gemini-say.cjs");

const WF = "sosial-video.yml";
const ADDIM = { sec: "Xəbər seç", saxla: "Seçimi saxla", el: "Əl ilə seçimin bazası" };
const ARTEFAKT = "video-durum";
const FAYL = { state: "state.json", gemini: "gemini.json", iz: "klip-iz.json" };
const num = (v, d) => (Number.isFinite(Number(v)) && String(v ?? "").trim() !== "" ? Number(v) : d);
const wait = ms => new Promise(r => setTimeout(r, ms));
// Növbədə iştirak: yalnız canlı paylaşım işi (PR, önizləmə və söndürülmüş halda yox).
const elIs = (env = process.env) => String(env.VIDEO_XEBER || "").trim() !== "" || !["", "avtomatik"].includes(String(env.VIDEO_TUR || "").trim());
const canli = (env = process.env) => env.VIDEO_NOVBE !== "0" && env.VIDEO_PAYLAS !== "0" && env.EVENT !== "pull_request" && Boolean(env.GITHUB_RUN_ID);

// --- GitHub API (ETag: dəyişməyən cavab — 304, kvotadan yemir) -----------------------------------------------------------------
const etag = new Map();
async function api(env, f, yol, { method = "GET", body, timeoutMs = 20000 } = {}) {
  const base = `${env.GITHUB_API_URL || "https://api.github.com"}/repos/${env.GITHUB_REPOSITORY || "8ulduz/8ulduz"}`;
  const url = /^https?:/.test(yol) ? yol : `${base}${yol}`, token = env.GH_TOKEN || env.GITHUB_TOKEN || "";
  const h = { accept: "application/vnd.github+json", "user-agent": "8ulduz-video", ...(token ? { authorization: `Bearer ${token}` } : {}), ...(body ? { "content-type": "application/json" } : {}) };
  const e = method === "GET" ? etag.get(url) : null;
  if (e) h["if-none-match"] = e.etag;
  const r = await f(url, { method, headers: h, ...(body ? { body: JSON.stringify(body) } : {}), signal: AbortSignal.timeout(timeoutMs) });
  if (r.status === 304 && e) return e.json;
  if (!r.ok) throw new Error(`GitHub API ${r.status} — ${yol.replace(/\?.*/, "")}`);
  if (r.status === 204) return null;
  const j = await r.json(), t = r.headers?.get?.("etag");
  if (method === "GET" && t) etag.set(url, { etag: t, json: j });
  return j;
}
const videoIsi = jobs => (jobs || []).find(j => /^video\b/.test(String(j?.name || "")));

// İşin növbədəki halı: «kecdi» — seçimini saxlayıb və ya bitib; «secir» — seçim addımındadır (və ya seçib, hələ saxlamayıb);
// «erken» — seçimdən əvvəl (quraşdırma, gözləmə).
function halOf(job) {
  if (!job || job.status === "completed") return "kecdi";
  const st = job.steps || [], ad = n => st.find(s => s.name === n);
  const sv = ad(ADDIM.saxla), sc = ad(ADDIM.sec);
  if (sv?.status === "completed") return "kecdi";
  // Əl ilə iş (rol «el») növbəyə qoşulmur: başqa işin gözləməsinə və «artıq» qərarına təsir etmir.
  if (ad(ADDIM.el)?.conclusion === "success") return "kecdi";
  if (sc && (sc.status === "in_progress" || sc.status === "completed")) return "secir";
  return "erken";
}
// isler: [{ run, bas (işin başlama anı, ms), hal }]. Məndən əvvəl başlayan (eyni anda — kiçik nömrə) gözləyən/quraşdırılan iş və ya halı
// bilinməyən iş varsa mən artığam; seçən varsa gözləyirəm; yoxsa seçirəm.
const NOVB_MS = 10000, SEC_MS = 60000, ILISIB_MS = 12000;
// Seçim 60 s-dən uzundursa yeni iş ona gözləmir. Addımın divarı 12 s-dir: ondan uzun «Xəbər seç» ləğv olunur.
function kohnedir(x, now = Date.now()) {
  // Quraşdırma dəqiqələrlə çəkə bilər. Addımın başlama vaxtı görünməyəndə
  // işin yaşına görə gedən seçəni köhnə saymaq iki paralel seçimə yol açır.
  if (x.hal === "secir") return Number(x.secBas) > 1e11 && now - Number(x.secBas) > SEC_MS;
  if (x.hal === "erken") return Number(x.bas) > 1e11 && now - Number(x.bas) > NOVB_MS;
  return false;
}
function qerar(isler, me, menBas = Infinity, now = Date.now()) {
  const evvel = x => x.bas < menBas || (x.bas === menBas && Number(x.run) < Number(me));
  const diger = isler.filter(x => String(x.run) !== String(me) && !kohnedir(x, now));
  const kohne = isler.filter(x => String(x.run) !== String(me) && kohnedir(x, now));
  const bilinmir = diger.find(x => x.hal === "bilinmir" && evvel(x));
  if (bilinmir) return { rol: "artiq", run: bilinmir.run, kohne, sebeb: `iş ${bilinmir.run} gedir, halı bilinmir` };
  const erken = diger.find(x => x.hal === "erken" && evvel(x));
  if (erken) return { rol: "gozle", run: erken.run, kohne, sebeb: `iş ${erken.run} növbədədir (seçimə hazırlaşır) — ən çox 10 s` };
  const secen = diger.find(x => x.hal === "secir");
  if (secen) return { rol: "gozle", run: secen.run, kohne, sebeb: `iş ${secen.run} seçir` };
  return { rol: "sec", run: kohne[0]?.run || null, kohne, sebeb: kohne.length ? `köhnə iş ${kohne.map(x => x.run).join(",")} həddi keçib — bu iş seçir` : "növbədə başqa iş yoxdur" };
}
// Növbənin görünüşü (2026-12-02, 16:35–18:30 UTC; GitHub-un Actions insidenti 16:26–19:12, «axtarış köhnə ola bilər»): süzgəcli siyahı
// (runs?status=in_progress) gedən seçəni göstərmədi — 16:34:59-dan «Xəbər seç»-də olan iş 46924687021 16:35:18-də başlayan 46926820083-ə
// görünmədi, o da seçən oldu; sonra hər yeni iş belə. 20:45-də (hava pəncərəsi) 8 paralel seçən hava videosu hazırladı: Facebook-a 4,
// Instagram-a 8 dəfə getdi; hər seçən növbəti işi də özü başlatdığından ~80 iş yarandı. İndi: süzgəcsiz siyahı (işin statusu cavabdadır),
// bu işin özü siyahıda görünməlidir — görünmürsə görünüş köhnədir, iş seçmir; video işi tapılmayan gedən iş «bilinmir» sayılır (sakit ötürülmür).
const ACIQ = new Set(["queued", "in_progress", "waiting", "requested", "pending"]);
async function isler(env, f) {
  const me = String(env.GITHUB_RUN_ID || "");
  const runs = (await api(env, f, `/actions/workflows/${WF}/runs?branch=main&per_page=100`))?.workflow_runs || [];
  const out = [];
  let gorundu = false;
  for (const r of runs) {
    if (r.event === "pull_request" || !ACIQ.has(String(r.status || ""))) continue;
    if (String(r.id) === me) gorundu = true;
    if (r.status !== "in_progress") continue;   // növbədə gözləyir (runner yoxdur): başlayanda özü növbəyə baxacaq
    const j = videoIsi((await api(env, f, `/actions/runs/${r.id}/jobs?per_page=30`))?.jobs);
    const sc = (j?.steps || []).find(s => s.name === ADDIM.sec);
    const secBas = sc?.started_at ? Date.parse(sc.started_at) : 0;
    if (j?.started_at) out.push({ run: String(r.id), bas: Date.parse(j.started_at), hal: halOf(j), secBas });
    else if (!j || j.status !== "completed") out.push({ run: String(r.id), bas: Date.parse(r.run_started_at || r.created_at) || 0, hal: "bilinmir", secBas: 0 });
  }
  return { list: out, gorundu };
}
const KOHNE = "növbənin görünüşü köhnədir (bu iş GitHub-un siyahısında gedən iş kimi görünmür)";
async function novbeHali({ env = process.env, fetch: f = globalThis.fetch, now = Date.now() } = {}) {
  const me = String(env.GITHUB_RUN_ID), { list, gorundu } = await isler(env, f), men = list.find(x => x.run === me);
  if (!gorundu) throw new Error(KOHNE);
  const t = typeof now === "function" ? now() : now;
  return { ...qerar(list, me, men ? men.bas : Infinity, t), isler: list };
}
// Seçənin təsdiqi (sosial-video.cjs sec — isti işin hər yoxlamasından əvvəl): bu iş görünür və məndən əvvəl başlayıb seçən (və ya halı
// bilinməyən) başqa iş yoxdur. → { ok } | { ok: false, dayan, sebeb }. dayan: ziddiyyət ardıcıl iki yoxlamada (API-nin bir anlıq gecikməsi
// legitim seçəni dayandırmasın) — iş heç nə seçmədən çıxır. Yoxlanmadısa (API, köhnə görünüş) bu yoxlamada seçim yoxdur, iş davam edir.
let ziddiyyet = 0;
async function tesdiq({ env = process.env, fetch: f = globalThis.fetch } = {}) {
  if (!canli(env) || elIs(env)) return { ok: true };
  let h;
  try { h = await isler(env, f); } catch (e) { return { ok: false, dayan: false, sebeb: `növbə yoxlanmadı (${String(e?.message || e).slice(0, 120)})` }; }
  if (!h.gorundu) return { ok: false, dayan: false, sebeb: KOHNE };
  const me = String(env.GITHUB_RUN_ID), men = h.list.find(x => x.run === me), menBas = men ? men.bas : Infinity;
  const evvel = x => x.bas < menBas || (x.bas === menBas && Number(x.run) < Number(me));
  const kohneSec = h.list.filter(x => x.run !== me && x.hal === "secir" && kohnedir(x));
  for (const r of kohneSec) {
    const secT = Number(r.secBas) > 1e11 ? r.secBas : Number(r.bas);
    if (secT > 1e11 && Date.now() - secT > ILISIB_MS) await legv(env, f, r.run, console.log);
  }
  const diger = h.list.find(x => x.run !== me && (x.hal === "secir" || x.hal === "bilinmir") && evvel(x) && !kohnedir(x));
  if (!diger) { ziddiyyet = 0; return { ok: true }; }
  ziddiyyet++;
  return { ok: false, dayan: ziddiyyet >= 2, sebeb: `iş ${diger.run} də ${diger.hal === "secir" ? "seçir" : "gedir (halı bilinmir)"} və məndən əvvəl başlayıb` };
}
// «Vaxtdır?» addımı: { rol, sebeb }. Növbədə iştirak etməyən iş (PR, önizləmə, VIDEO_NOVBE=0) — həmişə «sec».
async function rolTap({ env = process.env, fetch: f = globalThis.fetch, log = console.log, gozleMs = 5000 } = {}) {
  if (!canli(env)) return { rol: "sec", sebeb: "növbəsiz iş" };
  // Əl ilə iş (VIDEO_XEBER və ya VIDEO_TUR; 2026-12-01: gündüz gözləyən iş həmişə olduğu üçün əl ilə iş «artıq» sayılıb heç nə etmirdi):
  // növbəyə qoşulmur, gözləmir, keşə yazmır — öz seçimini və paylaşımını fərq artefaktı ilə verir (növbəti seçən birləşdirir).
  if (elIs(env)) return { rol: "el", sebeb: "əl ilə seçim" };
  let son = "";
  for (let i = 0; i < 3; i++) {
    try { return await novbeHali({ env, fetch: f }); } catch (e) { son = String(e?.message || e); if (i < 2) await wait(gozleMs); }
  }
  log(`::warning::video: növbə yoxlanmadı (${son}) — iş heç nə etmir (iki iş eyni anda seçməsin)`);
  return { rol: "artiq", sebeb: `növbə yoxlanmadı: ${son}` };
}
// Gözləyən: seçən işin «Seçimi saxla» addımı bitənə qədər. Ucuz yoxlama — yalnız seçənin addımları (ETag), VIDEO_NOVBE_ADDIM_S (5) s-dən
// bir; dəyişəndə və VIDEO_NOVBE_TAM_S (300) s-dən bir bütün növbə. → { ok, s, sebeb }.
async function legv(env, f, run, log) {
  if (!run) return;
  try {
    await api(env, f, `/actions/runs/${run}/cancel`, { method: "POST" });
    log(`video: növbə — köhnə iş ${run} dayandırıldı (seçim 12 saniyədən uzundur)`);
  } catch (e) { log(`::warning::video: köhnə iş ${run} dayandırılmadı (${String(e?.message || e).slice(0, 80)})`); }
}
async function gozle({ env = process.env, fetch: f = globalThis.fetch, log = console.log, now = Date.now, yat = wait } = {}) {
  const bas = now(), addim = Math.max(1, num(env.VIDEO_NOVBE_ADDIM_S, 5)) * 1000, tam = num(env.VIDEO_NOVBE_TAM_S, 300) * 1000, maxS = num(env.VIDEO_NOVBE_GOZLE_S, 10);
  const s = () => Math.round((now() - bas) / 1000);
  let h = null, sonTam = 0, xeta = 0, secen = "";
  for (;;) {
    try {
      if (!h || now() - sonTam >= tam) { h = await novbeHali({ env, fetch: f, now: now() }); sonTam = now(); }
      else {
        const hal = halOf(videoIsi((await api(env, f, `/actions/runs/${h.run}/jobs?per_page=30`))?.jobs));
        if (hal !== "secir") { h = await novbeHali({ env, fetch: f, now: now() }); sonTam = now(); }
      }
      xeta = 0;
    } catch (e) { if (++xeta === 1) log(`video: növbə — sorğu alınmadı (${String(e?.message || e)}), gözləyirəm`); }
    if (h?.rol === "gozle") secen = String(h.run);
    if (h?.rol === "sec") return { ok: true, s: s(), sebeb: h.sebeb, secen };
    if (h?.rol === "artiq") return { ok: false, s: s(), sebeb: h.sebeb };
    if (s() > maxS) {
      if (secen && h?.kohne?.some(x => String(x.run) === String(secen))) await legv(env, f, secen, log);
      return { ok: true, s: s(), sebeb: `seçən iş ${secen || h?.run || "?"} ${maxS} s-də seçimini bitirmədi — bu iş seçir`, secen };
    }
    await yat(addim);
  }
}
// Seçən işin seçim addımı dayandırılıb/düşübsə → "cancelled" | "failure", yoxsa "" (sorğu alınmasa da ""): belə iş paylaşmır — «Paylaş»
// seçimin uğurundan asılıdır (sosial-video.yml), «Seçimi saxla» isə yaddaşdakı vəziyyəti yox, əvvəlki faylı saxlayır.
async function secenDusdu({ env = process.env, fetch: f = globalThis.fetch, secen } = {}) {
  try {
    const sc = (videoIsi((await api(env, f, `/actions/runs/${secen}/jobs?per_page=30`, { timeoutMs: 2000 }))?.jobs)?.steps || []).find(s => s.name === ADDIM.sec);
    return sc?.status === "completed" && (sc.conclusion === "cancelled" || sc.conclusion === "failure") ? sc.conclusion : "";
  } catch { return ""; }
}
// Seçən iş başlayanda növbəti işi özü dispatch edir: o, montaj gedərkən quraşdırılıb gözləyəcək. Gedən daha yeni iş varsa — yox.
async function novbeYarat({ env = process.env, fetch: f = globalThis.fetch, log = console.log, yat = wait } = {}) {
  if (!canli(env) || env.VIDEO_NOVBE_YARAT === "0") return false;
  try {
    const me = Number(env.GITHUB_RUN_ID);
    // Süzgəcsiz siyahı və bu işin özü siyahıda (isler-ə bax): 2026-12-02-də köhnə görünüş hər paralel seçənə «yeni iş yoxdur» dedi — fırtına.
    // Şəbəkə kəsiləndə yalnız siyahını təzələ. Dispatch cavabı itərsə ikinci iş yaratma.
    let runs;
    for (let i = 0; i < 2; i++) {
      try {
        runs = (await api(env, f, `/actions/workflows/${WF}/runs?branch=main&per_page=100`))?.workflow_runs;
        if (!Array.isArray(runs)) throw new Error("iş siyahısı natamamdır");
        break;
      } catch (e) {
        if (i || /GitHub API 4\d\d/.test(String(e))) throw e;
        await yat(1000);
      }
    }
    if (!runs.some(r => Number(r.id) === me && ACIQ.has(String(r.status || "")))) { log(`video: növbə — ${KOHNE}; növbəti iş başladılmır`); return false; }
    if (runs.some(r => Number(r.id) > me && ACIQ.has(String(r.status || "")) && r.event !== "pull_request")) { log("video: növbə — növbəti iş artıq var"); return false; }
    // Fırlanma (video-qoruyucu.cjs; 2026-12-02 insidenti: 15 dəqiqədə 28 iş): çox iş yaranıbsa zənciri xəbər axınının döngüsü bərpa edir.
    const fr = require("./video-qoruyucu.cjs").firlanma(runs, Date.now(), { max: num(env.VIDEO_FIRLANMA, require("./video-qoruyucu.cjs").FIRLANMA.max) });
    if (fr.coxdur) { log(`::warning::video: növbə — son ${fr.pencereS / 60} dəqiqədə ${fr.say} video işi yaranıb (hədd ${fr.max}): fırlanma, növbəti iş başladılmır — xəbər axınının döngüsü yoxlayacaq`); return false; }
    await api(env, f, `/actions/workflows/${WF}/dispatches`, { method: "POST", body: { ref: "main" } });
    log("video: növbə — növbəti iş başladıldı (quraşdırılıb bu işin seçimini gözləyəcək)");
    return true;
  } catch (e) { log(`::warning::video: növbəti iş başladılmadı (${String(e?.message || e)}) — xəbər axınının döngüsü başladacaq`); return false; }
}

// --- Fərq: əlavə əməliyyatlar ------------------------------------------------------------------------------------------------
const obyekt = x => x && typeof x === "object" && !Array.isArray(x);
// a → b: [{ p: yol, v: dəyər } | { p: yol, a: [yeni elementlər] }]. Silinən açar fərqə düşmür (köhnələri hər iş özü təmizləyir).
function ferqOps(a, b, p = [], out = []) {
  if (obyekt(a) && obyekt(b)) {
    for (const k of Object.keys(b)) {
      if (!(k in a)) out.push({ p: [...p, k], v: b[k] });
      else ferqOps(a[k], b[k], [...p, k], out);
    }
    return out;
  }
  if (Array.isArray(a) && Array.isArray(b)) {
    const var_ = new Set(a.map(x => JSON.stringify(x))), yeni = b.filter(x => !var_.has(JSON.stringify(x)));
    if (yeni.length) out.push({ p, a: yeni });
    return out;
  }
  if (JSON.stringify(a) !== JSON.stringify(b)) out.push({ p, v: b });
  return out;
}
// Əməliyyatları tətbiq edir → yeni kök (kök siyahıdırsa yeni siyahı, obyektdirsə həmin obyekt).
function tetbiq(kok, ops) {
  for (const op of ops || []) {
    if (!Array.isArray(op?.p)) continue;
    if (!op.p.length) {
      if (op.a) { const l = Array.isArray(kok) ? kok : [], var_ = new Set(l.map(x => JSON.stringify(x))); kok = [...l, ...op.a.filter(x => !var_.has(JSON.stringify(x)))]; }
      else kok = op.v;
      continue;
    }
    if (!obyekt(kok)) kok = {};
    let o = kok;
    for (const k of op.p.slice(0, -1)) { if (!obyekt(o[k])) o[k] = {}; o = o[k]; }
    const k = op.p.at(-1);
    if (op.a) { const l = Array.isArray(o[k]) ? o[k] : [], var_ = new Set(l.map(x => JSON.stringify(x))); o[k] = [...l, ...op.a.filter(x => !var_.has(JSON.stringify(x)))]; }
    else o[k] = op.v;
  }
  return kok;
}
const oxu = f => { try { return JSON.parse(fs.readFileSync(f, "utf8")); } catch { return null; } };
// İki qovluğun (seçimin nüsxəsi → işin sonu) fərqi. fr (birləşdirilən fərqlər) və sn (seçim növbəsi) seçənindir — fərqə düşmür.
function ferq(evvelDir, sonraDir, { run = "", t = Math.floor(Date.now() / 1000) } = {}) {
  const st0 = oxu(path.join(evvelDir, FAYL.state)) || {}, st1 = oxu(path.join(sonraDir, FAYL.state)) || {};
  // sv (vəziyyəti yazan seçən) və xi (isti X hesablarının oxunması) seçənindir: əl ilə işin fərqi onları dəyişməməlidir (gözləyən iş sv ilə yoxlayır).
  const state = ferqOps(st0, st1).filter(op => !["fr", "sn", "sv", "xi"].includes(op.p[0]));
  const gemini = GS.ferqOf(oxu(path.join(evvelDir, FAYL.gemini)), oxu(path.join(sonraDir, FAYL.gemini)));
  const iz = ferqOps(oxu(path.join(evvelDir, FAYL.iz)) || [], oxu(path.join(sonraDir, FAYL.iz)) || []);
  return { v: 1, run: String(run), t, state, gemini, iz };
}
const bosdur = d => !d || (!d.state?.length && !d.gemini && !d.iz?.length);
// Başqa iş axınının dəftəri (X yazıçısı, son dəqiqə) → yalnız Gemini fərqi olan «video-durum» fərqi; sorğu və limit yoxdursa null.
const defterFerq = (defter, { run = "", t = Math.floor(Date.now() / 1000) } = {}) => {
  const gemini = GS.ferqOf(null, defter);
  return gemini ? { v: 1, run: String(run), t, state: [], gemini, iz: [] } : null;
};

// --- Artefaktdan birləşdirmə -------------------------------------------------------------------------------------------------
// Zip-dən bir fayl (artefakt kiçikdir: bütövlükdə yüklənir; mərkəzi kataloqdan oxunur — yerli başlıqda ölçü olmaya bilər).
const { zipFayl, yukle } = require("./video-paket-oxu.cjs");
// Klip izlərinin birləşməsi (audit-sosial, 2026-12-01): açar — klipin izi (vaxtsız və səbəbsiz qeyd), təzə vaxtlı qalır; IZ_GUN-dan köhnə
// birləşmədən sonra atılır, siyahı IZ_MAX ilə kəsilir. Fayl üstələnmir — iki işdən birinin rədd izi o birininkini silmir.
function izBirlesdir(list, yeni, now = Date.now()) {
  const VO = require("./video-ortuk.cjs"), gun = Number(VO.IZ_GUN) || 2, max = Number(VO.IZ_MAX) || 300;
  const acar = x => JSON.stringify(Object.fromEntries(Object.entries(x || {}).filter(([k]) => k !== "t" && k !== "s").sort(([a], [b]) => (a < b ? -1 : 1))));
  const m = new Map();
  for (const x of [...(Array.isArray(list) ? list : []), ...(Array.isArray(yeni) ? yeni : [])]) {
    if (!x || typeof x !== "object") continue;
    const k = acar(x), o = m.get(k);
    if (!o || Number(x.t) > Number(o.t)) m.set(k, x);
  }
  return [...m.values()].filter(x => now / 1000 - Number(x.t) < gun * 86400).sort((a, b) => Number(a.t) - Number(b.t)).slice(-max);
}
// Bir fərqi tətbiq edir: state (yaddaşdakı obyekt), Gemini dəftəri (sayğaclar toplanır), klip izləri (fayl).
function birFerq(d, { state, env = process.env, now = Date.now() } = {}) {
  if (state && d.state?.length) {
    // FB/IG nəticələri fərqli işlərdən və istənilən ardıcıllıqla gələ bilər.
    // Təsdiqlənmiş paylaşımı əvvəl başlayan işin gecikmiş cavabı geri açmır.
    const evvel = new Map();
    for (const { p } of d.state) if (p?.[0] === "sq" && p[1] && state.sq?.[p[1]]?.s) {
      evvel.set(p[1], { ...state.sq[p[1]] });
    }
    // Köhnə işin gecikmiş p=0 fərqi yeni montajın işarəsini silməsin.
    // Dərc təsdiqi isə həmişə üstün tutulur.
    const tesdiq = new Set(d.state.filter(({p,v}) => p[0] === "sq" &&
      (p.length === 2 ? v?.s : p[2] === "s" && v)).map(({p}) => p[1]));
    tetbiq(state, d.state.filter(({p}) => {
      if (p[0] !== "sq" || !p[1] || !d.run || tesdiq.has(p[1])) return true;
      const live = state.sq?.[p[1]];
      return !(live?.run && Number(live.run) > Number(d.run));
    }));
    for (const [id, old] of evvel) {
      const e = state.sq[id];
      const nets = [...new Set([old.nets, e.nets].filter(Boolean).flatMap(n => n.split("+")))];
      state.sq[id] = { ...old, s: 1, p: 0, ...(nets.length ? { nets: nets.join("+") } : {}) };
    }
  }
  if (d.gemini) GS.ferqTetbiq(d.gemini, { env, now });
  if (d.iz?.length && env.VIDEO_IZ_FAYL) {
    const yeni = d.iz.flatMap(op => (Array.isArray(op?.p) && !op.p.length && Array.isArray(op.a) ? op.a : []));
    try { fs.mkdirSync(path.dirname(env.VIDEO_IZ_FAYL), { recursive: true }); fs.writeFileSync(env.VIDEO_IZ_FAYL, JSON.stringify(izBirlesdir(oxu(env.VIDEO_IZ_FAYL) || [], yeni, now))); } catch {}
  }
}
// Başqa işlərin fərqlərini birləşdirir (seçən: «Vaxtdır?» və seçim dövrəsi). VIDEO_DURUM_S (60) s-dən bir; ilk çağırış həmişə. → say.
let sonBir = 0;
async function birlesdir({ state, env = process.env, fetch: f = globalThis.fetch, log = console.log, now = Date.now(), ilk = false } = {}) {
  if (!canli(env) || !state) return 0;
  if (!ilk && now - sonBir < num(env.VIDEO_DURUM_S, 60) * 1000) return 0;
  sonBir = now;
  let say = 0;
  try {
    const me = String(env.GITHUB_RUN_ID), fr = (state.fr ||= {});
    // Səhifələrlə (2026-12-03 auditi, boşluq 4): əvvəl yalnız son 30 artefakt oxunurdu. Video, X yazıçısı (20 dəqiqədən bir) və son dəqiqə
    // eyni adla yazır — gecə seçən olmayanda 30-dan çox birləşdirilməmiş fərq yığılır, köhnələri heç oxunmurdu (gedən video unudulurdu).
    // Siyahı yenidən köhnəyədir: səhifələr artıq birləşdirilmiş fərqə (fr) və ya 2 gündən köhnəyə çatanda dayanır, ən çoxu 5. Adi halda
    // (seçən dəqiqədə bir birləşdirir) bu bir sorğudur, dəyişməyibsə ETag ilə pulsuz; yalnız uzun boşluqdan sonra bir neçə səhifə.
    const hamisi = [];
    for (let s = 1; s <= 5; s++) {
      const page = (await api(env, f, `/actions/artifacts?name=${ARTEFAKT}&per_page=100${s > 1 ? `&page=${s}` : ""}`))?.artifacts || [];
      hamisi.push(...page);
      if (page.length < 100 || page.some(a => fr[a.workflow_run?.id] || now - Date.parse(a.created_at) >= 2 * 86400e3)) break;
    }
    const list = hamisi
      .filter(a => !a.expired && a.workflow_run?.id && String(a.workflow_run.id) !== me && !fr[a.workflow_run.id] && now - Date.parse(a.created_at) < 2 * 86400e3)
      .sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at));
    for (const a of list) {
      try {
        const d = JSON.parse(zipFayl(await yukle(env, f, a.archive_download_url), "ferq.json") || "null");
        if (!d || !Array.isArray(d.state) || (d.run && String(d.run) !== String(a.workflow_run.id))) throw new Error("vəziyyət fərqi yoxdur və ya başqa işə aiddir");
        birFerq(d, { state, env, now });
        fr[a.workflow_run.id] = Math.floor(now / 1000);
        say++;
      } catch (e) { log(`video: iş ${a.workflow_run.id}-in vəziyyət fərqi oxunmadı (${String(e?.message || e)}) — növbəti dəfə`); }
    }
    if (say) log(`video: növbə — ${say} işin paylaşım nəticəsi birləşdirildi`);
  } catch (e) { log(`video: vəziyyət fərqləri oxunmadı (${String(e?.message || e)})`); }
  return say;
}

module.exports = { WF, ADDIM, ARTEFAKT, FAYL, canli, elIs, api, halOf, qerar, isler, novbeHali, tesdiq, rolTap, gozle, secenDusdu, novbeYarat, ferqOps, tetbiq, ferq, bosdur, defterFerq, zipFayl, izBirlesdir, birFerq, birlesdir, _sifirla: () => { etag.clear(); sonBir = 0; ziddiyyet = 0; } };

async function main() {
  const [cmd, a1, a2, a3] = process.argv.slice(2);
  const output = (k, v) => { if (process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT, `${k}=${v}\n`); };
  if (cmd === "gozle") {
    console.log("video: növbə — seçən işin seçimini gözləyirəm (quraşdırma bitib; o saxlayan kimi mənbələri bu iş oxuyur)");
    const r = await gozle();
    console.log(`video: növbə — ${r.ok ? `seçən iş seçimini saxladı, ${r.s} s gözlədim — indi bu iş seçir` : `${r.sebeb}; bu iş heç nə etmir`}`);
    output("ok", r.ok ? "var" : "yox");   // rəqəm yox: Actions boş çıxışı (ötürülən addım) '0'-a bərabər sayır
    // secen: «Xəbər seç»-in VIDEO_SECEN-i — keşdəki vəziyyət gözlənən seçənin olmalıdır (2026-12-02-dək bu iki çıxış şərhin içində qalmışdı).
    output("s", String(r.s)); output("secen", r.secen || "");
    return;
  }
  if (cmd === "ferq") {
    if (!fs.existsSync(path.join(a1, FAYL.state))) { console.log("::warning::video: vəziyyət fərqi — seçimin nüsxəsi yoxdur, fərq yazılmır"); output("var", "0"); return; }
    const d = ferq(a1, a2, { run: process.env.GITHUB_RUN_ID || "" });
    fs.mkdirSync(path.dirname(path.resolve(a3)), { recursive: true });
    fs.writeFileSync(a3, JSON.stringify(d));
    console.log(`video: vəziyyət fərqi — state ${d.state.length}, Gemini ${d.gemini ? Object.values(d.gemini.m || {}).reduce((x, y) => x + y, 0) : 0} sorğu, klip izi ${d.iz.reduce((n, op) => n + (op.a?.length || 0), 0)}`);
    output("var", bosdur(d) ? "0" : "1");
    return;
  }
  if (cmd === "defter-ferq") {
    // Başqa iş axınının Gemini sorğuları (koordinator, 2026-12-03: X yazıçısı və son dəqiqə dəftərə düşmürdü — dəftər real sərfdən
    // ~160 az göstərirdi): onların dəftəri (gemini-say formatı, boş başlanğıc) «video-durum» fərqi olur; növbəti video seçən onu
    // birləşdirir (birlesdir — sayğaclar toplanır, limiti bitən model «bitib» ilə). Video keşinə yazılmır: seçənin vəziyyətini üstələməsin.
    // Baza (üçüncü arqument; 2026-12-03 auditi, boşluq 7): iş dəftəri canlı dəftərin nüsxəsi ilə başladıbsa (pay qapısı ortaq sərfi görsün
    // — video-arxiv, ses-lugat, X yazıçısı), fərq yalnız bu işin artımıdır: canlı sayğaclar ikinci dəfə toplanmır.
    const baza = a3 ? oxu(a3) : null;
    const d = baza ? (g => (g ? { v: 1, run: String(process.env.GITHUB_RUN_ID || ""), t: Math.floor(Date.now() / 1000), state: [], gemini: g, iz: [] } : null))(GS.ferqOf(baza, oxu(a1)))
      : defterFerq(oxu(a1), { run: process.env.GITHUB_RUN_ID || "" });
    if (!d) { console.log("gemini: bu işdə dəftərə düşən sorğu yoxdur — fərq yazılmır"); output("var", "0"); return; }
    fs.mkdirSync(path.dirname(path.resolve(a2)), { recursive: true });
    fs.writeFileSync(a2, JSON.stringify(d));
    console.log(`gemini: dəftər fərqi — ${Object.entries(d.gemini.n).map(([m, n]) => `${m} ${n}`).join(", ") || "sorğu yoxdur"}${Object.keys(d.gemini.bitib).length ? `; günlük limiti bitən: ${Object.keys(d.gemini.bitib).join(", ")}` : ""}`);
    output("var", "1");
    return;
  }
  console.error("İşlədilmə: video-durum.cjs gozle | ferq <seçimin nüsxəsi> <.sosial-video> <çıxış.json> | defter-ferq <gemini.json> <çıxış.json>");
  process.exitCode = 2;
}
if (require.main === module) main().catch(e => { console.error(`video: ${String(e?.message || e)}`); process.exitCode = 1; });
