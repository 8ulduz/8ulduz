// Proseslərin vəziyyəti keşdən kənarda (2026-12-03 auditi, docs/proses-xeritesi.md boşluq 6): .github/scripts/veziyyet.cjs,
// .github/workflows/veziyyet-yaz.yml. Telegram abunəçiləri və TikTok-un token zənciri yalnız Actions keşində idi (keş dolanda və ya
// GitHub insidentində itir). İndi əsas yer şifrəli paket kimi öz tarixçəsiz budağıdır, keş ikinci ehtiyatdır.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"), path = require("node:path"), os = require("node:os");
const { execFileSync } = require("node:child_process");
const V = require("../.github/scripts/veziyyet.cjs");
const root = path.join(__dirname, "..");
const read = f => fs.readFileSync(path.join(root, f), "utf8");

test("veziyyet: the package is encrypted with a key from an existing secret — no plain chat number or token in the public branch", () => {
  const state = { subs: { "123456789": ["gundem"], "987654321": ["g_en"] }, offset: 5 };
  const p = V.paket(state, "bot-token", "izle", 1000);
  assert.ok(V.forma(p) && p.ad === "izle" && p.at === 1000);
  const json = JSON.stringify(p);
  assert.ok(!json.includes("123456789") && !json.includes("gundem") && !json.includes("bot-token"), "açıq mətn yoxdur");
  assert.deepEqual(V.ac(p, "bot-token", "izle"), { at: 1000, state });
  assert.equal(V.ac(p, "başqa-token", "izle"), null, "başqa açarla açılmır");
  assert.equal(V.ac(p, "bot-token", "tiktok"), null, "başqa vəziyyətin adı ilə açılmır (açar ada bağlıdır)");
  assert.equal(V.ac({ ...p, enc: p.enc.slice(0, -4) + "AAAA" }, "bot-token", "izle"), null, "pozulmuş paket açılmır (GCM)");
});

test("veziyyet: restore takes the freshest readable copy — branch, its previous copy, or the cache", () => {
  const s = "k", ad = "izle";
  const son = V.paket({ subs: { a: [1], b: [1], c: [1] } }, s, ad, 3000), evvel = V.paket({ subs: { a: [1] } }, s, ad, 2000);
  assert.equal(V.sec({ ad, secret: s, son, evvel, kes: { subs: {} }, kesAt: 1000 }).menbe, "budaq", "budaq təzədir");
  const q = V.sec({ ad, secret: s, son, evvel, kes: { subs: { z: [1] } }, kesAt: 5000 });
  assert.equal(q.menbe, "keş", "budağa yazılmayıbsa (push alınmadı) keş təzədir");
  const pozuq = { ...son, enc: "AAAA" + son.enc.slice(4) };
  const g = V.sec({ ad, secret: s, son: pozuq, evvel, kes: null });
  assert.equal(g.menbe, "budaq (əvvəlki nüsxə)", "son paket oxunmasa əvvəlki — geri qaytarma");
  assert.equal(g.qeyd, "budağın son paketi oxunmadı");
  assert.equal(V.sec({ ad, secret: "səhv", son, evvel, kes: { subs: { z: [1] } }, kesAt: 1 }).menbe, "keş", "açar dəyişibsə keş qalır");
  assert.equal(V.sec({ ad, secret: s, son: null, evvel: null, kes: null }), null, "heç nə yoxdur: boş başlayır");
});

test("veziyyet: a bad run cannot wipe a good state — the sudden-zero rule", () => {
  const subs = n => ({ subs: Object.fromEntries(Array.from({ length: n }, (_, i) => [String(i), ["gundem"]])) });
  assert.equal(V.tesdiq("izle", subs(0), subs(5)).ok, false, "5 abunəçi → 0: yazılmır");
  assert.match(V.tesdiq("izle", subs(0), subs(5)).sebeb, /abunəçi 5 → 0/);
  assert.equal(V.tesdiq("izle", subs(0), subs(2)).ok, true, "az abunəçidə sıfır ola bilər (hər kəs çıxıb)");
  assert.equal(V.tesdiq("izle", subs(4), subs(9)).ok, true, "azalma sıfır deyilsə yazılır");
  assert.equal(V.tesdiq("izle", subs(1), null).ok, true, "budaqda hələ heç nə yoxdur");
  assert.equal(V.tesdiq("izle", { offset: 1 }, subs(3)).ok, false, "vəziyyət tanınmır (fayl pozulub)");
  assert.equal(V.tesdiq("tiktok", { posted: {} }, { auth: "x" }).ok, false, "token zənciri birdən itməz — budaqdakı qalır");
  assert.equal(V.tesdiq("tiktok", { auth: "y" }, { auth: "x" }).ok, true);
  assert.equal(V.tesdiq("naməlum", {}, null).ok, false);
});

