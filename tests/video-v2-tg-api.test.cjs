"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const fs=require("node:fs"),os=require("node:os"),path=require("node:path");
const A=require("../.github/scripts/v2/tg-api.cjs"),M=require("../.github/scripts/v2/menbe.cjs"),MD=require("../.github/scripts/v2/media.cjs");
const env={TELEGRAM_API_ID:"12345",TELEGRAM_API_HASH:"a".repeat(32),TELEGRAM_BOT_TOKEN:"sinaq",FB_PAGE_TOKEN:"gizli"};
const now=Date.parse("2026-12-25T10:00:00Z");
const m={ad:"Oxu.az",kanal:"oxuaze",sayt:"https://oxu.az/"};
const p={post:"oxuaze/123",kanal:"oxuaze",id:"123",video:"",fwd:null,dur:42,text:"Bakıda yeni yol açılıb",at:now-20000,link:"https://t.me/oxuaze/123"};

test("faylı görünməyən video yalnız açarlar olanda və öz postu üçün namizəd olur",()=>{
  A._sifirla();
  assert.equal(M.tgAday(p,m),null);
  assert.equal(M.tgAday(p,m,{...env,TELEGRAM_API_HASH:""}),null);
  const x=M.tgAday(p,m,env);
  assert.equal(x.id,"tg-oxuaze/123");
  assert.equal(M.urlOlur(x.url,x),true);
  assert.equal(M.urlOlur(x.url),false,"sahibsiz t.me ünvanı fayl deyil");
  for (const k of [{fwd:{ad:"yad"}},{dur:0},{dur:301},{text:""},{link:"https://t.me/oxuaze"}]) assert.equal(M.tgAday({...p,...k},m,env),null);
  for (const k of [{id:"tg-oxuaze/124"},{sahib:true},{nov:"rss"},{link:"https://t.me/yad/123"}]) assert.equal(M.urlOlur(x.url,{...x,...k}),false);
  const aciq="https://cdn4.telesco.pe/file/a.mp4?token=b";
  const y=M.tgAday({...p,video:aciq},m,env);
  assert.equal(y.url,aciq);
  assert.equal(y._tgApi,undefined);
});

test("fayl alınır, dəyişdirilən fayl qəbul olunmur, başqa açarlar alt prosesə keçmir",async t=>{
  A._sifirla();
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),"v2-tg-api-"));
  t.after(()=>{A._sifirla();fs.rmSync(dir,{recursive:true,force:true});});
  const x=M.tgAday(p,m,env);let gelen;
  const icra=async(arg,e)=>{gelen={arg,e};fs.writeFileSync(arg[2],Buffer.alloc(1024*1024+7,42));return {ok:true};};
  const r=await A.hazirla(x,{env,dir,icra});
  assert.equal(r.ok,true);
  assert.deepEqual(gelen.arg.slice(0,2),["oxuaze","123"]);
  assert.equal(gelen.e.FB_PAGE_TOKEN,undefined);
  const dest=path.join(dir,"in.mp4");
  assert.equal(A.gotur({...r.x,_tgApiHash:"0"},dir,dest).ok,false);
  assert.equal(A.gotur(r.x,dir,dest).ok,true);
  assert.equal(MD.hash(dest),r.x._tgApiHash);
  assert.equal((await A.hazirla(x,{env,dir,icra,qalan:()=>0})).ok,false);
});

test("Telegram gözlə deyəndə yol bağlanır, vaxtı bitəndə açılır",async t=>{
  A._sifirla();t.after(()=>A._sifirla());
  let vaxt=Date.now(),say=0;
  const opts={env,dir:os.tmpdir(),now:()=>vaxt,icra:async()=>{say++;return {sebeb:"Telegram: FloodWaitError",gozle:120};}};
  const x=M.tgAday(p,m,env);
  assert.equal((await A.hazirla(x,opts)).ok,false);
  assert.equal((await A.hazirla(x,opts)).sebeb,"Telegram fasilədədir");
  assert.equal(say,1);
  assert.equal(M.tgAday(p,m,env),null);
  vaxt+=121000;
  assert.equal(A.hazir(env,vaxt),true);
});

test("Telegram-dan alınan postun vaxtı tutuşdurulur, digər mənbənin erkən vaxtı saxlanır",async t=>{
  A._sifirla();
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),"v2-tg-vaxt-"));
  t.after(()=>{A._sifirla();fs.rmSync(dir,{recursive:true,force:true});});
  const ilk=new Date(p.at-15000).toISOString(),x={...M.tgAday(p,m,env),publishedAt:ilk};
  const yoxla=at=>A.hazirla(x,{env,dir,icra:async arg=>{fs.writeFileSync(arg[2],"video");return {ok:true,at};}});
  const r=await yoxla(p.at);
  assert.equal(r.ok,true);
  assert.equal(r.x.publishedAt,ilk);
  assert.equal((await yoxla(p.at+60000)).ok,false);
  assert.equal(fs.existsSync(path.join(dir,"tg-api.mp4")),false);
  const {gizle}=require("../.github/scripts/v2/log.cjs");
  assert.equal(gizle(env.TELEGRAM_API_HASH,env),"***");
});

test("Təzə xəbər arxiv yükləməsini dayandırır, eyni sessiya paralel açılmır",async t=>{
  A._sifirla();
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),"tg-sira-")), x=M.tgAday(p,m,env),s=[];
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const arxiv=A.arxiv(x,{env,dir,icra:(_a,_e,_t,signal)=>new Promise(r=>{
    s.push("arxiv");
    signal.addEventListener("abort",()=>setImmediate(()=>{s.push("bitdi");r({ok:false});}));
  })});
  await new Promise(r=>setImmediate(r));
  const xeber=A.hazirla(x,{env,dir,icra:async args=>{
    s.push("xəbər");fs.writeFileSync(args[2],"sınaq");return {ok:true,at:p.at};
  }});
  assert.equal((await arxiv).ok,false);
  assert.equal((await xeber).ok,true);
  assert.deepEqual(s,["arxiv","bitdi","xəbər"]);
});

test("Telegramın iri giriş vaxtı montajı sıxışdırmır, yarımçıq fayl qalmır",async t=>{
  A._sifirla();
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),"v2-tg-iri-"));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const x=M.tgAday(p,m,env);
  for(const [qal,gozle] of [[550000,120000],[255000,75000],[150000,60000],[35000,35000]]) {
    const r=await A.hazirla(x,{env,dir,qalan:()=>qal,icra:async(arg,e,vaxt)=>{
      assert.equal(vaxt,gozle);
      fs.writeFileSync(arg[2],"yarımçıq");
      return {sebeb:"vaxt bitdi"};
    }});
    assert.equal(r.ok,false);
    assert.equal(fs.existsSync(path.join(dir,"tg-api.mp4")),false);
  }
});
