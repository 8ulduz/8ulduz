"use strict";
// Sahib, 2026-12-23: mənbənin başlıq lövhəsi bütün videolarda ya kəsilir, ya
// görüntüdən silinir. Üstünə rəngli lövhə qoyulmur. Danışıq altyazısı və səhnənin real yazısı qalır.
const test=require("node:test"), assert=require("node:assert/strict");
const fs=require("node:fs"), os=require("node:os"), path=require("node:path");
const {spawnSync}=require("node:child_process");
const Z=require("../.github/scripts/v2/zolaq.cjs"), Y=require("../.github/scripts/v2/yoxla.cjs");
const Son=require("../.github/scripts/v2/son-kadr.cjs"), MD=require("../.github/scripts/v2/media.cjs");
const yuvarla=b=>b.map(v=>+v.toFixed(3));

test("Bitişik sətirlər bir lövhədir, uzaqdakılar ayrı qalır",()=>{
  assert.deepEqual(Z.birlesdir([[.1,.86,.6,.05],[.1,.92,.5,.05],[0,.02,.4,.05]]).map(yuvarla),[[.1,.86,.6,.11],[0,.02,.4,.05]]);
});

test("Kənardakı enli lövhə kəsilir, kadr içindəki lövhə yerində silinir",()=>{
  const alt=[0,.86,1,.14];
  const r=Z.qur([alt],{width:1080,height:1200});
  assert.ok(r.ic.zolaq && r.ic.y===0 && r.ic.h<=1200*.86 && r.ic.h>1200*.83 && r.ic.h%2===0);
  assert.deepEqual(r.silinen,[]);
  const ust=Z.qur([[0,0,1,.12]],{width:1280,height:720});
  assert.ok(ust.ic.y>=.12*720 && ust.ic.y+ust.ic.h===720);
  for (const [b,w,h] of [[[0,.4,1,.17],1080,1920],[[.1,.4,.8,.15],1080,1200]]) {
    const o=Z.qur([b],{width:w,height:h});
    assert.equal(o.ic,null);
    assert.equal(o.silinen.length,1);
  }
  assert.deepEqual(Z.qur([],{width:1080,height:1200}),{ic:null,silinen:[]});
  // Lövhənin altındakı danışıq altyazısı kəsimlə itmir.
  const d=Z.qur([[0,.8,1,.1]],{width:1080,height:1200,danisiq:[[.1,.92,.8,.05]]});
  assert.equal(d.ic,null);
  assert.equal(d.silinen.length,1);
});

// Sahib, 2026-12-24: şaquli videoda mənbənin böyük zolağı kəsilir.
test("9:16 çəkilişdə bütün eni tutan böyük zolaq kəsilir, kiçik və ensiz yazı yerində silinir",()=>{
  const o={width:1080,height:1920};
  const alt=Z.qur([[0,.78,1,.22]],o), ust=Z.qur([[0,0,1,.18]],o);
  assert.ok(alt.ic.zolaq && alt.ic.y===0 && alt.ic.h<=.78*1920 && alt.ic.h>.75*1920);
  assert.ok(ust.ic.y>=.18*1920 && ust.ic.y+ust.ic.h===1920);
  assert.deepEqual([alt.silinen,ust.silinen],[[],[]]);
  // tg-demokrataz: zolaq kənardan yuxarıdadır, altındakı hissə də gedir.
  const orta=Z.qur([[.02,.66,.95,.165]],o);
  assert.ok(orta.ic.y===0 && orta.ic.h<=.65*1920 && orta.ic.h>.62*1920);
  assert.deepEqual(orta.silinen,[]);
  for (const b of [[0,.94,1,.04],[.1,.8,.7,.2],[0,.4,1,.6],[0,.52,1,.2]]) {
    const r=Z.qur([b],o);
    assert.deepEqual([r.ic,r.silinen.length],[null,1]);
  }
  // tg-demokrataz/22531: zolağa toxunan altyazı yarıdan bölünmür, bütöv qalır.
  const s=Z.qur([[.02,.66,.95,.165]],{...o,danisiq:[[.2,.625,.6,.035]]});
  assert.ok(s.ic.zolaq && s.ic.h>=.66*1920-2 && s.ic.h<=.67*1920);
  // Danışıq altyazısı kəsimlə itmir.
  assert.equal(Z.qur([[0,.78,1,.22]],{...o,danisiq:[[.1,.9,.8,.05]]}).ic,null);
});

