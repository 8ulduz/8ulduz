// Xəbərin mətni: mənbənin yazısının əvvəli, olduğu kimi (sahib, 2026-12-25: «paylaşılmış linklə bizim saytda açılan xəbər haqqında məlumat
// daha çox olsun», «mənbədən copy paste»; docs/xeber-metni.md): .github/scripts/metn.cjs götürür, assets/metn.js göstərir.
"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"), os = require("node:os"), path = require("node:path"), { execFileSync } = require("node:child_process");
const { pathToFileURL } = require("node:url");
const root = path.join(__dirname, "..");
const read = f => fs.readFileSync(path.join(root, f), "utf8").replace(/\r\n/g, "\n");
const M = require("../.github/scripts/metn.cjs");
const now = Date.parse("2026-12-25T12:00:00Z"), ok = () => false;
const xeber = (id, o = {}) => ({ id: String(id).padStart(16, "0"), title: "Gəncədə yeni məktəb binası istifadəyə verilib", source: "Report", sourceUrl: `https://report.az/${id}`, category: "tehsil", lang: "az", publishedAt: new Date(now - 6e5 * (Number(id) || 1)).toISOString(), ...o });
const MENBE = "Gəncə şəhərində 960 şagird yerlik yeni məktəb binası istifadəyə verilib. Binanın tikintisi 14 ay davam edib. Məktəbdə 40 sinif otağı, idman zalı və kitabxana var. Elm və Təhsil Nazirliyinin məlumatına görə, dərslər yanvarın 5-də başlayacaq. Bina üç mərtəbəlidir və qazanxana ilə təmin olunub.";

test("metn: only Azerbaijani news with a readable source is queued; many-source news first, the owner's topic never", () => {
  const rows = [xeber(1), xeber(2, { alts: [{ source: "APA", sourceUrl: "https://apa.az/2" }, { source: "Oxu", sourceUrl: "https://oxu.az/2" }] }),
    xeber(3, { category: "prezident" }), xeber(4, { lang: "ru" }), xeber(5, { video: "abc" }), xeber(6, { source: "8ULDUZ" }), xeber(7, { sourceUrl: "https://t.me/x/7" }),
    xeber(8, { publishedAt: new Date(now - 30 * 36e5).toISOString() }), xeber(9, { source: "Qadağan" })];
  const qayda = a => a.source === "Qadağan", s = now / 1000, id = n => String(n).padStart(16, "0"), nov = d => M.novbe(rows, { id: d }, now, qayda).map(a => Number(a.id));
  assert.deepEqual(nov({}), [2, 1]);
  // Mətni götürülən xəbər qayıtmır; alınmayan və ya qısa olan (y) 10 dəqiqədən sonra bir də, sonradan iki mənbə qoşulanda yenə.
  assert.deepEqual(nov({ [id(1)]: { t: s - 60, n: 1, c: 1, y: 1 }, [id(2)]: { t: s - 900, n: 1, c: 1 } }), []);
  assert.deepEqual(nov({ [id(1)]: { t: s - 900, n: 1, c: 1, y: 1 }, [id(2)]: { t: s - 60, n: 1, c: 2, y: 1 } }), [2, 1]);
  assert.deepEqual(nov({ [id(1)]: { t: s - 900, n: 1, c: 2, y: 1 }, [id(2)]: { t: s - 900, n: 3, c: 2, y: 1 } }), []);
  assert.deepEqual(M.menbeler(rows[1]).map(m => m.s), ["Report", "APA", "Oxu"]);
});

