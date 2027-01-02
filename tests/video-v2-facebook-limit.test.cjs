"use strict";
const test = require("node:test"), assert = require("node:assert/strict");
const P = require("../.github/scripts/v2/paylas.cjs");
const V = require("../.github/scripts/sosial-video.cjs");
const env = { FB_PAGE_ID:"111", FB_PAGE_TOKEN:"test", VIDEO_FB_SERH:"0" };
const x = { id:"sahib-1", sahib:true, title:"Bakıda körpü istifadəyə verildi", duration:10, url:"https://video.twimg.com/video.mp4" };
const indi = Date.parse("2026-12-15T05:00:00Z");
const gonder = (state,fetch,yalniz=["facebook"]) => P.paylas(__filename,x,{env,state,fetch,yalniz,log:()=>{}});
// Facebook-un həqiqi Graph adapterini yalnız saxta HTTP cavabları ilə işə sal.
function graph(cavab) {
  return async (url,opt) => {
    if (url.includes("?fields=access_token")) return cavab("prepare") || Response.json({id:"111"});
    if (url.endsWith("/video_reels")) {
      const merhele = new URLSearchParams(opt.body).get("upload_phase");
      return cavab(merhele) || Response.json(merhele === "start" ? {video_id:"222"} : {success:true});
    }
    if (url.includes("/video-upload/")) return cavab("upload") || Response.json({success:true});
    if (url.includes("?fields=status")) return Response.json({status:{video_status:"ready"}});
    throw Error("Naməlum sınaq sorğusu");
  };
}

test("HTTP 429 növbədəki Facebook göndərişini də saxlayır, Instagram davam edir", async t => {
  let now = indi, fb = 0, ig = 0;
  t.mock.method(Date,"now",() => now);
  const facebook = V.networks(env).find(n => n.name === "facebook");
  t.mock.method(V,"networks",() => [facebook,{
    name:"instagram", prepare:async () => true, post:async () => ({ok:true,id:String(++ig)})
  }]);
  const state = {}, f = graph(merhele => {
    if (merhele === "prepare" && ++fb === 1) return new Response("",{status:429,headers:{"Retry-After":"180"}});
  });
  const iki = () => gonder(state,f,["facebook","instagram"]);
  for (const r of await Promise.all([iki(),iki()])) {
    assert.deepEqual(r.map(n => n.net),["instagram"]);
    assert.deepEqual(r.tekrar,["facebook"]);
    assert.deepEqual(r.qeyriMueyyen,[]);
  }
  assert.deepEqual(state.fasileSon,{facebook:indi+180000});
  assert.deepEqual({fb,ig},{fb:1,ig:2});
  now += 180000;
  assert.deepEqual((await iki()).map(n => n.net).sort(),["facebook","instagram"]);
  assert.deepEqual({fb,ig},{fb:2,ig:3});
});

test("Facebook dərc mərhələsindəki məhdudiyyətdən sonra təkrar getmir, HTTP tarixi saxlanılır", async t => {
  t.mock.method(Date,"now",() => indi);
  const state = {}, son = indi+7200e3;
  const r = await gonder(state,graph(m => m === "finish" &&
    Response.json({error:{code:613}},{status:400,headers:{"Retry-After":new Date(son).toUTCString()}})));
  assert.deepEqual(r.tekrar,[]);
  assert.deepEqual(r.qeyriMueyyen,["facebook"]);
  assert.equal(state.fasileSon.facebook,son);
});

test("uzun videonun birbaşa dərcində 429 cavabı da yalnız Facebook-u saxlayır", async t => {
  t.mock.method(Date,"now",() => indi);
  const state = {}, sorqu = [];
  const fetch = async url => {
    sorqu.push(new URL(url).pathname.split("/").at(-1));
    return url.endsWith("/videos") ? new Response("",{status:429}) : Response.json({id:"111"});
  };
  const r = await P.paylas(__filename,{...x,duration:91},{state,env,fetch,yalniz:["facebook"],log:()=>{}});
  assert.deepEqual(sorqu,["111","videos"]);
  assert.deepEqual(state.fasileSon,{facebook:indi+3600e3});
  assert.deepEqual(r.tekrar,[]);
  assert.deepEqual(r.qeyriMueyyen,["facebook"]);
});

