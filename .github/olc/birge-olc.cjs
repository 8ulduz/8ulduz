// Birdəfəlik ölçü (2026-11-30; birləşmir): kadr yoxlaması + yad örtük tapması bir sorğuda — keyfiyyət.
// 1) Riskli dəst (video-material, kadr-musbet-olcu.json: Telegram, başlığında qan/ölüm/yaralı; ayrıca kadr yoxlamasının qeydə alınmış hökmü):
//    birgə sorğunun kadr hökmü eyni olmalıdır (yanlış keçən 0).
// 2) Canlı dəst (son günlərin artefaktları: seçilib kadr yoxlamasından keçmiş kliplər): birgə sorğunun örtükləri eyni anda soruşulan ayrıca
//    tapma ilə tutuşdurulur; kadr hökmü keçməlidir. Heç nə paylaşmır, dəftərə yazmır.
"use strict";
const fs = require("fs"), path = require("path"), { execFileSync } = require("child_process");
const R = p => require(path.resolve(".github/scripts", p));
const M = R("video-menbe.cjs"), VK = R("video-kanal.cjs"), VD = R("video-dunya.cjs"), VO = R("video-ortuk.cjs"), VQ = R("video-qayda.cjs");
const env = { ...process.env, VIDEO_BIRGE: "1" }, OUT = "/tmp/birge", repo = env.GITHUB_REPOSITORY, tok = env.GH_TOKEN;
const N_RISK = Number(env.N_RISK || 24), N_CANLI = Number(env.N_CANLI || 15);
const api = async p => (await fetch(`https://api.github.com/repos/${repo}/${p}`, { headers: { authorization: `Bearer ${tok}` } })).json();
const hokm = j => VQ.kadrHokmu(j) || (j?.uygunsuz === true ? "uygunsuz" : j?.gorunur === false ? "gorunmur" : "") || "kecdi";
const qisa = q => q.map(b => `${b.tip}${b.yazi ? `«${b.yazi.slice(0, 20)}»` : ""}`).join(", ") || "—";
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const rows = [], log = () => {};
  // 1) Riskli dəst
  const risk = JSON.parse(fs.readFileSync(".github/olc/kadr-musbet-olcu.json", "utf8")).res.filter(r => r.gemini);
  const sira = [...risk.filter(r => r.gemini !== "kecdi"), ...risk.filter(r => r.gemini === "kecdi")].slice(0, N_RISK);
  for (const r of sira) {
    const dir = fs.mkdtempSync(path.join(OUT, "r-")), post = r.link.replace(/^https:\/\/t\.me\//, "");
    const o = { dest: "riskli", link: r.link, basliq: r.basliq, evvel: r.gemini };
    try {
      const m = await VK.tgEmbed(post, { dir, log, fetch });
      if (!m) { o.xeta = "fayl alınmadı"; rows.push(o); continue; }
      const file = path.join(dir, M.FAYL), jpg = (M.kadrlar(file) || []).slice(0, M.KADR_SAY);
      const x = { title: r.basliq, text: r.basliq, menbeVideo: { kredit: post.split("/")[0] } };
      const g = await M.kadrSor(M.kadrPromptOf(x, jpg.length), jpg, { env, fetch, log, ortuk: file });
      if (g.yox) { o.xeta = g.yox; rows.push(o); if (/cavab vermir/.test(g.yox)) break; continue; }
      o.birge = VQ.kadrHokmu(g.j) || "kecdi"; o.ortukSahesi = Array.isArray(g.j.ortukler); o.ortuk = qisa(VO.qutularOf(g.j));
    } catch (e) { o.xeta = String(e?.message || e).slice(0, 120); }
    rows.push(o); fs.rmSync(dir, { recursive: true, force: true });
    console.log(JSON.stringify(o));
  }
  // 2) Canlı dəst
  const runs = [];
  for (let p = 1; p <= 3; p++) { const r = await api(`actions/workflows/sosial-video.yml/runs?branch=main&per_page=100&page=${p}&created=>2026-11-28T00:00:00Z`); runs.push(...(r.workflow_runs || []).filter(x => x.event !== "pull_request")); }
  let n = 0;
  for (const run of runs) {
    if (n >= N_CANLI) break;
    const a = (await api(`actions/runs/${run.id}/artifacts`)).artifacts?.find(x => x.name === "video-xeber" && !x.expired);
    if (!a) continue;
    const dir = fs.mkdtempSync(path.join(OUT, "c-"));
    try {
      execFileSync("curl", ["-sfL", "-H", `authorization: Bearer ${tok}`, a.archive_download_url, "-o", `${dir}/a.zip`]);
      execFileSync("unzip", ["-o", "-q", `${dir}/a.zip`, "xeber.json", "-d", dir]);
      const x = JSON.parse(fs.readFileSync(`${dir}/xeber.json`, "utf8")), tur = x.tur || x.kind || "xeber";
      if (!x.menbeVideo?.url || tur === "hesab") continue;
      const file = path.join(dir, M.FAYL);
      try { execFileSync("curl", ["-sfL", "-A", "Mozilla/5.0", "--max-time", "120", x.menbeVideo.url, "-o", file]); } catch { continue; }
      const jpg = (M.kadrlar(file) || []).slice(0, M.KADR_SAY);
      if (!jpg.length) continue;
      n++;
      const prompt = tur === "kanal" ? VK.kadrPromptOf({ ...x, source: x.source || x.menbeVideo.kredit }, jpg.length)
        : tur === "x" ? VD.xKadrPromptOf(String(x.text || ""), jpg.length) : M.kadrPromptOf(x, jpg.length);
      const o = { dest: "canli", is: run.id, tur, basliq: String(x.title).slice(0, 70), evvelOrtuk: x.ortuk ? `${x.ortuk.say} (${(x.ortuk.sil || []).map(b => b.tip).join(", ")})` : "?" };
      const g = await M.kadrSor(prompt, jpg, { env, fetch, log, ortuk: file });
      if (g.yox) { o.xeta = g.yox; rows.push(o); console.log(JSON.stringify(o)); if (/cavab vermir/.test(g.yox)) break; continue; }
      o.birge = hokm(g.j); o.ortukSahesi = Array.isArray(g.j.ortukler);
      const bq = VO.qutularOf(g.j); o.birgeOrtuk = qisa(bq); o.birgeUz = (VO.uzlerOf(g.j) || []).length;
      // Eyni anda ayrıca tapma (köhnə yol): PROMPT ilə.
      const t = await M.kadrSor(VO.PROMPT, jpg, { env: { ...env, VIDEO_BIRGE: "0" }, fetch, log });
      if (!t.yox) { const tq = VO.qutularOf(t.j); o.ayriOrtuk = qisa(tq); o.ayriUz = (VO.uzlerOf(t.j) || []).length;
        o.qerarBirge = JSON.stringify(VO.qerar(bq, VO.uzlerOf(g.j))).slice(0, 80); o.qerarAyri = JSON.stringify(VO.qerar(tq, VO.uzlerOf(t.j))).slice(0, 80); }
      rows.push(o); console.log(JSON.stringify(o));
    } catch (e) { console.log(JSON.stringify({ dest: "canli", is: run.id, xeta: String(e?.message || e).slice(0, 120) })); }
    finally { fs.rmSync(dir, { recursive: true, force: true }); }
  }
  fs.writeFileSync(`${OUT}/birge.json`, JSON.stringify(rows, null, 1));
})();
