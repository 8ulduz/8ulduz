// İstənilən hesabdan video (sahib, 2026-11-29: «istənilən hesabdan götürək»; .github/scripts/video-hesab.cjs, .github/video-hesablar.json).
// Şəbəkə, Gemini və ffmpeg yoxdur: Business Discovery, mətn, fayl və kadr yoxlaması saxtadır.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs"), os = require("os"), path = require("path");
const H = require("../.github/scripts/video-hesab.cjs");
const SV = require("../.github/scripts/sosial-video.cjs");

const root = path.join(__dirname, "..");
const read = f => fs.readFileSync(path.join(root, f), "utf8");
const NOW = Date.parse("2026-11-29T10:00:00Z");
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), "hesab-"));
const iso = ms => new Date(ms).toISOString();
const app = require("../.github/scripts/topics.cjs").loadApp(root);
const xarici = a => app.xariciPozur(a);
const UZUN = "Блогер распаковывает новый смартфон Honor с выдвижной камерой и показывает, как она работает при съёмке видео и фото.";
const reel = (id, o = {}) => ({ id, media_product_type: "REELS", media_url: `https://cdn.ig.example/${id}.mp4`, permalink: `https://www.instagram.com/reel/${id}/`,
  timestamp: iso(NOW - 3 * 3600e3), caption: UZUN, view_count: 100000, ...o });

test("hesab: the list file — the owner's accounts, closed-file and inactive accounts out, bad names and opposition names dropped", () => {
  const { list, atilan } = H.hesablar();
  // Sahibin hesabları siyahının başındadır (heç oxunmamış hesablar arasında növbə siyahı sırası ilədir).
  assert.deepEqual(list.slice(0, 7).map(m => m.hesab), ["misteralexandross", "lebedkoss", "ars_service_sakh", "stellan.lab", "sherlock.znaet", "ai_grnero", "extremestars"]);
  // Telegram (koordinator, 2026-11-29): Instagram-da faylı bağlı olan extremestars_pro (aktiv: false qalır) — onun ictimai kanalı.
  assert.deepEqual(list[6], { hesab: "extremestars", ad: "Extreme Stars", dil: "ru", sahib: true, platforma: "telegram", kanal: "extremestars" });
  // Sahib, 2026-11-30: sahibin özünün göndərdiyi 7 hesab nişanlıdır (sahib: true) — sırada öndədir; «mənasız» sayılan günün hesabları çıxarılıb.
  assert.deepEqual(list.filter(m => m.sahib).map(m => m.hesab), list.slice(0, 7).map(m => m.hesab));
  for (const h of ["mercedes_centr05", "zheki444", "kreginaaa"]) assert.ok(!list.some(m => m.hesab === h), `${h} siyahıdan çıxarılıb`);
  // Koordinator, 2026-11-29 (sahib: «təkcə mən 10-larla mənbə vermişəm… Nə lazımdır et»): oxşar hesablar ölçüdən keçib əlavə olunub
  // (docs/video-hesablar-yoxlama.md) — ən azı 30 işlək hesab; adlar təkrarlanmır; Telegram qeydinin kanalı var; hər yeni qeydin əlavə günü yazılıb.
  // 2026-11-30 (sahib: «Rus saytlarından seçilən videolar əsasən mənasız idi»): say yox, keyfiyyət — maraq ölçüsündə (iş 46430686678) heç bir
  // videosu keçməyən 48 oxşar hesab çıxarıldı; qalır sahibin 7 hesabı və ölçüdən keçən 21 oxşar hesab (əvvəlki «ən azı 30» həddi 25 oldu).
  assert.ok(list.length >= 25, `işlək hesab ${list.length}`);
  assert.equal(new Set(list.map(m => m.hesab.toLowerCase())).size, list.length, "hesab adları təkrarlanmır (state açarlarıdır)");
  assert.ok(list.filter(m => m.platforma === "telegram").every(m => /^[A-Za-z][A-Za-z0-9_]{3,31}$/.test(m.kanal)));
  const xam = JSON.parse(read(".github/video-hesablar.json")).hesablar;
  assert.ok(xam.filter(m => m.aktiv === false && m.cixarilib).every(m => m.sebeb), "çıxarılan hər hesabın səbəbi yazılıb");
  assert.ok(xam.slice(8).every(m => /^\d{4}-\d{2}-\d{2}$/.test(m.elave || "") && m.movzu && m.dil), "yeni qeyd: əlavə günü, mövzu, dil");
  assert.ok(xam.find(m => m.hesab === "extremestars_pro").aktiv === false && !list.some(m => m.hesab === "extremestars_pro"));
  assert.ok(fs.existsSync(path.join(root, "docs/video-hesablar-yoxlama.md")), "rədd olunan namizədlər səbəbi ilə yazılıb");
  assert.ok(list.filter(m => m.platforma !== "telegram").every(m => !("kanal" in m)), "Instagram qeydləri dəyişmir");
  assert.deepEqual(atilan, []);
  const f = path.join(tmp(), "h.json");
  fs.writeFileSync(f, JSON.stringify({ hesablar: [{ hesab: "@ok.acc" }, { hesab: "pis ad!" }, { hesab: "xx", aktiv: false }] }));
  const r = H.hesablar(f);
  assert.deepEqual(r.list.map(m => m.hesab), ["ok.acc"]);
  assert.equal(r.atilan.length, 1);
});

test("hesab: filters — closed file, used, short caption (no facts), film/clip, Azerbaijan/leadership topic from a foreign source", () => {
  const m = { hesab: "misteralexandross" }, o = H.options({}), st = SV.readState("/yoxdur", NOW), arg = { now: NOW, o, state: st, policy: xarici };
  assert.deepEqual(H.suz(H.namized(reel("1"), m), arg), {});
  assert.equal(H.suz(H.namized(reel("2", { media_url: undefined }), m), arg).bos, "fayl bağlıdır");
  // Qısa izah seçimdə atılmır (koordinator, 2026-11-29): mətn videonun danışığından gələ bilər — hədd hazirla-dadır («text from the video itself» testi).
  assert.deepEqual(H.suz(H.namized(reel("3", { caption: "😂😂 #авто" }), m), arg), {});
  assert.match(H.suz(H.namized(reel("3q", { caption: `${UZUN} Промокод в 1xbet, лучшее казино.` }), m), arg).yox, /qumar və ya mərc/);
  assert.match(H.suz(H.namized(reel("4", { caption: `${UZUN} Официальный трейлер фильма, премьера сериала.` }), m), arg).yox || "", /film|xarici/);
  assert.match(H.suz(H.namized(reel("5", { caption: `${UZUN} Президент Азербайджана Ильхам Алиев посмотрел.` }), m), arg).yox, /xarici mənbə qaydası/);
  const c = H.namized(reel("6"), m); st.hv = { [c.id]: NOW / 1000 };
  assert.equal(H.suz(c, arg).bos, "işlənib", "eyni video bir dəfə");
  // Tezlik (sahib, 2026-11-30: «Rus saytlarından seçilən videolar əsasən mənasız idi… Arabir paylaşın»; koordinatorun düsturu): gündə 5,
  // 3 saatda ən çox 1, dalbadal iki hesab videosu yox; boş pəncərə hesabla doldurulmur (29 noyabrın «gündə 32, ara 30, hədəfdən az gedibsə
  // arasız» qaydası ləğv olunub). Yaş həddi yoxdur (arxiv). Köhnə (VIDEO_TEZLIK=kohne) — gündə 6, ara 120, 21 gün; söndürmə.
  assert.deepEqual(H.options({}), { on: true, perDay: 5, gapMin: 180, maxAgeH: 0, hedef: 4 });
  assert.deepEqual(H.options({ HESAB_GUNDE: "8", HESAB_ARA_MIN: "90" }), { on: true, perDay: 8, gapMin: 90, maxAgeH: 0, hedef: 4 }, "rəqəmlər Variables ilə dəyişir");
  const KOHNE = { VIDEO_TEZLIK: "kohne" };
  assert.deepEqual(H.options(KOHNE), { on: true, perDay: 6, gapMin: 120, maxAgeH: 24 * 21, hedef: 0 });
  const s2 = SV.readState("/yoxdur", NOW);
  assert.equal(H.due(s2, NOW, H.options(KOHNE)), "");
  s2.hv = { a: NOW / 1000 - 3600 };
  assert.match(H.due(s2, NOW, H.options(KOHNE)), /ara 120 dəq/);
  assert.match(H.due(s2, NOW, H.options({})), /son hesab videosu 60 dəq əvvəl \(ara 180 dəq\)/, "3 saatda ən çox 1");
  s2.hv = { a: NOW / 1000 - 181 * 60 };
  assert.equal(H.due(s2, NOW, H.options({})), "", "181 dəqiqə keçib");
  // Saatda neçə video getdiyindən asılı deyil: boş pəncərə hesabla doldurulmur.
  const bas0 = Math.floor(NOW / 3600e3) * 3600;
  s2.hv = { a: NOW / 1000 - 600 }; s2.pn = { [bas0 + 5]: { n: ["instagram"], tur: "kanal" } };
  assert.match(H.due(s2, NOW, H.options({})), /ara 180 dəq/, "bu saatda 1 video gedib — hesab yenə arasını gözləyir");
  // Dalbadal iki hesab videosu getmir: son PAYLAŞILAN video hesabdırsa (boş keçən pəncərə sayılmır) — ara dolsa da yox.
  s2.hv = { a: NOW / 1000 - 200 * 60 }; s2.pn = { [NOW / 1000 - 12000]: { n: ["instagram"], tur: "hesab" }, [NOW / 1000 - 900]: { n: [], s: "namizəd yoxdur" } };
  assert.match(H.due(s2, NOW, H.options({})), /dalbadal iki hesab videosu getmir/);
  assert.equal(H.sonNov(s2), "hesab");
  s2.pn[NOW / 1000 - 600] = { n: ["facebook", "instagram"], tur: "kanal" };
  assert.equal(H.due(s2, NOW, H.options({})), "", "arada başqa video gedib");
  // Gündə 5.
  s2.hv = Object.fromEntries(Array.from({ length: 5 }, (_, i) => [`g${i}`, NOW / 1000 - (i + 1) * 4 * 3600]));
  assert.match(H.due(s2, NOW, H.options({})), /24 saatda 5 hesab videosu \(hədd 5\)/);
  s2.pn = {};
  // Saatın sayı pəncərə jurnalındandır (state.pn): yalnız bu saatda Instagram-a gedənlər.
  const bas = Math.floor(NOW / 3600e3) * 3600;
  assert.equal(H.saatdaSay({ pn: { [bas + 60]: { n: ["facebook", "instagram"] }, [bas + 900]: { n: ["facebook"] }, [bas + 1800]: { n: [], s: "namizəd yoxdur" }, [bas - 60]: { n: ["instagram"] } } }, NOW), 1);
  assert.equal(H.saatdaSay({}, NOW), 0);
  // Arxiv: köhnə video da yarışır (yaş həddi yoxdur); köhnə tezlikdə 21 gündən köhnə video götürülmür.
  const kohneVideo = H.namized(reel("7", { timestamp: iso(NOW - 200 * 86400e3) }), m);
  assert.deepEqual(H.suz(kohneVideo, arg), {});
  assert.equal(H.suz(kohneVideo, { ...arg, o: H.options(KOHNE) }).bos, "köhnədir");
  // Rədd olunan 60 gün bir də yoxlanmır (state.hx).
  const rd = H.namized(reel("8"), m); st.hx = { [rd.id]: NOW / 1000 - 30 * 86400 };
  assert.equal(H.suz(rd, arg).bos, "işlənib");
  s2.hv = Object.fromEntries(Array.from({ length: 6 }, (_, i) => [`h${i}`, NOW / 1000 - 3 * 3600 * (i + 1)]));
  assert.match(H.due(s2, NOW, H.options(KOHNE)), /hədd 6/);
  assert.match(H.due(SV.readState("/yoxdur", NOW), NOW, H.options({ HESAB_VIDEO: "0" })), /HESAB_VIDEO=0/);
  assert.equal(H.sebekeSondu("youtube", { HESAB_YOUTUBE: "0" }), true);
  assert.equal(H.sebekeSondu("facebook", {}), false);
});

