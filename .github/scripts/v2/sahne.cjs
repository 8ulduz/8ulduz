"use strict";
// Filmin axtarışı ayrıca prosesdədir. Xəbər və sahibin növbəsi bu işi gözləmir.
const fs = require("node:fs"), path = require("node:path");
const Q = require("./qayda.cjs");
const fayl = dir => path.join(dir, "sahne", require("../video-menbe.cjs").FAYL);
let is = null, hazir = null;
function namized(state, now, dir, env, log) {
  if (env.KINO_VIDEO !== "1" || Q.kinoYeri(state, now) || !require("./ritm.cjs").plan(state,now,env).tesdiqYer) return null;
  const { min } = Q.baku(now);
  if (min < 9*60 || min >= 23*60) return null;
  if (hazir && fs.existsSync(fayl(dir))) {
    return hazir;
  }
  if (is || now < state.kinoSonra) return null;
  state.kinoSonra = now + 30*60e3;
  is = require("node:child_process").fork(__filename, [dir], {
    env: Object.fromEntries(Object.entries(env).filter(([n]) => !/TOKEN|SECRET|PASSWORD|^GH_|^FB_|^IG_|^TIKTOK_|^YOUTUBE_/.test(n))), execArgv: [], timeout: 320000, stdio: ["ignore","ignore","ignore","ipc"]
  });
  is.on("message", x => { if (x?.film && x._kataloq) hazir = x; });
  is.on("error", () => log("v2 kino: səhnə axtarışı alınmadı"));
  is.on("exit", code => { is = null; log("v2 kino: " + (hazir ? "səhnə hazırdır" : "növbəti cəhd gözlənilir " + code)); });
  return null;
}
function goturuldu(x) { if (hazir && x._kataloq === hazir._kataloq) hazir = null; }
function gotur(x, dir, dest) {
  const src = fayl(dir);
  if (!x._kataloq || !fs.existsSync(src) || require("./qaralama.cjs").iz(src) !== x._kataloq) return { ok:false, sebeb:"səhnə dəyişib" };
  fs.copyFileSync(src, dest);
  return {ok:true};
}
async function hazirla(dir) {
  const K = require("../video-kino.cjs"), app = require("../topics.cjs").loadApp(process.cwd());
  const stateFile = path.join(".video-v2", "sahne.json");
  const state = fs.existsSync(stateFile) ? JSON.parse(fs.readFileSync(stateFile, "utf8")) : {};
  try {
    const x = await K.hazirla({ state, dir:path.join(dir,"sahne"), policy: a => app.xariciPozur(a), log: () => {} });
    if (!x?.film?.ad || !x.esli || !x.orijinal_ses || !x.menbeVideo || !K.SAYT[x.esli.sayt]) return;
    process.send({ id:x.id, kino:true, film:x.film.ad, nov:"kino", m:"kino", source:x.source,
      title:x.title, text:x.text, link:x.sourceUrl, sourceUrl:x.sourceUrl, publishedAt:x.publishedAt,
      _kataloq:require("./qaralama.cjs").iz(fayl(dir)) });
  } finally {
    fs.mkdirSync(".video-v2",{recursive:true});
    fs.writeFileSync(stateFile + ".tmp", JSON.stringify(state));
    fs.renameSync(stateFile + ".tmp", stateFile);
  }
}
if (require.main === module) hazirla(process.argv[2]).catch(() => { process.exitCode=1; });
module.exports = { namized, gotur, goturuldu };