// CLI: həqiqi git budağı ilə (origin — yerli boş repo). Şəbəkə yoxdur.
function repo() {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "veziyyet-"));
  const bare = path.join(d, "origin.git"), work = path.join(d, "is");
  const g = (cwd, ...a) => execFileSync("git", a, { cwd, stdio: "pipe", encoding: "utf8", env: { ...process.env, GIT_AUTHOR_NAME: "t", GIT_AUTHOR_EMAIL: "t@t", GIT_COMMITTER_NAME: "t", GIT_COMMITTER_EMAIL: "t@t" } });
  fs.mkdirSync(bare); g(bare, "init", "-q", "--bare");
  fs.mkdirSync(work); g(work, "init", "-q"); g(work, "remote", "add", "origin", bare);
  const cli = (args, env = {}) => execFileSync(process.execPath, [path.join(root, ".github/scripts/veziyyet.cjs"), ...args],
    { cwd: work, encoding: "utf8", env: { ...process.env, ...env } });
  // Budağa paket qoyur (veziyyet-yaz.yml-in etdiyi kimi: tarixçəsiz commit).
  const push = (budaq, files) => {
    const lines = Object.entries(files).map(([f, c]) => { const p = path.join(d, f); fs.writeFileSync(p, c); return `100644 blob ${g(work, "hash-object", "-w", p).trim()}\t${f}`; });
    const tree = execFileSync("git", ["mktree"], { cwd: work, input: lines.join("\n") + "\n", encoding: "utf8" }).trim();
    const commit = g(work, "-c", "user.name=t", "-c", "user.email=t@t", "commit-tree", tree, "-m", "v").trim();
    g(work, "push", "-q", "--force", "origin", `${commit}:refs/heads/${budaq}`);
  };
  return { d, work, cli, push };
}

test("veziyyet CLI: export refuses the sudden zero, restore picks the branch over an old cache, the writer keeps the previous copy", () => {
  const { d, work, cli, push } = repo();
  const env = { ACAR_ENV: "BOT", BOT: "bot-token" };
  const fayl = path.join(work, ".izle", "state.json");
  // Budaqda 4 abunəçi var; keşdən (köhnə) 1 abunəçili fayl gəlib.
  push("izle-veziyyet", { "izle.json": JSON.stringify(V.paket({ subs: { a: [1], b: [1], c: [1], d: [1] }, offset: 7 }, "bot-token", "izle", Date.now())) });
  fs.mkdirSync(path.dirname(fayl), { recursive: true });
  fs.writeFileSync(fayl, JSON.stringify({ subs: { a: [1] } }));
  fs.utimesSync(fayl, new Date(Date.now() - 3600e3), new Date(Date.now() - 3600e3));
  let out = cli(["berpa", "izle", ".izle/state.json", "izle-veziyyet"], env);
  assert.match(out, /veziyyet izle: budaq \(.*abunəçi: 4\)/);
  assert.equal(Object.keys(JSON.parse(fs.readFileSync(fayl, "utf8")).subs).length, 4);
  // Bot «hamısını itirib» (səhv): paket yaranmır.
  fs.writeFileSync(fayl, JSON.stringify({ subs: {}, offset: 9 }));
  out = cli(["ixrac", "izle", ".izle/state.json", "paket", "izle-veziyyet"], env);
  assert.match(out, /::warning::veziyyet izle: abunəçi 4 → 0/);
  assert.ok(!fs.existsSync(path.join(work, "paket", "izle.json")));
  // Adi iş: 5 abunəçi — paket yaranır; yazan iş budağın indiki paketini .prev edir.
  fs.writeFileSync(fayl, JSON.stringify({ subs: { a: [1], b: [1], c: [1], d: [1], e: [1] } }));
  out = cli(["ixrac", "izle", ".izle/state.json", "paket", "izle-veziyyet"], env);
  assert.match(out, /paket hazırdır \(abunəçi: 5, əvvəl 4\)/);
  const p = JSON.parse(fs.readFileSync(path.join(work, "paket", "izle.json"), "utf8"));
  assert.ok(V.forma(p) && !JSON.stringify(p).includes("\"a\""));
  execFileSync(process.execPath, [path.join(root, ".github/scripts/veziyyet.cjs"), "yoxla", "izle", "paket", "izle-veziyyet"], { cwd: work });   // 0: yazıla bilər
  assert.ok(fs.existsSync(path.join(work, "paket", "izle.prev.json")), "geri qaytarma üçün əvvəlki nüsxə");
  // Köhnə paket (məs. təkrar işə salınan iş) təzəsinin üstünə yazılmır.
  push("izle-veziyyet", { "izle.json": JSON.stringify(V.paket({ subs: { a: [1] } }, "bot-token", "izle", p.at + 60000)) });
  let code = 0;
  try { execFileSync(process.execPath, [path.join(root, ".github/scripts/veziyyet.cjs"), "yoxla", "izle", "paket", "izle-veziyyet"], { cwd: work, stdio: "pipe" }); } catch (e) { code = e.status; }
  assert.equal(code, 1, "budaqdakı paket təzədir: yazılmır");
  // Açar yoxdursa budaq oxunmur, keş qalır (iş dayanmır).
  out = cli(["berpa", "izle", ".izle/state.json", "izle-veziyyet"], {});
  assert.match(out, /açar yoxdur/);
  fs.rmSync(d, { recursive: true, force: true });
});

