// Instagram yükləməsi real ölçülərlə (koordinator, 2026-12-06, «B»: «Qaçan dovşan» Instagram-a getmədi). İş 47644201959: 90,0 s,
// 61,4 MB, 1080×1920 — Facebook getdi, Instagram 4 cəhddə, video-yeniden 47648679671 və 47650783096-da daha 8 cəhddə
// «HTTP 400 ProcessingFailedError; konteyner: IN_PROGRESS». İki günün 43 videosu: 30 s-dən qısa / 10 MB-dan kiçik videolar ilk
// cəhddə keçirdi, 60 s-dən uzunların heç biri keçmədi. Rədddən 60–90 s sonra köhnə konteyner 8 dəfə hazır çıxdı (hamısı ≤ 57 s
// video): rupload faylı alıb emalı ~30 s gözləyir, bitməsə 400 verir, konteyner isə emalı davam etdirir. Köhnə kod 60–120 s sonra
// IN_PROGRESS konteyneri atıb yenisində emala sıfırdan başlayırdı — uzun video heç vaxt çatmırdı.
//
// Server modeli: yükləmə sorğusu emalı 30 s gözləyir; emal videonun müddətinin k qatı çəkir (yükləmə başlayandan). Saat dondurulub
// (igSaat): gözləmələr real vaxt yemir, sınaq saatdan asılı deyil.
//
// Hissəli yükləmə (koordinator, 2026-12-06; dovşan, iş 47675677574: uploading_phase «error», bytes_transferred 0,
// «OIL Error[FILE_DELETED: 7]: File deleted»). Server hissəni (offset + hissə < file_size) alır və bytes_transferred-i artırır;
// hisseYox — server hissəni qəbul etmir (bytes 0, uploading_phase error); dusen — «konteyner:offset» bir dəfə 500 verir (bayt artmır);
// silinir — bu konteynerlərə gələn hər tam/son yükləmə FILE_DELETED olur. Köhnə ssenarilər tək sorğu yolunu yoxlayır (VIDEO_IG_HISSELI=0).
const test = require("node:test");
const assert = require("node:assert");
const SV = require("../.github/scripts/sosial-video.cjs");

const ENV = { FB_PAGE_ID: "1470", FB_PAGE_TOKEN: "EAAuserTOKEN123456", IG_USER_ID: "1784", VIDEO_FACEBOOK: "0", VIDEO_IG_POLL_MS: "5000", VIDEO_IG_HISSELI: "0" };
const HISSELI = { VIDEO_IG_HISSELI: "1" };   // hissəli yol (istehsalda susmaya görə)
const HISSE = 8 * 1048576;
const MB = n => Math.round(n * 1e6);   // video-xeber.cjs jurnalı: bytes / 1e6

// vsYox: Graph video_status sahəsini tanımır (#100) — diaqnostika status-u ayrıca soruşur.
function server({ k = 2, alinan = null, xeta = new Set(), donmus = false, vsYox = false, hisseYox = false, dusen = new Set(), silinir = new Set(), atir = new Set(), vsSonra = 0, yigmir = false, sifirla = null } = {}) {
  let vsSorgu = 0;
  let t = 0, n = 0;
  const saat = { gozle: async ms => { t += ms; }, indi: () => t };
  const kont = {}, calls = [], res = (status, body) => ({ ok: status < 400, status, json: async () => body, text: async () => JSON.stringify(body) });
  const f = async (url, o = {}) => {
    const body = typeof o.body === "string" ? Object.fromEntries(new URLSearchParams(o.body)) : o.body;
    calls.push({ url, t, headers: o.headers || {}, bytes: Buffer.isBuffer(body) || body instanceof Uint8Array ? body.length : 0, body });
    if (/\/1784\/content_publishing_limit/.test(url)) return res(200, { data: [{ quota_usage: 5, config: { quota_total: 100 } }] });
    if (/\/1784\/media\?fields=id,permalink/.test(url)) return res(200, { data: [{ id: "IG1", permalink: "https://www.instagram.com/reel/IG1/", caption: "", timestamp: new Date().toISOString() }] });
    if (/\/1784\/media$/.test(url)) { const id = String(555 + n++); kont[id] = { alindi: 0, bitir: Infinity }; return res(200, { id, uri: `https://rupload.facebook.com/ig-api-upload/v27.0/${id}` }); }
    if (/\/1784\/media_publish$/.test(url)) return res(200, { id: "IG1" });
    const up = url.match(/ig-api-upload\/v27\.0\/(\d+)$/);
    if (up) {
      const c = kont[up[1]], off = Number(o.headers.offset), total = Number(o.headers.file_size), gelen = o.body.length;
      if (!(off + gelen <= total)) return res(400, { debug_info: { message: "offset + göndərilən > file_size" } });
      c.total = total;
      const silindi = () => { c.err = true; c.alindi = 0; t += 5000; return res(400, { debug_info: { retriable: false, type: "ProcessingFailedError", message: "OIL Error[FILE_DELETED: 7]: File deleted" } }); };
      if (off + gelen < total) {   // hissə
        t += 2000;
        // atir — «konteyner:offset» bir dəfə fetch istisnası (ECONNRESET): server baytları almır.
        if (atir.delete(`${up[1]}:${off}`)) throw Object.assign(new TypeError("fetch failed"), { cause: { code: "ECONNRESET" } });
        if (hisseYox || silinir.has(up[1])) return silindi();
        if (dusen.delete(`${up[1]}:${off}`)) return res(500, { debug_info: { retriable: true, type: "TransientError", message: "Connection reset" } });
        if (sifirla != null && off >= sifirla) { c.alindi = 0; c.sifir = true; }
        if (yigmir || c.sifir) return res(200, { success: true, message: "Chunk received." });
        if (off !== c.alindi) return res(400, { debug_info: { message: `offset ${off} ≠ alınan ${c.alindi}` } });
        c.alindi = off + gelen;
        return res(200, { success: true, message: "Chunk received." });
      }
      if (silinir.has(up[1])) return silindi();
      // Birinci konteynerin ilk sorğusunda server alinan bayt alıb kəsilir (alinan verilibsə); sonra qalanı.
      c.total = total;
      c.alindi = alinan != null && up[1] === "555" && off === 0 ? alinan : total;
      if (c.alindi < total) { t += 30000; return res(400, { debug_info: { retriable: false, type: "ProcessingFailedError", message: "Request processing failed" } }); }
      if (c.bas == null) c.bas = t;
      c.bitir = donmus ? Infinity : c.bas + k * dur * 1000;
      if (xeta.has(up[1])) c.bitir = -1;
      if (c.bitir > t + 30000 || c.bitir < 0) { t += 30000; return res(400, { debug_info: { retriable: false, type: "ProcessingFailedError", message: "Request processing failed" } }); }
      t = Math.max(t, c.bitir);
      return res(200, { success: true, message: "Upload successful." });
    }
    // Konteynerin vəziyyəti: istənən sahələr (Meta: GET /<konteyner>?fields=id,status,status_code,video_status).
    const st = url.match(/\/(\d+)\?fields=([a-z_,]+)&/);
    if (st) {
      const c = kont[st[1]], fl = st[2].split(","), o = {};
      if (fl.includes("video_status") && vsYox) return res(400, { error: { code: 100, message: "(#100) Tried accessing nonexisting field (video_status)" } });
      const code = c.bitir < 0 ? "ERROR" : c.alindi && t >= c.bitir ? "FINISHED" : "IN_PROGRESS";
      if (fl.includes("status_code")) o.status_code = code;
      if (fl.includes("status")) o.status = c.bitir < 0 ? "Error: Media upload has failed with error code 2207026" : code === "FINISHED" ? "Finished: Media has been uploaded and it is ready to be published." : "In Progress: Media is still being processed.";
      if (fl.includes("video_status") && ++vsSorgu <= vsSonra) o.video_status = { processing_phase: { status: "not_started" } };
      // Silinən faylda Meta-nın real cavabı (dovşan, iş 47683044751): uploading_phase error, source_file_size 0, errors 1363008 FILE_DELETED.
      else if (fl.includes("video_status")) o.video_status = { uploading_phase: { status: c.err ? "error" : c.alindi && c.alindi >= c.total ? "complete" : "in_progress", bytes_transferred: c.alindi, ...(c.err ? { source_file_size: 0, errors: [{ code: 1363008, message: "OIL Error[FILE_DELETED: 7]: File deleted" }] } : {}) }, processing_phase: { status: code === "FINISHED" ? "complete" : c.alindi >= c.total ? "in_progress" : "not_started" } };
      return res(200, o);
    }
    return res(404, { error: { message: "gözlənilməz " + url } });
  };
  let dur = 0;
  return { f, calls, saat, kont, set dur(v) { dur = v; }, get t() { return t; } };
}

