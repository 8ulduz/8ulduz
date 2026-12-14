// Video xəbər (sahib, 2026-11-22): .github/scripts/video-xeber.cjs (video) və .github/scripts/sosial-video.cjs (seçim, FB/IG Reels).
// ffmpeg burada işləmir: video planı, ASS yazıları və ffmpeg arqumentləri yoxlanır; real video PR-da sosial-video.yml-də hazırlanır.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs"), path = require("path"), os = require("os");
const V = require("../.github/scripts/video-xeber.cjs");
const SV = require("../.github/scripts/sosial-video.cjs");
const S = require("../.github/scripts/social.cjs");
const root = path.join(__dirname, "..");
const read = f => fs.readFileSync(path.join(root, f), "utf8").replace(/\r\n/g, "\n");

const NOW = Date.parse("2026-11-22T10:00:00Z");   // Bakı vaxtı 14:00
const ago = m => new Date(NOW - m * 60e3).toISOString();
const art = (id, o = {}) => ({ id: id.padEnd(16, "0"), title: `Xəbər ${id}`, summary: "Qısa xülasə.", category: "gundem", lang: "az", source: "APA",
  sourceUrl: `https://apa.az/${id}`, publishedAt: ago(10), alts: [{ source: "Report" }, { source: "Oxu.az" }, { source: "Trend" }], ...o });
const fixture = JSON.parse(read("tests/fixtures/video-xeber.json"));
const cats = [{ slug: "cemiyyet", label: "Cəmiyyət" }, { slug: "gundem", label: "Gündəm" }, { slug: "prezident", label: "Zuğulba Xronikası" }];

test("video: the plan — big headline that fits, full sentences only, captions of at most 3 lines, Baku time, sources", () => {
  const p = V.prepare(fixture, { cats });
  assert.equal(p.label, "CƏMİYYƏT", "bölmə adı böyük hərflə, Azərbaycan qaydası ilə (İ, Ə)");
  assert.equal(p.when, "22 noyabr, 13:14", "Bakı vaxtı (UTC+4)");
  assert.equal(p.source, "Mənbə: Day.Az, Azpolitika.info və daha 11 sayt");
  // Sahib 2026-11-24: «Başlıqları oxumasın»; 2026-11-25: «8ulduz videolarında başlıq oxunmamalı idi» — başlıq ekrandadır, səsdə yoxdur.
  assert.ok(p.quietHead && !p.say.includes(fixture.title) && !p.say.some(x => x.includes(fixture.title)), "başlıq oxunmur");
  assert.deepEqual(p.say.slice(0, -1), p.chunks, "səs izahın birinci altyazısı ilə başlayır");
  // Sahib 2026-11-25: «baxış var, lakin baxanlar hesaba abunə olmurlar» — sonluq sayta yox, abunəyə çağırır; hər növün öz vədi.
  assert.equal(p.say.at(-1), "Abunə olun. Dünyanın səkkiz tərəfindən xəbərlər.", "sonda abunə çağırışı səslənir: «Abunə olun.» ayrıca cümlədir (fasilə ilə)");
  assert.equal(p.say.at(-1), V.abune("xeber").say);
  const fact = V.prepare({ ...fixture, tur: "maraqli", bolme: "Maraqlı" }, { cats });
  assert.equal(fact.say.at(-1), "Abunə olun. Hər gün yeni maraqlı faktlar burada.");
  for (const k of Object.keys(V.ABUNE)) assert.match(V.ABUNE[k].say, /^Abunə olun\. \p{Lu}.*\.$/u, `${k}: çağırış ayrıca cümlədir — səs ondan sonra fasilə verir`);
  assert.equal(fact.label, "BİLİRDİNİZMİ?", "maraqlı videonun nişanı rubrikanın adıdır");
  // Başlıq ən çox 2 sətirdir (sahib, 2026-12-06): tam başlıq iri ölçüdə sığmırsa qısa başlıq; heç biri kəsilmir, ölçü hədlərin içindədir.
  assert.ok([fixture.title, fixture.qisa].includes(p.head.lines.join(" ")), "başlıq kəsilmir");
  assert.ok(p.head.lines.length <= V.BASLIQ.setir && p.head.size >= V.BASLIQ.min && p.head.size <= V.BASLIQ.max, JSON.stringify(p.head));
  for (const l of p.head.lines) assert.ok(V.textWidth(l, p.head.size, "black") <= V.FOOT_W, `sətir sığır: ${l}`);
  assert.equal(p.chunks.join(" "), fixture.summary, "izahın hamısı altyazıdadır, söz itmir");
  for (const c of p.chunks) assert.ok(V.wrap(c, 62, "medium", V.W - 2 * 72 - 32).length <= 3, `altyazı ≤ 3 sətir: ${c}`);
  assert.ok(!p.chunks.some(c => /Ərçivan$/.test(c)), "ad birləşməsi («Ərçivan qəsəbəsindən») bölünmür");
  // Çox uzun başlıq, qısa başlıq yoxdur: kəsilmir, «…» qoyulmur — video hazırlanmır (montaj qapısı, qapiXeta).
  assert.throws(() => V.prepare({ ...fixture, title: "Söz ".repeat(120).trim(), qisa: "" }, { cats }), e => e.qapi === true && /2 sətrə sığmır/.test(e.message));
  assert.throws(() => V.prepare({ ...fixture, title: " " }), /başlıq yoxdur/);
});

test("video: the explanation is cut at whole sentences; a source's «…» tail never reaches the video", () => {
  assert.equal(V.bodyText({ title: "B", summary: "Birinci cümlə tamdır. İkinci cümlə yarımçıq qal..." }), "Birinci cümlə tamdır.");
  assert.equal(V.bodyText({ title: "B", summary: "Yarımçıq…" }), "");
  const many = Array.from({ length: 24 }, (_, i) => `Bu, ${i + 1}-ci tam cümlədir və bir az uzundur.`).join(" ");
  const b = V.bodyText({ title: "B", text: many });
  // Sahib 2026-11-22: «Xəbər uzun olsun biraz», «4-7 cümlədə olsun. uzun da olsun» — 360 → 750 simvol (≈ 5–7 cümlə, 35–45 s).
  assert.ok(b.length <= 750 && b.length > 600 && /\.$/.test(b), `izah ≤ 750 simvol, tam cümlə ilə bitir: ${b.length}`);
  assert.equal(V.bodyText({ title: "Eyni mətn.", summary: "Eyni mətn." }), "", "başlığın təkrarı izah deyil");
  assert.equal(V.bodyText({ title: "B", text: "İzah  <b>var</b>." }), "İzah var.", "HTML təmizlənir");
  assert.deepEqual(V.captionChunks("Prezident İ. Əliyev qəbul edib. Görüş Bakıda olub."), ["Prezident İ. Əliyev qəbul edib.", "Görüş Bakıda olub."], "inisial cümləni bölmür");
});

// Sahib 2026-11-25: «yeni videolarda sətirdən sətrə keçəndə mənasız pauza verir oxunuşda». Altyazının böldüyü cümlə səsdə bir
// mətndir (video_ses.py groups): prepare().davam hansı hissənin əvvəlkinin davamı olduğunu deyir — böyük hərflə başlasa da.
test("video: parts of one sentence split by captions are marked as one breath for the voice (davam)", () => {
  const p = V.prepare(fixture, { cats });
  assert.equal(p.davam.length, p.say.length);
  assert.deepEqual(p.davam, [false, true, false, false], "«…yol-nəqliyyat hadisəsi | nəticəsində…» bir cümlədir");
  assert.deepEqual(V.captionSentences(fixture.summary).flat(), V.captionChunks(fixture.summary), "altyazılar dəyişmir");
  const long = "Məhkəmədə ağır cinayətdə təqsirləndirilən və həbsdə saxlanılan keçmiş məmur Xudat Məmmədovun barəsindəki qərardan şikayət verilib, iş apellyasiya məhkəməsinə göndərilib. Növbəti iclas dekabrda olacaq.";
  const q = V.prepare({ ...fixture, summary: long }, { cats });
  const s = V.captionSentences(long);
  assert.ok(s[0].length > 1, "uzun cümlə bir neçə altyazıdır");
  assert.deepEqual(q.davam, [...s.flatMap(x => x.map((_, j) => j > 0)), false]);
  assert.ok(q.davam.slice(0, -1).some(Boolean) && !q.davam[0] && !q.davam.at(-1), "birinci cümlə və sonluq ayrıca səslənir");
  assert.ok(read(".github/scripts/video-xeber.cjs").includes("davam: p.davam"), "voice() səs hissələrinə davam yazır");
});

test("video: timing — reading speed without voice, the voice's own timing with it, never longer than 59 s", () => {
  const p = V.prepare(fixture, { cats });
  const t = V.timeline(p, null);
  assert.ok(t.duration >= V.MIN_S && t.duration <= V.MAX_S, String(t.duration));
  assert.equal(t.chunks.length, p.chunks.length);
  for (let i = 1; i < t.chunks.length; i++) assert.ok(t.chunks[i].at[0] >= t.chunks[i - 1].at[1], "altyazılar üst-üstə düşmür");
  assert.ok(t.chunks.every(c => c.at[1] - c.at[0] >= 2.4), "hər altyazı oxunacaq qədər qalır");
  assert.ok(t.outro[0] >= t.chunks.at(-1).at[1] && t.duration >= t.outro[1]);
  // Səsli: hissələrin vaxtı səs faylından; səs dərhal (0,35 s) birinci altyazı ilə başlayır — başlıq üçün səssiz an yoxdur
  // (2026-11-25, YouTube Studio: baxanların 60,6%-i ilk saniyələrdə ötürür; ilk saniyə sükutla getmir).
  const parts = p.say.map((_, i) => [i * 3, i * 3 + 2.5]);
  const tv = V.timeline(p, { parts });
  assert.deepEqual(tv.head, [0, 0.35]);
  assert.equal(tv.lead, 0.35);
  assert.deepEqual(tv.chunks[0].at, [0.35, 2.85]);
  assert.equal(tv.voiceCut.outroFrom, 0.35 + (p.say.length - 1) * 3);
  assert.deepEqual(t.head, [0, 0.35], "səssiz planda da birinci altyazı 0,35 s-də başlayır");
  assert.equal(t.chunks[0].at[0], 0.35);
  // Çox uzun səs: sondakı altyazılar düşür, sonluq qalır, video ≤ MAX_S (180 s).
  // (başlıq səsdə yoxdur — hissə bir azdır: 60 s-lik hissələr 180 s-i keçir)
  const slow = V.timeline(p, { parts: p.say.map((_, i) => [i * 60, i * 60 + 59]) });
  assert.ok(slow.duration <= V.MAX_S && slow.chunks.length < p.chunks.length && slow.chunks.length > 0);
  assert.ok(slow.outro[0] < slow.voiceCut.outroFrom, "sonluq səsi sonluğun başlanğıcına sürüşür");
  assert.equal(V.timeline(p, { parts: [[0, 1]] }).voiceCut, null, "hissə sayı uyğun deyilsə səs işlənmir (səssiz plan)");
  // Altyazı ekranda yoxdur (sahib, 2026-12-06: «altyazı ümumiyyətlə olmasın»): hissələrin vaxtı yalnız səs üçündür.
  for (const plan of [t, tv]) assert.equal(V.ass(p, plan).split("\n").filter(l => /^Dialogue: 4,|,Cap,/.test(l)).length, 0, "altyazı yoxdur");
});

