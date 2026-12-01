// İsti X hesabları — dünya/X aşkarlaması (koordinator, 2026-12-01: «dünya/X-də aşkarlama median 113 dəq … hədəf ≤10 dəq»). Ölçü (1 dekabr):
// X videosu tvit → saytın siyahısı (data/reels.json) 26–126 dəq: X yazıçısı (x_yazici.py) 20 dəqiqədən bir işləyir, Videolent hesablarının
// hər birini 4–12 saatda bir yoxlayır və ən çox baxılanı seçir — təzə video baxış yığmalıdır. Ən çox fayda verən hesablar
// (.github/x-isti-hesablar.json; data/reels.json-un 26.11–01.12 tarixçəsi: ilk 3 saatda ≥ 25 000 baxış/saat sürətə çatan videoların 76%-i
// 15 hesabdandır, siyahıya düşmə gecikməsi median 50–105 dəq) isti seçim işinin içində özümüz oxuyuruq: api.fxtwitter.com (açarsız,
// X yazıçısının mənbəyi). Təzə video baxış sürəti ilə (video-dunya.cjs xNamizedler — X_SURET_MIN) namizəd olur; izahı mövcud X mətn
// sorğusu yazır (xMetn), yeni Gemini sorğusu yoxdur.
//
// FxTwitter pulsuz üçüncü tərəfdir (koordinator: «sıx sorğu bizi bloklata bilər — X yazıçısı və Videolent də zərər görər»):
//   - siyahı kiçikdir (12 hesab), hər hesab X_ISTI_ARA_S (300) saniyədən tez oxunmur — saatda ~144 sorğu;
//   - saatlıq cəmi hədd X_ISTI_SAAT (300); hər saatın sayı jurnala yazılır;
//   - 429/5xx — eksponensial geri çəkilmə (2, 4, 8 … 60 dəq), həmin dövrdə heç bir sorğu yoxdur;
//   - X yazıçısının işi son X_ISTI_YAZICI_S (300) saniyədə başlayıbsa (onun hesab keçidi gedir) sorğu yoxdur — eyni hesab eyni dəqiqədə iki
//     yerdən soruşulmur, onun sorğularını qabaqlamırıq;
//   - sorğular arası 2 s (X yazıçısının özü kimi).
// Vəziyyət state.xi-dədir (seçən iş keşə yazır): hesab → son oxunma, son saatın sorğuları, geri çəkilmə. Tapılan video işin qovluğunda
// data/x-isti.json-a yazılır (repoya yox). Söndürmək: X_ISTI=0.
"use strict";
const fs = require("fs"), path = require("path");
const S = require("./social.cjs");

const HESAB_FAYL = path.join(__dirname, "..", "x-isti-hesablar.json");
const FAYL = path.join(__dirname, "..", "..", "data", "x-isti.json");
const FX = a => `https://api.fxtwitter.com/2/profile/${a}/statuses`;
const UA = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36";
const MAX_BITRATE = 1_000_000;
const num = (v, d) => (Number.isFinite(Number(v)) && String(v ?? "").trim() !== "" ? Number(v) : d);
const wait = ms => new Promise(r => setTimeout(r, ms));
const clean = s => String(s ?? "").replace(/\s+/g, " ").trim();

const options = (env = process.env) => ({ on: env.X_ISTI !== "0" && env.X_VIDEO !== "0", araS: num(env.X_ISTI_ARA_S, 300), saat: num(env.X_ISTI_SAAT, 300),
  addim: Math.max(1, num(env.X_ISTI_ADDIM, 3)), yaziciS: num(env.X_ISTI_YAZICI_S, 300), bosluqMs: num(env.X_ISTI_BOSLUQ_MS, 2000) });
