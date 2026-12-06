// GitHub-dan kənar gözətçi — Cloudflare Workers (pulsuz plan), cron hər 5 dəqiqə (2026-12-03 auditi, docs/proses-xeritesi.md boşluq 1).
//
// Niyə: xəbər işi, onun nəzarətçisi və sayt yayımı hamısı GitHub Actions-dadır. Actions dayananda və ya iki zəncir eyni anda qırılanda
// onları yalnız cron başladır — bu reponun cron-u isə 7 gündə 18 dəfə işləmişdi (xəbər işi 2016 əvəzinə). Belə vaxt heç kim xəbər
// tutmurdu. Bu Worker GitHub-dan kənardadır. Hər cron-da:
//   1. Lentin son UĞURLU nəşri (status.json → checkedAt; attemptedAt yox — uğursuz cəhd də onu təzələyir, dayanmanı gizlədirdi) iki
//      yerdən oxunur: live budağı (raw.githubusercontent.com) və saytın özü (8ulduz.az/data/status.json, dəqiqəyə bağlı ?m= ilə — keşdən
//      köhnə gəlmir). Hansı təzədirsə o götürülür; biri oxunmasa digəri kifayətdir və oxunmayan mənbə üçün xəbərdarlıq gedir (əvvəl raw
//      oxunmayanda nə xəbərdarlıq vardı, nə bərpa). Son nəşr STALE_MIN (15) dəqiqədən köhnədirsə lent dayanıb sayılır. live təzə, sayt
//      köhnədirsə — yayım ilişib (xəbərdarlıq; Pages-i nəzarətçi özü yenidən yığır).
//   2. Dayanıbsa (və ya heç bir mənbə oxunmursa) və GH_DISPATCH_TOKEN varsa: hər zəncir (update.yml, watchdog.yml) AYRICA bərpa olunur —
//      birində gedən iş digərinin dispatch-ını bloklamır. Gedən iş ILISIK_MIN-dən (yeniləmə 75 dəq — onun vaxt həddi, nəzarətçi 30 dəq),
//      növbədəki iş NOVBE_MIN-dən (15) köhnədirsə ilişmiş sayılır: Worker onu ləğv edir və yenisini başladır. Təkrar dispatch fasilə ilə:
//      dayanmadan sonrakı n-ci dispatch-dan sonra 5·2^(n−1) dəqiqə (ən çoxu 60) gözlənilir — vəziyyətsiz, iş siyahısından hesablanır.
//      Hər sorğunun vaxt həddi var (VAXT_MS, 10 s).
//   3. Bərpa dispatch-ın uğuru ilə yox, sonrakı TƏZƏ NƏŞRİ görməklə təsdiqlənir (KV-də dayanmanın başlanğıcı saxlanır): təzə nəşr görüləndə
//      sahibə «bərpa olundu» gedir. githubstatus.com yalnız kontekstdir (mesajda «bu GitHub-un problemidir») — qərara təsir etmir.
//   4. Sahibə Telegram (TELEGRAM_BOT_TOKEN + SAHIB_TELEGRAM): dayanmanın ilk cron pəncərəsində bir dəfə, sonra saatda bir.
//   5. Token gündə bir dəfə yoxlanır (GET /actions/workflows → 200); bitməsinə TOKEN_GUN (30) gündən az qalıbsa və ya işləmirsə sahibə
//      yazılır. Status ünvanında «token: true» yalnız real yoxlamadan sonra görünür (sirrin olması kifayət deyil).
//   6. Qarşılıqlı nəzarət: hər cron-un vaxtı KV-yə yazılır və status ünvanında «sonYoxlama» kimi görünür; GitHub-dakı nəzarətçi
//      (watchdog.yml → .github/scripts/gozetci-yoxla.cjs) onu oxuyur, Worker 30 dəqiqədən çox susubsa «[sağlamlıq] Gözətçi susur».
// KV (GOZETCI, pulsuz: gündə ~300 yazı, həddi 1000) yoxdursa Worker yenə işləyir: bərpanın təsdiqi və «sonYoxlama» olmur, xəbərdarlıqlar
// saatın başında gedir, token gündə bir dəfə (UTC gecəyarısı pəncərəsində) yoxlanır.
// fetch: yalnız yoxlamanın nəticəsi (dispatch, ləğv və mesaj YOX) — sahib qurulumu brauzerdə yoxlaya bilsin.
// Yükləmə və sirlər: docs/gozetci-worker.md (sahib panelindən; wrangler girişi lazım deyil).

