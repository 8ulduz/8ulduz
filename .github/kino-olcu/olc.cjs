// MÜVƏQQƏTİ — köhnə Azərbaycan kinosu üçün mənbə ölçüsü (koordinator, 2026-12-06; sahib: «keçmiş Azərbaycan kinolarından maraqlı
// kadrlar olan gündə 1-2 klip ... daima»). Birləşdirilmir; heç nə paylaşmır, repoya heç nə yazmır. Yalnız oxuyur:
// Instagram Business Discovery (bizim açarla başqa biznes hesabının mediası), videonun müddəti ffprobe ilə (fayl saxlanmır, yalnız
// başlığı oxunur), hər hesabdan 3 klipin 3 kadrı (baş, orta, son) artefakta — yad loqo / su nişanı və səhnənin bütövlüyünə baxmaq üçün.
"use strict";
const fs = require("fs"), path = require("path"), { execFile } = require("child_process");
const env = process.env, SEHIFE = Number(env.SEHIFE || 3);
const HESABLAR = String(env.HESABLAR || "").split(/[\s,]+/).filter(Boolean);
const SAHE = "id,caption,media_product_type,media_type,media_url,permalink,timestamp,like_count,comments_count,view_count";
const G = `https://graph.facebook.com/${env.FB_GRAPH_VERSION || "v27.0"}/`, tok = env.FB_PAGE_TOKEN || "";
const gizle = s => String(s || "").split(tok || "\0").join("***");
const KADR = "kadr", GUN30 = 30 * 86400e3, MAX_S = 180;

// Azərbaycanfilm və dövrün tanınmış filmləri (caption-da film adını tanımaq üçün). Ümumi söz olan adlar (Ulduz, Ailə, Görüş, Almaz,
// Sevil, İsmət, Koroğlu, Babək, Nəsimi, Fəryad) yalnız dırnaq içində sayılır.
const FILMLER = ["Arşın mal alan", "O olmasın, bu olsun", "Qayınana", "Bəxt üzüyü", "Yeddi oğul istərəm", "Əhməd haradadır", "Mən ki gözəl deyildim",
  "Bizim Cəbiş müəllim", "Ad günü", "Bəyin oğurlanması", "Alma almaya bənzər", "Şərikli çörək", "Bəxtiyar", "Ögey ana", "Uzaq sahillərdə",
  "Dədə Qorqud", "Qatır Məmməd", "Axırıncı aşırım", "İstintaq", "Bir cənub şəhərində", "Yol əhvalatı", "Evlənmək istəyirəm", "Hacı Qara",
  "Həm ziyarət, həm ticarət", "Sehrli xalat", "Kazbek qutusu", "Yenilməz batalyon", "Anın quruluşu", "Meşəyə insan gəlir", "Ölsəm bağışla",
  "Alman klinikasına şəxsi səfər", "Dəli Kür", "Bayquş gələndə", "Telefonçu qız", "Tütək səsi", "Gün keçdi", "Yeni ev", "Böyük dayaq",
  "Qaynar qazan", "Bizim küçə", "Ulduzlar sönmür", "Arxadan vurulan zərbə", "Qəribə əhvalat", "Ağ atlı oğlan", "Gilas ağacı", "Təhminə",
  "Yarasa", "Dörd bazar günü", "Sahilsiz gecə", "Bakılılar", "Mozalan", "Bəyin oğurlanması", "Qanlı zəmi", "Yuxu", "Doğma sahillər",
  "Bəxt üzüyü", "Xoşbəxtlər", "Qisas", "Babamızın babasının babası", "Asif, Vasif, Mələk", "Ev saxlayan qadın", "Sürəyya", "Toy"];
