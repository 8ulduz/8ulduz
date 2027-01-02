"use strict";
const test = require("node:test"), assert = require("node:assert/strict");
const fs = require("node:fs"), os = require("node:os"), path = require("node:path");
const {EventEmitter} = require("node:events");
const script = n => require("../.github/scripts/"+n+".cjs");
const S=script("v2/sahne"), K=script("video-kino"), D=script("v2/kino-dil"), A=script("v2/altyazi");
const H=script("v2/hal"), M=script("v2/montaj"), MD=script("v2/media");
const now=Date.parse("2026-12-31T13:37:00Z"), min=60000, env={KINO_VIDEO:"1",VIDEO_V2_MONTAJ:"1"};
const kat=K.siyahi();
kat.eserler=S.repertuar(kat);
function qovluq(t) {
  const d=fs.mkdtempSync(path.join(os.tmpdir(),"kino-arxiv-"));
  t.after(()=>fs.rmSync(d,{recursive:true,force:true}));
  return d;
}
function isci(t) {
  const isler=[];
  t.mock.method(require("node:child_process"),"fork",(_file,args,opts)=>{
    const c=new EventEmitter();
    c.send=mesaj=>{c.mesaj=mesaj;};
    isler.push({c,args,opts});
    return c;
  });
  t.after(()=>{for (const {c} of isler) { c.emit("exit",1); c.removeAllListeners(); }});
  return isler;
}
const kohnedir = ()=>({...H.bos(),kinoSonra:now+18*min,arxivSonra:now+9*min,
  sesSirasi:2,montaj:{arxiv:{addim:"tarama",t:now-min,yeni:0}}});
test("Köhnə boş taramadan sonra yeni kataloq bir dəfə dərhal yoxlanır, yenidən yükləmədə təkrarlanmır",t=>{
  const d=qovluq(t), isler=isci(t), file=path.join(d,"hal.json");
  const sec=(state,saat)=>S.namized(state,saat,d,{...env,YAZI_KES_FAYL:"kes.json"},()=>{});
  const state=kohnedir();
  sec(state,now);
  assert.equal(isler.length,1);
  const {args,c}=isler[0];
  assert.deepEqual(args.slice(1),["sec","","","kataloq"]);
  sec(state,now+100);
  assert.equal(isler.length,1);
  c.emit("message",{uygun:0,tamasa:0});
  c.emit("exit",0);
  assert.equal(state.kinoSonra,now+18*min);
  assert.match(state.kinoKataloq,/^[a-f0-9]{16}$/);
  H.yaz(file,state);
  const tekrar=H.oxu(file);
  sec(tekrar,now+min);
  assert.equal(isler.length,1);
  tekrar.kinoKataloq="köhnə";
  sec(tekrar,now+2*min);
  assert.equal(isler[1].args[4],"kataloq");
  isler[1].c.emit("message",{uygun:0,tamasa:0});
  isler[1].c.emit("exit",0);
  assert.equal(tekrar.kinoKataloq,state.kinoKataloq);
  sec(tekrar,now+18*min);
  assert.equal(isler.length,3);
  assert.equal(isler[2].args[4],"");
});
test("Kataloq yenilənməsi hazır montajı, gündəlik həddi, altı saatlıq aranı və texniki fasiləni pozmur",t=>{
  const d=qovluq(t), isler=isci(t);
  const sec=state=>S.namized(state,now,d,env,()=>{});
  const k={id:"əvvəl",t:now/1000-7*3600,film:"Ulduz"};
  sec({...kohnedir(),kino:[k,{...k,id:"ikinci",film:"Aydın"}]});
  sec({...kohnedir(),kino:[{...k,t:now/1000-60}]});
  sec({...kohnedir(),kinoBaslatSonra:now+min});
  t.mock.method(M,"kinoHazir",()=>true);
  sec(kohnedir());
  assert.equal(isler.length,0);
});

const adlar={kulis_az:"Kulis.az",telegrafmedia:"Teleqraf",gencexeberaz:"Gəncəxəbər",bakupost:"Bakupost"};
const html=(kanal,id,metn,dur="0:29")=>
  '<div class="tgme_channel_info_header_title">'+adlar[kanal]+'</div>'+
  '<div class="tgme_channel_info_header_username">@'+kanal+'</div>'+
  '<div class="tgme_widget_message" data-post="'+kanal+'/'+id+'"><video src="https://cdn-telegram.org/file/'+id+'.mp4"></video>'+
  '<span class="message_video_duration">'+dur+'</span><div class="tgme_widget_message_text">'+metn+'</div>'+
  '<time datetime="2026-11-01T08:00:00Z"></time></div>';
