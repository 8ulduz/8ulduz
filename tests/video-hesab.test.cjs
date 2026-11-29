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
  assert.deepEqual(list.map(m => m.hesab), ["misteralexandross", "lebedkoss", "ars_service_sakh", "stellan.lab", "sherlock.znaet", "ai_grnero", "extremestars"]);
  // Telegram (koordinator, 2026-11-29): Instagram-da faylı bağlı olan extremestars_pro (aktiv: false qalır) — onun ictimai kanalı.
  assert.deepEqual(list.at(-1), { hesab: "extremestars", ad: "Extreme Stars", dil: "ru", platforma: "telegram", kanal: "extremestars" });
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
  assert.match(H.suz(H.namized(reel("3", { caption: "😂😂 #авто" }), m), arg).yox, /mətn qısadır/);
  assert.match(H.suz(H.namized(reel("4", { caption: `${UZUN} Официальный трейлер фильма, премьера сериала.` }), m), arg).yox || "", /film|xarici/);
  assert.match(H.suz(H.namized(reel("5", { caption: `${UZUN} Президент Азербайджана Ильхам Алиев посмотрел.` }), m), arg).yox, /xarici mənbə qaydası/);
  const c = H.namized(reel("6"), m); st.hv = { [c.id]: NOW / 1000 };
  assert.equal(H.suz(c, arg).bos, "işlənib", "eyni video bir dəfə");
  // Tezlik: gündə 8, ara 90 dəq (2026-11-29: saatda 3–4); köhnə (VIDEO_TEZLIK=kohne) — gündə 6, ara 120; söndürmə.
  assert.deepEqual([H.options({}).perDay, H.options({}).gapMin], [8, 90]);
  const KOHNE = { VIDEO_TEZLIK: "kohne" };
  const s2 = SV.readState("/yoxdur", NOW);
  assert.equal(H.due(s2, NOW, H.options(KOHNE)), "");
  s2.hv = { a: NOW / 1000 - 3600 };
  assert.match(H.due(s2, NOW, H.options(KOHNE)), /ara 120 dəq/);
  assert.match(H.due(s2, NOW, H.options({})), /ara 90 dəq/);
  s2.hv = Object.fromEntries(Array.from({ length: 6 }, (_, i) => [`h${i}`, NOW / 1000 - 3 * 3600 * (i + 1)]));
  assert.match(H.due(s2, NOW, H.options(KOHNE)), /hədd 6/);
  assert.match(H.due(SV.readState("/yoxdur", NOW), NOW, H.options({ HESAB_VIDEO: "0" })), /HESAB_VIDEO=0/);
  assert.equal(H.sebekeSondu("youtube", { HESAB_YOUTUBE: "0" }), true);
  assert.equal(H.sebekeSondu("facebook", {}), false);
});

