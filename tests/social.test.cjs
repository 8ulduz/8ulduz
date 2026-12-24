// .github/scripts/social.cjs: saytın xəbərləri öz profillərimizdə (sahib, 2026-11-05).
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs"), path = require("path"), os = require("os");
const S = require("../.github/scripts/social.cjs");

const NOW = Date.parse("2026-11-05T15:00:00Z");
const ago = m => new Date(NOW - m * 60e3).toISOString();
const art = (id, o = {}) => ({ id: id.padEnd(16, "0"), title: `Xəbər ${id}`, summary: "Qısa xülasə", category: "gundem", lang: "az", publishedAt: ago(10), alts: [{}, {}, {}], ...o });
const opt = S.options({});

test("Reportaj_biz siqnalı yalnız uyğun təzə xəbərin sırasını dəyişir",async()=>{
  const title = "Qəbələdə avtomobil körpüdən aşdı: 2 yaralı";
  const t = { author:{screen_name:"Reportaj_biz",id:"2050157446988005376"},text:"🔴 "+title+"\nhttps://reportaj.biz/",created_timestamp:NOW/1000-60 };
  let calls = 0;
  const f = async url => {
    calls++;
    if (url.includes("fxtwitter")) return {ok:true,json:async()=>({results:[t,{...t,author:{...t.author,id:"1"},text:"Başqa hadisə burada baş verdi"}]})};
    return {ok:true,text:async()=>"<item><title>"+title+"</title><pubDate>"+ago(5)+"</pubDate></item>"};
  };
  const cache = {}, log = ()=>{};
  const rows = await S.reportajOxu(NOW,{cache,f,log});
  assert.equal(rows.length,1);
  assert.equal(rows[0].at,Date.parse(ago(5)));
  await S.reportajOxu(NOW+30000,{cache,f,log});
  assert.equal(calls,2);
  const a = art("a",{title}), b = art("b",{title:title.replace("2","3"),publishedAt:ago(1)});
  const old = art("c",{title,publishedAt:ago(90)});
  assert.equal(S.reportajIsare([a,b,old],rows,NOW,log),1);
  assert.equal(S.candidates([b,a],NOW,{...opt,minSources:4})[0],a);
  assert.deepEqual(S.candidates([a],NOW,{...opt,minSources:5}),[]);
  assert.equal(S.reportajBal(a,NOW+3600000),1);
  const fallback = await S.reportajOxu(NOW,{cache:{},f:url=>url.includes("fxtwitter")?Promise.reject(Error("500")):f(url),log});
  assert.deepEqual(fallback,rows);
  assert.deepEqual(await S.reportajOxu(NOW,{cache:{},f:async()=>{throw Error("offline")},log}),[]);
  assert.deepEqual(await S.reportajOxu(NOW,{cache:{},f,env:{REPORTAJ_X:"0"},log}),[]);
});
// Ümumi qaydanı (fasilə, təkrar, mövzu) yoxlayan testlər Telegram-ı adi şəbəkə kimi işlədir: onun seyrək qaydası (2026-11-29) ayrıca testdədir.
const TG_OLD = { TELEGRAM_MIN_SOURCES: "4", TELEGRAM_MIN_GAP_MIN: "18", TELEGRAM_DAILY_MAX: "99", TELEGRAM_HOURS: "0-24" };

test("social: only Azerbaijani stories covered by 4+ sources (or the President section) within 3 hours, biggest first", () => {
  const list = S.candidates([
    art("a1", { alts: [{}, {}] }),                          // 3 mənbə: düşür
    art("a2"),                                              // 4 mənbə
    art("a3", { alts: Array(8).fill({}) }),                 // 9 mənbə: birinci
    art("a4", { lang: "tr", alts: Array(8).fill({}) }),     // xarici dil: düşür
    art("a5", { publishedAt: ago(200) }),                   // 3 saatdan köhnə: düşür
    art("a6", { category: "prezident", alts: [] }),         // Prezident bölməsi: həmişə
    art("a7", { id: "not-a-share-id" }),                    // paylaşma səhifəsi yoxdur: düşür
    art("a8", { title: "  " }),
  ], NOW, opt).map(a => a.id.slice(0, 2));
  assert.deepEqual(list, ["a3", "a2", "a6"], "bərabər balda daha yeni birinci, sonra lent sırası");
  assert.deepEqual(opt, { minSources: 4, maxAgeH: 3, perRun: 1, minGapMin: 18 }, "saatda ən çox 3 post (postlar arası 18 dəqiqə)");
});

test("social: a network is used only when its secret exists; no secrets means nothing is sent", async () => {
  assert.deepEqual(S.networks({}).map(n => n.name), []);
  assert.deepEqual(S.networks({ ...TG_OLD, TELEGRAM_BOT_TOKEN: "t", FB_PAGE_ID: "1", X_API_KEY: "k", LINKEDIN_TOKEN: "l" }).map(n => n.name), ["telegram"], "yarımçıq açar dəsti işləmir");
  let calls = 0;
  const res = await S.run({ articles: [art("b1")], env: {}, now: NOW, fetch: () => { calls++; }, log: () => {} });
  assert.equal(calls, 0);
  assert.deepEqual(res, { posted: [], failed: [] });
});

test("social: Telegram post links to the site share page, one per run, never twice, token never logged", async () => {
  const env = { ...TG_OLD, TELEGRAM_BOT_TOKEN: "123:SECRET" };
  const sent = [], logs = [];
  const fetch = async (url, init) => {
    if (url.includes("/getUpdates")) return { json: async () => ({ ok: true, result: [
      { my_chat_member: { chat: { id: -1001, type: "channel", title: "Köhnə" }, new_chat_member: { status: "administrator" } } },
      { my_chat_member: { chat: { id: -1001, type: "channel", title: "Köhnə" }, new_chat_member: { status: "left" } } },
      { my_chat_member: { chat: { id: 5, type: "private", title: "" }, new_chat_member: { status: "member" } } },
      { my_chat_member: { chat: { id: -1002, type: "channel", title: "8ULDUZ" }, new_chat_member: { status: "administrator" } } }] }) };
    if (init.method === "HEAD") return { status: url.includes("/c200000000000000") ? 404 : 200 };
    sent.push([url, JSON.parse(init.body)]);
    return { ok: true, status: 200, text: async () => "" };
  };
  const state = {};
  const articles = [art("c1", { title: "Bakı & Sumqayıt: külək", alts: Array(6).fill({}) }), art("c2", { alts: Array(9).fill({}) }), art("c3")];
  await S.run({ articles, env, now: NOW, fetch, state, log: s => logs.push(s) });
  assert.equal(sent.length, 1, "bir dövrədə bir post");
  const [url, body] = sent[0];
  assert.equal(url, "https://api.telegram.org/bot123:SECRET/sendMessage");
  assert.equal(body.chat_id, -1002, "botun admin olduğu kanal yeniləmələrdən tapılır (çıxarıldığı və şəxsi söhbət sayılmır)");
  assert.deepEqual(state._telegram, { chat: -1002, title: "8ULDUZ" }, "tapılan kanal yadda qalır");
  assert.ok(logs.some(s => s.includes("kanal tapıldı — 8ULDUZ (-1002)")));
  assert.ok(body.text.startsWith("<b>Bakı &amp; Sumqayıt: külək</b>") && body.text.includes("https://www.8ulduz.az/c100000000000000?h="), "c2-nin səhifəsi hələ yoxdur: növbəti");
  assert.match(body.link_preview_options.url, /^https:\/\/www\.8ulduz\.az\/c100000000000000\?h=\d{8}$/, "h: xəbərin saatı (arxiv.cjs)");
  assert.ok(state.telegram["c100000000000000"]);
  await S.run({ articles, env, now: NOW + 5 * 60e3, fetch, state, log: s => logs.push(s) });
  assert.equal(sent.length, 1, "5 dəqiqə sonra (növbəti sayt yayımı) post yoxdur: fasilə 18 dəqiqədir");
  assert.ok(logs.some(s => s.includes("telegram: son post 5 dəq əvvəl, növbəti 13 dəq sonra")));
  await S.run({ articles, env, now: NOW + 20 * 60e3, fetch, state, log: s => logs.push(s) });
  assert.equal(sent[1][1].text.includes("/c300000000000000"), true, "fasilədən sonra növbəti xəbər, təkrar yox");
  assert.ok(!logs.join("\n").includes("123:SECRET"));
});

test("social: Telegram without a channel posts nothing and says so; an explicit TELEGRAM_CHAT is used as is", async () => {
  const logs = [], sent = [];
  const fetch = async (url, init = {}) => {
    if (url.includes("/getUpdates")) return { json: async () => ({ ok: true, result: [] }) };
    if (url.includes("/getMe")) return { json: async () => ({ ok: true, result: { username: "ulduz_bot" } }) };
    if (init.method === "HEAD") return { status: 200 };
    sent.push(JSON.parse(init.body));
    return { ok: true, status: 200, text: async () => "" };
  };
  const res = await S.run({ articles: [art("ab")], env: { ...TG_OLD, TELEGRAM_BOT_TOKEN: "1:S" }, now: NOW, fetch, state: {}, log: s => logs.push(s) });
  assert.deepEqual(res, { posted: [], failed: [] });
  assert.ok(logs.some(s => s.includes("bot @ulduz_bot heç bir kanalda admin deyil")), "sahib hansı botu əlavə edəcəyini görür");
  await S.run({ articles: [art("ab")], env: { ...TG_OLD, TELEGRAM_BOT_TOKEN: "1:S", TELEGRAM_CHAT: "@kanal" }, now: NOW, fetch, state: {}, log: () => {} });
  assert.equal(sent[0].chat_id, "@kanal");
});

test("social: a failing network is reported without its token and the story stays unposted", async () => {
  const env = { ...TG_OLD, TELEGRAM_BOT_TOKEN: "123:SECRET", TELEGRAM_CHAT: "-1002" };
  const logs = [], state = { _telegram: { chat: -1002, title: "8ULDUZ" } };
  const fetch = async (url, init) => {
    if (init.method === "HEAD") return { status: 200 };
    throw new Error(`request to ${url} failed`);
  };
  const res = await S.run({ articles: [art("d1")], env, now: NOW, fetch, state, log: s => logs.push(s) });
  assert.deepEqual(res.failed, [["telegram", "d100000000000000"]]);
  assert.deepEqual(state.telegram, {});
  assert.ok(state._telegram, 'adi şəbəkə xətasında kanal unudulmur');
  assert.ok(!logs.join("\n").includes("123:SECRET") && logs.join("\n").includes("***"));
});

test("social: X post is signed with OAuth 1.0a and fits 280 characters", () => {
  const { base, header } = S.oauthHeader("POST", "https://api.x.com/2/tweets", { key: "ck", secret: "cs", token: "at", tokenSecret: "as" }, "nonce", 1700000000);
  assert.equal(base, "POST&https%3A%2F%2Fapi.x.com%2F2%2Ftweets&oauth_consumer_key%3Dck%26oauth_nonce%3Dnonce%26oauth_signature_method%3DHMAC-SHA1%26oauth_timestamp%3D1700000000%26oauth_token%3Dat%26oauth_version%3D1.0");
  const sig = require("crypto").createHmac("sha1", "cs&as").update(base).digest("base64");
  assert.ok(header.startsWith("OAuth oauth_consumer_key=\"ck\"") && header.includes(`oauth_signature="${encodeURIComponent(sig)}"`));
  const x = S.networks({ X_API_KEY: "k", X_API_SECRET: "s", X_ACCESS_TOKEN: "t", X_ACCESS_SECRET: "a" })[0];
  const [, init] = x.request(art("e1", { title: "Uzun ".repeat(100) }));
  const text = JSON.parse(init.body).text;
  assert.ok(text.length - "https://www.8ulduz.az/e100000000000000".length + 23 <= 280);
  assert.ok(init.headers.authorization.startsWith("OAuth "));
});

