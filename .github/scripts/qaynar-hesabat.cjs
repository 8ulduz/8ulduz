// Qaynar hadisə: rəqiblərlə gündəlik müqayisə (sahib, 2026-11-29: «İstənilən vaxt 1-cilər arasında olmalıyıq»). İş axını:
// .github/workflows/qaynar-hesabat.yml (gündə bir, əl ilə də). YALNIZ OXUYUR: heç nə paylaşmır, main-ə yazmır.
//
// Bizim tərəf: sosial-video keşinin state.qv-si (qaynar hadisənin videosu: ilk xəbər, siqnal, paylaşım anı; sosial-video.cjs paylas).
// Rəqiblər: Instagram Business Discovery, hər hesabın son 50 mediası — hesab başına bir sorğu (kvota: gündə 5 sorğu). Eyni hadisə:
// başlıq/izah kökləri (social.cjs topicOf) ən az 3 ortaq söz və 1 ortaq ad, ilk xəbərdən 2 saat əvvəl – 24 saat sonra.
// Nəticə: jurnal, işin xülasəsi (GITHUB_STEP_SUMMARY) və qaynar-hesabat.json (artefakt).
"use strict";
const fs = require("fs");
const S = require("./social.cjs");

const HESABLAR = ["oxuaz", "247press.media", "baku.ws_official", "qafqazinfo_az", "protokolaz"];
const SAHE = "id,caption,media_product_type,permalink,timestamp";
const baku = t => new Date(t + 4 * 3600e3).toISOString().slice(5, 16).replace("T", " ");
const ortaq = (a, b) => a.filter(x => b.includes(x)).length;

// Rəqibin mediası hadisəyə uyğundurmu: kökləri başlıq/izahla (topicOf) müqayisə.
function eyni(qv, m) {
  const cap = String(m.caption || ""), x = S.topicOf({ title: qv.title, summary: "" }, 0), y = S.topicOf({ title: cap.split("\n")[0].slice(0, 200), summary: cap.slice(0, 600) }, 0);
  const sozler = ortaq(x.words, y.words), adlar = ortaq(x.names, y.words);
  return sozler >= 3 && adlar >= 1;
}

// Hər qaynar hadisə üçün: bizim paylaşım və hər rəqibin ilk Reels-i (dəqiqə ilk xəbərdən), yerimiz.
function muqayise(qv, medialar) {
  const rows = [];
  for (const [id, q] of Object.entries(qv || {})) {
    const ilk = Date.parse(q.ilk), biz = Number(q.t) * 1000;
    if (!Number.isFinite(ilk) || !Number.isFinite(biz)) continue;
    const r = { id, title: q.title, ilk, siqnal: Date.parse(q.siqnal), biz, bizDeq: Math.round((biz - ilk) / 60e3), reqib: {} };
    for (const [u, list] of Object.entries(medialar)) {
      if (!Array.isArray(list)) { r.reqib[u] = { xeta: String(list?.xeta || "oxunmadı") }; continue; }
      const uy = list.filter(m => m.media_product_type === "REELS" && Number.isFinite(Date.parse(m.timestamp)))
        .map(m => ({ ...m, at: Date.parse(m.timestamp) })).filter(m => m.at >= ilk - 2 * 3600e3 && m.at <= ilk + 24 * 3600e3 && eyni(q, m))
        .sort((a, b) => a.at - b.at)[0];
      r.reqib[u] = uy ? { at: uy.at, deq: Math.round((uy.at - ilk) / 60e3), link: uy.permalink || "" } : null;
    }
    const vaxtlar = Object.values(r.reqib).filter(x => x && Number.isFinite(x.at)).map(x => x.at);
    r.yer = 1 + vaxtlar.filter(t => t < biz).length;
    r.cemi = 1 + vaxtlar.length;
    rows.push(r);
  }
  return rows.sort((a, b) => b.ilk - a.ilk);
}

