#!/usr/bin/env node
// Canlı tıxac paylaşımı (sahib, 2026-11-30: «Tıxac haqqında xəbəri saytımızın canlı tıxac bölməsindən götürüb 1–2 dəqiqəyə hesablarda
// vermək mümkündür? Hazırki tıxac olub mənasızdır.»). Mənbə yalnız öz ölçümüzdür (tixac.cjs → tixac.json, Mapbox): başqa saytın tıxac
// xəbəri, Gemini, ffmpeg yoxdur. tixac.yml ölçü addımından dərhal sonra, eyni işdə işə salır — ayrıca dispatch gecikməsi olmur.
//
// Nə vaxt: ölçüdə yol ciddi tıxaca düşəndə — «sıx tıxac», və ya «tıxac» ən azı TIXAC_MIN_KM (1,0) km — və bu son TAZE_DEQ (20) dəqiqədə
// baş veribsə (tixac.json events «pis»). Spam qoruması (2026-11-29/30 ölçülərinin 30 saatı üzərində sınandı: həftə içi ~13 post, bazar ~5):
//   - eyni küçə+istiqamət TIXAC_SERIN_DEQ (90) dəqiqə təkrar getmir; yalnız «tıxac» → «sıx tıxac» pisləşməsi gözləmir;
//   - postlar arası TIXAC_ARA_DEQ (10) dəqiqə, saatda TIXAC_SAATDA (4), Bakı günü ərzində TIXAC_GUNDE (16);
//   - Bakı vaxtı TIXAC_SAAT (7-22) xaricində heç nə (ölçü 22:00-da dayanır, gecə post yoxdur);
//   - bir ölçüdə bir neçə yol tıxaca düşübsə bir post: ən ağırı əsas, qalanı (≤3) «Həmçinin» sətrində.
// Hara:
//   Telegram kanalı (@sekkizulduz_az; TELEGRAM_CHAT ilə başqası) — kanal seyrəkdir (social.cjs): yalnız əsas yol «sıx tıxac»dırsa, gündə
//     TIXAC_TG_GUNDE (6), aralarında TIXAC_TG_ARA_DEQ (40) dəqiqə. Tıxac açılanda postun altına «✅ açıldı» yazılır (redaktə: bildiriş getmir).
//   Facebook səhifəsi — hər post (şəkil + mətn + keçid); açılanda eyni redaktə.
//   Instagram hekayəsi (STORIES, 9:16 kart) — hər post, gündə TIXAC_IG_HEKAYE (16); Instagram-ın 24 saatlıq API həddindən (100, Reels və
//     şəkillə birlikdə) kartlara (tıxac + son dəqiqə, son-deqiqe.cjs) 24 saatda IG_KART_24 (36) düşür — videolara ən azı 64 yer qalır.
//     Söndürmək: TIXAC_IG_HEKAYE=0.
//   Instagram lenti (4:5 kart) — yalnız pik saatın (07–10, 17–20) ilk «sıx tıxac» postu: gündə ≤2. Söndürmək: TIXAC_IG_LENT=0.
// Kart: HTML → runner-də hazır olan Chrome (başsız, --remote-debugging-pipe, npm paketi yoxdur) → JPEG. Instagram yalnız ictimai ünvandan
// JPEG götürür: kart əvvəl Facebook-a yüklənir (hekayə kartı dərcsiz şəkil kimi), Instagram onun fbcdn ünvanını alır.
// Vəziyyət (sərinləmə, gündəlik say, redaktə üçün post nömrələri, gecikmə) «tixac» budağında paylas.json-dadır.
// Söndürmə açarı: Variables TIXAC_PAYLAS=0. Açarlar jurnala yazılmır.
// İstifadə: node tixac-paylas.cjs gonder <tixac.json> <paylas.json (köhnə)> <paylas.json (yeni)>
//           node tixac-paylas.cjs sinaq <tixac.json və ya URL> <qovluq> [--hesab]   (kart + mətn, heç nə paylaşmır; --hesab: yalnız oxu yoxlaması)
"use strict";
const fs = require("node:fs"), path = require("node:path"), os = require("node:os"), url = require("node:url");
const { spawn } = require("node:child_process");

const SAYT = "https://8ulduz.az/bolme/tixac/";
const TG_KANAL = "@sekkizulduz_az";
// Səhifənin istifadəçi adı (2026-11-30, paylasim-abune sessiyası; id 61596264031461): post paylaşılanda başqasının lentindən bir toxunuşla səhifəyə.
const FB_SEHIFE = "https://www.facebook.com/8ulduz.az";
// Loqo videolardakı kimidir və tünd fonda birbaşa durur. «8» nişanı ağ fiqurdur (incə tünd konturla): 2026-11-30-un ilk kartlarında loqo
// ağ qutuda idi, ağ «8» itirdi və «:ULDUZ» kimi görünürdü (koordinatorun yoxlaması). Sahib, 2026-11-30: «8ulduz.az olsun logo», «kiçik
// yaxşıdır» — assets/logo-kicik.png (1028×212: ağ «8», sarı «ulduz», ağ «.az»), videolarla eyni fayl (audit-sosial, PR #511).
const LOGO = path.join(__dirname, "../../assets/logo-kicik.png");
const num = (v, d) => (String(v ?? "").trim() !== "" && Number.isFinite(Number(v)) ? Number(v) : d);
const RANK = { serbest: 0, leng: 1, tixac: 2, sixtixac: 3 };
const bad = l => l === "tixac" || l === "sixtixac";
const kmNum = s => parseFloat(String(s ?? "").replace(",", ".")) || 0;
const BAKU = 4 * 3600e3;
const bakuDay = t => new Date(t + BAKU).toISOString().slice(0, 10);
const bakuHour = t => new Date(t + BAKU).getUTCHours();
const bakuClock = t => new Date(t + BAKU).toISOString().slice(11, 16);
const AY = ["yanvar", "fevral", "mart", "aprel", "may", "iyun", "iyul", "avqust", "sentyabr", "oktyabr", "noyabr", "dekabr"];
const HEFTE = ["bazar", "bazar ertəsi", "çərşənbə axşamı", "çərşənbə", "cümə axşamı", "cümə", "şənbə"];
const bakuDate = t => { const d = new Date(t + BAKU); return `${d.getUTCDate()} ${AY[d.getUTCMonth()]}, ${HEFTE[d.getUTCDay()]}`; };
const LEVEL = { sixtixac: "sıx tıxac", tixac: "tıxac", leng: "ləng", serbest: "sərbəst", "?": "ölçülmədi" };
const COLOR = { sixtixac: "#ef4444", tixac: "#f97316", leng: "#eab308", serbest: "#22c55e", "?": "#64748b" };
const html = s => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

