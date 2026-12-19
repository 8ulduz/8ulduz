"use strict";
const test=require("node:test"), assert=require("node:assert/strict");
const Y=require("../.github/scripts/v2/yoxla.cjs");
const menbe="Açılış bugün yapıldı. Toplam 24 proje için anlaşma imzalandı.";
const nitq="The talks lasted 3 days.";
const q={basliq:"",duzelt:true,menbe,nitq,tercume:false,vaxtlar:""};
const duzelis="Tərəflər 24 layihə üzrə razılaşma imzaladı";
test("rubrika ayrıca başlıq olmur, oyunçuların sırası və hesab dəyişmir",()=>{
  const M=require("../.github/scripts/v2/menbe.cjs");
  const s='Azərbaycan I Liqası\n\n"Şahdağ Qusar" 2:0 "Şimal"';
  const tam='Azərbaycan I Liqası — "Şahdağ Qusar" 2:0 "Şimal"';
  const tg=M.tgAday({post:"kanal/1",text:s,video:"https://cdn4.telesco.pe/a"},{kanal:"kanal"});
  const ig=M.igAday({id:"1",caption:s,media_url:"https://cdninstagram.com/a.mp4"},{hesab:"kanal"},"ig");
  assert.equal(tg.title,tam);
  assert.equal(ig.title,tam);
  assert.equal(Y.basliqSec("Azərbaycan I Liqası",{olduguKimi:true},s),tam);
  assert.equal(Y.basliqSec(tam,{uygun:true},s),tam);
  for(const sehv of ["Azərbaycan I Liqası",tam.replace("2:0","0:2"),'“Şimal” 2:0 “Şahdağ Qusar”'])
    assert.equal(Y.basliqSec(sehv,{uygun:true},s),"");
  const diger='Azərbaycan I Liqası\n"Zaqatala" 1:1 "Mingəçevir"';
  assert.equal(M.eyniHadise(tg,{title:Y.menbeFormasi(diger).ilkSetir}),false);
  assert.equal(Y.menbeFormasi("Azərbaycan Kuboku\nOyun saat 18:30 başlayır").hesab,undefined);
});
test("sual başlığı, ayrıca fakt, rubrika və abunə sətri ayrılır",()=>{
  const az="Tunel nə vaxt açılacaq?";
  assert.equal(Y.menbeFormasi("❗ Son dəqiqə\n\n"+az).ilkSetir,az);
  assert.equal(Y.menbeFormasi("Nazir açıqladı:\nYeni məktəb açılacaq").ilkSetir,"Nazir açıqladı: Yeni məktəb açılacaq");
  assert.equal(Y.menbeFormasi(az+"\nƏtraflı məlumat üçün bizi izləyin").ilkSetir,az);
  assert.equal(Y.menbeFormasi("Xəbər\n@reklam").ilkSetir,"Xəbər");
});
test("Qısa mənbə başlığı, sual və rəqəm həm ilkin, həm də düzəliş yolunda qorunur",async()=>{
  const az="Tunel nə vaxt istifadəyə veriləcək?", y=Y.basliqOxu({uygun:true,olduguKimi:true});
  assert.equal(Y.basliqSec("Tunel istifadəyə verildi",y,"🔥 "+az+"\nDigər məlumatlar",""),az);
  assert.equal(Y.basliqSec(az,Y.basliqOxu({uygun:true}),"When will the tunnel open?",""),az);
  assert.equal(Y.basliqSec("Tunel istifadəyə verildi",y,"When will the tunnel open?",""),"");
  assert.equal(Y.basliqSec("Tunel 2027-ci ildə açılacaq",y,"The tunnel will open soon",""),"");
  assert.equal(Y.basliqSec("O, necə hərəkət etdi?",y,"How did he drive on ice?",""),"");
  const menbe="Why did the train stop?", duzelis="Qatar niyə dayandı?";
  const j=await Y.sorgu(Y.YOXLA+JSON.stringify({...q,menbe,nitq:""}),[],{gemini:async parts=>{
    assert.equal(JSON.parse(parts.at(-1).text.split("\n").at(-1)).sual,true);
    return JSON.stringify({uygun:true,duzelis,sira:1,altyazi:[]});
  }});
  assert.equal(Y.basliqSec("",Y.basliqOxu(j),menbe,""),duzelis);
});
async function sec(cavab,m=q) {
  const j=await Y.sorgu(Y.YOXLA+JSON.stringify(m),[],{gemini:async parts=>{
    const text=parts.at(-1).text;
    const data=JSON.parse(text.slice(text.lastIndexOf("\n")+1));
    assert.deepEqual(data.cumleler.map(c=>c.sira),[1,2,3]);
    assert.equal(data.cumleler[1].metn,"Toplam 24 proje için anlaşma imzalandı.");
    return JSON.stringify(cavab);
  }});
  return Y.basliqSec("",Y.basliqOxu(j),m.menbe,m.nitq);
}
test("Mətnin düzəlişi yalnız seçilən mənbə cümləsindəki rəqəmlərlə keçir",async()=>{
  const j={duzelis,sira:2,uygun:true,altyazi:[]};
  assert.equal(await sec(j),duzelis);
  for(const d of [{sira:0},{sira:1},{sira:3},{sira:4},{sira:"2"},{sira:2.1},
    {duzelis:duzelis.replace("24","42")},{uygun:false},{eded:true},{duzelis:"Tramp oturub danışır"}])
    assert.equal(await sec({...j,...d}),"");
  const nitqden="Danışıqlar 3 gün davam etdi";
  assert.equal(await sec({...j,sira:3,duzelis:nitqden}),nitqden);
});
test("Mənbə mətni olmayan video üçün mənbə uydurulmur",async()=>{
  const j=await Y.sorgu(Y.YOXLA+JSON.stringify({...q,menbe:"",nitq:""}),[],{gemini:async parts=>{
    assert.ok(parts.at(-1).text.startsWith(Y.YOXLA));
    return JSON.stringify({uygun:false,duzelis,esas:"24 layihə"});
  }});
  assert.equal(Y.basliqSec("",Y.basliqOxu(j),"",""),"");
});
test("Telefon sınağında 1.000.000 ayrıca cümlələrə bölünmür, başqa cümlənin rəqəmi götürülmür",async()=>{
  const menbe="iPhone Duo, dayanıklılık testinde 1.000.000 katlamayı aştı. 2 milyon hedeflendi.";
  const basliq="iPhone Duo dözümlülük sınağında 1 milyondan çox dəfə qatlandı";
  for (const n of [1,2]) {
    const j=await Y.sorgu(Y.YOXLA+JSON.stringify({...q,menbe,nitq:""}),[],{gemini:async parts=>{
      const data=JSON.parse(parts.at(-1).text.split("\n").at(-1));
      assert.equal(data.cumleler.length,2);
      return JSON.stringify({uygun:true,duzelis:basliq.replace("1",String(n)),sira:1,altyazi:[]});
    }});
    assert.equal(Y.basliqSec("",Y.basliqOxu(j),menbe,""),n===1?basliq:"");
  }
});
test("Mənbə cümləsi və təsdiq modelin cavabında məcburidir",async()=>{
  const config=[];
  const f=async(url,init)=>{
    if (url.includes("models?"))return Response.json({models:[{name:"gemini-3-flash-lite",supportedGenerationMethods:["generateContent"]}]});
    const cfg=JSON.parse(init.body).generationConfig;
    config.push(cfg.responseSchema);
    const text=JSON.stringify({uygun:true,sira:2,duzelis,altyazi:[]});
    return Response.json({candidates:[{content:{parts:[{text}]}}]});
  };
  const j=await Y.sorgu(Y.YOXLA+JSON.stringify(q),[__filename],{env:{GEMINI_API_KEY:"test"},fetch:f});
  assert.ok(config[0].required.includes("sira") && config[0].required.includes("uygun"));
  assert.equal(Y.basliqSec("",Y.basliqOxu(j),menbe,nitq),duzelis);
});
test("Türk dilində nitq orijinaldır, redaksiya başlığı azərbaycanca olmalıdır",()=>{
  const tr="Trump'ın sahibi olduğu otelde basın mensuplarından ücret alındı";
  const az="Trampın otelində jurnalistlərdən ödəniş tələb olundu";
  for (const text of [tr,"G20 Zirvesi'nde yaşanan olaylar gündem oldu"]) {
    assert.equal(Y.menaliBasliq(text),false);
    assert.equal(Y.basliqSec(text,Y.basliqOxu({uygun:true}),tr,""),"");
  }
  assert.equal(Y.basliqSec(tr,Y.basliqOxu({uygun:false,duzelis:az,esas:tr}),tr,""),az);
  assert.ok(Y.menaliBasliq("Bakıda yeni yol açıldı"));
  assert.equal(require("../.github/scripts/v2/altyazi.cjs").lazim({dil:"tr",audio:true,soz:10}),false);
});

