#!/usr/bin/env node
// Xəbərin aşkarlama gecikməsi — gündəlik yoxlama (sahib 2026-12-06: «yeni xəbərlər 3-5 dəq olur»).
//
// Sürətli dövrə (updater.feed_delays) lentdə ilk dəfə görünən hər Azərbaycan xəbəri üçün jurnala bir sətir yazır:
//   «⏱ gecikmə {"Oxu.az":[[ümumi, mənbə hissəsi, sorğu boşluğu], ...], ...}» — saniyə ilə.
//   ümumi        = sorğunun vaxtı − xəbərin tarixi (publishedAt)
//   mənbə hissəsi = əvvəlki sorğuda xəbərin tarixi artıq keçmişdi, amma lentdə yox idi: bu hissə mənbənin RSS-inin gecikməsidir
//   bizim hissə  = ümumi − mənbə hissəsi (sorğu tezliyi, alınmayan/dayandırılan/gec qalan lent)
//   sorğu boşluğu = bu lentin əvvəlki uğurlu sorğusundan bəri keçən vaxt (normalda ~60 s)
// Bu skript son 24 saatın «Xəbərləri yenilə» (update.yml) işlərinin jurnalından sətirləri yığır, hər mənbə üçün median və p90 hesablayır,
// cədvəli işin xülasəsinə yazır. Hədd aşılanda «[sağlamlıq] Xəbər gecikir» issue-su açılır (sahibə e-poçt), düzələndə özü bağlanır.
// Hədlər (koordinator, 2026-12-06): bütün xəbərlərin aşkarlama medianı ≤ 2 dəq; hər Azərbaycan mənbəsində bizim hissənin medianı
// ≤ 2 dəq, p90-ı ≤ 4 dəq. Mənbənin öz RSS gecikməsi cədvəldə görünür, amma issue açmır: onu biz düzəldə bilmərik.
//
// Yerli: node .github/scripts/gecikme.cjs --fayl jurnal.txt   (gh run view --log çıxışı və ya updater-in öz çıxışı)
"use strict";
const fs = require("node:fs"), { execFileSync } = require("node:child_process");

const TAG = "⏱ gecikmə ";
const HEDD = {
  medianS: 120,        // bütün xəbərlərin aşkarlama medianı
  bizimMedianS: 120,   // mənbə üzrə bizim hissənin medianı
  bizimP90S: 240,      // mənbə üzrə bizim hissənin p90-ı
  minN: 10,            // mənbə bu qədər xəbərdən az veribsə hökm verilmir (təsadüf)
  minCemi: 100,        // 24 saatda bundan az ölçü: ölçü işləmir (jurnal oxunmur və ya sətir yazılmır)
};
const PENCERE_S = 24 * 3600;

// Jurnal mətnindən ölçülər: [{s, total, src, gap, t}] (t — sətrin vaxtı, ms; yoxdursa null).
function oxu(metn) {
  const out = [];
  for (const line of String(metn || "").split("\n")) {
    const i = line.indexOf(TAG);
    if (i < 0) continue;
    let doc;
    try { doc = JSON.parse(line.slice(i + TAG.length).trim()); } catch { continue; }
    if (!doc || typeof doc !== "object") continue;
    const ts = line.match(/(\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?Z)/);
    const t = ts ? Date.parse(ts[1]) : null;
    for (const [s, rows] of Object.entries(doc)) {
      for (const r of Array.isArray(rows) ? rows : []) {
        if (!Array.isArray(r) || r.length < 3 || !r.every(Number.isFinite)) continue;
        out.push({ s, total: r[0], src: Math.min(r[1], r[0]), gap: r[2], t });
      }
    }
  }
  return out;
}

const kvantil = (arr, f) => {
  if (!arr.length) return null;
  const s = [...arr].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.floor(f * s.length))];
};

// Ölçülərdən hesabat: { cemi: {...}, menbeler: [{s, n, median, p90, bizimMedian, bizimP90, menbeMedian, bosluq}], problemler: [...] }
function hesabla(rows, hedd = HEDD) {
  const by = new Map();
  for (const r of rows) (by.get(r.s) || by.set(r.s, []).get(r.s)).push(r);
  const ozet = list => {
    const total = list.map(r => r.total), bizim = list.map(r => r.total - r.src), src = list.map(r => r.src);
    return { n: list.length, median: kvantil(total, 0.5), p90: kvantil(total, 0.9), bizimMedian: kvantil(bizim, 0.5), bizimP90: kvantil(bizim, 0.9),
      menbeMedian: kvantil(src, 0.5), menbeP90: kvantil(src, 0.9), bosluq: list.filter(r => r.gap > 90).length };
  };
  const menbeler = [...by.entries()].map(([s, list]) => ({ s, ...ozet(list) })).sort((a, b) => b.median - a.median || b.n - a.n);
  const cemi = ozet(rows);
  const problemler = [];
  if (cemi.n < hedd.minCemi) problemler.push(`Son 24 saatda cəmi ${cemi.n} ölçü var (gözlənilən ≥ ${hedd.minCemi}): ölçü işləmir və ya jurnal oxunmur.`);
  else if (cemi.median > hedd.medianS) problemler.push(`Bütün xəbərlərin aşkarlama medianı ${dq(cemi.median)} — hədd ${dq(hedd.medianS)}.`);
  for (const m of menbeler) {
    if (m.n < hedd.minN) continue;
    if (m.bizimMedian > hedd.bizimMedianS || m.bizimP90 > hedd.bizimP90S)
      problemler.push(`${m.s}: bizim hissə median ${dq(m.bizimMedian)}, p90 ${dq(m.bizimP90)} (hədd ${dq(hedd.bizimMedianS)} / ${dq(hedd.bizimP90S)}; ${m.n} xəbər, ${m.bosluq}-i sorğu boşluğundan sonra).`);
  }
  return { cemi, menbeler, problemler };
}

