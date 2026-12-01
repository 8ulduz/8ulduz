// Azərbaycan maraq balı — ölçü və öyrənmə (sahib, 2026-12-01: «Çoxbaxılan seçimini də dəyişmək lazımdır. Dünyada çox izlənənlə
// Azərbaycanda çox izlənən fərqlidir»). İş axını: .github/workflows/az-maraq.yml. YALNIZ OXUYUR: heç nə paylaşmır, main-ə yazmır.
//
// Nə ölçülür: bizim öz Instagram videolarımız (sosial-video keşinin state.sx-i: növ, başlıq, müddət, media nömrəsi; X videosunda
// hesab və mövzu). Hər video bir dəfə, ən azı 24 saatlıq olanda: views, reach, shares, saved, ig_reels_avg_watch_time — videoya
// bir sorğu, bir işdə ən çox AZ_OLC_MAX (Graph API həddi saatda 200-dür və paylaşımla ortaqdır). Ölçü öz keşində yığılır
// (.az-maraq/olcu.json, 21 gün). Facebook-da yayılma yoxdur (baxış 0), YouTube-da yalnız baxış var — hələlik Instagram.
//
// Nə öyrənilir (son AZ_GUN gün): videonun xalı = (baxış ÷ orta baxış) × √(izlənmə payı ÷ orta pay); izlənmə payı = orta izləmə
// müddəti ÷ videonun müddəti; orta — həndəsi; bir videonun xalı 1/8–8 arasında saxlanır (tək ucqar video çəkini çevirməsin). Qrupun çəkisi = xalların həndəsi ortası, əl ilə yazılmış əmsala (profil) K «ehtiyat video»
// ilə çəkilir: ölçü yoxdursa çəki əmsalın özüdür, ölçü artdıqca çəki ölçüyə keçir. Cədvəllər:
//   m    X videosunun mövzusu (oz_x VIDEOLENT_QRUPLAR; əmsal: profil x.movzular) — X videolarının öz medianına nisbətən;
//   a    X hesabı — mövzusunun çəkisindən artıq/əskik hissə (əmsal 1);
//   ist  güclü istiqamət (profil lent.ceki.guclu; əmsal: emsal) — istiqamətsiz videolara nisbətən, bütün növlərdə;
//   istx eyni ölçü, əl ilə əmsalı profilin X əmsalı ilə (x; yoxdursa emsal) — X videosunun «z» çəkisinə bu gedir;
//   tur  videonun növü (xəbər, dünya, X, kanal, hesab …) — hamısının medianına nisbətən (əmsal 1).
// Çıxış: .az-maraq/az-maraq.json (keşdə; x_yazici.py onu növbə faylına köçürür, saytın lenti və sosial X seçimi «z» əmsalını
// oradan alır — oz_x.az_emsal), işin xülasəsi (cədvəllər) və artefakt.
"use strict";
const fs = require("fs"), path = require("path"), crypto = require("crypto");
const { dil, istiqamet } = require("./video-dil.cjs");

const GUN = 86400, OLC_YAS = 24 * 3600, SAXLA_GUN = 21;
// Ehtiyat (pseudo-say): çəki əmsaldan ölçüyə neçə video ilə keçir. 6 video — yarı yol.
const K = { m: 6, a: 4, ist: 6, tur: 6 };
const HED = [0.4, 2.5], XAL_HED = 8;
const num = (v, d) => (Number.isFinite(Number(v)) && String(v ?? "").trim() !== "" ? Number(v) : d);
const med = a => { const s = a.filter(Number.isFinite).sort((x, y) => x - y); return s.length ? (s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2) : null; };
const yuvarla = w => Math.round(Math.min(HED[1], Math.max(HED[0], w)) * 100) / 100;
// X videosunun siyahıdakı nömrəsi (video-dunya.cjs xId ilə eynidir: sha1("x:<paylaşım>") ilk 16 simvol; test tutuşdurur).
const xId = id => crypto.createHash("sha1").update(`x:${id}`).digest("hex").slice(0, 16);

