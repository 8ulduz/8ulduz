"use strict";
const test = require("node:test"), assert = require("node:assert/strict");
const fs = require("node:fs"), path = require("node:path"), os = require("node:os");
const H = require("../.github/scripts/v2/hal.cjs");
const C = require("../.github/scripts/v2/capraz.cjs");
const R = require("../.github/scripts/v2/ritm.cjs");
const P = require("../.github/scripts/v2/paylas.cjs");
const V = require("../.github/scripts/sosial-video.cjs");
const Son = require("../.github/scripts/v2/son-kadr.cjs");
const now = Date.now();
const x = {id:"tg-baki/123",nov:"tg",m:"xeber",_az:true,title:"Bakıda yeni körpü açıldı",hash:"a".repeat(64),temizIz:"b".repeat(64)};
const y = {...x,_capraz:true,_caprazNet:["instagram"],_catib:["facebook"]};
const env = {VIDEO_META_REDAKSIYA:"1",VIDEO_AZ_BOLGU:"minimum",TIKTOK:"0"};
const off = async()=>{ throw Error("şəbəkəsiz"); };

test("Yenidən hazırlanan eyni mənbənin nitqi yalnız öz dərcinə uyğun gələ bilər",()=>{
  const Q=require("../.github/scripts/v2/qayda.cjs"), MV=require("../.github/scripts/v2/movzu.cjs");
  const nitqIzi=MV.nitqIzi("A new bridge has opened for traffic in the capital after several months of construction work");
  assert.ok(nitqIzi);
  const s=H.bos();
  H.qeydPost(s,{...x,nitqIzi},now-600000,["facebook"]);
  assert.equal(Q.tekrar({...y,nitqIzi},s,now),"");
  assert.match(Q.tekrar({...y,nitqIzi,hash:"c".repeat(64)},s,now),/danışıq/);
  assert.match(Q.tekrar({...y,nitqIzi,id:"başqa",hash:"d".repeat(64)},s,now),/danışıq/);
});

test("Instagram emalı vaxtı hədd keçirsə yalnız başqa ictimai hesabın qəbzi ilə dərc açılır",async t=>{
  let vaxt=now;
  t.mock.method(Date,"now",()=>vaxt);
  const s=H.bos(),v={...x,url:"https://video.twimg.com/video.mp4"};
  Son.qeyd(v,__filename);
  const p={id:x.id,hash:x.hash,nets:[],t:Math.floor(now/1000),proses:true};
  s.posted.push(p);
  let derc=0;
  t.mock.method(V,"networks",()=>[{name:"instagram",prepare:async()=>true,post:async(m,b,f,l,son)=>{
    vaxt+=2000;
    const sebeb=await son();
    if (sebeb) return {skip:sebeb};
    derc++;return {ok:true,id:"99"};
  }}]);
  const gonder=()=>P.paylas(__filename,{...v,xeberSon:vaxt+1000},{env,state:s,fetch:off,log(){},yalniz:["instagram"]});
  for(const nets of [[],["tiktok"],["instagram"]]) {
    p.nets=nets;
    assert.equal((await gonder()).length,0);
  }
  p.nets=["facebook"];
  assert.equal((await gonder()).length,1);
  assert.equal(derc,1);
});

test("İlk qəbz aktiv ikinci hesaba təkrar göndəriş açmır, qaralama ictimai dərc deyil", async()=>{
  const s=H.bos();
  assert.ok((await H.rezerv(s,x,{env,now})).ok);
  const p=s.posted[0];
  assert.equal(p.caprazIz,x.temizIz);
  await H.qebz(s,x,env)("facebook");
  assert.deepEqual(C.qalan(p,now,s),[]);
  assert.equal((await H.rezerv(s,y,{env,now:now+2000})).ok,false);
  assert.deepEqual(C.qalan({...p,nets:["tiktok"],proses:false}),[]);
  const q={...p,qalan:["instagram"],nets:["facebook","instagram"],proses:false};
  C.isaretle({posted:[q]});
  assert.equal(q.qalan,undefined);
});

