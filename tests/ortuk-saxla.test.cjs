// Sahibin qərarı (2026-12-08): quruluşlu örtük (reytinq siyahısı) rədd edilmir və təmizlənmir; sahibin linkində qalan yad yazı örtülür.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const VO = require("../.github/scripts/video-ortuk.cjs");

test("qerar: a tall vertical «subtitle» that is the video's own ranking list (Ronieutd, 29% area, 65% high, left side) is kept, not rejected and not cleaned", () => {
  const siyahi = { tip: "altyazi", x0: 0.03, x1: 0.47, y0: 0.2, y1: 0.85, yazi: "1: 2: 3:" };
  const q = VO.qerar([siyahi], []);
  assert.equal(q.redd, undefined, q.redd);
  assert.deepEqual(q.sil, []);
  assert.equal(q.saxla.length, 1);
  // Ortadakı geniş ≥25% blok da saxlanır.
  const orta = { tip: "zolaq", x0: 0.05, x1: 0.95, y0: 0.3, y1: 0.62, yazi: "x" };
  assert.equal(VO.qerar([orta], []).saxla?.length, 1);
  // Kadrı tamam örtən (74%+, tapma səhvi) rədd qalır; üzün üstündə olan da.
  assert.match(VO.qerar([{ tip: "altyazi", x0: 0, x1: 1, y0: 0, y1: 0.82 }], []).redd, /kadrın 82%|kadrın/);
  assert.match(VO.qerar([siyahi], [{ x0: 0.1, y0: 0.4, x1: 0.3, y1: 0.6 }]).redd, /üzün üstündədir/);
  // Kənardakı ≤45% zolaq əvvəlki kimi təmizlənir (#757).
  const alt = VO.qerar([{ tip: "altyazi", x0: 0.1, x1: 0.9, y0: 0.7, y1: 0.97 }], []);
  assert.equal(alt.sil.length, 1); assert.equal(alt.saxla, undefined);
});

test("saxlaIcinde: text inside the kept overlay is not a foreign caption; text outside it is", () => {
  const saxla = [{ x0: 0.03, x1: 0.47, y0: 0.2, y1: 0.85 }];
  assert.equal(VO.saxlaIcinde({ x0: 0.05, x1: 0.2, y0: 0.3, y1: 0.4 }, saxla), true);
  assert.equal(VO.saxlaIcinde({ x0: 0.6, x1: 0.9, y0: 0.05, y1: 0.12 }, saxla), false);
  assert.equal(VO.saxlaIcinde({ x0: 0.05, x1: 0.2, y0: 0.3, y1: 0.4 }, []), false);
});

const fs = require("fs"), os = require("os"), path = require("path");
const SV = require("../.github/scripts/sosial-video.cjs");
test("leftover foreign caption after cleaning is covered (bulanıq yamaq), not refused — owner and non-owner clips alike; the final gate then only warns", async () => {
  const now = Date.parse("2026-12-08T10:00:00Z");
  const mk = (id, sahib) => ({ id: id.padEnd(16, "0"), tur: "hesab", kind: "hesab", title: "Klip", text: "Mətn.", ...(sahib ? { sahib: id } : {}), menbeVideo: { file: "klip-menbe.mp4", kredit: "@a (X)" } });
  const run = async (x, onOk) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ort-")), old = process.env.GITHUB_OUTPUT; process.env.GITHUB_OUTPUT = path.join(dir, "out.txt");
    try {
      let verildi = false; const logs = [];
      const hesab = async ({ dir: d }) => { if (verildi) return null; verildi = true; fs.writeFileSync(path.join(d, "klip-menbe.mp4"), "x"); return x; };
      const args = { articles: [], env: { VIDEO_ACAR: "1", VIDEO_TUR: "hesab", GEMINI_API_KEY: "g" }, now, state: SV.readState("/yoxdur", now), dir, log: s => logs.push(s), hesab, dunya: async () => null, maraqli: async () => null };
      const yad = { gecmir: "yad örtük qalıb: bizim olmayan yazı «yetiştirmemi istedi»; yer: yuxarıda; kadr 1 0.3 s", yad: [{ metn: "yetiştirmemi istedi", t: 0.3, box: [40, 100, 90, 900] }] };
      const got = await SV.ortukluSec(args, { log: s => logs.push(s), olcuFn: () => ({ w: 720, h: 1280, dur: 30 }), tapFn: async () => ({ sil: [], qutular: [], uzler: [], yol: "gemini+statik", ms: 900 }),
        onFn: async () => onOk ? { ok: true } : yad, duzeltFn: async () => ({ redd: "yeri bilinmir" }) });
      let j = null; try { j = JSON.parse(fs.readFileSync(path.join(dir, "xeber.json"), "utf8")); } catch {}
      return { got, logs, j };
    } finally { if (old === undefined) delete process.env.GITHUB_OUTPUT; else process.env.GITHUB_OUTPUT = old; }
  };
  let r = await run(mk("sahibli", true), false);
  assert.equal(r.got?.id, mk("sahibli", true).id, r.logs.join("\n"));
  assert.ok(r.logs.some(s => /sahibin linki: qalan yad yazı \(«yetiştirmemi istedi»\) rədd edilmir, bulanıq yamaq\/panel ilə örtülür/.test(s)), r.logs.join("\n"));
  assert.deepEqual(r.j.ortuk.ortuldu, ["yetiştirmemi istedi"]);
  assert.ok(r.j.ortuk.sil.some(b => b.yazi === "yetiştirmemi istedi"));
  r = await run(mk("adi", false), false);
  assert.equal(r.got?.id, mk("adi", false).id, "sahibin linki deyil — qalan yad yazı yenə örtülür (sahib, 2026-12-08: bütün kliplər)");
});

