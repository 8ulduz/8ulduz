// Xəbər videosunun seçimi (sahib, 2026-11-27, «A B ni də»): bir hadisə bir dəfə sayılır, öz görüntülü xəbərə 2 mənbə bəs edir və o,
// X və dünya videosundan əvvəl gedir, gecənin xəbəri səhər yenə namizəddir (.github/scripts/sosial-video.cjs hadiseler, pick, sec).
// Səbəb: Baku.ws-in «"Beşiktaş"ın 10-dan çox azarkeşi saxlanılıb» Reels-i (stadionun öz kadrı) — bizdə heç olmadı.
// Şəbəkə və ffmpeg yoxdur: səhifələr, Gemini və fayl saxtadır; mənbə videosu video-menbe.cjs-in öz kodu ilə tapılır.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs"), os = require("os"), path = require("path");
const SV = require("../.github/scripts/sosial-video.cjs");
const S = require("../.github/scripts/social.cjs");
const MV = require("../.github/scripts/video-menbe.cjs");

const FX = JSON.parse(fs.readFileSync(path.join(__dirname, "fixtures", "video-besiktas.json"), "utf8"));
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), "secim-"));
const mp4 = (n = 200e3) => { const b = Buffer.alloc(n); b.write("ftypisom", 4, "latin1"); return b; };
const FILLER = "Hadisə yerinə polis əməkdaşları və təcili yardım briqadaları cəlb olunub. Azarkeşlərin bir hissəsi tribunadan çıxarılıb və ərazidə nəzarət gücləndirilib. " +
  "Oyun bir müddət dayandıqdan sonra yenidən bərpa olunub. Rəsmilər hadisənin bütün təfərrüatlarını araşdırdıqlarını bildiriblər. " +
  "Zərər çəkənlərə yerindəcə tibbi yardım göstərilib. Klubun rəhbərliyi hadisə ilə bağlı ayrıca bəyanat yayacağını açıqlayıb.";
// Saxta Gemini (video-ssenari.cjs): uyğun, 6 cümlə + mənbənin son cümləsi.
const gemini = (url, o) => {
  if (/models\?pageSize/.test(url)) return { ok: true, json: async () => ({ models: [] }) };
  const src = (JSON.parse(o.body).contents[0].parts[0].text.split("Mənbə mətni:\n")[1] || "").trim();
  return { ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text: JSON.stringify({ uygun: true, text: `${FILLER} ${src.split(/(?<=\.)\s+/).pop()}`, axtar: [] }) }] } }] }) };
};
const html = (title, body, extra = "") => `<html><head><meta property="og:title" content="${title}"><meta property="og:description" content="${body}"></head><body><h1>${title}</h1><p>${body}</p>${extra}</body></html>`;
const sehife = a => html(a.title, `${S.clean(a.title)}. Hadisə barədə ətraflı məlumat verilib, araşdırma davam edir və yeni təfərrüatlar gözlənilir.`);
// Lentin bütün səhifələri (YouTube pəncərəsi ilə — fayl yoxdur); Bizim.Media-nın səhifəsində öz faylı; saytın baş səhifəsində yox.
function net(articles, { fayl = {} } = {}) {
  const pages = new Map(), calls = [];
  for (const a of articles) {
    pages.set(a.sourceUrl, sehife(a).replace("</body>", '<iframe src="https://www.youtube.com/embed/x1"></iframe></body>'));
    for (const x of a.alts || []) if (x.sourceUrl && !pages.has(x.sourceUrl)) pages.set(x.sourceUrl, sehife({ title: x.title || a.title }));
  }
  for (const [u, file] of Object.entries(fayl)) pages.set(u, pages.get(u).replace("</body>", `<video src="${file}"></video></body>`));
  const f = async (url, o = {}) => {
    calls.push(url);
    if (/generativelanguage\.googleapis\.com/.test(url)) return gemini(url, o);
    if (Object.values(fayl).includes(url)) { const b = mp4(); return { ok: true, status: 200, headers: { get: k => (k === "content-length" ? String(b.length) : "video/mp4") }, arrayBuffer: async () => b }; }
    if (pages.has(url)) return { ok: true, status: 200, text: async () => pages.get(url) };
    if (/^https:\/\/[^/]+\/$/.test(url)) return { ok: true, status: 200, text: async () => "<html><body>baş səhifə</body></html>" };
    return { ok: false, status: 404, text: async () => "" };
  };
  return { f, calls };
}
async function withOutput(fn) {
  const dir = tmp(), old = process.env.GITHUB_OUTPUT;
  process.env.GITHUB_OUTPUT = path.join(dir, "out.txt");
  try { return await fn(dir); } finally { if (old === undefined) delete process.env.GITHUB_OUTPUT; else process.env.GITHUB_OUTPUT = old; }
}
const out = dir => (fs.existsSync(path.join(dir, "out.txt")) ? fs.readFileSync(path.join(dir, "out.txt"), "utf8") : "");
// Kadr yoxlaması (MV.kadrYoxla) bu testlərin mövzusu deyil (ayrıca: tests/video-qayda.test.cjs): yoxlanmamış video getmədiyi üçün
// (koordinator, 2026-12-03) mənbə videosunun kadrları burada «təmiz» sayılır.
const KADR_OK = async () => ({ ok: true });

test("seçim: the Beşiktaş fight (2026-11-26) — 7 small clusters are one event, its own Bizim.Media footage is found and it goes ahead of a due world/X video", async () => {
  const now = Date.parse(FX.now), opt = SV.options({}), arts = FX.articles;
  const bizim = arts.find(a => a.id === FX.menbe);
  // Əvvəlki qayda: hər parça ayrı xəbərdir; öz faylı olan Bizim.Media (2 mənbə) namizəd deyil, ən böyük xəbər yanğındır.
  const old = S.candidates(arts, now, { ...opt, lang: "az", weight: a => SV.cekisi(a) });
  assert.ok(!old.some(a => a.id === bizim.id), "4 mənbə həddi: öz görüntülü xəbər düşmürdü");
  assert.equal(old[0].title, "Bakıda yaşayış binasında yanğın oldu");
  // Bir hadisə: 7 parça, mənbələr bir dəfə sayılır.
  const g = SV.hadiseler(arts, now, opt).find(x => x.uzv.some(y => y.a.id === bizim.id));
  assert.equal(g.uzv.length, 7);
  assert.equal(g.say, 15);
  const dist = new Set(g.uzv.flatMap(y => [y.a.source, ...y.a.alts.map(z => z.source)]));
  assert.equal(g.say, dist.size, "hər sayt bir dəfə");
  await withOutput(async dir => {
    const state = SV.readState("/yoxdur", now), logs = [], { f } = net(arts, { fayl: { [bizim.sourceUrl]: FX.mp4 } });
    let dunya = 0, xv = 0;
    const args = (t, env = {}) => ({ articles: arts, env: { VIDEO_ACAR: "1", GEMINI_API_KEY: "g", MARAQLI_VIDEO: "0", SAHIB_NOVBE: "0", ...env }, now: t, state, fetch: f, kadr: KADR_OK, cats: [{ slug: "idman", label: "İdman" }], dir, log: s => logs.push(s),
      dunya: async () => { dunya++; return { id: "d1".padEnd(16, "0"), tur: "dunya", title: "Dünya", text: "Mətn." }; },
      xvideo: async () => { xv++; return { id: "x1".padEnd(16, "0"), tur: "x", title: "X", text: "Mətn." }; } });
    // X və dünya videosunun vaxtıdır (siyahı boşdur) — amma öz görüntülü yerli xəbər əvvəl gedir.
    // Təzəlik (AZ_YAS_DEQ 30): faylı olan Bizim.Media xəbəri 62 dəqiqəlikdir — video hadisənin ən təzə xəbəri ilə gedir (Publika.az,
    // 20 dəq), görüntü yenə Bizim.Media-nındır (eyni hadisə). 107 dəqiqəlik Qol.az yalnız mənbə sayına düşür.
    const publika = arts.find(a => a.id === "762813a47a76ce54");
    const x = await SV.sec(args(now));
    assert.equal(x.id, publika.id, `videonun mətni təzə xəbərdəndir — ${logs.join(" | ")}`);
    assert.equal(x.title, publika.title.replace(/ - Video$/, ""));
    assert.deepEqual([dunya, xv], [0, 0], "dünya və X videosu soruşulmadı");
    assert.equal(x.menbeVideo.url, FX.mp4);
    assert.equal(x.menbeVideo.kredit, "Bizim.Media");
    assert.equal(x.menbeVideo.sehife, bizim.sourceUrl);
    assert.ok(fs.statSync(path.join(dir, MV.FAYL)).size > 100e3, "fayl qovluqdadır");
    assert.equal(1 + x.alts.length, 15, "videoda bütün hadisənin mənbələri");
    assert.ok(state.v[x.id] && state._last, "gündəlik həddə və fasiləyə sayılır");
    assert.equal(Object.keys(state.q).length, 6, "qalan 6 parça bir də video olmur");
    assert.equal(out(dir), "hazir=1\n", "xəbər videosu (tur yoxdur)");
    assert.ok(logs.some(s => /öz görüntülü xəbər — 15 mənbə \(7 xəbər bir hadisə\), görüntü: Bizim\.Media/.test(s)), logs.join("\n"));
    // Əvvəlki qayda (VIDEO_TEZE=0): görüntünün öz xəbəri, başlığın « - Video» nişanı videoya yazılmır.
    const st0 = SV.readState("/yoxdur", now);
    const x0 = await SV.sec({ ...args(now, { VIDEO_TEZE: "0" }), state: st0 });
    assert.equal(x0.id, bizim.id);
    assert.equal(x0.title, bizim.title.replace(/ - Video$/, ""), "başlığın « - Video» nişanı videoya yazılmır");
    // Növbəti pəncərə: hadisə artıq video olub — X videosu öz növbəsi ilə gedir (həddi və arası dəyişmir).
    const y = await SV.sec(args(now + 31 * 60e3));
    assert.equal(y.tur, "x");
    assert.deepEqual([dunya, xv], [0, 1]);
  });
});

