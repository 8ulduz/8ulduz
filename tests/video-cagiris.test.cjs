// Videonun içində abunə çağırışı və onun A/B qolu (koordinator, 2026-12-01; ölçü ig-artim.cjs: Reels əhatəsindən profilə ~0,2% keçir).
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs"), path = require("path");
const V = require("../.github/scripts/video-xeber.cjs");
const A = require("../.github/scripts/ig-artim.cjs");
const SV = require("../.github/scripts/sosial-video.cjs");

const fixture = JSON.parse(fs.readFileSync(path.join(__dirname, "fixtures", "video-xeber.json"), "utf8"));
const AZ = JSON.parse(fs.readFileSync(path.join(__dirname, "../.github/video-dil/az.json"), "utf8"));

// ASS-dən çağırış hadisələri: başlanğıc, son, mərkəz.
function cagirislar(p) {
  const tl = V.timeline(p, null), ass = V.ass(p, tl);
  const sec = t => { const [h, m, s] = t.split(":"); return +h * 3600 + +m * 60 + +s; };
  const ev = ass.split("\n").filter(l => l.startsWith("Dialogue: 6,")).map(l => {
    const f = l.split(","), pos = /\\pos\((\d+),(\d+)\)/.exec(l);
    return { from: sec(f[1]), to: sec(f[2]), cx: +pos[1], cy: +pos[2], text: l };
  });
  const kapsul = ass.split("\n").filter(l => l.startsWith("Dialogue: 5,"));
  return { tl, ev, kapsul };
}