function hoursOf(v, d) {
  const m = String(v ?? "").trim().match(/^(\d{1,2})\s*-\s*(\d{1,2})$/);
  return m && +m[1] < +m[2] && +m[2] <= 24 ? [+m[1], +m[2]] : d;
}

function ayarlar(env = process.env) {
  return {
    on: env.TIXAC_PAYLAS !== "0",
    saat: hoursOf(env.TIXAC_SAAT, [7, 22]),
    minKm: num(env.TIXAC_MIN_KM, 1),
    tazeDeq: num(env.TIXAC_TAZE_DEQ, 20),
    serinDeq: num(env.TIXAC_SERIN_DEQ, 90),
    araDeq: num(env.TIXAC_ARA_DEQ, 10),
    saatda: num(env.TIXAC_SAATDA, 4),
    gunde: num(env.TIXAC_GUNDE, 16),
    tgGunde: num(env.TIXAC_TG_GUNDE, 6),
    tgAraDeq: num(env.TIXAC_TG_ARA_DEQ, 40),
    hekaye: env.TIXAC_IG_HEKAYE !== "0",
    hekayeGunde: num(env.TIXAC_IG_HEKAYE_GUNDE, 16),
    // Sahib (2026-11-30): «Əsas baxılan real kadrlı videolardır» — kart köməkçidir: Instagram lentinə kart getmir (TIXAC_IG_LENT=1 açır),
    // Facebook-a yalnız «sıx tıxac» və lentdə kartların payı KART_LENT_PAYI (10%) altında qalanda.
    lent: env.TIXAC_IG_LENT === "1",
    payi: num(env.KART_LENT_PAYI, 0.1),
    igKart24: num(env.IG_KART_24, 36),
    aciqSaat: num(env.TIXAC_ACILDI_SAAT, 3),
  };
}

// Vəziyyət: köhnə qeydlər atılır (yol sərinləməsi 1 gün, postlar 6 saat, günlər 8, gecikmə 300 qeyd).
function oxuVeziyyet(s, now) {
  s = s && typeof s === "object" ? s : {};
  const roads = Object.fromEntries(Object.entries(s.roads || {}).filter(([, r]) => r && now - r.t < 86400e3));
  const posts = (Array.isArray(s.posts) ? s.posts : []).filter(p => p && now - p.t < 6 * 3600e3);
  const keep = Object.keys(s.gun || {}).sort().slice(-8);
  return { roads, posts, gun: Object.fromEntries(keep.map(k => [k, s.gun[k]])), lent: Object.fromEntries(Object.entries(s.lent || {}).filter(([k]) => keep.includes(k.slice(0, 10)) || k.slice(0, 10) === bakuDay(now))),
    gecikme: (Array.isArray(s.gecikme) ? s.gecikme : []).slice(-300), ...(s.tg ? { tg: s.tg } : {}) };
}

const serious = (r, o) => r.level === "sixtixac" || r.level === "tixac" && kmNum(r.jamKm) >= o.minKm;
const pik = t => { const h = bakuHour(t); return h >= 7 && h < 10 ? "seher" : h >= 17 && h < 20 ? "axsam" : ""; };

// Bu ölçüdən nə paylaşılır? → { post } və ya { yox: səbəb }. Şəbəkə seçimi də buradadır (deterministik, sınaq üçün).
function secim(d, st, o) {
  const now = Date.parse(d?.updatedAt || "");
  if (!Number.isFinite(now)) return { yox: "ölçünün vaxtı yoxdur" };
  if (!o.on) return { yox: "söndürülüb (TIXAC_PAYLAS=0)" };
  const h = bakuHour(now);
  if (h < o.saat[0] || h >= o.saat[1]) return { yox: `gecə (Bakı ${bakuClock(now)}, pəncərə ${o.saat[0]}–${o.saat[1]})` };
  const badAt = new Map();
  for (const e of d.events || []) if (e?.kind === "pis" && e.road && now - e.t <= o.tazeDeq * 60e3 && e.t <= now) badAt.set(e.road, Math.max(badAt.get(e.road) || 0, e.t));
  const c = (d.streets || []).filter(r => r && r.at === now && serious(r, o) && badAt.has(r.id)).filter(r => {
    const L = st.roads[r.id];
    return !L || now - L.t >= o.serinDeq * 60e3 || r.level === "sixtixac" && L.l === "tixac";
  }).sort((a, b) => RANK[b.level] - RANK[a.level] || kmNum(b.jamKm) - kmNum(a.jamKm) || (b.extra || 0) - (a.extra || 0));
  if (!c.length) return { yox: "yeni ciddi tıxac yoxdur" };
  const day = bakuDay(now), g = st.gun[day] || {}, last = st.posts.reduce((m, p) => Math.max(m, p.t), 0);
  const why = `${c[0].name} (${c[0].dir}) ${LEVEL[c[0].level]}`;
  if (last && now - last < o.araDeq * 60e3) return { yox: `${why}: son post ${Math.round((now - last) / 60e3)} dəq əvvəl (ara ${o.araDeq} dəq)`, c };
  if (st.posts.filter(p => now - p.t < 3600e3).length >= o.saatda) return { yox: `${why}: saatlıq hədd (${o.saatda})`, c };
  if ((g.post || 0) >= o.gunde) return { yox: `${why}: gündəlik hədd (${o.gunde})`, c };
  const main = c[0], nets = main.level === "sixtixac" ? ["facebook"] : [];
  const tgLast = st.posts.filter(p => p.tg).reduce((m, p) => Math.max(m, p.t), 0);
  if (main.level === "sixtixac" && (g.telegram || 0) < o.tgGunde && (!tgLast || now - tgLast >= o.tgAraDeq * 60e3)) nets.unshift("telegram");
  if (o.hekaye && (g.hekaye || 0) < o.hekayeGunde) nets.push("hekaye");
  const w = pik(now);
  if (o.lent && w && main.level === "sixtixac" && !st.lent[`${day}-${w}`]) nets.push("lent");
  return { post: { t: now, day, pik: w, main, others: c.slice(1, 4), nets } };
}

