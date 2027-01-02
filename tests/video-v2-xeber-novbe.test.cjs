"use strict";
const test = require("node:test"), assert = require("node:assert/strict");
const fs = require("node:fs"), path = require("node:path"), os = require("node:os");
const {EventEmitter} = require("node:events");
const H = require("../.github/scripts/v2/hal.cjs");
const Q = require("../.github/scripts/v2/qayda.cjs");
const now = Date.parse("2026-12-15T16:09:00Z");
const namelum = {id:"tg-a/10",nov:"tg",m:"xeber",title:"Yeni qərarla bağlı açıqlama verildi",
  publishedAt:new Date(now-20000).toISOString()};
const yerli = {...namelum,id:"tg-b/11",title:"Bakıda metro stansiyası açılıb"};
function sinaq(t,env={}) {
  const file = require.resolve("../.github/scripts/v2/montaj.cjs");
  delete require.cache[file];
  const M = require(file), dir = fs.mkdtempSync(path.join(os.tmpdir(),"xeber-novbe-"));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const state = H.bos(), jobs = [];
  function baslat(_,args,opt) {
    const child = new EventEmitter();
    child.send = m => jobs.push({...m,timeout:opt.timeout,bitir(hokm) {
      fs.writeFileSync(path.join(m.dir,"video.mp4"),m.x.id);
      child.emit("message",{hazir:{sec:{...m.x,_az:hokm}}});
    },xeta:sebeb=>child.emit("message",{sebeb}),mesaj:m=>child.emit("message",m)});
    return child;
  }
  return {M,state,jobs,poll:(list,ms=0,oyat)=>M.hazirla(list,{dir,state,baslat,oyat,env,now:now+ms,log(){}})};
}

test("İki boş montaj yeri fərqli mövzulara ayrılır, birinci faylın xətası ikinci xəbəri saxlamır",t=>{
  const {jobs,poll}=sinaq(t);
  const video=(id,title)=>({...yerli,id,title,_az:true});
  const a=video("bir","Bakıda minik avtomobili aşıb");
  const b=video("iki","Gəncədə sürücü saxlanılıb");
  const c=video("üç","Şamaxıda yeni məktəb açıldı");
  poll([a,b,c]);
  assert.deepEqual(jobs.map(j=>j.x.id),[a.id,c.id]);
  jobs[0].xeta("fayl alınmadı (503)");
  jobs[1].bitir(true);
  assert.equal(poll([b],60000).sec.id,c.id);
  poll([b],61000);
  assert.equal(jobs[2].x.id,b.id);
});

test("dolu təsdiq növbəsi xəbəri saxlamır, gözləyən iki montajın faylları ayrıdır",t=>{
  const {state,jobs,poll} = sinaq(t);
  const adi = {id:"maraq",m:"maraqli"};
  poll([adi]);
  // 440 saniyəlik montajdan sonra son yoxlamaya da vaxt qalır.
  assert.equal(jobs[0].timeout,600000);
  state.gozle = Array.from({length:4},(_,i)=>({id:"g"+i,t:now-600000,until:now+3600000}));
  jobs[0].bitir(false);
  poll([namelum]);
  jobs[1].bitir(false);
  assert.equal(poll([namelum,yerli],12000),null);
  assert.deepEqual(jobs.map(j=>j.x.id),[adi.id,namelum.id,yerli.id]);
  assert.equal(new Set(jobs.map(j=>j.dir)).size,3);
  jobs[2].bitir(true);
  assert.equal(poll([yerli],24000).sec.id,yerli.id);
  assert.equal(poll([adi,namelum],36000),null);
  state.gozle = [];
  const ready = [poll([],48000),poll([],60000)];
  assert.deepEqual(new Set(ready.map(r=>r.sec.id)),new Set([adi.id,namelum.id]));
  for (const r of ready) {
    assert.equal(fs.readFileSync(r.out,"utf8"),r.sec.id);
    assert.equal(Q.avtomatik(r.sec),false);
  }
  assert.equal(jobs.length,3);
  assert.equal(poll([]),null);
});

