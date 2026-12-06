// Xəbər gecikməsinin gündəlik yoxlaması (sahib 2026-12-06: «yeni xəbərlər 3-5 dəq olur»; .github/scripts/gecikme.cjs).
// Hədd: bütün xəbərlərin aşkarlama medianı ≤ 2 dəq; mənbə üzrə bizim hissə median ≤ 2 dəq, p90 ≤ 4 dəq. Bu test həddi yumşaltmağa qoymur.
"use strict";
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("node:fs"), path = require("node:path");
const G = require("../.github/scripts/gecikme.cjs");

const ROOT = path.join(__dirname, "..");
const satir = (doc, ts = "2026-12-06T13:52:06.9537901Z") => `update\tHər 60 saniyədən bir yenilə\t${ts}   ${G.TAG}${JSON.stringify(doc)}`;
const coxalt = (s, n, row) => ({ [s]: Array.from({ length: n }, () => row) });

test("hədd: median 2 dəq, bizim p90 4 dəq — yumşaldılmayıb", () => {
  assert.equal(G.HEDD.medianS, 120);
  assert.equal(G.HEDD.bizimMedianS, 120);
  assert.equal(G.HEDD.bizimP90S, 240);
  assert.ok(G.HEDD.minN <= 10 && G.HEDD.minCemi <= 100);
});

test("jurnal sətri oxunur: vaxt, mənbə, üç ədəd; pozuq sətir atılır", () => {
  const metn = [satir({ "Oxu.az": [[65, 0, 60], [30, 0, 61]], "Qol.az": [[200, 150, 60]] }), "başqa sətir", `${G.TAG}{pozuq`, satir({ X: [[1, 2]] })].join("\n");
  const rows = G.oxu(metn);
  assert.equal(rows.length, 3);
  assert.deepEqual(rows[2], { s: "Qol.az", total: 200, src: 150, gap: 60, t: Date.parse("2026-12-06T13:52:06.9537901Z") });
});

test("updater-in yazdığı sətir (updater.DELAY_TAG) gecikme.cjs-in axtardığı ilə eynidir", () => {
  const py = fs.readFileSync(path.join(ROOT, "updater.py"), "utf8");
  assert.ok(py.includes(`DELAY_TAG = "${G.TAG}"`), "updater.py-də DELAY_TAG dəyişib: gündəlik yoxlama sətirləri tapmaz");
});

test("hamısı 1 dəqiqədirsə hədd aşılmır", () => {
  const rows = G.oxu(satir({ ...coxalt("Oxu.az", 80, [60, 0, 60]), ...coxalt("Milli.az", 40, [70, 10, 60]) }));
  const h = G.hesabla(rows);
  assert.equal(h.cemi.median, 60);
  assert.deepEqual(h.problemler, []);
});

test("aşkarlama medianı 2 dəqiqədən çoxdursa xəbərdarlıq", () => {
  const rows = G.oxu(satir({ ...coxalt("Metbuat", 60, [200, 150, 60]), ...coxalt("Oxu.az", 50, [60, 0, 60]) }));
  const h = G.hesabla(rows);
  assert.equal(h.cemi.median, 200);
  assert.ok(h.problemler.some(p => p.includes("aşkarlama medianı")), h.problemler.join("\n"));
  // Metbuat-ın gecikməsi mənbənin özündədir (bizim hissə 50 s): mənbə üzrə xəbərdarlıq yoxdur.
  assert.ok(!h.problemler.some(p => p.startsWith("Metbuat")));
});

test("mənbədə bizim hissə gecikirsə (sorğu boşluğu) xəbərdarlıq — median və ya p90", () => {
  const median = G.hesabla(G.oxu(satir({ ...coxalt("Oxu.az", 200, [50, 0, 60]), ...coxalt("Report", 20, [190, 0, 180]) })));
  assert.ok(median.problemler.some(p => p.startsWith("Report:")), median.problemler.join("\n"));
  const p90 = { Anews: [...Array.from({ length: 16 }, () => [40, 0, 60]), ...Array.from({ length: 4 }, () => [400, 0, 360])] };
  const h = G.hesabla(G.oxu(satir({ ...coxalt("Oxu.az", 200, [50, 0, 60]), ...p90 })));
  assert.ok(h.problemler.some(p => p.startsWith("Anews:")), h.problemler.join("\n"));
});

test("az xəbər verən mənbəyə hökm verilmir; ölçü yoxdursa bu özü problemdir", () => {
  const az = G.hesabla(G.oxu(satir({ ...coxalt("Oxu.az", 200, [50, 0, 60]), ...coxalt("Kulis.az", 3, [900, 0, 900]) })));
  assert.deepEqual(az.problemler, []);
  const bos = G.hesabla([]);
  assert.equal(bos.problemler.length, 1);
  assert.match(bos.problemler[0], /ölçü işləmir/);
});

test("cədvəl: hər mənbə bir sətir, hədd vəziyyəti yazılır", () => {
  const md = G.cedvel(G.hesabla(G.oxu(satir({ ...coxalt("Oxu.az", 120, [60, 0, 60]), ...coxalt("Qol.az", 12, [70, 0, 60]) }))));
  assert.match(md, /\| Oxu\.az \| 120 \| 1\.0 dəq/);
  assert.match(md, /\| Qol\.az \| 12 \|/);
  assert.match(md, /Hədd aşılmayıb/);
});

test("jurnallar: yalnız bitmiş və son 25 saatın update.yml işləri oxunur", () => {
  const now = Date.now(), calls = [];
  const runs = [{ databaseId: 1, status: "completed", createdAt: new Date(now - 3600e3).toISOString() },
    { databaseId: 2, status: "in_progress", createdAt: new Date(now - 60e3).toISOString() },
    { databaseId: 3, status: "completed", createdAt: new Date(now - 30 * 3600e3).toISOString() }];
  const metn = G.jurnallar({}, args => { calls.push(args.join(" ")); return args[1] === "list" ? JSON.stringify(runs) : `log-${args[2]}`; });
  assert.equal(metn, "log-1");
  assert.ok(calls[0].includes("--workflow update.yml"));
});

test("iş: gündəlik, yalnız oxuyur, nəzarətçi zənciri başladır", () => {
  const wf = fs.readFileSync(path.join(ROOT, ".github/workflows/gecikme.yml"), "utf8");
  assert.match(wf, /schedule:/);
  assert.match(wf, /workflow_dispatch:/);
  assert.match(wf, /issues: write/);
  assert.doesNotMatch(wf, /contents: write/);
  const wd = fs.readFileSync(path.join(ROOT, ".github/workflows/watchdog.yml"), "utf8");
  assert.match(wd, /gh workflow run gecikme\.yml --ref main/);
  assert.match(wd, /GECIKME_EVERY: 86400/);
});
