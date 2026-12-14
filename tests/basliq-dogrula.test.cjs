// Başlığın dəqiqliyi qapısı (video-dogrula.cjs) — sahib, 2026-12-09: «Təqib videosuna qonşuların təhlükəli anları başlığı, vilyarealın
// qolu olan videoya rekord qol başlığı». İki real hal, kvota, sahibin hərfi başlığı, bağ (nömrə + klip + imza), hadisə qrupu.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const D = require("../.github/scripts/video-dogrula.cjs");
const SV = require("../.github/scripts/sosial-video.cjs");

const TELEQRAF = "UEFA Çempionlar Liqasının cari mövsümü məhsuldarlıq baxımından turnirin tarixinə düşüb. İndiyədək keçirilən 99 oyunda 373 qol vurulub. Bu isə hər qarşılaşmaya orta hesabla 3,77 qol deməkdir. Ötən gün baş tutan 9 görüşdə isə 35 qol vurulub.";
const vilyarreal = (o = {}) => ({ id: "1bcb67bc7bd39f33", tur: "xeber", title: "Çempionlar Liqasında tarixi qol göstəricisi qeydə alındı", qisa: "Çempionlar Liqasında rekord qol", text: TELEQRAF,
  menbeBasliq: "Çempionlar Liqasında tarixi qol göstəricisi qeydə alındı", menbeMetn: TELEQRAF, sourceUrl: "https://teleqraf.az/news/futbol/579221.html",
  menbeVideo: { file: "yoxdur.mp4", url: "https://cdn.bizim.media/60326.mp4", sehife: "https://bizim.media/az/idman/651990/vilyarreal-2-0-ondedir-video/", kredit: "Bizim.Media", basliq: "Vilyarreal 2:0 öndədir - Video" }, ...o });
const teqib = (o = {}) => ({ id: "f30deba8fec8e0a4", tur: "x", sahib: "2129984296559460591", title: "Sosial şəbəkələrdə real həyatda baş verən təqib və təhlükəli anların görüntüləri yayılıb", qisa: "Qonşuların təhlükəli anları",
  text: "Videoda iki qonşunun avtomobili itələməyə çalışdığı və qəza təhlükəsi yarandığı görünür.", menbeMetn: "ainda não vi nenhuma gameplay de gta 6 tão insana quanto essa perseguição na vida real aqui",
  tercume: { dil: "pt", seqmentler: [{ b: 0, s: 8, az: "Piyada az qala avtobusa və maşına dəyəcək, polis gəlir, iki qonşudur!" }] },
  menbeVideo: { file: "yoxdur.mp4", url: "https://video.twimg.com/a.mp4", sehife: "https://x.com/oocbrazill/status/2129984296559460591", kredit: "@oocbrazill (X)" }, ...o });
const dir = () => fs.mkdtempSync(path.join(os.tmpdir(), "dogrula-"));
const sor = (...cavablar) => { let i = 0; const f = async () => cavablar[Math.min(i++, cavablar.length - 1)]; f.say = () => i; return f; };
const kecdi = { j: { movzu_uygun: true, kecdi: true, iddialar: [{ iddia: "kadrda polis təqibi", harada: "basliq", destek: "kadr" }] } };
const yox = { yox: "Gemini cavab vermir" };
const teqibQeydi = { j: { movzu_uygun: false, kecdi: false, sebeb: "kadrda təqib və qəza var, qonşular yoxdur", iddialar: [{ iddia: "qonşuların təhlükəli anları", harada: "qisa", destek: "yox" }],
  kadrda: "Polis təqibi zamanı avtomobillər avtobusa və digər maşınlara çırpılır", faktlar: ["Polis təqibi zamanı avtomobillər toqquşur"],
  basliq: "Polis təqibi zamanı avtomobillər avtobusa çırpılıb", qisa: "Təqib zamanı toqquşma", metn: "Polis təqibi zamanı avtomobillər avtobusa və digər maşınlara çırpılıb. Kadrlarda toqquşma görünür." } };

