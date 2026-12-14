// Facebook səhifə açarının sorğusu alınmayanda (koordinator, 2026-12-06): iş 47653056571 («Profillərdə paylaş», #699-dan sonra) FB-də
// 403 #200 ilə düşdü — jurnalda «istifadəçi açarından səhifə açarı alındı» yox idi: prepare sorğusu xəta qaytardı, səssizcə davam etdi,
// post istifadəçi açarı ilə getdi. İndi şəbəkə və ya Graph xətasında Facebook həmin dövrədə ötürülür, ::warning:: yazılır, iş qırmızı olmur.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs"), os = require("os"), path = require("path");
const S = require("../.github/scripts/social.cjs");
const SV = require("../.github/scripts/sosial-video.cjs");

const NOW = Date.parse("2026-12-06T13:16:00Z");
const TOKEN = "EAAuserTOKEN1234567890";
const env = { FB_PAGE_ID: "1470250006171917", FB_PAGE_TOKEN: TOKEN, INSTAGRAM: "0", FB_SCRAPE_WAIT_MS: "0" };
const art = { id: "fb01".padEnd(16, "0"), title: "Bakıda yeni park açıldı", summary: "Park 5 hektardır.", lang: "az", imageUrl: "https://apa.az/i.jpg",
  category: "gundem", publishedAt: new Date(NOW - 20 * 60e3).toISOString(), alts: Array(9).fill({}) };

const XETALAR = [
  ["network error", () => { const e = new TypeError("fetch failed"); e.cause = { code: "ECONNRESET" }; throw e; }, /sorğu alınmadı: TypeError ECONNRESET/],
  ["timeout", () => { const e = new Error("The operation was aborted due to timeout"); e.name = "TimeoutError"; throw e; }, /sorğu alınmadı: TimeoutError/],
  ["Graph error #200", () => ({ json: async () => ({ error: { code: 200, message: "(#200) Requires pages_read_engagement and a page token" } }) }), /Graph #200: \(#200\) Requires/],
  ["unreadable answer", () => ({ json: async () => { throw new SyntaxError("Unexpected token <"); } }), /sorğu alınmadı: SyntaxError/],
];

for (const [ad, cavab, re] of XETALAR) {
  test(`social (Profillərdə paylaş): page-token request fails (${ad}) → Facebook is skipped this cycle with ::warning::, nothing is posted, the job is not red`, async () => {
    const calls = [], logs = [];
    const fetch = async (url, init = {}) => {
      if (init.method === "HEAD") return { status: 200 };
      if (url.includes("?fields=access_token&")) return cavab();
      calls.push(url);
      return { ok: true, status: 200, json: async () => ({ id: "x", image: [{ url: "https://i" }] }), text: async () => "" };
    };
    const res = await S.run({ articles: [art], env, now: NOW, fetch, state: {}, log: s => logs.push(s) });
    assert.deepEqual(res.failed, [], "403 yoxdur, iş qırmızı olmur");
    assert.deepEqual(res.posted, []);
    assert.deepEqual(calls, [], "istifadəçi açarı ilə heç bir sorğu getmir");
    const w = logs.find(s => s.startsWith("::warning::facebook: səhifə açarı yoxlanmadı"));
    assert.ok(w, logs.join("\n"));
    assert.match(w, re);
    assert.match(w, /— bu dövrədə Facebook ötürülür$/);
    assert.ok(!logs.join("\n").includes(TOKEN), "açar jurnala düşmür");
  });
}

test("social: page-token request answers with a page token → it is used for the post (unchanged)", async () => {
  const feed = [], logs = [];
  const fetch = async (url, init = {}) => {
    if (init.method === "HEAD") return { status: 200 };
    if (url.includes("?fields=access_token&")) return { json: async () => ({ access_token: "EAApageTOKEN654321", id: env.FB_PAGE_ID }) };
    const body = Object.fromEntries(new URLSearchParams(init.body || ""));
    if (body.scrape === "true") return { ok: true, json: async () => ({ id: body.id, image: [{ url: "https://i" }] }) };
    if (url.endsWith("/feed")) { feed.push(body); return { ok: true, status: 200, text: async () => "" }; }
    throw new Error("gözlənilməz " + url);
  };
  const res = await S.run({ articles: [art], env, now: NOW, fetch, state: {}, log: s => logs.push(s) });
  assert.deepEqual(res.posted, [["facebook", art.id]], logs.join("\n"));
  assert.equal(feed[0].access_token, "EAApageTOKEN654321");
  assert.ok(!logs.some(s => s.startsWith("::warning::")));
});

for (const [ad, cavab, re] of XETALAR) {
  test(`sosial-video: page-token request fails (${ad}) → the Facebook Reel is skipped this cycle with ::warning::, no upload, not a failure`, async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "fbp-"));
    fs.writeFileSync(path.join(dir, "xeber.json"), JSON.stringify({ id: "f".repeat(16), title: "Bakıda yeni park açıldı", text: "Park 5 hektardır.", link: "https://8ulduz.az/", tur: "xeber" }));
    fs.writeFileSync(path.join(dir, "video.mp4"), "v");
    fs.writeFileSync(path.join(dir, "video.json"), JSON.stringify({ menbeVideo: true, klip: 1, goruntu: "Telegram" }));
    const calls = [], logs = [];
    const fetch = async (url, init = {}) => {
      if (String(url).includes("?fields=access_token")) return cavab();
      calls.push(String(url));
      return { ok: true, status: 200, json: async () => ({}), text: async () => "" };
    };
    const state = SV.readState("/yoxdur", NOW);
    const res = await SV.paylas({ dir, env: { ...env, VIDEO_PLATFORMA_YOXLA: "0" }, now: NOW, state, fetch, log: s => logs.push(s) });
    assert.deepEqual(res.failed, [], logs.join("\n"));
    assert.deepEqual(res.posted, []);
    assert.ok(!calls.some(u => /video_reels|rupload/.test(u)), calls.join("\n"));
    const w = logs.find(s => s.startsWith("::warning::facebook: səhifə açarı yoxlanmadı"));
    assert.ok(w, logs.join("\n"));
    assert.match(w, re);
    assert.ok(!logs.join("\n").includes(TOKEN), "açar jurnala düşmür");
  });
}
