"use strict";
const test = require("node:test"), assert = require("node:assert/strict");
const fs = require("node:fs"), path = require("node:path"), os = require("node:os"), crypto = require("node:crypto");
const SB = require("../.github/scripts/sahib-bot.cjs");
const start = "2026-12-14T18:18:21Z", now = Date.parse(start) + 300000, date = new Date(now).toISOString();
const env = { SAHIB_TELEGRAM:"695834225", TELEGRAM_BOT_TOKEN:"mock:private-only", GITHUB_REF:"refs/heads/main",
  GITHUB_REPOSITORY:"8ulduz/8ulduz", GH_TOKEN:"mock-gh", VIDEO_SAHIB_BASLA:start };
const privateFile = { file_id:"telegram_file_confidential", file_unique_id:"secret_unique_identity", file_size:8, duration:18 };
const caption = "Təcili Şəxsi videonun izahı";
let seq=0;
function update(props) {
  return { message:{ message_id: ++seq, chat:{type:"private", id:Number(env.SAHIB_TELEGRAM)},
    from:{id:Number(env.SAHIB_TELEGRAM),is_bot:false}, ...props } };
}
const item = (id, a, fields = {}) => ({id, a, gelib:date, ...fields});
function setup(t, data = {items:[]}, hal = {posted:[]}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(),"8u-sahib-"));
  t.after(() => fs.rmSync(dir,{recursive:true,force:true}));
  const file = path.join(dir,"video.mp4"), sent = [], calls = [], logs = [];
  const nv = {
    oxu: () => ({tip:"test",data:SB.novbeTemiz(data)}),
    yaz: d => { data = d; return true; }
  };
  const ctx = SB.kontekst({env:{...env}, state:{}, root:dir, novbe:nv, now:()=>now, log:s=>logs.push(s),
    fetch: async url=>{
      calls.push(url);
      if (url.endsWith("/contents/.github/video-v2-hal.json?ref=video-v2-durum"))
        return Response.json({content:Buffer.from(JSON.stringify(hal)).toString("base64")});
      throw Error("gözlənilməyən sorğu");
    },
    gonder: async payload=>{
      sent.push(payload);
      assert.equal(payload.tur,"novbe");
      return !!SB.novbeYaz(nv,JSON.parse(payload.element),now,Date.parse(start));
    }});
  return { ctx,nv,file,sent,calls,logs, send: m=>SB.isle(update(m),ctx) };
}

