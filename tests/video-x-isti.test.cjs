// İsti X hesabları (.github/scripts/video-x-isti.cjs; koordinator, 2026-12-01: dünya/X aşkarlaması median 113 dəq → ≤ 10). FxTwitter pulsuz
// üçüncü tərəfdir: kiçik siyahı, saatlıq hədd, geri çəkilmə, X yazıçısının sorğularını qabaqlamamaq. Şəbəkə yoxdur: cavablar saxtadır.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs"), os = require("os"), path = require("path");
const XI = require("../.github/scripts/video-x-isti.cjs");
const VD = require("../.github/scripts/video-dunya.cjs");

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), "xi-"));
const NOW = Date.parse("2026-12-01T10:00:00Z");
const post = (o = {}) => ({ id: "1995000000000000001", text: "Stephen Curry hits a game-winner from the logo as Warriors beat Lakers 120-118", created_timestamp: (NOW - 10 * 60e3) / 1000, views: 40000,
  author: { screen_name: "NBA" }, media: { videos: [{ formats: [{ container: "mp4", bitrate: 832000, url: "https://video.twimg.com/amplify_video/1/vid/avc1/720x1280/a.mp4?tag=1" },
    { container: "mp4", bitrate: 2176000, url: "https://video.twimg.com/amplify_video/1/vid/avc1/1080x1920/b.mp4" }] }] }, ...o });
