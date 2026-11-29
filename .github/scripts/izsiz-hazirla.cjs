// Birdəfəlik (2026-11-29; birləşmir): izsiz silmə ölçüsü — kliplər, qutular, 4 s-lik parça, kəsmə planı. Yalnız oxuyur.
"use strict";
const fs = require("fs"), path = require("path"), { execFileSync, spawnSync } = require("child_process");
const env = process.env, repo = env.GITHUB_REPOSITORY, tok = env.GH_TOKEN, OUT = "/tmp/izsiz";
const VO = require(path.resolve(".github/scripts/video-ortuk.cjs")), VX = require(path.resolve(".github/scripts/video-xeber.cjs"));
const api = async p => (await fetch(`https://api.github.com/repos/${repo}/${p}`, { headers: { authorization: `Bearer ${tok}`, accept: "application/vnd.github+json" } })).json();
const ADLAR = { 46251609104: "avtobus (Maraqli.tv)", 46280397051: "aktyor (Baku.es)", 46274809532: "yük maşını (Oxu.az TG)", 46272031068: "Rizespor (beIN)",
  46261520131: "Şanlıurfa (TGRT)", 46276682588: "Misir", 46253691169: "Çatalca (DHA)", 46256236463: "Türkiyə PUA (İHA)", 46266684272: "Şamaxı" };
async function artefakt(id, dir) {
  const a = (await api(`actions/runs/${id}/artifacts`)).artifacts?.find(x => x.name === "video-xeber" && !x.expired);
  if (!a) return false;
  const r = await fetch(a.archive_download_url, { headers: { authorization: `Bearer ${tok}` } });
  if (!r.ok) return false;
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(`${dir}/a.zip`, Buffer.from(await r.arrayBuffer()));
  execFileSync("unzip", ["-o", "-q", `${dir}/a.zip`, "xeber.json", "video.json", "-d", dir], { stdio: "ignore" });
  return true;
}
// Son 3 günün örtüklü klipləri: «video: yad örtük — N örtük» (N ≥ 1) jurnal sətri olan işlər.
async function axtar() {
  const since = new Date(Date.now() - 3 * 86400e3).toISOString(), ids = [];
  for (let p = 1; p <= 4; p++) {
    const r = await api(`actions/workflows/sosial-video.yml/runs?branch=main&per_page=100&page=${p}&created=>${since}`);
    for (const run of r.workflow_runs || []) if (run.event !== "pull_request" && run.status === "completed") ids.push(run.id);
    if ((r.workflow_runs || []).length < 100) break;
  }
  const tap = [];
  for (const id of ids) {
    const jobs = (await api(`actions/runs/${id}/jobs`)).jobs || [];
    const j = jobs.find(x => /^video/.test(x.name));
    if (!j) continue;
    const t = await (await fetch(`https://api.github.com/repos/${repo}/actions/jobs/${j.id}/logs`, { headers: { authorization: `Bearer ${tok}` } })).text().catch(() => "");
    const m = /video: yad örtük — ([1-9]\d*) örtük \(([^)]*)\)/.exec(t);
    if (m) tap.push({ id, say: +m[1], tip: m[2] });
  }
  return tap;
}
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const tapilan = await axtar();
  fs.writeFileSync(`${OUT}/axtaris.json`, JSON.stringify(tapilan, null, 1));
  const ids = [...new Set([...Object.keys(ADLAR).map(Number), ...tapilan.map(t => t.id)])].slice(0, 18);
  const siyahi = [];
  for (const id of ids) {
    const dir = `/tmp/in/${id}`, o = { id, ad: ADLAR[id] || "" };
    try {
      if (!(await artefakt(id, dir))) { siyahi.push({ ...o, xeta: "artefakt yoxdur" }); continue; }
      const x = JSON.parse(fs.readFileSync(`${dir}/xeber.json`, "utf8")), u = x.menbeVideo?.url;
      o.ad ||= String(x.title || "").slice(0, 60);
      if (!u) { siyahi.push({ ...o, xeta: "mənbə url yoxdur" }); continue; }
      const ref = /t\.me|telesco/.test(u) ? "https://t.me/" : /twimg/.test(u) ? "https://x.com/" : "";
      const r = await fetch(u, { headers: { "user-agent": "Mozilla/5.0", ...(ref ? { referer: ref } : {}) }, signal: AbortSignal.timeout(120000) });
      if (!r.ok) { siyahi.push({ ...o, xeta: `klip HTTP ${r.status}` }); continue; }
      const src = `${dir}/menbe.mp4`; fs.writeFileSync(src, Buffer.from(await r.arrayBuffer()));
      const olcu = VX.menbeKlip(src);
      if (!olcu) { siyahi.push({ ...o, xeta: "klip ölçülmədi" }); continue; }
      let sil = x.ortuk?.sil, yol = x.ortuk?.yol || "artefakt";
      if (!sil?.length) { const t = await VO.tap(src, { env }); sil = t.sil; yol = `tap: ${t.yol}${t.redd ? `; rədd: ${t.redd}` : ""}`; o.qutular = t.qutular; }
      // Hissə: ortadan 4 s (klip qısadırsa hamısı), mənbə ölçüsündə, 30 fps.
      const t0 = Math.max(0, Math.min(olcu.dur - 4, olcu.dur * 0.4)), seg = `${OUT}/${id}/seg.mp4`;
      fs.mkdirSync(`${OUT}/${id}`, { recursive: true });
      execFileSync("ffmpeg", ["-v", "error", "-y", "-ss", String(t0), "-i", src, "-t", "4", "-r", "30", "-an", "-c:v", "libx264", "-crf", "16", "-pix_fmt", "yuv420p", seg]);
      // Kəsmə planı (bizim montaj: cixar/zum) və şablon iç görüntüsü.
      let plan = null;
      try { plan = VX.ortukKlip({ file: src, w: olcu.w, h: olcu.h, cx: 0.5, d: 1 }, { sil }, VX.prepare(x, { footage: true })); } catch (e) { o.planXeta = String(e.message || e).slice(0, 120); }
      Object.assign(o, { w: olcu.w, h: olcu.h, dur: olcu.dur, t0, sil: sil || [], yol, kesim: plan?.kesim || null, xerite: plan?.xerite || null, yamaq: plan?.yamaq || [], delogo: (plan?.ortuk?.match(/delogo/g) || []).length, panel: /drawbox/.test(plan?.ortuk || "") });
      siyahi.push(o);
    } catch (e) { siyahi.push({ ...o, xeta: String(e?.message || e).slice(0, 200) }); }
  }
  fs.writeFileSync(`${OUT}/siyahi.json`, JSON.stringify(siyahi, null, 1));
  console.log(`axtarış: ${tapilan.length} örtüklü iş; kliplər: ${siyahi.filter(s => !s.xeta).length}/${siyahi.length}`);
  for (const s of siyahi) console.log(`${s.id} ${s.ad}: ${s.xeta || `${s.w}×${s.h} ${s.dur?.toFixed(1)} s, ${s.sil.length} qutu (${s.yol})${s.kesim ? `, kəsim z ${s.kesim.z}` : ""}`}`);
})();
