"use strict";
const test = require("node:test"), assert = require("node:assert/strict");
const fs = require("node:fs"), path = require("node:path"), os = require("node:os");
const { EventEmitter } = require("node:events");
const M = require("../.github/scripts/v2/montaj.cjs");
const H = require("../.github/scripts/v2/hal.cjs");
const Q = require("../.github/scripts/v2/qayda.cjs");
const TG = require("../.github/scripts/v2/tg-api.cjs");
const S = require("../.github/scripts/v2/sahib.cjs");
const now = Date.parse("2026-12-26T09:10:00Z");
const a = {id:"tg-a/10",nov:"tg",m:"xeber",_az:true,title:"Bakıda metro stansiyası açıldı",publishedAt:new Date(now-90000).toISOString()};
const b = {...a,id:"tg-b/23",title:"Sumqayıtda futbol yarışına start verildi",publishedAt:new Date(now-30000).toISOString()};
const sahib = {id:"emr",sahib:true,tur:"tgfile"};

function qur(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(),"8u-montaj-"));
  t.after(()=>{ M.isler.clear(); fs.rmSync(dir,{recursive:true,force:true}); });
  const state = H.bos(), isler = [], log = [], oyat = t.mock.fn();
  const opts = {dir,state,env:{},now,log:s=>log.push(s),oyat,baslat:(_,args,{timeout})=>{
    const child = new EventEmitter();
    child.send = ({x})=>isler.push({x,timeout,child});
    return child;
  }};
  return {opts,isler,log,state,oyat,poll:(list=[])=>M.hazirla(list,opts)};
}

for (const sebeb of ["qovluq","fork","IPC"]) test(sebeb+" xətası yalnız öz xəbərinin cəhdini bitirir", t=>{
  const {opts,state,isler,log,poll} = qur(t);
  const baslat = opts.baslat, kill = t.mock.fn();
  if (sebeb==="qovluq") fs.writeFileSync(path.join(opts.dir,"xeber"),"");
  else {
    let say = 0;
    opts.baslat = (...args)=>{
      if (say++) return baslat(...args);
      if (sebeb==="fork") throw Error("məxfi");
      return Object.assign(new EventEmitter(),{kill,send(){ throw Error("məxfi"); }});
    };
  }
  assert.equal(poll([a,b]),null);
  assert.deepEqual(isler.map(v=>v.x.id),[b.id]);
  assert.equal(kill.mock.callCount(),sebeb==="IPC" ? 1 : 0);
  assert.equal(state.cehd[a.id],1);
  assert.ok(state.baxildi[a.id]>now);
  assert.doesNotMatch(log.join(" "),/məxfi/);
  isler[0].child.emit("message",{hazir:{sec:b}});
  assert.equal(poll().sec.id,b.id);
  assert.equal(M.yarimciq(),false);
});

test("işçi açılmayanda ən az 90 saniyəsi qalan xəbər yalnız bir qısa təkrar alır",t=>{
  const {opts,state,poll} = qur(t);
  opts.baslat = ()=>{ throw Error("EAGAIN"); };
  const vaxt = now-Q.TEZE_MAX_SAN*1000+90000;
  const gec = {...b,_derc:vaxt-1};
  poll([a,gec]);
  assert.equal(state.baxildi[a.id],now+Q.POLL_MS);
  assert.equal(state.baxildi[b.id],now+300000);
  opts.now += Q.POLL_MS;
  poll([gec]);
  assert.equal(state.cehd[b.id],1);
  // Vaxt hələ kifayət edəndə də ikinci xətaya qısa təkrar verilmir.
  poll([a,{...b,id:"hedd",_derc:vaxt+Q.POLL_MS}]);
  assert.equal(state.baxildi.hedd,opts.now+Q.POLL_MS);
  assert.equal(state.cehd[a.id],2);
  assert.equal(state.baxildi[a.id],opts.now+300000);
});

test("IPC xətasından sonra çıxış və gecikmiş cavab eyni işi yenidən bitirmir",t=>{
  const {opts,oyat,state,poll} = qur(t);
  let cavab;
  const child = new EventEmitter();
  opts.baslat = ()=>Object.assign(child,{kill:t.mock.fn(),send(_,cb){ cavab=cb; }});
  poll([a]);
  cavab(Error("IPC"));
  child.emit("error",Error("IPC"));
  child.emit("exit",1);
  child.emit("message",{hazir:{sec:a}});
  assert.equal(poll(),null);
  assert.equal(oyat.mock.callCount(),1);
  assert.equal(child.kill.mock.callCount(),1);
  assert.equal(state.cehd[a.id],1);
  assert.equal(M.yarimciq(),false);
});

test("şəxsi fayl və Telegram xəbərinin ayrı yükləmə xətaları dövrəni oyadır",async t=>{
  const {poll,oyat,state,isler} = qur(t);
  t.mock.method(S,"hazirla",async()=>{ throw Error("xəta"); });
  t.mock.method(TG,"hazirla",async()=>({ok:false,sebeb:"Telegram fasilədədir"}));
  poll([sahib,{...a,_tgApi:true}]);
  await Promise.resolve();
  assert.equal(oyat.mock.callCount(),2);
  assert.equal(isler.length,0);
  assert.equal(poll(),null);
  assert.equal(state.cehd[a.id],1);
  assert.equal(state.cehd[sahib.id],1);
  assert.equal(M.yarimciq(),false);
});

test("Telegram növbəsi və yükləmə də 10 dəqiqəyə daxildir, vaxtı keçən iş başlamır",async t=>{
  const {poll,oyat,isler} = qur(t);
  let saat = now;
  const cavab = [];
  t.mock.method(Date,"now",()=>saat);
  t.mock.method(TG,"hazirla",x=>new Promise(resolve=>cavab.push(()=>resolve({ok:true,x}))));
  poll([{...a,_tgApi:true},{...b,_tgApi:true}]);
  saat += 40000;
  cavab[0]();
  await Promise.resolve();
  assert.equal(isler[0].timeout,470000);
  saat = now+570000;
  cavab[1]();
  await Promise.resolve();
  assert.equal(isler.length,1);
  assert.equal(oyat.mock.callCount(),1);
  poll();
  assert.equal(M.isler.has("xeber2"),false);
});

test("dayanandan sonra yüklənən fayllar yeni montaj açmır",async t=>{
  const {poll,oyat,isler} = qur(t);
  for (const m of [S,TG]) t.mock.method(m,"hazirla",async x=>({ok:true,x}));
  poll([sahib,{...a,_tgApi:true}]);
  assert.equal(M.isler.size,2);
  assert.equal(M.dayandir(),0);
  poll([b]);
  await Promise.resolve();
  assert.deepEqual(isler.map(v=>v.x.id),[b.id]);
  assert.equal(oyat.mock.callCount(),0);
  assert.equal(M.isler.get("xeber").id,b.id);
});
