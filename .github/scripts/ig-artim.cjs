// Instagram abunəçi artımı (sahib, 2026-12-01: «Bugün Instagramda abunə olan yoxdur. Hər gün var idi. Səbəb?»). YALNIZ OXUYUR (GET),
// heç nə paylaşmır. Açar: mövcud FB_PAGE_TOKEN (instagram_manage_insights). İş axını: .github/workflows/qaynar-hesabat.yml —
// gündəlik hesabatda və PR-da tam cədvəl (node ig-artim.cjs); ig-izleyici.yml hər 2 saatdan bir izləyici sayını yazır (node ig-artim.cjs izleyici).
//
// Instagram günü Sakit okean vaxtı ilə bitir (end_time 07:00/08:00 UTC) və rəqəmlər gecikə bilər: follower_count cari günü vermir.
// Ona görə cədvəl Instagram günləri ilədir, «bu gün» natamamdır (Sakit okean 00:00-dan indiyədək) və ayrıca Bakı günü (00:00 Bakı-dan).
//   1. Hesab: followers_count, bio keçidi (website).
//   2. follower_count (gündəlik yeni izləyici, son 29 gün).
//   3. Gündəlik total_value (son 14 gün + bu gün): follows_and_unfollows (follow_type), reach (follow_type: izləyici/izləməyən),
//      profile_views, profile_links_taps, website_clicks, accounts_engaged. Alınmayan metrika ilk xətada saxlanır (sorğu israf olmasın).
//   4. Son 3 günün postları (Reels, şəkil) və cari hekayələr: reach, views, follows, profile_visits — növ üzrə (sosial-video keşinin
//      pəncərə jurnalı state.pn: paylaşım anı ± 20 dəq → tur; tapılmayan şəkil — link/kart postu).
"use strict";
const fs = require("fs");

const DAY = 86400e3;
const GUN_METRIKA = [
  ["follows_and_unfollows", "follow_type"], ["reach", "follow_type"], ["profile_views"], ["profile_links_taps"], ["website_clicks"], ["accounts_engaged"],
];
const MEDIA_METRIKA = ["reach", "views"], MEDIA_ELAVE = ["follows", "profile_visits"];
const baku = ms => new Date(ms + 4 * 3600e3).toISOString().slice(5, 16).replace("T", " ");
const med = a => { const s = a.filter(Number.isFinite).sort((x, y) => x - y); return s.length ? s[Math.floor((s.length - 1) / 2)] : null; };
const sum = a => a.filter(Number.isFinite).reduce((x, y) => x + y, 0);
const n = v => (v == null || !Number.isFinite(v) ? "—" : String(Math.round(v)));

// Sakit okean (America/Los_Angeles) gününün başlanğıcı (UTC ms): Instagram günü.
function ptGunBasi(ms) {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: "America/Los_Angeles", hourCycle: "h23", hour: "2-digit", minute: "2-digit", second: "2-digit" })
    .formatToParts(new Date(ms)).map(x => [x.type, x.value]));
  return Math.floor(ms / 1000) * 1000 - ((Number(p.hour) % 24) * 3600 + Number(p.minute) * 60 + Number(p.second)) * 1000;
}
const bakuGunBasi = ms => Math.floor((ms + 4 * 3600e3) / DAY) * DAY - 4 * 3600e3;

// total_value cavabı → { v, b: { FOLLOWER: 3, NON_FOLLOWER: 1 } }
function totalValue(res, name) {
  const m = (res?.data || []).find(x => x?.name === name);
  const tv = m?.total_value;
  if (!tv || !Number.isFinite(Number(tv.value))) return null;
  const b = {};
  for (const r of tv.breakdowns?.[0]?.results || []) b[(r.dimension_values || []).join("/") || "?"] = Number(r.value) || 0;
  return { v: Number(tv.value), b };
}

