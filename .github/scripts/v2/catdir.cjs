"use strict";
// Göndərişdə olan faylın ayrıca, dəyişməyən nüsxəsi var. Bitəndə qovluq boşaldılır.
// Bir hesabda yalnız bir yazı gedir. Digər hesabın və növbəti montajın işi onu gözləmir.
const fs = require("node:fs"), path = require("node:path");
const siralar = new Map(), isler = new Set();
function hesab(ad, x, fn) {
  const is = (siralar.get(ad) || Promise.resolve()).catch(() => {}).then(() => {
    if (x.xeberSon && Date.now() >= x.xeberSon) return null;
    return fn();
  });
  siralar.set(ad,is);
  const sil = () => { if (siralar.get(ad) === is) siralar.delete(ad); };
  is.then(sil,sil);
  return is;
}
function basla(file, fn, log) {
  const dir = fs.mkdtempSync(path.join(path.dirname(file),"post-"));
  const kopya = path.join(dir,"video.mp4");
  fs.copyFileSync(file,kopya);
  const is = Promise.resolve().then(() => fn(kopya))
    .catch(() => log("v2 post: cavab tamamlanmadı, rezerv saxlanıldı"))
    .finally(() => {
      isler.delete(is);
      try { fs.unlinkSync(kopya); fs.rmdirSync(dir); } catch { /* iş qovluğu müvəqqətidir */ }
    });
  isler.add(is);
}
async function bitir() { await Promise.allSettled([...isler]); }
module.exports = { hesab, basla, bitir };
