// Gemini-dən əvvəl ucuz yoxlama (koordinator, 2026-12-02 — kvota tədbiri 3: «rədd olunacaq namizədə mətn yazılmasın»). Həmin gün Türkiyə
// payı dolandan sonra dünya yolu Sabah-ın (tr) Türkiyə videolarını 20 dəfə seçib Gemini mətnini yazdı, sonra ortukluSec payla atdı
// (məs. «Samsunda dərəni keçən zaman suya qapılan avtomobildəki 2 nəfər xilas edilib», «Təkirdağda mənzildə yanğın baş verib»).
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs"), path = require("path"), os = require("os");
const VD = require("../.github/scripts/video-dunya.cjs");
const SV = require("../.github/scripts/sosial-video.cjs");

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), "evvel-"));
const NOW = Date.parse("2026-12-02T11:00:00Z");
const ENV = { GEMINI_API_KEY: "g", VIDEO_GEMINI_WAIT_MS: "0" };
// Bakı günündə artıq bir Türkiyə videosu (pn.tr) — adi Türkiyə namizədi üçün hədd 1 dolub.
const dolu = () => { const st = SV.readState("/yoxdur", NOW); st.pn = { [Math.floor(NOW / 1000) - 3600]: { tr: 1, n: ["instagram"] } }; return st; };
const item = (url, title, desc, pub = "Wed, 02 Dec 2026 10:40:00 GMT") => `<item><title>${title}</title><link>${url}</link><pubDate>${pub}</pubDate><description>${desc}</description><media:content url="${url}.mp4" type="video/mp4"/></item>`;
const RSS = `<rss><channel>${item("https://www.sabah.com.tr/video/yasam/dereyi-gecerken-akintiya-kapildi", "Samsun'da dereyi geçerken akıntıya kapılan otomobildeki 2 kişi kurtarıldı", "Samsun'da dereden geçmeye çalışan otomobil akıntıya kapıldı. İçindeki 2 kişi itfaiye ekiplerince kurtarıldı.")}${item("https://tv.example/v/oslo", "Dog rescued from frozen lake", "Firefighters pulled a dog from a frozen lake in Oslo after hours on the ice. The dog was returned to its owner.")}</channel></rss>`;
const M = [{ ad: "Sabah", dil: "tr", lent: "https://www.sabah.com.tr/rss/video.xml", nov: "mrss", istiqamet: [3, 15], sertler: "sınaq" }, { ad: "Sınaq TV", dil: "en", lent: "https://tv.example/rss", nov: "mrss", istiqamet: [3, 15], sertler: "sınaq" }];