function grafik(env, f) {
  const G = `https://graph.facebook.com/${env.FB_GRAPH_VERSION || "v27.0"}/`;
  let say = 0;
  const get = async (p, q, tok) => {
    const u = new URL(G + p);
    for (const [k, v] of Object.entries(q || {})) u.searchParams.set(k, v);
    u.searchParams.set("access_token", tok);
    say++;
    try { return await (await f(u.toString(), { signal: AbortSignal.timeout(20000) })).json(); }
    catch (e) { return { error: { message: String(e?.name || "şəbəkə") } }; }
  };
  return { get, say: () => say };
}
const xeta = (r, tok) => (r?.error ? String(r.error.message || JSON.stringify(r.error)).split(tok || "\0").join("***").slice(0, 160) : "");

// Açar → səhifə açarı və Instagram hesabı.
async function hesab(env, g) {
  const pg = await g.get(encodeURIComponent(env.FB_PAGE_ID), { fields: "access_token,instagram_business_account" }, env.FB_PAGE_TOKEN);
  const PT = pg?.access_token || env.FB_PAGE_TOKEN;
  if (pg?.access_token && env.GITHUB_ACTIONS) console.log(`::add-mask::${pg.access_token}`);
  const ig = /^\d{5,25}$/.test(String(env.IG_USER_ID || "")) ? env.IG_USER_ID : String(pg?.instagram_business_account?.id || "");
  return { PT, ig, e: ig ? "" : xeta(pg, env.FB_PAGE_TOKEN) || "Instagram hesabı tapılmadı" };
}

// follower_count: son `gun` günün gündəlik yeni izləyicisi [{ gun: "2026-11-30", v }] (gun — Instagram gününün başlanğıc tarixi).
async function izleyiciSeriyasi(g, ig, PT, now, gun = 29) {
  const until = Math.floor(ptGunBasi(now) / 1000), since = until - gun * 86400;
  const r = await g.get(`${encodeURIComponent(ig)}/insights`, { metric: "follower_count", period: "day", since: String(since), until: String(until) }, PT);
  const vals = (r?.data || []).find(x => x?.name === "follower_count")?.values || [];
  return { e: xeta(r, PT), list: vals.map(x => ({ gun: new Date(Date.parse(x.end_time) - DAY).toISOString().slice(0, 10), v: Number(x.value) })).filter(x => Number.isFinite(x.v)) };
}

// Bir pəncərə [since, until) üçün GUN_METRIKA (alınmayan metrika `olu`-ya yazılır, sonrakı pəncərələrdə soruşulmur).
// Sorğu qənaəti (2026-12-01: tam ölçü ~230 sorğu idi, Meta tətbiqin saatlıq həddi — «(#4) Application request limit reached» — paylaşımla
// ortaqdır): bölgüsüz metrikalar bir sorğuda; alınmasa tək-tək.
async function pencere(g, ig, PT, since, until, olu, metrika = GUN_METRIKA) {
  const row = {};
  const sade = metrika.filter(([m, bd]) => !bd && !olu[m]).map(([m]) => m);
  if (sade.length > 1) {
    const r = await g.get(`${encodeURIComponent(ig)}/insights`, { metric: sade.join(","), metric_type: "total_value", period: "day", since: String(Math.floor(since / 1000)), until: String(Math.floor(until / 1000)) }, PT);
    if (!r?.error) for (const m of sade) { const tv = totalValue(r, m); if (tv) row[m] = tv; else olu[m] = "boş cavab"; }
  }
  for (const [m, bd] of metrika) {
    if (row[m]) continue;
    if (olu[m]) continue;
    const q = { metric: m, metric_type: "total_value", period: "day", since: String(Math.floor(since / 1000)), until: String(Math.floor(until / 1000)) };
    if (bd) q.breakdown = bd;
    let r = await g.get(`${encodeURIComponent(ig)}/insights`, q, PT);
    if (r?.error && bd) { delete q.breakdown; r = await g.get(`${encodeURIComponent(ig)}/insights`, q, PT); }
    const tv = totalValue(r, m);
    if (tv) row[m] = tv; else olu[m] = xeta(r, PT) || "boş cavab";
  }
  return row;
}