const GENEL = ["Ulduz", "Ailə", "Görüş", "Almaz", "Sevil", "İsmət", "Koroğlu", "Babək", "Nəsimi", "Fəryad"];
const norm = s => String(s || "").toLocaleLowerCase("az").normalize("NFC").replace(/[.,!?«»"“”'’…:;()\-–—]/g, " ").replace(/\s+/g, " ").trim();
function filmAdlari(caption) {
  const c = ` ${norm(caption)} `, raw = String(caption || ""), tap = new Set();
  for (const f of FILMLER) if (c.includes(` ${norm(f)} `)) tap.add(f);
  for (const f of GENEL) if (new RegExp(`[«"“]\\s*${f}\\s*[»"”]`, "iu").test(raw)) tap.add(f);
  return [...tap];
}
const dirnaqAdlari = caption => [...String(caption || "").matchAll(/[«"“]([^«»"“”\n]{2,40})[»"”]/g)].map(m => m[1].trim());

async function get(p, q) {
  const u = new URL(G + p);
  for (const [k, v] of Object.entries(q)) u.searchParams.set(k, v);
  u.searchParams.set("access_token", tok);
  try { return await (await fetch(u, { signal: AbortSignal.timeout(30000) })).json(); } catch (e) { return { error: { message: e?.name || "şəbəkə" } }; }
}
const ex = (cmd, args, timeout) => new Promise(ok => execFile(cmd, args, { timeout, maxBuffer: 1 << 20 }, (e, out) => ok(e ? null : String(out))));
const muddet = async url => { const o = await ex("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", url], 60000); return o ? Number(o.trim()) || null : null; };
async function kadrlar(url, dur, ad) {
  const f = [1, dur / 2, Math.max(1, dur - 1)].map((t, i) => [t, path.join(KADR, `${ad}-${i}.jpg`)]);
  for (const [t, file] of f) await ex("ffmpeg", ["-v", "error", "-y", "-ss", t.toFixed(1), "-i", url, "-frames:v", "1", "-vf", "scale=360:-2", file], 90000);
  const var_ = f.map(x => x[1]).filter(x => fs.existsSync(x));
  if (var_.length === 3) {
    await ex("ffmpeg", ["-v", "error", "-y", ...var_.flatMap(x => ["-i", x]), "-filter_complex", "hstack=inputs=3", path.join(KADR, `${ad}.jpg`)], 60000);
    var_.forEach(x => fs.rmSync(x, { force: true }));
  }
}
const median = a => { const s = a.filter(Number.isFinite).sort((x, y) => x - y); return s.length ? s[Math.floor((s.length - 1) / 2)] : null; };
const tarix = t => t ? new Date(Date.parse(t) + 4 * 3600e3).toISOString().slice(0, 10) : "—";
const qisa = s => String(s || "").replace(/\s+/g, " ").replace(/\|/g, "/").trim().slice(0, 60);

async function hesab(ig, ad) {
  const media = [];
  let after = "", melumat = null;
  for (let i = 0; i < SEHIFE; i++) {
    const m = `media${after ? `.after(${after})` : ""}.limit(50){${SAHE}}`;
    const j = await get(encodeURIComponent(ig), { fields: `business_discovery.username(${ad}){${i ? "" : "username,name,followers_count,media_count,"}${m}}` });
    if (j?.error) { if (!i) return { ad, gorunmur: gizle(j.error.message).slice(0, 160) }; break; }
    if (!i) melumat = { ad: j.business_discovery?.name, izleyici: j.business_discovery?.followers_count, media: j.business_discovery?.media_count };
    media.push(...(j.business_discovery?.media?.data || []));
    after = j.business_discovery?.media?.paging?.cursors?.after || "";
    if (!after) break;
  }
  const videolar = media.filter(x => x.media_type === "VIDEO");
  for (let i = 0; i < videolar.length; i += 8)
    await Promise.all(videolar.slice(i, i + 8).map(async v => { v.dur = v.media_url ? await muddet(v.media_url) : null; v.filmler = filmAdlari(v.caption); }));
  const indi = Date.now(), son30 = media.filter(x => indi - Date.parse(x.timestamp) < GUN30);
  const filmKlip = videolar.filter(v => v.filmler.length && v.dur && v.dur <= MAX_S);
  const filmSet = new Set(videolar.flatMap(v => v.filmler)), dirnaqSet = new Set(videolar.flatMap(v => dirnaqAdlari(v.caption)));
  // Kadrlar: 3 klip — əvvəl film adı olan ≤3 dəq, yoxsa istənilən ≤3 dəq video.
  const secim = [...filmKlip, ...videolar.filter(v => v.dur && v.dur <= MAX_S && !filmKlip.includes(v))].slice(0, 3);
  fs.mkdirSync(KADR, { recursive: true });
  for (const [i, v] of secim.entries()) { v.kadr = `${ad.replace(/[^\w.-]/g, "_")}-${i + 1}`; await kadrlar(v.media_url, v.dur, v.kadr); }
  return {
    ad, ...melumat, oxunan: media.length, video: videolar.length, reels: media.filter(x => x.media_product_type === "REELS").length,
    son: tarix(media[0]?.timestamp), son30: son30.length, son30video: son30.filter(x => x.media_type === "VIDEO").length,
    muddetOxunan: videolar.filter(v => v.dur).length, medianS: median(videolar.map(v => v.dur)),
    ilk10baxis: videolar.slice(0, 10).map(v => v.view_count ?? null), filmAdi: [...filmSet], dirnaqAdi: dirnaqSet.size,
    filmKlip3dq: filmKlip.length, video3dq: videolar.filter(v => v.dur && v.dur <= MAX_S).length,
    kadrlar: secim.map(v => ({ kadr: `${v.kadr}.jpg`, dur: v.dur, baxis: v.view_count ?? null, filmler: v.filmler, permalink: v.permalink, tarix: tarix(v.timestamp), metn: qisa(v.caption) })),
    videolar: videolar.map(({ media_url, ...v }) => ({ ...v, caption: qisa(v.caption) }))
  };
}

(async () => {
  if (!tok) { console.log("FB_PAGE_TOKEN yoxdur"); process.exitCode = 1; return; }
  let ig = /^\d{5,25}$/.test(String(env.IG_USER_ID || "")) ? env.IG_USER_ID : "";
  if (!ig && env.FB_PAGE_ID) ig = String((await get(encodeURIComponent(env.FB_PAGE_ID), { fields: "instagram_business_account" }))?.instagram_business_account?.id || "");
  if (!ig) { console.log("Instagram hesabımız tapılmadı"); process.exitCode = 1; return; }
  const netice = [];
  for (const ad of HESABLAR) netice.push(await hesab(ig, ad));
  const L = ["## Köhnə Azərbaycan kinosu: Instagram mənbələrinin ölçüsü (yalnız oxuyur)", "",
    `Hər hesabın son ${SEHIFE * 50} mediasına qədər. «≤3 dəq film klipi» — caption-da tanınan film adı olan və ≤180 s video (bütövlüyü kadrla yoxlanır).`, "",
    "| Hesab | BD | İzləyici | Media | Oxunan | Video | Reels | Son paylaşım | 30 gündə (video) | Median s | İlk 10 videonun baxışı | Film adı (ayrı) | ≤3 dəq film klipi |",
    "|---|---|---:|---:|---:|---:|---:|---|---|---:|---|---:|---:|"];
  for (const h of netice) {
    if (h.gorunmur) { L.push(`| @${h.ad} | görünmür: ${h.gorunmur.replace(/\|/g, "/")} | | | | | | | | | | | |`); continue; }
    L.push(`| @${h.ad} | var | ${h.izleyici ?? "?"} | ${h.media ?? "?"} | ${h.oxunan} | ${h.video} (müddət ${h.muddetOxunan}) | ${h.reels} | ${h.son} | ${h.son30} (${h.son30video}) | ${h.medianS?.toFixed(0) ?? "—"} | ${h.ilk10baxis.map(x => x ?? "—").join(", ")} | ${h.filmAdi.length} (dırnaqda ${h.dirnaqAdi}) | ${h.filmKlip3dq} / ${h.video3dq} |`);
  }
  L.push("", "### Tanınan film adları", "");
  for (const h of netice.filter(h => !h.gorunmur)) L.push(`- @${h.ad}: ${h.filmAdi.join(", ") || "—"}`);
  L.push("", "### Kadr üçün seçilən klipler (artefakt kadr/)", "", "| Hesab | Kadr | Müddət | Baxış | Film | Tarix | Keçid | Mətn |", "|---|---|---:|---:|---|---|---|---|");
  for (const h of netice.filter(h => !h.gorunmur)) for (const k of h.kadrlar)
    L.push(`| @${h.ad} | ${k.kadr} | ${k.dur?.toFixed(1) ?? "—"} | ${k.baxis ?? "—"} | ${k.filmler.join(", ") || "—"} | ${k.tarix} | ${k.permalink} | ${k.metn} |`);
  console.log(L.join("\n"));
  fs.writeFileSync("olcu.json", JSON.stringify(netice, null, 1));
})();
