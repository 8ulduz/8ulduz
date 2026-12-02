// Birdəfəlik ölçü (birləşmir): 5-tv «50» gerbi (iş 46846633403) yeni tapma tapşırığı ilə — seçimin real yolu (ortukluSec), montaj (ASS ilə), son qapı, kadr vərəqi.
"use strict";
const fs = require("fs"), path = require("path"), { spawnSync } = require("child_process");
const SV = require("../scripts/sosial-video.cjs"), V = require("../scripts/video-xeber.cjs");
const OUT = path.resolve("olc-out"); fs.mkdirSync(OUT, { recursive: true });
const fixture = JSON.parse(fs.readFileSync("tests/fixtures/video-xeber.json", "utf8"));
const K = [["pua", process.env.PUA, "Novorossiya yolu üzərində pilotsuz uçuş aparatları vuruldu", [5, 15, 25, 35]]];
const vereq = (file, ts, out, w) => spawnSync("ffmpeg", ["-v", "error", "-y", "-i", file, "-vf",
  `select='${ts.map(t => `between(t,${t.toFixed(2)},${(t + 0.04).toFixed(2)})`).join("+")}',scale=${w}:-2,tile=${ts.length}x1`, "-vsync", "vfr", "-frames:v", "1", out]);
(async () => {
  for (const [ad, url, title, evvel] of K) {
    const dir = path.join(OUT, ad); fs.mkdirSync(dir, { recursive: true });
    const buf = Buffer.from(await (await fetch(url)).arrayBuffer());
    const mf = path.join(OUT, `${ad}-menbe.mp4`); fs.writeFileSync(mf, buf);
    vereq(mf, evvel, path.join(OUT, `${ad}-evvel.jpg`), 480); fs.rmSync(mf);
    const x = { ...fixture, id: ad.padEnd(16, "0"), tur: "hesab", kind: "hesab", title, qisa: "", text: title + ".", menbeVideo: { file: "klip-menbe.mp4", kredit: "5-tv.ru" }, goruntuMenbe: "5-tv.ru",
      orijinal_ses: true, yalniz_basliq: true };
    let verildi = false;
    const hesab = async ({ dir: d }) => { if (verildi) return null; verildi = true; fs.writeFileSync(path.join(d, "klip-menbe.mp4"), buf); return x; };
    const now = Date.now(), log = s => console.log(`[${ad}] ${s}`);
    const args = { articles: [], env: { ...process.env, VIDEO_ACAR: "1", VIDEO_TUR: "hesab", VIDEO_IZ: "0" }, now, state: SV.readState("/yoxdur", now), dir, log, hesab, dunya: async () => null, maraqli: async () => null };
    const got = await SV.ortukluSec(args, { log, izTap: () => null, izYaz: () => {} });
    if (!got) { log("SEÇİLMƏDİ"); continue; }
    const j = JSON.parse(fs.readFileSync(path.join(dir, "xeber.json"), "utf8"));
    log(`xeber.json ortuk ${JSON.stringify(j.ortuk?.sil)} kesilen ${JSON.stringify(j.kesilen || null)}`);
    const out = path.join(dir, "video.mp4");
    const meta = await V.render(j, out, { policy: () => "", cats: [], base: dir, log, keepAss: true });
    fs.writeFileSync(path.join(dir, "video.json"), JSON.stringify(meta));
    const y = spawnSync("node", [".github/scripts/video-ortuk.cjs", "yoxla", out, path.join(dir, "video.json")], { encoding: "utf8", env: process.env });
    log(`SON QAPI (status ${y.status}): ${(y.stdout + y.stderr).trim().split("\n").filter(s => /yad örtük|qara|sərt qapı|kadr qapısı/.test(s)).join(" | ")}`);
    const d = meta.duration;
    vereq(out, [0.3, ...[0.15, 0.3, 0.45, 0.6, 0.75, 0.9].map(k => d * k)], path.join(OUT, `${ad}-sonra.jpg`), 216);
    for (const f of fs.readdirSync(dir)) if (f.endsWith(".mp4")) fs.rmSync(path.join(dir, f));
  }
})().catch(e => { console.error(e); process.exit(1); });