// Pəncərə jurnalı (state.pn: paylaşım anı → { n, tur, q }) — Instagram mediasının növü (paylaşım anı ± 20 dəq).
function novu(state, ts, mediaType) {
  const video = mediaType === "REELS" || mediaType === "VIDEO";
  if (!video) return "şəkil/kart/link";           // link/kart postu video jurnalına düşmür (vaxtı təsadüfən yaxın ola bilər)
  const t = Date.parse(ts) / 1000;
  let best = null;
  for (const [k, o] of Object.entries(state?.pn || {})) {
    if (!(o?.n || []).includes("instagram")) continue;
    const d = Math.abs(Number(k) - t);
    if (d <= 1200 && (!best || d < best.d)) best = { d, tur: o.q ? "qaynar" : String(o.tur || "xeber") };
  }
  if (best) return best.tur;
  return "Reels (jurnalda yoxdur)";
}

// Bu media növü üçün metrika dəstəklənmir (#100 «metric»): sonrakı medialarda soruşulmur. Başqa xəta (məs. hekayəni az adam görüb)
// yalnız həmin mediaya aiddir.
const desteklenmir = r => Number(r?.error?.code) === 100 && /metric/i.test(String(r?.error?.message || ""));
async function mediaStat(g, id, PT, mlist, olu) {
  const out = {}, list = mlist.filter(m => !olu[m]);
  if (!list.length) return out;
  const r = await g.get(`${encodeURIComponent(id)}/insights`, { metric: list.join(",") }, PT);
  if (r?.error) {
    if (!desteklenmir(r)) { out.e = xeta(r, PT); return out; }
    for (const m of list) {                           // biri dəstəklənmirsə hamısı düşür — tək-tək
      const r1 = await g.get(`${encodeURIComponent(id)}/insights`, { metric: m }, PT);
      const v = (r1?.data || []).find(x => x?.name === m)?.values?.[0]?.value;
      if (Number.isFinite(Number(v))) out[m] = Number(v);
      else if (desteklenmir(r1)) olu[m] = xeta(r1, PT);
      else out.e = xeta(r1, PT) || "boş";
    }
    return out;
  }
  for (const x of r?.data || []) { const v = x?.values?.[0]?.value ?? x?.total_value?.value; if (Number.isFinite(Number(v))) out[x.name] = Number(v); }
  return out;
}

// İzləyici sayının öz tarixçəsi (keş: .ig-izleyici/tarix.json): Meta follower_count və follows_and_unfollows-u 100-dən az izləyicili
// hesaba vermir (2026-12-01: 46 izləyici, cavab boşdur), ona görə gündəlik artım öz ölçümüzdən — hər işdə followers_count yazılır.
function tarixYaz(tarix, now, izleyici, gun = 120) {
  const t = (Array.isArray(tarix) ? tarix : []).filter(x => Number.isFinite(x?.t) && Number.isFinite(x?.n) && now - x.t < gun * DAY);
  if (Number.isFinite(izleyici)) t.push({ t: now, n: izleyici });
  return t.sort((a, b) => a.t - b.t);
}
// Bakı günləri üzrə: günün son ölçüsü və əvvəlki ölçüdən fərq.
function tarixCedveli(tarix) {
  const gun = {};
  for (const x of tarix) gun[new Date(x.t + 4 * 3600e3).toISOString().slice(0, 10)] = x;
  const g = Object.entries(gun);
  return g.map(([d, x], i) => ({ gun: d, n: x.n, t: x.t, ferq: i ? x.n - g[i - 1][1].n : null }));
}