const art = (id, o = {}) => ({ id: id.padEnd(16, "0"), title: `Xəbər ${id}`, summary: "", category: "gundem", lang: "az", source: "APA", sourceUrl: `https://apa.az/${id}`,
  publishedAt: new Date(Date.parse(FX.now) - 20 * 60e3).toISOString(), alts: [], ...o });
const alts = (...names) => names.map((source, i) => ({ source, sourceUrl: `https://${source.toLowerCase().replace(/[^a-z]/g, "")}.az/${i}`, title: "" }));
const ENV = { VIDEO_ACAR: "1", GEMINI_API_KEY: "g", MARAQLI_VIDEO: "0", X_VIDEO: "0", DUNYA_VIDEO: "0", VIDEO_REAL: "0" };   // seçim qaydaları (mənbə həddi, hadisə) faylsız xəbərdə də yoxlanır; «yalnız real kadr» ayrıca testdədir
const mvOf = a => ({ file: MV.FAYL, url: "https://cdn.apa.az/v/1.mp4", sehife: a.sourceUrl, kredit: a.source, bytes: 1 });

test("seçim: own footage lowers the bar to 2 sources; without a file 4 are still needed; pages are read only for the top-ranked video stories", async () => {
  const now = Date.parse(FX.now), D = require("../.github/scripts/video-dil.cjs").dil();
  assert.equal(D.lent.min_menbe, 4, "həddin özü dəyişmir");
  assert.equal(D.lent.min_menbe_kadr, 2);
  // Çəki: öz faylı tapılıb — ×1,6 (əvvəl videolu ×1,3); «VİDEO» başlığı da videoludur.
  assert.equal(SV.cekisi(art("c1"), D, { kadr: true }), 1.6);
  assert.equal(SV.cekisi(art("c2", { alts: [{ source: "Oxu.az", title: "Qəza anı - VİDEO" }] })), 1.3);
  const run = async (articles, menbe) => withOutput(async dir => {
    const state = SV.readState("/yoxdur", now), logs = [], probed = [];
    const x = await SV.sec({ articles, env: ENV, now, state, fetch: net(articles).f, kadr: KADR_OK, cats: [], dir, log: s => logs.push(s), menbe: async a => { probed.push(a.id); return menbe(a); } });
    return { x, probed, logs, state };
  });
  const v = (id, n, o = {}) => art(id, { title: `Gəncədə avtobus aşıb, ${id} - Video`, video: true, alts: alts(...["Report", "Oxu.az", "Trend", "Qafqazinfo", "Milli.az"].slice(0, n - 1)), ...o });
  // Faylı olan 2 mənbəli xəbər gedir (öz görüntüsü ilə); 1 mənbə — yox.
  let r = await run([v("a2", 2)], a => mvOf(a));
  assert.equal(r.x?.id, v("a2", 2).id);
  assert.ok(r.x.menbeVideo);
  r = await run([v("a1", 1)], a => mvOf(a));
  assert.equal(r.x, null);
  assert.deepEqual(r.probed, [], "1 mənbəli xəbərin səhifəsi oxunmur");
  // Faylı yoxdursa 3 mənbə bəs deyil; 4 mənbəli xəbər əvvəlki kimi gedir, səhifəsi ikinci dəfə yoxlanmır.
  r = await run([v("b3", 3)], () => null);
  assert.equal(r.x, null);
  assert.deepEqual(r.probed, [v("b3", 3).id]);
  assert.ok(r.logs.some(s => /uyğun xəbər yoxdur/.test(s)));
  r = await run([v("b4", 4)], () => null);
  assert.equal(r.x?.id, v("b4", 4).id);
  assert.equal(r.x.menbeVideo, undefined);
  assert.deepEqual(r.probed, [v("b4", 4).id], "bir dəfə");
  // Videosuz xəbərin səhifəsi fayl üçün oxunmur.
  r = await run([art("d3", { title: "Gəncədə avtobus aşıb", alts: alts("Report", "Oxu.az") })], a => mvOf(a));
  assert.equal(r.x, null);
  assert.deepEqual(r.probed, []);
  // Xərc: yalnız sıranın ilk SECIM_MAX (6; 2026-11-29-dək 4) hadisəsindən videolu olanlar. Altı böyük xəbər öndədirsə 2 mənbəli videolu
  // xəbərə baxılmır; seçilən adi xəbərin səhifəsinə isə əvvəlki kimi bir dəfə baxılır (montajdan əvvəl).
  const big = ["Sumqayıt", "Şəki", "Lənkəran", "Quba", "Qusar", "Xaçmaz"].map((c, i) => art(`9${i}`, { title: `${c} rayonunda yeni məktəb tikilib`, alts: alts("Report", "Oxu.az", "Trend", "Qafqazinfo", "Milli.az", "Metbuat", "Axar.az") }));
  r = await run([...big, v("c3", 2)], a => (a.id === v("c3", 2).id ? mvOf(a) : null));
  assert.equal(r.x?.id, big[0].id, "adi xəbər gedir");
  assert.deepEqual(r.probed, [big[0].id]);
  assert.equal(r.x.menbeVideo, undefined);
  // Səkkiz videolu xəbər: dövrədə ən çox 6 səhifə yoxlanır.
  r = await run(["Bərdə", "Tərtər", "Ağdam", "Füzuli", "Zaqatala", "Qəbələ", "Şamaxı", "İsmayıllı"].map((c, i) => v(`7${i}`, 2, { title: `${c}da avtobus aşıb - Video` })), () => null);
  assert.equal(r.probed.length, 6);
  assert.equal(r.x, null);
});

