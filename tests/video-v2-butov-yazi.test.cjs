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
  assert.equal(basliq("Elçin Quliyevlə Fərid Qayıbov\nbir arada"),"Elçin Quliyevlə Fərid Qayıbov bir arada");
  assert.equal(basliq("QALİB ÖLKƏNİN\nQALİB PREZİDENTİ"),"QALİB ÖLKƏNİN QALİB PREZİDENTİ");
  assert.equal(basliq("Şar evi yerə enib,\n609 şar istifadə olunub"),"Şar evi yerə enib, 609 şar istifadə olunub");
  assert.equal(basliq("Bakıda\nyeni park\nsalınır"),"Bakıda yeni park salınır");
  assert.equal(basliq("Son dəqiqə\nQazaxda iki avtomobil\ntoqquşub"),"Qazaxda iki avtomobil toqquşub");
  assert.equal(basliq("Doğum gününüz\nmübarək #Azərbaycan #xəbər"),"Doğum gününüz mübarək");
  assert.equal(basliq("Yol təmiri ilə əlaqədar\nbu gün S. Vurğun küçəsi bağlanacaq"),"Yol təmiri ilə əlaqədar bu gün S. Vurğun küçəsi bağlanacaq");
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
    // Boş sətir başlıqla mətnin sərhədidir, sayt xəbərinin mətni kiçik hərflə başlaya bilər.
    ["Əli Əsədov qərar imzaladı\n\ngörməli, digər məsələlər həll edilməlidir","Əli Əsədov qərar imzaladı"],
    ["Apple yeni telefonunu təqdim etdi\niPhone 18 modeli bahalaşıb","Apple yeni telefonunu təqdim etdi"],
    ["Bakıda güclü yanğın olub\nfoto: AZƏRTAC","Bakıda güclü yanğın olub"],
    ["Bakıda güclü yanğın olub\n(video)","Bakıda güclü yanğın olub"],
    ["Bakıda güclü yanğın olub\noxu.az","Bakıda güclü yanğın olub"],
    ["Bakıda güclü yanğın olub\nkanalımıza abunə olun","Bakıda güclü yanğın olub"],
    ["Так выглядит новый Лисян\nподписывайся на канал","Так выглядит новый Лисян"],
    ["Bakıda yeni park salınır\nfikrinizi şərhdə yazın","Bakıda yeni park salınır"],
    ["Bakıda yeni park salınır\nsiz nə düşünürsünüz?","Bakıda yeni park salınır"],
    ["Bakıda yeni park salınır\noxu.az xəbər verir ki, park Yasamal rayonunda yerləşir.","Bakıda yeni park salınır"],
    ["Yangın kontrol altına alındı\ntakip etmeyi unutmayın","Yangın kontrol altına alındı"],
    ["Водитель чудом выжил\nставьте лайк","Водитель чудом выжил"],
    ["BMW M5 drifting in Dubai\ndm for credit or removal","BMW M5 drifting in Dubai"],
    ["Düzgün seçməyi öyrənin\nMütəxəssis qaydaları açıqladı","Düzgün seçməyi öyrənin"],
  ]) assert.equal(basliq(s),b,s);
});

