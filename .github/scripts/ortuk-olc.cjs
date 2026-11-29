// Birdəfəlik ölçü (2026-11-29, yad örtük; birləşmir): son 3 günün video artefaktları (video-xeber, saxlanma 3 gün) — hər birinin
// mənbə klipi yenidən yüklənir (menbeVideo.url), tapma + qərar (video-ortuk.cjs tap) işləyir; köhnə hazır videoda yad örtük olubmu
// (video-ortuk.cjs yoxla). Avtobus klipi (iş 46251609104) təmizlənmiş montajla yenidən qurulur, kadrları artefakta. Yalnız oxuyur.
"use strict";
const fs = require("fs"), path = require("path"), { execFileSync, spawnSync } = require("child_process");
const VO = require("./video-ortuk.cjs");
const env = process.env, repo = env.GITHUB_REPOSITORY, tok = env.GH_TOKEN;
const MAX = Number(env.OLC_MAX || 24), AVTOBUS = "46251609104";
const gh = async p => (await fetch(`https://api.github.com/repos/${repo}/${p}`, { headers: { authorization: `Bearer ${tok}`, accept: "application/vnd.github+json" } })).json();

async function artefakt(runId, dir) {
  const a = (await gh(`actions/runs/${runId}/artifacts`)).artifacts?.find(x => x.name === "video-xeber" && !x.expired);
  if (!a) return false;
  const r = await fetch(a.archive_download_url, { headers: { authorization: `Bearer ${tok}` } });
  if (!r.ok) return false;
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "a.zip"), Buffer.from(await r.arrayBuffer()));
  execFileSync("unzip", ["-o", "-q", path.join(dir, "a.zip"), "-d", dir]);
  return true;
}
async function yukle(url, file) {
  try { const r = await fetch(url, { headers: { "user-agent": "Mozilla/5.0", referer: /cdninstagram/.test(url) ? "https://www.instagram.com/" : "" }, signal: AbortSignal.timeout(60000) });
    if (!r.ok) return `HTTP ${r.status}`; fs.writeFileSync(file, Buffer.from(await r.arrayBuffer())); return ""; } catch (e) { return String(e?.name || e); }
}

