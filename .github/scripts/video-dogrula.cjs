// Başlığın dəqiqliyi — paylaşımdan əvvəl bağlı qapı (sahib, 2026-12-09: «Təqib videosuna qonşuların təhlükəli anları başlığı,
// vilyarealın Sabaha qolu olan videoya rekord qol başlığı, niyə belə səhvlər olur. Oxucuları qaçırdır. Sildim.»).
//
// İki hal (jurnallar):
//   1) iş 48242059156, @oocbrazill 2129984296559460591 (sahibin linki): kadrda polis təqibi və avtomobillərin/avtobusun toqquşması;
//      ekrandakı qısa başlıq «Qonşuların təhlükəli anları», mətn «iki qonşunun avtomobili itələməyə çalışdığı». «Qonşu» portuqalca
//      danışığın səhv tərcüməsindən («polis gəlir, iki qonşudur!») başlığın MÖVZUSUNA çevrildi. Əvvəlki iş (48234060685, 48234587899)
//      bunu tutub başlığı kadrdan yenidən yazmışdı («Təqib zamanı avtomobillər və avtobus toqquşub»), amma o iş paylaşmadan düşdü; təkrar
//      cəhd 42 dəq əvvəlki keşlənmiş Gemini mətnini götürdü, kadr yoxlaması bu dəfə «kadrlar mətnə uyğundur» dedi — yanlış başlıq getdi.
//   2) iş 48244326482, Instagram Dgt_0EUSnhP: 30 futbol xəbəri «bir hadisə» sayıldı; mətn və başlıq Teleqraf-ın ÇL statistikası
//      xəbərindən («Çempionlar Liqasında tarixi qol göstəricisi qeydə alındı»), görüntü isə Bizim.Media-nın «Vilyarreal 2:0 öndədir»
//      klipindən (bir qol anı). Qısa başlıq «Çempionlar Liqasında rekord qol» — nə klip, nə mənbə «rekord qol» demir.
//
// Qapı (bütün yollar: sahib, təcili, adi; hava və kino şablon başlığıdır — keçilir):
//   a) Deterministik: başlıqda, qısa başlıqda və mətndə rəqəm və şişirtmə sözü (SISIRTME) yalnız sübutda (mənbə mətni, danışıq,
//      tərcümə) varsa qalır. Gemini lazım deyil.
//   b) Ayrıca yoxlama sorğusu (Gemini, kadrlarla): başlığın mövzusu kadrdakı hadisədirmi, hər iddia kadr/mənbə/danışıqla təsdiqlənirmi
//      (sitat sübutda olmalıdır). Keş YOXDUR — hər dəfə təzə hökm.
//   c) Keçməsə: yoxlayıcının sübutdan yazdığı yeni başlıq/qısa/mətn ən çox 2 dəfə yenidən yoxlanır. Yenə keçməsə — hərfi başlıq (kadrda
//      görünənin bir cümləsi, rəqəmsiz, şişirtməsiz). Sahibin elementi heç vaxt bu səbəbdən rədd edilmir (hərfi başlıqla gedir); başqası
//      saxlanılır (getmir).
//   d) Klip başqa xəbərin səhifəsindəndir və mövzu kadra uyğun deyil (2-ci hal): sahibin olmayan elementdə yenidən yazılmır — saxlanılır
//      (görüntü başqa xəbərindir; keçid isə bu xəbərə gedir).
//   e) Yoxlama sorğusu işləmir (kvota): sahibin elementi gözləyir (cəhd sayılmır), adi element 45 dəq sonra yenidən; təcili xəbər yalnız
//      deterministik yoxlama keçəndə gedir.
//   f) Bağ: hökm elementin nömrəsinə, klipin sha256-sına və başlıq/qısa/mətnin imzasına bağlıdır (xeber.json «dogrula»). Paylaşım
//      (sosial-video.cjs paylas) imza tutmasa, başqa elementin başlığıdırsa və ya qrammatika düzəlişindən sonra mətn mənaca dəyişibsə getmir.
"use strict";
const fs = require("fs"), path = require("path"), crypto = require("crypto"), { execFileSync } = require("child_process");

