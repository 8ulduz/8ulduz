// Hadisə təkrarı bütün yollar üzrə (koordinator, 2026-12-02; sahib: «paşinyan ikinci dəfədir verilir… bezdirdin məni»). Eyni hadisə üç dəfə
// getdi: Instagram/Facebook videosu «Nikol Paşinyan Rusiyaya səfər edib» (02.12 11:47 UTC, iş 46864770773), Facebook şəkilli postları
// «Putin Paşinyana bunu təklif etdi» (17:42) və «Putin və Paşinyan Kremldə ikitərəfli münasibətləri müzakirə edirlər» (21:01). Mətnlər
// həmin işin xeber.json-undan və lentin xəbərlərindəndir (data/news.json, 02.12).
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const VTK = require("../.github/scripts/video-tekrar.cjs");
const S = require("../.github/scripts/social.cjs");

const T = s => Date.parse(s);
const PASINYAN = [
  { id: "0934868422a36de9", t: T("2026-12-02T11:47:21Z"), title: "Nikol Paşinyan Rusiyaya səfər edib",
    text: "Ermənistanın Baş naziri Nikol Paşinyan Rusiyaya səfər edib. Qonağı Rusiya xarici işlər nazirinin müavini Mixail Qaluzin qarşılayıb. Səfər çərçivəsində Ermənistan və Rusiya liderləri ikitərəfli münasibətləri müzakirə edəcəklər. Cari ayda Nikol Paşinyanın Moskvaya üç səfəri planlaşdırılıb." },
  { id: "4fcc66b7d17190d1", t: T("2026-12-02T17:42:00Z"), title: "Putin Paşinyana bunu təklif etdi",
    text: "Görüşün protokol hissəsindəki giriş sözlərindən sonra Rusiya Prezidenti Vladimir Putin Ermənistanın Baş naziri Nikol Paşinyana danışıqları “tet-a-tet” formatında davam etdirməyi təklif edib." },
  { id: "800cf0860d0fc88f", t: T("2026-12-02T21:01:00Z"), title: "Putin və Paşinyan Kremldə ikitərəfli münasibətləri müzakirə edirlər",
    text: "Kremldə Rusiya Prezidenti Vladimir Putin və Ermənistanın Baş naziri Nikol Paşinyan arasında danışıqlar başlayıb." }];
// Putinin başqa görüşləri (eyni gün, lentdən) — Paşinyan görüşü ilə birləşməməlidir.
const MIRZIYOYEVA = { title: "Putin Özbəkistan Prezidentinin qızını qəbul edib: \"Atanızı gözləyirəm...\" - FOTOLAR",
  text: "Rusiya Prezidenti Vladimir Putinin dekabrın 2-də Kremldə Özbəkistan Prezidenti Şavkat Mirziyoyevanın qızı Səidə Mirziyoyevanı qəbul edib." };
const ERDOGAN = { title: "Putin Ərdoğanla telefonla danışıb", text: "Rusiya Prezidenti Vladimir Putin Türkiyə Prezidenti Rəcəb Tayyib Ərdoğanla telefon danışığı aparıb." };
const iz = VTK.hadiseIzi;
const getdi = (x, t) => ({ hd: { [x.id || "k"]: { t: Math.floor(t / 1000), title: x.title, ...iz(x) } } });

test("hadisə izi: name forms come down to one root — Paşinyan/Paşinyana/Paşinyanın, Putin/Putinə/Putindən; «Kreml» is a place like Moscow", () => {
  assert.deepEqual(["Paşinyan", "Paşinyana", "Paşinyanın", "Paşinyandan"].map(VTK.kok), ["paşin", "paşin", "paşin", "paşin"]);
  assert.deepEqual(["Putin", "Putinə", "Putindən", "Putinin"].map(VTK.kok), ["putin", "putin", "putin", "putin"]);
  assert.ok(VTK.ZEIF_AD.has("kreml") && VTK.ZEIF_AD.has("moskv"));
  assert.deepEqual(iz(PASINYAN[2]).b, ["paşin"], "«Kremldə» başlıqda yeni ad deyil");
  // «Vladimir Putin», «Nikol Paşinyan» — ad zəncirləri (bir adam).
  assert.deepEqual(iz(PASINYAN[1]).z, [["vladi", "putin"], ["nikol", "paşin"]]);
});