const cavab = (status, body) => ({ ok: status >= 200 && status < 300, status, json: async () => body, headers: { get: () => null } });
// Saxta şəbəkə: X yazıçısının işləri (GitHub API) və FxTwitter.
function sebeke({ yazici = [], fx = () => cavab(200, { results: [post()] }) } = {}, asked = []) {
  return async (url, o = {}) => {
    asked.push(url);
    if (/x-yazici\.yml\/runs/.test(url)) return cavab(200, { workflow_runs: yazici });
    if (/api\.fxtwitter\.com\/2\/profile\//.test(url)) { assert.match(o.headers?.["user-agent"] || "", /Mozilla/); return fx(url); }
    throw new Error(`gözlənilməz ${url}`);
  };
}
const ENV = (x = {}) => ({ GH_TOKEN: "t", ...x });

test("isti hesablar: a small measured list (≤ 20 accounts, none on the broadcaster ban list), each with a topic the X weights know", () => {
  const h = XI.hesablar();
  assert.ok(h.length >= 10 && h.length <= 20, `${h.length} hesab`);
  assert.ok(h.some(x => x.a === "Reportaj_biz" && x.n === "Reportaj.biz" && x.m === "xeber"), "Reportaj_biz isti siyahıdadır");
  const D = require("../.github/scripts/video-dil.cjs").dil(), deny = new RegExp(D.x.qadagan, "i");
  for (const x of h) { assert.ok(!deny.test(x.a), `${x.a}: x.qadagan`); assert.ok(D.x.movzular[x.m] > 0, `${x.a}: mövzu ${x.m}`); }
  assert.equal(new Set(h.map(x => x.a.toLowerCase())).size, h.length, "təkrar yoxdur");
});

test("isti hesablar: a fresh video post becomes a list row without explanation (fx); reposts, replies, sensitive, noted, old and video-less posts do not", () => {
  const h = { a: "NBA", n: "NBA", m: "idman" };
  const x = XI.setir(h, post(), NOW, {});
  assert.deepEqual({ ...x, src: undefined }, { id: "1995000000000000001", a: "NBA", n: "NBA", m: "idman", u: "https://video.twimg.com/amplify_video/1/vid/avc1/720x1280/a.mp4?tag=1", t: new Date(NOW - 10 * 60e3).toISOString(), v: 40000, c: "", src: undefined, fx: 1 }, "≤ 1 Mbit/s mp4");
  for (const [ad, p] of [["repost", { reposted_by: {} }], ["cavab", { replying_to: "x" }], ["həssas", { possibly_sensitive: true }], ["icma qeydi", { community_note: {} }],
    ["başqa müəllif", { author: { screen_name: "ESPN" } }], ["köhnə (> DX_YAS_DEQ)", { created_timestamp: (NOW - 181 * 60e3) / 1000 }], ["videosuz", { media: {} }], ["qısa mətn", { text: "wow" }]]) {
    assert.equal(XI.setir(h, post(p), NOW, {}), null, ad);
  }
});

test("isti hesablar: each account at most every 5 minutes, a few per step, 2 s apart; a new fresh video is written to the job folder with its first sighting", async () => {
  const dir = tmp(), file = path.join(dir, "x-isti.json"), state = {}, asked = [], yat = [];
  const n = await XI.yoxla({ state, env: ENV(), fetch: sebeke({}, asked), now: NOW, file, yat: async ms => yat.push(ms), log: () => {} });
  assert.equal(n, 1, "eyni video üç hesabın cavabında — bir dəfə");
  const fx = asked.filter(u => /fxtwitter/.test(u));
  assert.equal(fx.length, 3, "addımda X_ISTI_ADDIM (3) hesab");
  assert.deepEqual(yat, [2000, 2000], "sorğular arası 2 s");
  assert.equal(JSON.parse(fs.readFileSync(file, "utf8")).items.length, 1);
  assert.equal(state.gs[VD.xId("1995000000000000001")], Math.floor(NOW / 1000), "ilk görünmə");
  // 30 s sonra: növbəti 3 hesab (ilk 3-ü 5 dəqiqə gözləyir); siyahıdakı hesablar bir dəfə, sonra 5 dəqiqə heç biri.
  const hesab = XI.hesablar().length;
  for (let i = 1; i < Math.ceil(hesab / 3); i++) await XI.yoxla({ state, env: ENV(), fetch: sebeke({}, asked), now: NOW + i * 30e3, file, yat: async () => {}, log: () => {} });
  const say = asked.filter(u => /fxtwitter/.test(u));
  assert.equal(say.length, hesab);
  assert.equal(new Set(say).size, hesab, "hər hesab bir dəfə");
  await XI.yoxla({ state, env: ENV(), fetch: sebeke({}, asked), now: NOW + 200e3, file, yat: async () => {}, log: () => {} });
  assert.equal(asked.filter(u => /fxtwitter/.test(u)).length, hesab, "5 dəqiqə keçməyib");
  assert.equal(state.xi.q.length, hesab);
});

test("isti hesablar: never ahead of the X writer (its run started < 5 min ago — no request), an hourly cap with a log line per hour, exponential back-off on 429/5xx", async () => {
  const dir = tmp(), file = path.join(dir, "x-isti.json"), asked = [], logs = [];
  // X yazıçısı 2 dəqiqə əvvəl başlayıb — FxTwitter-ə sorğu yoxdur; 6 dəqiqə əvvəl — var.
  let state = {};
  await XI.yoxla({ state, env: ENV(), fetch: sebeke({ yazici: [{ run_started_at: new Date(NOW - 120e3).toISOString() }] }, asked), now: NOW, file, yat: async () => {} });
  assert.equal(asked.filter(u => /fxtwitter/.test(u)).length, 0);
  await XI.yoxla({ state, env: ENV(), fetch: sebeke({ yazici: [{ run_started_at: new Date(NOW - 360e3).toISOString() }] }, asked), now: NOW, file, yat: async () => {} });
  assert.equal(asked.filter(u => /fxtwitter/.test(u)).length, 3);
  // GitHub API cavab vermirsə — soruşmuruq.
  asked.length = 0;
  await XI.yoxla({ state: {}, env: ENV(), fetch: async u => { asked.push(u); if (/fxtwitter/.test(u)) return cavab(200, { results: [] }); throw new Error("api"); }, now: NOW, file, yat: async () => {} });
  assert.equal(asked.filter(u => /fxtwitter/.test(u)).length, 0);
  // Saatlıq hədd: X_ISTI_SAAT=4 — 4 sorğudan sonra saat bitənə qədər yox; yeni saatda əvvəlki saatın sayı jurnalda.
  state = {}; asked.length = 0;
  const env = ENV({ X_ISTI_SAAT: "4", X_ISTI_ARA_S: "0" });
  for (let i = 0; i < 4; i++) await XI.yoxla({ state, env, fetch: sebeke({}, asked), now: NOW + i * 30e3, file, yat: async () => {}, log: s => logs.push(s) });
  assert.equal(asked.filter(u => /fxtwitter/.test(u)).length, 4);
  assert.ok(logs.some(s => /saatlıq hədd \(4 sorğu\) dolub/.test(s)));
  await XI.yoxla({ state, env, fetch: sebeke({}, asked), now: NOW + 3600e3 + 60e3, file, yat: async () => {}, log: s => logs.push(s) });
  assert.ok(logs.some(s => /10:00 UTC saatında 4 sorğu \(FxTwitter, hədd 4\)/.test(s)), logs.join(" | "));
  // 429: 2, sonra 4 dəqiqə heç bir sorğu; uğurlu cavab geri çəkilməni sıfırlayır.
  state = {}; asked.length = 0; logs.length = 0;
  const e429 = sebeke({ fx: () => cavab(429, {}) }, asked);
  await XI.yoxla({ state, env: ENV(), fetch: e429, now: NOW, file, yat: async () => {}, log: s => logs.push(s) });
  assert.equal(asked.filter(u => /fxtwitter/.test(u)).length, 1, "ilk 429-da dayanır");
  assert.deepEqual(state.xi.g, { k: 1, u: NOW / 1000 + 120 });
  await XI.yoxla({ state, env: ENV(), fetch: e429, now: NOW + 100e3, file, yat: async () => {} });
  assert.equal(asked.filter(u => /fxtwitter/.test(u)).length, 1, "geri çəkilmə dövründə sorğu yoxdur");
  await XI.yoxla({ state, env: ENV(), fetch: sebeke({ fx: () => cavab(503, {}) }, asked), now: NOW + 130e3, file, yat: async () => {} });
  assert.deepEqual(state.xi.g, { k: 2, u: NOW / 1000 + 130 + 240 }, "4 dəqiqə");
  await XI.yoxla({ state, env: ENV(), fetch: sebeke({}, asked), now: NOW + 400e3, file, yat: async () => {} });
  assert.equal(state.xi.g, null);
  assert.ok(logs.some(s => /::warning::.*FxTwitter 429.*2 dəq sorğu yoxdur/.test(s)));
  // Söndürmə.
  assert.equal(await XI.yoxla({ state: {}, env: ENV({ X_ISTI: "0" }), fetch: async () => { throw new Error("sorğu olmamalıdır"); }, now: NOW, file }), 0);
});

test("isti hesablar: the X candidate list takes the hot-account video without an explanation — checks run on the post's own text; the same text request writes the explanation", async () => {
  const D = require("../.github/scripts/video-dil.cjs").dil();
  const x = XI.setir({ a: "NBA", n: "NBA", m: "idman" }, post(), NOW, {});
  const pool = VD.xNamizedler([x], { state: {}, now: NOW, policy: () => false, o: VD.xOptions({}, D), D });
  assert.equal(pool.length, 1, "sürət: 40 000 baxış 30 dəq minimumla — saatda 80 000 ≥ 25 000");
  assert.equal(pool[0].fx, true); assert.equal(pool[0].c, "");
  assert.equal(VD.xNamizedler([{ ...x, v: 5000 }], { state: {}, now: NOW, policy: () => false, o: VD.xOptions({}, D), D }).length, 0, "zəif sürət");
  assert.equal(VD.xNamizedler([x], { state: {}, now: NOW, policy: a => /Curry/.test(a.title), o: VD.xOptions({}, D), D }).length, 0, "saytın qaydası paylaşımın mətninə");
  // Sorğu: izah yoxdur → «izah» sahəsi istənir.
  const p = VD.xPromptOf("", "Stephen Curry hits a game-winner", "NBA", D);
  assert.match(p, /İzah verilməyib: "izah" sahəsinə/);
  assert.match(p, /\{"elave": "\.\.\.", "basliq": "", "qisa_basliq": "", "qisa": "", "izah": "\.\.\."\}/);
  assert.doesNotMatch(VD.xPromptOf("Bizim izahımız.", "mətn", "NBA", D), /"izah"/);
});

test("isti hesablar: xMetn writes the explanation in the same request for a hot-account video; no explanation in the answer — the video is not taken", async () => {
  const D = require("../.github/scripts/video-dil.cjs").dil(), asked = [];
  const gem = body => async (url, o = {}) => {
    if (/models\?pageSize/.test(url)) return { ok: true, json: async () => ({ models: [{ name: "models/gemini-3.5-flash-lite", supportedGenerationMethods: ["generateContent"] }] }) };
    // Ekran başlığının ikinci sorğusu (VS.qisaSigan; sahib, 2026-12-06 — başlıq 2 sətrə sığmır): bu testin mövzusu deyil, ayrıca sayılır.
    if (/Əvvəlki variant qəbul olunmadı/.test(o.body || "")) return { ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text: "{}" }] } }] }) };
    asked.push(url);
    return { ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text: JSON.stringify(body) }] } }] }) };
  };
  const c = { id: VD.xId("1995000000000000001"), c: "", fx: true, x: { id: "1995000000000000001", a: "NBA", n: "NBA", src: "Stephen Curry hits a game-winner from the logo as Warriors beat Lakers 120-118" } };
  const esli = "Stephen Curry hits a game-winner from the logo as Warriors beat Lakers 120-118 in Los Angeles on Sunday night";
  const env = { GEMINI_API_KEY: "g", VIDEO_GEMINI_WAIT_MS: "0" };
  const m = await VD.xMetn(c, { env, fetch: gem({ izah: "Stiven Karri son saniyədə meydanın ortasından atışla Uorriorsa qələbə qazandırıb.",
    elave: "Uorriors Los-Ancelesdə Leykersi 120:118 hesabı ilə məğlub edib. Həlledici atış oyunun son saniyəsində meydanın mərkəzindən edilib. Karri komandanın qələbəsində əsas rolu oynayıb." }), policy: () => false, log: () => {}, D, esli });
  assert.ok(m.text, JSON.stringify(m));
  assert.match(m.izah, /^Stiven Karri son saniyədə/);
  assert.equal(asked.length, 1, "bir Gemini sorğusu");
  const yox = await VD.xMetn(c, { env, fetch: gem({ elave: "Uorriors Los-Ancelesdə Leykersi 120:118 hesabı ilə məğlub edib. Həlledici atış son saniyədə edilib." }), policy: () => false, log: () => {}, D, esli });
  assert.equal(yox.yox, "izah yazılmadı");
});

