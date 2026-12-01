#!/usr/bin/env node
// Videolentin növbə faylı (oz_x.json, x-novbe budağı) üçün iki yoxlama — X yazıçısının işində, növbə göndərilməzdən əvvəl
// (x-yazici.yml «Videolent yoxlaması»). Açarsız, sorğusuz; sayta mətn yazmır, yalnız sahə silir və ya nişan qoyur.
// Koordinator, 2026-12-01 (Videolent «Çox baxılan» qüsurları):
//
// 1. Türkcə izah. «Lentə türkcə başlıq düşməməlidir»: Gemini bəzən türk paylaşımının mətnini olduğu kimi köçürür («Muş'ta oto
//    galerinin önündeki araçlarla … hediye edilecek»), oz_x.izah_check isə dili yoxlamırdı — canlı lentdə 1000 videodan ~17-si.
//    İzahda «ə» yoxdursa və dil qapısı (dil-yoxla.cjs: Azərbaycan lüğəti + türk xəbərlərinin sözləri) ən azı TURK_MIN türk sözü
//    tapırsa izah silinir («c»; rus və ingilis izahı qalır), sətrə «cd» (neçənci dəfə) yazılır: X yazıçısı növbəti işində həmin
//    videonun izahını eyni sorğuda Azərbaycan dilində yenidən istəyir (x_yazici.IZAH_NOVBE). Tək türk sözü («derbi», «performans»)
//    izahı silmir — o, ayrıca dil işidir. «ə»-li yarımtürkcə izah da (ən az iki türk sözü) eyni yolla gedir. Silinən izah «ctr»-də qalır (sayta getmir): hekayə qrupu sonrakı işlərdə də dağılmasın.
//
// 2. Eyni hekayə. «Bir hekayə lentdə bir dəfə görünməlidir»: Muşda avtosalon qarşısında şəkil çəkdirən ailənin videosu üç hesabdan
//    (gusholderhaber, bosunatiklama, bpthaber) üç ayrı video kimi gəlmişdi — media nömrələri fərqlidir (oz_x.video_key tutmur).
//    Paylaşımın mətni və izah söz köklərinə (ilk 5 hərf) bölünür; hesabın öz şablon sözləri (eyni hesabın 3+ paylaşımında olan)
//    atılır; ortaq köklər nadirliyinə görə (idf) toplanır. Eyni hekayə: HEKAYE_SAAT saat içində və ya
//      ən az 2 ortaq xüsusi ad (cümlə ortasında böyük hərflə və ya «Muş'ta» kimi apostroflu) və bal ≥ HEKAYE_BAL[0], ya da
//      ən az 1 ortaq xüsusi ad, ən az 8 ortaq kök və bal ≥ HEKAYE_BAL[1].
//    Qrup keçidlidir (A~B, B~C → A, B, C). Qrupun hər sətrinə «hk» — qrupun ən köhnə videosunun nömrəsi; sayt hər qrupdan yalnız ən
//    çox baxılanı göstərir (oz_x.reels). Ölçü (2026-12-01, 1111 sətir, 72 saat): 70 cüt, əksəriyyəti eyni hadisə; qalanı eyni mövzunun
//    yaxın xəbəridir (məs. Jensen Huang Konqresdə) — orada da bir video kifayətdir.
"use strict";
const fs = require("fs");

const TURK_MIN = 2;
// Yanlış izah (koordinator, 2026-12-01; oz_x.IZAH_SIL ilə eyni siyahı): bir dəfə silinir və yazıçı onu önizləmə şəkli ilə yenidən
// yazır (x_yazici.IZAH_NOVBE). «cy» — bu iş görülüb: yeni izah bir də silinmir, sayt onu göstərir.
const IZAH_YENIDEN = new Set(["2127734459692953764", "2127560812919443522", "2127422874570874967", "2127467198440497496"]);
const IZAH_CD = 2;   // yenidən yazma üçün cd (x_yazici.IZAH_CD_MAX = 3-dən az)
const HEKAYE_SAAT = 72, HEKAYE_BAL = [30, 45], SABLON = 3;
const YOR = /\p{L}{2,}(?:ıyor|iyor|uyor|üyor)(?:lar|du|muş|sa)?(?=$|[^\p{L}])/giu;

