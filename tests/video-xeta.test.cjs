// Video işlərinin uğursuzluqları: qapı rəddi və ya real xəta (2026-12-03 auditi, boşluq 10; .github/scripts/video-xeta.cjs). 7 gündə 54 qırmızı
// video işinin 43-ü qapının rəddi idi — real xətalar (Instagram ProcessingFailed, Facebook 403) onların arasında itirdi. İş axınına toxunulmur:
// təsnifat qırmızı işin düşdüyü addıma görədir. Şəbəkə yoxdur.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"), path = require("node:path");
const VX = require("../.github/scripts/video-xeta.cjs");

const job = (name, addim, conclusion = "failure") => ({ name, conclusion, steps: [{ name: "ffmpeg və şrift", conclusion: "success" }, ...(addim ? [{ name: addim, conclusion: "failure" }] : [])] });

test("video xətaları: the failed step decides — gates are rejections, posting/setup/upload failures are real errors", () => {
  for (const a of ["Videonu yoxla", "Real kadr (bağlı qapı)", "Yad örtük (bağlı qapı)", "Montaj qapısı (bağlı qapı)"]) assert.equal(VX.tesnif([job("video (avto)", a)]).nov, "qapi", a);
  // «Video hazırla» 2026-12-06-dan qapı deyil: qəsdən rədd «Montaj qapısı»dadır, montajın düşməsi həqiqi xətadır (ffmpeg, çöküş).
  for (const a of ["Video hazırla", "Paylaş", "ffmpeg və şrift", "Xəbər seç", "Səs modeli"]) assert.equal(VX.tesnif([job("video (avto)", a)]).nov, "xeta", a);
  assert.deepEqual(VX.tesnif([job("video (avto)", null, "success"), job("tiktok / post", "Paylaş")]), { nov: "xeta", addim: "Paylaş", is: "tiktok / post" }, "TikTok/YouTube yükləməsi də real xətadır");
  assert.equal(VX.tesnif([job("video (avto)", null)]).nov, "bilinmir", "düşən addım yoxdur (vaxt həddi) — real sayılır");
});

test("video xətaları: two real errors in the hour open the health issue; gate rejections alone never do — unless one gate keeps rejecting", () => {
  const x = (nov, addim, i) => ({ run: 100 + i, link: `https://github.com/8ulduz/8ulduz/actions/runs/${100 + i}`, t: `2026-12-03T10:${String(10 + i).padStart(2, "0")}:00Z`, nov, addim, is: "video (avto)" });
  const qapilar = Array.from({ length: 5 }, (_, i) => x("qapi", i % 2 ? "Videonu yoxla" : "Yad örtük (bağlı qapı)", i));
  assert.equal(VX.hokm(qapilar).problem, "", "5 qapı rəddi: nasazlıq yoxdur");
  assert.equal(VX.hokm([...qapilar, x("xeta", "Paylaş", 9)]).problem, "", "bir real xəta: hələ yox (təsadüfi)");
  const h = VX.hokm([...qapilar, x("xeta", "Paylaş", 9), x("bilinmir", "", 8)]);
  assert.equal(h.xeta, 2);
  assert.match(h.problem, /^Son 60 dəqiqədə 2 video işi real xəta ilə düşüb \(qapı rəddi sayılmır\):\n- 10:19 UTC — video \(avto\): Paylaş — https:\/\/github\.com\/8ulduz\/8ulduz\/actions\/runs\/109/);
  assert.match(h.problem, /Qapı rəddi \(video tələbə uyğun deyil — nasazlıq deyil\): 5/);
  const eyni = Array.from({ length: 6 }, (_, i) => x("qapi", "Montaj qapısı (bağlı qapı)", i));
  assert.match(VX.hokm(eyni).problem, /Eyni qapı 60 dəqiqədə 6 və ya çox dəfə rədd edib — qapının özü yoxlanmalıdır: Montaj qapısı \(bağlı qapı\) \(6\)/);
});

