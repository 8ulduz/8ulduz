"use strict";
const test = require("node:test"), assert = require("node:assert/strict");
const fs = require("node:fs"), path = require("node:path"), os = require("node:os");
const D = require("../.github/scripts/v2/kino-dil.cjs");
const az = { audio:true, dil:"az", dil_p:0.7, soz:20 };
const zeif = { ...az, dil_p:0.69 };
test("Arxiv və tam filmdə kəsim yalnız ölçülmüş fasiləyə düşür", () => {
  const K = require("../.github/scripts/video-kino.cjs");
  const y = {olculen_s:60,nitq_vaxtlari:[[0,14],[14,28],[28,42],[42,55],[55,60]]};
  assert.ok(K.fasileSec(y,150,true).yox);
  const v = {...y,nitq_vaxtlari:[[0,13],[13,26],[28,40],[40,51],[52,60]]};
  assert.equal(K.fasileSec(v,150,true).s,51.4);
  const tam = K.fasileSec({...y,olculen_s:100,nitq_vaxtlari:[[0,12],[13,25],[25,40],[40,54],[54,66],[68,81],[81,95]]},100);
  assert.ok(tam.b>=12 && tam.b<13 && tam.s>66 && tam.s<68 && tam.s-tam.b<=K.KINO_KLIP_MAX_S);
});
test("kino səsi mətnə çevrilmədən nitqin müddəti və dili təsdiqlənir", () => {
  const ses = { ...az, yalniz_dil:true, nitq_s:8, soz:0, metn:"", hisseler:[] };
  const {r,isler} = yoxla([{...ses,dil_p:0.55},ses]);
  assert.equal(r.ok,true);
  assert.equal(isler.length,2);
  assert.ok(isler.every(i=>i.env.YAZI_YALNIZ_DIL==="1"));
  assert.equal(yoxla([{...ses,dil:"tr"}]).r.ok,false);
  assert.equal(yoxla([{...ses,nitq_s:7.9}]).r.ok,false);
  assert.equal(yoxla([{...ses,nitq_s:0}]).r.kod,"nitq_yox");
});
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

test("Arxiv dialoqunda az/tr qeyri-müəyyəndirsə yalnız səs ayrıca yoxlanır, mətn yaradılmır",async t=>{
  const A=require("../.github/scripts/v2/altyazi.cjs");
  const ses={mime_type:"audio/mpeg",data:"abc"};
  t.mock.method(A,"sesHissesi",(file,rows)=>{
    assert.equal(file,"arxiv.mp4");
    assert.deepEqual(rows,[{b:0,s:35}]);
    return ses;
  });
  let say=0;
  const yoxla=async (data, cavab)=>D.arxiv("arxiv.mp4",{
    env:{},audio:true,duration:35,
    yaz:(_file,{env})=>{
      assert.equal(env.YAZI_YALNIZ_DIL,"1");
      assert.equal(env.YAZI_IKINCI,"0");
      return data;
    },
    gemini:async parts=>{
      say++;
      assert.equal(parts.length,2);
      assert.deepEqual(parts[0],{inline_data:ses});
      assert.ok(!parts[1].text.includes("arxiv.mp4"));
      return JSON.stringify(cavab);
    }
  });
  const y={audio:true,soz:0,nitq_s:27.4,yalniz_dil:true,dil:"az",dil_p:.183};
  for(const dil of ["az","tr"]){
    const r=await yoxla({...y,dil},{dil:"az"});
    assert.equal(r.ok,true);
    assert.equal(r.danisiq.sesTesdiqi,true);
    assert.equal(r.danisiq.dil,"az");
    assert.equal(r.danisiq.soz,0);
  }
  for(const dil of ["tr","digər","bilinmir"]) assert.equal((await yoxla(y,{dil})).kod,"dil");
  for(const x of [null,{dil:"az",metn:"yox"},{dil:"AZ"}]) assert.equal((await yoxla(y,x)).kod,"xidmet");
  assert.equal(say,8);
  for(const x of [{dil:"ru"},{dil:"tr",dil_p:.94},{nitq_s:7.9},{nitq_s:0},{audio:false}])
    assert.equal((await yoxla({...y,...x},{dil:"az"})).ok,false);
  assert.equal((await yoxla({...y,dil_p:.98})).ok,true);
  assert.equal(say,8);
});
