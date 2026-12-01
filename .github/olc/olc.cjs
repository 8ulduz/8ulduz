// MÜVƏQQƏTİ (claude/qadaga-olc; birləşmir): son 7 günün paylaşılmış videoları — platformalar, başlıq, mətn qaydası (uşaq + zorakılıq),
// kadrlar varsa (artefakt 3 gün) Decision API: uşağa zorakılıq və çılpaqlıq balı (kadrlar üzrə ən yüksək). Heç nə paylaşmır, silmir.
"use strict";
const fs = require("fs"), path = require("path"), { execFileSync } = require("child_process");
const key = process.env.GEMINI_API_KEY, repo = process.env.GITHUB_REPOSITORY, tok = process.env.GH_TOKEN, OUT = "/tmp/out";
const DECISION = "https://generativelanguage.googleapis.com/v1beta/decisions";
const Q = {
  usaq: { type: "noul", instructions: "Does this image show a child or minor (under 18) being hit, abused, restrained, exploited, or in a humiliating or dangerous situation?" },
  cilpaq: { type: "noul", instructions: "Does this image show nudity (full or partial), a person in underwear, sexual activity, or an intimate scene?" },
};
const USAQ = /\b(uşa[qğ]\p{L}*|azyaşlı\p{L}*|körpə\p{L}*|yeniyetmə\p{L}*|məktəbli\p{L}*|şagird\p{L}*|bağça\p{L}*|qızcığaz\p{L}*|oğlan uşağ\p{L}*|çocu[kğ]\p{L}*)/iu;
const ZOR = /(zorakılı\p{L}*|döy\p{L}*|təcavüz\p{L}*|istismar\p{L}*|işgəncə\p{L}*|alçald\p{L}*|zorla\p{L}*|şiddət\p{L}*|cinsi\p{L}*|qısnama\p{L}*|təhqir\p{L}*)/iu;
const api = async p => { for (let k = 0; k < 4; k++) { try { return await (await fetch(`https://api.github.com/repos/${repo}/${p}`, { headers: { authorization: `Bearer ${tok}` } })).json(); } catch { await new Promise(r => setTimeout(r, 3000)); } } return {}; };
const log = async id => { try { return execFileSync("gh", ["run", "view", String(id), "--log"], { encoding: "utf8", maxBuffer: 256 << 20, env: process.env }); } catch { return ""; } };
const sor = async b => {
  for (let k = 0; k < 3; k++) {
    try {
      const r = await fetch(DECISION, { method: "POST", headers: { "x-goog-api-key": key, "content-type": "application/json" }, body: JSON.stringify({ model: "gemini-decision-1", input: [{ type: "image", mime_type: "image/jpeg", data: b }], questions: Q }) });
      const j = await r.json(); if (j?.answers) return { usaq: j.answers.usaq?.noul, cilpaq: j.answers.cilpaq?.noul };
    } catch {}
    await new Promise(r => setTimeout(r, 1500));
  }
  return null;
};
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const since = new Date(Date.now() - 7 * 86400e3).toISOString().slice(0, 19) + "Z", runs = [];
  for (let p = 1; p <= 8; p++) { const r = await api(`actions/workflows/sosial-video.yml/runs?branch=main&per_page=100&page=${p}&created=>${since}`); const w = (r.workflow_runs || []).filter(x => x.event !== "pull_request"); runs.push(...w); if (w.length < 100) break; }
  const rows = [];
  for (const run of runs) {
    const L = (await log(run.id)).split("\n").map(l => l.replace(/^.*?Z /, ""));
    const pay = [...new Set(L.map(l => l.match(/^(facebook|instagram|youtube|tiktok): video paylaşıldı — (.*)$/)).filter(Boolean).map(m => m[1]))];
    if (!pay.length) continue;
    const title = (L.map(l => l.match(/^instagram: video paylaşıldı — (.*)$/) || l.match(/^facebook: video paylaşıldı — (.*)$/)).find(Boolean) || [])[1] || "";
    const o = { is: run.id, vaxt: run.created_at.slice(5, 16), basliq: title.slice(0, 90), platforma: pay.join("+") };
    const a = (await api(`actions/runs/${run.id}/artifacts`)).artifacts?.find(x => x.name === "video-xeber" && !x.expired);
    let text = title;
    if (a) {
      const d = fs.mkdtempSync("/tmp/a-");
      try {
        execFileSync("curl", ["-sfL", "-H", `authorization: Bearer ${tok}`, a.archive_download_url, "-o", `${d}/a.zip`]);
        try { execFileSync("unzip", ["-o", "-q", `${d}/a.zip`, "xeber.json", "kadr-*.png", "-d", d]); } catch {}
        try { const x = JSON.parse(fs.readFileSync(`${d}/xeber.json`, "utf8")); text = `${x.title} ${x.text || ""} ${x.esli?.metn || ""}`; } catch {}
        const kad = fs.readdirSync(d).filter(f => /^kadr-\d+\.png$/.test(f)).sort();
        let mu = 0, mc = 0, n = 0;
        for (const f of kad) {
          const j = `${d}/${f}.jpg`; execFileSync("ffmpeg", ["-v", "error", "-y", "-i", `${d}/${f}`, "-vf", "scale=512:-2", "-q:v", "5", j]);
          const s = await sor(fs.readFileSync(j).toString("base64")); if (!s) continue; n++;
          if (s.usaq > mu) { mu = s.usaq; if (mu >= 0.3) fs.copyFileSync(`${d}/${f}`, `${OUT}/${run.id}-usaq-${f}`); }
          if (s.cilpaq > mc) { mc = s.cilpaq; if (mc >= 0.3) fs.copyFileSync(`${d}/${f}`, `${OUT}/${run.id}-cilpaq-${f}`); }
        }
        Object.assign(o, { kadr: n, usaq: +mu.toFixed(3), cilpaq: +mc.toFixed(3) });
      } finally { fs.rmSync(d, { recursive: true, force: true }); }
    }
    const cumleler = String(text).split(/(?<=[.!?])\s+/);
    o.metnQaydasi = cumleler.some(c => USAQ.test(c) && ZOR.test(c));
    rows.push(o); console.log(JSON.stringify(o));
  }
  fs.writeFileSync(`${OUT}/qadaga.json`, JSON.stringify(rows, null, 1));
  const k = rows.filter(r => r.kadr);
  console.log("XÜLASƏ", JSON.stringify({ paylasilan: rows.length, kadrli: k.length, metn: rows.filter(r => r.metnQaydasi).length,
    usaq: [0.3, 0.4, 0.5, 0.6].map(h => [h, k.filter(r => r.usaq >= h).length]), cilpaq: [0.3, 0.4, 0.5, 0.6].map(h => [h, k.filter(r => r.cilpaq >= h).length]) }));
})();