const DEQ = 60e3, GUN = 24 * 60 * DEQ;
const VARSAYILAN = { REPO: "8ulduz/8ulduz", SAYT: "https://8ulduz.az", STALE_MIN: "15", CRON_MIN: "5", ILISIK_MIN: "75", WATCHDOG_ILISIK_MIN: "30",
  NOVBE_MIN: "15", TOKEN_GUN: "30", VAXT_MS: "10000" };
const cfg = env => ({ ...VARSAYILAN, ...Object.fromEntries(Object.entries(env || {}).filter(([, v]) => typeof v === "string" && v !== "")) });
const ed = (c, k) => Number(c[k]) || Number(VARSAYILAN[k]);
const qisa = e => String(e?.message || e).slice(0, 80);
const iso = t => (t == null ? null : new Date(t).toISOString());

async function json(r) { try { return await r.json(); } catch { return null; } }
const al = (c, f, url, init = {}) => f(url, { ...init, signal: AbortSignal.timeout(ed(c, "VAXT_MS")) });

// --- Vəziyyət (KV; yoxdursa null) ----------------------------------------------------------------------------------------------------
const KV_ACAR = "veziyyet";
export async function oxuV(env) {
  if (!env?.GOZETCI) return null;
  try { return JSON.parse(await env.GOZETCI.get(KV_ACAR)) || {}; } catch { return {}; }
}
async function yazV(env, v) { try { if (env?.GOZETCI && v) await env.GOZETCI.put(KV_ACAR, JSON.stringify(v)); } catch { /* yazılmasa növbəti cron */ } }

// --- Lent -----------------------------------------------------------------------------------------------------------------------------
async function statusOxu(c, f, url) {
  try {
    const r = await al(c, f, url, { cf: { cacheTtl: 0 } });
    if (!r.ok) return { t: null, sebeb: `HTTP ${r.status}` };
    const t = Date.parse((await json(r))?.checkedAt || "");
    return Number.isFinite(t) ? { t } : { t: null, sebeb: "checkedAt yoxdur" };
  } catch (e) { return { t: null, sebeb: `oxunmadı (${qisa(e)})` }; }
}
// → { yas, sonNesr, raw: { yas, sebeb }, sayt: { yas, sebeb } } — yas: son uğurlu nəşrin yaşı (dəqiqə), oxunmasa null.
export async function lent(env, f, now) {
  const c = cfg(env), m = Math.floor(now / DEQ);
  const [raw, sayt] = await Promise.all([statusOxu(c, f, `https://raw.githubusercontent.com/${c.REPO}/live/data/status.json?t=${m}`),
    statusOxu(c, f, `${c.SAYT}/data/status.json?m=${m}`)]);
  const yas = t => (t == null ? null : Math.max(0, Math.floor((now - t) / DEQ)));
  const t = [raw.t, sayt.t].filter(x => x != null).sort((a, b) => b - a)[0] ?? null;
  return { yas: yas(t), sonNesr: t, rawT: raw.t, raw: { yas: yas(raw.t), sebeb: raw.sebeb || "" }, sayt: { yas: yas(sayt.t), sebeb: sayt.sebeb || "" } };
}

// GitHub Actions-ın vəziyyəti (yalnız kontekst): { actions, insident } və ya null.
export async function githubVeziyyeti(f, c = cfg({})) {
  try {
    const j = await json(await al(c, f, "https://www.githubstatus.com/api/v2/summary.json"));
    const comp = (j?.components || []).find(x => x?.name === "Actions");
    if (!comp) return null;
    const ins = (j.incidents || []).filter(i => !/resolved|postmortem/.test(i?.status || "") && ((i.components || []).some(x => x?.name === "Actions") || /actions/i.test(i?.name || "")));
    return { actions: comp.status, insident: ins.map(i => `${i.name} (${i.impact || "?"})`).join("; ") };
  } catch { return null; }
}

const gh = (c, f, yol, init = {}) => al(c, f, `https://api.github.com/repos/${c.REPO}${yol}`, { ...init,
  headers: { authorization: `Bearer ${c.GH_DISPATCH_TOKEN}`, accept: "application/vnd.github+json", "user-agent": "8ulduz-gozetci", "x-github-api-version": "2022-11-28", ...(init.body ? { "content-type": "application/json" } : {}) } });