test("çağırış: 2-ci saniyədə və ortada, sonluqdan əvvəl bitir; sonluq kartı qalır; qolsuz videoda yoxdur", () => {
  const p = V.prepare({ ...fixture }, { cats: [], footage: true });
  assert.equal(cagirislar(p).ev.length, 0, "p.cagiris yoxdursa çağırış yoxdur");
  p.cagiris = true;
  const { tl, ev, kapsul } = cagirislar(p), out = tl.outro[0];
  assert.equal(ev.length, kapsul.length);
  assert.ok(ev.length >= 1 && ev[0].from === V.CAGIRIS.at, `ilk an ${ev[0]?.from}`);
  for (const e of ev) assert.ok(e.to <= out - 1 + 1e-6, `çağırış sonluqla toqquşur: ${e.to} > ${out - 1}`);
  if (out >= 14) assert.equal(ev.length, 2, "uzun videoda ortada da var");
  assert.ok(ev.every(e => /Abunə ol/.test(e.text) && /\\t\(0,220,\\fscx112/.test(e.text)), "yazı və yaylı animasiya");
  assert.ok(V.ass(p, tl).includes('"Outro"') || V.ass(p, tl).split("\n").some(l => /,Outro,/.test(l)), "sonluq kartı qalır");
});

test("çağırışın anları: qısa videoda biri və ya heç biri", () => {
  assert.deepEqual(V.cagirisAnlari(4), []);
  assert.deepEqual(V.cagirisAnlari(7), [2]);
  const a = V.cagirisAnlari(30);
  assert.equal(a.length, 2);
  assert.ok(Math.abs(a[1] - (15 - V.CAGIRIS.dur / 2)) < 0.02);
});

test("çağırışın yeri: Instagram düymələrinin zonasından solda, 4:5 lent kəsiyində, başlığı örtmür (uzun və qısa bölmə adı)", () => {
  for (const label of ["Xəbər", "Azərbaycan və dünya iqtisadiyyatı"]) {
    // Başlıq ən çox 2 sətirdir (sahib, 2026-12-06): iri (120) və ən kiçik ölçüyə yaxın (64) başlıq.
    for (const lines of [1, 2]) {
      const title = lines === 1 ? "Bakıda yeni metro stansiyası açıldı" : "Astarada qəza nəticəsində 5 kəndin qaz təchizatı dayandırılıb";
      const p = V.prepare({ ...fixture, title, qisa: "" }, { cats: [], footage: true });
      p.label = label; p.cagiris = true;
      const b = V.blok(p), { ev } = cagirislar(p), h = V.CAGIRIS.h;
      for (const e of ev) {
        const sag = V.LF.right, sol = 2 * e.cx - sag;
        assert.ok(sag < V.PLATFORMA.instagram.sag.x, `sağ kənar ${sag}`);
        assert.ok(sol > V.LF.textX, `sol kənar ${sol}`);
        assert.ok(e.cy - h / 2 >= 285 && e.cy + h / 2 <= V.PLATFORMA.lent45.alt, `y ${e.cy}`);
        assert.ok(e.cy + h / 2 <= b.headTop, `başlığı örtür: ${e.cy + h / 2} > ${b.headTop} (${label}, ${lines})`);
      }
    }
  }
  // Tünd kart: yuxarı zolaqda sağda.
  const p = V.prepare({ ...fixture }, { cats: [], footage: false });
  p.cagiris = true;
  const { ev } = cagirislar(p);
  assert.ok(ev.length >= 1 && ev.every(e => e.cy === 360 && e.cx < 1080 - 72));
});

test("A/B qolu: montaj (cagirisQolu) və hesabat (ig-artim qol) eyni Instagram gününü eyni qola salır", () => {
  for (let d = 0; d < 10; d++) {
    const ms = Date.parse("2026-12-02T10:00:00Z") + d * 86400e3;             // Sakit okean günü: 02:00 PT
    const gun = new Date(A.ptGunBasi(ms)).toISOString().slice(0, 10);
    assert.equal(V.cagirisQolu(ms, {}), A.qol(gun) === "çağırış", gun);
  }
  assert.equal(V.cagirisQolu(Date.now(), { VIDEO_CAGIRIS: "0" }), false);
  assert.equal(V.cagirisQolu(Date.now(), { VIDEO_CAGIRIS: "1" }), true);
  assert.equal(A.qol("2026-12-01"), null, "sınaq 2026-12-02-dən");
});

test("A/B nəticəsi: qol üzrə profil baxışı / 1000 əhatə və öz sayğacın fərqi", () => {
  const D = 86400e3, row = (gun, reach, pv) => { const since = Date.parse(`${gun}T08:00:00Z`); return { gun, since, until: since + D, reach: { v: reach, b: {} }, profile_views: { v: pv, b: {} } }; };
  const gunler = [row("2026-12-01", 9000, 20), row("2026-12-02", 10000, 30), row("2026-12-03", 10000, 20), row("2026-12-04", 5000, 15)];
  const tarix = [{ t: Date.parse("2026-12-02T08:30:00Z"), n: 47 }, { t: Date.parse("2026-12-03T07:30:00Z"), n: 52 }, { t: Date.parse("2026-12-04T08:10:00Z"), n: 53 }];
  const q = A.abNetice({ gunler, tarix });
  const cut = A.qol("2026-12-02");
  assert.ok(cut);
  const tek = cut === "çağırış" ? "yox" : "çağırış";
  assert.deepEqual(q[cut], { gun: 2, reach: 15000, pv: 45, izl: 5, izlGun: 1 });   // 12-02 və 12-04 eyni qol; 12-04-ün sonunda ölçü yoxdur
  assert.equal(q[tek].gun, 1);
  const o = { hesab: { izleyici: 53 }, seriya: [], xeta: [], gunler, tarix, media: [], hekaye: [], olu: {}, at: Date.parse("2026-12-05T10:00:00Z") };
  assert.match(A.cedvel(o), /### Abunə çağırışı A\/B/);
  assert.match(A.setir(o), /A\/B profil baxışı \/ 1000 əhatə: çağırışlı/);
});

test("Instagram mətni: çağırış qolunda ilk sətir qısa çağırışdır (heşteqlərdən və başlıqdan əvvəl), qolsuzda yoxdur", () => {
  const x = { tur: "xeber", title: "Bakıda yeni metro stansiyası açıldı", text: "Stansiya sabah açılır.", link: "https://8ulduz.az/xeber/1/" };
  const a = SV.igText({ ...x, cagiris: true }), b = SV.igText(x);
  assert.equal(a.split("\n")[0], AZ.paylasim.ig_cagiris);
  assert.equal(a.split("\n")[1], x.title);
  assert.ok(!b.includes(AZ.paylasim.ig_cagiris) && b.startsWith(x.title));
  assert.ok(AZ.paylasim.ig_cagiris.length <= 60, "lentdə görünən hissəyə sığır");
});

test("iş axını: PR nümunəsində çağırış həmişə var, canlıda A/B (VIDEO_CAGIRIS dəyişəni)", () => {
  const y = fs.readFileSync(path.join(__dirname, "../.github/workflows/sosial-video.yml"), "utf8");
  assert.ok(y.includes("VIDEO_CAGIRIS: ${{ github.event_name == 'pull_request' && '1' || vars.VIDEO_CAGIRIS }}"));
});
