"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const v=n=>require("../.github/scripts/v2/"+n+".cjs");
const Y=v("yerli-xeber"),Q=v("qayda"),H=v("hal"),R=v("ritm"),M=v("montaj");
const now=Date.parse("2027-01-01T04:00:00Z"),min=60000;
const env={VIDEO_YERLI_XEBER:"1",VIDEO_META_REDAKSIYA:"1",VIDEO_AZ_BOLGU:"minimum",VIDEO_V2_MONTAJ:"1"};
const az={id:"tg-apa_az/345",nov:"tg",m:"xeber",kanal:"apa_az",title:"Gəncədə yeni körpü açıldı",_yerli:true,
  yerliXeber:true,xeberSon:now+5*min,hash:"a".repeat(64),temizIz:"b".repeat(64),publishedAt:new Date(now-min).toISOString()};
test("Mənbə ölkə sübutu deyil, yerli hadisə mətn və kadra görə seçilir",()=>{
  for (const title of ["Bakıda yol təmir olunur","Gəncədə küçə bağlanıb","Dənizkənarı Milli Parkda konsert keçirilib",
    "Şəmkirdəki yeni yol açıldı","Türkiyənin Naxçıvandakı Baş Konsulluğunda yanğın baş verib",
    "Azərbaycanda karantin qaydaları dəyişib","В Баку открыли дорогу","Şəkidə tədbir keçirilib"]) {
    assert.equal(Y.tesdiq({title},{azXeber:true}),true,title);
    assert.equal(Y.tesdiq({title},{azXeber:false}),false);
  }
  for (const title of ["İranın cənubunda güclü partlayışlar baş verib","Tesla robotları futbol oynayır",
    "Azərbaycandan olan şəxs Türkiyədə saxlanılıb","Tibetdə iri dəri nehrə","Azərbaycanlı sürücü Moskvada qəzaya düşüb",
    "Şəbnəm Tovuzlu klipini göstərdi","Telegram yenilik elan etdi","Qazaxıstanda yollarda buzlanma var",
    "В Польше прошли выборы @mediaaznews","https://baku.az/az/baki #Bakı","Bakı TV: Fransanın Strasburq şəhərində hadisə"]) {
    const x={...az,title,_az:true,_yerli:Y.mekan({title})};
    assert.equal(Y.tesdiq(x,{azXeber:true}),false,title);
    assert.equal(Q.avtomatik(x),false,title);
  }
  assert.equal(Y.tesdiq({title:"Yeni xətt açıldı"},{azXeber:true,tesvir:"Bakı metrosunda yeni xətt açılıb"}),true);
  assert.equal(Y.tesdiq(az,{azXeber:true,basliq:"İstanbulda hadisə"}),false);
  assert.equal(M.namelum({...az,_yerli:false},now),false);
});
test("40 təsdiqlənmiş yerli xəbər üçün 12 saatlıq sayğac gecəyarısını keçir, iki hesab müstəqildir",()=>{
  const rows=Array.from({length:40},(_,i)=>({...az,id:String(i),pay:"az",hash:"h"+i,t:0,
    nets:["instagram"],vaxt:{instagram:now-i*18*min},metaId:{instagram:"ig"+i}}));
  const p=rows[0];
  const qeyri=[{kino:true},{pay:"sahib"},{proqnoz:"2027-01-02"},{botTesdiq:true},{yerliXeber:undefined},
    {vaxt:{instagram:now-12*3600e3}},{vaxt:{instagram:now+1}},{nets:[]},{hash:p.hash},{id:p.id},{metaId:p.metaId}];
  const hamisi=rows.concat(qeyri.map((x,i)=>({...p,id:"x"+i,hash:"x"+i,metaId:{instagram:"x"+i},...x})));
  assert.deepEqual(Y.hesab(hamisi,now),{saat:12,hedef:40,say:40,qalan:0,son:now});
  assert.equal(Y.hesab(hamisi,now,"facebook").say,0);
  assert.equal(Y.hesab(rows,now+18*min).say,39);
  const son={...p,t:now/1000};
  const s={...H.bos(),posted:[son]};
  assert.ok(!R.plan(s,now+15*min-1,env,az).az.includes("instagram"));
  assert.ok(R.plan(s,now+15*min,env,az).az.includes("instagram"));
  assert.ok(R.plan(s,now+min,env,az).az.includes("facebook"));
});
test("Yekun rezerv yeri naməlum olan və ya vaxtı bitən video üçün bağlanır",async()=>{
  const sec=x=>H.rezerv(H.bos(),x,{env,now});
  for(const v of [{_yerli:null},{yerliXeber:undefined},{xeberSon:now},{title:"Parisdə Azərbaycan bayrağı qaldırıldı"}])
    assert.match((await sec({...az,...v})).sebeb,/yerli hadisə/);
  assert.ok((await sec(az)).ok);
});
test("Qalan Instagram hesabı hər dövrədə rezervlə dolmur, təsdiqsiz cəhd açılmır",()=>{
  const ilk={...az,nets:["facebook"],pay:"az"};
  const row={...az,capraz:true,nets:[],hedefler:["instagram"],bitdi:now};
  const sec=(rows,t)=>Y.catdirilaBiler(rows,"instagram",t);
  assert.ok(sec([ilk],now));
  assert.ok(!sec([ilk,row],now+min-1));
  assert.ok(sec([ilk,row],now+min));
  assert.ok(!sec([ilk,row,{...row,bitdi:now+min}],now+2*min));
  for(const x of [{nets:["instagram"]},{cehdVaxt:{instagram:now}},{proses:true}])
    assert.ok(!sec([ilk,{...row,...x}],now+min));
  assert.ok(!sec([ilk],az.xeberSon));
  assert.ok(!sec([{...ilk,yerliXeber:undefined}],now));
});
test("Hər iki hesab 12 saatda 40 ayrı yerli qəbz ala bilir, 15 dəqiqəlik ara qorunur",()=>{
  const s=H.bos();
  for (let i=0;i<40;i++) {
    const t=now+i*18*min;
    const x={...az,id:"tg-apa_az/"+(1000+i),hash:"video-"+i,xeberSon:t+5*min};
    const pay=R.plan(s,t,env,x);
    assert.ok(pay.az.includes("instagram") && pay.az.includes("facebook"));
    H.qeydPost(s,x,t,["facebook","instagram"]);
    s.posted.at(-1).vaxt={instagram:t+60000,facebook:t+30000};
    s.posted.at(-1).metaId={instagram:String(5000+i),facebook:String(9000+i)};
    const hazir=R.plan(s,t+11*min,env);
    assert.ok(hazir.xeberYer);
    assert.ok(!hazir.az.includes("instagram"));
    assert.ok(!R.plan(s,t+16*min-1,env,x).az.includes("instagram"));
  }
  for(const n of ["instagram","facebook"]) assert.equal(Y.hesab(s.posted,now+12*3600e3,n).say,40);
});

