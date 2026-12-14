"use strict";
const test=require("node:test"),a=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path");
const v=n=>require("../.github/scripts/v2/"+n+".cjs");
const H=v("hal"),N=v("novbe"),D=v("demon"),K=v("kanal"),E=v("elaqe"),Q=v("qayda");
const env={GITHUB_ACTIONS:"true",GITHUB_REPOSITORY:"8ulduz/8ulduz",GITHUB_REF:"refs/heads/main",VIDEO_V2_MONTAJ:"1"};
const x={id:"yeni-1",sahib:true,sahibBot:1,title:"Bakıda yeni metro stansiyası açıldı",text:"bu yazını paylaşma"};
function qovluq(t){
  const dir=fs.mkdtempSync(path.join(require("node:os").tmpdir(),"8u-buraxilis-"));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  return dir;
}
test("Keşsiz iş yalnız 8ulduz main canlı işarəsi ilə başlayır",async()=>{
  const s=H.bos();
  a.equal(D.baslangicRejimi(s,env,()=>"canli\n"),"canli");
  for(const e of [{GITHUB_REF:"refs/pull/3/merge"},{GITHUB_REPOSITORY:"digər/8ulduz"},{VIDEO_V2_CANLI:"0"}])
    a.equal(D.baslangicRejimi(s,{...env,...e},()=>"canli"),"quru");
  a.equal(D.baslangicRejimi(s,env,()=>{throw Error()}),"quru");
  a.equal(D.baslangicRejimi(s,env,()=>"quru"),"quru");
  const kecid=[];
  for(let i=0;i<4;i++)await D.birDovr({env:{VIDEO_V2_MONTAJ:"1",VIDEO_V2_CANLI:"0"},state:s,log(){},
    boruFn:async()=>({quru:true,teze:true,secimMs:300}),kecid:async n=>{kecid.push(n);return{ok:true}}});
  a.deepEqual(kecid,[]);
  s.rejim="canli";
  await D.birDovr({env:{VIDEO_V2_MONTAJ:"1"},state:s,log(){},boruFn:async()=>{throw Error("şəbəkə")},kecid:async n=>kecid.push(n)});
  a.equal(s.rejim,"canli");a.deepEqual(kecid,[]);
});
test("Dövrə lentin cavabını gözləmir, ikinci git sorğusu paralel açılmır",async()=>{
  const calls=[];
  let done;
  const ilk=new Promise(r=>{done=r});
  const git=async (_,args)=>{calls.push(args);await ilk};
  const task=D.lentYenile(env,100000,git);
  a.equal(D.lentYenile(env,150000,git),task);
  a.equal(calls.length,1); done(); await task;
  a.equal(calls.length,3);
  a.ok(calls[0].includes("--no-write-fetch-head"));
  a.ok(calls[2].includes("refs/remotes/origin/main"));
});
test("Namizəd jurnalı hər 12 saniyədə uzaq budağı təkrar yazmır",async()=>{
  let puts=0;
  const f=async (u,o)=>{if(o.method==="PUT")puts++;return Response.json({})};
  for(let i=0;i<20;i++) for(const k of ["az","sahib","kilid","post"])
    await D.durumYaz({...env,GITHUB_TOKEN:"test"}, "v2 "+k+": "+i,f);
  a.equal(puts,4);
  await D.durumYaz({...env,GITHUB_TOKEN:"test"}, "v2 gecikme: tamam",f);
  a.equal(puts,5);
});
test("Şəxsi tapşırıq eyni ID üçün avtomatik təsdiq gözləmir, digər qərar və qəbzlər saxlanır",t=>{
  const dir=qovluq(t),s=H.bos(),e={TELEGRAM_BOT_TOKEN:"test"},file=path.join(dir,"x.mp4");
  fs.writeFileSync(file,"1");
  const g=N.paket(s,e,dir,file,{...x,sahib:false},42,Date.now());
  const q=N.paket(s,e,dir,file,{...x,id:"qalan",sahib:false},43,Date.now());
  const r=N.paket(s,e,dir,file,x,0,Date.now(),true);
  const b=path.join(dir,g.iz+".enc");
  N.sahibUstun(s,x,e,dir);
  a.deepEqual(s.gozle,[q,r]);a.ok(fs.existsSync(b));
  a.ok(Q.avtomatik(x));a.ok(!Q.azSayilir(x));
});
test("Fərqli videolarda ümumi ehtiyat başlığı təkrar sayılmır, eyni hash saxlanır",()=>{
  const s=H.bos(),now=Date.now(), ilk={...x,title:"Sahibin göndərdiyi video",text:"",hash:"abc"};
  H.qeydPost(s,ilk,now,["telegram"]);
  a.equal(Q.tekrar({...ilk,id:"diger",hash:"def"},s,now),"");
  a.match(Q.tekrar({...ilk,id:"diger"},s,now),/hash/);
});
test("Kanal yalnız şəxsi tapşırıqda real sendVideo nəticəsi verir, şəxsi çat və yanlış qəbul rədd edilir",async t=>{
  const dir=qovluq(t),file=path.join(dir,"x.mp4");fs.writeFileSync(file,"nümunə");
  const e={TELEGRAM_BOT_TOKEN:"test",SAHIB_TELEGRAM:"789"};
  let calls=0;
  const fetch=async(url,opt)=>{
    calls++;a.match(url,/\/sendVideo$/);a.equal(opt.body.get("chat_id"),"@sekkizulduz_az");
    a.equal(opt.body.get("caption"),x.title);a.equal(opt.body.get("video").type,"video/mp4");
    return Response.json({ok:true,result:{message_id:18,chat:{type:"channel",username:"sekkizulduz_az"},video:{file_id:"x"}}});
  };
  a.equal(await K.gonder(file,{...x,sahib:false},{env:e,fetch}),null);
  a.equal(await K.gonder(file,x,{env:{...e,TELEGRAM_CHAT:"789"},fetch}),null);
  a.equal(await K.gonder(file,x,{env:{...e,TELEGRAM_CHAT:"@yanlis"},fetch}),null);
  a.deepEqual(await K.gonder(file,x,{env:e,fetch}),{net:"telegram",link:"https://t.me/sekkizulduz_az/18",id:"18"});
  a.equal(calls,1);
  await a.rejects(()=>K.gonder(file,x,{env:e,fetch:async()=>Response.json({ok:true,result:{message_id:3,chat:{type:"private"}}})}));
  a.equal(await K.gonder(file,x,{env:e,fetch:async()=>Response.json({ok:false},{status:429})}),null);
});
test("Telegram diaqnostikası yalnız kanal icazəsini oxuyur",async()=>{
  const mock=async url=>{
    const k=new URL(url).pathname.split("/").pop();
    a.ok(["getMe","getChat","getChatMember"].includes(k));
    const m={getMe:{id:45},getChat:{id:-1001234567,type:"channel"},getChatMember:{status:"administrator",can_post_messages:true}};
    return Response.json({ok:true,result:m[k]});
  };
  a.equal(await E.kanal({TELEGRAM_BOT_TOKEN:"test"},mock),true);
});
test("Saat limiti videonu hazırlamağa mane olmur, hazır surət yer açılana qədər qalır",t=>{
  const dir=qovluq(t),s=H.bos(),M=v("montaj");
  let say=0;
  const baslat=()=>{
    const child=new (require("node:events").EventEmitter)();
    child.send=({x})=>{say++;child.emit("message",{hazir:{sec:x,iz:"a"}})};
    return child;
  };
  const opt={state:s,dir,env:{},log(){},now:Date.now(),saxla:true,baslat};
  a.equal(M.hazirla([x],opt),null);
  a.equal(M.hazirla([x],opt),null); a.equal(say,1);
  a.equal(M.hazirla([x],{...opt,saxla:false}).sec.id,x.id);a.equal(say,1);
});