test("social: Facebook page and LinkedIn requests carry the share link", () => {
  const [fb, li] = S.networks({ FB_PAGE_ID: "42", FB_PAGE_TOKEN: "p", LINKEDIN_TOKEN: "l", LINKEDIN_AUTHOR: "urn:li:organization:42" });
  const a = art("f1");
  const [fu, fi] = fb.request(a);
  assert.equal(fu, "https://graph.facebook.com/v27.0/42/feed");
  assert.equal(new URLSearchParams(fi.body).get("link"), `https://www.8ulduz.az/f100000000000000?h=${a.publishedAt.slice(2, 13).replace(/\D/g, "")}`);
  assert.equal(new URLSearchParams(fi.body).get("access_token"), "p");
  const [lu, lii] = li.request(a);
  const body = JSON.parse(lii.body);
  assert.equal(lu, "https://api.linkedin.com/rest/posts");
  assert.equal(body.author, "urn:li:organization:42");
  assert.equal(lii.headers["linkedin-version"], "202610");
  assert.equal(body.content.article.source, `https://www.8ulduz.az/f100000000000000?h=${a.publishedAt.slice(2, 13).replace(/\D/g, "")}`);
});

test("social: LinkedIn never sends a post as a personal profile or an invalid Page author", async () => {
  for (const author of ["urn:li:person:abc", "urn:li:organization:", "urn:li:organization:abc", "urn:li:organization:0", "42"]) {
    const env = { LINKEDIN_TOKEN: "PRIVATE_LINKEDIN_TOKEN", LINKEDIN_AUTHOR: author };
    const logs = [];
    const result = await S.run({ articles: [art("e1")], env, now: NOW, log: text => logs.push(text), fetch: () => { throw new Error("a personal profile must not receive any request"); } });
    assert.deepEqual(S.networks(env), []);
    assert.deepEqual(result.posted, []);
    assert.ok(logs.some(s => s.includes("linkedin:") && s.includes("şəxsi profilə göndərilmir")));
    assert.ok(!logs.join("\n").includes(env.LINKEDIN_TOKEN));
  }
});

test("social: incomplete LinkedIn setup is reported by field name and sends nothing", async () => {
  for (const env of [{}, { LINKEDIN_TOKEN: "PRIVATE_LINKEDIN_TOKEN" }, { LINKEDIN_AUTHOR: "urn:li:organization:42" }]) {
    const logs = [];
    await S.run({ articles: [art("e2")], env, now: NOW, log: text => logs.push(text), fetch: () => { throw new Error("unconfigured LinkedIn must not fetch"); } });
    const line = logs.find(s => s.startsWith("linkedin:"));
    assert.ok(line?.includes("sazlama yoxdur"));
    for (const key of ["LINKEDIN_TOKEN", "LINKEDIN_AUTHOR"].filter(k => !env[k])) assert.ok(line.includes(key));
    assert.ok(!line.includes("PRIVATE_LINKEDIN_TOKEN"));
  }
});

test("social: LinkedIn posts as its Page once, keeps the article link and hides a token echoed by an API error", async () => {
  const env = { LINKEDIN_TOKEN: "PRIVATE_LINKEDIN_TOKEN", LINKEDIN_AUTHOR: " urn:li:organization:42 ", LINKEDIN_VERSION: "202609" };
  const state = {}, calls = [], logs = [];
  const fetch = async (url, init) => { calls.push([url, init]); return { status: 200, ok: true }; };
  const args = { articles: [art("e3")], env, now: NOW, fetch, state, log: text => logs.push(text) };
  assert.deepEqual((await S.run(args)).posted, [["linkedin", art("e3").id]]);
  assert.deepEqual((await S.run(args)).posted, []);
  const posts = calls.filter(([url]) => url === "https://api.linkedin.com/rest/posts");
  assert.equal(posts.length, 1);
  assert.equal(JSON.parse(posts[0][1].body).author, "urn:li:organization:42");
  assert.equal(posts[0][1].headers["linkedin-version"], "202609");
  const failed = await S.run({ ...args, state: {}, fetch: async (_url, init) => init.method === "HEAD" ? { status: 200 } : { ok: false, status: 401, text: async () => `expired ${env.LINKEDIN_TOKEN}` } });
  assert.deepEqual(failed.failed, [["linkedin", art("e3").id]]);
  assert.ok(logs.some(s => s.includes("HTTP 401 expired ***")));
  assert.ok(!logs.join("\n").includes(env.LINKEDIN_TOKEN));
});

test("social: state keeps posted ids for 3 days and survives a broken file", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "social-"));
  const f = path.join(dir, "posted.json");
  fs.writeFileSync(f, JSON.stringify({ telegram: { a: NOW / 1000 - 3600, b: NOW / 1000 - 4 * 86400 }, _telegram: { chat: -1002, title: "8ULDUZ" } }));
  assert.deepEqual(Object.keys(S.readState(f, NOW).telegram), ["a"]);
  assert.deepEqual(S.readState(f, NOW)._telegram, { chat: -1002, title: "8ULDUZ" }, "tapılmış kanal köhnəlmir");
  // _igAsked rəqəmdir: itsə Instagram siyahısı saatda bir əvəzinə hər dövrədə soruşulur (2026-11-29).
  fs.writeFileSync(f, JSON.stringify({ _igAsked: NOW / 1000 - 600, _x: null }));
  assert.deepEqual(S.readState(f, NOW), { _igAsked: NOW / 1000 - 600 });
  fs.writeFileSync(f, "{bad");
  assert.deepEqual(S.readState(f, NOW), {});
});

// 2026-12-03 auditi (docs/proses-xeritesi.md, boşluq 8): siyahı yalnız işin sonunda yazılırdı. İş vaxt həddinə düşəndə və ya skript yarıda
// çökəndə keşə köhnə siyahı gedirdi, növbəti dövrə gedən postları yenidən paylaşırdı. İndi hər postdan dərhal sonra diskə yazılır.
test("social: the list is saved right after every post — a run killed after the post does not repost it next time", async () => {
  const env = { ...TG_OLD, TELEGRAM_BOT_TOKEN: "123:SECRET", TELEGRAM_CHAT: "-1002" };
  const fetch = async (url, init) => init?.method === "HEAD" ? { status: 200 } : { ok: true, status: 200, text: async () => "" };
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "social-")), file = path.join(dir, ".social", "posted.json");
  const articles = [art("e1", { alts: Array(9).fill({}) }), art("e2")];
  let state = S.readState(file, NOW);
  // İş postdan dərhal sonra ölür (vaxt həddi, gözlənilməz xəta): o an diskdə nə varsa, keşə o gedir («Siyahını saxla», always()).
  let atKill = null;
  await S.run({ articles, env, now: NOW, fetch, state, save: () => S.writeState(file, state),
    log: s => { if (s.includes("paylaşıldı") && !atKill) atKill = fs.readFileSync(file, "utf8"); } });
  assert.ok(atKill, "post anında fayl artıq yazılıb");
  fs.writeFileSync(file, atKill);
  state = S.readState(file, NOW);
  assert.ok(state.telegram?.["e100000000000000"], "post diskdədir");
  assert.equal(state._last.telegram, NOW / 1000, "fasilə də yazılıb");
  const sent = [];
  const fetch2 = async (url, init) => { if (init?.method !== "HEAD") sent.push(JSON.parse(init.body).text); return init?.method === "HEAD" ? { status: 200 } : { ok: true, status: 200, text: async () => "" }; };
  await S.run({ articles, env, now: NOW + 20 * 60e3, fetch: fetch2, state, save: () => S.writeState(file, state), log: () => {} });
  assert.equal(sent.length, 1);
  assert.ok(!sent[0].includes("/e100000000000000") && sent[0].includes("/e200000000000000"), "növbəti dövrə təkrar yox, növbəti xəbər");
  assert.deepEqual(fs.readdirSync(path.dirname(file)), ["posted.json"], "atomik yazı: müvəqqəti fayl qalmır");
});

test("social: a failing disk write does not stop posting; a failed post is not saved as posted", async () => {
  const env = { ...TG_OLD, TELEGRAM_BOT_TOKEN: "123:SECRET", TELEGRAM_CHAT: "-1002" };
  const logs = [], saved = [];
  const state = {};
  const ok = async (url, init) => init?.method === "HEAD" ? { status: 200 } : { ok: true, status: 200, text: async () => "" };
  const res = await S.run({ articles: [art("f1")], env, now: NOW, fetch: ok, state, log: s => logs.push(s), save: () => { throw new Error("ENOSPC"); } });
  assert.deepEqual(res.posted.map(x => x[0]), ["telegram"], "yazı alınmasa da post gedir");
  assert.ok(logs.some(s => s.startsWith("::warning::siyahı diskə yazılmadı — ENOSPC")));
  const bad = async (url, init) => init?.method === "HEAD" ? { status: 200 } : { ok: false, status: 500, text: async () => "xəta" };
  const st2 = {};
  await S.run({ articles: [art("f2")], env, now: NOW, fetch: bad, state: st2, log: () => {}, save: () => saved.push(JSON.stringify(st2)) });
  assert.deepEqual(saved, [], "alınmayan post saxlanmır (növbəti dövrə yenə cəhd edir)");
});

test("social: the posting step has its own time limit below the job's, and the list is saved even when the step fails", () => {
  const wf = fs.readFileSync(path.join(__dirname, "../.github/workflows/social.yml"), "utf8");
  const post = wf.split(/\n  ig:\n/)[0];
  const job = Number(post.match(/\n    timeout-minutes: (\d+)\n/)[1]);
  const step = Number(post.split("- name: Paylaş\n")[1].match(/^        timeout-minutes: (\d+)\n/)[1]);
  assert.ok(step + 2 <= job, `addım ${step} dəq, iş ${job} dəq: saxlamağa vaxt qalır`);
  assert.match(post, /- name: Siyahını saxla\n        if: always\(\)\n/);
  assert.ok(post.indexOf("- name: Paylaş") < post.indexOf("- name: Siyahını saxla"));
});

test("social: the workflow is separate from the news pipeline, reads only the feed and passes secrets by name", () => {
  const wf = fs.readFileSync(path.join(__dirname, "../.github/workflows/social.yml"), "utf8");
  assert.ok(wf.includes("node .github/scripts/social.cjs data/news.json"));
  assert.ok(wf.includes("workflow_dispatch:") && wf.includes("cron:"), "pipeline dispatch edir, cron ehtiyat");
  // Yazma icazəsi yalnız «ig» işindədir (8ulduz.az/ig/ siyahısı ayrıca budağa) və o işə heç bir sirr verilmir.
  const [head, igJob] = wf.split(/\r?\n  ig:\r?\n/);
  assert.ok(head.includes("contents: read") && !head.includes("contents: write"), "paylaşan iş repoya yazmır");
  assert.ok(igJob && igJob.includes("contents: write") && !igJob.includes("secrets.") && igJob.includes("HEAD:refs/heads/ig") && igJob.split("git push").length === 2 && !/HEAD:refs\/heads\/main|git push[^\n]*\bmain\b/.test(igJob), "ig işi yalnız «ig» budağına, sirrsiz");
  for (const s of ["TELEGRAM_BOT_TOKEN", "FB_PAGE_TOKEN", "X_ACCESS_SECRET", "LINKEDIN_TOKEN"]) assert.ok(wf.includes(`\${{ secrets.${s} }}`), s);
  const pipe = fs.readFileSync(path.join(__dirname, "../.github/scripts/pipeline.sh"), "utf8");
  // Qırmızı xətt 1: yalnız main yayımı uğurlu olanda, arxa planda və vaxt limiti ilə; sürətli dövrəyə toxunmur.
  assert.equal(pipe.split("social.yml").length - 1, 1, "bir yerdən başladılır");
  const pub = pipe.slice(pipe.indexOf("publish_main() {"), pipe.indexOf("\nslow_loop() {"));
  assert.ok(pub.includes('( sleep 90; api_icaze 1 && gh_t workflow run social.yml --ref "$BRANCH" >/dev/null 2>&1 ) &'), "main yayımından sonra, arxa planda, gh_t (15 s limit); API büdcəsi azdırsa (sinif 1) başladılmır");
});

