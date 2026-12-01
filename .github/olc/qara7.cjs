// MÜVƏQQƏTİ (birləşmir): son günlərin paylaşılmış videolarında qara/donmuş kadr (artefakt 3 gün) — yeni qapının hökmü.
"use strict";
const fs = require("fs"), path = require("path"), { execFileSync } = require("child_process");
const VO = require(path.resolve(".github/scripts/video-ortuk.cjs"));
const repo = process.env.GITHUB_REPOSITORY, tok = process.env.GH_TOKEN;
const api = async p => { for (let k = 0; k < 4; k++) { try { return await (await fetch(`https://api.github.com/repos/${repo}/${p}`, { headers: { authorization: `Bearer ${tok}` } })).json(); } catch { await new Promise(r => setTimeout(r, 3000)); } } return {}; };
(async () => {
  const since = new Date(Date.now() - 7 * 86400e3).toISOString().slice(0, 19) + "Z", runs = [];
  for (let p = 1; p <= 8; p++) { const r = await api(`actions/workflows/sosial-video.yml/runs?branch=main&per_page=100&page=${p}&created=>${since}`); const w = (r.workflow_runs || []).filter(x => x.event !== "pull_request"); runs.push(...w); if (w.length < 100) break; }
  let n = 0, gec = 0;
  for (const run of runs) {
    const a = (await api(`actions/runs/${run.id}/artifacts`)).artifacts?.find(x => x.name === "video-xeber" && !x.expired);
    if (!a) continue;
    const d = fs.mkdtempSync("/tmp/q-");
    try {
      execFileSync("curl", ["-sfL", "-H", `authorization: Bearer ${tok}`, a.archive_download_url, "-o", `${d}/a.zip`]);
      try { execFileSync("unzip", ["-o", "-q", `${d}/a.zip`, "video.mp4", "video.json", "-d", d]); } catch { continue; }
      if (!fs.existsSync(`${d}/video.mp4`)) continue;
      const meta = JSON.parse(fs.readFileSync(`${d}/video.json`, "utf8"));
      let pay = ""; try { pay = execFileSync("gh", ["run", "view", String(run.id), "--log"], { encoding: "utf8", maxBuffer: 256 << 20 }).split("\n").map(l => l.match(/(facebook|instagram|youtube|tiktok): video paylaşıldı/)?.[1]).filter(Boolean).join("+"); } catch {}
      const h = VO.qaraDonmus(`${d}/video.mp4`, meta);
      n++;
      const o = { is: run.id, vaxt: run.created_at.slice(5, 16), basliq: String(meta.title).slice(0, 70), paylasildi: pay || "-", hokm: h.gecmir ? "GETMƏZ" : h.izah ? "keçir" : "yoxlanmır (görüntüsüz)", izah: h.gecmir || h.izah || "" };
      if (h.gecmir) gec++;
      if (h.gecmir || (h.pay || 0) > 0.05) console.log("SƏTIR", JSON.stringify(o));
    } catch (e) { console.log("XETA", run.id, String(e?.message || e).slice(0, 120)); }
    finally { fs.rmSync(d, { recursive: true, force: true }); }
  }
  console.log("XÜLASƏ", JSON.stringify({ video: n, getmez: gec }));
})();
