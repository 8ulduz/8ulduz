// SI qapısının (video-ai.cjs) canlı kalibrovkası: real Gemini, heç nə yazılmır, heç kimə mesaj getmir.
//   node ai-yoxla.cjs x:<status nömrəsi> art:<iş nömrəsi>:<fayl> url:<mp4 ünvanı> …
// x: — FxTwitter ilə X videosu (mətn, icma qeydi də); art: — video işinin artefaktından hazır video (gh run download); url: — birbaşa mp4.
"use strict";
const fs = require("fs"), os = require("os"), path = require("path"), { execFileSync } = require("child_process");
const VAI = require("./video-ai.cjs");
(async () => {
  const items = process.argv.slice(2);
  const out = [];
  for (const it of items) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ai-")), x = { id: it, tur: "x", menbeVideo: { file: "klip.mp4" } };
    try {
      if (it.startsWith("x:")) {
        const id = it.slice(2), j = await (await fetch(`https://api.fxtwitter.com/i/status/${id}`)).json(), t = j.tweet;
        const v = (t.media?.all || []).find(m => m.type === "video" || m.type === "gif"); if (!v) throw new Error("video yoxdur");
        const best = (v.formats || []).filter(f => f.container === "mp4").sort((a, b) => (b.bitrate || 0) - (a.bitrate || 0))[0]?.url || v.url;
        fs.writeFileSync(path.join(dir, "klip.mp4"), Buffer.from(await (await fetch(best)).arrayBuffer()));
        Object.assign(x, { sourceUrl: t.url, source: `${t.author.name} (X)`, baxis: t.views, publishedAt: new Date(t.created_timestamp * 1000).toISOString(), sahibMetn: t.text });
      } else if (it.startsWith("art:")) {
        const [, run, file] = it.split(":");
        execFileSync("gh", ["run", "download", run, "-R", "8ulduz/8ulduz", "-D", dir + "/a"], { stdio: "inherit" });
        const f = execFileSync("find", [dir + "/a", "-name", file]).toString().trim().split("\n")[0];
        fs.copyFileSync(f, path.join(dir, "klip.mp4")); x.tur = "xeber"; x.source = `art ${run}`;
      } else if (it.startsWith("url:")) {
        fs.writeFileSync(path.join(dir, "klip.mp4"), Buffer.from(await (await fetch(it.slice(4))).arrayBuffer()));
      }
      const t0 = Date.now();
      const r = await VAI.yoxla(x, { dir, env: { ...process.env, VIDEO_DOGRULA: "1" }, log: l => console.log(`  ${l}`) });
      const k = r.redd ? "REDD" : r.saxla ? "SAXLA" : r.gozle ? "GÖZLƏ" : "KEÇDİ";
      console.log(`SONUC ${k.padEnd(6)} ${it} — ${r.verdikt || ""} ${r.etibar ?? ""} ${r.redd || r.saxla || r.gozle || r.yol || ""} (${Date.now() - t0} ms)`);
      out.push({ it, k, r });
    } catch (e) { console.log(`SONUC XETA ${it}: ${String(e?.message || e).slice(0, 200)}`); }
  }
})();
