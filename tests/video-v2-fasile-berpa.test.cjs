"use strict";
const test = require("node:test"), assert = require("node:assert/strict");
const fs = require("node:fs"), os = require("node:os"), path = require("node:path");
const script = n => require("../.github/scripts/"+n+".cjs");
const R = script("v2/ritm"), H = script("v2/hal"), P = script("v2/paylas");
const N = script("v2/nezaret"), TK = script("v2/qaralama"), TT = script("tiktok"), V = script("veziyyet");
const now = Date.parse("2026-12-28T09:00:00Z"), M = 60000;
const env = {VIDEO_META_REDAKSIYA:"1", YOUTUBE_CLIENT_ID:"id", YOUTUBE_CLIENT_SECRET:"test", YOUTUBE_REFRESH_TOKEN:"test"};
const x = {id:"sahib-1",sahib:true,sahibBot:1,title:"Bakıda körpü istifadəyə verildi",duration:10,url:"https://video.twimg.com/video.mp4"};
const blok = (...bloklar) => ({bloklar});
const fasile = (sebeke,ms=10*M) => ({tip:"fasile",sebeke,bitir:(now+ms)/1000});
const video = {tip:"fasile",sebeke:"instagram",bitir:null,berpa:"video-v1",yoxlaSonra:(now+20*M)/1000};
const yenile = (state,d,t=now) => { N.yenile(state,d,t); R.nezaretYenile(state,d,t); };

test("nəzarətçinin fasiləsi qısalır və silinir, platformanın yerli və uzaq hədləri qalır", t => {
  const s=H.bos();
  s.fasileSon={instagram:now+3*M};
  yenile(s,blok(video,fasile("youtube")));
  assert.equal(R.sahibVaxti(s,"instagram",now,env),now+20*M);
  assert.deepEqual(R.plan(s,now,env,x).sahib,["facebook","tiktok","telegram"]);
  const kohne=structuredClone(s);
  yenile(s,blok(fasile("instagram",5*M)),now+M);
  assert.equal(R.sahibVaxti(s,"instagram",now+M,env),now+5*M);
  assert.ok(R.plan(s,now+M,env,x).sahib.includes("youtube"));
  H.birlesdir(s,{fasileSon:{youtube:now+7*M}});
  yenile(s,blok(),now+2*M);
  H.birlesdir(s,kohne);
  assert.equal(R.sahibVaxti(s,"instagram",now+2*M,env),now+3*M);
  assert.equal(R.sahibVaxti(s,"youtube",now+2*M,env),now+7*M);
  assert.ok(R.plan(s,now+3*M,env,x).sahib.includes("instagram"));
  assert.equal(R.sahibVaxti(kohne,"instagram",now,env),now+20*M);
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),"v2-fasile-")), file=path.join(dir,"hal.json");
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  H.yaz(file,kohne);
  const oxu=H.oxu(file);
  assert.equal(oxu.nezaretFasile,undefined);
  assert.deepEqual(oxu.fasileSon,{instagram:now+3*M});
});

test("yoxlama vaxtı icazə deyil, gecikmiş və oxunmayan cavab fasiləni açmır", () => {
  const s=H.bos();
  yenile(s,blok(video));
  const son=now+40*M;
  assert.equal(R.gonderisBagli(s,"instagram",x,son),true);
  assert.equal(R.gonderisBagli(s,"facebook",x,son),false);
  yenile(s,null,son);
  yenile(s,blok(),son-M);
  const p=R.plan(s,son,env,x);
  assert.deepEqual([p.sahib,p.az,p.diger],[[],[],[]]);
  assert.equal(R.qaralamaYeri(s,son,env,x),false);
  yenile(s,blok(video),son+M);
  assert.ok(R.plan(s,son+M,env,x).sahib.includes("facebook"));
  assert.ok(!R.plan(s,son+M,env,x).sahib.includes("instagram"));
  yenile(s,blok(),son+2*M);
  assert.ok(R.plan(s,son+2*M,env,x).sahib.includes("instagram"));
});

test("qaralama qutusunun yerli istisnası və yenilənməsi nəzarətçinin qərarını dəyişmir", () => {
  const s=H.bos();
  s.fasileSon={tiktok:now+M};
  s.tiktok={dolu:true,sonra:now+M};
  assert.equal(R.qaralamaYeri(s,now,env,x),true);
  yenile(s,blok(fasile("tiktok",M)));
  assert.equal(R.qaralamaYeri(s,now,env,x),false);
  s.fasileSon.tiktok=0;
  assert.equal(R.qaralamaYeri(s,now,env,x),false);
  assert.equal(R.qaralamaYeri(s,now+M,env,x),true);
});

