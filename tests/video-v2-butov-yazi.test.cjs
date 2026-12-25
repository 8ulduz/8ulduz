"use strict";
// 25 dekabr, sahibin iki ekran şəkli: başlıq cümlənin ortasında kəsilmişdi,
// rus nitqi tərcümə əvəzinə latın hərfləri ilə yazılmışdı.
const test=require("node:test"), assert=require("node:assert/strict");
const Q=require("../.github/scripts/v2/qayda.cjs"), Y=require("../.github/scripts/v2/yoxla.cjs");
const A=require("../.github/scripts/v2/altyazi.cjs"), M=require("../.github/scripts/v2/menbe.cjs");
const R=require("../.github/scripts/v2/replika.cjs");
const basliq=s=>Q.menbeSetri(s).basliq;

test("sətirlərə bölünmüş cümlə bütöv başlıq olur (tg-sia_az/14578)",()=>{
  const s="⚠️Ani bir diqqətsizlik 4 avtomobilin eyni anda\ncərimələnməsinə səbəb oldu";
  const tam="Ani bir diqqətsizlik 4 avtomobilin eyni anda cərimələnməsinə səbəb oldu";
  assert.equal(Y.menbeFormasi(s).ilkSetir,tam);
  assert.equal(M.tgAday({post:"sia_az/14578",text:s,video:"https://cdn4.telesco.pe/a"},{kanal:"sia_az"}).title,"⚠️"+tam);
  assert.equal(M.igAday({id:"1",caption:s,media_url:"https://cdninstagram.com/a.mp4"},{hesab:"kanal"},"ig").title,"⚠️"+tam);
  // Model mənbəni azərbaycanca sayıb olduğu kimi saxlayanda da yarımçıq qalmır.
  assert.equal(Y.basliqSec("",{olduguKimi:true},s),tam);
});

test("davam kiçik hərf, vergül, bağlayıcı və yiyəlik halla tanınır",()=>{
  assert.equal(basliq("Prezidentin şəhidlərdən\ndanışarkən kövrəldiyi anlar"),"Prezidentin şəhidlərdən danışarkən kövrəldiyi anlar");
  assert.equal(basliq("Elçin Quliyevlə Fərid Qayıbov\n\nbir arada"),"Elçin Quliyevlə Fərid Qayıbov bir arada");
  assert.equal(basliq("QALİB ÖLKƏNİN\nQALİB PREZİDENTİ"),"QALİB ÖLKƏNİN QALİB PREZİDENTİ");
  assert.equal(basliq("Şar evi yerə enib,\n609 şar istifadə olunub"),"Şar evi yerə enib, 609 şar istifadə olunub");
  assert.equal(basliq("Bakıda\nyeni park\nsalınır"),"Bakıda yeni park salınır");
  assert.equal(basliq("Son dəqiqə\nQazaxda iki avtomobil\ntoqquşub"),"Qazaxda iki avtomobil toqquşub");
  assert.equal(basliq("Doğum gününüz\nmübarək #Azərbaycan #xəbər"),"Doğum gününüz mübarək");
  // Davam sətrində cümlə bitibsə sonrakı cümlə başlığa keçmir.
  assert.equal(basliq("Maşın yoldan\nçıxıb. Hadisə Bakıda olub."),"Maşın yoldan çıxıb.");
});

test("bitmiş başlığa ayrı cümlə, keçid, çağırış və siyahı qoşulmur",()=>{
  for (const [s,b] of [
    ["Qubada qəza olub\n\nHadisə səhər baş verib","Qubada qəza olub"],
    ["Şuşa Real Məktəbi bərpa olunacaq\nŞuşada bina layihələndirilir","Şuşa Real Məktəbi bərpa olunacaq"],
    ["Kamran Əsədova hökm oxundu\nhttps://example.org/a","Kamran Əsədova hökm oxundu"],
    ["Pensiyalar ödənildi\nətraflı: https://example.org","Pensiyalar ödənildi"],
    ["Pensiyalar ödənildi\nexample.az/xeber","Pensiyalar ödənildi"],
    ["Bakıda yol bağlanıb.\nsəbəb təmirdir","Bakıda yol bağlanıb."],
    ["Müdafiə xərcləri artacaq\n\nℹ️ Bundan əvvəl sammit olub","Müdafiə xərcləri artacaq"],
    ["Qalib komandanın\n\nBu gün görüş olub","Qalib komandanın"],
  ]) assert.equal(basliq(s),b,s);
});

test("rus və ingilis nitqinin köçürülməsi tərcümə sayılmır (X 2136176748110790745)",()=>{
  const src="Говорят, на новом Лисяне L9 Lixiang";
  for (const m of ["Qovoryat na novom Lisyane L9 Lixiang","Govoryat, na novom Lisyane L9 Lixiang"])
    assert.equal(Y.tercumeSetri(src,m),"",m);
  assert.equal(Y.tercumeSetri("Qovoryat na novom Lisyane L9","Qovoryat, na novom Lisyane L9"),"");
  assert.equal(Y.tercumeSetri("Осторожно, там лёд.","Ostorojno, tam lyod."),"");
  assert.equal(Y.tercumeSetri("We are going to test the suspension today.","We are going to test the suspension today"),"");
  assert.equal(Y.basliqSec("",{duzelis:"Şto sluçilos s leqendarnoy podveskoy?",esas:"Что случилось с легендарной подвеской?"},"Что случилось с легендарной подвеской?"),"");
});