test("seçim: one event counts once — fragments add their new sources (each site once) and reach the 4-source bar together; the event never gets a second video", async () => {
  const now = Date.parse(FX.now), opt = SV.options({});
  // Real başlıqlar (lent, 2026-11-26 18:39): eyni qəza iki qrupda. Heç biri 4 mənbəyə çatmır; birlikdə 4 sayt (APA iki dəfə — bir say).
  const a = art("f1", { title: "Xaçmazda avtomobil piyadanı vuraraq öldürüb", source: "Modern.az", sourceUrl: "https://modern.az/x1", alts: alts("APA") });
  const b = art("f2", { title: "Xaçmazda avtomobilin vurduğu piyada ölüb", source: "Nocomment.az", sourceUrl: "https://nocomment.az/x2", alts: alts("Report", "APA") });
  assert.equal(S.candidates([a, b], now, { ...opt, lang: "az" }).length, 0, "əvvəl: video yox");
  const [g] = SV.hadiseler([a, b], now, opt);
  assert.equal(g.uzv.length, 2);
  assert.equal(g.say, 4);
  // Fərqli hadisələr birləşmir (real başlıqlar): ad tək başına, ölkə adları, böyük hərfli söz və «qarşı» kökü bəs deyil.
  const ayri = (...titles) => SV.hadiseler(titles.map((t, i) => art(`8${i}`, { title: t })), now, opt).length;
  assert.equal(ayri("Bakıda yeni metro stansiyası açılıb", "Bakıda yeni məktəb açılıb"), 2);
  assert.equal(ayri("Ukrayna ordusu Hulyaipole şəhərində Rusiya qoşunlarının toplanma məntəqəsini vurub, 20-yə qədər hərbçi öldürülüb - VİDEO",
    "Rusiya Ukraynaya NATO-nun 5-ci maddəsinə bənzər təhlükəsizlik təminatlarının verilməsinə qarşıdır",
    "Almaniyada Rusiya və Ukrayna vətəndaşı Rusiya FTX-nin xeyrinə casusluq etdiyini etiraf edib"), 3);
  assert.equal(ayri("“Beşiktaş”ın İsrail klubu ilə qarşılaşmasında DAVA: oyun yarımçıq dayandırıldı- VİDEO", "İsrail azanın məhdudlaşdırılmasına qarşı çıxdı - Parlamentdə dava düşdü - Video"), 2);
  assert.equal(ayri("Xaçmazda avtomobil piyadanı vuraraq öldürüb", "Xaçmazda park əsaslı şəkildə yenidən qurularaq istifadəyə verilib"), 2);
  // Eyni hadisə: dırnaqdakı iki ad (klub) və ya qısa başlığın yarısı.
  assert.equal(ayri("\"Beşiktaş\" – \"Hapoel\" azarkeşləri arasındakı davaya görə oyun dayandırıldı", "“Beşiktaş” – “Hapoel” matçında insident yarandı - Video"), 1);
  assert.equal(ayri("“Beşiktaş”ın matçında dava düşdü", "Gürcüstanda “Beşiktaş”ın oyununda dava düşdü - Polis müdaxilə etdi"), 1);
  await withOutput(async dir => {
    const state = SV.readState("/yoxdur", now), args = t => ({ articles: [a, b], env: ENV, now: t, state, fetch: net([a, b]).f, cats: [], dir, log: () => {}, menbe: async () => null });
    const x = await SV.sec(args(now));
    assert.equal(x.id, b.id, "çox mənbəli parça");
    assert.deepEqual(x.alts.map(y => y.source).sort(), ["APA", "Modern.az", "Report"], "mənbə siyahısı hadisənindir, APA bir dəfə");
    assert.ok(state.q[a.id], "o biri parça yadda qalır");
    // 3 gün sonra da (siyahı oxunub yazılanda) eyni hadisə ikinci video olmur.
    const file = path.join(dir, "state.json");
    fs.writeFileSync(file, JSON.stringify(state));
    const back = SV.readState(file, now + 31 * 60e3);
    assert.ok(back.q[a.id]);
    assert.equal(await SV.sec({ ...args(now + 31 * 60e3), state: back }), null);
  });
});

test("seçim: night backlog — a story from the no-video night (00:00–07:59 Baku) counts its 3 hours from the 08:00 window, not from publication", async () => {
  const opt = SV.options({}), at = s => Date.parse(s);
  const MORNING = at("2026-11-27T04:17:00Z");   // Bakı 08:17
  const night = at("2026-11-26T23:00:00Z");     // Bakı 03:00
  assert.equal(SV.yasBasi(night, MORNING, opt), at("2026-11-27T04:00:00Z"), "yaş 08:00-dan");
  assert.equal(SV.yasBasi(at("2026-11-26T20:30:00Z"), MORNING, opt), at("2026-11-27T04:00:00Z"), "00:30 da gecədir");
  assert.equal(SV.yasBasi(at("2026-11-26T19:30:00Z"), MORNING, opt), at("2026-11-26T19:30:00Z"), "23:30 pəncərədədir: dərc vaxtından");
  assert.equal(SV.yasBasi(night, at("2026-11-27T03:47:00Z"), opt), night, "07:47 (önizləmə): pəncərə hələ açılmayıb");
  // VIDEO_SAAT=7-22: gecə 23:00–06:59.
  const o7 = SV.options({ VIDEO_SAAT: "7-22" });
  assert.equal(SV.yasBasi(at("2026-11-26T19:30:00Z"), at("2026-11-27T03:17:00Z"), o7), at("2026-11-27T03:00:00Z"));
  const n = art("e1", { title: "Bərdədə yük maşını aşıb, sürücü xəsarət alıb", publishedAt: new Date(night).toISOString(), alts: alts("Report", "Oxu.az", "Trend") });
  const late = art("e2", { title: "Şəkidə yanğın olub", publishedAt: "2026-11-26T19:30:00.000Z", alts: alts("Report", "Oxu.az", "Trend") });
  const ids = t => SV.hadiseler([n, late], t, opt).map(g => g.uzv[0].a.id);
  assert.equal(S.candidates([n], MORNING, { ...opt, lang: "az" }).length, 0, "əvvəl: 5 saatlıq xəbər düşürdü");
  assert.deepEqual(ids(MORNING), [n.id], "08:17: gecənin xəbəri var, axşamın xəbəri yox");
  assert.deepEqual(ids(at("2026-11-27T06:47:00Z")), [n.id], "10:47: hələ 3 saat dolmayıb");
  assert.deepEqual(ids(at("2026-11-27T07:17:00Z")), [], "11:17: 3 saat 08:00-dan doldu");
  await withOutput(async dir => {
    const x = await SV.sec({ articles: [n, late], env: ENV, now: MORNING, state: SV.readState("/yoxdur", MORNING), fetch: net([n, late]).f, cats: [], dir, log: () => {}, menbe: async () => null });
    assert.equal(x.id, n.id, "səhərin ilk pəncərəsində gecənin xəbəri");
  });
});

