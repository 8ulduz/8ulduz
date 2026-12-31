"use strict";
const test = require("node:test"), assert = require("node:assert/strict");
const R = require("../.github/scripts/v2/ritm.cjs");
const H = require("../.github/scripts/v2/hal.cjs");
const now = Date.parse("2026-12-15T05:00:00Z"); // Bakı 09:00
const video = (i, az=true) => ({ id:"v"+i, hash:"h"+i, _az:az, nov:"tg", tesdiqli:!az });

const gun = Date.parse("2026-12-14T20:00:00Z"); // Bakı 00:00
const SAAT=3600e3, GUN=24*SAAT, DEQ=60000;

test("yalnız qısa videolarla iki Bakı günü: Facebook və Instagram saatda 3–4, hər onluqda 6 yerli", async () => {
  const state = H.bos();
  // Hər 2 dəqiqədə yeni namizəd var. Qəbul edilməmiş namizəd yer tutmur.
  for (let i=0; i<2*GUN/(2*DEQ); i++) {
    const t = gun + i*2*DEQ, x = video(i, [0,1,3].includes(i%5));
    if (!R.plan(state,t,{})[R.payOf(x)].length) continue;
    const r = await H.rezerv(state,x,{env:{},now:t});
    assert.ok(r.ok,r.sebeb);
    assert.ok(!r.yalniz.includes("telegram"));
    await H.bitir(state,x,t,r.yalniz,{});
    for (const h of Object.values(R.plan(state,t,{}).hesablar)) assert.ok(h.say + h.rezerv <= h.hedd);
  }
  for (const start of [gun,gun+GUN]) {
    for (const net of ["instagram","facebook"]) {
      const rows = state.posted.filter(p=>p.nets.includes(net) && p.vaxt[net]>=start && p.vaxt[net]<start+GUN);
      assert.ok(rows.every(p=>p.nets.includes("instagram") && p.nets.includes("facebook")));
      for (let i=0;i<24;i++) {
        const n=rows.filter(p=>Math.floor((p.vaxt[net]-start)/SAAT)===i).length;
        assert.ok([3,4].includes(n),net+" "+i+"-ci saatda "+n);
      }
      for (let i=0;i+10<=rows.length;i+=10)
        assert.equal(rows.slice(i,i+10).filter(p=>p.pay==="az").length,6,net);
    }
  }
  const log = R.hesabat(R.plan(state,gun+2*GUN-1,{}));
  assert.match(log,/facebook son 60 dəq [34]\/4 Reels və naməlum format/);
  assert.match(log,/instagram son 60 dəq [34]\/4/);
});

test("eyni montaj hər iki hesaba 15 dəqiqəlik pəncərədə gedir, uzun və qısa videolar eyni saatlıq həddə daxildir", async () => {
  const s=H.bos();
  for(let i=0;i<40;i++) {
    const t=gun+i*15*DEQ;
    const x={...video(i,[0,2,4].includes(i%5)),duration:i%4===1?120:90};
    if(i===0) x.m="hava";
    const r=await H.rezerv(s,x,{env:{},now:t});
    assert.ok(r.ok,r.sebeb);
    assert.deepEqual(r.yalniz.slice(0,2),["facebook","instagram"]);
    await H.bitir(s,x,t,r.yalniz,{});
    for(const net of ["facebook","instagram"]) {
      const h=R.hesab(s,net,t+DEQ);
      assert.equal(h.say,Math.min(4,i+1));
      assert.equal(h.redaksiya,false);
    }
  }
  const t=gun+10*SAAT;
  assert.equal(s.posted.filter(p=>p.pay==="az").length,24);
  assert.equal(R.hesab(s,"facebook",t).reels,30);
  assert.equal(R.plan(s,t,{}).az.includes("facebook"),true);
  for (const duration of [90,undefined,30]) {
    const adlar=R.plan(s,t,{}, {duration}).az;
    assert.ok(adlar.includes("facebook") && adlar.includes("instagram"));
  }
  const uzun={...video(45),duration:90.01};
  assert.ok(!R.plan(s,t,{VIDEO_FB_UZUN:"0"},uzun).sahib.includes("facebook"));
  const r=await H.rezerv(s,uzun,{env:{},now:t});
  assert.deepEqual(r.yalniz.slice(0,2),["facebook","instagram"]);
  assert.equal(R.hesab(s,"facebook",t).reels,30);
  assert.equal(R.hesab(s,"facebook",t).rezerv,1);
});