function cedvel(rows) {
  const L = ["### Qaynar hadisə: bizim video və rəqiblərin ilk Reels-i (dəqiqə — hadisənin ilk xəbərindən)", "",
    `| Hadisə | İlk xəbər (Bakı) | Biz | ${HESABLAR.join(" | ")} | Yerimiz |`, `|---|---|---:|${HESABLAR.map(() => "---:").join("|")}|---|`];
  for (const r of rows) {
    const c = u => { const x = r.reqib[u]; return x == null ? "yoxdur" : x.xeta ? "oxunmadı" : String(x.deq); };
    L.push(`| ${r.title.replace(/\|/g, "/").slice(0, 70)} | ${baku(r.ilk)} | ${r.bizDeq} | ${HESABLAR.map(c).join(" | ")} | ${r.yer}/${r.cemi} |`);
  }
  if (!rows.length) L.push("| son 3 gündə qaynar hadisə videosu yoxdur | | | " + HESABLAR.map(() => "").join(" | ") + " | |");
  const ilk = rows.filter(r => r.yer === 1).length;
  L.push("", rows.length ? `Birinci: ${ilk}/${rows.length}. «yoxdur» — rəqib bu hadisənin Reels-ini 24 saatda verməyib (və ya son 50 mediasında deyil).` : "");
  return L.join("\n") + "\n";
}

async function medialar(env, f) {
  const G = `https://graph.facebook.com/${env.FB_GRAPH_VERSION || "v27.0"}/`, tok = env.FB_PAGE_TOKEN;
  const get = async (p, q) => { const u = new URL(G + p); for (const [k, v] of Object.entries(q)) u.searchParams.set(k, v); u.searchParams.set("access_token", tok);
    try { return await (await f(u, { signal: AbortSignal.timeout(20000) })).json(); } catch (e) { return { error: { message: e?.name || "şəbəkə" } }; } };
  let ig = /^\d{5,25}$/.test(String(env.IG_USER_ID || "")) ? env.IG_USER_ID : "";
  if (!ig && env.FB_PAGE_ID) ig = String((await get(encodeURIComponent(env.FB_PAGE_ID), { fields: "instagram_business_account" }))?.instagram_business_account?.id || "");
  const out = {};
  for (const u of HESABLAR) {
    if (!ig) { out[u] = { xeta: "Instagram hesabı tapılmadı" }; continue; }
    const j = await get(encodeURIComponent(ig), { fields: `business_discovery.username(${u}){media.limit(50){${SAHE}}}` });
    out[u] = j?.error ? { xeta: String(j.error.message || "").split(tok || "\0").join("***").slice(0, 160) } : j?.business_discovery?.media?.data || [];
  }
  return out;
}

// --- Hesab videoları: platformanın xəbərdarlığı və silinmə (video-hesab.cjs; koordinator, 2026-11-29) ------------------------------
// API-dən oxunan siqnallar (iş 46248506485): Instagram media copyright_check_information {status, matches_found}; Facebook video status
// {video_status, publishing_phase}. Facebook-un müəllif hüququ API-si (copyright_monitoring_status) səhifəyə açıq deyil; TikTok qaralamadır.
// ig, fb: Graph cavabı (və ya null — nömrə yoxdur) → xəbərdarlıqlar.
function siqnalHokmu(ig, fb) {
  const out = [];
  const yox = r => r?.error && (Number(r.error.code) === 100 || /does not exist|nonexisting|Unsupported get request/i.test(String(r.error.message || "")));
  if (ig) {
    if (yox(ig)) out.push("Instagram: video tapılmadı (silinib?)");
    else if (ig.error) out.push(`Instagram: oxunmadı (${String(ig.error.message || "").slice(0, 80)})`);
    else if (ig.copyright_check_information?.status?.matches_found === true) out.push("Instagram: müəllif hüququ uyğunluğu tapılıb");
  }
  if (fb) {
    if (yox(fb)) out.push("Facebook: video tapılmadı (silinib?)");
    else if (fb.error) out.push(`Facebook: oxunmadı (${String(fb.error.message || "").slice(0, 80)})`);
    else if (fb.status?.video_status && fb.status.video_status !== "ready") out.push(`Facebook: video_status «${fb.status.video_status}»`);
  }
  return out;
}
async function hesabSiqnal(sx, env, f = globalThis.fetch) {
  const G = `https://graph.facebook.com/${env.FB_GRAPH_VERSION || "v27.0"}/`;
  const get = async (p, q, tok) => { const u = new URL(G + p); for (const [k, v] of Object.entries(q)) u.searchParams.set(k, v); u.searchParams.set("access_token", tok);
    try { return await (await f(u, { signal: AbortSignal.timeout(20000) })).json(); } catch (e) { return { error: { message: e?.name || "şəbəkə" } }; } };
  const pg = await get(encodeURIComponent(env.FB_PAGE_ID), { fields: "access_token" }, env.FB_PAGE_TOKEN);
  const PT = pg?.access_token || env.FB_PAGE_TOKEN;
  if (pg?.access_token && env.GITHUB_ACTIONS) console.log(`::add-mask::${pg.access_token}`);
  const rows = [];
  for (const [id, s] of Object.entries(sx || {}).filter(([, s]) => s?.tur === "hesab")) {
    const ig = s.ids?.instagram ? await get(encodeURIComponent(s.ids.instagram), { fields: "copyright_check_information" }, PT) : null;
    const fb = s.ids?.facebook ? await get(encodeURIComponent(s.ids.facebook), { fields: "status" }, PT) : null;
    rows.push({ id, title: s.title, t: s.t, xeber: siqnalHokmu(ig, fb) });
  }
  return rows;
}