test("leftover foreign captions: one caption without a box does not cancel covering of the others; covering/cutting range unreadable → covered for the whole clip", async () => {
  const now = Date.parse("2026-12-08T10:00:00Z");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ort-")), old = process.env.GITHUB_OUTPUT; process.env.GITHUB_OUTPUT = path.join(dir, "out.txt");
  try {
    const x = { id: "wheel00000000001", tur: "hesab", kind: "hesab", title: "Klip", text: "Mətn.", menbeVideo: { file: "klip-menbe.mp4", kredit: "@a (X)" } };
    let verildi = false; const logs = [];
    const xv = async ({ dir: d }) => { if (verildi) return null; verildi = true; fs.writeFileSync(path.join(d, "klip-menbe.mp4"), "x"); return x; };
    const args = { articles: [], env: { VIDEO_ACAR: "1", VIDEO_TUR: "hesab", GEMINI_API_KEY: "g" }, now, state: SV.readState("/yoxdur", now), dir, log: s => logs.push(s), hesab: xv };
    const yad = { gecmir: "yad örtük qalıb: bizim olmayan yazı «When a kid at the hardware store asks you to show him how to do wheelies...»; yer: ortada; kadr 1 0.3 s; cəmi 2 yad yazı",
      yad: [{ metn: "When a kid at the hardware store asks you to show him how to do wheelies...", t: 0.3, box: [40, 60, 120, 940] }, { metn: "nişan: adsız", t: 0.3 }] };
    const got = await SV.ortukluSec(args, { log: s => logs.push(s), olcuFn: () => ({ w: 720, h: 1280, dur: 30 }), tapFn: async () => ({ sil: [], qutular: [], uzler: [], yol: "gemini+statik", ms: 900 }),
      onFn: async () => yad, duzeltFn: async () => ({ redd: "«Since then we've actually gone out» — aralıq oxunmadı (Gemini cavab vermir)" }) });
    assert.equal(got?.id, x.id, logs.join("\n"));
    const j = JSON.parse(fs.readFileSync(path.join(dir, "xeber.json"), "utf8"));
    assert.ok(j.ortuk.sil.some(b => /When a kid/.test(b.yazi || "")), JSON.stringify(j.ortuk));
  } finally { if (old === undefined) delete process.env.GITHUB_OUTPUT; else process.env.GITHUB_OUTPUT = old; }
});

