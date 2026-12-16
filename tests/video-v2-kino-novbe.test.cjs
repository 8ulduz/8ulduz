"use strict";
const test=require("node:test"), assert=require("node:assert/strict");
const fs=require("node:fs"), os=require("node:os"), path=require("node:path");
const v=n=>require("../.github/scripts/v2/"+n+".cjs");
const H=v("hal"), N=v("kino-novbe"), Son=v("son-kadr"), C=v("catdir");
const at=s=>Date.parse("2026-12-16T"+s+"+04:00");

async function hazir(t,net="instagram") {
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),"kino-sira-"));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const file=path.join(dir,"video.mp4"), log=()=>{};
  fs.writeFileSync(file,"bir dəfə montaj edilmiş klip");
  const state=H.bos(), env={VIDEO_AZ_BOLGU:"minimum",HAVA_VIDEO:"1",KINO_VIDEO:"1",TELEGRAM_BOT_TOKEN:"sinaq"};
  const now=at("20:09:19"), ilk=net==="instagram"?"facebook":"instagram";
  const x={id:"tg-kulis_az/124",hash:"a".repeat(64),kino:true,film:"Bəxt üzüyü",title:"Bəxt üzüyü",dil:"az",nov:"tg",m:"kino"};
  Son.qeyd(x,file);
  const post=(id,time,pay)=>state.posted.push({id,t:at(time)/1000,nets:[net],pay});
  post("sahib","19:55:40","sahib");
  const r=await H.rezerv(state,x,{env,now});
  assert.ok(r.ok,r.sebeb);
  assert.ok(r.yalniz.includes(ilk) && !r.yalniz.includes(net));
  await H.bitir(state,x,now+30000,[ilk,"youtube"],env);
  N.saxla(state,x,file,{env,dir,log});
  assert.equal(state.kinoNovbe.net,net);
  const p=state.posted.at(-1);
  post("yeni","20:11:52","az");
  const calls=[];
  const opts={paylas:async(file,y,d)=>{
    calls.push([d.yalniz,Son.temiz(y,file)]);
    return [{net}];
  }};
  const isle=async (s,elave={})=>{
    const id=await N.isle({state,env,dir,log,opts,now:at(s),blokla:()=>false,...elave});
    await C.bitir();
    return id;
  };
  return {state,dir,env,net,ilk,x,p,calls,isle};
}
test("20:09-da yalnız bir Meta hesabına gedən səhnə 20:26:52-də boşalan hesaba eyni faylla çatır",async t=>{
  for (const net of ["instagram","facebook"]) {
    const {state,env,ilk,x,p,calls,isle}=await hazir(t,net);
    const g=structuredClone(state.kinoNovbe);
    await isle("20:26:51");
    await isle("20:26:52",{gozle:true});
    assert.deepEqual(calls,[]);
    assert.equal(await isle("20:26:52"),x.id);
    assert.deepEqual(calls,[[[net],true]]);
    assert.equal(p.vaxt[ilk],at("20:09:49"));
    assert.equal(p.vaxt[net],at("20:26:52"));
    assert.deepEqual(p.nets,[ilk,"youtube",net]);
    assert.equal(state.kino.length,1);
    assert.equal(state.posted.filter(q=>q.id===x.id).length,1);
    assert.equal(state.kinoNovbe,undefined);
    const r=await H.rezerv(state,x,{env,now:at("20:48:00"),kinoQalan:g});
    assert.equal(r.ok,false);
  }
});
test("Hava vaxtı, qadağa, dəyişmiş fayl, şübhəli cəhd, qəbz və köhnə növbə paylaşım açmır",async t=>{
  for(const hal of ["hava","blok","fayl","cehd","qebz","vaxt","secildi","xəbər","dəyişdi"]) {
    const {p,dir,calls,isle,state}=await hazir(t);
    if(hal==="cehd") p.cehdVaxt={instagram:at("20:10:00")};
    if(hal==="qebz") p.nets.push("instagram");
    if(hal==="secildi") p.hedefler.push("instagram");
    if(hal==="xəbər") p.kino=false;
    if(hal==="dəyişdi") p.hash="b".repeat(64);
    if(hal==="fayl") fs.writeFileSync(path.join(dir,"kino-"+state.kinoNovbe.iz+".enc"),"yararsız");
    await isle(hal==="hava"?"20:30:01":hal==="vaxt"?"20:46:00":"20:27:00",{blokla:()=>hal==="blok"});
    assert.deepEqual(calls,[],hal);
  }
});
test("Eyni səhnə üçün paralel rezervlərdən yalnız biri digər hesabı alır",async t=>{
  const {state,x,env}=await hazir(t);
  const rezerv=()=>H.rezerv(state,x,{now:at("20:27:00"),env,kinoQalan:state.kinoNovbe});
  const a=await Promise.all([rezerv(),rezerv()]);
  assert.deepEqual(a.filter(r=>r.ok).map(r=>r.yalniz),[["instagram"]]);
});
test("Nişanın ikinci ölçüsü ilk rəddi silmir və mənbənin yazısını təmir sahəsinə salmır",async()=>{
  const q={tip:"loqo",box_2d:[2,70,50,130]};
  for(const olcu of [{yad:true,qaliq:[q,{tip:"yazi",box_2d:q.box_2d}]},{yad:false,blok:true}]) {
    let say=0,iz;
    const opts={kadrlar:()=>Array(6).fill("k"),bloklarVar:()=>true,
      sorgu:async()=>++say===1?{yad:true,blok:true,qaliq:[]}:olcu};
    const s=await Son.yoxla("video.mp4",{opts,env:{},yenidenOlc:true,qaliq:a=>{iz=a;}});
    assert.match(s,/mənbənin loqosu/);
    assert.equal(say,2);
    assert.deepEqual(iz,olcu.yad?[q]:[]);
  }
});
