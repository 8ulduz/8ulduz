// «Dinlə» (sahib, 2026-11-07: «dinlə funksiyasını mükəmməl şəkildə işə sal»; Edge-dəki təbii Azərbaycan səsi bəyənilib).
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"), path = require("node:path"), { pathToFileURL } = require("node:url");
const root = path.join(__dirname, "..");
const load = () => import(pathToFileURL(path.join(root, "assets/dinle.js")).href);

test("dinlə: reads the site's own summary without the title (owner 2026-11-24: «başlıqları oxumasın»), never the publisher's full text", async () => {
  const { textOf } = await load();
  assert.equal(textOf({ title: "Bakıda yağış", summary: "<p>Sabah  güclü yağış gözlənilir.</p>" }), "Sabah güclü yağış gözlənilir.");
  assert.equal(textOf({ title: "Bakıda yağış", summary: "Bakıda yağış. Sabah paytaxtda güclü yağış gözlənilir." }), "Sabah paytaxtda güclü yağış gözlənilir.", "xülasə başlıqla başlayırsa o hissə atılır");
  assert.equal(textOf({ title: "Başlıq!", summary: "" }), "Başlıq.", "mətn yoxdursa başlıq oxunur — səs boş qalmır");
  assert.equal(textOf({ title: "Eyni", summary: "Eyni mətn" }), "Eyni. mətn", "xülasə başlığın təkrarıdırsa başlıq");
  assert.equal(textOf({ title: "Görüş - Video", summary: "" }), "Görüş.", "nişan oxunmur");
  const js = fs.readFileSync(path.join(root, "assets/dinle.js"), "utf8");
  assert.ok(!/reader\.json|fetch\(/.test(js), "mənbənin tam mətni yüklənmir");
});

test("dinlə: long text is split for browsers that cut long utterances", async () => {
  const { chunks } = await load();
  const parts = chunks("Bir. " + "söz ".repeat(120) + "son.", 200);
  assert.ok(parts.length > 2 && parts.every(p => p.length <= 200));
  assert.equal(parts[0], "Bir.");
});

test("dinlə: the natural Azerbaijani voice (Edge) comes first, then any Azerbaijani; Turkish is never used for Azerbaijani news", async () => {
  const { pickVoice } = await load();
  const v = (name, lang, localService = true) => ({ name, lang, localService });
  const voices = [v("Microsoft Ahmet Online (Natural) - Turkish", "tr-TR", false), v("Some az", "az-AZ"), v("Microsoft Banu Online (Natural) - Azerbaijani (Azerbaijan)", "az-AZ", false), v("English", "en-US")];
  assert.equal(pickVoice(voices).voice.name, "Microsoft Banu Online (Natural) - Azerbaijani (Azerbaijan)");
  assert.equal(pickVoice(voices).lang, "az-AZ");
  assert.equal(pickVoice([...voices, v("Microsoft Babek Online (Natural)", "az-AZ", false)]).voice.name, "Microsoft Babek Online (Natural)");
  assert.equal(pickVoice([v("English", "en-US"), v("Google Türkçe", "tr-TR")]), null, "türk səsi Azərbaycan xəbərini oxumur");
  assert.equal(pickVoice([v("English", "en-US")]), null);
});

test("dinlə: every card has «Dinlə» next to «Paylaş»; the module loads only when pressed (speed red line)", () => {
  const js = fs.readFileSync(path.join(root, "assets/app.js"), "utf8");
  assert.ok(js.includes('<button type="button" class="share" data-act="dinle" data-id="${esc(a.id)}">${S.dinOn === a.id ? "■ Bitir" : "Dinlə"}</button><button type="button" class="share" data-act="share"'), "hər kartda «Paylaş»ın yanında «Dinlə»; oxunanda «■ Bitir» (sahib, 2026-11-07/08)");
  assert.ok(js.includes('onState: s => { S.dinOn = s.playing && s.id;'), "ayrıca pəncərə yoxdur: vəziyyət düymənin özündədir");
  assert.ok(!/\.dinle\{position:fixed/.test(fs.readFileSync(path.join(root, "assets/dinle.js"), "utf8")), "səs pəncərəsi yoxdur");
  assert.ok(js.includes('(S.dinle ||= import(`${ASSET}dinle.js`)'), "modul yalnız basılanda");
  assert.ok(!/<script[^>]+dinle\.js|modulepreload[^>]+dinle/.test(fs.readFileSync(path.join(root, "index.html"), "utf8")), "ilk açılışda yüklənmir");
});

test("dinlə: the Turkish fallback voice gets ə/x/q as the nearest Turkish sounds", async () => {
  const { forTurkish } = await load();
  assert.equal(forTurkish("Əliyev xalqa qəzet"), "Eliyev halga gezet");
});

// Saxta brauzer: hazır mp3 varsa o çalır (hər telefonda eyni təbii səs), yoxdursa cihazın səsi; növbəti xəbərinki əvvəlcədən götürülür.
function fakeEnv(hasFile) {
  const el = () => ({ tag: "", children: [], dataset: {}, style: {}, textContent: "", setAttribute() {}, append(c) { this.children.push(c); }, remove() {}, addEventListener() {},
    querySelector(sel) { return (this._q ||= {})[sel] ||= el(); }, set innerHTML(v) {}, get innerHTML() { return ""; } });
  const doc = { head: el(), body: el(), getElementById: () => null, createElement: el };
  const fetched = [], played = [], spoken = [], els = [];
  const fetchFn = async url => {
    fetched.push(url.split("?")[0]);
    if (url.includes("index.json")) return { ok: true, json: async () => ({ ids: hasFile ? ["aaaaaaaaaaaaaaaa", "cccccccccccccccc"] : [] }) };
    if (url.includes("/ses?")) { if (!env.ses) throw Error("şəbəkə yoxdur"); return { ok: env.ses === 200, status: env.ses }; }   // «dinle» serverinin cavabı: 503 = səs hazırlanır (standart)
    return { ok: true, arrayBuffer: async () => new ArrayBuffer(8) };
  };
  class AudioCtor { constructor() { this.src = ""; els.push(this); } get currentSrc() { return this.src; } play() { played.push(this.src); return Promise.resolve(); } pause() {} }
  const synth = { getVoices: () => [{ name: "Google Türkçe", lang: "tr-TR", localService: true }], speak: u => spoken.push(u), cancel() {}, pause() {}, resume() {} };
  class Utterance { constructor(t) { this.text = t; } }
  const env = { doc, fetchFn, AudioCtor, synth, Utterance, fetched, played, spoken, els, nav: {}, store: { getItem: () => null, setItem() {} }, ses: 503 };
  return env;
}
const flush = async (n = 10) => { for (let k = 0; k < n; k++) await new Promise(r => setImmediate(r)); };
const list = [{ id: "aaaaaaaaaaaaaaaa", title: "Xəbər bir", lang: "az" }, { id: "bbbbbbbbbbbbbbbb", title: "Xəbər iki", lang: "az" }, { id: "cccccccccccccccc", title: "Xəbər üç", lang: "az" }];

test("dinlə: the full-story natural-voice file plays first; when the story ends it stops (owner: it went on to the next story)", async () => {
  const { createPlayer, AUDIO } = await load();
  const env = fakeEnv(true), p = createPlayer({ list: () => list, ...env });
  await p.play(list[0]);
  assert.equal(p.mode, "file");
  assert.ok(env.played.some(s => s.startsWith("blob:")), "hazır səs faylı çalınır");
  assert.equal(env.spoken.length, 0, "cihaz səsi işə düşmür");
  assert.deepEqual(env.fetched, [AUDIO + "index.json", AUDIO + "aaaaaaaaaaaaaaaa.mp3"], "növbəti xəbərin səsi əvvəlcədən yüklənmir");
  assert.equal(AUDIO, "https://raw.githubusercontent.com/8ulduz/ses/main/", "səslər sayt reposunda yox, ayrıca reposdadır");
  assert.ok(env.played[0].startsWith("data:audio/wav"), "toxunuş anında element açılır (iPhone)");
  const el = env.els[0], playing = el.src, n = env.played.length;
  el.src = "data:audio/wav;x"; el.onended(); el.src = playing; await new Promise(r => setTimeout(r, 10));  // gecikən səssiz klip hadisəsi xəbəri bitirmir
  assert.equal(env.played.length, n, "növbəti xəbərə keçilmədi");
  el.onended(); await new Promise(r => setTimeout(r, 10));
  assert.equal(env.played.length, n, "xəbər bitəndə növbətiyə keçmir");
  assert.equal(p.playing, false, "xəbər bitəndə dayanır (sahib, 2026-11-08)");
  p.stop();
});

test("dinlə: without a prepared file or an Azerbaijani device voice the Turkish voice does not read; the button says «Səs hazırlanır…»", async t => {
  const { createPlayer } = await load();
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const env = fakeEnv(false), states = [], p = createPlayer({ list: () => list, ...env, onState: s => states.push({ ...s }) });
  await p.play(list[0]);
  assert.ok(!env.fetched.some(u => u.endsWith(".mp3")), "siyahıda olmayan xəbər üçün mp3 istənmir");
  assert.equal(env.spoken.length, 0, "türk səsi Azərbaycan xəbərini oxumur");
  assert.equal(states.at(-1).msg, "Səs hazırlanır…");
  t.mock.timers.tick(1e4); await flush(20);
  assert.equal(env.spoken.length, 0, "təkrar sorğuda da türk səsi yoxdur");
  p.stop();
});

test("dinlə: pressing «Dinlə» again on the story that is playing stops it (sahib, 2026-11-07)", async () => {
  const js = fs.readFileSync(path.join(root, "assets/app.js"), "utf8");
  assert.ok(js.includes(".then(p => p.playing && p.id === a?.id ? p.stop() : p.play(a))"), "ikinci basış dayandırır");
  const { createPlayer } = await load();
  const env = fakeEnv(true), p = createPlayer({ list: () => list, ...env });
  await p.play(list[0]);
  assert.equal(p.id, list[0].id); assert.equal(p.playing, true);
  p.stop();
  assert.equal(p.playing, false); assert.equal(p.id, undefined);
});

test("dinlə: pressing «Dinlə» on a slider card stops the slider (sahib, 2026-11-07)", () => {
  const js = fs.readFileSync(path.join(root, "assets/app.js"), "utf8");
  assert.ok(js.includes(`t.closest(".hero-strip")?.querySelector('.hero-pause[aria-pressed="false"]')?.click();`));
});

test("dinlə: the player reports its state to the button (playing at once, stopped after «Bitir»), no window of its own", async () => {
  const { createPlayer } = await load();
  const env = fakeEnv(true), states = [], p = createPlayer({ list: () => list, ...env, onState: s => states.push({ ...s }) });
  const started = p.play(list[0]);
  assert.deepEqual(states[0], { id: list[0].id, playing: true, msg: undefined }, "düymə dərhal «■ Bitir» olur");
  await started;
  p.stop();
  assert.equal(states.at(-1).playing, false);
  assert.equal(env.doc.body.children.length, 0, "səhifəyə pəncərə əlavə olunmur");
});

test("dinlə: while the voice is being prepared the button keeps «Səs hazırlanır…» (owner: it went back to «Dinlə»); a computer with an Azerbaijani voice reads at once", async t => {
  const { createPlayer } = await load();
  const js = fs.readFileSync(path.join(root, "assets/app.js"), "utf8");
  assert.ok(js.includes("if (s.msg && !s.playing) setTimeout("), "yalnız bitmiş vəziyyətin yazısı 3 saniyədən sonra «Dinlə» olur");
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const story = { ...list[0], title: "Klub prezidenti", source: "Sportinfo", sourceUrl: "https://www.sportinfo.az/1.html" };
  const env = fakeEnv(false), states = [];
  const p = createPlayer({ list: () => list, ...env, server: "https://dinle.example/ses", onState: s => states.push({ ...s }) });
  await p.play(story);
  env.els[0].onerror(); await flush();
  assert.deepEqual([states.at(-1).msg, states.at(-1).playing], ["Səs hazırlanır…", true]);
  t.mock.timers.tick(1e4); await flush();
  assert.equal(env.played.filter(s => s.startsWith("https://dinle.example/")).length, 2, "10 saniyə sonra yenidən soruşur");
  assert.deepEqual([states.at(-1).msg, states.at(-1).playing], ["Səs hazırlanır…", true], "yenidən soruşanda da yazı qalır");
  assert.equal(env.spoken.length, 0, "türk səsi ilə tələsik oxumur, Babəki gözləyir");
  p.stop();
  const env2 = fakeEnv(false);
  env2.synth.getVoices = () => [{ name: "Microsoft Babek Online (Natural) - Azerbaijani (Azerbaijan)", lang: "az-AZ", localService: false }];
  const p2 = createPlayer({ list: () => list, ...env2, server: "https://dinle.example/ses" });
  await p2.play(story);
  env2.els[0].onerror(); await flush(30);
  assert.equal(p2.mode, "tts", "kompüterdə (Edge) Babək cihazda var: gözləmədən oxuyur");
  // Mətn serveri yoxdur, xülasə yoxdur: mənbə, sonra başlıq (2026-11-24: başlıq yalnız belə halda)
  assert.equal(env2.spoken[0].text, "Sportinfo xəbər verir.");
  env2.spoken[0].onend();
  assert.equal(env2.spoken[1].text, "Klub prezidenti.");
  p2.stop();
});

test("dinlə: without a prepared voice the full text comes from the text server and the Azerbaijani device voice reads it at once", async () => {
  const { createPlayer } = await load();
  const env = fakeEnv(false), long = "Napoli klubunun prezidenti baş məşqçi ilə görüşüb və komandanın vəziyyətini müzakirə edib. ".repeat(4);
  env.synth.getVoices = () => [{ name: "Microsoft Babek Online (Natural) - Azerbaijani (Azerbaijan)", lang: "az-AZ", localService: false }];
  const base = env.fetchFn, asked = [];
  env.fetchFn = async (url, o) => url.startsWith("https://dinle.example/") ? (asked.push(url), { ok: true, json: async () => ({ text: long }) }) : base(url, o);
  const p = createPlayer({ list: () => list, ...env, worker: "https://dinle.example/" });
  await p.play({ ...list[0], title: "Klub prezidenti", source: "Sportinfo", sourceUrl: "https://www.sportinfo.az/1.html" });
  assert.deepEqual(asked, ["https://dinle.example/?u=" + encodeURIComponent("https://www.sportinfo.az/1.html") + "&l=az&t=" + encodeURIComponent("Klub prezidenti")]);
  assert.equal(p.mode, "tts");
  for (let k = 0; k < 50 && env.spoken.at(-1)?.onend; k++) { const u = env.spoken.at(-1), n = env.spoken.length; u.onend(); if (env.spoken.length === n) break; }  // hər hissə bitir, növbəti başlayır
  const said = env.spoken.map(u => u.text).join(" ");
  assert.ok(said.startsWith("Sportinfo xəbər verir. Napoli"), said.slice(0, 80));
  assert.equal(env.spoken[0].lang, "az-AZ");
  assert.ok(!said.includes("Klub prezidenti"), "başlıq oxunmur (sahib, 2026-11-24)");
  p.stop();
});

test("dinlə: the device voice reads the server's spoken form of an Azerbaijani story (numbers, dates and acronyms as words)", async () => {
  const { createPlayer } = await load();
  const env = fakeEnv(false), long = "Tədbir noyabrın 25-də keçiriləcək və ABŞ nümayəndələri də iştirak edəcək. ".repeat(4);
  env.synth.getVoices = () => [{ name: "Microsoft Babek Online (Natural) - Azerbaijani (Azerbaijan)", lang: "az-AZ", localService: false }];
  const say = "Tədbir noyabrın iyirmi beşində keçiriləcək və a be şe nümayəndələri də iştirak edəcək. ".repeat(4).trim();
  const base = env.fetchFn;
  env.fetchFn = async (url, o) => url.startsWith("https://dinle.example/") ? { ok: true, json: async () => ({ text: long, say }) } : base(url, o);
  const p = createPlayer({ list: () => list, ...env, worker: "https://dinle.example/" });
  await p.play({ ...list[0], title: "Tədbir", source: "APA", sourceUrl: "https://apa.az/1" });
  for (let k = 0; k < 50 && env.spoken.at(-1)?.onend; k++) { const u = env.spoken.at(-1), n = env.spoken.length; u.onend(); if (env.spoken.length === n) break; }
  const said = env.spoken.map(u => u.text).join(" ");
  assert.ok(said.startsWith("APA xəbər verir. Tədbir noyabrın iyirmi beşində"), said.slice(0, 80));
  assert.ok(!/25-də|ABŞ/.test(said), said.slice(0, 120));
  p.stop();
});

test("dinlə: with the «dinle» server the story streams at once (prepared voice or Azure Babək); not ready → «Səs hazırlanır…» and a retry", async () => {
  const { createPlayer } = await load();
  const env = fakeEnv(true), states = [], story = { ...list[0], title: "Klub prezidenti", source: "Sportinfo", sourceUrl: "https://www.sportinfo.az/1.html" };
  const p = createPlayer({ list: () => list, ...env, server: "https://dinle.example/ses", onState: s => states.push({ ...s }) });
  await p.play(story);
  const src = "https://dinle.example/ses?u=" + encodeURIComponent(story.sourceUrl) + "&id=" + story.id + "&t=" + encodeURIComponent("Klub prezidenti") + "&s=Sportinfo&br=12";
  assert.ok(env.played.includes(src), env.played.join(" | "));
  assert.equal(env.els[0].preload, "auto", "axın tam faylı gözləmədən başlayır");
  assert.equal(env.fetched.length, 0, "əlavə sorğu yoxdur: səs dərhal serverdən, 7 s mətn sorğusu yoxdur");
  assert.equal(p.mode, "file");
  env.els[0].onerror(); await flush();   // server: hələ hazır deyil (503)
  assert.equal(states.at(-1).msg, "Səs hazırlanır…");
  assert.equal(p.playing, true, "gözləyir, ikinci basış bitirir");
  p.stop();
});

test("Dinlə yalnız köhnə Babəkin tempini dəyişir, cari səs və Algieba eyni qalır",async()=>{
  const {createPlayer}=await load();
  const env=fakeEnv(true), ids=list.map(x=>x.id);
  const idx={ids,br:"+12%",brPrev:{[ids[0]]:"+15%"},g:[ids[2]]};
  const base=env.fetchFn;
  env.fetchFn=(url,o)=>url.includes("index.json") ? Promise.resolve(Response.json(idx)) : base(url,o);
  const p=createPlayer({list:()=>list,...env});
  for(const x of list){
    await p.play(x);
    const el=env.els[0];
    await el.onplaying();
    assert.equal(el.playbackRate,x.id===ids[0]?112/115:1);
    if(x.id===ids[0])assert.equal(el.preservesPitch,true);
  }
  p.stop();
});

test("Dinlə köhnə və yeni canlı səsi metadata ilə ayırır, işçinin cavabını gözləmədən çalır",async()=>{
  const {createPlayer}=await load();
  for(const old of [true,false]){
    const env=fakeEnv(false),base=env.fetchFn;
    let requests=0;
    env.fetchFn=(url,o)=>{
      if(!url.endsWith("/saglam"))return base(url,o);
      requests++;
      return Promise.resolve(new Response("ok edge",{headers:old ? {} : {"X-Babek-Rate":"+12%"}}));
    };
    const p=createPlayer({list:()=>list,...env,server:"https://dinle.example/ses"});
    for(const x of list){
      await p.play({...x,sourceUrl:"https://apa.az/1"});
      const el=env.els[0];
      assert.equal(el.playbackRate,1);
      await el.onplaying();
      assert.equal(el.playbackRate,old?112/115:1);
    }
    assert.equal(requests,1);
    p.stop();
  }
});

test("Dinlə gözləyən xəbərin sonradan hazır olan faylını özü tapır",async t=>{
  const {createPlayer}=await load();
  t.mock.timers.enable({apis:["setTimeout","Date"],now:1800000000000});
  const env=fakeEnv(false),base=env.fetchFn;
  const ready=fakeEnv(true);
  env.fetchFn=(url,o)=>(Date.now()>=1800000060000?ready.fetchFn:base)(url,o);
  const p=createPlayer({list:()=>list,...env});
  await p.play(list[0]);
  t.mock.timers.tick(60000); await flush(30);
  assert.equal(p.mode,"file");
  assert.ok(env.played.some(s=>s.startsWith("blob:")));
  p.stop();
});

test("Dinlə 503 davam etsə də yeni hazır faylı götürür", async t => {
  const { createPlayer } = await load();
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const env = fakeEnv(true);
  const p = createPlayer({ list: () => list, ...env, server: "https://dinle.example/ses" });
  await p.play({ ...list[0], sourceUrl: "https://apa.az/1" });
  env.els[0].onerror();
  await flush();
  t.mock.timers.tick(10000);
  await flush();
  env.els[0].onerror();
  await flush();
  assert.ok(env.els[0].currentSrc.startsWith("blob:"));
  p.stop();
});

test("Dinlə köhnə xülasə əvəzinə canlı oxunan yeni tam mətni ləngitmir", async () => {
  const { createPlayer } = await load();
  const env = fakeEnv(true), ids = [list[0].id];
  env.fetchFn = async url => url.includes("index.json") ? Response.json({ ids, q: ids, br: "+15%" }) :
    new Response("ok edge", { headers: { "X-Babek-Rate": "+12%" } });
  const p = createPlayer({ list: () => list, ...env, server: "https://dinle.example/ses" });
  await p.play({ ...list[0], sourceUrl: "https://apa.az/1" });
  await env.els[0].onplaying();
  assert.equal(env.els[0].playbackRate, 1);
  p.stop();
});

test("dinlə: a story in English, Russian or Turkish is read by the device voice of its own language, never by the Azerbaijani server (owner 2026-11-08: «dinlə düyməsi dillər üzrə dəyişmir»)", async () => {
  const { createPlayer, pickVoice } = await load();
  const v = (name, lang) => ({ name, lang, localService: true });
  assert.equal(pickVoice([v("Google Türkçe", "tr-TR"), v("Google US English", "en-US")], "en").voice.name, "Google US English");
  assert.equal(pickVoice([v("Google Türkçe", "tr-TR")], "ru"), null, "rus səsi yoxdursa türk səsi rus mətnini oxumur");
  const env = fakeEnv(true), states = [];
  env.synth.getVoices = () => [v("Google Türkçe", "tr-TR"), v("Google US English", "en-US")];
  const en = [{ id: "dddddddddddddddd", title: "Fire in the city", lang: "en", source: "Reuters", sourceUrl: "https://example.com/en1" }, { id: "eeeeeeeeeeeeeeee", title: "Second story", lang: "en" }];
  const p = createPlayer({ list: () => [...list, ...en], ...env, server: "https://dinle.example/ses", onState: s => states.push({ ...s }) });
  await p.play(en[0]);
  assert.ok(!env.played.some(s => s.startsWith("https://dinle.example/")), "Babək serverinə getmir");
  assert.ok(!env.fetched.some(u => /\.mp3$|index\.json$/.test(u)), "hazır Azərbaycan səsi axtarılmır");
  assert.equal(p.mode, "tts");
  assert.equal(env.spoken[0].lang, "en-US");
  // Mətn yoxdur: mənbə, sonra başlıq (başlıq yalnız belə halda oxunur, 2026-11-24)
  assert.equal(env.spoken[0].text, "Reuters reports.");
  env.spoken[0].onend();
  assert.equal(env.spoken[1].text, "Fire in the city.", "mətn türk hərflərinə çevrilmir");
  p.next(); await flush();
  assert.equal(env.spoken.at(-1).text, "Second story.", "«Növbəti» eyni dildəki xəbərə keçir");
  p.stop();
  const p2 = createPlayer({ list: () => list, ...env });
  await p2.play({ id: "ffffffffffffffff", title: "Şehirde yangın çıktı", lang: "tr" });
  assert.equal(env.spoken.at(-1).text, "Şehirde yangın çıktı.", "türk xəbəri türk səsi ilə, hərf dəyişmədən");
  assert.equal(env.spoken.at(-1).rate, 1);
  p2.stop();
  env.synth.getVoices = () => [v("Google Türkçe", "tr-TR")];
  const p3 = createPlayer({ list: () => list, ...env, onState: s => states.push({ ...s }) });
  await p3.play({ id: "1111111111111111", title: "Пожар в городе", lang: "ru" });
  assert.equal(states.at(-1).msg, "Cihazda bu dilin səsi yoxdur");
  assert.equal(p3.playing, false);
  p3.stop();
});

test("dinlə: the button and every message it can show change with the site language (owner 2026-11-08)", () => {
  const vm = require("node:vm");
  const dil = f => { const src = fs.readFileSync(path.join(root, f), "utf8").replace(/^export default /m, "globalThis.__d = ").replace(/^export (async )?function/gm, "$1function"); const ctx = vm.createContext({}); ctx.globalThis = ctx; vm.runInContext(src, ctx); return ctx; };
  const { makeTr } = dil("assets/dil.js");
  const js = fs.readFileSync(path.join(root, "assets/dinle.js"), "utf8");
  const msgs = [js.match(/const WAIT = "([^"]+)"/)[1]];
  for (const m of js.matchAll(/emit\(([^)]*)\)/g)) for (const s of m[1].matchAll(/"([^"]+)"/g)) msgs.push(s[1]);
  assert.ok(msgs.length >= 6, msgs.join(" | "));
  const app = fs.readFileSync(path.join(root, "assets/app.js"), "utf8");
  assert.ok(app.includes('"■ Bitir" : "Dinlə"'), "düymənin yazıları app.js-dədir");
  for (const [code, listen, stop] of [["en", "Listen", "■ Stop"], ["ru", "Слушать", "■ Стоп"], ["tr", "Dinle", "■ Durdur"]]) {
    const tr = makeTr(dil(`assets/dil-${code}.js`).__d);
    assert.equal(tr("Dinlə"), listen);
    assert.equal(tr("■ Bitir"), stop);
    for (const m of msgs) assert.notEqual(tr(m), m, `${code}: «${m}» tərcümə olunmayıb`);
  }
});

test("dinlə: a title with an apostrophe still stops at the end and still falls back (the browser serialises ' as %27 in currentSrc)", async () => {
  const { createPlayer } = await load();
  const env = fakeEnv(false), states = [];
  // Brauzer kimi: currentSrc ünvanın normallaşmış yazılışıdır
  class RealAudio extends env.AudioCtor { get currentSrc() { try { return new URL(this.src).href; } catch { return this.src; } } }
  const story = { ...list[0], title: "Türkiye's COP31 leadership", source: "Trend", sourceUrl: "https://trend.az/1.html" };
  const p = createPlayer({ list: () => list, ...env, AudioCtor: RealAudio, server: "https://dinle.example/ses", onState: s => states.push({ ...s }) });
  await p.play(story);
  assert.equal(p.mode, "file");
  env.els[0].onerror(); await flush();
  assert.deepEqual([states.at(-1).msg, states.at(-1).playing], ["Səs hazırlanır…", true], "503-də gözləmə yazısı çıxır");
  await p.play(story);
  env.els[0].onended(); await flush();
  assert.equal(states.at(-1).playing, false, "xəbər bitəndə düymə dayanır");
  p.stop();
});

// Audit 2026-11-29: səs elementi xətanın səbəbini demir, ona görə hər xəta (internet yoxdur, server çatmır, 404) «Səs hazırlanır…» yazısı ilə
// 4 dəqiqəlik təkrar dövrəsinə girirdi; hazır fayl və ya cihazın səsi dərhal işləyə bilərdi. İndi ilk xətada server bir dəfə soruşulur.
test("dinlə audit 2026-11-29: only a 503 waits for the voice — an unreachable server or another status falls back at once, a 200 retries at once", async t => {
  const { createPlayer } = await load();
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const story = { ...list[0], title: "Klub prezidenti", source: "Sportinfo", sourceUrl: "https://www.sportinfo.az/1.html" };
  const run = async ses => {
    const env = fakeEnv(false), states = [];
    env.ses = ses;
    const p = createPlayer({ list: () => list, ...env, server: "https://dinle.example/ses", onState: s => states.push({ ...s }) });
    await p.play(story);
    env.els[0].onerror(); await flush(30);
    return { env, states, p, server: env.played.filter(s => s.startsWith("https://dinle.example/")).length };
  };
  for (const ses of [0, 404, 500]) {
    const { env, states, p, server } = await run(ses);
    assert.equal(server, 1, `${ses}: server dərhal ehtiyata keçir`);
    assert.equal(env.spoken.length, 0, `${ses}: türk səsi oxumur`);
    assert.equal(states.at(-1).msg, "Səs hazırlanır…", `${ses}: Azərbaycan səsi yoxdursa gözləmə yazısı`);
    t.mock.timers.tick(3e4); await flush();
    assert.equal(env.spoken.length, 0, `${ses}: təkrar sorğuda da türk səsi yoxdur`);
    p.stop();
  }
  const busy = await run(503);
  assert.equal(busy.states.at(-1).msg, "Səs hazırlanır…", "503: səs hazırlanır, gözlənilir (əvvəlki kimi)");
  assert.equal(busy.env.spoken.length, 0);
  assert.equal(busy.env.fetched.filter(u => u === "https://dinle.example/ses").length, 1, "server bir dəfə soruşulur");
  busy.env.ses = 0; t.mock.timers.tick(1e4); await flush(30);
  busy.env.els[0].onerror(); await flush(30);
  assert.equal(busy.env.fetched.filter(u => u === "https://dinle.example/ses").length, 1, "sonrakı cəhdlərdə soruşulmur: gözləmə 503-dəndir");
  assert.equal(busy.states.at(-1).msg, "Səs hazırlanır…");
  busy.p.stop();
  const ready = await run(200);
  assert.equal(ready.server, 2, "200: səs artıq hazırdır — dərhal yenidən");
  assert.equal(ready.env.spoken.length, 0);
  ready.p.stop();
});

test("dinlə audit 2026-11-29: «next» after a story has ended continues from that story, not from the top of the list", async () => {
  const { createPlayer } = await load();
  const env = fakeEnv(true), p = createPlayer({ list: () => list, ...env });
  const same = list.filter(x => (x.lang || "az") === (list[1].lang || "az"));
  assert.ok(same.length >= 3, "sınaq siyahısında eyni dildə ən azı üç xəbər");
  await p.play(same[1]);
  p.stop();
  assert.equal(p.id, undefined);
  p.next(); await flush(30);
  assert.ok(p.id && p.id !== same[0].id && p.id !== same[1].id, "son oxunandan sonrakı xəbər: " + p.id);
});

// 2026-11-29 (suret-worker təklifi, koordinator): düyməyə ilk toxunuşda Dinlə serverinə bağlantı açılsın — yalnız toxunuşda (modul o anda
// yüklənir), ilk açılışa yeni sorğu yoxdur; ünvan config.js-dəndir və üçüncü tərəflər siyahısındadır.
test("dinlə 2026-11-29: the module preconnects to the voice server when it loads (the finger touches «Dinlə»), never at startup", async () => {
  const { preconnect } = await load();
  const made = [], doc = { createElement: tag => ({ tag }), head: { append: l => made.push(l) } };
  assert.equal(preconnect("https://dinle.v-z-muradov.workers.dev/ses", doc), "https://dinle.v-z-muradov.workers.dev");
  assert.deepEqual(made, [{ tag: "link", rel: "preconnect", href: "https://dinle.v-z-muradov.workers.dev" }], "yalnız mənşə (yol yox)");
  made.length = 0;
  for (const bad of ["", undefined, "ses", null]) assert.equal(preconnect(bad, doc), "", "server yazılmayıbsa bağlantı açılmır: " + bad);
  assert.equal(made.length, 0);
  assert.equal(preconnect("https://dinle.v-z-muradov.workers.dev/ses", undefined), "", "sənədsiz mühitdə sınmır");
  const src = fs.readFileSync(path.join(root, "assets/dinle.js"), "utf8");
  assert.ok(/\npreconnect\(\);\r?\n/.test(src), "modul yüklənən kimi (toxunuş anı)");
  const cfg = fs.readFileSync(path.join(root, "assets/config.js"), "utf8"), host = new URL(cfg.match(/sesServer: "([^"]+)"/)[1]).hostname;
  const third = JSON.parse(fs.readFileSync(path.join(root, "tests/fixtures/ucuncu-terefler.json"), "utf8"));
  assert.equal(third[host]?.vaxt, "klik", host + " üçüncü tərəflər siyahısında «klik» kimi qeydlidir");
  // ilk açılış: modul nə index.html-də, nə service worker-in ilkin keşində, nə də app.js-in açılış kodundadır — yalnız toxunuş və klikdə
  const app = fs.readFileSync(path.join(root, "assets/app.js"), "utf8");
  const index = fs.readFileSync(path.join(root, "index.html"), "utf8");
  assert.ok(!index.includes("dinle.js") && !index.includes(host) && !fs.readFileSync(path.join(root, "sw.js"), "utf8").includes("dinle.js"), "index.html-də nə modul, nə serverin ünvanı var (hazır kartlardakı «Dinlə» düyməsi istisna)");
  assert.ok(app.includes("['[data-act=\"dinle\"]', () => import(`${ASSET}dinle.js`).catch(() => {})]"), "toxunuş niyyəti modulu yükləyir");
  assert.equal(app.split("import(`${ASSET}dinle.js`)").length - 1, 2, "app.js-də modul yalnız iki yerdə yüklənir: toxunuş niyyəti və klik");
});

// Audit 2026-11-29: iPhone cihazın səsini yalnız toxunuşun içində başladır; play() isə speak()-ə səslərin siyahısını və mətni gözlədikdən
// sonra çatırdı. Real iPhone-da yoxlanmayıb — burada yalnız çağırışın toxunuş anında (sinxron) edildiyi təsbit olunur.
test("dinlə audit 2026-11-29: on an iPhone or iPad the device voice is primed inside the tap (a silent utterance, once); other devices are untouched", async () => {
  const { createPlayer } = await load();
  const story = { ...list[1], sourceUrl: "https://example.az/1" };
  const start = nav => { const env = fakeEnv(false), p = createPlayer({ list: () => list, ...env, nav }); const pending = p.play(story); return { env, p, pending, atTap: env.spoken.map(u => [u.text, u.volume]) }; };
  for (const nav of [{ userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1" }, { userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari/605.1.15", platform: "MacIntel", maxTouchPoints: 5 }]) {
    const r = start(nav);
    assert.deepEqual(r.atTap, [[" ", 0]], "toxunuş anında (heç bir gözləmədən əvvəl) səssiz boş cümlə");
    await r.pending; await flush(30);
    assert.equal(r.env.spoken.length, 1, "türk səsi Azərbaycan xəbərini oxumur");
    r.env.synth.getVoices = () => [{ name: "Microsoft Babek Online (Natural) - Azerbaijani (Azerbaijan)", lang: "az-AZ", localService: false }];
    await r.p.play(story); await flush(30);
    assert.ok(r.env.spoken.length >= 2 && r.env.spoken.slice(1).every(u => u.text.trim()), "sonra xəbərin özü Azərbaycan səsi ilə oxunur");
    const n = r.env.spoken.filter(u => u.text === " ").length;
    await r.p.play(story); await flush(30);
    assert.equal(r.env.spoken.filter(u => u.text === " ").length, n, "hazırlıq bir dəfədir");
    r.p.stop();
  }
  for (const nav of [{}, { userAgent: "Mozilla/5.0 (Linux; Android 14; Pixel 7) Chrome/130.0 Mobile Safari/537.36", maxTouchPoints: 5 }, { userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari/605.1.15", platform: "MacIntel", maxTouchPoints: 0 }]) {
    const r = start(nav);
    assert.deepEqual(r.atTap, [], "Android və kompüterdə hazırlıq yoxdur");
    await r.pending; await flush(30);
    assert.ok(r.env.spoken.every(u => u.text !== " "));
    assert.equal(r.env.spoken.length, 0, "Android və kompüterdə türk səsi Azərbaycan xəbərini oxumur");
    r.p.stop();
  }
});