test("xəbər həddi dolu olanda da təzə xəbər montaja girir",()=>{
  const src=require("node:fs").readFileSync(require("node:path").join(__dirname,"../.github/scripts/v2/boru.cjs"),"utf8");
  assert.match(src,/saxla: !pay\.xeberYer/);
});

test("naməlum xəbərin ilkin yoxlaması da ilk dərc vaxtına tabedir",t=>{
  const {M,poll,jobs,state} = sinaq(t);
  state.teklifler = [{t:now}];
  const x = {...namelum,_derc:now-160000};
  poll([x]);
  assert.equal(jobs[0].xeber,true);
  assert.equal(jobs[0].timeout,440000);
  assert.equal(M.xeberVaxti(x,()=>now+199999,undefined,undefined,true).bitdi(),false);
  const vaxt = M.xeberVaxti(x,()=>now+440000,undefined,undefined,jobs[0].xeber);
  assert.equal(vaxt.bitdi(),true);
  assert.equal(M.xeberVaxti(x,()=>now+80000).bitdi(),false);
});

// 24 dekabr: vaxta sığmayan dünya videosu bütün gün təkrar hazırlanırdı,
// hər cəhd bir neçə dəqiqə yer tuturdu.
test("vaxta sığmayan dünya videosu bir dəfə təkrar yoxlanır, sonra bir gün gözləyir",t=>{
  const {state,jobs,poll} = sinaq(t), adi = {id:"maraq",m:"maraqli"};
  for (const [i,ara] of [300000,86400e3].entries()) {
    const ms = i*400000;
    poll([adi],ms);
    assert.equal(jobs.length,i+1);
    jobs[i].xeta("Bərpa və montaj vaxtı bitdi (timeout)");
    assert.equal(poll([],ms),null);
    assert.equal(state.montaj.baxis.xeta,"berpa");
    assert.equal(state.baxildi[adi.id],now+ms+ara);
  }
});

test("bir video yoxlanarkən yerli xəbər öz vaxtı ilə başlayır və hazır olanda dərhal çıxır",t=>{
  const {poll,jobs,M}=sinaq(t);
  poll([namelum]);
  jobs[0].mesaj({addim:"ffmpeg"});
  const ikinci={...yerli,_derc:now-40000};
  poll([namelum,ikinci],15000);
  poll([ikinci,namelum],16000);
  assert.deepEqual(jobs.map(j=>j.x.id),[namelum.id,ikinci.id]);
  assert.notEqual(jobs[0].dir,jobs[1].dir);
  assert.equal(jobs[1].timeout,545000);
  assert.equal(jobs[1].xeber,true);
  jobs[1].bitir(true);
  assert.equal(M.xeberHazir(),true);
  assert.equal(poll([],20000).sec.id,ikinci.id);
  assert.equal(M.xeberHazir(),false);
  jobs[0].bitir(false);
  assert.equal(poll([],30000).sec._az,false);
});

test("iki yerli xəbər paralel hazırlanır, hazır olanlardan bot birinci, sonra vaxtı az olan xəbər gəlir",t=>{
  const {poll,jobs}=sinaq(t);
  const az2={...yerli,id:"futbol",title:"Sumqayıtda futbol yarışına start verilib",_derc:now-85000};
  const az3={...yerli,id:"uc",title:"Şəkidə körpü açılıb"};
  const sahib={id:"emr",sahib:true};
  poll([yerli,{...yerli,id:"kopya"},az2,az3]);
  assert.deepEqual(jobs.map(j=>j.x.id),[yerli.id,az2.id]);
  poll([sahib],1000);
  jobs[0].bitir(true);
  jobs[1].bitir(true);
  jobs[2].bitir(false);
  assert.equal(poll([],3000).sec.id,sahib.id);
  const a=poll([],4000),b=poll([],5000);
  assert.deepEqual([a.sec.id,b.sec.id],[az2.id,yerli.id]);
  for(const r of [a,b]) assert.equal(fs.readFileSync(r.out,"utf8"),r.sec.id);
  assert.equal(poll([],6000),null);
});