test("Villarreal case: «rekord qol» / «tarixi» are not in the evidence — the deterministic check flags the short title with no Gemini call", () => {
  const x = vilyarreal(), d = D.delil(x), r = D.yerliYoxla({ title: "x", qisa: x.qisa, text: "" }, d);
  assert.ok(r.some(z => z.sahe === "qisa" && /rekord/.test(z.sebeb)), JSON.stringify(r));
  assert.ok(D.yerliYoxla({ title: "Çempionlar Liqasında ən güclü qol", qisa: "", text: "" }, d).some(z => /ən güclü/.test(z.sebeb)));
  assert.deepEqual(D.yerliYoxla({ title: "Çempionlar Liqasında 373 qol vurulub", qisa: "", text: "" }, d), [], "mənbədəki rəqəm keçir");
  assert.ok(D.yerliYoxla({ title: "Çempionlar Liqasında 400 qol vurulub", qisa: "", text: "" }, d).some(z => /400/.test(z.sebeb)), "uydurma rəqəm");
  assert.ok(D.yerliYoxla({ title: "Şok: Roma Real Madridi məğlub etdi", qisa: "", text: "" }, d).some(z => /şok/.test(z.sebeb)));
});

test("Villarreal case: the clip comes from another article and the subject does not match — a non-owner item is kept back, not rewritten", async () => {
  const s = sor({ j: { movzu_uygun: false, kecdi: false, sebeb: "kadrda bir komandanın qolu var, başlıq turnir statistikasıdır", iddialar: [] } });
  const r = await D.yoxla(vilyarreal(), { dir: dir(), env: { VIDEO_YAZI: "0" }, deps: { sor: s }, log: () => {} });
  assert.match(r.saxla || "", /başqa xəbərdəndir/);
  assert.equal(s.say(), 1);
});

test("chase case: «qonşular» is unsupported → rewritten from the evidence; the retry is NOT cached (every call goes to the verifier)", async () => {
  const s = sor(teqibQeydi, kecdi), jurnal = [];
  const r = await D.yoxla(teqib(), { dir: dir(), env: { VIDEO_YAZI: "0" }, deps: { sor: s }, log: l => jurnal.push(l) });
  assert.equal(r.ok, true);
  assert.match(r.yol, /yenidən yazıldı/);
  assert.equal(r.o.title, "Polis təqibi zamanı avtomobillər avtobusa çırpılıb");
  assert.ok(!/qonşu/i.test(`${r.o.title} ${r.o.qisa} ${r.o.text}`));
  assert.equal(s.say(), 2);
  assert.ok(jurnal.some(l => /keçmədi \(1\)/.test(l)));
});

test("owner item is never rejected on this ground: if every rewrite fails the literal title (built from the frames) goes out; a non-owner item is held", async () => {
  const hep = sor(teqibQeydi);
  const sahib = await D.yoxla(teqib(), { dir: dir(), env: { VIDEO_YAZI: "0" }, deps: { sor: hep }, log: () => {} });
  assert.equal(sahib.ok, true);
  assert.match(sahib.yol, /hərfi/);
  assert.equal(sahib.o.title, "Polis təqibi zamanı avtomobillər avtobusa və digər maşınlara çırpılır");
  assert.deepEqual(D.yerliYoxla(sahib.o, sahib.d), []);
  const basqa = await D.yoxla(teqib({ sahib: undefined, tur: "dunya" }), { dir: dir(), env: { VIDEO_YAZI: "0" }, deps: { sor: sor(teqibQeydi) }, log: () => {} });
  assert.match(basqa.saxla || "", /təsdiqlənmədi/);
});