// Sahib, 2026-11-27: «Beşiktaşın oyunundan və videoda arxada stadion top və s göstərilir — bunun yerinə həmin oyundan kadrlar
// göstərilməlidir». Oyun xəbəri yalnız oyunun öz kadrı ilə video olur; başlığın « - Video» nişanı videoya yazılmır.
test("seçim: a sports match story without the game's own footage is not made with stock stadium/ball clips; with its own file it goes; the « - Video» tag is dropped from the title", async () => {
  const now = Date.parse(FX.now);
  const oyun = (id, o = {}) => art(id, { category: "idman", title: 'Batumidə gərgin gecə: "Beşiktaş" qalmaqallı qarşılaşmadan qalib ayrıldı - Video', alts: alts("Report", "Oxu.az", "Trend", "Qafqazinfo"), ...o });
  const run = async (articles, menbe) => withOutput(async dir => {
    const state = SV.readState("/yoxdur", now), logs = [];
    const x = await SV.sec({ articles, env: ENV, now, state, fetch: net(articles).f, kadr: KADR_OK, cats: [], dir, log: s => logs.push(s), menbe: async a => menbe(a) });
    return { x, logs, state };
  });
  let r = await run([oyun("e1")], () => null);
  assert.equal(r.x, null);
  assert.ok(r.logs.some(s => /idman oyunu: oyunun öz kadrı tapılmadı — bank klipi \(stadion, top\) göstərilmir/.test(s)), r.logs.join(" | "));
  assert.ok(r.state.skip[oyun("e1").id], "bir də sınanmır");
  r = await run([oyun("e2")], a => mvOf(a));
  assert.equal(r.x?.id, oyun("e2").id);
  assert.ok(r.x.menbeVideo, "oyunun öz kadrı ilə gedir");
  assert.equal(r.x.title, 'Batumidə gərgin gecə: "Beşiktaş" qalmaqallı qarşılaşmadan qalib ayrıldı');
  // Oyun olmayan idman xəbəri və başqa bölmə əvvəlki kimidir.
  assert.equal(SV.oyunXeberi({ category: "idman", title: "Oyunçu «Neftçi» ilə müqaviləni uzatdı" }), false);
  assert.equal(SV.oyunXeberi({ category: "gundem", title: "Qarşılaşma 2:1 bitdi" }), false);
  assert.equal(SV.oyunXeberi({ category: "idman", title: "Avropa Liqasının V turunda «Beşiktaş» qalib gəlib" }), true);
  assert.equal(SV.oyunXeberi({ category: "idman", title: "«Qarabağ» «Çelsi» ilə 2:2" }), true);
  assert.equal(SV.nisansiz("Bakıda QƏZA - VİDEO - FOTO"), "Bakıda QƏZA");
  assert.equal(SV.nisansiz("Final - Yenilənir"), "Final");
  assert.equal(SV.nisansiz("Prezident - Ali Baş Komandan"), "Prezident - Ali Baş Komandan");
});

test("seçim: only the event's real footage (owner, 2026-11-29) — a story without the source's own video file is not made from photos, a title card or stock clips, and Gemini is not asked", async () => {
  const now = Date.parse(FX.now), E = { VIDEO_ACAR: "1", GEMINI_API_KEY: "g", MARAQLI_VIDEO: "0", X_VIDEO: "0", DUNYA_VIDEO: "0" };
  assert.equal(SV.realKadr({}), true, "standart: yalnız real kadr");
  assert.equal(SV.realKadr({ VIDEO_REAL: "0" }), false, "VIDEO_REAL=0 köhnə ehtiyat pillələrini (şəkil, kart, bank) qaytarır");
  assert.equal(SV.realKadr({}, "abc"), false, "əl ilə seçilən xəbər (VIDEO_XEBER) operatorun seçimidir");
  const a = art("e1", { title: "Bakıda yaşayış binasında yanğın oldu", alts: alts("Report", "Oxu.az", "Trend", "Qafqazinfo") });
  const b = art("e2", { title: "Gəncədə iki avtomobil toqquşub", alts: alts("Milli.az", "Axar.az", "Teleqraf") });
  await withOutput(async dir => {
    const { f, calls } = net([a]), state = SV.readState("/yoxdur", now), logs = [];
    const x = await SV.sec({ articles: [a], env: E, now, state, fetch: f, cats: [], dir, log: s => logs.push(s) });
    assert.equal(x, null, logs.join("\n"));
    assert.ok(logs.some(s => s.includes(SV.REAL_YOX)), `səbəb jurnalda — ${logs.join(" | ")}`);
    assert.ok(!calls.some(u => /generativelanguage/.test(u)), "faylsız xəbər üçün Gemini (ssenari) soruşulmur");
    assert.ok(state.skip[a.id], "xəbər yadda qalır: hər dövrədə yenidən yoxlanmır");
    assert.ok(!fs.existsSync(path.join(dir, "xeber.json")) && out(dir) === "", "video hazırlanmır");
  });
  // Eyni lentdə mənbəsinin öz faylı olan xəbər (başlığında «Video» yoxdur — adi seçimdə səhifədən tapılır): o gedir, şəkil/kart yoxdur.
  await withOutput(async dir => {
    const { f } = net([a, b], { fayl: { [b.sourceUrl]: "https://cdn.apa.az/v/r2.mp4" } }), state = SV.readState("/yoxdur", now), logs = [];
    const x = await SV.sec({ articles: [a, b], env: E, now, state, fetch: f, kadr: KADR_OK, cats: [], dir, log: s => logs.push(s) });
    assert.equal(x?.id, b.id, logs.join("\n"));
    assert.equal(x.menbeVideo.url, "https://cdn.apa.az/v/r2.mp4");
    assert.ok(!x.sekiller && !x.klipler, "yalnız mənbənin videosu");
    assert.ok(state.skip[a.id], "faylsız xəbər ötürüldü");
  });
  // Xidmət xəbəri. 2026-11-29: hava, tıxac, valyuta videoları «Qalsın». 2026-11-30 (sahib: «Valyuta lazımsızdır, tıxac real vaxtda
  // dəyərlidir. Hava gündə 1 dəfə sabahın havası», sonra «Hazırki tıxac olub mənasızdır»): real kadrsız gedən xidmət xəbəri qalmayıb —
  // məzənnə və hava proqnozu xəbərindən video hazırlanmır, tıxac xəbəri adi xəbərdir (real kadrla). Növlər və hökm — aşağıdakı «xidmət» testində.
  for (const t of ["Bakıda bu yollarda sıxlıq var - SİYAHI", "Bakı–Sumqayıt yolunda tıxac yaranıb", "Sabah Azərbaycanda 20 dərəcə isti olacaq", "Bakı və rayonlarda sabah külək güclənəcək - Xəbərdarlıq", "Mərkəzi Bankın rəsmi məzənnəsi ( 26.11.2026)", "Küləkli hava şəraiti ilə bağlı sarı xəbərdarlıq verildi"])
    assert.equal(SV.xidmetXeberi({ title: t }), false, t);
  for (const t of ["Türkiyədə güclü külək evləri dağıdıb", "Gəncədə iki avtomobil toqquşub", "“Sabah” “Barselona”ya qarşı - Start heyətlər", "Bu futbolçu \"Qarabağ\"dan ayrılacaq?", "Tramp ailəsinin kriptovalyuta layihəsi kəskin dəyər itirdi", "Ələtdə hava limanının tikintisi gələn il yekunlaşacaq"])
    assert.equal(SV.xidmetXeberi({ title: t }), false, t);
  await withOutput(async dir => {
    const h = art("e4", { title: "Bakıda bu yollarda sıxlıq var - SİYAHI", alts: alts("Report", "Oxu.az", "Trend", "Qafqazinfo") });
    const { f } = net([h]), state = SV.readState("/yoxdur", now);
    const x = await SV.sec({ articles: [h], env: E, now, state, fetch: f, cats: [], dir, log: () => {} });
    assert.equal(x, null, "tıxac xəbəri faylsız video olmur (sahib, 2026-11-30)");
    assert.ok(state.skip[h.id], "real kadrı yoxdur — ötürülür");
  });
  // Geri açmaq (VIDEO_REAL=0): faylsız xəbər əvvəlki kimi (şəkil və ya kart) video olur.
  await withOutput(async dir => {
    const { f } = net([a]), state = SV.readState("/yoxdur", now);
    const x = await SV.sec({ articles: [a], env: { ...E, VIDEO_REAL: "0" }, now, state, fetch: f, cats: [], dir, log: () => {} });
    assert.equal(x?.id, a.id);
    assert.ok(!x.menbeVideo);
  });
});