const cavab=text=>({ok:true,text:async()=>text,arrayBuffer:async()=>Buffer.from("sınaq")});
test("Əsas kanal açılmayanda digər təsdiqli arxivlər paralel işləyir, axtarış yalnız öz səhifəsindən davam edir",async()=>{
  const state={tamasaAxtar:true}, urls=[];
  for(let i=0;i<2;i++) {
    urls.length=0;
    const say=await S.tara({state,kat,now,f:async url=>{
      const u=new URL(url), ad=u.pathname.split("/").at(-1);
      urls.push(u);
      if(ad==="kulis_az") throw Error("səhifə açılmadı");
      if(ad==="telegrafmedia") return cavab(html(ad,18521,"“Uşaqlığın son gecəsi” filmindən fraqment"));
      if(ad==="gencexeberaz") return cavab(html(ad,10579,"“Qızıl uçurum” filmindən fraqment","1:30"));
      return cavab(html("kulis_az",400,"“Ulduz” filmindən fraqment"));
    }});
    assert.equal(say,i ? 0 : 2);
    assert.ok(urls.length<=9);
    assert.equal(new Set(urls.slice(0,3).map(u=>u.pathname)).size,3);
    if(i===0) assert.ok(urls.slice(1,3).every(u=>u.searchParams.get("q")==="filmindən"));
    else assert.ok(urls.some(u=>u.pathname==="/s/bakupost"));
  }
  assert.deepEqual(Object.keys(state.tapilan).sort(),["tg-gencexeberaz/10579","tg-telegrafmedia/18521"]);
  assert.equal(state.axtaris.telegrafmedia.sorgu["filmindən"],18521);
  assert.equal(state.axtaris.gencexeberaz.sorgu["filmindən"],10579);
  assert.doesNotMatch(JSON.stringify(state),/https:|cdn-telegram/);
});
test("Konsert, mahnı, xarici tədbir, süni səhnə və serial xəbəri arxivə düşmür, köhnə keşdən yüklənmir",async t=>{
  const metnler=[
    'Çinin Xaynan şəhərində tamaşa. Tamaşanın adı "Tualinqo əfsanəsi".',
    '“Uşaqlığın son gecəsi” filminin unudulmaz nəğməsi',
    '“Bəxt üzüyü” filmindən mahnı',
    '“Səni axtarıram” teletamaşasının musiqisi konsertdə ifa olunub',
    '“Nu, poqodi!” cizgi filminin musiqisi',
    'Süni intellektlə “Bəyin oğurlanması” filmindən səhnə',
    '“Alma almaya bənzər” filmindən hissə yenidən canlandırılıb',
    'Serialın aktyorları “Aşk Tesadüfleri Sever 3” filmində rol alacaqlar'
  ];
  for (const m of metnler) assert.equal(S.eser(m,kat.eserler),null,m);
  const id="tg-kulis_az/10473",dir=qovluq(t),state={tapilan:{[id]:{kanal:"kulis_az",post:"10473",ad:"Tualinqo əfsanəsi",tamasa:true}}};
  let say=0;
  for(const vaxt of [now,now+15*min]) {
    const x=await S.arxiv({state,kino:[],kat:{...kat,sehneler:[]},dir,now:vaxt,f:async u=>{
      say++;
      assert.equal(u,"https://t.me/s/kulis_az?before=10474");
      return cavab(html("kulis_az",10473,metnler[0]));
    }});
    assert.equal(x,null);
  }
  assert.equal(say,1);
});
test("Köhnə üsulla kəsilməyən tamaşa bir dəfə yenidən ölçülür, qadağa və fasilə qalır",async t=>{
  const dir=qovluq(t), isler=isci(t), id="tg-kulis_az/6937", diger="tg-kulis_az/9025";
  const hal=kohnedir();
  hal.emn={[diger]:now+min};
  S.namized(hal,now,dir,{...env,YAZI_KES_FAYL:"kes.json"},()=>{});
  const kesim=isler[0].c.mesaj.kesim;
  assert.ok(kesim.includes(id));
  assert.ok(!kesim.includes(diger));
  isler[0].c.emit("exit",0);
  const sehneler=kat.sehneler.filter(s=>s.post==="6937" && s.kanal==="kulis_az");
  const state={arxiv:{[id]:now-min},arxivFasile:{[id]:now+min}}, iz=[];
  t.mock.method(MD,"probe",()=>({width:720,height:576,audio:false,duration:250}));
  let say=0;
  const sec=(s,opts={})=>S.arxiv({state:s,kat:{...kat,sehneler},dir,kino:[],now,kesim,
    hesabat:x=>{if(x.yoxlama) iz.push(x.yoxlama);},f:async url=>{
      if (new URL(url).hostname==="t.me") say++;
      return cavab(html("kulis_az",6937,"“Sən həmişə mənimləsən” teletamaşasından fraqment","4:10"));
    },...opts});
  await sec(state);
  delete state.arxivFasile[id];
  await sec(state,{kesim:[]});
  await sec({arxiv:{[id]:-1}});
  await sec(structuredClone(state),{kino:[{id:"başqa",film:sehneler[0].ad,t:now/1000}]});
  assert.equal(say,0);
  assert.equal(await sec(state),null);
  assert.equal(await sec(structuredClone(state)),null);
  assert.equal(say,1);
  assert.deepEqual(iz,["kesim","post","fayl","media","sesYox"]);
});
test("Uzun tamaşada iki dəqiqəlik səssiz girişdən sonra ilk bütöv dialoq tapılır, eyni post təkrar getmir",async t=>{
  const dir=qovluq(t), state={}, olculer=[], id="tg-kulis_az/6937";
  const sehneler=kat.sehneler.filter(s=>s.post==="6937" && s.kanal==="kulis_az");
  t.mock.method(MD,"probe",file=>({width:720,height:576,audio:true,duration:file.endsWith(".qisa.mp4")?38.8:250}));
  t.mock.method(A,"yaz",(_file,{env})=>{
    olculer.push(env.YAZI_SANIYE);
    assert.equal(env.YAZI_YALNIZ_DIL,"1");
    assert.equal(env.YAZI_PENCERE,"1");
    const cavab={audio:true,soz:0,yalniz_dil:true,nitq_s:0};
    return env.YAZI_SANIYE==="120" ? cavab : {...cavab,dil:"az",dil_p:.95,nitq_s:38,
      olculen_s:250,nitq_vaxtlari:[[126,140],[140,152],[152,164]]};
  });
  t.mock.method(K,"sahneKes",(src,b,s,dest)=>{
    assert.equal(b,125.6);
    assert.equal(s,164.4);
    fs.copyFileSync(src,dest);
    return "";
  });
  const sec=kino=>S.arxiv({state,kat:{...kat,sehneler},dir,kino,now,f:async()=>
    cavab(html("kulis_az",6937,"“Sən həmişə mənimləsən” teletamaşasından fraqment","4:10"))});
  const x=await sec([]);
  assert.equal(x.id,id);
  assert.equal(x.tamasa,true);
  assert.equal(x.dil,undefined);
  assert.equal(await sec([{id,film:x.film,t:now/1000}]),null);
  assert.deepEqual(olculer,["120","250"]);
});
test("Kəsimdə dolu dialoq üstün olur, səs yoxlaması aydın yad dili ikinci ölçü ilə açmır",()=>{
  const kes=K.fasileSec({olculen_s:160,nitq_vaxtlari:[[0,5],[47,51],[100,114],[114,130]]},160);
  assert.deepEqual([kes.b,kes.s],[99.6,130.4]);
  for (const dil of ["tr","ru"]) {
    let say=0;
    const x=D.namized("video",{duration:250,env:{YAZI_SANIYE:"120"},yaz:()=>{
      say++;
      return {audio:true,soz:0,yalniz_dil:true,nitq_s:30,dil,dil_p:.99};
    }});
    assert.equal(x,null);
    assert.equal(say,1);
  }
});
test("Kino üçün az/tr cəmi ikinci rəyi söndürmür, ikinci rəy də yalnız aydın az dilini təsdiqləyir",()=>{
  for(const dil of ["az","tr"]) {
    const isler=[];
    const r=D.yoxla("video",{env:{YAZI_YERLI_CEM:"1",KINO_DINLE_QOVLUQ:os.tmpdir()},yaz:(_file,{env})=>{
      isler.push(env);
      const y={audio:true,soz:0,yalniz_dil:true,nitq_s:27};
      return isler.length===1 ? {...y,dil:"az",dil_p:.54,az_p:.54,tr_p:.38} : {...y,dil,dil_p:.9};
    }});
    assert.equal(isler.length,2);
    assert.ok(isler.every(e=>e.YAZI_YALNIZ_DIL==="1" && e.YAZI_YERLI_CEM==="0"));
    assert.equal(isler[1].YAZI_PENCERE,"1");
    assert.equal(r.ok,dil==="az");
  }
});

