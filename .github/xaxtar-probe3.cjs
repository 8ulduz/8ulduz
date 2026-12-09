const UA = "Mozilla/5.0 (compatible; 8ulduz-bot)";
const get = async (u, h = {}) => { try { const r = await fetch(u, { headers: { "user-agent": UA, accept: "application/json", ...h }, signal: AbortSignal.timeout(20000) }); const t = await r.text(); return { s: r.status, t }; } catch (e) { return { s: 0, t: String(e.message) }; } };
(async () => {
  for (const h of ["gazetory", "tomek525", "oocbrazill", "birazmedellin"]) {
    let cur = "";
    for (let p = 0; p < 6; p++) {
      const u = `https://api.fxtwitter.com/2/profile/${h}/statuses?count=100${cur ? `&cursor=${encodeURIComponent(cur)}` : ""}`;
      let r, j = null;
      for (let k = 0; k < 3; k++) { r = await get(u); try { j = JSON.parse(r.t); } catch { j = null; } if (Array.isArray(j?.results) && j.results.length) break; await new Promise(x => setTimeout(x, 1500)); }
      const res = j?.results || [];
      const ts = res.map(x => x.created_timestamp).filter(Boolean);
      console.log(h, "page", p, "http", r.s, "n", res.length, "cursorKeys", JSON.stringify(j?.cursor || null).slice(0, 120), "keys", Object.keys(j || {}).join(","), "ts", Math.min(...ts) || "", Math.max(...ts) || "", res.length ? "" : r.t.slice(0, 150));
      cur = j?.cursor?.bottom || "";
      if (!cur) break;
      await new Promise(x => setTimeout(x, 800));
    }
  }
  const urls = [
    "https://api.fxtwitter.com/2/search?q=from%3Agazetory&count=20",
    "https://api.fxtwitter.com/2/profile/gazetory/statuses?count=20",
    "https://api.fxtwitter.com/2/profile/gazetory/statuses?with_replies=false&count=100",
    "https://api.fxtwitter.com/2/profile/gazetory/statuses/media",
    "https://api.vxtwitter.com/gazetory/status/2130210785561600008",
    "https://api.fxtwitter.com/gazetory/status/2130210785561600008",
    "https://cdn.syndication.twimg.com/tweet-result?id=2130210785561600008&token=x",
    "https://syndication.twitter.com/srv/timeline-profile/screen-name/gazetory",
    "https://nitter.net/gazetory/rss",
    "https://xcancel.com/gazetory/rss",
    "https://nitter.poast.org/gazetory/rss",
    "https://nitter.privacyredirect.com/gazetory/rss",
    "https://r.jina.ai/https://x.com/gazetory",
    "https://api.x.com/2/users/by/username/gazetory",
  ];
  for (const u of urls) { const r = await get(u); console.log("URL", u, r.s, r.t.replace(/\s+/g, " ").slice(0, 200)); }
})();
