// GitHub-dan kənar gözətçi — Cloudflare Workers (pulsuz plan), cron hər 5 dəqiqə (2026-12-03 auditi, docs/proses-xeritesi.md boşluq 1).
//
// Niyə: xəbər işi, onun nəzarətçisi və sayt yayımı hamısı GitHub Actions-dadır. Actions dayananda və ya iki zəncir eyni anda qırılanda
// onları yalnız cron başladır — bu reponun cron-u isə 7 gündə 18 dəfə işləmişdi (xəbər işi 2016 əvəzinə). Belə vaxt heç kim xəbər
// tutmurdu. Bu Worker GitHub-dan kənardadır:
//   1. live budağının data/status.json-unu oxuyur (raw.githubusercontent.com — GitHub API deyil, token yoxdur). Son cəhd (attemptedAt)
//      STALE_MIN (15) dəqiqədən köhnədirsə lent dayanıb sayılır (raw keşi 5 dəqiqəyə qədər köhnə verir — hədd bunu nəzərə alır).
//   2. Dayanıbsa: githubstatus.com-dan Actions-ın vəziyyəti (insidentdirsə bu bizim xətamız deyil — mesajda deyilir).
//   3. Dayanıbsa və GH_DISPATCH_TOKEN varsa: update.yml-in son işlərinə baxır (1 sorğu); gedən və ya 15 dəqiqədən təzə növbədə iş yoxdursa
//      update.yml və watchdog.yml-i dispatch edir (2 sorğu). Token yalnız 8ulduz/8ulduz üçündür, yalnız «Actions: read and write» —
//      başqa heç nəyə toxuna bilməz. Artıq iş özü çıxır (pipeline.sh another_run_in_charge), növbədə ilişən iş nəzarətçi ilə ləğv olunur.
//   4. Dayanıbsa və TELEGRAM_BOT_TOKEN + SAHIB_TELEGRAM varsa: sahibə Telegram — dayanmanın ilk 5 dəqiqəsində bir dəfə, sonra saatda bir.
//      Worker vəziyyət saxlamır (KV lazım deyil): mesajın vaxtını dayanmanın yaşı müəyyən edir.
// fetch: yalnız yoxlamanın nəticəsi (dispatch və mesaj YOX) — sahib qurulumu brauzerdə yoxlaya bilsin.
// Yükləmə və sirlər: docs/gozetci-worker.md (sahib panelindən; wrangler girişi lazım deyil). Pulsuz plan: gündə 288 cron, hər birində 1 sorğu
// (lent təzədirsə), dayanmada 3–5 sorğu.

const DEQ = 60e3;
const VARSAYILAN = { REPO: "8ulduz/8ulduz", STALE_MIN: "15", CRON_MIN: "5" };
const cfg = env => ({ ...VARSAYILAN, ...Object.fromEntries(Object.entries(env || {}).filter(([, v]) => typeof v === "string" && v !== "")) });

async function json(r) { try { return await r.json(); } catch { return null; } }

// Lentin yaşı (dəqiqə) və ya null (oxunmadı).
export async function lentYasi(env, f, now) {
  const c = cfg(env);
  try {
    const r = await f(`https://raw.githubusercontent.com/${c.REPO}/live/data/status.json?t=${Math.floor(now / DEQ)}`, { cf: { cacheTtl: 0 } });
    if (!r.ok) return { yas: null, sebeb: `status.json: HTTP ${r.status}` };
    const j = await json(r), t = Date.parse(j?.attemptedAt || "");
    return Number.isFinite(t) ? { yas: Math.floor((now - t) / DEQ) } : { yas: null, sebeb: "status.json-da attemptedAt yoxdur" };
  } catch (e) { return { yas: null, sebeb: `status.json oxunmadı (${String(e?.message || e).slice(0, 80)})` }; }
}

// GitHub Actions-ın vəziyyəti: { actions: "operational" | ..., insident: "ad (təsir)" | "" } və ya null.
export async function githubVeziyyeti(f) {
  try {
    const j = await json(await f("https://www.githubstatus.com/api/v2/summary.json"));
    const comp = (j?.components || []).find(x => x?.name === "Actions");
    if (!comp) return null;
    const ins = (j.incidents || []).filter(i => !/resolved|postmortem/.test(i?.status || "") && ((i.components || []).some(x => x?.name === "Actions") || /actions/i.test(i?.name || "")));
    return { actions: comp.status, insident: ins.map(i => `${i.name} (${i.impact || "?"})`).join("; ") };
  } catch { return null; }
}

const gh = (c, f, yol, init = {}) => f(`https://api.github.com/repos/${c.REPO}${yol}`, { ...init,
  headers: { authorization: `Bearer ${c.GH_DISPATCH_TOKEN}`, accept: "application/vnd.github+json", "user-agent": "8ulduz-gozetci", "x-github-api-version": "2022-11-28", ...(init.body ? { "content-type": "application/json" } : {}) } });

