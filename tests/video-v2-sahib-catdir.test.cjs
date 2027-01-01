"use strict";
const test = require("node:test"), assert = require("node:assert/strict");
const fs = require("node:fs"), path = require("node:path"), os = require("node:os");
const script = name => require("../.github/scripts/" + name + ".cjs");
const P = script("v2/paylas"), N = script("v2/novbe"), H = script("v2/hal");
const C = script("v2/catdir"), V = script("sosial-video"), Y = script("youtube");
const K = script("v2/kanal"), TK = script("v2/qaralama");
const now = Date.now();
const env = { TELEGRAM_BOT_TOKEN:"test", TELEGRAM_CHAT:"@sekkizulduz_az",
  YOUTUBE_CLIENT_ID:"test", YOUTUBE_CLIENT_SECRET:"test", YOUTUBE_REFRESH_TOKEN:"test" };
const x = { id:"sahib-1", sahib:true, title:"Bakıda metronun yeni stansiyası istifadəyə verildi", url:"https://video.twimg.com/video.mp4", hash:"bir", duration:8 };
function is(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(),"v2-sahib-"));
  t.after(() => fs.rmSync(dir,{recursive:true,force:true}));
  const file = path.join(dir,"test.mp4");
  fs.writeFileSync(file,"video");
  script("v2/son-kadr").qeyd(x,file);
  const state = H.bos(), netice = [];
  const ctx = { dir, state, now, env, opts:{}, log:()=>{}, f:async () => { throw Error("oflayn"); },
    VE:{blokSebebi:() => "",istisnaVar:() => false}, VTK:{silinibTekrar:() => ""}, siyaset:() => "",
    sahibNetice:async (_,r) => netice.push(r) };
  return { file, dir, state, netice, ctx };
}
const hesablar = ["facebook","instagram","youtube","tiktok","telegram"];
const qebz = net => ({net,id:net+"-1"});
test("işçi bağlanarkən son göndərişin başladığı təmizlik də tamamlanır",async()=>{
  let ac,bitdi=false;
  const sil=new Promise(r=>{ ac=r; });
  C.izle(Promise.resolve().then(()=>{ C.izle(sil); }));
  const son=C.bitir().then(()=>{ bitdi=true; });
  await new Promise(r=>setImmediate(r));
  const tez=bitdi;
  ac();
  await son;
  assert.equal(tez,false);
  assert.equal(bitdi,true);
});
test("canlı dərc yalnız son yoxlamadan keçmiş faylın özünə açılır, növbədə dəyişən qaralama getmir",async t=>{
  const {ctx,file}=is(t), isler=[];
  const d={env:{...env,GITHUB_ACTIONS:"true"},fetch:ctx.f,log:ctx.log,yalniz:["tiktok"]};
  t.mock.method(TK,"tiktok",async ()=>{ isler.push("tiktok"); return qebz("tiktok"); });
  t.mock.method(K,"gonder",async ()=>{ isler.push("telegram"); return qebz("telegram"); });
  t.mock.method(V,"networks",()=>{ isler.push("meta"); return []; });
  t.mock.method(Y,"token",async ()=>{ isler.push("youtube"); throw Error(); });
  assert.deepEqual(await P.paylas(file,x,d),[qebz("tiktok")]);
  assert.equal(await P.tiktok(file,x,{...d,tesdiq:"başqa"}),null);
  const gozleyen=P.tiktok(file,x,d);
  fs.writeFileSync(file,"başqa video");
  assert.equal(await gozleyen,null);
  for(const e of [{GITHUB_ACTIONS:"true"},{VIDEO_V2_CANLI:"1"}]) {
    assert.deepEqual(await P.paylas(file,x,{...d,env:{...env,...e},yalniz:hesablar}),[]);
  }
  assert.deepEqual(isler,["tiktok"]);
});
test("köhnə montajın iki bayrağı mənbə yazısı olan sahib paketini buraxmır",async t=>{
  const {ctx,file,dir,state}=is(t);
  const y={...x,temizIz:undefined,yoxlamaVersiyasi:undefined};
  H.qeydPost(state,y,now,hesablar.filter(n=>n!=="tiktok"));
  N.sahibPaket(state,env,dir,file,y,now,[]);
  let say=0,derc=0;
  ctx.opts.sonYoxla=async (_,o)=>{ say++; o.qaliq([]); return "mənbənin loqosu və ya yazısı montajda qalıb"; };
  ctx.opts.paylas=async ()=>{ derc++; return []; };
  await N.isle({...ctx,now:now+61000});
  assert.equal(say,1); assert.equal(derc,0); assert.deepEqual(state.gozle,[]);
});
function qalan(t, ad, mesaj=[]) {
  const d = is(t), nets = hesablar.filter(n => !ad.includes(n) && !mesaj.includes(n)).map(qebz);
  H.qeydPost(d.state,x,now,nets.map(n => n.net));
  nets.tekrar = ad;
  const r = N.sahibPaket(d.state,env,d.dir,d.file,x,now,nets);
  assert.equal(r.gozleyir,true);
  assert.deepEqual(r.qeyriMueyyen,mesaj);
  return d;
}

