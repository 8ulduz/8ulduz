"use strict";
const test=require("node:test"), assert=require("node:assert/strict");
const fs=require("node:fs"), os=require("node:os"), path=require("node:path");
const script=n=>require("../.github/scripts/"+n+".cjs");
const P=script("v2/paylas"), R=script("v2/ritm"), H=script("v2/hal"), N=script("v2/novbe");
const Y=script("youtube"), Q=script("v2/qayda"), K=script("v2/kanal");
const now=Date.parse("2026-12-29T08:00:00Z"), M=60000;
const env={YOUTUBE_CLIENT_ID:"test",YOUTUBE_CLIENT_SECRET:"test",YOUTUBE_REFRESH_TOKEN:"test",
  TELEGRAM_BOT_TOKEN:"test",TELEGRAM_CHAT:"@sekkizulduz_az"};
const x={id:"sahib-yt",sahib:true,sahibBot:1,title:"Bakıda metro stansiyası istifadəyə verildi",
  url:"https://video.twimg.com/video.mp4",duration:12,hash:"bir"};
const token=()=>Response.json({access_token:"test"});
const sessiya=()=>new Response("",{headers:{location:"https://www.googleapis.com/upload/test"}});
const hedd=(reason,status=400,ara)=>Response.json({error:{errors:[{reason}]}},
  {status,headers:ara ? {"retry-after":String(ara)} : {}});
function axin(t) {
  let vaxt=now;
  t.mock.method(Date,"now",()=>vaxt);
  const state=H.bos(), netice=[];
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),"v2-yt-limit-"));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const file=path.join(dir,"test.mp4");
  fs.writeFileSync(file,"video");
  const sec={...x};
  script("v2/son-kadr").qeyd(sec,file);
  const log=()=>{};
  const gonder=(fetch,opts={})=>P.paylas(file,sec,{env,state,fetch,log,yalniz:["youtube"],...opts});
  const paket=(net="youtube")=>{
    const catdi=["facebook","instagram","youtube","tiktok","telegram"].filter(n=>n!==net);
    H.qeydPost(state,sec,now,catdi);
    const nets=catdi.map(net=>({net}));
    nets.tekrar=[net];
    assert.ok(N.sahibPaket(state,env,dir,file,sec,now,nets).gozleyir);
    return state.gozle[0];
  };
  const yoxla=async(t,f)=>{
    vaxt=t;
    return N.isle({state,dir,env,f,now:t,opts:{},log,VE:{blokSebebi:()=>"",istisnaVar:()=>false},
      VTK:{silinibTekrar:()=>""},siyaset:()=>"",sahibNetice:async(_,r)=>netice.push(r)});
  };
  return {state,netice,gonder,paket,yoxla};
}

test("sahibin sessiyası həddə düşür, imzalı montaj yer açılan ilk dövrədə yalnız YouTube-a gedir",async t=>{
  const {paket,yoxla,state,netice}=axin(t);
  const g=paket(), p=state.posted[0], sorqu=[];
  const f=async(url,opt)=>{
    const nov=String(url).includes("oauth2") ? "token" : opt.method==="PUT" ? "fayl" : "sessiya";
    sorqu.push(nov);
    if (nov==="token") return token();
    if (nov==="fayl") return Response.json({id:"a1234567890"});
    return sorqu.length===2 ? hedd("uploadLimitExceeded") : sessiya();
  };
  await yoxla(now+M,f);
  assert.equal(state.gozle.length,1);
  assert.deepEqual(g.tekrar,["youtube"]);
  assert.equal(Q.dercsiz(p,"youtube"),true);
  const son=state.fasileSon.youtube;
  assert.equal(son,now+31*M);
  assert.equal(R.hesab(state,"youtube",now+2*M).rezerv,0);
  assert.ok(R.plan(state,son-1,env).az.includes("facebook"));
  await yoxla(son-1,f);
  assert.deepEqual(sorqu,["token","sessiya"]);
  assert.ok(!R.plan(state,son,env).az.includes("youtube"));
  assert.ok(R.plan(state,son,env,x).sahib.includes("youtube"));
  await yoxla(son,f);
  await yoxla(son+M,f);
  assert.deepEqual(sorqu,["token","sessiya","token","sessiya","fayl"]);
  assert.equal(p.nets.filter(n=>n==="youtube").length,1);
  assert.equal(netice.length,1);
  assert.equal(netice[0].tam,true);
  assert.deepEqual(state.gozle,[]);
});

test("başqa qəbz olmadan gec açılan YouTube növbəsində ikinci limit də eyni paketi saxlayır",async t=>{
  const {paket,yoxla,state}=axin(t);
  const g=paket(), p=state.posted[0];
  p.nets=[];
  delete p.vaxt;
  const ilk=now+60*M;
  state.fasileSon={youtube:ilk};
  let fayl=0, sessiyalar=0;
  const f=async(url,opt)=>{
    if (String(url).includes("oauth2")) return token();
    if (opt.method!=="PUT") return ++sessiyalar===1 ? hedd("uploadLimitExceeded") : sessiya();
    fayl++;
    return Response.json({id:"a1234567890"});
  };
  await yoxla(ilk,f);
  assert.equal(p.cehdVaxt.youtube,ilk);
  assert.equal(Q.dercsiz(p,"youtube"),true);
  assert.equal(H.kohneCehd(state,ilk+M),false);
  assert.deepEqual(g.tekrar,["youtube"]);
  const son=state.fasileSon.youtube;
  assert.ok(son>ilk);
  await yoxla(son-1,f);
  assert.equal(sessiyalar,1);
  await yoxla(son,f);
  await yoxla(son+M,f);
  assert.equal(sessiyalar,2);
  assert.equal(fayl,1);
  assert.deepEqual(p.nets,["youtube"]);
  assert.deepEqual(state.gozle,[]);
});

