// Videodakı danışığın yazısı seçimin içində (koordinator, 2026-11-29; sahib: «səsini kəsib tərcüməsini Az dilində verə bilərikmi (yazı
// ilə də olarmı təkcə — oxunuşsuz)»; «Material çatmır — … Qəbul etmirəm»). Ölçü: sahibin hesablarında və X hovuzunda video çoxdur, amma
// mətn paylaşımın izahından götürülürdü — izah bir-iki sözdür, dəyər videonun danışığındadır («mətn qısadır», «şərhə yetən fakt yoxdur»).
// Burada: video_yazi.py (faster-whisper, pulsuz) faylın ilk 180 saniyəsini (3 dəqiqə qaydası, 2026-12-06) yazır; azərbaycanca mətn o yazının faktlarından qurulur
// (video-hesab.cjs, video-dunya.cjs xMetn). Python və model yalnız lazım olanda qurulur (seçim addımı ondan əvvəldir); alınmasa null —
// çağıran əvvəlki yolla (yalnız paylaşımın mətni) davam edir. Söndürmək: VIDEO_YAZI=0.
"use strict";
const { spawnSync } = require("child_process"), path = require("path"), fs = require("fs"), crypto = require("crypto");
const PY = path.join(__dirname, "video_yazi.py");
// Danışıq sayılır: ən azı 12 söz, 4 saniyə nitq, dilin əminliyi 0,5 (video_qrup.py-da qrup üçün 4 söz bəs edir; burada mətn faktı
// daşımalıdır). Yazının mətni METN_MIN-dən (60 simvol — video-hesab.cjs-in izah həddi) qısa olmamalıdır.
const DANISIQ = { soz: 12, nitq_s: 4, dil_p: 0.5, simvol: 60 };
const YAZI_MAX = 1800;

let hazir = null;
// python3 + faster-whisper: varsa işlədilir, yoxdursa bir dəfə qurulur (~20 s). → true/false.
function qur(log = () => {}, run = spawnSync) {
  if (hazir != null) return hazir;
  const var_ = () => run("python3", ["-c", "import faster_whisper, numpy"], { timeout: 60000 }).status === 0;
  if (var_()) return (hazir = true);
  // Testdə (node --test: NODE_TEST_CONTEXT) şəbəkədən quraşdırma yoxdur — seçim yolları (sayt xəbəri, kanal) yazını həqiqi faylla
  // çağırır; test yazını deps.yaz ilə verir. Başqa run ötürülübsə (testin öz saxta run-u) qayda işləyir.
  if (process.env.NODE_TEST_CONTEXT && run === spawnSync) return (hazir = false);
  for (const elave of [[], ["--user"], ["--break-system-packages"]]) {
    const r = run("python3", ["-m", "pip", "install", "-q", ...elave, "faster-whisper", "numpy"], { timeout: 300000 });
    if (r.status === 0 && var_()) { log("video: danışığın yazısı — faster-whisper quruldu"); return (hazir = true); }
  }
  log("video: danışığın yazısı — faster-whisper qurulmadı; mətn yalnız paylaşımdan");
  return (hazir = false);
}
// İkinci rəy (2026-12-01, iş 46624553264): seçimdə «small» kanal klipinin danışığını «az» saydı (tərcümə hazırlanmadı), montajın səs
// qrupu isə (video_qrup.py: base əmin deyil → large-v3-turbo) «tr 0.95» dedi — xarici danışıqlı video tərcüməsiz hazırlanmır, pəncərə itdi.
// Whisper az və tr-ni qarışdırır: dil az/tr və əminlik IKINCI_REY.dil_p-dən (0,7 — video_qrup.py DIL_P_MIN) aşağıdırsa yazı montajın
// modeli ilə (large-v3-turbo, geri dinləmənin keşi VIDEO_DINLE_QOVLUQ — yeni yükləmə yoxdur) bir də alınır və qərar onunla verilir.
// Keş yoxdursa ikinci rəy yoxdur. Söndürmək: YAZI_IKINCI=0.
const IKINCI_REY = { model: "large-v3-turbo", dil_p: 0.7, soz: 4 };
const ikinciNitq = y => y?.yalniz_dil === true ? y.nitq_s >= 1.6 : (y?.soz || 0) >= IKINCI_REY.soz;
// YAZI_YERLI_CEM=1 (V2 montajı): az və tr nitqi yazıya çevrilmir, ona görə hansının olması əhəmiyyətsizdir. 24 dekabr ölçüsü: 51 ikinci
// rəydən 38-i yalnız az ilə tr-ni ayırırdı və xəbərin dörd dəqiqəsindən iki dəqiqəyə qədər aparırdı.
const yerliP = (y, env) => Math.max(y.dil_p || 0, env.YAZI_YERLI_CEM === "1" ? (y.az_p || 0) + (y.tr_p || 0) : 0);
const ikinciLazim = (y, env = process.env) => env.YAZI_IKINCI !== "0" && Boolean(y?.audio) && ["az", "tr"].includes(y?.dil) && yerliP(y, env) < IKINCI_REY.dil_p
  && ikinciNitq(y) && Boolean(env.VIDEO_DINLE_QOVLUQ) && fs.existsSync(env.VIDEO_DINLE_QOVLUQ);
