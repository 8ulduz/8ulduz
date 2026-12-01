// MÜVƏQQƏTİ ÖLÇÜ (claude/uz-olc; birləşmir): son 3 günün «üfüqi, ağıllı kəsildi» videolarında üz kəsilibmi; Rümeysa əvvəl/sonra.
"use strict";
const fs = require("fs"), path = require("path"), { execFileSync } = require("child_process");
const V = require(path.resolve(".github/scripts/video-xeber.cjs"));
const M = require(path.resolve(".github/scripts/video-menbe.cjs"));
const repo = process.env.GITHUB_REPOSITORY, tok = process.env.GH_TOKEN, OUT = "/tmp/out";
const api = async p => { for (let k = 0; k < 4; k++) { try { return await (await fetch(`https://api.github.com/repos/${repo}/${p}`, { headers: { authorization: `Bearer ${tok}` } })).json(); } catch { await new Promise(r => setTimeout(r, 3000)); } } return {}; };
const probe = f => JSON.parse(execFileSync("ffprobe", ["-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height:format=duration", "-of", "json", f], { encoding: "utf8" }));
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const since = new Date(Date.now() - 3 * 86400e3).toISOString().slice(0, 19) + "Z", runs = [];
  for (let p = 1; p <= 5; p++) { const r = await api(`actions/workflows/sosial-video.yml/runs?branch=main&status=success&per_page=100&page=${p}&created=>${since}`); const w = (r.workflow_runs || []).filter(x => x.event !== "pull_request"); runs.push(...w); if (w.length < 100) break; }
  const say = { is: runs.length, video: 0, kesilen: 0, uzBilinmir: 0, uzYox: 0, uzKesildi: 0, uzTam: 0, tamEnOlardi: 0, alinmadi: 0 }, rows = [];
  for (const run of runs) {
    const a = (await api(`actions/runs/${run.id}/artifacts`)).artifacts?.find(x => x.name === "video-xeber" && !x.expired);
    if (!a) continue;
    const dir = fs.mkdtempSync("/tmp/u-");
    try {
      execFileSync("curl", ["-sfL", "-H", `authorization: Bearer ${tok}`, a.archive_download_url, "-o", `${dir}/a.zip`]);
      try { execFileSync("unzip", ["-o", "-q", `${dir}/a.zip`, "xeber.json", "video.json", "kadr-*.png", "-d", dir]); } catch {}
      if (!fs.existsSync(`${dir}/video.json`)) continue;
      const x = JSON.parse(fs.readFileSync(`${dir}/xeber.json`, "utf8")), v = JSON.parse(fs.readFileSync(`${dir}/video.json`, "utf8"));
      if (!x.menbeVideo) continue;
      say.video++;
      if (!(v.kesilen > 0)) continue;
      say.kesilen++;
      const uz = x.ortuk?.uzler;
      const o = { is: run.id, vaxt: run.created_at.slice(5, 16), tur: x.tur || x.kind, basliq: String(x.title).slice(0, 60), kesilen: `${v.kesilen}/${v.kadr}` };
      if (!Array.isArray(uz)) { say.uzBilinmir++; o.hokm = "üzlər bilinmir"; rows.push(o); console.log(JSON.stringify(o)); continue; }
      if (!uz.length) { say.uzYox++; continue; }
      const file = path.join(dir, M.FAYL);
      try { execFileSync("curl", ["-sfL", "-A", "Mozilla/5.0", "--max-time", "120", x.menbeVideo.url, "-o", file]); } catch {}
      if (!fs.existsSync(file) || fs.statSync(file).size < 10000) { say.alinmadi++; o.hokm = "klip yüklənmədi"; rows.push(o); console.log(JSON.stringify(o)); continue; }
      const pr = probe(file), w = pr.streams[0].width, h = pr.streams[0].height, frac = (h * V.W / V.H) / w;
      const ss = Number(v.klipBas) || 0, cx = V.focusOf({ file, w, h, ss, d: 6 }, { cwd: dir });
      const x0 = Math.min(...uz.map(u => u.x0)), x1 = Math.max(...uz.map(u => u.x1));
      const sw = Math.round(V.H * w / h / 2) * 2, px = Math.max(0, Math.min(sw - V.W, Math.round(cx * sw - V.W / 2))), a0 = px / sw, a1 = (px + V.W) / sw;
      const kesilir = x0 < a0 - 0.01 || x1 > a1 + 0.01, q = V.uzKesim({ file, w, h, cx }, uz);
      Object.assign(o, { olcu: `${w}×${h}`, pencere: `${a0.toFixed(2)}–${a1.toFixed(2)}`, uz: `${x0.toFixed(2)}–${x1.toFixed(2)}`, yeni: q ? (q.tamEn ? "tam en" : `cx ${q.cx}`) : "-" });
      if (kesilir) { say.uzKesildi++; o.hokm = "üz kəsilib"; for (const k of [2, 4]) { const s = `${dir}/kadr-${k}.png`; if (fs.existsSync(s)) fs.copyFileSync(s, `${OUT}/${run.id}-kadr-${k}.png`); } }
      else { say.uzTam++; o.hokm = "üz tam görünür"; }
      if (q?.tamEn) say.tamEnOlardi++;
      rows.push(o); console.log(JSON.stringify(o));
    } catch (e) { console.log(JSON.stringify({ is: run.id, xeta: String(e?.message || e).slice(0, 160) })); }
    finally { fs.rmSync(dir, { recursive: true, force: true }); }
  }
  fs.writeFileSync(`${OUT}/uz.json`, JSON.stringify({ say, rows }, null, 1));
  console.log("XÜLASƏ", JSON.stringify(say));
})();
