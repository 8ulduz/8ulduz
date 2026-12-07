// Diktor yalnız xəbərdə (sahib, 2026-12-07): xəbər olmayan real klipdə diktor yoxdur — klipin öz səsi, ekranda izah yazısı; xarici danışıq
// diktorla yox, danışığın anında altyazı ilə. Xəbərdə (diktorluNov) diktor və diktorlu tərcümə əvvəlki kimidir. ffmpeg burada uğurla işləmir
// (klip faylı saxtadır) — yalnız render-in seçdiyi yol (jurnal) və qapılar yoxlanır.
"use strict";
const test = require("node:test");
const { mock } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs"), path = require("path"), os = require("os");
const V = require("../.github/scripts/video-xeber.cjs");

const fixture = JSON.parse(fs.readFileSync(path.join(__dirname, "fixtures", "video-xeber.json"), "utf8"));
const cats = [{ slug: "cemiyyet", label: "Cəmiyyət" }, { slug: "gundem", label: "Gündəm" }];
const SEG = [{ b: 0.4, s: 5.2, az: "Biz bu oyunu qazanmaq üçün gəlmişik." }, { b: 6, s: 12.5, az: "Komanda çox yaxşı hazırlaşıb, hamı hazırdır." },
  { b: 13, s: 21, az: "Azarkeşlərə təşəkkür edirik." }];

test("diktorluNov: narration only for news — site news, kanal, dünya, hava and X «xeber»; maraqlı, hesab, other X topics and sport are silent", () => {
  const env = {};
  for (const a of [{}, { tur: "xeber" }, { tur: "kanal" }, { tur: "dunya" }, { tur: "hava" }, { tur: "x", movzu: "xeber" }, { kind: "kanal" }])
    assert.equal(V.diktorluNov(a, env), true, JSON.stringify(a));
  for (const a of [{ tur: "maraqli" }, { tur: "hesab", movzu: "tikinti" }, { tur: "hesab" }, { tur: "x", movzu: "maraqli" }, { tur: "x", movzu: "texnika" },
    { tur: "x", movzu: "idman" }, { tur: "x" }, { tur: "kanal", category: "İdman" }, { category: "Futbol" }, { tur: "x", movzu: "kino" }])
    assert.equal(V.diktorluNov(a, env), false, JSON.stringify(a));
  // VIDEO_DIKTOR_XEBER=0 — köhnə qayda: hamısı diktorlu.
  assert.equal(V.diktorluNov({ tur: "hesab" }, { VIDEO_DIKTOR_XEBER: "0" }), true);
});

const hazir = () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "diktor-xeber-"));
  fs.writeFileSync(path.join(dir, "klip-menbe.mp4"), "x");
  return dir;
};
const opt = (dir, logs, extra = {}) => ({ policy: () => "", cats, log: s => logs.push(s), base: dir, env: { VIDEO_SERHED: "0", VIDEO_SAHNE: "0" },
  menbeKlip: f => ({ file: f, w: 720, h: 1280, dur: 22 }), probe: () => ({ acodec: "aac" }), ...extra });

test("diktor yalnız xəbərdə: non-news X clip with foreign speech gets timed subtitles, never the dubbing narrator", async () => {
  mock.timers.enable({ apis: ["Date"], now: Date.parse("2026-12-07T12:00:00Z") });
  const dir = hazir();
  try {
    const x = { ...fixture, id: "dxal".padEnd(16, "0"), kind: "x", tur: "x", movzu: "maraqli", qisa: "Komanda oyuna hazırdır", menbeVideo: { file: "klip-menbe.mp4", kredit: "@a (X)" },
      ses_qrup: { grup: 2, qol: "altyazi", sebeb: "xarici dildə danışıq (en 0.99)", dil: "en" }, tercume: { dil: "en", ehate: 0.97, seqmentler: SEG } };
    const logs = [], ses = [];
    await assert.rejects(V.render(x, path.join(dir, "video.mp4"), opt(dir, logs, { dublajSes: s => { ses.push(s); return null; } })), e => e.qapi !== true);
    assert.equal(ses.length, 0, "diktorlu tərcümə çağırılmır");
    assert.ok(logs.some(s => /xəbər deyil \(x, maraqli\) — diktorsuz; tərcümə \(en\) altyazı ilə: 3 seqment → \d+ altyazı/.test(s)), logs.join("\n"));
    assert.ok(!logs.some(s => /seqment diktorla/.test(s)), logs.join("\n"));
    // Eyni klip xəbərdirsə (movzu xeber) diktorlu tərcümə qalır.
    logs.length = 0;
    await assert.rejects(V.render({ ...x, movzu: "xeber" }, path.join(dir, "video.mp4"), opt(dir, logs, { dublajSes: () => null })));
    assert.ok(logs.some(s => /tərcümə \(en\) — 3 seqment diktorla/.test(s)), logs.join("\n"));
  } finally { mock.timers.reset(); fs.rmSync(dir, { recursive: true, force: true }); }
});

test("diktor yalnız xəbərdə: non-news clip without foreign speech keeps its own sound and shows explanatory on-screen text", async () => {
  mock.timers.enable({ apis: ["Date"], now: Date.parse("2026-12-07T12:00:00Z") });
  const dir = hazir();
  try {
    const x = { ...fixture, id: "dxsz".padEnd(16, "0"), kind: "hesab", tur: "hesab", movzu: "tikinti", menbeVideo: { file: "klip-menbe.mp4", kredit: "@a" },
      ses_qrup: { grup: 3, qol: "orijinal", sebeb: "danışıq yoxdur" } };
    const logs = [];
    await assert.rejects(V.render(x, path.join(dir, "video.mp4"), opt(dir, logs)), e => e.qapi !== true);
    const s = logs.find(l => /xəbər deyil \(hesab, tikinti\) — diktorsuz: klipin öz səsi, ekranda izah yazısı \((\d+) hissə\)/.test(l));
    assert.ok(s, logs.join("\n"));
    assert.ok(Number(s.match(/\((\d+) hissə\)/)[1]) > 0, "izah yazısı var");
  } finally { mock.timers.reset(); fs.rmSync(dir, { recursive: true, force: true }); }
});
