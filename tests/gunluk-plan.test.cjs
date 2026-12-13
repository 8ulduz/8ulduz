"use strict";
const test = require("node:test"), assert = require("node:assert/strict");
const P = require("../.github/scripts/gunluk-plan.cjs");
const K = require("../.github/scripts/video-kilid.cjs");
const S = require("../.github/scripts/social.cjs");
const now = Date.parse("2026-12-12T08:00:00+04:00"), sec = now / 1000;
test("Şəbəkələrdə ayrı Bakı günü, dublikat və uğursuz yükləmə hesablanmır", () => {
  const state = { posted: { a: { t:sec,v:"id",pay:"sahib" }, "t:aa": {t:sec}, b:{t:sec,s:"FAILED:duration"}, c:{t:sec-86400,v:"old"} },
    pn: { [sec]:{ n:["facebook"],pay:"dunya" }, [sec+1]: { n:["instagram"],pay:"sahib" }, [sec+2]:{n:[]} } };
  assert.equal(P.bolgu("facebook",state,now+3000).say.dunya,1);
  assert.equal(P.bolgu("instagram",state,now+3000).say.dunya,0);
  for (const net of Object.keys(P.plan)) {
    assert.equal(P.bolgu(net,state,now+3000).n,1);
    assert.equal(P.bolgu(net,state,now+16*3600000).n,0);
  }
});
test("YouTube: 15 yerdən 3-ü yalnız sahibə aiddir",()=>{
  const state={posted:{}}, b=()=>P.bolgu("youtube",state,now+15*3600000);
  for(let i=0;i<12;i++) state.posted[i]={v:"id"+i,t:sec+i,pay:"az"};
  assert.match(P.saxla(b(),{qaynar:1}),/sahibin/);
  const azHedd = {...b(),n:7};
  assert.match(P.youtubeYer(azHedd,{},10),/sahibin/);
  assert.equal(P.youtubeYer(azHedd,{sahib:true},10),"");
  for(let i=12;i<15;i++) {
    assert.equal(P.saxla(b(),{sahib:1}),"");
    state.posted[i]={v:"id"+i,t:sec+i,sh:1};
  }
  assert.equal(b().n,15);
  assert.equal(b().say.sahib,3);
  delete state.posted[0];
  assert.equal(P.saxla(b(),{sahibBot:1,tecili:1}),"");
  assert.match(P.saxla(b(),{tur:"xeber"}),/az üzrə/);
  assert.equal(P.bolgu("youtube",state,now+86400000).say.sahib,0);
});
test("Dörd şəbəkənin bölgüsü, dolu gün, gecə və boş yerin bərpası", () => {
  const movzu = [{tur:"xeber"},{tur:"dunya"},{tur:"x"},{sahib:1}];
  for (const [net,p] of Object.entries(P.plan)) {
    const state = { pn:{},posted:{} };
    for(let i=0;i<p.max;i++) {
      const b=P.bolgu(net,state,now+i*1000);
      const v=P.sirala(movzu.filter(m => !m.sahib || b.sira[0] === "sahib").map(m=>({m})),b)[0].m;
      const pay=P.nov(v);
      assert.equal(P.saxla(b,v),"");
      state.pn[sec+i]={n:[net],pay};
      state.posted[i]={t:sec+i,v:"id",pay};
    }
    const b=P.bolgu(net,state,now+100000);
    assert.ok(P.saxla(b,{tecili:true}));
    for(const k of Object.keys(b.say)) assert.ok(Math.abs(b.say[k]-p.max*p[k]/100)<1);
    assert.ok(P.saxla(P.bolgu(net,{},now-1),{}));
    assert.equal(P.saxla(P.bolgu(net,{},now-1),{tecili:1}),"");
    assert.equal(P.saxla(P.bolgu(net,{},now+3600000),{sahib:1}),"");
  }
});
test("15 dəqiqəlik dövrə ilə tam günün xəbər planı",async()=>{
  const env={GUNLUK_PLAN:"1",TELEGRAM_BOT_TOKEN:"test",TELEGRAM_CHAT:"@test",FB_PAGE_TOKEN:"test",FB_PAGE_ID:"100",IG_USER_ID:"1784",FB_SCRAPE_WAIT_MS:"0",IG_WAIT_MS:"0"};
  const fetch=async()=>({ok:true,status:200,text:async()=>"",json:async()=>({id:"100",access_token:"test",instagram_business_account:{id:"1784"}})});
  const state={};
  for(let i=0;i<960;i+=15){
    const t=now+i*60000, id=require("node:crypto").createHash("sha256").update(String(i)).digest("hex").slice(0,16);
    const a={id,title:"Xəbər "+id,category:"gundem",lang:"az",summary:"Qısa xülasə "+id,imageUrl:"https://example.org/a.jpg",publishedAt:new Date(t-60000).toISOString(),alts:Array(9).fill({})};
    const r=await S.run({articles:[a],state,env,now:t,fetch,log:()=>{}});
    assert.deepEqual(r.failed,[]);
  }
  for (const [net,min,max] of [["facebook",40,50],["instagram",10,12],["telegram",8,10]]) {
    assert.ok(state._daily[net].n>=min && state._daily[net].n<=max,net);
  }
});
test("Xəbər hədləri",()=>{
  const l=S.networks({ GUNLUK_PLAN:"1",TELEGRAM_BOT_TOKEN:"t",FB_PAGE_TOKEN:"f",FB_PAGE_ID:"1",IG_USER_ID:"1",IG_ENABLED:"1" });
  for (const [name,n] of Object.entries({facebook:50,instagram:12,telegram:10})) assert.equal(l.find(x=>x.name===name)?.dailyMax,n,name);
});
test("Telegram üçün slotlar, paralel yazı, cavab alınmayan video və müddət",async()=>{
  let d={items:[]}, version=1, sent=0;
  const env={TELEGRAM_BOT_TOKEN:"test",GH_TOKEN:"test"};
  const f=async (url,o)=>{
    if(url.endsWith("sendVideo")){
      assert.equal(o.body.get("chat_id"),"@sekkizulduz_az");
      sent++; throw Error("timeout");
    }
    if(o.method==="PUT") {
      const b=JSON.parse(o.body);
      if (b.sha!==String(version)) return {status:409};
      version++;d=JSON.parse(Buffer.from(b.content,"base64"));return {ok:true};
    }
    const body={sha:String(version),content:Buffer.from(JSON.stringify(d)).toString("base64")};
    return {ok:true,json:async()=>body};
  };
  const go=(id,son,sourceUrl="https://oxu.az/news/44")=>P.telegram({env,f,x:{id,tur:"xeber",title:"Bakıda su təchizatı bərpa olunub",category:"gundem",source:"Oxu.az",sourceUrl},video:Buffer.from("test"),son,saat:()=>now,log:()=>{}});
  await go("blocked",null,"https://azadliq.org/test");
  await go("old",now-1);
  assert.equal(sent,0);
  await Promise.allSettled([go("a"),go("b")]);
  assert.equal(sent,1);
  assert.equal(K.temiz(d,now).tg.length,1);
  const l=[];
  for(let i=0;i<960;i++) if(P.tgYer(l,{id:String(i)},sec+i*60)) l.push({id:String(i),t:sec+i*60});
  assert.equal(l.length,5);
});

