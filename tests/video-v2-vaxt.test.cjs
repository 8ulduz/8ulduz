"use strict";
const test = require("node:test"), assert = require("node:assert/strict");
const M = require("../.github/scripts/v2/montaj.cjs");
const Q = require("../.github/scripts/v2/qayda.cjs");
const H = require("../.github/scripts/v2/hal.cjs");
const R = require("../.github/scripts/v2/ritm.cjs");
const now = Date.parse("2026-12-15T16:00:00Z");
const x = {id:"ilk",nov:"tg",m:"xeber",_az:true,title:"Bakıda yeni tunel açılıb",_derc:now-160000,publishedAt:new Date(now-20000).toISOString()};

test("Altı dəqiqə ilk dərcdən hesablanır, FFmpeg və sorğu son saniyəyə qədər işləyə bilir", async()=>{
  let t=now, say=0;
  const log=[];
  const run=(cmd,args,opt)=>{log.push(opt.timeout);return {status:1}};
  const f=async(url,init)=>{say++;return init.signal};
  const a=M.xeberVaxti(x,()=>t,f,run);
  assert.equal(Q.montajQal(t-x._derc),200000);
  a.opts.probe("test");
  const ac=new AbortController();
  const signal=await a.sor("test",{signal:ac.signal});
  assert.equal(signal.aborted,false);
  ac.abort();assert.ok(signal.aborted);
  t+=199900;
  a.opts.probe("test");
  t+=100;
  assert.ok(a.bitdi());
  assert.throws(()=>a.opts.probe("test"),/6 dəqiqə/);
  await assert.rejects(a.sor("test"),/6 dəqiqə/);
  assert.deepEqual(log,[15000,100]);assert.equal(say,1);
  for(const props of [{sahib:true},{kino:true},{_az:false}]){
    const b=M.xeberVaxti({...x,...props},()=>t,f,run);
    assert.equal(b.bitdi(),false);
    b.opts.probe("test");assert.equal(log.at(-1),15000);
  }
});

test("Təzə xəbər hazırdırsa, 7,5 dəqiqəlik üstünlük onu yalnız YouTube-a ayırmır",async()=>{
  const state=H.bos();
  for(const n of ["facebook","instagram"])H.qeydPost(state,x,now-3600001,[n]);
  const p=R.plan(state,now,{});
  assert.equal(p.hesablar.facebook.xeberYer,false);
  assert.equal(p.hesablar.instagram.xeberYer,false);
  const y={...x,id:"son",title:"Sumqayıtda dəniz sahili təmizləndi"};
  const r=await H.rezerv(state,y,{env:{},now});
  assert.deepEqual(r.yalniz.slice(0,2),["facebook","instagram"]);
  assert.ok(R.plan(state,now,{},{...y,id:"sonra"}).az.includes("instagram"));
  const full=H.bos();
  for(let i=0;i<6;i++) H.qeydPost(full,{...x,id:i+1},now-7200000+i*1000,["facebook"]);
  assert.ok(!R.plan(full,now,{},y).az.includes("facebook"));
});

test("Xidmətin fasiləsi önbaxışa aiddir, təzə xəbər bir dəfə vaxtında yenidən yoxlanır",async t=>{
  const fs=require("node:fs"),dir=fs.mkdtempSync(require("node:path").join(require("node:os").tmpdir(),"8u-vaxt-"));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const state=H.bos(), a={...x,_derc:now-20000}, b={id:"b",m:"maraqli"}, list=[];
  const vaxt=M.xeberVaxti(a,()=>now,async()=>({status:429}));
  await vaxt.sor("test:generateContent",{headers:{key:"məxfi"}});
  const ctx={state,dir,env:{},now,log(){},baslat:()=>{
    const child=new (require("node:events").EventEmitter)();
    child.send=({x})=>{list.push(x.id);child.emit("message",{sebeb:"mənbə örtüyü yoxlanmadı",sorgular:vaxt.sorgular})};
    return child;
  }};
  M.hazirla([a,b],ctx);
  assert.equal(state.baxildi[a.id],now+Q.POLL_MS);
  assert.deepEqual(state.montaj.xeber.sorgular,{limit:1,server:0,diger:0,cavab:0});
  M.hazirla([a,{...b,id:"d"}],{...ctx,now:now+Q.POLL_MS});
  assert.deepEqual(list,["ilk","b","ilk"]);
  assert.equal(state.baxildi[a.id],now+Q.POLL_MS+300000);
  M.hazirla([{...b,id:"d"}],{...ctx,now:now+60000});
  assert.equal(list.at(-1),"d");
});

