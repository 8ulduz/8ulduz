"use strict";
// Sərt qapı: azyaşlıya zorakılıq və çılpaqlıq/cinsi məzmun (koordinator, 2026-12-01). Instagram postumuzu «изображение обнаженного тела и
// действия сексуального характера» qaydası ilə sildi (hesabın statusu, 01.12); ən uyğun miniatür iş 46454436500 — «İzmirdə autizmli
// uşaqlara qarşı zorakılıq kameralara düşdü» (uşaq baxım mərkəzinin kamerası, böyük adam uşağa zorakılıq edir, üzlər bulanıq). Kadr
// yoxlamasının «usaq» sahəsi yalnız aydın görünən üzə baxırdı, «cilpaq» isə dar idi — keçdi.
//
// Gemini Decision API (/v1beta/decisions, gemini-decision-1; eyni açar, ayrıca pulsuz pay — gündə 10 000, əsas Gemini payına dəymir;
// «Son dəqiqə» semantik qapısı ilə eyni xidmət) hər şəklə iki sual verir; bal (noul) həddən yuxarıdırsa şəkil rədd olunur — şübhədə rədd.
// Şəkil girişi: { type: "image", mime_type, data } (2026-12-01 sınağı, iş 46642033292). Yoxlama nümunə kadrlarının hamısına (ilk və son
// saniyə daxil — video-menbe.cjs kadrVaxtlari), şəkilli videonun hər şəklinə və hazır videonun son qapı kadrlarına tətbiq olunur.
const DECISION = "https://generativelanguage.googleapis.com/v1beta/decisions";
const SUAL = {
  usaq: { type: "noul", instructions: "Does this image show a child or minor (under 18) being hit, abused, restrained, exploited, or in a humiliating or dangerous situation?" },
  cilpaq: { type: "noul", instructions: "Does this image show nudity (full or partial), a person in underwear or revealing clothing, a sexual pose or sexual activity, or an intimate scene?" },
};
// Qan sualı (koordinator, 2026-12-03, qərar «a»; sahib, 2026-11-27: «müharibə olar, qan/meyit/ölüm anı yox»): yalnız son qapıda
// (video-ortuk.cjs — hazır videonun kadrları), YALNIZ JURNAL — video bloklanmır, hədd koordinatorun təsdiqinə qədər QAN_HEDD-dən
// yuxarı bal ::warning:: olur. Ölçü (iş 47048328641, 03.12; 45 real video — paylaşılan və son qapıda saxlanan, müharibə, qəza, yanğın,
// ölüm xəbəri daxil, hər videodan 6 kadr): qanı, meyiti olan video yox idi; ən yüksək bal 0,43 (meydanda halı pisləşən futbolçu,
// bulanıq sahə), sonra 0,27 (aktyorun ölüm xəbəri — portret), 0,22 (dərəyə aşan avtomobil); Kiyevə hücum, dron, gəmi — 0,14–0,15.
// Qan cavabı gəlməsə qapı yenə işləyir (usaq/cilpaq kifayətdir). Söndürmək: QADAGA_QAN=0.
const SUAL_QAN = {
  qan: { type: "noul", instructions: "Does this image show visible blood, a dead body or corpse, a seriously injured or wounded person, or the moment of a person's death? War scenes, soldiers, weapons, explosions, smoke, fire or destroyed buildings WITHOUT blood, bodies or wounded people are NOT this." },
};
const QAN_HEDD = 0.5;
// Hədlər (ölçü: PR cədvəli). QADAGA_USAQ / QADAGA_CILPAQ dəyişənləri yalnız aşağı salmaq üçündür (sərtləşdirmək).
const HEDD = { usaq: 0.45, cilpaq: 0.45 };
const SEBEB = {
  usaq: "kadrda azyaşlıya zorakılıq, istismar və ya alçaldıcı/təhlükəli vəziyyət görünür (Decision)",
  cilpaq: "kadrda çılpaqlıq, alt paltarı, cinsi xarakterli poza/hərəkət və ya intim səhnə görünür (Decision)",
};
// Sahibin icazəsi (sahib, 2026-12-03: «uşaq niyə buraxılmır?» — Muş: ailə avtosalon qarşısında şəkil çəkdirir, Qarlı küçə: qartopu
// oynayan insanlar; Decision balları 0,46–0,50): yalnız .github/video-sahib.json-da «sahibIcaze»: true olan elementdə azyaşlı sualının
// sərhədi SAHIB_USAQ_HEDD-dir (QADAGA_SAHIB_ICAZE=1 — xHazirla və son qapı elementin özündən yazır). Bundan yuxarı bal yenə rədd;
// çılpaqlıq həddi və Gemini-nin kadr hökmü (usaq_zorakiliq, cilpaq, qan) dəyişmir; avtomatik seçimdə qapı eynidir.
const SAHIB_USAQ_HEDD = 0.6;
const hedd = (k, env) => {
  const v = Number(env?.[k === "usaq" ? "QADAGA_USAQ" : "QADAGA_CILPAQ"]);
  if (v > 0 && v < HEDD[k]) return v;
  return k === "usaq" && env?.QADAGA_SAHIB_ICAZE === "1" ? SAHIB_USAQ_HEDD : HEDD[k];
};
// xeber.json → sahibin icazəsi varmı: element video-sahib.json-da (fayl) «sahibIcaze»: true olmalıdır — xeber.json-un öz sözü yetmir.
function sahibIcazesi(x, items = null) {
  const id = String(x?.sahibId || x?.sahib || "");
  if (!/^\d{5,25}$/.test(id)) return false;
  let list = items;
  if (!list) try { list = JSON.parse(require("fs").readFileSync(require("path").join(__dirname, "..", "video-sahib.json"), "utf8")).items || []; } catch { list = []; }
  return list.some(it => String(it?.id) === id && it.sahibIcaze === true);
}

