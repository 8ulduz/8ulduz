"use strict";
const test=require("node:test"), assert=require("node:assert/strict");
const R=require("../.github/scripts/v2/ritm.cjs"), H=require("../.github/scripts/v2/hal.cjs");
const D=require("../.github/scripts/v2/demon.cjs"), Q=require("../.github/scripts/v2/qayda.cjs");
const env={VIDEO_AZ_BOLGU:"minimum",VIDEO_META_REDAKSIYA:"1",TIKTOK:"0",HAVA_VIDEO:"1"};
const now=Date.parse("2026-12-16T21:35:00+04:00"), M=60000, meta=["facebook","instagram"];
const xeber=(id,t=now)=>({id,_az:true,nov:"tg",m:"xeber",publishedAt:new Date(t-M).toISOString(),_derc:t-M});
const net=a=>a.filter(n=>meta.includes(n)).sort();
const hava={id:"hava-2026-12-17",nov:"hava",proqnoz:"2026-12-17",m:"hava",_az:true};
const sexsi={id:"gonder",sahib:true}, tesdiq={...sexsi,id:"tesdiq",botTesdiq:true,tesdiqli:true};
test("Gecə yarısı və saat dəyişəndə hər hesabda öz qəbzindən 15 dəqiqə sayılır",()=>{
  const t=Date.parse("2026-12-31T23:59:38+04:00"),s=H.bos();
  s.posted=[{id:"evvel",pay:"az",t:t/1000-120,nets:meta,vaxt:{facebook:t,instagram:t+17000}}];
  const aciq=ms=>net(R.plan(s,t+ms,env,xeber("yeni",t+ms)).az);
  assert.deepEqual(aciq(15*M-1),[]);
  assert.deepEqual(aciq(15*M),["facebook"]);
  assert.deepEqual(aciq(15*M+16999),["facebook"]);
  assert.deepEqual(aciq(15*M+17000),meta);
  s.fasileSon={facebook:t+18*M};
  assert.deepEqual(aciq(16*M),["instagram"]);
  assert.deepEqual(aciq(18*M),meta);
});
test("İki paralel rezerv eyni Meta yerini almır, öz rezervi dərci saxlamır, gec qəbz isə saxlayır",async()=>{
  const s=H.bos(),a=xeber("a"),b=xeber("b"),e={...env,TIKTOK:"0"};
  const [bir,iki]=await Promise.all([H.rezerv(s,a,{env:e,now}),H.rezerv(s,b,{env:e,now})]);
  assert.deepEqual(net(bir.yalniz),meta);
  assert.deepEqual(net(iki.yalniz||[]),[]);
  for (const n of meta) assert.equal(R.xeberHeddi(s,n,a,e,now),false);
  s.posted.push({id:"gec",t:now/1000-1900,pay:"diger",kino:true,nets:["instagram"],vaxt:{instagram:now-1000}});
  assert.equal(R.xeberHeddi(s,"instagram",a,e,now),true);
  assert.equal(R.xeberHeddi(s,"facebook",a,e,now),false);
  for (const x of [sexsi,tesdiq,hava]) assert.equal(R.xeberHeddi(s,"instagram",x,e,now),false);
});
test("Demon 20:46 hava və üç təsdiqdən sonra da hər iki hesabı təzə xəbərə açır",async()=>{
  const s=H.bos();
  H.qeydPost(s,hava,now-49*M,meta);
  for (const i of [32,17,1]) H.qeydPost(s,{...tesdiq,id:"t"+i},now-i*M,meta);
  let e;
  await D.birDovr({state:s,env:{VIDEO_V2_CANLI:"0"},now,log(){},boruFn:async o=>{e=o.env;return {quru:true};}});
  assert.equal(e.VIDEO_META_REDAKSIYA,"1");
  const p=R.plan(s,now,e,xeber("az"));
  assert.deepEqual(net(p.az),meta);
  for (const n of meta) {
    const h=p.hesablar[n];
    assert.deepEqual([h.say,h.rezerv,h.elave,h.az,h.tesdiq],[0,0,4,1,0]);
    assert.equal(h.gunluk.tesdiq,3);
  }
  const r=await H.rezerv(s,xeber("az"),{env:e,now});
  assert.deepEqual(net(r.yalniz),meta);
  assert.deepEqual(net(R.plan(s,now+1000,e,xeber("iki")).az),[]);
  assert.equal(R.plan(s,now+1000,e).hesablar.instagram.yer,false);
  assert.deepEqual(net(R.plan(s,now+1000,e,sexsi).sahib),meta);
});
test("Üç xəbərdən sonra 15 dəqiqə keçibsə dördüncü yer xəbərə də açıqdır, hava və sahib ayrıdır",()=>{
  const s=H.bos();
  for (const i of [46,31,16]) H.qeydPost(s,xeber("az"+i),now-i*M,meta);
  let p=R.plan(s,now,env);
  assert.deepEqual(net(p.az),meta);
  assert.deepEqual(net(p.diger),meta);
  assert.equal(p.metaVaxt[0],now);
  assert.deepEqual(net(R.plan(s,now+14*M,env).az),meta);
  H.qeydPost(s,{id:"kino",kino:true},now-M,meta);
  p=R.plan(s,now,env);
  assert.deepEqual(net(p.az),[]);
  assert.deepEqual(net(p.diger),[]);
  assert.equal(p.hesablar.instagram.say,4);
  for (const x of [sexsi,tesdiq]) assert.deepEqual(net(R.plan(s,now,env,x).sahib),meta);
  assert.deepEqual(net(R.plan(s,now,env,{...tesdiq,sahib:false}).diger),meta);
  assert.deepEqual(net(R.plan(s,now,env,hava).az),meta);
  assert.equal(Q.avtomatik({nov:"maraqli",m:"maraqli"}),false);
  assert.equal(Q.avtomatik({kino:true,film:"Tamaşa",dil:"az"}),true);
  s.fasileSon={facebook:now+M};
  for (const x of [sexsi,tesdiq,hava]) assert.deepEqual(net(R.plan(s,now,env,x)[R.payOf(x)]),["instagram"]);
});
test("Gündəlik proqnozdan əvvəlki 15 dəqiqə və növbədəki təsdiq təzə xəbəri sıxışdırmır",()=>{
  const t=Date.parse("2026-12-16T20:39:00+04:00"),s=H.bos();
  H.qeydPost(s,tesdiq,t-M,["youtube"]);
  s.gozle=[{sahib:true,id:tesdiq.id,t:t-M,rezT:s.posted[0].t,until:t+M,tekrar:meta}];
  assert.deepEqual(net(R.plan(s,t,env,xeber("son",t)).az),meta);
  H.qeydPost(s,xeber("son",t),t,meta);
  assert.deepEqual(net(R.plan(s,t+6*M,env,hava).az),meta);
  H.qeydPost(s,hava,t+6*M,meta);
  // Sabit vaxtlı proqnoz əvvəlki xəbərin saatını dəyişmir.
  for (const [ara,yer] of [[15*M-1,false],[15*M,true]]) {
    const p=R.plan(s,t+ara,env);
    assert.deepEqual(net(p.az),yer ? meta : []);
    for (const n of meta) assert.equal(p.hesablar[n].yer,yer);
  }
});
test("Naməlum cəhd, redaksiya rezervi və hesab fasiləsi qorunur, digər platformaların həddi dəyişmir",()=>{
  const s=H.bos();
  s.posted=[{id:"a",t:now/1000-20,pay:"az",nets:[],cehdVaxt:{instagram:now-M}},
    {id:"b",t:now/1000-2,pay:"az",nets:[],proses:true,hedefler:["facebook"]}];
  for(let i=0;i<5;i++)H.qeydPost(s,{id:"s"+i,sahib:true},now-(i+1)*M,["telegram","youtube","tiktok"]);
  const p=R.plan(s,now,{...env,TIKTOK:"1"},sexsi);
  assert.deepEqual(p.sahib,meta);
  assert.deepEqual(p.az,[]);
  assert.equal(p.hesablar.facebook.yer,false);
  assert.equal(p.hesablar.facebook.rezerv,1);
  assert.equal(p.hesablar.instagram.rezerv,1);
  s.fasileSon={instagram:now+M};
  assert.equal(R.sahibVaxti(s,"instagram",now,env),now+M);
  assert.deepEqual(R.plan(s,now,{...env,TIKTOK:"1"},sexsi).sahib,["facebook"]);
});
