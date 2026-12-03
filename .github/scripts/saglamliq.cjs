// «[sağlamlıq]» issue-ları (2026-12-03 auditi, docs/proses-xeritesi.md boşluq 1): prosesin nasazlığı yalnız jurnalda qalmasın. Hər yoxlama
// öz adı ilə bir issue saxlayır: problem varsa və açıq issue yoxdursa açılır (sahibə e-poçt gedir), problem aradan qalxanda özü bağlanır.
// Eyni problem üçün ikinci issue açılmır. GitHub API: bir siyahı sorğusu, lazım olanda bir yazı. Xəta işi dayandırmır (çağıran udur).
//
// Bash-dakı eyni qayda: watchdog.yml «GitHub vəziyyəti», «GitHub API büdcəsi».
"use strict";

const PREFIKS = "[sağlamlıq]";
const basliqOf = ad => `${PREFIKS} ${ad}`;

async function gh(env, f, yol, init = {}) {
  const r = await f(`${env.GITHUB_API_URL || "https://api.github.com"}/repos/${env.GITHUB_REPOSITORY || "8ulduz/8ulduz"}${yol}`, {
    ...init, signal: AbortSignal.timeout(20000),
    headers: { "user-agent": "8ulduz-saglamliq", accept: "application/vnd.github+json", "content-type": "application/json", authorization: `Bearer ${env.GH_TOKEN || env.GITHUB_TOKEN}` } });
  if (!r.ok) throw new Error(`GitHub ${r.status} (${yol.split("?")[0]})`);
  return r.status === 204 ? null : r.json();
}

// ad: «Video getmir»; problem: boş deyilsə — issue-nun mətni (nə baş verib, nə avtomatik edilir); boşdursa — hər şey qaydasındadır.
// Qaytarır: { hal: "acildi" | "aciq" | "baglandi" | "yaxsi", nomre }.
async function bildir(env, { ad, problem, berpa = "Bərpa olundu." }, f = globalThis.fetch) {
  const basliq = basliqOf(ad);
  const aciq = ((await gh(env, f, "/issues?state=open&per_page=100")) || []).find(i => i.title === basliq && !i.pull_request);
  if (problem) {
    if (aciq) return { hal: "aciq", nomre: aciq.number };
    const yeni = await gh(env, f, "/issues", { method: "POST", body: JSON.stringify({ title: basliq, body: String(problem).slice(0, 60000) }) });
    return { hal: "acildi", nomre: yeni?.number };
  }
  if (!aciq) return { hal: "yaxsi" };
  await gh(env, f, `/issues/${aciq.number}/comments`, { method: "POST", body: JSON.stringify({ body: berpa }) });
  await gh(env, f, `/issues/${aciq.number}`, { method: "PATCH", body: JSON.stringify({ state: "closed", state_reason: "completed" }) });
  return { hal: "baglandi", nomre: aciq.number };
}

module.exports = { bildir, basliqOf, PREFIKS };
