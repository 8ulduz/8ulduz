#!/usr/bin/env node
// Xəbərin öz sözümüzlə qısa mətni (sahib, 2026-12-25: «paylaşılmış linklə bizim saytda açılan xəbər haqqında məlumat daha çox olsun.
// bu çoxluğu elə aparıcıda da istifadə edək»). Paylaşılan keçid açılanda oxucu yalnız başlıq, şəkil və «mənbədə oxu» düyməsini görürdü.
//
// Bu iş lentin xəbərini götürür, mənbənin (eyni hadisəni yazan başqa mənbələr varsa, onların da) mətnini oxuyur və yalnız oradakı faktlarla
// 2–8 cümlə yazır. Süni uzatma yoxdur: mənbədə az şey yazılıbsa mətn də qısadır, heç nə yoxdursa mətn yoxdur. 45–90 söz aparıcının
// 20–40 saniyəlik oxunuşudur (2026-12-25 ölçüsü: 48–61 söz 25–34 s), ona görə sayt və aparıcı eyni faylı oxuyur.
//
// Yazılan mətn bu yoxlamaların HAMISINDAN keçməlidir, keçməyən yazılmır (səhvdən boşluq yaxşıdır):
//   - video mətninin yoxlaması (video-ssenari.cjs checkText): mənbədə olmayan rəqəm, media qaydası, saytın mənbə qaydası (policyViolation),
//     Azərbaycan dili qapısı; şübhəli söz bir-iki dəfə düzəlişə qayıdır (dilDovresi);
//   - mənbədə olmayan ad və sözlə yazılan say (adSay), mənbənin cümləsini köçürmə (kocurme);
//   - Prezident və birinci vitse-prezident haqqında mətn yazılmır (oz_xeber.needs_owner — sahibin təsdiqi lazımdır);
//   - azyaşlının ölümü, xəsarəti və ya cinayət işi haqqında mətndə heç kimin adı olmur (azyasliAd);
//   - ikinci sorğu: başqa göstərişlə redaktor mətni mənbə ilə tutuşdurur (YOXLA).
//
// Xəbər axınından tam ayrıdır (.github/workflows/metn.yml): düşsə də lent dayanmır, səhifə əvvəlki kimi açılır. Mətnlər main-ə və Pages-ə
// yazılmır — tarixçəsiz «metn» budağındadır: <id-nin ilk iki hex rəqəmi>.json, 256 fayl, SAXLA_GUN gün. Sətir: { id: { t, b, m, s, u, c, n, sn } } —
// vaxt (epoch s), başlıq, mətn, mənbə, mənbənin ünvanı, bölmə, neçə mənbədən, aparıcının oxunuşu (s). Google-a verilən xeber/<id>/
// səhifələrinə düşmür (docs/axtaris-google.md). Saytda göstərən: assets/metn.js.
"use strict";
const fs = require("node:fs"), path = require("node:path"), { execFileSync, spawnSync } = require("node:child_process");
const V = require("./video-ssenari.cjs"), DY = require("./dil-yoxla.cjs"), GS = require("./gemini-say.cjs");
const VQ = require("./video-qayda.cjs"), { dil } = require("./video-dil.cjs");

const SAYT = "https://8ulduz.az/", XAM = "https://raw.githubusercontent.com/8ulduz/8ulduz/";
const BUDAQ = "metn", SAXLA_GUN = 10, LENT_SAAT = 24;
const DESTE = 5;                    // bir sorğuda neçə xəbər
const GUNLUK = 360;                 // kvota günündə ən çox sorğu: pulsuz payın qalanı videonundur (docs/xeber-metni.md)
const SOZ = { min: 18, max: 95 }, HED = { min: 110, max: 800, sentMin: 2, sentMax: 9 };
const MENBE_MIN = 25;               // mənbənin mətni bundan az sözdürsə deməyə əlavə heç nə yoxdur
const CEHD = 2;                     // bir xəbərə ən çox cəhd
const SOSIAL = /(?:^|\.)(?:youtube\.com|youtu\.be|x\.com|twitter\.com|t\.me|instagram\.com|facebook\.com|tiktok\.com)$/;