test("ilk göndərişdən sonra yalnız dərc sorğusuna çatmayan hesablar və qaralama yoxlanır", async t => {
  const {ctx,state,file,dir,netice} = is(t);
  let fb=0, ig=0, tg=0, yt=0, tt=0;
  t.mock.method(V,"networks",() => [
    {name:"facebook",prepare:async()=>true,post:async (x,b,f,l,son) => { fb++; await son(); return {ok:true,id:"1"}; }},
    {name:"instagram",prepare:async()=>++ig > 1,post:async (x,b,f,l,son) => { await son(); return {ok:true,id:"2"}; }}
  ]);
  t.mock.method(Y,"token",async () => ({access:"test"}));
  t.mock.method(Y,"startUpload",async () => ++yt > 1 ? {session:"test"} : {});
  t.mock.method(Y,"sendFile",async () => ({ok:true,video:{id:"3"}}));
  t.mock.method(TK,"tiktok",async () => ++tt > 1 ? qebz("tiktok") : null);
  t.mock.method(K,"gonder",async () => { tg++; return qebz("telegram"); });
  H.qeydPost(state,x,now,[]);
  const nets = await P.paylas(file,x,{env,fetch:ctx.f,log:ctx.log,qebz:H.qebz(state,x,env,ctx.f)});
  assert.deepEqual(nets.map(n => n.net),["facebook","telegram"]);
  assert.deepEqual(nets.tekrar,["instagram","youtube","tiktok"]);
  assert.deepEqual(nets.qeyriMueyyen,[]);
  const r = N.sahibPaket(state,env,dir,file,x,now,nets);
  assert.equal(r.tam,false);
  assert.equal(r.gozleyir,true);
  assert.equal(state.gozle[0].yalnizTikTok,true);
  await N.isle({...ctx,now:now+59000});
  await N.isle({...ctx,now:now+60000,fasilə:true});
  assert.equal(ig,1);
  await N.isle({...ctx,env:{...env,VIDEO_V2_MONTAJ:"1"},now:now+61000});
  await C.bitir();
  assert.deepEqual({fb,ig,tg,yt,tt},{fb:1,ig:2,tg:1,yt:2,tt:2});
  assert.equal(netice.length,1);
  assert.equal(netice[0].tam,true);
  assert.deepEqual(new Set(netice[0].post),new Set(hesablar));
  assert.deepEqual(state.gozle,[]);
  assert.equal(state.posted.length,1);
});

test("dərc cavabı itəndə Meta, YouTube və Telegram ikinci dəfə getmir", async t => {
  const {ctx,state,file,dir} = is(t);
  t.mock.method(V,"networks",() => ["facebook","instagram"].map(name => ({name,prepare:async()=>true,
    post:async (x,b,f,l,son) => { await son(); throw Error("timeout"); }})));
  t.mock.method(Y,"token",async () => ({access:"test"}));
  t.mock.method(Y,"startUpload",async () => ({session:"test"}));
  t.mock.method(Y,"sendFile",async () => ({ok:false,reason:"upload"}));
  t.mock.method(TK,"tiktok",async () => qebz("tiktok"));
  t.mock.method(K,"gonder",async () => { throw Error("timeout"); });
  const nets = await P.paylas(file,x,{env,fetch:ctx.f,log:ctx.log});
  assert.deepEqual(nets.tekrar,[]);
  assert.deepEqual(nets.qeyriMueyyen,["facebook","instagram","youtube","telegram"]);
  H.qeydPost(state,x,now,["tiktok"]);
  const r = N.sahibPaket(state,env,dir,file,x,now,nets);
  assert.equal(r.tam,false);
  assert.equal(r.gozleyir,false);
  assert.deepEqual(r.qeyriMueyyen,nets.qeyriMueyyen);
  assert.equal(state.gozle,undefined);
});

