// 2026-12-02: eyni hava videosu («Hava proqnozu, 3 dekabr: Bakıda yağış, +4°…+8°») Facebook-a 4, Instagram-a 8 dəfə getdi (sahib: «bu gün
// hesablara 4 eyni hava videosu getmişdi»). Kök: GitHub-un Actions insidenti zamanı (16:26–19:12 UTC) növbənin süzgəcli siyahısı
// (runs?status=in_progress) gedən seçəni göstərmədi — 16:34:59-dan «Xəbər seç»-də olan iş 46924687021 16:35:18-də başlayan 46926820083-ə
// görünmədi; o və sonrakı hər iş seçən oldu, hamısı eyni keşdən (sosial-video-46921269087-1, bu günün hava qeydi yox) başladı və 20:45-də
// hava videosunu hazırladı. Hər seçən növbəti işi də özü başlatdı (~80 iş). Burada: iki paralel iş eyni vəziyyətlə — yalnız biri seçir və
// paylaşır; platformanın öz siyahısı (vəziyyətdən asılı olmayan yoxlama) ikinci hava videosunu saxlayır. Şəbəkə yoxdur: API-lər saxtadır.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs"), os = require("os"), path = require("path");
const D = require("../.github/scripts/video-durum.cjs");
const SV = require("../.github/scripts/sosial-video.cjs");

const T = Date.parse("2026-12-02T16:35:18Z");
const ENV = (me, x = {}) => ({ GITHUB_RUN_ID: String(me), GH_TOKEN: "t", EVENT: "workflow_dispatch", VIDEO_PAYLAS: "1", ...x });
const cavab = (body, status = 200) => ({ ok: status >= 200 && status < 300, status, json: async () => body, headers: { get: () => null } });
const job = (bas, hal) => ({ name: "video (avto)", status: "in_progress", started_at: new Date(bas).toISOString(), steps: [
  { name: "Vaxtdır?", status: "completed" }, { name: "Əl ilə seçimin bazası", status: "completed", conclusion: "skipped" },
  { name: "Növbəni gözlə", status: "completed" },
  { name: "Xəbər seç", status: hal === "erken" ? "pending" : hal === "secir" ? "in_progress" : "completed" },
  { name: "Seçimi saxla", status: hal === "kecdi" ? "completed" : "pending" } ] });
// GitHub API, insident anındakı kimi: süzgəcli siyahı boşdur (köhnə görünüş), süzgəcsiz siyahıda işlər var. isler: { id: [başlama, hal] | null }
// (null — işin video addımları hələ görünmür). gizli: süzgəcsiz siyahıda da olmayan işlər.
function github(isler, { gizli = [] } = {}) {
  const asked = [];
  const f = async (url, o = {}) => {
    asked.push(`${o.method || "GET"} ${url}`);
    if (/status=in_progress/.test(url)) return cavab({ workflow_runs: [] });
    if (/\/runs\?branch=main&per_page=100$/.test(url)) return cavab({ workflow_runs: Object.keys(isler).filter(id => !gizli.includes(id))
      .map(id => ({ id: Number(id), event: "workflow_dispatch", status: "in_progress", created_at: new Date(T).toISOString() })) });
    const m = url.match(/\/runs\/(\d+)\/jobs/);
    if (m) return cavab({ jobs: isler[m[1]] ? [job(...isler[m[1]])] : [] });
    if (/dispatches$/.test(url)) return cavab(null, 204);
    throw new Error(`gözlənilməz ${url}`);
  };
  return { f, asked };
}

test("2026-12-02 regression: the picker 46924687021 (in «Xəbər seç» since 16:34:59) is seen by 46926820083 at 16:35:18 — it waits instead of picking; the stale filtered list is not used", async () => {
  D._sifirla();
  const g = github({ 46924687021: [Date.parse("2026-12-02T16:20:58Z"), "secir"], 46926820083: [Date.parse("2026-12-02T16:35:11Z"), "erken"] });
  const r = await D.rolTap({ env: ENV(46926820083), fetch: g.f, log: () => {} });
  assert.equal(r.rol, "gozle");
  assert.equal(r.run, "46924687021");
  assert.ok(!g.asked.some(s => /status=in_progress/.test(s)), "süzgəcli siyahı (insidentdə köhnə idi) soruşulmur");
});

