// Platforma tokenlərinin yoxlaması (2026-12-03 auditi, docs/proses-xeritesi.md boşluq 5): .github/scripts/token-yoxla.cjs,
// .github/workflows/token-yoxla.yml, meta-yoxla.cjs-in (#4) təsnifatı. Şəbəkə yoxdur: platformalar və GitHub saxtadır.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"), path = require("node:path"), os = require("node:os");
const TY = require("../.github/scripts/token-yoxla.cjs");
const TT = require("../.github/scripts/tiktok.cjs");
const MY = require("../.github/scripts/meta-yoxla.cjs");

const NOW = Date.parse("2026-12-03T10:00:00Z"), SEC = NOW / 1000;
const cavab = (status, j) => ({ ok: status < 300, status, json: async () => j });

test("token: Facebook — invalid or expired opens, 14 days left warns, Meta's rate limit is not a token error, the token never leaks", async () => {
  const env = { FB_PAGE_TOKEN: "EAAG-gizli-12345" };
  const fb = j => async u => { assert.match(u, /\/debug_token\?input_token=/); return cavab(200, j); };
  assert.equal((await TY.facebook(env, fb({ data: { is_valid: true, expires_at: 0, data_access_expires_at: SEC + 60 * 86400 } }), NOW)).hal, "saglam");
  const x = await TY.facebook(env, fb({ data: { is_valid: true, expires_at: 0, data_access_expires_at: SEC + 5 * 86400 } }), NOW);
  assert.equal(x.hal, "xeberdarliq");
  assert.match(x.metn, /məlumat girişi .* 2026-12-08 tarixində bitir \(5 gün qalıb\)/);
  assert.equal((await TY.facebook(env, fb({ data: { is_valid: true, expires_at: SEC - 10 } }), NOW)).hal, "olu");
  const olu = await TY.facebook(env, fb({ data: { is_valid: false, error: { code: 190, message: "Session has expired for EAAG-gizli-12345" } } }), NOW);
  assert.equal(olu.hal, "olu");
  assert.ok(!olu.metn.includes("EAAG-gizli-12345"));
  const lim = await TY.facebook(env, async () => cavab(400, { error: { code: 4, message: "(#4) Application request limit reached" } }), NOW);
  assert.equal(lim.hal, "limit", "(#4) — 12-01-də «açar etibarsızdır» yazılmışdı");
  assert.equal((await TY.facebook(env, async () => { throw new Error("ECONNRESET"); }, NOW)).hal, "bilinmir");
  assert.equal((await TY.facebook({}, async () => assert.fail(), NOW)).hal, "yox");
});

test("token: YouTube — invalid_grant opens, a network error decides nothing", async () => {
  const env = { YOUTUBE_CLIENT_ID: "c", YOUTUBE_CLIENT_SECRET: "s", YOUTUBE_REFRESH_TOKEN: "r" };
  assert.equal((await TY.youtube(env, async () => cavab(200, { access_token: "a" }))).hal, "saglam");
  assert.equal((await TY.youtube(env, async () => cavab(400, { error: "invalid_grant" }))).hal, "olu");
  assert.equal((await TY.youtube(env, async () => cavab(401, { error: "invalid_client" }))).hal, "olu");
  assert.equal((await TY.youtube(env, async () => cavab(503, {}))).hal, "bilinmir");
  assert.equal((await TY.youtube({}, async () => assert.fail())).hal, "yox");
});

test("token: TikTok — the chain is read, never refreshed; 14 days left warns, a missing chain without a seed secret opens", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "tok-")), file = path.join(dir, "state.json");
  const env = { TIKTOK_CLIENT_KEY: "k", TIKTOK_CLIENT_SECRET: "gizli" };
  const yaz = auth => fs.writeFileSync(file, JSON.stringify({ auth: auth && TT.seal(auth, "gizli"), posted: {} }));
  yaz({ refresh: "r", refreshUntil: SEC + 100 * 86400 });
  assert.equal(TY.tiktok(env, file, NOW).hal, "saglam");
  yaz({ refresh: "r", refreshUntil: SEC + 3 * 86400 });
  assert.match(TY.tiktok(env, file, NOW).metn, /3 gün qalıb/);
  assert.equal(TY.tiktok(env, file, NOW).hal, "xeberdarliq");
  yaz({ refresh: "r", refreshUntil: SEC - 1 });
  assert.equal(TY.tiktok(env, file, NOW).hal, "olu");
  yaz(null);
  assert.equal(TY.tiktok(env, file, NOW).hal, "olu", "zəncir yoxdur, sirrdə də refresh token yoxdur");
  assert.equal(TY.tiktok({ ...env, TIKTOK_REFRESH_TOKEN: "seed" }, file, NOW).hal, "bilinmir", "yükləyici sirrdəki tokenlə yoxlayacaq");
  yaz({ refresh: "r", refreshUntil: SEC + 100 * 86400 });
  assert.equal(TY.tiktok({ ...env, TIKTOK_CLIENT_SECRET: "başqa" }, file, NOW).hal, "bilinmir", "açılmadı — qərar yoxdur");
  assert.equal(TY.tiktok(env, path.join(dir, "yox.json"), NOW).hal, "bilinmir");
  const src = fs.readFileSync(path.join(__dirname, "../.github/scripts/token-yoxla.cjs"), "utf8");
  assert.ok(!/oauth\/token|grant_type: "refresh_token", refresh_token: rt/.test(src.slice(src.indexOf("function tiktok"), src.indexOf("async function telegram"))), "TikTok yenilənmir");
  fs.rmSync(dir, { recursive: true, force: true });
});

