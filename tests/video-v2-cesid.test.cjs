"use strict";
const test=require("node:test"), assert=require("node:assert/strict");
const {bolme,tarix}=require("../.github/scripts/v2/movzu.cjs");
const Q=require("../.github/scripts/v2/qayda.cjs");
const MV=require("../.github/scripts/v2/movzu.cjs");
const H=require("../.github/scripts/v2/hal.cjs");
const now=Date.parse("2026-12-31T10:00:00Z"), deq=60000;
const xeber=(id,title,elave={})=>({id,title,pay:"az",t:(now-deq)/1000,nets:["facebook"],...elave});
const video=(id,title)=>({id,title,hash:id,nov:"tg",m:"xeber",_az:true,publishedAt:new Date(now-deq).toISOString()});

test("Qaraj və yol xəbəri fərqli hadisə ola bilər, amma ikisi eyni mövzu növbəsinə düşür",async()=>{
  const s=H.bos(), env={VIDEO_META_REDAKSIYA:"1",VIDEO_AZ_BOLGU:"minimum",TIKTOK:"0"};
  const a=video("a","Bakıda qarajın divarı avtomobilin üzərinə uçub");
  const b=video("b","Samuxda iki yük maşını toqquşub");
  const c=video("c","Şəkidə yeni musiqi məktəbi açıldı");
  const [ilk,ikinci]=await Promise.all([H.rezerv(s,a,{env,now}),H.rezerv(s,b,{env,now})]);
  assert.ok(ilk.ok,ilk.sebeb);
  assert.equal(ikinci.ok,false);
  assert.match(ikinci.sebeb,/avtomobil mövzusu/);
  await H.bitir(s,a,now,["facebook"],env);
  assert.equal(Q.tekrar(b,s,now), "");
  assert.ok(MV.novbe(b,s,now+59*deq));
  assert.equal(MV.novbe(b,s,now+60*deq),"");
  assert.equal(MV.novbe(c,s,now),"");
  for(const flag of ["_capraz","sahib","botTesdiq","tesdiqli"])
    assert.equal(MV.novbe({...b,[flag]:true},s,now),"");
  assert.equal((await H.rezerv(s,c,{env,now:now+1000})).ok,true);
});

test("Yeni mövzu eyni mənbədən gəlsə də təkrar mövzunu qabaqlayır, futbol xəbəri önbaxışdan ayrıdır",()=>{
  const s=H.bos(),a=video("a","Bakıda məktəb açıldı"),b=video("b","Gəncədə universitet açıldı");
  const c={...video("c","Yerli güləşçi qızıl medal qazandı"),hesab:"yerli"};
  H.qeydPost(s,a,now-deq,["facebook","instagram"]);
  assert.equal(MV.sira([b,c],s,now,Q.azSayilir)[0],c);
  const f=video("f","Azərbaycan futbol komandası yarışın qalibi oldu");
  assert.equal(MV.uygun(f,s,now,Q.avtomatik(f)),true);
  assert.equal(MV.uygun(f,s,now,false),false);
});

test("Avtomobil, yol hadisəsi, qaraj və təhlükəli manevr eyni mövzudur",()=>{
  for (const title of [
    "Kənar dairəvi yolda qəza",
    "Samuxda baş verən yol-nəqliyyat hadisəsi nəticəsində altı nəfər xəsarət alıb.",
    "Bakıda binanın qarajında divar “Range Rover”in üstünə aşdı",
    "Bakıda çoxmərtəbəli binalardan birinin yeraltı qarajında divarın bir hissəsi uçub.",
    "Bakıda iki avtomobil toqquşdu, hadisə müşahidə kamerasına düşdü",
    "Nizami rayonunda sürücü qırmızı işıqda keçdi",
    "Salyanda maşın su kollektoruna aşdı", "Taksi yandı", "Hövsanda BMW X5 alışdı",
    "Sumqayıtda piyadanı vurub qaçdı", "Qəza anı kameraya düşdü",
    "Moskva prospektində sıxlıq yaranıb", "BDYPİ xəbərdarlıq etdi", "В Баку произошло ДТП"
  ]) assert.equal(bolme({title}),"avtomobil",title);
  assert.equal(bolme({title:"Görüntülər yayıldı",text:"Yol patrul xidməti reyd keçirdi"}),"avtomobil");
  assert.equal(bolme({title:"Bakıda yük maşını yandı",bolme:"hadise"}),"avtomobil");
});

