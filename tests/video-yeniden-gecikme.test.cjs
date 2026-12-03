// Videonu sonradan YouTube və TikTok-a göndərmə (video-yeniden.yml): YouTube-dan əvvəl gözləmə GitHub-dadır (koordinator, 2026-12-03 —
// Dəmiryol və Boru aralıqla gedirdi, amma gözləmə bu kompüterdəki skriptdə idi: «heç bir iş bu kompüterin açıq olmasından asılı ola bilməz»).
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs"), path = require("path"), { spawnSync } = require("child_process");

const yml = fs.readFileSync(path.join(__dirname, "../.github/workflows/video-yeniden.yml"), "utf8");
const isi = ad => { const i = yml.indexOf(`\n  ${ad}:\n`); const j = yml.indexOf("\n  ", i + ad.length + 4); const k = yml.slice(i + 1).search(/\n  [a-z-]+:\n/); return yml.slice(i + 1, k > 0 ? i + 1 + k : undefined); };

test("re-send: the YouTube wait is a job on GitHub (gecikme_deq, 0–240 min); YouTube waits for it, TikTok does not", () => {
  assert.match(yml, /gecikme_deq:\n\s+description: .*\n\s+type: string\n\s+default: "0"/);
  assert.match(isi("gozle"), /timeout-minutes: 250/);
  assert.match(isi("youtube"), /^  youtube:\n    needs: gozle\n/);
  // «hamisi»-də TikTok gözləmir: onun gözləməsi (gozle-tiktok) yalnız sebeke: tiktok olanda işləyir — «sonra göndər» TikTok-u ayrıca
  // planlayır (video-sonra.cjs, 2026-12-03). TikTok YouTube-un gözləməsindən asılı deyil.
  assert.match(isi("tiktok"), /^  tiktok:\n    needs: gozle-tiktok\n    if: \$\{\{ !cancelled\(\) && github\.ref == 'refs\/heads\/main' && \(inputs\.sebeke == 'hamisi' \|\| inputs\.sebeke == 'tiktok'\) && needs\.gozle-tiktok\.result != 'failure' \}\}\n/, "TikTok qaralaması «hamisi»-də gözləmir");
  assert.match(isi("gozle-tiktok"), /if: github\.ref == 'refs\/heads\/main' && inputs\.sebeke == 'tiktok'\n/);
  assert.doesNotMatch(isi("tiktok"), /needs: gozle\n/);
});

test("re-send: the wait step accepts only a whole number of minutes up to 240", { skip: spawnSync("bash", ["-c", "true"]).status !== 0 && "bash yoxdur" }, () => {
  const run = yml.slice(yml.indexOf("        run: |\n", yml.indexOf("  gozle:")) + "        run: |\n".length).split("\n\n")[0].split("\n").map(s => s.replace(/^ {10}/, "")).join("\n");
  const sına = DEQ => spawnSync("bash", ["-c", run.replace("sleep $((d * 60))", "echo SLEEP $((d * 60))")], { env: { ...process.env, DEQ }, encoding: "utf8" });
  let r = sına("90");
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /SLEEP 5400/);
  assert.match(sına("0").stdout, /SLEEP 0/);
  assert.match(sına("").stdout, /SLEEP 0/, "boş — gözləmədən");
  r = sına("241"); assert.notEqual(r.status, 0); assert.match(r.stdout, /ən çox 240/);
  r = sına("1;rm -rf /"); assert.notEqual(r.status, 0); assert.match(r.stdout, /tam ədəd/);
});