test("social: the site's Telegram buttons lead to the channel the bot posts to, not to a personal account", () => {
  const cfg = fs.readFileSync(path.join(__dirname, "../assets/config.js"), "utf8");
  assert.ok(cfg.includes('telegram: "https://t.me/sekkizulduz_az"'), "«Kanala keç» və «İzlə → Telegram» 8ULDUZ kanalına aparır");
  assert.ok(!/telegram: "https:\/\/t\.me\/(sekkizulduz|vuqarm6666)"/.test(cfg), "@sekkizulduz və @vuqarm6666 şəxsi hesabdır, kanal deyil");
});

test("social: a Facebook user token in the secret is turned into the page token before posting, and neither is logged", async () => {
  const env = { FB_MIN_SOURCES: "4", FB_PER_RUN: "1", FB_MIN_GAP_MIN: "18", FB_PAGE_ID: "1470250006171917", FB_PAGE_TOKEN: "EAAuserTOKEN123456" };
  const posts = [], logs = [];
  const fetch = async (url, init = {}) => {
    if (url.includes("?fields=access_token")) return { json: async () => ({ access_token: "EAApageTOKEN654321", id: "1470250006171917" }) };
    if (init.method === "HEAD") return { status: 200 };
    posts.push([url, new URLSearchParams(init.body)]);
    return { ok: false, status: 400, text: async () => "bad EAApageTOKEN654321 EAAuserTOKEN123456" };
  };
  await S.run({ articles: [art("fa", { imageUrl: "https://apa.az/i.jpg" })], env, now: NOW, fetch, state: {}, log: s => logs.push(s) });
  const feed = posts.find(p => p[0].endsWith("/feed"));
  assert.equal(feed[0], "https://graph.facebook.com/v27.0/1470250006171917/feed");
  assert.equal(feed[1].get("access_token"), "EAApageTOKEN654321", "səhifə açarı ilə yazılır");
  const all = logs.join("\n");
  assert.ok(all.includes("istifadəçi açarından səhifə açarı alındı"));
  assert.ok(!all.includes("EAApageTOKEN654321") && !all.includes("EAAuserTOKEN123456") && all.includes("***"), "açarlar jurnalda görünmür");
});

test("social: the same headline under a new story number is not posted to a network twice", async () => {
  const sent = [];
  const fetch = async (url, init) => {
    if (init.method === "HEAD") return { status: 200 };
    sent.push(JSON.parse(init.body).text);
    return { ok: true, status: 200, text: async () => "" };
  };
  const env = { ...TG_OLD, TELEGRAM_BOT_TOKEN: "123:SECRET", TELEGRAM_CHAT: "-1002" }, state = {};
  const title = "Bu şəxslər 3600 manat maaş alacaq";
  await S.run({ articles: [art("d1", { title })], env, now: NOW, fetch, state, log: () => {} });
  await S.run({ articles: [art("d2", { title: ` ${title.toUpperCase()}! ` }), art("d3")], env, now: NOW + 20 * 60e3, fetch, state, log: () => {} });
  assert.equal(sent.length, 2);
  assert.ok(sent[1].includes("/d300000000000000"), "5–6 noyabr Telegram-da eyni başlıq iki dəfə getmişdi");
});

test("social: the site's Facebook button leads to the page the bot posts to, not to the 'Səkkiz Ulduz' profile", () => {
  const cfg = fs.readFileSync(path.join(__dirname, "..", "assets", "config.js"), "utf8");
  assert.ok(cfg.includes('facebook: "https://www.facebook.com/8ulduz.az"'), "«8ulduz» səhifəsi @8ulduz.az (Graph səhifə nömrəsi 1470250006171917; 2026-11-30-dan istifadəçi adı ilə)");
  assert.ok(!cfg.includes("61596034210996"), "«Səkkiz Ulduz» ayrı profildir, xəbərlər ora getmir");
});

test("social: Google Search Console verification files stay in the site root (Google News publisher page depends on them)", () => {
  for (const f of ["google46236e63755f93fb.html", "google5f791d9cb20ec3f6.html"])
    assert.equal(fs.readFileSync(path.join(__dirname, "..", f), "utf8").trim(), `google-site-verification: ${f}`, `${f} silinsə, Google təsdiqi itir`);
});

test("social: Yandex Webmaster verification file stays in the site root", () => {
  assert.ok(fs.readFileSync(path.join(__dirname, "..", "yandex_08701d77d2078d9e.html"), "utf8").includes("Verification: 08701d77d2078d9e"), "silinsə, Yandex təsdiqi itir");
});

test("social: the daily digest goes out at its hour even inside the 18-minute gap, as a numbered list with its own link, once", async () => {
  const sent = [];
  const fetch = async (url, init) => {
    if (init.method === "HEAD") return { status: 200 };
    sent.push(JSON.parse(init.body).text);
    return { ok: true, status: 200, text: async () => "" };
  };
  const env = { ...TG_OLD, TELEGRAM_BOT_TOKEN: "123:SECRET", TELEGRAM_CHAT: "-1002" };
  const at = NOW / 1000 - 300;
  const ed = { slug: "2026-11-05-seher", title: "Səhər icmalı · 5 noyabr 2026", url: "https://8ulduz.az/icmal/2026-11-05-seher/", at,
    items: [{ t: "Birinci xəbər", n: 12 }, { t: "İkinci & son xəbər", n: 9 }] };
  const state = { _last: { telegram: NOW / 1000 - 5 * 60 } };
  await S.run({ articles: [art("e1")], digestIndex: [ed], env, now: NOW, fetch, state, log: () => {} });
  assert.equal(sent.length, 1, "5 dəqiqə əvvəl post olsa da icmal gedir, adi xəbər isə gözləyir");
  assert.ok(sent[0].startsWith("<b>Səhər icmalı · 5 noyabr 2026</b>"));
  assert.ok(sent[0].includes("1. Birinci xəbər\n2. İkinci &amp; son xəbər"));
  assert.ok(sent[0].endsWith("https://8ulduz.az/icmal/2026-11-05-seher/"));
  await S.run({ articles: [], digestIndex: [ed], env, now: NOW + 20 * 60e3, fetch, state, log: () => {} });
  assert.equal(sent.length, 1, "icmal ikinci dəfə getmir");
  assert.deepEqual(S.digests([{ ...ed, at: NOW / 1000 - 5 * 3600 }], NOW), [], "4 saatdan köhnə buraxılış göndərilmir");
});

test("social: every story in the digest links to its page on the site — Telegram title is the link, Facebook has the address under it", async () => {
  // Sahib, 2026-11-24: «icmalda olan xəbərə basanda saytdakı xəbərə keçid olsun». ids items ilə eyni sıradadır (updater.write_digest).
  const ids = ["95da5e7fa4e8ed45", "acc79befbf8268ba"];
  const ed = { slug: "2026-11-05-axsam", title: "Axşam icmalı · 5 noyabr 2026", url: "https://8ulduz.az/icmal/2026-11-05-axsam/", at: NOW / 1000 - 300, ids,
    items: [{ t: "Birinci & son xəbər Modern.az", n: 12 }, { t: "İkinci xəbər", n: 9 }] };
  const ZW = String.fromCharCode(0x200b);   // noLinks: Telegram sayt adını özü keçid etməsin
  const feed = [{ ...art("x"), id: ids[0], publishedAt: "2026-11-05T14:20:00Z" }];
  const [d] = S.digests([ed], NOW, feed);
  assert.equal(d.items[0].u, `https://www.8ulduz.az/${ids[0]}?h=26110514`, "paylaşma keçidi, saat lentdəndir");
  assert.equal(d.items[1].u, `https://www.8ulduz.az/${ids[1]}`, "lentdə yoxdur: h-siz, sayt arxivdən açır");
  assert.equal(S.digests([{ ...ed, ids: ["../x", ""] }], NOW, feed)[0].items.some(x => x.u), false, "nömrə deyilsə keçid yoxdur");

  const sent = [];
  const fetch = async (url, init) => {
    if (init.method === "HEAD") return { status: 200 };
    sent.push(JSON.parse(init.body).text);
    return { ok: true, status: 200, text: async () => "" };
  };
  await S.run({ articles: feed, digestIndex: [ed], env: { ...TG_OLD, TELEGRAM_BOT_TOKEN: "123:SECRET", TELEGRAM_CHAT: "-1002" }, now: NOW, fetch,
    state: { _last: { telegram: NOW / 1000 - 5 * 60 } }, log: () => {} });
  assert.equal(sent.length, 1);
  assert.ok(sent[0].includes(`\n\n1. <a href="https://www.8ulduz.az/${ids[0]}?h=26110514">Birinci &amp; son xəbər Modern.${ZW}az</a>\n`
    + `2. <a href="https://www.8ulduz.az/${ids[1]}">İkinci xəbər</a>\n\nhttps://8ulduz.az/icmal/2026-11-05-axsam/`), sent[0]);

  const fb = S.networks({ FB_PAGE_ID: "1470250006171917", FB_PAGE_TOKEN: "EAAuserTOKEN123456" }).find(n => n.name === "facebook");
  const body = new URLSearchParams(fb.request(d)[1].body);
  assert.equal(body.get("message"), "Axşam icmalı · 5 noyabr 2026\nGünün ən çox yazılan 2 xəbəri:\n\n"
    + `1. Birinci & son xəbər Modern.az\nhttps://www.8ulduz.az/${ids[0]}?h=26110514\n\n2. İkinci xəbər\nhttps://www.8ulduz.az/${ids[1]}`);
  assert.equal(body.get("link"), ed.url, "kart icmal səhifəsinə aparır");
});

test("social: Instagram posts a picture story to the Instagram account linked to the Facebook page, quietly skips until it is linked", async () => {
  const env = { FB_MIN_SOURCES: "4", FB_PER_RUN: "1", FB_MIN_GAP_MIN: "18", FB_PAGE_ID: "1470250006171917", FB_PAGE_TOKEN: "EAAuserTOKEN123456" };
  assert.deepEqual(S.networks(env).map(n => n.name), ["facebook", "instagram"]);
  assert.deepEqual(S.networks({ ...env, INSTAGRAM: "0" }).map(n => n.name), ["facebook"], "söndürmək olur");
  const pic = art("e1", { imageUrl: "https://apa.az/i.jpg", title: "Bakıda yeni park açıldı", summary: "Park 5 hektardır." });
  const noPic = art("e2", { alts: Array(9).fill({}) }); // ən çox mənbəli, amma şəkilsiz: Instagram-a getmir
  const calls = [], logs = [];
  let linked = false, ready = 1;
  const fetch = async (url, init = {}) => {
    if (init.method === "HEAD") return { status: 200 };
    calls.push([url, init.body ? Object.fromEntries(new URLSearchParams(init.body)) : null]);
    if (url.includes("fields=instagram_business_account")) return { json: async () => linked ? { access_token: "PAGEtok12345", instagram_business_account: { id: "1784" } } : { access_token: "PAGEtok12345" } };
    if (url.includes("?fields=access_token&")) return { json: async () => ({ access_token: "PAGEtok12345", id: "1470250006171917" }) };   // Facebook-un prepare-i
    if (url.endsWith("/feed")) return { ok: true, status: 200, text: async () => "" };
    if (url.endsWith("/1784/media")) return { ok: true, status: 200, json: async () => ({ id: "C9" }), text: async () => "" };
    if (url.endsWith("/1784/media_publish")) return ready-- > 0 ? { ok: false, status: 400, text: async () => '{"error":{"code":9007,"message":"Media ID is not available"}}' } : { ok: true, status: 200, text: async () => "" };
    throw new Error("gözlənilməz " + url);
  };
  const state = {};
  let res = await S.run({ articles: [noPic, pic], env, now: NOW, fetch, state, log: s => logs.push(s) });
  assert.deepEqual(res.posted.map(x => x[0]), ["facebook"], "hesab bağlı deyil: Instagram sakitcə ötürülür");
  assert.deepEqual(res.failed, []);
  assert.ok(logs.some(s => s.startsWith("instagram: səhifəyə bağlı Instagram peşəkar hesabı yoxdur")));
  linked = true; calls.length = 0;
  const net = S.networks(env).find(n => n.name === "instagram");
  assert.equal(net.gapMin, 120, "şəkilli post 2 saatdan bir (2026-11-26: 243 şəkilli post 0 bəyənmə; Reels-ə yer qalır)");
  assert.equal(S.networks({ ...env, IG_MIN_GAP_MIN: "60" }).find(n => n.name === "instagram").gapMin, 60, "Variables IG_MIN_GAP_MIN");
  assert.equal(S.networks({ ...env, SOCIAL_MIN_GAP_MIN: "10" }).find(n => n.name === "instagram").gapMin, 120, "Facebook-un arası Instagram-ı sıxlaşdırmır");
  res = await S.run({ articles: [noPic, pic], env: { ...env, IG_WAIT_MS: "0" }, now: NOW + 60 * 60e3, fetch, state: { ...state, _last: {} }, log: () => {} });
  const media = calls.find(c => c[0].endsWith("/1784/media"));
  assert.ok(media, "şəkilli xəbər göndərildi");
  assert.equal(media[1].image_url, "https://apa.az/i.jpg");
  assert.equal(media[1].access_token, "PAGEtok12345", "istifadəçi açarından alınmış səhifə açarı");
  assert.equal(media[1].caption, "Bakıda yeni park açıldı\n\nPark 5 hektardır.\n\n#8ulduz #xəbərlər #Azərbaycan");
  assert.ok(!calls.some(c => c[1]?.image_url === undefined && c[0].endsWith("/media")), "şəkilsiz xəbər Instagram-a getmir");
  assert.equal(calls.filter(c => c[0].endsWith("/media_publish")).length, 2, "hazır deyilsə (9007) gözləyib yenidən dərc edir");
  assert.ok(res.posted.some(x => x[0] === "instagram" && x[1] === pic.id));
});

