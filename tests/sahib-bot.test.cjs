// Sahibin Telegram əmrləri (.github/scripts/sahib-bot.cjs; koordinator, 2026-12-06): link → sahibin bot növbəsi, ekran şəkli → Gemini +
// Videolentin siyahıları, sərbəst mətn → «[sahib] …» issue, /men → chat nömrəsi. Saat dondurulub (NOW), şəbəkə saxtadır.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"), os = require("node:os"), path = require("node:path");
const root = path.join(__dirname, "..");
const SB = require("../.github/scripts/sahib-bot.cjs");
const I = require("../.github/scripts/izle.cjs");
const VD = require("../.github/scripts/video-dunya.cjs");
const { loadApp } = require("../.github/scripts/topics.cjs");
const app = loadApp(root);

const NOW = Date.parse("2026-12-06T10:00:00Z");
const SAHIB = "111";
const ENV = { SAHIB_TELEGRAM: SAHIB, GH_TOKEN: "gh-test", GITHUB_REPOSITORY: "8ulduz/8ulduz", GEMINI_API_KEY: "g-test", SAHIB_TARIXCE: "0", SAHIB_X_YAT_MS: "0" };
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "sahib-bot-"));
// Video işinin növbə qeydləri: repodakı siyahının hamısı paylaşılıb — botun elementi 1-ci olur.
const SV = path.join(tmp, "state.json");
fs.writeFileSync(SV, JSON.stringify({ sq: Object.fromEntries(JSON.parse(fs.readFileSync(path.join(root, ".github/video-sahib.json"), "utf8")).items.map(x => [x.id, { s: 1, t: NOW / 1000 - 3600 }])) }));

const msg = (chat, text, extra = {}) => ({ update_id: 1, message: { message_id: Math.floor(Math.random() * 1e9), chat: { id: Number(chat), type: "private" }, text, ...extra } });
const res = (body, status = 200) => ({ ok: status < 300, status, json: async () => body, arrayBuffer: async () => Buffer.from("şəkil") });
const MP4 = "https://video.twimg.com/amplify_video/1/vid/avc1/480x852/aaaa.mp4?tag=21";
const tweet = (o = {}) => ({ tweet: { author: { screen_name: "SomeUser", name: "Some User" }, text: "A firefighter rescues a cat from a burning building in Ohio while neighbours applaud the rescue", created_timestamp: NOW / 1000 - 7200, views: 50000,
  media: { videos: [{ duration: 42, formats: [{ container: "mp4", bitrate: 832000, url: MP4 }, { container: "mp4", bitrate: 2176000, url: "https://video.twimg.com/amplify_video/1/vid/avc1/720x1280/bbbb.mp4" }] }] }, ...o } });
const F1 = { id: "2129557720051187738", a: "F1", n: "Formula 1", m: "idman", u: "https://video.twimg.com/amplify_video/2129551614235017216/vid/avc1/640x360/qya0NfHt3FGOKrYa.mp4?tag=29", t: "2026-12-06T08:45:00+00:00", v: 39649, c: "Formula 1 pilotlarının Abu Dabi Qran-prisində çəkilmiş xatirə fotosu." };
test("Təsdiq yalnız sahibin bu botun öz videosuna cavabı ilə və bir dəfə işləyir", async () => {
  const sent = [], ctx = ctxOf({env:{TELEGRAM_BOT_TOKEN:"1234:test"}, fetch:async (u,o)=>{
    sent.push([u,JSON.parse(o.body)]);
    return res({},204);
  }});
  const q = {video:{file_id:"test",duration:45},date:NOW/1000,caption:"Baxış\n8U#1234567890."+"a".repeat(64),from:{id:1234,is_bot:true},chat:{id:111}};
  const send = (p,who=111,text="Təsdiq")=>SB.isle(msg(who,text,{from:{id:who},reply_to_message:p}),ctx);
  await send(undefined);
  await send({...q,from:{id:111}});
  await send({...q,forward_origin:{}});
  await send({...q,date:q.date-72*3600});
  await send(q,222);
  assert.equal(sent.length,0);
  const old={...q,video:undefined,caption:undefined,text:q.caption};
  assert.match((await send(old))[0].text,/Hələ təsdiq verilməyib/);
  assert.equal(sent.length,1);
  assert.ok(sent.pop()[0].endsWith("/video-baxis.yml/dispatches"));
  await send({...q,caption:q.caption+"."+(NOW-1000)});
  assert.equal(sent.length,0);
  await send(q,111,"/bax");
  assert.ok(sent.pop()[0].endsWith("/video-baxis.yml/dispatches"));
  assert.match((await send(q))[0].text,/Təsdiq alındı/);
  await send(q,111,"/tesdiq");
  assert.equal(sent.length,1);
  assert.ok(sent[0][0].endsWith("/video-yeniden.yml/dispatches"));
  assert.deepEqual(sent[0][1],{ref:"main",inputs:{run_id:"1234567890",sebeke:"hamisi",tesdiq:"a".repeat(64),sonra:"true"}});
});
const DIGER = { id: "2129557720051180000", a: "NBA", n: "NBA", m: "idman", u: MP4, t: "2026-12-06T08:00:00+00:00", v: 120000, c: "Basketbolçu son saniyədə meydançanın ortasından atışla qalibiyyət qazandırıb." };

// Saxta şəbəkə: { url → cavab } qaydaları; çağırışlar yazılır.
function saxta(rules) {
  const calls = [];
  const f = async (url, opt = {}) => {
    calls.push({ url: String(url), opt });
    for (const [re, fn] of rules) if (re.test(String(url))) return fn(url, opt);
    return res({}, 404);
  };
  return { f, calls };
}
function saxtaNovbe() {
  return { data: SB.bosNovbe(), tip: "", yazi: 0,
    oxu() { return { tip: this.tip, data: JSON.parse(JSON.stringify(this.data)) }; },
    yaz(d, tip) { if (tip !== this.tip) return false; this.data = d; this.tip = `t${++this.yazi}`; return true; } };
}
// gonder: bot işinin dispatch-ı; saxtası sirrsiz yazan işi (sahib-novbe.yml → novbeYaz) eyni anda təqlid edir (yazici: false — yazmır).
test("Təcili cavabı eyni videonu qabağa çəkir, məhdudiyyət və vaxt saxlanır", async () => {
  const nv = saxtaNovbe(), ctx = ctxOf({ novbe: nv, fetch: saxta([]).f });
  nv.data.items = [F1, DIGER];
  const old = msg(SAHIB, "https://x.com/NBA/status/" + DIGER.id).message;
  const reply = { reply_to_message: old };
  assert.deepEqual(await SB.isle(msg(222, "/tecili", reply), ctx), []);
  assert.match((await SB.isle(msg(SAHIB, "təcili"), ctx))[0].text, /link/);
  assert.equal(nv.yazi, 0);
  assert.match((await SB.isle(msg(SAHIB, "TƏCİLİ", reply), ctx))[0].text, /⚡/);
  assert.equal(nv.data.items.length, 2);
  assert.match((await SB.isle(msg(SAHIB, "/novbe"), ctx))[0].text, /1\. ⚡ @NBA/);
  const f = path.join(tmp, "urgent.json"), env = { SAHIB_BOT_FAYL: f, GH_TOKEN: "test", GITHUB_REPOSITORY: "8ulduz/8ulduz" };
  const SVid = require("../.github/scripts/sosial-video.cjs");
  await SVid.sahibYenile(env, async () => res(nv.data), () => {});
  await SVid.sahibYenile(env, async () => res({},503), () => {});
  const items = VD.sahibOxu(VD.SAHIB, { env }).filter(x => [DIGER.id,F1.id].includes(x.id));
  assert.equal(VD.sahibNovbe({}, NOW, { items }).item.id, DIGER.id);
  const state = SVid.readState(path.join(tmp,"none.json"), NOW);
  const x = await SVid.sec({ state, articles: [], now: NOW, dir: tmp, log: () => {}, fetch: saxta([]).f,
    env: { ...env, VIDEO_ACAR:"1", VIDEO_XEBER_CANLI:"1", GUNLUK_PLAN:"1" },
    xvideo: async ({ sahib }) => ({ id: VD.xId(sahib.id), tur:"x", title:"Test", sahib:sahib.id }) });
  assert.equal(x?.sahibId, DIGER.id);
  assert.equal(JSON.parse(fs.readFileSync(path.join(tmp, "xeber.json"))).sahibTecili, true);
  const seen = [];
  const next = await SVid.sec({ state: SVid.readState(path.join(tmp,"none.json"), NOW), articles: [], now: NOW, dir: tmp, log: () => {}, fetch: saxta([]).f,
    env: { ...env, VIDEO_ACAR:"1", VIDEO_XEBER_CANLI:"1", GUNLUK_PLAN:"1" },
    xvideo: async ({ sahib }) => {
      seen.push(sahib.id);
      return sahib.id === DIGER.id ? null : { id: VD.xId(sahib.id), tur:"x", title:"Test", sahib:sahib.id };
    } });
  assert.deepEqual(seen, [DIGER.id, F1.id]);
  assert.equal(next?.sahibId, F1.id);
  assert.equal(VD.sahibNovbe({}, NOW+3600000, { items }).item.id, F1.id);
  for (const e of [{s:1},{p:NOW/1000},{n:3}])
    assert.equal(VD.sahibNovbe({sq:{[DIGER.id]:e}}, NOW, { items }).item.id, F1.id);
});

test("Təcili link və şəklin yazısı yalnız öz mesajına aiddir", async () => {
  const nv = saxtaNovbe(), ctx = ctxOf({ novbe: nv, fetch: saxta([[/api\.fxtwitter\.com/, () => res(tweet())], [/reels\.json/, () => res({ items: [] })]]).f });
  const link = "https://x.com/SomeUser/status/2129999999999999999";
  for (const u of [msg(SAHIB, "Təcili: " + link), msg(SAHIB, undefined, { photo:[{}], caption:"/tecili " + link })])
    assert.match((await SB.isle(u, ctx))[0].text, /⚡/);
  assert.equal(nv.data.items.length, 1);
  assert.equal(nv.data.items[0].oncelik, NOW);
  assert.match((await SB.isle(msg(SAHIB, link), ctx))[0].text, /Artıq/);
});

const ctxOf = (o = {}) => {
  const nv = o.novbe || saxtaNovbe(), d = o.dispatch || [];
  return SB.kontekst({ env: { ...ENV, SAHIB_SV_STATE: SV, ...(o.env || {}) }, state: o.state || I.newState(), app, root, token: "tg-test", tg: o.tg || (async () => null),
    fetch: o.fetch, now: o.now || (() => NOW), novbe: nv, log: () => {},
    gonder: async inputs => { d.push(inputs); if (inputs.tur === "novbe" && o.yazici !== false) SB.novbeYaz(nv, JSON.parse(inputs.element), NOW); return true; } });
};

test("sahib-bot: a chat that is not the owner's cannot write to the queue — its link goes to the reader flow; empty SAHIB_TELEGRAM closes owner mode", async () => {
  const link = "https://x.com/SomeUser/status/2129999999999999999";
  assert.equal(SB.ayir(msg(222, link), ENV), null, "başqa chat — oxucu axını");
  assert.equal(SB.ayir(msg(SAHIB, link), { ...ENV, SAHIB_TELEGRAM: "" }), null, "SAHIB_TELEGRAM boşdur — sahib rejimi bağlıdır");
  assert.equal(SB.ayir({ update_id: 1, message: { chat: { id: Number(SAHIB), type: "group" }, text: link } }, ENV), null, "yalnız şəxsi söhbət");
  const nv = saxtaNovbe(), s = saxta([]);
  assert.deepEqual(await SB.isle(msg(222, link), ctxOf({ fetch: s.f, novbe: nv })), []);
  assert.deepEqual(await SB.isle(msg(SAHIB, link), ctxOf({ fetch: s.f, novbe: nv, env: { SAHIB_TELEGRAM: "" } })), []);
  assert.equal(nv.yazi, 0, "növbəyə heç nə yazılmadı");
  assert.equal(s.calls.length, 0, "şəbəkə sorğusu yoxdur");
  // Başqa chat-ın şəkli də sahib yolu deyil.
  assert.equal(SB.ayir({ update_id: 2, message: { chat: { id: 222, type: "private" }, photo: [{ file_id: "F" }] } }, ENV), null);
});

