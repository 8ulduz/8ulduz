// Videonun yazıları 2 dəfə böyük (sahib, 2026-12-06, Instagram ekran şəkli — Çekmeköy videosu, iş 47614860755): «altda gedən yazı çox
// kiçikdir. oxunmur. şriftləri 2 dəfə böyüt. nümunə göstər».
// Ölçü (həmin video): altyazı 42 px idi (CAPF); dünya videosunda qısa başlıq («qisa») yox idi — 79 simvolluq başlıq iri ölçüyə (96–112)
// sığmırdı və ehtiyat ölçüyə (64) enirdi. İndi: altyazı 84; dünya və X videosunun seçim sorğusu qısa başlığı da yazır (yeni sorğu yoxdur),
// o, dil və say qapısından keçəndə başlıq iri ölçüdədir. Blok altyazının artımı qədər (99 px) qalxır, tam en kadrı onun üstündə qalır.
// Bu testlər yumşaldılmır: ölçünü yalnız sahibin açıq qərarı dəyişə bilər.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const V = require("../.github/scripts/video-xeber.cjs");
const VD = require("../.github/scripts/video-dunya.cjs");
const VS = require("../.github/scripts/video-ssenari.cjs");
const D = require("../.github/scripts/video-dil.cjs").dil();
const fixture = require("./fixtures/video-xeber.json");

const CEK = "Çekmeköydə avtomobilin motosikleti vurduğu anlar kameraya düşərək qeydə alınıb";
const CEK_QISA = "Çekmeköydə avtomobil motosikleti vurdu";
const CEK_METN = "İstanbulun Çekmeköy rayonunda avtomobil ani manevr edərək motosikleti vurub. Hadisə anı təhlükəsizlik kamerası tərəfindən qeydə alınıb. "
  + "Zərbədən sonra motosiklet sürücüsü yola yıxılıb və bir neçə metr sürüklənib. Ətrafdakılar dərhal ona kömək edib, təcili yardım çağırılıb. "
  + "Sürücü xəstəxanaya aparılıb. Polis hadisə ilə bağlı araşdırma aparır və avtomobilin sürücüsünü dindirir.";
const CEK_MENBE = "Çekmeköy’de otomobilin motosiklete çarptığı kaza kamerada. İstanbul Çekmeköy’de bir otomobil ani manevra yaparak motosiklete çarptı. "
  + "Kaza anı güvenlik kamerasına yansıdı. Çarpmanın etkisiyle motosiklet sürücüsü yola savruldu ve birkaç metre sürüklendi. Çevredekiler hemen yardım etti, "
  + "ambulans çağrıldı. Sürücü hastaneye kaldırıldı. Polis olayla ilgili inceleme başlattı ve otomobil sürücüsünün ifadesini aldı.";

// Altyazı 84 (2026-12-06 səhər) eyni gün sahibin yeni qaydası ilə getdi: «altyazı ümumiyyətlə olmasın» — ekranda yalnız başlıq (2 sətir).
test("altyazı yoxdur: ekranda yalnız 2 sətirlik başlıq; blok təhlükəsiz zonada (xətt y 1620-də bitir), lentin 4:5 kəsiyində, kadrın ≤ 25%-i", () => {
  const p = V.prepare(fixture, { footage: true }), t = V.timeline(p, null), b = V.blok(p);
  assert.ok(t.chunks.length >= 4, "səs hissələri qalır");
  assert.ok(!V.ass(p, t).split("\n").some(l => l.startsWith("Style: Cap,") || l.startsWith("Dialogue: 4,")), "altyazı yoxdur");
  assert.ok(p.head.lines.length <= 2);
  assert.equal(b.lineY + V.LF.thick, V.PLATFORMA.zona.alt);
  assert.ok(b.lineY <= V.PLATFORMA.lent45.alt && b.lineY + V.LF.thick <= V.PLATFORMA.instagram.alt - 40, JSON.stringify(b));
  assert.ok((b.lineY + V.LF.thick - b.logoY) / 1920 <= 0.25, `blok ${Math.round((b.lineY + V.LF.thick - b.logoY) / 19.2)}%`);
});

