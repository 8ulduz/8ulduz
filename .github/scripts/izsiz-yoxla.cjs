// Birdəfəlik (2026-11-29; birləşmir): hər üsulun orta kadrında Gemini OCR — örtüyün yerində oxunan yazı/nişan qalıbmı (yeni qapının yolu).
"use strict";
const fs = require("fs"), path = require("path");
const VO = require(path.resolve(".github/scripts/video-ortuk.cjs")), M = require(path.resolve(".github/scripts/video-menbe.cjs"));
const OUT = "/tmp/izsiz", env = process.env;
const ust = (b, q) => Array.isArray(q) && q.length === 4 && q[0] / 1000 < b.y1 + 0.02 && q[2] / 1000 > b.y0 - 0.02 && q[1] / 1000 < b.x1 + 0.02 && q[3] / 1000 > b.x0 - 0.02;
(async () => {
  const o = JSON.parse(fs.readFileSync(`${OUT}/olcu.json`, "utf8"));
  for (const k of o["kliplər"]) {
    if (k.xeta) continue;
    for (const ad of ["orijinal", ...Object.keys(k.usullar).filter(a => a !== "orijinal")]) {
      const f = `${OUT}/${k.id}/${ad}.jpg`;
      if (!fs.existsSync(f)) continue;
      const r = await M.kadrSor(VO.ON_PROMPT, [fs.readFileSync(f)], { env, log: () => {} });
      const kd = r.j?.kadrlar?.[0];
      if (!kd) { (k.usullar[ad] ||= {}).ocr = `yoxlanmadı (${r.yox || "kadr yoxdur"})`; continue; }
      const qalan = [...(kd.yazilar || []).filter(y => y.sehne !== true).map(y => ({ m: y.metn, b: y.box })), ...(kd.nisanlar || []).map(n => ({ m: `nişan: ${n.ad}`, b: n.box }))]
        .filter(y => k.qutular.some(b => ust(b, y.b)));
      (k.usullar[ad] ||= {}).ocr = qalan.length ? `qalıb: ${qalan.map(y => `«${String(y.m).slice(0, 40)}»`).join(", ")}` : "təmiz";
      console.log(k.id, ad, k.usullar[ad].ocr);
    }
  }
  fs.writeFileSync(`${OUT}/olcu.json`, JSON.stringify(o, null, 1));
})();