// tg-azxeber1/66878: qırmızı lövhənin solu silinmiş, sağı ekranda qalmışdı.
test("Sabit sətrin yarısı nişan, yarısı altyazı sayılanda bütöv götürülür",()=>{
  const xett=[0,.51,.79,.06], q={metn:1,kadr:32,pay:1,san:9,qutu:xett,xett,lovhe:true};
  const sol=[0,.515,.5,.05], sag=[.53,.515,.25,.05], bas=[0,.605,1,.14];
  const r=Z.butov({ortuk:[sol],zolaqlar:[bas],danisiq:[sag],sehne:[]},[null,q]);
  assert.deepEqual([r.ortuk,r.zolaqlar,r.danisiq,r.say],[[],[bas,xett],[],2]);
  // Lövhəsiz adın yarısı ölçülübsə, sahə sətrin axırına qədər açılır.
  const ad=Z.butov({ortuk:[[.1,.1,.2,.03]],zolaqlar:[]},[{metn:1,xett:[.1,.1,.5,.03],lovhe:false}]);
  assert.deepEqual(ad.ortuk.map(yuvarla),[[.1,.1,.5,.03]]);
  const zol=Z.butov({ortuk:[],zolaqlar:[sol]},[q]);
  assert.deepEqual(zol.zolaqlar.map(yuvarla),[[0,.51,.79,.06]]);
  // Dəyişən danışıq altyazısına və ölçüsüz sahəyə toxunulmur.
  for (const o of [null,[null],[{...q,metn:6}],[{...q,xett:undefined}],[{...q,xett:[0,0,NaN,1]}]]) {
    const s=Z.butov({ortuk:[sol],zolaqlar:[],danisiq:[sag],sehne:[]},o);
    assert.deepEqual([s.ortuk,s.zolaqlar,s.danisiq,s.say],[[sol],[],[sag],0]);
  }
});

test("Kəsimdən sonra yeni kənarda qalan ikinci lövhə əvvəl silinir, iz qalsa kəsilir",()=>{
  const lovhe=[[0,.605,1,.14],[0,.51,.93,.06]], ilk=Z.qur(lovhe,{width:464,height:848});
  assert.ok(ilk.ic.h>.55*848 && ilk.silinen.length===1);
  const o={width:464,height:848,kesik:true};
  const r=Z.qur(lovhe,o);
  assert.ok(r.ic.zolaq && r.ic.y===0 && r.ic.h<=.51*848 && r.ic.h>=.45*848);
  assert.deepEqual(r.silinen,[]);
  // Çəkilişin yarıdan çoxunu aparan ikinci kəsim olmur.
  const c=Z.qur([[0,.605,1,.14],[0,.4,1,.1]],o);
  assert.ok(c.ic.h>.55*848 && c.silinen.length===1);
});

test("Silinməyən lövhə kənarda olmasa da video itmir, lövhədən yuxarısı qalır",()=>{
  // tg-aztv_resmi/50607: sinənin üstündə üç sətirlik mavi lövhə.
  const lovhe=[[.045,.66,.76,.145]], o={width:352,height:640};
  assert.equal(Z.qur(lovhe,o).ic,null,"əvvəl yerində silinir");
  assert.equal(Z.qur(lovhe,{...o,kesik:true}).ic,null,"iz qalanda daha güclü silmə var");
  const r=Z.qur(lovhe,{...o,kesik:true,son:true});
  assert.ok(r.ic.zolaq && r.ic.y===0 && r.ic.h<=.66*640 && r.ic.h>=.63*640);
  assert.deepEqual(r.silinen,[]);
  // Danışığın altyazısı və çəkilişin yarıdan çoxu kəsilmir, kiçik yazı üçün kəsim yoxdur.
  assert.equal(Z.qur(lovhe,{...o,kesik:true,son:true,danisiq:[[.1,.9,.8,.05]]}).ic,null);
  assert.equal(Z.qur([[.1,.52,.6,.1],[.1,.2,.6,.1]],{...o,kesik:true,son:true}).ic,null);
  assert.equal(Z.qur([[.1,.7,.2,.05]],{...o,kesik:true,son:true}).ic,null);
});

