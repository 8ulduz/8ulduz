// Dəftərsiz işlər dəftərə (2026-12-03 auditi, docs/proses-xeritesi.md boşluq 7): video-arxiv və ses-lugat Gemini-ni dəftərsiz və pay qapısız
// çağırırdı (sparse-checkout-da gemini-say.cjs yox idi — sayğac sakitcə söndürülürdü). İndi canlı dəftər başlanğıc nüsxə və baza kimi
// qoyulur, iş qeyri-vacibdir, sonda yalnız işin artımı «video-durum» fərqi olur (video-durum.cjs defter-ferq <dəftər> <çıxış> <baza>).
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"), path = require("node:path"), os = require("node:os");
const { execFileSync } = require("node:child_process");
const GS = require("../.github/scripts/gemini-say.cjs");
const root = path.join(__dirname, "..");

test("defter-ferq with a base sends only this run's increase — the live counters are not added twice", () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "baza-")), gun = GS.gunOf(Date.now());
  const yaz = (f, x) => fs.writeFileSync(path.join(d, f), JSON.stringify({ gun, m: {}, bitib: {}, alinmadi: 0, limit: {}, ...x }));
  yaz("baza.json", { n: { "gemini-3.5-flash-lite": 300 }, m: { "mətn: xəbər": 300 } });
  yaz("gemini.json", { n: { "gemini-3.5-flash-lite": 304 }, m: { "mətn: xəbər": 300, "arxiv yoxlaması": 4 } });
  const cli = (...a) => execFileSync(process.execPath, [path.join(root, ".github/scripts/video-durum.cjs"), "defter-ferq", ...a], { cwd: d, encoding: "utf8", env: { ...process.env, GITHUB_OUTPUT: "" } });
  cli(path.join(d, "gemini.json"), path.join(d, "ferq.json"), path.join(d, "baza.json"));
  const f = JSON.parse(fs.readFileSync(path.join(d, "ferq.json"), "utf8"));
  assert.deepEqual(f.gemini.n, { "gemini-3.5-flash-lite": 4 }, "yalnız bu işin 4 sorğusu");
  assert.deepEqual(f.gemini.m, { "arxiv yoxlaması": 4 });
  cli(path.join(d, "gemini.json"), path.join(d, "ferq2.json"));
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(d, "ferq2.json"), "utf8")).gemini.n, { "gemini-3.5-flash-lite": 304 }, "bazasız — əvvəlki qayda (boş başlanğıc)");
  cli(path.join(d, "gemini.json"), path.join(d, "ferq3.json"), path.join(d, "yoxdur.json"));
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(d, "ferq3.json"), "utf8")).gemini.n, { "gemini-3.5-flash-lite": 304 }, "baza faylı yoxdursa (keş yox idi) — boş başlanğıc");
  fs.rmSync(d, { recursive: true, force: true });
});

test("video-arxiv and ses-lugat: counted in the ledger, gated as non-essential, the video cache only read", () => {
  for (const [f, ad] of [["video-arxiv.yml", "arxiv"], ["ses-lugat.yml", "lugat"]]) {
    const wf = fs.readFileSync(path.join(root, ".github/workflows", f), "utf8");
    assert.match(wf, /\n            \.github\/scripts\/gemini-say\.cjs\n            \.github\/scripts\/video-durum\.cjs\n/, `${f}: sayğac və fərq modulu yüklənir`);
    const r = wf.indexOf("- name: Gemini dəftəri (canlı, yalnız oxu)"), b = wf.indexOf("- name: Gemini dəftərinin bazası");
    assert.ok(r > 0 && b > r && wf.slice(r, b).includes(`key: sosial-video-${ad}-\${{ github.run_id }}`) && wf.slice(r, b).includes("restore-keys: sosial-video-"), f);
    assert.ok(!/actions\/cache\/save[^\n]*\n[^]*?path: \.sosial-video/.test(wf), `${f}: video keşinə yazılmır`);
    const gem = wf.split("GEMINI_API_KEY: ${{ secrets.GEMINI_API_KEY }}\n").slice(1);
    assert.ok(gem.length >= 2, f);
    for (const g of gem) assert.ok(g.startsWith("          GEMINI_SAY_FAYL: ${{ runner.temp }}/gemini-say/gemini.json\n          GEMINI_QEYRI_VACIB: '1'\n"), `${f}: hər Gemini addımı dəftərlə və qeyri-vacib`);
    assert.ok(wf.includes('defter-ferq "$RUNNER_TEMP/gemini-say/gemini.json" video-durum/ferq.json "$RUNNER_TEMP/gemini-say/baza.json"'), f);
    assert.match(wf, /- name: Gemini dəftəri \(artefakt\)\n        if: always\(\) && steps\.defter\.outputs\.var == '1'[^]*?name: video-durum\n/, f);
    assert.ok(wf.indexOf("- name: Gemini dəftərinin bazası") < wf.indexOf("GEMINI_QEYRI_VACIB: '1'"), `${f}: baza Gemini addımlarından əvvəl`);
  }
});