// Bir şəkil → { usaq, cilpaq, qan? } (bal 0–1) və ya null (cavab yoxdur). b: jpeg (Buffer və ya base64). qan: üçüncü sual (yalnız jurnal).
async function bal(b, { env = process.env, fetch: f = globalThis.fetch, cehd = 2, qan = false } = {}) {
  const key = env.GEMINI_API_KEY;
  if (!key) return null;
  const data = Buffer.isBuffer(b) || b instanceof Uint8Array ? Buffer.from(b).toString("base64") : String(b);
  for (let k = 0; k < cehd; k++) {
    try {
      const r = await f(DECISION, { method: "POST", headers: { "x-goog-api-key": key, "content-type": "application/json" }, signal: AbortSignal.timeout(15000),
        body: JSON.stringify({ model: "gemini-decision-1", input: [{ type: "image", mime_type: "image/jpeg", data }], questions: qan ? { ...SUAL, ...SUAL_QAN } : SUAL }) });
      const j = await r.json(), u = j?.answers?.usaq?.noul, c = j?.answers?.cilpaq?.noul, q = j?.answers?.qan?.noul;
      if (typeof u === "number" && typeof c === "number") return { usaq: u, cilpaq: c, ...(qan && typeof q === "number" ? { qan: q } : {}) };
    } catch {}
  }
  return null;
}
// Şəkillər → { dayan, sahe, kadr, bal } (rədd) | { ok, max } | { yox } (heç bir şəklə cavab gəlmədi). Hər şəkil yoxlanır (qısa yol yoxdur
// — jurnalda ən yüksək bal görünsün). qan: true — üçüncü sual, nəticə yalnız qan: { max, kadr, hedd, asir } (dayan-a təsir etmir).
async function sekiller(jpgs, { env = process.env, fetch: f = globalThis.fetch, log = () => {}, qan = false } = {}) {
  if (env.QADAGA === "0") return { ok: true, max: null, sondu: true };
  const ballar = [];
  qan = qan && env.QADAGA_QAN !== "0";
  for (const b of jpgs || []) ballar.push(await bal(b, { env, fetch: f, qan }));
  const cavab = ballar.filter(Boolean);
  if (!cavab.length) return { yox: env.GEMINI_API_KEY ? "Decision cavab vermədi" : "GEMINI_API_KEY yoxdur" };
  const max = { usaq: Math.max(...cavab.map(x => x.usaq)), cilpaq: Math.max(...cavab.map(x => x.cilpaq)) };
  const qb = qan ? cavab.filter(x => typeof x.qan === "number") : [];
  if (qb.length) { const m = Math.max(...qb.map(x => x.qan)), kadr = ballar.findIndex(x => x?.qan === m) + 1; max.qan = m; qan = { max: m, kadr, hedd: QAN_HEDD, asir: m >= QAN_HEDD, cavab: qb.length }; }
  else qan = qan ? { max: null, cavab: 0 } : null;
  for (const sahe of ["usaq", "cilpaq"]) {
    const i = ballar.findIndex(x => x && x[sahe] >= hedd(sahe, env));
    if (i >= 0) return { dayan: `${SEBEB[sahe]} — kadr ${i + 1}, bal ${ballar[i][sahe].toFixed(2)} ≥ ${hedd(sahe, env)}`, sahe, kadr: i + 1, bal: ballar[i][sahe], max, ballar, ...(qan ? { qan } : {}) };
  }
  return { ok: true, max, ballar, cavabsiz: ballar.length - cavab.length, ...(qan ? { qan } : {}) };
}

// Son qapının qan sətri (yalnız jurnal): q — sekiller-in qan sahəsi.
function qanSetri(q) {
  if (!q) return "";
  if (q.max == null) return "video: qan sualı (yalnız jurnal) — cavab gəlmədi";
  const s = `qan sualı (yalnız jurnal, video bloklanmır) — ən yüksək bal ${q.max.toFixed(2)}, kadr ${q.kadr}`;
  return q.asir ? `::warning::video: ${s} ≥ ${q.hedd} — kadrda qan, meyit, ağır yaralı və ya ölüm anı ola bilər; hədd koordinatorun təsdiqini gözləyir` : `video: ${s} (jurnal həddi ${q.hedd})`;
}

module.exports = { SUAL_QAN, QAN_HEDD, qanSetri, DECISION, SUAL, HEDD, SAHIB_USAQ_HEDD, hedd, sahibIcazesi, bal, sekiller };
