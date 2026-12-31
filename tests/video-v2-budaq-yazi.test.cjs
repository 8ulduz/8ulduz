"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const D = require("../.github/scripts/v2/demon.cjs");
const K = require("../.github/scripts/v2/kecid.cjs");
const H = require("../.github/scripts/v2/hal.cjs");
const T = require("../.github/scripts/v2/tesdiq.cjs");
const env = { GITHUB_ACTIONS:"true", GITHUB_TOKEN:"test", GITHUB_RUN_ID:"31" };
const cavab = (status, j = {}) => ({ok:status >= 200 && status < 300, status, json:async()=>j});
const metn = o => Buffer.from(JSON.parse(o.body).content,"base64").toString();
const sonra = () => new Promise(r=>setImmediate(r));
function gozle() {
  let burax;
  const is = new Promise(r=>{burax=r;});
  return {is,burax};
}

test("İlk oxu gecikəndə jurnal təkrarlanmır, yazı zamanı gələn 20 qərar bir sorğuda saxlanır",async()=>{
  const ilk=gozle(), yaz=gozle(), basla=gozle(), puts=[];
  let oxu=0;
  const f=async (url,o)=>{
    if (url.includes("/git/ref/")) return cavab(200);
    if (o.method!=="PUT") {
      if (++oxu===1) await ilk.is;
      return cavab(200,{sha:"a",content:Buffer.from("v2 post: əvvəl\n").toString("base64")});
    }
    puts.push(metn(o));
    if (puts.length===1) { basla.burax(); await yaz.is; }
    return cavab(200);
  };
  const task=[D.durumYaz(env,"v2 canli: bir",f)];
  await sonra();
  task.push(D.durumYaz(env,"v2 canli: iki",f));
  ilk.burax();
  await basla.is;
  for(let i=0;i<20;i++) task.push(D.durumYaz(env,"v2 tesdiq: qərar-"+i,f));
  yaz.burax();
  assert.ok((await Promise.all(task)).every(r=>r.ok));
  assert.equal(puts.length,2);
  assert.equal(oxu,3);
  assert.equal(puts[1].split("əvvəl").length,2);
  assert.match(puts[0],/bir\nv2 canli: iki/);
  assert.equal(puts[1].split("qərar-").length,21);
});

test("Jurnal oxunmayanda köhnə vəziyyət silinmir və eyni qrup dərhal bərpa olunur", async()=>{
  const e={...env,GITHUB_RUN_ID:"32"};
  let kes=true, put="";
  const f=async (url,o)=>{
    if (kes) return cavab(503);
    if (o.method==="PUT") put=metn(o);
    return cavab(200,{sha:"a",content:Buffer.from("v2 az: əvvəl\n").toString("base64")});
  };
  assert.equal((await D.durumYaz(e,"v2 az: bir",f)).ok,false);
  assert.equal(put,"");
  kes=false;
  assert.equal((await D.durumYaz(e,"v2 az: iki",f)).ok,true);
  assert.equal(put,"v2 az: əvvəl\nv2 az: bir\nv2 az: iki\n");
});

test("Vəziyyət, kilid və imzalı qərar eyni budağa paralel PUT açmır, oxular davam edir",async()=>{
  const e={...env,GITHUB_RUN_ID:"33"};
  const ilk=gozle(), basla=gozle(), puts=[];
  let aktiv=0, max=0, oxu=0;
  const f=async(url,o)=>{
    if(o.method!=="PUT") {
      oxu++;
      if(url.includes("/git/ref/")) return cavab(200);
      return cavab(404);
    }
    puts.push(url);
    max=Math.max(max,++aktiv);
    if (puts.length===1) { basla.burax(); await ilk.is; }
    await sonra(); aktiv--;
    return cavab(201);
  };
  const d=D.durumYaz(e,"v2 post: sınaq",f);
  await basla.is;
  const n=oxu;
  const h=H.hazir(H.bos(),e,f,Date.now());
  const q=T.qerarYaz(e,{qerar:"tesdiq",token:"a".repeat(12),imza:"b".repeat(64),mesaj:1},f);
  await sonra();
  assert.equal(oxu,n+2);
  ilk.burax();
  assert.deepEqual(await Promise.all([d.then(x=>x.ok),h.then(x=>x.ok),q]),[true,true,true]);
  assert.equal(max,1);
  assert.equal(puts.length,3);
});

