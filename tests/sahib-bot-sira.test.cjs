"use strict";
const test = require("node:test"), assert = require("node:assert/strict");
const fs = require("node:fs"), os = require("node:os"), path = require("node:path");
const SB = require("../.github/scripts/sahib-bot.cjs");
const start = "2026-12-14T18:18:21Z", basla = Date.parse(start);
const env = { SAHIB_TELEGRAM:"123456", TELEGRAM_BOT_TOKEN:"mock", GITHUB_REF:"refs/heads/main",
  GITHUB_REPOSITORY:"8ulduz/8ulduz", GH_TOKEN:"mock", VIDEO_SAHIB_BASLA:start };
const file = { file_id:"old-file",file_unique_id:"one-video",file_size:4 };
function bot(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(),"sahib-sira-"));
  t.after(()=>fs.rmSync(root,{force:true,recursive:true}));
  fs.mkdirSync(path.join(root,".github"));
  fs.writeFileSync(path.join(root,".github","video-kanal.json"),JSON.stringify({telegram:[{kanal:"The_News"}]}));
  let data = {items:[]}, mid = 0;
  const b = {root, now:basla+300000, sent:[], hal:{posted:[]}, fx:0};
  const nv = {oxu:()=>({data:SB.novbeTemiz(data)}),yaz:d=>{ data=d; return true; }};
  const ctx = SB.kontekst({env,root,state:{},app:{xariciPozur:()=>false},novbe:nv,now:()=>b.now,
    fetch:async url=>{
      if (url.endsWith("/contents/.github/video-v2-hal.json?ref=video-v2-durum"))
        return Response.json({content:Buffer.from(JSON.stringify(b.hal)).toString("base64")});
      if (url==="https://api.fxtwitter.com/Source/status/123456") {
        b.fx++;
        return Response.json({tweet:{id:"123456",text:"",created_timestamp:b.now/1000-3600,
          media:{videos:[{url:"https://video.twimg.com/test"+b.fx+".mp4",duration:187}]}}});
      }
      return new Response(null,{status:404});
    },
    gonder: async payload=>{
      const x=JSON.parse(payload.element);
      b.sent.push(x);
      return SB.novbeYaz(nv,x,b.now,basla)==="yazıldı";
    }});
  const send = async msg => (await SB.isle({message:{message_id:++mid,chat:{type:"private",id:123456},
    from:{id:123456,is_bot:false},...msg}},ctx))[0]?.text;
  return Object.assign(b,{ctx,nv,send,items:()=>nv.oxu().data.items});
}

test("Video qeydinin təkrarında yeni fayl və izah bir imzalı tapşırıqda qalır",async t=>{
  const b=bot(t);
  assert.equal(await b.send({video_note:file,from:{id:123456,is_bot:true}}),undefined);
  assert.match(await b.send({video_note:file}),/Tapşırığı qəbul/);
  const [a]=b.items();
  assert.ok(SB.imzaliElement(a,env));
  b.now+=30000;
  assert.match(await b.send({video:{...file,file_id:"new-file"},caption:"Yeni izah"}),/Tapşırığı qəbul/);
  const [x]=b.items();
  assert.equal(b.items().length,1);
  assert.equal(x.id,a.id);
  assert.equal(Date.parse(x.gelib),b.now);
  assert.notEqual(x.imza,a.imza);
  assert.ok(SB.imzaliElement(x,env));
  assert.equal(SB.novbeYaz(b.nv,a,b.now,basla),"var");
  assert.equal(b.ctx.gozle.length,1);
  assert.equal(b.ctx.gonderilen.length,1);
  const video=await SB.telegramVideoAl(x,{env,file:path.join(b.root,"note.mp4"),fetch:async (url,opt)=>{
    if (url.endsWith("/getFile")) {
      assert.equal(JSON.parse(opt.body).file_id,"new-file");
      return Response.json({ok:true,result:{...file,file_path:"video_notes/1.mp4"}});
    }
    return new Response("mock");
  }});
  assert.equal(video.caption,"Yeni izah");
  assert.doesNotMatch(JSON.stringify(b.sent),/new-file|Yeni izah/);
  for (const [p,status] of [[{proses:true},/göndərilir/],[{proses:false},/təsdiqləməyib/],[{nets:["facebook"]},/Facebook/]]) {
    b.now+=30000;
    b.hal.posted=[{id:a.id,t:b.now/1000,nets:[],...p}];
    assert.match(await b.send({video:file,caption:"Təcili"}),status);
  }
  assert.equal(b.sent.length,2);
});

test("Növbə yazısı geciksə də göndəriş rezervi ikinci dispatch-i saxlayır",async t=>{
  const b=bot(t);
  b.ctx.gonder=async p=>{b.sent.push(JSON.parse(p.element));return true;};
  await b.send({video:file});
  b.now+=61000;
  b.hal.posted=[{id:b.sent[0].id,proses:true,t:b.now/1000,nets:[]}];
  assert.match(await b.send({video:file}),/göndərilir/);
  assert.deepEqual(await SB.tesdiq(b.ctx),[]);
  assert.equal(b.ctx.gozle.length,0);
  assert.equal(b.sent.length,1);
});

test("Lent nömrəsi və bot linki eyni Telegram və Instagram qəbzini tapır",async t=>{
  const b=bot(t);
  const tg="https://t.me/The_News/219990", ig="https://www.instagram.com/reel/AbCdEF/";
  for (const text of [tg,ig]) assert.match(await b.send({text}),/Tapşırığı qəbul/);
  b.hal.posted=[{id:"tg-The_News/219990",nets:["facebook"]},{id:"ig-98765",_avtoId:"ig-AbCdEF",nets:["instagram"]}];
  b.now+=60000;
  assert.match(await b.send({text:"Təcili "+tg}),/Facebook/);
  assert.match(await b.send({text:ig}),/Instagram/);
  const q=await b.send({text:"/novbe"});
  assert.doesNotMatch(q.split("Tarixçə")[0],/The_News|AbCdEF/);
  assert.equal(b.sent.length,2);
});

test("V2 mətnsiz uzun X videosunu qəbul edir, ünvanı yeniləyir, mənbə vaxtını saxlayır",async t=>{
  const b=bot(t), text="https://x.com/Source/status/123456";
  assert.match(await b.send({text:"Təcili "+text}),/90 saniyə/);
  const [a]=b.items();
  assert.equal(a.oncelik,b.now);
  b.now+=60000;
  assert.match(await b.send({text}),/90 saniyə/);
  const [x]=b.items();
  assert.equal(b.items().length,1);
  assert.equal(x.t,a.t);
  assert.equal(x.u,"https://video.twimg.com/test2.mp4");
  assert.equal(x.oncelik,undefined);
  assert.equal(Date.parse(x.gelib),b.now);
  assert.ok(SB.imzaliElement(x,env));
  assert.equal(SB.novbeYaz(b.nv,a,b.now,basla),"var");
  assert.match(await b.send({text:"/novbe"}),/Növbədə 1 video/);
  b.hal.posted=[{id:x.id,nets:["instagram"]}];
  b.now+=60000;
  assert.match(await b.send({text}),/Instagram/);
  assert.equal(b.fx,2);
  assert.equal(b.sent.length,2);
  assert.match((await SB.xElement({...b.ctx,v2:false},{id:x.id,a:"Source"})).yox,/3 dəqiqə/);
});
