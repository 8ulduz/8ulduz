// Kor pəncərə (koordinator, 2026-12-01; .github/scripts/video-durum.cjs): ölçüdə (Bakı 07:11–12:37) 270 dəqiqənin 97-sində heç bir mənbə
// oxunmurdu — iş seçəndən sonra montaj və paylaşımla məşğul idi, növbəti iş isə yalnız o bitəndən sonra başlayıb quraşdırılırdı. İndi işlər
// üst-üstə düşür, seçimi yalnız biri edir, seçimdən sonrakı vəziyyət fərq artefaktı ilə birləşir. Şəbəkə yoxdur: GitHub API saxtadır.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs"), os = require("os"), path = require("path"), zlib = require("zlib");
const D = require("../.github/scripts/video-durum.cjs");
const GS = require("../.github/scripts/gemini-say.cjs");
const SV = require("../.github/scripts/sosial-video.cjs");

const root = path.join(__dirname, "..");
const read = f => fs.readFileSync(path.join(root, f), "utf8");
const tmpDir = () => fs.mkdtempSync(path.join(os.tmpdir(), "vd-"));
const ENV = (x = {}) => ({ GITHUB_RUN_ID: "500", GH_TOKEN: "t", EVENT: "workflow_dispatch", VIDEO_PAYLAS: "1", ...x });
// İşin addımları: hal → GitHub-un addım siyahısı.
const job = (bas, hal) => ({ name: "video (avto)", status: "in_progress", started_at: new Date(bas).toISOString(), steps: [
  { name: "Vaxtdır?", status: "completed" },
  { name: "Xəbər seç", status: hal === "erken" ? "pending" : hal === "secir" ? "in_progress" : "completed" },
  { name: "Seçimi saxla", status: hal === "kecdi" ? "completed" : "pending" },
] });
const cavab = (body, { status = 200, etag = "", location = "" } = {}) => ({ ok: status >= 200 && status < 300, status, json: async () => body,
  arrayBuffer: async () => body, headers: { get: k => ({ etag, location }[k.toLowerCase()] || null) } });
// Saxta API: işlər { id: [başlama, hal] }; sorğular `asked`-də.
function api(isler, asked = []) {
  return async (url, o = {}) => {
    asked.push(`${o.method || "GET"} ${url}`);
    if (/\/runs\?branch=main&per_page=100$/.test(url)) return cavab({ workflow_runs: Object.keys(isler).map(id => ({ id: Number(id), event: "workflow_dispatch", status: "in_progress" })) });
    const m = url.match(/\/runs\/(\d+)\/jobs/);
    if (m) return cavab({ jobs: [job(...isler[m[1]])] });
    throw new Error(`gözlənilməz ${url}`);
  };
}

test("növbə: one run picks at a time — the next one waits fully installed, a third one does nothing; order is the job's start", () => {
  assert.deepEqual(D.qerar([], "500", 1000).rol, "sec");
  assert.equal(D.qerar([{ run: "400", bas: 500, hal: "secir" }], "500", 1000).rol, "gozle");
  assert.equal(D.qerar([{ run: "400", bas: 500, hal: "secir" }, { run: "450", bas: 700, hal: "erken" }], "500", 1000).rol, "gozle", "öndəki quraşdırma ən çox 10 s gözlənilir");
  assert.equal(D.qerar([{ run: "400", bas: 500, hal: "kecdi" }], "500", 1000).rol, "sec", "seçimini saxlayıb montajdadır — növbəni tutmur");
  assert.equal(D.qerar([{ run: "600", bas: 2000, hal: "erken" }], "500", 1000).rol, "sec", "məndən sonra başlayan iş məni saxlamır");
  assert.equal(D.qerar([{ run: "499", bas: 1000, hal: "erken" }], "500", 1000).rol, "gozle", "eyni anda — kiçik nömrə öndədir, ən çox 10 s");
  const indi = Date.parse("2026-12-14T09:00:00Z");
  assert.equal(D.qerar([{ run: "400", bas: indi - 60000, secBas: indi - 20000, hal: "secir" }], "500", indi, indi).rol, "gozle", "60 s-dən qısa seçim hələ gözlənilir");
  assert.equal(D.qerar([{ run: "400", bas: indi - 3 * 60e3, secBas: indi - 70e3, hal: "secir" }], "500", indi, indi).rol, "sec", "60 s-dən uzun seçim köhnədir, yeni iş əvəz edir");
  assert.equal(D.qerar([{ run: "501", bas: 1000, hal: "erken" }], "500", 1000).rol, "sec");
  // Addımlardan hal: seçim addımı başlayıbsa seçir, «Seçimi saxla» bitibsə və ya iş bitibsə keçib.
  assert.equal(D.halOf(job(0, "erken")), "erken");
  assert.equal(D.halOf(job(0, "secir")), "secir");
  assert.equal(D.halOf({ ...job(0, "secir"), steps: [{ name: "Xəbər seç", status: "completed" }, { name: "Seçimi saxla", status: "pending" }] }), "secir", "seçib, hələ saxlamayıb");
  assert.equal(D.halOf(job(0, "kecdi")), "kecdi");
  assert.equal(D.halOf({ ...job(0, "erken"), status: "completed" }), "kecdi");
});