test("Şablondan ayrılmış çəkilişin içində kəsim mənbənin ölçüsünə qaytarılır",()=>{
  const ic={x:0,y:400,w:1080,h:1000,W0:1080,H0:1920,pay:52,xett:.9};
  const r=Z.qur([[0,1250/1920,1,150/1920]],{width:1080,height:1920,ic});
  assert.equal(r.ic.y,400);
  assert.ok(r.ic.y+r.ic.h<=1250);
  assert.equal(r.ic.H0,1920);
});

test("Silinən sahə pəncərədən mənbənin tam kadrına düzgün qaytarılır, rəngli lövhə qalmayıb",()=>{
  assert.deepEqual(Z.menbede([[0,.5,1,.1]],{x:0,y:400,w:1080,h:1000},1080,2000).map(yuvarla),[[0,.45,1,.05]]);
  for (const f of ["media.cjs","zolaq.cjs"])
    assert.doesNotMatch(fs.readFileSync(path.join(__dirname,"../.github/scripts/v2",f),"utf8"),/plaka|suzgec|0b1426@0\.88/);
});

test("Cavabdakı lövhə qorunan yazıya çevrilmir, səhv koordinat gizlədilmir",()=>{
  const r=Y.tehlukesizlikOxu({red:"",zolaqlar:[{box_2d:[860,0,1000,1000]}],
    ortuk:[{tip:"loqo",box_2d:[880,20,960,120]}],
    yazilar:[{tip:"sehne",box_2d:[880,150,960,700]},{tip:"danisiq",box_2d:[700,100,760,900]},{tip:"sehne",box_2d:[300,300,340,500]}]});
  assert.equal(r.ortukXeta,"");
  assert.deepEqual(r.zolaqlar,[[0,.86,1,.14]]);
  assert.deepEqual([r.ortuk.length,r.sehne.length,r.danisiq.length],[1,1,1]);
  assert.match(Y.tehlukesizlikOxu({zolaqlar:[{box_2d:[9,9,9,9]}]}).ortukXeta,/yararsız/);
  assert.match(Y.tehlukesizlikOxu({zolaqlar:[{box_2d:[0,0,900,1000]}]}).ortukXeta,/çoxunu/);
});

test("Son kadrda qalan mənbə başlığı mənbəyə qaytarılıb növbəti montajda örtülür",()=>{
  const o={ortuk:[],yazilar:[],danisiq:[],zolaqlar:[]};
  const m={sx:1080,sy:1200,dx:0,dy:180};
  const q=[{tip:"basliq",box_2d:[Math.round(1212/1.92),0,Math.round(1380/1.92),1000]}];
  assert.equal(Son.duzelt(o,m,q,0),true);
  assert.deepEqual(o.ortuk,[]);
  assert.ok(Math.abs(o.zolaqlar[0][1]-.86)<.01 && Math.abs(o.zolaqlar[0][3]-.14)<.01);
  assert.equal(Son.duzelt({ortuk:[],yazilar:[],danisiq:[[0,.86,1,.14]],zolaqlar:[]},m,q,0),false);
});

