// Birdəfəlik: yeganə müsbət nümunə (crossmediaaz/25665, «azyaşlı») — ayrıca kadr sorğusu ilə birgə sorğu N dəfə, tam mətnlə.
"use strict";
const fs = require("fs"), path = require("path");
const R = p => require(path.resolve(".github/scripts", p));
const M = R("video-menbe.cjs"), VK = R("video-kanal.cjs"), VQ = R("video-qayda.cjs");
const N = Number(process.env.N || 4);
(async () => {
  const dir = fs.mkdtempSync("/tmp/u-"), post = "crossmediaaz/25665";
  const html = await VK.oxu(`https://t.me/${post}?embed=1&mode=tme`, fetch);
  const p = VK.tgPostlar(html).find(x => x.post.toLowerCase() === post);
  const metn = VK.metnTemiz(p.text).slice(0, 400), basliq = metn.split(/(?<=[.!?…])\s+/)[0].slice(0, 110);
  await VK.tgEmbed(post, { dir, log: () => {}, fetch });
  const file = path.join(dir, M.FAYL), jpg = (M.kadrlar(file) || []).slice(0, M.KADR_SAY);
  const x = { title: basliq, text: metn, menbeVideo: { kredit: "crossmediaaz" } }, prompt = M.kadrPromptOf(x, jpg.length);
  console.log(`mətn: ${metn.slice(0, 200)}; kadr ${jpg.length}`);
  for (const [ad, env] of [["ayrıca", { ...process.env, VIDEO_BIRGE: "0" }], ["birgə", { ...process.env, VIDEO_BIRGE: "1" }]]) {
    for (let i = 0; i < N; i++) {
      const g = await M.kadrSor(prompt, jpg, { env, fetch, log: () => {}, ortuk: file });
      console.log(JSON.stringify({ ad, i, hokm: g.yox || VQ.kadrHokmu(g.j) || "kecdi", usaq: g.j?.usaq, sebeb: String(g.j?.sebeb || "").slice(0, 120), ortuk: Array.isArray(g.j?.ortukler) ? g.j.ortukler.length : null }));
    }
  }
})();