test("növbə: the role comes from the workflow's own steps; no API answer — the run does nothing (never two pickers); PR, preview and VIDEO_NOVBE=0 are outside the queue", async () => {
  D._sifirla();
  const t = Date.now();
  let r = await D.rolTap({ env: ENV(), fetch: api({ 400: [t, "secir"], 500: [t + 60e3, "erken"] }), log: () => {} });
  assert.equal(r.rol, "gozle"); assert.equal(r.run, "400");
  D._sifirla();
  r = await D.rolTap({ env: ENV(), fetch: api({ 400: [t, "secir"], 450: [t + 30e3, "erken"], 500: [t + 60e3, "erken"] }), log: () => {} });
  assert.equal(r.rol, "gozle");
  const logs = [];
  r = await D.rolTap({ env: ENV(), fetch: async () => cavab({}, { status: 500 }), log: s => logs.push(s), gozleMs: 0 });
  assert.equal(r.rol, "artiq");
  assert.ok(logs.some(s => /::warning::.*iki iş eyni anda seçməsin/.test(s)));
  for (const env of [ENV({ EVENT: "pull_request" }), ENV({ VIDEO_PAYLAS: "0" }), ENV({ VIDEO_NOVBE: "0" })]) {
    assert.equal((await D.rolTap({ env, fetch: async () => { throw new Error("sorğu olmamalıdır"); } })).rol, "sec");
  }
});

test("növbə: the waiting run polls only the picker's steps (ETag — an unchanged answer costs no quota) and starts the moment the pick is saved", async () => {
  D._sifirla();
  const t = Date.parse("2026-12-01T09:00:00Z"), isler = { 400: [t, "secir"], 500: [t + 60e3, "erken"] }, asked = [];
  let saat = t + 10e3, dovr = 0;
  const f0 = api(isler, asked);
  const f = async (url, o = {}) => {
    const r = await f0(url, o);
    // İkinci yoxlamada ETag göndərilir: dəyişməyibsə 304.
    if (o.headers?.["if-none-match"] && /\/runs\/400\/jobs/.test(url) && isler[400][1] === "secir") return cavab(null, { status: 304 });
    r.headers = { get: k => (k === "etag" ? `"e${dovr}"` : null) };
    return r;
  };
  const res = await D.gozle({ env: ENV({ VIDEO_NOVBE_ADDIM_S: "5", VIDEO_NOVBE_GOZLE_S: "60" }), fetch: f, log: () => {}, now: () => saat,
    yat: async ms => { saat += ms; if (++dovr === 4) isler[400][1] = "kecdi"; } });
  assert.equal(res.ok, true);
  assert.equal(res.s, 20, "4 addım × 5 s");
  assert.equal(res.secen, "400", "gözlənən seçən: keşdəki vəziyyət onunku olmalıdır");
  const picker = asked.filter(s => /runs\/400\/jobs/.test(s)).length, list = asked.filter(s => /runs\?branch=main&per_page=100$/.test(s)).length;
  assert.equal(list, 2, "bütün növbə yalnız əvvəl və seçən saxlayanda");
  assert.ok(picker >= 4, "aradakı yoxlamalar yalnız seçənin addımlarıdır");
  // Başqa gözləyən öndədirsə (yarış) — bu iş heç nə etmir; seçən vaxtında bitirməsə də.
  D._sifirla();
  let s2 = saat;
  const r2 = await D.gozle({ env: ENV({ VIDEO_NOVBE_GOZLE_S: "10" }), fetch: api({ 400: [t, "secir"], 450: [t + 30e3, "erken"], 500: [t + 60e3, "erken"] }), log: () => {}, now: () => s2, yat: async ms => { s2 += ms; } });
  assert.equal(r2.ok, true);
  assert.match(r2.sebeb, /10 s-də seçimini bitirmədi — bu iş seçir/);
  D._sifirla();
  let s3 = 0;
  const r3 = await D.gozle({ env: ENV({ VIDEO_NOVBE_GOZLE_S: "30" }), fetch: api({ 400: [t, "secir"], 500: [t + 60e3, "erken"] }), log: () => {}, now: () => s3, yat: async ms => { s3 += ms; } });
  assert.equal(r3.ok, true); assert.match(r3.sebeb, /30 s-də seçimini bitirmədi — bu iş seçir/);
});

test("növbə: kəsilmiş siyahı yenidən oxunur, cavabı itən dispatch təkrarlanmır", async () => {
  for (const yeni of [false, true]) {
    D._sifirla();
    let get = 0, post = 0;
    const f = async (url, o) => {
      if (o.method === "POST") { post++; throw new Error("timeout"); }
      if (++get === 1) return cavab({}, { status: 503 });
      return cavab({ workflow_runs: [{ id: 500, status: "in_progress" }, ...(yeni ? [{ id: 501, status: "queued" }] : [])] });
    };
    await D.novbeYarat({ env: ENV(), fetch: f, yat: async () => {}, log: () => {} });
    assert.equal(get, 2);
    assert.equal(post, yeni ? 0 : 1);
  }
});

test("növbə: the picker starts the next run itself (dispatch on main) unless a newer one already exists", async () => {
  D._sifirla();
  const asked = [];
  const f = yeni => async (url, o = {}) => {
    asked.push(`${o.method || "GET"} ${url}`);
    if (/runs\?branch=main&per_page=100$/.test(url)) return cavab({ workflow_runs: [...(yeni ? [{ id: 501, event: "workflow_dispatch", status: "queued" }] : []),
      { id: 500, event: "schedule", status: "in_progress" }, { id: 499, event: "workflow_dispatch", status: "in_progress" }, { id: 498, event: "workflow_dispatch", status: "completed" }] });
    if (/dispatches$/.test(url)) { assert.equal(o.method, "POST"); assert.deepEqual(JSON.parse(o.body), { ref: "main" }); return cavab(null, { status: 204 }); }
    throw new Error(url);
  };
  assert.equal(await D.novbeYarat({ env: ENV(), fetch: f(false), log: () => {} }), true);
  assert.ok(asked.some(s => /^POST .*\/actions\/workflows\/sosial-video\.yml\/dispatches$/.test(s)));
  asked.length = 0;
  assert.equal(await D.novbeYarat({ env: ENV(), fetch: f(true), log: () => {} }), false);
  assert.ok(!asked.some(s => s.startsWith("POST")));
  assert.equal(await D.novbeYarat({ env: ENV({ VIDEO_NOVBE: "0" }), fetch: f(false), log: () => {} }), false);
});