// Tam ölçü. tam=false: gündəlik hesabat üçün qısa (hesab, seriya, dünən və bu gün).
async function olc({ env = process.env, f = globalThis.fetch, now = Date.now(), state = {}, tarix = [], tam = true, gunSay = 14, mediaGun = 3 } = {}) {
  const out = { at: now, xeta: [], olu: {}, hesab: null, seriya: [], gunler: [], buGun: null, media: [], hekaye: [], tarix: [] };
  if (!env.FB_PAGE_TOKEN || !env.FB_PAGE_ID) { out.xeta.push("FB_PAGE_TOKEN/FB_PAGE_ID yoxdur"); return out; }
  const g = grafik(env, f);
  const { PT, ig, e } = await hesab(env, g);
  if (!ig) { out.xeta.push(e); return out; }
  const pr = await g.get(encodeURIComponent(ig), { fields: "username,followers_count,follows_count,media_count,website" }, PT);
  out.hesab = pr?.error ? null : { ad: pr.username || "", izleyici: Number(pr.followers_count), media: Number(pr.media_count), website: pr.website || "" };
  if (pr?.error) out.xeta.push(`hesab oxunmadı: ${xeta(pr, PT)}`);
  out.tarix = tarixYaz(tarix, now, out.hesab?.izleyici);
  const s = await izleyiciSeriyasi(g, ig, PT, now);
  out.seriya = s.list;
  if (s.e) out.xeta.push(`follower_count: ${s.e}`);
  const bas = ptGunBasi(now);
  const gunler = tam ? gunSay : 1;
  for (let i = gunler; i >= 1; i--) {
    const a = ptGunBasi(bas - (i - 1) * DAY - 1);   // DST-də gün 23/25 saat ola bilər
    const b = i === 1 ? bas : ptGunBasi(bas - (i - 2) * DAY - 1);
    out.gunler.push({ gun: new Date(a).toISOString().slice(0, 10), since: a, until: b, ...(await pencere(g, ig, PT, a, b, out.olu)) });
  }
  out.buGun = { since: bas, until: now, saat: (now - bas) / 3600e3, ...(await pencere(g, ig, PT, bas, now, out.olu)) };
  if (!tam) { out.sorgu = g.say(); return out; }

  // Son mediaGun günün postları
  const sinir = now - mediaGun * DAY, molu = {};
  let url = `${encodeURIComponent(ig)}/media`, q = { fields: "id,caption,media_product_type,media_type,timestamp,permalink,like_count,comments_count", limit: "100" };
  const list = [];
  for (let sehife = 0; sehife < 4 && url; sehife++) {
    const r = await g.get(url, q, PT);
    if (r?.error) { out.xeta.push(`media: ${xeta(r, PT)}`); break; }
    const d = r?.data || [];
    list.push(...d.filter(m => Date.parse(m.timestamp) >= sinir));
    const after = r?.paging?.cursors?.after;
    if (!after || !d.length || Date.parse(d.at(-1).timestamp) < sinir) break;
    q = { ...q, after };
  }
  // Statistika ən yeni IG_ARTIM_MEDIA (40) post üçün və ümumi büdcə IG_ARTIM_MAX (130) sorğu içində; qalanı sayılır, statistikasız.
  const mMax = Number(env.IG_ARTIM_MEDIA) || 40, bMax = Number(env.IG_ARTIM_MAX) || 130;
  for (const [k, m] of list.entries()) {
    const tip = m.media_product_type === "REELS" ? "REELS" : m.media_type;
    const st = k < mMax && g.say() < bMax ? await mediaStat(g, m.id, PT, [...MEDIA_METRIKA, ...MEDIA_ELAVE], (molu[tip] ||= {})) : {};
    out.media.push({ id: m.id, ts: m.timestamp, tip, tur: novu(state, m.timestamp, tip), title: String(m.caption || "").split("\n")[0].slice(0, 70), link: m.permalink || "",
      likes: m.like_count ?? null, comments: m.comments_count ?? null, ...st });
  }
  // Cari hekayələr (son 24 saat)
  const st = await g.get(`${encodeURIComponent(ig)}/stories`, { fields: "id,media_type,timestamp,permalink", limit: "100" }, PT);
  if (st?.error) out.xeta.push(`hekayələr: ${xeta(st, PT)}`);
  const holu = {};
  for (const h of (st?.data || []).slice(0, 10)) if (g.say() < bMax) out.hekaye.push({ id: h.id, ts: h.timestamp, ...(await mediaStat(g, h.id, PT, [...MEDIA_METRIKA, ...MEDIA_ELAVE], holu)) });
  for (const [tip, o] of Object.entries(molu)) for (const [m, e] of Object.entries(o)) out.olu[`${tip} ${m}`] = e;
  for (const [m, e] of Object.entries(holu)) out.olu[`STORY ${m}`] = e;
  out.sorgu = g.say();
  out.hekayeCemi = (st?.data || []).length;
  return out;
}

