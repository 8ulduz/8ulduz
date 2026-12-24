"use strict";
const test = require("node:test"), assert = require("node:assert/strict");
const fs = require("node:fs"), os = require("node:os"), path = require("node:path");
const P = require("../.github/scripts/v2/paylas.cjs");
const TK = require("../.github/scripts/v2/qaralama.cjs");
const Son = require("../.github/scripts/v2/son-kadr.cjs");
const TT = require("../.github/scripts/tiktok.cjs");
const V = require("../.github/scripts/veziyyet.cjs");
const VTK = require("../.github/scripts/video-tekrar.cjs");
const now = Date.parse("2026-12-16T06:05:00Z");
const iso = t => new Date(t).toISOString();
function hazirla(t) {
  t.mock.timers.enable({apis:["Date"],now});
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),"8u-tt-teze-"));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const file=path.join(dir,"video.mp4"), buf=Buffer.from("0000ftypvideo-8ulduz.az");
  fs.writeFileSync(file,buf);
  const x={id:"tg-azxeber1/66494",nov:"tg",m:"xeber",sahib:false,_az:true,
    title:"Bakıda piyadaların hərəkəti üçün nəzərdə tutulan səki zəbt edilib",
    source:"Azxeber.com",link:"https://t.me/azxeber1/66494",url:"https://cdn4.telesco.pe/file/test",
    publishedAt:iso(now-62000),_derc:now-84000,xeberSon:now-84000+300000};
  Son.qeyd(x,file);
  const key="test-secret",env={VIDEO_V2_CANLI:"1",TIKTOK_CLIENT_KEY:"test",TIKTOK_CLIENT_SECRET:key,GITHUB_TOKEN:"test"};
  let state={auth:TT.seal({access:"test-access",accessUntil:now/1000+3600,scope:"video.upload"},key),posted:{}};
  const count={init:0,put:0,status:0}, logs=[];
  const fetch=async(url,opt)=>{
    if(url.endsWith("/contents/tiktok.json?ref=tiktok-veziyyet")) {
      return Response.json({sha:"test",content:Buffer.from(JSON.stringify(V.paket(state,key,"tiktok"))).toString("base64")});
    }
    if(url.endsWith("/contents/tiktok.json") && opt.method==="PUT") {
      state=V.ac(JSON.parse(Buffer.from(JSON.parse(opt.body).content,"base64")),key,"tiktok").state;
      return Response.json({content:{sha:"next"}});
    }
    if(url.endsWith("/post/publish/inbox/video/init/")) {
      count.init++;
      return Response.json({data:{publish_id:"pid-1",upload_url:"https://upload.example/"}});
    }
    if(url==="https://upload.example/") {
      assert.equal(state.posted[x.id]?.p,"pid-1");
      assert.equal(opt.method,"PUT");
      assert.deepEqual(opt.body,buf);
      count.put++;
      return new Response("",{status:201});
    }
    if(url.endsWith("/post/publish/status/fetch/")) {
      assert.equal(JSON.parse(opt.body).publish_id,"pid-1");
      count.status++;
      return Response.json({data:{status:"SEND_TO_USER_INBOX"}});
    }
    throw Error("Gözlənilməyən sorğu");
  };
  return {file,x,count,logs,deps:{env,fetch,now,log:s=>logs.push(s),yalniz:["tiktok"]}};
}

test("Avtomatik Azərbaycan xəbəri ilk dərc vaxtı ilə TikTok qaralamasına gedir, eyni fayl ikinci dəfə yüklənmir",async t=>{
  const {file,x,count,deps,logs}=hazirla(t);
  const r=await P.paylas(file,x,deps);
  assert.deepEqual([...r],[{net:"tiktok",id:"pid-1",link:""}],logs.join("\n"));
  assert.deepEqual(count,{init:1,put:1,status:1});
  await P.paylas(file,x,deps);
  assert.equal(count.init,1);
  assert.equal(count.put,1);
  const m=P.metaOf(x);
  assert.equal(m.publishedAt,iso(x._derc));
  assert.equal(VTK.xeberSon(m,{}),x.xeberSon);
  assert.equal(P.metaOf({...x,_derc:now}).publishedAt,x.publishedAt);
  assert.equal(P.metaOf({...x,_derc:undefined}).publishedAt,x.publishedAt);
});

test("Hazırlanma tarixi ilk dərci əvəz etmir və son müddəti uzatmır",async t=>{
  const {file,x,count,deps}=hazirla(t);
  for (const v of [
    {...x,xeberSon:now},
    {...x,_derc:now-301000,xeberSon:now-1000},
    {...x,_derc:undefined,publishedAt:undefined}
  ]) {
    assert.ok(VTK.vaxtRedd(VTK.xeberSon(P.metaOf(v),{}),now));
    assert.equal(await TK.tiktok(file,v,deps),null);
  }
  assert.deepEqual(count,{init:0,put:0,status:0});
});
