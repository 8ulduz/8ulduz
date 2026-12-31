"use strict";
const test = require("node:test"), assert = require("node:assert/strict");
const P=require("../.github/scripts/v2/paylas.cjs"), R=require("../.github/scripts/v2/ritm.cjs");
const H=require("../.github/scripts/v2/hal.cjs"), Y=require("../.github/scripts/youtube.cjs");
const env={YOUTUBE_CLIENT_ID:"id",YOUTUBE_CLIENT_SECRET:"test",YOUTUBE_REFRESH_TOKEN:"test"};
const x={id:"sahib-yt",sahib:true,title:"Bakıda körpü istifadəyə verildi",duration:12,url:"https://video.twimg.com/video.mp4"};
const sirr="gizli-cavab-123", yeri="https://www.googleapis.com/upload/"+sirr;
const kecici=()=>Object.assign(new TypeError(sirr),{cause:{code:"ECONNRESET"}});
const token=()=>Response.json({access_token:sirr});
const sessiya=()=>new Response("",{headers:{location:yeri}});
function axin() {
  const state=H.bos(), jurnal=[], sorqu=[], qebz=[];
  async function isle(fn,xeber=x,log=()=>{}) {
    const fetch=async(url,opt)=>{
      const nov=String(url).includes("oauth2") ? "token" : opt.method==="PUT" ? "fayl" : "sessiya";
      sorqu.push(nov);
      return fn(nov,sorqu.length);
    };
    const r=await P.paylas(__filename,{...xeber},{env,state,fetch,yalniz:["youtube"],qebz:n=>qebz.push(n),
      log:s=>{jurnal.push(s);log(s);}});
    assert.ok(!jurnal.join("").includes(sirr));
    return r;
  }
  return {state,jurnal,sorqu,qebz,isle};
}
function gonderilmedi(r) {
  assert.deepEqual(r.tekrar,["youtube"]);
  assert.deepEqual(r.qeyriMueyyen,[]);
}

test("OAuth bağlantısı kəsiləndə yalnız token təkrarlanır, fayl bir dəfə gedir",async()=>{
  const a=axin();
  const r=await a.isle((nov,i)=>{
    if (i===1) throw kecici();
    return nov==="token" ? token() : nov==="sessiya" ? sessiya() : Response.json({id:"123"});
  });
  assert.deepEqual(a.sorqu,["token","token","sessiya","fayl"]);
  assert.match(a.jurnal[0],/token.*ECONNRESET.*təkrar/);
  assert.deepEqual(a.qebz,["youtube"]);
  assert.deepEqual(r.map(s=>s.id),["123"]);
});

test("OAuth 503 iki cəhddən sonra növbəyə qalır, sessiya açılmır",async()=>{
  const a=axin();
  gonderilmedi(await a.isle(()=>new Response(sirr,{status:503})));
  assert.deepEqual(a.sorqu,["token","token"]);
  assert.match(a.jurnal.at(-1),/token.*http_503/);
});

test("OAuth daimi rədd, ləğv, naməlum xəta, hədd və Retry-After təkrarlanmır",async()=>{
  for (const [cavab,nov] of [
    [()=>Response.json({error:"invalid_grant",error_description:sirr},{status:400}),"invalid_grant"],
    [()=>Response.json({error:sirr},{status:400}),"tanınmayan cavab"],
    [()=>{throw new DOMException(sirr,"AbortError");},"AbortError"],
    [()=>{throw Object.assign(new Error(sirr),{code:"CERT_HAS_EXPIRED"});},"tanınmayan cavab"],
    [()=>new Response(sirr,{status:429}),"http_429"],
    [()=>new Response(sirr,{status:503,headers:{"Retry-After":"600"}}),"http_503"]
  ]) {
    const a=axin();
    gonderilmedi(await a.isle(cavab));
    assert.deepEqual(a.sorqu,["token"]);
    assert.ok(a.jurnal[0].includes("token") && a.jurnal[0].includes(nov),a.jurnal.join("\n"));
  }
});

test("token üçün gözləyərkən gələn fasilə ikinci sorğunu dayandırır",async()=>{
  const a=axin();
  gonderilmedi(await a.isle(()=>{throw kecici();},x,s=>{
    if (s.includes("təkrar")) R.nezaretYenile(a.state,{bloklar:[{tip:"fasile",sebeke:"youtube",bitir:null}]},Date.now());
  }));
  assert.deepEqual(a.sorqu,["token"]);
  assert.ok(a.jurnal[0].includes("təkrar"));
});

