// Proseslərin vəziyyəti keşdən kənarda: hər prosesin öz tarixçəsiz budağında (2026-12-03 auditi, docs/proses-xeritesi.md boşluq 6).
//
// Niyə: Telegram abunəçiləri, TikTok-un token zənciri və s. yalnız Actions keşində idi. Keş 10 GB-dır (9,35 GB dolu idi), dolanda
// GitHub köhnə keşləri silir; GitHub insidentində keş yazılmır (2026-12-02: «Cache save failed»). Keş itsə abunəçilər həmişəlik
// gedir, TikTok-u sahib yenidən qoşmalı olur.
//
// Necə:
// - Paylaşan iş öz vəziyyətini işin sonunda paketə çevirir (ixrac) — repo açıqdır, ona görə şifrəli: AES-256-GCM, açar mövcud sirrdən
//   HKDF ilə (yeni sirr lazım deyil). Paket artefakt kimi ayrıca işə gedir; həmin iş (veziyyet-yaz.yml) sirrsizdir, yalnız o budağa
//   yazır. Paylaşan işin repoya yazma icazəsi yoxdur.
// - Budaqda iki fayl: <ad>.json (son) və <ad>.prev.json (əvvəlki) — son paket oxunmasa əvvəlki götürülür (geri qaytarma).
// - Təsdiq: yeni vəziyyətin sayğacı (abunəçi sayı, token) əvvəlki ≥ MIN ikən birdən 0 olursa paket yazılmır — səhv iş yaxşı vəziyyəti
//   əzmir. Köhnə paket (at kiçikdir) yenisinin üstünə yazılmır.
// - Bərpa: budaq və keş (ikinci ehtiyat, qalır) arasından ən təzəsi seçilir: paketin vaxtı (at) və keş faylının dəyişmə vaxtı.
//
// CLI:
//   node veziyyet.cjs berpa <ad> <fayl> <budaq>   — budaqdan (və ya keşdən) bərpa; şifrə açarı ACAR_ENV adlı mühit dəyişənindədir
//   node veziyyet.cjs ixrac <ad> <fayl> <qovluq> <budaq> — paket <qovluq>/<ad>.json; təsdiqdən keçməsə paket yaranmır
//   node veziyyet.cjs yoxla <ad> <qovluq> <budaq>  — (yazan iş, sirrsiz) paketin forması və vaxtı; budaq üçün <qovluq>-a <ad>.prev.json
"use strict";
const fs = require("fs"), path = require("path"), crypto = require("crypto"), { execFileSync } = require("child_process");

// Hər vəziyyətin sayğacı və «birdən sıfır» həddi. Sayğac null qaytarırsa vəziyyət tanınmır (təsdiqdən keçmir).
const SAYGAC = {
  izle: { say: s => (s && typeof s.subs === "object" ? Object.keys(s.subs).length : null), min: 3, nedir: "abunəçi" },
  tiktok: { say: s => (s && typeof s === "object" ? (s.auth ? 1 : 0) : null), min: 1, nedir: "token zənciri" },
  // Profillərdə paylaşılanlar (social.cjs .social/posted.json): şəbəkə → { nömrə: vaxt }; «_» ilə başlayanlar parametrdir (kanal, fasilə).
  social: { say: s => (s && typeof s === "object" ? Object.entries(s).filter(([k, v]) => !k.startsWith("_") && v && typeof v === "object").reduce((n, [, v]) => n + Object.keys(v).length, 0) : null), min: 10, nedir: "paylaşılmış qeyd" },
};

const keyOf = (secret, ad) => Buffer.from(crypto.hkdfSync("sha256", String(secret), "8ulduz-veziyyet", `${ad}-v1`, 32));
function seal(obj, secret, ad) {
  const iv = crypto.randomBytes(12), c = crypto.createCipheriv("aes-256-gcm", keyOf(secret, ad), iv);
  const body = Buffer.concat([c.update(JSON.stringify(obj), "utf8"), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), body]).toString("base64");
}
function unseal(s, secret, ad) {
  try {
    const b = Buffer.from(String(s), "base64"), d = crypto.createDecipheriv("aes-256-gcm", keyOf(secret, ad), b.subarray(0, 12));
    d.setAuthTag(b.subarray(12, 28));
    return JSON.parse(Buffer.concat([d.update(b.subarray(28)), d.final()]).toString("utf8"));
  } catch { return null; }
}

