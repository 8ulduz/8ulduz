// GitHub-dan kənar gözətçi (.github/gozetci-worker/worker.js, Cloudflare Workers; 2026-12-03 auditi, docs/proses-xeritesi.md boşluq 1;
// koordinatorun düzəlişləri Codex rəyindən, 2026-12-03). Şəbəkə yoxdur: raw, sayt, githubstatus, GitHub API, Telegram və KV saxtadır.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"), path = require("node:path"), { pathToFileURL } = require("node:url");
const load = () => import(pathToFileURL(path.join(__dirname, "..", ".github/gozetci-worker/worker.js")).href);

const NOW = Date.parse("2026-12-03T10:00:00Z"), DEQ = 60e3, GUN = 24 * 60 * DEQ;
const cavab = (status, j, h = {}) => ({ ok: status < 300, status, json: async () => j, headers: { get: k => h[k.toLowerCase()] ?? null } });
const ago = (m, now = NOW) => new Date(now - m * DEQ).toISOString();
// raw/sayt: { checked, attempted } dəqiqə əvvəl; xeta: HTTP kodu; "atir": şəbəkə xətası.
function dunya({ raw = { checked: 2 }, sayt = { checked: 2 }, actions = "operational", insident = null, runs = {}, token = { status: 200, bitir: "2027-12-01 00:00:00 UTC" }, now = NOW, ehtiyat = { checked: 1 }, cf = [], cfXeta = null } = {}) {
  let nid = 0, silSay = 0;   // cfXeta: { DELETE: [n] } — n-ci DELETE 500 verir (yarımçıq keçid)
  const log = [];
  const st = s => (s === "atir" ? null : typeof s === "number" ? cavab(s, {}) : cavab(200, { checkedAt: s.checked == null ? undefined : ago(s.checked, now), attemptedAt: ago(s.attempted ?? s.checked ?? 0, now) }));
  const f = async (u, o = {}) => {
    log.push(`${o.method || "GET"} ${u}`);
    if (u.startsWith("https://raw.githubusercontent.com/8ulduz/8ulduz/live/data/status.json?t=")) { const r = st(raw); if (!r) throw new Error("bağlantı kəsildi"); return r; }
    if (u.startsWith("https://8ulduz.az/data/status.json?m=")) { const r = st(sayt); if (!r) throw new Error("bağlantı kəsildi"); return r; }
    if (u === "https://www.githubstatus.com/api/v2/summary.json") return cavab(200, { components: [{ name: "Actions", status: actions }], incidents: insident ? [insident] : [] });
    if (u.startsWith("https://api.github.com/")) assert.equal(o.headers.authorization, "Bearer gh-tok");
    const m = u.match(/\/actions\/workflows\/([a-z]+\.yml)\/runs\?per_page=10$/);
    if (m) return cavab(200, { workflow_runs: runs[m[1]] || [] });
    if (/\/actions\/runs\/\d+\/cancel$/.test(u)) return cavab(202, null);
    if (u.endsWith("/dispatches")) { assert.deepEqual(JSON.parse(o.body), { ref: "main" }); return cavab(204, null); }
    if (u.endsWith("/actions/workflows?per_page=1")) return cavab(token.status, {}, token.bitir ? { "github-authentication-token-expiration": token.bitir } : {});
    if (u.startsWith("http://ehtiyat.8ulduz.az/data/status.json?m=")) { const r = st(ehtiyat); if (!r) throw new Error("ehtiyat"); return r; }
    const z = u.match(/^https:\/\/api\.cloudflare\.com\/client\/v4\/zones\/Z1\/dns_records(\/[a-z0-9]+)?(\?.*)?$/);
    if (z) {
      assert.equal(o.headers.authorization, "Bearer CF");
      if (cf === "xeta") return cavab(500, { success: false, errors: [{ message: "internal" }] });
      const id = z[1]?.slice(1), m2 = o.method || "GET", ok = cavab(200, { success: true, result: {} });
      if (m2 === "GET") return cavab(200, { success: true, result: cf.map(x => ({ ...x, name: "8ulduz.az" })).concat([{ id: "mx", type: "MX", name: "8ulduz.az", content: "mail" }]) });
      if (m2 === "PATCH") { Object.assign(cf.find(x => x.id === id), JSON.parse(o.body)); return ok; }
      if (m2 === "POST") { cf.push({ id: `n${nid++}`, ...JSON.parse(o.body) }); return ok; }
      if (m2 === "DELETE") { if (cfXeta?.DELETE?.includes(++silSay)) return cavab(500, { success: false, errors: [{ message: "internal" }] }); cf.splice(cf.findIndex(x => x.id === id), 1); return ok; }
    }
    if (u.startsWith("https://api.telegram.org/botTG/sendMessage")) { log.push(`TG ${JSON.parse(o.body).text}`); return cavab(200, { ok: true }); }
    throw new Error(`gözlənilməz: ${u}`);
  };
  return { f, log, post: () => log.filter(l => l.startsWith("POST https://api.github.com")).map(l => l.replace(/^POST https:\/\/api\.github\.com\/repos\/8ulduz\/8ulduz/, "")),
    tg: () => log.filter(l => l.startsWith("TG ")).join("\n") };
}
function kv(v) {
  const m = new Map(v ? [["veziyyet", JSON.stringify(v)]] : []), yazi = [];
  return { get: async k => m.get(k) ?? null, put: async (k, x) => { yazi.push(k); m.set(k, x); }, oxu: () => JSON.parse(m.get("veziyyet") || "null"), yazi };
}
const ENV = { GH_DISPATCH_TOKEN: "gh-tok", TELEGRAM_BOT_TOKEN: "TG", SAHIB_TELEGRAM: "5" };
const TOKEN_TEZE = { token: { t: ago(60), ok: true, bitir: "2027-12-01T00:00:00.000Z", gunQalir: 362 } };   // bu gün yoxlanıb