test("YouTube qəbzindən sonra Facebook gözləyirsə, Instagram dərhal açıla bilər",()=>{
  const C=v("capraz");
  const ilk={...az,t:now/1000,pay:"az",nets:["youtube"]};
  const fb={...ilk,nets:[],capraz:true,hedefler:["facebook"],bitdi:now};
  const s={posted:[ilk,fb]};
  assert.deepEqual(C.qalan(ilk,now,s),["facebook","instagram"]);
  assert.deepEqual(C.aciqHesablar(ilk,now,s,env),["instagram"]);
  assert.deepEqual(C.aciqHesablar(ilk,now+min,s,env),["facebook","instagram"]);
  fb.cehdVaxt={facebook:now};
  assert.deepEqual(C.aciqHesablar(ilk,now+min,s,env),["instagram"]);
  assert.deepEqual(C.aciqHesablar(ilk,ilk.xeberSon,s,env),[]);
});
test("Hədəfdən geri qalan hər hesab üçün montaj 9 dəqiqə qabaq açılır",()=>{
  for(const [a,b] of [["instagram","facebook"],["facebook","instagram"]]) {
    const s=H.bos();
    s.fasileSon={youtube:now+60*min};
    for(let i=0;i<40;i++) {
      const t=now-(6+18*i)*min;
      const nets=i===0 ? [a,b] : [a];
      H.qeydPost(s,{...az,id:"x"+i,hash:"h"+i},t,nets);
      s.posted.at(-1).vaxt=Object.fromEntries(nets.map(n=>[n,t]));
      s.posted.at(-1).metaId=Object.fromEntries(nets.map(n=>[n,String((n===a?5000:9000)+i)]));
    }
    assert.equal(Y.hesab(s.posted,now,a).say,40);
    assert.equal(Y.hesab(s.posted,now,b).say,1);
    assert.equal(R.plan(s,now-1,env).xeberYer,false);
    assert.equal(R.plan(s,now,env).xeberYer,true);
    assert.deepEqual(R.plan(s,now,env).az,[]);
    s.fasileSon[b]=now+60*min;
    assert.equal(R.plan(s,now,env).xeberYer,false);
  }
});
test("İlk hesab vaxtında açılırsa, ikinci hesab yükləmə vaxtını əlindən almır",()=>{
  const ilk=now-7*min, a=now+2*min, b=a+15000;
  const pay={metaVaxt:[a,b]};
  assert.equal(R.xeberGozlesin(pay,now,ilk),true);
  assert.equal(R.xeberGozlesin(pay,a,ilk),false);
  assert.equal(R.xeberGozlesin(pay,a,ilk+15000),true);
  assert.equal(M.namelum({...az,_yerli:null,_derc:ilk},now),true);
  assert.equal(M.namelum({...az,_yerli:null,_derc:ilk},ilk+10*min),false);
});

