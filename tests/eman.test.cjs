// Qalıcı təhlükəsizlik bloku (sahib, 2026-12-09): təhlükəsizlik səbəbilə rədd olunan element avtomatik təkrar sınanmır (sayğac, keş atlama,
// «tekrar» yamağı); yalnız sahibin açıq istisnası (video-tehlukesizlik.json «istisna») açır. Seçimdə və HƏR şəbəkədən əvvəl yoxlanır.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs"), os = require("os"), path = require("path");
const VE = require("../.github/scripts/video-eman.cjs");
const VD = require("../.github/scripts/video-dunya.cjs");
const rd = f => fs.readFileSync(path.join(__dirname, "..", f), "utf8");

const fayl = j => { const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "eman-")), "t.json"); fs.writeFileSync(f, JSON.stringify(j)); return f; };
const ISTISNA_ID = "2129566527934370005", UZAQ = "2129558977931272252";

test("repo list: starts without blocked items; the owner exception for the wheelchair video is in it", () => {
  const j = JSON.parse(rd(".github/video-tehlukesizlik.json"));
  assert.deepEqual(j.items, []);
  assert.ok(j.istisna.some(o => o.id === ISTISNA_ID && /x\.com\/Rainmaker1973\/status\/2129566527934370005/.test(o.link)));
  assert.equal(VE.blokSebebi({ id: ISTISNA_ID, sourceUrl: `https://x.com/Rainmaker1973/status/${ISTISNA_ID}` }, { env: {} }), "");
  const ids = j.istisna.map(o => o.id);
  assert.equal(new Set(ids).size, ids.length, "istisna siyahısında eyni video bir dəfədir");
  assert.equal(ids.filter(id => id === "2137901448553808204").length, 1);
  assert.equal(VE.istisnaVar({ id: "2137901448553808204", sourceUrl: "https://x.com/Rainmaker1973/status/2137901448553808204" }, {}), true);
});

test("file list: blocked by id, by status link, by video hash; the exception overrides all of them", () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "emanv-")); fs.writeFileSync(path.join(d, "video.mp4"), "klip-baytlari");
  const h = VE.sha(path.join(d, "video.mp4"));
  const env = { VIDEO_TEHLUKESIZLIK: fayl({ items: [{ id: "111111", sebeb: "azyaşlı" }, { link: "https://x.com/a/status/222222?s=20" }, { hash: h }], istisna: [] }) };
  assert.match(VE.blokSebebi({ id: "111111" }, { env }), /təhlükəsizlik bloku/);
  assert.match(VE.blokSebebi({ id: "x", sourceUrl: "https://x.com/a/status/222222" }, { env }), /təhlükəsizlik bloku/);
  assert.match(VE.blokSebebi({ id: "x" }, { env, dir: d }), /eyni video faylı/);
  assert.equal(VE.blokSebebi({ id: "başqa" }, { env }), "");
  const env2 = { VIDEO_TEHLUKESIZLIK: fayl({ items: [{ id: "111111" }, { hash: h }], istisna: [{ id: "111111" }] }) };
  assert.equal(VE.blokSebebi({ id: "111111" }, { env: env2 }), "", "istisna blokdan üstündür");
});

test("sahibRedd: a safety rejection is stored in state.emn (sticky); translation/transient/our own errors are not", () => {
  const st = {}, now = Date.parse("2026-12-09T10:00:00Z");
  VD.sahibRedd(st, UZAQ, "X videosu: ötürülür (kadr: kadrda azyaşlıya zorakılıq (Decision) — kadr 10, bal 0.52 ≥ 0.45)", now);
  assert.ok(st.emn?.[UZAQ], "azyaşlı rəddi qalıcıdır");
  const s2 = {};
  VD.sahibRedd(s2, "1", "X videosu: ötürülür (tərcümə ikinci dəfə də yoxlamadan keçmədi — [4] «Bu, əlil arabasında olan başqa bir uşağı da sevindirir.»: orijinalın mənası deyil)", now);
  assert.equal(s2.emn, undefined, "tərcümə rəddi (bizim xəta) qalıcı deyil");
  const s3 = {};
  VD.sahibRedd(s3, "2", "Gemini cavab vermir (kvota)", now);
  assert.equal(s3.emn, undefined);
});

