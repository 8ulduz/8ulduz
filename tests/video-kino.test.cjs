// Köhnə Azərbaycan kinosu (video-kino.cjs; sahib, 2026-12-06; koordinatorun şərtləri): bütöv səhnə, 14 gün qaydası, qan sözü və siyasi
// səhnənin rəddi, hüquq xəbərdarlığında dayanma, canlı paylaşımın bağlı qalması. Saat: hər yoxlama sabit NOW ilə (real saat oxunmur).
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs"), os = require("os"), path = require("path");
const K = require("../.github/scripts/video-kino.cjs");
const VB = require("../.github/scripts/video-blok.cjs");
const N = require("../.github/scripts/paylasim-nezaret.cjs");
const VX = require("../.github/scripts/video-xeber.cjs");
const VS = require("../.github/scripts/video-ssenari.cjs");
const FX = require("./fixtures/video-xeber.json");
const SV = require("../.github/scripts/sosial-video.cjs");

const NOW = Date.parse("2026-12-06T12:00:00Z"), SEC = NOW / 1000;
const KAT = K.siyahi();
const ULDUZ = { ad: "Ulduz", il: 1964, rejissor: ["Ağarza Quliyev"], studiya: "Azərbaycanfilm" };
const policy = () => false;

test("kino: sources are film sites with open files only (Rutube, OK.ru, archive.org) — no Instagram, YouTube or other players", () => {
  assert.ok(KAT.menbeler.length >= 8, "siyahıda film mənbələri var (ölçü, iş 47641999418)");
  for (const m of KAT.menbeler) for (const z of m.fayllar) assert.ok(["rutube", "ok", "archive"].includes(z.sayt), JSON.stringify(z));
  assert.deepEqual(Object.keys(K.SAYT).sort(), ["archive", "ok", "rutube"]);
  const j = JSON.parse(fs.readFileSync(K.FAYL, "utf8"));
  assert.equal(j.hesablar, undefined, "Instagram kino üçün mənbə deyil (sahib, 2026-12-06)");
  assert.doesNotMatch(JSON.stringify(j.menbeler), /instagram|youtube|youtu\.be|vk\.com/i);
  // Səhv nömrə və tanınmayan sayt süzülür; faylı qalmayan film düşür.
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "kino-s-")), f = path.join(dir, "k.json");
  fs.writeFileSync(f, JSON.stringify({ menbeler: [{ ad: "A", il: 1960, fayllar: [{ sayt: "youtube", id: "abc" }, { sayt: "rutube", id: "x" }] },
    { ad: "B", il: 1961, fayllar: [{ sayt: "ok", id: "5810029988" }, { sayt: "instagram", id: "1" }] }] }));
  try { assert.deepEqual(K.siyahi(f).menbeler, [{ ad: "B", il: 1961, fayllar: [{ sayt: "ok", id: "5810029988" }] }]); }
  finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

// Saxta fetch: ünvan → mətn.
const fetchOf = map => async u => { const k = Object.keys(map).find(x => u.startsWith(x)); return k ? { ok: true, status: 200, text: async () => map[k] } : { ok: false, status: 404, text: async () => "" }; };
const MASTER = "#EXTM3U\n#EXT-X-STREAM-INF:BANDWIDTH=5000000,RESOLUTION=1920x1080\nhttps://river.rutube.ru/1080.m3u8\n#EXT-X-STREAM-INF:BANDWIDTH=2500000,RESOLUTION=1280x720\nhttps://river.rutube.ru/720.m3u8\n#EXT-X-STREAM-INF:BANDWIDTH=800000,RESOLUTION=640x360\nhttps://river.rutube.ru/360.m3u8\n";

test("kino: the site gives the file itself — Rutube API m3u8 (≤ 720p variant), OK.ru player data-options HLS, archive.org direct mp4", async () => {
  const f = fetchOf({
    "https://rutube.ru/api/play/options/653526bc17971d6d199770665ff45a73/": JSON.stringify({ video_balancer: { m3u8: "https://bl.rutube.ru/route/653526bc.m3u8?guids=1&sign=s&expire=9" } }),
    "https://bl.rutube.ru/route/653526bc.m3u8": MASTER,
    "https://ok.ru/videoembed/5810029988": `<div data-options="${JSON.stringify({ flashvars: { metadata: JSON.stringify({ hlsManifestUrl: "https://vd403.okcdn.ru/video.m3u8?cmd=videoPlayerCdn&expires=1&sig=a" }) } }).replace(/"/g, "&quot;").replace(/&(?!quot;)/g, "&amp;")}"></div>`,
  });
  assert.deepEqual(await K.SAYT.rutube.fayl("653526bc17971d6d199770665ff45a73", f), { url: "https://river.rutube.ru/720.m3u8", referer: "https://rutube.ru/" });
  assert.deepEqual(await K.SAYT.ok.fayl("5810029988", f), { url: "https://vd403.okcdn.ru/video.m3u8?cmd=videoPlayerCdn&expires=1&sig=a", referer: "https://ok.ru/" });
  assert.deepEqual(await K.SAYT.archive.fayl("arshin-takes-a-wife-1945-azerbaijani/Arshin Takes a Wife (1945) PAL DVD.mp4"),
    { url: "https://archive.org/download/arshin-takes-a-wife-1945-azerbaijani/Arshin%20Takes%20a%20Wife%20(1945)%20PAL%20DVD.mp4", referer: "https://archive.org/" });
  // Fayl verməyən (silinib, gizli, giriş istəyir) — xəta; heç nə sındırılmır.
  await assert.rejects(K.SAYT.rutube.fayl("00000000000000000000000000000000", fetchOf({ "https://rutube.ru/api/play/options/": JSON.stringify({ detail: "private" }) })), /Rutube faylı vermədi/);
  await assert.rejects(K.SAYT.ok.fayl("123456", fetchOf({ "https://ok.ru/videoembed/": "<html>Войти</html>" })), /OK.ru pleyeri faylı vermədi/);
  assert.equal(K.SAYT.rutube.sehife("653526bc17971d6d199770665ff45a73"), "https://rutube.ru/video/653526bc17971d6d199770665ff45a73/");
  assert.equal(await K.hlsSec("https://bl.rutube.ru/route/x.m3u8", fetchOf({ "https://bl.rutube.ru/route/x.m3u8": "#EXTM3U\n#EXTINF:10,\nseg1.ts\n" })), "https://bl.rutube.ru/route/x.m3u8", "variant yoxdur — ünvan özü");
});

test("kino: HLS 720p üstünlüyü minimumdan aşağı 360p variantına salmır",async()=>{
  const id="a".repeat(32), master="https://bl.rutube.ru/video.m3u8";
  const f=html=>fetchOf({"https://rutube.ru/api/play/options/":JSON.stringify({video_balancer:{m3u8:master}}),[master]:html});
  const sec=(text,minH)=>K.SAYT.rutube.fayl(id,f(text),minH);
  const iki=MASTER.replace(/#EXT-X-STREAM-INF:[^\n]*x720\n[^\n]*\n/,"");
  assert.match((await sec(iki,480)).url,/1080\.m3u8$/);
  assert.match((await sec(iki,300)).url,/360\.m3u8$/);
  assert.match((await sec(MASTER,900)).url,/1080\.m3u8$/);
  assert.match((await sec(MASTER,480)).url,/720\.m3u8$/);
  const qiriq="#EXT-X-STREAM-INF:RESOLUTION=1280x720\nhttps://[\n#EXT-X-STREAM-INF:RESOLUTION=1280x720\n";
  assert.match((await sec(qiriq+iki,480)).url,/1080\.m3u8$/);
  await assert.rejects(sec(MASTER,1200),{code:"HLS_MIN_H",h:1080});
  await assert.rejects(sec(MASTER.replaceAll("river.rutube.ru","example.invalid"),480),/HLS variantı/);
  await assert.rejects(K.SAYT.rutube.fayl(id,fetchOf({"https://rutube.ru/api/play/options/":
    JSON.stringify({isPrivate:true,video_balancer:{m3u8:master}})})),/Rutube faylı vermədi/);
});

test("kino: OK.ru pleyeri boş vidcetdən sonra tapılır, film nömrəsi və minimum keyfiyyət qorunur",async()=>{
  const id="5810029988", u="https://vd403.okcdn.ru/film.m3u8";
  const attr=o=>'<div data-options="'+JSON.stringify(o).replace(/"/g,"&quot;")+'"></div>';
  const player=md=>attr({flashvars:{metadata:{hlsManifestUrl:u,...md}}});
  const sec=html=>K.SAYT.ok.fayl(id,fetchOf({
    ["https://ok.ru/videoembed/"+id]:html,[u]:MASTER.replaceAll("river.rutube.ru","vd403.okcdn.ru")
  }),800);
  assert.match((await sec(attr({})+player({}))).url,/1080\.m3u8$/);
  const yad=player({movie:{id:"888888"},hlsManifestUrl:"https://vd403.okcdn.ru/basqa.m3u8"});
  assert.match((await sec(yad+player({movie:{id}}))).url,/1080\.m3u8$/);
  assert.match((await sec(player({videoId:Number(id)})+yad)).url,/1080\.m3u8$/);
});

test("kino: ziddiyyətli, başqa, bağlı və ya qorumalı pleyer üçün manifest sorğusu getmir",async()=>{
  const id="5810029988", u="https://vd403.okcdn.ru/film.m3u8";
  const player=(md,fv={})=>"<div data-options='"+JSON.stringify({flashvars:{metadata:JSON.stringify({hlsManifestUrl:u,...md}),...fv}})+"'></div>";
  const yad=player({movie:{id:"888888"}}), ok=player({movie:{id}});
  for(const html of [
    yad, yad+player({}),player({})+player({}),player({movie:{id},videoId:"123456"}),
    ok+player({movie:{id},hlsManifestUrl:"https://vd403.okcdn.ru/basqa.m3u8"}),
    player({movie:{id,available:false}})+ok,player({movie:{id},status:"PRIVATE"})+ok,
    player({movie:{id},drm:true}),player({movie:{id}},{blocked:true}),player({video_id:"123456"}),
    player({movie:{id},hlsManifestUrl:"https://example.invalid/film.m3u8"}),
    "<!--"+ok+"--><script>"+ok+"</script>"
  ]) {
    let say=0;
    await assert.rejects(K.SAYT.ok.fayl(id,async()=>{say++;return {ok:true,text:async()=>html};}),/OK.ru/);
    assert.equal(say,1);
  }
});

test("kino: köhnə 360p HLS ölçüsü yenilənir, məlum zəif nüsxə və ölçülməyən axın keçmir",async t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),"kino-hls-"));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const id="a".repeat(32),ak="rutube:"+id,z={sayt:"rutube",id}, o=K.options({KINO_MIN_H:"800"});
  const state={kd:{[ak]:{h:360}}};
  const kat={...KAT,menbeler:[{...ULDUZ,fayllar:[z]}]};
  const master="https://bl.rutube.ru/video.m3u8";
  const f=fetchOf({"https://rutube.ru/api/play/options/":JSON.stringify({video_balancer:{m3u8:master}}),[master]:MASTER});
  const prob=[],yuk=[];
  const sec=h=>K.hazirla({now:NOW,state,env:{KINO_VIDEO:"1",KINO_MIN_H:"800"},dir,policy,fetch:f,log:()=>{},deps:{
    siyahi:()=>kat,uzunluq:url=>{prob.push(url);return {dur:4500,h};},parcaYukle:()=>{yuk.push(1);return "dayan";}
  }});
  assert.equal(K.nusxeler([{...z,h:360}],state.kd,o).length,0);
  assert.equal(K.nusxeler([{sayt:"archive",id}],{["archive:"+id]:{h:360}},o).length,0);
  await sec(0);
  await sec(360);
  await sec(360);
  assert.deepEqual(prob,Array(2).fill("https://river.rutube.ru/1080.m3u8"));
  assert.equal(state.kd[ak].hlsMinH,800);
  assert.equal(yuk.length,0);
});

test("kino: the scene window — credits skipped, each window once, order mixed by day; a film with all windows used drops out", () => {
  const p = K.pencereSec("ulduz|1964", 4500, [], NOW);
  assert.ok(p.bas >= K.BAS_ATLA && p.bas + K.PENCERE_S <= 4500 - K.SON_ATLA, JSON.stringify(p));
  assert.equal(p.n, Math.floor((4500 - K.BAS_ATLA - K.SON_ATLA) / K.PENCERE_S));
  assert.deepEqual(K.pencereSec("ulduz|1964", 4500, [], NOW), p, "eyni gün — eyni pəncərə (saat dondurulub)");
  assert.notEqual(K.pencereSec("ulduz|1964", 4500, [p.i], NOW).i, p.i, "yoxlanmış pəncərə bir də götürülmür");
  assert.equal(K.pencereSec("ulduz|1964", 4500, [...Array(p.n).keys()], NOW), null);
  assert.equal(K.pencereSec("ulduz|1964", 600, [], NOW), null, "qısa fayl (titrsiz pəncərə yoxdur)");
  // Önizləmə «Qaraca qız@31:35»: o an olan pəncərə (31:35 = 1895 s → 29:40-dan başlayan pəncərə).
  assert.deepEqual(K.pencereAt(4500, 1895, []), { i: 8, bas: 1780, n: p.n });
  assert.equal(K.pencereAt(4500, 1895, [8]), null, "işlənibsə — adi sıra");
  assert.equal(K.pencereAt(4500, 100, []), null, "titrdə");
  assert.equal(K.pencereAt(4500, null, []), null);
});

test("kino: the catalog (Wikidata) gives the credit — film, year, director; no studio name (red line 2)", () => {
  assert.ok(KAT.filmler.length >= 200);
  for (const m of KAT.menbeler.filter(m => ["Qayınana", "O olmasın, bu olsun", "Romeo mənim qonşumdur"].includes(m.ad))) assert.ok(K.kataloqdan(KAT, m), `${m.ad}: istinad kataloqdadır`);
  assert.equal(K.kredit(K.kataloqdan(KAT, { ad: "Arşın mal alan", il: 1945 })), "Film: \"Arşın mal alan\" (1945), rejissorlar Rza Təhmasib və Nikolay Leşşenko");
  for (const f of KAT.filmler) assert.ok(f.ad && f.il > 1900 && f.rejissor.length, JSON.stringify(f));
  assert.equal(K.kredit(K.kataloqdan(KAT, { ad: "Ulduz", il: 1964 })), "Film: \"Ulduz\" (1964), rejissor Ağarza Quliyev");
  assert.equal(K.kredit({ ad: "Bəxt üzüyü", il: 1991, rejissor: ["Ramiz Əzizbəyli"] }), "Film: \"Bəxt üzüyü\" (1991), rejissor Ramiz Əzizbəyli");
  assert.equal(K.kredit({ ad: "A", il: 1985, rejissor: ["X Y", "Z W"], studiya: "Azərbaycanfilm" }), "Film: \"A\" (1985), rejissorlar X Y və Z W", "studiya bilinsə də yazılmır");
});

