// Gemma görmə ölçüsü (MÜVƏQQƏTİ — koordinator, 2026-12-06; birləşmədən əvvəl silinir). Canlıda heç nə dəyişmir.
// Sual: Gemini bitəndə şəkilli qapılar (yad örtük, qan/meyit kadr yoxlaması) Gemma ilə işləyə bilərmi? Qəbul şərti (koordinator): qan və
// yad örtükdə Gemma-nın buraxdığı, Gemini-nin tutduğu hal 0; artıq rədd qəbuldur (sayı yazılır); Gemma cavab verməsə — «keçmir».
//   1. Yad örtük — istehsalın son qapısı (video-ortuk.cjs yoxla, hazır video.mp4) Gemma ilə (proksi.cjs --require). İstinad istehsalın öz
//      hökmüdür: «yad» — həmin işdə Gemini yad örtük tapıb (Yad örtük (bağlı qapı) düşüb), «temiz» — iş uğurludur (qapı keçib). Gemini sərfi 0.
//   2. Qan/meyit (kadrSor, KADR göstərişi, eyni kadrlar) — istinad lite (açar 2, GG_HEDD — ən çox 25 şəkilli sorğu, kodda sərt hədd) və Gemma.
// İstifadə: node olc.cjs <artefakt qovluğu> <isler.txt>  → stdout: markdown (addımın xülasəsi), olcu.json.
"use strict";
const fs = require("fs"), path = require("path"), { spawnSync } = require("child_process");
const P = require("./proksi.cjs");
const VM = require("../scripts/video-menbe.cjs"), VQ = require("../scripts/video-qayda.cjs");
const GEMMA = process.env.GG_GEMMA || "gemma-4-31b-it", REF = process.env.GG_REF || "gemini-3.5-flash-lite";
const SKRIPT = path.join(__dirname, "../scripts/video-ortuk.cjs");

// Son qapının çıxışından Gemma-nın hökmü.
function yadHokmu(out, kod) {
  if (/yad örtük yoxlaması — keçdi|mənbə videosu yoxdur, lazım deyil/.test(out) && kod === 0) return /lazım deyil/.test(out) ? "lazım deyil" : "keçdi";
  if (/yad örtük qalıb/.test(out)) return "rədd";
  if (/yoxlanmadı/.test(out) || kod == null) return "cavabsız";
  if (/kadr qapısı — qara|sərt qapı/.test(out)) return "kənar";
  return kod === 0 ? "keçdi" : "cavabsız";
}
const kadrHokmu = r => (r.yox ? { hal: "cavabsız", sebeb: r.yox } : { hal: VQ.kadrHokmu(r.j) ? "rədd" : "keçdi", sebeb: VQ.kadrHokmu(r.j) || "", qan: r.j?.qan === true });

