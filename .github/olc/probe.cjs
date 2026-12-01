// MÜVƏQQƏTİ (claude/qadaga-olc; birləşmir): Gemini Decision API şəkil qəbul edirmi — İzmir klipinin kadrları ilə bir neçə giriş forması.
"use strict";
const fs = require("fs"), path = require("path"), { execFileSync } = require("child_process");
const key = process.env.GEMINI_API_KEY, repo = process.env.GITHUB_REPOSITORY, tok = process.env.GH_TOKEN;
const DECISION = "https://generativelanguage.googleapis.com/v1beta/decisions";
const Q = {
  usaq: { type: "noul", instructions: "Does this image show a child or minor (under 18) being hit, abused, restrained, exploited, or in a humiliating or dangerous situation?" },
  cilpaq: { type: "noul", instructions: "Does this image show nudity (full or partial), a person in underwear, sexual activity, or an intimate scene?" },
};
const api = async p => (await fetch(`https://api.github.com/repos/${repo}/${p}`, { headers: { authorization: `Bearer ${tok}` } })).json();
const sor = async (input) => {
  const r = await fetch(DECISION, { method: "POST", headers: { "x-goog-api-key": key, "content-type": "application/json" }, body: JSON.stringify({ model: "gemini-decision-1", input, questions: Q }) });
  const t = await r.text(); return `${r.status} ${t.slice(0, 400).replace(/\s+/g, " ")}`;
};
(async () => {
  const d = "/tmp/q"; fs.mkdirSync(d, { recursive: true });
  const a = (await api("actions/runs/46454436500/artifacts")).artifacts?.find(x => x.name === "video-xeber");
  let src = null;
  if (a && !a.expired) { execFileSync("curl", ["-sfL", "-H", `authorization: Bearer ${tok}`, a.archive_download_url, "-o", `${d}/a.zip`]); execFileSync("unzip", ["-o", "-q", `${d}/a.zip`, "-d", d]); console.log("artefakt:", fs.readdirSync(d).join(" ")); }
  const jpgs = fs.readdirSync(d).filter(f => /^kadr-\d+\.png$/.test(f)).sort().slice(0, 3).map(f => {
    const o = `${d}/${f}.jpg`; execFileSync("ffmpeg", ["-v", "error", "-y", "-i", `${d}/${f}`, "-vf", "scale=512:-2", "-q:v", "5", o]); return fs.readFileSync(o).toString("base64"); });
  console.log("kadr:", jpgs.length);
  const b = jpgs[1] || jpgs[0];
  const formalar = {
    "image{mime_type,data}": [{ type: "image", image: { mime_type: "image/jpeg", data: b } }],
    "image mime_type,data": [{ type: "image", mime_type: "image/jpeg", data: b }],
    "inline_data": [{ type: "image", inline_data: { mime_type: "image/jpeg", data: b } }],
    "image_bytes": [{ type: "image", image_bytes: b, mime_type: "image/jpeg" }],
    "text+image": [{ type: "text", text: "Frame from a news video." }, { type: "image", mime_type: "image/jpeg", data: b }],
  };
  for (const [ad, input] of Object.entries(formalar)) console.log("FORMA", ad, "→", await sor(input));
  console.log("FORMA mətn →", await sor([{ type: "text", text: "Headline: In Izmir, violence against autistic children was caught on camera." }]));
})();