test("dolu baxış növbəsində xarici video nitqə və montaja çatmır, sonradan təsdiqə gedə bilir",async t=>{
  const {state,poll,jobs}=sinaq(t);
  state.teklifler=[{t:now}];
  poll([namelum]);
  const {xeber,yalnizXeber}=jobs[0];
  assert.equal(yalnizXeber,true);
  const addimlar=[];
  const r=await require("../.github/scripts/v2/boru.cjs").emal({...namelum},{
    env:{},now,canli:true,dir:jobs[0].dir,state,log(){},hesabat:{red:[]},
    VE:{blokSebebi:()=>"",istisnaVar:()=>false},
    opts:{now,xeber,yalnizXeber,hazirla:true,endir:async()=>({ok:true}),hash:()=>"a".repeat(64),
      probe:()=>({duration:15,audio:true}),kadrlar:()=>["kadr"],hereket:()=>false,
      merhele:s=>addimlar.push(s),sorgu:async()=>({red:"",azXeber:false,ortuk:[],yazilar:[]})}});
  assert.equal(r.kod,"baxis");
  assert.deepEqual(addimlar,["endirme","kadr","yoxlama"]);
  jobs[0].mesaj(r);
  poll([namelum],10000);
  poll([namelum],20000);
  assert.equal(jobs.length,1);
  assert.equal(state.cehd?.[namelum.id],undefined);
  state.teklifler=[];
  poll([namelum],30000);
  assert.equal(jobs.length,2);
  assert.equal(jobs[1].xeber,false);
  jobs[1].bitir(false);
  assert.equal(Q.avtomatik(poll([],40000).sec),false);
});

test("ikinci xarici nəticə əvvəlki faylı əvəz etmir, yeni yerli xəbərə yer qalır",t=>{
  const {poll,jobs,state} = sinaq(t);
  state.teklifler = [{t:now}];
  const ikinci = {...namelum,id:"ikinci",title:"Günün digər maraqlı məqamları"};
  poll([namelum]);
  jobs[0].bitir(false);
  poll([namelum,ikinci],12000);
  assert.equal(jobs[1].x.id,ikinci.id);
  assert.notEqual(jobs[0].dir,jobs[1].dir);
  jobs[1].bitir(false);
  poll([namelum,ikinci,yerli],24000);
  assert.equal(jobs[2].x.id,yerli.id);
  jobs[2].bitir(true);
  assert.equal(poll([],36000).sec.id,yerli.id);
  assert.ok(state.baxildi[ikinci.id]>now+24000);
  const ilk = poll([],180000);
  assert.equal(ilk.sec.id,namelum.id);
  assert.equal(fs.readFileSync(ilk.out,"utf8"),namelum.id);
  assert.equal(poll([],180000),null);
});

test("kadr hökmü texniki xəta kimi təkrarlanmır",t=>{
  const {poll,jobs,state} = sinaq(t);
  for (const [i,[sebeb,kod]] of [["Kadr rəddi","redd"],["Kadr cavabı natamam","natamam"],["Kadr emalı","emal"]].entries()) {
    const x = {...yerli,id:"video"+i};
    poll([x]); jobs[i].xeta(sebeb+" yoxlanmadı"); poll([]);
    assert.equal(state.montaj.xeber.xeta,kod);
    assert.equal(state.baxildi[x.id],now+300000);
  }
});

