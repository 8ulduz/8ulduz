// «[sağlamlıq]» issue-ları və «Video getmir» siqnalı (2026-12-03 auditi, docs/proses-xeritesi.md boşluq 1): .github/scripts/saglamliq.cjs,
// paylasim-nezaret.cjs videoFasile. Video getməyəndə (Gemini kvotası, token, növbə, GitHub insidenti) bu yalnız işlərin jurnalında qalırdı.
const test = require("node:test");
const assert = require("node:assert/strict");
const SQ = require("../.github/scripts/saglamliq.cjs");
const N = require("../.github/scripts/paylasim-nezaret.cjs");

const cavab = (status, j) => ({ ok: status < 300, status, json: async () => j, text: async () => JSON.stringify(j) });
function saxtaIssue(aciq = []) {
  const st = { aciq: [...aciq], acildi: [], serh: [], baglandi: [], sorgu: 0 };
  const f = async (u, o = {}) => {
    st.sorgu++;
    if (/\/issues\?state=open/.test(u)) return cavab(200, st.aciq);
    if (/\/issues$/.test(u) && o.method === "POST") { const b = JSON.parse(o.body); st.acildi.push(b); st.aciq.push({ number: 9, title: b.title }); return cavab(201, { number: 9 }); }
    if (/\/issues\/(\d+)\/comments$/.test(u)) { st.serh.push(JSON.parse(o.body).body); return cavab(201, {}); }
    if (/\/issues\/(\d+)$/.test(u) && o.method === "PATCH") { const n = Number(u.match(/(\d+)$/)[1]); st.baglandi.push(n); st.aciq = st.aciq.filter(i => i.number !== n); return cavab(200, {}); }
    throw new Error(`gözlənilməz sorğu: ${u}`);
  };
  return { st, f };
}
const ENV = { GH_TOKEN: "gh", GITHUB_REPOSITORY: "8ulduz/8ulduz" };

test("sağlamlıq: an issue opens once per problem, a second one is never opened, and it closes itself on recovery", async () => {
  const g = saxtaIssue([{ number: 3, title: "[sağlamlıq] Başqa şey" }, { number: 4, title: "[sağlamlıq] Video getmir", pull_request: {} }]);
  assert.deepEqual(await SQ.bildir(ENV, { ad: "Video getmir", problem: "2 saatdır video yoxdur" }, g.f), { hal: "acildi", nomre: 9 });
  assert.equal(g.st.acildi[0].title, "[sağlamlıq] Video getmir", "PR eyni adla issue sayılmır");
  assert.deepEqual(await SQ.bildir(ENV, { ad: "Video getmir", problem: "hələ də yoxdur" }, g.f), { hal: "aciq", nomre: 9 });
  assert.equal(g.st.acildi.length, 1, "ikinci issue açılmır");
  assert.deepEqual(await SQ.bildir(ENV, { ad: "Video getmir", problem: "", berpa: "Bərpa olundu: son video 5 dəqiqə əvvəl getdi." }, g.f), { hal: "baglandi", nomre: 9 });
  assert.deepEqual(g.st.serh, ["Bərpa olundu: son video 5 dəqiqə əvvəl getdi."]);
  assert.deepEqual(g.st.baglandi, [9]);
  assert.deepEqual(await SQ.bildir(ENV, { ad: "Video getmir", problem: "" }, g.f), { hal: "yaxsi" });
  assert.equal(g.st.baglandi.length, 1, "başqa issue-ya toxunulmur");
  await assert.rejects(SQ.bildir(ENV, { ad: "X", problem: "y" }, async () => cavab(403, {})), /GitHub 403/, "xəta çağırana çatır (o udur)");
});

const NOW = Date.parse("2026-12-03T10:00:00Z");   // Bakı 14:00
const video = (net, deqOnce, o = {}) => ({ net, t: Math.floor(NOW / 1000) - deqOnce * 60, basliq: "x", ...o });