const cvVar=spawnSync("python3",["-c","import cv2, numpy"]).status===0;
const ffmpegVar=spawnSync("ffmpeg",["-version"]).status===0;
// Sahibin göndərdiyi nümunə: mavi lövhə 0,3-cü saniyədən aşağıdan açılır, ağ yazı.
for (const [ad,w,h,ust,alt,nov] of [["kənar lövhə",540,600,.855,1,"kesildi"],["telefon kadrı",540,960,.64,.79,"kesildi"],["telefon kadrının ortası",540,960,.40,.52,"silindi"],
  ["kadrın ortası",540,600,.40,.52,"silindi"]])
  test("FFmpeg montajında mənbə başlığından iz qalmır: "+ad,{skip:!ffmpegVar || !cvVar},t=>{
    const dir=fs.mkdtempSync(path.join(os.tmpdir(),"v2-zolaq-"));
    t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
    const file=path.join(dir,"in.mp4"), out=path.join(dir,"out.mp4");
    const y=Math.round(ust*h), hund=Math.round((alt-ust)*h);
    const font=path.resolve(__dirname,"../.github/scripts/fonts",fs.readdirSync(path.join(__dirname,"../.github/scripts/fonts")).find(f=>/\.ttf$/i.test(f)));
    const v="testsrc2=size="+w+"x"+h+":rate=25:duration=2,hue=s=0,eq=brightness=-0.25:contrast=0.5,"+
      "drawbox=x=0:y="+y+":w=iw:h="+hund+":color=0x0060ff:t=fill:enable='gte(t,0.3)',"+
      "drawtext=fontfile="+font+":text='Mənbənin öz başlığı':fontsize=34:fontcolor=white:x=40:y="+(y+18)+":enable='gte(t,0.3)'";
    const g=spawnSync("ffmpeg",["-nostdin","-v","error","-f","lavfi","-i",v,"-f","lavfi","-i","sine=d=2","-c:v","libx264","-crf","12","-pix_fmt","yuv420p","-c:a","aac","-shortest",file]);
    assert.equal(g.status,0,String(g.stderr));
    const r=MD.render({file,out,title:"Sumqayıtlı gənclərin “reportajı” işə yaradı",teze:true,ortuk:[],yazilar:[],zolaqlar:[[0,ust,1,alt-ust]]});
    assert.equal(r.ok,true,r.sebeb);
    assert.equal(r.ic?.zolaq ? "kesildi" : r.silinen.length ? "silindi" : "",nov);
    const p=MD.probe(out);
    assert.deepEqual([p.width,p.height,p.audio],[1080,1920,true]);
    for (const san of ["0.1","0.8","1.7"]) {
      const k=spawnSync("ffmpeg",["-nostdin","-v","error","-ss",san,"-i",out,"-vf","scale=540:960","-frames:v","1","-f","rawvideo","-pix_fmt","rgb24","-"],{maxBuffer:4e6}).stdout;
      assert.equal(k.length,540*960*3);
      let mavi=0;
      for (let i=0;i<k.length;i+=3) if (k[i+2]>150 && k[i+2]-k[i]>90) mavi++;
      assert.equal(mavi<60,true,san+" s: mavi lövhədən "+mavi+" piksel qalıb");
    }
    if (process.env.ZOLAQ_NUMUNE) {
      for (const [f,n] of [[file,"evvel"],[out,"sonra"]])
        spawnSync("ffmpeg",["-nostdin","-v","error","-y","-ss","1.2","-i",f,"-frames:v","1","-vf","scale=-2:960",path.join(process.env.ZOLAQ_NUMUNE,ad.replace(/ /g,"-")+"-"+n+".png")]);
    }
  });

// tg-flash1news/116222: ukraynaca yer adı, tarix və şərh fonsuz yazılmışdı və qalmışdı.
test("Müəllifin fonsuz yazıları da mənbə yazısı sayılır, yalnız danışıq altyazısı və fiziki yazı qorunur",()=>{
  for (const p of [Y.PROMPT,Y.ORTUK_YOXLA]) assert.match(p,/yer adı, tarix, şərh/);
  assert.match(Y.PROMPT,/Fonu olmayan, birbaşa görüntünün üstünə yazılmış sətir də/);
  assert.doesNotMatch(Y.PROMPT,/digər yazılar "sehne"/);
  const r=Z.qur([[.15,.05,.8,.15],[.25,.5,.5,.06],[.18,.81,.65,.04]],{width:1080,height:1920});
  assert.deepEqual([r.ic,r.silinen.length],[null,3]);
});

test("Mənbə qrafikası çəkilişin çoxunu tutursa, video dağılmış halda dərc edilmir",()=>{
  // tg-redaktoraaz/17819: bütöv ekranlı "NECƏ", "NƏ VAXT?" kartları.
  const kart=Z.qur([[.069,.4,.93,.12],[.02,.1,.6,.35]],{width:672,height:848});
  assert.ok(Z.pay(kart.silinen)>Z.HEDD);
  const adi=Z.qur([[.149,.041,.787,.171],[.24,.492,.522,.071],[.178,.811,.63,.037]],{width:1072,height:1904});
  assert.ok(Z.pay(adi.silinen)<Z.HEDD);
  // Üst-üstə düşən ölçülər iki dəfə sayılmır.
  assert.ok(Math.abs(Z.pay([[0,0,.5,.5],[0,0,.5,.5]])-.25)<.01);
});

