// 8ULDUZ şəkil keşi — Cloudflare Workers + R2, ünvan: https://img.8ulduz.az/?url=<mənbə>&w=<en>&we&output=webp&q=70
// Sahib, 2026-11-27: «Bəli, qur» (təklif: saytın kiçildilmiş şəkilləri öz domenimizdən, öz keşimizdən gəlsin).
// Niyə: şəkillər wsrv.nl-dən gəlir. Onun keşində olan şəkil Bakıdan (Cloudflare GYD) 44–70 ms, olmayan 230–3 400 ms-dir
// (docs/qirmizi-xetler.md §3, 2026-11-27 qeydi). Gündə ~1 100 təzə şəkil (~13 MB) var: hər birinin ilk oxucusu soyuq cavabı gözləyirdi.
// Bu server hər şəkli bir dəfə wsrv.nl-dən alır və saxlayır. Ardıcıllıq:
//   1) caches.default — oxucunun Cloudflare düyünündəki keş (~20–40 ms);
//   2) R2 (SEKIL bağlaması, 8ulduz-sekil bucket-i) — bütün düyünlər üçün bir nüsxə (~60–150 ms); 30 gündən sonra silinir (lifecycle qaydası);
//   3) heç birində yoxdursa wsrv.nl, eyni sorğu ilə. 200 və şəkil gələndə dərhal verilir, R2-yə və keşə ctx.waitUntil-də yazılır.
//   4) EHTİYAT (2026-11-29, sahib: «şəkillər gözqırpımında»): wsrv.nl T.hedge (1,2 s) ərzində cavab verməsə və ya xəta versə, şəklin
//      orijinalı da soruşulur, hansı əvvəl gəlsə o verilir. Canlı ölçü (32 soyuq şəkil, Bakı): wsrv.nl median 0,53 s, p90 2,2 s, ən pisi
//      6,3 s-dən sonra 504 (sports.ru: wsrv.nl mənbəni ala bilmir); orijinal median 0,39 s. Əvvəl oxucu 6 s gözləyib 504 alırdı, sonra
//      saytın imgFail-i eyni wsrv.nl-i, sonra orijinalı soruşurdu. Orijinal R2-yə yazılmır və «immutable» deyil (SHORT): wsrv.nl arxa
//      planda T.back-a qədər gözlənilir, gələndə kiçik nüsxə R2-yə və keşə yazılır, növbəti oxucu onu alır. wsrv.nl heç alınmasa
//      orijinal düyünün keşində 1 saat qalır.
//   5) Hər ikisi 404/410 verirsə (məs. YouTube-un olmayan oar2 posteri) bu cavab düyünün keşində 10 dəqiqə qalır (MISSING_S): növbəti
//      oxucu gözləmədən dərhal 404 alır, sayt ehtiyat şəklə keçir. Brauzerə 404 no-store ilə gedir. Vaxt aşımı və 5xx keşlənmir.
// Sorğu saytın wsrv.nl sorğusunun eynisidir (app.js sized, lent.js, vlent.js): sayt yalnız hostu dəyişir. Parametrlərin sırası açarı
// dəyişmir (canonical): eyni şəkil bir dəfə saxlanır, wsrv.nl-ə isə həmişə saytın öz sırası ilə gedir — onun keşindəki nüsxə də işə yarayır.
// Sui-istifadəyə qarşı: yalnız saytın işlətdiyi parametrlər və enlər (WIDTHS), yalnız output=webp və q=70, url yalnız http(s);
// cavab yalnız raster şəkil (svg yox: öz domenimizdən skriptli fayl verilmir) və MAX_BYTES-dan kiçik. Qalan hər şey 400.
// Heç bir şəkil alınmasa xəta statusu gedir (no-store): saytın imgFail-i növbəti ünvana keçir — eyni wsrv.nl ünvanı, sonra orijinal.
// Limit dolanda (Cloudflare 1027) və ya server dayananda da oxucu şəkli eyni yolla alır.
// Sirr, açar yoxdur: yalnız R2 bağlaması. Yükləmə: bu qovluqda «npx wrangler deploy» və ya Cloudflare panelində kodu yapışdırmaq
// (docs/img-worker.md). Testlər: tests/img-worker.test.cjs.

