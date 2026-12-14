"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const P=require("../.github/scripts/gunluk-plan.cjs"),V=require("../.github/scripts/video-tekrar.cjs"),
 K=require("../.github/scripts/video-kanal.cjs"),H=require("../.github/scripts/video-hava.cjs");
const now=Date.parse("2026-11-24T17:00:00Z"),t=now/1000;
const app=require("../.github/scripts/topics.cjs").loadApp(process.cwd());
const p=H.plan(H.parse(require("./fixtures/video-hava.json").response,H.cities(app),"2026-11-25").rows,"2026-11-25",{label:c=>app.wxCode(c)[0],now});
test("Əvvəl yalnız təsdiqə verilmiş hava bir dəfə seçimə qayıdır, dərc və ya qeyri-müəyyən göndəriş açılmır",()=>{
 const sv=require("../.github/scripts/sosial-video.cjs");
 const st={hava:{"2026-11-24":t-500},pn:{[t-300]:{n:[],tur:"hava",s:"təsdiq gözləyir"}}};
 assert.equal(sv.havaDue(st,now,sv.havaOptions({})),"");
 st.hava["2026-11-24"]=t;
 assert.ok(sv.havaDue(st,now,sv.havaOptions({})));
 st.hava["2026-11-24"]=t-500;
 st.pn[t]={tur:"hava",n:["instagram"]};
 assert.ok(sv.havaDue(st,now,sv.havaOptions({})));
 st.pn[t]={tur:"hava",n:[],x:["instagram"]};
 assert.ok(sv.havaDue(st,now,sv.havaOptions({})));
});
const xeber={id:"123",sourceUrl:"https://apa.az/",title:"Bakıda yeni yol açıldı",publishedAt:new Date(now).toISOString(),tur:"xeber"};
test("Yalnız 8ulduz-un hava planı təsdiqsiz keçir, yad və sahib videosu keçmir",()=>{
 assert.ok(V.avtomatikXeber(p));assert.ok(!V.avtomatikXeber({...xeber,tur:"hava"}));
 for(const key of ["sahibId","sahibBot","sahib","elIle","sinaq"])assert.ok(!V.avtomatikXeber({...p,[key]:true}));
 assert.equal(V.avtomatikXeber({...p,link:"https://example.org/"}),false);
 assert.equal(V.avtomatikXeber({...p,id:"hava-2026-11-24"}),false);
});
test("Instagram və Facebook ayrıca 9 xəbər və 1 hava, yalnız uğurlu unikal video, Bakı gecəyarısı sıfır",()=>{
 const state={pn:{}};
 for(let i=0;i<9;i++)state.pn[t-i]={videoId:String(i),tur:"xeber",pay:"az",n:i===8?["instagram"]:["instagram","facebook"],xeb:1};
 state.pn[t-14]={videoId:"1",tur:"xeber",n:["instagram","facebook"],xeb:1};
 state.pn[t-15]={n:[],xeb:1};
 state.pn[t-16]={n:["instagram"],xeb:0,pay:"sahib",tur:"x"};
 const q=net=>P.bolgu(net,state,now);
 assert.ok(P.saxla(q("instagram"),xeber));assert.equal(P.saxla(q("facebook"),xeber),"");
 assert.equal(P.saxla(q("instagram"),p),"");
 state.pn[t-17]={n:["instagram","facebook"],xeb:1,tur:"hava"};
 assert.equal(q("instagram").xeber.cem,10);
 assert.equal(q("facebook").xeber.cem,9);
 assert.ok(P.saxla(q("instagram"),p));assert.ok(P.saxla(q("facebook"),p));
 assert.equal(P.bolgu("instagram",state,Date.parse("2026-11-24T20:00:00Z")).xeber.cem,0);
 for(const net of ["youtube","tiktok"])assert.equal(q(net).xeber,undefined);
});
test("Təsdiq verilmiş digər videolar son 10 xəbər yerini tuta bilməz",()=>{
 for(const net of ["instagram","facebook"]){
 const state={pn:{}};
 for(let i=0;i<P.plan[net].max-10;i++)state.pn[t-i]={n:[net],videoId:String(i),xeb:0,pay:"sahib"};
 const b=P.bolgu(net,state,now);assert.ok(P.saxla(b,{id:"a",sahibId:1}));assert.equal(P.saxla(b,xeber),"");
 }
});
test("Təmir iki ayrı hesabdan gəlsə də bir dəfə, eyni hesabdan başqa mövzu gözləyir, sahib tapşırığı və xəbər azaddır",()=>{
 const x={title:"Ustanın təmir və bərpa üçün praktik fəndləri",tur:"x",movzu:"maraqli",sourceUrl:"https://x.com/TheFigen_/status/345"};
 const state={pn:{[t-60]:{n:[],teklif:V.teklif(x)}}};
 const y={...x,sourceUrl:"https://x.com/TansuYegen/status/456",title:"Usta su borusunu təmir edir"};
 const z={...x,title:"Rəssamın yaratdığı portret"};
 const diger={...z,sourceUrl:y.sourceUrl};
 assert.equal(V.teklifBlok(y,state,now),"");assert.equal(V.teklifBlok(z,state,now),"");
 assert.equal(V.teklifSira([x,y,z,diger],x=>x,state,now)[0],diger);
 assert.equal(V.teklifSira([x,y,z,diger],x=>x,state,now).length,4);
 assert.equal(V.teklifBlok({...y,sahibId:"123"},state,now),"");
 assert.equal(V.teklifBlok({...xeber,title:"Bakıda yol təmir olunur"},state,now),"");
 assert.ok(V.texnologiya({title:"Yeni smartfon təqdim edildi"}));
 const sn={[t-30]:{teklif:V.teklif(x)}};
 assert.equal(V.teklifBlok(y,{sn},now),"");
 assert.equal(V.teklifBlok(y,{sn,pn:{[t]:{n:[],sc:t-30}}},now),"");
});
test("Mənbələr qüvvədədir, təkrar kanal və bağlı sayt yoxdur",()=>{
 const {telegram,atilan}=K.menbeler();
 assert.ok(telegram.length>=41);assert.equal(new Set(telegram.map(m=>m.kanal.toLowerCase())).size,telegram.length);
 assert.equal(atilan.length,0);
});
test("X profili müvəqqəti 404 verəndə eyni hesabı yenidən yoxla, başqa müəllifi götürmə",async()=>{
 const s=require("../.github/scripts/social.cjs");let n=0;
 const m={text:"Bakıda yeni körpü istifadəyə verildi https://t.co/link",author:{screen_name:"Reportaj_biz",id:"2050157446988005376"},created_timestamp:t-10};
 const f=async url=>!url.includes("fxtwitter")?{ok:false}:++n===1?{ok:false,status:404}:{ok:true,json:async()=>({results:[m,{...m,author:{...m.author,id:"1"},text:"Başqa xəbər başlığı"}]})};
 const r=await s.reportajOxu(now,{f,cache:{},env:{},log:()=>{}});
 assert.equal(n,2);assert.equal(r.length,1);assert.ok(!r[0].tam.includes("http"));
});
