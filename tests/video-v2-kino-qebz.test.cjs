"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"), os = require("node:os"), path = require("node:path");
const { EventEmitter } = require("node:events");
const Q = require("../.github/scripts/v2/qayda.cjs");
const H = require("../.github/scripts/v2/hal.cjs");
const S = require("../.github/scripts/v2/sahne.cjs");
const M = require("../.github/scripts/v2/montaj.cjs");
const K = require("../.github/scripts/video-kino.cjs");
const MD = require("../.github/scripts/v2/media.cjs");

const now = Date.parse("2026-12-16T05:09:00Z"), saat = 3600e3;
const klip = (i,film,tamasa=false) => ({
  id:"tg-kulis_az/"+i,film,title:film,hash:"video-"+i,nov:"tg",m:"kino",kino:true,dil:"az",tamasa
});

test("qaralama kino sayılmır, ilk ictimai qəbz eyni səhnəni bir dəfə sayır",async t=>{
  const state=H.bos(), x=klip(1,"Metronpaj",true);
  t.mock.method(Date,"now",()=>now+1000);
  H.qeydOnceden(state,x,now);
  const qeyd=H.qebz(state,x,{});
  await qeyd("tiktok");
  assert.deepEqual(state.kino,[]);
  await H.bitir(state,x,now,["tiktok"],{});
  assert.equal(Q.kinoYeri(state,now),"");
  assert.equal(state.posted[0].nets[0],"tiktok");
  await qeyd("instagram");
  await qeyd("youtube");
  await H.bitir(state,x,now,["tiktok","instagram","youtube"],{});
  assert.deepEqual(state.kino,[{id:x.id,t:now/1000+1,film:x.film,tamasa:true}]);
  assert.match(Q.kinoYeri(state,now+2*saat),/6 saat/);
  const s=H.bos();
  H.qeydPost(s,x,now,["tiktok"]);
  assert.deepEqual(s.kino,[]);
  H.qeydPost(s,x,now,["youtube"]);
  assert.equal(s.kino.length,1);
});

test("arxiv keşi itməsinə baxmayaraq növbəti seçim tamaşa qəbzini görür",t=>{
  const state=H.bos(), x=klip(999000,"Qatarda",true);
  H.qeydPost(state,x,now,["facebook"]);
  const saxlanmis=JSON.parse(JSON.stringify(state.kino)), kat=K.siyahi();
  const yeni=H.bos();
  yeni.kino.push({id:x.id,film:x.film,t:now/1000});
  H.birlesdir(yeni,{kino:saxlanmis});
  const son=now+6*saat;
  let aldi;
  const child=new EventEmitter();
  child.send=k=>{aldi=k;};
  t.mock.method(require("node:child_process"),"fork",()=>child);
  S.namized(yeni,son,".",{KINO_VIDEO:"1"},()=>{});
  child.emit("exit",0);
  assert.equal(aldi[0].tamasa,true);
  assert.equal(S.tamasaLazim({kino:aldi,kat,state:{},now:son}),false);
  assert.equal(S.tamasaLazim({kino:aldi,kat,state:{},now:son+24*saat}),true);
  // Köhnə qəbzdə növ yoxdursa, kataloq kömək edir.
  assert.equal(S.tamasaLazim({kino:[{id:"tg-kulis_az/17629",t:now/1000}],kat,state:{},now:son}),false);
});

test("başqa mənbə və fərqli yazılış eyni əsəri ikinci dəfə keçirə bilmir",async()=>{
  const state=H.bos(), x=klip(1,"Qaynana");
  H.qeydPost(state,x,now,["facebook","instagram"]);
  const t=now+6*saat;
  assert.equal(S.uygunAd("Qayınana",state.kino,t),false);
  assert.equal(S.uygunAd("Qaynana (film, 1978)",state.kino,t),false);
  assert.equal(S.uygunAd("Qayınana",state.kino,now+72*saat),true);
  const b=await H.rezerv(state,klip(2,"Qayınana"),{env:{},now:t});
  assert.equal(b.ok,false);
  assert.match(b.sebeb,/eyni əsər/);
  const c=await H.rezerv(state,klip(3,"Sevil"),{env:{},now:t});
  assert.ok(c.ok,c.sebeb);
  assert.equal(c.yalniz.includes("telegram"),false);
});

