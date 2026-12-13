// «Sonra göndər» (video-sonra.cjs; koordinator, 2026-12-03): sahibin elementi YouTube/TikTok ritmi səbəbindən ötürüləndə növbəyə düşür,
// video-yeniden GitHub-da ritmin boşalacağı vaxta planlanır; sonra rejimində ritm yenə yoxlanır, tutulubsa yenidən planlanır, gedəndə
// «göndərildi». Eyni iş:şəbəkə ikinci dəfə planlanmır. Muş (iş 47044873250): YT «ritm 96 dəq, son video 50 dəq əvvəl» ilə ötürüldü.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs"), os = require("os"), path = require("path");
const VSN = require("../.github/scripts/video-sonra.cjs");
const Y = require("../.github/scripts/youtube.cjs");

const NOW = Date.parse("2026-12-03T06:13:00Z"), SEC = NOW / 1000, RUN = "47044873250";
const GH = "https://api.github.com/repos/8ulduz/8ulduz/actions/workflows/video-yeniden.yml/dispatches";
function github(status = 204) {
  const calls = [];
  const f = async (url, init = {}) => { calls.push({ url: String(url), body: init.body ? JSON.parse(init.body) : null, auth: init.headers?.authorization }); return { ok: status < 300, status, json: async () => ({}) }; };
  return { f, calls };
}
const ENV = { GH_TOKEN: "ghs_test_token", GITHUB_REPOSITORY: "8ulduz/8ulduz" };

