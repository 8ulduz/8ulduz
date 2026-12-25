// .github/scripts/indexnow.cjs: yeni xəbər səhifələri Bing/Yandex-ə (2026-11-06).
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs"), path = require("path");
const I = require("../.github/scripts/indexnow.cjs");

const NOW = Date.parse("2026-11-06T12:00:00Z"), T = NOW / 1000;

test("indexnow: only new, published story pages younger than 31 days are sent, once", async () => {
  const index = { ["a".repeat(16)]: [T - 60, 4, "gundem"], ["b".repeat(16)]: [T - 120, 5, "idman"], ["c".repeat(16)]: [T - 32 * 86400, 4, "gundem"], ["d".repeat(16)]: [T - 30, 4, "gundem"] };
  const posts = [];
  const fetch = async (url, init) => {
    if (init.method === "GET") return { status: 200, text: async () => "k".repeat(32) };
    if (init.method === "HEAD") return { status: url.includes("d".repeat(16)) ? 404 : 200 };
    posts.push(JSON.parse(init.body));
    return { status: 202 };
  };
  const state = {};
  const ids = await I.run({ index, state, key: "k".repeat(32), now: NOW, fetch, log: () => {} });
  assert.deepEqual(ids, ["a".repeat(16), "b".repeat(16)], "köhnə (32 gün) və hələ yayımlanmayan (404) səhifə yox");
  assert.equal(posts[0].host, "8ulduz.az");
  assert.equal(posts[0].keyLocation, `https://8ulduz.az/${"k".repeat(32)}.txt`);
  assert.deepEqual(posts[0].urlList, [`https://8ulduz.az/xeber/${"a".repeat(16)}/`, `https://8ulduz.az/xeber/${"b".repeat(16)}/`]);
  const live = async (url, init) => init.method === "GET" ? { status: 200, text: async () => "k".repeat(32) }
    : init.method === "HEAD" ? { status: 200 } : (posts.push(JSON.parse(init.body)), { status: 200 });
  await I.run({ index, state, key: "k".repeat(32), now: NOW + 60e3, fetch: live, log: () => {} });
  assert.deepEqual(posts[1].urlList, [`https://8ulduz.az/xeber/${"d".repeat(16)}/`], "yayımlanandan sonra yalnız o; bildirilənlər təkrar getmir");
});

test("indexnow: a missing or wrong deployed key postpones submission until publication", async () => {
  const id = "e".repeat(16), key = "k".repeat(32), index = { [id]: [T - 60, 4, "gundem"] };
  for (const proof of [{ status: 404 }, { status: 200, text: async () => "old key" }]) {
    const state = {}, requests = [];
    const unavailable = async (url, init) => { requests.push(init.method); return proof; };
    assert.deepEqual(await I.run({ index, state, key, now: NOW, fetch: unavailable, log: () => {} }), []);
    assert.deepEqual(requests, ["GET"], "neither news probes nor notifications run before the ownership proof is live");
    assert.deepEqual(state.sent, {}, "postponed pages remain eligible for the next run");
    const live = async (url, init) => init.method === "GET" ? { status: 200, text: async () => key }
      : { status: init.method === "HEAD" ? 200 : 202 };
    assert.deepEqual(await I.run({ index, state, key, now: NOW + 60e3, fetch: live, log: () => {} }), [id]);
  }
});

test("indexnow: a rejected notification preserves pending pages and reports the API error code only", async () => {
  const id = "f".repeat(16), key = "k".repeat(32), state = {};
  const fetch = async (url, init) => init.method === "GET" ? { status: 200, text: async () => key }
    : init.method === "HEAD" ? { status: 200 }
    : { status: 403, json: async () => ({ errorCode: "UserForbiddedToAccessSite", message: `private diagnostic ${key}` }) };
  await assert.rejects(I.run({ index: { [id]: [T - 60, 4, "gundem"] }, state, key, now: NOW, fetch, log: () => {} }),
    { message: "indexnow: HTTP 403 (UserForbiddedToAccessSite)" });
  assert.deepEqual(state.sent, {}, "a rejected URL is never recorded as successfully submitted");
});

