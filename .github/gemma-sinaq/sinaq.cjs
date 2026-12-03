// MÜVƏQQƏTİ (PR #658, koordinator 2026-12-03): Gemma ehtiyatının canlı sınağı — birləşmədən əvvəl silinir. Paylaşım yoxdur.
// Gemini modelləri (flash, lite) «günlük limit bitib» kimi göstərilir (onlara real sorğu getmir), video-ssenari.cjs gemini() Gemma-ya keçir.
// İki sorğu: (1) video izahı formatında 2 cümlə — Azərbaycan dilinin keyfiyyəti; (2) hə/yox təsnifatı (JSON).
"use strict";
const VS = require("../scripts/video-ssenari.cjs");

const gunluk = { error: { code: 429, details: [{ violations: [{ quotaId: "GenerateRequestsPerDayPerProjectPerModel-FreeTier", quotaValue: "500" }] }] } };
const real = globalThis.fetch;
const f = async (u, o) => {
  const m = String(u).match(/models\/([^:?]+):generateContent/);
  if (m && !/^gemma-/.test(m[1])) return { ok: false, status: 429, json: async () => gunluk };   // Gemini bitib (simulyasiya)
  return real(u, o);
};

const XEBER = "Bakının Nəsimi rayonunda 960 şagird yerlik yeni məktəb binası istifadəyə verilib. Binada 32 sinif otağı, idman zalı, " +
  "kitabxana və iki kompüter laboratoriyası var. Məktəb sentyabrdan bəri tikilirdi, dərslər gələn həftədən yeni binada keçiriləcək.";
const SORGULAR = [
  ["izah", `Sən 8ulduz.az xəbər saytının video redaktorusan. Aşağıdakı xəbərdən qısa video üçün Azərbaycan ədəbi dilində tam 2 cümlə yaz: ` +
    `xəbərin əsas faktı və nəticəsi. Türkcə söz və şəkilçi işlətmə, rəqəmləri xəbərdəki kimi saxla, uydurma fakt əlavə etmə.\n` +
    `Yalnız JSON qaytar: {"text": "..."}\n\nXəbər: ${XEBER}`],
  ["hə/yox", `Aşağıdakı xəbər Azərbaycanda baş verən hadisədirmi? Yalnız JSON qaytar: {"azerbaycan": true} və ya {"azerbaycan": false}.\n\nXəbər: ${XEBER}`],
];

(async () => {
  const key = process.env.GEMINI_API_KEY;
  if (!key) { console.log("::error::GEMINI_API_KEY yoxdur"); process.exitCode = 1; return; }
  const env = { GEMINI_API_KEY: key, VIDEO_GEMINI_WAIT_MS: "0" };
  const out = ["### Gemma canlı sınağı (PR #658)", "", "| Sorğu | Model | Vaxt | Cavab |", "|---|---|---|---|"];
  for (const [ad, prompt] of SORGULAR) {
    const info = {}, logs = [], t0 = Date.now();
    const cavab = await VS.gemini(prompt, key, f, s => logs.push(s), env, info);
    const s = ((Date.now() - t0) / 1000).toFixed(1);
    for (const l of logs) console.log(l);
    console.log(`--- ${ad}: model ${info.model || "yox"}, ${s} s, gemma=${Boolean(info.gemma)}\n${cavab}`);
    out.push(`| ${ad} | ${info.model || "—"} | ${s} s | ${String(cavab ?? "cavab yoxdur").replace(/\n/g, " ").replace(/\|/g, "\\|").slice(0, 600)} |`);
  }
  if (process.env.GITHUB_STEP_SUMMARY) require("fs").appendFileSync(process.env.GITHUB_STEP_SUMMARY, out.join("\n") + "\n");
  console.log(out.join("\n"));
})();