function hesablar(file = HESAB_FAYL) {
  try { return (JSON.parse(fs.readFileSync(file, "utf8")).hesablar || []).filter(h => /^[A-Za-z0-9_]{1,20}$/.test(String(h?.a || "")) && h.m); } catch { return []; }
}
// Ən yaxşı mp4: bitrate ≤ 1 Mbit/s (x_yazici.py best_mp4 kimi).
function mp4(video) {
  let best = null;
  for (const f of video?.formats || []) {
    const u = String(f?.url || ""), r = f?.bitrate;
    if (f?.container === "mp4" && Number.isInteger(r) && r > 0 && r <= MAX_BITRATE && /^https:\/\/video\.twimg\.com\/[^\s]+\.mp4(\?[^\s]*)?$/.test(u) && (!best || r > best[0])) best = [r, u];
  }
  return best ? best[1] : "";
}
// FxTwitter paylaşımı → siyahı sətri (data/reels.json-un sahələri; izah yoxdur — fx: 1) və ya null. Süzgəc x_yazici.py candidate kimidir:
// repost, cavab, başqa müəllif, videosuz, «possibly_sensitive», icma qeydi — yox; DX_YAS_DEQ-dən köhnə — yox.
function setir(h, post, now, env = process.env) {
  const id = String(post?.id || "");
  if (!/^[1-9]\d{5,24}$/.test(id) || post.reposted_by || post.replying_to || post.possibly_sensitive || post.community_note) return null;
  if (String(post.author?.screen_name || "").toLowerCase() !== h.a.toLowerCase()) return null;
  const ts = Number(post.created_timestamp) * 1000;
  if (!Number.isFinite(ts) || now - ts > S.tezeOptions(env).dx * 60e3 || ts - now > 600e3) return null;
  const u = mp4((post.media?.videos || [])[0]), src = clean(post.text);
  if (!u || src.length < 20) return null;
  return { id, a: h.a, n: h.n || h.a, m: h.m, u, t: new Date(ts).toISOString(), v: Number(post.views) || 0, c: "", src: src.slice(0, 600), fx: 1 };
}
const oxu = file => { try { const j = JSON.parse(fs.readFileSync(file, "utf8")); return Array.isArray(j?.items) ? j.items : []; } catch { return []; } };
async function yaziciGedir(env, f, now, s) {
  const VDR = require("./video-durum.cjs");
  const runs = (await VDR.api(env, f, "/actions/workflows/x-yazici.yml/runs?status=in_progress&per_page=5"))?.workflow_runs || [];
  return runs.some(r => now - Date.parse(r.run_started_at || r.created_at) < s * 1000);
}
// Bir yoxlama (isti seçim dövrəsinin hər addımında): vaxtı çatan ən çox X_ISTI_ADDIM hesab. → yeni təzə video sayı.
async function yoxla({ state, env = process.env, fetch: f = globalThis.fetch, now = Date.now(), log = () => {}, file = FAYL, hesabFayl = HESAB_FAYL, yat = wait } = {}) {
  const o = options(env);
  if (!o.on || !state || !f) return 0;
  const sec = now / 1000, xi = (state.xi ||= {});
  xi.s ||= {}; xi.q = (Array.isArray(xi.q) ? xi.q : []).filter(t => sec - t < 3600);
  const saat = Math.floor(sec / 3600);
  if (xi.h?.saat !== saat) { if (xi.h) log(`video: X isti hesablar — ${xi.h.saat % 24}:00 UTC saatında ${xi.h.n} sorğu (FxTwitter, hədd ${o.saat})${xi.h.yeni ? `, ${xi.h.yeni} təzə video` : ""}`); xi.h = { saat, n: 0, yeni: 0 }; }
  if (xi.g && sec < xi.g.u) return 0;
  if (xi.q.length >= o.saat) { if (!xi.h.dolu) { xi.h.dolu = 1; log(`video: X isti hesablar — saatlıq hədd (${o.saat} sorğu) dolub, saat sonuna qədər sorğu yoxdur`); } return 0; }
  const list = hesablar(hesabFayl).filter(h => sec - (Number(xi.s[h.a]) || 0) >= o.araS).sort((a, b) => (Number(xi.s[a.a]) || 0) - (Number(xi.s[b.a]) || 0)).slice(0, Math.min(o.addim, o.saat - xi.q.length));
  if (!list.length) return 0;
  try { if (await yaziciGedir(env, f, now, o.yaziciS)) return 0; } catch { return 0; }   // bilinmirsə — soruşmuruq
  const items = oxu(file).filter(x => now - Date.parse(x.t) <= S.tezeOptions(env).dx * 60e3), var_ = new Set(items.map(x => x.id));
  let yeni = 0;
  for (const [i, h] of list.entries()) {
    if (i) await yat(o.bosluqMs);
    xi.s[h.a] = Math.floor(sec); xi.q.push(Math.floor(sec)); xi.h.n++;
    let r;
    try { r = await f(FX(h.a), { headers: { "user-agent": UA, accept: "application/json" }, signal: AbortSignal.timeout(15000) }); }
    catch (e) { log(`video: X isti hesablar — @${h.a} oxunmadı (${String(e?.message || e).slice(0, 80)})`); continue; }
    if (r.status === 429 || r.status >= 500) {
      const k = (Number(xi.g?.k) || 0) + 1, deq = Math.min(60, 2 ** k);
      xi.g = { k, u: Math.floor(sec) + deq * 60 };
      log(`::warning::video: X isti hesablar — FxTwitter ${r.status} (@${h.a}); ${deq} dəq sorğu yoxdur (geri çəkilmə ${k})`);
      break;
    }
    if (!r.ok) continue;
    xi.g = null;
    let j = null; try { j = await r.json(); } catch {}
    for (const p of j?.results || []) {
      const x = setir(h, p, now, env);
      if (!x || var_.has(x.id)) continue;
      var_.add(x.id); items.push(x); yeni++;
      const gs = (state.gs ||= {}), gid = require("./video-dunya.cjs").xId(x.id);   // ilk görünmə: aşkarlamanın ölçüsü
      gs[gid] ||= Math.floor(sec);
    }
  }
  if (yeni) {
    xi.h.yeni += yeni;
    try { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, JSON.stringify({ items })); } catch {}
    log(`video: X isti hesablar — ${yeni} təzə video (${list.map(h => `@${h.a}`).join(", ")})`);
  }
  return yeni;
}

module.exports = { HESAB_FAYL, FAYL, FX, options, hesablar, mp4, setir, oxu, yoxla };
