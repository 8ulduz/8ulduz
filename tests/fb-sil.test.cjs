// .github/scripts/fb-sil.cjs: Facebook Reels-ini əl ilə silmək. Şəbəkə yoxdur: Graph API saxtadır.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const S = require("../.github/scripts/fb-sil.cjs");

const ENV = { FB_PAGE_TOKEN: "ISTIFADECI-ACARI-1", FB_PAGE_ID: "111" };
function saxta(silinen = new Set()) {
  const calls = [];
  const f = async (url, o) => {
    const u = new URL(url), p = u.pathname, j = x => ({ json: async () => x });
    calls.push(`${o.method} ${p}`);
    if (p.endsWith("/111") && o.method === "GET") return j({ access_token: "SEHIFE-ACARI-2", instagram_business_account: { id: "222" } });
    if (p.endsWith("/111/video_reels")) return j({ data: [
      { id: "901", created_time: "2026-12-01T12:25:00+0000", description: "Bakıda bal yarmarkası fəaliyyətə başlayıb\n\nmətn", permalink_url: "/reel/901" },
      { id: "902", created_time: "2026-12-01T11:00:00+0000", description: "Başqa xəbər", permalink_url: "/reel/902" },
      { id: "903", created_time: "2026-11-30T15:56:00+0000", description: "İzmirdə autizmli uşaqlara qarşı zorakılıq kameralara düşdü", permalink_url: "/reel/903" }] });
    if (p.endsWith("/222/media")) return j({ data: [{ id: "77", caption: "🔔 @8ulduz.az — abunə ol\nBakıda bal yarmarkası fəaliyyətə başlayıb", timestamp: "2026-12-01T12:26:00+0000", permalink: "https://www.instagram.com/reel/X/" }] });
    const id = p.split("/").pop();
    if (o.method === "DELETE") { silinen.add(id); return j({ success: true }); }
    if (silinen.has(id)) return j({ error: { code: 100, message: "Object with ID '" + id + "' does not exist" } });
    return j({ id, description: "Bakıda bal yarmarkası fəaliyyətə başlayıb", created_time: "2026-12-01T12:25:00+0000" });
  };
  return { f, calls };
}

test("tap: yalnız oxuyur, başlığa görə Facebook və Instagram nömrələrini verir", async () => {
  const { f, calls } = saxta();
  const o = await S.tap({ env: ENV, f, basliqlar: ["Bakıda bal yarmarkası fəaliyyətə başlayıb", "İzmirdə autizmli uşaqlara qarşı zorakılıq"] });
  assert.deepEqual(o.fb.map(v => v.id), ["901", "903"]);
  assert.deepEqual(o.ig.map(m => m.id), ["77"]);
  assert.ok(calls.every(c => c.startsWith("GET")), "tap heç nə silmir");
});

test("sil: yalnız verilən nömrələri silir və silindiyini yoxlayır; olmayanı silmir", async () => {
  const sil = new Set(["555"]), { f, calls } = saxta(sil);
  const o = await S.sil({ env: ENV, f, ids: ["901", "555"] });
  assert.deepEqual(calls.filter(c => c.startsWith("DELETE")), ["DELETE /v27.0/901"]);
  assert.equal(o[0].sil, "silindi");
  assert.match(o[0].yoxla, /tapılmır ✓/);
  assert.match(o[1].netice, /artıq yoxdur/);
});

test("iş axını: yalnız əl ilə, yalnız main-də; silmə yalnız «sil» girişi ilə", () => {
  const y = require("fs").readFileSync(require("path").join(__dirname, "../.github/workflows/fb-sil.yml"), "utf8");
  assert.ok(/^on:\n  workflow_dispatch:/m.test(y) && !/schedule:|pull_request:|push:/.test(y));
  assert.ok(y.includes("if: github.ref == 'refs/heads/main'") && y.includes("if: inputs.sil != ''"));
});