test("quota: the verifier cannot run → owner and normal items wait (not rejected); urgent posts only if the deterministic check is clean", async () => {
  const o = { dir: dir(), env: { VIDEO_YAZI: "0" }, log: () => {}, deps: { sor: sor(yox) } };
  assert.ok((await D.yoxla(teqib(), o)).gozle, "sahib gözləyir");
  assert.ok((await D.yoxla(teqib({ sahib: undefined, tur: "dunya" }), o)).gozle, "adi gözləyir");
  const t = await D.yoxla(teqib({ sahib: undefined, tur: "dunya", tecili: "qəza" , qisa: "Təqib zamanı toqquşma" }), o);
  assert.equal(t.ok, true); assert.match(t.yol, /təcili/);
  const pis = await D.yoxla(vilyarreal({ tecili: "x" }), o);
  assert.ok(pis.gozle, "təcili, amma «rekord» sübutda yoxdur — gözləyir");
});

test("templated lanes (hava, kino) are not blocked", async () => {
  for (const tur of ["hava", "kino"]) {
    const r = await D.yoxla({ id: "a".repeat(16), tur, title: "Bakıda sabah ən yüksək hərarət 20 dərəcə olacaq" }, { dir: dir(), deps: { sor: sor(yox) } });
    assert.equal(r.ok, true); assert.match(r.yol, /keçilir/);
  }
  const src = fs.readFileSync(path.join(__dirname, "..", ".github", "scripts", "sosial-video.cjs"), "utf8");
  assert.match(src, /!\["hava", "kino"\]\.includes\(x\.tur\)/);
});

// --- bağ ---
function yazilmis(x, d) {
  const xf = path.join(d, "xeber.json"); fs.writeFileSync(xf, JSON.stringify(x));
  const r = { ok: true, yol: "keçdi", o: { title: x.title, qisa: x.qisa, text: x.text }, d: D.delil(x) };
  return D.yaz(xf, x, r, d);
}
test("binding: verdict is tied to the item id, the clip and the text; any later change is caught", () => {
  const d = dir(), x = yazilmis(teqib({ qisa: "Təqib zamanı toqquşma" }), d);
  assert.equal(D.bagYoxla(x, d), "");
  assert.match(D.bagYoxla({ ...x, id: "b".repeat(16) }, d), /başqa elementindir/);
  assert.match(D.bagYoxla({ ...x, dogrula: undefined }, d), /yoxlanmayıb/);
  assert.match(D.bagYoxla({ ...x, title: "Bakıda yanğın baş verib" }, d), /mənaca dəyişib/);
  assert.match(D.bagYoxla({ ...x, text: `${x.text} 12 nəfər xəsarət alıb.` }, d), /yeni rəqəm|mənaca/);
  assert.match(D.bagYoxla({ ...x, qisa: "Təqib zamanı şok toqquşma" }, d), /şişirtmə|mənaca/);
  assert.match(D.bagYoxla({ ...x, menbeVideo: { ...x.menbeVideo, url: "https://başqa.mp4" } }, d), /klip yoxlanandan sonra dəyişib/);
  assert.match(D.bagYoxla({ ...x, dogrula: { ...x.dogrula, imza: "0".repeat(64) } }, d), /imza/);
  // klip faylı dəyişərsə (media izi)
  const d2 = dir(), y = teqib({ menbeVideo: { file: "k.mp4", url: "u", sehife: "s", kredit: "k" } });
  fs.writeFileSync(path.join(d2, "k.mp4"), "birinci"); const z = yazilmis(y, d2); assert.equal(D.bagYoxla(z, d2), "");
  fs.writeFileSync(path.join(d2, "k.mp4"), "ikinci"); assert.match(D.bagYoxla(z, d2), /media izi/);
});
test("binding: a grammar-only fix (suffix) passes, a meaning change does not", () => {
  const d = dir(), x = yazilmis(teqib({ qisa: "Təqib zamanı toqquşma", text: "Polis təqibi zamanı avtomobillər avtobusa çırpılıb. Kadrlarda toqquşma görünür." }), d);
  assert.equal(D.bagYoxla({ ...x, text: "Polis təqibi zamanı avtomobillər avtobusa çırpılıb. Kadrlarda toqquşma görünür!" }, d), "");
});

