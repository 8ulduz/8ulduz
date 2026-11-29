// Şəkil keşinin isidilməsi (.github/scripts/sekil-isit.cjs; docs/img-worker.md): yavaş dövrə ilk ekranın təzə şəkillərini img Worker-dən
// bir dəfə soruşur ki, R2-yə düşsün. Yalnız IMG_HOST ilə; az paralel, sərt vaxt hədləri; xəbər dövrəsinə toxunmur (qırmızı xətt 1).
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"), os = require("node:os"), path = require("node:path");
const root = path.join(__dirname, "..");
const I = require("../.github/scripts/sekil-isit.cjs");
const P = require("../.github/scripts/prerender.cjs");
const HOST = "img.8ulduz.az";
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), "isit-"));
// Sabit nümunə (2026-11-29): testlər canlı data/first.json-dan asılı deyil — ilk ekranda X videolu xəbər olanda «sekil-isit 7» düşürdü,
// canlı lentin tərkibi testin nəticəsini dəyişirdi. Vaxtlar indiyə görədir ki, slayder və yaş qaydaları nümunəni köhnəltməsin.
// İçində: 16 adi xəbər (slaydlar, «Son xəbərlər»), 10 Zuğulba xəbəri, başlığında &amp; olan X videolu xəbər (a.xv: lent.js plain()).
const NOW = Date.now(), iso = m => new Date(NOW - m * 6e4).toISOString();
const XV = { id: "x000000000000001", title: "Qol &amp; qələbə: X videosu", summary: "Video.", category: "idman", source: "8ULDUZ", sourceUrl: "https://x.com/apa/status/2126885473071079424",
  publishedAt: iso(1), imageUrl: "https://pbs.twimg.com/amplify_video_thumb/2126885473071079424/img/a.jpg", lang: "az",
  xv: { u: "https://video.twimg.com/amplify_video/2126885473071079424/vid/avc1/540x540/a.mp4?tag=29", w: 1080, h: 1080 } };
const first = (() => {
  const src = [["Report", "report.az"], ["APA", "apa.az"], ["Oxu.az", "oxu.az"], ["Trend", "trend.az"], ["Azernews", "azernews.az"]];
  const cats = ["idman", "dunya", "iqtisadiyyat", "medeniyyet", "cemiyyet"], articles = [];
  for (let i = 0; i < 16; i++) {
    const [source, h] = src[i % 5];
    articles.push({ id: "n" + String(i).padStart(15, "0"), title: `Nümunə xəbər ${i}`, summary: "Qısa məzmun.", category: cats[i % 5], source, sourceUrl: `https://${h}/x/${i}`,
      publishedAt: iso(i * 7 + 2), imageUrl: `https://${h}/img/${i}.jpg`, lang: "az" });
  }
  for (let i = 0; i < 10; i++) articles.push({ id: "p" + String(i).padStart(15, "0"), title: `Prezident xəbəri ${i}`, summary: "Qısa.", category: "prezident", source: "Prezident.az",
    sourceUrl: `https://president.az/az/articles/view/${i}`, publishedAt: iso(i * 9 + 3), imageUrl: `https://president.az/storage/${i}.jpg`, lang: "az" });
  articles.splice(1, 0, XV);
  return { updatedAt: iso(0), count: articles.length, articles, og: {}, sharePages: true };
})();
// main() üçün: nümunə first.json öz qovluğunda (video.json/reels.json yoxdur — posterlər yalnız xəbərlərdən, canlı data/ oxunmur).
const firstFile = (() => { const d = tmp(), p = path.join(d, "first.json"); fs.writeFileSync(p, JSON.stringify(first)); return p; })();
const webp = () => new Response(new Uint8Array([1, 2, 3]), { status: 200, headers: { "Content-Type": "image/webp", "X-Sekil": "wsrv" } });

test("sekil-isit 1: dormant until IMG_HOST is set — no rendering, no request", async () => {
  let asked = 0;
  for (const env of [{}, { IMG_HOST: "" }, { IMG_HOST: "  " }]) {
    const r = await I.main([root, "/yoxdur/first.json"], env, { fetchImpl: async () => { asked++; return webp(); } });
    assert.equal(r.skipped, "IMG_HOST yoxdur");
  }
  assert.equal(asked, 0);
  await assert.rejects(I.main([root], { IMG_HOST: "img.8ulduz.az/../x" }), /yararsız/);
});