test("tam en kadrı blokun üstündədir: blokun sərhədi tək ədəd olanda (1005) kadr blokun içinə 1 px də düşmür, overlay mənfi deyil", () => {
  for (const [w, h] of [[540, 540], [1080, 1080], [480, 600], [1920, 1080], [1280, 720]]) {
    for (const blokUst of [1005, 1004, 940, 1043]) {
      const m = V.tamEnXerite({ w, h, blokUst });
      // Hündür kadr (m.kh) kəsilir: görünən hissə 0–kh; enə sığan kadr bütöv -oy-dan başlayır.
      const ust = m.kh ? 0 : -m.oy, alt = m.kh ? m.kh : -m.oy + m.sy;
      assert.ok(ust >= 0 && alt <= blokUst && (!m.kh || (m.oy >= 0 && m.oy + m.kh <= m.sy && m.oy % 2 === 0)), `${w}×${h}, blok ${blokUst}: ${JSON.stringify(m)}`);
      assert.ok(m.sx % 2 === 0 && m.sy % 2 === 0, "cüt ölçü (yuv420)");
    }
  }
  // Üfüqi kadrın altı blokun sərhədinə dirənir (boşluq yoxdur; sahib, 2026-12-06): tək sərhəd (1005) cütə aşağı — 1004.
  const m = V.tamEnXerite({ w: 1920, h: 1080, blokUst: 1005 });
  assert.equal(-m.oy + m.sy, 1004);
});

// Nümunə işi 47625145566 (Məhəmmədi, mənbə 720×900, tam en): altyazı 84 olanda blok 99 px qalxdı və kadr 752×940 oldu — yazıdan əvvəlkindən
// (831×1039) kiçik. Sahib həm yazının, həm videonun böyük olmasını istəyir: hündür kadr keçidin yazısız zonasına (lineTop-a qədər) düşür.
// Sahib, 2026-12-06: «Tam en, artığı kəsilsin» — 4:5, 3:4 və 720×1088 (Stratolaunch) kiçildilmir: en 1080, artıq hündürlük kəsilir.
test("yazı böyüyəndə video kiçilmir: hündür kadr (4:5, 3:4, 720×1088) tam endə, kvadrat ≥ 1040; kadr yazının altına düşmür; üfüqi kadr yerindədir", () => {
  const p = V.prepare({ ...fixture, title: "Məhəmmədi kəndində yolları və əraziləri su basıb", qisa: "" }, { footage: true }), b = V.blok(p), tl = V.timeline(p, null);
  const kadr = (w, h) => {
    const a = V.ffmpegArgs({ tl, assFile: "v.ass", logo: "L.png", out: "o.mp4", clips: [{ file: "k.mp4", w, h, dur: 18 }], p });
    const m = a[a.indexOf("-filter_complex") + 1].match(/\[f0a\]scale=(\d+):(\d+):flags=bicubic(?:,crop=1080:(\d+):0:(\d+))?\[f0o\];\[f0g\]\[f0o\]overlay=(\d+):(\d+)/);
    assert.ok(m, `${w}×${h}: tam en kadrı yoxdur`);
    const [kw, kh, ch, cy, kx, ky] = m.slice(1).map(v => (v === undefined ? null : Number(v)));
    return { kw, kh: ch ?? kh, sh: kh, kesik: ch != null, kx, ky };
  };
  for (const [w, h, min] of [[720, 900, 1080], [480, 600, 1080], [720, 1088, 1080], [540, 540, 1040], [600, 800, 1080]]) {
    const k = kadr(w, h);
    assert.ok(k.kw >= min, `${w}×${h}: kadr ${k.kw}×${k.kh} (en ≥ ${min} olmalıdır)`);
    assert.ok(k.ky >= 0 && k.ky + k.kh <= b.lineTop && k.ky + k.kh <= b.logoY, `${w}×${h}: kadrın altı ${k.ky + k.kh}, blokun xətti ${b.lineTop}`);
    assert.ok(k.kw % 2 === 0 && k.kh % 2 === 0 && Math.abs(k.kw / k.sh - w / h) < 0.01, `${w}×${h}: böyütmədə nisbət saxlanır (${k.kw}×${k.sh})`);
    if (min === 1080) assert.ok(k.kesik === (k.sh > b.lineTop) && k.kx === 0 && k.ky + k.kh === Math.floor(b.lineTop / 2) * 2, `${w}×${h}: tam en, artığı kəsilir — ${JSON.stringify(k)}`);
  }
  // Üfüqi kadr (16:9) blokun dərhal üstündə bitir — altı lineTop-dadır (sahib, 2026-12-06: «2 sətir olanda altda xeyli boş yer qalır. qalmasın»; əvvəl fadeTop idi).
  const u = kadr(1920, 1080);
  assert.deepEqual([u.kw, u.kh, u.ky + u.kh], [1080, 608, Math.floor(b.lineTop / 2) * 2]);
});