// Sahibə Telegram xəbərdarlığı: SAHIB_TELEGRAM (sahibin bota yazdığı şəxsi söhbətin nömrəsi) və TELEGRAM_BOT_TOKEN verilibsə.
// Xəbər kanalına (TELEGRAM_CHAT) daxili xəbərdarlıq yazılmır.
async function sahibeYaz(env, text, f = globalThis.fetch) {
  if (!env.SAHIB_TELEGRAM || !env.TELEGRAM_BOT_TOKEN) { console.log("qaynar-hesabat: SAHIB_TELEGRAM verilməyib — Telegram xəbərdarlığı yoxdur (iş qırmızıdır)"); return false; }
  try {
    const r = await f(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/sendMessage`, { method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ chat_id: env.SAHIB_TELEGRAM, text, disable_web_page_preview: true }), signal: AbortSignal.timeout(15000) });
    return r.ok;
  } catch { return false; }
}

// Saatbasaat paylaşım (sahib, 2026-11-29: «saatda instaqram azı 3 çoxu 4 video. facebook 2»): son 24 saatın Bakı saatları (08–23) üzrə
// Instagram və Facebook videoları (sosial-video keşi: state.instagram, state.facebook) və hədəfə çatmayan saatın səbəbi — o saatın boş
// pəncərələri (state.pn: «namizəd yoxdur», hansı qapı saxladı, son qapıda saxlanan video). Sığorta (state.geri) varsa yazılır.
function saatbasaat(state, now, { igHedef = 3, fbHedef = 2, from = 8, to = 23 } = {}) {
  const sec = now / 1000, saat = t => new Date(Number(t) * 1000 + 4 * 3600e3).getUTCHours();
  const gun = o => Object.values(o || {}).map(Number).filter(t => sec - t < 86400);
  const ig = gun(state.instagram), fb = gun(state.facebook), bos = Object.entries(state.pn || {}).filter(([k, o]) => sec - Number(k) < 86400 && !(o?.n || []).length);
  const L = ["### Saatbasaat paylaşım (son 24 saat, Bakı)", "", `Hədəf: Instagram saatda ${igHedef}–4, Facebook saatda ~${fbHedef} (24 saatda 30 Reels). Cəmi: Instagram ${ig.length}, Facebook ${fb.length}.`, "",
    "| Saat | Instagram | Facebook | Hədəfə çatmayanda səbəb (boş pəncərələr) |", "|---|---|---|---|"];
  let az = 0;
  for (let h = from; h <= to; h++) {
    const i = ig.filter(t => saat(t) === h).length, f = fb.filter(t => saat(t) === h).length;
    const sebeb = i < igHedef ? Object.entries(bos.filter(([k]) => saat(k) === h).reduce((o, [, p]) => ((o[p.s] = (o[p.s] || 0) + 1), o), {}))
      .sort((a, b) => b[1] - a[1]).slice(0, 2).map(([s, n]) => `${String(s).replace(/\|/g, "/").slice(0, 90)}${n > 1 ? ` ×${n}` : ""}`).join("; ") || "pəncərə işləmədi və ya ara/hədd" : "";
    if (i < igHedef) az++;
    L.push(`| ${String(h).padStart(2, "0")}:00 | ${i}${i < igHedef ? " ⚠" : ""} | ${f} | ${sebeb} |`);
  }
  L.push("", `Instagram hədəfinə çatmayan saat: ${az} / ${to - from + 1}.`);
  if (state.geri && sec - Number(state.geri.t) < 86400) L.push(`**Sığorta işləyib** (${baku(Number(state.geri.t) * 1000)}): ${state.geri.net} — ${state.geri.sebeb}. Tezlik 24 saat əvvəlki səviyyədədir (ara 30 dəq, gündə 30).`);
  return L;
}

// Lentdə real kadrlı video payı (sahib, 2026-11-30: «Əsas baxılan real kadrlı videolardır. Bizdə də 90 faizdən çox belə videolar
// olmalıdır, lakin 1 dəqiqəyə»). Lent: Facebook səhifəsinin postları və Instagram lenti (hekayə yox) — ümumi say API-dən (lentSay,
// tixac-paylas.cjs-dəki kimi), bizim videolar pəncərə jurnalından (state.pn). Real kadrlı: hava videosundan başqa hər video (xəbər, kanal,
// dünya, X, hesab — hamısı «real kadr» qapısından keçib). Qalanı: kartlar (tıxac, son dəqiqə), link və şəkil postları, hava videosu.
function lentPayi(state, now, say) {
  const sec = now / 1000;
  const bizim = (net, hava) => Object.entries(state.pn || {}).filter(([k, o]) => sec - Number(k) < 86400 && (o?.n || []).includes(net) && (String(o.tur) === "hava") === hava).length;
  const L = ["### Lentdə real kadrlı video payı (son 24 saat)", "", "Hədəf (sahib, 2026-11-30): ≥ 90%. Kartlar (tıxac, son dəqiqə) əsasən hekayəyə və Telegram-a gedir.", "",
    "| Lent | Bütün postlar | Real kadrlı video | Pay | Hava videosu | Qalan (kart, link, şəkil) |", "|---|---|---|---|---|---|"];
  for (const [ad, net] of [["Instagram", "instagram"], ["Facebook", "facebook"]]) {
    const cem = say?.[net], real = bizim(net, false), hava = bizim(net, true);
    if (!Number.isFinite(cem)) { L.push(`| ${ad} | oxunmadı | ${real} | — | ${hava} | — |`); continue; }
    const pay = cem ? Math.round(real / cem * 100) : 0;
    L.push(`| ${ad} | ${cem} | ${real} | ${pay}%${pay < 90 ? " ⚠" : ""} | ${hava} | ${Math.max(0, cem - real - hava)} |`);
  }
  return L;
}
// Gecikmə (mənbədə çıxandan platformaya; state.pn g) növ üzrə, son 24 saat: median, 90-cı faiz, ən pis (dəqiqə).
function gecikme(state, now) {
  const sec = now / 1000, q = (a, p) => a[Math.min(a.length - 1, Math.floor(p * (a.length - 1) + 0.5))];
  const by = {}, hs = {};
  for (const [k, o] of Object.entries(state.pn || {})) {
    if (sec - Number(k) >= 86400 || !Number.isFinite(o?.g) || !(o.n || []).length) continue;
    const nov = o.q ? "qaynar" : String(o.tur || "xeber");
    if (["hava", "hesab", "maraqli"].includes(nov)) continue;
    (by[nov] ||= []).push(o.g / 60);
    (hs[nov] ||= []).push(o);
  }
  const L = ["### Gecikmə: mənbədə çıxandan platformaya (son 24 saat, dəqiqə)", "", "Hissələr (median): aşkarlama — mənbədə dərc → video işi namizədi ilk görür; gözləmə — ilk görünmə → seçim (fasilə, növbə, qapılar); hazırlıq — seçim → platforma.", "",
    "| Növ | Video | Median | p90 | Ən pis | Aşkarlama | Gözləmə | Hazırlıq |", "|---|---|---|---|---|---|---|---|"];
  const med = (nov, k) => { const a = (hs[nov] || []).map(o => o[k]).filter(Number.isFinite).sort((x, y) => x - y); return a.length ? (q(a, 0.5) / 60).toFixed(1) : "—"; };
  for (const nov of ["qaynar", "xeber", "kanal", "dunya", "x"]) {
    const a = (by[nov] || []).sort((x, y) => x - y);
    L.push(a.length ? `| ${nov} | ${a.length} | ${Math.round(q(a, 0.5))} | ${Math.round(q(a, 0.9))} | ${Math.round(a.at(-1))} | ${med(nov, "ga")} | ${med(nov, "gn")} | ${med(nov, "gh")} |` : `| ${nov} | 0 | — | — | — | — | — | — |`);
  }
  return L;
}
// Lentin ümumi sayı (Facebook postları + Instagram lenti, son 24 saat): { facebook, instagram } — oxunmayan null.
async function lentSay(env, f = globalThis.fetch, now = Date.now()) {
  const G = `https://graph.facebook.com/${env.FB_GRAPH_VERSION || "v27.0"}/`, tok = env.FB_PAGE_TOKEN, since = Math.floor(now / 1000) - 86400;
  if (!tok || !env.FB_PAGE_ID) return { facebook: null, instagram: null };
  const get = async (p, q) => { const u = new URL(G + p); for (const [k, v] of Object.entries(q)) u.searchParams.set(k, v); u.searchParams.set("access_token", tok);
    try { return await (await f(u, { signal: AbortSignal.timeout(20000) })).json(); } catch { return {}; } };
  // İstifadəçi açarından səhifə açarı (Instagram lenti üçün də).
  const pg = await get(encodeURIComponent(env.FB_PAGE_ID), { fields: "access_token,instagram_business_account" });
  const t2 = pg?.access_token || tok, get2 = async (p, q) => { const u = new URL(G + p); for (const [k, v] of Object.entries(q)) u.searchParams.set(k, v); u.searchParams.set("access_token", t2);
    try { return await (await f(u, { signal: AbortSignal.timeout(20000) })).json(); } catch { return {}; } };
  const fb = await get2(`${encodeURIComponent(env.FB_PAGE_ID)}/posts`, { fields: "id", since: String(since), limit: "100" });
  const ig = env.IG_USER_ID || pg?.instagram_business_account?.id || "";
  const im = ig ? await get2(`${encodeURIComponent(ig)}/media`, { fields: "timestamp", limit: "100" }) : null;
  return { facebook: Array.isArray(fb?.data) ? fb.data.length : null, instagram: Array.isArray(im?.data) ? im.data.filter(m => Date.parse(m.timestamp) / 1000 >= since).length : null };
}

// Futbol nəticəsi (sahib, 2026-11-29: «bütün qollar verilsin»): bütün qolları yığılmadığı üçün videosuz qalan matçlar (state.fq).
function futbolSay(state, now) {
  const sec = now / 1000, q = Object.values(state.fq || {}).filter(o => o && sec - Number(o.t) < 86400);
  const L = ["### Futbol nəticələri: bütün qollar yığılmadı (son 24 saat)", "", `Videosuz qalan matç: ${q.length}.`];
  for (const o of q) L.push(`- ${baku(Number(o.t) * 1000)} — ${String(o.title).replace(/\|/g, "/")} (${o.hesab}): ${o.var}/${o.n} qol, ${o.klip} klip`);
  return L;
}

// Uğursuz paylaşım şəbəkə üzrə (koordinator, 2026-12-03), son 24 saat: pəncərə jurnalının x-i (ilk cəhddə xəta ilə alınmayan şəbəkə;
// Facebook növbəsinin ötürməsi xəta deyil, buraya düşmür) və təkrar cəhdin nəticəsi (tk — video-yeniden.yml FB/IG işi, video-sonra.cjs planlayır; ən çox 2 cəhd).
function ugursuzSay(state, now) {
  const sec = now / 1000, by = {};
  for (const [k, o] of Object.entries(state.pn || {})) {
    if (sec - Number(k) >= 86400 || !Array.isArray(o?.x)) continue;
    for (const net of o.x) {
      const b = (by[net] ||= { x: 0, ok: 0, yox: 0, otur: 0, cehdsiz: 0, sebeb: {} }), tk = o.tk?.[net];
      b.x++;
      if (!tk) b.cehdsiz++; else if (tk.ok) b.ok++; else if (tk.s) b.otur++; else b.yox++;
      const e = String(tk?.e || o.xe?.[net] || "səbəb yazılmayıb").replace(/\|/g, "/").replace(/\s+/g, " ").slice(0, 70);
      if (!tk?.ok && !tk?.s) b.sebeb[e] = (b.sebeb[e] || 0) + 1;   // alınan və ötürülən səbəbə düşmür
    }
  }
  const L = ["### Uğursuz paylaşım şəbəkə üzrə (son 24 saat)", "", "İlk cəhddə xəta ilə alınmayan şəbəkə; 15 dəqiqə sonra avtomatik təkrar (ən çox 2 dəfə). Facebook növbəsinin ötürməsi və məhdudiyyət cavabı təkrarlanmır.", "",
    "| Şəbəkə | Alınmadı (ilk cəhd) | Təkrarla alındı | Təkrarla da alınmadı | Ötürüldü (artıq var, növbə) | Təkrarsız | Əsas səbəb |", "|---|---|---|---|---|---|---|"];
  for (const net of ["facebook", "instagram", ...Object.keys(by).filter(n => !["facebook", "instagram"].includes(n))]) {
    const b = by[net] || { x: 0, ok: 0, yox: 0, otur: 0, cehdsiz: 0, sebeb: {} };
    const sebeb = Object.entries(b.sebeb).sort((a, c) => c[1] - a[1]).slice(0, 2).map(([s, n]) => `${s}${n > 1 ? ` ×${n}` : ""}`).join("; ");
    L.push(`| ${net} | ${b.x} | ${b.ok} | ${b.yox}${b.yox ? " ⚠" : ""} | ${b.otur} | ${b.cehdsiz} | ${sebeb || "—"} |`);
  }
  return L;
}

// YouTube dayanması (sahib, 2026-12-06: «Dayansın» — «kanal:Axar.az» 01.12-dən, «dunya» 05.12-dən dayanıb və açılmayacaq; koordinator):
// sahibə xəbər verilməmiş dayanma yeni problemdir — ::error, sahibə Telegram, iş qırmızı. Xəbər verilmiş dayanma bilinən haldır — ::warning,
// hesabatda sətir qalır, iş qırmızı olmur. Əvvəl iş dayanma qalanadək hər gün qırmızı idi və yeni problem onun altında görünmürdü.
// «Yeni» saatla yox, yaddaşla (koordinator): hesabatın vaxtı sabit deyil (12-04 05:34, 12-05 13:44 — 32 saat), 24 saatlıq hədd iki işin
// arasında düşən dayanmanı ötürərdi. Xəbər verilmiş dayanmaların nömrələri (dur.t) keşdədir (DAYANMA_FAYL, qaynar-hesabat.yml);
// keş itərsə 72 saatdan köhnə dayanma da xəbər verilmiş sayılır.
const DAYANMA_FAYL = ".qaynar-hesabat/dayanma.json";
const KOHNE_DAYANMA_S = 72 * 3600;
// Sahibin bildiyi və «Dayansın» dediyi dayanmalar (2026-12-06): «kanal:Axar.az» (01.12) və «dunya» (05.12).
const BILINEN_DAYANMA = new Set(["1796150226", "1796484908"]);
function dayanmaOxu(fayl = DAYANMA_FAYL) {
  try { const j = JSON.parse(fs.readFileSync(fayl, "utf8")); return new Set((Array.isArray(j?.bildirilib) ? j.bildirilib : []).map(String)); } catch { return new Set(); }
}
function dayanmaYaz(bildirilib, fayl = DAYANMA_FAYL) {
  fs.mkdirSync(require("path").dirname(fayl), { recursive: true });
  fs.writeFileSync(fayl, JSON.stringify({ bildirilib: [...bildirilib].slice(-200) }));
}
function ytDayanma(durlar, now, bildirilib = new Set()) {
  const L = [], log = [], sahibe = [], yaddas = new Set(bildirilib);
  let qirmizi = false;
  for (const [k, dur] of durlar) {
    const t = String(dur.t), yeni = !bildirilib.has(t) && !BILINEN_DAYANMA.has(t) && now / 1000 - Number(dur.t) < KOHNE_DAYANMA_S;
    yaddas.add(t);
    L.push("", `**YouTube: «${k}» DAYANDIRILIB** (${baku(Number(dur.t) * 1000)}): ${dur.sebeb} — https://youtu.be/${dur.v}. Yenidən açmaq sahibin qərarıdır: Variables \`YOUTUBE_ACIQ=${dur.t}\`.${yeni ? "" : " Sahibə əvvəl xəbər verilib: iş qırmızı olmur, təkrar yazılmır."}`);
    log.push(`::${yeni ? "error" : "warning"}::YouTube: «${k}» dayandırılıb — ${dur.sebeb} (https://youtu.be/${dur.v}); açmaq: YOUTUBE_ACIQ=${dur.t}`);
    if (!yeni) continue;
    sahibe.push(`8ulduz.az — YouTube: «${k}» videoları avtomatik DAYANDIRILDI.\nSəbəb: ${dur.sebeb}\nVideo: https://youtu.be/${dur.v}\nYenidən açmaq: Variables YOUTUBE_ACIQ=${dur.t}`);
    qirmizi = true;
  }
  return { L, log, sahibe, qirmizi, yaddas };
}

async function main() {
  const env = process.env;
  let state = {};
  try { state = JSON.parse(fs.readFileSync(env.VIDEO_STATE || ".sosial-video/state.json", "utf8")) || {}; } catch {}
  const qv = state.qv || {};
  const m = Object.keys(qv).length && env.FB_PAGE_TOKEN ? await medialar(env, globalThis.fetch) : Object.fromEntries(HESABLAR.map(u => [u, { xeta: env.FB_PAGE_TOKEN ? "hadisə yoxdur" : "FB_PAGE_TOKEN yoxdur" }]));
  const rows = muqayise(qv, m), text = cedvel(rows);
  console.log(text);
  for (const r of rows) console.log(`qaynar-hesabat: ${r.title} — ilk ${baku(r.ilk)}, biz +${r.bizDeq} dəq, yerimiz ${r.yer}/${r.cemi}`);
  if (env.GITHUB_STEP_SUMMARY) fs.appendFileSync(env.GITHUB_STEP_SUMMARY, text);
  // Hesab videoları (son 3 gün): platformanın xəbərdarlığı — jurnalda ::warning::, xülasədə cədvəl.
  const sx = Object.fromEntries(Object.entries(state.sx || {}).filter(([, s]) => s?.tur === "hesab" && Date.now() / 1000 - Number(s.t) < 3 * 86400));
  const hs = Object.keys(sx).length && env.FB_PAGE_TOKEN ? await hesabSiqnal(sx, env) : [];
  const L = ["", "### Hesab videoları (son 3 gün): platformanın xəbərdarlığı", "", "| Video | Paylaşılıb (Bakı) | Xəbərdarlıq |", "|---|---|---|"];
  for (const r of hs) {
    L.push(`| ${String(r.title || r.id).replace(/\|/g, "/").slice(0, 70)} | ${baku(Number(r.t) * 1000)} | ${r.xeber.join("; ") || "yoxdur"} |`);
    for (const w of r.xeber) console.log(`::warning::hesab videosu: ${w} — ${r.title}`);
  }
  if (!hs.length) L.push("| son 3 gündə hesab videosu yoxdur | | |");
  // YouTube: hesab videolarının avtomatik dayanması (youtube.cjs hesabDurum; youtube-state keşi yalnız oxunur).
  let yt = {};
  try { yt = JSON.parse(fs.readFileSync(env.YOUTUBE_STATE || ".youtube/state.json", "utf8")) || {}; } catch {}
  // 2026-11-30-dan hər növ/mənbə ayrıca dayanır (youtube.cjs durKey: hesab, x, dunya, kanal:<sayt>, menbe:<mənbə>); köhnə yazı hesabDur.
  const durlar = Object.entries({ ...(yt.hesabDur ? { hesab: yt.hesabDur } : {}), ...(yt.dur || {}) });
  const say = k => Object.values(yt.posted || {}).filter(x => x?.v && !x.d && Date.now() / 1000 - Number(x.t) < 86400 && (!k || x.k === k)).length;
  L.push("", `YouTube (son 24 saat): ${say()} yükləmə — Azərbaycan/xəbər ${say("xeber") + say("kanal") + say("hava")}, dünya ${say("dunya")}, X ${say("x")}, hesab ${say("hesab")}; kanalın həddi ${yt.hedd ? `${yt.hedd} (öyrənilib)` : "10 (standart)"}${(yt.pause || 0) > Date.now() / 1000 && yt.why ? `; fasilə — ${yt.why}` : ""}.`);
  if (!durlar.length) L.push("", "YouTube: dayanma yoxdur (siqnal gəlməyib). Strike və Content ID iddiası API-də görünmür — YouTube Studio.");
  const fayl = env.DAYANMA_FAYL || DAYANMA_FAYL, yd = ytDayanma(durlar, Date.now(), dayanmaOxu(fayl));
  L.push(...yd.L);
  for (const s of yd.log) console.log(s);
  for (const m of yd.sahibe) await sahibeYaz(env, m);
  // Qırmızı iş və ::error özü xəbərdir (GitHub sahibə bildiriş göndərir): yaddaşa həmin işdə yazılır, növbəti iş ::warning verir.
  try { dayanmaYaz(yd.yaddas, fayl); } catch (e) { console.log(`::warning::dayanma yaddaşı yazılmadı — ${String(e?.message || e).slice(0, 120)}`); }
  if (yd.qirmizi) process.exitCode = 1;   // yalnız sahibə xəbər verilməmiş dayanma: iş qırmızı
  L.push("", ...saatbasaat(state, Date.now()), "", ...ugursuzSay(state, Date.now()), "", ...futbolSay(state, Date.now()));
  L.push("", ...lentPayi(state, Date.now(), await lentSay(env).catch(() => null)), "", ...gecikme(state, Date.now()));
  // Gemini kvotası (gemini-say.cjs): canlı video xəttinin sorğuları məqsədi ilə — bu gün və son 7 kvota günü.
  try { L.push("", ...require("./gemini-say.cjs").hesabat(process.env, Date.now())); } catch (e) { L.push("", `Gemini kvota dəftəri oxunmadı: ${String(e?.message || e).slice(0, 120)}`); }
  const t2 = L.join("\n") + "\n";
  console.log(t2);
  if (env.GITHUB_STEP_SUMMARY) fs.appendFileSync(env.GITHUB_STEP_SUMMARY, t2);
  fs.writeFileSync("qaynar-hesabat.json", JSON.stringify({ at: new Date().toISOString(), rows, hesab: hs }, null, 1));
}

module.exports = { ytDayanma, dayanmaOxu, dayanmaYaz, KOHNE_DAYANMA_S, BILINEN_DAYANMA, DAYANMA_FAYL, HESABLAR, eyni, muqayise, cedvel, siqnalHokmu, sahibeYaz, saatbasaat, ugursuzSay, futbolSay, lentPayi, gecikme, lentSay };
if (require.main === module) main().catch(e => { console.error(`qaynar-hesabat: ${String(e?.message || e).slice(0, 300)}`); process.exitCode = 1; });
