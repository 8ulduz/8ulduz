// Qismən yükləmə (sparse-checkout) ilə işləyən iş axınları: siyahıdakı hər Node skriptinin yerli require-ları (./x.cjs, funksiyanın
// içindəkilər də) siyahıda olmalıdır. 2026-12-01: #575 qadaga.cjs-i video-menbe.cjs, video-sekil.cjs, video-ortuk.cjs-ə qoşdu, sosial-video.yml-in
// siyahısına salmadı — canlı işdə «Cannot find module './qadaga.cjs'» (iş 46660153809), X və kadr yoxlaması olan bütün yollar sındı.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs"), path = require("path");

const root = path.join(__dirname, "..");
const read = f => fs.readFileSync(path.join(root, f), "utf8");

// Yalnız sosial-video.yml (bütün video yolları buradadır). ses-lugat.yml və video-arxiv.yml-də video-ssenari.cjs-in şərti require-ları
// (gemini-say, video-yazi, video-arxiv) siyahıda yoxdur — onlar orada işlənmir; ayrıca yoxlanmalıdır.
test("sparse checkout: every local require of a Node script shipped by sosial-video.yml is shipped too (transitively)", () => {
  const wfs = ["sosial-video.yml", "paylasim-tekrar.yml"];
  let yoxlanan = 0;
  for (const wf of wfs) {
    for (const m of read(`.github/workflows/${wf}`).matchAll(/sparse-checkout: \|\n([\s\S]*?)\n\s*sparse-checkout-cone-mode/g)) {
      const list = m[1].split("\n").map(s => s.trim()).filter(Boolean);
      const var_ = p => list.some(e => e === p || (e.endsWith("/") && p.startsWith(e)));
      const novbe = list.filter(p => /^\.github\/scripts\/[\w.-]+\.cjs$/.test(p)), gorulen = new Set(novbe);
      while (novbe.length) {
        const f = novbe.shift();
        if (!fs.existsSync(path.join(root, f))) continue;
        for (const r of read(f).matchAll(/require\(\s*["']\.\/([\w.-]+\.cjs)["']\s*\)/g)) {
          const p = `.github/scripts/${r[1]}`;
          yoxlanan++;
          assert.ok(var_(p), `${wf}: ${f} → ${p} sparse-checkout-da yoxdur`);
          if (!gorulen.has(p)) { gorulen.add(p); novbe.push(p); }
        }
      }
    }
  }
  assert.ok(yoxlanan > 30, `${yoxlanan} require yoxlandı`);
});
