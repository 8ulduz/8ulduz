"use strict";
const test = require("node:test"), assert = require("node:assert/strict");
const fs = require("node:fs"), path = require("node:path"), os = require("node:os");
const v = n=>require("../.github/scripts/v2/"+n+".cjs");
const B=v("boru"), H=v("hal"), C=v("catdir"), M=v("montaj"), A=v("capraz"), MD=v("media");
const tick=()=>new Promise(r=>setImmediate(r));
function qur(t) {
  const now=Date.now(), dir=fs.mkdtempSync(path.join(os.tmpdir(),"8u-ayri-")), state=H.bos();
  const env={VIDEO_V2_CANLI:"1",VIDEO_V2_MONTAJ:"1",VIDEO_META_REDAKSIYA:"1",VIDEO_AZ_BOLGU:"minimum",
    VIDEO_SAHIB_BASLA:"2026-12-01T00:00:00Z",KINO_VIDEO:"0",TIKTOK:"0"};
  const post=[], qapilar=[], opts={env,state,dir,now,log(){},oyat(){},topla:async()=>({namized:[]}),
    siyaset:()=>"",eman:{blokSebebi:()=>"",istisnaVar:()=>false},tekrar:{silinibOxu:()=>[],silinibTekrar:()=>""},
    fetch:async()=>{throw Error("şəbəkə bağlıdır");},qerarAl:async()=>[],bildir:async()=>false,
    paylas:async(file,x,d)=>{post.push(x.id);return d.yalniz.map(net=>({net}));}};
  const qapi=()=>new Promise(r=>qapilar.push(r));
  function hazir(k,elave={}) {
    const yer=path.join(dir,k), out=path.join(yer,"video.mp4"), ilk=now-120000;
    fs.mkdirSync(yer,{recursive:true});
    fs.writeFileSync(out,k);
    const sec={id:k,title:"Bakıda yeni məktəb açıldı",hash:k,m:"xeber",nov:"tg",_az:true,
      publishedAt:new Date(ilk).toISOString(),...elave};
    M.isler.set(k,{yer,ilk,id:k,msg:{hazir:{sec,ilk,tEnd:now,iz:MD.hash(out),montaj:0,endirme:0,tercume:0}}});
    return sec;
  }
  t.after(async()=>{
    qapilar.forEach(r=>r(false));
    await C.bitir();
    M.isler.clear();
    fs.rmSync(dir,{recursive:true,force:true});
  });
  return {opts,now,state,dir,post,hazir,qapi,qapilar};
}
test("Xəbər həddi dolsa da şəxsi video açıq hesaba gedir, xəbər öz yerini saxlayır",async t=>{
  const {opts,state,post,hazir,now}=qur(t);
  for(let i=0;i<5;i++) state.posted.push({id:"az"+i,pay:"az",az:true,t:Math.floor(now/1000)-500-i,
    nets:["facebook","instagram","youtube"]});
  assert.equal(v("ritm").plan(state,now,opts.env).xeberYer,false);
  t.mock.method(v("menbe"),"evvelPaylasilib",async()=>null);
  hazir("sahib",{sahib:true,sahibBot:1,nov:"sahib"});
  hazir("xeber",{title:"Şəkidə yeni körpü tikildi"});
  await B.boru(opts);
  await C.bitir();
  assert.deepEqual(post,["sahib"]);
  assert.ok(M.isler.has("xeber"));
});
test("Gecikən arxiv oxunuşu yeni xəbəri saxlamır, ikinci oxunuş başlamır",async t=>{
  const {state,opts,now,post,qapi,qapilar,hazir}=qur(t);
  state.posted.push({id:"kohne",t:Math.floor(now/1000)-1200,pay:"az",nets:["facebook"]});
  const al=t.mock.method(A,"berpa",qapi);
  hazir("xeber");
  const bir=B.boru(opts);
  await tick();
  assert.deepEqual(post,["xeber"]);
  await B.boru(opts);
  assert.equal(al.mock.callCount(),1);
  qapilar[0](false);
  await bir;
});
test("R2 yazısı dərcdən əvvəl başlayır, gec cavab faylı və xəbəri saxlamır",async t=>{
  const {opts,post,qapi,qapilar,hazir,dir}=qur(t);
  t.mock.method(A,"saxlaUzaq",()=>{post.push("arxiv");return qapi();});
  hazir("xeber");
  await B.boru(opts);
  await tick();
  assert.deepEqual(post,["arxiv","xeber"]);
  assert.equal(fs.readFileSync(A.yol(dir,"xeber"),"utf8"),"xeber");
  qapilar[0]({ok:true});
});
test("Jurnal yazılarkən ləğv edilən sahib əmri dərcə çatmır",async t=>{
  const {opts,post,qapi,qapilar,hazir}=qur(t);
  const x=hazir("sahib",{sahib:true,nov:"sahib",sahibBot:1,_budaq:true,_sahibImzali:true,gelib:new Date(opts.now).toISOString()});
  t.mock.method(v("menbe"),"evvelPaylasilib",async()=>null);
  opts.rezerv=qapi;
  opts.topla=async()=>({namized:[{...x}]});
  await B.boru(opts);
  await tick();
  opts.topla=async()=>({namized:[]});
  await B.boru(opts);
  qapilar[0]({ok:true,yalniz:["instagram"]});
  await C.bitir();
  assert.deepEqual(post,[]);
});
test("Qalan hesabın dərc sorğusu qırıldıqda yeni cəhd avtomatik açılmır",async t=>{
  const {state,opts,dir,now}=qur(t);
  const p={id:"ilk",hash:"a".repeat(64),title:"Bakıda metro xətti istifadəyə verildi",nov:"tg",
    t:Math.floor(now/1000)-1500,pay:"az",nets:["facebook"]};
  state.posted.push(p);
  const file=path.join(dir,"a.mp4");
  fs.writeFileSync(file,"test");
  A.saxla(dir,p.id,file);
  p.caprazIz=MD.hash(file);
  opts.paylas=t.mock.fn(async()=>{throw Error("cavab itdi");});
  for(let i=0;i<2;i++) {await B.boru(opts);await C.bitir();}
  assert.equal(opts.paylas.mock.callCount(),1);
  assert.equal(state.posted.at(-1).proses,false);
  assert.ok(state.posted.at(-1).cehdVaxt.instagram);
});
test("Dəyişən mənbənin videosu montaja və paylaşım icazəsinə çatmır",async t=>{
  const {opts,dir,state,now}=qur(t);
  const r=await B.emal({_capraz:true,davam:true,id:"1",hash:"a".repeat(64),nov:"tg",m:"xeber",_az:true},
    {env:opts.env,state,dir,now,canli:true,log(){},opts:{endir:async()=>({ok:true}),probe:()=>({duration:10}),hash:()=>"b".repeat(64)}});
  assert.match(r.sebeb,/mənbə faylı dəyişib/);
});
test("Birinci gözləyən hesab fasilədə olanda o biri hesab hazır videonu alır",async t=>{
  const {opts,state,dir,now,post}=qur(t);
  state.fasileSon={instagram:now+120000};
  const file=path.join(dir,"sinaq.mp4");
  for (const [id,net] of [["ilk","facebook"],["son","instagram"]]) {
    fs.writeFileSync(file,id);
    A.saxla(dir,id,file);
    state.posted.push({id,caprazIz:MD.hash(file),hash:MD.hash(file),t:Math.floor(now/1000)-1500,
      title:id==="ilk" ? "Bakıda metro xətti açıldı" : "Şəkidə yeni körpünün inşası başa çatdı",nov:"tg",pay:"az",nets:[net]});
  }
  const al=t.mock.method(A,"berpa");
  await B.boru(opts);
  await C.bitir();
  assert.deepEqual(post,["son"]);
  assert.equal(al.mock.callCount(),1);
  assert.equal(al.mock.calls[0].arguments[1].id,"son");
});
test("Göndəriş nüsxəsi yazılmayanda qovluq qalmır, növbə bağlanır",async t=>{
  const {dir}=qur(t);
  assert.throws(()=>C.basla(path.join(dir,"yox.mp4"),()=>assert.fail(),()=>{}));
  assert.deepEqual(fs.readdirSync(dir),[]);
  C.izle(Promise.reject(Error("arxiv cavab vermədi")));
  await C.bitir();
  await tick();
});