test("gözətçi: a fresh feed costs the two status reads and nothing else; the run's time goes to KV", async () => {
  const W = await load(), w = dunya({ raw: { checked: 3 }, sayt: { checked: 4 } }), K = kv(TOKEN_TEZE);
  const r = await W.yoxla({ env: { ...ENV, GOZETCI: K }, f: w.f, now: NOW });
  assert.equal(r.dayanib, false);
  assert.equal(r.yas, 3, "təzə mənbə götürülür");
  assert.equal(w.log.length, 2, "yalnız live budağı və sayt (GitHub API deyil)");
  assert.equal(K.oxu().sonYoxlama, new Date(NOW).toISOString());
});

test("gözətçi (Codex 2): a fresh attemptedAt does not hide a failed publication — the last SUCCESSFUL one (checkedAt) decides", async () => {
  const W = await load(), w = dunya({ raw: { checked: 40, attempted: 1 }, sayt: { checked: 41, attempted: 1 } });
  const r = await W.yoxla({ env: ENV, f: w.f, now: NOW });
  assert.equal(r.dayanib, true);
  assert.equal(r.yas, 40);
  assert.equal(r.baslat.hal, "dispatch");
});

test("gözətçi (Codex 1): live unreadable — a warning goes and the site is checked on its own; both unreadable — warned and the chains still looked after", async () => {
  const W = await load();
  let w = dunya({ raw: 503, sayt: { checked: 2 } });
  let r = await W.yoxla({ env: ENV, f: w.f, now: NOW });
  assert.equal(r.dayanib, false, "sayt təzədir — dayanma yoxdur");
  assert.deepEqual(r.raw, { yas: null, sebeb: "HTTP 503" });
  assert.equal(r.sayt.yas, 2);
  assert.match(w.tg(), /live budağının status\.json-u oxunmur \(HTTP 503\); sayt ayrıca yoxlandı — son nəşr 2 dəqiqə əvvəl/);
  assert.deepEqual(w.post(), []);
  // live oxunmur, sayt köhnədir — bərpa olunur (əvvəl raw oxunmayanda heç nə edilmirdi).
  w = dunya({ raw: "atir", sayt: { checked: 30 }, runs: {} });
  r = await W.yoxla({ env: ENV, f: w.f, now: NOW });
  assert.equal(r.dayanib, true);
  assert.deepEqual(w.post(), ["/actions/workflows/update.yml/dispatches", "/actions/workflows/watchdog.yml/dispatches"]);
  // heç biri oxunmur: xəbərdarlıq; zəncirlərə iş siyahısı ilə baxılır (gedən iş varsa toxunulmur).
  w = dunya({ raw: "atir", sayt: 404, runs: { "update.yml": [{ id: 7, status: "in_progress", run_started_at: ago(10), created_at: ago(10) }] } });
  r = await W.yoxla({ env: ENV, f: w.f, now: NOW });
  assert.equal(r.oxunmur, true);
  assert.equal(r.dayanib, false);
  assert.match(w.tg(), /lentin vəziyyəti oxunmur — live budağı: oxunmadı \(bağlantı kəsildi\); sayt: HTTP 404/);
  assert.deepEqual(w.post(), ["/actions/workflows/watchdog.yml/dispatches"], "yeniləmə işi gedir — yalnız nəzarətçi");
  // live təzə, sayt köhnə — yayım ilişib (xəbərdarlıq, dispatch yox).
  w = dunya({ raw: { checked: 1 }, sayt: { checked: 25 } });
  r = await W.yoxla({ env: ENV, f: w.f, now: NOW });
  assert.equal(r.saytGeri, true);
  assert.equal(r.dayanib, false);
  assert.match(w.tg(), /live budağı 1 dəqiqə əvvəl yenilənib, sayt isə 25 dəqiqə köhnədir/);
});