const metnle=(menbe,basliq="",extra={})=>Y.YOXLA+JSON.stringify({
  menbe,basliq,...Y.menbeFormasi(menbe),menbeEsas:true,tercume:false,...extra
});
test("Mənbə başlığı birbaşa tərcümə olunur, nə şəkil, nə də ilkin fərziyyə dil sorğusuna gedir",async()=>{
  const src="Drone savaşlarının acımasız iç yüzü.";
  const ad="Dron müharibələrinin amansız iç üzü";
  const sehv="Dron hücumu nəticəsində bir nəfər həlak olub";
  for(const duzelt of [false,true]) {
    const j=await Y.sorgu(metnle(src,duzelt?"":sehv,{duzelt,nitq:"Əlavə nitq"}),["olmayan.jpg"],{gemini:async parts=>{
      assert.equal(parts.length,1);
      const text=parts[0].text;
      assert.equal(JSON.parse(text.split("\n").at(-1)).metn,src);
      assert.ok(!text.includes(sehv) && !text.includes("Əlavə nitq"));
      return JSON.stringify({dil:"tr",duzelis:ad,uygun:true,hadise:true,altyazi:[]});
    }});
    assert.equal(Y.basliqSec(sehv,Y.basliqOxu(j),src),ad);
  }
  for(const t of [sehv,"Hücumda bir nəfər yaralanıb","Hadisədən sonra saxlanılan şəxs həbs olunub",
    "Hadisədə iki nəfər xilas edilib","Hücum zamanı sürücü həyatını itirib"]) {
    for(const y of [{uygun:true},{uygun:false,hadise:true,duzelis:t},{uygun:false,duzelis:t,esas:src}])
      assert.equal(Y.basliqSec(t,Y.basliqOxu(y),src),"",t);
  }
  assert.equal(Y.basliqSec(sehv,{uygun:true},"",""),"");
  const x="Kazada iki kişi hayatını kaybetti.";
  assert.equal(Y.basliqSec(sehv,{uygun:true},x),"");
  const a="Qəzada iki nəfər həlak olub";
  assert.equal(Y.basliqSec(a,{uygun:true},x),a);
});
test("Azərbaycanca başlıq ilkin variantdan və xülasədən üstün tutulur, altyazı ayrıdır",async()=>{
  const ad="Bakıya ilk qar nə vaxt yağacaq?",src="❄️ "+ad+" #Bakı\nSabah hava soyuyacaq.";
  const sub={b:0,s:2,m:"Hava soyuyacaq."};
  const j=await Y.sorgu(metnle(src,"Qar yağdı",{tercume:true,vaxtlar:"Cold."}),[],{gemini:async parts=>{
    const m=JSON.parse(parts[0].text.split("\n").at(-1));
    assert.deepEqual(m,{metn:ad,sual:true,vaxtlar:"Cold."});
    return JSON.stringify({dil:"az",duzelis:"Qarın yağacağı gün açıqlandı",altyazi:[sub]});
  }});
  const yox=Y.basliqOxu(j);
  assert.deepEqual(yox.altyazi,[sub]);
  assert.equal(Y.basliqSec("Qar yağdı",yox,src),ad);
});
test("Qısa mətnin dilini müəyyən edən cavab məcburidir, xarici mətn dəyişmədən keçmir",async()=>{
  const src="Why did the train stop?", ad="Qatar niyə dayandı?";
  const f=async(url,init)=>{
    if(url.includes("models?"))return Response.json({models:[{name:"gemini-3-flash-lite",supportedGenerationMethods:["generateContent"]}]});
    const data=JSON.parse(init.body);
    assert.ok(data.generationConfig.responseSchema.required.includes("dil"));
    assert.equal(data.contents[0].parts.length,1);
    const text=JSON.stringify({dil:"digər",duzelis:ad,altyazi:[]});
    return Response.json({candidates:[{content:{parts:[{text}]}}]});
  };
  const j=await Y.sorgu(metnle(src),[__filename],{env:{GEMINI_API_KEY:"test"},fetch:f});
  assert.equal(Y.basliqSec("",Y.basliqOxu(j),src),ad);
  const p=metnle("Drone savaşlarının acımasız iç yüzü.");
  await assert.rejects(Y.sorgu(p,[],{gemini:async()=>'{"uygun":true}'}),{code:"KADR_NATAMAM"});
  const t=await Y.sorgu(p,[],{gemini:async()=>JSON.stringify({dil:"tr",duzelis:"Drone savaşlarının acımasız iç yüzü."})});
  assert.equal(Y.basliqSec("",Y.basliqOxu(t),"Drone savaşlarının acımasız iç yüzü."),"");
});