test("Retry-After digər YouTube işlərinə də aiddir, Meta hesabları açıq qalır",async t=>{
  const indi=Date.now();
  t.mock.method(Date,"now",()=>indi);
  const a=axin();
  gonderilmedi(await a.isle(()=>new Response(sirr,{status:503,headers:{"Retry-After":"180"}})));
  gonderilmedi(await a.isle(()=>token()));
  assert.deepEqual(a.sorqu,["token"]);
  assert.equal(a.state.fasileSon.youtube,indi+180000);
  const p=R.plan(a.state,indi,env,x);
  assert.ok(!p.sahib.includes("youtube") && p.sahib.includes("instagram") && p.sahib.includes("facebook"));
  assert.ok(R.plan(a.state,indi+180000,env,x).sahib.includes("youtube"));
});

test("təzə xəbər müddəti ikinci tokenə çatmırsa və ya sessiyada bitirsə dərc cəhdi açılmır",async t=>{
  let indi=Date.now();
  t.mock.method(Date,"now",()=>indi);
  const a=axin(), b=axin(), xeber={...x,sahib:false,xeberSon:indi+500};
  gonderilmedi(await a.isle(()=>{throw kecici();},xeber));
  assert.deepEqual(a.sorqu,["token"]);
  gonderilmedi(await b.isle(nov=>{
    if (nov==="token") return token();
    indi+=501;
    return sessiya();
  },xeber));
  assert.deepEqual(b.sorqu,["token","sessiya"]);
});

test("sessiyanın daxili təkrarından qabaq hesabın fasiləsi yenidən yoxlanır",async()=>{
  const a=axin();
  gonderilmedi(await a.isle(nov=>{
    if (nov==="token") return token();
    a.state.fasileSon={youtube:Date.now()+60000};
    return new Response(sirr,{status:503});
  }));
  assert.deepEqual(a.sorqu,["token","sessiya"]);
  assert.match(a.jurnal.at(-1),/sessiya/);
});

test("sessiya kvota rəddini və gözləmə vaxtını saxlayır, cavab mətnini yazmır",async()=>{
  const a=axin();
  gonderilmedi(await a.isle(nov=>nov==="token" ? token() :
    Response.json({error:{errors:[{reason:"quotaExceeded"}],message:sirr}},{status:403})));
  assert.deepEqual(a.sorqu,["token","sessiya"]);
  assert.ok(a.state.fasileSon.youtube>Date.now());
  assert.match(a.jurnal.at(-1),/sessiya.*quotaExceeded/);
});

test("sessiya açmağın öz iki cəhdi əlavə dövrəyə vurulmur",async()=>{
  const a=axin();
  gonderilmedi(await a.isle(nov=>nov==="token" ? token() : new Response(sirr,{status:502})));
  assert.deepEqual(a.sorqu,["token","sessiya","sessiya"]);
  assert.match(a.jurnal.at(-1),/sessiya.*http_502/);
});

test("ictimai fayl sorğusunun nəticəsi itəndə təkrar token və ya yeni sessiya açılmır",async t=>{
  const a=axin();
  const put=t.mock.method(Y,"sendFile",async()=>{throw kecici();});
  const r=await a.isle(nov=>nov==="token" ? token() : sessiya());
  assert.deepEqual(a.sorqu,["token","sessiya"]);
  assert.equal(put.mock.callCount(),1);
  assert.deepEqual(r.tekrar,[]);
  assert.deepEqual(r.qeyriMueyyen,["youtube"]);
  assert.match(a.jurnal.at(-1),/fayl.*ECONNRESET/);
});

test("faylın naməlum rədd səbəbi və cavab mətni jurnala düşmür",async()=>{
  const a=axin();
  const r=await a.isle(nov=>nov==="token" ? token() : nov==="sessiya" ? sessiya() :
    Response.json({error:{errors:[{reason:sirr}],message:sirr}},{status:400}));
  assert.deepEqual(a.sorqu,["token","sessiya","fayl"]);
  assert.deepEqual(r.tekrar,[]);
  assert.deepEqual(r.qeyriMueyyen,["youtube"]);
  assert.match(a.jurnal.at(-1),/fayl.*tanınmayan cavab/);
});