test("gözətçi (Codex 3): each chain is recovered on its own — a stuck in_progress run is cancelled by the Worker, a live one in the other chain blocks nothing", async () => {
  const W = await load();
  let w = dunya({ raw: { checked: 20 }, sayt: { checked: 20 }, runs: {
    "update.yml": [{ id: 11, status: "in_progress", run_started_at: ago(80), created_at: ago(81) }],
    "watchdog.yml": [{ id: 21, status: "in_progress", run_started_at: ago(3), created_at: ago(3) }] } });
  let r = await W.yoxla({ env: ENV, f: w.f, now: NOW });
  assert.deepEqual(w.post(), ["/actions/runs/11/cancel", "/actions/workflows/update.yml/dispatches"]);
  assert.match(r.baslat.sebeb, /update\.yml: ilişmiş iş 11 \(gedir 80 dəq\) ləğv edildi; dispatch edildi \(bərpa təzə nəşrlə təsdiqlənəcək\); watchdog\.yml: iş 21 gedir \(3 dəq\)/);
  // Əvvəl: gedən yeniləmə işi hər iki dispatch-ı bloklayırdı. İndi nəzarətçi zənciri ayrıca başladılır.
  w = dunya({ raw: { checked: 20 }, sayt: { checked: 20 }, runs: { "update.yml": [{ id: 12, status: "in_progress", run_started_at: ago(30), created_at: ago(30) }] } });
  r = await W.yoxla({ env: ENV, f: w.f, now: NOW });
  assert.deepEqual(w.post(), ["/actions/workflows/watchdog.yml/dispatches"]);
  // 15 dəqiqədən çox növbədə qalan iş də ilişmişdir; 10 dəqiqəlik növbə — gözlənilir.
  w = dunya({ raw: { checked: 20 }, sayt: { checked: 20 }, runs: { "update.yml": [{ id: 13, status: "queued", created_at: ago(16) }], "watchdog.yml": [{ id: 22, status: "queued", created_at: ago(10) }] } });
  await W.yoxla({ env: ENV, f: w.f, now: NOW });
  assert.deepEqual(w.post(), ["/actions/runs/13/cancel", "/actions/workflows/update.yml/dispatches"]);
});

