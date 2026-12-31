"use strict";
const {test}=require("node:test"), assert=require("node:assert/strict");
const fs=require("node:fs"),os=require("node:os"),path=require("node:path"),{EventEmitter}=require("node:events");
const mod=n=>require("../.github/scripts/"+n+".cjs");
const S=mod("v2/sahne"), H=mod("v2/hal"), Q=mod("v2/qayda"), K=mod("video-kino");
const MD=mod("v2/media"), D=mod("v2/kino-dil");
const now=Date.parse("2026-12-31T15:45:00Z"), min=60000;
const env={KINO_VIDEO:"1",VIDEO_V2_MONTAJ:"1",YAZI_KES_FAYL:"sinaq.json"};
const film={kanal:"kulis_az",post:"90",ad:"Ulduz",tamasa:false};
const tamasa={kanal:"kulis_az",post:"12",ad:"Metronpaj",tamasa:true};
const kat={...K.siyahi(),sehneler:[film,tamasa]};
const id="tg-kulis_az/12", kino=[{id:"kino-1",film:"Park",t:now/1000-3600,tamasa:false}];
const dir=t=>{
  const d=fs.mkdtempSync(path.join(os.tmpdir(),"tamasa-"));
  t.after(()=>fs.rmSync(d,{recursive:true,force:true}));
  return d;
};
function cavab(s) {
  return {ok:true,text:async()=>'<div class="tgme_channel_info_header_title">Kulis.az</div>'+
    '<div class="tgme_channel_info_header_username">@kulis_az</div>'+
    '<div class="tgme_widget_message" data-post="kulis_az/'+s.post+'"><video src="https://cdn-telegram.org/file/'+s.post+'.mp4"></video>'+
    '<span class="message_video_duration">0:30</span><div class="tgme_widget_message_text">“'+s.ad+'” '+(s.tamasa?"tamaşasından":"filmindən")+' səhnə</div>'+
    '<time datetime="2026-10-10T00:00:00Z"></time></div>',arrayBuffer:async()=>Buffer.from("source")};
}
function isci(t) {
  const isler=[];
  t.mock.method(require("node:child_process"),"fork",(_file,args)=>{
    const child=new EventEmitter();
    child.send=s=>{ child.data=s; };
    isler.push({child,args});
    return child;
  });
  t.after(()=>isler.forEach(({child})=>child.emit("exit",0)));
  return isler;
}
test("Tamaşa repertuarı təsdiqli kataloqdakı adlarla tamamlanır, növ və il qarışmır",()=>{
  const k=S.repertuar(K.siyahi());
  for (const ad of ["Metronpaj","Aydın","Qonşu qonşu olsa...","Sən həmişə mənimləsən"]) {
    assert.equal(k.tamasalar.filter(e=>Q.kinoAcar(e.ad)===Q.kinoAcar(ad)).length,1);
    assert.equal(S.eser(ad+" teletamaşasından fraqment",k)?.tamasa,true);
  }
  assert.equal(S.eser("“Metronpaj” (1992)",k),null);
  assert.equal(S.eser("“Metronpaj” tamaşasından mahnı",k),null);
});
test("Altı saatlıq ara ərzində yalnız diaqnostika işləyir, onu dərcə çevirmək olmur",t=>{
  const state={...H.bos(),kino,arxivSonra:now+60*min};
  const d=dir(t),jobs=isci(t),sec=n=>S.namized(state,n,d,env,()=>{});
  assert.equal(sec(now),null);
  const {child,args}=jobs[0];
  assert.equal(args[1],"sinaq");
  child.emit("message",{tamasa:2});
  child.emit("message",{sebeb:"olcu"});
  child.emit("message",{film:tamasa.ad,id,_kataloq:"saxta",_tgSahne:true});
  child.emit("message",{bitdi:true,namized:id});
  child.emit("exit",0);
  assert.equal(state.kinoEhtiyat,undefined);
  assert.equal(state.kinoSonra,undefined);
  assert.equal(state.montaj.tamasa.netice.olcu,1);
  assert.equal(sec(now+min),null);
  assert.equal(jobs.length,1);
  assert.deepEqual(state.posted,[]);
  assert.equal(sec(Date.parse("2027-01-01T04:40:00Z")),null);
  assert.equal(jobs[1].args[1],"sec");
  assert.equal(jobs[1].child.data.ustun,id);
  assert.equal(kino.length,1);
});
test("İlkin yoxlama rədd, qəbz və montaj vaxtını dəyişmir, faylı saxlamır",async t=>{
  const state={arxiv:{[id]:now-min},tapilan:{},arxivFasile:{}};
  const d=dir(t),log=[];
  t.mock.method(MD,"probe",()=>({audio:true,height:720,width:1280,duration:30}));
  t.mock.method(D,"yaz",()=>({audio:true,dil:"az",dil_p:.96,soz:0,yalniz_dil:true,nitq_s:22}));
  const yoxla=(extra={})=>S.ilkinBaxis({dir:d,state,kino,kat,now,bagli:[],gozleyen:[],send:x=>log.push(x),
    f:async u=>{assert.doesNotMatch(u,/before=91$/);return cavab(tamasa);},...extra});
  assert.deepEqual(await yoxla(),{bitdi:true,namized:id});
  assert.deepEqual(state.arxiv,{[id]:now-min});
  assert.deepEqual(state.arxivFasile,{});
  assert.deepEqual(fs.readdirSync(d),[]);
  assert.ok(log.some(x=>x.sebeb==="uygun"));
  assert.equal((await yoxla({bagli:[id]})).namized,undefined);
  assert.equal((await yoxla({gozleyen:[{id:"başqa",film:tamasa.ad}]})).namized,undefined);
  assert.equal((await yoxla({state:{arxiv:{[id]:-1}}})).namized,undefined);
  assert.doesNotMatch(JSON.stringify([state,log]),/https:|\.mp4/);
});
test("Səssiz və dili qeyri-müəyyən olan səhnədən sonra növbəti dialoq da eyni yoxlamada sınanır",async t=>{
  const d=dir(t),log=[],posts=[],state={};
  const k={...kat,sehneler:["12","13","14"].map(post=>({...tamasa,post}))};
  t.mock.method(MD,"probe",()=>({audio:true,height:720,width:1280,duration:30}));
  const soz={audio:true,dil:"az",dil_p:.99,soz:0,yalniz_dil:true,nitq_s:18};
  const cavablar=[{audio:false},{...soz,dil_p:.45},soz];
  t.mock.method(D,"yaz",()=>cavablar.shift());
  const f=async u=>{
    if(u.includes("?before=")) posts.push(String(Number(new URL(u).searchParams.get("before"))-1));
    return cavab({...tamasa,post:posts.at(-1)});
  };
  const r=await S.ilkinBaxis({dir:d,state,kino,kat:k,now,bagli:[],gozleyen:[],send:x=>log.push(x),f});
  assert.equal(posts.length,3);
  assert.deepEqual(log.filter(l=>l.sebeb).map(l=>l.sebeb),["nitq_yox","qeyriMueyyen","uygun"]);
  assert.equal(r.namized,"tg-kulis_az/"+posts[2]);
  assert.equal(state.arxiv,undefined);
  assert.deepEqual(fs.readdirSync(d),[]);
});
test("İlk üçlük uğursuz olsa da tamaşa növbəsi başqa filmin ehtiyatına keçmir, vaxt məhduddur",async t=>{
  const state={arxiv:{"tg-kulis_az/90":now-min}},d=dir(t);
  const k={...kat,sehneler:[film,...Array.from({length:7},(_,i)=>({...tamasa,post:String(i+10)}))]};
  const pencere=(vaxt,hal=state)=>S.tamasaNovbesi({state:hal,kino:[],kat:k,now:vaxt});
  assert.ok(pencere(now));
  assert.ok(pencere(now+19*min,structuredClone(state)));
  assert.equal(pencere(now+20*min),false);
  let count=0;
  const f=async url=>{
    if (!url.includes("?before=")) return cavab(tamasa);
    const post=String(Number(new URL(url).searchParams.get("before"))-1);
    assert.notEqual(post,"90");
    return ++count<7 ? {ok:false} : cavab({...tamasa,post});
  };
  t.mock.method(MD,"probe",()=>({audio:true,width:1280,height:720,duration:30}));
  const sec=n=>S.arxiv({state,kino:[],dir:d,kat:k,f,now:now+n*min,ehtiyat:"tg-kulis_az/90",yalnizTamasa:true});
  assert.equal(await sec(0),null);
  assert.equal(await sec(2),null);
  assert.equal((await sec(4)).tamasa,true);
  assert.equal(count,7);
  assert.equal(S.tamasaNovbesi({state,kino:[{id,film:tamasa.ad,t:now/1000,tamasa:true}],kat:k,now}),false);
  assert.equal(pencere(Date.parse("2026-12-31T19:58:00Z"),{}),false);
  assert.equal(pencere(Date.parse("2027-01-01T05:00:00Z")),true);
});
test("Dərc təsdiqi gözlənilən əsər başqa arxivdən və əvvəlki ehtiyatdan seçilmir",async t=>{
  let say=0;
  const sec=gozleyen=>S.arxiv({state:{},kino:[],dir:dir(t),now,kat,gozleyen,ehtiyat:id,
    yalnizTamasa:true,f:async()=>{say++;return cavab(tamasa);}});
  assert.equal(await sec([{id:"tg-kulis_az/999",film:"METRONPAJ"}]),null);
  assert.equal(await sec([{id,film:"Başqa"}]),null);
  assert.equal(say,0);
});
test("Diaqnostika cavab verməyəndə onun vaxtı ayrıca bərpa edilir",t=>{
  const d=dir(t),jobs=isci(t),state={...H.bos(),kino,arxivSonra:now+60*min};
  const sec=n=>S.namized(state,n,d,env,()=>{});
  sec(now); jobs[0].child.emit("error",new Error("offline"));
  assert.equal(state.montaj.tamasa.addim,"yarimciq");
  sec(now+29*min);
  assert.equal(jobs.length,1);
  sec(now+30*min);
  assert.equal(jobs[1].args[1],"sinaq");
  assert.equal(state.kinoSonra,undefined);
});
test("Cavabsız üç mənbə işçi dəyişsə də dördüncü tamaşanın yolunu tutmur",async t=>{
  const d=dir(t),posts=[],yaddas=[];
  const k={...kat,sehneler:[10,11,12,13].map(n=>({...tamasa,post:String(n),uzun:n===13}))};
  const f=async url=>{
    if (!url.includes("?before=")) return cavab(tamasa);
    const post=String(Number(new URL(url).searchParams.get("before"))-1);
    posts.push(post);
    return post==="13" ? cavab({...tamasa,post}) : {ok:false};
  };
  t.mock.method(MD,"probe",()=>({audio:true,width:1280,height:720,duration:30}));
  t.mock.method(D,"yaz",()=>({audio:true,dil:"az",dil_p:.99,soz:0,yalniz_dil:true,nitq_s:18}));
  const sina=(state,vaxt)=>S.ilkinBaxis({dir:d,state,kino,kat:k,now:vaxt,bagli:[],gozleyen:[],
    send:()=>{},f,saxla:()=>yaddas.push(structuredClone(state))});
  assert.deepEqual(await sina({},now),{bitdi:true,davam:true});
  assert.equal(posts.length,3);
  assert.equal(yaddas.length,3);
  const son=yaddas.at(-1);
  for (const n of [10,31]) {
    const state=structuredClone(son);
    assert.equal((await sina(state,now+n*min)).namized,"tg-kulis_az/13");
    assert.equal(posts.at(-1),"13");
    assert.equal(state.arxiv,undefined);
    assert.equal(state.arxivFasile,undefined);
    assert.equal(state.tamasaBaxis["tg-kulis_az/13"],undefined);
  }
  assert.equal(posts.length,5);
});
test("Qeyri-müəyyən dil altı saatlıq müsbət cavab sayılmır, boş arxiv tez yenilənir",async t=>{
  const d=dir(t),jobs=isci(t),state={...H.bos(),kino,arxivSonra:now+60*min};
  const k={...kat,sehneler:[10,11,12,13].map(n=>({...tamasa,post:String(n)}))};
  const f=async url=>cavab({...tamasa,post:String(Number(new URL(url).searchParams.get("before"))-1)});
  t.mock.method(MD,"probe",()=>({audio:true,width:1280,height:720,duration:30}));
  t.mock.method(D,"yaz",()=>({audio:true,dil:"az",dil_p:.45,soz:0,yalniz_dil:true,nitq_s:18}));
  const arxiv={},sec=n=>S.namized(state,n,d,env,()=>{});
  for (let i=0;i<2;i++) {
    const vaxt=now+i*10*min;
    sec(vaxt);
    const {child}=jobs[i];
    const r=await S.ilkinBaxis({dir:d,state:arxiv,kino,kat:k,now:vaxt,bagli:[],gozleyen:[],f,
      send:x=>child.emit("message",x)});
    assert.equal(r.namized,undefined);
    assert.ok(r.ehtiyat);
    assert.equal(r.davam,!i);
    child.emit("message",r);
    child.emit("exit",0);
    assert.equal(state.montaj.tamasa.namized,undefined);
    assert.equal(state.montaj.tamasa.ehtiyat,r.ehtiyat);
    assert.equal(state.montaj.tamasa.sonra,vaxt+(i ? 60 : 10)*min);
  }
  assert.ok(arxiv.tamasaAxtar);
  assert.equal(state.arxivSonra,now+20*min);
  assert.equal(state.kinoSonra,undefined);
  assert.equal(state.kinoEhtiyat,undefined);
  assert.deepEqual(state.posted,[]);
});
test("08:40 hazırlığı səhər tamaşaya ayrılmış 20 dəqiqəni sərf etmir",()=>{
  const state={},saat=Date.parse("2027-01-01T05:00:00Z");
  const s=n=>S.tamasaNovbesi({state,kino:[],kat,now:saat+n*min});
  assert.equal(s(-20),true);
  assert.equal(s(0),true);
  assert.equal(s(19),true);
  assert.equal(s(20),false);
  assert.equal(s(45),false);
  const ikinci=saat+7*60*min;
  const yeni=[{...kino[0],t:(saat+60*min)/1000}];
  const y=n=>S.tamasaNovbesi({state,kino:yeni,kat,now:ikinci+n*min});
  assert.equal(y(-20),true);
  assert.equal(y(19),true);
  assert.equal(y(20),false);
  assert.equal(y(30),false);
});
test("Boş arxiv təsdiqli kanalları növbə ilə axtarır, yalnız tanınmış tamaşanın fraqmentini götürür",async t=>{
  const k=K.siyahi(),d=dir(t),urls=[];
  k.eserler=S.repertuar(k);
  const esas=new Set([...k.arxivKanallari,...k.sehneler.map(s=>s.kanal)]);
  const ehtiyat=mod("video-kanal").menbeler().telegram.filter(m=>!esas.has(m.kanal));
  const m=ehtiyat[0],state={tamasaAxtar:true};
  let ad="Metronpaj",metn="tamaşasından səhnə",fayl=0;
  const f=async url=>{
    const u=new URL(url);
    if (u.hostname!=="t.me") {fayl++;return cavab(tamasa);}
    urls.push(u);
    if (u.pathname!=="/s/"+m.kanal) return {ok:false};
    const html=(await cavab({...tamasa,ad}).text()).replaceAll("kulis_az",m.kanal)
      .replace("Kulis.az",m.domen).replace("tamaşasından səhnə",metn);
    return {ok:true,text:async()=>html};
  };
  const tara=()=>S.tara({state,kat:k,now,f});
  assert.equal(await tara(),1);
  assert.ok(urls.length<=9);
  const id="tg-"+m.kanal+"/12";
  assert.equal(state.tapilan[id].ad,ad);
  assert.equal(fayl,0);
  urls.length=0;
  await tara();
  assert.ok(urls.some(u=>u.pathname==="/s/"+ehtiyat[1].kanal));
  const sec=()=>S.arxiv({dir:d,state:{tapilan:state.tapilan},kino:[],kat:k,now,f,
    bagli:k.sehneler.map(s=>"tg-"+s.kanal+"/"+s.post),yalnizTamasa:true});
  t.mock.method(MD,"probe",()=>({audio:true,width:1280,height:720,duration:30}));
  metn="tamaşasından reportaj";
  assert.equal(await sec(),null);
  assert.equal(fayl,0);
  metn="teletamaşasından fraqment";
  assert.equal((await sec()).id,id);
  assert.equal(fayl,1);
  ad="Repertuarda olmayan əsər";
  assert.equal(await S.tara({state:{tamasaAxtar:true},kat:k,now,f}),0);
  assert.equal(S.eser("“Qatarda” teletamaşasından fraqment. İfa edir - ifaçı",k.eserler),null);
  assert.equal(S.eser("“Qatarda” teletamaşasından... Bəstəkar: müəllif",k.eserler),null);
});
test("Fasilə vaxtı tapılan yeni tamaşa saatlıq taymeri gözləmədən yalnız diaqnostikanı oyadır",t=>{
  const d=dir(t),jobs=isci(t),state={...H.bos(),kino,montaj:{tamasa:{t:now-min,sonra:now+59*min}}};
  const sec=n=>S.namized(state,n,d,env,()=>{});
  sec(now);
  assert.equal(jobs[0].args[1],"tara");
  jobs[0].child.emit("message",{yeni:1,tamasaTapildi:true,davamEt:true});
  jobs[0].child.emit("exit",0);
  sec(now+min);
  assert.equal(jobs[1].args[1],"sinaq");
  assert.equal(state.kinoSonra,undefined);
  assert.deepEqual(state.posted,[]);
});