test("Mənbənin qrafik montajı ilk baxışda tanınır, adi başlıqlı çəkiliş isə qalır",()=>{
  const j={red:"",goruntu:"video",ortuk:[],yazilar:[],obyektler:[],zolaqlar:[{box_2d:[640,0,750,1000]}]};
  assert.equal(Y.tehlukesizlikOxu({...j,qrafika:true}).qrafika,true);
  assert.equal(Y.tehlukesizlikOxu({...j,qrafika:false}).qrafika,undefined);
  assert.equal(Y.tehlukesizlikOxu(j).qrafika,undefined);
  assert.match(Y.PROMPT,/"qrafika" yalnız mənbənin özü/);
});

test("Son yoxlama bizim öz bloku mənbə yazısı saysa, video itmir, başqa yerdəki iz isə keçmir",async()=>{
  const bizim=[{tip:"kanal_adi",box_2d:[725,55,747,404]},{tip:"basliq",box_2d:[719,16,846,554]}];
  const yox=async(qaliq,blokOrtulu,blok=true)=>{
    let iz=null;
    const sebeb=await Son.yoxla("video.mp4",{env:{},blokOrtulu,qaliq:q=>{iz=q;},opts:{kadrlar:()=>["1","2","3"],bloklarVar:()=>true,
      sorgu:async()=>({yad:true,blok,qaliq})}});
    return {sebeb,iz};
  };
  assert.deepEqual(await yox(bizim,true),{sebeb:"",iz:null});
  assert.deepEqual(await yox(bizim,undefined),{sebeb:"",iz:null});
  const ac=await yox(bizim,false);
  assert.ok(ac.sebeb && ac.iz.length===1 && ac.iz[0].oz);
  // Telefon çəkilişində həmin iz bloku örtdürür və növbəti yoxlama keçir.
  const o={ortuk:[],yazilar:[],danisiq:[],zolaqlar:[]}, m={sx:1080,sy:1920,dx:0,dy:0};
  assert.equal(Son.duzelt(o,m,ac.iz,0),true);
  const silinen=o.zolaqlar.map(([x,y,w,h])=>[1080*x,1920*y,1080*(x+w),1920*(y+h)]);
  assert.equal(Z.blokOrtulu(silinen,m),true);
  assert.equal(Z.blokOrtulu([],m),false);
  assert.equal(Z.blokOrtulu([],{sx:1080,sy:1200,dx:0,dy:160}),true);
  const yad={tip:"basliq",box_2d:[100,100,200,900]};
  const r=await yox([...bizim,yad],true);
  assert.ok(r.sebeb);
  assert.deepEqual(r.iz,[yad]);
  assert.ok((await yox([],true)).sebeb);
  assert.ok((await yox(bizim,true,false)).sebeb);
});

test("danışığın dəyişən altyazısı bütöv saxlanır, nitqsiz şərh və duran başlıq silinir",()=>{
  const Z=require("../.github/scripts/v2/zolaq.cjs"), b=[.3,.65,.3,.07], q=[.1,.64,.8,.1];
  const olcu=[{metn:9,kadr:18,pay:.1,san:3,qutu:q}];
  assert.deepEqual(Z.altyaziAyir([b],olcu,[[0,0,.1,.1]],true),{zolaqlar:[],danisiq:[[0,0,.1,.1],q],saxlanan:[q]});
  assert.deepEqual(Z.altyaziAyir([b],olcu,[],undefined).saxlanan,[q]);
  assert.deepEqual(Z.altyaziAyir([b],olcu,[],false),{zolaqlar:[b],danisiq:[],saxlanan:[]});
  for (const o of [null,[null],[{...olcu[0],metn:2}],[{...olcu[0],san:12}],[{...olcu[0],pay:.9}],[{...olcu[0],qutu:[0,0,NaN,1]}]])
    assert.deepEqual(Z.altyaziAyir([b],o,[],true).zolaqlar,[b]);
});
test("saxlanan altyazını son yoxlama başlıq sayırsa, növbəti cəhd onu bütöv silir",()=>{
  const Son=require("../.github/scripts/v2/son-kadr.cjs"), q=[.1,.64,.8,.1];
  const o={yazilar:[],ortuk:[],zolaqlar:[],danisiq:[q],saxlanan:[q]};
  assert.equal(Son.duzelt(o,{sx:1080,sy:1920,dx:0,dy:0},[{tip:"basliq",box_2d:[650,300,720,600]}],0),true);
  assert.deepEqual([o.saxlanan,o.danisiq,o.zolaqlar.length],[[],[],1]);
  assert.ok(o.zolaqlar[0][0]<=.1 && o.zolaqlar[0][2]>=.79);
});
test("son yoxlama yazının silindiyi anlara da baxır",()=>{
  const MD=require("../.github/scripts/v2/media.cjs"), a=MD.anlar(90,true,[20,50,80]);
  assert.equal(a.length,6);
  for (const t of ["20.00","50.00","80.00"]) assert.ok(a.includes(t));
  assert.deepEqual(a.map(Number),a.map(Number).slice().sort((x,y)=>x-y));
  assert.deepEqual(MD.anlar(90,true,[]),MD.anlar(90,true));
});