test("Mənbə sahəsinin beş fərqli xətası kadr mətni olmadan ayrılır", t=>{
  const {poll,jobs,state} = sinaq(t);
  const q = {tip:"loqo",box_2d:[25,50,175,260]};
  const hall = [
    [{yazilar:[{}]},"sahe_yazi"],
    [{ortuk:[{}]},"sahe_menbe"],
    [{ortuk:[q],yazilar:[q]},"sahe_kesisme"],
    [{ortuk:[{...q,box_2d:[0,0,900,900]}]},"sahe_olcu"],
    [{ortuk:Array.from({length:13},(_,i)=>({...q,box_2d:[i,10,i+2,100]}))},"sahe_say"]
  ];
  for(const [i,[j,kod]] of hall.entries()){
    poll([{...yerli,id:"sahe"+i}]);
    jobs[i].xeta(require("../.github/scripts/v2/yoxla.cjs").tehlukesizlikOxu(j).ortukXeta);
    poll([]);
    assert.equal(state.montaj.xeber.xeta,kod);
  }
});

test("Uğursuz montajın yerini gözləyən ikinci yerli xəbər planlı fasiləni gözləmir",t=>{
  const {poll,jobs}=sinaq(t);
  const ikinci={...yerli,id:"tg-f/22",title:"Şəkidə körpü açılıb"};
  let say=0;
  const oyat=()=>say++;
  poll([yerli],0,oyat);
  jobs[0].xeta("Kadr rəddi");
  assert.equal(say,1);
  poll([yerli,ikinci],500,oyat);
  assert.equal(say,2);
  poll([yerli,ikinci],1000,oyat);
  assert.deepEqual(jobs.map(j=>j.x.id),[yerli.id,ikinci.id]);
});

test("Loqo təmirdən sonra qalıbsa başqa redaksiyanın videosu ilk dərcin qalan vaxtında bir dəfə sınanır",t=>{
  const M=require("../.github/scripts/v2/menbe.cjs");
  const {state,poll,jobs}=sinaq(t);
  const bir={...yerli,source:"Oxu.az",url:"https://cdn4.telesco.pe/a",_derc:now-40000};
  const iki={...yerli,source:"Report",id:"tg-reportnewsaz/16",url:"https://cdn4.telesco.pe/b",
    publishedAt:new Date(now-10000).toISOString()};
  const uc={...iki,id:"ig-3",nov:"ig",source:"APA",url:"https://cdninstagram.com/3.mp4",
    publishedAt:new Date(now).toISOString()};
  const sec=(list,ms=0)=>M.secSira(list,now+ms,4,state.menbeQaliq);
  let oyandi=0;
  const list=[uc,iki,bir];
  assert.deepEqual(sec(list),[bir]);
  poll(sec(list),0,()=>oyandi++);
  jobs[0].mesaj({addim:"son-kadr"});
  jobs[0].mesaj({sebeb:"mənbənin loqosu və ya yazısı montajda qalıb",menbeHash:"a".repeat(64)});
  poll(sec(list),80000,()=>oyandi++);
  assert.equal(oyandi,2);
  assert.deepEqual(sec([bir,{...iki,source:bir.source}]),[]);
  assert.deepEqual(sec([bir,{...iki,url:"https://example.org/video.mp4"}]),[]);
  assert.deepEqual(sec([iki],560001),[]);
  assert.deepEqual(sec([iki,{...uc,publishedAt:new Date(now-601000).toISOString()}]),[]);
  const s=sec(list,80000);
  assert.deepEqual(sec([iki],80000),s);
  assert.equal(s.length,1);
  assert.equal(s[0].url,iki.url);
  assert.equal(s[0].source,iki.source);
  assert.equal(s[0]._evvelkiHash,"a".repeat(64));
  assert.equal(Date.parse(s[0].publishedAt),bir._derc);
  poll(s,80000);
  assert.equal(jobs[1].timeout,480000);
  assert.deepEqual(sec(list,81000),[]);
  jobs[1].bitir(true);
  assert.equal(poll([],120000).sec.id,iki.id);
  assert.deepEqual(sec(list,121000),[]);
  H.temize(state,now+4*3600000);
  assert.deepEqual(state.menbeQaliq,[]);
});
test("Təhlükəsizlik rəddi, sahib əmri və gecikmə ehtiyat mənbə açmır",t=>{
  for (const nov of ["redd","sahib","kohne"]) {
    const {state,poll,jobs}=sinaq(t);
    poll([{...yerli,source:"Oxu.az",sahib:nov==="sahib"}]);
    jobs[0].mesaj({addim:"son-kadr"});
    jobs[0].mesaj({sebeb:"mənbənin loqosu və ya yazısı montajda qalıb",
      ...(nov==="redd" ? {emn:{red:"qan"}} : {})});
    poll([],nov==="kohne" ? 600000 : 2000);
    assert.equal(state.menbeQaliq,undefined);
  }
});
test("Başqa kanaldan eyni fayl gəldikdə ikinci render və kadr sorğusu yoxdur",async()=>{
  const x={...yerli,_ehtiyat:"tg-b/2",_evvelkiHash:"a".repeat(64)};
  const r=await require("../.github/scripts/v2/boru.cjs").emal(x,{
    now,canli:true,dir:"test",opts:{now,endir:async()=>({ok:true}),hash:()=>x._evvelkiHash,
      probe:()=>({duration:15}),kadrlar:()=>assert.fail("eyni orijinal təkrar emal olundu")}});
  assert.equal(r.ok,false);
  assert.match(r.sebeb,/eyni video/);
});

