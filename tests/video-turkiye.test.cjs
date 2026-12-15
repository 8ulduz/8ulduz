// Türkiyə payı (sahib, 2026-12-01: «Türkiyə haqqında gündə 1 maks. 2 video bəsdir»; .github/scripts/video-turkiye.cjs, sosial-video.cjs
// turkiyeRedd). Ölçü (25.11–01.12, Instagram-a gedən 188 video): gündə 1, 3, 5, 5, 6, 9, 4 Türkiyə videosu.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs"), path = require("path");
const VT = require("../.github/scripts/video-turkiye.cjs");
const SV = require("../.github/scripts/sosial-video.cjs");

const root = path.join(__dirname, "..");
const read = f => fs.readFileSync(path.join(root, f), "utf8");
const tr = (x, o) => VT.turkiyeHaqqinda(x, o).tr;
test("Elmi videoda danışığın dili ölkəni müəyyən etmir, yer və mənbə sübutu qüvvədədir", () => {
  const x = { title: "Canlı hüceyrə necə bölünür", tur: "x", yazi_dil: "tr", movzu: "maraqli" };
  assert.equal(tr(x), false);
  assert.equal(tr({ ...x, movzu: "elm" }), false);
  assert.equal(tr({ ...x, movzu: "xeber" }), true);
  assert.equal(tr({ ...x, title: "İstanbulda yeni elmi sərgi açıldı" }), true);
  assert.equal(tr({ ...x, sourceUrl: "https://x.com/bpthaber/status/12345" }), true);
  const VD = require("../.github/scripts/video-dunya.cjs");
  const now = Date.parse("2026-12-12T13:00:00Z"), it = { id: "12345678", m: "maraqli", bot: 1 };
  const state = { sq: { [it.id]: { t: now / 1000, tr: "2026-12-12" } } };
  assert.equal(VD.sahibNovbe(state, now, { items: [it] }).item, it);
  VD.sahibRedd(state, it.id, "Türkiyə mənbəsi", now, { tr: true });
  assert.equal(VD.sahibNovbe(state, now, { items: [it] }).item, null);
  assert.equal(VD.sahibNovbe(state, Date.parse("2026-12-12T19:59:59Z"), { items: [it] }).item, null);
  assert.equal(VD.sahibNovbe(state, Date.parse("2026-12-12T20:00:00Z"), { items: [it] }).item, it);
});

test("Türkiyə haqqında: place, official and club names in the text; Turkish outlets and accounts when no other country is named; Turkish speech only on foreign paths", () => {
  // Real başlıqlar (25.11–01.12).
  for (const t of ["İstanbulda tramvay ilə avtobus toqquşdu və nəticədə on beş nəfər yaralandı", "Bursada binaya girən şəxs qadın çəkmələrini oğurlayaraq qaçdı",
    "Afyonkarahisarda evdə baş verən yanğın faciə ilə nəticələndi", "Sanliurfada borc yalniz davasi pala qovgasi ile bitdi", "Türkiyədə naməlum pilotsuz uçuş aparatının partlaması evlərə ziyan vurdu",
    "Batumidə gərgin gecə: \"Beşiktaş\" qalmaqallı qarşılaşmadan qalib ayrıldı - Video", "Pendikdə iş yerində baş verən silahlı hücumun təhlükəsizlik kamerası görüntüsü yayılıb", "Istanbulun Bagcilar rayonunda avtomobil kaldirimda yurutuk yayalara cirpildi"]) {
    assert.equal(tr({ title: t, tur: "dunya" }), true, t);
  }
  assert.equal(tr({ title: "Alkollü sürücü idarəetməni itirərək polis maşınına çırpıldı", tur: "dunya", sourceUrl: "https://www.tgrthaber.com/gundem/x-123" }), true, "Türkiyə saytı");
  assert.equal(tr({ title: "22 yaşlı məşqçi ilk oyununa çıxıb", tur: "x", sourceUrl: "https://x.com/bpthaber/status/1995000000000000001" }), true, "türk X hesabı");
  assert.equal(tr({ title: "Ukraynada dron hücumu nəticəsində yaşayış binası dağılıb", tur: "dunya", sourceUrl: "https://www.trthaber.com/haber/dunya/x.html" }), false, "TRT-nin Ukrayna xəbəri");
  assert.equal(tr({ title: "Leykers son saniyədə qalib gəlib", tur: "x", sourceUrl: "https://x.com/NBA/status/1" }), false);
  // Danışıq: xarici yolda türkcə — bəli; yerli kanal və xəbərdə yox (Whisper azərbaycancanı «tr» tanıyır — 7 gündə 7 yalançı tutma).
  assert.equal(tr({ title: "Çay daşdı, yol bağlandı", tur: "dunya" }, { dil: "tr" }), true);
  assert.equal(tr({ title: "Metronun yeni piyada keçidi açılır", tur: "kanal" }, { dil: "tr" }), false);
  assert.equal(tr({ title: "Şamaxı öz meydanında qələbə qazandı", tur: "xeber", yazi_dil: "tr" }), false);
});