test("Regional məkanlar iki dildə tanınır, təkcə hesabın adı kifayət etmir",()=>{
  for (const title of ["Qobuda evdə çat yarandı","Qobu qəsəbəsində yol açıldı","Gəbədəy ağ örpəyə büründü",
    "В Гобу произошел оползень","В Агджабеди прошёл концерт","В Сабаильском районе Баку закрыли дорогу",
    "Бакинское метро в новогоднюю ночь","На севере Азербайджана выпал снег"]) {
    assert.equal(Y.mekan({title}),true,title);
    assert.ok(!Y.tesdiq({title},{azXeber:false}));
  }
  for(const title of ["В Ницце показали фильм о бакинском метро","Во Франции прошла выставка о Баку",
    "Новый год @bakutvru","Произошло в ОАЭ, видео из Баку","Gəncənin sakini İstanbulda saxlanılıb",
    "В Индии выпал снег","Sarayda qəbul keçirilib","Yeni yol #Qobuda"]) {
    assert.ok(!Y.tesdiq({title},{azXeber:true}),title);
  }
});

test("Eyni videonu üç mənbə paralel gətirəndə yalnız bir dərc rezervi açılır",async()=>{
  const s=H.bos();
  const rows=[az,{...az,id:"ig-1234567",nov:"ig",title:"Gəncədə körpü istifadəyə verildi"},
    {...az,id:"rss-korpu",nov:"rss",title:"Gəncədə nəqliyyat yeniləndi"}];
  const res=await Promise.all(rows.map(x=>H.rezerv(s,x,{now,env})));
  assert.equal(res.filter(a=>a.ok).length,1);
  assert.equal(s.posted.length,1);
  assert.equal(s.posted[0].hash,az.hash);
  assert.equal((await H.rezerv(s,rows[2],{now:now+60000,env})).ok,false);
});

