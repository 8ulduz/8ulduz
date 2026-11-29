// Rəqib Instagram hesablarının təhlili (2026-11-29, sahibin 7 sualı). YALNIZ OXUYUR: heç nə paylaşmır, main-ə yazmır.
// Business Discovery ilə hər hesabın son ~100 mediası; Reels-lərdən ən çox baxılan 20-si; faylı açıq olanların uzunluğu və səs səviyyəsi
// (ffprobe/ffmpeg, fayl işdən sonra silinir); ən çox baxılan N-i Gemini ilə nümunə yoxlaması (səs növü, ekran yazısı, mənşə, mövzu).
"use strict";
const fs = require("fs"), path = require("path"), { execFileSync } = require("child_process");
const VS = require("./video-ssenari.cjs");
const env = process.env, f = globalThis.fetch;
const G = `https://graph.facebook.com/${env.FB_GRAPH_VERSION || "v27.0"}/`;
const HESABLAR = String(env.KESF_HESAB || "").split(",").map(s => s.trim()).filter(Boolean);
const TOP = Number(env.KESF_TOP || 20), NUMUNE = Number(env.KESF_NUMUNE || 5), SEHIFE = Number(env.KESF_SEHIFE || 3);
const OUT = env.KESF_OUT || "kesf";
const gizle = s => String(s ?? "").split(env.FB_PAGE_TOKEN || "\u0000").join("***");
const wait = ms => new Promise(ok => setTimeout(ok, ms));
const SAHE = "id,caption,media_product_type,media_type,media_url,permalink,timestamp,like_count,comments_count,view_count";

async function gjson(params) {
  const r = await f(`${G}${encodeURIComponent(env.IG_USER_ID)}?${new URLSearchParams({ ...params, access_token: env.FB_PAGE_TOKEN })}`,
    { signal: AbortSignal.timeout(30000) }).catch(e => ({ json: async () => ({ error: { message: e?.name || "şəbəkə" } }) }));
  return r.json().catch(() => ({}));
}

async function hesab(u) {
  const items = []; let after = "", info = {}, error = "";
  for (let p = 0; p < SEHIFE; p++) {
    const m = `media${after ? `.after(${after})` : ""}.limit(50){${SAHE}}`;
    let j = await gjson({ fields: `business_discovery.username(${u}){username,name,biography,followers_count,media_count,${m}}` });
    if (j?.error && p === 0) { // view_count bəzi hesablarda xəta verə bilər
      j = await gjson({ fields: `business_discovery.username(${u}){username,name,biography,followers_count,media_count,${m.replace(",view_count", "")}}` });
    }
    if (j?.error) { error = gizle(`${j.error.message || ""} (#${j.error.code || ""})`).slice(0, 200); break; }
    const b = j.business_discovery || {};
    if (!p) info = { followers: b.followers_count ?? null, media_count: b.media_count ?? null, name: b.name || "", bio: String(b.biography || "").slice(0, 200) };
    items.push(...(b.media?.data || []));
    after = b.media?.paging?.cursors?.after || "";
    if (!after) break;
    await wait(500);
  }
  return { u, ...info, error, items };
}