test("social: a picture Instagram refuses is skipped so the next run tries another story", async () => {
  const env = { FB_PAGE_ID: "1", FB_PAGE_TOKEN: "EAAuserTOKEN123456", INSTAGRAM: "1" };
  const pic = art("f1", { imageUrl: "https://site.az/a.webp" });
  const fetch = async (url, init = {}) => {
    if (init.method === "HEAD") return { status: 200 };
    if (url.includes("fields=instagram_business_account")) return { json: async () => ({ instagram_business_account: { id: "17" } }) };
    if (url.endsWith("/feed")) return { ok: true, status: 200, text: async () => "" };
    return { ok: false, status: 400, text: async () => '{"error":{"code":36003,"message":"Only photo or video can be accepted as media type"}}' };
  };
  const state = {};
  const res = await S.run({ articles: [pic], env, now: NOW, fetch, state, log: () => {} });
  assert.deepEqual(res.failed, [["instagram", pic.id]]);
  assert.ok(state.instagram[pic.id], "təkrar yoxlanmır");
});

test("social: missing X secrets are named in the log (2026-11-10: X got no posts, nothing said why), never their values", async () => {
  const logs = [];
  await S.run({ articles: [art("g1")], env: { X_API_KEY: "k", X_API_SECRET: "secretvalue" }, now: NOW, fetch: async () => ({ status: 200, ok: true }), log: m => logs.push(m) });
  assert.ok(logs.some(m => m.startsWith("x: sirr yoxdur — X_ACCESS_TOKEN, X_ACCESS_SECRET")), logs.join("\n"));
  assert.ok(!logs.join("\n").includes("secretvalue"));
  const full = [];
  await S.run({ articles: [], env: { X_API_KEY: "k", X_API_SECRET: "s", X_ACCESS_TOKEN: "t", X_ACCESS_SECRET: "a" }, now: NOW, fetch: async () => ({ status: 200, ok: true }), log: m => full.push(m) });
  assert.ok(!full.some(m => m.includes("sirr yoxdur")));
});

test("social: share links use the share Worker host www.8ulduz.az/<id>?h=, not the old 8ulduz.az/x/ pages", () => {
  const x = S.networks({ X_API_KEY: "k", X_API_SECRET: "s", X_ACCESS_TOKEN: "t", X_ACCESS_SECRET: "a" })[0];
  const text = JSON.parse(x.request(art("h1"))[1].body).text;
  assert.match(text, /\nhttps:\/\/www\.8ulduz\.az\/h100000000000000\?h=\d{8}$/);
  assert.ok(!fs.readFileSync(path.join(__dirname, "../.github/scripts/social.cjs"), "utf8").includes("8ulduz.az/x/"));
});

test("social: Facebook gets only stories with a picture, scrapes the link first and waits so the card shows the image (owner, 2026-11-10)", async () => {
  const env = { FB_MIN_SOURCES: "4", FB_PER_RUN: "1", FB_MIN_GAP_MIN: "18", FB_PAGE_ID: "42", FB_PAGE_TOKEN: "PAGEtok12345", INSTAGRAM: "0", FB_SCRAPE_WAIT_MS: "0" };
  const noPic = art("a71", { alts: Array(9).fill({}) }), pic = art("a72", { imageUrl: "https://apa.az/i.jpg" });
  const calls = [];
  let card = [{ url: "https://wsrv.nl/?url=https%3A%2F%2Fapa.az%2Fi.jpg&w=1200" }];
  const fetch = async (url, init = {}) => {
    if (init.method === "HEAD") return { status: 200 };
    if (url.includes("?fields=access_token")) return { json: async () => ({}) };
    const body = Object.fromEntries(new URLSearchParams(init.body || ""));
    calls.push([url, body]);
    if (body.scrape === "true") return { ok: true, json: async () => ({ id: body.id, image: card }) };
    if (url.endsWith("/feed")) return { ok: true, status: 200, text: async () => "" };
    throw new Error("gözlənilməz " + url);
  };
  const logs = [];
  let res = await S.run({ articles: [noPic, pic], env, now: NOW, fetch, state: {}, log: s => logs.push(s) });
  assert.deepEqual(res.posted, [["facebook", pic.id]], "şəkilsiz xəbər Facebook-a getmir: ");
  const i = calls.findIndex(c => c[1].scrape === "true"), j = calls.findIndex(c => c[0].endsWith("/feed"));
  assert.ok(i >= 0 && j > i, "əvvəl keçid oxudulur, sonra post");
  assert.equal(calls[i][1].id, calls[j][1].link, "eyni keçid");
  card = [];
  calls.length = 0;
  res = await S.run({ articles: [art("a73", { imageUrl: "https://apa.az/j.jpg" })], env, now: NOW + 3600e3, fetch, state: {}, log: s => logs.push(s) });
  assert.deepEqual(res.posted.map(x => x[0]), ["facebook"], "Facebook şəkli görməsə də post gedir (wsrv.nl Facebook-a 403 verir, ötürsək heç nə getməzdi)");
});

test("social: the same event under different headlines is posted once per network (owner, 2026-11-10: Facebook got the President's Türkiyə visit 3 times)", async () => {
  const sum = "Azərbaycan Respublikasının Prezidenti İlham Əliyev Türkiyə Respublikasının Prezidenti Rəcəb Tayyib Ərdoğanın dəvəti ilə BMT-nin İqlim Dəyişmələri üzrə Çərçivə Konvensiyasının Tərəflər Konfransının 31-ci sessiyasının…";
  const p = (id, title, m, summary = sum) => art(id, { title, summary, category: "prezident", alts: [], publishedAt: ago(m), imageUrl: "https://apa.az/i.jpg" });
  const visit = [p("b1", "Prezident İlham Əliyev Türkiyəyə səfərə gedib", 70), p("b2", "İlham Əliyev Türkiyəyə səfərə gəlib", 60),
    p("b3", "Prezident xanımı ilə Türkiyəyə getdi", 50), p("b4", "İlham Əliyev Türkiyədə belə qarşılandı", 40, "")];
  const other = p("b5", "Prezident Polşa Prezidentinə başsağlığı verib", 30, "Azərbaycan Prezidenti İlham Əliyev Polşa Prezidenti Karol Navrotskiyə başsağlığı məktubu göndərib.");
  const sent = [];
  const f = async (url, init = {}) => { if (init.method === "HEAD") return { status: 200 }; if (/sendMessage/.test(url)) sent.push(JSON.parse(init.body).text); return { ok: true, status: 200, json: async () => ({ ok: true }) }; };
  const state = { _last: { telegram: 0 } }, logs = [];
  for (let i = 0; i < 5; i++) await S.run({ articles: [...visit, other], env: { ...TG_OLD, TELEGRAM_BOT_TOKEN: "t", TELEGRAM_CHAT: "@k" }, now: NOW + i * 20 * 60e3, fetch: f, state, log: s => logs.push(s) });
  assert.equal(sent.filter(t => /Türkiy/.test(t)).length, 1, "səfər bir dəfə");
  assert.equal(sent.filter(t => /Polşa/.test(t)).length, 1, "başqa Prezident xəbəri gedir");
  assert.ok(logs.some(s => /eyni mövzu artıq paylaşılıb/.test(s)));
  const T = (a, h = 0) => S.topicOf(a, NOW / 1000 + h * 3600);
  assert.ok(!S.sameTopic(T(visit[0]), T(p("c1", "Türkiyə Prezidenti Ərdoğan Azərbaycana rəsmi səfərə gəlib", 0, "Türkiyə Respublikasının Prezidenti Rəcəb Tayyib Ərdoğan Azərbaycana rəsmi səfərə gəlib."), -6)), "səhər Ərdoğanın səfəri ≠ axşam Əliyevin səfəri");
  assert.ok(!S.sameTopic(T(visit[0]), T(art("c2", { title: "COP31 çərçivəsində ÜST ilə dəyirmi masa keçirilib", summary: "Ümumdünya Səhiyyə Təşkilatı ilə birgə dəyirmi masa. " + sum }))), "xülasədəki ortaq COP31 cümləsi tək başına bəs deyil");
});

