// Facebook-da təkrar postlar (koordinator, 2026-12-06; nəzarətçinin issue-ları — saatlar Bakı vaxtı):
//   #679: 09:36 reel «ABŞ-nin F-16 qırıcısı Hörmüz boğazı üzərində qəzaya uğradı», 10:04 eyni başlıqlı link postu (social.yml, iş 47486993922);
//   #681: 16:49 «Sabah Bakıda intensiv yağış yağacaq», 17:38 «… - Xəbərdarlıq» (oxşarlıq 0,83; iş 47521658321 və 47526071570);
//   #675: 20:00 «TƏBİB: Təcili tibbi yardım xidməti ödənişsiz olaraq qalacaq», 03:40 «Təcili tibbi yardım … qalacaq - TƏBİB» (1,00).
// Üçünü də social.yml-in link postu göndərib (kart yox). Səbəb: social.cjs platforma yoxlamasını eyniBasliq: false ilə çağırırdı — eyni
// başlıqlı post (Instagram-da eyni xəbər nəzərdə tutulmuşdu) eyni şəbəkədə də ötürülürdü, hadisə yoxlamasına da düşmürdü; oxşar başlıq
// yoxlanmırdı (sameTopic NEAR_H 4 saatdan sonra müqayisə etmir, hadisə izi adsız başlıqda zəifdir).
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs"), path = require("path");
const VTK = require("../.github/scripts/video-tekrar.cjs");
const S = require("../.github/scripts/social.cjs");

const F16 = "ABŞ-nin F-16 qırıcısı Hörmüz boğazı üzərində qəzaya uğradı";
const YAGIS = ["Sabah Bakıda intensiv yağış yağacaq", "Sabah Bakıda intensiv yağış yağacaq - Xəbərdarlıq"];
const TEBIB = ["TƏBİB: Təcili tibbi yardım xidməti ödənişsiz olaraq qalacaq", "Təcili tibbi yardım xidməti ödənişsiz olaraq qalacaq - TƏBİB"];
const p = (t, metn, net = "facebook", tip = "sekil") => ({ t, metn, net, tip });

test("platformaTekrar net: the same title on the same network is a repeat (a reel or a post); a similar title too (Jaccard ≥ 0.8); the same title on another network is not", () => {
  const now = Date.parse("2026-12-05T06:04:00Z"), o = { eyniBasliq: false, net: "facebook" };
  assert.equal(VTK.platformaTekrar({ title: F16, text: "" }, [p(now - 28 * 60e3, `${F16}\nMətn`, "facebook", "video")], now, {}, o),
    "eyni başlıqlı video 28 dəq əvvəl bu şəbəkədə (facebook) paylaşılıb");
  assert.match(VTK.platformaTekrar({ title: YAGIS[1], text: "" }, [p(now - 49 * 60e3, YAGIS[0])], now, {}, o),
    /^oxşar başlıqlı post \(«Sabah Bakıda intensiv yağış yağacaq», oxşarlıq 0\.83\) 49 dəq əvvəl bu şəbəkədə \(facebook\) paylaşılıb$/);
  assert.match(VTK.platformaTekrar({ title: TEBIB[1], text: "" }, [p(now - 460 * 60e3, TEBIB[0])], now, {}, o), /oxşarlıq 1\.00\) 460 dəq əvvəl/);
  // Başqa şəbəkədə eyni başlıq — eyni xəbər oraya da gedib, təkrar deyil; net verilməyibsə (köhnə çağırış) davranış dəyişmir.
  assert.equal(VTK.platformaTekrar({ title: F16, text: "" }, [p(now - 60e3, F16, "instagram", "video")], now, {}, o), "");
  assert.equal(VTK.platformaTekrar({ title: F16, text: "" }, [p(now - 60e3, F16)], now, {}, { eyniBasliq: false }), "");
  // Fərqli xəbər keçir; qısa başlıq (3 kökdən az) oxşarlıqla müqayisə olunmur; 24 saatdan köhnə post sayılmır.
  assert.equal(VTK.platformaTekrar({ title: "Bakıda metro stansiyasında tüstü yarandı", text: "" }, [p(now - 60e3, YAGIS[0])], now, {}, o), "");
  assert.equal(VTK.platformaTekrar({ title: "Bakı yağış", text: "" }, [p(now - 60e3, "Bakı yağış xəbər")], now, {}, o), "");
  assert.equal(VTK.platformaTekrar({ title: TEBIB[1], text: "" }, [p(now - 25 * 3600e3, TEBIB[0])], now, {}, o), "");
  assert.equal(VTK.BASLIQ_J, 0.8);
  // Nəzarətçinin həddi ilə eynidir.
  const nz = fs.readFileSync(path.join(__dirname, "..", ".github", "scripts", "paylasim-nezaret.cjs"), "utf8");
  assert.match(nz, /basliqJ: 0\.8,/);
  assert.match(nz, /basliqMinSoz: 3,/);
});