test("queue view: when this run itself is not in GitHub's list the view is stale — the run does not pick, does not start another run, and its in-loop check fails without stopping", async () => {
  D._sifirla();
  const g = github({ 46924687021: [T - 600e3, "secir"], 46926820083: [T, "erken"] }, { gizli: ["46924687021", "46926820083"] });
  const logs = [];
  const r = await D.rolTap({ env: ENV(46926820083), fetch: g.f, log: s => logs.push(s), gozleMs: 0 });
  assert.equal(r.rol, "artiq");
  assert.ok(logs.some(s => /növbənin görünüşü köhnədir/.test(s)));
  D._sifirla();
  assert.equal(await D.novbeYarat({ env: ENV(46926820083), fetch: g.f, log: () => {} }), false);
  assert.ok(!g.asked.some(s => s.startsWith("POST")), "köhnə görünüşdə növbəti iş başladılmır (fırtına olmasın)");
  D._sifirla();
  const q = await D.tesdiq({ env: ENV(46926820083), fetch: g.f });
  assert.equal(q.ok, false); assert.equal(q.dayan, false); assert.match(q.sebeb, /köhnədir/);
  // Gedən, amma video işi hələ görünməyən iş sakit ötürülmür: halı bilinmir — ondan sonra başlayan iş seçmir.
  D._sifirla();
  const g2 = github({ 400: null, 500: [T, "erken"] });
  assert.equal((await D.rolTap({ env: ENV(500), fetch: g2.f, log: () => {} })).rol, "artiq");
});

test("two parallel runs with the same state: only one picks — the older keeps picking, the newer skips the check at once and stops on the second check without writing the cache", async () => {
  D._sifirla();
  const isler = { 46924687021: [T - 600e3, "secir"], 46926820083: [T, "secir"] };
  const g = github(isler);
  assert.deepEqual(await D.tesdiq({ env: ENV(46924687021), fetch: g.f }), { ok: true });
  D._sifirla();
  const q1 = await D.tesdiq({ env: ENV(46926820083), fetch: g.f });
  assert.equal(q1.ok, false); assert.equal(q1.dayan, false, "bir anlıq ziddiyyət — bu yoxlamada seçim yoxdur, iş dayanmır");
  assert.match(q1.sebeb, /iş 46924687021 də seçir/);
  const q2 = await D.tesdiq({ env: ENV(46926820083), fetch: g.f });
  assert.equal(q2.dayan, true, "ziddiyyət qalır — iş çıxır");
  // Köhnə seçən seçimini saxlayıb montaja keçəndə ziddiyyət yoxdur.
  D._sifirla();
  isler[46924687021][1] = "kecdi";
  assert.deepEqual(await D.tesdiq({ env: ENV(46926820083), fetch: g.f }), { ok: true });
  // Əl ilə iş və növbəsiz iş (önizləmə, PR) yoxlanmır.
  assert.deepEqual(await D.tesdiq({ env: ENV(1, { VIDEO_TUR: "hava" }), fetch: async () => { throw new Error("sorğu olmamalıdır"); } }), { ok: true });
  assert.deepEqual(await D.tesdiq({ env: ENV(1, { VIDEO_PAYLAS: "0" }), fetch: async () => { throw new Error("sorğu olmamalıdır"); } }), { ok: true });
  // «Xəbər seç»: təsdiq hər yoxlamadan əvvəl, novbeYarat yalnız təsdiqdən sonra; ziddiyyətdə keşə yazılmır (novbe=pozuldu).
  const sv = fs.readFileSync(path.join(__dirname, "../.github/scripts/sosial-video.cjs"), "utf8");
  assert.match(sv, /const tq = canli \? await VDR\.tesdiq\(\) : \{ ok: true \};\n\s+if \(!tq\.ok\) \{[^\n]*clearTimeout\(secDivar\); output\("novbe", "pozuldu"\); return; \}\n\s+if \(n === 1 && io\.on && canli && tq\.ok\) await VDR\.novbeYarat/);
  assert.match(sv, /x = tq\.ok \? await ortukluSec\(args, \{ log: yaz \}\) : null;/);
  // Gözləyən işin «secen» çıxışı (VIDEO_SECEN) yenə yazılır — #553-də şərhin içində qalmışdı.
  const vd = fs.readFileSync(path.join(__dirname, "../.github/scripts/video-durum.cjs"), "utf8");
  assert.match(vd, /\n\s+output\("s", String\(r\.s\)\); output\("secen", r\.secen \|\| ""\);/);
});

