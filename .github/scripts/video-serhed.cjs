"use strict";
// Klipin səs sərhədi (koordinator, 2026-11-30). Sahib Flora Kərimova videosunu özü sildi (iş 46471714080, Kulis.az): «mahnı çox yarımçıq
// kəsilirdi və keyfi qaçır adamın. Kəsmə olsada elə yerdə olmalıdır ki, söz yarıyarımçıq qalmasın. Vəya mahnını ortadan başladıb sonunu
// tam vermək kimi». Mənbənin özü mahnını söz ortasında başladıb bitirirdi; biz klipi olduğu kimi verib dərhal sonluğa keçirdik.
//
// Orijinal səs eşidilən hər klipdə (mahnı, danışıq, şərh; xidmət videoları və oxunuşlu videolar xaric — orada mənbənin səsi getmir)
// göstərilən hissənin [bas, son] başı və sonu yoxlanır. Söz vaxtları Whisper-dəndir (video_qrup.py ses_qrup.sozler: [s, e] və ya
// [s, e, 1] — söz durğu işarəsi ilə bitir). Oxumada Whisper zəifdir (Flora klipində base 25,6 s mahnıda 8 söz eşitdi, sonuncusu 13,65 s-də):
//   təsdiqlənmiş kəsik — sərhəddə Whisper-in sözü davam edir;
//   ehtimallı kəsik — sərhəddə səs (enerji) davam edir və Whisper klipdə söz eşidib (danışıq/oxuma var) və ya söz vaxtı yoxdur;
//           Whisper heç söz eşitməyibsə (küy, sözsüz musiqi) kəsik sayılmır — sonda yalnız yumşaq sönmə.
//   düzəliş — son ən yaxın təbii fasiləyə çəkilir: cümlə sonu (durğu), sözlər/misralar arası boşluq, enerjinin çökəkliyi (səviyyə
//           aktivdən 10 dB aşağı); 0,5–1 s yumşaq sönmə. Baş da fasilədən başlayır, qısa yumşaq giriş. Mənbənin sonu təbii bitirsə son
//           saxlanır — uzun klipdə başı düşür (video-xeber.cjs klipPlani): «ortadan başlat, sonu tam ver».
//   rədd — təsdiqlənmiş kəsikdə fasilə yoxdursa və ya qısaltma klipin yarısından çoxunu (və ya 4 s-dən çoxunu qoymursa) aparırsa video
//           hazırlanmır. Ehtimallı kəsikdə fasilə yoxdursa (küy ola bilər) rədd yoxdur — 1 s yumşaq sönmə.
// Sonluq kartı klipdən sonra gəlir (#495): sönmə klipin sonunda, kartdan əvvəl bitir.
const { execFileSync } = require("child_process");

const S = {
  kadr: 0.02,        // enerji çərçivəsi, s
  hamar: 5,          // ± çərçivə (≈ 0,2 s pəncərə) — hecaların arası fasilə sayılmasın
  aktivDb: 10,       // sərhəddə səs: səviyyə klipin aktiv səviyyəsindən (90-cı faiz) bu qədər aşağı deyil; çökəklik — bundan aşağı
  sessizDb: -45,     // aktiv səviyyə bundan aşağıdırsa klipdə səs yoxdur
  cokekMin: 0.15,    // enerji çökəkliyinin ən qısa uzunluğu, s
  sozBosluq: 0.2,    // iki söz arasında bu qədər boşluq — fasilə (Whisper-in söz vaxtları adətən bitişikdir)
  serhed: 0.3,       // sərhəddə yoxlanan pəncərə, s
  maxKes: 8,         // bir tərəfdən ən çox kəsilən, s
  minS: 4,           // qısaltmadan sonra klipin ən qısa uzunluğu (video-xeber.cjs MENBE_MIN_S)
  minPay: 0.5,       // qısaltmadan sonra göstərilən hissənin ən azı bu qədəri qalmalıdır (məna itməsin)
  sonmeMin: 0.5, sonmeMax: 1.0, giris: 0.3,
};
const r2 = x => Math.round(x * 100) / 100;

// Klipin [bas, son] hissəsinin enerjisi: 8 kHz mono, S.kadr çərçivələrinin dB səviyyəsi (ffmpeg; pulsuz, yerli).
function enerji(file, bas, son, { exec = execFileSync } = {}) {
  const buf = exec("ffmpeg", ["-hide_banner", "-loglevel", "error", "-ss", bas.toFixed(2), "-t", (son - bas).toFixed(2), "-i", file,
    "-vn", "-ac", "1", "-ar", "8000", "-f", "s16le", "-"], { maxBuffer: 64 * 1024 * 1024 });
  const n = Math.floor(8000 * S.kadr), db = [];
  for (let i = 0; i + n * 2 <= buf.length; i += n * 2) {
    let e = 0;
    for (let j = 0; j < n; j++) { const v = buf.readInt16LE(i + j * 2) / 32768; e += v * v; }
    db.push(10 * Math.log10(e / n + 1e-10));
  }
  return { t0: bas, step: S.kadr, db };
}