test("şəxsi video şifrələnir, növbə və jurnalda şəxsi məlumat görünmür, təkrar bir fayldır",async t=>{
  const b=setup(t);
  const [reply]=await b.send({video:privateFile,caption});
  assert.match(reply.text,/⚡/);
  assert.equal(b.sent.length,1);
  const first=b.nv.oxu().data.items[0];
  assert.match(first.id,/^tgfile-[a-f0-9]{32}$/);
  assert.equal(first.oncelik,now);
  assert.equal(first.tur,"tgfile");
  assert.deepEqual(Object.keys(first).sort(),["bot","gelib","id","imza","oncelik","tgenc","tur"]);
  const publicData = JSON.stringify([b.sent,b.nv.oxu(),b.logs]);
  for(const text of [env.TELEGRAM_BOT_TOKEN,env.SAHIB_TELEGRAM,privateFile.file_id,privateFile.file_unique_id,"Şəxsi videonun izahı"]) {
    assert.equal(publicData.includes(text),false);
  }
  const [copy]=await b.send({document:{...privateFile,mime_type:"video/mp4",file_name:"clip.mp4"}});
  assert.match(copy.text,/Artıq növbədədir/);
  assert.equal(b.sent.length,1);
  const video=Buffer.from("12345678"), calls=[];
  const r=await SB.telegramVideoAl(first,{env,file:b.file,fetch:async (url,o)=>{
    calls.push(url);
    assert.equal(o.redirect,"error");
    if(url.endsWith("/getFile")) {
      assert.equal(o.method,"POST");
      assert.deepEqual(JSON.parse(o.body),{file_id:privateFile.file_id});
      return Response.json({ok:true,result:{...privateFile,file_path:"videos/file_1.mp4"}});
    }
    assert.equal(url,"https://api.telegram.org/file/bot"+env.TELEGRAM_BOT_TOKEN+"/videos/file_1.mp4");
    return new Response(video);
  }});
  assert.equal(calls.length,2);
  assert.deepEqual(r,{ok:true,caption:"Şəxsi videonun izahı",hash:crypto.createHash("sha256").update(video).digest("hex")});
  assert.deepEqual(fs.readFileSync(b.file),video);
});
test("video sənədi fayl adı və gizli izahı açıq növbəyə daşımır, təsdiq üçün geri qaytarılmır",async t=>{
  const b=setup(t);
  const [reply]=await b.send({document:{...privateFile,mime_type:"application/octet-stream",file_name:"gizli.MP4"},caption:"öz videom"});
  assert.match(reply.text,/ikinci təsdiq istəmədən/);
  assert.doesNotMatch(reply.text,/Təsdiqsiz paylaşılmayacaq/);
  assert.doesNotMatch(JSON.stringify(b.sent),/gizli|öz videom/);
  assert.equal(b.nv.oxu().data.items[0].tur,"tgfile");
});
test("yalnız şəxsi çatda sahibin özü və yalnız Telegram-ın ölçü həddində",async t=>{
  const b=setup(t);
  for(const o of [{from:{id:123,is_bot:false}},{from:{id:env.SAHIB_TELEGRAM,is_bot:true}},
    {chat:{id:env.SAHIB_TELEGRAM,type:"group"}},{chat:{id:123,type:"private"}}]) {
    assert.deepEqual(await b.send({...o,video:privateFile}),[]);
  }
  assert.equal(b.calls.length,0);
  const [reply]=await b.send({video:{...privateFile,file_size:20*1024*1024+1}});
  assert.match(reply.text,/20 MB/);
  assert.deepEqual(b.sent,[]);
});
test("içərik, sahib və nömrə bağlıdır, səhv açara və ya dəyişmiş nömrəyə fayl verilmir",async t=>{
  const b=setup(t);
  await b.send({video:privateFile});
  const x=b.nv.oxu().data.items[0];
  let attempts=0;
  for(const [item,e] of [[x,{...env,TELEGRAM_BOT_TOKEN:"fərqli"}],[x,{...env,SAHIB_TELEGRAM:"888"}],
    [{...x,id:"tgfile-"+"1".repeat(32)},env],[{...x,tgenc:x.tgenc.slice(1)},env]]) {
    const r=await SB.telegramVideoAl(item,{env:e,file:b.file,fetch:async()=>{attempts++;throw Error();}});
    assert.equal(r.ok,false);
    assert.equal(r.qati,true);
  }
  assert.equal(attempts,0);
  assert.equal(fs.existsSync(b.file),false);
});
test("etibarsız yol, həddən böyük və yarımçıq video diskə yazılmır, xəta ünvanı gizlidir",async t=>{
  const b=setup(t);
  await b.send({video:privateFile});
  const x=b.nv.oxu().data.items[0];
  for(const fields of [{file_path:"../token"},{file_path:"https://test.invalid/video.mp4"},
    {file_size:23*1024*1024},{file_unique_id:"mismatch"},{file_size:8}]) {
    const r=await SB.telegramVideoAl(x,{env,file:b.file,fetch:async url=>url.endsWith("/getFile")
      ? Response.json({ok:true,result:{...privateFile,file_path:"videos/file.mp4",...fields}}) : new Response("short")});
    assert.equal(r.ok,false);
    assert.equal(fs.existsSync(b.file),false);
  }
  const r=await SB.telegramVideoAl(x,{env,file:b.file,fetch:async url=>{throw Error(url);}});
  assert.equal(r.ok,false);
  assert.equal(JSON.stringify(r).includes(env.TELEGRAM_BOT_TOKEN),false);
});
test("yeni element edildi, dayan və sahibIcaze yaza bilmir, əvvəl tamamlanmış element yenidən açılmır",t=>{
  const old=item("1111111","Old",{edildi:1});
  const b=setup(t,{items:[old]});
  const fake=item("2222222","New",{edildi:1,sahibIcaze:1,dayan:1});
  assert.equal(SB.novbeYaz(b.nv,fake,now),"yazıldı");
  const [one,two]=b.nv.oxu().data.items;
  assert.equal(one.edildi,1);
  for (const k of ["edildi","dayan","sahibIcaze"]) assert.equal(two[k],undefined);
});
test("/novbe canlı qəbzləri tarixçədə, qeyri-müəyyən rezervi öz statusunda göstərir",async t=>{
  const items = [item("1111111","A"),item("2222222","B"),item("3333333","C",{edildi:1}),item("4444444","D")];
  const b=setup(t,{items},{posted:[
    {id:items[0].id,nets:["instagram","facebook"]},{id:items[0].id,nets:["tiktok"]},
    {id:items[1].id,nets:[],proses:false},{id:items[3].id,nets:[],t:now/1000,proses:true}
  ]});
  const [reply]=await b.send({text:"/novbe"});
  const [active,history]=reply.text.split("Tarixçə");
  assert.match(active,/Növbədə 2 video/);
  assert.match(active,/@B .*təsdiqləməyib/);
  assert.match(active,/@D .*Hələ qəbul cavabı yoxdur/);
  assert.doesNotMatch(active,/@A |@C /);
  assert.match(history,/@A .*Instagram, Facebook, TikTok \(qaralama\)/);
  assert.match(history,/@C .*bağlanıb/);
  const [status]=await b.send({text:"Təcili https://x.com/B/status/2222222"});
  assert.match(status.text,/təsdiqləməyib/);
  assert.doesNotMatch(status.text,/paylaşılıb/);
  assert.equal(b.sent.length,0);
});
test("keçidədək qalanlar yenidən göndərilmir, yeni əmr və naməlum tarix ayrıca tanınır",async t=>{
  const old={gelib:new Date(Date.parse(start)-1).toISOString()};
  const items=[item("1111111","Old",old),item("2222222","Urgent",{...old,oncelik:now}),
    item("3333333","New",{gelib:start}),item("4444444","Unknown",{gelib:""}),item("5555555","Resent",old)];
  const b=setup(t,{items,tekrar:[{id:"5555555",tekrar:date}]});
  const [reply]=await b.send({text:"/novbe"});
  const [active,history]=reply.text.split("Tarixçə");
  assert.match(active,/Növbədə 4 video/);
  assert.doesNotMatch(active,/@Old/);
  assert.match(history,/@Old .*köhnə tapşırıq/);
  for(const name of ["Urgent","New","Unknown","Resent"]) assert.ok(active.includes("@"+name));
  const [again]=await b.send({text:"https://x.com/Old/status/1111111"});
  assert.match(again.text,/Tapşırığı qəbul etdim/);
  assert.equal(b.sent.length,1);
  assert.equal(JSON.parse(b.sent[0].element).gelib,date);
});