test("Başqa yazı bitənədək vaxtı keçən rezerv jurnala düşmür, xəta növbəni tutmur",async()=>{
  const ilk=gozle();
  const blok=K.budaqYaz("8ulduz/8ulduz",async()=>{await ilk.is; throw Error("sınaq");});
  const yoxla=assert.rejects(blok,/sınaq/);
  const state=H.bos();
  let kecdi=false, puts=0, yox=0;
  const r=H.rezerv(state,{id:"bir",sahib:true,hash:"hash-bir",title:"Yol kənarında dayanmış motosiklet"},{
    env,now:Date.now(),yoxla:()=>{yox++;return kecdi?"vaxt bitdi":"";},
    fetch:async (_,o)=>{if(o.method==="PUT")puts++;return cavab(404);}
  });
  await sonra();
  assert.equal(yox,1);
  kecdi=true; ilk.burax(); await yoxla;
  assert.deepEqual(await r,{ok:false,sebeb:"vaxt bitdi"});
  assert.equal(puts,0);
  assert.deepEqual(state,H.bos());
});

test("Növbəti xidmət üçün sorğunun vaxt həddi var",async()=>{
  const v=await D.novbeti(env,async(_,o)=>{
    assert.ok(o.signal instanceof AbortSignal);
    return cavab(204);
  });
  assert.ok(v.ok);
});

test("Naməlum iş vəziyyəti və başqa işçinin cavabı kilidi açmır",async()=>{
  for(const j of [{status:"waiting"},{status:"unknown"},{status:"completed",id:9}])
    assert.equal(await H.runBitib(env,async()=>cavab(200,j),"8"),false);
  assert.equal(await H.runBitib(env,async()=>cavab(200,{status:"completed",id:8}),"8"),true);
});

test("Zədələnmiş hesab siyahısını boş sayıb onun üzərinə yazmır",async()=>{
  for(const bad of [{nets:"instagram"},{hedefler:{}}]){
    let say=0;
    const f=async(_,o)=>{
      if (o.method==="PUT") say++;
      const content=Buffer.from(JSON.stringify({posted:[{id:"a",t:1,...bad}]})).toString("base64");
      return cavab(200,{sha:"a",content});
    };
    assert.equal((await H.hazir(H.bos(),env,f,Date.now())).ok,false);
    assert.equal(say,0);
  }
});

test("Köhnə cəhd yerli bağlanır, yavaş jurnalı yalnız çıxış gözləyir",async()=>{
  const wait=gozle(),started=gozle(),now=Date.now(),state=H.bos();
  const p={id:"kohne",proses:true,t:Math.floor(now/1000)-3600,nets:[],hedefler:["facebook"]};
  state.posted.push(p);
  let puts=0,secildi=false;
  const f=async(_,o)=>{
    if (o.method==="PUT") {
      if (++puts===2) {started.burax();await wait.is;}
      return cavab(200);
    }
    return cavab(200,{sha:"a",content:Buffer.from(JSON.stringify(H.bos())).toString("base64")});
  };
  const testIs=D.birDovr({state,now,env:{...env,VIDEO_V2_MONTAJ:"1"},log(){},oyat(){},fetch:f,
    boruFn:async()=>{secildi=true;return {quru:true};}});
  await started.is;
  let baglandi=false;
  const son=require("../.github/scripts/v2/catdir.cjs").bitir().then(()=>{baglandi=true;});
  await sonra();
  try {
    assert.equal(p.proses,false);
    assert.equal(secildi,true);
    assert.equal(baglandi,false);
  } finally {wait.burax();await Promise.all([son,testIs]);}
  assert.equal(baglandi,true);
});
