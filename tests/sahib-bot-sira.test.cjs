"use strict";
const test = require("node:test"), assert = require("node:assert/strict");
const fs = require("node:fs"), os = require("node:os"), path = require("node:path");
const SB = require("../.github/scripts/sahib-bot.cjs");
const Y = require("../.github/scripts/sahib-yeniden.cjs");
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
      if (url==="https://api.fxtwitter.com/i/status/2132752262627721636") {
        return Response.json({tweet:{id:"2132752262627721636",author:{screen_name:"Source"},
          text:"Çay süfrəsi",media:{videos:[{url:"https://video.twimg.com/source.mp4",duration:20}]}}});
      }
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

test("/yeniden konkret sahib əmrinə aiddir, ilk qəbzi və köhnə növbəni dəyişmir",async t=>{
  const b=bot(t), url="https://x.com/i/status/2132752262627721636";
  await b.send({text:url});
  const [first]=b.items();
  assert.equal(first.id,"2132752262627721636");
  b.now+=15*86400e3;
  b.hal.posted=[{id:first.id,nets:["instagram","facebook"]}];
  assert.match(await b.send({text:url}),/Instagram/);
  assert.equal(b.sent.length,1);
  const text="/yeniden@sample_bot instagram "+url;
  assert.match(await b.send({text,message_id:101}),/Yeni montaj.*Instagram/);
  assert.deepEqual(b.items()[0],first);
  const x=b.items()[1], s=SB.imzaliElement(x,env), op=Y.acar(s,env);
  assert.equal(x.id,first.id);
  assert.deepEqual(s.berpa,Y.yoxla(x,env));
  assert.deepEqual(s.berpa.nets,["instagram"]);
  assert.equal(s.berpa.msg,101);
  assert.match(op,/^berpa-[a-f0-9]{32}$/);
  assert.equal(SB.novbeYaz(b.nv,x,b.now,basla),"var");
  assert.equal(await b.send({text,message_id:101}),undefined);
  assert.match(await b.send({text}),/artıq var/);
  assert.match(await b.send({text:"/yeniden facebook "+url}),/Yeni montaj.*Facebook/);
  assert.equal(b.items().length,3);
  assert.equal(b.sent.length,3);
  b.now+=61000;
  await SB.tesdiq(b.ctx);
  assert.equal(b.ctx.gozle.length,0);
  b.hal.posted.push({id:op,nets:["instagram"]});
  b.nv.yaz({items:[first]});
  b.ctx.state.sahib.mid=[];
  assert.match(await b.send({text,message_id:101}),/Instagram/);
  assert.equal(b.sent.length,3);
  assert.deepEqual(b.items(),[first]);
});
test("paylaşılmadan 24 saatı bitən /yeniden əmri yenisinə mane olmur, bitmiş və qüvvədə olan əmr olur",async t=>{
  const b=bot(t), text="/yeniden instagram https://x.com/i/status/2132752262627721636";
  await b.send({text:text.split(" ").at(-1)});
  assert.match(await b.send({text,message_id:201}),/Yeni montaj/);
  const kohne=b.items()[1];
  b.now+=86400e3-1000;
  assert.match(await b.send({text,message_id:202}),/artıq var/);
  b.now+=2000;
  assert.match(await b.send({text,message_id:203}),/Yeni montaj.*Instagram/);
  // Köhnə sətir yenisi ilə əvəz olunur, adi tapşırıq qalır.
  assert.deepEqual(b.items().map(x=>x.berpa?.msg),[undefined,203]);
  assert.equal(SB.novbeYaz(b.nv,kohne,b.now,basla),"var");
  b.nv.yaz({items:[{...kohne,edildi:1}]});
  assert.match(await b.send({text,message_id:204}),/artıq var/);
  // Vaxtı bitmiş sətrin nömrəsi eynidir. Yeni yazı itibsə, köhnə sətir onu yazılmış göstərmir.
  assert.equal(b.ctx.gozle.at(-1).yenile,b.ctx.gozle.at(-1).item.gelib);
});
test("/yeniden faylın şifrəsini, izahını, ayrıca hesab seçimini və sahib imzasını qoruyur",async t=>{
  const b=bot(t);
  await b.send({video:file,caption:"/yeniden instagram,facebook Yeni başlıq"});
  const [x]=b.items();
  assert.ok(SB.imzaliElement(x,env));
  assert.deepEqual(x.berpa.nets,["facebook","instagram"]);
  assert.doesNotMatch(JSON.stringify(b.sent),/old-file|Yeni başlıq|one-video|123456"/);
  const copy=await SB.telegramVideoAl(x,{env,file:path.join(b.root,"one.mp4"),fetch:async url=>url.endsWith("/getFile")
    ? Response.json({ok:true,result:{...file,file_path:"videos/one.mp4"}}) : new Response("mock")});
  assert.equal(copy.caption,"Yeni başlıq");
  for (const patch of [{id:"12345678"},{gelib:start},{berpa:{...x.berpa,msg:9}},
    {berpa:{...x.berpa,nets:["youtube"]}},{berpa:{...x.berpa,operator:1}},{berpa:{...x.berpa,imza:"0".repeat(64)}}]) {
    const tampered={...x,...patch};
    assert.equal(Y.yoxla(tampered,env),null);
    assert.equal(Y.acar(tampered,env),"");
    assert.equal(SB.imzaliElement(tampered,env),null);
  }
  assert.equal(Y.acar(x,{...env,SAHIB_TELEGRAM:"999999"}),"");
  assert.equal(Y.acar(x,{...env,TELEGRAM_BOT_TOKEN:"other"}),"");
  const {imza,...unsigned}=x;
  assert.throws(()=>SB.novbeYaz(b.nv,unsigned,b.now),/imzasız/);
  assert.throws(()=>SB.novbeYaz(b.nv,{...x,berpa:{...x.berpa,nets:[]}},b.now),/siyahı/);
  assert.match(await b.send({video:file,caption:"/yeniden facebook"}),/artıq var/);
  assert.match(await b.send({text:"/yeniden hamisi https://t.me/The_News/321"}),/Yeni montaj/);
  assert.deepEqual(b.items()[1].berpa.nets,Y.hesablar);
  assert.match(await b.send({text:"/novbe"}),/Növbədə 2 video/);
});
test("/yeniden səhv platformaya, gizli linkə, yönləndirməyə və özgə mesaja görə işləmir",async t=>{
  const b=bot(t), link="https://t.me/The_News/12", text="/yeniden instagram "+link;
  for (const msg of [{text,from:{id:999,is_bot:false}},{text,from:{id:123456,is_bot:true}},
    {text,chat:{type:"group",id:123456}},{text,forward_origin:{}},{text,via_bot:{}},
    {text:"/yeniden "+link},{text:"/yeniden namelum "+link},{text:"/yeniden hamisi,instagram "+link},
    {text:"/yeniden instagram",entities:[{type:"text_link",url:link}]},{text:text+" "+link},
    {text:"/yeniden instagram https://other.invalid/x"},{text:"/yeniden instagram,instagram "+link},
    {video:file,caption:"/yeniden"},{video:file,caption:"/yeniden tikotok"},{video:file,caption:"/yeniden instagram",forward_date:1}])
    await b.send(msg);
  assert.deepEqual(b.sent,[]);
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

test("X linkindən gələn başlıq növbədə sonrakı izahdan ayrı qalır",async t=>{
  const b=bot(t);
  b.ctx.fetch=async()=>Response.json({tweet:{id:"123456",text:"İlk 3 cəhd uğursuz oldu.  🔥\n\n4-cü cəhddə qalib gəldi. https://t.co/abc",
    author:{screen_name:"Source"},media:{videos:[{url:"https://video.twimg.com/a.mp4",duration:20}]}}});
  const r=await SB.xElement({...b.ctx,v2:true},{a:"Source",id:"123456"});
  assert.equal(r.item?.src,"İlk 3 cəhd uğursuz oldu. 🔥\n4-cü cəhddə qalib gəldi.");
  assert.equal(require("../.github/scripts/v2/yoxla.cjs").menbeFormasi(r.item.src).ilkSetir,"İlk 3 cəhd uğursuz oldu.");
});

test("Bot yalnız cari Telegram cəhdinin iki yoxlama nəticəsini göstərir",async t=>{
  const b=bot(t), text="Ən gözəl qol hansıdır? https://x.com/i/status/2132752262627721636";
  await b.send({text});
  const [first]=b.items();
  const p={id:first.id,nets:["facebook"],cehdVaxt:{telegram:b.now},qebzYoxla:{telegram:{cehd:b.now,hal:"kanalda_yox"}}};
  b.hal.posted=[p];
  const hal=()=>b.send({text});
  assert.match(await hal(),/Facebook.*\nTelegram kanalında iki yoxlamada da tapılmadı/);
  p.cehdVaxt.telegram++;
  assert.doesNotMatch(await hal(),/kanalında iki/);
});
test("«Sildim, yenidən paylaş» düyməsi videonu sahibin başlığı ilə əvvəlki hesablara qaytarır",async t=>{
  const b=bot(t), url="https://x.com/i/status/2132752262627721636", owner={id:123456,is_bot:false}, chat={type:"private",id:123456};
  await b.send({text:"Ən gözəl qol hansıdır? "+url});
  const [first]=b.items(), botMsg={message_id:900,chat,from:{id:"mock",is_bot:true}};
  b.now+=86400e3;
  b.hal.posted=[{id:first.id,nets:["telegram","facebook","instagram"]}];
  const yolla=async id=>{
    const msg={message_id:id,date:Math.floor(b.now/1000),chat,from:owner,text:"Ən gözəl qol hansıdır? "+url};
    return {msg,out:(await SB.isle({message:msg},b.ctx))[0]};
  };
  const {msg,out}=await yolla(500);
  assert.match(out.text,/Qəbul edən hesablar — .*Facebook/);
  assert.equal(out.reply_parameters.message_id,500);
  const cb={id:"1",from:owner,data:out.reply_markup.inline_keyboard[0][0].callback_data,message:{...botMsg,reply_to_message:msg}};
  assert.equal(cb.data,SB.YENIDEN_DUYME);
  for (const bad of [{...cb,from:{id:9,is_bot:false}},{...cb,message:{...cb.message,from:{id:"other",is_bot:true}}},
    {...cb,message:{...cb.message,forward_date:1}},{...cb,message:{...cb.message,chat:{type:"group",id:123456}}}])
    assert.equal(await SB.yenidenDuyme(bad,b.ctx),"");
  assert.match(await SB.yenidenDuyme({...cb,message:botMsg},b.ctx),/yenidən göndərin/);
  assert.match(await SB.yenidenDuyme({...cb,message:{...botMsg,reply_to_message:{...msg,from:{id:9,is_bot:false}}}},b.ctx),/yenidən göndərin/);
  assert.equal(b.items().length,1);
  assert.match(await SB.yenidenDuyme(cb,b.ctx),/Yeni montaj/);
  const x=b.items().find(y=>y.berpa), s=SB.imzaliElement(x,env);
  assert.deepEqual(s.berpa.nets,["facebook","instagram","telegram"]);
  assert.equal(SB.basliqAc(s,env),"Ən gözəl qol hansıdır?");
  assert.doesNotMatch(JSON.stringify(b.sent),/gözəl qol/);
  // İkinci basış və qəbul alınana qədər yeni mesaj ikinci paylaşım yaratmır.
  assert.match(await SB.yenidenDuyme(cb,b.ctx),/artıq var/);
  const iki=await yolla(501), cb2={...cb,message:{...botMsg,reply_to_message:iki.msg}};
  assert.match(await SB.yenidenDuyme(cb2,b.ctx),/artıq var/);
  // Göndəriş davam edir: qalan hesablar bir saat gözlənilir.
  const qebz={id:Y.acar(s,env),t:Math.floor(b.now/1000),nets:["facebook"]};
  b.hal.posted.push(qebz);
  assert.match(await SB.yenidenDuyme(cb,b.ctx),/Qəbul edən hesablar — Facebook/);
  assert.match(await SB.yenidenDuyme(cb2,b.ctx),/artıq var/);
  assert.equal(b.items().filter(y=>y.berpa).length,1);
  // Təkrar video hesablara çatıb, sahib onu da silib və yeni mesajla əmr verir.
  b.now+=61000;
  const evvel=await yolla(502), cbE={...cb,message:{...botMsg,reply_to_message:evvel.msg}};
  b.now+=61000;
  Object.assign(qebz,{nets:["facebook","instagram","telegram"],bitdi:b.now,berpaAsli:first.id});
  b.now+=61000;
  // Qəbuldan əvvəl yazılan mesaj silinmə demək deyil: ikinci paylaşım yaranmır.
  assert.match(await SB.yenidenDuyme(cbE,b.ctx),/artıq var[^]*yeni mesajla göndərin/);
  // Əsas paylaşım jurnaldan düşsə də, düymə təkrar videonun qəbzi ilə çıxır.
  b.hal.posted=[qebz];
  const uc=await yolla(503), cb3={...cb,message:{...botMsg,reply_to_message:uc.msg}};
  assert.match(await SB.yenidenDuyme(cb3,b.ctx),/Yeni montaj/);
  assert.deepEqual(b.items().filter(y=>y.berpa).map(y=>y.berpa.msg),[503]);
  assert.match(await SB.yenidenDuyme(cb3,b.ctx),/artıq var/);
  // Köhnə mesajın düyməsi yenidən basılsa, ikinci paylaşım yaranmır.
  assert.match(await SB.yenidenDuyme(cb,b.ctx),/Qəbul edən hesablar/);
  assert.equal(SB.novbeYaz(b.nv,x,b.now,basla),"var");
});
test("bütün hesablara çatmış təkrar video jurnaldan düşəndən sonra da yenidən sifariş olunur",async t=>{
  const b=bot(t), url="https://x.com/i/status/2132752262627721636", owner={id:123456,is_bot:false}, chat={type:"private",id:123456};
  await b.send({text:url});
  const [first]=b.items();
  b.now+=86400e3;
  b.hal.posted=[{id:first.id,nets:["facebook"],bitdi:b.now-3600e3}];
  const yolla=id=>SB.isle({message:{message_id:id,date:Math.floor(b.now/1000),chat,from:owner,text:"/yeniden facebook "+url}},b.ctx);
  assert.match((await yolla(500))[0].text,/Yeni montaj/);
  // Hesab qəbul edib, növbə bağlanıb, qeyd isə qısa jurnaldan düşüb.
  const r=b.nv.oxu(), bagla=x=>x.berpa ? {...x,edildi:1} : x;
  b.nv.yaz({...r.data,items:r.data.items.map(bagla)},r.tip);
  b.hal.posted=[]; b.ctx.gonderilen.length=0; b.ctx.gozle.length=0;
  b.now+=3600e3;
  assert.match((await yolla(501))[0].text,/artıq var/);
  b.now+=2*86400e3;
  assert.match((await yolla(502))[0].text,/Yeni montaj/);
  assert.deepEqual(b.items().filter(y=>y.berpa).map(y=>y.berpa.msg),[502]);
});
test("köhnə mesajın düyməsi bir gündən sonra da ikinci paylaşım yaratmır, bağlanmış təkrar isə bir saat gözlətmir",async t=>{
  const url="https://x.com/i/status/2132752262627721636", owner={id:123456,is_bot:false}, chat={type:"private",id:123456};
  const hazir=async()=>{
    const b=bot(t);
    await b.send({text:url});
    const [first]=b.items(), botMsg={message_id:900,chat,from:{id:"mock",is_bot:true}};
    b.now+=86400e3;
    b.hal.posted=[{id:first.id,nets:["facebook","telegram"],bitdi:b.now-7200e3}];
    const link=id=>({message_id:id,date:Math.floor(b.now/1000),chat,from:owner,text:url});
    const bas=msg=>SB.yenidenDuyme({id:"1",from:owner,data:SB.YENIDEN_DUYME,message:{...botMsg,reply_to_message:msg}},b.ctx);
    const yaz=(id,nets)=>SB.isle({message:{...link(id),text:"/yeniden "+nets+" "+url}},b.ctx).then(r=>r[0].text);
    const qebz=(nets,ek={})=>{ const x=b.items().find(y=>y.berpa), p={id:Y.acar(x,env),berpaAsli:first.id,t:Math.floor(b.now/1000),nets,bitdi:b.now,...ek}; b.hal.posted.push(p); return p; };
    return {b,link,bas,yaz,qebz,first};
  };
  // YouTube cavab verməyib, növbə sətri bağlanmayıb. 24 saat keçsə də, köhnə mesaj yeni əmr deyil.
  const a=await hazir(), evvel=a.link(499);
  assert.match(await a.yaz(500,"facebook,telegram,youtube"),/Yeni montaj/);
  a.b.now+=120e3; a.qebz(["facebook","telegram"],{cehdVaxt:{youtube:a.b.now}});
  a.b.now+=90000e3;
  a.b.ctx.gonderilen.length=0; a.b.ctx.gozle.length=0;
  assert.match(await a.bas(evvel),/artıq var[^]*yeni mesajla göndərin/);
  // Yeni mesaj keçir. Cavabı itən YouTube əmri bağlamasın deyə siyahıya düşmür.
  assert.match(await a.bas(a.link(501)),/Yeni montaj/);
  assert.deepEqual(a.b.items().find(y=>y.berpa).berpa.nets,["facebook","telegram"]);
  // TikTok bağlıdır: təkrar qalan hesablara çatıb və növbə sətri bağlanıb.
  const c=await hazir();
  assert.match(await c.yaz(500,"facebook,telegram,tiktok"),/Yeni montaj/);
  c.b.now+=120e3; c.qebz(["facebook","telegram"]);
  c.b.now+=480e3;
  assert.match(await c.bas(c.link(501)),/artıq var/,"bağlanmayıbsa, bir saat gözlənilir");
  const r=c.b.nv.oxu();
  c.b.nv.yaz({...r.data,items:r.data.items.map(x=>x.berpa ? {...x,edildi:1} : x)},r.tip);
  c.b.ctx.gonderilen.length=0; c.b.ctx.gozle.length=0;
  assert.match(await c.bas(c.link(502)),/Yeni montaj/);
  assert.deepEqual(c.b.items().find(y=>y.berpa).berpa.nets,["facebook","telegram","tiktok"],"gözləyən hesab da yeni montajı alır");
  // Başqa hesabın gözləyən əmri düyməni bağlamır.
  const d=await hazir();
  assert.match(await d.yaz(500,"youtube"),/Yeni montaj/);
  d.b.now+=3600e3;
  assert.match(await d.bas(d.link(501)),/Yeni montaj/);
  assert.deepEqual(d.b.items().filter(y=>y.berpa).map(y=>y.berpa.nets.join()),["youtube","facebook,telegram"]);
});