// Açılan tıxac: son aciqSaat saatda paylaşılmış yol üçün ölçü «tıxac azalıb» deyibsə (tixac.cjs «yaxsi» hadisəsi — yalnız yol bu dövrədə
// həqiqətən ölçüləndə yazılır) və yol indi tıxaclı deyilsə, postun altına bir dəfə yeniləmə yazılır.
function aciqlar(d, st, o) {
  const now = Date.parse(d?.updatedAt || ""), out = [];
  for (const p of st.posts) {
    if (p.aciq || now - p.t > o.aciqSaat * 3600e3 || !(p.tg || p.fb)) continue;
    const e = (d.events || []).filter(x => x?.kind === "yaxsi" && x.road === p.id && x.t > p.t).sort((a, b) => b.t - a.t)[0];
    const row = (d.streets || []).find(r => r.id === p.id);
    if (!e || row && bad(row.level)) continue;
    const yeni = row && row.level === "leng" ? "hərəkət hələ ləngdir" : "hərəkət sərbəstdir";
    out.push({ p, text: `✅ ${bakuClock(e.t)} yeniləmə: tıxac azalıb, ${yeni}.` });
  }
  return out;
}

function uzunluq(m, km) {
  if (Number.isInteger(m) && m >= 0) return m === 0 ? "tıxac yoxdur" : m < 1000 ? m + " m" : String(m / 1000).replace(".", ",") + " km";
  return m === undefined && kmNum(km) > 0 ? "təxminən " + String(km).replace(".", ",") + " km" : "ölçülməyib";
}
function gecikme(r) {
  if (!(Number.isFinite(r.travelSec) && r.travelSec>0 && Number.isFinite(r.quietSec) && r.quietSec>0)) return 0;
  const n = Math.round((r.travelSec-r.quietSec)/60);
  return n>0 && n===r.delayMin ? n : 0;
}
const cumle = r => `${r.name} (${r.way || r.dir}) — ${LEVEL[r.level]}. Tıxacın uzunluğu ${uzunluq(r.jamM,r.jamKm)}.` +
  (gecikme(r) ? ` Ölçülən hissədə gediş saat 03:30 üçün proqnozdan təxminən ${r.delayMin} dəq çox çəkir.` : "");
// Paylaşım mətni. net: telegram (HTML), facebook, lent (Instagram: keçid basılmır).
function metn(post, net) {
  const { main, others, t } = post, ic = main.level === "sixtixac" ? "🔴" : "🟠";
  const bas = `${ic} Canlı tıxac · ${bakuClock(t)}`;
  const diger = others.length ? `\n\nHəmçinin: ${others.map(r => `${r.name} (${r.dir}) — ${LEVEL[r.level]}, ${uzunluq(r.jamM, r.jamKm)}`).join("; ")}.` : "";
  const menbe = "Ölçü: 8ulduz.az, Mapbox məlumatı ilə.";
  if (net === "telegram") return `<b>${html(bas)}</b>\n\n${html(cumle(main))}${html(diger)}\n\n🚦 Yolların son vəziyyətinə baxın → ${SAYT}\n🔔 Kanalın bildirişini açın — tıxacı yola çıxmadan bilin.\n\n<i>${html(menbe)}</i>`;
  if (net === "facebook") return `${bas}\n\n${cumle(main)}${diger}\n\n🚦 Yolların son vəziyyətinə baxın → ${SAYT}\n👍 Səhifəni izləyin — tıxac xəbəri ilk sizə gəlsin: ${FB_SEHIFE}
🔔 Telegram: https://t.me/${TG_KANAL.slice(1)}\n\n${menbe}`;
  return `${bas}\n\n${cumle(main)}${diger}\n\n🚦 8ulduz.az → Tıxac (sayt keçidi profildədir)\n🔔 Profili izləyin — tıxacı yola çıxmadan bilin.\n\n${menbe}\n\n#tıxac #Bakı #yol #8ulduz`;
}

