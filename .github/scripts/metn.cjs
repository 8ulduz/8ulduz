#!/usr/bin/env node
// Xəbərin mətni: mənbənin yazısının əvvəli, olduğu kimi (sahib, 2026-12-25: «paylaşılmış linklə bizim saytda açılan xəbər haqqında məlumat
// daha çox olsun», «məzmun yenə azdır. 30% artır», «niyə mənbədən copy edib paste etmirsən», «tam təhlükəsiz əlavə işsiz variantdır. artıq
// kod və işi də sil getsin»). Həmin gün qısa müddət mətni süni intellekt yazırdı: 39 mətnin müstəqil yoxlamasında 22 səhv təsdiqləndi
// (səhv birləşdirilmiş faktlar, mənbədə olmayan cümlə, dil səhvi). İndi heç nə yenidən yazılmır: tam cümlələr mənbənin öz sözləridir.
//
// Götürülən hissə SOZ.max sözdən çox olmur (tam cümlənin sonunda dayanır), altında mənbənin adı, səhifədə mənbəyə keçid düyməsi var.
// Götürülmür: saytın mənbə qaydası (policyViolation); Prezident və birinci vitse-prezident haqqında mətn (oz_xeber.needs_owner — sahibin
// təsdiqi); azyaşlının başına gələn hadisə (assets/metn.js usaqHadise — mənbə adını yaza bilər, Media haqqında Qanun 15.1.5).
//
// Xəbər axınından tam ayrıdır (.github/workflows/metn.yml): düşsə də lent dayanmır. Mətnlər main-ə və Pages-ə yazılmır — tarixçəsiz «metn»
// budağındadır: <id-nin ilk iki hex rəqəmi>.json, SAXLA_GUN gün. Sətir: { id: { t, b, m, s, u, c, sn } } — vaxt (epoch s), başlıq, mətn,
// mənbə, mənbənin ünvanı, bölmə, aparıcının oxunuşu (s). Google-a verilən xeber/<id>/ səhifələrinə düşmür (docs/axtaris-google.md).
"use strict";
const fs = require("node:fs"), path = require("node:path"), { execFileSync, spawnSync } = require("node:child_process");

const SAYT = "https://8ulduz.az/", XAM = "https://raw.githubusercontent.com/8ulduz/8ulduz/";
const BUDAQ = "metn", SAXLA_GUN = 10, LENT_SAAT = 24;
const SOZ = { min: 15, max: 100, az: 45 };   // az: bundan qısa mətnə ikinci dəfə baxılır (başqa mənbə daha geniş yazmış ola bilər)
const DESTE = 10, CEHD = 2, MENBE_SAY = 3;
const MOVZU = 0.4;                           // mənbənin yazısı başlığın sözlərinin ən azı bu qədərini daşımalıdır
const DURUM_V = 3;                           // artanda bütün mətnlər silinir və yenidən götürülür (3: süni intellektin yazdıqları)
const SOSIAL = /(?:^|\.)(?:youtube\.com|youtu\.be|x\.com|twitter\.com|t\.me|instagram\.com|facebook\.com|tiktok\.com)$/;
// Xəbərin özü olmayan cümlə: abunə çağırışı, redaksiyanın əlaqəsi, şəklin imzası, keçid, telefon.
const ARTIQ = /abunə ol|bizi izlə|izləyin|kanalımız|bizə yaz|whatsapp|hüquqlar[ıi] qorunur|istinad (?:zəruri|vacib)|reklam|(?:^|\s)(?:foto|video|müəllif)\s*:|https?:|www\.|@|\p{Extended_Pictographic}|\+?\d[\d\s()-]{8,}\d/iu;