// --- Bərpa: hər zəncir ayrıca -------------------------------------------------------------------------------------------------------
// basT: dayanmanın başlanğıcı (son uğurlu nəşr) — fasilə ondan sonrakı dispatch-ları sayır. → { wf, hal, sebeb }
// hal: "dispatch" | "var" (gedən/təzə iş) | "gozle" (fasilə) | "xeta"
export async function zencir(c, f, now, wf, ilisikMin, basT) {
  try {
    const r = await gh(c, f, `/actions/workflows/${wf}/runs?per_page=10`);
    if (!r.ok) return { wf, hal: "xeta", sebeb: `iş siyahısı: HTTP ${r.status}` };
    const runs = (await json(r))?.workflow_runs || [], qeyd = [];
    for (const x of runs.filter(x => x?.status && x.status !== "completed")) {
      const gedir = x.status === "in_progress", deq = Math.floor((now - Date.parse((gedir && x.run_started_at) || x.created_at)) / DEQ);
      if (deq <= (gedir ? ilisikMin : ed(c, "NOVBE_MIN"))) return { wf, hal: "var", sebeb: `iş ${x.id} ${gedir ? "gedir" : "növbədədir"} (${deq} dəq) — dispatch edilmir` };
      const l = await gh(c, f, `/actions/runs/${x.id}/cancel`, { method: "POST" });
      qeyd.push(`ilişmiş iş ${x.id} (${gedir ? "gedir" : "növbədə"} ${deq} dəq) ${l.status === 202 ? "ləğv edildi" : `ləğv alınmadı: HTTP ${l.status}`}`);
    }
    const sonra = runs.filter(x => x?.event === "workflow_dispatch" && Date.parse(x.created_at) > basT).map(x => Date.parse(x.created_at));
    if (sonra.length) {
      const ara = Math.min(60, 5 * 2 ** (sonra.length - 1)), son = Math.max(...sonra);
      if (now - son < ara * DEQ) return { wf, hal: "gozle", sebeb: [...qeyd, `dayanmadan sonra ${sonra.length} dispatch; növbəti ${ara} dəqiqədən sonra (fasilə)`].join("; ") };
    }
    const d = await gh(c, f, `/actions/workflows/${wf}/dispatches`, { method: "POST", body: JSON.stringify({ ref: "main" }) });
    return { wf, hal: d.status === 204 ? "dispatch" : "xeta", sebeb: [...qeyd, d.status === 204 ? "dispatch edildi (bərpa təzə nəşrlə təsdiqlənəcək)" : `dispatch: HTTP ${d.status}`].join("; ") };
  } catch (e) { return { wf, hal: "xeta", sebeb: qisa(e) }; }
}
// → { hal: "token-yox" | "dispatch" | "var" | "gozle" | "xeta", sebeb, zencirler }
export async function baslat(env, f, now, basT = now - 2 * 60 * DEQ) {
  const c = cfg(env);
  if (!c.GH_DISPATCH_TOKEN) return { hal: "token-yox", sebeb: "GH_DISPATCH_TOKEN yoxdur — yalnız xəbərdarlıq", zencirler: [] };
  const zencirler = [];
  for (const [wf, k] of [["update.yml", "ILISIK_MIN"], ["watchdog.yml", "WATCHDOG_ILISIK_MIN"]]) zencirler.push(await zencir(c, f, now, wf, ed(c, k), basT));
  const hal = ["dispatch", "xeta", "gozle", "var"].find(h => zencirler.some(z => z.hal === h));
  return { hal, sebeb: zencirler.map(z => `${z.wf}: ${z.sebeb}`).join("; "), zencirler };
}

