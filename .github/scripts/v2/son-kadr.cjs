"use strict";
const fs = require("node:fs"), path = require("node:path"), os = require("node:os");
const { randomUUID } = require("node:crypto");
const { spawnSync } = require("node:child_process");
const MD = require("./media.cjs"), Y = require("./yoxla.cjs");

// 540×960-a gətirilmiş kadrda y=690…799. Loqo y=696-da başlayır,
// gediş xətti y=807-dədir və ağ başlıq üçün sübut sayılmır.
const EN = 460, H = 110, BAYT = EN * H * 3;
function blokVar(rgb) {
  if (rgb.length !== BAYT) return false;
  let sekkiz = 0, ulduz = 0, az = 0, nisan = 0, ag = 0, setir = 0;
  for (let y = 6; y < H; y++) {
    let kecid = 0, evvelAg = false;
    for (let x = 28; x < EN; x++) {
      const i = (y * EN + x) * 3, r = rgb[i], g = rgb[i + 1], b = rgb[i + 2];
      const beyaz = Math.min(r,g,b) > 180 && Math.max(r,g,b) - Math.min(r,g,b) < 60;
      if (y < 28) {
        const narinci = r > 150 && g > 80 && r - g > 20 && g - b > 35;
        if (x >= 30 && x < 45 && beyaz) sekkiz++;
        if (x >= 45 && x < 109 && narinci) ulduz++;
        if (x >= 109 && x < 137 && beyaz) az++;
        if (x >= 146 && x < 218 && narinci) nisan++;
      } else if (y >= 33) {
        // Ağ səth və ya düz xətt hərflərin arasındakı boşluqları vermir.
        if (beyaz) { ag++; if (!evvelAg) kecid++; }
        evvelAg = beyaz;
      }
    }
    if (kecid >= 3) setir++;
  }
  return sekkiz >= 40 && ulduz >= 105 && az >= 40 && nisan >= 600 && ag >= 130 && setir >= 5;
}

// Bütün JPEG-lər bir prosesdə açılır. Fayl adları FFmpeg-ə ötürülmür,
// giriş yalnız məhdud ölçülü JPEG baytlarıdır. Oxunmayan kadr da rəddir.
function bloklarVar(kadrlar, run = spawnSync, xeta = () => {}) {
  if (!kadrlar.length || kadrlar.length > 6) return false;
  const data = [];
  for (const f of kadrlar) {
    const st = fs.statSync(f);
    if (!st.isFile() || st.size < 4 || st.size > 4 * 1024 * 1024) return false;
    const jpg = fs.readFileSync(f);
    if (jpg.readUInt16BE(0) !== 0xffd8 || jpg.readUInt16BE(jpg.length-2) !== 0xffd9) return false;
    data.push(jpg);
  }
  const n = data.length, uzunluq = n * BAYT;
  // Böyük JPEG-ləri stdin-ə yazarkən eyni anda RGB çıxışını gözləmək bəzi
  // mühitlərdə ilişir. Anonim faylın deskriptorunu birbaşa stdin kimi ver.
  const yol = path.join(os.tmpdir(), `8u-kadr-${randomUUID()}.mjpeg`);
  const fd = fs.openSync(yol, "wx+", 0o600);
  let r;
  try {
    fs.unlinkSync(yol);
    let pos = 0;
    for (const jpg of data) {
      // Mövqeyi açıq göstəririk ki, oxu göstəricisi 0-da qalsın.
      if (fs.writeSync(fd, jpg, 0, jpg.length, pos) !== jpg.length) return false;
      pos += jpg.length;
    }
    r = run("ffmpeg", ["-nostdin","-v","error","-xerror","-filter_threads","1","-f","mjpeg","-threads:v","1","-i","pipe:0",
      "-vf",`scale=540:960,crop=${EN}:${H}:0:690`,"-frames:v",String(n),"-vsync","0","-threads:v","1","-f","rawvideo","-pix_fmt","rgb24","pipe:1"],
      { stdio:[fd,"pipe","pipe"], timeout:15000, killSignal:"SIGKILL", maxBuffer:uzunluq + 65536 });
  } finally { fs.closeSync(fd); }
  if (r.status !== 0 || r.stdout?.length !== uzunluq) {
    xeta(`son kadrlar açıla bilmədi (FFmpeg ${r.error?.code || r.signal || r.status}, ${r.stdout?.length || 0}/${uzunluq} bayt)`);
    return false;
  }
  return data.every((_, i) => blokVar(r.stdout.subarray(i * BAYT, (i+1) * BAYT)));
}

// Mənbəni tapmaqla iş bitmir. Montajdan çıxan faylın özündə yoxla.
// Keşdə əvvəlki versiyadan qalan təsdiqli montaj da bu yoxlamadan keçməlidir.
async function yoxla(file, { env, log, f, opts, menbe }) {
  try {
    const kadrlar = (opts.kadrlar || MD.kadrlar)(file, path.join(path.dirname(file), "son-kadr"));
    if (kadrlar.length < 3) return "son kadrlar oxunmadı";
    let sebeb = "";
    const gorunur = opts.bloklarVar ? opts.bloklarVar(kadrlar) : bloklarVar(kadrlar, spawnSync, s => { sebeb = s; });
    if (!gorunur) return sebeb || "8ulduz.az loqosu, sayt nişanı və ya ağ başlıq bütün kadrlarda görünmür";
    const cavab = await (opts.sorgu || Y.sorgu)(Y.ORTUK_YOXLA, kadrlar, { env, fetch:f, log, gemini:opts.gemini });
    if (cavab?.yad === false && cavab.blok === true) return "";
    if (cavab?.yad === true) return "mənbənin loqosu və ya yazısı montajda qalıb";
    if (cavab?.yad === false) return "8ulduz.az başlığı və aşağı blok təsdiqlənmədi";
    // Xidmət cavabsız qalanda yalnız əvvəlcədən baxılmış, yad qrafikası
    // olmayan konkret orijinal və altı yoxlanmış son kadr sübut ola bilər.
    // Modelin mənfi və ya natamam hökmü bu yolla keçmir.
    if (cavab == null && kadrlar.length === 6 && menbe) {
      const emr = require("./sahib.cjs").faylEmri(menbe.sec,env);
      if (emr?.saheler?.temiz === true && Array.isArray(emr.saheler.ortuk) && !emr.saheler.ortuk.length &&
          emr.basliq && menbe.sec.title === emr.basliq && MD.hash(menbe.file) === emr.sha256) return "";
    }
    if (cavab != null) return "Kadr cavabı natamamdır";
  } catch (e) { return Y.kadrXetasi(e); }
  return "mənbə örtüyü yoxlanmadı";
}
module.exports = { yoxla, blokVar, bloklarVar };