test("videonun öz siyahısı lövhə sayılmır, epizod onun üstündən kəsilmir (X 2129477512694473003)",()=>{
  const Z=require("../.github/scripts/v2/zolaq.cjs"), Y=require("../.github/scripts/v2/yoxla.cjs");
  const siyahi=[.06,.56,.38,.42], loqo=[.38,0,.24,.04], olcu={width:480,height:648};
  const j=(z,o=[])=>({red:"",zolaqlar:z,ortuk:o,yazilar:[]});
  const qutu=([x,y,w,h])=>[y,x,y+h,x+w].map(v=>Math.round(v*1000));
  const h=Y.tehlukesizlikOxu(j([{siyahi:true,box_2d:qutu(siyahi)},{box_2d:[500,60,550,500]}],[{tip:"loqo",box_2d:qutu(loqo)}]));
  assert.equal(h.zolaqlar.length,2,"siyahı yanındakı başlıqla birləşmir");
  assert.equal(h.siyahi.length,1);
  assert.equal(Y.tehlukesizlikOxu(j([{box_2d:qutu(siyahi)}])).siyahi,undefined);
  const r=Z.siyahiAyir(h.zolaqlar,null,h.siyahi);
  assert.deepEqual([r.siyahi,r.qalan],[h.siyahi,[h.zolaqlar[0]]]);
  // 26 dekabrda "son" kəsimi siyahıdan yuxarını saxlayıb qalanını atmışdı.
  const son={...olcu,kesik:true,son:true};
  assert.ok(Z.qur([siyahi],son).ic,"səhv belə yaranmışdı");
  assert.equal(Z.qur([siyahi],{...son,danisiq:[siyahi]}).ic,null);
  // Ad göstərilməsə də, alt-alta düzülən sətirlər siyahını tanıdır.
  const q={metn:2,san:50,setir:10,sira:true,fon:false,yer:[.05,.57,.42,.4]}, ayir=(o,s)=>Z.siyahiAyir([siyahi],o,s).siyahi.length;
  const [b]=Z.siyahiAyir([siyahi],[q],[]).siyahi;
  assert.ok(b[0]<=.05 && b[0]+b[2]>=.47-1e-9 && b[1]+b[3]>=.98-1e-9);
  for (const o of [null,[null],[{...q,sira:false}],[{...q,setir:4}],[{...q,lovhe:true}],
    // Beş sətirlik xəbər lövhəsinin də sətirləri düz sıradadır. Fonu ölçülməyibsə, yenə siyahı sayılmır.
    [{...q,setir:5,fon:true}],[{...q,setir:5,fon:null}]]) assert.equal(ayir(o,[]),0);
  // Bir-iki sətirlik yazıya siyahı deyilsə, ölçü bunu düzəldir.
  assert.equal(ayir([{...q,setir:2,sira:false}],[siyahi]),0);
  assert.equal(ayir([{...q,setir:3,sira:false}],[siyahi]),1);
  // Üç sətirlik fonlu xəbər lövhəsi (tg-azxeber1/66878) səhvən siyahı adlansa da, qalmır.
  assert.equal(ayir([{...q,setir:3,sira:false,fon:true}],[siyahi]),0);
  assert.equal(ayir([{...q,setir:3,sira:false,fon:null}],[siyahi]),1);
  assert.equal(ayir([{...q,setir:3,sira:false,fon:null,lovhe:true}],[siyahi]),0);
  // Kadrın yarısını tutan cədvəl onsuz da silinə bilmir.
  assert.equal(Z.siyahiAyir([[.04,.3,.92,.55]],[{...q,setir:0,sira:false}],[[.04,.3,.92,.55]]).siyahi.length,1);
  // Siyahının ayrıca verilmiş sətri başlıq kimi silinmir, ölçülər sırasını itirmir.
  const s=Z.siyahiAyir([[.1,.1,.6,.05],siyahi,[.1,.7,.2,.03]],[{metn:1},q,{metn:3}],[siyahi]);
  assert.deepEqual([s.qalan,s.olculer],[[[.1,.1,.6,.05]],[{metn:1}]]);
});
test("öz fonu olmayan iri yazıdan kəsim keçmir, lövhədən keçir",()=>{
  const Z=require("../.github/scripts/v2/zolaq.cjs"), b=[.05,.6,.8,.2], kicik=[.1,.1,.4,.05], o={width:480,height:648,kesik:true,son:true};
  assert.deepEqual(Z.fonsuzlar([b,kicik],[{fon:false},{fon:false}]),[b]);
  for (const q of [{fon:true},{fon:false,lovhe:true},{},null]) assert.deepEqual(Z.fonsuzlar([b],[q]),[]);
  assert.deepEqual(Z.fonsuzlar([b],null),[]);
  assert.ok(Z.qur([b],o).ic);
  assert.equal(Z.qur([b],{...o,fonsuz:[b]}).ic,null);
});
test("sahibin videosunda silinməyən böyük yazı məzmun kimi qalır, kiçik başlıq qalmır",async()=>{
  const Z=require("../.github/scripts/v2/zolaq.cjs"), Son=require("../.github/scripts/v2/son-kadr.cjs");
  const siyahi=[.06,.56,.38,.42], basliq=[.1,.1,.6,.05];
  assert.deepEqual(Z.mezmunAyir([siyahi,basliq]),{mezmun:[siyahi],qalan:[basliq]});
  const yer=Z.kadrda([siyahi],{sx:1080,sy:1460,dx:0,dy:0});
  assert.ok(Math.abs(yer[0][1]-.56*1460/1920)<1e-9);
  const yoxla=async qaliq=>{
    let iz;
    const sebeb=await Son.yoxla("x/video.mp4",{env:{},log(){},mezmun:yer,redaksiya:{basliq:"Ən yaxşı qollar"},qaliq:q=>{iz=q;},
      opts:{kadrlar:()=>["1","2","3"],bloklarVar:()=>true,sorgu:async(p,k,o)=>{
        assert.deepEqual(o.redaksiya.mezmun,yer);
        return {yad:true,blok:true,qaliq};
      }}});
    return {sebeb,iz};
  };
  const icinde={tip:"basliq",box_2d:[440,70,700,400]};
  assert.equal((await yoxla([icinde])).sebeb,"");
  const loqo={tip:"loqo",box_2d:[10,400,40,600]};
  const r=await yoxla([icinde,loqo]);
  assert.match(r.sebeb,/qalıb/);
  assert.deepEqual(r.iz,[loqo]);
  // Siyahının içindəki kanal loqosu məzmun sayılmır.
  assert.match((await yoxla([{...icinde,tip:"loqo"}])).sebeb,/qalıb/);
});
test("saxlanan yazı kadrı kəsdirmir, ondan aşağıdakı lövhə yenə kəsilir",()=>{
  const Z=require("../.github/scripts/v2/zolaq.cjs"), o={width:480,height:648};
  const yazi=[.05,.57,.6,.4], ust=[.05,.55,.8,.15], lovhe=[.1,.74,.5,.17], son={...o,kesik:true,son:true};
  assert.equal(Z.qur([yazi],o).ic.h,360,"adi videoda kənar lövhə kəsilir");
  assert.equal(Z.qur([yazi],{...o,fonsuz:[yazi]}).ic,null);
  const r=Z.qur([ust,lovhe],{...son,fonsuz:[ust]}).ic;
  assert.ok(r.h>=.7*648 && r.h<=.74*648,"kəsim yazının altından, lövhənin üstündən keçir: "+r.h);
});
test("saxlanan siyahının içindəki loqonun yeri qorunan sahədən çıxılır",()=>{
  const Z=require("../.github/scripts/v2/zolaq.cjs"), S=require("../.github/scripts/v2/son-kadr.cjs");
  const siyahi=[.06,.56,.38,.42], loqo=[.08,.92,.2,.05], sahe=l=>l.reduce((s,b)=>s+b[2]*b[3],0);
  const q=Z.cixar([siyahi],[loqo]);
  assert.ok(q.every(b=>!(Z.ortaq(b,loqo)>1e-9)));
  assert.ok(Math.abs(sahe(q)-sahe([siyahi])+sahe([loqo]))<1e-9);
  assert.deepEqual(Z.cixar([siyahi],[[.7,.05,.2,.05]]),[siyahi]);
  const m={sx:1080,sy:1920,dx:0,dy:0}, iz=[{tip:"loqo",box_2d:[920,80,970,280]}];
  const al=mezmun=>{ const w={yazilar:[],ortuk:[],zolaqlar:[],danisiq:[siyahi],mezmun}; return [S.duzelt(w,m,iz,0),w.ortuk.length]; };
  assert.deepEqual(al([siyahi]),[true,1]);
  assert.deepEqual(al([]),[false,0],"danışıq altyazısının üstü silinmir");
  // Siyahının özü loqo adlansa, silinmir.
  const bas={yazilar:[],ortuk:[],zolaqlar:[],danisiq:[siyahi],mezmun:[siyahi],siyahi:[siyahi]};
  assert.equal(S.duzelt(bas,m,[{tip:"loqo",box_2d:[560,60,980,440]}],0),false);
  // İri loqo silinir. Saxlanmayan siyahıya bu hədd aid deyil.
  assert.equal(S.duzelt(bas,m,[{tip:"loqo",box_2d:[570,240,750,430]}],0),true);
  assert.equal(S.duzelt({yazilar:[],ortuk:[],zolaqlar:[],danisiq:[],mezmun:[],siyahi:[siyahi]},m,[{tip:"loqo",box_2d:[560,60,980,440]}],0),true);
  // Loqo siyahının sətri ilə birgə oxunsa da, yalnız öz yeri götürülür.
  const sira=[.06,.4,.6,.42], nisan=[.08,.42,.14,.03], olcu=[{metn:3},{metn:1,xett:[.08,.415,.5,.04],lovhe:false}], h={zolaqlar:[sira],ortuk:[nisan]};
  assert.deepEqual(Z.butov(h,olcu,[sira]).ortuk,[nisan]);
  assert.notDeepEqual(Z.butov(h,olcu).ortuk,[nisan]);
  assert.deepEqual(Z.butov(h,[{metn:3},{metn:1,xett:[.06,.41,.6,.05],lovhe:true}],[sira]).zolaqlar,[sira]);
});
test("siyahıya yapışan fonlu lövhə siyahıya qatılmır və kəsilir",()=>{
  const Z=require("../.github/scripts/v2/zolaq.cjs"), siyahi=[.06,.4,.38,.42], o={width:480,height:648,kesik:true,son:true};
  const q={metn:2,setir:11,sira:true,fon:false,yer:[.0667,.4457,.5267,.4289]};
  for (const lovhe of [[.06,.83,.55,.055],[.06,.83,.55,.12]]) {
    const r=Z.siyahiAyir([siyahi,lovhe],[q,{metn:1,setir:1,fon:true}],[siyahi]);
    assert.deepEqual(r.qalan,[lovhe]);
    const k=Z.qur(r.qalan,{...o,fonsuz:r.siyahi}).ic;
    assert.ok(k.h>=.82*648 && k.h<=.83*648,"kəsim lövhədən keçir: "+k?.h);
  }
  const ust=[.06,.335,.55,.055], r=Z.siyahiAyir([siyahi,ust],[{...q,yer:[.06,.34,.53,.48]},{metn:1,setir:1,fon:true}],[siyahi]);
  assert.deepEqual(r.qalan,[ust]);
  // Siyahının yanındakı (altındakı yox) lövhə onun sonuncu sətrini kəsdirmir.
  const yan=Z.siyahiAyir([[.03,.4,.38,.42],[.46,.835,.54,.12]],[{...q,yer:[.03,.38,.4,.495]},{metn:1,setir:2,fon:true}],[[.03,.4,.38,.42]]);
  assert.ok(yan.siyahi[0][1]+yan.siyahi[0][3]>.874);
  assert.equal(Z.qur(yan.qalan,{width:1280,height:720,kesik:true,son:true,fonsuz:yan.siyahi}).ic,null);
});
