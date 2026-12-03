// GitHub-dan kənar gözətçi (.github/gozetci-worker/worker.js, Cloudflare Workers; 2026-12-03 auditi, docs/proses-xeritesi.md boşluq 1):
// lent dayananda insidenti tanıyır, zənciri dispatch edir, sahibə yazır. Şəbəkə yoxdur: raw, githubstatus, GitHub API və Telegram saxtadır.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"), path = require("node:path"), { pathToFileURL } = require("node:url");
const load = () => import(pathToFileURL(path.join(__dirname, "..", ".github/gozetci-worker/worker.js")).href);

const NOW = Date.parse("2026-12-03T10:00:00Z");
const json = (status, j) => ({ ok: status < 300, status, json: async () => j });
const ago = m => new Date(NOW - m * 60e3).toISOString();
function dunya({ yas = 2, actions = "operational", insident = null, runs = [], statusXeta = 0 } = {}) {
  const log = [];
  const f = async (u, o = {}) => {
    log.push(`${o.method || "GET"} ${u}`);
    if (u.startsWith("https://raw.githubusercontent.com/8ulduz/8ulduz/live/data/status.json")) return statusXeta ? json(statusXeta, {}) : json(200, { attemptedAt: ago(yas) });
    if (u === "https://www.githubstatus.com/api/v2/summary.json") return json(200, { components: [{ name: "Actions", status: actions }], incidents: insident ? [insident] : [] });
    if (u.includes("/actions/workflows/update.yml/runs")) { assert.equal(o.headers.authorization, "Bearer gh-tok"); return json(200, { workflow_runs: runs }); }
    if (u.endsWith("/dispatches")) { assert.deepEqual(JSON.parse(o.body), { ref: "main" }); return { ok: true, status: 204, json: async () => null }; }
    if (u.startsWith("https://api.telegram.org/botTG/sendMessage")) return json(200, { ok: true });
    throw new Error(`gözlənilməz: ${u}`);
  };
  return { f, log };
}
const ENV = { GH_DISPATCH_TOKEN: "gh-tok", TELEGRAM_BOT_TOKEN: "TG", SAHIB_TELEGRAM: "5" };

test("gözətçi: a fresh feed costs one request and does nothing else", async () => {
  const W = await load(), w = dunya({ yas: 3 });
  const r = await W.yoxla({ env: ENV, f: w.f, now: NOW });
  assert.equal(r.dayanib, false);
  assert.equal(r.yas, 3);
  assert.equal(w.log.length, 1, "yalnız status.json (GitHub API deyil)");
});

test("gözətçi: a stopped feed — incident named, the chain dispatched when nothing runs, the owner told once and then hourly", async () => {
  const W = await load();
  const ins = { name: "Disruption with some GitHub services", status: "investigating", impact: "major", components: [{ name: "Actions" }] };
  let w = dunya({ yas: 17, actions: "partial_outage", insident: ins, runs: [{ id: 1, status: "completed", created_at: ago(70) }] });
  let r = await W.yoxla({ env: ENV, f: w.f, now: NOW });
  assert.equal(r.dayanib, true);
  assert.deepEqual(r.github, { actions: "partial_outage", insident: "Disruption with some GitHub services (major)" });
  assert.equal(r.baslat.hal, "dispatch");
  assert.deepEqual(w.log.filter(l => l.startsWith("POST https://api.github.com")).map(l => l.split("/").slice(-2, -1)[0]), ["update.yml", "watchdog.yml"]);
  assert.equal(r.mesaj, true, "15–19 dəqiqə: ilk pəncərə");
  const tg = w.log.find(l => l.includes("api.telegram.org"));
  assert.ok(tg && !tg.includes("gh-tok"));
  // Növbəti cron (22 dəq): mesaj yoxdur; iş artıq növbədədir — dispatch da yoxdur.
  w = dunya({ yas: 22, runs: [{ id: 2, status: "queued", created_at: ago(5) }] });
  r = await W.yoxla({ env: ENV, f: w.f, now: NOW });
  assert.equal(r.baslat.hal, "var");
  assert.equal(r.mesaj, false);
  assert.ok(!w.log.some(l => l.startsWith("POST")), "gedən/təzə növbədə iş varsa ikinci dispatch yoxdur");
  // Saat sonra (77 dəq): xatırlatma; 20 dəqiqəlik ilişmiş növbə «canlı» sayılmır — yenidən dispatch.
  w = dunya({ yas: 77, runs: [{ id: 3, status: "queued", created_at: ago(20) }] });
  r = await W.yoxla({ env: ENV, f: w.f, now: NOW });
  assert.equal(r.mesaj, true);
  assert.equal(r.baslat.hal, "dispatch");
});

test("gözətçi: without the token it only warns; an unreadable status decides nothing; the HTTP view never dispatches", async () => {
  const W = await load();
  let w = dunya({ yas: 30 });
  let r = await W.yoxla({ env: { TELEGRAM_BOT_TOKEN: "TG", SAHIB_TELEGRAM: "5" }, f: w.f, now: NOW });
  assert.equal(r.baslat.hal, "token-yox");
  assert.ok(!w.log.some(l => l.includes("api.github.com")));
  w = dunya({ statusXeta: 404 });
  r = await W.yoxla({ env: ENV, f: w.f, now: NOW });
  assert.equal(r.dayanib, false, "oxunmadı — dayanma sayılmır (raw-un öz xətası ola bilər)");
  assert.match(r.sebeb, /HTTP 404/);
  w = dunya({ yas: 40 });
  r = await W.yoxla({ env: ENV, f: w.f, now: NOW, quru: true });
  assert.equal(r.dayanib, true);
  assert.ok(!w.log.some(l => l.startsWith("POST") || l.includes("api.telegram.org")), "quru: dispatch və mesaj yoxdur");
});

test("gözətçi: message timing is stateless — first cron window, then once an hour", async () => {
  const W = await load();
  const vaxt = [15, 16, 19, 20, 25, 74, 75, 79, 80, 135, 14, null].map(y => W.mesajVaxtidir(y, 15, 5));
  assert.deepEqual(vaxt, [true, true, true, false, false, false, true, true, false, true, false, false]);
});

test("gözətçi: wrangler.toml — cron every 5 minutes, no site route, secrets only by name; the docs give the owner's steps", () => {
  const t = fs.readFileSync(path.join(__dirname, "../.github/gozetci-worker/wrangler.toml"), "utf8");
  assert.match(t, /\[triggers\]\ncrons = \["\*\/5 \* \* \* \*"\]/);
  assert.match(t, /name = "gozetci"/);
  assert.ok(!/routes|custom_domain/.test(t.replace(/^#.*$/gm, "")), "saytın domeninə toxunmur");
  assert.ok(!/ghp_|github_pat_|\d{9,}:/.test(t), "sirr faylda yoxdur");
  const d = fs.readFileSync(path.join(__dirname, "../docs/gozetci-worker.md"), "utf8");
  for (const s of ["Fine-grained", "Only select repositories", "Actions", "Read and write", "GH_DISPATCH_TOKEN", "*/5 * * * *", "workers.dev"]) assert.ok(d.includes(s), s);
});