test("Hazır xəbər gözləməni kəsir, paralel göndəriş açılmır", async t => {
  const D=require("../.github/scripts/v2/demon.cjs"), siqnal=D.bildiris();
  const fs=require("node:fs"),dir=fs.mkdtempSync(require("node:path").join(require("node:os").tmpdir(),"8u-siqnal-"));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  t.mock.timers.enable({apis:["setTimeout"]});
  const state=H.bos(), child=new (require("node:events").EventEmitter)();
  child.send=()=>{};
  const opts={state,dir,now,env:{},oyat:siqnal.oyat,log(){},baslat:()=>child};
  assert.ok(!M.hazirla([x],opts));
  let say=0;
  const gozle=()=>siqnal.gozle(12000).then(()=>say++);
  const novbeti=gozle();
  child.emit("message",{addim:"ffmpeg"});
  await Promise.resolve();
  assert.equal(say,0);
  child.emit("message",{hazir:{sec:x}});
  await novbeti;
  assert.ok(M.xeberHazir());
  assert.equal(M.hazirla([],opts).sec.id,x.id);
  assert.ok(!M.xeberHazir());
  siqnal.oyat(); siqnal.oyat();
  await gozle();
  const son=gozle();
  t.mock.timers.tick(11999);
  await Promise.resolve();
  assert.equal(say,2);
  t.mock.timers.tick(1);
  await son;
  assert.equal(say,3);
});

test("Saytın video lenti də 30 saniyə keçən kimi yenilənir", async()=>{
  const D=require("../.github/scripts/v2/demon.cjs"), env={GITHUB_ACTIONS:"true"};
  let say=0;
  const git=async (_,args)=>{ if(args[0]==="fetch" && args.at(-1).endsWith("/main")) say++; };
  await D.lentYenile(env,now,git);
  await D.lentYenile(env,now+29999,git);
  assert.equal(say,1);
  await D.lentYenile(env,now+30000,git);
  assert.equal(say,2);
});

test("Saatlıq yer açılana qədər hazır xəbəri tək YouTube-a sərf etmir, iki yaxın qəbzə bir montaj saxlayır", t=>{
  const fs=require("node:fs"),dir=fs.mkdtempSync(require("node:path").join(require("node:os").tmpdir(),"8u-meta-"));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const state=H.bos(), env={VIDEO_AZ_BOLGU:"minimum",VIDEO_V2_MONTAJ:"1"};
  H.qeydPost(state,{id:"q",sahib:true},now-58*60000,["facebook","instagram"]);
  state.posted[0].vaxt={facebook:now-58*60000,instagram:now-58*60000+10000};
  for (const d of [40,25,1]) H.qeydPost(state,{id:"q"+d,sahib:true},now-d*60000,["facebook","instagram"]);
  const a={...x,id:"hazir",_derc:now-20000};
  let say=0;
  const opts={state,env,dir,log(){},baslat:()=>{
    const c=new (require("node:events").EventEmitter)();
    c.send=({x})=>{say++;c.emit("message",{hazir:{sec:x}});};
    return c;
  }};
  assert.equal(M.hazirla([a],{...opts,now}),null);
  assert.equal(M.hazirla([a],{...opts,now:now+120000}),null);
  const vaxt=now+130000;
  const hazir=M.hazirla([a],{...opts,now:vaxt});
  assert.equal(hazir.sec.id,a.id);
  assert.equal(say,1);
  assert.deepEqual(R.plan(state,vaxt,env,a).az.slice(0,2),["facebook","instagram"]);
  assert.equal(R.xeberGozlesin(R.plan(state,now,env),now,now-220000),false);
});

test("Sahibin alınmayan videosu 10-cu cəhddən 15 dəqiqədən bir yoxlanır, rədd kodu qeydə düşür",async t=>{
  const fs=require("node:fs"),dir=fs.mkdtempSync(require("node:path").join(require("node:os").tmpdir(),"8u-cehd-"));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const s={id:"sahib-1",sahib:true,m:"xeber"},state=H.bos();
  const v=M.xeberVaxti(s,()=>now,async()=>({status:400}));
  await v.sor("test:generateContent");
  assert.deepEqual(v.sorgular,{limit:0,server:0,diger:1,cavab:0,kod:400});
  const baslat=()=>{const c=new (require("node:events").EventEmitter)();c.send=()=>c.emit("message",{sebeb:"xarici replikalar səslə tutuşmadı",sorgular:v.sorgular});return c;};
  for(const [evvel,ara] of [[0,30000],[8,270000],[9,900000],[180,900000]]){
    state.cehd={[s.id]:evvel};state.baxildi={};
    M.hazirla([s],{state,dir,env:{},now,log(){},baslat});
    assert.equal(state.baxildi[s.id],now+ara);
    // Keçici 5xx uzun fasilə yaratmır.
    if (evvel===180) {
      v.sorgular.server=1;state.cehd={[s.id]:evvel};state.baxildi={};
      M.hazirla([s],{state,dir,env:{},now,log(){},baslat});
      assert.equal(state.baxildi[s.id],now+120000);
    }
  }
});