// state.sx → ölçüləcək/öyrəniləcək videolar. X videosunun hesabı və mövzusu sətirdə yoxdursa (2026-12-01-dək yazılmırdı) saytın
// siyahısından (reels) tapılır; istiqamət yoxdursa başlıqdan (profilin sözləri) çıxarılır.
function videolar(state, { reels = [], D = dil() } = {}) {
  const x = new Map((Array.isArray(reels) ? reels : []).filter(r => r && /^\d{5,25}$/.test(String(r.id || ""))).map(r => [xId(r.id), r]));
  const out = [];
  for (const [id, s] of Object.entries(state?.sx && typeof state.sx === "object" ? state.sx : {})) {
    if (!s || !Number.isFinite(Number(s.t))) continue;
    const tur = String(s.tur || "xeber"), r = tur === "x" ? x.get(id) : null;
    const a = String(s.a || r?.a || ""), m = String(s.m || r?.m || "");
    const ist = typeof s.ist === "string" ? s.ist : istiqamet(String(s.title || ""), D, { x: tur === "x" || tur === "dunya" })?.ad || "";
    out.push({ id, t: Number(s.t), tur, title: String(s.title || ""), dur: Number(s.dur) || 0, ig: String(s.ids?.instagram || ""),
      ...(a ? { a } : {}), ...(m ? { m } : {}), ...(ist ? { ist } : {}) });
  }
  return out.sort((p, q) => q.t - p.t);
}

// Ölçü anbarı: { v: 1, videolar: { id: { t, tur, title, dur, a?, m?, ist?, ig: { views, reach, shares, saved, avg_ms }, at } } }.
function anbarOxu(file) {
  try { const j = JSON.parse(fs.readFileSync(file, "utf8")); if (j?.v === 1 && j.videolar && typeof j.videolar === "object") return j; } catch {}
  return { v: 1, videolar: {} };
}

// Ölçülməmiş, ən azı 24 saatlıq videolar (ən təzəsi əvvəl), ən çox `max`. Hər biri bir Instagram insights sorğusu. Xəta: video
// anbara düşmür, növbəti işdə yenidən sınanır; hədd cavabında (#4, #17, #32, #613) iş dərhal dayanır — paylaşımın payına toxunulmur.
async function olc(list, anbar, { env = process.env, fetch: f = globalThis.fetch, now = Date.now(), max = num(env.AZ_OLC_MAX, 80), log = console.log } = {}) {
  const sec = now / 1000, G = `https://graph.facebook.com/${env.FB_GRAPH_VERSION || "v27.0"}/`;
  for (const [id, v] of Object.entries(anbar.videolar)) if (sec - Number(v.t) > SAXLA_GUN * GUN) delete anbar.videolar[id];
  // Mövzu, hesab, istiqamət hər işdə təzələnir (köhnə sətrin hesabı siyahıdan sonradan tapıla bilər); ölçü dəyişmir.
  for (const v of list) { const o = anbar.videolar[v.id]; if (o) for (const k of ["a", "m", "ist"]) if (v[k] && !o[k]) o[k] = v[k]; }
  const novbe = list.filter(v => v.ig && !anbar.videolar[v.id] && sec - v.t >= OLC_YAS && sec - v.t <= SAXLA_GUN * GUN).slice(0, Math.max(0, max));
  if (!novbe.length || !env.FB_PAGE_TOKEN) return { olculdu: 0, qaldi: novbe.length, xeta: env.FB_PAGE_TOKEN ? "" : "FB_PAGE_TOKEN yoxdur" };
  const get = async (p, q, tok) => { const u = new URL(G + p); for (const [k, val] of Object.entries(q)) u.searchParams.set(k, val); u.searchParams.set("access_token", tok);
    try { return await (await f(u, { signal: AbortSignal.timeout(20000) })).json(); } catch (e) { return { error: { message: e?.name || "şəbəkə" } }; } };
  const pg = env.FB_PAGE_ID ? await get(encodeURIComponent(env.FB_PAGE_ID), { fields: "access_token" }, env.FB_PAGE_TOKEN) : null;
  const PT = pg?.access_token || env.FB_PAGE_TOKEN;
  if (pg?.access_token && env.GITHUB_ACTIONS) console.log(`::add-mask::${pg.access_token}`);
  const val = (r, k) => { const m = (r?.data || []).find(x => x?.name === k); const n = m?.values?.[0]?.value ?? m?.total_value?.value; return Number.isFinite(Number(n)) ? Number(n) : null; };
  let olculdu = 0, xeta = "";
  for (const v of novbe) {
    const j = await get(`${encodeURIComponent(v.ig)}/insights`, { metric: "views,reach,shares,saved,ig_reels_avg_watch_time" }, PT);
    if (j?.error) {
      const kod = Number(j.error.code);
      xeta = `${kod || ""} ${String(j.error.message || "").slice(0, 120)}`.trim();
      if ([4, 17, 32, 613].includes(kod)) { log(`az-maraq: sorğu həddi (${xeta}) — ölçü dayandı`); break; }
      continue;
    }
    const views = val(j, "views");
    if (views == null) continue;
    const { ig: _ig, ...qalan } = v;
    anbar.videolar[v.id] = { ...qalan, ig: { views, reach: val(j, "reach"), shares: val(j, "shares"), saved: val(j, "saved"), avg_ms: val(j, "ig_reels_avg_watch_time") }, at: Math.floor(sec) };
    olculdu++;
  }
  return { olculdu, qaldi: novbe.length - olculdu, xeta };
}

