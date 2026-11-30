// MÜVƏQQƏTİ ÖLÇÜ (claude/serhed-olc; birləşmir): son 3 günün hazırlanmış videolarında klipin səs sərhədi — köhnə montaj söz/misra ortasında
// başladıb-bitirirdimi, yeni qayda (video-serhed.cjs) ilə neçəsi düzəlir, neçəsi rədd olur. Heç nə paylaşmır.
"use strict";
const fs = require("fs"), path = require("path"), { execFileSync } = require("child_process");
const R = p => require(path.resolve(".github/scripts", p));
const SR = R("video-serhed.cjs"), VK = R("video-kanal.cjs"), M = R("video-menbe.cjs");
const repo = process.env.GITHUB_REPOSITORY, tok = process.env.GH_TOKEN, OUT = "/tmp/out", N = Number(process.env.N || 150);
const api = async p => { for (let k = 0; k < 4; k++) { try { return await (await fetch(`https://api.github.com/repos/${repo}/${p}`, { headers: { authorization: `Bearer ${tok}` } })).json(); } catch (e) { await new Promise(r => setTimeout(r, 3000 * (k + 1))); } } return {}; };
const sozler = file => { try { return JSON.parse(execFileSync("python3", ["-c", "import sys,json; sys.path.insert(0,'.github/scripts'); import video_qrup as Q; print(json.dumps(Q.soz_vaxtlari(sys.argv[1])))", file], { encoding: "utf8", timeout: 300000 }).trim().split("\n").pop()); } catch (e) { return null; } };
const klip = async (x, dir) => {
  const file = path.join(dir, M.FAYL), mv = x.menbeVideo || {};
  try { execFileSync("curl", ["-sfL", "-A", "Mozilla/5.0", "--max-time", "120", mv.url, "-o", file]); if (fs.statSync(file).size > 10000) return file; } catch {}
  const post = String(mv.sehife || x.link || "").match(/t\.me\/(?:s\/)?([A-Za-z0-9_]+\/\d+)/)?.[1];
  if (post) { try { const m = await VK.tgEmbed(post, { dir, log: () => {}, fetch }); if (m && fs.existsSync(file)) return file; } catch {} }
  return null;
};
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const since = new Date(Date.now() - 3 * 86400e3).toISOString().slice(0, 19) + "Z", runs = [];
  for (let p = 1; p <= 5; p++) { const r = await api(`actions/workflows/sosial-video.yml/runs?branch=main&status=success&per_page=100&page=${p}&created=>${since}`); const w = (r.workflow_runs || []).filter(x => x.event !== "pull_request"); runs.push(...w); if (w.length < 100) break; }
  const rows = [], say = { is: runs.length, video: 0, oxunus: 0, sessiz: 0, olculdu: 0, kesik: 0, duzelir: 0, redd: 0, tebii: 0, alinmadi: 0 };
  for (const run of runs) {
    if (say.video >= N) break;
    const a = (await api(`actions/runs/${run.id}/artifacts`)).artifacts?.find(x => x.name === "video-xeber" && !x.expired);
    if (!a) continue;
    const dir = fs.mkdtempSync("/tmp/s-");
    try {
      execFileSync("curl", ["-sfL", "-H", `authorization: Bearer ${tok}`, a.archive_download_url, "-o", `${dir}/a.zip`]);
      try { execFileSync("unzip", ["-o", "-q", `${dir}/a.zip`, "xeber.json", "video.json", "-d", dir]); } catch { continue; }
      if (!fs.existsSync(`${dir}/video.json`)) continue;
      const x = JSON.parse(fs.readFileSync(`${dir}/xeber.json`, "utf8")), v = JSON.parse(fs.readFileSync(`${dir}/video.json`, "utf8"));
      if (!x.menbeVideo || x.xidmet || x.tur === "hava") continue;
      say.video++;
      const o = { is: run.id, vaxt: run.created_at.slice(5, 16), tur: x.tur || x.kind, basliq: String(x.title).slice(0, 60), qrup: v.ses_qrup ? `${v.ses_qrup.grup}/${v.ses_qrup.qol}` : "" };
      if (v.voice) { say.oxunus++; o.hokm = "oxunuşlu — mənbənin səsi eşidilmir"; rows.push(o); continue; }
      const file = await klip(x, dir);
      if (!file) { say.alinmadi++; o.hokm = "klip yüklənmədi"; rows.push(o); console.log(JSON.stringify(o)); continue; }
      const kd = Number(v.klipDur) || 0, w = v.klipSon > 0 ? [v.klipBas || 0, +((v.klipBas || 0) + v.klipSon).toFixed(2)] : [0, +Math.min(kd || v.duration, v.duration).toFixed(2)];
      const sz = sozler(file), s = SR.serhed(SR.enerji(file, w[0], w[1]), sz, w);
      say.olculdu++;
      Object.assign(o, { pencere: w, soz: sz ? sz.length : null, kesikBas: s.kesikBas, kesikSon: s.kesikSon, setir: SR.setir(s, w, { sozSay: sz ? sz.length : null }).replace(/^video: sərhəd — /, "") });
      if (s.sessiz) { say.sessiz++; o.hokm = "səs yoxdur"; }
      else if (s.kesikBas || s.kesikSon) { say.kesik++; if (s.redd) { say.redd++; o.hokm = "rədd"; } else { say.duzelir++; o.hokm = "düzəlir"; } }
      else { say.tebii++; o.hokm = "təbii"; }
      if (sz && (s.kesikSon || s.kesikBas)) {
        const sonSoz = sz.filter(q => q[0] < w[1]).at(-1), ilk = sz.find(q => q[1] > w[0]);
        o.sonSoz = sonSoz; o.ilkSoz = ilk;
      }
      rows.push(o); console.log(JSON.stringify(o));
    } catch (e) { console.log(JSON.stringify({ is: run.id, xeta: String(e?.message || e).slice(0, 160) })); }
    finally { fs.rmSync(dir, { recursive: true, force: true }); }
  }
  fs.writeFileSync(`${OUT}/serhed.json`, JSON.stringify({ say, rows }, null, 1));
  console.log("XÜLASƏ", JSON.stringify(say));
})();
