"use strict";
const test=require("node:test"),a=require("node:assert/strict");
const fs=require("node:fs"),os=require("node:os"),path=require("node:path");
const v=n=>require("../.github/scripts/v2/"+n+".cjs");
const D=v("duyme"),T=v("tesdiq"),H=v("hal"),N=v("novbe"),YB=v("yeni-basliq"),{boru}=v("boru");
const SB=require("../.github/scripts/sahib-bot.cjs");
const env={TELEGRAM_BOT_TOKEN:"33:test",SAHIB_TELEGRAM:"55555",GH_TOKEN:"test",VIDEO_V2_CANLI:"1"};
const now=Date.parse("2026-12-15T12:00:00+04:00"), yeni="Corc Aleksin toyunda çıxış edib";
const x={id:"2136158715157926391",title:"İndi isə Corcun nitqi haqqında eşitməliyik",text:"George speech",nov:"x",m:"xeber",_az:false,
  url:"https://video.twimg.com/a.mp4",link:"https://x.com/a/status/2136158715157926391",source:"Formula 1",publishedAt:new Date(now-9*3600e3).toISOString()};
const chat={type:"private",id:55555}, bot={is_bot:true,id:33}, sahib={is_bot:false,id:55555};
const video=(o={})=>({chat,from:bot,message_id:44,date:now/1000-60,video:{file_id:"f"},caption:T.metn(x,now,true),...o});
function hazir(t) {
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),"v2-basliq-")),file=path.join(dir,"ilk.mp4");
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  fs.writeFileSync(file,"köhnə");
  const state=H.bos(),bildiris=[],qerar=[];
  N.paket(state,env,dir,file,x,44,now-60000);
  const yolla=async (metn,t=now,hedef={token:T.tokenOf(x.id),mesaj:44})=>
    D.basliqGonder(hedef,metn,env,async(_,o)=>{qerar.push(JSON.parse(JSON.parse(o.body).inputs.qerar));return {ok:true};},t);
  const qebul=(n=now)=>YB.qebul(state,qerar,{env,now:n,bildir:async(_,s)=>bildiris.push(s)});
  return {dir,state,bildiris,qerar,yolla,qebul};
}
test("düymə cavab pəncərəsi açır, cavab yalnız sahibin öz önbaxışına bağlanır",()=>{
  const kb=T.klaviatura(x.id).inline_keyboard.flat();
  a.deepEqual(kb.map(b=>b.text),["Təsdiq","Rədd","✏️ Başlığı dəyiş"]);
  const cb={data:kb[2].callback_data,from:sahib,message:video()}, sor=D.basliqSor(cb,env), hedef={token:T.tokenOf(x.id),mesaj:44};
  a.equal(sor.reply_markup.force_reply,true);
  a.equal(D.duymə(cb.data),null);
  for (const o of [{from:{is_bot:false,id:7}},{message:video({from:{is_bot:true,id:9}})},{message:video({forward_date:1})},{data:"v2b:"+"0".repeat(12)}])
    a.equal(D.basliqSor({...cb,...o},env),null);
  const msg={chat,from:sahib,message_id:60,text:yeni};
  a.deepEqual(D.basliqHedefi({...msg,reply_to_message:video()},env),hedef);
  a.deepEqual(D.basliqHedefi({...msg,reply_to_message:{chat,from:bot,message_id:59,text:sor.text}},env),hedef);
  for (const o of [{},{reply_to_message:video({from:sahib})},{reply_to_message:video({forward_date:1})},{reply_to_message:video(),forward_date:1},
    {reply_to_message:video(),from:{is_bot:false,id:7}},{reply_to_message:{chat,from:bot,message_id:59,text:"Başqa\n8U2#"+T.tokenOf(x.id)+".44"}}])
    a.equal(D.basliqHedefi({...msg,...o},env),null);
});
test("bot cavabı imzalı və şifrəli əmrə çevirir, linkli mesaj adi yolla gedir",async t=>{
  const root=fs.mkdtempSync(path.join(os.tmpdir(),"v2-basliq-bot-"));
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
  const gonderilen=[], ctx=SB.kontekst({env,root,state:{},app:{},now:()=>now,novbe:{oxu:()=>({data:{items:[]}}),yaz:()=>true},
    fetch:async(url,o)=>{gonderilen.push([url,o]);return {ok:true};}});
  const yaz=async(id,text)=>(await SB.isle({message:{chat,from:sahib,message_id:id,text,reply_to_message:video()}},ctx))[0].text;
  a.match(await yaz(61,"Başlıq: "+yeni),/yenidən təsdiqinizə/);
  a.match(gonderilen[0][0],/video-v2-qerar\.yml/);
  a.ok(!gonderilen[0][1].body.includes("Corc"));
  const q=JSON.parse(JSON.parse(gonderilen[0][1].body).inputs.qerar);
  a.equal(D.basliqAc(q,env),yeni); a.equal(D.ac(q,env),null);
  for (const o of [{mesaj:45},{t:q.t+1},{qerar:"tesdiq"},{imza:"0".repeat(64)}]) a.equal(D.basliqAc({...q,...o},env),"");
  a.match(await yaz(62,"yox"),/bütöv cümlə/);
  a.equal(gonderilen.length,1);
});
test("yeni başlıqlı video dərc olunmur, yenidən təsdiqə gedir və yeni təsdiqi qəbul edir",async t=>{
  const {dir,state,bildiris,qerar,yolla,qebul}=hazir(t);
  a.ok(await yolla(yeni)); qebul();
  a.deepEqual(bildiris,[]);
  a.ok(!JSON.stringify(state.basliqEmr).includes("Corc"));
  const render=[],bax=[],qeyd=[];
  const isle=()=>boru({env,now,state,dir,root:dir,log:s=>qeyd.push(s),fetch:async()=>assertYox(),topla:async()=>({namized:[{...x}],rss:[],say:{}}),
    eman:{blokSebebi:()=>"",istisnaVar:()=>false},tekrar:{silinibOxu:()=>[],silinibTekrar:()=>""},siyaset:()=>"",
    endir:async(_,f)=>{fs.writeFileSync(f,"mənbə");return {ok:true};},probe:()=>({duration:20,audio:false}),hash:()=>"a".repeat(64),
    kadrlar:()=>["1","2","3"],hereket:()=>false,sorgu:async()=>({red:"",sebeb:"",basliq:"Mərasimdə çıxış edib",ortuk:[],yazilar:[]}),qerarAl:async()=>[],
    render:o=>{render.push(o.title);fs.writeFileSync(o.out,"yeni");return {ok:true};},sonYoxla:async()=>"",
    tesdiq:async(_,f,y)=>{bax.push({y,f:fs.readFileSync(f,"utf8")});return 70;},
    paylas:async()=>a.fail("təsdiqsiz dərc"),rezerv:async()=>a.fail("təsdiqsiz rezerv"),bildir:async(_,s)=>bildiris.push(s)});
  const assertYox=()=>{throw Error("şəbəkə yoxdur");};
  await isle();
  a.deepEqual(render,[yeni],qeyd.join("\n"));
  a.equal(bax.length,1); a.equal(bax[0].f,"yeni"); a.equal(bax[0].y.title,yeni);
  a.ok(!bax[0].y.sahib && !bax[0].y._sahibImzali && !bax[0].y._yeniBasliq);
  a.deepEqual(state.gozle.map(g=>g.mesaj),[70]);
  a.equal(state.posted.length,0);
  await isle();
  a.equal(render.length,1);
  // Yeni mesajdakı Təsdiq yeni başlıqlı faylı göndərir.
  const cb={data:"v2t:"+T.tokenOf(x.id),from:{id:55555},message:{...video({message_id:70}),caption:T.metn(bax[0].y,now,true),
    video:{file_id:"f",file_unique_id:"u",duration:20,file_size:9}}};
  const cavab=[],son=Date.now();
  a.ok(await D.gonder(cb,env,async(_,o)=>{cavab.push(JSON.parse(JSON.parse(o.body).inputs.qerar));return {ok:true};}));
  state.gozle[0].until=son+60000;
  const cixan=[];
  await N.isle({env,dir,state,now:son+1000,log:()=>{},f:async()=>assertYox(),siyaset:()=>"",VE:{blokSebebi:()=>"",istisnaVar:()=>false},
    VTK:{silinibTekrar:()=>""},opts:{qerarAl:async()=>cavab,sonYoxla:async()=>"",bildir:async()=>{},
      tesdiqFayl:async()=>a.fail("fayl yerindədir"),
      paylas:async(f,y,d)=>{cixan.push([y.title,fs.readFileSync(f,"utf8")]);return d.yalniz.map(net=>({net}));}}});
  a.deepEqual(cixan,[[yeni,"yeni"]]);
});
test("göndərilmiş, mənbəsi olmayan, uzun və ya yad dilli başlıq səbəbi ilə qayıdır",async t=>{
  for (const [metn,hazirla,rx] of [
    [yeni,s=>s.posted.push({id:x.id,nets:["facebook"]}),/artıq göndərilib/],
    [yeni,s=>{s.onbaxis={};},/mənbəyi artıq saxlanmır/],
    ["When players score fantastic goals",()=>{},/yoxlamasından keçmədi/]]) {
    const h=hazir(t);
    hazirla(h.state);
    a.ok(await h.yolla(metn)); h.qebul(); h.qebul();
    a.equal(h.bildiris.length,1); a.match(h.bildiris[0],rx);
    const list=[x]; a.equal(YB.qat(h.state,list,{env,now}),list);
  }
});
test("yeni başlıq gözləyən köhnə təsdiqi dayandırır, sonrakı rədd və son başlıq üstündür",async t=>{
  const h=hazir(t), k="onbaxis-"+T.tokenOf(x.id)+"-44";
  h.state.botEmr={[k]:{t:now-5000}};
  await h.yolla(yeni); await h.yolla("Corc Aleksi toyunda təbrik edib",now+1000); h.qebul(now+2000);
  a.equal(h.state.botEmr[k].bitdi,true);
  const [y,...qalan]=YB.qat(h.state,[x],{env,now});
  a.equal(y._tgBasliq,"Corc Aleksi toyunda təbrik edib"); a.equal(qalan.length,0);
  const redd={token:T.tokenOf(x.id),mesaj:44,t:now+3000,qerar:"redd"};
  h.qerar.push({...redd,imza:"0".repeat(64)}); h.qebul(now+4000);
  a.equal(YB.qat(h.state,[],{env,now}).length,1);
  h.qerar.push({...redd,imza:D.imza(env.TELEGRAM_BOT_TOKEN,redd)}); h.qebul(now+4000);
  a.equal(YB.qat(h.state,[],{env,now}).length,0);
});