test("social: 8ulduz.az/ig/ lists Instagram's own posts in Instagram's order, each linked to its story (owner 2026-11-13)", async () => {
  const state = {};
  const a = art("g1", { title: "Bakıda yeni park açıldı", imageUrl: "https://apa.az/p.jpg" });
  const b = art("g2", { title: "Neftin qiyməti bahalaşıb — təfərrüat", imageUrl: "https://apa.az/n.jpg" });
  S.igRemember(state, a, 100); S.igRemember(state, b, 200); S.igRemember(state, a, 300);
  assert.deepEqual(state._ig.map(x => x.id), [a.id, b.id], "eyni xəbər bir dəfə, ən təzəsi önə");
  assert.equal(state._ig[0].img, "https://www.8ulduz.az/i/" + a.id + ".jpg", "şəkil: xəbərin öz şəkli (Worker), Instagram-a gedənin eynisi");
  const media = [
    { caption: "Bakıda yeni park açıldı\n\nPark 5 hektardır.\n\nƏtraflı: 8ulduz.az", timestamp: "2026-11-13T10:00:00+0000", media_url: "https://scontent.cdninstagram.com/1.jpg" },
    { caption: "Neftin qiyməti bahalaşıb — təfərrüat\n\n…", timestamp: "2026-11-13T09:00:00+0000", media_url: "https://scontent.cdninstagram.com/2.jpg" },
    { caption: "Lentdə olan, amma yadda saxlanmayan xəbər\n\n…", timestamp: "2026-11-13T08:00:00+0000", media_url: "https://scontent.cdninstagram.com/3.jpg" },
    { caption: "Çoxdan paylaşılmış köhnə xəbər başlığı\n\n…", timestamp: "2026-11-12T08:00:00+0000", media_url: "https://scontent.cdninstagram.com/4.jpg" },
    { caption: "", timestamp: "2026-11-12T07:00:00+0000" },
  ];
  const c = art("g3", { title: "Lentdə olan, amma yadda saxlanmayan xəbər" });
  const g = S.igGrid(media, state, [c]);
  assert.deepEqual(g.map(x => x.title), ["Bakıda yeni park açıldı", "Neftin qiyməti bahalaşıb — təfərrüat", "Lentdə olan, amma yadda saxlanmayan xəbər", "Çoxdan paylaşılmış köhnə xəbər başlığı"], "Instagram-ın sırası; başlıqsız post düşür");
  assert.ok(g[0].url.startsWith("https://www.8ulduz.az/" + a.id) && g[0].img.endsWith("/i/" + a.id + ".jpg"));
  assert.ok(g[2].url.startsWith("https://www.8ulduz.az/" + c.id), "yadda saxlanmayan post lentdəki xəbərlə tutuşdurulur");
  assert.equal(g[3].url, "https://8ulduz.az/#/axtar?q=" + encodeURIComponent("Çoxdan paylaşılmış köhnə xəbər başlığı"), "xəbər tapılmasa axtarış");
  assert.equal(g[3].img, "https://scontent.cdninstagram.com/4.jpg");
  // Video (sosial-video.cjs Reels): media_url mp4-dür, <img> onu göstərə bilməz — örtük kadrı (thumbnail_url).
  const reel = S.igGrid([{ caption: "Tapılmayan video xəbər\n\nx", media_type: "VIDEO", media_url: "https://scontent.cdninstagram.com/v.mp4", thumbnail_url: "https://scontent.cdninstagram.com/v.jpg", timestamp: "2026-11-13T07:00:00+0000" }], {}, []);
  assert.equal(reel[0].img, "https://scontent.cdninstagram.com/v.jpg");
  assert.equal(g[0].t, Date.parse("2026-11-13T10:00:00Z") / 1000);
  const d = art("g4", { title: "Ə".repeat(400) });
  S.igRemember(state, d, 400);
  assert.ok(S.igGrid([{ caption: S.cut(d.title, 300) + "\n\nx", timestamp: "2026-11-13T11:00:00+0000" }], state, [])[0].url.includes("/" + d.id), "kəsilmiş uzun başlıq da tutulur");
  assert.deepEqual(S.igGrid([], state, []), [], "API cavab verməsə siyahı yazılmır: budaqdakı köhnə siyahı qalır");
  // Əsas mənbə dəyişəndə başlıq da dəyişir: post alternativ başlıqla və arxivlə də tutulur, lent arxivdən üstündür.
  const cur = art("g5", { title: "Yeni əsas başlıq", alts: [{ title: "Tovuzda hamilə qadın bıçaqlanıb" }] });
  const old = art("g6", { title: "Arxivdəki köhnə xəbər" }), dup = art("g7", { title: "Yeni əsas başlıq" });
  const m2 = ["Tovuzda hamilə qadın bıçaqlanıb", "Arxivdəki köhnə xəbər", "Yeni əsas başlıq"].map(c => ({ caption: c + "\n\nx", timestamp: "2026-11-13T12:00:00+0000" }));
  assert.deepEqual(S.igGrid(m2, {}, [cur], [old, dup]).map(x => x.url.slice(22, 38)), [cur.id, old.id, cur.id]);
  let asked = "";
  const got = await S.igMedia({ ig: "1784", root: "https://graph.facebook.com/v27.0/", token: "PAGEtok12345" }, async u => { asked = u; return { json: async () => ({ data: media }) }; });
  assert.equal(got.length, 5);
  assert.ok(asked.startsWith("https://graph.facebook.com/v27.0/1784/media?fields=caption,media_type,media_url,thumbnail_url,timestamp&limit=36&access_token=PAGEtok12345"), "media_type: Reels-in şəkli örtük kadrıdır");
  assert.deepEqual(await S.igMedia({ ig: "", root: "x" }, async () => { throw new Error("çağırılmamalı"); }), []);
  assert.deepEqual(await S.igMedia({ ig: "1", root: "x/", token: "t" }, async () => { throw new Error("şəbəkə"); }), []);
});

test("social: run hands the prepared Instagram account to the /ig/ list and remembers each Instagram post", async () => {
  const env = { FB_PAGE_ID: "1", FB_PAGE_TOKEN: "EAAuserTOKEN123456", IG_WAIT_MS: "0" };
  const pic = art("e7", { imageUrl: "https://apa.az/i.jpg", title: "Bakıda yeni körpü açıldı", summary: "Körpü Bakının mərkəzində tikilib." });
  const fetch = async (url, init = {}) => {
    if (init.method === "HEAD") return { status: 200 };
    if (url.includes("fields=instagram_business_account")) return { json: async () => ({ access_token: "PAGEtok12345", instagram_business_account: { id: "1784" } }) };
    if (url.endsWith("/feed")) return { ok: true, status: 200, text: async () => "" };
    if (url.endsWith("/1784/media")) return { ok: true, status: 200, json: async () => ({ id: "C9" }), text: async () => "" };
    if (url.endsWith("/1784/media_publish")) return { ok: true, status: 200, text: async () => "" };
    throw new Error("gözlənilməz " + url);
  };
  const state = {};
  const res = await S.run({ articles: [pic], env, now: NOW, fetch, state, log: () => {} });
  assert.equal(res.ig?.ig, "1784"); assert.equal(res.ig.token, "PAGEtok12345");
  assert.deepEqual(state._ig.map(x => [x.id, x.title]), [[pic.id, "Bakıda yeni körpü açıldı"]]);
  assert.ok(!JSON.stringify(state._ig).includes("PAGEtok"), "açar siyahıya düşmür");
});

test("social: the /ig/ page is a small static page that loads no site app and only links to https", () => {
  const dir = path.join(__dirname, "../ig"), page = fs.readFileSync(path.join(dir, "index.html"), "utf8"), js = fs.readFileSync(path.join(dir, "ig.js"), "utf8");
  assert.ok(page.includes(`content="default-src 'none'; script-src 'self';`) && page.includes("connect-src https://raw.githubusercontent.com;"));
  assert.ok(!/app(\.min)?\.js|config\.js|ga\.js/.test(page), "saytın tətbiqi yüklənmir");
  assert.ok(js.includes("https://raw.githubusercontent.com/8ulduz/8ulduz/ig/ig.json") && js.includes("s.textContent = x.title"), "başlıq mətn kimi yazılır");
  assert.ok(js.includes("/^https:\\/\\//.test"), "yalnız https keçid və şəkil");
  assert.ok(fs.statSync(path.join(dir, "ig.js")).size + fs.statSync(path.join(dir, "ig.css")).size + page.length < 6000);
});

// 2026-11-13: Instagram dərc cavabında «Application request limit reached» (2207051) qaytarırdı, amma post çıxırdı. Fasilə və mövzu
// yadda qalmırdı: 6,5 saatda 36 post, eyni hadisə 5 dəfə — Instagram spam kimi məhdudlaşdırdı.
test("social: an Instagram publish error still counts as a post (gap, topic, /ig/ list) and a spam limit pauses Instagram for hours", async () => {
  const env = { FB_PAGE_ID: "1", FB_PAGE_TOKEN: "EAAuserTOKEN123456", IG_WAIT_MS: "0", SOCIAL_PER_RUN: "1" };
  const one = art("e8", { imageUrl: "https://apa.az/1.jpg", title: "Tovuzda hamilə qadın bıçaqlanıb", summary: "Tovuz rayonunda hamilə qadın bıçaqlanıb, şübhəli saxlanılıb." });
  const two = art("e9", { imageUrl: "https://apa.az/2.jpg", title: "Tovuzda hamilə bıçaqlandı", summary: "Tovuz rayonunda hamilə qadın bıçaqlanıb, şübhəli saxlanılıb." });
  let published = 0;
  const limit = '{"error":{"message":"Application request limit reached","type":"OAuthException","code":4,"error_subcode":2207051}}';
  const fetch = async (url, init = {}) => {
    if (init.method === "HEAD") return { status: 200 };
    if (url.includes("fields=instagram_business_account")) return { json: async () => ({ access_token: "PAGEtok12345", instagram_business_account: { id: "1784" } }) };
    if (url.endsWith("/feed")) return { ok: true, status: 200, text: async () => "" };
    if (url.endsWith("/1784/media")) return { ok: true, status: 200, json: async () => ({ id: "C" + published }), text: async () => "" };
    if (url.endsWith("/1784/media_publish")) { published++; return { ok: false, status: 403, text: async () => limit }; }
    throw new Error("gözlənilməz " + url);
  };
  const state = {}, logs = [];
  let res = await S.run({ articles: [one, two], env, now: NOW, fetch, state, log: s => logs.push(s) });
  assert.equal(published, 1);
  assert.deepEqual(res.failed, [["instagram", one.id]]);
  assert.equal(state._last.instagram, NOW / 1000, "fasilə sayılır");
  assert.deepEqual(state._ig.map(x => x.id), [one.id], "/ig/ siyahısına düşür");
  // 2026-11-18: post çıxmış ola bilər — 6 saat fasilə yoxdur (hər post fasilə qoyurdu: gündə 4 post), adi 45 dəqiqəlik ara var.
  assert.equal(state._pause?.instagram, undefined, "bəlkə dərc olunub: fasilə yoxdur");
  assert.ok(!logs.some(s => s.includes("saat fasilə")));
  await S.run({ articles: [one, two], env, now: NOW + 30 * 60e3, fetch, state, log: () => {} });
  assert.equal(published, 1, "45 dəqiqəlik ara");
  for (const h of [1, 3]) await S.run({ articles: [one, two], env, now: NOW + h * 3600e3, fetch, state, log: () => {} });
  assert.equal(published, 1, "eyni hadisənin ikinci başlığı getmir (mövzu yadda qalıb)");
  // Konteyner yaranmadı (ilk sorğu məhdudiyyətlə imtina etdi): post çıxmayıb — məhdudiyyət həqiqidir, 6 saat fasilə.
  const st3 = {}, logs3 = [];
  res = await S.run({ articles: [one], env, now: NOW, state: st3, log: s => logs3.push(s), fetch: async (url, init = {}) => {
    if (init.method === "HEAD") return { status: 200 };
    if (url.includes("fields=instagram_business_account")) return { json: async () => ({ instagram_business_account: { id: "1784" } }) };
    if (url.endsWith("/feed")) return { ok: true, status: 200, text: async () => "" };
    return { ok: false, status: 403, text: async () => limit };
  } });
  assert.equal(st3._pause.instagram, NOW / 1000 + 6 * 3600, "6 saat fasilə");
  assert.ok(logs3.includes("instagram: məhdudiyyət — 6 saat fasilə"));
  assert.equal(st3._last?.instagram, undefined);
  // Şəkil qəbul edilmədi (konteyner yaranmadı): post çıxmayıb, fasilə yoxdur
  const st2 = {}, pic = art("ea", { imageUrl: "https://site.az/a.webp" });
  await S.run({ articles: [pic], env, now: NOW, state: st2, log: () => {}, fetch: async (url, init = {}) => {
    if (init.method === "HEAD") return { status: 200 };
    if (url.includes("fields=instagram_business_account")) return { json: async () => ({ instagram_business_account: { id: "17" } }) };
    if (url.endsWith("/feed")) return { ok: true, status: 200, text: async () => "" };
    return { ok: false, status: 400, text: async () => '{"error":{"message":"The aspect ratio is not supported."}}' };
  } });
  assert.equal(st2._last?.instagram, undefined); assert.equal(st2._pause, undefined); assert.equal(st2._ig, undefined);
});

