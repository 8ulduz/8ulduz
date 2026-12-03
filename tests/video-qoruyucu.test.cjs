// Video zəncirinin qoruyucuları (2026-12-03 auditi, docs/proses-xeritesi.md boşluq 4): .github/scripts/video-qoruyucu.cjs və onun
// video-durum.cjs / sosial-video.cjs-dəki yerləri. Şəbəkə yoxdur: GitHub və Graph saxtadır.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"), path = require("node:path");
const VQ = require("../.github/scripts/video-qoruyucu.cjs");
const VDR = require("../.github/scripts/video-durum.cjs");

const NOW = Date.parse("2026-12-03T10:00:00Z");
const iso = deqOnce => new Date(NOW - deqOnce * 60e3).toISOString();
const cavab = (status, j) => ({ ok: status < 300, status, headers: { get: () => null }, json: async () => j });

test("fırlanma: 15 minutes with more than 10 video runs (the 02.12 incident had 28, normal at most 6) stops self-dispatch", () => {
  const runs = n => Array.from({ length: n }, (_, i) => ({ id: i, event: "workflow_dispatch", created_at: iso(i) }));
  assert.equal(VQ.FIRLANMA.max, 10);
  assert.equal(VQ.firlanma(runs(6), NOW).coxdur, false, "adi gün");
  assert.equal(VQ.firlanma(runs(10), NOW).coxdur, false);
  assert.equal(VQ.firlanma(runs(11), NOW).coxdur, true);
  assert.equal(VQ.firlanma([...runs(8), ...Array.from({ length: 9 }, (_, i) => ({ id: 100 + i, event: "pull_request", created_at: iso(1) }))], NOW).say, 8, "PR sayılmır");
  assert.equal(VQ.firlanma(Array.from({ length: 20 }, (_, i) => ({ id: i, event: "schedule", created_at: iso(16 + i) })), NOW).say, 0, "15 dəqiqədən köhnə sayılmır");
  assert.equal(VQ.firlanma(runs(30), NOW, { max: 0 }).coxdur, false, "VIDEO_FIRLANMA=0 — söndürülüb");
});

test("fırlanma: the selector does not start the next run while the chain spins; it does when the pace is normal", async () => {
  const env = { GITHUB_RUN_ID: "500", EVENT: "workflow_dispatch", GH_TOKEN: "t", GITHUB_REPOSITORY: "8ulduz/8ulduz" };
  const isler = n => [{ id: 500, status: "in_progress", event: "workflow_dispatch", created_at: iso(1) },
    ...Array.from({ length: n }, (_, i) => ({ id: 400 - i, status: "completed", event: "workflow_dispatch", created_at: new Date(Date.now() - (i + 1) * 60e3).toISOString() }))];
  for (const [n, gozlenen] of [[12, false], [3, true]]) {
    VDR._sifirla();
    const sorgu = [], logs = [];
    const f = async (u, o = {}) => { sorgu.push(`${o.method || "GET"} ${u.replace(/^https:\/\/api\.github\.com\/repos\/8ulduz\/8ulduz/, "")}`); return /dispatches$/.test(u) ? cavab(204, null) : cavab(200, { workflow_runs: isler(n) }); };
    assert.equal(await VDR.novbeYarat({ env, fetch: f, log: s => logs.push(s) }), gozlenen, `${n} iş`);
    assert.equal(sorgu.some(s => s.startsWith("POST") && s.endsWith("/dispatches")), gozlenen);
    if (!gozlenen) assert.ok(logs.some(s => /^::warning::video: növbə — son 15 dəqiqədə 13 video işi yaranıb \(hədd 10\): fırlanma/.test(s)), logs.join("\n"));
  }
});

test("Facebook açarı: a dead token (OAuth 190) stops selection; rate limits and network errors do not; the token is never logged", async () => {
  const env = { FB_PAGE_TOKEN: "EAAG-gizli-acar", FB_GRAPH_VERSION: "v27.0" };
  const g = (status, j) => async u => { assert.match(u, /^https:\/\/graph\.facebook\.com\/v27\.0\/me\?fields=id&access_token=/); return cavab(status, j); };
  assert.equal((await VQ.fbAcar(env, g(200, { id: "1470" }))).hal, "saglam");
  const olu = await VQ.fbAcar(env, g(400, { error: { code: 190, message: "Error validating access token: Session has expired; token EAAG-gizli-acar" } }));
  assert.equal(olu.hal, "olu");
  assert.match(olu.sebeb, /OAuth 190/);
  assert.ok(!olu.sebeb.includes("EAAG-gizli-acar"), "açar jurnala düşmür");
  assert.equal((await VQ.fbAcar(env, g(400, { error: { code: 4, message: "(#4) Application request limit reached" } }))).hal, "limit", "(#4) açarın ölümü deyil");
  assert.equal((await VQ.fbAcar(env, async () => { throw new Error("ECONNRESET"); })).hal, "bilinmir");
  assert.equal((await VQ.fbAcar(env, g(500, {}))).hal, "bilinmir");
  assert.equal((await VQ.fbAcar({}, async () => assert.fail("sorğu yoxdur"))).hal, "yox");
});

