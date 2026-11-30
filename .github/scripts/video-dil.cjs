// Video sisteminin dil profili (sahib, 2026-11-26: yol xəritəsinin 2-ci addımı — «video sistemini dildən asılı olmayan et: dil,
// mənbələr və səs ayar kimi verilsin»). Videoda, səsdə, ssenaridə və paylaşım mətnlərində dilə bağlı hər şey bir fayldadır:
// .github/video-dil/<kod>.json. Yeni dil = yeni fayl (az.json ilə eyni açarlar; tests/video-dil.test.cjs yoxlayır), kod dəyişmir.
//
//   dil()        işin dili: VIDEO_DIL (boş — az). Video modulları (video-xeber, video-ssenari, video-maraqli, sosial-video) bunu işlədir.
//   dil("ru")    adla; yükləyicilər (youtube.cjs, tiktok.cjs) videonun dilini video.json-un «lang» sahəsindən götürür.
//   dilVarmi(k)  belə profil var? (yoxdursa yükləyici az profili ilə işləyir — başqa iş axınlarının videoları, icmal və s.)
//   fmt(şablon, { ad: dəyər })  «{ad}» yerinə dəyər; tanınmayan «{…}» olduğu kimi qalır.
// Profil sabitdir: oxunandan sonra dəyişmir (Object.freeze). Nizami ifadələr (herf, yad_herf, nisbi_gun, protokol, bagliyicilar, zeif, guclu, cixar)
// bir dəfə qurulur: D.re. istiqamet(mətn) — güclü istiqamət (video seçimi), cixarilir(mətn) — heyvan, təbiət, kosmos (insan hadisəsi olmadan).
// Python tərəfi (video_ses.py, video_dinle.py) eyni faylları oxuyur. Qovluq: VIDEO_DIL_QOVLUQ (testlər üçün), yoxsa .github/video-dil.
"use strict";
const fs = require("fs"), path = require("path");

const QOVLUQ = path.join(__dirname, "..", "video-dil");
const KOD = /^[a-z]{2,3}$/;
const cache = new Map();
const qovluq = () => process.env.VIDEO_DIL_QOVLUQ || QOVLUQ;
const freeze = o => { if (o && typeof o === "object") { Object.values(o).forEach(freeze); Object.freeze(o); } return o; };

function oxu(kod, dir) {
  const d = JSON.parse(fs.readFileSync(path.join(dir, `${kod}.json`), "utf8"));
  if (d.kod !== kod) throw new Error(`video-dil: ${kod}.json-da kod «${d.kod}»-dur`);
  const re = {
    herf: new RegExp(d.herf, "u"),
    yadHerf: d.ssenari.yad_herf ? new RegExp(d.ssenari.yad_herf, "u") : null,
    nisbiGun: new RegExp(d.ssenari.nisbi_gun, "iu"),
    protokol: new RegExp(d.ssenari.protokol, "iu"),
    bagliyici: new RegExp(`^(${d.video.bagliyicilar.join("|")})$`, "u"),
    // Video seçimində zəif mövzu (lent.ceki.zeif, sosial-video.cjs cekisi): başlıqda olanda xəbərin çəkisi azalır.
    zeif: d.lent?.ceki?.zeif ? new RegExp(d.lent.ceki.zeif, "iu") : null,
    // Yayım kadrı (film, serial, klip, treyler): mənbə videosu götürülmür (lent.yayim, video-menbe.cjs). Liqaların oyun kadrı götürülür (2026-11-26).
    yayim: d.lent?.yayim ? new RegExp(d.lent.yayim, "iu") : null,
    // Xidmət xəbəri (lent.xidmet; sahib, 2026-11-29, «Qalsın»): hava proqnozu/xəbərdarlığı, tıxac, valyuta — real kadr qaydası aid deyil.
    xidmet: d.lent?.xidmet ? new RegExp(d.lent.xidmet, "iu") : null,
    // Sahib, 2026-11-30: «Valyuta lazımsızdır, tıxac real vaxtda dəyərlidir. Hava gündə 1 dəfə sabahın havası» — xidmət xəbərinin üç növü.
    xidmetTixac: d.lent?.xidmet_tixac ? new RegExp(d.lent.xidmet_tixac, "iu") : null,
    xidmetValyuta: d.lent?.xidmet_valyuta ? new RegExp(d.lent.xidmet_valyuta, "iu") : null,
    xidmetHava: d.lent?.xidmet_hava ? new RegExp(d.lent.xidmet_hava, "iu") : null,
    // Güclü istiqamətlər (lent.ceki.guclu; sahib, 2026-11-26, «hamısına bəli»): Instagram təhlilinin 15 yerli istiqaməti — ad, söz, əmsal;
    // x — X və dünya videosunda əmsal (xarici futbol, avto yarış, qəzalar, ekstremal hadisələr orada önə keçir). istiqamet() işlədir.
    guclu: (d.lent?.ceki?.guclu || []).map(g => ({ ad: String(g.ad), re: new RegExp(g.soz, "iu"), emsal: Number(g.emsal) || 1, x: Number(g.x) || 0 })),
    // Heyvan, təbiət, kosmos (x.cixar; sahib, 2026-11-26: «nə heyvan nə təbiət nə kosmos»): heyvan yalnız insan hadisəsinin içində ola bilər —
    // mətndə güclü istiqamət yoxdursa X və dünya videosu götürülmür, xəbər videosu zəif sayılır.
    cixar: d.x?.cixar ? new RegExp(d.x.cixar, "iu") : null,
  };
  return freeze({ ...d, re });
}

function dil(kod = process.env.VIDEO_DIL || "az") {
  kod = String(kod || "az").trim().toLowerCase();
  if (!KOD.test(kod)) throw new Error(`video-dil: yanlış dil kodu «${kod}»`);
  const dir = qovluq(), key = `${dir}\n${kod}`;
  if (!cache.has(key)) cache.set(key, oxu(kod, dir));
  return cache.get(key);
}
const dilVarmi = kod => KOD.test(String(kod || "")) && fs.existsSync(path.join(qovluq(), `${kod}.json`));
// Videonun öz dili (video.json «lang»); profili yoxdursa az.
const videonunDili = m => dil(dilVarmi(m?.lang) ? m.lang : "az");
// Mətnə uyğun gələn güclü istiqamət: ən böyük əmsallı { ad, emsal } və ya null. x: X və dünya videosu (istiqamətin «x» əmsalı varsa o).
function istiqamet(metn, D = dil(), { x = false } = {}) {
  let best = null;
  for (const g of D.re.guclu || []) {
    if (!g.re.test(String(metn || ""))) continue;
    const emsal = (x && g.x) || g.emsal;
    if (!best || emsal > best.emsal) best = { ad: g.ad, emsal };
  }
  return best;
}
// Heyvan, təbiət, kosmos mövzusudur və insan hadisəsi (güclü istiqamət) yoxdur.
const cixarilir = (metn, D = dil()) => !!D.re.cixar?.test(String(metn || "")) && !istiqamet(metn, D);
const fmt = (s, v = {}) => String(s).replace(/\{(\w+)\}/g, (m, k) => (Object.prototype.hasOwnProperty.call(v, k) ? String(v[k]) : m));
const kodlar = () => { try { return fs.readdirSync(qovluq()).filter(f => /^[a-z]{2,3}\.json$/.test(f)).map(f => f.slice(0, -5)).sort(); } catch { return []; } };

module.exports = { dil, dilVarmi, videonunDili, fmt, kodlar, istiqamet, cixarilir, QOVLUQ };