test("açıq rədd yalnız sahibin Telegram kanalına ikinci cəhd verir", async t => {
  const {ctx,file} = is(t);
  let say=0;
  t.mock.method(K,"gonder",async () => { say++; return null; });
  const d = {env,fetch:ctx.f,log:ctx.log,yalniz:["telegram"]};
  assert.deepEqual((await P.paylas(file,x,d)).tekrar,["telegram"]);
  assert.deepEqual(await P.paylas(file,{...x,sahib:false},d),[]);
  assert.equal(say,1);
});

test("Meta konteynerinin emalı vaxt həddini keçsə dərc başlamır", async t => {
  const {ctx,file} = is(t);
  const y = {...x,sahib:false,xeberSon:now-1};
  let sorqu = 0, derc = 0;
  t.mock.method(V,"networks",() => [{name:"instagram",prepare:async()=>true,
    post:async (m,b,f,l,son) => { sorqu++; if (!await son()) derc++; return null; }}]);
  await P.paylas(file,y,{env,fetch:ctx.f,log:ctx.log,yalniz:["instagram"]});
  assert.deepEqual({sorqu,derc},{sorqu:0,derc:0});
});
test("Facebook qəbzi olan hazır xəbər 10 dəqiqə keçsə də Instagram-a gedir", async t => {
  const {ctx,file} = is(t);
  const y = {...x,id:"az-davam",sahib:false,xeberSon:now-1};
  let derc = 0;
  t.mock.method(V,"networks",() => [{name:"instagram",prepare:async()=>true,
    post:async (m,b,f,l,son) => { if (await son() === "") derc++; return {ok:true,id:"ig1",link:"https://www.instagram.com/reel/ig1/"}; }}]);
  const state = {posted:[{id:y.id,nets:["facebook"]}]};
  const out = await P.paylas(file,y,{env,fetch:ctx.f,log:ctx.log,yalniz:["instagram"],state});
  assert.equal(derc,1);
  assert.equal(out[0]?.net,"instagram");
});

test("qismən çatdırılma və yeni qəbz eyni videonu eyni hesaba qaytarmır", async t => {
  const {ctx,state,netice} = qalan(t,["instagram","youtube"],["facebook"]);
  await H.qebz(state,x,env,ctx.f)("instagram");
  const isler = [];
  ctx.opts.paylas = async (_,x,d) => { isler.push(d.yalniz); return [qebz("youtube")]; };
  await N.isle({...ctx,now:now+61000});
  assert.deepEqual(isler,[["youtube"]]);
  assert.equal(netice[0].tam,false);
  assert.deepEqual(netice[0].qeyriMueyyen,["facebook"]);
  assert.equal(netice[0].gozleyir,false);
});

test("köhnə keş və yarımçıq cəhd ictimai hesabı yenidən açmır", async t => {
  const {ctx,state,netice} = qalan(t,["telegram"]);
  let say = 0;
  ctx.opts.paylas = async () => { say++; return []; };
  const g = state.gozle[0];
  assert.deepEqual((await H.sahibCehd(state,g,x,{env,f:ctx.f,now})).yalniz,["telegram"]);
  await N.isle({...ctx,now:now+61000});
  assert.equal(say,0);
  assert.deepEqual(netice[0].qeyriMueyyen,["telegram"]);
});

