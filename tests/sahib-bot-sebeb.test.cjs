// Sahibin botuna gedən «getmədi» mesajı (sahib, 2026-12-07 — botun üç mesajının ekran şəkli: «bunlar hamısı səhv yazılıb»). Üç real
// səbəb iş 47833963728-dəndir (14:02–14:10 UTC, #733 birləşməmişdən başlamışdı). Səbəb məzmun sözündən deyil, NÖVÜNDƏN təsnif olunur;
// bizim xətamız (başlıq, tərcümə, alət, montaj) sahib elementini bağlamır. Saat dondurulub.
"use strict";
const test = require("node:test");
const { mock } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs"), path = require("path"), os = require("os");
const SB = require("../.github/scripts/sahib-bot.cjs");
const VD = require("../.github/scripts/video-dunya.cjs");
const SV = require("../.github/scripts/sosial-video.cjs");

const NOW = Date.parse("2026-12-07T14:10:00Z");
const saat = () => mock.timers.enable({ apis: ["Date"], now: NOW });

// Real səbəblər (sosial-video jurnalı, sahibXeta; tərcümə sətri jurnaldakı kimi).
const RAINMAKER = "X videosu: ötürülür (tərcümə ikinci dəfə də yoxlamadan keçmədi — [4] «Bu, əlil arabasında olan başqa bir uşağı da sevindirir.»: orijinalın mənası deyil) — @Rainmaker1973: Əlil arabasındakı uşaq dostunu sevindirir";
const MUHENDIS = "başlıq 2 sətrə sığmır (ən kiçik ölçü 64) — qısa başlıq lazımdır: «Mədinədə zəvvarlar üçün hər gün açılan nəhəng çətirlərin işləmə mexanizmi»";
const BPTHABER = "X videosu: ötürülür (kadr: kadrda azyaşlıya zorakılıq, istismar və ya alçaldıcı/təhlükəli vəziyyət görünür (kadrda azyaşlıya zorakılıq, istismar və ya alçaldıcı/təhlükəli vəziyyət görünür (Decision) — kadr 10, bal 0.52 ≥ 0.45)) — @bpthaber: Şanlıurfada motosiklet sürücüsü barmağı qopan qız uşağını xəstəxana çatdırıb";