// Videonun xalı bir qrupun həndəsi ortalarına nisbətən: baxış (+1: sıfır baxış loqarifmi pozmasın) və izlənmə payı (varsa).
const hendesi = a => (a.length ? Math.exp(a.reduce((s, x) => s + Math.log(Math.max(x, 1e-6)), 0) / a.length) : null);
const pay = v => (v.dur > 0 && Number.isFinite(v.ig?.avg_ms) ? Math.min(1.5, v.ig.avg_ms / 1000 / v.dur) : null);
function xallar(rows) {
  const ov = hendesi(rows.map(v => v.ig.views + 1)) || 1, op = hendesi(rows.map(pay).filter(p => p > 0));
  return new Map(rows.map(v => { const p = pay(v), x = ((v.ig.views + 1) / ov) * (op && p > 0 ? Math.sqrt(p / op) : 1); return [v.id, Math.min(XAL_HED, Math.max(1 / XAL_HED, x))]; }));
}
// Qrupun çəkisi: xalların həndəsi ortası, əmsala K ehtiyat video ilə çəkilmiş. ortaq: müqayisə əsası (məs. istiqamətsiz videolar).
function ceki(xal, emsal, k, ortaq = 1) {
  const s = xal.reduce((a, x) => a + Math.log(Math.max(x, 1e-6) / ortaq), 0);
  return Math.exp((s + k * Math.log(emsal)) / (xal.length + k));
}

