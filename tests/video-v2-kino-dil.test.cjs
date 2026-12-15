"use strict";
const test = require("node:test"), assert = require("node:assert/strict");
const fs = require("node:fs"), path = require("node:path"), os = require("node:os");
const D = require("../.github/scripts/v2/kino-dil.cjs");
const az = { audio:true, dil:"az", dil_p:0.7, soz:20 };
const zeif = { ...az, dil_p:0.69 };
function yoxla(cavablar, opts = {}) {
  const env = Object.freeze({ YAZI_MODEL:"small", KINO_DINLE_QOVLUQ:os.tmpdir(), ...opts.env });
  const isler = [];
  const r = D.yoxla("sahne.mp4", { audio:opts.audio, env, yaz:(file, {env}) => {
    isler.push({file, env});
    const cavab = cavablar[isler.length-1];
    if (cavab instanceof Error) throw cavab;
    return cavab;
  } });
  return {r,isler};
}

test("kino: zəif az/tr ikinci rəylə dəqiqləşir, təzə keş yalnız kino üçün açılır", t => {
  const qov = fs.mkdtempSync(path.join(os.tmpdir(), "kino-dil-"));
  t.after(() => fs.rmSync(qov, {recursive:true, force:true}));
  for (const dil of ["az","tr"]) {
    const dir = path.join(qov, dil);
    const {r,isler} = yoxla([{...zeif,dil,soz:4}, az], {env:{KINO_DINLE_QOVLUQ:dir, YAZI_SANIYE:"60"}});
    assert.equal(r.ok, true);
    assert.deepEqual(r.danisiq, {...az, ikinci:{dil,dil_p:0.69}});
    assert.deepEqual(isler.map(i=>i.env.YAZI_MODEL), ["small","large-v3-turbo"]);
    assert.ok(isler.every(i=>i.file==="sahne.mp4" && i.env.YAZI_SANIYE==="60" && i.env.YAZI_IKINCI==="0"));
    assert.equal(isler[0].env.VIDEO_DINLE_QOVLUQ, undefined);
    assert.equal(isler[0].env.YAZI_QOVLUQ, undefined);
    assert.equal(isler[1].env.YAZI_QOVLUQ, dir);
    assert.ok(fs.statSync(dir).isDirectory());
  }
});

test("kino: 0,7 və 20 söz məcburidir, aydın dilə və qısa səsə turbo çağırılmır", () => {
  const a = yoxla([az]);
  assert.equal(a.r.ok, true);
  assert.equal(a.isler.length, 1);
  for (const y of [{...az,soz:19}, {...az,dil:"tr"}, {...zeif,dil:"ru"}, {...zeif,soz:3}]) {
    const {r,isler}=yoxla([y]);
    assert.equal(isler.length, 1);
    assert.equal(r.kod, "dil");
    assert.equal(r.qati, true);
  }
  for (const ik of [zeif,{...az,dil_p:0.99,soz:19},{...az,dil:"tr"}])
    assert.equal(yoxla([zeif,ik]).r.kod, "dil");
  for (const env of [{YAZI_IKINCI:"0"}, {YAZI_MODEL:"large-v3-turbo"}])
    assert.equal(yoxla([zeif,az],{env}).r.kod, "dil");
});

test("kino: xidmət xətası təkrar yoxlanır, səssiz klip ayrıca tanınır", () => {
  for (const cavab of [null, new Error("gizli"), {xeta:"gizli"}, {}, {...az,dil_p:1.1}]) {
    for (const list of [[cavab],[zeif,cavab]]) {
      const {r} = yoxla(list);
      assert.equal(r.ok, false);
      assert.equal(r.kod, "xidmet");
      assert.equal(r.qati, false);
      assert.doesNotMatch(r.sebeb,/gizli/);
    }
  }
  assert.equal(yoxla([az], {env:{VIDEO_YAZI:"0"}}).r.kod, "xidmet");
  assert.equal(yoxla([], {audio:false}).isler.length, 0);
  for (const list of [[{audio:false}],[{audio:true,soz:0}],[zeif,{audio:true,soz:0}]]) {
    const {r}=yoxla(list);
    assert.equal(r.kod,"nitq_yox");
    assert.equal(r.qati,true);
  }
});