const fv = (row, m, k) => (k ? row?.[m]?.b?.[k] : row?.[m]?.v);
const izlemeyenPay = row => { const r = row?.reach; if (!r) return null; const nf = r.b?.NON_FOLLOWER; return Number.isFinite(nf) && r.v ? Math.round(nf / r.v * 100) : null; };

// Abunə çağırışının A/B qolu — video-xeber.cjs cagirisQolu ilə eyni qayda: Instagram günü (Sakit okean tarixi) cüt — çağırışlı, tək —
// çağırışsız. Reels-in öz statistikasında izləmə və profil ziyarəti yoxdur (Meta #100), ona görə müqayisə hesabın gündəlik rəqəmi ilədir.
// Sınaq 2026-12-02-dən (çağırış 2026-12-01-də birləşdi — ilk tam Instagram günü). VIDEO_CAGIRIS dəyişəndə qol tarixi burada yazılmır.
const AB_BAS = "2026-12-02";
const qol = gun => (gun >= AB_BAS ? (Math.round(Date.parse(gun) / DAY) % 2 === 0 ? "çağırış" : "yox") : null);
// İzləyici fərqi [since, until]: hər ucuna ən yaxın öz ölçümüz (≤ 3 saat aralı; ig-izleyici.yml hər 2 saatdan bir yazır).
function tarixFerqi(tarix, since, until) {
  const yaxin = t => { let b = null; for (const x of tarix || []) { const d = Math.abs(x.t - t); if (d <= 3 * 3600e3 && (!b || d < b.d)) b = { d, n: x.n }; } return b ? b.n : null; };
  const a = yaxin(since), b = yaxin(until);
  return a != null && b != null ? b - a : null;
}
function abNetice(o) {
  const q = {};
  for (const r of o.gunler || []) {
    const k = qol(r.gun), re = fv(r, "reach"), pv = fv(r, "profile_views");
    if (!k || !Number.isFinite(re) || !Number.isFinite(pv)) continue;
    const s = (q[k] ||= { gun: 0, reach: 0, pv: 0, izl: 0, izlGun: 0 });
    s.gun++; s.reach += re; s.pv += pv;
    const f = tarixFerqi(o.tarix, r.since, r.until);
    if (f != null) { s.izl += f; s.izlGun++; }
  }
  return q;
}
const promil = s => (s && s.reach ? (s.pv / s.reach * 1000).toFixed(2) : "—");