test("video getmir: in Baku 10–23, both Instagram and Facebook silent for 2 hours is a problem; unread networks decide nothing", () => {
  assert.equal(N.FASILE.deq, 120);
  assert.deepEqual([N.FASILE.saat[0], N.FASILE.saat[1]], [10, 23]);
  let v = N.videoFasile([video("instagram", 30), video("facebook", 200)], [], NOW);
  assert.equal(v.yaxsi, true, "bir şəbəkəyə getmək bəs edir");
  assert.equal(v.deqOnce, 30);
  v = N.videoFasile([video("instagram", 130), video("facebook", 125), video("instagram", 5, { sekil: true })], [], NOW);
  assert.equal(v.problem, true, "şəkilli post video sayılmır");
  assert.equal(v.deqOnce, 125);
  assert.equal(N.videoFasile([], [], NOW).problem, true, "son 24 saatda heç video yoxdur");
  assert.equal(N.videoFasile([], [], NOW).deqOnce, null);
  const gece = Date.parse("2026-12-03T20:30:00Z");   // Bakı 00:30
  v = N.videoFasile([video("instagram", 600)], [], gece);
  assert.equal(v.problem, false, "gecə issue açılmır");
  assert.equal(v.yaxsi, false, "gecə açıq issue da bağlanmır (yalnız video gedəndə)");
  assert.match(N.videoFasile([], ["instagram: (#4) Application request limit reached"], NOW).qerar, /instagram oxunmadı/);
  assert.match(N.videoFasile([], ["facebook/instagram açarı: token"], NOW).qerar, /instagram, facebook oxunmadı/);
  assert.match(N.videoFasile([], ["FB_PAGE_TOKEN yoxdur — Instagram və Facebook oxunmur"], NOW).qerar, /oxunmadı/);
  assert.equal(N.videoFasile([], ["youtube: kvota"], NOW).problem, true, "YouTube-un xətası qərara təsir etmir");
  assert.equal(N.videoFasile([], [], NOW, { deq: 0 }).qerar, "söndürülüb");
  const m = N.videoFasileMetn(N.videoFasile([video("instagram", 130)], [], NOW), [{ tip: "hava", gun: "2026-12-03" }], 120);
  assert.match(m, /130 dəqiqədir video getməyib \(hədd 120 dəqiqə, Bakı 10:00–23:00\)/);
  assert.match(m, /Instagram 11:50 \(Bakı\), Facebook son 24 saatda yoxdur/);
  assert.match(m, /Aktiv bloklar \(nəzarətçi\): hava 2026-12-03/);
  assert.match(m, /özü bağlanacaq/);
});

// Nəzarətçinin bir yoxlaması: platformanın siyahısı → «[sağlamlıq] Video getmir» issue-su; video gedəndə özü bağlanır.
function dunya(ig) {
  const g = saxtaIssue();
  const f = async (u, o = {}) => {
    if (/graph\.facebook\.com\/[^/]+\/\d+\?fields=access_token/.test(u)) return cavab(200, { access_token: "PT", instagram_business_account: { id: "17841" } });
    if (/\/17841\/media/.test(u)) return cavab(200, { data: ig() });
    if (/\/video_reels|\/videos|\/posts\?/.test(u)) return cavab(200, { data: [] });
    if (/contents\/dayan\.json\?ref=video-dayan/.test(u)) return cavab(200, { content: Buffer.from(JSON.stringify({ qv: N.QAYDA_V, bloklar: [], gorulen: {} })).toString("base64"), sha: "s" });
    return g.f(u, o);
  };
  return { st: g.st, f };
}
const IG = (id, deqOnce) => ({ id, caption: `Xəbər ${id}`, timestamp: new Date(NOW - deqOnce * 60e3).toISOString().replace("Z", "+0000"),
  permalink: `https://www.instagram.com/reel/${id}/`, media_type: "VIDEO", media_url: `https://cdn/${id}.mp4` });

test("nəzarətçi: two silent hours open «[sağlamlıq] Video getmir»; the next video closes it; a dry run writes nothing", async () => {
  let ig = [IG("a1", 150)];
  const w = dunya(() => ig), env = { FB_PAGE_TOKEN: "tok", FB_PAGE_ID: "1470", ...ENV }, logs = [];
  const r = await N.isle({ env, f: w.f, now: NOW, log: s => logs.push(s), iz: () => null, bilinen: {} });
  assert.equal(r.vf.problem, true, logs.join("\n"));
  assert.equal(w.st.acildi.length, 1);
  assert.equal(w.st.acildi[0].title, "[sağlamlıq] Video getmir");
  assert.match(w.st.acildi[0].body, /150 dəqiqədir video getməyib/);
  assert.ok(logs.some(s => /^::warning::nəzarətçi: 150 dəqiqədir Instagram və Facebook-a video getmir \(issue: acildi\)/.test(s)));
  await N.isle({ env, f: w.f, now: NOW + 15 * 60e3, log: () => {}, iz: () => null, bilinen: {} });
  assert.equal(w.st.acildi.length, 1, "15 dəqiqə sonra ikinci issue yoxdur");
  ig = [IG("a2", 3), IG("a1", 150)];
  await N.isle({ env, f: w.f, now: NOW, log: () => {}, iz: () => null, bilinen: {} });
  assert.deepEqual(w.st.baglandi, [9], "video getdi: issue özü bağlandı");
  const q = dunya(() => [IG("a1", 150)]), qlogs = [];
  await N.isle({ env: { ...env, NEZARET_QURU: "1" }, f: q.f, now: NOW, log: s => qlogs.push(s), iz: () => null, bilinen: {} });
  assert.equal(q.st.sorgu, 0, "quru rejim: issue sorğusu yoxdur");
  assert.ok(qlogs.some(s => /quru rejim — «video getmir» issue-su açılardı/.test(s)));
  const z = dunya(() => [IG("a1", 150)]);
  await N.isle({ env: { ...env, VIDEO_FASILE_DEQ: "0" }, f: z.f, now: NOW, log: () => {}, iz: () => null, bilinen: {} });
  assert.equal(z.st.sorgu, 0, "VIDEO_FASILE_DEQ=0 — söndürülüb");
});
