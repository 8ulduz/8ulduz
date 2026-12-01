// videolent-yoxla.cjs: Videolentin növbə faylında türkcə izah və eyni hekayə (koordinator, 2026-12-01). Şəbəkə yoxdur.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const os = require("os");
const path = require("path");
const V = require("../.github/scripts/videolent-yoxla.cjs");

const at = h => new Date(Date.parse("2026-12-01T16:00:00Z") - h * 3600e3).toISOString();
let n = 0;
const row = (handle, src, c, h = 5, extra = {}) => ({ id: String(2127000000000000000n + BigInt(++n)), handle, at: at(h), v: 1000 * n, src: [src], ...(c ? { c } : {}), ...extra });
// Arxa fon: həddlər ~1100 sətirlik növbəyə görə kalibrlənib (nadirlik balı, idf) — 1000 sətir bir-birinə bənzəməyən mətnlə.
const soz = i => [...String(i * 7919 + 104729)].map(d => "qwrtpsdfgh"[d]).join("") + "ab";
const dolgu = () => Array.from({ length: 1000 }, (_, i) => row("Yoda4ever", `${soz(i)} ${soz(i + 5000)} ${soz(i + 9000)}`, "", 100));
const fon = () => [...dolgu(),
  row("FoxNews", "Storm hits the coast, thousands without power in Florida.", "Floridada sahilə güclü fırtına çatıb, minlərlə ev işıqsız qalıb."),
  row("NBA", "Gui Santos with the game-winner for the Warriors!", "Gui Santos son saniyədə Warriors-a qələbə qazandırıb."),
  row("Rainmaker1973", "A shepherd dog gathers the whole flock in two minutes.", "Çoban iti sürünü iki dəqiqəyə yığıb."),
  row("TamirveTadilat", "Pvc borulardan yapabilecekleriniz sınırlı değildir.", "Usta plastik borulardan rəf düzəldir."),
  row("sciencegirl", "A restaurant in Prague where trains deliver your food.", "Praqada yeməyi masaya qatarla gətirən restoran."),
  row("bpthaber", "Eskişehir'de bir anne çocuklarıyla tırın altında kalmaktan son anda kurtuldu.", "Eskişehirdə ana uşaqları ilə son anda xilas olub."),
  row("CBSNews", "A magnitude 6.8 earthquake shook a grocery store in Chiapas, Mexico.", "Meksikanın Çiapas ştatında 6,8 bal zəlzələ mağazanı silkələyib."),
  row("premierleague", "Sol Campbell joins the Premier League Hall of Fame.", "Sol Kempbell Premyer Liqanın Şöhrət Zalına daxil olub."),
];
const MUS = () => [
  row("gusholderhaber", "Muş’ta bir oto galerinin önünden geçen aile, satışa sunulan araçlarla fotoğraf çektirip yoluna devam etti.",
    "Muşda avtosalonun qarşısından keçən ailə satışdakı avtomobillərlə şəkil çəkdirib yoluna davam edib.", 30),
  row("bosunatiklama", "Muş'ta oto galerinin önündeki araçlarla fotoğraf çekip yoluna devam eden aileye araba hediye edilecek.",
    "Muş'ta oto galerinin önündeki araçlarla hatıra fotoğrafı çektiren aileye araba hediye edilecek.", 3),
  row("bpthaber", "Muş’ta galerideki arabalarla fotoğraf çektiren baba: \"Çocuklar arabaları görünce bizim de arabamız olsun istedi.\"",
    "Muşda avtosalondakı avtomobillərlə şəkil çəkdirən ata uşaqlarının arzularını dilə gətirdi.", 2),
];