test("müddəti keçmiş imzalı paket kvota açılanda dirilmir",async t=>{
  const {paket,yoxla,state}=axin(t);
  const g=paket();
  state.fasileSon={youtube:g.until};
  let say=0;
  const f=async()=>{ say++; throw Error(); };
  await yoxla(g.until-1,f);
  await yoxla(g.until,f);
  assert.equal(say,0);
  assert.deepEqual(state.gozle,[]);
});

test("qəbz, köhnə qeyri-müəyyən cəhd və əvvəlki cəhdə aid rədd nişanı yeni göndəriş açmır",async t=>{
  const {paket,yoxla,state}=axin(t);
  let say=0;
  const f=async()=>{ say++; throw Error(); };
  for (const nov of ["qəbz","qeyri-müəyyən","köhnə"]) {
    state.posted=[];
    paket();
    const p=state.posted[0];
    if (nov==="qəbz") p.nets.push("youtube");
    else p.cehdVaxt={youtube:now};
    if (nov==="köhnə") p.derceCatmadi={youtube:now-1000};
    assert.ok(R.plan(state,now+M,env).az.includes("youtube"));
    await yoxla(now+M,f);
    assert.deepEqual(state.gozle,[]);
  }
  assert.equal(say,0);
});

test("Telegram bağlantıdan əvvəl qəti rədd verəndə yalnız həmin cəhdin yeri boşalır",async t=>{
  const {paket,yoxla,state}=axin(t);
  paket("telegram");
  let say=0;
  t.mock.method(K,"gonder",async()=>++say===1 ? null : {net:"telegram",id:"1234"});
  await yoxla(now+M);
  assert.equal(Q.dercsiz(state.posted[0],"telegram"),true);
  await yoxla(now+4*M);
  assert.equal(say,2);
  assert.ok(state.posted[0].nets.includes("telegram"));
  assert.deepEqual(state.gozle,[]);
});

test("faylın öz 429 rəddi ilə cavabı itən faylın status sorğusunun 429 rəddi ayrılır",async t=>{
  const {gonder,state}=axin(t);
  const send=async namelum=>{
    let say=0;
    const n=await gonder(async(url,opt)=>{
      if (String(url).includes("oauth2")) return token();
      if (opt.method!=="PUT") return sessiya();
      say++;
      if (namelum && opt.body!=="") throw Error("cavab itdi");
      return hedd("userRateLimitExceeded",429,180);
    });
    assert.equal(say,namelum ? 2 : 1);
    assert.equal(state.fasileSon.youtube,now+180000);
    assert.deepEqual(n.tekrar,namelum ? [] : ["youtube"]);
    assert.deepEqual(n.qeyriMueyyen,namelum ? ["youtube"] : []);
  };
  await send(false);
  state.fasileSon={};
  await send(true);
});

test("qəbul cavabı itəndən sonra yalnız statusun quotaExceeded rəddi cəhdi azad etmir",async t=>{
  const {gonder,state}=axin(t);
  let fayl=0;
  const r=await gonder(async(url,opt)=>{
    if (String(url).includes("oauth2")) return token();
    if (opt.method!=="PUT") return sessiya();
    if (opt.body==="") return hedd("quotaExceeded",403);
    fayl++;
    return new Response("{}",{status:201});
  });
  assert.equal(fayl,1);
  assert.deepEqual(r.tekrar,[]);
  assert.deepEqual(r.qeyriMueyyen,["youtube"]);
  assert.equal(state.fasileSon.youtube,Y.quotaReset(now));
});

test("YouTube media cavabındakı Retry-After kanalın hesablanmış fasiləsini uzada bilər",async t=>{
  const {gonder,state}=axin(t);
  const r=await gonder(async(url,opt)=>{
    if (String(url).includes("oauth2")) return token();
    if (opt.method!=="PUT") return sessiya();
    return Response.json({error:{details:[{reason:"UPLOAD_LIMIT_EXCEEDED"}]}},
      {status:403,headers:{"retry-after":"9600"}});
  });
  assert.deepEqual(r.tekrar,["youtube"]);
  assert.equal(state.fasileSon.youtube,now+9600000);
  assert.ok(R.plan(state,now+9600000,env,x).sahib.includes("youtube"));
});

test("YouTube kvotası yay və qış saatına keçilən günlərdə də yerli gecə yarısından bir dəqiqə sonra açılır",()=>{
  assert.equal(Y.quotaReset(Date.parse("2026-03-08T08:15:01.123Z")),Date.parse("2026-03-09T07:01:00Z"));
  assert.equal(Y.quotaReset(Date.parse("2026-11-01T07:15:01.123Z")),Date.parse("2026-11-02T08:01:00Z"));
});

test("açıq YouTube və Telegram nömrəsi qəbzə verilir, TikTok publish_id verilmir",async t=>{
  const {gonder}=axin(t), q=[];
  t.mock.method(K,"gonder",async()=>({net:"telegram",id:"333"}));
  t.mock.method(script("v2/qaralama"),"tiktok",async()=>({net:"tiktok",id:"məxfi"}));
  await gonder(async(url,opt)=>String(url).includes("oauth2") ? token() :
    opt.method==="PUT" ? Response.json({id:"a1234567890"}) : sessiya(),
    {yalniz:["telegram","tiktok","youtube"],qebz:(n,id)=>q.push([n,id])});
  assert.deepEqual(q.sort(),[["telegram","333"],["tiktok",undefined],["youtube","a1234567890"]]);
});
