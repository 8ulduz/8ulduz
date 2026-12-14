// Nəzarətçinin bloklarının sosial-video-da oxunması (video-blok.cjs; koordinator, 2026-12-02). Nəzarətçinin özünün testləri —
// tests/paylasim-nezaret.test.cjs (o, sosial-video.cjs-i yükləmir: nəzarətçinin iş axını yalnız .github-u çıxarır).
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs"), path = require("path"), os = require("os");
const VB = require("../.github/scripts/video-blok.cjs");
const SV = require("../.github/scripts/sosial-video.cjs");

const NOW = Date.parse("2026-12-02T16:00:00Z");   // Bakı 20:00

test("sosial-video: a blocked video is not posted to any network and the step writes «blok=1» for TikTok/YouTube; previews and PRs do not read blocks", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "blok-"));
  fs.writeFileSync(path.join(dir, "xeber.json"), JSON.stringify({ id: "b".repeat(16), title: "Hava proqnozu, 2 dekabr: Bakıda buludlu, 5…9°", text: "Külək.", link: "https://8ulduz.az/", tur: "hava" }));
  fs.writeFileSync(path.join(dir, "video.mp4"), "v");
  fs.writeFileSync(path.join(dir, "video.json"), JSON.stringify({ menbeVideo: true, klip: 1, goruntu: "Telegram" }));
  const d = VB.normal({ bloklar: [{ tip: "hava", gun: VB.bakuGun(NOW), bitir: VB.bakuGunSonu(NOW), sebeb: "4 hava" }] });
  const sorgu = [], f = async u => { sorgu.push(u); throw new Error("şəbəkəyə getməməli idi"); }, logs = [];
  const env = { FB_PAGE_TOKEN: "t", FB_PAGE_ID: "1", VIDEO_BLOK: "1", VIDEO_PAYLAS: "1", GITHUB_EVENT_NAME: "workflow_dispatch" };
  const r = await SV.paylas({ dir, env, now: NOW, state: SV.readState("/yoxdur", NOW), fetch: f, log: s => logs.push(s), blokOxu: async () => d });
  assert.match(r.blok, /hava videosu bağlanıb/);
  assert.deepEqual(r.posted, []);
  assert.equal(sorgu.length, 0);
  let oxundu = 0;
  await SV.paylas({ dir, env: { ...env, GITHUB_EVENT_NAME: "pull_request", INSTAGRAM: "0", VIDEO_FACEBOOK: "0" }, now: NOW, state: SV.readState("/yoxdur", NOW), fetch: f, log: () => {}, blokOxu: async () => { oxundu++; return d; } });
  await SV.paylas({ dir, env: { ...env, VIDEO_PAYLAS: "0", INSTAGRAM: "0", VIDEO_FACEBOOK: "0" }, now: NOW, state: SV.readState("/yoxdur", NOW), fetch: f, log: () => {}, blokOxu: async () => { oxundu++; return d; } });
  assert.equal(oxundu, 0);
  const wf = fs.readFileSync(path.join(__dirname, "..", ".github", "workflows", "sosial-video.yml"), "utf8");
  assert.equal((wf.match(/needs\.video\.outputs\.blok != '1'/g) || []).length, 2, "TikTok və YouTube bloklanan videonu götürmür");
  assert.match(wf, /blok: \$\{\{ steps\.paylas\.outputs\.blok \}\}/);
  assert.match(wf, /\.github\/scripts\/video-blok\.cjs/, "seyrək checkout");
});

test("sosial-video: a full stop selects nothing (the selection is not even started)", async () => {
  const tam = VB.normal({ bloklar: [{ tip: "tam", bitir: null, sebeb: "eyni video" }] }), logs = [];
  let secildi = 0;
  const args = { env: { VIDEO_BLOK: "1", VIDEO_PAYLAS: "1", GITHUB_EVENT_NAME: "schedule" }, now: NOW, state: SV.readState("/yoxdur", NOW), articles: [], dir: os.tmpdir(),
    blokOxu: async () => tam, log: s => logs.push(s) };
  const x = await SV.ortukluSec(args, { log: s => { logs.push(s); secildi++; } });
  assert.equal(x, null);
  assert.ok(logs.some(s => /nəzarətçi paylaşımı dayandırıb \(tam, əl ilə açılana qədər\).*heç nə seçilmir/.test(s)), logs.join("\n"));
});