test("indexnow: rotating a rejected proof retries recent pages once under the new key", async () => {
  const id = "1".repeat(16), key = "2".repeat(32), index = { [id]: [T - 60, 4, "gundem"] };
  for (const oldKey of [undefined, "3".repeat(32)]) {
    const state = { key: oldKey, sent: { [id]: T - 60 } };
    const fetch = async (url, init) => init.method === "GET" ? { status: 200, text: async () => key }
      : { status: init.method === "HEAD" ? 200 : 202 };
    assert.deepEqual(await I.run({ index, state, key, now: NOW, fetch, log: () => {} }), [id], "old or unversioned delivery state cannot suppress the new ownership proof's notifications");
    assert.equal(state.key, key);
    assert.deepEqual(await I.run({ index, state, key, now: NOW + 60e3, fetch: () => assert.fail("already sent under this key"), log: () => {} }), []);
  }
});

test("indexnow: the key file in the site root holds its own name", () => {
  const key = I.keyOf(path.join(__dirname, ".."));
  assert.match(key, /^[0-9a-f]{32}$/);
  assert.equal(fs.readFileSync(path.join(__dirname, "..", `${key}.txt`), "utf8").trim(), key);
});

test("indexnow: service and topic pages from the sitemaps are sent too, each once a month, after the stories", async () => {
  const xml = `<urlset><url><loc>https://8ulduz.az/</loc></url><url><loc>https://8ulduz.az/bolme/namaz/baki/</loc></url><url><loc>https://8ulduz.az/bolme/hava/</loc></url>` +
    `<url><loc>https://8ulduz.az/xeber/${"a".repeat(16)}/</loc></url><url><loc>https://example.com/bolme/x/</loc></url><url><loc>https://8ulduz.az/bolme/A%20b/</loc></url></urlset>`;
  const pages = I.sitemapPages(xml, `<urlset><url><loc>https://8ulduz.az/rayon/quba/</loc></url><url><loc>https://8ulduz.az/bolme/hava/</loc></url></urlset>`, "");
  assert.deepEqual(pages, ["bolme/namaz/baki/", "bolme/hava/", "rayon/quba/"], "kök, xəbər (öz siyahısı var), başqa sayt və qəribə ünvan yox; təkrar bir dəfə");
  // Günlük arxiv (updater.write_story_archive, 2026-12-25): xeber/ altındadır, amma xəbər siyahısında yoxdur — sitemap-dən gedir.
  assert.deepEqual(I.sitemapPages(`<loc>https://8ulduz.az/xeber/gun/</loc><loc>https://8ulduz.az/xeber/gun/2026-12-25/</loc><loc>https://8ulduz.az/xeber/${"b".repeat(16)}/</loc>`),
    ["xeber/gun/", "xeber/gun/2026-12-25/"]);
  const index = { ["a".repeat(16)]: [T - 60, 4, "gundem"] }, posts = [], heads = [];
  const fetch = async (url, init) => {
    if (init.method === "GET") return { status: 200, text: async () => "k".repeat(32) };
    if (init.method === "HEAD") { heads.push(url); return { status: url.endsWith("/bolme/hava/") ? 404 : 200 }; }
    posts.push(JSON.parse(init.body));
    return { status: 200 };
  };
  const state = {}, logs = [];
  const run = now => I.run({ index, state, key: "k".repeat(32), pages, now, fetch, log: s => logs.push(s) });
  assert.deepEqual(await run(NOW), ["a".repeat(16)], "qaytarılan siyahı əvvəlki kimi xəbərlərdir");
  assert.deepEqual(posts[0].urlList, [`https://8ulduz.az/xeber/${"a".repeat(16)}/`, "https://8ulduz.az/bolme/namaz/baki/", "https://8ulduz.az/rayon/quba/"], "hələ yayımlanmayan (404) səhifə növbəti dövrəyə qalır");
  assert.ok(logs.at(-1).includes("3 səhifə bildirildi (2 xidmət/mövzu səhifəsi)"));
  await run(NOW + 60e3);
  assert.equal(posts.length, 1, "bildirilmiş səhifə təkrar getmir; 404 olan yenə yoxlanır, amma göndəriləcək heç nə yoxdur");
  await run(NOW + 32 * 86400e3);
  assert.deepEqual(posts[1].urlList, ["https://8ulduz.az/bolme/namaz/baki/", "https://8ulduz.az/rayon/quba/"], "31 gündən sonra bir dəfə də (ayın təqvimi dəyişib)");
});