test("paylas: blocks without a verdict / with another item's verdict; passes with a valid one; hava and kino are not blocked", async () => {
  const mk = (x, meta = {}) => { const d = dir(); fs.writeFileSync(path.join(d, "xeber.json"), JSON.stringify(x)); fs.writeFileSync(path.join(d, "video.mp4"), Buffer.alloc(100)); fs.writeFileSync(path.join(d, "video.json"), JSON.stringify(meta)); return d; };
  const env = { VIDEO_DOGRULA: "1", VIDEO_PAYLAS: "0" };
  const st = () => ({ ...SV.readState("/yoxdur", Date.now()) });
  const a = await SV.paylas({ dir: mk(teqib(), { menbeVideo: true, klip: 1 }), env, now: Date.now(), state: st(), fetch: async () => { throw new Error("şəbəkə"); }, log: () => {} });
  assert.match(a.blok || "", /başlıq: .*yoxlanmayıb/);
  const d = dir(), x = yazilmis(teqib({ qisa: "Təqib zamanı toqquşma" }), d); fs.writeFileSync(path.join(d, "video.mp4"), "v"); fs.writeFileSync(path.join(d, "video.json"), JSON.stringify({ id: "b".repeat(16), menbeVideo: true, klip: 1 }));
  const b = await SV.paylas({ dir: d, env, now: Date.now(), state: st(), fetch: async () => { throw new Error("şəbəkə"); }, log: () => {} });
  assert.match(b.blok || "", /başqa elementindir/);
  for (const tur of ["hava", "kino"]) {
    const r = await SV.paylas({ dir: mk({ id: "c".repeat(16), tur, title: "Şablon" }), env: { ...env, KINO_VIDEO: "0" }, now: Date.now(), state: st(), fetch: async () => { throw new Error("şəbəkə"); }, log: () => {} });
    assert.ok(!/^başlıq/.test(r.blok || ""), tur);
  }
});

test("yenidən yazılmış 110 simvolluq mətn uzun klipi montaja göndərmir, əvəz seçilir",async()=>{
  const d=dir(), env={VIDEO_DOGRULA:"1",VIDEO_XEBER_CANLI:"1",VIDEO_AI:"0"}, state={skip:{},v:{},q:{},topics:[]};
  let n=0;
  const text="Ağac gövdəsində bıçaqla kəsiklər açılaraq calaq vurulur. Proses zamanı müvafiq materiallardan istifadə edilir.";
  const secFn=async()=>{
    n++;
    const x={id:"calaq-"+n,tur:"x",kind:"x",movzu:"texnika",title:"Ağac gövdəsində calaq vurulur",text:text.repeat(2),menbeVideo:{file:"test.mp4"},klipDur:n===1?106:15};
    fs.writeFileSync(path.join(d,"xeber.json"),JSON.stringify(x));return x;
  };
  const x=await SV.dogrulaSec({dir:d,state,env,now:Date.now()},{log:()=>{}},{secFn,yoxlaFn:async j=>({ok:true,yol:"sınaq",o:{text,title:j.title}})});
  assert.equal(n,2);
  assert.equal(x.id,"calaq-2");
  assert.ok(state.skip["calaq-1"]);
});