test("video: «8ulduz.az» is burned in at the top from the first to the last frame, inside the feed's 4:5 crop", () => {
  const p = V.prepare(fixture, { cats }), t = V.timeline(p, null), a = V.ass(p, t);
  const ev = a.split("\n").filter(l => l.startsWith("Dialogue:"));
  const span = l => l.split(",").slice(1, 3);
  const end = l => span(l)[1];
  const D = `0:00:${String(Math.floor(t.duration)).padStart(2, "0")}.${String(Math.round(t.duration * 100) % 100).padStart(2, "0")}`;
  // Loqo şəkildir (assets/logo-kicik.png, «8ulduz.az» kiçik hərflə; sahib, 2026-11-30); ASS-də onun yerində görünməz nişan sətri (son qapı üçün).
  const az = ev.find(l => l.endsWith(V.BRAND_ASS));
  assert.ok(az && span(az)[0] === "0:00:00.00" && end(az) === D, "loqo sətri 0-dan sona qədər");
  assert.ok(/\\alpha&HFF&\}8ulduz\.az$/.test(az), "ASS-dəki loqo sətri görünməzdir (loqo şəkildir)");
  assert.ok(!ev.some(l => /\}\.az$/.test(l) && !/Ətraflı/.test(l)), "loqonun yanında ayrıca «.az» yazısı yoxdur");
  assert.equal(V.LOGO.file, "assets/logo-kicik.png");
  const png = fs.readFileSync(path.join(__dirname, "..", V.LOGO.file));
  assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [V.LOGO.w, V.LOGO.h], "LOGO ölçüsü faylın ölçüsüdür");
  assert.ok(fs.existsSync(path.join(__dirname, "..", "assets/logo.png")), "köhnə loqo silinmir (sayt və başqa yerlər)");
  const brand = require("../.github/scripts/video-ortuk.cjs").assYazilar(a).find(x => x.stil === "Brand");
  assert.equal(brand?.metn, "8ulduz.az", "son qapı kadrdakı loqonu montajın ASS-indən «8ulduz.az» kimi bizim sayır");
  const bar = ev.find(l => /\\pos\(0,300\)/.test(l));
  assert.ok(bar && span(bar)[0] === "0:00:00.00" && end(bar) === D, "brend zolağı başdan sona");
  assert.ok(ev.some(l => /Ətraflı: \{\\1c&H0AA3F5&\}8ulduz\{\\1c&HFFFFFF&\}\.az$/.test(l)), "sonluqda sayt adı qalır: «Ətraflı: 8ulduz.az»");
  // Abunə çağırışı (sahib, 2026-11-25; 2026-11-26: «abunə ol yazısını elə et üstünə basanda … abunə olsun» — videodakı yazı basılmır):
  // videoda düymə şəkli yoxdur, sonluqda vəd və şəbəkənin öz düyməsini göstərən ipucu (narıncı), altında sayt.
  assert.ok(!/ABUNƏ OL|Style: Sub,/.test(a), "basılmayan «ABUNƏ OL» düyməsi və nişanı yoxdur");
  const hint = ev.find(l => l.endsWith("}Abunə olmaq üçün adımızın yanındakı düyməni basın") || l.includes("}Abunə olmaq üçün"));
  const sec = s => { const [h, m, x] = s.split(":"); return +h * 3600 + +m * 60 + +x; };
  assert.ok(hint && Math.abs(sec(span(hint)[0]) - t.outro[0]) < 0.011 && end(hint) === D && /\\pos\(540,900\).*\\1c&H0AA3F5&/.test(hint), "ipucu sonluqda, ortada, narıncı");
  assert.equal(hint.split("}").pop().replace(/\\N/g, " "), "Abunə olmaq üçün adımızın yanındakı düyməni basın");
  // Vəd (sahib, 2026-11-29): «Dünyanın 8 tərəfindən xəbərlər», 8-dən sonra öz çəkdiyimiz kompas gülü — «kompas işarəsində 4 əsas
  // 4 əlavə 8 istiqamət olmalıdır»; nişan mətnin ~1,6–2 qatı, vəd sətri bir pillə böyük (72). Mətn iki parçadır: «Dünyanın 8» sağ kənarı
  // kompasdan solda, «tərəfindən xəbərlər» sol kənarı kompasdan sağda.
  const ved = ev.find(l => l.endsWith("}Dünyanın 8")), ved2 = ev.find(l => l.endsWith("}tərəfindən xəbərlər"));
  assert.ok(ved && ved2 && span(ved)[0] === span(hint)[0] && span(ved2)[0] === span(hint)[0], "ipucunun üstündə növün vədi");
  const vx = l => { const m = l.match(/\\an([46])\\pos\((\d+),(\d+)\)/); return m && { an: +m[1], x: +m[2], y: +m[3] }; };
  const [v1, v2] = [vx(ved), vx(ved2)];
  assert.ok(v1.an === 6 && v2.an === 4 && v1.y === 730 && v2.y === 730, "«…8» sağa, qalanı sola yapışıq, eyni sətirdə");
  assert.ok([ved, ved2].every(l => l.includes("\\fs72")) && V.KOMPAS.olcu === 72, "vəd sətri 72 (əvvəl 60)");
  // Kompas gülü: 8 şüa — 4 əsas (0°, 90°, 180°, 270°, uzun) və 4 ara (45°, 135°, 225°, 315°, qısa); hər şüa iki üçbucaq.
  const komp = ev.filter(l => /\\an7\\pos\(0,0\)\\fad\(300,0\)\\bord0\\shad0\\1c&H[0-9A-F]{6}&\\p1\}m /.test(l) && span(l)[0] === span(hint)[0]);
  const ucbucaq = komp.flatMap(l => l.split("}")[1].split("{")[0].match(/m [\d.]+ [\d.]+ l [\d.]+ [\d.]+ [\d.]+ [\d.]+/g) || []);
  assert.equal(ucbucaq.length, 16, "8 şüa × 2 yarı");
  const cx = (v1.x + v2.x) / 2, gul = V.kompasGulu(cx, 730);
  const esas = gul.filter(r => r.esas), ara = gul.filter(r => !r.esas);
  assert.deepEqual(esas.map(r => r.bucaq).sort((x, y) => x - y), [0, 90, 180, 270], "4 əsas istiqamət");
  assert.deepEqual(ara.map(r => r.bucaq).sort((x, y) => x - y), [45, 135, 225, 315], "4 ara istiqamət");
  assert.ok(esas.every(r => r.uzun === V.KOMPAS.uzun) && ara.every(r => r.uzun === V.KOMPAS.qisa), "əsas şüalar uzun, ara şüalar qısa");
  // Ara şüalar görünməlidir (koordinator, ilk kadr: «4 guşəli ulduz kimi oxunacaq»): əsasın 60–70%-i, açıq rəngdə (parlaqlıq ≥ 0,85),
  // telefon miqyasında (≈ 0,6) da ≥ 20 px uzun, ≥ 5 px enli; arxada nazik halqa.
  const parlaq = h => (0.2126 * parseInt(h.slice(0, 2), 16) + 0.7152 * parseInt(h.slice(2, 4), 16) + 0.0722 * parseInt(h.slice(4, 6), 16)) / 255;
  assert.ok(V.KOMPAS.qisa >= V.KOMPAS.uzun * 0.6 && V.KOMPAS.qisa <= V.KOMPAS.uzun * 0.7, `ara şüa ${V.KOMPAS.qisa}/${V.KOMPAS.uzun}`);
  assert.ok(parlaq(V.KOMPAS.reng.ara[0]) >= 0.85 && parlaq(V.KOMPAS.reng.ara[1]) >= 0.6, "ara şüalar açıq rəngdədir");
  assert.ok(V.KOMPAS.qisa * 0.6 >= 20 && V.KOMPAS.enQisa * 0.6 >= 5, "telefon miqyasında görünür");
  assert.ok(ev.some(l => span(l)[0] === span(hint)[0] && l.includes(`\\bord2.5\\shad0\\3c&H${V.KOMPAS.reng.halqa.match(/../g).reverse().join("")}&\\1a&HFF&\\p1}`)), "nazik halqa");
  for (const r of gul) for (const y of r.yarilar) assert.ok(ucbucaq.includes(y), `şüa ${r.bucaq}° kadrdadır`);
  // Şimal ucu narıncı (həm açıq, həm kölgəli yarı), qalan əsas şüalar ağ, ara şüalar açıq (ağdan bir ton sönük).
  const sim = gul.find(r => r.bucaq === 0);
  assert.ok(komp.some(l => /\\1c&H0AA3F5&/.test(l) && l.includes(sim.yarilar[0])), "şimal ucu narıncı");
  assert.ok(sim.tip[1] < 730 - 50 && Math.abs(sim.tip[0] - cx) < 1, "şimal yuxarıdadır");
  // Ölçü: diametr 2 × 60 = 120 px — vəd şriftinin (72) ~1,7 qatı; hər tərəfdən mətnə ≥ 15 px boşluq; «8»-dən sonra, ortadan solda.
  assert.ok(2 * V.KOMPAS.uzun >= 1.6 * V.KOMPAS.olcu && 2 * V.KOMPAS.uzun <= 2 * V.KOMPAS.olcu);
  assert.ok(cx - V.KOMPAS.uzun - v1.x >= 15 && v2.x - (cx + V.KOMPAS.uzun) >= 15, `boşluq: ${cx - V.KOMPAS.uzun - v1.x} / ${v2.x - cx - V.KOMPAS.uzun}`);
  assert.ok(cx > 540 - 400 && cx < 540, `kompas «8»-dən sonra, ortadan solda: ${cx}`);
  // Sətir kadrın yan kəsilməsindən (hündür telefonda ~44 px) içəridədir.
  assert.ok(v1.x - V.textWidth("Dünyanın 8", 72, "medium") >= 44 + 20 && v2.x + V.textWidth("tərəfindən xəbərlər", 72, "medium") <= 1080 - 44 - 20);
  assert.ok(!/OutroBig/.test(a), "köhnə sonluq üslubu qalmayıb");
  // ffmpeg: loqo şəkli bütün video boyu (enable/zaman şərti yoxdur), zolağın içində.
  const args = V.ffmpegArgs({ tl: t, assFile: "video.ass", logo: "assets/logo.png", voiceFile: null, out: "o.mp4" });
  const fc = args[args.indexOf("-filter_complex") + 1];
  assert.match(fc, /\[t\]\[lg\]overlay=72:320:format=rgb/);
  assert.ok(!/enable=/.test(fc));
  // Bütün mövqelər lentin 4:5 kəsiyində (y 285…1635) və şəbəkə düymələrindən uzaqda (y ≤ 1480).
  for (const l of ev) {
    const m = l.match(/\\(?:pos|move)\((\d+(?:\.\d+)?),(\d+(?:\.\d+)?)/);
    if (!m || /\\p1/.test(l)) continue;   // fon formaları istisna
    assert.ok(+m[2] >= 300 && +m[2] <= 1480, `y=${m[2]}: ${l.slice(0, 80)}`);
  }
});

test("video: text cannot break the ASS script, and only our own material goes into the video (no third-party media)", () => {
  const p = V.prepare({ ...fixture, title: "Başlıq {\\an8\\pos(0,0)} və C:\\yol", qisa: "", text: "İzah {\\fs200}x\\Ny." }, { cats });
  const ev = V.ass(p, V.timeline(p, null)).split("\n").filter(l => l.startsWith("Dialogue:"));
  const texts = ev.map(l => l.replace(/\{[^}]*\}/g, ""));
  assert.ok(!texts.some(x => /\\an8|\\fs200|\\pos\(0,0\)/.test(x)), "mətndəki { } \\ etiket kimi işləmir");
  // Kartın başlığında rəqəm narıncıdır (vurgu, 2026-11-29): rəng etiketləri arasından mətn yoxlanır.
  assert.ok(texts.some(x => x.replace(/\\N/g, " ").includes("Başlıq (/an8/pos(0,0))")), "mötərizə və «/» ilə əvəz olunur");
  // Girişlər (görüntüsüz video): rəngli fon, saytın loqosu, səs və ya sükut — xəbərin şəkli, X videosu, musiqi yoxdur.
  const t = V.timeline(p, null);
  const inputs = a => a.filter((x, i) => a[i - 1] === "-i");
  assert.deepEqual(inputs(V.ffmpegArgs({ tl: t, assFile: "v.ass", logo: "L.png", voiceFile: null, out: "o.mp4" })),
    [`color=c=0x0B1426:s=1080x1920:r=30:d=${t.duration.toFixed(2)}`, "L.png", "anullsrc=channel_layout=stereo:sample_rate=48000"]);
  assert.deepEqual(inputs(V.ffmpegArgs({ tl: t, assFile: "v.ass", logo: "L.png", voiceFile: "ses.wav", out: "o.mp4" })).slice(1), ["L.png", "ses.wav"]);
  const src = read(".github/scripts/video-xeber.cjs");
  assert.ok(!/imageUrl|\.xv\b|reels\.json|twimg|oz_x/.test(src), "video modulu xəbərin şəklini və X videolarını (reels.json, oz_x) işlətmir; mənbə saytının öz videosu ayrıca moduldan gəlir (video-menbe.cjs, sahibin 2026-11-26 qərarı)");
});

test("video: encoder settings match Facebook/Instagram Reels and TikTok (9:16, H.264 yuv420p, 30 fps, AAC 48 kHz, faststart)", () => {
  const p = V.prepare(fixture, { cats }), t = V.timeline(p, null);
  const a = V.ffmpegArgs({ tl: t, assFile: "v.ass", logo: "L.png", voiceFile: "ses.wav", out: "o.mp4" }), at = k => a[a.indexOf(k) + 1];
  assert.equal(at("-c:v"), "libx264"); assert.equal(at("-pix_fmt"), "yuv420p"); assert.equal(at("-r"), "30"); assert.equal(at("-g"), "60");
  assert.equal(at("-c:a"), "aac"); assert.equal(at("-ar"), "48000"); assert.equal(at("-ac"), "2");
  // Meta Reels spesifikasiyası (developers.facebook.com … ig-user/media, «Reel Specifications»): «MOV or MP4, no edit lists, moov atom
  // at the front», «closed GOP, 4:2:0», 23–60 FPS, AAC 48 kHz. Dovşan videosu (iş 47644201959) hər iki izdə elst daşıyırdı (2026-12-06).
  assert.equal(at("-movflags"), "+faststart+negative_cts_offsets", "moov əvvəldə; ilk kadr edit list-siz 0-da");
  assert.equal(at("-use_editlist"), "0", "edit list yazılmır");
  assert.equal(at("-keyint_min"), "60"); assert.equal(at("-sc_threshold"), "0", "keyframe düz 2 s-dən bir (sabit GOP)");
  assert.equal(at("-profile:v"), "high"); assert.equal(at("-b:a"), "128k");
  assert.ok(a.indexOf("-use_editlist") > a.indexOf("-filter_complex") && a.indexOf("-use_editlist") < a.indexOf("o.mp4"), "çıxış seçimidir (girişdən sonra)");
  assert.equal(at("-t"), t.duration.toFixed(2));
  assert.match(a[a.indexOf("-filter_complex") + 1], /adelay=350:all=1/, "səs dərhal (0,35 s) başlayır: başlıq oxunmur, ilk saniyə sükutla getmir");
  assert.match(a[a.indexOf("-filter_complex") + 1], /loudnorm=I=-16/, "səs səviyyəsi sosial şəbəkə normasında");
  assert.equal(a.at(-1), "o.mp4");
  assert.equal(at("-metadata"), "comment=8ulduz.az", "öz videomuzun nişanı (TikTok yükləyicisi yalnız bunu göndərir)");
  // <çıxış>.json-da xəbərin sahələri (TikTok yükləyicisi oxuyur): own yalnız bu modulun videosunda.
  const s = V.storyFields({ ...fixture, text: "İzah <b>tam</b>." });
  assert.deepEqual(s, { id: fixture.id, own: true, title: fixture.title, summary: fixture.summary, text: "İzah tam.", source: "Day.Az",
    sourceUrl: fixture.sourceUrl, category: "cemiyyet", lang: "az", publishedAt: fixture.publishedAt });
  assert.equal(V.storyFields({ ...fixture, text: "" }).text, fixture.summary, "izah yoxdursa xülasə");
});

test("video: a story that breaks the site's source rule (red line 2) never becomes a video", async () => {
  await assert.rejects(V.render(fixture, path.join(os.tmpdir(), "x.mp4"), { policy: () => "foreign_about_azerbaijan", cats, log: () => {} }), /qaydasından keçmir/);
  await assert.rejects(V.render({ ...fixture, text: "pis izah" }, path.join(os.tmpdir(), "x.mp4"), { policy: a => (a.summary === "pis izah" ? "x" : ""), cats, log: () => {} }), /izah/);
});

test("sosial-video: owner 2026-11-29 — 3–4 videos an hour: every 15-minute window, at most 64 a day; VIDEO_TEZLIK=kohne restores 30 minutes / 30 a day (owner 2026-11-24)", () => {
  assert.deepEqual(SV.options({}), { minSources: 4, maxAgeH: 3, gapMin: 15, perDay: 64, from: 8, to: 23 });
  const st = SV.readState("/yoxdur", NOW), opt = SV.options({});
  assert.equal(SV.due({ ...st, _last: NOW / 1000 - 12 * 60 }, NOW, opt), "", "hər 15 dəqiqəlik pəncərədə video (dözüm 3 dəq)");
  assert.match(SV.due({ ...st, _last: NOW / 1000 - 10 * 60 }, NOW, opt), /10 dəq əvvəl, növbəti 2 dəq/);
  const v = n => Object.fromEntries(Array.from({ length: n }, (_, i) => [`v${i}`, NOW / 1000 - i * 900]));
  assert.equal(SV.due({ ...st, v: v(40) }, NOW, opt), "");
  assert.match(SV.due({ ...st, v: v(64) }, NOW, opt), /24 saatda 64 video/);
  const k = SV.options({ VIDEO_TEZLIK: "kohne" });
  assert.deepEqual([k.gapMin, k.perDay], [30, 30]);
  assert.match(SV.due({ ...st, v: v(30) }, NOW, k), /24 saatda 30 video/);
  assert.equal(SV.due({ ...st, _last: NOW / 1000 - 25 * 60 }, NOW, k), "", "köhnə: 30 dəqiqəlik pəncərə (dözüm 7 dəq)");
});