test("sahib-bot: the three real «getmədi» texts are classified by the kind of reason — a quoted «uşağı» is not the minor rule, our own error is said plainly, no Decision/score/repeated brackets", () => {
  saat();
  try {
    const r = SB.sebebNovu(RAINMAKER);
    assert.equal(r.nov, "tercume");
    assert.equal(r.metn, "Hələ paylaşılmadı: danışığın tərcüməsi yoxlamadan keçmədi. Bu bizim texniki xətamızdır; video yenidən hazırlanacaq.");
    const m = SB.sebebNovu(MUHENDIS);
    assert.equal(m.nov, "basliq");
    assert.equal(m.metn, "Hələ paylaşılmadı: başlıq ekrana sığmadı. Bu bizim texniki xətamızdır; video yenidən hazırlanacaq.");
    const b = SB.sebebNovu(BPTHABER);
    assert.equal(b.nov, "azyasli");
    assert.equal(b.metn, "Paylaşılmadı: kadrlarda azyaşlıya zorakılıq və ya təhlükəli vəziyyət görünür (uşaq təhlükəsizliyi qaydası). İstisna istəsəniz, bildirin.");
    for (const t of [r.metn, m.metn, b.metn]) {
      assert.doesNotMatch(t, /Decision|bal \d|kadr \d|\(\(|ən kiçik ölçü|X videosu|@/, t);
      assert.ok(t.length <= 160, t);
    }
    // Əvvəlki testlər (sahib-bot.test.cjs) qalır.
    assert.match(SB.sebebDost("X videosu: ötürülür (kadr: qan və ya meyit görünür)"), /^Paylaşılmadı: kadrlarda qan/);
    assert.match(SB.sebebDost("kadr: azyaşlının üzü"), /^Paylaşılmadı: .*azyaşlı/);
    assert.match(SB.sebebDost("Qanun layihəsi haqqında"), /^Paylaşılmadı: Qanun/);
    // Mənbənin mətnindəki söz (qan, uşaq) qayda deyil.
    assert.doesNotMatch(SB.sebebDost("klip 204.7 s — 3 dəqiqədən uzundur, yarımçıq kəsilmir — @x: Uşaq qanlı döyüşdən sonra"), /azyaşlı|qan/);
    assert.equal(SB.sebebNovu("kadr: sərt qapı — yoxlanmadı (Decision cavab vermədi)").nov, "alet");
    assert.equal(SB.sebebNovu("iş 47813034486 seçdi, amma paylaşmadan bitdi (montaj, yoxlama və ya paylaşım)").nov, "montaj");
  } finally { mock.timers.reset(); }
});

test("sahib queue: our own error (title, translation, tool, unfinished montage) does not close the owner's item — after 3 attempts it is retried every 6 h and the owner gets one honest message; the hard gate still closes at once", () => {
  saat();
  try {
    // Sitat və mənbə mətni qapı hökmü sayılmır.
    assert.equal(VD.sahibQati(RAINMAKER), false);
    assert.equal(VD.sahibQati(BPTHABER), true);
    assert.equal(VD.sahibBizim(RAINMAKER), true);
    assert.equal(VD.sahibBizim(MUHENDIS), true);
    assert.equal(VD.sahibBizim(BPTHABER), false);
    assert.equal(VD.sahibBizim("başlıq: Azərbaycan rəhbərliyi haqqında xarici mənbə"), false, "istiqamət rəddi bizim xəta deyil");
    const items = [{ id: "2129566527934370005", a: "Rainmaker1973", u: "https://video.twimg.com/x.mp4", c: "İzah.", t: "2026-12-07T10:00:00Z", dur: 40 }];
    const state = {};
    const sonlar = [1, 2, 3, 4].map(k => VD.sahibRedd(state, items[0].id, RAINMAKER, NOW + (k - 1) * 7 * 3600e3));
    assert.deepEqual(sonlar, [false, false, true, false], "sahibə yalnız 3-cü cəhddə bir dəfə");
    assert.equal(state.sq[items[0].id].n, 4);
    assert.equal(state.sq[items[0].id].bizim, 1);
    // Bağlanmır: 6 saat sonra yenidən seçilir, 6 saatdan tez yox.
    const t4 = NOW + 3 * 7 * 3600e3;
    assert.equal(VD.sahibNovbe(state, t4 + 5 * 3600e3, { items, maxS: 176 }).item, null);
    assert.equal(VD.sahibNovbe(state, t4 + 6 * 3600e3 + 1000, { items, maxS: 176 }).item?.id, items[0].id);
    // Sonrakı səbəb bizim deyilsə element əvvəlki kimi bağlanır.
    VD.sahibRedd(state, items[0].id, "kadr: qan və ya meyit görünür", t4 + 7 * 3600e3);
    assert.equal(state.sq[items[0].id].bizim, undefined);
    assert.equal(VD.sahibNovbe(state, t4 + 30 * 3600e3, { items, maxS: 176 }).item, null);
    // Sərt qapı: ilk dəfədə bağlanır (#733), bizim deyil.
    const s2 = {};
    assert.equal(VD.sahibRedd(s2, "2129610709592142131", BPTHABER, NOW), true);
    assert.deepEqual([s2.sq["2129610709592142131"].n, s2.sq["2129610709592142131"].qati, s2.sq["2129610709592142131"].bizim], [VD.SAHIB_CEHD, 1, undefined]);
    // Jurnal.
    const s3 = { sq: { "1": { n: 2, t: NOW / 1000 - 4000 } } }, logs = [];
    SV.sahibXeta(s3, "1", MUHENDIS, NOW, s => logs.push(s), { env: { VIDEO_PAYLAS: "0" } });
    assert.ok(logs.some(s => /bizim texniki xətamız \(cəhd 3\) — element bağlanmır, 6 saatdan bir yenidən, sahibə yazılır/.test(s)), logs.join(" | "));
  } finally { mock.timers.reset(); }
});

test("sahib queue: a «tekrar» entry { id, tekrar } in video-sahib.json reopens the bot item itself (link, text and the bot reply stay) — a and b of 2026-12-07 are reopened, c (hard gate) is not", () => {
  saat();
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "yamaq-"));
  try {
    const fj = JSON.parse(fs.readFileSync(VD.SAHIB, "utf8")), repo = fj.tekrar;
    const yamaq = repo.map(x => x.id);
    assert.deepEqual(yamaq, ["2129455807666245807", "2129566527934370005"]);
    assert.ok(!repo.some(x => String(x.id) === "2129610709592142131") && !fj.items.some(x => String(x.id) === "2129610709592142131"), "c-yə toxunulmur");
    const tk = Date.parse(repo.find(x => x.id === yamaq[0]).tekrar);
    assert.ok(tk > Date.parse("2026-12-07T14:10:00Z"), "tekrar 3-cü cəhddən (14:02–14:10) sonradır");
    // Bot budağının elementi (sahib-bot.cjs elementTemiz sahələri).
    const bot = { id: "2129455807666245807", a: "muhendisIiktr", u: "https://video.twimg.com/amplify_video/1/vid/avc1/720x1280/a.mp4", c: "Mədinədə çətirlər.", t: "2026-12-07T10:00:00Z", bot: true, src: "https://x.com/muhendisIiktr/status/2129455807666245807" };
    const f = path.join(dir, "novbe.json");
    fs.writeFileSync(f, JSON.stringify({ items: [bot] }));
    const items = VD.sahibOxu(VD.SAHIB, { env: { SAHIB_BOT_FAYL: f } });
    const it = items.find(x => x.id === bot.id);
    assert.ok(it.bot, "sahibə cavab gedir");
    assert.equal(it.u, bot.u);
    assert.equal(it.tekrar, repo.find(x => x.id === bot.id).tekrar);
    assert.equal(items.filter(x => x.id === bot.id).length, 1);
    assert.ok(!items.some(x => x.id === "2129566527934370005"), "bot elementi olmayan yamaq növbəyə düşmür");
    // Köhnə «rədd» qeydi sıfırlanır.
    const state = { sq: { [bot.id]: { n: 3, t: Math.floor(Date.parse("2026-12-07T14:05:00Z") / 1000), sebeb: MUHENDIS } } };
    assert.deepEqual(VD.sahibGiris(state, bot.id, items), { tk: Math.floor(tk / 1000) });
  } finally { mock.timers.reset(); fs.rmSync(dir, { recursive: true, force: true }); }
});