test("dogrulaSec: an owner item whose check cannot run is not rejected and not retried-as-failed; a held non-owner item goes to state.skip", async () => {
  const d = dir(), xf = path.join(d, "xeber.json"), jurnal = [];
  const secFn = async () => { fs.writeFileSync(xf, JSON.stringify(teqib())); return teqib(); };
  const state = { skip: {}, v: {}, q: {}, topics: [] };
  const r = await SV.dogrulaSec({ dir: d, state, now: Date.now(), env: { VIDEO_DOGRULA: "1", VIDEO_PAYLAS: "0" } }, { log: l => jurnal.push(l) }, { secFn, yoxlaFn: async () => ({ gozle: "kvota" }) });
  assert.equal(r, null); assert.ok(!fs.existsSync(xf)); assert.equal(state.skip["f30deba8fec8e0a4"], undefined);
  const s2 = { skip: {}, v: {}, q: {}, topics: [] };
  const secFn2 = async () => { fs.writeFileSync(xf, JSON.stringify(vilyarreal())); return vilyarreal(); };
  await SV.dogrulaSec({ dir: d, state: s2, now: Date.now(), env: { VIDEO_DOGRULA: "1", VIDEO_PAYLAS: "0" } }, { log: () => {} }, { secFn: secFn2, yoxlaFn: async () => ({ saxla: "uyğunsuz" }) });
  assert.ok(s2.skip["1bcb67bc7bd39f33"]);
});

test("cache keys include the item id", () => {
  const src = fs.readFileSync(path.join(__dirname, "..", ".github", "scripts", "video-ssenari.cjs"), "utf8");
  assert.match(src, /info\?\.kesId \? `\$\{info\.kesId\}/);
  for (const f of ["video-menbe", "video-kanal", "video-hesab", "video-dunya"]) assert.match(fs.readFileSync(path.join(__dirname, "..", ".github", "scripts", `${f}.cjs`), "utf8"), /kesId/, f);
});

test("the two deleted items are in video-silinib.json", () => {
  const j = JSON.parse(fs.readFileSync(path.join(__dirname, "..", ".github", "video-silinib.json"), "utf8")).items;
  for (const id of ["f30deba8fec8e0a4", "1bcb67bc7bd39f33"]) assert.ok(j.some(i => i.id === id), id);
});

// --- hadisə qrupu ---
test("event clustering: unrelated football stories sharing only «Çempionlar Liqası»/category are NOT one event; same-event stories still are", () => {
  const now = Date.parse("2026-12-09T07:00:00Z"), id = n => n.toString(16).padStart(16, "0");
  const A = (n, title, summary, src) => ({ id: id(n), lang: "az", category: "idman", title, summary, source: src, sourceUrl: `https://${src}.az/${n}`, publishedAt: new Date(now - 20 * 60e3).toISOString(), alts: [] });
  const arts = [
    A(1, "Çempionlar Liqasında tarixi qol göstəricisi qeydə alındı", "UEFA Çempionlar Liqasında cari mövsümdə 373 qol vurulub, məhsuldarlıq rekord həddədir", "teleqraf"),
    A(2, "Vilyarreal Çempionlar Liqasında Kopenhaqeni 2:0 məğlub edir", "Vilyarreal komandası Çempionlar Liqasında oyunda önə keçib", "bizim"),
    A(3, "Real Madrid Çempionlar Liqasında Mançester Sitiyə uduzdu", "Real Madrid Çempionlar Liqası oyununda məğlub oldu", "axar"),
    A(4, "Barselona Çempionlar Liqasında Dortmundu məğlub etdi", "Barselona Çempionlar Liqasında Dortmund üzərində qələbə qazandı", "qafqaz"),
    A(5, "Vilyarreal Kopenhaqeni 2:0 önə keçib — video", "Vilyarreal Çempionlar Liqasında Kopenhaqenə qarşı 2:0 öndədir", "oxu"),
  ];
  const opt = { maxAgeH: 24, minSources: 1, lang: "az" };
  const q = SV.hadiseler(arts, now, opt), of = n => q.find(g => g.uzv.some(u => u.a.id === id(n)));
  assert.ok(!of(1).uzv.some(u => [2, 3, 4, 5].includes(parseInt(u.a.id, 16))), "statistika xəbəri başqalarına qarışmır");
  assert.ok(!of(3).uzv.some(u => [2, 4].includes(parseInt(u.a.id, 16))));
  assert.ok(of(2).uzv.some(u => parseInt(u.a.id, 16) === 5), "eyni matçın iki xəbəri birləşir");
});