function probe(file) {
  try {
    const j = JSON.parse(execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration:stream=codec_type,width,height", "-of", "json", file], { encoding: "utf8" }));
    const st = j.streams || [], v = st.find(s => s.codec_type === "video");
    const out = { dur: Math.round(Number(j.format?.duration) * 10) / 10 || null, audio: st.some(s => s.codec_type === "audio"), w: v?.width, h: v?.height };
    return out;
  } catch (e) { return { probe_error: String(e?.message || e).slice(0, 120) }; }
}
function volume(file) {
  try {
    const r = require("child_process").spawnSync("ffmpeg", ["-hide_banner", "-nostats", "-i", file, "-vn", "-af", "volumedetect", "-f", "null", "-"], { encoding: "utf8" });
    const s = r.stderr || "";
    const mean = s.match(/mean_volume:\s*(-?[\d.]+)/), max = s.match(/max_volume:\s*(-?[\d.]+)/);
    return { mean_db: mean ? Number(mean[1]) : null, max_db: max ? Number(max[1]) : null };
  } catch { return {}; }
}

async function yukle(url, file) {
  const r = await f(url, { signal: AbortSignal.timeout(60000) }).catch(() => null);
  if (!r?.ok) return 0;
  const len = Number(r.headers.get("content-length") || 0);
  if (len > 40e6) return 0;
  const b = Buffer.from(await r.arrayBuffer());
  if (b.length > 40e6) return 0;
  fs.writeFileSync(file, b);
  return b.length;
}

const ISTIQAMET = "ordu/şəhid/qazi; tanınmış adamın həyatı və itkisi; insan hekayəsi; polis və cinayət; fırıldaq/istehlakçı; avto və digər qəzalar; sakin şikayəti; faktiki hava hadisəsi; yerli idman; xarici futbol; avto yarış və yarış qəzaları; konsert və şou; Türkiyədən viral; texnologiya və oyun; ekstremal an";
const PROMPT = `Sən sosial media analitikisən. Bu Instagram Reels videosuna (səs də daxil) və aşağıdakı başlıq mətninə bax, yalnız JSON qaytar:
{"ses":"diktor|orijinal_nitq|orijinal_muhit|musiqi|musiqi_ve_nitq|sessiz","dil":"az|ru|tr|en|digər|yox","ekran_yazisi":"yox|qisa_basliq|alt_zolaq|altyazi|uzun_metn","menseyi":"oz_cekilis|oxucu_gonderib|basqa_sosial_hesab|tv|xarici_viral|kamera_cctv|si_animasiya|bilinmir","menseyi_sübut":"qısa","movzu":"aşağıdakı 15 istiqamətdən biri və ya 'digər: <qısa ad>'","qisa":"videoda nə var, 1 cümlə azərbaycanca","kredit":"başqa müəllifin adı görünürsə və ya mətndə varsa, yoxsa boş"}
«diktor» = kadr arxasından oxunan xəbər mətni; «orijinal_nitq» = kadrdakı adamların öz danışığı; «orijinal_muhit» = hadisənin öz səsi (nitqsiz).
15 istiqamət: ${ISTIQAMET}.
Başlıq mətni: `;
const MOVZU_PROMPT = `Aşağıdakı Instagram Reels başlıqlarını mövzuya görə təsnif et. 15 istiqamət: ${ISTIQAMET}. Uyğun deyilsə «digər: <qısa ad>» yaz.
Yalnız JSON massivi qaytar: [{"i":nömrə,"movzu":"..."}]. Başlıqlar:
`;

async function main() {
  if (!env.FB_PAGE_TOKEN) throw new Error("FB_PAGE_TOKEN yoxdur");
  if (!/^d{5,25}$/.test(String(env.IG_USER_ID || ""))) {
    const r = await f(`${G}${encodeURIComponent(env.FB_PAGE_ID)}?${new URLSearchParams({ fields: "instagram_business_account", access_token: env.FB_PAGE_TOKEN })}`).then(r => r.json()).catch(() => ({}));
    env.IG_USER_ID = String(r?.instagram_business_account?.id || "");
    if (!env.IG_USER_ID) throw new Error("Instagram hesabı tapılmadı");
  }
  fs.mkdirSync(OUT, { recursive: true });
  const tmp = fs.mkdtempSync("/tmp/kesf-");
  const res = [];
  for (const u of HESABLAR) {
    const h = await hesab(u);
    const reels = h.items.filter(x => x.media_product_type === "REELS");
    const olcu = x => x.view_count ?? null;
    const top = [...reels].sort((a, b) => (olcu(b) ?? -1) - (olcu(a) ?? -1) || (b.like_count ?? 0) - (a.like_count ?? 0)).slice(0, TOP);
    console.log(`${u}: ${h.error || `${h.items.length} media, ${reels.length} Reels, baxışı olan ${reels.filter(x => x.view_count != null).length}, faylı açıq ${reels.filter(x => x.media_url).length}`}`);
    // Mövzu (başlıqdan, bir sorğu)
    if (top.length && env.GEMINI_API_KEY) {
      const txt = top.map((x, i) => `${i}. ${String(x.caption || "").replace(/\s+/g, " ").slice(0, 300)}`).join("\n");
      const r = await VS.gemini(MOVZU_PROMPT + txt, env.GEMINI_API_KEY, f, () => {}, env);
      try { for (const m of JSON.parse(r || "[]")) if (top[m.i]) top[m.i].movzu_baslig = m.movzu; } catch {}
    }
    for (let i = 0; i < top.length; i++) {
      const x = top[i];
      if (!x.media_url) continue;
      const file = path.join(tmp, `${u}-${i}.mp4`);
      const n = await yukle(x.media_url, file);
      if (!n) { x.yuklenmedi = true; continue; }
      x.bytes = n;
      Object.assign(x, probe(file));
      if (x.audio) Object.assign(x, volume(file));
      if (i < NUMUNE && env.GEMINI_API_KEY && n < 14e6) {
        const parts = [{ inline_data: { mime_type: "video/mp4", data: fs.readFileSync(file).toString("base64") } }, { text: PROMPT + String(x.caption || "").slice(0, 600) }];
        const r = await VS.gemini(parts, env.GEMINI_API_KEY, f, () => {}, env);
        try { x.gemini = JSON.parse(String(r || "").replace(/^```json|```$/g, "")); } catch { x.gemini = { xeta: String(r ?? "cavab yox").slice(0, 120) }; }
        await wait(4000);
      }
      fs.rmSync(file, { force: true });
    }
    const strip = x => { const { media_url, ...rest } = x; return { ...rest, caption: String(x.caption || "").slice(0, 500), fayl_acik: !!media_url }; };
    res.push({ u: h.u, followers: h.followers, media_count: h.media_count, name: h.name, bio: h.bio, error: h.error,
      n: h.items.length, reels: reels.length, ilk: h.items.at(-1)?.timestamp || "", son: h.items[0]?.timestamp || "",
      top: top.map(strip), hamisi: h.items.map(x => ({ id: x.id, t: x.timestamp, type: x.media_product_type, v: x.view_count ?? null, l: x.like_count ?? null, c: x.comments_count ?? null,
        p: x.permalink, cap: String(x.caption || "").replace(/\s+/g, " ").slice(0, 300) })) });
    fs.writeFileSync(path.join(OUT, "kesf.json"), JSON.stringify(res, null, 1));
  }
  console.log(`hazır: ${res.length} hesab`);
}
main().catch(e => { console.error(gizle(e?.stack || e)); process.exit(1); });
