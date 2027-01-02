"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs"), os = require("os"), path = require("path");
const { spawnSync } = require("child_process");
const Q = require("../.github/scripts/v2/qayda.cjs");
const H = require("../.github/scripts/v2/hal.cjs");
const M = require("../.github/scripts/v2/menbe.cjs");
const MD = require("../.github/scripts/v2/media.cjs");
const Y = require("../.github/scripts/v2/yoxla.cjs");
const { boru } = require("../.github/scripts/v2/boru.cjs");
const D = require("../.github/scripts/v2/demon.cjs");
const K = require("../.github/scripts/v2/kecid.cjs");
const { gizle } = require("../.github/scripts/v2/log.cjs");

const root = path.join(__dirname, "..");
const read = f => fs.readFileSync(path.join(root, f), "utf8");
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), "v2-"));
const NOW = Date.parse("2026-12-14T06:00:00Z"); // Bakı 10:00
const xeber = (ust = {}) => ({ id: "x1", nov: "x", m: "xeber", title: "Bakıda yol çökdü və maşın batdı", text: "Bakıda yol çökdü və maşın batdı", url: "https://video.twimg.com/a.mp4", link: "https://x.com/a/status/x1", publishedAt: new Date(NOW - 90e3).toISOString(), ...ust });

test("yerli kanalın rəsmi xəbəri xarici mənbə sayılmır, hücum yapışıq qalır", () => {
  const { yerliKanal } = require("../.github/scripts/v2/boru.cjs");
  assert.equal(yerliKanal({ nov: "tg", kanal: "reportnewsaz" }), true);
  assert.equal(yerliKanal({ nov: "x" }), false);
  const st = H.bos();
  H.qeydEmn(st, "tg-modern_azz/96470", "xarici mənbədən Azərbaycan və ya rəhbərlik", "siyasi", NOW);
  H.qeydEmn(st, "tg-oxuaze/203495", "xarici mənbədən Azərbaycan və ya rəhbərlik", "siyasi", NOW);
  H.qeydEmn(st, "tg-haqqin/1", "Kadrda müxalifət təbliğatı görünür", "siyasi", NOW);
  H.qeydEmn(st, "tg-qan/1", "kadrlarda qan görünür", "qan", NOW);
  const ac = H.azadSiyasi(st);
  assert.equal(ac.length, 2);
  assert.equal(st.emn["tg-modern_azz/96470"], undefined);
  assert.ok(st.emn["tg-haqqin/1"]);
  assert.ok(st.emn["tg-qan/1"]);
  assert.equal(Q.siyasiHucum("Prezident sammitdədir"), false);
  const siy = require("../.github/scripts/v2/boru.cjs").siyasetVarsayilan();
  assert.equal(siy({ nov: "tg", title: "İlham Əliyev G20 sammitində", text: "İlham Əliyev G20 sammitində", sourceUrl: "https://t.me/modern_azz/96470", kanal: "modern_azz" }), "");
  assert.match(siy({ nov: "x", title: "İlham Əliyev G20 sammitində", text: "İlham Əliyev G20 sammitində", sourceUrl: "https://www.bbc.com/news/1" }), /xarici mənbədən/);
});

test("kadr yoxlaması 25 saniyəlik tez rejimdə getmir", () => {
  assert.equal(Y.yoxlaMuhit({ GEMINI_TEZ: "1", GEMINI_API_KEY: "x" }).GEMINI_TEZ, "0");
});

test("təzəlik: 180 dəqiqədən köhnə xəbər getmir, vaxtı bilinməyən ilk görünəndə qalır", () => {
  assert.match(Q.teze(xeber({ publishedAt: new Date(NOW - 181 * 60e3).toISOString() }), NOW, NOW), /köhnə xəbər/);
  assert.equal(Q.teze(xeber({ publishedAt: "" }), NOW, NOW), "");
  assert.match(Q.teze(xeber({ publishedAt: "" }), NOW, NOW - 200 * 60e3), /köhnə xəbər/);
  const kohne = { title: "Bakıda yol çökdü və maşın batdı", publishedAt: new Date(NOW - 200 * 60e3).toISOString() };
  assert.equal(Q.teze(xeber(), NOW, NOW, [kohne]), "");
});

test("təkrar: 45 dəqiqədə eyni başlıq və həmişə eyni hash", () => {
  const state = H.bos();
  H.qeydPost(state, { id: "a", title: "Bakıda yol çökdü və maşın batdı", hash: "abc", nov: "x" }, NOW - 20 * 60e3, ["facebook"]);
  assert.match(Q.tekrar(xeber({ id: "b" }), state, NOW), /eyni hadisə/);
  assert.match(Q.tekrar(xeber({ id: "c", title: "tam başqa mövzu burada yazıldı", text: "tam başqa mövzu burada yazıldı", hash: "abc" }), state, NOW + 2 * 86400e3), /eyni media hash/);
  assert.equal(Q.tekrar(xeber({ id: "d", title: "Gəncədə yeni park açıldı bu gün", text: "Gəncədə yeni park açıldı bu gün" }), state, NOW + 50 * 60e3), "");
  const gozle = H.bos();
  H.qeydPost(gozle, { id: "e", title: "Bakıda yol çökdü və maşın batdı", hash: "def", nov: "x" }, NOW - 50 * 60e3, []);
  gozle.posted[0].cehdVaxt = { facebook: NOW - 50 * 60e3 };
  assert.equal(Q.tekrar(xeber({ id: "e" }), gozle, NOW), "eyni video");
});

test("Facebook sayğacı saat başında sıfırlanmır, Instagram son 60 dəqiqəni ayrıca sayır", () => {
  const state = H.bos(), R = require("../.github/scripts/v2/ritm.cjs");
  for (let i=0;i<10;i++) H.qeydPost(state,{id:"n"+i,nov:"tg",_az:i<6},NOW-3600000,["facebook"]);
  const secim = R.plan(state,NOW,{});
  assert.equal(secim.hesablar.facebook.say,0);
  assert.equal(secim.hesablar.facebook.reels,10);
  assert.equal(secim.hesablar.instagram.say,0);
  assert.ok(secim.az.includes("facebook") && !secim.diger.includes("facebook"));
  assert.ok(R.plan(state,NOW+8*60e3,{}).diger.includes("facebook"));
  assert.ok(secim.sahib.includes("instagram"));
});

test("kino: gündə 2, 6 saat ara, başlıq yalnız film adıdır, 59 saniyə", () => {
  const state = H.bos();
  assert.equal(Q.kinoYeri(state, NOW), "");
  assert.equal(Q.KINO_MAX_S, 59);
  H.qeydPost(state, { id: "k1", title: "Arşın mal alan", nov: "kino", kino: true, film: "Arşın mal alan" }, NOW - 2 * 3600e3, ["facebook"]);
  assert.match(Q.kinoYeri(state, NOW), /6 saat/);
  state.kino[0].t = Math.floor(NOW / 1000) - 7 * 3600;
  assert.equal(Q.kinoYeri(state, NOW), "");
  H.qeydPost(state, { id: "k2", title: "O olmasın, bu olsun", nov: "kino", kino: true }, NOW - 8 * 3600e3, ["facebook"]);
  assert.match(Q.kinoYeri(state, NOW), /hədd 2/);
  assert.equal(Q.kinoBasliq("  «Sevil» "), "Sevil");
});

test("təhlükəsizlik: yalnız dörd səbəb, sahibə istisna cümləsi, keyfiyyət rədd deyil", () => {
  for (const red of ["cilpaq", "usaq", "qan", "siyasi", "ai"]) assert.match(Q.sahibMesaji(red), /İstisna istəsəniz, bildirin\./);
  assert.equal(Q.sahibMesaji("keyfiyyət"), "");
  assert.equal(Q.redmi("loqo"), false);
  assert.equal(Y.tehlukesizlikOxu({ red: "loqo" }).ok, false);
  const j = Y.tehlukesizlikOxu({ red: "qan", sebeb: "qan görünür", tesvir: "Yolda qəza var.", basliq: "Yolda qəza baş verib", ortuk: [[0, 0, 0.1, 0.1]] });
  assert.equal(j.red, "qan");
  assert.equal(Y.basliqOxu({ uygun: false, eded: true, tesvir: "Yolda qəza görünür." }).uygun, false);
  assert.match(Q.siyasiMetn({ hesab: "meydan", title: "x" }, { muxalifet: () => "meydan", muxalifetMetn: () => "" }), /müxalifət/);
});

test("montaj səsi saxlayır, ikinci səs və diktor yoxdur", () => {
  const args = MD.renderArgs({ file: "in.mp4", out: "out.mp4", font: "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf", ortuk: [[0.02, 0.02, 0.2, 0.08]] });
  assert.equal(args.filter(a => a === "-i").length, 1);
  assert.ok(args.includes("0:a:0?"));
  assert.doesNotMatch(args.join(" "), /boxblur|delogo=/);
  assert.match(args.join("\n"), /comment=8ulduz\.az/);
  assert.doesNotMatch(args.join(" "), /apad|anullsrc|sine=/);
});

test("gediş izi ağdır, dolan hissə sarıdır", () => {
  const args = MD.renderArgs({ file: "in.mp4", out: "out.mp4", duration: 4 });
  const vf = args[args.indexOf("-vf") + 1];
  assert.match(vf, /drawbox=x=106:y=1608:w=774:h=6:color=white@0\.30:t=fill/);
  assert.match(vf, /drawbox=x=106:y=1608:w='max\(1\\,774\*t\/4\)':h=6:color=0xF5A30A@1:t=fill/);
  assert.equal(args.filter(a => a === "-i").length, 1);
});

