// Birdəfəlik (2026-11-29; birləşmir): son 3 günün idman videoları (artefaktlar 3 gün qalır) — köhnə klip başlığa/bütün qollara uyğun idimi,
// yeni qayda ilə nə olur (video-futbol.cjs qollar, real Gemini və ffmpeg; ümumi qayda — kadr yoxlamasının «uygunsuz» sualı). Heç nə paylaşmır.
"use strict";
const fs = require("fs"), path = require("path"), { execFileSync, spawnSync } = require("child_process");
const env = process.env, repo = env.GITHUB_REPOSITORY, tok = env.GH_TOKEN, OUT = "/tmp/futbol";
const VF = require(path.resolve(".github/scripts/video-futbol.cjs")), MV = require(path.resolve(".github/scripts/video-menbe.cjs"));
const api = async p => (await fetch(`https://api.github.com/repos/${repo}/${p}`, { headers: { authorization: `Bearer ${tok}`, accept: "application/vnd.github+json" } })).json();
const kadr = (v, t, png) => spawnSync("ffmpeg", ["-v", "error", "-y", "-ss", String(t), "-i", v, "-frames:v", "1", "-vf", "scale=540:-2", png]);
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const since = new Date(Date.now() - 3.2 * 86400e3).toISOString(), runs = [];
  for (let p = 1; p <= 4; p++) {
    const r = await api(`actions/workflows/sosial-video.yml/runs?branch=main&per_page=100&page=${p}&created=>${since}`);
    runs.push(...(r.workflow_runs || []).filter(x => x.event !== "pull_request" && x.status === "completed"));
    if ((r.workflow_runs || []).length < 100) break;
  }
  // Lent (alts-ın ünvanları artefaktda yoxdur): arxiv + canlı nüsxə.
  const lent = [];
  for (const fn of ["data/arxiv/idman.json", "data/news.json"]) { try { const j = JSON.parse(fs.readFileSync(fn, "utf8")); lent.push(...(Array.isArray(j) ? j : j.articles || j.items || [])); } catch {} }
  console.log(`lent: ${lent.length} xəbər`);
  const rep = [], cem = { idman: 0, futbol: 0, kohneTam: 0, kohneEksik: 0, yeniTam: 0, yeniRedd: 0, umumiUygunsuz: 0, umumi: 0, paylasilib: 0 };
  for (const run of runs) {
    const a = (await api(`actions/runs/${run.id}/artifacts`)).artifacts?.find(x => x.name === "video-xeber" && !x.expired);
    if (!a) continue;
    const dir = `/tmp/in/${run.id}`;
    fs.mkdirSync(dir, { recursive: true });
    const z = await fetch(a.archive_download_url, { headers: { authorization: `Bearer ${tok}` } });
    if (!z.ok) continue;
    fs.writeFileSync(`${dir}/a.zip`, Buffer.from(await z.arrayBuffer()));
    try { execFileSync("unzip", ["-o", "-q", `${dir}/a.zip`, "xeber.json", "-d", dir], { stdio: "ignore" }); } catch { continue; }
    const x0 = JSON.parse(fs.readFileSync(`${dir}/xeber.json`, "utf8"));
    const tam = lent.find(b => b.id === x0.id) || lent.find(b => b.title === x0.title);
    const x = tam ? { ...x0, alts: tam.alts || [], publishedAt: tam.publishedAt, summary: tam.summary || x0.summary } : x0;
    if (x.category !== "idman" || !x.menbeVideo?.url) continue;
    cem.idman++;
    const pay = run.conclusion === "success";
    if (pay) cem.paylasilib++;
    const r = await fetch(x.menbeVideo.url, { headers: { "user-agent": "Mozilla/5.0" }, signal: AbortSignal.timeout(120000) }).catch(() => null);
    if (!r?.ok) { rep.push(`## ${run.id} — ${x.title}`, `klip yüklənmədi (${r?.status || "şəbəkə"})`, ""); continue; }
    fs.writeFileSync(path.join(dir, "klip-menbe.mp4"), Buffer.from(await r.arrayBuffer()));
    const mv = { ...x.menbeVideo, file: "klip-menbe.mp4" };
    const mac = VF.futbolNetice(x, x.text);
    rep.push(`## ${run.id} — ${x.title}`, `iş: ${run.created_at} ${pay ? "paylaşılıb" : run.conclusion}; klip: ${mv.kredit} (${mv.url.slice(0, 90)}); alts: ${(x.alts || []).length}`);
    if (mac?.n > 0) {
      cem.futbol++;
      const logs = [];
      // Köhnə klip özü: neçə qol göstərirdi.
      const k0 = await VF.qolSor(path.join(dir, mv.file), { ...mac, basliq: x.title }, { env });
      const q0 = (k0.j?.qollar || []).length;
      if (k0.j?.bu_mac && q0 >= mac.n) cem.kohneTam++; else cem.kohneEksik++;
      rep.push(`futbol ${mac.yazi} (${mac.n} qol). Köhnə klip: ${k0.yox ? `yoxlanmadı (${k0.yox})` : `${k0.j?.bu_mac ? "bu matç" : "bu matç deyil"}, ${q0} qol (${(k0.j?.qollar || []).map(q => q.hesab || "?").join(", ")})`}`);
      const q = await VF.qollar({ a: x, mac, page: "", mv, dir, env, log: s => logs.push(s), articles: lent });
      rep.push(`  alts (ünvanlı): ${(x.alts || []).filter(z => z.sourceUrl).map(z => z.source).join(", ") || "yoxdur"}`);
      rep.push(...logs.filter(s => /^futbol:|mənbə videosu:/.test(s)).map(s => `  ${s}`));
      if (q.mv) {
        cem.yeniTam++;
        const f = path.join(dir, q.mv.file), d = Number(spawnSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", f]).stdout) || 0;
        const od = `${OUT}/${run.id}`; fs.mkdirSync(od, { recursive: true });
        [0.15, 0.5, 0.85].forEach((k, i) => kadr(f, (d * k).toFixed(2), `${od}/montaj-${i + 1}.jpg`));
        spawnSync("ffmpeg", ["-v", "error", "-y", "-i", f, "-vf", "scale=-2:480", "-c:v", "libx264", "-crf", "28", "-c:a", "aac", "-b:a", "64k", `${od}/montaj.mp4`]);
        rep.push(`YENİ: video hazırlanır — ${q.mv.futbol.qol} qol, ${q.mv.futbol.klip} klip (${q.mv.kredit}), ${d.toFixed(1)} s`);
      } else { cem.yeniRedd++; rep.push(`YENİ: video hazırlanmır — ${q.redd}`); }
    } else {
      cem.umumi++;
      const k = await MV.kadrYoxla({ title: x.title, text: x.text, source: x.source, menbeVideo: mv }, { dir, env, log: () => {} });
      if (k.uygunsuz) cem.umumiUygunsuz++;
      rep.push(`${mac ? "futbol 0:0 — adi qayda" : "futbol nəticəsi deyil"}; kadr yoxlaması: ${k.ok ? "uyğun" : k.dayan || k.kecdi}`);
    }
    rep.push("");
  }
  const bas = [`# İdman videoları (son 3 gün, artefaktı qalanlar) — ${new Date().toISOString()}`, "", "```", JSON.stringify(cem, null, 1), "```", ""];
  fs.writeFileSync(`${OUT}/hesabat.md`, [...bas, ...rep].join("\n") + "\n");
  console.log([...bas, ...rep].join("\n"));
})();