test("Bakı gecə yarısında bölgü yenilənir, 30 Reels növbəti paylaşımı dayandırmır", () => {
  const s=H.bos();
  for(let i=0;i<30;i++) H.qeydPost(s,video(i),gun+i*48*DEQ,["facebook"]);
  const t=gun+GUN;
  assert.equal(R.hesab(s,"facebook",t-1).reels,30);
  assert.equal(R.hesab(s,"facebook",t-1).yer,true);
  assert.equal(R.hesab(s,"facebook",t).reels,29);
  assert.equal(R.hesab(s,"facebook",t).yer,true);
  assert.equal(R.hesab(s,"facebook",t).az,0);
  const son=s.posted[0];
  son.vaxt={facebook:gun+DEQ};
  assert.equal(R.plan(s,t,{}).sahib.includes("facebook"),true);
  assert.equal(R.plan(s,t,{}).az.includes("instagram"),true);
  assert.equal(R.plan(s,t+DEQ,{}).az.includes("facebook"),true);
});

test("gecə yarısından əvvəlki aktiv rezerv yeni günün ilk yerini qoruyur, itmiş cavab 24 saatlıq sayda qalır",async()=>{
  const s=H.bos(), x=video(1);
  const r=await H.rezerv(s,x,{env:{},now:gun-5000});
  assert.ok(r.yalniz.includes("facebook"));
  assert.equal(R.hesab(s,"facebook",gun).az,1);
  assert.equal(R.hesab(s,"facebook",gun).redaksiya,false);
  await H.bitir(s,x,gun+1000,[],{},null,["facebook"]);
  assert.equal(R.hesab(s,"facebook",gun+SAAT).rezerv,1);
  assert.equal(R.hesab(s,"facebook",gun+SAAT+1000).rezerv,0);
  assert.equal(R.hesab(s,"facebook",gun+SAAT+1000).reels,1);
  assert.equal(R.hesab(s,"instagram",gun+SAAT).rezerv,0);
  assert.equal(R.hesab(s,"facebook",gun+GUN+1000).reels,0);
});