test("vəziyyət fərqi: additive — new keys, changed values and new list items; deleting is not a change; applying twice changes nothing", () => {
  const a = { v: { x: 1 }, pn: { 10: { n: [] } }, topics: [{ k: "a" }], _last: 5, geri: null };
  const b = { v: { x: 1, y: 2 }, pn: { 10: { n: [] }, 20: { n: ["instagram"], sc: 15 } }, topics: [{ k: "a" }, { k: "b" }], _last: 5, geri: { t: 9 } };
  const ops = D.ferqOps(a, b);
  assert.deepEqual(ops, [{ p: ["v", "y"], v: 2 }, { p: ["pn", "20"], v: { n: ["instagram"], sc: 15 } }, { p: ["topics"], a: [{ k: "b" }] }, { p: ["geri"], v: { t: 9 } }]);
  // Başqa işin yazısı silinmir: hədəfdə öz açarları qalır.
  const c = { v: { z: 3 }, pn: { 30: { n: ["facebook"] } }, topics: [{ k: "c" }], _last: 7 };
  D.tetbiq(c, ops); D.tetbiq(c, ops);
  assert.deepEqual(c, { v: { z: 3, y: 2 }, pn: { 30: { n: ["facebook"] }, 20: { n: ["instagram"], sc: 15 } }, topics: [{ k: "c" }, { k: "b" }], _last: 7, geri: { t: 9 } });
  // Kök siyahı (klip izləri).
  assert.deepEqual(D.tetbiq([{ h: 1 }], D.ferqOps([{ h: 1 }], [{ h: 1 }, { h: 2 }])), [{ h: 1 }, { h: 2 }]);
  assert.deepEqual(D.tetbiq(null, [{ p: [], a: [{ h: 2 }] }]), [{ h: 2 }]);
});

test("vəziyyət fərqi: the Gemini ledger is summed, not overwritten — two runs' requests both count; another quota day gives only limits", () => {
  const ev = { gun: "2026-12-01", n: { lite: 10 }, m: { "mətn: kanal": 6, "yad örtük: son qapı": 4 }, bitib: {}, alinmadi: 0 };
  const so = { gun: "2026-12-01", n: { lite: 13 }, m: { "mətn: kanal": 6, "yad örtük: son qapı": 7 }, bitib: {}, alinmadi: 1, limit: { lite: 500 } };
  const f = GS.ferqOf(ev, so);
  assert.deepEqual(f, { gun: "2026-12-01", n: { lite: 3 }, m: { "yad örtük: son qapı": 3 }, alinmadi: 1, bitib: {}, limit: { lite: 500 } });
  assert.equal(GS.ferqOf(ev, ev), null);
  assert.deepEqual(GS.ferqOf({ ...ev, gun: "2026-11-30" }, so).n, { lite: 13 }, "kvota günü dəyişib — yeni günün sayğacları bütövlükdə");
  GS._sifirla();
  const dir = tmpDir(), env = { GEMINI_SAY_FAYL: path.join(dir, "gemini.json") }, now = Date.parse("2026-12-01T12:00:00Z");
  fs.writeFileSync(env.GEMINI_SAY_FAYL, JSON.stringify({ gun: "2026-12-01", n: { lite: 20 }, m: { "mətn: xəbər": 20 }, bitib: {}, alinmadi: 0 }));
  assert.equal(GS.ferqTetbiq(f, { env, now }), true);
  const d = JSON.parse(fs.readFileSync(env.GEMINI_SAY_FAYL, "utf8"));
  assert.deepEqual([d.n, d.m, d.alinmadi], [{ lite: 23 }, { "mətn: xəbər": 20, "yad örtük: son qapı": 3 }, 1]);
  assert.equal(GS.ferqTetbiq({ ...f, gun: "2026-11-30" }, { env, now }), false, "başqa günün sayğacı bu günə yazılmır");
  assert.equal(GS.ferqTetbiq(f, { env: {}, now }), false, "dəftərsiz yerdə heç nə yazılmır");
  GS._sifirla();
});

// Kiçik zip (upload-artifact kimi: deflate, mərkəzi kataloq).
function zip(ad, metn) {
  const data = zlib.deflateRawSync(Buffer.from(metn)), adB = Buffer.from(ad), lh = Buffer.alloc(30), ch = Buffer.alloc(46), son = Buffer.alloc(22);
  lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(8, 8); lh.writeUInt16LE(0x0008, 6); lh.writeUInt16LE(adB.length, 26);   // ölçü yerli başlıqda yoxdur
  ch.writeUInt32LE(0x02014b50, 0); ch.writeUInt16LE(8, 10); ch.writeUInt32LE(data.length, 20); ch.writeUInt32LE(metn.length, 24); ch.writeUInt16LE(adB.length, 28); ch.writeUInt32LE(0, 42);
  const cdAt = 30 + adB.length + data.length;
  son.writeUInt32LE(0x06054b50, 0); son.writeUInt16LE(1, 8); son.writeUInt16LE(1, 10); son.writeUInt32LE(46 + adB.length, 12); son.writeUInt32LE(cdAt, 16);
  return Buffer.concat([lh, adB, data, ch, adB, son]);
}

