// Koordinatorun qərarı (c), (d), 2026-12-03 — sahibin rədd olunan iki elementi:
//   - Puma: 3 dəfə «şərh azdır: 107 simvol (ən az 120)». İzah kadrlardan və paylaşımdan genişləndirilir, qaydalar dəyişmir.
//   - Premyer Liqa: «film/klip kadrı» (sahibin 2026-11-26 qərarı: liqaların oyun kadrı götürülür), «danışan görünmür» və şərhçinin
//     tərcüməsi («Makkann», «qolur»). Kadr qapısına «rəsmi oyun yayımının kadrı real kadrdır» bəndi; film və klip rədd olunmaqda davam
//     edir. Səs şərhçinindir (danisiq: false) — danışığın yazısı və tərcümə işlənmir. İzah kadrdakı 9 qola uyğundur.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs"), os = require("os"), path = require("path");
const VD = require("../.github/scripts/video-dunya.cjs");
const VQ = require("../.github/scripts/video-qayda.cjs");
const VS = require("../.github/scripts/video-ssenari.cjs");
const DY = require("../.github/scripts/dil-yoxla.cjs");

const PUMA = "2127731435633311882", PREMYER = "2127734469616418995";
const el = id => VD.sahibOxu().find(x => x.id === id);

test("Puma: the explanation alone now meets the length rule (2 sentences, ≥ 120 characters), stays a short title and passes the language check; it returns to the queue", () => {
  const p = el(PUMA);
  assert.equal(VS.serhAzdir(p.c, VS.SERH_ORIJINAL), "", p.c);
  assert.ok(p.c.length >= 120 && p.c.length <= 420, String(p.c.length));
  assert.ok(VD.xIlkCumle(p.c).length <= VD.X_BASLIQ_MAX, "başlıq (birinci cümlə) kəsilmir");
  assert.equal(DY.metnYoxla(p.c).kecir, true);
  assert.match(p.c, /Petaka/, "paylaşımın faktı (ad, Pataqoniya) qalır");
  const t0 = Math.floor(Date.parse("2026-12-02T07:51:47Z") / 1000);
  assert.equal(VD.sahibNovbe({ sq: { [PUMA]: { n: 3, t: t0, sebeb: "şərh azdır" } } }, Date.parse("2026-12-03T07:00:00Z"), { items: [p], maxS: 116 }).item?.id, PUMA);
});

test("frame gate: an official match broadcast (goal compilation, replay, commentator, score, name plate) is a real frame; film, series, clip and trailer are still rejected", () => {
  assert.match(VQ.KADR_SETIRLER, /Rəsmi oyun yayımının kadrı real kadrdır — "yayim": false: liqanın, klubun və ya yarışın oyun görüntüsü, qol toplusu/);
  assert.match(VQ.KADR_SETIRLER, /Film, serial, klip və treyler kadrı isə "yayim": true qalır/);
  assert.match(VQ.KADR_SETIRLER, /- "yayim": true — kadr bədii filmin, serialın, teletamaşanın, musiqi klipinin, treylerin/);
  assert.match(VQ.kadrHokmu({ yayim: true }), /film\/klip kadrı götürülmür/, "film hökmü dəyişmir");
  // X kadr sualı: qol toplusunda hadisə oyunun özüdür; danışıq sualı (danışan görünürmü) yalnız danışığın yazısı olanda.
  const p = VD.xKadrPromptOf("Premyer Liqada doqquz qol göstərilir.", 10);
  assert.match(p, /Qol toplusu, oyunun epizodları: hadisə oyunun özüdür — mətndə deyilən qollar və ya epizodlar kadrlarda görünürsə "gorunur": true/);
  assert.doesNotMatch(p, /Bu DANIŞIQ videosudur/);
  assert.match(VD.xKadrPromptOf("Mətn.", 10, undefined, false, "Some speech here."), /Bu DANIŞIQ videosudur/, "danışıq videosunun sualı qalır");
});

test("Premier League item: commentary is not the event (danisiq: false) — no transcript, no translation, no speech-mode frame check; the text is our explanation of the nine goals", async () => {
  const p = el(PREMYER);
  assert.equal(p.danisiq, false);
  assert.match(p.c, /doqquz qol/);
  assert.ok(VD.xIlkCumle(p.c).length <= VD.X_BASLIQ_MAX);
  assert.equal(VS.serhAzdir(p.c, VS.SERH_ORIJINAL), "");
  assert.ok(Date.parse(p.tekrar) > Date.parse("2026-12-02T08:40:31Z"), "rədd qeydi sıfırlanır");
  // xHazirla: şərhçinin ingiliscə sözləri gəlir — xMetn-ə nə danışığın yazısı, nə tərcümə hissələri ötürülür.
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "premyer-")), file = path.join(dir, "reels.json"), logs = [], got = [];
  fs.writeFileSync(file, JSON.stringify({ items: [] }));
  const serh = { audio: true, dil: "en", dil_p: 0.99, soz: 60, nitq_s: 70, metn: "Oh what a goal from McCann, he scores again from the edge of the box and the crowd goes wild!", hisseler: [{ b: 0, s: 30, m: "Oh what a goal from McCann." }, { b: 30, s: 60, m: "He scores again!" }] };
  const run = item => VD.xHazirla({ now: Date.parse("2026-12-03T07:00:00Z"), state: {}, env: { GEMINI_API_KEY: "g", VIDEO_YAZI: "1", X_ESLI_GOZLE_MS: "0" }, policy: () => false, dir, log: s => logs.push(s), file, sahib: item,
    deps: { xEsli: async () => "The December 2006 Goal of the Month shortlist was something special", indir: async (u, f) => (fs.writeFileSync(f, "x"), ""), isti: () => [], erkenRedd: () => "",
      yaz: () => serh, xMetn: async (cc, o) => { got.push({ yazi: o.yazi, seq: o.seqmentler.length, gorunti: o.gorunti }); return { yox: "sınaq" }; } } });
  await run(p);
  assert.deepEqual(got[0], { yazi: "", seq: 0, gorunti: true });
  assert.ok(logs.some(s => /səs şərhçinindir \(danisiq: false\)/.test(s)), logs.join(" | "));
  // Sahib ayrıca göstəriş verməsə də idman şərhinə tərcümə yazılmır.
  got.length = 0;
  await run({ ...p, danisiq: undefined });
  assert.equal(got[0].yazi, serh.metn);
  assert.equal(got[0].seq, 0);
  got.length = 0;
  await run({...p,danisiq:undefined,m:"xeber",c:"Müəllim uşaqlara ingilis əlifbasını öyrədir",src:"English lesson",a:"english"});
  assert.equal(got[0].seq, 2);
});