test("Növbə təsdiqlənməyəndə birbaşa və ehtiyat seçimlər fayl endirmir, keşə yazmır", t => {
  const { spawnSync } = require("node:child_process");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "novbe-"));
  t.after(() => fs.rmSync(dir, {recursive:true,force:true}));
  const root = path.join(__dirname, ".."), mock = path.join(dir, "api.cjs");
  fs.writeFileSync(mock, 'global.fetch = async () => Response.json({workflow_runs:[]});');
  const state = path.join(dir, "state.json"), out = path.join(dir, "out"), dest = path.join(dir, "video");
  const initial = JSON.stringify({sv:{run:"399",t:1}});
  fs.writeFileSync(state, initial);
  const env = { ...ENV(500), VIDEO_STATE:state, VIDEO_LAZIM:"var", GITHUB_OUTPUT:out };
  for (const cmd of ["sec","sec-ehtiyat"]) {
    fs.writeFileSync(out, "");
    const r = spawnSync(process.execPath, ["--require", mock, ".github/scripts/sosial-video.cjs", cmd, path.join(dir,"news.json"), dest],
      { cwd:root, encoding:"utf8", env, timeout:5000 });
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /növbənin görünüşü köhnədir/);
    assert.equal(fs.readFileSync(out,"utf8").trim(), "novbe=pozuldu");
    assert.equal(fs.readFileSync(state,"utf8"), initial);
    assert.ok(!fs.existsSync(dest), "birbaşa seçimə başlamır");
  }
  const wf = fs.readFileSync(path.join(root, ".github/workflows/sosial-video.yml"), "utf8");
  assert.match(wf, /! grep -qx 'novbe=pozuldu' "\$GITHUB_OUTPUT"; then\n\s+echo .*\n\s+timeout "\$qalan" node .* sec-ehtiyat/);
});

// --- Platformanın öz siyahısı -------------------------------------------------------------------------------------------------
const NOW = Date.parse("2026-12-02T16:47:00Z");
const HAVA = { tur: "hava", id: "hava-2026-12-03", gun: "2026-12-02", title: "Hava proqnozu, 3 dekabr: Bakıda yağış, +4°…+8°",
  text: "Sabah Bakıda yağış gözlənilir. Temperatur gecə +4°, gündüz +8° olacaq.", link: "https://8ulduz.az/bolme/hava/", hashtags: ["hava"] };
const post = (deqEvvel, metn) => ({ t: NOW - deqEvvel * 60e3, metn });