function hamarla(db, k = S.hamar) {
  const p = db.map(d => 10 ** (d / 10)), out = [];
  for (let i = 0; i < p.length; i++) {
    let s = 0, c = 0;
    for (let j = Math.max(0, i - k); j <= Math.min(p.length - 1, i + k); j++) { s += p[j]; c++; }
    out.push(10 * Math.log10(s / c + 1e-10));
  }
  return out;
}
const faiz = (a, q) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.floor(q * (s.length - 1))] : -Infinity; };

// Təmiz qərar (test edilir). e — enerji(), sozler — [[s, e(, 1)], …] klipin vaxtı ilə və ya null (Whisper alınmayıb), [a, b] — göstərilən hissə.
// Qaytarır { bas, son, girisS, sonmeS, kesikBas, kesikSon, deyisdi, redd?, sebeb, sessiz? }.
function serhed(e, sozler, [a, b]) {
  const out = { bas: a, son: b, girisS: 0, sonmeS: 0, kesikBas: false, kesikSon: false, deyisdi: false };
  const sm = hamarla(e.db || []), t = i => e.t0 + (i + 0.5) * e.step;
  const aktiv = faiz(sm, 0.9);
  if (!sm.length || aktiv < S.sessizDb) return { ...out, sessiz: true, sebeb: "klipdə səs yoxdur" };
  const T = aktiv - S.aktivDb, orta = (t0, t1) => {
    const v = sm.filter((_, i) => t(i) >= t0 && t(i) <= t1).map(d => 10 ** (d / 10));
    return v.length ? 10 * Math.log10(v.reduce((x, y) => x + y, 0) / v.length) : -Infinity;
  };
  const soz = Array.isArray(sozler) ? sozler.filter(w => w[1] > a - 1 && w[0] < b + 1) : null;
  const sozIci = x => Boolean(soz?.some(([s, f]) => s + 0.03 < x && x < f - 0.03));
  // Fasilələr: cümlə sonu (durğu), sözlər arası boşluq, enerjinin çökəkliyi; söz içində olan çökəklik sayılmır.
  const fasile = [];
  for (let i = 0, j; i < sm.length; i = j + 1) {
    j = i;
    if (!(sm[i] < T)) continue;
    while (j + 1 < sm.length && sm[j + 1] < T) j++;
    const s = t(i) - e.step / 2, f = t(j) + e.step / 2;
    if (f - s >= S.cokekMin && !sozIci((s + f) / 2)) fasile.push({ s, f, tip: "sakit an" });
  }
  if (soz) soz.forEach((w, i) => {
    const n = soz[i + 1];
    if (w[2] === 1) fasile.push({ s: w[1], f: n ? Math.max(n[0], w[1] + 0.05) : w[1] + 0.4, tip: "cümlə sonu" });
    else if (n && n[0] - w[1] >= S.sozBosluq) fasile.push({ s: w[1], f: n[0], tip: "söz arası" });
  });
  const sesVar = soz == null || soz.length > 0;   // Whisper danışıq/oxuma eşidib (və ya bilinmir)
  const tesdiqSon = sozIci(b - 0.1), tesdiqBas = a > 0.05 && sozIci(a + 0.1);
  out.kesikSon = tesdiqSon || (sesVar && orta(b - S.serhed, b) >= T);
  out.kesikBas = tesdiqBas || (a > 0.05 && sesVar && orta(a, a + S.serhed) >= T);
  const qalmali = Math.max(S.minS, S.minPay * (b - a));
  let son = b, bas = a;
  const izah = [];
  if (out.kesikSon) {
    const hedd = Math.max(a + qalmali, b - S.maxKes);
    // Fasilədən sonra kəsilən səs olmalıdır (sərhədə dirənən sakitlik — sönən not — fasilə deyil; Flora: 25,2 s-dəki sönən not seçilmişdi,
    // misralar arası fasilə 23,4–23,6 s-də idi).
    const c = fasile.filter(x => x.s >= hedd && x.f < b - S.serhed).sort((x, y) => y.s - x.s)[0];
    if (c) {
      son = r2(Math.min(c.f, c.s + 0.6, b));
      out.sonmeS = r2(Math.min(S.sonmeMax, Math.max(S.sonmeMin, son - c.s + 0.2)));
      izah.push(`son ${tesdiqSon ? "söz" : "səs"} ortasında idi → ${son.toFixed(1)} s (${c.tip})`);
    } else if (tesdiqSon) return { ...out, redd: true, sebeb: `son söz ortasında kəsilir (${b.toFixed(1)} s), son ${(b - hedd).toFixed(1)} s-də təbii fasilə yoxdur` };
    else { out.sonmeS = S.sonmeMax; izah.push(`son səs davam edir, ${(b - hedd).toFixed(1)} s-də fasilə yoxdur (söz təsdiqlənmir) — yumşaq sönmə`); }
  } else {
    if (orta(b - S.serhed, b) >= T) out.sonmeS = S.sonmeMin;   // küy/musiqi sərhəddə: kəsik deyil, amma qəfil bitməsin
    izah.push("son təbii");
  }
  if (out.kesikBas) {
    const hedd = Math.min(son - qalmali, a + S.maxKes);
    const c = fasile.filter(x => x.f <= hedd && x.s > a + S.serhed).sort((x, y) => x.f - y.f)[0];
    if (c) {
      bas = r2(Math.max(c.s, c.f - 0.4, a));
      out.girisS = S.giris;
      izah.push(`baş ${tesdiqBas ? "söz" : "səs"} ortasında idi → ${bas.toFixed(1)} s (${c.tip})`);
    } else if (tesdiqBas) return { ...out, son, redd: true, sebeb: `baş söz ortasında başlayır (${a.toFixed(1)} s), ilk ${(hedd - a).toFixed(1)} s-də təbii fasilə yoxdur` };
    else { out.girisS = S.giris; izah.push("baş səs ortasındadır, fasilə yoxdur — yumşaq giriş"); }
  } else {
    if (a > 0.05 && orta(a, a + S.serhed) >= T) out.girisS = 0.15;
    izah.push(a > 0.05 ? "baş təbii" : "başdan");
  }
  out.bas = bas; out.son = son; out.deyisdi = bas !== a || son !== b;
  if (son - bas < qalmali - 0.01) return { ...out, redd: true, sebeb: `qısaltmadan sonra ${(son - bas).toFixed(1)} s qalır (ən az ${qalmali.toFixed(1)} s) — məna itir` };
  out.sebeb = izah.join("; ");
  return out;
}

