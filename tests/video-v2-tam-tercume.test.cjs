"use strict";
const test=require("node:test"), assert=require("node:assert/strict");
const fs=require("node:fs"), path=require("node:path"), os=require("node:os");
const A=require("../.github/scripts/v2/altyazi.cjs"), Y=require("../.github/scripts/v2/yoxla.cjs");
const M=require("../.github/scripts/v2/media.cjs"), V=require("../.github/scripts/video-xeber.cjs");
const src=["I did not call.","We waited for 3.5 hours.","Did he arrive?"].map((m,i)=>({b:i,s:i+1,m}));
const az=["Zəng etmədim.","3,5 saat gözlədik.","O gəldimi?"].map((m,i)=>({...src[i],m}));

test("itən sətir və yanlış rəqəm ayrıca bərpa olunur, sonrakı vaxt dəyişmir",async()=>{
  for(const m of ["","Saatlarla gözlədik.","3 saat gözlədik.","3,5 saat...","Мы ждали 3,5 часа."]){
    const cues=m?[az[0],{...az[1],m},az[2]]:[az[0],az[2]];
    let n=0;
    assert.deepEqual(await A.tamamla(src,cues,async(rows,ctx)=>{
      n++;
      assert.deepEqual(rows,[src[1]]);
      assert.equal(ctx.evvel,src[0].m);
      assert.equal(ctx.sonra,src[2].m);
      return [az[1]];
    }),az);
    assert.equal(n,1);
  }
});

test("ikidilli tutuşdurmada inkar bərpa olunur, model vaxtı dəyişə bilmir",async()=>{
  const qaralama=[{...az[0],m:"Zəng etdim."},...az.slice(1)];
  let n=0;
  const got=await A.tamamla(src,qaralama,async(rows,ctx)=>{
    const prompt=Y.YOXLA+JSON.stringify({duzelt:true,tercume:true,basliq:"Başlıq",hisseler:rows,...ctx});
    const j=await Y.sorgu(prompt,[],{gemini:async parts=>{
      n++;
      assert.match(parts[0].text,/I did not call/);
      assert.match(parts[0].text,/Zəng etdim/);
      assert.doesNotMatch(parts[0].text,/Başlıq/);
      return JSON.stringify({setirler:az.map(c=>c.m),yoxlama:["1t","1c","3t"].map(x=>({menbe:x,ceviri:x,tam:true})),s:99});
    }});
    return j.altyazi;
  },true);
  assert.equal(n,1);
  assert.deepEqual(got,az);
  assert.deepEqual(await A.tamamla(src,qaralama,async()=>null,true),[]);
});

test("təkrar dinləmədə son replikası itən və ortası boş qalan nitq keçmir",()=>{
  assert.equal(A.ehate([[0,3],[8,9]],az),false);
  assert.equal(A.ehate([[0,3]],az),true);
  assert.equal(A.ehate([[0,8]],az),false);
  assert.equal(A.ehate([[0,8]],[az[0],{...az[2],b:6,s:8}]),false);
});

test("uzun sözlər ekrana sığır və son yüzdəbir saniyəyədək fasilə yoxdur",t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),"tam-"));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const m="Sözlər ".repeat(19)+"M".repeat(46)+" sonuncu cümlə.";
  const file=path.join(dir,"s.ass"), cue={b:121.25,s:137.96,m};
  const rows=fs.readFileSync(M.assYaz([cue],file),"utf8").split("\n").filter(x=>x.startsWith("Dialogue:"));
  let start="0:02:01.25", text="";
  for(const row of rows){
    const cols=row.split(",");
    assert.equal(cols[1],start);
    start=cols[2];
    const lines=cols.slice(9).join(",").split("\\N");
    assert.ok(lines.length<=2);
    for(const line of lines) assert.ok(V.textWidth(line,V.TERCUME.size,"black")<=V.TERCUME.w);
    text+=lines.join("");
  }
  assert.equal(start,"0:02:17.96");
  assert.equal(text.replaceAll(" ",""),m.replaceAll(" ",""));
  assert.equal(M.assYaz([cue,{b:138,s:138.001,m:"Son"}],file),"");
});

test("türkcə və azərbaycanca səsdən altyazı hazırlanmır, türkcə cavab qəbul edilmir",()=>{
  for (const dil of ["az","az-Latn-AZ","tr","tr-TR","tur"]) {
    assert.equal(A.lazim({audio:true,dil,soz:10,hisseler:src}),false);
  }
  assert.equal(Y.tercumeSetri("I love you.","Seni seviyorum."),"");
  assert.equal(Y.tercumeSetri("I love you.","Səni sevirəm."),"Səni sevirəm.");
});