test("seçim: only real footage also holds in the montage — an event video whose source file cannot be read is not made from photos or a card", async () => {
  const VX = require("../.github/scripts/video-xeber.cjs"), dir = tmp();
  const x = { id: "e3".padEnd(16, "0"), title: "Gəncədə iki avtomobil toqquşub", text: "Qəza şəhərin mərkəzində baş verib.", category: "gundem", publishedAt: new Date(Date.parse(FX.now)).toISOString(),
    menbeVideo: { file: "yoxdur.mp4", kredit: "APA" }, sekiller: [{ file: "sekil-1.jpg", w: 1600, h: 900 }], yalnizReal: true };
  const opt = { policy: () => "", cats: [], log: () => {}, base: dir };
  await assert.rejects(VX.render(x, path.join(dir, "video.mp4"), opt), /real videosu montajda işlənmir/);
  assert.ok(!fs.existsSync(path.join(dir, "video.mp4")));
});

// Real kadr (koordinator, 2026-11-30; iş 46302890178): kanal videosunun Telegram faylı 204×360 idi — montaj onu atdı, video xəbər kartı ilə
// hazırlandı və Instagram-a getdi (yalnizReal yalnız xəbər yolunda qoyulurdu). İndi üç yerdə saxlanır: seçim, montaj, son qapı.
test("real kadr: a channel video whose clip the montage cannot use is not made from a card; the final gate refuses any video without a real clip, service videos go", async () => {
  const VX = require("../.github/scripts/video-xeber.cjs"), dir = tmp();
  fs.writeFileSync(path.join(dir, "klip-menbe.mp4"), "x");
  const kanal = { id: "k1".padEnd(16, "0"), tur: "kanal", kind: "kanal", title: "Xocalının Qızıloba kəndində tələlər aşkarlanıb", text: "Kəşfiyyat zamanı tələlər tapılıb.", category: "gundem",
    publishedAt: new Date(Date.parse(FX.now)).toISOString(), menbeVideo: { file: "klip-menbe.mp4", kredit: "Media.az (Telegram)" } };
  const opt = { policy: () => "", cats: [], log: () => {}, base: dir, menbeKlip: () => null };
  // 1) Montaj: klip işlənmir → kart yox, xəta (yalnizReal olmadan da — kanal real kadr növüdür).
  await assert.rejects(VX.render(kanal, path.join(dir, "video.mp4"), opt), /real videosu montajda işlənmir/);
  await assert.rejects(VX.render({ ...kanal, tur: "", kind: "" }, path.join(dir, "video.mp4"), opt), /real videosu montajda işlənmir/, "mənbə videosu gəlibsə — hər yol");
  assert.ok(!fs.existsSync(path.join(dir, "video.mp4")));
  // 2) Son qapı (realQapi): iş 46302890178-in video.json-u — xəbər kartı.
  const kart = { width: 1080, height: 1920, duration: 29.3, voice: false, ses_qrup: { grup: 1, qol: "orijinal" } };
  assert.deepEqual(SV.realQapi(kanal, kart, {}), { ok: false, sebeb: "videoda hadisənin real görüntüsü yoxdur — xəbər kartı (görüntüsüz)" });
  assert.equal(SV.realQapi({ id: "a" }, { sekil: 3, klip: 3, kadr: 3 }, {}).sebeb, "videoda hadisənin real görüntüsü yoxdur — xəbərin 3 şəkli");
  assert.match(SV.realQapi({ id: "a" }, { klip: 2, goruntu: "Pexels" }, {}).sebeb, /2 klip, mənbənin videosu deyil \(Pexels\)/);
  assert.equal(SV.realQapi({ id: "a" }, null, {}).ok, false, "video.json yoxdur — getmir");
  assert.deepEqual(SV.realQapi(kanal, { menbeVideo: true, klip: 1, kadr: 4, goruntu: "Media.az (Telegram)", klipDur: 51.8 }, {}), { ok: true, sebeb: "real klip — Media.az (Telegram), 51.8 s" });
  // Sahib, 2026-12-14: hava, xidmət, «Maraqlı», kino, PR nümunəsi və VIDEO_REAL=0 da real görüntüsüz getmir.
  for (const [x, env] of [[{ tur: "hava" }, {}], [{ xidmet: true, title: "Bakıda tıxac" }, {}], [{ tur: "maraqli", kind: "maraqli" }, {}], [{ tur: "kino" }, {}], [{ numune: true }, {}], [{ tur: "idman" }, {}], [kanal, { VIDEO_REAL: "0" }]])
    assert.equal(SV.realQapi(x, kart, env).ok, false, JSON.stringify(x));
  // 3) CLI (iş axını addımı): keçməyən video — çıxış 1, ok=0; xidmət — 0.
  const { spawnSync } = require("child_process");
  fs.writeFileSync(path.join(dir, "xeber.json"), JSON.stringify(kanal)); fs.writeFileSync(path.join(dir, "video.json"), JSON.stringify(kart));
  const out = path.join(dir, "out.txt"), envR = { ...process.env, GITHUB_OUTPUT: out, VIDEO_REAL: "" };
  let r = spawnSync(process.execPath, [path.resolve(__dirname, "../.github/scripts/sosial-video.cjs"), "real", dir], { env: envR, encoding: "utf8" });
  assert.equal(r.status, 1, r.stdout + r.stderr);
  assert.match(r.stdout, /::error::video: real kadr — videoda hadisənin real görüntüsü yoxdur — xəbər kartı \(görüntüsüz\); video heç bir şəbəkəyə getmir/);
  assert.match(fs.readFileSync(out, "utf8"), /ok=0/);
  fs.writeFileSync(path.join(dir, "xeber.json"), JSON.stringify({ id: "h", tur: "hava", title: "Hava" }));
  r = spawnSync(process.execPath, [path.resolve(__dirname, "../.github/scripts/sosial-video.cjs"), "real", dir], { env: envR, encoding: "utf8" });
  assert.equal(r.status, 1, r.stdout + r.stderr);
  assert.match(r.stdout, /real görüntüsü yoxdur — hava qrafiki/);
});

test("real kadr: in the pick a source clip the montage cannot use (204×360 Telegram file) is refused before the montage and the next candidate goes in the same cycle; a service story keeps going", async () => {
  const now = Date.parse("2026-11-29T19:45:00Z");
  const x = (id, extra = {}) => ({ id: id.padEnd(16, "0"), tur: "kanal", kind: "kanal", title: `Klip ${id}`, text: "Mətn.", menbeVideo: { file: "klip-menbe.mp4", kredit: "Media.az (Telegram)" }, ...extra });
  const run = async (verilen, olcu) => {
    const dir = tmp(), old = process.env.GITHUB_OUTPUT; process.env.GITHUB_OUTPUT = path.join(dir, "out.txt");
    try {
      const state = SV.readState("/yoxdur", now), logs = [];
      const hesab = async ({ dir: d }) => { const v = verilen.shift(); if (!v) return null; fs.writeFileSync(path.join(d, "klip-menbe.mp4"), "x"); return v; };
      const args = { articles: [], env: { VIDEO_ACAR: "1", VIDEO_TUR: "hesab", VIDEO_ORTUK: "0" }, now, state, dir, log: s => logs.push(s), hesab, dunya: async () => null, maraqli: async () => null };
      let k = 0;
      const got = await SV.ortukluSec(args, { log: s => logs.push(s), olcuFn: () => olcu(k++), xetaFn: () => "klip 204×360 — ən azı 240 px olmalıdır" });
      return { got, state, logs };
    } finally { if (old === undefined) delete process.env.GITHUB_OUTPUT; else process.env.GITHUB_OUTPUT = old; }
  };
  let r = await run([x("t1"), x("t2")], k => (k === 0 ? null : { w: 720, h: 1280, dur: 20 }));
  assert.equal(r.got?.id, x("t2").id, r.logs.join("\n"));
  assert.ok(r.state.skip[x("t1").id]);
  assert.ok(r.logs.some(s => /klip götürülmür \(mənbə videosu montajda işlənmir — klip 204×360 — ən azı 240 px olmalıdır; real kadrsız video hazırlanmır\)/.test(s)), r.logs.join("\n"));
  r = await run([x("s1", { xidmet: true })], () => null);
  assert.equal(r.got?.id, x("s1").id, "xidmət xəbəri real kadr tələbinə düşmür");
});