test("ekrandakı hər iki köhnə link yalnız yenidən veriləndə qəbul edilir; yeni qəbz təkrarı bağlayır",async t=>{
  const M=require("../.github/scripts/v2/menbe.cjs"), Q=require("../.github/scripts/v2/qayda.cjs");
  const ids=["2131353501213282766","2132165905199370400"];
  const old=ids.map((id,i)=>item(id,i?"FranLanzat":"thshaber",{gelib:"2026-12-11T10:00:00Z",u:"https://video.twimg.com/"+id+".mp4",oncelik:123}));
  const hal={posted:[{id:ids[1],nov:"sahib",t:Math.floor(Date.parse(start)/1000)-7200,nets:[],hash:"oldhash"}],sahibBitdi:[ids[1]],hash:["oldhash"]};
  const b=setup(t,{items:[],arxiv:old},hal);
  assert.equal(b.nv.oxu().data.items.length,0);
  for(const x of old) {
    const [r]=await b.send({text:"https://x.com/"+x.a+"/status/"+x.id+"/video/1?s=19"});
    assert.match(r.text,/Tapşırığı qəbul etdim/);
  }
  const data=b.nv.oxu().data;
  assert.equal(data.arxiv.length,0);
  assert.equal(data.items.length,2);
  assert.ok(data.items.every(i=>i.gelib===date && !i.oncelik));
  const x=M.sahibAday(data.items[1],now);
  assert.equal(Q.yeniden(M.sahibAday(old[1],now),hal,env),false);
  assert.equal(Q.yeniden(x,hal,env),true);
  assert.equal(Q.tekrar({...x,hash:"oldhash",_yeniden:Date.parse(start)},hal,now),"");
  hal.posted.push({id:x.id,nov:"sahib",t:now/1000,nets:["facebook"],hash:"oldhash"});
  assert.equal(Q.yeniden(x,hal,env),false);
  assert.match(Q.tekrar({...x,hash:"oldhash",_yeniden:Date.parse(start)},hal,now),/hash/);
  const [again]=await b.send({text:"https://x.com/FranLanzat/status/"+x.id});
  assert.match(again.text,/Facebook/);
  assert.equal(b.sent.length,2);
});