function saxta({ fbVideos = [], fbPosts = [] } = {}) {
  const st = { sent: [] };
  const json = j => ({ ok: true, status: 200, json: async () => j, text: async () => JSON.stringify(j) });
  const f = async (url, init = {}) => {
    if (init.method === "HEAD") return { status: 200 };
    if (/graph\.facebook\.com/.test(url) && (!init.method || init.method === "GET")) {
      if (/fields=access_token,instagram_business_account/.test(url)) return json({ access_token: "PT", instagram_business_account: { id: "17841" } });
      if (/fields=access_token/.test(url)) return json({});
      if (/\/17841\/media/.test(url)) return json({ data: [] });
      if (/\/posts\?/.test(url)) return json({ data: fbPosts });
      if (/\/video_reels\?/.test(url)) return json({ data: fbVideos });
      if (/\/videos\?/.test(url)) return json({ data: [] });
      return json({});
    }
    st.sent.push(url);
    return { ok: true, status: 200, json: async () => ({ id: "1" }), text: async () => "" };
  };
  return { st, f };
}
const ENV = { TELEGRAM_BOT_TOKEN: "1:T", TELEGRAM_CHAT: "-100", TELEGRAM_MIN_SOURCES: "4", TELEGRAM_MIN_GAP_MIN: "18", TELEGRAM_DAILY_MAX: "99", TELEGRAM_HOURS: "0-24",
  FB_PAGE_ID: "1470", FB_PAGE_TOKEN: "EAAtok", INSTAGRAM: "0", FB_SCRAPE_WAIT_MS: "0", SOCIAL_PLATFORMA: "1" };
const art = (id, title, now) => ({ id, title, summary: `${title}. Ətraflı məlumat saytdadır.`, category: "olke", lang: "az", imageUrl: "https://img.example/x.jpg",
  publishedAt: new Date(now - 10 * 60e3).toISOString(), alts: Array(9).fill({}) });
const iso = t => new Date(t).toISOString().replace(/\.000Z$/, "+0000");

test("social.cjs #679: the reel of the same title went 28 minutes earlier — the Facebook link post does not go; Telegram (another network) still gets it", async () => {
  const now = Date.parse("2026-12-05T06:04:06Z"), logs = [];
  const m = saxta({ fbVideos: [{ id: "1905959890817110", title: F16, description: "ABŞ-nin F-16 qırıcısı qəzaya uğrayıb.", created_time: iso(now - 28 * 60e3), permalink_url: "/reel/1905959890817110/" }] });
  await S.run({ articles: [art("a679a679a679a679", F16, now)], env: ENV, now, fetch: m.f, state: {}, log: s => logs.push(s) });
  assert.ok(logs.includes(`facebook: eyni başlıqlı video 28 dəq əvvəl bu şəbəkədə (facebook) paylaşılıb, ötürülür — ${F16}`), logs.join("\n"));
  assert.equal(m.st.sent.filter(u => /\/feed$/.test(u)).length, 0, "Facebook-a link postu getmir");
  assert.ok(logs.some(s => s.startsWith(`telegram: paylaşıldı — ${F16} (`)), logs.join("\n"));
});

test("social.cjs #681 and #675: a link post whose title is a reworded copy of our earlier Facebook post (49 and 460 minutes) does not go", async () => {
  for (const [ad, [evvel, yeni], deq] of [["681", YAGIS, 49], ["675", TEBIB, 460]]) {
    const now = Date.parse("2026-12-05T13:38:09Z"), logs = [];
    const m = saxta({ fbPosts: [{ id: `1_${ad}`, message: evvel, created_time: iso(now - deq * 60e3), permalink_url: `https://www.facebook.com/1/posts/${ad}`, status_type: "shared_story" }] });
    await S.run({ articles: [art(`b${ad}`.padEnd(16, "0"), yeni, now)], env: ENV, now, fetch: m.f, state: {}, log: s => logs.push(s) });
    assert.ok(logs.some(s => s.startsWith(`facebook: oxşar başlıqlı post («${evvel}», oxşarlıq `) && s.includes(`${deq} dəq əvvəl bu şəbəkədə (facebook) paylaşılıb, ötürülür — ${yeni}`)), `#${ad}\n${logs.join("\n")}`);
    assert.equal(m.st.sent.filter(u => /\/feed$/.test(u)).length, 0, `#${ad}: Facebook-a getmir`);
  }
});

test("son-deqiqe.cjs: the card checks Facebook with the same rule (net: facebook)", () => {
  const sd = fs.readFileSync(path.join(__dirname, "..", ".github", "scripts", "son-deqiqe.cjs"), "utf8");
  assert.match(sd, /list, now, env, \{ eyniBasliq: false, net: "facebook" \}\)/);
  const so = fs.readFileSync(path.join(__dirname, "..", ".github", "scripts", "social.cjs"), "utf8");
  assert.match(so, /\{ eyniBasliq: false, net \}\)/);
  assert.match(so, /const pt = topic \? await platformaTekrar\(a, net\.name\)/);
  assert.match(so, /const ptq = await platformaTekrar\(a, net\.name\);/);
});