test("Bakı günü üzrə kateqoriya həddini təcili, qaynar və gecikmiş video da keçmir", () => {
  const videos = { az: { tur:"xeber" }, dunya:{kind:"dunya"}, maraqli:{kind:"x"}, sahib:{sahibId:"123"} };
  const axsam = now + 15 * 3600000;
  for (const net of Object.keys(P.plan)) {
    const { yer } = P.bolgu(net, {}, axsam);
    if (net === "youtube") assert.deepEqual(yer, {az:6, dunya:3, maraqli:3, sahib:3});
    if (net === "tiktok") assert.deepEqual(yer, {az:4, dunya:2, maraqli:3, sahib:1});
    for (const [k,m] of Object.entries(videos)) {
      const state = { pn:{}, posted:{} };
      for (let i=0; i<yer[k]; i++) {
        state.pn[sec+i] = {n:[net],pay:k};
        state.posted[i] = {t:sec+i,v:"id"+i,pay:k};
      }
      const b=P.bolgu(net,state,axsam);
      if (k === "sahib") assert.equal(P.saxla(b,m),"");
      else assert.ok(P.saxla(b,m));
      if (k === "az") assert.ok(P.saxla(b,{tecili:1,qaynar:1}));
      assert.equal(P.saxla(b, videos[k==="az"?"dunya":"az"]), "");
      assert.equal(P.saxla(P.bolgu(net,state,axsam+3600000),{...m,tecili:true}),"");
    }
  }
});