const clean = s => String(s ?? "").replace(/\s+/g, " ").trim();
const kicik = s => String(s).toLocaleLowerCase("az");
const sozler = s => String(s ?? "").match(/[\p{L}\p{N}]+(?:[-'’][\p{L}\p{N}]+)*/gu) || [];
const host = u => { try { return new URL(u).hostname.replace(/^www\./, ""); } catch { return ""; } };
const oxunur = u => /^https?:/.test(String(u || "")) && host(u) && !SOSIAL.test(host(u));
const saniye = m => Math.round(sozler(m).length / 2);   // aparıcının oxunuşu: saniyədə ~2 söz
// Cümlələr: inisialdan («N. Quliyev») və qısaltmadan sonra bölünmür.
const cumleler = t => clean(t).split(/(?<=[.!?…]["»”]?)(?<!(?:^|[\s("«“.])\p{Lu}\p{Ll}?\.)(?<!\s(?:və s|və b|məs|səh|prof|akad|küç|pr|dos|yəni)\.)\s+(?=["«“(]?[\p{Lu}\d])/u).filter(Boolean);
// Başlığın sözlərinin (ilk 5 hərf) neçəsi mətndədir: 0–1. Eyni qrupa səhvən yığılmış başqa xəbərin mətni götürülmür.
const kok = t => new Set(sozler(kicik(t)).filter(w => w.length >= 4).map(w => w.slice(0, 5)));
function movzu(basliq, metn) { const b = [...kok(basliq)], m = kok(metn); return b.length ? b.filter(w => m.has(w)).length / b.length : 1; }

// Mənbənin yazısının əvvəli: tam cümlələr, SOZ.max sözə qədər. Başlığın təkrarı və xəbər olmayan cümlə düşür, qalanına toxunulmur.
function hisse(metn, basliq) {
  let t = clean(metn);
  const b = clean(basliq);
  if (b && kicik(t).startsWith(kicik(b))) t = t.slice(b.length).replace(/^[\s.,:;–—-]+/u, "");
  const out = [];
  let n = 0;
  for (const c of cumleler(t)) {
    if (ARTIQ.test(c)) { if (out.length) break; continue; }   // xəbərin sonuna çatdıq
    const k = sozler(c).length;
    if (n + k > SOZ.max) break;
    out.push(c); n += k;
  }
  // Nöqtəsiz son parça (kəsilmiş cümlə, imza) götürülmür.
  while (out.length && !/[.!?…]["»”)]?$/u.test(out.at(-1))) out.pop();
  const m = out.join(" ");
  return sozler(m).length >= SOZ.min ? m : "";
}

const menbeler = a => {
  const out = [], hosts = new Set();
  for (const x of [a, ...(a.alts || [])]) {
    const h = host(x?.sourceUrl);
    if (!oxunur(x?.sourceUrl) || hosts.has(h)) continue;
    hosts.add(h); out.push({ s: clean(x.source), u: x.sourceUrl });
  }
  return out.slice(0, MENBE_SAY);
};
// Xəbərin öz mənbəsi, o qısadırsa eyni hadisəni daha geniş yazan mənbə. → { m, s, u } və ya null
function sec(a, metnler) {
  let en = null;
  for (const x of menbeler(a)) {
    const tam = clean(metnler[x.u]), m = movzu(a.title, tam) >= MOVZU ? hisse(tam, a.title) : "";
    if (m && (!en || sozler(m).length > sozler(en.m).length)) en = { m, s: x.s, u: x.u };
    if (en && sozler(en.m).length >= SOZ.az) break;
  }
  return en;
}
function uygun(a, now, qayda) {
  if (!/^[0-9a-f]{16}$/.test(String(a?.id || "")) || !a.title || (a.lang && a.lang !== "az") || a.video || a.xv) return false;
  if (a.category === "prezident" || /^8ulduz/i.test(String(a.source || "")) || !menbeler(a).length) return false;
  const yas = now - Date.parse(a.publishedAt);
  return yas > -36e5 && yas < LENT_SAAT * 36e5 && !qayda(a);
}
// Növbə: çox mənbənin yazdığı xəbər (paylaşılan odur) əvvəl, sonra təzəsi. Mətni alınmayan və ya qısa olan (y) xəbərə 10 dəqiqədən sonra
// bir də, sonradan azı iki mənbə qoşulanda yenə baxılır.
function novbe(rows, durum, now, qayda) {
  const s = Math.floor(now / 1000);
  return rows.filter(a => {
    const d = durum.id[a.id];
    if (d && !(d.y && ((d.c < CEHD && s - d.t > 600) || 1 + (a.alts?.length || 0) >= d.n + 2))) return false;
    return uygun(a, now, qayda);
  }).sort((x, y) => Math.min(5, y.alts?.length || 0) - Math.min(5, x.alts?.length || 0) || Date.parse(y.publishedAt) - Date.parse(x.publishedAt));
}

// --- Budaq ------------------------------------------------------------------------------------------------------------------------
const git = (dir, args) => execFileSync("git", ["-C", dir, ...args], { encoding: "utf8", maxBuffer: 64 << 20 }).trim();
const FAYL = /^[0-9a-f]{2}\.json$/;
const faylOxu = (p, bos) => { try { return JSON.parse(fs.readFileSync(p, "utf8")); } catch { return bos; } };
const durumOxu = dir => {
  const d = faylOxu(path.join(dir, "durum.json"), {});
  if (d.v === DURUM_V && d.id) return d;
  for (const f of fs.readdirSync(dir).filter(x => FAYL.test(x))) fs.rmSync(path.join(dir, f));
  return { v: DURUM_V, id: {} };
};
function yazFayl(dir, id, setir) {
  const p = path.join(dir, `${id.slice(0, 2)}.json`), d = faylOxu(p, {});
  d[id] = setir;
  fs.writeFileSync(p, JSON.stringify(d));
}
// Köhnə və sonradan qadağan olunan (mənbə bağlanıb, xəbər sahib tərəfindən çıxarılıb) mətn silinir. Neçə mətn silindi.
function temizle(dir, now, qadagan) {
  let n = 0;
  for (const f of fs.readdirSync(dir).filter(x => FAYL.test(x))) {
    const p = path.join(dir, f), d = faylOxu(p, {}), evvel = Object.keys(d).length;
    for (const [id, x] of Object.entries(d)) if (now / 1000 - x.t > SAXLA_GUN * 86400 || qadagan({ id, title: x.b, summary: x.m, source: x.s, sourceUrl: x.u, category: x.c, lang: "az" })) delete d[id];
    const qalan = Object.keys(d).length;
    if (qalan === evvel) continue;
    n += evvel - qalan;
    if (qalan) fs.writeFileSync(p, JSON.stringify(d)); else fs.rmSync(p);
  }
  return n;
}
// Tarixçəsiz yazı (arxiv.cjs kimi): valideynsiz bir commit, repo şişmir.
function gonder(dir) {
  git(dir, ["add", "-A"]);
  const tree = git(dir, ["write-tree"]);
  let kohne = "";
  try { kohne = git(dir, ["rev-parse", "HEAD^{tree}"]); } catch {}
  if (tree === kohne) return false;
  const c = git(dir, ["-c", "user.name=8ulduz-bot", "-c", "user.email=bot@8ulduz.az", "commit-tree", tree, "-m", "Xəbər mətnləri"]);
  git(dir, ["push", "-q", "--force", "origin", `${c}:refs/heads/${BUDAQ}`]);
  git(dir, ["update-ref", "HEAD", c]);
  return true;
}

// --- Dövrə ------------------------------------------------------------------------------------------------------------------------
const cek = async (u, ms = 20000) => { try { const r = await fetch(u, { signal: AbortSignal.timeout(ms), cache: "no-store" }); return r.ok ? await r.text() : null; } catch { return null; } };
const setirler = t => { try { return JSON.parse(t)?.articles || []; } catch { return []; } };
async function lent(now = Date.now()) {
  const slot = Math.floor((now / 1000 - 45) / 60);
  let canli = [];
  for (const d of [slot, slot - 1, slot - 2]) if (!canli.length) canli = setirler(await cek(`${XAM}live/m/${d}/latest.az.json`));
  const tam = setirler(await cek(`${SAYT}data/news.json`));
  return [...new Map([...tam, ...canli].map(a => [a.id, a])).values()];
}
function python(is, data) {
  const r = spawnSync("python3", [path.join(__dirname, "metn_menbe.py"), is], { input: JSON.stringify(data), encoding: "utf8", timeout: 180000, maxBuffer: 64 << 20 });
  const m = String(r.stdout || "").match(/^@@(.*)$/m);
  try { return m ? JSON.parse(m[1]) : null; } catch { return null; }
}
// Saytın göstərdiyi qayda ilə eyni fayl: assets/metn.js ES moduludur, sparse checkout-da package.json yoxdur.
const saytModulu = root => import("data:text/javascript;base64," + Buffer.from(fs.readFileSync(path.join(root, "assets/metn.js"))).toString("base64"));

let app = null, qaydaMetni = "";
async function dovre(root, dir, { now = Date.now(), log = console.log, son = Infinity, oxu = u => python("menbe", u), sahib = m => python("sahib", m), xeberler = lent } = {}) {
  // Qayda faylı hər dövrədə main-dən: sahib xəbəri çıxaranda və ya mənbəni bağlayanda uzun iş köhnə qayda ilə işləməsin.
  const qf = await cek(`${XAM}main/assets/content-policy.js`);
  if (!app || (qf && qf.length > 2000 && qf !== qaydaMetni)) {
    if (qf && qf.length > 2000) fs.writeFileSync(path.join(root, "assets/content-policy.js"), qaydaMetni = qf);
    app = require("./topics.cjs").loadApp(root);
  }
  const { usaqHadise } = await saytModulu(root);
  const qadagan = a => Boolean(app.policyViolation(a)) || usaqHadise(a.title, a.summary);
  const durum = durumOxu(dir), s = Math.floor(now / 1000);
  for (const [id, d] of Object.entries(durum.id)) if (s - d.t > 2 * LENT_SAAT * 3600) delete durum.id[id];
  const silindi = temizle(dir, now, qadagan), rows = await xeberler(now), list = novbe(rows, durum, now, qadagan), novbede = list.length;
  if (rows.length < 50) log(`mətn: lent alınmadı (${rows.length})`);
  let yazildi = 0, bos = 0;
  while (list.length && Date.now() < son) {
    const parca = list.splice(0, DESTE), metnler = oxu(parca.map(a => menbeler(a)[0].u));
    // Öz mənbəsi oxunmayan və ya qısa yazan xəbərdə o biri mənbələrə də baxılır.
    const elave = metnler && parca.filter(a => sozler(sec(a, metnler)?.m).length < SOZ.az).flatMap(a => menbeler(a).slice(1).map(m => m.u));
    if (elave?.length) Object.assign(metnler, oxu(elave) || {});
    // Oxuyucu düşübsə xəbərin cəhdi xərclənmir: növbəti dövrədə yenidən.
    if (!metnler) { log("::warning::mətn: mənbələr oxunmadı — növbəti dövrədə"); break; }
    const hazir = parca.map(a => ({ a, x: sec(a, metnler) }));
    const var_ = hazir.filter(h => h.x), sh = var_.length ? sahib(var_.map(h => `${clean(h.a.title)}\n${h.x.m}`)) : [];
    if (!sh) { log("::warning::mətn: Prezident qaydası yoxlanmadı — növbəti dövrədə"); break; }
    var_.forEach((h, i) => { if (sh[i] !== false || qadagan({ ...h.a, summary: h.x.m, source: h.x.s, sourceUrl: h.x.u })) h.x = null; });
    for (const { a, x } of hazir) {
      const p = faylOxu(path.join(dir, `${a.id.slice(0, 2)}.json`), {})[a.id], uz = x ? sozler(x.m).length : 0;
      if (x && uz > (p ? sozler(p.m).length : 0)) { yazFayl(dir, a.id, { t: s, b: clean(a.title), m: x.m, s: x.s, u: x.u, c: a.category, sn: saniye(x.m) }); yazildi++; } else if (!x) bos++;
      durum.id[a.id] = { t: s, n: 1 + (a.alts?.length || 0), c: (durum.id[a.id]?.c || 0) + 1, ...(uz < SOZ.az ? { y: 1 } : {}) };
    }
  }
  fs.writeFileSync(path.join(dir, "durum.json"), JSON.stringify(durum));
  if (yazildi || silindi || bos) log(`mətn: ${yazildi} götürüldü, ${bos} boş, ${silindi} silindi, növbədə ${novbede}`);
  return { yazildi, silindi, bos };
}
async function main(root, dir) {
  const son = Date.now() + (Number(process.env.METN_DEQ) || 0) * 60000, ara = 90000;
  do {
    const t = Date.now();
    try { await dovre(root, dir, { son: t + 240000 }); gonder(dir); }   // uzun növbə hissə-hissə yayımlanır
    catch (e) { console.log(`::warning::mətn dövrəsi: ${String(e?.message || e).slice(0, 200)}`); }
    if (Date.now() + ara >= son) break;
    await new Promise(r => setTimeout(r, Math.max(5000, ara - (Date.now() - t))));
  } while (true);
}

module.exports = { hisse, sec, movzu, menbeler, novbe, durumOxu, yazFayl, temizle, gonder, dovre, saniye, sozler, SAXLA_GUN, SOZ };
if (require.main === module) main(path.resolve(process.argv[2] || "."), path.resolve(process.argv[3] || ".metn")).catch(e => { console.error("mətn:", e?.message || e); process.exitCode = 1; });
