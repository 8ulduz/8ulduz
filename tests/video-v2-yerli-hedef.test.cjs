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
    const hazir=R.plan(s,t+11*min,env);
    assert.ok(hazir.xeberYer);
    assert.ok(!hazir.az.includes("instagram"));
    assert.ok(!R.plan(s,t+16*min-1,env,x).az.includes("instagram"));
  }
  for(const n of ["instagram","facebook"]) assert.equal(Y.hesab(s.posted,now+12*3600e3,n).say,40);
});