test("Tufandağ yolu və rusca rayon adları mənbə seçimindən kadr yoxlamasına çatır",()=>{
  for (const title of ["Tufandağ istiqamətində uzun tıxac müşahidə olunur", "В Гедабейском районе идёт снег",
    "В направлении Туфандага возник затор", "В городе Сабирабад горит магазин",
    "Biləcəridə qatar dayanıb","Şüvəlan qəsəbəsində yeni yol açıldı"]) {
    const x={title,nov:"tg",m:"xeber"};
    assert.equal(Q.azHadise(x),true,title);
    assert.equal(Y.mekan(x),true,title);
    assert.equal(Y.tesdiq(x,{azXeber:true}),true,title);
    for (const h of [{azXeber:false},{azXeber:true,menbeHal:"zidd"},{azXeber:true,tesvir:"В Москве прошла выставка"}])
      assert.equal(Y.tesdiq(x,h),false,title);
  }
  for(const title of ["Şahdağ komandası qalib gəldi","Səbail futbolçusunun transferi","“Səbail”in hücumçusu hava limanında saxlanıldı",
    "На Кубе рассказали о Баку","В Египте собрались жители Баку","В Москве показали фильм о Туфандаге",
    "@gedebey #Tufandağ https://az.az/Biləcəridə"]) assert.notEqual(Y.mekan({title}),true,title);
});
test("Tarif və nəqliyyat siqnalı yalnız kadr yoxlamasını tezləşdirir",()=>{
  const x={title:"İctimai nəqliyyatda aylıq abunəlik tətbiq ediləcək",nov:"tg",m:"xeber",_yerli:null};
  assert.ok(Y.yoxlamaSirasi(x));
  assert.equal(Y.mekan(x),null);
  assert.ok(!Q.avtomatik(x));
  assert.ok(!Y.tesdiq(x,{azXeber:true}));
  assert.ok(Y.tesdiq(x,{azXeber:true,tesvir:"Bakı metrosunda yeni qayda tətbiq edilir"}));
  assert.ok(!Y.yoxlamaSirasi({...x,title:"Moskvada ictimai nəqliyyatda yenilik"}));
});

test("Arxiv və xatırlatma yeni dərc vaxtı ilə yerli hadisəyə çevrilmir",async()=>{
  for(const title of ["Bakının 20 il əvvəlki görüntüləri nostalji yaşatdı",
    "Bu gün Azərbaycanın Milli Qəhrəmanının 52 yaşı tamam olacaqdı.",
    "Milli Qəhrəman 1975-ci il yanvarın 2-də Qəbələdə anadan olub.",
    "Gəncədə arxiv kadrları yayıldı","Архивные кадры из Баку"]){
    const x={...az,title};
    assert.ok(!Y.tesdiq(x,{azXeber:true,basliq:"Bakıda tədbir keçirilib"}));
    assert.ok(!Y.tesdiq(az,{azXeber:true,tesvir:title}));
    assert.match((await H.rezerv(H.bos(),x,{env,now})).sebeb,/yerli hadisə/);
    assert.equal(Y.hesab([{...x,pay:"az",nets:["instagram"],vaxt:{instagram:now},metaId:{instagram:"787"}}],now).say,0);
  }
  for(const title of ["Bakıda anım mərasimi keçirildi. Bu gün onun 52 yaşı tamam olacaqdı.",
    "Gəncədə 20 il əvvəl tikilmiş məktəb yenidən açılıb","Bakıda Dövlət Arxivinin yeni binası açılıb"])
    assert.ok(Y.tesdiq({title},{azXeber:true}),title);
});
test("Yalnız həmin hesabın həqiqi qəbzi sayılır",()=>{
  const x={...az,pay:"az",nets:["instagram","facebook"],vaxt:{instagram:now,facebook:now},metaId:{facebook:"1234"}};
  for(const q of [undefined,null,"","   "]) assert.equal(Y.hesab([{...x,metaId:{instagram:q}}],now).say,0);
  assert.equal(Y.hesab([x],now).say,0);
  assert.equal(Y.hesab([x],now,"facebook").say,1);
  assert.equal(Y.hesab([x,{...x,metaId:{instagram:"123"}}],now).say,1);
});
test("Açıq xarici məkan və xarici müraciət yerli yoxlama növbəsinə düşmür",()=>{
  for(const title of ["Təl-Əvivdə partlayış baş verib","Bağdaddakı səfirlik","Əbu-Dabidə səfər",
      "Власти ОАЭ призвали жителей укрыться","В Тель-Авиве слышны взрывы"]){
    const x={...az,title,_yerli:Y.mekan({title})};
    assert.equal(x._yerli,false,title);
    assert.equal(M.namelum(x,now),false);
  }
  assert.ok(Y.tesdiq({title:"Bakıda Təl-Əviv reysinin sərnişinləri qarşılandı"},{azXeber:true}));
});