// Paket: { v: 1, ad, at (ms), enc } — açıq mətn yoxdur.
const paket = (state, secret, ad, at = Date.now()) => ({ v: 1, ad, at, enc: seal(state, secret, ad) });
const forma = p => !!p && p.v === 1 && typeof p.ad === "string" && Number.isFinite(p.at) && typeof p.enc === "string" && p.enc.length > 28;
function ac(p, secret, ad) {
  if (!forma(p) || p.ad !== ad) return null;
  const state = unseal(p.enc, secret, ad);
  return state && typeof state === "object" ? { at: p.at, state } : null;
}
const parse = s => { try { return JSON.parse(s); } catch { return null; } };

// Budaqdan fayl (git; API sorğusu deyil). Budaq yoxdursa və ya şəbəkə yoxdursa null.
function budaqdan(budaq, fayllar, cwd = ".") {
  try { execFileSync("git", ["fetch", "-q", "--depth=1", "origin", `refs/heads/${budaq}`], { cwd, stdio: "ignore", timeout: 60000 }); } catch { return null; }
  const out = {};
  for (const f of fayllar) { try { out[f] = execFileSync("git", ["show", `FETCH_HEAD:${f}`], { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }); } catch { out[f] = null; } }
  return out;
}

// Seçim (testlənir): budağın son və əvvəlki paketi, keşdəki fayl (vaxtı — dəyişmə vaxtı) — ən təzə oxunan qalib gəlir.
function sec({ ad, secret, son, evvel, kes, kesAt }) {
  const adaylar = [];
  for (const [p, menbe] of [[son, "budaq"], [evvel, "budaq (əvvəlki nüsxə)"]]) {
    const a = ac(p, secret, ad);
    if (a) adaylar.push({ ...a, menbe });
  }
  if (kes && typeof kes === "object") adaylar.push({ at: kesAt || 0, state: kes, menbe: "keş" });
  adaylar.sort((a, b) => b.at - a.at);
  const qalib = adaylar[0] || null;
  if (qalib && son && !ac(son, secret, ad)) qalib.qeyd = "budağın son paketi oxunmadı";
  return qalib;
}

// Təsdiq (testlənir): yeni vəziyyət əvvəlkinin yerinə yazıla bilərmi.
function tesdiq(ad, yeni, evvelki) {
  const s = SAYGAC[ad];
  if (!s) return { ok: false, sebeb: `naməlum vəziyyət: ${ad}` };
  const n = s.say(yeni);
  if (n == null) return { ok: false, sebeb: "vəziyyət tanınmır (fayl pozulub?)" };
  const o = evvelki == null ? null : s.say(evvelki);
  if (o != null && o >= s.min && n === 0) return { ok: false, sebeb: `${s.nedir} ${o} → 0: birdən sıfır — yazılmır, əvvəlki qalır` };
  return { ok: true, say: n, evvel: o };
}

const acar = () => process.env[process.env.ACAR_ENV || ""] || "";
// Açar dəyişib (koordinator, 2026-12-03): budaqda bu vəziyyətin formada paketi var, amma heç biri bu açarla açılmır — bot tokeni və ya
// client secret yenilənib. Sakit keçmir: jurnalda ::warning::, bərpa keşdən (yoxdursa boş), növbəti paket yeni açarla yazılır.
const acarDeyisib = (ad, secret, ...paketler) => paketler.some(p => forma(p) && p.ad === ad) && !paketler.some(p => ac(p, secret, ad));