test("canlı seçim texnologiya hesablarını oxumur və qarışıq hesabdakı qadceti götürmür", async()=>{
  const asked=[], logs=[], dir=tmp();
  const x=await H.hazirla({now:NOW,state:SV.readState("/yoxdur",NOW),env:{FB_PAGE_TOKEN:"t",VIDEO_XEBER_CANLI:"1"},
    policy:xarici,dir,log:s=>logs.push(s),deps:{oxu:async()=>"",igHesab:async()=>"17841",
    igMedia:async h=>{asked.push(h);return {media:h==="lebedkoss"?[reel("11")]:[]}},
    indir:async (u,file)=>{fs.writeFileSync(file,"x");return ""},yaz:()=>null,olc:()=>null,
    metnYaz:async()=>({title:"Model nümayiş olundu",movzu:"qadcet",text:"Mətn."}),kadrYoxla:async()=>({ok:true})}});
  assert.ok(asked.includes("lebedkoss")&&!asked.includes("misteralexandross")&&!asked.includes("stellan.lab"));
  assert.equal(x,null);
  assert.match(logs.join(" "),/texnologiya videosu/);
});

test("hesab: selection — official file only, author credited on screen, blood check is a closed gate (no check → no video), the next candidate after a rejection", async () => {
  const dir = tmp(), logs = [], st = SV.readState("/yoxdur", NOW);
  const media = [reel("11", { view_count: 900000 }), reel("12", { view_count: 50000 })];
  // oxu: Telegram səhifəsi (siyahıdakı extremestars) — testdə şəbəkə yoxdur, boş cavab.
  // yaz: danışığın yazısı (testdə Python/Whisper yoxdur) — alınmadı; izah uzundur, mətn paylaşımdan. olc: müddət ölçülmür.
  const deps = (kadr) => ({ oxu: async () => "", igHesab: async () => "17841", igMedia: async h => ({ media: h === "misteralexandross" ? media : [] }), indir: async (u, file) => { fs.writeFileSync(file, "x"); return ""; },
    yaz: () => null, olc: () => null,
    metnYaz: async c => ({ title: "Bloger mexaniki kameralı yeni smartfonu sınaqdan keçirir", text: "t ".repeat(5) }), kadrYoxla: kadr });
  let x = await H.hazirla({ now: NOW, state: st, env: { FB_PAGE_TOKEN: "t" }, policy: xarici, dir, log: s => logs.push(s), deps: deps(async () => ({ ok: true })) });
  assert.equal(x.tur, "hesab");
  assert.equal(x.kind, "hesab");
  assert.equal(x.menbeVideo.kredit, "@misteralexandross (Instagram)");
  assert.equal(x.menbeVideo.url, "https://cdn.ig.example/11.mp4", "ən çox baxılan; fayl Business Discovery-nin media_url-udur");
  assert.equal(x.muellif, "@misteralexandross");
  // Kadr yoxlanmadı (Gemini, ffmpeg) — başqa müəllifin videosu getmir; namizəd atılmır, 45 dəqiqə gözləyir (koordinator, 2026-12-03).
  const st2 = SV.readState("/yoxdur", NOW);
  x = await H.hazirla({ now: NOW, state: st2, env: { FB_PAGE_TOKEN: "t" }, policy: xarici, dir, log: s => logs.push(s), deps: deps(async () => ({ gec: "Gemini cavab vermir" })) });
  assert.equal(x, null);
  assert.deepEqual(Object.values(st2.skip), [Math.floor(NOW / 1000) - 3 * 86400 + 45 * 60], "yalnız ilk namizəd, 45 dəqiqəlik");
  assert.ok(logs.some(s => /hesab videosu: kadrlar yoxlanmadı \(Gemini cavab vermir\) — yoxlanmamış video getmir, namizəd 45 dəq sonra yenidən/.test(s)), logs.join(" | "));
  // Qan/meyit: rədd olunan bir də sınanmır, növbəti namizəd.
  const st3 = SV.readState("/yoxdur", NOW); let n = 0;
  x = await H.hazirla({ now: NOW, state: st3, env: { FB_PAGE_TOKEN: "t" }, policy: xarici, dir, log: () => {}, deps: deps(async () => (n++ ? { ok: true } : { dayan: "qan" })) });
  assert.equal(x.menbeVideo.url, "https://cdn.ig.example/12.mp4");
  assert.equal(Object.keys(st3.skip).length, 1);
  assert.equal(await H.hazirla({ now: NOW, state: SV.readState("/yoxdur", NOW), env: { FB_PAGE_TOKEN: "t", HESAB_VIDEO: "0" }, policy: xarici, dir, log: () => {}, deps: deps(async () => ({ ok: true })) }), null);
  await assert.rejects(H.hazirla({ now: NOW, state: st, env: {}, dir, log: () => {} }), /xariciPozur/);
});

// Telegram kanalının ictimai səhifəsi (t.me/s/<kanal>, video-kanal.cjs tgKanal-ın oxuduğu quruluş).
function tgPost(id, o = {}) {
  const fwd = o.fwd ? '<div class="tgme_widget_message_forwarded_from accent_color">Forwarded from <a href="https://t.me/othercars">Other Cars</a></div>' : "";
  const video = o.video === false ? "" : `<video src="https://cdn4.telesco.pe/file/v${id}.mp4" class="tgme_widget_message_video"></video>`;
  return `<div class="tgme_widget_message_wrap"><div class="tgme_widget_message js-widget_message" data-post="extremestars/${id}">
<a class="tgme_widget_message_owner_name" href="https://t.me/extremestars"><span>Extreme Stars</span></a>${fwd}
${video}<time class="message_video_duration js-message_video_duration">${o.dur || "0:45"}</time>
<div class="tgme_widget_message_text js-message_text">${o.text || UZUN}</div>
<span class="tgme_widget_message_views">${o.views || "12.5K"}</span><time datetime="${iso(NOW - (o.saat || 5) * 3600e3)}" class="time">07:00</time></div></div>`;
}
const tgSehife = (kanal = "extremestars") => `<div class="tgme_channel_info_header_title"><span>Extreme Stars</span></div>
<div class="tgme_channel_info_header_username"><a href="https://t.me/${kanal}">@${kanal}</a></div>
` + [tgPost(101), tgPost(102, { video: false, dur: "5:12" }), tgPost(103, { fwd: true }), tgPost(104, { text: "Жесть 😱" }), tgPost(105, { dur: "4:30" })].join("\n");

