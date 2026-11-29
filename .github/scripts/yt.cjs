// Birdəfəlik: YouTube status sahələri oxunurmu (yalnız oxuyur).
"use strict";
const Y = require("./youtube.cjs");
(async () => {
  const t = await Y.token(fetch, process.env);
  console.log(`::add-mask::${t.access}`);
  console.log("icazələr:", t.scope.replace(/https:\/\/www\.googleapis\.com\/auth\//g, ""));
  const ids = ["UwHFK_R8DEE", "ma18OUeYrks", "AAAAAAAAAAA"].join(",");
  const r = await fetch(`https://www.googleapis.com/youtube/v3/videos?part=status,contentDetails,snippet&id=${ids}`, { headers: { authorization: `Bearer ${t.access}` } });
  const j = await r.json();
  console.log("HTTP", r.status, "items", (j.items || []).length, j.error ? JSON.stringify(j.error).slice(0, 200) : "");
  for (const v of j.items || []) console.log(v.id, JSON.stringify(v.status), "regionRestriction:", JSON.stringify(v.contentDetails?.regionRestriction || null), "licensedContent:", v.contentDetails?.licensedContent);
})().catch(e => { console.error(String(e?.message || e).slice(0, 300)); process.exit(1); });