test("birləşən başlıq öz birinci sətrindən qısa olmur, ixtisar cümləni kəsmir",()=>{
  for (const [a,b] of [["SON DƏQİQƏ! Metropolitendə rəis","vəzifəsindən azad edildi"],["Şok! Zavodda 30 milyonluq","gizli dövriyyə aşkarlandı"],
    ["“Qarabağ bizimdir!” şüarı Bakıda","yenidən səsləndi"],["Toyota Supra vs. BMW M5","kim qalib gələcək"],
    ["ДТП произошло сегодня утром","на ул. Ленина, есть пострадавшие"],["Elon Musk shows the new Tesla","to Mr. Beast in Texas"]])
    assert.equal(basliq(a+"\n"+b),a+" "+b);
  assert.equal(basliq("Bakıda yol bağlanır, sürücülər\nehtiyatlı olmalıdır. Təmir iki gün çəkəcək"),"Bakıda yol bağlanır, sürücülər ehtiyatlı olmalıdır.");
  assert.equal(basliq("Qarabağ 3:1 hesabı ilə\nqalib gəldi"),"Qarabağ 3:1 hesabı ilə qalib gəldi");
  // Sonrakı cümlələr başlığa keçmir, mətndə isə ayrıca qalır.
  assert.equal(basliq("SON DƏQİQƏ! Metropolitendə rəis\nvəzifəsindən azad edildi. Yeni rəis sabah təyin olunacaq."),"SON DƏQİQƏ! Metropolitendə rəis vəzifəsindən azad edildi.");
  assert.equal(basliq("Gəncədə üç nəfər dəm qazından zəhərlənib. Ana və iki\növladı xəstəxanaya yerləşdirilib. Onlara yardım göstərilib."),"Gəncədə üç nəfər dəm qazından zəhərlənib.");
  assert.equal(basliq("Экс-футболист и известный\nкомментатор попал в аварию"),"Экс-футболист и известный комментатор попал в аварию");
});

test("Facebook təsvirində siyahı maddələri və ayırıcı sətirdən sonrakı mətn başlığa yapışmır",()=>{
  const satir=s=>Q.butovSetirler(s).map(x=>x.s);
  assert.deepEqual(satir("Yeni ildən nələr dəyişir\n✅ pensiyalar artırılır\n✅ təqaüdlər qalxır").length,3);
  assert.equal(basliq("Bakıda güclü yanğın olub\n.\n.\nyanğın səhər başlayıb"),"Bakıda güclü yanğın olub");
  assert.deepEqual(satir("Dörd avtomobilin eyni anda\ncərimələnməsinə səbəb oldu. Polis araşdırma aparır."),["Dörd avtomobilin eyni anda cərimələnməsinə səbəb oldu.","Polis araşdırma aparır."]);
  for (const s of ["kanalımıza qoşulun","bizimlə əlaqə: 012 000 00 00","xəbərləri bizdən oxuyun"])
    assert.equal(basliq("Bakıda güclü yanğın olub\n"+s),"Bakıda güclü yanğın olub");
  assert.match(require("node:fs").readFileSync(require.resolve("../.github/scripts/v2/fb-menbe.cjs"),"utf8"),/butovSetirler\(raw\)\.map\(x=>VK\.metnTemiz\(x\.s\)\)/);
});

test("hesab sətri başlığa yapışmır, komandaların sırası yoxlanır",()=>{
  const s="Azərbaycan Kuboku,\nQarabağ 3:1 Neftçi";
  assert.equal(Q.menbeSetri(s).hesab,"3:1");
  assert.equal(Y.basliqSec("",{duzelis:"Azərbaycan Kuboku: Neftçi 3:1 Qarabağ",esas:"Qarabağ 3:1 Neftçi"},s),"");
});

test("sayt xəbərinin başlığı xülasəsinə qoşulmur",()=>{
  const title="Bakıda tıxac olan ərazilər – SİYAHI", src=require("node:fs").readFileSync(require.resolve("../.github/scripts/v2/menbe.cjs"),"utf8");
  assert.match(src,/\[a\.title,a\.summary\]\.filter\(Boolean\)\.join\("\\n\\n"\)/);
  assert.equal(Y.menbeFormasi([title,"bu barədə NİİM məlumat yayıb"].join("\n\n")).ilkSetir,title);
});