test("indexnow: a day archive page is sent again when it changed, at most every 6 hours; an unchanged day is not (2026-12-25)", async () => {
  const day = "xeber/gun/2026-12-25/", old = "xeber/gun/2026-12-20/";
  const iso = t => new Date(t * 1000).toISOString();
  const xml = (a, b) => `<urlset><url><loc>https://8ulduz.az/${day}</loc><lastmod>${iso(a)}</lastmod></url><url><loc>https://8ulduz.az/${old}</loc><lastmod>${iso(b)}</lastmod></url>` +
    `<url><loc>https://8ulduz.az/bolme/hava/</loc><lastmod>${iso(a)}</lastmod></url></urlset>`;
  const posts = [];
  const fetch = async (url, init) => init.method === "GET" ? { status: 200, text: async () => "k".repeat(32) }
    : init.method === "HEAD" ? { status: 200 } : (posts.push(JSON.parse(init.body).urlList), { status: 200 });
  const state = {}, t0 = Math.floor(NOW / 1000);
  const run = (now, a, b) => I.run({ index: {}, state, key: "k".repeat(32), pages: I.sitemapPages(xml(a, b)), changed: I.archiveChanges(xml(a, b)), now: now * 1000, fetch, log: () => {} });
  assert.deepEqual(I.archiveChanges(xml(t0, t0 - 9)), { [day]: t0, [old]: t0 - 9 }, "yalnız arxiv ünvanları");
  await run(t0, t0 - 60, t0 - 5 * 86400);
  assert.equal(posts.length, 1);
  await run(t0 + 3600, t0 + 3000, t0 - 5 * 86400);
  assert.equal(posts.length, 1, "dəyişib, amma 6 saat keçməyib");
  await run(t0 + 7 * 3600, t0 + 7 * 3600 - 60, t0 - 5 * 86400);
  assert.deepEqual(posts[1], [`https://8ulduz.az/${day}`], "dəyişən gün yenidən gedir; dəyişməyən gün və lastmod-u hər dövrədə «indi» olan bölmə getmir");
  await run(t0 + 20 * 3600, t0 + 7 * 3600 - 60, t0 - 5 * 86400);
  assert.equal(posts.length, 2, "sonra dəyişməyibsə getmir");
});

// B təftişi (2026-12-25): müqayisə göndərmə vaxtı ilə idisə, göndərişdən az əvvəl yazılıb main-ə sonra çatan versiya heç getmirdi.
test("indexnow: the archive index and a day are resent from exactly 6 hours, and a version stamped just before a resend still goes later (2026-12-25)", async () => {
  const idx = "xeber/gun/", day = "xeber/gun/2026-12-24/";
  const iso = t => new Date(t * 1000).toISOString();
  const xml = (a, b) => `<urlset><url><loc>https://8ulduz.az/${idx}</loc><lastmod>${iso(a)}</lastmod></url><url><loc>https://8ulduz.az/${day}</loc><lastmod>${iso(b)}</lastmod></url></urlset>`;
  const posts = [];
  const fetch = async (url, init) => init.method === "GET" ? { status: 200, text: async () => "k".repeat(32) }
    : init.method === "HEAD" ? { status: 200 } : (posts.push(JSON.parse(init.body).urlList), { status: 200 });
  const state = {}, t0 = Math.floor(NOW / 1000), t1 = t0 + 6 * 3600;
  const run = (now, a, b) => I.run({ index: {}, state, key: "k".repeat(32), pages: I.sitemapPages(xml(a, b)), changed: I.archiveChanges(xml(a, b)), now: now * 1000, fetch, log: () => {} });
  await run(t0, t0 - 60, t0 - 60);
  assert.deepEqual(posts[0], [`https://8ulduz.az/${idx}`, `https://8ulduz.az/${day}`]);
  await run(t1 - 1, t0 + 100, t0 + 100);
  assert.equal(posts.length, 1, "5 saat 59 dəqiqə 59 saniyə: hələ yox");
  await run(t1, t0 + 100, t0 + 100);
  assert.deepEqual(posts[1], [`https://8ulduz.az/${idx}`, `https://8ulduz.az/${day}`], "6 saat tamam: hər ikisi");
  await run(t1 + 600, t1 - 120, t0 + 100);   // t1-dən 2 dəqiqə əvvəl yazılan siyahı main-ə göndərişdən sonra çatıb
  assert.equal(posts.length, 2, "6 saat keçməyib");
  await run(t1 + 6 * 3600, t1 - 120, t0 + 100);
  assert.deepEqual(posts[2], [`https://8ulduz.az/${idx}`], "bildirilməmiş versiya gedir, dəyişməyən gün getmir");
  await run(t1 + 13 * 3600, t1 - 120, t0 + 100);
  assert.equal(posts.length, 3, "sonra yox");
  assert.deepEqual(state.mod, { [idx]: t1 - 120, [day]: t0 + 100 }, "son bildirilən lastmod saxlanır");
});