let DIL = null;
const dilYoxla = () => (DIL ||= require("./dil-yoxla.cjs"));
const low = s => String(s || "").toLocaleLowerCase("tr");

// İzah türkcədirmi və ya yarımtürkcə qarışıqdırmı. → türk sözləri və ya [].
//   «ə» yoxdur: ən az TURK_MIN türk sözü (dil qapısının «turk»/«herf» sinfi, «-yor» feili).
//   «ə» var (qarışıq izah, koordinator 2026-12-01: «sınırsız ters takla atabilen adamla … gələrək»): ən az TURK_MIN söz lüğətin «turk»
//   sinfindəndir — «herf» (nöqtəsiz yazı, yazı səhvi) burada sayılmır. Canlı növbədə (1133 «ə»-li izah) 10 izah: «makas atan ticari
//   aracın», «çamura batan minibüs» kimi. Tək söz («derbi», «tırın») izahı silmir.
function turkIzah(c, menbe = "", D = dilYoxla()) {
  const s = String(c || "");
  if (!s.trim()) return [];
  const qarisiq = /[əƏ]/.test(s), sozler = new Set(qarisiq ? [] : (s.match(YOR) || []).map(low));
  for (const x of D.yaziYoxla(s, { menbe }).subheli) if (x.nov === "turk" || (!qarisiq && x.nov === "herf")) sozler.add(low(x.soz));
  return sozler.size >= TURK_MIN ? [...sozler] : [];
}

const STOP = new Set(("bir ve ile için gibi olan oldu daha çok kadar sonra önce ama the and for with that this from have has was were are his her their " +
  "they you your our into over after before about just more most very what when where which who how why not but all its out new video videos " +
  "görüntü görüntüler anlar anları kez ilk son yeni bu şu o da de ki mi mı en ya yine artık bile və ilə üçün kimi qədər əvvəl amma ən hər isə " +
  "edib edir olub olunub zamanı anı kadrlar görüntülər").split(" "));