// kodla — bitreyt ehtiyatının saxta kodlayıcısı (ffmpeg yox): çağırışları yazır; verilməyibsə çağırılmamalıdır.
async function gonder(s, { dur, mb, env = {}, kodla = null }) {
  s.dur = dur;
  const kodlaCagir = [];
  const kod = async (video, hedef, d, log, o = {}) => { kodlaCagir.push({ bytes: video.length, hedef, d, ...(o.zorla720 ? { zorla720: true } : {}) }); return kodla ? kodla(video, hedef, d, log, o) : null; };
  const ig = SV.networks({ ...ENV, ...env }, { ...s.saat, kodla: kod }).find(n => n.name === "instagram");
  const logs = [], x = { id: "fb01".padEnd(16, "0"), title: "Qaçan dovşan kəskin dönərək təqibçi itlərdən son anda xilas olur", link: "https://8ulduz.az/x", text: "Dovşan itlərdən qaçır.", duration: dur };
  const r = await ig.post(x, Buffer.alloc(MB(mb)), s.f, l => logs.push(l));
  return { r, logs, kodlaCagir, yukleme: s.calls.filter(c => c.url.includes("/ig-api-upload/")), konteyner: s.calls.filter(c => /\/1784\/media$/.test(c.url)).length, derc: s.calls.find(c => /media_publish$/.test(c.url))?.body.creation_id };
}

test("ig yükləmə: dovşan (90 s, 61,4 MB) — rədd olunan konteyner atılmır, emalı gözlənir, bir yükləmə ilə dərc olunur", async () => {
  const s = server({ k: 2.5 });   // emal 225 s: köhnə kodun 60/90/120 s yoxlamalarının heç birində bitməzdi
  const { r, logs, yukleme, konteyner, derc } = await gonder(s, { dur: 90, mb: 61.4 });
  assert.equal(r.ok, true, JSON.stringify(r) + "\n" + logs.join("\n"));
  assert.deepEqual([konteyner, yukleme.length, derc], [1, 1, "555"], "yeni konteyner yox, yenidən yükləmə yox");
  assert.equal(yukleme[0].bytes, 61400000);
  assert.deepEqual([yukleme[0].headers.offset, yukleme[0].headers.file_size], ["0", "61400000"]);
  assert.ok(logs.some(l => /yükləmə cavabı xəta idi \(HTTP 400 .*ProcessingFailedError.*\) — konteynerin emalı gözlənilir \(ən çox 300 s\)/.test(l)), logs.join("\n"));
  assert.ok(logs.some(l => /konteyner hazırdır — yenidən yüklənmir/.test(l)));
  // Diaqnostika: rədd anında konteynerin xam vəziyyəti (status_code, status mətni, video_status fazaları).
  assert.ok(logs.some(l => /^instagram: konteyner 555 \(rədd: HTTP 400 .*\): status_code=IN_PROGRESS; status=«In Progress: Media is still being processed\.»; video_status=\{"uploading_phase":\{"status":"complete","bytes_transferred":61400000\},"processing_phase":\{"status":"in_progress"\}\}$/.test(l)), logs.join("\n"));
  const hazir = s.calls.find(c => /fields=status_code,status/.test(c.url) && c.t >= 225000);
  assert.ok(hazir && hazir.t - 30000 > 120000, "konteyner rədddən 120 s-dən çox sonra hazır oldu — köhnə kod onu atırdı");
});

test("ig yükləmə: 166,3 s / 56,3 MB — gözləmə videonun 3 qatıdır (499 s)", async () => {
  const s = server({ k: 2.5 });   // emal 416 s > 300 s
  const { r, logs, konteyner, yukleme } = await gonder(s, { dur: 166.3, mb: 56.3 });
  assert.equal(r.ok, true, logs.join("\n"));
  assert.deepEqual([konteyner, yukleme.length], [1, 1]);
  assert.ok(logs.some(l => /ən çox 499 s/.test(l)), logs.join("\n"));
});