test("redaktədə bir sətir yarımçıq qalsa yalnız o sətir öz qaralaması ilə yenidən yoxlanır",async()=>{
  let n=0;
  const got=await A.tamamla(src,az,async(rows,ctx)=>{
    if (!n++) return [az[0],az[2]];
    assert.deepEqual(rows,[src[1]]);
    assert.deepEqual(ctx.qaralama,[az[1].m]);
    assert.ok(ctx.yeniden);
    return [az[1]];
  },true);
  assert.deepEqual(got,az);
  assert.equal(n,2);
});

test("rus dilində felin şəxsi və nəzakətli müraciət gələcək zamanda saxlanır",async()=>{
  const numune=[
    ["Войдёте","Girəcəksiniz","Girəcək"],
    ["Вы войдёте.","Girəcəksiniz.","Girəcək."],
    ["Войдете?","Girəcəksiniz?","Girəcək?"],
    ["Вы не получите письмо.","Məktubu almayacaqsınız.","Məktubu almayacaq."],
    ["Завтра вернётесь?","Sabah qayıdacaqsınız?","Sabah qayıdacaq?"],
    ["Он войдёт.","O girəcək.","O girəcəksiniz."],
    ["Ты войдёшь.","Girəcəksən.","Girəcək."],
    ["Я пойду.","Gedəcəyəm.","Gedəcək."],
    ["Мы увидим.","Görəcəyik.","Görəcəksiniz."],
  ];
  for (const [rus,az,sehv] of numune) {
    assert.equal(Y.tercumeSetri(rus,az),az,rus);
    assert.equal(Y.tercumeSetri(rus,sehv),"",sehv);
  }
  const [m,duz,sehv]=numune[0], h={b:2,s:4,m};
  assert.deepEqual(await A.tamamla([h],[{...h,m:sehv}],async()=>[{...h,m:duz}]),[{...h,m:duz}]);
  assert.ok(Y.tercumeSetri("Вы знаете, что он войдёт?","Bilirsiniz ki, o girəcək?"));
  assert.ok(Y.tercumeSetri("На планете станет теплее.","Planetdə hava isinəcək."));
});

test("bütün dillərdə yoxlama məcburidir, şəxs, say və məna xətası keçmir",async()=>{
  for(const [m,qaralama,menbe,ceviri,tam] of [
    ["Entrerete","Girəcək","2c","3t",true],
    ["¿Vendrás?","Gələcəksiniz?","2t","2c",true],
    ["Je ne viendrai pas.","Gələcəyəm.","1t","1t",false],
    ["We will arrive.","Gələcəyik.","1c","1c",true],
    ["Will you come?","Gələcəksiniz?","2","2c",true],
  ]) {
    const p=Y.YOXLA+JSON.stringify({duzelt:true,tercume:true,basliq:"Sınaq",hisseler:[{m,b:1,s:2}],qaralama:[qaralama]});
    const al=yoxlama=>Y.sorgu(p,[],{gemini:()=>JSON.stringify({setirler:[qaralama],yoxlama})});
    assert.equal(await al(),null);
    const j=await al([{menbe,ceviri,tam}]);
    assert.equal(j?.altyazi[0].m,["1c","2"].includes(menbe)?qaralama:undefined);
  }
});

test("redaktorun sxemi hər tərcümə üçün ayrıca şəxs və məna yoxlaması istəyir",async()=>{
  const p=Y.YOXLA+JSON.stringify({duzelt:true,tercume:true,basliq:"Sınaq",hisseler:src,qaralama:az.map(c=>c.m)});
  const fetch=async(url,opts)=>{
    if(url.includes("models?")) return Response.json({models:[]});
    const s=JSON.parse(opts.body).generationConfig.responseSchema;
    assert.ok(s.required.includes("yoxlama"));
    assert.equal(s.properties.yoxlama.minItems,"3");
    assert.equal(s.properties.yoxlama.maxItems,"3");
    const yoxlama=["1t","1c","3t"].map(x=>({menbe:x,ceviri:x,tam:true}));
    const text=JSON.stringify({setirler:az.map(c=>c.m),yoxlama});
    return Response.json({candidates:[{content:{parts:[{text}]}}]});
  };
  const j=await Y.sorgu(p,[],{env:{GEMINI_API_KEY:"test"},fetch});
  assert.deepEqual(j.altyazi,az);
});