test("sahib-bot: an X link from the owner goes into the queue with the X writer's mp4 (≤ 1 Mbit/s) and only white-listed fields", async () => {
  const nv = saxtaNovbe(), s = saxta([[/api\.fxtwitter\.com\/SomeUser\/status\/2129999999999999999/, () => res(tweet())], [/reels\.json/, () => res({ items: [] })]]);
  const ctx = ctxOf({ fetch: s.f, novbe: nv });
  let out = await SB.isle(msg(SAHIB, "bunu paylaş https://x.com/SomeUser/status/2129999999999999999?s=20"), ctx);
  assert.equal(out.length, 1); assert.equal(out[0].chat_id, SAHIB);
  assert.match(out[0].text, /^✅ Növbəyə düşdü \(1-ci\): @SomeUser/);
  const it = nv.data.items[0];
  assert.equal(nv.data.items.length, 1);
  assert.deepEqual({ id: it.id, a: it.a, u: it.u, dur: it.dur, fx: it.fx, bot: it.bot, m: it.m, link: it.link, gelib: it.gelib },
    { id: "2129999999999999999", a: "SomeUser", u: MP4, dur: 42, fx: 1, bot: 1, m: "maraqli", link: "https://x.com/SomeUser/status/2129999999999999999", gelib: new Date(NOW).toISOString() });
  assert.match(it.src, /firefighter rescues a cat/);
  for (const k of Object.keys(it)) assert.ok([...SB.SAHELER, "bot"].includes(k), `ağ siyahıda olmayan sahə: ${k}`);
  assert.ok(!JSON.stringify(nv.data).includes(SAHIB), "chat nömrəsi növbə faylında yoxdur");
  // Eyni link ikinci dəfə — təkrar yazılmır.
  out = await SB.isle(msg(SAHIB, "https://twitter.com/SomeUser/status/2129999999999999999"), ctx);
  assert.match(out[0].text, /^ℹ️ Artıq növbədədir \(1-ci\)/); assert.equal(nv.yazi, 1);
});

test("sahib-bot: the gates do not soften — 3-minute rule, red line 2, blood words, YouTube/TikTok players and unlisted Telegram channels are refused", async () => {
  const nv = saxtaNovbe();
  const fx = t => saxta([[/api\.fxtwitter\.com/, () => res(t)], [/reels\.json/, () => res({ items: [] })]]).f;
  let out = await SB.isle(msg(SAHIB, "https://x.com/SomeUser/status/2129999999999999991"), ctxOf({ fetch: fx(tweet({ media: { videos: [{ duration: 200, formats: [{ container: "mp4", bitrate: 832000, url: MP4 }] }] } })), novbe: nv }));
  assert.deepEqual(out, []);
  // Qırmızı xətt 2 — müxalifət mənbəyi sahibin göndərdiyində də rədd (sahib, 2026-12-11: yalnız rəhbərlik mövzusuna istisna verildi).
  out = await SB.isle(msg(SAHIB, "https://x.com/SomeUser/status/2129999999999999992"), ctxOf({ fetch: fx(tweet({ author: { screen_name: "RadioAzadliq", name: "Radio Azadlıq" }, text: "Bakıda keçirilən aksiya barədə müxbirimiz ətraflı məlumat verir, görüntüləri təqdim edirik" })), novbe: nv }));
  assert.deepEqual(out, []);
  out = await SB.isle(msg(SAHIB, "https://x.com/SomeUser/status/2129999999999999993"), ctxOf({ fetch: fx(tweet({ text: "Qəzadan sonra yolda cəsəd və qanlı maşın görünür, polis ərazini bağlayıb" })), novbe: nv }));
  assert.deepEqual(out, []);
  out = await SB.isle(msg(SAHIB, "https://www.youtube.com/watch?v=abc https://vm.tiktok.com/xyz"), ctxOf({ fetch: fx({}), novbe: nv }));
  assert.match(out[0].text, /Linkini göndərin/);
  out = await SB.isle(msg(SAHIB, "https://t.me/namelumkanal1/55"), ctxOf({ fetch: fx({}), novbe: nv }));
  assert.deepEqual(out, []);
  out = await SB.isle(msg(SAHIB, "https://www.instagram.com/someoneelse/reel/C0dEfGhIjK/"), ctxOf({ fetch: fx({}), novbe: nv }));
  assert.deepEqual(out, []);
  assert.equal(nv.yazi, 0, "heç biri növbəyə düşmədi");
  // Siyahıdakı kanal — kanal elementi (sosial-video kanal yolu ilə, bütün qapılarla).
  out = await SB.isle(msg(SAHIB, "https://t.me/oxuaze/201842"), ctxOf({ fetch: fx({}), novbe: nv }));
  assert.match(out[0].text, /Növbəyə düşdü/);
  assert.deepEqual(nv.data.items.map(x => [x.id, x.tur, x.link]), [["tg-oxuaze-201842", "kanal", "https://t.me/oxuaze/201842"]]);
  // Fayldakı qapı sahələri (bot yolu ilə) atılır.
  const t = SB.elementTemiz({ id: "2129999999999999999", a: "A", u: MP4, sahibIcaze: true, dayan: "x", tekrar: "2026-12-06T00:00:00Z", danisiq: false, kadrCumle: "x", tr: false });
  assert.deepEqual(Object.keys(t).sort(), ["a", "bot", "id", "u"]);
});

