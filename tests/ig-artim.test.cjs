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
  assert.equal(A.novu(state, "2026-12-01T10:12:00+0000", "IMAGE"), "şəkil/kart/link");   // vaxtı videoya yaxın olsa da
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
    if (p.endsWith("/222/insights") && m.split(",").includes("website_clicks")) return j({ error: { message: "(#100) website_clicks SEHIFE-ACARI-123 yoxdur" } });   // siyahıda olsa bütün sorğu düşür (real API kimi)
    if (p.endsWith("/222/insights") && m.includes(",")) return j({ data: m.split(",").map(name => ({ name, total_value: { value: 10 } })) });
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
  assert.match(text, /Instagram abunəçi: 5000, öz ölçümüz: ilk ölçü \(fərq növbəti gündən\); follower_count 2026-11-30: \+0 \(14 günün ortası \+16\.0\); Instagram günü 2026-11-30: profil baxışı 10, əhatə 10 \(izləməyən 60%\)/);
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
  const z = require("fs").readFileSync(require("path").join(__dirname, "../.github/workflows/ig-izleyici.yml"), "utf8");
  assert.ok(z.includes("run: node .github/scripts/ig-artim.cjs izleyici") && z.includes("restore-keys: ig-izleyici-") && y.includes("restore-keys: ig-izleyici-"));
  assert.match(y, /- name: Instagram abunəçi artımı\n\s+if: \$\{\{ !cancelled\(\) \}\}\n\s+continue-on-error: true/);
  assert.ok(y.includes("run: node .github/scripts/ig-artim.cjs"));
});

test("izləyici tarixçəsi: Bakı günü üzrə son ölçü və fərq; 120 gündən köhnəsi atılır", () => {
  const d = Date.parse("2026-12-01T11:00:00Z");
  const t = A.tarixYaz([{ t: d - 200 * 86400e3, n: 1 }, { t: d - 86400e3, n: 40 }, { t: d - 3600e3, n: 45 }], d, 46);
  assert.equal(t.length, 3);
  assert.deepEqual(A.tarixCedveli(t).map(x => [x.gun, x.n, x.ferq]), [["2026-11-30", 40, null], ["2026-12-01", 46, 6]]);
  assert.match(A.setir({ hesab: { izleyici: 46 }, seriya: [], gunler: [], xeta: [], tarix: t }), /Instagram abunəçi: 46, öz ölçümüz: 40 \(11-30 15:00\) → 46 \(12-01 15:00\), fərq \+6; follower_count və izlədi\/çıxdı: Meta 100-dən az/);
});

test("hekayənin öz xətası (az baxış) başqa hekayələrin metrikasını bağlamır", async () => {
  const f = async url => {
    const u = new URL(url), p = u.pathname, j = x => ({ json: async () => x });
    if (p.endsWith("/111")) return j({ access_token: "PT-ACAR-0001", instagram_business_account: { id: "222" } });
    if (p.endsWith("/222")) return j({ username: "x", followers_count: 46 });
    if (p.endsWith("/222/insights")) return j({ data: [] });
    if (p.endsWith("/222/media")) return j({ data: [] });
    if (p.endsWith("/222/stories")) return j({ data: [{ id: "s1" }, { id: "s2" }] });
    if (p.endsWith("/s1/insights")) return j({ error: { code: 10, message: "(#10) Not enough viewers for the media to show insights" } });
    if (p.endsWith("/s2/insights")) return j({ data: [{ name: "reach", values: [{ value: 7 }] }] });
    return j({});
  };
  const o = await A.olc({ env: { FB_PAGE_TOKEN: "U-ACAR-0002", FB_PAGE_ID: "111" }, f, now: Date.parse("2026-12-01T11:00:00Z"), gunSay: 1 });
  assert.equal(o.hekaye[1].reach, 7);
  assert.match(o.hekaye[0].e, /Not enough viewers/);
  assert.match(A.cedvel(o), /statistikası alınmayan 1/);
});

test("sorğu qənaəti: bölgüsüz gündəlik metrikalar bir sorğuda, post statistikası büdcə içində (Meta tətbiq həddi, 2026-12-01)", async () => {
  const now = Date.parse("2026-12-01T11:10:00Z");
  let say = 0;
  const media = Array.from({ length: 60 }, (_, i) => ({ id: `m${i}`, media_product_type: "REELS", media_type: "VIDEO", timestamp: new Date(now - (i + 1) * 600e3).toISOString() }));
  const f = async url => {
    say++;
    const u = new URL(url), p = u.pathname, m = u.searchParams.get("metric"), j = x => ({ json: async () => x });
    if (p.endsWith("/111")) return j({ access_token: "PT-ACAR-0003", instagram_business_account: { id: "222" } });
    if (p.endsWith("/222")) return j({ username: "x", followers_count: 46 });
    if (p.endsWith("/222/insights") && m && m.includes(",")) return j({ data: m.split(",").map(name => ({ name, total_value: { value: 1 } })) });
    if (p.endsWith("/222/insights")) return j({ data: [] });
    if (p.endsWith("/222/media")) return j({ data: media });
    if (p.endsWith("/222/stories")) return j({ data: Array.from({ length: 16 }, (_, i) => ({ id: `s${i}` })) });
    return j({ data: [{ name: "reach", values: [{ value: 5 }] }, { name: "views", values: [{ value: 6 }] }] });
  };
  const o = await A.olc({ env: { FB_PAGE_TOKEN: "U-ACAR-0004", FB_PAGE_ID: "111" }, f, now });
  assert.ok(o.sorgu <= 140, `sorğu ${o.sorgu}`);
  assert.equal(o.gunler[0].profile_views.v, 1, "bölgüsüz metrikalar bir sorğudan");
  assert.equal(o.media.length, 60, "postların hamısı sayılır");
  assert.ok(o.media.filter(x => Number.isFinite(x.reach)).length <= 40);
  assert.equal(o.hekayeCemi, 16);
  assert.ok(o.hekaye.length <= 10);
});