test("Faylı görünməyən kataloq tamaşasını bot götürür, başqa ad və əvvəlki dərc keçmir",async t=>{
  const dir=qovluq(t),sehneler=kat.sehneler.filter(s=>s.post==="17144");
  let say=0;
  t.mock.method(MD,"probe",()=>({width:720,height:576,audio:true,duration:59}));
  const sec=(ad,kino=[],bot=true)=>S.arxiv({state:{},kat:{...kat,sehneler},dir,kino,now,
    f:async()=>cavab(html("kulis_az",17144,"“"+ad+"” televiziya tamaşası","0:59").replace(/<video .*?<\/video>/,"")),
    tgAl:bot ? async(p,dest)=>{
      say++;
      assert.equal(p.link,"https://t.me/kulis_az/17144");
      fs.writeFileSync(dest,"sınaq");
      return {ok:true};
    } : undefined});
  const ad="Bala başa bəla";
  assert.equal(await sec("Kişilər"),null);
  assert.equal(await sec(ad,[],false),null);
  assert.equal(await sec(ad,[{id:"tg-kulis_az/17144",film:ad,t:now/1000-1}]),null);
  const x=await sec(ad);
  assert.equal(x?.tamasa,true);
  assert.equal(x?.film,ad);
  assert.equal(say,1);
});
test("Tamaşa işçisində bot açarları yoxdur, yalnız kataloqun icazəli postu soruşulur",async t=>{
  const dir=qovluq(t), jobs=isci(t),tg=script("v2/tg-api"),state=kohnedir(),al=[];
  t.mock.method(tg,"arxiv",async x=>{al.push(x.link);return {ok:false};});
  S.namized(state,now,dir,{...env,YAZI_KES_FAYL:"sinaq",TELEGRAM_API_ID:"123",TELEGRAM_API_HASH:"a".repeat(32),
    TELEGRAM_BOT_TOKEN:"sınaq"},()=>{});
  const {c,opts}=jobs[0];
  assert.equal(c.mesaj.bot,true);
  assert.equal(Object.keys(opts.env).some(k=>k.startsWith("TELEGRAM_")),false);
  for(const key of ["tg-kulis_az/99999","tg-other/17144","tg-kulis_az/17144","tg-kulis_az/17144"]){
    c.emit("message",{tgPost:key,at:now-86400000,link:"https://example.org"});
    await new Promise(r=>setImmediate(r));
  }
  assert.deepEqual(al,["https://t.me/kulis_az/17144"]);
});