test("sosial-video: frequency safety — a platform limit answer (2207051, spam, too many, #4/#368) drops the pace to 30 minutes / 30 a day for GERI_SAAT hours and is kept in state", async () => {
  for (const m of ['{"error":{"code":9,"error_subcode":2207051}}', "(#368) The action attempted has been deemed abusive", "Application request limit reached (#4)", "spam"]) assert.ok(SV.GERI_KOD.test(m), m);
  for (const m of ["ProcessingFailedError retriable: false", "HTTP 500", "emal: {\"status\":\"ERROR\"}"]) assert.ok(!SV.GERI_KOD.test(m), m);
  const st = SV.readState("/yoxdur", NOW), opt = SV.options({}), geri = { t: NOW / 1000 - 3600, net: "instagram", sebeb: "2207051" };
  assert.match(SV.due({ ...st, geri, _last: NOW / 1000 - 15 * 60 }, NOW, opt), /növbəti 8 dəq sonra \(sığorta: instagram məhdudiyyəti/);
  const v = Object.fromEntries(Array.from({ length: 30 }, (_, i) => [`v${i}`, NOW / 1000 - i * 1800]));
  assert.match(SV.due({ ...st, geri, v }, NOW, opt), /24 saatda 30 video \(hədd 30\) \(sığorta/);
  assert.equal(SV.due({ ...st, geri: { ...geri, t: NOW / 1000 - 25 * 3600 }, _last: NOW / 1000 - 15 * 60 }, NOW, opt), "", "24 saatdan sonra özü qalxır");
  // Paylaşımda məhdudiyyət cavabı: state.geri yazılır; vəziyyət faylından oxunur.
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "geri-"));
  fs.writeFileSync(path.join(dir, "xeber.json"), JSON.stringify({ id: "g".repeat(16), title: "Sınaq", text: "Mətn.", link: "https://8ulduz.az/", tur: "kanal" }));
  fs.writeFileSync(path.join(dir, "video.mp4"), "v");
  const state = SV.readState("/yoxdur", NOW), logs = [];
  const fetch = async u => (String(u).includes("?fields=access_token") ? { ok: true, status: 200, json: async () => ({ id: "1" }) }   // prepare: səhifə açarı
    : { ok: false, status: 400, json: async () => ({ error: { message: "spam", code: 368 } }), text: async () => "" });
  await SV.paylas({ dir, env: { FB_PAGE_TOKEN: "tok", FB_PAGE_ID: "1", INSTAGRAM: "0" }, now: NOW, state, fetch, log: s => logs.push(s) });
  assert.equal(state.geri?.net, "facebook", logs.join("\n"));
  const f = path.join(dir, "state.json");
  fs.writeFileSync(f, JSON.stringify(state));
  assert.equal(SV.readState(f, NOW).geri.net, "facebook");
});

test("sosial-video: Facebook queue — at most 30 Reels in 24 h (official API limit), strong videos (hot, news, channel, weather) 25 minutes after the last Reels, the rest 40", () => {
  const sec = NOW / 1000, st = { facebook: { a: sec - 30 * 60 } };
  const AZK = { tur: "kanal", title: "Bakıda yağış yolları su altında qoyub" };   // Azərbaycan mövzusu (az-movzu.cjs)
  assert.equal(SV.fbNovbe(st, NOW, AZK, {}), "");
  assert.match(SV.fbNovbe(st, NOW, { tur: "x" }, {}), /son Reels 30 dəq əvvəl, zəif növ — ara 40 dəq/);
  assert.equal(SV.fbNovbe(st, NOW, { tur: "x", qaynar: { say: 6 } }, {}), "", "qaynar hadisə güclüdür");
  assert.match(SV.fbNovbe({ facebook: { a: sec - 10 * 60 } }, NOW, {}, {}), /ara 25 dəq/);
  const dolu = { facebook: Object.fromEntries(Array.from({ length: 30 }, (_, i) => [`f${i}`, sec - 3600 - i * 1800])) };
  assert.match(SV.fbNovbe(dolu, NOW, AZK, {}), /24 saatda 30 Reels \(hədd 30\)/);
  assert.equal(SV.fbNovbe(dolu, NOW, AZK, { VIDEO_TEZLIK: "kohne" }), "", "köhnə qayda: növbə yoxdur");
  assert.equal(SV.fbNovbe(dolu, NOW, AZK, { FB_GUNDE: "40" }), "");
});

test("sosial-video: when a video goes — Baku day hours, 2 hours apart, at most 8 a day (all owner-tunable)", () => {
  // Mexanika 2026-11-24-dək standart olan rəqəmlərlə (120 dəqiqə, gündə 8) yoxlanır.
  const opt = SV.options({ VIDEO_MIN_GAP_MIN: "120", VIDEO_GUNDE: "8" });
  assert.deepEqual(opt, { minSources: 4, maxAgeH: 3, gapMin: 120, perDay: 8, from: 8, to: 23 });
  assert.deepEqual(SV.options({ VIDEO_SAAT: "7-22", VIDEO_MIN_GAP_MIN: "90", VIDEO_GUNDE: "12", SOCIAL_MIN_SOURCES: "3" }), { minSources: 3, maxAgeH: 3, gapMin: 90, perDay: 12, from: 7, to: 22 });
  const st = SV.readState("/yoxdur", NOW);
  assert.equal(SV.due(st, NOW, opt), "");
  assert.match(SV.due(st, Date.parse("2026-11-22T01:00:00Z"), opt), /Bakı vaxtı 5:00/, "gecə video getmir");
  assert.match(SV.due({ ...st, _last: NOW / 1000 - 30 * 60 }, NOW, opt), /30 dəq əvvəl, növbəti 80 dəq/);
  // Pəncərələr 30 dəqiqədən birdir (:17, :47), iş bir-iki dəqiqə gec başlayır: 2026-11-23 23:47-də «119 dəq əvvəl» video ötürüldü,
  // axşamın son pəncərəsi itdi. 10 dəqiqə dözüm: dördüncü pəncərə həmişə keçir, üçüncü (~90 dəq) keçmir.
  const ago = m => ({ ...st, _last: NOW / 1000 - m * 60 });
  assert.equal(SV.due(ago(119), NOW, opt), "", "119 dəqiqə — dördüncü pəncərə, video gedir");
  assert.equal(SV.due(ago(110), NOW, opt), "");
  assert.match(SV.due(ago(109), NOW, opt), /109 dəq əvvəl, növbəti 1 dəq/);
  assert.match(SV.due(ago(92), NOW, opt), /növbəti 18 dəq/, "üçüncü pəncərə gözləyir");
  // Dözüm fasilənin ¼-indən çox deyil: 30 dəqiqəlik fasilə 23 dəqiqədən qısa olmur.
  const o30 = SV.options({ VIDEO_MIN_GAP_MIN: "30" });
  assert.match(SV.due(ago(22), NOW, o30), /növbəti 1 dəq/);
  assert.equal(SV.due(ago(23), NOW, o30), "");
  const v = Object.fromEntries(Array.from({ length: 8 }, (_, i) => [`v${i}`, NOW / 1000 - i * 3600]));
  assert.match(SV.due({ ...st, v }, NOW, opt), /24 saatda 8 video/);
});

const page = body => `<html><head><meta property="og:description" content="${body}"></head><body><p>${body}</p></body></html>`;
// Saxta Gemini (video-ssenari.cjs): rəqəmsiz 6 cümlə + mənbənin son cümləsi. Gemini-siz video hazırlanmır (sahib, 2026-11-22).
const FILLER = ["Layihə sakinlərin rahatlığı üçün nəzərdə tutulub və uzun müddət xidmət göstərəcək.", "Tikinti işləri müasir standartlara uyğun aparılıb.",
  "Ərazidə abadlıq işləri də görülüb və yaşıllıq zolaqları salınıb.", "Yeni obyekt ətraf məhəllələrin sakinləri üçün də əlçatan olacaq.",
  "Rəsmilər bildirib ki, oxşar layihələr digər bölgələrdə də davam etdiriləcək.", "Sakinlər yeni obyektin açılışını müsbət qarşılayıblar."];
const gemini = (url, o) => {
  if (/models\?pageSize/.test(url)) return { ok: true, json: async () => ({ models: [] }) };
  const src = (JSON.parse(o.body).contents[0].parts[0].text.split("Mənbə mətni:\n")[1] || "").trim();
  const text = `${FILLER.join(" ")} ${src.split(/(?<=\.)\s+/).pop()}`;
  return { ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text: JSON.stringify({ uygun: true, text, axtar: [] }) }] } }] }) };
};
const pageFetch = map => async (url, o = {}) => (/generativelanguage\.googleapis\.com/.test(url) ? gemini(url, o)
  : map[url] ? { ok: true, text: async () => map[url] } : { ok: false, text: async () => "" });

// Tamaşaçı marağı (2026-11-26, docs/sosial-video.md «Rəqib təhlili»): ən çox mənbəli xəbər çox vaxt rəsmi tədbirdir və ən az baxılır.
// Sıra mənbə sayı × bölmə əmsalı × zəif mövzu əmsalıdır; mənbə həddi əmsalsızdır; Facebook/Instagram şəkilli postlarının sırası dəyişmir.
test("sosial-video: the video order weighs audience interest (section, weak topics), the source minimum stays unweighted", () => {
  const src = n => Array(n - 1).fill({ source: "X" });
  const opt = { minSources: 4, maxAgeH: 3 };
  const siyaset = art("a1", { title: "Parlament yeni vergi qanununu qəbul edib", category: "siyaset", alts: src(6) });
  const sammit = art("b1", { title: "Bakıda beynəlxalq sammit keçiriləcək", category: "gundem", alts: src(6) });
  const idman = art("c1", { title: "Millimiz Macarıstanı məğlub edib", category: "idman", alts: src(5) });
  const medeniyyet = art("d1", { title: "Tanınmış müğənninin Bakı konserti ləğv olunub", category: "medeniyyet", alts: src(4) });
  const azMenbe = art("e1", { title: "Aktyor yeni filmə çəkilib", category: "medeniyyet", alts: src(3) });
  const prez = art("f1", { title: "Prezident Gəncəyə səfər edib", category: "prezident", alts: [] });
  const all = [siyaset, sammit, idman, medeniyyet, azMenbe, prez];
  // Əmsalsız (Facebook, Instagram şəkilli post): əvvəlki kimi mənbə sayı.
  assert.deepEqual(S.candidates(all, NOW, opt).map(a => a.id[0] + a.id[1]), ["a1", "b1", "c1", "d1", "f1"]);
  // Video (güclü istiqamətlərlə, 2026-11-26): medeniyyet 4×1,4×1,6 (tanınmış müğənni)=8,96; idman 5×1,3×1,3 (millimiz)=8,45;
  // siyaset 6×0,8=4,8; prezident 4×1; sammit (gündəm, zəif) 6×0,6=3,6. 3 mənbəli aktyor yenə düşmür.
  assert.deepEqual(S.candidates(all, NOW, { ...opt, weight: a => SV.cekisi(a) }).map(a => a.id[0] + a.id[1]), ["d1", "c1", "a1", "f1", "b1"]);
  assert.equal(SV.cekisi(art("g1")), 1, "gündəm: əmsal yoxdur");
  assert.equal(SV.cekisi(prez), 1, "prezident bölməsinə əmsal yoxdur");
  assert.equal(SV.cekisi(art("g2", { title: "İl tamam olur: abidə açılıb" })), 0.6, "böyük İ ilə də tanınır");
  assert.equal(SV.cekisi(art("g3", { title: "Sabah hava necə olacaq?" })), 0.6, "gündəlik proqnoz zəif mövzudur");
  assert.ok(Math.abs(SV.cekisi(art("g4", { title: "Ankarada forum", category: "siyaset" })) - 0.48) < 1e-9, "bölmə və zəif mövzu birlikdə");
});

