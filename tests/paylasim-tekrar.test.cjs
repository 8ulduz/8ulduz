// Uğursuz paylaşımın avtomatik təkrarı və gündəlik sayğac (koordinator, 2026-12-03):
//   - xəta ilə getməyən şəbəkə 15 dəqiqə sonra yenidən sınanır (paylasim-tekrar.yml), ən çox 2 dəfə; Facebook növbəsinin ötürməsi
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
  fs.writeFileSync(path.join(dir, "video.json"), JSON.stringify({ cover_s: 1.5, duration: 40 }));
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
  const igList = [{ caption: `${X.title}\n\n${X.text}`, timestamp: new Date(Date.now() - 12 * 60e3).toISOString(), media_type: "VIDEO" }];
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

test("CLI tekrar: without the first attempt's result in the state it posts nothing and hands the networks to the next attempt", () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "tekrar-cli-")), out = path.join(d, "out.txt");
  const r = spawnSync(process.execPath, [path.join(root, ".github/scripts/sosial-video.cjs"), "tekrar", qovluq(), "instagram", String(PT), "1", path.join(d, "ferq.json")],
    { cwd: root, env: { PATH: process.env.PATH, VIDEO_STATE: path.join(d, "state.json"), GITHUB_OUTPUT: out, ...ENV }, encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /::warning::təkrar: ilk işin paylaşım nəticəsi \(pn \d+\) vəziyyətdə hələ yoxdur — bu cəhd keçir/);
  assert.match(fs.readFileSync(out, "utf8"), /var=0\nugursuz=instagram\n/);
  assert.ok(!fs.existsSync(path.join(d, "ferq.json")));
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

test("workflow: the posting step hands failed networks to paylasim-tekrar.yml; the retry waits 15 min, runs one at a time per first run, at most twice", () => {
  const wf = fs.readFileSync(path.join(root, ".github/workflows/sosial-video.yml"), "utf8");
  const plan = wf.slice(wf.indexOf("- name: Təkrar cəhdi planla"), wf.indexOf("- name: Nəzarətçini çağır"));
  assert.match(plan, /if: \$\{\{ !cancelled\(\) && steps\.paylas\.outputs\.ugursuz != '' && github\.ref == 'refs\/heads\/main' && \(vars\.PAYLASIM_TEKRAR \|\| '1'\) != '0' \}\}/);
  assert.match(plan, /gh workflow run paylasim-tekrar\.yml .*-f run="\$\{\{ github\.run_id \}\}" -f sebeke="\$UGURSUZ" -f pt="\$PT" -f cehd=1/);
  assert.ok(wf.indexOf("- name: Təkrar cəhdi planla") > wf.indexOf("run: node .github/scripts/sosial-video.cjs paylas video-out"));
  const y = fs.readFileSync(path.join(root, ".github/workflows/paylasim-tekrar.yml"), "utf8");
  assert.match(y, /group: paylasim-tekrar-\$\{\{ inputs\.run \}\}\n  cancel-in-progress: false/);
  assert.match(y, /if: github\.ref == 'refs\/heads\/main' && \(vars\.PAYLASIM_TEKRAR \|\| '1'\) != '0' && \(inputs\.cehd == '1' \|\| inputs\.cehd == '2'\)/);
  assert.match(y, /GOZLE_S: \$\{\{ vars\.PAYLASIM_TEKRAR_S \|\| '900' \}\}\n        run: sleep "\$GOZLE_S"/);
  assert.match(y, /run: node \.github\/scripts\/sosial-video\.cjs tekrar video-out "\$SEBEKE" "\$PT" "\$CEHD" video-durum\/ferq\.json/);
  assert.match(y, /- name: İkinci cəhd\n        if: \$\{\{ !cancelled\(\) && inputs\.cehd == '1' && steps\.tekrar\.outputs\.ugursuz != '' \}\}/);
  assert.match(y, /-f cehd=2\n/);
  assert.match(y, /name: video-durum\n          path: video-durum\/ferq\.json/);
  assert.match(y, /VIDEO_BLOK: '1'/, "nəzarətçinin blokları təkrarda da oxunur");
  assert.ok(!/actions\/cache\/save/.test(y), "təkrar keşə yazmır");
});
