// MÜVƏQQƏTİ ÖLÇÜ (claude/liq-olc; birləşmir): «fi» liqaturası — indiki ASS, shaping=simple, ZWNJ. Kadrlar /tmp/out-a.
"use strict";
const fs = require("fs"), path = require("path"), { execFileSync } = require("child_process");
const V = require(path.resolve(".github/scripts/video-xeber.cjs"));
const OUT = "/tmp/out"; fs.mkdirSync(OUT, { recursive: true });
const fx = JSON.parse(fs.readFileSync("tests/fixtures/video-xeber.json", "utf8"));
const a = { ...fx, title: "Bəlalı sevgi filmi: Fikrət fikir verdi", summary: "Final fl ffi fiziki təfərrüat. Filmin ifaçısı fikrini dedi." };
const p = V.prepare(a, { footage: true });
p.head = { ...p.head, lines: ["Bəlalı sevgi filmi:", "Fikrət fikir verdi"] };
p.chunks = ["Final, fl, ffi, fiziki, təfərrüat, filmin ifaçısı fikrini dedi"];
p.say = [...p.chunks, p.say.at(-1)]; p.davam = [false, false];
const tl = V.timeline(p, null), ass = V.ass(p, tl);
const ZWNJ = s => s.replace(/f(?=[iıl])/g, "f‌");
const zass = ass.split("\n").map(l => (l.startsWith("Dialogue:") ? l.replace(/(\}|^)([^{]*)/g, (m, b, t) => b + ZWNJ(t)) : l)).join("\n");
fs.writeFileSync(`${OUT}/a.ass`, ass); fs.writeFileSync(`${OUT}/z.ass`, zass);
const D = "2";
const r = (assf, extra, out) => execFileSync("ffmpeg", ["-hide_banner", "-loglevel", "error", "-y", "-f", "lavfi", "-i", `color=c=0x0B1426:s=1080x1920:d=${D}`,
  "-vf", `ass=${assf}${extra}`, "-ss", "1.5", "-frames:v", "1", out], { cwd: OUT });
r("a.ass", "", "indiki.png");
r("a.ass", ":shaping=simple", "simple.png");
r("z.ass", "", "zwnj.png");
for (const n of ["indiki", "simple", "zwnj"]) execFileSync("ffmpeg", ["-hide_banner", "-loglevel", "error", "-y", "-i", `${n}.png`, "-vf", "crop=1000:620:40:1060", `${n}-zum.png`], { cwd: OUT });
execFileSync("ffmpeg", ["-hide_banner", "-loglevel", "error", "-y", "-i", "indiki-zum.png", "-i", "simple-zum.png", "-i", "zwnj-zum.png", "-filter_complex", "vstack=3", "muqayise.png"], { cwd: OUT });
console.log(execFileSync("sh", ["-c", "ffmpeg -version | head -1; dpkg -l libass9 | tail -1"], { encoding: "utf8" }));