// --- Token ---------------------------------------------------------------------------------------------------------------------------
// GitHub fine-grained tokenin bitmə tarixini cavab başlığında verir: «github-authentication-token-expiration: 2027-12-03 10:00:00 UTC».
export async function tokenYoxla(env, f, now) {
  const c = cfg(env);
  if (!c.GH_DISPATCH_TOKEN) return { t: now, ok: false, sebeb: "GH_DISPATCH_TOKEN yoxdur" };
  try {
    const r = await gh(c, f, "/actions/workflows?per_page=1");
    const h = r.headers?.get?.("github-authentication-token-expiration") || "", bitir = Date.parse(h.replace(" UTC", "Z").replace(" ", "T"));
    const gun = Number.isFinite(bitir) ? Math.floor((bitir - now) / GUN) : null;
    return { t: now, ok: r.status === 200, http: r.status, bitir: Number.isFinite(bitir) ? iso(bitir) : null, gunQalir: gun,
      sebeb: r.status !== 200 ? `token işləmir: GET /actions/workflows → HTTP ${r.status}` : gun != null && gun < ed(c, "TOKEN_GUN") ? `tokenin bitməsinə ${gun} gün qalıb (${iso(bitir).slice(0, 10)})` : "" };
  } catch (e) { return { t: now, ok: false, sebeb: `token yoxlanmadı (${qisa(e)})` }; }
}

// --- Mesaj ---------------------------------------------------------------------------------------------------------------------------
// Dayanmanın mesajı: ilk cron pəncərəsi, sonra saatda bir (vəziyyətsiz, dayanmanın yaşından).
export function mesajVaxtidir(yas, staleMin, cronMin) {
  if (yas == null) return false;
  const kecib = yas - staleMin;
  return kecib >= 0 && kecib % 60 < cronMin;
}
// Başqa xəbərdarlıqların vaxtı: KV varsa — problemin ilk görüldüyü andan (ilk pəncərə, sonra saatda bir); yoxdursa — saatın başında.
function vaxtidir(v, acar, aktiv, now, cron) {
  if (!v) return aktiv && Math.floor(now / DEQ) % 60 < cron;
  v.ilk = v.ilk || {};
  if (!aktiv) { delete v.ilk[acar]; return false; }
  v.ilk[acar] = v.ilk[acar] || now;
  return Math.floor((now - v.ilk[acar]) / DEQ) % 60 < cron;
}
async function telegram(c, f, text) {
  if (!c.TELEGRAM_BOT_TOKEN || !c.SAHIB_TELEGRAM) return false;
  try {
    const r = await al(c, f, `https://api.telegram.org/bot${c.TELEGRAM_BOT_TOKEN}/sendMessage`, { method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ chat_id: c.SAHIB_TELEGRAM, text, disable_web_page_preview: true }) });
    return r.ok;
  } catch { return false; }
}

