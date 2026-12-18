// Montajın qəsdən rəddi həqiqi xətadan ayrılır (koordinator, 2026-12-06; #664-ün davamı). Əvvəl «Video hazırla» qapı sayılırdı: ffmpeg və ya
// video-xeber.cjs çökəndə həqiqi xəta qapı rəddi kimi gizlənirdi. İndi qəsdən rədd (tərcümə, səs sərhədi, sərt qapı, saytın qaydası) kod 3
// ilə çıxır, «Video hazırla» uğurla bitir (redd=1) və «Montaj qapısı (bağlı qapı)» düşür. Ölçü (29.11–06.12): 15 düşmə, 15-i qəsdən rədd.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"), os = require("node:os"), path = require("node:path"), { spawnSync } = require("node:child_process");
const X = require("../.github/scripts/video-xeber.cjs");

const root = path.join(__dirname, "..");
const wf = fs.readFileSync(path.join(root, ".github/workflows/sosial-video.yml"), "utf8");
const addim = ad => { const i = wf.indexOf(`      - name: ${ad}\n`); return wf.slice(i, wf.indexOf("\n      - name: ", i + 10)); };

test("montaj qapısı: a deliberate rejection exits with 3 and leaves its reason in redd.txt; any other error exits with 1", () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "montaj-")), out = path.join(d, "video.mp4"), kod = process.exitCode, err = console.error;
  console.error = () => {};
  try {
    assert.equal(X.bitir(X.qapiXeta("xarici dildə danışıq (en 0.99) — tam tərcümə yoxdur: video hazırlanmır"), out, "video: alınmadı"), 3);
    assert.equal(fs.readFileSync(path.join(d, "redd.txt"), "utf8"), "xarici dildə danışıq (en 0.99) — tam tərcümə yoxdur: video hazırlanmır");
    fs.rmSync(path.join(d, "redd.txt"));
    assert.equal(X.bitir(new Error("ffmpeg 1: Conversion failed"), out, "video: alınmadı"), 1);
    assert.ok(!fs.existsSync(path.join(d, "redd.txt")), "çöküşdə redd.txt yoxdur");
  } finally { console.error = err; process.exitCode = kod; fs.rmSync(d, { recursive: true, force: true }); }
  // Qəsdən atılan bütün xətalar işarəlidir: video-xeber (sərt qapı, qayda, real video, tərcümə, səs sərhədi) və video-hava (rəqəm, qayda).
  // Sabit aşağı blok üçün iki əlavə yoxlama var. Başlıq sığmırsa və
  // ya mənbə yazısı ilə toqquşursa, yazısız ikinci montaja keçilmir.
  const xeber = fs.readFileSync(path.join(root, ".github/scripts/video-xeber.cjs"), "utf8");
  assert.match(xeber, /throw qapiXeta\("8ulduz\.az başlığı bloka sığmır"\)/);
  assert.match(xeber, /throw qapiXeta\("mənbə yazısı ilə 8ulduz\.az başlığı üst-üstə düşür"\)/);
  assert.equal((xeber.match(/throw qapiXeta\(/g) || []).length, 23);   // +1 yarımçıq yazılı tərcümə, +4 görüntü yoxlaması (müddət, sahə, örtük, aydınlıq)   // diktorlu tərcümə (2026-12-06): +3 — klipin səsi yoxdur, diktor alınmadı, seqment sığmır (TERCUME_GOZLE çıxdı); 3 dəqiqə qaydası (2026-12-06): +2 «klip 3 dəqiqədən uzundur», «bütöv sığmır»; −1 tercumeKes; +1 real klip < 20 s (basliq-qisa); +1 başlıq 2 sətrə sığmır (sahib, 2026-12-06)
  assert.equal((fs.readFileSync(path.join(root, ".github/scripts/video-hava.cjs"), "utf8").match(/throw V\.qapiXeta\(/g) || []).length, 2);
});

test("montaj qapısı: the «Video hazırla» script under bash -e — code 3 ends the step green with redd=1, a crash fails it, success goes on", () => {
  const blok = addim("Video hazırla"), setirler = blok.slice(blok.indexOf("        run: |\n") + 15).split("\n");
  const ic = setirler[0].match(/^ */)[0].length, skript = [];
  for (const l of setirler) { if (l.trim() && l.match(/^ */)[0].length < ic) break; skript.push(l.slice(ic)); }
  for (const [rc, gozle] of [[3, { cix: 0, redd: true }], [1, { cix: 1, redd: false }], [0, { cix: 0, redd: false }]]) {
    const d = fs.mkdtempSync(path.join(os.tmpdir(), "montaj-wf-")), bin = path.join(d, "bin"), cixis = path.join(d, "output");
    fs.mkdirSync(bin); fs.mkdirSync(path.join(d, "video-out")); fs.writeFileSync(cixis, "");
    fs.writeFileSync(path.join(bin, "node"), `#!/usr/bin/env bash\n[ "${rc}" = 3 ] && echo "xarici dildə danışıq" > video-out/redd.txt\nexit ${rc}\n`, { mode: 0o755 });
    fs.writeFileSync(path.join(bin, "python3"), "#!/usr/bin/env bash\nexit 0\n", { mode: 0o755 });
    const r = spawnSync("bash", ["-e", "-c", skript.join("\n")], { cwd: d, encoding: "utf8",
      env: { ...process.env, PATH: `${bin}${path.delimiter}${process.env.PATH}`, GITHUB_OUTPUT: cixis, EVENT: "workflow_dispatch", TUR: "xeber", VIDEO_DINLE_FAYL: path.join(d, "dinleme.json") } });
    assert.equal(r.status, gozle.cix, `kod ${rc}: ${r.stdout}${r.stderr}`);
    assert.equal(fs.readFileSync(cixis, "utf8").includes("redd=1"), gozle.redd, `kod ${rc}`);
    if (rc === 3) assert.match(r.stdout, /montaj qapısı: xarici dildə danışıq/);
    fs.rmSync(d, { recursive: true, force: true });
  }
});

test("montaj qapısı: the closed gate is the step right after «Video hazırla»; the rejected candidate is still recorded; the report counts it as a gate", () => {
  const i = wf.indexOf("      - name: Video hazırla\n"), j = wf.indexOf("      - name: Montaj qapısı (bağlı qapı)\n"), k = wf.indexOf("      - name: Videonu yoxla\n");
  assert.ok(i > 0 && j > i && k > j && !wf.slice(i + 10, j).includes("\n      - name: "), "«Video hazırla» → «Montaj qapısı» → «Videonu yoxla»");
  const q = addim("Montaj qapısı (bağlı qapı)");
  assert.match(q, /id: montajqapi\n\s+if: steps\.montaj\.outputs\.redd == '1'\n/);
  assert.match(q, /exit 1/);
  assert.match(addim("Saxlanan namizəd (bir də seçilməsin)"), /steps\.montajqapi\.outcome == 'failure'/);
  const VX = require("../.github/scripts/video-xeta.cjs");
  const job = a => [{ name: "video (avto)", conclusion: "failure", steps: [{ name: a, conclusion: "failure" }] }];
  assert.equal(VX.tesnif(job("Montaj qapısı (bağlı qapı)")).nov, "qapi");
  assert.equal(VX.tesnif(job("Video hazırla")).nov, "xeta", "montajın düşməsi həqiqi xətadır");
});