test("sual, farsca rəqəm, ayrı-ayrı itmiş replikaların öz konteksti",async()=>{
  assert.equal(Y.tercumeSetri("Вы придёте?","Gələcəksiniz."),"");
  assert.equal(Y.tercumeSetri("چند روز؟ ۱۲","Neçə gün? 12"),"Neçə gün? 12");
  assert.equal(Y.tercumeSetri("۱۲ نفر","13 nəfər"),"");
  const again=[];
  const result=await A.tamamla(src,az,async(rows,ctx)=>{
    if(!ctx.yeniden)return [az[1]];
    again.push([ctx.evvel,ctx.sonra]);
    return [az[rows[0].b]];
  },true);
  assert.deepEqual(again,[[undefined,src[1].m],[src[1].m,undefined]]);
  assert.deepEqual(result,az);
});
test("xarici danışığın yalnız seçilmiş sətirləri dinlənir",async()=>{
  const ses=A.sesHissesi("src.mp4",[src[0],src[2]],(cmd,args)=>{
    assert.ok(args.includes("aselect='between(t,0.000,1.000)+between(t,2.000,3.000)',asetpts=N/SR/TB"));
    return {status:0,stdout:Buffer.from("test")};
  });
  const p=Y.YOXLA+JSON.stringify({duzelt:true,tercume:true,basliq:"Başlıq",hisseler:src,qaralama:az.map(c=>c.m)});
  await Y.sorgu(p,[],{ses,gemini:async parts=>{
    assert.deepEqual(parts[0].inline_data,ses);
    assert.ok(parts.at(-1).text.includes("I did not call."));
    return JSON.stringify({setirler:az.map(c=>c.m),yoxlama:["1t","1c","3t"].map(x=>({menbe:x,ceviri:x,tam:true}))});
  }});
});

test("qısa xarici söz eşidilmədən nida inkar sayılmır",async()=>{
  const ses={mime_type:"audio/mpeg",data:"YQ=="};
  const oxu=(nov,metn="")=>Y.qisaSes(ses,{gemini:async parts=>{
    assert.deepEqual(parts[0],{inline_data:ses});
    assert.equal(parts.length,2);
    assert.doesNotMatch(parts[1].text,/Yox|Зайдёте/);
    return JSON.stringify({nov,metn});
  }});
  assert.equal(await oxu("reaksiya"),"");
  assert.equal(await oxu("yerli"),"");
  assert.equal(await oxu("reaksiya","Yox"),null);
  assert.equal(await oxu("qeyri-müəyyən"),null);
  assert.equal(await oxu("nitq"),null);
  assert.equal(await oxu("nitq","Зайдёте?"),"Зайдёте?");
  assert.equal(await oxu("nitq","No!"),"No!");
  assert.equal(await Y.qisaSes(null,{}),null);
});