test("Türkiyə haqqında: Azerbaijan–Turkey news is Azerbaijani news; ambiguous words (Ordu, Aydın, Batman, Van, Ağrı) are not Turkish places", () => {
  for (const t of ["Azərbaycan nümayəndə heyəti Ankarada türk həmkarları ilə görüşüb", "Türkiyəli müğənni Soner Sarıkabadayı Bakıda media qarşısına çıxıb",
    "Azərbaycan və Türkiyə ordularının birgə təlimi başlayıb", "Naxçıvandan İstanbula yeni reys açılıb"]) assert.equal(tr({ title: t, tur: "xeber" }), false, t);
  assert.equal(VT.turkiyeHaqqinda({ title: "Azərbaycan nümayəndə heyəti Ankarada", tur: "xeber" }).sebeb, "Azərbaycan xəbəri (ikitərəfli də)");
  for (const t of ["Ordu hissəsində təlim keçirilib", "Aydın Məmmədov yeni filmini təqdim edib", "Batman filminin yeni treyleri yayımlanıb", "Diş ağrısı ilə müraciət edən uşaq"]) {
    assert.equal(tr({ title: t, tur: "dunya" }), false, t);
  }
  // Siyahı faylı oxunur, hər qayda düzgün ifadədir.
  const d = VT.data();
  assert.ok(d.menbe.has("trthaber.com") && d.hesab.has("bpthaber"));
});