// Gündəlik hesabat üçün qısa sətir.
function setir(o) {
  if (!o.hesab && !o.seriya.length) return `Instagram abunəçi: ölçülmədi (${o.xeta.join("; ") || "cavab yoxdur"}).`;
  const tc = tarixCedveli(o.tarix || []), son = tc.at(-1), evvel = tc.at(-2);
  const tx = son && evvel ? `, öz ölçümüz: ${evvel.n} (${baku(evvel.t)}) → ${son.n} (${baku(son.t)}), fərq ${son.n - evvel.n >= 0 ? "+" : ""}${son.n - evvel.n}`
    : ", öz ölçümüz: ilk ölçü (fərq növbəti gündən)";
  const fs = o.seriya.at(-1), evv = o.seriya.slice(-15, -1).map(x => x.v);
  const fc = fs ? `; follower_count ${fs.gun}: +${fs.v} (14 günün ortası +${evv.length ? (sum(evv) / evv.length).toFixed(1) : "—"})`
    : "; follower_count və izlədi/çıxdı: Meta 100-dən az izləyicili hesaba vermir";
  const d = o.gunler.at(-1), ab = abNetice(o);
  const abS = ab["çağırış"] || ab.yox ? `; A/B profil baxışı / 1000 əhatə: çağırışlı ${promil(ab["çağırış"])} (${ab["çağırış"]?.gun || 0} gün), çağırışsız ${promil(ab.yox)} (${ab.yox?.gun || 0} gün)` : "";
  return `Instagram abunəçi: ${n(o.hesab?.izleyici)}${tx}${fc}; Instagram günü ${d?.gun || "—"}: profil baxışı ${n(fv(d, "profile_views"))}, əhatə ${n(fv(d, "reach"))} (izləməyən ${n(izlemeyenPay(d))}%), profil keçidi ${n(fv(d, "profile_links_taps"))}${abS}.`;
}