test("ig yükləmə: server faylın bir hissəsini alıb — qalanı eyni konteynerə offset-dən gedir", async () => {
  const s = server({ k: 0.2, alinan: MB(20) });   // 57,8 s / 53,8 MB (İstanbul, iş 47627486929)
  const { r, logs, konteyner, yukleme } = await gonder(s, { dur: 57.8, mb: 53.8 });
  assert.equal(r.ok, true, logs.join("\n"));
  assert.equal(konteyner, 1);
  assert.deepEqual(yukleme.map(c => [c.headers.offset, c.headers.file_size, c.bytes]), [["0", "53800000", 53800000], ["20000000", "53800000", 33800000]]);
  assert.ok(logs.some(l => /server faylın 20000000\/53800000 baytını alıb .* qalanı eyni konteynerə/.test(l)), logs.join("\n"));
});

test("ig yükləmə: kiçik video (37,2 s / 7,4 MB) ilk cəhddə keçir, artıq sorğu yoxdur", async () => {
  const s = server({ k: 0.5 });
  const { r, konteyner, yukleme } = await gonder(s, { dur: 37.2, mb: 7.4 });
  assert.equal(r.ok, true);
  assert.deepEqual([konteyner, yukleme.length], [1, 1]);
  assert.ok(!s.calls.some(c => /fields=video_status/.test(c.url)), "uğurlu yükləmədə video_status soruşulmur");
});

test("ig yükləmə: rədd olunan konteyner ERROR olsa yeni konteynerlə təkrar", async () => {
  const s = server({ k: 0.5, xeta: new Set(["555"]) });
  const { r, logs, konteyner, derc } = await gonder(s, { dur: 44.9, mb: 7.6, env: { VIDEO_IG_RETRY_MS: "60000" } });
  assert.equal(r.ok, true, logs.join("\n"));
  assert.deepEqual([konteyner, derc], [2, "556"]);
  assert.ok(logs.some(l => /konteyner: ERROR .* yeni konteynerlə təkrar \(2\/4\)/.test(l)), logs.join("\n"));
});

test("ig yükləmə: konteyner heç bitmirsə iş VIDEO_IG_BUDCE_S (600 s) ilə məhdudlaşır — video-yeniden-ə qalır", async () => {
  const s = server({ donmus: true });
  const { r, logs, konteyner } = await gonder(s, { dur: 90, mb: 61.4, env: { VIDEO_IG_RETRY_MS: "60000" } });
  assert.equal(r.ok, false);
  assert.match(r.error, /^yükləmə \(2 cəhd\): HTTP 400 .*ProcessingFailedError.*; konteyner: IN_PROGRESS$/);
  assert.equal(konteyner, 2, "330 s-də ikinci konteyner, 720 s-də büdcə bitib");
  assert.ok(s.t <= 15 * 60000, `iş ${s.t / 1000} s`);
  assert.ok(logs.some(l => /VIDEO_IG_BUDCE_S 600\) — bu işdə yeni konteyner yoxdur/.test(l)), logs.join("\n"));
  // Gözləmə bitəndə də xam vəziyyət — hər konteyner üçün.
  for (const k of ["555", "556"]) assert.ok(logs.some(l => l.startsWith(`instagram: konteyner ${k} (gözləmə bitdi, 300 s): status_code=IN_PROGRESS; status=«In Progress`)), logs.join("\n"));
  assert.ok(!s.calls.some(c => /media_publish$/.test(c.url)), "hazır olmayan konteyner dərc olunmur");
});

test("ig yükləmə: server bir bayt da almayıbsa emal gözlənmir", async () => {
  const s = server({ alinan: 0, k: 0.5 });
  const { r, logs, konteyner } = await gonder(s, { dur: 30, mb: 5, env: { VIDEO_IG_CEHD: "2", VIDEO_IG_RETRY_MS: "0" } });
  assert.equal(konteyner, 2, logs.join("\n"));
  assert.ok(!s.calls.some(c => /fields=status_code,status&/.test(c.url) && c.url.includes("/555?")), "boş konteynerin emalı gözlənmədi");
  assert.equal(r.ok, true);
});

test("ig yükləmə: video_status sahəsi tanınmasa diaqnostika xətanı yazır, status ayrıca soruşulur, emal yenə gözlənilir", async () => {
  const s = server({ k: 2.5, vsYox: true });
  const { r, logs, konteyner } = await gonder(s, { dur: 90, mb: 61.4 });
  assert.equal(r.ok, true, logs.join("\n"));
  assert.equal(konteyner, 1);
  const l = logs.find(l => l.startsWith("instagram: konteyner 555 (rədd: HTTP 400")) || "";
  assert.ok(l.includes("status_code=IN_PROGRESS; status=«In Progress: Media is still being processed.»; video_status sorğusu: {\"code\":100,"), l);
  assert.ok(l.includes("nonexisting field (video_status)") && l.endsWith("video_status=null"), l);
});

// ——— Hissəli yükləmə və bitreyt ehtiyatı (koordinator, 2026-12-06) ———

test("ig hissəli: dovşan (61,4 MB) 8 MB-lıq hissələrlə — offset-lər ardıcıl, cəmi file_size-dır, bir konteyner", async () => {
  const s = server({ k: 0.3 });
  const { r, logs, yukleme, konteyner, kodlaCagir } = await gonder(s, { dur: 90, mb: 61.4, env: HISSELI });
  assert.equal(r.ok, true, logs.join("\n"));
  assert.equal(konteyner, 1);
  const N = Math.ceil(61400000 / HISSE);
  assert.equal(yukleme.length, N);
  let off = 0;
  for (const c of yukleme) {
    assert.equal(Number(c.headers.offset), off, "hissə əvvəlkinin bitdiyi yerdən başlayır");
    assert.equal(c.headers.file_size, "61400000");
    assert.ok(c.bytes > 0 && c.bytes <= HISSE);
    off += c.bytes;
  }
  assert.equal(off, 61400000, "hissələrin cəmi file_size-a bərabərdir");
  // Hər hissədən sonra (sonuncudan başqa) bytes_transferred soruşulur.
  assert.equal(s.calls.filter(c => /\?fields=video_status&/.test(c.url)).length, N - 1);
  const iz = Array.from({ length: N - 1 }, (_, k) => (k + 1) * HISSE).join(",");
  assert.ok(logs.includes(`instagram: yükləmə yol=hisseli, hissə ${N}/${N} — tam (61400000 bayt) [bayt: ${iz}]`), logs.join("\n"));
  assert.equal(kodlaCagir.length, 0);
});