test("Türkiyə payı: one a Baku day, the second only for a hot or very strong story; posted and pending picks count; yesterday does not; manual picks pass", () => {
  const now = Date.parse("2026-12-01T10:00:00Z"), s = now / 1000, gb = Date.parse("2026-11-30T20:00:00Z") / 1000;   // Bakı günü 00:00
  const x = { id: "a", tur: "dunya", title: "İstanbulda yanğın baş verib" };
  // Sıra (turkiyeSira; sahib, 2026-12-03) bu testdə keçir: hər Türkiyə videosundan sonra Azərbaycan videosu (az) gedib — burada yalnız pay yoxlanır.
  const az = t => ({ [t]: { n: ["instagram"], tur: "xeber" } });
  assert.equal(SV.turkiyeRedd(x, { pn: az(s - 900) }, now, {}).redd, "");
  const bir = { pn: { [s - 600]: { n: ["instagram"], tr: 1 }, ...az(s - 300), [gb - 60]: { n: ["instagram"], tr: 1 } } };   // dünənki sayılmır
  assert.equal(SV.turkiyeSay(bir, now), 1);
  const dolu = SV.turkiyeRedd(x, bir, now, {});
  assert.equal(dolu.qeyd, dolu.redd, "Yalnız qeydə düşməməli, Gemini-dən əvvəl də saxlanmalıdır");
  assert.ok(!dolu.sira, "Gündəlik hədd müvəqqəti sıra gözləməsi deyil");
  assert.match(SV.turkiyeRedd(x, bir, now, {}).redd, /^Türkiyə payı: bu gün 1 Türkiyə videosu \(hədd 1; ikincisi yalnız qaynar və ya çox güclü hadisə; mətndə «istanbul»\)$/);
  assert.equal(SV.turkiyeRedd({ ...x, qaynar: { say: 6 } }, bir, now, {}).redd, "", "qaynar hadisə — ikinci yer");
  assert.equal(SV.turkiyeRedd({ ...x, tur: "xeber", menbeSay: 9 }, bir, now, {}).redd, "", "çox güclü: 8+ mənbə");
  assert.equal(SV.turkiyeRedd({ ...x, tur: "x", baxis: 2e6 }, bir, now, {}).redd, "", "çox güclü: 1 000 000 baxış");
  // Seçilib nəticəsi gözlənən (sn) da sayılır; nəticəsi gələn iki dəfə sayılmır.
  const iki = { pn: { ...bir.pn, [s - 30]: { n: ["instagram"], tr: 1, sc: s - 200 }, ...az(s - 10) }, sn: { [s - 200]: { tr: 1 }, [s - 100]: { tr: 1 } } };
  assert.equal(SV.turkiyeSay(iki, now), 3);
  assert.match(SV.turkiyeRedd({ ...x, qaynar: { say: 6 } }, iki, now, {}).redd, /hədd 2;/);
  // Paylaşılmayan (n: []) sayılmır; əl ilə seçim keçir; dəyişənlər; söndürmə; hava videosu deyil.
  assert.equal(SV.turkiyeSay({ pn: { [s - 60]: { n: [], tr: 1 } } }, now), 0);
  assert.equal(SV.turkiyeRedd(x, bir, now, { VIDEO_XEBER: "abc" }).redd, "");
  assert.equal(SV.turkiyeRedd(x, bir, now, { VIDEO_TUR: "dunya" }).redd, "");
  assert.equal(SV.turkiyeRedd(x, bir, now, { VIDEO_TURKIYE_ADI: "2" }).redd, "");
  assert.match(SV.turkiyeRedd({ ...x, qaynar: {} }, bir, now, { VIDEO_TURKIYE_GUNDE: "1" }).redd, /hədd 1$|hədd 1;/);
  assert.equal(SV.turkiyeRedd(x, bir, now, { VIDEO_TURKIYE: "0" }).tr, false);
  assert.equal(SV.turkiyeRedd({ ...x, title: "Bakıda yanğın" }, bir, now, {}).tr, false);
});

test("Türkiyə payı: every path goes through ortukluSec — the check runs before the clip checks, a refused pick is rolled back and the next candidate is tried; the flag reaches the journal", () => {
  const sv = read(".github/scripts/sosial-video.cjs"), o = sv.slice(sv.indexOf("async function ortukluSec("), sv.indexOf("// Əl ilə seçilən kanal paylaşımı"));
  assert.ok(o.indexOf("turkiyeRedd(x, args.state, args.now, env)") > 0 && o.indexOf("turkiyeRedd(") < o.indexOf("olcuFn(file)"));
  assert.match(o, /let redd = trk\?\.redd \|\|/);
  assert.match(o, /secimiQaytar\(args\.state, snap, x\);\s*args\.state\.skip\[x\.id\] = Math\.floor\(args\.now \/ 1000\)/, "geri qaytarma və ötürmə");
  assert.match(sv, /for \(const key of \["skip", [^\]]+\]\) \{\s*if .*keep\[key\] = \{ \.\.\.snap\[key\], \.\.\.state\[key\] \}/, "əvvəlki ötürmələr qalır");
  assert.match(o, /turkiye: trk\.sebeb/);
  assert.match(sv, /\.\.\.\(j\.turkiye \? \{ tr: 1 \} : \{\}\)/, "sn.tr");
  assert.match(sv, /\.\.\.\(x\.turkiye \? \{ tr: 1 \} : \{\}\) \};/, "pn.tr");
  // Sec-in bütün çağırışları ortukluSec-dəndir (main).
  const main = sv.slice(sv.indexOf('if (cmd === "sec") {'), sv.indexOf('if (cmd === "real") {'));
  assert.ok(main.includes("x = tq.ok ? await ortukluSec(args") && !/await sec\(/.test(main));
  const wf = read(".github/workflows/sosial-video.yml");
  for (const p of [".github/scripts/video-turkiye.cjs", ".github/video-turkiye.json"]) assert.equal(wf.split(p).length, 3, `${p}: sparse-checkout və PR yolu`);
  assert.match(wf, /VIDEO_TURKIYE_GUNDE: \$\{\{ vars\.VIDEO_TURKIYE_GUNDE \}\}/);
});