test("hesab: Telegram second path (extremestars) — only posts with a direct mp4 from the channel's public page, no forwards, same filters and gates; no credit on screen", async () => {
  const f = path.join(tmp(), "h.json");
  fs.writeFileSync(f, JSON.stringify({ hesablar: [{ hesab: "extremestars_pro", aktiv: false }, { hesab: "extremestars", platforma: "telegram", kanal: "extremestars", dil: "ru" },
    { hesab: "pis", platforma: "telegram", kanal: "x!" }] }));
  const hl = H.hesablar(f);
  assert.deepEqual(hl.list.map(m => [m.hesab, m.platforma, m.kanal]), [["extremestars", "telegram", "extremestars"]]);
  assert.match(hl.atilan[0], /Telegram kanalının adı düzgün deyil/);
  const VK = require("../.github/scripts/video-kanal.cjs");
  const m = hl.list[0], o = H.options({}), st = SV.readState("/yoxdur", NOW), arg = { now: NOW, o, state: st, policy: xarici };
  const posts = VK.tgKanal(tgSehife()).postlar, c = id => H.tgNamized(posts.find(x => x.id === String(id)), m);
  assert.deepEqual(H.suz(c(101), arg), {}, "birbaşa mp4, mətn yetir");
  assert.equal(H.suz(c(102), arg).bos, "fayl bağlıdır", "«Media is too big» — fayl yoxdur, qoruma aşılmır");
  assert.match(H.suz(c(103), arg).bos, /yönləndirilib/, "başqa kanaldan yönləndirilmiş post müəllifin deyil");
  assert.deepEqual(H.suz(c(104), arg), {}, "qısa izah seçimdə atılmır — mətn danışıqdan gələ bilər (hədd hazirla-dadır)");
  assert.match(H.suz(c(105), arg).yox, /video 270 s/, "3 dəqiqədən uzun video yox");
  // Seçim: FB açarı olmadan da Telegram oxunur; kredit kadrda və mətndə yoxdur, video.json-da mənbə qalır; fayl t.me referer ilə.
  const dir = tmp(), logs = [], ref = [];
  const deps = (html, kadr = async () => ({ ok: true })) => ({ oxu: async u => (u === "https://t.me/s/extremestars" ? html : ""),
    indir: async (u, file, _f, r) => { ref.push([u, r]); fs.writeFileSync(file, "x"); return ""; }, yaz: () => null, olc: () => null,
    metnYaz: async () => ({ title: "Yolsuzluqda yük maşını palçıqdan çıxarılır", text: "t ".repeat(5) }), kadrYoxla: kadr });
  const x = await H.hazirla({ now: NOW, state: SV.readState("/yoxdur", NOW), env: {}, policy: xarici, dir, log: s => logs.push(s), file: f, deps: deps(tgSehife()) });
  assert.equal(x.kind, "hesab");
  assert.equal(x.menbeVideo.url, "https://cdn4.telesco.pe/file/v101.mp4");
  assert.equal(x.menbeVideo.kredit, "t.me/extremestars (Telegram)");
  assert.equal(x.sourceUrl, "https://t.me/extremestars/101");
  assert.deepEqual(x.esli, { metn: VK.metnTemiz(UZUN).slice(0, 600), hesab: "extremestars", platforma: "telegram", kanal: "extremestars" });
  assert.deepEqual(ref, [["https://cdn4.telesco.pe/file/v101.mp4", "https://t.me/"]]);
  assert.ok(logs.some(l => /t\.me\/extremestars \(Telegram\) — 5 video, 4-i faylla/.test(l)), logs.join("\n"));
  assert.ok(!logs.some(l => /FB_PAGE_TOKEN/.test(l)), "siyahıda Instagram yoxdursa açar soruşulmur");
  // Kanalın adı dəyişibsə (satılıb, başqasınındır) — götürülmür; kadr yoxlaması bağlı qapıdır.
  const l2 = [];
  assert.equal(await H.hazirla({ now: NOW, state: SV.readState("/yoxdur", NOW), env: {}, policy: xarici, dir, log: s => l2.push(s), file: f, deps: deps(tgSehife("baskakanal")) }), null);
  assert.ok(l2.some(l => /kanalın adı fərqlidir/.test(l)));
  assert.equal(await H.hazirla({ now: NOW, state: SV.readState("/yoxdur", NOW), env: {}, policy: xarici, dir, log: () => {}, file: f, deps: deps(tgSehife(), async () => ({ gec: "Gemini cavab vermir" })) }), null);
  // Gemini-yə gedən tapşırıq platformanı düz deyir.
  assert.match(H.promptOf({ m, metn: UZUN }), /Telegram-da bir müəllifin paylaşımıdır[\s\S]*Paylaşımın mətni \(Telegram\)/);
  assert.match(H.promptOf({ m: { hesab: "lebedkoss" }, metn: UZUN }), /Instagram-da bir müəllifin[\s\S]*Paylaşımın mətni \(Instagram\)/);
  // Hesabın adı tapşırığa düşmür: Gemini onu mətnə yazmasın (müəllif adı nə kadrda, nə mətndə — sahib, 2026-11-29; önizləmə 46296001211).
  assert.doesNotMatch(H.promptOf({ m: { hesab: "lebedkoss" }, metn: UZUN }), /lebedkoss/);
  assert.match(H.promptOf({ m, metn: UZUN }), /Müəllifin adını, ləqəbini, hesabının və kanalının adını başlıqda və mətndə yazma/);
});

// Koordinator, 2026-11-29 (sahib: «Material çatmır — … Qəbul etmirəm»; ilkin istək: «səsini kəsib tərcüməsini Az dilində verə bilərikmi»).
// Ölçü (iş 46290359468): altı hesabın 962 açıq videosundan yalnız 274-nün izahı ≥ 60 simvoldur, nümunədə isə 26 videonun 22-sində danışıq
// var. Mətn danışığın yazısından qurulur; hesabı sahib seçib — 15 istiqamət şərti yoxdur, qadağalar qalır.
const YAZI = "Ребята, вот такой смартфон выпустила компания Huawei и для него вот такой профессиональный объектив. Просто прикладываешь, он распознал, заходишь в камеру. Фотографии получаются очень чёткими даже вечером.";
const gemNet = (cavab, prompts = []) => async (url, o = {}) => {
  if (/models\?pageSize/.test(url)) return { ok: true, json: async () => ({ models: [] }) };
  const p = JSON.parse(o.body).contents[0].parts[0].text;
  prompts.push(p);
  const j = typeof cavab === "function" ? cavab(p) : cavab;
  return { ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text: JSON.stringify(j) }] } }] }) };
};
const GEM_ENV = { GEMINI_API_KEY: "g", VIDEO_GEMINI_WAIT_MS: "0" };
const QADCET = { uygun: true, movzu: "qadcet", maraq: 5, maraq_sebeb: "Qadcet kadrda aydın göstərilir.", basliq: "Huawei smartfonu üçün peşəkar obyektiv təqdim olunub",
  text: "Huawei şirkəti yeni smartfonu üçün ayrıca peşəkar obyektiv buraxıb. Obyektiv telefona yaxınlaşdırılan kimi tanınır və kamera açılır. Müəllifin sözlərinə görə, şəkillər axşam saatlarında da çox aydın alınır.", etiket: ["texnologiya", "smartfon", "kamera"] };

test("hesab: text from the video itself — the commentary is built from the speech transcript; no 15-direction requirement for the owner's accounts, the bans stay; Cyrillic left in the Azerbaijani text goes back for one fix; Gemini down → next cycle", async () => {
  const c = { ...H.namized(reel("21", { caption: "Как вам такое ребят ?🤓" }), { hesab: "misteralexandross" }), yazi: YAZI, yaziDil: "ru" };
  const prompts = [];
  let r = await H.metnYaz(c, { env: GEM_ENV, fetch: gemNet(QADCET, prompts), policy: xarici, log: () => {} });
  assert.equal(r.yox, undefined, JSON.stringify(r));
  assert.deepEqual([r.title, r.movzu], [QADCET.basliq, "qadcet"]);
  assert.equal(r.text, QADCET.text);
  assert.match(prompts[0], /videodakı danışığın yazısı \(müəllifin dilində\) və paylaşımın öz mətni var[\s\S]*Videodakı danışığın yazısı \(dil: ru\): Ребята, вот такой смартфон/);
  assert.match(prompts[0], /Rəqəmi yalnız mənbədə rəqəmlə yazılıbsa rəqəmlə yaz[\s\S]*Danışığın yazısı avtomatikdir/);
  // Yazı yoxdursa tapşırıq əvvəlki kimidir: mənbə yalnız paylaşımın mətni.
  assert.doesNotMatch(H.promptOf({ m: { hesab: "lebedkoss" }, metn: UZUN }), /danışığın yazısı/i);
  // Yumor — 15 istiqamətdən heç birinə düşmür, amma hesabı sahib seçib: keçir.
  const yumor = { uygun: true, movzu: "yumor", maraq: 4, maraq_sebeb: "Yumor kadrdan anlaşılır.", basliq: "Usta müştəriyə maşının axşam hazır olacağını deyir",
    text: "Usta müştəriyə maşının axşam hazır olacağını deyir. Müştəri buna inanmır və səbəbini soruşur. Usta gülərək təmirin çox vaxt aparmayacağını bildirir. Söhbət zarafatla bitir və hər ikisi gülür.", etiket: ["avto"] };
  r = await H.metnYaz(c, { env: GEM_ENV, fetch: gemNet(yumor), policy: xarici, log: () => {} });
  assert.equal(r.yox, undefined, JSON.stringify(r));
  assert.equal(r.movzu, "yumor");
  // Qadağalar qalır: mövzu (heyvan, təbiət, kosmos, siyasət, qumar, film, reklam), söz süzgəci, «uygun: false», mənbədə olmayan rəqəm.
  for (const movzu of H.MOVZU_YOX) assert.match((await H.metnYaz(c, { env: GEM_ENV, fetch: gemNet({ ...QADCET, movzu }), policy: xarici, log: () => {} })).yox, new RegExp(`qadağan mövzu \\(${movzu}\\)`));
  // Heyvan/təbiət/kosmos süzgəci əvvəlki kimidir (video-dil.cjs cixarilir: güclü istiqaməti olmayan mətndə).
  r = await H.metnYaz(c, { env: GEM_ENV, fetch: gemNet({ ...yumor, text: yumor.text.replace("Söhbət zarafatla bitir və hər ikisi gülür.", "Sonra zooparkdakı pələngdən danışırlar və hər ikisi gülür.") }), policy: xarici, log: () => {} });
  assert.match(r.yox, /heyvan, təbiət və ya kosmos/);
  r = await H.metnYaz(c, { env: GEM_ENV, fetch: gemNet({ ...QADCET, text: QADCET.text.replace("çox aydın alınır", "bukmeker saytında mərc oyunları üçün də yarayır") }), policy: xarici, log: () => {} });
  assert.match(r.yox, /qumar və ya mərc/);
  r = await H.metnYaz(c, { env: GEM_ENV, fetch: gemNet({ uygun: false }), policy: xarici, log: () => {} });
  assert.match(r.yox, /bu paylaşımdan video olmur/);
  r = await H.metnYaz(c, { env: GEM_ENV, fetch: gemNet({ ...QADCET, text: QADCET.text.replace("çox aydın alınır", "200 meqapiksellə alınır") }), policy: xarici, log: () => {} });
  assert.match(r.yox, /mənbədə olmayan rəqəm: 200/, "rəqəm danışığın yazısında və izahda yoxdur");
  // Kiril: azərbaycanca mətndə rus sözü qalıb → rədd yox, bir düzəliş; düzəlişdən sonra da qalırsa video olmur.
  const kiril = { ...QADCET, text: QADCET.text.replace("Huawei şirkəti", "Хуавей şirkəti") };
  const p2 = [], logs = [];
  r = await H.metnYaz(c, { env: GEM_ENV, fetch: gemNet(p => (/kiril hərfi qalıb/.test(p) ? { title: QADCET.basliq, text: QADCET.text } : kiril), p2), policy: xarici, log: s => logs.push(s) });
  assert.equal(r.yox, undefined, JSON.stringify(r));
  assert.equal(r.text, QADCET.text);
  assert.ok(p2.some(p => /içində kiril hərfi qalıb[\s\S]*şirkəti yeni smartfonu/.test(p)) && logs.some(s => /mətndə kiril hərfi — düzəlişə qaytarıldı/.test(s)), logs.join(" | "));
  r = await H.metnYaz(c, { env: GEM_ENV, fetch: gemNet(p => (/kiril hərfi qalıb/.test(p) ? { title: QADCET.basliq, text: kiril.text } : kiril)), policy: xarici, log: () => {} });
  assert.match(r.yox, /mətn yoxlamadan keçmədi: kiril hərfi/);
  r = await H.metnYaz(c, { env: {}, fetch: gemNet(QADCET), policy: xarici, log: () => {} });
  assert.match(r.gec, /GEMINI_API_KEY/);
});