test("hadisə izi: the three Paşinyan posts are one event in every order; the second and third are refused (no new development)", () => {
  for (const [a, b] of [[0, 1], [0, 2], [1, 2], [1, 0], [2, 0], [2, 1]]) assert.ok(VTK.eyniIz(iz(PASINYAN[a]), iz(PASINYAN[b])), `${a} → ${b}`);
  assert.match(VTK.hadiseTekrar(PASINYAN[1], getdi(PASINYAN[0], PASINYAN[0].t), PASINYAN[1].t), /^eyni hadisədən video 355 dəq əvvəl «Nikol Paşinyan Rusiyaya səfər edib» getdi \(ortaq adlar: [^)]*paşin[^)]*\); yeni inkişaf yoxdur$/);
  assert.match(VTK.hadiseTekrar(PASINYAN[2], getdi(PASINYAN[1], PASINYAN[1].t), PASINYAN[2].t), /yeni inkişaf yoxdur$/);
});

test("hadisə izi: different Putin meetings stay apart — Mirziyoyeva's daughter, the call with Ərdoğan and the Paşinyan talks share only «Vladimir Putin» (one person)", () => {
  for (const x of [MIRZIYOYEVA, ERDOGAN]) for (const p of PASINYAN) {
    assert.equal(VTK.eyniIz(iz(p), iz(x)), null, `${x.title} ← ${p.title}`);
    assert.equal(VTK.eyniIz(iz(x), iz(p)), null, `${p.title} ← ${x.title}`);
  }
  assert.equal(VTK.eyniIz(iz(MIRZIYOYEVA), iz(ERDOGAN)), null);
  // Bayramovun iki görüşü (tests/hadise-tekrar.test.cjs) də ayrıdır; eyni görüş — bir hadisə.
  const lavrov = { title: "Ceyhun Bayramov Sergey Lavrovla görüşüb", text: "Xarici işlər naziri Ceyhun Bayramov Moskvada Sergey Lavrovla görüşüb." };
  const fidan = { title: "Ceyhun Bayramov Hakan Fidanla görüşüb", text: "Xarici işlər naziri Ceyhun Bayramov Ankarada Hakan Fidanla görüşüb." };
  assert.equal(VTK.eyniIz(iz(lavrov), iz(fidan)), null);
});

test("hadisə izi: no false merge from a country in two titles, a dash in the headline or the daily digest (8 days of real posts)", () => {
  const a = { title: "Azərbaycan Prezidentinin ABŞ-a səfəri Britaniya mətbuatında", text: "Britaniyanın aparıcı nəşrləri Prezidentin Vaşinqton səfərini geniş işıqlandırıb." };
  const b = { title: "İran kəşfiyyatına yardım edən iki nəfəri Britaniya polisi saxlayıb", text: "Londonda iki nəfər İran kəşfiyyatına məlumat ötürməkdə ittiham olunur." };
  assert.equal(VTK.eyniIz(iz(a), iz(b)), null, "ölkə adı adam deyil");
  const q = { title: "Bakı-Qazax yolunda dəhşətli qəza - Ölənlər var", text: "" }, k = { title: "Küveytdə strateji obyektə hücum edildi - Ölənlər var", text: "" };
  assert.deepEqual(iz(q).b, [], "tiredən sonra cümlə başlayır");
  assert.equal(VTK.eyniIz(iz(q), iz(k)), null);
  const now = T("2026-12-02T09:30:00Z");
  const icmal = [{ t: T("2026-12-02T05:15:00Z"), metn: "Səhər icmalı · 2 dekabr 2026\nGünün ən çox yazılan 5 xəbəri:\n\n1. Nikol Paşinyan Rusiyaya səfər edib" }];
  assert.equal(VTK.platformaTekrar({ title: "Səhər icmalı · 3 dekabr 2026", text: "" }, icmal, now), "", "icmal hadisə deyil");
  assert.equal(VTK.platformaTekrar(PASINYAN[1], icmal, now), "", "icmalın içindəki ad hadisə izi vermir");
});