test("gözətçi: repeated dispatches back off — 5, 10, 20, 40, then 60 minutes after the stall began; requests carry a timeout", async () => {
  const W = await load(), bas = NOW - 120 * DEQ, d = m => ({ id: m, status: "completed", event: "workflow_dispatch", created_at: ago(m) });
  const hal = async runs => { const w = dunya({ runs: { "update.yml": runs } }); return (await W.zencir({ REPO: "8ulduz/8ulduz", GH_DISPATCH_TOKEN: "gh-tok", NOVBE_MIN: "15", VAXT_MS: "10000" }, w.f, NOW, "update.yml", 75, bas)).hal; };
  assert.equal(await hal([]), "dispatch");
  assert.equal(await hal([d(3)]), "gozle", "1-ci dispatch-dan sonra 5 dəq");
  assert.equal(await hal([d(6)]), "dispatch");
  assert.equal(await hal([d(8), d(20)]), "gozle", "2-ci-dən sonra 10 dəq");
  assert.equal(await hal([d(11), d(20)]), "dispatch");
  assert.equal(await hal([d(39), d(50), d(60), d(70)]), "gozle", "4-cüdən sonra 40 dəq");
  assert.equal(await hal([d(59), d(65), d(70), d(80), d(90), d(100)]), "gozle", "ən çoxu 60 dəq");
  assert.equal(await hal([d(61), d(65), d(70), d(80), d(90), d(100)]), "dispatch");
  assert.equal(await hal([{ ...d(1), created_at: ago(130) }]), "dispatch", "dayanmadan əvvəlki dispatch sayılmır");
  const signals = [];
  await W.lent({}, async (u, o) => { signals.push(o.signal instanceof AbortSignal); return cavab(200, { checkedAt: ago(1) }); }, NOW);
  assert.deepEqual(signals, [true, true]);
});

test("gözətçi: githubstatus is context only — an incident is named in the message but does not stop recovery", async () => {
  const W = await load();
  const ins = { name: "Disruption with some GitHub services", status: "investigating", impact: "major", components: [{ name: "Actions" }] };
  const w = dunya({ raw: { checked: 17 }, sayt: { checked: 17 }, actions: "partial_outage", insident: ins });
  const r = await W.yoxla({ env: ENV, f: w.f, now: NOW });
  assert.deepEqual(r.github, { actions: "partial_outage", insident: "Disruption with some GitHub services (major)" });
  assert.equal(r.baslat.hal, "dispatch");
  assert.match(w.tg(), /xəbər axını 17 dəqiqədir yenilənmir[\s\S]*GitHub Actions normal deyil \(partial_outage: Disruption with some GitHub services \(major\)\) — bu GitHub-un problemidir/);
  assert.ok(!w.tg().includes("gh-tok"));
});

test("gözətçi: recovery is confirmed by the next fresh publication, not by a successful dispatch", async () => {
  const W = await load(), K = kv(TOKEN_TEZE), env = { ...ENV, GOZETCI: K };
  let w = dunya({ raw: { checked: 20 }, sayt: { checked: 20 } });
  let r = await W.yoxla({ env, f: w.f, now: NOW });
  assert.equal(r.baslat.hal, "dispatch");
  assert.match(r.berpa, /^gözlənilir/);
  assert.deepEqual(K.oxu().dayanma, { bas: NOW - 20 * DEQ, dispatchT: NOW });
  // 5 dəqiqə sonra: dispatch uğurlu idi, amma təzə nəşr yoxdur — bərpa sayılmır.
  const t1 = NOW + 5 * DEQ, dis = { id: 9, status: "completed", event: "workflow_dispatch", created_at: ago(0) };
  w = dunya({ raw: { checked: 25 }, sayt: { checked: 25 }, runs: { "update.yml": [dis], "watchdog.yml": [dis] }, now: t1 });
  r = await W.yoxla({ env, f: w.f, now: t1 });
  assert.equal(r.dayanib, true);
  assert.match(r.berpa, /^gözlənilir/);
  assert.ok(K.oxu().dayanma, "dayanma açıq qalır");
  // 10 dəqiqə sonra təzə nəşr: təsdiq və sahibə mesaj.
  const t2 = NOW + 10 * DEQ;
  w = dunya({ raw: { checked: 1 }, sayt: { checked: 2 }, now: t2 });
  r = await W.yoxla({ env, f: w.f, now: t2 });
  assert.match(r.berpa, /^təsdiqləndi — təzə nəşr 2026-12-03T10:09:00\.000Z, lent ~29 dəqiqə dayanmışdı$/);
  assert.match(w.tg(), /✅ 8ulduz\.az: xəbər axını bərpa olundu — təzə nəşr görüldü, lent ~29 dəqiqə dayanmışdı \(gözətçi zənciri yenidən başlatmışdı\)/);
  assert.equal(K.oxu().dayanma, null);
  assert.equal(K.oxu().berpa.dispatch, true);
});