// Faylın yazısı: { audio, db, dil, dil_p, nitq_s, soz, metn, hisseler } və ya null (söndürülüb, qurulmadı, alınmadı).
function yaz(file, { env = process.env, log = () => {}, run = spawnSync } = {}) {
  if (env.VIDEO_YAZI === "0") return null;
  if (!qur(log, run)) return null;
  const y = yazBir(file, { env, log, run });
  if (!ikinciLazim(y, env)) return y;
  const ik = yazBir(file, { env: { ...env, YAZI_MODEL: IKINCI_REY.model, YAZI_QOVLUQ: env.VIDEO_DINLE_QOVLUQ,
    YAZI_YALNIZ_DIL:"1", YAZI_PENCERE:"1" }, log, run });
  if (!ik?.audio || !ik.dil) { log(`video: danışığın yazısı — ikinci rəy alınmadı, birinci ilə (${y.dil} ${y.dil_p})`); return y; }
  log(`video: danışığın yazısı — ${y.dil} ${y.dil_p} əmin deyil, ikinci rəy ${IKINCI_REY.model}: ${ik.dil} ${ik.dil_p}, ${ik.soz} söz`);
  return { ...ik, ikinci: { dil: y.dil, dil_p: y.dil_p } };
}
// Yazının keşi (3 dəqiqə qaydası, 2026-12-06: yazı 180 s-ə uzandı). Ölçü (24 saat): kiçik yazı 2039 dəfə işləyib, median 6,7 s — eyni
// klip hər işdə təzədən yazılırdı. Açar: faylın sha1-i + model + saniyə (eyni bayt — eyni yazı). Yalnız YAZI_KES_FAYL verilibsə (canlı iş:
// .sosial-video/yazi-kes.json — vəziyyət keşi ilə növbəti işə keçir; PR nümunəsi keşsizdir): prosesdə yaddaş + fayl. Ən çox YAZI_KES.say
// element, YAZI_KES.saat saatdan köhnəsi atılır. Yalnız uğurlu yazı saxlanır (xəta və «cavab yoxdur» keşlənmir).
const YAZI_KES = { say: 400, saat: 48 };
const yaziKes = new Map();
function yaziAcar(file, env) {
  try { return `v5|${env.YAZI_DEQIQ_QOVLUQ ? "deqiq" : "adi"}|${env.YAZI_YALNIZ_DIL === "1" ? (env.YAZI_PENCERE === "1" ? "dil-pencere" : "dil") : "xarici"}|${crypto.createHash("sha1").update(fs.readFileSync(file)).digest("hex")}|${env.YAZI_MODEL || "small"}|${env.YAZI_SANIYE || 180}`; } catch { return ""; }
}
function kesOxu(fayl) { try { const j = JSON.parse(fs.readFileSync(fayl, "utf8")); return j && typeof j === "object" ? j : {}; } catch { return {}; } }
function kesTap(fayl, acar) {
  if (yaziKes.has(acar)) return yaziKes.get(acar);
  const e = kesOxu(fayl)[acar];
  return e && e.j && Date.now() - Number(e.t) < YAZI_KES.saat * 3600e3 ? e.j : null;
}
function kesYaz(fayl, acar, j, t = Date.now()) {
  const now = Date.now();
  yaziKes.set(acar, j);
  const k = kesOxu(fayl);
  k[acar] = { t, j };
  const qalan = Object.entries(k).filter(([, e]) => e && now - Number(e.t) < YAZI_KES.saat * 3600e3).sort((a, b) => b[1].t - a[1].t).slice(0, YAZI_KES.say);
  try { fs.mkdirSync(path.dirname(fayl), { recursive: true }); fs.writeFileSync(fayl, JSON.stringify(Object.fromEntries(qalan))); } catch {}
}
function yazisiz(y) {
  return y && (y.yalniz_dil || tercumesiz(y.dil)) ? { ...y, metn:"", hisseler:[] } : y;
}
function yazBir(file, { env, log, run }) {
  const t0 = Date.now();
  const kesF = env.YAZI_KES_FAYL || "", acar = kesF ? yaziAcar(file, { ...env, YAZI_SANIYE: String(env.YAZI_SANIYE || 180) }) : "";
  const kesde = acar ? yazisiz(kesTap(kesF, acar)) : null;
  if (kesde) { log(`video: danışığın yazısı — keşdən (eyni fayl, ${kesde.audio ? `dil ${kesde.dil || "?"}, ${kesde.soz ?? 0} söz` : "səs yoxdur"}; ${Math.round((Date.now() - t0) / 100) / 10} s)`); return kesde; }
  const r = run("python3", [PY, file], { encoding: "utf8", maxBuffer: 16 << 20, timeout: 300000, env: { ...env, YAZI_SANIYE: String(env.YAZI_SANIYE || 180) } });
  let j = null;
  try { j = JSON.parse(String(r.stdout || "").trim().split("\n").filter(Boolean).pop()); } catch {}
  if (!j || j.xeta) { log(`video: danışığın yazısı alınmadı — ${String(j?.xeta || r.stderr || r.error?.message || "cavab yoxdur").trim().slice(-160)}`); return null; }
  log(`video: danışığın yazısı — ${j.audio ? `dil ${j.dil || "?"} ${j.dil_p ?? ""}, nitq ${j.nitq_s ?? 0} s, ${j.soz ?? 0} söz${j.atilan ? `, ${j.atilan} hissə atıldı` : ""}` : "səs yoxdur"} (${Math.round((Date.now() - t0) / 100) / 10} s)`);
  j = yazisiz(j);
  if (acar && !j.bos_xarici && (!env.YAZI_DEQIQ_QOVLUQ || j.deqiq || !j.xarici_aralar?.length)) kesYaz(kesF, acar, j);
  return j;
}
const metn = y => String(y?.metn || "").replace(/\s+/g, " ").trim().slice(0, YAZI_MAX);
// Yazı mətnə mənbə ola bilərmi (danışıq var və faktı daşıyacaq qədərdir).
const danisiq = y => Boolean(y?.audio) && (y.soz || 0) >= DANISIQ.soz && (y.nitq_s || 0) >= DANISIQ.nitq_s && (y.dil_p || 0) >= DANISIQ.dil_p && metn(y).length >= DANISIQ.simvol;

// --- Tam tərcümə (sahib, 2026-12-01, proyektor videosu, iş 46590117336: «Axıra qədər bütün tərcümə verilməlidir ki, mənası olsun
// videonun») ------------------------------------------------------------------------------------------------------------------------
// Ölçü (29.11–01.12, xarici danışıqlı 23 video): mətn danışığın tərcüməsi deyil, 3–6 cümləlik xülasə idi — söz nisbəti median 79%, 13
// videoda 90%-dən az (proyektor 32%: 94 sözlük rusca danışığa 30 söz); oxunuş 10,7 s, klip 51,5 s. İndi xarici danışığın (Whisper-in
// dili lentin dili deyil) HƏR hissəsi (video_yazi.py hisseler: b, s, m — vaxtı ilə) mövcud mətn sorğusunun içində tərcümə olunur
// (video-hesab.cjs metnYaz, video-dunya.cjs xMetn: ayrıca Gemini sorğusu yoxdur). Tərcümə dil, rəqəm və qayda yoxlamasından keçir,
// danışığın ən azı TERCUME.ehate-sini (90%) əhatə etməlidir — yoxsa video getmir. Montaj (video-xeber.cjs) xeber.json «tercume»-ni
// danışığın vaxtına bağlı altyazı kimi göstərir. Söndürmək: TERCUME_TAM=0.
const TERCUME = { pencere_s: 180,   // video-xeber.cjs MAX_S (ümumi hədd 90 s, 2026-12-06)
  ehate: 0.9, soz: 3,
  // dil_p: dilin əminliyinin aşağı həddi. 0,5 idi: qısa nitqdə (2,9 s, 6 söz) «small» modeli dili az əmin tapır (@Ronieutd 2128497642644885828:
  // «small» en 0,432, sonra səs qrupunun ikinci rəyi — large-v3-turbo — en 0,865). Seçimdə tərcümə hazırlanmırdı, montajın qrup 2 qapısı isə
  // tərcümə tələb edib «tam tərcümə yoxdur» ilə videonu 3 dəfə rədd etdi. Dilin əminliyi aşağıdırsa da (≥ 0,3) və dil az deyilsə, tərcümə
  // hazırlanır: qrup sonradan 1 və ya 3 çıxsa tərcümə işlənmir; çıxmasa — tərcümə hazırdır. Azərbaycanca danışığa (dil az) toxunmur.
  dil_p: 0.3 };
// Azərbaycanca və türkcə danışıq orijinal səslə gedir. Yalnız dil kodu əsasdır, mənbənin ölkəsi deyil.
const tercumesiz = dil => typeof dil === "string" && /^(?:az|aze|tr|tur)(?:[-_][a-z]{4})?(?:[-_](?:[a-z]{2}|\d{3}))?$/i.test(dil.trim());
// Montaja gələn mövzu, mənbə mətni və kadr hökmü eyni qaydanı işlədir.
// Ümumi "oyun", "top", "qol" və stadion adı təkbaşına idman sübutu deyil.
function idmanVideo(...rows) {
  for (const x of rows) {
    if (!x || typeof x !== "object") continue;
    if (x.idman === true || [x.m,x.category,x.movzu,x.ist,x.kind,x.tur,x.nov].some(v =>
        typeof v==="string" && /^(?:idman|sports?|futbol|football|yerli_idman|xarici_futbol)(?:$|[ _/-])/i.test(v.trim().toLocaleLowerCase("az")))) return true;
    const s = [x.title,x.basliq,x.text,x.metn,x.summary,x.c,x.src,x.menbeBasliq,x.tesvir]
      .filter(v=>typeof v==="string").map(v=>v.slice(0,900)).join(" ").normalize("NFKC")
      .toLowerCase().replace(/\u0307/g,"").replace(/https?:\/\/\S+/g," ");
    if (/(?:^|[^\p{L}\p{N}])(?:futbol|basketbol|voleybol|həndbol|hentbol|boksçu|güləşçi|cüdo|gimnastika|atletika|üzgüçü|hokkey|tennis|şahmat|idmançı|futbolçu|çempionlar liqası|premyer liqa|penalti|qapıçı|qol vur|qol atdı|olimpiya oyunları|dünya çempionatı|formula [1١]|football|soccer|basketball|volleyball|wrestling|goalkeeper|champions league|premier league|футбол|теннис|хокке|баскетбол|спортсмен|(?:ufc|wwe|nba|fifa|uefa|mma|nhl|nfl|boxing|motogp|f1)(?![\p{L}\p{N}]))/u.test(s)) return true;
  }
  return false;
}
const xariciDanisiq = (y, D, env = process.env) => env.TERCUME_TAM !== "0" && Boolean(y?.audio) && Boolean(y?.dil) && !tercumesiz(y.dil) && y.dil !== D?.lent?.dil
  && (y.soz || 0) >= TERCUME.soz && (y.dil_p || 0) >= TERCUME.dil_p && seqmentler(y).length > 0;