test("platforma: our own posts in every form — a video caption, a link post with its preview, a «🔴 Son dəqiqə» card — give the title; the same story on another network is not a repeat", () => {
  const now = PASINYAN[2].t;
  const kart = { t: PASINYAN[0].t, metn: `🔴 Son dəqiqə · 15:47\n\n${PASINYAN[0].title}\n\n${PASINYAN[0].text}\n\n👉 Ətraflı: https://www.8ulduz.az/0934868422a36de9\n👍 Səhifəni izləyin — vacib hadisə ilk sizə gəlsin: https://www.facebook.com/8ulduz.az` };
  assert.deepEqual(VTK.postHisseleri(kart.metn).basliq, PASINYAN[0].title);
  assert.match(VTK.platformaTekrar(PASINYAN[2], [kart], now), /^platformada eyni hadisədən video \d+ dəq əvvəl «Nikol Paşinyan Rusiyaya səfər edib» getdi/);
  const ig = { t: PASINYAN[0].t, metn: `🔔 @8ulduz.az — abunə ol, vacib xəbəri qaçırma\n${PASINYAN[0].title}\n\n${PASINYAN[0].text}\n\n#8ulduz` };
  assert.match(VTK.platformaTekrar(PASINYAN[1], [ig], PASINYAN[1].t), /eyni hadisədən/);
  // Eyni xəbər (eyni başlıq) başqa şəbəkədə: birgə siyahıda təkrar sayılmır (eyniBasliq: false); şəbəkənin öz siyahısında — təkrardır.
  const ozu = { t: PASINYAN[1].t - 60e3, metn: `${PASINYAN[1].title}\n${PASINYAN[1].text}` };
  assert.equal(VTK.platformaTekrar(PASINYAN[1], [ozu], PASINYAN[1].t, {}, { eyniBasliq: false }), "");
  assert.match(VTK.platformaTekrar(PASINYAN[1], [ozu], PASINYAN[1].t), /^eyni başlıqlı post/);
  // Yeni inkişafla və 3 saatdan sonra ikinci post gedir (#617 qaydası).
  const yeni = { title: "Nikol Paşinyan Moskvada saxlanılıb", text: "Ermənistanın Baş naziri Nikol Paşinyan Moskvada saxlanılıb." };
  assert.equal(VTK.platformaTekrar(yeni, [ig], PASINYAN[0].t + 4 * 3600e3), "");
  assert.match(VTK.platformaTekrar(yeni, [ig], PASINYAN[0].t + 2 * 3600e3), /yeni inkişaf \(«saxlanıldı»\) var, amma 3 saat keçməyib/);
});

// social.cjs: Telegram və Facebook-a şəkilli post; öz Facebook/Instagram postlarımız platformadan (paylasim-nezaret.cjs sonPostlar).
function saxtaSebeke({ igMedia = [], fbPosts = [] } = {}) {
  const st = { sent: [], graph: [] };
  const json = j => ({ ok: true, status: 200, json: async () => j, text: async () => JSON.stringify(j) });
  const f = async (url, init = {}) => {
    if (init.method === "HEAD") return { status: 200 };
    if (/graph\.facebook\.com/.test(url) && (!init.method || init.method === "GET")) {
      st.graph.push(url.replace(/access_token=[^&]+/, "access_token=***"));
      if (/fields=access_token,instagram_business_account/.test(url)) return json({ access_token: "PT", instagram_business_account: { id: "17841" } });
      if (/fields=access_token/.test(url)) return json({});
      if (/\/17841\/media/.test(url)) return json({ data: igMedia });
      if (/\/posts\?/.test(url)) return json({ data: fbPosts });
      if (/\/(video_reels|videos)\?/.test(url)) return json({ data: [] });
      return json({});
    }
    st.sent.push(url);
    return { ok: true, status: 200, json: async () => ({ id: "1" }), text: async () => "" };
  };
  return { st, f };
}