function cedvel(o) {
  const L = ["## Instagram abunəçi artımı", "", `Ölçü: ${baku(o.at)} Bakı. Instagram günü Sakit okean vaxtı ilə (${new Date(ptGunBasi(o.at)).toISOString().slice(11, 16)} UTC-dən) başlayır; «bu gün» natamamdır.`, ""];
  if (o.hesab) L.push(`Hesab: @${o.hesab.ad}, izləyici ${n(o.hesab.izleyici)}, media ${n(o.hesab.media)}, bio keçidi: ${o.hesab.website || "—"}`, "");
  for (const e of o.xeta) L.push(`- ⚠️ ${e}`);
  const olu = Object.entries(o.olu || {});
  if (olu.length) L.push(...olu.map(([m, e]) => `- ℹ️ \`${m}\` alınmadı: ${e}`), "");
  L.push(setir(o), "");
  const tc = tarixCedveli(o.tarix || []);
  if (tc.length > 1) L.push("### İzləyici sayı (öz ölçümüz, Bakı günü — günün son ölçüsü)", "", "| Gün | İzləyici | Fərq |", "|---|---:|---:|", ...tc.slice(-30).map(x => `| ${x.gun} | ${x.n} | ${x.ferq == null ? "—" : (x.ferq >= 0 ? "+" : "") + x.ferq} |`), "");
  if (o.seriya.length) {
    L.push("### Gündəlik yeni izləyici (follower_count, Instagram günü)", "", "| Gün | Yeni |", "|---|---:|", ...o.seriya.map(x => `| ${x.gun} | ${x.v} |`), "");
    const evvel = o.seriya.slice(-15, -1).map(x => x.v);
    if (evvel.length) L.push(`Son gün (${o.seriya.at(-1).gun}): ${o.seriya.at(-1).v}; ondan əvvəlki ${evvel.length} günün ortası ${(sum(evvel) / evvel.length).toFixed(1)}, ən az ${Math.min(...evvel)}, ən çox ${Math.max(...evvel)}.`, "");
  }
  const sat = (ad, r, q) => `| ${ad} | ${n(fv(r, "follows_and_unfollows", "FOLLOWER"))} | ${n(fv(r, "follows_and_unfollows", "NON_FOLLOWER"))} | ${n(fv(r, "reach"))} | ${n(izlemeyenPay(r))}% | ${n(fv(r, "profile_views"))} | ${n(fv(r, "profile_links_taps"))} | ${n(fv(r, "website_clicks"))} | ${n(fv(r, "accounts_engaged"))} | ${q || "—"} |`;
  L.push("### Gündəlik göstəricilər (total_value)", "", "İzlədi = follows_and_unfollows FOLLOWER, çıxdı = NON_FOLLOWER. İzləməyən payı = reach-in NON_FOLLOWER hissəsi.", "",
    "| Gün | İzlədi | Çıxdı | Əhatə | İzləməyən payı | Profil baxışı | Profil keçidi | Sayt kliki | Fəal hesab | Çağırış (A/B) |", "|---|---:|---:|---:|---:|---:|---:|---:|---:|---|");
  for (const r of o.gunler) L.push(sat(r.gun, r, qol(r.gun)));
  if (o.buGun) L.push(sat(`bu gün (${o.buGun.saat.toFixed(1)} saat)`, o.buGun, qol(new Date(o.buGun.since).toISOString().slice(0, 10))));
  const ab = abNetice(o);
  if (ab["çağırış"] || ab.yox) {
    L.push("", `### Abunə çağırışı A/B (${AB_BAS}-dən; Instagram günü cüt — videoda və mətndə çağırış, tək — yoxdur)`, "",
      "| Qol | Tam gün | Əhatə | Profil baxışı | Profil baxışı / 1000 əhatə | İzləyici artımı (öz sayğac) |", "|---|---:|---:|---:|---:|---:|");
    for (const k of ["çağırış", "yox"]) { const s = ab[k]; L.push(`| ${k} | ${s?.gun || 0} | ${n(s?.reach)} | ${n(s?.pv)} | ${promil(s)} | ${s?.izlGun ? `${s.izl >= 0 ? "+" : ""}${s.izl} (${s.izlGun} gün)` : "—"} |`); }
    L.push("", "Nəticə hər qolda ən azı 3 tam gün olanda oxunur (7 gün). Günlər arasında əhatə 2 dəfəyə qədər dəyişir — bir günün fərqi sübut deyil.");
  }
  const ort = (m, k) => { const a = o.gunler.map(r => fv(r, m, k)).filter(Number.isFinite); return a.length ? sum(a) / a.length : null; };
  if (o.gunler.length && o.buGun) {
    const h = o.buGun.saat / 24, mq = (m, k) => { const a = ort(m, k), b = fv(o.buGun, m, k); return `${n(b)} (gözlənən ~${a == null ? "—" : Math.round(a * h)})`; };
    L.push("", `Bu gün ${o.buGun.saat.toFixed(1)} saatda — izlədi ${mq("follows_and_unfollows", "FOLLOWER")}, çıxdı ${mq("follows_and_unfollows", "NON_FOLLOWER")}, əhatə ${mq("reach")}, profil baxışı ${mq("profile_views")} (gözlənən = ${o.gunler.length} günün ortası × keçən saat payı).`);
  }
  if (o.media.length) {
    const gunu = ts => new Date(ptGunBasi(Date.parse(ts))).toISOString().slice(0, 10);
    const qrup = {};
    for (const m of o.media) (qrup[`${gunu(m.ts)}|${m.tur}`] ||= []).push(m);
    L.push("", "### Postlar növ üzrə (Instagram günü)", "", "| Gün | Növ | Say | Əhatə (median) | Baxış (median) | Əhatə (cəm) | İzləmə (cəm) |", "|---|---|---:|---:|---:|---:|---:|");
    for (const [k, a] of Object.entries(qrup).sort((x, y) => (x[0] < y[0] ? 1 : -1))) {
      const [gun, tur] = k.split("|");
      L.push(`| ${gun} | ${tur} | ${a.length} | ${n(med(a.map(x => x.reach)))} | ${n(med(a.map(x => x.views)))} | ${n(sum(a.map(x => x.reach)))} | ${a.some(x => Number.isFinite(x.follows)) ? n(sum(a.map(x => x.follows))) : "—"} |`);
    }
    L.push("", "<details><summary>Hər post</summary>", "", "| Vaxt (Bakı) | Növ | Post | Əhatə | Baxış | Bəyənmə |", "|---|---|---|---:|---:|---:|");
    for (const m of o.media) L.push(`| ${baku(Date.parse(m.ts))} | ${m.tur} | ${m.link ? `[${m.title.replace(/\|/g, "/") || m.id}](${m.link})` : m.id} | ${n(m.reach)} | ${n(m.views)} | ${n(m.likes)} |`);
    L.push("", "</details>");
  }
  L.push("", `### Hekayələr (son 24 saat): ${o.hekayeCemi ?? o.hekaye.length}${o.hekayeCemi > o.hekaye.length ? ` (statistika ilk ${o.hekaye.length}-də)` : ""}`);
  if (o.hekaye.length) L.push("", `Əhatə median ${n(med(o.hekaye.map(x => x.reach)))}, cəm ${n(sum(o.hekaye.map(x => x.reach)))}; izləmə cəm ${o.hekaye.some(x => Number.isFinite(x.follows)) ? n(sum(o.hekaye.map(x => x.follows))) : "—"}; profil ziyarəti cəm ${o.hekaye.some(x => Number.isFinite(x.profile_visits)) ? n(sum(o.hekaye.map(x => x.profile_visits))) : "—"}; statistikası alınmayan ${o.hekaye.filter(x => x.e).length}${o.hekaye.find(x => x.e) ? ` («${o.hekaye.find(x => x.e).e.slice(0, 100)}»)` : ""}.`);
  L.push("", `Graph sorğusu: ${o.sorgu ?? "—"}.`);
  return L.join("\n") + "\n";
}

