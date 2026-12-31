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

function vaxt() { return AbortSignal.timeout(8000); }
// GitHub bir budaqdakı fərqli faylları da eyni ref üzərindən yeniləyir.
// Yalnız PUT sorğularını sıralayırıq. Oxu, hazırlıq və təkrar yoxlamalar
// növbədən kənardır. Başqa proseslə yarışda SHA yoxlaması qüvvədə qalır.
const yazilar = new Map();
function budaqYaz(repo, emel) {
  const once = yazilar.get(repo) || Promise.resolve();
  const is = once.then(emel);
  const son = is.then(bitdi, bitdi);
  yazilar.set(repo, son);
  function bitdi() { if (yazilar.get(repo) === son) yazilar.delete(repo); }
  return is;
}
async function faylPut(f, token, repo, yol, metn, branch, mesaj) {
  const url = `https://api.github.com/repos/${repo}/contents/${yol}`;
  let son = { ok: false, status: 0, sebeb: "" };
  for (let cehd = 0; cehd < 3; cehd++) {
    const varOlan = await f(`${url}?ref=${encodeURIComponent(branch)}`, { headers: basliq(token), signal: vaxt() });
    const evvel = varOlan.ok ? await oxuJSON(varOlan) : {};
    const body = { message: mesaj, content: Buffer.from(metn).toString("base64"), branch };
    if (evvel.sha) body.sha = evvel.sha;
    const yaz = () => f(url, { method: "PUT", headers: basliq(token), body: JSON.stringify(body), signal: vaxt() });
    const put = await (branch === "video-v2-durum" ? budaqYaz(repo,yaz) : yaz());
    const j = await oxuJSON(put);
    son = { ok: put.status === 200 || put.status === 201, status: put.status, sebeb: String(j.message || "").slice(0, 140) };
    if (son.ok || put.status !== 409) return son;
  }
  return son;
}
async function budaqHazir(f, token, repo) {
  const headers = basliq(token);
  const varRef = await f(`https://api.github.com/repos/${repo}/git/ref/heads/video-v2-durum`, { headers, signal: vaxt() });
  if (varRef.ok) return true;
  const main = await f(`https://api.github.com/repos/${repo}/git/ref/heads/main`, { headers, signal: vaxt() });
  const sha = main.ok ? (await oxuJSON(main))?.object?.sha : "";
  if (!sha) return false;
  const post = await f(`https://api.github.com/repos/${repo}/git/refs`, { method: "POST", headers, body: JSON.stringify({ ref: "refs/heads/video-v2-durum", sha }), signal: vaxt() });
  return post.status === 201 || post.ok === true;
}
// Eyni budağa paralel jurnal və rezerv yazıları bir-birinin commit-ini pozmasın.
let sira = Promise.resolve();
function metnYaz(...args) {
  const novbeti = sira.then(() => metnYazBir(...args));
  sira = novbeti.catch(() => {});
  return novbeti;
}
async function metnYazBir(f, token, repo, yol, metn, mesaj, opt = {}) {
  if (!opt.yalnizBudaq) {
    const main = await faylPut(f, token, repo, yol, metn, "main", mesaj);
    if (main.ok) return main;
    if (!(await budaqHazir(f, token, repo))) return main;
  } else if (!(await budaqHazir(f, token, repo))) return { ok: false, status: 0, sebeb: "budaq açılmadı" };
  const budaq = await faylPut(f, token, repo, yol, metn, "video-v2-durum", mesaj);
  return budaq.ok ? budaq : { ...budaq, sebeb: budaq.sebeb || "budaq yazılmadı" };
}
async function faylYaz(f, token, repo, metn) {
  const mesaj = metn === "canli" ? "Video v2 canlıdır" : "Video v2 quru rejimə qayıtdı";
  return metnYaz(f, token, repo, FAYL, metn.endsWith("\n") ? metn : metn + "\n", mesaj);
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
module.exports = { yaz, deyisen, faylYaz, metnYaz, budaqYaz, kohneIsiLegv };