test("sosial-video: picks the biggest story with an explanation, never twice, never the same topic; no key — nothing is made", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "sv-"));
  const out = path.join(dir, "out.txt");
  const old = process.env.GITHUB_OUTPUT;
  process.env.GITHUB_OUTPUT = out;
  try {
    const a = art("a1", { title: "Bakıda yeni metro stansiyası açılıb", alts: Array(8).fill({ source: "X" }) });
    const b = art("b1", { title: "Gəncədə yeni park salınıb" });
    const c = art("c1", { title: "Sumqayıtda yeni məktəb tikilib", alts: Array(5).fill({ source: "Y" }) });
    const f = pageFetch({ [a.sourceUrl]: page("Bakıda yeni metro stansiyası sərnişinlərin istifadəsinə verilib. Stansiyanın tikintisində müasir texnologiyalardan istifadə olunub, platformalar geniş salınıb. Stansiya Xətai rayonundadır."),
      [b.sourceUrl]: page("Gəncədə yeni park salınıb və sakinlərin istifadəsinə verilib. Parkda gəzinti yolları, fəvvarə və oturacaqlar quraşdırılıb, ağaclar əkilib. Parkda uşaq meydançası var.") });
    const logs = [];
    let st = SV.readState("/yoxdur", NOW);
    assert.equal(await SV.sec({ articles: [a], env: {}, now: NOW, state: st, fetch: f, cats, dir, log: s => logs.push(s) }), null);
    assert.ok(logs.some(s => /açar yoxdur/.test(s)) && !fs.existsSync(path.join(dir, "xeber.json")), "açar yoxdursa video hazırlanmır");
    const env = { VIDEO_ACAR: "1", GEMINI_API_KEY: "g", VIDEO_REAL: "0" };
    const x = await SV.sec({ articles: [b, c, a], env, now: NOW, state: st, fetch: f, cats, dir, log: s => logs.push(s) });
    assert.equal(x.id, a.id, "ən çox mənbəli");
    const saved = JSON.parse(fs.readFileSync(path.join(dir, "xeber.json"), "utf8"));
    assert.match(saved.link, /^https:\/\/www\.8ulduz\.az\/a100000000000000\?h=\d{8}$/, "saytdakı xəbərin paylaşma keçidi");
    assert.match(saved.text, /Xətai rayonundadır\.$/);
    assert.equal(saved.bolme, "Gündəm");
    assert.equal(fs.readFileSync(out, "utf8"), "hazir=1\n");
    assert.equal(st._last, NOW / 1000, "seçim videonu sayır: alınmasa da eyni xəbər hər 30 dəqiqədə təkrar hazırlanmır");
    // 2 saat sonra: a getdi, c-nin izahı yoxdur (ötürülür, yadda qalır), b.
    st = { ...st, topics: [{ ...S.topicOf(a, NOW / 1000), posted: NOW / 1000 }] };
    const later = NOW + 121 * 60e3;
    const y = await SV.sec({ articles: [a, b, c].map(r => ({ ...r, publishedAt: new Date(later - 20 * 60e3).toISOString() })), env, now: later, state: st, fetch: f, cats, dir, log: s => logs.push(s) });
    assert.equal(y.id, b.id);
    assert.ok(st.skip[c.id] && logs.some(s => /izah tapılmadı, ötürülür — Sumqayıtda/.test(s)));
    // Eyni hadisə başqa başlıqla (social.cjs mövzu qaydası) video olmur.
    const st2 = SV.readState("/yoxdur", NOW);
    st2.topics.push({ ...S.topicOf(a, NOW / 1000), posted: NOW / 1000 });
    const same = art("d1", { title: "Bakıda yeni metro stansiyası istifadəyə verilib", summary: a.summary, sourceUrl: a.sourceUrl, alts: Array(9).fill({ source: "Z" }) });
    assert.equal(await SV.sec({ articles: [same], env, now: NOW, state: st2, fetch: f, cats, dir, log: s => logs.push(s) }), null);
    assert.ok(logs.some(s => /eyni mövzuda video var/.test(s)));
    // Əl ilə önizləmə (paylaşmadan): fasilə gözləmir, siyahıya yazmır.
    const st3 = { ...SV.readState("/yoxdur", NOW), _last: NOW / 1000 - 60 };
    const z = await SV.sec({ articles: [a], env: { VIDEO_PAYLAS: "0", GEMINI_API_KEY: "g", VIDEO_REAL: "0" }, now: NOW, state: st3, fetch: f, cats, dir, log: () => {} });
    assert.equal(z.id, a.id);
    assert.equal(st3.v[a.id], undefined);
  } finally {
    if (old === undefined) delete process.env.GITHUB_OUTPUT; else process.env.GITHUB_OUTPUT = old;
  }
});

// Meta Graph API-nin saxta cavabları: hər sorğu yazılır.
function meta({ fail = {}, quota = 10, igAccount = "1784" } = {}) {
  const calls = [];
  // Instagram konteynerləri 555, 556, …; yükləməsi rədd olunan konteyner IN_PROGRESS qalır (fail.igGec: server vaxt həddindən sonra
  // emalı bitirib — FINISHED).
  let published = false, igUploads = 0, igContainers = 0, igCaption = "";
  const igRedd = new Set();
  const res = (status, body) => ({ ok: status < 400, status, json: async () => body, text: async () => JSON.stringify(body) });
  const f = async (url, init = {}) => {
    const body = typeof init.body === "string" ? Object.fromEntries(new URLSearchParams(init.body)) : init.body;
    calls.push({ url, method: init.method || "GET", headers: init.headers || {}, body });
    if (/\/1470\?fields=access_token,instagram_business_account/.test(url)) return res(200, { access_token: "PAGEtoken123456", instagram_business_account: igAccount ? { id: igAccount } : undefined, id: "1470" });
    if (/\/1470\/video_reels$/.test(url) && body.upload_phase === "start") return fail.fbStart ? res(400, { error: { message: "no permission PAGEtoken123456" } }) : res(200, { video_id: "777", upload_url: "https://rupload.facebook.com/video-upload/v27.0/777" });
    if (url === "https://rupload.facebook.com/video-upload/v27.0/777") return res(200, { success: true });
    if (/\/1470\/video_reels$/.test(url) && body.upload_phase === "finish") return res(200, { success: true });
    if (/\/777\?fields=status/.test(url)) return res(200, { status: { video_status: "ready" } });
    if (/\/777\/comments$/.test(url)) return fail.comment ? res(403, { error: { message: "(#200) requires pages_manage_engagement" } }) : res(200, { id: "c1" });
    if (/\/1784\/content_publishing_limit/.test(url)) return res(200, { data: [{ quota_usage: quota, config: { quota_total: 100 } }] });
    // Görünmə yoxlaması: hesabın son mediaları (dərcdən sonra IG1 görünür; fail.igGorunmur — görünmür).
    if (/\/1784\/media\?fields=id,permalink/.test(url)) return res(200, { data: published && !fail.igGorunmur ? [{ id: "IG1", permalink: "https://www.instagram.com/reel/IG1/", caption: igCaption, timestamp: new Date().toISOString() }] : [] });
    if (/\/1784\/media$/.test(url)) { igCaption = body.caption; const id = String(555 + igContainers++); return res(200, { id, uri: `https://rupload.facebook.com/ig-api-upload/v27.0/${id}` }); }
    const igUp = url.match(/^https:\/\/rupload\.facebook\.com\/ig-api-upload\/v27\.0\/(\d+)$/);
    if (igUp) return (fail.igUpload > igUploads++)
      ? (igRedd.add(igUp[1]), res(400, { debug_info: { retriable: false, type: "ProcessingFailedError", message: "Request processing failed" } })) : res(200, { success: true, message: "Upload successful." });
    const igSt = url.match(/\/(55\d)\?fields=status_code/);
    if (igSt) return res(200, { status_code: published ? "PUBLISHED" : igRedd.has(igSt[1]) && !fail.igGec ? "IN_PROGRESS" : "FINISHED" });
    if (/\/1784\/media_publish$/.test(url) && (published = true)) return fail.igPublish ? res(400, { error: { code: 2207051, message: "Application request limit reached" } }) : res(200, { id: "IG1" });
    return res(404, { error: { message: "gözlənilməz " + url } });
  };
  return { f, calls };
}
function readyDir() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "svp-"));
  const x = { ...art("e1", { title: "Bakıda yeni metro stansiyası açılıb" }), text: "Stansiya Xətai rayonundadır. Sərnişinlər üçün açıqdır." };
  fs.writeFileSync(path.join(dir, "xeber.json"), JSON.stringify({ ...x, link: S.shareUrl(x) }));
  fs.writeFileSync(path.join(dir, "video.mp4"), Buffer.alloc(4321, 7));
  fs.writeFileSync(path.join(dir, "video.json"), JSON.stringify({ cover_s: 1.5 }));
  return { dir, x };
}
const ENV = { FB_PAGE_ID: "1470", FB_PAGE_TOKEN: "EAAuserTOKEN123456", VIDEO_POLL_MS: "1", VIDEO_FB_WAIT_S: "1", VIDEO_IG_WAIT_S: "1" };

test("sosial-video: Facebook Reels — uploaded straight to Meta (no public file), the post text links to the story, link also as first comment", async () => {
  const { dir, x } = readyDir(), { f, calls } = meta(), state = SV.readState("/yoxdur", NOW), logs = [];
  const r = await SV.paylas({ dir, env: { ...ENV, VIDEO_INSTAGRAM: "0" }, now: NOW, state, fetch: f, log: s => logs.push(s) });
  assert.deepEqual(r, { posted: ["facebook"], failed: [] });
  const start = calls.find(c => c.body?.upload_phase === "start"), up = calls.find(c => c.url.startsWith("https://rupload.facebook.com/video-upload/"));
  const fin = calls.find(c => c.body?.upload_phase === "finish"), com = calls.find(c => /\/comments$/.test(c.url));
  assert.ok(start && up && fin && com && calls.indexOf(start) < calls.indexOf(up) && calls.indexOf(up) < calls.indexOf(fin) && calls.indexOf(fin) < calls.indexOf(com));
  assert.equal(start.body.access_token, "PAGEtoken123456", "istifadəçi açarından alınmış səhifə açarı");
  assert.deepEqual([up.headers.authorization, up.headers.offset, up.headers.file_size], ["OAuth PAGEtoken123456", "0", "4321"]);
  assert.equal(up.body.length, 4321, "fayl birbaşa yüklənir");
  assert.equal(fin.body.video_state, "PUBLISHED");
  assert.ok(fin.body.description.startsWith("Bakıda yeni metro stansiyası açılıb\n\nStansiya Xətai rayonundadır."));
  assert.ok(fin.body.description.includes(`Ətraflı: ${S.shareUrl(x)}`), "Facebook mətnində saytdakı xəbərin keçidi");
  assert.ok(fin.body.description.includes("Dünyanın 8 tərəfindən xəbərlər — səhifəmizi izləyin: https://www.facebook.com/8ulduz.az"), "Facebook mətnində abunə çağırışı (sahib, 2026-11-25)");
  // 2026-11-30: ilk şərhdə keçid + səhifənin birbaşa keçidi ilə abunə çağırışı (hekayədən açılan Reels-dən səhifəyə bir toxunuş).
  assert.equal(com.body.message, `Ətraflı: ${S.shareUrl(x)}

8ULDUZ-u izləyin, vacib xəbəri qaçırmayın: https://www.facebook.com/8ulduz.az`);
  assert.ok(state.facebook[x.id] && state.v[x.id] && state.t[S.titleKey(x)] && state.topics.length === 1);
  // Şərh icazəsi yoxdursa (pages_manage_engagement) post yenə uğurludur, jurnalda səbəb yazılır.
  const m2 = meta({ fail: { comment: true } }), logs2 = [];
  const r2 = await SV.paylas({ dir, env: { ...ENV, VIDEO_INSTAGRAM: "0" }, now: NOW, state: SV.readState("/yoxdur", NOW), fetch: m2.f, log: s => logs2.push(s) });
  assert.deepEqual(r2.posted, ["facebook"]);
  assert.ok(logs2.some(s => /pages_manage_engagement/.test(s)));
});

