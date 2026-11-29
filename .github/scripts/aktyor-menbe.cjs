// Birdəfəlik (2026-11-29; birləşmir): aktyor klipinin (iş 46280397051) mənbə faylı — ffprobe, toxunulmamış kadr, kəskin iç görüntünün
// qutusu, bizim montajın xəritəsi. Yalnız oxuyur.
"use strict";
const fs = require("fs"), path = require("path"), { execFileSync, spawnSync } = require("child_process");
const env = process.env, repo = env.GITHUB_REPOSITORY, tok = env.GH_TOKEN, OUT = "/tmp/aktyor", dir = "/tmp/in/aktyor";
const gh = async p => (await fetch(`https://api.github.com/repos/${repo}/${p}`, { headers: { authorization: `Bearer ${tok}`, accept: "application/vnd.github+json" } })).json();
(async () => {
  fs.mkdirSync(OUT, { recursive: true }); fs.mkdirSync(dir, { recursive: true });
  const rep = [];
  const a = (await gh("actions/runs/46280397051/artifacts")).artifacts.find(x => x.name === "video-xeber");
  const r = await fetch(a.archive_download_url, { headers: { authorization: `Bearer ${tok}` } });
  fs.writeFileSync(`${dir}/a.zip`, Buffer.from(await r.arrayBuffer())); execFileSync("unzip", ["-o", "-q", `${dir}/a.zip`, "-d", dir]);
  const x = JSON.parse(fs.readFileSync(`${dir}/xeber.json`, "utf8")), mv = x.menbeVideo;
  rep.push(`menbeVideo: ${JSON.stringify({ url: String(mv.url).slice(0, 80) + "…", kredit: mv.kredit, w: mv.w, h: mv.h, dur: mv.dur })}`);
  const src = `${dir}/menbe.mp4`, q = await fetch(mv.url, { headers: { "user-agent": "Mozilla/5.0" } });
  if (!q.ok) { rep.push(`yüklənmədi: HTTP ${q.status}`); fs.writeFileSync(`${OUT}/hesabat.md`, rep.join("\n")); console.log(rep.join("\n")); return; }
  fs.writeFileSync(src, Buffer.from(await q.arrayBuffer()));
  const pr = JSON.parse(execFileSync("ffprobe", ["-v", "error", "-show_entries", "stream=codec_type,codec_name,width,height,r_frame_rate,avg_frame_rate,bit_rate,sample_aspect_ratio,display_aspect_ratio:stream_tags=rotate:format=duration,size,bit_rate", "-of", "json", src]));
  rep.push("ffprobe:", "```", JSON.stringify(pr, null, 1), "```");
  const v = pr.streams.find(s => s.codec_type === "video"), W = v.width, H = v.height, D = Number(pr.format.duration);
  execFileSync("ffmpeg", ["-v", "error", "-y", "-ss", "3.6", "-i", src, "-frames:v", "1", `${OUT}/aktyor-menbe-xam.png`]);
  execFileSync("ffmpeg", ["-v", "error", "-y", "-ss", "8.5", "-i", src, "-frames:v", "1", `${OUT}/aktyor-menbe-xam-2.png`]);
  // Kəskinlik: 8 kadrın boz qradiyenti; sətir/sütun profili.
  const n = 8, grad = new Float64Array(W * H);
  for (let k = 0; k < n; k++) {
    const b = spawnSync("ffmpeg", ["-v", "error", "-ss", String((D * (k + 0.5)) / n), "-i", src, "-frames:v", "1", "-f", "rawvideo", "-pix_fmt", "gray", "pipe:1"], { maxBuffer: 64 << 20 }).stdout;
    for (let y = 0; y + 1 < H; y++) for (let xx = 0; xx + 1 < W; xx++) { const i = y * W + xx; grad[i] += Math.abs(b[i + 1] - b[i]) + Math.abs(b[i + W] - b[i]); }
  }
  const row = Array.from({ length: H }, (_, y) => { let s = 0; for (let xx = Math.round(W * 0.2); xx < W * 0.8; xx++) s += grad[y * W + xx]; return s / (W * 0.6) / n; });
  const med = arr => [...arr].sort((p, q2) => p - q2)[Math.floor(arr.length / 2)];
  const fon = med([...row.slice(0, Math.round(H * 0.08)), ...row.slice(Math.round(H * 0.92))]);
  const sm = (arr, r0) => arr.map((_, i) => { let s = 0, c = 0; for (let j = i - r0; j <= i + r0; j++) if (j >= 0 && j < arr.length) { s += arr[j]; c++; } return s / c; });
  const rs = sm(row, 6), ry = rs.map((s, y) => (s > fon * 3 ? y : -1)).filter(y => y >= 0);
  const y0 = ry[0], y1 = ry.at(-1);
  const col = Array.from({ length: W }, (_, xx) => { let s = 0; for (let y = y0; y <= y1; y++) s += grad[y * W + xx]; return s / (y1 - y0 + 1) / n; });
  const cs = sm(col, 6), cx = cs.map((s, xx) => (s > fon * 3 ? xx : -1)).filter(xx => xx >= 0);
  rep.push(`fon (bulanıq) qradiyenti: ${fon.toFixed(2)}; kəskin sətirlər: y ${y0}–${y1}; sütunlar: x ${cx[0]}–${cx.at(-1)} (mənbə ${W}×${H})`);
  rep.push(`sətir profili (hər 40 px): ${rs.filter((_, y) => y % 40 === 0).map((s, i) => `${i * 40}:${s.toFixed(1)}`).join(" ")}`);
  // Bizim montaj: mənbə → 1080×1920 xəritəsi.
  const VX = require(path.resolve(".github/scripts/video-xeber.cjs")), VO = require(path.resolve(".github/scripts/video-ortuk.cjs"));
  const m = VO.xerite({ w: W, h: H, cx: 0.5 }, VX.W, VX.H, false);
  rep.push(`xəritə (video-ortuk xerite, cx 0.5): ${JSON.stringify(m)}`);
  const sx = VX.W / W, sy = VX.H / H;
  rep.push(`sadə miqyas ${sx.toFixed(3)}×${sy.toFixed(3)} → kəskin iç görüntü bizim kadrda ≈ x ${Math.round(cx[0] * sx)}–${Math.round(cx.at(-1) * sx)}, y ${Math.round(y0 * sy)}–${Math.round(y1 * sy)}`);
  fs.writeFileSync(`${OUT}/hesabat.md`, rep.join("\n") + "\n");
  console.log(rep.join("\n"));
})().catch(e => { console.error(e); process.exitCode = 1; });