// Kart: hekaye 1080×1920 (Instagram-ın üst/alt zolağı boş qalır), lent 1080×1350 (Facebook, Telegram, Instagram lenti).
// Liqatura yoxdur: «fi» i-nin nöqtəsini udur və «filmi» «fılmi» oxunur (2026-11-30, video kadrı, iş 46482747508).
function kartHtml(post, d, size = "lent") {
  const { main, others, t } = post, story = size === "hekaye", W = 1080, H = story ? 1920 : 1350;
  let logo = "";
  try { logo = `data:image/png;base64,${fs.readFileSync(LOGO).toString("base64")}`; } catch {}
  const watch = (Array.isArray(d.watch) ? d.watch : []).slice(0, 8).map(([name, lvl, jam]) => {
    const L = LEVEL[lvl] ? lvl : "?";
    return `<div class="w"><i style="background:${COLOR[L]}"></i><span class="wn">${html(name)}</span><span class="ws" style="color:${COLOR[L]}">${html(LEVEL[L])}${L !== "?" ? ` · ${html(uzunluq(d.watchMetres?.[name], jam))}` : ""}</span></div>`;
  }).join("");
  const diger = others.map(r => `<div class="o"><i style="background:${COLOR[r.level]}"></i><span>${html(r.name)} <small>(${html(r.dir)})</small></span><b style="color:${COLOR[r.level]}">${html(uzunluq(r.jamM, r.jamKm))}</b></div>`).join("");
  const k = story ? 1 : 0.8;
  const px = n => `${Math.round(n * k)}px`;
  return `<!doctype html><html lang="az"><head><meta charset="utf-8"><style>
*{box-sizing:border-box;margin:0;padding:0;font-variant-ligatures:none;font-feature-settings:"liga" 0,"clig" 0}
html,body{width:${W}px;height:${H}px;overflow:hidden}
body{background:linear-gradient(170deg,#0b1220 0%,#111827 55%,#1a1020 100%);color:#f8fafc;font-family:"Roboto","DejaVu Sans","Liberation Sans","Noto Sans","Segoe UI",Arial,sans-serif;
  display:flex;flex-direction:column;padding:${story ? "190px 64px 230px" : "56px 56px 48px"}}
.top{display:flex;justify-content:space-between;align-items:center}
.logo{display:flex}
.logo img{height:${px(76)};display:block}
.live{background:#dc2626;border-radius:999px;padding:${px(12)} ${px(28)};font-weight:800;font-size:${px(34)};letter-spacing:2px;display:flex;align-items:center;gap:${px(14)}}
.live:before{content:"";width:${px(18)};height:${px(18)};border-radius:50%;background:#fff}
h1{font-size:${px(100)};font-weight:800;margin-top:${px(54)};line-height:1}
.when{font-size:${px(40)};color:#94a3b8;margin-top:${px(14)}}
.main{margin-top:${px(42)};background:rgba(255,255,255,.06);border-left:${px(18)} solid ${COLOR[main.level]};border-radius:${px(30)};padding:${px(40)} ${px(44)}}
.lvl{font-size:${px(40)};font-weight:800;text-transform:uppercase;letter-spacing:3px;color:${COLOR[main.level]}}
.road{font-size:${px(main.name.length > 26 ? 66 : 80)};font-weight:800;line-height:1.08;margin-top:${px(12)}}
.dir{font-size:${px(38)};color:#cbd5e1;margin-top:${px(10)}}
.stats{display:flex;gap:${px(56)};margin-top:${px(30)}}
.stat b{display:block;font-size:${px(70)};font-weight:800;line-height:1}
.stat span{font-size:${px(30)};color:#94a3b8}
.others{margin-top:${px(26)}}
.o,.w{display:flex;align-items:center;gap:${px(18)}}
.o{font-size:${px(34)};margin-top:${px(12)}}
.o span{flex:1}.o small{color:#94a3b8;font-size:${px(28)}}
i{flex:none;width:${px(26)};height:${px(26)};border-radius:50%;display:block}
h2{font-size:${px(36)};color:#94a3b8;font-weight:700;margin-top:${px(story ? 56 : 30)};margin-bottom:${px(8)};text-transform:uppercase;letter-spacing:2px}
.w{font-size:${px(36)};padding:${px(story ? 14 : 9)} 0;border-bottom:1px solid rgba(255,255,255,.08)}
.wn{flex:1}.ws{font-weight:700;font-size:${px(32)}}
.wrap{flex:1;min-height:0;overflow:hidden}.in{transform-origin:0 0}
.foot{margin-top:auto;display:flex;justify-content:space-between;align-items:flex-end;padding-top:${px(24)}}
.cta{font-size:${px(46)};font-weight:800;color:#fbbf24}
.cta small{display:block;font-size:${px(30)};font-weight:400;color:#cbd5e1;margin-top:${px(6)}}
.src{font-size:${px(24)};color:#64748b;text-align:right}
</style></head><body><div class="wrap"><div class="in">
<div class="top"><div class="logo">${logo ? `<img src="${logo}" alt="">` : "<b style=\"color:#f59e0b;font-size:60px\">8ULDUZ</b>"}</div><div class="live">CANLI</div></div>
<h1>Canlı tıxac</h1>
<div class="when">${bakuClock(t)} · ${html(bakuDate(t))}</div>
<div class="main"><div class="lvl">${html(LEVEL[main.level])}</div><div class="road">${html(main.name)}</div><div class="dir">${html(main.dir)}</div>
<div class="stats"><div class="stat"><b>${html(uzunluq(main.jamM, main.jamKm))}</b><span>tıxaclı hissə</span></div>${gecikme(main) ? `<div class="stat"><b>+${main.delayMin} dəq</b><span>03:30-a görə</span></div>` : ""}</div></div>
${diger ? `<div class="others">${diger}</div>` : ""}
${watch ? `<h2>8 əsas yol indi</h2>${watch}` : ""}</div></div>
<div class="foot"><div class="cta">8ulduz.az → Tıxac<small>yollarda son vəziyyət</small></div><div class="src">Ölçü: 8ulduz.az<br>Mapbox məlumatı</div></div>
<script>
// Uzun küçə adı və çox yol sığmayanda məzmun kiçilir (en eyni qalır); render() şriftlər yüklənəndən sonra çağırır.
window.fit = () => { const w = document.querySelector(".wrap"), c = document.querySelector(".in");
  for (let k = 1; k > 0.55; k -= 0.03) { c.style.width = 100 / k + "%"; c.style.transform = "scale(" + k + ")"; if (c.offsetHeight * k <= w.clientHeight) return k; } };
</script></body></html>`;
}

function chromePath(env = process.env) {
  if (env.CHROME) return env.CHROME;
  const list = ["/usr/bin/google-chrome", "/usr/bin/google-chrome-stable", "/usr/bin/chromium", "/usr/bin/chromium-browser",
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe", "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"];
  const p = list.find(x => fs.existsSync(x));
  if (!p) throw new Error("Chrome tapılmadı (CHROME=...)");
  return p;
}

// HTML-ləri JPEG-ə çevirir: başsız Chrome, CDP borusu (fd 3/4, mesajlar \0 ilə ayrılır) — WebSocket və npm paketi lazım deyil.
async function render(pages, env = process.env) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "tixac-kart-"));
  const proc = spawn(chromePath(env), ["--headless=new", "--remote-debugging-pipe", "--no-sandbox", "--disable-gpu", "--disable-dev-shm-usage",
    "--hide-scrollbars", "--mute-audio", "--no-first-run", "--no-default-browser-check", "--disable-extensions", "--disable-background-networking",
    "--disable-component-update", "--disable-sync", "--force-color-profile=srgb", "--force-device-scale-factor=1", `--user-data-dir=${dir}`, "about:blank"],
  { stdio: ["ignore", "ignore", "ignore", "pipe", "pipe"] });
  const out = proc.stdio[3], inp = proc.stdio[4], wait = new Map(), subs = [];
  let buf = Buffer.alloc(0), id = 0;
  const dead = new Promise((_, no) => proc.on("exit", c => no(new Error(`Chrome bağlandı (${c})`))));
  dead.catch(() => {});
  inp.on("data", ch => {
    buf = Buffer.concat([buf, ch]);
    for (let i; (i = buf.indexOf(0)) >= 0;) {
      const m = JSON.parse(buf.subarray(0, i).toString("utf8")); buf = buf.subarray(i + 1);
      if (m.id && wait.has(m.id)) { const w = wait.get(m.id); wait.delete(m.id); m.error ? w.no(new Error(m.error.message)) : w.ok(m.result); }
      else subs.forEach(f => f(m));
    }
  });
  const send = (method, params = {}, sessionId) => Promise.race([dead, new Promise((ok, no) => {
    const i = ++id; wait.set(i, { ok, no }); out.write(JSON.stringify({ id: i, method, params, ...(sessionId ? { sessionId } : {}) }) + "\0");
  })]);
  const timer = setTimeout(() => { try { proc.kill("SIGKILL"); } catch {} }, 60000);
  const t0 = Date.now(), iz = [], mark = what => iz.push(`${what} ${Date.now() - t0}`);
  try {
    const shots = [];
    shots.iz = iz;
    for (const pg of pages) {
      const file = path.join(dir, `kart-${shots.length}.html`);
      fs.writeFileSync(file, pg.html);
      const { targetId } = await send("Target.createTarget", { url: "about:blank" });
      if (!shots.length) mark("Chrome");
      const { sessionId } = await send("Target.attachToTarget", { targetId, flatten: true });
      await send("Page.enable", {}, sessionId);
      await send("Emulation.setDeviceMetricsOverride", { width: pg.w, height: pg.h, deviceScaleFactor: 1, mobile: false }, sessionId);
      mark("səhifə");
      const href = url.pathToFileURL(file).href;
      await send("Page.navigate", { url: href }, sessionId);
      // Yüklənmə: hadisə əvəzinə sənədin özündən (ünvan yenidir və readyState complete), 10 saniyəyədək.
      for (let i = 0; i < 200; i++) {
        const { result } = await send("Runtime.evaluate", { expression: "location.href + ' ' + document.readyState" }, sessionId);
        if (result?.value === `${href} complete`) break;
        await new Promise(ok => setTimeout(ok, 50).unref());
      }
      mark("yükləndi");
      await send("Runtime.evaluate", { expression: "document.fonts.ready.then(() => (window.fit ? window.fit() : 1))", awaitPromise: true }, sessionId);
      const { data } = await send("Page.captureScreenshot", { format: "jpeg", quality: 90, clip: { x: 0, y: 0, width: pg.w, height: pg.h, scale: 1 } }, sessionId);
      shots.push(Buffer.from(data, "base64"));
      mark("çəkildi");
      await send("Target.closeTarget", { targetId }).catch(() => {});
    }
    return shots;
  } finally {
    clearTimeout(timer);
    try { out.write(JSON.stringify({ id: ++id, method: "Browser.close" }) + "\0"); } catch {}
    if (proc.exitCode === null) await new Promise(ok => { proc.once("exit", ok); setTimeout(ok, 3000).unref(); });
    try { proc.kill("SIGKILL"); } catch {}
    proc.unref(); inp.destroy(); out.destroy();
    try { fs.rmSync(dir, { recursive: true, force: true }); } catch {}
  }
}

