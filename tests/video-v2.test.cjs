"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs"), os = require("os"), path = require("path");
const { spawnSync } = require("child_process");
const Q = require("../.github/scripts/v2/qayda.cjs");
const H = require("../.github/scripts/v2/hal.cjs");
const M = require("../.github/scripts/v2/menbe.cjs");
const MD = require("../.github/scripts/v2/media.cjs");
const Y = require("../.github/scripts/v2/yoxla.cjs");
const { boru } = require("../.github/scripts/v2/boru.cjs");
const { gizle } = require("../.github/scripts/v2/log.cjs");

const root = path.join(__dirname, "..");
const read = f => fs.readFileSync(path.join(root, f), "utf8");
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), "v2-"));
const NOW = Date.parse("2026-12-14T06:00:00Z"); // Bakı 10:00
const xeber = (ust = {}) => ({ id: "x1", nov: "x", m: "xeber", title: "Bakıda yol çökdü və maşın batdı", text: "Bakıda yol çökdü və maşın batdı", url: "https://video.twimg.com/a.mp4", link: "https://x.com/a/status/x1", publishedAt: new Date(NOW - 5 * 60e3).toISOString(), ...ust });

test("təzəlik: 180 dəqiqədən köhnə xəbər getmir, vaxtı bilinməyən ilk görünəndə qalır", () => {
  assert.match(Q.teze(xeber({ publishedAt: new Date(NOW - 181 * 60e3).toISOString() }), NOW, NOW), /köhnə xəbər/);
  assert.equal(Q.teze(xeber({ publishedAt: "" }), NOW, NOW), "");
  assert.match(Q.teze(xeber({ publishedAt: "" }), NOW, NOW - 200 * 60e3), /köhnə xəbər/);
  const kohne = { title: "Bakıda yol çökdü və maşın batdı", publishedAt: new Date(NOW - 200 * 60e3).toISOString() };
  assert.match(Q.teze(xeber(), NOW, NOW, [kohne]), /köhnə xəbər/);
});

test("təkrar: 45 dəqiqədə eyni başlıq və həmişə eyni hash", () => {
  const state = H.bos();
  H.qeydPost(state, { id: "a", title: "Bakıda yol çökdü və maşın batdı", hash: "abc", nov: "x" }, NOW - 20 * 60e3, ["kolge"]);
  assert.match(Q.tekrar(xeber({ id: "b" }), state, NOW), /eyni hadisə/);
  assert.match(Q.tekrar(xeber({ id: "c", title: "tam başqa mövzu burada yazıldı", text: "tam başqa mövzu burada yazıldı", hash: "abc" }), state, NOW + 2 * 86400e3), /eyni media hash/);
  assert.equal(Q.tekrar(xeber({ id: "d", title: "Gəncədə yeni park açıldı bu gün", text: "Gəncədə yeni park açıldı bu gün" }), state, NOW + 50 * 60e3), "");
});

test("həcm: gündə 10, təcili və sahib ara gözləməyə sıxışmır, gecə yalnız onlar", () => {
  const state = H.bos();
  assert.equal(Q.hecm(state, NOW, { tecili: true }), "");
  H.qeydPost(state, { id: "p", title: "bir başlıq kifayət etmir burada", nov: "x" }, NOW - 10 * 60e3, ["fb"]);
  assert.match(Q.hecm(state, NOW, {}), /pay yayılır/);
  assert.equal(Q.hecm(state, NOW, { tecili: true }), "");
  assert.equal(Q.hecm(state, NOW, { sahib: true }), "");
  for (let i = 0; i < 9; i++) H.qeydPost(state, { id: "n" + i, title: "başqa hadisə nömrə " + i + " burada", nov: "x" }, NOW - 3600e3 * (i + 1), ["fb"]);
  assert.match(Q.hecm(state, NOW, { tecili: true }), /gündəlik hədd/);
  assert.match(Q.hecm(H.bos(), Date.parse("2026-12-14T22:00:00Z"), {}), /gecə/);
  assert.equal(Q.hecm(H.bos(), Date.parse("2026-12-14T22:00:00Z"), { tecili: true }), "");
});

