// Birdəfəlik (2026-11-29; birləşmir): extremestars Telegram kanalından 3–5 real nümunə — rusca mətn → Gemini (dil qapısı ilə) azərbaycanca
// şərh, faylın endirilməsi, Whisper səs qrupu (video_qrup.py). Yalnız oxuyur, heç nə paylaşmır.
"use strict";
const fs = require("fs"), path = require("path"), { spawnSync } = require("child_process");
const H = require("./video-hesab.cjs"), VK = require("./video-kanal.cjs"), M = require("./video-menbe.cjs"), SV = require("./sosial-video.cjs");
const app = require("./topics.cjs").loadApp(path.join(__dirname, "..", ".."));
const policy = a => app.xariciPozur(a);
const OUT = "/tmp/tgolc";
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const m = H.hesablar().list.find(x => x.platforma === "telegram");
  const o = { ...H.options({ HESAB_MAX_SAAT: String(24 * 180) }) }, state = SV.readState("/yoxdur", Date.now()), now = Date.now();
  let url = `https://t.me/s/${m.kanal}`, posts = [];
  for (let i = 0; i < 4 && url; i++) {
    const html = await VK.oxu(url, fetch);
    const k = VK.tgKanal(html);
    posts.push(...k.postlar);
    const min = Math.min(...k.postlar.map(p => Number(p.id)).filter(Number.isFinite));
    url = Number.isFinite(min) ? `https://t.me/s/${m.kanal}?before=${min}` : "";
  }
  const vid = posts.filter(p => p.video || p.dur);
  const rows = [`# t.me/${m.kanal}: ${posts.length} post, ${vid.length} video, ${vid.filter(p => VK.TG_FAYL.test(p.video || "")).length}-i birbaşa faylla`, ""];
  const say = {};
  let n = 0;
  for (const p of vid.sort((a, b) => b.at - a.at)) {
    const c = H.tgNamized(p, m), s = H.suz(c, { now, o, state, policy });
    const sebeb = s.bos || s.yox || "";
    say[sebeb || "uyğun"] = (say[sebeb || "uyğun"] || 0) + 1;
    if (sebeb || n >= 5) continue;
    n++;
    const dir = path.join(OUT, `n${n}`);
    fs.mkdirSync(dir, { recursive: true });
    const t0 = Date.now(), r = await H.metnYaz(c, { env: process.env, fetch, policy, log: l => rows.push(`    jurnal: ${l}`) });
    const err = await M.indir(c.video, path.join(dir, M.FAYL), fetch, "https://t.me/").catch(e => String(e?.message || e));
    let qrup = "";
    if (!err) {
      fs.writeFileSync(path.join(dir, "xeber.json"), JSON.stringify({ id: c.id, tur: "hesab", kind: "hesab", title: r.title || "x", menbeVideo: { file: M.FAYL } }));
      const q = spawnSync("python3", [path.join(__dirname, "video_qrup.py"), path.join(dir, "xeber.json")], { encoding: "utf8" });
      qrup = (q.stdout || q.stderr || "").trim().split("\n").pop();
    }
    rows.push(`## ${n}. ${c.link} (${new Date(c.at).toISOString().slice(0, 10)}, ${c.baxis} baxış, ${c.dur} s)`, "",
      `**Rusca mətn:** ${c.metn.slice(0, 500)}`, "",
      r.title ? `**Başlıq:** ${r.title}\n\n**Azərbaycanca şərh:** ${r.text}${r.qisa ? `\n\n**Qısa başlıq:** ${r.qisa}` : ""}` : `**Mətn yazılmadı:** ${r.yox || r.gec}`, "",
      `**Fayl:** ${err ? `alınmadı (${err})` : "endirildi"} · **Səs qrupu (Whisper):** ${qrup || "-"} · Gemini ${Math.round((Date.now() - t0) / 1000)} s`, "");
  }
  rows.splice(1, 0, `Süzgəc: ${Object.entries(say).map(([k, v]) => `${k} ${v}`).join(", ")}`);
  fs.writeFileSync(path.join(OUT, "hesabat.md"), rows.join("\n") + "\n");
  console.log(rows.join("\n"));
})();
