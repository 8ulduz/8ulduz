#!/usr/bin/env node
// IndexNow (2026-11-06): yeni xeber/<id>/ səhifələrini Bing və Yandex-ə dərhal bildirir (Google IndexNow-u qəbul etmir, ona sitemap.xml).
// Sosial iş axınında (social.yml) ayrıca addımdır: xəbər axınına və saytın yükünə toxunmur. Açar kökdəki <açar>.txt faylıdır (gizli deyil,
// protokol belə tələb edir). Bildirilənlər .social/indexnow.json-dadır (actions/cache), 31 gün saxlanır. Səhifə hələ yayımlanmayıbsa
// (Pages gecikməsi) növbəti dövrəyə qalır.
const fs = require("fs"), path = require("path");

const SITE = "https://8ulduz.az/";
const KEEP_S = 31 * 86400;
const MAX = 200;
const CHECK_MS = 120e3; // canlı yoxlamaların ümumi vaxtı: sayt ləng olanda addım social.yml-in 7 dəqiqəsini yemir, qalanı növbəti dövrəyə qalır
const RESEND_S = 6 * 3600; // günlük arxiv və ya oyun səhifəsi dəyişibsə ən tez bu qədər sonra yenidən bildirilir

function keyOf(dir) {
  const f = fs.readdirSync(dir).find(n => /^[0-9a-f]{32}\.txt$/.test(n) && fs.readFileSync(path.join(dir, n), "utf8").trim() === n.slice(0, 32));
  return f ? f.slice(0, 32) : "";
}

// Hələ bildirilməmiş, 31 gündən gənc xəbər səhifələri, ən yenisi birinci.
const STAMP = /<meta name="dcterms\.modified" content="([^"]*)"/;
function pending(index, sent, now) {
  return Object.entries(index || {})
    .filter(([id, row]) => /^[0-9a-f]{16}$/.test(id) && Array.isArray(row) && now / 1000 - row[0] < KEEP_S && !sent[id])
    .sort((a, b) => b[1][0] - a[1][0]).map(([id]) => id);
}

// Xəbərdən başqa səhifələr (2026-11-13): namaz, hava, məzənnə (updater.write_subpages), rayon və idman mövzu səhifələri, bölmələr, icmal.
// Mənbə saytın öz sitemap fayllarıdır: orada olmayan ünvan bildirilmir. Hər ünvan 31 gündə bir dəfə gedir (ayın namaz təqvimi dəyişir).
function sitemapPages(...xmls) {
  const out = new Set();
  for (const xml of xmls) for (const m of String(xml || "").matchAll(/<loc>([^<]+)<\/loc>/g)) {
    const rel = m[1].startsWith(SITE) ? m[1].slice(SITE.length) : "";
    // xeber/<id>/ öz siyahısındandır (index); xeber/gun/ günlük arxivi (updater.write_story_archive) isə sitemap-dəndir.
    if (/^[a-z0-9-]+(?:\/[a-z0-9-]+)*\/$/.test(rel) && (!rel.startsWith("xeber/") || rel.startsWith("xeber/gun/"))) out.add(rel);
  }
  return [...out];
}

// Günlük arxivin (xeber/gun/) sitemap.xml-dəki lastmod-u {yol: saniyə}: lastmod səhifənin dəyişdiyi vaxtdır (updater._write_stamped).
// Bugünkü gün ilk dəfə gecə yarısı, demək olar boş bildirilir; böyüdükcə (və gec qoşulan xəbərlə dünənki) yenidən bildirilir.
// Oyun səhifəsi (idman/oyun/, komanda-sehife.cjs) də belədir: oyundan əvvəl hesabsız bildirilir, nəticə yazılanda yenidən.
function archiveChanges(xml) {
  const out = {};
  for (const m of String(xml || "").matchAll(/<loc>([^<]+)<\/loc><lastmod>([^<]+)<\/lastmod>/g)) {
    const rel = m[1].startsWith(SITE) ? m[1].slice(SITE.length) : "", t = Date.parse(m[2]);
    if (/^(?:xeber\/gun\/(?:\d{4}-\d{2}-\d{2}\/)?|idman\/oyun\/[a-z0-9-]+\/[a-z0-9-]+\/)$/.test(rel) && Number.isFinite(t)) out[rel] = Math.floor(t / 1000);
  }
  return out;
}