test("vəziyyət fərqi: the posting run's changes after the pick (post, journal, Gemini, clip print) become an artifact; the next picker merges each once", async () => {
  const d0 = tmpDir(), d1 = tmpDir(), now = Date.parse("2026-12-01T09:10:00Z"), IZT = now / 1000 - 600;
  const st0 = { v: { a: 1 }, _last: 100, sn: { 100: { tur: "kanal" } }, fr: {} };
  fs.writeFileSync(path.join(d0, "state.json"), JSON.stringify(st0));
  fs.writeFileSync(path.join(d1, "state.json"), JSON.stringify({ ...st0, instagram: { a: 200 }, pn: { 200: { n: ["instagram"], tur: "kanal", sc: 100 } }, sn: { 100: { tur: "kanal" }, 150: { tur: "x" } }, fr: { 9: 1 } }));
  fs.writeFileSync(path.join(d0, "gemini.json"), JSON.stringify({ gun: "2026-12-01", n: { lite: 5 }, m: { a: 5 }, bitib: {} }));
  fs.writeFileSync(path.join(d1, "gemini.json"), JSON.stringify({ gun: "2026-12-01", n: { lite: 6 }, m: { a: 5, "yad örtük: son qapı": 1 }, bitib: {} }));
  fs.writeFileSync(path.join(d1, "klip-iz.json"), JSON.stringify([{ h: "x", t: IZT }]));
  const d = D.ferq(d0, d1, { run: "400", t: 1 });
  assert.deepEqual(d.state.map(o => o.p[0]).sort(), ["instagram", "pn"], "fr və sn seçənindir — fərqə düşmür");
  assert.deepEqual(d.gemini.n, { lite: 1 });
  assert.deepEqual(d.iz, [{ p: [], a: [{ h: "x", t: IZT }] }]);
  assert.equal(D.bosdur(d), false);
  assert.equal(D.bosdur(D.ferq(d0, d0)), true);
  // Növbəti seçən: artefakt siyahısı → yönləndirmə (imzalı blob ünvanı, açarsız) → zip → tətbiq; ikinci dəfə yox.
  D._sifirla(); GS._sifirla();
  const dir = tmpDir(), env = ENV({ GEMINI_SAY_FAYL: path.join(dir, "gemini.json"), VIDEO_IZ_FAYL: path.join(dir, "klip-iz.json") });
  fs.writeFileSync(env.GEMINI_SAY_FAYL, JSON.stringify({ gun: "2026-12-01", n: { lite: 50 }, m: {}, bitib: {} }));
  const asked = [], z = zip("ferq.json", JSON.stringify(d));
  const f = async (url, o = {}) => {
    asked.push({ url, auth: Boolean(o.headers?.authorization) });
    if (/\/actions\/artifacts\?name=video-durum/.test(url)) return cavab({ artifacts: [
      { id: 1, expired: false, created_at: "2026-12-01T09:05:00Z", workflow_run: { id: 400 }, archive_download_url: "https://api.github.com/a/1/zip" },
      { id: 2, expired: false, created_at: "2026-12-01T09:06:00Z", workflow_run: { id: 500 }, archive_download_url: "https://api.github.com/a/2/zip" },   // öz işi
      { id: 3, expired: false, created_at: "2026-11-28T09:06:00Z", workflow_run: { id: 300 }, archive_download_url: "https://api.github.com/a/3/zip" },   // köhnə
    ] });
    if (url === "https://api.github.com/a/1/zip") { assert.equal(o.redirect, "manual"); return cavab(null, { status: 302, location: "https://blob.example/ferq.zip?sig=1" }); }
    if (url === "https://blob.example/ferq.zip?sig=1") return cavab(z.buffer.slice(z.byteOffset, z.byteOffset + z.length));
    throw new Error(url);
  };
  const state = { v: { b: 2 }, fr: {}, pn: {} }, logs = [];
  const bad=zip("ferq.json",JSON.stringify({...d,run:"399"}));
  const once=async (url,o)=>url.includes("blob.example") ? cavab(bad.buffer.slice(bad.byteOffset,bad.byteOffset+bad.length)) : f(url,o);
  assert.equal(await D.birlesdir({state,env,fetch:once,now,log:()=>{},ilk:true}),0);
  assert.ok(!state.fr[400],"səhv işin məlumatı tətbiq olunmur, növbəti dəfə oxunacaq");
  assert.equal(await D.birlesdir({ state, env, fetch: f, now, log: s => logs.push(s), ilk: true }), 1);
  assert.deepEqual(state.instagram, { a: 200 });
  assert.equal(state.pn[200].sc, 100);
  assert.ok(state.fr[400], "birləşdirilən iş yadda qalır");
  assert.deepEqual(JSON.parse(fs.readFileSync(env.GEMINI_SAY_FAYL, "utf8")).n, { lite: 51 });
  assert.deepEqual(JSON.parse(fs.readFileSync(env.VIDEO_IZ_FAYL, "utf8")), [{ h: "x", t: IZT }]);
  assert.ok(!asked.find(a => /blob\.example/.test(a.url)).auth, "açar blob ünvanına getmir");
  assert.equal(await D.birlesdir({ state, env, fetch: f, now: now + 61e3, log: () => {} }), 0, "eyni fərq ikinci dəfə yox");
  assert.equal(await D.birlesdir({ state, env, fetch: async () => { throw new Error("dəqiqə keçməyib"); }, now: now + 70e3, log: () => {} }), 0, "dəqiqədə bir");
  assert.equal(await D.birlesdir({ state, env: ENV({ VIDEO_NOVBE: "0" }), fetch: f, now, ilk: true }), 0);
  GS._sifirla();
});