test("ig hissəli: düşən hissə eyni offset-dən təkrarlanır", async () => {
  const off3 = 2 * HISSE;
  const s = server({ k: 0.3, dusen: new Set([`555:${off3}`]) });
  const { r, logs, yukleme, konteyner } = await gonder(s, { dur: 90, mb: 61.4, env: HISSELI });
  assert.equal(r.ok, true, logs.join("\n"));
  assert.equal(konteyner, 1, "eyni konteyner");
  const offs = yukleme.map(c => Number(c.headers.offset));
  assert.deepEqual(offs.slice(0, 4), [0, HISSE, off3, off3], "3-cü hissə eyni offset-dən yenidən");
  assert.equal(yukleme.length, Math.ceil(61400000 / HISSE) + 1);
  assert.ok(logs.some(l => l.startsWith(`instagram: hissə 3/8 düşdü (HTTP 500 `) && l.endsWith(`— eyni offset-dən (${off3}) təkrar 1/2`)), logs.join("\n"));
});

test("ig hissəli: hissəli yol tutmayanda (ilk hissədən sonra bayt artmır) tək sorğuya düşür", async () => {
  const s = server({ k: 0.3, hisseYox: true });
  const { r, logs, yukleme, konteyner, derc } = await gonder(s, { dur: 57.8, mb: 53.8, env: HISSELI });
  assert.equal(r.ok, true, logs.join("\n"));
  assert.deepEqual([konteyner, derc], [2, "556"], "tək sorğu yeni konteynerlə");
  assert.deepEqual(yukleme.map(c => [c.url.split("/").pop(), c.headers.offset, c.bytes]), [["555", "0", HISSE], ["556", "0", 53800000]]);
  assert.ok(logs.some(l => /^instagram: yükləmə yol=hisseli, hissə 1\/7 — tutmadı \(HTTP 400 .*FILE_DELETED.*bytes_transferred 0 \(error\) \[bayt: 0\]\) → tək sorğu \(yeni konteynerlə\)$/.test(l)), logs.join("\n"));
  assert.ok(logs.includes("instagram: yükləmə yol=tek, hissə 1/1 — tam (53800000 bayt)"), logs.join("\n"));
});

test("ig hissəli: hər iki yol alınmasa 15 MB-dan böyük fayl IG üçün aşağı bitreytlə (≤15 MB) bir dəfə də gedir", async () => {
  const s = server({ k: 0.3, silinir: new Set(["555", "556"]) });
  const kicik = Buffer.alloc(MB(14.2));
  const { r, logs, yukleme, konteyner, derc, kodlaCagir } = await gonder(s, { dur: 90, mb: 61.4, env: { ...HISSELI, VIDEO_IG_CEHD: "1" }, kodla: async () => kicik });
  assert.equal(r.ok, true, logs.join("\n"));
  assert.deepEqual(kodlaCagir, [{ bytes: 61400000, hedef: 15e6, d: 90 }], "bir dəfə, hədəf 15 MB");
  assert.deepEqual([konteyner, derc], [3, "557"]);
  const son = yukleme.filter(c => c.url.endsWith("/557"));
  assert.ok(son.every(c => c.headers.file_size === String(kicik.length)));
  assert.equal(son.reduce((a, c) => a + c.bytes, 0), kicik.length, "ehtiyat faylın hamısı getdi");
  assert.ok(logs.includes("instagram: bitreyt ehtiyatı (1-ci pillə) — 61.4 MB → 14.2 MB (yalnız Instagram; Facebook orijinalı alıb), bir cəhd"), logs.join("\n"));
});

test("ig hissəli: bitreyt ehtiyatı 15 MB-a qədər faylda işə düşmür; iki pillə də alınmasa dayanır, xəta hamısını yazır", async () => {
  const s1 = server({ k: 0.3, silinir: new Set(["555", "556"]) });
  const a = await gonder(s1, { dur: 60, mb: 14.9, env: { ...HISSELI, VIDEO_IG_CEHD: "1" }, kodla: async () => Buffer.alloc(MB(10)) });
  assert.equal(a.r.ok, false);
  assert.equal(a.kodlaCagir.length, 0, "14,9 MB — ehtiyat yoxdur");
  const s2 = server({ k: 0.3, silinir: new Set(["555", "556", "557", "558"]) });
  let n = 0;
  const b = await gonder(s2, { dur: 90, mb: 61.4, env: { ...HISSELI, VIDEO_IG_CEHD: "1" }, kodla: async () => Buffer.alloc(MB(++n === 1 ? 14.2 : 7.6)) });
  assert.equal(b.r.ok, false);
  assert.equal(b.kodlaCagir.length, 2, "iki pillə, sonra dayanır — dövrə yoxdur");
  assert.equal(b.konteyner, 4);
  assert.match(b.r.error, /^yükləmə \(1 cəhd\): .*FILE_DELETED.*; bitreyt ehtiyatı \(14\.2 MB\): .*FILE_DELETED.*; bitreyt ehtiyatı \(7\.6 MB\): .*FILE_DELETED/);
});

test("ig ehtiyat (e): ffmpeg arqumentləri — 2 Mbit/s-dən aşağı 720×1280, yoxsa 1080p; 8 MB pilləsi 720p; müddət kəsilmir", () => {
  const ar = (...x) => SV.igKodlaArgs("g.mp4", "c.mp4", ...x), bv = a => Number(a[a.indexOf("-b:v") + 1]);
  const uzun = ar(15e6, 90), qisa = ar(15e6, 30), pille2 = ar(8e6, 25, true);
  assert.equal(uzun[uzun.indexOf("-vf") + 1], "scale=720:-2", "90 s / 15 MB → 1,14 Mbit/s → 720p");
  assert.ok(bv(uzun) < SV.IG_720_BPS && (bv(uzun) + 130000) * 90 / 8 <= 15e6, `görüntü+səs ≤ 15 MB: ${bv(uzun)}`);
  assert.ok(!qisa.includes("-vf") && bv(qisa) >= SV.IG_720_BPS, "30 s / 15 MB → 3,67 Mbit/s → 1080p qalır");
  assert.equal(pille2[pille2.indexOf("-vf") + 1], "scale=720:-2", "8 MB pilləsi bitreytdən asılı olmayaraq 720p");
  for (const a of [uzun, qisa, pille2]) {
    assert.ok(!a.some(x => ["-t", "-ss", "-to", "-shortest"].includes(x) || /trim/.test(x)), "müddət kəsilmir — ehtiyat tam videodur");
    for (const [k, val] of [["-c:v", "libx264"], ["-pix_fmt", "yuv420p"], ["-r", "30"], ["-c:a", "copy"], ["-use_editlist", "0"], ["-movflags", "+faststart+negative_cts_offsets"]]) assert.equal(a[a.indexOf(k) + 1], val, k);
    assert.equal(a.at(-1), "c.mp4");
  }
});