// --- Bir yoxlama ---------------------------------------------------------------------------------------------------------------------
// quru: dispatch, ləğv, mesaj və KV yazısı yoxdur (fetch üçün).
export async function yoxla({ env = {}, f = fetch, now = Date.now(), quru = false } = {}) {
  const c = cfg(env), stale = ed(c, "STALE_MIN"), cron = ed(c, "CRON_MIN");
  const v = quru ? null : await oxuV(env);
  let L = await lent(env, f, now);
  // Sayt ehtiyat serverdədirsə (DNS keçidi) «8ulduz.az» ehtiyatın özüdür: GitHub-un lenti yalnız live budağından bilinir.
  if (v?.dns?.hal === "ehtiyat") L = { ...L, yas: L.raw.yas, sonNesr: L.rawT ?? null };
  const dayanib = L.yas != null && L.yas >= stale, oxunmur = L.yas == null;
  const saytGeri = L.raw.yas != null && L.sayt.yas != null && L.sayt.yas - L.raw.yas >= stale;
  const out = { yas: L.yas, raw: L.raw, sayt: L.sayt, dayanib, oxunmur, saytGeri, github: null, baslat: null, berpa: null, token: null, mesaj: false };
  const setirler = [];
  if (dayanib || oxunmur) {
    out.github = await githubVeziyyeti(f, c);   // yalnız kontekst
    if (!quru) out.baslat = await baslat(env, f, now, L.sonNesr ?? (v?.dayanma?.bas ?? now - 2 * 60 * DEQ));
  }
  const ins = out.github && (out.github.actions !== "operational" || out.github.insident);
  const kontekst = ins ? `GitHub Actions normal deyil (${out.github.actions}${out.github.insident ? `: ${out.github.insident}` : ""}) — bu GitHub-un problemidir.`
    : out.github ? "GitHub Actions normaldır." : (dayanib || oxunmur) ? "GitHub-un vəziyyəti oxunmadı." : "";
  // Dayanma və bərpanın təsdiqi (KV).
  if (v) {
    if (dayanib) {
      v.dayanma = v.dayanma || { bas: L.sonNesr };
      if (out.baslat?.hal === "dispatch") v.dayanma.dispatchT = now;
      if (v.dayanma.dispatchT) out.berpa = "gözlənilir — dispatch edilib, təzə nəşr hələ yoxdur";
    } else if (v.dayanma && L.sonNesr != null && L.sonNesr > (v.dayanma.bas ?? 0)) {
      const deq = Math.floor((L.sonNesr - (v.dayanma.bas ?? L.sonNesr)) / DEQ);
      v.berpa = { t: iso(now), nesr: iso(L.sonNesr), dayanmaDeq: deq, dispatch: Boolean(v.dayanma.dispatchT) };
      out.berpa = `təsdiqləndi — təzə nəşr ${iso(L.sonNesr)}, lent ~${deq} dəqiqə dayanmışdı`;
      setirler.push(`✅ 8ulduz.az: xəbər axını bərpa olundu — təzə nəşr görüldü, lent ~${deq} dəqiqə dayanmışdı${v.dayanma.dispatchT ? " (gözətçi zənciri yenidən başlatmışdı)" : ""}.`);
      v.dayanma = null;
    }
  }
  if (dayanib && mesajVaxtidir(L.yas, stale, cron)) {
    setirler.push(`⚠️ 8ulduz.az: xəbər axını ${L.yas} dəqiqədir yenilənmir (son uğurlu nəşr).`, kontekst, out.baslat ? `Gözətçi: ${out.baslat.sebeb}.` : "");
  }
  if (vaxtidir(v, "oxunmur", oxunmur, now, cron)) {
    setirler.push(`⚠️ 8ulduz.az gözətçisi: lentin vəziyyəti oxunmur — live budağı: ${L.raw.sebeb}; sayt: ${L.sayt.sebeb}.`, kontekst, out.baslat ? `Gözətçi: ${out.baslat.sebeb}.` : "");
  }
  if (vaxtidir(v, "raw", !oxunmur && L.raw.yas == null, now, cron)) {
    setirler.push(`⚠️ 8ulduz.az gözətçisi: live budağının status.json-u oxunmur (${L.raw.sebeb}); sayt ayrıca yoxlandı — son nəşr ${L.sayt.yas} dəqiqə əvvəl.`);
  }
  if (vaxtidir(v, "sayt", !oxunmur && L.sayt.yas == null, now, cron)) {
    setirler.push(`⚠️ 8ulduz.az gözətçisi: saytın status.json-u oxunmur (${L.sayt.sebeb}); live budağı ${L.raw.yas} dəqiqə əvvəl yenilənib.`);
  }
  if (vaxtidir(v, "saytGeri", saytGeri, now, cron)) {
    setirler.push(`⚠️ 8ulduz.az: live budağı ${L.raw.yas} dəqiqə əvvəl yenilənib, sayt isə ${L.sayt.yas} dəqiqə köhnədir — yayım ilişib ola bilər (nəzarətçi Pages-i yenidən yığır).`);
  }
  // Token: gündə bir dəfə (KV) və ya UTC gecəyarısı pəncərəsində (KV yoxdursa).
  if (!quru && c.GH_DISPATCH_TOKEN && (v ? !v.token || now - Date.parse(v.token.t) >= GUN : now % GUN < cron * DEQ)) {
    const t = await tokenYoxla(env, f, now);
    out.token = t;
    if (v) v.token = { ...t, t: iso(t.t) };
    if (t.sebeb) setirler.push(`⚠️ 8ulduz.az gözətçisi: ${t.sebeb}. Yeni token: docs/gozetci-worker.md, 1-ci addım.`);
  }
  // DNS keçidi (dnsAddim): yalnız DNS_KECID=1, CF_API_TOKEN, CF_ZONE_ID, EHTIYAT_URL və KV olanda; yoxdursa heç nə etmir.
  if (!quru) { out.dns = await dnsAddim(env, f, now, v, L); if (out.dns.mesaj) setirler.unshift(out.dns.mesaj); }
  if (!quru && setirler.filter(Boolean).length) {
    out.mesaj = await telegram(c, f, [...setirler, "Worker 5 dəqiqədən bir yoxlayır; xəbərdarlıq saatda bir təkrarlanır."].filter(Boolean).join("\n"));
  }
  if (v) { v.sonYoxlama = iso(now); await yazV(env, v); }
  return out;
}

