"use strict";
const test = require("node:test"), assert = require("node:assert/strict");
const fs = require("node:fs"), os = require("node:os"), path = require("node:path");
const v = n => require("../.github/scripts/v2/" + n + ".cjs");
const N=v("novbe"), D=v("duyme"), T=v("tesdiq"), H=v("hal"), YB=v("yeni-basliq");
const env={TELEGRAM_BOT_TOKEN:"33:test",SAHIB_TELEGRAM:"55",GH_TOKEN:"test"};
const x={id:"tg-numune/321",title:"Bakıda küçələrin birində sərgi açıldı",nov:"tg",m:"xeber",
  url:"https://video.twimg.com/test.mp4",source:"Nümunə",hash:"menbe",_az:false};
function hazir(t) {
  const now=Date.now()+3000, state=H.bos(), dir=fs.mkdtempSync(path.join(os.tmpdir(),"v2-qerar-"));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const file=path.join(dir,"in.mp4"), list=[], posts=[];
  fs.writeFileSync(file,"sınaq");
  const g=N.paket(state,env,dir,file,x,44,now-60000);
  const qerar=(qerar,t=now-4000,mesaj=44)=>{
    const q={token:g.token,mesaj,t,qerar};
    q.imza=D.imza(env.TELEGRAM_BOT_TOKEN,q);
    return q;
  };
  const gonder=async (_,o)=>{list.push(JSON.parse(JSON.parse(o.body).inputs.qerar));return {ok:true};};
  const emr=async()=>assert.ok(await D.gonder({data:"v2t:"+g.token,from:{id:55},message:{
    chat:{id:55,type:"private"},message_id:44,from:{is_bot:true,id:33},date:Math.floor(g.t/1000),
    caption:T.metn(x,now,true),video:{file_id:"tg",file_unique_id:"uniq",duration:16,file_size:100}
  }},env,gonder));
  const basliq=async()=>assert.ok(await D.basliqGonder({token:g.token,mesaj:44},"Bakıda sərgi qapılarını açıb",env,gonder,now));
  const ctx={env,dir,state,now,log:()=>{},f:async()=>{throw Error("oflayn");},siyaset:()=>"",
    VE:{blokSebebi:()=>"",istisnaVar:()=>false},VTK:{silinibTekrar:()=>""},
    opts:{bildir:async()=>{},qerarAl:async()=>[...list],sonYoxla:async()=>"",paylas:async(_,y,d)=>{
      posts.push(y.id); return d.yalniz.map(net=>({net}));
    }}};
  return {ctx,g,list,now,state,posts,qerar,emr,basliq};
}
test("bir oxunuşda təsdiqdən sonra başlıq dəyişibsə yalnız yeni önbaxış hazırlanır",async t=>{
  for (const imzali of [true,false]) {
    const {ctx,list,now,state,posts,qerar,emr,basliq}=hazir(t);
    if (imzali) await emr(); else list.push(qerar("tesdiq"));
    await basliq();
    await N.isle(ctx);
    await N.isle(ctx);
    assert.deepEqual(posts,[]);
    assert.equal(state.posted.length,0);
    assert.equal(YB.qat(state,[],{env,now})[0]._tgBasliq,"Bakıda sərgi qapılarını açıb");
  }
});
test("yer gözləyən təsdiqi yalnız həmin mesaja aid imzalı rədd dayandırır",async t=>{
  for (const hal of ["rədd","başqa mesaj","səhv imza"]) {
    const {ctx,g,list,now,posts,qerar}=hazir(t);
    list.push(qerar("tesdiq"));
    await N.isle({...ctx,ustun:true});
    assert.equal(g.q.qerar,"tesdiq");
    const red=qerar("redd",now,hal==="başqa mesaj"?45:44);
    if (hal==="səhv imza") red.imza="0".repeat(64);
    list.push(red);
    await N.isle(ctx);
    assert.equal(posts.length,hal==="rədd"?0:1,hal);
  }
});
test("fayl yoxlanarkən verilən rədd köhnə və yeni əmrin rezervini bağlayır",async t=>{
  for (const imzali of [true,false]) {
    const {ctx,list,now,state,posts,qerar,emr}=hazir(t);
    if (imzali) await emr(); else list.push(qerar("tesdiq"));
    ctx.opts.sonYoxla=async()=>{list.push(qerar("redd",now)); return "";};
    await N.isle({...ctx,cari:()=>({}),saat:()=>now});
    assert.equal(list.length,2);
    assert.deepEqual(posts,[]);
    assert.equal(state.posted.length,0);
  }
});
test("rezerv jurnalını gözləyərkən ümumi blok hər iki növ əmri saxlayır",async t=>{
  for (const imzali of [true,false]) {
    const {ctx,list,now,state,posts,qerar,emr}=hazir(t);
    if (imzali) await emr(); else list.push(qerar("tesdiq"));
    let fasilə=false;
    ctx.opts.rezerv=(s,x,opt)=>{fasilə=true;return H.rezerv(s,x,opt);};
    await N.isle({...ctx,cari:()=>({fasilə}),saat:()=>now});
    assert.equal(fasilə,true);
    assert.deepEqual(posts,[]);
    assert.equal(state.posted.length,0);
  }
});
test("nəzarətçi hazır videonu bağlasa, həm imzalı düymə, həm əvvəlki təsdiq rezervdən əvvəl yenidən yoxlanır",async t=>{
  const B=v("nezaret");
  for (const imzali of [true,false]) {
    const {ctx,list,now,state,posts,qerar,emr}=hazir(t);
    if (imzali) await emr(); else list.push(qerar("tesdiq"));
    B.yenile(state,{bloklar:[]},now-1000);
    let cəhd=0;
    ctx.opts.rezerv=(s,sec,opt)=>{
      cəhd++;
      B.yenile(s,{bloklar:[{tip:"iz",bitir:now/1000+600,video:{id:[sec.id]}}]},now);
      return H.rezerv(s,sec,opt);
    };
    await N.isle({...ctx,cari:()=>({}),saat:()=>now});
    assert.equal(cəhd,1);
    assert.deepEqual(posts,[]);
    assert.equal(state.posted.length,0);
  }
});
test("hadisə, ölkə və material qadağası eyni işçidə gecikmiş köhnə oxunuşla silinmir",()=>{
  const B=v("nezaret"), VB=require("../.github/scripts/video-blok.cjs");
  const state=H.bos(), now=Date.now(), bitir=now/1000+120;
  const y={title:"Bu gün İstanbulda sərgi keçirilib"};
  B.yenile(state,{bloklar:[{tip:"turkiye",gun:VB.bakuGun(now),bitir}]},now);
  assert.match(B.sebeb(state,y,now),/Türkiyə/);
  assert.equal(B.sebeb(state,x,now),"");
  const xeber={title:"Bu gün Qubada və Xaçmazda yeni məktəblər açıldı"};
  const iz=require("../.github/scripts/video-tekrar.cjs").hadiseIzi(xeber);
  B.yenile(state,{bloklar:[{tip:"iz",iz,bitir}]},now+1);
  assert.match(B.sebeb(state,xeber,now+1),/hadisə/);
  B.yenile(state,null,now+10);
  B.yenile(state,{bloklar:[]},now+5);
  assert.ok(B.sebeb(state,x,now+20));
  B.yenile(state,{bloklar:[]},now+30);
  assert.equal(B.sebeb(state,x,now+30),"");
});
test("eyni video baytları iki mesajın imzalı paketini bir-birinin üzərinə yazmır",async t=>{
  const {ctx,g,list,now,state,posts,qerar}=hazir(t);
  const file=path.join(ctx.dir,"in.mp4");
  const yeni=N.paket(state,env,ctx.dir,file,{...x,id:"diger-321"},45,now-50000);
  assert.equal(yeni.iz,g.iz);
  const say=()=>fs.readdirSync(ctx.dir).filter(n=>n.endsWith(".enc")).length;
  assert.equal(say(),2);
  list.push(qerar("tesdiq"));
  await N.isle(ctx);
  assert.deepEqual(posts,[x.id]);
  assert.ok(state.gozle.includes(yeni));
  assert.equal(say(),1);
  const q={token:yeni.token,mesaj:45,t:now,qerar:"redd"};
  list.push({...q,imza:D.imza(env.TELEGRAM_BOT_TOKEN,q)});
  await N.isle(ctx);
  assert.equal(say(),0);
});
test("qərar jurnalının müvəqqəti xətası icazəni saxlayır və təkrar yoxlamada bir dəfə dərc edir",async t=>{
  const {ctx,g,list,now,state,posts,qerar}=hazir(t);
  list.push(qerar("tesdiq"));
  let xeta=true;
  ctx.opts.qerarAl=async (_,__,o)=>o?.deqiq && xeta ? null : list;
  const plan={...ctx,cari:()=>({}),saat:()=>now};
  await N.isle(plan);
  assert.equal(state.posted.length,0);
  assert.ok(state.gozle.includes(g));
  xeta=false;
  await N.isle(plan);
  assert.deepEqual(posts,[x.id]);
  assert.equal(await T.qerarAl(env,async()=>({status:503}),{deqiq:true}),null);
  assert.equal(await T.qerarAl(env,async()=>({status:404}),{deqiq:true}),null);
});
test("şəxsi hesabın ikinci cəhdi jurnal növbəsində bloklanarsa heç bir cəhd yazılmır",async t=>{
  const {ctx,now,state,posts,emr}=hazir(t);
  await emr();
  state.fasileSon={facebook:now+60000};
  await N.isle(ctx);
  assert.deepEqual(state.gozle[0].tekrar,["facebook"]);
  let fasilə=false;
  const cehd=H.sahibCehd;
  t.mock.method(H,"sahibCehd",(...args)=>{fasilə=true;N.izle({...ctx,fasilə,now:now+61000});return cehd(...args);});
  N.izle({...ctx,now:now+61000,opts:{...ctx.opts,saat:()=>now+61000}});
  await v("catdir").bitir();
  assert.equal(fasilə,true);
  assert.equal(posts.length,1);
  assert.equal(state.gozle[0].cehd,0);
  assert.equal(state.posted[0].cehdVaxt?.facebook,undefined);
});
test("əlavə Meta rezervi TikTok-un ilkin icazəsini itirmir",async t=>{
  const {ctx,now,state}=hazir(t), R=v("ritm");
  t.mock.method(R,"avtoQutuYeri",()=>true);
  const file=path.join(ctx.dir,"avto.mp4");
  fs.writeFileSync(file,"başqa montaj");
  const video={...x,id:"xeber-321",_az:true,hash:"fayl-321",publishedAt:new Date(now-60000).toISOString(),xeberSon:now+180000};
  v("son-kadr").qeyd(video,file);
  H.qeydPost(state,video,now-30000,["facebook"]);
  const p=state.posted[0];
  state.posted.push({...p,capraz:true,t:p.t+10,nets:["instagram"]});
  ctx.env={...env,TIKTOK_CLIENT_KEY:"test",TIKTOK_CLIENT_SECRET:"test"};
  const g=N.avtoPaket(state,ctx.env,ctx.dir,file,video,now);
  assert.equal(g?.rezT,p.t);
  let say=0;
  ctx.opts.tiktok=async()=>{say++;return {net:"tiktok"};};
  await N.isle(ctx);
  assert.equal(say,1);
  assert.deepEqual(p.nets,["facebook","tiktok"]);
  assert.deepEqual(state.posted[1].nets,["instagram"]);
});
test("rezerv yazılarkən yaranan fasilə və ya vaxt həddi ilk dərcə yol vermir",async t=>{
  for (const imzali of [true,false]) for (const hal of ["fasilə","vaxt","silinmə"]) {
    const {ctx,list,now,state,posts,qerar,emr}=hazir(t);
    if (imzali) await emr(); else list.push(qerar("tesdiq"));
    let fasilə=false, vaxt=now;
    ctx.opts.rezerv=async(s,x,opt)=>{
      const r=await H.rezerv(s,x,opt);
      if (hal==="fasilə") fasilə=true;
      if (hal==="vaxt") vaxt+=86401e3;
      if (hal==="silinmə") state.gozle=[];
      return r;
    };
    await N.isle({...ctx,cari:()=>({fasilə}),saat:()=>vaxt});
    assert.equal(state.posted.length,1);
    assert.deepEqual(posts,[],hal);
    assert.deepEqual(state.posted[0].nets,[]);
    assert.equal(state.posted[0].proses,false);
    assert.equal(state.gozle.length,imzali && hal==="fasilə" ? 1 : 0);
    if (state.gozle.length) {
      assert.ok(state.gozle[0].sahib);
      await N.isle({...ctx,now:now+61000});
      assert.equal(posts.length,1);
      assert.equal(state.gozle.length,0);
    }
  }
});
test("şəxsi təkrar rezervin cavabı gələnədək fasilə yaranarsa imzalı növbə qorunur",async t=>{
  const {ctx,now,state,posts,emr}=hazir(t);
  await emr();
  state.fasileSon={facebook:now+60000,youtube:now+60000};
  await N.isle(ctx);
  const g=state.gozle[0];
  assert.deepEqual(g.tekrar,["facebook","youtube"]);
  const cehd=H.sahibCehd;
  const plan={...ctx,now:now+61000,opts:{...ctx.opts,saat:()=>now+61000}};
  const mock=t.mock.method(H,"sahibCehd",async(...args)=>{
    const r=await cehd(...args);
    N.izle({...plan,fasilə:true});
    return r;
  });
  N.izle(plan);
  await v("catdir").bitir();
  assert.equal(mock.mock.callCount(),1);
  mock.mock.restore();
  assert.equal(posts.length,1);
  assert.deepEqual(state.gozle,[g]);
  assert.deepEqual(g.tekrar,["facebook","youtube"]);
  assert.equal(g.cehd,1);
  assert.equal(g.icaze,N.sahibImza(g,env));
  const p=state.posted[0];
  for (const n of g.tekrar) {
    assert.equal(p.cehdVaxt[n],now+61000);
    assert.equal(p.derceCatmadi[n],p.cehdVaxt[n]);
  }
  await N.isle({...ctx,now:now+122000});
  assert.equal(posts.length,2);
  assert.equal(state.gozle.length,0);
  assert.deepEqual([...p.nets].sort(),["facebook","instagram","telegram","tiktok","youtube"]);
});
