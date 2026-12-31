#!/usr/bin/env node
"use strict";
// Həmişə işləyən dövrə. Seçim 10 saniyədir (boru). Boş dövrədə 12 saniyədən bir yenidən baxır.
// Üç ardıcıl təzə quru dövrədən sonra canlı açılır. Canlı paylaşım alınmasa köhnə sistemə qayıdır.
const path = require("path");
const Q = require("./qayda.cjs");
const H = require("./hal.cjs");
const { boru } = require("./boru.cjs");
const K = require("./kecid.cjs");
const { setir, gizle } = require("./log.cjs");

const SERI = 3;
function yaxsiQuru(h) {
  return Boolean(h && h.quru && h.secimMs <= Q.SECIM_MS + 500 && (h.teze || h.ehtiyat));
}
function gozle(ms) { return new Promise(r => setTimeout(r, Math.max(0, ms))); }

// Siqnallar birləşir. Eyni jurnal üçün ikinci paralel dövrə açılmır.
function bildiris() {
  let hazir = false, bitir;
  return {
    oyat() { if (bitir) bitir(); else hazir = true; },
    gozle(ms) {
      if (hazir) { hazir = false; return Promise.resolve(); }
      return new Promise(resolve => {
        bitir = () => { clearTimeout(timer); bitir = null; resolve(); };
        const timer = setTimeout(bitir, ms);
      });
    },
  };
}

async function birDovr({ state, env, log, tgLent, oyat, boruFn = boru, kecid = K.yaz, dir, now, fetch: f } = {}) {
  const indi = now || Date.now();
  if (env.GITHUB_ACTIONS === "true") {
    const haz = await H.hazir(state, env, f || globalThis.fetch, indi);
    if (!haz.ok) { setir(log, "kilid", haz.sebeb, env); return { quru: false, secimMs: 0 }; }
  } else await H.uzaqAl(state, env, f || globalThis.fetch);
  // Köhnə cəhd yerli halda dərhal bağlanır. Uzaq qeyd eyni ardıcıl
  // jurnaldadır, ona görə növbəti rezerv ondan qabağa keçmir.
  const bagla = H.prosesBagla(state, env, f || globalThis.fetch, indi).then(ids=>{
    if (ids.length) setir(log, "post", "qəbzsiz rezerv bağlandı, təkrar göndərilmir: " + ids.join(", "), env);
  });
  if (env.VIDEO_V2_MONTAJ === "1" && oyat)
    require("./catdir.cjs").izle(bagla.catch(()=>setir(log,"kilid","köhnə cəhdlərin yazısı tamamlanmadı",env)));
  else await bagla;
  const canli = state.rejim === "canli";
  // Təsdiqlər bölgüyə daxil deyil. Altıncı xəbərdən sonra dörd təsdiq gözləmə.
  const mühit = { ...env, VIDEO_AZ_BOLGU: "minimum", VIDEO_META_REDAKSIYA:"1", VIDEO_V2_CANLI: canli ? "1" : "0" };
  if (canli && env.GITHUB_ACTIONS==="true") void require("./ig-baxis.cjs").yenile(state,{env,fetch:f||globalThis.fetch,now:indi,log});
  if (canli) require("./qaralama.cjs").izle(state, {env:mühit, fetch:f || globalThis.fetch, log, now:indi, oyat});
  let hesabat;
  try { hesabat = await boruFn({ state, env: mühit, log, dir, now, tgLent, oyat, fetch:f }); }
  catch (e) { hesabat = { xeta: String(e.message || e).slice(0, 200), canli, geriye: canli }; }
  if (canli && hesabat && (hesabat.geriye || hesabat.xeta)) {
    if (env.VIDEO_V2_MONTAJ === "1") {
      setir(log,"geri","dövrə alınmadı, növbəti dövrədə yoxlanacaq. Başqa göndərici açılmır.",env);
      return hesabat;
    }
    state.rejim = "quru"; state.seri = 0;
    const k = await kecid("quru", { env, log }).catch(e => ({ ok: false, sebeb: String(e.message || e).slice(0, 160) }));
    setir(log, "geri", `${hesabat.xeta || "paylaşım alınmadı"}. Köhnə sistem: ${k.ok ? "açıldı" : k.sebeb}`, env);
    return hesabat;
  }
  if (!canli) {
    const yaxsi = yaxsiQuru(hesabat);
    state.seri = yaxsi ? (Number(state.seri) || 0) + 1 : 0;
    const hv = hesabat?.hovuz || {}, son = (hesabat?.skip || []).slice(-1)[0];
    const niye = yaxsi ? "" : ` — sayılmadı quru=${hesabat?.quru ? 1 : 0} seçim=${hesabat?.secimMs || 0} təzə=${hesabat?.teze ? 1 : 0} ehtiyat=${hesabat?.ehtiyat ? 1 : 0} gələn=${hv.gelen || 0} blok=${hv.blok || 0} köhnə=${hv.kohne || 0} təkrar=${hv.tekrar || 0} qalan=${hv.qalan || 0}${hesabat?.xeta ? ` xəta=${String(hesabat.xeta).slice(0, 80)}` : ""}${son ? ` son=${son.id}: ${son.sebeb}` : ""}`;
    setir(log, "seri", `${state.seri}/${SERI}${niye}`, env);
    if (env.VIDEO_V2_CANLI !== "0" && env.VIDEO_V2_MONTAJ !== "1" && state.seri >= SERI && state.rejim !== "canli") {
      const k = await kecid("canli", { env, log }).catch(e => ({ ok: false, sebeb: String(e.message || e).slice(0, 160) }));
      if (k.ok) {
        state.rejim = "canli";
        setir(log, "canli", "növbəti dövrə paylaşır, köhnə sistem dayanıb", env);
        if (env.GITHUB_ACTIONS === "true") await gozle(15000);
      } else setir(log, "canli", `açılmadı: ${k.sebeb}`, env);
    }
    return hesabat;
  }
  return hesabat;
}