// --- DNS keçidi (koordinator, 2026-12-03; Hetzner hesabatı: Load Balancing pullu olduğu üçün o yox) -------------------------------------
// GitHub tam dayananda sayt ehtiyat serverə (Hetzner, 8ulduz-standby: dəqiqədə bir öz yeniləyicisi) keçir: Cloudflare API ilə 8ulduz.az-ın
// qeydi ehtiyatın IP-sinə çevrilir, GitHub sabitləşəndə geri qaytarılır. Qaydalar:
//   - Keçid: GitHub pisdir (live budağı da, sayt da STALE_MIN-dən köhnədir və ya oxunmur) VƏ ehtiyat təzədir (EHTIYAT_URL/data/status.json
//     checkedAt < STALE_MIN) — DNS_N_KECID (3) ardıcıl yoxlama, yəni ~15 dəqiqə. Ehtiyat köhnədirsə keçid yoxdur (köhnə sayt verməyək).
//   - Qayıdış (histerezis — daha uzun sabitlik): live budağı DNS_QAYIT_YAS (5) dəqiqədən təzədir — DNS_N_QAYIT (6) ardıcıl yoxlama, ~30 dəq.
//     Qeyd çevrilmişkən «8ulduz.az» ehtiyatın özüdür, ona görə GitHub-un sağlamlığı yalnız live budağından bilinir.
//   - Gündə ən çoxu DNS_GUNLUK_MAX (3) keçid ehtiyata (son 24 saat); həddə çatanda keçid yoxdur, sahibə yazılır. Qayıdış həmişə olar.
//   - Hər keçiddə sahibə Telegram; status ünvanında «dns» — GitHub-dakı nəzarətçi (gozetci-yoxla.cjs) ondan «[sağlamlıq] Sayt ehtiyat
//     serverdədir» issue-sunu açır və qayıdışda bağlayır (Worker-in tokeni issue yaza bilmir — yalnız Actions).
//   - Əvvəlki qeydlər KV-də saxlanır (dns.orijinal) və qayıdışda olduğu kimi qaytarılır; KV yoxdursa keçid edilmir.
const GITHUB_PAGES_A = ["185.199.108.153", "185.199.109.153", "185.199.110.153", "185.199.111.153"];
const DNS_VARS = { DNS_AD: "8ulduz.az", EHTIYAT_IP: "46.225.217.90", DNS_N_KECID: "3", DNS_N_QAYIT: "6", DNS_QAYIT_YAS: "5", DNS_GUNLUK_MAX: "3" };
const cf = (c, f, yol, init = {}) => al(c, f, `https://api.cloudflare.com/client/v4/zones/${c.CF_ZONE_ID}/dns_records${yol}`, { ...init,
  headers: { authorization: `Bearer ${c.CF_API_TOKEN}`, "content-type": "application/json" } });
