"use strict";
const test = require("node:test"), assert = require("node:assert/strict");
const fs = require("node:fs"), path = require("node:path"), os = require("node:os");
const v = ad=>require("../.github/scripts/v2/"+ad+".cjs");
const B=v("boru"), H=v("hal"), C=v("catdir"), M=v("montaj"), R=v("ritm");
const now=Date.parse("2026-12-26T08:00:00Z");
const az=(id,title,yas)=>({id,hash:id,title,m:"xeber",nov:"tg",_az:true,publishedAt:new Date(now-yas).toISOString()});
const a=az("tg-a/1","Bakıda metro stansiyası istifadəyə verildi",30000);
const b=az("tg-b/2","Şəkidə yeni körpünün inşası başa çatdı",110000);
const tick=()=>new Promise(resolve=>setImmediate(resolve));
function qur(t) {
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),"v2-paralel-"));
  const state=H.bos(), geden=[], log=[], qapilar=[];
  const env={VIDEO_V2_CANLI:"1",VIDEO_V2_MONTAJ:"1",VIDEO_META_REDAKSIYA:"1",VIDEO_AZ_BOLGU:"minimum",
    KINO_VIDEO:"0",TIKTOK:"0",VIDEO_SAHIB_BASLA:"2026-12-01T00:00:00Z",SAHIB_TELEGRAM:"55",TELEGRAM_BOT_TOKEN:"33:test"};
  const opts={dir,state,env,now,oyat:t.mock.fn(),log:s=>log.push(s),siyaset:()=>"",
    eman:{blokSebebi:()=>"",istisnaVar:()=>false},tekrar:{silinibOxu:()=>[],silinibTekrar:()=>""},
    fetch:async()=>{throw Error("şəbəkə bağlıdır");},topla:async()=>({namized:[],rss:[]}),
    qerarAl:async()=>[],bildir:async()=>true,
    paylas:async(file,x,{yalniz})=>{
      geden.push([x.id,fs.readFileSync(file,"utf8")]);
      return yalniz.map(net=>({net}));
    }};
  function hazir(k,x) {
    const yer=path.join(dir,k), file=path.join(yer,"video.mp4");
    fs.mkdirSync(yer,{recursive:true});
    fs.writeFileSync(file,x.id);
    const ilk=Date.parse(x.publishedAt), sec={...x};
    M.isler.set(k,{yer,id:x.id,ilk,msg:{hazir:{sec,ilk,iz:v("qaralama").iz(file),tEnd:now,endirme:0,montaj:0,tercume:0}}});
    return file;
  }
  const qapi=()=>{
    let ac;
    const gozle=new Promise(r=>{ac=r;});
    qapilar.push(ac);
    return {ac,gozle};
  };
  t.after(async()=>{
    qapilar.forEach(ac=>ac([]));
    await C.bitir();
    M.isler.clear();
    fs.rmSync(dir,{force:true,recursive:true});
  });
  return {state,opts,log,geden,hazir,qapi,dovr:()=>B.boru(opts)};
}

test("botun gecikən qərarı iki hazır xəbəri saxlamır, bir oyanışda əvvəl vaxtı az olan gedir",async t=>{
  const {state,opts,geden,hazir,qapi,dovr,log}=qur(t), q=qapi();
  opts.qerarAl=t.mock.fn(()=>q.gozle);
  hazir("xeber",a);
  hazir("xeber2",b);
  const ilk=dovr();
  await tick();
  assert.deepEqual(geden,[[b.id,b.id],[a.id,a.id]],log.join("\n"));
  await dovr();
  assert.equal(opts.qerarAl.mock.callCount(),1);
  q.ac([]);
  await ilk;
  await C.bitir();
  assert.equal(state.posted.length,2);
  assert.ok(state.posted.every(p=>!p.proses && p.nets.includes("youtube")));
  for (const n of ["instagram","facebook"])
    assert.deepEqual(state.posted.filter(p=>p.nets.includes(n)).map(p=>p.id),[b.id]);
  assert.equal(M.isler.size,0);
});

