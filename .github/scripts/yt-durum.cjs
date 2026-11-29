// Birdəfəlik (2026-11-29; birləşmir): YouTube kanalının statusu — yalnız GET (channels.list status). Heç nə yükləmir, dəyişmir.
"use strict";
(async () => {
  const e = process.env;
  const r = await fetch("https://oauth2.googleapis.com/token", { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: e.YOUTUBE_CLIENT_ID, client_secret: e.YOUTUBE_CLIENT_SECRET, refresh_token: e.YOUTUBE_REFRESH_TOKEN, grant_type: "refresh_token" }).toString() });
  const j = await r.json(); if (!j.access_token) { console.log("token alınmadı:", j.error); return; }
  const g = await (await fetch("https://www.googleapis.com/youtube/v3/channels?part=status,snippet,statistics&mine=true", { headers: { authorization: `Bearer ${j.access_token}` } })).json();
  const c = g.items?.[0];
  console.log(JSON.stringify({ ad: c?.snippet?.title, status: c?.status, videoSay: c?.statistics?.videoCount, xeta: g.error?.message }, null, 1));
})();