test("Cavabsız ictimai cəhd yalnız həmin əsəri və postu saxlayır, gündəlik yeri tutmur",async()=>{
  const state=H.bos(), x=klip(900001,"Qaynana",true), vaxt=now+2*saat;
  assert.ok((await H.rezerv(state,x,{env:{},now})).ok);
  const gozleyen=[{id:x.id,film:x.film}];
  assert.deepEqual(Q.kinoGozleyen(state),gozleyen);
  await H.bitir(state,x,now,[],{},null,["instagram"]);
  const sonra=y=>H.rezerv(structuredClone(state),y,{env:{},now:vaxt});
  assert.deepEqual(Q.kinoGozleyen(state),gozleyen);
  assert.deepEqual(state.kino,[]);
  assert.equal(Q.kinoYeri(state,vaxt),"");
  assert.match((await sonra(klip(900002,"Qayınana (film, 1978)"))).sebeb,/təsdiqlənməyib/);
  assert.match((await sonra({...klip(900003,"Başqa ad"),id:x.id})).sebeb,/təsdiqlənməyib/);
  assert.ok((await sonra(klip(900004,"Sevil"))).ok);
  const p=state.posted[0];
  p.derceCatmadi={instagram:now-1};
  assert.deepEqual(Q.kinoGozleyen(state),gozleyen);
  p.derceCatmadi.instagram=now;
  assert.deepEqual(Q.kinoGozleyen(state),[]);
  assert.ok((await sonra(klip(900002,"Qayınana"))).ok);
  // Mövcud media izi və eyni post üçün təkrar qadağası saxlanır.
  assert.equal((await sonra(x)).ok,false);
  for (const elave of [{pay:"sahib"},{kino:false},{cehdVaxt:{tiktok:now}},{nets:["instagram"]}]) {
    assert.deepEqual(Q.kinoGozleyen({posted:[{...p,derceCatmadi:{},...elave}]}),[]);
  }
});

test("Yığcam jurnaldan sonra gec qəbz tamaşanın növünü və ilk dərc vaxtını saxlayır",async()=>{
  const state=H.bos(), x=klip(900010,"Qatarda",true), ilk=now+20000;
  const env={GITHUB_ACTIONS:"true",GITHUB_RUN_ID:"yerli",GITHUB_TOKEN:"test"};
  let remote={posted:[]};
  const f=async(_,opt)=>{
    if (opt.method==="PUT") {
      remote=JSON.parse(Buffer.from(JSON.parse(opt.body).content,"base64"));
      return {status:200};
    }
    return {ok:true,json:async()=>({sha:"abc",content:Buffer.from(JSON.stringify(remote)).toString("base64")})};
  };
  assert.ok((await H.rezerv(state,x,{env,now,fetch:f})).ok);
  assert.equal(remote.posted[0].tamasa,true);
  await H.bitir(state,x,now,[],{},null,["instagram"]);
  for(let i=1;i<=81;i++) state.posted.push({id:"other-"+i,t:now/1000+i,nets:["facebook"]});
  assert.ok((await H.hazir(state,env,f,now+90000)).ok);
  assert.equal(remote.evvel[0].tamasa,true);
  const yeni=H.bos();
  assert.ok(await H.uzaqAl(yeni,env,f));
  assert.deepEqual(yeni.kino,[]);
  assert.deepEqual(Q.kinoGozleyen(yeni),[{id:x.id,film:x.film}]);
  const r=await H.qebzleriYaz(yeni,env,f,"instagram",(s,v,yaz)=>{
    yaz(s.posted.find(p=>p.id===x.id),"123",ilk);
    return {say:1};
  });
  assert.equal(r.say,1);
  assert.deepEqual(yeni.kino,[{id:x.id,t:ilk/1000,film:x.film,tamasa:true}]);
  assert.deepEqual(Q.kinoGozleyen(yeni),[]);
  assert.equal(S.tamasaLazim({kino:yeni.kino,state:{},kat:K.siyahi(),now:ilk+saat}),false);
  assert.match(Q.kinoYeri(yeni,ilk+6*saat-1),/6 saat/);
  assert.equal(Q.kinoYeri(yeni,ilk+6*saat),"");
  assert.deepEqual(remote.sahneIz,{[x.id]:""});
});