test("önbaxışın yüklənməsi öz faylını qoruyur, digər xəbər gedir, çıxış isə hər ikisini gözləyir",async t=>{
  const {state,opts,geden,hazir,qapi,dovr}=qur(t), q=qapi();
  const adi={...a,id:"baxis",hash:"maraq",_az:false,m:"maraqli",title:"Dünyanın ən hündür binası işıqlandırıldı"};
  const file=hazir("baxis",adi);
  opts.tesdiq=t.mock.fn(()=>q.gozle);
  const bir=dovr();
  await tick();
  assert.equal(opts.tesdiq.mock.callCount(),1);
  hazir("xeber",a);
  await dovr();
  await tick();
  assert.deepEqual(geden,[[a.id,a.id]]);
  assert.equal(fs.readFileSync(file,"utf8"),adi.id);
  assert.equal(opts.tesdiq.mock.callCount(),1);
  let bitdi=false;
  const son=C.bitir().then(()=>{bitdi=true;});
  await tick();
  assert.equal(bitdi,false);
  q.ac(77);
  await Promise.all([son,bir]);
  assert.deepEqual(state.gozle.map(x=>[x.id,x.mesaj]),[[adi.id,77]]);
  assert.equal(M.isler.size,0);
});

test("kino, hava və bot xətaları yalnız öz işinə aiddir, növbəti dövrədə yenidən baxılır",async t=>{
  const {opts,geden,hazir,dovr,log}=qur(t);
  const xeta=()=>{throw Error("məxfi");};
  t.mock.method(v("sahne"),"namized",xeta);
  opts.havaNovbe=xeta;
  opts.qerarAl=t.mock.fn(xeta);
  hazir("xeber",a);
  await dovr();
  await C.bitir();
  assert.deepEqual(geden,[[a.id,a.id]]);
  for (const ad of ["kino","hava","tesdiq"]) assert.ok(log.some(s=>s.startsWith("v2 "+ad+":")));
  assert.doesNotMatch(log.join(" "),/məxfi/);
  await dovr();
  await C.bitir();
  assert.equal(opts.qerarAl.mock.callCount(),2);
});

test("şəxsi hesabların boş yeri olmayanda onun montajı saxlanır, xəbər açıq hesaba gedir",async t=>{
  const {geden,hazir,dovr}=qur(t);
  const plan=R.plan;
  t.mock.method(R,"plan",(...args)=>({...plan(...args),sahib:[]}));
  hazir("sahib",{...b,sahib:true,nov:"sahib"});
  hazir("xeber",a);
  await dovr();
  await C.bitir();
  assert.deepEqual(geden,[[a.id,a.id]]);
  assert.equal(M.isler.get("sahib").id,b.id);
});

test("şəxsi montaj arxiv axtarışını saxlamır, hazır səhnə şəxsi işi qabaqlamır",async t=>{
  const {opts,geden,hazir,dovr}=qur(t);
  opts.env.KINO_VIDEO="1";
  const plan=R.plan;
  t.mock.method(R,"plan",(...args)=>({...plan(...args),sahib:[]}));
  const axtar=t.mock.method(v("sahne"),"namized",()=>({id:"film-1",kino:true,film:"Qatarda",m:"kino"}));
  const montaj=t.mock.method(M,"hazirla");
  hazir("sahib",{...b,sahib:true,nov:"sahib"});
  hazir("xeber",a);
  await dovr();
  await C.bitir();
  assert.equal(axtar.mock.callCount(),1);
  assert.ok(montaj.mock.callCount()>0);
  assert.ok(montaj.mock.calls.every(c=>!c.arguments[0].some(x=>x.kino)));
  assert.equal(M.isler.get("sahib").id,b.id);
  assert.deepEqual(geden,[[a.id,a.id]]);
});