export const HOST = "img.8ulduz.az";
const WSRV = "https://wsrv.nl/";
// Saytın işlətdiyi enlər (2026-11-27): slayd 640 / 480, «Son xəbərlər» və video kartı 360, Zuğulba 168, xəbər səhifəsi 960,
// Videolent posteri 720 (lent.js), komanda loqoları və bayraqlar 96 / 112 / 48 / 40 / 36 (futbol.js, komanda.js: sized(…, ölçü × 2)).
export const WIDTHS = new Set([36, 40, 48, 96, 112, 168, 360, 480, 640, 720, 960]);
const PARAMS = ["url", "w", "we", "output", "q"];
const URL_MAX = 2048;
export const MAX_BYTES = 2e6;                      // 960 px webp q=70 adətən 30–150 KB-dır; orijinal üçün də hədd
export const WSRV_MS = 6000;                       // oxucu ən çox bu qədər gözləyir (wsrv.nl və orijinal birlikdə), sonra 504
// Vaxtlar (ms); obyektdir ki, testlər qısalda bilsin. back: wsrv.nl arxa planda (waitUntil; pulsuz planda cavabdan sonra 30 s-dək).
export const T = { hedge: 1200, front: WSRV_MS, back: 20000, orig: 5000 };
export const KEEP = "public, max-age=31536000, immutable"; // məzmunu ünvan müəyyən edir: dəyişmir
export const SHORT = "public, max-age=3600";       // orijinal: kiçik nüsxə gələnə qədər, ünvanın daimi məzmunu deyil
export const MISSING_S = 600;                      // «yoxdur» (hər iki mənbə 404/410) düyünün keşində
const TYPES = /^image\/(?:webp|jpeg|png|gif|avif)$/;
const UA = "Mozilla/5.0 (compatible; 8ulduz-img/1.0; +https://8ulduz.az/)";
const BROWSER_UA = "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Mobile Safari/537.36 8ulduz-img";
// Orijinal yalnız adi ictimai hostdan soruşulur (IP ünvanı, localhost, daxili adlar yox). Cloudflare Worker-in fetch-i daxili şəbəkəyə
// çıxmır, bu əlavə ehtiyatdır; Worker açıq proksi olmasın deyə cavab da yalnız raster şəkil və MAX_BYTES-dan kiçik olanda verilir.
export const publicHost = h => /\.[a-z][a-z0-9-]*$/i.test(h) && !/(^|\.)(localhost|local|internal|intranet|lan|home|corp|localdomain)$/i.test(h);

export default {
  async fetch(req, env, ctx) {
    const url = new URL(req.url);
    if (url.pathname === "/saglam") return text(200, "ok");
    if (url.pathname !== "/") return text(404, "yoxdur");
    if (req.method !== "GET" && req.method !== "HEAD") return text(405, "yalnız GET", { Allow: "GET, HEAD" });
    const c = canonical(url.searchParams);
    if (c.error) return text(400, c.error);
    const res = await image(c, env, ctx);
    return req.method === "HEAD" ? new Response(null, res) : res;
  },
};