test("metn: the text is the source's own opening sentences, word for word and whole; calls to subscribe and other stories are left out", () => {
  const b = xeber(1).title;
  assert.equal(M.hisse(MENBE, b), MENBE);
  assert.equal(M.hisse(`${b}. ${MENBE}`, b), MENBE, "başlığın təkrarı düşür");
  assert.equal(M.hisse(`${MENBE} Bizi Telegram kanalımızda izləyin. Başqa xəbərin cümləsi buradadır.`, b), MENBE);
  assert.equal(M.hisse(`${MENBE} Yarımçıq qalan son cüm`, b), MENBE);
  assert.ok(M.hisse(`Polis N. Quliyevi və prof. Ə. Əliyevi dinləyib. ${MENBE}`, b).startsWith("Polis N. Quliyevi və prof. Ə. Əliyevi dinləyib. Gəncə"), "inisialda bölünmür");
  const uzun = `${MENBE} `.repeat(9), h = M.hisse(uzun, b);
  assert.ok(M.sozler(h).length <= M.SOZ.max && M.sozler(h).length > 70 && clean(uzun).startsWith(h) && h.endsWith("."), "bütöv məqalə yox, tam cümlənin sonuna qədər hissə");
  assert.equal(M.hisse("Ətraflı saytda.", b), "", "deməyə bir şey yoxdursa mətn yoxdur");
  const a = xeber(1, { alts: [{ source: "APA", sourceUrl: "https://apa.az/1" }] }), qisa = "Gəncədə yeni məktəb binası istifadəyə verilib və oraya 960 şagird qəbul ediləcək, dərslər yanvarda başlayacaq, deyə məlumat verilir.";
  assert.equal(M.sec(a, { "https://report.az/1": MENBE + " " + MENBE, "https://apa.az/1": MENBE }).s, "Report", "öz mənbəsi əvvəldir");
  assert.deepEqual(M.sec(a, { "https://report.az/1": qisa, "https://apa.az/1": MENBE }), { m: MENBE, s: "APA", u: "https://apa.az/1" }, "qısa yazandan geniş yazan yaxşıdır, adı da onunkudur");
  assert.equal(M.sec(a, { "https://report.az/1": "Müğənnilər konsertdə çıxış ediblər. Tamaşaçılar onları alqışlayıb. Tədbir gecəyədək davam edib və hamı razı qalıb, bilet də satılıb." }), null, "başqa xəbərin mətni götürülmür");
});
const clean = s => s.replace(/\s+/g, " ").trim();

test("metn: nothing about a child who died, was hurt or is a suspect; ordinary school and sport news stays", async () => {
  const { usaqHadise } = await import(pathToFileURL(path.join(root, "assets/metn.js")).href);
  for (const t of ["14 yaşlı E.S. kanala düşərək boğulub.", "Yeniyetmə Rauf Kərim bıçaqlanıb.", "Qəzada Elvin Soyadov ölüb. O, 2011-ci ildə anadan olub.", "Avtomobil məktəbli Elvin Soyadovu vurub.", "15 yaşlı qız nənəsinin evini qarət edib.", "9-cu sinifdə oxuyan qız intihar edib.", "UŞAQ QƏZADA ÖLDÜ"]) assert.equal(usaqHadise("", t), true, t);
  assert.equal(usaqHadise("Yeniyetmə vəfat edib", "Əli Soyadov atası ilə yaşayırdı."), true, "başlıqdan da baxılır");
  for (const t of ["Yeni məktəb istismara verilib, nazir Emin Soyadov şagirdlərin yanında olub.", "16 yaşlı Rauf Soyadov hücumda oynayır və iki qol vurub.", "Bakıda 35 yaşlı sürücü qəzada ölüb.", "Şagirdlər Şuşaya səfər edib, döyüş yollarını gəzib."]) assert.equal(usaqHadise("", t), false, t);
});