// ——— Hissənin fetch istisnası və asinxron kodlayıcı (koordinator, 2026-12-06) ———

test("ig hissəli: 2-ci hissədə fetch istisna atsa (ECONNRESET) paylaşım ölmür — eyni offset-dən təkrar, yükləmə tamamlanır", async () => {
  const s = server({ k: 0.3, atir: new Set([`555:${HISSE}`]) });
  const { r, logs, yukleme, konteyner } = await gonder(s, { dur: 90, mb: 61.4, env: HISSELI });
  assert.equal(r.ok, true, logs.join("\n"));
  assert.equal(konteyner, 1);
  assert.deepEqual(yukleme.slice(0, 3).map(c => Number(c.headers.offset)), [0, HISSE, HISSE], "2-ci hissə eyni offset-dən");
  assert.equal(yukleme.length, Math.ceil(61400000 / HISSE) + 1);
  assert.ok(logs.some(l => l.startsWith("instagram: hissə 2/8 düşdü (HTTP 0 ") && l.includes("ECONNRESET") && l.endsWith(`— eyni offset-dən (${HISSE}) təkrar 1/2`)), logs.join("\n"));
});

test("ig hissəli: ilk hissədə fetch istisnası — hissəli yol tutmadı, tək sorğuya düşür", async () => {
  const s = server({ k: 0.3, atir: new Set(["555:0"]) });
  const { r, logs, konteyner, derc } = await gonder(s, { dur: 57.8, mb: 53.8, env: HISSELI });
  assert.equal(r.ok, true, logs.join("\n"));
  assert.deepEqual([konteyner, derc], [2, "556"]);
  assert.ok(logs.some(l => /^instagram: yükləmə yol=hisseli, hissə 1\/7 — tutmadı \(HTTP 0 .*ECONNRESET.*\) → tək sorğu/.test(l)), logs.join("\n"));
});

test("ig hissəli: hissə 3 dəfə ardıcıl istisna atsa təkrar 2-də dayanır, hissəli yol tutmadı — tək sorğuya düşür", async () => {
  const s = server({ k: 0.3 });
  let n = 0;
  const f = async (url, o) => { if (/ig-api-upload\/v27\.0\/555$/.test(url) && o.headers.offset === String(HISSE)) { n++; throw new Error("The operation was aborted due to timeout"); } return s.f(url, o); };
  s.dur = 90;
  const ig = SV.networks({ ...ENV, ...HISSELI, VIDEO_IG_CEHD: "1" }, { ...s.saat, kodla: async () => null }).find(x => x.name === "instagram");
  const logs = [], x = { id: "fb01".padEnd(16, "0"), title: "Qaçan dovşan", link: "https://8ulduz.az/x", text: "Dovşan.", duration: 90 };
  const r = await ig.post(x, Buffer.alloc(MB(61.4)), f, l => logs.push(l));
  assert.equal(r.ok, true, logs.join("\n"));
  assert.equal(n, 3, "ilk + 2 təkrar, sonra dayanır");
  assert.ok(logs.some(l => l.includes("təkrar 2/2")) && !logs.some(l => l.includes("təkrar 3/2")), logs.join("\n"));
  assert.ok(logs.some(l => /^instagram: yükləmə yol=hisseli, hissə 2\/8 — tutmadı \(HTTP 0 .*timeout.*\[bayt: 8388608,8388608,8388608,8388608\]\) → tək sorğu/.test(l)), logs.join("\n"));
  assert.ok(logs.includes("instagram: yükləmə yol=tek, hissə 1/1 — tam (61400000 bayt)"), logs.join("\n"));
});

test("ig bitreyt ehtiyatı: kodlayıcı asinxron işləyir — kodlama gedərkən hadisə dövrəsi bağlanmır (paralel Facebook fetch-i)", async () => {
  let tik = 0;
  const iv = setInterval(() => tik++, 20);
  try {
    const argsOf = (inp, out) => ["-e", `setTimeout(() => require("fs").writeFileSync(${JSON.stringify(out)}, Buffer.alloc(1234)), 400)`];
    const c = await SV.igKodla(Buffer.alloc(10), 25e6, 90, () => {}, { cmd: process.execPath, argsOf });
    assert.equal(c?.length, 1234);
    assert.ok(tik >= 5, `kodlama gedərkən taymer ${tik} dəfə işlədi`);
  } finally { clearInterval(iv); }
});

test("ig bitreyt ehtiyatı: kodlayıcının vaxtı bitsə proses öldürülür, null qaytarılır, jurnala bir sətir", async () => {
  const logs = [];
  const c = await SV.igKodla(Buffer.alloc(10), 25e6, 90, l => logs.push(l), { cmd: process.execPath, argsOf: () => ["-e", "setTimeout(() => {}, 20000)"], timeoutMs: 200 });
  assert.equal(c, null);
  assert.deepEqual(logs, ["instagram: bitreyt ehtiyatı kodlanmadı (0.2 s-də bitmədi)"]);
  const yox = [];
  assert.equal(await SV.igKodla(Buffer.alloc(10), 25e6, 90, l => yox.push(l), { cmd: "ffmpeg-yoxdur-8ulduz" }), null);
  assert.match(yox[0], /^instagram: bitreyt ehtiyatı kodlanmadı \(spawn ffmpeg-yoxdur-8ulduz ENOENT\)$/);
});

// Dovşan (iş 47679203521, 2026-12-06): hissələr HTTP 200 alırdı, video_status-da bayt sayı əvvəl yox idi — 1–5-ci hissə «keçdi», 6-cıda bayt 0,
// 2 təkrardan sonra yükləmə «tam» yazıldı, 300 s IN_PROGRESS (bayt 0), bitreyt ehtiyatı işə düşmədi.
test("ig hissəli: dovşan 47679203521 — bayt sayı bilinmirsə hissə keçmiş sayılmır, «tam» yazılmır, tək sorğuya düşür", async () => {
  const s = server({ k: 0.3, vsSonra: 99, yigmir: true });
  const { r, logs, yukleme, konteyner } = await gonder(s, { dur: 90, mb: 61.4, env: HISSELI });
  assert.equal(r.ok, true, logs.join("\n"));
  assert.equal(konteyner, 2);
  assert.deepEqual(yukleme.map(c => [c.url.split("/").pop(), c.headers.offset]), [["555", "0"], ["556", "0"]], "bilinməyən bayt — ilk hissədə tutmadı");
  assert.ok(logs.some(l => l.startsWith("instagram: yükləmə yol=hisseli, hissə 1/8 — tutmadı (HTTP 200; bytes_transferred ? [bayt: ?]) → tək sorğu")), logs.join("\n"));
  assert.ok(!logs.some(l => /yol=hisseli.*— tam/.test(l)));
});