test("jurnala 409 və ya timeout qayıtsa ictimai cəhd açılmır", async t => {
  const {state} = qalan(t,["instagram"]);
  const g = state.gozle[0], uzaq = structuredClone(state);
  const d = { ...env,GITHUB_ACTIONS:"true",GITHUB_TOKEN:"sınaq" };
  let xeta=409;
  const f = async (_,o) => {
    if (o.method !== "PUT") return {ok:true,status:200,json:async()=>({sha:"s",content:Buffer.from(JSON.stringify(uzaq)).toString("base64")})};
    if (xeta === 409) return {status:409};
    uzaq.posted[0].sahibCehd = 1;
    throw Error("timeout");
  };
  for (xeta of [409,"timeout"]) {
    assert.equal(await H.sahibCehd(state,g,x,{env:d,f,now}),null);
    assert.equal(state.posted[0].sahibCehd,undefined);
  }
  assert.equal((await H.sahibCehd(state,g,x,{env:d,f,now})).dayan,true);
  assert.equal(state.posted[0].sahibCehd,1);
});

test("şifrəli fayl itərsə və ya vaxt bitsə natamam cavab qalır", async t => {
  for (const vaxt of [true,false]) {
    const {ctx,state,dir,netice} = qalan(t,["youtube"]);
    const g = state.gozle[0];
    if (!vaxt) fs.unlinkSync(path.join(dir,g.iz+".enc"));
    await N.isle({...ctx,now:vaxt?g.until:now+62000});
    assert.equal(netice[0].tam,false);
    assert.deepEqual(netice[0].tekrar,["youtube"]);
    assert.deepEqual(state.gozle,[]);
  }
});

test("canlı növbə qərarları ən çox 30 saniyədə bir oxuyur", async t => {
  const {ctx,state} = is(t);
  let say=0;
  ctx.opts.qerarAl=async()=>{ say++; return []; };
  for (const ofset of [0,5000,22000,29999,30000]) {
    state.gozle = [{id:"yox",mesaj:1,t:now,until:now+60000}];
    await N.isle({...ctx,now:now+ofset,env:{...env,GITHUB_ACTIONS:"true"}});
  }
  assert.equal(say,2);
});

test("YouTube-da qəbul edilməyən və ya gizli qalan video açıq paylaşım sayılmır", async t => {
  const {ctx,file} = is(t);
  t.mock.method(Y,"token",async () => ({access:"test"}));
  t.mock.method(Y,"startUpload",async () => ({session:"test"}));
  const hallar = [{uploadStatus:"rejected"},{uploadStatus:"failed"},{privacyStatus:"private"}];
  t.mock.method(Y,"sendFile",async () => ({ok:true,video:{id:"1",status:hallar.pop()}}));
  while (hallar.length) {
    const nets = await P.paylas(file,x,{env,fetch:ctx.f,log:ctx.log,yalniz:["youtube"]});
    assert.equal(nets.length,0);
    assert.deepEqual(nets.tekrar,[]);
    assert.deepEqual(nets.qeyriMueyyen,["youtube"]);
  }
});

test("köhnə TikTok paketi yeni ictimai paylaşım yaratmır və arxiv açılmır", async t => {
  const {ctx,state,dir,file} = is(t);
  let ictimai=0, qaralama=0;
  ctx.opts.paylas = async () => { ictimai++; return []; };
  ctx.opts.tiktok = async () => { qaralama++; return qebz("tiktok"); };
  N.paket(state,env,dir,file,x,0,now,true);
  await N.isle(ctx);
  assert.deepEqual({ictimai,qaralama},{ictimai:0,qaralama:1});
  const vaxt = {...env,VIDEO_SAHIB_BASLA:new Date(now-60000).toISOString()};
  const evvel = {...x,gelib:new Date(now-100000).toISOString()};
  H.qeydPost(state,evvel,now,["instagram"]);
  const nets = [qebz("instagram")];
  nets.tekrar = ["facebook","telegram"];
  assert.equal(N.sahibPaket(state,vaxt,dir,file,evvel,now,nets).gozleyir,false);
  N.paket(state,env,dir,file,evvel,0,now,true);
  await N.isle({...ctx,env:vaxt});
  assert.deepEqual({ictimai,qaralama},{ictimai:0,qaralama:1});
  assert.equal(N.sahibPaket(state,vaxt,dir,file,{...evvel,tekrar:new Date(now).toISOString()},now,nets).gozleyir,true);
});