test("metn: one cycle writes only allowed texts; a broken reader costs nothing; old machine-written texts are removed", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "metn-d-")), log = [], evvel = globalThis.fetch;
  globalThis.fetch = async () => { throw new Error("şəbəkə yoxdur"); };
  try {
    fs.writeFileSync(path.join(dir, "ab.json"), JSON.stringify({ ab00000000000001: { t: now / 1000, b: "Köhnə", m: "Süni intellektin yazdığı", s: "Report", u: "https://report.az/9", c: "tehsil" } }));
    fs.writeFileSync(path.join(dir, "durum.json"), JSON.stringify({ v: 2, id: { ab00000000000001: { t: 1, n: 1, c: 1 } } }));
    const rows = [xeber(1), xeber(2, { title: "Gəncədə məktəb binası: Prezident sərəncam verib" }), xeber(3, { title: "Gəncədə məktəb binası yanında 14 yaşlı yeniyetmə vəfat edib" })];
    const o = { now, log: x => log.push(x), xeberler: async () => rows, sahib: m => m.map(x => /Prezident/.test(x)) };
    let r = await M.dovre(root, dir, { ...o, oxu: () => null });
    assert.equal(r.yazildi, 0);
    assert.deepEqual(JSON.parse(fs.readFileSync(path.join(dir, "durum.json"))), { v: 3, id: {} }, "oxuyucu düşəndə cəhd xərclənmir");
    assert.ok(!fs.existsSync(path.join(dir, "ab.json")), "süni intellektin yazdığı mətn silinir");
    r = await M.dovre(root, dir, { ...o, oxu: u => Object.fromEntries(u.map(x => [x, MENBE])) });
    const d = JSON.parse(fs.readFileSync(path.join(dir, "00.json")));
    assert.deepEqual(Object.keys(d).map(Number), [1]);
    assert.equal(d[xeber(1).id].m, MENBE);
    assert.deepEqual([r.yazildi, r.bos], [1, 1]);
  } finally { globalThis.fetch = evvel; fs.rmSync(dir, { recursive: true, force: true }); }
});

test("metn: texts live in a history-free branch, old and later-forbidden ones are deleted", () => {
  const t = fs.mkdtempSync(path.join(os.tmpdir(), "metn-")), uzaq = path.join(t, "uzaq.git"), dir = path.join(t, "is");
  const git = (...a) => execFileSync("git", a, { encoding: "utf8" }).trim();
  try {
    git("init", "-q", "--bare", uzaq); git("init", "-q", dir); git("-C", dir, "remote", "add", "origin", uzaq);
    const s = Math.floor(now / 1000), setir = (o = {}) => ({ t: s, b: "Başlıq", m: MENBE, s: "Report", u: "https://report.az/1", c: "tehsil", sn: M.saniye(MENBE), ...o });
    M.yazFayl(dir, "ab00000000000001", setir()); M.yazFayl(dir, "ab00000000000002", setir({ t: s - (M.SAXLA_GUN + 1) * 86400 })); M.yazFayl(dir, "cd00000000000003", setir({ s: "Bağlı" }));
    assert.equal(M.gonder(dir), true); assert.equal(M.gonder(dir), false, "dəyişiklik yoxdursa yazılmır");
    assert.equal(M.temizle(dir, now, a => a.source === "Bağlı"), 2);
    assert.equal(M.gonder(dir), true);
    assert.equal(git("-C", uzaq, "rev-list", "--count", "metn"), "1");
    assert.equal(git("-C", uzaq, "ls-tree", "--name-only", "metn"), "ab.json");
    assert.deepEqual(Object.keys(JSON.parse(git("-C", uzaq, "show", "metn:ab.json"))), ["ab00000000000001"]);
  } finally { fs.rmSync(t, { recursive: true, force: true }); }
});

