"use strict";
// Qeyri-Azərbaycan video (hava və sahibin növbəsi istisna) sahibin botuna gedir. Təsdiqdən sonra paylaşılır.
const fs = require("fs"), crypto = require("crypto");
const Q = require("./qayda.cjs");
const MV = require("./movzu.cjs"), GI = require("./goruntu-izi.cjs");
const YOL = ".github/video-v2-tesdiq.json";
function tokenOf(id) { return crypto.createHash("sha1").update(String(id)).digest("hex").slice(0, 12); }
const { duymə } = require("./duyme.cjs");
// Bir cavabsız video bütün növbəni 30 dəqiqə (bəzən 6 saat) saxlamasın.
// Ardıcıl cavab gəlsə də sahibə bir anda bir neçə önbaxış göndərmirik.
const GOZLEYEN_MAX = 4, TEKLIF_ARA_MS = 3 * 60e3;
// Eyni material başqa kanalda fərqli nömrə və kodlaşma ilə gəlir.
// Açıq növbədə şəxsi mətn, video ünvanı və Telegram faylı saxlanmır.
function basliqIzi(title) {
  if (!title) return "";
  const ad = Q.linksiz(title).normalize("NFC").toLocaleLowerCase("az").replace(/[^\p{L}\p{N}]+/gu," ").trim();
  return Q.deqiqBasliq(ad,ad) ? crypto.createHash("sha256").update(ad).digest("hex") : "";
}
function izler(x) {
  const iz = {};
  if (["ses","yazi"].includes(x.tercumeNovu)) iz.tercumeNovu=x.tercumeNovu;
  if (x.tercumeNovu==="yazi" && ["vaxt","səs","söz","son","sintez"].includes(x.sesSebeb)) iz.sesSebeb=x.sesSebeb;
  for (const k of ["hash","goruntuIzi","nitqIzi","_avtoId"])
    if (typeof x[k] === "string" && x[k]) iz[k] = x[k];
  const ad = /^[a-f0-9]{64}$/.test(x.basliqIzi) ? x.basliqIzi : basliqIzi(x.title);
  if (ad) iz.basliqIzi = ad;
  return iz;
}
function eyni(g, x) {
  if (!g || !x) return false;
  const id = v => String(v || "");
  if ([g.id,g._avtoId].some(k => k && (id(k) === id(x.id) || id(k) === id(x._avtoId)))) return true;
  if (g.hash && g.hash === x.hash) return true;
  if (g.nitqIzi && x.nitqIzi && MV.eyniNitq(g.nitqIzi,x.nitqIzi)) return true;
  if (g.goruntuIzi && x.goruntuIzi && GI.eyni(g.goruntuIzi,x.goruntuIzi)) return true;
  // Ayrı şəxsi tapşırıq təkcə oxşar başlığa görə nə dayansın,
  // nə də başqa videonun cavabsız önbaxışını növbədən çıxarsın.
  if (x.sahib || g.sahib) return false;
  const ad = g.basliqIzi || basliqIzi(g.title);
  return Boolean(ad && ad === (x.basliqIzi || basliqIzi(x.title)));
}
// «Yenidən paylaş» əmri başqa göndərişin yalnız öz hesablarına aid növbəsini
// gözləyir. YouTube növbəsi qalan videonun əmri hər dövrədə hazırlanıb atılırdı.
function gozleyen(state, now, x) {
  const nets = x?._berpa?.nets;
  return state.gozle?.find(g => g.until > now && eyni(g,x) &&
    !(nets && g.id !== x.id && !Q.paketHesab(g).some(n => nets.includes(n)))) || null;
}
function yerVar(state, now, x) {
  const baxisa = (state.gozle || []).filter(g => !g.sahib && !g.yalnizTikTok && g.until > now);
  if (baxisa.filter(g => !g.q).length >= GOZLEYEN_MAX) return false;
  if (x && gozleyen(state, now, x)) return false;
  return ![...baxisa, ...(state.teklifler || [])].some(g => now - g.t < TEKLIF_ARA_MS);
}
function metn(x, now = Date.now(), emr = false) {
  const bas = String(x.title || "").slice(0, 180);
  const menbe = String(x.source || x.hesab || x.link || "").slice(0, 120);
  if (emr) return `Təsdiq gözləyir.\n${bas}\nMənbə: ${menbe}\nTəsdiq etsəniz, video bütün aktiv hesablar üçün növbəyə düşəcək.\n8U2#${tokenOf(x.id)}`;
  const saniye = Q.tesdiqSan(x), son = Q.baku(now + saniye * 1000);
  const muddet = saniye % 3600 ? saniye / 60 + " dəqiqə" : saniye / 3600 + " saat";
  const vaxt = [Math.floor(son.min / 60), son.min % 60].map(n => String(n).padStart(2, "0")).join(":");
  return `Təsdiq gözləyir.\n${bas}\nMənbə: ${menbe}\nCavab üçün ${muddet} vaxt var (Bakı vaxtı ilə ${son.day} ${vaxt}).\n8U2#${tokenOf(x.id)}`;
}
function klaviatura(id) {
  const t = tokenOf(id);
  return { inline_keyboard: [[{ text: "Təsdiq", callback_data: `v2t:${t}` }, { text: "Rədd", callback_data: `v2r:${t}` }],
    [{ text: "✏️ Başlığı dəyiş", callback_data: `v2b:${t}` }]] };
}
function forma(fields, file) {
  const b = `----v2${Date.now()}`;
  const parts = [];
  for (const [k, v] of Object.entries(fields)) parts.push(Buffer.from(`--${b}\r\nContent-Disposition: form-data; name="${k}"\r\n\r\n${v}\r\n`));
  parts.push(Buffer.from(`--${b}\r\nContent-Disposition: form-data; name="video"; filename="video.mp4"\r\nContent-Type: video/mp4\r\n\r\n`));
  parts.push(fs.readFileSync(file));
  parts.push(Buffer.from(`\r\n--${b}--\r\n`));
  return { body: Buffer.concat(parts), boundary: b };
}
async function gonder(env, file, x, f = globalThis.fetch) {
  // Avtomatik paylaşım və artıq verilmiş qərar sahibə önbaxış kimi qayıtmır.
  if (!x?.id || x.tesdiqli || Q.avtomatik(x)) return false;
  const chat = String(env.SAHIB_TELEGRAM || "").trim();
  if (!/^[1-9]\d{0,19}$/.test(chat) || !env.TELEGRAM_BOT_TOKEN || !file || !fs.existsSync(file)) return false;
  const { body, boundary } = forma({
    chat_id: chat,
    caption: metn(x,Date.now(),true).slice(0, 1000),
    reply_markup: JSON.stringify(klaviatura(x.id)),
  }, file);
  try {
    const r = await f(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/sendVideo`, {
      method: "POST",
      headers: { "content-type": `multipart/form-data; boundary=${boundary}` },
      body, signal: AbortSignal.timeout(20000),
    });
    const j = await r.json().catch(() => ({}));
    return j?.ok && j.result?.video?.file_id && String(j.result?.chat?.id) === chat && j.result?.message_id ? j.result.message_id : 0;
  } catch { return 0; }
}
const unvan = repo => `https://api.github.com/repos/${repo}/contents/${YOL}`;
const basliqlar = token => ({ authorization: `Bearer ${token}`, accept: "application/vnd.github+json", "user-agent": "8ulduz-video-v2" });
async function jurnal(repo, token, f) {
  try {
    const r = await f(unvan(repo) + "?ref=video-v2-durum", { headers: basliqlar(token), signal: AbortSignal.timeout(4000) });
    if (r?.status === 404) return { list: [] };
    if (!r?.ok) return null;
    const j = await r.json();
    const metnF = Buffer.from(String(j.content || "").replace(/\n/g, ""), "base64").toString("utf8");
    const list = JSON.parse(metnF);
    return Array.isArray(list) && j.sha ? { list, sha: j.sha } : null;
  } catch { return null; }
}
async function qerarAl(env, f = globalThis.fetch, { deqiq = false } = {}) {
  const token = String(env.VIDEO_V2_GH_TOKEN || env.GITHUB_TOKEN || env.GH_TOKEN || "").trim();
  if (!token || typeof f !== "function") return deqiq ? null : [];
  const repo = env.VIDEO_V2_REPO || env.GITHUB_REPOSITORY || "8ulduz/8ulduz";
  const hal=await jurnal(repo,token,f);
  if (deqiq && !hal?.sha) return null;
  return hal?.list || [];
}
async function qerarYaz(env, qerar, f = globalThis.fetch) {
  const token = String(env.GH_TOKEN || env.GITHUB_TOKEN || "").trim();
  if (!token || !/^[a-f0-9]{12}$/.test(qerar?.token) || !/^[a-f0-9]{64}$/.test(qerar.imza) || !Number.isSafeInteger(qerar.mesaj) || !["tesdiq", "redd", "basliq"].includes(qerar.qerar)) return false;
  const repo = env.GITHUB_REPOSITORY || "8ulduz/8ulduz";
  // Paralel qərar yazılıbsa onun SHA-sını köhnə siyahı ilə işlətmə.
  // İlk yaradılışda paralel PUT 422, mövcud faylda 409 qaytara bilər.
  for (let i = 0; i <= GOZLEYEN_MAX; i++) {
    const hal = await jurnal(repo, token, f);
    if (!hal) return false;
    if (hal.list.some(q => q?.imza === qerar.imza)) return true;
    const list = [...hal.list, qerar].slice(-40);
    const r = await require("./kecid.cjs").budaqYaz(repo, () => f(unvan(repo), {
      method: "PUT", headers: { ...basliqlar(token), "content-type":"application/json" }, signal: AbortSignal.timeout(8000),
      body: JSON.stringify({ branch:"video-v2-durum", message:"Video v2 təsdiq", sha:hal.sha,
        content:Buffer.from(JSON.stringify(list)).toString("base64") }),
    }));
    if (r.status !== 409 && r.status !== 422) return r.ok;
  }
  return false;
}
module.exports = { tokenOf, duymə, izler, eyni, gozleyen, yerVar, metn, klaviatura, gonder, qerarAl, qerarYaz, YOL };