test("Şəxsi tapşırıqla paralel bir yerli xəbər və yalnız bir naməlum hadisə yoxlanır",t=>{
  const {state,poll,jobs}=sinaq(t);
  const emr={id:"emr",sahib:true};
  const diger={...namelum,id:"tg-c/6",title:"İclasdan ilk görüntülər"};
  const list=[emr,namelum,yerli,diger];
  poll(list);
  assert.deepEqual(jobs.map(j=>j.x.id),[emr.id,yerli.id,namelum.id]);
  assert.equal(jobs[2].yalnizXeber,true);
  assert.equal(jobs[2].xeber,true);
  jobs[1].bitir(true);
  // Hazır xəbər şəxsi montajın bitməsini gözləmir.
  assert.equal(poll([emr,namelum,diger],1000).sec.id,yerli.id);
  jobs[0].bitir(false);
  assert.equal(poll([emr,namelum,diger],2000).sec.id,emr.id);
  state.teklifler=[{t:now}];
  poll([diger],4000);
  assert.equal(jobs.length,3);
  jobs[2].mesaj({kod:"baxis"});
  assert.equal(poll([diger],5000),null);
  poll([namelum,diger],6000);
  assert.equal(jobs[3].x.id,diger.id);
  assert.equal(jobs[3].xeber,true);
});

test("Fasilədəki məqalə boş xəbər yerini bağlamır, iki təsdiqli yerli xəbər üstün qalır",t=>{
  const a=sinaq(t);
  a.state.baxildi={[yerli.id]:now+60000};
  a.state.teklifler=[{t:now}];
  a.poll([yerli,{...namelum,id:"gec",_derc:now-601000},namelum]);
  assert.deepEqual(a.jobs.map(j=>[j.x.id,j.xeber]),[[namelum.id,true]]);
  const b=sinaq(t);
  b.state.teklifler=[{t:now}];
  b.poll([namelum,yerli,{...yerli,id:"ikinci",title:"Şəkidə körpü açılıb"}]);
  assert.deepEqual(b.jobs.map(j=>j.x.id),[yerli.id,"ikinci"]);
});

test("Yüklənməyən ilk fayl başqa redaksiyanın eyni hadisədən təzə videosunu bağlamır",t=>{
  const M=require("../.github/scripts/v2/menbe.cjs");
  for(const sebeb of ["fayl alınmadı (404)","video oxunmadı","fayl böyükdür","fayl boşdur"]) {
    const {state,poll,jobs}=sinaq(t);
    const a={...yerli,source:"APA",url:"https://cdn4.telesco.pe/a",_derc:now-60000};
    const b={...yerli,id:"tg-e/8",source:"Report",url:"https://cdn4.telesco.pe/b",publishedAt:new Date(now).toISOString()};
    const sec=ms=>M.secSira([a,b],now+ms,4,state.menbeQaliq);
    poll(sec(0));
    jobs[0].xeta(sebeb);
    poll([],5000);
    const alt=sec(10000);
    assert.equal(alt.length,1);
    assert.equal(alt[0].id,b.id);
    assert.equal(Date.parse(alt[0].publishedAt),a._derc);
    assert.deepEqual(sec(540001),[]);
    poll(alt,10000);
    assert.equal(jobs[1].timeout,530000);
    assert.deepEqual(sec(11000),[]);
  }
});