// Sahib, 2026-11-30: «Valyuta lazımsızdır… Hava gündə 1 dəfə sabahın havası», sonra «Tıxac haqqında xəbəri saytımızın canlı tıxac
// bölməsindən götürüb 1 2 dəqiqəyə hesablarda vermək… Hazırki tıxac olub mənasızdır» — 29 noyabrın «Qalsın»ı ləğv olundu.
// Nümunələr: iş 46408010714 (30.11, 11:17 UTC) «Yağış yağacaq, külək əsəcək - Sabahın havası» — günün ikinci hava videosu; iş 46448518212
// (30.11, 15:17 UTC) «Axşam pik saatı: Bakıda 6 küçədə tıxac olub…» — xəbər kartı ilə getdi.
test("xidmət: no video from exchange-rate or forecast stories; a traffic-jam story is an ordinary story — real footage or nothing, no card, no queue jump", async () => {
  const now = Date.parse(FX.now), dord = alts("Report", "Oxu.az", "Trend", "Qafqazinfo");
  const NOV = { "Mərkəzi Bankın rəsmi məzənnəsi ( 26.11.2026)": "valyuta", "Dolların rəsmi kursu açıqlandı": "valyuta", "Valyuta məzənnələri: dollar bahalaşıb": "valyuta", "Manatın kursu sabit qalıb": "valyuta",
    "Sabah Azərbaycanda 20 dərəcə isti olacaq": "hava", "Bakı və rayonlarda sabah külək güclənəcək - Xəbərdarlıq": "hava", "Yağış yağacaq, külək əsəcək - Sabahın havası": "hava", "Küləkli hava şəraiti ilə bağlı sarı xəbərdarlıq verildi": "hava",
    "Bakıda bu yollarda sıxlıq var - SİYAHI": "tixac", "Axşam pik saatı: Bakıda 6 küçədə tıxac olub, ən uzunu Moskva prospekti": "tixac",
    // Hadisə və iqtisadi xəbər xidmət deyil: adi qayda ilə (real kadrla) gedir.
    "Türkiyədə güclü külək evləri dağıdıb": "", "Mərkəzi Bankın valyuta ehtiyatları 12 milyard dollara çatıb": "", "Tramp ailəsinin kriptovalyuta layihəsi kəskin dəyər itirdi": "", "Dollar bahalaşdı": "",
    "Gəncədə iki avtomobil toqquşub": "", "Ələtdə hava limanının tikintisi gələn il yekunlaşacaq": "",
    // Canlı yalançı tutmalar (30.11): «1000 dərəcə» temperatur proqnozu deyil (iş 46457304058); «yanacaq» gələcək zaman şəkilçisi deyil.
    "Çindən qeyri-adi ixtira: Robotlar 1000 dərəcə istiyə dözəcək - Video": "", "Soyuq havalarda bu səhv yanacaq sərfiyyatını artırır": "",
    "Sabah 5-10 dərəcə şaxta olacaq": "hava", "Yağış dayanacaq, hava isinəcək": "hava", "Soyuq hava şəraiti davam edəcək": "hava" };
  for (const [t, nov] of Object.entries(NOV)) assert.equal(SV.xidmetNov({ title: t }), nov, t);
  const yasli = (title, deq) => ({ title, publishedAt: new Date(now - deq * 60e3).toISOString() });
  assert.match(SV.xidmetReddi(yasli("Dolların rəsmi kursu açıqlandı", 1), now, {}), /məzənnə xəbəri — video hazırlanmır/);
  assert.match(SV.xidmetReddi(yasli("Sabah Azərbaycanda 20 dərəcə isti olacaq", 1), now, {}), /hava proqnozu xəbəri — gündə bir hava videosu gedir \(sabahın havası\)/);
  // Tıxac xəbəri rədd olunmur və xidmət də deyil: adi xəbərdir (yaşından asılı olmayaraq) — real kadr qaydası ona da aiddir.
  for (const deq of [5, 45, 500]) assert.equal(SV.xidmetReddi(yasli("Bakıda tıxac yaranıb", deq), now, {}), "");
  for (const t of Object.keys(NOV)) assert.equal(SV.xidmetXeberi({ title: t }), false, `real kadrsız gedən xidmət xəbəri qalmayıb — ${t}`);
  assert.ok(!("tixacDavam" in SV) && !("tixacVaxt" in SV), "tıxac yolu çıxarılıb");

  const run = async (articles, { env = {}, kanal = null, fayl = {} } = {}) => withOutput(async dir => {
    const state = SV.readState("/yoxdur", now), logs = [], n = net(articles, { fayl }), cagir = [];
    const x = await SV.sec({ articles, env: { ...ENV, ...env }, now, state, fetch: n.f, kadr: KADR_OK, cats: [], dir, log: s => logs.push(s), kanal: async () => { cagir.push("kanal"); return kanal; } });
    return { x, logs: logs.join(" | "), state, cagir, calls: n.calls };
  });
  // Məzənnə: 4 mənbə olsa da, köhnə pillələr açıq olsa da (ENV-də VIDEO_REAL=0) video yoxdur.
  let r = await run([art("c1", { title: "Mərkəzi Bankın rəsmi məzənnəsi (30.11.2026)", alts: dord })]);
  assert.equal(r.x, null);
  assert.match(r.logs, /video: məzənnə xəbəri — video hazırlanmır \(sahib, 2026-11-30\), ötürülür — Mərkəzi Bankın rəsmi məzənnəsi/);
  assert.ok(r.state.skip[art("c1").id], "bir də sınanmır");
  // İqtisadi hadisə xəbəri «valyuta» sözünə görə rədd olunmur.
  r = await run([art("c2", { title: "Mərkəzi Bankın valyuta ehtiyatları 12 milyard dollara çatıb", alts: dord })]);
  assert.equal(r.x?.id, art("c2").id, r.logs);
  // Hava proqnozu xəbəri: ayrıca video yoxdur. Təbii hadisənin xəbəri adi qayda ilə gedir.
  r = await run([art("d1", { title: "Yağış yağacaq, külək əsəcək - Sabahın havası", alts: dord })]);
  assert.equal(r.x, null);
  assert.match(r.logs, /hava proqnozu xəbəri — gündə bir hava videosu gedir \(sabahın havası\), ötürülür/);
  r = await run([art("d2", { title: "Türkiyədə güclü külək evləri dağıdıb", alts: dord })]);
  assert.equal(r.x?.id, art("d2").id, r.logs);

  // Tıxac xəbəri. «Yalnız real kadr» açıqdır (canlı xətt): faylsız xəbər — təzə də olsa, 4 mənbə də olsa — video olmur (xəbər kartı yoxdur).
  const f1 = art("f1", { title: "Axşam pik saatı: Bakıda 6 küçədə tıxac olub, ən uzunu Moskva prospekti", alts: dord, publishedAt: new Date(now - 5 * 60e3).toISOString() });
  const kanalV = { id: "k9".padEnd(16, "0"), tur: "kanal", kind: "kanal", platforma: "telegram", title: "Bakıda yol qəzası olub", text: "Mətn.", source: "Oxu.az", sourceUrl: "https://t.me/oxuaze/1", publishedAt: new Date(now).toISOString(), menbeVideo: { file: "klip-menbe.mp4" } };
  r = await run([f1], { env: { VIDEO_REAL: "" } });
  assert.equal(r.x, null, r.logs);
  assert.ok(r.state.skip[f1.id], "real kadrı yoxdur — ötürülür");
  assert.doesNotMatch(r.logs, /real vaxt tıxacı/);
  assert.ok(!r.calls.some(u => /tixac\.json/.test(u)), "tıxac ölçüsü soruşulmur — o, ayrı yoldur");
  // Növbə qabaqlanmır: tək mənbəli təzə tıxac xəbəri mənbə həddindən keçmir, pəncərəni kanal videosu tutur.
  const f2 = art("f2", { title: "Bakı–Sumqayıt yolunda tıxac yaranıb", publishedAt: new Date(now - 10 * 60e3).toISOString() });
  r = await run([f2], { env: { VIDEO_REAL: "" }, kanal: kanalV });
  assert.deepEqual([r.x?.tur, r.cagir], ["kanal", ["kanal"]], r.logs);
  // Real kadrlı yol hadisəsi (mənbənin öz video faylı) hadisə videosudur: adi qayda ilə gedir, «yalnız real kadr» nişanı ilə.
  const f3 = art("f3", { title: "Bakıda yol qəzası səbəbindən sıxlıq yaranıb - VİDEO", source: "Bizim.Media", sourceUrl: "https://bizim.media/az/hadise/f3", alts: dord });
  r = await run([f3], { env: { VIDEO_REAL: "" }, fayl: { [f3.sourceUrl]: "https://bizim.media/video/f3.mp4" } });
  assert.equal(r.x?.id, f3.id, r.logs);
  assert.ok(r.x.menbeVideo && r.x.yalnizReal && !r.x.xidmet, "real kadrla, xidmət nişanı olmadan");

  // Kanal paylaşımı: məzənnə və hava proqnozu getmir; tıxac paylaşımı (kanalın öz videosu — real kadr) adi qayda ilə, yaşından asılı olmayaraq.
  const K = require("../.github/scripts/video-kanal.cjs"), app2 = require("../.github/scripts/topics.cjs").loadApp(path.resolve(__dirname, ".."));
  const m = { ad: "Oxu.az", kanal: "oxuaze", domen: "oxu.az", sayt: "https://oxu.az/" }, o = K.options({}).telegram;
  const UZUN = " Hadisə barədə rəsmi məlumat yayılıb, ətraflı siyahı açıqlanıb və sürücülərə alternativ yollardan istifadə etmək tövsiyə olunub. Vəziyyət nəzarətdə saxlanılır.";
  const c = (text, deq = 10) => ({ id: "c", platforma: "telegram", m, link: "https://t.me/oxuaze/1", video: "https://cdn4.telesco.pe/file/a.mp4", at: now - deq * 60e3, baxis: 1000, dur: 30, fwd: null, esli: text, metn: K.metnTemiz(text), muellif: "" });
  const suz = x => K.suz(x, { now, o, state: { skip: {}, v: {}, tv: {}, topics: [] }, policy: a => app2.policyViolation(a) });
  assert.match(suz(c(`Dolların rəsmi kursu açıqlandı.${UZUN}`)).yox, /məzənnə xəbəri \(video hazırlanmır\)/);
  assert.match(suz(c(`Sabah Azərbaycanda 20 dərəcə isti olacaq.${UZUN}`)).yox, /hava proqnozu \(gündə bir hava videosu gedir\)/);
  // Xidmət sayılmır — adi hadisə videosudur: başqa hadisə kimi təzəlik həddi (AZ_YAS_DEQ 30) ona da aiddir.
  for (const deq of [10, 25]) assert.deepEqual(suz(c(`Paytaxtda yol qəzası səbəbindən hərəkətdə sıxlıq yaranıb.${UZUN}`, deq)), {}, `${deq} dəq`);
  assert.deepEqual(suz(c(`Paytaxtda yol qəzası səbəbindən hərəkətdə sıxlıq yaranıb.${UZUN}`, 45)), { bos: "köhnədir" });
  assert.deepEqual(suz(c(`Bakının Xətai rayonunda iki avtomobil toqquşub.${UZUN}`, 25)), {});
  // İş axınında və kodda tıxac dəyişənləri qalmayıb.
  assert.ok(!/TIXAC_VIDEO/.test(fs.readFileSync(path.resolve(__dirname, "..", ".github/workflows/sosial-video.yml"), "utf8")));
});