test("sosial-video: Instagram Reels — resumable upload, waits for FINISHED, caption says «Ətraflı: 8ulduz.az» without a dead link", async () => {
  const { dir, x } = readyDir(), { f, calls } = meta(), state = SV.readState("/yoxdur", NOW);
  const r = await SV.paylas({ dir, env: { ...ENV, VIDEO_FACEBOOK: "0" }, now: NOW, state, fetch: f, log: () => {} });
  assert.deepEqual(r, { posted: ["instagram"], failed: [] });
  const init = calls.find(c => /\/1784\/media$/.test(c.url)), up = calls.find(c => c.url.includes("/ig-api-upload/")), pub = calls.find(c => /media_publish$/.test(c.url));
  assert.equal(init.body.media_type, "REELS"); assert.equal(init.body.upload_type, "resumable"); assert.equal(init.body.thumb_offset, "1500");
  assert.ok(init.body.caption.includes("Dünyanın 8 tərəfindən xəbərlər — abunə olun: @8ulduz.az"), "Instagram mətnində abunə çağırışı: @ad basılır");
  assert.ok(init.body.caption.includes("Ətraflı: 8ulduz.az (sayt keçidi profildədir)") && !/https?:\/\//.test(init.body.caption), "Instagram-da keçid basılmır");
  assert.ok(init.body.caption.startsWith(x.title));
  assert.deepEqual([up.headers.authorization, up.headers.offset, up.headers.file_size], ["OAuth PAGEtoken123456", "0", "4321"]);
  assert.ok(calls.indexOf(up) < calls.findIndex(c => /\/555\?fields=status_code/.test(c.url)) && pub.body.creation_id === "555");
  assert.ok(state.instagram[x.id]);
  // Dərc cavabı 2207051, konteyner isə PUBLISHED: post çıxıb (social.cjs-dəki Instagram xüsusiyyəti).
  const m2 = meta({ fail: { igPublish: true } });
  assert.deepEqual((await SV.paylas({ dir, env: { ...ENV, VIDEO_FACEBOOK: "0" }, now: NOW, state: SV.readState("/yoxdur", NOW), fetch: m2.f, log: () => {} })).posted, ["instagram"]);
  // 24 saatlıq hədd dolubsa yüklənmir; hesab bağlı deyilsə sakitcə ötürülür.
  const m3 = meta({ quota: 100 }), logs = [];
  assert.deepEqual(await SV.paylas({ dir, env: { ...ENV, VIDEO_FACEBOOK: "0" }, now: NOW, state: SV.readState("/yoxdur", NOW), fetch: m3.f, log: s => logs.push(s) }), { posted: [], failed: [] });
  assert.ok(logs.some(s => /hədd dolub/.test(s)) && !m3.calls.some(c => /\/media$/.test(c.url)));
  // Son 10 yer şəkilli postlarındır (2026-11-29): 90/100-də video getmir, 89-da gedir.
  const logs3b = [];
  assert.deepEqual((await SV.paylas({ dir, env: { ...ENV, VIDEO_FACEBOOK: "0" }, now: NOW, state: SV.readState("/yoxdur", NOW), fetch: meta({ quota: 90 }).f, log: s => logs3b.push(s) })).posted, []);
  assert.ok(logs3b.some(s => /hədd dolub: 90\/100 \(son 10 yer şəkilli postlarındır\)/.test(s)), logs3b.join("\n"));
  assert.deepEqual((await SV.paylas({ dir, env: { ...ENV, VIDEO_FACEBOOK: "0" }, now: NOW, state: SV.readState("/yoxdur", NOW), fetch: meta({ quota: 89 }).f, log: () => {} })).posted, ["instagram"]);
  // rupload «ProcessingFailedError» (retriable: false): rədd olunan konteynerin emalı gözlənilir (VIDEO_IG_WAIT_S); FINISHED olmasa yeni
  // konteynerlə, ən çox VIDEO_IG_CEHD (4) cəhd. Saat dondurulub (igSaat): gözləmə real vaxt yemir. Real ölçülər: tests/ig-yukleme.test.cjs.
  const igSaat = () => { let t = 0; return { gozle: async ms => { t += ms; }, indi: () => t }; };
  const igRun = (m, logs = [], extra = {}) => SV.paylas({ dir, env: { ...ENV, VIDEO_FACEBOOK: "0", VIDEO_IG_RETRY_MS: "0", ...extra }, now: NOW, state: SV.readState("/yoxdur", NOW), fetch: m.f, log: s => logs.push(s), igSaat: igSaat() });
  const konteyner = m => m.calls.filter(c => /\/1784\/media$/.test(c.url)).length, yukleme = m => m.calls.filter(c => c.url.includes("/ig-api-upload/")).length;
  const dercId = m => m.calls.find(c => /media_publish$/.test(c.url))?.body.creation_id;
  const m5 = meta({ fail: { igUpload: 1 } }), logs5 = [];
  assert.deepEqual((await igRun(m5, logs5)).posted, ["instagram"]);
  assert.equal(konteyner(m5), 2, "ikinci cəhd yeni konteynerlə");
  assert.equal(dercId(m5), "556", "yüklənmiş konteyner dərc olunur, rədd olunan yox");
  assert.ok(logs5.some(s => /yeni konteynerlə təkrar \(2\/4\)/.test(s) && /konteyner: IN_PROGRESS/.test(s)));
  assert.ok(m5.calls.some(c => /\/555\?fields=status_code/.test(c.url)), "təkrardan əvvəl köhnə konteynerin statusu soruşulur");
  const m7 = meta({ fail: { igUpload: 3 } });
  assert.deepEqual((await igRun(m7)).posted, ["instagram"], "dördüncü cəhddə keçir");
  assert.equal(konteyner(m7), 4);
  assert.equal(dercId(m7), "558");
  const m6 = meta({ fail: { igUpload: 4 } });
  const r6 = await igRun(m6);
  assert.deepEqual([r6.posted, r6.failed, r6.tekrarla], [[], ["instagram"], ["instagram"]], "yüklənmədi — 15 dəq sonra təkrar (video-sonra.cjs → video-yeniden.yml)");
  assert.equal(yukleme(m6), 4, "ən çox dörd cəhd");
  assert.ok(!m6.calls.some(c => /media_publish$/.test(c.url)), "yüklənməmiş konteyner dərc olunmur");
  const m9 = meta({ fail: { igUpload: 2 } });
  const r9 = await igRun(m9, [], { VIDEO_IG_CEHD: "2" });
  assert.deepEqual([r9.posted, r9.failed, r9.tekrarla], [[], ["instagram"], ["instagram"]]);
  assert.equal(yukleme(m9), 2, "VIDEO_IG_CEHD cəhd sayını dəyişir");
  // Server vaxt həddindən sonra emalı bitirib: köhnə konteyner FINISHED — yenidən yüklənmir, o dərc olunur.
  const m8 = meta({ fail: { igUpload: 1, igGec: true } }), logs8 = [];
  assert.deepEqual((await igRun(m8, logs8)).posted, ["instagram"]);
  assert.equal(konteyner(m8), 1);
  assert.equal(yukleme(m8), 1);
  assert.equal(dercId(m8), "555");
  assert.ok(logs8.some(s => /konteyner hazırdır — yenidən yüklənmir/.test(s)));
  const m4 = meta({ igAccount: "" });
  assert.deepEqual(await SV.paylas({ dir, env: { ...ENV, VIDEO_FACEBOOK: "0" }, now: NOW, state: SV.readState("/yoxdur", NOW), fetch: m4.f, log: () => {} }), { posted: [], failed: [] });
});

test("sosial-video: one network failing does not stop the other; tokens never reach the log; no key — no network", async () => {
  const { dir } = readyDir(), { f } = meta({ fail: { fbStart: true } }), logs = [];
  const r = await SV.paylas({ dir, env: ENV, now: NOW, state: SV.readState("/yoxdur", NOW), fetch: f, log: s => logs.push(s) });
  assert.deepEqual([r.posted, r.failed, r.tekrarla], [["instagram"], ["facebook"], ["facebook"]]);
  assert.ok(logs.some(s => /facebook: video alınmadı — başlanğıc: .*no permission \*\*\*/.test(s)), logs.join("\n"));
  assert.ok(!logs.join("\n").includes("PAGEtoken123456") && !logs.join("\n").includes("EAAuserTOKEN123456"));
  assert.deepEqual(SV.networks({}), []);
  assert.deepEqual(SV.networks({ FB_PAGE_ID: "1", FB_PAGE_TOKEN: "t", INSTAGRAM: "0" }).map(n => n.name), ["facebook"], "INSTAGRAM=0 videonu da söndürür");
});

test("sosial-video: the news job starts the video workflow every 3 minutes (2026-11-30: «1-2 dəqiqəyə»; 15-minute windows before, owner 2026-11-29; its cron never fired, 2026-11-22), never twice at once, dispatch only", () => {
  const sh = read(".github/scripts/pipeline.sh");
  const at = sh.indexOf("video_loop() {"), loop = sh.slice(at, sh.indexOf("\n}\n", at));
  assert.ok(at > 0 && loop.includes("slot=$(( ($(date +%s) - 120) / step ))") && loop.includes('step="${VIDEO_LOOP_S:-180}"'), "3 dəqiqəlik pəncərə");
  // Pəncərənin başlanğıcı: 180 saniyədən bir, :02-dən sayılır (cron ehtiyatı :02, :17, :32, :47-dədir) — saatda 20 pəncərə.
  const off = 120, len = 180;
  const t0 = Date.UTC(2026, 10, 29, 18, 0, 0) / 1000, starts = new Set();
  for (let t = t0; t < t0 + 3600; t += 60) starts.add(new Date((Math.floor((t - off) / len) * len + off) * 1000).toISOString().slice(11, 16));
  assert.equal(starts.size, 21);
  assert.ok(["18:02", "18:17", "18:32", "18:47"].every(m => starts.has(m)), "cron dəqiqələri də pəncərənin başlanğıcıdır");
  assert.ok(!loop.includes("1800"), "30 dəqiqəlik pəncərədən rəqəm qalmayıb");
  // Dəqiqədə bir yalnız yerli hesab: sorğu (siyahı, dispatch) yalnız pəncərə dəyişəndə, döngüdə başqa sorğu yoxdur.
  assert.equal(loop.match(/gh_t /g).length, 2, "pəncərədə ən çox iki sorğu: siyahı və dispatch");
  assert.ok(loop.indexOf('if [ "$slot" != "$last" ] && api_icaze 1; then') >= 0 && loop.indexOf('if [ "$slot" != "$last" ] && api_icaze 1; then') < loop.indexOf("gh_t run list") && loop.includes("sleep 60"), "sorğu yalnız yeni pəncərədə");
  assert.ok(loop.includes("gh_t workflow run sosial-video.yml --ref main") && loop.includes('select(.status != "completed"') && loop.includes("--branch main"),
    "yalnız dispatch, main-də gedən iş varsa yox");
  // Dövrə hər saat yenidən başlayır (yaddaşı sıfır): pəncərədə artıq başlamış iş də sayılır (2026-11-23: 04:17 və 04:36).
  assert.ok(loop.includes("start=$(( slot * step + 120 ))") && loop.includes("(.createdAt | fromdateiso8601) >= '\"$start\"'"),
    "eyni pəncərədə ikinci iş yoxdur");
  assert.ok(!/GEMINI|PIXABAY|FB_PAGE|curl |node |python/.test(loop), "açar və şəbəkə işi bu döngüdə yoxdur");
  assert.ok(sh.includes("video_loop &\nVIDEO_PID=$!") && sh.includes('kill "$VIDEO_PID"'));
});

test("sosial-video.yml: separate, read-only workflow; secrets only in the posting step; PR runs render a sample and never post", () => {
  const wf = read(".github/workflows/sosial-video.yml");
  assert.match(wf, /^permissions:\n  contents: read$/m);
  // Yeganə istisna (2026-12-03 auditi, boşluq 6): TikTok çağırışı — tiktok.yml-in sirrsiz «veziyyet» işi token zəncirini şifrəli paket kimi
  // yalnız «tiktok-veziyyet» budağına yazır; icazəni çağıran iş verir. Video işi və digərləri yalnız oxuyur, git push yoxdur.
  const jobs = wf.slice(wf.indexOf("\njobs:\n")).split(/\n  (?=[a-z_-]+:\n)/).slice(1);
  const yazan = jobs.filter(j => /contents: write/.test(j));
  // İkinci istisna (2026-12-09, təcili yolun yarışı): video işi paylaşım kilidini (video-kilid.cjs) yalnız «video-kilid» budağına yazır; kod budağına push yoxdur.
  assert.ok(yazan.length === 2 && yazan.some(j => /^tiktok:\n/.test(j) && j.includes("uses: ./.github/workflows/tiktok.yml")) && yazan.some(j => /^video:\n/.test(j) && j.includes("video-kilid")), "yalnız TikTok çağırışı və kilid yazan video işi");
  assert.ok(!/git push|pages: write/.test(wf), "repoya və sayta yazmır");
  // Açar: «Paylaş» addımında; seçimdə əvvəl yalnız var/yox (VIDEO_ACAR). 2026-11-27-dən seçim addımı açarın özünü də alır — Instagram
  // Business Discovery (kanal videoları, video-kanal.cjs) bizim açarsız işləmir; PR-da (nümunə) verilmir, başqa heç bir addıma getmir.
  assert.equal(wf.match(/secrets\.FB_PAGE_TOKEN/g).length, 4, "açar: VIDEO_ACAR (var/yox), «Xəbər seç» (Business Discovery), «Instagram ön konteyner» (təcili) və «Paylaş»");
  // «Xəbər seç» addımı növbəti addıma qədər (2026-11-27-dən ffmpeg ondan əvvəldir — kadr yoxlaması seçimin içindədir).
  const sa = wf.indexOf("- name: Xəbər seç"), sb = wf.indexOf("\n      - ", sa + 10), secim = wf.slice(sa, sb);
  assert.ok(sa > 0 && sb > sa && wf.indexOf("- name: ffmpeg və şrift") < sa, "ffmpeg seçimdən əvvəldir");
  assert.ok(secim.includes("FB_PAGE_TOKEN: ${{ github.event_name != 'pull_request' && secrets.FB_PAGE_TOKEN || '' }}"), "PR-da seçimə açar getmir");
  // İkinci istisna (2026-12-09, təcili video): «Instagram ön konteyner» — Paylaş-ın ilk yarısı (konteyner yaradır, dərc etmir); yalnız canlı main işində.
  const oa = wf.indexOf("- name: Instagram ön konteyner (təcili, fonda)"), ob = wf.indexOf("\n      - ", oa + 10), on = wf.slice(oa, ob);
  assert.ok(oa > 0 && ob > oa && /github\.event_name != 'pull_request' && github\.ref == 'refs\/heads\/main'/.test(on) && /secrets\.FB_PAGE_TOKEN/.test(on), "ön konteyner yalnız canlı main işində");
  assert.equal((wf.slice(0, sa) + wf.slice(sb, oa) + wf.slice(ob, wf.indexOf("- name: Paylaş"))).match(/secrets\.FB_PAGE_TOKEN/g), null, "başqa addımda açar yoxdur");
  const post = wf.slice(wf.indexOf("- name: Paylaş"), wf.indexOf("- name: Siyahını saxla"));
  assert.match(post, /github\.ref == 'refs\/heads\/main' \|\| github\.event_name == 'pull_request'/);
  assert.match(post, /FB_PAGE_TOKEN: \$\{\{ secrets\.FB_PAGE_TOKEN \}\}/);
  assert.match(wf, /numune tests\/fixtures\/video-xeber\.json video-out/);
  assert.match(wf, /fonts-roboto-unhinted/);
  // Ubuntu güzgüsü cavab verməsə pəncərə itməsin (iş 46424433903): apt-ın öz təkrarı + 3 cəhd gözləmə ilə — video-arxiv.yml-də də.
  for (const f of [wf, fs.readFileSync(path.join(__dirname, "..", ".github", "workflows", "video-arxiv.yml"), "utf8")]) {
    const step = f.slice(f.indexOf("- name: ffmpeg və şrift"), f.indexOf("- name:", f.indexOf("- name: ffmpeg və şrift") + 10));
    assert.match(step, /for n in 1 2 3; do/);
    assert.equal((step.match(/-o Acquire::Retries=3/g) || []).length, 2, "update və install");
    assert.match(step, /&& break/);
    assert.match(step, /sleep \$\(\(n \* 20\)\)/);
    assert.match(step, /\[ "\$n" = 3 \] && \{ echo "::error::[^"]*"; exit 100; \}/, "3 cəhddən sonra addım yenə düşür — səssiz keçmir");
  }
  assert.match(wf, /retention-days: 3/);
  assert.match(wf, /timeout-minutes: 90/, "isti iş (50 dəq; gözləyən iş işin başından 75 dəq-dək) + montaj və paylaşım");
  assert.match(wf, /moov əvvəldə deyil/, "faststart yoxlanır");
  // Sürətli dövrəyə (update.yml/pipeline.sh) toxunmur: video işi oradan çağırılmır. Yeganə istisna — ayrıca fon döngüsü video_loop,
  // o yalnız iş axınını dispatch edir (cron işləmədi, 2026-11-22; yuxarıdakı test). Ondan başqa heç bir yerdə ad çəkilmir.
  const sh = read(".github/scripts/pipeline.sh"), at = sh.indexOf("video_loop() {"), note = sh.lastIndexOf("\n# Video xəbər (sosial-video.yml", at);
  assert.ok(note > 0 && at - note < 1200, "döngünün şərhi düz onun üstündədir");
  const rest = sh.slice(0, note) + sh.slice(sh.indexOf("\n}\n", at)).replace("video_loop &\nVIDEO_PID=$!", "");
  assert.ok(!/sosial-video|video-xeber|video_ses|ffmpeg/.test(rest + read(".github/workflows/update.yml")));
  assert.match(read("docs/sosial-video.md"), /## Sahibin əlavə etməli olduğu icazələr/);
});

// --- Gündəlik hava videosu (video-hava.cjs; sahib, 2026-11-23) -------------------------------------------------------------
const HAVA = JSON.parse(read("tests/fixtures/video-hava.json"));
const APP = require("../.github/scripts/topics.cjs").loadApp(root);
const baku = (d, hm) => Date.parse(`${d}T${hm}:00+04:00`);
const omFetch = (ok = true) => async url => (/api\.open-meteo\.com\/v1\/forecast/.test(url)
  ? (ok ? { ok: true, status: 200, json: async () => HAVA.response } : { ok: false, status: 503, json: async () => ({}) })
  : { ok: false, status: 404, text: async () => "", json: async () => ({}) });

test("sosial-video: the weather video has its own slot — first window after 20:45 Baku, once a day, not counted as a news video (owner-tunable)", () => {
  const ho = SV.havaOptions({});
  assert.deepEqual(ho, { on: true, from: 20 * 60 + 45, to: 23 });
  assert.deepEqual(SV.havaOptions({ HAVA_VAXT: "19:15", VIDEO_SAAT: "8-22" }), { on: true, from: 19 * 60 + 15, to: 22 });
  assert.equal(SV.havaOptions({ HAVA_VAXT: "25:99" }).from, 20 * 60 + 45, "yanlış dəyər — standart");
  const st = SV.readState("/yoxdur", NOW);
  assert.match(SV.havaDue(st, baku("2026-11-24", "20:17"), ho), /20:45–23:59 arası/, "20:17 pəncərəsi xəbərindir");
  assert.equal(SV.havaDue(st, baku("2026-11-24", "20:47"), ho), "", "20:47 pəncərəsi (pipeline.sh :17/:47)");
  assert.equal(SV.havaDue(st, baku("2026-11-24", "23:47"), ho), "", "alınmasa gecəyə qədər hər pəncərədə yenidən");
  assert.match(SV.havaDue(st, baku("2026-11-25", "00:17"), ho), /arası/);
  assert.match(SV.havaDue({ ...st, hava: { "2026-11-24": 1 } }, baku("2026-11-24", "21:17"), ho), /bu günün hava videosu hazırlanıb/);
  assert.match(SV.havaDue(st, baku("2026-11-24", "21:17"), SV.havaOptions({ HAVA_VIDEO: "0" })), /söndürülüb/);
  // Xəbər videosunun fasiləsi və gündəlik həddi hava videosunu saymır.
  assert.equal(SV.due({ ...st, hava: { "2026-11-24": baku("2026-11-24", "20:47") / 1000 } }, baku("2026-11-24", "21:17"), SV.options({})), "");
  assert.deepEqual(SV.bakuClock(Date.parse("2026-11-24T20:30:00Z")), { day: "2026-11-25", min: 30, h: 0 }, "Bakı günü UTC+4 ilə");
});

test("sosial-video: in its window the run makes the weather video (the news waits one window); Open-Meteo down — the news goes", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "svh-")), out = path.join(dir, "out.txt"), old = process.env.GITHUB_OUTPUT;
  process.env.GITHUB_OUTPUT = out;
  try {
    const now = Date.parse(HAVA.now), env = { VIDEO_ACAR: "1", HAVA_WAIT_MS: "0" }, logs = [];
    const st = SV.readState("/yoxdur", now), last = st._last;
    const x = await SV.sec({ articles: [], env, now, state: st, fetch: omFetch(), cats, dir, app: APP, policy: a => APP.policyViolation(a), log: s => logs.push(s) });
    assert.equal(x.tur, "hava"); assert.equal(x.id, "hava-2026-11-25");
    assert.equal(fs.readFileSync(out, "utf8"), "hazir=1\ntur=hava\n");
    const saved = JSON.parse(fs.readFileSync(path.join(dir, "xeber.json"), "utf8"));
    assert.equal(saved.title, "Hava proqnozu, 25 noyabr: Bakıda güclü külək, +7°…+14°");
    assert.equal(saved.link, "https://8ulduz.az/bolme/hava/");
    assert.ok(!saved.klipler, "görüntü açarı yoxdur — brend fonu");
    assert.equal(st.hava["2026-11-24"], now / 1000, "gündə bir: seçim günü sayır");
    assert.equal(st._last, last, "xəbər videosunun fasiləsi dəyişmir");
    assert.deepEqual(st.v, {});
    // Eyni gün yenidən: hava yox, xəbər yolu (lent boşdur).
    fs.writeFileSync(out, "");
    assert.equal(await SV.sec({ articles: [], env, now: now + 30 * 60e3, state: st, fetch: omFetch(), cats, dir, app: APP, log: s => logs.push(s) }), null);
    assert.ok(logs.some(s => /bu günün hava videosu hazırlanıb/.test(s)) && logs.some(s => /uyğun xəbər yoxdur/.test(s)));
    // Open-Meteo cavab vermir: xəbərdarlıq, gün sayılmır (növbəti pəncərədə yenidən), bu pəncərədə xəbər yolu.
    const st2 = SV.readState("/yoxdur", now), logs2 = [];
    assert.equal(await SV.sec({ articles: [], env, now, state: st2, fetch: omFetch(false), cats, dir, app: APP, log: s => logs2.push(s) }), null);
    assert.ok(logs2.some(s => /::warning::hava videosu alınmadı — Open-Meteo cavab vermədi \(HTTP 503\)/.test(s)), logs2.join("\n"));
    assert.ok(!st2.hava["2026-11-24"] && logs2.some(s => /uyğun xəbər yoxdur/.test(s)));
    // Əl ilə: tur=hava — vaxt gözləmədən (önizləmə, siyahıya yazmır); tur=xeber — pəncərədə də yalnız xəbər.
    const st3 = SV.readState("/yoxdur", NOW);
    const y = await SV.sec({ articles: [], env: { VIDEO_PAYLAS: "0", VIDEO_TUR: "hava", HAVA_WAIT_MS: "0" }, now: baku("2026-11-24", "12:00"), state: st3, fetch: omFetch(), cats, dir, app: APP, log: () => {} });
    assert.equal(y.tur, "hava"); assert.deepEqual(st3.hava, {});
    const logs4 = [];
    assert.equal(await SV.sec({ articles: [], env: { ...env, VIDEO_TUR: "xeber" }, now, state: SV.readState("/yoxdur", now), fetch: omFetch(), cats, dir, app: APP, log: s => logs4.push(s) }), null);
    assert.ok(!logs4.some(s => /hava/.test(s)));
    // Paylaşma rejimində əl ilə ikinci dəfə (eyni gün) — getmir.
    const logs5 = [];
    assert.equal(await SV.sec({ articles: [], env: { ...env, VIDEO_TUR: "hava" }, now, state: st, fetch: omFetch(), cats, dir, app: APP, log: s => logs5.push(s) }), null);
    assert.ok(logs5.some(s => /artıq paylaşılıb/.test(s)));
  } finally {
    if (old === undefined) delete process.env.GITHUB_OUTPUT; else process.env.GITHUB_OUTPUT = old;
  }
});

