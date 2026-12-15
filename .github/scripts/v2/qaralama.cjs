"use strict";
// Eyni hesabın bütün göndərişləri eyni şifrəli token zəncirini və publish_id jurnalını işlədir.
const V = require("../veziyyet.cjs"), TT = require("../tiktok.cjs");
const Q = require("./qayda.cjs");
const fs = require("node:fs"), crypto = require("node:crypto");
const iz = file => crypto.createHash("sha256").update(fs.readFileSync(file)).digest("hex");

async function anbar(env, f) {
  const token = env.GITHUB_TOKEN || env.VIDEO_V2_GH_TOKEN;
  const key = env.TIKTOK_CLIENT_SECRET;
  if (!token || !key) throw Error("TikTok bağlantısı natamamdır");
  const url = "https://api.github.com/repos/8ulduz/8ulduz/contents/tiktok.json";
  const headers = { authorization: "Bearer " + token, "user-agent": "8ulduz-video-v2", "content-type": "application/json" };
  const r = await f(url + "?ref=tiktok-veziyyet", { headers, signal: AbortSignal.timeout(12000) });
  if (!r.ok) throw Error("TikTok vəziyyəti oxunmadı");
  let { content, sha } = await r.json();
  const old = V.ac(JSON.parse(Buffer.from(content, "base64").toString()), key, "tiktok");
  if (typeof sha !== "string" || !sha || !old?.state) throw Error("TikTok vəziyyəti açılmadı");
  const state = old.state;
  let last = JSON.stringify(state);
  async function save() {
    const next = JSON.stringify(state);
    if (last === next) return;
    if (!V.tesdiq("tiktok", state, JSON.parse(last)).ok || !state.auth) throw Error("TikTok vəziyyəti qorundu");
    const content = Buffer.from(JSON.stringify(V.paket(state, key, "tiktok"))).toString("base64");
    const w = await f(url, { method: "PUT", headers, signal: AbortSignal.timeout(15000),
      body: JSON.stringify({ message: "TikTok qaralama vəziyyəti", branch: "tiktok-veziyyet", sha, content }) });
    const updated = w.ok && (await w.json()).content?.sha;
    if (!updated) throw Error("TikTok vəziyyəti yazılmadı");
    sha = updated;
    last = next;
  }
  return { state, save };
}
async function tiktok(file, x, { env, fetch: f, log, tesdiq, now = Date.now() }) {
  if (env.TIKTOK === "0" || !env.TIKTOK_CLIENT_KEY || !env.TIKTOK_CLIENT_SECRET) return null;
  const razi = Boolean(tesdiq && tesdiq === iz(file));
  if (!razi && !Q.avtomatik(x)) return null;
  const meta = require("./paylas.cjs").metaOf(x);
  if (razi) meta.sahibBot = 1;
  const video = { meta, file };
  const v2Berpa = v => v === video && Q.berpa(x,env,false,now) && x._berpa.nets.includes("tiktok") &&
    require("./son-kadr.cjs").temiz(x,file);
  // Eyni ID ilə saxlanan qəbzi də yalnız əsl əmrin özünə qaytar.
  if ((x._berpa || meta.id.startsWith("berpa-")) && !v2Berpa(video)) return null;
  const { state, save } = await anbar(env, f);
  const opt = { ...env, TIKTOK_MODE: "inbox", VIDEO_SONRA: "0", GUNLUK_PLAN: "1", TIKTOK_POLLS: "3", TIKTOK_POLL_MS: "2000" };
  // Yalnız borunun verdiyi bu konkret montaj. Artefakt göndərişində adi paket yoxlaması qalır.
  await TT.run({ videos: [video], state, save, now, env: opt, fetch: f, log, v2Berpa,
    v2Icaze: v => v === video && (razi || Q.avtomatik(x)) });
  await save();
  const e = state.posted?.[meta.id];
  if (!e?.p || e.v !== "inbox" || !["SEND_TO_USER_INBOX", "PUBLISH_COMPLETE"].includes(e.s)) {
    log("v2 post: tiktok — qaralama hələ təsdiqlənməyib");
    return null;
  }
  log("v2 post: tiktok — qəbul edildi (" + e.s + ")");
  return { net: "tiktok", id: String(e.p), link: "" };
}
// Diaqnostika yalnız oxuyur. Token yeniləmir və göndəriş başlatmır.
async function yoxla(env, f) {
  if (!env.TIKTOK_CLIENT_KEY || env.TIKTOK === "0") throw Error();
  const { state } = await anbar(env, f);
  const auth = TT.unseal(state.auth, env.TIKTOK_CLIENT_SECRET);
  if (!auth?.access || !String(auth.scope).includes("video.upload")) throw Error();
  const son = Object.values(state.posted || {}).filter(e => e?.p && e.v === "inbox").sort((a,b) => b.t - a.t).slice(0, 5);
  console.log("TikTok video.upload OK, aktiv token: " + (auth.accessUntil > Date.now()/1000));
  for (const e of son) {
    const r = await f("https://open.tiktokapis.com/v2/post/publish/status/fetch/", {
      method:"POST", headers:{ authorization: "Bearer " + auth.access, "content-type":"application/json" },
      body: JSON.stringify({ publish_id:e.p }), signal:AbortSignal.timeout(12000)
    });
    const j = await r.json();
    if (!r.ok || !/^[A-Z_]+$/.test(j.data?.status || "")) throw Error();
    console.log("TikTok " + new Date(e.t*1000).toISOString() + " " + j.data.status);
  }
}
if (require.main === module) yoxla(process.env, globalThis.fetch).catch(() => {
  console.error("TikTok bağlantısı yoxlanmadı");
  process.exitCode = 1;
});
module.exports = { anbar, tiktok, iz };