test("video xətaları: one run — only the window's failed main runs are read, the health issue opens and later closes itself", async () => {
  const NOW = Date.parse("2026-12-03T11:00:00Z"), iso = m => new Date(NOW - m * 60e3).toISOString();
  const run = (id, o = {}) => ({ id, event: "workflow_dispatch", conclusion: "failure", updated_at: iso(10), html_url: `https://x/${id}`, ...o });
  let runs = [run(1), run(2), run(3), run(4, { event: "pull_request" }), run(5, { updated_at: iso(90) }), run(6, { conclusion: "success" })];
  const jobs = { 1: [job("video (avto)", "Paylaş")], 2: [job("video (avto)", "Yad örtük (bağlı qapı)")], 3: [job("youtube / post", "Yüklə")] };
  const st = { aciq: [], acildi: [], baglandi: [], sorgu: [] };
  const f = async (u, o = {}) => {
    const yol = u.replace(/^https:\/\/api\.github\.com\/repos\/8ulduz\/8ulduz/, "");
    st.sorgu.push(`${o.method || "GET"} ${yol}`);
    const ok = j => ({ ok: true, status: 200, json: async () => j });
    if (yol.startsWith("/actions/workflows/sosial-video.yml/runs")) return ok({ workflow_runs: runs });
    const m = yol.match(/^\/actions\/runs\/(\d+)\/jobs/); if (m) return ok({ jobs: jobs[m[1]] });
    if (yol.startsWith("/issues?state=open")) return ok(st.aciq);
    if (yol === "/issues" && o.method === "POST") { const b = JSON.parse(o.body); st.acildi.push(b); st.aciq.push({ number: 7, title: b.title }); return ok({ number: 7 }); }
    if (/\/comments$/.test(yol)) return ok({});
    if (/^\/issues\/\d+$/.test(yol)) { st.baglandi.push(yol); st.aciq = []; return ok({}); }
    throw new Error(`gözlənilməz: ${u}`);
  };
  const env = { GH_TOKEN: "t" }, logs = [];
  const r = await VX.yoxla({ env, f, now: NOW, log: s => logs.push(s) });
  assert.deepEqual([r.qapi, r.xeta, r.issue], [1, 2, "acildi"]);
  assert.deepEqual(st.sorgu.filter(s => s.includes("/jobs")).map(s => s.match(/runs\/(\d+)/)[1]), ["1", "2", "3"], "PR, köhnə və uğurlu iş oxunmur");
  assert.equal(st.acildi[0].title, "[sağlamlıq] Video işlərində xəta");
  assert.ok(logs.some(l => l === "video xətaları: son 60 dəqiqədə qırmızı iş 3 — qapı rəddi 1, real xəta 2"));
  runs = [run(2)];
  const r2 = await VX.yoxla({ env, f, now: NOW, log: () => {} });
  assert.equal(r2.issue, "baglandi", "yalnız qapı rəddi qalıb: issue özü bağlanır");
  assert.equal(await VX.yoxla({ env: { VIDEO_XETA: "0" }, f: async () => assert.fail(), now: NOW, log: () => {} }), null);
});

test("video xətaları: the workflow reads run steps (actions: read) on the monitor's schedule and never on a PR", () => {
  const wf = fs.readFileSync(path.join(__dirname, "../.github/workflows/paylasim-nezaret.yml"), "utf8");
  assert.match(wf, /permissions:\n      contents: write\n      issues: write\n      actions: read/);
  const st = wf.slice(wf.indexOf("- name: Video xətaları"), wf.indexOf("\n      - ", wf.indexOf("- name: Video xətaları") + 5));
  assert.ok(st.includes("if: github.event_name != 'pull_request'") && st.includes("continue-on-error: true") && st.includes("node .github/scripts/video-xeta.cjs"));
  const sv = fs.readFileSync(path.join(__dirname, "../.github/workflows/sosial-video.yml"), "utf8");
  for (const a of VX.QAPI) if (a !== "Kanal: kadrları yoxla") assert.ok(sv.includes(`- name: ${a}\n`), `qapı addımı iş axınında var: ${a}`);
});