test("sahibNovbe: a safety-rejected item stays closed through the counter reset, a «tekrar» patch and the cache-bust retry; the owner exception reopens it", () => {
  const now = Date.parse("2026-12-09T12:00:00Z"), items = [{ id: UZAQ, a: "x", u: "u", dur: 30, tekrar: "2026-12-09T11:00:00.000Z", tekrarBot: 1 }];
  const st = { sq: { [UZAQ]: { n: 1, t: Math.floor(Date.parse("2026-12-09T09:00:00Z") / 1000), qati: 1, sebeb: "X videosu: ötürülür (kadr: kadrda azyaşlıya zorakılıq (Decision) — kadr 10, bal 0.52)" } } };
  const evvel = process.env.VIDEO_TEHLUKESIZLIK;
  try {
    process.env.VIDEO_TEHLUKESIZLIK = fayl({ items: [], istisna: [] });
    assert.equal(VD.sahibNovbe(st, now, { items }).item, null, "tekrar yamağı açmır");
    assert.ok(st.emn[UZAQ]);
    st.sq[UZAQ] = {}; // sayğac sıfırlanıb
    assert.equal(VD.sahibNovbe(st, now, { items }).item, null, "sayğac sıfırlansa da bağlıdır");
    process.env.VIDEO_TEHLUKESIZLIK = fayl({ items: [], istisna: [{ id: UZAQ, qeyd: "sahib" }] });
    assert.equal(VD.sahibNovbe(st, now, { items }).item?.id, UZAQ, "açıq istisna açır");
  } finally { if (evvel === undefined) delete process.env.VIDEO_TEHLUKESIZLIK; else process.env.VIDEO_TEHLUKESIZLIK = evvel; }
});

test("the persistent block is checked at selection and before posting on every network, including the deferred YouTube/TikTok upload", () => {
  const sv = rd(".github/scripts/sosial-video.cjs");
  assert.match(sv, /usq = VE\.blokSebebi\(x, \{ env, state: args\.state \}\) \|\| usq;/, "seçim");
  assert.match(sv, /VE\.blokSebebi\(\{ \.\.\.meta, \.\.\.x \}, \{ env, state, dir \}\)[^]*?heç bir şəbəkəyə paylaşılmır/, "paylaşımdan əvvəl, bütün şəbəkələr");
  assert.match(sv, /VE\.blokSebebi\(x, \{ env, state: null, dir \}\); if \(eb\) \{ log\(`\$\{net\.name\}: video ötürülür/, "hər şəbəkə");
  assert.match(rd(".github/scripts/youtube.cjs"), /VE\.blokSebebi\(v\.m, \{ env/, "YouTube (sonra göndər də)");
  assert.match(rd(".github/scripts/tiktok.cjs"), /VE\.blokSebebi\(v\.m, \{ env/, "TikTok (sonra göndər də)");
  const yy = rd(".github/workflows/video-yeniden.yml"), ey = (yy.match(/video-eman\.cjs/g) || []).length, js = (yy.match(/video-tehlukesizlik\.json/g) || []).length;
  assert.ok(ey >= 1 && js >= 1, "sonra göndər işi bloku faylını yükləyir");
});

test("tez-mode log label is «tez rejim» (the AI gate sets GEMINI_TEZ for its own non-urgent calls on purpose; the label no longer claims «təcili»); the urgent selection restores the flag", () => {
  const ss = rd(".github/scripts/video-ssenari.cjs");
  assert.doesNotMatch(ss, /" \(təcili\)"/);
  assert.match(ss, /" \(tez rejim\)"/);
  const sv = rd(".github/scripts/sosial-video.cjs");
  assert.match(sv, /try \{ x = await teciliSec0\(a\); return x; \} finally \{ VS\.tez\(Boolean\(x\)\); \}/);
  const VS = require("../.github/scripts/video-ssenari.cjs");
  VS.tez(false); assert.equal(VS.tezMi({}), false);
});

test("Bir seçimdə sabit siyahı, hər namizəddə canlı rədd, növbəti seçim və dərcdə təzə qayda",t=>{
  const x={id:UZAQ}, y={id:ISTISNA_ID}, state={emn:{}};
  const file=fayl({items:[x],istisna:[x]}), env={VIDEO_TEHLUKESIZLIK:file};
  t.after(()=>fs.rmSync(path.dirname(file),{recursive:true,force:true}));
  const sec=VE.secimUcun(env);
  assert.equal(sec.istisnaVar(x),true);
  assert.equal(sec.blokSebebi(x,{state}),"");
  assert.equal(sec.blokSebebi(y,{state}),"");
  state.emn[y.id]={sebeb:"rədd"};
  assert.match(sec.blokSebebi(y,{state}),/təhlükəsizlik rəddi/);
  fs.writeFileSync(file,JSON.stringify({items:[x],istisna:[]}));
  assert.equal(sec.istisnaVar(x),true);
  assert.match(VE.blokSebebi(x,{env,state}),/təhlükəsizlik bloku/);
  const yeni=VE.secimUcun(env);
  assert.equal(yeni.istisnaVar(x),false);
  assert.match(yeni.blokSebebi(x,{state}),/təhlükəsizlik bloku/);
});