test("14 gündən və keş itkisindən sonra dərc edilmiş post və eyni fayl yenidən rezerv olunmur",async()=>{
  const s=H.bos(), x={...klip(900021,"Qatarda",true),hash:"d".repeat(64)};
  H.qeydPost(s,x,now,["tiktok"]);
  assert.equal(s.sahneIz,undefined);
  H.qeydPost(s,x,now,["facebook"]);
  const vaxt=now+21*24*saat;
  H.temize(s,vaxt);
  assert.deepEqual(s.kino,[]);
  assert.deepEqual(s.posted,[]);
  const yeni=H.bos();
  H.birlesdir(yeni,JSON.parse(JSON.stringify({sahneIz:s.sahneIz})));
  H.birlesdir(yeni,{sahneIz:{[x.id]:"",url:"https://example.invalid"}});
  assert.deepEqual(yeni.sahneIz,{[x.id]:x.hash});
  const yoxla=y=>H.rezerv(structuredClone(yeni),y,{env:{},now:vaxt});
  assert.match((await yoxla({...x,hash:"e".repeat(64)})).sebeb,/artıq dərc/);
  assert.match((await yoxla({...klip(900022,"Başqa ad"),hash:x.hash})).sebeb,/artıq dərc/);
  assert.ok((await yoxla(klip(900023,"Sevil"))).ok);
});

test("Kino siyahısı natamam olanda yalnız real ictimai qəbz bərpa olunur",()=>{
  const s=H.bos(), x=klip(900020,"Sevil"), ilk=now+6000;
  const p={...x,t:now/1000,pay:"diger",nets:["tiktok","facebook","instagram"],bitdi:now+saat,
    vaxt:{tiktok:now,facebook:ilk,instagram:ilk+2000}};
  const diger=[{pay:"sahib"},{nets:["tiktok"]},{nets:[],cehdVaxt:{facebook:now}},{kino:false}];
  H.birlesdir(s,{posted:[{...p,tamasa:undefined},...diger.map((z,i)=>({...p,id:"diger"+i,...z}))]});
  assert.deepEqual(s.kino,[{id:x.id,t:ilk/1000,film:x.film}]);
  H.birlesdir(s,{posted:[p]});
  H.birlesdir(s,{posted:[p]});
  assert.deepEqual(s.kino,[{id:x.id,t:ilk/1000,film:x.film,tamasa:false}]);
});

test("nitq rəddi yalnız həmin səhnəni saxlayır, digər əsər 3 dəqiqəyə seçilir",async t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),"kino-qebz-"));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const state=H.bos(), arxiv={};
  const sehneler=[
    {kanal:"kulis_az",post:"999000",ad:"Qatarda",tamasa:true},
    {kanal:"kulis_az",post:"999001",ad:"Sevil"}
  ];
  const kat={...K.siyahi(),sehneler};
  const f=async url=>{
    if (url.includes("cdn-telegram.org/")) return {ok:true,arrayBuffer:async()=>Buffer.from(url)};
    const s=sehneler.find(a=>url.endsWith("before="+(Number(a.post)+1)));
    assert.ok(s);
    return {ok:true,text:async()=>'<div class="tgme_channel_info_header_title">Kulis.az</div><div class="tgme_channel_info_header_username">@kulis_az</div>'+
      '<div class="tgme_widget_message" data-post="kulis_az/'+s.post+'"><video src="https://cdn-telegram.org/file/'+s.post+'.mp4"></video>'+
      '<span class="message_video_duration">0:30</span><div class="tgme_widget_message_text">“'+s.ad+'” '+(s.tamasa?"tamaşasından":"filmindən")+' səhnə</div>'+
      '<time datetime="2026-10-10T00:00:00Z"></time></div>'};
  };
  t.mock.method(MD,"probe",()=>({audio:true,width:720,height:720,duration:30}));
  const sec=vaxt=>S.arxiv({state:arxiv,kino:state.kino,dir,kat,now:vaxt,f});
  const bir=await sec(now);
  assert.equal(bir.tamasa,true);
  state.kinoSonra=now+30*60e3;
  state.kinoXeta={t:now-10*60e3,qebz:0,say:4,menbe:"tg-kulis_az/998888"};
  const baslat=()=>{
    const child=new EventEmitter();
    child.send=()=>child.emit("message",{qati:true,sebeb:"səhnədə Azərbaycan dilində danışıq təsdiqlənmədi"});
    return child;
  };
  M.hazirla([bir],{state,dir,env:{KINO_VIDEO:"1"},now,log:()=>{},baslat});
  assert.equal(state.baxildi[bir.id],now+24*saat);
  assert.equal(state.kinoSonra,now+3*60e3);
  assert.equal(state.kinoXeta.menbe,bir.id);
  assert.deepEqual(state.kino,[]);
  const iki=await sec(state.kinoSonra);
  assert.equal(iki.film,"Sevil");
  assert.equal(iki.tamasa,false);
  assert.notEqual(bir.id,iki.id);
});
