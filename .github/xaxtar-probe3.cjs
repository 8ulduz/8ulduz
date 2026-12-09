const UA = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36";
const get = async (u, h = {}) => { try { const r = await fetch(u, { headers: { "user-agent": UA, accept: "application/json", ...h }, signal: AbortSignal.timeout(25000) }); const t = await r.text(); return { s: r.status, t }; } catch (e) { return { s: 0, t: String(e.message) }; } };
const sl = ms => new Promise(x => setTimeout(x, ms));
(async () => {
  for (const h of ["oocbrazill", "birazmedellin", "gazetory"]) {
    const p0 = JSON.parse((await get(`https://api.fxtwitter.com/2/profile/${h}/statuses?count=100`)).t);
    const cur = p0.cursor.bottom;
    const variants = [["count100", `count=100&cursor=${encodeURIComponent(cur)}`], ["count20", `count=20&cursor=${encodeURIComponent(cur)}`], ["nocount", `cursor=${encodeURIComponent(cur)}`], ["count40", `count=40&cursor=${encodeURIComponent(cur)}`]];
    for (const [ad, q] of variants) {
      for (let k = 0; k < 3; k++) { const r = await get(`https://api.fxtwitter.com/2/profile/${h}/statuses?${q}`); let n = -1; try { n = JSON.parse(r.t).results.length; } catch {} console.log("VAR", h, ad, "try", k, r.s, n); if (n > 0) break; await sl(3000); }
    }
    // older host / different path
    const r2 = await get(`https://api.fxtwitter.com/2/profile/${h}/statuses?count=100&cursor=${encodeURIComponent(cur)}`, { "user-agent": "curl/8.5.0" });
    console.log("VAR", h, "curlUA", r2.s);
  }
  for (const u of [
    "https://html.duckduckgo.com/html/?q=" + encodeURIComponent('site:x.com/gazetory "Endonezya\'da bir yanardağın patlama anı"'),
    "https://www.bing.com/search?q=" + encodeURIComponent('site:x.com gazetory "Endonezya\'da bir yanardağın patlama anı"'),
    "https://www.google.com/search?q=" + encodeURIComponent('site:x.com gazetory Endonezya yanardağın patlama anı') + "&hl=tr",
    "https://r.jina.ai/https://x.com/gazetory",
    "https://cdn.syndication.twimg.com/tweet-result?id=2130210785561600008&token=a",
  ]) { const r = await get(u, { accept: "text/html,application/json" }); console.log("URL2", u.slice(0, 90), r.s, r.t.replace(/\s+/g, " ").slice(0, 700)); if (/status\/\d{15,}/.test(r.t)) console.log("  IDS", [...new Set(r.t.match(/status\/\d{15,}/g))].slice(0, 8).join(" ")); }
})();
