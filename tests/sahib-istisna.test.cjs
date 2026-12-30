"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const SB = require("../.github/scripts/sahib-bot.cjs");
const Q = require("../.github/scripts/v2/qayda.cjs");
const VE = require("../.github/scripts/video-eman.cjs");

const SAHIB = "111";
const ENV = { SAHIB_TELEGRAM: SAHIB, TELEGRAM_BOT_TOKEN: "1234:test", GH_TOKEN: "gh-test", GITHUB_REPOSITORY: "8ulduz/8ulduz" };
const msg = (chat, text, extra = {}) => ({ update_id: 1, message: { message_id: Math.floor(Math.random() * 1e9), chat: { id: Number(chat), type: "private" }, from: { id: Number(chat) }, text, ...extra } });

test("İstisna sözü hərf və diakritik fərqinə baxmadan tanınır", () => {
  for (const s of ["İstisna", "istisna", "ISTISNA", "İSTİSNA", "/istisna"]) assert.equal(SB.istisnaSoz(s), true, s);
  assert.equal(SB.istisnaSoz("istisna istəyirəm"), false);
});

test("rədd mesajından yalnız həmin videonun ünvanı götürülür", () => {
  const red = { text: Q.sahibXeber("usaq", { link: "https://x.com/Rainmaker1973/status/2137901448553808204" }) };
  assert.deepEqual(SB.reddLink(red), { id: "2137901448553808204", link: "https://x.com/i/status/2137901448553808204" });
  assert.equal(SB.reddLink({ text: "salam" }), null);
});

test("yalnız sahibin şəxsi çatı rədd cavabına İstisna yaza bilər", async () => {
  const gonderilen = [];
  const ctx = SB.kontekst({
    env: ENV, state: {}, now: () => Date.parse("2026-12-29T16:00:00Z"),
    novbe: { oxu: () => ({ tip: "t", data: { items: [] } }) },
    gonder: async inputs => { gonderilen.push(inputs); return true; },
  });
  const red = { text: Q.sahibXeber("usaq", { link: "https://x.com/Rainmaker1973/status/2137901448553808204" }), from: { id: 1234, is_bot: true }, chat: { id: 111 } };
  const cavab = await SB.isle(msg(SAHIB, "İstisna", { reply_to_message: red }), ctx);
  assert.equal(cavab[0].text, "İstisna verildi. Video yenidən növbəyə düşdü.");
  assert.equal(gonderilen[0].tur, "istisna");
  assert.match(gonderilen[0].element, /2137901448553808204/);
  const yad = await SB.isle(msg("222", "İstisna", { reply_to_message: red }), ctx);
  assert.deepEqual(yad, []);
  assert.equal(gonderilen.length, 1);
});

test("istisna siyahısı növbə faylında qalır və başqa videonu açmır", () => {
  const yazilan = [];
  const nv = {
    oxu: () => ({ tip: "t", data: { items: [{ id: "2137901448553808204" }], istisna: [] } }),
    yaz: data => { yazilan.push(data); return true; },
  };
  assert.equal(SB.novbeIstisna(nv, { id: "2137901448553808204", link: "https://x.com/Rainmaker1973/status/2137901448553808204" }, Date.parse("2026-12-29T16:00:00Z")), "yazıldı");
  assert.equal(yazilan[0].istisna[0].id, "2137901448553808204");
  const temiz = SB.novbeTemiz(yazilan[0]);
  assert.equal(temiz.istisna[0].id, "2137901448553808204");
  assert.equal(VE.istisnaVar({ id: "9999999999999999999" }, { VIDEO_TEHLUKESIZLIK: require("path").join(__dirname, "yoxdur.json"), VIDEO_ISTISNA_BUDAQ: "0" }), false);
});
