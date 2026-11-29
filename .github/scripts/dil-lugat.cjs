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
"use strict";
const fs = require("fs"), path = require("path");
const D = require("./dil-yoxla.cjs");

const KORPUS_MIN = 3, KORPUS_SAYT = 3, TR_MIN = 3, TR_SAYT = 2;
const AZ_SOZ = /^[abcçdeəfgğhxıijkqlmnoöprsştuüvyz]+(?:[-'][abcçdeəfgğhxıijkqlmnoöprsştuüvyz]+)*$/;
const TR_SOZ = /^[abcçdefgğhıijklmnoöprsştuüvyzâîû]+$/;

// Arxiv sətirlərindən söz sayğacı: dil → Map(söz → { n, s: saytlar, orta: cümlə ortasında, boyuk: ortada böyük hərflə }).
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
            if (!e) o.soz.set(lw, e = { n: 0, s: new Set(), orta: 0, boyuk: 0 });
            e.n++; e.s.add(a.source || "");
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
    const t = tr.soz.get(w);
    if (t && t.n >= TR_MIN && !addir(e) && mln(t, tr) > 2 * mln(e, az)) continue;      // türkcə sitat
    korpus.push(w);
  }
  const bilinen = new Set(korpus);
  const trList = [];
  for (const [w, e] of tr.soz) {
    if (e.n < TR_MIN || e.s.size < TR_SAYT || w.length < 3 || !TR_SOZ.test(w) || (e.orta >= 2 && e.boyuk / e.orta >= 0.5)) continue;
    if (bilinen.has(w) || D.duzelir(L, w, "ad")) continue;
    const a = az.soz.get(w);
    if (a && mln(a, az) * 10 > mln(e, tr)) continue;                                   // Azərbaycan lentində də işlənir
    trList.push(w);
  }
  return { korpus: korpus.sort(), tr: trList.sort(), olcu: { az: { xeber: az.xeber, soz: az.cemi, ferqli: az.soz.size }, tr: { xeber: tr.xeber, soz: tr.cemi, ferqli: tr.soz.size } } };
}

// Yalnız kök lüğəti: korpus və tr boş (siyahılar ondan asılı olmasın).
function kokLugati(kod = "az") {
  const L = D.lugat(kod);
  return { ...L, korpus: new Set(), tr: new Set(), yad: { ad: new Map(), fel: new Map() } };
}

const BASLIQ = {
  korpus: "# Azərbaycan saytlarının xəbər arxivində işlənən, kök lüğətində (az.dic) olmayan sözlər: adlar, yeni alınma sözlər.\n# dil-lugat.cjs qurur (ən azı 3 dəfə, 3 fərqli saytda). Səhv söz görsəniz silin və cixar.txt-yə yazın.\n",
  tr: "# Türk saytlarının xəbərlərində işlənən, Azərbaycan lüğətində olmayan sözlər (dil-lugat.cjs). Mətndə qalsa «türkcə söz» sayılır.\n# Azərbaycan sözü buraya düşübsə silin və elave.txt-yə yazın. Qarşılığı olan sözlər turk.txt-dədir.\n",
};

function main(argv = process.argv.slice(2)) {
  const [mode, dir, out] = argv;
  if (!["qur", "elave"].includes(mode) || !dir || !out) { console.error("İşlədilmə: dil-lugat.cjs qur|elave <arxiv qovluğu> <çıxış qovluğu>"); return 2; }
  const r = qur(say(dir), kokLugati());
  fs.mkdirSync(out, { recursive: true });
  console.log(`dil-lüğət: az ${r.olcu.az.xeber} xəbər, ${r.olcu.az.soz} söz; tr ${r.olcu.tr.xeber} xəbər, ${r.olcu.tr.soz} söz`);
  if (mode === "qur") {
    fs.writeFileSync(path.join(out, "korpus.txt"), BASLIQ.korpus + r.korpus.join("\n") + "\n");
    fs.writeFileSync(path.join(out, "tr.txt"), BASLIQ.tr + r.tr.join("\n") + "\n");
    console.log(`dil-lüğət: korpus.txt ${r.korpus.length} söz, tr.txt ${r.tr.length} söz`);
    return 0;
  }
  const L = D.lugat("az");
  const yeniK = r.korpus.filter(w => !L.korpus.has(w) && !L.turk.has(w) && !L.tr.has(w)), yeniT = r.tr.filter(w => !L.tr.has(w) && !D.taniyir(L, w));
  fs.writeFileSync(path.join(out, "korpus-elave.txt"), `# Həftəlik əlavə (dil-lugat.cjs elave), ${new Date().toISOString().slice(0, 10)}\n` + yeniK.join("\n") + "\n");
  fs.writeFileSync(path.join(out, "tr-elave.txt"), `# Həftəlik əlavə (dil-lugat.cjs elave), ${new Date().toISOString().slice(0, 10)}\n` + yeniT.join("\n") + "\n");
  console.log(`dil-lüğət: korpus-elave.txt ${yeniK.length} söz, tr-elave.txt ${yeniT.length} söz`);
  return 0;
}

if (require.main === module) process.exitCode = main();

module.exports = { say, qur, kokLugati, main, KORPUS_MIN, KORPUS_SAYT };