test("Facebook iki gündə 42/9/6/3, hesab təklifi şəxsi video sayılmır",()=>{
  const a=P.bolgu("facebook",{},now).yer, b=P.bolgu("facebook",{},now+86400000).yer;
  assert.deepEqual(Object.keys(a).map(k=>a[k]+b[k]),[42,9,6,3]);
  assert.equal(P.nov({kind:"hesab",sahib:true}),"maraqli");
  assert.equal(P.nov({kind:"hesab",sahibId:"111"}),"sahib");
  assert.equal(P.bolgu("youtube",{posted:{test:{t:sec,v:"test",sinaq:true}}},now).n,0);
});

test("Köhnə dəyişənlər YouTube planını 10-a endirmir, platformanın limiti qalır",()=>{
  const Y=require("../.github/scripts/youtube.cjs");
  const env={GUNLUK_PLAN:"1",YOUTUBE_MAX_DAY:"10",YOUTUBE_KANAL_HEDD:"10"};
  assert.equal(Y.options(env).maxDay,15);
  assert.equal(Y.kanalHeddi({},sec,env),15);
  assert.equal(Y.kanalHeddi({hedd:9,heddT:sec-60},sec,env),9);
});

test("Çatışmayan bölmə üçün eyni anda yalnız bir təkrar iş ayrılır",()=>{
  const b=P.bolgu("youtube",{},now);
  assert.equal(P.tekrarYer(b,{},"youtube",{kind:"dunya"},now,20),true);
  const state={sg:{a:{net:"youtube",planT:sec,gecikme:22,pay:"dunya"}}};
  assert.equal(P.tekrarYer(b,state,"youtube",{kind:"dunya"},now,20),false);
  assert.equal(P.tekrarYer(b,state,"youtube",{kind:"x"},now,20),true);
  assert.equal(P.tekrarYer({...b,deq:1430},{},"youtube",{kind:"x"},now,20),false);
  assert.equal(require("../.github/scripts/youtube.cjs").options({GUNLUK_PLAN:"1"}).atla.has("maraqli"),false);
});

test("Sahibin əlavə videoları əvvəl maraqlı, sonra dünya, sonda Azərbaycan yerlərindən çıxılır",()=>{
  const posted={};
  const bolgu=()=>P.bolgu("youtube",{posted},now);
  for(let i=0;i<15;i++){
    const b=bolgu();
    assert.equal(P.saxla(b,{sahibId:"123"}),"");
    assert.equal(P.sirala([{m:{tecili:1}},{m:{sahibId:"123"}}],b)[0].m.sahibId,"123");
    posted[i]={pay:"sahib",v:"v"+i,t:sec};
    const n=i+1;
    assert.deepEqual(bolgu().yer,{az:Math.min(6,15-n),dunya:Math.max(0,Math.min(3,9-n)),maraqli:Math.max(0,Math.min(3,6-n)),sahib:Math.max(3,n)});
  }
  assert.ok(P.saxla(bolgu(),{sahibId:"123"}));
  posted[0].pay="maraqli";
  assert.deepEqual(bolgu().yer,{az:0,dunya:0,maraqli:1,sahib:14});
});

test("Platformanın saatlıq hesabatı şəkli, gələcək vaxtı və oxunmayan hesabı saymır",()=>{
  const N = require("../.github/scripts/paylasim-nezaret.cjs");
  const rows = [0,3599,3600,40000,86400,-5].map(d=>({net:"instagram",t:sec-d}));
  rows.push({net:"instagram",t:sec,sekil:true});
  assert.deepEqual(N.videoSaylari(rows,{instagram:{},facebook:{}},now),[
    "instagram son 60 dəq 2, Bakı günü 3, son 24 saat 4",
    "facebook son 60 dəq 0, Bakı günü 0, son 24 saat 0"
  ]);
});