test("sekil-isit 2: it asks for the first screen exactly as app.js builds it — every picture of the prerendered first screen, hero 640, «Son xəbərlər» 360, Zuğulba 168", () => {
  const urls = I.targets(root, first, HOST);
  assert.ok(urls.length > 0 && urls.length <= I.MAX_PER_RUN, String(urls.length));
  assert.equal(new Set(urls).size, urls.length, "təkrarsız");
  for (const u of urls) assert.match(u, /^https:\/\/img\.8ulduz\.az\/\?url=[^&]+&w=\d+&we&output=webp&q=70$/, u);
  const widths = new Set(urls.map(u => +new URL(u).searchParams.get("w")));
  for (const w of [640, 360, 168]) assert.ok(widths.has(w), "en " + w);
  assert.deepEqual([...widths].filter(w => ![640, 480, 360, 168].includes(w)), [], "yalnız ilk ekranın enləri");
  // Hazır ilk ekranın (index.html, prerender.cjs) hər şəkli isidilir — telefonda brauzerin HTML-dən dərhal istədiyi ünvanlar.
  const pre = P.firstScreen(P.renderHome(root, first, { width: 390 }).view);
  const shown = [...pre.matchAll(/<img\b[^>]*?\s(?:data-)?src="([^"]+)"/g)].map(m => I.toHost(m[1].replace(/&amp;/g, "&"), HOST)).filter(Boolean);
  assert.ok(shown.length >= 3);
  assert.deepEqual(shown.filter(u => !urls.includes(u)), [], "hazır ilk ekranın şəkli isidilmir");
  assert.equal(urls[0], shown[0], "birinci slayd şəkli birinci soruşulur");
  // «Son xəbərlər»in kartları (telefon və kompüter, 360).
  const latest = P.renderHome(root, first, { width: 390 }).view.split('<div class="latest-grid">')[1] || "";
  const cards = [...latest.matchAll(/<img\b[^>]*?\ssrc="([^"]+&amp;w=360[^"]*)"/g)].slice(0, 8).map(m => I.toHost(m[1].replace(/&amp;/g, "&"), HOST));
  assert.ok(cards.length >= 4);
  assert.deepEqual(cards.filter(u => !urls.includes(u)), [], "«Son xəbərlər» kartları");
});

test("sekil-isit 3: only the site's resized-picture query is mapped to the image host; originals and other wsrv queries are left alone", () => {
  assert.equal(I.toHost("https://wsrv.nl/?url=https%3A%2F%2Fa.az%2F1.jpg&w=640&we&output=webp&q=70", HOST), "https://img.8ulduz.az/?url=https%3A%2F%2Fa.az%2F1.jpg&w=640&we&output=webp&q=70");
  assert.equal(I.toHost("https://img.8ulduz.az/?url=https%3A%2F%2Fa.az%2F1.jpg&w=360&we&output=webp&q=70", HOST), "https://img.8ulduz.az/?url=https%3A%2F%2Fa.az%2F1.jpg&w=360&we&output=webp&q=70");
  for (const u of ["https://a.az/1.jpg", "https://wsrv.nl/?url=https%3A%2F%2Fa.az%2F1.jpg&w=1080&h=1080&fit=cover&a=attention&output=jpg&q=80", "https://wsrv.nl/x?url=a&w=1&output=webp", "http://wsrv.nl/?url=a&w=1&output=webp", "https://evil.az/?url=a&w=640&output=webp", "nə"]) assert.equal(I.toHost(u, HOST), "", u);
});

