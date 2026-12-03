// Platforma tokenlərinin yoxlaması (2026-12-03 auditi, docs/proses-xeritesi.md boşluq 5). Tokenlər əvvəl yalnız istifadə anında
// yoxlanırdı: Facebook-un 403 (#200) xətası 4 gündə 15 qırmızı işdə təkrarlandı, issue açılmadı; meta-yoxla həftədə bir idi (cron bu
// repoda demək olar işləmir) və Meta-nın sorğu həddini (#4) «açar etibarsızdır» yazırdı; YouTube və TikTok-un planlı yoxlaması yox idi.
//
// İndi token-yoxla.yml (nəzarətçi 6 saatda bir başladır) hər platforma üçün ucuz bir yoxlama edir və «[sağlamlıq] Token: <platforma>»
// issue-sunu açır və ya bağlayır (saglamliq.cjs):
//   Facebook  debug_token (1 Graph sorğusu): etibarsız/bitib — issue; 14 gün qalıb — issue; Meta-nın sorğu həddi (#4, #17, #32, #613)
//             tokenin xətası deyil — qərar yoxdur (issue nə açılır, nə bağlanır).
//   YouTube   refresh token → access token (Google refresh tokeni dəyişmir): invalid_grant, invalid_client — issue.
//   TikTok    yeniləmə EDİLMİR (TikTok hər yeniləmədə yeni refresh token verir — yoxlama yükləyicinin zəncirini poza bilər): vəziyyətdəki
//             şifrəli zəncirin müddətinə baxılır (tiktok.yml-in vəziyyəti — budaq və ya keş). Zəncir yoxdur — issue; 14 gün qalıb — issue.
//   Telegram  getMe: 401 — issue.
// Sirri olmayan platforma ötürülür. Şəbəkə xətası qərar vermir. Tokenlər jurnala düşmür.
"use strict";
const fs = require("fs");
const SQ = require("./saglamliq.cjs");

const GUN = 86400e3, XEBERDARLIQ_GUN = 14;
const LIMIT = new Set([4, 17, 32, 613]);
const tarix = sec => new Date(sec * 1000).toISOString().slice(0, 10);
const gizle = (s, ...tokenler) => tokenler.filter(t => t && t.length > 8).reduce((m, t) => m.split(t).join("***"), String(s ?? ""));
async function json(r) { try { return await r.json(); } catch { return {}; } }

// → { hal: "saglam" | "xeberdarliq" | "olu" | "limit" | "bilinmir" | "yox", metn }
async function facebook(env, f, now) {
  const T = env.FB_PAGE_TOKEN;
  if (!T) return { hal: "yox", metn: "FB_PAGE_TOKEN yoxdur" };
  const ver = env.FB_GRAPH_VERSION || "v27.0";
  try {
    const r = await f(`https://graph.facebook.com/${ver}/debug_token?input_token=${encodeURIComponent(T)}&access_token=${encodeURIComponent(T)}`, { signal: AbortSignal.timeout(20000) });
    const j = await json(r), e = j?.error || j?.data?.error;
    if (e && LIMIT.has(Number(e.code))) return { hal: "limit", metn: `Meta-nın sorğu həddi (#${e.code}) — token bu dəfə yoxlanmadı (tokenin xətası deyil)` };
    const d = j?.data;
    if (!d) return { hal: "bilinmir", metn: `debug_token cavab vermədi (${gizle(e?.message || `HTTP ${r.status}`, T).slice(0, 160)})` };
    if (d.is_valid !== true) return { hal: "olu", metn: `Facebook tokeni etibarsızdır: ${gizle(e?.message || "is_valid=false", T).slice(0, 200)}. Video, profillərdə paylaşım, son dəqiqə və tıxac Facebook/Instagram-a getmir. Yeni səhifə açarı: docs/sosial-paylasma.md.` };
    for (const [ad, t] of [["müddəti", Number(d.expires_at) || 0], ["məlumat girişi (data access)", Number(d.data_access_expires_at) || 0]]) {
      if (t > 0 && t * 1000 <= now) return { hal: "olu", metn: `Facebook tokeninin ${ad} ${tarix(t)} tarixində bitib. Yeni səhifə açarı: docs/sosial-paylasma.md.` };
      if (t > 0 && t * 1000 - now < XEBERDARLIQ_GUN * GUN) return { hal: "xeberdarliq", metn: `Facebook tokeninin ${ad} ${tarix(t)} tarixində bitir (${Math.ceil((t * 1000 - now) / GUN)} gün qalıb). Bitməmiş yeniləyin: docs/sosial-paylasma.md.` };
    }
    return { hal: "saglam", metn: "Facebook tokeni etibarlıdır" };
  } catch (e) { return { hal: "bilinmir", metn: `Facebook yoxlanmadı (${gizle(e?.message || e, T).slice(0, 120)})` }; }
}