test("sahib-bot: generated copy is retried without a permanent frame ban, notification is never empty", () => {
  const reason = "X videosu: ötürülür (əlavə mətn yoxlamadan keçmədi: qan və ya meyit sözü) — @sample: ";
  const st = {};
  assert.equal(VD.sahibQati(reason), false);
  assert.equal(VD.sahibBizim(reason), true);
  assert.equal(VD.sahibRedd(st, "123456", reason, NOW), false);
  assert.equal(st.emn?.["123456"], undefined);
  assert.equal(SB.sebebNovu(reason).nov, "metn");
  for (const text of [reason, "X videosu: ötürülür (digər səbəb) — @sample: mətn", null, "(.)"]) {
    assert.match(SB.sebebDost(text), /paylaşılmadı[.:] .*[\p{L}]/iu);
  }
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "sahib-redd-"));
  try {
    const file = path.join(dir, "state.json"), t = NOW / 1000;
    const stale = { n: 3, t, qati: 1, sebeb: reason }, real = { n: 3, t, qati: 1, sebeb: "kadr: qan və ya meyit görünür" };
    fs.writeFileSync(file, JSON.stringify({ sq: { a: stale, b: real }, emn: { a: stale, b: real } }));
    const loaded = SV.readState(file, NOW);
    assert.equal(loaded.sq.a.n, 0);
    assert.equal(loaded.emn.a, undefined);
    assert.deepEqual(loaded.emn.b, real);
    assert.deepEqual(loaded.sq.b, real);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test("sahib-bot: rolling back a different candidate keeps the earlier rejection and drops only the pending selection", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "sahib-snap-"));
  const state = { sq: {}, skip: {}, v: {} }, env = { VIDEO_DOGRULA: "1", VIDEO_AI: "0", VIDEO_PAYLAS: "0" };
  const log = () => {};
  try {
    await SV.dogrulaSec({ dir, state, now: NOW, env }, { log }, {
      secFn: async () => {
        SV.sahibXeta(state, "123456", "kadr: qan və ya meyit görünür", NOW, log, { env });
        state.sq["654321"] = { p: NOW / 1000 };
        return { id: "second", sahib: "654321", title: "test" };
      },
      yoxlaFn: async () => ({ gozle: "kvota" })
    });
    assert.equal(state.sq["123456"].qati, 1);
    assert.ok(state.emn["123456"]);
    assert.equal(state.sq["654321"], undefined);
    assert.equal(VD.sahibNovbe(state, NOW, { items: [{ id: "123456" }] }).item, null);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test("Kadr izahında film sözünün keçməsi film hökmü deyil", () => {
  assert.equal(SB.sebebNovu("kadr: kadr film, serial, teletamaşa, musiqi klipi və ya treyler parçasıdır").nov, "film");
  assert.equal(SB.sebebNovu("kadr: hadisə görünmür (3D layihədir, film deyil)").nov, "fakt");
});