// Mətnin kökləri (ilk 5 hərf) və xüsusi adların kökləri.
function kokler(text) {
  const out = new Set(), ad = new Set();
  const cumleler = String(text || "").replace(/https?:\S+|[@#]\S+/g, " ").split(/[.!?:;…|—–\n"“”«»]+|\p{Extended_Pictographic}/u);
  for (const cumle of cumleler) {
    cumle.split(/[^\p{L}\p{N}'’]+/u).filter(Boolean).forEach((w, i) => {
      const esas = w.split(/['’]/)[0], l = low(esas);
      if (l.length < 3 || STOP.has(l) || /^\d+$/.test(l)) return;
      const k = l.slice(0, 5);
      out.add(k);
      if (/^\p{Lu}\p{Ll}/u.test(esas) && (i > 0 || /['’]/.test(w))) ad.add(k);
    });
  }
  return { out, ad };
}

// Sətirləri hekayə qruplarına bölür. → Map(sətir → qrupun «hk»-sı) (yalnız 2+ sətirli qruplar).
function hekayeler(rows) {
  const at = r => Date.parse(r.at) || 0;
  const T = rows.map(r => {
    const a = kokler((Array.isArray(r.src) ? r.src : []).join(" ")), b = kokler(r.c || r.ctr || "");
    return { out: new Set([...a.out, ...b.out]), ad: new Set([...a.ad, ...b.ad]) };
  });
  const hs = {};   // hesabın şablon sözləri
  rows.forEach((r, i) => { for (const k of T[i].out) { const q = low(r.handle) + " " + k; hs[q] = (hs[q] || 0) + 1; } });
  rows.forEach((r, i) => { for (const k of [...T[i].out]) if (hs[low(r.handle) + " " + k] >= SABLON) { T[i].out.delete(k); T[i].ad.delete(k); } });
  const df = {};
  T.forEach(t => t.out.forEach(k => { df[k] = (df[k] || 0) + 1; }));
  const idf = k => Math.log(rows.length / df[k]);
  const ata = rows.map((_, i) => i), kok = i => (ata[i] === i ? i : (ata[i] = kok(ata[i])));
  const adla = {};   // xüsusi ad → sətirlər (yalnız ortaq adı olan cütlər yoxlanır)
  T.forEach((t, i) => t.ad.forEach(k => (adla[k] ||= []).push(i)));
  const baxildi = new Set();
  for (const list of Object.values(adla)) {
    for (let x = 0; x < list.length; x++) for (let y = x + 1; y < list.length; y++) {
      const i = list[x], j = list[y], key = i * rows.length + j;
      if (baxildi.has(key)) continue;
      baxildi.add(key);
      if (Math.abs(at(rows[i]) - at(rows[j])) > HEKAYE_SAAT * 3600e3) continue;
      const a = T[i], b = T[j], ort = [...a.out].filter(k => b.out.has(k));
      const adlar = ort.filter(k => a.ad.has(k) && b.ad.has(k)).length, bal = ort.reduce((s, k) => s + idf(k), 0);
      if ((adlar >= 2 && bal >= HEKAYE_BAL[0]) || (adlar >= 1 && ort.length >= 8 && bal >= HEKAYE_BAL[1])) ata[kok(i)] = kok(j);
    }
  }
  const qrup = new Map();
  rows.forEach((r, i) => { const g = kok(i); (qrup.get(g) || qrup.set(g, []).get(g)).push(r); });
  const out = new Map();
  for (const list of qrup.values()) {
    if (list.length < 2) continue;
    const ilk = [...list].sort((p, q) => at(p) - at(q) || String(p.id).localeCompare(String(q.id)))[0];
    for (const r of list) out.set(r, String(ilk.id));
  }
  return out;
}

// Növbə sənədini yerində düzəldir. → { turk: [[id, sözlər]], qrup: sətir sayı, hk: qrup sayı, deyisdi }.
function yoxla(doc, D) {
  const rows = (Array.isArray(doc?.reels) ? doc.reels : []).filter(r => r && typeof r === "object" && r.id && r.handle);
  const turk = [];
  let deyisdi = false;
  // Hekayə izah silinməzdən əvvəl: türkcə izah da hekayəni tanıyır (Muş: «çektiren» yalnız izahda idi).
  const hk = hekayeler(rows);
  for (const r of rows) {
    const yeni = hk.get(r);
    if (yeni ? r.hk !== yeni : "hk" in r) { if (yeni) r.hk = yeni; else delete r.hk; deyisdi = true; }
  }
  for (const r of rows) {
    if (!IZAH_YENIDEN.has(String(r.id)) || r.cy) continue;
    if (typeof r.c === "string") { r.ctr = r.c; delete r.c; }
    r.cd = Math.min(IZAH_CD, (Number.isInteger(r.cd) ? r.cd : 0) + 1);
    r.cy = 1;
    deyisdi = true;
  }
  for (const r of rows) {
    if (typeof r.c !== "string") continue;
    const sozler = turkIzah(r.c, (Array.isArray(r.src) ? r.src : []).join("\n"), D);
    if (!sozler.length) continue;
    turk.push([r.id, sozler]);
    r.ctr = r.c;   // silinən türkcə izah: sayta getmir (oz_x.reels sahələri sadalayır), yalnız hekayəni tanımaq üçün
    delete r.c;
    r.cd = (Number.isInteger(r.cd) ? r.cd : 0) + 1;
    deyisdi = true;
  }
  return { turk, qrup: hk.size, hk: new Set(hk.values()).size, deyisdi };
}

function main(file = process.argv[2] || "oz_x.json") {
  const doc = JSON.parse(fs.readFileSync(file, "utf8"));
  if (doc?.v !== 1) throw new Error("növbə faylı tanınmadı");
  const r = yoxla(doc);
  // Format x_yazici.py ilə eynidir (indent 2, ASCII-yə çevrilmir, sonda sətir sonu).
  if (r.deyisdi) fs.writeFileSync(file, JSON.stringify(doc, null, 2) + "\n");
  console.log(`videolent: türkcə izah silindi ${r.turk.length}; eyni hekayə — ${r.hk} qrupda ${r.qrup} video`);
  for (const [id, s] of r.turk) console.log(`  türkcə izah: ${id} — ${s.slice(0, 6).join(", ")}`);
}

module.exports = { turkIzah, kokler, hekayeler, yoxla, TURK_MIN, HEKAYE_SAAT, HEKAYE_BAL, IZAH_YENIDEN };
if (require.main === module) { try { main(); } catch (e) { console.error(`videolent-yoxla: ${String(e?.message || e).slice(0, 200)}`); process.exitCode = 1; } }