test("Sahib qəti rəddi neçənci cəhddə olursa olsun öyrənir",t=>{
  const fs=require("node:fs"),dir=fs.mkdtempSync(require("node:path").join(require("node:os").tmpdir(),"8u-redd-"));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const bildir=t.mock.method(require("../.github/scripts/sahib-bot.cjs"),"bildir",async()=>{});
  const s={id:"sahib-2",sahib:true,m:"xeber"},state=H.bos();
  const baslat=()=>{const c=new (require("node:events").EventEmitter)();c.send=()=>c.emit("message",{qati:true,kod:"oz_basliq",sebeb:"Başlıq bütöv yerləşmir."});return c;};
  for(const evvel of [0,14,186]){
    state.cehd={[s.id]:evvel};state.baxildi={};
    M.hazirla([s],{state,dir,env:{},now,log(){},baslat});
  }
  assert.equal(bildir.mock.callCount(),3);
  assert.match(bildir.mock.calls[2].arguments[1],/^(?:«sahib-2»: )?Video alınmadı\. Başlıq bütöv yerləşmir/);
});

test("Az və tr nitqində ikinci dil modeli xəbərin vaxtını aparmır, xarici səs şübhəsi yoxlanır",t=>{
  const V=require("../.github/scripts/video-yazi.cjs"), dir=require("node:os").tmpdir();
  const e={VIDEO_DINLE_QOVLUQ:dir,YAZI_YERLI_CEM:"1"};
  // Canlı ölçü: telegrafmedia/42501 az .7, tr .172. İkinci rəy 26 saniyə aparırdı.
  const y={audio:true,yalniz_dil:true,dil:"az",dil_p:.614,az_p:.7,tr_p:.172,nitq_s:20.3,soz:0};
  assert.equal(V.ikinciLazim(y,e),false);
  assert.equal(V.ikinciLazim(y,{VIDEO_DINLE_QOVLUQ:dir}),true,"kino üçün az və tr ayrı qalır");
  assert.equal(V.ikinciLazim({...y,dil_p:.175,az_p:.177,tr_p:.347},e),true,"yerli cəm zəifdirsə səs yoxlanır");
  assert.equal(V.ikinciLazim({...y,az_p:undefined,tr_p:undefined},e),true);
  const isler=[];
  const run=(_,args,opt)=>{
    if(args[0]==="-c")return {status:0};
    isler.push([opt.env.YAZI_MODEL||"small",opt.env.YAZI_PENCERE||""]);
    return {status:0,stdout:JSON.stringify(opt.env.YAZI_MODEL?{...y,dil:"tr",dil_p:.93}:{...y,dil_p:.175,az_p:.177,tr_p:.347})};
  };
  V._sifirla();t.after(()=>V._sifirla());
  const r=V.yaz("v.mp4",{env:e,run});
  assert.deepEqual(isler,[["small",""],["large-v3-turbo","1"]]);
  assert.equal(r.dil,"tr");assert.equal(r.metn,"");
});

test("Baxışda eyni rədd kvotanı yemir, xidmət xətası isə yenidən yoxlanır",t=>{
  const deq=60000, gun=86400e3;
  assert.equal(M.baxisAra("kohne",1),gun);
  assert.deepEqual([1,2].map(n=>M.baxisAra("sekil",n)),[5*deq,gun]);
  assert.deepEqual([1,2].map(n=>M.baxisAra("movzu",n)),[5*deq,gun]);
  assert.deepEqual(["yazi","berpa"].flatMap(k=>[1,2].map(n=>M.baxisAra(k,n))),[5*deq,gun,5*deq,gun]);
  assert.deepEqual([1,2,3,20].map(n=>M.baxisAra("fakt",n)),[5*deq,10*deq,20*deq,360*deq]);
  assert.deepEqual([1,3,20].map(n=>M.baxisAra("xidmet",n)),[5*deq,20*deq,30*deq]);
  const fs=require("node:fs"),dir=fs.mkdtempSync(require("node:path").join(require("node:os").tmpdir(),"8u-ara-"));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const state=H.bos(), b={id:"b",m:"maraqli"};
  let say=0;
  const opts={state,dir,env:{},log(){},baslat:()=>{
    const child=new (require("node:events").EventEmitter)();
    child.send=()=>{say++;child.emit("message",{sebeb:"mövzu seçimi bağlıdır"})};
    return child;
  }};
  M.hazirla([b],{...opts,now});
  assert.equal(state.baxildi.b,now+5*deq);
  M.hazirla([b],{...opts,now:now+5*deq});
  assert.equal(state.baxildi.b,now+5*deq+gun);
  M.hazirla([b],{...opts,now:now+60*deq});
  assert.equal(say,2);
});
