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
  // Hamısı real saata görə (novbeYarat saatı özü oxuyur): əvvəl bu iş sabit NOW-a görə idi və 03.12 10:14 UTC-dən sonra 15 dəqiqəlik
  // pəncərədən çıxırdı — 13 əvəzinə 12 iş sayılırdı, main qırmızı oldu.
  const isler = n => [{ id: 500, status: "in_progress", event: "workflow_dispatch", created_at: new Date(Date.now() - 60e3).toISOString() },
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

// Köhnə keş (koordinator, 2026-12-03): «fərqi birləşdirilməyib» şərti işləmirdi — 24 saatda uğurlu ≥5 dəq 119 işdən 82-si fərq
// artefaktı yükləməmişdi. İndi müsbət sübut: «Seçimi saxla» uğurlu, keşi yoxdur. Ölçü: 118 uzun işdə belə hal 0 (yalnış həyəcan yoxdur).
test("köhnə keş: candidates are finished runs after the state's writer, at least 2 and at most 30 minutes old", () => {
  const svT = Math.floor((NOW - 60 * 60e3) / 1000), state = { sv: { run: "100", t: svT } };
  const r = (id, o = {}) => ({ id, event: "workflow_dispatch", status: "completed", conclusion: "success", run_started_at: iso(40), created_at: iso(41), updated_at: iso(10), ...o });
  const ids = runs => VQ.kohneNamizedler(state, runs, NOW).map(x => x.id);
  assert.deepEqual(ids([r(200), r(201, { conclusion: "failure" })]), [200, 201], "seçib sonra qapıda düşən iş də vəziyyəti dəyişib");
  assert.deepEqual(ids([r(100), r(200, { event: "pull_request" }), r(200, { status: "in_progress" })]), [], "vəziyyəti yazan iş, PR, gedən iş");
  assert.deepEqual(ids([r(200, { updated_at: iso(1) })]), [], "1 dəqiqə əvvəl bitib: keş siyahısı gecikə bilər");
  assert.deepEqual(ids([r(200, { updated_at: iso(40), run_started_at: iso(45) })]), [], "30 dəqiqədən köhnə: keşi gəlməyəcək");
  assert.deepEqual(ids([r(200, { run_started_at: iso(70), created_at: iso(71) })]), [], "vəziyyətdən əvvəl başlamış");
  assert.deepEqual(VQ.kohneNamizedler({}, [r(200)], NOW), [], "vəziyyət yoxdur (ilk iş)");
  assert.deepEqual(VQ.kohneNamizedler(state, [r(200)], NOW, { me: "200" }), [], "bu işin özü");
});

test("köhnə keş: blocked only on positive evidence — the step «Seçimi saxla» succeeded and the run's cache does not exist", async () => {
  const svT = Math.floor((NOW - 60 * 60e3) / 1000), state = { sv: { run: "100", t: svT } };
  const run = { id: 200, event: "workflow_dispatch", status: "completed", conclusion: "success", run_started_at: iso(40), created_at: iso(41), updated_at: iso(10) };
  // enKohne: repoda ən az işlənmiş keşin son toxunuşu (dəqiqə əvvəl); null — siyahı boş; "xeta" — həcm sorğusu alınmır.
  const api = ({ saxla = "success", kes = 0, xeta = false, enKohne = 4 * 24 * 60, hecm = 3410158312 } = {}) => {
    const calls = [];
    return { calls, f: async yol => { calls.push(yol); if (xeta) throw new Error("GitHub API 502");
      if (yol.includes("/jobs")) return { jobs: [{ name: "video (avto)", steps: [{ name: "Xəbər seç", conclusion: "success" }, { name: "Seçimi saxla", conclusion: saxla }] }] };
      if (yol === "/actions/cache/usage") { if (enKohne === "xeta") throw new Error("GitHub API 502"); return { active_caches_size_in_bytes: hecm, active_caches_count: 1689 }; }
      if (yol.startsWith("/actions/caches?sort=")) return { total_count: 1689, actions_caches: enKohne == null ? [] : [{ key: "social-state-46276280218", last_accessed_at: iso(enKohne) }] };
      return { total_count: kes, actions_caches: Array.from({ length: kes }, (_, i) => ({ key: `sosial-video-200-${i + 1}` })) }; } };
  };
  let a = api();
  let k = await VQ.kohneKes(state, [run], { api: a.f, now: NOW });
  assert.equal(k.kohne, true);
  assert.match(k.sebeb, /iş 200 .* seçimini saxladı, amma keşi yoxdur/);
  assert.deepEqual(a.calls, ["/actions/runs/200/jobs?per_page=30", "/actions/caches?key=sosial-video-200-&per_page=5",
    "/actions/cache/usage", "/actions/caches?sort=last_accessed_at&direction=asc&per_page=1"]);
  // Keşin olmamağının səbəbi sətirdədir (koordinator: keş tükənəndə GitHub silə bilər — yalançı «köhnə»; sonra ölçülür).
  assert.match(k.sebeb, /\(səbəb: yazılmayıb — keş 3,2 GB \/ 10 GB, 1689 keş; bu işdən əvvəl toxunulmuş keş yerindədir \(social-state-46276280218, 11-29 10:00 UTC\), hədd onu silməzdi\)/);
  k = await VQ.kohneKes(state, [run], { api: api({ enKohne: 20, hecm: 10.6e9 }).f, now: NOW });
  assert.equal(k.kohne, true, "hökm dəyişmir — yalnız səbəb yazılır");
  assert.match(k.niye, /^səbəb: həddə görə silinmiş ola bilər \(yalançı «köhnə» ehtimalı\) — keş 9,9 GB \/ 10 GB, 1689 keş; bu işdən əvvəl toxunulmuş keş qalmayıb$/);
  assert.match((await VQ.kohneKes(state, [run], { api: api({ enKohne: null }).f, now: NOW })).niye, /^səbəb: həddə görə silinmiş ola bilər/);
  k = await VQ.kohneKes(state, [run], { api: api({ enKohne: "xeta" }).f, now: NOW });
  assert.equal(k.kohne, true, "səbəb soruşulmasa da hökm qalır");
  assert.match(k.niye, /^səbəb: bilinmir — keş həcmi soruşulmadı \(GitHub API 502\)$/);
  a = api({ kes: 1 });
  assert.equal((await VQ.kohneKes(state, [run], { api: a.f, now: NOW })).kohne, false, "keş var: adi hal (24 saatda 78 iş)");
  a = api({ saxla: "skipped" });
  assert.equal((await VQ.kohneKes(state, [run], { api: a.f, now: NOW })).kohne, false, "seçən deyildi (24 saatda 40 iş): keş gözlənilmir");
  assert.equal(a.calls.length, 1, "keş soruşulmur");
  a = api({ xeta: true });
  assert.equal((await VQ.kohneKes(state, [run], { api: a.f, now: NOW })).kohne, false, "sorğu alınmasa seçim dayanmır");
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
  const fb = sec.indexOf("await VQR.fbAcar(process.env,");
  assert.ok(fb > 0 && fb < sec.indexOf("const secen = String(process.env.VIDEO_SECEN"), "seçimdən və gözləmə yoxlamasından əvvəl");
  assert.match(sec.slice(fb,sec.indexOf("if (fb.hal",fb)), /AbortSignal\.timeout\(2000\)/);
  assert.ok(sec.includes('output("fb", "olu"); output("novbe", "pozuldu"); return;'));
  const wf = fs.readFileSync(path.join(__dirname, "../.github/workflows/sosial-video.yml"), "utf8");
  assert.match(wf, /\n\s+\.github\/scripts\/video-qoruyucu\.cjs\n/, "sparse-checkout");
});