test("kino: gündə 2, 6 saat ara, başlıq yalnız film adıdır, 59 saniyə", () => {
  const state = H.bos();
  assert.equal(Q.kinoYeri(state, NOW), "");
  assert.equal(Q.KINO_MAX_S, 59);
  H.qeydPost(state, { id: "k1", title: "Arşın mal alan", nov: "kino", kino: true, film: "Arşın mal alan" }, NOW - 2 * 3600e3, ["kolge"]);
  assert.match(Q.kinoYeri(state, NOW), /6 saat/);
  state.kino[0].t = Math.floor(NOW / 1000) - 7 * 3600;
  assert.equal(Q.kinoYeri(state, NOW), "");
  H.qeydPost(state, { id: "k2", title: "O olmasın, bu olsun", nov: "kino", kino: true }, NOW - 8 * 3600e3, ["kolge"]);
  assert.match(Q.kinoYeri(state, NOW), /hədd 2/);
  assert.equal(Q.kinoBasliq("  «Sevil» "), "Sevil");
});

test("təhlükəsizlik: yalnız dörd səbəb, sahibə istisna cümləsi, keyfiyyət rədd deyil", () => {
  for (const red of ["cilpaq", "usaq", "qan", "siyasi", "ai"]) assert.match(Q.sahibMesaji(red), /İstisna istəsəniz, bildirin\./);
  assert.equal(Q.sahibMesaji("keyfiyyət"), "");
  assert.equal(Q.redmi("loqo"), false);
  assert.equal(Y.tehlukesizlikOxu({ red: "loqo" }).ok, false);
  const j = Y.tehlukesizlikOxu({ red: "qan", sebeb: "qan görünür", tesvir: "Yolda qəza var.", basliq: "Yolda qəza baş verib", ortuk: [[0, 0, 0.1, 0.1]] });
  assert.equal(j.red, "qan");
  assert.equal(Y.basliqOxu({ uygun: false, eded: true, tesvir: "Yolda qəza görünür." }).uygun, false);
  assert.match(Q.siyasiMetn({ hesab: "meydan", title: "x" }, { muxalifet: () => "meydan", muxalifetMetn: () => "" }), /müxalifət/);
});

test("montaj səsi saxlayır, ikinci səs və diktor yoxdur", () => {
  const args = MD.renderArgs({ file: "in.mp4", out: "out.mp4", font: "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf", ortuk: [[0.02, 0.02, 0.2, 0.08]] });
  assert.equal(args.filter(a => a === "-i").length, 1);
  assert.ok(args.includes("0:a:0?"));
  assert.match(args.join(" "), /boxblur/);
  assert.match(args.join("\n"), /comment=8ulduz\.az/);
  assert.doesNotMatch(args.join(" "), /apad|anullsrc|sine=/);
});

test("ünvan yalnız tanınan video hostlarıdır", () => {
  assert.equal(M.urlOlur("https://video.twimg.com/a.mp4"), true);
  assert.equal(M.urlOlur("https://example.com/a.mp4"), false);
  assert.equal(M.urlOlur("http://video.twimg.com/a.mp4"), false);
});

test("sirr jurnala düşmür", () => {
  const env = { GEMINI_API_KEY: "gizli-acar-123456", TELEGRAM_BOT_TOKEN: "123:ABC-secret" };
  assert.equal(gizle("açar gizli-acar-123456 və https://api.telegram.org/bot123:ABC-secret/sendVideo", env), "açar *** və https://api.telegram.org/bot***/sendVideo");
});