// Klipin göstərilən pəncərəsindəki (video-menbe.cjs KADR_PENCERE_S, 59 s) hissələr: [{ b, s, m }].
function seqmentler(y, pencere = TERCUME.pencere_s) {
  // Hərfsiz hissə («...», «♪»): danışıq deyil — altyazıda «...» kimi 8 saniyə qalırdı (koordinator, 2026-12-02, Ms. Rachel #11).
  return (Array.isArray(y?.hisseler) ? y.hisseler : []).map(h => ({ b: Number(h?.b), s: Math.min(Number(h?.s), pencere), m: String(h?.m || "").replace(/\s+/g, " ").trim() }))
    .filter(h => /\p{L}/u.test(h.m) && Number.isFinite(h.b) && Number.isFinite(h.s) && h.b < pencere && h.s > h.b);
}
// Göstərişin parçası: qayda + nömrələnmiş hissələr. dil: lentin dili («Azərbaycan dilinə»).
// Koordinator, 2026-12-02 (Ms. Rachel, iş 46897832219: «Zoranı xoşlayıb», «ona zəng etməzdin» — «call him names», «bir-birlərini adla
// çağırmamalı» — mənası tərsinə, «çünki onların mədəniyyəti kimi» — yarımçıq): tərcümə bütün danışığın konteksti ilə, ad lüğəti ilə
// («adlar»: hər ad bir yazılışla), idiom mənası ilə; bölünmüş cümlənin hər hissəsi öz-özlüyündə anlaşılmalıdır.
const TERCUME_QAYDA = `- "tercume": videodakı danışıq xarici dildədir ({kod}). Aşağıdakı nömrələnmiş hissələrin HƏR BİRİNİ {dil} tam tərcümə et: tamaşaçı
  danışığın hamısını başa düşməlidir — mənanı tam ver, xülasə etmə, mənadan heç nə atma, heç nə əlavə etmə. Hər hissəni diktor öz vaxtında
  (yuxarıdakı saniyələr) səsləndirəcək, orijinal səs altda zəif qalacaq. Ona görə hər hissənin tərcüməsi danışıqdan qısa olsun: orijinaldan
  az sözlə, sıx və sadə cümlə ilə de — təkrarı, «yəni», «bilirsiniz», «like» kimi doldurma sözləri, nidaları at; adi tempdə oxunanda
  hissənin vaxtından qısa sürsün. Əvvəl BÜTÜN danışığı oxu və kimin nə dediyini anla, sonra hər hissəni bu kontekstlə tərcümə et:
  - idiomu və danışıq ifadəsini mənası ilə ver, hərfi yox (məs. «call someone names» — «ələ salmaq, ləqəb qoymaq», «adla çağırmaq» və ya
    «zəng etmək» yox);
  - cümlə iki hissəyə bölünübsə, hər hissənin altyazısı azərbaycanca anlaşılsın: sözləri qonşu hissələr arasında yerdəyişə bilərsən,
    amma heç bir hissə yarımçıq və ya mənasız qalmasın;
  - hər adı (adam, yer, təşkilat) Azərbaycan əlifbası ilə bir yazılışla ver və bütün hissələrdə eyni yaz (məs. «Zohran Mamdani» —
    «Zöhran Məmdani»); adları "adlar" massivinə yaz: [{"o": "orijinal yazılış", "az": "bizim yazılış"}].
  Rəqəmi hissədə necə deyilibsə elə yaz, yeni rəqəm yazma. Hissə anlaşılmırsa (qırıq, səhv eşidilmiş sözlər) onun yerinə "" yaz,
  «...» yazma. Massivdə element sayı hissələrin sayına bərabər olsun.
`;
// Cavabın JSON hissəsi (göstərişin sonunda): tərcümə + ad lüğəti.
const tercumeJson = segs => `, "tercume": [${segs.map(() => '"..."').join(", ")}], "adlar": [{"o": "...", "az": "..."}]`;
const tercumeQayda = (y, D) => TERCUME_QAYDA.replace("{kod}", String(y?.dil || "?")).replace("{dil}", D?.ssenari?.dil || "Azərbaycan dilinə");
const tercumeBlok = segs => `\nDanışığın hissələri (vaxt saniyə ilə, tərcümə üçün):\n${segs.map((h, i) => `[${i + 1}] ${h.b.toFixed(1)}–${h.s.toFixed(1)}: ${h.m}`).join("\n")}\n`;
const RQ = require("./reqem.cjs");   // rəqəm qapısı: min ayırıcısı, miqyas sözü, sözlə yazılan rəqəm (checkText ilə eyni)
const r2 = n => Math.round(n * 100) / 100;
// Cavabın «tercume» massivi → { seqmentler: [{ b, s, az }], ehate } və ya { yox: səbəb }. dovre(text) → { text, why } — dil qapısı və
// qayda yoxlaması (çağıran VS.dilDovresi ilə verir; hissələr «‖» ilə birləşir — dil qapısı sətir sonunu boşluğa çevirir —
// düzəlişdən sonra yenə bölünür; say tutmursa video getmir).
// kecirmi(text): dil qapısının yalnız yumşaq qeydi varmı (VS.dilQapi kecir) — düzəliş hissələri birləşdirəndə əvvəlki tərcümə qalır.
// Kilid (koordinator, 2026-12-06; Rachel, iş 47634905677: ikinci keçiddə dil dövrəsi yenidən tərcümə olunmuş «Niyə biz islamofobuq?» və
// «mer Məmdani» sətirlərini köhnə «irqçiyik», «mer Zöhran»-a qaytardı, ikinci məna yoxlaması videonu saxladı): kilid — tercumeMena-nın
// ikinci keçidi, birinci məna yoxlamasından keçmiş sətirlərin başlanğıcları (b). Onda dil dövrəsi sətirləri yenidən yazmır, yalnız yoxlayır:
//   - kilidli sətir hərfbəhərf qalır, dövrəyə getmir;
//   - açıq (yenidən tərcümə olunmuş) sətirlər qayda(text) (yad hərf, qayda, qan — çağıranın deterministik yoxlaması) və kecirmi(text)
//     (dil qapısı) ilə yoxlanır; keçirsə Gemini-nin yazdığı kimi qalır;
//   - dil qapısı açıq sətirlərdə həqiqi səhv tapsa, dovre yalnız onları düzəldir; düzəlmirsə və ya say tutmursa — { yox } (üçüncü cəhd yox).
// Son sözü çağıranın ikinci məna yoxlaması deyir. Nəticədə acik (açıq sətir sayı) və duzelen ([{ evvel, sonra }]).
// Kontekstə yad ad (koordinator, 2026-12-06; Mançester, iş 47632016600: futbol şərhində Whisper «Dalot»-u «Daesh» eşitdi, altyazıya «Daeş»
// düşdü, video getdi): terror təşkilatının adı mövzu terror və ya müharibə deyilsə sətrin sərt rəddidir — səsin səhv yazılışıdır.
// kontekst — paylaşımın mətni + izah (danışığın yazısı yox: səhv elə ordadır). kontekst verilməyibsə yoxlama yoxdur.
const TERROR = /(?<![\p{L}])(?:Daeş|DAEŞ|İŞİD|IŞİD|İŞİD-[\p{L}]*|ISIS|ISIL|İŞİL|Əl-Qaidə|Əl-Qaida|Əl Qaidə|əl-Qaidə|Boko Haram|Əş-Şəbab|Taliban|Həmas|HƏMAS|Hizbullah|PKK)(?:[\p{L}'’-]*)/u;
const TERROR_KONTEKST = /terror|teror|terör|müharib|savaş|war\b|attack|hücum|partlay|bomb|silahlı|militan|militant|yaraqlı|döyüş|cihad|jihad|isis|isil|daesh|daeş|işid|qaid|qaeda|taliban|hamas|həmas|hizb|pkk|qəzza|gaza|israil|israel|suriya|syria|iraq|əfqan|afghan|ukrayn|ukrain|rusiya|russia/iu;
const kontekstYad = (az, kontekst) => { if (kontekst == null) return ""; const m = TERROR.exec(az); return m && !TERROR_KONTEKST.test(String(kontekst)) ? m[0] : ""; };
async function tercumeYoxla(arr, segs, { dovre = async t => ({ text: t, why: "" }), kecirmi = () => false, kilid = null, qayda = () => "", kontekst = null } = {}) {
  if (!Array.isArray(arr) || arr.length !== segs.length) return { yox: `tərcümə hissələrin sayı tutmur (${Array.isArray(arr) ? arr.length : 0}/${segs.length})` };
  let cem = 0, tutulan = 0;
  const out = [];
  for (const [i, h] of segs.entries()) {
    const az0 = String(arr[i] ?? "").replace(/\s+/g, " ").trim(), az = /\p{L}/u.test(az0) ? az0 : "", d = h.s - h.b;   // «...» — boş
    cem += d;
    if (!az) continue;
    const yad = kontekstYad(az, kontekst);
    if (yad) return { yox: `kontekstə yad ad «${yad}» ([${i + 1}] «${az.slice(0, 80)}») — mövzu terror və ya müharibə deyil, səsin səhv yazılışıdır: video getmir` };
    // Səsin yazısında onluq ayırıcı ayrıca token ola bilir («%18 ,5»).
    // Vergüldən sonrakı adi siyahıya («18, 5») toxunma.
    const menbe = RQ.menbeReqem(String(h.m || "").replace(/(\d)\s+([,.])(?=\d)/g, "$1$2"));
    const yeni = RQ.reqemler(az).filter(n => !menbe.includes(n));
    if (yeni.length) return { yox: `tərcümədə hissənin mənbəsində olmayan rəqəm: ${yeni.slice(0, 3).join(", ")} ([${i + 1}] ${h.m.slice(0, 60)})` };
    tutulan += d;
    out.push({ b: r2(h.b), s: r2(h.s), az });
  }
  const ehate = cem ? tutulan / cem : 0;
  if (ehate < TERCUME.ehate) return { yox: `tərcümə danışığın ${Math.round(ehate * 100)}%-ni əhatə edir (ən az ${Math.round(TERCUME.ehate * 100)}%) — tərcüməsiz video getmir`, ehate: r2(ehate) };
  if (kilid) {
    const acik = out.map((x, i) => (kilid.has(x.b) ? -1 : i)).filter(i => i >= 0), ad = acik.map(i => `«${out[i].az}»`).join(", ");
    if (!acik.length) return { seqmentler: out, ehate: r2(ehate), acik: 0, duzelen: [] };
    const ab = acik.map(i => out[i].az).join(" ‖ "), q = qayda(ab);
    if (q) return { yox: `tərcümə yoxlamadan keçmədi: ${q} (yenidən tərcümə olunmuş sətirlər: ${ad})` };
    if (kecirmi(ab)) return { seqmentler: out, ehate: r2(ehate), acik: acik.length, duzelen: [] };
    const d = await dovre(ab);
    if (d?.why) return { yox: `tərcümə yoxlamadan keçmədi: ${d.why} (yenidən tərcümə olunmuş sətirlər: ${ad})` };
    const yeniler = String(d?.text ?? "").split("‖").map(x => x.trim()).filter(Boolean);
    if (yeniler.length !== acik.length) return { yox: `dil düzəlişindən sonra yenidən tərcümə olunmuş sətirlər tutmur (${yeniler.length}/${acik.length}: ${ad}) — təsdiqlənmiş sətirlərə toxunulmur` };
    const duzelen = [], s2 = out.slice();
    acik.forEach((i, k) => { if (yeniler[k] !== out[i].az) duzelen.push({ evvel: out[i].az, sonra: yeniler[k] }); s2[i] = { ...out[i], az: yeniler[k] }; });
    return { seqmentler: s2, ehate: r2(ehate), acik: acik.length, duzelen };
  }
  const birge = out.map(x => x.az).join(" ‖ "), d = await dovre(birge);
  if (d?.why) return { yox: `tərcümə yoxlamadan keçmədi: ${d.why}` };
  const yeniler = String(d?.text ?? "").split("‖").map(x => x.trim()).filter(Boolean);
  if (yeniler.length !== out.length && kecirmi(birge)) return { seqmentler: out, ehate: r2(ehate) };
  if (yeniler.length !== out.length) return { yox: `tərcümənin dil düzəlişindən sonra hissələr tutmur (${yeniler.length}/${out.length})` };
  return { seqmentler: out.map((x, i) => ({ ...x, az: yeniler[i] })), ehate: r2(ehate) };
}

// --- Tərcümənin mənası (koordinator, 2026-12-02; Ms. Rachel, iş 46897832219) ------------------------------------------------------
// Dil qapısı sözləri yoxlayır, mənanı yox: «Zoranı xoşlayıb, necə də sərin», «Amma o, səndəndir», «Bəli, körpə var» (mənasız), «çünki
// onların mədəniyyəti kimi» (yarımçıq), «ona zəng etməzdin» («call him names» — ələ salmaq), «Böyüklər bir-birlərini adla çağırmamalı»
// (mənası tərsinə), başlıq «… islamofobiyanın yolverilməz» (feilsiz) keçmişdi. İndi tərcümədən sonra:
//   1) ad lüğəti (adYoxla): hissənin orijinalında lüğətdəki ad varsa altyazıda onun bizim yazılışı olmalıdır (kök — ilk 4 hərf);
//   2) ikinci sorğu hər sətrə soruşur: «azərbaycanca mənası tam və düzgündürmü» (orijinalla və bütün danışığın konteksti ilə); başlığa:
//      «tam xəbər cümləsidirmi, feili varmı»;
//   3) səhv sətirlər (və başlıq) bir dəfə yenidən tərcümə olunur — kontekst, lüğət, səbəb ilə; sonra bütün deterministik yoxlamalar
//      (rəqəm, dil, qayda, əhatə — çağıranın yoxla()-sı) və məna yoxlaması YENİDƏN;
//   4) ikinci dəfə də səhv sətir və ya başlıq varsa video getmir. Qapı yumşalmır: Gemini-nin cavabı natamamdırsa da video getmir;
//      cavab yoxdursa (kvota, şəbəkə) «gec» — namizəd sonra yenidən sınanır. Hər iki yoxlamanın səhvləri jurnalda.
// Söndürmək: TERCUME_MENA=0.
const temiz = s => String(s ?? "").replace(/\s+/g, " ").trim();
function adLugeti(arr) {
  return (Array.isArray(arr) ? arr : []).map(x => ({ o: temiz(x?.o).slice(0, 60), az: temiz(x?.az).slice(0, 60) }))
    .filter(x => x.o.length >= 3 && x.az.length >= 2 && /\p{L}/u.test(x.o) && x.o !== "...").slice(0, 20);
}
const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
// cur: [{ m, az }] → [{ i, sebeb }] — orijinalda adı olan, altyazıda isə lüğətin yazılışı olmayan sətirlər.
function adYoxla(cur, lugat) {
  const out = [];
  for (const { o, az } of lugat) {
    const ot = o.split(" "), at = az.split(" "), cut = ot.length === at.length ? ot.map((w, k) => [w, at[k]]) : [[ot[0], at[0]]];
    for (const [i, s] of cur.entries()) {
      for (const [w, a] of cut) {
        if (w.length < 3 || !new RegExp(`(?<!\\p{L})${esc(w)}(?!\\p{L})`, "iu").test(s.m || "")) continue;
        const kok = a.toLocaleLowerCase("az").slice(0, Math.min(4, a.length));
        if (!String(s.az || "").toLocaleLowerCase("az").includes(kok)) { out.push({ i, sebeb: `ad lüğətdəki kimi yazılmayıb: «${w}» — «${a}»` }); break; }
      }
    }
  }
  return out;
}
const lugatSetri = lugat => (lugat.length ? lugat.map(x => `${x.o} — ${x.az}`).join("; ") : "yoxdur");
const MENA_PROMPT = `Sən 8ulduz.az xəbər saytının tərcümə redaktorusan. Videodakı xarici danışıq ({kod}) azərbaycanca altyazı ilə verilir. Aşağıda
videonun başlığı, ad lüğəti və hər hissənin orijinalı ilə altyazısı var. Əvvəl bütün danışığı oxu, sonra hər altyazını öz orijinalı və
bütün danışığın konteksti ilə tutuşdur. Sual: altyazının azərbaycanca mənası tam və düzgündürmü?
Altyazı SƏHVDİR ("ok": false), əgər:
- mənası orijinaldan fərqlidir və ya tərsinə çıxıb;
- idiom və ya danışıq ifadəsi hərfi tərcümə olunub (məs. «call someone names» — «ələ salmaq, ləqəb qoymaq» deməkdir; «adla çağırmaq»,
  «zəng etmək» səhvdir);
- cümlə yarımçıqdır və ya azərbaycanca mənasızdır — tamaşaçı nə deyildiyini başa düşmür (hissə cümlənin ortasında bölünübsə də
  altyazı öz-özlüyündə anlaşılmalıdır);
- ad lüğətdəkindən fərqli yazılıb və ya ad səhv eşidilib;
- altyazı yalnız durğu işarəsidir («...»), orijinalda isə danışıq var.
Kiçik üslub fərqi səhv deyil. "sebeb" — qısa, azərbaycanca: nə səhvdir.
Başlığı da yoxla: tam xəbər cümləsidirmi (kim nə edib — sonunda feil var, yarımçıq deyil), mənası aydındırmı.
Başlıq: «{basliq}»
{paylasim}Ad lüğəti: {adlar}
Hissələr:
{setirler}
Yalnız JSON qaytar: {"basliq": {"ok": true, "sebeb": ""}, "setirler": [{"n": 1, "ok": true, "sebeb": ""}]} — "setirler"-də hər hissə üçün bir element ({say} element).`;
const setirBlok = cur => cur.map((s, i) => `[${i + 1}] orijinal: «${s.m}» | altyazı: «${s.az}»`).join("\n");
// Paylaşımın mətni (koordinator, 2026-12-06; Mançester: başlıq «Mançester Yunayted qapısına» — paylaşım «The Cunha slip ⚽️ 🔴 @ManUtd»;
// birinci yoxlama «Daesh altyazıda əks olunmayıb» dedi, yenidən tərcümə «Daeş» yazdı, ikinci yoxlama onu buraxdı): redaktor başlığı və
// sətirləri paylaşımın mətni ilə tutuşdurur — idmanda istiqamət yalnız ondandır, kontekstə yad ad səsin səhvidir, tərcüməyə daşınmır.
const PAYLASIM_MENA = `Paylaşımın mətni (videonun konteksti — mövzu, adlar, komanda): «{p}»
- Başlıq paylaşımın mətninə zidd olmamalıdır. İdmanda kimin xeyrinə qol vurulduğunu yalnız paylaşımın mətni deyir: mətndə komanda adı,
  @hesab və ya emoji varsa qol həmin komandanın xeyrinədir («X üçün»); «X qapısına» yalnız mətn bunu açıq deyirsə yazıla bilər. Zidd
  başlıq SƏHVDİR ("basliq": {"ok": false}).
- Orijinalda kontekstə yad ad varsa (məs. futbol şərhində terror təşkilatının adı — bu, səsin səhv yazılışıdır) sətir SƏHVDİR: "sebeb" —
  «orijinalda səhv eşidilmiş ad: …». Belə adın tərcüməyə əlavə olunmasını tələb etmə.
`;
const PAYLASIM_YENIDEN = `Paylaşımın mətni (kontekst): «{p}». Orijinalda kontekstə yad ad varsa (səs səhv yazılıb — məs. futbol şərhində terror təşkilatının
adı) onu tərcüməyə daşıma; başlıqda idman istiqaməti yalnız paylaşımın mətnindən («X üçün»; «X qapısına» — yalnız mətn bunu deyirsə).
`;
const paylasimBlok = (sablon, p) => (String(p || "").trim() ? sablon.replace("{p}", () => String(p).replace(/\s+/g, " ").trim().slice(0, 400)) : "");
const menaPromptOf = (cur, basliq, lugat, kod, paylasim = "") => MENA_PROMPT.replace("{kod}", () => kod || "?").replace("{basliq}", () => basliq).replace("{paylasim}", () => paylasimBlok(PAYLASIM_MENA, paylasim))
  .replace("{adlar}", () => lugatSetri(lugat)).replace("{setirler}", () => setirBlok(cur)).replace("{say}", String(cur.length));
const YENIDEN_PROMPT = `Sən 8ulduz.az xəbər saytının tərcüməçisisən. Videodakı xarici danışığın ({kod}) bəzi azərbaycanca altyazıları redaktordan
keçmədi. Bütün danışıq kontekst üçün aşağıdadır. Yalnız səhv sətirləri YENİDƏN tərcümə et: orijinala sadiq, mənası tam, azərbaycanca
anlaşılan; idiomu mənası ilə ver (hərfi yox); adları lüğətdəki kimi yaz; rəqəmi orijinalda necədirsə elə yaz, heç nə əlavə etmə və
xülasə etmə. Hissə cümlənin ortasında bölünübsə, altyazı öz-özlüyündə anlaşılsın. Orijinal anlaşılmırsa "" yaz.
{basliq_qayda}{paylasim}Ad lüğəti: {adlar}
Bütün danışıq (orijinal → indiki altyazı):
{setirler}
Səhv sətirlər (nömrə — redaktorun səbəbi):
{sehvler}
Yalnız JSON qaytar: {"setirler": [{"n": 1, "az": "..."}]{basliq_json}} — yalnız səhv sətirlər üçün.`;
const yenidenPromptOf = (cur, r, basliq, lugat, kod, paylasim = "") => YENIDEN_PROMPT.replace("{kod}", () => kod || "?").replace("{paylasim}", () => paylasimBlok(PAYLASIM_YENIDEN, paylasim))
  .replace("{basliq_qayda}", () => (r.bp ? `Videonun başlığı da redaktordan keçmədi (${r.bp}): «${basliq}». Onu tam xəbər cümləsi kimi yenidən yaz — kim nə edib, sonunda feil, ən çox 100 simvol, faktları dəyişmə.\n` : ""))
  .replace("{adlar}", () => lugatSetri(lugat)).replace("{setirler}", () => cur.map((s, i) => `[${i + 1}] «${s.m}» → «${s.az}»`).join("\n"))
  .replace("{sehvler}", () => [...r.pis].map(([i, s]) => `[${i + 1}] — ${s}`).join("\n")).replace("{basliq_json}", () => (r.bp ? ', "basliq": "..."' : ""));
// tr: tercumeYoxla-nın nəticəsi { seqmentler: [{ b, s, az }], ehate }; segs: hissələr [{ b, s, m }].
// yoxla(arr) — çağıranın deterministik yoxlaması (tercumeYoxla eyni dovre ilə): arr hissələrə uyğun massivdir. basliqYoxla(b) → səbəb.
// gemini(prompt, key, fetch, log, env) → mətn | null (VS.gemini). → { seqmentler, ehate, title, duzelis } | { yox } | { gec }.
// Hədəfli yenidən dinləmə (koordinator, 2026-12-06 — Ms. Rachel [26]: small «Yes, have a baby» yazdı, large-v3 və large-v3-turbo səsdə
// «Yes, Habibi» eşidir (iş 47089142128); bütöv faylı turbo ilə yazmaq hissə bölgüsünü pozurdu, «Mayor Mamdani» → «their mom donnie»).
// Bölgü small-ındır və dəyişmir. Məna qapısı hissəni rədd edəndə yalnız onun səsi (±1,5 s kontekst, söz vaxtları — video_yazi.py dinle)
// DINLE.model ilə bir də dinlənir; mətn fərqlidirsə orijinal düzəlir və yenidən tərcümə onunla soruşulur — qapı yenə iki dəfə yoxlayır,
// yumşalmır. Vaxt yalnız problemli videoda artır. Söndürmək: TERCUME_DINLE=0.
// Xərc (koordinator, 2026-12-06): rədd olunan hissələrin hamısı BİR python çağırışında dinlənir (model bir dəfə yüklənir; əvvəl hər hissəyə
// ayrıca ~11 s). Hədd: ən çox DINLE.say (8) hissə və cəmi DINLE.saniye (60 s) — artığı əvvəlki kimi dinlənmədən yenidən tərcüməyə gedir
// (jurnalda görünür).
const DINLE = { model: "large-v3-turbo", say: 8, saniye: 60, kenar_s: 0.6 };
const sozNormal = s => String(s ?? "").toLocaleLowerCase("en").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
// Sərhəd sözü (koordinator, 2026-12-06; Rachel, iş 47638575884: turbo qonşu hissənin sözünü də eşitdi — «…his name or», «…wrong. And»,
// «Yes, Habibi. Like,»; tərcüməyə artıq «Və» düşdü): hissənin kənarından içəri doğru — söz small-ın mətnində yoxdursa və sərhədə
// DINLE.kenar_s-dən yaxındırsa (sonda: s − başlanğıc; başda: son − b) atılır; ilk uyğun və ya uzaq sözdə dayanır. Hamısı atılırsa — null.
function kenarKes(soz, g) {
  const var_ = new Set(sozNormal(g.m).split(" ").filter(Boolean));
  const yad = w => sozNormal(w[2]).split(" ").filter(Boolean).some(x => !var_.has(x));
  const w = (Array.isArray(soz) ? soz : []).filter(x => Array.isArray(x) && sozNormal(x[2]));
  let i = 0, j = w.length;
  const atilan = [];
  while (i < j && yad(w[i]) && Number(w[i][1]) - g.b <= DINLE.kenar_s) atilan.push(w[i++][2]);
  const son = [];
  while (j > i && yad(w[j - 1]) && g.s - Number(w[j - 1][0]) <= DINLE.kenar_s) son.unshift(w[--j][2]);
  const metn = w.slice(i, j).map(x => String(x[2]).trim()).join(" ").replace(/\s+/g, " ").trim();
  return { metn: metn || null, atilan: [...atilan, ...son] };
}
// → segs => [{ metn, s } | null] (sıra ilə; s — bütün çağırışın müddəti) və ya null (söndürülüb, fayl yoxdur).
function dinleOf(file, { env = process.env, log = () => {}, run = spawnSync, dil = "" } = {}) {
  if (!file || tercumesiz(dil) || env.TERCUME_DINLE === "0" || env.VIDEO_YAZI === "0") return null;
  return segs => {
    if (!segs.length || !qur(log, run)) return segs.map(() => null);
    const qov = env.VIDEO_DINLE_QOVLUQ && fs.existsSync(env.VIDEO_DINLE_QOVLUQ) ? { YAZI_QOVLUQ: env.VIDEO_DINLE_QOVLUQ } : {};
    const t0 = Date.now(), r = run("python3", [PY, "dinle", file, dil || "", ...segs.flatMap(g => [String(g.b), String(g.s)])],
      { encoding: "utf8", maxBuffer: 8 << 20, timeout: 60000 + 30000 * segs.length, env: { ...env, YAZI_MODEL: DINLE.model, ...qov } });
    const s = Math.round((Date.now() - t0) / 100) / 10, cav = [];
    for (const l of String(r.stdout || "").trim().split("\n").filter(Boolean)) { try { cav.push(JSON.parse(l)); } catch {} }
    log(`tərcümə (yenidən dinləmə): ${segs.length} hissə bir çağırışda, ${s} s`);
    return segs.map((g, i) => {
      const j = cav[i];
      if (!j || j.xeta || !String(j.metn || "").trim()) { log(`tərcümə (yenidən dinləmə): ${g.b}–${g.s} s alınmadı (${String(j?.xeta || r.stderr || "cavab yoxdur").trim().slice(-120)})`); return null; }
      if (!Array.isArray(j.soz) || !j.soz.length) return { metn: String(j.metn).trim(), s };
      const k = kenarKes(j.soz, g);
      if (!k.atilan.length) return { metn: String(j.metn).trim(), s };   // atılan yoxdursa python-un mətni olduğu kimi
      log(`tərcümə (yenidən dinləmə): ${g.b}–${g.s} s sərhəd sözü atıldı (small-da yox, ≤${DINLE.kenar_s} s): ${k.atilan.map(x => `«${x}»`).join(", ")}`);
      if (!k.metn) { log(`tərcümə (yenidən dinləmə): ${g.b}–${g.s} s — sərhəd sözlərindən sonra mətn qalmadı`); return null; }
      return { metn: k.metn, s };
    });
  };
}
async function tercumeMena(tr, segs, { title = "", lugat = [], kod = "", env = process.env, fetch: f = globalThis.fetch, log = () => {}, gemini, yoxla, basliqYoxla = () => "", dinle = null, paylasim = "", elavePis = null } = {}) {
  if (env.TERCUME_MENA === "0") return { ...tr, title };
  if (!env.GEMINI_API_KEY || typeof gemini !== "function") return { gec: "tərcümənin mənası yoxlanmadı (GEMINI_API_KEY yoxdur)" };
  const dinlenen = new Map();   // hissənin başlanğıcı → yenidən dinlənmiş orijinal
  const orij = b => dinlenen.get(b) ?? ((segs.find(h => r2(h.b) === b) || {}).m || "");
  let cur = tr.seqmentler.map(s => ({ ...s, m: orij(s.b) })), bas = temiz(title), ehate = tr.ehate;
  const sor = async p => {
    const raw = await gemini(p, env.GEMINI_API_KEY, f, log, env);
    if (raw == null) return null;
    try { return JSON.parse(String(raw).replace(/^```(?:json)?\s*|\s*```$/g, "")); } catch { return undefined; }
  };
  // elavePis(cur) → Map(i → səbəb): çağıranın deterministik rəddi (idman klipində 2-dən çox naməlum ad — video-dunya.cjs adSayRedd).
  // Yalnız birinci yoxlamada: həmin sətirlər yenidən dinlənir və tərcümə olunur, son sözü ikinci məna yoxlaması (paylaşımın mətni ilə) deyir.
  const bax = async (ilk = false) => {
    const j = await sor(menaPromptOf(cur, bas, lugat, kod, paylasim));
    if (j === null) return { gec: "tərcümənin mənası yoxlanmadı (Gemini cavab vermir)" };
    const arr = Array.isArray(j?.setirler) ? j.setirler : null;
    if (!arr || arr.length < cur.length) return { yox: `tərcümənin mənası yoxlanmadı: redaktorun cavabı natamamdır (${arr ? arr.length : 0}/${cur.length} sətir) — video getmir` };
    const pis = new Map();
    for (const x of arr) { const n = Number(x?.n); if (x?.ok === false && Number.isInteger(n) && n >= 1 && n <= cur.length) pis.set(n - 1, temiz(x?.sebeb) || "mənası tam və düzgün deyil"); }
    for (const x of adYoxla(cur, lugat)) if (!pis.has(x.i)) pis.set(x.i, x.sebeb);
    if (ilk && typeof elavePis === "function") for (const [i, s] of elavePis(cur) || []) if (!pis.has(i)) pis.set(i, s);
    const bp = j?.basliq?.ok === false ? temiz(j.basliq.sebeb) || "başlıq tam xəbər cümləsi deyil" : "";
    return { pis, bp };
  };
  const yaz = (r, nov) => { for (const [i, s] of r.pis) log(`tərcümə (${nov}): [${i + 1}] «${cur[i].az}» — ${s}`); if (r.bp) log(`tərcümə (${nov}): başlıq «${bas}» — ${r.bp}`); };
  const cix = () => cur.map(({ m, ...s }) => s);
  let r = await bax(true);
  if (r.gec || r.yox) return r;
  if (!r.pis.size && !r.bp) { log(`tərcümə: ${cur.length} sətrin və başlığın mənası yoxlandı — düzgündür`); return { seqmentler: cix(), ehate, title: bas, duzelis: 0 }; }
  yaz(r, "birinci yoxlama");
  if (typeof dinle === "function") {
    const sec = [], artiq = [];
    let cem = 0;
    for (const i of r.pis.keys()) {
      const d = Math.max(0, cur[i].s - cur[i].b);
      if (sec.length < DINLE.say && cem + d <= DINLE.saniye) { sec.push(i); cem += d; } else artiq.push(i);
    }
    if (artiq.length) log(`tərcümə (yenidən dinləmə): ${artiq.map(i => `[${i + 1}]`).join(", ")} — həddən artıq (${DINLE.say} hissə / ${DINLE.saniye} s), dinlənmədən yenidən tərcüməyə`);
    const cav = sec.length ? (await dinle(sec.map(i => cur[i]))) || [] : [];
    for (const [k, i] of sec.entries()) {
      const d = cav[k];
      if (!d) continue;
      if (sozNormal(d.metn) === sozNormal(cur[i].m)) { log(`tərcümə (yenidən dinləmə): [${i + 1}] ${DINLE.model} eyni eşidir — «${cur[i].m}» (+${d.s} s)`); continue; }
      log(`tərcümə (yenidən dinləmə): [${i + 1}] small «${cur[i].m}» → ${DINLE.model} «${d.metn}» (+${d.s} s)`);
      dinlenen.set(cur[i].b, d.metn);
      cur[i] = { ...cur[i], m: d.metn };
    }
  }
  const j2 = await sor(yenidenPromptOf(cur, r, bas, lugat, kod, paylasim));
  if (j2 === null) return { gec: "səhv sətirlərin yenidən tərcüməsi alınmadı (Gemini cavab vermir)" };
  const yeni = new Map();
  for (const x of Array.isArray(j2?.setirler) ? j2.setirler : []) { const n = Number(x?.n); if (r.pis.has(n - 1)) yeni.set(n - 1, temiz(x?.az)); }
  for (const i of r.pis.keys()) { const az = yeni.get(i) ?? ""; log(`tərcümə (yenidən): [${i + 1}] «${cur[i].az}» → «${az}»`); cur[i] = { ...cur[i], az }; }
  if (r.bp) {
    const b2 = temiz(j2?.basliq).replace(/[.…]+$/, ""), why = !b2 ? "yeni başlıq yazılmadı" : basliqYoxla(b2);
    log(`tərcümə (yenidən): başlıq «${bas}» → «${b2}»${why ? ` — keçmədi: ${why}` : ""}`);
    if (why) return { yox: `başlıq yarımçıqdır (${r.bp}); yenisi keçmədi: ${why}` };
    bas = b2;
  }
  // Deterministik yoxlamalar yenidən (rəqəm, dil, qayda, əhatə): yeni sətirlər də onlardan keçməlidir.
  const arr2 = segs.map(h => (cur.find(s => s.b === r2(h.b)) || {}).az || "");
  const segs2 = dinlenen.size ? segs.map(h => (dinlenen.has(r2(h.b)) ? { ...h, m: dinlenen.get(r2(h.b)) } : h)) : segs;
  // Kilid (tercumeYoxla kilid): birinci yoxlamadan keçmiş sətirlər toxunulmazdır; dil dövrəsi yalnız yoxlayır, düzəlişi yalnız yenidən
  // tərcümə olunmuş sətirlərə (dil qapısı orada həqiqi səhv tapanda).
  const kilid = new Set(cur.filter((_, i) => !r.pis.has(i)).map(s => s.b));
  const t2 = typeof yoxla === "function" ? await yoxla(arr2, segs2, { kilid }) : await tercumeYoxla(arr2, segs2, { kilid });
  if (t2.yox) { log(`tərcümə (ikinci keçid): düşdü — ${t2.yox}`); return { yox: `yenidən tərcümə: ${t2.yox}` }; }
  for (const x of t2.duzelen || []) log(`tərcümə (ikinci keçid): dil düzəlişi «${x.evvel}» → «${x.sonra}»`);
  log(`tərcümə (ikinci keçid): ${kilid.size} təsdiqlənmiş sətir kilidli, ${t2.acik ?? r.pis.size} yenidən tərcümə olunmuş sətir — ${t2.duzelen?.length ? `dil qapısı ${t2.duzelen.length} sətri düzəltdi` : "dil qapısı keçdi, dəyişmədi"}`);
  cur = t2.seqmentler.map(s => ({ ...s, m: orij(s.b) })); ehate = t2.ehate;
  r = await bax();
  if (r.gec || r.yox) return r;
  if (r.pis.size || r.bp) {
    yaz(r, "ikinci yoxlama");
    // Üçüncü cəhd (sahib, 2026-12-07: «video hazırlanmır» — sahibin X linki 2129566527934370005, @Rainmaker1973, iş 47807311256: 37 sətirdən
    // [4], [17], [28] ikinci yoxlamada da keçmədi, bütün video düşdü). Redaktorun ikinci rədd səbəbi tərcüməçiyə qaytarılır, yalnız həmin
    // sətirlər (və başlıq) bir dəfə də yenidən tərcümə olunur, bütün yoxlamalar (deterministik, məna) yenidən. Yenə keçməyən sətir
    // DİKTORSUZ qalır: səhv tərcümə getmir, o hissədə orijinal səs eşidilir (video-xeber.cjs dublaj yalnız qalan sətirləri oxuyur) — video
    // bütöv düşmür. Qapı yumşalmır: başlıq yenə keçməsə və ya diktorsuz hissədən sonra əhatə DIKTORSUZ.ehate-dən azdırsa video getmir.
    const r3 = await ucuncu(r);
    if (r3) return r3;
  }
  log(`tərcümə: ${yeni.size} sətir yenidən tərcümə olundu, ikinci yoxlama keçdi`);
  return { seqmentler: cix(), ehate, title: bas, duzelis: yeni.size, ...(dinlenen.size ? { dinlenen: dinlenen.size } : {}) };
  // rr: ikinci yoxlamanın nəticəsi. Qaytarır son nəticəni ({ seqmentler, … } | { yox } | { gec }).
  async function ucuncu(rr) {
    const j3 = await sor(yenidenPromptOf(cur, rr, bas, lugat, kod, paylasim));
    if (j3 === null) return { gec: "səhv sətirlərin üçüncü tərcüməsi alınmadı (Gemini cavab vermir)" };
    const y3 = new Map();
    for (const x of Array.isArray(j3?.setirler) ? j3.setirler : []) { const n = Number(x?.n); if (rr.pis.has(n - 1)) y3.set(n - 1, temiz(x?.az)); }
    let bas3 = bas;
    if (rr.bp) {
      const b3 = temiz(j3?.basliq).replace(/[.…]+$/, ""), why = !b3 ? "yeni başlıq yazılmadı" : basliqYoxla(b3);
      log(`tərcümə (üçüncü): başlıq «${bas}» → «${b3}»${why ? ` — keçmədi: ${why}` : ""}`);
      if (why) return { yox: `tərcümə ikinci dəfə də yoxlamadan keçmədi — başlıq «${bas}»: ${rr.bp}; üçüncü başlıq keçmədi: ${why}` };
      bas3 = b3;
    }
    const evvel = cur.slice(), cur3 = cur.map((s, i) => (rr.pis.has(i) ? { ...s, az: y3.get(i) ?? "" } : s));
    for (const i of rr.pis.keys()) log(`tərcümə (üçüncü): [${i + 1}] «${evvel[i].az}» → «${cur3[i].az}»`);
    // Deterministik yoxlamalar: boş və ya keçməyən üçüncü tərcümə — həmin sətirlər diktorsuz (əvvəlki, rədd olunmuş mətn getmir).
    const arr3 = segs.map(h => (cur3.find(s => s.b === r2(h.b)) || {}).az || "");
    const segs3 = dinlenen.size ? segs.map(h => (dinlenen.has(r2(h.b)) ? { ...h, m: dinlenen.get(r2(h.b)) } : h)) : segs;
    const kilid3 = new Set(cur3.filter((_, i) => !rr.pis.has(i)).map(s => s.b));
    const t3 = typeof yoxla === "function" ? await yoxla(arr3, segs3, { kilid: kilid3 }) : await tercumeYoxla(arr3, segs3, { kilid: kilid3 });
    let pis3;
    if (t3.yox) {
      log(`tərcümə (üçüncü keçid): düşdü — ${t3.yox}; ${rr.pis.size} sətir diktorsuz qalır`);
      cur = evvel; bas = bas3; pis3 = new Map([...rr.pis].map(([i, s]) => [i, `${s}; üçüncü tərcümə: ${t3.yox}`]));
    } else {
      cur = t3.seqmentler.map(s => ({ ...s, m: orij(s.b) })); bas = bas3;
      const r4 = await bax();
      if (r4.gec || r4.yox) return r4;
      if (r4.bp) { yaz(r4, "üçüncü yoxlama"); return { yox: `tərcümə üçüncü dəfə də yoxlamadan keçmədi — başlıq «${bas}»: ${r4.bp}` }; }
      if (r4.pis.size) yaz(r4, "üçüncü yoxlama");
      pis3 = r4.pis;
    }
    // Diktorsuz sətirlər: əhatə hesabı — tercumeYoxla kimi bütün hissələrin müddəti ilə.
    const cem = segs.reduce((t, h) => t + Math.max(0, h.s - h.b), 0) || 1;
    const dz = [...pis3.keys()].sort((a, b) => a - b).map(i => ({ b: cur[i].b, s: cur[i].s, sebeb: String(pis3.get(i) || "").slice(0, 200) }));
    const dzS = dz.reduce((t, x) => t + Math.max(0, x.s - x.b), 0), qalan = cur.filter((_, i) => !pis3.has(i));
    const ehate3 = r2(Math.max(0, (Number(t3.ehate) || ehate) - dzS / cem)), pay = r2(dzS / cem);
    if (!qalan.length || ehate3 < DIKTORSUZ.ehate) {
      const [i, s] = [...pis3][0] || [];
      return { yox: `tərcümə ikinci dəfə də yoxlamadan keçmədi — ${i != null ? `[${i + 1}] «${cur[i].az}»: ${s}; ` : ""}üçüncü cəhddən sonra ${dz.length} sətir diktorsuz qalardı, tərcümə danışığın ${Math.round(ehate3 * 100)}%-ni əhatə edərdi (ən az ${Math.round(DIKTORSUZ.ehate * 100)}%)` };
    }
    if (dz.length) log(`tərcümə: ${dz.length} sətir üçüncü dəfə də keçmədi — diktorsuz qalır (orijinal səs): ${[...pis3.keys()].map(i => `[${i + 1}] ${cur[i].b.toFixed(1)}–${cur[i].s.toFixed(1)} s`).join(", ")}; əhatə ${Math.round(ehate3 * 100)}% + diktorsuz ${Math.round(pay * 100)}%`);
    else log(`tərcümə: səhv sətirlər üçüncü dəfə yenidən tərcümə olundu, üçüncü yoxlama keçdi`);
    return { seqmentler: qalan.map(({ m, ...s }) => s), ehate: ehate3, title: bas, duzelis: yeni.size + y3.size, ...(dinlenen.size ? { dinlenen: dinlenen.size } : {}),
      ...(dz.length ? { diktorsuz: dz, diktorsuz_pay: pay } : {}) };
  }
}
// Diktorsuz qalan sətirlər (tercumeMena üçüncü cəhd): tərcümə yenə də danışığın ən azı DIKTORSUZ.ehate-ni əhatə etməlidir; tərcümə + diktorsuz
// hissə birlikdə montajın TERCUME_EHATE (90%) həddindən keçməlidir (video-xeber.cjs prepare).
const DIKTORSUZ = { ehate: 0.75 };
// tercumeMena-nın nəticəsindən xeber.json «tercume»-nin əlavə sahələri (diktorsuz sətirlər) — bütün yollar eyni yazır.
const diktorsuzEk = mn => (Array.isArray(mn?.diktorsuz) && mn.diktorsuz.length ? { diktorsuz: mn.diktorsuz.map(x => ({ b: x.b, s: x.s })), diktorsuz_pay: Number(mn.diktorsuz_pay) || 0 } : {});

if (require.main === module && process.send) process.once("message", ({file, env}) => {
  const y = yaz(file, { env: env || process.env });
  process.send(y, () => process.exit(0));
});
module.exports = { idmanVideo, DANISIQ, YAZI_MAX, qur, yaz, metn, danisiq, _sifirla: () => { hazir = null; yaziKes.clear(); }, YAZI_KES, yaziAcar, kesYaz, kesTap,
  IKINCI_REY, ikinciNitq, ikinciLazim, yazisiz, TERCUME, tercumesiz, xariciDanisiq, seqmentler, tercumeQayda, tercumeBlok, tercumeJson, tercumeYoxla,
  adLugeti, adYoxla, tercumeMena, DIKTORSUZ, diktorsuzEk, kontekstYad, TERROR, DINLE, dinleOf, sozNormal, kenarKes, MENA_PROMPT, YENIDEN_PROMPT, menaPromptOf };