test("şəxsi fayl montajda yalnız şifrəsi açılan və izi yoxlanmış baytlardan oxunur",async t=>{
  const M=require("../.github/scripts/v2/menbe.cjs"), S=require("../.github/scripts/v2/sahib.cjs");
  const b=setup(t);
  await b.send({video:privateFile,caption:caption+" @ad https://example.org/link"});
  const it=M.sahibAday(b.nv.oxu().data.items[0],now);
  const f=async u=>u.includes("getFile")?Response.json({ok:true,result:{...privateFile,file_path:"videos/demo.mp4"}}):new Response(Buffer.from("12345678"));
  const r=await S.hazirla(it,{env,f,dir:path.dirname(b.file)});
  assert.ok(r.ok);assert.ok(!r.x.tgenc);
  assert.equal(r.x.text,"Şəxsi videonun izahı");
  assert.equal(S.gotur(r.x,path.dirname(b.file),b.file).ok,true);
  assert.equal(S.fayldir({...r.x,hash:"wrong"}),false);
  assert.equal(S.fayldir({...r.x,hash:crypto.createHash("sha256").update(fs.readFileSync(b.file)).digest("hex")}),true);
});

test("keçid zamanı köhnə iş yeni X sorğusunu görmür, yeni iş və növbə onu oxuyur",()=>{
  const M=require("../.github/scripts/v2/menbe.cjs");
  const u="https://video.twimg.com/submitted.mp4";
  let branch={items:[item("1987123","Old",{u,gelib:"2026-12-12T01:00:00Z",edildi:1})]};
  const git=([op],input)=>{
    if(op==="ls-remote") return "abcdef";
    if(op==="show") return JSON.stringify(branch);
    if(op==="hash-object") branch=JSON.parse(input);
    return "ok";
  };
  const nv=SB.budaqNovbe(git,SB.BUDAQ,Date.parse(start));
  const it=item("11111111","Source",{u});
  assert.equal(SB.novbeYaz(nv,it,now),"yazıldı");
  const [old,x]=branch.items;
  assert.equal(old.u,u);
  assert.equal(old.edildi,1);
  assert.equal(x.u || x.url,undefined);
  assert.equal(x.v2u,u);
  assert.equal(M.sahibAday(x,now).url,u);
  assert.equal(nv.oxu().data.items[1].u,u);
  const tekrar=SB.budaqNovbe(git,SB.BUDAQ,NaN);
  assert.equal(SB.novbeTekrar(tekrar,it.id,now),"yazıldı");
  assert.equal(branch.items[1].v2u,u);
  assert.equal(branch.items[1].u,undefined);
  assert.equal(SB.elementTemiz({...it,v2u:"wrong"}).v2u,undefined);
});

test("repo siyahısı canlı növbə deyil, sahibin yeni əmri köhnə qeydi aktivləşdirir və dayandırılmışı saxlayır",async t=>{
  const b=setup(t);
  const dir=path.join(b.ctx.root,".github");
  fs.mkdirSync(dir);
  const x={id:"123456789",a:"Source",u:"https://video.twimg.com/old.mp4",t:"2026-12-10T13:00:00Z",oncelik:5};
  fs.writeFileSync(path.join(dir,"video-sahib.json"),JSON.stringify({items:[x,{...x,id:"123456790",dayan:1}]}));
  const [empty]=await b.send({text:"/novbe"});
  assert.match(empty.text,/Növbədə 0 video/);
  const [reply]=await b.send({text:"https://x.com/Source/status/123456789"});
  assert.match(reply.text,/Tapşırığı qəbul etdim/);
  const [added]=b.nv.oxu().data.items;
  assert.equal(added.gelib,date);
  assert.equal(added.u,x.u);
  assert.equal(added.oncelik,undefined);
  const [held]=await b.send({text:"https://x.com/Source/status/123456790"});
  assert.match(held.text,/dayandırılmış/);
  assert.equal(b.sent.length,1);
});