test("cheap check before Gemini (world): when the Turkey cap is full, the Turkish candidate is not shown to Gemini — no text is written for a candidate that would be refused; the gate after the pick stays", async () => {
  const file = path.join(tmp(), "menbeler.json");
  fs.writeFileSync(file, JSON.stringify({ menbeler: M }));
  const gordu = [], logs = [];
  const deps = { oxu: async u => (/sabah/.test(u) ? RSS.replace(/<item>(?:(?!<\/item>)[\s\S])*tv\.example[\s\S]*?<\/item>/, "") : RSS.replace(/<item>(?:(?!<\/item>)[\s\S])*sabah[\s\S]*?<\/item>/, "")),
    sec: async pool => { gordu.push(pool.map(c => c.a.sourceUrl)); return { yox: "istiqamətə uyğun video yoxdur" }; } };
  const env = { ...ENV, DUNYA_TEZE_DEQ: "0" };
  // Pay dolub: Gemini yalnız Oslo klipini görür, jurnalda səbəb.
  let st = dolu();
  await VD.hazirla({ now: NOW, state: st, env, fetch: async () => ({ ok: false }), policy: () => false, dir: tmp(), log: s => logs.push(s), file, deps, evvelRedd: SV.evvelReddOf(st, NOW, env) });
  assert.deepEqual(gordu[0], ["https://tv.example/v/oslo"], logs.join(" | "));
  assert.ok(logs.some(s => /^dünya videosu: 1 namizəd Gemini-dən əvvəl ötürülür — mətn yazılmır \(Türkiyə payı: bu gün 1 Türkiyə videosu \(hədd 1; ikincisi yalnız qaynar/.test(s)), logs.join(" | "));
  assert.ok(!Object.keys(st.skip || {}).some(k => /sabah/.test(k)), "ötürülən namizəd skip-ə düşmür — pay sabah açılır");
  // Pay boşdur (bu gün Azərbaycan videosu gedib — Türkiyənin sırası, turkiyeSira): Türkiyə namizədi də Gemini-yə gedir.
  st = SV.readState("/yoxdur", NOW); st.pn = { [Math.floor(NOW / 1000) - 600]: { n: ["instagram"], tur: "xeber" } };
  await VD.hazirla({ now: NOW, state: st, env, fetch: async () => ({ ok: false }), policy: () => false, dir: tmp(), log: () => {}, file, deps, evvelRedd: SV.evvelReddOf(st, NOW, env) });
  assert.equal(gordu[1].length, 2);
  // Hamısı ötürülürsə Gemini heç soruşulmur.
  const say = gordu.length;
  st = dolu();
  await VD.hazirla({ now: NOW, state: st, env, fetch: async () => ({ ok: false }), policy: () => false, dir: tmp(), log: () => {}, file, deps: { ...deps, oxu: async u => (/sabah/.test(u) ? deps.oxu(u) : "<rss><channel></channel></rss>") }, evvelRedd: SV.evvelReddOf(st, NOW, env) });
  assert.equal(gordu.length, say, "Gemini soruşulmadı");
  // Son qapı dəyişmir: ortukluSec-in Türkiyə payı yenə yoxlayır (turkiyeRedd).
  assert.match(SV.turkiyeRedd({ tur: "dunya", title: "Samsunda avtomobil suya qapılıb", sourceUrl: "https://www.sabah.com.tr/x" }, dolu(), NOW, {}).redd, /Türkiyə payı/);
});

test("cheap check before Gemini (X): a Turkey candidate is dropped before the text request when the cap is full; manual picks and the owner's queue are not filtered here", async () => {
  const dir = tmp(), file = path.join(dir, "reels.json"), metn = [], logs = [];
  const t = new Date(NOW - 2 * 3600e3).toISOString();
  const it = (id, a, c) => ({ id, a, n: a, m: "xeber", u: `https://video.twimg.com/amplify_video/${id}/vid/avc1/720x1280/a.mp4?tag=21`, i: "https://pbs.twimg.com/x.jpg", w: 720, h: 1280, t, q: "h", v: 900000, c });
  fs.writeFileSync(file, JSON.stringify({ items: [it("2127000000000000001", "KupurHaber", "İstanbulda körpüdə zəncirvari qəza baş verib, çoxlu avtomobil zədələnib"), it("2127000000000000002", "Rainmaker1973", "Norveçdə yük maşını buzlu yolda sürüşüb yolun kənarına çıxıb")] }));
  const deps = { isti: () => [], xEsli: async () => "", indir: async () => "HTTP 404", xMetn: async c => { metn.push(c.x.id); return { yox: "sınaq" }; } };
  const run = (st, extra = {}) => VD.xHazirla({ now: NOW, state: st, env: { ...ENV, X_DX_YAS_DEQ: "0", X_ESLI_GOZLE_MS: "0", VIDEO_YAZI: "0" }, policy: () => false, dir, log: s => logs.push(s), file, deps, evvelRedd: SV.evvelReddOf(st, NOW, {}), ...extra });
  await run(dolu());
  assert.ok(!metn.includes("2127000000000000001"), `İstanbul namizədinə mətn yazılmamalıdır: ${metn.join(",")} | ${logs.join(" | ")}`);
  assert.ok(logs.some(s => /^X videosu: 1 namizəd Gemini-dən əvvəl ötürülür — mətn yazılmır \(Türkiyə payı/.test(s)), logs.join(" | "));
  // Əl ilə seçim: süzgəc yoxdur (operatorun qərarı; ortukluSec-in qaydası əl ilə seçimi paya saymır).
  logs.length = 0;
  await run(dolu(), { yalniz: "2127000000000000001" });
  assert.ok(!logs.some(s => /Gemini-dən əvvəl ötürülür/.test(s)), logs.join(" | "));
});