test("rus və ingilis nitqinin köçürülməsi tərcümə sayılmır (X 2136176748110790745)",()=>{
  const src="Говорят, на новом Лисяне L9 Lixiang";
  for (const m of ["Qovoryat na novom Lisyane L9 Lixiang","Govoryat, na novom Lisyane L9 Lixiang"])
    assert.equal(Y.tercumeSetri(src,m),"",m);
  assert.equal(Y.tercumeSetri("Qovoryat na novom Lisyane L9","Qovoryat, na novom Lisyane L9"),"");
  for (const [s,m] of [["Осторожно, там лёд.","Ostorojno, tam lyod."],["у меня же","u menya je"],["Да, конечно.","Da, konechno."],
    ["ЧТО СЛУЧИЛОСЬ С ЛЕГЕНДАРНОЙ ПОДВЕСКОЙ","ŞTO SLUÇİLOS S LEQENDARNOY PODVESKOY"],["Камера снимает номер.","Kamera snimaet nomer."],["Она там.","Ona tam."],["Он умер.","On umer."],
    ["Не я трясу телефон.","Ne ya tryasu telefon."],["Что с тобой?","Çto s toboy?"],
    ["ПРЕЗИДЕНТ ПОДПИСАЛ НОВЫЙ ЗАКОН О НАЛОГАХ","Prezident podpisal novıy zakon o naloqax"],["УЧИТЕЛЬ ФИЗИКИ ОБЪЯСНЯЕТ ЗАКОН НЬЮТОНА","Uçitel fiziki obyasnyaet zakon Nyutona"],
    ["Чому ви мовчите, пане депутате?","Çomu vi movçite, pane deputate?"]])
    assert.equal(Y.tercumeSetri(s,m),"",m);
  assert.equal(Y.tercumeSetri("We are going to test the suspension today.","We are going to test the suspension today"),"");
  assert.equal(Y.basliqSec("",{duzelis:"Şto sluçilos s leqendarnoy podveskoy?",esas:"Что случилось с легендарной подвеской?"},"Что случилось с легендарной подвеской?"),"");
});

test("düzgün tərcümə, adlar, markalar və türkcə başlığın tərcüməsi keçir",()=>{
  for (const [s,m] of [
    ["Говорят, на новом Лисяне L9 Lixiang","Deyirlər ki, yeni Lixiang L9 avtomobilində"],
    ["Михаил Горбачёв","Mixail Qorbaçov"],
    ["Компания Audi, автомобиль Quattro","Audi şirkəti, Quattro avtomobili"],
    ["Elon Musk and Tim Cook met in Texas.","Elon Musk və Tim Cook Texasda görüşdülər."],
    // Alınma söz, ad və nida lüğətdə olmaya bilər, bu, tərcüməni pozmur.
    ["Лидар сканирует дорогу.","Lidar yolu skan edir."],
    ["Радар, лидар, камера.","Radar, lidar, kamera."],
    ["Подкаст, стрим, донат.","Podkast, strim, donat."],
    ["Add the mozzarella and parmesan.","Motsarella və parmezan əlavə edin."],
    ["Лобанов! Быков! Сюда!","Lobanov! Bıkov! Bura!"],
    ["Sheldon! Leonard!","Şeldon! Leonard!"],
    ["Mayday, mayday, mayday!","Meydey, meydey, meydey!"],
    // Marka, model, ad və Azərbaycan dilində də olan söz rus köməkçi sözü sayılmır.
    ["Ауди А6","Audi A6"],["Комплекс С-400.","S-400 kompleksi."],["Витамин А.","A vitamini."],["Астронавт НАСА.","NASA astronavtı."],
    ["Вертолёт Ми-8.","Mi-8 vertolyotu."],["Брюс Ли.","Bryus Li."],["Редми Нот 14 Про.","Redmi Note 14 Pro."],["О, супер!","O, super!"],
    ["5'i öldü, 3'ü yaralı.","5-i öldü, 3-ü yaralıdır."],["Редми нот 14 про.","Redmi Note 14 Pro."],["ТЕСЛА МОДЕЛЬ С","Tesla Model S"],["ВИТАМИН А","A vitamini"],
    ["Миша да Маша.","Mişa da Maşa."],["Tam o anda patladı","Tam o anda partladı"],["O da kazada öldü","O da qəzada öldü"],
    ["I play The Last of Us.","Mən The Last of Us oynayıram."],["Гранатомёт, пулемёт, автомат.","Qranatomyot, pulemyot, avtomat."],
  ]) assert.equal(Y.tercumeSetri(s,m),m);
  assert.equal(Y.kocurme("Bakan yeni kararı bugün açıkladı","Nazir yeni qərarı bu gün açıqladı"),false);
});

