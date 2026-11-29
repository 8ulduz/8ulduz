// Birdəfəlik (2026-11-29, düzüm PR-ı; birləşmir): eyni xəbərin köhnə (main) və yeni (PR) düzümlə montajı, Instagram maskası ilə kadrlar.
// «Şamaxı» (iş 46266684272) və avtobus (iş 46251609104, artefakt saxlanırsa). Yalnız oxuyur, heç nə paylaşmır.
"use strict";
const fs = require("fs"), path = require("path"), { execFileSync, spawnSync } = require("child_process");
const env = process.env, repo = env.GITHUB_REPOSITORY, tok = env.GH_TOKEN;
const YENI = path.resolve(".github/scripts"), KOHNE = path.resolve("old/.github/scripts");
const OUT = "/tmp/duzum";
const gh = async p => (await fetch(`https://api.github.com/repos/${repo}/${p}`, { headers: { authorization: `Bearer ${tok}`, accept: "application/vnd.github+json" } })).json();
async function artefakt(runId, dir) {
  const a = (await gh(`actions/runs/${runId}/artifacts`)).artifacts?.find(x => x.name === "video-xeber" && !x.expired);
  if (!a) return false;
  const r = await fetch(a.archive_download_url, { headers: { authorization: `Bearer ${tok}` } });
  if (!r.ok) return false;
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "a.zip"), Buffer.from(await r.arrayBuffer()));
  execFileSync("unzip", ["-o", "-q", path.join(dir, "a.zip"), "-d", dir]);
  return true;
}
async function yukle(url, file) {
  try { const r = await fetch(url, { headers: { "user-agent": "Mozilla/5.0", referer: /cdninstagram/.test(url) ? "https://www.instagram.com/" : "" }, signal: AbortSignal.timeout(60000) });
    if (!r.ok) return `HTTP ${r.status}`; fs.writeFileSync(file, Buffer.from(await r.arrayBuffer())); return ""; } catch (e) { return String(e?.name || e); }
}
// Instagram maskası (sahibin ekran şəkli, 2026-11-29): alt zona y ≥ 1697, düymə sütunu x ≥ 925 və y ≥ 1155, yan kəsilmə 44 px;
// 4:5 lent kəsiyinin alt sərhədi y 1635 (sarı xətt).
const MASKA = ["drawbox=x=0:y=1697:w=1080:h=223:color=red@0.35:t=fill", "drawbox=x=925:y=1155:w=155:h=542:color=red@0.35:t=fill",
  "drawbox=x=0:y=0:w=44:h=1920:color=red@0.35:t=fill", "drawbox=x=1036:y=0:w=44:h=1920:color=red@0.35:t=fill",
  "drawbox=x=0:y=1634:w=1080:h=3:color=yellow@0.9:t=fill"].join(",");
function kadr(video, t, png, maska = true) {
  spawnSync("ffmpeg", ["-v", "error", "-y", "-ss", String(t), "-i", video, "-frames:v", "1", ...(maska ? ["-vf", MASKA] : []), png]);
}
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const rep = [];
  for (const [ad, id] of [["samaxi", "46266684272"], ["avtobus", "46251609104"]]) {
    const dir = `/tmp/in/${ad}`;
    if (!(await artefakt(id, dir))) { rep.push(`${ad}: artefakt yoxdur (iş ${id})`); continue; }
    const x = JSON.parse(fs.readFileSync(path.join(dir, "xeber.json"), "utf8"));
    const src = path.join(dir, x.menbeVideo?.file || "klip-menbe.mp4"), e = x.menbeVideo?.url ? await yukle(x.menbeVideo.url, src) : "url yoxdur";
    if (e) { rep.push(`${ad}: klip yüklənmədi (${e})`); continue; }
    const VO = require(path.join(YENI, "video-ortuk.cjs"));
    const t = await VO.tap(src, {});
    const xin = { ...x, ...(t.redd ? {} : { ortuk: { sil: t.sil, yol: t.yol, say: t.qutular.length } }), ses: false };
    rep.push(`${ad}: ${x.title} — örtük: ${t.redd ? `rədd (${t.redd})` : t.qutular.map(b => `${b.tip} y ${b.y0}–${b.y1}`).join(", ") || "yox"}`);
    for (const [ver, dirScripts] of [["evvel", KOHNE], ["sonra", YENI]]) {
      const V = require(path.join(dirScripts, "video-xeber.cjs"));
      const out = path.join(OUT, `${ad}-${ver}.mp4`);
      try {
        await V.render(xin, out, { voice: false, base: dir });
        const m = JSON.parse(fs.readFileSync(out.replace(/\.mp4$/, ".json"), "utf8"));
        const D = Number(m.duration) || 10, son = Math.max(0.5, D - 1.2);
        for (const [k, s] of [["blok", Math.min(4, D * 0.3)], ["sonluq", son]]) {
          kadr(out, s, path.join(OUT, `${ad}-${ver}-${k}-maska.png`));
          kadr(out, s, path.join(OUT, `${ad}-${ver}-${k}.png`), false);
          if (k === "sonluq") for (const w of [720, 648]) spawnSync("ffmpeg", ["-v", "error", "-y", "-i", path.join(OUT, `${ad}-${ver}-${k}.png`), "-vf", `scale=${w}:-2:flags=bicubic`, path.join(OUT, `${ad}-${ver}-${k}-${w}.png`)]);
        }
        const blokYeni = ver === "sonra" ? JSON.stringify(V.blok(V.prepare(xin, { footage: true }))) : "";
        rep.push(`  ${ver}: ${D} s ${blokYeni}`);
      } catch (err) { rep.push(`  ${ver}: render alınmadı — ${String(err?.message || err).slice(0, 300)}`); }
    }
  }
  fs.writeFileSync(path.join(OUT, "hesabat.md"), rep.join("\n") + "\n");
  console.log(rep.join("\n"));
})();