test("platform check: the same day's weather video on our own page is a repeat even with other numbers; another day, older than 24 h or another title is not", () => {
  assert.match(SV.platformaTekrar(HAVA, [post(1, `${HAVA.title}\n\n${HAVA.text}`)], NOW), /^eyni başlıqlı post 1 dəq əvvəl paylaşılıb$/);
  assert.match(SV.platformaTekrar(HAVA, [post(3, "Hava proqnozu, 3 dekabr: Bakıda buludlu, +5°…+9°\n\nMətn")], NOW), /^bu günün hava videosu \(«Hava proqnozu, 3 dekabr: Bakıda buludlu/);
  // Instagram: mətnin ilk sətri abunə çağırışı ola bilər.
  assert.match(SV.platformaTekrar(HAVA, [post(2, `🔔 @8ulduz.az — abunə ol, vacib xəbəri qaçırma\n${HAVA.title}\n\nMətn`)], NOW), /eyni başlıqlı post/);
  assert.equal(SV.platformaTekrar(HAVA, [post(60, "Hava proqnozu, 2 dekabr: Bakıda küləkli, +6°…+10°")], NOW), "");
  assert.equal(SV.platformaTekrar(HAVA, [post(25 * 60, `${HAVA.title}`)], NOW), "", "24 saatdan köhnə");
  assert.equal(SV.platformaTekrar(HAVA, [post(5, "Bakıda yeni metro stansiyası açılıb\n\nMətn"), { t: NaN, metn: HAVA.title }], NOW), "");
  assert.equal(SV.platformaTekrar(HAVA, [], NOW), "");
});

test("platform check: the Sarıyer ship (runs 46874390825 and 46876252970) — the second video is a repeat of the first one already on the platform", () => {
  const birinci = "Azərbaycanlıların da olduğu gəmidə təhlükəli anlar\n\nİstanbulun Sarıyer rayonunda güclü fırtına səbəbindən hərəkət istiqamətini itirən Alya Beren adlı quru yük gəmisi saya oturub. Gəminin 7-si Azərbaycan vətəndaşı olmaqla 10 nəfərlik heyəti təxliyə üçün kömək istəyib.\n\nƏtraflı: 8ulduz.az";
  const ikinci = { id: "c193a309525ccd4a", tur: "xeber", title: "Azərbaycanlıların olduğu gəmi fırtınaya düşdü",
    text: "İstanbulun Sarıyer rayonunun Kilyos sahillərində fırtına səbəbindən yük gəmisi sahilə oturub. Uzunluğu 78 metr olan Alya Beren adlı quru yük gəmisi Ukraynanın İzmail limanından İtaliyanın Oristano limanına taxıl daşıyırmış." };
  assert.match(SV.platformaTekrar(ikinci, [post(15, birinci)], NOW), /^platformada eyni hadisədən video 15 dəq əvvəl «Azərbaycanlıların da olduğu gəmidə təhlükəli anlar» getdi/);
  assert.equal(SV.platformaTekrar(ikinci, [post(15, birinci)], NOW, { VIDEO_HADISE: "0" }), "");
});

// Meta Graph API: səhifənin və hesabın postları bir yerdədir (iki iş eyni platformanı görür). duzaq(n): n-ci yükləmə zamanı başqa iş eyni
// videonu dərc edir (yarış — yoxlama dərcdən dərhal əvvəl təkrarlanmalıdır).
function platforma() {
  const fb = [], ig = [], konteyner = {}, duzaq = [];
  let n = 0, yukleme = 0;
  const res = (status, body) => ({ ok: status < 400, status, json: async () => body });
  const f = async (url, init = {}) => {
    const body = typeof init.body === "string" ? Object.fromEntries(new URLSearchParams(init.body)) : init.body;
    const vaxt = new Date(NOW).toISOString();
    if (/\/1470\?fields=access_token,instagram_business_account/.test(url)) return res(200, { access_token: "PAGEtoken123456", instagram_business_account: { id: "1784" } });
    if (/\/1470\/(video_reels|videos)\?fields=description,created_time/.test(url)) return res(200, { data: fb.map(p => ({ description: p.metn, created_time: vaxt })) });
    if (/\/1784\/media\?fields=caption,timestamp/.test(url)) return res(200, { data: ig.map(p => ({ caption: p.metn, timestamp: vaxt })) });
    if (/\/1784\/media\?fields=id,permalink/.test(url)) return res(200, { data: ig.map(p => ({ id: p.id, permalink: `https://www.instagram.com/reel/${p.id}/`, caption: p.metn, timestamp: new Date().toISOString() })) });
    if (/\/1470\/video_reels$/.test(url) && body.upload_phase === "start") return res(200, { video_id: String(700 + n++), upload_url: "https://rupload.facebook.com/video-upload/v27.0/x" });
    if (/rupload\.facebook\.com/.test(url)) { if (duzaq.includes(++yukleme)) { fb.push({ metn: `${HAVA.title}\n\nbaşqa iş` }); ig.push({ id: "BASQA", metn: `${HAVA.title}\n\nbaşqa iş` }); } return res(200, { success: true }); }
    if (/\/1470\/video_reels$/.test(url) && body.upload_phase === "finish") { fb.push({ metn: body.description }); return res(200, { success: true }); }
    if (/\/7\d\d\?fields=status/.test(url)) return res(200, { status: { video_status: "ready" } });
    if (/\/7\d\d\/comments$/.test(url)) return res(200, { id: "c1" });
    if (/\/1784\/content_publishing_limit/.test(url)) return res(200, { data: [{ quota_usage: 1, config: { quota_total: 100 } }] });
    if (/\/1784\/media$/.test(url)) { const id = String(555 + n++); konteyner[id] = body.caption; return res(200, { id, uri: `https://rupload.facebook.com/ig-api-upload/v27.0/${id}` }); }
    if (/\/55\d\?fields=status_code/.test(url)) return res(200, { status_code: "FINISHED" });
    if (/\/1784\/media_publish$/.test(url)) { const id = `IG${ig.length + 1}`; ig.push({ id, metn: konteyner[body.creation_id] }); return res(200, { id }); }
    return res(404, { error: { message: "gözlənilməz " + url } });
  };
  return { f, fb, ig, duzaq };
}
const ENVP = { FB_PAGE_ID: "1470", FB_PAGE_TOKEN: "EAAuserTOKEN123456", VIDEO_POLL_MS: "1", VIDEO_FB_WAIT_S: "1", VIDEO_IG_WAIT_S: "1", VIDEO_IG_POLL_MS: "1", VIDEO_IG_GORUN_MS: "1" };
function havaQovlugu() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "hava-"));
  fs.writeFileSync(path.join(dir, "xeber.json"), JSON.stringify(HAVA));
  fs.writeFileSync(path.join(dir, "video.mp4"), Buffer.alloc(1000, 7));
  fs.writeFileSync(path.join(dir, "video.json"), JSON.stringify({ cover_s: 1.5, duration: 40 }));
  return dir;
}

