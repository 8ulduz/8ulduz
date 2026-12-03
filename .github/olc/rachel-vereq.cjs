// Birdəfəlik ölçü (birləşmir): Rachel önizləməsinin bütün altyazı sətirləri (video.ass, Cap) və hər 2 saniyədən bir kadr vərəqi.
"use strict";
const fs = require("fs"), path = require("path"), { spawnSync } = require("child_process");
const IN = path.resolve("art"), OUT = path.resolve("olc-out");
fs.mkdirSync(OUT, { recursive: true });
const ass = fs.readFileSync(path.join(IN, "video.ass"), "utf8").split(/\r?\n/).filter(l => l.startsWith("Dialogue:"));
const setir = ass.map(l => { const p = l.split(","); return { stil: p[3], a: p[1], b: p[2], t: p.slice(9).join(",").replace(/\{[^}]*\}/g, "").replace(/\\N/g, " ") }; });
const cap = setir.filter(s => s.stil === "Cap");
fs.writeFileSync(path.join(OUT, "altyazi.txt"), cap.map((s, i) => `${String(i + 1).padStart(2)}. ${s.a} → ${s.b}  ${s.t}`).join("\n") + "\n");
fs.writeFileSync(path.join(OUT, "diger-yazilar.txt"), setir.filter(s => s.stil !== "Cap").map(s => `[${s.stil}] ${s.a} → ${s.b}  ${s.t}`).join("\n") + "\n");
console.log(`altyazı: ${cap.length} sətir`);
const meta = JSON.parse(fs.readFileSync(path.join(IN, "video.json"), "utf8"));
const dur = Number(meta.duration) || 70, n = Math.ceil(dur / 2), sutun = 6, setr = Math.ceil(n / sutun);
const font = "/usr/share/fonts/truetype/roboto/unhinted/RobotoTTF/Roboto-Bold.ttf";
const r = spawnSync("ffmpeg", ["-v", "error", "-y", "-i", path.join(IN, "video.mp4"), "-vf",
  `fps=1/2,scale=270:-2,drawtext=fontfile=${font}:text='%{pts\\:hms}':x=6:y=6:fontsize=20:fontcolor=yellow:box=1:boxcolor=black@0.7:boxborderw=4,tile=${sutun}x${setr}:padding=4:margin=4`,
  "-frames:v", "1", "-q:v", "3", path.join(OUT, "kadr-vereqi.jpg")], { encoding: "utf8" });
console.log("vərəq", r.status, r.stderr.slice(0, 300), `${n} kadr, ${sutun}×${setr}`);
fs.copyFileSync(path.join(IN, "video.ass"), path.join(OUT, "video.ass"));
fs.copyFileSync(path.join(IN, "video.json"), path.join(OUT, "video.json"));
