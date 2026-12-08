// Sahibin təkrar göndərişi (2026-12-08): repodakı köhnə «tekrar» yaması (07.12) botun təzə təkrar qeydini (08.12) örtməməli.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs"), path = require("path"), os = require("os");
const VD = require("../.github/scripts/video-dunya.cjs");

test("sahibOxu: the newest «tekrar» wins — an older repo patch does not hide the owner's later resend", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "tekrar-"));
  const id = "2129566527934370005";
  const repo = VD.SAHIB, bot = path.join(dir, "bot.json");
  fs.writeFileSync(bot, JSON.stringify({ items: [{ id, a: "Rainmaker1973", u: "https://video.twimg.com/amplify_video/1/vid/avc1/480x852/aaaa.mp4?tag=21" }], tekrar: [{ id, tekrar: "2026-12-08T10:48:18.000Z" }] }));
  const it = VD.sahibOxu(repo, { env: { SAHIB_BOT_FAYL: bot } }).find(x => x.id === id);
  assert.equal(it.tekrar, "2026-12-08T10:48:18.000Z");
  assert.equal(it.tekrarBot, 1);
  // Botun qeydi repodakından köhnədirsə repodakı qalır.
  fs.writeFileSync(bot, JSON.stringify({ items: [{ id, a: "Rainmaker1973", u: "https://video.twimg.com/amplify_video/1/vid/avc1/480x852/aaaa.mp4?tag=21" }], tekrar: [{ id, tekrar: "2026-12-06T00:00:00Z" }] }));
  assert.equal(VD.sahibOxu(repo, { env: { SAHIB_BOT_FAYL: bot } }).find(x => x.id === id).tekrar, "2026-12-07T14:30:00Z");
});