test("videolent 1: a Turkish caption is removed (Russian and English stay), a single Turkish loanword is not", () => {
  for (const c of ["Muş'ta oto galerinin önündeki araçlarla hatıra fotoğrafı çektiren aileye araba hediye edilecek.",
    "Özbekistanlı bir usta geliştirdiği benzinli cihazla bacayı temizleyince ortalık dumana büründü.",
    "Türkiye'nin en pahalı ve lezzetli balığının ustalıkla nasıl temizlendiği gösterildi.",
    "İsrailli Bakan Ben Gvir, Filistinli mahkumun avukatına saldırıyor.",
    // yarımtürkcə qarışıq (koordinator, 2026-12-01)
    "Testo Taylan, sınırsız ters takla atabilen adamla bir araya gələrək maraqlı anlar yaşatdı.",
    "Elazığda makas atan ticari aracın yola açtığı ağır trafik qəzası anı."]) assert.ok(V.turkIzah(c).length >= V.TURK_MIN, c);
  for (const c of ["Muşda avtosalonun qarşısından keçən ailə satışdakı avtomobillərlə şəkil çəkdirib.", "Beşiktaş və Galatasaray derbi tarixinin ən maraqlı anları xatırlanıb.",
    "Qalatasaray komandası derbi matçı üçün Tüpraş Stadionuna doğru yola düşüb.", "Neymar karyerasında 500-cü qolunu vurdu.", ""]) assert.deepEqual(V.turkIzah(c), [], c);
  const doc = { v: 1, reels: [...fon(), ...MUS()] };
  const bosuna = doc.reels.find(r => r.handle === "bosunatiklama");
  bosuna.ru = "Семье из Муша подарят автомобиль.";
  const r = V.yoxla(doc);
  assert.deepEqual(r.turk.map(x => x[0]), [bosuna.id], "yalnız türkcə izah");
  assert.equal(bosuna.c, undefined);
  assert.equal(bosuna.cd, 1, "yazıçı növbəti işdə azərbaycanca yenidən istəyir");
  assert.match(bosuna.ctr, /^Muş'ta oto galerinin/, "silinən izah hekayəni tanımaq üçün qalır");
  assert.equal(bosuna.ru, "Семье из Муша подарят автомобиль.");
  bosuna.c = "Muş'ta galerinin önündeki ailenin fotoğrafı çekildi ve araba hediye edilecek.";   // yenə türkcə
  V.yoxla(doc);
  assert.equal(bosuna.cd, 2, "say artır; yazıçı IZAH_CD_MAX-da dayanır");
});

test("videolent 2: the Muş story from three accounts is one group; other stories stay apart; a second run changes nothing", () => {
  const doc = { v: 1, reels: [...fon(), ...MUS()] };
  const r = V.yoxla(doc);
  const mus = doc.reels.filter(x => /Muş/.test(x.src[0]));
  assert.equal(new Set(mus.map(x => x.hk)).size, 1, "üç hesab — bir hekayə");
  assert.equal(mus[0].hk, mus[0].id, "qrupun nişanı ən köhnə videonun nömrəsidir");
  assert.deepEqual(doc.reels.filter(x => !/Muş/.test(x.src[0])).map(x => x.hk), Array(fon().length).fill(undefined), "başqa hekayələr qrupsuz");
  assert.equal(r.hk, 1);
  const once = JSON.stringify(doc);
  assert.equal(V.yoxla(doc).deyisdi, false, "ikinci iş: türkcə izah artıq yoxdur, qrup «ctr» ilə qalır");
  assert.equal(JSON.stringify(doc), once);
  // Qrup dağılanda (video növbədən çıxıb) nişan silinir.
  doc.reels = doc.reels.filter(x => x.handle !== "gusholderhaber" && x.handle !== "bpthaber");
  V.yoxla(doc);
  assert.equal(doc.reels.find(x => x.handle === "bosunatiklama").hk, undefined);
});

test("videolent 3: an account's template words and distant days do not make two stories one", () => {
  const sablon = h => row("beINSPORTS_TR", `Beşiktaş x Galatasaray | ${h} Derbi haftasında nostalji serimiz devam ediyor, akşam derbide buluşalım!`, "", 5);
  const doc = { v: 1, reels: [...fon(), sablon("Harry Kewell’den uzak köşeye enfes gol vuruşu!"), sablon("Rodrigo Tello’dan sert bir vuruşla harika gol!"),
    sablon("Gheorghe Hagi’den serbest vuruş golü!")] };
  V.yoxla(doc);
  assert.deepEqual(doc.reels.map(x => x.hk).filter(Boolean), [], "eyni hesabın şablon mətni — fərqli qollar");
  const a = MUS(), b = MUS();
  b.forEach(x => { x.at = at(200); x.id = String(BigInt(x.id) + 100n); });
  const d2 = { v: 1, reels: [...fon(), a[0], b[1]] };
  V.yoxla(d2);
  assert.equal(d2.reels.filter(x => x.hk).length, 0, `${V.HEKAYE_SAAT} saatdan uzaq videolar bir hekayə sayılmır`);
});

test("videolent 5: a wrong caption the coordinator named is removed once and rewritten with the preview image", () => {
  const id = "2127467198440497496";   // Sportsnet: «Beysbolçu atasının peşəkar matçını … izləyəcəyini» — məna tərsinə
  assert.ok(V.IZAH_YENIDEN.has(id));
  const r = { id, handle: "Sportsnet", at: at(5), v: 1, cd: 1, src: ["My dad will get to see me play for the first time."],
    c: "Beysbolçu atasının peşəkar matçını ilk dəfə canlı izləyəcəyini bildirib.", ru: "Отец впервые увидит его игру." };
  const doc = { v: 1, reels: [...fon(), r] };
  assert.equal(V.yoxla(doc).deyisdi, true);
  assert.equal(r.c, undefined);
  assert.equal(r.cd, 2, "yazıçının növbəsinə düşür (cd < 3)");
  assert.equal(r.cy, 1);
  assert.match(r.ctr, /^Beysbolçu/);
  r.c = "Beysbolçunun atası onun peşəkar oyununa ilk dəfə canlı baxacaq.";   // yazıçının yeni izahı
  V.yoxla(doc);
  assert.equal(r.c, "Beysbolçunun atası onun peşəkar oyununa ilk dəfə canlı baxacaq.", "yeni izah bir də silinmir");
  assert.equal(r.cd, 2);
});

test("videolent 4: the CLI keeps the writer's file format and runs before the queue is pushed", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "videolent-"));
  const f = path.join(dir, "oz_x.json");
  const doc = { v: 1, items: [], reels: [...fon(), ...MUS()] };
  fs.writeFileSync(f, JSON.stringify(doc, null, 2) + "\n");
  const { execFileSync } = require("child_process");
  const out = execFileSync(process.execPath, [path.join(__dirname, "..", ".github", "scripts", "videolent-yoxla.cjs"), f], { encoding: "utf8" });
  assert.match(out, /türkcə izah silindi 1; eyni hekayə — 1 qrupda 3 video/);
  const yeni = fs.readFileSync(f, "utf8");
  assert.equal(yeni, JSON.stringify(JSON.parse(yeni), null, 2) + "\n", "indent 2, ASCII-yə çevrilmir, sonda sətir sonu (x_yazici.py kimi)");
  const wf = fs.readFileSync(path.join(__dirname, "..", ".github", "workflows", "x-yazici.yml"), "utf8");
  assert.ok(wf.indexOf("videolent-yoxla.cjs oz_x.json") > wf.indexOf("x_yazici.py") && wf.indexOf("videolent-yoxla.cjs oz_x.json") < wf.indexOf("Növbəni x-novbe budağına göndər"));
  fs.rmSync(dir, { recursive: true, force: true });
});