// İki yazıçı (koordinator və audit-sosial, 2026-12-01): A işi seçib keşə yazır və paylaşır; B işi eyni bazadan başlayıb seçir və öz
// yazısını edir. A-nın paylaşım fərqi B-yə birləşəndə heç kimin yazısı itmir, sayğaclar cəmdir.
test("iki yazıçı: the posting run and the next picker start from the same cache — window journal, Facebook/Instagram times, Gemini counts and clip prints of both survive the merge", () => {
  const now = Date.parse("2026-12-01T09:30:00Z"), s = Math.floor(now / 1000), baza = { v: { a: s - 300 }, _last: s - 300, pn: { [s - 1500]: { n: ["instagram"], tur: "x" } }, facebook: { o: s - 1500 }, instagram: { o: s - 1500 }, sn: { [s - 300]: { tur: "kanal" } }, topics: [] };
  const A0 = tmpDir(), A1 = tmpDir(), B = tmpDir();
  const yaz = (d, f, o) => fs.writeFileSync(path.join(d, f), JSON.stringify(o));
  // Baza: A-nın «Seçimi saxla» anı (keş). B onu oxuyub seçməyə başlayır.
  yaz(A0, "state.json", baza);
  yaz(A0, "gemini.json", { gun: "2026-12-01", n: { lite: 10 }, m: { "mətn: kanal": 10 }, bitib: {}, alinmadi: 0 });
  yaz(A0, "klip-iz.json", [{ h: "k1", t: s - 4000 }]);
  // A: paylaşım (pn, FB/IG vaxtları), son örtük qapısının 3 sorğusu, rədd izi; bitib — təzə vaxt.
  yaz(A1, "state.json", { ...baza, pn: { ...baza.pn, [s - 120]: { n: ["facebook", "instagram"], tur: "kanal", sc: s - 300 } }, facebook: { ...baza.facebook, a: s - 120 }, instagram: { ...baza.instagram, a: s - 120 }, topics: [{ k: "a" }] });
  yaz(A1, "gemini.json", { gun: "2026-12-01", n: { lite: 13 }, m: { "mətn: kanal": 10, "yad örtük: son qapı": 3 }, bitib: { flash: s - 200 }, alinmadi: 1 });
  yaz(A1, "klip-iz.json", [{ h: "k1", t: s - 4000 }, { h: "k2", t: s - 150, s: "yad loqo" }]);
  const d = D.ferq(A0, A1, { run: "400" });
  // B: eyni bazadan seçdi və öz yazısını etdi (seçim, kanal oxunuşu, 5 Gemini sorğusu, öz rədd izi, öz bitib vaxtı).
  const st = JSON.parse(JSON.stringify(baza));
  Object.assign(st, { _last: s - 60, v: { ...st.v, b: s - 60 }, sn: { ...st.sn, [s - 60]: { tur: "xeber" } }, kh: { "tg:oxuaze": s - 90 } });
  GS._sifirla();
  const env = ENV({ GEMINI_SAY_FAYL: path.join(B, "gemini.json"), VIDEO_IZ_FAYL: path.join(B, "klip-iz.json") });
  yaz(B, "gemini.json", { gun: "2026-12-01", n: { lite: 15 }, m: { "mətn: kanal": 10, "kadr yoxlaması: kanal": 5 }, bitib: { flash: s - 100 }, alinmadi: 0 });
  yaz(B, "klip-iz.json", [{ h: "k1", t: s - 4000 }, { h: "k3", t: s - 80, s: "su nişanı" }, { h: "k2", t: s - 30, s: "yad loqo" }, { h: "kohne", t: s - 3 * 86400 }]);
  D.birFerq(d, { state: st, env, now });
  // pn və FB/IG vaxtları: A-nınkı əlavə olunur, B-ninki qalır.
  assert.deepEqual(Object.keys(st.pn).map(Number).sort(), [s - 1500, s - 120]);
  assert.deepEqual(st.facebook, { o: s - 1500, a: s - 120 });
  assert.deepEqual(st.instagram, { o: s - 1500, a: s - 120 });
  assert.equal(st._last, s - 60, "B-nin seçimi geri getmir");
  assert.deepEqual(st.v, { a: s - 300, b: s - 60 });
  assert.deepEqual(st.kh, { "tg:oxuaze": s - 90 });
  assert.deepEqual(st.topics, [{ k: "a" }]);
  // Saatın sayı: A paylaşıldı (sn bağlandı), B seçilib gözləyir — ikisi də sayılır, A iki dəfə yox.
  assert.equal(SV.saatBolgu(st, now).cem, 3, "x (s-1500) + A (pn) + B (sn)");
  // Gemini: cəm 15 + 3 = 18, məqsədlər ikisininki; bitib — təzə vaxt (B-ninki), alinmadi A-dan.
  const g = JSON.parse(fs.readFileSync(env.GEMINI_SAY_FAYL, "utf8"));
  assert.deepEqual([g.n, g.m, g.alinmadi, g.bitib], [{ lite: 18 }, { "mətn: kanal": 10, "kadr yoxlaması: kanal": 5, "yad örtük: son qapı": 3 }, 1, { flash: s - 100 }]);
  // Klip izləri: A-nın k2-si B-nin daha təzə k2-sini üstələmir, B-nin k3-ü qalır, köhnə (IZ_GUN) atılır.
  const iz = JSON.parse(fs.readFileSync(env.VIDEO_IZ_FAYL, "utf8"));
  assert.deepEqual(iz.map(x => [x.h, x.t]), [["k1", s - 4000], ["k3", s - 80], ["k2", s - 30]]);
  // İkinci tətbiq (eyni fərq) heç nəyi dəyişmir — sayğac iki dəfə toplanmasın deyə birlesdir fərqi state.fr-də yadda saxlayır.
  GS._sifirla();
  assert.deepEqual(D.izBirlesdir([{ h: "k", t: 5 }], [{ h: "k", t: 9 }, { h: "k", t: 7 }], 10e3), [{ h: "k", t: 9 }]);
});