test("hesab: selection from speech — short caption + speech → video; no speech + short caption → skipped (a frame description is no commentary); Whisper missing → kept for the next cycle; duration, profanity and gambling in the speech", async () => {
  const f = path.join(tmp(), "h.json");
  fs.writeFileSync(f, JSON.stringify({ hesablar: [{ hesab: "aaa.auto" }] }));
  const qisa = (id, o = {}) => reel(id, { caption: "Как вам? 🤓", ...o });
  const media = [qisa("a1", { view_count: 900000 }), qisa("a2", { view_count: 500000 })];
  const danisiq = { audio: true, dil: "ru", dil_p: 0.99, nitq_s: 40, soz: 30, metn: YAZI }, sessiz = { audio: true, dil: "en", dil_p: 0.33, nitq_s: 0, soz: 0, metn: "" };
  const qur = (yaz, { olc = () => ({ dur: 44 }), metn } = {}) => { const got = []; let son = "";
    return { got, deps: { oxu: async () => "", igHesab: async () => "17841", igMedia: async () => ({ media, after: "" }), indir: async (u, file) => { son = u; fs.writeFileSync(file, "x"); return ""; },
      yaz: () => yaz(son), olc, metnYaz: async c => { got.push(c); return metn || { title: QADCET.basliq, text: QADCET.text, movzu: "qadcet" }; }, kadrYoxla: async () => ({ ok: true }) } }; };
  const cagir = async (q, env = {}, state = SV.readState("/yoxdur", NOW)) => { const logs = [];
    const x = await H.hazirla({ now: NOW, state, env: { FB_PAGE_TOKEN: "t", ...env }, policy: xarici, dir: tmp(), log: s => logs.push(s), file: f, deps: q.deps });
    return { x, logs, state }; };
  // a1: danışıq yoxdur, izah qısadır → ötürülür və yadda qalır; a2: danışıq var → video, mətn danışıqdan.
  let q = qur(u => (/a1/.test(u) ? sessiz : danisiq)), r = await cagir(q);
  assert.equal(r.x.menbeVideo.url, "https://cdn.ig.example/a2.mp4");
  assert.deepEqual([r.x.metn_menbe, r.x.esli.yazi, r.x.esli.yazi_dil, r.x.movzu], ["danisiq", YAZI, "ru", "qadcet"]);
  assert.deepEqual([q.got.length, q.got[0].yazi, q.got[0].yaziDil], [1, YAZI, "ru"], "Gemini yalnız danışığı olan namizəd üçün çağırılır");
  assert.ok(r.logs.some(s => /ötürülür \(danışıq yoxdur \(0 s nitq, 0 söz\), mətn qısadır \(\d+ simvol\) — şərhə fakt yoxdur\) — https:\/\/www\.instagram\.com\/reel\/a1\//.test(s)), r.logs.join(" | "));
  assert.ok(r.logs.some(s => /mətn danışıqdan \(ru, 30 söz\), mövzu qadcet/.test(s)));
  const a1 = H.namized(media[0], { hesab: "aaa.auto" }).id;
  assert.ok(r.state.hx[a1] && r.state.skip[a1], "rədd 60 gün yadda qalır");
  assert.equal(r.state.hs["aaa.auto"], Math.floor(NOW / 1000), "son video gedən hesab yazılır");
  // Yazı alınmadı (Whisper qurulmadı): qısa izahlı namizəd itmir — bu dövrədə ötürülür, yaddaşa yazılmır.
  q = qur(() => null); r = await cagir(q);
  assert.equal(r.x, null);
  assert.deepEqual([Object.keys(r.state.hx), q.got.length], [[], 0]);
  assert.ok(r.logs.some(s => /indi ötürülür \(danışığın yazısı alınmadı/.test(s)));
  // VIDEO_YAZI=0: əvvəlki qayda — izah ≥ 60 simvol olmalıdır, yazı funksiyası çağırılmır.
  let cagirildi = 0;
  q = qur(() => { cagirildi++; return danisiq; }); r = await cagir(q, { VIDEO_YAZI: "0" });
  assert.deepEqual([r.x, cagirildi, Object.keys(r.state.hx).length], [null, 0, 2]);
  assert.ok(r.logs.some(s => /ötürülür \(danışıq yoxdur, mətn qısadır/.test(s)));
  // Müddət: 8 saniyədən qısa klip (montaj təkrarlamır) və 3 dəqiqədən uzun video götürülmür; yazı və Gemini çağırılmır.
  q = qur(() => danisiq, { olc: () => ({ dur: 5.4 }) }); r = await cagir(q);
  assert.equal(r.x, null);
  assert.ok(r.logs.some(s => /ötürülür \(video 5 s \(8–180 s olmalıdır\)\)/.test(s)) && q.got.length === 0);
  // Danışıqda söyüş (orijinal səs gedə bilər), qumar reklamı, Azərbaycan rəhbərliyi (qırmızı xətt 2) — video olmur.
  for (const [metn, re] of [[`${YAZI} Да тут сзади какие-то два пидораса пристроились.`, /danışıqda söyüş var/], [`${YAZI} Промокод в 1xbet, лучшее казино.`, /danışıqda qumar və ya mərc reklamı/],
    [`${YAZI} Президент Азербайджана Ильхам Алиев посмотрел этот телефон.`, /danışıq xarici mənbə qaydasından keçmir/]]) {
    q = qur(() => ({ ...danisiq, metn })); r = await cagir(q);
    assert.equal(r.x, null);
    assert.ok(r.logs.some(s => re.test(s)), r.logs.join(" | "));
    assert.equal(q.got.length, 0);
  }
});

// Koordinator, 2026-11-29: Gemini-nin pulsuz günlük limiti bitdi (500 sorğu) — bir videoya düşən sorğu azalsın, ucuz yoxlamalar əvvəl.
test("hesab: quota — the frame check rides in the text request (one Gemini call per candidate; the blood gate stays closed), at most 2 candidates reach Gemini per call", async () => {
  const c = { ...H.namized(reel("31", { caption: "Как вам такое ребят ?🤓" }), { hesab: "misteralexandross" }), yazi: YAZI, yaziDil: "ru", kadrlar: [Buffer.from("k1"), Buffer.from("k2")] };
  const bodies = [];
  const net = cavab => async (url, o = {}) => {
    if (/models\?pageSize/.test(url)) return { ok: true, json: async () => ({ models: [] }) };
    bodies.push(JSON.parse(o.body));
    return { ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text: JSON.stringify(cavab) }] } }] }) };
  };
  const temiz = { qan: false, cilpaq: false, usaq: false, uygunsuz: false, sebeb: "" };
  let r = await H.metnYaz(c, { env: GEM_ENV, fetch: net({ ...QADCET, ...temiz }), policy: xarici, log: () => {} });
  assert.deepEqual([r.title, r.kadr], [QADCET.basliq, { ok: true }]);
  const p = bodies[0].contents[0].parts;
  assert.equal(p.length, 5, "tapşırıq + 2 × (etiket, şəkil)");
  assert.deepEqual([p[1].text, p[2].inline_data.mime_type, p[2].inline_data.data], ["Kadr 1:", "image/jpeg", Buffer.from("k1").toString("base64")]);
  assert.match(p[0].text, /videonun 2 kadrı da var[\s\S]*"qan": true — yalnız kadrda ölüm anı[\s\S]*"etiket": \["\.\.\.", "\.\.\.", "\.\.\."\], "qan": false, "cilpaq": false, "usaq": false, "usaq_var": false, "usaq_zorakiliq": false, "yayim": false, "uygunsuz": false, "sebeb": "", "iddia_gorunur": true, "basliq_kadr": "", "qisa_kadr": "", "diktor_zidd": false\}/);
  // Mətn və kadr yoxlaması bir sorğudadır; ayrıca kadr sorğusu yoxdur (sonrakı sorğu varsa — dil qapısının mətn düzəlişidir, şəkilsiz).
  assert.equal(bodies.filter(b => b.contents[0].parts.length > 1).length, 1, "kadrlı bir sorğu");
  assert.ok(bodies.slice(1).every(b => /Azərbaycan dili redaktorusan/.test(b.contents[0].parts[0].text)), "qalanı yalnız dil düzəlişidir");
  // Qayda dəyişmir (VQ.kadrHokmu): qan, çılpaqlıq, azyaşlı, başlığa uyğun olmayan klip — video olmur.
  r = await H.metnYaz(c, { env: GEM_ENV, fetch: net({ ...QADCET, ...temiz, qan: true, sebeb: "Yerdə qan görünür" }), policy: xarici, log: () => {} });
  assert.equal(r.yox, "kadr: kadrda ölüm anı, qan və ya meyit görünür (Yerdə qan görünür)");
  r = await H.metnYaz(c, { env: GEM_ENV, fetch: net({ ...QADCET, ...temiz, cilpaq: true }), policy: xarici, log: () => {} });
  assert.match(r.yox, /^kadr: kadrda çılpaqlıq/);
  r = await H.metnYaz(c, { env: GEM_ENV, fetch: net({ ...QADCET, ...temiz, uygunsuz: true }), policy: xarici, log: () => {} });
  assert.match(r.yox, /^kadr: klip başlığın dediyini göstərmir/);
  // Cavabda kadr sahələri yoxdur: «yoxlanmadı» — ayrıca yoxlama lazımdır (bağlı qapı).
  r = await H.metnYaz(c, { env: GEM_ENV, fetch: net(QADCET), policy: xarici, log: () => {} });
  assert.deepEqual([r.title, r.kadr], [QADCET.basliq, { kecdi: "cavabda kadr sahələri yoxdur" }]);
  assert.deepEqual([H.kadrCavabi({ qan: false, cilpaq: false }), H.kadrCavabi(temiz)], [{ kecdi: "cavabda kadr sahələri yoxdur" }, { ok: true }]);
  // Kadrsız (çıxarıla bilmədi): tapşırıqda kadr bölməsi yoxdur, hökm də yoxdur.
  bodies.length = 0;
  r = await H.metnYaz({ ...c, kadrlar: [] }, { env: GEM_ENV, fetch: net(QADCET), policy: xarici, log: () => {} });
  assert.deepEqual([r.kadr, bodies[0].contents[0].parts.length, /kadrı da var/.test(bodies[0].contents[0].parts[0].text)], [undefined, 1, false]);

  // Seçim: mətn sorğusu kadrları yoxlayıbsa ayrıca kadr sorğusu getmir; yoxlamayıbsa ayrıca yoxlama işləyir və o da alınmasa video getmir.
  const f = path.join(tmp(), "h.json");
  fs.writeFileSync(f, JSON.stringify({ hesablar: [{ hesab: "aaa.auto" }] }));
  const media = [reel("b1", { view_count: 900000 }), reel("b2", { view_count: 800000 }), reel("b3", { view_count: 700000 })];
  const qur = (metn, kadrYoxla) => { const say = { metn: 0, kadr: 0, kadrlar: [] };
    return { say, deps: { oxu: async () => "", igHesab: async () => "17841", igMedia: async () => ({ media, after: "" }), indir: async (u, file) => { fs.writeFileSync(file, "x"); return ""; },
      yaz: () => null, olc: () => ({ dur: 30 }), kadrlar: () => [Buffer.from("k1"), Buffer.from("k2")],
      metnYaz: async cc => { say.metn++; say.kadrlar.push(cc.kadrlar.length); return metn(cc); }, kadrYoxla: async () => { say.kadr++; return kadrYoxla(); } } }; };
  const cagir = async q => { const logs = [], state = SV.readState("/yoxdur", NOW);
    const x = await H.hazirla({ now: NOW, state, env: { FB_PAGE_TOKEN: "t", HESAB_KADR_BIR: "1", ...q.env }, policy: xarici, dir: tmp(), log: s => logs.push(s), file: f, deps: q.deps });
    return { x, logs, state }; };
  const yazildi = { title: QADCET.basliq, text: QADCET.text, movzu: "qadcet" };
  let q = qur(() => ({ ...yazildi, kadr: { ok: true } }), () => ({ ok: true })), o = await cagir(q);
  assert.equal(o.x.menbeVideo.url, "https://cdn.ig.example/b1.mp4");
  assert.deepEqual([q.say.metn, q.say.kadr, q.say.kadrlar], [1, 0, [2]], "bir Gemini sorğusu: ayrıca kadr yoxlaması çağırılmır");
  assert.ok(o.logs.some(s => /kadrlar mətnlə bir sorğuda yoxlandı/.test(s)));
  q = qur(() => ({ ...yazildi, kadr: { kecdi: "cavabda kadr sahələri yoxdur" } }), () => ({ ok: true })); o = await cagir(q);
  assert.deepEqual([Boolean(o.x), q.say.metn, q.say.kadr], [true, 1, 1], "kadr sahələri yoxdur — ayrıca yoxlama");
  q = qur(() => ({ ...yazildi, kadr: { kecdi: "cavabda kadr sahələri yoxdur" } }), () => ({ gec: "Gemini cavab vermir" })); o = await cagir(q);
  assert.equal(o.x, null, "kadrlar yoxlanmadı — video getmir (bağlı qapı)");
  assert.ok(o.logs.some(s => /hesab videosu: kadrlar yoxlanmadı \(Gemini cavab vermir\) — yoxlanmamış video getmir, namizəd 45 dəq sonra yenidən/.test(s)), o.logs.join(" | "));
  assert.deepEqual(Object.values(o.state.skip), [Math.floor(NOW / 1000) - 3 * 86400 + 45 * 60], "namizəd 45 dəqiqə gözləyir");
  // Susmaya görə söndürülüb (HESAB_KADR_BIR verilməyib): mətn sorğusuna kadr getmir, qan yoxlaması əvvəlki kimi ayrıca sorğudur.
  q = qur(() => yazildi, () => ({ ok: true })); q.env = { HESAB_KADR_BIR: "" }; o = await cagir(q);
  assert.deepEqual([Boolean(o.x), q.say.metn, q.say.kadr, q.say.kadrlar], [true, 1, 1, [0]], "ölçüdən əvvəl: iki sorğu, qapı dəyişməyib");
  // Gemini payı: üç namizədin üçü də mətn yoxlamasından keçmir — yalnız ikisi soruşulur, üçüncü «yanmır» (növbəti dövrəyə qalır).
  q = qur(() => ({ yox: "Gemini: bu paylaşımdan video olmur" }), () => ({ ok: true })); o = await cagir(q);
  assert.deepEqual([o.x, q.say.metn, Object.keys(o.state.hx).length, H.GEMINI_CEHD], [null, 2, 2, 2]);
  assert.ok(o.logs.some(s => /bu dövrənin Gemini payı \(2 namizəd\) bitdi — qalanlar növbəti dövrədə/.test(s)), o.logs.join(" | "));
});

