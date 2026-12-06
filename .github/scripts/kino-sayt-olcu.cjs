// Müvəqqəti ölçü (kino mənbəyi, koordinator 2026-12-06): film saytlarının faylı GitHub Actions-dan açıq gəlirmi.
// Giriş: .github/kino-sayt-olcu.json — [{ sayt, ad, sehife?, url?, iframe? }]. Hər sətir üçün:
//   1) url yoxdursa səhifə (və lazım olsa iframe) oxunur, HTML-də ilk .mp4/.m3u8 ünvanı götürülür (heç nə sındırılmır: imza/token hesablanmır);
//   2) ffmpeg ilk 30 saniyəni yükləyir (-t 30, Referer səhifədir), ffprobe hündürlüyü və müddəti verir, 5-ci saniyədən kadr çıxarılır.
// Nəticə: kino-olcu/olcu.json + kadr/*.jpg (artefakt). Heç nə paylaşmır, repoya yazmır.
"use strict";
const fs = require("fs"), path = require("path"), { execFileSync } = require("child_process");
const UA = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36";
const OUT = path.resolve(process.argv[3] || "kino-olcu");
const list = JSON.parse(fs.readFileSync(process.argv[2], "utf8"));
fs.mkdirSync(path.join(OUT, "kadr"), { recursive: true });
const unesc = s => s.replace(/\\\//g, "/").replace(/\\u0026/g, "&").replace(/&amp;/g, "&");
async function get(u, ref) {
  const r = await fetch(u, { headers: { "user-agent": UA, ...(ref ? { referer: ref } : {}) }, redirect: "follow", signal: AbortSignal.timeout(30000) });
  const kuki = (r.headers.getSetCookie?.() || []).map(c => c.split(";")[0]).join("; ");
  return { status: r.status, url: r.url, text: await r.text(), cf: r.headers.get("server") === "cloudflare" && r.status === 403, kuki };
}
function media(html, base) {
  let h = html.replace(/&quot;/g, '"');
  for (let k = 0; k < 3; k++) h = unesc(h.replace(/\\\\/g, "\\"));
  const m = h.match(/https?:[^"'\s<>()\\]+?\.(?:m3u8|mp4|mpg)(?:\?[^"'\s<>()\\]*)?/i)
    || h.match(/["'](\/[^"'\s<>\\]+?\.(?:m3u8|mp4|mpg)(?:\?[^"'\s<>\\]*)?)["']/i);
  if (!m) return "";
  return m[1] ? new URL(m[1], base).href : m[0];
}
function iframes(html, base) {
  return [...html.matchAll(/<iframe[^>]+src=["']([^"']+)["']/gi)].map(m => { try { return new URL(unesc(m[1]), base).href; } catch { return ""; } }).filter(Boolean);
}
(async () => {
  const res = [];
  for (const [i, x] of list.entries()) {
    const r = { sayt: x.sayt, ad: x.ad, sehife: x.sehife || "", url: x.url || "", qeyd: [] };
    try {
      let ref = x.sehife || "", kuki = "";
      if (!r.url && x.sehife) {
        const p = await get(x.sehife);
        r.sehife_status = p.status; kuki = p.kuki;
        if (p.cf) r.qeyd.push("cloudflare 403");
        r.url = media(p.text, p.url);
        const fr = iframes(p.text, p.url);
        r.iframe = fr.slice(0, 3);
        if (!r.url) for (const f of (x.iframe ? [x.iframe] : fr).filter(f => !/youtube|instagram|facebook|google/i.test(f)).slice(0, 2)) {
          const q = await get(f, p.url);
          r.qeyd.push(`iframe ${new URL(f).host} ${q.status}`);
          const u = media(q.text, q.url);
          if (u) { r.url = u; ref = f; kuki = q.kuki || kuki; break; }
        }
      }
      if (!r.url) { r.netice = "fayl tapılmadı"; res.push(r); continue; }
      r.tip = /\.m3u8/i.test(r.url) ? "HLS" : /\.mpg/i.test(r.url) ? "mpg" : "mp4";
      const f = path.join(OUT, `s${i}.mkv`), t0 = Date.now();
      const hdr = `User-Agent: ${UA}\r\n${ref ? `Referer: ${ref}\r\n` : ""}${kuki ? `Cookie: ${kuki}\r\n` : ""}`;
      execFileSync("ffmpeg", ["-hide_banner", "-loglevel", "error", "-y", "-headers", hdr, "-rw_timeout", "30000000", "-i", r.url, "-t", "30", "-c", "copy", f], { timeout: 150000 });
      r.yukleme_s = +((Date.now() - t0) / 1000).toFixed(1);
      const pr = JSON.parse(execFileSync("ffprobe", ["-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height:format=duration,size", "-of", "json", f]).toString());
      Object.assign(r, { en: pr.streams?.[0]?.width, hundurluk: pr.streams?.[0]?.height, muddet: +(+pr.format?.duration || 0).toFixed(1), bayt: +pr.format?.size || 0 });
      for (const s of [3, 15, 27]) try { execFileSync("ffmpeg", ["-hide_banner", "-loglevel", "error", "-y", "-ss", String(s), "-i", f, "-frames:v", "1", "-vf", "scale=480:-2", path.join(OUT, "kadr", `s${i}-${s}.jpg`)]); } catch {}
      fs.rmSync(f, { force: true });
      r.netice = r.muddet >= 25 ? "yükləndi" : "qısa";
    } catch (e) { r.netice = "xəta"; r.qeyd.push(String(e?.stderr || e?.message || e).replace(/\s+/g, " ").slice(0, 240)); }
    console.log(JSON.stringify(r));
    res.push(r);
  }
  fs.writeFileSync(path.join(OUT, "olcu.json"), JSON.stringify(res, null, 1));
  const md = ["| sayt | film | tip | nəticə | hündürlük | yükləmə s | qeyd |", "|---|---|---|---|---|---|---|",
    ...res.map(r => `| ${r.sayt} | ${r.ad} | ${r.tip || "-"} | ${r.netice} | ${r.hundurluk || "-"} | ${r.yukleme_s ?? "-"} | ${r.qeyd.join("; ").slice(0, 120)} |`)];
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, md.join("\n") + "\n");
})();