test("Yeri yalnız kadrda təsdiqlənmiş xəbər nişan qaldıqda başqa redaksiyaya keçir",t=>{
  for (const yerli of [true,false]) {
    const {poll,jobs,state}=sinaq(t);
    poll([{...namelum,source:"naməlum"}]);
    jobs[0].mesaj({addim:"son-kadr"});
    jobs[0].mesaj({sebeb:"mənbənin loqosu və ya yazısı montajda qalıb",yerli,menbeHash:"a".repeat(64)});
    poll([],30000);
    assert.equal(state.menbeQaliq?.length||0,Number(yerli));
  }
  const {poll,jobs,state}=sinaq(t);
  poll([{...namelum,source:"APA"}]);
  jobs[0].mesaj({addim:"son-kadr"});
  jobs[0].mesaj({sebeb:"mənbənin loqosu və ya yazısı montajda qalıb",yerli:false,menbeHash:"a".repeat(64)});
  poll([],30000);
  assert.equal(state.menbeQaliq?.length||0,1);
});

test("Nişan yazıya toxunanda, silinməyəndə və ya bərpa vaxtı bitəndə fərqli fayl ilk tarixlə seçilir",t=>{
  const M=require("../.github/scripts/v2/menbe.cjs");
  for (const [addim,sebeb] of [["yoxlama","mənbə örtüyü qorunan yazı ilə kəsişir"],
    ["ffmpeg","Bərpa və montaj vaxtı bitdi (timeout)"],
    ["ffmpeg","iri mənbə yazısı hərəkətli çəkilişdə təmiz silinmir"]]) {
    const {state,poll,jobs}=sinaq(t);
    const bir={...yerli,source:"Oxu.az",url:"https://cdn4.telesco.pe/a",_derc:now-20000};
    const iki={...yerli,source:"Report",id:"tg-reportnewsaz/16",url:"https://cdn4.telesco.pe/b",
      publishedAt:new Date(now-10000).toISOString()};
    poll([bir]);
    jobs[0].mesaj({addim});
    jobs[0].mesaj({sebeb,menbeHash:"a".repeat(64)});
    poll([],40000);
    const alt=M.secSira([bir,iki],now+40000,4,state.menbeQaliq);
    assert.deepEqual(alt.map(x=>x.id),[iki.id]);
    assert.equal(Date.parse(alt[0].publishedAt),bir._derc);
    assert.deepEqual(M.secSira([bir,iki],now+580001,4,state.menbeQaliq),[]);
  }
});