test("Gemini dəftəri: a difference from a past quota day goes into kecmis (as the day roll-over does), not into today", () => {
  GS._sifirla();
  const dir = tmpDir(), env = { GEMINI_SAY_FAYL: path.join(dir, "gemini.json") }, now = Date.parse("2026-12-01T12:00:00Z");
  fs.writeFileSync(env.GEMINI_SAY_FAYL, JSON.stringify({ gun: "2026-12-01", n: { lite: 2 }, m: { a: 2 }, bitib: {}, alinmadi: 0, kecmis: { "2026-11-30": { cem: 100, m: { a: 100 }, bitib: [] } } }));
  assert.equal(GS.ferqTetbiq({ gun: "2026-11-30", n: { lite: 4 }, m: { a: 3, b: 1 }, alinmadi: 0, bitib: { flash: 1 }, limit: {} }, { env, now }), false);
  const d = JSON.parse(fs.readFileSync(env.GEMINI_SAY_FAYL, "utf8"));
  assert.deepEqual(d.n, { lite: 2 }, "bu günə düşmür");
  assert.deepEqual(d.kecmis["2026-11-30"], { cem: 104, m: { a: 103, b: 1 }, bitib: ["flash"] });
  GS._sifirla();
});

test("saatın sayı: a picked video whose result has not come back yet counts for the hour (no fifth video while the last one is uploading); its result or 15 minutes clears it", () => {
  const now = Date.parse("2026-12-01T09:20:00Z"), s = now / 1000, bas = Math.floor(now / 3600e3) * 3600;
  const pn = { [bas + 60]: { n: ["instagram"], tur: "kanal", sc: bas + 30 }, [bas + 400]: { n: ["instagram"], tur: "x" }, [bas + 700]: { n: ["instagram"], tur: "xeber" } };
  assert.equal(SV.saatBolgu({ pn }, now).cem, 3);
  const st = { pn: { ...pn }, sn: { [s - 120]: { tur: "kanal" } } };
  assert.deepEqual([SV.saatBolgu(st, now).cem, SV.saatBolgu(st, now).az], [4, 3], "seçilib hələ nəticəsi yoxdur — sayılır");
  assert.match(SV.teziKecid({ ...st, _last: s - 400, v: {} }, now, {}), /saatın hədəfi dolub/);
  st.pn[s - 10] = { n: ["instagram"], tur: "kanal", sc: s - 120 };
  assert.equal(SV.saatBolgu(st, now).cem, 4, "nəticə gəldi — iki dəfə sayılmır");
  assert.equal(SV.saatBolgu({ pn, sn: { [s - 16 * 60]: { tur: "kanal" } } }, now + 0).cem, 3, "15 dəqiqədən köhnə nəticəsiz seçim sayılmır");
  assert.equal(SV.saatBolgu({ pn, sn: { [s - 60]: { tur: "xeber", q: 1 } } }, now).qaynar, 1);
  // Vəziyyətdə qalır (2 saat).
  const dir = tmpDir(), f = path.join(dir, "state.json");
  fs.writeFileSync(f, JSON.stringify({ sn: { [s - 60]: { tur: "x" }, [s - 3 * 3600]: { tur: "x" } }, fr: { 400: s - 60 } }));
  const r = SV.readState(f, now);
  assert.deepEqual(Object.keys(r.sn), [String(s - 60)]);
  assert.deepEqual(r.fr, { 400: s - 60 });
});

test("seçən işin qısa sorğusu digər GitHub API sorğularının vaxtını dəyişmir", async t => {
  const vaxt = [];
  t.mock.method(AbortSignal, "timeout", ms => { vaxt.push(ms); return new AbortController().signal; });
  const f = async () => cavab({jobs:[]});
  await D.api(ENV(), f, "/sinaq");
  await D.secenDusdu({env:ENV(),fetch:f,secen:"400"});
  await D.api(ENV(), f, "/sinaq", {timeoutMs:3500});
  assert.deepEqual(vaxt,[20000,2000,3500]);
});

test("növbə: a waiting run that does not find the picker's own state in the cache picks nothing (no second post of the same story) and writes nothing", t => {
  const { spawnSync } = require("child_process"), dir = tmpDir(), st = path.join(dir, "state.json"), out = path.join(dir, "out.txt");
  t.after(() => fs.rmSync(dir, {recursive:true,force:true}));
  const evvel = JSON.stringify({ v: { a: 1 }, sv: { run: "399", t: 1 } });
  fs.writeFileSync(st, evvel); fs.writeFileSync(out, "");
  // Alt proses də şəbəkəyə çıxmır. Hər iki sorğunun qısa vaxtı bitir.
  const stub = path.join(dir,"offline.cjs");
  fs.writeFileSync(stub,`
    AbortSignal.timeout = ms => ms === 2000 ? AbortSignal.abort() : new AbortController().signal;
    globalThis.fetch = async (url,{signal}) => {
      console.log(new URL(url).hostname, "aborted", signal.aborted);
      signal.throwIfAborted();
      throw Error("gözlənilməz sorğu");
    };
  `);
  const env = { ...ENV(), FB_PAGE_TOKEN:"test", VIDEO_STATE: st, VIDEO_SECEN: "400", GITHUB_OUTPUT: out, VIDEO_ISTI: "1", VIDEO_LAZIM: "var", VIDEO_ARXIV_FAYL: path.join(dir, "yox.json") };
  const log = path.join(dir,"sec.log"), fd = fs.openSync(log,"w");
  let r;
  try {
    r = spawnSync(process.execPath, ["--require",stub,path.join(root, ".github/scripts/sosial-video.cjs"), "sec", path.join(dir, "news.json"), path.join(dir, "v")], { cwd: root, env, stdio:["ignore",fd,fd] });
  } finally { fs.closeSync(fd); }
  const mesaj = fs.readFileSync(log,"utf8");
  assert.equal(r.status, 0, mesaj);
  assert.match(mesaj, /graph\.facebook\.com aborted true/);
  assert.match(mesaj, /api\.github\.com aborted true/);
  assert.match(mesaj, /::warning::video: növbə — keşdə seçən işin \(400\) vəziyyəti yoxdur \(399\)/);
  assert.match(fs.readFileSync(out, "utf8"), /^novbe=pozuldu$/m);
  assert.equal(fs.readFileSync(st, "utf8"), evvel, "vəziyyət yazılmır");
  assert.ok(!fs.existsSync(path.join(dir, "v", "xeber.json")));
});