test("Ünvan, mənbə, qeyri-avtomobil qəzası və məcazi ifadələr maşın sayılmır",()=>{
  for (const title of [
    "Uğura gedən yol", "Məktəbin qarşısında müşahidə kamerası quraşdırıldı",
    "Küçədə festival başladı", "Azadlıq prospektində sərgi açıldı", "Bakı metrosunda yeni qatar",
    "Təyyarə qəzası kameraya düşdü", "Dəmir yolunda qatarlar toqquşdu", "Dəmir yol qəzası araşdırılır",
    "Qaz kəmərində qəza baş verdi", "Küçədə qəzalı bina söküldü",
    "Qabyuyan maşın alışdı", "Maşın öyrənməsi üzrə bilik yarışı", "Tikiş maşını sərgisi",
    "Xəbərin davamı https://avtomobil.az/dyp @surucu"
  ]) assert.notEqual(bolme({title,source:"Avtosfer.az"}),"avtomobil",title);
  for(const [title,q] of [
    ["Bakıda məktəb açıldı","tehsil"], ["Bakıda xəstəxana təmir edildi","sehiyye"],
    ["Gəncədə konsert keçirildi","medeniyyet"],["Yerli boksçular qalib gəldilər","idman"],
    ["Yeni peyk orbitə çıxarıldı","texnologiya"],["Milli parkda ceyranlar","tebiet"],
    ["Bakı metrosunda yeni qatar","neqliyyat"],["Yerli bazarda qiymətlər ucuzlaşdı","iqtisadiyyat"],
    ["İlham Əliyev yeni avtomobil yolunu açdı","prezident"]
  ]) assert.equal(bolme({title}),q,title);
});

test("Hər media bir dəfə sayılır, ayrıca hesab qəbzi və köhnə jurnal mövzunu təkrarlamır",()=>{
  const title="Qubada iki avtomobil toqquşdu";
  const x=xeber("a",title,{hash:"bir",nets:["instagram","facebook"],bolme:"neqliyyat"});
  const state={evvel:[x],posted:[
    {...x,capraz:true,hash:"",nets:["youtube"]}, {...x,id:"b"},
    xeber("c","Bakıda məktəb açıldı",{az:true,pay:undefined}),
    xeber("d","Bakıda yeni avtobus xətti işə düşdü",{t:(now-60*deq)/1000}),
    xeber("e","Yerli bazarda qiymətlər",{t:(now-70*deq)/1000,vaxt:{facebook:now-7*deq}})
  ]};
  assert.deepEqual(Object.fromEntries(tarix(state,now)),{avtomobil:1,tehsil:1,iqtisadiyyat:1});
  assert.equal(tarix(state,now,2*3600e3).get("avtomobil"),2);
  assert.equal(tarix(state,now,5*deq).has("iqtisadiyyat"),false);
});

test("Sahib, təsdiq, proqnoz, qaralama və vaxtı keçmiş rezerv mövzu növbəsini tutmur",()=>{
  const rows=[
    {sahib:true},{pay:"sahib"},{nov:"sahib"},{botTesdiq:true},{tesdiqli:true},{pay:"diger"},
    {proqnoz:"2027-01-01"},{nov:"hava"},{kino:true},{nets:["tiktok"]},
    {nets:[],cehdVaxt:{facebook:now-deq}},
    {nets:[],proses:true,hedefler:["tiktok"]},
    {nets:[],proses:true,t:(now-Q.PROSES_XEBER_MS)/1000},
    {nets:[],proses:true,t:(now+deq)/1000}
  ];
  const posted=rows.map((e,i)=>xeber(String(i),"Sürücü saxlanıldı",e));
  assert.equal(tarix({posted},now).size,0);
  posted.push(xeber("yeni","Kənar dairəvi yolda qəza",{proses:true,nets:[],hedefler:["instagram"]}));
  assert.equal(tarix({posted},now).get("avtomobil"),1);
});