test("ig hissəli: server hissələrə 200 verib baytları yığmırsa (bayt 0) — tutmadı, tək sorğu; emaldan sonra bayt 0 olsa ehtiyat işə düşür", async () => {
  const s = server({ k: 0.3, yigmir: true });
  const a = await gonder(s, { dur: 90, mb: 61.4, env: HISSELI });   // ehtiyat yoxdur (kodla null) — tək sorğu keçir
  assert.equal(a.r.ok, true, a.logs.join("\n"));
  assert.ok(a.logs.some(l => l.startsWith("instagram: yükləmə yol=hisseli, hissə 1/8 — tutmadı (HTTP 200; bytes_transferred 0 (in_progress) [bayt: 0])")), a.logs.join("\n"));
  // Tək sorğu «HTTP 200», amma konteyner heç bitmir və bayt 0: bu, yükləmə xətasıdır — bitreyt ehtiyatı.
  const s2 = server({ k: 0.3, donmus: true });
  const kicik = Buffer.alloc(MB(14.2));
  const f2 = async (url, o) => {
    const m = url.match(/ig-api-upload\/v27\.0\/(\d+)$/);
    if (m && m[1] === "555") { s2.calls.push({ url, headers: o.headers, bytes: o.body.length }); return { ok: true, status: 200, json: async () => ({ success: true }) }; }
    const cv = await s2.f(url, o);
    if (m) s2.kont[m[1]].bitir = 0;   // ehtiyat konteyneri: yükləmədən sonra emal bitir
    return cv;
  };
  s2.dur = 90;
  const ig = SV.networks({ ...ENV, VIDEO_IG_CEHD: "1" }, { ...s2.saat, kodla: async () => kicik }).find(x => x.name === "instagram");
  const logs = [], x = { id: "fb01".padEnd(16, "0"), title: "Qaçan dovşan", link: "https://8ulduz.az/x", text: "Dovşan.", duration: 90 };
  const r = await ig.post(x, Buffer.alloc(MB(61.4)), f2, l => logs.push(l));
  assert.ok(logs.includes("instagram: yükləmə yol=tek, hissə 1/1 — tam (61400000 bayt)"), logs.join("\n"));
  assert.ok(logs.some(l => l.startsWith("instagram: bitreyt ehtiyatı (1-ci pillə, ") || l.startsWith("instagram: bitreyt ehtiyatı (1-ci pillə) — 61.4 MB → 14.2 MB")), logs.join("\n"));
  assert.equal(r.ok, true, logs.join("\n"));
});

// ——— Dovşanın real cavabları, tez aşkar və büdcə (koordinator, 2026-12-06, #724) ———

test("ig hissəli (real cavab): 1–5-ci hissə keçir, 6-cıda bayt 0, iki təkrar da HTTP 200 / 0 — «tam» yazılmır, tək sorğuya düşür", async () => {
  const s = server({ k: 0.3, sifirla: 5 * HISSE });
  const { r, logs, yukleme, konteyner } = await gonder(s, { dur: 90, mb: 61.4, env: HISSELI });
  assert.equal(r.ok, true, logs.join("\n"));
  assert.equal(konteyner, 2);
  const iz5 = [1, 2, 3, 4, 5].map(k => k * HISSE).join(",");
  assert.deepEqual(yukleme.filter(c => c.url.endsWith("/555")).map(c => Number(c.headers.offset)), [0, 1, 2, 3, 4, 5, 5, 5].map(k => k * HISSE));
  assert.ok(logs.includes(`instagram: hissə 6/8 düşdü (HTTP 200; bytes_transferred 0 (in_progress) [bayt: ${iz5},0]) — eyni offset-dən (${5 * HISSE}) təkrar 1/2`), logs.join("\n"));
  assert.ok(logs.includes(`instagram: yükləmə yol=hisseli, hissə 6/8 — tutmadı (HTTP 200; bytes_transferred 0 (in_progress) [bayt: ${iz5},0,0,0]) → tək sorğu (yeni konteynerlə)`), logs.join("\n"));
  assert.ok(!logs.some(l => /yol=hisseli.*— tam/.test(l)), "təkrar bitəndən sonra HTTP 200 uğur sayılmır");
  assert.ok(logs.includes("instagram: yükləmə yol=tek, hissə 1/1 — tam (61400000 bayt)"));
});

// Tək sorğu «HTTP 200 success» alır, amma server faylı yığmır (bytes_transferred 0) — saxta f bu konteynerlərin yükləməsini serverə ötürmür.
const yigmayan = (s, idler, { xetaFaza = false } = {}) => async (url, o) => {
  const m = url.match(/ig-api-upload\/v27\.0\/(\d+)$/), st = url.match(/\/(\d+)\?fields=video_status&/);
  if (m && idler.has(m[1])) { s.calls.push({ url, t: s.t, headers: o.headers, bytes: o.body.length }); return { ok: true, status: 200, json: async () => ({ success: true, message: "Upload successful." }) }; }
  if (st && idler.has(st[1]) && xetaFaza) return { ok: true, status: 200, json: async () => ({ video_status: { uploading_phase: { status: "error", bytes_transferred: 0, errors: [{ code: 1363008, message: "OIL Error[FILE_DELETED: 7]: File deleted" }] } } }) };
  return s.f(url, o);
};

test("ig tez aşkar: yükləmədən 40 s sonra bytes_transferred 0 — emal 300 s gözlənmir", async () => {
  const s = server({ k: 0.3 });
  s.dur = 57.8;
  const ig = SV.networks({ ...ENV, VIDEO_IG_CEHD: "1" }, { ...s.saat, kodla: async () => { throw new Error("ehtiyat gözlənilmirdi"); } }).find(x => x.name === "instagram");
  const logs = [], x = { id: "fb01".padEnd(16, "0"), title: "Qaçan dovşan", link: "https://8ulduz.az/x", text: "Dovşan.", duration: 57.8 };
  const r = await ig.post(x, Buffer.alloc(MB(12)), yigmayan(s, new Set(["555"])), l => logs.push(l));
  assert.equal(r.ok, false);
  assert.ok(s.t >= 40000 && s.t <= 50000, `dayanma ${s.t / 1000} s-də (300 s yox)`);
  assert.ok(logs.some(l => l.startsWith("instagram: konteyner 555 (tez aşkar: 40 s sonra bytes_transferred 0)")), logs.join("\n"));
  assert.match(r.error, /^yükləmə \(1 cəhd\): HTTP 200; 40 s sonra bytes_transferred 0$/);
});

