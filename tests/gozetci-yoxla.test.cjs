// Qarşılıqlı nəzarət (.github/scripts/gozetci-yoxla.cjs, watchdog.yml; koordinator, 2026-12-03, Codex rəyi): GitHub-dakı nəzarətçi
// gözətçinin (Cloudflare Worker) status ünvanından «sonYoxlama»-nı oxuyur; 30 dəqiqədən çox susubsa «[sağlamlıq] Gözətçi susur».
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"), path = require("node:path");
const G = require("../.github/scripts/gozetci-yoxla.cjs");

const NOW = Date.parse("2026-12-03T10:00:00Z"), URL = "https://gozetci.ornek.workers.dev";
const ago = m => new Date(NOW - m * 60e3).toISOString();
const cavab = (status, j) => ({ ok: status < 300, status, json: async () => j });
const worker = j => async u => { assert.equal(u, URL); return typeof j === "number" ? cavab(j, {}) : j instanceof Error ? Promise.reject(j) : cavab(200, j); };

test("gözətçi-yoxla: silent for more than 30 minutes or no run time — a problem; a fresh run — fine; an unreachable page changes nothing", async () => {
  assert.deepEqual(await G.hokm({ url: "", now: NOW }), { atla: "GOZETCI_URL yoxdur — gözətçi hələ yüklənməyib" });
  let h = await G.hokm({ url: URL, now: NOW, f: worker({ sonYoxlama: ago(4), kv: true }) });
  assert.deepEqual(h, { problem: "", sonYoxlama: ago(4), deq: 4, dns: null }, "DNS keçidi qurulmayıb — onun hökmü yoxdur");
  assert.equal((await G.hokm({ url: URL, now: NOW, f: worker({ sonYoxlama: ago(30) }) })).problem, "", "30 dəqiqə — hələ susma deyil");
  h = await G.hokm({ url: URL, now: NOW, f: worker({ sonYoxlama: ago(31) }) });
  assert.match(h.problem, /^Gözətçi \(Cloudflare Worker «gozetci»\) 31 dəqiqədir işləmir: son yoxlama 2026-12-03T09:29:00\.000Z/);
  h = await G.hokm({ url: URL, now: NOW, f: worker({ sonYoxlama: null, kv: false }) });
  assert.match(h.problem, /son işinin vaxtını vermir: status ünvanında «sonYoxlama» yoxdur — KV \(GOZETCI\) bağlanmayıb/);
  assert.deepEqual(await G.hokm({ url: URL, now: NOW, f: worker(503) }), { atla: "status ünvanı HTTP 503" });
  assert.match((await G.hokm({ url: URL, now: NOW, f: worker(new Error("timeout")) })).atla, /status ünvanı açılmadı \(timeout\)/);
});

test("gözətçi-yoxla: the issue opens once while the Worker is silent and closes itself when it runs again", async () => {
  const issues = [], log = [];
  const f = async (u, o = {}) => {
    if (u === URL) return cavab(200, { sonYoxlama: f.son });
    log.push(`${o.method || "GET"} ${u.replace("https://api.github.com/repos/8ulduz/8ulduz", "")}`);
    if (u.includes("/issues?state=open")) return cavab(200, issues.filter(i => i.state === "open"));
    if (/\/issues$/.test(u)) { const i = { number: 70 + issues.length, title: JSON.parse(o.body).title, state: "open" }; issues.push(i); return cavab(201, i); }
    if (/\/issues\/\d+\/comments$/.test(u)) return cavab(201, {});
    if (/\/issues\/\d+$/.test(u)) { issues.find(i => u.endsWith(`/${i.number}`)).state = JSON.parse(o.body).state; return cavab(200, {}); }
    throw new Error(`gözlənilməz: ${u}`);
  };
  const env = { GOZETCI_URL: URL, GH_TOKEN: "t", GITHUB_REPOSITORY: "8ulduz/8ulduz" };
  f.son = new Date(Date.now() - 45 * 60e3).toISOString();
  let r = await G.main(env, f);
  assert.equal(r.issue.hal, "acildi");
  assert.equal(issues[0].title, "[sağlamlıq] Gözətçi susur");
  r = await G.main(env, f);
  assert.equal(r.issue.hal, "aciq", "ikinci issue açılmır");
  f.son = new Date(Date.now() - 2 * 60e3).toISOString();
  r = await G.main(env, f);
  assert.equal(r.issue.hal, "baglandi");
  assert.equal(issues[0].state, "closed");
  assert.equal(issues.length, 1);
});