// Sorğunun yeganə forması: { src, w, query } və ya { error }. Sıra, «we» ↔ «we=» açarı dəyişmir; artıq, çatışmayan və ya təkrar parametr 400.
export function canonical(params) {
  const keys = [...params.keys()];
  if (keys.length !== PARAMS.length || !PARAMS.every(k => params.getAll(k).length === 1)) return { error: "parametrlər: url, w, we, output=webp, q=70" };
  if (params.get("we") !== "" || params.get("output") !== "webp" || params.get("q") !== "70") return { error: "yalnız we, output=webp, q=70" };
  const w = params.get("w"), src = params.get("url");
  if (!/^[1-9]\d{1,3}$/.test(w) || !WIDTHS.has(+w)) return { error: "en: " + [...WIDTHS].join(", ") };
  if (src.length > URL_MAX || !/^https?:\/\//i.test(src) || /[\0-\x1f]/.test(src)) return { error: "url yalnız http(s)" };
  let u;
  try { u = new URL(src); } catch { return { error: "url yalnız http(s)" }; }
  if (!/^https?:$/.test(u.protocol) || !u.hostname || u.username || u.password) return { error: "url yalnız http(s)" };
  if (u.hostname === HOST || u.hostname === "wsrv.nl") return { error: "url proksinin özüdür" }; // dövrə yox
  return { src, w: +w, query: `url=${encodeURIComponent(src)}&w=${w}&we&output=webp&q=70` };
}

// R2 açarı: sorğunun SHA-256-sı (ünvan 2 KB ola bilər, açar qısa və sabit qalır). v1: format dəyişsə yeni ön şəkilçi.
export async function r2Key(query) {
  const d = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(query)));
  return "v1/" + Array.from(d, b => b.toString(16).padStart(2, "0")).join("");
}