test("xəbər kodlananda önbaxışın prosesləri dayanır, sonra həmişə davam edir",()=>{
  const {yolVer,isler}=require("../.github/scripts/v2/montaj.cjs");
  const evvel=new Map(isler), sig=[], opt={kill:(p,s)=>sig.push(p+" "+s),tap:p=>[p+1,p+2]};
  const al=()=>sig.splice(0);
  try {
    isler.clear();
    const xeber={id:"x",addim:"nitq",pid:10}, baxis={id:"b",addim:"ffmpeg",pid:20}, sahib={id:"s",addim:"ffmpeg",pid:30};
    isler.set("xeber",xeber).set("baxis",baxis).set("sahib",sahib);
    yolVer(opt); assert.deepEqual(al(),[],"xəbər hələ kodlanmır");
    xeber.addim="ffmpeg";
    yolVer(opt); assert.deepEqual(al(),["21 SIGSTOP","22 SIGSTOP"],"Node, sahib və xəbər dayanmır");
    yolVer(opt); assert.deepEqual(al(),[],"eyni proses bir dəfə dayanır");
    xeber.addim="son-kadr";
    yolVer(opt); assert.deepEqual(al(),["21 SIGCONT","22 SIGCONT"]);
    xeber.addim="ffmpeg";
    yolVer(opt); al(); isler.delete("baxis");
    yolVer(opt); assert.deepEqual(al(),["21 SIGCONT","22 SIGCONT"],"bitən işin prosesi asılı qalmır");
    isler.set("baxis",baxis); baxis.dayandi=120000;
    yolVer(opt); assert.deepEqual(al(),[],"hədd dolub");
    baxis.dayandi=0; yolVer(opt); al(); xeber.msg={sebeb:"x"};
    yolVer(opt); assert.deepEqual(al(),["21 SIGCONT","22 SIGCONT"],"xəbər uğursuz bitəndə də davam edir");
  } finally { isler.clear(); for (const [k,v] of evvel) isler.set(k,v); }
});
test("Linux-da nəvə proseslər tapılır, dayanır və davam edir",{skip:process.platform!=="linux"},async()=>{
  const {ovladlar}=require("../.github/scripts/v2/montaj.cjs");
  const c=require("node:child_process").spawn("sh",["-c","sleep 30 & sleep 30 & wait"]);
  try {
    let l=[]; for (let i=0;i<40 && l.length<2;i++) { await new Promise(r=>setTimeout(r,50)); l=ovladlar(c.pid); }
    assert.equal(l.length,2);
    const hal=p=>require("node:fs").readFileSync("/proc/"+p+"/stat","utf8").split(") ")[1][0];
    process.kill(l[0],"SIGSTOP"); await new Promise(r=>setTimeout(r,50)); assert.equal(hal(l[0]),"T");
    process.kill(l[0],"SIGCONT"); await new Promise(r=>setTimeout(r,50)); assert.equal(hal(l[0]),"S");
    for (const p of l) process.kill(p,"SIGKILL");
  } finally { c.kill("SIGKILL"); }
});

test("yeni kod birləşəndə gedən xəbər və sahib montajı itmir, keçid 20 dəqiqədən çox gecikmir",async()=>{
  const {dovrler}=require("../.github/scripts/v2/demon.cjs");
  const yoxla=async bosalir=>{
    let t=1e9, say=0;
    const r=await dovrler({env:{VIDEO_V2_OMUR_MS:"20700000"},indi:()=>t,log(){},gozle:async()=>{t+=60000;},
      bir:async yeniKod=>{ say++; yeniKod(); },montaj:{yarimciq:()=>say<bosalir,dayandir(){}},varis:async()=>({ok:true})});
    assert.equal(r.ok,true);
    return say;
  };
  assert.equal(await yoxla(0),1,"iş yoxdursa keçid dərhaldır");
  assert.equal(await yoxla(5),5,"iş bitən kimi keçir");
  assert.equal(await yoxla(1e6),21,"növbə boşalmasa 20 dəqiqə");
});
test("proses bağlananda yalnız gedən montajçılar dayandırılır",()=>{
  const {yarimciq,dayandir,isler}=require("../.github/scripts/v2/montaj.cjs");
  const evvel=new Map(isler), sig=[];
  try {
    isler.clear();
    isler.set("baxis",{pid:20});
    assert.equal(yarimciq(),false,"önbaxış keçidi gecikdirmir");
    isler.set("sahib",{pid:30,msg:{sebeb:"x"}});
    assert.equal(yarimciq(),false,"uğursuz iş gözlənilmir");
    isler.set("xeber",{msg:{hazir:{}}});
    assert.equal(yarimciq(),true,"hazır xəbər əvvəl göndərilir");
    assert.equal(dayandir({kill:(p,x)=>sig.push(p+" "+x),tap:p=>[p+1]}),1);
    assert.deepEqual(sig,["20 SIGKILL","21 SIGKILL"]);
  } finally { isler.clear(); for (const [k,v] of evvel) isler.set(k,v); }
});