test("sekil-isit 4: few requests at a time, each with a timeout; a hanging host cannot hold the slow cycle past the total limit", async () => {
  const urls = Array.from({ length: 12 }, (_, i) => `https://${HOST}/?url=https%3A%2F%2Fa.az%2F${i}.jpg&w=360&we&output=webp&q=70`);
  let open = 0, most = 0;
  const done = await I.warm(urls, { fetchImpl: async (u, opts) => {
    assert.ok(opts.signal instanceof AbortSignal, "hər sorğunun vaxt həddi var");
    open++; most = Math.max(most, open);
    await new Promise(r => setTimeout(r, 5));
    open--;
    return webp();
  } });
  assert.equal(done.length, 12);
  assert.ok(done.every(r => r.ok && r.from === "wsrv"));
  assert.ok(most <= I.PARALLEL && I.PARALLEL <= 4, "eyni anda ən çox " + I.PARALLEL);
  assert.ok(I.ASK_MS <= 15000 && I.TOTAL_MS <= 40000, "pipeline-ın 45 s həddindən qısa");
  // Asılan server: hər sorğu öz həddində kəsilir, bütün iş totalMs-də bitir.
  const hang = (u, opts) => new Promise((_, no) => opts.signal.addEventListener("abort", () => no(opts.signal.reason)));
  const t0 = Date.now();
  const slow = await I.warm(urls, { askMs: 150, totalMs: 400, fetchImpl: hang });
  assert.ok(Date.now() - t0 < 1500, "ümumi hədd: " + (Date.now() - t0));
  assert.ok(slow.length < urls.length && slow.every(r => !r.ok && r.status === "vaxt"));
  const bad = await I.warm(urls.slice(0, 2), { fetchImpl: async () => { throw new TypeError("fetch failed"); } });
  assert.deepEqual(bad.map(r => r.status), ["şəbəkə", "şəbəkə"]);
});

test("sekil-isit 5: a warmed picture is not asked again; a failed one is retried in the next slow cycle", async () => {
  const mem = path.join(tmp(), "isit.json"), seen = [];
  const run = fetchImpl => I.main([root, firstFile, mem], { IMG_HOST: HOST }, { fetchImpl: async (u, o) => { seen.push(u); return fetchImpl(u, o); } });
  let fail = "";
  const r1 = await run(async u => { if (!fail) { fail = u; return new Response("1027", { status: 429, headers: { "Content-Type": "text/html" } }); } return webp(); });
  assert.ok(r1.all <= I.MAX_PER_RUN, "bir dövrədə hamısı");
  assert.equal(r1.asked, r1.all);
  assert.equal(r1.ok, r1.all - 1);
  assert.ok(seen.every(u => u.startsWith(`https://${HOST}/?url=`)));
  seen.length = 0;
  const r2 = await run(async () => webp());
  assert.deepEqual(seen, [fail], "yalnız alınmayan şəkil yenidən");
  assert.equal(r2.ok, 1);
  seen.length = 0;
  await run(async () => webp());
  assert.deepEqual(seen, [], "hamısı isidilib");
  // Yaddaş MEMORY_H saatdan sonra unudulur (fayl böyümür).
  seen.length = 0;
  await I.main([root, firstFile, mem], { IMG_HOST: HOST }, { now: Date.now() + 49 * 3600e3, fetchImpl: async u => { seen.push(u); return webp(); } });
  assert.equal(seen.length, r1.all);
});

