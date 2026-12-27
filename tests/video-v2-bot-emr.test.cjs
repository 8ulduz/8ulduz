"use strict";
const test = require("node:test"), a = require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path"),os=require("node:os");
const v = n=>require("../.github/scripts/v2/"+n+".cjs");
const N=v("novbe"), H=v("hal"), D=v("duyme"), T=v("tesdiq"), R=v("ritm");
const env={TELEGRAM_BOT_TOKEN:"33:test",SAHIB_TELEGRAM:"55",GH_TOKEN:"test"};
const x={id:"tg-numune/321",title:"Bakıda küçələrin birində sərgi açıldı",_az:false,nov:"tg",m:"xeber",
  url:"https://video.twimg.com/test.mp4",source:"Nümunə",hash:"menbe",ortukYoxlanib:true,blokYoxlanib:true};
async function numune(t) {
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),"v2-emr-")),file=path.join(dir,"in.mp4");
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  fs.writeFileSync(file,"ilkin video");
  const now=Date.now()+3000, state=H.bos(), isler=[], bildiris=[], al=[];
  const qerar=[];
  const bas=async (n=44,red=false)=>{
    const q={data:(red?"v2r:":"v2t:")+T.tokenOf(x.id),from:{id:55},message:{
      chat:{id:55,type:"private"},message_id:n,from:{is_bot:true,id:33},date:Math.floor((now-30*3600e3)/1000),
      caption:T.metn(x,now,true),video:{file_id:"tg",file_unique_id:"uniq",duration:16,file_size:100}}};
    a.ok(await D.gonder(q,env,async (_,o)=>{qerar.push(JSON.parse(JSON.parse(o.body).inputs.qerar));return {ok:true};}));
  };
  await bas();
  const ctx={env,dir,state,now,log:()=>{},f:async()=>{throw Error("şəbəkə yoxdur");},siyaset:()=>"",
    VE:{blokSebebi:()=>"",istisnaVar:()=>false},VTK:{silinibTekrar:()=>""},
    sahibNetice:async (_,r)=>bildiris.push(r),opts:{
      bildir:async (_,s)=>bildiris.push(s),qerarAl:async()=>qerar,
      sonYoxla:async()=>"",
      tesdiqFayl:async (data,o)=>{al.push(data.file_id);fs.copyFileSync(file,o.file);return {ok:true,hash:v("qaralama").iz(o.file)};},
      paylas:async (f,y,d)=>{
        a.equal(y.sahib,true); a.equal(y.title,x.title); a.equal(fs.readFileSync(f,"utf8"),"ilkin video");
        a.ok(v("son-kadr").temiz(y,f));
        isler.push(d.yalniz);return d.yalniz.map(net=>({net}));
      }
    }};
  return {dir,file,now,state,isler,bildiris,al,bas,qerar,ctx};
}
test("köhnə bayraqlı önbaxış təkrar yoxlanır, mənbə yazısı və ya dəyişmiş fayl təsdiqdən keçmir",async t=>{
  for (const hal of ["yazı","fayl"]) {
    const {ctx,dir,file,state,now,isler,bildiris}=await numune(t);
    N.paket(state,env,dir,file,x,44,now-60000);
    let say=0;
    ctx.opts.sonYoxla=async (f,{qaliq})=>{
      say++;
      if (hal==="yazı") { qaliq([]); return "mənbənin loqosu və ya yazısı montajda qalıb"; }
      fs.writeFileSync(f,"fərqli video");
      return "";
    };
    await N.isle(ctx);
    a.equal(say,1); a.deepEqual(isler,[]); a.equal(state.posted.length,0);
    if (hal==="yazı") {
      a.match(bildiris[0],/Mənbənin loqosu/);
      a.equal(state.gozle.length,1); // tapşırıq itmir
      a.ok(Object.values(state.botEmr)[0].sonra>now);
    }
  }
});
test("köhnə önbaxışda yeni imzalı qərar beş hesaba bir dəfə çatır, montaj təkrarlanmır",async t=>{
  // İki saat əvvəlki dörd paylaşım eyni Bakı günündə olmalıdır.
  // Gecə yarısını keçən sayğac ayrıca yoxlanır.
  t.mock.timers.enable({apis:["Date"],now:Date.parse("2026-12-15T12:00:00+04:00")});
  const {dir,file,now,state,isler,bildiris,al,bas,ctx}=await numune(t);
  N.paket(state,env,dir,file,x,44,now-30*3600e3);
  for(let i=0;i<4;i++) H.qeydPost(state,{id:"old"+i,tesdiqli:true},now-2*3600e3,["facebook","instagram"]);
  await N.isle({...ctx,ustun:true,sahibGozleyir:true});
  a.equal(isler.length,0);
  await N.isle({...ctx,ustun:true});
  a.deepEqual(isler,[["facebook","instagram","youtube","tiktok","telegram"]]);
  a.equal(bildiris[0].tam,true);
  // Dörd digər yeri tutmuş redaksiya blokuna şəxsi təsdiq əlavə edilmir.
  for (const net of ["instagram","facebook"]) {
    const h=R.hesab(state,net,now);
    a.equal(h.tesdiq,4);
    a.equal(h.say,1);
    a.deepEqual(h.gunluk,{az:0,diger:4,tesdiq:1,sahib:0});
  }
  a.equal(state.gozle.length,0);
  await bas();
  await N.isle({...ctx,now:now+40000});
  a.equal(isler.length,1);
  a.ok(al.length<=1);
});
test("önbaxış yerindədirsə Telegram-dan fayl alınmır, dolu hesaba ayrıca çatır",async t=>{
  const {dir,file,now,state,isler,al,ctx}=await numune(t);
  N.paket(state,env,dir,file,x,44,now-60000);
  state.fasileSon={facebook:now+60000};
  await N.isle(ctx);
  a.equal(al.length,0);
  a.deepEqual(isler,[["instagram","youtube","tiktok","telegram"]]);
  a.deepEqual(state.gozle[0].tekrar,["facebook"]);
  a.equal(R.hesab(state,"facebook",now).gunluk.tesdiq,0);
  await N.isle({...ctx,now:now+61000});
  a.deepEqual(isler[1],["facebook"]);
  for(const net of ["facebook","instagram"]) {
    const h=R.hesab(state,net,now+61000);
    a.deepEqual([h.az,h.tesdiq,h.gunluk.tesdiq],[0,0,1]);
  }
  a.equal(state.gozle.length,0);
});
test("hazır şəxsi paket qərar sorğusunu gözləmir, gözləyərkən qoyulan ümumi blok isə qorunur",async t=>{
  const {dir,file,now,state,isler,ctx}=await numune(t);
  N.paket(state,env,dir,file,x,44,now-60000);
  state.fasileSon={facebook:now+60000};
  await N.isle(ctx);
  a.deepEqual(state.gozle[0].tekrar,["facebook"]);
  let ac;
  const qerar=new Promise(r=>{ac=r;});
  const opts={...ctx.opts,now:now+61000,qerarAl:t.mock.fn(()=>qerar)};
  const plan={...ctx,opts,now:opts.now,env:{...ctx.env,VIDEO_V2_MONTAJ:"1"}};
  N.izle(plan);
  try {
    await new Promise(r=>setImmediate(r));
    a.deepEqual(isler[1],["facebook"]);
    a.equal(state.gozle.length,0);
    N.izle({...plan,fasilə:"ümumi blok"});
    a.equal(opts.qerarAl.mock.callCount(),1);
  } finally { ac([]); await v("catdir").bitir(); }
  a.equal(isler.length,2);
});
test("bot faylı yoxlanarkən tətbiq edilmiş blok rezervə imkan vermir",async t=>{
  const {now,state,isler,ctx}=await numune(t);
  let ac;
  const gozle=new Promise(r=>{ac=r;});
  const opts={...ctx.opts,now,sonYoxla:t.mock.fn(()=>gozle)};
  const plan={...ctx,opts,env:{...ctx.env,VIDEO_V2_MONTAJ:"1"}};
  N.izle(plan);
  try {
    await new Promise(r=>setImmediate(r));
    a.equal(opts.sonYoxla.mock.callCount(),1);
    N.izle({...plan,fasilə:"ümumi blok"});
  } finally { ac(""); await v("catdir").bitir(); }
  a.deepEqual([isler.length,state.posted.length],[0,0]);
});
test("keş boşdursa Telegram-dakı hazır video bərpa olunur, yenidən başlayanda ikinci dəfə getmir",async t=>{
  const {ctx,isler,al,state,now}=await numune(t);
  // İtmiş keşdə mənbə obyekti yoxdur. Həqiqi qaydanı işlədərək
  // Bakı barədə başlığın xarici xəbər sayılmadığını yoxla.
  ctx.siyaset=v("boru").siyasetVarsayilan();
  a.ok(ctx.siyaset({id:"evvel",title:x.title,text:x.title}));
  await N.isle(ctx);
  a.deepEqual(al,["tg"]);
  a.equal(isler[0].length,5);
  const berpa=H.birlesdir(H.bos(),JSON.parse(JSON.stringify(state)));
  await N.isle({...ctx,state:berpa,now:now+90000});
  a.equal(isler.length,1);
});
test("rədd, köhnə imza, yanlış fayl, artıq göndərilmiş və silinmiş video keçmir",async t=>{
  for(const hal of ["rədd","imza","köhnə","fayl","dərc","silinib","təhlükəsizlik"]) {
    const {ctx,isler,bas,qerar,state,file,dir,now}=await numune(t);
    if(hal==="rədd") await bas(44,true);
    if(hal==="imza") qerar[0].mesaj++;
    if(hal==="köhnə") {delete qerar[0].emr;qerar[0].imza=D.imza(env.TELEGRAM_BOT_TOKEN,qerar[0]);}
    if(hal==="fayl") {
      const g=N.paket(state,env,dir,file,x,44,now-3600e3);
      fs.unlinkSync(path.join(dir,g.iz+".enc"));
      fs.writeFileSync(file,"başqa video");
    }
    if(hal==="dərc") H.qeydPost(state,{...x,id:"tg-numune-321"},now-2*3600e3,["instagram"]);
    if(hal==="silinib") ctx.VTK.silinibTekrar=()=>"silinib";
    if(hal==="təhlükəsizlik")ctx.VE.blokSebebi=()=>"blok";
    await N.isle(ctx);
    a.deepEqual(isler,[],hal);
  }
});
test("eyni hesabda işləyən sorğu kəsilmir, sonrakı şəxsi tapşırıqlar bütün gözləyənlərdən əvvəldir",async()=>{
  const C=v("catdir"), s=[];
  let bitir;
  const bas=C.hesab("instagram",{},()=>new Promise(r=>{bitir=r;}));
  await Promise.resolve();
  const list=[false,false,true,true].map((sahib,i)=>C.hesab("instagram",{sahib},()=>s.push(i)));
  bitir(); await Promise.all([bas,...list]);
  a.deepEqual(s,[2,3,0,1]);
});
test("şəxsi montaj gedərkən əvvəlki hazır redaksiya işi onun yerini tutmur",t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),"oncelik-")),m=v("montaj"),jobs={};
  t.after(()=>fs.rmSync(dir,{force:true,recursive:true}));
  const ayar={now:Date.now(),dir,env:{},state:H.bos(),log:()=>{},baslat:()=>{
    const child=new (require("node:events").EventEmitter)();
    child.send=({x})=>jobs[x.id]=()=>child.emit("message",{hazir:{sec:x}});return child;
  }};
  m.hazirla([x],ayar); jobs[x.id]();
  const s={id:"men",nov:"sahib",sahib:true};
  a.equal(m.hazirla([s],ayar),null);
  a.equal(m.sahibGedir(),true);
  a.equal(m.hazirla([],ayar),null);
  jobs.men();
  a.equal(m.hazirla([],ayar).sec.id,s.id);
  a.equal(m.hazirla([],ayar).sec.id,x.id);
});