test("veziyyet CLI: no branch yet — the cache stays, nothing breaks", () => {
  const { d, work, cli } = repo();
  const fayl = path.join(work, ".tiktok", "state.json");
  fs.mkdirSync(path.dirname(fayl), { recursive: true });
  fs.writeFileSync(fayl, JSON.stringify({ auth: "şifrəli", posted: {} }));
  const out = cli(["berpa", "tiktok", ".tiktok/state.json", "tiktok-veziyyet"], { ACAR_ENV: "S", S: "secret" });
  assert.match(out, /veziyyet tiktok: keş/);
  assert.deepEqual(JSON.parse(fs.readFileSync(fayl, "utf8")), { auth: "şifrəli", posted: {} });
  fs.rmSync(d, { recursive: true, force: true });
});

test("workflows: the posting jobs only read; a secretless job writes the package to its own -veziyyet branch", () => {
  const yaz = read(".github/workflows/veziyyet-yaz.yml");
  assert.match(yaz, /\non:\n  workflow_call:\n/);
  assert.ok(!/secrets\./.test(yaz), "yazan işə sirr verilmir");
  assert.ok(yaz.includes('case "$BUDAQ" in *-veziyyet) ;;') && yaz.includes('git push -q --force origin "$commit:refs/heads/$BUDAQ"'), "yalnız *-veziyyet budağına");
  assert.ok(!/refs\/heads\/main|HEAD:main|push[^\n]*\bmain\b/.test(yaz), "main-ə yazmır");
  assert.ok(yaz.includes("node .github/scripts/veziyyet.cjs yoxla") && yaz.indexOf("veziyyet.cjs yoxla") < yaz.indexOf("git push"), "əvvəl yoxla");
  assert.match(yaz, /group: veziyyet-yaz-\$\{\{ inputs\.budaq \}\}\n\s+cancel-in-progress: false/);
  for (const [f, ad, budaq, acar, job] of [["izle.yml", "izle", "izle-veziyyet", "TELEGRAM_BOT_TOKEN", "bot"], ["tiktok.yml", "tiktok", "tiktok-veziyyet", "TIKTOK_CLIENT_SECRET", "post"],
    ["video-yeniden.yml", "tiktok", "tiktok-veziyyet", "TIKTOK_CLIENT_SECRET", "tiktok"], ["social.yml", "social", "social-veziyyet", "TELEGRAM_BOT_TOKEN", "post"]]) {
    const wf = read(`.github/workflows/${f}`);
    const jobs = wf.slice(wf.indexOf("\njobs:\n")).split(/\n  (?=[a-z_-]+:\n)/).slice(1);
    const is = jobs.find(j => j.startsWith(`${job}:\n`));
    assert.ok(is && !/contents: write/.test(is), `${f}: paylaşan iş yazmır`);
    const r = is.indexOf(`veziyyet.cjs berpa ${ad} `), c = is.indexOf("actions/cache/restore@"), x = is.indexOf(`veziyyet.cjs ixrac ${ad} `);
    assert.ok(c > 0 && r > c, `${f}: keşdən sonra budaq (təzəsi seçilir)`);
    assert.ok(x > is.indexOf("actions/cache/save@"), `${f}: paket işin sonunda`);
    assert.ok(is.includes(`ACAR_ENV: ${acar}`) && is.includes(`name: veziyyet-${ad}\n`) && is.includes("overwrite: true"), f);
    // Yazan işlərin hamısı sirrsizdir; vəziyyəti yazan biri (social.yml-in «ig» işi öz «ig» budağına yazır — tests/social.test.cjs).
    assert.ok(jobs.filter(j => /contents: write/.test(j)).every(j => !/secrets\./.test(j)), `${f}: yazan iş sirr almır`);
    const writer = jobs.filter(j => /contents: write/.test(j) && j.includes("veziyyet-yaz.yml"));
    assert.equal(writer.length, 1, `${f}: bir vəziyyət yazan iş`);
    assert.ok(writer[0].includes(`needs: ${job}`) && writer[0].includes("uses: ./.github/workflows/veziyyet-yaz.yml") && writer[0].includes(`budaq: ${budaq}`)
      && writer[0].includes(`ad: ${ad}`) && !/secrets\./.test(writer[0]), `${f}: sirrsiz yazan iş`);
    assert.ok(writer[0].includes(`needs.${job}.result != 'skipped'`) && writer[0].includes("always()"), `${f}: paylaşma düşsə də vəziyyət yazılır`);
  }
  const sv = read(".github/workflows/sosial-video.yml"), tk = sv.slice(sv.indexOf("\n  tiktok:\n"), sv.indexOf("\n  youtube:\n"));
  assert.match(tk, /\n    permissions:\n      contents: write[^\n]*\n(?:      [a-z-]+: (?:read|write)\n)*/, "çağırılan iş axınına icazəni çağıran verir");
  assert.equal((tk.match(/\n    permissions:\n/g) || []).length, 1, "bir icazə bloku (actionlint: təkrarlanan açar)");
  assert.ok(tk.includes("uses: ./.github/workflows/tiktok.yml"));
  for (const f of ["izle.yml", "tiktok.yml", "video-yeniden.yml"]) assert.ok(read(`.github/workflows/${f}`).includes(".github/scripts/veziyyet.cjs\n"), `${f}: sparse-checkout`);
});