test("gözətçi: the token is checked once a day — a near expiry or a dead token is told; the status page says token: true only after a real check", async () => {
  const W = await load(), K = kv(), env = { ...ENV, GOZETCI: K };
  let w = dunya({ token: { status: 200, bitir: "2026-12-23 10:00:00 UTC" } });
  let r = await W.yoxla({ env, f: w.f, now: NOW });
  assert.equal(r.token.gunQalir, 20);
  assert.match(w.tg(), /tokenin bitməsinə 20 gün qalıb \(2026-12-23\)/);
  w = dunya();
  await W.yoxla({ env, f: w.f, now: NOW + 5 * DEQ });
  assert.ok(!w.log.some(l => l.includes("/actions/workflows?per_page=1")), "gündə bir dəfə");
  w = dunya({ token: { status: 401 } });
  r = await W.yoxla({ env, f: w.f, now: NOW + GUN });
  assert.equal(r.token.ok, false);
  assert.match(w.tg(), /token işləmir: GET \/actions\/workflows → HTTP 401/);
  // Status səhifəsi: KV-də bugünkü yoxlama yoxdursa bir real yoxlama; sirr yoxdursa token: false, sorğu yoxdur.
  for (const [tok, gozle] of [[{ status: 200, bitir: "2027-12-01 00:00:00 UTC" }, true], [{ status: 401 }, false]]) {
    w = dunya({ token: tok });
    const j = await (await W.statusCavab({ ...ENV, GOZETCI: kv() }, { f: w.f, now: NOW })).json();
    assert.equal(j.token, gozle);
    assert.ok(w.log.some(l => l.includes("/actions/workflows?per_page=1")));
  }
  w = dunya();
  const j = await (await W.statusCavab({}, { f: w.f, now: NOW })).json();
  assert.equal(j.token, false);
  assert.equal(j.kv, false);
  assert.ok(!w.log.some(l => l.includes("api.github.com")));
});

test("gözətçi: the status page gives the last run's time (mutual check) and never dispatches, cancels, messages or writes KV", async () => {
  const W = await load(), K = kv({ ...TOKEN_TEZE, sonYoxlama: ago(4) });
  const w = dunya({ raw: { checked: 40 }, sayt: { checked: 40 }, runs: { "update.yml": [{ id: 1, status: "in_progress", run_started_at: ago(90), created_at: ago(90) }] } });
  const j = await (await W.statusCavab({ ...ENV, GOZETCI: K }, { f: w.f, now: NOW })).json();
  assert.equal(j.dayanib, true);
  assert.equal(j.sonYoxlama, ago(4));
  assert.equal(j.sonYoxlamaYasiDeq, 4);
  assert.equal(j.token, true, "KV-də bugünkü real yoxlama");
  assert.ok(!w.log.some(l => l.startsWith("POST") || l.startsWith("TG")), "dispatch, ləğv, mesaj yoxdur");
  assert.deepEqual(K.yazi, [], "KV-yə yazılmır");
});

test("gözətçi: message timing is stateless — first cron window, then once an hour", async () => {
  const W = await load();
  const vaxt = [15, 16, 19, 20, 25, 74, 75, 79, 80, 135, 14, null].map(y => W.mesajVaxtidir(y, 15, 5));
  assert.deepEqual(vaxt, [true, true, true, false, false, false, true, true, false, true, false, false]);
});