test("keşin dəyişdirilməsi təkrar siyahısına hesab əlavə etmir", async t => {
  const {ctx,state} = qalan(t,["tiktok"],["youtube"]);
  let say = 0;
  ctx.opts.paylas = async () => { say++; return []; };
  state.gozle[0].tekrar.push("youtube");
  await N.isle({...ctx,now:now+61000});
  assert.equal(say,0);
});

test("ikinci cəhddə də yalnız dəqiq çatmayan hesab qalır", async t => {
  const {ctx,state,netice} = qalan(t,["youtube","telegram","tiktok"]);
  const isler = [];
  ctx.opts.paylas = async (_,x,d) => {
    isler.push(d.yalniz);
    const nets = [qebz(isler.length === 1 ? "telegram" : "tiktok")];
    nets.tekrar = isler.length === 1 ? ["tiktok"] : [];
    return nets;
  };
  await N.isle({...ctx,now:now+61000});
  await N.isle({...ctx,now:now+62000});
  assert.equal(netice.length,0);
  assert.equal(isler.length,1);
  await N.isle({...ctx,now:now+182000});
  assert.deepEqual(isler,[["youtube","tiktok","telegram"],["tiktok"]]);
  assert.equal(netice[0].tam,false);
  assert.deepEqual(netice[0].qeyriMueyyen,["youtube"]);
  assert.equal(state.posted.length,1);
});

test("imzalı şəxsi montaj üçün 15 dəqiqə tamam olmadan yalnız Instagram emalı başlayır",async t=>{
  const {ctx,state}=qalan(t,["instagram"]);
  ctx.env={...env,VIDEO_V2_CANLI:"1",VIDEO_V2_MONTAJ:"1"};
  H.qeydPost(state,{id:"old",sahib:true},now-120000,["instagram"]);
  let hazir=0,derc=0,igWait;
  t.mock.method(script("ig-url"),"cfgOf",()=>({}));
  t.mock.method(V,"networks",e=>{igWait=e.VIDEO_IG_WAIT_S;return [{
    name:"instagram",ig:"hesab",prepare:async()=>true,
    post:async(m,b,f,l,son,opt)=>{
      if(opt.konteynerYalniz) {
        hazir++;
        return {ok:true,konteyner:"1234",cap:"Hesab"};
      }
      if (opt.onKonteyner?.id==="1234" && !await son()) derc++;
      return {ok:true,id:"qebz"};
    }
  }];});
  for(const ms of [61000,120000,720000]) {
    await N.isle({...ctx,now:now+ms});
    await C.bitir();
    assert.deepEqual([hazir,derc],[1,0]);
    assert.equal(state.posted.find(p=>p.id===x.id).sahibCehd,undefined);
    assert.equal(JSON.stringify(state).includes('"cap":"Hesab"'),false);
  }
  await N.isle({...ctx,now:now+780000});
  await C.bitir();
  assert.deepEqual([hazir,derc],[1,1]);
  assert.equal(igWait,undefined);
  assert.equal(state.gozle.length,0);
  assert.equal(state.posted.find(p=>p.id===x.id).nets.includes("instagram"),true);
});

test("Instagram emal vaxtı təzə xəbərin qalan müddətidir, hesabın öz ayarı qorunur",async t=>{
  const {file,ctx}=is(t),s=[];
  t.mock.method(V,"networks",e=>{s.push(e.VIDEO_IG_WAIT_S);return [];});
  const d={env,fetch:ctx.f,log:ctx.log,yalniz:["instagram"]};
  await P.fbIg(file,{...x,duration:160},d);
  await P.fbIg(file,{...x,sahib:false,xeberSon:Date.now()+120000},d);
  await P.fbIg(file,x,{...d,env:{...env,VIDEO_IG_WAIT_S:"240"}});
  assert.deepEqual(s,[undefined,"120","240"]);
});

