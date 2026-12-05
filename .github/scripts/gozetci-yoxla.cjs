// Gözətçinin özü susurmu — qarşılıqlı nəzarət (koordinator, 2026-12-03, Codex rəyi: «Worker hər işdə öz son vaxtını status endpoint-ində
// versin; GitHub-dakı watchdog onu oxusun, Worker 30 dəqiqədən çox susubsa "[sağlamlıq] Gözətçi susur" issue-su açsın; Healthchecks.io
// kimi yeni hesab açılmasın»). Gözətçi (.github/gozetci-worker/worker.js) GitHub-ı yoxlayır, bu skript isə gözətçini: biri dayansa
// digəri xəbər verir.
//
// watchdog.yml çağırır (yalnız Variables → GOZETCI_URL verilibsə — Worker yüklənməyibsə addım ötürülür). Status ünvanı açılmasa (şəbəkə,
// Cloudflare-in bir anlıq xətası) issue dəyişmir: susma yalnız Worker-in öz «sonYoxlama» vaxtından bilinir. GitHub API: issue siyahısı
// (saglamliq.cjs bildir), lazım olanda bir yazı.
"use strict";

const DEQ = 60e3, SUSMA_DEQ = 30;
const AD = "Gözətçi susur";
const NE_ETMELI = "Nə etməli: Cloudflare panelində Workers & Pages → gozetci → Settings → Triggers-də cron (`*/5 * * * *`) olduğunu və Logs-da xəta olmadığını yoxlayın (docs/gozetci-worker.md). Worker yenidən işləyəndə bu issue özü bağlanır.";

// → { atla: səbəb } (hökm yoxdur — issue dəyişmir) və ya { problem: "" | mətn, sonYoxlama }
async function hokm({ url, now = Date.now(), f = globalThis.fetch, susma = SUSMA_DEQ } = {}) {
  if (!url) return { atla: "GOZETCI_URL yoxdur — gözətçi hələ yüklənməyib" };
  let j;
  try {
    const r = await f(url, { signal: AbortSignal.timeout(15000), headers: { "user-agent": "8ulduz-nezaretci" } });
    if (!r.ok) return { atla: `status ünvanı HTTP ${r.status}` };
    j = await r.json();
  } catch (e) { return { atla: `status ünvanı açılmadı (${String(e?.message || e).slice(0, 80)})` }; }
  const dns = dnsHokm(j?.dns, now);
  const t = Date.parse(j?.sonYoxlama || "");
  if (!Number.isFinite(t)) {
    return { problem: `Gözətçi (Cloudflare Worker «gozetci») son işinin vaxtını vermir: status ünvanında «sonYoxlama» yoxdur${j?.kv === false ? " — KV (GOZETCI) bağlanmayıb" : ""}.\n\n${NE_ETMELI}`, sonYoxlama: null, dns };
  }
  const deq = Math.floor((now - t) / DEQ);
  if (deq > susma) return { problem: `Gözətçi (Cloudflare Worker «gozetci») ${deq} dəqiqədir işləmir: son yoxlama ${new Date(t).toISOString()}. O, GitHub-dan kənar yeganə yoxlayıcıdır — susursa, GitHub dayananda heç kim xəbər tutmaz.\n\n${NE_ETMELI}`, sonYoxlama: j.sonYoxlama, dns };
  return { problem: "", sonYoxlama: j.sonYoxlama, deq, dns };
}
// DNS keçidi (worker.js dnsAddim): sayt ehtiyat serverdədirsə «[sağlamlıq] Sayt ehtiyat serverdədir» açıq qalır, qayıdışda bağlanır.
// Worker-in tokeni issue yaza bilmir, ona görə issue buradan. DNS keçidi qurulmayıbsa (aktiv: false) — hökm yoxdur.
const DNS_AD = "Sayt ehtiyat serverdədir";
function dnsHokm(dns, now = Date.now()) {
  if (!dns?.aktiv) return null;
  if (dns.hal !== "ehtiyat") return { problem: "", berpa: `Bərpa olundu: sayt GitHub-a qaytarıldı${dns.sonQayit ? ` (${dns.sonQayit})` : ""}.` };
  const deq = dns.sonKecid ? Math.floor((now - Date.parse(dns.sonKecid)) / DEQ) : null;
  return { problem: `GitHub-dakı lent dayandığı üçün gözətçi (Cloudflare Worker «gozetci») 8ulduz.az-ın DNS qeydini ehtiyat serverə (Hetzner) çevirib${dns.sonKecid ? ` — ${dns.sonKecid}, ${deq} dəqiqə əvvəl` : ""}. Son 24 saatda keçid: ${dns.kecidler24 ?? "?"}.\n\nSayt ehtiyat serverin öz yeniləyicisi ilə işləyir (xəbər dəqiqədə bir yenilənir, qırmızı xətt filtri eynidir). GitHub-dakı lent 30 dəqiqə sabit olanda gözətçi qeydi özü geri qaytarır və bu issue bağlanır. Əl ilə heç nə etmək lazım deyil; tələsik geri qaytarmaq üçün: docs/gozetci-worker.md, «DNS keçidi».` };
}

async function main(env = process.env, f = globalThis.fetch) {
  const h = await hokm({ url: env.GOZETCI_URL, f });
  if (h.atla) { console.log(`gözətçi: yoxlanmadı — ${h.atla}`); return h; }
  const S = require("./saglamliq.cjs");
  const n = await S.bildir(env, { ad: AD, problem: h.problem, berpa: `Bərpa olundu: gözətçi yenidən işləyir (son yoxlama ${h.sonYoxlama}).` }, f);
  console.log(h.problem ? `::warning::gözətçi susur — issue ${n.hal}${n.nomre ? ` #${n.nomre}` : ""}` : `gözətçi: işləyir, son yoxlama ${h.deq} dəq əvvəl${n.hal === "baglandi" ? ` (issue #${n.nomre} bağlandı)` : ""}`);
  let d = null;
  if (h.dns) {
    d = await S.bildir(env, { ad: DNS_AD, problem: h.dns.problem, berpa: h.dns.berpa }, f);
    if (h.dns.problem) console.log(`::warning::sayt ehtiyat serverdədir (DNS keçidi) — issue ${d.hal}${d.nomre ? ` #${d.nomre}` : ""}`);
    else if (d.hal === "baglandi") console.log(`sayt GitHub-a qayıdıb — issue #${d.nomre} bağlandı`);
  }
  return { ...h, issue: n, dnsIssue: d };
}

module.exports = { hokm, dnsHokm, main, AD, DNS_AD, SUSMA_DEQ };
if (require.main === module) main().catch(e => { console.log(`::warning::gözətçi yoxlanmadı: ${String(e?.message || e).slice(0, 160)}`); });