test("social.cjs: an image post of an event that already went as our video (Paşinyan) is skipped on every network; another story goes; without SOCIAL_PLATFORMA nothing is read", async () => {
  const now = PASINYAN[1].t;
  const art = (id, title, summary) => ({ id, title, summary, category: "dunya", lang: "az", imageUrl: "https://img.example/x.jpg", publishedAt: new Date(now - 10 * 60e3).toISOString(), alts: Array(9).fill({}) });
  const articles = [art("4fcc66b7d17190d1", PASINYAN[1].title, PASINYAN[1].text), art("aaaaaaaaaaaaaaaa", "Bakıda metro stansiyasında tüstü yarandı", "Nərimanov stansiyasında tüstü yaranıb, sərnişinlər təxliyə edilib.")];
  articles[0].alts = Array(12).fill({});   // ən çox mənbəli — birinci namizəd
  const igMedia = [{ id: "18121265600518967", caption: `${PASINYAN[0].title}\n\n${PASINYAN[0].text}\n\n#8ulduz`, timestamp: new Date(PASINYAN[0].t).toISOString(), permalink: "https://www.instagram.com/reel/DgcewKsB0ff/", media_type: "VIDEO" }];
  const env = { TELEGRAM_BOT_TOKEN: "1:T", TELEGRAM_CHAT: "-100", TELEGRAM_MIN_SOURCES: "4", TELEGRAM_MIN_GAP_MIN: "18", TELEGRAM_DAILY_MAX: "99", TELEGRAM_HOURS: "0-24",
    FB_PAGE_ID: "1470", FB_PAGE_TOKEN: "EAAtok", INSTAGRAM: "0", FB_SCRAPE_WAIT_MS: "0", SOCIAL_PLATFORMA: "1" };
  const m = saxtaSebeke({ igMedia }), logs = [], state = {};
  await S.run({ articles, env, now, fetch: m.f, state, log: s => logs.push(s) });
  assert.ok(logs.some(s => /^telegram: platformada eyni hadisədən video 355 dəq əvvəl «Nikol Paşinyan Rusiyaya səfər edib» getdi .*ötürülür — Putin Paşinyana bunu təklif etdi$/.test(s)), logs.join("\n"));
  assert.ok(logs.some(s => /^facebook: platformada eyni hadisədən/.test(s)), logs.join("\n"));
  assert.ok(state.telegram["4fcc66b7d17190d1"] && state.facebook["4fcc66b7d17190d1"], "atılan xəbər yadda qalır — hər dövrədə yenə yoxlanmır");
  const postlar = m.st.sent.filter(u => /sendMessage|\/feed$/.test(u));
  assert.equal(postlar.length, 2, m.st.sent.join("\n"));
  assert.ok(logs.some(s => /^telegram: paylaşıldı — Bakıda metro/.test(s)) && logs.some(s => /^facebook: paylaşıldı — Bakıda metro/.test(s)), logs.join("\n"));
  assert.equal(m.st.graph.filter(u => /\/17841\/media/.test(u)).length, 1, "siyahı dövrədə bir dəfə oxunur");
  // Açar söndürüləndə (və testlərdə) platforma oxunmur.
  const m2 = saxtaSebeke({ igMedia });
  await S.run({ articles, env: { ...env, SOCIAL_PLATFORMA: "0" }, now, fetch: m2.f, state: {}, log: () => {} });
  assert.equal(m2.st.graph.filter(u => /\/media|\/posts/.test(u)).length, 0);
});