const json = r => (r?.json ? r.json().catch(() => ({})) : {});
const errOf = (j, r) => String(j?.error?.message || j?.description || (r ? `HTTP ${r.status}` : "cavab yoxdur")).slice(0, 200);
const sleep = ms => new Promise(ok => setTimeout(ok, ms));

// Şəbəkələr. Hər funksiya { ok, ... } və ya { ok: false, error } qaytarır; atılan xəta da yığılır (bir şəbəkə o birini saxlamır).
function sebekeler(env = process.env, f = globalThis.fetch) {
  const ver = env.FB_GRAPH_VERSION || "v27.0", root = `https://graph.facebook.com/${ver}/`, page = encodeURIComponent(env.FB_PAGE_ID || "");
  const tg = env.TELEGRAM_BOT_TOKEN ? `https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/` : "";
  const chat = env.TELEGRAM_CHAT || TG_KANAL;
  const fb = { token: env.FB_PAGE_TOKEN || "", ig: env.IG_USER_ID || "" };
  const form = (p, body, ms = 30000) => f(`${root}${p}`, { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ ...body, access_token: fb.token }).toString(), signal: AbortSignal.timeout(ms) });
  const get = (p, ms = 15000) => f(`${root}${p}${p.includes("?") ? "&" : "?"}access_token=${encodeURIComponent(fb.token)}`, { signal: AbortSignal.timeout(ms) }).then(json).catch(() => ({}));
  const photo = (field, buf) => { const b = new Blob([buf], { type: "image/jpeg" }); return [field, b, "tixac.jpg"]; };
  let prepared = null;
  return {
    has: { telegram: !!tg, facebook: !!(env.FB_PAGE_ID && env.FB_PAGE_TOKEN) },
    // Səhifə açarı (sirrdə istifadəçi açarı da ola bilər) və bağlı Instagram hesabı — bir sorğu.
    prepare() {
      return prepared ??= (async () => {
        if (!fb.token || !page) return false;
        const r = await get(`${page}?fields=access_token,instagram_business_account`);
        if (r?.access_token) fb.token = r.access_token;
        fb.ig ||= r?.instagram_business_account?.id || "";
        return true;
      })();
    },
    async telegram(caption, jpg, sessiz = false) {
      const fd = new FormData();
      fd.append("chat_id", chat); fd.append("caption", caption); fd.append("parse_mode", "HTML"); fd.append(...photo("photo", jpg));
      if (sessiz) fd.append("disable_notification", "true");
      const r = await f(`${tg}sendPhoto`, { method: "POST", body: fd, signal: AbortSignal.timeout(30000) }), j = await json(r);
      if (!j?.ok) return { ok: false, error: errOf(j, r) };
      return { ok: true, at: (j.result.date || 0) * 1000, msg: j.result.message_id, chat: j.result.chat?.id ?? chat,
        link: j.result.chat?.username ? `https://t.me/${j.result.chat.username}/${j.result.message_id}` : "" };
    },
    async telegramEdit(p, caption) {
      const r = await f(`${tg}editMessageCaption`, { method: "POST", headers: { "content-type": "application/json" }, signal: AbortSignal.timeout(20000),
        body: JSON.stringify({ chat_id: p.tg.chat, message_id: p.tg.msg, caption, parse_mode: "HTML" }) }), j = await json(r);
      return j?.ok ? { ok: true } : { ok: false, error: errOf(j, r) };
    },
    // Səhifəyə şəkilli post (dərc) və ya dərcsiz şəkil (yalnız Instagram üçün fbcdn ünvanı). Ünvan: şəklin ən böyük nüsxəsi.
    async facebook(message, jpg, publish = true) {
      if (!(await this.prepare())) return { ok: false, error: "açar yoxdur" };
      const fd = new FormData();
      fd.append(...photo("source", jpg)); fd.append("access_token", fb.token);
      if (publish) fd.append("message", message); else { fd.append("published", "false"); fd.append("temporary", "true"); }
      const r = await f(`${root}${page}/photos`, { method: "POST", body: fd, signal: AbortSignal.timeout(45000) }), j = await json(r);
      if (!j?.id) return { ok: false, error: errOf(j, r) };
      const at = Date.now(), img = await get(`${encodeURIComponent(j.id)}?fields=images`);
      const src = (img?.images || []).sort((a, b) => (b.width || 0) - (a.width || 0))[0]?.source || "";
      return { ok: true, at, id: j.id, post: j.post_id || "", src, link: j.post_id ? `https://www.facebook.com/${j.post_id}` : "" };
    },
    // Silmə (son-deqiqe.cjs: xəbər saytdan çıxarılanda kart da silinir). Bot kanalda öz mesajını 48 saat silə bilir; Instagram media
    // silməyi API ilə hər hesabda verməyə bilər — cavab olduğu kimi jurnala gedir (hekayə onsuz da 24 saatda düşür).
    async telegramSil(chatId, msg) {
      const r = await f(`${tg}deleteMessage`, { method: "POST", headers: { "content-type": "application/json" }, signal: AbortSignal.timeout(20000),
        body: JSON.stringify({ chat_id: chatId, message_id: msg }) }), j = await json(r);
      return j?.ok ? { ok: true } : { ok: false, error: errOf(j, r) };
    },
    async metaSil(id) {
      if (!(await this.prepare())) return { ok: false, error: "açar yoxdur" };
      const r = await f(`${root}${encodeURIComponent(id)}?access_token=${encodeURIComponent(fb.token)}`, { method: "DELETE", signal: AbortSignal.timeout(20000) }), j = await json(r);
      return j?.success ? { ok: true } : { ok: false, error: errOf(j, r) };
    },
    async facebookEdit(p, message) {
      const r = await form(encodeURIComponent(p.fb.post), { message }), j = await json(r);
      return j?.success ? { ok: true } : { ok: false, error: errOf(j, r) };
    },
    // Lentə (Facebook səhifəsi + Instagram lenti; hekayə yox) son 24 saatda düşən bütün postlar: videolar, link postları, kartlar.
    async lentSay(since) {
      if (!(await this.prepare())) return null;
      const fbj = await get(`${page}/posts?fields=id&since=${Math.floor(since / 1000)}&limit=100`);
      if (!Array.isArray(fbj?.data)) return null;
      let ig = 0;
      if (fb.ig) { const ij = await get(`${encodeURIComponent(fb.ig)}/media?fields=timestamp&limit=100`); if (Array.isArray(ij?.data)) ig = ij.data.filter(m => Date.parse(m.timestamp) >= since).length; }
      return fbj.data.length + ig;
    },
    // Instagram API həddi (24 saat, Reels + şəkil + hekayə birlikdə).
    async igLimit() {
      if (!(await this.prepare()) || !fb.ig) return null;
      const j = await get(`${encodeURIComponent(fb.ig)}/content_publishing_limit?fields=quota_usage,config`);
      const x = j?.data?.[0];
      if (x?.quota_usage == null || !Number.isFinite(Number(x.quota_usage))) return null;
      const total = Number(x.config?.quota_total), meta = Number.isSafeInteger(total) && total > 0;
      return { used: Number(x.quota_usage), total: meta ? total : 100, meta };
    },
    // Konteyner → hazır olanda dərc. type: STORIES və ya şəkil (lent).
    async instagram(imageUrl, story, caption) {
      if (!(await this.prepare())) return { ok: false, error: "açar yoxdur" };
      if (!fb.ig) return { ok: false, error: "səhifəyə bağlı Instagram hesabı yoxdur" };
      if (!/^https:\/\//.test(imageUrl)) return { ok: false, error: "şəklin ictimai ünvanı yoxdur" };
      const c = await form(`${encodeURIComponent(fb.ig)}/media`, story ? { media_type: "STORIES", image_url: imageUrl } : { image_url: imageUrl, caption }), cj = await json(c);
      if (!cj?.id) return { ok: false, error: `konteyner: ${errOf(cj, c)}` };
      let st = "";
      for (let i = 0; i < 20; i++) {
        st = (await get(`${encodeURIComponent(cj.id)}?fields=status_code`))?.status_code || "";
        if (st === "FINISHED" || st === "ERROR" || st === "EXPIRED") break;
        await sleep(1500);
      }
      if (st !== "FINISHED") return { ok: false, error: `konteyner statusu: ${st || "?"}` };
      const p = await form(`${encodeURIComponent(fb.ig)}/media_publish`, { creation_id: cj.id }), pj = await json(p);
      if (!pj?.id) return { ok: false, error: `dərc: ${errOf(pj, p)}` };
      const at = Date.now(), m = await get(`${encodeURIComponent(pj.id)}?fields=permalink`);
      return { ok: true, at, id: pj.id, link: m?.permalink || "" };
    },
    // Yalnız oxu: Telegram kanalı və botun yeri, Facebook səhifəsi, Instagram hesabı və həddi (sinaq --hesab).
    async yoxla(log) {
      if (tg) {
        const me = await f(`${tg}getMe`).then(json).catch(() => ({})), ch = await f(`${tg}getChat?chat_id=${encodeURIComponent(chat)}`).then(json).catch(() => ({}));
        const mem = me?.result?.id ? await f(`${tg}getChatMember?chat_id=${encodeURIComponent(chat)}&user_id=${me.result.id}`).then(json).catch(() => ({})) : {};
        log(`telegram: bot @${me?.result?.username || "?"}, kanal ${ch?.result?.title || errOf(ch)} (${ch?.result?.id || chat}), botun yeri: ${mem?.result?.status || errOf(mem)}${mem?.result?.can_post_messages ? ", yaza bilir" : ""}${mem?.result?.can_edit_messages ? ", redaktə edə bilir" : ""}`);
      } else log("telegram: TELEGRAM_BOT_TOKEN yoxdur");
      if (await this.prepare()) {
        const pg = await get(`${page}?fields=name`);
        log(`facebook: səhifə ${pg?.name || errOf(pg)}; instagram hesabı: ${fb.ig || "yoxdur"}`);
        const lim = await this.igLimit();
        log(`instagram: 24 saatlıq API həddi ${lim ? `${lim.used}/${lim.total} (${lim.meta ? "Meta config.quota_total" : "ehtiyat hədd"})` : "oxunmadı"}`);
      } else log("facebook: FB_PAGE_TOKEN/FB_PAGE_ID yoxdur");
    },
  };
}

