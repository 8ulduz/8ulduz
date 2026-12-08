// Kanal klipi örtüyə görə atılanda eyni dövrədə növbəti Azərbaycan namizədi (koordinator, 2026-12-06, C2 «b2»): yer X-ə, dünyaya düşmür;
// bir dövrədə ən çox 2 əvəz. İş 47645400276 (06.12 12:13 UTC): Patrul.az-ın «Xətai rayonunda obyektdə qanunsuz tikinti…» klipi montajdan
// əvvəlki yoxlamada atıldı («nişan: logo» qaldı), həmin dövrədə X videosu (Dreyk, Fortnayt) seçildi.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs"), os = require("os"), path = require("path");
const SV = require("../.github/scripts/sosial-video.cjs");

const NOW = Date.parse("2026-12-06T08:13:00Z");
const XETAI = "Xətai rayonunda obyektdə qanunsuz tikinti işlərinin aparıldığı iddia olunur";
const BILECERI = "Biləcəridə güclü yağışdan sonra küçəni su basıb";
const LOGO = "yad örtük qalıb: bizim olmayan yazı «nişan: logo»; yer: sol ortada; kadr 1 0.3 s; cəmi 4 yad yazı";
// qisa: ekranın 2 sətirlik başlığı (sahib, 2026-12-06; video-xeber.cjs basliqXeta) — kanal yolunda Gemini yazır.
const kx = (id, title, sehife) => ({ id: id.padEnd(16, "0"), tur: "kanal", kind: "kanal", platforma: "instagram", title, qisa: title.split(" ").slice(0, 4).join(" "), text: `${title}. Hadisə yerindən görüntü yayılıb.`,
  source: "Patrul.az", sourceUrl: sehife, publishedAt: new Date(NOW - 20 * 60e3).toISOString(), alts: [], klip_boyu: 30,
  menbeVideo: { file: "klip-menbe.mp4", url: "https://scontent.cdninstagram.com/v/x.mp4", sehife, kredit: "Patrul.az (Instagram)" } });

async function dovre(kanallar, { atilir = n => n === 1 } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "evez-")), old = process.env.GITHUB_OUTPUT;
  process.env.GITHUB_OUTPUT = path.join(dir, "out.txt");
  try {
    const state = SV.readState("/yoxdur", NOW), logs = [], xCagiris = [], evezler = [];
    const kanal = async ({ dir: d, evez }) => { evezler.push(evez && { ...evez }); const v = kanallar.shift(); if (!v) return null; fs.writeFileSync(path.join(d, "klip-menbe.mp4"), "x"); return v; };
    const xvideo = async () => { xCagiris.push("x"); return null; };
    const args = { articles: [], env: { VIDEO_ACAR: "1", VIDEO_PAYLAS: "0", MENBE_VIDEO: "0", SAHIB_NOVBE: "0" }, now: NOW, state, dir, log: s => logs.push(s), kanal, xvideo,
      dunya: async () => { xCagiris.push("dunya"); return null; }, hesab: async () => { xCagiris.push("hesab"); return null; }, maraqli: async () => { xCagiris.push("maraqli"); return null; } };
    let on = 0;
    const got = await SV.ortukluSec(args, { log: s => logs.push(s), tapFn: async () => ({ sil: [], qutular: [], yol: "gemini+statik", ms: 900 }), olcuFn: () => ({ w: 720, h: 1280, dur: 30 }),
      izTap: () => null, izYaz: () => {}, onFn: async () => (atilir(++on) ? { gecmir: LOGO } : { ok: true }) });
    return { got, logs, xCagiris, evezler, args };
  } finally { if (old === undefined) delete process.env.GITHUB_OUTPUT; else process.env.GITHUB_OUTPUT = old; }
}

test("kanal clip dropped at the gate (run 47645400276) → the next kanal (Azerbaijan) candidate goes in the same cycle", async () => {
  const r = await dovre([kx("a1", XETAI, "https://www.instagram.com/reel/Dgm0T87NF2j/"), kx("b2", BILECERI, "https://www.instagram.com/reel/DgmYbSusztN/")]);
  assert.equal(r.got?.title, BILECERI, r.logs.join("\n"));
  assert.ok(r.logs.some(s => s.startsWith(`video: klip götürülmür (montajdan əvvəl: kadrda ${LOGO}) — ${XETAI}`)), r.logs.join("\n"));
  assert.equal(r.args.evez.n, 1);
  assert.deepEqual(r.evezler[1], { n: 1, max: 2 }, "əvəz sayğacı kanal seçiminə (hazirla) ötürülür");
  assert.deepEqual(r.xCagiris, [], "X, dünya, hesab sınanmır");
});

test("kanal clip dropped and no other Azerbaijan candidate → the slot does not fall to X or world in this cycle (next cycle picks by the formula)", async () => {
  const r = await dovre([kx("a1", XETAI, "https://www.instagram.com/reel/Dgm0T87NF2j/")]);
  assert.equal(r.got, null, r.logs.join("\n"));
  assert.deepEqual(r.xCagiris, [], r.logs.join("\n"));
  assert.ok(r.logs.some(s => s === "video: kanal klipi örtüyə görə atıldı (1) — bu dövrədə yalnız Azərbaycan namizədi sınanır"), r.logs.join("\n"));
});

test("at most 2 replacements a cycle: three kanal clips dropped at the gate → the cycle stops, the 4th candidate is not tried, nothing falls to X", async () => {
  const qalan = [kx("a1", XETAI, "https://t.me/a/1"), kx("b2", "Sumqayıtda yol qəzası olub", "https://t.me/a/2"), kx("c3", "Gəncədə mağazada yanğın olub", "https://t.me/a/3"), kx("d4", BILECERI, "https://t.me/a/4")];
  const r = await dovre(qalan, { atilir: () => true });
  assert.equal(r.got, null, r.logs.join("\n"));
  assert.equal(r.args.evez.n, 3);
  assert.equal(qalan.length, 1, "4-cü namizəd sınanmır");
  assert.deepEqual(r.xCagiris, []);
  assert.ok(r.logs.includes("video: namizədlərin kliplərindən video olmadı (qısa və ya təmizlənmir), bu dövrədə video yoxdur"), r.logs.join("\n"));
});