test("sosial-video: weather post text — the weather page link, Open-Meteo CC BY 4.0 credit, footage credit, weather tags; kept out of the news list", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "svhp-"));
  await SV.havaHazirla({ raw: HAVA.response, app: APP, now: Date.parse(HAVA.now), state: SV.readState("/yoxdur", NOW), env: {}, dir, post: false, footage: false, log: () => {} });
  const x = { ...JSON.parse(fs.readFileSync(path.join(dir, "xeber.json"), "utf8")), goruntu: [{ p: "Pixabay", id: 1 }], goruntuMenbe: "Pixabay" };
  fs.writeFileSync(path.join(dir, "xeber.json"), JSON.stringify(x));
  fs.writeFileSync(path.join(dir, "video.mp4"), Buffer.alloc(4321, 7));
  fs.writeFileSync(path.join(dir, "video.json"), JSON.stringify({ cover_s: 1.5 }));
  assert.equal(x.source,"8ULDUZ");
  assert.equal(x.sourceUrl,"https://8ulduz.az/bolme/hava/");
  assert.equal(APP.policyViolation(x),false);
  assert.ok(APP.policyViolation({...x,sourceUrl:"https://azadliq.org/test"}));
  const fb = SV.fbText(x), ig = SV.igText(x);
  // Abunə çağırışı (sahib, 2026-11-25): keçid sətrindən sonra, növün vədi ilə; Instagram-da @ad, Facebook-da «səhifəmizi izləyin».
  assert.ok(fb.includes("Hava proqnozu hər gün — səhifəmizi izləyin: https://www.facebook.com/8ulduz.az") && ig.includes("Hava proqnozu hər gün — abunə olun: @8ulduz.az"));
  assert.ok(fb.startsWith(`${x.title}\n\nSabah, 25 noyabr, çərşənbə, hava belə olacaq.`));
  assert.ok(fb.includes("\n\nƏtraflı: https://8ulduz.az/bolme/hava/\n\n"), "Facebook: keçid mətndədir");
  for (const t of [fb, ig]) {
    assert.ok(t.includes("Hava məlumatı: Open-Meteo.com, model proqnozu (CC BY 4.0). Rəsmi proqnozu Milli Hidrometeorologiya Xidməti verir.\nGörüntü: Pixabay"));
    assert.ok(/#havaproqnozu #hava #Bakı #8ulduz #Azərbaycan( #video)?$/.test(t), t.slice(-80));
    assert.ok(!t.includes("#xəbərlər"));
  }
  assert.ok(ig.includes("Ətraflı: 8ulduz.az (sayt keçidi profildədir)") && !/https?:\/\//.test(ig), "Instagram-da keçid basılmır");
  const { f, calls } = meta(), state = SV.readState("/yoxdur", NOW);
  const r = await SV.paylas({ dir, env: ENV, now: Date.parse(HAVA.now), state, fetch: f, log: () => {} });
  assert.deepEqual(r, { posted: ["facebook", "instagram"], failed: [] });
  assert.equal(calls.find(c => c.body?.upload_phase === "finish").body.description, fb);
  assert.ok(state.facebook["hava-2026-11-25"] && state.instagram["hava-2026-11-25"]);
  assert.deepEqual([state.v, state.t, state.topics], [{}, {}, []], "xəbər videosunun siyahısına (fasilə, hədd, mövzu) düşmür");
  assert.equal(state.hava["2026-11-24"], Date.parse(HAVA.now) / 1000);
  // Seçim 23:47-də, paylaşma 00:00-dan sonra (2026-11-29 auditi): seçim günü yazılır, növbəti günün hava videosu ötürülmür.
  const hx = JSON.parse(fs.readFileSync(path.join(dir, "xeber.json"), "utf8"));
  assert.equal(hx.gun, "2026-11-24", "seçim günü xeber.json-da");
  fs.writeFileSync(path.join(dir, "xeber.json"), JSON.stringify({ ...hx, gun: "2026-11-24" }));
  const late = SV.readState("/yoxdur", NOW), m2 = meta();
  await SV.paylas({ dir, env: ENV, now: Date.parse("2026-11-24T20:05:00Z"), state: late, fetch: m2.f, log: () => {} });
  assert.deepEqual(Object.keys(late.hava), ["2026-11-24"], "Bakı 00:05 — yenə seçim günü");
});

test("sosial-video.yml: the weather video — PR renders both samples; same check, artifact and TikTok/YouTube jobs; previews never write the list", () => {
  const wf = read(".github/workflows/sosial-video.yml");
  // 2026-11-24: üçüncü nümunə — maraqlı video (video-maraqli.cjs; sahib: «əsas odur onlar kimi sən də tap o cür maraqlı videolar»).
  assert.ok(wf.includes(`tur: \${{ fromJSON(github.event_name == 'pull_request' && '["xeber","hava","maraqli"]' || '["avto"]') }}`));
  assert.match(wf, /numune-maraqli tests\/fixtures\/video-maraqli\.json video-out/);
  assert.ok(/            \.github\/scripts\/video-maraqli\.cjs\n/.test(wf) && /            tests\/fixtures\/video-maraqli\.json\n/.test(wf), "sparse-checkout: maraqlı");
  assert.ok(/      - \.github\/scripts\/video-maraqli\.cjs\n/.test(wf) && /      - tests\/fixtures\/video-maraqli\.json\n/.test(wf), "PR yolları: maraqlı");
  assert.match(wf, /m\.kind !== "maraqli"/, "maraqlı videonun müqaviləsi yoxlanır");
  assert.ok(wf.includes("MARAQLI_GUNDE: ${{ vars.MARAQLI_GUNDE }}") && wf.includes("MARAQLI_VIDEO: ${{ vars.MARAQLI_VIDEO }}"));
  assert.match(wf, /numune-hava tests\/fixtures\/video-hava\.json video-out/);
  assert.match(wf, /node \.github\/scripts\/video-hava\.cjs video-out\/xeber\.json video-out\/video\.mp4/);
  assert.ok(/            \.github\/scripts\/video-hava\.cjs\n/.test(wf) && /            tests\/fixtures\/video-hava\.json\n/.test(wf), "sparse-checkout");
  assert.ok(/      - \.github\/scripts\/video-hava\.cjs\n/.test(wf) && /      - tests\/fixtures\/video-hava\.json\n/.test(wf), "PR yolları");
  assert.match(wf, /options: \[avtomatik, hava, xeber, maraqli, dunya, x, kanal, hesab, kino\]/);   // dunya: dünya videosu (2026-11-26, video-dunya.cjs); kanal: 2026-11-27, video-kanal.cjs
  assert.ok(wf.includes("name: ${{ matrix.tur == 'avto' && 'video-xeber' || format('video-{0}', matrix.tur) }}"), "main-də artefakt video-xeber (tiktok.yml, youtube.yml)");
  assert.equal((wf.match(/artifact: video-xeber/g) || []).length, 2);
  assert.ok(wf.includes("OPEN_METEO_API_KEY: ${{ secrets.OPEN_METEO_API_KEY }}"));
  assert.match(wf, /m\.kind !== "hava"/, "hava videosunun müqaviləsi yoxlanır");
  // Önizləmə öz növbəsində: paylaşmanı gözlətmir; siyahını yazmır.
  // Canlı işlər üst-üstə düşür (növbə — video-durum.cjs); VIDEO_NOVBE=0 — bir növbə «main».
  assert.ok(wf.includes("group: sosial-video-${{ (github.event_name == 'pull_request' || (github.event_name == 'workflow_dispatch' && !inputs.paylas)) && github.ref || ((vars.VIDEO_NOVBE || '1') == '0' && 'main' || github.run_id) }}"));
  assert.ok(wf.slice(wf.indexOf("- name: Siyahını saxla")).includes("        if: always() && github.event_name != 'pull_request' && (github.event_name != 'workflow_dispatch' || inputs.paylas) && (vars.VIDEO_NOVBE || '1') == '0'\n"));
  for (const n of ["- name: Seçimin nüsxəsi\n", "- name: Seçimi saxla\n", "- name: Vəziyyət fərqi\n"]) {
    assert.ok(wf.slice(wf.indexOf(n)).split("\n").find(l => l.startsWith("        if: ")).includes("github.event_name != 'pull_request' && (github.event_name != 'workflow_dispatch' || inputs.paylas)"), `${n.trim()}: önizləmə və PR siyahını yazmır`);
  }
  // Pəncərə qaydası (PR 303) dəyişmir: hava videosu eyni dispatch-lə, ayrıca döngü yoxdur.
  assert.ok(!/hava/i.test(read(".github/scripts/pipeline.sh").match(/video_loop\(\) \{[\s\S]*?\n\}\n/)[0]));
});