// Dispatch: gedən və ya təzə növbədə iş yoxdursa. → { hal: "dispatch" | "var" | "xeta" | "token-yox", sebeb }
export async function baslat(env, f, now) {
  const c = cfg(env);
  if (!c.GH_DISPATCH_TOKEN) return { hal: "token-yox", sebeb: "GH_DISPATCH_TOKEN yoxdur — yalnız xəbərdarlıq" };
  try {
    const r = await gh(c, f, "/actions/workflows/update.yml/runs?per_page=5");
    if (!r.ok) return { hal: "xeta", sebeb: `iş siyahısı: HTTP ${r.status}` };
    const runs = (await json(r))?.workflow_runs || [];
    const canli = runs.find(x => x.status === "in_progress" || (x.status !== "completed" && now - Date.parse(x.created_at) < 15 * DEQ));
    if (canli) return { hal: "var", sebeb: `iş ${canli.id} ${canli.status === "in_progress" ? "gedir" : "növbədədir"} — dispatch edilmir` };
    const out = [];
    for (const wf of ["update.yml", "watchdog.yml"]) {
      const d = await gh(c, f, `/actions/workflows/${wf}/dispatches`, { method: "POST", body: JSON.stringify({ ref: "main" }) });
      out.push(`${wf}: ${d.status === 204 ? "başladıldı" : `HTTP ${d.status}`}`);
    }
    return { hal: "dispatch", sebeb: out.join(", ") };
  } catch (e) { return { hal: "xeta", sebeb: String(e?.message || e).slice(0, 120) }; }
}

// Mesajın vaxtı: dayanmanın ilk cron pəncərəsi, sonra saatda bir (vəziyyətsiz).
export function mesajVaxtidir(yas, staleMin, cronMin) {
  if (yas == null) return false;
  const kecib = yas - staleMin;
  return kecib >= 0 && kecib % 60 < cronMin;
}

async function telegram(c, f, text) {
  if (!c.TELEGRAM_BOT_TOKEN || !c.SAHIB_TELEGRAM) return false;
  try {
    const r = await f(`https://api.telegram.org/bot${c.TELEGRAM_BOT_TOKEN}/sendMessage`, { method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ chat_id: c.SAHIB_TELEGRAM, text, disable_web_page_preview: true }) });
    return r.ok;
  } catch { return false; }
}

// Bir yoxlama. quru: dispatch və mesaj yoxdur (fetch üçün).
export async function yoxla({ env = {}, f = fetch, now = Date.now(), quru = false } = {}) {
  const c = cfg(env), stale = Number(c.STALE_MIN) || 15, cron = Number(c.CRON_MIN) || 5;
  const lent = await lentYasi(env, f, now);
  const dayanib = lent.yas != null && lent.yas >= stale;
  const out = { yas: lent.yas, sebeb: lent.sebeb || "", dayanib, github: null, baslat: null, mesaj: false };
  if (!dayanib) return out;
  out.github = await githubVeziyyeti(f);
  if (!quru) out.baslat = await baslat(env, f, now);
  const ins = out.github && (out.github.actions !== "operational" || out.github.insident);
  if (!quru && mesajVaxtidir(lent.yas, stale, cron)) {
    out.mesaj = await telegram(c, f, [`⚠️ 8ulduz.az: xəbər axını ${lent.yas} dəqiqədir yenilənmir.`,
      ins ? `GitHub Actions normal deyil (${out.github.actions}${out.github.insident ? `: ${out.github.insident}` : ""}) — bu GitHub-un problemidir, qayıdanda zəncir özü davam edir.`
        : out.github ? "GitHub Actions normaldır — zəncir qırılıb." : "GitHub-un vəziyyəti oxunmadı.",
      out.baslat ? `Gözətçi: ${out.baslat.sebeb}.` : "",
      "Worker 5 dəqiqədən bir yoxlayır; bu mesaj saatda bir təkrarlanır."].filter(Boolean).join("\n"));
  }
  return out;
}

export default {
  async scheduled(event, env, ctx) {
    ctx.waitUntil(yoxla({ env }).then(r => console.log(JSON.stringify(r))));
  },
  async fetch(request, env) {
    const r = await yoxla({ env, quru: true });
    return new Response(JSON.stringify({ gozetci: "8ulduz", lentinYasiDeq: r.yas, dayanib: r.dayanib, qeyd: r.sebeb || undefined,
      github: r.github || undefined, token: Boolean(env?.GH_DISPATCH_TOKEN), telegram: Boolean(env?.TELEGRAM_BOT_TOKEN && env?.SAHIB_TELEGRAM) }, null, 1),
      { headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });
  },
};