const clean = s => String(s ?? "").replace(/\s+/g, " ").trim();
const kicik = s => clean(s).toLocaleLowerCase("az").replace(/i̇/g, "i");
const HERF = "\\p{L}";
const soz = (k) => new RegExp(`(?<!${HERF})(?:${k})`, "u");
// Şişirtmə sözləri — sübutda yoxdursa başlığa, qısa başlığa və mətnə yazılmır. destek: sübutda axtarılan kök (yoxdursa re özü).
const SISIRTME = [
  { ad: "rekord", re: /rekord/u },
  { ad: "şok", re: soz("şok(?!olad)") },
  { ad: "dəhşət", re: /dəhşət/u },
  { ad: "ilk dəfə", re: /ilk dəfə/u, destek: /ilk dəfə|ilk kez|first time|впервые/u },
  { ad: "tarixi", re: soz(`tarixi(?!${HERF})|tarixin(?!${HERF}|də)|tarix(?:in)?ə düş|tarix yaz`), destek: /tarix|histor|истори|rekor/u },
  { ad: "ən …", re: soz("ən (?:böyük|güclü|yaxşı|pis|dəhşətli|sürətli|uzun|yüksək|gözəl|qorxulu|təhlükəli|bahalı|nəhəng|möhtəşəm|qəribə|maraqlı|inanılmaz|ağır|qanlı|çox baxılan)"),
    destek: null },
  { ad: "sensasiya", re: /sensasiya/u },
  { ad: "inanılmaz", re: /inanılmaz/u },
  { ad: "heyrətamiz", re: /heyrət/u },
  { ad: "misilsiz", re: /misilsiz|bənzərsiz|görünməmiş|eşidilməmiş/u },
  { ad: "möcüzə", re: /möcüz/u },
  { ad: "fantastik", re: /fantasti/u },
  { ad: "əfsanəvi", re: /əfsanəvi/u },
  { ad: "qorxunc", re: /qorxunc|vahiməli|sarsıdıcı/u },
  { ad: "faciə", re: /faciə/u },
  { ad: "qalmaqal", re: /qalmaqal|skandal/u },
  { ad: "nəhəng", re: soz("nəhəng") },
];
// Sübutda rəqəm sözlə yazıla bilər (az, tr, en, ru, pt, es).
const SAY_SOZ = { 1: "bir|one|один|um|uma|uno", 2: "iki|two|два|dois|duas|dos", 3: "üç|three|три|três|tres", 4: "dörd|dört|four|четыре|quatro|cuatro", 5: "beş|five|пять|cinco",
  6: "altı|six|шесть|seis", 7: "yeddi|yedi|seven|семь|sete|siete", 8: "səkkiz|sekiz|eight|восемь|oito|ocho", 9: "doqquz|dokuz|nine|девять|nove|nueve", 10: "on|ten|десять|dez|diez",
  100: "yüz|hundred|сто|cem|cien", 1000: "min|bin|thousand|тысяч|mil" };
const reqemler = s => [...String(s || "").matchAll(/(?<![\p{L}\d])\d+(?:[.,]\d+)*/gu)].map(m => m[0].replace(/(?<=\d)[.,](?=\d{3}(?!\d))/g, "").replace(",", "."));
function sozReqemleri(s) {
  const k = kicik(s), out = new Set();
  for (const [n, v] of Object.entries(SAY_SOZ)) if (new RegExp(`(?<!${HERF})(?:${v})(?!${HERF})`, "u").test(k)) out.add(String(n));
  return out;
}