test("indexnow: a match page goes out once before the game and again when the result is written, not on every pass; team and league pages follow the 31-day rule (2026-12-25)", async () => {
  const game = "idman/oyun/premyer-liqa/qarabag-sabah-2026-27/", team = "idman/komanda/qarabag/", t0 = Math.floor(NOW / 1000), iso = t => new Date(t * 1000).toISOString();
  const xml = t => `<urlset><url><loc>https://8ulduz.az/${team}</loc><lastmod>${iso(t)}</lastmod></url><url><loc>https://8ulduz.az/${game}</loc><lastmod>${iso(t)}</lastmod></url></urlset>`;
  const posts = [], state = {};
  const fetch = async (url, init) => init.method === "GET" ? { status: 200, text: async () => "k".repeat(32) } : init.method === "HEAD" ? { status: 200 } : (posts.push(JSON.parse(init.body).urlList.map(u => u.slice(18))), { status: 200 });
  const run = (now, mod) => I.run({ index: {}, state, key: "k".repeat(32), pages: I.sitemapPages(xml(mod)), changed: I.archiveChanges(xml(mod)), now: now * 1000, fetch, log: () => {} });
  await run(t0, t0 - 60); await run(t0 + 8 * 3600, t0 - 60);
  assert.deepEqual(posts, [[team, game]], "dəyişməyən səhifə təkrar getmir");
  await run(t0 + 30 * 3600, t0 + 29 * 3600);
  assert.deepEqual(posts[1], [game], "nəticə yazılıb");
});

test("indexnow: a slow site cannot hold the step: checks stop after two minutes and the rest goes out next time (2026-12-25)", async () => {
  let t = 0; const posts = [], state = {}, pages = Array.from({ length: 30 }, (_, i) => `idman/komanda/k${i}/`), index = { ["a".repeat(16)]: [T - 60, 4, "gundem"] };
  const fetch = async (url, init) => init.method === "GET" ? { status: 200, text: async () => "k".repeat(32) } : init.method === "HEAD" ? (t += 10e3, { status: 200 }) : (posts.push(JSON.parse(init.body).urlList.length), { status: 200 });
  const run = () => I.run({ index, state, key: "k".repeat(32), pages, now: NOW, clock: () => t, fetch, log: () => {} });
  await run(); assert.ok(t <= 130e3, `yoxlama ${t / 1000} s çəkdi`); assert.ok(posts[0] > 1 && posts[0] < 31, "yoxlanan hissə göndərilir");
  while (posts.reduce((a, b) => a + b) < 31 && posts.length < 9) await run();
  assert.equal(posts.reduce((a, b) => a + b), 31, "qalanı sonrakı dövrələrdə gedir, heç biri iki dəfə yox");
});

