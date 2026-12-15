// Canlı tıxac paylaşımı (.github/scripts/tixac-paylas.cjs, sahib 2026-11-30: «saytımızın canlı tıxac bölməsindən götürüb 1–2 dəqiqəyə
// hesablarda vermək»): seçim, spam qoruması, açılma yeniləməsi, şəbəkə çağırışları və iş axınında yeri.
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("node:fs"), path = require("node:path");
const P = require("../.github/scripts/tixac-paylas.cjs");
const root = path.join(__dirname, "..");

const AT = Date.parse("2026-11-30T04:12:00Z"); // Bakı 08:12, səhər piki
const row = (name, level, jamKm, extra = 3, t = AT, dir = "şəhərə doğru") => ({ id: `${name}|${dir}`, name, dir, level, text: level, km: "5,0", jamKm, extra, at: t });
function olcu(rows, events, t = AT) {
  return { updatedAt: new Date(t).toISOString(), streets: rows, events, errors: 0,
    watch: [["Moskva prospekti", "sixtixac", "2,0"], ["Heydər Əliyev prospekti", "leng", "0,4"], ["Babək prospekti", "?", "0,0"]] };
}
const pis = (r, t = AT) => ({ t, kind: "pis", road: r.id, text: "x" });
const o = (env = {}) => P.ayarlar(env);
const bos = t => P.oxuVeziyyet({}, t);

test("tixac-paylaş: a fresh severe jam is posted at once to Telegram, Facebook and the Instagram story (the Instagram feed only when switched on)", () => {
  const m = row("Moskva prospekti", "sixtixac", "4,5"), h = row("Heydər Əliyev prospekti", "tixac", "1,2"), q = row("Qısa küçə", "tixac", "0,6");
  const s = P.secim(olcu([h, m, q], [pis(m), pis(h), pis(q)]), bos(AT), o());
  assert.equal(s.post.main.id, m.id, "ən ağırı əsasdır");
  assert.deepEqual(s.post.others.map(r => r.id), [h.id], "0,6 km «tıxac» ciddi sayılmır (TIXAC_MIN_KM 1,0)");
  assert.deepEqual(s.post.nets, ["telegram", "facebook", "hekaye"], "sahib 2026-11-30: kart Instagram lentinə getmir");
  assert.equal(s.post.pik, "seher");
  assert.deepEqual(P.secim(olcu([h, m, q], [pis(m), pis(h), pis(q)]), bos(AT), o({ TIXAC_IG_LENT: "1" })).post.nets, ["telegram", "facebook", "hekaye", "lent"]);
});

test("tixac-paylaş: only new jams, not old ones still standing; night, the switch and a stale measurement post nothing", () => {
  const m = row("Moskva prospekti", "sixtixac", "4,5");
  assert.match(P.secim(olcu([m], [pis(m, AT - 30 * 60e3)]), bos(AT), o()).yox, /yeni ciddi tıxac yoxdur/, "30 dəq əvvəl başlayıb — köhnə");
  assert.match(P.secim(olcu([{ ...m, at: AT - 6 * 60e3 }], [pis(m)]), bos(AT), o()).yox, /yeni ciddi/, "bu dövrədə ölçülməyən küçə");
  const night = Date.parse("2026-11-30T18:30:00Z"); // Bakı 22:30
  assert.match(P.secim(olcu([row("A", "sixtixac", "3,0", 3, night)], [pis(row("A", "sixtixac", "3,0", 3, night), night)], night), bos(night), o()).yox, /gecə/);
  assert.match(P.secim(olcu([m], [pis(m)]), bos(AT), o({ TIXAC_PAYLAS: "0" })).yox, /söndürülüb/);
});

