"use strict";
const test = require("node:test"), assert = require("node:assert/strict");
const fs = require("node:fs"), os = require("node:os"), path = require("node:path"), crypto = require("node:crypto");
const script = name=>require("../.github/scripts/"+name+".cjs");
const M=script("v2/menbe"), S=script("v2/sahib"), Q=script("v2/qayda");
const Y=script("sahib-yeniden"), SB=script("sahib-bot");
const now=Date.now(), gelib=new Date(now-10000).toISOString(), hash="a".repeat(64);
const id="123456789", link="https://x.com/Numune/status/"+id, url="https://video.twimg.com/abc.mp4?tag=1";
const nets=["facebook","instagram"], title="Avtomobilin yeni modeli sərgidə nümayiş olunub";
function hazir(t) {
  const root=fs.mkdtempSync(path.join(os.tmpdir(),"v2-berpa-"));
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
  fs.mkdirSync(path.join(root,".github"));
  const env={SAHIB_TELEGRAM:"100002",TELEGRAM_BOT_TOKEN:"test",X_ISTI:"0",GH_TOKEN:"test",
    VIDEO_TEHLUKESIZLIK:path.join(root,".github/video-tehlukesizlik.json")};
  const yaz=(file,obj)=>fs.writeFileSync(file,JSON.stringify(obj));
  const repo=items=>yaz(path.join(root,".github/video-sahib.json"),{items});
  const config=x=>yaz(env.VIDEO_TEHLUKESIZLIK,{sahib:[x]});
  const al=async (items=[],vaxt=now)=>(await M.topla({env,root,now:vaxt,tgSay:0,igSay:0,
    fetch:async()=>Response.json({content:Buffer.from(JSON.stringify({items})).toString("base64")})})).namized;
  const imza=(o,msg=23)=>{
    const row={...o,gelib}, key=crypto.hkdfSync("sha256",env.TELEGRAM_BOT_TOKEN,"8ulduz-sahib-novbe-v1",SB.sahibChat(env),32);
    row.berpa=Y.hazirla(row,msg,nets,env);
    row.imza=crypto.createHmac("sha256",key).update(JSON.stringify(SB.elementTemiz(row))).digest("hex");
    return row;
  };
  return {root,env,repo,config,al,imza};
}
test("sahibin imzalı linki və Telegram faylı yalnız mənbəni açanda ilkin ID-dən istifadə edir",async t=>{
  const {al,imza,env,root}=hazir(t);
  const row=imza({id,u:url,link});
  const [a]=await al([row]);
  assert.equal(a.id,Y.acar(row,env)); assert.equal(a._ilkinId,id);
  assert.ok(Q.berpa(a,env)); assert.equal(a.url,url); assert.equal(Q.menbe(a).id,id);
  assert.deepEqual(await al([row],Date.parse(gelib)+86400e3),[]);
  assert.ok(Q.tekrar(a,{posted:[]},Date.parse(gelib)+86400e3,{env}));
  const tg=imza({id:"tgfile-"+"1".repeat(32),tur:"tgfile",tgenc:"X".repeat(55)},24);
  const [b]=await al([tg]);
  const r=await S.hazirla(b,{env,dir:root,al:async x=>{
    assert.equal(x.id,tg.id); return {ok:true,hash,caption:title};
  }});
  assert.equal(r.x.id,b.id); assert.equal(r.x.tgenc,undefined);
  assert.ok(S.fayldir({...r.x,hash}));
  const kanal=imza({id:"tg-kanal-15",tur:"kanal",link:"https://t.me/kanal/15"},25);
  const [c]=await al([kanal]);
  const p=await S.hazirla(c,{env,VK:{
    elIle:()=>({platforma:"telegram",kanal:"kanal",post:"15"}),menbeler:()=>({telegram:[{kanal:"kanal"}]}),
    oxu:async()=>"html",bizimdir:()=>true,tgKanal:()=>({postlar:[{post:"kanal/15",video:url,text:title}]})
  }});
  assert.equal(p.ok,true); assert.equal(p.x.id,c.id); assert.equal(p.x.url,url);
});
test("imzasız, köçürülmüş və dəyişdirilmiş mənbə və ya hesab siyahısı icazə almır",async t=>{
  const {al,imza,repo,env}=hazir(t);
  const row=imza({id,u:url,link});
  const {imza:s,...unsigned}=row;
  for (const v of [unsigned,{...row,u:url+"2"},{...row,berpa:{...row.berpa,nets:["facebook"]}}])
    assert.deepEqual(await al([v]),[]);
  repo([{...row,t:gelib}]);
  assert.deepEqual(await al(),[]);
  const [old]=await al([{id,u:url,link,gelib,_berpa:row.berpa,_sahibImzali:true}]);
  assert.equal(old._berpa,undefined);
  const [x]=await al([row]);
  assert.equal(Q.berpa({...x,_ilkinId:"9191919"},env),false);
  assert.equal(Q.berpa({...x,_berpa:{...x._berpa,nets:["youtube"]}},env),false);
});
test("köhnə uğurlu dərc yenilənir, eyni əmrin, aktiv və naməlum cəhdin üstündən keçilmir",async t=>{
  const {al,imza,env}=hazir(t);
  const [a]=await al([imza({id,u:url,link})]);
  const x={...a,hash,title}, p={id,title,t:Math.floor(now/1000)-90,nets:["facebook"],hash};
  const s={posted:[p],hash:[hash]};
  const yoxla=(r,o={})=>Q.tekrar(x,{...s,posted:[p,r],...o},now,{env});
  assert.equal(Q.tekrar(x,s,now,{env}),"");
  assert.ok(Q.tekrar({...x,_sahibImzali:false},s,now,{env}));
  assert.equal(Q.tekrar({...x,id,_berpa:undefined},s,now,{env}),"eyni media hash");
  for(const r of [{id:x.id},{...p,proses:true},{...p,nets:[]},{...p,cehdVaxt:{instagram:now}},
    {...p,id:"berpa-kohne",berpaAsli:id,berpaNets:nets,hash:"b"}])
    assert.ok(yoxla(r));
  // Qəbul vaxtı bilinməyən hesab kənarda qalır, digərləri yeni montajı alır.
  assert.equal(yoxla({...p,id:"berpa-basqa",berpaAsli:"9999"}),"");
  assert.deepEqual(x._catib,["facebook"]);
  assert.ok(!require("../.github/scripts/v2/ritm.cjs").hedefler(env,x).includes("facebook"));
  assert.ok(yoxla(p,{sahibBitdi:[x.id]}));
  assert.ok(yoxla(p,{gozle:[{id,until:now+1000}]}));
  assert.equal(yoxla({...p,id:"berpa-kohne",berpaAsli:id,berpaNets:["youtube"],nets:["youtube"]}),"");
  assert.equal(s.posted.length,1); assert.equal(s.hash.length,1);
});
test("təkrar video da silinibsə, ondan sonra yazılan əmr keçir, əvvəl yazılan keçmir",async t=>{
  const {al,imza,env}=hazir(t);
  const [a]=await al([imza({id,u:url,link})]), x={...a,hash,title}, emr=Date.parse(a.gelib);
  const ilk={id,title,t:Math.floor(now/1000)-90000,nets,hash,proses:false};
  // Jurnaldakı real qeyd: əmr dörd hesaba idi, TikTok bağlı olduğu üçün cəhd edilməyib.
  const p={...ilk,id:"berpa-kohne",berpaAsli:id,berpaNets:[...nets,"tiktok"],hedefler:nets,bitdi:emr-1000,vaxt:Object.fromEntries(nets.map(n=>[n,emr-2000]))};
  const yoxla=q=>Q.tekrar(x,{posted:[ilk,q],hash:[hash]},now,{env});
  assert.equal(yoxla(p),"");
  const verilib="eyni video həmin hesaba yenidən verilib";
  // Bir hesabın gecikmiş qəbulu qalan hesabların əmrini bağlamır, ona isə ikinci dəfə getmir.
  assert.equal(yoxla({...p,vaxt:{...p.vaxt,[nets[0]]:emr+1}}),"");
  assert.deepEqual(x._catib,[nets[0]]);
  assert.equal(yoxla({...p,vaxt:Object.fromEntries(nets.map(n=>[n,emr+1]))}),verilib);
  // Əsas video da əmrdən sonra çata bilər: növbəsi açılan hesaba iki paylaşım getmir.
  assert.equal(Q.tekrar(x,{posted:[{...ilk,vaxt:{...p.vaxt,[nets[0]]:emr+1}}],hash:[hash]},now,{env}),"");
  assert.deepEqual(x._catib,[nets[0]]);
  // Dərcə çatmadan dayanan cəhd cavabsız sayılmır.
  const yarim={...p,nets:nets.slice(1),cehdVaxt:{[nets[0]]:emr-500}};
  assert.match(yoxla(yarim),/təsdiqlənməyib/);
  assert.equal(yoxla({...yarim,derceCatmadi:{[nets[0]]:emr-500}}),"");
  assert.equal(yoxla({...p,vaxt:undefined,bitdi:undefined}),verilib);
  assert.match(yoxla({...p,nets:nets.slice(1),proses:true}),/təsdiqlənməyib/);
});
test("açıq qalan cəhd yalnız öz hesabını saxlayır, YouTube başqa hesablara əmri dayandırmır (X 2129477512694473003)",async t=>{
  const {al,imza,env}=hazir(t);
  const [a]=await al([imza({id,u:url,link})]);
  const x={...a,hash,title}, sec=Math.floor(now/1000);
  // Jurnaldakı real qeyd: dörd hesab qəbul edib, YouTube cavab verməyib.
  const p={id,title,hash,t:sec-66000,nov:"sahib",pay:"sahib",proses:false,nets:["telegram",...nets,"tiktok"],
    hedefler:[...nets,"telegram"],cehdVaxt:{youtube:now-63000e3},sahibCehd:7};
  const yoxla=(r,gozle)=>Q.tekrar(x,{posted:[r],hash:[hash],gozle},now,{env});
  const paket=o=>[{id,until:now+1000,...o}];
  assert.equal(yoxla(p),"");
  assert.equal(yoxla({...p,proses:true,hedefler:["youtube"]}),"");
  assert.equal(yoxla(p,paket({sahib:true,tekrar:["youtube"]})),"");
  assert.equal(yoxla(p,paket({yalnizTikTok:true,avto:true})),"");
  const saxla=(r,g)=>assert.match(yoxla(r,g),g ? /növbədədir: instagram$/ : /təsdiqlənməyib: instagram$/);
  const yarim={...p,nets:["telegram","facebook"]};
  saxla({...yarim,cehdVaxt:{instagram:now}});
  saxla({...yarim,proses:true});
  saxla({...yarim,proses:true,hedefler:undefined});
  saxla(yarim,paket({sahib:true,tekrar:["instagram"]}));
  saxla(yarim,paket({}));
  assert.ok(yoxla({...p,nets:[]}));
  assert.equal(yoxla(yarim,paket({until:now-1})),"");
});
test("saxlanan «yenidən paylaş» əmrinin səbəbi sahibə bir dəfə yazılır, bitmiş əmr üçün mesaj getmir",async t=>{
  const {al,imza,env,root}=hazir(t), H=script("v2/hal"), B=script("v2/boru"), state=H.bos(), mesaj=[], log=[];
  const [a]=await al([imza({id,u:url,link})]);
  Object.assign(env,{VIDEO_V2_CANLI:"1",VIDEO_SAHIB_BASLA:new Date(now-86400e3).toISOString(),TIKTOK:"0"});
  state.posted=[{id,title,hash,t:Math.floor(now/1000)-7200,pay:"sahib",nov:"sahib",nets:["facebook"],proses:false,cehdVaxt:{instagram:now-7000e3}}];
  const run=vaxt=>B.boru({env,state,dir:root,root,now:vaxt,log:s=>log.push(s),siyaset:()=>"",
    topla:async()=>({namized:[{...a,title,_tgBasliq:"Ən gözəl qol hansıdır?"}],rss:[]}),fetch:async()=>{throw Error("offlayn");},
    endir:async()=>assert.fail("saxlanan əmr montaja getməz"),bildir:async(e,m)=>{mesaj.push(m);return true;}});
  await run(now);
  assert.deepEqual(mesaj,[]);
  await run(now+200000); await run(now+260000);
  // Səbəb dəyişsə də həmin əmr üçün ikinci mesaj getmir.
  state.posted.push({...state.posted[0],id:"berpa-kohne",berpaAsli:id,berpaNets:nets,nets,cehdVaxt:undefined});
  delete state.posted[0].cehdVaxt;
  await run(now+320000);
  assert.ok(log.some(s=>/skip: berpa-.*həmin hesaba yenidən verilib/.test(s)));
  assert.equal(mesaj.length,1);
  assert.match(mesaj[0],/^⚠️ «Ən gözəl qol hansıdır\?» yenidən paylaşılmayıb\.\nInstagram əvvəlki göndərişə cavab verməyib/);
  assert.ok(mesaj[0].endsWith(link));
  assert.ok(log.some(s=>/skip: berpa-.*təsdiqlənməyib: instagram/.test(s)));
  const x={...a,title};
  assert.equal(Q.berpaMesaji(x,"eyni video",{posted:[{id:x.id}]},now+200000),"");
  assert.equal(Q.berpaMesaji(x,"eyni video",{sahibBitdi:[x.id]},now+200000),"");
  assert.equal(Q.berpaMesaji({...x,_berpa:undefined},"eyni video",{},now+200000),"");
  assert.match(Q.berpaMesaji(x,"eyni video həmin hesaba yenidən verilib",{},now+200000),/\nSəbəb: eyni video həmin hesaba yenidən verilib\.\n/);
});
test("ilk göndərişin YouTube və TikTok növbəsi hazır əmri atdırmır, bağlı hesabın əmri montaja getmir",async t=>{
  const {al,imza,env,root}=hazir(t), H=script("v2/hal"), B=script("v2/boru"), T=script("v2/tesdiq"), MO=script("v2/montaj");
  const [a]=await al([imza({id,u:url,link})]);
  const x={...a,title,hash};
  Object.assign(env,{VIDEO_V2_CANLI:"1",VIDEO_SAHIB_BASLA:new Date(now-86400e3).toISOString(),VIDEO_META_REDAKSIYA:"1"});
  const paket=o=>({id,hash,until:now+3600e3,...o});
  // Eyni fayl növbədədir, amma əmrin hesablarına aid deyil.
  for (const g of [paket({sahib:true,yalnizTikTok:true,tekrar:["youtube","tiktok"]}),paket({yalnizTikTok:true,avto:true})])
    assert.equal(T.gozleyen({gozle:[g]},now,x),null);
  // Əmrin hesabı, öz paketi və cavabsız önbaxış əvvəlki kimi saxlayır.
  for (const g of [paket({sahib:true,yalnizTikTok:true,tekrar:["youtube","instagram"]}),paket({}),paket({id:x.id,sahib:true,tekrar:["youtube"]})])
    assert.equal(T.gozleyen({gozle:[g]},now,x),g);
  // Adi şəxsi tapşırıq üçün qayda dəyişmir.
  const adi=paket({sahib:true,yalnizTikTok:true,tekrar:["youtube"]});
  assert.equal(T.gozleyen({gozle:[adi]},now,{...x,id,_berpa:undefined}),adi);

  const kohne={id,title,hash,t:Math.floor(now/1000)-7200,pay:"sahib",nov:"sahib",nets:["telegram",...nets],proses:false};
  const qur=()=>({...H.bos(),posted:[structuredClone(kohne)],hash:[hash],gozle:[adi]});
  const post=[], mesaj=[], log=[];
  const run=(state,vaxt=now)=>B.boru({env,state,dir:root,root,now:vaxt,log:s=>log.push(s),siyaset:()=>"",
    topla:async()=>({namized:[{...a,title}],rss:[]}),fetch:async()=>{throw Error("offlayn");},
    endir:async()=>({ok:true}),probe:()=>({duration:40,audio:false}),hash:()=>hash,kadrlar:()=>["k1","k2","k3"],hereket:()=>false,
    sorgu:async p=>p.startsWith("Sən") ? {red:"",sebeb:"",basliq:title,tesvir:"Avtomobil",kino:false,ortuk:[]} : {uygun:true,tesvir:"Avtomobil"},
    render:({out})=>{fs.writeFileSync(out,"montaj");return {ok:true};},sonYoxla:async()=>"",
    paylas:async(_,s,d)=>{post.push(...d.yalniz);const r=d.yalniz.map(net=>({net,id:"1"}));
      Object.defineProperties(r,{tekrar:{value:[]},qeyriMueyyen:{value:[]}});return r;},
    bildir:async(e,m)=>{mesaj.push(m);return true;}});
  const state=qur();
  await run(state); await run(state,now+60000);
  assert.deepEqual(post,nets,"video bir dəfə, yalnız seçilmiş hesablara gedir");
  assert.ok(!log.some(s=>/artıq növbədədir/.test(s)));

  // Hesabların hamısı bağlıdır: montaj başlamır, səbəb bir dəfə yazılır.
  post.length=mesaj.length=log.length=0;
  const bagli={...qur(),fasileSon:{facebook:now+3600e3,instagram:now+3600e3}};
  await run(bagli); await run(bagli,now+200000); await run(bagli,now+260000);
  assert.deepEqual(post,[]);
  assert.ok(!log.some(s=>/render/.test(s)));
  assert.equal(mesaj.length,1);
  assert.match(mesaj[0],/\nFacebook, Instagram hazırda fasilədədir və ya həddi dolub\. Açılan kimi göndərəcəyəm\.\n/);

  // Montaj prosesi paketin hesablarını da alır, əsas proseslə eyni qərarı verir.
  const {EventEmitter}=require("node:events"); let gonderilen;
  const child=Object.assign(new EventEmitter(),{pid:0,kill(){},send(m){gonderilen=m;}});
  MO.hazirla([x],{state:qur(),dir:root,env,now,log:()=>{},f:async()=>{throw Error("offlayn");},baslat:()=>child});
  assert.deepEqual(gonderilen.state.gozle[0].tekrar,["youtube"]);
  assert.equal(T.gozleyen(gonderilen.state,now,x),null);
  child.emit("exit",0);
});
test("paylaşılmadan vaxtı bitən əmr sahibə bir dəfə yazılır, paylaşılan və geri götürülən əmrə mesaj getmir",async t=>{
  const {al,imza,env,root}=hazir(t), H=script("v2/hal"), B=script("v2/boru"), mesaj=[];
  const [a]=await al([imza({id,u:url,link})]), son=Date.parse(gelib)+86400e3;
  Object.assign(env,{VIDEO_V2_CANLI:"1",VIDEO_SAHIB_BASLA:new Date(now-86400e3).toISOString()});
  const run=(state,vaxt,list)=>B.boru({env,state,dir:root,root,now:vaxt,log:()=>{},siyaset:()=>"",
    topla:async()=>({namized:list,rss:[]}),fetch:async()=>{throw Error("offlayn");},
    endir:async()=>assert.fail("saxlanan əmr montaja getməz"),bildir:async(e,m)=>{mesaj.push(m);return true;}});
  const qur=()=>({...H.bos(),sahibBildiris:{[a.id]:gelib+"|"+a.id+"|berpa"},
    posted:[{id,title,hash,t:Math.floor(son/1000)-7200,pay:"sahib",nov:"sahib",nets:["facebook"],proses:false,cehdVaxt:{instagram:now}}]});
  const x={...a,title};
  let s=qur();
  await run(s,son-60000,[x]); assert.deepEqual(mesaj,[]);
  await run(s,son+60000,[]); await run(s,son+120000,[]);
  assert.equal(mesaj.length,1);
  assert.match(mesaj[0],/24 saatlıq vaxtı bitdi\.\nHələ lazımdırsa, linki yenidən göndərin/);
  // Vaxtından xeyli əvvəl növbədən çıxarılıb.
  s=qur(); await run(s,son-7200e3,[x]); await run(s,son+60000,[]);
  // Artıq göndərilib.
  s=qur(); await run(s,son-60000,[x]); s.posted.push({id:a.id,nets:["facebook"],t:Math.floor(son/1000)}); await run(s,son+60000,[]);
  // Qəti rəddin səbəbi əvvəl yazılıb.
  s=qur(); await run(s,son-60000,[x]); s.baxildi={[a.id]:son+14*86400e3}; await run(s,son+60000,[]);
  s=qur(); await run(s,son-60000,[x]); s.emn={[a.id]:{red:"usaq"}}; s.sahibBildiris={[a.id]:gelib+"|"+a.id+"|usaq"}; await run(s,son+60000,[]);
  assert.equal(mesaj.length,1);
  // Səbəbi sahibə yazılmayan rədd səssiz qalmır.
  s=qur(); await run(s,son-60000,[x]); s.emn={[a.id]:{red:""}}; await run(s,son+60000,[]);
  assert.equal(mesaj.length,2);
});
test("montaj gedərkən yenidən göndərilən link əvvəlki əmrin qəti rəddi ilə bağlanmır",async t=>{
  const {env,root}=hazir(t), H=script("v2/hal"), MO=script("v2/montaj"), {EventEmitter}=require("node:events");
  Object.assign(env,{VIDEO_V2_CANLI:"1"});
  const x={id,url,link,gelib,sahib:true,sahibBot:1,nov:"sahib",title,text:title};
  for (const [yeni,qalir] of [[gelib,true],[new Date(now).toISOString(),false]]) {
    MO.isler.clear(); const state=H.bos(); state.sahibEmr={[id]:gelib}; let child;
    const opt={state,dir:root,env,now,log:()=>{},f:async()=>{throw Error("offlayn");},
      baslat:()=>child=Object.assign(new EventEmitter(),{pid:0,kill(){},send(){}})};
    MO.hazirla([x],opt);
    state.sahibEmr[id]=yeni;
    child.emit("message",{qati:true,kod:"oz_basliq",sebeb:"Başlıq bütöv yerləşmir."});
    MO.hazirla([],{...opt,now:now+60000});
    assert.equal(state.baxildi?.[id]>now+14*86400e3,qalir);
  }
});
test("operatorun iki fayldakı eyni əmri 24 saat ərzində yalnız göstərilən SHA-256 üçün işləyir",async t=>{
  const {env,repo,config,al}=hazir(t);
  const a={id,link,v2u:url,gelib,berpa:true,a:"Numune",c:title};
  const b={id,link,sha256:hash,basliq:title,berpa:{vaxt:gelib,url,nets:Y.hesablar}};
  config(b); repo([a]);
  const [x]=await al();
  assert.ok(Q.berpa(x,env,true)); assert.ok(!Q.berpa(x,env));
  assert.deepEqual(x._berpa.nets,Y.hesablar);
  assert.equal(S.faylEmri({...x,hash},env).basliq,title);
  assert.ok(!S.birbasa({...x,hash:"b".repeat(64)},env));
  assert.ok(!S.birbasa({...x,id,_berpa:undefined,hash},env));
  assert.equal(Q.tekrar({...x,hash},{posted:[{id,hash,nets:["facebook"]}],hash:[hash]},now,{env}),"");
  assert.deepEqual(await al([],Date.parse(gelib)+86400e3),[]);
  for (const v of [{v2u:url+"2"},{link:link+"1"},{id:id+"9"},{gelib:new Date(now).toISOString()},{t:gelib}]) {
    repo([{...a,...v}]); assert.deepEqual(await al(),[]);
  }
  repo([]); assert.deepEqual(await al([a]),[]);
  config({...b,berpa:{...b.berpa,nets:["youtube"]}});
  assert.ok(!Q.berpa({...x,hash},env));
});
test("iki paralel əmr yalnız bir rezerv açır, yeni əmrlə də həmin hesaba ikinci dəfə getmir",async t=>{
  const {al,imza,env}=hazir(t), H=script("v2/hal"), state=H.bos();
  const [a,b]=await al([imza({id,u:url,link}),imza({id,u:url,link},26)]);
  H.qeydPost(state,{id,hash,title,sahib:true},now-7200000,nets);
  const adaylar=[a,b].map(x=>({...x,hash,title}));
  const f=async()=>assert.fail("şəbəkə sorğusu");
  const cavab=await Promise.all(adaylar.map(x=>H.rezerv(state,x,{env,now,fetch:f})));
  assert.deepEqual(cavab.map(r=>r.ok),[true,false]);
  assert.deepEqual(cavab[0].yalniz,nets);
  await H.bitir(state,adaylar[0],now,nets,env,f);
  assert.equal((await H.rezerv(state,adaylar[1],{env,now:now+60000,fetch:f})).ok,false);
  assert.equal(state.posted.length,2);
  assert.equal(state.posted[1].berpaAsli,id);
});
test("əmrin qəbzi yalnız uyğun imzalı növbə sətrini bağlayır",async t=>{
  const {imza,env}=hazir(t), row=imza({id,u:url,link}), data={items:[row]};
  const f=async (_,o)=>{
    if (!o.method) return Response.json({sha:"abc",content:Buffer.from(JSON.stringify(data)).toString("base64")});
    Object.assign(data,JSON.parse(Buffer.from(JSON.parse(o.body).content,"base64")));
    return Response.json({});
  };
  assert.ok(await M.novbeBitir(env,f,[id]));
  assert.ok(!data.items[0].edildi);
  assert.ok(await M.novbeBitir(env,f,[Y.acar(row,env)]));
  assert.equal(data.items[0].edildi,1);
});
test("yeni əmr əvvəlki təkrarın növbədə gözləyən hesablarını dayandırır, başlanmış göndərişə toxunmur",async t=>{
  const N=require("../.github/scripts/v2/novbe.cjs"), {al,imza,env,root}=hazir(t);
  const [a]=await al([imza({id,u:url,link})]), x={...a,hash,title}, emr=Date.parse(a.gelib), hesab=x._berpa.nets[0], iz="b".repeat(64);
  const p={id:"berpa-kohne",berpaAsli:id,berpaNets:[...x._berpa.nets],t:Math.floor(emr/1000)-4000,nets:[],hash};
  const kec=(ek={},gek={})=>{
    const q={...p,...ek}, g={id:p.id,iz,sahib:true,yalnizTikTok:true,rezT:q.t,t:q.t*1000,until:emr+3600e3,cehd:0,hedefler:nets,tekrar:[hesab],...gek};
    g.icaze=N.sahibImza(g,env);
    const state={posted:[q],gozle:[g]}, fayl=path.join(root,iz+".enc");
    fs.writeFileSync(fayl,"x");
    N.berpaUstun(state,x,{...env,GITHUB_ACTIONS:""},root,now);
    return [state.gozle.length,state.gozle[0]?.tekrar,fs.existsSync(fayl),state.gozle[0] && state.gozle[0].icaze===N.sahibImza(g,env)];
  };
  assert.deepEqual(kec(),[0,undefined,false,undefined]);
  assert.deepEqual(kec({cehdVaxt:{[hesab]:emr-1}}),[1,[hesab],true,true],"cavabı gözlənilən hesab qalır");
  assert.equal(kec({cehdVaxt:{[hesab]:emr-1},derceCatmadi:{[hesab]:emr-1}})[0],0,"dərcə çatmayan cəhd köhnə montajı saxlamır");
  assert.deepEqual(kec({},{tekrar:[hesab,"tiktok"]}),[1,["tiktok"],true,true]);
  assert.equal(kec({berpaAsli:"99999"})[0],1,"başqa video");
  assert.equal(kec({t:Math.floor(emr/1000)+60})[0],1,"əmrdən sonra ayrılan");
  assert.equal(kec({},{sahib:false})[0],1);
});