test("hesab jurnalı cavab verməyəndə V2 köhnə işi başlatmır, açıq kanalın konkret keçidini imzalayır",async t=>{
  const b=setup(t);
  const calls=[];
  b.ctx.fetch=async url=>{calls.push(url);throw Error("test");};
  b.ctx.oxu=async()=>assert.fail("köhnə işin jurnalı çağırılmamalıdır");
  const [r]=await b.send({text:"https://t.me/beklenmeyen_kanal/123"});
  assert.match(r.text,/Tapşırığı qəbul etdim/);
  const [file]=await b.send({video:privateFile});
  assert.match(file.text,/Tapşırığı qəbul etdim/);
  assert.equal(b.sent.length,2);
  assert.deepEqual(await SB.tesdiq(b.ctx),[]);
  assert.ok(calls.every(url=>url.includes("video-v2-hal.json")));
});

test("Telegram qəbzi də çatdırılmanı təsdiqləyir, digər hesabların cavabları ayrıca qalır",async t=>{
  const x=item("123456789","Source");
  const b=setup(t,{items:[x]},{posted:[{id:x.id,nov:"sahib",nets:["telegram"]}]});
  const [reply]=await b.send({text:"/novbe"});
  assert.match(reply.text,/Növbədə 0 video/);
  assert.match(reply.text,/Telegram \(@sekkizulduz_az\)/);
  assert.doesNotMatch(reply.text,/Facebook|YouTube|Instagram/);
  const [again]=await b.send({text:"https://x.com/Source/status/123456789"});
  assert.match(again.text,/Telegram/);
  assert.equal(b.sent.length,0);
});

test("köhnə paket boş olanda və ya sorğu alınmayanda ayrıca yadda saxlanır",async()=>{
  const M=require("../.github/scripts/v2/menbe.cjs");
  for(const empty of [true,false]) {
    let calls=0;
    const f=async()=>{
      calls++;
      if(!empty) throw Error("test");
      return Response.json({artifacts:[]});
    };
    const result=await Promise.all([M.sahibKohne(env,f),M.sahibKohne(env,f)]);
    assert.deepEqual(result,[[],[]]);
    assert.deepEqual(await M.sahibKohne(env,f),[]);
    assert.equal(calls,1);
  }
});

test("yeni sahib əmri ləng kanalları gözləmir, digər seçimlər növbəti dövrədə yenə işləyir",async t=>{
  const M=require("../.github/scripts/v2/menbe.cjs"),b=setup(t);
  const x=item("333323333","Source",{v2u:"https://video.twimg.com/owner.mp4"});
  const content=Buffer.from(JSON.stringify({items:[x]})).toString("base64");
  let aborted=0,slow=true;
  const f=async(url,{signal})=>{
    if(url.includes("contents/video-sahib.json")) return Response.json({content});
    if(!slow) return Response.json({results:[]});
    return new Promise(resolve=>signal.addEventListener("abort",()=>{aborted++; resolve(null);},{once:true}));
  };
  const run=()=>M.topla({root:b.ctx.root,env,fetch:f,now,budceMs:5000});
  const before=Date.now(),first=await run();
  assert.ok(Date.now()-before<3500);
  assert.equal(aborted,1);
  assert.equal(first.namized[0].url,x.v2u);
  slow=false;
  assert.equal((await run()).namized[0].id,x.id);
});

