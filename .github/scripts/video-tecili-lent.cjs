#!/usr/bin/env node
// Təcili xəbərin birbaşa lenti (sahib, 2026-12-09: «1–5 dəqiqə»; ölçü — canlı lentin dəqiqə fayllarında 25 dəqiqəlik xəbərlərin mənbədə
// çıxmasından lentə düşməsinə median ~7 dəqiqə: Teleqraf 2, Publika 5, Oxu.az 9, Ordu.az 12). Canlı lent (updater.py) yüzlərlə mənbəni
// bir dövrədə oxuyur; təcili video isə yalnız bir neçə mənbədən gəlir. İsti iş (sosial-video.cjs «sec») TECILI=1 olanda bu mənbələrin RSS-ini
// birbaşa TECILI_RSS_S (10) saniyədən bir oxuyur: yeni VİDEO xəbəri (keçiddə /video/ və ya başlıqda «video» — updater.py is_video) lentə
// updater-lə eyni nömrə (sha1(keçid)[:16]) və mənbənin ÖZ vaxtı (pubDate; saniyə dəqiqliyi) ilə əlavə olunur. Təcili sözü olanda isti işin
// 30 saniyəlik yoxlama intervalı gözlənmir — dərhal tam yoxlama başlayır. Lentə əlavə olunanlar əvvəlki kimi saytın qaydasından (policyViolation)
// və bütün qapılardan keçir; bu modul heç nə seçmir, paylaşmır, yazmır (yalnız oxuyur). Söndürmək: TECILI=0 və ya TECILI_RSS=0.
"use strict";
const crypto = require("crypto");
const VTC = require("./video-tecili.cjs");
const num = (v, d) => { const n = Number(v); return v === undefined || v === null || v === "" || !Number.isFinite(n) ? d : n; };