// Ölçü anbarından cədvəllər. now, gun: pəncərə; D: profil (əmsallar).
function oyren(anbar, { now = Date.now(), gun = 7, D = dil() } = {}) {
  const sec = now / 1000, rows = Object.entries(anbar?.videolar || {}).map(([id, v]) => ({ id, ...v }))
    .filter(v => Number.isFinite(v?.ig?.views) && sec - Number(v.t) <= gun * GUN);
  const qrup = (list, key) => { const g = new Map(); for (const v of list) { const k = key(v); if (k) { if (!g.has(k)) g.set(k, []); g.get(k).push(v); } } return g; };
  const setir = (list, xal) => ({ n: list.length, baxis: med(list.map(v => v.ig.views)), pay: med(list.map(pay).filter(p => p != null)),
    paylasim: list.reduce((s, v) => s + (v.ig.shares || 0) + (v.ig.saved || 0), 0), xal: hendesi(list.map(v => xal.get(v.id))) });
  const out = { v: 1, at: new Date(now).toISOString(), gun, say: rows.length, m: {}, a: {}, ist: {}, istx: {}, tur: {}, cedvel: { m: [], a: [], ist: [], tur: [] } };

  // Növ: hamısının medianına nisbətən.
  const hamisi = xallar(rows);
  for (const [tur, list] of qrup(rows, v => v.tur)) {
    const w = ceki(list.map(v => hamisi.get(v.id)), 1, K.tur);
    out.tur[tur] = yuvarla(w);
    out.cedvel.tur.push({ ad: tur, ...setir(list, hamisi), emsal: 1, ceki: out.tur[tur] });
  }
  // İstiqamət: istiqamətsiz videoların ortasına nisbətən (əmsalın mənası da budur: «adi xəbərdən neçə dəfə güclü»).
  const adi = hendesi(rows.filter(v => !v.ist).map(v => hamisi.get(v.id))) || 1;
  const istGr = qrup(rows, v => v.ist);
  for (const g of D.re.guclu || []) {
    const list = istGr.get(g.ad) || [];
    out.ist[g.ad] = yuvarla(ceki(list.map(v => hamisi.get(v.id)), g.emsal, K.ist, adi));
    out.istx[g.ad] = yuvarla(ceki(list.map(v => hamisi.get(v.id)), g.x || g.emsal, K.ist, adi));
    out.cedvel.ist.push({ ad: g.ad, ...setir(list, hamisi), emsal: g.emsal, ceki: out.ist[g.ad] });
  }
  // X: mövzu (profilin əmsalına çəkilir) və hesab (mövzusundan artıq/əskik hissə) — X videolarının öz medianına nisbətən.
  const xr = rows.filter(v => v.tur === "x"), xx = xallar(xr), mGr = qrup(xr, v => v.m);
  for (const [m, emsal] of Object.entries(D.x?.movzular || {})) {
    const list = mGr.get(m) || [];
    out.m[m] = yuvarla(ceki(list.map(v => xx.get(v.id)), Number(emsal) || 1, K.m));
    out.cedvel.m.push({ ad: m, ...setir(list, xx), emsal: Number(emsal) || 1, ceki: out.m[m] });
  }
  for (const [a, list] of qrup(xr, v => v.a)) {
    const w = yuvarla(ceki(list.map(v => xx.get(v.id) / (out.m[v.m] || 1)), 1, K.a));
    if (list.length >= 2 && Math.abs(Math.log(w)) >= 0.05) out.a[a.toLowerCase()] = w;
    out.cedvel.a.push({ ad: a, movzu: list[0].m || "", ...setir(list, xx), emsal: 1, ceki: w });
  }
  for (const c of Object.values(out.cedvel)) c.sort((p, q) => q.n - p.n || (q.xal || 0) - (p.xal || 0));
  return out;
}

const AD = { m: "X mövzusu", a: "X hesabı", ist: "İstiqamət", tur: "Növ" };
function cedvel(o, { olcu = null } = {}) {
  const f = (v, d = 0) => (v == null ? "—" : Number(v).toFixed(d)), L = [`### Azərbaycan maraq balı: son ${o.gun} günün ölçüsü (${o.say} video, Instagram)`, ""];
  if (olcu) L.push(`Bu işdə ölçüldü: ${olcu.olculdu}; növbədə qaldı: ${olcu.qaldi}${olcu.xeta ? `; son xəta: ${olcu.xeta}` : ""}.`, "");
  for (const k of ["tur", "m", "a", "ist"]) {
    const rows = o.cedvel[k].filter(r => r.n > 0 || k !== "a");
    L.push(`**${AD[k]}**`, "", "| Ad | Video | Baxış (median) | İzlənmə payı | Paylaşım + saxlama | Xal | Əl ilə əmsal | Öyrənilmiş çəki |", "|---|---:|---:|---:|---:|---:|---:|---:|");
    for (const r of rows) L.push(`| ${r.ad}${r.movzu ? ` (${r.movzu})` : ""} | ${r.n} | ${f(r.baxis)} | ${r.pay == null ? "—" : `${Math.round(r.pay * 100)}%`} | ${r.paylasim} | ${f(r.xal, 2)} | ${f(r.emsal, 2)} | ${f(r.ceki, 2)} |`);
    if (!rows.length) L.push("| ölçü yoxdur | | | | | | | |");
    L.push("");
  }
  L.push("Xal — videonun baxışı və izlənmə payı ölçülən videoların ortasına nisbətən (1 = orta; X cədvəllərində X videolarının ortası). Çəki — xalların ortası, əl ilə yazılmış əmsala çəkilmiş: ölçü azdırsa əmsala yaxındır.");
  return L.join("\n") + "\n";
}

