"use strict";
const test = require("node:test"), a = require("node:assert/strict");
const v=n=>require("../.github/scripts/v2/"+n+".cjs");
const H=v("hal"),Q=v("qayda"),MV=v("movzu");
const now=Date.parse("2026-12-14T19:00:00Z");
const video=(id,title,hesab)=>({id,title,nov:"tg",m:"xeber",hesab,publishedAt:new Date(now-30000).toISOString()});
test("Prezident mövzusu başlığın və kanalın dəyişməsi ilə ikinci yer tutmur",async()=>{
  const s=H.bos();
  const x=video("1","Prezident İlham Əliyev Mayamidə xarici jurnalistin suallarını cavablandırıb","xqazeti");
  const y=video("2","İlham Əliyev sammitdə Trampın çıxışına münasibət bildirib","oxuaze");
  H.qeydPost(s,x,now-104*60000,["instagram"]);
  a.equal(s.posted[0].lider,true);
  a.match(Q.tekrar(y,s,now),/5 başqa/);
  a.match(Q.tekrar(video("B","Azərbaycan və Türkiyə prezidentləri G20 Sammitində"),s,now),/5 başqa/);
  a.match(Q.tekrar(video("C","Azərbaycan Prezidenti Mayamidə görüş keçirdi"),s,now),/5 başqa/);
  a.match(Q.tekrar(video("R","Ильхам Алиев выступил на саммите"),s,now),/5 başqa/);
  a.equal(Q.tekrar({...y,sahib:true},s,now),"");
  for(let i=0;i<5;i++){
    a.match(Q.tekrar(y,s,now),/5 başqa/);
    H.qeydPost(s,video("x"+i,"Bakı metrosunda sərnişinlərin istifadəsinə yeni qatar verildi "+i),now-10000+i*1000,["facebook"]);
  }
  a.equal(Q.tekrar(y,s,now),"");
  const t=H.bos();
  H.qeydPost(t,x,now-5000,[]);
  a.equal(MV.limit(y,t,now),"");
  const p=H.bos();
  a.equal((await H.rezerv(p,x,{env:{},now,fetch:async()=>null})).ok,true);
  a.match((await H.rezerv(p,y,{env:{},now,fetch:async()=>null})).sebeb,/5 başqa/);
});
test("Fərqli soyad daşıyıcıları, xarici prezidentlər və adi sözlər yerli xəbər kimi tanınmır",()=>{
  for(const t of ["ABŞ Prezidenti Donald Tramp","Gürcüstan Prezidenti çıxış etdi","Samir Əliyev idman yarışında","Piyadalar səkidədir","Görüntülər maraqlı şəkildə təqdim olunur"]){
    const x=video("x",t);
    a.equal(MV.lider(x),false,t);a.equal(Q.azSayilir(x),false,t);
  }
  for(const t of ["Şəkidə yeni körpü açılıb","Masazırda məktəb açıldı","Binə qəsəbəsində ev tikilib","Kür çayında suyun səviyyəsi qalxıb","Şərqi Zəngəzurda tikinti","Qarabağda dəmir yolu xətti çəkilir"])
    a.equal(Q.azSayilir(video("y",t)),true,t);
});
test("Dublikat müsahibə başlıq, mənbə, fayl və vaxt fərqinə baxmayaraq nitqdən tanınır",()=>{
  const s=H.bos();
  const c="Həyatımda ilk dəfə mən bu şəhərə gələndə hələ burada heç bir bina yox idi indi isə şəhər tanınmayacaq dərəcədə gözəlləşib";
  const x={...video("A","Bakının köhnə günlərindən xatirələr","bir"),hash:"ilk",nitqIzi:MV.nitqIzi(c)};
  H.qeydPost(s,x,now-104*60000,["youtube"]);
  a.ok(!JSON.stringify(s).includes("Həyatımda"));
  const y={...video("B","Sakin yeni binalardan danışır","iki"),hash:"diger",nitqIzi:MV.nitqIzi("İzləyicilərimizə salam. "+c+" Bu gün də buradayam.")};
  a.match(Q.tekrar(y,s,now),/eyni danışıq/);
  a.match(Q.tekrar({...y,sahib:true},s,now),/eyni danışıq/);
  a.equal(Q.tekrar({...y,nitqIzi:MV.nitqIzi("Həyatımda ilk dəfə mən bu şəhərə gələndə dostumla çay içmək üçün restorana girdim sonra biz evə qayıtdıq")},s,now),"");
});
test("Yeni mənbəyə və mövzuya üstünlük verilir, sahib və digər xəbərlər saxlanmır",()=>{
  const s=H.bos();
  const old=video("a","Bakıda metro stansiyası açıldı","oxuaze");
  H.qeydPost(s,old,now-20000,["youtube"]);
  const b=video("b","Bakıda avtobus xəttində dəyişiklik","oxuaze");
  const c=video("c","Gəncədə məktəb açıldı","gencexeber");
  const rank=list=>MV.sira(list,s,now,Q.azSayilir).map(e=>e.id);
  a.deepEqual(rank([b,c]),["c","b"]);
  a.deepEqual(rank([b]),["b"]);
  a.deepEqual(rank([b,c,{...b,sahib:true,id:"s"}]),["s","c","b"]);
  const d=video("d","Evin təmiri üçün üsul","tamir"), e=video("e","Beynəlxalq futbol oyunu","idman");
  MV.teklifler(s,d,now-5000);
  a.deepEqual(rank([d,e]),["e","d"]);
});
test("Əvvəlki formatdan qalan başlıq da növbəti beş xəbərdə nəzərə alınır",()=>{
  const s=H.bos();
  s.posted=[{id:"old",title:"İlham Əliyev sammitdə çıxış etdi",nets:["facebook"],t:now/1000-3600}];
  a.ok(MV.limit(video("a","Azərbaycan Respublikasının Prezidenti müsahibə verdi"),s,now));
  a.equal(MV.limit(video("b","Azərbaycan təmsilçisi qızıl medal qazandı"),s,now),"");
});