test("yaziAraligi: Gemini not answering → retries with backoff (3 s, 6 s) before giving up; a later answer is used", async () => {
  let n = 0; const gozlemeler = [];
  const kadrSor = async () => (++n < 3 ? { yox: "Gemini cavab vermir" } : { j: { kadrlar: [] } });
  const r = await VO.yaziAraligi("yox.mp4", "When a kid", 0.3, 30, { planAt: () => null, env: {}, log: () => {}, deps: { cek: () => Buffer.from("x"), kadrSor, gozle: async ms => { gozlemeler.push(ms); } } });
  assert.equal(n, 3);
  assert.deepEqual(gozlemeler, [3000, 6000]);
  assert.equal(r.bos, true, JSON.stringify(r));
  n = 0;
  const r2 = await VO.yaziAraligi("yox.mp4", "When a kid", 0.3, 30, { planAt: () => null, env: {}, log: () => {}, deps: { cek: () => Buffer.from("x"), kadrSor: async () => { n++; return { yox: "Gemini cavab vermir" }; }, gozle: async () => {} } });
  assert.equal(n, 3);
  assert.match(r2.yox, /aralıq oxunmadı \(Gemini cavab vermir\)/);
});

test("duzelt: range unreadable (Gemini not answering) → the caption is covered for the whole clip instead of redd; a group without a box is skipped, others still covered", async () => {
  const yad = [{ metn: "Since then we've actually gone out", t: 0.3, qutu: { x0: 0.06, y0: 0.04, x1: 0.94, y1: 0.12 } }, { metn: "nişan: adsız", t: 0.3 }];
  const d = await VO.duzelt({ file: "yox.mp4", dur: 30, yad, sil: [], uzler: [], planAt: () => null, env: {}, log: () => {},
    deps: { cek: () => Buffer.from("x"), kadrSor: async () => ({ yox: "Gemini cavab vermir" }), gozle: async () => {}, qutuItir: () => 0 } });
  assert.equal(d.redd, undefined, d.redd);
  assert.ok(d.sil.some(b => /Since then/.test(b.yazi || "")), JSON.stringify(d));
});

test("re-check after covering (g2) still sees a leftover foreign caption with a box → covered for a non-owner clip too, not refused", async () => {
  const now = Date.parse("2026-12-08T10:00:00Z");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ort-")), old = process.env.GITHUB_OUTPUT; process.env.GITHUB_OUTPUT = path.join(dir, "out.txt");
  try {
    const x = { id: "g2clip0000000001", tur: "hesab", kind: "hesab", title: "Klip", text: "Mətn.", menbeVideo: { file: "klip-menbe.mp4", kredit: "@a (X)" } };
    let verildi = false; const logs = [];
    const hesab = async ({ dir: d }) => { if (verildi) return null; verildi = true; fs.writeFileSync(path.join(d, "klip-menbe.mp4"), "x"); return x; };
    const args = { articles: [], env: { VIDEO_ACAR: "1", VIDEO_TUR: "hesab", GEMINI_API_KEY: "g" }, now, state: SV.readState("/yoxdur", now), dir, log: s => logs.push(s), hesab, dunya: async () => null, maraqli: async () => null };
    const yad = t => ({ gecmir: `yad örtük qalıb: bizim olmayan yazı «${t}»; yer: yuxarıda; kadr 1 0.3 s`, yad: [{ metn: t, t: 0.3, box: [40, 100, 90, 900] }] });
    let n = 0;
    const got = await SV.ortukluSec(args, { log: s => logs.push(s), olcuFn: () => ({ w: 720, h: 1280, dur: 30 }), tapFn: async () => ({ sil: [], qutular: [], uzler: [], yol: "gemini+statik", ms: 900 }),
      onFn: async () => yad(++n === 1 ? "first caption" : "second caption"),
      duzeltFn: async ({ sil }) => ({ sil: [...sil, { x0: 0.1, y0: 0.04, x1: 0.9, y1: 0.09, tip: "zolaq", yazi: "first caption" }], kes: [], izah: "örtülür" }) });
    assert.equal(got?.id, x.id, logs.join("\n"));
    const j = JSON.parse(fs.readFileSync(path.join(dir, "xeber.json"), "utf8"));
    assert.ok(j.ortuk.sil.some(b => b.yazi === "first caption"), JSON.stringify(j.ortuk));
    assert.ok(j.ortuk.sil.some(b => /second caption/.test(b.yazi || "")), JSON.stringify(j.ortuk));
  } finally { if (old === undefined) delete process.env.GITHUB_OUTPUT; else process.env.GITHUB_OUTPUT = old; }
});