test("hesab: archive and pacing — 25 media per request, one page deeper when the fresh page is used up (cursor kept), accounts take turns, the Graph API budget is guarded (publishing uses the same token)", async () => {
  const m = { hesab: "aaa.auto" }, o = H.options({}), sec = Math.floor(NOW / 1000);
  const tezeler = [reel("t1"), reel("t2")], kohne1 = [reel("k1", { timestamp: iso(NOW - 90 * 86400e3), view_count: 700000 })], kohne2 = [reel("k2", { timestamp: iso(NOW - 300 * 86400e3) })];
  const idOf = x => H.namized(x, m).id;
  const sehifeler = { "": { media: tezeler, after: "CUR1" }, CUR1: { media: kohne1, after: "CUR2" }, CUR2: { media: kohne2, after: "" } };
  const cagir = async (state, list = [m]) => { const asked = [], logs = [];
    const pool = await H.namizedler({ list, state, now: NOW, o, env: { FB_PAGE_TOKEN: "t" }, fetch: async () => ({ ok: false }), policy: xarici, log: s => logs.push(s),
      deps: { igHesab: async () => "17841", igMedia: async (h, a) => { asked.push([h, a.after || ""]); return sehifeler[a.after || ""]; } } });
    return { pool, asked, logs }; };
  // Təzə səhifədə namizəd var: arxivə sorğu getmir.
  const st = SV.readState("/yoxdur", NOW);
  let r = await cagir(st);
  assert.deepEqual([r.pool.length, r.asked], [2, [["aaa.auto", ""]]]);
  // Təzələr gedib: bir səhifə dərinə; namizəd tapılan səhifədə kursor qalır.
  st.hv = Object.fromEntries(tezeler.map(x => [idOf(x), sec]));
  r = await cagir(st);
  assert.deepEqual([r.pool.map(c => c.id), r.asked, st.hc["aaa.auto"]], [[idOf(kohne1[0])], [["aaa.auto", ""], ["aaa.auto", "CUR1"]], "CUR1"]);
  assert.ok(r.logs.some(s => /@aaa\.auto arxivi — 1 video, 1-i faylla, 1 namizəd/.test(s)));
  // O səhifə də bitdi: kursor irəliləyir; növbəti dövrədə oradan; arxiv bitəndə "-" və bir də soruşulmur.
  st.hv[idOf(kohne1[0])] = sec;
  r = await cagir(st);
  assert.deepEqual([r.pool.length, st.hc["aaa.auto"]], [0, "CUR2"]);
  r = await cagir(st);
  assert.deepEqual([r.pool.map(c => c.id), r.asked.at(-1)], [[idOf(kohne2[0])], ["aaa.auto", "CUR2"]]);
  st.hv[idOf(kohne2[0])] = sec;
  r = await cagir(st);
  assert.equal(st.hc["aaa.auto"], "-");
  r = await cagir(st);
  assert.deepEqual(r.asked, [["aaa.auto", ""]], "arxiv bitib — yalnız təzə səhifə");
  // Sıra: baxışa görə, hesablar növbə ilə; son video gedən hesab axıra (eyni hesab dalbadal getmir).
  const c = (hesab, bal) => ({ id: `${hesab}${bal}`, m: { hesab }, bal });
  const pool = [c("a", 9), c("a", 8), c("b", 5), c("c", 7)];
  assert.deepEqual(H.sirala(pool, {}).map(x => x.id), ["a9", "c7", "b5", "a8"]);
  assert.deepEqual(H.sirala(pool, { hs: { a: 100, b: 50 } }).map(x => x.id), ["c7", "b5", "a9", "a8"]);
  assert.ok(H.bal({ baxis: 100, at: NOW - 86400e3 }, NOW) > H.bal({ baxis: 100, at: NOW - 30 * 86400e3 }, NOW), "son 7 günün videosu öndədir");
  assert.ok(H.bal({ baxis: 1000, at: NOW - 300 * 86400e3 }, NOW) > H.bal({ baxis: 100, at: NOW - 86400e3 }, NOW), "çox baxılan köhnə video da yarışır");
  // Klipi dalbadal rədd olunan hesab (önizləmə 46295070697: stellan.lab — rus yazısı kadrın özündədir): sırada arxaya keçir, 3 rəddən sonra
  // 24 saat oxunmur; videosu paylaşılanda sıfırlanır. Rədd olunan video 60 gün yadda qalır.
  const so = {};
  H.ortukReddi(so, { id: "v1", esli: { hesab: "a" } }, NOW);
  assert.deepEqual([so.ho.a.n, Object.keys(so.hx)], [1, ["v1"]]);
  assert.deepEqual(H.sirala(pool, so).map(x => x.id), ["c7", "b5", "a9", "a8"], "rədd alan hesab arxaya");
  H.ortukReddi(so, { id: "v2", esli: { hesab: "a" } }, NOW); H.ortukReddi(so, { id: "v3", esli: { hesab: "a" } }, NOW);
  const dl = [], dasked = [];
  const dargs = now => ({ list: [{ hesab: "a" }, { hesab: "bbb.tech" }], state: so, now, o, env: { FB_PAGE_TOKEN: "t" }, fetch: async () => ({ ok: false }), policy: xarici, log: s => dl.push(s),
    deps: { igHesab: async () => "17841", igMedia: async h => { dasked.push(h); return { media: [], after: "" }; } } });
  await H.namizedler(dargs(NOW + 3600e3));
  assert.deepEqual(dasked, ["bbb.tech"], "3 rəddən sonra hesab oxunmur");
  assert.ok(dl.some(s => /klipləri dalbadal rədd olunub, 24 saat oxunmur — @a/.test(s)));
  await H.namizedler(dargs(NOW + 25 * 3600e3));
  assert.ok(dasked.includes("a"), "24 saatdan sonra bir də sınanır");
  H.ortukSifirla(so, { esli: { hesab: "a" } });
  assert.equal(so.ho.a, undefined);
  // Yad örtük rədd edəndə seçim eyni dövrədə təkrarlanır: hesablar bir də oxunmur (Graph API), hovuz yaddaşdandır, növbə o biri hesabdadır.
  const hf = path.join(tmp(), "h.json");
  fs.writeFileSync(hf, JSON.stringify({ hesablar: [{ hesab: "aaa.auto" }, { hesab: "bbb.tech" }] }));
  const sh = SV.readState("/yoxdur", NOW), hasked = [], hl = [];
  const hdeps = { oxu: async () => "", igHesab: async () => "17841", igMedia: async h => { hasked.push(h); return { media: [reel(`${h}-1`, { view_count: h === "aaa.auto" ? 900000 : 1000 }), reel(`${h}-2`, { view_count: h === "aaa.auto" ? 800000 : 900 })], after: "" }; },
    indir: async (u, file) => { fs.writeFileSync(file, "x"); return ""; }, yaz: () => null, olc: () => null, metnYaz: async () => ({ title: "Bloger mexaniki kameralı yeni smartfonu sınaqdan keçirir", text: "t ".repeat(5) }), kadrYoxla: async () => ({ ok: true }) };
  const hcagir = () => H.hazirla({ now: NOW, state: sh, env: { FB_PAGE_TOKEN: "t" }, policy: xarici, dir: tmp(), log: s => hl.push(s), file: hf, deps: hdeps });
  const x1 = await hcagir();
  assert.equal(x1.esli.hesab, "aaa.auto");
  sh.skip[x1.id] = Math.floor(NOW / 1000); H.ortukReddi(sh, x1, NOW);   // ortukluSec-in etdiyi
  const x2 = await hcagir();
  assert.equal(x2.esli.hesab, "bbb.tech", "rədd alan hesabdan sonra növbə o biri hesabdadır");
  assert.deepEqual(hasked, ["aaa.auto", "bbb.tech"], "ikinci çağırışda Business Discovery soruşulmur");
  assert.ok(hl.some(s => /namizədlər bu dövrənin yaddaşından — 3/.test(s)), hl.join(" | "));
  // Graph API büdcəsi: istifadə 75%-ə çatanda bu dövrədə daha oxunmur, 20 dəqiqə hesablar oxunmur; sonra yenidən.
  assert.equal(H.yukOf('{"call_count":17,"total_cputime":0,"total_time":66}'), 66);
  assert.equal(H.yukOf(""), 0);
  const iki = [{ hesab: "aaa.auto" }, { hesab: "bbb.tech" }], s2 = SV.readState("/yoxdur", NOW), asked = [], logs = [];
  const yuklu = { igHesab: async () => "17841", igMedia: async h => { asked.push(h); return { media: [reel(`${h}-1`)], after: "", yuk: 80 }; } };
  const arg = st2 => ({ list: iki, state: st2, now: NOW, o, env: { FB_PAGE_TOKEN: "t" }, fetch: async () => ({ ok: false }), policy: xarici, log: s => logs.push(s), deps: yuklu });
  assert.equal((await H.namizedler(arg(s2))).length, 1);
  assert.deepEqual([asked, s2.hu], [["aaa.auto"], { t: sec, p: 80 }]);
  assert.ok(logs.some(s => /Graph API istifadəsi 80% — bu dövrədə daha oxunmur/.test(s)));
  assert.equal((await H.namizedler({ ...arg(s2), now: NOW + 10 * 60e3 })).length, 0);
  assert.equal(asked.length, 1, "20 dəqiqə Instagram hesabları oxunmur");
  assert.ok(logs.some(s => /Graph API istifadəsi 80% \(hədd 75%\) — Instagram hesabları 20 dəqiqə oxunmur, paylaşım qorunur/.test(s)));
  await H.namizedler({ ...arg(s2), now: NOW + 21 * 60e3 });
  assert.equal(asked.length, 2);
  // Sorğunun özü: 25 media, kursor yalnız düz formatda; istifadə başlıqdan; açar xəta mətnində görünmür.
  const urls = [];
  const net = body => async url => { urls.push(String(url)); return { headers: { get: k => (k === "x-app-usage" ? '{"call_count":3,"total_time":12}' : "") }, json: async () => body }; };
  const ok = { business_discovery: { media: { data: [reel("z1")], paging: { cursors: { after: "QVFIUnext" } } } } };
  let s = await H.igSehife("aaa.auto", { ig: "17841", env: { FB_PAGE_TOKEN: "gizli-acar-123456" }, fetch: net(ok) });
  assert.deepEqual([s.media.length, s.after, s.yuk], [1, "QVFIUnext", 12]);
  assert.match(decodeURIComponent(urls[0]), /business_discovery\.username\(aaa\.auto\)\{username,followers_count,media\.limit\(25\)\{/);
  await H.igSehife("aaa.auto", { ig: "17841", env: { FB_PAGE_TOKEN: "t" }, fetch: net(ok), after: "QVFIUnext" });
  assert.match(decodeURIComponent(urls[1]), /media\.after\(QVFIUnext\)\.limit\(25\)\{/);
  await H.igSehife("aaa.auto", { ig: "17841", env: { FB_PAGE_TOKEN: "t" }, fetch: net(ok), after: "pis){x}" });
  assert.match(decodeURIComponent(urls[2]), /media\.limit\(25\)\{/, "pozuq kursor sorğuya düşmür");
  s = await H.igSehife("aaa.auto", { ig: "17841", env: { FB_PAGE_TOKEN: "gizli-acar-123456" }, fetch: net({ error: { message: "Application request limit reached gizli-acar-123456", code: 4 } }) });
  assert.deepEqual([s.limit, /gizli-acar/.test(s.error), s.yuk], [true, false, 12]);
});

test("hesab: wiring — after our own news (only when no story fits), per-network switches, YouTube on (owner, 2026-11-29) with HESAB_YOUTUBE=0, foreign rule in montage/TikTok/YouTube", () => {
  const sv = read(".github/scripts/sosial-video.cjs");
  // Əvvəlki sıra (VIDEO_DUSTUR=0 və əl ilə növ): hesab videosu öz xəbər videomuzdan sonra. Düsturda yeri saatın bölgüsünə görədir (ayrıca test).
  const i = sv.lastIndexOf("const r = await xeberSec(xArgs, false);"), j = sv.lastIndexOf("const x = await hesabSec(");
  assert.ok(i > 0 && j > i, "hesab videosu öz xəbər videomuzdan sonra");
  assert.match(sv, /if \(x\.tur === "hesab" && VHS\.sebekeSondu\(net\.name, env\)\)/);
  // Arxiv (2026-11-29): gedən video 400 gün, rədd olunan 60 gün yadda qalır — eyni video bir dəfə; kursor və son hesab saxlanır.
  assert.match(sv, /hv: uzun\(s\.hv, 400\), hx: uzun\(s\.hx, 60\), hs: keep\(s\.hs\), hm: [^\n]*?, ho: /);
  // Seçimdən sonrakı rədd (yad örtük, son qapı) hesab üzrə sayılır, paylaşılanda sıfırlanır.
  assert.match(sv, /if \(x\.tur === "hesab"\) VHS\.ortukReddi\(args\.state, x, args\.now\);/);
  assert.match(sv, /if \(x\.tur === "hesab"\) VHS\.ortukReddi\(state, x, now\);/);
  assert.match(sv, /VHS\.ortukSifirla\(state, x\); return res; \}/);
  const st = SV.readState("/yoxdur", NOW);
  assert.deepEqual([st.hv, st.hx, st.hs, st.hc, st.ho], [{}, {}, {}, {}, {}]);
  const fst = path.join(tmp(), "s.json");
  fs.writeFileSync(fst, JSON.stringify({ hv: { a: NOW / 1000 - 300 * 86400, b: NOW / 1000 - 500 * 86400 }, hx: { c: NOW / 1000 - 30 * 86400, d: NOW / 1000 - 90 * 86400 }, hc: { lebedkoss: "QVFIUabc" }, hu: { t: 1, p: 66 } }));
  const s3 = SV.readState(fst, NOW);
  assert.deepEqual([Object.keys(s3.hv), Object.keys(s3.hx), s3.hc, s3.hu], [["a"], ["c"], { lebedkoss: "QVFIUabc" }, { t: 1, p: 66 }]);
  assert.match(read(".github/scripts/youtube.cjs"), /const ATLA = "maraqli,valyuta,bazar,icmal";/, "hesab YouTube-a gedir; 2026-11-30-dan dünya və X də");
  assert.ok(read(".github/workflows/youtube.yml").includes("HESAB_YOUTUBE: ${{ vars.HESAB_YOUTUBE }}"));
  assert.ok(read(".github/workflows/youtube.yml").includes("HESAB_YOUTUBE_ACIQ: ${{ vars.HESAB_YOUTUBE_ACIQ }}"));
  assert.match(read(".github/scripts/tiktok.cjs"), /m\.kind === "hesab" && env\.HESAB_TIKTOK === "0"/);
  const wf = read(".github/workflows/sosial-video.yml");
  assert.match(wf, /options: \[avtomatik, hava, xeber, maraqli, dunya, x, kanal, hesab, kino\]/);
  for (const k of ["HESAB_VIDEO", "HESAB_GUNDE", "HESAB_ARA_MIN", "HESAB_MARAQ_MIN", "VIDEO_DUSTUR", "AZ_SAATDA", "DUNYA_X_SAATDA", "VIDEO_SAAT_HEDEF", "FB_HESAB_EHTIYAT", "HESAB_FACEBOOK", "HESAB_INSTAGRAM"]) assert.ok(wf.includes(`${k}: \${{ vars.${k} }}`), k);
  assert.ok(wf.includes(".github/video-hesablar.json") && wf.includes(".github/scripts/video-hesab.cjs"), "checkout");
});

test("hesab: YouTube stops by itself on a platform signal (rejected, removed, blocked) and only the owner reopens it; strikes and claims are not visible", async () => {
  const Y = require("../.github/scripts/youtube.cjs");
  assert.equal(Y.hesabSiqnali({ status: { uploadStatus: "processed", privacyStatus: "public" } }), "");
  assert.equal(Y.hesabSiqnali(undefined), "", "statusun gəlməməsi silinmə deyil");
  assert.match(Y.hesabSiqnali({ status: { uploadStatus: "rejected", rejectionReason: "copyright" } }), /rejected.*copyright/);
  assert.match(Y.hesabSiqnali({ status: { uploadStatus: "processed" }, contentDetails: { regionRestriction: { blocked: ["DE", "US"] } } }), /2 ölkədə bloklanıb/);
  const now = Date.parse("2026-11-29T12:00:00Z"), sec = now / 1000;
  const state = { posted: { a: { t: sec - 3600, v: "AbCdEfGhIjK", k: "hesab" }, b: { t: sec - 3600, v: "ZzZzZzZzZzZ", k: "xeber" }, c: { t: sec - 60, v: "TeZeTeZeTeZ", k: "hesab" } } };
  const asked = [], logs = [];
  const f = async url => { asked.push(String(url)); return { status: 200, json: async () => ({ items: [{ id: "AbCdEfGhIjK", status: { uploadStatus: "rejected", rejectionReason: "copyright" } }] }) }; };
  const dur = await Y.hesabDurum({ state, access: "t", f, now, log: s => logs.push(s), env: {} });
  assert.equal(dur.hesab.v, "AbCdEfGhIjK");
  assert.match(asked[0], /videos\?part=status%2CcontentDetails&id=AbCdEfGhIjK$/, "yalnız başqasının görüntüsü olan videolar, 10 dəqiqədən köhnə (mənbəsiz xəbər yoxlanmır)");
  assert.ok(logs.some(s => /::error::youtube: «hesab» DAYANDIRILDI/.test(s)));
  const m = { kind: "hesab", id: "h1", title: "T" };
  assert.match(Y.hesabReason(m, {}, state.dur), /dayandırılıb.*YOUTUBE_ACIQ=/);
  assert.equal(Y.hesabReason({ kind: "xeber", source: "APA" }, {}, state.dur), "", "başqa növ dayanmır");
  assert.match(Y.hesabReason(m, { HESAB_YOUTUBE: "0" }, null), /HESAB_YOUTUBE=0/);
  // Yenidən: dayanmış növün videosu bir də sorğulanmır; açılış yalnız dayanmanın öz nömrəsi ilə (köhnə ad HESAB_YOUTUBE_ACIQ da).
  assert.equal(await Y.hesabDurum({ state, access: "t", f: async () => { throw new Error("sorğu olmamalıdır"); }, now, env: {} }), state.dur);
  assert.ok(Y.hesabAc(state, { HESAB_YOUTUBE_ACIQ: "1" }, now), "yanlış nömrə açmır");
  assert.equal(Y.hesabAc(state, { HESAB_YOUTUBE_ACIQ: String(sec) }, now), null);
  // Köhnə yazı (state.hesabDur) oxunub state.dur-a köçür.
  const old = { hesabDur: { t: 5, v: "OlDoLdOlDoL", sebeb: "x" } };
  assert.equal(Y.hesabAc(old, {}, now).hesab.v, "OlDoLdOlDoL");
  assert.equal(old.hesabDur, undefined);
  assert.ok(state.hesabYoxlandi.AbCdEfGhIjK, "həmin video bir də dayandırmır");
  assert.equal(Y.kindOf({ kind: "hesab" }), "hesab");
});

test("hesab: the owner's Telegram alert goes only to SAHIB_TELEGRAM (never the news channel); without it nothing is sent", async () => {
  const QH = require("../.github/scripts/qaynar-hesabat.cjs"), sent = [];
  const f = async (url, o) => { sent.push([String(url), JSON.parse(o.body)]); return { ok: true }; };
  assert.equal(await QH.sahibeYaz({ TELEGRAM_BOT_TOKEN: "1:a", TELEGRAM_CHAT: "@kanal" }, "x", f), false);
  assert.equal(sent.length, 0, "xəbər kanalına yazılmır");
  assert.equal(await QH.sahibeYaz({ TELEGRAM_BOT_TOKEN: "1:a", SAHIB_TELEGRAM: "12345" }, "dayandı", f), true);
  assert.equal(sent[0][1].chat_id, "12345");
  const wf = read(".github/workflows/qaynar-hesabat.yml");
  // YouTube və video siyahısı yalnız oxunur. Yeganə saxlanan keş hesabatın öz dayanma yaddaşıdır (.qaynar-hesabat, 2026-12-06).
  const saxla = wf.split(/\n(?=\s*- name:)/).filter(b => /actions\/cache\/save@/.test(b));
  assert.ok(wf.includes("restore-keys: youtube-state-"), "YouTube siyahısı oxunur");
  assert.ok(saxla.length <= 1 && saxla.every(b => /^\s+path: \.qaynar-hesabat\s*$/m.test(b) && !/\.youtube|\.sosial-video/.test(b)), "YouTube siyahısı yalnız oxunur");
});

// Tam tərcümə (sahib, 2026-12-01, proyektor videosu iş 46590117336: «Axıra qədər bütün tərcümə verilməlidir ki, mənası olsun videonun»).
// Xarici danışığın hər hissəsi (Whisper hisseler) mövcud mətn sorğusunda tərcümə olunur; dil/rəqəm/qayda yoxlamasından keçir; ≥ 90% əhatə.
test("tam tərcümə: every foreign-speech segment is translated in the same text request — numbered segments in the prompt, a full translation per segment, numbers checked, ≥ 90% of the speech covered, otherwise no video", async () => {
  const VY = require("../.github/scripts/video-yazi.cjs"), D = require("../.github/scripts/video-dil.cjs").dil();
  const y = { audio: true, dil: "ru", dil_p: 0.99, soz: 40, nitq_s: 20, metn: YAZI, hisseler: [
    { b: 0, s: 5.2, m: "Ребята, вот такой смартфон выпустила компания Huawei." }, { b: 5.2, s: 11, m: "И для него вот такой профессиональный объектив." },
    { b: 11, s: 17.5, m: "Просто прикладываешь, он распознал, и камера открывается." }, { b: 181, s: 186, m: "Это уже за окном кадра." }] };
  assert.equal(VY.xariciDanisiq(y, D, {}), true);
  for (const dil of ["az", "aze", "az-Latn-AZ", "tr", "tur", "TR_tr", " tr-TR "]) {
    assert.equal(VY.tercumesiz(dil), true, dil);
    assert.equal(VY.xariciDanisiq({ ...y, dil }, D, {}), false, dil);
  }
  for (const dil of ["ru", "en-TR", "tk", "trg", "az/ru", "tr+en", "", undefined]) assert.equal(VY.tercumesiz(dil), false, dil);
  assert.equal(VY.xariciDanisiq(y, D, { TERCUME_TAM: "0" }), false);
  assert.equal(VY.xariciDanisiq({ ...y, soz: 2 }, D, {}), false, "2 söz — danışıq deyil");
  assert.equal(VY.xariciDanisiq({ ...y, dil_p: 0.432, soz: 6 }, D, {}), true, "qısa nitqdə «small» dil əminliyi 0,43 (@Ronieutd 2128497642644885828): tərcümə hazırlanır");
  assert.equal(VY.xariciDanisiq({ ...y, dil_p: 0.432, dil: "az" }, D, {}), false, "dil az — dil əminliyi aşağı olsa da tərcümə yoxdur");
  assert.equal(VY.xariciDanisiq({ ...y, dil_p: 0.2 }, D, {}), false, "0,3-dən aşağı əminlik — danışıq sayılmır");
  const segs = VY.seqmentler(y);
  assert.equal(segs.length, 3, "klipin göstərilən pəncərəsindən (180 s) kənar hissə yoxdur");
  const c = { ...H.namized(reel("21", { caption: "Как вам такое ребят ?🤓" }), { hesab: "misteralexandross" }), yazi: YAZI, yaziDil: "ru", seqmentler: segs };
  const TR = ["Uşaqlar, Huawei şirkəti belə bir smartfon buraxıb.", "Onun üçün də belə peşəkar obyektiv var.", "Sadəcə yaxınlaşdırırsan, o tanıyır və kamera açılır."];
  const prompts = [];
  let r = await H.metnYaz(c, { env: { ...GEM_ENV, TERCUME_MENA: "0" }, fetch: gemNet({ ...QADCET, tercume: TR }, prompts), policy: xarici, log: () => {} });
  assert.equal(r.yox, undefined, JSON.stringify(r));
  assert.match(prompts[0], /"tercume": videodakı danışıq xarici dildədir \(ru\)\. Aşağıdakı nömrələnmiş hissələrin HƏR BİRİNİ/);
  assert.match(prompts[0], /\[1\] 0\.0–5\.2: Ребята, вот такой смартфон[\s\S]*\[3\] 11\.0–17\.5: Просто прикладываешь/);
  assert.match(prompts[0], /"tercume": \["\.\.\.", "\.\.\.", "\.\.\."\], "adlar": \[\{"o": "\.\.\.", "az": "\.\.\."\}\]\}/);
  assert.deepEqual(r.tercume, { dil: "ru", ehate: 1, seqmentler: [{ b: 0, s: 5.2, az: TR[0] }, { b: 5.2, s: 11, az: TR[1] }, { b: 11, s: 17.5, az: TR[2] }] });
  // Hissənin tərcüməsi boşdur (anlaşılmır): əhatə 63% — video getmir.
  r = await H.metnYaz(c, { env: { ...GEM_ENV, TERCUME_MENA: "0" }, fetch: gemNet({ ...QADCET, tercume: [TR[0], TR[1], ""] }), policy: xarici, log: () => {} });
  assert.match(r.yox, /tərcümə danışığın 63%-ni əhatə edir \(ən az 90%\) — tərcüməsiz video getmir/);
  // Sayı tutmur, tərcümə yoxdur, mənbədə olmayan rəqəm.
  assert.match((await H.metnYaz(c, { env: { ...GEM_ENV, TERCUME_MENA: "0" }, fetch: gemNet({ ...QADCET, tercume: [TR[0]] }), policy: xarici, log: () => {} })).yox, /hissələrin sayı tutmur \(1\/3\)/);
  assert.match((await H.metnYaz(c, { env: { ...GEM_ENV, TERCUME_MENA: "0" }, fetch: gemNet(QADCET), policy: xarici, log: () => {} })).yox, /hissələrin sayı tutmur \(0\/3\)/);
  assert.match((await H.metnYaz(c, { env: { ...GEM_ENV, TERCUME_MENA: "0" }, fetch: gemNet({ ...QADCET, tercume: [TR[0], "Onun üçün 300 manatlıq obyektiv var.", TR[2]] }), policy: xarici, log: () => {} })).yox, /mənbəsində olmayan rəqəm: 300/);
  // Tərcümədə kiril qalıb — dil qapısı/qayda saxlayır.
  assert.match((await H.metnYaz(c, { env: { ...GEM_ENV, TERCUME_MENA: "0" }, fetch: gemNet({ ...QADCET, tercume: [TR[0], "Для него объектив var.", TR[2]] }), policy: xarici, log: () => {} })).yox, /tərcümə yoxlamadan keçmədi/);
  // Hissə yoxdursa (danışıq azərbaycancadır və ya yoxdur) tapşırıqda tərcümə yoxdur.
  assert.doesNotMatch(H.promptOf({ ...c, seqmentler: [] }), /"tercume"/);
});

// İkinci rəy (2026-12-01, iş 46624553264): seçimdə «small» kanal klipini «az 0.6» eşitdi, montajın səs qrupu (large-v3-turbo) «tr 0.95» —
// xarici danışıqlı video tərcüməsiz qaldı, pəncərə itdi. İndi seçimdə də az/tr əmin deyilsə qərar montajın modeli ilə verilir.
test("danışığın yazısı: an unsure az/tr answer gets the montage model's second opinion (large-v3-turbo from the listening cache); a sure or foreign answer does not", () => {
  const VY = require("../.github/scripts/video-yazi.cjs"), os = require("os");
  const qov = fs.mkdtempSync(path.join(os.tmpdir(), "asr-"));
  const cavablar = [], env = { VIDEO_DINLE_QOVLUQ: qov };
  const run = cavab => (cmd, args, o) => {
    if (args[0] === "-c") return { status: 0 };
    cavablar.push({ model: o.env.YAZI_MODEL || "small", qov: o.env.YAZI_QOVLUQ || "" });
    return { stdout: JSON.stringify(cavab(o.env.YAZI_MODEL)) + "\n" };
  };
  const small = { audio: true, dil: "az", dil_p: 0.6, soz: 21, nitq_s: 10.3, metn: "Dün müğrem bu dərdəşkindir", hisseler: [{ b: 0, s: 5, m: "Dün müğrem" }] };
  const turbo = { audio: true, dil: "tr", dil_p: 0.95, soz: 21, nitq_s: 10.3, metn: "Bilmiyorum", hisseler: [{ b: 0, s: 5, m: "Bilmiyorum" }] };
  const logs = [];
  const y = VY.yaz("v.mp4", { env, log: s => logs.push(s), run: run(m => (m === "large-v3-turbo" ? turbo : small)) });
  assert.deepEqual([y.dil, y.dil_p, y.ikinci], ["tr", 0.95, { dil: "az", dil_p: 0.6 }]);
  assert.deepEqual(cavablar, [{ model: "small", qov: "" }, { model: "large-v3-turbo", qov }], "turbo geri dinləmənin keşindən");
  assert.ok(logs.some(s => /az 0\.6 əmin deyil, ikinci rəy large-v3-turbo: tr 0\.95, 21 söz/.test(s)), logs.join(" | "));
  assert.equal(VY.xariciDanisiq(y, require("../.github/scripts/video-dil.cjs").dil(), {}), false, "ikinci rəy türkcəni təsdiqləyib, tərcümə hazırlanmır");
  // Əmin az, xarici dil, keş yoxdur, söndürülüb — ikinci rəy yoxdur.
  for (const [ad, c, e] of [["əmin az", { ...small, dil_p: 0.9 }, env], ["ingiliscə", { ...small, dil: "en" }, env], ["keş yoxdur", small, {}], ["söndürülüb", small, { ...env, YAZI_IKINCI: "0" }], ["az söz", { ...small, soz: 2 }, env]]) {
    cavablar.length = 0;
    VY.yaz("v.mp4", { env: e, log: () => {}, run: run(() => c) });
    assert.equal(cavablar.length, 1, ad);
  }
  // İkinci rəy alınmasa birinci qalır.
  const y2 = VY.yaz("v.mp4", { env, log: () => {}, run: run(m => (m === "large-v3-turbo" ? { xeta: "model" } : small)) });
  assert.equal(y2.dil, "az");
  const wf = fs.readFileSync(path.join(__dirname, "..", ".github", "workflows", "sosial-video.yml"), "utf8"), sec = wf.slice(wf.indexOf("- name: Xəbər seç"), wf.indexOf("\n      - ", wf.indexOf("- name: Xəbər seç") + 10));
  assert.match(sec, /VIDEO_DINLE_QOVLUQ: \/home\/runner\/\.cache\/dil-asr/, "seçim addımı keşin yerini bilir");
  assert.ok(wf.indexOf("- name: Dinləmə modelinin keşi") < wf.indexOf("- name: Xəbər seç"), "keş seçimdən əvvəl bərpa olunur");
});

// Başlıq, kadr və diktor uyğunluğu (sahib, 2026-12-07 — metro/eskalator, iş 47833963728; tests/basliq-kadr-uygun.test.cjs): hesab yolunda
// ayrıca kadr yoxlaması kadra uyğun başlıq qaytaranda hazirla onu x-ə yazır (köhnə qısa başlıq atılır); yoxlama saytın qaydasını alır.
// Birgə rejimdə (HESAB_KADR_BIR=1) eyni cavabdakı uyğun başlıq yazılan başlığın yerinə keçir; diktor ziddiyyəti videonu saxlayır.
test("hesab: metro-type mismatch — the frame-matched title replaces the written one (separate and in-text frame check); a narrator on another subject stops it", async () => {
  const f = path.join(tmp(), "h.json");
  fs.writeFileSync(f, JSON.stringify({ hesablar: [{ hesab: "aaa.auto" }] }));
  const media = [reel("m1", { caption: "Как вам? 🤓", view_count: 900000 })], danisiq = { audio: true, dil: "ru", dil_p: 0.99, nitq_s: 40, soz: 30, metn: YAZI };
  const YENI = "Bloger smartfona taxılan obyektivi kamerada göstərir", logs = [], soruldu = [];
  const x = await H.hazirla({ now: NOW, state: SV.readState("/yoxdur", NOW), env: { FB_PAGE_TOKEN: "t" }, policy: xarici, dir: tmp(), log: s => logs.push(s), file: f,
    deps: { oxu: async () => "", igHesab: async () => "17841", igMedia: async () => ({ media, after: "" }), indir: async (u, file) => { fs.writeFileSync(file, "x"); return ""; },
      yaz: () => danisiq, olc: () => ({ dur: 44 }), metnYaz: async () => ({ title: QADCET.basliq, text: QADCET.text, movzu: "qadcet", qisa: "Huawei obyektivi təqdim olundu" }),
      kadrYoxla: async (g, o) => { soruldu.push([g.title, typeof o.policy]); return { ok: true, basliq: YENI, qisa: "", sebeb: "təqdimat görünmür" }; } } });
  assert.deepEqual(soruldu, [[QADCET.basliq, "function"]]);
  assert.equal(x.title, YENI);
  assert.equal(x.qisa, undefined, "köhnə qısa başlıq atılır");
  assert.ok(logs.some(s => /hesab videosu: başlığın iddiası kadrda görünmür \(təqdimat görünmür\) — başlıq kadra uyğunlaşdırıldı/.test(s)), logs.join(" | "));
  // Birgə rejim: kadrCavabi eyni cavabın uyğunluq sahələrini oxuyur.
  const yox = () => "";
  assert.match(H.kadrCavabi({ qan: false, cilpaq: false, usaq: false, basliq: QADCET.basliq, diktor_zidd: true, sebeb: "danışıq başqa mövzudadır" }, { menbe: YAZI, yoxla: yox }).dayan, /diktorun danışığı başlıqdan başqa mövzudadır/);
  assert.match(H.kadrCavabi({ qan: false, cilpaq: false, usaq: false, basliq: QADCET.basliq, iddia_gorunur: false, basliq_kadr: "" }, { menbe: YAZI, yoxla: yox }).dayan, /başlığın iddiası kadrda görünmür, kadra uyğun başlıq yazılmadı/);
  assert.deepEqual(H.kadrCavabi({ qan: false, cilpaq: false, usaq: false, basliq: QADCET.basliq, iddia_gorunur: false, basliq_kadr: YENI }, { menbe: YAZI, yoxla: yox }), { ok: true, basliq: YENI, qisa: "", sebeb: "" });
  const p = [], r = await H.metnYaz({ id: "h1", m: { hesab: "aaa.auto" }, link: "https://www.instagram.com/reel/m1/", metn: "Как вам?", yazi: YAZI, yaziDil: "ru", kadrlar: [Buffer.from("j")] },
    { env: GEM_ENV, fetch: gemNet({ ...QADCET, qan: false, cilpaq: false, usaq: false, usaq_zorakiliq: false, yayim: false, uygunsuz: false, iddia_gorunur: false, basliq_kadr: "Bloger smartfona taxılan obyektivi göstərir", qisa_kadr: "" }, p), policy: xarici, log: () => {} });
  assert.equal(r.title, "Bloger smartfona taxılan obyektivi göstərir", JSON.stringify(r));
  assert.ok(p.some(s => /"iddia_gorunur"[\s\S]*"diktor_zidd"/.test(s)), "suallar mətn sorğusunun içindədir");
});