function berpa(ad, fayl, budaq) {
  const secret = acar();
  if (!secret) { console.log(`veziyyet ${ad}: açar yoxdur (${process.env.ACAR_ENV || "ACAR_ENV"}) — budaq oxunmur, keş qalır`); return; }
  const b = budaqdan(budaq, [`${ad}.json`, `${ad}.prev.json`]);
  let kes = null, kesAt = 0;
  if (fs.existsSync(fayl)) { kes = parse(fs.readFileSync(fayl, "utf8")); kesAt = fs.statSync(fayl).mtimeMs; }
  const son = parse(b?.[`${ad}.json`]), evvel = parse(b?.[`${ad}.prev.json`]);
  if (acarDeyisib(ad, secret, son, evvel)) console.log(`::warning::veziyyet ${ad}: budaqdakı paket bu açarla açılmır — açar (${process.env.ACAR_ENV}) dəyişib; ${kes ? "keşdən bərpa olunur" : "keş də yoxdur, boş başlayır"}, növbəti paket yeni açarla yazılacaq`);
  const q = sec({ ad, secret, son, evvel, kes, kesAt });
  if (!q) { console.log(`veziyyet ${ad}: ${b ? "budaqda" : "budaq yoxdur,"} keşdə də vəziyyət yoxdur — boş başlayır`); return; }
  const say = SAYGAC[ad]?.say(q.state);
  console.log(`veziyyet ${ad}: ${q.menbe} (${new Date(q.at).toISOString().slice(0, 16)}Z${say != null ? `, ${SAYGAC[ad].nedir}: ${say}` : ""})${q.qeyd ? ` — ${q.qeyd}` : ""}`);
  if (q.qeyd) console.log(`::warning::veziyyet ${ad}: ${q.qeyd}, ${q.menbe} götürüldü`);
  if (q.menbe !== "keş") { fs.mkdirSync(path.dirname(fayl), { recursive: true }); fs.writeFileSync(fayl, JSON.stringify(q.state)); }
}

function ixrac(ad, fayl, qovluq, budaq) {
  const secret = acar();
  if (!secret) { console.log(`veziyyet ${ad}: açar yoxdur — paket yaranmır`); return; }
  const yeni = fs.existsSync(fayl) ? parse(fs.readFileSync(fayl, "utf8")) : null;
  if (!yeni) { console.log(`veziyyet ${ad}: fayl yoxdur və ya pozulub — paket yaranmır`); return; }
  const b = budaqdan(budaq, [`${ad}.json`]);
  const evvelP = parse(b?.[`${ad}.json`]), evvel = ac(evvelP, secret, ad);
  if (acarDeyisib(ad, secret, evvelP)) console.log(`::warning::veziyyet ${ad}: budaqdakı köhnə paket bu açarla açılmır — açar (${process.env.ACAR_ENV}) dəyişib; yeni paket yeni açarla yazılır (təsdiq köhnə vəziyyətsiz)`);
  const t = tesdiq(ad, yeni, evvel?.state);
  if (!t.ok) { console.log(`::warning::veziyyet ${ad}: ${t.sebeb}`); return; }
  fs.mkdirSync(qovluq, { recursive: true });
  fs.writeFileSync(path.join(qovluq, `${ad}.json`), JSON.stringify(paket(yeni, secret, ad)));
  console.log(`veziyyet ${ad}: paket hazırdır (${SAYGAC[ad].nedir}: ${t.say}${t.evvel != null ? `, əvvəl ${t.evvel}` : ""})`);
}

// Yazan iş (sirrsiz): paketin forması; köhnə paket yenisinin üstünə yazılmır; budağın indiki paketi <ad>.prev.json olur.
function yoxla(ad, qovluq, budaq) {
  const p = parse(fs.existsSync(path.join(qovluq, `${ad}.json`)) ? fs.readFileSync(path.join(qovluq, `${ad}.json`), "utf8") : "");
  if (!forma(p) || p.ad !== ad) { console.log(`::warning::veziyyet ${ad}: paket yoxdur və ya formada deyil — yazılmır`); return 1; }
  const b = budaqdan(budaq, [`${ad}.json`]), indiki = parse(b?.[`${ad}.json`]);
  if (forma(indiki) && indiki.at >= p.at) { console.log(`veziyyet ${ad}: budaqdakı paket təzədir (${indiki.at} ≥ ${p.at}) — yazılmır`); return 1; }
  if (forma(indiki)) fs.writeFileSync(path.join(qovluq, `${ad}.prev.json`), JSON.stringify(indiki));
  return 0;
}

module.exports = { seal, unseal, paket, ac, forma, sec, tesdiq, acarDeyisib, SAYGAC, keyOf };

if (require.main === module) {
  const [cmd, ...a] = process.argv.slice(2);
  try {
    if (cmd === "berpa") berpa(a[0], a[1], a[2]);
    else if (cmd === "ixrac") ixrac(a[0], a[1], a[2], a[3]);
    else if (cmd === "yoxla") process.exitCode = yoxla(a[0], a[1], a[2]);
    else { console.error("istifadə: berpa|ixrac|yoxla …"); process.exitCode = 2; }
  } catch (e) { console.log(`::warning::veziyyet: ${String(e?.message || e).slice(0, 200)}`); }
}
