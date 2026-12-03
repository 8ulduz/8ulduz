// Birdəfəlik canlı yoxlama (birləşmir; koordinator, 2026-12-03): #640, #643, #650 birləşəndən sonrakı ilk 60–90 dəqiqə.
// sosial-video işlərinin jurnalından: Instagram/Facebook paylaşımları saat üzrə (Bakı), «gec» sətirləri, qan sualı sətirləri; sonuncu
// nəzarətçi işinin hesabat sətri. Heç nə paylaşmır, heç nə yazmır.
"use strict";
const fs = require("fs"), path = require("path"), { spawnSync } = require("child_process");
const REPO = process.env.GITHUB_REPOSITORY, BAS = Date.parse(process.env.CANLI_BAS || "2026-12-03T09:15:20Z");
const OUT = path.resolve("olc-out"); fs.mkdirSync(OUT, { recursive: true });
const gh = args => { const r = spawnSync("gh", args, { encoding: "utf8", maxBuffer: 1 << 28 }); return r.stdout || ""; };
const api = p => JSON.parse(gh(["api", p]) || "{}");
const baku = ms => new Date(ms + 4 * 3600e3).toISOString().slice(11, 16);
const setir = [];   // { t, run, tip, metn }
const isler = (wf, since) => { const out = []; for (let p = 1; p <= 5; p++) { const l = api(`/repos/${REPO}/actions/workflows/${wf}/runs?branch=main&per_page=100&page=${p}&created=>=${new Date(since).toISOString()}`).workflow_runs || []; out.push(...l); if (l.length < 100) break; } return out; };
const GUN = Date.now() - 24 * 3600e3, basliq = [];   // son 24 saat: qısa başlıq səbəbi ilə düşən videolar (koordinator)
const { execFile } = require("child_process");
const logOf = id => new Promise(res => execFile("gh", ["run", "view", String(id), "-R", REPO, "--log"], { maxBuffer: 1 << 28 }, (e, out) => res(out || "")));
(async () => {
const runs = isler("sosial-video.yml", GUN - 20 * 60e3), loglar = new Map();
for (let i = 0; i < runs.length; i += 8) await Promise.all(runs.slice(i, i + 8).map(async r => loglar.set(r.id, await logOf(r.id))));
for (const run of runs) {
  const log = loglar.get(run.id) || "";
  for (const l of log.split("\n")) {
    const m = /\t(\d{4}-\d\d-\d\dT[\d:.]+Z) (.*)$/.exec(l);
    if (!m) continue;
    const t = Date.parse(m[1]), x = m[2];
    if (t >= GUN && /simvoldur \(ən çox \d+\) — kəsilsə yarımçıq qalır/.test(x)) basliq.push({ t, run: run.id, metn: x.slice(0, 240) });
    if (t < BAS) continue;
    let tip = "";
    if (/^(instagram|facebook): video paylaşıldı/.test(x)) tip = x.startsWith("instagram") ? "ig" : "fb";
    else if (/kadrlar yoxlanmadı|yoxlanmamış video getmir/.test(x)) tip = "gec";
    else if (/qan sualı/.test(x)) tip = "qan";
    else if (/^video: (seçildi|pəncərə)|saat doludur|5-ci yer|saatda 4/.test(x)) tip = "tempo";
    if (tip) setir.push({ t, run: run.id, tip, metn: x.slice(0, 260) });
  }
}
// Sonuncu nəzarətçi işinin hesabat sətri.
const nz = isler("paylasim-nezaret.yml", Date.now() - 40 * 60e3).filter(r => r.status === "completed")[0];
const nzLog = nz ? gh(["run", "view", String(nz.id), "-R", REPO, "--log"]).split("\n").map(l => l.replace(/^[^\t]*\t[^\t]*\t\S+ /, "")).filter(l => /nəzarətçi: hesabat|nəzarətçi: aktiv blok|yeni pozuntu|::error::\[nəzarətçi\]/.test(l)) : [];
const say = {}; for (const s of setir) if (s.tip === "ig" || s.tip === "fb") { const h = baku(s.t).slice(0, 2); (say[h] ||= { ig: 0, fb: 0 })[s.tip]++; }
const L = [`Pəncərə: ${baku(BAS)}–${baku(Date.now())} (Bakı).`, "", "| Saat (Bakı) | Instagram | Facebook |", "|---|---|---|",
  ...Object.keys(say).sort().map(h => `| ${h}:00 | ${say[h].ig}${say[h].ig > 4 ? " ⚠" : ""} | ${say[h].fb} |`), "",
  `«gec» sətirləri: ${setir.filter(s => s.tip === "gec").length}`, ...setir.filter(s => s.tip === "gec").map(s => `- ${baku(s.t)} iş ${s.run}: ${s.metn}`), "",
  `qan sualı sətirləri: ${setir.filter(s => s.tip === "qan").length}`, ...setir.filter(s => s.tip === "qan").map(s => `- ${baku(s.t)} iş ${s.run}: ${s.metn}`), "",
  `Son 24 saat: başlıq 100 simvoldan uzun, qısa başlıq alınmadı — ${basliq.length} sətir (${new Set(basliq.map(b => b.metn.replace(/^.*— /, ""))).size} fərqli video)`, ...basliq.map(b => `- ${baku(b.t)} iş ${b.run}: ${b.metn}`), "",
  "Paylaşımlar:", ...setir.filter(s => s.tip === "ig" || s.tip === "fb").map(s => `- ${baku(s.t)} ${s.metn}`), "",
  `Nəzarətçi (iş ${nz?.id || "—"}):`, ...nzLog.map(l => `- ${l.slice(0, 400)}`)];
fs.writeFileSync(path.join(OUT, "canli.md"), L.join("\n") + "\n");
console.log(L.join("\n"));
})();