// Bir ölçü üçün bütün iş: seçim, kart, paylaşım, açılma redaktəsi. Vəziyyəti yeniləyib qaytarır; heç vaxt atmır.
async function gonder({ d, state, sdState = {}, env = process.env, f = globalThis.fetch, log = console.log, renderFn = render, nowFn = Date.now }) {
  const o = ayarlar(env), measured = Date.parse(d?.updatedAt || "");
  const st = oxuVeziyyet(state, Number.isFinite(measured) ? measured : nowFn());
  const net = sebekeler(env, f), sum = [];
  // 1) Açılmış tıxac: əvvəlki postun altına yeniləmə (yeni bildiriş yoxdur).
  if (o.on) for (const { p, text } of aciqlar(d, st, o)) {
    const res = [];
    if (p.tg && net.has.telegram) res.push(["telegram", await net.telegramEdit(p, `${p.tg.cap}\n\n${text}`).catch(e => ({ ok: false, error: e.message }))]);
    if (p.fb?.post && net.has.facebook) res.push(["facebook", await net.facebookEdit(p, `${p.fb.cap}\n\n${text}`).catch(e => ({ ok: false, error: e.message }))]);
    p.aciq = true;
    const g = st.gun[bakuDay(measured)] ||= {}; g.aciq = (g.aciq || 0) + 1;
    log(`tıxac-paylaş: açıldı — ${p.id.replace("|", " (")}) ${res.map(([n, r]) => `${n} ${r.ok ? "✓" : `✗ ${r.error}`}`).join(" · ") || "şəbəkə yoxdur"}`);
  }
  // 2) Yeni ciddi tıxac.
  const s = secim(d, st, o);
  if (!s.post) { log(`tıxac-paylaş: ${s.yox}`); return { state: st, sum }; }
  const post = s.post, g = st.gun[post.day] ||= {};
  const head = `${bakuClock(post.t)} ${post.main.name} (${post.main.dir}) ${LEVEL[post.main.level]} ${post.main.jamKm} km${post.main.extra >= 2 ? ` +${post.main.extra} dəq` : ""}${post.others.length ? ` [+${post.others.length}]` : ""}`;
  // Sərinləmə paylaşımdan əvvəl yazılır: şəbəkə xətası olsa da eyni yol bu ölçüdən sonra təkrar cəhd edilmir (spam yoxdur).
  for (const r of [post.main, ...post.others]) st.roads[r.id] = { t: post.t, l: r.level };
  g.post = (g.post || 0) + 1;
  if (post.pik && post.nets.includes("lent")) st.lent[`${post.day}-${post.pik}`] = post.t;
  let jpg;
  try {
    const t0 = nowFn();
    const shots = await renderFn([{ html: kartHtml(post, d, "lent"), w: 1080, h: 1350 }, ...(post.nets.includes("hekaye") ? [{ html: kartHtml(post, d, "hekaye"), w: 1080, h: 1920 }] : [])], env);
    const [lent, hekaye] = shots;
    jpg = { lent, hekaye };
    log(`tıxac-paylaş: kart ${((nowFn() - t0) / 1000).toFixed(1)} s${shots.iz ? ` [${shots.iz.join(", ")} ms]` : ""} (${Math.round(lent.length / 1024)} KB${hekaye ? ` + ${Math.round(hekaye.length / 1024)} KB` : ""})`);
  } catch (e) { log(`tıxac-paylaş: ${head} — kart alınmadı: ${e.message}`); return { state: st, sum }; }
  const rec = { t: post.t, id: post.main.id }, done = [];
  const lag = at => Math.round(((at || nowFn()) - post.t) / 1000);
  const note = (n, r) => {
    const name = { hekaye: "instagram hekayə", lent: "instagram lent" }[n] || n;
    done.push(`${name} ${r.ok ? `✓ ${lag(r.at)} s${r.pay ? ` (lentdə kart ${r.pay.ours + 1}/${r.pay.total + 1})` : ""}` : r.skip ? `— ${r.skip}` : `✗ ${r.error}`}`);
    if (r.ok) { st.gecikme.push({ t: post.t, net: name, s: lag(r.at) }); sum.push({ name, link: r.link || "", s: lag(r.at) }); }
  };
  const safe = p => p.catch(e => ({ ok: false, error: String(e?.message || e).slice(0, 200) }));
  for (const n of post.nets) {
    if (n === "telegram") {
      if (!net.has.telegram) { note(n, { skip: "açar yoxdur" }); continue; }
      const cap = metn(post, "telegram"), r = await safe(net.telegram(cap, jpg.lent));
      if (r.ok) { rec.tg = { chat: r.chat, msg: r.msg, cap }; g.telegram = (g.telegram || 0) + 1; }
      note(n, r);
    } else if (n === "facebook") {
      if (!net.has.facebook) { note(n, { skip: "açar yoxdur" }); continue; }
      const pay = await safe(lentPayi(net, [st, sdState], nowFn(), o.payi));
      if (!pay.ok) { note(n, { skip: pay.sebeb || pay.error }); continue; }
      const cap = metn(post, "facebook"), r = await safe(net.facebook(cap, jpg.lent));
      if (r.ok) r.pay = pay;
      if (r.ok) { rec.fb = { post: r.post, cap }; rec.fbSrc = r.src; g.facebook = (g.facebook || 0) + 1; }
      note(n, r);
    } else if (n === "hekaye" || n === "lent") {
      if (!net.has.facebook) { note(n, { skip: "açar yoxdur" }); continue; }
      if (n === "lent") { const pay = await safe(lentPayi(net, [st, sdState], nowFn(), o.payi)); if (!pay.ok) { note(n, { skip: pay.sebeb || pay.error }); continue; } }
      // Kartlar (tıxac + son dəqiqə) 24 saatda IG_KART_24 (36): Instagram-ın 100-lük API həddindən videolara ən azı 64 yer qalır.
      const ours = igKartSay([st, sdState], nowFn());
      if (ours >= o.igKart24) { note(n, { skip: `kartlar 24 saatda ${ours}/${o.igKart24} (videolara yer)` }); continue; }
      const lim = await safe(net.igLimit());
      if (lim && lim.used >= lim.total) { note(n, { skip: `Instagram həddi ${lim.used}/${lim.total}` }); continue; }
      let src = n === "lent" ? rec.fbSrc : "";
      if (!src) { const u = await safe(net.facebook("", n === "hekaye" ? jpg.hekaye : jpg.lent, false)); src = u.ok ? u.src : ""; if (!src) { note(n, { ok: false, error: `fbcdn ünvanı alınmadı${u.error ? `: ${u.error}` : ""}` }); continue; } }
      const r = await safe(net.instagram(src, n === "hekaye", metn(post, "lent")));
      if (r.ok) g[n] = (g[n] || 0) + 1;
      note(n, r);
    }
  }
  delete rec.fbSrc;
  st.posts.push(rec);
  log(`tıxac-paylaş: ${head} → ${done.join(" · ")} | bu gün ${g.post} post (tg ${g.telegram || 0}, fb ${g.facebook || 0}, hekayə ${g.hekaye || 0}, lent ${g.lent || 0})`);
  return { state: st, sum, post };
}