// Təcili videonun gəldiyi mənbələr (ad — lentdəki «source»; updater.py AZ_FEEDS ilə eyni ünvan).
const MENBELER = [
  ["Bizim.Media", "https://bizim.media/rss"], ["Axar.az", "https://axar.az/rss/"], ["Oxu.az", "https://oxu.az/feed"], ["Report", "https://report.az/rss"],
  ["Qafqazinfo", "https://www.qafqazinfo.az/rss"], ["Teleqraf", "https://teleqraf.az/rss/"], ["Publika.az", "https://publika.az/rss/"], ["Lent.az", "https://lent.az/rss"],
  ["News24.az", "https://news24.az/feed/rss"], ["Modern.az", "https://modern.az/rss"], ["Haqqin.az", "https://haqqin.az/rss.xml"], ["Sia.az", "https://sia.az/az/rss/"],
  ["Milli.az", "https://www.milli.az/rss/"], ["Metbuat", "https://metbuat.az/rss.xml"], ["APA", "https://apa.az/rss"], ["Moderator.az", "https://moderator.az/rss"],
];
const { XEBER_MS } = require("./video-tekrar.cjs");
function options(env = process.env) {
  const o = VTC.options(env);
  return { on: o.on && env.TECILI_RSS !== "0", tick: Math.max(3, num(env.TECILI_RSS_S, 10)), yas: Math.max(o.yas, 30), timeout: num(env.TECILI_RSS_MS, 4000) };
}
const varliq = s => String(s ?? "").replace(/&(#x?[0-9a-f]+|amp|lt|gt|quot|apos|nbsp);/gi, (m, e) => {
  const k = e.toLowerCase();
  if (k === "amp") return "&"; if (k === "lt") return "<"; if (k === "gt") return ">"; if (k === "quot") return '"'; if (k === "apos") return "'"; if (k === "nbsp") return " ";
  const n = k[1] === "x" ? parseInt(k.slice(2), 16) : parseInt(k.slice(1), 10);
  return Number.isFinite(n) && n > 0 && n < 0x110000 ? String.fromCodePoint(n) : m;
});
const ent = s => varliq(String(s ?? "").replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1"));
// Etiketlər əvvəl (CDATA açılandan sonra), varlıqlar sonra: «A &lt; B» etiket sayılmasın; qaçırılmış etiket («&lt;p&gt;») də təmizlənir.
const duz = s => varliq(String(s ?? "").replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1").replace(/<\/?[a-zA-Z][^>]*>/g, " ")).replace(/<\/?[a-zA-Z][^>]*>/g, " ").replace(/\s+/g, " ").trim();
const tag = (b, t) => { const m = new RegExp(`<${t}(?:\\s[^>]*)?>([\\s\\S]*?)</${t}>`, "i").exec(b); return m ? m[1] : ""; };
const attr = (b, t, a) => { const m = new RegExp(`<${t}\\s[^>]*?${a}="([^"]+)"`, "i").exec(b); return m ? ent(m[1]) : ""; };
const norm = s => String(s || "").toLocaleLowerCase("az");
// updater.py is_video: keçiddə /video/ və ya başlıqda «video».
const videoMu = (link, title) => norm(link).includes("/video/") || norm(title).includes("video");
const idOf = link => crypto.createHash("sha1").update(String(link)).digest("hex").slice(0, 16);

// RSS mətni → [{ link, title, desc, pub (ms), image }]; pubDate (RFC 822/ISO) mənbənin öz vaxtıdır, saniyə dəqiqliyi ilə.
function parse(xml) {
  const out = [];
  for (const m of String(xml || "").matchAll(/<item[\s>][\s\S]*?<\/item>/gi)) {
    const b = m[0], link = duz(tag(b, "link")) || attr(b, "link", "href"), title = duz(tag(b, "title"));
    if (!/^https?:\/\//.test(link) || !title) continue;
    const pub = Date.parse(duz(tag(b, "pubDate")) || duz(tag(b, "dc:date")) || duz(tag(b, "published")));
    const image = attr(b, "enclosure", "url") || attr(b, "media:content", "url") || attr(b, "media:thumbnail", "url");
    out.push({ link, title, desc: duz(tag(b, "description")), pub, image });
  }
  return out;
}
// RSS elementi → lent xəbəri (updater.py make_article ilə eyni sahələr).
function xeber(it, ad, now) {
  // Saat qurşağı səhvi (525.az: pubDate gələcəkdədir) — «indi» sayılır, köhnə qalmır.
  const at = Number.isFinite(it.pub) ? Math.min(it.pub, now) : now;
  return { id: idOf(it.link), title: it.title, summary: it.desc.slice(0, 300), category: "gundem", source: ad, sourceUrl: it.link,
    publishedAt: new Date(at).toISOString().replace(/\.\d{3}Z$/, "+00:00"), imageUrl: it.image || null, lang: "az", author: "", video: true, birbasa: 1 };
}

const store = new Map();   // id → xəbər (son 60 dəqiqə)
function menbeler(env) {
  const v = String(env.TECILI_RSS || "").trim();
  if (!v || v === "1") return MENBELER;
  return v.split(",").map(s => s.trim()).filter(Boolean).map(s => { const i = s.indexOf("|"); return i > 0 ? [s.slice(0, i), s.slice(i + 1)] : MENBELER.find(m => m[0] === s); }).filter(Boolean);
}
// Bir yoxlama: bütün mənbələr paralel. → { yeni: [təcili yeni xəbərlər], say }. Heç vaxt atmır.
async function yoxla({ env = process.env, fetch: f = globalThis.fetch, now = Date.now(), state = null, log = () => {}, bilinen = new Set() } = {}) {
  const o = options(env);
  if (!o.on || !f) return { yeni: [], say: 0 };
  for (const [id, a] of store) if (now - Date.parse(a.publishedAt) > 3600e3) store.delete(id);
  const yeni = [];
  await Promise.all(menbeler(env).map(async ([ad, url]) => {
    try {
      const r = await f(url, { headers: { "user-agent": "Mozilla/5.0 (8ulduz video)", accept: "application/rss+xml,application/xml,text/xml,*/*" }, signal: AbortSignal.timeout(o.timeout) });
      if (!r?.ok) return;
      for (const it of parse(await r.text()).slice(0, 25)) {
        if (!videoMu(it.link, it.title)) continue;
        if (env.VIDEO_XEBER_CANLI === "1" && (!Number.isFinite(it.pub) || it.pub > now || now - it.pub >= XEBER_MS)) continue;
        const a = xeber(it, ad, now), yas = (now - Date.parse(a.publishedAt)) / 60e3;
        if (yas > o.yas || store.has(a.id)) continue;
        // Yalnız təcili xəbər (video-tecili.cjs meqale) lentə əlavə olunur: adi videolar əvvəlki kimi updater-in dövrəsindən (kateqoriya, süzgəclər) keçir.
        if (env.VIDEO_XEBER_CANLI !== "1" && !VTC.meqale(a, now, VTC.options({ ...env, TECILI: "1" }))) continue;
        store.set(a.id, a);
        if (state) (state.gs ||= {})[a.id] = state.gs[a.id] || Math.floor(now / 1000);   // ilk görünmə: aşkarlamanın ölçüsü
        if (!bilinen.has(a.id)) yeni.push(a);
      }
    } catch {}
  }));
  if (yeni.length) log(`video: təcili RSS — ${yeni.length} yeni video xəbəri: ${yeni.map(a => `${a.source}: ${a.title.slice(0, 60)}`).join("; ")}`);
  return { yeni, say: store.size };
}
// Lentə birləşdirmə: eyni nömrəli xəbərin lent nüsxəsi qalır (daha tam), yalnız yeniləri əlavə olunur.
function birlesdir(list) {
  const var_ = new Set((list || []).map(a => a.id)), ek = [...store.values()].filter(a => !var_.has(a.id));
  return ek.length ? [...list, ...ek] : list;
}
// İsti işin interval gözləməsi: addim saniyə, amma TECILI=1-də hər tick saniyədən bir RSS oxunur və yeni təcili video xəbəri çıxan kimi
// gözləmə bitir (tam yoxlama dərhal). → "tecili" | "vaxt".
async function bekle({ addim, env = process.env, fetch: f, now = () => Date.now(), sleep = ms => new Promise(r => setTimeout(r, ms)), state = null, log = () => {}, bilinen = new Set() }) {
  const o = options(env);
  if (!o.on) { await sleep(addim * 1000); return "vaxt"; }
  const son = now() + addim * 1000;
  while (now() < son) {
    await sleep(Math.min(o.tick * 1000, Math.max(0, son - now())));
    if (env.VIDEO_XEBER_CANLI === "1" && now() >= son) break; // növbəti dövrə RSS-i dərhal oxuyur
    const r = await yoxla({ env, fetch: f, now: now(), state, log, bilinen });
    if (r.yeni.length) return "tecili";
  }
  return "vaxt";
}
module.exports = { MENBELER, options, parse, xeber, videoMu, idOf, yoxla, birlesdir, bekle, _store: store };