// Elementin sübutu: mənbənin öz mətni (başlıq, xəbər mətni, paylaşım), klipin gəldiyi səhifənin başlığı, danışığın orijinalı və tərcüməsi.
// Bizim yazdığımız (title, text, qisa, izah — X yolundan başqa) sübut deyil.
function delil(x, { yazi = "", yaziDil = "" } = {}) {
  const esli = x?.esli;
  const menbe = [x?.menbeBasliq, x?.menbeMetn, x?.summary, typeof esli === "string" ? esli : esli?.metn, esli?.title, esli?.yazi, x?.sahibMetn]
    .map(clean).filter(Boolean);
  const klip = clean(x?.menbeVideo?.basliq);
  const tercume = (Array.isArray(x?.tercume?.seqmentler) ? x.tercume.seqmentler : []).map(s => clean(s?.az)).filter(Boolean).join(" ");
  return { menbe: [...new Set(menbe)], klip, yazi: clean(yazi).slice(0, 2500), yaziDil: yaziDil || x?.tercume?.dil || "", tercume };
}
const delilMetni = d => kicik([...d.menbe, d.klip, d.yazi, d.tercume].join(" \n "));

// a) Deterministik yoxlama: [{ sahe, sebeb }].
function yerliYoxla(o, d) {
  const ev = delilMetni(d), evReq = new Set([...reqemler(ev), ...sozReqemleri(ev)]), out = [];
  for (const sahe of ["title", "qisa", "text"]) {
    const s = kicik(o?.[sahe]);
    if (!s) continue;
    for (const h of SISIRTME) {
      const m = s.match(h.re);
      if (!m) continue;
      const dr = h.destek === null ? new RegExp(m[0].replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "u") : h.destek || h.re;
      if (!dr.test(ev)) out.push({ sahe, sebeb: `şişirtmə «${m[0]}» sübutda yoxdur` });
    }
    for (const r of reqemler(s)) {
      const n = r.replace(/\.0+$/, "");
      if (!evReq.has(r) && !evReq.has(n) && !evReq.has(r.replace(".", ","))) out.push({ sahe, sebeb: `rəqəm «${r}» sübutda yoxdur` });
    }
  }
  return out;
}