test("gedən şəxsi montaj hazır təzə xəbəri saxlamır, ikisi hazırdırsa şəxsi birincidir",t=>{
  const m=v("montaj"),Q=v("qayda"),now=Date.now();
  t.mock.method(Q,"azSayilir",y=>y?.id==="az-xeber");
  t.mock.method(Q,"avtomatik",y=>y?.id==="az-xeber");
  for (const [cehd,kecen,gedir] of [[0,1000,true],[0,60000,true],[3,1000,true],[0,60000,false]]) {
    const dir=fs.mkdtempSync(path.join(os.tmpdir(),"uzanir-")),jobs={},hedd={};
    t.after(()=>fs.rmSync(dir,{force:true,recursive:true}));
    const state=H.bos(); state.cehd={men:cehd};
    const ayar={now,dir,env:{},state,log:()=>{},baslat:(_,__,o)=>{
      const child=new (require("node:events").EventEmitter)();
      child.send=({x})=>{hedd[x.id]=o.timeout;jobs[x.id]=()=>child.emit("message",{hazir:{sec:x}});};return child;
    }};
    const xeber={...x,id:"az-xeber",m:"xeber",publishedAt:new Date(now).toISOString()};
    const s={id:"men",nov:"sahib",sahib:true};
    m.hazirla([xeber],ayar); m.hazirla([s],ayar); jobs["az-xeber"]();
    assertHedd(hedd.men);
    if (!gedir) jobs.men(); // ikisi də hazırdır
    const r=m.hazirla([],{...ayar,now:now+kecen});
    a.equal(r?.sec.id,gedir ? "az-xeber" : "men",cehd+"/"+kecen);
    if (gedir) { jobs.men(); a.equal(m.hazirla([],{...ayar,now:now+kecen}).sec.id,"men"); }
    else a.equal(m.hazirla([],{...ayar,now:now+kecen}).sec.id,"az-xeber");
  }
  function assertHedd(ms){ a.ok(ms>v("media").sahibMs(600),"montajın həddi silmənin həddindən uzundur"); }
});