test("yalnız sahibin özünün şəxsi əmri imzalanır, X keçidinin imzası git yazısından sonra da yoxlanır",async t=>{
  const M=require("../.github/scripts/v2/menbe.cjs");
  const id="9123456789012345", u="https://video.twimg.com/demo.mp4";
  const b=setup(t,{items:[],arxiv:[item(id,"Source",{u})]});
  const text="https://x.com/Source/status/"+id;
  for (const from of [null,{id:123,is_bot:false},{id:env.SAHIB_TELEGRAM,is_bot:true}])
    assert.deepEqual(await b.send({from,text}),[]);
  assert.equal(b.sent.length,0);
  await b.send({text});
  let branch={items:[]};
  const git=([op],input)=>{
    if(op==="ls-remote") return "abcdef";
    if(op==="show") return JSON.stringify(branch);
    if(op==="hash-object") branch=JSON.parse(input);
    return "ok";
  };
  const nv=SB.budaqNovbe(git,SB.BUDAQ,Date.parse(start));
  const save=i=>SB.novbeYaz(nv,JSON.parse(b.sent[i].element),now,Date.parse(start));
  const run=async (it,config={})=>(await M.topla({root:b.ctx.root,now,env:{...env,...config,X_ISTI:"0"},
    fetch:async()=>Response.json({content:Buffer.from(JSON.stringify({items:[it]})).toString("base64")})})).namized;
  assert.equal(save(0),"yazıldı");
  const [first]=branch.items;
  assert.equal(first.v2u,u);
  assert.equal(first.u,undefined);
  assert.ok(SB.imzaliElement(first,env));
  assert.equal((await run(first))[0]._sahibImzali,true);
  assert.equal((await run({...first,title:"kənar məlumat",_avtoId:"x"}))[0].title,"");
  assert.equal((await run({...first,title:"kənar məlumat",_avtoId:"x"}))[0]._avtoId,undefined);
  assert.doesNotMatch(JSON.stringify(b.sent),new RegExp(env.SAHIB_TELEGRAM+"|"+env.TELEGRAM_BOT_TOKEN));
  for (const patch of [{id:"123123123"},{v2u:u+"?q=1"},{oncelik:now},{gelib:start},{imza:"0".repeat(64)},{imza:""}])
    assert.deepEqual(await run({...first,...patch,_sahibImzali:true}),[]);
  for (const config of [{SAHIB_TELEGRAM:"1234567"},{TELEGRAM_BOT_TOKEN:"different"}])
    assert.deepEqual(await run(first,config),[]);
  const {imza,...kohne}=first;
  assert.equal((await run({...kohne,_sahibImzali:true}))[0]._sahibImzali,undefined);
  assert.equal(M.sahibAday({...first,_sahibImzali:true},now)._sahibImzali,undefined);
  await b.send({text:"Təcili "+text});
  assert.equal(save(1),"yazıldı");
  assert.equal(branch.items.length,1);
  assert.notEqual(branch.items[0].imza,first.imza);
  assert.equal((await run(branch.items[0]))[0]._sahibImzali,true);
});

test("fayllar sərbəst mətn sayğacına düşmür, imzalı tapşırıq bərpa olunur",async t=>{
  const b=setup(t);
  b.ctx.say.mesaj=41;
  await b.send({video:privateFile});
  assert.equal(b.sent.length,1);
  const [x]=b.nv.oxu().data.items;
  assert.ok(SB.imzaliElement(x,env));
  assert.equal(SB.imzaliElement({...x,tgenc:x.tgenc+"1"},env),null);
});

test("yığcam jurnalın qəbzi eyni videonu yenidən göndərməyə qoymur",async t=>{
  const x=item("123456789","Source");
  const b=setup(t,{items:[x]},{evvel:[{id:x.id,nov:"sahib",nets:["facebook","instagram"]}],posted:[]});
  const [status]=await b.send({text:"/novbe"});
  assert.match(status.text,/Növbədə 0 video/);
  assert.match(status.text,/Facebook, Instagram/);
  const [r]=await b.send({text:"Təcili https://x.com/Source/status/"+x.id});
  assert.match(r.text,/Facebook, Instagram/);
  assert.equal(b.sent.length,0);
});