const dq = s => s == null ? "—" : `${(s / 60).toFixed(1)} dəq`;

function cedvel({ cemi, menbeler, problemler }, basliq = "Xəbərin aşkarlama gecikməsi (son 24 saat)") {
  const L = [`## ${basliq}`, "",
    `Cəmi ${cemi.n} xəbər: median ${dq(cemi.median)}, p90 ${dq(cemi.p90)}; bizim hissə median ${dq(cemi.bizimMedian)}, p90 ${dq(cemi.bizimP90)}; mənbənin öz gecikməsi median ${dq(cemi.menbeMedian)}.`, "",
    problemler.length ? "**Hədd aşılıb:**\n" + problemler.map(p => `- ${p}`).join("\n") : "Hədd aşılmayıb.", "",
    "| Mənbə | Xəbər | Median | p90 | Bizim median | Bizim p90 | Mənbə median | Mənbə p90 | Sorğu boşluğu |", "|---|---:|---:|---:|---:|---:|---:|---:|---:|"];
  for (const m of menbeler) L.push(`| ${m.s} | ${m.n} | ${dq(m.median)} | ${dq(m.p90)} | ${dq(m.bizimMedian)} | ${dq(m.bizimP90)} | ${dq(m.menbeMedian)} | ${dq(m.menbeP90)} | ${m.bosluq} |`);
  L.push("", "Ümumi = sorğu − xəbərin tarixi. Mənbə hissəsi: əvvəlki sorğuda tarixi keçmiş xəbər lentdə hələ yox idi (mənbənin RSS-i gecikir). " +
    "Bizim hissə = ümumi − mənbə hissəsi. Sorğu boşluğu: əvvəlki uğurlu sorğudan 90 s-dən çox keçib (alınmayan, dayandırılan və ya gec qalan lent). " +
    "Saytda görünmə buna ~30–60 s əlavə edir (canlı yazı və saytın 30 s-lik sorğusu).");
  return L.join("\n");
}

// Son 24 saatın update.yml işlərinin jurnalı (gh CLI). Gedən işin jurnalı hələ verilmir: o, növbəti günün hesabına düşür.
function jurnallar(env = process.env, run = (args) => execFileSync("gh", args, { env, maxBuffer: 1 << 28 }).toString()) {
  const since = Date.now() - PENCERE_S * 1000 - 3600 * 1000;
  const runs = JSON.parse(run(["run", "list", "--workflow", "update.yml", "--branch", "main", "--limit", "80", "--json", "databaseId,createdAt,status"]));
  const texts = [];
  for (const r of runs) {
    if (r.status !== "completed" || Date.parse(r.createdAt) < since) continue;
    try { texts.push(run(["run", "view", String(r.databaseId), "--log"])); } catch (e) { console.log(`::warning::gecikmə: ${r.databaseId} işinin jurnalı oxunmadı (${String(e.message).slice(0, 80)})`); }
  }
  return texts.join("\n");
}

async function main() {
  const i = process.argv.indexOf("--fayl");
  const metn = i > 0 ? fs.readFileSync(process.argv[i + 1], "utf8") : jurnallar();
  const son = Date.now() - PENCERE_S * 1000;
  const rows = oxu(metn).filter(r => i > 0 || r.t == null || r.t >= son);
  const h = hesabla(rows);
  const md = cedvel(h);
  console.log(md);
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, md + "\n");
  for (const p of h.problemler) console.log(`::warning::gecikmə: ${p}`);
  if (i > 0 || process.env.GECIKME_QURU === "1") return;
  const { bildir } = require("./saglamliq.cjs");
  const problem = h.problemler.length ? [
    "Gündəlik gecikmə yoxlaması (.github/workflows/gecikme.yml) həddi aşan nəticə tapdı. Hədd: bütün xəbərlərin aşkarlama medianı ≤ 2 dəq; " +
    "hər Azərbaycan mənbəsində bizim hissə median ≤ 2 dəq, p90 ≤ 4 dəq.", md, "Nəticə həddə qayıdanda bu issue özü bağlanacaq."].join("\n\n") : "";
  const r = await bildir(process.env, { ad: "Xəbər gecikir", problem, berpa: `Bərpa olundu: ${h.cemi.n} xəbər, median ${dq(h.cemi.median)}.` })
    .catch(e => { console.log(`::warning::gecikmə: issue yazılmadı — ${e.message}`); return null; });
  if (r) console.log(`gecikmə: issue ${r.hal}${r.nomre ? ` #${r.nomre}` : ""}`);
}

if (require.main === module) main().catch(e => { console.log(`::warning::gecikmə: ${e.message}`); process.exitCode = 1; });

module.exports = { TAG, HEDD, oxu, hesabla, cedvel, kvantil, jurnallar };