test("16:9 və kvadrat kadr kəsilmir, yazı boş zolaqdadır", () => {
  const genis = MD.renderArgs({ file: "in.mp4", out: "out.mp4", width: 1920, height: 1080, duration: 4 });
  const fc = genis[genis.indexOf("-filter_complex") + 1];
  assert.match(fc, /\[fg\]scale=1080:608:flags=lanczos/);
  assert.match(fc, /boxblur/);
  assert.doesNotMatch(fc, /\[fg\][^\[]*crop/);
  const y = +fc.match(/overlay=0:(\d+)/)[1];
  assert.ok(y + 608 <= 1320, `kadrın altı ${y + 608}, aşağı blokun üstündə qalır`);
  const kv = MD.renderArgs({ file: "in.mp4", out: "out.mp4", width: 480, height: 496 });
  assert.match(kv[kv.indexOf("-filter_complex") + 1], /\[fg\]scale=1080:1116:flags=lanczos/);
});

test("aşağı blok hər növdə saytına baxın nişanıdır və üfüqi kadrın altında qalır", () => {
  const V = require("../.github/scripts/video-xeber.cjs");
  const p = V.prepare({ title: "Şəhərdə yağışdan sonra avtobus dayanacağına çırpıldı", text: "Şəhərdə yağışdan sonra avtobus dayanacağına çırpıldı", category: "xeber", bolme: "Xəbər" }, { footage: true });
  const ass = V.ass({ ...p, label: "XƏBƏR" }, { duration: 4, head: [0, 0.35], lead: 0.35, chunks: [], outro: [4, 4] });
  assert.match(ass, /saytına baxın/);
  assert.doesNotMatch(ass, /XƏBƏR|BİLİRDİNİZMİ/);
  const args = MD.renderArgs({ file: "in.mp4", out: "out.mp4", width: 1920, height: 1080, band: 1330 });
  const fc = args[args.indexOf("-filter_complex") + 1];
  const y = +fc.match(/overlay=0:(\d+)/)[1];
  const sy = +fc.match(/\[fg\]scale=1080:(\d+)/)[1];
  assert.ok(y + sy <= 1330, `şəkil ${y + sy}, blok 1330`);
});

test("ünvan yalnız tanınan video hostlarıdır", () => {
  assert.equal(M.urlOlur("https://video.twimg.com/a.mp4"), true);
  assert.equal(M.urlOlur("https://example.com/a.mp4"), false);
  assert.equal(M.urlOlur("http://video.twimg.com/a.mp4"), false);
});

test("sirr jurnala düşmür", () => {
  const env = { GEMINI_API_KEY: "gizli-acar-123456", TELEGRAM_BOT_TOKEN: "123:ABC-secret" };
  assert.equal(gizle("açar gizli-acar-123456 və https://api.telegram.org/bot123:ABC-secret/sendVideo", env), "açar *** və https://api.telegram.org/bot***/sendVideo");
});

function boruOrtaq(dir, ust = {}) {
  const mp4 = path.join(dir, "src.mp4");
  fs.writeFileSync(mp4, Buffer.alloc(32));
  const state = ust.state || H.bos();
  const log = [];
  const posts = [];
  const onizle = [];
  const bildir = [];
  let sorguN = 0;
  const hesabatP = boru({
    state, dir, now: NOW, env: { VIDEO_V2_CANLI: "0", VIDEO_YAZI: "1", GEMINI_API_KEY: "gizli-acar-123456", ...(ust.env || {}) },
    log: s => log.push(s),
    topla: async () => ({ namized: ust.namized || [xeber()], rss: ust.rss || [], say: { sahib: 0, x: 1, tg: 0, ig: 0, rss: 0 } }),
    siyaset: ust.siyaset || (() => ""),
    eman: ust.eman || { istisnaVar: () => false, blokSebebi: () => "" },
    tekrar: { silinibOxu: () => [], silinibTekrar: () => "" },
    endir: async (_u, dest) => { fs.copyFileSync(mp4, dest); return { ok: true, bayt: 1000 }; },
    probe: () => ({ duration: ust.duration || 4, audio: true, width: 320, height: 240 }),
    kadrlar: () => [mp4],
    sonYoxla: ust.sonYoxla || (async () => ""),
    render: ust.render || (({ out }) => { fs.writeFileSync(out, Buffer.alloc(64)); return { ok: true }; }),
    hash: () => ust.hash || "hash-1",
    yaz: ust.yaz || (() => ({ audio: true, dil: "az", dil_p: 0.9, soz: 2, metn: "", hisseler: [] })),
    nitqNovu: ust.nitqNovu || (async () => null), replikaDinle: ust.replikaDinle,
    sorgu: async prompt => {
      sorguN++;
      if (String(prompt).startsWith("Sən")) return ust.hokm || { red: "", sebeb: "", azXeber:true, tesvir: "Bakıda yol çöküb, maşın çuxurda qalıb.", basliq: "Bakıda yol çöküb, maşın çuxurda qalıb", kino: false, film: "", ortuk: [] };
      if (ust.yoxla) return ust.yoxla(JSON.parse(prompt.slice(Y.YOXLA.length)));
      return ust.yox || { uygun: true, eded: false, tesvir: "Bakıda yol çöküb, maşın çuxurda qalıb.", altyazi: [] };
    },
    onizle: async p => { onizle.push(p.meta.title); return { ok: true }; },
    paylas: ust.paylas || (async () => { posts.push("canli"); return [{ net: "facebook" }]; }),
    bildir: async (_e, m) => { bildir.push(m); return true; },
  });
  return { state, log, posts, onizle, bildir, sorguN, hesabat: hesabatP, mp4 };
}

test("Sahibin göndərdiyi xarici sualın mənası saxlanır, az/tr danışığı başlığa və altyazıya getmir",async()=>{
  const src="How did she ride on water 🔥🔥🔥🔥", cavab="O, suyun üstündə necə sürdü?";
  const sehv="Suda hərəkət edən şəxsin görüntüləri sosial şəbəkələrdə maraqla qarşılanıb.";
  assert.equal(Y.menaliBasliq(sehv),false);
  assert.deepEqual(MD.anlar(75,"basliq").slice(0,2),["2.00","4.00"]);
  assert.equal(M.sahibAday({id:"12345",u:xeber().url,c:sehv,src}).text,src);
  for (const dil of ["az","tr","az-Latn-AZ","tr-TR"]) {
    const suallar=[];
    const a=boruOrtaq(tmp(),{env:{VIDEO_V2_CANLI:"1"},namized:[xeber({sahib:true,nov:"sahib",text:src,title:sehv})],
      hokm:{red:"",basliq:sehv,ortuk:[],tesvir:sehv},
      yaz:()=>({audio:true,dil,soz:12,metn:"köhnə nitq",hisseler:[{b:0,s:2,m:"köhnə nitq"}]}),
      yoxla:m=>{suallar.push(m);return m.duzelt ? {uygun:false,duzelis:cavab,esas:"How did she ride on water"} : {uygun:true};}});
    await a.hesabat;
    assert.equal(suallar.length,2,a.log.join("\n"));
    for(const m of suallar) {
      assert.equal(m.menbe,src);
      assert.equal(m.sual,true);
      assert.equal(m.nitq,"");
      assert.equal(m.vaxtlar,"");
      assert.equal(m.tercume,false);
    }
    assert.equal(a.posts.length,1,a.log.join("\n"));
    assert.equal(a.state.posted[0].title,cavab);
  }
});

test("boru quru rejimdə paylaşmır və sahibə mesaj göndərmir", async () => {
  const dir = tmp();
  const r = await boruOrtaq(dir);
  const h = await r.hesabat;
  assert.equal(h.quru, true);
  assert.equal(h.teze, true);
  assert.deepEqual(h.post, ["quru"]);
  assert.equal(r.posts.length, 0);
  assert.equal(r.onizle.length, 0);
  assert.equal(r.bildir.length, 0);
  assert.equal(r.state.posted.length, 0);
  assert.ok(r.log.some(s => s.startsWith("v2 fetch:")));
  assert.ok(r.log.some(s => s.includes("v2 quru:")));
  assert.ok(!r.log.some(s => /onizle|önizləmə|telegram/i.test(s)));
  assert.ok(!r.log.some(s => s.includes("gizli-acar")));
  assert.ok(fs.existsSync(path.join(dir, "video.mp4")));
  assert.ok(h.secimMs < Q.SECIM_MS);
  assert.ok(h.hovuz.qalan >= 1);
});

test("başlıq rədd ediləndə yalnız əsaslı düzəliş qəbul edilir, kadr təsviri başlığa keçmir", async () => {
  const yox = { uygun:false, eded:true, tesvir:"Yolda maşın dayanıb.", duzelis:"Bakıda yol çöküb, avtomobil çuxura düşüb", esas:xeber().text };
  const r = await boruOrtaq(tmp(), {yox});
  assert.equal((await r.hesabat).quru,true);
  assert.ok(r.log.some(s => s.includes("düzəliş: " + yox.duzelis)));
  for (const duzelis of ["", "Tramp kresloda oturub danışır", "Bakıda yol çöküb, 12 avtomobil çuxura düşüb"]) {
    const a = await boruOrtaq(tmp(), {yox:{...yox,duzelis}});
    assert.equal((await a.hesabat).quru,false);
    assert.ok(!fs.existsSync(path.join(path.dirname(a.mp4),"video.mp4")));
  }
});

test("başlıq xəbərin əsas faktını saxlayır, çıxışda sözlər, sınaqda model və nəticə əsasdır", () => {
  for (const s of ["Tramp kürsüdə çıxış edir, altdakı yazıda Azərbaycan və Ermənistan sülhündən bəhs olunur.", "Tramp kredloda oturub danışır", "Tramp kresloda oturub danışır", "Prezident kürsüdə çıxış edir", "Tramp açıqlama verdi", "Sahibin göndərdiyi video"]) {
    assert.equal(Y.basliqSec(s,Y.basliqOxu({uygun:true}),"",""),"",s);
    assert.equal(Q.yazi({title:s}),"",s);
  }
  const duzelis = "Tramp sülh sazişinin şərtlərini açıqladı";
  const esas = "Here are the terms of the peace agreement";
  const y = Y.basliqOxu({uygun:false,duzelis,esas});
  assert.equal(Y.basliqSec("",y,"",esas),duzelis);
  assert.equal(Y.basliqSec("",y,"",""),"");
  const test = "iPhone Duo, dayanıklılık testinde 1.000.000 katlamayı aştı.";
  const telefon = "iPhone Duo dözümlülük sınağında 1 milyondan çox dəfə qatlandı";
  const netice = Y.basliqOxu({uygun:false,duzelis:telefon,esas:test});
  assert.equal(Y.basliqSec("Telefon sınaqdan keçirilir",netice,test,""),telefon);
  assert.equal(Y.basliqSec("",{...netice,duzelis:telefon.replace("1","2")},test,""),"");
  assert.equal(Y.basliqSec("",Y.basliqOxu({uygun:false,duzelis:"Külək ağacı yolun ortasına aşırdı",hadise:true}),"",""),"Külək ağacı yolun ortasına aşırdı");
});

test("təhlükəsizlik rəddi yapışıqdır və sahibə səbəb gedir", async () => {
  const dir = tmp();
  const state = H.bos();
  const bir = await boruOrtaq(dir, { state, namized: [{ ...xeber(), sahib: true, nov: "sahib" }], hokm: { red: "qan", sebeb: "qan görünür", tesvir: "", basliq: "", kino: false, film: "", ortuk: [] } });
  const h = await bir.hesabat;
  assert.equal(h.quru, false);
  assert.equal(h.red[0].red, "qan");
  assert.match(bir.bildir[0], /İstisna istəsəniz, bildirin\./);
  const sorgu = [];
  const iki = await boru({
    state, dir, now: NOW + 60000, env: { VIDEO_V2_CANLI: "0" }, log() {},
    topla: async () => ({ namized: [{ ...xeber(), sahib: true, nov: "sahib" }], rss: [], say: { sahib: 1, x: 0, tg: 0, ig: 0, rss: 0 } }),
    siyaset: () => "", eman: { istisnaVar: () => false, blokSebebi: () => "" }, tekrar: { silinibOxu: () => [], silinibTekrar: () => "" },
    sorgu: async () => { sorgu.push(1); return {}; }, endir: async () => ({ ok: false }), onizle: async () => ({ ok: true }), paylas: async () => [],
  });
  assert.equal(sorgu.length, 0);
  assert.ok(iki.skip.some(s => /yapışıqdır/.test(s.sebeb)));
});

test("xarici danışıq altyazısız getmir, altyazı ilə gedir", async () => {
  const qur = async (altyazi,dil="en",idman=false) => {
    let subs,metn,montaj;
    const dir = tmp();
    const src = path.join(dir, "src.mp4");
    fs.writeFileSync(src, Buffer.alloc(32));
    const log = [];
    const h = await boru({
      state: H.bos(), dir, now: NOW, env: { VIDEO_V2_CANLI: "0", VIDEO_YAZI: "1" }, log: s => log.push(s),
      topla: async () => ({ namized: [{...xeber(),...(idman==="kateqoriya" && {m:"idman"})}], rss: [], say: { sahib: 0, x: 1, tg: 0, ig: 0, rss: 0 } }),
      siyaset: () => "", eman: { istisnaVar: () => false, blokSebebi: () => "" }, tekrar: { silinibOxu: () => [], silinibTekrar: () => "" },
      endir: async (_u, dest) => { fs.copyFileSync(src, dest); return { ok: true }; },
      probe: () => ({ duration: 4, audio: true, width: 320, height: 240 }),
      kadrlar: () => [src],
      sesliTercume: () => assert.fail("səsli tərcümə çağırılmır"),
      render: o => { const { out, subs:s } = o; subs=s; montaj=o; fs.writeFileSync(out, Buffer.alloc(64)); return { ok: true }; },
      hash: () => "hash-tr",
      yaz: () => ({ audio: true, dil, soz: 2, hisseler: [{ b: 0, s: 1, m: "Road collapsed" }] }),
      sorgu: async prompt => {
        if (prompt.startsWith("Sən")) return {red:"",idman:idman===true,basliq:"Bakıda yol çöküb",ortuk:[]};
        metn=JSON.parse(prompt.slice(Y.YOXLA.length));
        return {uygun:true,altyazi};
      },
      onizle: async () => ({ ok: true }), paylas: async () => [],
    });
    return { h, log, subs, metn, montaj };
  };
  for(const nov of [true,"kateqoriya"]) {
    const r=await qur([{b:0,s:1,m:"Şərhçi danışır"}],"en",nov);
    assert.equal(r.h.quru,true);
    assert.equal(r.subs,"");
    assert.equal(r.metn.tercume,false);
    assert.equal(r.metn.nitq,"");
  }
  const sus = await qur([]);
  assert.equal(sus.h.quru, false);
  assert.ok(sus.log.some(s => /altyazı alınmadı/.test(s)));
  const var_ = await qur([{ b: 0, s: 1, m: "Salam." }]);
  assert.equal(var_.h.quru, true);
  assert.equal(var_.h.post.includes("quru"), true);
  assert.ok(var_.log.some(s => /altyazı/.test(s)));
  assert.ok(var_.subs);
  assert.equal(var_.metn.nitq,"Road collapsed");
  // Sahib, 2026-12-23: «Səsli tərcümə lazım deyil. Düzgün yazı kifayət edir».
  assert.equal(var_.montaj.wav,undefined);
  for (const [lang,sport] of [["az",false],["tr",false],["en",true],["en","kateqoriya"]])
    assert.equal((await qur([],lang,sport)).subs,"");
  for (const dil of ["az","tr","az-Latn-AZ","TR_tr","tur"]) {
    const yerli = await qur([{b:0,s:1,m:"Əlavə yazı"}],dil);
    assert.ok(yerli.h.quru,dil);
    assert.equal(yerli.subs,"");
    assert.equal(yerli.metn.tercume,false);
    assert.equal(yerli.metn.nitq,"");
    assert.equal(yerli.metn.vaxtlar,"");
  }
  const A = require("../.github/scripts/v2/altyazi.cjs");
  assert.equal(A.lazim({audio:false,dil:"ru",soz:10}),false);
  assert.equal(A.lazim({audio:true,dil:"de",soz:0,hisseler:[]}),false);
});

test("ingilis başlıq və jarqon kalkası keçmir, təbii tərcümə keçir", () => {
  assert.equal(Q.azBasliq("Just Nico Paz things"), false);
  assert.equal(Q.azBasliq("Sadəcə Nico Paz şeyləri"), false);
  assert.equal(Q.azBasliq("Nico Paz-dan növbəti ustalıq nümayişi"), true);
  assert.equal(Q.azBasliq("Bakıda yol çöküb, maşın çuxurda qalıb"), true);
  assert.ok(Q.hadisə({ text: "Just Nico Paz things", title: "Just Nico Paz things" }));
});

test("ingilis başlıq və real olmayan görüntü paylaşılmır", async () => {
  const ing = await boruOrtaq(tmp(), {
    hokm: { red: "", tesvir: "Just Nico Paz things", basliq: "Just Nico Paz things", kino: false, film: "", ortuk: [] },
    yox: { uygun: true, eded: false, tesvir: "Just Nico Paz things", altyazi: [] },
    env: { VIDEO_V2_CANLI: "1" },
  });
  assert.equal((await ing.hesabat).post.includes("facebook"), false);
  assert.equal(ing.posts.length, 0);
  assert.ok(ing.log.some(s => /azərbaycanca deyil/.test(s)));
  const kart = await boruOrtaq(tmp(), {
    hokm: { red: "", azXeber:true, tesvir: "Bakıda yol çöküb, maşın çuxurda qalıb.", basliq: "Bakıda yol çöküb, maşın çuxurda qalıb", goruntu: "kart", kino: false, film: "", ortuk: [] },
    env: { VIDEO_V2_CANLI: "1" },
  });
  await kart.hesabat;
  assert.equal(kart.posts.length, 0);
  assert.ok(kart.log.some(s => /real görüntü deyil/.test(s)));
  const kalka = await boruOrtaq(tmp(), {
    hokm: { red: "", tesvir: "Sadəcə Nico Paz şeyləri", basliq: "Sadəcə Nico Paz şeyləri", kino: false, film: "", ortuk: [] },
    yox: { uygun: true, eded: false, tesvir: "Sadəcə Nico Paz şeyləri", altyazi: [] },
    env: { VIDEO_V2_CANLI: "1" },
  });
  await kalka.hesabat;
  assert.equal(kalka.posts.length, 0);
  const tabi = await boruOrtaq(tmp(), {
    hokm: { red: "", tesvir: "Nico Paz növbəti hərəkətini göstərir.", basliq: "Nico Paz-dan növbəti ustalıq nümayişi", kino: false, film: "", ortuk: [], goruntu: "video" },
    yox: { uygun: true, eded: false, tesvir: "Nico Paz növbəti hərəkətini göstərir.", altyazi: [] },
    env: { VIDEO_V2_CANLI: "1" },
  });
  await tabi.hesabat;
  assert.deepEqual(tabi.posts, []);
  assert.ok(tabi.log.some(s => /v2 tesdiq/.test(s)), "xarici idman kadrı yalnız təsdiqə gedir");
  assert.ok(tabi.log.some(s => /Nico Paz-dan növbəti ustalıq nümayişi/.test(s)));
});

test("paylaşmadan əvvəl id, hash və hadisə yazılır", async t => {
  const VB = require("../.github/scripts/video-blok.cjs");
  VB._sifirla();
  t.after(VB._sifirla);
  let oxunur = false;
  const dir = tmp();
  const mp4 = path.join(dir, "src.mp4");
  fs.writeFileSync(mp4, Buffer.alloc(32));
  let saxlan = null;
  const f = async (url, opt = {}) => {
    const method = opt.method || "GET";
    if (String(url).includes("/git/ref/heads/video-v2-durum")) return { ok: true, status: 200, json: async () => ({}) };
    if (String(url).includes("/contents/dayan.json?") && oxunur)
      return {ok:true,status:200,json:async()=>({sha:"test",content:Buffer.from(JSON.stringify(VB.bos())).toString("base64")})};
    if (method === "PUT") {
      saxlan = JSON.parse(Buffer.from(JSON.parse(opt.body).content, "base64").toString());
      return { ok: true, status: 201, json: async () => ({}) };
    }
    if (String(url).includes("video-v2-hal") && saxlan) return { ok: true, status: 200, json: async () => ({ content: Buffer.from(JSON.stringify(saxlan)).toString("base64") }) };
    return { ok: false, status: 404, json: async () => ({}) };
  };
  const env = { VIDEO_V2_CANLI: "1", VIDEO_YAZI: "0", GITHUB_ACTIONS: "true", GITHUB_TOKEN: "tokentokentoken", GITHUB_RUN_ID: "11", VIDEO_V2_REPO: "8ulduz/8ulduz" };
  let posted = 0;
  const log = [];
  const ortaq = (state, run) => boru({
    state, dir, now: NOW, env: { ...env, GITHUB_RUN_ID: run }, log: s => log.push(s), fetch: f,
    topla: async () => ({ namized: [xeber()], rss: [], say: { sahib: 0, x: 1, tg: 0, ig: 0, rss: 0 } }),
    siyaset: () => "", eman: { istisnaVar: () => false, blokSebebi: () => "" }, tekrar: { silinibOxu: () => [], silinibTekrar: () => "" },
    endir: async (_u, dest) => { fs.copyFileSync(mp4, dest); return { ok: true }; },
    probe: () => ({ duration: 4, audio: false }), kadrlar: () => [mp4],
    sonYoxla: async () => "",
    render: ({ out }) => { fs.writeFileSync(out, Buffer.alloc(16)); return { ok: true }; },
    hash: () => "hash-nico",
    sorgu: async prompt => String(prompt).startsWith("Sən") ? { red: "", azXeber:true, tesvir: "Bakıda yol çöküb, maşın çuxurda qalıb.", basliq: "Bakıda yol çöküb, maşın çuxurda qalıb", kino: false, film: "", ortuk: [] } : { uygun: true, eded: false, tesvir: "Bakıda yol çöküb, maşın çuxurda qalıb.", altyazi: [] },
    paylas: async () => { posted++; return [{ net: "facebook", link: "https://www.facebook.com/reel/1" }]; },
  });
  await ortaq(H.bos(), "11");
  assert.equal(posted,0,"nəzarətçi 404 qaytardı, oxunmayan siyahı boş sayılmır");
  assert.equal(saxlan,null);
  oxunur = true;
  VB._sifirla();
  const bir = await ortaq(H.bos(), "11");
  assert.equal(posted, 1);
  assert.equal(bir.post.includes("facebook"), true);
  assert.equal(saxlan.posted.some(p => p.id === "x1" && p.hash === "hash-nico" && p.hadise), true);
  assert.equal(saxlan.kilid.run, "11");
  posted = 0;
  const iki = await ortaq(H.bos(), "22");
  assert.equal(posted, 0);
  assert.equal(iki.post.includes("facebook"), false);
  assert.ok(log.some(s => /eyni media hash|eyni hadisə|başqa demon/.test(s)));
});

test("10 dəqiqədən köhnə video paylaşılmır", async () => {
  const dir = tmp();
  const mp4 = path.join(dir, "src.mp4");
  fs.writeFileSync(mp4, Buffer.alloc(8));
  const log = [];
  let posted = 0;
  const dolu = H.bos();
  for (let i = 0; i < 6; i++) dolu.posted.push({ id: "az" + i, t: Math.floor(NOW / 1000) - 120, az: true, title: "tam ayrı mövzu nömrə " + i + " xəbəri" });
  await boru({
    state: dolu, dir, now: NOW, saat: () => NOW + 640000, env: { VIDEO_V2_CANLI: "1", VIDEO_YAZI: "0" }, log: s => log.push(s),
    topla: async () => ({ namized: [xeber()], rss: [], say: {} }),
    siyaset: () => "", eman: { istisnaVar: () => false, blokSebebi: () => "" }, tekrar: { silinibOxu: () => [], silinibTekrar: () => "" },
    endir: async (_u, dest) => { fs.copyFileSync(mp4, dest); return { ok: true }; },
    probe: () => ({ duration: 4, audio: false }), kadrlar: () => [mp4],
    sonYoxla: async () => "",
    render: ({ out }) => { fs.writeFileSync(out, "v"); return { ok: true }; }, hash: () => "h",
    sorgu: async () => ({ uygun:true, red: "", azXeber:true, tesvir: "Bakıda yol çöküb, maşın çuxurda qalıb.", basliq: "Bakıda yol çöküb, maşın çuxurda qalıb", kino: false, film: "", ortuk: [] }),
    paylas: async () => { posted++; return [{ net: "facebook" }]; },
  });
  assert.equal(posted, 0);
  assert.ok(log.some(s => /10 dəqiqə həddi/.test(s)));
  const log2 = [];
  let posted2 = 0;
  await boru({
    state: H.bos(), dir, now: NOW, saat: () => NOW + 90000, env: { VIDEO_V2_CANLI: "1", VIDEO_YAZI: "0" }, log: s => log2.push(s),
    topla: async () => ({ namized: [xeber()], rss: [], say: {} }),
    siyaset: () => "", eman: { istisnaVar: () => false, blokSebebi: () => "" }, tekrar: { silinibOxu: () => [], silinibTekrar: () => "" },
    endir: async (_u, dest) => { fs.copyFileSync(mp4, dest); return { ok: true }; },
    probe: () => ({ duration: 4, audio: false }), kadrlar: () => [mp4],
    sonYoxla: async () => "",
    render: ({ out }) => { fs.writeFileSync(out, "v"); return { ok: true }; }, hash: () => "h2",
    sorgu: async () => ({ uygun:true, red: "", azXeber:true, tesvir: "Bakıda yol çöküb, maşın çuxurda qalıb.", basliq: "Bakıda yol çöküb, maşın çuxurda qalıb", kino: false, film: "", ortuk: [] }),
    paylas: async (_,x) => { assert.equal(x.xeberSon, NOW+510000); posted2++; return [{ net: "facebook" }]; },
  });
  assert.equal(posted2, 1);
  assert.ok(log2.some(s => /cəmi 180 s/.test(s)));
});

test("yeni demon köhnə iş bitənə qədər gözləyir", async () => {
  let n = 0;
  const f = async () => ({ ok: true, json: async () => ({ workflow_runs: n++ ? [] : [{ id: 9 }] }) });
  await D.kohneBitene({ GITHUB_ACTIONS: "true", GITHUB_TOKEN: "tokentokentoken", GITHUB_RUN_ID: "1", VIDEO_V2_REPO: "8ulduz/8ulduz" }, f);
  assert.ok(n >= 2);
});

test("canlı rejim paylaşır, önizləmə göndərmir", async () => {
  const dir = tmp();
  const r = await boruOrtaq(dir, { env: { VIDEO_V2_CANLI: "1" } });
  const h = await r.hesabat;
  assert.equal(h.canli, true);
  assert.deepEqual(r.posts, ["canli"]);
  assert.equal(r.onizle.length, 0);
  assert.deepEqual(h.post, ["facebook"]);
});

test("sıra: sahib, təcili, az, dünya; kvota elementi silmir", () => {
  const items = [
    { ...xeber({ id: "dunya", nov: "x" }), _pille: "dunya", _ilk: NOW },
    { ...xeber({ id: "az", nov: "tg", az: true }), _pille: "az", _ilk: NOW },
    { ...xeber({ id: "sahib", sahib: true, nov: "sahib" }), _pille: "sahib", _ilk: NOW - 1000 },
    { ...xeber({ id: "genis", nov: "hesab", m: "hesab" }), _pille: "genis", _ilk: NOW },
  ];
  assert.deepEqual(Q.siraQur(items, H.bos(), NOW).map(x => x.id), ["sahib"]);
  const doluAz = H.bos();
  for (let i = 0; i < 6; i++) H.qeydPost(doluAz, { id: "az" + i, title: "Bakıda ayrı hadisə " + i + " budur", nov: "tg", az: true }, NOW - 3600e3, ["fb"]);
  assert.equal(Q.siraQur(items, doluAz, NOW)[0].id, "sahib");
  const dolu = H.bos();
  for (let i = 0; i < 10; i++) H.qeydPost(dolu, { id: "k" + i, title: "ayrı hadisə nömrəsi " + i + " budur", nov: "x" }, NOW - 3600e3, ["fb"]);
  assert.equal(Q.siraQur([{ ...xeber({ id: "yenisi", title: "Gəncədə yeni park açıldı bu gün", text: "Gəncədə yeni park açıldı bu gün" }), _pille: "dunya", _tecili: true, _ilk: NOW }], dolu, NOW).length, 1);
  assert.equal(Q.SECIM_MS, 10000);
});

test("kvota dolu olsa da namizəd seçilir, sonrakı qapı düşüncə növbəti götürülür", async () => {
  const dir = tmp();
  const state = H.bos();
  for (let i = 0; i < 10; i++) H.qeydPost(state, { id: "k" + i, title: "ayrı hadisə nömrəsi " + i + " budur", nov: "x" }, NOW - 3600e3, ["fb"]);
  const pis = xeber({ id: "pis", url: "https://video.twimg.com/pis.mp4" });
  const yaxsi = xeber({ id: "yaxsi", url: "https://video.twimg.com/yaxsi.mp4", title: "Gəncədə yeni park açıldı bu gün", text: "Gəncədə yeni park açıldı bu gün" });
  const h = await boru({
    state, dir, now: NOW, env: { VIDEO_V2_CANLI: "0", VIDEO_YAZI: "0" }, log() {},
    topla: async () => ({ namized: [pis, yaxsi], rss: [], say: { sahib: 0, x: 2, tg: 0, ig: 0, rss: 0 } }),
    siyaset: () => "", eman: { istisnaVar: () => false, blokSebebi: () => "" }, tekrar: { silinibOxu: () => [], silinibTekrar: () => "" },
    endir: async (url, dest) => { if (String(url).includes("pis")) return { ok: false, sebeb: "fayl alınmadı" }; fs.writeFileSync(dest, "x"); return { ok: true }; },
    probe: () => ({ duration: 4, audio: false }), kadrlar: () => ["k.jpg"], render: ({ out }) => { fs.writeFileSync(out, "v"); return { ok: true }; },
    hash: () => "hash-yaxsi",
    sorgu: async prompt => String(prompt).startsWith("Sən") ? { red: "", tesvir: "Park açılıb.", basliq: "Gəncədə park açılıb", kino: false, film: "", ortuk: [] } : { uygun: true, eded: false, tesvir: "Park açılıb.", altyazi: [] },
    onizle: async () => ({ ok: true }), paylas: async () => [],
  });
  assert.equal(h.quru, true);
  assert.equal(h.secildi, "yaxsi");
  assert.ok(h.hovuz.qalan >= 1);
  assert.ok(h.secimMs < Q.SECIM_MS);
});

test("eyni hadisənin erkən mənbəsi qalır, 10 dəqiqəlik video köhnədən öndədir", () => {
  const NOW = Date.parse("2026-12-14T10:30:00Z");
  const list = [
    { id: "gec", title: "Bakıda yeni park açıldı bu səhər", publishedAt: "2026-12-14T10:19:59Z", url: "https://cdn4.telesco.pe/file/gec" },
    { id: "erk", title: "Bakıda yeni park açıldı bu səhər", publishedAt: "2026-12-14T10:05:00Z", url: "https://cdn4.telesco.pe/file/erk" },
    { id: "indi", title: "Metroda qatar gecikdi sərnişinlər gözləyir", publishedAt: "2026-12-14T10:28:00Z", url: "https://video.twimg.com/indi.mp4" },
    { id: "kohne", title: "Dünənki matçın hesabı açıqlanıb", publishedAt: "2026-12-14T08:00:00Z", url: "https://video.twimg.com/kohne.mp4" },
  ];
  const s = M.secSira(list, NOW, 4);
  assert.equal(s[0].id, "indi");
  assert.ok(!s.some(x => x.id === "gec"), "eyni hadisənin gec mənbəsi düşür");
  assert.ok(s.some(x => x.id === "erk"));
});

test("43 aktiv Telegram kanalı, 18 hesabdan ilk 15 Instagram hesabı və Reportaj paralel soruşulur", async () => {
  assert.equal(M.telegramKanallar(root).filter(m=>m.aktiv!==false).length, 43);
  assert.equal(M.instagramKanallar(root).filter(m=>m.aktiv!==false).length, 18);
  assert.ok(M.xIstiler(root).some(h => h.a === "Reportaj_biz"));
  const urls = [];
  const f = (url, opts = {}) => new Promise((_, rej) => {
    urls.push(String(url).split("?")[0]);
    const t = setTimeout(() => rej(new Error("gec")), 10000);
    opts.signal?.addEventListener("abort", () => { clearTimeout(t); rej(new Error("abort")); }, { once: true });
  });
  const t0 = Date.now();
  await M.topla({ root, env: { FB_PAGE_TOKEN: "token", FB_PAGE_ID: "1", IG_USER_ID: "123456" }, fetch: f, now: Date.now(), budceMs: 600, log() {} });
  assert.ok(Date.now() - t0 < 2000, Date.now() - t0);
  const tg = urls.filter(u => u.startsWith("https://t.me/s/"));
  assert.equal(new Set(tg).size, 43);
  assert.ok(tg.includes("https://t.me/s/anewzazerbaijani"));
  assert.ok(tg.includes("https://t.me/s/TrendNewsAgency"));
  assert.ok(urls.some(u => u.includes("/Reportaj_biz")));
  assert.equal(urls.filter(u => u.includes("graph.facebook.com")).length, 15);
});

test("istifadəçi adı eyni olanda Telegram videosu qalır", async () => {
  const dir = tmp();
  fs.mkdirSync(path.join(dir, ".github"), { recursive: true });
  fs.writeFileSync(path.join(dir, ".github/video-kanal.json"), JSON.stringify({ telegram: [{ kanal: "yenicagaz", ad: "Basqa ad" }], instagram: [] }));
  fs.writeFileSync(path.join(dir, ".github/x-isti-hesablar.json"), JSON.stringify({ hesablar: [] }));
  const html = `<div class="tgme_channel_info_header_username">@yenicagaz</div><div class="tgme_channel_info_header_title">Yeni Çağ Media</div><div class="tgme_widget_message" data-post="yenicagaz/9"><video src="https://cdn4.telesco.pe/file/abc"></video><time datetime="${new Date().toISOString()}"></time></div>`;
  const f = async url => String(url).includes("t.me/s/yenicagaz")
    ? { ok: true, status: 200, text: async () => html }
    : { ok: false, status: 404, text: async () => "", json: async () => ({}) };
  const p = await M.topla({ root: dir, env: {}, fetch: f, now: Date.now(), budceMs: 3000, log() {} });
  assert.ok(p.namized.some(a => a.id === "tg-yenicagaz/9"));
});

test("vəziyyət yalnız video-v2-durum budağına və vaxt həddi ilə yazılır", async () => {
  const calls = [];
  const f = async (url, opt = {}) => {
    assert.ok(opt.signal, "sorğunun vaxt həddi var");
    const method = opt.method || "GET";
    const branch = opt.body ? JSON.parse(opt.body).branch : "";
    calls.push({ url: String(url), method, branch });
    if (String(url).includes("/git/ref/heads/video-v2-durum")) return { ok: true, status: 200, json: async () => ({}) };
    if (method === "PUT") return { ok: true, status: 201, json: async () => ({}) };
    return { ok: false, status: 404, json: async () => ({ message: "Not Found" }) };
  };
  const r = await D.durumYaz({ GITHUB_ACTIONS: "true", GITHUB_TOKEN: "tokentokentoken", VIDEO_V2_REPO: "8ulduz/8ulduz" }, "v2 fetch: tg 1/1 kanal", f);
  assert.equal(r.ok, true);
  assert.ok(calls.some(c => c.method === "PUT" && c.branch === "video-v2-durum"));
  assert.equal(calls.some(c => c.method === "PUT" && c.branch === "main"), false);
  const once = calls.length;
  const ikinci = await D.durumYaz({ GITHUB_ACTIONS: "true", GITHUB_TOKEN: "tokentokentoken", VIDEO_V2_REPO: "8ulduz/8ulduz" }, "v2 fetch: tg 2/2 kanal", f);
  assert.equal(ikinci.cached, true);
  assert.equal(calls.length, once, "adi fetch sətri 3 dəqiqə dolmadan GitHub-a yazılmır");
  const az = await D.durumYaz({ GITHUB_ACTIONS: "true", GITHUB_TOKEN: "tokentokentoken", VIDEO_V2_REPO: "8ulduz/8ulduz" }, "v2 az: 1 namizəd: tg-quba 214dəq keçdi", f);
  assert.equal(az.ok, true);
  assert.ok(calls.length > once, "Azərbaycan namizədinin səbəbi dərhal vəziyyət faylına yazılır");
});

test("seçim şəbəkəni gözləmir və eyni ünvana təkrar sorğu vurmur", async t => {
  // Reponun son videosu testdən bir neçə saat əvvəl gəlmiş ola bilər.
  const dir = tmp(), x = xeber();
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  fs.mkdirSync(path.join(dir, "data"));
  fs.mkdirSync(path.join(dir, ".github"));
  fs.writeFileSync(path.join(dir, "data/reels.json"), JSON.stringify({ items: [
    { id:x.id, t:x.publishedAt, u:x.url, c:x.title, a:"test" }
  ] }));
  fs.copyFileSync(path.join(root, ".github/video-kanal.json"), path.join(dir, ".github/video-kanal.json"));
  const urls = [];
  const f = (url, opts = {}) => new Promise((_, rej) => {
    urls.push(String(url).split("?")[0]);
    const t = setTimeout(() => rej(new Error("gec")), 30000);
    opts.signal?.addEventListener("abort", () => { clearTimeout(t); rej(new Error("abort")); }, { once: true });
  });
  const t0 = Date.now();
  const p = await M.topla({ root:dir, env: {}, fetch: f, now: NOW, budceMs: 400, log() {} });
  assert.ok(Date.now() - t0 < 1500, Date.now() - t0);
  assert.ok(urls.length > 0);
  assert.equal(new Set(urls).size, urls.length);
  assert.deepEqual(p.namized.map(item => item.id), [x.id]);
});

test("köhnə paylaşım VIDEO_V2_CANLI=1 olanda dayanır, boş dəyərdə dayanmır", () => {
  const dir = tmp();
  const env = { ...process.env, VIDEO_STATE: path.join(dir, "yox.json"), VIDEO_V2_CANLI: "1" };
  delete env.GEMINI_SAY_FAYL;
  const r = spawnSync(process.execPath, [path.join(root, ".github/scripts/sosial-video.cjs"), "paylas", dir], { cwd: root, env, encoding: "utf8", timeout: 30000 });
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /köhnə sistem paylaşmır/);
  const yml = read(".github/workflows/sosial-video.yml");
  const v2 = read(".github/workflows/video-v2.yml");
  assert.match(yml, /VIDEO_V2_CANLI: \$\{\{ vars\.VIDEO_V2_CANLI \}\}/);
  assert.match(yml, /id: paylas\n        if: steps\.sec\.outputs\.hazir == '1'/);
  assert.match(v2, /VIDEO_V2_CANLI: \$\{\{ vars\.VIDEO_V2_CANLI \}\}/);
  assert.doesNotMatch(v2, /VIDEO_V2_CANLI:\s*['"]1['"]/);
  assert.match(v2, /group: video-v2/);
  assert.match(read(".github/workflows/video-yeniden.yml"), /VIDEO_V2_CANLI: \$\{\{ vars\.VIDEO_V2_CANLI \}\}/);
  assert.match(read(".github/scripts/sosial-video.cjs"), /VIDEO_V2_CANLI === "1"/);
  assert.match(read(".github/scripts/sosial-video.cjs"), /video-v2-rejim/);
  const demon = read(".github/workflows/video-v2-demon.yml");
  assert.match(demon, /cron: "\*\/5 \* \* \* \*"/);
  assert.match(demon, /group: video-v2-demon/);
  assert.match(demon, /cancel-in-progress: false/);
  assert.doesNotMatch(demon, /paths:\n\s+- \.github\/workflows\/video-v2-demon\.yml/);
  assert.match(demon, /timeout-minutes: 360/);
  assert.match(demon, /VIDEO_V2_OMUR_MS: "20700000"/);
  assert.match(demon, /demon\.cjs/);
  assert.doesNotMatch(demon, /VIDEO_V2_CANLI:\s*['"]1['"]/);
  assert.equal(D.OMUR_MS, 20700000);
});

test("köhnə xəbər yerinə yalnız təsdiqə gedən video seçilir", () => {
  const kohne = xeber({ id: "kohne", publishedAt: new Date(NOW - 11 * 60e3).toISOString(), title: "Gəncədə köhnə park xəbəri burada", text: "Gəncədə köhnə park xəbəri burada" });
  const maraqli = xeber({ id: "m", m: "maraqli", publishedAt: new Date(NOW - 30e3).toISOString(), title: "Maraqlı mexanizm nümayişi bu gün", text: "Maraqlı mexanizm nümayişi bu gün" });
  const h = Q.secimHovuzu([maraqli, kohne], NOW, []);
  assert.equal(h.ehtiyat, true);
  assert.equal(h.list[0].id, "m");
});

test("10 dəqiqədən təzə video yoxdursa köhnəsi götürülmür", async () => {
  const dir = tmp();
  const kohne = xeber({ id: "kohne", publishedAt: new Date(NOW - 11 * 60e3).toISOString(), title: "Gəncədə köhnə park xəbəri burada", text: "Gəncədə köhnə park xəbəri burada" });
  const teze = xeber({ id: "teze", publishedAt: new Date(NOW - 90e3).toISOString() });
  const beraber = await boruOrtaq(dir, { namized: [kohne, teze] });
  assert.equal((await beraber.hesabat).secildi, "teze");
  const yalniz = await boruOrtaq(tmp(), { namized: [kohne] });
  const h = await yalniz.hesabat;
  assert.equal(h.ehtiyat, true);
  assert.equal(h.secildi, "");
  assert.equal(h.quru, false);
});

test("üç təzə quru dövrə canlı açır, paylaşım xətası köhnə sistemə qaytarır", async () => {
  const state = H.bos();
  const kecid = [];
  const quruH = { quru: true, secimMs: 1000, teze: true, gecikmeMs: 90 * 1000, post: ["quru"] };
  const kecidFn = async rejim => { kecid.push(rejim); return { ok: true }; };
  for (let i = 0; i < 2; i++) await D.birDovr({ state, env: {}, log() {}, boruFn: async () => quruH, kecid: kecidFn });
  assert.equal(state.rejim, "quru");
  assert.equal(state.seri, 2);
  await D.birDovr({ state, env: {}, log() {}, boruFn: async () => quruH, kecid: kecidFn });
  assert.equal(state.rejim, "canli");
  assert.deepEqual(kecid, ["canli"]);
  await D.birDovr({ state, env: {}, log() {}, boruFn: async () => ({ geriye: true, canli: true }), kecid: kecidFn });
  assert.equal(state.rejim, "quru");
  assert.equal(state.seri, 0);
  assert.equal(kecid.at(-1), "quru");
  const pozuk = H.bos();
  await D.birDovr({ state: pozuk, env: {}, log() {}, boruFn: async () => ({ quru: true, secimMs: 1000, teze: false, gecikmeMs: 5 * 60e3 }), kecid: kecidFn });
  assert.equal(pozuk.seri, 0);
});

test("keçid açarsız paylaşımı açmır və sirri yazmır", async () => {
  const log = [];
  const yox = await K.yaz("canli", { env: { VIDEO_V2_GH_TOKEN: "" }, log: s => log.push(s) });
  assert.equal(yox.ok, false);
  assert.match(yox.sebeb, /açarı yoxdur/);
  const env = { VIDEO_V2_GH_TOKEN: "gizli-acar-123456" };
  const f = async (url, opt = {}) => {
    if (String(url).includes("/actions/variables/VIDEO_V2_CANLI") && opt.method === "PATCH") return { ok: false, status: 403, json: async () => ({}) };
    if (String(url).endsWith("/actions/variables") && opt.method === "POST") return { ok: false, status: 403, json: async () => ({}) };
    if (String(url).includes("/contents/") && !opt.method) return { ok: false, status: 404, json: async () => ({}) };
    if (String(url).includes("/contents/") && opt.method === "PUT") return { ok: true, status: 201, json: async () => ({}) };
    if (String(url).includes("/runs?")) return { ok: true, status: 200, json: async () => ({ workflow_runs: [{ id: 7 }] }) };
    if (String(url).includes("/cancel")) return { ok: true, status: 202, json: async () => ({}) };
    return { ok: false, status: 500, json: async () => ({}) };
  };
  const ok = await K.yaz("canli", { env, fetch: f, log: s => log.push(s) });
  assert.equal(ok.ok, true);
  assert.ok(!log.join("\n").includes("gizli-acar"));
});

test("Actions dövrəsi 5 saat 45 dəqiqədən sonra öz varisini çağırır", async () => {
  assert.equal(D.omurMs({}), 0);
  assert.equal(D.omurMs({ VIDEO_V2_OMUR_MS: "0" }), 0);
  assert.equal(D.omurMs({ GITHUB_ACTIONS: "true" }), D.OMUR_MS);
  let t = 0, n = 0;
  const log = [];
  const v = await D.dovrler({
    env: { VIDEO_V2_OMUR_MS: "1000" },
    indi: () => t,
    gozle: async () => { t += 400; },
    bir: async () => { n++; t += 400; },
    varis: async () => { log.push("varis"); return { ok: true }; },
    log: s => log.push(s),
  });
  assert.ok(n >= 1);
  assert.equal(v.ok, true);
  assert.ok(log.some(s => String(s).includes("növbəti iş")));
  const dayandi = await D.dovrler({
    env: { VIDEO_V2_OMUR_MS: "1000" },
    indi: () => 0,
    dayan: () => true,
    bir: async () => {},
    varis: async () => { throw new Error("çağırılmamalı"); },
    log() {},
  });
  assert.equal(dayandi.sebeb, "dayandı");
  const cagri = [];
  const r = await D.novbeti({ GITHUB_TOKEN: "gizli-acar-123456", VIDEO_V2_REPO: "8ulduz/8ulduz" }, async (url, opt) => {
    cagri.push(String(url) + opt.body);
    return { status: 204, ok: true };
  });
  assert.equal(r.ok, true);
  assert.match(cagri[0], /video-v2-demon\.yml\/dispatches/);
  assert.match(cagri[0], /"ref":"main"/);
  assert.equal((await D.novbeti({ VIDEO_V2_VARIS: "0", GITHUB_TOKEN: "x" }, async () => { throw new Error("yox"); })).ok, false);
});

test("Azərbaycan xəbəri yerlidir; xarici hadisə və hava ayrıdır", () => {
  assert.equal(Q.azHadise({ title: "Bakıda yol çöküb", text: "Yasamalda maşın çuxurda qalıb" }), true);
  assert.equal(Q.azHadise({ title: "Qubada piyadaya yol verən avtomobil arxadan vurulub", text: "" }), true);
  assert.equal(Q.azHadise({ title: "Şəmkirin Zəyəm qəsəbəsində ev yanıb", text: "" }), true);
  assert.equal(Q.azSayilir({ title: "Rubinyan müxalifətçilərdən danışıb", text: "", az: true, nov: "tg" }), false);
  assert.equal(Q.azSayilir({ title: "Yeni qərarla bağlı açıqlama verildi", text: "", nov: "tg", source: "Oxu.az" }), true);
  assert.equal(Q.azSayilir({ title: "Praqada Ferrari avtobusu dayanacağına çırpıldı", text: "Çexiya", nov: "tg", source: "Oxu.az" }), false);
  assert.equal(Q.azSayilir({ title: "Yeni qərarla bağlı açıqlama verildi", text: "", nov: "tg", source: "naməlum" }), false);
  assert.equal(Q.azHadise({ title: "Praqada Ferrari avtobusu dayanacağına çırpıldı", text: "Çexiya" }), false);
  assert.equal(Q.azHadise({ title: "Paşinyan Mayamidə velosiped sürür", text: "ABŞ" }), false);
  assert.equal(Q.azHadise({ title: "Alman siyasətçi İsrailin hökumətinə çağırıb", text: "" }), false);
  assert.equal(Q.avtomatik({ title: "Praqada qəza", text: "", sahib: true }), true);
  assert.equal(Q.avtomatik({ title: "İstanbulda yağış", text: "", m: "hava" }), false);
  assert.equal(Q.avtomatik({ title: "Bakıda yağış", text: "", m: "hava" }), true);
  assert.equal(Q.avtomatik({ title: "Praqada Ferrari avtobusu dayanacağına çırpıldı", text: "" }), false);
  assert.equal(Q.havaKohne({ m: "hava", publishedAt: "2026-12-13T10:00:00Z" }, Date.parse("2026-12-14T08:00:00Z")), "hava köhnə gündür");
  assert.equal(Q.havaKohne({ m: "hava", publishedAt: "2026-12-14T06:00:00Z" }, Date.parse("2026-12-14T08:00:00Z")), "");
  assert.equal(Q.tesdiqSan({ nov: "xeber" }), 30 * 60);
  assert.equal(Q.tesdiqSan({ m: "maraqli" }), 6 * 3600);
  const st = H.bos();
  for (let i = 0; i < 10; i++) st.posted.push({ id: String(i), t: 1, az: i < 5 });
  assert.equal(Q.azPay(st).lazim, true);
  st.posted.forEach(p => { p.az = true; });
  assert.equal(Q.azPay(st).lazim, false);
  assert.equal(Q.azPay({ posted: st.posted.slice(0, 6).map(p => ({ ...p, az: true })) }).lazim, false);
});

test("kvota boşdursa da 10 dəqiqə həddi qüvvədədir və sahibin videosu öndədir", async () => {
  const az = xeber({ id: "tg-quba", nov: "tg", az: true, publishedAt: new Date(NOW - 11 * 60e3).toISOString(), title: "Qubada piyada vurulub, maşın dayanıb", text: "Qubada piyada vurulub, maşın dayanıb" });
  const sahib = xeber({ id: "sahib-1", sahib: true, nov: "sahib", m: "xeber", publishedAt: new Date(NOW - 3 * 3600e3).toISOString(), title: "Sahibin göndərdiyi futbol anı burada", text: "Sahibin göndərdiyi futbol anı burada" });
  const h = Q.secimHovuzu([sahib, az], NOW, [], H.bos());
  assert.equal(h.list[0].id, "sahib-1");
  assert.equal(h.kvotaAz, 0);
  const dolu = H.bos();
  for (let i = 0; i < 6; i++) dolu.posted.push({ id: "p" + i, t: 1, az: true });
  assert.equal(Q.secimHovuzu([sahib, az], NOW, [], dolu).list[0].id, "sahib-1");
  const xar = xeber({ id: "tg-praqa", nov: "tg", az: true, publishedAt: new Date(NOW - 8 * 60e3).toISOString(), title: "Praqada Ferrari avtobusu dayanacağına çırpıldı", text: "Praqada Ferrari avtobusu dayanacağına çırpıldı" });
  assert.equal(Q.secimHovuzu([sahib, xar], NOW, [], H.bos()).list[0].id, "sahib-1");
  const dir = tmp();
  const mp4 = path.join(dir, "src.mp4");
  fs.writeFileSync(mp4, Buffer.alloc(32));
  const posted = [];
  const log = [];
  const r = await boru({
    state: H.bos(), dir, now: NOW, saat: () => NOW, env: { VIDEO_V2_CANLI: "1", VIDEO_YAZI: "0" }, log: s => log.push(s),
    topla: async () => ({ namized: [sahib, az], rss: [], say: { sahib: 1, tg: 1 } }),
    siyaset: () => "", eman: { istisnaVar: () => false, blokSebebi: () => "" }, tekrar: { silinibOxu: () => [], silinibTekrar: () => "" },
    endir: async (_u, dest) => { fs.copyFileSync(mp4, dest); return { ok: true }; },
    probe: () => ({ duration: 4, audio: false, width: 1080, height: 1920 }), kadrlar: () => [mp4], hereket: () => false, hash: () => "hash-quba",
    sonYoxla: async () => "",
    render: ({ out }) => { fs.writeFileSync(out, Buffer.alloc(64)); return { ok: true }; },
    sorgu: async () => ({ uygun:true, red: "", goruntu: "video", tesvir: "Qubada piyada vurulub, maşın dayanıb.", basliq: "Qubada piyada vurulub, maşın dayanıb", kino: false, film: "", ortuk: [] }),
    paylas: async () => { posted.push("facebook"); return [{ net: "facebook", id: "1", link: "https://www.facebook.com/reel/1" }]; },
  });
  assert.equal(r.secildi, "sahib-1");
  assert.deepEqual(posted, ["facebook"]);
  assert.equal(log.some(s => /10 dəqiqə həddi/.test(s)), true);
  assert.ok(log.some(s => /tg-quba/.test(s) && /10 dəqiqə/.test(s)));
});

test("köhnə Quba xəbəri boş kvotada da keçmir", async () => {
  const quba = xeber({ id: "tg-quba-gec", nov: "tg", az: true, publishedAt: new Date(NOW - 214 * 60e3).toISOString(), title: "Qubada piyada vurulub, maşın dayanıb", text: "Qubada piyada vurulub, maşın dayanıb" });
  const xar = xeber({ id: "tg-rub", nov: "tg", az: true, publishedAt: new Date(NOW - 20 * 60e3).toISOString(), title: "Rubinyan müxalifətçilərdən danışıb bu gün", text: "Rubinyan müxalifətçilərdən danışıb bu gün" });
  const sahib = xeber({ id: "sahib-gec", sahib: true, nov: "sahib", publishedAt: new Date(NOW - 3 * 3600e3).toISOString(), title: "Sahibin göndərdiyi futbol anı burada", text: "Sahibin göndərdiyi futbol anı burada" });
  const log = [];
  const h = await boru({
    state: H.bos(), dir: tmp(), now: NOW, saat: () => NOW, env: { VIDEO_V2_CANLI: "0", VIDEO_YAZI: "0" }, log: s => log.push(s),
    topla: async () => ({ namized: [sahib, xar, quba], rss: [], say: { sahib: 1, tg: 2 } }),
    siyaset: () => "", eman: { istisnaVar: () => false, blokSebebi: () => "" }, tekrar: { silinibOxu: () => [], silinibTekrar: () => "" },
    endir: async (_u, dest) => { fs.writeFileSync(dest, "x"); return { ok: true }; },
    probe: () => ({ duration: 4, audio: false }), kadrlar: () => ["k"], hereket: () => false, hash: () => "h-quba-gec",
    sonYoxla: async () => "",
    render: ({ out }) => { fs.writeFileSync(out, "v"); return { ok: true }; },
    sorgu: async () => ({ uygun:true, red: "", goruntu: "video", tesvir: "Qubada piyada vurulub, maşın dayanıb.", basliq: "Qubada piyada vurulub, maşın dayanıb", kino: false, film: "", ortuk: [] }),
  });
  assert.equal(h.secildi, "sahib-gec");
  assert.ok(log.some(s => /tg-quba-gec.*10 dəqiqə həddi/.test(s)));
});

test("sahibin birbaşa göndərişi hətta təzə xəbərdən əvvəl", () => {
  const kohne = xeber({ id: "q", publishedAt: new Date(NOW - 11 * 60e3).toISOString(), title: "Qubada piyada vurulub, maşın dayanıb", text: "Qubada piyada vurulub, maşın dayanıb" });
  const indi = xeber({ id: "s", sahib: true, nov: "sahib", m: "maraqli", publishedAt: new Date(NOW - 5 * 3600e3).toISOString(), gelib: new Date(NOW - 2 * 60e3).toISOString(), title: "Sahibin göndərdiyi futbol anı burada", text: "Sahibin göndərdiyi futbol anı burada" });
  assert.equal(Q.secimHovuzu([kohne, indi], NOW, [], H.bos()).list[0].id, "s");
  const teze = xeber({ id: "q2", publishedAt: new Date(NOW - 90e3).toISOString(), title: "Qubada piyada vurulub, maşın dayanıb", text: "Qubada piyada vurulub, maşın dayanıb" });
  assert.equal(Q.secimHovuzu([teze, indi], NOW, [], H.bos()).list[0].id, "s");
});

test("təzə Azərbaycan xəbəri xarici xəbərdən öndədir", () => {
  const xar = xeber({ id: "praqa", publishedAt: new Date(NOW - 30e3).toISOString(), title: "Praqada Ferrari avtobusu dayanacağına çırpıldı", text: "Praqada Ferrari avtobusu dayanacağına çırpıldı" });
  const az = xeber({ id: "baki", publishedAt: new Date(NOW - 60e3).toISOString(), title: "Bakıda yol çöküb, maşın çuxurda qalıb", text: "Bakıda yol çöküb" });
  const h = Q.secimHovuzu([xar, az], NOW, []);
  assert.equal(h.list.length, 1);
  assert.equal(h.list[0].id, "baki");
});

test("instagram nömrəsi /me/accounts-dandır və hesab bir dəfə soruşulur", async () => {
  M.igSifirla();
  const urls = [];
  const f = async url => {
    urls.push(String(url).split("?")[0]);
    if (String(url).includes("/me/accounts")) return { ok: true, status: 200, json: async () => ({ data: [{ instagram_business_account: { id: "17841400000000000" } }] }) };
    return { ok: true, status: 200, json: async () => ({ business_discovery: { media: { data: [{ id: "m1", media_type: "VIDEO", media_url: "https://cdninstagram.com/a.mp4", permalink: "https://www.instagram.com/p/a/", caption: "Bakıda yol", timestamp: new Date().toISOString() }] } } }) };
  };
  const dir = tmp();
  fs.mkdirSync(path.join(dir, ".github"), { recursive: true });
  fs.writeFileSync(path.join(dir, ".github/video-kanal.json"), JSON.stringify({ telegram: [], instagram: [{ hesab: "baku.ws_official" }] }));
  fs.writeFileSync(path.join(dir, ".github/x-isti-hesablar.json"), JSON.stringify({ hesablar: [] }));
  const log = [];
  await M.topla({ root: dir, env: { FB_PAGE_TOKEN: "token" }, fetch: f, now: Date.now(), budceMs: 3000, tgSay: 0, log: s => log.push(s) });
  assert.ok(urls.some(u => u.endsWith("/me/accounts")));
  assert.ok(urls.some(u => u.includes("17841400000000000")));
  const igSay = () => urls.filter(u => u.includes("178414")).length;
  const once = igSay();
  await M.topla({ root: dir, env: { FB_PAGE_TOKEN: "token" }, fetch: f, now: Date.now(), budceMs: 3000, tgSay: 0, log() {} });
  assert.equal(igSay(), once, "keş ikinci dövrədə Business Discovery çağırmır");
  assert.ok(log.some(s => /ig 1\/1 hesab, video /.test(s)));
});

test("ləğv olunmuş demonun kilidi dərhal düşür, işləyəninki qalır", async () => {
  const indi = Date.now();
  const env = { GITHUB_ACTIONS: "true", GITHUB_TOKEN: "tokentokentoken", GITHUB_RUN_ID: "100", VIDEO_V2_REPO: "8ulduz/8ulduz" };
  const hal = { v: 1, kilid: { run: "99", t: indi }, posted: [] };
  const f = async (url, opt = {}) => {
    if (String(url).includes("/actions/runs/99")) return { ok: true, status: 200, json: async () => ({ status: opt.status || "completed", conclusion: "cancelled" }) };
    if (String(url).includes("video-v2-hal")) return { ok: true, status: 200, json: async () => ({ content: Buffer.from(JSON.stringify(hal)).toString("base64") }) };
    if (String(url).includes("/git/ref/")) return { ok: true, status: 200, json: async () => ({}) };
    if ((opt.method || "GET") === "PUT") return { ok: true, status: 201, json: async () => ({}) };
    return { ok: false, status: 404, json: async () => ({}) };
  };
  const acildi = await H.hazir(H.bos(), env, f, indi);
  assert.equal(acildi.ok, true);
  const f2 = async (url, opt = {}) => f(url, { ...opt, status: "in_progress" });
  const qaldi = await H.hazir(H.bos(), env, f2, indi);
  assert.equal(qaldi.ok, false);
  assert.match(qaldi.sebeb, /99/);
});

test("sahib növbəsi sahib-novbe/video-sahib.json-dandır və köhnə tapşırıq təsdiqsiz paylaşılır", async () => {
  const dir = tmp();
  fs.mkdirSync(path.join(dir, ".github"), { recursive: true });
  fs.mkdirSync(path.join(dir, "data"), { recursive: true });
  fs.writeFileSync(path.join(dir, ".github/video-sahib.json"), JSON.stringify({ items: [] }));
  fs.writeFileSync(path.join(dir, ".github/video-kanal.json"), JSON.stringify({ telegram: [], instagram: [] }));
  fs.writeFileSync(path.join(dir, "data/reels.json"), JSON.stringify({ items: [] }));
  fs.writeFileSync(path.join(dir, "data/news.json"), JSON.stringify({ articles: [] }));
  const item = { id: "2132350890480968054", a: "bpthaber", n: "BP", m: "xeber", u: "https://video.twimg.com/ext_tw_video/a.mp4", link: "https://x.com/bpthaber/status/2132350890480968054", t: "2026-12-13T05:44:04Z", c: "G20 leaders agreed on trade rules" };
  const body = Buffer.from(JSON.stringify({ qeyd: "", items: [item], tekrar: [] })).toString("base64").replace(/(.{60})/g, "$1\n");
  const log = [];
  const urls = [];
  const f = async url => {
    urls.push(String(url));
    if (String(url).includes("/contents/video-sahib.json?ref=sahib-novbe")) return { ok: true, status: 200, json: async () => ({ content: body }) };
    return { ok: false, status: 404, json: async () => ({}) };
  };
  const t = await M.topla({ root: dir, env: { GITHUB_TOKEN: "tok" }, fetch: f, now: NOW, budceMs: 4000, tgSay: 0, igSay: 0, log: s => log.push(s) });
  assert.equal(t.say.sahib, 1);
  assert.equal(t.namized[0].sahib, true);
  assert.ok(log.some(s => s.includes("sahib növbəsi 1")));
  assert.ok(urls.some(u => u.includes("/contents/video-sahib.json?ref=sahib-novbe")));
  const tezeXar = xeber({ id: "praqa", publishedAt: new Date(NOW - 20e3).toISOString(), title: "Praqada Ferrari avtobusu dayanacağına çırpıldı", text: "Praqada Ferrari avtobusu dayanacağına çırpıldı" });
  const hov = Q.secimHovuzu([tezeXar, t.namized[0]], NOW, []);
  assert.equal(hov.list[0].id, item.id);
  const out = tmp();
  const mp4 = path.join(out, "src.mp4");
  fs.writeFileSync(mp4, Buffer.alloc(32));
  const state = H.bos();
  const bildir = [];
  const tesdiq = [];
  const links = [{ net: "facebook", id: "1", link: "https://www.facebook.com/reel/1" }, { net: "youtube", id: "abc123_X-89", link: "https://youtu.be/abc123_X-89" }];
  const h = await boru({
    state, dir: out, root: out, now: NOW, env: { VIDEO_V2_CANLI: "1", VIDEO_YAZI: "1" }, log() {},
    topla: async () => ({ namized: [t.namized[0]], rss: [], say: { sahib: 1, x: 0, tg: 0, ig: 0, rss: 0 } }),
    siyaset: () => "", eman: { istisnaVar: () => false, blokSebebi: () => "" }, tekrar: { silinibOxu: () => [], silinibTekrar: () => "" },
    endir: async (_u, dest) => { fs.copyFileSync(mp4, dest); return { ok: true }; },
    probe: () => ({ duration: 4, audio: true, width: 320, height: 240 }),
    kadrlar: () => [mp4], hash: () => "hash-sahib",
    sonYoxla: async () => "",
    render: ({ out }) => { fs.writeFileSync(out, Buffer.alloc(64)); return { ok: true }; },
    yaz: () => ({ audio: true, dil: "tr", soz: 4, hisseler: [{ b: 0, s: 1, m: "merhaba" }] }),
    sorgu: async prompt => String(prompt).startsWith("Sən") ? { red: "", goruntu: "kart", tesvir: "card", basliq: "Just a card", kino: false, film: "", ortuk: [] } : { uygun: false, duzelis:"G20 liderləri ticarət qaydaları barədə razılığa gəldi", esas:item.c, altyazi: [] },
    tesdiq: async () => { tesdiq.push(1); return 0; },
    paylas: async () => links,
    bildir: async (_e, m) => { bildir.push(m); return true; },
  });
  assert.equal(tesdiq.length, 0);
  assert.deepEqual(h.post, ["facebook", "youtube"]);
  assert.ok(!bildir.some(m => /Paylaşıldı/.test(m)), "uğurlu paylaşımda sahibə paylaşıldı mesajı getmir");
  const iki = await boru({
    state, dir: out, now: NOW + 2 * 86400e3, env: { VIDEO_V2_CANLI: "1" }, log() {},
    topla: async () => ({ namized: [t.namized[0]], rss: [], say: { sahib: 1, x: 0, tg: 0, ig: 0, rss: 0 } }),
    siyaset: () => "", eman: { istisnaVar: () => false, blokSebebi: () => "" }, tekrar: { silinibOxu: () => [], silinibTekrar: () => "" },
    endir: async () => { throw new Error("endirilməməlidir"); },
  });
  assert.ok(iki.skip.some(s => /artıq paylaşılıb/.test(s.sebeb)));
});

test("son kadr yoxlamasında yalnız yad yazısız və aşağı bloku təsdiqli montaj paylaşılır",async () => {
  const Son=require("../.github/scripts/v2/son-kadr.cjs");
  for (const cavab of [null, {yad:true,blok:true}, {yad:"false",blok:true}, {yad:false}, {yad:false,blok:false}, {yad:false,blok:"true"}, {yad:false,blok:true}]) {
    const sec = [];
    const r = boruOrtaq(tmp(), {env:{VIDEO_V2_CANLI:"1",KINO_VIDEO:"0"},
      sonYoxla:async(file,ctx)=>Son.yoxla(file,{...ctx,opts:{
        kadrlar:f=>{assert.equal(path.basename(f),"video.mp4");return ["ilk","orta","son"];}, bloklarVar:()=>true,
        sorgu:async prompt=>{assert.equal(prompt,Y.ORTUK_YOXLA);return cavab;}
      }}),
      paylas:async(_,x,d)=>{sec.push(d.yalniz);return [{net:"facebook"}];}});
    await r.hesabat;
    assert.equal(sec.length,Number(cavab?.yad===false && cavab.blok===true),r.log.join("\n"));
    if(sec.length) assert.ok(sec[0].includes("facebook"));
    else assert.equal(r.state.posted.length,0);
  }
});

test("Canlı xəbərin və sahibin başlığı yalnız mənbədə təsdiqlənən düzəlişlə bərpa olunur",async()=>{
  const esas = "Zirve’de 24 proje açıklandı", duzelis = "Zirvədə 24 layihə təqdim olundu";
  const env = {VIDEO_V2_CANLI:"1"};
  for(const [sahib,eded] of [[false,24],[true,24],[true,42]]) {
    const suallar=[];
    const namized=[xeber({sahib,nov:sahib?"sahib":"tg",text:esas})];
    const a=boruOrtaq(tmp(),{env,namized,yoxla:m=>{
      suallar.push(m);
      return m.duzelt ? {uygun:false,duzelis:duzelis.replace("24",String(eded)),esas:esas.replace("’","'")} : {uygun:false};
    }});
    await a.hesabat;
    assert.equal(suallar.length,2);
    assert.equal(suallar[1].basliq,"");
    assert.equal(a.posts.length,eded===24?1:0,a.log.join("\n"));
    if(eded===24)assert.equal(a.state.posted[0].title,duzelis);
  }
});

test("Mətn hazırdırsa təkrar sorğu yoxdur, çatışmayan tərcümə ayrıca tamamlanır",async()=>{
  for(const dil of ["tr","az","en"]) {
    const suallar=[];
    const a=boruOrtaq(tmp(),{env:{VIDEO_V2_CANLI:"1"},yaz:()=>({audio:true,dil,soz:5,hisseler:[{b:0,s:2,m:"The road has been closed."}]}),
      yoxla:m=>{suallar.push(m);return {uygun:true,altyazi:m.duzelt?[{b:0,s:2,m:"Yol bağlanıb."}]:[]};}});
    await a.hesabat;
    assert.equal(suallar.length,dil==="en"?2:1);
    assert.equal(a.posts.length,1,a.log.join("\n"));
    if(dil==="en") {
      assert.equal(suallar[1].basliq,suallar[0].basliq);
      assert.ok(suallar[1].tercume);
    }
  }
});

test("İlkin fərziyyə montaja keçmir, sahib və avtomatik xəbər eyni mənbə qaydasından keçir",async()=>{
  for(const sahib of [true,false]){
    const src="Bakıda güclü yağış yağdı",sehv="Bakıda yağış zamanı bir nəfər həlak olub";
    let say=0;
    const a=boruOrtaq(tmp(),{env:{VIDEO_V2_CANLI:"1"},
      namized:[xeber({sahib,nov:sahib?"sahib":"x",text:src,title:sehv})],
      hokm:{red:"",basliq:sehv,menbeHal:"basliq",azXeber:true,ortuk:[],tesvir:sehv},
      yoxla:m=>{
        assert.equal(m.menbeEsas,true);
        return Y.sorgu(Y.YOXLA+JSON.stringify(m),[],{gemini:async()=>{
          say++;
          return JSON.stringify(say===1?{dil:"digər",duzelis:sehv}:{dil:"az",duzelis:""});
        }});
      }});
    await a.hesabat;
    assert.equal(say,2,a.log.join("\n"));
    assert.equal(a.posts.length,1,a.log.join("\n"));
    assert.equal(a.state.posted[0].title,src);
  }
});

test("İdmanda kateqoriya, kadr hökmü və xarici mənbənin başlığı tanınır",()=>{
  const {idmanVideo}=require("../.github/scripts/video-yazi.cjs");
  for(const a of [{m:"idman"},{category:"Sports"},{ist:"yerli_idman"},{idman:true},
    {text:"WWE müsahibəsi"},{title:"Qarabağ Çempionlar Liqasında"},{title:"Basketbol üzrə yarış"},
    {title:"UEFA cup"},{title:"Футболисты на поле"}]) assert.ok(idmanVideo(a));
  for(const title of ["Körpü istismara verildi","Stadionda konsert","Sənədə qol çəkdilər","Passport control"])
    assert.equal(idmanVideo({title}),false);
});

test("İmzalı Telegram başlığı ilə 130 saniyəlik nitqin son sətri də montaja çatır",async()=>{
  const title="O, suyun üstündə necə sürdü?", say=[], rows=Array.from({length:26},(_,i)=>({b:i*5,s:i*5+4.75,m:"Speech number "+i}));
  let saniye, video, ass, meta;
  const a=boruOrtaq(tmp(),{env:{VIDEO_V2_CANLI:"1",YAZI_SANIYE:"60"},duration:130,
    namized:[xeber({sahib:true,sahibBot:1,nov:"sahib",_sahibImzali:true,_tgBasliq:title})],
    yaz:(_,{env})=>{saniye=env.YAZI_SANIYE;return {audio:true,dil:"en",soz:78,hisseler:rows};},
    yoxla:m=>{
      say.push(m.hisseler.length);
      return {uygun:true,altyazi:m.hisseler.map(h=>({...h,m:"Danışıq "+h.b/5}))};
    },
    render:o=>{video=o.title;ass=fs.readFileSync(o.subs,"utf8");fs.writeFileSync(o.out,"test");return {ok:true};},
    paylas:async(file,x)=>{meta=require("../.github/scripts/v2/paylas.cjs").metaOf(x);return [{net:"facebook"}];}});
  await a.hesabat;
  assert.equal(saniye,"130",a.log.join("\n"));
  assert.deepEqual(say,[12,12,2]);
  assert.equal(video,title);
  assert.equal(meta?.title,title,a.log.join("\n"));
  assert.equal(Q.yazi(meta),title);
  assert.match(ass,/0:02:09\.75,Default.*Danışıq 25/);
});

test("Yarımçıq tərcümə tamamlanır, son sətir bərpa edilməsə montaj paylaşılmır",async()=>{
  for (const tamam of [true,false]) {
    const his=[{b:0,s:1,m:"It started"},{b:2,s:3.89,m:"It ended"}], say=[];
    const a=boruOrtaq(tmp(),{env:{VIDEO_V2_CANLI:"1"},
      yaz:()=>({audio:true,dil:"en",soz:4,hisseler:his}),
      yoxla:m=>{
        if (!m.duzelt) return {uygun:true,altyazi:[{b:0,s:1,m:"Başladı."}]};
        say.push(...m.hisseler);
        return {uygun:true,altyazi:tamam?[{b:2,s:3.89,m:"Bitdi."}]:[]};
      }});
    await a.hesabat;
    assert.deepEqual(say,[his[1]]);
    assert.equal(a.posts.length,tamam?1:0,a.log.join("\n"));
  }
});

test("Uzun nitqdə 40-cı hissədən sonra da sözlər və orijinal vaxt qorunur",async()=>{
  const A=require("../.github/scripts/v2/altyazi.cjs"), V=require("../.github/scripts/video-yazi.cjs");
  const his=Array.from({length:45},(_,i)=>({b:i*3,s:i*3+2,m:"Speech number "+i}));
  assert.equal(V.seqmentler({hisseler:his}).length,45);
  his[44].m="How are you today? ".repeat(20).trim();
  const out=A.hisseler({hisseler:his});
  assert.equal(out.slice(44).map(h=>h.m).join(" "),his[44].m);
  assert.equal(out.at(-1).s,134);
  assert.equal(A.metn({hisseler:his}).endsWith("today?"),true);
  assert.equal(Y.basliqOxu({uygun:true,altyazi:his}).altyazi.at(-1).m,his[44].m);
  const bad=await A.tamamla(his.slice(0,1),[],async()=>[{b:0,s:1,m:"Nəsə..."}]);
  assert.deepEqual(bad,[]);
  const title="Bakı şəhərində yeni açılan parkda uşaqlar üçün təşkil edilən ilk tədbirdə ailələr birlikdə iştirak ediblər";
  const head=require("../.github/scripts/video-xeber.cjs").sabitBasliq(title,true);
  assert.equal(head.lines.join(" "),title);
});

test("Xarici nitq aralığı boşdursa yenidən dinlənir, yarımçıq yazı montaja keçmir",async()=>{
  for (const duzeldi of [true,false]) {
    let n=0;
    const a=boruOrtaq(tmp(),{env:{VIDEO_V2_CANLI:"1"},
      yaz:()=>({audio:true,dil:"en",soz:4,bos_xarici:++n===2 && duzeldi?0:1,
        hisseler:[{b:0,s:1,m:"We started"},{b:2,s:3,m:"We finished"}]}),
      yoxla:()=>({uygun:true,altyazi:[{b:0,s:1,m:"Başladıq."},{b:2,s:3,m:"Bitirdik."}]})});
    await a.hesabat;
    assert.equal(n,2);
    assert.equal(a.posts.length,duzeldi?1:0,a.log.join("\n"));
  }
});

test("təsdiq seçimində sahib ayrıdır, basketbol həddi uğurlu təklifdən yeddi gündür",()=>{
  const V=require("../.github/scripts/v2/movzu.cjs"), H=require("../.github/scripts/v2/hal.cjs"), state=H.bos(), now=Date.now();
  for(const x of [{title:"Pişik balası"},{text:"A funny kitten"},{title:"Ronaldo qol vurdu"},{sehneNovu:"futbol"},{sehneNovu:"pisik"}]){
    assert.equal(V.uygun(x,state,now),false);
    assert.equal(V.uygun({...x,sahib:true},state,now),true);
  }
  const x={title:"NBA highlight"};
  assert.ok(V.uygun(x,state,now));
  V.teklifler(state,x,now);
  const remote=H.bos();
  H.birlesdir(remote,state);
  assert.equal(V.uygun({sehneNovu:"basketbol"},remote,now+7*86400000-1),false);
  assert.equal(V.uygun(x,remote,now+7*86400000),true);
  assert.equal(V.uygun({...x,sahib:true},remote,now),true);
});

test("Instagram seçimində öz Reels baxışları səhifə-səhifə yığılır, xəbər və sahib əvvəl qalır",async()=>{
  const IG=require("../.github/scripts/v2/ig-baxis.cjs"), V=require("../.github/scripts/v2/movzu.cjs");
  const state={},now=Date.now(),env={FB_PAGE_TOKEN:"test-key",FB_PAGE_ID:"123456"};
  const fetch=async url=>{
    if(!url.includes("/media?"))return Response.json({instagram_business_account:{id:"1234567"}});
    const next=url.includes("after=");
    const data=["Avtomobil","Ailə","Yemək","Futbol","Pişik"].map((caption,i)=>({
      id:String(123456+i+(next?10:0)),media_product_type:"REELS",caption,
      timestamp:new Date(now-86400000*3).toISOString(),insights:{data:[{name:"views",values:[{value:i?500:8000}]}]}
    }));
    return Response.json({data,paging:next?{}:{next:"page",cursors:{after:"two"}}});
  };
  await IG.yenile(state,{env,fetch,now});
  await IG.yenile(state,{env,fetch,now:now+600000});
  assert.equal(state.igBaxis.say,10);
  assert.ok(state.igBaxis.bal.avtomobil>0);
  assert.equal(state.igBaxis.bal.pisik,undefined);
  assert.ok(!JSON.stringify(state).includes("test-key"));
  const items=[{title:"Yemək"},{title:"Avtomobil"},{title:"Bakı",az:true},{title:"Sahib",sahib:true}];
  assert.deepEqual(V.sira(items,state,now,x=>!!x.az).map(x=>x.title),["Sahib","Bakı","Avtomobil","Yemək"]);
});

test("Reels sahəsi alınmasa tək-tək oxuyur, Meta yükündə dayanır", async()=>{
  const IG=require("../.github/scripts/v2/ig-baxis.cjs");
  const now=Date.now(),state={},env={FB_PAGE_TOKEN:"test-key",FB_PAGE_ID:"123456"};
  let call=0;
  const fetch=async url=>{
    call++;
    if(url.includes("insights.metric"))return Response.json({error:{code:100}},{status:400});
    if(url.includes("/insights?"))return Response.json({data:[{name:"views",values:[{value:222}]}]});
    if(!url.includes("/media?"))return Response.json({instagram_business_account:{id:"1234567"}});
    return Response.json({data:[{id:"200019",media_product_type:"REELS",caption:"Bunu gördünüzmü?\nDağ mənzərəsi #Futbol",timestamp:new Date(now-90000000).toISOString()}]});
  };
  await IG.yenile(state,{env,fetch,now});
  assert.equal(call,4);
  assert.equal(state.igBaxis.umum,222);
  assert.deepEqual(state.igBaxis.orta.tebiet,[1,222]);
  await IG.yenile({hu:{p:76,t:now/1000}},{env,fetch,now});
  assert.equal(call,4);
});

test("Instagram başlığı və mənbə izahındakı mövzular eyni kateqoriyaya düşür",()=>{
  const V=require("../.github/scripts/v2/movzu.cjs");
  for(const [q,title,text] of [
    ["texnologiya","Dördayaqlı robot pilləkənə qalxdı","New technology"],
    ["heyvan","Şahdağ Milli Parkında zubr görülüb","A wildlife encounter"],
    ["aile","Qızına sürpriz etdi","Father surprises daughter"],
    ["hadise","Küçəni su basdı","Flood near the city"],
    ["basketbol","10 ötürmə və 5 ribaund","NBA highlights"],
    ["futbol","Avropa Liqasında rabona fəndi","Champions League highlights"]
  ]) {
    assert.equal(V.istiqamet({title}),q);
    assert.equal(V.istiqamet({text}),q);
  }
});

test("İmzalı futbol tapşırığı xüsusi hərfsiz başlıqla montaja və paylaşım mətninə keçir",async()=>{
  const title="Dabanla vurulan qollar";
  let hazir, meta;
  const a=boruOrtaq(tmp(),{env:{VIDEO_V2_CANLI:"1"},duration:92.067,
    namized:[xeber({nov:"sahib",sahib:true,sahibBot:1,_sahibImzali:true,_tgBasliq:title,
      hesab:"goaltimemedia",text:"When players score a fantastic goals",title:""})],
    hokm:{red:"",sehneNovu:"futbol",idman:true,ortuk:[],basliq:"Futbolçular qol vurdu"},
    yaz:()=>assert.fail("idmanda tərcümə olmur"),yoxla:()=>assert.fail("sahibin başlığı dəyişmir"),
    render:o=>{hazir=o;fs.writeFileSync(o.out,"test");return {ok:true};},
    paylas:async(file,x)=>{meta=require("../.github/scripts/v2/paylas.cjs").metaOf(x);return [{net:"facebook"}];}});
  await a.hesabat;
  assert.equal(hazir?.title,title,a.log.join("\n"));
  assert.equal(hazir.trim,0);
  assert.equal(hazir.subs,"");
  assert.equal(Q.yazi(meta),title);
  assert.equal(Q.yazi({title}),title);
  for(const s of ["Qatar yolda qaldı","Yeni yol salınıb","Su basan yollar","Yeni oyun rekordu","Qatar yolda qalib"])
    assert.equal(Q.menaliBasliq(s),true,s);
  for(const s of ["When players score a fantastic goals","Just Nico Paz things","Football highlights","Goller ve aslanlar","Qatar yolda https://example.org"])
    assert.equal(Q.menaliBasliq(s),false,s);
});

test("Sahibin xüsusi hərfsiz azərbaycanca başlığı rədd edilmir",()=>{
  // 2026-12-24: «Nikulinin ilk rolu» dil yoxlamasından keçmədi.
  for(const s of ["Nikulinin ilk rolu","Yuri Nikulinin ilk rolu","Polis avtomobili","Ronaldonun klubu","Kinoda ilk rol"])
    assert.equal(Q.menaliBasliq(s),true,s);
  for(const s of ["The first role of Nikulin","Primer papel de Nikulin","Best goals","Son dakika haberleri","Istanbulda deprem oldu",
    "Real Madrid Barcelona","Super Bowl final","Yuri Nikulin","Первая роль Никулина"])
    assert.equal(Q.menaliBasliq(s),false,s);
});

test("Uzun başlıqda nəticə, istinad və son söz həmişə blokda qalır",()=>{
  const V=require("../.github/scripts/video-xeber.cjs");
  const title="Yəmənin üsyançı hərəkatı Səudiyyə Ərəbistanındakı enerji infrastrukturu obyektlərinə zərbələr endirdiyini açıqlayıb.";
  for(const s of [title,"Bu qərarın gələn il qüvvəyə minəcəyi barədə məlumatı nazirlik təkzib edib.", "Sınaq zamanı avtomobilin sürəti saatda 240 kilometrə çatıb."]) {
    const head=V.sabitBasliq(s);
    assert.equal(head.lines.join(" "),s);
    assert.ok(head.lines.every(t=>V.textWidth(t,head.size,"black")<=V.SABIT.right-V.SABIT.textX-24));
    const b=V.blok({head,sabitBlok:V.SABIT});
    assert.ok(b.headTop>=b.logoY+V.LF.logoH);
    assert.ok(b.headTop+(head.lines.length-1)*Math.round(head.size*V.HEAD_LH)+Math.round(1.17*head.size)<b.lineY);
  }
  const long=title+" Bu barədə digər tərəfin hələ açıqlama vermədiyi bildirilib.";
  assert.equal(Y.tehlukesizlikOxu({red:"",ortuk:[],basliq:long}).basliq,"");
  assert.equal(V.sabitBasliq(title.repeat(6)),null);
});

// 24 dekabr, tg-xqazeti/43294: mənbənin 🇦🇿 bayrağı canlı videonun başlığında
// iki boş qutu kimi çıxdı.
test("Emoji və bayraq ekrandakı başlığa düşmür, söz və işarələr dəyişmir",()=>{
  const V=require("../.github/scripts/video-xeber.cjs"), yaz=s=>V.sabitBasliq(s)?.lines.join(" ") ?? null;
  assert.equal(yaz("🇦🇿 XİN-də ilin yekunlarına dair mətbuat konfransı başladı"),"XİN-də ilin yekunlarına dair mətbuat konfransı başladı");
  assert.equal(yaz("🔴⚡️Bakıda ❗️ yanğın 1️⃣ 🔥"),"Bakıda yanğın 1");
  assert.equal(yaz("Yanğın 👩‍🚒 söndürüldü 👍🏽, xəsarət alan yoxdur 🏴󠁧󠁢󠁥󠁮󠁧󠁿."),"Yanğın söndürüldü, xəsarət alan yoxdur.");
  for (const s of ["© 2026 ™ №5 – «söz» 20°C + ½ ₼","Hesab 5:3 oldu","Qarabağ* #1 @ad 24/7"]) assert.equal(yaz(s),s);
  assert.equal(yaz("🔥🔥"),null);
});

test("Sahibin çığırtılı videosu orijinal səslə gedir, həqiqi nitq təsdiqlənmədən altyazı uydurulmur",async()=>{
  const qisqiriq=()=>({audio:true,dil:"en",dil_p:.41,soz:1,bos_xarici:1,
    xarici_aralar:[[0.4,3.2],[3.6,4]],hisseler:[{b:1,s:1.4,m:"Ah"}]});
  const subs=[];
  const sahib=boruOrtaq(tmp(),{env:{VIDEO_V2_CANLI:"1"},duration:4,
    namized:[xeber({sahib:true,sahibBot:1,nov:"sahib",title:"Yelləncək və karusel bir yerdə",text:"Yelləncək və karusel bir yerdə"})],
    yaz:qisqiriq, nitqNovu:async()=>"",
    render:({out,subs:s})=>{ subs.push(s||""); fs.writeFileSync(out,Buffer.alloc(64)); return {ok:true}; }});
  await sahib.hesabat;
  assert.equal(sahib.posts.length,1,sahib.log.join("\n"));
  assert.deepEqual(subs,[""]);
  const yad=boruOrtaq(tmp(),{env:{VIDEO_V2_CANLI:"1"},yaz:qisqiriq,nitqNovu:async()=>""});
  await yad.hesabat;
  assert.equal(yad.posts.length,0,yad.log.join("\n"));
  const nitq=boruOrtaq(tmp(),{env:{VIDEO_V2_CANLI:"1"},duration:4,
    namized:[xeber({sahib:true,sahibBot:1,nov:"sahib"})],
    yaz:qisqiriq, nitqNovu:async()=>"Hold the rope",
    replikaDinle:async()=>({audio:true,dil:"en",soz:3,bos_xarici:0,xarici_aralar:[[0.4,3.2],[3.6,4]],
      hisseler:[{b:0.4,s:3.2,m:"Hold the rope"},{b:3.6,s:4,m:"Now"}] }),
    yoxla:()=>({uygun:true,altyazi:[{b:0.4,s:3.2,m:"İpi tutun."},{b:3.6,s:4,m:"İndi."}]})});
  await nitq.hesabat;
  assert.equal(nitq.posts.length,1,nitq.log.join("\n"));
  const yarim=boruOrtaq(tmp(),{env:{VIDEO_V2_CANLI:"1"},
    namized:[xeber({sahib:true,sahibBot:1,nov:"sahib"})],
    yaz:qisqiriq, nitqNovu:async()=>"Hold the rope", replikaDinle:async()=>null});
  await yarim.hesabat;
  assert.equal(yarim.posts.length,0,yarim.log.join("\n"));
});

test("Sahibin videosunda ikinci dinləmə xətası və itən son söz montaja keçmir",async()=>{
  for (const xeta of [true,false]) {
    let n=0;
    const a=boruOrtaq(tmp(),{env:{VIDEO_V2_CANLI:"1",KINO_DINLE_QOVLUQ:"/model"},
      namized:[xeber({sahib:true,sahibBot:1,nov:"sahib"})],
      yaz:(_,{env})=>{
        n++;
        const y={audio:true,dil:"en",soz:5,hisseler:[{b:0,s:1,m:"Do not open the door."}]};
        if (n===1) {
          assert.equal(env.YAZI_DEQIQ_QOVLUQ,"/model");
          return {...y,xarici_aralar:[[0,1],[3,4]],bos_xarici:1};
        }
        assert.equal(env.YAZI_MODEL,"large-v3-turbo");
        if (xeta) throw Error("Səs oxunmadı");
        return y;
      },
      yoxla:()=>({uygun:true,altyazi:[{b:0,s:1,m:"Qapını açmayın."}]})});
    await a.hesabat;
    assert.equal(n,2);
    assert.equal(a.posts.length,0);
    assert.equal(a.onizle.length,0);
  }
});

test("Mənbənin qısa müqayisəsini kadr modeli boş saysa da, Telegram və avtomatik seçimdə başlıq itmir",async()=>{
  const src="99 Dribbling, 0 Finishing Moments in Football. 💀";
  const duz="Futbolda driblinq — 99, son zərbə — 0";
  const sehv="Futbol oyunlarında driblinq və qol epizodlarından görüntülər";
  for (const [sahib,text,title] of [[true,src,duz],[false,"Bakıda keçirilən sınaqda 5 cəhddən 0 uğurlu nəticə","Bakıda keçirilən sınaqda 5 cəhddən 0 uğurlu nəticə"]]) {
    const msg=[], render=[];
    const x=sahib ? M.sahibAday({id:"912345678",a:"Source",u:"https://video.twimg.com/a.mp4",src:text,gelib:new Date(NOW).toISOString()})
      : xeber({text,title:text});
    const r=boruOrtaq(tmp(),{env:{VIDEO_V2_CANLI:"1"},namized:[x],
      hokm:{red:"",basliq:sahib?sehv:"Bakıda yeni yarış keçirildi",menbeHal:"bos",azXeber:true,ortuk:[]},
      yoxla:m=>{
        msg.push(m);
        assert.equal(m.menbeEsas,true);
        return Y.sorgu(Y.YOXLA+JSON.stringify(m),["olmayan.jpg"],{gemini:async parts=>{
          assert.equal(parts.length,1);
          assert.ok(!parts[0].text.includes(sehv));
          const data=JSON.parse(parts[0].text.split("\n").at(-1));
          assert.equal(data.metn,text.replace(" 💀",""));
          return JSON.stringify({dil:sahib?"digər":"az",duzelis:msg.length===1?sehv:duz,altyazi:[]});
        }});
      },
      render:o=>{render.push(o.title);fs.writeFileSync(o.out,Buffer.alloc(64));return {ok:true};}});
    await r.hesabat;
    assert.equal(msg.length,sahib?2:1,r.log.join("\n"));
    assert.deepEqual(render,[title],r.log.join("\n"));
    assert.equal(r.state.posted[0]?.title,title);
  }
});

test("Kadr fərziyyəsi mənbəni əvəz etmir, mənbə ziddiyyəti qüvvədədir",async()=>{
  for (const hal of ["bos","zidd"]) {
    const r=boruOrtaq(tmp(),{env:{VIDEO_V2_CANLI:"1"},
      namized:[xeber({sahib:true,nov:"sahib",text:"All skill, no luck."})],
      hokm:{red:"",menbeHal:hal,basliq:"Oyun zamanı maraqlı hadisə baş verib",ortuk:[]},
      yoxla:()=>({uygun:true})});
    await r.hesabat;
    assert.equal(r.posts.length,0);
    assert.equal(r.onizle.length,0);
  }
});

test("Təsdiqli yerli xəbərdə mühit səsi yenidən dinlənir, qeyri-müəyyən səs buraxılmır",async()=>{
  for(const cavab of ["",null,"Hold the rope"]){
    let yoxla=0;
    const r=boruOrtaq(tmp(),{env:{VIDEO_V2_CANLI:"1",VIDEO_YERLI_XEBER:"1"},duration:4,
      yaz:()=>({audio:true,dil:"en",dil_p:.41,soz:1,bos_xarici:1,
        xarici_aralar:[[0.4,3.2],[3.6,4]],hisseler:[{b:1,s:1.4,m:"Ah"}]}),
      nitqNovu:async()=>{yoxla++;return cavab;},replikaDinle:async()=>null});
    await r.hesabat;
    assert.equal(yoxla,1,r.log.join("\n"));
    assert.equal(r.posts.length,cavab===""?1:0,r.log.join("\n"));
  }
});
