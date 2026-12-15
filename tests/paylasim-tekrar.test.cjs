// Uğursuz paylaşımın avtomatik təkrarı və gündəlik sayğac (koordinator, 2026-12-03):
//   - xəta ilə getməyən şəbəkə 15 dəqiqə sonra yenidən sınanır («sonra göndər» modulu video-sonra.cjs → video-yeniden.yml), ən çox 2 dəfə; Facebook növbəsinin ötürməsi
//     (fbNovbe) və məhdudiyyət cavabı (GERI_KOD) cəhd sayılmır;
//   - eyni video iki dəfə getmir: vəziyyətdə şəbəkənin yazısı və platformanın öz siyahısı (platformaTekrar);
//   - gündəlik hesabat şəbəkə üzrə uğursuz, təkrarla alınan və yenə alınmayan paylaşımları sayır (state.pn x, tk).
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs"), os = require("os"), path = require("path"), { spawnSync } = require("child_process");
const SV = require("../.github/scripts/sosial-video.cjs");
const VDR = require("../.github/scripts/video-durum.cjs");
const QH = require("../.github/scripts/qaynar-hesabat.cjs");

const root = path.join(__dirname, "..");
const NOW = Date.parse("2026-12-03T09:00:00Z");
const X = { id: "xeber-77", tur: "xeber", title: "Tovuzda minik avtomobili ilə TIR toqquşub", text: "Tovuz rayonunda minik avtomobili ilə TIR toqquşub. Hadisə yerinə polis və təcili yardım gəlib.", link: "https://8ulduz.az/#xeber-77", publishedAt: "2026-12-03T08:40:00Z" };

// Meta Graph API: səhifə və Instagram hesabı. igXeta — Instagram konteyneri xəta verir (server və ya limit), igList — hesabın öz son postları.
function platforma({ igXeta = "", fbXeta = false, igList = [] } = {}) {
  const res = (status, body) => ({ ok: status < 400, status, json: async () => body });
  const say = { fb: 0, ig: 0 };
  let n = 0;
  const f = async (url, init = {}) => {
    const body = typeof init.body === "string" ? Object.fromEntries(new URLSearchParams(init.body)) : init.body || {};
    if (/\/1470\?fields=access_token,instagram_business_account/.test(url)) return res(200, { access_token: "PAGEtoken123456", instagram_business_account: { id: "1784" } });
    if (/\/1470\/(video_reels|videos)\?fields=description,/.test(url)) return res(200, { data: [] });
    if (/\/1784\/media\?fields=caption,/.test(url)) return res(200, { data: igList });
    if (/\/1470\/video_reels$/.test(url) && body.upload_phase === "start") return fbXeta ? res(500, { error: { message: "server" } }) : res(200, { video_id: String(700 + n++), upload_url: "https://rupload.facebook.com/video-upload/v27.0/x" });
    if (/rupload\.facebook\.com\/video-upload/.test(url)) return res(200, { success: true });
    if (/\/1470\/video_reels$/.test(url) && body.upload_phase === "finish") { say.fb++; return res(200, { success: true }); }
    if (/\/7\d\d\?fields=status/.test(url)) return res(200, { status: { video_status: "ready" } });
    if (/\/7\d\d\/comments$/.test(url)) return res(200, { id: "c1" });
    if (/\/1784\/content_publishing_limit/.test(url)) return res(200, { data: [{ quota_usage: 1, config: { quota_total: 100 } }] });
    if (/\/1784\/media$/.test(url)) {
      if (igXeta === "limit") return res(400, { error: { message: "Application request limit reached", code: 4 } });
      if (igXeta) return res(500, { error: { message: "server" } });
      return res(200, { id: String(555 + n++), uri: "https://rupload.facebook.com/ig-api-upload/v27.0/x" });
    }
    if (/rupload\.facebook\.com\/ig-api-upload/.test(url)) return res(200, { success: true });
    if (/\/55\d\?fields=status_code/.test(url)) return res(200, { status_code: "FINISHED" });
    if (/\/1784\/media_publish$/.test(url)) { say.ig++; return res(200, { id: "IG1" }); }
    if (/\/IG1\?fields=/.test(url) || /\/1784\/media\?fields=id,permalink/.test(url)) return res(200, { id: "IG1", permalink: "https://www.instagram.com/reel/IG1/", data: [{ id: "IG1", permalink: "https://www.instagram.com/reel/IG1/" }] });
    return res(404, { error: { message: "gözlənilməz " + url } });
  };
  return { f, say };
}
const ENV = { FB_PAGE_ID: "1470", FB_PAGE_TOKEN: "EAAuserTOKEN123456", VIDEO_POLL_MS: "1", VIDEO_FB_WAIT_S: "1", VIDEO_IG_WAIT_S: "1", VIDEO_IG_POLL_MS: "1", VIDEO_IG_GORUN_MS: "1", VIDEO_IG_RETRY_MS: "0" };
function qovluq(x = X) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "tekrar-"));
  fs.writeFileSync(path.join(dir, "xeber.json"), JSON.stringify(x));
  fs.writeFileSync(path.join(dir, "video.mp4"), Buffer.alloc(1000, 7));
  fs.writeFileSync(path.join(dir, "video.json"), JSON.stringify({ id: x.id, title: x.title, cover_s: 1.5, duration: 40, menbeVideo: true, klip: 1, goruntu: "Telegram" }));
  return dir;
}
const sus = () => {};
const PT = Math.floor(NOW / 1000), SONRA = NOW + 15 * 60e3;