test("indexnow: a day that left the archive leaves the state after 31 days, and a new key starts the state again (2026-12-25)", async () => {
  const gone = "xeber/gun/2026-11-25/", idx = "xeber/gun/", t0 = Math.floor(NOW / 1000), DAY = 86400;
  const fetch = async (url, init) => init.method === "GET" ? { status: 200, text: async () => /\/([a-z])\1+\.txt$/.exec(url)?.[1].repeat(32) || "" } : { status: 200 };
  const state = {};
  const run = (now, changed, key = "k") => I.run({ index: {}, state, key: key.repeat(32), pages: Object.keys(changed), changed, now: now * 1000, fetch, log: () => {} });
  await run(t0, { [idx]: t0 - 60, [gone]: t0 - 60 });
  assert.deepEqual(state.mod, { [idx]: t0 - 60, [gone]: t0 - 60 });
  await run(t0 + 20 * DAY, { [idx]: t0 + 20 * DAY - 60 });
  await run(t0 + 32 * DAY, { [idx]: t0 + 32 * DAY - 60 });
  assert.deepEqual(state.mod, { [idx]: t0 + 32 * DAY - 60 }, "silinmiş günün qeydi yaddaşda qalmır");
  await run(t0 + 33 * DAY, {}, "m");
  assert.deepEqual([state.key, state.sent, state.mod], ["m".repeat(32), {}, {}], "açar dəyişəndə köhnə bildirişlərin qeydi qalmır");
});

test("indexnow: the workflow checks out every file the script reads (2026-11-13: sitemaps were missing from the sparse checkout, so no service page was ever sent)", () => {
  const root = path.join(__dirname, "..");
  const yml = fs.readFileSync(path.join(root, ".github/workflows/social.yml"), "utf8");
  const sparse = yml.slice(yml.indexOf("sparse-checkout: |"), yml.indexOf("sparse-checkout-cone-mode")).split(/\r?\n/).map(s => s.trim());
  const src = fs.readFileSync(path.join(root, ".github/scripts/indexnow.cjs"), "utf8");
  const main = src.slice(src.indexOf("async function main()"));
  const reads = [...main.matchAll(/read(?:FileSync)?\("([a-z][^"]+\.(?:xml|json))"/g)].map(m => m[1]).filter(f => !f.startsWith(".social/"));
  assert.deepEqual(reads.sort(), ["sitemap-idman.xml", "sitemap-movzu.xml", "sitemap.xml", "xeber/index.json"]);
  for (const f of reads) assert.ok(sparse.includes(f), `${f} sparse-checkout siyahısında olmalıdır`);
});

test("indexnow: main() announces match, team and league pages from the committed sitemap; a changed page waits until Pages serves its new version (2026-12-26)", async () => {
  const os = require("os"), dir = fs.mkdtempSync(path.join(os.tmpdir(), "indexnow-")), here = process.cwd(), real = globalThis.fetch, key = "ab".repeat(16);
  const game = "idman/oyun/premyer-liqa/qarabag-sabah-2026-27/", team = "idman/komanda/qarabag/", posts = [], iso = t => new Date(t).toISOString().slice(0, 19) + "+00:00";
  const map = t => fs.writeFileSync(path.join(dir, "sitemap-idman.xml"), "<urlset>" + [team, game].map(r => "<url><loc>https://8ulduz.az/" + r + "</loc><lastmod>" + iso(t) + "</lastmod></url>").join("") + "</urlset>");
  fs.writeFileSync(path.join(dir, key + ".txt"), key); fs.mkdirSync(path.join(dir, "xeber")); fs.writeFileSync(path.join(dir, "xeber/index.json"), "{}");
  const t0 = Date.now() - 9 * 3600e3, t1 = Date.now() - 3600e3; let served = t0;
  globalThis.fetch = async (url, init) => init.method === "POST" ? (posts.push(JSON.parse(init.body).urlList.map(u => u.slice(18)).sort()), { status: 200 }) : { status: 200, text: async () => url.endsWith(".txt") ? key : '<meta charset="UTF-8" />\n<meta name="dcterms.modified" content="' + iso(served) + '" />' };
  try {
    process.chdir(dir); map(t0); await I.main(); assert.deepEqual(posts, [[team, game].sort()]);
    const f = path.join(dir, ".social/indexnow.json"), s = JSON.parse(fs.readFileSync(f, "utf8")); for (const k of Object.keys(s.sent)) s.sent[k] -= 8 * 3600; fs.writeFileSync(f, JSON.stringify(s)); // 8 saat əvvəl göndərilib
    map(t1); await I.main(); assert.equal(posts.length, 1, "Pages hələ köhnə versiyanı verir");
    served = t1; await I.main(); assert.deepEqual(posts[1], [game], "nəticə yazılmış səhifə yenidən bildirilir");
  } finally { process.chdir(here); globalThis.fetch = real; }
});
