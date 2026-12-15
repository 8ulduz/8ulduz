"use strict";
const test = require("node:test"), assert = require("node:assert/strict");
const R = require("../.github/scripts/v2/ritm.cjs");
const H = require("../.github/scripts/v2/hal.cjs");
const now = Date.parse("2026-12-15T05:00:00Z"); // Bakı 09:00
const video = (i, az=true) => ({ id:"v"+i, hash:"h"+i, _az:az, nov:"tg", tesdiqli:!az });

test("5 saatlıq axında hər saat Facebook 30, Instagram 3–4, hər hesabda 10 videodan 6-sı yerli", async () => {
  const state = H.bos();
  for (let i=0; i<150; i++) {
    const t = now + i*120000, x = video(i, [0,1,3].includes(i%5));
    const r = await H.rezerv(state,x,{env:{},now:t});
    assert.ok(r.ok,r.sebeb);
    assert.ok(r.yalniz.includes("facebook"));
    assert.ok(!r.yalniz.includes("telegram"));
    await H.bitir(state,x,t,r.yalniz,{});
    for (const h of Object.values(R.plan(state,t,{}).hesablar)) assert.ok(h.say + h.rezerv <= h.hedd);
  }
  for (const net of ["instagram","facebook"]) {
    const rows = state.posted.filter(p=>p.nets.includes(net));
    assert.equal(rows.length,net==="facebook"?150:20);
    for (let i=0;i<5;i++) {
      const h = rows.filter(p=>Math.floor((p.vaxt[net]-now)/3600000)===i);
      if (net==="instagram") assert.ok([3,4].includes(h.length));
      else {
        assert.equal(h.length,30);
        assert.equal(h.filter(p=>p.pay==="az").length,18);
      }
    }
    for (let i=0;i<rows.length;i+=10)
      assert.equal(rows.slice(i,i+10).filter(p=>p.pay==="az").length,6,net);
  }
});

test("son yeri paralel yalnız biri tutur, saat sərhədi yeni yer açmır, digər şəbəkə işləyir", async () => {
  const state = H.bos();
  for (let i=0; i<29; i++)
    H.qeydPost(state,{id:"owner"+i,sahib:true},now-60000,["facebook",...(i<5?["youtube","tiktok"]:[])]);
  const r = await Promise.all([1,2].map(i=>H.rezerv(state,video(i),{env:{},now})));
  assert.deepEqual(r.map(o=>o.ok),[true,false]);
  assert.deepEqual(r[0].yalniz,["facebook","instagram"]);
  assert.equal(R.hesab(state,"facebook",now).rezerv,1);
  await H.bitir(state,video(1),now,["facebook"],{});
  const ig = await H.rezerv(state,video(3),{env:{},now:now+1000});
  assert.deepEqual(ig.yalniz,["instagram"]);
  assert.equal(R.hesab(state,"facebook",now+1000).say,30);
  assert.equal(R.hesab(state,"instagram",now+1000).rezerv,1);
  assert.equal(R.hesab(state,"facebook",now+3540000).say,1);
});

test("qəbz vaxtı Bakı gününü müəyyən edir, cavabı itən cəhd yalnız öz hesabında yer tutur", async () => {
  const state=H.bos(), gun=Date.parse("2026-12-15T20:00:00Z");
  const x=video(1);
  await H.rezerv(state,x,{env:{},now:gun-10000});
  await H.bitir(state,x,gun+1000,["facebook"],{},null,["instagram"]);
  assert.equal(R.hesab(state,"facebook",gun+2000).az,1);
  assert.equal(R.hesab(state,"instagram",gun+2000).az,0);
  assert.equal(R.hesab(state,"instagram",gun+2000).rezerv,1);
  assert.equal(R.hesab(state,"youtube",gun+2000).rezerv,0);
  assert.equal(R.hesab(state,"instagram",gun+3601000).rezerv,0);
});

test("keşsiz başlanğıcda 80-dən köhnə qəbzlər də onluğun və hadisənin hesabında qalır",async () => {
  const s=H.bos(), env={GITHUB_ACTIONS:"true",GITHUB_TOKEN:"test",GITHUB_RUN_ID:"1"};
  for (let i=0;i<95;i++) H.qeydPost(s,video(i,i%10<6),now-(95-i)*120000,["facebook"]);
  let content;
  const fetch=async (u,o)=>{
    if(o.method==="PUT") { content=JSON.parse(o.body).content;return {ok:true,status:200}; }
    return {ok:true,json:async()=>({sha:"test",content:content||Buffer.from('{"posted":[]}').toString("base64")})};
  };
  assert.ok((await H.hazir(s,env,fetch,now)).ok);
  const yeni = H.bos();
  await H.uzaqAl(yeni,env,fetch);
  assert.equal(yeni.posted.length,95);
  assert.ok(yeni.hash.includes("h0"));
  assert.deepEqual(R.hesab(yeni,"facebook",now),R.hesab(s,"facebook",now));
  assert.equal(R.hesab(yeni,"facebook",now).az,5);
});

test("yalnız qaralama yeri qalanda hazır təsdiq saxlanılır", () => {
  const s=H.bos();
  for(let i=0;i<30;i++) H.qeydPost(s,{id:i+1,sahib:true},now-30000,
    ["facebook",...(i<4?["instagram"]:[]),...(i<5?["youtube"]:[])]);
  const p=R.plan(s,now,{});
  assert.equal(p.hesablar.tiktok.yer,true);
  assert.equal(p.tesdiqYer,false);
  assert.equal(p.xeberYer,false);
});