// Təzəlik (koordinator, 2026-11-30 — sahibin sualı «baş vermiş hadisələrin xəbər paylaşımlarımız gec verilmir ki?»; daimi göstəriş
// 2026-11-29: «Ən son maraqlı hadisəni müəyyən edib ən tez həmin videonu yerləşdirmək lazımdır»). Ölçü (27–30.11, 104 video): montaj və
// platforma 5–7 dəq; Azərbaycan hadisəsinin yarısı seçiləndə 57 dəqiqədən köhnə idi (sayt xəbəri 50, kanal 69), X 650.
test("təzəlik: defaults and switch; the weight halves at half the limit; the night's story is counted from the morning's first window", () => {
  assert.deepEqual(S.tezeOptions({}), { on: true, az: 30, dx: 180, from: 8, to: 23 });
  assert.deepEqual([S.tezeOptions({ VIDEO_TEZE: "0" }).on, S.tezeOptions({ AZ_YAS_DEQ: "45" }).az, S.tezeOptions({ DX_YAS_DEQ: "120" }).dx], [false, 45, 120]);
  assert.deepEqual([S.tezlik(0, 30), S.tezlik(15, 30), S.tezlik(30, 30), S.tezlik(-5, 30)], [1, 0.5, 0.25, 1]);
  const o = S.tezeOptions({}), now = Date.parse("2026-11-30T04:10:00Z");   // Bakı 08:10
  const gece = Date.parse("2026-11-29T23:00:00Z"), axsam = Date.parse("2026-11-29T19:30:00Z");   // Bakı 03:00 və 23:30
  assert.equal(S.yasDeq(gece, now, o, true), 10, "gecə yığını: yaş 08:00-dan");
  assert.equal(S.yasDeq(gece, now, o), 310, "dünya/X üçün gecə qaydası yoxdur");
  assert.equal(S.yasDeq(axsam, now, o, true), 520, "dünənki axşamın xəbəri gecə yığınına düşmür");
  // Jurnal sətri (canlı ölçü): növ, mənbədəki yaş, hədd. Hesab, hava, maraqlı xəbər deyil.
  const t = Date.parse("2026-11-30T10:00:00Z");
  assert.equal(SV.yasSetri({ tur: "kanal", publishedAt: new Date(t - 12 * 60e3).toISOString() }, t, {}), "video: yaş — kanal, mənbədə 12 dəq əvvəl (hədd 30 dəq)");
  assert.equal(SV.yasSetri({ tur: "x", publishedAt: new Date(t - 95 * 60e3).toISOString() }, t, {}), "video: yaş — x, mənbədə 95 dəq əvvəl (hədd 180 dəq)");
  assert.equal(SV.yasSetri({ id: "a", qaynar: true, publishedAt: new Date(t - 7 * 60e3).toISOString() }, t, {}), "video: yaş — xeber (qaynar), mənbədə 7 dəq əvvəl (hədd 30 dəq)");
  assert.equal(SV.yasSetri({ tur: "hesab", publishedAt: new Date(t).toISOString() }, t, {}), "");
});