test("ig tez aşkar: emal gözləməsində uploading_phase «error» (FILE_DELETED) — dərhal dayanır", async () => {
  const s = server({ k: 0.3 });
  s.dur = 57.8;
  const ig = SV.networks({ ...ENV, VIDEO_IG_CEHD: "1" }, { ...s.saat, kodla: async () => null }).find(x => x.name === "instagram");
  const logs = [], x = { id: "fb01".padEnd(16, "0"), title: "Qaçan dovşan", link: "https://8ulduz.az/x", text: "Dovşan.", duration: 57.8 };
  const r = await ig.post(x, Buffer.alloc(MB(12)), yigmayan(s, new Set(["555"]), { xetaFaza: true }), l => logs.push(l));
  assert.equal(r.ok, false);
  assert.ok(s.t <= 50000, `dayanma ${s.t / 1000} s-də`);
  assert.match(r.error, /uploading_phase error .*FILE_DELETED/);
});

test("ig büdcə: dovşan (61,4 MB, 90 s) — hissəli FILE_DELETED, tək sorğu FILE_DELETED → ehtiyat 600 s-ə sığır və dərc olunur", async () => {
  const s = server({ k: 0.3, silinir: new Set(["555", "556"]) });
  const kicik = Buffer.alloc(MB(14.2));
  const { r, logs, konteyner, derc, kodlaCagir } = await gonder(s, { dur: 90, mb: 61.4, env: HISSELI, kodla: async () => kicik });
  assert.equal(r.ok, true, logs.join("\n"));
  assert.deepEqual([konteyner, derc, kodlaCagir.length], [3, "557", 1]);
  assert.ok(s.t < 600000, `iş ${s.t / 1000} s`);
  const i = k => logs.findIndex(l => l.startsWith(k));
  const sira = [i("instagram: yükləmə yol=hisseli, hissə 1/8 — tutmadı"), i("instagram: yükləmə yol=tek, hissə 1/1 — HTTP 400"), i("instagram: yükləmə xətası ("), i("instagram: bitreyt ehtiyatı (1-ci pillə) — 61.4 MB → 14.2 MB")];
  assert.ok(sira.every((v, k) => v >= 0 && (k === 0 || v > sira[k - 1])), `ardıcıllıq: ${sira}\n${logs.join("\n")}`);
});

test("ig büdcə: dovşan — hissəli bayt 0, tək sorğu HTTP 200 / bayt 0 (tez aşkar) → ehtiyat 600 s-ə sığır və dərc olunur", async () => {
  const s = server({ k: 0.3, sifirla: 0 });
  const kicik = Buffer.alloc(MB(14.2));
  s.dur = 90;
  const kod = [];
  const ig = SV.networks({ ...ENV, ...HISSELI }, { ...s.saat, kodla: async v => { kod.push(v.length); return kicik; } }).find(x => x.name === "instagram");
  const logs = [], x = { id: "fb01".padEnd(16, "0"), title: "Qaçan dovşan", link: "https://8ulduz.az/x", text: "Dovşan.", duration: 90 };
  const r = await ig.post(x, Buffer.alloc(MB(61.4)), yigmayan(s, new Set(["556"])), l => logs.push(l));
  assert.equal(r.ok, true, logs.join("\n"));
  assert.deepEqual(kod, [61400000]);
  assert.ok(s.t < 600000, `iş ${s.t / 1000} s`);
  assert.ok(logs.some(l => l.startsWith("instagram: yükləmə yol=hisseli, hissə 1/8 — tutmadı (HTTP 200; bytes_transferred 0")), logs.join("\n"));
  assert.ok(logs.some(l => l.startsWith("instagram: yükləmə xətası (HTTP 200; 40 s sonra bytes_transferred 0)")), logs.join("\n"));
  assert.ok(logs.some(l => l.startsWith("instagram: bitreyt ehtiyatı (1-ci pillə) — 61.4 MB → 14.2 MB")), logs.join("\n"));
});

test("ig hissəli: susmaya görə sönükdür — VIDEO_IG_HISSELI verilməyibsə tək sorğu", async () => {
  const s = server({ k: 0.3 });
  const { r, yukleme } = await gonder(s, { dur: 90, mb: 61.4, env: { VIDEO_IG_HISSELI: undefined } });
  assert.equal(r.ok, true);
  assert.deepEqual(yukleme.map(c => [c.headers.offset, c.bytes]), [["0", 61400000]]);
});

// ——— FILE_DELETED / FILE_NOT_FOUND və ehtiyat pillələri (koordinator, 2026-12-06): dovşan 23 MB-da (90 s və 50 s) 8 cəhddə Meta-da
// silindi, 5 MB-lıq 15 s-lik parça ilk cəhddə getdi (iş 47686956215) — səbəb ölçüdür. ———

test("ig ehtiyat (a): 23 MB, FILE_DELETED — eyni fayl ikinci konteynerə getmir, 15 MB-lıq ehtiyat dərc olunur", async () => {
  const s = server({ k: 0.3, silinir: new Set(["555"]) });
  const kicik = Buffer.alloc(MB(14.2));
  const { r, logs, yukleme, konteyner, derc, kodlaCagir } = await gonder(s, { dur: 90, mb: 23.1, kodla: async () => kicik });
  assert.equal(r.ok, true, logs.join("\n"));
  assert.deepEqual([konteyner, derc], [2, "556"]);
  assert.deepEqual(yukleme.map(c => [c.url.split("/").pop(), c.bytes]), [["555", 23100000], ["556", kicik.length]], "orijinal bir dəfə");
  assert.deepEqual(kodlaCagir, [{ bytes: 23100000, hedef: 15e6, d: 90 }]);
  assert.ok(logs.some(l => l.startsWith("instagram: yükləmə xətası (") && l.includes("(FILE_DELETED)) — eyni fayl təkrarlanmır, bitreyt ehtiyatına keçid")), logs.join("\n"));
});