// İlk cəhd: Facebook getdi, Instagram server xətası verdi.
async function ilkCehd(st = SV.readState("/yoxdur", NOW)) {
  const p = platforma({ igXeta: "server" });
  const r = await SV.paylas({ dir: qovluq(), env: ENV, now: NOW, state: st, fetch: p.f, log: sus });
  return { st, r, p };
}

test("first attempt: a network that failed with an error is queued for a retry and logged with its reason (pn x, xe)", async () => {
  const { st, r, p } = await ilkCehd();
  assert.deepEqual([r.posted, r.failed, r.tekrarla], [["facebook"], ["instagram"], ["instagram"]]);
  assert.equal(p.say.fb, 1);
  assert.deepEqual(st.pn[PT].x, ["instagram"]);
  assert.match(st.pn[PT].xe.instagram, /server|500/);
  assert.ok(st.facebook[X.id] && !st.instagram[X.id]);
});

test("a rate-limit answer (GERI_KOD) and a Facebook queue skip (fbNovbe) are not retried", async () => {
  const st = SV.readState("/yoxdur", NOW), p = platforma({ igXeta: "limit" });
  const r = await SV.paylas({ dir: qovluq(), env: ENV, now: NOW, state: st, fetch: p.f, log: sus });
  assert.deepEqual(r.failed, ["instagram"]);
  assert.equal(r.tekrarla, undefined, "məhdudiyyət cavabı təkrarlanmır");
  // Facebook-da son Reels 5 dəq əvvəl: video ötürülür — xəta deyil, cəhd sayılmır, pəncərə jurnalında x yoxdur.
  const st2 = SV.readState("/yoxdur", NOW), p2 = platforma();
  st2.facebook.kohne = PT - 5 * 60;
  const logs = [], r2 = await SV.paylas({ dir: qovluq(), env: ENV, now: NOW, state: st2, fetch: p2.f, log: s => logs.push(s) });
  assert.ok(logs.some(s => /facebook: video ötürülür \(Facebook: son Reels 5 dəq əvvəl/.test(s)), logs.join("\n"));
  assert.deepEqual([r2.posted, r2.failed, r2.tekrarla], [["instagram"], [], undefined]);
  assert.equal(st2.pn[PT].x, undefined);
});

test("the retry posts only to the failed network, writes into the first attempt's pn entry, and never posts the same video twice", async () => {
  const { st, p: p1 } = await ilkCehd();
  // Təkrar 1: Instagram indi işləyir. Facebook-a toxunulmur.
  const p = platforma();
  const r = await SV.paylas({ dir: qovluq(), env: ENV, now: SONRA, state: st, fetch: p.f, log: sus, tekrar: { nets: ["instagram"], pt: PT, cehd: 1 } });
  assert.deepEqual([r.posted, r.failed], [["instagram"], []]);
  assert.deepEqual([p1.say.fb + p.say.fb, p.say.ig], [1, 1], "Facebook bir dəfə, Instagram bir dəfə");
  assert.deepEqual(st.pn[PT].n, ["facebook", "instagram"]);
  assert.deepEqual(st.pn[PT].x, ["instagram"], "ilk cəhdin xətası sayğac üçün qalır");
  assert.deepEqual(st.pn[PT].tk.instagram, { c: 1, ok: 1, t: Math.floor(SONRA / 1000) });
  assert.equal(Object.keys(st.pn).length, 1, "yeni pəncərə yazısı açılmır: saat, Türkiyə payı, gecikmə videonu bir dəfə sayır");
  assert.equal(st.instagram[X.id], Math.floor(SONRA / 1000));
  // Təkrar 2 (məs. ikinci dispatch): vəziyyətdə Instagram yazısı var — heç nə göndərilmir.
  const p2 = platforma(), logs = [];
  const r2 = await SV.paylas({ dir: qovluq(), env: ENV, now: SONRA + 15 * 60e3, state: st, fetch: p2.f, log: s => logs.push(s), tekrar: { nets: ["instagram"], pt: PT, cehd: 2 } });
  assert.deepEqual([r2.posted, r2.failed, p2.say.ig, p2.say.fb], [[], [], 0, 0]);
  assert.ok(logs.some(s => /instagram: təkrar cəhd lazım deyil — video artıq paylaşılıb \(vəziyyət\)/.test(s)), logs.join("\n"));
  assert.equal(st.pn[PT].tk.instagram.s, 1);
});

test("the first attempt was in fact published (the error came after publishing): the platform's own list stops the retry", async () => {
  const { st } = await ilkCehd();
  const igList = [{ caption: `${X.title}\n\n${X.text}`, timestamp: new Date(SONRA - 12 * 60e3).toISOString(), media_type: "VIDEO" }];
  const p = platforma({ igList }), logs = [];
  const r = await SV.paylas({ dir: qovluq(), env: ENV, now: SONRA, state: st, fetch: p.f, log: s => logs.push(s), tekrar: { nets: ["instagram"], pt: PT, cehd: 1 } });
  assert.deepEqual([r.posted, r.failed, p.say.ig], [[], [], 0]);
  assert.ok(logs.some(s => /instagram: video ötürülür \(eyni başlıqlı post 12 dəq əvvəl paylaşılıb\)/.test(s)), logs.join("\n"));
  assert.deepEqual(st.pn[PT].tk.instagram, { c: 1, s: 1, t: Math.floor(SONRA / 1000) });
});

test("the retry still fails: the network stays queued for the second (last) attempt with the new error", async () => {
  const { st } = await ilkCehd();
  const p = platforma({ igXeta: "server" });
  const r = await SV.paylas({ dir: qovluq(), env: ENV, now: SONRA, state: st, fetch: p.f, log: sus, tekrar: { nets: ["instagram"], pt: PT, cehd: 1 } });
  assert.deepEqual([r.posted, r.failed, r.tekrarla], [[], ["instagram"], ["instagram"]]);
  assert.equal(st.pn[PT].tk.instagram.ok, 0);
  assert.match(st.pn[PT].tk.instagram.e, /server|500/);
  assert.deepEqual(st.pn[PT].n, ["facebook"]);
});

test("the retry's state diff is additive: the selector's copy of the entry keeps its fields and gains the network (video-durum merge)", async () => {
  const { st } = await ilkCehd();
  const evvel = JSON.parse(JSON.stringify(st));
  await SV.paylas({ dir: qovluq(), env: ENV, now: SONRA, state: st, fetch: platforma().f, log: sus, tekrar: { nets: ["instagram"], pt: PT, cehd: 1 } });
  const ops = VDR.ferqOps(evvel, st);
  // Seçənin vəziyyəti: həmin yazı + sonrakı başqa video.
  const secen = JSON.parse(JSON.stringify(evvel));
  secen.pn[PT + 600] = { n: ["instagram"], tur: "kanal" };
  VDR.tetbiq(secen, ops);
  assert.deepEqual(secen.pn[PT].n, ["facebook", "instagram"]);
  assert.deepEqual(secen.pn[PT].x, ["instagram"]);
  assert.equal(secen.pn[PT].tur, "xeber");
  assert.equal(secen.pn[PT].tk.instagram.ok, 1);
  assert.deepEqual(secen.pn[PT + 600], { n: ["instagram"], tur: "kanal" });
  assert.ok(secen.instagram[X.id] && secen.hd[X.id], "Instagram yazısı və hadisə izi");
});

test("daily report: failed posts per network — first attempt, recovered by retry, failed again, skipped, not retried", () => {
  const t = Math.floor(NOW / 1000), state = { pn: {
    [t - 3600]: { n: ["facebook", "instagram"], tur: "xeber", x: ["instagram"], xe: { instagram: "server" }, tk: { instagram: { c: 1, ok: 1, t: t - 2700 } } },
    [t - 7200]: { n: ["facebook"], tur: "x", x: ["instagram"], xe: { instagram: "media: 500 server" }, tk: { instagram: { c: 2, ok: 0, t: t - 5400, e: "media: 500 server" } } },
    [t - 9000]: { n: ["instagram"], tur: "kanal", x: ["facebook"], xe: { facebook: "(#4) Application request limit reached" } },
    [t - 9500]: { n: ["facebook"], tur: "kanal", x: ["instagram"], tk: { instagram: { c: 1, s: 1, t: t - 8600 } } },
    [t - 90000]: { n: [], tur: "xeber", x: ["facebook", "instagram"] },
    [t - 600]: { n: ["instagram"], tur: "dunya" } } };
  const L = QH.ugursuzSay(state, NOW).join("\n");
  assert.match(L, /^### Uğursuz paylaşım şəbəkə üzrə \(son 24 saat\)/);
  assert.match(L, /\| facebook \| 1 \| 0 \| 0 \| 0 \| 1 \| \(#4\) Application request limit reached \|/);
  assert.match(L, /\| instagram \| 3 \| 1 \| 1 ⚠ \| 1 \| 0 \| media: 500 server \|/);
});


// İkinci cəhdin planı «sonra göndər» modulu ilədir (video-sonra.cjs, #652; koordinator: ikinci mexanizm yoxdur): video-yeniden.yml
// həmin şəbəkə üçün 15 dəqiqə gecikmə ilə, pt və cehd ilə; ən çox 2 cəhd, eyni cəhd ikinci dəfə dispatch olunmur.
test("the plan: tekrarPlanla dispatches video-yeniden.yml for the failed network only, 15 min later, with pt and attempt; never the same attempt twice, never a third", async () => {
  const env = { GITHUB_RUN_ID: "47000000001", GH_TOKEN: "t", GITHUB_REPOSITORY: "8ulduz/8ulduz" }, sorgu = [];
  const f = async (url, o) => { sorgu.push({ url, body: JSON.parse(o.body) }); return { ok: true, status: 204 }; };
  const st = SV.readState("/yoxdur", NOW), logs = [];
  const r = await SV.tekrarPlanla({ state: st, x: X, nets: ["instagram"], pt: PT, cehd: 1, xeta: { instagram: "media: 500 server" }, env, fetch: f, log: s => logs.push(s), now: NOW });
  assert.deepEqual(r.instagram, { plan: true, gecikme: 15 });
  assert.equal(sorgu.length, 1);
  assert.match(sorgu[0].url, /\/repos\/8ulduz\/8ulduz\/actions\/workflows\/video-yeniden\.yml\/dispatches$/);
  assert.deepEqual(sorgu[0].body, { ref: "main", inputs: { run_id: "47000000001", sebeke: "instagram", gecikme_deq: "15", sonra: "true", pt: String(PT), cehd: "1" } });
  // pt və cehd jurnalda: video-yeniden-i əl ilə işlətmək üçün (koordinator, 2026-12-06 — dovşan, iş 47672080204 «skipped» oldu).
  assert.ok(logs.some(l => l.startsWith("instagram: sonra göndər — ") && l.includes(`(video-yeniden, 1-ci plan, pt ${PT}, cehd 1; səbəb: `)), logs.join("\n"));
  const e = st.sg["47000000001:instagram"];
  assert.deepEqual([e.pt, e.c, e.planC, e.e, e.title], [String(PT), 1, 1, "media: 500 server", X.title]);
  // Eyni cəhd yenidən: dispatch yoxdur.
  const r2 = await SV.tekrarPlanla({ state: st, x: X, nets: ["instagram"], pt: PT, cehd: 1, env, fetch: f, log: s => logs.push(s), now: NOW + 60e3 });
  assert.ok(r2.instagram.yox && sorgu.length === 1, JSON.stringify(r2));
  assert.ok(logs.some(s => /^instagram: 1-ci təkrar cəhd planlanmadı — FB\/IG: 1-ci cəhd artıq planlanıb/.test(s)), logs.join("\n"));
  // İkinci cəhd (video-yeniden-in FB/IG işi planlayır) — gedir; üçüncü yoxdur.
  const env2 = { ...env, GITHUB_RUN_ID: "47000000099", SONRA_RUN: "47000000001" };
  assert.deepEqual((await SV.tekrarPlanla({ state: st, x: X, nets: ["instagram"], pt: PT, cehd: 2, env: env2, fetch: f, log: sus, now: SONRA })).instagram, { plan: true, gecikme: 15 });
  assert.equal(sorgu[1].body.inputs.run_id, "47000000001", "video-yeniden-də iş — artefaktın işi (SONRA_RUN)");
  assert.equal(sorgu[1].body.inputs.cehd, "2");
  assert.ok((await SV.tekrarPlanla({ state: st, x: X, nets: ["instagram"], pt: PT, cehd: 3, env: env2, fetch: f, log: sus, now: SONRA })).instagram.yox);
  assert.equal(sorgu.length, 2, "2 cəhddən sonra dispatch yoxdur");
  // Söndürmə: VIDEO_SONRA=0.
  assert.ok((await SV.tekrarPlanla({ state: SV.readState("/yoxdur", NOW), x: X, nets: ["facebook"], pt: PT, cehd: 1, env: { ...env, VIDEO_SONRA: "0" }, fetch: f, log: sus, now: NOW })).facebook.yox);
  assert.equal(sorgu.length, 2);
  // Növbə vəziyyətdə qalır (readState sg — 4 gün): ikinci dispatch-in qarşısını başqa işin vəziyyəti də alır.
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "sg-")), file = path.join(d, "state.json");
  fs.writeFileSync(file, JSON.stringify(st));
  assert.deepEqual(SV.readState(file, SONRA).sg, st.sg);
  assert.deepEqual(SV.readState(file, NOW + 5 * 86400e3).sg, {});
});

test("CLI tekrar: without the first attempt's result in the state it posts nothing; the next attempt is planned only while attempts remain", () => {
  const a = tekrarCli({ ilkYoxdur: true, cehd: 1 });
  assert.equal(a.r.status, 0, a.r.stderr);
  assert.match(a.r.stdout, /::warning::təkrar: ilk işin paylaşım nəticəsi \(pn \d+\) vəziyyətdə hələ yoxdur — bu cəhd keçir/);
  assert.match(a.r.stdout, /instagram: 2-ci təkrar cəhd planlanmadı — iş nömrəsi yoxdur/, "iş nömrəsi olmadan (yerli) dispatch yoxdur; işdə — 2-ci cəhd");
  assert.match(a.out, /^var=0\n$/);
  assert.equal(a.ferq, null);
  assert.equal(a.iz, "");
  const b = tekrarCli({ ilkYoxdur: true, cehd: 2 });
  assert.equal(b.r.status, 1);
  assert.equal(b.iz, "");
  assert.match(b.r.stdout, /::warning::təkrar: instagram — 2 cəhddən sonra da alınmadı/);
  assert.doesNotMatch(b.r.stdout, /təkrar cəhd planlanmadı/, "üçüncü cəhd planlanmır");
});

test("workflow: «Paylaş» plans the retry through video-sonra.cjs (no own retry workflow); video-yeniden.yml's FB/IG job waits, runs «tekrar», ships the state diff", () => {
  const wf = fs.readFileSync(path.join(root, ".github/workflows/sosial-video.yml"), "utf8");
  assert.ok(!/Təkrar cəhdi planla|paylasim-tekrar\.yml/.test(wf), "ikinci mexanizm yoxdur");
  assert.ok(!fs.existsSync(path.join(root, ".github/workflows/paylasim-tekrar.yml")));
  const y = fs.readFileSync(path.join(root, ".github/workflows/video-yeniden.yml"), "utf8"), meta = y.slice(y.indexOf("\n  meta:\n"));
  assert.ok(meta.includes("  meta:\n    if: always() && !cancelled() && github.ref == 'refs/heads/main' && (needs.tesdiq-kilid.result == 'success' || ((inputs.sebeke == 'facebook' || inputs.sebeke == 'instagram') && (inputs.cehd == '1' || inputs.cehd == '2') && inputs.pt != ''))\n"));
  assert.match(meta, /actions: write/);
  assert.match(meta, /group: video-yeniden-meta-\$\{\{ inputs\.run_id \}\}\n      cancel-in-progress: false/);
  assert.match(meta, /sleep \$\(\(d \* 60\)\)/);
  assert.match(meta, /            \.github\/scripts\/video-sonra\.cjs\n/);
  assert.match(meta, /run-id: \$\{\{ inputs\.run_id \}\}/);
  assert.match(meta, /SONRA_RUN: \$\{\{ inputs\.run_id \}\}/);
  for (const [workflow, id, command] of [
    [wf, "paylas", "paylas video-out"],
    [meta, "tekrar", 'tekrar video-out "$SEBEKE" "$PT" "$CEHD" video-durum/ferq.json'],
  ]) {
    const step = workflow.split("        id: " + id + "\n")[1].split("\n      - ")[0];
    assert.match(step, /VIDEO_SONRA: \$\{\{ vars\.VIDEO_SONRA \}\}/);
    assert.match(step, /GH_TOKEN: \$\{\{ github\.token \}\}/);
    assert.match(step, /VIDEO_V2_CANLI: \$\{\{ vars\.VIDEO_V2_CANLI \}\}/);
    assert.match(step, /run: \|\n +rejim=.*git show origin\/video-v2-durum:\.github\/video-v2-rejim/);
    const guard = 'if [ "$rejim" = canli ]; then export VIDEO_V2_CANLI=1; fi';
    const lines = step.split("\n").map(s => s.trim());
    const i = lines.indexOf(guard);
    assert.ok(i >= 0);
    assert.equal(lines[i + 1], "node .github/scripts/sosial-video.cjs " + command);
  }
  assert.match(meta, /name: video-durum\n          path: video-durum\/ferq\.json/);
  assert.match(meta, /VIDEO_BLOK: '1'/, "nəzarətçinin blokları təkrarda da oxunur");
  assert.ok(!/actions\/cache\/save/.test(meta), "təkrar keşə yazmır");
});

// Tək açarın sıfırlanması (koordinator, 2026-12-06; video-yeniden.yml «sifirla»): dovşanın 15 s-lik sınaq parçası Instagram-da dərc olundu,
// vəziyyət tam videonu «artıq paylaşılıb» sayır. Post platformadan silinəndən sonra açar null fərqi ilə təmizlənir.
test("sifirla: the null diff removes only that key when merged; other keys and networks stay", () => {
  const st = SV.readState("/yoxdur", NOW);
  st.instagram = { [X.id]: PT - 60, diger: PT - 120 };
  st.facebook = { [X.id]: PT - 60 };
  st.pn = { [PT]: { n: ["facebook", "instagram"], tur: "xeber" } };
  const evvel = JSON.parse(JSON.stringify(st)), logs = [];
  assert.deepEqual(SV.vezSifirla(st, ["instagram"], X.id, s => logs.push(s)), ["instagram"]);
  assert.match(logs.join("\n"), /^instagram: vəziyyətdəki yazı sıfırlandı \(sifirla\)/);
  const ops = VDR.ferqOps(evvel, st);
  assert.deepEqual(ops, [{ p: ["instagram", X.id], v: null }], "fərqdə yalnız bu açar");
  // Seçən birləşdirir (tetbiq), sonra vəziyyəti oxuyan hər iş (readState) null açarı atır.
  const baza = VDR.tetbiq(JSON.parse(JSON.stringify(evvel)), ops);
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "sifirla-")), file = path.join(d, "state.json");
  fs.writeFileSync(file, JSON.stringify(baza));
  const s2 = SV.readState(file, NOW);
  assert.deepEqual(s2.instagram, { diger: PT - 120 });
  assert.deepEqual(s2.facebook, { [X.id]: PT - 60 }, "başqa şəbəkəyə toxunulmur");
  assert.deepEqual(s2.pn, evvel.pn);
  // Yazısı olmayan şəbəkə, boş id — heç nə.
  assert.deepEqual(SV.vezSifirla(st, ["instagram", "tiktok"], "yoxdur", sus), []);
  assert.deepEqual(SV.vezSifirla(st, ["facebook"], "", sus), []);
  assert.equal(st.facebook[X.id], PT - 60);
});