const OMUR_MS = (5 * 60 + 45) * 60 * 1000;
function omurMs(env = process.env) {
  if (String(env.VIDEO_V2_OMUR_MS) === "0") return 0;
  const n = Number(env.VIDEO_V2_OMUR_MS);
  if (n > 0) return n;
  if (env.GITHUB_ACTIONS === "true") return OMUR_MS;
  return 0;
}
async function novbeti(env = process.env, f = globalThis.fetch) {
  if (env.VIDEO_V2_VARIS === "0") return { ok: false, sebeb: "varis bağlıdır" };
  const token = String(env.VIDEO_V2_GH_TOKEN || env.GITHUB_TOKEN || "").trim();
  if (!token) return { ok: false, sebeb: "açar yoxdur" };
  const repo = env.VIDEO_V2_REPO || "8ulduz/8ulduz";
  const r = await f(`https://api.github.com/repos/${repo}/actions/workflows/video-v2-demon.yml/dispatches`, {
    method: "POST", signal: AbortSignal.timeout(15000),
    headers: { authorization: `Bearer ${token}`, accept: "application/vnd.github+json", "content-type": "application/json", "user-agent": "8ulduz-video-v2" },
    body: JSON.stringify({ ref: "main" }),
  });
  return { ok: r.status === 204 || r.ok === true, status: r.status };
}
const DURUM = ".github/video-v2-durum.txt";
const DURUM_ARA = 3 * 60 * 1000;
const LENT_ARA = 30000;
let sonLent = 0, sonSahib = 0;
function gorunen(s) { return /v2 (hava|canli|post|gecikme|geri|seri|fetch|kilid|merhele|tesdiq|mix|sahib|montaj|kino|kvota|ölçü|mərhələ):/.test(s); }
function vacibDurum(s) { return /v2 (hava|post|gecikme|canli|geri|tesdiq|kilid|az|sahib):/.test(s); }
function baslangicRejimi(state, env, oxu = () => require("node:fs").readFileSync(path.join(__dirname, "../../video-v2-rejim"), "utf8")) {
  if (env.VIDEO_V2_CANLI === "0") state.rejim = "quru";
  else if (env.GITHUB_ACTIONS === "true") {
    const main = env.GITHUB_REPOSITORY === "8ulduz/8ulduz" && env.GITHUB_REF === "refs/heads/main";
    let marker = "";
    if (main) try { marker = oxu().trim(); } catch { /* rejimi doğrulamaq olmadı */ }
    state.rejim = marker === "canli" ? "canli" : "quru";
  }
  if (state.rejim !== "canli") state.seri = 0;
  return state.rejim;
}
const jurnallar = new Map();
const git = require("node:util").promisify(require("node:child_process").execFile);
let yenilenir;
function lentYenile(env = process.env, indi = Date.now(), icra = git, yeniKod) {
  if (env.GITHUB_ACTIONS !== "true") return;
  if (yenilenir) return yenilenir;
  const sahib = indi - sonSahib >= 12000, lent = indi - sonLent >= LENT_ARA;
  if (!sahib && !lent) return;
  if (sahib) sonSahib = indi;
  if (lent) sonLent = indi;
  // Git yeniləməsi seçim vaxtını və göndərişi saxlamır. FETCH_HEAD paylaşılmır.
  const repo = (...args) => icra("git",args,{timeout:15000,windowsHide:true});
  yenilenir = (async () => {
    const fetch = ref => repo("fetch","--no-tags","--no-write-fetch-head","--depth","1","origin",
      "+refs/heads/"+ref+":refs/remotes/origin/"+ref);
    if (sahib) await fetch("sahib-novbe").catch(()=>{});
    if (lent) {
      await fetch("main");
      // Artıq endirilmiş ağacları müqayisə et. İşləyən prosesdə kodu
      // dəyişmirik. Təkcə xəbər axını dəyişəndə yeni iş açılmır.
      if (yeniKod && env.GITHUB_REF === "refs/heads/main" && env.GITHUB_REPOSITORY === "8ulduz/8ulduz") {
        const diff = await repo("diff","--name-only","HEAD","refs/remotes/origin/main","--",
          ".github/scripts/v2/",".github/scripts/sahib-bot.cjs",".github/scripts/sahib-yeniden.cjs",".github/scripts/tiktok.cjs",
          ".github/scripts/video-ssenari.cjs",".github/workflows/video-v2-demon.yml",
          ".github/scripts/video-berpa.cjs",".github/scripts/video-berpa.py",".github/scripts/video_sil.py",".github/scripts/video-xeber.cjs",
          ".github/scripts/video-hava.cjs",".github/scripts/video-kino.cjs",".github/scripts/video-yazi.cjs",".github/scripts/video_yazi.py",
          ".github/video-yerli-tg.json",".github/video-yerli-tv.json",".github/video-yerli-fb.json",".github/video-yerli-yt.json",
          "updater.py","content_policy.py","assets/content-policy.js",".github/x-isti-hesablar.json",".github/video-kino.json",".github/video-eserler.json",".github/video-kanal.json",
          ".github/video-tehlukesizlik.json",".github/video-kanal.json",".github/video-v2-rejim");
        if (diff?.stdout?.trim()) yeniKod();
      }
      await repo("checkout","refs/remotes/origin/main","--","data/reels.json","data/news.json",".github/video-sahib.json");
    }
  })().catch(()=>{}).finally(()=>{yenilenir=null;});
  return yenilenir;
}
// Bir dövrədə onlarla «skip» sətri olur. Onlar paylaşımın xətasını,
// montajın nəticəsini və kvota sayını jurnaldan sıxışdırmasın.
function durumKes(metn) {
  // Montajın addımları ayrıca sayılır: ləngimə iş gedərkən də görünsün.
  const qrup = l => /^v2 (skip|secim|fetch):/.test(l) ? 0 : /^v2 (ölçü|mərhələ|montaj|gecikme):/.test(l) ? 2 : 1, qalan = [15,40,40];
  return metn.split("\n").filter(Boolean).reverse().filter(l => qalan[qrup(l)]-- > 0).reverse().join("\n") + "\n";
}
async function durumYaz(env, s, f = globalThis.fetch) {
  if (env.GITHUB_ACTIONS !== "true") return;
  const vacib = vacibDurum(s), iz = gorunen(s) || /v2 (secim|sec|skip|fetch):/.test(s);
  if (!vacib && !iz) return;
  const ara = Number(env.VIDEO_V2_DURUM_ARA_MS);
  const gozle = Number.isFinite(ara) && ara >= 0 ? ara : DURUM_ARA;
  const setr = String(s).replace(/\s+/g, " ").slice(0, /v2 az:/.test(s) ? 1500 : 500) +
    (/^v2 (ölçü|mərhələ|montaj):/.test(s) ? " · " + new Date().toISOString().slice(11,19) : "");
  const repo = env.VIDEO_V2_REPO || "8ulduz/8ulduz";
  const ad = repo + "/" + (env.GITHUB_RUN_ID || "yerli");
  let j = jurnallar.get(ad);
  if (!j) {
    j = { metn:"", son:0, qrup:new Map(), yuklendi:false, yazilir:null, yenile:false };
    jurnallar.set(ad,j);
  }
  j.metn = durumKes(`${j.metn}${setr}\n`);
  const qrup = /^v2 (az|sahib|kilid|post):/.exec(setr)?.[1];
  const indi = Date.now();
  if ((!vacib && j.son && indi - j.son < gozle) ||
      (qrup && j.qrup.has(qrup) && indi - j.qrup.get(qrup) < gozle)) return { ok:true, cached:true };
  const token = String(env.VIDEO_V2_GH_TOKEN || env.GITHUB_TOKEN || "").trim();
  if (!token) {
    if (env.GITHUB_ACTIONS === "true") console.log("::notice::v2 durum: GitHub açarı yoxdur");
    return { ok: false, sebeb: "açar yoxdur" };
  }
  if (qrup) j.qrup.set(qrup,indi);
  j.son = indi;
  // Eyni anda gələn təsdiqlər bir nüsxəyə yığılır. Yazı gedərkən
  // vacib hadisə baş verərsə, yalnız son nüsxə növbəti sorğuya keçir.
  j.yenile = true;
  if (!j.yazilir) j.yazilir = Promise.resolve().then(async () => {
    try {
      let r;
      do {
        j.yenile = false;
        r = await durumGonder(j,repo,token,env,f);
        if (!r.ok) { j.son = 0; j.qrup.clear(); }
      } while (j.yenile);
      return r;
    } finally { j.yazilir = null; }
  });
  return j.yazilir;
}
async function durumGonder(j,repo,token,env,f) {
  try {
    if (!j.yuklendi) {
      const varOlan = await f(`https://api.github.com/repos/${repo}/contents/${DURUM}?ref=video-v2-durum`, { headers: { authorization: `Bearer ${token}`, accept: "application/vnd.github+json", "user-agent": "8ulduz-video-v2" }, signal: AbortSignal.timeout(8000) });
      if (!varOlan.ok && varOlan.status !== 404) throw Error("əvvəlki vəziyyət oxunmadı");
      const evvel = varOlan.ok ? await varOlan.json() : {};
      if (evvel.sha && !evvel.content && evvel.size !== 0) throw Error("əvvəlki vəziyyət natamamdır");
      let kohne = "";
      if (evvel.content) { try { kohne = Buffer.from(String(evvel.content).replace(/\n/g, ""), "base64").toString("utf8"); } catch { kohne = ""; } }
      if (kohne) j.metn = durumKes(`${kohne}${j.metn}`);
      j.yuklendi = true;
    }
    j.yenile = false;
    const r = await K.metnYaz(f, token, repo, DURUM, j.metn, "Video v2 vəziyyəti", { yalnizBudaq: true });
    if (!r?.ok && env.GITHUB_ACTIONS === "true") console.log(`::notice::v2 durum: yazılmadı HTTP ${r?.status || "?"} ${gizle(r?.sebeb || "", env).slice(0, 140)}`);
    return r || { ok: false };
  } catch (e) {
    if (env.GITHUB_ACTIONS === "true") console.log(`::notice::v2 durum: yazılmadı ${gizle(e.message || e, env).slice(0, 140)}`);
    return { ok: false, sebeb: String(e.message || e).slice(0, 140) };
  }
}
function jurnal(env, s) {
  console.log(s);
  if (env.GITHUB_ACTIONS === "true" && /v2 (hava|post|gecikme|canli|seri|geri|kecid|varis|fetch|sec|secim|durum|kilid|merhele|tesdiq|mix):/.test(s)) console.log(`::notice::${String(s).replace(/\n/g, " ").slice(0, 400)}`);
  return durumYaz(env, s);
}
// 25 dekabrda yeni kod birləşəndə seçim dərhal dayandı, köhnə proses isə sahibin
// montajını 11 dəqiqə gözləyib nəticəsini atdı. İndi gedən iş əvvəl çatdırılır,
// xəbər seçimi davam edir. Növbə boşalmasa, keçid ən çox bu qədər gecikir.
const KECID_GOZLE = 20*60e3;
async function dovrler({ env = process.env, fayl, dir, log = s => jurnal(env, s), indi = Date.now, gozle: gozleFn = gozle, dayan = () => false, bir = null, montaj = require("./montaj.cjs"), varis = novbeti, fetch: f } = {}) {
  const limit = omurMs(env);
  const basla = indi();
  let yenile = false, kecid = 0;
  const yeniKod = () => { yenile = true; kecid ||= indi(); };
  const state = bir ? null : H.oxu(fayl);
  if (state) {
    const rejim = baslangicRejimi(state,env);
    setir(log,"canli","başlanğıc rejimi " + rejim,env);
  }
  const siqnal = state && env.VIDEO_V2_MONTAJ === "1" ? bildiris() : null;
  const yerli = siqnal && env.VIDEO_YERLI_AXIN==="1" && env.MENBE_VIDEO!=="0" ?
    require("./yerli-axin.cjs").izle({f,env,log,indi,oyat:siqnal.oyat}) : null;
  const tgLent = siqnal && require("./menbe.cjs").tgIzle({ yerli, env, f, log, indi, oyat:siqnal.oyat });
  try {
    while (!dayan()) {
      if (limit && indi() - basla >= limit) break;
      const bas = indi();
      if (bir) await bir(yeniKod);
      else {
        lentYenile(env, bas, git, yeniKod);
        try { await birDovr({ state, env, log, dir, fetch: f, tgLent, oyat:siqnal?.oyat }); }
        finally { try { H.yaz(fayl, state); } catch (e) { console.error(`v2 hal: ${String(e.message || e).slice(0, 120)}`); } }
      }
      if (dayan()) break;
      if (limit && indi() - basla >= limit) break;
      if (yenile && limit && env.VIDEO_V2_VARIS !== "0" && !(montaj.yarimciq() && indi()-kecid < KECID_GOZLE)) {
        yenile = false; kecid = 0;
        await require("./catdir.cjs").bitir();
        if (state) H.yaz(fayl, state);
        const v = await varis(env,f).catch(() => null);
        if (v?.ok) {
          setir(log,"varis","yeni video kodu üçün əsas budaqdan növbəti iş çağırıldı",env);
          return v;
        }
        setir(log,"varis","növbəti iş açılmadı, bu iş davam edir",env);
      }
      const qalan = limit ? Math.max(0, limit - (indi() - basla)) : Q.POLL_MS;
      const lentQal = siqnal && env.GITHUB_ACTIONS === "true" && !yenilenir ? sonLent + LENT_ARA - indi() : Infinity;
      const buraxilis = env.HAVA_VIDEO === "1" ? require("./hava.cjs").basla(env,bas) : 0;
      const havaQal = bas < buraxilis ? buraxilis - indi() : Infinity;
      const fasilə = Math.max(0, Math.min(Q.POLL_MS - (indi() - bas), qalan, lentQal, havaQal));
      await (siqnal?.gozle || gozleFn)(fasilə);
    }
  } finally { tgLent?.dayan(); if (state) montaj.dayandir(); }
  if (state) {
    await require("./catdir.cjs").bitir();
    H.yaz(fayl, state);
  }
  if (limit && !dayan()) {
    const v = await varis(env, f);
    setir(log, "varis", v.ok ? "növbəti iş çağırıldı" : (v.sebeb || `HTTP ${v.status || "?"}`), env);
    return v;
  }
  return { ok: false, sebeb: dayan() ? "dayandı" : "ömür yoxdur" };
}
async function kohneBitene(env = process.env, f = globalThis.fetch) {
  if (env.GITHUB_ACTIONS !== "true" || env.VIDEO_V2_GOZLE === "0") return;
  const token = String(env.VIDEO_V2_GH_TOKEN || env.GITHUB_TOKEN || "").trim();
  const run = String(env.GITHUB_RUN_ID || "");
  if (!token || !run) return;
  const repo = env.VIDEO_V2_REPO || "8ulduz/8ulduz";
  for (let i = 0; i < 40; i++) {
    const r = await f(`https://api.github.com/repos/${repo}/actions/workflows/video-v2-demon.yml/runs?status=in_progress&per_page=10`, {
      headers: { authorization: `Bearer ${token}`, accept: "application/vnd.github+json", "user-agent": "8ulduz-video-v2" },
      signal: AbortSignal.timeout(8000),
    }).catch(() => null);
    const j = r?.ok && r.json ? await r.json().catch(() => ({})) : {};
    const basqa = (Array.isArray(j.workflow_runs) ? j.workflow_runs : []).filter(w => String(w.id) !== run);
    if (!basqa.length) { await gozle(4000); return; }
    console.log(`::notice::v2 kilid: köhnə demon bitənə qədər gözlənilir ${basqa[0].id}`);
    await gozle(5000);
  }
  console.log("::notice::v2 kilid: başqa demon işləyir, bu iş çıxır");
  return false;
}
async function main() {
  void jurnal(process.env, "v2 sec: demon başladı");
  if (await kohneBitene(process.env) === false) return;
  const fayl = process.env.VIDEO_V2_HAL || (process.env.GITHUB_ACTIONS === "true" ? path.join(process.cwd(), ".video-v2/state.json") : "/var/lib/8ulduz-video/state.json");
  const dir = process.env.VIDEO_V2_DIR || (process.env.GITHUB_ACTIONS === "true" ? path.join(process.cwd(), "video-v2-out") : path.join(process.cwd(), "video-v2-out"));
  let dayanBay = false;
  process.on("SIGTERM", () => { dayanBay = true; });
  process.on("SIGINT", () => { dayanBay = true; });
  await dovrler({ env: process.env, fayl, dir, dayan: () => dayanBay });
}
if (require.main === module) main().catch(e => { console.error(`v2: ${String(e.message || e).slice(0, 300)}`); process.exitCode = 1; });
module.exports = { bildiris, baslangicRejimi, lentYenile, birDovr, yaxsiQuru, gozle, dovrler, omurMs, novbeti, durumYaz, durumKes, kohneBitene, SERI, OMUR_MS };