test("Qalan hesabın öz rezervi var, köhnə keş və iki paralel sorğu onu təkrarlamır",async()=>{
  const s=H.bos(), at=now-120000;
  H.qeydPost(s,x,at,["facebook"]);
  s.posted[0].caprazIz=x.temizIz;
  assert.equal((await H.rezerv(s,{...y,temizIz:"c".repeat(64)},{env,now})).ok,false);
  const cavab=await Promise.all([now,now+1500].map(t=>H.rezerv(s,y,{env,now:t})));
  assert.deepEqual(cavab.map(a=>a.ok),[true,false]);
  assert.deepEqual(cavab[0].yalniz,["instagram"]);
  assert.equal(s.posted.length,2);
  assert.equal(R.hesab(s,"instagram",now).rezerv,1);
  const b=H.birlesdir(H.bos(),JSON.parse(JSON.stringify(s)));
  assert.deepEqual(C.qalan(b.posted[0],now,b),[]);
  await H.bitir(s,y,now,[],env,off,["instagram"]);
  assert.deepEqual(C.qalan(s.posted[0],now,s),[]);
  assert.equal((await H.rezerv(s,y,{env,now:now+2000})).ok,false);
});

test("Dərcə çatmayan hesab yenidən sınanır, qəbzdən sonra bağlanır",async()=>{
  const s=H.bos();
  H.qeydPost(s,x,now-600000,["facebook"]);
  assert.ok((await H.rezerv(s,y,{env,now})).ok);
  await H.bitir(s,y,now,[],env,off,[],["instagram"]);
  assert.ok((await H.rezerv(s,y,{env,now:now+3000})).ok);
  await H.bitir(s,y,now+3000,["instagram"],env);
  assert.deepEqual(C.qalan(s.posted[0],now+4000,s),[]);
  assert.deepEqual(s.posted.map(p=>p.nets),[["facebook"],[],["instagram"]]);
});

test("Gecikmiş PUT cavabında eyni ID və hesabları olan özgə rezerv qəbul edilmir",async()=>{
  const s=H.bos();
  let uzaq=H.bos();
  const f=async(_,o={})=>{
    if(o.method==="PUT"){
      uzaq=JSON.parse(Buffer.from(JSON.parse(o.body).content,"base64"));
      uzaq.posted[0].rezIz="başqa";
      throw Error("timeout");
    }
    return {ok:true,status:200,json:async()=>({sha:"s",content:Buffer.from(JSON.stringify(uzaq)).toString("base64")})};
  };
  const r=await H.rezerv(s,x,{env:{...env,GITHUB_ACTIONS:"true",GITHUB_RUN_ID:"1",GITHUB_TOKEN:"test"},now,fetch:f});
  assert.equal(r.ok,false);
  assert.equal(s.posted.length,0);
});

test("Meta üçün əlavə rezerv gecikmiş TikTok qəbzini ilkin göndərişdən ayırmır",async()=>{
  const s=H.bos();
  H.qeydPost(s,x,now-60000,["facebook"]);
  const ilk=s.posted[0], qebz=H.qebz(s,x,{},off,{rezT:ilk.t});
  assert.ok((await H.rezerv(s,y,{env,now})).ok);
  assert.equal(s.posted[1].capraz,true);
  assert.equal(R.qaralamaYeri(s,now,{},x),true);
  await qebz("tiktok");
  assert.deepEqual(ilk.nets,["facebook","tiktok"]);
  assert.deepEqual(s.posted[1].nets,[]);
  assert.equal(R.qaralamaYeri(s,now,{},x),false);
});

