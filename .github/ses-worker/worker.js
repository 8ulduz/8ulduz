// 8ULDUZ «Dinlə» serveri — Cloudflare Workers (pulsuz plan). Sahib, 2026-11-08: «anında», «səs babək olsun», «pullu heç nə olmasın».
// GET /ses?u=<mənbə>&id=<xəbər id>&t=<başlıq>&s=<mənbə adı> → audio/mpeg, basılan anda, Babək (az-AZ) səsi ilə:
//   1) Cloudflare keşi (bu xəbəri əvvəl dinləyən olubsa) → dərhal;
//   2) hazır tam səs (8ulduz/ses reposu, xəbər çıxandan 1–2 dəqiqə sonra hazır olur) → dərhal;
//   3) hələ hazır deyilsə: mənbədən TAM mətn + Babək səsi. Əvvəl Azure (AZURE_KEY işləyirsə); 401/403 və ya açar yoxdursa
//      dərhal pulsuz Edge «Ucadan oxu» (az-AZ-BabekNeural, edge-tts.js — ses.py ilə eyni səs) → axınla.
//   Heç biri alınmasa 503: sayt hazır səsi gözləyir.
// GET /?u=<mənbə> → {"text": "..."} (cihaz səsi üçün tam mətn).
// Yalnız 8ulduz.az səhifəsindən gələn sorğu qəbul olunur. Sirlər Cloudflare-də: AZURE_KEY (gizli, istəyə bağlı), AZURE_REGION.
// Yükləmə: .github/ses-worker qovluğunda «npx wrangler deploy».

import { forVoice, setLexicon } from "./az-text.js";
import { synthesize as edgeSpeak, VOICE, RATE } from "./edge-tts.js";

const SITE =/^https:\/\/(?:www\.)?8ulduz\.az(?:\/|$)/;
const UA = "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Mobile Safari/537.36 8ulduz-dinle";
const MAX_CHARS = 6000, READY = "https://raw.githubusercontent.com/8ulduz/ses/main/";