test("bir kanal postu iki nömrə ilə gələndə yalnız imzalı bot tapşırığı seçilir",async t=>{
  const M=require("../.github/scripts/v2/menbe.cjs");
  M.igSifirla();
  t.after(()=>M.igSifirla());
  const b=setup(t);
  fs.mkdirSync(path.join(b.ctx.root,".github"));
  fs.writeFileSync(path.join(b.ctx.root,".github/video-kanal.json"),JSON.stringify({
    telegram:[{kanal:"Sinaq",ad:"Sınaq"}],instagram:[{hesab:"sinaq"}]}));
  await b.send({text:"https://t.me/sinaq/17\nhttps://www.instagram.com/reel/AbCdE/"});
  assert.equal(b.sent.length,2);
  const data=b.nv.oxu().data;
  const fetch=async url=>{
    if(url.includes("contents/video-sahib.json")) return Response.json({content:Buffer.from(JSON.stringify(data)).toString("base64")});
    if(url.includes("t.me/s/")) return new Response('<html><div class="tgme_widget_message" data-post="Sinaq/17"><video src="https://cdn4.telesco.pe/file/demo"></video><time datetime="'+date+'"></time></div>');
    if(url.includes("graph.facebook.com")) return Response.json({business_discovery:{media:{data:[
      {id:"123456",media_type:"VIDEO",permalink:"https://www.instagram.com/sinaq/p/AbCdE/?ig=123",
      media_url:"https://cdninstagram.com/a.mp4",timestamp:date}]}}});
    return new Response("",{status:404});
  };
  const {namized,say}=await M.topla({root:b.ctx.root,now,env:{...env,X_ISTI:"0",IG_USER_ID:"123456",FB_PAGE_TOKEN:"stub"},fetch});
  assert.deepEqual(namized.map(x=>[x.id,x._avtoId]),[["tg-sinaq-17","tg-Sinaq/17"],["ig-AbCdE","ig-123456"]]);
  assert.ok(namized.every(x=>x.sahib && x._sahibImzali));
  assert.deepEqual([say.sahib,say.tg,say.ig],[2,0,0]);
  t.mock.method(Date,"now",()=>now);
  const S=require("../.github/scripts/v2/sahib.cjs"), VK=require("../.github/scripts/video-kanal.cjs");
  let sorqu=0;
  const opts={VK:{...VK,menbeler:()=>({instagram:[{hesab:"sinaq"}]}),
    igHesab:async()=>{sorqu++;return null;}},env:{FB_PAGE_TOKEN:"stub"}};
  const ig=namized[1];
  assert.equal((await S.kanal(ig,opts)).id,ig._avtoId);
  assert.equal(sorqu,0);
  for(const patch of [{_avtoId:"ig-1"},{hesab:"başqa"},{id:"ig-BaSqa",link:"https://www.instagram.com/reel/BaSqa/"}])
    assert.equal(await S.kanal({...ig,...patch},opts),null);
  assert.equal(sorqu,2);
});

test("eyni anda gələn üç imzalı video yazılmasa eyni dəqiqədə bərpa olunur",async t=>{
  const b=setup(t);
  const yaz=b.ctx.gonder;
  b.ctx.gonder=async()=>false;
  for (let i=0;i<3;i++) await b.send({video:{...privateFile,file_unique_id:"video-"+i}});
  assert.equal(b.ctx.gozle.length,3);
  b.ctx.gonder=yaz;
  b.ctx.now=()=>now+61000;
  assert.deepEqual(await SB.tesdiq(b.ctx),[]);
  const items=b.nv.oxu().data.items;
  assert.equal(new Set(items.map(x=>x.id)).size,3);
  assert.ok(items.every(x=>SB.imzaliElement(x,env)));
  b.ctx.now=()=>now+122000;
  assert.deepEqual(await SB.tesdiq(b.ctx),[]);
  assert.equal(b.ctx.gozle.length,0);
  assert.equal(b.sent.length,3);
  const [one]=items;
  assert.throws(()=>SB.novbeYaz(b.nv,{...one,imza:"zədə"},now),/imzası/);
  assert.equal(SB.novbeTemiz({items:[{...one,imza:"zədə"}]}).items[0].imza,"");
});

test("Tək linkin başlığı mənbədən ayrıdır və yalnız həmin imzalı tapşırıqdan açılır",async t=>{
  const id="2131353501213282766", title="Bu necə baş verdi?";
  const old=item(id,"thshaber",{src:"Original source",gelib:"2026-12-11T10:00:00Z",u:"https://video.twimg.com/"+id+".mp4"});
  const b=setup(t,{items:[],arxiv:[old]});
  const url="https://x.com/thshaber/status/"+id;
  await b.send({text:title+"\n"+url});
  const it=b.nv.oxu().data.items[0];
  assert.equal(it.src,old.src);
  assert.ok(!JSON.stringify(it).includes(title));
  assert.equal(SB.basliqAc(SB.imzaliElement(it,env),env),title);
  assert.equal(SB.imzaliElement({...it,basliqEnc:it.basliqEnc+"a"},env),null);
  assert.throws(()=>SB.basliqAc({...it,id:"1234567890"},env));
});