test("kino: banned films (war, politics, blood) and war/propaganda genres never go", () => {
  for (const ad of ["Yeddi oğul istərəm", "Babək", "Dədə Qorqud", "Qatır Məmməd", "Axırıncı aşırım", "Yenilməz batalyon", "Qanlı zəmi"])
    assert.match(K.qadaganmi(KAT, { ad }), /qadağandır/, ad);
  assert.match(K.qadaganmi(KAT, { ad: "Dolu", janr: ["müharibə filmi"] }), /müharibə/);
  assert.match(K.qadaganmi(KAT, { ad: "X", janr: ["propaganda film"] }), /təbliğat/);
  assert.equal(K.qadaganmi(KAT, ULDUZ), "");
  assert.ok(KAT.yumor.has(K.normal("Bizim Cəbiş müəllim")), "«Bizim Cəbiş müəllim» — yalnız yumor");
});

test("kino: the same film at most once in 3 days (14 until 2026-12-10); a banned film or one with every window used is not a candidate", () => {
  const kat = { ...KAT, menbeler: [{ ad: "Ulduz", il: 1964, fayllar: [{ sayt: "ok", id: "123456" }] }, { ad: "Yeddi oğul istərəm", il: 1970, fayllar: [{ sayt: "ok", id: "654321" }] }] };
  const o = K.options({ KINO_VIDEO: "1" }), ad = st => K.namizedler({ kat, state: st, now: NOW, o }).map(c => c.film.ad);
  assert.deepEqual(ad({}), ["Ulduz"], "siyasi film siyahıda olsa da namizəd deyil");
  assert.deepEqual(ad({ kf: { "ulduz|1964": SEC - 2 * 86400 } }), [], "2 gün əvvəl gedib (3 gündə bir)");
  assert.deepEqual(ad({ kf: { "ulduz|1964": SEC - 4 * 86400 } }), ["Ulduz"]);
  assert.equal(K.FILM_GUN, 3);
  assert.deepEqual(ad({ kp: { "ulduz|1964": { p: [1, 2], bitdi: SEC } } }), [], "bütün pəncərələr işlənib");
  // Sıra: ən çoxdan getməyən öndədir.
  const iki = { ...KAT, menbeler: [{ ad: "Ulduz", il: 1964, fayllar: [{ sayt: "ok", id: "123456" }] }, { ad: "Sehrli xalat", il: 1964, fayllar: [{ sayt: "ok", id: "223456" }] }] };
  assert.deepEqual(K.namizedler({ kat: iki, state: { kf: { "ulduz|1964": SEC - 20 * 86400 } }, now: NOW, o }).map(c => c.film.ad), ["Sehrli xalat", "Ulduz"]);
  // Gedən klip: kv və filmin vaxtı (kf) yazılır.
  const st = {};
  K.yazGeden(st, { id: "k1", film: { ad: "Ulduz", il: 1964 } }, SEC);
  assert.deepEqual(st, { kv: { k1: SEC }, kf: { "ulduz|1964": SEC } });
});

test("kino: live posting is closed until the owner approves (KINO_VIDEO=1); 1–2 a day, 6 hours apart", () => {
  assert.match(K.due({}, NOW, K.options({})), /söndürülüb/);
  const o = K.options({ KINO_VIDEO: "1" });
  assert.equal(o.perDay, 2);
  assert.equal(K.due({}, NOW, o), "");
  assert.match(K.due({ kv: { a: SEC - 3600 } }, NOW, o), /ara 360 dəq/);
  assert.match(K.due({ kv: { a: SEC - 7 * 3600, b: SEC - 20 * 3600 } }, NOW, o), /24 saatda 2 kino videosu/);
});