test("köhnə keş: a newer successful selector whose result is not in the restored state blocks selection for 30 minutes", () => {
  const svT = Math.floor((NOW - 60 * 60e3) / 1000), state = { sv: { run: "100", t: svT }, fr: { 150: 1 } };
  const r = (id, o = {}) => ({ id, event: "workflow_dispatch", status: "completed", conclusion: "success", run_started_at: iso(40), created_at: iso(41), updated_at: iso(10), ...o });
  const k = VQ.kohneKes(state, [r(200)], NOW);
  assert.equal(k.kohne, true);
  assert.match(k.sebeb, /iş 200 .* vəziyyəti son yazan işdən \(100\) sonra işləyib/);
  assert.equal(VQ.kohneKes(state, [r(150)], NOW).kohne, false, "nəticəsi (fərq) birləşdirilib");
  assert.equal(VQ.kohneKes(state, [r(100)], NOW).kohne, false, "vəziyyəti yazan işin özü");
  assert.equal(VQ.kohneKes(state, [r(200, { updated_at: iso(40), run_started_at: iso(45) })], NOW).kohne, false, "30 dəqiqədən köhnə: keşi gəlməyəcək, seçim fərqlərlə davam edir");
  assert.equal(VQ.kohneKes(state, [r(200, { run_started_at: iso(12) })], NOW).kohne, false, "2 dəqiqəlik iş video hazırlamayıb");
  assert.equal(VQ.kohneKes(state, [r(200, { conclusion: "failure" })], NOW).kohne, false);
  assert.equal(VQ.kohneKes(state, [r(200, { event: "pull_request" })], NOW).kohne, false);
  assert.equal(VQ.kohneKes(state, [r(200, { status: "in_progress" })], NOW).kohne, false, "gedən iş: növbə onu idarə edir");
  assert.equal(VQ.kohneKes(state, [r(200, { run_started_at: iso(70), created_at: iso(71) })], NOW).kohne, false, "vəziyyətdən əvvəl başlamış iş");
  assert.equal(VQ.kohneKes({}, [r(200)], NOW).kohne, false, "vəziyyət yoxdur (ilk iş)");
  assert.equal(VQ.kohneKes(state, [r(200)], NOW, { me: "200" }).kohne, false, "bu işin özü");
});

test("birləşdirmə: artifacts are read page by page until an already merged one — not only the newest 30", async () => {
  VDR._sifirla();
  const env = { GITHUB_RUN_ID: "999", EVENT: "workflow_dispatch", GH_TOKEN: "t", GITHUB_REPOSITORY: "8ulduz/8ulduz" };
  const art = (run, deqOnce) => ({ expired: true, created_at: new Date(Date.now() - deqOnce * 60e3).toISOString(), workflow_run: { id: run } });
  const sehife1 = Array.from({ length: 100 }, (_, i) => art(1000 + i, i)), sehife2 = [art(800, 200), art(700, 300)];
  const sorgu = [];
  const f = async u => { sorgu.push(u); return cavab(200, { artifacts: /&page=2/.test(u) ? sehife2 : /&page=3/.test(u) ? [] : sehife1 }); };
  await VDR.birlesdir({ state: { fr: { 800: 1 } }, env, fetch: f, log: () => {}, ilk: true });
  assert.deepEqual(sorgu.map(u => (u.match(/&page=(\d)/) || [, "1"])[1]), ["1", "2"], "1-ci səhifə doludur və birləşdirilmiş yoxdur → 2-ci; orada 800 birləşdirilib → dayanır");
  assert.ok(sorgu.every(u => /per_page=100/.test(u)));
  VDR._sifirla(); sorgu.length = 0;
  await VDR.birlesdir({ state: { fr: { 1050: 1 } }, env, fetch: f, log: () => {}, ilk: true });
  assert.equal(sorgu.length, 1, "adi hal: birinci səhifədə birləşdirilmiş var — bir sorğu");
});

test("sosial-video: the guards sit before the selection — a stale cache becomes «artıq», a dead token marks the queue broken", () => {
  const src = fs.readFileSync(path.join(__dirname, "../.github/scripts/sosial-video.cjs"), "utf8");
  const vaxt = src.slice(src.indexOf('if (cmd === "vaxt")'), src.indexOf('if (cmd === "qaynar-siyahi")'));
  const kk = vaxt.indexOf("await VQR.kohneKesYoxla({ state })");
  assert.ok(kk > vaxt.indexOf("await VDR.birlesdir({ state, ilk: true })") && kk < vaxt.indexOf("state.sv = {"), "fərqlər birləşəndən sonra, vəziyyət yazılmazdan əvvəl");
  assert.ok(vaxt.includes('output("rol", "artiq"); output("lazim", "yox"); return;'), "köhnə vəziyyət keşə yazılmır (Seçimi saxla işləmir)");
  const sec = src.slice(src.indexOf('if (cmd === "sec")'));
  const fb = sec.indexOf("await VQR.fbAcar(process.env)");
  assert.ok(fb > 0 && fb < sec.indexOf("const secen = String(process.env.VIDEO_SECEN"), "seçimdən və gözləmə yoxlamasından əvvəl");
  assert.ok(sec.includes('output("fb", "olu"); output("novbe", "pozuldu"); return;'));
  const wf = fs.readFileSync(path.join(__dirname, "../.github/workflows/sosial-video.yml"), "utf8");
  assert.match(wf, /\n\s+\.github\/scripts\/video-qoruyucu\.cjs\n/, "sparse-checkout");
});
