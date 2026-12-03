// Actions keşi (2026-12-03 auditi, docs/proses-xeritesi.md boşluq 6): reponun 10 GB-lıq keşinin 9,35 GB-ı dolu idi, 5,9 GB-ı PR-ların
// Whisper nüsxələri (refs/pull/<N>/merge, hər biri 1,5 GB; açıq dependabot PR-ları hər yenilənəndə bir nüsxə). Keş dolanda GitHub köhnə
// keşləri silir — əsas yolun vəziyyət keşləri də gedə bilər. İndi PR model keşini saxlamır, bağlanan PR-ın keşi isə dərhal silinir.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const read = f => fs.readFileSync(path.join(__dirname, "..", f), "utf8");

test("kes-temizle: a closed PR's caches are deleted at once — API only, no checkout, no secrets", () => {
  const wf = read(".github/workflows/kes-temizle.yml");
  assert.match(wf, /\non:\n  pull_request_target:\n    types: \[closed\]\n  workflow_dispatch:\n/, "bağlanan PR (dependabot da) və əl ilə");
  assert.ok(!/actions\/checkout|secrets\.|\bnode |python|run: \.\//.test(wf), "PR-ın kodu yüklənmir və işlədilmir (pull_request_target təhlükəsizliyi)");
  assert.match(wf, /\npermissions:\n  actions: write\n  contents: read\n  pull-requests: read\n/);
  assert.ok(wf.includes('refs="refs/pull/$PR/merge refs/pull/$PR/head"'), "yalnız bu PR-ın ref-ləri");
  assert.ok(wf.includes("actions/caches?ref=$ref&per_page=100") && wf.includes('gh api -X DELETE "repos/$GH_REPO/actions/caches/$id"'));
  assert.ok(wf.includes("case \"$st\" in CLOSED|MERGED) ;; *) continue ;; esac"), "əl ilə rejim açıq PR-ın keşinə toxunmur");
  assert.ok(!/refs\/heads\/main/.test(wf.split("\njobs:")[1]), "əsas yolun keşinə toxunulmur");
});

test("sosial-video: model caches are only restored in a PR and saved only from the main path after a successful run", () => {
  const wf = read(".github/workflows/sosial-video.yml");
  assert.ok(!wf.includes("uses: actions/cache@"), "birləşik actions/cache (PR-da da saxlayırdı) qalmayıb");
  const step = name => { const i = wf.indexOf(`- name: ${name}\n`); assert.ok(i > 0, name); return wf.slice(i, wf.indexOf("\n      - ", i + 5)); };
  for (const [restore, id, save, key] of [["Səs modelinin keşi", "sarakes", "\"Saxla: səs modeli (yalnız əsas yol)\"", "video-ses-sara-v1"],
    ["Dinləmə modelinin keşi", "asrkes", "\"Saxla: dinləmə modeli (yalnız əsas yol)\"", "dil-asr-large-v3-turbo-v1"]]) {
    const r = step(restore), s = step(save);
    assert.ok(r.includes(`id: ${id}`) && r.includes("uses: actions/cache/restore@") && r.includes(`key: ${key}`), restore);
    assert.ok(s.includes("uses: actions/cache/save@") && s.includes(`key: ${key}`), save);
    assert.ok(s.includes("github.event_name != 'pull_request'"), `${save}: PR saxlamır`);
    assert.ok(s.includes("success()") && s.includes(`steps.${id}.outputs.cache-hit != 'true'`) && s.includes(`steps.${id}.outputs`), `${save}: yalnız uğurlu işdən və keş tapılmayanda`);
    assert.ok(!/always\(\)/.test(s), `${save}: yarımçıq model saxlanmır`);
    assert.equal(r.split("path:")[1].split("key:")[0].trim(), s.split("path:")[1].split("key:")[0].trim(), "eyni qovluq");
  }
  const video = wf.slice(wf.indexOf("\n  video:\n"), wf.indexOf("\n  tiktok:\n"));
  assert.ok(video.includes("\"Saxla: dinləmə modeli (yalnız əsas yol)\""), "saxlama video işinin sonundadır");
});