test("Telegram-da faylla yazılan başlıq qorunur, yönləndirilmiş mətn sahibin adı ilə getmir",async t=>{
  for(const forward of [false,true]) {
    const b=setup(t);
    await b.send({video:privateFile,caption:"Təcili: Mənim başlığım!\nƏlavə qeyd",...(forward?{forward_origin:{type:"channel"}}:{})});
    const it=b.nv.oxu().data.items[0];
    const f=async u=>u.includes("getFile")?Response.json({ok:true,result:{...privateFile,file_path:"videos/sample.mp4"}}):new Response(Buffer.from("12345678"));
    const r=await SB.telegramVideoAl(it,{env,fetch:f,file:b.file});
    assert.equal(r.caption,forward?"":"Mənim başlığım!");
  }
});

test("sahibin açıq video keçidi və öz başlığı imza ilə montaja çatır",async t=>{
  const b=setup(t), M=require("../.github/scripts/v2/menbe.cjs"), S=require("../.github/scripts/v2/sahib.cjs");
  const title="Suyun üstündə necə sürdü?";
  const link="https://youtu.be/BaW_jenozKc?si=abc";
  await b.send({text:title+"\n"+link});
  const [it]=b.nv.oxu().data.items;
  assert.equal(it.link,"https://www.youtube.com/watch?v=BaW_jenozKc");
  assert.equal(SB.aciqLink("https://youtube.com/shorts/BaW_jenozKc").id,it.id);
  assert.equal(SB.basliqAc(it,env),title);
  assert.ok(!JSON.stringify(it).includes(title));
  const run=async it=>(await M.topla({env:{...env,X_ISTI:"0"},root:b.ctx.root,now,tgSay:0,igSay:0,
    fetch:async()=>Response.json({content:Buffer.from(JSON.stringify({items:[it]})).toString("base64")})})).namized;
  assert.deepEqual(await run({...it,imza:"fake"}),[]);
  assert.deepEqual(await run({...it,link:"https://evil.example/test"}),[]);
  const [x]=await run(it);
  const dir=b.ctx.root;
  const opts={env,dir,icra:async(cmd,args,opt)=>{
    assert.equal(cmd,"python3");
    assert.equal(opt.env.TELEGRAM_BOT_TOKEN,undefined);
    assert.equal(args[2],it.link);
    fs.writeFileSync(path.join(opt.cwd,"clip.mp4"),"video");
    return {stdout:JSON.stringify({ok:true,title:"Yeni körpü istifadəyə verildi",source:"test",account:"news"})};
  }};
  const res=await S.hazirla(x,opts);
  assert.equal(res.ok,true,res.sebeb);
  assert.equal(res.x._tgBasliq,title);
  assert.equal(S.gotur(res.x,dir,b.file).ok,true);
  fs.writeFileSync(path.join(dir,"aciq.mp4"),"altered");
  assert.equal(S.gotur(res.x,dir,b.file).ok,false);
  assert.equal((await S.hazirla({...x,_sahibImzali:false},opts)).ok,false);
});

test("açıq keçid yalnız konkret videodur, şəxsi keçid və saxta domen keçmir",async t=>{
  for(const link of ["https://facebook.com/share/v/ABCD1234/?ref=123","https://fb.watch/ABCD123/",
      "https://www.facebook.com/reel/12345678","https://vm.tiktok.com/ABC1234/",
      "https://www.tiktok.com/@test/video/123456789","https://m.youtube.com/watch?v=BaW_jenozKc"]) {
    const b=setup(t);
    await b.send({text:link+"\nMənim başlığım"});
    const [it]=b.nv.oxu().data.items;
    assert.ok(it && SB.imzaliElement(it,env),link);
    assert.equal(SB.basliqAc(it,env),"Mənim başlığım");
  }
  for(const link of ["http://youtu.be/BaW_jenozKc","https://www.youtube.com.evil.org/watch?v=BaW_jenozKc",
    "https://user@youtu.be/BaW_jenozKc","https://facebook.com/","https://www.tiktok.com/@test","https://youtube.com/playlist?list=test"])
    assert.equal(SB.aciqLink(link),null);
});