// CLI: real «tekrar» əmri, saxta Graph API ilə (--require; şəbəkəyə çıxış yoxdur). Saat — real saatdan (CLI Date.now() oxuyur): pn açarı
// və postun vaxtı ona nisbətən qurulur, sabit tarix yoxdur.
function saxtaGraph(iz, igList, marker, rejim) {
  const fs = require("fs");
  // Əmrin öz prosesində rejim faylını modelləşdiririk. Repo canlı rejimdə qalır.
  const oxu = fs.readFileSync;
  fs.readFileSync = (file, ...args) => file === marker ? rejim : oxu(file, ...args);
  const res = (status, body) => ({ ok: status < 400, status, json: async () => body, text: async () => JSON.stringify(body), headers: { get: () => null } });
  globalThis.fetch = async (url, init = {}) => {
    fs.appendFileSync(iz, `${init.method || "GET"} ${url}\n`);
    if (/\/1470\?fields=access_token,instagram_business_account/.test(url)) return res(200, { access_token: "PAGEtoken123456", instagram_business_account: { id: "1784" } });
    if (/\/1784\/media\?fields=caption,/.test(url)) return res(200, { data: igList });
    return res(404, { error: { message: `gözlənilməz ${url}` } });
  };
}
function tekrarCli({ sifirla, igList = [], ilkYoxdur = false, cehd = 2, rejim = "quru", canli = "" }) {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "sifirla-cli-")), out = path.join(d, "out.txt"), iz = path.join(d, "iz.txt");
  const pt = Math.floor(Date.now() / 1000) - 600, st = { pn: { [pt]: { n: ["facebook", "instagram"], tur: "xeber" } }, instagram: { [X.id]: pt, diger: pt }, facebook: { [X.id]: pt } };
  if (!ilkYoxdur) fs.writeFileSync(path.join(d, "state.json"), JSON.stringify(st));
  const args = [iz, igList, path.join(root, ".github/video-v2-rejim"), rejim];
  fs.writeFileSync(path.join(d, "graph.cjs"), "(" + saxtaGraph + ")(..." + JSON.stringify(args) + ");");
  const env = { PATH: process.env.PATH, VIDEO_STATE: path.join(d, "state.json"), GITHUB_OUTPUT: out, VIDEO_V2_CANLI: canli, ...ENV, ...(sifirla ? { VIDEO_SIFIRLA: "1" } : {}) };
  const r = spawnSync(process.execPath, ["--require", path.join(d, "graph.cjs"), path.join(root, ".github/scripts/sosial-video.cjs"), "tekrar", qovluq(), "instagram", String(pt), String(cehd), path.join(d, "ferq.json")], { cwd: root, env, encoding: "utf8" });
  const fq = path.join(d, "ferq.json");
  return { r, out: fs.existsSync(out) ? fs.readFileSync(out, "utf8") : "", iz: fs.existsSync(iz) ? fs.readFileSync(iz, "utf8") : "", ferq: fs.existsSync(fq) ? JSON.parse(fs.readFileSync(fq, "utf8")) : null };
}

