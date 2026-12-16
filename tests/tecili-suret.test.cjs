// Təcili xəbərin sürəti (2026-12-09): birbaşa RSS (video-tecili-lent.cjs), interval gözləməsinin erkən bitməsi, Instagram ön konteyneri (ig-on),
// asılan montajın SIGKILL ilə dayandırılması (iş 48234587899).
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs"), os = require("node:os"), path = require("node:path"), crypto = require("node:crypto");
const L = require("../.github/scripts/video-tecili-lent.cjs");
const SV = require("../.github/scripts/sosial-video.cjs");
const res = (status, body) => ({ ok: status < 400, status, json: async () => body, text: async () => (typeof body === "string" ? body : JSON.stringify(body)) });

const rfc = ms => new Date(ms).toUTCString();
const rss = items => `<?xml version="1.0"?><rss><channel>${items.map(i => `<item><title><![CDATA[${i.t}]]></title><link>${i.l}</link><pubDate>${rfc(i.p)}</pubDate><description><![CDATA[<p>${i.d || ""}</p>]]></description><enclosure url="https://img/x.jpg" type="image/jpeg"/></item>`).join("")}</channel></rss>`;
const ENV = { TECILI: "1", TECILI_RSS: "Bizim.Media|https://bizim.media/rss" };

test("təcili RSS: yalnız təcili VİDEO xəbəri lentə düşür — updater-lə eyni nömrə, mənbənin öz vaxtı; adi video, videosuz və köhnə düşmür", async () => {
  L._store.clear();
  const now = Date.now(), link = "https://bizim.media/az/cemiyyet/652025/bakida-yol-cokdu-avtomobil-cuxura-dusdu-video/";
  const xml = rss([
    { t: "Bakıda yol çökdü, avtomobil çuxura düşdü – Video", l: link, p: now - 95e3, d: "Yağışdan sonra yol çöküb." },
    { t: "Mədəniyyət Nazirliyi yeni sərgi açıb – Video", l: "https://bizim.media/az/medeniyyet/1/serg-video/", p: now - 60e3 },
    { t: "Yanğın söndürüldü", l: "https://bizim.media/az/cemiyyet/2/yangin/", p: now - 60e3 },
    { t: "Köhnə yanğın – Video", l: "https://bizim.media/az/cemiyyet/3/yangin-video/", p: now - 3 * 3600e3 },
  ]);
  const state = {}, urls = [];
  const f = async u => { urls.push(u); return res(200, xml); };
  const r = await L.yoxla({ env: ENV, fetch: f, now, state });
  assert.deepEqual(urls, ["https://bizim.media/rss"]);
  assert.equal(r.yeni.length, 1);
  const a = r.yeni[0];
  assert.equal(a.id, crypto.createHash("sha1").update(link).digest("hex").slice(0, 16), "updater.py ilə eyni nömrə");
  assert.equal(a.source, "Bizim.Media");
  assert.equal(Date.parse(a.publishedAt), Math.floor((now - 95e3) / 1000) * 1000, "mənbənin öz vaxtı, saniyə dəqiqliyi");
  assert.equal(a.video, true);
  assert.equal(a.imageUrl, "https://img/x.jpg");
  assert.ok(state.gs[a.id], "ilk görünmə yazılır");
  // Lentə birləşmə: lentdə varsa lentin nüsxəsi qalır, yoxdursa əlavə olunur.
  assert.equal(L.birlesdir([]).length, 1);
  assert.equal(L.birlesdir([{ id: a.id, title: "lentdən" }])[0].title, "lentdən");
  // İkinci yoxlama yenisi tapmır.
  assert.equal((await L.yoxla({ env: ENV, fetch: f, now: now + 10e3, state })).yeni.length, 0);
  // Söndürülüb.
  L._store.clear();
  assert.equal((await L.yoxla({ env: { ...ENV, TECILI: "0" }, fetch: f, now, state })).yeni.length, 0);
  assert.equal((await L.yoxla({ env: { ...ENV, TECILI_RSS: "0" }, fetch: f, now, state })).yeni.length, 0);
  // Mənbə düşsə heç nə atılmır.
  assert.equal((await L.yoxla({ env: ENV, fetch: async () => { throw new Error("şəbəkə"); }, now, state })).yeni.length, 0);
  L._store.clear();
});