test("son-deqiqe.cjs reads the joint list before sending the card; the video path compares a video with our videos only (an image post does not stop the one video)", () => {
  const fs = require("fs"), path = require("path");
  const sd = fs.readFileSync(path.join(__dirname, "..", ".github", "scripts", "son-deqiqe.cjs"), "utf8");
  assert.match(sd, /if \(env\.SON_DEQIQE_PLATFORMA === "1"\) \{\n\s+const list = await require\("\.\/paylasim-nezaret\.cjs"\)\.sonPostlar\(env, \{ f, now \}\)/);
  assert.match(sd, /platformaTekrar\(\{ id: post\.a\.id, title: post\.title, text: post\.sum \|\| S\.clean\(post\.a\.summary\) \}, list, now, env, \{ eyniBasliq: false, net: "facebook" \}\)/);   // eyni şəbəkədə eyni/oxşar başlıq (2026-12-06, #675/#679/#681)
  const wf = fs.readFileSync(path.join(__dirname, "..", ".github", "workflows", "son-deqiqe.yml"), "utf8");
  assert.match(wf, /SON_DEQIQE_PLATFORMA: \$\{\{ \(vars\.SON_DEQIQE_PLATFORMA \|\| '1'\) != '0' && '1' \|\| '0' \}\}/);
  assert.match(fs.readFileSync(path.join(__dirname, "..", ".github", "workflows", "social.yml"), "utf8"), /SOCIAL_PLATFORMA: \$\{\{ \(vars\.SOCIAL_PLATFORMA \|\| '1'\) != '0' && '1' \|\| '0' \}\}/);
  const sv = fs.readFileSync(path.join(__dirname, "..", ".github", "scripts", "sosial-video.cjs"), "utf8");
  assert.match(sv, /VTK\.platformaTekrar\(x, postlar, now, env, \{ cagiris: P\(\)\.ig_cagiris \|\| "", sekilsiz: true \}\)/);
  assert.match(sv, /tip: m\.media_type && m\.media_type !== "VIDEO" \? "sekil" : "video"/, "Instagram siyahısında şəkilli post seçilir");
});

// Bir hadisədən 24 saatda ən çox bir şəkilli post və bir video (koordinator, 2026-12-03: real kadrlı video əsas məhsuldur).
test("one image post and one video per event in 24 h: a video may follow the image post once; a second video, an image post after the video (Paşinyan) and a second image post do not go", () => {
  const now = PASINYAN[2].t, sekil = { t: PASINYAN[1].t, metn: `${PASINYAN[1].title}\n${PASINYAN[1].text}`, tip: "sekil" };
  const video = { t: PASINYAN[0].t, metn: `${PASINYAN[0].title}\n\n${PASINYAN[0].text}`, tip: "video" };
  const yeniVideo = { title: "Nikol Paşinyan Kremldə danışıqlar aparır", text: "Ermənistanın Baş naziri Nikol Paşinyan Kremldə Vladimir Putinlə danışıqlar aparır." };
  // Video yolu (sekilsiz): şəkilli postdan sonra video gedir, videodan sonra ikinci video getmir.
  assert.equal(VTK.platformaTekrar(yeniVideo, [sekil], now, {}, { sekilsiz: true }), "");
  assert.match(VTK.platformaTekrar(yeniVideo, [sekil, video], now, {}, { sekilsiz: true }), /eyni hadisədən/);
  // Şəkilli post yolu: videodan sonra (Paşinyan — 17:42 və 21:01 postları) və ya şəkilli postdan sonra getmir.
  assert.match(VTK.platformaTekrar(PASINYAN[1], [video], PASINYAN[1].t, {}, { eyniBasliq: false }), /eyni hadisədən/);
  assert.match(VTK.platformaTekrar(PASINYAN[2], [sekil], now, {}, { eyniBasliq: false }), /eyni hadisədən/);
});

test("«Sabah»–«Barselona» (25–26.11, Instagram, 8 image posts about one match): within 24 h only the first goes; the next day's fan death (a real new development, 24 h later) is a new post", () => {
  const FX = JSON.parse(require("fs").readFileSync(require("path").join(__dirname, "fixtures", "nezaret-postlar.json"), "utf8"));
  const N = require("../.github/scripts/paylasim-nezaret.cjs");
  const ps = N.novler(FX.postlar.filter(p => p.net === "instagram" && p.tip === "sekil").map(p => ({ ...p })))
    .filter(p => /"Sabah"|“Sabah”/.test(p.basliq) && /Barselona/.test(p.basliq)).sort((a, b) => a.t - b.t);
  assert.equal(ps.length, 8);
  const getdi = [];
  for (const p of ps) {
    const tk = VTK.platformaTekrar({ id: p.id, title: p.basliq, text: p.govde }, getdi.map(x => ({ t: x.t * 1000, metn: x.metn, tip: "sekil" })), p.t * 1000, {}, { eyniBasliq: false });
    if (!tk) getdi.push(p);
  }
  const ilk = ps[0].t, gun = getdi.filter(p => p.t - ilk < 86400);
  assert.deepEqual(gun.map(p => p.basliq), ["“Sabah” bu gün “Barselona”nı sınağa çəkəcək"], "24 saatda 7 postdan 1-i");
  assert.deepEqual(getdi.filter(p => p.t - ilk >= 86400).map(p => p.basliq.slice(0, 40)), ["\"Sabah\" - \"Barselona\" oyununda faciə: Ru"]);
  // Dırnaqdakı komanda adı cümlənin əvvəlində də addır.
  assert.deepEqual(VTK.hadiseIzi({ title: "\"Sabah\" - \"Barselona\" matçının start heyətləri", text: "" }).b, ["sabah", "barse"]);
  assert.deepEqual(VTK.hadiseIzi({ title: "Sabah bu rayonda işıq olmayacaq", text: "" }).b, [], "dırnaqsız «Sabah» ad deyil");
});
