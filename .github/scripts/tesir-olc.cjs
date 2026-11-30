// Birdəfəlik (2026-11-30; birləşmir): #488-in iki qaydası paylaşılmış videoların neçəsini rədd edərdi. Artefaktı qalan bütün main işləri
// (3 gün; səs qrupu və örtük təmizləməsi 29.11-dən işləyir). Qrup 2: xeber.json ses_qrup ölçüsü + video.json klipin uzunluğu ilə yeni qayda,
// yazının sığması timeline ilə. Üz: örtüyü silinən videoda yeni tapma (real Gemini, üzlərlə). Heç nə paylaşmır.
"use strict";
const fs = require("fs"), path = require("path"), { execFileSync } = require("child_process");
const env = process.env, repo = env.GITHUB_REPOSITORY, tok = env.GH_TOKEN, OUT = "/tmp/tesir";
const VO = require(path.resolve(".github/scripts/video-ortuk.cjs")), VX = require(path.resolve(".github/scripts/video-xeber.cjs"));
const api = async p => (await fetch(`https://api.github.com/repos/${repo}/${p}`, { headers: { authorization: `Bearer ${tok}`, accept: "application/vnd.github+json" } })).json();
// video_qrup.py-ın yeni qaydası (GUCLU_*), JS-də eyni.
const emin = o => (["az", "tr"].includes(o.dil) ? Math.max(o.dil_p || 0, (o.az_p || 0) + (o.tr_p || 0)) : o.dil_p || 0);
const guclu = (o, dur) => !["az", "tr", ""].includes(o.dil || "") && emin(o) < 0.7 && (o.nitq_s || 0) >= 4 && (o.soz || 0) >= 12 && (!dur || o.nitq_s / Math.min(dur, 30) >= 0.4);
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const since = new Date(Date.now() - 7 * 86400e3).toISOString(), runs = [];
  for (let p = 1; p <= 6; p++) {
    const r = await api(`actions/workflows/sosial-video.yml/runs?branch=main&per_page=100&page=${p}&created=>${since}`);
    runs.push(...(r.workflow_runs || []).filter(x => x.event !== "pull_request" && x.conclusion === "success"));
    if ((r.workflow_runs || []).length < 100) break;
  }
  const rep = [], cem = { is: runs.length, artefakt: 0, menbeli: 0, qrup2Yeni: 0, qrup2Redd: 0, qrup2Yazi: 0, ortuklu: 0, uzRedd: 0, uzYoxlanmadi: 0 };
  for (const run of runs) {
    const a = (await api(`actions/runs/${run.id}/artifacts`)).artifacts?.find(x => x.name === "video-xeber" && !x.expired);
    if (!a) continue;
    const dir = `/tmp/in/${run.id}`; fs.mkdirSync(dir, { recursive: true });
    const z = await fetch(a.archive_download_url, { headers: { authorization: `Bearer ${tok}` } });
    if (!z.ok) continue;
    fs.writeFileSync(`${dir}/a.zip`, Buffer.from(await z.arrayBuffer()));
    try { execFileSync("unzip", ["-o", "-q", `${dir}/a.zip`, "xeber.json", "video.json", "-d", dir], { stdio: "ignore" }); } catch { continue; }
    let x, m; try { x = JSON.parse(fs.readFileSync(`${dir}/xeber.json`, "utf8")); m = JSON.parse(fs.readFileSync(`${dir}/video.json`, "utf8")); } catch { continue; }
    cem.artefakt++;
    if (!x.menbeVideo?.url) continue;
    cem.menbeli++;
    const s = [];
    // Qrup 2.
    const q = x.ses_qrup || m.ses_qrup, dur = m.klipDur || 0;
    if (q && q.grup === 3 && guclu(q, dur)) {
      cem.qrup2Yeni++;
      const p = VX.prepare({ ...x, ses_qrup: { ...q, grup: 2 } }, { cats: [], footage: true });
      p.max_s = Math.max(1, dur - 0.25); p.min_s = p.max_s;
      const tl = VX.timeline(p, null);
      const oxunusSigir = m.voice && !m.qisaKlip;
      if (!oxunusSigir && !tl.chunks.length) { cem.qrup2Redd++; s.push(`QRUP 2 → RƏDD (klip ${dur} s, yazı sığmır; ${q.dil} ${q.dil_p}, ${q.nitq_s} s, ${q.soz} söz)`); }
      else { cem.qrup2Yazi++; s.push(`qrup 2 → ${oxunusSigir ? "oxunuşla (əvvəlki kimi)" : `azərbaycanca yazı ilə (${tl.chunks.length} hissə)`} (${q.dil} ${q.dil_p}, ${q.nitq_s} s, ${q.soz} söz, klip ${dur} s)`); }
    } else if (q && q.grup === 2 && !m.voice && !(m.parts > 2)) s.push(`qrup 2, diktorsuz, ${m.parts} hissə`);
    // Üz.
    const sil = (x.ortuk?.sil || []);
    if (sil.length) {
      cem.ortuklu++;
      try {
        const r = await fetch(x.menbeVideo.url, { headers: { "user-agent": "Mozilla/5.0" }, signal: AbortSignal.timeout(120000) });
        if (!r.ok) throw new Error(`klip ${r.status}`);
        fs.writeFileSync(`${dir}/k.mp4`, Buffer.from(await r.arrayBuffer()));
        const t = await VO.tap(`${dir}/k.mp4`, { env });
        if (t.gemXeta) { cem.uzYoxlanmadi++; s.push(`üz: yoxlanmadı (${t.gemXeta})`); }
        if (t.redd && /üz/.test(t.redd)) { cem.uzRedd++; s.push(`ÜZ → RƏDD (${t.redd})`); }
        else s.push(`üz: ${t.redd ? `başqa rədd (${t.redd})` : "keçir"} (üzlər ${t.uzler === null ? "bilinmir" : t.uzler.length})`);
      } catch (e) { cem.uzYoxlanmadi++; s.push(`üz: yoxlanmadı (${String(e?.message || e).slice(0, 80)})`); }
    }
    if (s.length) rep.push(`- ${run.created_at.slice(0, 16)} iş ${run.id} — ${String(x.title).slice(0, 90)} [${x.tur || x.kind || "xeber"}, ${x.menbeVideo.kredit}]: ${s.join("; ")}`);
  }
  const out = ["# #488 qaydalarının təsiri — " + new Date().toISOString(), "", "```", JSON.stringify(cem, null, 1), "```", "", ...rep];
  fs.writeFileSync(`${OUT}/hesabat.md`, out.join("\n") + "\n");
  console.log(out.join("\n"));
})();