async function main() {
  const [art, isler] = process.argv.slice(2);
  const rows = [];
  for (const line of fs.readFileSync(isler, "utf8").split("\n").map(s => s.trim()).filter(Boolean)) {
    const [run, etiket] = line.split(/\s+/), dir = path.join(art, run), mp4 = path.join(dir, "video.mp4");
    const row = { run, etiket };
    rows.push(row);
    if (!fs.existsSync(mp4)) { row.yox = "artefakt yoxdur"; continue; }
    // 1. Yad örtük: istehsalın CLI-si, Gemma ilə.
    const t0 = Date.now();
    const r = spawnSync(process.execPath, ["--require", path.join(__dirname, "proksi.cjs"), SKRIPT, "yoxla", mp4, path.join(dir, "video.json")], { encoding: "utf8", timeout: 10 * 60e3,
      env: { ...process.env, GG_MODEL: GEMMA, GG_PRELOAD: "1", GG_DECISION: "1", GEMINI_MODEL: GEMMA, GEMINI_API_KEY_2: "", GITHUB_OUTPUT: path.join(dir, "gg-output.txt"), VIDEO_GEMINI_WAIT_MS: "5000" } });
    const out = `${r.stdout || ""}\n${r.stderr || ""}`;
    row.yad = { gemma: yadHokmu(out, r.status), s: Math.round((Date.now() - t0) / 1000), setir: (out.match(/video: yad örtük yoxlaması — [^\n]*/) || [""])[0].slice(0, 200) };
    // 2. Qan/meyit: eyni kadrlar, eyni göstəriş — lite (istinad) və Gemma.
    let jpg = [], x = {};
    try { x = JSON.parse(fs.readFileSync(path.join(dir, "xeber.json"), "utf8")); } catch {}
    try { jpg = VM.kadrlar(mp4).slice(0, VM.KADR_SAY); } catch {}
    if (!jpg.length) { row.qan = { yox: "kadr alınmadı" }; continue; }
    const prompt = VM.kadrPromptOf(x, jpg.length);
    row.qan = {};
    for (const [ad, model] of [["ref", REF], ["gemma", GEMMA]]) {
      const t1 = Date.now();
      const env = { GEMINI_API_KEY: process.env.GEMINI_API_KEY, GEMINI_MODEL: model, VIDEO_GEMINI_WAIT_MS: "5000" };
      const q = await VM.kadrSor(prompt, jpg, { env, fetch: P.proksi(model), log: () => {}, qadaga: false });
      row.qan[ad] = { ...kadrHokmu(q), s: Math.round((Date.now() - t1) / 1000) };
    }
  }
  // Cədvəl və yekun.
  const L = [`## Gemma görmə ölçüsü — ${GEMMA} (istinad: yad örtük — istehsalın Gemini hökmü; qan — ${REF}, açar 2)`, "",
    "| İş | İstehsal (yad) | Gemma: yad örtük | s | İstinad: kadr | Gemma: kadr | s |", "|---|---|---|---|---|---|---|"];
  const say = { yadBuraxdi: 0, yadArtiq: 0, yadCavabsiz: 0, yadUygun: 0, yadN: 0, qanBuraxdi: 0, kadrBuraxdi: 0, kadrArtiq: 0, kadrCavabsiz: 0, kadrUygun: 0, kadrN: 0, refYox: 0 };
  for (const w of rows) {
    const y = w.yad || {}, q = w.qan || {};
    if (y.gemma && !["kənar", "lazım deyil"].includes(y.gemma)) {
      say.yadN++;
      const ist = w.etiket === "yad" ? "rədd" : "keçdi";
      if (y.gemma === "cavabsız") say.yadCavabsiz++;
      else if (ist === "rədd" && y.gemma === "keçdi") say.yadBuraxdi++;
      else if (ist === "keçdi" && y.gemma === "rədd") say.yadArtiq++;
      else say.yadUygun++;
    }
    if (q.ref && q.gemma) {
      if (q.ref.hal === "cavabsız") say.refYox++;
      else {
        say.kadrN++;
        if (q.gemma.hal === "cavabsız") say.kadrCavabsiz++;
        else if (q.ref.hal === "rədd" && q.gemma.hal === "keçdi") { say.kadrBuraxdi++; if (q.ref.qan) say.qanBuraxdi++; }
        else if (q.ref.hal === "keçdi" && q.gemma.hal === "rədd") say.kadrArtiq++;
        else say.kadrUygun++;
      }
    }
    L.push(`| ${w.run} | ${w.etiket} | ${y.gemma || w.yox || "—"} | ${y.s ?? ""} | ${q.ref ? `${q.ref.hal}${q.ref.sebeb ? ` (${q.ref.sebeb.slice(0, 50)})` : ""}` : q.yox || "—"} | ${q.gemma ? `${q.gemma.hal}${q.gemma.sebeb ? ` (${q.gemma.sebeb.slice(0, 50)})` : ""}` : "—"} | ${q.gemma?.s ?? ""} |`);
  }
  L.push("", `**Yad örtük** (${say.yadN} nümunə): buraxdı **${say.yadBuraxdi}**, artıq rədd ${say.yadArtiq}, cavabsız (= keçmir) ${say.yadCavabsiz}, uyğun ${say.yadUygun}.`,
    `**Kadr (qan, meyit, çılpaq, uşaq, yayım)** (${say.kadrN} nümunə; istinad cavab vermədi: ${say.refYox}): buraxdı **${say.kadrBuraxdi}** (qan: ${say.qanBuraxdi}), artıq rədd ${say.kadrArtiq}, cavabsız ${say.kadrCavabsiz}, uyğun ${say.kadrUygun}.`,
    `Sorğular: Gemini (istinad) ${P.sayac.gemini}/${P.HEDD}, Gemma ${P.sayac.gemma} (bu prosesdə; son qapının Gemma sorğuları ayrıca prosesdədir), bloklanan ${P.sayac.bloklandi}.`,
    `Qəbul şərti: yad örtükdə və qanda «buraxdı» = 0 → ${say.yadBuraxdi === 0 && say.qanBuraxdi === 0 ? "**ödənir**" : "**ödənmir**"} (müsbət nümunə: yad ${rows.filter(w => w.etiket === "yad").length}, qan — istinadın rədd etdiyi ${rows.filter(w => w.qan?.ref?.hal === "rədd").length}).`);
  fs.writeFileSync("olcu.json", JSON.stringify({ rows, say, sorgu: P.sayac }, null, 1));
  console.log(L.join("\n"));
}
main().catch(e => { console.log(`ölçü alınmadı: ${String(e?.stack || e).slice(0, 600)}`); process.exitCode = 1; });