test("sahib-bot: a Videolent screenshot — Gemini reads account, caption and views (one request), the video is found in the live list and queued", async () => {
  const nv = saxtaNovbe(), tgCalls = [];
  const s = saxta([
    [/api\.telegram\.org\/file\/bottg-test\/photos\/f\.jpg/, () => res({})],
    [/generativelanguage/, () => res({ candidates: [{ content: { parts: [{ text: JSON.stringify({ ekran: "videolent", hesab: "Formula 1", istifadeci: "", izah: "Formula 1 pilotlarının Abu Dabi Qran-prisində çəkilmiş xatirə…", baxis: "39 min baxış", metn: "", izah_az: "", tesvir: "" }) }] } }] })],
    [/raw\.githubusercontent\.com\/8ulduz\/8ulduz\/live\/m\//, () => res({ items: [DIGER, F1] })],
    [/api\.fxtwitter\.com\/F1\/status\/2129557720051187738/, () => res(tweet({ author: { screen_name: "F1", name: "Formula 1" }, text: "Class photo in Abu Dhabi", media: { videos: [{ duration: 31, formats: [{ container: "mp4", bitrate: 950000, url: F1.u }] }] } }))],
  ]);
  const tg = async m => { tgCalls.push(m); return m.method === "getFile" ? { ok: true, result: { file_path: "photos/f.jpg" } } : null; };
  const photo = { photo: [{ file_id: "small", width: 90, height: 160, file_size: 2000 }, { file_id: "big", width: 1080, height: 1920, file_size: 210000 }] };
  assert.equal(SB.ayir(msg(SAHIB, undefined, photo), ENV), "sahib");
  const ctx = ctxOf({ fetch: s.f, novbe: nv, tg });
  const out = await SB.isle(msg(SAHIB, undefined, photo), ctx);
  assert.equal(tgCalls[0].file_id, "big", "ən böyük ölçü");
  assert.equal(s.calls.filter(c => /generativelanguage/.test(c.url)).length, 1, "bir Gemini sorğusu");
  assert.match(out[0].text, /^✅ Növbəyə düşdü \(1-ci\): @F1 — Formula 1 pilotlarının/);
  assert.match(out[0].text, /Ekran şəklindən tapıldı: Videolentin canlı siyahısı/);
  const it = nv.data.items[0];
  assert.equal(it.id, F1.id); assert.equal(it.c, F1.c, "izah Videolentdən (bizim yoxladığımız)"); assert.equal(it.fx, undefined); assert.equal(it.dur, 31);
});

test("sahib-bot: a screenshot that is not in any list asks for the link; Gemini makes at most 2 requests per screenshot", async () => {
  const s = saxta([
    [/api\.telegram\.org\/file\//, () => res({})],
    [/generativelanguage/, () => res({}, 503)],
  ]);
  const tg = async m => (m.method === "getFile" ? { ok: true, result: { file_path: "photos/f.jpg" } } : null);
  let out = await SB.isle(msg(SAHIB, undefined, { photo: [{ file_id: "big", width: 1080, height: 1920 }] }), ctxOf({ fetch: s.f, tg }));
  assert.equal(s.calls.filter(c => /generativelanguage/.test(c.url)).length, 2, "ən çox 2 sorğu");
  assert.match(out[0].text, /Linkini göndərin \(X-də: Paylaş → Linki kopyala\)/);
  const s2 = saxta([
    [/api\.telegram\.org\/file\//, () => res({})],
    [/generativelanguage/, () => res({ candidates: [{ content: { parts: [{ text: JSON.stringify({ ekran: "x", hesab: "Bilinməyən Hesab", istifadeci: "bilinmeyen", metn: "Something happened somewhere", izah_az: "Haradasa nəsə baş verib", baxis: "1.2M views" }) }] } }] })],
    [/reels\.json/, () => res({ items: [DIGER, F1] })],
  ]);
  out = await SB.isle(msg(SAHIB, undefined, { photo: [{ file_id: "big", width: 1080, height: 1920 }] }), ctxOf({ fetch: s2.f, tg }));
  assert.match(out[0].text, /^🔎 Tapılmadı .*Linkini göndərin \(X-də: Paylaş → Linki kopyala\)\./s);
});

test("sahib-bot: the owner's free text becomes a «[sahib] …» GitHub issue with the full text and no chat number (via the secretless writer)", async () => {
  const d = [], s = saxta([]);
  const text = "Videolarda səs çox zəifdir.\nAxşam xəbərlərində də belə idi, düzəldin.";
  const out = await SB.isle(msg(SAHIB, text), ctxOf({ fetch: s.f, dispatch: d }));
  assert.match(out[0].text, /^📝 Qeyd edildi, amma bot bunu özü icra edə bilmir\. .*linki/s);
  assert.ok(!/koordinator/.test(out[0].text), "stop olunmuş koordinatora yönləndirmə yoxdur");
  assert.equal(s.calls.length, 0, "bot işi özü issue açmır");
  assert.equal(d.length, 1); assert.equal(d[0].tur, "issue");
  assert.equal(d[0].basliq, "[sahib] Videolarda səs çox zəifdir.");
  assert.ok(d[0].metn.startsWith(text), "mətn tam");
  assert.ok(!d[0].metn.includes(SAHIB) && !d[0].basliq.includes(SAHIB), "chat nömrəsi issue-da yoxdur");
  // Yazan iş: başlıq həmişə «[sahib] » ilə, mətn olduğu kimi.
  const g = saxta([[/api\.github\.com\/repos\/8ulduz\/8ulduz\/issues$/, () => res({ number: 77 }, 201)]]);
  assert.equal(await SB.issueYarat({ GH_TOKEN: "gh", GITHUB_REPOSITORY: "8ulduz/8ulduz" }, d[0].basliq, d[0].metn, g.f), 77);
  assert.equal(await SB.issueYarat({ GH_TOKEN: "gh" }, "başqa başlıq", "x", g.f), 77);
  const b = g.calls.map(c => JSON.parse(c.opt.body));
  assert.deepEqual(b.map(x => x.title), ["[sahib] Videolarda səs çox zəifdir.", "[sahib] başqa başlıq"]);
  assert.equal(b[0].body, d[0].metn); assert.equal(g.calls[0].opt.method, "POST");
  // Eyni mesaj ikinci dəfə gəlsə (bot düşüb yenidən alsa) issue təkrarlanmır.
  const ctx = ctxOf({ fetch: s.f, dispatch: d }), m = msg(SAHIB, "Başlıqlar çox uzundur");
  await SB.isle(m, ctx); assert.deepEqual(await SB.isle(m, ctx), []);
  assert.equal(d.length, 2);
});

test("Yarımçıq təcili yazı sessiya dəyişəndə bərpa olunur, ikinci nüsxə yaranmır", async () => {
  let t = NOW;
  const nv = saxtaNovbe(), dispatch = [], opts = { fetch:saxta([]).f, novbe:nv, now:()=>t, dispatch };
  nv.data.items = [DIGER];
  const c = ctxOf({ ...opts, yazici:false });
  await SB.isle(msg(SAHIB, "/tecili https://x.com/NBA/status/" + DIGER.id), c);
  const d = ctxOf({ ...opts, state:I.newState(JSON.parse(JSON.stringify(c.state))) });
  t += 61000;
  assert.deepEqual(await SB.tesdiq(d), []);
  assert.equal(dispatch.length,2);
  assert.equal(nv.data.items.length,1);
  assert.equal(nv.data.items[0].oncelik,NOW);
  t += 61000;
  await SB.tesdiq(d);
  assert.equal(d.state.sahib.gozle.length,0);
  assert.equal(dispatch.length,2);
});

test("Bot yalnız növbədəki yeni main buraxılışına yer verir", async () => {
  const env = {GH_TOKEN:"test", GITHUB_RUN_ID:"17", GITHUB_REPOSITORY:"8ulduz/8ulduz", GITHUB_SHA:"a"};
  const yoxla = x => I.yeniBot(env, async()=>res({workflow_runs:[{status:"pending",event:"push",id:18,head_branch:"main",head_sha:"b",...x}]}));
  assert.equal(await yoxla({}),true);
  for (const x of [{id:12},{head_sha:"a"},{event:"schedule"},{status:"cancelled"}]) assert.equal(await yoxla(x),false);
});

test("Təcili əmr köhnə texniki rəddi açır, sərt rədd zamanı mesaj göndərmir", async () => {
  const nv = saxtaNovbe(), file = path.join(tmp,"urgent-old.json");
  nv.data.items = [DIGER];
  const cmd = () => msg(SAHIB,"Təcili https://x.com/NBA/status/" + DIGER.id);
  const c = ctxOf({novbe:nv,fetch:saxta([]).f,env:{SAHIB_SV_STATE:file}});
  const qeyd = e => fs.writeFileSync(file,JSON.stringify({sq:{[DIGER.id]:{n:3,t:NOW/1000-100,...e}}}));
  qeyd({qati:1,sebeb:"kadrda qan və ya meyit"});
  assert.deepEqual(await SB.isle(cmd(),c), []);
  assert.equal(nv.yazi,0);
  qeyd({sebeb:"fayl alınmadı"});
  assert.match((await SB.isle(cmd(),c))[0].text,/⚡/);
  assert.equal(nv.yazi,1);
});

test("sahib-bot: a dispatched item that does not reach the branch in 10 minutes is reported to the owner; one that does is not", async () => {
  let t = NOW;
  const nv = saxtaNovbe(), s = saxta([[/api\.fxtwitter\.com/, () => res(tweet())], [/reels\.json/, () => res({ items: [] })]]);
  const ctx = ctxOf({ fetch: s.f, novbe: nv, yazici: false, now: () => t });
  let out = await SB.isle(msg(SAHIB, "https://x.com/SomeUser/status/2129999999999999999"), ctx);
  assert.match(out[0].text, /^✅ Növbəyə düşdü \(1-ci\)/);
  out = await SB.isle(msg(SAHIB, "https://x.com/SomeUser/status/2129999999999999999"), ctx);
  assert.match(out[0].text, /Artıq növbədədir \(1-ci\)/, "göndərilib, budaqda hələ yoxdur — ikinci dəfə göndərilmir");
  t += 61e3; assert.deepEqual(await SB.tesdiq(ctx), [], "hələ gözlənir");
  t += 10 * 60e3;
  out = await SB.tesdiq(ctx);
  assert.equal(out.length, 1); assert.equal(out[0].chat_id, SAHIB);
  assert.match(out[0].text, /^⚠️ Növbəyə yazılmadı: https:\/\/x\.com\/SomeUser\/status\/2129999999999999999/);
  // Yazan iş yazdı — xəbərdarlıq yoxdur.
  const ctx2 = ctxOf({ fetch: s.f, now: () => t });
  await SB.isle(msg(SAHIB, "https://x.com/SomeUser/status/2129999999999999999"), ctx2);
  t += 11 * 60e3;
  assert.deepEqual(await SB.tesdiq(ctx2), []); assert.equal(ctx2.gozle.length, 0);
});

test("sahib-bot: /men answers every user with their own chat number and changes no subscription", async () => {
  const st = I.newState(); st.subs = { 555: ["b_idman"] };
  for (const env of [ENV, { ...ENV, SAHIB_TELEGRAM: "" }]) {
    const u = msg(555, "/men");
    assert.equal(SB.ayir(u, env), "men");
    const out = await SB.isle(u, SB.kontekst({ env, state: st, app, root, fetch: async () => { throw new Error("şəbəkə yoxdur"); }, now: () => NOW, novbe: saxtaNovbe(), log: () => {} }));
    assert.deepEqual(out.map(m => [m.chat_id, m.text]), [["555", "Sizin chat nömrəniz: 555"]]);
  }
  const out = await SB.isle(msg(SAHIB, "/men"), ctxOf({ fetch: async () => res({}) }));
  assert.match(out[0].text, /^Sizin chat nömrəniz: 111\nSahib rejimi açıqdır\.$/);
  assert.deepEqual(I.handle(st, msg(555, "/men"), I.catalog(app)), [], "oxucu axını /men-ə cavab vermir (sahib-bot verir)");
  assert.deepEqual(st.subs, { 555: ["b_idman"] });
});

test("sahib-bot: readers' subscriptions do not change — the owner's messages do not touch them, readers still subscribe by word, owner commands stay in the reader flow", async () => {
  const st = I.newState(), cat = I.catalog(app);
  st.subs = { 7: ["i_fenerbahce"], [SAHIB]: ["b_dunya"] };
  const once = JSON.stringify(st.subs);
  const s = saxta([[/issues$/, () => res({ number: 5 }, 201)], [/api\.fxtwitter\.com/, () => res(tweet())], [/reels\.json/, () => res({ items: [] })]]);
  const ctx = ctxOf({ fetch: s.f, state: st });
  for (const t of ["Pensiya", "https://x.com/SomeUser/status/2129999999999999999"]) { assert.equal(SB.ayir(msg(SAHIB, t), ENV), "sahib"); await SB.isle(msg(SAHIB, t), ctx); }
  assert.equal(JSON.stringify(st.subs), once, "sahibin mesajları abunəyə toxunmur");
  // Oxucu: söz yazır — izle.cjs əvvəlki kimi izləməyə başlayır.
  assert.equal(SB.ayir(msg(9, "Pensiya"), ENV), null);
  assert.match(I.handle(st, msg(9, "Pensiya"), cat)[0].text, /^✅ «Pensiya» izlənir/);
  // Sahibin əmrləri (/izlediklerim, /dayandir) və düymələri oxucu axınındadır.
  assert.equal(SB.ayir(msg(SAHIB, "/izlediklerim"), ENV), null);
  assert.equal(SB.ayir({ update_id: 3, callback_query: { id: "q", data: "stop:b_dunya", message: { chat: { id: Number(SAHIB) } } } }, ENV), null);
  assert.equal(SB.ayir(msg(SAHIB, "/novbe"), ENV), "sahib");
  // İzle-nin vəziyyəti sahib qeydini saxlayır (təkrar emal yoxdur), abunəçiləri dəyişmir.
  const s2 = I.newState(JSON.parse(JSON.stringify(st)));
  assert.deepEqual(s2.subs, st.subs); assert.ok(Array.isArray(s2.sahib.mid) && s2.sahib.mid.length === 2);
});

test("sahib-bot: sosial-video reads the bot queue after the repo list, without gate fields; SAHIB_BOT=0 turns it off", () => {
  const f = path.join(tmp, "bot.json");
  const repo = VD.sahibOxu();
  fs.writeFileSync(f, JSON.stringify({ items: [
    { id: "2129999999999999999", a: "SomeUser", n: "Some User", u: MP4, t: "2026-12-06T08:00:00Z", v: 5, m: "maraqli", fx: 1, src: "A firefighter rescues a cat from a burning building", dur: 42, sahibIcaze: true, dayan: "", danisiq: false, tr: false },
    { ...repo[0], c: "başqa izah", sahibIcaze: true },
    { id: "tg-oxuaze-201842", tur: "kanal", link: "https://t.me/oxuaze/201842" },
    { id: "pis", u: "x" },
  ] }));
  const items = VD.sahibOxu(VD.SAHIB, { env: { SAHIB_BOT_FAYL: f } });
  assert.equal(items.length, repo.length + 2);
  assert.deepEqual(items.slice(0, repo.length), repo, "repodakı siyahı əvvəldə, dəyişməz");
  const bot = items.find(x => x.id === "2129999999999999999");
  assert.equal(bot.bot, 1);
  for (const k of ["sahibIcaze", "dayan", "danisiq", "tr"]) assert.equal(bot[k], undefined, `${k} bot yolu ilə yazılmır`);
  assert.equal(items.find(x => x.id === repo[0].id).c, repo[0].c, "eyni nömrə — repodakı qalır");
  assert.deepEqual(VD.sahibOxu(VD.SAHIB, { env: { SAHIB_BOT_FAYL: f, SAHIB_BOT: "0" } }), repo);
  assert.deepEqual(VD.sahibOxu(VD.SAHIB, { env: {} }), repo);
  // İzahsız element X yoluna paylaşımın mətni ilə gedir (izahı xMetn yazır).
  assert.deepEqual(VD.sahibReels(bot), { id: bot.id, a: "SomeUser", n: "Some User", u: MP4, t: bot.t, v: 5, m: "maraqli", c: undefined, fx: 1, src: bot.src });
  assert.equal(VD.sahibReels(repo[0]).fx, undefined);
});

test("sahib-bot: results go back to the owner — shared with IG/FB links, refused with the reason in plain words; nothing is sent without SAHIB_TELEGRAM", async () => {
  assert.match(SB.sebebDost("X videosu: ötürülür (kadr: qan və ya meyit görünür)"), /^Paylaşılmadı: kadrlarda qan.*İstisna istəsəniz, bildirin\.$/);
  assert.match(SB.sebebDost("kadr: azyaşlının üzü"), /^Paylaşılmadı: .*azyaşlı/);
  assert.match(SB.sebebDost("Qanun layihəsi haqqında"), /^Paylaşılmadı: Qanun/, "«qanun» qan deyil");
  const s = saxta([[/api\.telegram\.org\/bottg\/sendMessage/, () => res({ ok: true })]]);
  const env = { SAHIB_TELEGRAM: SAHIB, TELEGRAM_BOT_TOKEN: "tg" };
  assert.equal(await SB.paylasildi(env, { title: "Yanğınsöndürən pişiyi xilas edib", sourceUrl: "https://x.com/SomeUser/status/1" }, { instagram: "https://www.instagram.com/reel/ABC/", facebook: "https://www.facebook.com/reel/1" }, s.f), true);
  assert.equal(s.calls.length, 0, "paylaşıldı mesajı sahibə getmir");
  assert.equal(SB.getmedi, undefined);
  assert.equal(await SB.bildir({ TELEGRAM_BOT_TOKEN: "tg" }, "x", s.f), false);
  assert.equal(s.calls.length, 0);
});

test("sahib-bot: the queue branch is historyless and written with --force-with-lease (local bare repo)", { skip: !(() => { try { require("node:child_process").execFileSync("git", ["--version"]); return true; } catch { return false; } })() }, () => {
  const { execFileSync } = require("node:child_process");
  const bare = path.join(tmp, "origin.git"), work = path.join(tmp, "work");
  execFileSync("git", ["init", "-q", "--bare", bare]); execFileSync("git", ["init", "-q", work]);
  execFileSync("git", ["-C", work, "remote", "add", "origin", bare]);
  const nv = SB.budaqNovbe(SB.gitRunner(work));
  let r = nv.oxu();
  assert.equal(r.tip, ""); assert.deepEqual(r.data.items, []);
  const d = { ...r.data, items: [{ id: "2129999999999999999", a: "A", u: MP4, bot: 1 }] };
  assert.equal(nv.yaz(d, ""), true);
  r = nv.oxu();
  assert.match(r.tip, /^[0-9a-f]{40}$/); assert.equal(r.data.items[0].id, "2129999999999999999");
  assert.equal(execFileSync("git", ["-C", bare, "rev-list", "--count", SB.BUDAQ], { encoding: "utf8" }).trim(), "1", "valideynsiz commit");
  assert.equal(execFileSync("git", ["-C", bare, "ls-tree", "--name-only", SB.BUDAQ], { encoding: "utf8" }).trim(), "video-sahib.json", "budaqda yalnız növbə faylı");
  // Fərqli məzmun: eyni məzmun eyni saniyədə eyni commit verir və push «up-to-date» olur (lease yoxlanmır).
  const d2 = { ...d, items: [...d.items, { id: "2129999999999999996", a: "D", u: MP4, bot: 1 }] };
  assert.equal(nv.yaz(d2, ""), false, "köhnə uc — yazılmır");
  assert.equal(nv.oxu().tip, r.tip, "budaq dəyişmədi");
  assert.equal(nv.yaz(d, r.tip), true);
  // Yazan işin yolu (novbeYaz): təkrar element yazılmır, ağ siyahıdan keçməyən element atılır, 14 gündən köhnə bot elementi düşür.
  assert.equal(SB.novbeYaz(nv, { id: "2129999999999999999", a: "A", u: MP4 }, NOW), "var");
  assert.equal(SB.novbeYaz(nv, { id: "2129999999999999998", a: "B", u: MP4, gelib: new Date(NOW).toISOString(), sahibIcaze: true }, NOW + 15 * 86400e3), "yazıldı");
  r = nv.oxu();
  assert.deepEqual(r.data.items.map(x => x.id), ["2129999999999999999", "2129999999999999998"], "gelib-siz köhnə element qalır");
  assert.equal(r.data.items[1].sahibIcaze, undefined);
  assert.equal(SB.novbeYaz(nv, { id: "2129999999999999997", a: "C", u: MP4 }, NOW + 30 * 86400e3), "yazıldı");
  assert.deepEqual(nv.oxu().data.items.map(x => x.id), ["2129999999999999999", "2129999999999999997"], "14 gündən köhnə (gelib) bot elementi düşür");
  assert.throws(() => SB.novbeYaz(nv, { id: "pis" }, NOW), /ağ siyahıdan keçmir/);
});

test("sahib-bot: workflows — the bot job (token) only reads and dispatches; the secretless writer owns the branch and the issue", () => {
  const read = f => fs.readFileSync(path.join(root, f), "utf8");
  const iz = read(".github/workflows/izle.yml");
  for (const s of [".github/scripts/sahib-bot.cjs\n", ".github/video-kanal.json\n", ".github/video-dil/az.json\n", "SAHIB_TELEGRAM: ${{ vars.SAHIB_TELEGRAM }}", "actions: write", "path: .sosial-video"])
    assert.ok(iz.includes(s), `izle.yml: ${s.trim()}`);
  const bot = iz.slice(iz.indexOf("\n  bot:\n"), iz.indexOf("\n  veziyyet:\n"));
  assert.ok(!/contents: write|issues: write/.test(bot), "tokenli bot işi repoya və issue-ya yazmır");
  assert.ok(!/key: sosial-video-\$\{\{ github\.run_id/.test(iz) && !/cache\/save[\s\S]*path: \.sosial-video/.test(iz), "izle video keşinə yazmır");
  const yaz = read(".github/workflows/sahib-novbe.yml");
  assert.ok(!/secrets\./.test(yaz), "yazan işə sirr verilmir");
  assert.ok(/workflow_dispatch:/.test(yaz) && /contents: write/.test(yaz) && /issues: write/.test(yaz) && yaz.includes("node .github/scripts/sahib-bot.cjs novbe") && yaz.includes("node .github/scripts/sahib-bot.cjs issue") && yaz.includes("node .github/scripts/sahib-bot.cjs istisna"));
  assert.ok(yaz.includes("group: sahib-novbe") && /cancel-in-progress: false/.test(yaz));
  assert.ok(read(".github/workflows/izle.yml").includes(".github/scripts/video-eman.cjs"));
  assert.ok(yaz.includes("SAHIB_ELEMENT: ${{ inputs.element }}") && !/run:[^\n]*\$\{\{ inputs\./.test(yaz), "giriş qabığa yox, mühitə (inyeksiya yoxdur)");
  assert.ok(read(".github/scripts/sahib-bot.cjs").includes('"/actions/workflows/sahib-novbe.yml/dispatches"'));
  const sv = read(".github/workflows/sosial-video.yml");
  assert.ok(sv.includes("refs/heads/sahib-novbe") && sv.includes("SAHIB_BOT_FAYL=") && sv.includes(".github/scripts/sahib-bot.cjs\n"));
  assert.equal((sv.match(/SAHIB_TELEGRAM: /g) || []).length, 3, "seçim, paylaş və şəxsi önizləmə");
  assert.ok(read(".github/workflows/video-yeniden.yml").includes(".github/scripts/sahib-bot.cjs\n"));
  assert.ok(read("docs/sosial-video.md").includes("## Sahibin Telegram əmrləri"));
});

test("sahib-bot: link parsing — X (mobile, i/status), Telegram, Instagram; views text → range", () => {
  assert.deepEqual(SB.linkler("https://mobile.twitter.com/NBA/status/123456789 və x.com/i/status/987654321"), [{ tur: "x", a: "NBA", id: "123456789" }, { tur: "x", a: "", id: "987654321" }]);
  assert.deepEqual(SB.linkler("t.me/s/oxuaze/12 https://www.instagram.com/reel/C0dEfGhIjK/?igsh=1"), [{ tur: "tg", kanal: "oxuaze", post: "12" }, { tur: "ig", hesab: "", kod: "C0dEfGhIjK" }]);
  assert.deepEqual(SB.baxisAraligi("94 min baxış"), [94000, 95000]);
  assert.deepEqual(SB.baxisAraligi("2,1 mln baxış"), [2100000, 2200000]);
  assert.deepEqual(SB.baxisAraligi("1.2M views"), [1200000, 1300000]);
  assert.equal(SB.baxisAraligi(""), null);
});

test("sahib-bot: a resent link that was closed after SAHIB_CEHD failures is reopened (tekrar), a shared one is not, an ordinary one stays «Artıq növbədədir»", async () => {
  const nv = saxtaNovbe(), d = [];
  const id = "2129999999999999999", s = saxta([[/api\.fxtwitter\.com\/SomeUser\/status\//, () => res(tweet())], [/reels\.json/, () => res({ items: [] })]]);
  const link = `https://x.com/SomeUser/status/${id}`;
  const svx = (e) => { const f = path.join(tmp, `sv-${Math.random()}.json`); fs.writeFileSync(f, JSON.stringify({ sq: { [id]: e } })); return f; };
  const ctx = (sv) => ctxOf({ fetch: s.f, novbe: nv, dispatch: d, env: { SAHIB_SV_STATE: sv } });
  let out = await SB.isle(msg(SAHIB, link), ctx(svx({})));
  assert.match(out[0].text, /^✅ Növbəyə düşdü/);
  // 1–2 cəhd: video işi özü təkrar edir — yenidən açmaq lazım deyil.
  d.length = 0;
  out = await SB.isle(msg(SAHIB, link), ctx(svx({ n: 2, t: NOW / 1000 - 600 })));
  assert.match(out[0].text, /^ℹ️ Artıq növbədədir/); assert.equal(d.length, 0);
  // 3 cəhd (qapının rəddi ilə bağlanıb): sahib göndərdi — yenidən açılır.
  out = await SB.isle(msg(SAHIB, link), ctx(svx({ n: 3, qati: 1, t: NOW / 1000 - 600, sebeb: "sərt qapı" })));
  assert.match(out[0].text, /^♻️ Yenidən növbəyə əlavə edildi/); assert.ok(!/koordinator/.test(out[0].text));
  assert.deepEqual(d.map(x => [x.tur, JSON.parse(x.element).id]), [["tekrar", id]]);
  // Eyni işdə ikinci göndəriş — ikinci dispatch yoxdur.
  const c2 = ctx(svx({ n: 3, qati: 1, t: 1 }));
  await SB.isle(msg(SAHIB, link), c2); await SB.isle(msg(SAHIB, link), c2);
  assert.equal(d.filter(x => x.tur === "tekrar").length, 2, "bir ctx — bir dispatch (əvvəlki 1 + bu ctx-in 1)");
  // Paylaşılıb — təkrar açılmır.
  d.length = 0;
  out = await SB.isle(msg(SAHIB, link), ctx(svx({ s: 1, t: 1 })));
  assert.match(out[0].text, /^ℹ️ Bu video artıq paylaşılıb/); assert.equal(d.length, 0);
});

test("sahib-bot: novbeTekrar writes a validated «tekrar» entry to the branch file; the video job reopens the closed item but never a shared one", async () => {
  const nv = saxtaNovbe(), id = "2129999999999999999";
  assert.equal(SB.novbeYaz(nv, { id, a: "A", u: MP4 }, NOW), "yazıldı");
  assert.equal(SB.novbeTekrar(nv, "2129999999999999000", NOW), "yox", "budaqda olmayan element");
  assert.throws(() => SB.novbeTekrar(nv, "pis", NOW), /düzgün deyil/);
  assert.equal(SB.novbeTekrar(nv, id, NOW + 1000), "yazıldı");
  assert.equal(SB.novbeTekrar(nv, id, NOW + 2000), "yazıldı");
  assert.deepEqual(nv.data.tekrar, [{ id, tekrar: new Date(NOW + 2000).toISOString() }], "eyni element bir qeyd");
  assert.equal(nv.data.items.length, 1, "element özü toxunulmaz");
  // novbeTemiz: pozuq qeydlər atılır, sahələr dəyişmir.
  assert.deepEqual(SB.novbeTemiz({ items: [], tekrar: [{ id: "x" }, { id, tekrar: "pis" }, { id, tekrar: "2026-12-08T10:00:00Z", extra: 1 }] }).tekrar, [{ id, tekrar: "2026-12-08T10:00:00.000Z" }]);
  // Video işi: botun faylındakı tekrar → element üzərində tekrar + tekrarBot; sahibGiris bağlı qeydi sıfırlayır, paylaşılmışı yox.
  const VD = require("../.github/scripts/video-dunya.cjs");
  const f = path.join(tmp, "bot-novbe.json"); fs.writeFileSync(f, JSON.stringify(nv.data));
  const items = VD.sahibOxu(VD.SAHIB, { env: { SAHIB_BOT_FAYL: f } }), it = items.find(x => x.id === id);
  assert.equal(it.tekrarBot, 1); assert.equal(it.tekrar, new Date(NOW + 2000).toISOString());
  const tk = Math.floor((NOW + 2000) / 1000);
  assert.deepEqual(VD.sahibGiris({ sq: { [id]: { n: 3, qati: 1, t: tk - 100 } } }, id, items), { tk }, "rədd olunmuş — sıfırlanır");
  assert.deepEqual(VD.sahibGiris({ sq: { [id]: { s: 1, t: tk - 100 } } }, id, items), { s: 1, t: tk - 100 }, "paylaşılmış — qalır");
  assert.equal(VD.sahibNovbe({ sq: { [id]: { n: 3, qati: 1, t: tk - 100 } } }, (tk + 5) * 1000, { items: items.filter(x => x.id === id) }).item?.id, id, "yenidən sınanır");
  assert.equal(VD.sahibNovbe({ sq: { [id]: { n: 3, qati: 1, t: tk - 100 } } }, (tk + 5) * 1000, { items: items.filter(x => x.id === id).map(x => ({ ...x, tekrar: undefined, tekrarBot: undefined })) }).item, null, "tekrar olmadan bağlı qalır");
});

test("sahib-bot: a screenshot Gemini calls «diger» but with a readable handle or text is still searched; one with nothing readable asks for the link — nothing goes to the stopped coordinator", async () => {
  const d = [], tg = async m => (m.method === "getFile" ? { ok: true, result: { file_path: "photos/f.jpg" } } : null);
  const gem = o => saxta([[/api\.telegram\.org\/file\//, () => res({})], [/generativelanguage/, () => res({ candidates: [{ content: { parts: [{ text: JSON.stringify(o) }] } }] })], [/reels\.json/, () => res({ items: [DIGER, F1] })]]);
  let out = await SB.isle(msg(SAHIB, undefined, { photo: [{ file_id: "a", width: 1, height: 1 }] }), ctxOf({ fetch: gem({ ekran: "diger", hesab: "Erkan Yıldız", istifadeci: "birazmedellin", metn: "Hayran hayran izledim", tesvir: "X paylaşımı" }).f, tg, dispatch: d }));
  assert.match(out[0].text, /^🔎 Tapılmadı \(Erkan Yıldız · Hayran hayran izledim\).*Linkini göndərin/s, "axtarıldı, tapılmadı — link istənir");
  out = await SB.isle(msg(SAHIB, undefined, { photo: [{ file_id: "b", width: 1, height: 1 }] }), ctxOf({ fetch: gem({ ekran: "diger", tesvir: "Bir çiçək şəkli" }).f, tg, dispatch: d }));
  assert.match(out[0].text, /^🔎 Ekran şəklindən videonun mənbəyini tapa bilmədim \(Bir çiçək şəkli\)\. Linkini göndərin/);
  assert.ok(!/koordinator/.test(out.map(o => o.text).join()));
  assert.equal(d.filter(x => x.tur === "issue").length, 0, "issue açılmır");
});

// 2026-12-08: sahibin iki X ekran şəkli («Chiny chyba…», «Hayran hayran izledim…») Videolentdə yox idi, bot X-ə baxmadan «Linkini göndərin» dedi.
const xPost = (id, text, o = {}) => ({ id, text, created_timestamp: Math.floor(NOW / 1000) - 5 * 86400, author: { screen_name: o.a || "tomek525", name: o.n || "Tomek Niewęgłowski" }, views: 1000,
  media: o.video === false ? {} : { videos: [{ duration: 136, formats: [{ container: "mp4", bitrate: 832000, url: MP4 }] }] }, ...(o.quote ? { quote: o.quote } : {}) });
const xSehife = (posts, bottom) => ({ code: 200, results: posts, cursor: { top: "t", bottom } });
const xEkran = o => [/api\.telegram\.org\/file\//, () => res({})], gemEk = o => [/generativelanguage/, () => res({ candidates: [{ content: { parts: [{ text: JSON.stringify(o) }] } }] })];
const tgFoto = async m => (m.method === "getFile" ? { ok: true, result: { file_path: "photos/f.jpg" } } : null);
const foto = { photo: [{ file_id: "x", width: 1, height: 1 }] };

test("sahib-bot: X outage after timeline read uses a bounded public video cache, with duration, account and expiry checks", async () => {
  const state = I.newState(), id = "2128386777404858812", metn = "Chiny chyba trochę przesadzają… 😜";
  const s = saxta([[/\/profile\//, () => res(xSehife([xPost(id, metn)], null))]]);
  await SB.xLent(ctxOf({ state, fetch: s.f }), "tomek525");
  assert.equal(state.sahib.lent.length, 1);
  assert.equal(state.sahib.lent[0].dur, 136);
  const offline = saxta([xEkran(), gemEk({ ekran: "x", istifadeci: "tomek525", metn })]);
  for (const m of [msg(SAHIB, undefined, foto), msg(SAHIB, `https://x.com/tomek525/status/${id}`)]) {
    const nv = saxtaNovbe(), ctx = ctxOf({ state: JSON.parse(JSON.stringify(state)), fetch: offline.f, tg: tgFoto, novbe: nv });
    const [out] = await SB.isle(m, ctx);
    assert.match(out.text, /^✅/);
    assert.equal(nv.data.items[0].id, id);
    assert.equal(nv.data.items[0].dur, 136);
  }
  const ctx = ctxOf({ state, fetch: offline.f });
  assert.equal((await SB.axtar(ctx, { ekran: "x", istifadeci: "other", metn })).item, undefined);
  ctx.now = () => NOW + 86400e3;
  assert.equal((await SB.axtar(ctx, { ekran: "x", istifadeci: "tomek525", metn })).item, undefined);
});

test("sahib-bot: original X captions and 8ulduz article URLs use the site's source queue when the upstream is unavailable", async () => {
  const src = "Class photo in Abu Dhabi", kod = "716c1780d4517bf6";
  const s = saxta([xEkran(), gemEk({ ekran: "x", istifadeci: F1.a, metn: src }), [/reels\.json/, () => res({ items: [] })],
    [/\/xeber\//, () => ({ ok: true, text: async () => `<a href="https://x.com/F1/status/${F1.id}">X</a>` })],
    [/x-novbe\/oz_x\.json/, () => res({ reels: [{ id: F1.id, handle: F1.a, video: F1.u, at: F1.t, c: F1.c, src: [src] }] })]]);
  for (const m of [msg(SAHIB, undefined, foto), msg(SAHIB, `https://8ulduz.az/#/videolent?r=${kod}`), msg(SAHIB, `https://8ulduz.az/xeber/${kod}/`)]) {
    const nv = saxtaNovbe();
    const [out] = await SB.isle(m, ctxOf({ fetch: s.f, tg: tgFoto, novbe: nv }));
    assert.match(out.text, /^✅/);
    assert.equal(nv.data.items[0].id, F1.id);
  }
});

test("sahib-bot: Videolent and Telegram text_link identify an existing video without live X or a second dispatch", async () => {
  const nv = saxtaNovbe(), s = saxta([]), dispatch = [];
  nv.data.items.push(F1);
  const ctx = ctxOf({ fetch: s.f, novbe: nv, dispatch });
  const url = `https://8ulduz.az/#/videolent?r=${F1.id}`, entity = { type: "text_link", url };
  for (const m of [msg(SAHIB, "Video", { entities: [entity] }), msg(SAHIB, undefined, { ...foto, caption: "Bax", caption_entities: [entity] }),
    msg(SAHIB, `${url} https://x.com/i/web/status/${F1.id}`)]) {
    const [out] = await SB.isle(m, ctx);
    assert.match(out.text, /^ℹ️ Artıq növbədədir/);
    assert.equal(out.text.split("Artıq").length, 2);
  }
  assert.equal(s.calls.length, 0);
  assert.equal(dispatch.length, 0);
});

test("sahib-bot: a screenshot uses the media in the X timeline when status is down, switches model after 429 and keeps short exact captions", async () => {
  const nv = saxtaNovbe(), id = "2131069377919279598";
  const s = saxta([xEkran(), [/flash-lite-latest:generateContent/, () => res({}, 429)],
    gemEk({ ekran: "x", istifadeci: "tomek525", metn: "Uçuşlar" }),
    [/reels\.json/, () => res({ items: [] })],
    [/\/profile\/tomek525\//, () => res(xSehife([xPost(id, "Uçuşlar")], null))]]);
  const [out] = await SB.isle(msg(SAHIB, undefined, foto), ctxOf({ fetch: s.f, tg: tgFoto, novbe: nv, env: { GEMINI_API_KEY_2: "test2" } }));
  assert.match(out.text, /^✅ Növbəyə düşdü/);
  assert.equal(nv.data.items[0].id, id);
  assert.equal(nv.data.items[0].u, MP4);
  assert.equal(nv.data.items[0].dur, 136);
  assert.equal(s.calls.some(c => c.url.includes("/status/")), false);
});

test("sahib-bot: same-caption videos are ambiguous, translated Videolent captions match, queued screenshots need no status", async () => {
  const nv = saxtaNovbe(), metn = "Evlilikte kavga olur";
  const s = saxta([xEkran(), gemEk({ ekran: "x", istifadeci: "tomek525", metn }), [/reels\.json/, () => res({ items: [] })],
    [/\/profile\//, () => res(xSehife([xPost("2131409092728275005", metn), xPost("2131409092728275006", metn)], null))]]);
  const ctx = ctxOf({ fetch: s.f, tg: tgFoto, novbe: nv });
  const [out] = await SB.isle(msg(SAHIB, undefined, foto), ctx);
  assert.match(out.text, /eyni mətnli/);
  assert.equal(nv.yazi, 0);
  nv.data.items.push({ id: "2131409092728275005", src: metn, a: "tomek525" });
  const [known] = await SB.isle(msg(SAHIB, undefined, foto), ctx);
  assert.match(known.text, /Artıq növbədədir/);
  assert.equal(s.calls.some(c => c.url.includes("/status/")), false);
  const en = "Formula One drivers take a group photo";
  assert.equal(SB.tap([{ ...F1, en }], { ekran: "videolent", izah: en, hesab: "Formula 1" }).item.id, F1.id);
});

test("sahib-bot: quote link resolves to the actual video id on fallback host, still enforces its duration", async () => {
  const nv = saxtaNovbe(), id = "2131404371380646219", quote = xPost(id, "Ölümsüzlüğe en yakın canlı: Planarya");
  const s = saxta([[/api\.fixupx\.com\/SomeUser\/status\//, () => res(tweet({ media: {}, quote }))], [/reels\.json/, () => res({ items: [] })]]);
  const ctx = ctxOf({ fetch: s.f, novbe: nv });
  const link = "https://x.com/SomeUser/status/2131404371380646220";
  quote.media.videos[0].duration = 222;
  assert.deepEqual(await SB.isle(msg(SAHIB, link), ctx), []);
  assert.equal(nv.yazi, 0);
  quote.media.videos[0].duration = 43;
  assert.match((await SB.isle(msg(SAHIB, link), ctx))[0].text, /^✅/);
  assert.equal(nv.data.items[0].id, id);
  assert.equal(nv.data.items[0].a, "tomek525");
});

test("Canlı iş mərhələsi həm /novbe, həm təkrar link üçün keşdən üstündür",async()=>{
 const nv=saxtaNovbe();nv.data.items.push({...F1,bot:1});
 const ctx=ctxOf({novbe:nv});
 ctx.oxu=async()=>({sq:{[F1.id]:{p:NOW/1000,run:"777",canli:"Montaj davam edir."}},t:NOW});
 const [list]=await SB.isle(msg(SAHIB,"/novbe"),ctx);
 assert.match(list.text,/Montaj davam edir/);
 const [duplicate]=await SB.isle(msg(SAHIB,"https://x.com/F1/status/"+F1.id),ctx);
 assert.match(duplicate.text,/Montaj davam edir/);
 assert.equal(nv.yazi,0);
});
test("növbədə botun videosu əvvəl görünür, emal və texniki fasilə ayrılır", async () => {
  const nv=saxtaNovbe(), sv=path.join(tmp,"fasile.json");
  nv.data.items.push({...DIGER,bot:1},{...F1,bot:1});
  fs.writeFileSync(sv,JSON.stringify({sq:{[DIGER.id]:{p:NOW/1000},[F1.id]:{bizim:1,n:1,t:NOW/1000}}}));
  const ctx=ctxOf({novbe:nv,env:{SAHIB_SV_STATE:sv}});
  const [out]=await SB.isle(msg(SAHIB,"/novbe"),ctx);
  assert.match(out.text,/1\. @NBA.*emaldadır/);
  assert.match(out.text,/2\. @F1.*təkrar yoxlamaya 60 dəq/);
  fs.writeFileSync(sv,JSON.stringify({sq:{[F1.id]:{bizim:1,n:1,t:NOW/1000,sebeb:"görüntünün çox hissəsi bulanıqlaşdırılır"}}}));
  const [cavab] = await SB.isle(msg(SAHIB,"https://x.com/F1/status/"+F1.id),ctx);
  assert.match(cavab.text,/örtük problemi.*60 dəq/);
  assert.doesNotMatch(cavab.text,/Paylaşılanda/);
});

test("sahib-bot: direct missing link checks Videolent archive and queue separates active items from history", async () => {
  const nv = saxtaNovbe(), sha = "a".repeat(40), sv = path.join(tmp, "status-novbe.json");
  const s = saxta([[/\/commits\?/, () => res([{ sha }])], [new RegExp(sha), () => res({ items: [F1] })], [/reels\.json/, () => res({ items: [] })]]);
  const ctx = ctxOf({ fetch: s.f, novbe: nv, env: { SAHIB_TARIXCE: "1", SAHIB_SV_STATE: sv } });
  const [out] = await SB.isle(msg(SAHIB, `https://8ulduz.az/#/videolent?r=${F1.id}`), ctx);
  assert.match(out.text, /^✅/);
  assert.equal(nv.data.items[0].u, F1.u);
  nv.data.items.push(DIGER);
  fs.writeFileSync(sv, JSON.stringify({ sq: { ...JSON.parse(fs.readFileSync(SV)).sq, [F1.id]: { s: 1, nets: "facebook+instagram" }, [DIGER.id]: { n: 4, bizim: 1 } } }));
  const [active, history] = (await SB.isle(msg(SAHIB, "/novbe"), ctx))[0].text.split("Tarixçə");
  assert.match(active, /Növbədə 1 video gözləyir.*@NBA/s);
  assert.doesNotMatch(active, /@F1/);
  assert.match(history, /@F1.*facebook, instagram/);
});

test("sahib-bot: metnYaxin matches OCR text of the two failing screenshots despite emoji, ellipsis and diacritics; unrelated text does not match", () => {
  assert.ok(SB.metnYaxin("Chiny chyba trochę przesadzają... 😜", "Chiny chyba trochę przesadzają… 😜 https://t.co/jq7xPfF1Ik") >= 0.95);
  assert.ok(SB.metnYaxin("Chiny chyba troche przesadzaja", "Chiny chyba trochę przesadzają… 😜") >= 0.95, "diakritiksiz OCR");
  assert.ok(SB.metnYaxin("Hayran hayran izledim...", "Hayran hayran izledim… https://t.co/D0ZljxBWJq") >= 0.95);
  assert.ok(SB.metnYaxin("Hayran hayran izledim", "Nie ma to jak dobry grill z muzyką… 😜") < 0.5);
  assert.ok(SB.metnYaxin("Chiny chyba trochę przesadzają", "Stacja metra, Shenzen, Chiny podobno gdy Amerykanie to zobaczyli") < 0.75);
});

test("sahib-bot: a screenshot of an X post not in Videolent is found by walking the author's X timeline (pages, transient 404, ellipsis/emoji/diacritics) and queued", async () => {
  const hedef = "2128386777404858812", nv = saxtaNovbe(), d = [];
  let sehife1 = 0;
  const s = saxta([
    [/api\.telegram\.org\/file\//, () => res({})],
    gemEk({ ekran: "x", hesab: "Tomek Niewęgłowski", istifadeci: "tomek525", metn: "Chiny chyba trochę przesadzają... 😜", baxis: "" }),
    [/reels\.json/, () => res({ items: [DIGER, F1] })],
    [/api\.fxtwitter\.com\/2\/profile\/tomek525\/statuses\?count=100&cursor=C2/, () => res(xSehife([xPost("2128400000000000001", "Başqa mətn burada yazılıb"), xPost(hedef, "Chiny chyba trochę przesadzają… 😜 https://t.co/jq7xPfF1Ik")], "C3"))],
    [/api\.fxtwitter\.com\/2\/profile\/tomek525\/statuses\?count=100&cursor=C1/, () => res(xSehife([xPost("2130000000000000001", "Nie ma to jak dobry grill z muzyką… 😜")], "C2"))],
    [/api\.fxtwitter\.com\/2\/profile\/tomek525\/statuses/, () => (sehife1++ === 0 ? res({ code: 404, results: [] }, 404) : res(xSehife([xPost("2130345600000688215", "Pieski nie tylko oglądają TV")], "C1")))],
    [/api\.fxtwitter\.com\/tomek525\/status\/2128386777404858812/, () => res(tweet({ author: { screen_name: "tomek525", name: "Tomek Niewęgłowski" }, text: "Chiny chyba trochę przesadzają… 😜 https://t.co/jq7xPfF1Ik", created_timestamp: NOW / 1000 - 5 * 86400, views: 2602215 }))],
  ]);
  const out = await SB.isle(msg(SAHIB, undefined, foto), ctxOf({ fetch: s.f, tg: tgFoto, novbe: nv, dispatch: d }));
  assert.match(out[0].text, /^✅ Növbəyə düşdü/, out[0].text);
  assert.match(out[0].text, /Ekran şəklindən tapıldı: X-də @tomek525 hesabının lenti/);
  assert.equal(nv.data.items[0].id, hedef); assert.equal(nv.data.items[0].a, "tomek525");
  assert.equal(sehife1, 2, "keçici 404 təkrar sınandı");
  assert.equal(s.calls.filter(c => /cursor=C3/.test(c.url)).length, 0, "mətn tapılandan sonra qalan səhifələr oxunmur");
});

test("sahib-bot: a quote-style post whose video is the post's media (@birazmedellin «Hayran hayran izledim…», 5 days old) is found, and a video inside a quoted post is credited to the quoted author", async () => {
  const id = "2128377421598425255", nv = saxtaNovbe();
  const s = saxta([
    [/api\.telegram\.org\/file\//, () => res({})],
    gemEk({ ekran: "x", hesab: "aylin", istifadeci: "birazmedellin", metn: "Hayran hayran izledim...", baxis: "" }),
    [/reels\.json/, () => res({ items: [DIGER, F1] })],
    [/api\.fxtwitter\.com\/2\/profile\/birazmedellin\/statuses/, () => res(xSehife([xPost("2130313229700038960", "Alevilere özel %50 indirimli Zülfikar dövmesi", { a: "birazmedellin", video: false }), xPost(id, "Hayran hayran izledim… https://t.co/D0ZljxBWJq", { a: "birazmedellin", n: "aylin" })], "Z"))],
    [/api\.fxtwitter\.com\/birazmedellin\/status\/2128377421598425255/, () => res(tweet({ author: { screen_name: "birazmedellin", name: "aylin" }, text: "Hayran hayran izledim… https://t.co/D0ZljxBWJq", created_timestamp: NOW / 1000 - 5 * 86400 }))],
  ]);
  const out = await SB.isle(msg(SAHIB, undefined, foto), ctxOf({ fetch: s.f, tg: tgFoto, novbe: nv }));
  assert.match(out[0].text, /^✅ Növbəyə düşdü/, out[0].text);
  assert.equal(nv.data.items[0].id, id);
  const q = SB.xAdayi(xPost("1", "Hayran hayran izledim…", { a: "birazmedellin", video: false, quote: xPost("2128055286782964105", "Orijinal video mətni", { a: "ERKANYILDIZ", n: "ERKAN YILDIZ" }) }), "Hayran hayran izledim");
  assert.equal(q.a, "ERKANYILDIZ"); assert.equal(q.id, "2128055286782964105"); assert.equal(q.sitat, true);
});

test("sahib-bot: when X cannot be read the «not found» reply says what was tried, then asks for the link as the last resort", async () => {
  const s = saxta([[/api\.telegram\.org\/file\//, () => res({})], gemEk({ ekran: "x", hesab: "Tomek", istifadeci: "tomek525", metn: "Chiny chyba trochę przesadzają... 😜" }), [/reels\.json/, () => res({ items: [DIGER] })],
    [/api\.fxtwitter\.com\/2\/profile\/tomek525/, () => res({ code: 500, results: [] }, 500)]]);
  let out = await SB.isle(msg(SAHIB, undefined, foto), ctxOf({ fetch: s.f, tg: tgFoto }));
  assert.match(out[0].text, /^🔎 Tapılmadı .*Baxdığım yerlər: Videolent siyahıları.*X: FxTwitter: lent oxunmadı \(FxTwitter hesab lentini vermədi \(500\)\).*Linkini göndərin/s, out[0].text);
  assert.equal(s.calls.filter(c => /profile\/tomek525/.test(c.url)).length, 8, "8 cəhd (müxtəlif count və güzgü)");
  const s2 = saxta([[/api\.telegram\.org\/file\//, () => res({})], gemEk({ ekran: "x", hesab: "Tomek", istifadeci: "tomek525", metn: "Bu mətn heç yerdə yoxdur, tamam başqa" }), [/reels\.json/, () => res({ items: [DIGER] })],
    [/api\.fxtwitter\.com\/2\/profile\/tomek525/, () => res({ code: 200, results: [xPost("2130345600000688215", "Pieski nie tylko oglądają TV")], cursor: { bottom: null } })]]);
  out = await SB.isle(msg(SAHIB, undefined, foto), ctxOf({ fetch: s2.f, tg: tgFoto }));
  assert.match(out[0].text, /FxTwitter: @tomek525 hesabının son 1 paylaşımı .* oxundu, .*mətnə uyğun videolu paylaşım yoxdur/s, out[0].text);
});

// 2026-12-08 (18:09 UTC): sahib üç X ekran şəklini albomla göndərdi — hər birinə «Şəkil Telegram-dan alınmadı» getdi (səbəb yazılmırdı).
const albumMsg = (n, qr, extra) => ({ update_id: n, message: { message_id: 7000 + n, chat: { id: Number(SAHIB), type: "private" }, media_group_id: qr, ...extra } });
test("sahib-bot: a Telegram album — every screenshot is its own message with its own numbered reply; a flaky getFile / download is retried, not reported as a failure", async () => {
  const gets = {}, tg = async m => { gets[m.file_id] = (gets[m.file_id] || 0) + 1; if (m.method !== "getFile") return null; if (m.file_id === "p1" && gets.p1 < 3) throw new Error("fetch failed"); if (m.file_id === "p2" && gets.p2 < 2) return { ok: false, description: "Bad Gateway" }; return { ok: true, result: { file_path: `photos/${m.file_id}.jpg` } }; };
  let dl = 0;
  const s = saxta([[/api\.telegram\.org\/file\/bottg-test\/photos\/p3\.jpg/, () => (++dl < 2 ? res({}, 502) : res({}))], [/api\.telegram\.org\/file\//, () => res({})], [/generativelanguage/, () => res({ candidates: [{ content: { parts: [{ text: JSON.stringify({ ekran: "diger", tesvir: "Bir çiçək şəkli" }) }] } }] })]]);
  const ctx = ctxOf({ fetch: s.f, tg, env: { SAHIB_TG_YAT_MS: "0" } });
  const out = [];
  for (const [i, f] of ["p1", "p2", "p3"].entries()) out.push(...(await SB.isle(albumMsg(i + 1, "ALB1", { photo: [{ file_id: f, width: 1080, height: 2400, file_size: 300000 }] }), ctx)));
  assert.equal(out.length, 3, "hər şəkil ayrı cavab alır");
  assert.deepEqual(out.map(o => o.text.slice(0, 15)), ["📷 1-ci şəkil: ", "📷 2-ci şəkil: ", "📷 3-ci şəkil: "]);
  for (const o of out) assert.ok(!/Telegram-dan alınmadı/.test(o.text), o.text);
  assert.equal(gets.p1, 3, "getFile xətası 3-cü cəhddə keçdi"); assert.equal(dl, 2, "yükləmə 502 təkrarlandı");
});

test("sahib-bot: a screenshot sent as a file over 4 MB is read (limit 12 MB); an oversized or unreachable one says WHY, and a smaller photo size is the fallback", async () => {
  const s = saxta([[/api\.telegram\.org\/file\//, () => res({})], [/generativelanguage/, () => res({ candidates: [{ content: { parts: [{ text: JSON.stringify({ ekran: "diger", tesvir: "Bir çiçək şəkli" }) }] } }] })]]);
  const tg = async m => ({ ok: true, result: { file_path: `documents/${m.file_id}.png` } });
  let out = await SB.isle(msg(SAHIB, undefined, { document: { file_id: "D", mime_type: "image/png", file_size: 6.2e6 } }), ctxOf({ fetch: s.f, tg }));
  assert.match(out[0].text, /^🔎 Ekran şəklindən videonun mənbəyini tapa bilmədim/, "6 MB fayl oxundu: " + out[0].text);
  out = await SB.isle(msg(SAHIB, undefined, { document: { file_id: "D2", mime_type: "image/png", file_size: 15e6 } }), ctxOf({ fetch: s.f, tg }));
  assert.match(out[0].text, /^⚠️ Şəkil Telegram-dan alınmadı \(fayl çox böyükdür \(15\.0 MB; hədd 12 MB\)\)\. Linkini göndərin/, out[0].text);
  // Ən böyük ölçü yüklənmir (404) — kiçik ölçü sınanır.
  const s2 = saxta([[/photos\/big\.jpg/, () => res({}, 404)], [/api\.telegram\.org\/file\//, () => res({})], [/generativelanguage/, () => res({ candidates: [{ content: { parts: [{ text: JSON.stringify({ ekran: "diger", tesvir: "Bir çiçək şəkli" }) }] } }] })]]);
  const tg2 = async m => ({ ok: true, result: { file_path: `photos/${m.file_id}.jpg` } });
  out = await SB.isle(msg(SAHIB, undefined, { photo: [{ file_id: "small", width: 320, height: 720, file_size: 20000 }, { file_id: "big", width: 1080, height: 2400, file_size: 400000 }] }), ctxOf({ fetch: s2.f, tg: tg2, env: { SAHIB_TG_YAT_MS: "0" } }));
  assert.match(out[0].text, /^🔎 Ekran şəklindən videonun mənbəyini tapa bilmədim/, out[0].text);
  assert.equal(s2.calls.filter(c => /photos\/big\.jpg/.test(c.url)).length, 3, "böyük ölçü 3 dəfə sınandı");
  // Heç biri alınmırsa səbəb cavabda.
  const s3 = saxta([[/api\.telegram\.org\/file\//, () => res({}, 500)]]);
  out = await SB.isle(msg(SAHIB, undefined, { photo: [{ file_id: "x", width: 1, height: 1 }] }), ctxOf({ fetch: s3.f, tg: tg2, env: { SAHIB_TG_YAT_MS: "0" } }));
  assert.match(out[0].text, /^⚠️ Şəkil Telegram-dan alınmadı \(şəkil 1×1 — yükləmə HTTP 500\)\. Linkini göndərin/, out[0].text);
  const tgYox = async () => ({ ok: false, description: "Bad Request: file is too big" });
  out = await SB.isle(msg(SAHIB, undefined, { photo: [{ file_id: "y", width: 1, height: 1 }] }), ctxOf({ fetch: s3.f, tg: tgYox, env: { SAHIB_TG_YAT_MS: "0" } }));
  assert.match(out[0].text, /getFile: Bad Request: file is too big/, out[0].text);
});

test("sahib-bot: no @handle on the screenshot → the post is found by its text (Gemini+Google link, verified through FxTwitter: text ≥ 0.75 and a video); an invented or unrelated link is never queued", async () => {
  const id = "2130210785561600008", nv = saxtaNovbe();
  const grounding = txt => [/generativelanguage[^]*gemini-flash-latest:generateContent/, () => res({ candidates: [{ content: { parts: [{ text: txt }] }, groundingMetadata: { groundingChunks: [] } }] })];
  const kur = (gTxt, fx) => saxta([[/api\.telegram\.org\/file\//, () => res({})],
    [/generativelanguage[^]*flash-lite-latest:generateContent/, () => res({ candidates: [{ content: { parts: [{ text: JSON.stringify({ ekran: "x", hesab: "Gazetory", istifadeci: "", metn: "Endonezya'da bir yanardağın patlama anı.", baxis: "" }) }] } }] })],
    grounding(gTxt), [/reels\.json/, () => res({ items: [DIGER] })], ...fx]);
  const gz = o => tweet({ id, author: { screen_name: "gazetory", name: "Gazetory" }, text: "Endonezya'da bir yanardağın patlama anı. https://t.co/lubFuisIVY", created_timestamp: NOW / 1000 - 3600, views: 832799, ...o });
  const s = kur(`https://x.com/gazetory/status/${id}\nhttps://x.com/voiceofworldco/status/2130217770319073299`, [
    [new RegExp(`api\\.fxtwitter\\.com/gazetory/status/${id}`), () => res(gz())],
    [/api\.fxtwitter\.com\/voiceofworldco\/status\/2130217770319073299/, () => res(tweet({ id: "2130217770319073299", author: { screen_name: "voiceofworldco", name: "VoW" }, text: "Endonezya'da bir yanardağın patlama anı:", views: 54888 }))]]);
  const out = await SB.isle(msg(SAHIB, undefined, foto), ctxOf({ fetch: s.f, tg: tgFoto, novbe: nv, env: { SAHIB_GEMINI_MODEL: "gemini-flash-lite-latest" } }));
  assert.match(out[0].text, /^✅ Növbəyə düşdü/, out[0].text);
  assert.match(out[0].text, /X-də mətn axtarışı \(Gemini \+ Google; FxTwitter ilə yoxlandı\)/);
  assert.equal(nv.data.items[0].id, id, "daha çox baxışlı orijinal seçildi"); assert.equal(nv.data.items[0].a, "gazetory");
  // Gemini başqa mətnli paylaşımın linkini verdi — yoxlama keçmir, növbəyə heç nə düşmür.
  const nv2 = saxtaNovbe();
  const s2 = kur("https://x.com/someone/status/2130000000000000009", [[/api\.fxtwitter\.com\/someone\/status\/2130000000000000009/, () => res(tweet({ id: "2130000000000000009", text: "Tam başqa mövzu: bu paylaşımın mətni ekrandakından fərqlidir və uzundur" }))]]);
  const out2 = await SB.isle(msg(SAHIB, undefined, foto), ctxOf({ fetch: s2.f, tg: tgFoto, novbe: nv2, env: { SAHIB_GEMINI_MODEL: "gemini-flash-lite-latest" } }));
  assert.match(out2[0].text, /^🔎 Tapılmadı .*X mətn axtarışı: tapılan 1 linkdən heç biri mətnə uyğun videolu paylaşım deyil/s, out2[0].text);
  assert.equal(nv2.data.items.length, 0);
  // Qapılar yumşalmır: tapılan paylaşım 3 dəqiqədən uzundursa növbəyə düşmür.
  const nv3 = saxtaNovbe();
  const s3 = kur(`https://x.com/gazetory/status/${id}`, [[new RegExp(`api\\.fxtwitter\\.com/gazetory/status/${id}`), () => res(gz({ media: { videos: [{ duration: 400, formats: [{ container: "mp4", bitrate: 832000, url: MP4 }] }] } }))]]);
  const out3 = await SB.isle(msg(SAHIB, undefined, foto), ctxOf({ fetch: s3.f, tg: tgFoto, novbe: nv3, env: { SAHIB_GEMINI_MODEL: "gemini-flash-lite-latest" } }));
  assert.deepEqual(out3, []);
  assert.equal(nv3.data.items.length, 0);
});

test("sahib-bot: page 2 of FxTwitter that keeps answering 404 for count=100 is recovered with another count/mirror (2026-12-09: pagination stopped after 1 page)", async () => {
  const hedef = "2128386777404858812";
  const s = saxta([
    [/api\.fxtwitter\.com\/2\/profile\/tomek525\/statuses\?count=100&cursor=C1/, () => res({ code: 404, results: [] }, 404)],
    [/profile\/tomek525\/statuses\?count=20&cursor=C1/, () => res(xSehife([xPost(hedef, "Chiny chyba trochę przesadzają… 😜 https://t.co/jq7xPfF1Ik")], "C2"))],
    [/profile\/tomek525\/statuses/, () => res(xSehife([xPost("2130000000000000001", "Nie ma to jak dobry grill z muzyką… 😜")], "C1"))],
  ]);
  const r = await SB.xLent(ctxOf({ fetch: s.f }), "tomek525", res => res.some(p => p.id === hedef));
  assert.equal(r.posts.length, 2, "ikinci səhifə də oxundu");
  assert.equal(r.dayandi, "");
  assert.ok(s.calls.some(c => /count=20&cursor=C1/.test(c.url)), "başqa count ilə təkrar");
  // Heç bir variant işləməsə səbəb yazılır (səssiz dayanma yox).
  const s2 = saxta([[/cursor=C1/, () => res({}, 404)], [/profile\/tomek525\/statuses/, () => res(xSehife([xPost("2130000000000000001", "Salam dünya")], "C1"))]]);
  const r2 = await SB.xLent(ctxOf({ fetch: s2.f }), "tomek525");
  assert.match(r2.dayandi, /2-ci səhifəni vermədi \(404\)/);
  assert.equal(r2.tam, false);
});

test("sahib-bot: an item already in the owner's queue is reported as queued (matched by the source text), never as «Tapılmadı»", async () => {
  const nv = saxtaNovbe();
  nv.data.items.push({ id: "2130210785561600008", a: "gazetory", n: "Gazetory", u: MP4, t: "2026-12-08T10:00:00+00:00", v: 1, src: "Endonezya'da bir yanardağın patlama anı. 🌋 https://t.co/abc" });
  const s = saxta([[/api\.telegram\.org\/file\//, () => res({})], gemEk({ ekran: "x", hesab: "Gazetory", istifadeci: "gazetory", metn: "Endonezya'da bir yanardağın patlama anı." }), [/reels\.json/, () => res({ items: [DIGER] })]]);
  const out = await SB.isle(msg(SAHIB, undefined, foto), ctxOf({ fetch: s.f, tg: tgFoto, novbe: nv }));
  assert.doesNotMatch(out[0].text, /Tapılmadı/, out[0].text);
  assert.match(out[0].text, /Artıq növbədədir|artıq/i, out[0].text);
  assert.equal(s.calls.filter(c => /profile\//.test(c.url)).length, 0, "növbədə varsa X lenti oxunmur");
});

test("sahib-bot: X API layer (bearer from the secret) reads users/by/username + users/:id/tweets and converts video variants; without a token it says so", async () => {
  const hedef = "2128386777404858812";
  assert.match((await SB.xApiLent(ctxOf({ fetch: saxta([]).f }), "tomek525")).xeta, /X API açarı/);
  const s = saxta([
    [/api\.x\.com\/2\/users\/by\/username\/tomek525/, () => res({ data: { id: "77", username: "tomek525" } })],
    [/api\.x\.com\/2\/users\/77\/tweets/, () => res({ data: [{ id: hedef, text: "Chiny chyba trochę przesadzają… 😜", created_at: new Date(NOW - 5 * 86400e3).toISOString(), author_id: "77", attachments: { media_keys: ["m1"] }, public_metrics: { impression_count: 2602215 } }],
      includes: { media: [{ media_key: "m1", type: "video", duration_ms: 136000, variants: [{ content_type: "video/mp4", bit_rate: 832000, url: MP4 }] }], users: [{ id: "77", username: "tomek525", name: "Tomek" }] }, meta: {} })],
  ]);
  const r = await SB.xApiLent(ctxOf({ fetch: s.f, env: { X_BEARER_TOKEN: "b" } }), "tomek525");
  assert.equal(r.posts[0].id, hedef);
  assert.ok(SB.xAdayi(r.posts[0], "Chiny chyba trochę przesadzają... 😜")?.bal >= 0.95);
  assert.match(s.calls[0].opt.headers.authorization, /^Bearer b$/);
});

// Sahib, 2026-12-10 (@tnglngx480156, çincə 13 simvol): «Tapılmadı … paylaşımın mətni çox qısadır» — sahibin videosunda izahı sosial-video
// kadrdan və danışıqdan yazır (video-dunya.cjs gorunti: sahib); bot qısa mətnə görə rədd etmir. Mətn heç yoxdursa — səbəb aydın yazılır.
test("sahib-bot: an owner's X link with a very short caption is queued (the video job writes the text from frames and speech); no caption at all says so", async () => {
  const nv = saxtaNovbe(), s = saxta([[/api\.fxtwitter\.com\/SomeUser\/status\/2130121434395766903/, () => res(tweet({ text: "感觉能躲掉第一个已经很牛了" }))],
    [/api\.fxtwitter\.com\/SomeUser\/status\/2130121434395766904/, () => res(tweet({ text: "https://t.co/abc" }))], [/reels\.json/, () => res({ items: [] })]]);
  const ctx = ctxOf({ fetch: s.f, novbe: nv });
  let out = await SB.isle(msg(SAHIB, "https://x.com/SomeUser/status/2130121434395766903/video/1?s=19"), ctx);
  assert.match(out[0].text, /^✅ Növbəyə düşdü \(1-ci\): @SomeUser — 感觉能躲掉第一个已经很牛了/);
  assert.deepEqual([nv.data.items[0].fx, nv.data.items[0].src], [1, "感觉能躲掉第一个已经很牛了"]);
  out = await SB.isle(msg(SAHIB, "https://x.com/SomeUser/status/2130121434395766904"), ctx);
  assert.deepEqual(out, []);
  const VD = require("../.github/scripts/video-dunya.cjs");
  const it = { id: "2130121434395766903", a: "SomeUser", n: "S", u: MP4, t: new Date(NOW - 3600e3).toISOString(), v: 10, m: "maraqli", fx: 1, src: "感觉能躲掉第一个已经很牛了" };
  const o = VD.xOptions({});
  assert.equal(VD.xNamizedler([it], { now: NOW, policy: () => false, o, yalniz: it.id }).length, 1, "sahibin videosu qısa mətnlə də namizəddir");
  assert.equal(VD.xNamizedler([it], { now: NOW, policy: () => false, o }).length, 0, "adi X videosunda qısa mətn həddi qalır");
});

test("X mətni boşdursa sahibin bitişik qeydi, şəkil yazısı və gizli link nəzərə alınır", async () => {
  const id="2130767347090907152", url="https://x.com/RaufAtillaPolat/status/"+id+"/video/1?a=T31xc-BAdmMua3egL3k&s=19";
  const setup=()=>{
    const nv=saxtaNovbe(), ctx=ctxOf({novbe:nv,fetch:saxta([[/api\.fxtwitter\.com/,()=>res(tweet({text:"https://t.co/abc",author:{screen_name:"RaufAtillaPolat"}}))],[/reels\.json/,()=>res({items:[]})]]).f});
    return {nv,ctx};
  };
  for(const u of [msg(SAHIB,"Təkəbbür..."+url),msg(SAHIB,url+" Təkəbbür..."),msg(SAHIB,"Təkəbbür...",{entities:[{type:"text_link",url}]}),msg(SAHIB,undefined,{photo:[{}],caption:"Təcili: Təkəbbür... "+url})]){
    const {nv,ctx}=setup();
    const out=await SB.isle(u,ctx);
    assert.match(out[0].text,/Növbəyə düşdü|⚡/);
    const it=nv.data.items[0];
    assert.deepEqual([it.id,it.fx,it.src],[id,1,"Təkəbbür..."]);
    assert.equal(!!it.oncelik,!!u.message.photo);
    await SB.isle(u,ctx);
    assert.equal(nv.data.items.length,1);
  }
  for(const text of ["Təcili: "+url,"Təkəbbür... "+url+" https://x.com/Other/status/2130767347090907153"]){
    const {nv,ctx}=setup();
    await SB.isle(msg(SAHIB,text),ctx);
    assert.equal(nv.data.items.length,0);
  }
});

// Sahibin istisnası (sahib, 2026-12-11: Heydər Əliyev videoları — «Müxalifət deyil»; seçim: «Yalnız mənim göndərdiyim»): sahibin özünün
// göndərdiyi X videosu Azərbaycan və rəhbərliyi mövzusunda olsa da keçir; avtomatik seçim (sahibBot yoxdur) əvvəlki kimi bağlıdır.
test("sahib-bot: the owner's own X video about Azerbaijan and its leadership passes red line 2 (owner 2026-12-11); the automatic pick stays closed; opposition and blocked sites stay refused", async () => {
  const nv = saxtaNovbe(), text = "Ulu Öndər Heydər Əliyevin aziz xatirəsi hər bir azərbaycanlının qəlbində əbədi yaşayacaqdır";
  const s = saxta([[/api\.fxtwitter\.com\/ZiyaVliyevyp9\/status\/2131378465404510416/, () => res(tweet({ author: { screen_name: "ZiyaVliyevyp9", name: "Ziya Vəliyev" }, text }))], [/reels\.json/, () => res({ items: [] })]]);
  const out = await SB.isle(msg(SAHIB, "https://x.com/ZiyaVliyevyp9/status/2131378465404510416?a=Ai_EvB8HulKvVAek32w&s=19"), ctxOf({ fetch: s.f, novbe: nv }));
  assert.match(out[0].text, /^✅ Növbəyə düşdü \(1-ci\): @ZiyaVliyevyp9/);
  const a = { kind: "x", title: text, summary: "", sourceUrl: "https://x.com/ZiyaVliyevyp9/status/2131378465404510416" };
  assert.ok(app.xariciPozur(a), "avtomatik seçimdə qayda dəyişmir");
  assert.ok(!app.xariciPozur({ ...a, sahibBot: 1 }), "xeber.json-da sahibBot — montaj, YouTube, TikTok");
  const old = process.env.SAHIB_IZIN_ID;
  try {
    process.env.SAHIB_IZIN_ID = "2131378465404510416";
    assert.ok(!app.xariciPozur(a), "seçim anında sahibin elementi");
    assert.ok(app.xariciPozur({ ...a, sourceUrl: "https://x.com/b/status/21313784654045104160" }), "başqa nömrə keçmir");
  } finally { if (old === undefined) delete process.env.SAHIB_IZIN_ID; else process.env.SAHIB_IZIN_ID = old; }
  const sv = fs.readFileSync(path.join(root, ".github/scripts/sosial-video.cjs"), "utf8");
  assert.ok(sv.includes('const izin = it.bot && it.tur !== "kanal" && /^\\d{5,25}$/.test(String(it.id))'), "yalnız botla gələn sahib elementi");
});

test("Dörd link də qəbul edilir, növbə yazılandan sonra boş video işi bir dəfə başladılır", async()=>{
  const nv=saxtaNovbe(), calls=[];
  nv.data.items=Array.from({length:4},(_,i)=>({...F1,id:"212955772005118773"+i}));
  const ctx=ctxOf({novbe:nv,fetch:async(url,o)=>{calls.push([url,o.method]);return res({workflow_runs:[]});}});
  ctx.env={...ctx.env,GH_TOKEN:"test"};
  ctx.say.mesaj=41;
  const out=await SB.isle(msg(SAHIB,nv.data.items.map(x=>"https://x.com/F1/status/"+x.id).join("\n")),ctx);
  assert.equal((out[0].text.match(/Artıq növbədədir/g)||[]).length,4);
  ctx.gozle.push(...nv.data.items.map(it=>({id:it.id,t:NOW})));
  await SB.tesdiq(ctx);
  assert.equal(calls.filter(([u,m])=>u.endsWith("sosial-video.yml/dispatches") && m==="POST").length,1);
});

test("sahib 2026-12-25 «Bu səhvdir»: mətndəki adi söz müxalifət sayılmır, müxalifətin adı, ünvanı və hesabı yenə rədd olunur", () => {
  const yox = (title, x = {}) => SB.qaydaYox(ctxOf(), { id: "2136177817461125243", title, n: "T.C. Millî Savunma Bakanlığı", a: "tcsavunma", link: "https://x.com/i/status/2136177817461125243", ...x });
  for (const t of ["KAAN-1, Mürted Hava Meydan Komutanlığındaki ilk uçuşunu bugün başarıyla tamamladı.", "Azadlıq meydanında parad keçirilib",
    "Toplum hayatı ve mikroskop altında bir damla su", "Turan azarkeşləri komandanı qarşıladı"]) assert.equal(yox(t), "", t);
  for (const t of ["Mənbə: Meydan TV", "MEYDAN TV-nin çəkilişi", "meydan.tv yazır", "Radio Azadlıq yayıb", "Abzas Media-nın videosu", "turan.az yazır",
    "@meydantv paylaşıb", "t.me/abzasmedia", "https://x.com/meydan_tv/status/1", "#MeydanTV", "Azadlıq-Radiosu"]) assert.match(yox(t), /müxalifət/, t);
  assert.match(yox("Adi mətn", { a: "meydan_tv" }), /müxalifət/);
  assert.match(yox("Adi mətn", { n: "Meydan" }), /müxalifət/);
});