async function main() {
  const env = process.env;
  let state = {};
  try { state = JSON.parse(fs.readFileSync(env.VIDEO_STATE || ".sosial-video/state.json", "utf8")) || {}; } catch {}
  const yol = env.IG_TARIX || ".ig-izleyici/tarix.json";
  let tarix = [];
  try { tarix = JSON.parse(fs.readFileSync(yol, "utf8")); } catch {}
  // «izleyici» rejimi (ig-izleyici.yml, hər 2 saatdan bir): yalnız followers_count tarixçəyə yazılır — 2 sorğu.
  if (process.argv[2] === "izleyici") {
    const g = grafik(env, globalThis.fetch), { PT, ig, e } = await hesab(env, g);
    const pr = ig ? await g.get(encodeURIComponent(ig), { fields: "followers_count" }, PT) : null;
    const say = Number(pr?.followers_count);
    if (!Number.isFinite(say)) { console.log(`ig-artim: izləyici sayı alınmadı (${e || xeta(pr, PT) || "boş"})`); return; }
    const t = tarixYaz(tarix, Date.now(), say);
    fs.mkdirSync(require("path").dirname(yol), { recursive: true });
    fs.writeFileSync(yol, JSON.stringify(t));
    console.log(`ig-artim: izləyici ${say} (tarixçədə ${t.length} ölçü)`);
    return;
  }
  const o = await olc({ env, state, tarix });
  if (o.hesab) { fs.mkdirSync(require("path").dirname(yol), { recursive: true }); fs.writeFileSync(yol, JSON.stringify(o.tarix)); }
  const text = cedvel(o);
  console.log(text);
  if (env.GITHUB_STEP_SUMMARY) fs.appendFileSync(env.GITHUB_STEP_SUMMARY, text);
  fs.writeFileSync("ig-artim.json", JSON.stringify(o, null, 1));
}

module.exports = { ptGunBasi, bakuGunBasi, totalValue, novu, olc, setir, cedvel, tarixYaz, tarixCedveli, qol, abNetice, tarixFerqi, AB_BAS, GUN_METRIKA };
if (require.main === module) main().catch(e => { console.error(`ig-artim: ${String(e?.message || e).slice(0, 300)}`); process.exitCode = 1; });