test("Hazır yerli xəbər müvəqqəti GET xətasından sonra son jurnal ilə bir dəfə rezerv olunur",async()=>{
  let oxu=0,yazi=0;
  const state=H.bos(), vaxt=now+2000;
  const fetch=async(u,o)=>{
    if(o.method==="PUT"){
      yazi++;
      assert.equal(JSON.parse(o.body).sha,"yeni");
      return {status:200};
    }
    if(!oxu++) return {status:503};
    return {ok:true,json:async()=>({sha:"yeni",content:Buffer.from('{"posted":[]}').toString("base64")})};
  };
  const r=await H.rezerv(state,{...az},{env:{...env,GITHUB_ACTIONS:"true",GITHUB_TOKEN:"test"},
    fetch,now,saat:()=>vaxt,yoxla:()=>""});
  assert.equal(r.ok,true,r.sebeb);
  assert.equal(r.rezervVaxt,vaxt);
  assert.deepEqual([oxu,yazi,state.posted.length,state.posted[0].t],[2,1,1,vaxt/1000]);
});
test("Jurnal bərpa ediləndə təkrar, fasilə, vaxt və giriş məhdudiyyəti qorunur",async()=>{
  await Promise.all(["təkrar","fasilə","vaxt","icazə","yazı"].map(async hal=>{
    let oxu=0,yazi=0;
    const state=H.bos();
    const posted=hal==="təkrar"?[{...az,pay:"az",t:now/1000-5,nets:["instagram"]}]:[];
    const fetch=async(u,o)=>{
      if(o.method==="PUT"){yazi++;return {status:503};}
      oxu++;
      if(hal==="icazə")return {status:403};
      if(oxu===1 && hal!=="yazı")throw Error("timeout");
      return {ok:true,json:async()=>({sha:"son",content:Buffer.from(JSON.stringify({posted})).toString("base64")})};
    };
    const r=await H.rezerv(state,{...az},{env:{...env,GITHUB_ACTIONS:"true",GITHUB_TOKEN:"test"},
      fetch,now,saat:()=>hal==="vaxt"?az.xeberSon-500:now+2000,yoxla:()=>hal==="fasilə"?"ümumi fasilə":""});
    assert.equal(r.ok,false,hal);
    assert.equal(yazi,hal==="yazı"?1:0,hal);
    if(hal!=="yazı")assert.equal(oxu,hal==="təkrar"?2:1,hal);
  }));
});