test("paralel nəticələrin eyni faylı iki dəfə dərc edilmir, uğursuz rezerv digərini saxlamır",async t=>{
  for (const eyni of [true,false]) {
    const {opts,state,geden,hazir,dovr}=qur(t);
    hazir("xeber",a);
    hazir("xeber2",eyni ? {...b,hash:a.hash} : b);
    if (!eyni) opts.rezerv=async(s,x,o)=>{
      if (x.id===b.id) throw Error("yazılmadı");
      return H.rezerv(s,x,o);
    };
    await dovr();
    await C.bitir();
    assert.deepEqual(geden.map(([id])=>id),[eyni ? b.id : a.id]);
    assert.equal(state.posted.length,1);
    assert.equal(M.isler.size,0);
  }
});

test("şəxsi əmr yoxlananda eyni fayl ona yol verir, fərqli xəbər gözləmir",async t=>{
  const {geden,hazir,qapi,dovr,state}=qur(t), q=qapi();
  t.mock.method(v("menbe"),"evvelPaylasilib",()=>q.gozle);
  hazir("sahib",{...a,id:"sahib-1",sahib:true,nov:"sahib",sahibBot:1});
  hazir("xeber",a);
  hazir("xeber2",b);
  await dovr();
  await tick();
  assert.deepEqual(geden.map(([id])=>id),[b.id]);
  assert.ok(M.isler.has("xeber"));
  q.ac(null);
  await C.bitir();
  await dovr();
  await C.bitir();
  assert.deepEqual(geden.map(([id])=>id),[b.id,"sahib-1"]);
  assert.equal(state.posted.filter(p=>p.hash===a.hash).length,1);
  assert.equal(M.isler.size,0);
});

test("başlıq yoxlanarkən geri götürülmüş şəxsi tapşırıq dərc edilmədən bağlanır",async t=>{
  const {geden,hazir,dovr,opts,qapi,state}=qur(t), q=qapi();
  const sexsi={...a,nov:"sahib",sahib:true,sahibBot:1,_sahibImzali:true,_budaq:true,gelib:new Date(now).toISOString()};
  const evvel=t.mock.method(v("menbe"),"evvelPaylasilib",()=>q.gozle);
  opts.topla=async()=>({namized:[{...sexsi}],rss:[]});
  hazir("sahib",sexsi);
  await dovr();
  await tick();
  assert.equal(evvel.mock.callCount(),1);
  opts.topla=async()=>({namized:[],rss:[]});
  await dovr();
  q.ac(null);
  await C.bitir();
  assert.deepEqual(geden,[]);
  assert.equal(state.posted.length,0);
  assert.ok(!state.baxildi?.[sexsi.id]);
});

test("rezervə çatmamış vaxtı bitən xəbəri jurnal qəbul etmir",async t=>{
  const {geden,hazir,dovr,opts,state,qapi}=qur(t), q=qapi();
  let vaxt=now;
  opts.saat=()=>vaxt;
  opts.rezerv=async(...args)=>{await q.gozle;return H.rezerv(...args);};
  hazir("xeber",a);
  await dovr();
  await tick();
  vaxt+=330000;
  q.ac();
  await C.bitir();
  assert.deepEqual(geden,[]);
  assert.equal(state.posted.length,0);
});

test("hazır səhnə Meta növbəsindəykən önbaxış üçün boş işçi işləyir",t=>{
  const {opts,hazir}=qur(t);
  hazir("kino",{id:"film",kino:true,film:"Sınaq",dil:"az"});
  const isler=[];
  M.hazirla([{id:"diger",m:"maraqli"}],{...opts,blok:true,baslat:()=>{
    const child=new (require("node:events").EventEmitter)();
    child.send=({x})=>isler.push(x.id);
    return child;
  }});
  assert.deepEqual(isler,["diger"]);
  assert.ok(M.kinoHazir());
});