test("Instagram yükləməni dərcdən əvvəl rədd edəndə ikinci hazır video keçir, ilkin fayl növbədə qalır",async t=>{
  const {ctx,state,file,dir}=qalan(t,["instagram"]), R=script("v2/ritm"), c=[];
  const ikinci={...x,id:"sahib-2",hash:"iki"};
  fs.writeFileSync(file,"ikinci video");
  script("v2/son-kadr").qeyd(ikinci,file);
  H.qeydPost(state,ikinci,now+1,hesablar.filter(n=>n!=="instagram"));
  N.sahibPaket(state,env,dir,file,ikinci,now+1,Object.assign([],{tekrar:["instagram"]}));
  const bas=now+61000;
  ctx.opts.paylas=async (_,g,d)=>{
    c.push(g.id);
    assert.deepEqual(d.yalniz,["instagram"]);
    if(c.length===1) return Object.assign([],{tekrar:["instagram"],qeyriMueyyen:[]});
    return [qebz("instagram")];
  };
  await N.isle({...ctx,now:bas});
  assert.equal(R.hesab(state,"instagram",bas).rezerv,0);
  assert.equal(R.plan(state,bas+1000,env,ikinci).sahib.includes("instagram"),true);
  assert.equal(R.plan(state,bas+1000,env).az.includes("instagram"),false);
  await N.isle({...ctx,now:bas+1000});
  assert.deepEqual(c,[x.id,ikinci.id]);
  assert.deepEqual(state.gozle.map(g=>g.id),[x.id]);
  const acilir=state.posted[1].vaxt.instagram+900000;
  await N.isle({...ctx,now:acilir-61000});
  assert.equal(c.length,2);
  await N.isle({...ctx,now:acilir});
  assert.deepEqual(c,[x.id,ikinci.id,x.id]);
  assert.equal(state.gozle.length,0);
});

test("qəti yükləmə xətası yalnız eyni cəhdi açır, yeni rezerv və cavabsız dərc qorunur",async t=>{
  const {ctx,state}=qalan(t,["instagram"]), R=script("v2/ritm");
  const a=now+61000,b=a+121000;
  let say=0;
  ctx.opts.paylas=async()=> ++say===1 ? Object.assign([],{tekrar:["instagram"]}) :
    Object.assign([],{tekrar:[],qeyriMueyyen:["instagram"]});
  await N.isle({...ctx,now:a});
  const kohne=structuredClone(state);
  assert.ok(R.plan(state,a+1000,env).az.includes("instagram"));
  await N.isle({...ctx,now:b});
  assert.equal(say,2);
  for(const [yerli,uzaq] of [[structuredClone(state),kohne],[kohne,state]]){
    H.birlesdir(yerli,uzaq);
    assert.equal(yerli.posted[0].derceCatmadi.instagram,a);
    assert.equal(R.hesab(yerli,"instagram",b).novbeti,b+900000);
    assert.equal(R.hesab(yerli,"instagram",b).rezerv,1);
  }
  assert.equal(state.gozle.length,0);
});

test("İmzalı montaj dörd xəbər yerinin dolmasını gözləmir və yalnız çatmayan hesaba bir dəfə gedir",async t=>{
  const {ctx,state}=qalan(t,["instagram"]);
  ctx.env={...env,VIDEO_META_REDAKSIYA:"1",VIDEO_AZ_BOLGU:"minimum"};
  for(let i=0;i<4;i++) H.qeydPost(state,{id:"az"+i,nov:"tg",_az:true},now-60000-i*900000,["instagram"]);
  const geden=[];
  ctx.opts.paylas=async (file,x,d)=>{geden.push(d.yalniz);return [qebz("instagram")];};
  for(const ms of [61000,125000]) {
    await N.isle({...ctx,now:now+ms});
    await C.bitir();
  }
  assert.deepEqual(geden,[["instagram"]]);
});

