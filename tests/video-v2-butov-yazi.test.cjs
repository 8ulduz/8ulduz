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
  const boru=require("node:fs").readFileSync(require.resolve("../.github/scripts/v2/boru.cjs"),"utf8");
  assert.match(boru,/\(!danisiq && sec\.sahib\) \|\| RP\.latinca\(danisiq\)/);
});