test("təzəlik: a story with no report younger than AZ_YAS_DEQ gives no video; a fresh report carries the event while older reports still count as sources; the fresher story ranks first", async () => {
  const now = Date.parse(FX.now), dord = alts("Report", "Oxu.az", "Trend", "Qafqazinfo"), alti = alts("Report", "Oxu.az", "Trend", "Qafqazinfo", "APA", "Milli.az");
  const yasli = (id, deq, o = {}) => art(id, { publishedAt: new Date(now - deq * 60e3).toISOString(), ...o });
  const run = async (articles, env = {}) => withOutput(async dir => {
    const state = SV.readState("/yoxdur", now), logs = [], n = net(articles);
    const x = await SV.sec({ articles, env: { ...ENV, ZEMANET: "0", ...env }, now, state, fetch: n.f, cats: [], dir, log: s => logs.push(s), kanal: async () => null });
    return { x, logs: logs.join(" | ") };
  });
  // Adi təzəlik həddi (ZEMANET=0); saat geridə qalanda 180 dəqiqə — tests/video-dustur.test.cjs «zəmanət».
  // 45 dəqiqəlik hadisə (4 mənbə): video yoxdur — əvvəlki qayda (3 saat) ilə gedirdi.
  const a1 = yasli("a1", 45, { title: "Gəncədə iki avtomobil toqquşub", alts: dord });
  let r = await run([a1]);
  assert.equal(r.x, null, r.logs);
  assert.match(r.logs, /video: 1 hadisənin 30 dəqiqədən təzə xəbəri yoxdur — onlardan video getmir \(AZ_YAS_DEQ\)/);
  r = await run([a1], { VIDEO_TEZE: "0" });
  assert.equal(r.x?.id, a1.id, "VIDEO_TEZE=0: əvvəlki qayda");
  r = await run([a1], { AZ_YAS_DEQ: "60" });
  assert.equal(r.x?.id, a1.id, "hədd Variables ilə dəyişir");
  // Təzə hadisə köhnəni qabaqlayır: 25 dəqiqəlik 6 mənbəli hadisə əvvəlki qayda ilə birinci idi (mənbə sayı), indi 5 dəqiqəlik 4 mənbəli.
  const b1 = yasli("b1", 25, { title: "Sumqayıtda sahil yolundakı piyada körpüsü çöküb, ərazi bağlanıb", alts: alti }), b2 = yasli("b2", 5, { title: "Lənkəranda çayın üzərindəki köhnə körpü çöküb, maşınlar dolama yolla gedir", alts: dord });
  const c1 = SV.cekisi(b1), c2 = SV.cekisi(b2);
  assert.ok(c2 / c1 > 0.6 && c2 / c1 < 1.5, `çəkilər yaxındır: ${c1} / ${c2}`);
  assert.equal(SV.hadiseler([b1, b2], now, SV.options({})).length, 2, "iki ayrı hadisə");
  r = await run([b1, b2]);
  assert.equal(r.x?.id, b2.id, r.logs);
  r = await run([b1, b2], { VIDEO_TEZE: "0" });
  assert.equal(r.x?.id, b1.id, "əvvəlki qayda: mənbə sayı");
  // Bir hadisə: köhnə xəbər (50 dəq, 4 mənbə) mənbə sayına düşür, video təzə xəbərlə (10 dəq, 1 mənbə) gedir.
  const e1 = yasli("e1", 50, { title: "Bakıda metroda qatar dayanıb, sərnişinlər tuneldən çıxarılıb", alts: alts("Report", "Oxu.az", "Trend") });
  const e2 = yasli("e2", 10, { title: "Bakı metrosunda qatar tuneldə dayanıb, sərnişinlər çıxarılıb", source: "Qafqazinfo", sourceUrl: "https://qafqazinfo.az/e2" });
  const g = SV.hadiseler([e1, e2], now, SV.options({}));
  assert.equal(g.length, 1, "bir hadisədir");
  r = await run([e1, e2]);
  assert.equal(r.x?.id, e2.id, r.logs);
  assert.equal(1 + r.x.alts.length, 5, "hadisənin bütün mənbələri");
});

// Tam tərcümə (sahib, 2026-12-01: «Axıra qədər bütün tərcümə verilməlidir»): sayt xəbərinin mənbə klipində xarici danışıq varsa hissələri
// ssenari sorğusunun içində tərcümə olunur (video-yazi.cjs); alınmasa xəbər videosu olmur. Ölçüdə 23 videodan 2-si sayt xəbəri idi.
test("tam tərcümə: foreign speech in a story's own clip is translated segment by segment inside the script request and its meaning is checked; without a full and meaningful translation there is no video", async () => {
  const VS = require("../.github/scripts/video-ssenari.cjs");
  const a = art("t1", { title: "Türkiyədə körpü çöküb, yaralılar var", alts: alts("Report", "Oxu.az", "Trend", "Qafqazinfo") });
  const segs = [{ b: 0, s: 5, m: "Köprü bu sabah çöktü." }, { b: 5, s: 9, m: "Yaralılar hastaneye kaldırıldı." }];
  const TR = ["Körpü bu səhər çöküb.", "Yaralılar xəstəxanaya aparılıb."];
  const menaSorgu = [];
  const cavab = (tercume, pis = []) => async (url, o = {}) => {
    if (/models\?pageSize/.test(url)) return { ok: true, json: async () => ({ models: [] }) };
    const p = JSON.parse(o.body).contents[0].parts[0].text, src = ((p.split("Mənbə mətni:\n")[1] || "").split('\n- "tercume"')[0] || "").trim();
    // Tərcümənin mənası (2026-12-03-dən sayt xəbəri yolunda da): redaktor sorğusu və bir dəfə yenidən tərcümə.
    const ok = j => ({ ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text: JSON.stringify(j) }] } }] }) });
    if (/tərcümə redaktorusan/.test(p)) { menaSorgu.push(p); return ok({ basliq: { ok: true, sebeb: "" }, setirler: TR.map((_, i) => ({ n: i + 1, ok: !pis.includes(i + 1), sebeb: pis.includes(i + 1) ? "mənası tərsinə çıxıb" : "" })) }); }
    if (/YENİDƏN tərcümə et/.test(p)) return ok({ setirler: pis.map(n => ({ n, az: TR[n - 1] })) });
    const j = { uygun: true, text: `${FILLER} ${src.split(/(?<=\.)\s+/).filter(Boolean).pop()}`, axtar: [], ...(/"tercume"/.test(p) && tercume ? { tercume } : {}) };
    return { ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text: JSON.stringify(j) }] } }] }) };
  };
  const sayfa = html(a.title, "Türkiyənin Bursa şəhərində çay üzərindəki köhnə körpü bu səhər çöküb. Hadisə zamanı körpüdən keçən iki avtomobil suya düşüb. Yaralılar yaxınlıqdakı xəstəxanaya aparılıb. Ərazidə xilasetmə işləri davam edir.");
  const env = { GEMINI_API_KEY: "g", VIDEO_GEMINI_WAIT_MS: "0" }, logs = [];
  let sc = await VS.ssenari(a, sayfa, { env, fetch: cavab(TR), log: s => logs.push(s), seqmentler: segs, yaziDil: "tr" });
  assert.equal(sc.uygun, true, logs.join(" | "));
  assert.deepEqual(sc.tercume, { dil: "tr", ehate: 1, seqmentler: [{ b: 0, s: 5, az: TR[0] }, { b: 5, s: 9, az: TR[1] }] });
  assert.equal(menaSorgu.length, 1, "məna yoxlaması sayt xəbəri yolunda da soruşulur");
  assert.match(menaSorgu[0], /\[2\] orijinal: «Yaralılar hastaneye kaldırıldı\.» \| altyazı: «Yaralılar xəstəxanaya aparılıb\.»/);
  // Mənası səhv sətir iki dəfə keçmir — video yoxdur (qapı yumşalmır).
  const l2 = [];
  sc = await VS.ssenari(a, sayfa, { env, fetch: cavab(TR, [2]), log: s => l2.push(s), seqmentler: segs, yaziDil: "tr" });
  assert.equal(sc.uygun, false, l2.join(" | "));
  assert.match(sc.sebeb, /^tərcümə ikinci dəfə də yoxlamadan keçmədi — \[2\]/);
  sc = await VS.ssenari(a, sayfa, { env, fetch: cavab([TR[0]]), log: () => {}, seqmentler: segs, yaziDil: "tr" });
  assert.deepEqual([sc.uygun, /hissələrin sayı tutmur \(1\/2\)/.test(sc.sebeb)], [false, true]);
  // Xarici danışıq yoxdursa tərcümə istənmir.
  sc = await VS.ssenari(a, sayfa, { env, fetch: cavab(null), log: () => {} });
  assert.equal(sc.uygun, true);
  assert.equal(sc.tercume, undefined);
});