test("gözətçi-yoxla: watchdog.yml runs it only when GOZETCI_URL is set, never breaks the chain, before the next check is started", () => {
  const wf = fs.readFileSync(path.join(__dirname, "../.github/workflows/watchdog.yml"), "utf8");
  const i = wf.indexOf("      - name: Gözətçinin skripti"), j = wf.indexOf("      - name: Gözətçini yoxla (qarşılıqlı nəzarət)"), k = wf.indexOf("      - name: Növbəti yoxlamanı başlat");
  assert.ok(i > 0 && j > i && k > j, "addımlar zəncirin son addımından əvvəldir");
  const blok = wf.slice(i, k);
  assert.equal((blok.match(/if: \$\{\{ !cancelled\(\) && vars\.GOZETCI_URL != '' \}\}/g) || []).length, 2, "Worker yüklənməyibsə checkout da yoxdur");
  assert.equal((blok.match(/continue-on-error: true/g) || []).length, 2);
  assert.match(blok, /sparse-checkout: \|\n\s+\.github\/scripts\/gozetci-yoxla\.cjs\n\s+\.github\/scripts\/saglamliq\.cjs\n/);
  assert.match(blok, /GOZETCI_URL: \$\{\{ vars\.GOZETCI_URL \}\}/);
  assert.match(blok, /run: node \.github\/scripts\/gozetci-yoxla\.cjs/);
  assert.match(blok, /sparse-checkout-cone-mode: false\n\s+persist-credentials: false/, "checkout açarı diskdə saxlamır");
});

test("gözətçi-yoxla: while the site is on the standby (DNS switch) «[sağlamlıq] Sayt ehtiyat serverdədir» stays open; it closes when the site is back", async () => {
  assert.equal(G.dnsHokm({ aktiv: false }), null);
  assert.match(G.dnsHokm({ aktiv: true, hal: "ehtiyat", sonKecid: ago(25), kecidler24: 1 }, NOW).problem, /DNS qeydini ehtiyat serverə \(Hetzner\) çevirib — 2026-12-03T09:35:00\.000Z, 25 dəqiqə əvvəl\. Son 24 saatda keçid: 1/);
  const issues = [];
  const f = async (u, o = {}) => {
    if (u === URL) return cavab(200, { sonYoxlama: new Date().toISOString(), dns: f.dns });
    if (u.includes("/issues?state=open")) return cavab(200, issues.filter(i => i.state === "open"));
    if (/\/issues$/.test(u)) { const i = { number: 90 + issues.length, title: JSON.parse(o.body).title, state: "open" }; issues.push(i); return cavab(201, i); }
    if (/\/issues\/\d+\/comments$/.test(u)) return cavab(201, {});
    if (/\/issues\/\d+$/.test(u)) { issues.find(i => u.endsWith(`/${i.number}`)).state = JSON.parse(o.body).state; return cavab(200, {}); }
    throw new Error(`gözlənilməz: ${u}`);
  };
  const env = { GOZETCI_URL: URL, GH_TOKEN: "t", GITHUB_REPOSITORY: "8ulduz/8ulduz" };
  f.dns = { aktiv: true, hal: "ehtiyat", sonKecid: new Date().toISOString(), kecidler24: 1 };
  let r = await G.main(env, f);
  assert.equal(r.dnsIssue.hal, "acildi");
  assert.deepEqual(issues.map(i => i.title), ["[sağlamlıq] Sayt ehtiyat serverdədir"], "gözətçi işləyir — «susur» issue-su yoxdur");
  f.dns = { aktiv: true, hal: "github", sonQayit: new Date().toISOString() };
  r = await G.main(env, f);
  assert.equal(r.dnsIssue.hal, "baglandi");
  assert.equal(issues[0].state, "closed");
});