// Instagram kartları (tıxac + son dəqiqə, son-deqiqe.cjs) son 24 saatda: vəziyyətlərin gecikmə qeydlərindən (uğurlu Instagram dərci).
function igKartSay(states, now) {
  return states.flatMap(s => (Array.isArray(s?.gecikme) ? s.gecikme : [])).filter(x => String(x?.net).startsWith("instagram") && now - x.t < 86400e3).length;
}

// Lentdə kartların payı (sahib, 2026-11-30: «Bizdə də 90 faizdən çox belə videolar olmalıdır»): tıxac və son dəqiqə kartlarının
// Facebook + Instagram lenti postları son 24 saatda bütün lent postlarının KART_LENT_PAYI-sindən (10%) az qalmalıdır — bu kartla birlikdə.
// Kartlar vəziyyətlərin gecikmə qeydlərindən, ümumi say API-dən (lentSay). Say alınmasa kart lentə getmir.
function lentKartSay(states, now) {
  return states.flatMap(s => (Array.isArray(s?.gecikme) ? s.gecikme : [])).filter(x => (x?.net === "facebook" || x?.net === "instagram lent") && now - x.t < 86400e3).length;
}
async function lentPayi(net, states, now, payi = 0.1) {
  const ours = lentKartSay(states, now), total = await net.lentSay(now - 86400e3);
  if (total == null) return { ok: false, sebeb: "lentin 24 saatlıq sayı alınmadı" };
  const ok = (ours + 1) < payi * (total + 1);
  return { ok, ours, total, sebeb: ok ? "" : `lentdə kart payı: ${ours + 1}/${total + 1} (${Math.round(payi * 100)}%-dən az olmalıdır)` };
}

