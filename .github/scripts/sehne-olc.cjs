// Birdəfəlik (2026-11-29; birləşmir): son qapı OCR — köhnə və yeni «səhnə» tərifi. Proyektor (önizləmə işi 46297134004, keçməlidir)
// və aktyor (daimi nümunə, saxlanmalıdır), hər biri 3 dəfə. Proyektorun qapı kadrları fixture üçün /tmp/sehne/ortuk-proyektor/-a yazılır.
"use strict";
const fs = require("fs"), path = require("path"), { execFileSync, spawnSync } = require("child_process");
const env = process.env, repo = env.GITHUB_REPOSITORY, tok = env.GH_TOKEN, OUT = "/tmp/sehne";
const VO = require(path.resolve(".github/scripts/video-ortuk.cjs")), M = require(path.resolve(".github/scripts/video-menbe.cjs"));
(async () => {
  const pd = `${OUT}/ortuk-proyektor`; fs.mkdirSync(pd, { recursive: true });
  const a = (await (await fetch(`https://api.github.com/repos/${repo}/actions/runs/46297134004/artifacts`, { headers: { authorization: `Bearer ${tok}` } })).json()).artifacts.find(x => x.name === "video-xeber");
  const z = await fetch(a.archive_download_url, { headers: { authorization: `Bearer ${tok}` } });
  fs.writeFileSync("/tmp/a.zip", Buffer.from(await z.arrayBuffer()));
  execFileSync("unzip", ["-o", "-q", "/tmp/a.zip", "-d", "/tmp/a"]);
  console.log(fs.readdirSync("/tmp/a").join(" "));
  const ass = fs.readFileSync("/tmp/a/video.ass", "utf8"), meta = JSON.parse(fs.readFileSync("/tmp/a/video.json", "utf8"));
  const bizimP = VO.assYazilar(ass), vaxtP = VO.qapiVaxtlari(meta, bizimP);
  const jpgP = vaxtP.map(t => spawnSync("ffmpeg", ["-v", "error", "-ss", String(t), "-i", "/tmp/a/video.mp4", "-frames:v", "1", "-vf", "scale=540:-2", "-q:v", "4", "-f", "image2", "-c:v", "mjpeg", "pipe:1"], { maxBuffer: 16 << 20 }).stdout);
  jpgP.forEach((b, i) => fs.writeFileSync(`${pd}/kadr-${i + 1}.jpg`, b));
  fs.copyFileSync("/tmp/a/video.ass", `${pd}/video.ass`);
  fs.writeFileSync(`${pd}/numune.json`, JSON.stringify({ vaxtlar: vaxtP }, null, 1));
  const AK = "tests/fixtures/ortuk-aktyor", n = JSON.parse(fs.readFileSync(`${AK}/numune.json`, "utf8"));
  const jpgA = n.vaxtlar.map((_, i) => fs.readFileSync(`${AK}/kadr-${i + 1}.jpg`)), bizimA = VO.assYazilar(fs.readFileSync(`${AK}/video.ass`, "utf8"));
  if (!VO.YOXLA_OCR.includes("cihazın")) throw new Error("yeni prompt yoxdur");
  const yeni = VO.YOXLA_OCR, kohne = require(path.resolve(".github/scripts/video-ortuk-kohne.cjs")).YOXLA_OCR;
  if (kohne === yeni) throw new Error("köhnə prompt eynidir");
  const rep = [];
  for (const [ad, prompt] of [["köhnə", kohne], ["yeni", yeni]]) for (const [nu, jpg, bizim, vaxtlar] of [["proyektor", jpgP, bizimP, vaxtP], ["aktyor", jpgA, bizimA, n.vaxtlar]]) for (let i = 1; i <= 3; i++) {
    let raw = null;
    const r = await VO.yoxla("x.mp4", { env, vaxtlar, bizim, prompt, deps: { kadrlar: () => jpg, kadrSor: async (...x) => { const q = await M.kadrSor(...x); raw = q.j; return q; } } });
    if (nu === "proyektor" && ad === "yeni") fs.writeFileSync(`${pd}/ocr-${i}.json`, JSON.stringify(raw, null, 1));
    const s = `${ad} ${nu} #${i}: ${r.ok ? "KEÇDİ" : r.gecmir}`;
    rep.push(s); console.log(s);
  }
  fs.writeFileSync(`${OUT}/hesabat.txt`, rep.join("\n") + "\n");
})().catch(e => { console.error(e); process.exitCode = 1; });