test("təcili RSS: pubDate gələcəkdədirsə (saat qurşağı səhvi) «indi» sayılır; HTML və varlıqlar təmizlənir", () => {
  const now = Date.now(), it = L.parse(rss([{ t: "Yol &amp; körpü çökdü &#8211; Video", l: "https://a.az/video/1", p: now + 3 * 3600e3, d: "A &lt; B" }]))[0];
  assert.equal(it.title, "Yol & körpü çökdü – Video");
  assert.equal(it.desc, "A < B");
  assert.equal(Date.parse(L.xeber(it, "A", now).publishedAt), Math.floor(now / 1000) * 1000);
});

test("interval gözləməsi: təcili RSS xəbəri çıxan kimi bitir; çıxmasa tam addım gözləyir; TECILI=0 — əvvəlki kimi tək gözləmə", async () => {
  L._store.clear();
  let vaxt = 1_000_000_000_000; const yatdi = [];
  const sleep = async ms => { yatdi.push(ms); vaxt += ms; };
  const now = () => vaxt;
  const link = "https://bizim.media/az/x/9/yanginvideo-video/";
  let tick = 0;
  const f = async () => (++tick >= 3 ? res(200, rss([{ t: "Suqayıtda anbar yandı – Video", l: link, p: vaxt - 20e3 }])) : res(200, rss([])));
  const r = await L.bekle({ addim: 30, env: ENV, fetch: f, now, sleep });
  assert.equal(r, "tecili");
  assert.deepEqual(yatdi, [10000, 10000, 10000], "30 saniyəni gözləmədi, 3-cü saniyədən sonra bitdi");
  L._store.clear(); yatdi.length = 0;
  assert.equal(await L.bekle({ addim: 30, env: ENV, fetch: async () => res(200, rss([])), now, sleep }), "vaxt");
  assert.equal(yatdi.reduce((a, b) => a + b, 0), 30000);
  yatdi.length = 0;
  assert.equal(await L.bekle({ addim: 30, env: { ...ENV, TECILI: "0" }, fetch: f, now, sleep }), "vaxt");
  assert.deepEqual(yatdi, [30000]);
  // Artıq lentdə olan (bilinen) xəbər gözləməni kəsmir.
  L._store.clear(); tick = 10; yatdi.length = 0;
  const id = L.idOf(link);
  assert.equal(await L.bekle({ addim: 20, env: ENV, fetch: f, now, sleep, bilinen: new Set([id]) }), "vaxt");
  L._store.clear();
});

function meta({ cont = "FINISHED" } = {}) {
  let t = 0, n = 0;
  const calls = [], kont = {};
  const saat = { gozle: async ms => { t += ms; }, indi: () => t };
  const f = async (url, o = {}) => {
    const body = typeof o.body === "string" ? Object.fromEntries(new URLSearchParams(o.body)) : o.body;
    calls.push({ url, body });
    if (/content_publishing_limit/.test(url)) return res(200, { data: [{ quota_usage: 1, config: { quota_total: 100 } }] });
    if (/\/1784\/media\?fields=id,permalink/.test(url)) return res(200, { data: [{ id: "IG1", permalink: "https://www.instagram.com/reel/IG1/", caption: "", timestamp: new Date().toISOString() }] });
    if (/\/1784\/media$/.test(url)) { const id = String(700 + n++); kont[id] = cont; return res(200, { id }); }
    if (/media_publish$/.test(url)) return res(200, { id: "IG1" });
    const st = url.match(/\/(\d+)\?fields=([a-z_,]+)&/);
    if (st) return res(200, { status_code: kont[st[1]], status: kont[st[1]] });
    return res(404, { error: { message: "gözlənilməz " + url } });
  };
  return { f, calls, saat };
}
const IGENV = { FB_PAGE_ID: "1470", FB_PAGE_TOKEN: "EAAuserTOKEN123456", IG_USER_ID: "1784", VIDEO_FACEBOOK: "0", VIDEO_IG_POLL_MS: "5000", VIDEO_IG_HISSELI: "0" };
const xx = { id: "ab".padEnd(16, "0"), title: "Bakıda yol çökdü", link: "https://8ulduz.az/x", text: "Sınaq.", duration: 30 };
const igUrl = async () => ({ url: "https://r2/ig-tmp/a.mp4?X=1", sil: async () => true });