test("planla: only the owner's item (or an explicit request), one dispatch per run:network until its time passes; the delay is the wait + 2 min, capped at 240", async () => {
  const g = github(), st = {}, logs = [];
  assert.deepEqual(await VSN.planla(st, { run: RUN, net: "youtube", m: { id: "x1" }, gozle: 46, env: ENV, fetch: g.f, now: NOW }), { yox: "sahibin elementi deyil" });
  const r = await VSN.planla(st, { run: RUN, net: "youtube", m: { id: "x1", title: "Muşda …", sahib: 1 }, sebeb: "ritm", gozle: 46, env: ENV, fetch: g.f, log: s => logs.push(s), now: NOW });
  assert.deepEqual(r, { plan: true, gecikme: 48 });
  assert.equal(g.calls.length, 1);
  assert.equal(g.calls[0].url, GH);
  assert.equal(g.calls[0].auth, "Bearer ghs_test_token");
  assert.deepEqual(g.calls[0].body, { ref: "main", inputs: { run_id: RUN, sebeke: "youtube", gecikme_deq: "48", sonra: "true" } });
  assert.deepEqual([st.sg[`${RUN}:youtube`].cehd, st.sg[`${RUN}:youtube`].planT, st.sg[`${RUN}:youtube`].gecikme], [1, SEC, 48]);
  assert.match(logs[0], /^youtube: sonra göndər — Muşda … \(iş 47044873250\) 48 dəq sonra \(video-yeniden, 1-ci plan/);
  // Eyni iş:şəbəkə — vaxtı keçməmiş ikinci dəfə dispatch yoxdur (növbəti sosial-video işi də eyni videonu görsə).
  assert.match((await VSN.planla(st, { run: RUN, net: "youtube", m: { sahib: 1 }, gozle: 10, env: ENV, fetch: g.f, now: NOW + 20 * 60e3 })).yox, /artıq planlanıb/);
  assert.equal(g.calls.length, 1);
  // Başqa şəbəkə ayrıcadır; gecikmə 240-dan çox olmur.
  assert.equal((await VSN.planla(st, { run: RUN, net: "tiktok", m: { sahib: 1 }, gozle: 999, env: ENV, fetch: g.f, now: NOW })).gecikme, 240);
  // Göndərildi — bir də planlanmır.
  VSN.bitdi(st, { run: RUN, net: "youtube", now: NOW + 3600e3 });
  assert.deepEqual(await VSN.planla(st, { run: RUN, net: "youtube", m: { sahib: 1 }, env: ENV, fetch: g.f, now: NOW + 5 * 3600e3 }), { yox: "artıq göndərilib" });
  // Açıq istək (audit-sosial f: uğursuz şəbəkəyə ikinci cəhd) — sahib olmasa da.
  assert.equal((await VSN.planla({}, { run: RUN, net: "tiktok", m: { id: "y" }, sebeb: "xeta", hamisi: true, env: ENV, fetch: g.f, now: NOW })).plan, true);
  // Söndürmə; iş nömrəsi yoxdur; GH_TOKEN yoxdur — dispatch olmur, plan yazılmır.
  assert.deepEqual(await VSN.planla({}, { run: RUN, net: "youtube", m: { sahib: 1 }, env: { ...ENV, VIDEO_SONRA: "0" }, fetch: g.f, now: NOW }), { yox: "VIDEO_SONRA=0" });
  assert.deepEqual(await VSN.planla({}, { run: "", net: "youtube", m: { sahib: 1 }, env: ENV, fetch: g.f, now: NOW }), { yox: "iş nömrəsi yoxdur" });
  const s2 = {};
  assert.deepEqual(await VSN.planla(s2, { run: RUN, net: "youtube", m: { sahib: 1 }, env: {}, fetch: g.f, now: NOW, log: () => {} }), { yox: "GH_TOKEN yoxdur" });
  assert.equal(s2.sg[`${RUN}:youtube`].planT, undefined);
});

test("planla: after 8 plans or 60 hours the item drops with a warning (the video artifact lives 3 days); old entries are pruned", async () => {
  const g = github(), st = {}, logs = [];
  let t = NOW;
  for (let i = 0; i < VSN.SONRA_CEHD; i++) { assert.equal((await VSN.planla(st, { run: RUN, net: "youtube", m: { sahib: 1 }, gozle: 30, env: ENV, fetch: g.f, now: t, log: () => {} })).plan, true); t += 70 * 60e3; }
  assert.deepEqual(await VSN.planla(st, { run: RUN, net: "youtube", m: { sahib: 1 }, gozle: 30, env: ENV, fetch: g.f, now: t, log: s => logs.push(s) }), { yox: "cəhd bitdi" });
  // Sakit itmir: jurnala «koordinatora» sətri (koordinator, 2026-12-03).
  assert.match(logs[0], /^::warning::youtube: sonra göndər — .* 8 dəfə planlandı, ritm boşalmadı; düşür — koordinatora bildirilməlidir$/);
  const kohne = {};
  VSN.yaz(kohne, { run: RUN, net: "tiktok", now: NOW - 61 * 3600e3 });
  assert.deepEqual(await VSN.planla(kohne, { run: RUN, net: "tiktok", m: { sahib: 1 }, env: ENV, fetch: g.f, now: NOW, log: () => {} }), { yox: "köhnədir" });
  VSN.temizle(kohne, NOW + 30 * 3600e3);
  assert.deepEqual(kohne.sg, {});
});

// --- youtube.cjs ilə: sahibin elementi ritmdə ötürülür → plan; sonra rejimi: ritm boşdursa yüklənir, tutulubsa yenidən planlanır ----
const box = (type, ...parts) => { const body = Buffer.concat(parts.map(p => (Buffer.isBuffer(p) ? p : Buffer.from(p, "latin1")))); const h = Buffer.alloc(8); h.writeUInt32BE(8 + body.length); h.write(type, 4, "latin1"); return Buffer.concat([h, body]); };
function mp4(salt) {
  const mvhd = (() => { const b = Buffer.alloc(100); b.writeUInt32BE(1000, 12); b.writeUInt32BE(30000, 16); return box("mvhd", b); })();
  const tkhd = (w, h) => { const b = Buffer.alloc(84), m = 40; b.writeInt32BE(0x10000, m); b.writeInt32BE(0x10000, m + 16); b.writeInt32BE(0x40000000, m + 32); b.writeUInt32BE(w * 65536, 76); b.writeUInt32BE(h * 65536, 80); return box("tkhd", b); };
  const hdlr = k => { const b = Buffer.alloc(25); b.write(k, 8, "latin1"); return box("hdlr", b); };
  const moov = box("moov", mvhd, box("trak", tkhd(0, 0), box("mdia", hdlr("soun"))), box("trak", tkhd(1080, 1920), box("mdia", hdlr("vide"))), box("udta", box("meta", Buffer.alloc(4), box("ilst", box("\xa9cmt", box("data", Buffer.from([0, 0, 0, 1, 0, 0, 0, 0]), "8ulduz.az"))))));
  const pad = Buffer.alloc(3000, 7); pad.write(salt, 0);
  return Buffer.concat([box("ftyp", "isom", Buffer.from([0, 0, 2, 0]), "isomiso2avc1mp41"), moov, box("mdat", pad)]);
}
function qovluq(meta = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "sonra-"));
  fs.writeFileSync(path.join(dir, "video.mp4"), mp4(String(Math.random())));
  fs.writeFileSync(path.join(dir, "video.json"), JSON.stringify({ id: "a1b2c3d4e5f60718", own: true, title: "Muşda avtosalonun qarşısındakı ailəyə avtomobil hədiyyə ediləcək", summary: "Ailə maşınların yanında şəkil çəkdirir.",
    createdAt: new Date(NOW - 5 * 60e3).toISOString(), source: "Boşuna Tıklama (X)", sourceUrl: "https://x.com/bosunatiklama/status/2127752929318993967", category: "dunya", kind: "x", lang: "az", sahib: 1, ...meta }));
  return dir;
}
const KEYS = { YOUTUBE_CLIENT_ID: "123-abc.apps.googleusercontent.com", YOUTUBE_CLIENT_SECRET: "GOCSPX-client-secret-XYZ", YOUTUBE_REFRESH_TOKEN: "1//refresh-token-000-abc", YOUTUBE_RETRY_MS: "0" };
const SESSION = "https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&upload_id=S1";
function yt() {
  const calls = [];
  const res = (status, j, headers = {}) => new Response(j === undefined ? null : JSON.stringify(j), { status, headers: { "content-type": "application/json", ...headers } });
  const fetch = async (url, init = {}) => {
    url = String(url); calls.push({ url, body: typeof init.body === "string" ? init.body : undefined });
    if (url === GH) return { ok: true, status: 204, json: async () => ({}) };
    if (url === SESSION) return res(201, { id: "vidSONRA", status: { uploadStatus: "uploaded", privacyStatus: "public" } });
    if (url === "https://oauth2.googleapis.com/token") return res(200, { access_token: "ya29." + "a".repeat(30), expires_in: 3599, scope: "https://www.googleapis.com/auth/youtube.upload https://www.googleapis.com/auth/youtube.readonly", token_type: "Bearer" });
    if (url.includes("/youtube/v3/channels?")) return res(200, { items: [{ id: "UC8", contentDetails: { relatedPlaylists: { uploads: "UU8" } }, statistics: { videoCount: "3" } }] });
    if (url.startsWith("https://www.googleapis.com/upload/youtube/v3/videos?") && init.method === "POST") return res(200, {}, { location: SESSION });
    if (url.includes("/youtube/v3/playlistItems?") || url.includes("/youtube/v3/videos?")) return res(200, { items: [] });
    if (url.includes("/youtube/v3/commentThreads?")) return res(200, { id: "c" });
    throw new Error("gözlənilməyən sorğu " + url);
  };
  return { fetch, calls };
}
const state = lastMin => ({ last: SEC - lastMin * 60, posted: { p1: { t: SEC - 5 * 3600, v: "v1", k: "xeber" }, p2: { t: SEC - 3 * 3600, v: "v2", k: "xeber" } } });