test("İri tamaşa yükləməsində qalan saniyələr növbəti əsərin cəhdini yandırmır",async t=>{
  const dir=qovluq(t),sehneler=kat.sehneler.filter(s=>["17144","17604"].includes(s.post));
  let saat=now;
  t.mock.method(Date,"now",()=>saat);
  const iz=[],net=[],hesab=[];
  await S.arxiv({state:{},kat:{...kat,sehneler},dir,kino:[],now,ilkinCehd:key=>iz.push(key),
    f:async u=>{
      const n=Number(new URL(u).searchParams.get("before"))-1;
      const s=sehneler.find(k=>k.post===String(n));
      return cavab(html("kulis_az",n,"“"+s.ad+"” televiziya tamaşası","0:59").replace(/<video .*?<\/video>/,""));
    },
    tgAl:async(p,dest,ms)=>{
      assert.equal(ms,110000);
      saat+=95000;
      return {ok:false,kod:"vaxt"};
    },netice:k=>net.push(k),hesabat:x=>hesab.push(x)});
  assert.equal(iz.length,1);
  assert.deepEqual(net,["vaxt"]);
  assert.ok(hesab.some(x=>x.arxivQal));
});
test("Arxiv sorğusu işçinin verdiyi son vaxtı keçmir və yalnız təhlükəsiz xətanı qaytarır",async t=>{
  const dir=qovluq(t),jobs=isci(t),tg=script("v2/tg-api"),log=[],qal=[];
  t.mock.method(Date,"now",()=>now);
  t.mock.method(tg,"arxiv",async(x,d)=>{
    qal.push(d.qalan());
    return {ok:false,sebeb:qal.length===1?"Telegram: vaxt bitdi":"gizli ünvan"};
  });
  S.namized(kohnedir(),now,dir,{...env,YAZI_KES_FAYL:"sinaq",TELEGRAM_API_ID:"123",
    TELEGRAM_API_HASH:"a".repeat(32),TELEGRAM_BOT_TOKEN:"sınaq"},s=>log.push(s));
  const {c}=jobs[0];
  c.connected=true;
  for(const [n,ms,kod] of [[17144,59000,"vaxt"],[17604,600000,"sebeke"]]){
    c.emit("message",{tgPost:"tg-kulis_az/"+n,at:now-86400000,son:now+ms});
    await new Promise(r=>setImmediate(r));
    assert.equal(c.mesaj.kod,kod);
  }
  assert.deepEqual(qal,[57000,95000]);
  assert.doesNotMatch(log.join(" " ),/gizli/);
});