// Gecikmə: ölçünün updatedAt-ından platformada görünənə qədər (saniyə) — median və ən pis, şəbəkə üzrə.
function gecikmeHesabi(list) {
  const by = {};
  for (const x of list || []) (by[x.net] ||= []).push(x.s);
  return Object.fromEntries(Object.entries(by).map(([n, a]) => { a.sort((x, y) => x - y); return [n, { n: a.length, median: a[Math.floor((a.length - 1) / 2)], max: a.at(-1) }]; }));
}

module.exports = { ayarlar, oxuVeziyyet, secim, aciqlar, metn, kartHtml, render, sebekeler, gonder, gecikmeHesabi, igKartSay, lentKartSay, lentPayi, SAYT };

async function main() {
  const [cmd, a, b, c, e] = process.argv.slice(2);
  if (cmd === "gonder") {
    let d = null, state = {}, sdState = {};
    try { sdState = JSON.parse(fs.readFileSync(e, "utf8")); } catch {}
    try { d = JSON.parse(fs.readFileSync(a, "utf8")); } catch { console.log("tıxac-paylaş: ölçü yoxdur"); return; }
    try { state = JSON.parse(fs.readFileSync(b, "utf8")); } catch {}
    const res = await gonder({ d, state, sdState });
    fs.writeFileSync(c, JSON.stringify(res.state));
    const gs = process.env.GITHUB_STEP_SUMMARY;
    if (gs && res.post) {
      const g = gecikmeHesabi(res.state.gecikme);
      fs.appendFileSync(gs, `### Canlı tıxac paylaşımı\n${res.post.main.name} (${res.post.main.dir}) — ${LEVEL[res.post.main.level]}, ${res.post.main.jamKm} km\n\n`
        + res.sum.map(x => `- ${x.name}: ${x.s} s${x.link ? ` — ${x.link}` : ""}`).join("\n")
        + `\n\nGecikmə (son ${res.state.gecikme.length} qeyd): ${Object.entries(g).map(([n, v]) => `${n} median ${v.median} s, ən pis ${v.max} s`).join("; ")}\n`);
    }
    return;
  }
  if (cmd === "sinaq") {
    const src = a || "https://raw.githubusercontent.com/8ulduz/8ulduz/tixac/tixac.json", dir = b || "tixac-kart";
    const d = /^https?:/.test(src) ? await fetch(src).then(r => r.json()) : JSON.parse(fs.readFileSync(src, "utf8"));
    const now = Date.parse(d.updatedAt);
    const worst = [...(d.streets || [])].sort((x, y) => RANK[y.level] - RANK[x.level] || kmNum(y.jamKm) - kmNum(x.jamKm));
    const main = worst[0] && bad(worst[0].level) ? worst[0] : { id: "Moskva prospekti|şəhərdən çıxış", name: "Moskva prospekti", dir: "şəhərdən çıxış", level: "sixtixac", jamKm: "4,5", extra: 3, at: now };
    const post = { t: now, main, others: worst.filter(r => r !== main && bad(r.level)).slice(0, 3), nets: [] };
    fs.mkdirSync(dir, { recursive: true });
    const t0 = Date.now(), shots = await render([{ html: kartHtml(post, d, "lent"), w: 1080, h: 1350 }, { html: kartHtml(post, d, "hekaye"), w: 1080, h: 1920 }]);
    const [lent, hekaye] = shots;
    fs.writeFileSync(path.join(dir, "kart-lent.jpg"), lent); fs.writeFileSync(path.join(dir, "kart-hekaye.jpg"), hekaye);
    fs.writeFileSync(path.join(dir, "kart-lent.html"), kartHtml(post, d, "lent"));
    fs.writeFileSync(path.join(dir, "metn.txt"), ["telegram", "facebook", "lent"].map(n => `--- ${n} ---\n${metn(post, n)}`).join("\n\n") + "\n");
    console.log(`kart: ${((Date.now() - t0) / 1000).toFixed(1)} s (ms: ${(shots.iz || []).join(", ")}), lent ${Math.round(lent.length / 1024)} KB, hekayə ${Math.round(hekaye.length / 1024)} KB → ${dir}`);
    if (c === "--hesab") await sebekeler().yoxla(console.log);
    return;
  }
  console.error("istifadə: tixac-paylas.cjs gonder <tixac.json> <köhnə paylas.json> <yeni paylas.json> | sinaq [tixac.json|URL] [qovluq] [--hesab]");
  process.exit(2);
}

if (require.main === module) main().catch(e => { console.error(`tıxac-paylaş: ${e.message}`); process.exit(1); });