test("youtube: the owner's video skipped for the rhythm (Muş: 50 min since the last, rhythm 96) is planned for 48 min later; an ordinary video is not", async () => {
  const st = state(50), y = yt(), logs = [];
  const res = await Y.run({ videos: Y.readVideos(qovluq()), env: { ...KEYS, ...ENV, GITHUB_RUN_ID: RUN }, now: NOW, fetch: y.fetch, state: st, log: s => logs.push(s) });
  assert.equal(res.posted.length, 0);
  const d = y.calls.filter(c => c.url === GH);
  assert.equal(d.length, 1, logs.join(" | "));
  assert.deepEqual(JSON.parse(d[0].body).inputs, { run_id: RUN, sebeke: "youtube", gecikme_deq: "48", sonra: "true" });
  assert.ok(logs.some(s => /^youtube: sonra göndər — .* 48 dəq sonra/.test(s)), logs.join(" | "));
  // Adi (sahibsiz) video ritmdə ötürülür, planlanmır (növbəti sosial-video öz videosunu gətirir).
  const y2 = yt();
  await Y.run({ videos: Y.readVideos(qovluq({ sahib: undefined, kind: "xeber", category: "gundem", sourceUrl: "https://apa.az/x" })), env: { ...KEYS, ...ENV, GITHUB_RUN_ID: RUN }, now: NOW, fetch: y2.fetch, state: state(50), log: () => {} });
  assert.equal(y2.calls.filter(c => c.url === GH).length, 0);
});