test("token: Telegram — 401 opens", async () => {
  assert.equal((await TY.telegram({ TELEGRAM_BOT_TOKEN: "1:abcdefghij" }, async () => cavab(200, { ok: true, result: { username: "bot" } }))).hal, "saglam");
  assert.equal((await TY.telegram({ TELEGRAM_BOT_TOKEN: "1:abcdefghij" }, async () => cavab(401, { ok: false, error_code: 401 }))).hal, "olu");
});

test("token: one issue per platform — opened for a dead or expiring token, closed when healthy, untouched on rate limits and unknowns", async () => {
  const st = { aciq: [{ number: 7, title: "[sağlamlıq] Token: Telegram" }], acildi: [], baglandi: [] };
  const f = async (u, o = {}) => {
    if (/graph\.facebook\.com/.test(u)) return cavab(200, { data: { is_valid: false, error: { code: 190, message: "expired" } } });
    if (/oauth2\.googleapis\.com/.test(u)) return cavab(503, {});   // Google cavab vermir: qərar yoxdur
    if (/api\.telegram\.org/.test(u)) return cavab(200, { ok: true, result: { username: "b" } });
    if (/\/issues\?state=open/.test(u)) return cavab(200, st.aciq);
    if (/\/issues$/.test(u)) { const b = JSON.parse(o.body); st.acildi.push(b.title); st.aciq.push({ number: 9, title: b.title }); return cavab(201, { number: 9 }); }
    if (/\/comments$/.test(u)) return cavab(201, {});
    if (/\/issues\/\d+$/.test(u)) { st.baglandi.push(Number(u.match(/(\d+)$/)[1])); st.aciq = st.aciq.filter(i => !u.endsWith(`/${i.number}`)); return cavab(200, {}); }
    throw new Error(`gözlənilməz: ${u}`);
  };
  const env = { FB_PAGE_TOKEN: "t", YOUTUBE_CLIENT_ID: "c", YOUTUBE_CLIENT_SECRET: "s", YOUTUBE_REFRESH_TOKEN: "r", TELEGRAM_BOT_TOKEN: "1:abcdefghij", GH_TOKEN: "g" };
  const logs = [];
  const out = await TY.yoxla({ env, f, now: NOW, log: s => logs.push(s), stateFile: "/yoxdur" });
  assert.deepEqual(Object.fromEntries(Object.entries(out).map(([k, v]) => [k, v.hal])), { facebook: "olu", youtube: "bilinmir", tiktok: "yox", telegram: "saglam" });
  assert.deepEqual(st.acildi, ["[sağlamlıq] Token: Facebook"]);
  assert.deepEqual(st.baglandi, [7], "Telegram sağlamdır: köhnə issue bağlanır");
  assert.ok(logs.some(s => s.startsWith("::error::token Facebook: olu")));
  const quru = await TY.yoxla({ env: { ...env, TOKEN_QURU: "1" }, f: async u => { if (/\/issues/.test(u)) assert.fail("quru rejim"); return f(u); }, now: NOW, log: () => {}, stateFile: "/yoxdur" });
  assert.equal(quru.facebook.issue, "");
});

test("meta-yoxla: Meta's rate limit (#4) is a warning, not «açar etibarsızdır» (two red runs on 01.12)", async () => {
  const out = await MY.check({ env: { FB_PAGE_TOKEN: "t", FB_PAGE_ID: "1" }, f: async () => cavab(400, { error: { code: 4, message: "(#4) Application request limit reached" } }), now: NOW });
  assert.deepEqual(out.fail, []);
  assert.match(out.warn[0], /sorğu həddi \(#4\)/);
  assert.equal(out.limit, true);
});

test("workflows: the watchdog starts the token check every 6 hours; the check only reads and writes health issues", () => {
  const wd = fs.readFileSync(path.join(__dirname, "../.github/workflows/watchdog.yml"), "utf8");
  const i = wd.indexOf("- name: Token yoxlamasını başlat (6 saatda bir)");
  assert.ok(i > 0 && i < wd.indexOf("- name: Növbəti yoxlamanı başlat"), "zəncirin son addımından əvvəl");
  const st = wd.slice(i, wd.indexOf("\n      - name:", i + 10));
  assert.ok(st.includes("(vars.TOKEN_YOXLA || '1') != '0'") && st.includes("TOKEN_EVERY: 21600") && st.includes("gh workflow run token-yoxla.yml --ref main"));
  const wf = fs.readFileSync(path.join(__dirname, "../.github/workflows/token-yoxla.yml"), "utf8");
  assert.ok(!/contents: write|git push|actions\/cache\/save/.test(wf), "heç nə yazmır, TikTok-un keşini yalnız oxuyur");
  assert.match(wf, /permissions:\n      contents: read\n      issues: write\n/);
  assert.match(wf, /- name: Yoxla\n        if: github\.event_name != 'pull_request'/, "PR canlı tokenləri yoxlamır");
});
