"use strict";
const test = require("node:test"), assert = require("node:assert/strict");
const Q = require("../.github/scripts/v2/qayda.cjs");
const R = require("../.github/scripts/v2/ritm.cjs");
const H = require("../.github/scripts/v2/hal.cjs");
const now = Date.parse("2026-12-15T09:06:00+04:00"), deq = 60000;
const meta = ["facebook","instagram"], env = {TIKTOK:"0"};
const xeber = { id:"yeni", nov:"tg", _az:true, title:"Bakıda yeni körpü açıldı",
  publishedAt:new Date(now-deq).toISOString(), _derc:now-deq };
function hal(ara=2) {
  const s = H.bos();
  H.qeydPost(s,{id:"ilk",sahib:true},now-ara*deq,meta);
  for (let i=0;i<Q.HEDD.youtube;i++)
    H.qeydPost(s,{id:"el"+i,sahib:true},now-(i+1)*deq,["youtube"]);
  return s;
}

test("Təzə yerli xəbər və hava son qəbzdən 15 dəqiqə gözləmədən hər iki hesaba seçilir", async () => {
  for (const x of [xeber, {...xeber,m:"hava",title:"Bakıda sabah yağış yağacaq",_derc:now-4*deq}]) {
    const dolu = hal();
    for (const d of [20,30,40]) H.qeydPost(dolu,{id:"d"+d,sahib:true},now-d*deq,meta);
    assert.equal(R.plan(dolu,now,env).xeberYer,false);
    assert.deepEqual(R.plan(dolu,now,env,x).az,[]);
    assert.equal((await H.rezerv(dolu,x,{now,env})).ok,false);
    const s = hal(), p = R.plan(s,now,env);
    assert.equal(p.xeberYer,true);
    assert.deepEqual(Q.secimHovuzu([x],now,[],s,p).list,[x]);
    assert.deepEqual((await H.rezerv(s,x,{now,env})).yalniz,meta);
    assert.deepEqual(R.plan(s,now,env,{...x,id:"ikinci"}).az,meta);
    assert.deepEqual(R.plan(s,now,env,{tesdiqli:true}).diger,[]);
    await H.bitir(s,x,now,meta,env);
    assert.equal((await H.rezerv(s,x,{now,env})).ok,false);
  }
});

test("Təsdiqli və imzalı tapşırıq 15 dəqiqəni gözləyir, təzə xəbər gözləmir, Telegram növbəsi açıq qalır", () => {
  const s = hal();
  for (const x of [{...xeber,tesdiqli:true}, {...xeber,_az:false}])
    assert.deepEqual(R.plan(s,now,env,x)[R.payOf(x)],[]);
  assert.deepEqual(R.plan(s,now,env,xeber).az,meta);
  for (const botTesdiq of [true,false]) {
    const x={sahib:true,botTesdiq};
    assert.deepEqual(R.plan(s,now,env,x).sahib,["telegram"]);
    assert.deepEqual(R.plan(s,now+13*deq-1,env,x).sahib,["telegram"]);
    assert.deepEqual(R.plan(s,now+13*deq,env,x).sahib,[...meta,"telegram"]);
  }
});

test("Hesab fasiləsi, son 60 dəqiqənin dörd yeri və 6/10 bölgüsü sürətli dərcdə də qorunur", () => {
  const s = hal(15);
  s.fasileSon = {instagram:now+deq};
  assert.deepEqual(R.plan(s,now,env,xeber).az,["facebook"]);
  for (let i=0;i<3;i++)
    H.qeydPost(s,{id:"s"+i,sahib:true},now-(57+i)*deq,["facebook"]);
  assert.deepEqual(R.plan(s,now,env,xeber).az,[]);
  s.fasileSon = {};
  assert.deepEqual(R.plan(s,now,env,xeber).az,["instagram"]);
  for (let i=0;i<6;i++)
    H.qeydPost(s,{id:"a"+i,nov:"tg",_az:true},now-(65+i)*deq,["instagram"]);
  assert.deepEqual(R.plan(s,now,env,xeber).az,[]);
  assert.equal(R.plan(s,now,env).xeberYer,false);
});

test("16:17–16:35 sıxlığında saatlıq hədd qorunur, 15 dəqiqəlik aranı yalnız təzə xəbər keçir",async()=>{
  const s=H.bos(), t=Date.parse("2026-12-16T16:00:00+04:00");
  const az=[1026,1597,1736,2107], fb=[1017,1573,1712,2098];
  for (const i of [2,1,3,0]) s.posted.push({id:"p"+i,t:t/1000,nets:meta,vaxt:{instagram:t+az[i]*1000,facebook:t+fb[i]*1000}});
  const ilk=t+4611000;
  assert.equal(R.hesab(s,"instagram",t+70*deq).novbeti,t+4626000);
  assert.equal(R.hesab(s,"facebook",t+70*deq).novbeti,t+4617000);
  const evvel={}, say={};
  let tez=0;
  for(let i=0;i<6*60;i++) {
    const v=ilk+i*12000;
    const x=i%2 ? {nov:"tg",_az:true,id:"x"+i,publishedAt:new Date(v-deq).toISOString(),_derc:v-deq} :
      {id:"s"+i,sahib:true,botTesdiq:i%4===0};
    const e={...env,VIDEO_AZ_BOLGU:"minimum"};
    const aciq=R.plan(s,v,e,x)[R.payOf(x)].filter(n=>meta.includes(n));
    if(!aciq.length) continue;
    const r=await H.rezerv(s,x,{env:e,now:v});
    assert.ok(r.ok,r.sebeb);
    assert.deepEqual(r.yalniz.filter(n=>meta.includes(n)),aciq);
    const bitdi=v+45000;
    await H.bitir(s,x,bitdi,aciq,e);
    for(const n of aciq) {
      if(evvel[n] && bitdi-evvel[n]<15*deq) { tez++; assert.equal(R.payOf(x),"az"); }
      assert.ok(R.hesab(s,n,bitdi).say<=4);
      evvel[n]=bitdi; say[n]=(say[n]||0)+1;
    }
  }
  assert.ok(tez>0);
  for(const n of meta) assert.ok(say[n]>=4);
});

test("Bakı gecə yarısı, rezerv və cavabı itmiş sorğu 15 dəqiqəlik aranı açmır", async()=>{
  const t=Date.parse("2026-12-17T00:00:00+04:00"), s=H.bos();
  const x={id:"el",sahib:true};
  const r=await H.rezerv(s,x,{env,now:t-deq});
  assert.deepEqual(r.yalniz.slice(0,2),meta);
  assert.equal(R.hesab(s,"instagram",t).yer,false);
  await H.bitir(s,x,t+deq,["facebook"],env,null,["instagram"]);
  const b=H.birlesdir(H.bos(),JSON.parse(JSON.stringify(s)));
  for (const n of meta) {
    assert.equal(R.hesab(b,n,t+16*deq-1).yer,false);
    assert.equal(R.hesab(b,n,t+16*deq).yer,true);
  }
});