test("isti iş: a run that waited for the picker keeps its pick inside the job's time limit (budget from the job's start)", () => {
  const io = { on: true, s: 3000, addim: 30 }, bas = 1_000_000;
  assert.deepEqual(SV.istiBudce(io, {}, bas * 1000), io, "başlanğıc verilməyib — dəyişmir");
  assert.equal(SV.istiBudce(io, { VIDEO_IS_BAS: String(bas) }, (bas + 100) * 1000).s, 3000, "adi iş: 50 dəqiqə");
  assert.equal(SV.istiBudce(io, { VIDEO_IS_BAS: String(bas) }, (bas + 3100) * 1000).s, 1400, "50 dəqiqə gözləyib — 75-ci dəqiqəyə qədər");
  assert.equal(SV.istiBudce(io, { VIDEO_IS_BAS: String(bas) }, (bas + 5000) * 1000).s, 30, "ən az bir addım");
});

test("sosial-video.yml: the queue contract — overlapping live runs, the pick saved right after «Xəbər seç», later changes as the video-durum artifact; VIDEO_NOVBE=0 restores one queue", () => {
  const wf = read(".github/workflows/sosial-video.yml");
  assert.ok(wf.includes("group: sosial-video-${{ (github.event_name == 'pull_request' || (github.event_name == 'workflow_dispatch' && !inputs.paylas)) && github.ref || ((vars.VIDEO_NOVBE || '1') == '0' && 'main' || github.run_id) }}"));
  assert.match(wf, /^permissions:\n  contents: read$/m, "iş axınının özü yalnız oxuyur");
  assert.match(wf, /\n    permissions:\n      contents: read\n      actions: write\n/, "video işi: növbə (dispatch, addımlar, artefakt)");
  assert.match(wf, /timeout-minutes: 90/);
  const at = n => { const i = wf.indexOf(`      - name: ${n}\n`); assert.ok(i > 0, n); return i; };
  const blok = n => wf.slice(at(n), wf.indexOf("\n      - ", at(n) + 10));
  // Addımların adı növbənin nişanıdır.
  assert.ok(at(D.ADDIM.sec) > 0 && at(D.ADDIM.saxla) > 0);
  const sira = ["Vaxtdır?", "ffmpeg və şrift", "Səs modeli", "Növbəni gözlə", "Videoların siyahısı (seçəndən sonra)", "Xəbər seç", "Seçimin nüsxəsi", "Seçimi saxla", "Video hazırla", "Paylaş", "Saxlanan namizəd (bir də seçilməsin)", "Video (artefakt, 3 gün)", "Hazır videonu yalnız sahibə təsdiq üçün göstər", "Sahibin video nəticəsi", "Siyahını saxla", "Vəziyyət fərqi", "Vəziyyət fərqi (artefakt)"];
  for (let i = 1; i < sira.length; i++) assert.ok(at(sira[i - 1]) < at(sira[i]), `${sira[i - 1]} → ${sira[i]}`);
  assert.match(blok("Vaxtdır?"), /GH_TOKEN: \$\{\{ github\.token \}\}/);
  assert.match(blok("Növbəni gözlə"), /if: steps\.vaxt\.outputs\.rol == 'gozle'/);
  assert.match(blok("Videoların siyahısı (seçəndən sonra)"), /if: steps\.gozle\.outputs\.ok == 'var'[\s\S]*restore-keys: sosial-video-/);
  assert.match(blok("Xəbər seç"), /if: steps\.vaxt\.outputs\.rol != 'artiq' && steps\.gozle\.outputs\.ok != 'yox'/);
  assert.match(blok("Xəbər seç"), /VIDEO_IS_BAS: \$\{\{ steps\.vaxt\.outputs\.bas \}\}/);
  assert.match(blok("Xəbər seç"), /VIDEO_SECEN: \$\{\{ steps\.gozle\.outputs\.secen \}\}/);
  assert.match(blok("Seçimin nüsxəsi"), /continue-on-error: true/, "nüsxə alınmasa montaj dayanmır");
  // Keşə yalnız seçim addımı işləyibsə (artıq iş və alınmayan gözləmə köhnə nüsxəni yazmır) və keşdə seçənin vəziyyəti tapılıbsa.
  const kesh = "if: always() && github.event_name != 'pull_request' && (github.event_name != 'workflow_dispatch' || inputs.paylas) && (vars.VIDEO_NOVBE || '1') != '0' && (steps.sec.outcome == 'success' || steps.sec.outcome == 'failure' || steps.sec.outcome == 'cancelled') && steps.sec.outputs.novbe != 'pozuldu' && steps.vaxt.outputs.rol != 'el'";
  for (const n of ["Seçimin nüsxəsi", "Seçimi saxla"]) assert.ok(blok(n).includes(kesh), n);
  assert.match(blok("Seçimi saxla"), /uses: actions\/cache\/save@[\s\S]*key: sosial-video-\$\{\{ github\.run_id \}\}-\$\{\{ github\.run_attempt \}\}/);
  assert.ok(blok("Siyahını saxla").includes("&& (vars.VIDEO_NOVBE || '1') == '0'\n"), "işin sonunda keşə yalnız bir növbədə");
  assert.match(blok("Vəziyyət fərqi"), /steps\.sec\.outputs\.hazir == '1'[\s\S]*video-durum\.cjs ferq "\$RUNNER_TEMP\/durum-0" \.sosial-video video-durum\/ferq\.json/);
  assert.match(blok("Vəziyyət fərqi (artefakt)"), /name: video-durum\n\s+path: video-durum\/ferq\.json\n\s+retention-days: 2/);
  assert.ok(wf.includes("            .github/scripts/video-durum.cjs\n"), "sparse-checkout");
  // Seçən iş növbəti işi yalnız vaxtıdırsa başladır (gecə zəncir qırılır) və başqa işlərin nəticəsini seçimdən əvvəl birləşdirir.
  const sv = read(".github/scripts/sosial-video.cjs"), dovr = sv.slice(sv.indexOf('if (cmd === "sec") {'), sv.indexOf('if (cmd === "real") {'));
  assert.ok(dovr.indexOf("VDR.birlesdir(") < dovr.indexOf("vaxtLazim(state, t") && dovr.indexOf("vaxtLazim(state, t") < dovr.indexOf("VDR.novbeYarat(") && dovr.indexOf("VDR.novbeYarat(") < dovr.indexOf("ortukluSec(args"));
  assert.match(read("docs/sosial-video.md"), /### Növbə: kor pəncərə yoxdur/);
});

// 2026-12-01, iş 46619592749: «Xəbər seç» ötürüldü — Actions boş çıxışı (ötürülən «Növbəni gözlə») və boş dəyişəni (VIDEO_NOVBE) '0'-a
// bərabər sayır: `steps.gozle.outputs.ok != '0'` və `vars.VIDEO_NOVBE != '0'` yanlış oldu, 09:45-dən video seçilmədi.
test("sosial-video.yml: no condition compares a possibly empty output or variable with a number-like string ('' == '0' in Actions)", () => {
  const wf = read(".github/workflows/sosial-video.yml");
  for (const l of wf.split("\n").filter(l => /^\s*(if:|group:)/.test(l))) {
    assert.ok(!/vars\.VIDEO_NOVBE (?:==|!=) '\d'/.test(l), `boş dəyişən rəqəmlə: ${l.trim()}`);
    assert.ok(!/steps\.(gozle|novbe|vaxt)\.outputs\.\w+ (?:==|!=) '\d'/.test(l), `ötürülə bilən addımın çıxışı rəqəmlə: ${l.trim()}`);
  }
  assert.match(read(".github/scripts/video-durum.cjs"), /output\("ok", r\.ok \? "var" : "yox"\)/);
});

// 2026-12-01: gündüz gözləyən iş həmişə olduğu üçün əl ilə iş (tur, xeber) «artıq» sayılıb heç nə etmirdi.
test("növbə: a manual run (VIDEO_XEBER or a type) stays out of the queue — it does not wait, does not write the cache, its result comes as a difference; others do not count it", async () => {
  for (const env of [ENV({ VIDEO_XEBER: "https://x.com/TMZ/status/1" }), ENV({ VIDEO_TUR: "x" }), ENV({ VIDEO_TUR: "kanal", VIDEO_XEBER: "t.me/a/1" })]) {
    assert.equal((await D.rolTap({ env, fetch: async () => { throw new Error("sorğu olmamalıdır"); } })).rol, "el");
  }
  assert.equal(D.elIs(ENV({ VIDEO_TUR: "avtomatik" })), false);
  // Əl ilə işin nişan addımı bitibsə o, başqalarının növbəsində sayılmır.
  const el = { ...job(0, "erken"), steps: [...job(0, "erken").steps, { name: D.ADDIM.el, status: "completed", conclusion: "success" }] };
  assert.equal(D.halOf(el), "kecdi");
  assert.equal(D.halOf({ ...el, steps: [...job(0, "erken").steps, { name: D.ADDIM.el, status: "completed", conclusion: "skipped" }] }), "erken");
  // Fərq: sv və xi seçənindir — əl ilə işin fərqi onları dəyişmir (gözləyən iş sv ilə yoxlayır).
  const d0 = tmpDir(), d1 = tmpDir();
  fs.writeFileSync(path.join(d0, "state.json"), JSON.stringify({ v: {}, sv: { run: "400" }, xi: { s: {} } }));
  fs.writeFileSync(path.join(d1, "state.json"), JSON.stringify({ v: { a: 1 }, sv: { run: "777" }, xi: { s: { NBA: 1 } } }));
  assert.deepEqual(D.ferq(d0, d1).state, [{ p: ["v", "a"], v: 1 }]);
  // İş axını: baza «Vaxtdır?»-dan dərhal sonra, keşə yazan addımlar əl ilə işdə yoxdur.
  const wf = read(".github/workflows/sosial-video.yml");
  const i = wf.indexOf(`      - name: ${D.ADDIM.el}\n`);
  assert.ok(i > wf.indexOf("      - name: Vaxtdır?\n") && i < wf.indexOf("      - name: ffmpeg və şrift\n"));
  assert.match(wf.slice(i, i + 300), /if: steps\.vaxt\.outputs\.rol == 'el'/);
});