test("bir sətir köçürülübsə, eyni cavabın şübhəli sətri də yenidən istənir",async()=>{
  const rows=["Говорят, на новом Лисяне","Дом сгорел.","Дорога хорошая."].map((m,i)=>({b:i,s:i+1,m}));
  const al=async setirler=>(await Y.sorgu(Y.YOXLA+JSON.stringify({duzelt:true,tercume:true,qismen:true,basliq:"Başlıq",hisseler:rows}),[],
    {gemini:async()=>JSON.stringify({setirler})})).altyazi.map(c=>c.m);
  assert.deepEqual(await al(["Qovoryat, na novom Lisyane","Dom sqorel.","Yol yaxşıdır."]),["","","Yol yaxşıdır."]);
  assert.deepEqual(await al(["Deyirlər, yeni Lisyanda","Ev yandı.","Yol yaxşıdır."]),["Deyirlər, yeni Lisyanda","Ev yandı.","Yol yaxşıdır."]);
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

// Real videonun dinləmələri (iş 51831660487 və 51832405467).
const g=(b,s,m,dil="ru")=>({b,s,m,dil,danisan:"0:1",registr:"aşağı"});
const w=rows=>rows.map(([b,s,m])=>({b,s,m}));
const ilkin={audio:true,dil:"ru",dil_p:.984,deqiq:true,bos_xarici:1,xarici_aralar:[[.51,6.6],[17.02,21.16],[36.99,41.91]],hisseler:w([
  [.5,6.4,"Говорят, на новом Лисяне Л-9 Ливис самая хорошая подвеска."],[17,18.8,"Показывает чудесные ролики."],
  [37,40.9,"Не я трясу телефон, дорога у нас такая."]])};
const berpa=(x,rows,ikinci,son)=>{
  const k={...ilkin,xarici_aralar:x,hisseler:w(rows)};
  return R.berpa(k,{...k,hisseler:ikinci},son)?.hisseler.map(h=>[h.b,h.s,h.m]);
};

test("latın hərfləri ilə yazılmış rus nitqi tanınır",()=>{
  const h=(m,dil="ru")=>({hisseler:[{b:0,s:3,m,dil}]});
  assert.equal(R.latinca(h("Qovoryat na novom Lisyane L9 Lixiang")),true);
  assert.equal(R.latinca(h("Говорят, на новом Лисяне L9 Lixiang")),false);
  assert.equal(R.latinca(h("Lixiang L9")),false);
  assert.equal(R.latinca(h("They say the new car is good","en")),false);
  assert.equal(R.latinca(null),false);
});

test("latınca sətrin yerinə dəqiq modelin kiril yazısı gəlir, buraxdığı replika itmir",()=>{
  const y={...ilkin,hisseler:[g(.51,3.49,"Govoryat na novom Lisyane L9 Livis"),g(4.03,6.6,"Samaya horoshaya podveska"),
    g(17.02,19.81,"pokazyvayut chudesnye roliki"),g(20.09,21.16,"u menya zhe"),
    g(36.99,38.72,"Не не я трясу телефоном."),g(39.23,41.91,"dr-dr doroqu us takaya")]};
  const r=R.berpa(ilkin,y,41.91);
  assert.deepEqual(r.hisseler.map(h=>h.m),[ilkin.hisseler[0].m,ilkin.hisseler[1].m,"u menya zhe",ilkin.hisseler[2].m]);
  assert.ok(A.ehate(ilkin.xarici_aralar,A.hisseler(r,41.91),41.91));
  assert.ok(r.hisseler.every((h,i,a)=>h.s>h.b && (!i || h.b>=a[i-1].s)));
  assert.equal(ilkin.hisseler[0].s,6.4);
  assert.equal(y.hisseler.length,6);
});

test("düzgün eşidilmiş sətir, çatışmayan söz, rəqəm və başqa dil itmir",()=>{
  // Dəqiq model sözün yarısını yazmayıbsa, bütöv sətir qalır.
  assert.equal(berpa([[17.02,21.16]],[[17,19.3,"Показывает чудесные ролики."]],[g(17.02,21.16,"pokazyvayut chudesnye roliki, u menya zhe drugaya")],21.16),undefined);
  assert.equal(berpa([[4,18]],[[4,11.5,"Мы сегодня приехали на станцию."]],[g(4,18,"my segodnya priekhali na stantsiyu no ona zakryta do vesny")],18),undefined);
  assert.equal(berpa([[0,8]],[[0,7.6,"Какая у вас машина?"]],[g(0,2.5,"Какая у вас машина?"),g(2.5,4.2,"Mercedes benz."),g(4.2,8,"А где вы её купили, в Баку?")],8),undefined);
  assert.deepEqual(berpa([[17.02,18.9]],[[17,17.9,"Да, конечно, поеду."]],[g(17.02,18.9,"Da, konechno poedu.")],18.9),[[17.02,18.9,"Да, конечно, поеду."]]);
  assert.deepEqual(berpa([[4,9]],[[4,7,"Сколько стоит эта машина?"],[7,9,"30 000."]],[g(4,9,"skolko stoit eta mashina 30000")],9),[[4,7,"Сколько стоит эта машина?"],[7,9,"30 000."]]);
  assert.deepEqual(berpa([[0,3],[4,9]],[[0,3,"Здравствуйте, друзья."],[4,9,"Хелло май френд"]],[g(0,3,"zdravstvuyte druzya"),g(4,9,"hello my friend, how are you","en")],9),
    [[0,3,"Здравствуйте, друзья."],[4,9,"hello my friend, how are you"]]);
  const kohne=[g(.51,6.6,"Govoryat na novom Lisyane L9 samaya horoshaya podveska")];
  for (const x of [{dil_p:.7},{deqiq:false},{yalniz_dil:true},{dil:"en"}]) assert.equal(R.berpa({...ilkin,...x},{...ilkin,hisseler:kohne},41.91),null);
  assert.equal(R.berpa(ilkin,{...ilkin,hisseler:[g(.51,6.6,"Говорят, на новом")]},41.91),null);
});

test("qısa cavab itmir, cümlə iki dəfə yazılmır, uydurma son yazı götürülmür",()=>{
  const A1="Говорят, на новом Лисяне самая хорошая подвеска.", L1="Govoryat na novom Lisyane samaya horoshaya podveska";
  // Dəqiq model qısa cavabı buraxıb, öz sətrini isə onun üstünə uzadıb.
  const cavab=berpa([[0,5.5]],[[0,4.4,A1]],[g(0,4.1,L1),g(4.1,5.5,"Нет, неправда.")],5.5);
  assert.ok(!cavab || cavab.some(h=>h[2]==="Нет, неправда."));
  const uzanan=berpa([[0,5.3]],[[0,4.6,A1]],[g(0,4.1,L1),g(4.1,5.3,"Нет, неправда.")],5.3);
  assert.ok(!uzanan || uzanan.some(h=>h[2]==="Нет, неправда."));
  // Aradakı çox qısa sətir eyni cümləni iki dəfə yazdırmır.
  const uzun="Говорят, на новом Лисяне самая хорошая подвеска, да, дорога у нас такая.";
  assert.deepEqual(berpa([[0,6]],[[0,6,uzun]],[g(0,3.2,L1),g(3.2,3.3,"da"),g(3.3,6,"doroga u nas takaya")],6),[[0,6,uzun]]);
  const son=berpa([[0,5]],[[0,3.4,A1],[3.5,4.6,"Да, конечно."]],[g(0,4.5,L1),g(4.5,5,"Да, конечно.")],5);
  assert.ok(!son || son.filter(h=>h[2]==="Да, конечно.").length===1);
  const uydurma=berpa([[0,7]],[[0,5,A1],[5,7,"Продолжение следует..."]],[g(0,7,L1)],7);
  assert.ok(!uydurma || uydurma.every(h=>!/Продолжение/.test(h[2])));
});
