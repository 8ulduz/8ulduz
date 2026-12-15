// .github/scripts/youtube.cjs: öz video xəbərlərimiz YouTube Shorts-da (2026-11-22). Şəbəkə yoxdur: Google və YouTube testdə saxtadır.
// YOUTUBE_TEST_DIR verilibsə (youtube.yml «sinaq-video» işi) ffmpeg ilə hazırlanmış əsl video da eyni yoldan keçir.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs"), path = require("path"), os = require("os");
const Y = require("../.github/scripts/youtube.cjs");
const { loadApp } = require("../.github/scripts/topics.cjs");

const root = path.join(__dirname, "..");
const NOW = Date.parse("2026-11-22T12:00:00Z");
const KEYS = { YOUTUBE_CLIENT_ID: "123-abc.apps.googleusercontent.com", YOUTUBE_CLIENT_SECRET: "GOCSPX-client-secret-XYZ", YOUTUBE_REFRESH_TOKEN: "1//refresh-token-000-abc", YOUTUBE_RETRY_MS: "0" };
const ACCESS = "ya29.access-token-" + "a".repeat(24);
const TOKEN_URL = "https://oauth2.googleapis.com/token", API = "https://www.googleapis.com/youtube/v3/", UPLOAD = "https://www.googleapis.com/upload/youtube/v3/videos";
const SESSION = "https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&upload_id=SESSION-xyz-123";
const SCOPES = "https://www.googleapis.com/auth/youtube.upload https://www.googleapis.com/auth/youtube.readonly";

// Kiçik, amma düzgün qurulmuş MP4: ftyp + moov (mvhd, video izi tkhd + hdlr «vide», səs izi) + udta nişanı + mdat.
const box = (type, ...parts) => {
  const body = Buffer.concat(parts.map(p => (Buffer.isBuffer(p) ? p : Buffer.from(p, "latin1"))));
  const h = Buffer.alloc(8); h.writeUInt32BE(8 + body.length); h.write(type, 4, "latin1");
  return Buffer.concat([h, body]);
};
function mvhd(dur, ts = 1000) { const b = Buffer.alloc(100); b.writeUInt32BE(ts, 12); b.writeUInt32BE(Math.round(dur * ts), 16); return box("mvhd", b); }
function tkhd(w, h, turned = false) {
  const b = Buffer.alloc(84), m = 40;
  if (turned) { b.writeInt32BE(0, m); b.writeInt32BE(0x10000, m + 4); b.writeInt32BE(-0x10000, m + 12); b.writeInt32BE(0, m + 16); }
  else { b.writeInt32BE(0x10000, m); b.writeInt32BE(0x10000, m + 16); }
  b.writeInt32BE(0x40000000, m + 32);
  b.writeUInt32BE(w * 65536, 76); b.writeUInt32BE(h * 65536, 80);
  return box("tkhd", b);
}
const hdlr = kind => { const b = Buffer.alloc(25); b.write(kind, 8, "latin1"); return box("hdlr", b); };
function mp4({ w = 1080, h = 1920, dur = 30, mark = true, salt = "", turned = false, n = 3000 } = {}) {
  const ftyp = box("ftyp", "isom", Buffer.from([0, 0, 2, 0]), "isomiso2avc1mp41");
  const moov = box("moov", mvhd(dur), box("trak", tkhd(0, 0), box("mdia", hdlr("soun"))), box("trak", tkhd(w, h, turned), box("mdia", hdlr("vide"))),
    mark ? box("udta", box("meta", Buffer.alloc(4), box("ilst", box("\xa9cmt", box("data", Buffer.from([0, 0, 0, 1, 0, 0, 0, 0]), "8ulduz.az"))))) : Buffer.alloc(0));
  const pad = Buffer.alloc(n, 7); pad.write(salt, 0);   // hər testin videosu öz baytlarıdır
  return Buffer.concat([ftyp, moov, box("mdat", pad)]);
}
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), "youtube-"));
const NEWS = "1448923757abcdef";
function video(dir, name, meta = {}, buf = mp4({ salt: name })) {
  fs.writeFileSync(path.join(dir, `${name}.mp4`), buf);
  fs.writeFileSync(path.join(dir, `${name}.json`), JSON.stringify({ id: name, own: true, title: `Bakıda yeni metro stansiyası açılır ${name}`, summary: "Stansiya sabah sərnişin qəbul edəcək.",
    createdAt: new Date(NOW - 30 * 60e3).toISOString(), source: "APA", sourceUrl: `https://apa.az/xeber/${name}`, category: "gundem", lang: "az", ...meta }));
  return path.join(dir, `${name}.mp4`);
}

// Saxta Google/YouTube: hər sorğu yazılır, cavablar ssenaridən (əsl Response obyektləri: başlıqlar fetch-dəki kimi oxunur).
function youtube(o = {}) {
  const calls = [];
  const res = (status, j, headers = {}) => new Response(j === undefined ? null : JSON.stringify(j), { status, headers: { "content-type": "application/json", ...headers } });
  const fetch = async (url, init = {}) => {
    url = String(url);
    const body = init.body;
    calls.push({ url, method: init.method || "GET", headers: init.headers || {}, body: typeof body === "string" ? body : body ? Buffer.from(body) : undefined });
    if (url === TOKEN_URL) return o.token ? o.token(new URLSearchParams(body)) : res(200, { access_token: ACCESS, expires_in: 3599, scope: o.scope ?? SCOPES, token_type: "Bearer" });
    if (url.startsWith(API + "channels?")) return o.channels ? o.channels() : res(200, { items: [{ id: "UC8ulduz", snippet: { title: "8ulduz.az" }, contentDetails: { relatedPlaylists: { uploads: "UU8ulduz" } }, statistics: { videoCount: "3" } }] });
    if (url.startsWith(API + "playlistItems?")) return o.items ? o.items(url) : res(200, { items: [] });
    if (url.startsWith(API + "commentThreads?") && init.method === "POST") return o.comment ? o.comment(JSON.parse(body)) : res(200, { id: "cmt1" });
    if (url.startsWith(API + "videos?")) return o.videos ? o.videos(url) : res(200, { items: [] });
    if (url.startsWith(UPLOAD + "?") && init.method === "POST") return o.init ? o.init(JSON.parse(body), init) : res(200, {}, { location: SESSION });
    if (url === SESSION) {
      if (o.put) return o.put(init, calls);
      const meta = JSON.parse(calls.find(c => c.url.startsWith(UPLOAD + "?") && c.method === "POST").body);
      return res(201, { id: "vid123", status: { uploadStatus: "uploaded", privacyStatus: meta.status.privacyStatus } });
    }
    throw new Error(`gözlənilməyən sorğu ${url}`);
  };
  return { fetch, calls, res };
}
const go = (dir, yt, o = {}) => {
  const logs = [];
  return Y.run({ videos: Y.readVideos(dir), env: { ...KEYS, ...o.env }, now: o.now ?? NOW, fetch: yt.fetch, state: o.state || {}, log: s => logs.push(s), policy: o.policy, reels: o.reels })
    .then(res => ({ res, logs }));
};
test("texnologiya videosu əvvəlki montaj paketindən də yüklənmir", async()=>{
  const dir=tmp(); video(dir,"tex-1",{kind:"hesab",movzu:"qadcet"});
  const {res}=await go(dir,youtube());
  assert.equal(res.posted.length,0);
  assert.match(JSON.stringify(res.skipped),/texnologiya/);
});
const noSecrets = (text, extra = []) => {
  for (const s of [KEYS.YOUTUBE_CLIENT_SECRET, KEYS.YOUTUBE_REFRESH_TOKEN, KEYS.YOUTUBE_CLIENT_ID, ACCESS, SESSION, ...extra]) assert.ok(!text.includes(s), `jurnalda/state-də açar var: ${s.slice(0, 10)}…`);
};
const initBody = yt => JSON.parse(yt.calls.find(c => c.url.startsWith(UPLOAD + "?") && c.method === "POST").body);
// YouTube-un teq sayma qaydası: vergül 1, boşluqlu teq dırnaqlı sayılır.
const tagCost = tags => tags.reduce((n, t, i) => n + t.length + (/\s/.test(t) ? 2 : 0) + (i ? 1 : 0), 0);

test("youtube: no secrets (or YOUTUBE=0) means nothing is sent and the job stays green", async () => {
  const dir = tmp(); video(dir, "a1");
  for (const env of [{ YOUTUBE_CLIENT_ID: "", YOUTUBE_CLIENT_SECRET: "", YOUTUBE_REFRESH_TOKEN: "" }, { YOUTUBE_REFRESH_TOKEN: "" }, { YOUTUBE: "0" }]) {
    const yt = youtube();
    const { res, logs } = await go(dir, yt, { env });
    assert.equal(yt.calls.length, 0, "açarsız heç bir sorğu getmir");
    assert.deepEqual(res.failed, []);
    assert.match(logs.join("\n"), /açar yoxdur|söndürülüb/);
  }
});