test("Slayd ikinci dəfə montaj olunmur, başqa redaksiyanın videosu ilk tarixlə seçilir",t=>{
  const M=require("../.github/scripts/v2/menbe.cjs");
  const {state,poll,jobs}=sinaq(t);
  const a={...yerli,source:"APA",url:"https://cdn4.telesco.pe/a",_derc:now-60000};
  const b={...yerli,id:"tg-e/8",source:"Report",url:"https://cdn4.telesco.pe/b",publishedAt:new Date(now).toISOString()};
  poll([a]);
  jobs[0].mesaj({addim:"yoxlama"});
  jobs[0].xeta("real görüntü deyil");
  poll([],5000);
  const alt=M.secSira([a,b],now+10000,4,state.menbeQaliq);
  assert.deepEqual(alt.map(x=>x.id),[b.id]);
  assert.equal(Date.parse(alt[0].publishedAt),a._derc);
  poll([a],310000);
  assert.equal(jobs.length,1);
});

test("Canlı işçinin vaxtlı probe funksiyası uzun xəbər kəsimini söndürmür",async t=>{
  const {M,state}=sinaq(t), B=require("../.github/scripts/v2/boru.cjs");
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),"8u-uzun-"));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const x={...yerli,_az:true},sira=[];
  const vaxt=M.xeberVaxti(x,()=>now,undefined,(cmd,args,opt)=>{
    assert.ok(opt.timeout>0 && opt.timeout<=60000);
    if(cmd==="ffprobe"){
      sira.push("probe");
      return {status:0,stdout:JSON.stringify({streams:[{codec_type:"video",width:1920,height:1080}],
        format:{duration:sira.length===1?134:58.92}})};
    }
    assert.equal(cmd,"ffmpeg");
    if(args.includes("s16le")){sira.push("ses");return {status:0,stdout:Buffer.alloc(0)};}
    sira.push("kes");
    fs.writeFileSync(args.at(-1),"kesik");
    return {status:0};
  },true);
  const opts={...vaxt.opts,now,endir:async(u,file)=>{fs.writeFileSync(file,"orijinal");return {ok:true};},
    goruntuIzi:file=>{sira.push(fs.readFileSync(file,"utf8"));throw Error("kadr mərhələsi");}};
  await assert.rejects(B.emal(x,{state,dir,env:{},now,log(){},opts,canli:true}),/kadr mərhələsi/);
  assert.deepEqual(sira,["probe","ses","kes","probe","kesik"]);
  assert.equal(x.duration,58.92);
  assert.equal(x.hash,require("node:crypto").createHash("sha256").update("orijinal").digest("hex"));
  assert.equal(M.xeberVaxti(x,()=>now).opts.xeberKes,undefined);
});

test("Meta növbəsində məkan təsdiqlənən kimi növbəti kadrlar yoxlanır, siqnal özü paylaşım açmır",t=>{
  const env={VIDEO_META_REDAKSIYA:"1",VIDEO_YERLI_XEBER:"1",VIDEO_V2_MONTAJ:"1",VIDEO_AZ_BOLGU:"minimum"};
  const {jobs,poll,state}=sinaq(t,env);
  const a={...namelum,_yerli:null}, b={...a,id:"tg-b/2",title:"Paytaxtda qar əyləncəsini metroda yaşadan uşaqlar"};
  const list=[a,b];
  let oyandi=0;
  poll(list,0,()=>oyandi++);
  assert.equal(jobs.filter(j=>j.xeber).length,1);
  const ilk=jobs.find(j=>j.xeber);
  assert.equal(ilk.x.id,b.id);
  assert.equal(ilk.yalnizXeber,true);
  ilk.mesaj({mekanTesdiq:true});
  ilk.mesaj({mekanTesdiq:true});
  assert.equal(oyandi,1);
  assert.equal(poll(list,1200),null);
  assert.equal(jobs.filter(j=>j.xeber).length,2);
  assert.equal(state.posted.length,0);
});
