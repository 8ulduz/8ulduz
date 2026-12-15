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
    {...p,id:"berpa-kohne",berpaAsli:id,berpaNets:nets,hash:"b"},{...p,id:"berpa-basqa",berpaAsli:"9999"}])
    assert.ok(yoxla(r));
  assert.ok(yoxla(p,{sahibBitdi:[x.id]}));
  assert.ok(yoxla(p,{gozle:[{id,until:now+1000}]}));
  assert.equal(yoxla({...p,id:"berpa-kohne",berpaAsli:id,berpaNets:["youtube"],nets:["youtube"]}),"");
  assert.equal(s.posted.length,1); assert.equal(s.hash.length,1);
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