test("veziyyet: the social list — counted entries (not parameters), a sudden empty list is refused", () => {
  const list = n => ({ _telegram: { chat: -100 }, _last: { telegram: 1 }, telegram: Object.fromEntries(Array.from({ length: n }, (_, i) => [`id${i}`, 1])), facebook: { a: 1 } });
  assert.equal(V.SAYGAC.social.say(list(5)), 6, "parametrlər (_telegram, _last) sayılmır");
  assert.equal(V.tesdiq("social", { _telegram: { chat: -100 } }, list(20)).ok, false, "21 qeyd → 0: yazılmır");
  assert.equal(V.tesdiq("social", list(3), list(20)).ok, true);
  const p = V.paket(list(2), "tg", "social");
  assert.ok(!JSON.stringify(p).includes("-100"), "kanal nömrəsi açıq görünmür");
});

// Açar dəyişəndə (koordinator, 2026-12-03): bot tokeni və ya client secret yenilənib — köhnə paket açılmır. Sakit keçmir: ::warning::,
// bərpa keşdən (yoxdursa boş), növbəti paket yeni açarla yazılır.
test("veziyyet CLI: a changed key is said out loud — restore falls back to the cache, export writes with the new key", () => {
  const { d, work, cli, push } = repo();
  const fayl = path.join(work, ".izle", "state.json");
  push("izle-veziyyet", { "izle.json": JSON.stringify(V.paket({ subs: { a: [1], b: [1], c: [1], d: [1] } }, "kohne-token", "izle", Date.now())) });
  fs.mkdirSync(path.dirname(fayl), { recursive: true });
  fs.writeFileSync(fayl, JSON.stringify({ subs: { a: [1], b: [1] } }));
  const env = { ACAR_ENV: "BOT", BOT: "yeni-token" };
  let out = cli(["berpa", "izle", ".izle/state.json", "izle-veziyyet"], env);
  assert.match(out, /::warning::veziyyet izle: budaqdakı paket bu açarla açılmır — açar \(BOT\) dəyişib; keşdən bərpa olunur, növbəti paket yeni açarla yazılacaq/);
  assert.match(out, /veziyyet izle: keş/);
  assert.equal(Object.keys(JSON.parse(fs.readFileSync(fayl, "utf8")).subs).length, 2, "keşdəki siyahı qalır");
  out = cli(["ixrac", "izle", ".izle/state.json", "paket", "izle-veziyyet"], env);
  assert.match(out, /::warning::veziyyet izle: budaqdakı köhnə paket bu açarla açılmır — açar \(BOT\) dəyişib; yeni paket yeni açarla yazılır/);
  const p = JSON.parse(fs.readFileSync(path.join(work, "paket", "izle.json"), "utf8"));
  assert.ok(V.ac(p, "yeni-token", "izle") && !V.ac(p, "kohne-token", "izle"), "yeni açarla");
  fs.rmSync(fayl);
  out = cli(["berpa", "izle", ".izle/state.json", "izle-veziyyet"], env);
  assert.match(out, /açar \(BOT\) dəyişib; keş də yoxdur, boş başlayır/);
  out = cli(["berpa", "izle", ".izle/state.json", "izle-veziyyet"], { ACAR_ENV: "BOT", BOT: "kohne-token" });
  assert.doesNotMatch(out, /::warning::/, "açar dəyişməyibsə xəbərdarlıq yoxdur");
  fs.rmSync(d, { recursive: true, force: true });
});

