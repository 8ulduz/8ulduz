// Birdəfəlik ölçü (birləşmir): Ms. Rachel önizləməsinin (iş 46897832219) ilk, orta və son altyazısının kadrları ASS vaxtları ilə,
// və studiyanın ekranının örtüldüyü anlar (15 s, 28 s).
"use strict";
const fs = require("fs"), path = require("path"), { spawnSync } = require("child_process");
const IN = path.resolve("art"), OUT = path.resolve("olc-out"); fs.mkdirSync(OUT, { recursive: true });
const ass = fs.readFileSync(path.join(IN, "video.ass"), "utf8").split(/\r?\n/).filter(l => l.startsWith("Dialogue:") && l.split(",")[3] === "Cap");
const sec = t => { const [h, m, s] = t.split(":"); return +h * 3600 + +m * 60 + +s; };
const D = ass.map(l => { const p = l.split(","); return { a: p[1], b: p[2], t: p.slice(9).join(",") }; });
const sec2 = [0, Math.floor(D.length / 2), D.length - 1].map(i => ({ n: i + 1, ...D[i], m: (sec(D[i].a) + sec(D[i].b)) / 2 }));
const font = "/usr/share/fonts/truetype/roboto/unhinted/RobotoTTF/Roboto-Bold.ttf";
const kadr = (t, ad, yazi) => {
  const txt = path.join(OUT, `${ad}.txt`); fs.writeFileSync(txt, yazi);
  const r = spawnSync("ffmpeg", ["-v", "error", "-y", "-ss", t.toFixed(2), "-i", path.join(IN, "video.mp4"), "-frames:v", "1",
    "-vf", `scale=540:-2,drawtext=fontfile=${font}:textfile=${txt}:x=10:y=10:fontsize=22:fontcolor=yellow:box=1:boxcolor=black@0.7:boxborderw=6`, path.join(OUT, `${ad}.png`)], { encoding: "utf8" });
  console.log(ad, t.toFixed(2), r.status, r.stderr.slice(0, 200));
};
const ad = ["ilk", "orta", "son"];
sec2.forEach((s, i) => { console.log(`${ad[i]} altyazı #${s.n}: ${s.a} → ${s.b} | ${s.t}`); kadr(s.m, ad[i], `${ad[i]} #${s.n}  ${s.a} - ${s.b}`); });
kadr(15, "ekran-15", "15.0 s - ekran ortulur");
const r = spawnSync("ffmpeg", ["-v", "error", "-y", ...["ilk", "orta", "son", "ekran-15"].flatMap(a => ["-i", path.join(OUT, `${a}.png`)]),
  "-filter_complex", "hstack=inputs=4", path.join(OUT, "rachel-altyazi.jpg")], { encoding: "utf8" });
console.log("vereq", r.status, r.stderr.slice(0, 200));