test("son yeri paralel yalnız biri tutur, saat sərhədi yeni yer açmır, digər şəbəkə işləyir", async () => {
  const state = H.bos();
  for (let i=0; i<29; i++)
    H.qeydPost(state,{id:"owner"+i,sahib:true},i<3?now-(i+1)*15*DEQ:gun-60000,["facebook"]);
  for (let i=0; i<5; i++)
    H.qeydPost(state,{id:"other"+i,sahib:true},now-60000,["youtube","tiktok"]);
  const r = await Promise.all([1,2].map(i=>H.rezerv(state,video(i),{env:{},now})));
  assert.deepEqual(r.map(o=>o.ok),[true,true]);
  assert.deepEqual(r[0].yalniz,["facebook","instagram"]);
  assert.deepEqual(r[1].yalniz,["instagram"]);
  assert.equal(R.hesab(state,"facebook",now).rezerv,1);
  await H.bitir(state,video(1),now,["facebook"],{});
  const ig = await H.rezerv(state,video(3),{env:{},now:now+1000});
  assert.deepEqual(ig.yalniz,["instagram"]);
  assert.equal(R.hesab(state,"facebook",now+1000).say,4);
  assert.equal(R.hesab(state,"facebook",now+1000).reels,30);
  assert.equal(R.hesab(state,"instagram",now+1000).rezerv,2);
  assert.equal(R.hesab(state,"facebook",now+3540000).reels,30);
  assert.equal(R.hesab(state,"facebook",gun+GUN).reels,4);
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

test("köhnə jurnalda pay sahəsi olmayan xəbərlər sayılır, sahib və dünənki xəbər bugünkü bölgüyə düşmür", () => {
  const s = H.bos();
  for (let i=0;i<8;i++) s.posted.push({
    id:"old"+i, t:gun/1000 + (i-1)*1200, nov:i===1?"sahib":"tg",
    az:true, nets:i===7?["facebook"]:["facebook","instagram"]
  });
  const t=now+8*DEQ, fb=R.hesab(s,"facebook",t), ig=R.hesab(s,"instagram",t);
  assert.deepEqual([fb.say,fb.reels,fb.az,fb.tesdiq,fb.xeberYer],[0,8,6,0,false]);
  assert.deepEqual([ig.say,ig.az,ig.tesdiq,ig.xeberYer],[0,5,0,true]);
});

test("iki ayrı əsər hər iki Meta hesabına gedir, yatmış rezerv və paralel iş gündəlik həddi aşmır",async()=>{
  const s=H.bos(),env={};
  const film=(i,ad)=>({...video(i,false),kino:true,film:ad,title:ad,dil:"az",nov:"kino"});
  const a=film(1,"Ulduz"),b=film(2,"Metronpaj"),c=film(3,"Qəm pəncərəsi");
  // 09:00-da əvvəlcə xəbər üçündür, tək YouTube-a sərf olunmur.
  assert.equal((await H.rezerv(s,a,{env,now})).ok,false);
  assert.equal(s.kino.length,0);
  const t=now+9*DEQ;
  const p=await H.rezerv(s,a,{env,now:t});
  assert.ok(p.ok,p.sebeb);
  assert.deepEqual(p.yalniz.slice(0,2),["facebook","instagram"]);
  assert.equal(s.kino.length,0);
  assert.equal((await H.rezerv(s,b,{env,now:t})).ok,false);
  await H.bitir(s,a,t,p.yalniz,env);
  assert.match((await H.rezerv(s,b,{env,now:t+5*SAAT})).sebeb,/6 saat/);
  const q=await H.rezerv(s,b,{env,now:t+6*SAAT});
  assert.ok(q.ok,q.sebeb);
  await H.bitir(s,b,t+6*SAAT,q.yalniz,env);
  assert.equal(s.kino.length,2);
  assert.match((await H.rezerv(s,c,{env,now:t+12*SAAT})).sebeb,/2 klip/);
  assert.equal((await H.rezerv(s,c,{env,now:t+GUN})).ok,true);
});

test("19:20-də təsdiqli video 2/1 və 0/0 bölgülü iki açıq Meta hesabından yalnız birinə sərf edilmir", async()=>{
  const s=H.bos(),t=gun+(19*60+20)*DEQ;
  for(let i=0;i<3;i++)H.qeydPost(s,video(i,i<2),t-(90-i*15)*DEQ,["facebook"]);
  const p=R.plan(s,t,{});
  assert.equal(p.hesablar.instagram.tesdiqYer,false);
  assert.equal(p.hesablar.facebook.tesdiqYer,true);
  assert.deepEqual(p.diger.slice(0,2),["facebook","instagram"]);
  const r=await H.rezerv(s,video(7,false),{now:t,env:{}});
  assert.deepEqual(r.yalniz.slice(0,2),["facebook","instagram"]);
  for (const nov of [true,false]) {
    const q=H.bos();
    for(let i=0;i<(nov?6:4);i++)H.qeydPost(q,video(i,nov),t-(240-i*15)*DEQ,["instagram"]);
    const a=R.plan(q,t+3*DEQ,{})[nov?"az":"diger"];
    assert.ok(a.includes("facebook") && !a.includes("instagram"));
  }
});

test("təsdiqdən sonrakı seçim 15 dəqiqənin hər iki yarısında eynidir, boş yer və 6/4 şərti qalır",async()=>{
  for (const deq of [0,5,7,8,14]) {
    const t=now+deq*DEQ, s=H.bos(), x=video(99,false);
    const r=await H.rezerv(s,x,{env:{},now:t});
    assert.deepEqual(r.yalniz.slice(0,2),["facebook","instagram"]);
    assert.equal(R.plan(s,t+30000,{},x).diger.includes("instagram"),false);
    const dolu=H.bos();
    for(let i=0;i<4;i++) H.qeydPost(dolu,video(i,false),t-(i+5)*15*DEQ,["instagram"]);
    const p=R.plan(dolu,t,{},x);
    assert.equal(p.diger.includes("instagram"),false);
    assert.ok(p.diger.includes("facebook"));
  }
});

test("şəxsi göndəriş və bot təsdiqi bölgünün hər iki tərəfindən çıxır, qəbz və rezerv saatda qalır", () => {
  const Q=require("../.github/scripts/v2/qayda.cjs"), s=H.bos(), nets=["instagram","facebook"];
  for(let i=0;i<6;i++) H.qeydPost(s,video(i),gun+i*20*DEQ,nets);
  H.qeydPost(s,{...video(6,false),kino:true},gun+3*SAAT,nets);
  const t=now/1000;
  s.posted.push(
    {id:"a",nov:"sahib",az:true,t:t-700,nets},
    {id:"b",botTesdiq:true,pay:"diger",t:t-500,nets},
    {id:"c",pay:"az",az:true,t:t-400,nets:["instagram"]},
    {id:"d",botTesdiq:true,pay:"sahib",t:t-100,nets:[],proses:true,hedefler:["instagram"]}
  );
  H.birlesdir(s,{posted:[{id:"c",t:t-400,nets:["instagram"],botTesdiq:true}]});
  assert.deepEqual(Q.azPay(s),{n:7,az:6,lazim:false});
  assert.deepEqual(Q.bolgu(s,now,true),{az:6,tesdiq:1,xeberYer:true,tesdiqYer:true});
  const plan=R.plan(s,now,{VIDEO_AZ_BOLGU:"minimum"});
  const {instagram:ig,facebook:fb}=plan.hesablar;
  assert.deepEqual(ig.gunluk,{az:6,diger:1,tesdiq:2,sahib:1});
  assert.deepEqual(fb.gunluk,{az:6,diger:1,tesdiq:1,sahib:1});
  assert.deepEqual([ig.az,ig.tesdiq,ig.say,ig.rezerv,ig.yer],[6,1,3,1,false]);
  assert.deepEqual([fb.az,fb.tesdiq,fb.say,fb.rezerv,fb.yer],[6,1,2,0,false]);
  assert.equal(fb.novbeti,now+400000);
  assert.match(R.hesabat(plan),/instagram .*gün AZ 6 digər 1 təsdiq 2 şəxsi 1/);
  assert.deepEqual(R.hesab(s,"instagram",gun+GUN).gunluk,{az:0,diger:0,tesdiq:0,sahib:0});
});

test("demon gün ərzində təsdiq gözləmədən altıncı, yeddinci və sonrakı təzə xəbərləri hər iki hesaba buraxır",async()=>{
  const D=require("../.github/scripts/v2/demon.cjs"), Q=require("../.github/scripts/v2/qayda.cjs");
  const state=H.bos(),nets=["facebook","instagram"];
  state.rejim="canli";
  let env;
  await D.birDovr({state,now,env:{HAVA_VIDEO:"1",TIKTOK:"0"},log:()=>{},boruFn:async opts=>{env=opts.env;return {};}});
  for(let i=0;i<11;i++) H.qeydPost(state,{...video("s"+i),sahib:true,nov:"sahib",botTesdiq:i<6},gun+i*16*DEQ,nets);
  for(let i=0;i<12;i++) {
    const t=now+i*20*DEQ, x={...video(i),publishedAt:new Date(t-DEQ).toISOString()};
    const p=R.plan(state,t,env);
    assert.equal(p.xeberYer,true);
    assert.deepEqual(Q.secimHovuzu([x],t,[],state,p).list,[x]);
    const r=await H.rezerv(state,x,{env,now:t});
    assert.ok(r.ok,r.sebeb);
    assert.deepEqual(r.yalniz.slice(0,2),nets);
    await H.bitir(state,x,t,r.yalniz,env);
    for (const n of nets) {
      assert.equal(R.plan(state,t+15*DEQ-1,env).az.includes(n),false,"15 dəqiqədən tez getmir");
      assert.equal(R.plan(state,t+15*DEQ,env).az.includes(n),true,"saatın tamamlanmasını gözləmir");
    }
  }
  for (const net of nets) assert.deepEqual(R.hesab(state,net,now+4*SAAT).gunluk,{az:12,diger:0,tesdiq:6,sahib:5});
  const t=gun+20*SAAT+30*DEQ;
  for(let i=0;i<3;i++) H.qeydPost(state,video(20+i),t-(15*i+1)*DEQ,nets);
  const x={...video(24),publishedAt:new Date(t-DEQ).toISOString()};
  assert.equal(R.plan(state,t,env,x).az.includes("instagram"),false,"üç xəbərdən sonra növbəti xəbər gözləyir");
  assert.deepEqual(R.plan(state,t+15*DEQ,env,{...x,m:"hava",publishedAt:new Date(t+15*DEQ).toISOString()}).az.slice(0,2),nets);
});

test("Instagramdakı Azərbaycan xəbəri dünya videosu pilləsinə düşmür", () => {
  const Q=require("../.github/scripts/v2/qayda.cjs");
  assert.equal(Q.pilleOf({nov:"ig", title:"Bakıda yol qəzası baş verib", _az:true}), "az");
});

test("qəbzsiz xəbər rezervi dərc sayılmır, paralel göndərişə yer vermir", () => {
  const s=H.bos(), nets=["facebook","instagram"], t=now;
  H.qeydPost(s,video(1),t-20*DEQ,nets);
  H.qeydPost(s,video(2),t-10*DEQ,nets);
  s.posted.push({id:"asili",pay:"az",az:true,nov:"ig",t:Math.floor((t-2*DEQ)/1000),nets:[],proses:true,hedefler:nets,title:"Bakıda yol qəzası"});
  const fb=R.hesab(s,"facebook",t,false,true);
  assert.equal(fb.xeberSay,2);
  assert.equal(fb.say,2);
  assert.equal(fb.rezerv,1);
  assert.equal(fb.xeberAciq,false);
  assert.ok(!R.plan(s,t,{VIDEO_META_REDAKSIYA:"1"},video(3)).az.includes("facebook"));
  assert.ok(R.plan(s,t+15*DEQ,{VIDEO_META_REDAKSIYA:"1"},video(3)).az.includes("facebook"));
});