async function youtube(env, f) {
  if (!env.YOUTUBE_CLIENT_ID || !env.YOUTUBE_CLIENT_SECRET || !env.YOUTUBE_REFRESH_TOKEN) return { hal: "yox", metn: "YouTube sirləri yoxdur" };
  try {
    const r = await f("https://oauth2.googleapis.com/token", { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ client_id: env.YOUTUBE_CLIENT_ID, client_secret: env.YOUTUBE_CLIENT_SECRET, refresh_token: env.YOUTUBE_REFRESH_TOKEN, grant_type: "refresh_token" }).toString(),
      signal: AbortSignal.timeout(20000) });
    const j = await json(r);
    if (j?.access_token) return { hal: "saglam", metn: "YouTube tokeni işləyir" };
    const kod = String(j?.error || `http_${r.status}`);
    if (kod === "invalid_grant") return { hal: "olu", metn: "YouTube refresh tokeni etibarsızdır (invalid_grant): layihə «Testing» rejimindədirsə token 7 gündə köhnəlir, icazə götürülübsə və ya 6 ay işlənməyibsə də. Videolar YouTube-a getmir. Yenisi: docs/youtube.md «Token köhnələndə»." };
    if (/^(invalid_client|unauthorized_client)$/.test(kod)) return { hal: "olu", metn: `YouTube klienti yanlışdır (${kod}): YOUTUBE_CLIENT_ID/YOUTUBE_CLIENT_SECRET və ya token başqa klientlə alınıb (docs/youtube.md).` };
    return { hal: "bilinmir", metn: `Google cavab vermədi (${kod})` };
  } catch (e) { return { hal: "bilinmir", metn: `YouTube yoxlanmadı (${String(e?.message || e).slice(0, 120)})` }; }
}

// stateFile: tiktok.yml-in vəziyyəti (iş axını budaqdan və ya keşdən bərpa edir). Zəncir yalnız oxunur, yenilənmir.
function tiktok(env, stateFile, now) {
  if (!env.TIKTOK_CLIENT_KEY || !env.TIKTOK_CLIENT_SECRET) return { hal: "yox", metn: "TikTok sirləri yoxdur" };
  let state = null;
  try { state = JSON.parse(fs.readFileSync(stateFile, "utf8")); } catch {}
  if (!state) return { hal: "bilinmir", metn: "TikTok-un vəziyyəti oxunmadı (budaq və keş yoxdur)" };
  if (!state.auth) return env.TIKTOK_REFRESH_TOKEN ? { hal: "bilinmir", metn: "vəziyyətdə token zənciri yoxdur — yükləyici sirrdəki TIKTOK_REFRESH_TOKEN ilə yoxlayacaq" }
    : { hal: "olu", metn: "TikTok-un token zənciri yoxdur və TIKTOK_REFRESH_TOKEN da yoxdur: TikTok yenidən qoşulmalıdır (docs/tiktok.md «Qoşulma»). Videolar TikTok-a getmir." };
  const auth = require("./tiktok.cjs").unseal(state.auth, env.TIKTOK_CLIENT_SECRET);
  if (!auth) return { hal: "bilinmir", metn: "token zənciri açılmadı (TIKTOK_CLIENT_SECRET dəyişib?)" };
  const qalir = (Number(auth.refreshUntil) || 0) * 1000 - now;
  if (qalir <= 0) return { hal: "olu", metn: `TikTok refresh tokeninin müddəti ${tarix(auth.refreshUntil)} tarixində bitib: yenidən qoşulun (docs/tiktok.md «Qoşulma»).` };
  if (qalir < XEBERDARLIQ_GUN * GUN) return { hal: "xeberdarliq", metn: `TikTok refresh tokeninin müddəti ${tarix(auth.refreshUntil)} tarixində bitir (${Math.ceil(qalir / GUN)} gün qalıb): yenidən qoşulun (docs/tiktok.md «Qoşulma»).` };
  return { hal: "saglam", metn: `TikTok zənciri ${tarix(auth.refreshUntil)}-ə qədər keçərlidir` };
}