const KOCURUR = "mənbənin cümlələrini köçürür", AZYASLI = "azyaşlının başına gələn hadisədə şəxsin adı var (Media haqqında Qanun 15.1.5)";
const MOVZU = 0.4;                  // mənbənin mətni başlığın sözlərinin ən azı bu qədərini daşımalıdır

const clean = s => String(s ?? "").replace(/\s+/g, " ").trim();
const sozler = s => String(s ?? "").match(/[\p{L}\p{N}]+(?:[-'’][\p{L}\p{N}]+)*/gu) || [];
const host = u => { try { return new URL(u).hostname.replace(/^www\./, ""); } catch { return ""; } };
const oxunur = u => /^https?:/.test(String(u || "")) && host(u) && !SOSIAL.test(host(u));
const cumleler = t => clean(t).split(/(?<=[.!?…])\s+(?=[\p{Lu}\d«"])/u).filter(Boolean);
// Aparıcının oxunuşu: ölçü saniyədə ~2 söz.
const saniye = m => Math.round(sozler(m).length / 2);

const menbeler = a => {
  const out = [], hosts = new Set();
  for (const x of [a, ...(a.alts || [])]) {
    const h = host(x?.sourceUrl);
    if (!oxunur(x?.sourceUrl) || hosts.has(h)) continue;
    hosts.add(h); out.push({ s: clean(x.source), u: x.sourceUrl, b: clean(x.title) });
  }
  return out.slice(0, 3);
};
function uygun(a, now, qayda) {
  if (!/^[0-9a-f]{16}$/.test(String(a?.id || "")) || !a.title || (a.lang && a.lang !== "az") || a.video || a.xv) return false;
  if (a.category === "prezident" || /^8ulduz/i.test(String(a.source || "")) || !menbeler(a).length) return false;
  const yas = now - Date.parse(a.publishedAt);
  return yas > -36e5 && yas < LENT_SAAT * 36e5 && !qayda(a);
}
// Növbə: çox mənbənin yazdığı xəbər (paylaşılan odur) əvvəl, sonra təzəsi. Artıq baxılan xəbər yalnız iki halda qayıdır: cəhd alınmayıbsa
// (CEHD-ə qədər, 10 dəqiqədən sonra) və ya ona sonradan azı iki mənbə qoşulubsa (məlumat artıb — bir dəfə).
function novbe(rows, durum, now, qayda) {
  const s = Math.floor(now / 1000);
  return rows.filter(a => {
    if (!uygun(a, now, qayda)) return false;
    const d = durum.id[a.id], n = 1 + (a.alts?.length || 0);
    return !d || (d.y ? d.c < CEHD && s - d.t > 600 : !d.a && n >= d.n + 2);
  }).sort((x, y) => Math.min(5, y.alts?.length || 0) - Math.min(5, x.alts?.length || 0) || Date.parse(y.publishedAt) - Date.parse(x.publishedAt));
}

const GOSTERIS = `Sən 8ulduz.az xəbər saytının redaktorusan. Aşağıdakı hər xəbər üçün mənbə mətnlərindən qısa xəbər mətni yaz. Mətni oxucu saytda oxuyacaq, aparıcı ucadan səsləndirəcək.
Qaydalar:
- Azərbaycan ədəbi dili, sadə və aydın tam cümlələr, 4–7 cümlə, cəmi 50–85 söz. Birinci cümlə əsas hadisəni deyir: kim, nə, harada.
- Yalnız həmin xəbərin mənbə mətnindəki faktlar. Mətndə olmayan ad, rəqəm, tarix, səbəb, nəticə və rəy ƏLAVƏ ETMƏ. Bir xəbərin faktını başqasına yazma.
- Süni uzatma: mənbədə az fakt varsa az cümlə yaz, eyni şeyi təkrar etmə, ümumi söz ("bu mühüm addımdır", "araşdırma aparılır" — mənbədə yoxdursa) yazma.
- Mənbənin cümləsini köçürmə, öz sözlərinlə yaz. Başlığı təkrarlama.
- Kimin dediyini saxla: iddianı fakt kimi yazma ("nazirliyin məlumatına görə", "onun sözlərinə görə").
- Rəqəmləri mənbədəki kimi rəqəmlə yaz. Adları mənbədəki kimi yaz, inisial işlətmə.
- Azyaşlının (18 yaşdan kiçik) ölümü, xəstəliyi, xəsarəti və ya cinayət işi haqqında xəbərdə heç kimin adını, soyadını, inisialını, məktəbini və ünvanını yazma: "14 yaşlı yeniyetmə" kimi yaz.
- Dırnaqda sitat, keçid, telefon, emoji, nida və sual işarəsi, xəbər saytının və müxbirin adı, "bu gün", "dünən", "sabah" yazma — gün lazımdırsa tarixi yaz.
- Mənbə mətnindəki başqa xəbərlərin, reklamın və menyunun sözlərini götürmə.
- Mənbədə başlıqdan başqa heç nə deyilmirsə "metn" boş olsun.
{qayda}
{dil}
Yalnız JSON qaytar: {"metnler": [{"n": 1, "metn": "..."}]}

{xeberler}`;
const YOXLA = `Sən ciddi fakt yoxlayıcısısan. Hər bənddə mənbə mətni və ondan yazılmış qısa mətn var. Qısa mətnin HƏR cümləsini mənbə ilə tutuşdur.
"dogru": false yaz, əgər: mənbədə olmayan və ya ona zidd fakt var; kimin kimə nə etdiyi qarışıb; iddia fakt kimi verilib; vaxt, yer, rəqəm və ya vəzifə başqa cürdür;
mətn başlıqdakı xəbərdən yox, başqa xəbərdən danışır; cümlə qrammatik səhvdir və ya mənası aydın deyil. Qısaldılma və başqa sözlə deyilmə səhv deyil.
"sebeb": səhv yerin özü, ən çox 12 söz; doğrudursa boş.
Yalnız JSON qaytar: {"cavab": [{"n": 1, "dogru": true, "sebeb": ""}]}

{bendler}`;

const oxuJSON = raw => { try { return JSON.parse(String(raw).replace(/^```(?:json)?\s*|\s*```$/g, "")); } catch { return null; } };
const menbeMetni = x => x.menbe.map((m, i) => `${x.menbe.length > 1 ? `${i + 1}-ci mənbə: ` : ""}${m.b && i ? m.b + ". " : ""}${m.m}`).join("\n");
const yazPrompt = list => GOSTERIS.replace("{qayda}", () => VQ.GOSTERIS).replace("{dil}", () => V.dilGosteris()).replace("{xeberler}", () => list.map((x, i) => `### Xəbər ${i + 1}\nBaşlıq: ${clean(x.a.title)}${x.kocurub ? "\nDiqqət: əvvəlki variant mənbənin cümlələrini təkrarlayırdı. Hər cümləni tamam başqa quruluşla yaz." : ""}${x.adsiz ? "\nDiqqət: əvvəlki variantda azyaşlı haqqında xəbərdə ad vardı. Heç kimin adını, soyadını və inisialını yazma." : ""}\nMənbə mətni:\n${menbeMetni(x)}`).join("\n\n"));
const yoxlaPrompt = list => YOXLA.replace("{bendler}", () => list.map((x, i) => `### ${i + 1}\nBaşlıq: ${clean(x.a.title)}\nMənbə mətni:\n${menbeMetni(x)}\nQısa mətn:\n${x.metn}`).join("\n\n"));

// Mənbədə olmayan ad (cümlənin birinci sözü sayılmır — o, dil qapısındadır) və sözlə yazılan say. Səbəb və ya "".
function adSay(metn, menbe, basliq = "") {
  const kod = "az", hamisi = `${basliq}\n${menbe}`;
  for (const c of cumleler(metn)) { const w = DY.DS.qisaUygun(c, { title: basliq, menbe, dil: kod }); if (w) return w; }
  const say = DY.DS.sozFerqi(metn, hamisi, kod);
  return say.length ? `mənbədə olmayan say: ${say.slice(0, 3).join(", ")}` : "";
}
// Mətn başlıqdakı xəbərdəndirmi (2026-12-25 sınağı: AZAL faciəsi haqqında rəyin altına müğənnilərin paylaşımı düşdü — eyni qrupa yığılmış
// başqa xəbər). Başlığın sözlərinin (ilk 5 hərf) neçəsi mətndədir: 0–1.
const kok = t => new Set(sozler(String(t).toLocaleLowerCase("az")).filter(w => w.length >= 4).map(w => w.slice(0, 5)));
function movzu(basliq, metn) { const b = [...kok(basliq)], m = kok(metn); return b.length ? b.filter(w => m.has(w)).length / b.length : 1; }
// Lüğətdə və mənbədə olmayan söz («görö»): video yolunda yalnız qeyddir, burada mətn düzəlişə qayıdır, düzəlmirsə yazılmır.
function namelum(metn, menbe, basliq) {
  const q = V.dilQapi(basliq, metn, menbe), var_ = new Set(sozler(`${basliq} ${menbe}`).map(w => w.toLocaleLowerCase("az")));
  const y = (q?.subheli || []).filter(x => !var_.has(String(x.soz).toLocaleLowerCase("az")) && sozler(metn).includes(x.soz));
  return y.length ? `dil: ${DY.izah({ subheli: y })}` : "";
}
// Azyaşlının adı (2026-12-25, ilk canlı mətnlər: 14 yaşlı yeniyetmənin vəfatı xəbərində mənbənin «Ə.Soyad» yazılışı mətnə düşdü). Video yolunda
// belə mövzunu qadaganMetn bütöv saxlayır, ümumi ad qaydası isə boşluqsuz inisialı və ölüm sözlərini tanımır. Burada mətndə azyaşlı və onun
// başına gələn hadisə varsa HEÇ bir şəxs adı olmur — kimin adı olduğunu qayda ayıra bilməz. Ad jurnala yazılmır.
const ZERER_SOZ = /(?<![\p{L}])(zəhərlən\p{L}*|qəza\p{L}*|vurul\p{L}*|yıxıl\p{L}*|yanğın\p{L}*|yanıq\p{L}*|altında qal\p{L}*|xəstəxana\p{L}*|reanimasiya\p{L}*|xəstəli\p{L}*|bıçaq\p{L}*|güllə\p{L}*|hücum\p{L}*|itib|itən|yoxa çıx\p{L}*|axtarış\p{L}*|intihar\p{L}*|narkotik\p{L}*|cinayət\p{L}*|məhkəmə\p{L}*|dəfn\p{L}*|ölən\p{L}*|ölmüş\p{L}*)/iu;
const INISIAL = /(?<![\p{L}\p{N}])\p{Lu}\p{Ll}?\.\s?\p{Lu}\p{Ll}{2,}/u;
const USAQ_AD = /(?<![\p{L}])(?:yaşlı|yaşında|azyaşlı|yeniyetmə|məktəbli|şagird|körpə|qız|oğlan|uşaq|təvəllüdlü)(?: (?:qız|oğlan|uşaq|yeniyetmə|məktəbli|şagird))? \p{Lu}\p{Ll}+(?:(?<!ın|in|un|ün|da|də|dan|dən) \p{Lu}\p{Ll}+)/u;
function azyasliAd(metn, basliq = "", il = new Date().getFullYear()) {
  const s = clean(`${basliq}. ${metn}`), lc = s.toLocaleLowerCase("az"), q = dil().qayda, var_ = r => r.test(s) || r.test(lc);
  const usaq = var_(VQ.USAQ_SOZ) || var_(new RegExp(q.azyasli, "iu")) || [...s.matchAll(/(20\d\d)-c[ıiuü] il(?:də)? (?:təvəllüd|doğul)/gu)].some(m => il - m[1] <= 18);
  if (!usaq || ![VQ.OLUM_SOZ, VQ.ZORAKILIQ_SOZ, ZERER_SOZ, new RegExp(q.hadise, "iu")].some(var_)) return "";
  return [INISIAL, USAQ_AD, new RegExp(q.ad, "u")].some(r => r.test(clean(metn))) ? AZYASLI : "";
}
const sonuKes = m => { const c = cumleler(m); while (c.length > 2 && sozler(c.join(" ")).length > SOZ.max) c.pop(); return c.join(" "); };
function sebebi(a, metn, menbe, qayda) {
  const n = sozler(metn).length;
  if (n < SOZ.min || n > SOZ.max) return `söz sayı ${n} (${SOZ.min}–${SOZ.max})`;
  if (/[«»"“”„]/.test(metn) && [...metn.matchAll(/[«"“„]([^«»"“”„]+)[»"”“]/g)].some(q => sozler(q[1]).length > 6)) return "sitat";
  if (/(?:^|\s)\+?\d[\d\s()-]{8,}\d/.test(metn) || /@|\p{Extended_Pictographic}/u.test(metn)) return "telefon, hesab və ya emoji";
  return azyasliAd(metn, clean(a.title)) || V.checkText(metn, menbe, a, qayda, HED) || adSay(metn, menbe, clean(a.title)) || (V.kocurme(metn, menbe).cox ? KOCURUR : "") || namelum(metn, menbe, clean(a.title));
}

// Bir dəstə: [{ a, menbe: [{ s, u, b, m }] }] → hər element üçün { metn } və ya { yox: səbəb }; Gemini cavab verməyibsə null.
async function deste(list, { qayda, sor, sahib, log = console.log, env = process.env, fetch: f = globalThis.fetch }) {
  const j = oxuJSON(await sor(yazPrompt(list)) ?? "null");
  if (!Array.isArray(j?.metnler)) return null;
  const out = list.map(() => ({ yox: "cavabda yoxdur" }));
  for (const [i, x] of list.entries()) {
    const t = j.metnler.find(m => Number(m?.n) === i + 1);
    if (!t) continue;
    const metn = sonuKes(V.dilLatin(clean(t.metn)));
    if (!metn) { out[i] = { yox: "mənbədə əlavə məlumat yoxdur", son: true }; continue; }
    const src = `${menbeMetni(x)}\n${clean(x.a.title)}`;
    const d = await V.dilDovresi(clean(x.a.title), metn, src, (b, m) => sebebi(x.a, m, src, qayda), { env, fetch: f, log: () => {}, basliq: false });
    out[i] = d.why ? { yox: d.why } : { metn: d.text };
  }
  const qalan = list.map((x, i) => ({ ...x, i, metn: out[i].metn })).filter(x => x.metn);
  if (!qalan.length) return out;
  const sahibin = sahib(qalan.map(x => `${clean(x.a.title)}\n${x.metn}`));
  qalan.forEach((x, k) => { if (sahibin[k] !== false) out[x.i] = { yox: "Prezident haqqında — sahibin təsdiqi lazımdır", son: true }; });
  const son = qalan.filter((x, k) => sahibin[k] === false);
  if (!son.length) return out;
  const h = oxuJSON(await sor(yoxlaPrompt(son)) ?? "null");
  son.forEach((x, k) => {
    const c = Array.isArray(h?.cavab) && h.cavab.find(m => Number(m?.n) === k + 1);
    if (c?.dogru !== true) out[x.i] = { yox: c ? `fakt yoxlaması: ${clean(c.sebeb).slice(0, 120)}` : "fakt yoxlaması cavab vermədi" };
  });
  return out;
}

// --- Budaq ------------------------------------------------------------------------------------------------------------------------
const git = (dir, args) => execFileSync("git", ["-C", dir, ...args], { encoding: "utf8", maxBuffer: 64 << 20 }).trim();
const hisse = id => `${id.slice(0, 2)}.json`;
const faylOxu = (p, bos) => { try { return JSON.parse(fs.readFileSync(p, "utf8")); } catch { return bos; } };
const V_DURUM = 2;   // artanda baxılmış xəbərlərin siyahısı sıfırlanır (hamısı yenidən yoxlanır), günün sorğu sayı qalır
const bosDurum = () => ({ v: V_DURUM, gun: "", say: 0, id: {} });
function yazFayl(dir, id, setir) {
  const p = path.join(dir, hisse(id)), d = faylOxu(p, {});
  if (setir) d[id] = setir; else delete d[id];
  fs.writeFileSync(p, JSON.stringify(d));
}
// Köhnə və sonradan qadağan olunan (mənbə bağlanıb, xəbər sahib tərəfindən çıxarılıb) mətn silinir. Neçə mətn silindi. Azyaşlının adı olan
// köhnə mətn də silinir və növbəyə adsız yazılmaq üçün qayıdır (durum).
function temizle(dir, now, qayda, durum = null) {
  let n = 0;
  for (const f of fs.readdirSync(dir).filter(x => /^[0-9a-f]{2}\.json$/.test(x))) {
    const p = path.join(dir, f), d = faylOxu(p, {}), evvel = Object.keys(d).length;
    for (const [id, x] of Object.entries(d)) if (now / 1000 - x.t > SAXLA_GUN * 86400 || qayda({ id, title: x.b, summary: x.m, source: x.s, sourceUrl: x.u, category: x.c, lang: "az" })) delete d[id];
    for (const [id, x] of Object.entries(d)) if (azyasliAd(x.m, x.b)) { delete d[id]; if (durum) durum.id[id] = { t: Math.floor(now / 1000) - 601, n: x.n, c: 1, y: 3 }; }
    const qalan = Object.keys(d).length;
    if (qalan === evvel) continue;
    n += evvel - qalan;
    if (qalan) fs.writeFileSync(p, JSON.stringify(d)); else fs.rmSync(p);
  }
  return n;
}
// Tarixçəsiz yazı (arxiv.cjs kimi): valideynsiz bir commit, repo şişmir.
function gonder(dir) {
  git(dir, ["add", "-A"]);
  const tree = git(dir, ["write-tree"]);
  let kohne = "";
  try { kohne = git(dir, ["rev-parse", "HEAD^{tree}"]); } catch {}
  if (tree === kohne) return false;
  const c = git(dir, ["-c", "user.name=8ulduz-bot", "-c", "user.email=bot@8ulduz.az", "commit-tree", tree, "-m", "Xəbər mətnləri"]);
  git(dir, ["push", "-q", "--force", "origin", `${c}:refs/heads/${BUDAQ}`]);
  git(dir, ["update-ref", "HEAD", c]);
  return true;
}

// --- Dövrə ------------------------------------------------------------------------------------------------------------------------
const cek = async (u, ms = 20000) => { try { const r = await fetch(u, { signal: AbortSignal.timeout(ms), cache: "no-store" }); return r.ok ? await r.text() : null; } catch { return null; } };
async function lent(now = Date.now()) {
  const setirler = t => oxuJSON(t)?.articles || [], slot = Math.floor((now / 1000 - 45) / 60);
  let canli = [];
  for (const d of [slot, slot - 1, slot - 2]) if (!canli.length) canli = setirler(await cek(`${XAM}live/m/${d}/latest.az.json`) ?? "null");
  const tam = setirler(await cek(`${SAYT}data/news.json`) ?? "null");
  return [...new Map([...tam, ...canli].map(a => [a.id, a])).values()];
}
function python(is, data) {
  const r = spawnSync("python3", [path.join(__dirname, "metn_menbe.py"), is], { input: JSON.stringify(data), encoding: "utf8", timeout: 120000, maxBuffer: 64 << 20 });
  const m = String(r.stdout || "").match(/^@@(.*)$/m);
  return m ? oxuJSON(m[1]) : null;
}
// Kvota gününün bu saatına düşən pay (gün boyu bərabər, üstəlik bir az ehtiyat): səhər hamısı bitib axşam xəbəri mətnsiz qalmasın.
const payi = now => { const g = ((now / 3600e3 - 8) % 24 + 24) % 24; return Math.min(GUNLUK, Math.round(GUNLUK * g / 24) + 40); };

let app = null, qaydaMetni = "";
async function dovre(root, dir, { now = Date.now(), log = console.log, env = process.env, son = Infinity } = {}) {
  // Qayda faylı hər dövrədə main-dən: sahib xəbəri çıxaranda və ya mənbəni bağlayanda uzun iş köhnə qayda ilə işləməsin.
  const qf = await cek(`${XAM}main/assets/content-policy.js`);
  if (!app || (qf && qf.length > 2000 && qf !== qaydaMetni)) {
    if (qf && qf.length > 2000) fs.writeFileSync(path.join(root, "assets/content-policy.js"), qaydaMetni = qf);
    app = require("./topics.cjs").loadApp(root);
  }
  const qayda = a => app.policyViolation(a);
  const durum = { ...bosDurum(), ...faylOxu(path.join(dir, "durum.json"), {}) }, gun = GS.gunOf(now);
  if (faylOxu(path.join(dir, "durum.json"), {}).v !== V_DURUM) Object.assign(durum, { v: V_DURUM, id: {} });
  if (durum.gun !== gun) Object.assign(durum, { gun, say: 0 });
  const s = Math.floor(now / 1000);
  for (const [id, d] of Object.entries(durum.id)) if (s - d.t > 2 * LENT_SAAT * 3600) delete durum.id[id];
  const silindi = temizle(dir, now, qayda, durum), rows = await lent(now);
  if (rows.length < 50) log(`mətn: lent alınmadı (${rows.length})`);
  let list = novbe(rows, durum, now, qayda), yazildi = 0;
  const novbede = list.length, sebebler = {};
  // Hər sorğu sayılır — dil düzəlişi də (o, video-ssenari.cjs-in içindən gedir).
  const f = (u, o) => { if (/:generateContent/.test(String(u))) { if (durum.say >= GUNLUK) return Promise.reject(new Error("günlük pay bitib")); durum.say++; } return fetch(u, o); };
  const sor = p => V.gemini(p, env.GEMINI_API_KEY, f, () => {}, env);
  while (list.length && Date.now() < son && durum.say < payi(now)) {
    const parca = list.splice(0, DESTE).map(a => ({ a, menbe: menbeler(a) }));
    const metnler = python("menbe", parca.flatMap(x => x.menbe.map(m => m.u))) || {};
    const qeyd = (a, o) => { const d = durum.id[a.id]; durum.id[a.id] = { t: s, n: 1 + (a.alts?.length || 0), c: (d?.c || 0) + 1, ...(d && !d.y ? { a: 1 } : {}), ...o }; };
    const hazir = [];
    for (const x of parca) {
      x.menbe = x.menbe.map((m, i) => ({ ...m, m: clean(metnler[m.u]).slice(0, i ? 1500 : 3000) })).filter(m => sozler(m.m).length >= 12 && movzu(x.a.title, `${m.b === clean(x.a.title) ? "" : m.b} ${m.m}`) >= MOVZU);
      x.kocurub = durum.id[x.a.id]?.y === 2; x.adsiz = durum.id[x.a.id]?.y === 3;
      if (sozler(menbeMetni(x)).length < MENBE_MIN) { qeyd(x.a, { y: 1 }); sebebler["mənbənin mətni yoxdur"] = (sebebler["mənbənin mətni yoxdur"] || 0) + 1; }
      else hazir.push(x);
    }
    if (!hazir.length) continue;
    const r = await deste(hazir, { qayda, sor, sahib: m => python("sahib", m) || m.map(() => true), env, fetch: f });
    if (!r) { log("mətn: Gemini cavab vermədi — növbəti dövrədə"); break; }
    r.forEach((o, i) => {
      const { a, menbe } = hazir[i];
      if (o.metn) {
        yazFayl(dir, a.id, { t: s, b: clean(a.title), m: o.metn, s: clean(a.source), u: a.sourceUrl, c: a.category, n: menbe.length, sn: saniye(o.metn) });
        qeyd(a, {}); yazildi++;
      } else {
        const evvelki = durum.id[a.id] && !durum.id[a.id].y;
        qeyd(a, evvelki ? { y: 0 } : { y: o.yox === KOCURUR ? 2 : o.yox === AZYASLI ? 3 : 1, ...(o.son ? { c: CEHD } : {}) });   // köhnə mətn varsa qalır
        const k = o.yox.split(":").slice(0, 2).join(":").slice(0, 80); sebebler[k] = (sebebler[k] || 0) + 1;
        log(`mətn: yazılmadı — ${clean(a.title).slice(0, 80)}: ${o.yox.slice(0, 160)}`);
      }
    });
  }
  fs.writeFileSync(path.join(dir, "durum.json"), JSON.stringify(durum));
  if (yazildi || silindi || Object.keys(sebebler).length) log(`mətn: ${yazildi} yazıldı, ${silindi} silindi, növbədə ${novbede}, bu gün ${durum.say}/${GUNLUK} sorğu${Object.keys(sebebler).length ? "; yazılmayan: " + Object.entries(sebebler).map(([k, n]) => `${k} ${n}`).join(", ") : ""}`);
  return { yazildi, silindi, baxildi: Object.keys(sebebler).length };
}

// İşin öz yoxlaması: düzgün nümunə mətn qapılardan keçməlidir. 2026-12-25: iş siyahısında tələffüz lüğəti (ses-lugat.json) yox idi, dil qapısı
// hər mətni saxladı və iş yaşıl görünürdü. Belə halda iş dərhal qırmızı olur, xəbərin cəhdi və kvota xərclənmir.
const NUMUNE = { b: "Gəncədə yeni məktəb binası istifadəyə verilib",
  menbe: "Gəncə şəhərində 960 şagird yerlik yeni məktəb binası istifadəyə verilib. Binanın tikintisi 14 ay davam edib. Məktəbdə 40 sinif otağı, idman zalı və kitabxana var.",
  metn: "Gəncə sakinlərinin uşaqları üçün yeni təhsil ocağı hazırdır. Bina 960 şagird üçün nəzərdə tutulub. İnşaat işlərinə 14 ay vaxt sərf olunub. Burada 40 sinif otağı ilə yanaşı idman zalı və kitabxana da yaradılıb." };
function ozYoxla() {
  const w = sebebi({ id: "0".repeat(16), title: NUMUNE.b, source: "Report", sourceUrl: "https://report.az/1", category: "tehsil", lang: "az" }, NUMUNE.metn, NUMUNE.menbe, () => false);
  if (w) return w;
  const s = python("sahib", [NUMUNE.metn, "Prezident İlham Əliyev sərəncam imzalayıb."]);
  return s?.[0] === false && s[1] === true ? "" : "Prezident qaydasının yoxlaması işləmir";
}
async function main(root, dir) {
  const w = ozYoxla();
  if (w) { console.log(`::error::mətn işi başlamadı — düzgün nümunə keçmir: ${w}`); process.exitCode = 1; return; }
  const son = Date.now() + (Number(process.env.METN_DEQ) || 0) * 60000, ara = 90000;
  do {
    const t = Date.now();
    try { const r = await dovre(root, dir, { son: Math.max(son, t + 600000) }); if (r.yazildi || r.silindi || r.baxildi) gonder(dir); }
    catch (e) { console.log(`::warning::mətn dövrəsi: ${String(e?.message || e).slice(0, 200)}`); }
    if (Date.now() + ara >= son) break;
    await new Promise(r => setTimeout(r, Math.max(5000, ara - (Date.now() - t))));
  } while (true);
}

module.exports = { azyasliAd, dovre, lent, uygun, novbe, menbeler, adSay, sebebi, NUMUNE, movzu, sonuKes, deste, temizle, yazFayl, gonder, payi, saniye, main, GUNLUK, SAXLA_GUN, SOZ };
if (require.main === module) main(path.resolve(process.argv[2] || "."), path.resolve(process.argv[3] || ".metn")).catch(e => { console.error("mətn:", e?.message || e); process.exitCode = 1; });