export async function image({ query, src }, env, ctx) {
  const cache = globalThis.caches?.default, key = new Request(`https://${HOST}/?${query}`), bucket = env?.SEKIL;
  const later = p => (ctx?.waitUntil ? ctx.waitUntil(p) : p);
  const putEdge = res => (cache ? cache.put(key, res).catch(() => {}) : Promise.resolve());
  // 1) Bu düyünün keşi. 404 girişi: yaxında hər iki mənbə «yoxdur» deyib (5).
  try {
    const hit = cache && await cache.match(key);
    if (hit) return hit.status === 200 ? mark(hit, "edge") : text(404, "şəkil yoxdur", { "X-Sekil": "yox" });
  } catch {}
  const name = await r2Key(query);
  // 2) R2: başqa düyündə və ya isitmədə (sekil-isit.cjs) gətirilmiş nüsxə.
  try {
    const obj = bucket && await bucket.get(name);
    if (obj) {
      const type = obj.httpMetadata?.contentType || "image/webp";
      const res = ok(await obj.arrayBuffer(), TYPES.test(type) ? type : "image/webp", "r2");
      if (cache) later(putEdge(res.clone()));
      return res;
    }
  } catch {}
  // 3) wsrv.nl, saytın öz sırası ilə; 4) gecikə və ya xəta versə orijinal da.
  const t0 = Date.now();
  const store = w => Promise.all([
    bucket && bucket.put(name, w.body, { httpMetadata: { contentType: w.type, cacheControl: KEEP } }).catch(() => {}),
    putEdge(ok(w.body.slice(0), w.type, "wsrv")),
  ]);
  const wsrv = fromWsrv(query);
  let timer;
  let got = await Promise.race([wsrv, new Promise(r => { timer = setTimeout(r, T.hedge); })]);
  clearTimeout(timer);
  let orig = null;
  if (!got?.body) {
    orig = src && publicHost(new URL(src).hostname) ? fromSource(src) : null;
    got = await firstImage(orig ? [wsrv, orig] : [wsrv], T.front - (Date.now() - t0));
  }
  if (got?.via === "wsrv") {
    const res = ok(got.body.slice(0), got.type, "wsrv"); // cavaba nüsxə: R2-yə gedən bufer cavabın gövdəsi ilə paylaşılmır
    later(store(got));
    return res;
  }
  if (got?.via === "orig") {
    // Kiçik nüsxə gələndə o yazılır; gəlməsə orijinal düyündə 1 saat qalır (növbəti oxucu da wsrv.nl-i gözləməsin).
    later(wsrv.then(w => (w.body ? store(w) : putEdge(ok(got.body.slice(0), got.type, "orig", SHORT)))));
    return ok(got.body, got.type, "orig", SHORT);
  }
  // Heç biri şəkil vermədi və ya T.front bitdi. wsrv.nl hələ gedirsə arxa planda gözlənilir: gələrsə növbəti oxucuya hazırdır.
  later(wsrv.then(w => w.body && store(w)));
  const [w, o] = await Promise.all([now(wsrv), now(orig)]);
  if (gone(w) && (!orig || gone(o))) {
    later(putEdge(new Response("yoxdur", { status: 404, headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": `public, max-age=${MISSING_S}`, "X-Sekil": "yox" } })));
    return text(404, "şəkil yoxdur", { "X-Sekil": "yox" });
  }
  if (!w) return text(504, "wsrv.nl cavab vermədi");
  return text(w.status >= 400 && w.status < 500 ? w.status : w.status === 504 ? 504 : 502, w.msg);
}

const gone = r => !!r && (r.status === 404 || r.status === 410);
// Cavab artıq gəlibsə o, yoxdursa null (gözləmədən).
const now = p => (p ? Promise.race([p, new Promise(r => setTimeout(() => r(null), 0))]) : Promise.resolve(null));
// Şəkil verən ilk cavab; hamısı alınmasa və ya vaxt bitsə null.
function firstImage(list, ms) {
  return new Promise(done => {
    let left = list.length;
    const timer = setTimeout(() => done(null), Math.max(0, ms));
    for (const p of list) p.then(r => { if (r?.body) { clearTimeout(timer); done(r); } else if (--left === 0) { clearTimeout(timer); done(null); } });
  });
}

const fromWsrv = query => grab(`${WSRV}?${query}`, "wsrv", { "User-Agent": UA, "Accept": "image/webp,image/*" }, T.back);
// Orijinal brauzer kimi, Referer-siz soruşulur (saytın özü də orijinalı referrerpolicy=no-referrer ilə istəyir).
const fromSource = src => grab(src, "orig", { "User-Agent": BROWSER_UA, "Accept": "image/avif,image/webp,image/apng,image/*;q=0.8" }, T.orig);

// { via, body, type } və ya { via, status, msg }; heç vaxt rədd olunmur.
async function grab(u, via, headers, ms) {
  const who = via === "wsrv" ? "wsrv.nl" : "orijinal";
  let r;
  try { r = await fetch(u, { headers, signal: AbortSignal.timeout(ms) }); }
  catch (e) { return { via, status: timedOut(e) ? 504 : 502, msg: `${who} cavab vermədi` }; }
  let type = (r.headers.get("Content-Type") || "").split(";")[0].trim().toLowerCase();
  if (via === "orig" && (type === "image/jpg" || type === "image/pjpeg")) type = "image/jpeg";
  if (r.status !== 200 || !TYPES.test(type) || +(r.headers.get("Content-Length") || 0) > MAX_BYTES) {
    try { await r.body?.cancel(); } catch {}
    return { via, status: r.status, msg: `${who}: ${r.status} ${type || "-"}` };
  }
  let body;
  try { body = await r.arrayBuffer(); } catch (e) { return { via, status: timedOut(e) ? 504 : 502, msg: `${who} cavabı yarımçıq` }; }
  if (!body.byteLength || body.byteLength > MAX_BYTES) return { via, status: 502, msg: "şəklin ölçüsü: " + body.byteLength };
  return { via, body, type };
}

const timedOut = e => e?.name === "TimeoutError" || e?.name === "AbortError";
const BASE = { "Access-Control-Allow-Origin": "*", "Timing-Allow-Origin": "*", "X-Content-Type-Options": "nosniff" };
// X-Sekil: şəkil haradan gəldi (edge / r2 / wsrv / orig; yox — şəkil yoxdur) — yoxlama üçün (docs/img-worker.md).
function ok(body, type, from, cc = KEEP) {
  return new Response(body, { status: 200, headers: { ...BASE, "Content-Type": type, "Cache-Control": cc, "X-Sekil": from } });
}
function mark(hit, from) {
  const res = new Response(hit.body, hit);
  res.headers.set("X-Sekil", from);
  return res;
}
function text(status, msg, extra = {}) {
  return new Response(msg, { status, headers: { ...BASE, "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store", ...extra } });
}
