"use strict";
const test = require("node:test"), assert = require("node:assert/strict");
const fs = require("node:fs"), path = require("node:path"), os = require("node:os");
const {EventEmitter} = require("node:events");
const H = require("../.github/scripts/v2/hal.cjs");
const Q = require("../.github/scripts/v2/qayda.cjs");
const now = Date.parse("2026-12-15T16:09:00Z");
const namelum = {id:"tg-a/10",nov:"tg",m:"xeber",title:"Yeni qərarla bağlı açıqlama verildi",
  publishedAt:new Date(now-20000).toISOString()};
const yerli = {...namelum,id:"tg-b/11",title:"Bakıda metro stansiyası açılıb"};
function sinaq(t) {
  const file = require.resolve("../.github/scripts/v2/montaj.cjs");
  delete require.cache[file];
  const M = require(file), dir = fs.mkdtempSync(path.join(os.tmpdir(),"xeber-novbe-"));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const state = H.bos(), jobs = [];
  function baslat(_,args,opt) {
    const child = new EventEmitter();
    child.send = m => jobs.push({...m,timeout:opt.timeout,bitir(hokm) {
      fs.writeFileSync(path.join(m.dir,"video.mp4"),m.x.id);
      child.emit("message",{hazir:{sec:{...m.x,_az:hokm}}});
    },xeta:sebeb=>child.emit("message",{sebeb})});
    return child;
  }
  return {M,state,jobs,poll:(list,ms=0,oyat)=>M.hazirla(list,{dir,state,baslat,oyat,env:{},now:now+ms,log(){}})};
}

test("dolu təsdiq növbəsi xəbəri saxlamır, gözləyən iki montajın faylları ayrıdır",t=>{
  const {state,jobs,poll} = sinaq(t);
  const adi = {id:"maraq",m:"maraqli"};
  poll([adi]);
  state.gozle = Array.from({length:4},(_,i)=>({id:"g"+i,t:now-600000,until:now+3600000}));
  jobs[0].bitir(false);
  poll([namelum]);
  jobs[1].bitir(false);
  assert.equal(poll([namelum,yerli],12000),null);
  assert.deepEqual(jobs.map(j=>j.x.id),[adi.id,namelum.id,yerli.id]);
  assert.equal(new Set(jobs.map(j=>j.dir)).size,3);
  jobs[2].bitir(true);
  assert.equal(poll([yerli],24000).sec.id,yerli.id);
  assert.equal(poll([adi,namelum],36000),null);
  state.gozle = [];
  const ready = [poll([],48000),poll([],60000)];
  assert.deepEqual(new Set(ready.map(r=>r.sec.id)),new Set([adi.id,namelum.id]));
  for (const r of ready) {
    assert.equal(fs.readFileSync(r.out,"utf8"),r.sec.id);
    assert.equal(Q.avtomatik(r.sec),false);
  }
  assert.equal(jobs.length,3);
  assert.equal(poll([]),null);
});

test("naməlum xəbərin ilkin yoxlaması da ilk dərc vaxtına tabedir",t=>{
  const {M,poll,jobs,state} = sinaq(t);
  state.teklifler = [{t:now}];
  const x = {...namelum,_derc:now-160000};
  poll([x]);
  assert.equal(jobs[0].xeber,true);
  assert.equal(jobs[0].timeout,80000);
  assert.equal(M.xeberVaxti(x,()=>now+79999,undefined,undefined,true).bitdi(),false);
  const vaxt = M.xeberVaxti(x,()=>now+80000,undefined,undefined,jobs[0].xeber);
  assert.equal(vaxt.bitdi(),true);
  assert.equal(M.xeberVaxti(x,()=>now+80000).bitdi(),false);
});

test("ikinci xarici nəticə əvvəlki faylı əvəz etmir, yeni yerli xəbərə yer qalır",t=>{
  const {poll,jobs,state} = sinaq(t);
  state.teklifler = [{t:now}];
  const ikinci = {...namelum,id:"ikinci",title:"Günün digər maraqlı məqamları"};
  poll([namelum]);
  jobs[0].bitir(false);
  poll([namelum,ikinci],12000);
  assert.equal(jobs[1].x.id,ikinci.id);
  assert.notEqual(jobs[0].dir,jobs[1].dir);
  jobs[1].bitir(false);
  poll([namelum,ikinci,yerli],24000);
  assert.equal(jobs[2].x.id,yerli.id);
  jobs[2].bitir(true);
  assert.equal(poll([],36000).sec.id,yerli.id);
  assert.ok(state.baxildi[ikinci.id]>now+24000);
  const ilk = poll([],180000);
  assert.equal(ilk.sec.id,namelum.id);
  assert.equal(fs.readFileSync(ilk.out,"utf8"),namelum.id);
  assert.equal(poll([],180000),null);
});

test("kadr hökmü texniki xəta kimi təkrarlanmır",t=>{
  const {poll,jobs,state} = sinaq(t);
  for (const [i,[sebeb,kod]] of [["Kadr rəddi","redd"],["Kadr cavabı natamam","natamam"],["Kadr emalı","emal"]].entries()) {
    const x = {...yerli,id:"video"+i};
    poll([x]); jobs[i].xeta(sebeb+" yoxlanmadı"); poll([]);
    assert.equal(state.montaj.xeber.xeta,kod);
    assert.equal(state.baxildi[x.id],now+300000);
  }
});

test("Mənbə sahəsinin beş fərqli xətası kadr mətni olmadan ayrılır", t=>{
  const {poll,jobs,state} = sinaq(t);
  const q = {tip:"loqo",box_2d:[25,50,175,260]};
  const hall = [
    [{yazilar:[{}]},"sahe_yazi"],
    [{ortuk:[{}]},"sahe_menbe"],
    [{ortuk:[q],yazilar:[q]},"sahe_kesisme"],
    [{ortuk:[{...q,box_2d:[0,0,900,900]}]},"sahe_olcu"],
    [{ortuk:Array.from({length:13},(_,i)=>({...q,box_2d:[i,10,i+2,100]}))},"sahe_say"]
  ];
  for(const [i,[j,kod]] of hall.entries()){
    poll([{...yerli,id:"sahe"+i}]);
    jobs[i].xeta(require("../.github/scripts/v2/yoxla.cjs").tehlukesizlikOxu(j).ortukXeta);
    poll([]);
    assert.equal(state.montaj.xeber.xeta,kod);
  }
});

test("Uğursuz montajın yerini gözləyən ikinci yerli xəbər planlı fasiləni gözləmir",t=>{
  const {poll,jobs}=sinaq(t);
  const ikinci={...yerli,id:"tg-f/22",title:"Şəkidə körpü açılıb"};
  let say=0;
  const oyat=()=>say++;
  poll([yerli],0,oyat);
  jobs[0].xeta("Kadr rəddi");
  assert.equal(say,1);
  poll([yerli,ikinci],500,oyat);
  assert.equal(say,2);
  poll([yerli,ikinci],1000,oyat);
  assert.deepEqual(jobs.map(j=>j.x.id),[yerli.id,ikinci.id]);
});