test("tixac-paylaş: the same road waits 90 minutes unless it gets worse; gap, hourly and daily caps hold", () => {
  const m = row("Moskva prospekti", "sixtixac", "4,5"), t = row("Moskva prospekti", "tixac", "1,5");
  const st = bos(AT);
  st.roads[m.id] = { t: AT - 40 * 60e3, l: "sixtixac" };
  assert.match(P.secim(olcu([m], [pis(m)]), st, o()).yox, /yeni ciddi/, "40 dəq əvvəl paylaşılıb");
  st.roads[m.id] = { t: AT - 40 * 60e3, l: "tixac" };
  assert.ok(P.secim(olcu([m], [pis(m)]), st, o()).post, "tıxac → sıx tıxac gözləmir");
  st.roads[m.id] = { t: AT - 40 * 60e3, l: "sixtixac" };
  assert.match(P.secim(olcu([t], [pis(t)]), st, o()).yox, /yeni ciddi/, "sıx tıxac → tıxac pisləşmə deyil");
  const g = bos(AT);
  g.posts.push({ t: AT - 6 * 60e3, id: "x" });
  assert.match(P.secim(olcu([m], [pis(m)]), g, o()).yox, /son post 6 dəq əvvəl/);
  const h = bos(AT); for (let i = 1; i <= 4; i++) h.posts.push({ t: AT - i * 12 * 60e3, id: "x" + i });
  assert.match(P.secim(olcu([m], [pis(m)]), h, o()).yox, /saatlıq hədd/);
  const d = bos(AT); d.gun["2026-11-30"] = { post: 16 };
  assert.match(P.secim(olcu([m], [pis(m)]), d, o()).yox, /gündəlik hədd/);
});

test("tixac-paylaş: Telegram and Facebook only for severe jams (Telegram 6 a day, 40 minutes apart); the switched-on Instagram feed gets one post per peak", () => {
  const m = row("Moskva prospekti", "sixtixac", "4,5"), t = row("Babək prospekti", "tixac", "2,0");
  assert.deepEqual(P.secim(olcu([t], [pis(t)]), bos(AT), o()).post.nets, ["hekaye"], "«tıxac» yalnız hekayəyə (sahib 2026-11-30: kart köməkçidir)");
  const L = o({ TIXAC_IG_LENT: "1" });
  const st = bos(AT); st.posts.push({ t: AT - 20 * 60e3, id: "x", tg: { msg: 1 } }); st.lent["2026-11-30-seher"] = AT - 20 * 60e3;
  assert.deepEqual(P.secim(olcu([m], [pis(m)]), st, L).post.nets, ["facebook", "hekaye"], "Telegram 40 dəq, lent pikdə bir dəfə");
  const g = bos(AT); g.gun["2026-11-30"] = { post: 3, telegram: 6, hekaye: 16 };
  assert.deepEqual(P.secim(olcu([m], [pis(m)]), g, L).post.nets, ["facebook", "lent"]);
  const noon = Date.parse("2026-11-30T08:00:00Z"), n = row("Moskva prospekti", "sixtixac", "4,5", 3, noon);
  assert.deepEqual(P.secim(olcu([n], [pis(n, noon)], noon), bos(noon), o()).post.nets, ["telegram", "facebook", "hekaye"], "pikdən kənar lent yoxdur");
  assert.deepEqual(P.secim(olcu([m], [pis(m)]), bos(AT), o({ TIXAC_IG_HEKAYE: "0", TIXAC_IG_LENT: "0" })).post.nets, ["telegram", "facebook"]);
});

test("tixac-paylaş: when the measured road clears, the earlier post gets one quiet update", () => {
  const st = bos(AT + 20 * 60e3);
  st.posts.push({ t: AT, id: "Moskva prospekti|şəhərə doğru", tg: { chat: -1, msg: 5, cap: "c" } });
  const later = AT + 20 * 60e3, clear = { t: later, kind: "yaxsi", road: "Moskva prospekti|şəhərə doğru", text: "azalıb" };
  assert.equal(P.aciqlar(olcu([], [], later), st, o()).length, 0, "«yaxsi» hadisəsi yoxdur: ölçülməyib, susur");
  const a = P.aciqlar(olcu([], [clear], later), st, o());
  assert.equal(a.length, 1); assert.match(a[0].text, /^✅ \d\d:\d\d yeniləmə: tıxac azalıb, hərəkət sərbəstdir\.$/);
  assert.match(P.aciqlar(olcu([row("Moskva prospekti", "leng", "0,3", 0, later)], [clear], later), st, o())[0].text, /hələ ləngdir/);
  assert.equal(P.aciqlar(olcu([row("Moskva prospekti", "tixac", "1,3", 0, later)], [clear], later), st, o()).length, 0, "yenə tıxacdır");
  st.posts[0].aciq = true;
  assert.equal(P.aciqlar(olcu([], [clear], later), st, o()).length, 0, "bir dəfə");
});