test("sekil-isit 6: its own loop runs it only with IMG_HOST, under a hard timeout, soon after first.json changes; neither the fast nor the slow cycle waits for it; the workflow passes the repo variable", () => {
  const sh = fs.readFileSync(path.join(root, ".github/scripts/pipeline.sh"), "utf8");
  const fn = sh.match(/\nsekil_isit\(\) \{\n([\s\S]*?)\n\}\n/);
  assert.ok(fn, "sekil_isit funksiyası");
  assert.match(fn[1], /\[ -n "\$\{IMG_HOST:-\}" \]/);
  assert.match(fn[1], /timeout -k 5 45 node "\$REPO_DIR\/\.github\/scripts\/sekil-isit\.cjs" "\$REPO_DIR" "\$WORK\/data\/first\.json" "\$STATE\/sekil-isit\.json"/);
  assert.match(fn[1], /return 0$/, "xəta yavaş dövrəni də dayandırmır");
  // 2026-11-29: yavaş dövrədə 4–8 dəqiqədən bir idi, təzə xəbərin şəklini oxucu isitmədən qabaq alırdı. İndi öz döngüsündə.
  const slow = sh.match(/\nslow_loop\(\) \{\n([\s\S]*?)\n\}\n/)[1];
  assert.ok(!slow.includes("sekil_isit"), "yavaş dövrə isitməni gözləmir");
  const loop = sh.match(/\nisit_loop\(\) \{\n([\s\S]*?)\n\}\n/);
  assert.ok(loop, "isit_loop funksiyası");
  assert.match(loop[1], /stat -c '%s %Y' "\$WORK\/data\/first\.json"/, "dəyişikliyi faylın ölçü+vaxtından tanıyır (şəbəkə yox)");
  assert.match(loop[1], /\bsekil_isit\n/);
  assert.match(loop[1], /sleep "\$ISIT_EVERY"/);
  assert.ok(!/run_py|py_t|git |gh_t|curl/.test(loop[1]), "döngüdə başqa iş yoxdur");
  const every = +sh.match(/ISIT_EVERY="\$\{ISIT_EVERY:-(\d+)\}"/)[1], retry = +sh.match(/ISIT_RETRY="\$\{ISIT_RETRY:-(\d+)\}"/)[1];
  assert.ok(every >= 10 && every <= 30, "first.json dəyişəndən ən geci 30 s sonra");
  assert.ok(retry >= 120, "dəyişiklik yoxdursa tez-tez soruşmur");
  assert.match(sh, /\nisit_loop &\nISIT_PID=\$!\n/, "ayrı prosesdir");
  assert.match(sh.match(/\ncleanup\(\) \{\n([\s\S]*?)\n\}\n/)[1], /kill "\$ISIT_PID"/, "iş bitəndə dayanır");
  const fast = sh.slice(sh.indexOf("\nwhile :; do\n  began=$SECONDS"));
  assert.ok(fast.length > 100 && !fast.includes("sekil_isit") && !fast.includes("sekil-isit"), "sürətli dövrəyə şəbəkə işi əlavə olunmur");
  const wf = fs.readFileSync(path.join(root, ".github/workflows/update.yml"), "utf8");
  assert.ok(wf.includes("IMG_HOST: ${{ vars.IMG_HOST }}"), "update.yml repo dəyişənini ötürür");
});

