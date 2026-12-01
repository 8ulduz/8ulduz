// .github/scripts/ig-artim.cjs: Instagram abunəçi artımı. Şəbəkə yoxdur: Graph API testdə saxtadır.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const A = require("../.github/scripts/ig-artim.cjs");

test("Instagram günü Sakit okean vaxtı ilə başlayır (qışda 08:00 UTC, yayda 07:00 UTC)", () => {
  assert.equal(new Date(A.ptGunBasi(Date.parse("2026-12-01T11:10:00Z"))).toISOString(), "2026-12-01T08:00:00.000Z");
  assert.equal(new Date(A.ptGunBasi(Date.parse("2026-12-01T07:59:00Z"))).toISOString(), "2026-11-30T08:00:00.000Z");
  assert.equal(new Date(A.ptGunBasi(Date.parse("2026-07-01T10:00:00Z"))).toISOString(), "2026-07-01T07:00:00.000Z");
  assert.equal(new Date(A.bakuGunBasi(Date.parse("2026-12-01T11:10:00Z"))).toISOString(), "2026-11-30T20:00:00.000Z");
});

test("total_value və follow_type bölgüsü oxunur", () => {
  const r = { data: [{ name: "follows_and_unfollows", total_value: { value: 9, breakdowns: [{ results: [{ dimension_values: ["FOLLOWER"], value: 7 }, { dimension_values: ["NON_FOLLOWER"], value: 2 }] }] } }] };
  assert.deepEqual(A.totalValue(r, "follows_and_unfollows"), { v: 9, b: { FOLLOWER: 7, NON_FOLLOWER: 2 } });
  assert.equal(A.totalValue({ error: { message: "x" } }, "reach"), null);
});

test("postun növü pəncərə jurnalından (± 20 dəq), tapılmasa media növündən", () => {
  const state = { pn: { 1796119800: { n: ["facebook", "instagram"], tur: "kanal" }, 1796120400: { n: ["instagram"], tur: "xeber", q: 1 }, 1796126000: { n: ["facebook"], tur: "x" } } };
  assert.equal(A.novu(state, "2026-12-01T10:12:00+0000", "REELS"), "kanal");    // 1764583920
  assert.equal(A.novu(state, "2026-12-01T10:21:00+0000", "REELS"), "qaynar");
  assert.equal(A.novu(state, "2026-12-01T11:53:20+0000", "REELS"), "Reels (jurnalda yoxdur)");  // yalnız facebook
  assert.equal(A.novu({}, "2026-12-01T10:00:00+0000", "IMAGE"), "şəkil/kart/link");
});

test("ölçü: seriya, günlər, bu gün, postlar; açar mətnə düşmür; alınmayan metrika bir dəfə soruşulur", async () => {
  const now = Date.parse("2026-12-01T11:10:00Z"), calls = [];
  const f = async url => {
    const u = new URL(url), p = u.pathname, m = u.searchParams.get("metric");
    calls.push(`${p} ${m || u.searchParams.get("fields") || ""}`);
    const j = x => ({ json: async () => x });
    if (p.endsWith("/111") && u.searchParams.get("fields")?.includes("access_token")) return j({ access_token: "SEHIFE-ACARI-123", instagram_business_account: { id: "222" } });
    if (p.endsWith("/222")) return j({ username: "8ulduz.az", followers_count: 5000, media_count: 900, website: "https://8ulduz.az/" });
    if (p.endsWith("/222/insights") && m === "follower_count") return j({ data: [{ name: "follower_count", values: [{ value: 30, end_time: "2026-11-29T08:00:00+0000" }, { value: 2, end_time: "2026-11-30T08:00:00+0000" }, { value: 0, end_time: "2026-12-01T08:00:00+0000" }] }] });
    if (p.endsWith("/222/insights") && m === "website_clicks") return j({ error: { message: "(#100) website_clicks SEHIFE-ACARI-123 yoxdur" } });
    if (p.endsWith("/222/insights")) return j({ data: [{ name: m, total_value: { value: 10, breakdowns: [{ results: [{ dimension_values: ["FOLLOWER"], value: 4 }, { dimension_values: ["NON_FOLLOWER"], value: 6 }] }] } }] });
    if (p.endsWith("/222/media")) return j({ data: [{ id: "m1", media_product_type: "REELS", media_type: "VIDEO", timestamp: "2026-12-01T10:12:00+0000", caption: "Başlıq\nmətn", permalink: "https://www.instagram.com/reel/A/" }, { id: "m0", media_product_type: "FEED", media_type: "IMAGE", timestamp: "2026-11-20T10:00:00+0000" }] });
    if (p.endsWith("/m1/insights")) return j({ data: [{ name: "reach", values: [{ value: 120 }] }, { name: "views", values: [{ value: 300 }] }] });
    if (p.endsWith("/222/stories")) return j({ data: [] });
    return j({ error: { message: "gözlənilməz" } });
  };
  const o = await A.olc({ env: { FB_PAGE_TOKEN: "ISTIFADECI-ACARI-456", FB_PAGE_ID: "111" }, f, now, state: { pn: { 1796119800: { n: ["instagram"], tur: "kanal" } } }, gunSay: 3 });
  assert.equal(o.hesab.izleyici, 5000);
  assert.deepEqual(o.seriya.map(x => x.gun), ["2026-11-28", "2026-11-29", "2026-11-30"]);
  assert.deepEqual(o.gunler.map(x => x.gun), ["2026-11-28", "2026-11-29", "2026-11-30"]);
  assert.equal(o.gunler[2].until, Date.parse("2026-12-01T08:00:00Z"));
  assert.equal(o.buGun.follows_and_unfollows.b.FOLLOWER, 4);
  assert.equal(calls.filter(c => c.endsWith("website_clicks")).length, 1);
  assert.equal(o.media.length, 1);
  assert.equal(o.media[0].tur, "kanal");
  assert.equal(o.media[0].reach, 120);
  const text = A.cedvel(o);
  assert.match(text, /Instagram abunəçi: 5000; Instagram günü 2026-11-30: \+0 yeni/);
  assert.match(text, /\| 2026-12-01 \| kanal \| 1 \| 120 \| 300 \|/);
  assert.ok(!text.includes("SEHIFE-ACARI-123") && !text.includes("ISTIFADECI-ACARI-456"));
});

test("açar yoxdursa sorğu yoxdur, sətir səbəbi deyir", async () => {
  let n = 0;
  const o = await A.olc({ env: {}, f: async () => { n++; return { json: async () => ({}) }; } });
  assert.equal(n, 0);
  assert.match(A.setir(o), /ölçülmədi \(FB_PAGE_TOKEN\/FB_PAGE_ID yoxdur\)/);
});

test("iş axını: gündəlik hesabatda və PR-da işləyir, xətası işi qırmızı etmir", () => {
  const y = require("fs").readFileSync(require("path").join(__dirname, "../.github/workflows/qaynar-hesabat.yml"), "utf8");
  assert.match(y, /- name: Instagram abunəçi artımı\n\s+if: \$\{\{ !cancelled\(\) \}\}\n\s+continue-on-error: true/);
  assert.ok(y.includes("run: node .github/scripts/ig-artim.cjs"));
});
