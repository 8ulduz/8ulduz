#!/usr/bin/env node
// Dil qapısının lüğətləri xəbər arxivindən (sahib, 2026-11-29: «Düzgün yazan və oxuyan birdəfəlik həll tap»; dil-yoxla.cjs).
//
// Mənbə: «arxiv» budağı (arxiv.cjs — saytın öz lentinin sətirləri, saata görə fayl; başlıq və xülasə, dil sahəsi ilə).
//   korpus.txt  Azərbaycan saytlarının xəbərlərində ən azı KORPUS_MIN dəfə, ən azı KORPUS_SAYT fərqli saytda işlənən, kök lüğətindən
//               (az.dic) şəkilçilərlə düzəlməyən söz: adlar (Tramp, Çatalca), yeni alınma sözlər. Türk xəbərlərində daha çox
//               işlənən adi söz («için», «olarak» — Azərbaycan lentinə sitatla düşür) götürülmür.
//   tr.txt      türk saytlarının xəbərlərində işlənən, Azərbaycan lüğətində olmayan adi söz (kiçik hərflə yazılan): «taşkın»,
//               «çamura», «kullandığını». Tərcümədə belə söz qalırsa «türkcə söz» sinfi ilə tutulur.
// Repodakı fayllar baxılmış bazadır. Həftəlik iş (dil-hesabat.yml) yeni sözləri tarixçəsiz «dil-lugat» budağına yazır
// (korpus-elave.txt, tr-elave.txt); video işi onları baza ilə birləşdirir. Kod dəyişmir: yeni söz = bir sətir.
//
//   node dil-lugat.cjs qur <arxiv qovluğu> <çıxış qovluğu>      — korpus.txt və tr.txt (baza; PR ilə repoya)
//   node dil-lugat.cjs elave <arxiv qovluğu> <çıxış qovluğu>    — yalnız bazada olmayanlar: korpus-elave.txt, tr-elave.txt
//   node dil-lugat.cjs hesabat <jurnal qovluğu> [çıxış.md]      — həftəlik hesabat: video işlərinin jurnalından (dil-hesabat.yml)
"use strict";
const fs = require("fs"), path = require("path");
const D = require("./dil-yoxla.cjs");

