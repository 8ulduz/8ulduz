// Birdəfəlik (2026-11-30; birləşmir): yerli OCR (tesseract) — son qapının nümunələri (aktyor saxlanmalı, proyektor keçməli) və 9 mənbə
// klipinin orijinal kadrı (hamısında məlum yad örtük var: yerli OCR heç olmasa birini oxumalıdır ki, şübhə Gemini-yə getsin).
"use strict";
const fs = require("fs"), path = require("path"), { execFileSync } = require("child_process");
// 2× böyütmə + boz (ImageMagick) — tesseract kiçik yazını belə daha yaxşı oxuyur.
const boyut = b => { fs.writeFileSync("/tmp/i.jpg", b); execFileSync("convert", ["/tmp/i.jpg", "-resize", "200%", "-colorspace", "Gray", "-sharpen", "0x1", "/tmp/o.png"]); return fs.readFileSync("/tmp/o.png"); };
const VO = require(path.resolve(".github/scripts/video-ortuk.cjs"));
const rep = [];
const yaz = s => { rep.push(s); console.log(s); };
const ad = { 46251609104: "avtobus (MARAQLI TV, alt zolaq)", 46253691169: "DHA", 46256236463: "İHA", 46261520131: "TGRT", 46266684272: "Şamaxı (CBC tablo)",
  46272031068: "beIN", 46274809532: "oxu.az", 46280397051: "aktyor xam (Baku.es)", 46283197337: "Qarabağ (CBC tablo)" };
for (const psm of ["11", "6"]) {
  yaz(`\n## psm ${psm}`);
  for (const [nu, dir] of [["aktyor (saxlanmalı)", "tests/fixtures/ortuk-aktyor"], ["proyektor (keçməli)", "tests/fixtures/ortuk-proyektor"]]) {
    const n = JSON.parse(fs.readFileSync(`${dir}/numune.json`, "utf8"));
    const jpg = n.vaxtlar.map((_, i) => boyut(fs.readFileSync(`${dir}/kadr-${i + 1}.jpg`))), bizim = VO.assYazilar(fs.readFileSync(`${dir}/video.ass`, "utf8"));
    const t0 = Date.now(), o = VO.yerliOcr(jpg, { psm }), ms = Date.now() - t0;
    if (o.yox) { yaz(`${nu}: ${o.yox}`); continue; }
    const q = VO.tutusdur(o.j, bizim, n.vaxtlar);
    yaz(`${nu}: ${q.ok ? `KEÇDİ (${q.say.bizim} bizim)` : q.gecmir || q.yox} — ${(ms / jpg.length / 1000).toFixed(2)} s/kadr`);
    for (const k of o.j.kadrlar) yaz(`  kadr ${k.kadr}: ${k.yazilar.map(y => `«${y.metn}»`).join(" ")}`);
  }
  for (const f of fs.readdirSync(".github/ocr-olc").filter(f => f.endsWith(".jpg")).sort()) {
    const id = f.replace(".jpg", ""), t0 = Date.now(), o = VO.yerliOcr([boyut(fs.readFileSync(`.github/ocr-olc/${f}`))], { psm });
    yaz(`${ad[id] || id} (xam kadr): ${o.yox || (o.j.kadrlar[0].yazilar.map(y => `«${y.metn}»`).join(" ") || "HEÇ NƏ OXUNMADI")} — ${((Date.now() - t0) / 1000).toFixed(2)} s`);
  }
}
fs.mkdirSync("/tmp/ocr", { recursive: true });
fs.writeFileSync("/tmp/ocr/hesabat.txt", rep.join("\n") + "\n");