test("Xarici zərbə və sığınacaq xəbərləri Meta üçün yerli kadr sırasına girmir",()=>{
  for(const title of ["İran İsrailə ballistik raketlə zərbə endirib","Tehran aeroportu vuruldu",
    "ABŞ İranın hərbi obyektlərinə intensiv zərbələr endirdi","Иран атаковал Израиль баллистической ракетой",
    "BƏƏ hakimiyyəti sakinlərə xəbərdarlıq etdi","İrana qarşı hərbi əməliyyat başladı"]) {
    assert.equal(Y.mekan({title}),false,title);
  }
  assert.equal(Y.mekan({title:"Bakıda İrana qarşı hərbi əməliyyatla bağlı görüş keçirildi"}),true);
  assert.equal(Y.mekan({title:"Paytaxtda qar əyləncəsini metroda yaşadan uşaqlar"}),null);
});
test("YouTube qəbzindən sonra iki Meta hesabı eyni montajdan paralel bərpa edilir",async t=>{
  const fs=require("node:fs"),path=require("node:path"),C=v("capraz"),B=v("boru");
  const dir=fs.mkdtempSync(path.join(require("node:os").tmpdir(),"meta-"));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const file=path.join(dir,"hazir.mp4");
  fs.writeFileSync(file,"eyni montaj");
  const caprazIz=v("media").hash(file);
  const vaxt=Date.now();
  const hazir={...az,xeberSon:vaxt+300000,t:Math.floor(vaxt/1000)-60,nets:["youtube"],pay:"az",caprazIz};
  assert.ok(C.saxla(dir,hazir.id,file));
  for(const bagli of ["","instagram","facebook"]){
    const state=H.bos(), log=[], calls=[];
    state.posted.push({...hazir,...(bagli && {cehdVaxt:{[bagli]:vaxt-20000}})});
    const opts={now:vaxt,siyaset:()=>"",tekrar:{silinibOxu:()=>[],silinibTekrar:()=>""},eman:{blokSebebi:()=>""},
      paylas:async(file,x,{yalniz})=>{calls.push(yalniz);return yalniz.map(net=>({net,id:"123456"}));}};
    const run=()=>B.caprazGonder({state,dir,env,now:vaxt,log:s=>log.push(s),f:async()=>{throw Error("offline")},opts});
    await run();
    await run();
    assert.deepEqual(calls,[["facebook","instagram"].filter(n=>n!==bagli)],log.join(" / "));
  }
});

test("Demon altıncı və yeddinci yerli xəbəri də fasiləsiz hər iki hesaba buraxır",async()=>{
  const s=H.bos(), nets=["facebook","instagram"];
  let e;
  await v("demon").birDovr({state:s,now,env,log(){},boruFn:async d=>{
    e=d.env;
    return {quru:true,secimMs:1};
  }});
  for(let i=0;i<7;i++){
    const t=now+i*3*min;
    const x={...az,id:"tg-apa_az/"+(3000+i),hash:"video-"+i,xeberSon:t+5*min};
    const hazir=R.plan(s,t,e);
    assert.equal(R.xeberGozlesin(hazir,t,t-min),false);
    for(const n of nets) {
      assert.ok(hazir.az.includes(n));
      assert.ok(R.plan(s,t,e,x).az.includes(n));
      assert.equal(R.xeberHeddi(s,n,x,e,t),false);
    }
    H.qeydPost(s,x,t,nets);
    Object.assign(s.posted.at(-1),{vaxt:{instagram:t+30000,facebook:t+20000},
      metaId:{instagram:String(6000+i),facebook:String(8000+i)}});
  }
  const t=now+20*min;
  for(const n of nets) assert.equal(Y.hesab(s.posted,t,n).say,7);
  assert.ok(!R.plan(s,t,e,{kino:true}).diger.includes("instagram"));
  assert.ok(!R.plan(s,t,e,{id:"x"}).az.includes("instagram"));
  s.fasileSon={instagram:t+min};
  const q={...az,xeberSon:t+4*min,id:"tg-apa_az/9900",_capraz:true};
  assert.deepEqual(R.plan(s,t,e,q).az.filter(n=>nets.includes(n)),["facebook"]);
  assert.ok(R.xeberHeddi(s,"instagram",q,e,t));
  assert.ok(R.plan(s,t+min,e,q).az.includes("instagram"));
  assert.doesNotMatch(R.hesabat(R.plan(s,t+min,e)),/15 dəq ara|7[/]4/);
});

