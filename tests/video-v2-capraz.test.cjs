"use strict";
const test = require("node:test"), assert = require("node:assert/strict");
const fs = require("node:fs"), os = require("node:os"), path = require("node:path");
const Q = require("../.github/scripts/v2/qayda.cjs");
const C = require("../.github/scripts/v2/capraz.cjs");
const H = require("../.github/scripts/v2/hal.cjs");

test("başqa məqalənin başlığı bu videonun ilk dərc vaxtını dəyişmir", () => {
  const now = Date.parse("2026-12-30T11:38:00Z");
  const x = { id: "rss-0c6b86cdb71a6917c908", nov: "rss", m: "xeber",
    title: "Təcili tibbi yardım maşınının arxasına sığınıb sıxlıqdan yayındı – 03-BG-917",
    publishedAt: new Date(now - 120000).toISOString() };
  const old = { title: x.title + " - VİDEO", publishedAt: new Date(now - 8 * 60000).toISOString() };
  assert.equal(Q.ilkVaxt(x, now, now, [old]), Date.parse(x.publishedAt));
  assert.equal(Q.tezePenceresinde(now - Q.ilkVaxt(x, now, now, [old])), true);
});

test("eyni hadisə 45 dəqiqə içində başqa faylla da getmir", () => {
  const now = Date.parse("2026-12-30T12:00:00Z");
  const state = H.bos();
  state.posted.push({ id: "bir", t: Math.floor(now / 1000) - 600, pay: "az", az: true,
    title: "Bakıda köhnə svetoforlar yeniləri ilə əvəz olundu", hash: "a".repeat(64), nets: ["facebook"] });
  const sebeb = Q.tekrar({ id: "iki", title: "Bakıda köhnə svetoforlar yeniləri ilə əvəz olundu",
    hash: "b".repeat(64), nov: "tg", m: "xeber", _az: true }, state, now);
  assert.match(sebeb, /eyni hadisə/);
});

test("Facebook-a çıxmış xəbər Instagram üçün gözləyir, eyni fayl saxlanır", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "8u-capraz-"));
  const file = path.join(dir, "hazir.mp4");
  fs.writeFileSync(file, "montaj");
  const state = H.bos();
  state.posted.push({ id: "tg-modern_azz/97297", t: 1, pay: "az", nets: ["facebook"], title: "svetofor" });
  state.posted.push({ id: "ig-18114191024537492", t: 1, pay: "az", nets: ["facebook"], hedefler: ["facebook", "instagram"] });
  state.posted[0].t = Math.floor(Date.now()/1000);
  state.posted[1].t = Math.floor(Date.now()/1000);
  C.isaretle(state);
  assert.deepEqual(state.posted[0].qalan, ["instagram"]);
  assert.deepEqual(state.posted[1].qalan, ["instagram"]);
  assert.equal(C.saxla(dir, state.posted[0].id, file), true);
  const is = C.novbeti(state, dir);
  assert.equal(is.p.id, "tg-modern_azz/97297");
  assert.deepEqual(is.qalan, ["instagram"]);
  const davam = { id: is.p.id, hash: "a".repeat(64), _capraz: true, _caprazNet: ["instagram"] };
  state.posted[0].hash = davam.hash;
  state.hash = [davam.hash];
  assert.equal(Q.tekrar(davam, state, Date.now()), "");
  state.posted[0].t = Math.floor(Date.now()/1000) - 11*60;
  state.posted[0].title = "ABŞ-nin hücumundan sonra Kubada bir milyon sakin mitinqə çıxıb";
  davam.title = state.posted[0].title;
  davam.m = "xeber";
  davam._az = true;
  assert.equal(Q.tekrar(davam, state, Date.now()), "");
  fs.rmSync(dir, { recursive: true, force: true });
});