function boruOrtaq(dir, ust = {}) {
  const mp4 = path.join(dir, "src.mp4");
  const made = spawnSync("ffmpeg", ["-nostdin", "-hide_banner", "-loglevel", "error", "-y", "-f", "lavfi", "-i", "color=c=black:s=320x240:d=1", "-f", "lavfi", "-i", "sine=frequency=440:duration=1", "-shortest", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-c:a", "aac", mp4], { timeout: 20000 });
  assert.equal(made.status, 0, made.stderr?.toString());
  const state = ust.state || H.bos();
  const log = [];
  const posts = [];
  const onizle = [];
  const bildir = [];
  let sorguN = 0;
  const hesabatP = boru({
    state, dir, now: NOW, env: { VIDEO_V2_CANLI: "0", VIDEO_YAZI: "1", GEMINI_API_KEY: "gizli-acar-123456", ...(ust.env || {}) },
    log: s => log.push(s),
    topla: async () => ({ namized: ust.namized || [xeber()], rss: ust.rss || [], say: { sahib: 0, x: 1, tg: 0, ig: 0, rss: 0 } }),
    siyaset: ust.siyaset || (() => ""),
    eman: ust.eman || { istisnaVar: () => false, blokSebebi: () => "" },
    tekrar: { silinibOxu: () => [], silinibTekrar: () => "" },
    endir: async (_u, dest) => { fs.copyFileSync(mp4, dest); return { ok: true, bayt: 1000 }; },
    yaz: () => ({ audio: true, dil: "az", dil_p: 0.9, soz: 2, metn: "", hisseler: [] }),
    sorgu: async prompt => {
      sorguN++;
      if (String(prompt).startsWith("Sən")) return ust.hokm || { red: "", sebeb: "", tesvir: "Bakıda yol çöküb, maşın çuxurda qalıb.", basliq: "Bakıda yol çöküb, maşın çuxurda qalıb", kino: false, film: "", ortuk: [] };
      return ust.yox || { uygun: true, eded: false, tesvir: "Bakıda yol çöküb, maşın çuxurda qalıb.", altyazi: [] };
    },
    onizle: async p => { onizle.push(p.meta.title); return { ok: true }; },
    paylas: async () => { posts.push("canli"); return [{ net: "facebook" }]; },
    bildir: async (_e, m) => { bildir.push(m); return true; },
  });
  return { state, log, posts, onizle, bildir, sorguN, hesabat: hesabatP, mp4 };
}

test("boru kölgədə önizləmə göndərir, paylaşmır", async () => {
  const dir = tmp();
  const r = await boruOrtaq(dir);
  const h = await r.hesabat;
  assert.equal(h.kolge, true);
  assert.deepEqual(h.post, ["kolge"]);
  assert.equal(r.posts.length, 0);
  assert.equal(r.onizle.length, 1);
  assert.equal(r.state.posted.length, 1);
  assert.ok(r.log.some(s => s.startsWith("v2 fetch:")));
  assert.ok(r.log.some(s => s.includes("v2 onizle:")));
  assert.ok(!r.log.some(s => s.includes("gizli-acar")));
  assert.ok(fs.existsSync(path.join(dir, "video.mp4")));
  const p = MD.probe(path.join(dir, "video.mp4"));
  assert.equal(p.audio, true);
  assert.ok(p.duration > 0.5);
});

test("başlıq yoxlaması keçməyəndə literal təsvir yazılır", async () => {
  const dir = tmp();
  const r = await boruOrtaq(dir, { yox: { uygun: false, eded: true, tesvir: "Yol çöküb və maşın çuxurda dayanıb.", altyazi: [] } });
  const h = await r.hesabat;
  assert.equal(h.kolge, true);
  assert.equal(r.onizle[0], "Yol çöküb və maşın çuxurda dayanıb.");
  assert.ok(r.log.some(s => s.includes("literal")));
});

test("təhlükəsizlik rəddi yapışıqdır və sahibə səbəb gedir", async () => {
  const dir = tmp();
  const state = H.bos();
  const bir = await boruOrtaq(dir, { state, namized: [{ ...xeber(), sahib: true, nov: "sahib" }], hokm: { red: "qan", sebeb: "qan görünür", tesvir: "", basliq: "", kino: false, film: "", ortuk: [] } });
  const h = await bir.hesabat;
  assert.equal(h.kolge, false);
  assert.equal(h.red[0].red, "qan");
  assert.match(bir.bildir[0], /İstisna istəsəniz, bildirin\./);
  const sorgu = [];
  const iki = await boru({
    state, dir, now: NOW + 60000, env: { VIDEO_V2_CANLI: "0" }, log() {},
    topla: async () => ({ namized: [{ ...xeber(), sahib: true, nov: "sahib" }], rss: [], say: { sahib: 1, x: 0, tg: 0, ig: 0, rss: 0 } }),
    siyaset: () => "", eman: { istisnaVar: () => false, blokSebebi: () => "" }, tekrar: { silinibOxu: () => [], silinibTekrar: () => "" },
    sorgu: async () => { sorgu.push(1); return {}; }, endir: async () => ({ ok: false }), onizle: async () => ({ ok: true }), paylas: async () => [],
  });
  assert.equal(sorgu.length, 0);
  assert.ok(iki.skip.some(s => /yapışıqdır/.test(s.sebeb)));
});

test("xarici danışıq altyazısız getmir, altyazı ilə gedir", async () => {
  const qur = async (altyazi) => {
    const dir = tmp();
    const src = path.join(dir, "src.mp4");
    const made = spawnSync("ffmpeg", ["-nostdin", "-hide_banner", "-loglevel", "error", "-y", "-f", "lavfi", "-i", "color=c=black:s=320x240:d=1", "-f", "lavfi", "-i", "sine=frequency=440:duration=1", "-shortest", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-c:a", "aac", src], { timeout: 20000 });
    assert.equal(made.status, 0);
    const log = [];
    const h = await boru({
      state: H.bos(), dir, now: NOW, env: { VIDEO_V2_CANLI: "0", VIDEO_YAZI: "1" }, log: s => log.push(s),
      topla: async () => ({ namized: [xeber()], rss: [], say: { sahib: 0, x: 1, tg: 0, ig: 0, rss: 0 } }),
      siyaset: () => "", eman: { istisnaVar: () => false, blokSebebi: () => "" }, tekrar: { silinibOxu: () => [], silinibTekrar: () => "" },
      endir: async (_u, dest) => { fs.copyFileSync(src, dest); return { ok: true }; },
      yaz: () => ({ audio: true, dil: "tr", soz: 8, hisseler: [{ b: 0, s: 1, m: "merhaba" }] }),
      sorgu: async prompt => String(prompt).startsWith("Sən") ? { red: "", tesvir: "Adam küçədə danışır.", basliq: "Adam küçədə danışır", kino: false, film: "", ortuk: [] } : { uygun: true, eded: false, tesvir: "Adam küçədə danışır.", altyazi },
      onizle: async () => ({ ok: true }), paylas: async () => [],
    });
    return { h, log };
  };
  const sus = await qur([]);
  assert.equal(sus.h.kolge, false);
  assert.ok(sus.log.some(s => /altyazı alınmadı/.test(s)));
  const var_ = await qur([{ b: 0, s: 1, m: "Salam." }]);
  assert.equal(var_.h.kolge, true);
  assert.ok(var_.log.some(s => /altyazı/.test(s)));
});

test("canlı rejim paylaşır, önizləmə göndərmir", async () => {
  const dir = tmp();
  const r = await boruOrtaq(dir, { env: { VIDEO_V2_CANLI: "1" } });
  const h = await r.hesabat;
  assert.equal(h.canli, true);
  assert.deepEqual(r.posts, ["canli"]);
  assert.equal(r.onizle.length, 0);
  assert.deepEqual(h.post, ["facebook"]);
});

test("köhnə paylaşım VIDEO_V2_CANLI=1 olanda dayanır, boş dəyərdə dayanmır", () => {
  const dir = tmp();
  const env = { ...process.env, VIDEO_STATE: path.join(dir, "yox.json"), VIDEO_V2_CANLI: "1" };
  delete env.GEMINI_SAY_FAYL;
  const r = spawnSync(process.execPath, [path.join(root, ".github/scripts/sosial-video.cjs"), "paylas", dir], { cwd: root, env, encoding: "utf8", timeout: 30000 });
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /köhnə sistem paylaşmır/);
  const yml = read(".github/workflows/sosial-video.yml");
  const v2 = read(".github/workflows/video-v2.yml");
  assert.match(yml, /VIDEO_V2_CANLI: \$\{\{ vars\.VIDEO_V2_CANLI \}\}/);
  assert.match(yml, /id: paylas\n        if: steps\.sec\.outputs\.hazir == '1'/);
  assert.match(v2, /VIDEO_V2_CANLI: \$\{\{ vars\.VIDEO_V2_CANLI \}\}/);
  assert.doesNotMatch(v2, /VIDEO_V2_CANLI:\s*['"]1['"]/);
  assert.match(v2, /group: video-v2/);
  assert.match(read(".github/workflows/video-yeniden.yml"), /VIDEO_V2_CANLI: \$\{\{ vars\.VIDEO_V2_CANLI \}\}/);
  assert.match(read(".github/scripts/sosial-video.cjs"), /VIDEO_V2_CANLI === "1"/);
});