// Sahib 2026-11-25: «8ulduz videolarında başlıq oxunmamalı idi». Xəbər və maraqlı videoda (prepare: quietHead) başlıq yalnız ekrandadır;
// hava videosunun birinci hissəsi başlıq deyil, giriş cümləsidir («Sabah, … hava belə olacaq.») — o, əvvəlki kimi oxunur.
test("video: the headline is shown, never voiced; the weather video's spoken intro keeps its place", () => {
  const p = V.prepare(fixture, { cats });
  const parts = p.say.map((_, i) => [i * 2, i * 2 + 1.8]);
  const tl = V.timeline(p, { parts });
  assert.equal(tl.chunks.length, p.chunks.length, "hər altyazının öz səsi var, başlığa səs hissəsi ayrılmır");
  const a = V.ass(p, tl);
  assert.ok(a.split("\n").some(l => /^Dialogue: 3,0:00:00\.00,/.test(l) && l.replace(/\{[^}]*\}/g, "").includes(p.head.lines[0])), "başlıq birinci kadrdan ekrandadır");
  const hava = { say: ["Sabah, 26 noyabr, cümə axşamı, hava belə olacaq.", "Bakıda hava buludlu olacaq.", "Ətraflı."], chunks: ["Bakıda hava buludlu olacaq."] };
  const th = V.timeline(hava, { parts: [[0, 3], [3, 5], [5, 7]] });
  assert.deepEqual(th.head, [0.35, 3.35], "hava videosu: giriş cümləsi oxunur (başlıq deyil)");
  assert.equal(th.lead, 0.35);
  assert.deepEqual(th.chunks[0].at, [3.35, 5.35]);
  const src = read(".github/scripts/video-ssenari.cjs");
  assert.ok(src.includes("başlıq ekranda yazılır, oxunmur") && !src.includes("ayrıca oxunur"), "diktor mətni başlığın oxunduğunu güman etmir");
});

// Gecə və fasilədə ffmpeg qurulmur (2026-11-29 auditi): «Vaxtdır?» seçimin özünün qaydası ilə (havaDue + due) qərar verir.
test("sosial-video: the cheap «is it time?» check skips ffmpeg only when neither the weather nor the news video is due", () => {
  const at = (d, hm) => Date.parse(`${d}T${hm}:00+04:00`);
  const empty = SV.readState("/yoxdur", NOW);
  assert.equal(SV.vaxtLazim(empty, at("2026-11-29", "03:00"), {}), false, "gecə: heç nə");
  assert.equal(SV.vaxtLazim(empty, at("2026-11-29", "10:00"), {}), true, "gündüz, fasilə keçib");
  const recent = { ...empty, _last: Math.floor(at("2026-11-29", "10:00") / 1000) };
  assert.equal(SV.vaxtLazim(recent, at("2026-11-29", "10:05"), {}), false, "5 dəq əvvəl video getdi: fasilə");
  assert.equal(SV.vaxtLazim(recent, at("2026-11-29", "21:00"), {}), true, "hava videosunun vaxtı");
  assert.equal(SV.vaxtLazim({ ...recent, hava: { "2026-11-29": 1 } }, at("2026-11-29", "10:05"), {}), false);
  for (const env of [{ VIDEO_TUR: "hava" }, { VIDEO_XEBER: "abc" }, { VIDEO_PAYLAS: "0" }]) assert.equal(SV.vaxtLazim(empty, at("2026-11-29", "03:00"), env), true, JSON.stringify(env));
  const wf = fs.readFileSync(path.join(__dirname, "..", ".github/workflows/sosial-video.yml"), "utf8");
  assert.match(wf, /- name: ffmpeg və şrift\n\s+if: steps\.vaxt\.outputs\.lazim != 'yox'/);
  assert.match(wf, /- name: Vaxtdır\?\n\s+id: vaxt\n\s+if: github\.event_name != 'pull_request'/);
  // ffmpeg qurulmayıbsa seçim heç işləmir: kadr yoxlaması ffmpeg-siz «yoxlanmadı — video gedir» yoluna düşməsin (qan qadağası).
  assert.match(wf, /VIDEO_LAZIM: \$\{\{ steps\.vaxt\.outputs\.lazim \}\}/);
  assert.match(fs.readFileSync(path.join(__dirname, "..", ".github/scripts/sosial-video.cjs"), "utf8"), /if \(cmd === "sec"\) \{[\s\S]{0,400}process\.env\.VIDEO_LAZIM === "yox"\) \{[^\n]*return; \}/);
});

// 2026-11-30 (sahib: «1-2 dəqiqəyə»): ölçü, 104 video — «Paylaş» median 89 s: Facebook (~37 s: yükləmə, emal, şərh) bitməmiş Instagram
// başlamırdı. İndi şəbəkələr eyni anda; nəticə siyahıya şəbəkələrin sırası ilə düşür. VIDEO_PAYLAS_PARALEL=0 — ardıcıl.
test("sosial-video: Facebook and Instagram are posted at the same time — Instagram's container is made before Facebook finishes; the result keeps the network order", async () => {
  const { dir, x } = readyDir(), { f, calls } = meta(), state = SV.readState("/yoxdur", NOW);
  const r = await SV.paylas({ dir, env: ENV, now: NOW, state, fetch: f, log: () => {} });
  assert.deepEqual(r, { posted: ["facebook", "instagram"], failed: [] });
  const igInit = calls.findIndex(c => /\/1784\/media$/.test(c.url)), fbFin = calls.findIndex(c => c.body?.upload_phase === "finish");
  assert.ok(igInit >= 0 && fbFin >= 0 && igInit < fbFin, "Instagram Facebook-u gözləmir");
  assert.ok(state.facebook[x.id] && state.instagram[x.id]);
  const m0 = meta();
  assert.deepEqual((await SV.paylas({ dir, env: { ...ENV, VIDEO_PAYLAS_PARALEL: "0" }, now: NOW, state: SV.readState("/yoxdur", NOW), fetch: m0.f, log: () => {} })).posted, ["facebook", "instagram"]);
  assert.ok(m0.calls.findIndex(c => /\/1784\/media$/.test(c.url)) > m0.calls.findIndex(c => /\/comments$/.test(c.url)), "ardıcıl: Instagram Facebook-dan sonra");
});

// İsti iş (koordinator, 2026-11-30; sahib: «real kadrlı videolar… 1 dəqiqəyə»). Ölçü (104 video): işin başından Instagram-a median 347 s,
// ~70 s-i hər işdə quraşdırma idi; namizəd işin özünü gözləyirdi.
test("isti iş: only for the live automatic pick; it waits for the gap's end inside its time, not for night or the daily limit; installs come before the pick", () => {
  assert.deepEqual(SV.istiOptions({}), { on: false, s: 600, addim: 30 });
  assert.deepEqual(SV.istiOptions({ VIDEO_ISTI: "1", VIDEO_ISTI_S: "600", VIDEO_ISTI_ADDIM_S: "1" }), { on: true, s: 600, addim: 5 });
  const gun = Date.parse("2026-11-30T10:00:00Z"), env = { VIDEO_ISTI: "1" };   // Bakı 14:00
  assert.equal(SV.gozle({ _last: gun / 1000 - 5 * 60, v: {} }, gun, env), 420, "fasilə 7 dəqiqəyə bitir (15 dəq, pəncərə dəqiqəsinin tolerantlığı ilə 12)");
  assert.equal(SV.gozle({ _last: 0, v: {} }, gun, env), 0);
  const gece = Date.parse("2026-11-30T21:00:00Z");   // Bakı 01:00
  assert.equal(SV.gozle({ _last: 0, v: {} }, gece, env), null, "gecə — isti iş gözləmir");
  const dolu = { _last: 0, v: Object.fromEntries(Array.from({ length: 64 }, (_, i) => [`v${i}`, gun / 1000 - 3600])) };
  assert.equal(SV.gozle(dolu, gun, env), null, "gündəlik hədd — gözləmir");
  // «Vaxtdır?»: isti işdə fasilə bitməmiş də olsa iş hazırlanır; isti iş söndürüləndə yox.
  const logs = [], st = { _last: gun / 1000 - 5 * 60, v: {}, hava: { "2026-11-30": 1 } };
  assert.equal(SV.vaxtLazim(st, gun, env, s => logs.push(s)), true);
  assert.ok(logs.some(s => /isti iş: hazırlanır, 420 s sonra yoxlamağa başlayır/.test(s)), logs.join(" | "));
  assert.equal(SV.vaxtLazim(st, gun, {}, () => {}), false);
  // İş axını: Python, səs və dinləmə modelləri seçimdən əvvəl; isti iş yalnız cron və girişsiz dispatch-də.
  const wf = read(".github/workflows/sosial-video.yml"), sec = wf.indexOf("- name: Xəbər seç");
  for (const n of ["uses: actions/setup-python@", "- name: Səs modelinin keşi", "- name: Dinləmə modelinin keşi", "- name: Səs modeli"]) {
    const i = wf.indexOf(n);
    assert.ok(i > wf.indexOf("- name: ffmpeg və şrift") && i < sec, n);
    assert.match(wf.slice(i, wf.indexOf("\n      - ", i + 5)), /if: steps\.vaxt\.outputs\.lazim != 'yox'/, n);
  }
  assert.equal((wf.match(/VIDEO_ISTI: \$\{\{ \(github\.event_name == 'schedule' \|\| \(github\.event_name == 'workflow_dispatch' && inputs\.paylas && \(inputs\.tur == '' \|\| inputs\.tur == 'avtomatik'\) && inputs\.xeber == ''\)\) && \(vars\.VIDEO_ISTI \|\| '1'\) != '0' && '1' \|\| '0' \}\}/g) || []).length, 2, "«Vaxtdır?» və «Xəbər seç»");
  assert.ok(!/pull_request/.test(wf.match(/VIDEO_ISTI: [^\n]+/)[0]), "PR-da isti iş yoxdur");
});

// Gündəlik sayğac (sahib, 2026-11-30: «real kadrlı videolar… 90 faizdən çox… 1 dəqiqəyə»): lentdə real kadrlı video payı və gecikmə.
test("gündəlik sayğac: the share of real-footage videos in the feed (hava video and cards are not) and the latency per kind from the window journal", async () => {
  const QH = require("../.github/scripts/qaynar-hesabat.cjs"), sec = NOW / 1000;
  const state = { pn: {
    [sec - 600]: { n: ["facebook", "instagram"], tur: "kanal", g: 600, ga: 120, gn: 420, gh: 60 }, [sec - 1200]: { n: ["instagram"], tur: "xeber", q: 1, g: 300 },
    [sec - 1800]: { n: ["instagram"], tur: "x", g: 5400 }, [sec - 2400]: { n: ["facebook", "instagram"], tur: "hava", g: 60 },
    [sec - 3000]: { n: [], s: "namizəd yoxdur" }, [sec - 90000]: { n: ["instagram"], tur: "kanal", g: 60 } } };
  const L = QH.lentPayi(state, NOW, { instagram: 5, facebook: 4 }).join("\n");
  assert.match(L, /\| Instagram \| 5 \| 3 \| 60% ⚠ \| 1 \| 1 \|/);
  assert.match(L, /\| Facebook \| 4 \| 1 \| 25% ⚠ \| 1 \| 2 \|/);
  assert.match(QH.lentPayi(state, NOW, { instagram: null }).join("\n"), /\| Instagram \| oxunmadı \| 3 \|/);
  const G = QH.gecikme(state, NOW).join("\n");
  assert.match(G, /\| qaynar \| 1 \| 5 \| 5 \| 5 \| — \| — \| — \|/);
  assert.match(G, /\| kanal \| 1 \| 10 \| 10 \| 10 \| 2\.0 \| 7\.0 \| 1\.0 \|/, "24 saatdan köhnə sayılmır; hissələr dəqiqə ilə");
  assert.match(G, /\| x \| 1 \| 90 \| 90 \| 90 \|/);
  assert.ok(!/hava/.test(G), "hava videosu hadisə deyil");
  // paylas gecikməni yazır (dərcdən platformaya, saniyə).
  const { dir } = readyDir(), st = SV.readState("/yoxdur", NOW);
  await SV.paylas({ dir, env: { ...ENV, VIDEO_INSTAGRAM: "0" }, now: NOW, state: st, fetch: meta().f, log: () => {} });
  const e = Object.values(st.pn)[0], x = JSON.parse(fs.readFileSync(path.join(dir, "xeber.json"), "utf8"));
  assert.equal(e.g, Math.round(NOW / 1000 - Date.parse(x.publishedAt) / 1000));
  // Hesabat: lentin sayı API-dən (səhifə açarı ilə, son 24 saat).
  const asked = [];
  const r = await QH.lentSay({ FB_PAGE_ID: "1470", FB_PAGE_TOKEN: "u" }, async u => { asked.push(String(u)); const s = String(u);
    return { json: async () => (/fields=access_token/.test(s) ? { access_token: "p", instagram_business_account: { id: "1784" } } : /\/posts/.test(s) ? { data: [{ id: 1 }, { id: 2 }] }
      : { data: [{ timestamp: new Date(NOW - 3600e3).toISOString() }, { timestamp: new Date(NOW - 90000e3).toISOString() }] }) }; }, NOW);
  assert.deepEqual(r, { facebook: 2, instagram: 1 });
  assert.ok(asked.slice(1).every(u => /access_token=p/.test(u)), "səhifə açarı ilə");
});

// Kodlama sürəti (koordinator, 2026-11-30: real kadrlı video «1 dəqiqəyə»; video-material ölçüsü, iş 46493010771): x264 veryfast —
// medium-dən ~2 dəfə tez, SSIM ≥ 0,992, fayl böyümür. VIDEO_PRESET dəyişir; tanınmayan dəyər standarta qayıdır.
test("encode: x264 veryfast by default (twice as fast as medium, same quality class); VIDEO_PRESET overrides, junk is ignored", () => {
  const p = V.prepare(fixture, {}), tl = V.timeline(p, null);
  const pre = env => {
    const o = process.env.VIDEO_PRESET;
    if (env == null) delete process.env.VIDEO_PRESET; else process.env.VIDEO_PRESET = env;
    try { const a = V.ffmpegArgs({ tl, assFile: "v.ass", logo: "L.png", out: "o.mp4" }); return a[a.indexOf("-preset") + 1]; }
    finally { if (o == null) delete process.env.VIDEO_PRESET; else process.env.VIDEO_PRESET = o; }
  };
  assert.equal(pre(null), "veryfast");
  assert.equal(pre("medium"), "medium");
  assert.equal(pre("x;rm -rf"), "veryfast");
});

