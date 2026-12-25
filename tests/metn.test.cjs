// Xəbərin öz sözümüzlə qısa mətni (sahib, 2026-12-25: «paylaşılmış linklə bizim saytda açılan xəbər haqqında məlumat daha çox olsun»;
// docs/xeber-metni.md): .github/scripts/metn.cjs yazır, assets/metn.js göstərir, aparıcı həmin mətni oxuyur.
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
const YAXSI = "Gəncə sakinlərinin uşaqları üçün yeni təhsil ocağı hazırdır. Üçmərtəbəli bina 960 şagird üçün nəzərdə tutulub. İnşaat işlərinə 14 ay vaxt sərf olunub. Burada 40 sinif otağı ilə yanaşı idman zalı və kitabxana da yaradılıb. Nazirliyin məlumatına görə, ilk dərslər yanvarın 5-də keçiriləcək.";
const is = (metn, o = {}) => ({ a: xeber(1, o), menbe: [{ s: "Report", u: "https://report.az/1", b: "", m: MENBE }], metn });

test("metn: only Azerbaijani news with a readable source is queued; many-source news first, the owner's topic never", () => {
  const rows = [xeber(1), xeber(2, { alts: [{ source: "APA", sourceUrl: "https://apa.az/2" }, { source: "Oxu", sourceUrl: "https://oxu.az/2" }] }),
    xeber(3, { category: "prezident" }), xeber(4, { lang: "ru" }), xeber(5, { video: "abc" }), xeber(6, { source: "8ULDUZ" }), xeber(7, { sourceUrl: "https://t.me/x/7" }),
    xeber(8, { publishedAt: new Date(now - 30 * 36e5).toISOString() }), xeber(9, { source: "Qadağan" })];
  const d = { id: {} }, qayda = a => a.source === "Qadağan";
  assert.deepEqual(M.novbe(rows, d, now, qayda).map(a => Number(a.id)), [2, 1]);
  // Baxılan xəbər qayıtmır; alınmayan cəhd 10 dəqiqədən sonra bir də, sonradan iki mənbə qoşulan xəbər bir dəfə.
  const s = now / 1000, id = n => String(n).padStart(16, "0");
  assert.deepEqual(M.novbe(rows, { id: { [id(1)]: { t: s - 60, n: 1, c: 1, y: 1 }, [id(2)]: { t: s - 60, n: 3, c: 1 } } }, now, qayda), []);
  assert.deepEqual(M.novbe(rows, { id: { [id(1)]: { t: s - 900, n: 1, c: 1, y: 1 }, [id(2)]: { t: s - 900, n: 1, c: 1 } } }, now, qayda).map(a => Number(a.id)), [2, 1]);
  assert.deepEqual(M.novbe(rows, { id: { [id(1)]: { t: s - 900, n: 1, c: 2, y: 1 }, [id(2)]: { t: s - 900, n: 1, c: 2, a: 1 } } }, now, qayda), []);
  assert.deepEqual(M.menbeler(rows[1]).map(m => m.s), ["Report", "APA", "Oxu"]);
});

test("metn: a text passes only with the source's own facts, names and numbers, in correct Azerbaijani, in its own words", () => {
  const a = xeber(1), y = t => M.sebebi(a, t, MENBE, ok);
  assert.equal(y(YAXSI), "");
  assert.match(y(YAXSI.replace("960", "980")), /rəqəm/);
  assert.match(y(YAXSI.replace("Üçmərtəbəli bina", "Üçmərtəbəli bina Sumqayıtda yerləşir və")), /ad/);
  assert.match(y(YAXSI.replace("40 sinif otağı", "qırx beş sinif otağı")), /say/);
  assert.match(y(MENBE.replace("üç mərtəbəlidir", "üçmərtəbəlidir")), /köçürür/);
  assert.match(y("Yeni məktəb hazırdır."), /söz sayı|uzunluq/);
  assert.match(y(YAXSI.replace("hazırdır", "çoxalub hazırdır")), /dil/);
  assert.match(M.sebebi(a, YAXSI, MENBE, () => true), /qayda/, "saytın mənbə qaydası");
  assert.match(y(YAXSI.replace("məlumatına görə", "məlumatına görö")), /dil.*görö/);
  assert.ok(M.movzu(a.title, MENBE) >= 0.4);
  assert.ok(M.movzu("AZAL təyyarəsi faciəsi Azərbaycanın milli maraqlarını və vətəndaşlarının hüquqlarını müdafiə əzmini nümayiş etdirdi", "Müğənnilər Vəfa Şərifova və Zenfira İbrahimovanın AZAL təyyarə qəzasının ildönümündə paylaşdığı görüntülər etirazla qarşılanıb.") < 0.4, "başqa xəbərin mətni götürülmür");
  const uzun = Array(12).fill("Bina üç mərtəbədən ibarətdir və burada idman zalı da var.").join(" ");
  assert.ok(M.sonuKes(uzun).split(" ").length <= M.SOZ.max && /\.$/.test(M.sonuKes(uzun)), "uzun mətn cümlə sonunda dayanır");
});

