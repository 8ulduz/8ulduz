"use strict";
// Montajdan əvvəlki görüntü. Kənar loqoları və aşağı altyazı zolağını müqayisəyə salmırıq.
const { spawnSync } = require("node:child_process");
const { resolve } = require("node:path");
const { statSync } = require("node:fs");
const FPS = 4, SAY = 60, SAHE = 4 * 3, MIN = 12, NOV = "v1.";

function iz(file, { run = spawnSync } = {}) {
  try {
    if (typeof file !== "string" || !file || /^(?:[a-z]+:\/\/|[\\/]{2})/i.test(file) || !statSync(file).isFile()) return "";
    const r = run("ffmpeg", ["-nostdin", "-v", "error", "-protocol_whitelist", "file,pipe", "-threads", "2",
      "-i", resolve(file), "-map", "0:v:0", "-an", "-sn", "-dn",
      "-vf", `fps=${FPS},crop=iw*0.72:ih*0.66:iw*0.14:ih*0.12,scale=4:3:flags=area,format=gray`,
      "-frames:v", String(SAY), "-f", "rawvideo", "pipe:1"],
    { timeout: 6000, maxBuffer: 65536, windowsHide: true });
    const b = r.stdout;
    if (r.status !== 0 || !Buffer.isBuffer(b) || b.length < MIN * SAHE || b.length > SAY * SAHE || b.length % SAHE) return "";
    return NOV + b.toString("base64url");
  } catch { return ""; }
}

function oxu(s) {
  if (typeof s !== "string" || !s.startsWith(NOV)) return null;
  const kod = s.slice(NOV.length);
  if (kod.length < MIN * 16 || kod.length > SAY * 16 || kod.length % 16 || /[^A-Za-z0-9_-]/.test(kod)) return null;
  return Buffer.from(kod, "base64url");
}

// İki kadr arasındakı dəyişmənin həm yeri, həm istiqaməti uyğun gəlməlidir.
// Studiyanın, aparıcının və fonun təkcə oxşarlığı təkrar üçün kifayət etmir.
function uygun(a, b, gecikme) {
  const n = Math.min(a.length / SAHE - Math.ceil(gecikme), b.length / SAHE);
  const bas = Math.floor(gecikme) * SAHE, ara = !Number.isInteger(gecikme);
  let uygunKadr = 0, hereket = 0, oxsar = 0;
  for (let f = 0; f < n; f++) {
    let ferq = 0, aa = 0, bb = 0, ab = 0;
    for (let k = 0; k < SAHE; k++) {
      const j = f * SAHE + k, i = bas + j;
      // Kəsim nümunələr arasına düşübsə yarım addım (125 ms) aralıq qiymətini sına.
      const indi = ara ? (a[i] + a[i+SAHE]) / 2 : a[i];
      ferq += Math.abs(indi - b[j]);
      if (f < 2) continue;
      const evvel = ara ? (a[i-2*SAHE] + a[i-SAHE]) / 2 : a[i-2*SAHE];
      const x = indi - evvel, y = b[j] - b[j-2*SAHE];
      aa += x*x; bb += y*y; ab += x*y;
    }
    if (ferq <= 18 * SAHE) uygunKadr++;
    if (f + 1 - uygunKadr > n * 0.15) return false;
    if (Math.max(aa, bb) < 32) continue;
    hereket++;
    if (Math.min(aa, bb) >= 12 && ab > 0.68 * Math.sqrt(aa * bb)) oxsar++;
  }
  return uygunKadr >= n * 0.85 && oxsar >= Math.max(6, (n-2)*0.3, hereket*0.72);
}

function eyni(izA, izB) {
  const a = oxu(izA), b = oxu(izB);
  if (!a || !b) return false;
  const na = a.length / SAHE, nb = b.length / SAHE;
  const min = Math.max(MIN, Math.ceil(Math.min(na, nb) * 0.6));
  // Eyni müsahibənin əvvəli kəsilə bilər. Bütün uyğun kadrlar eyni vaxt fərqində olmalıdır.
  for (let d = 0; d <= Math.max(na, nb) - min; d += 0.5) {
    if (d <= na - min && uygun(a, b, d)) return true;
    if (d && d <= nb - min && uygun(b, a, d)) return true;
  }
  return false;
}

module.exports = { iz, eyni };