test("Əlavə Meta qəbzi eyni hadisəni və gündəlik bölgünü iki dəfə saymır",async()=>{
  const Q=require("../.github/scripts/v2/qayda.cjs"),s=H.bos();
  const at=Date.parse("2026-12-31T10:00:00Z");
  H.qeydPost(s,x,at-60000,["facebook"]);
  assert.ok((await H.rezerv(s,y,{env,now:at})).ok);
  assert.equal(Q.bolgu(s,at).az,1);
  await H.bitir(s,y,at,["instagram"],env);
  assert.equal(Q.bolgu(s,at).az,1);
  for(const n of ["facebook","instagram"]) assert.equal(R.hesab(s,n,at,true,true).az,1);
  assert.equal(Q.evvelkiBasliq({...x,id:"başqa"},s,at),x.title);
});

test("Tam sətirdən köhnə media izi və Instagram fasiləsi yeni işçidə itmir",()=>{
  const s=H.birlesdir(H.bos(),{posted:[],hash:[x.hash],fasileSon:{instagram:now+60000}});
  assert.deepEqual(s.hash,[x.hash]);
  assert.equal(R.plan(s,now,env,x).az.includes("instagram"),false);
  assert.match(require("../.github/scripts/v2/qayda.cjs").tekrar(x,s,now),/eyni media/);
});

test("Zədələnmiş yerli fayl etibarlı R2 nüsxəsinin üstünə yazılmır",async t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),"capraz-iz-"));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const data=Buffer.alloc(2000,4),caprazIz=require("node:crypto").createHash("sha256").update(data).digest("hex");
  C.saxla(dir,x.id,__filename);
  const metodlar=[];
  const f=async(_,o={})=>{metodlar.push(o.method||"GET");return {status:200,ok:true,arrayBuffer:async()=>data};};
  const e={R2_ACCESS_KEY_ID:"x",R2_SECRET_ACCESS_KEY:"s",R2_ENDPOINT:"https://test.r2.cloudflarestorage.com",R2_BUCKET:"test"};
  assert.ok(await C.berpa(dir,{...x,caprazIz},{env:e,f}));
  assert.ok(await C.berpa(dir,{...x,caprazIz},{env:e,f}));
  assert.deepEqual(metodlar,["GET"]);
  assert.deepEqual(fs.readFileSync(C.yol(dir,x.id)),data);
});

test("Instagram cavabı qeyri-müəyyən olanda emal xətası ikinci dərc açmır",async t=>{
  const v={...x,url:"https://video.twimg.com/video.mp4",xeberSon:now+120000};
  Son.qeyd(v,__filename);
  let say=0,kod=0;
  t.mock.method(V,"igKodla",async()=>{kod++;return Buffer.from("z");});
  t.mock.method(V,"networks",()=>[{name:"instagram",prepare:async()=>true,post:async(m,b,f,l,son)=>{
    say++;
    assert.equal(await son(),"");
    return {ok:false,error:"ProcessingFailedError"};
  }}]);
  const r=await P.paylas(__filename,v,{env,state:H.bos(),fetch:off,log(){},yalniz:["instagram"]});
  assert.deepEqual([say,kod],[1,0]);
  assert.deepEqual(r.qeyriMueyyen,["instagram"]);
});

test("Dərc növbəsində üçüncü qəbz gələndə yalnız həmin hesabda dördüncü xəbər gözləyir",async t=>{
  const s=H.bos(),v={...x,url:"https://video.twimg.com/video.mp4"};
  Son.qeyd(v,__filename);
  const dercler=[];
  t.mock.method(V,"networks",()=>["facebook","instagram"].map(name=>({name,prepare:async()=>true,post:async(m,b,f,l,son)=>{
    if(name==="facebook") for(let i=0;i<3;i++) H.qeydPost(s,{...v,id:"kohne"+i},now-i*2000,["facebook"]);
    const sebeb=await son();
    if (sebeb) return {skip:sebeb};
    dercler.push(name); return {ok:true,id:"1"};
  }})));
  const r=await P.paylas(__filename,v,{env,state:s,fetch:off,log(){},yalniz:["facebook","instagram"]});
  assert.deepEqual(dercler,["instagram"]);
  assert.deepEqual(r.tekrar,["facebook"]);
});