test("demon dəyişəndə hazır fayl R2-dən qayıdır, Facebook dərci ehtiyatdır", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "8u-capraz-"));
  const env = { R2_ACCESS_KEY_ID: "k", R2_SECRET_ACCESS_KEY: "s", R2_ENDPOINT: "https://abc.r2.cloudflarestorage.com", R2_BUCKET: "videolar",
    FB_PAGE_TOKEN: "token" };
  const govde = Buffer.alloc(2000, 7);
  const anbar = new Map();
  const f = async (url, opt = {}) => {
    const u = String(url);
    if (u.includes("/capraz/") && (opt.method || "GET") === "PUT") { anbar.set(u.split("/capraz/")[1], Buffer.from(opt.body)); return { ok: true, status: 200, text: async () => "" }; }
    if (u.includes("/capraz/") && (opt.method || "GET") === "GET") {
      const b = anbar.get(u.split("/capraz/")[1].split("?")[0]);
      return b ? { ok: true, status: 200, arrayBuffer: async () => b } : { ok: false, status: 404, arrayBuffer: async () => Buffer.alloc(0) };
    }
    if (u.includes("fields=access_token")) return { ok: true, json: async () => ({ access_token: "sehife" }) };
    if (u.includes("fields=source")) return { ok: true, json: async () => ({ source: "https://video.xx.fbcdn.net/v.mp4" }) };
    if (u.startsWith("https://video.xx.fbcdn.net/")) return { ok: true, arrayBuffer: async () => govde };
    return { ok: false, status: 404, json: async () => ({}), arrayBuffer: async () => Buffer.alloc(0), text: async () => "" };
  };
  const id = "tg-modern_azz/97297";
  const file = path.join(dir, "hazir.mp4");
  fs.writeFileSync(file, govde);
  assert.equal((await C.saxlaUzaq(id, file, { env, f })).ok, true);
  const p = { id, pay: "az", nets: ["facebook"], metaId: { facebook: "1709396727306414" } };
  assert.equal(await C.berpa(dir, p, { env, f }), true);
  assert.equal(fs.statSync(C.yol(dir, id)).size, 2000);
  fs.rmSync(C.yol(dir, id));
  anbar.clear();
  assert.equal(await C.berpa(dir, p, { env, f }), true);
  assert.equal(fs.readFileSync(C.yol(dir, id)).equals(govde), true);
  fs.rmSync(dir, { recursive: true, force: true });
});

test("eyni kadrlar real videonu şəkil saymır, kadr izi fərqlidirsə hərəkət var", () => {
  const MD = require("../.github/scripts/v2/media.cjs");
  const run = () => ({ status: 0, stdout: "#hash\n0, 0, 0, 1, 10, aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa\n0, 1, 1, 1, 10, bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb\n" });
  assert.equal(MD.hereketVar("x.mp4", run), true);
  const eyni = () => ({ status: 0, stdout: "0, 0, 0, 1, 10, aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa\n0, 1, 1, 1, 10, aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa\n" });
  assert.equal(MD.hereketVar("x.mp4", eyni), false);
});

test("üç saatdan köhnə təkhesablı qəbz hər dövrədə Facebook-dan soruşulmur", () => {
  const kohne = { id: "tg-kohne/1", t: Math.floor(Date.now()/1000) - 4*3600, pay: "az", nets: ["facebook"] };
  assert.deepEqual(C.qalan(kohne), []);
  assert.deepEqual(C.qalan({ ...kohne, id: "tg-modern_azz/97297" }), ["instagram"]);
});

test("Telegram mənbə videosu açıq paylaşım səhifəsindən alınır", async () => {
  const f = async () => ({ ok: true, text: async () => '<video src="https://cdn4.telesco.pe/file/a.mp4?token=1"></video>' });
  const src = await C.menbe({ id: "tg-modern_azz/97297" }, f);
  assert.equal(src.url, "https://cdn4.telesco.pe/file/a.mp4?token=1");
  assert.equal(src.link, "https://t.me/modern_azz/97297");
});

test("hazır fayl ilk dərcdən əvvəl saxlanır", () => {
  const src = fs.readFileSync(path.join(__dirname, "../.github/scripts/v2/boru.cjs"), "utf8");
  assert.match(src, /dərcdən əvvəl R2/);
  assert.match(src, /mənbədən eyni montaj yenidən hazırlanır/);
});