async function cfOk(r, ne) {
  const j = await json(r);
  if (!r.ok || j?.success === false) throw new Error(`${ne}: HTTP ${r.status}${j?.errors?.[0]?.message ? ` (${String(j.errors[0].message).slice(0, 80)})` : ""}`);
  return j?.result;
}
export async function dnsQeydler(c, f) {
  const res = await cfOk(await cf(c, f, `?name=${encodeURIComponent(c.DNS_AD)}&per_page=50`), "DNS siyahısı");
  return (res || []).filter(x => x?.name === c.DNS_AD && ["A", "AAAA", "CNAME"].includes(x.type));
}
const ehtiyatQeydi = (c, x) => x?.type === "A" && x?.content === c.EHTIYAT_IP;
const ehtiyatdadir = (c, q) => q.length === 1 && ehtiyatQeydi(c, q[0]);
// Qeydləri hedef siyahısına çevirir: birincini PATCH (boşluq olmasın), artıqlarını silir, çatmayanları yaradır.
async function dnsYaz(c, f, cari, hedef) {
  const ad = c.DNS_AD;
  for (let i = 0; i < Math.max(cari.length, hedef.length); i++) {
    const h = hedef[i], q = cari[i];
    if (h && q) await cfOk(await cf(c, f, `/${q.id}`, { method: "PATCH", body: JSON.stringify({ type: h.type, name: ad, content: h.content, proxied: h.proxied, ttl: h.ttl || 1 }) }), "DNS dəyişməsi");
    else if (h) await cfOk(await cf(c, f, "", { method: "POST", body: JSON.stringify({ type: h.type, name: ad, content: h.content, proxied: h.proxied, ttl: h.ttl || 1 }) }), "DNS yaradılması");
    else await cfOk(await cf(c, f, `/${q.id}`, { method: "DELETE" }), "DNS silinməsi");
  }
}
export async function dnsAddim(env, f, now, v, L) {
  const c = { ...DNS_VARS, ...cfg(env) }, stale = ed(c, "STALE_MIN");
  if (c.DNS_KECID !== "1" || !c.CF_API_TOKEN || !c.CF_ZONE_ID || !c.EHTIYAT_URL) return { aktiv: false, sebeb: "DNS keçidi qurulmayıb (DNS_KECID, CF_API_TOKEN, CF_ZONE_ID, EHTIYAT_URL)" };
  if (!v) return { aktiv: false, sebeb: "KV (GOZETCI) yoxdur — əvvəlki qeydləri saxlamaq olmur, DNS keçidi edilmir" };
  const d = v.dns = v.dns || { hal: "github", pis: 0, yaxsi: 0, kecidler: [] };
  d.kecidler = (d.kecidler || []).filter(t => now - Date.parse(t) < GUN);
  const eh = await statusOxu(c, f, `${c.EHTIYAT_URL}/data/status.json?m=${Math.floor(now / DEQ)}`);
  const ehYas = eh.t == null ? null : Math.floor((now - eh.t) / DEQ), ehTeze = ehYas != null && ehYas < stale;
  const out = { aktiv: true, hal: d.hal, ehtiyatYasiDeq: ehYas, ehtiyatQeyd: eh.sebeb || undefined, mesaj: "" };
  try {
    if (d.hal !== "ehtiyat") {
      const pis = (L.raw.yas == null || L.raw.yas >= stale) && (L.sayt.yas == null || L.sayt.yas >= stale);
      d.pis = pis && ehTeze ? (d.pis || 0) + 1 : 0;
      out.pis = d.pis;
      if (d.pis < ed(c, "DNS_N_KECID")) return out;
      if (d.kecidler.length >= ed(c, "DNS_GUNLUK_MAX")) {
        out.mesaj = d.hedd === iso(now).slice(0, 13) ? "" : `⛔ 8ulduz.az: GitHub ${d.pis} yoxlamadır dayanıb, amma DNS keçidi son 24 saatda ${d.kecidler.length} dəfə olub (hədd ${c.DNS_GUNLUK_MAX}) — sayt ehtiyata keçirilmir.`;
        d.hedd = iso(now).slice(0, 13);   // saatda bir xəbərdarlıq
        return out;
      }
      const cari = await dnsQeydler(c, f);
      if (!ehtiyatdadir(c, cari)) {
        // Yarımçıq keçid (koordinator, 2026-12-06): dnsYaz birincini PATCH edib (ehtiyat IP), qalanlarının silinməsində düşə bilər — qeydlər
        // qarışıq qalır (ehtiyat IP + GitHub IP-ləri). Orijinal yalnız boşdursa və ya cari qeydlərdə ehtiyat IP yoxdursa yazılır və heç vaxt
        // ehtiyat IP-ni saxlamır; qarışıq halda da hədəfə (tək A → ehtiyat) yazmaq davam edir.
        if (!d.orijinal?.length || !cari.some(x => ehtiyatQeydi(c, x))) {
          d.orijinal = cari.filter(x => !ehtiyatQeydi(c, x)).map(x => ({ type: x.type, content: x.content, proxied: Boolean(x.proxied), ttl: x.ttl || 1 }));
        }
        await dnsYaz(c, f, cari, [{ type: "A", content: c.EHTIYAT_IP, proxied: Boolean(cari[0]?.proxied), ttl: cari[0]?.ttl || 1 }]);
      }
      Object.assign(d, { hal: "ehtiyat", pis: 0, yaxsi: 0, sonKecid: iso(now) });
      d.kecidler.push(iso(now));
      Object.assign(out, { hal: "ehtiyat", kecid: "ehtiyat", mesaj: `🔁 8ulduz.az ehtiyat serverə keçirildi (DNS → ${c.EHTIYAT_IP}): GitHub-dakı lent ${L.raw.yas ?? "?"} dəqiqədir yenilənmir, ehtiyatın lenti ${ehYas} dəqiqə əvvəl yenilənib. GitHub ${ed(c, "DNS_N_QAYIT") * ed(c, "CRON_MIN")} dəqiqə sabit olanda sayt özü geri qayıdacaq.` });
      return out;
    }
    const yaxsi = L.raw.yas != null && L.raw.yas < ed(c, "DNS_QAYIT_YAS");
    d.yaxsi = yaxsi ? (d.yaxsi || 0) + 1 : 0;
    out.yaxsi = d.yaxsi;
    if (d.yaxsi < ed(c, "DNS_N_QAYIT")) return out;
    const cari = await dnsQeydler(c, f);
    const orijinal = (d.orijinal || []).filter(x => !ehtiyatQeydi(c, x));   // ehtiyat IP heç vaxt «orijinal» deyil
    const hedef = orijinal.length ? orijinal : GITHUB_PAGES_A.map(ip => ({ type: "A", content: ip, proxied: Boolean(cari[0]?.proxied), ttl: 1 }));
    await dnsYaz(c, f, cari, hedef);
    const deq = d.sonKecid ? Math.floor((now - Date.parse(d.sonKecid)) / DEQ) : null;
    Object.assign(d, { hal: "github", pis: 0, yaxsi: 0, sonQayit: iso(now) });
    Object.assign(out, { hal: "github", kecid: "github", mesaj: `🔁 8ulduz.az GitHub-a qaytarıldı: lent ${ed(c, "DNS_N_QAYIT")} yoxlamadır sabitdir (son nəşr ${L.raw.yas} dəq əvvəl)${deq != null ? `; sayt ${deq} dəqiqə ehtiyat serverdə idi` : ""}.` });
    return out;
  } catch (e) {
    return { ...out, xeta: qisa(e), mesaj: `⚠️ 8ulduz.az gözətçisi: DNS keçidi alınmadı — ${qisa(e)}.` };
  }
}