(async () => {
  const since = new Date(Date.now() - 3 * 86400e3).toISOString();
  const runs = [];
  for (let p = 1; p <= 4 && runs.length < 200; p++) {
    const j = await gh(`actions/workflows/sosial-video.yml/runs?branch=main&per_page=100&page=${p}&created=>=${since}`);
    runs.push(...(j.workflow_runs || []).filter(r => r.conclusion === "success").map(r => String(r.id)));
    if (!(j.workflow_runs || []).length) break;
  }
  const rows = [];
  for (const id of [AVTOBUS, ...runs.filter(r => r !== AVTOBUS)]) {
    if (rows.length >= MAX) break;
    const dir = `/tmp/olc/${id}`;
    if (!(await artefakt(id, dir))) continue;
    let x = {}, meta = {};
    try { x = JSON.parse(fs.readFileSync(path.join(dir, "xeber.json"), "utf8")); meta = JSON.parse(fs.readFileSync(path.join(dir, "video.json"), "utf8")); } catch { continue; }
    if (!x.menbeVideo?.url) continue;
    const row = { id, tur: x.tur || "xeber", title: String(x.title || "").slice(0, 70), kredit: x.menbeVideo.kredit };
    // Köhnə hazır video: yad örtük qalıbmı (yeni qapı).
    const d = Number(meta.duration) || 30, vaxt = [0.25, 0.45, 0.65].map(k => Math.round(d * k * 10) / 10);
    const g = await VO.yoxla(path.join(dir, "video.mp4"), { vaxtlar: vaxt });
    row.kohne = g.ok ? "təmiz" : g.gecmir;
    // Mənbə klipi: tapma + qərar.
    const src = path.join(dir, "klip-menbe.mp4"), e = await yukle(x.menbeVideo.url, src);
    if (e) row.menbe = `yüklənmədi (${e})`;
    else {
      const t = await VO.tap(src, {});
      row.menbe = t.redd ? `rədd: ${t.redd}` : `${t.qutular.length} örtük (${t.qutular.map(b => b.tip).join(", ") || "-"}) → təmizlənir`;
      row.yol = t.yol; row.ms = t.ms; row.redd = Boolean(t.redd); row.say = t.qutular.length;
      if (id === AVTOBUS && !t.redd) {
        // Təmizlənmiş montaj (səssiz — yalnız görüntü), kadrlar artefakta.
        const V = require("./video-xeber.cjs");
        const xin = { ...x, ortuk: { sil: t.sil, yol: t.yol, say: t.qutular.length }, ses: false };
        fs.writeFileSync(path.join(dir, "xeber2.json"), JSON.stringify(xin));
        try {
          const t0 = Date.now();
          await V.render(xin, "/tmp/olc/avtobus/video.mp4", { voice: false, base: dir });
          row.montajMs = Date.now() - t0;
          for (const [k, s] of [["sonra-1", 1.5], ["sonra-2", 5], ["sonra-3", 10]]) spawnSync("ffmpeg", ["-v", "error", "-y", "-ss", String(s), "-i", "/tmp/olc/avtobus/video.mp4", "-frames:v", "1", `/tmp/olc/avtobus/${k}.png`]);
          for (const f of ["kadr-2.png", "kadr-5.png"]) fs.copyFileSync(path.join(dir, f), `/tmp/olc/avtobus/evvel-${f}`);
          const g2 = await VO.yoxla("/tmp/olc/avtobus/video.mp4", { vaxtlar: [1.5, 5, 10] });
          row.yeni = g2.ok ? "təmiz" : g2.gecmir;
          fs.writeFileSync("/tmp/olc/avtobus/qutular.json", JSON.stringify({ qutular: t.qutular, sil: t.sil, yol: t.yol }, null, 1));
        } catch (err) { row.yeni = `montaj alınmadı: ${String(err?.message || err).slice(0, 160)}`; }
      }
    }
    rows.push(row);
    console.log(`${id} [${row.tur}] ${row.title} — köhnə: ${row.kohne}; mənbə: ${row.menbe}${row.yeni ? `; YENİ: ${row.yeni}` : ""}`);
    fs.rmSync(path.join(dir, "a.zip"), { force: true });
  }
  const say = (f) => rows.filter(f).length;
  const L = [`### Yad örtük: son 3 günün videoları (${rows.length})`, "",
    `- köhnə hazır videoda yad örtük qalıb (Gemini qapısı): ${say(r => r.kohne !== "təmiz" && !/yoxlanmadı/.test(r.kohne))}, yoxlanmadı: ${say(r => /yoxlanmadı/.test(r.kohne))}, təmiz: ${say(r => r.kohne === "təmiz")}`,
    `- mənbə klipində örtük tapıldı: ${say(r => r.say > 0)}; təmizlənir: ${say(r => r.say > 0 && !r.redd)}; rədd: ${say(r => r.redd)}; örtük yoxdur: ${say(r => r.say === 0 && !r.redd)}; klip yüklənmədi: ${say(r => /yüklənmədi/.test(r.menbe || ""))}`,
    `- tapma vaxtı (median): ${(() => { const a = rows.map(r => r.ms).filter(Number.isFinite).sort((p, q) => p - q); return a.length ? `${(a[a.length >> 1] / 1000).toFixed(1)} s` : "—"; })()}`, "",
    "| İş | Növ | Video | Köhnə video | Mənbə klipi | Yeni |", "|---|---|---|---|---|---|",
    ...rows.map(r => `| ${r.id} | ${r.tur} | ${r.title.replace(/\|/g, "/")} | ${r.kohne} | ${r.menbe || ""} | ${r.yeni || ""} |`)];
  fs.mkdirSync("/tmp/olc/avtobus", { recursive: true });
  fs.writeFileSync("/tmp/olc/avtobus/hesabat.md", L.join("\n") + "\n");
  if (env.GITHUB_STEP_SUMMARY) fs.appendFileSync(env.GITHUB_STEP_SUMMARY, L.join("\n") + "\n");
  console.log(L.join("\n"));
})().catch(e => { console.error(String(e?.stack || e).slice(0, 500)); process.exit(1); });