export default {
  async fetch(req, env, ctx) {
    const url = new URL(req.url), cors = { "Access-Control-Allow-Origin": "https://8ulduz.az", "Vary": "Origin" };
    if (req.method === "OPTIONS") return new Response(null, { headers: { ...cors, "Access-Control-Allow-Methods": "GET" } });
    if (url.pathname === "/saglam") return new Response(env.AZURE_KEY ? "ok azure edge" : "ok edge",
      { headers: { ...cors, "X-Babek-Rate": RATE, "Access-Control-Expose-Headers": "X-Babek-Rate" } });
    if (!SITE.test(req.headers.get("Origin") || req.headers.get("Referer") || "")) return new Response("forbidden", { status: 403 });
    let src;
    try { src = new URL(url.searchParams.get("u") || ""); } catch { return new Response("bad url", { status: 400 }); }
    if (src.protocol !== "https:" || /^[\d.]+$|^\[|(^|\.)(localhost|internal|local)$/.test(src.hostname)) return new Response("bad url", { status: 400 });
    return url.pathname === "/ses" ? audio(req, env, ctx, src, url.searchParams, cors) : textJson(ctx, src, cors, LETTER[url.searchParams.get("l")] ? url.searchParams.get("l") : "az", url.searchParams.get("t") || "");
  },
};

// Vaxt hədləri (2026-11-29, sahib: «gözqırpımı»): əvvəl heç biri yox idi — cavab verməyən mənbə, GitHub və ya Azure səsi və
// sayt düyməsini asılı saxlayırdı. SRC_MS gövdəyə də aiddir (HTML 1,5 MB-dək); READY_MS və AZURE_MS yalnız başlıqlara: səs axınla
// gəlir, uzun xəbərin axını kəsilməsin. Saytın mətn sorğusu 7 s gözləyir (assets/dinle.js).
export const SRC_MS = 6000, READY_MS = 4000, AZURE_MS = 6000, EDGE_MS = 8000;
export function headersWithin(url, opts, ms, fetchFn = fetch) {
  const c = new AbortController(), t = setTimeout(() => c.abort(new DOMException("vaxt həddi", "TimeoutError")), ms);
  return fetchFn(url, { ...opts, signal: c.signal }).finally(() => clearTimeout(t));
}

async function sourceText(src, lang = "az") {
  try {
    const r = await fetch(src.href, { headers: { "User-Agent": UA, "Accept": "text/html" }, redirect: "follow", signal: AbortSignal.timeout(SRC_MS) });
    if (r.ok && /html/.test(r.headers.get("content-type") || "")) return cut(extract(decode(await r.arrayBuffer(), r.headers.get("content-type") || "").slice(0, 1_500_000), lang));
  } catch {}
  return "";
}

// Səhifənin kodlaşdırması: bəzi rus saytları (Sport.ru, Interfax) windows-1251 ilə yazır — UTF-8 kimi oxunanda hərflər itir,
// mətn tapılmırdı. Kodlaşdırma başlıqdan və ya <meta charset>-dən götürülür; mühit tanımırsa kiril cədvəli əl ilə açılır.
const CP1251 = { 0x85: "…", 0x91: "‘", 0x92: "’", 0x93: "“", 0x94: "”", 0x96: "–", 0x97: "—", 0xa0: " ", 0xa8: "Ё", 0xab: "«", 0xb8: "ё", 0xb9: "№", 0xbb: "»" };
export function decode(buf, contentType = "") {
  const bytes = new Uint8Array(buf);
  let head = "";
  for (let i = 0; i < Math.min(bytes.length, 3000); i++) head += String.fromCharCode(bytes[i]);
  const cs = ((contentType.match(/charset=["']?([\w-]+)/i) || head.match(/<meta[^>]+charset=["']?([\w-]+)/i) || [])[1] || "utf-8").toLowerCase();
  if (/^(utf-?8|utf8)$/.test(cs)) return new TextDecoder("utf-8").decode(bytes);
  try { return new TextDecoder(cs).decode(bytes); } catch {}
  if (!/1251|cyrillic/.test(cs)) return new TextDecoder("utf-8").decode(bytes);
  let out = "";
  for (const b of bytes) out += b < 0x80 ? String.fromCharCode(b) : b >= 0xc0 ? String.fromCharCode(b + 0x350) : CP1251[b] || " ";
  return out;
}

// Cihaz səsi üçün mətn (sayt: assets/dinle.js). Azərbaycan xəbərində «say» da gəlir (2026-11-24): eyni mətn Babəkin oxunuş
// qaydaları ilə (rəqəm, tarix, qısaltma sözlə; t= başlıq verilibsə mətnin əvvəlindəki başlıq atılır) — cihazın səsi də
// «noyabrın iyirmi beşində» oxusun. Keşdə yalnız mənbənin mətni saxlanır, «say» hər sorğuda hazırlanır (başlıqdan asılıdır).
async function textJson(ctx, src, cors, lang = "az", title = "") {
  const cache = caches.default, key = new Request(`https://dinle.cache/t3/${lang}/${encodeURIComponent(src.href)}`);
  const hit = await cache.match(key);
  const headers = { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "public, max-age=86400" };
  let text = "";
  if (hit) text = String((await hit.json().catch(() => ({}))).text || "");
  else {
    text = await sourceText(src, lang);
    if (text) ctx.waitUntil(cache.put(key, new Response(JSON.stringify({ text }), { headers })));
  }
  const out = { text };
  if (lang === "az" && text) { await lexicon(); out.say = forVoice(dropTitle(text, clean(title).slice(0, 300))); }
  return new Response(JSON.stringify(out), { headers: { ...headers, ...cors } });
}
const dropTitle = (text, title) => { const t = title.replace(/[.!?…\s]+$/, ""); return t && text.startsWith(t) ? text.slice(t.length).replace(/^[\s.!?…:]+/, "") : text; };

// Hazır səslərin siyahısı (8ulduz/ses index.json, ses.py yazır: «ids» — faylı olan xəbərlər, «q» — mətnsiz yazılmışlar). Dəqiqədə bir
// dəfə gətirilir və bir dəfə açılır (isolate yaddaşı): ~70 KB JSON-u hər sorğuda açmaq pulsuz planın 10 ms CPU həddini yeyirdi.
// Alınmasa null (yadda qalmır, növbəti sorğu yenidən soruşur): onda hazır fayl əvvəlki kimi birbaşa yoxlanır.
let idxMemo = { m: -1, f: null, p: null };
export function readyIndex(now = Date.now()) {
  const m = Math.floor(now / 6e4), f = globalThis.fetch;
  if (idxMemo.m !== m || idxMemo.f !== f) {
    const memo = idxMemo = { m, f, p: null };
    memo.p = headersWithin(`${READY}index.json?m=${m}`, { cf: { cacheTtl: 60 } }, READY_MS, f).then(r => (r.ok ? r.json() : null))
      .then(j => (j && Array.isArray(j.ids) ? { ids: new Set(j.ids), q: new Set(j.q || []),
        old: id => !j.g?.includes(id) && (j.brPrev?.[id] ?? j.br) !== RATE } : null)).catch(() => null)
      .then(x => { if (!x && idxMemo === memo) idxMemo = { m: -1, f: null, p: null }; return x; });
  }
  return idxMemo.p;
}

// Keş açarı: səsi müəyyən edən hər şey (ünvan, id, başlıq, mənbə adı). Əvvəl açar yalnız ünvan idi: saxta Referer ilə bir sorğu
// istənilən başlığı (və ya başqa xəbərin hazır səsini) həmin ünvanın bütün sonrakı dinləyicilərinə 24 saatlıq keşləyə bilirdi.
// a4 (2026-11-23): Babək Saranın oxunuş qaydaları ilə oxuyur (az-text.js) — köhnə oxunuşlu səslər keşdən verilmir.
// a5 (2026-11-24): başlıq oxunmur, ayın günü, tarix, saat, ixtisar, mötərizə fasiləsi — köhnə səslər keşdən verilmir.
async function audioKey(src, id, t, s) {
  const sum = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode([VOICE, RATE, id, t, s].join("\n"))));
  return `https://dinle.cache/a5/${[...sum.slice(0, 8)].map(b => b.toString(16).padStart(2, "0")).join("")}/${encodeURIComponent(src.href)}`;
}

async function audio(req, env, ctx, src, q, cors) {
  const id = q.get("id") || "", t = clean(q.get("t") || "").slice(0, 300), s = clean(q.get("s") || "").slice(0, 80);
  const cache = caches.default, key = new Request(await audioKey(src, id, t, s), { headers: req.headers.get("Range") ? { Range: req.headers.get("Range") } : {} });
  const hit = await cache.match(key);
  if (hit) return withHeaders(hit, cors);
  // Səs axınla verilir və eyni vaxtda keşə yazılır (yalnız tam alınıbsa: okP).
  // Hazır səs (8ulduz/ses) keşdə 1 saat qalır, 24 yox: səs işi xəbəri yenidən səsləndirəndə (oxunuş düzəlişi) yenisi tez çatsın.
  const keep = (res, okP = true, ttl = 86400) => {
    const [a, b] = res.body.tee();
    const headers = { ...AUDIO_HEADERS, "Cache-Control": `public, max-age=${ttl}` };
    ctx.waitUntil(Promise.all([new Response(b).arrayBuffer(), okP]).then(([buf, ok]) =>
      ok && buf.byteLength > 3000 && cache.put(new Request(key.url), new Response(buf, { headers }))).catch(() => {}));
    // Axın bitməyibsə brauzer yarımçıq mətni tam səs kimi yadda saxlamasın.
    const responseHeaders = { ...headers, ...cors };
    if (okP !== true) responseHeaders["Cache-Control"] = "no-store";
    return new Response(a, { headers: responseHeaders });
  };
  if (/^[0-9a-f]{16}$/.test(id)) {
    // Hazır səs faylı siyahı ilə PARALEL soruşulur (2026-11-29): əvvəl əvvəlcə siyahı, sonra fayl gəlirdi, ilk dinləyici ikisini
    // ardıcıl gözləyirdi (canlı ölçü: ilk səs 0,43–2,0 s, keşdən 30–80 ms).
    // Dəqiqə nişanı və 404-ün keşlənməməsi: səs hazır olan kimi verilir (əvvəlki «hələ yoxdur» cavabı 5 dəqiqə yadda qalmır).
    const readyP = headersWithin(`${READY}${id}.mp3?m=${Math.floor(Date.now() / 6e4)}`, { cf: { cacheTtlByStatus: { "200-299": 300, "400-599": -1 } } }, READY_MS).catch(() => null);
    const drop = () => { readyP.then(r => r?.body?.cancel()).catch(() => {}); };
    const idx = await readyIndex();
    // Hazır səsi yalnız başlıq və xülasədən ibarət xəbər (index.json «q»: səs işi mənbə səhifəsini ala bilməyib — Report, Oxu.az
    // GitHub-a cavab vermir): dinləyən basanda əvvəl mənbədən tam mətn sınanır. Alınmasa və ya Azure cavab verməsə hazır səs verilir.
    if (idx?.q.has(id)) {
      const body = await sourceText(src);
      const r = body ? await tts(env, script(t, s, body)) : null;
      if (r?.ok) { drop(); return keep(r); }
    }
    // Siyahıda yoxdursa səs hələ hazır deyil: faylın 404-ünü gözləmədən dərhal canlı səsə. Siyahı alınmayıbsa fayl yoxlanır.
    if (!idx || idx.ids.has(id)) {
      const r = await readyP;
      // Köhnə tempdəki səs yenilənir. O vaxta qədər çalınır, amma yeni
      // faylı bir saatlıq keşin arxasında saxlamırıq.
      if (r?.ok) return keep(r, true, idx?.old(id) ? 60 : 3600);
    } else drop();
  }
  // Basılan anda (sahib: «anında»): «<mənbə> xəbər verir.» dərhal səslənir (ilk səs ~0,5 s); mənbədən tam mətn paralel gəlir
  // və arxasınca səslənir — bir axın. Başlıq oxunmur (2026-11-24); mətn alınmasa başlıq oxunur, amma səs keşə yazılmır.
  const head = s ? `${s} xəbər verir.` : "";
  const tailP = sourceText(src).then(b => { const full = script(t, s, b); return { body: !!b, tail: head && full.startsWith(head) ? full.slice(head.length).trim() : full }; });
  if (!head) {
    const { body, tail } = await tailP;
    if (!tail) return new Response("mətn yoxdur", { status: 422, headers: cors });
    const [first, rest] = firstSentence(tail);
    const r = await tts(env, first);
    if (!r?.ok) return new Response("səs yox", { status: 503, headers: cors });
    if (!rest) return keep(r, body);
    const { res, complete } = concatSpeech(r, () => tts(env, rest));
    return keep(res, body && complete);
  }
  const r1 = await tts(env, head);
  if (!r1?.ok) return new Response("səs yox", { status: 503, headers: cors });
  // İlk cümlə ayrıca: mənbə səslənərkən mətnin əvvəli hazırlanır, qalanı onun ardınca. Dinləyici tam faylı gözləmir.
  const r2P = tailP.then(async x => {
    if (!x.tail) return { body: x.body, first: null, rest: "" };
    const [first, rest] = firstSentence(x.tail);
    return { body: x.body, first: await tts(env, first), rest };
  });
  const { readable, writable } = new TransformStream();
  const okP = (async () => {
    await r1.body.pipeTo(writable, { preventClose: true });
    const { body, first, rest } = await r2P;
    if (first?.ok) await first.body.pipeTo(writable, { preventClose: true });
    let restOk = !rest;
    if (rest) {
      const r3 = await tts(env, rest);
      if (r3?.ok) { await r3.body.pipeTo(writable, { preventClose: true }); restOk = true; }
    }
    await writable.close();
    return !!first?.ok && restOk && body;   // mətn alınmayıbsa (yalnız başlıq oxunub) keşə yazılmır: 1-2 dəqiqə sonra hazır olan tam səs 24 saat gecikməsin
  })().catch(async () => { try { await writable.abort(); } catch {} return false; });
  return keep(new Response(readable), okP);
}

// İlk cümlə və ya qısa abzas: nöqtədən sonra kəsilir. Qalanı ayrıca səslənir ki, ilk səs tez başlasın.
export function firstSentence(text) {
  const s = String(text || "").trim();
  const m = s.match(/^[\s\S]{12,}?[.!?…](?=\s|$)/);
  if (!m || m[0].length >= s.length) return [s, ""];
  return [m[0].trim(), s.slice(m[0].length).trim()];
}

function concatSpeech(first, next) {
  const { readable, writable } = new TransformStream();
  const complete = (async () => {
    await first.body.pipeTo(writable, { preventClose: true });
    const r = await next();
    if (r?.ok) await r.body.pipeTo(writable, { preventClose: true });
    await writable.close();
    return !!r?.ok;
  })().catch(async () => { try { await writable.abort(); } catch {} return false; });
  return { res: new Response(readable), complete };
}

// Oxunuş lüğəti (Saranın: .github/ses-server/ses-lugat.json + həftəlik əlavələr ses-lugat budağında): işçi açılanda bir dəfə
// gətirilir (Cloudflare keşi 1 saat), 6 saatdan bir yenilənir. İlk səsi gözlətməsin deyə ən çox 400 ms gözlənilir; alınmasa
// qaydalar lüğətsiz işləyir və növbəti sorğu yenidən soruşur.
const LUGAT = ["https://raw.githubusercontent.com/8ulduz/8ulduz/ses-lugat/lugat.json", "https://raw.githubusercontent.com/8ulduz/8ulduz/main/.github/ses-server/ses-lugat.json"];
let lexP = null, lexAt = 0;
export function lexicon(fetchFn = fetch, wait = 400) {
  if (!lexP || Date.now() - lexAt > 6 * 3600e3) {
    lexAt = Date.now();
    lexP = Promise.all(LUGAT.map(u => fetchFn(u, { cf: { cacheTtl: 3600 } }).then(r => (r.ok ? r.json() : {})).catch(() => ({}))))
      .then(([extra, base]) => { const n = setLexicon(extra, base); if (!n) lexP = null; return n; });
  }
  return Promise.race([lexP, new Promise(r => setTimeout(r, wait))]);
}

// Babəkə gedən mətn Saranın oxunuş qaydalarından keçir (sahib, 2026-11-23: «saytda da düzgün oxunsun»): rəqəm şəkilçisi ilə,
// qısaltma (ABŞ, NATO), sayt və mənbə adı, inisial, dərəcə, xarici ad. Hazır səsdə də eynisi (.github/scripts/ses.py).
const tts = async (env, text) => {
  await lexicon();
  const spoken = forVoice(text);
  if (env.AZURE_KEY) {
    const r = await azure(env, spoken);
    if (r?.ok) return r;
    // 401/403: açar rədd olunub — gözləmədən Edge. Digər Azure xətalarında da pulsuz Edge ehtiyatdır.
  }
  return edgeSpeak(spoken, fetch, EDGE_MS).catch(() => null);
};
const azure = (env, text) => headersWithin(`https://${env.AZURE_REGION || "westeurope"}.tts.speech.microsoft.com/cognitiveservices/v1`, {
  method: "POST",
  headers: { "Ocp-Apim-Subscription-Key": env.AZURE_KEY, "Content-Type": "application/ssml+xml", "X-Microsoft-OutputFormat": "audio-24khz-48kbitrate-mono-mp3", "User-Agent": "8ulduz-dinle" },
  body: `<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="az-AZ"><voice name="${VOICE}"><prosody rate="${RATE}" pitch="+0%">${xml(text)}</prosody></voice></speak>`,
}, AZURE_MS).catch(() => null);

const AUDIO_HEADERS = { "Content-Type": "audio/mpeg", "Cache-Control": "public, max-age=86400", "Accept-Ranges": "bytes" };
const withHeaders = (res, cors) => { const h = new Headers(res.headers); for (const [k, v] of Object.entries(cors)) h.set(k, v); return new Response(res.body, { status: res.status, headers: h }); };
const xml = s => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
// Oxunan mətn (ses.py script_of ilə eyni): «<mənbə> xəbər verir.» və xəbərin mətni. Başlıq oxunmur (sahib, 2026-11-24:
// «başlıqları oxumasın»); mətn başlıqla başlayırsa o hissə atılır. Mətn yoxdursa (və ya başlığın təkrarıdır) başlıq oxunur.
const MIN_TEXT = 20;
export function script(title, source, body) {
  const t = title.replace(/[.!?…\s]+$/, "");
  let rest = String(body || "").trim();
  if (t && rest.startsWith(t)) rest = rest.slice(t.length).replace(/^[\s.!?…:]+/, "");
  if (t && rest.replace(/[^\p{L}\p{N}_]/gu, "").length < MIN_TEXT) rest = `${t}. ${rest}`.trim();
  return [source && `${source} xəbər verir.`, rest].filter(Boolean).join(" ").trim();
}

// Adlı HTML işarələri: bəzi saytlar «g&uuml;n» yazır (lent, teleqraf, apasport) — səs «ampersand» oxumasın. Böyük-kiçik hərf fərqlidir.
const ENT = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", shy: "", laquo: "«", raquo: "»", ndash: "–", mdash: "—", hellip: "…", rsquo: "’", lsquo: "‘", rdquo: "”", ldquo: "“", bdquo: "„", sbquo: "‚", bull: "•", middot: "·", deg: "°", times: "×", euro: "€", copy: "©", reg: "®", trade: "™",
  uuml: "ü", Uuml: "Ü", ouml: "ö", Ouml: "Ö", ccedil: "ç", Ccedil: "Ç", auml: "ä", Auml: "Ä", euml: "ë", iuml: "ï", acirc: "â", Acirc: "Â", icirc: "î", Icirc: "Î", ucirc: "û", ecirc: "ê", ocirc: "ô",
  eacute: "é", Eacute: "É", aacute: "á", iacute: "í", oacute: "ó", uacute: "ú", agrave: "à", egrave: "è", scaron: "š", Scaron: "Š", ntilde: "ñ" };
const ent = s => s.replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (m, e) => e[0] === "#" ? String.fromCodePoint(parseInt(e.slice(1).replace(/^x/i, ""), /^#x/i.test(e) ? 16 : 10)) : ENT[e] ?? ENT[e.toLowerCase()] ?? m);
export function clean(s) {
  return ent(ent(String(s).replace(/<[^>]+>/g, " "))).replace(/\s+/g, " ").replace(/([.!?…])(?=[A-ZÇƏĞİÖŞÜ])/g, "$1 ").trim();  // «gündür.Bu» → «gündür. Bu»
}
// Xəbərin altındakı lazımsız hissələr (sahib, 2026-11-08: «xəbərin altındakı lazımsız şeyləri də oxuyur»); reader_content.py-də eynisi.
// JUNK: paylaşım/abunə çağırışları, hüquq qeydləri, ödənişli xəbər yazısı, səhv/xəta səhifəsi; belə cümlə/abzas oxunmur.
// STOP: «Oxşar xəbərlər» kimi başlıqdan sonra heç nə oxunmur. Azərbaycan hərfi olmayan abzas (ingiliscə xəta səhifəsi) oxunmur.
// Abzas rejimində durğu işarəsi olmayan qısa sətir (oxşar xəbərin başlığı) oxunmur.
const JUNK = /sosial şəbəkələrdə paylaş|xəbər (xoşunuza gəldi|maraqlı gəlib)|kanalımız(da|a)? (izləy|abunə)|abunə olun|ctrl\s*\+\s*enter|mətndə (səhv|xəta)|qeydiyyatdan keçin|ödənişli (xəbər|video|foto)|bizi (facebook|[iİ]nstagram|telegram|whatsapp|youtube|tiktok)|xəbəri paylaş|©|bütün (müəllif )?hüquqlar|hüquqları qorunur|[iİ]stinad (mütləqdir|edilməlidir|vacibdir|zəruridir)|(materiallar(ın|dan)|məlumatdan) [iİ]stifadə|cloudflare ray id|[iİ]zləyin @|^(müəllif|foto|video|mənbə|reklam)\s*:/i;
const STOP = /^((oxşar|digər|əlaqəli|son) xəbərlər|mövzu(ya aid| ilə bağlı)|ən çox oxunan|xəbər lenti|bölmənin digər)( xəbərləri)?\s*:?$/i;
const AZ = /[əğışçöüƏĞŞÇÖÜİ]/;
// Sahib, 2026-11-12 («bütün mənbələr tam və düzgün oxunsun»): rus, ingilis və türk xəbərlərinin də tam mətni. Əvvəl Azərbaycan
// hərfi olmayan abzas atılırdı, ona görə xarici xəbərdə yalnız başlıq və xülasə oxunurdu. Hər dilin öz hərfi və öz lazımsız sətirləri var.
const LETTER = { az: AZ, ru: /[а-яё]/i, en: /[a-z]/i, tr: /[a-zçğıöşü]/i };
const JUNK_X = {
  ru: /подпис(ывайтесь|аться|ка на)|читайте (также|нас|ещё|еще)|смотрите также|поделиться|все права защищены|перепечатка|нашли ошибку|ctrl\s*\+\s*enter|реклама|telegram-канал|в telegram|в max\b|в мессенджере|дзен|фото\s*:|видео\s*:|источник\s*:|ранее (сообщалось|мы писали)|материал (подготовлен|дополняется)|\d+\+\s*$/i,
  en: /subscri|sign up|newsletter|read more|related (articles?|stories|topics)|share this|follow us|all rights reserved|click here|cookies?\b|advertisement|terms of (use|service)|privacy policy|download (the|our) app|listen to this article|min(ute)?s? read|photo(graph)?\s*:|image (source|credit)|getty images|reporting by|editing by|our standards|this article was (originally|amended)|copyright|contact us|join our|whatsapp channel|recommended (for you|stories)|more on this story|you can now|sign in|log in to/i,
  tr: /abone ol|bültenimize|haberin devamı|ilgili haber|sosyal medyada|paylaş|tüm hakları saklıdır|izinsiz|tıkla|çerez|reklam|google news|whatsapp kanal|bizi takip|uygulamamızı|foto(ğraf)?\s*:|kaynak\s*:|editör\s*:|yorum yap|önerilen|sıradaki haber/i,
};
const STOP_X = /^(related|read more|more from|more stories|most read|recommended|you may also like|see also|topics|tags|читайте также|по теме|смотрите также|материалы по теме|новости партнеров|главное|ilgili haberler|diğer haberler|çok okunanlar|önerilen haberler|etiketler)\s*:?$/i;
export function tidy(parts, paragraphs = false, lang = "az") {
  const letter = LETTER[lang] || AZ, junk = JUNK_X[lang];
  const out = [];
  for (let p of parts) {
    p = p.replace(/\{\{[^}]*\}\}/g, " ").replace(/\((unikal|eksklüziv)\)/gi, " ").replace(/\s+/g, " ").trim();
    if (!p) continue;
    if (STOP.test(p) || (junk && STOP_X.test(p))) break;
    if (JUNK.test(p) || !letter.test(p) || (junk && junk.test(p) && p.length < 300)) continue;
    if (paragraphs && p.length < 220 && !/[.!?…]["”»’]?\s/.test(p) && !/[.!?:;"”»)’']$/.test(p.replace(/(\.\.\.|…)$/, ""))) continue;
    out.push(p);
  }
  return out;
}
const sentences = (text, lang = "az") => tidy(text.split(/(?<=[.!?…])\s+(?=[A-ZÇƏĞİÖŞÜА-ЯЁ"“«„])/), false, lang).join(" ");
// reader_content.py ilə eyni qayda: əvvəl JSON-LD articleBody, sonra məqalənin abzasları; ödənişli xəbər oxunmur.
export function extract(html, lang = "az") {
  for (const m of html.matchAll(/<script[^>]+application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) {
    let data; try { data = JSON.parse(m[1]); } catch { continue; }
    const stack = [data];
    while (stack.length) {
      const n = stack.pop();
      if (Array.isArray(n)) { stack.push(...n); continue; }
      if (!n || typeof n !== "object") continue;
      if (n.isAccessibleForFree === false || n.isAccessibleForFree === "false") return "";
      if (typeof n.articleBody === "string") { const t = sentences(clean(n.articleBody), lang); if (t.length >= 200) return t; }
      for (const v of Object.values(n)) if (v && typeof v === "object") stack.push(v);
    }
  }
  // Sahib, 2026-11-12 («dinləməni tam düzəlt hər bir saytda»): reader_content.py-nin eyni iki addımı — əvvəl məqalə blokunun
  // abzasları (ArticleParagraphs), tapılmasa səhifədə ən çox nəsr olan blok (DenseBlocks). Hazır səs və anında səs eyni mətni oxuyur.
  const tokens = tokenize(html);
  const rows = tidy([...new Set(scopedRows(tokens))], true, lang).filter(t => t.length >= 30);
  let text = sentences(rows.join(" "), lang);
  if (rows.length >= 2 && text.length >= 200 && text.length <= 24000) return text;
  text = denseText(tokens, html, lang);
  return text.length >= 100 && text.length <= 24000 ? text : "";
}

// HTML → [növ, teq, atributlar | mətn]: "o" açılış, "c" bağlanış, "t" mətn. script/style məzmunu atılır.
const ATTR = /\b(class|id|itemprop)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/gi;
export function tokenize(html) {
  const out = [], re = /<!--[\s\S]*?-->|<(script|style)\b[^>]*>[\s\S]*?<\/\1\s*>|<(\/?)([a-zA-Z][a-zA-Z0-9:-]*)((?:[^>"']|"[^"]*"|'[^']*')*)>|([^<]+|<)/g;
  for (const m of html.matchAll(re)) {
    if (m[5] !== undefined) { out.push(["t", "", m[5]]); continue; }
    if (!m[3]) continue;
    const tag = m[3].toLowerCase();
    if (m[2]) { out.push(["c", tag, null]); continue; }
    const a = {};
    for (const x of m[4].matchAll(ATTR)) a[x[1].toLowerCase()] ??= x[2] ?? x[3] ?? x[4] ?? "";
    out.push(["o", tag, a]);
    if (/\/\s*$/.test(m[4])) out.push(["c", tag, null]);
  }
  return out;
}

const VOID_P = new Set("br img hr meta link input source wbr".split(" "));
const BLOCK_TAGS = new Set("nav aside footer header h1 script style form".split(" "));
const SCOPE = /(?:article|news|entry|post|detail)[-_ ](?:body|content|text|desc)|fullstory|full-post-article|\btext-one\b|\bzoomtext\b|\bnews-detail\b/i;
// HTML-də </p> və </li> yazılmaya bilər: yeni <p>/<li> açıq qalanı özü bağlayır (reader_content.py open_same ilə eyni). Əvvəl
// bağlanmamış abzaslar iç-içə düşür, mətnin əvvəli itirdi. İç-içə siyahıda (<li><ul><li>) xarici <li> açıq qalır.
function openSame(stack, tag) {
  if (tag !== "p" && tag !== "li") return false;
  for (let i = stack.length - 1; i >= 0; i--) { if (stack[i][0] === tag) return true; if (!INLINE.has(stack[i][0])) return false; }
  return false;
}
function scopedRows(tokens) {
  const stack = [], rows = [];
  let para = null;
  const endPara = () => { if (para) { const t = clean(para.join(" ")); if (t) rows.push(t); para = null; } };
  const shut = tag => {
    if (tag === "p") endPara();
    for (let i = stack.length - 1; i >= 0; i--) if (stack[i][0] === tag) { if (stack.slice(i).some(r => r[0] === "p")) endPara(); stack.length = i; break; }
  };
  for (const [kind, tag, a] of tokens) {
    if (kind === "t") { if (para && stack.length && !stack.at(-1)[2]) para.push(a); continue; }
    if (kind === "o") {
      if (openSame(stack, tag)) shut(tag);
      const marker = (a.class || "") + " " + (a.id || ""), parent = stack.at(-1) || ["", false, false];
      const scoped = parent[1] || tag === "article" || a.itemprop === "articleBody" || a.id === "font_size" || SCOPE.test(marker);
      const blocked = parent[2] || BLOCK_TAGS.has(tag) || /related|recommend|advert|comment|social|paywall/i.test(marker);
      if (!VOID_P.has(tag)) stack.push([tag, scoped, blocked]);
      if (tag === "p" && scoped && !blocked && !/title|info|caption|date|share|foot|copyright|author|subscribe|banner/i.test(a.class || "")) para = [];
      continue;
    }
    shut(tag);
  }
  endPara();
  return rows;
}

const VOID = new Set("br img hr meta link input source wbr area base col embed track param".split(" "));
const INLINE = new Set("a b strong em i u span font small sup sub mark abbr time label s del ins cite q code big strike nobr".split(" "));
const SKIP = new Set("nav aside footer header script style form noscript button select textarea iframe svg figcaption h1 h2 h3 h4 h5 h6 title head".split(" "));
const PROSE = /[.!?…]["”»’)]?(\s|$)/;
const STAMP = /^\s*(\d{1,2}[:.]\d{2}(?!\d)|\d{1,2}[.\/-]\d{1,2}[.\/-]\d{2,4}(?!\d)|\d{1,2}\s+(yanvar|fevral|mart|aprel|may|iyun|iyul|avqust|sentyabr|oktyabr|noyabr|dekabr)\s+(\d{4}\s+)?\d{1,2}:\d{2}(?!\d))/i;
const META = /^\s*(teqlər|etiketlər|açar sözlər|mənbə|müəllif|foto|oxunub|baxış(lar)?( sayı)?|tarix|bölmə|şriftin ölçüsü)\s*:/i;
// Sinif adı sözbəsöz yoxlanır: «t-content__with-sidebar», «b-footer--black--white», «p-default-layout--window» kimi düzən
// sarğıları bütün səhifəni bloklayırdı (France 24, BBC, Match TV, Vesti.az). html/body/main/article heç vaxt sinfinə görə atılmır.
const HARD = /related|recommend|advert|comment|social|paywall|share|breadcrumb|cookie|popup|modal/i;
const SOFT = /^(?:sidebar|menu|footer|banner|widget|date|time|tarix|author|views?|counter)(?:$|[-_])|(?:^|[-_])(?:sidebar|tags?|teq|menu|footer|banner|widget|date|time|tarix|author|views?|counter)$/i;
const SHELL = /with|beside|above|below|wrap|layout|grid|container|page|body|main|--/i, ROOTS = new Set(["html", "body", "main", "article"]);
export const skipClass = (tag, marker) => !ROOTS.has(tag) && marker.split(/\s+/).some(t => t && !SHELL.test(t) && (HARD.test(t) || SOFT.test(t)));
function denseText(tokens, html, lang = "az") {
  const letter = LETTER[lang] || AZ;
  const root = { buf: [], own: [], seq: [] }, found = [];
  let stack = [["", false, root]];
  const flush = n => { const t = clean(n.buf.join(" ")); n.buf = []; if (t) { n.own.push(t); n.seq.push(t); } };
  const close = n => {
    flush(n);
    let prose = 0;
    for (const p of n.seq) if (p.length >= 60 && letter.test(p) && PROSE.test(p) && !STAMP.test(p)) prose += p.length;
    if (prose >= 100) found.push([prose, n.seq]);
  };
  const end = gone => { for (let i = gone.length - 1; i >= 0; i--) if (!INLINE.has(gone[i][0])) { close(gone[i][2]); gone[i][2].up.seq.push(...gone[i][2].own); } };
  const shut = tag => { for (let i = stack.length - 1; i > 0; i--) if (stack[i][0] === tag) { const gone = stack.slice(i); stack = stack.slice(0, i); end(gone); break; } };
  for (const [kind, tag, a] of tokens) {
    if (kind === "t") { if (!stack.at(-1)[1]) stack.at(-1)[2].buf.push(a); continue; }
    if (kind === "o") {
      if (VOID.has(tag)) { if (tag === "br") flush(stack.at(-1)[2]); continue; }
      if (openSame(stack, tag)) shut(tag);
      let [, blocked, node] = stack.at(-1);
      blocked = blocked || SKIP.has(tag) || skipClass(tag, (a.class || "") + " " + (a.id || ""));
      if (!INLINE.has(tag)) { flush(node); node = { buf: [], own: [], seq: [], up: node }; }
      stack.push([tag, blocked, node]);
      continue;
    }
    shut(tag);
  }
  end(stack.slice(1));
  close(root);
  const m = html.match(/<meta\b[^>]*?(?:property|name)=["'](?:og:)?description["'][^>]*?content=["']([^"']{40,})/i) || html.match(/<meta\b[^>]*?content=["']([^"']{40,})["'][^>]*?(?:property|name)=["'](?:og:)?description["']/i);
  const squash = s => s.replace(/[^\p{L}\p{N}_]+/gu, "").toLowerCase(), head = html.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i);
  let key = m ? squash(clean(m[1])).slice(0, 40) : "";
  if (key && head && squash(clean(head[1])).startsWith(key)) key = "";   // təsvir başlığın özüdürsə mətni göstərmir
  let best = [], top = 0;
  for (const [prose, seq] of found) {
    const hit = !!key && squash(seq.join(" ")).includes(key);
    if (prose < 200 && !hit) continue;   // qısa xəbər yalnız səhifənin öz təsviri ilə üst-üstə düşəndə
    const score = prose + (hit ? 1e6 : 0);   // təsviri olan blok həmişə öndədir
    if (score > top) { best = seq; top = score; }
  }
  return sentences(tidy([...new Set(best)].filter(p => !(META.test(p) && p.length < 200) && !STAMP.test(p)), true, lang).filter(t => t.length >= 30).join(" "), lang);
}
export function cut(text, max = MAX_CHARS) {
  return text.length > max ? text.slice(0, max).replace(/[^.!?…]*$/, "") : text;
}
