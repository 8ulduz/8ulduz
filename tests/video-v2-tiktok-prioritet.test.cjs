"use strict";
const test = require("node:test"), assert = require("node:assert/strict");
const fs = require("node:fs"), os = require("node:os"), path = require("node:path");
const v2 = n => require("../.github/scripts/v2/" + n + ".cjs");
const N = v2("novbe"), H = v2("hal"), D = v2("duyme");
const saat = 3600e3, now = Date.parse("2026-12-15T09:10:00Z");
const env = {TELEGRAM_BOT_TOKEN:"33:test"};
const x = {id:"video-1",nov:"hesab",m:"xeber",title:"İtaliyada qədim bina sökülüb",hash:"orijinal",
  _az:false,url:"https://video.twimg.com/numune.mp4",ortukYoxlanib:true,blokYoxlanib:true};

function hazir(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(),"v2-qaralama-"));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const file = path.join(dir,"video.mp4"), state = H.bos(), isler = [];
  fs.writeFileSync(file,"test");
  const ctx = {dir,state,env,now,opts:{},log:()=>{},f:async()=>{throw Error("oflayn");},
    VE:{blokSebebi:()=>"",istisnaVar:()=>false},VTK:{silinibTekrar:()=>""},siyaset:()=>""};
  return {file,dir,state,ctx,isler};
}
async function tesdiq(t, post=true) {
  const d = hazir(t), {state,dir,file,ctx,isler} = d;
  const g = N.paket(state,env,dir,file,x,42,now);
  const q = {token:g.token,mesaj:42,t:now,qerar:"tesdiq"};
  q.imza = D.imza(env.TELEGRAM_BOT_TOKEN,q);
  ctx.opts = {
    qerarAl:async()=>[q],
    rezerv:async()=>({ok:true,yalniz:["facebook"]}),
    paylas:async (_,v,deps)=>{isler.push(deps.yalniz);return post?[{net:"facebook"}]:[];},
    tiktok:async (f,v,deps)=>{
      isler.push([v.tesdiqli,deps.tesdiq===v2("qaralama").iz(f)]);
      return {net:"tiktok"};
    }
  };
  await N.isle(ctx);
  assert.deepEqual(isler,[["facebook"]]);
  return {...d,g};
}

test("ilk rezervdə TikTok yoxdursa təsdiqli fayl qalır, sahibin növbəsindən sonra yalnız qaralama gedir",async t=>{
  const {state,ctx,isler} = await tesdiq(t);
  assert.equal(state.gozle.length,1);
  await N.isle({...ctx,now:now+61000,sahibGozleyir:true});
  assert.equal(isler.length,1);
  await N.isle({...ctx,now:now+24*saat+60000});
  await N.isle({...ctx,now:now+24*saat+120000});
  assert.deepEqual(isler,[["facebook"],[true,true]]);
  assert.deepEqual(state.posted[0].nets,["facebook","tiktok"]);
  assert.deepEqual(state.gozle,[]);
});
test("TikTok saatlıq həddi dolanda gözləyir, yer açılan kimi təsdiqli faylı götürür",async t=>{
  const {state,ctx,isler} = await tesdiq(t);
  for(let i=0;i<5;i++) H.qeydPost(state,{id:"s"+i,sahib:true},now,["tiktok"]);
  await N.isle({...ctx,now:now+61000});
  assert.equal(isler.length,1);
  await N.isle({...ctx,now:now+saat+61000});
  assert.deepEqual(isler,[["facebook"],[true,true]]);
});
test("qəbzsiz, dəyişdirilmiş, vaxtı bitmiş və ya artıq çatmış paket yeni qaralama yaratmır",async t=>{
  for(const hal of ["qəbzsiz","imza","vaxt","rədd","çatıb","gözləmə","rezerv","hash"]) {
    const {state,ctx,isler,g} = await tesdiq(t,hal!=="qəbzsiz");
    if(hal==="imza")delete g.icaze;
    if(hal==="vaxt")g.until+=saat;
    if(hal==="rezerv")state.posted[0].t++;
    if(hal==="hash")state.posted[0].hash="başqa";
    if(hal==="çatıb")state.posted[0].nets.push("tiktok");
    if(hal==="rədd"){
      g.q.qerar="redd";
      g.q.imza=D.imza(env.TELEGRAM_BOT_TOKEN,g.q);
    }
    await N.isle({...ctx,now:hal==="gözləmə"?g.until:now+61000});
    assert.equal(isler.length,1,hal);
    assert.deepEqual(state.gozle,[],hal);
  }
});
test("gecikmiş düymə qərarı üçün qaralama müddəti yeni icazə vermir", async t=>{
  const {state,ctx,file,dir,isler} = hazir(t);
  const g = N.paket(state,env,dir,file,x,42,now);
  const q = {token:g.token,mesaj:42,t:g.until,qerar:"tesdiq"};
  q.imza = D.imza(env.TELEGRAM_BOT_TOKEN,q);
  g.until+=24*saat;
  ctx.opts = {qerarAl:async()=>[q],paylas:async()=>{isler.push("post");return [];}};
  await N.isle({...ctx,now:q.t});
  assert.deepEqual(isler,[]);
  assert.deepEqual(state.gozle,[]);
});
test("hesab növbəsində son yer tutulsa, ayrıca qaralama həddi keçmir", async t=>{
  const C = v2("catdir"), P = v2("paylas"), state = H.bos();
  let say = 0;
  t.mock.method(v2("qaralama"),"tiktok",async()=>{say++;});
  const evvel = C.hesab("tiktok",{},async()=>{
    for(let i=0;i<5;i++) H.qeydPost(state,{id:"s"+i,sahib:true},Date.now(),["tiktok"]);
  });
  const sonra = P.tiktok("",{...x,tesdiqli:true},{env,state,qaralamaSon:Date.now()+60000});
  await Promise.all([evvel,sonra]);
  assert.equal(say,0);
});
test("24 saatlıq TikTok fasiləsi sahibin imzalı qaralamasını silmir və Meta icazəsini uzatmır",async t=>{
  const {file,dir,state,ctx,isler} = hazir(t);
  const sahib = {...x,sahib:true,sahibBot:1,nov:"sahib"};
  const nets = ["facebook","youtube","telegram"].map(net=>({net}));
  nets.tekrar = ["instagram","tiktok"];
  H.qeydPost(state,sahib,now,nets.map(n=>n.net));
  assert.ok(N.sahibPaket(state,env,dir,file,sahib,now,nets).gozleyir);
  ctx.opts.paylas = async (_,v,d)=>{isler.push(d.yalniz);return [{net:"tiktok"}];};
  await N.isle({...ctx,now:now+24*saat+60000});
  assert.deepEqual(isler,[["tiktok"]]);
  assert.deepEqual(state.gozle,[]);
});
