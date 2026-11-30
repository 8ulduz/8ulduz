// Transkriptin sözlərinin neçəsini Azərbaycan lüğəti tanıyır (dil-yoxla.cjs taniyir) və neçəsi türk sözüdür.
const fs = require("fs"), D = require(process.cwd() + "/.github/scripts/dil-yoxla.cjs"), L = D.lugat("az");
const pay = t => { const w = String(t || "").toLocaleLowerCase("tr").replace(/i̇/g, "i").match(/[a-zçəğıöşüâîû'-]{2,}/g) || []; const az = w.filter(s => D.taniyir(L, s)).length, tr = w.filter(s => !D.taniyir(L, s) && D.turkdur(L, s, false)).length; return { n: w.length, az: w.length ? +(az / w.length).toFixed(2) : null, tr: w.length ? +(tr / w.length).toFixed(2) : null }; };
for (const s of fs.readFileSync(process.argv[2], "utf8").split("\n").filter(Boolean)) {
  let r; try { r = JSON.parse(s); } catch { continue; }
  if (r.xeta) { console.log(`- iş ${r.is} ${r.vaxt || ""} [${r.tur || ""}, ${r.kredit || ""}] q${r.q?.grup} ${r.q?.dil} ${r.q?.dil_p}: ${r.xeta}`); continue; }
  const q = r.q, f = k => r[k] ? `${k}: ${r[k].dil ? `${r[k].dil} ${r[k].p} top ${JSON.stringify(r[k].top)} ` : ""}lp ${r[k].lp} lüğət ${JSON.stringify(pay(r[k].text))} «${String(r[k].text).slice(0, 160)}»` : "";
  console.log(`\n### iş ${r.is} ${r.vaxt} — ${String(r.title).slice(0, 80)} [${r.tur}, ${r.kredit}; ${r.menbe}]`);
  console.log(`canlı: qrup ${q.grup} — ${q.sebeb} (az ${q.az_p}, tr ${q.tr_p}, dur ${q.dur})`);
  for (const k of ["base", "base_az", "base_tr", "turbo", "turbo_az"]) if (r[k]) console.log("  " + f(k));
}