const cp=require("node:child_process");
test("Köhnə önbaxışda yeni şəxsi əmr qalan su nişanını silir və səsi saxlayır",
  {skip:cp.spawnSync("ffmpeg",["-version"]).status!==0},async t=>{
  const {ctx,dir,file,state,now}=await numune(t);
  const ff=args=>cp.execFileSync("ffmpeg",["-nostdin","-v","error","-y",...args]);
  ff(["-f","lavfi","-i","color=gray:s=1080x1920:d=0.5,drawbox=x=240:y=400:w=550:h=48:c=white:t=fill",
    "-f","lavfi","-i","sine=duration=0.5","-threads:v","2","-c:v","libx264","-c:a","aac",file]);
  const iz=v("media").hash(file);
  N.paket(state,env,dir,file,x,44,now-60000);
  let checks=0,posts=0;
  ctx.opts.sonYoxla=async (f,{qaliq})=>{
    if (++checks===1) {
      qaliq([{tip:"su_nisani",box_2d:[204,210,235,750]}]);
      return "mənbənin loqosu və ya yazısı montajda qalıb";
    }
    const pixel=ff(["-i",f,"-vf","crop=4:4:480:420","-frames:v","1","-pix_fmt","gray","-f","rawvideo","-"]);
    a.ok(pixel[0]<160);
    return "";
  };
  ctx.opts.paylas=async (f,y,d)=>{
    a.equal(v("media").probe(f).audio,true);
    a.equal(y.onbaxisIz,iz);
    a.notEqual(y.temizIz,iz);
    a.equal(v("son-kadr").temiz(y,f),true);
    a.equal(d.tesdiq,""); // girişin imzası yeni baytlar üçün işlənmir
    posts++;
    return d.yalniz.map(net=>({net}));
  };
  await N.isle(ctx);
  a.equal(checks,2);
  a.equal(posts,1);
  a.equal(v("media").hash(file),iz);
});

test("təsdiq ilk boş Meta yerinə keçir, növbə vaxtından əvvəl açılmır və qəbzlər təkrarlanmır",async t=>{
  const {dir,file,now,state,isler,ctx}=await numune(t);
  H.qeydPost(state,{id:"evvel",nov:"tg",_az:true},now-120000,["facebook","instagram"]);
  N.paket(state,env,dir,file,x,44,now-60000);
  await N.isle(ctx);
  a.deepEqual(isler,[["youtube","tiktok","telegram"]]);
  const acilir=R.hesab(state,"instagram",now).novbeti;
  a.equal(acilir,Math.floor(now/1000)*1000+13*60000);
  await N.isle({...ctx,now:acilir-1});
  a.equal(isler.length,1);
  a.ok(!R.plan(state,acilir,env).az.includes("instagram"));
  await N.isle({...ctx,now:acilir});
  a.deepEqual(isler[1],["facebook","instagram"]);
  a.equal(state.gozle.length,0);
  await N.isle({...ctx,now:acilir+900000});
  a.equal(isler.length,2);
});