test("gözətçi: wrangler.toml — cron every 5 minutes, no site route, secrets only by name, KV binding named; the docs give the owner's steps", () => {
  const t = fs.readFileSync(path.join(__dirname, "../.github/gozetci-worker/wrangler.toml"), "utf8");
  assert.match(t, /\[triggers\]\ncrons = \["\*\/5 \* \* \* \*"\]/);
  assert.match(t, /name = "gozetci"/);
  assert.ok(!/routes|custom_domain/.test(t.replace(/^#.*$/gm, "")), "saytın domeninə toxunmur");
  assert.ok(!/ghp_|github_pat_|\d{9,}:/.test(t), "sirr faylda yoxdur");
  assert.match(t, /binding = "GOZETCI"/);
  assert.match(t, /ILISIK_MIN = "75"/);
  const d = fs.readFileSync(path.join(__dirname, "../docs/gozetci-worker.md"), "utf8");
  for (const s of ["Fine-grained", "Only select repositories", "Actions", "Read and write", "GH_DISPATCH_TOKEN", "*/5 * * * *", "workers.dev", "GOZETCI", "GOZETCI_URL", "checkedAt", "Gözətçi susur"]) assert.ok(d.includes(s), s);
});

// --- DNS keçidi (koordinator, 2026-12-03): N ardıcıl yoxlama, histerezis, gündəlik hədd, hər keçiddə Telegram ---------------------------
const DNS_ENV = { ...ENV, DNS_KECID: "1", CF_API_TOKEN: "CF", CF_ZONE_ID: "Z1", EHTIYAT_URL: "http://ehtiyat.8ulduz.az" };
const GITHUB_IP = ["185.199.108.153", "185.199.109.153", "185.199.110.153", "185.199.111.153"];
const pagesQeydleri = () => GITHUB_IP.map((ip, i) => ({ id: `a${i}`, type: "A", content: ip, proxied: false, ttl: 1 }));

test("DNS keçidi: off unless configured and backed by KV — no Cloudflare request", async () => {
  const W = await load();
  let w = dunya({ raw: { checked: 40 }, sayt: { checked: 40 } });
  let r = await W.yoxla({ env: { ...ENV, GOZETCI: kv(TOKEN_TEZE) }, f: w.f, now: NOW });
  assert.equal(r.dns.aktiv, false);
  w = dunya({ raw: { checked: 40 }, sayt: { checked: 40 } });
  r = await W.yoxla({ env: DNS_ENV, f: w.f, now: NOW });
  assert.match(r.dns.sebeb, /KV \(GOZETCI\) yoxdur/);
  assert.ok(!w.log.some(l => l.includes("cloudflare")));
});

test("DNS keçidi: three bad checks in a row with a fresh standby move the record to the standby; a stale standby never takes the site", async () => {
  const W = await load(), K = kv(TOKEN_TEZE), env = { ...DNS_ENV, GOZETCI: K }, cf = pagesQeydleri();
  const pis = (now, o = {}) => dunya({ raw: { checked: 20 }, sayt: { checked: 20 }, cf, now, ...o });
  // Ehtiyat köhnədirsə sayğac artmır.
  let r = await W.yoxla({ env, f: pis(NOW, { ehtiyat: { checked: 30 } }).f, now: NOW });
  assert.equal(r.dns.pis, 0);
  for (let i = 1; i <= 2; i++) { r = await W.yoxla({ env, f: pis(NOW + i * 5 * DEQ).f, now: NOW + i * 5 * DEQ }); assert.equal(r.dns.pis, i); }
  assert.equal(cf.length, 4, "iki yoxlama — hələ keçid yoxdur");
  const w = pis(NOW + 15 * DEQ);
  r = await W.yoxla({ env, f: w.f, now: NOW + 15 * DEQ });
  assert.equal(r.dns.kecid, "ehtiyat");
  assert.deepEqual(cf.map(x => [x.type, x.content, x.proxied]), [["A", "46.225.217.90", false]], "bir A qeydi, qalanları silinib");
  assert.deepEqual(K.oxu().dns.orijinal.map(x => x.content), GITHUB_IP, "əvvəlki qeydlər KV-də");
  assert.match(w.tg(), /^TG 🔁 8ulduz\.az ehtiyat serverə keçirildi \(DNS → 46\.225\.217\.90\): GitHub-dakı lent 20 dəqiqədir yenilənmir, ehtiyatın lenti 1 dəqiqə əvvəl yenilənib\. GitHub 30 dəqiqə sabit olanda/);
  // Ehtiyatda: «8ulduz.az» ehtiyatın özüdür — GitHub-un dayanması live budağından görünür, zəncir bərpası davam edir.
  const w2 = dunya({ raw: { checked: 25 }, sayt: { checked: 1 }, cf, now: NOW + 20 * DEQ });
  r = await W.yoxla({ env, f: w2.f, now: NOW + 20 * DEQ });
  assert.equal(r.dayanib, true, "sayt (ehtiyat) təzədir, amma GitHub dayanıb");
  assert.equal(r.dns.hal, "ehtiyat");
  const j = await (await W.statusCavab(env, { f: dunya({ cf, now: NOW + 21 * DEQ }).f, now: NOW + 21 * DEQ })).json();
  assert.equal(j.dns.hal, "ehtiyat");
  assert.equal(j.dns.kecidler24, 1);
});

test("DNS keçidi: the way back needs a longer calm — six good checks in a row; one bad check starts the count again; the originals return", async () => {
  const W = await load(), cf = [{ id: "e1", type: "A", content: "46.225.217.90", proxied: false, ttl: 1 }];
  const K = kv({ ...TOKEN_TEZE, dns: { hal: "ehtiyat", pis: 0, yaxsi: 0, sonKecid: ago(60), kecidler: [ago(60)], orijinal: GITHUB_IP.map(ip => ({ type: "A", content: ip, proxied: false, ttl: 1 })) } });
  const env = { ...DNS_ENV, GOZETCI: K };
  let t = NOW, r;
  const yoxla = async raw => { t += 5 * DEQ; const w = dunya({ raw: { checked: raw }, sayt: { checked: 1 }, cf, now: t }); r = await W.yoxla({ env, f: w.f, now: t }); return w; };
  for (let i = 1; i <= 5; i++) { await yoxla(2); assert.equal(r.dns.yaxsi, i); }
  await yoxla(8);
  assert.equal(r.dns.yaxsi, 0, "5 dəqiqədən köhnə nəşr — sayğac sıfırlanır");
  for (let i = 1; i <= 5; i++) await yoxla(1);
  assert.equal(cf.length, 1, "hələ ehtiyatdadır");
  const w = await yoxla(1);
  assert.equal(r.dns.kecid, "github");
  assert.deepEqual(cf.map(x => x.content).sort(), [...GITHUB_IP].sort());
  assert.match(w.tg(), /🔁 8ulduz\.az GitHub-a qaytarıldı: lent 6 yoxlamadır sabitdir \(son nəşr 1 dəq əvvəl\); sayt 120 dəqiqə ehtiyat serverdə idi/);
  assert.equal(K.oxu().dns.hal, "github");
});

test("DNS keçidi: at most three switches a day — the fourth is refused and the owner told once an hour; a Cloudflare error is told, nothing changes", async () => {
  const W = await load(), cf = pagesQeydleri();
  const K = kv({ ...TOKEN_TEZE, dns: { hal: "github", pis: 2, yaxsi: 0, kecidler: [ago(600), ago(300), ago(100)] } });
  const env = { ...DNS_ENV, GOZETCI: K };
  let w = dunya({ raw: { checked: 20 }, sayt: { checked: 20 }, cf });
  let r = await W.yoxla({ env, f: w.f, now: NOW });
  assert.equal(r.dns.hal, "github");
  assert.equal(cf.length, 4);
  assert.match(w.tg(), /⛔ 8ulduz\.az: GitHub 3 yoxlamadır dayanıb, amma DNS keçidi son 24 saatda 3 dəfə olub \(hədd 3\)/);
  w = dunya({ raw: { checked: 25 }, sayt: { checked: 25 }, cf });
  await W.yoxla({ env, f: w.f, now: NOW + 5 * DEQ });
  assert.ok(!w.tg().includes("⛔"), "saatda bir");
  const K2 = kv({ ...TOKEN_TEZE, dns: { hal: "github", pis: 2, yaxsi: 0, kecidler: [] } });
  w = dunya({ raw: { checked: 20 }, sayt: { checked: 20 }, cf: "xeta" });
  r = await W.yoxla({ env: { ...DNS_ENV, GOZETCI: K2 }, f: w.f, now: NOW });
  assert.equal(r.dns.hal, "github");
  assert.match(w.tg(), /DNS keçidi alınmadı — DNS siyahısı: HTTP 500 \(internal\)/);
});

// Yarımçıq keçid (koordinator, 2026-12-06): birinci qeyd ehtiyata PATCH olunub, ikinci DELETE 5xx verib — qeydlər qarışıq qalıb. Növbəti
// yoxlama orijinalı (GitHub qeydləri) pozmur, keçidi tamamlayır; qayıdış dörd GitHub A qeydini qaytarır.
test("DNS keçidi: a half-done switch (2nd DELETE fails) never writes the standby IP into the originals; the next check completes it, the way back restores all four", async () => {
  const W = await load(), K = kv({ ...TOKEN_TEZE, dns: { hal: "github", pis: 2, yaxsi: 0, kecidler: [] } }), env = { ...DNS_ENV, GOZETCI: K }, cf = pagesQeydleri();
  let t = NOW;
  let w = dunya({ raw: { checked: 20 }, sayt: { checked: 20 }, cf, cfXeta: { DELETE: [2] }, now: t });
  let r = await W.yoxla({ env, f: w.f, now: t });
  assert.equal(r.dns.hal, "github", "keçid tamamlanmayıb");
  assert.match(r.dns.mesaj, /DNS keçidi alınmadı — DNS silinməsi: HTTP 500/);
  assert.deepEqual(cf.map(x => x.content), ["46.225.217.90", "185.199.110.153", "185.199.111.153"], "qarışıq: ehtiyat + iki GitHub");
  assert.deepEqual(K.oxu().dns.orijinal.map(x => x.content), GITHUB_IP, "orijinal birinci cəhddən — dörd GitHub");
  // Növbəti yoxlama: qeydlər qarışıqdır — orijinal üstələnmir (ehtiyat IP-ni saxlamır), keçid tamamlanır.
  t += 5 * DEQ;
  w = dunya({ raw: { checked: 25 }, sayt: { checked: 25 }, cf, now: t });
  r = await W.yoxla({ env, f: w.f, now: t });
  assert.equal(r.dns.kecid, "ehtiyat");
  assert.deepEqual(cf.map(x => [x.type, x.content]), [["A", "46.225.217.90"]]);
  assert.deepEqual(K.oxu().dns.orijinal.map(x => x.content), GITHUB_IP, "orijinal pozulmayıb");
  assert.ok(!K.oxu().dns.orijinal.some(x => x.content === "46.225.217.90"));
  // Qayıdış: 6 sabit yoxlama — dörd GitHub A qeydi.
  for (let i = 0; i < 6; i++) { t += 5 * DEQ; w = dunya({ raw: { checked: 1 }, sayt: { checked: 1 }, cf, now: t }); r = await W.yoxla({ env, f: w.f, now: t }); }
  assert.equal(r.dns.kecid, "github");
  assert.deepEqual(cf.map(x => x.content).sort(), [...GITHUB_IP].sort());
  // Orijinal heç olmasa (və ya yalnız ehtiyat IP-dən ibarət olsa) — GitHub Pages-in dörd A qeydi.
  const cf2 = [{ id: "e1", type: "A", content: "46.225.217.90", proxied: false, ttl: 1 }];
  const K2 = kv({ ...TOKEN_TEZE, dns: { hal: "ehtiyat", pis: 0, yaxsi: 5, kecidler: [ago(60)], orijinal: [{ type: "A", content: "46.225.217.90", proxied: false, ttl: 1 }] } });
  w = dunya({ raw: { checked: 1 }, sayt: { checked: 1 }, cf: cf2 });
  r = await W.yoxla({ env: { ...DNS_ENV, GOZETCI: K2 }, f: w.f, now: NOW });
  assert.equal(r.dns.kecid, "github");
  assert.deepEqual(cf2.map(x => x.content).sort(), [...GITHUB_IP].sort());
});
