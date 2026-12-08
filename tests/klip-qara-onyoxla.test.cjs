// Qara/donmuş kadr ön yoxlaması (sahib, 2026-12-07): mənbə klipi seçimdə, Gemini və montajdan əvvəl yoxlanır — qara ekranlı klip eyni
// dövrədə növbəti namizədə yer verir, son qapıda işi qırmızı bitirmir.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs"), os = require("os"), path = require("path");
const VO = require("../.github/scripts/video-ortuk.cjs");
const SV = require("../.github/scripts/sosial-video.cjs");

test("qaraMenbe: same verdict as the final gate (>20% black/frozen fails), unreadable clip gives no verdict, switches turn it off", () => {
  const run = log => () => ({ status: 0, stderr: log });
  assert.match(VO.qaraMenbe("k.mp4", 30, { run: run("black_start:0 black_end:12 black_duration:12"), env: {} }).gecmir, /^qara\/donmuş kadr klip hissəsi 30\.0 s: qara 12\.0 s/);
  assert.ok(VO.qaraMenbe("k.mp4", 30, { run: run("black_start:0 black_end:2 black_duration:2"), env: {} }).izah);
  assert.deepEqual(VO.qaraMenbe("k.mp4", 30, { run: () => ({ status: 1, stderr: "moov atom not found" }), env: {} }), {});
  assert.deepEqual(VO.qaraMenbe("k.mp4", 30, { run: run("black_duration:30"), env: { VIDEO_QARA_ON: "0" } }), {});
  assert.deepEqual(VO.qaraMenbe("k.mp4", 1.5, { run: run("black_duration:30"), env: {} }), {}, "çox qısa klip yoxlanmır");
});

const NOW = Date.parse("2026-12-07T08:13:00Z");
const kx = (id, title) => ({ id: id.padEnd(16, "0"), tur: "kanal", kind: "kanal", platforma: "instagram", title, qisa: title.split(" ").slice(0, 4).join(" "), text: `${title}. Hadisə yerindən görüntü yayılıb.`,
  source: "Patrul.az", sourceUrl: `https://t.me/a/${id}`, publishedAt: new Date(NOW - 20 * 60e3).toISOString(), alts: [], klip_boyu: 30,
  menbeVideo: { file: "klip-menbe.mp4", url: "https://x/x.mp4", sehife: `https://t.me/a/${id}`, kredit: "Patrul.az (Telegram)" } });

test("ortukluSec: a black source clip is dropped before Gemini and the next candidate goes in the same cycle", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "qara-")), old = process.env.GITHUB_OUTPUT;
  process.env.GITHUB_OUTPUT = path.join(dir, "out.txt");
  try {
    const A = "Bal yarmarkasında görüntülər yayılıb", B = "Biləcəridə güclü yağışdan sonra küçəni su basıb";
    const kanallar = [kx("a1", A), kx("b2", B)], logs = [], on = [];
    const kanal = async ({ dir: d }) => { const v = kanallar.shift(); if (!v) return null; fs.writeFileSync(path.join(d, "klip-menbe.mp4"), "x"); return v; };
    const args = { articles: [], env: { VIDEO_ACAR: "1", VIDEO_PAYLAS: "0", MENBE_VIDEO: "0" }, now: NOW, state: SV.readState("/yoxdur", NOW), dir, log: s => logs.push(s), kanal,
      xvideo: async () => null, dunya: async () => null, hesab: async () => null, maraqli: async () => null };
    let n = 0;
    const got = await SV.ortukluSec(args, { log: s => logs.push(s), tapFn: async () => ({ sil: [], qutular: [], yol: "gemini+statik", ms: 900 }), olcuFn: () => ({ w: 720, h: 1280, dur: 30 }),
      izTap: () => null, izYaz: () => {}, onFn: async () => { on.push(1); return { ok: true }; },
      qaraFn: () => (++n === 1 ? { gecmir: "qara/donmuş kadr klip hissəsi 30.0 s: qara 30.0 s, donmuş 0.0 s — 100% (hədd 20%)" } : { izah: "qara 0.0 s" }) });
    assert.equal(got?.title, B, logs.join("\n"));
    assert.ok(logs.some(s => s.includes("mənbə klipi: qara/donmuş kadr") && s.includes(A)), logs.join("\n"));
    assert.equal(on.length, 1, "qara klip üçün montajdan əvvəlki Gemini yoxlaması soruşulmur");
  } finally { if (old === undefined) delete process.env.GITHUB_OUTPUT; else process.env.GITHUB_OUTPUT = old; }
});