test("tixac-paylaş: the text links the site's Tıxac section, asks to subscribe and escapes Telegram HTML", () => {
  const post = { t: AT, main: row("A<b> küçəsi", "sixtixac", "2,0"), others: [row("B", "tixac", "1,1")], nets: [] };
  const tg = P.metn(post, "telegram"), fb = P.metn(post, "facebook"), ig = P.metn(post, "lent");
  assert.equal(P.SAYT, "https://8ulduz.az/bolme/tixac/");
  assert.ok(tg.includes(P.SAYT) && fb.includes(P.SAYT) && !ig.includes("https://"), "Instagram-da keçid basılmır");
  assert.ok(tg.includes("A&lt;b&gt; küçəsi") && !tg.includes("A<b>"));
  assert.match(tg, /bildirişini açın/); assert.match(fb, /Səhifəni izləyin — tıxac xəbəri ilk sizə gəlsin: https:\/\/www\.facebook\.com\/8ulduz\.az\n/); assert.match(ig, /Profili izləyin/);
  assert.match(tg, /08:12/); assert.match(fb, /Həmçinin: B \(şəhərə doğru\) — tıxac, təxminən 1,1 km/);
  const html = P.kartHtml(post, olcu([], []), "hekaye");
  const precise = { ...post, main: { ...post.main, jamM: 2027 } };
  assert.match(P.metn(precise, "facebook"), /2,027 km/);
  const current = P.kartHtml(precise, { ...olcu([], []), watchMetres: { "Moskva prospekti": 1992, "Heydər Əliyev prospekti": 32, "Babək prospekti": null } });
  assert.match(current, /sıx tıxac · 1,992 km/);
  assert.match(current, /ləng · 32 m/);
  assert.doesNotMatch(current, /0,0 km/);
  for (const text of [tg, fb, ig, html]) assert.doesNotMatch(text, /xəritə|Waze|Yandex/iu, "paylaşım oxucunu olmayan xəritəyə yönəltmir");
  assert.ok(html.includes("font-variant-ligatures:none"), "«fi» liqaturası yoxdur (i-nin nöqtəsi itirdi)");
  assert.ok(html.includes("A&lt;b&gt; küçəsi") && html.includes("Canlı tıxac") && html.includes("8 əsas yol indi") && html.includes("ölçülmədi"));
  assert.ok(!/https?:\/\//.test(html.replace(/data:image\/png;base64,[^"]+/, "")), "kart xarici ünvan yükləmir");
});

// Saxta şəbəkə: hər çağırış yazılır, cavab ünvana görə.
function fakeNet(fail = {}) {
  const calls = [];
  const res = (body, ok = true) => ({ ok, status: ok ? 200 : 400, json: async () => body, text: async () => JSON.stringify(body) });
  const f = async (u, init = {}) => {
    calls.push({ u: String(u), init });
    const s = String(u);
    if (fail[s.match(/sendPhoto|photos|media_publish|\/media\b/)?.[0]]) return res({ error: { message: "rədd" } }, false);
    if (s.includes("/posts?fields=id")) return res({ data: Array.from({ length: 60 }, (_, i) => ({ id: "p" + i })) });   // lentin 24 saatı: 60 post
    if (s.includes("sendPhoto")) return res({ ok: true, result: { message_id: 77, date: Math.floor((AT + 9000) / 1000), chat: { id: -100, username: "sekkizulduz_az" } } });
    if (s.includes("editMessageCaption")) return res({ ok: true });
    if (s.includes("fields=access_token")) return res({ access_token: "PAGE", instagram_business_account: { id: "IG1" } });
    if (s.includes("/photos")) return res({ id: "PH" + calls.length, post_id: "1_2" });
    if (s.includes("fields=images")) return res({ images: [{ width: 720, source: "https://scontent.fbcdn.net/s.jpg" }, { width: 1080, source: "https://scontent.fbcdn.net/b.jpg" }] });
    if (s.includes("content_publishing_limit")) return res({ data: [{ quota_usage: 40, config: { quota_total: 100 } }] });
    if (s.includes("/media_publish")) return res({ id: "M9" });
    if (s.includes("/media")) return res({ id: "C1" });
    if (s.includes("fields=status_code")) return res({ status_code: "FINISHED" });
    if (s.includes("fields=permalink")) return res({ permalink: "https://www.instagram.com/p/x/" });
    if (/\/1_2$/.test(s.split("?")[0])) return res({ success: true });
    return res({});
  };
  return { f, calls };
}
const ENV = { TELEGRAM_BOT_TOKEN: "TGSECRET", FB_PAGE_ID: "1470250006171917", FB_PAGE_TOKEN: "FBSECRET", TIXAC_IG_LENT: "1" };

test("Instagram həddinin mənbəyi yalnız oxu yoxlamasında görünür", async () => {
  for (const [config, gozlenen] of [[{quota_total: 100}, "40/100 (Meta config.quota_total)"],
    [{quota_total: 80}, "40/80 (Meta config.quota_total)"], [undefined, "40/100 (ehtiyat hədd)"]]) {
    const net = fakeNet(), logs = [];
    const f = (u, i) => String(u).includes("content_publishing_limit") ?
      Promise.resolve({ ok:true, json: async () => ({ data: [{ quota_usage:40, config }] }) }) : net.f(u,i);
    await P.sebekeler({ ...ENV, TELEGRAM_BOT_TOKEN:"" }, f).yoxla(s=>logs.push(s));
    assert.ok(logs.includes("instagram: 24 saatlıq API həddi " + gozlenen));
    assert.ok(net.calls.every(c=>!c.init.method || c.init.method === "GET"));
  }
});

test("tixac-paylaş: one measurement → Telegram photo, Facebook photo post, Instagram story via the fbcdn copy; state, counts and delay are kept", async () => {
  const m = row("Moskva prospekti", "sixtixac", "4,5"), d = olcu([m], [pis(m)]), { f, calls } = fakeNet(), logs = [];
  let clock = AT + 20000;
  const r = await P.gonder({ d, state: {}, env: ENV, f, log: s => logs.push(s), renderFn: async pages => pages.map(p => Buffer.from(`jpg${p.h}`)), nowFn: () => (clock += 1000) });
  const log = logs.join("\n");
  assert.ok(!/TGSECRET|FBSECRET|PAGE\b/.test(log), "açar jurnalda yoxdur");
  assert.match(log, /tıxac-paylaş: 08:12 Moskva prospekti \(şəhərə doğru\) sıx tıxac 4,5 km \+3 dəq → telegram ✓ 9 s · facebook ✓ \d+ s \(lentdə kart 1\/61\) · instagram hekayə ✓ \d+ s · instagram lent ✓ \d+ s \| bu gün 1 post/);
  const tg = calls.find(c => c.u.includes("sendPhoto"));
  assert.equal(tg.init.body.get("chat_id"), "@sekkizulduz_az"); assert.equal(tg.init.body.get("photo").size, 7, "lent kartı (1350)");
  const story = calls.find(c => c.u.includes("/IG1/media") && String(c.init.body).includes("STORIES"));
  assert.ok(String(story.init.body).includes(encodeURIComponent("https://scontent.fbcdn.net/b.jpg")), "ən böyük fbcdn nüsxəsi");
  const hidden = calls.filter(c => c.u.endsWith("/photos") && c.init.body.get("published") === "false");
  assert.equal(hidden.length, 1, "hekayə kartı dərcsiz şəkil kimi; lent Facebook postunun nüsxəsini işlədir");
  assert.equal(hidden[0].init.body.get("source").size, 7, "hekayə kartı (1920)");
  const st = r.state;
  assert.deepEqual(st.roads[m.id], { t: AT, l: "sixtixac" });
  assert.deepEqual(st.gun["2026-11-30"], { post: 1, telegram: 1, facebook: 1, hekaye: 1, lent: 1 });
  assert.deepEqual(st.posts[0].tg, { chat: -100, msg: 77, cap: P.metn(r.post, "telegram") });
  assert.equal(st.posts[0].fb.post, "1_2");
  assert.equal(st.gecikme[0].net, "telegram"); assert.equal(st.gecikme[0].s, 9);
  assert.deepEqual(Object.keys(P.gecikmeHesabi(st.gecikme)).sort(), ["facebook", "instagram hekayə", "instagram lent", "telegram"]);
  // Növbəti ölçü: yol açılıb → hər iki post bir dəfə redaktə olunur, yeni post yoxdur.
  const later = AT + 18 * 60e3, d2 = olcu([], [{ t: later, kind: "yaxsi", road: m.id, text: "" }, pis(m)], later);
  const n2 = fakeNet(), logs2 = [];
  const r2 = await P.gonder({ d: d2, state: st, env: ENV, f: n2.f, log: s => logs2.push(s), renderFn: async () => { throw new Error("çəkilməməli idi"); } });
  assert.ok(n2.calls.some(c => c.u.includes("editMessageCaption") && JSON.parse(c.init.body).caption.endsWith("tıxac azalıb, hərəkət sərbəstdir.")));
  assert.ok(n2.calls.some(c => /\/1_2$/.test(c.u) && String(c.init.body).includes("message=")));
  assert.match(logs2.join("\n"), /açıldı — Moskva prospekti \(şəhərə doğru\) telegram ✓ · facebook ✓/);
  assert.equal(r2.state.posts[0].aciq, true); assert.equal(r2.state.gun["2026-11-30"].aciq, 1);
});

test("tixac-paylaş: a failing network or card never throws, and the road still cools down (no retry storm)", async () => {
  const m = row("Moskva prospekti", "sixtixac", "4,5"), d = olcu([m], [pis(m)]);
  const { f } = fakeNet({ sendPhoto: true, photos: true }), logs = [];
  const r = await P.gonder({ d, state: {}, env: ENV, f, log: s => logs.push(s), renderFn: async pages => pages.map(() => Buffer.from("j")) });
  assert.match(logs.join("\n"), /telegram ✗ rədd · facebook ✗ rədd · instagram hekayə ✗ fbcdn ünvanı alınmadı/);
  assert.ok(r.state.roads[m.id]); assert.equal(r.state.gun["2026-11-30"].post, 1); assert.equal(r.state.gun["2026-11-30"].telegram, undefined);
  const logs2 = [];
  const r2 = await P.gonder({ d, state: {}, env: ENV, f, log: s => logs2.push(s), renderFn: async () => { throw new Error("Chrome tapılmadı"); } });
  assert.match(logs2.join("\n"), /kart alınmadı: Chrome tapılmadı/); assert.ok(r2.state.roads[m.id]);
  const logs3 = [];
  await P.gonder({ d, state: {}, env: {}, f: async () => { throw new Error("şəbəkə olmamalı idi"); }, log: s => logs3.push(s), renderFn: async p => p.map(() => Buffer.from("j")) });
  assert.match(logs3.join("\n"), /telegram — açar yoxdur|facebook — açar yoxdur/);
});

test("tixac-paylaş: Instagram cards (traffic + breaking news) share 36 a day so videos keep at least 64 of the 100-post API limit", async () => {
  const m = row("Moskva prospekti", "sixtixac", "4,5"), d = olcu([m], [pis(m)]), net = fakeNet(), logs = [];
  const sdState = { gecikme: Array.from({ length: 30 }, () => ({ t: AT - 3600e3, net: "instagram hekayə", s: 30 })) };
  const state = { gecikme: Array.from({ length: 6 }, () => ({ t: AT - 7200e3, net: "instagram hekayə", s: 20 })) };
  await P.gonder({ d, state, sdState, env: ENV, f: net.f, log: s => logs.push(s), renderFn: async p => p.map(() => Buffer.from("j")), nowFn: () => AT + 30000 });
  assert.match(logs.join("\n"), /instagram hekayə — kartlar 24 saatda 36\/36 \(videolara yer\)/);
  assert.ok(!net.calls.some(c => String(c.init?.body || "").includes("STORIES")));
  const full = fakeNet(), logs2 = [];
  const f = async (u, i) => (String(u).includes("content_publishing_limit") ? { ok: true, json: async () => ({ data: [{ quota_usage: 100, config: { quota_total: 100 } }] }) } : full.f(u, i));
  await P.gonder({ d, state: {}, env: ENV, f, log: s => logs2.push(s), renderFn: async p => p.map(() => Buffer.from("j")) });
  assert.match(logs2.join("\n"), /instagram hekayə — Instagram həddi 100\/100/);
  assert.equal(P.igKartSay([{ gecikme: [{ t: AT, net: "instagram lent" }, { t: AT, net: "facebook" }, { t: AT - 90000e3, net: "instagram hekayə" }] }], AT), 1);
});

test("tixac-paylaş: old state is pruned and the delay summary is median and worst per network", () => {
  const st = P.oxuVeziyyet({ roads: { a: { t: AT - 2 * 86400e3 }, b: { t: AT - 3600e3 } }, posts: [{ t: AT - 7 * 3600e3 }, { t: AT - 3600e3 }],
    gun: Object.fromEntries(Array.from({ length: 10 }, (_, i) => [`2026-11-${String(10 + i).padStart(2, "0")}`, {}])) }, AT);
  assert.deepEqual(Object.keys(st.roads), ["b"]); assert.equal(st.posts.length, 1); assert.equal(Object.keys(st.gun).length, 8);
  assert.deepEqual(P.gecikmeHesabi([{ net: "telegram", s: 30 }, { net: "telegram", s: 10 }, { net: "telegram", s: 50 }]), { telegram: { n: 3, median: 30, max: 50 } });
});

test("tixac-paylaş: the workflow posts in the measuring job right after the measurement, secrets only in that step, state rides the branch", () => {
  const y = fs.readFileSync(path.join(root, ".github/workflows/tixac.yml"), "utf8");
  const job = y.slice(y.indexOf("\n  olc:\n"));
  const iOlc = job.indexOf("- name: Ölç"), iPay = job.indexOf("- name: Canlı tıxac paylaşımı"), iYaz = job.indexOf("- name: «tixac» budağına yaz");
  assert.ok(iOlc > 0 && iOlc < iPay && iPay < iYaz, "ölçü → paylaşım → budaq");
  const pay = job.slice(iPay, iYaz);
  assert.ok(pay.includes("continue-on-error: true") && pay.includes("if: hashFiles('out/tixac.json') != ''"), "paylaşım alınmasa ölçü yenə yazılır");
  assert.ok(pay.includes("TIXAC_PAYLAS: ${{ vars.TIXAC_PAYLAS }}"), "söndürmə açarı");
  assert.ok(!pay.includes("MAPBOX") && !job.slice(iOlc, iPay).includes("FB_PAGE_TOKEN") && !job.slice(iOlc, iPay).includes("TELEGRAM_BOT_TOKEN"), "açarlar ayrı addımlarda");
  assert.ok(job.includes(".github/scripts/tixac-paylas.cjs\n") && job.includes("assets/logo-kicik.png"));
  assert.ok(fs.existsSync(path.join(root, "assets/logo-kicik.png")), "kartın loqosu (8ulduz.az, videolarla eyni fayl) repoda var");
  assert.ok(job.includes("for f in tixac tarix hafta paylas;") && job.includes('cp "$tmp/paylas.json" out/paylas.json') && job.includes("git add paylas.json"));
  assert.ok(!/workflow run|gh workflow|dispatch/.test(pay), "ayrıca dispatch yoxdur");
  const warm = job.indexOf("- name: Chrome-u isit");
  assert.ok(warm > 0 && warm < iOlc && job.slice(warm, iOlc).includes(">/dev/null 2>&1 &\n"), "Chrome ölçü ilə paralel isinir (təzə runner-in diski: ilk açılış 11 s)");
  const trial = y.slice(y.indexOf("\n  yoxla:\n"), y.indexOf("\n  olc:\n"));
  assert.ok(trial.includes("tixac-paylas.cjs sinaq") && !trial.includes(" gonder "), "sınaq budağı heç nə paylaşmır");
  const src = fs.readFileSync(path.join(root, ".github/scripts/tixac-paylas.cjs"), "utf8");
  assert.ok(!/gemini|ffmpeg|api\.mapbox/i.test(src.replace(/^\/\/.*$/gm, "")), "Gemini, ffmpeg, Mapbox sorğusu yoxdur");
});