test("Instagram hesabın son boş yerini bota açır, Meta-nın faktiki həddində yükləmə dayandırılır",async t=>{
  const {file}=is(t);
  const e={...env,VIDEO_META_REDAKSIYA:"1",FB_PAGE_TOKEN:"test_token_private",FB_PAGE_ID:"1470",IG_USER_ID:"1784"};
  for(const [sexsi,used,yukle] of [[false,36,false],[true,36,true],[true,37,false]]) {
    const calls=[],logs=[];
    const f=async u=>{
      const p=new URL(u).pathname;
      calls.push(p);
      if(p.endsWith("/content_publishing_limit")) return Response.json({data:[{quota_usage:used,config:{quota_total:37}}]});
      if(p.endsWith("/1470")) return Response.json({id:"1470",access_token:e.FB_PAGE_TOKEN,instagram_business_account:{id:"1784"}});
      return Response.json({error:{message:"test"}},{status:400});
    };
    await P.fbIg(file,{...x,sahib:sexsi},{env:e,fetch:f,log:m=>logs.push(m),yalniz:["instagram"]});
    assert.equal(calls.filter(p=>p.endsWith("/content_publishing_limit")).length,1);
    assert.equal(calls.some(p=>p.endsWith("/media")),yukle);
    assert.ok(logs.some(s=>s.includes(used+"/37")));
    assert.ok(!logs.join("").includes(e.FB_PAGE_TOKEN));
  }
});

test("Sahibin Instagram yazısı gedərkən xəbər emal olunur, yalnız dərc növbəni gözləyir",async t=>{
  const {file,ctx}=is(t);
  const rows=[],log=()=>{};
  const y={...x,id:"az",sahib:false,xeberSon:Date.now()+120000};
  const d={env,log,fetch:ctx.f,yalniz:["instagram"]};
  let ac;
  const bagli=new Promise(r=>{ac=r;});
  t.mock.method(V,"networks",()=>[{name:"instagram",prepare:async()=>true,post:async(m,b,f,l,son,opt)=>{
    if(m.sahib) {
      rows.push("sahib başlayır");await bagli;
      rows.push("sahib bitir");return {ok:true,id:"ilk"};
    }
    rows.push("xəbər hazırdır");
    return opt.dercSira(async()=>{
      assert.equal(await son(),"");
      rows.push("xəbər gedir");
      return {ok:true,id:"son"};
    });
  }}]);
  const bir=P.fbIg(file,x,d);
  await new Promise(r=>setImmediate(r));
  const iki=P.fbIg(file,y,d);
  await new Promise(r=>setImmediate(r));
  ac();
  const r=await Promise.all([bir,iki]);
  assert.deepEqual(rows,["sahib başlayır","xəbər hazırdır","sahib bitir","xəbər gedir"]);
  assert.deepEqual(r.flat().map(x=>x.id),["ilk","son"]);
});
test("Təzə xəbər gözləyəndə vaxt, fayl və hesab fasiləsi son anda yenidən yoxlanır",async t=>{
  for(const nov of ["vaxt","fayl","fasilə"]){
    const {file,ctx}=is(t),state={};
    const y={...x,id:"az",sahib:false,xeberSon:Date.now()+120000};
    let hazir=0,derc=0;
    const m=t.mock.method(V,"networks",()=>[{name:"instagram",prepare:async()=>true,post:async(a,b,f,l,s,opt)=>{
      hazir++;
      if(nov==="vaxt") y.xeberSon=Date.now()-1;
      if(nov==="fayl") fs.appendFileSync(file,"z");
      if(nov==="fasilə") state.fasileSon={instagram:Date.now()+60000};
      return opt.dercSira(()=>{derc++;return {ok:true,id:"x"};});
    }}]);
    await P.fbIg(file,y,{state,env:{...env,VIDEO_V2_CANLI:"1"},log:ctx.log,fetch:ctx.f,yalniz:["instagram"]});
    m.mock.restore();
    // Pəncərə göndəriş başladıqdan sonra keçsə də hazır fayl Instagram-a gedir.
    // Fayl dəyişibsə və ya hesab fasilədədirsə dərc dayanır.
    assert.deepEqual([hazir,derc], nov==="vaxt" ? [1,1] : [1,0]);
  }
});

