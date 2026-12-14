"use strict";
// Köhnə sistemi dayandırmaq və ya geri qaytarmaq. Paylaşım yalnız bu çağırış alınandan sonra açılır.
const { gizle } = require("./log.cjs");
const REPO = "8ulduz/8ulduz";
const FAYL = ".github/video-v2-rejim";

function basliq(token) {
  return { authorization: `Bearer ${token}`, accept: "application/vnd.github+json", "content-type": "application/json", "user-agent": "8ulduz-video-v2" };
}
async function oxuJSON(r) { return r.json().catch(() => ({})); }

async function deyisen(f, token, repo, deyer) {
  const url = `https://api.github.com/repos/${repo}/actions/variables/VIDEO_V2_CANLI`;
  const patch = await f(url, { method: "PATCH", headers: basliq(token), body: JSON.stringify({ value: deyer }) });
  if (patch.status === 204 || patch.ok) return { ok: true, status: patch.status };
  if (patch.status === 404 && deyer === "1") {
    const post = await f(`https://api.github.com/repos/${repo}/actions/variables`, { method: "POST", headers: basliq(token), body: JSON.stringify({ name: "VIDEO_V2_CANLI", value: "1" }) });
    return { ok: post.status === 201 || post.ok, status: post.status };
  }
  return { ok: false, status: patch.status };
}

async function faylYaz(f, token, repo, metn) {
  const url = `https://api.github.com/repos/${repo}/contents/${FAYL}`;
  for (let cehd = 0; cehd < 3; cehd++) {
    const varOlan = await f(`${url}?ref=main`, { headers: basliq(token) });
    const evvel = varOlan.ok ? await oxuJSON(varOlan) : {};
    const body = { message: metn === "canli" ? "Video v2 canlıdır" : "Video v2 quru rejimə qayıtdı", content: Buffer.from(metn + "\n").toString("base64"), branch: "main" };
    if (evvel.sha) body.sha = evvel.sha;
    const put = await f(url, { method: "PUT", headers: basliq(token), body: JSON.stringify(body) });
    const ok = put.status === 200 || put.status === 201;
    if (ok || put.status !== 409 || cehd === 2) return { ok, status: put.status };
  }
  return { ok: false, status: 409 };
}

const KOHNE_ISLER = ["sosial-video.yml", "video-yeniden.yml"];
async function kohneIsiLegv(f, token, repo) {
  let say = 0;
  for (const ad of KOHNE_ISLER) {
    const siyah = await f(`https://api.github.com/repos/${repo}/actions/workflows/${ad}/runs?status=in_progress&per_page=10`, { headers: basliq(token) });
    if (siyah.status === 404) continue;
    if (!siyah.ok) return { ok: false, status: siyah.status, say };
    const j = await oxuJSON(siyah);
    for (const w of Array.isArray(j.workflow_runs) ? j.workflow_runs : []) {
      const c = await f(`https://api.github.com/repos/${repo}/actions/runs/${w.id}/cancel`, { method: "POST", headers: basliq(token) });
      if (!(c.status === 202 || c.ok)) return { ok: false, status: c.status, say };
      say++;
    }
  }
  return { ok: true, say };
}

async function yaz(rejim, { env = process.env, fetch: f = globalThis.fetch, log = () => {} } = {}) {
  const token = String(env.VIDEO_V2_GH_TOKEN || env.GITHUB_TOKEN || "").trim();
  const repo = env.VIDEO_V2_REPO || REPO;
  const metn = rejim === "canli" ? "canli" : "quru";
  const deyer = metn === "canli" ? "1" : "0";
  if (!token) return { ok: false, sebeb: "GitHub açarı yoxdur" };
  let dey = { ok: false, status: 0 }, fayl = { ok: false, status: 0 }, legv = { ok: false, status: 0 };
  try {
    dey = await deyisen(f, token, repo, deyer);
    fayl = await faylYaz(f, token, repo, metn);
    if (metn === "canli") legv = await kohneIsiLegv(f, token, repo);
    else legv = { ok: true, say: 0 };
  } catch (e) {
    return { ok: false, sebeb: gizle(e.message || e, env).slice(0, 180) };
  }
  const ok = (dey.ok || fayl.ok) && (metn !== "canli" || legv.ok);
  const sebeb = ok ? "" : `keçid alınmadı (dəyişən ${dey.status}, fayl ${fayl.status}, köhnə iş ${legv.status || legv.say})`;
  if (log) log(`v2 kecid: ${ok ? metn : sebeb}`);
  return { ok, sebeb, deyisen: dey.status, fayl: fayl.status };
}
module.exports = { yaz, deyisen, faylYaz, kohneIsiLegv };