test("ig-on: ön konteyner dərc etmədən yaranır; paylaşım onu götürüb yalnız media_publish edir (yeni konteyner, yükləmə yoxdur)", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "igon-")), fayl = path.join(dir, "ig-on.json");
  const m1 = meta(), logs = [];
  const ig1 = SV.networks(IGENV, { ...m1.saat, igUrl }).find(n => n.name === "instagram");
  const r1 = await ig1.post(xx, Buffer.alloc(1000), m1.f, l => logs.push(l), async () => "", { konteynerYalniz: true });
  assert.equal(r1.ok, true, JSON.stringify(r1) + logs.join("\n"));
  assert.ok(r1.konteyner && r1.cap);
  assert.equal(m1.calls.filter(c => /media_publish/.test(c.url)).length, 0, "ön mərhələdə dərc yoxdur");
  fs.writeFileSync(fayl, JSON.stringify({ id: r1.konteyner, cap: r1.cap, t: Date.now() }));
  // Paylaşım: konteyner götürülür.
  const m2 = m1, l2 = [], oncə = m1.calls.length;
  const ig2 = SV.networks({ ...IGENV, VIDEO_IG_ON_FAYL: fayl }, { ...m2.saat, igUrl }).find(n => n.name === "instagram");
  const r2 = await ig2.post(xx, Buffer.alloc(1000), m2.f, l => l2.push(l));
  assert.equal(r2.ok, true, JSON.stringify(r2) + l2.join("\n"));
  assert.equal(m2.calls.slice(oncə).filter(c => /\/1784\/media$/.test(c.url)).length, 0, "ikinci konteyner yaradılmır");
  const p = m2.calls.slice(oncə).filter(c => /media_publish/.test(c.url));
  assert.equal(p.length, 1);
  assert.equal(p[0].body.creation_id, r1.konteyner);
  assert.ok(l2.some(l => /ön konteyner hazırdır/.test(l)));
  // Mətn dəyişibsə (başqa başlıq) konteyner atılır, adi yol işləyir.
  const m3 = m1, l3 = [], o3 = m1.calls.length;
  const ig3 = SV.networks({ ...IGENV, VIDEO_IG_ON_FAYL: fayl }, { ...m3.saat, igUrl }).find(n => n.name === "instagram");
  const r3 = await ig3.post({ ...xx, title: "Başqa başlıq" }, Buffer.alloc(1000), m3.f, l => l3.push(l));
  assert.equal(r3.ok, true);
  assert.ok(l3.some(l => /mətni dəyişib — adi yol/.test(l)));
  assert.equal(m3.calls.slice(o3).filter(c => /\/1784\/media$/.test(c.url)).length, 1);
  // Fayl yoxdur və fon işi də yoxdur — dərhal adi yol.
  const m4 = meta(), l4 = [];
  const ig4 = SV.networks({ ...IGENV, VIDEO_IG_ON_FAYL: path.join(dir, "yoxdur.json") }, { ...m4.saat, igUrl }).find(n => n.name === "instagram");
  assert.equal((await ig4.post(xx, Buffer.alloc(1000), m4.f, l => l4.push(l))).ok, true);
  assert.ok(l4.some(l => /ön konteyner yoxdur/.test(l)));
});

test("ig-on: konteyner ERROR olarsa paylaşım adi yola düşür; qapı rədd etsə dərc olunmur (yalnız konteyner)", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "igon2-")), fayl = path.join(dir, "ig-on.json");
  const m1 = meta({ cont: "ERROR" }), logs = [];
  const ig1 = SV.networks(IGENV, { ...m1.saat, igUrl }).find(n => n.name === "instagram");
  const r1 = await ig1.post(xx, Buffer.alloc(1000), m1.f, l => logs.push(l), async () => "", { konteynerYalniz: true });
  assert.equal(r1.ok, false, "ERROR konteyner ön konteyner sayılmır");
  assert.equal(m1.calls.filter(c => /media_publish/.test(c.url)).length, 0);
});