test("dil dəyişəndə buraxılmış cavab və qabağa çəkilmiş son söz keçmir",async()=>{
  const R=require("../.github/scripts/v2/replika.cjs");
  const vaxt=[[14.84,15.56],[15.87,18.5],[19.07,21.38],[21.63,23.81]];
  const s=["Suci!","Nisam ratni zločinac.","S prijezirom odbacujem vašu presudu.","Stop, please. Please sit down."];
  const setirler=s.map((m,i)=>({sira:i+1,b:vaxt[i][0]-14.84,m,dil:i===3?"en":"hr",danisan:i===3?1:2,registr:"aşağı"}));
  const oxu=rows=>R.oxu({tam:true,setirler:rows},vaxt,0);
  assert.equal(oxu([setirler[3]]),null);
  assert.equal(oxu(setirler.filter((_,i)=>i!==1)),null);
  for(const x of [{b:0},{dil:"tr"},{dil:"az"},{m:""},{sira:2},{b:null}]) {
    assert.equal(oxu([...setirler.slice(0,3),{...setirler[3],...x}]),null);
  }
  const rows=A.hisseler({hisseler:oxu(setirler)});
  const az=["Hakimlər!","Mən hərbi cinayətkar deyiləm.","Hökmünüzü ikrahla rədd edirəm.","Dayanın, lütfən. Lütfən, əyləşin."];
  const cues=await A.tamamla(rows,[],async src=>src.map((h,i)=>({...h,m:az[i]})),true);
  assert.deepEqual(cues.map(c=>[c.b,c.s]),vaxt);
  assert.deepEqual(cues.map(c=>c.danisan),["0:2","0:2","0:2","0:1"]);
  assert.deepEqual(cues.map(c=>c.m),az);
});
test("maddənin bəndi itmir və fasilələr səsdən kəsilmir",()=>{
  assert.equal(Y.tercumeSetri("Under Rule 101(C)","101-ci qaydaya əsasən"),"");
  assert.ok(Y.tercumeSetri("Under Rule 101C","101-ci qaydanın C bəndinə əsasən"));
  assert.ok(Y.tercumeSetri("In 2020 I came.","2020-ci ildə gəldim."));
  A.sesHissesi("src.mp4",[src[0],src[2]],(cmd,args)=>{
    assert.match(args[args.indexOf("-af")+1],/^volume=0:enable='not\(between/);
    return {status:0,stdout:Buffer.from("test")};
  },true);
});
test("altyazının səbəbi yayım tarixçəsində qalır, şəxsi mətn yazılmır",()=>{
  const H=require("../.github/scripts/v2/hal.cjs"), h=H.bos(), now=Date.now();
  const x={id:"sub",tercumeNovu:"yazi",sesSebeb:"vaxt"};
  H.qeydPost(h,x,now,["telegram"]);
  assert.equal(h.posted[0].sesSebeb,"vaxt");
  H.qeydPost(h,{...x,tercumeNovu:"ses"},now+50,["youtube"]);
  assert.equal(h.posted[0].sesSebeb,undefined);
  H.qeydPost(h,{...x,id:"sub2",sesSebeb:"məxfi mətn"},now+100,["telegram"]);
  assert.equal(h.posted[1].sesSebeb,undefined);
});

test("Replika sxemində Gemini-nin 400 ilə rədd etdiyi uzun massiv həddi yoxdur, 50 sətir həddi yerli qalır",()=>{
  const S=require("../.github/scripts/v2/replika.cjs");
  assert.equal(S.sxem.properties.setirler.maxItems,undefined);
  const setir={b:0,dil:"en",m:"Yes",danisan:1,registr:"aşağı"};
  const cox=n=>Array.from({length:n},(_,i)=>[i,i+1]);
  const rows=n=>cox(n).map(([b],i)=>({...setir,sira:i+1,b}));
  assert.equal(S.oxu({tam:true,setirler:rows(50)},cox(50),0).length,50);
  assert.equal(S.oxu({tam:true,setirler:rows(51)},cox(51),0),null);
});

test("Sahibin videosunda dəqiq modelin bir dildə boşluqsuz yazısı ehtiyatdır, qarışıq və yarımçıq nitq keçmir",()=>{
  const {ehtiyat}=require("../.github/scripts/v2/replika.cjs");
  const y={audio:true,deqiq:true,yalniz_dil:false,dil:"ru",dil_p:.997,soz:8,bos_xarici:0,xarici_aralar:[[0.06,11.5],[11.5,21.3]],
    hisseler:[{b:0.1,s:11.4,m:"Мой дед всегда высыпал соль"},{b:11.6,s:21.2,m:"Вода поднимала пепел"}]};
  assert.equal(ehtiyat(y,46),y);
  for(const x of [{deqiq:undefined},{dil_p:.189},{bos_xarici:1},{yalniz_dil:true},{dil:"tr"},{hisseler:y.hisseler.slice(0,1)},{xarici_aralar:[]}])
    assert.equal(ehtiyat({...y,...x},46),null,JSON.stringify(x));
  assert.equal(ehtiyat(null,46),null);
});

test("Sahibin çığırtı və mühit səsi mənalı nitq sayılmır, uydurma altyazı yaranmır",async()=>{
  const R=require("../.github/scripts/v2/replika.cjs"), A=require("../.github/scripts/v2/altyazi.cjs");
  const qisqiriq={audio:true,dil:"en",dil_p:.41,deqiq:true,bos_xarici:1,soz:1,
    xarici_aralar:[[0.4,12.2],[14,28.5],[30,48.1]],hisseler:[{b:1.1,s:1.5,m:"Ah"}]};
  const bos=await R.sahibNitq("yox.mp4",qisqiriq,50,{qisa:async()=>""});
  assert.equal(bos.dil,"");
  assert.deepEqual(bos.hisseler,[]);
  assert.equal(A.lazim(bos),false);
  assert.equal(await R.sahibNitq("yox.mp4",qisqiriq,50,{qisa:async()=>null}),null);
  const nitq=await R.sahibNitq("yox.mp4",qisqiriq,50,{
    qisa:async()=>"Hold the rope",
    dinle:async()=>({audio:true,dil:"en",soz:3,bos_xarici:0,xarici_aralar:qisqiriq.xarici_aralar,
      hisseler:[{b:0.4,s:12.2,m:"Hold the rope"},{b:14,s:28.5,m:"Come on"},{b:30,s:48.1,m:"Again please"}]})
  });
  assert.equal(nitq.hisseler.length,3);
  assert.equal(await R.sahibNitq("yox.mp4",qisqiriq,50,{qisa:async()=>"Hold the rope",dinle:async()=>null}),null);
});