test("metn: the page shows the text under the picture, escaped and policy-checked; without it the source's own summary or nothing", async () => {
  const evvel = [globalThis.document, globalThis.fetch];
  const varsa = { textarea: () => ({ set innerHTML(v) { this.value = v.replace(/&quot;/g, '"').replace(/&amp;/g, "&"); } }) };
  globalThis.document = { createElement: t => varsa[t](), querySelector: () => ({}) };
  try {
    const m = await import(pathToFileURL(path.join(root, "assets/metn.js")).href);
    const a = xeber(1, { summary: "" }), d = { m: `${MENBE} <b>`, s: "Report" };
    const h = m.html(a, d);
    assert.ok(h.includes("Xəbərin məzmunu") && h.includes("&lt;b&gt;") && h.includes("Mənbə: Report"));
    assert.ok((h.match(/<p>/g) || []).length >= 2, "abzaslara bölünür");
    assert.equal(m.html(a, d, () => true), "<i hidden></i>", "qayda qadağan edirsə göstərilmir");
    assert.equal(m.html(a, null), "<i hidden></i>");
    const x = m.html({ ...a, summary: "Tikinti 14 ay davam edib, dərslər yanvarın 5-də başlayacaq." }, null);
    assert.ok(x.includes("14 ay davam edib") && x.includes("Mənbə: Report"), "mənbənin xülasəsi olduğu kimi, mənbənin adı ilə");
    assert.equal(m.html({ ...a, summary: a.title + "." }, null), "<i hidden></i>", "başlığın təkrarı göstərilmir");
    assert.equal(m.html({ ...a, title: "14 yaşlı yeniyetmə vəfat edib", summary: "Əli Soyadov atası ilə birlikdə Rusiyada yaşayırdı, dedilər." }, null), "<i hidden></i>", "azyaşlının adı xülasədən də düşmür");
    const S = {}; let n = 0; const ur = [];
    globalThis.fetch = async u => { ur.push(u); return { ok: true, json: async () => ({ [a.id]: d }) }; };
    m.start(S, () => n++, ok);
    assert.equal(S.mt(a), "", "gələnə qədər boş");
    await new Promise(r => setTimeout(r, 5));
    assert.ok(S.mt(a).includes("960 şagird") && n === 2);
    S.mt(a); m.start(S, () => n++, ok);
    assert.deepEqual(ur, ["https://raw.githubusercontent.com/8ulduz/8ulduz/metn/00.json"], "bir xəbərə bir sorğu");
    globalThis.fetch = async () => { throw new Error("şəbəkə yoxdur"); };
    const b = { ...a, id: "ff00000000000001" }; S.mt(b); await new Promise(r => setTimeout(r, 5));
    assert.equal(S.mt(b), "<i hidden></i>", "şəbəkə olmayanda aşağıdakı hissə yenə görünür");
  } finally { [globalThis.document, globalThis.fetch] = evvel; }
  const js = read("assets/app.js"), v = js.slice(js.indexOf("function articleView(id)"), js.indexOf("// «Telegram-da izlə» (izle.cjs)."));
  assert.ok(v.indexOf("Xəbərin tam mətnini mənbədə oxu") < v.indexOf('class="mt"') && v.indexOf("imgUrl(a) ? img(a") < v.indexOf('class="mt"') && v.indexOf('class="mt"') < v.indexOf("Bu xəbərin mənbələri"), "mənbə düyməsi əvvəlki yerində, mətn şəkildən sonra");
  assert.ok(read("assets/app.css").includes(".mt:empty~*{visibility:hidden;animation:mt 0s 1.2s forwards}"), "mətn gələndə səhifə sıçramır");
});

test("metn: no AI and no key; the job is separate from the news flow and does not write to main or to the pages Google indexes", () => {
  const y = read(".github/workflows/metn.yml"), s = read(".github/scripts/metn.cjs");
  assert.ok(!/GEMINI|secrets\./i.test(y) && !/gemini|video-ssenari/i.test(s), "mətni heç nə yenidən yazmır");
  assert.ok(/refs\/heads\/\$\{BUDAQ\}/.test(s) && !/refs\/heads\/main/.test(s) && /const BUDAQ = "metn"/.test(s));
  assert.ok(!/metn\.cjs|metn_menbe/.test(read(".github/scripts/pipeline.sh")) && !/heads\/metn|metn\.cjs/.test(read("updater.py")));
  assert.ok(/code" != 2/.test(y), "budaq oxunmayanda boş nüsxə ilə üstündən yazılmır");
  for (const f of ["assets/metn.js", "assets/content-policy.js", "assets/app.js", ".github/scripts/", "/*.py"]) assert.ok(y.includes(`            ${f}\n`), `iş siyahısında ${f} var`);
});