test("youtube: an own vertical video goes up once as a public Short with the site link, and never twice", async () => {
  const dir = tmp();
  const file = video(dir, NEWS, { publishedAt: "2026-11-22T11:20:00Z", hashtags: ["metro", "Bakı"] });
  const yt = youtube(), state = {};
  const { res, logs } = await go(dir, yt, { state });
  assert.deepEqual(res.posted, [[NEWS, "vid123"]]);
  assert.deepEqual(yt.calls.map(c => c.url.split("?")[0]), [TOKEN_URL, API + "channels", API + "playlistItems", UPLOAD, SESSION.split("?")[0]]);
  const tok = new URLSearchParams(yt.calls[0].body);
  assert.equal(tok.get("grant_type"), "refresh_token");
  assert.equal(tok.get("refresh_token"), KEYS.YOUTUBE_REFRESH_TOKEN);
  const init = yt.calls[3], put = yt.calls[4], size = fs.statSync(file).size;
  assert.match(init.url, /uploadType=resumable/);
  assert.match(init.url, /part=snippet%2Cstatus/);
  assert.equal(init.headers.authorization, `Bearer ${ACCESS}`);
  assert.equal(init.headers["x-upload-content-length"], String(size));
  assert.equal(init.headers["x-upload-content-type"], "video/mp4");
  assert.equal(put.method, "PUT");
  assert.equal(put.body.length, size, "bütün fayl bir PUT-da gedir");
  const meta = initBody(yt);
  assert.equal(meta.status.privacyStatus, "public");
  assert.equal(meta.status.selfDeclaredMadeForKids, false);
  assert.equal(meta.status.containsSyntheticMedia, false);
  assert.equal(meta.snippet.categoryId, "25");
  assert.equal(meta.snippet.defaultLanguage, "az");
  assert.match(meta.snippet.title, /^Bakıda yeni metro stansiyası açılır/);
  assert.doesNotMatch(meta.snippet.description, /https?:\/\//, meta.snippet.description);
  assert.doesNotMatch(meta.snippet.description, /Mənbə:|APA/);
  process.env.VIDEO_MENBE = "1";
  try { assert.doesNotMatch(Y.descriptionOf({ ...meta.snippet, source: "APA", kind: "xeber", text: "Mətn." }), /https?:\/\/|Mənbə:/); }
  finally { delete process.env.VIDEO_MENBE; }
  assert.match(meta.snippet.description, /#metro #Bakı #8ulduz #xəbərlər #Shorts$/);
  assert.ok(meta.snippet.tags.includes("8ulduz") && meta.snippet.tags.includes("gündəm") && meta.snippet.tags.includes("metro"));
  assert.match(logs.join("\n"), /yükləndi — https:\/\/www\.youtube\.com\/shorts\/vid123 \(public\)/);
  assert.equal(state.posted[NEWS].v, "vid123");
  assert.equal(state.posted[NEWS].k, "xeber", "növ qeyddədir: hava videosu gündəlik həddə sayılmır");
  noSecrets(logs.join("\n") + JSON.stringify(state));

  // İkinci dövrə: eyni video (eyni nömrə, eyni fayl, eyni başlıq) heç bir sorğu olmadan ötürülür.
  const yt2 = youtube();
  const again = await go(dir, yt2, { state, now: NOW + 3 * 3600e3 });
  assert.equal(yt2.calls.length, 0);
  assert.deepEqual(again.res.posted, []);
  const dir2 = tmp(); video(dir2, "fedcba9876543210", { title: `Bakıda yeni metro stansiyası açılır ${NEWS}` });
  const yt3 = youtube();
  await go(dir2, yt3, { state, now: NOW + 3 * 3600e3 });
  assert.equal(yt3.calls.length, 0, "eyni başlıq başqa nömrə ilə də ikinci dəfə getmir");
});

test("youtube: only our own videos — X/reels, foreign links, unmarked files, horizontal or >60 s videos never go", async () => {
  const cases = [
    ["n1", { own: false }, undefined, /own: true yoxdur/],
    ["n2", { videoUrl: "https://video.twimg.com/ext_tw_video/1/pu/vid/720x1280/a.mp4" }, undefined, /başqa saytın videosudur/],
    ["n3", { clips: ["https://www.youtube.com/watch?v=abc"] }, undefined, /başqa saytın videosudur/],
    ["n4", { sourceUrl: "https://x.com/F1/status/1" }, undefined, /video\/sosial şəbəkədəndir/],
    ["reel-1", {}, undefined, /X videosudur/],
    ["n5", {}, mp4({ mark: false, salt: "n5" }), /«8ulduz\.az» nişanı yoxdur/],
    ["n6", {}, mp4({ w: 1920, h: 1080, salt: "n6" }), /şaquli deyil \(1920×1080\)/],
    ["n7", {}, mp4({ dur: 75, salt: "n7" }), /75\.0 s — 60 saniyədən uzundur/],
    ["n8", {}, mp4({ dur: 60.2, salt: "n8" }), /60 saniyədən uzundur/],
    ["n9", {}, Buffer.from("not a video at all, just text bytes"), /mp4 deyil/],
  ];
  for (const [name, meta, buf, why] of cases) {
    const dir = tmp(); video(dir, name, meta, buf);
    const yt = youtube();
    const { res, logs } = await go(dir, yt, { reels: new Set(["reel-1"]), env: { YOUTUBE_MAX_S: "180" } });
    assert.equal(yt.calls.length, 0, `${name}: heç bir sorğu getməməlidir`);
    assert.deepEqual(res.posted, []);
    assert.match(logs.join("\n"), why, name);
  }
  // 90° fırladılmış izi (en 1920, hündürlük 1080 + matris) əslində şaquli videodur.
  const dir = tmp(); video(dir, "n10", {}, mp4({ w: 1920, h: 1080, turned: true, salt: "n10" }));
  const { res } = await go(dir, youtube());
  assert.deepEqual(res.posted, [["n10", "vid123"]]);
});

test("youtube: red line 2 — the site's own source rule (policyViolation) is applied to the video's stories", async () => {
  const app = loadApp(root), policy = a => app.policyViolation(a);
  const bad = [
    { source: "BBC News", sourceUrl: "https://www.bbc.com/news/world-1", title: "Azerbaijan president visits Vietnam", lang: "en", category: "dunya" },
    { source: "Meydan TV", sourceUrl: "https://www.meydan.tv/az/article/1", title: "Bakıda yağış yağır" },
    { kind: "icmal", source: undefined, sourceUrl: undefined, items: [{ title: "Bakıda yağış", source: "APA", sourceUrl: "https://apa.az/1" }, { title: "Azerbaijan leader speaks", source: "BBC News", sourceUrl: "https://www.bbc.com/news/2" }] },
    { kind: "icmal", source: undefined, sourceUrl: undefined, items: [{ title: "Mənbəsiz xəbər" }] },
  ];
  for (const [i, meta] of bad.entries()) {
    const dir = tmp(); video(dir, `p${i}`, meta);
    const yt = youtube();
    const { res, logs } = await go(dir, yt, { policy });
    assert.equal(yt.calls.length, 0, `p${i}: qaydanı pozan video getmir`);
    assert.deepEqual(res.posted, []);
    assert.match(logs.join("\n"), /mənbə qaydası/);
  }
  const ok = [
    { source: "APA", sourceUrl: "https://apa.az/xeber/2", title: "Prezident İlham Əliyev Vyetnama səfər edib" },
    { source: "BBC News", sourceUrl: "https://www.bbc.com/news/world-3", title: "Storm hits Florida coast", lang: "en", category: "dunya" },
    { kind: "hava", source: undefined, sourceUrl: undefined, title: "Bakıda sabah hava: +12°, külək" },   // öz məlumatımız: xəbər yoxdur
  ];
  for (const [i, meta] of ok.entries()) {
    const dir = tmp(); video(dir, `q${i}`, meta);
    // Dünya bölməsi standartda YouTube-a getmir (2026-11-29): qayda yoxlaması ondan asılı olmasın deyə hamısı açılır.
    const { res } = await go(dir, youtube(), { policy, env: { YOUTUBE_ATLA: "-" } });
    assert.equal(res.posted.length, 1, `q${i} getməlidir`);
  }
  assert.throws(() => Y.policyReason({ source: "APA", sourceUrl: "https://apa.az/1", title: "x" }, () => { throw new Error("qayda yoxdur"); }), /qayda yoxdur/,
    "qayda işləməsə susmur, iş dayanır");
});

test("youtube: if the cache is lost, the channel's own recent uploads stop a duplicate", async () => {
  const dir = tmp(); video(dir, NEWS, { publishedAt: "2026-11-22T11:20:00Z" });
  const yt = youtube({ items: () => new Response(JSON.stringify({ items: [{ snippet: { title: "Köhnə ad", description: `Ətraflı: https://www.8ulduz.az/${NEWS}?h=26112211`, resourceId: { videoId: "old42" } } }] }), { status: 200 }) });
  const state = {};
  const { res, logs } = await go(dir, yt, { state });
  assert.deepEqual(res.posted, []);
  assert.ok(!yt.calls.some(c => c.url.startsWith(UPLOAD)), "yükləmə başlamır");
  assert.match(logs.join("\n"), /kanalda artıq var \(https:\/\/www\.youtube\.com\/shorts\/old42\)/);
  assert.equal(state.posted[NEWS].v, "old42");
  assert.equal(state.posted[NEWS].d, 1, "kanalda tapılan təkrar gündəlik həddə sayılmır");
  // youtube.readonly icazəsi yoxdursa kanal oxunmur, yalnız öz siyahımız işləyir.
  const yt2 = youtube({ scope: "https://www.googleapis.com/auth/youtube.upload" });
  const r2 = await go(dir, yt2);
  assert.equal(r2.res.posted.length, 1);
  assert.ok(!yt2.calls.some(c => c.url.startsWith(API)), "readonly icazəsi olmadan kanala sorğu yoxdur");
});

test("youtube: the daily weather video links the same page every day — only its dated title marks a duplicate", async () => {
  // Hava videosu (video-hava.cjs): keçid hər gün https://8ulduz.az/bolme/hava/, başlıq tarixlidir. Dünənki video kanalda olsa da bugünkü getməlidir.
  const hava = { kind: "hava", url: "https://8ulduz.az/bolme/hava/", source: "Open-Meteo", sourceUrl: "https://open-meteo.com/", category: "hava" };
  const yesterday = { snippet: { title: "Hava proqnozu, 24 noyabr: Bakıda buludlu hava, +12°…+17°", description: "… Ətraflı: https://8ulduz.az/bolme/hava/ …", resourceId: { videoId: "h24" } } };
  const dir = tmp(); video(dir, "hava-2026-11-25", { ...hava, title: "Hava proqnozu, 25 noyabr: Bakıda güclü külək, +7°…+14°" });
  const yt = youtube({ items: () => new Response(JSON.stringify({ items: [yesterday] }), { status: 200 }) });
  const { res } = await go(dir, yt);
  assert.equal(res.posted.length, 1, "dünənki hava videosunun keçidi bugünkünü saxlamır");
  assert.doesNotMatch(initBody(yt).snippet.description, /https?:\/\//);
  assert.ok(initBody(yt).snippet.tags.includes("hava proqnozu"));
  // Eyni günün videosu (eyni başlıq) ikinci dəfə getmir.
  const dir2 = tmp(); video(dir2, "hava-2026-11-24", { ...hava, title: yesterday.snippet.title });
  const r2 = await go(dir2, youtube({ items: () => new Response(JSON.stringify({ items: [yesterday] }), { status: 200 }) }));
  assert.deepEqual(r2.res.posted, []);
});

test("youtube: the channel's own list in the last 24 h (2026-12-02 — the same weather video went 4× to Facebook, 8× to Instagram): the same day's weather with other numbers and the same event are not uploaded", async () => {
  const hava = { kind: "hava", url: "https://8ulduz.az/bolme/hava/", source: "Open-Meteo", sourceUrl: "https://open-meteo.com/", category: "hava" };
  const item = (title, description, deqEvvel, videoId) => ({ snippet: { title, description, resourceId: { videoId }, publishedAt: new Date(NOW - deqEvvel * 60e3).toISOString() } });
  const items = list => () => new Response(JSON.stringify({ items: list }), { status: 200 });
  // Bu günün hava videosu kanalda var (başqa iş, rəqəmlər bir az fərqli) — ikincisi yüklənmir, gündəlik həddə sayılmır.
  const dir = tmp(); video(dir, "hava-2026-11-23", { ...hava, title: "Hava proqnozu, 23 noyabr: Bakıda yağış, +4°…+8°" });
  const yt = youtube({ items: items([item("Hava proqnozu, 23 noyabr: Bakıda buludlu, +5°…+9°", "Ətraflı: https://8ulduz.az/bolme/hava/", 5, "h23")]) }), state = {};
  const { res, logs } = await go(dir, yt, { state });
  assert.deepEqual(res.posted, []);
  assert.ok(!yt.calls.some(c => c.url.startsWith(UPLOAD)), "yükləmə başlamır");
  assert.match(logs.join("\n"), /youtube: ötürülür \(kanalda bu günün hava videosu \(«Hava proqnozu, 23 noyabr: Bakıda buludlu, \+5°…\+9°»\) 5 dəq əvvəl paylaşılıb\)/);
  assert.equal(state.posted["hava-2026-11-23"].d, 1);
  // 24 saatdan köhnə eyni başlıq (dünən) bu qaydaya düşmür — yalnız tam başlıq/keçid yoxlaması qalır.
  const dir2 = tmp(); video(dir2, "hava-2026-11-23b", { ...hava, title: "Hava proqnozu, 23 noyabr: Bakıda yağış, +4°…+8°" });
  const r2 = await go(dir2, youtube({ items: items([item("Hava proqnozu, 23 noyabr: Bakıda buludlu, +5°…+9°", "", 25 * 60, "h23")]) }));
  assert.equal(r2.res.posted.length, 1);
  // Sarıyer gəmisi: başqa başlıqla eyni hadisə 15 dəq əvvəl kanalda — yüklənmir.
  const dir3 = tmp(); video(dir3, "c193a309525ccd4a", { title: "Azərbaycanlıların olduğu gəmi fırtınaya düşdü",
    text: "İstanbulun Sarıyer rayonunun Kilyos sahillərində fırtına səbəbindən yük gəmisi sahilə oturub. Uzunluğu 78 metr olan Alya Beren adlı quru yük gəmisi taxıl daşıyırmış." });
  const r3 = await go(dir3, youtube({ items: items([item("Azərbaycanlıların da olduğu gəmidə təhlükəli anlar",
    "İstanbulun Sarıyer rayonunda güclü fırtına səbəbindən hərəkət istiqamətini itirən Alya Beren adlı quru yük gəmisi saya oturub.", 15, "s1")]) }));
  assert.deepEqual(r3.res.posted, []);
  assert.match(r3.logs.join("\n"), /kanalda eyni hadisədən video 15 dəq əvvəl/);
  // VIDEO_PLATFORMA_YOXLA=0 — əvvəlki kimi.
  const dir4 = tmp(); video(dir4, "hava-2026-11-23c", { ...hava, title: "Hava proqnozu, 23 noyabr: Bakıda yağış, +4°…+8°" });
  const r4 = await go(dir4, youtube({ items: items([item("Hava proqnozu, 23 noyabr: Bakıda buludlu, +5°…+9°", "", 5, "h23")]) }), { env: { VIDEO_PLATFORMA_YOXLA: "0" } });
  assert.equal(r4.res.posted.length, 1);
});

test("youtube: an interrupted upload resumes from the byte YouTube already has", async () => {
  const dir = tmp(); const file = video(dir, "r1");
  const size = fs.statSync(file).size;
  let n = 0;
  const yt = youtube({
    put: (init, calls) => {
      n++;
      if (n === 1) return new Response(JSON.stringify({ error: { code: 503 } }), { status: 503 });
      if (n === 2) { assert.equal(init.headers["content-range"], `bytes */${size}`); return new Response(null, { status: 308, headers: { range: "bytes=0-99" } }); }
      assert.equal(init.headers["content-range"], `bytes 100-${size - 1}/${size}`);
      assert.equal(calls.at(-1).body.length, size - 100);
      return new Response(JSON.stringify({ id: "res77", status: { uploadStatus: "uploaded", privacyStatus: "public" } }), { status: 201 });
    },
  });
  const { res } = await go(dir, yt);
  assert.deepEqual(res.posted, [["r1", "res77"]]);
  assert.equal(n, 3);
  // Şəbəkə kəsilir, amma YouTube faylı tam alıb: yoxlama 201 qaytarır, video ikinci dəfə göndərilmir.
  const dir2 = tmp(); video(dir2, "r2");
  let m = 0;
  const yt2 = youtube({ put: () => { m++; if (m === 1) throw new TypeError("fetch failed"); return new Response(JSON.stringify({ id: "res88", status: { privacyStatus: "public" } }), { status: 201 }); } });
  const r2 = await go(dir2, yt2);
  assert.deepEqual(r2.res.posted, [["r2", "res88"]]);
  assert.equal(m, 2);
});

test("youtube: quota and channel limits pause the uploader instead of retrying every run", async () => {
  const dir = tmp(); video(dir, "k1");
  const quota = { error: { code: 403, message: "The request cannot be completed because you have exceeded your quota.", errors: [{ reason: "quotaExceeded", domain: "youtube.quota" }] } };
  const yt = youtube({ init: () => new Response(JSON.stringify(quota), { status: 403 }) }), state = {};
  const { res, logs } = await go(dir, yt, { state });
  assert.deepEqual(res.failed, [["k1", "quotaExceeded"]]);
  assert.equal(state.pause, Date.parse("2026-11-23T08:01:00Z") / 1000, "kvota Sakit okean vaxtı ilə gecə yarısı yenilənir (noyabrda UTC-8)");
  assert.match(logs.join("\n"), /kvotası \(100\) dolub/);
  const yt2 = youtube();
  const r2 = await go(dir, yt2, { state, now: NOW + 3600e3 });
  assert.equal(yt2.calls.length, 0, "fasilədə sorğu yoxdur");
  assert.match(r2.logs.join("\n"), /fasilə \(gündəlik yükləmə kvotası\)/);
  const dir3 = tmp(); video(dir3, "k3", { createdAt: "2026-11-23T08:20:00Z" });
  const r3 = await go(dir3, youtube(), { state, now: Date.parse("2026-11-23T08:30:00Z") });
  assert.equal(r3.res.posted.length, 1, "kvota yenilənəndən sonra yüklənir");

  const dir2 = tmp(); video(dir2, "k2");
  const lim = { error: { code: 400, errors: [{ reason: "uploadLimitExceeded" }] } }, st2 = {};
  await go(dir2, youtube({ init: () => new Response(JSON.stringify(lim), { status: 400 }) }), { state: st2 });
  assert.equal(st2.pause, NOW / 1000 + 24 * 3600);
  assert.equal(Y.quotaReset(Date.parse("2026-07-01T12:00:00Z")), Date.parse("2026-07-02T07:01:00Z"), "yayda Sakit okean vaxtı UTC-7");
});

test("youtube: a dead refresh token or a missing scope is reported clearly, without leaking secrets", async () => {
  const dir = tmp(); video(dir, "t1");
  const yt = youtube({ token: () => new Response(JSON.stringify({ error: "invalid_grant", error_description: `Token has been expired or revoked: ${KEYS.YOUTUBE_REFRESH_TOKEN}` }), { status: 400 }) });
  const { res, logs } = await go(dir, yt);
  assert.deepEqual(res.failed, [["token", "invalid_grant"]]);
  assert.match(logs.join("\n"), /Testing.*7 gün.*Token köhnələndə/);
  noSecrets(logs.join("\n"));
  const yt2 = youtube({ scope: "https://www.googleapis.com/auth/youtube.readonly" });
  const r2 = await go(dir, yt2);
  assert.deepEqual(r2.res.failed, [["t1", "scope"]]);
  assert.ok(!yt2.calls.some(c => c.url.startsWith(UPLOAD)));
  // YouTube-un xəta mətni açarı təkrarlasa da jurnala düşmür.
  const echo = { error: { code: 400, message: `bad request for ${KEYS.YOUTUBE_CLIENT_SECRET} with ${ACCESS}`, errors: [{ reason: "invalidTitle" }] } };
  const r3 = await go(dir, youtube({ init: () => new Response(JSON.stringify(echo), { status: 400 }) }));
  assert.deepEqual(r3.res.failed, [["t1", "invalidTitle"]]);
  noSecrets(r3.logs.join("\n"));
  const r4 = await go(dir, youtube({ init: () => new Response(JSON.stringify({ error: { code: 403, errors: [{ reason: "youtubeSignupRequired" }] } }), { status: 401 }) }));
  assert.match(r4.logs.join("\n"), /YouTube kanalı yoxdur/);
});

test("youtube: owner 2026-11-24 — ten times more own videos: 30 a day, 20 minutes apart by default (quota 100, clamp 50)", () => {
  const o = Y.options({});
  assert.equal(o.maxDay, 30);
  assert.equal(o.minGapMin, 20);
});

test("youtube: daily limit and spacing — but the digest and the test video skip the gap", async () => {
  // Mexanika 8/30 rəqəmləri ilə yoxlanır (2026-11-24-dək standart idi); indiki standart aşağıdakı testdədir.
  const go8 = (d, yt, o = {}) => go(d, yt, { ...o, env: { YOUTUBE_MAX_DAY: "8", YOUTUBE_MIN_GAP_MIN: "30", YOUTUBE_ATLA: "-", ...o.env } });
  const sec = NOW / 1000;
  const busy = () => ({ last: sec - 10 * 60, posted: Object.fromEntries(Array.from({ length: 3 }, (_, i) => [`old${i}`, { t: sec - 3600 * (i + 1), v: `v${i}` }])) });
  const dir = tmp(); video(dir, "g1");
  const r1 = await go8(dir, youtube(), { state: busy() });
  assert.deepEqual(r1.res.posted, []);
  assert.match(r1.logs.join("\n"), /son video 10 dəq əvvəl, növbəti 20 dəq sonra/);
  const dir2 = tmp(); video(dir2, "icmal-2026-11-22-seher", { kind: "icmal", title: "Səhər icmalı · 22 noyabr 2026", source: undefined, sourceUrl: undefined,
    items: [{ title: "Birinci xəbər", source: "APA", sourceUrl: "https://apa.az/1" }, { title: "İkinci xəbər", source: "Report", sourceUrl: "https://report.az/2" }] });
  const yt2 = youtube();
  const r2 = await go8(dir2, yt2, { state: busy() });   // icmal standartda YouTube-a getmir (2026-11-29): go8 hamısını açır
  assert.equal(r2.res.posted.length, 1, "icmal ara gözləmir");
  const d = initBody(yt2).snippet.description;
  assert.ok(d.includes("1. Birinci xəbər\n2. İkinci xəbər"), d);
  assert.doesNotMatch(d, /https?:\/\//);
  assert.ok(!/Mənbə:/.test(d), "icmalda mənbə siyahısı yoxdur");
  assert.ok(initBody(yt2).snippet.tags.includes("günün icmalı"));
  const full = { posted: Object.fromEntries(Array.from({ length: 8 }, (_, i) => [`old${i}`, { t: sec - 600 * (i + 1), v: `v${i}` }])) };
  const r3 = await go8(dir2, youtube(), { state: full });
  assert.match(r3.logs.join("\n"), /24 saatda 8 video yükləndi \(hədd 8\)/);
  // Gündəlik hava videosu 8-ə sayılmır (sahib, 2026-11-23: xəbər videosunun həddinə də sayılmır). 2026-11-23-də 7 xəbər + hava
  // həddi doldurdu və 21:48-in xəbəri YouTube-a getmədi. Köhnə qeydin növü yoxdur (adından: «hava-<gün>»), yenisində k: "hava".
  const news7 = Object.fromEntries(Array.from({ length: 7 }, (_, i) => [`old${i}`, { t: sec - 600 * (i + 1), v: `v${i}` }]));
  for (const hava of [{ "hava-2026-11-22": { t: sec - 3600, v: "h1" } }, { "x-hava": { t: sec - 3600, v: "h2", k: "hava" } }]) {
    const d5 = tmp(); video(d5, "g5");
    // Kanalın öz həddi (kanalHeddi, hava da sayılır) bu sınaqda 12-dir: 8 yükləmə Azərbaycanın yer ehtiyatına (hədd − 2; «E») dəyməsin —
    // burada yalnız gündəlik 8-in hava istisnası yoxlanır.
    const r5 = await go8(d5, youtube(), { state: { posted: { ...news7, ...hava }, hedd: 12, heddT: sec } });
    assert.equal(r5.res.posted.length, 1, `hava videosu YouTube həddinə sayılmır: ${r5.logs.join("\n")}`);
  }
  const d6 = tmp(); video(d6, "g6");
  const r6 = await go8(d6, youtube(), { state: { posted: { ...news7, "x-xeber": { t: sec - 3600, v: "n8", k: "xeber" } } } });
  assert.match(r6.logs.join("\n"), /24 saatda 8 video yükləndi \(hədd 8\)/, "8 xəbər — hədd dolub");
  const old = tmp(); video(old, "g2", { createdAt: new Date(NOW - 13 * 3600e3).toISOString() });
  const r4 = await go8(old, youtube());
  assert.match(r4.logs.join("\n"), /12 saatdan köhnədir/);
});

test("youtube: the test video is uploaded private and is never matched by title", async () => {
  const dir = tmp(); video(dir, "sinaq-1", { sinaq: true, kind: "sinaq", title: "8ulduz.az — sınaq videosu", source: undefined, sourceUrl: undefined, createdAt: new Date(NOW - 48 * 3600e3).toISOString() });
  const yt = youtube({ items: () => new Response(JSON.stringify({ items: [{ snippet: { title: "8ulduz.az — sınaq videosu", description: "", resourceId: { videoId: "s0" } } }] }), { status: 200 }) });
  const { res } = await go(dir, yt, { state: { last: NOW / 1000 - 60 } });
  assert.deepEqual(res.posted, [["sinaq-1", "vid123"]]);
  assert.equal(initBody(yt).status.privacyStatus, "private");
  assert.doesNotMatch(initBody(yt).snippet.description, /https?:\/\//);
});

test("youtube: title, description and tags always fit YouTube's limits and carry no < >", () => {
  const long = "Ən uzun başlıq <b>qalın</b> və > işarəsi ilə ".repeat(10);
  const m = { id: NEWS, own: true, title: long, summary: "Çox uzun xülasə ə ş ç ğ ı ö ü. ".repeat(400), source: "APA", category: "dunya", publishedAt: "2026-11-22T09:05:00Z",
    hashtags: Array.from({ length: 60 }, (_, i) => `çox_uzun_heşteq_nömrə_${i}`) };
  const r = Y.resourceOf(m, Y.options({}));
  assert.ok(r.snippet.title.length <= Y.TITLE_MAX && r.snippet.title.length > 50, r.snippet.title);
  assert.ok(!/[<>]/.test(r.snippet.title + r.snippet.description + r.snippet.tags.join(",")));
  assert.ok(Buffer.byteLength(r.snippet.description) <= Y.DESC_MAX, `${Buffer.byteLength(r.snippet.description)} bayt`);
  assert.doesNotMatch(r.snippet.description, /https?:\/\//);
  assert.ok(r.snippet.description.endsWith("#Shorts"));
  assert.ok(tagCost(r.snippet.tags) <= Y.TAGS_MAX, `teqlər ${tagCost(r.snippet.tags)}`);
  assert.ok(r.snippet.tags.every(t => t.length <= 30));
  // Başlıqla əlaqəli xülasə və 10 maddə 5000 baytı keçir. Heşteqlər qalır, keçidlər çıxarılır.
  const ic = Y.resourceOf({ id: "icmal-2026-11-22-axsam", own: true, title: "Axşam icmalı", summary: "Axşam icmalında " + "şəçğıöü ".repeat(300),
    items: Array.from({ length: 10 }, (_, i) => ({ title: `${i} https://apa.az/${i} ` + "ğşçəıöü ".repeat(30) })) }, Y.options({})).snippet.description;
  assert.ok(Buffer.byteLength(ic) <= Y.DESC_MAX && Buffer.byteLength(ic) > 4500, `${Buffer.byteLength(ic)} bayt`);
  assert.match(ic, /Axşam icmalında .*\n\n1\. 0 ğşçəıöü/);
  assert.ok(ic.endsWith("#Shorts") && !/https?:\/\//.test(ic));
  assert.deepEqual(r.snippet.tags.slice(0, 9), ["8ulduz", "8 ulduz", "səkkiz ulduz", "səkkizulduz", "8ulduz.az", "xəbər", "xəbərlər", "son xəbərlər", "Azərbaycan xəbərləri"],
    "«8 ulduz», «səkkiz ulduz», «səkkizulduz» axtarışı da tapsın");
  assert.doesNotMatch(r.snippet.description, /https?:\/\/|abunə olun:/);
  assert.deepEqual(Y.VED, Object.fromEntries(Object.entries(require("../.github/scripts/video-xeber.cjs").ABUNE).map(([k, v]) => [k, v.ved])), "vəd videodakı ilə eynidir");
  // Keçid yalnız saytın özünə: video modulunun verdiyi başqa sayt ünvanı işlədilmir.
  assert.equal(Y.linkOf({ id: "abc", kind: "hava", url: "https://evil.example/x" }), "https://8ulduz.az/");
  assert.equal(Y.linkOf({ id: "abc", kind: "valyuta", url: "https://8ulduz.az/bolme/iqtisadiyyat/" }), "https://8ulduz.az/bolme/iqtisadiyyat/");
  assert.equal(Y.linkOf({ id: NEWS }), `https://www.8ulduz.az/${NEWS}`);
  assert.equal(Y.options({ YOUTUBE_MAX_S: "180" }).maxS, 60, "60 saniyədən uzun Shorts olmur");
  assert.equal(Y.options({ YOUTUBE_MAX_DAY: "500" }).maxDay, 50, "gündəlik kvota 100-dür");
  assert.equal(Y.options({ YOUTUBE_PRIVACY: "hamıya" }).privacy, "public");
});

test("youtube: MP4 reader finds duration and the video track's size, ignoring the audio track", () => {
  assert.deepEqual(Y.mp4Info(mp4({ w: 1080, h: 1920, dur: 42.5 })), { duration: 42.5, width: 1080, height: 1920 });
  assert.deepEqual(Y.mp4Info(mp4({ w: 1920, h: 1080, dur: 10, turned: true })), { duration: 10, width: 1080, height: 1920 });
  assert.deepEqual(Y.mp4Info(Buffer.from("xxxxxxxxxxxxxxxxxxxxxxxx")), { duration: 0, width: 0, height: 0 });
  const broken = mp4(); broken.writeUInt32BE(0xffffff, 32);   // moov ölçüsü pozulub: xəta atmır, sadəcə oxunmur
  assert.equal(Y.mp4Info(broken).width, 0);
});

test("youtube: the check command names the channel and needs no upload quota", async () => {
  const yt = youtube(), logs = [];
  const ch = await Y.check({ env: KEYS, fetch: yt.fetch, log: s => logs.push(s) });
  assert.equal(ch.title, "8ulduz.az");
  assert.ok(!yt.calls.some(c => c.url.startsWith(UPLOAD)));
  assert.match(logs.join("\n"), /kanal — 8ulduz\.az \(https:\/\/www\.youtube\.com\/channel\/UC8ulduz\)/);
  noSecrets(logs.join("\n"));
  await assert.rejects(Y.check({ env: {}, fetch: yt.fetch, log: () => {} }), /açar yoxdur/);
  await assert.rejects(Y.check({ env: KEYS, fetch: youtube({ channels: () => new Response(JSON.stringify({ items: [] }), { status: 200 }) }).fetch, log: () => {} }), /kanalı yoxdur/);
});

test("youtube: the workflow only reads the repo, uploads only from main and never touches X videos", () => {
  const yml = fs.readFileSync(path.join(root, ".github/workflows/youtube.yml"), "utf8").replace(/\r\n/g, "\n");
  assert.match(yml, /permissions:\n  contents: read\n/);
  assert.ok(!/contents: write|git push/.test(yml));
  assert.match(yml, /post:\n    if: github\.event_name != 'pull_request' && github\.ref == 'refs\/heads\/main'/);
  for (const k of ["YOUTUBE_CLIENT_ID", "YOUTUBE_CLIENT_SECRET", "YOUTUBE_REFRESH_TOKEN"]) assert.ok(yml.includes(`${k}: \${{ secrets.${k} }}`), k);
  assert.ok(!/reels|oz_x|twimg/.test(yml.replace(/^\s*#.*$/gm, "").replace(/data\/reels\.json/g, "")), "iş axını X videolarını yükləmir");
  const js = fs.readFileSync(path.join(root, ".github/scripts/youtube.cjs"), "utf8");
  assert.ok(!/console\.log\([^)]*(SECRET|REFRESH)/.test(js), "açar jurnala yazılmır");
});

test("youtube: hooked to the video module — main only, real posting runs only, checked video only, YouTube secrets only", () => {
  const wf = fs.readFileSync(path.join(root, ".github/workflows/sosial-video.yml"), "utf8").replace(/\r\n/g, "\n");
  const job = wf.slice(wf.indexOf("\n  youtube:"));
  assert.ok(wf.includes("\n  youtube:") && job.length > 20, "sosial-video.yml-də youtube işi var");
  assert.match(job, /needs: video\n/);
  assert.match(job, /if: \$\{\{ !cancelled\(\) && github\.ref == 'refs\/heads\/main' && needs\.video\.outputs\.paylas == '1' && needs\.video\.outputs\.yoxlandi == '1' && needs\.video\.outputs\.blok != '1' && \(github\.event_name != 'workflow_dispatch' \|\| inputs\.platformalar == '' \|\| inputs\.platformalar == 'hamisi' \|\| contains\(inputs\.platformalar, '[a-z]+'\)\) \}\}/);
  // Paylaşım nəzarətçisinin bloku (2026-12-02, paylasim-nezaret.yml): bloklanan video bura da getmir.
  assert.match(fs.readFileSync(path.join(__dirname, "..", ".github", "workflows", "sosial-video.yml"), "utf8"), /blok: \$\{\{ steps\.paylas\.outputs\.blok \}\}/);
  assert.match(job, /uses: \.\/\.github\/workflows\/youtube\.yml\n\s+with:\n\s+artifact: video-xeber\n/);
  assert.ok(!/secrets: inherit|FB_PAGE_TOKEN|TIKTOK_/.test(job), "Facebook və TikTok açarı YouTube işinə getmir");
  assert.deepEqual([...job.matchAll(/(YOUTUBE_\w+): \$\{\{ secrets\.(YOUTUBE_\w+) \}\}/g)].map(m => m[1] === m[2] && m[1]), ["YOUTUBE_CLIENT_ID", "YOUTUBE_CLIENT_SECRET", "YOUTUBE_REFRESH_TOKEN"]);
  // Seçim YouTube açarı ilə də işləyir (Facebook və TikTok şərtləri olduğu kimi qalır).
  const acar = (wf.match(/VIDEO_ACAR: (.*)/) || [])[1] || "";
  assert.ok(acar.includes("secrets.FB_PAGE_TOKEN != ''") && acar.includes("(secrets.TIKTOK_CLIENT_KEY != '' && secrets.TIKTOK_CLIENT_SECRET != '')"), acar);
  assert.ok(acar.includes("(secrets.YOUTUBE_CLIENT_ID != '' && secrets.YOUTUBE_CLIENT_SECRET != '' && secrets.YOUTUBE_REFRESH_TOKEN != '')"), acar);
  const yt = fs.readFileSync(path.join(root, ".github/workflows/youtube.yml"), "utf8").replace(/\r\n/g, "\n");
  const call = yt.slice(yt.indexOf("workflow_call:"), yt.indexOf("workflow_dispatch:"));
  for (const s of ["YOUTUBE_CLIENT_ID", "YOUTUBE_CLIENT_SECRET", "YOUTUBE_REFRESH_TOKEN"]) assert.match(call, new RegExp(`${s}:\\n\\s+required: false`), `${s} workflow_call-da elan olunub`);
  // Video modulu 90 s-dək hazırlayır (sahib, 2026-12-06); YouTube-un öz qoruyucusu sahibdən olmayan 60 s-dən uzun Shorts-u ötürür
  // (Content ID qaydası — kəsilmir, yüklənmir).
  assert.ok(require("../.github/scripts/video-xeber.cjs").MAX_S <= 180);   // 3 dəqiqə qaydası — YouTube sahib həddi 180 s, qalanı 60 s
  assert.match(fs.readFileSync(path.join(root, ".github/scripts/youtube.cjs"), "utf8"), /maxS: Math\.max\(1, Math\.min\(num\(env\.YOUTUBE_MAX_S, 60\), 60\)\)/);
});

test("youtube: the video module's artifact goes up with the matching explanation and no share link", async () => {
  const dir = tmp(), id = "9fa597ae98cb32a9";
  fs.writeFileSync(path.join(dir, "video.mp4"), mp4({ dur: 27.4, salt: id }));
  // video-xeber.cjs-in yazdığı video.json: xəbərin sahələri + texniki sahələr (createdAt yoxdur, publishedAt var).
  fs.writeFileSync(path.join(dir, "video.json"), JSON.stringify({ id, own: true, title: "Bakıda yeni park açıldı", summary: "", text: "Parkda 500 ağac əkilib. Giriş pulsuzdur.",
    source: "APA", sourceUrl: "https://apa.az/xeber/park", category: "gundem", lang: "az", publishedAt: new Date(NOW - 90 * 60e3).toISOString(),
    duration: 27.4, width: 1080, height: 1920, bytes: 1500000, cover_s: 1.5, kadrlar: [1.5, 6, 20], voice: true, parts: 4 }));
  fs.writeFileSync(path.join(dir, "xeber.json"), JSON.stringify({ id, title: "Bakıda yeni park açıldı" }));   // cütü yoxdur: oxunmur
  const videos = Y.readVideos(dir);
  assert.equal(videos.length, 1);
  const yt = youtube(), logs = [];
  const res = await Y.run({ videos, env: KEYS, now: NOW, fetch: yt.fetch, state: {}, log: s => logs.push(s), policy: a => loadApp(root).policyViolation(a) });
  assert.deepEqual(res.posted, [[id, "vid123"]], logs.join("\n"));
  const d = initBody(yt).snippet.description;
  assert.ok(d.startsWith("Bakıda yeni park açıldı\n\nParkda 500 ağac əkilib. Giriş pulsuzdur."), d);
  assert.doesNotMatch(d, /https?:\/\//);
});

test("YouTube izahında dörd hərfli sözün yerlik halı tanınır, yad xəbər və ümumi söz uyğun sayılmır", () => {
  const title = "Bakıda yeni park açıldı";
  const desc = text => Y.descriptionOf({ title, text });
  assert.match(desc("Parkda uşaqlar üçün oyun meydançası qurulub."), /Parkda uşaqlar/);
  for (const text of ["Gəncədə yeni parkda ağaclar əkildi.", "Parkinq pulsuzdur.", "Yeni körpü istifadəyə verildi.", "Məktəblərdə dərslər başlayır."])
    assert.equal(desc(text), desc(""), text);
});

test("YouTube mətnində iri heşteq və çoxbaytlı işarələr də 5000 bayt həddini aşmır", () => {
  const meta = { title:"Bakıda məktəb açıldı https://apa.az/xeber", text:"Məktəbdə " + "5 > 3 hər yerdə. ".repeat(500), hashtags:["a".repeat(5100), "təhsil"] };
  const d = Y.descriptionOf(meta);
  assert.equal(Y.titleOf(meta), "Bakıda məktəb açıldı");
  assert.match(d, /Məktəbdə 5 › 3/);
  assert.match(d, /#təhsil #8ulduz #xəbərlər #Shorts$/);
  assert.doesNotMatch(d, /https?:\/\/|www\.|[<>]/);
  assert.ok(Buffer.byteLength(d) <= Y.DESC_MAX && Buffer.byteLength(d) > 4500);
});

// youtube.yml «sinaq-video» işi: ffmpeg ilə hazırlanmış əsl 9:16 video oxunur və saxta YouTube-a tam göndərilir.
test("youtube: a real ffmpeg video passes the Shorts checks and is sent whole", { skip: !process.env.YOUTUBE_TEST_DIR && "YOUTUBE_TEST_DIR yoxdur (yalnız youtube.yml-də)" }, async () => {
  const dir = process.env.YOUTUBE_TEST_DIR, videos = Y.readVideos(dir);
  assert.equal(videos.length, 1);
  const buf = fs.readFileSync(videos[0].file), info = Y.mp4Info(buf);
  assert.equal(info.width, 1080);
  assert.equal(info.height, 1920);
  assert.ok(info.duration > 5.5 && info.duration < 6.5, `müddət ${info.duration}`);
  assert.equal(Y.foreignReason(videos[0].meta, buf), "");
  const yt = youtube(), logs = [];
  const res = await Y.run({ videos, env: KEYS, now: Date.now(), fetch: yt.fetch, state: {}, log: s => logs.push(s) });
  assert.equal(res.posted.length, 1, logs.join("\n"));
  assert.equal(yt.calls.find(c => c.url === SESSION).body.length, buf.length);
  assert.equal(initBody(yt).status.privacyStatus, "private");
});

// YouTube əsas video mühərriki (sahib, 2026-11-29): zəif ümumi fakt növləri YouTube-a getmir, yerli hadisə/hava/idman öndədir.
// 2026-11-30 (sahib: «YouTube video getmir»; hesab qərarı bütün növlərə): dünya, X və dünya bölməsinin xəbəri gedir.
test("youtube: weak kinds (maraqli, valyuta, bazar, icmal) are skipped, YOUTUBE_ATLA reopens them; world and X go since 2026-11-30", async () => {
  const weak = [{ kind: "maraqli", id: "maraqli-a" }, { kind: "valyuta" }, { kind: "bazar" }, { kind: "icmal" }];
  for (const [i, meta] of [{ kind: "dunya", url: "https://8ulduz.az/bolme/dunya/" }, { kind: "x", url: "https://8ulduz.az/#/videolent", source: "X", sourceUrl: "https://x.com/a/status/1" }, { category: "dunya" }].entries()) {
    const dir = tmp(); video(dir, `o${i}`, { source: undefined, sourceUrl: undefined, ...meta });
    const { res, logs } = await go(dir, youtube());
    assert.equal(res.posted.length, 1, `o${i} (${meta.kind || meta.category}) gedir — ${logs.join(" | ")}`);
  }
  for (const [i, meta] of weak.entries()) {
    const dir = tmp(); video(dir, `w${i}`, { source: undefined, sourceUrl: undefined, ...meta });
    const yt = youtube();
    const { res, logs } = await go(dir, yt);
    assert.equal(yt.calls.length, 0, `w${i} (${meta.kind || meta.category}): heç bir sorğu getmir`);
    assert.deepEqual(res.failed, [], "ötürmə xəta deyil — iş yaşıl qalır");
    assert.match(logs.join("\n"), /növü YouTube-a getmir .*YOUTUBE_ATLA/);
    const open = await go(dir, youtube(), { env: { YOUTUBE_ATLA: "-" } });
    assert.equal(open.res.posted.length, 1, `w${i}: YOUTUBE_ATLA=- ilə gedir — ${open.logs.join(" | ")}`);
  }
  // Öz siyahı: yalnız göstərilən növ bağlanır.
  const dir = tmp(); video(dir, "h1", { kind: "hava", source: undefined, sourceUrl: undefined });
  assert.equal((await go(dir, youtube(), { env: { YOUTUBE_ATLA: "hava" } })).res.posted.length, 0);
  assert.equal((await go(dir, youtube(), { env: { YOUTUBE_ATLA: "maraqli" } })).res.posted.length, 1);
  for (const [meta, ok] of [[{ kind: "hava" }, 1], [{ category: "idman" }, 1], [{ category: "bolgeler" }, 1], [{ category: "cemiyyet" }, 1], [{ category: "gundem" }, 1],
    [{ kind: "sinaq", sinaq: true }, 1], [{ kind: "maraqli" }, 0], [{ category: "dunya" }, 1], [{ kind: "x" }, 1], [{ kind: "icmal" }, 0]])
    assert.equal(Y.atlaReason(meta, Y.options({})) === "", ok === 1, JSON.stringify(meta));
});

test("youtube: local stories go first when a cycle has several files", async () => {
  const dir = tmp();
  video(dir, "s1", { category: "siyaset", createdAt: new Date(NOW - 5 * 60e3).toISOString() });
  video(dir, "l1", { category: "bolgeler", createdAt: new Date(NOW - 50 * 60e3).toISOString() });
  const { res } = await go(dir, youtube());
  assert.deepEqual(res.posted.map(p => p[0]), ["l1"], "daha köhnə olsa da yerli hadisə öndədir");
});

test("youtube: the description has no link", () => {
  for (const m of [{ id: NEWS, title: "Bakıda tıxac var", summary: "Uzun xülasə.", publishedAt: "2026-11-22T11:20:00Z", source: "APA" },
    { id: "hava-2026-11-29", kind: "hava", title: "Hava proqnozu", summary: "Buludlu." }, { id: "x1", kind: "x", title: "Video", url: "https://8ulduz.az/#/videolent" }]) {
    assert.doesNotMatch(Y.descriptionOf(m), /https?:\/\//);
  }
});

test("youtube: after upload a short Azerbaijani comment with the 8ulduz.az link is posted when the token allows it", async () => {
  const FORCE = `${SCOPES} https://www.googleapis.com/auth/youtube.force-ssl`;
  const dir = tmp(); video(dir, NEWS, { publishedAt: "2026-11-22T11:20:00Z" });
  const yt = youtube({ scope: FORCE }), state = {};
  const { res, logs } = await go(dir, yt, { state });
  assert.deepEqual(res.posted, [[NEWS, "vid123"]]);
  const c = yt.calls.find(x => x.url.startsWith(API + "commentThreads?"));
  assert.ok(c, "şərh sorğusu getdi");
  assert.equal(c.headers.authorization, `Bearer ${ACCESS}`);
  const body = JSON.parse(c.body);
  assert.equal(body.snippet.videoId, "vid123");
  const text = body.snippet.topLevelComment.snippet.textOriginal;
  assert.ok(text.includes(`https://www.8ulduz.az/${NEWS}?h=26112211`) && text.includes("8ulduz.az"), text);
  assert.ok(!/[<>]/.test(text));
  assert.match(logs.join("\n"), /şərh yazıldı \(cmt1\).*pin YouTube Studio-da/);
  assert.equal(state.posted[NEWS].c, 1);
  noSecrets(logs.join("\n") + JSON.stringify(state));

  // İcazə yoxdursa (indiki token: upload + readonly) şərh sorğusu getmir, səbəb jurnaldadır, video yüklənmiş qalır.
  const dir2 = tmp(); video(dir2, "n2");
  const yt2 = youtube();
  const r2 = await go(dir2, yt2);
  assert.equal(r2.res.posted.length, 1);
  assert.ok(!yt2.calls.some(x => x.url.includes("commentThreads")));
  assert.match(r2.logs.join("\n"), /şərh yazılmadı — tokendə youtube\.force-ssl icazəsi yoxdur/);
  assert.deepEqual(r2.res.failed, []);

  // YouTube rədd edərsə (403) iş yaşıl qalır, səbəb yazılır.
  const dir3 = tmp(); video(dir3, "n3");
  const yt3 = youtube({ scope: FORCE, comment: () => new Response(JSON.stringify({ error: { errors: [{ reason: "insufficientPermissions" }], message: "no" } }), { status: 403 }) });
  const r3 = await go(dir3, yt3);
  assert.equal(r3.res.posted.length, 1);
  assert.deepEqual(r3.res.failed, []);
  assert.match(r3.logs.join("\n"), /şərh yazılmadı \(insufficientPermissions: no\) — tokendə youtube\.force-ssl/);

  // YOUTUBE_SERH=0 — şərh yoxdur; sınaq videosuna şərh yazılmır.
  const dir4 = tmp(); video(dir4, "n4");
  const yt4 = youtube({ scope: FORCE });
  await go(dir4, yt4, { env: { YOUTUBE_SERH: "0" } });
  assert.ok(!yt4.calls.some(x => x.url.includes("commentThreads")));
});

test("youtube: hesabat — views by kind from the channel's videos", async () => {
  const items = [
    { id: "a", snippet: { title: "Hava proqnozu, 29 noyabr", tags: ["8ulduz", "hava proqnozu", "Bakı hava"] }, statistics: { viewCount: "300" } },
    { id: "b", snippet: { title: "Qəza", tags: ["bölgə xəbərləri"] }, statistics: { viewCount: "100" } },
    { id: "c", snippet: { title: "Delfin", tags: ["maraqlı faktlar", "bilirdinizmi"] }, statistics: { viewCount: "10" } },
    { id: "d", snippet: { title: "Kiyev", tags: ["dünya xəbərləri"] }, statistics: { viewCount: "4" } },
  ];
  const yt = youtube({ items: () => new Response(JSON.stringify({ items: items.map(x => ({ contentDetails: { videoId: x.id } })) }), { status: 200 }),
    videos: () => new Response(JSON.stringify({ items }), { status: 200 }) });
  const logs = [];
  const out = await Y.report({ env: KEYS, fetch: yt.fetch, log: s => logs.push(s), n: 100 });
  assert.deepEqual(out.map(v => v.kind), ["hava", "xeber:bolgeler", "maraqli", "xeber:dunya"]);
  assert.match(logs.join("\n"), /\| hava \| 1 \| 300 \| 300 \|/);
  assert.match(logs.join("\n"), /\| \*\*hamısı\*\* \| 4 \| 104 \| 55 \|/);
  noSecrets(logs.join("\n"));
});

// Qırmızı xətt 2 + sahib 2026-11-26 («Bəli, hamısına»): dünya və X videosu xarici mənbə qaydası ilə yoxlanır. Əvvəl policyReason kind-i
// ötürmürdü və main()-in qaydası hər dünya/X videosunu «mənbə qaydası» ilə rədd edirdi (jurnal 27–28.11: TGRT Haber, Sabah, MLS (X)…).
test("youtube: the real site policy (main's policyOf) lets world and X videos through, refuses Azerbaijan from a foreign source and kanal videos", () => {
  const { loadApp } = require("../.github/scripts/topics.cjs");
  const P = Y.policyOf(loadApp(path.resolve(__dirname, "..")));
  const d = { kind: "dunya", title: "Gaziantepdə iki avtomobil toqquşub", summary: "Qəza anı kameraya düşüb", source: "TGRT Haber", sourceUrl: "https://www.tgrthaber.com/gundem/x-123", category: "dunya", lang: "az" };
  const x = { kind: "x", title: "Heinz ketçup şüşəsinin etiketini dəyişib", source: "Massimo (Rainmaker1973) (X)", sourceUrl: "https://x.com/Rainmaker1973/status/1", category: "dunya" };
  assert.equal(Y.policyReason(d, P), "");
  assert.equal(Y.policyReason(x, P), "");
  assert.match(Y.policyReason({ ...d, title: "Azərbaycan prezidenti İlham Əliyev Ankarada" }, P), /mənbə qaydası/);
  assert.match(Y.policyReason({ ...d, kind: undefined }, P), /mənbə qaydası/, "növsüz xəbər lentin qaydası ilə");
  assert.match(Y.policyReason({ kind: "kanal", title: "Batumidə azarkeşlər", source: "Oxu.az (Telegram)", sourceUrl: "https://t.me/oxuaze/201981" }, P), /mənbə qaydası/);
  // 2026-11-30: kanal videosu saytın öz ünvanı (sayt) ilə yoxlanır — seçimdəki (video-kanal.cjs) sətir. 30.11-də 7 video «mənbə qaydası
  // (Qafqazinfo)» ilə düşmüşdü. Qayda yumşalmır: saytın adı ilə ünvanı uyğun gəlməsə, müxalifət saytıdırsa yenə düşür.
  const kanal = { kind: "kanal", title: "Qaraheybət faciəsindən 5 il ötür", source: "Qafqazinfo", sourceUrl: "https://t.me/qafqazinfo/1", sayt: "https://qafqazinfo.az/" };
  assert.equal(Y.policyReason(kanal, P), "");
  assert.match(Y.policyReason({ ...kanal, sayt: "https://meydan.tv/" }, P), /mənbə qaydası/);
  assert.match(Y.policyReason({ ...kanal, source: "Meydan TV", sayt: "https://www.meydan.tv/" }, P), /mənbə qaydası/);
  assert.match(Y.policyReason({ ...kanal, sayt: "https://qafqazinfo.az/xeber/1" }, P), /mənbə qaydası/, "yalnız saytın kök ünvanı");
  assert.equal(Y.foreignReason({ ...kanal, own: true, sourceUrl: "https://www.instagram.com/reel/abc/" }, Buffer.alloc(0)).includes("sosial şəbəkədəndir"), false);
  assert.match(fs.readFileSync(path.join(__dirname, "..", ".github/scripts/youtube.cjs"), "utf8"), /policy: policyOf\(app\)/);
});

// 2026-11-30 (sahib: «YouTube video getmir»; ölçü 04:00–14:40 UTC: 5 yükləmə, 30 ötürmə). Hesab qərarı («getsin xəbərdarlıq gəlsə
// dayandırarıq») bütün növlərə: kanal videosu, köhnə paylaşımdan hazırlanan hesab videosu da gedir; kanalın öz həddi (~10/24 saat)
// içində sıra qaynar → Azərbaycan → dünya/X/hesab.
test("youtube: kanal and hesab videos go — the source post's own date is not the video's age", async () => {
  const dir = tmp(); video(dir, "hs1", { kind: "hesab", source: "@baku.es", sourceUrl: "https://www.instagram.com/reel/abc/", createdAt: undefined,
    publishedAt: new Date(NOW - 3 * 86400e3).toISOString(), category: "" });
  const r = await go(dir, youtube());
  assert.equal(r.res.posted.length, 1, r.logs.join("\n"));
  const dir2 = tmp(); video(dir2, "kn1", { kind: "kanal", source: "Qafqazinfo", sourceUrl: "https://www.instagram.com/reel/xyz/", sayt: "https://qafqazinfo.az/", createdAt: undefined,
    publishedAt: new Date(NOW - 20 * 3600e3).toISOString(), category: "" });
  const app = loadApp(root);
  const r2 = await go(dir2, youtube(), { policy: Y.policyOf(app) });
  assert.equal(r2.res.posted.length, 1, r2.logs.join("\n"));
  // Xəbərin öz vaxtı yenə sayılır: 13 saatlıq xəbər getmir.
  const dir3 = tmp(); video(dir3, "old1", { createdAt: undefined, publishedAt: new Date(NOW - 13 * 3600e3).toISOString() });
  assert.match((await go(dir3, youtube())).logs.join("\n"), /12 saatdan köhnədir/);
});

test("youtube: inside the channel's own 24 h limit — hot first, then Azerbaijan at a steady rhythm, then world/X/hesab", () => {
  const sec = NOW / 1000;
  const st = (n, lastMin = 200) => ({ last: sec - lastMin * 60, posted: Object.fromEntries(Array.from({ length: n }, (_, i) => [`p${i}`, { t: sec - 3600 * (i + 1), v: `v${i}`, k: "xeber" }])) });
  const V = m => ({ m, prio: 0, pille: Y.pilleOf(m) });
  assert.equal(Y.pilleOf({ qaynar: 1, category: "dunya" }), 0);
  assert.equal(Y.pilleOf({ category: "gundem" }), 1);
  assert.equal(Y.pilleOf({ kind: "kanal" }), 1);
  assert.equal(Y.pilleOf({ kind: "hava" }), 1);
  for (const m of [{ kind: "x" }, { kind: "dunya" }, { kind: "hesab" }, { category: "dunya" }]) assert.equal(Y.pilleOf(m), 2, JSON.stringify(m));
  // Hədd 10 (koordinator, 2026-12-06, «E»: sahib → AZ → qalanı): qaynar 10-a, sahib 9-a, Azərbaycan 8-ə, dünya/X/hesab 6-ya qədər.
  assert.equal(Y.novbeReason(V({ category: "gundem" }), st(7), sec), "");
  assert.match(Y.novbeReason(V({ category: "gundem" }), st(8), sec), /qalan yer qaynar hadisəyə və sahibin videosuna saxlanır/);
  assert.equal(Y.novbeReason(V({ kind: "x", sahib: 1 }), st(8), sec), "", "sahibin videosu (dünya/X olsa da) Azərbaycan pilləsindədir, 9-cu yer onundur");
  assert.match(Y.novbeReason(V({ kind: "x", sahib: 1 }), st(9), sec), /— qalan yer qaynar hadisəyə saxlanır/);
  assert.equal(Y.novbeReason(V({ qaynar: 1 }), st(9, 1), sec), "", "qaynar ara gözləmir");
  assert.match(Y.novbeReason(V({ qaynar: 1 }), st(10), sec), /həddi \(10\/10\)/);
  assert.equal(Y.novbeReason(V({ kind: "x" }), st(5), sec), "");
  assert.match(Y.novbeReason(V({ kind: "x" }), st(6), sec), /qaynar hadisəyə, sahibin videosuna və Azərbaycan hadisəsinə/);
  // Ritm: 16 saat / 10 = 96 dəq (Azərbaycan), 144 dəq (dünya/X/hesab).
  assert.match(Y.novbeReason(V({ category: "gundem" }), st(2, 60), sec), /son video 60 dəq əvvəl, ritm 96 dəq/);
  assert.equal(Y.novbeReason(V({ category: "gundem" }), st(2, 100), sec), "");
  assert.match(Y.novbeReason(V({ kind: "hesab" }), st(2, 100), sec), /ritm 144 dəq/);
  // Hədd öyrənilir; 3 gün dəyməsə bir artır; Variables əl ilə.
  assert.equal(Y.kanalHeddi({ hedd: 11, heddT: sec - 86400 }, sec), 11);
  assert.equal(Y.kanalHeddi({ hedd: 11, heddT: sec - 4 * 86400 }, sec), 12);
  assert.equal(Y.kanalHeddi({}, sec, { YOUTUBE_KANAL_HEDD: "15" }), 15);
  // Hava videosu da sayılır (YouTube hər yükləməni sayır), kanalda tapılan təkrar (d: 1) sayılmır.
  assert.equal(Y.kanalYuklemeleri({ posted: { a: { t: sec - 60, v: "x", k: "hava" }, b: { t: sec - 60, v: "y", d: 1 }, "h:1": { t: sec - 60 } } }, sec).length, 1);
});

test("youtube: uploadLimitExceeded learns the channel limit and pauses only until the oldest upload leaves the 24 h window", async () => {
  const sec = NOW / 1000, dir = tmp(); video(dir, "lim1");
  const state = { posted: Object.fromEntries(Array.from({ length: 11 }, (_, i) => [`p${i}`, { t: sec - 3600 * (22 - 2 * i), v: `v${i}` }])) };
  const lim = { error: { code: 400, errors: [{ reason: "uploadLimitExceeded" }] } };
  const r = await go(dir, youtube({ init: () => new Response(JSON.stringify(lim), { status: 400 }) }), { state, env: { YOUTUBE_KANAL_HEDD: "20" } });
  assert.equal(state.hedd, 11);
  assert.equal(state.pause, sec - 22 * 3600 + 24 * 3600 + 5 * 60, "ən köhnə yükləmə 22 saat əvvəl idi — 2 saat 5 dəq fasilə");
  assert.match(r.logs.join("\n"), /24 saatda 11 yükləmə — hədd 11 sayılır\) — 125 dəq fasilə/);
});

test("youtube: itkin ID dayandırmır, növbəti cavabda həqiqi rədd yoxlanır", async () => {
  const v = "SaHiBvIdEo1", state = { posted: { a:{t: NOW/1000-3600,v,k:"x",sh:1} } };
  const yoxla = items => Y.hesabDurum({ state, now:NOW, access:"t", env:{}, f:async()=>({status:200,json:async()=>({items})}) });
  assert.equal(await yoxla([]),null);
  assert.equal(state.posted.a.v,v);
  assert.match((await yoxla([{id:v,status:{uploadStatus:"rejected",rejectionReason:"copyright"}}])).sahib.sebeb,/copyright/);
});

test("youtube: bərpa uğursuz cavabda açmır, yalnız təsdiqsiz köhnə dayanmanı götürür",async()=>{
  const sebeb = "video YouTube-da tapılmadı (silinib)";
  const state = {dur:{sahib:{v:"SaHiBvIdEo1",sebeb},dunya:{v:"SaHiBvIdEo2",sebeb},x:{v:"SaHiBvIdEo3",sebeb:"copyright"}},posted:{a:{v:"SaHiBvIdEo1"}}};
  const check = data=>Y.berpa({state,access:"t",log:()=>{},f:async()=>({status:200,json:async()=>data})});
  await assert.rejects(check({}));
  assert.equal(Object.keys(state.dur).length,3);
  await check({items:[{id:"SaHiBvIdEo2",status:{uploadStatus:"deleted"}}]});
  assert.deepEqual(Object.keys(state.dur),["dunya","x"]);
  assert.match(state.dur.dunya.sebeb,/deleted/);
  assert.equal(state.posted.a.v,"SaHiBvIdEo1");
});

test("youtube: Bakı planı boş yerləri buraxır, 24 saatın həddi qalır",()=>{
  const sec = Date.parse("2026-12-12T19:15:00Z")/1000, env={GUNLUK_PLAN:"1"};
  const st = n=>({posted:Object.fromEntries(Array.from({length:n},(_,i)=>[i,{t:sec-3600-i*1800,v:"uploaded"}])),last:sec-3600});
  assert.equal(Y.novbeReason({pille:2,m:{kind:"x"}},st(9),sec,env),"");
  assert.equal(Y.kanalHeddi({},sec,env),15);
  assert.equal(Y.kanalHeddi({hedd:10,heddT:sec-3600},sec,env),10);
  assert.equal(Y.kanalHeddi({hedd:10,heddT:sec-86400},sec,env),15);
  assert.equal(Y.novbeReason({pille:0,m:{qaynar:true}},st(14),sec,env),"");
  assert.match(Y.novbeReason({pille:0,m:{qaynar:true}},st(15),sec,env),/24 saat/);
  const morning = Date.parse("2026-12-12T04:30:00Z")/1000;
  assert.match(Y.novbeReason({pille:1,m:{}},{posted:{a:{t:morning-1500,v:"1"}}},morning,env),/34 dəq/);
});

test("youtube: a platform signal stops only that kind or source; our own news without source footage keeps going", async () => {
  const sec = NOW / 1000;
  assert.equal(Y.durKey("x", "Massimo (X)"), "x");
  assert.equal(Y.durKey("kanal", "Qafqazinfo"), "kanal:Qafqazinfo");
  assert.equal(Y.durKey("xeber", "APA"), "menbe:APA");
  assert.equal(Y.durKey("hava", ""), "");
  assert.equal(Y.durKeyOf({ category: "dunya", source: "BBC" }), "dunya");
  const state = { posted: { a: { t: sec - 3600, v: "KaNaLvIdEo1", k: "kanal", s: "Qafqazinfo" }, b: { t: sec - 3600, v: "XvIdEoXvIdE", k: "x", s: "Massimo (X)" } } };
  const f = async () => ({ status: 200, json: async () => ({ items: [{ id: "KaNaLvIdEo1", status: { uploadStatus: "deleted" } }, { id: "XvIdEoXvIdE", status: { uploadStatus: "processed" } }] }) });
  const dur = await Y.hesabDurum({ state, access: "t", f, now: NOW, env: {} });
  assert.deepEqual(Object.keys(dur), ["kanal:Qafqazinfo"]);
  assert.match(Y.hesabReason({ kind: "kanal", source: "Qafqazinfo" }, {}, dur), /«kanal:Qafqazinfo» YouTube-da dayandırılıb/);
  assert.equal(Y.hesabReason({ kind: "kanal", source: "APA" }, {}, dur), "", "başqa saytın kanal videosu gedir");
  assert.equal(Y.hesabReason({ kind: "x" }, {}, dur), "");
  // Dayanmış mənbənin videosu növbəyə düşmür, sorğu getmir.
  const dir = tmp(); video(dir, "kn2", { kind: "kanal", source: "Qafqazinfo", sourceUrl: "https://t.me/qafqazinfo/2", sayt: "https://qafqazinfo.az/" });
  const yt = youtube();
  const r = await go(dir, yt, { state: { dur } });
  assert.equal(yt.calls.length, 0);
  assert.match(r.logs.join("\n"), /dayandırılıb.*YOUTUBE_ACIQ=/);
});

// 2026-12-01 (iş 46590117336, @misteralexandross): video-xeber.cjs storyFields hesab videosunun növünü video.json-a yazmırdı — yükləyici
// onu adi xəbər sayıb mənbədəki paylaşımın vaxtı (29.11) ilə «12 saatdan köhnədir» deyirdi. Montajın yazdığı sahələrlə uçdan-uca.
test("youtube: a hesab video as the montage writes it (storyFields) keeps its kind and is not refused for the source post's age", async () => {
  const V = require("../.github/scripts/video-xeber.cjs");
  const x = { id: "4b1f00c2a9e3d6f7", tur: "hesab", kind: "hesab", title: "Usta taxtadan əl işi hazırlayır", summary: "", text: "Usta ağac üzərində naxışlar oyur.",
    category: "", source: "@handwork (Instagram)", sourceUrl: "https://www.instagram.com/reel/DgVMFLzTRpK/", publishedAt: "2026-11-29T15:55:30.000Z" };
  const meta = V.storyFields(x);
  assert.equal(meta.kind, "hesab");
  assert.equal(Y.kindOf(meta), "hesab");
  const dir = tmp(); video(dir, x.id, { ...meta, createdAt: undefined });
  const now = Date.parse("2026-12-01T06:45:00Z");
  const r = await go(dir, youtube(), { now, policy: Y.policyOf(loadApp(root)) });
  assert.ok(!/köhnədir/.test(r.logs.join("\n")), r.logs.join("\n"));
  assert.equal(r.res.posted.length, 1, r.logs.join("\n"));
  // Xəbər növündə təzəlik qaydası qalır.
  const d2 = tmp(); video(d2, "1234567890abcdef", { ...V.storyFields({ ...x, id: "1234567890abcdef", tur: "xeber", kind: undefined, source: "APA", sourceUrl: "https://apa.az/1" }), createdAt: undefined });
  assert.match((await go(d2, youtube(), { now })).logs.join("\n"), /12 saatdan köhnədir/);
});

// Koordinator, 2026-12-01 (sahibin 29.11 qərarı: «getsin, xəbərdarlıq gəlsə dayandırarıq»): sahibin seçimi 60 s-dən uzun da YouTube-a gedir
// (Shorts 3 dəqiqəyədək); bloku (Content ID) X/dünyanı dayandırmır, jurnala yazılır; rədd/silinmə isə «sahib» açarını dayandırır.
test("youtube: the owner's pick goes up to 3 minutes; its block is logged without stopping, its rejection stops only the owner's key", async () => {
  const o = Y.options({});
  assert.equal(o.sahibMaxS, 180);
  assert.equal(Y.options({ YOUTUBE_SAHIB_MAX_S: "600" }).sahibMaxS, 180);
  const info = { width: 1080, height: 1920, duration: 101.4 };
  assert.match(Y.shortsReason(info, o), /60 saniyədən uzundur/);
  assert.equal(Y.shortsReason(info, { ...o, maxS: o.sahibMaxS }), "");
  const yt = require("fs").readFileSync(require("path").join(__dirname, "..", ".github", "scripts", "youtube.cjs"), "utf8");
  assert.match(yt, /shortsReason\(mp4Info\(buf\), shortsOpt\(m, opt\)\)/);
  assert.match(yt, /const shortsOpt = \(m, opt\) => \(\(m\?\.sahib && m\?\.kind !== "hesab"\) \|\| opt\.el \? \{ \.\.\.opt, maxS: opt\.sahibMaxS \} : opt\);/);
  assert.equal(Y.durKeyOf({ kind: "x", sahib: 1, source: "Massimo (X)" }), "sahib");
  const sec = NOW / 1000, logs = [];
  const state = { posted: { a: { t: sec - 3600, v: "SaHiBvIdEo1", k: "x", s: "Massimo (X)", sh: 1 }, b: { t: sec - 3600, v: "SaHiBvIdEo2", k: "x", s: "TMZ (X)", sh: 1 } } };
  const f = async () => ({ status: 200, json: async () => ({ items: [{ id: "SaHiBvIdEo1", status: { uploadStatus: "processed" }, contentDetails: { regionRestriction: { blocked: ["US", "GB"] } } },
    { id: "SaHiBvIdEo2", status: { uploadStatus: "rejected", rejectionReason: "copyright" } }] }) });
  const dur = await Y.hesabDurum({ state, access: "t", f, now: NOW, env: {}, log: s => logs.push(s) });
  assert.deepEqual(Object.keys(dur), ["sahib"]);
  assert.match(dur.sahib.sebeb, /rejected/);
  assert.ok(logs.some(s => /^::warning::youtube: sahibin videosu BLOKLANIB — https:\/\/youtu\.be\/SaHiBvIdEo1: 2 ölkədə bloklanıb/.test(s)), logs.join(" | "));
  assert.equal(Y.hesabReason({ kind: "x", source: "Massimo (X)" }, {}, dur), "", "adi X videosu dayanmır");
  assert.match(Y.hesabReason({ kind: "x", sahib: 1 }, {}, dur), /«sahib» YouTube-da dayandırılıb/);
});