// «Video xəbərlər» zolağının posterləri (2026-11-29): canlıda zolağın ilk üç posteri soyuq wsrv.nl idi (349–1274 ms).
test("sekil-isit 7: the video strip's first posters are warmed too — exactly the cards vlent.js builds, in its order, width 360; missing or broken video files never stop the first-screen warm-up", async () => {
  const { pathToFileURL } = require("node:url");
  const V = await import(pathToFileURL(path.join(root, "assets/vlent.js")).href);
  const dir = tmp();
  const own = { videoId: "AbCdEf12345", title: "Öz video", channel: V.OWN, publishedAt: iso(0) };
  const tv = { videoId: "ZyXwVu98765", title: "TV video", channel: "AzTV", publishedAt: iso(30), url: "https://www.youtube.com/watch?v=ZyXwVu98765" };
  const reel = { u: "https://video.twimg.com/amplify_video/2126738130766315520/vid/720x1280/a.mp4", i: "https://pbs.twimg.com/amplify_video_thumb/2126738130766315520/img/a.jpg", m: "xeber", n: "APA", a: "apa", id: "2126738130766315520", t: iso(20), c: "X video", q: "h" };
  fs.writeFileSync(path.join(dir, "video.json"), JSON.stringify({ items: [tv, own] }));
  fs.writeFileSync(path.join(dir, "reels.json"), JSON.stringify({ items: [reel] }));
  fs.writeFileSync(path.join(dir, "first.json"), JSON.stringify(first));
  const got = await I.posters(root, dir, HOST, first);
  const cards = I.withTextarea(() => V.pick({ video: { items: [tv, own] }, data: { articles: first.articles } }, [reel]));
  const want = cards.map(v => V.poster(v)[0]).filter(Boolean).slice(0, I.POSTERS);
  assert.deepEqual(got, want.map(u => I.toHost(u, HOST)), "saytın öz sırası və ünvanı");
  // X videolu öz xəbərimiz (a.xv, başlıqda &amp;): kart qurulur, başlıq açılır, posteri isidilir; sonra document yenə yoxdur.
  const xv = cards.find(v => v.kind === "x" && v.u === XV.xv.u);
  assert.ok(xv, "X videolu xəbərin kartı");
  assert.equal(xv.title, "Qol & qələbə: X videosu");
  assert.equal(got[1], `https://${HOST}/?url=${encodeURIComponent(XV.imageUrl)}&w=360&we&output=webp&q=70`, "X videolu xəbərin posteri (bir dəqiqəlik, ikinci)");
  assert.equal(typeof globalThis.document, "undefined", "textarea yalnız pick-in vaxtı üçündür");
  assert.equal(got[0], `https://${HOST}/?url=${encodeURIComponent("https://i.ytimg.com/vi/AbCdEf12345/oar2.jpg")}&w=360&we&output=webp&q=70`, "ən yeni (öz video, şaquli oar2) birinci");
  assert.ok(got.some(u => u.includes(encodeURIComponent(reel.i))), "X videosunun posteri");
  assert.ok(got.some(u => u.includes("hq720.jpg")), "üfüqi TV videosu hq720");
  for (const u of got) assert.match(u, /^https:\/\/img\.8ulduz\.az\/\?url=[^&]+&w=360&we&output=webp&q=70$/);
  assert.ok(I.POSTERS >= 4 && I.POSTERS <= 24, "zolağın ilk kartları, hamısı yox");
  // main: posterlər ilk ekrandan sonra, bir dəfə; yaddaş onları da təkrar soruşmur.
  const seen = [], mem = path.join(dir, "isit.json");
  const run = () => I.main([root, path.join(dir, "first.json"), mem], { IMG_HOST: HOST }, { fetchImpl: async u => { seen.push(u); return webp(); } });
  const r = await run();
  const screen = I.targets(root, first, HOST);
  assert.deepEqual(seen.slice(0, screen.length).sort(), [...screen].sort(), "əvvəl ilk ekran");
  for (const u of got) assert.ok(seen.includes(u), "poster soruşulur: " + u);
  assert.equal(new Set(seen).size, seen.length, "təkrarsız");
  assert.ok(r.all <= I.MAX_PER_RUN);
  seen.length = 0;
  await run();
  assert.deepEqual(seen, [], "isidilmiş poster yenidən soruşulmur");
  // Fayl yoxdur, pozuqdur, ya da vlent.js yoxdur: posterlər ötürülür, ilk ekran yenə isidilir, heç nə atmır.
  for (const bad of [() => fs.rmSync(path.join(dir, "video.json")), () => fs.writeFileSync(path.join(dir, "reels.json"), "{yarımçıq")]) bad();
  assert.ok(Array.isArray(await I.posters(root, dir, HOST, first)));
  assert.deepEqual(await I.posters(path.join(dir, "kod-yoxdur"), dir, HOST, first), []);
  fs.rmSync(path.join(dir, "reels.json"));
  seen.length = 0;
  const r2 = await I.main([root, path.join(dir, "first.json"), path.join(dir, "yeni.json")], { IMG_HOST: HOST }, { fetchImpl: async u => { seen.push(u); return webp(); } });
  assert.equal(r2.ok, r2.all);
  for (const u of screen) assert.ok(seen.includes(u), "ilk ekran posterlərsiz də isidilir");
});

// 2026-11-29 (Workers pulsuz həddi): daimi 4xx hər dəqiqə yox, MISS_H saatdan bir soruşulur; 429/5xx/vaxt həddi növbəti dövrədə.
test("sekil-isit 8: a permanent 4xx (source blocked by wsrv.nl, missing picture) is not asked again every minute; quota (429), 5xx and timeouts are retried next cycle", async () => {
  const mem = path.join(tmp(), "isit.json"), urls = I.targets(root, first, HOST), seen = [];
  const answer = { [urls[0]]: 400, [urls[1]]: 404, [urls[2]]: 429, [urls[3]]: 503 };
  const run = (now = Date.now()) => I.main([root, firstFile, mem], { IMG_HOST: HOST }, { now, fetchImpl: async u => { seen.push(u); return answer[u] ? new Response("x", { status: answer[u], headers: { "Content-Type": "text/plain" } }) : webp(); } });
  await run();
  seen.length = 0;
  await run();
  assert.deepEqual(seen.sort(), [urls[2], urls[3]].sort(), "yalnız müvəqqəti xətalar (429, 503) yenidən");
  seen.length = 0;
  await run(Date.now() + (I.MISS_H + 0.1) * 3600e3);
  for (const u of [urls[0], urls[1]]) assert.ok(seen.includes(u), "daimi xəta MISS_H saatdan sonra yenə soruşulur");
  assert.ok(!seen.includes(urls[5]), "alınmış şəkil yenə soruşulmur");
  assert.ok(I.MISS_H >= 1 && I.MISS_H <= 6);
});