test("TikTok yeri açıldıqda eyni paketdə Instagram-ın vaxtı dəyişmir",async t=>{
  const {ctx,state,netice}=qalan(t,["instagram","tiktok"]);
  const g=state.gozle[0], vaxt=g.sonra, isler=[];
  g.tikOyat=true;
  ctx.opts.paylas=async(_,v,d)=>{
    isler.push(d.yalniz);
    return d.yalniz.map(qebz);
  };
  await N.isle({...ctx,now:now+30000});
  assert.deepEqual(isler,[["tiktok"]]);
  assert.equal(g.sonra,vaxt);
  assert.deepEqual(g.tekrar,["instagram"]);
  await N.isle({...ctx,now:vaxt});
  assert.deepEqual(isler,[["tiktok"],["instagram"]]);
  assert.equal(netice[0].tam,true);
});

test("beş qəbzdən sonra Telegram kanalı açıqdır, 429 yalnız bu kanalı saxlayır",async t=>{
  const {state,file}=is(t),R=script("v2/ritm");
  for(let i=0;i<5;i++) H.qeydPost(state,{id:"video"+i,sahib:true},now-i*20000,["telegram","youtube"]);
  const aciq=t=>R.plan(state,t,env,{...x,sahibBot:1}).sahib;
  assert.ok(aciq(now).includes("telegram"));
  assert.ok(!R.plan(state,now,env,x).sahib.includes("telegram"));
  assert.ok(!aciq(now).includes("youtube"));
  let say=0;
  const d={env,state,log:()=>{},yalniz:["telegram"],fetch:async()=>{
    say++;
    return Response.json({ok:false,error_code:429,parameters:{retry_after:185}},{status:429});
  }};
  assert.deepEqual((await P.paylas(file,x,d)).tekrar,["telegram"]);
  assert.deepEqual((await P.paylas(file,x,d)).tekrar,["telegram"]);
  assert.equal(say,1);
  const son=state.fasileSon.telegram;
  assert.ok(son>=now+185000);
  assert.ok(!aciq(son-1).includes("telegram"));
  assert.ok(aciq(son-1).includes("tiktok"));
  assert.ok(aciq(son).includes("telegram"));
  assert.equal(H.birlesdir(H.bos(),state).fasileSon.telegram,son);
});

test("alınmayan montajın təkrarı yeni Telegram tapşırığının önünə keçmir",()=>{
  const q=script("v2/qayda"), a={...x,gelib:new Date(now-120000).toISOString()};
  const b={...x,id:"yeni",gelib:new Date(now).toISOString()};
  assert.deepEqual(q.secimHovuzu([a,b],now,[],{cehd:{[a.id]:4}}).list,[b,a]);
});

test("təkrar montaj imzalı əmri saxlamır, birinci montaj isə üstünlüyünü qoruyur",async t=>{
  const {state,dir}=is(t),gordum=[];
  t.mock.method(script("v2/montaj"),"sahibGedir",()=>true);
  t.mock.method(N,"isle",async o=>{gordum.push(o.sahibGozleyir);return {secildi:"hazir"};});
  for(const cehd of [1,2,5]){
    state.montaj={sahib:{cehd}};
    await script("v2/boru").boru({state,dir,now,log:()=>{},env:{...env,VIDEO_V2_CANLI:"1",
      VIDEO_V2_MONTAJ:"1",VIDEO_SAHIB_BASLA:"2026-12-14T18:18:21Z"},
      topla:async()=>({namized:[],rss:[]}),fetch:async()=>{throw Error("oflayn");}});
  }
  assert.deepEqual(gordum,[true,false,false]);
});

test("mənbə nişanı ölçüsüzdürsə əlavə ölçü yalnız loqonu götürür, rədd qüvvədə qalır",async()=>{
  const q={tip:"loqo",box_2d:[2,50,75,122]};
  let olcu=0,iz;
  const opts={kadrlar:()=>Array(6).fill("k"),bloklarVar:()=>true,sorgu:async()=>({
    yad:true,blok:true,qaliq:++olcu===1?[{tip:"loqo"}]:[q,{tip:"yazi",box_2d:q.box_2d}]})};
  const s=await script("v2/son-kadr").yoxla("video.mp4",{env:{},opts,yenidenOlc:true,qaliq:v=>{iz=v;}});
  assert.equal(olcu,2);
  assert.deepEqual(iz,[q]);
  assert.match(s,/mənbənin loqosu/);
});