test("youtube sonra mode (video-yeniden): rhythm still applies — busy: planned again; free: uploaded and marked sent, never planned again", async () => {
  const env = { ...KEYS, ...ENV, YOUTUBE_EL: "1", YOUTUBE_SONRA: "1", SONRA_RUN: RUN, GITHUB_RUN_ID: "47099999999" };
  // Plan vaxtı çatdı, amma arada başqa video getdi (son video 20 dəq əvvəl): yenidən planlanır (2-ci plan), yüklənmir.
  const st = state(20);
  VSN.yaz(st, { run: RUN, net: "youtube", now: NOW - 90 * 60e3 }); Object.assign(st.sg[`${RUN}:youtube`], { planT: SEC - 90 * 60, gecikme: 48, cehd: 1 });
  const y = yt(), logs = [];
  const a = await Y.run({ videos: Y.readVideos(qovluq()), env, now: NOW, fetch: y.fetch, state: st, log: s => logs.push(s) });
  assert.equal(a.posted.length, 0);
  assert.deepEqual(JSON.parse(y.calls.find(c => c.url === GH).body).inputs, { run_id: RUN, sebeke: "youtube", gecikme_deq: "78", sonra: "true" });
  assert.equal(st.sg[`${RUN}:youtube`].cehd, 2);
  // Ritm boşdur: yüklənir, növbədə göndərildi.
  const st2 = state(100), y2 = yt();
  VSN.yaz(st2, { run: RUN, net: "youtube", now: NOW - 60 * 60e3 });
  const lb = [], b = await Y.run({ videos: Y.readVideos(qovluq()), env, now: NOW, fetch: y2.fetch, state: st2, log: s => lb.push(s) });
  assert.deepEqual(b.posted.map(p => p[1]), ["vidSONRA"], lb.join(" | "));
  assert.equal(st2.sg[`${RUN}:youtube`].gonderildi, SEC);
  assert.equal(y2.calls.filter(c => c.url === GH).length, 0);
  // Əl ilə (sonra rejimi olmadan) əvvəlki kimi: ritm gözlənmir.
  const y3 = yt();
  const c = await Y.run({ videos: Y.readVideos(qovluq()), env: { ...KEYS, YOUTUBE_EL: "1" }, now: NOW, fetch: y3.fetch, state: state(20), log: () => {} });
  assert.equal(c.posted.length, 1);
});