// «Sonra göndər» (#652, video-sonra.cjs): növbə TikTok/YouTube vəziyyətinin içində (state.sg) saxlanır — paket bütün faylı aparır,
// budaqdan bərpada növbə itmir (video-yeniden.yml da budaqdan bərpa edir).
test("veziyyet: the TikTok state goes whole — the «sonra göndər» queue (sg) survives the branch round trip", () => {
  const state = { auth: "şifrəli-zəncir", posted: { v1: 1 }, sg: { v2: { t: 1, sebeb: "ritm" } }, _x: 1 };
  const p = V.paket(state, "client-secret", "tiktok", 5);
  assert.deepEqual(V.ac(p, "client-secret", "tiktok").state, state);
  assert.equal(V.tesdiq("tiktok", state, { auth: "x" }).ok, true);
  const yeniden = fs.readFileSync(path.join(root, ".github/workflows/video-yeniden.yml"), "utf8");
  assert.ok(yeniden.includes("veziyyet.cjs berpa tiktok .tiktok/state.json tiktok-veziyyet"), "video-yeniden budaqdan bərpa edir");
});

// «Yoxla və yaz» addımı GitHub-dakı kimi «bash -e» ilə (2026-12-03, #653-dən sonra: social, izle, tiktok-un yazan işi «exit code 1» ilə
// mesajsız düşürdü — $AD.prev.json olmayanda «[ -f ] && printf» dövrənin sonunda 1 qaytarırdı, pipefail + -e addımı dayandırırdı).
test("veziyyet-yaz.yml: the write step runs under bash -e like on GitHub — the branch is written with and without the previous copy", () => {
  const wf = fs.readFileSync(path.join(root, ".github/workflows/veziyyet-yaz.yml"), "utf8");
  const i = wf.indexOf("- name: Yoxla və yaz"), setirler = wf.slice(wf.indexOf("run: |\n", i) + 7).split("\n");
  const ic = setirler[0].match(/^ */)[0].length, skript = [];
  for (const l of setirler) { if (l.trim() && l.match(/^ */)[0].length < ic) break; skript.push(l.slice(ic)); }
  const list = n => ({ telegram: Object.fromEntries(Array.from({ length: n }, (_, k) => [`id${k}`, 1])) });
  for (const prev of [false, true]) {
    const { d, work } = repo();
    fs.mkdirSync(path.join(work, ".github/scripts"), { recursive: true });
    fs.copyFileSync(path.join(root, ".github/scripts/veziyyet.cjs"), path.join(work, ".github/scripts/veziyyet.cjs"));
    fs.mkdirSync(path.join(work, "paket"));
    fs.writeFileSync(path.join(work, "paket", "social.json"), JSON.stringify(V.paket(list(12), "tg", "social")));
    if (prev) fs.writeFileSync(path.join(work, "paket", "social.prev.json"), JSON.stringify(V.paket(list(11), "tg", "social")));
    const out = execFileSync("bash", ["-e", "-c", skript.join("\n")], { cwd: work, encoding: "utf8", env: { ...process.env, AD: "social", BUDAQ: "social-veziyyet" } });
    assert.match(out, /veziyyet social: social-veziyyet budağına yazıldı/);
    const fayllar = execFileSync("git", ["ls-tree", "--name-only", "social-veziyyet"], { cwd: path.join(d, "origin.git"), encoding: "utf8" }).trim().split("\n");
    assert.deepEqual(fayllar, prev ? ["social.json", "social.prev.json"] : ["social.json"]);
    fs.rmSync(d, { recursive: true, force: true });
  }
});