// 2026-11-17: 13 noyabrdan bəri hər dərc 2207051 ilə qayıdırdı, post isə çıxırdı; fasilə ucbatından Instagram-a gündə 4 post gedirdi.
test("social: an Instagram publish error whose container is PUBLISHED is a normal post, no pause; an unpublished one still pauses", async () => {
  const env = { FB_PAGE_ID: "1", FB_PAGE_TOKEN: "EAAuserTOKEN123456", IG_WAIT_MS: "0", SOCIAL_PER_RUN: "1" };
  const one = art("f1", { imageUrl: "https://apa.az/1.jpg", title: "Gəncədə yeni körpü açıldı", summary: "Körpü 200 metrdir." });
  const two = art("f2", { imageUrl: "https://apa.az/2.jpg", title: "Neftin qiyməti ucuzlaşıb", summary: "Brent 1 dollar ucuzlaşıb." });
  const limit = '{"error":{"message":"Application request limit reached","type":"OAuthException","code":4,"error_subcode":2207051}}';
  const mk = (status, media = []) => {
    const calls = { publish: 0, status: [], media: 0 };
    const fetch = async (url, init = {}) => {
      if (init.method === "HEAD") return { status: 200 };
      if (url.includes("fields=instagram_business_account")) return { json: async () => ({ access_token: "PAGEtok12345", instagram_business_account: { id: "1784" } }) };
      if (url.endsWith("/feed")) return { ok: true, status: 200, text: async () => "" };
      if (url.endsWith("/1784/media")) return { ok: true, status: 200, json: async () => ({ id: "C" + calls.publish }), text: async () => "" };
      if (url.endsWith("/1784/media_publish")) { calls.publish++; return { ok: false, status: 403, text: async () => limit }; }
      if (url.includes("fields=status_code")) { calls.status.push(url); return { json: async () => ({ status_code: status }) }; }
      if (url.includes("/1784/media?fields=timestamp,caption&limit=1")) { calls.media++; return { json: async () => ({ data: media }) }; }
      throw new Error("gözlənilməz " + url);
    };
    return { calls, fetch };
  };
  const ok = mk("PUBLISHED"), state = {}, logs = [];
  let res = await S.run({ articles: [one, two], env, now: NOW, fetch: ok.fetch, state, log: s => logs.push(s) });
  assert.ok(res.posted.some(x => x[0] === "instagram" && x[1] === one.id), "uğurlu post");
  assert.deepEqual(res.failed, []);
  assert.equal(state._pause?.instagram, undefined, "fasilə yoxdur");
  assert.ok(ok.calls.status[0].includes("/C0?fields=status_code") && !ok.calls.status[0].includes("EAAuserTOKEN"), "konteynerin statusu səhifə açarı ilə soruşulur");
  assert.deepEqual(state._ig.map(x => x.id), [one.id]);
  assert.ok(logs.includes(`instagram: paylaşıldı — ${one.title}`));
  await S.run({ articles: [one, two], env, now: NOW + 19 * 60e3, fetch: ok.fetch, state, log: () => {} });
  assert.equal(ok.calls.publish, 1, "120 dəqiqəlik ara saxlanır (Facebook-un 18 dəqiqəsi Instagram-a aid deyil)");
  res = await S.run({ articles: [one, two], env, now: NOW + 121 * 60e3, fetch: ok.fetch, state, log: () => {} });
  assert.equal(ok.calls.publish, 2, "aradan sonra növbəti xəbər gedir — 6 saat gözləmədən");
  assert.ok(res.posted.some(x => x[0] === "instagram" && x[1] === two.id));
  for (const status of ["ERROR", "EXPIRED"]) {
    const bad = mk(status), st = {};
    res = await S.run({ articles: [one], env, now: NOW, fetch: bad.fetch, state: st, log: () => {} });
    assert.deepEqual(res.failed, [["instagram", one.id]], `${status}: post çıxmayıb`);
    assert.equal(st._pause.instagram, NOW / 1000 + 6 * 3600, `${status}: məhdudiyyət həqiqidir, fasilə qalır`);
    assert.equal(st._last?.instagram, undefined, `${status}: çıxmayan post ara saymır`);
    assert.equal(st._ig, undefined, `${status}: /ig/ siyahısına düşmür`);
    assert.equal(bad.calls.media, 1, `${status}: fasilədən əvvəl hesabın son postuna baxılır`);
  }
  // 2026-11-17 ölçüsü: status hələ «PUBLISHED» deyil (və ya sorğu cavabsız), post isə hesabda var — adi uğur, fasilə yoxdur.
  const iso = t => new Date(t).toISOString().replace(".000Z", "+0000");
  const fresh = [{ timestamp: iso(Date.now() + 5e3), caption: `${one.title}

Körpü 200 metrdir.` }];
  for (const status of ["FINISHED", ""]) {
    const late = mk(status, fresh), st = {};
    res = await S.run({ articles: [one], env, now: NOW, fetch: late.fetch, state: st, log: () => {} });
    assert.ok(res.posted.some(x => x[0] === "instagram" && x[1] === one.id), `«${status}»: hesabdakı son post bu xəbərdir — paylaşılıb`);
    assert.equal(st._pause?.instagram, undefined, `«${status}»: fasilə yoxdur`);
  }
  // Son post köhnədir və ya başqa xəbərdir: üç yoxlamadan sonra «bəlkə dərc olunub» — ara yazılır, fasilə yoxdur (2026-11-18: real
  // işdə bu yoxlamalar çıxmış postu tapmırdı, hər post 6 saat fasilə qoyurdu).
  for (const media of [[{ timestamp: iso(Date.now() - 6 * 3600e3), caption: one.title }], [{ timestamp: iso(Date.now()), caption: two.title }], []]) {
    const no = mk("IN_PROGRESS", media), st = {};
    res = await S.run({ articles: [one], env, now: NOW, fetch: no.fetch, state: st, log: () => {} });
    assert.deepEqual(res.failed, [["instagram", one.id]]);
    assert.equal(no.calls.status.length, 3, "status üç dəfə soruşulur");
    assert.equal(no.calls.media, 3);
    assert.equal(st._pause?.instagram, undefined, "bilinmir: fasilə yoxdur");
    assert.equal(st._last.instagram, NOW / 1000, "bilinmir: ara yenə yazılır");
  }
});

test("social: site names in the Telegram text do not become links above ours (2026-11-14: «edilib.Metbuat.az» linked to a dead host, «Modern.az» to the source)", () => {
  const Z = String.fromCharCode(0x200B);
  const cases = [
    ["vəzifəsindən azad edilib.Metbuat.az xəbər verir ki, bu barədə", `vəzifəsindən azad edilib. Metbuat.${Z}az xəbər verir ki, bu barədə`],
    ["təsdiq edilib. Modern.az yerli mediaya istinadən", `təsdiq edilib. Modern.${Z}az yerli mediaya istinadən`],
    ["Bunu Bizim.Media-ya açıqlamasında deyib.Bizim.Media xəbər verir", `Bunu Bizim.${Z}Media-ya açıqlamasında deyib. Bizim.${Z}Media xəbər verir`],
    ["www.apa.az və Baku.ws yazır", `www.apa.${Z}az və Baku.${Z}ws yazır`],
    ["Qiymət 3.5 faiz artıb. Azərbaycan 2.az yox", `Qiymət 3.5 faiz artıb. Azərbaycan 2.${Z}az yox`],
    ["Sadə cümlə. Başqa cümlə, A.Əliyev və ABŞ-nin 1.2 milyardı.", "Sadə cümlə. Başqa cümlə, A.Əliyev və ABŞ-nin 1.2 milyardı."],
  ];
  for (const [input, want] of cases) assert.equal(S.noLinks(input), want);
  const net = S.networks({ ...TG_OLD, TELEGRAM_BOT_TOKEN: "123:SECRET", TELEGRAM_CHAT: "-1002" }).find(n => n.name === "telegram");
  const [, init] = net.request(art("t1", { title: "Oxu.az: yeni qərar", summary: "Vəzifədən azad edilib.Metbuat.az xəbər verir ki, qərar imzalanıb." }));
  const text = JSON.parse(init.body).text;
  assert.ok(text.startsWith(`<b>Oxu.${Z}az: yeni qərar</b>`) && text.includes(`edilib. Metbuat.${Z}az xəbər`));
  const url = text.split("\n").pop();
  assert.ok(url.startsWith("https://www.8ulduz.az/") && !url.includes(Z), "öz keçidimizə toxunulmur");
  assert.equal(text.split("8ulduz.az").length, 2, "mətndə yeganə işlək ünvan bizimkidir");
});

// Sahib, 2026-11-18: «Instagram-da paylaşılan xəbərin izahı tam olsun, cümlə və ya fikir yarımçıq qalmasın». Lentin xülasəsi mənbədə kəsilir.
test("social: the Instagram caption keeps only whole sentences of the summary, never a cut-off one", () => {
  const cases = [
    ["Test imtahanı keçirilib. Bu barədə AZƏRTAC-a DİM-dən bildirilib.İmtahan…", "Test imtahanı keçirilib. Bu barədə AZƏRTAC-a DİM-dən bildirilib."],
    ["Prezident İ.Əliyev çıxış edib. Qiymət 3.5 faiz artıb. Sonra isə nazir dedi ki…", "Prezident İ.Əliyev çıxış edib. Qiymət 3.5 faiz artıb."],
    ["Zavod lif materialı çatışmazlığı ilə qarşılaşıb. Bizim.Media…", "Zavod lif materialı çatışmazlığı ilə qarşılaşıb."],
    ["“Bu bizim qələbəmizdir,” – nazir belə dedi! Sonra…", "“Bu bizim qələbəmizdir,” – nazir belə dedi!"],
    ["Yalnız bir yarımçıq cümlə burada kəsilir…", ""],
    ["Mənbə kəsməyib, nöqtəsiz də olsa tam fikirdir", "Mənbə kəsməyib, nöqtəsiz də olsa tam fikirdir"],
  ];
  for (const [input, want] of cases) assert.equal(S.sentences(input, 1500), want, input);
  const ig = S.networks({ FB_PAGE_ID: "1", FB_PAGE_TOKEN: "EAAuserTOKEN123456" }).find(n => n.name === "instagram");
  const cap = ig.caption(art("c1", { title: "DİM test imtahanı keçirib", summary: cases[0][0] }));
  assert.ok(cap.startsWith(`DİM test imtahanı keçirib\n\n${cases[0][1]}`), cap);
  assert.doesNotMatch(cap, /https?:\/\/|Ətraflı:/);
  assert.ok(!/…/.test(ig.caption(art("c2", { title: "Başlıq", summary: cases[4][0] }))), "yarımçıq xülasə yazılmır");
});

test("Instagram şəkilli postunda mənbənin keçidi yazılmır və təkcə keçid izah sayılmır", async () => {
  const ig = S.networks({ FB_PAGE_ID:"1", FB_PAGE_TOKEN:"fake", IG_USER_ID:"1784", IG_WAIT_MS:"0" }).find(n => n.name === "instagram");
  const title = "Bakıda yeni körpü açılıb", a = art("b1", { title: title + " https://apa.az/x", summary:"Körpü 200 metrdir. Ətraflı: www.apa.az/x" });
  const calls = [], caption = title + "\n\nKörpü 200 metrdir.\n\n#8ulduz #xəbərlər #Azərbaycan";
  const fetch = async (url, init) => {
    calls.push([url, init.body]);
    if (url.includes("content_publishing_limit")) return Response.json({ data:[] });
    if (url.endsWith("/media")) return Response.json({ id:"C7" });
    if (url.endsWith("/media_publish")) return Response.json({ error:{ code:2207051 } }, { status:400 });
    if (url.includes("fields=status_code")) return Response.json({ status_code:"ERROR" });
    if (url.includes("/media?fields=timestamp,caption")) return Response.json({ data:[{ timestamp:new Date().toISOString(), caption }] });
    throw Error("Gözlənilməz sorğu");
  };
  const r = await ig.post(a, fetch);
  assert.equal(r.ok, true, "xəta cavabından sonra təmizlənmiş başlıqla hesabda tapılır");
  assert.equal(new URLSearchParams(calls.find(([url]) => url.endsWith("/media"))[1]).get("caption"), caption);
  assert.equal(ig.caption(a, "Ətraflı: https://apa.az/x"), "");
  assert.equal(ig.caption({title:"https://apa.az/x"}, "Körpü 200 metrdir."), "");
});

