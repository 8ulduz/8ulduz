"use strict";
const test = require("node:test"), assert = require("node:assert/strict");
const fs = require("node:fs"), os = require("node:os"), path = require("node:path");
const v = n => require("../.github/scripts/v2/"+n+".cjs");
const H=v("hal"), R=v("ritm"), P=v("paylas"), N=v("kino-novbe"), Son=v("son-kadr"), C=v("catdir");
const now = Date.parse("2026-12-16T20:09:19+04:00");
const env = {VIDEO_AZ_BOLGU:"minimum",KINO_VIDEO:"1",TELEGRAM_BOT_TOKEN:"test"};
const kino = () => ({id:"tg-kulis_az/124",hash:"a".repeat(64),kino:true,film:"Bəxt üzüyü",
  title:"Bəxt üzüyü",dil:"az",nov:"tg",m:"kino",url:"https://video.twimg.com/video.mp4"});
const hesablar = ["facebook","instagram","youtube","tiktok","telegram"];
const bagla = (s,...adlar) => R.nezaretYenile(s,{bloklar:adlar.map(sebeke=>({tip:"kino",sebeke,bitir:null}))},now);

test("Kino hüquqları hər hesab üçün ayrıca rezervdə və göndərişdə qorunur",async()=>{
  for (const n of hesablar) {
    const state=H.bos(), x=kino();
    bagla(state,n);
    const r = await H.rezerv(state,x,{env,now});
    assert.ok(r.ok,r.sebeb);
    assert.deepEqual(r.yalniz,hesablar.filter(net=>net!==n && net!=="telegram"));
    assert.deepEqual(state.posted.at(-1).hedefler,r.yalniz);
    for (const net of hesablar) {
      assert.equal(R.gonderisBagli(state,net,x,now),net===n);
      assert.equal(R.gonderisBagli(state,net,{...x,kino:false},now),false);
    }
    assert.equal(R.qaralamaYeri(H.bos(),now,env,{...x,sahib:true}),true);
    const yeni=H.bos();
    bagla(yeni,n);
    assert.equal(R.qaralamaYeri(yeni,now,env,{...x,sahib:true}),n!=="tiktok");
    assert.deepEqual(R.plan(yeni,now,env,{...x,sahib:true,sahibBot:1}).sahib,hesablar.filter(net=>net!==n));
    assert.ok(R.plan(yeni,now,env,{sahib:true,sahibBot:1}).sahib.includes(n));
  }
});

test("Naməlum və ümumi hüquq bloku bütün kino hesablarını saxlayır, tam blok qüvvədə qalır",async()=>{
  for (const net of [undefined,"naməlum",null,""]) {
    const s=H.bos(), x=kino();
    bagla(s,net);
    assert.equal((await H.rezerv(s,x,{env,now})).ok,false);
    assert.equal(s.posted.length,0);
    for (const n of hesablar) {
      assert.equal(R.gonderisBagli(s,n,x,now),true);
      assert.equal(R.gonderisBagli(s,n,{id:"xeber"},now),false);
    }
  }
  const s=H.bos();
  R.nezaretYenile(s,{bloklar:[{tip:"tam",bitir:null}]},now);
  assert.equal((await H.rezerv(s,kino(),{env,now})).ok,false);
  for(const n of hesablar) assert.equal(R.gonderisBagli(s,n,{id:"xeber"},now),true);
});

test("Birinci qəbzdən sonra ikinci hesab yalnız öz hüquq bloku götürüləndə bir dəfə göndərilir",async t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),"kino-hesab-")), file=path.join(dir,"video.mp4");
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  fs.writeFileSync(file,"sınaq səhnəsi");
  const state=H.bos(), x=kino(), log=()=>{}, calls=[];
  Son.qeyd(x,file);
  bagla(state,"instagram");
  const r=await H.rezerv(state,x,{env,now});
  assert.ok(r.ok && r.yalniz.includes("facebook") && !r.yalniz.includes("instagram"));
  await H.bitir(state,x,now,["facebook","youtube"],env);
  N.saxla(state,x,file,{dir,log,env});
  const g=state.kinoNovbe;
  assert.equal(g.net,"instagram");
  const opts={paylas:async(_,__,d)=>{calls.push(d.yalniz);return [{net:"instagram"}];}};
  const isle=async()=>{await N.isle({state,env,dir,log,opts,now:now+60000,blokla:()=>false});await C.bitir();};
  await isle();
  assert.equal(state.kinoNovbe,g);
  assert.equal((await H.rezerv(state,x,{env,now:now+60000,kinoQalan:g})).ok,false);
  assert.deepEqual(calls,[]);
  bagla(state,"youtube");
  await isle();
  await isle();
  assert.deepEqual(calls,[["instagram"]]);
  assert.equal(state.kino.length,1);
  assert.equal(state.posted.length,1);
  assert.equal(state.kinoNovbe,undefined);
});

test("Şəxsi səhnənin təkrar rezervi yalnız açıq hesaba düşür",async()=>{
  const state=H.bos(),x={...kino(),sahib:true,sahibBot:1};
  const p={id:x.id,hash:x.hash,t:now/1000,pay:"sahib",nets:["youtube"]};
  state.posted.push(p);
  bagla(state,"instagram");
  const g={id:x.id,rezT:p.t,cehd:0,tekrar:["facebook","instagram"]};
  const r=await H.sahibCehd(state,g,x,{env,now:now+60000});
  assert.deepEqual(r,{yalniz:["facebook"],saxla:["instagram"]});
  assert.equal(p.cehdVaxt?.instagram,undefined);
});

test("Konteyner hazırlananda hüquq bloku gəlirsə, yalnız həmin hesabın dərci dayanır",async t=>{
  t.mock.method(Date,"now",()=>now);
  const state=H.bos(), x={...kino(),sahib:true,sahibBot:1};
  t.mock.method(require("../.github/scripts/sosial-video.cjs"),"networks",()=>["facebook","instagram"].map(name=>({
    name,prepare:async()=>true,post:async(_x,_b,_f,_l,yoxla)=>{
      bagla(state,"instagram");
      if (await yoxla()) return {skip:"hüquq bloku"};
      return {ok:true,id:"123"};
    }
  })));
  const r=await P.paylas(__filename,x,{state,env,log(){},yalniz:["facebook","instagram"]});
  assert.deepEqual(r.map(n=>n.net),["facebook"]);
  assert.deepEqual(r.tekrar,["instagram"]);
  assert.deepEqual(r.qeyriMueyyen,[]);
});
