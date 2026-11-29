// Birdəfəlik (2026-11-29; birləşmir): yeni son qapı (OCR + bizim ASS sətirləri) — paylaşılmış videolarda. Aktyor (yad altyazı) saxlanmalı,
// təmiz videolar keçməlidir. Hər videoda 2 dəfə (Gemini sabitdirmi). Yalnız oxuyur, heç nə paylaşmır.
"use strict";
const fs = require("fs"), path = require("path"), { execFileSync, spawnSync } = require("child_process");
const env = process.env, repo = env.GITHUB_REPOSITORY, tok = env.GH_TOKEN, OUT = "/tmp/ortuk3";
const VO = require(path.resolve(".github/scripts/video-ortuk.cjs"));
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
const jpg = (video, t) => spawnSync("ffmpeg", ["-v", "error", "-ss", String(t), "-i", video, "-frames:v", "1", "-vf", "scale=540:-2", "-q:v", "4", "-f", "image2", "-c:v", "mjpeg", "pipe:1"], { maxBuffer: 16 << 20 }).stdout;
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const rep = [], M = require(path.resolve(".github/scripts/video-menbe.cjs"));
  const ids = (env.OLC_IDS || "").split(/\s+/).filter(Boolean);
  for (const id of ids) {
    const dir = `/tmp/in/${id}`;
    if (!(await artefakt(id, dir))) { rep.push(`${id}: artefakt yoxdur`); continue; }
    const meta = JSON.parse(fs.readFileSync(path.join(dir, "video.json"), "utf8"));
    if (!meta.menbeVideo) { rep.push(`${id}: mənbə videosu yoxdur (${meta.title}) — qapı işləmir`); continue; }
    if (!fs.existsSync(path.join(dir, "video.ass"))) { rep.push(`${id}: video.ass yoxdur`); continue; }
    const bizim = VO.assYazilar(fs.readFileSync(path.join(dir, "video.ass"), "utf8"));
    const d = Number(meta.duration) || 30, son = Number(meta.outroAt) || d - 3;
    const vaxtlar = [0.25, 0.45, 0.65, 0.85].map(k => Math.round(Math.min(son - 0.5, d * k) * 10) / 10).filter(t => t > 0);
    const kadrlar = vaxtlar.map(t => jpg(path.join(dir, "video.mp4"), t));
    const kd = path.join(OUT, id); fs.mkdirSync(kd, { recursive: true });
    kadrlar.forEach((b, i) => fs.writeFileSync(path.join(kd, `kadr-${i + 1}.jpg`), b));
    fs.copyFileSync(path.join(dir, "video.ass"), path.join(kd, "video.ass"));
    rep.push(`## ${id} — ${meta.title}`, `kadrlar: ${vaxtlar.join(", ")} s; ASS: ${bizim.length} sətir`);
    for (let c = 1; c <= 2; c++) {
      const cavab = [];
      const kadrSor = async (...a) => { const r = await M.kadrSor(...a); cavab.push(r.j || r.yox); return r; };
      const r = await VO.yoxla("v.mp4", { env, vaxtlar, bizim, deps: { kadrlar: () => kadrlar, kadrSor } });
      fs.writeFileSync(path.join(kd, `ocr-${c}.json`), JSON.stringify(cavab, null, 1));
      rep.push(`cəhd ${c}: ${r.ok ? `keçdi (bizim ${r.say.bizim}, səhnə ${r.say.sehne})` : r.gecmir}${r.yad?.length > 1 ? ` | hamısı: ${r.yad.map(y => `«${y.metn.slice(0, 50)}» k${y.kadr}`).join("; ")}` : ""}`);
    }
    // Montajdan əvvəl (OCR, bizim siyahı boş): mənbə klipi təmizləmə planı ilə.
    try {
      const x = JSON.parse(fs.readFileSync(path.join(dir, "xeber.json"), "utf8")), u = x.menbeVideo?.url;
      const src = path.join(dir, "menbe.mp4"), ref = /t\.me|telesco/.test(u || "") ? "https://t.me/" : /twimg/.test(u || "") ? "https://x.com/" : "";
      const r = u ? await fetch(u, { headers: { "user-agent": "Mozilla/5.0", ...(ref ? { referer: ref } : {}) }, signal: AbortSignal.timeout(90000) }) : null;
      if (!r?.ok) rep.push(`montajdan əvvəl: klip yüklənmədi (${r ? `HTTP ${r.status}` : "url yoxdur"})`);
      else {
        fs.writeFileSync(src, Buffer.from(await r.arrayBuffer()));
        const VX = require(path.resolve(".github/scripts/video-xeber.cjs")), olcu = VX.menbeKlip(src), t = await VO.tap(src, { env });
        if (t.redd) rep.push(`montajdan əvvəl: tapma rədd — ${t.redd}`);
        else {
          const plan = VX.ortukKlip({ file: src, w: olcu.w, h: olcu.h, cx: 0.5, d: 1 }, { sil: t.sil }, VX.prepare(x, { footage: true }));
          for (let c = 1; c <= 2; c++) {
            const cavab = [];
            const kadrSor = async (...a) => { const q = await M.kadrSor(...a); cavab.push(q.j || q.yox); return q; };
            const g = await VO.onYoxla(src, plan, olcu.dur, { env, deps: { kadrSor } });
            fs.writeFileSync(path.join(kd, `on-ocr-${c}.json`), JSON.stringify(cavab, null, 1));
            rep.push(`montajdan əvvəl (OCR) cəhd ${c}: tapma ${t.qutular.length} qutu; ${g.ok ? "keçdi" : g.gecmir}`);
          }
        }
      }
    } catch (e) { rep.push(`montajdan əvvəl: xəta — ${String(e?.message || e).slice(0, 200)}`); }
    rep.push("");
  }
  fs.writeFileSync(path.join(OUT, "hesabat.md"), rep.join("\n") + "\n");
  console.log(rep.join("\n"));
})();