test("hesab: selection — official file only, author credited on screen, blood check is a closed gate (no check → no video), the next candidate after a rejection", async () => {
  const dir = tmp(), logs = [], st = SV.readState("/yoxdur", NOW);
  const media = [reel("11", { view_count: 900000 }), reel("12", { view_count: 50000 })];
  // oxu: Telegram səhifəsi (siyahıdakı extremestars) — testdə şəbəkə yoxdur, boş cavab.
  const deps = (kadr) => ({ oxu: async () => "", igHesab: async () => "17841", igMedia: async h => ({ media: h === "misteralexandross" ? media : [] }), indir: async (u, file) => { fs.writeFileSync(file, "x"); return ""; },
    metnYaz: async c => ({ title: "Bloger mexaniki kameralı yeni smartfonu sınaqdan keçirir", text: "t ".repeat(5) }), kadrYoxla: kadr });
  let x = await H.hazirla({ now: NOW, state: st, env: { FB_PAGE_TOKEN: "t" }, policy: xarici, dir, log: s => logs.push(s), deps: deps(async () => ({ ok: true })) });
  assert.equal(x.tur, "hesab");
  assert.equal(x.kind, "hesab");
  assert.equal(x.menbeVideo.kredit, "@misteralexandross (Instagram)");
  assert.equal(x.menbeVideo.url, "https://cdn.ig.example/11.mp4", "ən çox baxılan; fayl Business Discovery-nin media_url-udur");
  assert.equal(x.muellif, "@misteralexandross");
  // Kadr yoxlanmadı (Gemini, ffmpeg) — başqa müəllifin videosu getmir.
  const st2 = SV.readState("/yoxdur", NOW);
  x = await H.hazirla({ now: NOW, state: st2, env: { FB_PAGE_TOKEN: "t" }, policy: xarici, dir, log: s => logs.push(s), deps: deps(async () => ({ kecdi: "Gemini cavab vermir" })) });
  assert.equal(x, null);
  assert.ok(logs.some(s => /kadrlar yoxlanmadı .* hesab videosu yoxdur/.test(s)));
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
  assert.match(H.suz(c(104), arg).yox, /mətn qısadır/);
  assert.match(H.suz(c(105), arg).yox, /video 270 s/, "3 dəqiqədən uzun video yox");
  // Seçim: FB açarı olmadan da Telegram oxunur; kredit kadrda və mətndə yoxdur, video.json-da mənbə qalır; fayl t.me referer ilə.
  const dir = tmp(), logs = [], ref = [];
  const deps = (html, kadr = async () => ({ ok: true })) => ({ oxu: async u => (u === "https://t.me/s/extremestars" ? html : ""),
    indir: async (u, file, _f, r) => { ref.push([u, r]); fs.writeFileSync(file, "x"); return ""; },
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
  assert.equal(await H.hazirla({ now: NOW, state: SV.readState("/yoxdur", NOW), env: {}, policy: xarici, dir, log: () => {}, file: f, deps: deps(tgSehife(), async () => ({ kecdi: "Gemini cavab vermir" })) }), null);
  // Gemini-yə gedən tapşırıq platformanı düz deyir.
  assert.match(H.promptOf({ m, metn: UZUN }), /Telegram-da @extremestars müəllifinin paylaşımıdır[\s\S]*Paylaşım \(@extremestars, Telegram\)/);
  assert.match(H.promptOf({ m: { hesab: "lebedkoss" }, metn: UZUN }), /Instagram-da @lebedkoss[\s\S]*\(@lebedkoss, Instagram\)/);
});

test("hesab: the Azerbaijani commentary must hit one of the 15 directions and pass the foreign-source rule; Gemini down → try again next cycle", async () => {
  const c = H.namized(reel("21"), { hesab: "misteralexandross" });
  const gem = j => async (url) => (/models\?pageSize/.test(url) ? { ok: true, json: async () => ({ models: [] }) }
    : { ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text: JSON.stringify(j) }] } }] }) });
  const env = { GEMINI_API_KEY: "g", VIDEO_GEMINI_WAIT_MS: "0" };
  const yumor = { uygun: true, basliq: "Usta müştəriyə maşının axşam hazır olacağını deyir", text: "Usta müştəriyə maşının axşam hazır olacağını deyir. Müştəri gülümsəyir. Söhbət zarafatla bitir.", etiket: ["avto"] };
  let r = await H.metnYaz(c, { env, fetch: gem(yumor), policy: xarici, log: () => {} });
  assert.match(r.yox, /15 istiqamətdən heç biri deyil/);
  r = await H.metnYaz(c, { env, fetch: gem({ uygun: false }), policy: xarici, log: () => {} });
  assert.match(r.yox, /bu paylaşımdan video olmur/);
  r = await H.metnYaz(c, { env: {}, fetch: gem(yumor), policy: xarici, log: () => {} });
  assert.match(r.gec, /GEMINI_API_KEY/);
});