test("Çekmeköy: qısa başlıqla başlıq iri ölçüdədir (= 88); qısa başlıq olmasa uzun başlıq kiçilir — buna görə dünya və X sorğusu onu yazır", () => {
  // 2026-12-06 (sahib: «başlığa 2 sətir»): qısa başlıqsız 79 simvolluq başlıq 2 sətrə sığmır — kəsilmir, video hazırlanmır.
  assert.throws(() => V.prepare({ ...fixture, title: CEK, qisa: "" }, { footage: true }), e => e.qapi === true);
  const qisali = V.prepare({ ...fixture, title: CEK, qisa: CEK_QISA }, { footage: true });
  assert.ok(qisali.head.size >= 88 && qisali.head.lines.length <= 2, `${qisali.head.size}: ${qisali.head.lines.join(" / ")}`);
  assert.ok(qisali.head.lines.every(l => V.textWidth(l, qisali.head.size, "black") <= V.FOOT_W));
});

// Saxta Gemini (şəbəkə yoxdur): bütün sorğulara eyni JSON cavab.
function gem(cavab) {
  const sorgu = [];
  const f = async (url, o = {}) => {
    if (/models\?pageSize/.test(url)) return { ok: true, json: async () => ({ models: [{ name: "models/gemini-3.5-flash-lite", supportedGenerationMethods: ["generateContent"] }] }) };
    sorgu.push(JSON.parse(o.body).contents[0].parts.map(x => x.text || "").join(""));
    return { ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text: JSON.stringify(cavab) }] } }] }) };
  };
  return { f, sorgu };
}

test("dünya videosu: seçim sorğusu qısa başlığı da yazır (eyni sorğu); dil qapısından keçən qısa başlıq xeber.json-a gedir", async () => {
  VS._gemSifirla();
  const c = { a: { id: "cek1", title: "Çekmeköy’de otomobilin motosiklete çarptığı kaza kamerada", source: "Sabah", sourceUrl: "https://www.sabah.com.tr/video/yasam/cekmekoyde" },
    m: { dil: "tr" }, source: CEK_MENBE };
  const g = gem({ sec: 1, istiqamet: 3, basliq: CEK, qisa: CEK_QISA, text: CEK_METN, etiket: ["qəza", "İstanbul", "motosiklet"] }), logs = [];
  const r = await VD.sec([c], { env: { GEMINI_API_KEY: "g", VIDEO_GEMINI_WAIT_MS: "0" }, fetch: g.f, policy: () => false, log: s => logs.push(s) });
  assert.equal(g.sorgu.length >= 1 && /"qisa": "\.\.\."/.test(g.sorgu[0]) && /- qisa: ekranda iri hərflə yazılan qısa başlıq \(ən çox 2 sətir\), 20–34 simvol/.test(g.sorgu[0]), true, "sorğu qısa başlığı istəyir");
  assert.equal(r.yox, undefined, `${r.yox} ${logs.join("\n")}`);
  assert.equal(r.title, CEK);
  assert.equal(r.qisa, CEK_QISA, logs.join("\n"));
  // Qısa başlıq qapıdan keçmirsə (mənbədə olmayan rəqəm) atılır — video tam başlıqla gedir.
  VS._gemSifirla();
  const g2 = gem({ sec: 1, istiqamet: 3, basliq: CEK, qisa: "Çekmeköydə 5 avtomobil motosikleti vurdu", text: CEK_METN, etiket: [] });
  const r2 = await VD.sec([c], { env: { GEMINI_API_KEY: "g", VIDEO_GEMINI_WAIT_MS: "0" }, fetch: g2.f, policy: () => false, log: () => {} });
  assert.equal(r2.title, CEK);
  assert.equal(r2.qisa, undefined);
});