// Jurnal sətri (koordinator: «ilk canlı işin sərhəd sətrini göstər»).
function setir(s, [a, b], { sozSay = null } = {}) {
  const f = x => x.toFixed(1);
  const neden = sozSay == null ? "söz vaxtı yoxdur, enerji ilə" : sozSay ? `${sozSay} söz` : "Whisper söz eşitmədi, enerji ilə";
  if (s.sessiz) return `video: sərhəd — klipdə səs yoxdur, yoxlanmadı`;
  if (s.redd) return `video: sərhəd — ${s.sebeb} (${neden}) — video hazırlanmır`;
  return `video: sərhəd — göstərilən ${f(a)}–${f(b)} s → ${f(s.bas)}–${f(s.son)} s: ${s.sebeb}`
    + `${s.girisS ? `; giriş ${s.girisS} s` : ""}${s.sonmeS ? `; sönmə ${s.sonmeS} s` : ""} (${neden})`;
}

// Səhnə sərhədi (sahib, 2026-12-06: «Videolar biraz uzun olsa da tam verilsin ki, anlaşılsın»; koordinator: kəsim səhnə və ya cümlə
// sərhədində). 90 s-ə sığmayan klipin başı düşür (sonu saxlanır); danışıq/oxuma yoxdursa səs sərhədi başı yerindən tərpətmir — baş
// istənilən kadrda, hərəkətin ortasında ola bilərdi. Burada başdan sonrakı SAHNE.irəli saniyədə ilk səhnə dəyişikliyi (ffmpeg scene ≥
// SAHNE.hedd) axtarılır; tapılsa klip oradan başlayır (bir az qısalır, sonu dəyişmir), tapılmasa baş olduğu kimi qalır. → saniyə və ya null.
const SAHNE = { irəli: 8, hedd: 0.35 };
function sahneSerhedi(file, bas, { exec = execFileSync, irəli = SAHNE.irəli, hedd = SAHNE.hedd } = {}) {
  let out = "";
  try {
    out = String(exec("ffmpeg", ["-hide_banner", "-nostats", "-ss", String(bas), "-t", String(irəli), "-i", file, "-an", "-vf", `select='gt(scene,${hedd})',showinfo`, "-f", "null", "-"],
      { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], timeout: 60000 }) || "");
  } catch (e) { out = String(e?.stderr || e?.stdout || ""); }
  const t = [...out.matchAll(/pts_time:([\d.]+)/g)].map(m => Number(m[1])).find(x => x > 0.2 && x < irəli);
  return t == null ? null : r2(bas + t);
}

module.exports = { S, SAHNE, enerji, hamarla, serhed, sahneSerhedi, setir };
