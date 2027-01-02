"use strict";
// Göndərişdə olan faylın ayrıca, dəyişməyən nüsxəsi var. Bitəndə qovluq boşaldılır.
// Bir hesabda yalnız bir yazı gedir. Digər hesabın və növbəti montajın işi onu gözləmir.
const fs = require("node:fs"), path = require("node:path");
const siralar = new Map(), isler = new Set();
// Başlamış sorğunu kəsmək dublikat yarada bilər. Növbəti boş yerə
// əvvəl sahibin, sonra redaksiyanın ən köhnə gözləyən işi keçir.
function hesab(ad, x, fn) {
  let s = siralar.get(ad);
  if (!s) {
    s = { sahib:[], adi:[] };
    siralar.set(ad,s);
    queueMicrotask(async () => {
      while (s.sahib.length || s.adi.length) {
        const job = s.sahib.shift() || s.adi.shift();
        try {
          job.resolve(job.son && !job.davam && Date.now() >= job.son ? null : await job.fn());
        } catch (e) { job.reject(e); }
      }
      siralar.delete(ad);
    });
  }
  // Ümumi göndəriş vaxtı bitsə də hesabın sorğusu hələ qəbz ala bilər.
  return izle(new Promise((resolve, reject) => {
    const job = {fn,son:x.xeberSon,davam:!!x.davam,resolve,reject};
    if (x.sahib) { s.sahib.push(job); return; }
    // Eyni hesabın artıq başlamış sorğusuna toxunma. Gözləyən yerli
    // xəbərlərdən vaxtı əvvəl bitən qabağa keçir. Bərabər vaxtda sıra qalır.
    if (x.yerliXeber && !job.davam && Number.isFinite(job.son) &&
        ["facebook","instagram","instagram-hazirliq"].includes(ad)) {
      job.sonHedd=job.son;
      const i=s.adi.findIndex(q=>(q.sonHedd ?? Infinity)>job.sonHedd);
      if (i>=0) { s.adi.splice(i,0,job); return; }
    }
    s.adi.push(job);
  }));
}
function basla(file, fn, log) {
  const dir = fs.mkdtempSync(path.join(path.dirname(file),"post-"));
  const kopya = path.join(dir,"video.mp4");
  try { fs.copyFileSync(file,kopya); }
  catch (e) {
    try { fs.rmSync(dir,{recursive:true,force:true}); } catch { /* müvəqqəti qovluq */ }
    throw e;
  }
  const is = Promise.resolve().then(() => fn(kopya))
    .catch(() => log("v2 post: cavab tamamlanmadı, rezerv saxlanıldı"))
    .finally(() => {
      isler.delete(is);
      try { fs.unlinkSync(kopya); fs.rmdirSync(dir); } catch { /* iş qovluğu müvəqqətidir */ }
    });
  isler.add(is);
}
// Faylsız status sorğusu da işçi dəyişəndə son qəbzini yazıb bitsin.
function izle(is) {
  isler.add(is);
  // Gözləməyən çağırış da rədd edilmiş ikinci Promise yaratmasın.
  const sil = () => isler.delete(is);
  is.then(sil,sil);
  return is;
}
// Hər dövrədə eyni növbənin ikinci oxunuşunu açma. Ayrı işlər
// bir-birini gözləmir, amma demon çıxanda hamısı bitir().
const aktiv = new WeakMap();
function fon(state, ad, fn, log) {
  let s = aktiv.get(state);
  if (!s) { s = new Set(); aktiv.set(state,s); }
  if (s.has(ad)) return;
  s.add(ad);
  const is = Promise.resolve().then(fn)
    .catch(()=>log("v2 "+ad+": əməliyyat tamamlanmadı, növbəti dövrədə yoxlanacaq"))
    .finally(()=>s.delete(ad));
  void izle(is);
}
function yarimciq() { return isler.size > 0; }
async function bitir() {
  // Son göndəriş bitərkən müvəqqəti faylın silinməsi də başlaya bilər.
  while (isler.size) await Promise.allSettled([...isler]);
}
module.exports = { hesab, basla, bitir, izle, fon, yarimciq };