test("tiktok: pause, daily cap and gap plan the owner's item the same way; a sent draft is marked; the workflows ship the module and allow the dispatch", () => {
  const tk = fs.readFileSync(path.join(__dirname, "../.github/scripts/tiktok.cjs"), "utf8");
  assert.match(tk, /const sonra = \(sebeb, gozle\) => \{\s+if \(son != null\) return;\s+const \{ m, id \} = list\[0\];/);
  assert.match(tk, /gunPlan\.tekrarYer\(bolgu, state, "tiktok", m, now, gozle\)/);
  assert.match(tk, /VSN\.planla\(state, \{ run: VSN\.isOf\(env\), net: "tiktok", m: \{ \.\.\.m, id, .*pay: gunPlan\.nov\(m\).*\},\s+sebeb, gozle, env, fetch: f, log: ctx\.log, now, hamisi: opt\.sonra \|\| planli \}\);/);
  for (const re of [/await sonra\("fasilə", Math\.ceil\(\(pause - sec\) \/ 60\)\)/, /await sonra\("gündəlik hədd", 60\)/, /await sonra\("ara", opt\.minGapMin - lastAgo\)/]) assert.match(tk, re);
  assert.match(tk, /res\.posted\.push\(\[mode, v\.id, st\]\);\n    VSN\.bitdi\(state, \{ run: VSN\.isOf\(env\), net: "tiktok", now \}\);/);
  const wf = n => fs.readFileSync(path.join(__dirname, "../.github/workflows", n), "utf8");
  for (const n of ["youtube.yml", "tiktok.yml"]) { assert.match(wf(n), /\n  post:\n[\s\S]*?permissions:\n      contents: read\n      actions: write\n/, n); assert.match(wf(n), /GH_TOKEN: \$\{\{ github\.token \}\}/, n); assert.match(wf(n), /\.github\/scripts\/video-sonra\.cjs/, n); }
  const sv = wf("sosial-video.yml");
  // tiktok: contents: write yalnız tiktok.yml-in sirrsiz «veziyyet» işi üçündür (token zənciri «tiktok-veziyyet» budağına; boşluq 6,
  // tests/veziyyet.test.cjs) — sətrin şərhi bunu deyir; youtube yalnız oxuyur.
  for (const [n, c] of [["tiktok", "write   # yalnız tiktok\\.yml-in sirrsiz «veziyyet» işi üçün[^\n]*"], ["youtube", "read"]])
    assert.match(sv, new RegExp(`\n  ${n}:\n    needs: video\n    # actions: write[^\n]*\n    permissions:\n      contents: ${c}\n      actions: write\n`), n);
  const vy = wf("video-yeniden.yml");
  assert.match(vy, /sonra:\n\s+description: .*\n\s+type: boolean\n\s+default: false/);
  assert.match(vy, /YOUTUBE_SONRA: \$\{\{ inputs\.sonra && '1' \|\| '' \}\}\n\s+SONRA_RUN: \$\{\{ inputs\.run_id \}\}/);
  assert.match(vy, /TIKTOK_SONRA: \$\{\{ inputs\.sonra && '1' \|\| '' \}\}\n\s+SONRA_RUN: \$\{\{ inputs\.run_id \}\}/);
});

test("Facebook/Instagram (audit-sosial f): attempt 1 then 2 by the same run, never a 3rd; pt, attempt and error reach the dispatch and the queue; the same attempt is not planned twice", async () => {
  const g = github(), st = {}, logs = [];
  const p = o => VSN.planla(st, { run: RUN, net: "instagram", m: { id: "x9", title: "Bakıda …" }, sebeb: "xeta", hamisi: true, pt: "1764742000", env: ENV, fetch: g.f, log: s => logs.push(s), now: NOW, ...o });
  assert.deepEqual(await p({ cehd: 1, e: "HTTP 500 Request processing failed" }), { plan: true, gecikme: 15 });
  assert.deepEqual(g.calls[0].body.inputs, { run_id: RUN, sebeke: "instagram", gecikme_deq: "15", sonra: "true", pt: "1764742000", cehd: "1" });
  const e = st.sg[`${RUN}:instagram`];
  assert.deepEqual([e.pt, e.c, e.e, e.planC], ["1764742000", 1, "HTTP 500 Request processing failed", 1]);
  assert.deepEqual(await p({ cehd: 1, now: NOW + 60e3 }), { yox: "FB/IG: 1-ci cəhd artıq planlanıb" });
  // İkinci cəhdi birincinin işi özü planlayır (15 dəq sonra) — gözləmə pəncərəsi onu saxlamır.
  assert.deepEqual(await p({ cehd: 2, now: NOW + 16 * 60e3 }), { plan: true, gecikme: 15 });
  assert.equal(g.calls[1].body.inputs.cehd, "2");
  assert.deepEqual(await p({ cehd: 3, now: NOW + 40 * 60e3 }), { yox: "FB/IG: 2 cəhddən sonra yazılmır" });
  assert.deepEqual(await p({ cehd: "" }), { yox: "FB/IG: cehd (1 və ya 2) verilməyib" });
  assert.equal(g.calls.length, 2);
  assert.deepEqual(await VSN.planla({}, { run: RUN, net: "telegram", hamisi: true, env: ENV, fetch: g.f, now: NOW }), { yox: "şəbəkə tanınmır: telegram" });
  // video-yeniden: FB/IG seçimi var, YouTube və TikTok işləri FB/IG-də işləmir.
  const vy = fs.readFileSync(path.join(__dirname, "../.github/workflows/video-yeniden.yml"), "utf8");
  assert.match(vy, /options: \[hamisi, youtube, tiktok, facebook, instagram\]/);
  assert.match(vy, /pt:\n\s+description: .*\n\s+type: string\n\s+default: ""\n\s+cehd:\n\s+description: .*\n\s+type: string\n\s+default: ""/);
  assert.equal((vy.match(/\(inputs\.sebeke == 'hamisi' \|\| inputs\.sebeke == 'youtube'\)/g) || []).length, 2, "gozle və youtube");
  assert.match(vy, /\(inputs\.sebeke == 'hamisi' \|\| inputs\.sebeke == 'tiktok'\) && needs\.gozle-tiktok/);
});

test("audit-sosial (f) call shape: girisler { pt, cehd } and maxCehd 2, no owner flag needed for Facebook/Instagram; maxCehd also caps YouTube/TikTok plans", async () => {
  const g = github(), st = {};
  const p = (cehd, now = NOW) => VSN.planla(st, { run: RUN, net: "facebook", sebeb: "xeta: HTTP 500", gozle: 15, maxCehd: 2, girisler: { pt: "1764742000", cehd }, env: ENV, fetch: g.f, log: () => {}, now });
  assert.deepEqual(await p(1), { plan: true, gecikme: 17 });
  assert.deepEqual(g.calls[0].body.inputs, { run_id: RUN, sebeke: "facebook", gecikme_deq: "17", sonra: "true", pt: "1764742000", cehd: "1" });
  assert.equal((await p(2, NOW + 17 * 60e3)).plan, true);
  assert.deepEqual(await p(3, NOW + 40 * 60e3), { yox: "FB/IG: 2 cəhddən sonra yazılmır" });
  const logs = [], s2 = {};
  for (let i = 0; i < 2; i++) await VSN.planla(s2, { run: RUN, net: "tiktok", m: { sahib: 1 }, gozle: 5, maxCehd: 2, env: ENV, fetch: g.f, log: () => {}, now: NOW + i * 60 * 60e3 });
  assert.deepEqual(await VSN.planla(s2, { run: RUN, net: "tiktok", m: { sahib: 1 }, gozle: 5, maxCehd: 2, env: ENV, fetch: g.f, log: s => logs.push(s), now: NOW + 3 * 3600e3 }), { yox: "cəhd bitdi" });
  assert.match(logs[0], /2 dəfə planlandı, ritm boşalmadı; düşür — koordinatora bildirilməlidir$/);
});

test("planla: video-yeniden itself (SONRA_RUN) re-plans once its planned time has passed, but not before; an ordinary run stays blocked for gecikme+30 min", async () => {
  const g = github(), st = {};
  const m = { id: "x1", title: "tomek525", sahib: 1 };
  assert.equal((await VSN.planla(st, { run: RUN, net: "youtube", m, gozle: 9, env: ENV, fetch: g.f, now: NOW })).plan, true);   // gecikme 11
  const T1 = NOW + 12 * 60e3;
  assert.match((await VSN.planla(st, { run: RUN, net: "youtube", m, gozle: 20, env: ENV, fetch: g.f, now: T1 })).yox, /artıq planlanıb/, "adi iş bloklanır");
  assert.match((await VSN.planla(st, { run: RUN, net: "youtube", m, gozle: 20, env: { ...ENV, SONRA_RUN: RUN }, fetch: g.f, now: NOW + 2 * 60e3 })).yox, /artıq planlanıb/, "vaxt çatmayıb");
  const r = await VSN.planla(st, { run: RUN, net: "youtube", m, gozle: 20, env: { ...ENV, SONRA_RUN: RUN }, fetch: g.f, now: T1, hamisi: true });
  assert.deepEqual(r, { plan: true, gecikme: 22 });
  assert.equal(g.calls.length, 2);
});