const KORPUS_MIN = 3, KORPUS_SAYT = 3, TR_MIN = 3, TR_SAYT = 2, TEZLIK_MIN = 30;
const AZ_SOZ = /^[abcçdeəfgğhxıijkqlmnoöprsştuüvyz]+(?:[-'][abcçdeəfgğhxıijkqlmnoöprsştuüvyz]+)*$/;
const TR_SOZ = /^[abcçdefgğhıijklmnoöprsştuüvyzâîû]+$/;

// Arxiv sətirlərindən söz sayğacı: dil → Map(söz → { n, s: saytlar, orta: cümlə ortasında, boyuk: ortada böyük hərflə, qis: bütöv böyük hərflə }).
function say(dir, diller = ["az", "tr"]) {
  const out = Object.fromEntries(diller.map(d => [d, { soz: new Map(), xeber: 0, cemi: 0 }]));
  const gorulen = new Set();
  const fayllar = fs.existsSync(path.join(dir, "saat")) ? fs.readdirSync(path.join(dir, "saat")).map(f => path.join(dir, "saat", f)) : fs.readdirSync(dir).map(f => path.join(dir, f));
  for (const f of fayllar.filter(f => f.endsWith(".json"))) {
    let j; try { j = JSON.parse(fs.readFileSync(f, "utf8")); } catch { continue; }
    for (const a of Array.isArray(j) ? j : j.articles || []) {
      const o = out[a?.lang || "az"];
      if (!o || !a.title || gorulen.has(a.id || a.title)) continue;
      gorulen.add(a.id || a.title);
      o.xeber++;
      for (const metn of [a.title, a.summary || ""]) {
        for (const cumle of String(metn).replace(/[’ʼ`]/g, "'").split(/(?<=[.!?…:])\s+/)) {
          let i = 0;
          for (const m of cumle.matchAll(/[\p{L}][\p{L}'-]*/gu)) {
            const w = m[0].replace(/[-']+$/, ""), lw = D.lowerAz(w);
            o.cemi++;
            let e = o.soz.get(lw);
            if (!e) o.soz.set(lw, e = { n: 0, s: new Set(), orta: 0, boyuk: 0, qis: 0 });
            e.n++; e.s.add(a.source || "");
            if (w.length > 1 && w === w.toUpperCase() && w !== w.toLowerCase()) e.qis++;   // bütöv böyük hərflə: qısaltma və ya vurğu
            if (i++ > 0) { e.orta++; if (/^\p{Lu}/u.test(w)) e.boyuk++; }
          }
        }
      }
    }
  }
  return out;
}

// Lüğət siyahıları: { korpus: [söz], tr: [söz], olcu }. L — yalnız kök lüğəti ilə (korpus və tr boş) dil-yoxla lüğəti.
function qur(sayi, L) {
  const az = sayi.az, tr = sayi.tr;
  const mln = (e, o) => (e ? e.n * 1e6 / Math.max(1, o.cemi) : 0);
  const addir = e => e.orta >= 2 && e.boyuk / e.orta >= 0.6;                           // cümlə ortasında böyük hərflə — ad
  const korpus = [];
  for (const [w, e] of az.soz) {
    if (e.n < KORPUS_MIN || e.s.size < KORPUS_SAYT || w.length < 2 || !AZ_SOZ.test(w) || L.turk.has(w) || D.duzelir(L, w, "ad")) continue;
    if (e.qis * 2 >= e.n) continue;                                                     // qısaltma (DTX, CGT): oxunuş lüğətinin işidir, söz deyil
    // «Istanbul» (böyük İ nöqtəsiz yazılıb) kiçik hərfdə «ıstanbul» olur: «i» ilə forması daha çox işlənirsə bu, yazı səhvidir.
    if (w[0] === "ı" && (az.soz.get("i" + w.slice(1))?.n || 0) >= e.n) continue;
    const t = tr.soz.get(w);
    if (t && t.n >= TR_MIN && !addir(e) && mln(t, tr) > 2 * mln(e, az)) continue;      // türkcə sitat
    korpus.push([w, e.n]);
  }
  // tezlik: kök lüğətindən düzələn formaların arxivdəki sayı («stadiondan»). «Bir hərf fərqli söz» təklifi (dil-yoxla oxsar) yalnız
  // arxivdə tez-tez keçən formaya görə verilir: lüğətdən düzələn, amma heç işlənməyən forma («sandal», «projektoru») təklif olunmur.
  const tezlik = [];
  for (const [w, e] of az.soz) {
    if (e.n < TEZLIK_MIN || e.s.size < KORPUS_SAYT || w.length < 6 || !AZ_SOZ.test(w) || L.turk.has(w) || !D.duzelir(L, w, "ad")) continue;
    tezlik.push([w, e.n]);
  }
  const bilinen = new Set(korpus.map(x => x[0]));
  const trList = [];
  for (const [w, e] of tr.soz) {
    if (e.n < TR_MIN || e.s.size < TR_SAYT || w.length < 3 || !TR_SOZ.test(w) || (e.orta >= 2 && e.boyuk / e.orta >= 0.5)) continue;
    if (bilinen.has(w) || D.duzelir(L, w, "ad")) continue;
    const a = az.soz.get(w);
    if (a && mln(a, az) * 10 > mln(e, tr)) continue;                                   // Azərbaycan lentində də işlənir
    trList.push(w);
  }
  return { korpus: korpus.sort((a, b) => a[0].localeCompare(b[0])), tezlik: tezlik.sort((a, b) => a[0].localeCompare(b[0])), tr: trList.sort(), olcu: { az: { xeber: az.xeber, soz: az.cemi, ferqli: az.soz.size }, tr: { xeber: tr.xeber, soz: tr.cemi, ferqli: tr.soz.size } } };
}

// Yalnız kök lüğəti: korpus və tr boş (siyahılar ondan asılı olmasın).
function kokLugati(kod = "az") {
  const L = D.lugat(kod);
  return { ...L, korpus: new Set(), tr: new Set(), yad: { ad: new Map(), fel: new Map() } };
}

const BASLIQ = {
  korpus: "# Azərbaycan saytlarının xəbər arxivində işlənən, kök lüğətində (az.dic) olmayan sözlər: adlar, yeni alınma sözlər.\n# dil-lugat.cjs qurur (ən azı 3 dəfə, 3 fərqli saytda): söz<TAB>arxivdə neçə dəfə keçib. Səhv söz görsəniz cixar.txt-yə yazın.\n",
  tezlik: "# Kök lüğətindən (az.dic) düzələn söz formalarının xəbər arxivindəki sayı (dil-lugat.cjs qurur; ən azı 30 dəfə, 3 fərqli saytda).\n# Qapı «yazı səhvi ola bilər (X)» təklifini yalnız buradakı və ya korpus.txt-dəki tez-tez keçən X üçün verir: söz<TAB>say.\n",
  tr: "# Türk saytlarının xəbərlərində işlənən, Azərbaycan lüğətində olmayan sözlər (dil-lugat.cjs). Mətndə qalsa «türkcə söz» sayılır.\n# Azərbaycan sözü buraya düşübsə silin və elave.txt-yə yazın. Qarşılığı olan sözlər turk.txt-dədir.\n",
};

// --- Həftəlik hesabat ---------------------------------------------------------------------------------------------------------
// Mənbə: sosial-video.yml işlərinin jurnalı (iş axını onları bir qovluğa yükləyir). Sətirlər (video-ssenari.cjs dilDovresi,
// dil-yoxla.cjs video, dil_oxu.py yoxla):
//   video: dil qapısı — şübhəli: «x» — sinif (təklif); …      mətn Gemini-yə qayıtmazdan əvvəl nə tapılıb
//   video: dil düzəlişi N — keçdi | yenə keçmir (…) | mətn dəyişmədi
//   video: dil düzəlişi N — ad qorundu: «Enso» → «Enzo»; …    düzəlişin sübutsuz dəyişdiyi söz geri qaytarılıb (adQoru)
//   video: dil düzəlişi N — rədd edildi: … yeni ad («X», …)   düzəliş mətndə və mənbədə olmayan ad uydurub
//   video: say düzəlişi — başlıq: «illər ötür» → «5 il ötür» (…)  say qapısı bilinən sayı yerinə yazıb (dil-yoxla.cjs DS.doldur)
//   video: qısa başlıq atıldı — «…»: səbəb                    qısa başlıq saysızdır və ya başlıqla uyğun gəlmir (montaj tam başlığı yazır)
//   dil qapısı: qısa başlıq — «…»                             son qapı: hazır videonun qısa başlığı
//   video: dil qapısı — keçdi (düzəlişlə), N söz; qeyd: …     seçimdə keçən mətn
//   video: dil qapısı — saxlandı: …                           seçimdə rədd olunan namizəd (başqa xəbər götürülür)
//   dil qapısı: keçdi — N söz; qeyd: …                        son qapı: hazır video
//   ::error::Dil qapısı: video getmir — …                     son qapıda saxlanan video
//   oxunuş qapısı: dinləmə: model, N cümlə, M söz, itən K; …  geri dinləmə
//   Oxunuş qapısı: səsdə «x» eşidilmir …                      səsdə itən söz
const SOZ = /«([^»]+)» — ([^;(]+?)(?: \(([^)]*)\))?(?=;|$)/g;
function jurnalOxu(metn, r = bosHesabat()) {
  const sozler = (s, hara) => { for (const m of String(s).matchAll(SOZ)) { const k = `${m[2].trim()}\t${m[1]}`; hara.set(k, (hara.get(k) || 0) + 1); } };
  for (const line of String(metn).split(/\r?\n/)) {
    let m;
    if ((m = line.match(/video: dil qapısı — şübhəli: (.*)$/))) { r.subheli++; sozler(m[1], r.sozler); }
    else if ((m = line.match(/video: dil düzəlişi \d+ — (keçdi|yenə keçmir|mətn dəyişmədi)/))) r.duzelis[m[1]] = (r.duzelis[m[1]] || 0) + 1;
    else if ((m = line.match(/video: dil düzəlişi \d+ — ad qorundu: (.*)$/))) { for (const x of m[1].matchAll(/«([^»]+)» → «([^»]+)»/g)) { const k = `${x[1]} → ${x[2]}`; r.adQorundu.set(k, (r.adQorundu.get(k) || 0) + 1); } }
    else if ((m = line.match(/video: dil düzəlişi \d+ — rədd edildi: (.*)$/))) { r.duzelis["rədd edildi"] = (r.duzelis["rədd edildi"] || 0) + 1; for (const x of m[1].matchAll(/«([^»]+)»/g)) r.uydurma.set(x[1], (r.uydurma.get(x[1]) || 0) + 1); }
    else if ((m = line.match(/video: say düzəlişi — ([^:]+): «([^»]+)» → «([^»]+)»/))) { const k = `${m[2]} → ${m[3]} (${m[1]})`; r.sayDuzelis.set(k, (r.sayDuzelis.get(k) || 0) + 1); }
    else if ((m = line.match(/video: qısa başlıq atıldı — (.*)$/))) r.qisaAtildi.set(m[1], (r.qisaAtildi.get(m[1]) || 0) + 1);
    else if (/(?:^|\s)dil qapısı: qısa başlıq — «/.test(line)) r.qisa++;
    else if (/video: dil düzəlişi alınmadı/.test(line)) r.duzelis["alınmadı"] = (r.duzelis["alınmadı"] || 0) + 1;
    else if ((m = line.match(/video: dil qapısı — keçdi( \(düzəlişlə\))?, (\d+) söz(?:; qeyd: (.*))?$/))) { r.secimKecdi++; if (m[1]) r.secimDuzeldi++; r.soz += Number(m[2]); if (m[3]) sozler(m[3], r.qeyd); }
    else if ((m = line.match(/video: dil qapısı — saxlandı: (.*)$/))) { r.secimSaxlandi++; sozler(m[1], r.saxlanan); }
    else if ((m = line.match(/(?:^|\s)dil qapısı: keçdi — (\d+) söz(?:; qeyd: (.*))?$/))) { r.video++; if (m[2]) sozler(m[2], r.qeyd); }
    else if ((m = line.match(/Dil qapısı: video getmir — (.*)$/))) { r.video++; r.videoSaxlandi++; sozler(m[1], r.saxlanan); }
    else if (/Dil qapısı: yoxlama alınmadı/.test(line)) { r.video++; r.videoSaxlandi++; r.aletXetasi++; }
    else if ((m = line.match(/oxunuş qapısı: dinləmə: ([^,]+), (\d+) cümlə, (\d+) söz, itən (\d+); model ([\d.]+) s, dinləmə ([\d.]+) s/))) {
      r.dinlenen++; r.dinleCumle += Number(m[2]); r.dinleSoz += Number(m[3]); if (Number(m[4])) r.dinleIten++; r.dinleS.push(Number(m[5]) + Number(m[6])); r.model = m[1];
    } else if ((m = line.match(/Oxunuş qapısı: səsdə «([^»]+)» eşidilmir/))) r.iten.set(m[1], (r.iten.get(m[1]) || 0) + 1);
    else if (/oxunuş qapısı: səs başqa yazılışla yenidən hazırlanır/.test(line)) r.tekrar++;
    else if (/oxunuş qapısı: səs dinlənmədi/.test(line)) r.dinlenmedi++;
    else if ((m = line.match(/oxunuş qapısı: dinləmə hesabatı ([\d.]+) s gözlənildi/))) r.gozleme.push(Number(m[1]));
  }
  return r;
}
function bosHesabat() {
  return { subheli: 0, duzelis: {}, secimKecdi: 0, secimDuzeldi: 0, secimSaxlandi: 0, soz: 0, video: 0, videoSaxlandi: 0, aletXetasi: 0, dinlenen: 0, dinleCumle: 0,
    dinleSoz: 0, dinleIten: 0, dinleS: [], gozleme: [], tekrar: 0, dinlenmedi: 0, model: "", sozler: new Map(), qeyd: new Map(), saxlanan: new Map(), iten: new Map(), adQorundu: new Map(), uydurma: new Map(), sayDuzelis: new Map(), qisaAtildi: new Map(), qisa: 0 };
}
function hesabatMetni(r, { gun = 7, isler = 0 } = {}) {
  const orta = a => (a.length ? (a.reduce((x, y) => x + y, 0) / a.length).toFixed(1) : "—");
  const cedvel = (m, n = 40) => [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, n).map(([k, v]) => { const [sinif, soz] = k.split("\t"); return `| ${soz} | ${sinif} | ${v} |`; });
  const out = [`### Dil qapısı: son ${gun} gün`, "",
    `Jurnalı oxunan iş: ${isler}. Yoxlanan mətn (seçimdə keçən): **${r.secimKecdi}**, ${r.soz} söz. Hazır video (son qapı): **${r.video}**.`, "",
    "| Göstərici | Say |", "|---|---:|",
    `| Şübhəli söz tapılıb, mətn Gemini-yə qaytarılıb | ${r.subheli} |`,
    `| Düzəlişdən sonra keçib | ${r.secimDuzeldi} (cəhdlər: ${Object.entries(r.duzelis).map(([k, v]) => `${k} ${v}`).join(", ") || "—"}) |`,
    `| Seçimdə saxlanan namizəd (başqa xəbər götürülüb) | ${r.secimSaxlandi} |`,
    `| Son qapıda saxlanan hazır video | ${r.videoSaxlandi}${r.aletXetasi ? ` (yoxlama alınmadı: ${r.aletXetasi})` : ""} |`,
    `| Səsi dinlənən video (${r.model || "Whisper"}) | ${r.dinlenen} (${r.dinleCumle} cümlə, ${r.dinleSoz} söz) |`,
    `| Səsdə söz itən video | ${r.dinleIten} (yenidən səsləndirmə: ${r.tekrar}) |`,
    `| Səsi dinlənməyən video (alət işləmədi) | ${r.dinlenmedi} |`,
    `| Dinləmə: model + dinləmə, orta (s) | ${orta(r.dinleS)} |`,
    `| Montajdan sonra hesabatı gözləmə, orta (s) | ${orta(r.gozleme)} |`, ""];
  if (r.saxlanan.size) out.push("#### Saxlanmanın səbəbi olan sözlər", "", "| Söz | Sinif | Say |", "|---|---|---:|", ...cedvel(r.saxlanan), "");
  if (r.sozler.size) out.push("#### Gemini-yə qaytarılan şübhəli sözlər", "", "| Söz | Sinif | Say |", "|---|---|---:|", ...cedvel(r.sozler), "");
  if (r.qeyd.size) out.push("#### Keçən mətnlərdə qalan sözlər (lüğətə namizəd)", "",
    "Düzgün Azərbaycan sözüdürsə `.github/dil/az/elave.txt`-yə, qısaltmadırsa `.github/ses-server/ses-lugat.json`-a, türkcədirsə `turk.txt`-yə bir sətir yazın.", "",
    "| Söz | Sinif | Say |", "|---|---|---:|", ...cedvel(r.qeyd, 60), "");
  if (r.adQorundu.size || r.uydurma.size) out.push("#### Düzəlişin dəyişmək istədiyi adlar və sözlər (geri qaytarılıb)", "",
    "Düzəliş (Gemini) bu sözləri sübutsuz dəyişmişdi; əvvəlki yazılış saxlanıb. «Yeni ad» — düzəlişin mətnə əlavə etdiyi, mənbədə olmayan ad (düzəliş rədd edilib).", "",
    "| Düzəlişin yazdığı → saxlanan | Say |", "|---|---:|", ...[...r.adQorundu.entries()].sort((a, b) => b[1] - a[1]).slice(0, 40).map(([k, v]) => `| ${k} | ${v} |`),
    ...[...r.uydurma.entries()].sort((a, b) => b[1] - a[1]).slice(0, 20).map(([k, v]) => `| yeni ad: ${k} | ${v} |`), "");
  if (r.sayDuzelis.size || r.qisaAtildi.size) out.push("#### Say qapısı: yerinə yazılan saylar və atılan qısa başlıqlar", "",
    `Say tələb edən ifadə («il ötür», «nəfər ölüb») rəqəmsiz qalmır: say mənbədən və ya tarixdən bilinəndə yazılır, bilinməyəndə mətn saxlanır (yuxarıdakı «say tələb edən ifadə rəqəmsizdir» sətirləri). Qısa başlıqlı hazır video: ${r.qisa}.`, "",
    "| Nə oldu | Say |", "|---|---:|", ...[...r.sayDuzelis.entries()].sort((a, b) => b[1] - a[1]).slice(0, 40).map(([k, v]) => `| yazıldı: ${k} | ${v} |`),
    ...[...r.qisaAtildi.entries()].sort((a, b) => b[1] - a[1]).slice(0, 40).map(([k, v]) => `| qısa başlıq atıldı: ${k.replace(/\|/g, "/")} | ${v} |`), "");
  if (r.iten.size) out.push("#### Səsdə eşidilməyən sözlər", "", "| Söz | Say |", "|---|---:|", ...[...r.iten.entries()].sort((a, b) => b[1] - a[1]).slice(0, 30).map(([k, v]) => `| ${k} | ${v} |`), "");
  return out.join("\n") + "\n";
}

function main(argv = process.argv.slice(2)) {
  const [mode, dir, out] = argv;
  if (mode === "hesabat" && dir) {
    const r = bosHesabat();
    const fayllar = fs.existsSync(dir) ? fs.readdirSync(dir).filter(f => /\.(log|txt)$/.test(f)) : [];
    for (const f of fayllar) jurnalOxu(fs.readFileSync(path.join(dir, f), "utf8"), r);
    const md = hesabatMetni(r, { gun: Number(process.env.HESABAT_GUN || 7), isler: fayllar.length });
    if (out) fs.writeFileSync(out, md);
    console.log(md);
    return 0;
  }
  if (!["qur", "elave"].includes(mode) || !dir || !out) { console.error("İşlədilmə: dil-lugat.cjs qur|elave <arxiv qovluğu> <çıxış qovluğu> | hesabat <jurnal qovluğu> [çıxış.md]"); return 2; }
  const r = qur(say(dir), kokLugati());
  fs.mkdirSync(out, { recursive: true });
  console.log(`dil-lüğət: az ${r.olcu.az.xeber} xəbər, ${r.olcu.az.soz} söz; tr ${r.olcu.tr.xeber} xəbər, ${r.olcu.tr.soz} söz`);
  if (mode === "qur") {
    fs.writeFileSync(path.join(out, "korpus.txt"), BASLIQ.korpus + r.korpus.map(x => x.join("\t")).join("\n") + "\n");
    fs.writeFileSync(path.join(out, "tr.txt"), BASLIQ.tr + r.tr.join("\n") + "\n");
    fs.writeFileSync(path.join(out, "tezlik.txt"), BASLIQ.tezlik + r.tezlik.map(x => x.join("\t")).join("\n") + "\n");
    console.log(`dil-lüğət: korpus.txt ${r.korpus.length} söz, tr.txt ${r.tr.length} söz, tezlik.txt ${r.tezlik.length} forma`);
    return 0;
  }
  const L = D.lugat("az");
  const yeniK = r.korpus.filter(([w]) => !L.korpus.has(w) && !L.turk.has(w) && !L.tr.has(w)).map(x => x.join("\t")), yeniT = r.tr.filter(w => !L.tr.has(w) && !D.taniyir(L, w));
  fs.writeFileSync(path.join(out, "korpus-elave.txt"), `# Həftəlik əlavə (dil-lugat.cjs elave), ${new Date().toISOString().slice(0, 10)}\n` + yeniK.join("\n") + "\n");
  fs.writeFileSync(path.join(out, "tr-elave.txt"), `# Həftəlik əlavə (dil-lugat.cjs elave), ${new Date().toISOString().slice(0, 10)}\n` + yeniT.join("\n") + "\n");
  console.log(`dil-lüğət: korpus-elave.txt ${yeniK.length} söz, tr-elave.txt ${yeniT.length} söz`);
  return 0;
}

if (require.main === module) process.exitCode = main();

module.exports = { say, qur, kokLugati, jurnalOxu, bosHesabat, hesabatMetni, main, KORPUS_MIN, KORPUS_SAYT, TEZLIK_MIN };