test("two runs with the same state post the same weather video: only the first one reaches Facebook and Instagram — the second sees our own post and skips, without the state knowing", async () => {
  const p = platforma(), st = () => SV.readState("/yoxdur", NOW);
  const logs = [];
  const a = await SV.paylas({ dir: havaQovlugu(), env: ENVP, now: NOW, state: st(), fetch: p.f, log: s => logs.push(s) });
  assert.deepEqual(a.posted, []);
  assert.ok(logs.some(s => /real görüntüsü yoxdur/.test(s)), logs.join("\n"));
  assert.equal(p.fb.length, 0);
  assert.equal(p.ig.length, 0);
});

test("race: another run publishes the same weather video while ours is uploading — the check right before publishing stops ours", async () => {
  const p = platforma();
  const logs = [], r = await SV.paylas({ dir: havaQovlugu(), env: { ...ENVP, VIDEO_PAYLAS_PARALEL: "0" }, now: NOW, state: SV.readState("/yoxdur", NOW), fetch: p.f, log: s => logs.push(s) });
  assert.deepEqual(r.posted, []);
  assert.ok(logs.some(s => /real görüntüsü yoxdur/.test(s)));
  assert.equal(p.fb.length, 0);
  assert.equal(p.ig.length, 0);
});

test("platform list cannot be read: a weather graphic still does not post", async () => {
  const p = platforma(), f = async (url, o) => (/fields=description,created_time|fields=caption,timestamp/.test(url) ? { ok: false, status: 500, json: async () => ({ error: { message: "x" } }) } : p.f(url, o));
  const logs = [], r = await SV.paylas({ dir: havaQovlugu(), env: ENVP, now: NOW, state: SV.readState("/yoxdur", NOW), fetch: f, log: s => logs.push(s) });
  assert.deepEqual(r.posted, []);
  assert.ok(logs.some(s => /real görüntüsü yoxdur/.test(s)));
});