test("Hazır yerli xəbər ləng yeni lentdən əvvəl rezervə çatır və ikinci dəfə başlamır",async t=>{
  const fs=require("node:fs"),path=require("node:path"),B=v("boru");
  const dir=fs.mkdtempSync(path.join(require("node:os").tmpdir(),"teze-"));
  const file=path.join(dir,"video.mp4");
  fs.writeFileSync(file,"hazır görüntü");
  const state=H.bos(),sec={...az},ilk=now-min,iz=v("qaralama").iz(file);
  let burax;
  const lent=new Promise(r=>burax=r),calls=[];
  const hazir={id:sec.id,yer:dir,ilk,msg:{hazir:{sec,ilk,iz,tEnd:ilk+1000}}};
  M.isler.set("xeber",hazir);
  t.after(()=>{burax();M.isler.delete("xeber");fs.rmSync(dir,{recursive:true,force:true});});
  const opts={state,dir,now,env:{...env,VIDEO_V2_CANLI:"1",VIDEO_META_SERBEST:"1"},log(){},oyat(){},
    fetch:async()=>{throw Error("offline");},siyaset:()=>"",eman:{blokSebebi:()=>"",istisnaVar:()=>false},
    tekrar:{silinibOxu:()=>[],silinibTekrar:()=>""},
    rezerv:async(s,x)=>{calls.push(x.id);return {ok:false,sebeb:"sınaq"};},
    topla:async()=>{await lent;return {namized:[],rss:[]};}};
  const run=B.boru(opts);
  await new Promise(r=>setImmediate(r));
  const evvel=calls.slice();
  burax();
  await run;
  assert.deepEqual(evvel,[sec.id]);
  assert.deepEqual(calls,[sec.id]);
});
test("Hər Meta növbəsi ayrıca işləyir, eyni hesabda başlayan iş və şəxsi əmr qorunur",async()=>{
  const C=v("catdir"),s=[];
  for(const net of ["instagram","facebook","instagram-hazirliq"]) {
    s.length=0;
    let burax;
    const ilk=C.hesab(net,{},()=>new Promise(r=>burax=r));
    await new Promise(r=>setImmediate(r));
    const t=Date.now(), q=(ad,x)=>C.hesab(net,x,()=>s.push(ad));
    const isler=[q("digər",{}),q("son",{...az,xeberSon:t+180000}),q("tez",{...az,xeberSon:t+50000}),
      q("ikinci",{...az,xeberSon:t+50000}),q("şəxsi",{sahib:true}),q("keçib",{...az,xeberSon:t-1})];
    await C.hesab(net==="facebook"?"instagram":"facebook",{},()=>s.push("ayrı"));
    assert.deepEqual(s,["ayrı"]);
    burax();
    await Promise.all([ilk,...isler]);
    assert.deepEqual(s,["ayrı","şəxsi","tez","ikinci","son","digər"]);
  }
});
test("Bakı–Qazax vaxtları ilə köhnə ritm gözlədir, hazır yerli xəbər hər iki hesab üçün açıqdır",()=>{
  const state=H.bos(),ilk=Date.parse("2027-01-02T10:24:33+04:00");
  const t=ilk+280000, x={...az,xeberSon:ilk+600000,publishedAt:new Date(ilk).toISOString()};
  const vaxt={facebook:ilk-372000,instagram:ilk-358000};
  state.posted=[{id:"evvel",pay:"az",yerliXeber:true,t:Math.floor(vaxt.facebook/1000),nets:Object.keys(vaxt),vaxt}];
  const e={...env,VIDEO_META_SERBEST:"1"};
  for(const n of Object.keys(vaxt)){
    assert.equal(R.plan(state,t,env,x).hesablar[n].xeberVaxt,vaxt[n]+15*min);
    assert.ok(R.plan(state,t,e,x).az.includes(n));
    assert.equal(R.xeberHeddi(state,n,x,e,t),false);
  }
  assert.equal(R.xeberGozlesin(R.plan(state,t,e),t,ilk),false);
});