for (const merhele of ["token","sessiya","video"]) test("YouTube son yoxlamada dayanır, dərc cəhdi sayılmır — "+merhele,async t=>{
  t.mock.method(Date,"now",()=>now);
  const state=H.bos(), gelen=[];
  const fetch=async(url,opt={})=>{
    const nov=String(url).includes("oauth2") ? "token" : opt.method==="PUT" ? "fayl" : "sessiya";
    gelen.push(nov);
    if (nov===merhele) yenile(state,blok(fasile("youtube")));
    if (nov==="sessiya" && merhele==="video") yenile(state,blok({tip:"iz",video:{id:[x.id]},bitir:null}));
    if (nov==="token") return Response.json({access_token:"test",expires_in:3600});
    return new Response("{}",{headers:{location:"https://www.googleapis.com/upload/test"}});
  };
  const r=await P.paylas(__filename,{...x},{env,state,fetch,log(){},yalniz:["youtube"]});
  assert.deepEqual(gelen,merhele==="token" ? ["token"] : ["token","sessiya"]);
  assert.deepEqual(r.tekrar,["youtube"]);
  assert.deepEqual(r.qeyriMueyyen,[]);
});

test("ilk TikTok və Telegram göndərişi bağlıdır, Facebook ayrıca işi tamamlayır",async t=>{
  t.mock.method(Date,"now",()=>now);
  const state=H.bos();
  yenile(state,blok(fasile("tiktok"),fasile("telegram")));
  const tik=t.mock.method(TK,"tiktok",async()=>({net:"tiktok"}));
  const tg=t.mock.method(script("v2/kanal"),"gonder",async()=>({net:"telegram"}));
  t.mock.method(script("sosial-video"),"networks",()=>[{
    name:"facebook",prepare:async()=>true,post:async(_x,_b,_f,_l,yoxla)=>await yoxla() ? null : {ok:true,id:"123"}
  }]);
  const r=await P.paylas(__filename,{...x},{state,env:{...env,TELEGRAM_BOT_TOKEN:"test",TELEGRAM_CHAT:"@sekkizulduz_az"},
    log(){}, yalniz:["tiktok","telegram","facebook"]});
  assert.equal(tik.mock.callCount()+tg.mock.callCount(),0);
  assert.deepEqual(r.map(p=>p.net),["facebook"]);
  assert.deepEqual(r.tekrar,["tiktok","telegram"]);
  assert.deepEqual(r.qeyriMueyyen,[]);
});

test("Meta-da konteynerdən sonra gələn blok yalnız dərcə çatmayan hesabı saxlayır",async t=>{
  t.mock.method(Date,"now",()=>now);
  const state=H.bos(), qebzler=[];
  t.mock.method(script("sosial-video"),"networks",()=>["facebook","instagram"].map(name=>({
    name,prepare:async()=>true,post:async(_x,_b,_f,_l,yoxla)=>{
      if (name==="instagram") yenile(state,blok(fasile("instagram")));
      if (await yoxla()) return {skip:"bağlı"};
      yenile(state,blok(fasile("instagram"),fasile("facebook")));
      return {ok:true,id:"123"};
    }
  })));
  const r=await P.paylas(__filename,{...x},{state,env,log(){},qebz:n=>qebzler.push(n),yalniz:["facebook","instagram"]});
  assert.deepEqual(qebzler,["facebook"]);
  assert.deepEqual(r.map(p=>p.net),["facebook"]);
  assert.deepEqual(r.tekrar,["instagram"]);
  assert.deepEqual(r.qeyriMueyyen,[]);
});

test("TikTok jurnalı oxunarkən və yükləmədən əvvəl yeni fasilə yenidən yoxlanır",async t=>{
  t.mock.method(Date,"now",()=>now);
  const state=H.bos(), key="test-key", opts={TIKTOK_CLIENT_KEY:"test",TIKTOK_CLIENT_SECRET:key,GITHUB_TOKEN:"test"};
  let oxu=true;
  const fetch=async()=>{
    if (oxu) yenile(state,blok(fasile("tiktok")));
    const content=Buffer.from(JSON.stringify(V.paket({posted:{}},key,"tiktok"))).toString("base64");
    return Response.json({sha:"test",content});
  };
  const run=t.mock.method(TT,"run",async({v2Aktual})=>{
    assert.equal(v2Aktual(),true);
    yenile(state,blok(fasile("tiktok")));
    assert.equal(v2Aktual(),false);
    return {failed:[],skipped:[]};
  });
  const gonder=()=>TK.tiktok(__filename,x,{env:opts,state,fetch,log(){},tesdiq:TK.iz(__filename),now});
  assert.equal(await gonder(),null);
  assert.equal(run.mock.callCount(),0);
  oxu=false;
  yenile(state,blok());
  assert.equal(await gonder(),null);
  assert.equal(run.mock.callCount(),1);
  assert.equal(R.gonderisBagli(state,"tiktok",x,now),true);
});