async function telegram(env, f) {
  const T = env.TELEGRAM_BOT_TOKEN;
  if (!T) return { hal: "yox", metn: "TELEGRAM_BOT_TOKEN yoxdur" };
  try {
    const r = await f(`https://api.telegram.org/bot${T}/getMe`, { signal: AbortSignal.timeout(15000) });
    const j = await json(r);
    if (j?.ok) return { hal: "saglam", metn: `Telegram botu @${j.result?.username || "?"}` };
    if (r.status === 401 || j?.error_code === 401) return { hal: "olu", metn: "Telegram bot tokeni etibarsızdır (401): kanal, Telegram botu (izlə) və sahibə xəbərdarlıqlar getmir. Yeni token @BotFather-dən." };
    return { hal: "bilinmir", metn: `Telegram cavab vermədi (HTTP ${r.status})` };
  } catch (e) { return { hal: "bilinmir", metn: `Telegram yoxlanmadı (${gizle(e?.message || e, T).slice(0, 120)})` }; }
}

const PLATFORMA = { facebook: "Facebook", youtube: "YouTube", tiktok: "TikTok", telegram: "Telegram" };
async function yoxla({ env = process.env, f = globalThis.fetch, now = Date.now(), log = console.log, stateFile = env.TIKTOK_STATE || ".tiktok/state.json", quru = env.TOKEN_QURU === "1" } = {}) {
  const net = { facebook: await facebook(env, f, now), youtube: await youtube(env, f), tiktok: tiktok(env, stateFile, now), telegram: await telegram(env, f) };
  const out = {};
  for (const [k, n] of Object.entries(net)) {
    const ad = `Token: ${PLATFORMA[k]}`;
    const problem = n.hal === "olu" || n.hal === "xeberdarliq" ? `${n.metn}\n\nBu issue avtomatik açılıb (token-yoxla.yml, 6 saatda bir). Token düzələndə özü bağlanacaq.` : "";
    log(`${n.hal === "olu" ? "::error::" : n.hal === "xeberdarliq" ? "::warning::" : ""}token ${PLATFORMA[k]}: ${n.hal} — ${n.metn}`);
    let issue = null;
    if (!quru && (problem || n.hal === "saglam")) {
      issue = await SQ.bildir(env, { ad, problem, berpa: `Bərpa olundu: ${n.metn}.` }, f).catch(e => { log(`::warning::token ${PLATFORMA[k]}: issue — ${e.message}`); return null; });
    }
    out[k] = { ...n, issue: issue?.hal || "" };
  }
  return out;
}

module.exports = { facebook, youtube, tiktok, telegram, yoxla, XEBERDARLIQ_GUN };
if (require.main === module) yoxla().then(out => {
  const fs2 = require("fs");
  if (process.env.GITHUB_STEP_SUMMARY) fs2.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `| Platforma | Hal | Qeyd |\n|---|---|---|\n${Object.entries(out).map(([k, v]) => `| ${PLATFORMA[k]} | ${v.hal} | ${v.metn} |`).join("\n")}\n`);
  if (Object.values(out).some(v => v.hal === "olu")) process.exitCode = 1;
}).catch(e => { console.log(`::warning::token yoxlaması: ${String(e?.message || e).slice(0, 200)}`); });