test("X videosu: mətn sorğusu qısa başlığı da yazır; o, ekranda iri başlıq üçündür, paylaşımın başlığını dəyişmir", async () => {
  VS._gemSifirla();
  const IZAH = "İstanbulun Çekmeköy rayonunda avtomobil ani manevr edərək motosikleti vurub.";
  const ELAVE = "Hadisə anı təhlükəsizlik kamerası tərəfindən qeydə alınıb. Motosiklet sürücüsü yola yıxılıb, ətrafdakılar ona kömək edib.";
  const c = { id: VD.xId("2127477400355422999"), c: IZAH, x: { id: "2127477400355422999", a: "haber", n: "Haber" } };
  const esli = "Çekmeköy’de bir otomobil ani manevra yaparak motosiklete çarptı. Kaza anı güvenlik kamerasına yansıdı. Motosiklet sürücüsü yola savruldu, çevredekiler yardım etti.";
  // Qısa başlığın adı mənbədə və ya başlıqda eyni şəkildə olmalıdır (dil qapısı: «Çekmeköydə» bu başlıqda yoxdur — atılardı).
  const QISA = "İstanbulda avtomobil motosikleti vurub";
  const g = gem({ elave: ELAVE, basliq: "", qisa_basliq: "", qisa: QISA }), logs = [];
  const m = await VD.xMetn(c, { env: { GEMINI_API_KEY: "g", VIDEO_GEMINI_WAIT_MS: "0", TERCUME_MENA: "0" }, fetch: g.f, policy: () => false, log: s => logs.push(s), D, sahib: false, esli });
  assert.ok(/"qisa": ""/.test(g.sorgu[0]) && /- "qisa": ekranda iri hərflə yazılan qısa başlıq \(ən çox 2 sətir\), 20–34 simvol/.test(g.sorgu[0]), "sorğu qısa başlığı istəyir");
  assert.equal(m.yox, undefined, `${m.yox} ${logs.join("\n")}`);
  assert.equal(m.qisa, QISA, logs.join("\n"));
  assert.notEqual(m.title, QISA, "paylaşımın başlığı qısa başlıq deyil");
  // Qapıdan keçməyən qısa başlıq atılır (jurnalda səbəbi ilə), video tam başlıqla gedir.
  VS._gemSifirla();
  const logs2 = [], m2 = await VD.xMetn(c, { env: { GEMINI_API_KEY: "g", VIDEO_GEMINI_WAIT_MS: "0", TERCUME_MENA: "0" }, fetch: gem({ elave: ELAVE, basliq: "", qisa_basliq: "", qisa: CEK_QISA }).f,
    policy: () => false, log: s => logs2.push(s), D, sahib: false, esli });
  assert.equal(m2.qisa, undefined);
  assert.ok(m2.title && logs2.some(x => /^video: qısa başlıq atıldı — «Çekmeköydə avtomobil motosikleti vurdu»/.test(x)), logs2.join("\n"));
});

test("Reels: nümunə iki sətirdir, daha qısa başlıq da 88-i keçmir", () => {
  const lines = ["Avadanlıq ağacları ölçüb", "budaqlarını təmizlədi"];
  assert.deepEqual(V.basliqSigir(lines.join(" ")), { size: 88, lines });
  assert.equal(V.basliqSigir("Bakıda qar").size, 88);
});
