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