test("sosial-video: the warm picker reads the hot accounts every step (live queue only), the state keeps xi, the workflow ships the module and its list", () => {
  const root = path.join(__dirname, ".."), read = f => fs.readFileSync(path.join(root, f), "utf8");
  const sv = read(".github/scripts/sosial-video.cjs"), dovr = sv.slice(sv.indexOf('if (cmd === "sec") {'), sv.indexOf('if (cmd === "real") {'));
  assert.match(dovr, /if \(io\.on && canli\) await Promise\.all\(\[\s*XI\.yoxla\(\{ state, now: t, log: yaz \}\),\s*VTL\.yoxla\([^;]+\]\);[\s\S]+ortukluSec\(args/);
  const SV = require("../.github/scripts/sosial-video.cjs"), f = path.join(tmp(), "state.json");
  fs.writeFileSync(f, JSON.stringify({ xi: { s: { NBA: 1 }, q: [1] } }));
  assert.deepEqual(SV.readState(f, NOW).xi, { s: { NBA: 1 }, q: [1] });
  const wf = read(".github/workflows/sosial-video.yml");
  for (const p of [".github/scripts/video-x-isti.cjs", ".github/x-isti-hesablar.json"]) assert.equal(wf.split(p).length, 3, `${p}: sparse-checkout və PR yolu`);
  assert.match(wf, /X_ISTI_SAAT: \$\{\{ vars\.X_ISTI_SAAT \}\}/);
});
