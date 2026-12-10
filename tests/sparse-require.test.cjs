// Qismən yükləmə (sparse-checkout) ilə işləyən iş axınları: siyahıdakı hər Node skriptinin yerli require-ları (./x.cjs, funksiyanın
// içindəkilər də) siyahıda olmalıdır. 2026-12-01: #575 qadaga.cjs-i video-menbe.cjs, video-sekil.cjs, video-ortuk.cjs-ə qoşdu, sosial-video.yml-in
// siyahısına salmadı — canlı işdə «Cannot find module './qadaga.cjs'» (iş 46660153809), X və kadr yoxlaması olan bütün yollar sındı.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs"), path = require("path");

const root = path.join(__dirname, "..");
const read = f => fs.readFileSync(path.join(root, f), "utf8");

// Bütün iş axınları, istisnasız (sahib 2026-12-10: «birdəki youtube yə video getmir»). 2026-12-09 #793 video-eman.cjs-i youtube.cjs və
// tiktok.cjs-ə qoşdu; test yalnız sosial-video.yml və video-yeniden.yml-i yoxlayırdı — youtube.yml və tiktok.yml-in siyahısında
// video-eman.cjs yox idi, hər yükləmə «Cannot find module './video-eman.cjs'» ilə düşdü (iş 48498742655), bir gün YouTube və TikTok-a
// video getmədi. PR yoxlaması tam nüsxə ilə işlədiyi üçün tutmadı. Şərti (funksiya içindəki) require-lar da sayılır: indi işlənməsə də
// ilk dəyişiklikdə işlənə bilər (ses-lugat.yml, video-arxiv.yml-də 20-yə yaxın belə fayl əskik idi).
test("sparse checkout: every local require of every Node script shipped by any workflow is shipped too (transitively)", () => {
  const wfs = fs.readdirSync(path.join(root, ".github/workflows")).filter(f => f.endsWith(".yml"));
  let yoxlanan = 0, axin = 0;
  for (const wf of wfs) {
    for (const m of read(`.github/workflows/${wf}`).matchAll(/sparse-checkout: \|\n([\s\S]*?)\n\s*sparse-checkout-cone-mode/g)) {
      axin++;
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
  assert.ok(axin > 20 && yoxlanan > 100, `${axin} siyahı, ${yoxlanan} require yoxlandı`);
  for (const wf of ["youtube.yml", "tiktok.yml"]) assert.ok(read(`.github/workflows/${wf}`).includes(".github/scripts/video-eman.cjs"), wf);
});