test("hesab: wiring — after our own news (only when no story fits), per-network switches, YouTube on (owner, 2026-11-29) with HESAB_YOUTUBE=0, foreign rule in montage/TikTok/YouTube", () => {
  const sv = read(".github/scripts/sosial-video.cjs");
  const i = sv.indexOf("const r = await xeberSec(xArgs, false);"), j = sv.indexOf("const x = await hesabSec(");
  assert.ok(i > 0 && j > i, "hesab videosu öz xəbər videomuzdan sonra");
  assert.match(sv, /if \(x\.tur === "hesab" && VHS\.sebekeSondu\(net\.name, env\)\)/);
  assert.match(sv, /hv: keep\(s\.hv\)/);
  assert.match(read(".github/scripts/youtube.cjs"), /const ATLA = "maraqli,valyuta,bazar,icmal,dunya,x";/, "hesab YouTube-a gedir; dünya və X dəyişmir");
  assert.ok(read(".github/workflows/youtube.yml").includes("HESAB_YOUTUBE: ${{ vars.HESAB_YOUTUBE }}"));
  assert.ok(read(".github/workflows/youtube.yml").includes("HESAB_YOUTUBE_ACIQ: ${{ vars.HESAB_YOUTUBE_ACIQ }}"));
  assert.match(read(".github/scripts/tiktok.cjs"), /m\.kind === "hesab" && process\.env\.HESAB_TIKTOK === "0"/);
  const wf = read(".github/workflows/sosial-video.yml");
  assert.match(wf, /options: \[avtomatik, hava, xeber, maraqli, dunya, x, kanal, hesab\]/);
  for (const k of ["HESAB_VIDEO", "HESAB_GUNDE", "HESAB_FACEBOOK", "HESAB_INSTAGRAM"]) assert.ok(wf.includes(`${k}: \${{ vars.${k} }}`), k);
  assert.ok(wf.includes(".github/video-hesablar.json") && wf.includes(".github/scripts/video-hesab.cjs"), "checkout");
});

test("hesab: YouTube stops by itself on a platform signal (rejected, removed, blocked) and only the owner reopens it; strikes and claims are not visible", async () => {
  const Y = require("../.github/scripts/youtube.cjs");
  assert.equal(Y.hesabSiqnali({ status: { uploadStatus: "processed", privacyStatus: "public" } }), "");
  assert.match(Y.hesabSiqnali(undefined), /tapılmadı \(silinib\)/);
  assert.match(Y.hesabSiqnali({ status: { uploadStatus: "rejected", rejectionReason: "copyright" } }), /rejected.*copyright/);
  assert.match(Y.hesabSiqnali({ status: { uploadStatus: "processed" }, contentDetails: { regionRestriction: { blocked: ["DE", "US"] } } }), /2 ölkədə bloklanıb/);
  const now = Date.parse("2026-11-29T12:00:00Z"), sec = now / 1000;
  const state = { posted: { a: { t: sec - 3600, v: "AbCdEfGhIjK", k: "hesab" }, b: { t: sec - 3600, v: "ZzZzZzZzZzZ", k: "xeber" }, c: { t: sec - 60, v: "TeZeTeZeTeZ", k: "hesab" } } };
  const asked = [], logs = [];
  const f = async url => { asked.push(String(url)); return { status: 200, json: async () => ({ items: [{ id: "AbCdEfGhIjK", status: { uploadStatus: "rejected", rejectionReason: "copyright" } }] }) }; };
  const dur = await Y.hesabDurum({ state, access: "t", f, now, log: s => logs.push(s), env: {} });
  assert.equal(dur.v, "AbCdEfGhIjK");
  assert.match(asked[0], /videos\?part=status%2CcontentDetails&id=AbCdEfGhIjK$/, "yalnız hesab videoları, 10 dəqiqədən köhnə");
  assert.ok(logs.some(s => /::error::youtube: hesab videoları DAYANDIRILDI/.test(s)));
  const m = { kind: "hesab", id: "h1", title: "T" };
  assert.match(Y.hesabReason(m, {}, state.hesabDur), /dayandırılıb.*HESAB_YOUTUBE_ACIQ=/);
  assert.equal(Y.hesabReason({ kind: "xeber" }, {}, state.hesabDur), "", "öz videolarımız dayanmır");
  assert.match(Y.hesabReason(m, { HESAB_YOUTUBE: "0" }, null), /HESAB_YOUTUBE=0/);
  // Yenidən: bir də sorğu yoxdur; açılış yalnız dayanmanın öz nömrəsi ilə.
  assert.equal(await Y.hesabDurum({ state, access: "t", f: async () => { throw new Error("sorğu olmamalıdır"); }, now, env: {} }), state.hesabDur);
  assert.ok(Y.hesabAc(state, { HESAB_YOUTUBE_ACIQ: "1" }, now), "yanlış nömrə açmır");
  assert.equal(Y.hesabAc(state, { HESAB_YOUTUBE_ACIQ: String(sec) }, now), null);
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
  assert.ok(wf.includes("restore-keys: youtube-state-") && !/actions\/cache\/save@/.test(wf), "YouTube siyahısı yalnız oxunur");
});
