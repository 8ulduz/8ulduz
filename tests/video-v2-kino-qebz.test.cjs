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
