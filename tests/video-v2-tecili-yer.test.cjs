"use strict";
const test = require("node:test"), assert = require("node:assert/strict");
const Q = require("../.github/scripts/v2/qayda.cjs");
const R = require("../.github/scripts/v2/ritm.cjs");
const H = require("../.github/scripts/v2/hal.cjs");
const now = Date.parse("2026-12-15T09:06:00+04:00"), deq = 60000;
const meta = ["facebook","instagram"], env = {TIKTOK:"0"};
const xeber = { id:"yeni", nov:"tg", _az:true, title:"Bakıda yeni körpü açıldı",
  publishedAt:new Date(now-deq).toISOString(), _derc:now-deq };
function hal() {
  const s = H.bos();
  H.qeydPost(s,{id:"ilk",sahib:true},now-2*deq,meta);
  for (let i=0;i<Q.HEDD.youtube;i++)
    H.qeydPost(s,{id:"el"+i,sahib:true},now-(i+1)*deq,["youtube"]);
  return s;
}

test("Təzə yerli xəbər və hava eyni 15 dəqiqə ərzində hər iki hesaba dərhal seçilir", async () => {
  for (const x of [xeber, {...xeber,m:"hava",title:"Bakıda sabah yağış yağacaq",_derc:now-4*deq}]) {
    const s = hal(), p = R.plan(s,now,env);
    assert.equal(p.xeberYer,true);
    assert.deepEqual(Q.secimHovuzu([x],now,[],s,p).list,[x]);
    assert.deepEqual((await H.rezerv(s,x,{now,env})).yalniz,meta);
    assert.equal(R.plan(s,now,env).xeberYer,false);
    assert.deepEqual(R.plan(s,now,env,{...x,id:"ikinci"}).az,[]);
    await H.bitir(s,x,now,meta,env);
    assert.equal((await H.rezerv(s,x,{now,env})).ok,false);
  }
});

test("Sürətli yer köhnə, tarixsiz və təsdiqli videolara açılmır, sahib gözləmir", () => {
  const s = hal();
  for (const x of [{...xeber,_derc:now-4*deq-1}, {...xeber,publishedAt:null},
    {...xeber,tesdiqli:true}, {...xeber,_az:false}])
    assert.deepEqual(R.plan(s,now,env,x)[R.payOf(x)],[]);
  assert.deepEqual(R.plan(s,now,env,{sahib:true}).sahib,[...meta,"telegram"]);
});

test("Hesab fasiləsi, son 60 dəqiqənin dörd yeri və 6/10 bölgüsü sürətli dərcdə də qorunur", () => {
  const s = hal();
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