test("montaj: asılan ffmpeg SIGKILL ilə dayandırılır (iş 48234587899: SIGTERM-i qəbul etməyən ffmpeg spawnSync-i 33 dəqiqə saxladı); iş axını addımı da məhduddur", () => {
  const src = fs.readFileSync(path.join(__dirname, "..", ".github/scripts/video-xeber.cjs"), "utf8");
  assert.match(src, /function run\(cmd, args, opt = \{\}\) \{\s*const r = spawnSync\(cmd, args, \{[^}]*killSignal: "SIGKILL"/);
  const wf = fs.readFileSync(path.join(__dirname, "..", ".github/workflows/sosial-video.yml"), "utf8");
  const i = wf.indexOf("- name: Video hazırla"), blk = wf.slice(i, wf.indexOf("\n      - ", i + 10));
  assert.match(blk, /timeout-minutes: 25/);
  // Davranış: SIGTERM-i susduran proses SIGKILL ilə dayanır.
  const { spawnSync } = require("node:child_process"), t0 = Date.now();
  const r = spawnSync("bash", ["-c", "trap '' TERM; sleep 30"], { timeout: 700, killSignal: "SIGKILL" });
  assert.ok(Date.now() - t0 < 5000, "SIGKILL ilə gözləmədən bitdi");
  assert.equal(r.signal, "SIGKILL");
  const V = require("../.github/scripts/video-xeber.cjs");
  assert.ok(V.TECILI_MONTAJ_MS <= 300000 && V.TECILI_MONTAJ_MS < V.MONTAJ_TIMEOUT_MS, "təcili montajın həddi adidən qısadır");
});

test("ig-on iş axını: fonda başlayır, yalnız təcili canlı main işində; Paylaş həmin faylı gözləyir; kod iki yerdə eyni mətni verir", () => {
  const wf = fs.readFileSync(path.join(__dirname, "..", ".github/workflows/sosial-video.yml"), "utf8");
  const i = wf.indexOf("- name: Instagram ön konteyner (təcili, fonda)"), blk = wf.slice(i, wf.indexOf("\n      - ", i + 10));
  assert.ok(i > wf.indexOf("- name: Videonu yoxla") && i < wf.indexOf("- name: Yad örtük (bağlı qapı)"), "Yad örtük ilə paralel: ondan əvvəl başlayır");
  assert.match(blk, /steps\.sec\.outputs\.tecili == '1'/);
  assert.match(blk, /setsid nohup/);
  assert.match(wf, /VIDEO_IG_ON_FAYL: \$\{\{ steps\.sec\.outputs\.tecili == '1'/);
  const sv = fs.readFileSync(path.join(__dirname, "..", ".github/scripts/sosial-video.cjs"), "utf8");
  assert.match(sv, /if \(x\.tecili || j\.tecili\) output\("tecili", "1"\)/);
});

test("v2 Instagram növbəsi yaddaşdakı hazır konteyneri yalnız dərc qapısından sonra istifadə edir",async()=>{
  const m=meta(), ig=SV.networks(IGENV,{...m.saat,igUrl}).find(n=>n.name==="instagram");
  const buf=Buffer.alloc(1000), log=()=>{};
  const r=await ig.post(xx,buf,m.f,log,async()=>"hazırlıq",{konteynerYalniz:true});
  const opt={onKonteyner:{id:r.konteyner,cap:r.cap,t:Date.now()}};
  await ig.post(xx,buf,m.f,log,async()=>"növbə çatmayıb",opt);
  assert.equal(m.calls.filter(c=>/media_publish/.test(c.url)).length,0);
  assert.ok((await ig.post(xx,buf,m.f,log,async()=>"",opt)).ok);
  assert.equal(m.calls.filter(c=>/1784\/media$/.test(c.url)).length,1);
  assert.equal(m.calls.filter(c=>/media_publish/.test(c.url)).length,1);
});