test("kino: paylas does not post a kino video while live posting is closed — even if the job asks for it", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "kino-"));
  try {
    fs.writeFileSync(path.join(dir, "xeber.json"), JSON.stringify({ id: "k1", tur: "kino", kind: "kino", title: "T" }));
    const log = [];
    const r = await SV.paylas({ dir, env: {}, now: NOW, state: { v: {} }, log: x => log.push(x), blokOxu: async () => { throw new Error("oxunmamalı"); } });
    assert.deepEqual(r.posted, []);
    assert.match(log.join("\n"), /real görüntüsü yoxdur/);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test("kino: Gemini picks one whole scene from the window; bounds sit on speech edges; war, politics or no scene — rejected", async () => {
  const W = [{ b: 2, s: 6, m: "Ay Məşədi, haradasan?" }, { b: 8, s: 20, m: "Burdayam, gəlirəm." }, { b: 22, s: 50, m: "Bu gün bazara gedəcəyik." },
    { b: 55, s: 70, m: "Yaxşı, gedək." }, { b: 75, s: 190, m: "Sonra görüşərik" }];
  // Sərhəd: başdan 0,5 s əvvəl (əvvəlki hissəyə girmir), sondan 1 s sonra (sonrakına girmir).
  assert.deepEqual(K.sahneSerhed(W, 2, 4, 200), { b: 7.5, s: 71 });
  assert.deepEqual(K.sahneSerhed(W, 1, 2, 200), { yox: "səhnə 19.5 s (20–176 s olmalıdır)" });
  assert.deepEqual(K.sahneSerhed(W, 4, 5, 200), { b: 54.5, s: 191 });
  assert.deepEqual(K.sahneSerhed([{ b: 0, s: 5, m: "a." }, { b: 6, s: 190, m: "b." }], 1, 2, 200), { yox: "səhnə 191 s (20–176 s olmalıdır)" }, "3 dəqiqədən uzun — getmir");
  assert.match(K.sahneSerhed(W, 3, 9, 200).yox, /hissə nömrəsi səhvdir/);
  assert.match(K.sahneSerhed([{ b: 10, s: 45, m: "a" }, { b: 50, s: 199.9, m: "Mən deyirəm ki" }], 2, 2, 200).yox, /cümlənin ortasında/);
  const g = j => async () => JSON.stringify(j), o = j => ({ env: { GEMINI_API_KEY: "x" }, log: () => {}, gemini: g(j) });
  const s = await K.sahneSec(ULDUZ, W, 1380, 200, o({ var: true, bas: 2, son: 4, sebeb: "bazar söhbəti, yumor" }));
  assert.deepEqual([s.b, s.s, s.bas, s.son], [7.5, 71, 2, 4]);
  // Bir sorğuda bir neçə namizəd: qısa (19,5 s) və səhv nömrəli atılır, sərhədi keçən ilk namizəd götürülür.
  const s2 = await K.sahneSec(ULDUZ, W, 1380, 200, o({ sahneler: [{ bas: 1, son: 2, sebeb: "qısa salam" }, { bas: 3, son: 9 }, { bas: 2, son: 4, sebeb: "bazar söhbəti" }] }));
  assert.deepEqual([s2.b, s2.s, s2.bas, s2.son, s2.sebeb], [7.5, 71, 2, 4, "bazar söhbəti"]);
  assert.match((await K.sahneSec(ULDUZ, W, 1380, 200, o({ sahneler: [], sebeb: "yalnız titr" }))).yox, /uyğun səhnə yoxdur \(yalnız titr\)/);
  // Qısa namizəd fasiləsiz dialoqun içindədir: qonşu sətirlərlə böyüyür (fasilə ≤ 3 s); uzun fasilədən o yana keçmir.
  const D = [{ b: 0, s: 4, m: "a." }, { b: 10, s: 14, m: "b." }, { b: 15, s: 20, m: "c." }, { b: 21.5, s: 27, m: "d." }, { b: 28, s: 33, m: "e." },
    { b: 35, s: 46, m: "f." }, { b: 60, s: 70, m: "g." }];
  assert.deepEqual(K.sahneGenislet(D, 3, 4, 100), { bas: 2, son: 6 }, "30 s-ə qədər, yaxın tərəf öndə");
  assert.equal(K.sahneGenislet(D, 2, 6, 100), null, "artıq ≥ 20 s");
  assert.equal(K.sahneGenislet(D, 7, 7, 100), null, "qonşular uzaqdadır");
  const s3 = await K.sahneSec(ULDUZ, D, 600, 100, o({ sahneler: [{ bas: 3, son: 4, sebeb: "zarafat" }] }));
  assert.deepEqual([s3.bas, s3.son, s3.b, s3.s], [2, 6, 9.5, 47]);
  assert.match(s3.sebeb, /qonşu sətirlərlə 3–4 → 2–6/);
  assert.match((await K.sahneSec(ULDUZ, D, 600, 100, o({ sahneler: [{ bas: 7, son: 7 }] }))).yox, /1 namizədin heç biri keçmədi \(7–7: səhnə 11\.5 s/);
  let pr = "";
  await K.sahneSec(ULDUZ, W, 1380, 200, { env: { GEMINI_API_KEY: "x" }, log: () => {}, gemini: async p => { pr = p; return "{}"; } });
  assert.match(pr, /ən az 20 saniyə/, "ən qısa hədd sorğuda açıq yazılıb");
  assert.match(pr, /Ən çox 3 səhnə/);
  assert.match((await K.sahneSec(ULDUZ, W, 1380, 200, o({ var: false, sebeb: "döyüş səhnəsi" }))).yox, /uyğun səhnə yoxdur \(döyüş səhnəsi\)/);
  assert.match((await K.sahneSec(ULDUZ, W.slice(0, 1), 1380, 200, o({ var: true }))).yox, /danışıq və ya mahnı azdır/);
  assert.match((await K.sahneSec(ULDUZ, W, 1380, 200, { env: {}, log: () => {} })).gec, /GEMINI_API_KEY/);
});

test("kino: the scene is whole — speech cut mid-sentence at the file's end is rejected; ≤ 3 minutes", () => {
  const seg = [{ b: 0.5, s: 4, m: "Salam, Məşədi." }, { b: 5, s: 41.9, m: "Mən sənə deyirəm ki" }];
  assert.match(K.sonKesik(seg, 42), /cümlənin ortasında kəsilir/);
  assert.equal(K.sonKesik([...seg.slice(0, 1), { b: 5, s: 41.9, m: "Mən sənə deyirəm." }], 42), "");
  assert.equal(K.sonKesik(seg.slice(0, 1), 42), "", "danışıq sonda deyil — səhnə öz sonu ilə bitir");
  assert.ok(K.MAX_S <= 176 && K.MIN_S >= 20, "sonluqla 3 dəqiqəyə bütöv sığır");
  assert.equal(K.USTUN_MIN, 30);
  assert.equal(K.USTUN_MAX, 90);
});

// Gemini-nin cavabı (saxta) → metnYaz.
// Mətn kadr cümlələrindən qurulur: j.text verilibsə hər cümləsi 1-ci kadrda görünən cümlə kimi gəlir (j.kadr_cumleleri onu əvəz edir).
const kadrCumle = t => String(t).split(/(?<=[.!?…])\s+/u).filter(Boolean).map(c => ({ c, kadr: [1] }));
// Kadr yoxlayıcısı (kadrYoxla) da buradan cavab alır: kadr(iddia, n) → ok (true/false) və ya null (cavab yoxdur); yoxdursa hər iddia ok.
const iddialar = s => [...s.matchAll(/^\[(\d+)\] [^;\n]*; kadrlar ([\d, ]+): «(.*)»$/gm)].map(m => ({ n: Number(m[1]), k: m[2].split(/,\s*/).map(Number), c: m[3] }));
const cavab = (j = {}, kadr = null, sy = null) => async p => {
  const s = typeof p === "string" ? p : Array.isArray(p) ? String(p[0]?.text || "") : "";
  if (s.includes("kadr yoxlayıcısısan")) {
    const idd = iddialar(s);
    if (kadr && idd.some(x => kadr(x.c, x.n) === null)) return null;
    return JSON.stringify({ kadrlar: [{ k: 1, tesvir: "iki adam üz-üzə dayanıb" }],
      iddialar: idd.map(x => ({ n: x.n, ok: kadr ? kadr(x.c, x.n) === true : true, kadr: x.k.slice(0, 1), sebeb: "kadrda dayanırlar",
        ...(sy ? sy(x.c, x.n, x.k) : { subyektler: [{ s: "hamı", hal: "cümlədəki hal", gorunur: true, kadr: x.k.slice(0, 1) }] }) })) });
  }
  const { text = "Kolxoz sədri qonaqlarla zarafatlaşır və onları çaya dəvət edir. Qonaqlar həyətdə stolun arxasında oturub gülürlər.", ...q } = j;
  return JSON.stringify({ uygun: true, siyasi: false, muharibe: false, yumor: true, butov: true, sebeb: "",
  basliq: "«Ulduz» filmində kolxoz sədri qonaqlarla zarafatlaşır", kadr_cumleleri: kadrCumle(text),
  etiket: ["kino"], qan: false, cilpaq: false, usaq: false, usaq_zorakiliq: false, yayim: true, ...q });
};
const SEG = [{ b: 0.5, s: 3, m: "salam ay qonaqlar" }, { b: 4, s: 8, m: "buyurun çay için" }];
const C = { metn: "filmin 24-cü dəqiqəsi; seçimin səbəbi: qonaq söhbəti" };
const yaz = (j, o = {}) => K.metnYaz(C, ULDUZ, o.seg || SEG, [Buffer.from("jpg")], { env: { GEMINI_API_KEY: "x" }, policy, log: () => {}, kat: KAT, gemini: cavab(j) });

// Ekran altyazısı yoxdur (sahib, 2026-12-06: videolarda altyazı olmur) — kino da altyazı çəkmir.
test("kino altyazı çəkmir: a clean scene → title and text only; Gemini is not asked for subtitles; the film-frame rule (yayim) does not apply", async () => {
  const s = await yaz({ altyazi: [{ n: 1, az: "Salam, ay qonaqlar!" }] });
  assert.equal(s.yox, undefined, s.yox);
  assert.deepEqual(Object.keys(s).sort(), ["etiket", "text", "title", "yumor"], "tercume və altyazisiz yoxdur");
  assert.equal(s.yumor, true);
  const p = K.promptOf(C, ULDUZ, SEG, 1);
  assert.match(p, /ekranda altyazı yoxdur/);
  assert.doesNotMatch(p, /"altyazi"/, "altyazı soruşulmur");
  // sahib, 2026-12-08: yad dildə səsli kino klipinə azərbaycanca altyazı (Whisper → tərcümə → yoxlama) — altyazı yolu kinoda var, diktor yoxdur.
  assert.doesNotMatch(fs.readFileSync(path.join(__dirname, "../.github/scripts/video-kino.cjs"), "utf8"), /tercumeMena\(|dunyaTercume\(/, "kinoda altyazı/tərcümə yolu yoxdur (sahib, 2026-12-08)");
});

test("kino: blood word, political or war scene, blood frame, half scene — rejected", async () => {
  assert.match((await yaz({ text: "Səhnədə qanlı döyüş var. Film 1964-cü ildəndir." })).yox, /qan və ya meyit sözü/);
  assert.match((await yaz({ siyasi: true, sebeb: "partiya iclası" })).yox, /siyasi səhnə/);
  assert.match((await yaz({ muharibe: true })).yox, /müharibə və ya döyüş/);
  assert.match((await yaz({ qan: true })).yox, /kadr: kadrda ölüm anı, qan/);
  assert.match((await yaz({ butov: false })).yox, /yarımçıqdır/);
  const kadrsiz = await yaz({ qan: undefined, cilpaq: undefined, usaq_zorakiliq: undefined });
  assert.match(kadrsiz.gec, /kadr sahələri yoxdur/, "kadr yoxlanmayıbsa klip getmir (bağlı qapı)");
  const cebis = await K.metnYaz(C, { ad: "Bizim Cəbiş müəllim", il: 1969, rejissor: ["R"] }, SEG, [Buffer.from("j")], { env: { GEMINI_API_KEY: "x" }, policy, log: () => {}, kat: KAT, gemini: cavab({ yumor: false }) });
  assert.match(cebis.yox, /yalnız yumorlu səhnə/);
  assert.match((await K.metnYaz(C, ULDUZ, SEG, [Buffer.from("j")], { env: { GEMINI_API_KEY: "x" }, policy: () => true, log: () => {}, kat: KAT, gemini: cavab() })).yox, /xarici mənbə qaydasından keçmir/,
    "qırmızı xətt 2: xarici mənbə qaydası");
});

test("kino: copies — Azerbaijani sound first (a Russian dub is remembered and goes last), ≥ 480p, clean high-quality copy first", () => {
  assert.deepEqual(K.dilHokmu({ audio: true, dil: "az", dil_p: 0.93, soz: 40 }), { dil: "az", p: 0.93 });
  assert.equal(K.dilHokmu({ audio: true, dil: "tr", dil_p: 0.6, soz: 40 }).dil, "tr");
  assert.deepEqual(K.dilHokmu({ audio: true, dil: "az", dil_p: 0.4, soz: 40 }), {});
  assert.match(K.dilHokmu({ audio: true, dil: "ru", dil_p: 0.97, soz: 40 }).yad, /rusca/);
  assert.match(K.dilHokmu({ audio: true, dil: "tr", dil_p: 0.95, soz: 40 }).yad, /tr/, "əminliklə türkcə — dublyaj");
  assert.deepEqual(K.dilHokmu({ audio: true, dil: "ru", dil_p: 0.4, soz: 0, hisseler: [] }), {}, "danışıq yoxdur — hökm yoxdur");
  const F = [{ sayt: "ok", id: "111111", h: 360 }, { sayt: "rutube", id: "a".repeat(32), loqo: true, h: 1080 }, { sayt: "rutube", id: "b".repeat(32), loqo: false, h: 720 },
    { sayt: "ok", id: "222222", dil: "ru" }, { sayt: "ok", id: "333333" }];
  assert.deepEqual(K.nusxeler(F, {}).map(z => z.id), ["b".repeat(32), "333333", "a".repeat(32), "222222"], "loqosuz öndə, < 480p atılır, rusca sonda");
  assert.deepEqual(K.nusxeler(F, { "ok:333333": { dil: "ru", t: SEC } }).map(z => z.id), ["b".repeat(32), "a".repeat(32), "222222", "333333"], "işləmədə rusca tapılan nüsxə yadda qalır və sona düşür");
  assert.deepEqual(K.nusxeler(F, {}, K.options({ KINO_MIN_H: "300" })).map(z => z.id), ["b".repeat(32), "111111", "333333", "a".repeat(32), "222222"], "hədd dəyişəndə 360p qayıdır, keyfiyyəti bilinəndən sonra bilinməyən, rusca sonda");
});

test("kino: hazirla — film site file (next copy when one fails or is dubbed in Russian), window, Gemini scene, exact cut, original sound without subtitles, credit", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "kino-"));
  try {
    const kat = { ...KAT, menbeler: [{ ad: "Yeddi oğul istərəm", il: 1970, fayllar: [{ sayt: "ok", id: "999999" }] },
      { ad: "Ulduz", il: 1964, fayllar: [{ sayt: "rutube", id: "0".repeat(32) }, { sayt: "ok", id: "444444" }, { sayt: "ok", id: "555555" }, { sayt: "ok", id: "5810029988" }] }] };
    // Pəncərənin danışığı (vaxt pəncərənin başından); Gemini 2–3-cü hissəni seçir: 7,5–41 s.
    const W = [{ b: 1, s: 6, m: "salam ay qonaqlar." }, { b: 8, s: 20, m: "buyurun çay için." }, { b: 22, s: 40, m: "sağ olun." }, { b: 45, s: 60, m: "gedək." }];
    const state = {}, log = [], kes = [], yuk = [];
    let son = "";
    const x = await K.hazirla({ now: NOW, state, env: { GEMINI_API_KEY: "g" }, policy, dir, log: s => log.push(s), zorla: true, deps: {
      siyahi: () => kat,
      fayl: async z => { if (z.sayt === "rutube") throw new Error("Rutube faylı vermədi"); son = z.id; return { url: `https://vd403.okcdn.ru/${z.id}.m3u8?sig=a`, referer: "https://ok.ru/" }; },
      // 444444 — 360p; 555555 — rusca dublyaj; 5810029988 — azərbaycanca, 480p.
      uzunluq: u => ({ dur: 4500, h: u.includes("444444") ? 360 : 480 }), parcaYukle: (u, r, bas, s, f) => { yuk.push([u, bas, s]); fs.writeFileSync(f, "mkv"); return ""; },
      olc: f => ({ dur: f.endsWith(".mkv") ? 200 : 33.5 }), yaz: () => ({ audio: true, dil: son === "555555" ? "ru" : "az", dil_p: 0.95, soz: 30, hisseler: W }),
      sahneSec: (film, seg, bas, dur, o) => K.sahneSec(film, seg, bas, dur, { ...o, gemini: async () => JSON.stringify({ var: true, bas: 2, son: 3, sebeb: "çay süfrəsi" }) }),
      sahneKes: (p, b, s, f) => { kes.push([b, s]); fs.writeFileSync(f, "mp4"); return ""; },
      kadrlar: () => [Buffer.from("j")],
      metnYaz: (c, film, seg, jpg, o) => { assert.deepEqual(seg.map(h => [h.b, h.s]), [[0.5, 12.5], [14.5, 32.5]], "səhnənin hissələri səhnənin başından"); return K.metnYaz(c, film, seg, jpg, { ...o, gemini: cavab() }); } } });
    assert.ok(x, log.join("\n"));
    assert.match(log.join("\n"), /rutube\/0{32} — fayl ünvanı alınmadı/);
    assert.match(log.join("\n"), /ok\/444444 — keyfiyyət 360p \(ən az 480p\), nüsxə atılır/);
    assert.match(log.join("\n"), /ok\/555555 — səs rusca \(0\.95\); başqa nüsxə axtarılır/);
    assert.deepEqual(state.kd["ok:555555"], { h: 480, dil: "ru", p: 0.95, t: SEC }, "nüsxənin dil yoxlaması yadda qalır");
    assert.equal(state.kd["ok:444444"].h, 360);
    assert.equal(yuk.length, 2, "rusca nüsxənin pəncərəsi yükləndi, dil yoxlandı, sonra azərbaycanca nüsxə");
    assert.match(yuk[1][0], /5810029988/);
    assert.equal(yuk[0][2], K.PENCERE_S);
    assert.ok(yuk[0][1] >= K.BAS_ATLA, "titr atlanır");
    assert.deepEqual(kes, [[7.5, 41]], "səhnə danışığın kənarında, dəqiq kəsilir");
    assert.equal(x.tur, "kino");
    assert.equal(x.kind, "kino");
    assert.equal(x.sourceUrl, "https://ok.ru/video/5810029988");
    assert.equal(x.esli.sayt, "ok");
    assert.equal(x.klip_boyu, 33.5);
    assert.ok(state.kp["ulduz|1964"].p.length === 1, "pəncərə yadda qalır — təkrar gəlmir");
    assert.equal(x.film_kredit, "Film: \"Ulduz\" (1964), rejissor Ağarza Quliyev");
    assert.ok(x.text.endsWith(`\n\n${x.film_kredit}`), "istinad paylaşım mətnindədir (FB, IG, YouTube, TikTok)");
    assert.equal(x.ses, false, "Babək oxumur");
    assert.equal(x.orijinal_ses, true, "filmin öz səsi");
    assert.equal(x.tam, undefined, "sahibin seçimi deyil: YouTube-a yalnız ≤ 60 s");
    assert.equal(x.sahib, undefined);
    assert.equal(x.tercume, undefined, "altyazı yoxdur");
    assert.equal(x.yalniz_basliq, true);
    assert.match(log.join("\n"), /2 danışıq hissəsi, səs az, altyazı yoxdur/);
    assert.equal(x.menbeVideo.url, "https://ok.ru/video/5810029988", "mənbə — saytın səhifəsi (imzalı fayl ünvanı yox)");
    // Montaj (sahib, 2026-12-08): ekranda yalnız filmin adı («Ulduz (1964)») — istinad sətirləri, izah, çip və altyazı yoxdur.
    const p = VX.prepare(x, { footage: true, menbe: false });
    assert.equal(p.menbe, false, "mənbə sətri də yoxdur");
    assert.ok(!p.film, "film istinad sətirləri ekranda yoxdur");
    assert.equal(p.kino, true);
    assert.deepEqual(p.chunks, [], "izah yazısı yoxdur");
    assert.equal(p.head.lines.join(" ").replace(/[«»]/g, ""), "Ulduz (1964)", "yeganə yazı — filmin adı");
    assert.deepEqual(VX.storyFields(x).kind, "kino");
    assert.equal(VX.storyFields(x).sahib, undefined);
    // Siyasi film namizəd deyil — onun faylı heç soruşulmur.
    assert.doesNotMatch(log.join("\n"), /999999|Yeddi oğul/);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test("kino: preview of one film (VIDEO_XEBER) — copy forced by sayt:id; no scene in a window → the next window of the same film", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "kino-"));
  try {
    const kat = { ...KAT, menbeler: [{ ad: "Ulduz", il: 1964, fayllar: [{ sayt: "ok", id: "444444" }, { sayt: "ok", id: "5810029988" }] }] };
    const W = [{ b: 1, s: 6, m: "salam ay qonaqlar." }, { b: 8, s: 20, m: "buyurun çay için." }, { b: 22, s: 40, m: "sağ olun." }];
    const state = {}, log = [], yuk = [], fay = [];
    let n = 0;
    const x = await K.hazirla({ now: NOW, state, env: { GEMINI_API_KEY: "g", VIDEO_XEBER: "ok:5810029988" }, policy, dir, log: s => log.push(s), zorla: true, deps: {
      siyahi: () => kat,
      fayl: async z => { fay.push(z.id); return { url: `https://vd403.okcdn.ru/${z.id}.m3u8`, referer: "https://ok.ru/" }; },
      uzunluq: () => ({ dur: 4500, h: 480 }), parcaYukle: (u, r, bas, s, f) => { yuk.push(bas); fs.writeFileSync(f, "mkv"); return ""; },
      olc: f => ({ dur: f.endsWith(".mkv") ? 200 : 33.5 }), yaz: () => ({ audio: true, dil: "az", dil_p: 0.95, soz: 30, hisseler: W }),
      // Birinci pəncərədə namizəd səhvdir; ikincidə uyğun səhnə.
      sahneSec: (film, seg, bas, dur, o) => K.sahneSec(film, seg, bas, dur, { ...o, gemini: async () => JSON.stringify(n++ ? { sahneler: [{ bas: 2, son: 3 }] } : { sahneler: [{ bas: 5, son: 9 }] }) }),
      sahneKes: (p, b, s, f) => { fs.writeFileSync(f, "mp4"); return ""; },
      kadrlar: () => [Buffer.from("j")],
      metnYaz: (c, film, seg, jpg, o) => K.metnYaz(c, film, seg, jpg, { ...o, gemini: cavab() }) } });
    assert.ok(x, log.join("\n"));
    assert.deepEqual([...new Set(fay)], ["5810029988"], "yalnız seçilən nüsxə");
    assert.equal(yuk.length, 2);
    assert.notEqual(yuk[0], yuk[1], "ikinci dəfə başqa pəncərə");
    assert.match(log.join("\n"), /1 namizədin heç biri keçmədi/);
    assert.equal(state.kp["ulduz|1964"].p.length, 2);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test("kino: a corner logo whose place is in the list goes to the cover step (same decision and checks); only a small box in a corner is accepted", async () => {
  assert.deepEqual(K.qutuOf([0.125, 0.025, 0.25, 0.16]), { x0: 0.125, y0: 0.025, x1: 0.25, y1: 0.16 });
  assert.equal(K.qutuOf([0.4, 0.4, 0.6, 0.6]), null, "mərkəz — loqo deyil");
  assert.equal(K.qutuOf([0, 0, 0.5, 0.5]), null, "çox böyük");
  assert.equal(K.qutuOf([0.3, 0.1, 0.2, 0.2]), null);
  const kat = (() => { const f = path.join(os.tmpdir(), `kino-q-${process.pid}.json`); fs.writeFileSync(f, JSON.stringify({ menbeler: [{ ad: "Qaraca qız", il: 1966,
    fayllar: [{ sayt: "rutube", id: "6".repeat(32), loqo: true, qutu: [0.125, 0.025, 0.25, 0.16] }, { sayt: "rutube", id: "7".repeat(32), qutu: [0.4, 0.4, 0.6, 0.6] }] }] }));
    try { return K.siyahi(f); } finally { fs.rmSync(f, { force: true }); } })();
  assert.deepEqual(kat.menbeler[0].fayllar[0].qutu, { x0: 0.125, y0: 0.025, x1: 0.25, y1: 0.16 });
  assert.equal(kat.menbeler[0].fayllar[1].qutu, undefined);
  // Seçimdə: tapma loqonu görməsə də siyahının qutusu təmizlənəcəklərə (sil) düşür.
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "kino-lq-")), old = process.env.GITHUB_OUTPUT;
  process.env.GITHUB_OUTPUT = path.join(dir, "out.txt");
  try {
    const kino = async ({ dir: d }) => { fs.writeFileSync(path.join(d, "klip-menbe.mp4"), "mp4");
      return { id: "kino00000000000a", tur: "kino", kind: "kino", title: "Səhnə", text: "Mətn.", menbeVideo: { file: "klip-menbe.mp4" }, loqo_ortuk: { x0: 0.125, y0: 0.025, x1: 0.25, y1: 0.16 } }; };
    const logs = [];
    const args = { articles: [], env: { VIDEO_ACAR: "1", VIDEO_TUR: "kino", VIDEO_ON_YOXLA: "0" }, now: NOW, state: SV.readState("/yoxdur", NOW), dir, log: s => logs.push(s), kino };
    const got = await SV.ortukluSec(args, { log: s => logs.push(s), tapFn: async () => ({ sil: [], qutular: [], yol: "gemini+statik", ms: 900, uzler: [] }), izTap: () => null, olcuFn: () => ({ w: 1920, h: 1080, dur: 35 }) });
    assert.ok(got, logs.join("\n"));
    const j = JSON.parse(fs.readFileSync(path.join(dir, "xeber.json"), "utf8"));
    assert.deepEqual(j.ortuk.sil.map(b => [b.x0, b.y0, b.x1, b.y1, b.tip]), [[0.125, 0.025, 0.25, 0.16, "loqo"]]);
    assert.match(logs.join("\n"), /yad örtük — 1 örtük \(loqo\), montajda təmizlənir/);
  } finally { if (old === undefined) delete process.env.GITHUB_OUTPUT; else process.env.GITHUB_OUTPUT = old; fs.rmSync(dir, { recursive: true, force: true }); }
  // Az danışıq: dil bilinmir, nüsxə atılmır.
  assert.deepEqual(K.dilHokmu({ audio: true, dil: "hu", dil_p: 0.7, soz: 3 }), {});
  assert.match(K.dilHokmu({ audio: true, dil: "ru", dil_p: 0.9, soz: K.DIL_MIN_SOZ }).yad, /rusca/);
});

// Qırmızı xətt 2 (koordinator, 2026-12-06): istinadda studiya adı yoxdur; adi kino mətni xarici mənbə qaydasından keçir; «Azərbaycan»
// sözü olan izah yenə dayanır — qayda yumşalmayıb. Qayda burada həqiqidir (topics.cjs xariciPozur, assets/content-policy.js).
const APP = require("../.github/scripts/topics.cjs").loadApp(path.join(__dirname, ".."));
const xarici = a => APP.xariciPozur(a);
test("kino: red line 2 — no studio name in the credit; an ordinary kino post passes the foreign-source rule; a text with «Azərbaycan» still stops", async () => {
  for (const m of KAT.menbeler) {
    const f = K.kataloqdan(KAT, m);
    if (!f) continue;
    const k = K.kredit(f);
    assert.doesNotMatch(k, /azərbaycan|azerbaijan|azerbaycan/iu, `${m.ad}: istinadda studiya adı yoxdur`);
    // Adi paylaşım mətni (izah + istinad) — montajın qapısı kimi (video-xeber.cjs render: policy({ ...a, summary: a.text })).
    const a = { id: "k", kind: "kino", title: `"${f.ad}" filmindən gülməli səhnə`, summary: "", text: `Qonaqlar çay süfrəsində zarafatlaşır. Film ${f.il}-ci ildəndir.\n\n${k}`, sourceUrl: "https://rutube.ru/video/x/" };
    assert.equal(xarici(a), false, `${m.ad}: başlıq keçir`);
    assert.equal(xarici({ ...a, summary: a.text }), false, `${m.ad}: paylaşım mətni keçir — «${a.text}»`);
  }
  // «Azərbaycan» sözü: qapı dayanır (mətn yazılarkən də, montajda da).
  const pis = "Klassik Azərbaycan kinosunun incisi. Qonaqlar zarafatlaşır.";
  assert.equal(xarici({ kind: "kino", title: "Səhnə", summary: pis, sourceUrl: "https://rutube.ru/video/x/" }), true, "qapı yumşalmayıb");
  assert.equal(xarici({ kind: "kino", title: "Səhnə", summary: "Film: \"Ulduz\" (1964), rejissor Ağarza Quliyev, Azərbaycanfilm" }), true, "studiya adı qaydaya düşür — ona görə yazılmır");
  const s = await K.metnYaz(C, ULDUZ, SEG, [Buffer.from("j")], { env: { GEMINI_API_KEY: "x" }, policy: xarici, log: () => {}, kat: KAT, gemini: cavab({ text: pis }) });
  assert.match(s.yox, /mətn: xarici mənbə qaydasından keçmir \(«Klassik Azərbaycan kinosunun incisi\.»\)/);
  assert.equal((await K.metnYaz(C, ULDUZ, SEG, [Buffer.from("j")], { env: { GEMINI_API_KEY: "x" }, policy: xarici, log: () => {}, kat: KAT, gemini: cavab() })).yox, undefined, "adi səhnə keçir");
});

test("kino: a text that stops at the rule drops that scene and the next window is taken — the video does not stop", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "kino-"));
  try {
    const kat = { ...KAT, menbeler: [{ ad: "Ulduz", il: 1964, fayllar: [{ sayt: "ok", id: "5810029988" }] }] };
    const W = [{ b: 1, s: 6, m: "salam ay qonaqlar." }, { b: 8, s: 20, m: "buyurun çay için." }, { b: 22, s: 40, m: "sağ olun." }];
    const log = [];
    let n = 0;
    const x = await K.hazirla({ now: NOW, state: {}, env: { GEMINI_API_KEY: "g", VIDEO_XEBER: "Ulduz" }, policy: xarici, dir, log: s => log.push(s), zorla: true, deps: {
      siyahi: () => kat, fayl: async z => ({ url: `https://vd403.okcdn.ru/${z.id}.m3u8`, referer: "https://ok.ru/" }),
      uzunluq: () => ({ dur: 4500, h: 480 }), parcaYukle: (u, r, bas, s, f) => { fs.writeFileSync(f, "mkv"); return ""; },
      olc: f => ({ dur: f.endsWith(".mkv") ? 200 : 33.5 }), yaz: () => ({ audio: true, dil: "az", dil_p: 0.95, soz: 30, hisseler: W }),
      sahneSec: (film, seg, bas, dur, o) => K.sahneSec(film, seg, bas, dur, { ...o, gemini: async () => JSON.stringify({ sahneler: [{ bas: 1, son: 3 }] }) }),
      sahneKes: (p, b, s, f) => { fs.writeFileSync(f, "mp4"); return ""; }, kadrlar: () => [Buffer.from("j")],
      metnYaz: (c, film, seg, jpg, o) => K.metnYaz(c, film, seg, jpg, { ...o, gemini: cavab(n++ ? { altyazi: [{ n: 1, az: "Salam." }, { n: 2, az: "Buyurun." }, { n: 3, az: "Sağ olun." }] }
        : { text: "Azərbaycan kinosunun incisi. Qonaqlar zarafatlaşır.", altyazi: [{ n: 1, az: "Salam." }, { n: 2, az: "Buyurun." }, { n: 3, az: "Sağ olun." }] }) }) } });
    assert.ok(x, log.join("\n"));
    assert.match(log.join("\n"), /xarici mənbə qaydasından keçmir \(«Azərbaycan kinosunun incisi\.»\)/);
    assert.doesNotMatch(`${x.title} ${x.text}`, /azərbaycan/iu);
    assert.equal(xarici({ ...x, summary: x.text }), false, "montajın qapısından keçir");
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test("kino: a rights warning stops kino on that platform only, with a «[nəzarətçi]» issue; other types and platforms go on", async () => {
  const post = (net, id) => ({ net, id, t: SEC - 3600, metn: "Başlıq\n\nMətn.\n\nFilm: \"Ulduz\" (1964), rejissor Ağarza Quliyev", basliq: "Başlıq", link: `https://${net}/${id}` });
  const adi = { net: "instagram", id: "9", t: SEC - 3600, metn: "Xəbər başlığı\n\nMətn.", basliq: "Xəbər", link: "" };
  const api = async p => (p.net === "instagram" ? { copyright_check_information: { status: { matches_found: true } } } : p.net === "youtube" ? { status: { uploadStatus: "processed" } } : { status: { video_status: "ready" } });
  const d = VB.bos(), yox = [];
  const poz = await N.kinoPozuntular({}, [post("instagram", "1"), post("facebook", "2"), post("youtube", "3"), adi], d, { now: NOW, log: () => {}, oxuApi: async p => { yox.push(p.id); return api(p); } });
  assert.deepEqual(yox, ["1", "2", "3"], "yalnız kino postları yoxlanır");
  assert.equal(poz.length, 1);
  assert.deepEqual(poz[0].blok, { tip: "kino", sebeke: "instagram", bitir: null });
  assert.equal(poz[0].qayda, "kino");
  N.bloklaraYaz(d, poz, NOW);
  assert.match(VB.kinoBlok(d, "instagram", NOW), /kino instagram-da dayandırılıb/);
  assert.equal(VB.kinoBlok(d, "facebook", NOW), "");
  assert.equal(VB.blokSebebi({ tur: "xeber", title: "Başqa xəbər" }, d, NOW), "", "başqa növlər dayanmır");
  assert.match(N.xeberdarliq(poz).basliq, /^\[nəzarətçi\] 1 pozuntu: kino: platformanın hüquq siqnalı/);
  // Bitir yoxdur: yalnız sahibin qərarı ilə açılır; bloklu şəbəkə bir də yoxlanmır (issue təkrarlanmır).
  assert.ok(VB.kinoBlok(d, "instagram", NOW + 30 * 86400e3));
  const ikinci = await N.kinoPozuntular({}, [post("instagram", "1")], d, { now: NOW, log: () => {}, oxuApi: api });
  assert.deepEqual(ikinci, []);
  // YouTube: Content ID bloku və rədd.
  assert.match(N.kinoHokmu("youtube", { status: { uploadStatus: "rejected", rejectionReason: "claim" } }), /rejected.*claim/);
  assert.match(N.kinoHokmu("youtube", { status: {}, contentDetails: { regionRestriction: { blocked: ["AZ"] } } }), /1 ölkədə/);
  assert.equal(N.kinoHokmu("facebook", { status: { video_status: "processing" } }), "");
});

test("kino: the voice group keeps the film's own sound — no Babək narration", () => {
  const py = fs.readFileSync(path.join(__dirname, "..", ".github", "scripts", "video_qrup.py"), "utf8");
  assert.match(py, /if tur == "kino":\n[^\n]*\n\s+return \{"grup": 1, "qol": "orijinal"/);
});

test("kino: the workflow ships the module and its list, and keeps live posting behind KINO_VIDEO", () => {
  const yml = fs.readFileSync(path.join(__dirname, "..", ".github", "workflows", "sosial-video.yml"), "utf8");
  assert.equal((yml.match(/^\s*(?:- )?\.github\/scripts\/video-kino\.cjs$/gm) || []).length, 2, "sparse-checkout: iki siyahı");
  assert.equal((yml.match(/^\s*(?:- )?\.github\/video-kino\.json$/gm) || []).length, 2);
  assert.match(yml, /if: .*\(steps\.sec\.outputs\.tur != 'kino' \|\| vars\.KINO_VIDEO == '1'\)/);
  assert.match(yml, /paylas: \$\{\{ steps\.paylas\.outputs\.icaze == '1' && steps\.paket\.outcome == 'success' && '1' \|\| '0' \}\}/);
  assert.match(yml, /options: \[[^\]]*\bkino\]/);
});

// Paylaşım mətninin şablonu (koordinator, 2026-12-06): real nümunələrin mətni — «O qızı tapın» (janr iddiası «parodiya», mənbədə yoxdur)
// və «Qaraca qız» («tamaçılara» yazı səhvi, qiymətləndirmə). Mətn = səhnənin təsviri + istinad; janr və qiymətləndirmə sözü olmur.
test("kino: share text template — genre claim «parodiya», evaluation words and film/year in the description are rejected", () => {
  const oqizi = "Yağışlı gecədə avtomobil təqibi zamanı qəhrəmanların həyəcanlı müzakirəsi və şahidlərin mübahisəsi dinamik səhnə yaradır. 1970-ci il istehsalı olan \"O qızı tapın\" filmində maraqlı hadisələr cərəyan edir. Klassik ekran əsərinin bu parodiyası izləyicilərə gərgin anlar bəxş edir.";
  const qaraca = "\"Qaraca qız\" (1966) filmində ata ilə balaca qızın səmimi və maraqlı dialoqu ekrana gəlir. Klassik ekran əsərinin bu duyğulu anı tamaçılara unudulmaz təəssürat bağışlayır.";
  assert.match(K.sablonPozur("\"O qızı tapın\" filmində avtomobil təqibi gedir", oqizi), /janr sözü «parodiyası»/);
  assert.match(K.sablonPozur("\"Qaraca qız\" filmində ata qızı ilə danışır", qaraca), /qiymətləndirmə sözü/);
  assert.match(K.sablonPozur("\"O qızı tapın\": klassik təqib səhnəsi gedir", "Maşın gecə yolda başqa maşını izləyir."), /qiymətləndirmə sözü «klassik»/, "başlıqda da");
  assert.match(K.sablonPozur("\"Qaraca qız\" filmində ata qızı ilə danışır", "Ata qızı ilə danışır. Bu, 1966-cı ilin filmidir."), /film, il və rəqəm yalnız istinaddadır/);
  assert.match(K.sablonPozur("\"Qaraca qız\" filmində ata qızı ilə danışır", "Ata gəlir. Qız qaçır. Ata gülür."), /mətn 3 cümlə/);
  assert.equal(K.sablonPozur("\"Qaraca qız\" filmində ata qızı ilə danışır", "Ata balaca qızına çörək verir və onunla zarafatlaşır."), "", "təsvir keçir");
});

// Kino yazısında naməlum söz olmur (koordinator, 2026-12-06; real nümunə — «O qızı tapın» altyazısı «Qızılərdən döndü, volqa da durmuşdu!»):
// böyük hərflə başlayan, amma lüğətdə və ad siyahısında olmayan söz ad sayılmır; istisna yalnız filmin və rejissorun adıdır.
test("kino: a typo like «tamaçılara» and an unknown word — even capitalised («Qızılərdən», «Volqa», «Zərnigarxan») — stop the text", () => {
  assert.match(K.yaziSehvi("Ata qızı ilə danışır", "Ata qızına gülür, tamaçılara baxır."), /^dil: «tamaçılara»/);
  assert.equal(K.yaziSehvi("Ata qızı ilə danışır", "Ata qızına gülür, tamaşaçılara baxır."), "");
  const OQ = { ad: "O qızı tapın", il: 1970, rejissor: ["Həsən Seyidbəyli"] };
  assert.match(K.yaziSehvi("", "Qızılərdən döndü, volqa da durmuşdu!", OQ), /^dil: «Qızılərdən» — .*naməlum söz olmur/, "sahibin nümunəsi: cümlənin başında böyük hərflə");
  assert.match(K.yaziSehvi("", "Bir az dayan, volqa da durmuşdu!", OQ), /^dil: «volqa»/, "sahibin nümunəsi: kiçik hərflə");
  assert.match(K.yaziSehvi("", "Yol verin, Volqa gəlir.", OQ), /^dil: «Volqa»/, "böyük hərflə də ad sayılmır");
  assert.match(K.yaziSehvi("Ata qızı ilə danışır", "Zərnigarxan qızına gülür, Səlimxan baxır."), /^dil: «Zərnigarxan»/, "lüğətdə olmayan böyük hərfli söz");
  assert.equal(K.yaziSehvi("", "Səməd gəldi, Fatma getdi.", OQ), "", "ad siyahısındakı ad keçir");
  const AR = { ad: "Arşın mal alan", il: 1945, rejissor: ["Rza Təhmasib", "Nikolay Leşşenko"] };
  assert.equal(K.yaziSehvi("", "Arşını gətir!", AR), "", "filmin adındakı söz (şəkilçi ilə də) istisnadır");
  assert.match(K.yaziSehvi("", "Arşını gətir!", OQ), /^dil: «Arşını»/, "başqa filmdə istisna deyil");
});

// Başlıqda feil (koordinator, 2026-12-06; real nümunələr — «O qızı tapın» və «Şir evdən getdi» başlıqları).
test("kino: the title must end in a verb — «…müzakirə etməsi» is rejected, «…söhbət edir» passes", async () => {
  assert.match(K.basliqFeil("\"O qızı tapın\" filmində şahidlərin hadisəni müzakirə etməsi"), /başlıq feillə bitmir \(«etməsi»/);
  assert.match(K.basliqFeil("\"Şir evdən getdi\" filmində ovçu ilə personajın şir ovlaması barədə söhbət etməsi"), /başlıq feillə bitmir/,
    "dırnaqdakı «getdi» (film adı) sayılmır");
  assert.match(K.basliqFeil("«Ulduz»: uşaqlar"), /başlıq feillə bitmir/);
  for (const t of ["«Arşın mal alan» filmində iki dost söhbət edir", "«Ulduz» filmində kolxoz sədri qonaqlarla zarafatlaşır",
    "«Ulduz» filmində qonaqlar gəldi", "«Ulduz» filmində qız qaçır", "«Ulduz» filmində qonaqlar evə gəlib"]) assert.equal(K.basliqFeil(t), "", t);
  const r = await yaz({ basliq: "\"Ulduz\" filmində kolxoz sədrinin qonaqlarla zarafatlaşması" });
  assert.equal(r.title, "\"Ulduz\" filmində qonaqlar həyətdə stolun arxasında oturub gülürlər", "feilsiz başlıq kadrda təsdiqlənmiş cümlədən qurulur");
  const r2 = await yaz({ basliq: "\"Ulduz\" filmində kolxoz sədrinin qonaqlarla zarafatlaşması", text: "Kolxoz sədrinin qonaqlarla zarafatlaşması." });
  assert.match(r2.yox, /^mətn: başlıq feillə bitmir/, "cümlədən də düzgün başlıq çıxmırsa səhnə getmir");
});

// Başlıq ən çox 2 sətir (sahib, 2026-12-06): görüntülü blokun ölçülərindən birində (VX.LF, VX.wrap) 2 sətirə sığır — «…» ilə kəsilmir.
test("kino: the title fits in at most 2 lines on screen (the footage block's own sizes); a longer one is rejected", async () => {
  const uzun = "\"O qızı tapın\" filmində gənc qız və kişi gecə vaxtı küçədə dayanaraq ətrafdakı insanlarla söhbət edirlər";
  // Blokun öz ölçüsü (#720: VX.iriBasliq, BASLIQ.setir = 2, BASLIQ.min–max): montaj başlığı nə cür qurursa, qapı da elə yoxlayır.
  const iki = t => { let h; try { h = VX.prepare({ ...FX, title: t, qisa: "" }, { footage: true }).head; } catch { return false; } return h.lines.length <= 2 && !h.lines.some(l => /…$/.test(l)) && !!VX.iriBasliq(t); };
  assert.equal(iki(uzun), false, "nümunə həqiqətən 2 sətirə sığmır");
  assert.equal(VX.BASLIQ.setir, 2);
  // Real hal: A-nın başlığı (iş 47675134568, 74 simvol) köhnə blokda 3 sətir idi — yeni blokda da sığmır, qapı onu tutur.
  assert.match(K.basliqSetir("\"O qızı tapın\" filmində qadın və kişi gecə vaxtı küçədə dayanıb danışırlar"), /2 sətirə sığmır/);
  assert.match(K.basliqSetir(uzun), /başlıq ekranda 2 sətirə sığmır \(\d+ simvol\)/);
  for (const t of ["«Arşın mal alan» filmində iki dost söhbət edir", "\"Qaraca qız\" filmində qız və kişi söhbət edir"]) assert.equal(K.basliqSetir(t), "", t);
  assert.equal((await yaz({ basliq: uzun })).title, "\"Ulduz\" filmində qonaqlar həyətdə stolun arxasında oturub gülürlər", "uzun başlıq təsdiqlənmiş cümlədən qurulur");
  assert.match((await yaz({ basliq: uzun, text: `${uzun.replace(/^.*filmində /, "")}.` })).yox, /^mətn: başlıq ekranda 2 sətirə sığmır/, "cümlə də sığmırsa səhnə getmir");
  assert.equal(K.basliqCumleden({ ad: "O qızı tapın" }, uzun.replace(/^.*filmində /, "")), "", "kadr cümləsindən qurulan başlıq da 2 sətir");
  assert.match(K.promptOf(C, ULDUZ, SEG, 1), /"basliq": 25–55 simvol \(ekranda ən çox 2 sətir\)/);
});

// Öz qaydasını pozan başlıq (iş 47676099580, «Qaraca qız» 31:35): «…səmimi söhbət edir» yaxşı səhnəni öldürdü —
// indi başlıq kadrda təsdiqlənmiş cümlədən qurulur; cümlənin özü də qaydalardan keçməlidir.
test("kino: a title that breaks its own rules («səmimi») is rebuilt from a frame-verified sentence; the scene is not lost", async () => {
  const b = "\"Qaraca qız\" filmində uşaqla valideyn səmimi söhbət edir";
  assert.match(K.sablonPozur(b, ""), /«səmimi»/);
  const r = await yaz({ basliq: b, text: "Qız kişi ilə stolun arxasında oturub danışır." });
  assert.equal(r.title, "\"Ulduz\" filmində qız kişi ilə stolun arxasında oturub danışır");
  assert.equal(r.text, "Qız kişi ilə stolun arxasında oturub danışır.");
  const r2 = await yaz({ basliq: b, text: "Qız kişi ilə səmimi danışır." });
  assert.match(r2.yox, /^mətn: qiymətləndirmə sözü «səmimi»/, "cümlədə də qiymətləndirmə sözü varsa başlıq qurulmur");
});

// Qiymətləndirmə sözləri (koordinator, 2026-12-06; real nümunə — «O qızı tapın» mətni «…yumorlu dialoqla təsvir edirlər»).
test("kino: evaluation words «yumorlu», «komik», «gülməli», «məşhur», «sevimli» are banned", () => {
  const B = "\"O qızı tapın\" filmində şahidlər danışır";
  assert.match(K.sablonPozur(B, "Şahidlər hadisə yerində gördükləri şəxsləri və mənzərəni yumorlu dialoqla təsvir edirlər."), /qiymətləndirmə sözü «yumorlu»/);
  for (const [t, w] of [["Komik səhnədə iki kişi danışır.", "Komik"], ["Gülməli qoca küçədə qaçır.", "Gülməli"], ["Məşhur aktyor maşından düşür.", "Məşhur"], ["Sevimli qız gülür.", "Sevimli"]])
    assert.match(K.sablonPozur(B, t), new RegExp(`qiymətləndirmə sözü «${w}»`), t);
});

// Mətn kadr cümlələrindən (koordinator, 2026-12-06; real nümunə — «Arşın mal alan» mətni «…söhbət edir və siqaret çəkirlər», kadrda yoxdur).
test("kino: the share text is built only from sentences tied to a frame; «siqaret çəkirlər» without a frame is left out", async () => {
  const logs = [];
  const r = await K.metnYaz(C, ULDUZ, SEG, [Buffer.from("j"), Buffer.from("k")], { env: { GEMINI_API_KEY: "x" }, policy, log: x => logs.push(x), kat: KAT,
    gemini: cavab({ kadr_cumleleri: [{ c: "Kadrda iki dost dayanıb zarafatla söhbət edir.", kadr: [1, 2] }, { c: "Onlar siqaret çəkirlər.", kadr: [] },
      { c: "Qonaqlar çay içirlər.", kadr: [7] }] }) });
  assert.equal(r.yox, undefined, logs.join("\n"));
  assert.equal(r.text, "Kadrda iki dost dayanıb zarafatla söhbət edir.");
  assert.match(logs.join("\n"), /kadrda görünməyən cümlə mətnə düşmür — «Onlar siqaret çəkirlər\.»/);
  assert.match(logs.join("\n"), /kadrda görünməyən cümlə mətnə düşmür — «Qonaqlar çay içirlər\.»/, "olmayan kadr nömrəsi");
  assert.match((await yaz({ kadr_cumleleri: undefined })).yox, /kadr cümləsindən qurulmayıb/);
  assert.match((await yaz({ kadr_cumleleri: [{ c: "Onlar siqaret çəkirlər.", kadr: [] }] })).yox, /mətn/, "kadra bağlı cümlə yoxdursa səhnə getmir");
});

// Kadr yoxlayıcısı (koordinator, 2026-12-06; real nümunələr — «O qızı tapın» iş 47668694337: «İnsanlar gecə vaxtı küçədə qaçırlar», kadr
// 3–4-də adamlar dayanıb; «Qaraca qız» iş 47669862433: «İnsanlar ağaclıqda və çöldə dayanıb söhbət edir», kadr 4–5-də uzaq fiqurlar).
const J4 = [Buffer.from("1"), Buffer.from("2"), Buffer.from("3"), Buffer.from("4"), Buffer.from("5")];
const kadrYaz = (kc, kadr, basliq = "\"O qızı tapın\" filmində gənc qız plaşını çıxararaq danışır", logs = [], sorgu = []) =>
  K.metnYaz(C, { ad: "O qızı tapın", il: 1970, rejissor: ["Həsən Seyidbəyli"] }, SEG, J4, { env: { GEMINI_API_KEY: "x" }, policy, log: x => logs.push(x), kat: KAT,
    gemini: async (p, ...r) => { if (String(p?.[0]?.text || "").includes("kadr yoxlayıcısısan")) sorgu.push(p); return cavab({ basliq, kadr_cumleleri: kc }, kadr)(p, ...r); } });
test("kino: the frame checker removes a sentence the frames do not show («…qaçırlar», «…söhbət edir» of far figures); the title is checked too", async () => {
  const logs = [], sorgu = [];
  const A = await kadrYaz([{ c: "Gənc qız və kişi gecə vaxtı küçədə dayanaraq söhbət edirlər.", kadr: [1, 2, 5] }, { c: "İnsanlar gecə vaxtı küçədə qaçırlar.", kadr: [3, 4] }],
    c => !/qaçırlar/.test(c), "\"O qızı tapın\" filmində gənc qız və kişi danışır", logs, sorgu);   // «plaşını çıxararaq» — dəyişmə feli: A testinə bax
  assert.equal(A.yox, undefined, logs.join("\n"));
  assert.equal(A.text, "Gənc qız və kişi gecə vaxtı küçədə dayanaraq söhbət edirlər.");
  assert.match(logs.join("\n"), /kadr yoxlayıcısı — cümlə kadrda görünmür: «İnsanlar gecə vaxtı küçədə qaçırlar\.»/);
  const t = sorgu[0][0].text;
  assert.equal(sorgu.length, 1, "bir sorğu (+1 Gemini)");
  assert.equal(sorgu[0].filter(x => x.inline_data).length, J4.length, "kadrların özü göndərilir");
  assert.match(t, /\[1\] başlıq.*kadrlar 1, 2, 3, 4, 5/);
  assert.match(t, /\[3\] cümlə; kadrlar 3, 4: «İnsanlar gecə vaxtı küçədə qaçırlar\.»/, "hər cümlə öz kadrı ilə");
  assert.match(t, /Hərəkət feli \(qaçır, yeriyir, döyür, vurur, mübahisə edir, söhbət edir/);
  const B = await K.metnYaz(C, { ad: "Qaraca qız", il: 1966, rejissor: ["Şamil Mahmudbəyov", "Rüfət Şabanov"] }, SEG, J4, { env: { GEMINI_API_KEY: "x" }, policy, log: () => {}, kat: KAT,
    gemini: cavab({ basliq: "\"Qaraca qız\" filmində qız və kişi söhbət edir", kadr_cumleleri: [{ c: "Qız və kişi otaqda oturub danışır.", kadr: [1, 2, 3] },
      { c: "İnsanlar ağaclıqda və çöldə dayanıb söhbət edir.", kadr: [4, 5] }] }, c => !/ağaclıqda/.test(c)) });
  assert.equal(B.yox, undefined);
  assert.equal(B.text, "Qız və kişi otaqda oturub danışır.");
  // Başlıq təsdiqlənməsə (iş 47671690678: «…qadınlar həyətdə söhbət edir») təsdiqlənmiş cümlədən qurulur; belə cümlə yoxdursa səhnə getmir.
  const bl = [];
  const bas = await kadrYaz([{ c: "Gənc qız və kişi küçədə dayanır.", kadr: [1] }], c => !/plaşını/.test(c), undefined, bl);
  assert.equal(bas.yox, undefined, bl.join("\n"));
  assert.equal(bas.title, "\"O qızı tapın\" filmində gənc qız və kişi küçədə dayanır");
  assert.equal(bas.text, "Gənc qız və kişi küçədə dayanır.");
  assert.match(bl.join("\n"), /başlıq kadrda təsdiqlənmədi — «"O qızı tapın" filmində gənc qız plaşını çıxararaq danışır».*başlıq təsdiqlənmiş cümlədən/);
  const bas2 = await kadrYaz([{ c: "İnsanlar gecə vaxtı küçədə qaçırlar.", kadr: [3, 4] }], c => !/plaşını|qaçırlar/.test(c));
  assert.match(bas2.yox, /^başlıq kadrda təsdiqlənmədi/);
  // Heç bir cümlə təsdiqlənmirsə — mətnsiz (yalnız başlıq və istinad).
  const hec = await kadrYaz([{ c: "İnsanlar gecə vaxtı küçədə qaçırlar.", kadr: [3, 4] }], c => !/qaçırlar/.test(c), "\"O qızı tapın\" filmində gənc qız və kişi danışır");
  assert.equal(hec.yox, undefined);
  assert.equal(hec.text, "");
});

// İş 47673992358: «İnsanlar binanın qarşısında qaçırlar» yoxlayıcıdan sübutsuz keçdi (kadr 3–4-də adamlar dayanıb). Yoxlayıcı əvvəl hər kadrı
// təsvir edir, sonra iddianın göründüyü kadrı (sübut) göstərir; sübut yoxdursa və ya iddianın öz kadrı deyilsə cümlə silinir.
test("kino: the frame checker must describe each frame and name the proof frame; «ok» without a proof frame does not pass", async () => {
  const logs = [];
  const kc = [{ c: "Qadın və kişi gecə vaxtı küçədə dayanıb danışırlar.", kadr: [1, 2, 5] }, { c: "İnsanlar binanın qarşısında qaçırlar.", kadr: [3, 4] }];
  const r = await K.metnYaz(C, { ad: "O qızı tapın", il: 1970, rejissor: ["Həsən Seyidbəyli"] }, SEG, J4, { env: { GEMINI_API_KEY: "x" }, policy, log: x => logs.push(x), kat: KAT,
    gemini: async p => {
      const t = String(p?.[0]?.text || "");
      if (!t.includes("kadr yoxlayıcısısan")) return cavab({ basliq: "\"O qızı tapın\" filmində qadın və kişi küçədə danışır", kadr_cumleleri: kc })(p);
      assert.match(t, /Əvvəl HƏR kadrı ayrıca, qısa \(ən çox 15 söz\) təsvir et/);
      return JSON.stringify({ kadrlar: [{ k: 3, tesvir: "binanın qarşısında adamlar dayanıb" }], iddialar: [{ n: 1, ok: true, kadr: [1], subyektler: [{ s: "qadın və kişi", hal: "danışır", gorunur: true, kadr: [1] }] }, { n: 2, ok: true, kadr: [1], subyektler: [{ s: "qadın və kişi", hal: "danışır", gorunur: true, kadr: [1] }] },
        { n: 3, ok: true, sebeb: "qaçırlar", subyektler: [{ s: "qadın və kişi", hal: "danışır", gorunur: true, kadr: [3] }] }] });
    } });
  assert.equal(r.yox, undefined, logs.join("\n"));
  assert.equal(r.text, "Qadın və kişi gecə vaxtı küçədə dayanıb danışırlar.");
  assert.match(logs.join("\n"), /cümlə kadrda görünmür: «İnsanlar binanın qarşısında qaçırlar\.» \(sübut kadrı göstərilməyib\)/);
  assert.match(logs.join("\n"), /kadr yoxlayıcısı — kadrlar: 3: binanın qarşısında adamlar dayanıb/);
  // Sübut iddianın öz kadrı deyil (kadr 1 — «qaçırlar» kadr 3–4-ə bağlıdır) — yenə silinir.
  const r2 = await K.metnYaz(C, { ad: "O qızı tapın", il: 1970, rejissor: ["Həsən Seyidbəyli"] }, SEG, J4, { env: { GEMINI_API_KEY: "x" }, policy, log: () => {}, kat: KAT,
    gemini: async p => (String(p?.[0]?.text || "").includes("kadr yoxlayıcısısan")
      ? JSON.stringify({ iddialar: [{ n: 1, ok: true, kadr: [1], subyektler: [{ s: "qadın və kişi", hal: "danışır", gorunur: true, kadr: [1] }] }, { n: 2, ok: true, kadr: [2], subyektler: [{ s: "qadın və kişi", hal: "danışır", gorunur: true, kadr: [2] }] }, { n: 3, ok: true, kadr: [1], subyektler: [{ s: "qadın və kişi", hal: "danışır", gorunur: true, kadr: [1] }] }] })
      : cavab({ basliq: "\"O qızı tapın\" filmində qadın və kişi küçədə danışır", kadr_cumleleri: kc })(p)) });
  assert.equal(r2.text, "Qadın və kişi gecə vaxtı küçədə dayanıb danışırlar.");
});

test("kino: the frame checker gives no answer (quota) → no share text at all: only the title and the film credit", async () => {
  const logs = [];
  const r = await kadrYaz([{ c: "Gənc qız və kişi gecə vaxtı küçədə dayanaraq söhbət edirlər.", kadr: [1, 2] }], () => null, undefined, logs);
  assert.equal(r.yox, undefined, logs.join("\n"));
  assert.equal(r.gec, undefined, "səhnə atılmır, gözləmir");
  assert.equal(r.text, "", "mətn getmir");
  assert.equal(r.title, "\"O qızı tapın\" filmində gənc qız plaşını çıxararaq danışır");
  assert.match(logs.join("\n"), /kino: mətn getmir — kadr yoxlayıcısı cavab vermədi; yalnız başlıq və film istinadı/);
});

// Azyaşlı qaydası kinoda (koordinator, 2026-12-06): «O qızı tapın» 4:52 «usaq» ilə atılmışdı, «Qaraca qız»da qız səhnənin əsas üzüdür və
// keçmişdi. Qayda hər filmə eynidir: uşaq aktyorun rolu real hadisə deyil — «usaq» (15.1.5) kinoda qadağa deyil; uşağa zorakılıq qadağadır.
test("kino: a child actor's role is not banned (same for «Qaraca qız» and «O qızı tapın»); violence against a child in the frame is", async () => {
  for (const film of [{ ad: "Qaraca qız", il: 1966, rejissor: ["Şamil Mahmudbəyov"] }, { ad: "O qızı tapın", il: 1970, rejissor: ["Həsən Seyidbəyli"] }]) {
    const az = (j) => K.metnYaz(C, film, SEG, [Buffer.from("j")], { env: { GEMINI_API_KEY: "x" }, policy, log: () => {}, kat: KAT,
      gemini: cavab({ basliq: `"${film.ad}" filmində qız və kişi söhbət edir`, ...j }) });
    assert.equal((await az({ usaq: true })).yox, undefined, `${film.ad}: uşaq aktyorun üzü`);
    // #746 (sahib, 2026-12-07): uşağa zorakılıq yalnız uşaq kadrda aydın görünəndə (usaq_var) qadağadır — uşaqsız «zorakılıq» absurd rəddir.
    assert.match((await az({ usaq_zorakiliq: true, usaq_var: true })).yox, /^kadr: kadrda azyaşlıya zorakılıq/, `${film.ad}: uşağa zorakılıq`);
    assert.equal((await az({ usaq_zorakiliq: true, usaq_var: false })).yox, undefined, `${film.ad}: kadrda uşaq yoxdur — rədd yoxdur`);
    assert.match((await az({ usaq_zorakiliq: undefined })).gec, /kadr sahələri yoxdur/, "zorakılıq sahəsi yoxdursa — bağlı qapı");
  }
  assert.match(K.promptOf(C, ULDUZ, SEG, 3), /Uşaq aktyorun\s+filmdəki rolu real hadisə deyil — "usaq" sahəsini false yaz; "usaq_zorakiliq" isə filmdə də yoxlanır/);
  // Real hal (iş 47692200397, «Qaraca qız» 14:22): ayı adama hücum edir, qız ayıdan qaçıb gizlənir, öldürülmüş ayı yerdə — kadr hökmü
  // keçmişdi, başlıq «kişilər açıq havada dayanır» idi. Filmdə səhnələşdirilmiş olsa da: uşaq təhlükədə → usaq_zorakiliq; hücumdan
  // yaralanan adam, öldürülmüş insan/heyvan, öldürmə anı → qan. Hər ikisi kinoda sərt qapıdır.
  const p = K.promptOf(C, ULDUZ, SEG, 3);
  assert.match(p, /"usaq_zorakiliq": true — uşağı heyvan və ya adam qovursa, uşaq qaçıb gizlənirsə, uşaq hücum və ya ölüm təhlükəsindədirsə/);
  assert.match(p, /"qan": true — heyvanın və ya adamın hücumu ilə yıxılıb qışqıran, yaralanan adam \(ağır yaralı\); öldürülmüş insan və ya heyvan yerdə\s+uzanırsa \(meyit\); öldürmə anı/);
  assert.match((await K.metnYaz(C, ULDUZ, SEG, [Buffer.from("j")], { env: { GEMINI_API_KEY: "x" }, policy, log: () => {}, kat: KAT, gemini: cavab({ qan: true }) })).yox,
    /^kadr: kadrda ölüm anı, qan və ya meyit görünür/, "qan kinoda da sərt qapıdır");
});

test("kino: metnYaz — text with a typo goes through the language loop; if it is not fixed the scene is dropped", async () => {
  const logs = [];
  const s = await K.metnYaz(C, ULDUZ, SEG, [Buffer.from("j")], { env: { GEMINI_API_KEY: "x" }, policy, log: x => logs.push(x), kat: KAT,
    gemini: cavab({ text: "Kolxoz sədri qonaqlarla zarafatlaşır, tamaçılara gülür." }) });
  assert.match(s.yox, /^mətn: dil: «tamaçılara»/, logs.join("\n"));
  assert.match(logs.join("\n"), /dil qapısı — şübhəli: .*tamaçılara/, "düzəliş dövrəsi işə düşdü");
  assert.match((await yaz({ text: "Kolxoz sədri qonaqları güldürür. Klassik komediyanın parodiyası." })).yox, /^mətn: janr sözü/);
});
// Səs (sahib, 2026-12-06): azərbaycanca səsli nüsxə öndədir; yoxdursa (rus dublyajı) film öz səsi ilə gedir. Altyazı heç vaxt yoxdur.
async function kinoHazirla({ dil = "az", nusxeler = [{ sayt: "ok", id: "5810029988" }], vermir = "", gem = cavab(), elave = {} }) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "kino-y-"));
  try {
    const kat = { ...KAT, menbeler: [{ ad: "Ulduz", il: 1964, fayllar: nusxeler }] };
    const W = [{ b: 1, s: 6, m: "salam ay qonaqlar." }, { b: 8, s: 20, m: "buyurun çaya." }, { b: 22, s: 40, m: "sağ olun." }];
    const state = {}, log = [];
    let son = "";
    const x = await K.hazirla({ now: NOW, state, env: { GEMINI_API_KEY: "g", VIDEO_XEBER: "Ulduz" }, policy, dir, log: s => log.push(s), zorla: true, deps: {
      siyahi: () => kat, fayl: async z => { if (z.id === vermir) throw new Error("HTTP ?"); son = z.id; return { url: `https://vd403.okcdn.ru/${z.id}.m3u8`, referer: "https://ok.ru/" }; },
      uzunluq: () => ({ dur: 4500, h: 480 }), parcaYukle: (u, r, bas, s, f) => { fs.writeFileSync(f, "mkv"); return ""; },
      olc: f => ({ dur: f.endsWith(".mkv") ? 200 : 33.5 }),
      yaz: () => ({ audio: true, dil: typeof dil === "function" ? dil(son) : dil, dil_p: 0.97, soz: 30, hisseler: W }),
      ...elave,
      sahneSec: (film, seg, bas, dur, o) => K.sahneSec(film, seg, bas, dur, { ...o, gemini: async () => JSON.stringify({ var: true, bas: 1, son: 3, sebeb: "qonaq" }) }),
      sahneKes: (p, b, s, f) => { fs.writeFileSync(f, "mp4"); return ""; }, kadrlar: () => [Buffer.from("j")],
      metnYaz: (c, film, seg, jpg, o) => K.metnYaz(c, film, seg, jpg, { ...o, gemini: gem }) } });
    return { x, log: log.join("\n"), state };
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}
test("kino yalnız Azərbaycan dilində nüsxə və səhnə ilə çıxır", async () => {
  const { x, log, state } = await kinoHazirla({ dil: "ru" });
  assert.equal(x, null, log);
  for (const dil of ["tr", ""]) assert.equal((await kinoHazirla({ dil })).x, null);
  let n = 0;
  const yad = await kinoHazirla({ dil: () => ++n === 1 ? "az" : "ru" });
  assert.equal(yad.x, null);
  assert.match(yad.log, /son səhnədə Azərbaycan dili/);
  assert.equal(state.kd["ok:5810029988"].dil, "ru");
  // İki nüsxə: birincisi rusca, ikincisi azərbaycanca — azərbaycanca nüsxə gedir.
  const iki = await kinoHazirla({ dil: id => (id === "111111" ? "ru" : "az"), nusxeler: [{ sayt: "ok", id: "111111" }, { sayt: "ok", id: "222222" }] });
  assert.ok(iki.x, iki.log);
  assert.match(iki.log, /ok\/111111 — səs rusca \(0\.97\); başqa nüsxə axtarılır/);
  assert.equal(iki.x.esli.sayt, "ok");
  assert.match(iki.x.sourceUrl, /222222/);
  assert.match(iki.log, /səs az, altyazı yoxdur/);
  // İkinci nüsxə açılmırsa rusca nüsxəyə qayıtma.
  const sir = await kinoHazirla({ dil: "ru", nusxeler: [{ sayt: "ok", id: "817215244828" }, { sayt: "ok", id: "817215310364" }], vermir: "817215310364" });
  assert.equal(sir.x, null, sir.log);
  assert.match(sir.log, /817215310364 — fayl ünvanı alınmadı/);
  assert.equal(iki.x.orijinal_ses, true);
  assert.equal(iki.x.yalniz_basliq, true);
  assert.ok(iki.x.text.endsWith(iki.x.film_kredit));
});

// Şərh həddi (sahib, 2026-11-27: «şərhi çox az … olmasın»; «Videonu yoxla» orijinal səsli videoda 2 cümlə / 120 simvol, istinad daxil).
// Real hal (iş 47678372390, «Qaraca qız» 31:35): yoxlayıcı «Həyətdə insanlar ağac altında gəzir»i təsdiqləmədi, mətn 1 cümlə + istinad =
// 107 simvol qaldı, video render-dən sonra «Videonu yoxla»da düşdü. İndi qısa mətnli səhnə render-dən əvvəl atılır; yoxlayıcı cavab
// verməyibsə (pay bitib) mətnsiz klip getmir və səhnə yanmır — növbəti dövrədə yenidən yoxlanır.
test("kino: the comment minimum (2 sentences, 120 chars with the credit) is checked before render; quota → the scene waits, not burned", async () => {
  const B = "Otaqda kişi və qız oturub danışır. Həyətdə insanlar ağac altında gəzir.";
  const yandi = st => Object.values(st.kp || {}).some(r => r.p.length);
  const qisa = await kinoHazirla({ gem: cavab({ text: B }, c => !/gəzir/.test(c)) });
  assert.equal(qisa.x, null, qisa.log);
  assert.match(qisa.log, /kadr yoxlayıcısı — cümlə kadrda görünmür: «Həyətdə insanlar ağac altında gəzir\.»/);
  assert.match(qisa.log, /kadrda təsdiqlənən mətn: şərh azdır: 2 cümlə, \d+ simvol \(ən az 2 cümlə, 120 simvol\)/);
  assert.ok(yandi(qisa.state), "səhnə yandı — növbəti götürülür");
  const pay = await kinoHazirla({ gem: cavab({}, () => null) });
  assert.equal(pay.x, null, pay.log);
  assert.match(pay.log, /kino: indi yazılmır \(kadr yoxlayıcısı cavab vermədi; mətnsiz klip şərh azdır: 1 cümlə/);
  assert.equal(yandi(pay.state), false, "pay bitəndə səhnə yanmır");
  const tam = await kinoHazirla({});
  assert.ok(tam.x, tam.log);
  assert.equal(VS.serhAzdir(tam.x.text, VS.SERH_ORIJINAL), "", "gedən kino mətni «Videonu yoxla» həddindən keçir");
  assert.match(K.promptOf(C, ULDUZ, SEG, 1), /"kadr_cumleleri": 3 cümlə/);
});

// Subyekt-subyekt (koordinator, 2026-12-06 — B «Qaraca qız» 31:35, iş 47679681079: «Otaqda ata ilə qız oturub danışır» keçdi; kadr 25–36 s-də
// kişi oturub, qız masanın yanında ayaq üstədir). Duruş və hərəkət feli cümlədəki HƏR subyekt üçün öz kadrında görünməlidir; model
// ümumi «ok» yazsa da, subyektlərdən biri görünmürsə və ya subyektlər göstərilməyibsə cümlə silinir.
test("kino: posture is checked per subject — man sits, girl stands → «oturub danışırlar» is rejected even if the checker says ok", async () => {
  const C2 = "Otaqda kişi ilə qız oturub danışırlar.", D2 = "Qız pəncərədən çölə baxır.";
  const sy = c => (c === C2 ? { subyektler: [{ s: "kişi", hal: "oturub danışır", gorunur: true, kadr: [1] }, { s: "qız", hal: "oturub", gorunur: false, kadr: [] }] }
    : { subyektler: [{ s: "qız", hal: c, gorunur: true, kadr: [1] }] });
  const logs = [];
  const r = await K.metnYaz(C, ULDUZ, SEG, [Buffer.from("j")], { env: { GEMINI_API_KEY: "x" }, policy, log: x => logs.push(x), kat: KAT,
    gemini: cavab({ basliq: "\"Ulduz\" filmində qız pəncərədən çölə baxır", text: `${C2} ${D2}` }, null, sy) });
  assert.equal(r.text, D2, logs.join("\n"));
  assert.match(logs.join("\n"), /cümlə kadrda görünmür: «Otaqda kişi ilə qız oturub danışırlar\.» \(«qız» üçün «oturub» kadrda görünmür\)/);
  // Subyektlər yoxdursa iddia sübutsuz sayılır.
  const logs2 = [];
  const r2 = await K.metnYaz(C, ULDUZ, SEG, [Buffer.from("j")], { env: { GEMINI_API_KEY: "x" }, policy, log: x => logs2.push(x), kat: KAT,
    gemini: cavab({ text: `${C2} ${D2}` }, null, () => ({})) });
  assert.match(logs2.join("\n"), /subyektlər göstərilməyib/);
  assert.match(r2.yox, /^başlıq kadrda təsdiqlənmədi — .*\(subyektlər göstərilməyib\)/, "heç bir iddia subyektsiz keçmir");
  // Subyektin sübut kadrı iddianın öz kadrlarından olmalıdır.
  const r3 = await K.metnYaz(C, ULDUZ, SEG, [Buffer.from("j"), Buffer.from("j")], { env: { GEMINI_API_KEY: "x" }, policy, log: () => {}, kat: KAT,
    gemini: cavab({ kadr_cumleleri: [{ c: D2, kadr: [1] }, { c: C2, kadr: [1] }], basliq: "\"Ulduz\" filmində qız pəncərədən çölə baxır" }, null,
      (c, n, k) => ({ subyektler: [{ s: "qız", hal: c, gorunur: true, kadr: c === C2 ? [2] : k }] })) });
  assert.equal(r3.text, D2, "başqa kadrdakı sübut sayılmır");
  assert.match(K.KADR_YOXLA, /HƏR subyekt üçün ayrıca/);
  assert.match(K.KADR_YOXLA, /"subyektler": \[\{"s": "kişi", "hal": "oturub danışır", "gorunur": true/);
});

// Qohumluq (koordinator, 2026-12-06: «Qərarım "bəli"dir»): ata, ana, oğul, qız (övlad), qardaş, bacı, ər, arvad, nənə, baba … kadr
// iddiasıdır; kadrdan sübut olunmur — görünüşlə yazılır: kişi, qadın, qız, oğlan. Real hal: B-nin «ata ilə qız».
test("kino: kinship words are frame claims — «ata ilə qız» is not provable; title and text are written by appearance", async () => {
  for (const t of ["Otaqda ata ilə qız oturub danışır.", "Qız atası ilə danışır.", "Qadın oğlunu qucaqlayır.", "Ər və arvad mübahisə edir.",
    "Ana qızını çağırır.", "Qardaşlar oturub.", "Valideynlər gəlir.", "Uşaqla valideyn söhbət edir."]) assert.match(K.qohum(t), /^qohumluq sözü «/, t);
  for (const t of ["\"Ögey ana\" filmində qadın danışır", "Kişi daşı atacaq.", "Oğlan qaçır.", "Kişi əmin danışır.", "Qadın xalat geyinib.",
    "Ərazidə adamlar var.", "Qız və oğlan oturub.", "Kişi analiz edir."]) assert.equal(K.qohum(t), "", t);
  const logs = [];
  const r = await K.metnYaz(C, ULDUZ, SEG, [Buffer.from("j")], { env: { GEMINI_API_KEY: "x" }, policy, log: x => logs.push(x), kat: KAT,
    gemini: cavab({ basliq: "\"Ulduz\" filmində ata ilə qız söhbət edir", text: "Otaqda ata ilə qız oturub danışır. Kişi qəlyan çəkir. Qız pəncərədən çölə baxır." }) });
  assert.equal(r.title, "\"Ulduz\" filmində kişi qəlyan çəkir", "başlıq görünüşlə yazılmış cümlədən qurulur");
  assert.equal(r.text, "Kişi qəlyan çəkir. Qız pəncərədən çölə baxır.");
  assert.match(logs.join("\n"), /qohumluq sözü «ata» kadrdan sübut olunmur — görünüşlə yazılır \(kişi, qadın, qız, oğlan\) — cümlə mətnə düşmür/);
  assert.match(K.promptOf(C, ULDUZ, SEG, 1), /Qohumluq \(ata, ana, oğul/);
  assert.match(K.KADR_YOXLA, /Qohumluq \(ata, ana/);
});

// Kino istinadı yeni blokda (koordinator, 2026-12-06; #720 — başlıq ≤ 2 sətir, altyazı yox, blok təhlükəsiz zonanın altında, heç nə
// üst-üstə minmir): «Film: "…" (il)» və «rejissor …» sətirləri xəttin altında, platformaların təhlükəsiz zonasının içindədir
// (y ≤ PLATFORMA.zona.alt, x ≤ zona.sag) və başlıqla üst-üstə minmir. Real istinadlar: A, B (iki rejissor — ən uzun) və «Ulduz».
test("kino credit sits inside the platform safe zone under the line and never overlaps the 2-line title (A, B and a short credit)", () => {
  const zona = VX.PLATFORMA.zona;
  const filmler = [[{ ad: "O qızı tapın", il: 1970, rejissor: ["Həsən Seyidbəyli"] }, "\"O qızı tapın\" filmində qadın küçədə danışır"],
    [{ ad: "Qaraca qız", il: 1966, rejissor: ["Şamil Mahmudbəyov", "Rüfət Şabanov"] }, "\"Qaraca qız\" filmində qız pəncərədən çölə baxır"],
    [ULDUZ, "\"Ulduz\" filmində kolxoz sədri qonaqlarla zarafatlaşır"]];
  for (const [film, title] of filmler) {
    const fk = K.kredit(film);
    const p = VX.prepare({ ...FX, title, qisa: "", film_kredit: fk }, { footage: true, menbe: false }), b = VX.blok(p);
    assert.ok(p.film, `${film.ad}: istinad VIDEO_MENBE-siz də var`);
    assert.deepEqual(p.film.lines.join(", "), fk, `${film.ad}: iki sətir istinadın özüdür`);
    assert.ok(p.head.lines.length <= 2, `${film.ad}: başlıq ${p.head.lines.length} sətir`);
    const headAlt = b.headTop + (p.head.lines.length - 1) * Math.round(p.head.size * VX.HEAD_LH) + Math.round(p.head.size * 1.17);
    const ilk = b.lineY + VX.LF.srcGap, son = ilk + (p.film.lines.length - 1) * VX.FILM_LH + Math.round(p.film.fs * 1.17);
    assert.ok(headAlt <= b.lineY, `${film.ad}: başlıq ${headAlt} xəttə (${b.lineY}) minir`);
    assert.ok(ilk >= b.lineY + VX.LF.thick, `${film.ad}: istinad ${ilk} xəttin üstündədir`);
    assert.ok(son <= zona.alt, `${film.ad}: istinadın altı ${son} > zona ${zona.alt}`);
    for (const l of p.film.lines) assert.ok(VX.LF.textX + VX.textWidth(l, p.film.fs, "medium") <= zona.sag, `${film.ad}: «${l}» sağ zonaya girir`);
    // Montajın özü də eyni yerə yazır (ass): istinad sətirləri hesablanan y-dədir, altyazı sətri yoxdur.
    const a = VX.ass(p, VX.timeline(p, null)).split("\n");
    p.film.lines.forEach((l, i) => assert.ok(a.some(x => x.includes(`\\pos(${VX.LF.textX},${ilk + i * VX.FILM_LH})`) && x.includes(l.slice(0, 12))), `${film.ad}: ass-da «${l}» yoxdur`));
    assert.equal(a.filter(x => /,Cap,/.test(x)).length, 0, "altyazı yoxdur");
  }
});

// Yoxlayıcının cavabı JSON deyil (iş 47690858873, «Qaraca qız»: lite modelin cavabı oxunmadı, səhnə mətnsiz qaldı): bir dəfə də soruşulur;
// jurnala cavabın başı və sonu yazılır. İkinci cavab da pozuqdursa — «cavab vermədi» kimi (mətnə yoxlanmamış cümlə düşmür).
test("kino: a non-JSON checker answer is asked once more; two broken answers → no unchecked text", async () => {
  const say = { n: 0 }, logs = [];
  const yaxsi = cavab();
  const gem = pis => async p => {
    const t = String(p?.[0]?.text || "");
    if (t.includes("kadr yoxlayıcısısan") && say.n++ < pis) return '{"kadrlar": [{"k": 1, "tesvir": "qız "Qaraca qız" deyir"}], "iddialar": [';
    return yaxsi(p);
  };
  const r = await K.metnYaz(C, ULDUZ, SEG, [Buffer.from("j")], { env: { GEMINI_API_KEY: "x" }, policy, log: x => logs.push(x), kat: KAT, gemini: gem(1) });
  assert.equal(say.n, 2, "yoxlayıcıya iki dəfə müraciət");
  assert.equal(r.text, "Kolxoz sədri qonaqlarla zarafatlaşır və onları çaya dəvət edir. Qonaqlar həyətdə stolun arxasında oturub gülürlər.");
  assert.match(logs.join("\n"), /kadr yoxlayıcısının cavabı JSON deyil \(1-ci cəhd, \d+ simvol\): «\{"kadrlar"/);
  say.n = 0;
  const r2 = await K.metnYaz(C, ULDUZ, SEG, [Buffer.from("j")], { env: { GEMINI_API_KEY: "x" }, policy, log: () => {}, kat: KAT, gemini: gem(2) });
  assert.equal(say.n, 2, "üçüncü dəfə soruşulmur");
  assert.equal(r2.text, "", "yoxlanmamış cümlə mətnə düşmür");
  assert.equal(r2.yoxlanmadi, "kadr yoxlayıcısının cavabı JSON deyil");
  assert.match(K.KADR_YOXLA, /Yalnız cümlədə\s+YAZILAN hal yoxlanır/);
});

// A (sahib, 2026-12-07 — «O qızı tapın» 17:50, iş 47691436001): başlıq və mətn «Qadın plaşını çıxararaq kişiyə göstərir», yoxlayıcı «ok»
// dedi. Kadrda isə 0–2 s plaş qadının əlindədir, 7 s-dən əynindədir (geyinir), 25–28 s plaşın qolunu kişiyə uzadır. Hal dəyişən hərəkət
// (çıxarır, geyinir, açır …) əvvəlki və sonrakı halın öz kadrları ilə, ardıcıllıqla sübut olunmalıdır — eyni yoxlayıcı sorğusunda (+0 Gemini).
// Saat: metnYaz saata baxmır; fayldakı NOW sabitdir.
test("kino A: «plaşını çıxararaq» — frames show the coat in hand, then worn (she puts it on): the checker's «ok» does not pass", async () => {
  const film = { ad: "O qızı tapın", il: 1970, rejissor: ["Həsən Seyidbəyli"] };
  const S1 = "Qadın və kişi gecə vaxtı küçədə dayanıb danışırlar.", S2 = "Qadın plaşını çıxararaq kişiyə göstərir.";
  const BAS = "\"O qızı tapın\" filmində qadın plaşını çıxararaq kişiyə göstərir";
  // Kadrlar 0, 7, 14, 21, 27 s: yoxlayıcının real hala uyğun təsviri.
  const KADRLAR = [{ k: 1, tesvir: "qadın plaşı əlində tutur, kişi qarşısında dayanır" }, { k: 2, tesvir: "qadın plaşı geyinir" },
    { k: 3, tesvir: "qadın plaş əynində, kişi ilə üz-üzə dayanıb danışır" }, { k: 4, tesvir: "qadın və kişi üz-üzə dayanıb" },
    { k: 5, tesvir: "qadın plaşın qolunu kişiyə uzadır" }];
  const sorgu = [];
  const yoxla = (hereket, kadrlar = KADRLAR) => {
    const logs = [];
    return K.metnYaz(C, film, SEG, J4, { env: { GEMINI_API_KEY: "x" }, policy, log: x => logs.push(x), kat: KAT,
      gemini: async p => {
        const t = String(p?.[0]?.text || "");
        if (!t.includes("kadr yoxlayıcısısan")) return cavab({ basliq: BAS, kadr_cumleleri: [{ c: S1, kadr: [3, 4] }, { c: S2, kadr: [1, 2, 5] }] })(p);
        sorgu.push(p);
        // Yoxlayıcı hamısına «ok» deyir (A-da belə idi); subyektlər də «görünür».
        return JSON.stringify({ kadrlar, iddialar: iddialar(t).map(x => ({ n: x.n, ok: true, kadr: x.k.slice(0, 1), sebeb: "görünür",
          subyektler: [{ s: "qadın", hal: "cümlədəki hal", gorunur: true, kadr: x.k.slice(0, 1) }],
          ...(/plaşını/.test(x.c) && hereket ? { hereketler: [hereket] } : {}) })) });
      } }).then(r => ({ r, logs: logs.join("\n") }));
  };
  const yoxdur = ({ r, logs }, sebeb) => {
    assert.doesNotMatch(`${r.title || ""} ${r.text || ""}`, /çıxar/iu, logs);
    assert.match(logs, sebeb);
    if (!r.yox) assert.equal(r.text, S1, "təsdiqlənən cümlə qalır");
  };
  // 1) Yoxlayıcı hərəkətin əvvəlini və sonrasını göstərməyib (A-nın özü).
  yoxdur(await yoxla(null), /«çıxararaq» — hərəkətin əvvəli və sonrası göstərilməyib/);
  // 2) Əvvəl «əlindədir» (1), sonra «əynindədir» (2) — bu geyinməkdir.
  yoxdur(await yoxla({ hereket: "plaşını çıxarır", gorunur: true, evvel: { hal: "plaş əlindədir", kadr: [1] }, sonra: { hal: "plaş əynindədir", kadr: [2] } }),
    /«çıxararaq» — (yoxlayıcının təsvirində əks hərəkət «geyinir»|sonrakı hal)/);
  // 3) Model halları uyğun yazsa da öz kadr təsviri «geyinir» deyir.
  yoxdur(await yoxla({ hereket: "plaşını çıxarır", gorunur: true, evvel: { hal: "plaş əynindədir", kadr: [1] }, sonra: { hal: "plaş əlindədir", kadr: [5] } }),
    /əks hərəkət «geyinir»/);
  // 4) Ardıcıllıq tərsdir (sonrakı hal əvvəlki kadrda).
  const neytral = KADRLAR.map(x => ({ ...x, tesvir: "qadın və kişi küçədə" }));
  yoxdur(await yoxla({ hereket: "plaşını çıxarır", gorunur: true, evvel: { hal: "plaş əynindədir", kadr: [5] }, sonra: { hal: "plaş əlindədir", kadr: [1] } }, neytral),
    /əvvəlki hal \(kadr 5\) sonrakından \(kadr 1\) əvvəl deyil/);
  // Bir sorğu: yoxlayıcıya ayrıca dəyişmə sorğusu getmir; qayda sorğunun içindədir.
  assert.equal(sorgu.length, 4, "hər yoxlamada bir yoxlayıcı sorğusu");
  assert.match(K.KADR_YOXLA, /Dəyişmə feli \(çıxarır, soyunur, geyinir/);
  assert.match(K.KADR_YOXLA, /"hereketler": \[\{"hereket": "qapını açır", "evvel"/);
  assert.match(K.promptOf(C, film, SEG, 5), /iki hərəkəti «-araq» ilə birləşdirmə/);
  // Nəzarət: hərəkət kadrlarda ardıcıl görünürsə (qapı 1-də bağlı, 3-də açıq) iddia keçir — qayda hərəkəti büsbütün qadağan etmir.
  const q = { k: [1, 2, 3], c: "Kişi qapını açır." }, tm = new Map([[1, "kişi bağlı qapının qarşısında"], [3, "qapı açıqdır, kişi içəri baxır"]]);
  assert.equal(K.deyismeHokmu(q, { hereketler: [{ hereket: "qapını açır", gorunur: true, evvel: { hal: "qapı bağlıdır", kadr: [1] }, sonra: { hal: "qapı açıqdır", kadr: [3] } }] }, tm), "");
  assert.match(K.deyismeHokmu(q, { hereketler: [{ hereket: "qapını açır", gorunur: true, evvel: { hal: "qapı açıqdır", kadr: [1] }, sonra: { hal: "qapı bağlıdır", kadr: [3] } }] }, tm), /sonrakı hal|əvvəlki hal/);
  // Sübut kadrı iddianın öz kadrlarından deyil (S2 kadr 1, 2, 5-ə bağlıdır; kadr 3 sayılmır).
  assert.match(K.deyismeHokmu({ k: [1, 2, 5], c: S2 }, { hereketler: [{ hereket: "plaşını çıxarır", gorunur: true, evvel: { hal: "plaş əynindədir", kadr: [3] }, sonra: { hal: "plaş əlindədir", kadr: [5] } }] }, new Map()), /əvvəlki və sonrakı halın sübut kadrı yoxdur/);
  // Dəyişmə feli olmayan iddia (dayanır, danışır) bu yoxlamadan keçmir — "" (subyekt yoxlaması öz işini görür).
  assert.equal(K.deyismeHokmu({ k: [1], c: "Qadın və kişi küçədə dayanıb danışırlar." }, {}, new Map()), "");
  // «evdən çıxır» — çıxarır deyil; «Açıq qapı» — açır deyil.
  assert.equal(K.deyismeHokmu({ k: [1], c: "Kişi evdən çıxır, qapı açıqdır." }, {}, new Map()), "");
});

// Gemini sərfi (sahib, 2026-12-07: «hər gün 2 az kino videosu nooldu?»; Gemini limiti həmin gün bitdi): klipə 3 sorğu (səhnə, yazı,
// yoxlayıcı), gündə KINO_GEMINI_GUN (12) uğurlu sorğu; alınmayan dövrədən sonra KINO_TEKRAR_MIN (90) dəq Gemini-yə getmir. Saat dondurulub (NOW).
test("kino Gemini spend: ≤ 12 successful calls a day, 3 per clip; a failed cycle waits 90 min instead of asking every 15 minutes", async () => {
  const o = K.options({ KINO_VIDEO: "1" }), gun = "2026-12-06";
  assert.equal(o.gunGemini, 12);
  assert.equal(o.tekrarMin, 90);
  assert.equal(K.due({ kg: { g: gun, n: 9 } }, NOW, o), "", "9 + 3 ≤ 12");
  assert.match(K.due({ kg: { g: gun, n: 10 } }, NOW, o), /Gemini-yə 10 sorğu verib \(gündəlik pay 12, klipə 3 lazımdır\) — sabah/);
  assert.equal(K.due({ kg: { g: "2026-12-05", n: 12 } }, NOW, o), "", "dünənki say sayılmır");
  assert.match(K.due({ kg: { g: gun, n: 3, s: SEC - 30 * 60 } }, NOW, o), /son kino cəhdi 30 dəq əvvəl alınmadı \(təkrar arası 90 dəq\)/);
  assert.equal(K.due({ kg: { g: gun, n: 3, s: SEC - 91 * 60 } }, NOW, o), "");
  // Dövrə: səhnə seçimi Gemini-yə gedir (uğurlu cavab), səhnə yoxdur → sorğu sayılır, kg.s yazılır; növbəti dövrə 90 dəq gözləyir.
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "kino-"));
  try {
    const kat = { ...KAT, menbeler: [{ ad: "Ulduz", il: 1964, fayllar: [{ sayt: "ok", id: "5810029988" }] }] };
    const W = [{ b: 1, s: 6, m: "salam ay qonaqlar." }, { b: 8, s: 20, m: "buyurun çay için." }, { b: 22, s: 40, m: "sağ olun." }];
    const state = {}, log = [], url = [];
    const fetch = async u => { url.push(String(u)); return { ok: true, status: 200, json: async () => ({}) }; };
    const x = await K.hazirla({ now: NOW, state, env: { GEMINI_API_KEY: "g", KINO_VIDEO: "1" }, fetch, policy, dir, log: s => log.push(s), deps: {
      siyahi: () => kat, fayl: async z => ({ url: `https://vd403.okcdn.ru/${z.id}.m3u8`, referer: "https://ok.ru/" }),
      uzunluq: () => ({ dur: 4500, h: 480 }), parcaYukle: (u, r, bas, s, f) => { fs.writeFileSync(f, "mkv"); return ""; },
      olc: () => ({ dur: 200 }), yaz: () => ({ audio: true, dil: "az", dil_p: 0.95, soz: 30, hisseler: W }), filmBil: undefined,
      sahneSec: async (film, seg, bas, dur, op) => {
        await op.fetch("https://generativelanguage.googleapis.com/v1beta/models/gemini-flash-lite:generateContent", {});
        await op.fetch("https://query.wikidata.org/sparql", {});   // Gemini deyil — sayılmır
        return { yox: "pəncərədə uyğun səhnə yoxdur" };
      } } });
    assert.equal(x, null);
    const n = state.kg.n;
    assert.ok(n >= 1 && n <= 3, `bir dövrədə ən çox 3 səhnə seçimi (${n}) — ${log.join("\n")}`);
    assert.equal(state.kg.g, gun);
    assert.equal(state.kg.s, SEC, "alınmayan dövrə yazıldı");
    assert.ok(log.includes(`kino: bu dövrədə Gemini-yə ${n} sorğu (bu gün ${n}/12)`), log.join("\n"));
    assert.match(K.due(state, NOW + 15 * 60e3, o), /son kino cəhdi 15 dəq əvvəl alınmadı/);
    // Pay çatmırsa səhnə seçimi heç soruşulmur.
    const st2 = { kg: { g: gun, n: 10 } }, l2 = [];
    let soruldu = 0;
    await K.hazirla({ now: NOW, state: st2, env: { GEMINI_API_KEY: "g", KINO_VIDEO: "1" }, fetch, policy, dir, log: s => l2.push(s), deps: { siyahi: () => kat, sahneSec: async () => { soruldu++; return { yox: "-" }; } } });
    assert.equal(soruldu, 0);
    assert.match(l2.join("\n"), /gündəlik pay 12/);
    // readState kg-ni saxlayır; köhnə gün (2 gündən çox) atılır.
    const f = path.join(dir, "st.json");
    fs.writeFileSync(f, JSON.stringify({ kg: { g: gun, n: 5, s: SEC - 60 } }));
    assert.deepEqual(SV.readState(f, NOW).kg, { g: gun, n: 5, s: SEC - 60 });
    fs.writeFileSync(f, JSON.stringify({ kg: { g: "2026-12-01", n: 5 } }));
    assert.equal(SV.readState(f, NOW).kg, undefined);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  // Kadr yoxlayıcısının ilk sorğusu keşlənir (eyni səhnə növbəti dövrədə yenidən yoxlananda Gemini-yə getmir).
  const info = [];
  await K.kadrYoxla("\"Ulduz\" filmində kişi danışır", [], [Buffer.from("j")], { gemini: async (p, k, f, l, e, i) => { info.push(i); return null; }, env: { GEMINI_API_KEY: "x" }, f: null, log: () => {} });
  assert.deepEqual(info, [{ kes: true }]);
});

test("kino: rusca səs tərcüməsiz də buraxılmır", async () => {
  let cagir = 0;
  const { x, log } = await kinoHazirla({ dil: "ru", elave: {
    dunyaTercume: async () => { cagir++; return { seqmentler: [], ehate: 1 }; },
    tercumeMena: async () => { cagir++; return { seqmentler: [], ehate: 1 }; } } });
  assert.equal(x, null, log);
  assert.equal(cagir, 0, "tərcümə heç çağırılmır");
});