test("metn: a child who died, was hurt or is a suspect is never named; other children's news and adults are untouched", () => {
  const pis = ["Rusiyada yaşayan 14 yaşlı yeniyetmə Ə.Soyadov qəfil vəfat edib.", "Yeniyetmə Əli Soyadov avtomobilin altında qalıb.", "13 yaşlı Nigar Soyadova kanalda boğulub.", "14 yaşlı şagird Ə. Soyadov bıçaqlanıb.", "Xaricdə 12 yaşlı Con Smit məktəbdə güllələnib."];
  const yaxsi = ["Rusiyada yaşayan 14 yaşlı yeniyetmə qəfil vəfat edib. O, atası ilə yaşayırmış.", "Məktəbli Əli Soyadov olimpiadada qalib olub.", "Bakıda oğurluqda şübhəli N.Soyadov saxlanılıb.", "2-ci sinif şagirdi zəhərlənib. Bakı Şəhər Prokurorluğu araşdırma aparır."];
  for (const t of pis) { const w = M.azyasliAd(t); assert.match(w, /15\.1\.5/, t); assert.doesNotMatch(w, /Soyad|Smit/, "ad jurnala düşmür"); }
  for (const t of yaxsi) assert.equal(M.azyasliAd(t), "", t);
  assert.match(M.azyasliAd("Ailə Əli Soyadovun Rusiyada yaşadığını deyir.", "Azərbaycanlı yeniyetmə qəfil vəfat edib"), /15\.1\.5/, "başlıqdan da baxılır");
  // Əvvəl yazılmış belə mətn silinir və adsız yazılmaq üçün növbəyə qayıdır.
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "metn-az-")), s = Math.floor(now / 1000), durum = { id: {} };
  try {
    M.yazFayl(dir, "ab00000000000001", { t: s, b: "Yeniyetmə vəfat edib", m: pis[0], s: "Report", u: "https://report.az/1", c: "cemiyyet", n: 1, sn: 20 });
    assert.equal(M.temizle(dir, now, () => false, durum), 1);
    assert.equal(durum.id.ab00000000000001.y, 3);
    assert.deepEqual(M.novbe([{ ...xeber(1), id: "ab00000000000001" }], durum, now, () => false).map(a => a.id), ["ab00000000000001"]);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test("metn: the second reader and the owner's rule can both stop a text; no answer means no text", async () => {
  const log = () => {}, list = [is(), is(), is()];
  const cavab = { metnler: [{ n: 1, metn: YAXSI }, { n: 2, metn: "" }, { n: 3, metn: YAXSI }] };
  const run = (hokm, sahib = m => m.map(() => false)) => { let n = 0; return M.deste(list, { qayda: ok, sahib, log, env: {}, sor: async () => (n++ ? hokm : JSON.stringify(cavab)) }); };
  let r = await run(JSON.stringify({ cavab: [{ n: 1, dogru: true }, { n: 2, dogru: false, sebeb: "tarix səhvdir" }] }));
  assert.equal(r[0].metn, YAXSI);
  assert.ok(!r[1].metn && r[1].son, "mənbədə əlavə məlumat yoxdursa uzadılmır");
  assert.match(r[2].yox, /tarix səhvdir/);
  r = await run(null);
  assert.ok(r.every(x => !x.metn), "yoxlama cavab vermədisə mətn getmir");
  r = await run("{}", m => m.map(() => true));
  assert.ok(r.every(x => !x.metn) && /Prezident/.test(r[0].yox));
  assert.equal(await M.deste(list, { qayda: ok, sahib: () => [], sor: async () => null, env: {} }), null);
});

test("metn: texts live in a history-free branch, old and later-forbidden ones are deleted", () => {
  const t = fs.mkdtempSync(path.join(os.tmpdir(), "metn-")), uzaq = path.join(t, "uzaq.git"), dir = path.join(t, "is");
  const git = (...a) => execFileSync("git", a, { encoding: "utf8" }).trim();
  try {
    git("init", "-q", "--bare", uzaq); git("init", "-q", dir); git("-C", dir, "remote", "add", "origin", uzaq);
    const s = Math.floor(now / 1000), setir = (o = {}) => ({ t: s, b: "Başlıq", m: YAXSI, s: "Report", u: "https://report.az/1", c: "tehsil", n: 1, sn: M.saniye(YAXSI), ...o });
    M.yazFayl(dir, "ab00000000000001", setir()); M.yazFayl(dir, "ab00000000000002", setir({ t: s - (M.SAXLA_GUN + 1) * 86400 })); M.yazFayl(dir, "cd00000000000003", setir({ s: "Bağlı" }));
    assert.equal(M.gonder(dir), true); assert.equal(M.gonder(dir), false, "dəyişiklik yoxdursa yazılmır");
    assert.equal(M.temizle(dir, now, a => a.source === "Bağlı"), 2);
    assert.equal(M.gonder(dir), true);
    assert.equal(git("-C", uzaq, "rev-list", "--count", "metn"), "1");
    assert.equal(git("-C", uzaq, "ls-tree", "--name-only", "metn"), "ab.json");
    assert.deepEqual(Object.keys(JSON.parse(git("-C", uzaq, "show", "metn:ab.json"))), ["ab00000000000001"]);
  } finally { fs.rmSync(t, { recursive: true, force: true }); }
  assert.ok(M.saniye(YAXSI) >= 18 && M.saniye(YAXSI) <= 40, "aparıcının oxunuşu");
  // Gündəlik pay gün boyu bölünür: axşamın xəbəri mətnsiz qalmasın.
  assert.ok(M.payi(Date.parse("2026-12-25T08:00:00Z")) < 60 && M.payi(Date.parse("2026-12-25T20:00:00Z")) < M.GUNLUK && M.payi(Date.parse("2026-12-26T07:59:00Z")) === M.GUNLUK);
});

test("metn: the page shows the text under the picture, escaped and policy-checked; without it the source's own summary or nothing", async () => {
  const evvel = [globalThis.document, globalThis.fetch];
  const varsa = { textarea: () => ({ set innerHTML(v) { this.value = v.replace(/&quot;/g, '"').replace(/&amp;/g, "&"); } }) };
  globalThis.document = { createElement: t => varsa[t](), querySelector: () => ({}) };
  try {
    const m = await import(pathToFileURL(path.join(root, "assets/metn.js")).href);
    const a = xeber(1, { summary: "" }), d = { m: `${YAXSI} <b>`, s: "Report", n: 3 };
    const h = m.html(a, d);
    assert.ok(h.includes("Xəbərin məzmunu") && h.includes("&lt;b&gt;") && h.includes("Report və daha 2 mənbə"));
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

test("metn: the job's own file list is enough for the language gate (2026-12-25: a missing dictionary silently refused every text)", () => {
  const list = read(".github/workflows/metn.yml").match(/sparse-checkout: \|\n([\s\S]*?)\n\s*sparse-checkout-cone-mode/)[1].split("\n").map(s => s.trim()).filter(Boolean);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "metn-sp-"));
  try {
    for (const rel of list) if (!rel.includes("*") && fs.existsSync(path.join(root, rel))) { fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true }); fs.cpSync(path.join(root, rel), path.join(dir, rel), { recursive: true }); }
    const X = require(path.join(dir, ".github/scripts/metn.cjs"));
    assert.equal(X.sebebi(xeber(1), X.NUMUNE.metn, X.NUMUNE.menbe, ok), "");
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test("metn: the job is separate from the news flow, never uses the video's main keys and does not write to main or to the pages Google indexes", () => {
  const y = read(".github/workflows/metn.yml"), s = read(".github/scripts/metn.cjs");
  assert.ok(/GEMINI_API_KEY: \$\{\{ secrets\.GEMINI_API_KEY_3 \}\}/.test(y) && !/secrets\.GEMINI_API_KEY(?:_2)? \}\}/.test(y));
  assert.ok(M.GUNLUK <= 400 && /durum\.say >= GUNLUK/.test(s));
  assert.ok(/refs\/heads\/\$\{BUDAQ\}/.test(s) && !/refs\/heads\/main/.test(s) && /const BUDAQ = "metn"/.test(s));
  assert.ok(!/metn\.cjs|metn_menbe/.test(read(".github/scripts/pipeline.sh")) && !/heads\/metn|metn\.cjs/.test(read("updater.py")));
  assert.ok(/code" != 2/.test(y), "budaq oxunmayanda boş nüsxə ilə üstündən yazılmır");
});