test("ig ehtiyat (b): real cavab — fayl tam alınır (complete), 5 s sonra FILE_NOT_FOUND — tez aşkar, eyni fayl təkrarlanmır", async () => {
  const s = server({ k: 5 });   // emal 450 s: yükləmə 400 verir, bayt tam
  s.dur = 90;
  const f = async (url, o) => {
    if (/\/555\?fields=video_status&/.test(url)) return { ok: true, status: 200, json: async () => ({ video_status: { uploading_phase: { status: "error", bytes_transferred: 0, source_file_size: 0, errors: [{ code: 1363008, message: "OIL Error[FILE_NOT_FOUND: 6]: File not found.Caused by exception: facebook_crude_OILException" }] } } }) };
    const cv = await s.f(url, o);
    if (/ig-api-upload\/v27\.0\/556$/.test(url)) s.kont["556"].bitir = 0;   // ehtiyat: emal dərhal bitir
    return cv;
  };
  const kod = [];
  let tKod = null;
  const ig = SV.networks({ ...ENV }, { ...s.saat, kodla: async (v, h, d) => { kod.push([v.length, h, d]); tKod = s.t; return Buffer.alloc(MB(14.2)); } }).find(x => x.name === "instagram");
  const logs = [], x = { id: "fb01".padEnd(16, "0"), title: "Qaçan dovşan", link: "https://8ulduz.az/x", text: "Dovşan.", duration: 90 };
  const t0 = s.t;
  const r = await ig.post(x, Buffer.alloc(23104949), f, l => logs.push(l));
  assert.ok(logs.some(l => l.startsWith("instagram: konteyner 555 (rədd: HTTP 400") && l.includes('"uploading_phase":{"status":"complete","bytes_transferred":23104949}')), logs.join("\n"));
  assert.ok(logs.some(l => l.startsWith("instagram: konteyner 555 (tez aşkar: uploading_phase error") && l.includes("FILE_NOT_FOUND")), logs.join("\n"));
  assert.deepEqual(kod, [[23104949, 15e6, 90]]);
  assert.equal(s.calls.filter(c => c.url.endsWith("/555") && c.url.includes("ig-api-upload")).length, 1, "orijinal bir dəfə");
  assert.ok(tKod != null && tKod - t0 < 120000, `FILE_NOT_FOUND tez aşkar olunur, ehtiyat ${(tKod - t0) / 1000} s-də`);
  assert.equal(r.ok, true, logs.join("\n"));
});

test("ig ehtiyat (c): 12 MB (hədəfdən kiçik), FILE_DELETED — eyni faylla ən çox 1 təkrar, ehtiyat yox", async () => {
  const s = server({ k: 0.3, silinir: new Set(["555", "556", "557", "558"]) });
  const { r, logs, konteyner, kodlaCagir } = await gonder(s, { dur: 45, mb: 12, env: { VIDEO_IG_RETRY_MS: "0" }, kodla: async () => Buffer.alloc(MB(7)) });
  assert.equal(r.ok, false);
  assert.equal(konteyner, 2, "1 təkrar, sonra dayanır (VIDEO_IG_CEHD 4 olsa da)");
  assert.equal(kodlaCagir.length, 0);
  assert.ok(logs.includes("instagram: FILE_DELETED ikinci dəfə — eyni fayl daha təkrarlanmır"), logs.join("\n"));
  assert.match(r.error, /^yükləmə \(2 cəhd\): .*server faylı almayıb \(FILE_DELETED\)$/);
});

test("ig ehtiyat (d): 40 MB, adi ProcessingFailedError (bayt tam, emal gedir) — köhnə davranış: gözlənilir, ehtiyat yox", async () => {
  const s = server({ k: 2.5 });
  const { r, logs, konteyner, yukleme, kodlaCagir } = await gonder(s, { dur: 90, mb: 40 });
  assert.equal(r.ok, true, logs.join("\n"));
  assert.deepEqual([konteyner, yukleme.length, kodlaCagir.length], [1, 1, 0]);
  assert.ok(logs.some(l => /konteynerin emalı gözlənilir \(ən çox 300 s\)/.test(l)), logs.join("\n"));
});

test("ig ehtiyat (f): dovşan (61,4 MB, 90 s) — orijinal FILE_DELETED, 15 MB pilləsi FILE_DELETED → 8 MB / 720p pilləsi dərc olunur, 600 s-ə sığır, video tam", async () => {
  const s = server({ k: 0.3, silinir: new Set(["555", "556"]) });
  let n = 0;
  const { r, logs, konteyner, derc, kodlaCagir, yukleme } = await gonder(s, { dur: 90, mb: 61.4, kodla: async () => Buffer.alloc(MB(++n === 1 ? 14.2 : 7.6)) });
  assert.equal(r.ok, true, logs.join("\n"));
  assert.deepEqual([konteyner, derc], [3, "557"]);
  // Hər pillə orijinal TAM videonu (61,4 MB, 90 s) kodlayır — müddət kəsilmir.
  assert.deepEqual(kodlaCagir, [{ bytes: 61400000, hedef: 15e6, d: 90 }, { bytes: 61400000, hedef: 8e6, d: 90, zorla720: true }]);
  assert.deepEqual(yukleme.map(c => c.bytes), [61400000, MB(14.2), MB(7.6)]);
  assert.ok(logs.includes("instagram: bitreyt ehtiyatı (2-ci pillə, 720p) — 61.4 MB → 7.6 MB (yalnız Instagram; Facebook orijinalı alıb), bir cəhd"), logs.join("\n"));
  assert.ok(s.t < 600000, `iş ${s.t / 1000} s`);
});

test("ig ehtiyat (f): 2-ci pillə yalnız FILE_* sonrasıdır; büdcə bitibsə pillə yoxdur", async () => {
  // 1-ci pillə adi xəta ilə (FILE_* deyil) alınmasa 2-ci pillə yoxdur.
  const s = server({ k: 0.3, silinir: new Set(["555"]), xeta: new Set(["556"]) });
  const a = await gonder(s, { dur: 90, mb: 61.4, kodla: async () => Buffer.alloc(MB(14.2)) });
  assert.equal(a.r.ok, false);
  assert.equal(a.kodlaCagir.length, 1, a.logs.join("\n"));
  // Büdcə 0 — ehtiyat pilləsi bu işdə yoxdur.
  const s2 = server({ k: 0.3, silinir: new Set(["555"]) });
  const b = await gonder(s2, { dur: 90, mb: 61.4, env: { VIDEO_IG_BUDCE_S: "0" }, kodla: async () => Buffer.alloc(MB(14.2)) });
  assert.equal(b.kodlaCagir.length, 0);
  assert.ok(b.logs.some(l => l.startsWith("instagram: bitreyt ehtiyatı (1-ci pillə) yoxdur — ")), b.logs.join("\n"));
});
