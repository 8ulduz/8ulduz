"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const path=require("node:path"),os=require("node:os"),fs=require("node:fs");
const TG=require("../.github/scripts/v2/tg-api.cjs");
const env={TELEGRAM_API_ID:"123",TELEGRAM_API_HASH:"b".repeat(32),TELEGRAM_BOT_TOKEN:"456:test",
  GITHUB_TOKEN:"gizli",SAHIB_TELEGRAM:"gizli",RUNNER_TEMP:os.tmpdir()};
const now=Date.parse("2026-12-31T07:00:00Z");
const r={ok:true,id:"5432",kanal:"@sekkizulduz_az",chat:"-1007777777",t:now-10000,video:true,fwd:false,
  text:"Bakıda yeni məktəb açılıb\n\nTam izah",file:"istifadə edilməsin"};

test("Yalnız kanalın seçilmiş videosu üçün mətn və vaxt qaytarılır",async()=>{
  let args,key,ms;
  const icra=async(a,e,v)=>{args=a;key=e;ms=v;return r;};
  const out=await TG.qebz("5432",{env,icra,now:()=>now});
  assert.deepEqual(args,["--qebz","5432"]);
  assert.deepEqual(out,{id:r.id,t:r.t,text:r.text});
  assert.ok(ms>0 && ms<=5000);
  assert.equal(key.TELEGRAM_API_SESSIYA,path.join(os.tmpdir(),"8u-tg-giris"));
  assert.equal(key.GITHUB_TOKEN,undefined);
  assert.equal(key.SAHIB_TELEGRAM,undefined);
  assert.deepEqual(await TG.qebz(5432,{env:{...env,TELEGRAM_CHAT:r.chat},icra,now}),out);
  assert.equal(await TG.qebz(5432,{env:{...env,TELEGRAM_CHAT:"-100123456"},icra,now}),null);
});
test("Kanal adı, yol və yanlış nömrələr alt prosesə çatmır, yad və ya natamam cavab qəbz deyil",async()=>{
  let say=0;
  const icra=async()=>{say++;return r;};
  for(const id of ["0","01",1.2,"12/x","12;ls","2147483648","5432\n","@sekkizulduz_az/5432",["5432"],null])
    assert.equal(await TG.qebz(id,{env,icra}),null);
  assert.equal(await TG.qebz(r.id,{env:{...env,TELEGRAM_CHAT:"@yad"},icra}),null);
  assert.equal(await TG.qebz(r.id,{env:{},icra}),null);
  assert.equal(say,0);
  for(const bad of [{ok:false},{video:false},{fwd:true},{id:"2"},{kanal:"@yad"},{t:now+5},{t:0},{text:"  "},{text:123}])
    assert.equal(await TG.qebz(r.id,{env,icra:async()=>({...r,...bad}),now}),null);
  assert.equal(await TG.qebz(r.id,{env,icra:async()=>{throw Error("gizli");}}),null);
});
test("Fayl üstünlük alır, sessiya iki prosesdə eyni vaxtda açılmır",async t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),"v2-tg-qebz-"));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const link="https://t.me/oxuaze/33",x={nov:"tg",id:"tg-oxuaze/33",link,url:link,_tgApi:true};
  const addim=[];
  let basla,bitir;
  const basladi=new Promise(resolve=>{basla=resolve;});
  const son=new Promise(resolve=>{bitir=resolve;});
  const q=TG.qebz(r.id,{env,icra:async(a,e,v,signal)=>{
    addim.push("oxu");
    basla();
    await new Promise(resolve=>signal.addEventListener("abort",resolve,{once:true}));
    await new Promise(resolve=>setImmediate(resolve));
    addim.push("bağlandı");
    return r;
  }});
  await basladi;
  const al=TG.hazirla(x,{env,dir,icra:async a=>{
    addim.push("fayl");
    await son;
    fs.writeFileSync(a[2],"video");
    return {ok:true};
  }});
  assert.equal(await q,null);
  await new Promise(resolve=>setImmediate(resolve));
  const yeni=await TG.qebz(r.id,{env,icra:async()=>{addim.push("artıq");return r;}});
  bitir();
  assert.equal(yeni,null);
  assert.equal((await al).ok,true);
  assert.deepEqual(addim,["oxu","bağlandı","fayl"]);
});
test("API-nin gözləmə göstərişi eyni sessiyanın işlərində qorunur",async t=>{
  t.after(TG._sifirla);
  assert.equal(await TG.qebz(r.id,{env,icra:async()=>({gozle:30}),now}),null);
  assert.equal(TG.hazir(env,now+29999),false);
  assert.equal(TG.hazir(env,now+30000),true);
});