// Növbə faylının (oz_x.json) qısa video sətirlərinə istiqamətin adı («ist»): izahı (c) olan və «ist»i hələ yazılmamış sətirlər.
// Söz siyahısı sosial seçimlə eynidir (video-dil.cjs istiqamet, X əmsalı). Boş ad da yazılır: sətir hər işdə yenidən yoxlanmır.
// Qaytarır: yazılan sətirlərin sayı. Saytın lenti çəkini bu addan tapır (oz_x.az_ceki); ad sayta getmir.
function istYaz(doc, D = dil()) {
  let n = 0;
  for (const r of Array.isArray(doc?.reels) ? doc.reels : []) {
    if (!r || typeof r !== "object" || typeof r.c !== "string" || !r.c.trim() || typeof r.ist === "string") continue;
    r.ist = istiqamet(r.c, D, { x: true })?.ad || "";
    n++;
  }
  return n;
}
function istFayl(file) {
  const doc = JSON.parse(fs.readFileSync(file, "utf8"));
  if (doc?.v !== 1) throw new Error("növbə faylı tanınmadı");
  const n = istYaz(doc);
  // Format x_yazici.py ilə eynidir (indent 2, ASCII-yə çevrilmir, sonda sətir sonu).
  if (n) fs.writeFileSync(file, JSON.stringify(doc, null, 2) + "\n");
  console.log(`az-maraq: istiqamət ${n} sətrə yazıldı`);
}

async function main() {
  const env = process.env, qovluq = env.AZ_MARAQ_QOVLUQ || ".az-maraq", now = Date.now();
  let state = {}, reels = [];
  try { state = JSON.parse(fs.readFileSync(env.VIDEO_STATE || ".sosial-video/state.json", "utf8")) || {}; } catch { console.log("az-maraq: video siyahısı (state.json) oxunmadı"); }
  try { reels = JSON.parse(fs.readFileSync(env.AZ_REELS || path.join(__dirname, "..", "..", "data", "reels.json"), "utf8")).items || []; } catch {}
  fs.mkdirSync(qovluq, { recursive: true });
  const anbarFayl = path.join(qovluq, "olcu.json"), anbar = anbarOxu(anbarFayl);
  const list = videolar(state, { reels });
  const olcu = await olc(list, anbar, { env, now });
  fs.writeFileSync(anbarFayl, JSON.stringify(anbar));
  const o = oyren(anbar, { now, gun: num(env.AZ_GUN, 7) });
  const { cedvel: c, ...ceki } = o;
  // Ölçü yoxdursa cədvəl yazılmır: əvvəlki cədvəl (keşdə) qalır, o da yoxdursa bal əmsalı yazılmır.
  if (o.say > 0) fs.writeFileSync(path.join(qovluq, "az-maraq.json"), JSON.stringify(ceki));
  const text = cedvel(o, { olcu });
  console.log(text);
  if (env.GITHUB_STEP_SUMMARY) fs.appendFileSync(env.GITHUB_STEP_SUMMARY, text);
  fs.writeFileSync("az-maraq-hesabat.json", JSON.stringify({ ...o, olcu, x_hesabsiz: list.filter(v => v.tur === "x" && !v.a).length }, null, 1));
}

module.exports = { videolar, anbarOxu, olc, xallar, ceki, oyren, cedvel, istYaz, xId, med, K, HED };
if (require.main === module && process.argv[2] === "ist") { try { istFayl(process.argv[3] || "oz_x.json"); } catch (e) { console.error(`az-maraq ist: ${String(e?.message || e).slice(0, 200)}`); process.exitCode = 1; } }
else if (require.main === module) main().catch(e => { console.error(`az-maraq: ${String(e?.message || e).slice(0, 300)}`); process.exitCode = 1; });