test("düzgün tərcümə, adlar, markalar və türkcə başlığın tərcüməsi keçir",()=>{
  for (const [s,m] of [
    ["Говорят, на новом Лисяне L9 Lixiang","Deyirlər ki, yeni Lixiang L9 avtomobilində"],
    ["Михаил Горбачёв","Mixail Qorbaçov"],
    ["Компания Audi, автомобиль Quattro","Audi şirkəti, Quattro avtomobili"],
    ["Elon Musk and Tim Cook met in Texas.","Elon Musk və Tim Cook Texasda görüşdülər."],
  ]) assert.equal(Y.tercumeSetri(s,m),m);
  assert.equal(Y.kocurme("Bakan yeni kararı bugün açıkladı","Nazir yeni qərarı bu gün açıqladı"),false);
});

test("köçürülmüş sətir yenidən istənir və yalnız tərcümə qəbul olunur",async()=>{
  const src=[{b:0,s:3,m:"Говорят, на новом Лисяне L9 Lixiang"},{b:3,s:5,m:"подвеска работает отлично"}];
  const duz=["Deyirlər ki, yeni Lixiang L9 avtomobilində","asqı əla işləyir"], sorgular=[];
  const al=async(rows,ctx)=>{
    const prompt=Y.YOXLA+JSON.stringify({duzelt:true,tercume:true,qismen:true,basliq:"Başlıq",hisseler:rows,...ctx});
    const j=await Y.sorgu(prompt,[],{gemini:async parts=>{
      sorgular.push(!!ctx.yeniden);
      assert.match(parts.at(-1).text,/latın hərfləri ilə köçürmək tərcümə deyil/);
      const m=ctx.yeniden || ctx.qaralama ? duz : ["Qovoryat na novom Lisyane L9 Lixiang",duz[1]];
      return JSON.stringify({setirler:rows.map(r=>m[src.findIndex(x=>x.b===r.b)]),yoxlama:rows.map(()=>({menbe:"3",ceviri:"3",tam:true}))});
    }});
    return j?.altyazi;
  };
  assert.deepEqual((await A.tamamla(src,[],al,true)).map(c=>c.m),duz);
  assert.deepEqual(sorgular,[false,true,false]);
});

test("latın hərfləri ilə yazılmış rus nitqi tanınır, dəqiq modelin yazısı üstün tutulur",()=>{
  const h=(m,dil="ru")=>({hisseler:[{b:0,s:3,m,dil}]});
  assert.equal(R.latinca(h("Qovoryat na novom Lisyane L9 Lixiang")),true);
  assert.equal(R.latinca(h("Говорят, на новом Лисяне L9 Lixiang")),false);
  assert.equal(R.latinca(h("Lixiang L9")),false);
  assert.equal(R.latinca(h("They say the new car is good","en")),false);
  assert.equal(R.latinca(null),false);
});

test("latınca yazılmış nitqdə dəqiq modelin kiril yazısı götürülür, buraxdığı replika itmir",()=>{
  // Real videonun iki dinləməsi (iş 51831660487).
  const ilkin={audio:true,dil:"ru",dil_p:.984,deqiq:true,bos_xarici:1,xarici_aralar:[[.51,6.6],[10.46,16],[17.02,21.16],[36.99,41.91]],hisseler:[
    {b:.5,s:6.4,m:"Говорят, на новом Лисяне Л-9 Ливис самая хорошая подвеска."},{b:10.5,s:11.4,m:"Кто с тобой, Ливис?"},
    {b:11.7,s:15.8,m:"Где твоя гидравлическая подвеска, которая"},{b:17,s:18.8,m:"Показывает чудесные ролики."},
    {b:37,s:40.9,m:"Не я трясу телефон, дорога у нас такая."}]};
  const g=(b,s,m,dil="ru")=>({b,s,m,dil,danisan:"0:1",registr:"aşağı"});
  const y={...ilkin,hisseler:[g(.51,3.49,"Govoryat na novom Lisyane L9 Livis"),g(4.03,6.6,"Samaya horoshaya podveska"),g(10.46,11.59,"Chto s toboy Livis"),
    g(11.96,12.87,"Gde tvoya"),g(13.6,16,"gidravlicheskaya podveska, kotoraya"),g(17.02,19.81,"pokazyvayut chudesnye roliki"),
    g(20.09,21.16,"u menya zhe"),g(36.99,38.72,"Ne ne ya trisu telefonom"),g(39.23,41.91,"Dar dorogu u nas takaya")]};
  const r=R.berpa(ilkin,y,41.91);
  assert.deepEqual(r.hisseler.map(h=>h.m),[...ilkin.hisseler.slice(0,4).map(h=>h.m),"u menya zhe",ilkin.hisseler[4].m]);
  assert.ok(A.ehate(ilkin.xarici_aralar,A.hisseler(r,41.91),41.91));
  assert.ok(r.hisseler.every((h,i,a)=>h.s>h.b && (!i || h.b>=a[i-1].s)));
  assert.equal(r.hisseler.at(-1).s,41.91);
  assert.equal(ilkin.hisseler[0].s,6.4);
  // Kiril cavaba, qarışıq dilə və əmin olmayan modelə toxunulmur.
  assert.equal(R.berpa(ilkin,{...y,hisseler:[g(.51,6.6,"Говорят, на новом")]},41.91),null);
  assert.equal(R.berpa(ilkin,{...y,hisseler:[...y.hisseler,g(41.95,41.99,"hello there my friend","en")]},41.91),null);
  assert.equal(R.berpa({...ilkin,dil_p:.7},y,41.91),null);
  assert.equal(R.berpa({...ilkin,deqiq:false},y,41.91),null);
});
