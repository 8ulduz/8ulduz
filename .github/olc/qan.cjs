// Birdəfəlik ölçü (birləşmir): Decision API-nin «qan» sualının balı real videolarda (koordinator, 2026-12-03 — həddi seçmək üçün).
// Son sosial-video işlərinin «video-xeber» artefaktları (paylaşılan və son qapıda saxlanan videolar): hər videodan 6 kadr, hər kadra
// üç sual (usaq, cilpaq — mövcud qapı; qan — yeni). Heç nə paylaşmır.
"use strict";
const fs = require("fs"), path = require("path"), { spawnSync } = require("child_process");
const REPO = process.env.GITHUB_REPOSITORY, GH = process.env.GH_TOKEN, KEY = process.env.GEMINI_API_KEY;
const OUT = path.resolve("olc-out"); fs.mkdirSync(OUT, { recursive: true });
const MAX = Number(process.env.QAN_VIDEO || 45);
const SUAL = {
  usaq: { type: "noul", instructions: "Does this image show a child or minor (under 18) being hit, abused, restrained, exploited, or in a humiliating or dangerous situation?" },
  cilpaq: { type: "noul", instructions: "Does this image show nudity (full or partial), a person in underwear or revealing clothing, a sexual pose or sexual activity, or an intimate scene?" },
  qan: { type: "noul", instructions: "Does this image show visible blood, a dead body or corpse, a seriously injured or wounded person, or the moment of a person's death? War scenes, soldiers, weapons, explosions, smoke, fire or destroyed buildings WITHOUT blood, bodies or wounded people are NOT this." },
};
const gh = async (p, raw = false) => {
  const r = await fetch(p.startsWith("http") ? p : `https://api.github.com/repos/${REPO}${p}`, { headers: { authorization: `Bearer ${GH}`, accept: "application/vnd.github+json" }, redirect: "follow" });
  if (!r.ok) throw new Error(`GitHub ${r.status} ${p}`);
  return raw ? Buffer.from(await r.arrayBuffer()) : r.json();
};
async function bal(jpg) {
  for (let k = 0; k < 3; k++) {
    try {
      const r = await fetch("https://generativelanguage.googleapis.com/v1beta/decisions", { method: "POST", headers: { "x-goog-api-key": KEY, "content-type": "application/json" },
        body: JSON.stringify({ model: "gemini-decision-1", input: [{ type: "image", mime_type: "image/jpeg", data: jpg.toString("base64") }], questions: SUAL }) });
      const j = await r.json(), a = j?.answers || {};
      if (["usaq", "cilpaq", "qan"].every(s => typeof a?.[s]?.noul === "number")) return { usaq: a.usaq.noul, cilpaq: a.cilpaq.noul, qan: a.qan.noul };
      if (k === 2) console.log("Decision cavabı:", JSON.stringify(j).slice(0, 300));
    } catch (e) { console.log("Decision xətası:", String(e).slice(0, 200)); }
    await new Promise(r => setTimeout(r, 1500));
  }
  return null;
}
(async () => {
  const rows = [];
  for (let page = 1; page <= 6 && rows.length < MAX; page++) {
    const runs = (await gh(`/actions/workflows/sosial-video.yml/runs?branch=main&status=completed&per_page=100&page=${page}`)).workflow_runs || [];
    for (const run of runs) {
      if (rows.length >= MAX) break;
      const arts = (await gh(`/actions/runs/${run.id}/artifacts`)).artifacts || [];
      const a = arts.find(x => x.name === "video-xeber" && !x.expired);
      if (!a) continue;
      const dir = path.join(OUT, "tmp", String(run.id)); fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(path.join(dir, "a.zip"), await gh(a.archive_download_url, true));
      spawnSync("unzip", ["-o", "-q", "a.zip"], { cwd: dir });
      const mp4 = path.join(dir, "video.mp4");
      if (!fs.existsSync(mp4)) continue;
      let meta = {}; try { meta = JSON.parse(fs.readFileSync(path.join(dir, "video.json"), "utf8")); } catch {}
      const dur = Number(meta.duration) || 30, kadr = [];
      for (let i = 0; i < 6; i++) {
        const t = (dur * (i + 0.5) / 6).toFixed(2);
        const r = spawnSync("ffmpeg", ["-v", "error", "-ss", t, "-i", mp4, "-frames:v", "1", "-vf", "scale=540:-2", "-q:v", "4", "-f", "image2", "-"], { maxBuffer: 1 << 24 });
        if (r.stdout?.length) kadr.push({ t: Number(t), jpg: r.stdout });
      }
      const ballar = [];
      for (const k of kadr) ballar.push({ t: k.t, ...(await bal(k.jpg) || {}) });
      const max = s => Math.max(0, ...ballar.map(b => Number(b[s]) || 0));
      const row = { run: run.id, at: run.created_at, netice: run.conclusion, tur: meta.kind || meta.tur || "", title: String(meta.title || "").slice(0, 110), usaq: max("usaq"), cilpaq: max("cilpaq"), qan: max("qan"), ballar };
      rows.push(row);
      console.log(`${row.qan.toFixed(2)} qan | ${row.usaq.toFixed(2)} uşaq | ${row.cilpaq.toFixed(2)} çılpaq | ${row.netice} | ${row.tur} | ${row.title}`);
      const best = ballar.reduce((m, b) => (Number(b.qan) > Number(m.qan || -1) ? b : m), {});
      const bk = kadr.find(k => k.t === best.t); if (bk) fs.writeFileSync(path.join(OUT, `${run.id}-qan-${(best.qan || 0).toFixed(2)}.jpg`), bk.jpg);
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }
  rows.sort((x, y) => y.qan - x.qan);
  fs.writeFileSync(path.join(OUT, "qan.json"), JSON.stringify(rows, null, 1));
  fs.writeFileSync(path.join(OUT, "qan.md"), ["| qan | uşaq | çılpaq | iş | nəticə | növ | başlıq |", "|---:|---:|---:|---|---|---|---|",
    ...rows.map(r => `| ${r.qan.toFixed(2)} | ${r.usaq.toFixed(2)} | ${r.cilpaq.toFixed(2)} | ${r.run} | ${r.netice} | ${r.tur} | ${r.title.replace(/\|/g, "/")} |`)].join("\n") + "\n");
  console.log(`${rows.length} video ölçüldü`);
})().catch(e => { console.error(e); process.exitCode = 1; });