test("Graph sorğu həddi açıq göstəriləndə etibarlı Retry-After yoxdursa bir saat gözlənilir", async t => {
  t.mock.method(Date,"now",() => indi);
  for (const error of [{code:4},{code:"17"},{code:32},{message:"Application request limit reached"},{message:"Too many requests"},
    {message:"Daily publication limit reached"},{message:"You have reached your daily Reels limit"},
    {message:"Page exceeded its content publishing limit"}]) {
    const state = {};
    const r = await gonder(state,graph(m => m === "start" &&
      Response.json({error},{status:400,headers:{"Retry-After":"-1"}})));
    assert.equal(state.fasileSon.facebook,indi+3600e3);
    assert.deepEqual(r.tekrar,["facebook"]);
    assert.deepEqual(r.qeyriMueyyen,[]);
  }
});

test("məzmun, giriş icazəsi və şəbəkə xətası Facebook sorğu həddi sayılmır", async () => {
  for (const error of [{code:368,message:"spam"},{code:190,message:"Token expired"},{message:"Too many tags"},{message:"Video exceeded the file size limit"},null]) {
    const state = {};
    const r = await gonder(state,graph(m => {
      if (m !== "upload") return;
      if (!error) throw Error("timeout");
      return Response.json({error},{status:400});
    }));
    assert.equal(state.fasileSon?.facebook,undefined);
    assert.deepEqual(r.tekrar,["facebook"]);
  }
});

const canli={...env,VIDEO_META_REDAKSIYA:"1",VIDEO_YERLI_XEBER:"1",VIDEO_META_SERBEST:"1",IG_USER_ID:"333"};
const yerli=()=>({...x,id:"tg-apa_az/300",sahib:false,nov:"tg",m:"xeber",yerliXeber:true,xeberSon:Date.now()+5*60000});
test("Facebook dərc cavabını itirdikdə yalnız həmin video nömrəsini oxuyur", async()=>{
  const hazir={id:"222",permalink_url:"/reel/222",status:{video_status:"ready",publishing_phase:{status:"complete"}}};
  for(const [fin,video,ok,oxu] of [[{},hazir,true,1],[null,hazir,true,1],[{},{...hazir,id:"333"},false,1],
      [{},{...hazir,status:{video_status:"ready"}},false,1],[{},{...hazir,published:false},false,1],
      [{error:{code:200}},hazir,false,0]]){
    let finish=0,get=0;
    const normal=graph(m=>{
      if(m==="finish"){
        finish++;
        if(fin===null) throw Error("itdi");
        return Response.json(fin);
      }
    });
    const fetch=async(url,opt)=>{
      if(!url.includes("/222?fields=id,status,permalink_url")) return normal(url,opt);
      if(opt.method==="GET" && opt.redirect==="error") get++;
      return Response.json(video);
    };
    const r=await P.paylas(__filename,yerli(),{env:canli,state:{},fetch,log(){},yalniz:["facebook"]});
    assert.deepEqual([finish,get],[1,oxu]);
    assert.deepEqual(r.map(p=>p.id),ok?["222"]:[]);
    assert.deepEqual(r.tekrar,[]);
    if(!ok) assert.deepEqual(r.qeyriMueyyen,["facebook"]);
  }
});
test("Instagram həqiqi son yeri istifadə edir, dolanda yalnız öz kvotasını yenidən soruşur",async t=>{
  let now=indi,istifade=100,sor=0;
  t.mock.method(Date,"now",()=>now);
  let derc=0;
  const state={},fetch=async url=>{
    if(url.includes("content_publishing_limit")){
      sor++;
      return Response.json({data:[{quota_usage:istifade,config:{quota_total:100}}]});
    }
    if(url.includes("/media_publish")){derc++;return Response.json({id:"555"});}
    if(url.includes("/media?")) return Response.json({data:[{id:"555"}]});
    if(url.includes("fields=status_code")) return Response.json({status_code:"FINISHED"});
    if(url.includes("ig-api-upload")) return Response.json({success:true});
    return Response.json({id:"111"});
  };
  const gonder=()=>P.paylas(__filename,yerli(),{env:canli,state,fetch,log(){},yalniz:["instagram"]});
  const r=await gonder();
  assert.deepEqual(r.tekrar,["instagram"]);
  assert.deepEqual(state.fasileSon,{instagram:indi+60000});
  await gonder();
  assert.equal(sor,1);
  now+=60000;
  istifade=99;
  assert.equal(derc,0);
  assert.deepEqual((await gonder()).map(p=>p.id),["555"]);
  assert.equal(derc,1);
  assert.equal(sor,3);
});