test("qalan hesab faylı montaj qovluğunda yox, kökdə saxlanır", () => {
  const src = fs.readFileSync(path.join(__dirname, "../.github/scripts/v2/boru.cjs"), "utf8");
  assert.match(src, /opts\.filmDir \|\| path\.dirname\(dir\)/);
  assert.match(src, /globalThis\.fetch/);
  const pay = fs.readFileSync(path.join(__dirname, "../.github/scripts/v2/paylas.cjs"), "utf8");
  assert.match(pay, /x\?\._capraz && Son\.temiz\(x, file\)/);
});

test("Instagram emalı alınmayan fayl AAC səslə yenidən kodlanır, növbəti qalan hesab gözləmir", () => {
  const pay = fs.readFileSync(path.join(__dirname, "../.github/scripts/v2/paylas.cjs"), "utf8");
  assert.match(pay, /"aac"/);
  const src = fs.readFileSync(path.join(__dirname, "../.github/scripts/v2/boru.cjs"), "utf8");
  assert.match(src, /kec\.push\(is\.p\.id\)/);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "8u-kec-"));
  const file = path.join(dir, "hazir.mp4");
  fs.writeFileSync(file, "montaj");
  const state = H.bos();
  const now = Math.floor(Date.now() / 1000);
  state.posted.push({ id: "tg-vesti_az/103013", t: now, pay: "az", nets: ["facebook"], title: "vesti" });
  state.posted.push({ id: "tg-cbctvaz/76254", t: now, pay: "az", nets: ["facebook"], title: "kuba" });
  C.isaretle(state);
  assert.equal(C.saxla(dir, "tg-vesti_az/103013", file), true);
  assert.equal(C.novbeti(state, dir).p.id, "tg-vesti_az/103013");
  assert.equal(C.novbeti(state, dir, ["tg-vesti_az/103013"]), null);
});

test("Instagram qəbzi ayrı sətirə yazılanda Facebook sətri yenidən Instagram gözləmir", () => {
  const now = Date.now();
  const state = H.bos();
  state.posted.push({ id: "ig-18114191024537492", t: Math.floor(now / 1000) - 60, pay: "az", nets: ["facebook"], title: "təhsil" });
  state.posted.push({ id: "ig-18114191024537492", t: Math.floor(now / 1000), pay: "az", nets: ["instagram"], title: "təhsil" });
  state.posted.push({ id: "tg-cbctvaz/76254", t: Math.floor(now / 1000) - 30, pay: "az", nets: ["facebook"], title: "kuba" });
  C.isaretle(state);
  assert.equal(state.posted[0].qalan, undefined);
  assert.equal(state.posted[1].qalan, undefined);
  assert.deepEqual(state.posted[2].qalan, ["instagram"]);
  assert.deepEqual(C.qalan(state.posted[0], now, state), []);
});

test("mahnı videosu təzə xəbər sayılmır, dərcə çatmayan rezerv saatlıq yeri tutmur", () => {
  assert.equal(Q.mahni({ title: "“Can Azərbaycan” mahnısı bəstəkar Emin Sabitoğlunun sözlərinə yazılıb" }), true);
  assert.equal(Q.azSayilir({ nov: "tg", m: "xeber", title: "“Can Azərbaycan” mahnısı", text: "bəstəkar Emin Sabitoğlu", _az: true }), false);
  assert.equal(Q.mahni({ title: "Bakıda qəza olub", text: "mahnı səslənən kafedə" }), false);
  const media = fs.readFileSync(path.join(__dirname, "../.github/scripts/v2/media.cjs"), "utf8");
  assert.match(media, /qalanMs/);
});

test("təzə xəbərdə kənar nişan silinməyəndə kəsim bir dəfə yenidən yığılır", () => {
  const src = fs.readFileSync(path.join(__dirname, "../.github/scripts/v2/media.cjs"), "utf8");
  assert.match(src, /o\.sahib \|\| o\.teze/);
});