// Sahib, 2026-11-18: «başlığın altında mütləq xəbərin açıqlaması olsun — anlaşılan şərh», «izah uzun olsa yaxşıdır».
test("social: every Instagram post has an explanation under the title — the longest whole-sentence text from the summary or the source page, else it is not posted", async () => {
  const title = "Mərdəkanda yataqxana yandı";
  const page = `<html><head><meta name="description" content="Son xəbərlər, ən son yeniliklər. Azərbaycanın xəbər portalı.">
    <meta content="Mərdəkan qəsəbəsində yataqxanada yanğın baş verib. Yanğın söndürülüb, xəsarət alan yoxdur. Hadisə yerində ara&#351;d&#305;rma aparılır və" property="og:description"></head></html>`;
  assert.equal(S.describe({ title, summary: "" }, page), "Mərdəkan qəsəbəsində yataqxanada yanğın baş verib. Yanğın söndürülüb, xəsarət alan yoxdur.",
    "saytın ümumi təsviri (başlıqla ortaq söz yoxdur) götürülmür, səhifə təsvirinin sonundakı yarımçıq cümlə düşür");
  assert.equal(S.describe({ title, summary: "Mərdəkanda yataqxanada güclü yanğın olub. Ətraflı…" }, ""), "Mərdəkanda yataqxanada güclü yanğın olub.", "səhifə yoxdursa xülasə");
  assert.equal(S.describe({ title, summary: "Mərdəkanda yataqxanada güclü yanğın olub. Ətraflı…" }, page),
    "Mərdəkan qəsəbəsində yataqxanada yanğın baş verib. Yanğın söndürülüb, xəsarət alan yoxdur.", "ən uzun izah seçilir");
  assert.equal(S.describe({ title, summary: "" }, page, a => /xəsarət/.test(a.summary)), "", "saytın qaydasından keçməyən izah yazılmır");
  assert.equal(S.describe({ title, summary: "" }, "<html></html>"), "");

  const env = { FB_PAGE_ID: "1", FB_PAGE_TOKEN: "EAAuserTOKEN123456", IG_WAIT_MS: "0", INSTAGRAM: "1" };
  const bare = art("d1", { title, summary: "", imageUrl: "https://apa.az/1.jpg", sourceUrl: "https://apa.az/x/1", alts: Array(5).fill({}) });
  const none = art("d2", { title: "Neftin qiyməti ucuzlaşıb", summary: "", imageUrl: "https://apa.az/2.jpg", sourceUrl: "https://apa.az/x/2" });
  const caps = [], asked = [];
  const fetch = async (url, init = {}) => {
    if (init.method === "HEAD") return { status: 200 };
    if (url.includes("fields=instagram_business_account")) return { json: async () => ({ instagram_business_account: { id: "1784" } }) };
    if (url.endsWith("/feed") || url === "https://graph.facebook.com/v27.0/") return { ok: true, status: 200, json: async () => ({}), text: async () => "" };
    if (url.startsWith("https://apa.az/x/")) { asked.push(url); return { ok: true, text: async () => (url.endsWith("/1") ? page : "<html></html>") }; }
    if (url.endsWith("/1784/media")) { caps.push(new URLSearchParams(init.body).get("caption")); return { ok: true, status: 200, json: async () => ({ id: "C1" }), text: async () => "" }; }
    if (url.endsWith("/1784/media_publish")) return { ok: true, status: 200, text: async () => "" };
    throw new Error("gözlənilməz " + url);
  };
  const state = {}, logs = [];
  const res = await S.run({ articles: [none, bare], env: { ...env, FB_PAGE_ID: "1", FB_SCRAPE_WAIT_MS: "0", SOCIAL_PER_RUN: "2" }, now: NOW, fetch, state, log: s => logs.push(s) });
  assert.ok(res.posted.some(x => x[0] === "instagram" && x[1] === bare.id));
  assert.equal(caps.length, 1);
  assert.equal(caps[0], `${title}\n\nMərdəkan qəsəbəsində yataqxanada yanğın baş verib. Yanğın söndürülüb, xəsarət alan yoxdur.\n\n#8ulduz #xəbərlər #Azərbaycan`);
  assert.ok(state.instagram[none.id], "izahsız xəbər qeyd olunur, hər dövrədə yenə oxunmur");
  assert.ok(logs.includes(`instagram: ötürülür (izah tapılmadı) — ${none.title}`));
  await S.run({ articles: [none], env: { ...env, FB_SCRAPE_WAIT_MS: "0" }, now: NOW + 3600e3, fetch, state, log: () => {} });
  assert.equal(asked.filter(u => u.endsWith("/2")).length, 1);
  assert.equal(caps.length, 1, "izahsız post getmir");
});

test("social: with no usable description the explanation comes from the story's first paragraphs; menus and the site's own blurb are not used", () => {
  const page = `<html><head><meta name="description" content="Ən son futbol, transfer xəbərləri Sportinfo.Az saytında. Bizi izləməkdə davam edin!">
    <script>var p = "<p>Skriptdəki mətn heç vaxt götürülmür, çünki səhifənin hissəsi deyil.</p>";</script></head><body>
    <p>Turkic.World İdman.biz Azernews.Az Trend.Az Day.Az bütün saytlar</p>
    <p>Bizi sosial şəbəkələrdə izləyin və xəbərləri paylaşın, dostlarınız da bilsin.</p>
    <p>Naringinin qabığını soyarkən &uuml;zərində qalan ağ lifləri təmizləyənlər az deyil.</p>
    <p>Lakin m&uuml;təxəssislər bu hissəni atmağı məsləhət g&ouml;rm&uuml;rlər. Çünki həmin liflər</p></body></html>`;
  assert.equal(S.describe({ title: "Naringinin ağ liflərini niyə atmamalısınız", source: "Sportinfo", summary: "" }, page),
    "Naringinin qabığını soyarkən üzərində qalan ağ lifləri təmizləyənlər az deyil. Lakin mütəxəssislər bu hissəni atmağı məsləhət görmürlər.");
  assert.equal(S.describe({ title: "Sportinfo TV-də GÜNDƏM", source: "Sportinfo", summary: "" }, page), "", "saytın adı başlıqla «ortaq söz» sayılmır");
  const long = S.sentences("Bir neçə cümlə burada yazılıb, uzun bir cümlə. ".repeat(40), 1200);
  assert.ok(long.length > 1000 && long.length <= 1200 && long.endsWith("."), "uzun, amma Instagram həddinə (2200) sığır və tam cümlə ilə bitir");
});

// 2026-11-20 ölçüsü (17–20 noyabr, 400 iş): Facebook-a gündə 49–52 post, Instagram-a düz 4 — 6 saatdan bir (13:44, 19:46, 01:49, 08:00 UTC).
// Fasilədən sonrakı ilk dərc post çıxarırdı (Instagram-ın vaxtı xəta jurnalından 3–9 s əvvəl), cavab 2207051, konteyner statusu ERROR:
// status ERROR görəndə hesabın son postuna baxılmırdı, 6 saat fasilə yazılırdı.
test("social: an Instagram publish error with container status ERROR but the post on the account is a normal post, no 6 h pause", async () => {
  const env = { FB_PAGE_ID: "1", FB_PAGE_TOKEN: "EAAuserTOKEN123456", IG_WAIT_MS: "0", SOCIAL_PER_RUN: "1" };
  const one = art("a7", { imageUrl: "https://apa.az/1.jpg", title: "İlham Əliyev Hanoyda Vyetnam Milli Assambleyasının sədri ilə görüşüb", summary: "Görüşdə əməkdaşlıq müzakirə olunub." });
  const two = art("b7", { imageUrl: "https://apa.az/2.jpg", title: "Bakıda yeni metro stansiyası açılıb", summary: "Stansiya Xətai rayonundadır." });
  const limit = '{"error":{"message":"Application request limit reached","type":"OAuthException","code":4,"error_subcode":2207051,"is_transient":false}}';
  const iso = t => new Date(t).toISOString().replace(".000Z", "+0000");
  let onAccount = [], publish = 0;
  const fetch = async (url, init = {}) => {
    if (init.method === "HEAD") return { status: 200 };
    if (url.includes("fields=instagram_business_account")) return { json: async () => ({ access_token: "PAGEtok12345", instagram_business_account: { id: "1784" } }) };
    if (url.endsWith("/feed")) return { ok: true, status: 200, text: async () => "" };
    if (url.includes("/content_publishing_limit")) return { json: async () => ({ data: [{ quota_usage: publish, config: { quota_total: 100, quota_duration: 86400 } }] }) };
    if (url.endsWith("/1784/media")) return { ok: true, status: 200, json: async () => ({ id: "C" + publish }), text: async () => "" };
    if (url.endsWith("/1784/media_publish")) {
      const a = [one, two][publish++];
      onAccount = [{ timestamp: iso(Date.now()), caption: `${a.title}\n\n${a.summary}` }];
      return { ok: false, status: 403, text: async () => limit };
    }
    if (url.includes("fields=status_code")) return { json: async () => ({ status_code: "ERROR" }) };
    if (url.includes("/1784/media?fields=timestamp,caption&limit=1")) return { json: async () => ({ data: onAccount }) };
    throw new Error("gözlənilməz " + url);
  };
  const state = {};
  let res = await S.run({ articles: [one, two], env, now: NOW, fetch, state, log: () => {} });
  assert.ok(res.posted.some(x => x[0] === "instagram" && x[1] === one.id), "post hesabdadır: paylaşılıb");
  assert.deepEqual(res.failed, []);
  assert.equal(state._pause?.instagram, undefined, "6 saat fasilə yoxdur");
  res = await S.run({ articles: [one, two], env, now: NOW + 121 * 60e3, fetch, state, log: () => {} });
  assert.ok(res.posted.some(x => x[0] === "instagram" && x[1] === two.id), "növbəti xəbər Instagram arası ilə (120 dəq) gedir, 6 saat sonra yox");
  assert.equal(publish, 2);
});

test("social: Instagram respects the official 24 h publishing limit (content_publishing_limit) and logs the container status first", async () => {
  const env = { FB_PAGE_ID: "1", FB_PAGE_TOKEN: "EAAuserTOKEN123456", IG_WAIT_MS: "0" };
  const one = art("c8", { imageUrl: "https://apa.az/1.jpg", title: "Gəncədə yeni körpü açıldı", summary: "Körpü 200 metrdir." });
  const two = art("d8", { imageUrl: "https://apa.az/2.jpg", title: "Neftin qiyməti ucuzlaşıb", summary: "Brent 1 dollar ucuzlaşıb." });
  const mk = (usage, publish = () => ({ ok: true, status: 200, text: async () => "" })) => {
    const calls = { quota: 0, media: 0, publish: 0 };
    const fetch = async (url, init = {}) => {
      if (init.method === "HEAD") return { status: 200 };
      if (url.includes("fields=instagram_business_account")) return { json: async () => ({ access_token: "PAGEtok12345", instagram_business_account: { id: "1784" } }) };
      if (url.endsWith("/feed")) return { ok: true, status: 200, text: async () => "" };
      if (url.includes("/1784/content_publishing_limit?fields=quota_usage,config")) { calls.quota++; assert.ok(!url.includes("EAAuserTOKEN"), "səhifə açarı ilə"); return { json: async () => usage }; }
      if (url.endsWith("/1784/media")) { calls.media++; return { ok: true, status: 200, json: async () => ({ id: "C1" }), text: async () => "" }; }
      if (url.endsWith("/1784/media_publish")) { calls.publish++; return publish(); }
      if (url.includes("fields=status_code")) return { json: async () => ({ status_code: "IN_PROGRESS" }) };
      if (url.includes("/1784/media?fields=timestamp,caption&limit=1")) return { json: async () => ({ data: [] }) };
      throw new Error("gözlənilməz " + url);
    };
    return { calls, fetch };
  };
  const full = mk({ data: [{ quota_usage: 100, config: { quota_total: 100, quota_duration: 86400 } }] }), logs = [], st = {};
  let res = await S.run({ articles: [one, two], env, now: NOW, fetch: full.fetch, state: st, log: s => logs.push(s) });
  assert.ok(!res.posted.some(x => x[0] === "instagram") && !res.failed.some(x => x[0] === "instagram"), "hədd dolub: Instagram-a post yoxdur");
  assert.equal(full.calls.media, 0, "konteyner də yaradılmır");
  assert.equal(full.calls.quota, 1, "sayğac dövrədə bir dəfə soruşulur");
  assert.ok(logs.some(s => s.startsWith("instagram: ötürülür (24 saatlıq hədd dolub: 100/100)")));
  assert.equal(st.instagram?.[one.id], undefined, "xəbər atılmır: hədd açılanda yenə namizəddir");
  for (const usage of [{ data: [{ quota_usage: 99, config: { quota_total: 100 } }] }, {}, { error: { code: 4 } }]) {
    const okc = mk(usage);
    res = await S.run({ articles: [one], env, now: NOW, fetch: okc.fetch, state: {}, log: () => {} });
    assert.ok(res.posted.some(x => x[0] === "instagram"), `hədd dolmayıb və ya bilinmir (${JSON.stringify(usage)}): post gedir`);
  }
  const limit = '{"error":{"message":"Application request limit reached","type":"OAuthException","code":4,"error_subcode":2207051,"error_user_msg":"' + "x".repeat(400) + '"}}';
  const bad = mk({}, () => ({ ok: false, status: 403, text: async () => limit })), l2 = [];
  await S.run({ articles: [one], env, now: NOW, fetch: bad.fetch, state: {}, log: s => l2.push(s) });
  assert.ok(l2.some(s => s.startsWith("instagram: alınmadı — HTTP 403 (status: IN_PROGRESS,IN_PROGRESS,IN_PROGRESS) {")), "status jurnalda kəsilmir");
});