async function run({ index, state, key, pages = [], changed = {}, now = Date.now(), clock = Date.now, fetch: f = globalThis.fetch, log = console.log }) {
  let sent = state.sent = Object.fromEntries(Object.entries(state.sent || {}).filter(([, t]) => now / 1000 - t < KEEP_S));
  if (!key) { log("indexnow: açar faylı yoxdur"); return []; }
  if (state.key !== key) {
    sent = state.sent = {};
    state.key = key;
  }
  // Arxiv səhifəsinin son bildirilən lastmod-u. Göndərmə vaxtı ilə müqayisə olunmur: göndərişdən bir az əvvəl yazılıb main-ə ondan sonra
  // çatan versiyanın lastmod-u göndərmə vaxtından köhnədir və heç vaxt bildirilməzdi (B təftişi, 2026-12-25). Bildirilişi silinən
  // səhifənin (31 gün, açar dəyişəndə hamısı) qeydi də silinir.
  const mod = state.mod = Object.fromEntries(Object.entries(state.mod || {}).filter(([p]) => sent["p:" + p]));
  const candidates = pending(index, sent, now).slice(0, MAX);
  // Xəbərlər birinci; qalan yer digər səhifələrə (ilk dəfə bir neçə dövrəyə yayılır).
  const due = p => !sent["p:" + p] || (changed[p] > (mod[p] ?? sent["p:" + p]) && now / 1000 - sent["p:" + p] >= RESEND_S);
  const extra = pages.filter(due).slice(0, Math.max(0, MAX - candidates.length));
  if (!candidates.length && !extra.length) { log("indexnow: yeni səhifə yoxdur"); return []; }
  // Pages açar faylını yayımlamamış göndəriş başlamasın: xəbər səhifələri əvvəlcədən açıq ola bilər.
  const keyLocation = `${SITE}${key}.txt`;
  const proof = await f(keyLocation, { method: "GET", signal: AbortSignal.timeout(10000) });
  if (proof.status !== 200 || (await proof.text()).trim() !== key) {
    log("indexnow: açar faylı hələ yayımlanmayıb və ya uyğun gəlmir");
    return [];
  }
  const ids = [], until = clock() + CHECK_MS;
  for (const id of candidates) {
    if (clock() > until) break;
    const ok = await f(`${SITE}xeber/${id}/`, { method: "HEAD", signal: AbortSignal.timeout(10000) }).then(r => r.status === 200, () => false);
    if (ok) ids.push(id);
  }
  const live = [];
  for (const p of extra) {
    if (clock() > until) break;
    // Dəyişən səhifə: Pages hələ köhnə versiyanı verirsə (dcterms.modified lastmod-dan köhnədir) növbəti dövrəyə qalır.
    const ok = await f(`${SITE}${p}`, { method: changed[p] ? "GET" : "HEAD", signal: AbortSignal.timeout(10000) })
      .then(async r => r.status === 200 && (!changed[p] || !(Date.parse(STAMP.exec(await r.text())?.[1]) / 1000 < changed[p])), () => false);
    if (ok) live.push(p);
  }
  if (!ids.length && !live.length) { log("indexnow: yeni səhifə yoxdur"); return []; }
  const r = await f("https://api.indexnow.org/indexnow", { method: "POST", headers: { "content-type": "application/json; charset=utf-8" },
    body: JSON.stringify({ host: "8ulduz.az", key, keyLocation, urlList: [...ids.map(id => `${SITE}xeber/${id}/`), ...live.map(p => SITE + p)] }),
    signal: AbortSignal.timeout(20000) });
  if (!(r.status === 200 || r.status === 202)) {
    let code = "";
    try {
      const error = await r.json();
      code = [error.errorCode, error.code].find(v => typeof v === "string" && /^[A-Za-z][A-Za-z0-9_-]{0,79}$/.test(v)) || "";
    } catch {}
    throw new Error(`indexnow: HTTP ${r.status}${code ? ` (${code})` : ""}`);
  }
  for (const id of ids) sent[id] = Math.floor(now / 1000);
  for (const p of live) {
    sent["p:" + p] = Math.floor(now / 1000);
    if (changed[p]) mod[p] = changed[p];
  }
  log(`indexnow: ${ids.length + live.length} səhifə bildirildi${live.length ? ` (${live.length} xidmət/mövzu səhifəsi)` : ""}`);
  return ids;
}

async function main() {
  const stateFile = ".social/indexnow.json";
  let state = {};
  try { state = JSON.parse(fs.readFileSync(stateFile, "utf8")) || {}; } catch {}
  let index = {};
  try { index = JSON.parse(fs.readFileSync("xeber/index.json", "utf8")); } catch {}
  const read = f => { try { return fs.readFileSync(f, "utf8"); } catch { return ""; } };
  const map = read("sitemap.xml"), sport = read("sitemap-idman.xml"); // komanda, oyun və liqa səhifələri sonda: 200-lük yer əvvəl qalanlarındır
  await run({ index, state, key: keyOf("."), pages: sitemapPages(map, read("sitemap-movzu.xml"), sport), changed: { ...archiveChanges(map), ...archiveChanges(sport) } });
  fs.mkdirSync(path.dirname(stateFile), { recursive: true });
  fs.writeFileSync(stateFile, JSON.stringify(state));
}

module.exports = { pending, run, keyOf, sitemapPages, archiveChanges, main };
if (require.main === module) main().catch(e => { console.error(String(e?.message || e)); process.exitCode = 1; });