test("V2 canlıdırsa köhnə təkrar hətta sifirla ilə də vəziyyəti dəyişmir və Graph sorğusu göndərmir", () => {
  for (const mode of [{ rejim: "canli" }, { canli: "1" }]) {
    const a = tekrarCli({ ...mode, sifirla: true });
    assert.equal(a.r.status, 0, a.r.stderr);
    assert.match(a.r.stdout, /video v2 canlıdır — köhnə sistem paylaşmır/);
    assert.equal(a.iz, "");
    assert.equal(a.ferq, null);
    assert.equal(a.out, "");
  }
});

test("CLI tekrar without sifirla: unchanged — the state's entry stops it, no Graph call, no null in the diff", () => {
  const a = tekrarCli({ sifirla: false, igList: [] });
  assert.equal(a.r.status, 0, a.r.stderr);
  assert.match(a.r.stdout, /instagram: təkrar cəhd lazım deyil — video artıq paylaşılıb \(vəziyyət\)/);
  assert.doesNotMatch(a.r.stdout, /sıfırlandı/);
  assert.equal(a.iz, "", "Graph API-yə sorğu yoxdur");
  assert.ok(!(a.ferq?.state || []).some(op => op.v === null), JSON.stringify(a.ferq));
});

test("CLI tekrar with sifirla: the key is reset in the diff, but the platform's own list still stops the same title (post not deleted)", () => {
  const igList = [{ caption: `${X.title}\n\n${X.text}`, timestamp: new Date(Date.now() - 12 * 60e3).toISOString(), media_type: "VIDEO" }];
  const a = tekrarCli({ sifirla: true, igList });
  assert.equal(a.r.status, 0, a.r.stderr);
  assert.match(a.r.stdout, /instagram: vəziyyətdəki yazı sıfırlandı \(sifirla\)/);
  assert.doesNotMatch(a.r.stdout, /artıq paylaşılıb \(vəziyyət\)/, "vəziyyət yoxlaması keçilir");
  assert.match(a.r.stdout, /instagram: video ötürülür \(eyni başlıqlı post 12 dəq əvvəl paylaşılıb\)/);
  assert.ok(!/POST /.test(a.iz) && !/\/1784\/media(\?access|$)/m.test(a.iz), `yükləmə yoxdur:\n${a.iz}`);
  assert.deepEqual(a.ferq.state.filter(op => op.v === null), [{ p: ["instagram", X.id], v: null }]);
  assert.ok(!a.ferq.state.some(op => op.p[0] === "facebook"), "Facebook-a toxunulmur");
});

test("workflow: video-yeniden «sifirla» is a boolean (default false) that reaches only the FB/IG «tekrar» step", () => {
  const y = fs.readFileSync(path.join(root, ".github/workflows/video-yeniden.yml"), "utf8");
  assert.match(y, /\n      sifirla:\n        description: "[^"]+"\n        type: boolean\n        default: false\n/);
  assert.equal(y.match(/VIDEO_SIFIRLA/g).length, 1);
  assert.match(y, /CEHD: \$\{\{ inputs\.cehd \}\}\n          VIDEO_SIFIRLA: \$\{\{ inputs\.sifirla && '1' \|\| '' \}\}\n          SONRA_RUN:/);
});