// Sitat sübutdadırmı: normallaşdırılmış alt sətir və ya sözlərin ≥ 70%-i (Whisper və boşluq fərqi).
function sitatVar(sitat, d) {
  const q = kicik(sitat).replace(/[«»"“”„'.,!?:;()…-]/g, " ").replace(/\s+/g, " ").trim();
  if (q.length < 3) return false;
  const ev = delilMetni(d).replace(/[«»"“”„'.,!?:;()…-]/g, " ").replace(/\s+/g, " ");
  if (ev.includes(q)) return true;
  const w = q.split(" ").filter(z => z.length > 2);
  if (!w.length) return false;
  return w.filter(z => ev.includes(z.slice(0, Math.max(3, z.length - 2)))).length / w.length >= 0.7;
}

const PROMPT = `Sən 8ulduz.az xəbər saytının baş redaktorusan və YALNIZ yoxlayırsan. Qısa şaquli videonun (Reels) başlığı, ekrandakı qısa
başlığı və paylaşım mətni videonun özünə və mənbəsinə tam uyğun olmalıdır — oxucunu aldadan başlıq saytı batırır.

Aşağıda: SÜBUT (mənbənin öz mətni, klipin gəldiyi səhifənin başlığı, videodakı danışığın orijinalı və tərcüməsi), YOXLANAN MƏTN (bizim
başlıq, qısa başlıq, mətn) və videonun kadrları. Kadrlar mənbənin öz görüntüsüdür (üstündə bizim yazımız yoxdur).

Qaydalar:
- "movzu_uygun": başlığın və qısa başlığın ƏSAS MÖVZUSU (kim, nə baş verir) kadrlarda görünən əsas hadisədirmi. Danışıqda keçən ikinci
  dərəcəli söz (şərhçinin sözü, səhv eşidilmiş söz) başlığın mövzusu ola bilməz. Kadrda bir oyunun konkret anı (bir qol) varsa, başlıq isə
  turnirin statistikası, rekordu, başqa matç və ya başqa hadisə haqqındadırsa — false. Kadrda polis təqibi/qəza var, başlıq «qonşular»
  haqqındadırsa — false.
- "iddialar": yoxlanan mətndəki HƏR fakt iddiası (kim, nə, harada, nə vaxt, neçə, «rekord», «ilk dəfə», «tarixi», «ən …», nəticə, səbəb)
  ayrıca sətir: {"iddia", "harada": "basliq"|"qisa"|"metn", "destek": "kadr"|"menbe"|"danisiq"|"yox", "sitat"}. "menbe"/"danisiq" üçün
  "sitat" SÜBUTDAN hərfi parçadır (dəyişmədən köçür). Kadrda görünməyən və sübutda yazılmayan iddia — "yox". Şişirtmə (rekord, şok,
  dəhşət, tarixi, ilk dəfə, ən böyük…) yalnız sübut eyni sözü deyirsə təsdiqlənir. Klipin kadrları başqa hadisədirsə, mənbə mətnindəki
  fakt kadr haqqında iddia kimi təsdiqlənmir.
- "kadrda": kadrlarda görünənin bir hərfi cümləsi (azərbaycanca, 40–110 simvol, xəbər üslubunda, feillə bitir, rəqəmsiz, şişirtməsiz,
  yer və ad yalnız sübutda açıq yazılıbsa).
- "faktlar": təsdiqlənmiş faktlar (azərbaycanca, hər biri bir qısa cümlə).
- "basliq", "qisa", "metn": "kecdi" false olanda YALNIZ təsdiqlənmiş faktlardan və kadrda görünəndən yeni variant: başlıq 40–110 simvol,
  feillə bitən tam cümlə; qısa başlıq 18–34 simvol, tam sözlər, sonda nöqtə yox; mətn üçün kifayət qədər təsdiqlənmiş fakt varsa 3 tam cümlə və ən azı 180 simvol yaz. Fakt azdırsa mətni süni uzatma. Şişirtmə, sübutda olmayan rəqəm,
  yer, ad, hadisə YOXDUR. Mövzu kadrdakı əsas hadisədir. Düzgün, tam azərbaycan dili (türkcə söz yox).
- "kecdi": movzu_uygun true və heç bir iddia "yox" deyilsə true.
- "sebeb": keçmirsə bir qısa cümlə (azərbaycanca).
Yalnız JSON qaytar: {"movzu_uygun":bool,"kecdi":bool,"sebeb":"","kadrda":"","iddialar":[],"faktlar":[],"basliq":"","qisa":"","metn":""}`;

function promptOf(o, d, { kadrSay = 0, basqaKlip = "" } = {}) {
  const sub = [
    d.menbe.length ? `Mənbənin mətni:\n${d.menbe.map(s => `- ${s.slice(0, 1500)}`).join("\n")}` : "Mənbənin mətni: yoxdur",
    d.klip ? `Klipin gəldiyi səhifənin başlığı: ${d.klip}` : "",
    basqaKlip ? `DİQQƏT: klip başqa xəbərin səhifəsindəndir (${basqaKlip}) — başlıq kadrdakı hadisəni deməlidir.` : "",
    d.yazi ? `Videodakı danışıq (orijinal${d.yaziDil ? `, ${d.yaziDil}` : ""}, avtomatik yazı — səhv eşidilmiş söz ola bilər): ${d.yazi}` : "Videodakı danışıq: yoxdur",
    d.tercume ? `Danışığın tərcüməsi (avtomatik, səhv ola bilər): ${d.tercume.slice(0, 1500)}` : "",
  ].filter(Boolean).join("\n");
  return `${PROMPT}\n\nSÜBUT:\n${sub}\n\nYOXLANAN MƏTN:\nBaşlıq: ${clean(o.title)}\nQısa başlıq: ${clean(o.qisa) || "(yoxdur — başlığın özü)"}\nMətn: ${clean(o.text)}\n\nKadrlar: ${kadrSay || "yoxdur (yalnız mətnlə yoxla; mövzu üçün mənbəyə bax)"}`;
}

// Yoxlayıcının hökmü kodda da sınanır: iddia «yox» və ya sitatı sübutda olmayan «menbe/danisiq» — keçmir.
function hokm(j, o, d) {
  if (!j || typeof j !== "object") return { kecdi: false, sebeb: "yoxlayıcının cavabı yoxdur" };
  const sebeb = [];
  if (j.movzu_uygun === false) sebeb.push(`mövzu kadra uyğun deyil${clean(j.sebeb) ? ` (${clean(j.sebeb).slice(0, 160)})` : ""}`);
  for (const i of Array.isArray(j.iddialar) ? j.iddialar : []) {
    const ds = String(i?.destek || "").toLowerCase();
    if (ds === "yox" || !ds) sebeb.push(`təsdiqlənməyən iddia: «${clean(i?.iddia).slice(0, 100)}»`);
    else if ((ds === "menbe" || ds === "danisiq") && !sitatVar(i?.sitat, d)) sebeb.push(`iddianın sitatı sübutda yoxdur: «${clean(i?.iddia).slice(0, 100)}»`);
  }
  if (j.kecdi === false && !sebeb.length) sebeb.push(clean(j.sebeb) || "yoxlayıcı keçirmədi");
  for (const y of yerliYoxla(o, d)) sebeb.push(`${y.sahe}: ${y.sebeb}`);
  return { kecdi: !sebeb.length, sebeb: sebeb.slice(0, 4).join("; "), movzu: j.movzu_uygun !== false };
}

// Kadrlar: klipin özündən (bizim yazı yoxdur), yoxdursa xəbərin şəkillərindən. Ən çox KADR_MAX.
const KADR_MAX = 8;
function kadrlarOf(x, dir, { deps = {} } = {}) {
  const fayl = x?.menbeVideo?.file ? path.join(dir, x.menbeVideo.file) : "";
  if (fayl && fs.existsSync(fayl)) {
    try {
      const jpg = (deps.kadrlar || require("./video-menbe.cjs").kadrlar)(fayl) || [];
      if (jpg.length <= KADR_MAX) return jpg;
      return Array.from({ length: KADR_MAX }, (_, i) => jpg[Math.round(i * (jpg.length - 1) / (KADR_MAX - 1))]);
    } catch { return []; }
  }
  const sek = (Array.isArray(x?.sekiller) ? x.sekiller : []).map(s => path.join(dir, typeof s === "string" ? s : s?.file || "")).filter(f => f && fs.existsSync(f)).slice(0, KADR_MAX);
  return sek.map(f => { try { return (deps.run || ((c, a) => execFileSync(c, a, { maxBuffer: 16 << 20, timeout: 30000 })))("ffmpeg", ["-hide_banner", "-loglevel", "error", "-i", f, "-frames:v", "1", "-vf", "scale=512:-2", "-q:v", "5", "-f", "image2pipe", "-c:v", "mjpeg", "pipe:1"]); } catch { return null; } }).filter(b => b && b.length);
}
const sha = b => crypto.createHash("sha256").update(b).digest("hex");
function klipIzi(x, dir) {
  const fayl = x?.menbeVideo?.file ? path.join(dir, x.menbeVideo.file) : "";
  try { return fayl && fs.existsSync(fayl) ? sha(fs.readFileSync(fayl)) : `url:${clean(x?.menbeVideo?.url) || "yox"}`; } catch { return "yox"; }
}
const imzaOf = (id, hash, o) => sha([String(id), hash, clean(o.title), clean(o.qisa), clean(o.text)].join("\u0001"));

// Klip elementin öz mənbəsindəndir? (xəbər yolunda görüntü hadisə qrupunun başqa saytından ola bilər — 2-ci hal.)
function basqaKlip(x) {
  const s = clean(x?.menbeVideo?.sehife);
  if (!s || !x?.sourceUrl || x.sahib) return "";
  if ((x.tur || "xeber") !== "xeber") return "";
  return s !== clean(x.sourceUrl) ? `${x.menbeVideo.kredit || "başqa sayt"}: ${clean(x.menbeVideo.basliq) || s}` : "";
}

// Hərfi başlıq: yoxlayıcının «kadrda» cümləsi (və ya təsdiqlənmiş ilk fakt), deterministik yoxlamadan keçməlidir.
function herfi(j, d, { qisalt = null } = {}) {
  for (const c of [j?.kadrda, ...(Array.isArray(j?.faktlar) ? j.faktlar : [])].map(clean).filter(Boolean)) {
    const title = c.replace(/[.!…]+$/, "");
    if (title.length < 20 || title.length > 140) continue;
    const text = [c.endsWith(".") ? c : `${c}.`, ...(Array.isArray(j?.faktlar) ? j.faktlar : []).map(clean).filter(z => z && z !== c && !yerliYoxla({ text: z }, d).length).slice(0, 2)].join(" ");
    const qisa = qisalt ? qisalt(title) : "";
    const o = { title, qisa: qisa && qisa !== title ? qisa : "", text };
    if (!yerliYoxla(o, d).length) return o;
  }
  return null;
}

const KECILIR = new Set(["hava", "kino"]);
const acik = (env = process.env) => env.VIDEO_DOGRULA === "1";

// Qapının özü: x (xeber.json) → { ok, x?: düzəldilmiş sahələr, yol, sebeb } | { saxla: səbəb } | { gozle: səbəb }.
async function yoxla(x, { dir, env = process.env, fetch: f = globalThis.fetch, log = console.log, deps = {} } = {}) {
  if (!x || KECILIR.has(x.tur)) return { ok: true, yol: "keçilir", sebeb: `${x?.tur} — şablon başlığı` };
  const sahib = Boolean(x.sahib), tecili = Boolean(x.tecili);
  const fayl = x?.menbeVideo?.file ? path.join(dir, x.menbeVideo.file) : "";
  let y = null;
  if (fayl && fs.existsSync(fayl) && env.VIDEO_YAZI !== "0" && (deps.yaz || env.YAZI_KES_FAYL)) {
    try { y = (deps.yaz || require("./video-yazi.cjs").yaz)(fayl, { env, log: () => {} }); } catch { y = null; }
  }
  const d = delil(x, { yazi: y ? require("./video-yazi.cjs").metn(y) : "", yaziDil: y?.dil || "" });
  const jpg = kadrlarOf(x, dir, { deps });
  const bk = basqaKlip(x);
  // Təcili element: Gemini yoxlaması TECILI_DOGRULA_MS (30 s) ərzində gəlməzsə dəqiqlərlə gözlənmir — deterministik yoxlama + mühafizəkar hərfi başlıq.
  const sor0 = deps.sor || (async (prompt, kadr) => require("./video-menbe.cjs").kadrSor(prompt, kadr, { env, fetch: f, log, qadaga: false }));
  const tezMs = tecili ? Number(env.TECILI_DOGRULA_MS) || 30000 : 0;
  const sor = tezMs ? async (prompt, kadr) => { let tm; try { return await Promise.race([sor0(prompt, kadr), new Promise(r => { tm = setTimeout(() => r({ yox: `vaxt aşımı ${Math.round(tezMs / 1000)} s` }), tezMs); })]); } finally { clearTimeout(tm); } } : sor0;
  const sonK = tecili ? 1 : 2;   // təcili: ən çox bir yenidən yazma
  const qisalt = deps.qisalt || (t => { try { return require("./video-xeber.cjs").basliqQisalt(t) || ""; } catch { return ""; } });
  let o = { title: clean(x.title), qisa: clean(x.qisa), text: clean(x.text) };
  const yerli = yerliYoxla(o, d);
  let son = null;
  for (let k = 0; k <= sonK; k++) {
    const r = await sor(promptOf(o, d, { kadrSay: jpg.length, basqaKlip: bk }), jpg);
    if (!r || r.yox) {
      const sebeb = `başlığın yoxlama sorğusu işləmədi (${r?.yox || "cavab yoxdur"})`;
      if (k > 0 && son?.j && sahib) break;   // yenidən yazılmışın yoxlaması alınmadı — sahibə hərfi başlıq
      if (tecili && !sahib && k === 0 && !yerli.length) return { ok: true, yol: "təcili (yalnız deterministik)", sebeb, o, d };
      // Yenidən yazılmışın yoxlaması gəlmədi: mühafizəkar hərfi başlıq (yoxlayıcının «kadrda» cümləsi, deterministik yoxlamadan keçən) — gözləmək yox.
      if (tecili && !sahib && k > 0 && son?.j) { const hf0 = herfi(son.j, d, { qisalt }); if (hf0) return { ok: true, yol: "təcili hərfi başlıq (yoxlama vaxtında gəlmədi)", sebeb, o: hf0, d, j: son.j, evvel: { title: clean(x.title), qisa: clean(x.qisa), text: clean(x.text) } }; }
      return { gozle: `${sebeb}${yerli.length ? `; ${yerli.map(z => `${z.sahe}: ${z.sebeb}`).join("; ")}` : ""}` };
    }
    const h = hokm(r.j, o, d);
    son = { j: r.j, h };
    if (h.kecdi) return { ok: true, yol: k ? `yenidən yazıldı (${k})` : "keçdi", sebeb: "", o, d, j: r.j, evvel: k ? { title: clean(x.title), qisa: clean(x.qisa), text: clean(x.text) } : null };
    log(`video: başlığın dəqiqliyi — keçmədi (${k + 1}): ${h.sebeb} — «${o.title}»${o.qisa ? ` / «${o.qisa}»` : ""}`);
    // Klip başqa xəbərindir və mövzu tutmur: sahibin olmayan elementdə yenidən yazılmır (görüntü bu xəbərin deyil).
    if (bk && !h.movzu) return { saxla: `görüntü başqa xəbərdəndir (${bk}) və başlığın mövzusunu göstərmir: ${h.sebeb}` };
    const yeni = { title: clean(r.j?.basliq), qisa: clean(r.j?.qisa), text: clean(r.j?.metn) };
    if (!yeni.title || !yeni.text || k === sonK) break;
    if (yeni.qisa && yeni.qisa.length > 40) yeni.qisa = "";
    o = yeni;
  }
  const hf = herfi(son?.j, d, { qisalt });
  if (sahib && hf) return { ok: true, yol: "hərfi başlıq (sahibin elementi rədd edilmir)", sebeb: son?.h?.sebeb || "", o: hf, d, j: son?.j, evvel: { title: clean(x.title), qisa: clean(x.qisa), text: clean(x.text) } };
  if (sahib) return { gozle: `başlıq təsdiqlənmədi və hərfi başlıq qurulmadı (${son?.h?.sebeb || "?"}) — sahibin elementi gözləyir` };
  return { saxla: `başlıq təsdiqlənmədi (${son?.h?.sebeb || "?"})` };
}

// Nəticəni xeber.json-a yazır (bağ: nömrə + klip izi + imza).
function yaz(xf, x, r, dir) {
  const j = JSON.parse(fs.readFileSync(xf, "utf8"));
  if (r.o) { j.title = r.o.title; j.text = r.o.text; if (r.o.qisa) j.qisa = r.o.qisa; else delete j.qisa; }
  const hash = klipIzi(j, dir);
  const metn = { title: clean(j.title), qisa: clean(j.qisa), text: clean(j.text) };
  j.dogrula = { id: String(j.id), klip: hash, ...(clean(j?.menbeVideo?.url) ? { url: clean(j.menbeVideo.url) } : {}), imza: imzaOf(j.id, hash, metn), metn, yol: r.yol, t: Math.floor(Date.now() / 1000),
    ...(r.evvel ? { evvel: r.evvel } : {}), ...(r.sebeb ? { sebeb: String(r.sebeb).slice(0, 300) } : {}),
    sub: { req: [...new Set([...reqemler(delilMetni(r.d || delil(j))), ...sozReqemleri(delilMetni(r.d || delil(j)))])].slice(0, 200),
      sis: SISIRTME.filter(h => (h.destek || h.re).test?.(delilMetni(r.d || delil(j)))).map(h => h.ad) } };
  fs.writeFileSync(xf, JSON.stringify(j, null, 1));
  return j;
}

// Paylaşımdan əvvəl bağ: xeber.json-un «dogrula»-sı bu elementindir, klip eynidir, mətn yoxlanan mətndir (və ya yalnız şəkilçi düzəlişi).
const kok = s => kicik(s).replace(/[^\p{L}\d\s]/gu, " ").split(/\s+/).filter(w => w.length > 1).map(w => w.slice(0, 4));
function oxsar(a, b) {
  const A = kok(a), B = kok(b);
  if (!A.length && !B.length) return 1;
  const m = new Map(); for (const w of A) m.set(w, (m.get(w) || 0) + 1);
  let ortaq = 0; for (const w of B) if (m.get(w)) { ortaq++; m.set(w, m.get(w) - 1); }
  return ortaq / Math.max(A.length, B.length);
}
function bagYoxla(x, dir) {
  const g = x?.dogrula;
  if (!g) return "başlığın dəqiqliyi yoxlanmayıb (xeber.json «dogrula» yoxdur)";
  if (String(g.id) !== String(x.id)) return `başlığın hökmü başqa elementindir (${g.id} ≠ ${x.id})`;
  const v = g.metn || {};
  if (imzaOf(g.id, g.klip, v) !== g.imza) return "hökmün imzası pozulub";
  if (g.url && clean(x?.menbeVideo?.url) && clean(x.menbeVideo.url) !== g.url) return "klip yoxlanandan sonra dəyişib (ünvan tutmur)";
  const hash = klipIzi(x, dir);
  if (!String(hash).startsWith("url:") && hash !== "yox" && !String(g.klip).startsWith("url:") && hash !== g.klip) return "klip yoxlanandan sonra dəyişib (media izi tutmur)";
  // Yoxlanandan sonrakı dəyişiklik (qrammatika düzəlişi): mənası eyni qalmalı, yeni rəqəm və şişirtmə olmamalıdır.
  for (const k of ["title", "qisa", "text"]) {
    const cur = clean(x[k]), ver = clean(v[k]);
    if (cur === ver || !cur) continue;
    const esas = ver || clean(v.title);
    if (oxsar(esas, cur) < (ver ? 0.75 : 0.5)) return `${k} yoxlanandan sonra mənaca dəyişib («${esas.slice(0, 80)}» → «${cur.slice(0, 80)}»)`;
    const yeni = reqemler(cur).filter(r => !reqemler(`${v.title} ${v.qisa} ${v.text}`).includes(r));
    if (yeni.length) return `${k}-ə yoxlanandan sonra yeni rəqəm yazılıb (${yeni.join(", ")})`;
    const evvel = kicik(`${v.title} ${v.qisa} ${v.text}`), sis = SISIRTME.filter(h => h.re.test(kicik(cur)) && !h.re.test(evvel)).map(h => h.ad);
    if (sis.length) return `${k}-ə yoxlanandan sonra şişirtmə yazılıb (${sis.join(", ")})`;
  }
  return "";
}

module.exports = { SISIRTME, PROMPT, KADR_MAX, clean, reqemler, sozReqemleri, delil, delilMetni, yerliYoxla, sitatVar, promptOf, hokm, kadrlarOf, klipIzi, imzaOf, basqaKlip, herfi, acik, yoxla, yaz, bagYoxla, oxsar };