test("isti iş: the feed is refreshed from main during the warm job (the live minute file holds only the last ~100 stories); a bad answer keeps the old file", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "lent-")), file = path.join(dir, "news.json");
  fs.writeFileSync(file, JSON.stringify({ articles: [{ id: "a" }] }));
  const logs = [];
  const j = await SV.lentTezele(file, { env: {}, fetch: async u => ({ ok: /raw\.githubusercontent\.com\/8ulduz\/8ulduz\/main\/data\/news\.json$/.test(u), json: async () => ({ articles: [{ id: "a" }, { id: "b" }] }) }), log: s => logs.push(s) });
  assert.equal(j.articles.length, 2);
  assert.equal(JSON.parse(fs.readFileSync(file, "utf8")).articles.length, 2);
  assert.ok(logs.some(s => /lent təzələndi \(2 xəbər\)/.test(s)));
  assert.equal(await SV.lentTezele(file, { env: {}, fetch: async () => ({ ok: true, json: async () => ({ articles: [] }) }) }), null);
  assert.equal(await SV.lentTezele(file, { env: {}, fetch: async () => { throw new Error("şəbəkə"); } }), null);
  assert.equal(JSON.parse(fs.readFileSync(file, "utf8")).articles.length, 2, "köhnə fayl qalır");
});

// Dünya/X aşkarlaması (koordinator, 2026-12-01: median 113 dəq, hədəf ≤ 10): isti iş X siyahısını işin başında alırdı və 50 dəqiqə yeniləmirdi.
test("isti iş: the X list (data/reels.json) is refreshed every minute from the live minute channel (main as fallback), never with an older copy; new fresh videos get their first sighting", async () => {
  const VD = require("../.github/scripts/video-dunya.cjs");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "reels-")), file = path.join(dir, "reels.json"), now = Date.parse("2026-12-01T09:40:30Z");
  fs.writeFileSync(file, JSON.stringify({ updatedAt: "2026-12-01T09:00:00+00:00", items: [{ id: "111111", t: "2026-12-01T08:00:00Z" }] }));
  const canli = { updatedAt: "2026-12-01T09:38:58+00:00", items: [{ id: "111111", t: "2026-12-01T08:00:00Z" }, { id: "222222", t: "2026-12-01T09:35:00Z" }, { id: "333333", t: "2026-11-30T09:00:00Z" }] };
  const asked = [], logs = [], state = { gs: { [VD.xId("111111")]: 1 } };
  const j = await SV.reelsTezele(file, { env: {}, now, state, log: s => logs.push(s), fetch: async u => { asked.push(u); return { ok: true, json: async () => canli }; } });
  assert.equal(asked[0], `https://raw.githubusercontent.com/8ulduz/8ulduz/live/m/${Math.floor(now / 60e3) - 1}/reels.json`, "dəqiqə yolu (budaq yolu 5 dəq keşlənir)");
  assert.equal(j.items.length, 3);
  assert.equal(JSON.parse(fs.readFileSync(file, "utf8")).updatedAt, canli.updatedAt);
  assert.deepEqual(state.gs, { [VD.xId("111111")]: 1, [VD.xId("222222")]: Math.floor(now / 1000) }, "yalnız DX_YAS_DEQ-dən təzə yeni video; köhnə ilk görünmə dəyişmir");
  assert.ok(logs.some(s => /X siyahısı təzələndi \(canlı kanal, dəqiqə; 3 video, 1 yeni təzə\)/.test(s)), logs.join(" | "));
  // Daha köhnə və ya eyni nüsxə yazılmır; canlı kanal alınmasa main.
  assert.equal(await SV.reelsTezele(file, { env: {}, now, fetch: async () => ({ ok: true, json: async () => ({ ...canli, updatedAt: "2026-12-01T09:30:00+00:00" }) }) }), null);
  assert.equal(JSON.parse(fs.readFileSync(file, "utf8")).updatedAt, canli.updatedAt);
  const sira = [];
  await SV.reelsTezele(file, { env: {}, now, fetch: async u => { sira.push(u.replace(/^https:\/\/raw\.githubusercontent\.com\/8ulduz\/8ulduz\//, "")); return /\/main\//.test(u) ? { ok: true, json: async () => ({ ...canli, updatedAt: "2026-12-01T09:39:30+00:00" }) } : { ok: false }; } });
  assert.deepEqual(sira, [`live/m/${Math.floor(now / 60e3) - 1}/reels.json`, "live/data/reels.json", "main/data/reels.json"]);
  assert.equal(JSON.parse(fs.readFileSync(file, "utf8")).updatedAt, "2026-12-01T09:39:30+00:00");
  assert.equal(await SV.reelsTezele(file, { env: { VIDEO_REELS_TEZELE: "0" }, now, fetch: async () => { throw new Error("sorğu olmamalıdır"); } }), null);
  // Seçim dövrəsində: dəqiqədə bir, X videosunun seçimindən əvvəl.
  const sv = read(".github/scripts/sosial-video.cjs"), dovr = sv.slice(sv.indexOf('if (cmd === "sec") {'), sv.indexOf('if (cmd === "real") {'));
  assert.ok(dovr.includes("reelsTezele(VD.REELS, { now: t, state, log: yaz })") && dovr.indexOf("reelsTezele(") < dovr.indexOf("ortukluSec(args"));
  assert.match(dovr, /VIDEO_REELS_TEZELE_S, 60/);
});

// Daimi mərhələ ölçüsü (koordinator, 2026-12-01): namizədin ilk görünməsi (state.gs) və paylaşımda üç hissə.
test("mərhələ ölçüsü: a candidate's first sighting is kept (not overwritten), the state keeps it, and posting splits the delay into detection, waiting and preparation", async () => {
  const st = SV.readState("/yoxdur", NOW);
  SV.ilkGor(st, "a1", NOW - 300e3); SV.ilkGor(st, "a1", NOW);
  assert.equal(st.gs.a1, Math.floor((NOW - 300e3) / 1000), "ilk görünmə dəyişmir");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "gs-")), f = path.join(dir, "st.json");
  fs.writeFileSync(f, JSON.stringify({ gs: { a1: NOW / 1000 - 60, kohne: NOW / 1000 - 10 * 86400 } }));
  assert.deepEqual(Object.keys(SV.readState(f, NOW).gs), ["a1"], "köhnə qeyd düşür");
  const { dir: d2 } = readyDir(), x = JSON.parse(fs.readFileSync(path.join(d2, "xeber.json"), "utf8"));
  const src = Math.floor(Date.parse(x.publishedAt) / 1000), sec = Math.floor(NOW / 1000);
  fs.writeFileSync(path.join(d2, "xeber.json"), JSON.stringify({ ...x, ilk: src + 120, secildi: sec - 90 }));
  const s2 = SV.readState("/yoxdur", NOW);
  await SV.paylas({ dir: d2, env: { ...ENV, VIDEO_INSTAGRAM: "0" }, now: NOW, state: s2, fetch: meta().f, log: () => {} });
  const e = Object.values(s2.pn)[0];
  assert.deepEqual([e.ga, e.gn, e.gh], [120, sec - 90 - (src + 120), 90]);
  // Kanal paylaşımı oxunanda ilk görünmə yazılır.
  const K = require("../.github/scripts/video-kanal.cjs");
  assert.match(fs.readFileSync(path.join(__dirname, "..", ".github/scripts/video-kanal.cjs"), "utf8"), /gs\[c\.id\] \|\|= sec/);
  void K;
});

// Təzə hadisənin fasilə keçidi (koordinator, 2026-12-01; 30.11 isti saatı: hər işdə namizəd 15 dəqiqəlik fasilədə gözləyib).
test("təzə keçid: a fresh Azerbaijani story (≤ 10 min at source) does not wait out the 15-minute gap — but not within 5 min of the last video, not past the hour's target, not at night or the daily limit", async () => {
  const gun = Date.parse("2026-11-30T10:20:00Z"), sec = gun / 1000;   // Bakı 14:20
  const st = (ago, pn = {}) => ({ _last: sec - ago * 60, v: {}, pn });
  assert.equal(SV.teziKecid(st(7), gun, {}), "");
  assert.match(SV.teziKecid(st(3), gun, {}), /son video 3 dəq əvvəl \(keçid üçün ən az 5\)/);
  const dolu = Object.fromEntries([1, 2, 3, 4].map(i => [sec - i * 240, { n: ["instagram"], tur: "kanal" }]));
  assert.match(SV.teziKecid(st(7, dolu), gun, {}), /saatın hədəfi dolub \(4\)/);
  assert.match(SV.teziKecid(st(7), Date.parse("2026-11-30T21:00:00Z"), {}), /fasilədən başqa səbəb/, "gecə");
  for (const env of [{ TEZE_KECID: "0" }, { VIDEO_TEZE: "0" }, { VIDEO_TEZLIK: "kohne" }]) assert.equal(SV.teziKecid(st(7), gun, env), "söndürülüb", JSON.stringify(env));
  // sec: fasilədə yalnız 10 dəqiqədən təzə kanal paylaşımı soruşulur (təzəlik həddi daralır), X/dünya/hesab yox.
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "kecid-")), oldOut = process.env.GITHUB_OUTPUT;
  process.env.GITHUB_OUTPUT = path.join(dir, "out.txt");
  try {
    const asked = [], kanalV = { id: "k7".padEnd(16, "0"), tur: "kanal", kind: "kanal", platforma: "telegram", title: "Bakıda yol qəzası olub", text: "Mətn.", source: "Oxu.az", sourceUrl: "https://t.me/oxuaze/7", publishedAt: new Date(gun - 4 * 60e3).toISOString(), menbeVideo: { file: "klip-menbe.mp4" } };
    const state = SV.readState("/yoxdur", gun); state._last = sec - 7 * 60;
    const logs = [];
    const x = await SV.sec({ articles: [], env: { VIDEO_ACAR: "1", MARAQLI_VIDEO: "0" }, now: gun, state, fetch: async () => ({ ok: false }), cats: [], dir, log: s => logs.push(s),
      kanal: async a => { asked.push(a.env.AZ_YAS_DEQ); return kanalV; }, xvideo: async () => { asked.push("x"); return null; }, dunya: async () => { asked.push("dunya"); return null; }, hesab: async () => { asked.push("hesab"); return null; } });
    assert.equal(x?.id, kanalV.id, logs.join(" | "));
    // Sahibin növbəsi fasilədə də sınanır (2026-12-08) — repodakı sahib siyahısı boş deyilsə X yolu bir dəfə soruşula bilər; kanal yenə 10 dəqiqəlik həddlə.
    assert.deepEqual(asked.filter(a => a !== "x"), ["10"], "yalnız kanal, 10 dəqiqəlik həddlə");
    assert.ok(logs.some(s => /fasilə keçildi — mənbədə 10 dəqiqədən təzə kanal paylaşımı/.test(s)), logs.join(" | "));
    // 3 dəqiqə əvvəl video gedibsə keçid yoxdur.
    const s2 = SV.readState("/yoxdur", gun); s2._last = sec - 3 * 60; asked.length = 0;
    assert.equal(await SV.sec({ articles: [], env: { VIDEO_ACAR: "1", MARAQLI_VIDEO: "0" }, now: gun, state: s2, fetch: async () => ({ ok: false }), cats: [], dir, log: () => {}, kanal: async () => { asked.push("k"); return kanalV; } }), null);
    assert.deepEqual(asked, []);
  } finally { if (oldOut === undefined) delete process.env.GITHUB_OUTPUT; else process.env.GITHUB_OUTPUT = oldOut; }
});

// Koordinator (2026-12-01): «paylaşıldı» sətri platformanın nömrəsi ilə; Instagram-da dərc cavabından sonra post hesabın son mediaları
// arasında görünməlidir (bal yarmarkası «paylaşıldı» yazıldı, amma son 100 mediada yox idi) — görünmürsə «alınmadı».
test("sosial-video: the posted line carries the platform id and link; video.json keeps them; an Instagram post that never shows up is a failure", async () => {
  const { dir, x } = readyDir(), m = meta(), logs = [], state = SV.readState("/yoxdur", NOW);
  const r = await SV.paylas({ dir, env: { ...ENV }, now: NOW, state, fetch: m.f, log: s => logs.push(s) });
  assert.deepEqual(r.posted, ["facebook", "instagram"]);
  assert.ok(logs.includes(`facebook: video paylaşıldı — ${x.title} (nömrə 777, https://www.facebook.com/reel/777)`), logs.join("\n"));
  assert.ok(logs.includes(`instagram: video paylaşıldı — ${x.title} (nömrə IG1, https://www.instagram.com/reel/IG1/)`), logs.join("\n"));
  const vj = JSON.parse(fs.readFileSync(path.join(dir, "video.json"), "utf8"));
  assert.deepEqual(vj.paylasim, { facebook: { id: "777", link: "https://www.facebook.com/reel/777" }, instagram: { id: "IG1", link: "https://www.instagram.com/reel/IG1/" } });
  assert.equal(vj.cover_s, 1.5, "montajın sahələri qalır");
  assert.deepEqual(Object.values(state.pn).at(-1).i, { facebook: "777", instagram: "IG1" });
  // Görünmür: dərc cavabı nömrə verdi, amma son medialarda yoxdur — alınmadı, saatlıq saya düşmür.
  const { dir: d2 } = readyDir(), logs2 = [], st2 = SV.readState("/yoxdur", NOW);
  const r2 = await SV.paylas({ dir: d2, env: { ...ENV, VIDEO_FACEBOOK: "0", VIDEO_IG_GORUN_S: "0", VIDEO_IG_GORUN_MS: "1" }, now: NOW, state: st2, fetch: meta({ fail: { igGorunmur: true } }).f, log: s => logs2.push(s) });
  // Dərc qəbul olunub, post görünmür: avtomatik təkrar yoxdur (gec görünsə ikinci nüsxə olardı).
  assert.deepEqual([r2.posted, r2.failed, r2.tekrarla], [[], ["instagram"], undefined]);
  assert.ok(logs2.some(s => /^instagram: video alınmadı — dərc cavabı media nömrəsi verdi \(IG1\), amma post hesabın son mediaları arasında görünmür/.test(s)), logs2.join("\n"));
  assert.ok(!st2.instagram?.[x.id]);
});