test("İtkinin inkarı təsdiqə çevrilmir, say itmir və ikinci adam sayı artırılmır",async()=>{
  const y={uygun:true};
  for(const s of ["Kazada can kaybı olmadı","No deaths were reported","Hadisədə ölən yoxdur"])
    assert.equal(Y.basliqSec("Qəzada sürücü həlak olub",y,s),"");
  assert.equal(Y.basliqSec("Hadisədə ölən yoxdur",y,"No deaths were reported"),"Hadisədə ölən yoxdur");
  assert.equal(Y.basliqSec("Bir uşaq və iki sərnişin xilas edilib",y,"One child was rescued"),"");
  const src="The train carried 26 passengers";
  const j=await Y.sorgu(metnle(src),[],{gemini:()=>JSON.stringify({dil:"digər",duzelis:"Qatar sərnişinləri daşıdı"})});
  assert.equal(Y.basliqSec("",Y.basliqOxu(j),src),"");
});

test("Mənbənin qiymətləndirməsi rəqəmlərin sırası, təkrarı və sıfırla birlikdə qalır",async()=>{
  const src="10 attempts, 10 saves, 0 goals. #sport 💪";
  const ad="10 cəhd, 10 qurtarış, 0 qol";
  const forma=Y.menbeFormasi(src);
  assert.equal(forma.ilkSetir,"10 attempts, 10 saves, 0 goals.");
  assert.ok(Y.menbeEsasdir(forma,"bos"));
  for (const v of ["10 cəhd, 0 qol","10 cəhd, 10 qurtarış","0 cəhd, 10 qurtarış, 10 qol","Oyun zamanı qapıçı topu tutdu"]) {
    assert.equal(Y.basliqSec(v,{uygun:true},src),"");
    const j=await Y.sorgu(metnle(src),[],{gemini:()=>JSON.stringify({dil:"digər",duzelis:v})});
    assert.equal(Y.basliqSec(v,Y.basliqOxu(j),src),"");
  }
  assert.equal(Y.basliqSec(ad,{uygun:true},src),ad);
  assert.ok(Y.menbeEsasdir(Y.menbeFormasi("All skill, no luck."),"bos"));
  for (const s of ["Follow us","Son dəqiqə","Bizi izləyin","@source","💪","#sport"]) {
    assert.equal(Y.menbeEsasdir(Y.menbeFormasi(s),"bos"),false,s);
  }
});

test("məlumat keçidi xəbər başlığı olmur, sonrakı əsas sətir qalır",()=>{
  for (const s of ["Ətraflı :", "Daha ətraflı məlumat üçün", "Davamı linkdə","Read more","Подробнее"]) {
    assert.equal(Y.menaliBasliq(s),false);
    assert.equal(Y.menbeFormasi(s+" https://example.org/a").ilkSetir,"");
    assert.equal(Y.menbeFormasi(s+"\n"+duzelis).ilkSetir,duzelis);
  }
  assert.equal(Y.menbeFormasi("Ətraflı hesabat parlamentə təqdim edildi").ilkSetir,"Ətraflı hesabat parlamentə təqdim edildi");
});