// Status ünvanı: GitHub-dakı nəzarətçi (gozetci-yoxla.cjs) «sonYoxlama»-nı oxuyur. «token» yalnız real yoxlamanın nəticəsidir: KV-də son
// 24 saatın yoxlaması yoxdursa burada bir sorğu ilə yoxlanır (və KV-yə yazılır).
export async function statusCavab(env, { f = fetch, now = Date.now() } = {}) {
  const r = await yoxla({ env, f, now, quru: true }), v = await oxuV(env);
  let tok = v?.token && now - Date.parse(v.token.t) < GUN ? v.token : null;
  if (!tok && env?.GH_DISPATCH_TOKEN) {
    const t = await tokenYoxla(env, f, now);
    tok = { ...t, t: iso(t.t) };
    if (v) { v.token = tok; await yazV(env, v); }
  }
  const son = v?.sonYoxlama ? Date.parse(v.sonYoxlama) : null;
  return new Response(JSON.stringify({ gozetci: "8ulduz", lentinYasiDeq: r.yas, dayanib: r.dayanib, oxunmur: r.oxunmur, saytGeri: r.saytGeri,
    raw: r.raw, sayt: r.sayt, github: r.github || undefined, token: tok?.ok === true, tokenBitir: tok?.bitir || undefined,
    tokenGunQalir: tok?.gunQalir ?? undefined, tokenQeyd: tok?.sebeb || undefined, telegram: Boolean(env?.TELEGRAM_BOT_TOKEN && env?.SAHIB_TELEGRAM),
    kv: Boolean(env?.GOZETCI), sonYoxlama: v?.sonYoxlama || null, sonYoxlamaYasiDeq: son ? Math.floor((now - son) / DEQ) : null,
    dayanma: v?.dayanma || undefined, berpa: v?.berpa || undefined,
    dns: v?.dns ? { aktiv: true, hal: v.dns.hal, sonKecid: v.dns.sonKecid, sonQayit: v.dns.sonQayit, kecidler24: (v.dns.kecidler || []).filter(t => now - Date.parse(t) < GUN).length }
      : { aktiv: false } }, null, 1),
  { headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });
}

export default {
  async scheduled(event, env, ctx) {
    ctx.waitUntil(yoxla({ env }).then(r => console.log(JSON.stringify(r))));
  },
  async fetch(request, env) {
    return statusCavab(env);
  },
};