// 2026-11-27: 05:20 «Fira Cəlilovanın bağ evində oğurluq» videosundan 2,5 saat sonra kanal yolu «Novxanıda aparıcı Fira Cəlilovanın bağ evinə
// basqın edilib»-i seçdi: ortaq söz kökü 2 idi (fira, cəlil), söz qaydası (4+) tutmurdu. İndi eyni ad və soyad 4 saat içində eyni hadisədir.
test("social: the same person's name and surname in two titles within hours is the same event; leadership names and old saved topics don't trip it", () => {
  const now = Date.parse("2026-11-27T07:48:00Z") / 1000;
  const T = (title, h = 0) => S.topicOf({ title }, now + h * 3600);
  assert.deepEqual(T("Novxanıda aparıcı Fira Cəlilovanın bağ evinə basqın edilib").cut, ["fira cəlil"]);
  assert.ok(S.sameTopic(T("Fira Cəlilovanın bağ evində oğurluq", -2.5), T("Novxanıda aparıcı Fira Cəlilovanın bağ evinə basqın edilib")));
  assert.ok(!S.sameTopic(T("Fira Cəlilovanın bağ evində oğurluq", -5), T("Fira Cəlilova yeni mahnı yayımladı")), "4 saatdan sonra yox");
  assert.deepEqual(T("Prezident İlham Əliyev Türkiyəyə səfərə gedib").cut, [], "hər xəbərdə olan adlar sayılmır");
  assert.ok(!S.sameTopic(T("İlham Əliyev Türkiyəyə səfərə gedib", -1), T("İlham Əliyev Polşa Prezidentinə başsağlığı verib")));
  const kohne = { ...T("Fira Cəlilovanın bağ evində oğurluq", -1) }; delete kohne.cut;
  assert.equal(S.sameTopic(kohne, T("Novxanıda aparıcı Fira Cəlilovanın bağ evinə basqın edilib")), false, "köhnə siyahıda cut yoxdur — xəta yox");
});

test("social: Telegram is sparse — 8+ sources, 80 min apart, 10 a Baku day, 08–23 only; digests always go and do not count; Facebook takes every story on 6+ sites (owner, 2026-11-29; 2026-12-10)", async () => {
  const tg = S.networks({ TELEGRAM_BOT_TOKEN: "t" })[0];
  assert.deepEqual([tg.dailyMax, tg.minSources, tg.gapMin, tg.hours], [10, 8, 80, [8, 23]], "28 noyabr: Telegram-a 52 post getmişdi");
  const tg2 = S.networks({ TELEGRAM_BOT_TOKEN: "t", TELEGRAM_DAILY_MAX: "6", TELEGRAM_MIN_SOURCES: "10", TELEGRAM_MIN_GAP_MIN: "120", TELEGRAM_HOURS: "9-22" })[0];
  assert.deepEqual([tg2.dailyMax, tg2.minSources, tg2.gapMin, tg2.hours], [6, 10, 120, [9, 22]], "Variables ilə dəyişir");
  assert.deepEqual(S.networks({ TELEGRAM_BOT_TOKEN: "t", TELEGRAM_HOURS: "səhv" })[0].hours, [8, 23]);
  const fbNet = S.networks({ FB_PAGE_ID: "1", FB_PAGE_TOKEN: "EAAuserTOKEN123456", INSTAGRAM: "0" })[0];
  // Sahib, 2026-12-10: «oxunan xəbərlərin hamısını Facebooka göndərmək lazımdır» (seçim: 6+ sayt) — dövrədə 3-ə qədər, 5 dəqiqə ara.
  assert.deepEqual([fbNet.name, fbNet.dailyMax, fbNet.minSources, fbNet.perRun, fbNet.gapMin], ["facebook", undefined, 6, 3, 5], "Facebook: 6 mənbə, dövrədə 3, 5 dəq, gündəlik hədd yoxdur");
  const fb2 = S.networks({ FB_PAGE_ID: "1", FB_PAGE_TOKEN: "t", INSTAGRAM: "0", FB_MIN_SOURCES: "8", FB_PER_RUN: "2", FB_MIN_GAP_MIN: "10" })[0];
  assert.deepEqual([fb2.minSources, fb2.perRun, fb2.gapMin], [8, 2, 10], "Variables ilə dəyişir");

  const sent = [], logs = [];
  const fetch = async (url, init = {}) => {
    if (init.method === "HEAD") return { status: 200 };
    if (url.includes("api.telegram.org")) { sent.push(["tg", JSON.parse(init.body).text]); return { ok: true, status: 200, text: async () => "" }; }
    if (url.endsWith("/feed")) { sent.push(["fb", new URLSearchParams(init.body).get("link")]); return { ok: true, status: 200, text: async () => "" }; }
    return { json: async () => ({}) };   // Facebook: səhifə açarı, keçidin oxudulması
  };
  const env = { TELEGRAM_BOT_TOKEN: "123:SECRET", TELEGRAM_CHAT: "-1002", FB_PAGE_ID: "1", FB_PAGE_TOKEN: "EAAuserTOKEN123456", INSTAGRAM: "0", FB_SCRAPE_WAIT_MS: "0" };
  const img = { imageUrl: "https://x.az/a.jpg" };
  const feed = [art("f1", img), art("f2", { ...img, alts: Array(8).fill({}) }), art("f3", { ...img, category: "prezident", alts: [], title: "Prezident fərman imzalayıb" })];
  const state = {}, tgSent = () => sent.filter(x => x[0] === "tg").map(x => x[1]), fbSent = () => sent.filter(x => x[0] === "fb");
  const at = (min, articles = feed, digestIndex = []) => S.run({ articles: articles.map(a => ({ ...a, publishedAt: new Date(NOW + (min - 10) * 60e3).toISOString() })),
    digestIndex, env, now: NOW + min * 60e3, fetch, state, log: s => logs.push(s) });
  await at(0);   // 15:00 UTC = 19:00 Bakı
  assert.equal(tgSent().length, 1);
  assert.ok(tgSent()[0].includes("/f2"), "9 mənbəli xəbər");
  assert.deepEqual(state._daily.telegram, { d: "2026-11-05", n: 1 });
  assert.ok(logs.some(s => s.includes("telegram: paylaşıldı — Xəbər f2 (bu gün 1/10, 9 mənbə)")));
  await at(20);
  assert.equal(tgSent().length, 1, "80 dəqiqə ara");
  assert.ok(logs.some(s => s.includes("telegram: son post 20 dəq əvvəl, növbəti 60 dəq sonra (bu gün 1/10)")));
  assert.equal(fbSent().length, 2, "Facebook ilk dövrədə 9 mənbəli və Prezident xəbərini birlikdə alır (dövrədə 3-ə qədər)");
  assert.ok(!fbSent().some(x => x[1].includes("/f1")), "4 mənbəli xəbər Facebook-a getmir (6+ sayt)");
  await at(80);
  assert.ok(tgSent()[1].includes("/f3"), "Prezident bölməsi: mənbə sayından asılı olmayaraq");
  await at(160); await at(240);
  assert.equal(tgSent().length, 2, "4 mənbəli xəbər Telegram-a getmir");
  assert.equal(fbSent().length, 2);

  // Hədd dolub: xəbər yox, icmal gedir və sayılmır. Növbəti Bakı günü sayğac sıfırdan.
  state._daily.telegram = { d: "2026-11-05", n: 10 };
  const fresh = [art("e7", { alts: Array(11).fill({}) })];
  await at(250, fresh);
  assert.equal(tgSent().length, 2);
  assert.ok(logs.some(s => s.includes("telegram: bugünkü hədd dolub (10/10), yalnız icmal")));
  const ed = { slug: "2026-11-05-axsam", title: "Axşam icmalı · 5 noyabr 2026", url: "https://8ulduz.az/icmal/2026-11-05-axsam/", at: (NOW + 250 * 60e3) / 1000, items: [{ t: "Bir", n: 9 }] };
  await at(255, fresh, [ed]);
  assert.ok(tgSent()[2].startsWith("<b>Axşam icmalı"), "icmal həddi gözləmir");
  assert.equal(state._daily.telegram.n, 10, "icmal sayılmır");

  // 00:00–08:00 Bakı: xəbər yox (gecə bildiriş getmir), icmal gedər.
  await at(300, fresh);   // 20:00 UTC = 00:00 Bakı, yeni gün
  assert.equal(tgSent().length, 3);
  assert.ok(logs.some(s => s.includes("telegram: pəncərədən kənar (Bakı 8–23), yalnız icmal (bu gün 0/10)")));
  await at(13 * 60, fresh);   // 04:00 UTC = 08:00 Bakı
  assert.ok(tgSent()[3].includes("/e7"));
  assert.deepEqual(state._daily.telegram, { d: "2026-11-06", n: 1 });
});

// Soyuq başlanğıc (2026-11-29 auditi): keş itəndə son 3 saatın xəbərləri hər şəbəkəyə təkrar getməsin.
test("social: an empty state (cache lost) posts nothing this run and marks the feed as already posted", async () => {
  const env = { ...TG_OLD, TELEGRAM_BOT_TOKEN: "123:SECRET", TELEGRAM_CHAT: "-1002" };
  const sent = [], logs = [];
  const fetch = async (url, init) => { if (init?.method === "HEAD") return { status: 200 }; sent.push(url); return { ok: true, status: 200, text: async () => "" }; };
  const articles = [art("d1", { alts: Array(9).fill({}) }), art("d2", { alts: Array(9).fill({}) })];
  const state = {};
  assert.equal(S.seedCold(state, { articles, env, now: NOW, log: s => logs.push(s) }), true);
  assert.ok(state.telegram["d100000000000000"] && state.telegram[S.titleKey(articles[1])], "nömrə və başlıq");
  assert.match(logs[0], /siyahı tapılmadı/);
  await S.run({ articles, env, now: NOW + 60e3, fetch, state, log: () => {} });
  assert.equal(sent.length, 0, "köhnə xəbərlər təkrar getmir");
  assert.equal(S.seedCold(state, { articles, env, now: NOW }), false, "siyahı varsa toxunulmur");
  assert.equal(S.seedCold({}, { articles, env: { ...env, SOCIAL_COLD: "1" }, now: NOW }), false, "SOCIAL_COLD=1 — məqsədli sıfırlama");
  assert.equal(S.seedCold({}, { articles, env: {}, now: NOW }), false, "şəbəkə yoxdursa heç nə");
  const src = fs.readFileSync(path.join(__dirname, "..", ".github/scripts/social.cjs"), "utf8");
  assert.match(src, /if \(seedCold\(state, \{ articles, digestIndex, now \}\)\) \{[^\n]*(?:writeFileSync|writeState)\(stateFile/, "toxum siyahısı diskə yazılır");
});
