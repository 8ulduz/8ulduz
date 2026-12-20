"use strict";
const test = require("node:test"), assert = require("node:assert/strict");
const fs = require("node:fs"), path = require("node:path"), os = require("node:os");
const { EventEmitter } = require("node:events");
const K = require("../.github/scripts/video-kino.cjs"), H = require("../.github/scripts/v2/hal.cjs");
const M = require("../.github/scripts/v2/montaj.cjs"), B = require("../.github/scripts/v2/boru.cjs");
const now = Date.parse("2026-12-15T05:00:00Z");
const env = { KINO_VIDEO:"1" };
function qovluq(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(),"sahne-"));
  t.after(() => fs.rmSync(dir, {recursive:true,force:true}));
  return dir;
}

test("film tapılmayanda eyni üçlük təkrarlanmır, Azərbaycan dilində uyğun nüsxə öndədir", async t => {
  const dir = qovluq(t), cehdler = [];
  const menbeler = Array.from({length:8}, (_,i) => ({
    ad:"Film " + i, il:1960+i, rejissor:["Rejissor"],
    fayllar:[{sayt:"ok", id:String(100000+i), h:i===0 ? 360 : 480, dil:i===1 ? "ru" : i===7 ? "az" : ""}]
  }));
  const kat = {menbeler,filmler:menbeler,qadagan:new Set()};
  let state = {};
  const axtar = async vaxt => K.hazirla({now:vaxt,env,dir,state,policy:()=>false,log:()=>{},deps:{
    siyahi:()=>kat, cehd:f=>cehdler.push(f.ad),
    fayl:async()=>{throw new Error("mənbə bağlıdır");}
  }});
  assert.equal(await axtar(now),null);
  assert.equal(cehdler[0],"Film 7");
  assert.equal(cehdler.length,3);
  state = JSON.parse(JSON.stringify(state));
  assert.equal(await axtar(now + 30*60000),null);
  assert.deepEqual([...cehdler].sort(),menbeler.slice(2).map(f=>f.ad));
  assert.ok(Object.values(state.kp).every(o=>o.p.length===0 && !o.bitdi));
  assert.equal(state.kv,undefined);
  assert.equal(state.kg.n,0);
});

test("səhnənin özü və ya Azərbaycan dili təsdiqlənməsə, eyni video beş dəqiqədən bir montaja qayıtmır", async t => {
  const dir = qovluq(t), state = H.bos();
  for (const kino of [false,true]) {
    const sec = {id:"s-" + kino, m:"kino", nov:"x"};
    const r = await B.emal(sec, {state,dir,env,now,canli:true,hesabat:{red:[]},log:()=>{},
      VE:{istisnaVar:()=>false,blokSebebi:()=>""},
      opts:{now, endir:async()=>({ok:true}),probe:()=>({duration:43,audio:true}),hash:()=>sec.id,
        kadrlar:()=>["kadr"],hereket:()=>false,sorgu:async()=>({kino,film:"Ulduz",red:""}),
        yaz:()=>({audio:true,dil:"ru",dil_p:0.99,soz:75})}
    });
    assert.match(r.sebeb,kino ? /Azərbaycan dilində/ : /səhnə təsdiqlənmədi/);
    assert.equal(r.qati,true);
    const baslat = () => {
      const child = new EventEmitter();
      child.send = () => child.emit("message",r);
      return child;
    };
    M.hazirla([sec],{state,dir,env,now,baslat,log:()=>{}});
    assert.equal(state.baxildi[sec.id],now+86400e3);
    assert.equal(state.kino.length,0);
  }
});

test("köhnə pəncərə bağlanır, qalan hissələr ayrı səhnələrdir, üç gün yalnız həqiqi dərclə başlayır", async t => {
  const dir = qovluq(t), axtaris = [];
  const film = { ad:"Ulduz", il:1964, rejissor:["Ağarza Quliyev"], fayllar:[{sayt:"ok",id:"123456",dil:"az",h:480}] };
  const acar = K.filmAcar(film);
  const state = {kp:{[acar]:{p:[0]}}};
  const kat = {menbeler:[film],filmler:[film],qadagan:new Set(), yumor:new Set()};
  let dil = "ru";
  const axtar = async (vaxt,kino=[]) => K.hazirla({
    now:vaxt,env:{...env,VIDEO_V2_MONTAJ:"1"},dir,state,kino,policy:()=>false,log:()=>{},deps:{
      siyahi:()=>kat,fayl:async()=>({url:"test"}),uzunluq:()=>({dur:K.BAS_ATLA+K.SON_ATLA+2*K.PENCERE_S,h:480}),
      parcaYukle:(_url,_ref,bas,s)=>{axtaris.push([bas,s]);return "";},
      olc:f=>({dur:f.endsWith(".mkv")?66:32}),
      yaz:()=>({audio:true,dil,dil_p:0.97,soz:45,hisseler:[{b:1,s:15,m:"Söhbət başlayır."},{b:17,s:31,m:"Söhbət bitir."}]}),
      sahneSec:()=>({b:0,s:32,bas:1,son:2}),sahneKes:()=>"",kadrlar:()=>[Buffer.from("kadr")],
      metnYaz:()=>({title:film.ad,text:"Səhnədə dostlar bir yerdə əyləşib öz aralarında söhbət edirlər. Qonaq onlara başına gələnləri danışır."})
    }
  });
  assert.equal(await axtar(now),null,"yad dilli hissə paylaşılmır");
  dil = "az";
  const bir = await axtar(now + 30*60000);
  assert.equal(bir.film.ad,film.ad);
  assert.equal(state.kf,undefined);
  const qebz = [{film:film.ad,t:(now+30*60000)/1000}];
  assert.equal(await axtar(now+86400e3,qebz),null);
  assert.equal(axtaris.length,2);
  const iki = await axtar(now+4*86400e3,qebz);
  assert.notEqual(iki.id,bir.id);
  assert.equal(await axtar(now+5*86400e3),null);
  assert.equal(axtaris.length,3);
  let serhed = K.BAS_ATLA + K.PENCERE_S;
  for (const [bas,s] of axtaris.sort((a,b)=>a[0]-b[0])) {
    assert.ok(bas>=serhed-1e-6);
    assert.ok(s>=K.KINO_SHORTS_S);
    serhed=bas+s;
  }
  assert.ok(serhed<=K.BAS_ATLA+2*K.PENCERE_S+1e-6);
});

test("Bakı vaxtı 09:00-dan axtarış açılır, növbəti mənbələrə 10 dəqiqədən sonra baxılır",t=>{
  const S = require("../.github/scripts/v2/sahne.cjs"), dir = qovluq(t), state = H.bos();
  state.kino = [{id:"tg-kulis_az/1",film:"Ulduz",t:now/1000-7*3600}];
  const isler = [], log = ()=>{};
  t.mock.method(require("node:child_process"), "fork", (_file,args)=>{
    const is = new EventEmitter();
    is.rejim = args[1];
    is.send = kino => assert.deepEqual(kino,state.kino);
    isler.push(is);
    return is;
  });
  const axtar = vaxt => S.namized(state,vaxt,dir,env,log);
  axtar(now-1);
  assert.equal(isler[0].rejim,"tara");
  isler.shift().emit("exit",0);
  axtar(now);
  assert.equal(isler.length,1);
  isler[0].emit("message",{davam:true});
  isler[0].emit("exit",0);
  axtar(now+9*60000);
  assert.equal(isler.length,1);
  axtar(now+10*60000);
  assert.equal(isler.length,2);
  isler[1].emit("exit",0);
  axtar(now+21*60000);
  assert.equal(isler.length,2);
  state.kino.push({id:"tg-kulis_az/2",film:"Sevil",t:now/1000});
  axtar(now+7*3600e3);
  assert.deepEqual(isler.map(is=>is.rejim),["sec","sec","tara"],"iki dərc olduqda yalnız arxiv yenilənir");
  isler[2].emit("exit",0);
});

const S = require("../.github/scripts/v2/sahne.cjs"), MD = require("../.github/scripts/v2/media.cjs");
const Q = require("../.github/scripts/v2/qayda.cjs");
const kat = {...K.siyahi(),sehneler:[{kanal:"kulis_az",post:"17629",ad:"Metronpaj",il:1982,tamasa:true}]};
const tg = ({post="17629",kanal="kulis_az",ad="Metronpaj",fwd="",dur="0:31",tarix="2026-10-10",url="https://cdn-telegram.org/file/example.mp4"}={}) =>
  '<div class="tgme_channel_info_header_title">Kulis.az</div><div class="tgme_channel_info_header_username">@'+kanal+'</div>'+
  '<div class="tgme_widget_message" data-post="kulis_az/'+post+'">'+fwd+'<video src="'+url+'"></video>'+
  '<span class="message_video_duration">'+dur+'</span><div class="tgme_widget_message_text">“'+ad+'” tamaşasından səhnə</div>'+
  '<time datetime="'+tarix+'T00:00:00Z"></time></div>';
const video = {audio:true,width:720,height:720,duration:30.5};
const cavab = html => ({ok:true,text:async()=>html,arrayBuffer:async()=>Buffer.from("original")});

test("köhnə tamaşa yalnız təsdiqli kanalın dəqiq postundan, öz səsi və uyğun adı ilə gəlir",async t=>{
  const dir = qovluq(t), state = {kg:{n:K.GEMINI_GUN,s:now/1000}}, urls=[];
  t.mock.method(MD,"probe",()=>video);
  const f = async u => {urls.push(u);return cavab(tg());};
  const sec = await S.arxiv({state,kino:[],dir,kat,now,f});
  assert.equal(sec.id,"tg-kulis_az/17629");
  assert.deepEqual(urls,["https://t.me/s/kulis_az?before=17630","https://cdn-telegram.org/file/example.mp4"]);
  assert.equal(sec.url,undefined);
  assert.ok(Date.parse(sec.publishedAt)<now-86400e3);
  assert.equal(Q.azSayilir(sec),false);
  assert.equal(Q.avtomatik(sec),false);
  const emal = (film,dil="az",x=sec)=>B.emal({...x},{state:H.bos(),dir,env,now,canli:true,hesabat:{red:[]},log:()=>{},
    VE:{istisnaVar:()=>false,blokSebebi:()=>""},
    opts:{now,hazirla:true,probe:()=>video,hash:()=>x.id,endir:async()=>({ok:true}),
      kadrlar:()=>["kadr"],hereket:()=>false,sorgu:async()=>({kino:true,film,red:""}),
      yaz:()=>({audio:true,dil,dil_p:0.99,soz:75}),
      render:({file,out})=>{fs.copyFileSync(file,out);return {ok:true};},sonYoxla:()=>""}
  });
  assert.equal((await emal("Sevil")).qati,true);
  assert.match((await emal("Metronpaj","ru")).sebeb,/Azərbaycan dilində/);
  assert.match((await emal("Axırıncı aşırım","az",{id:"test",m:"kino"})).sebeb,/qadağandır/);
  const sahib = await emal("Axırıncı aşırım","az",{id:"sahib-1",sahib:true,m:"kino",text:"Sahibin göndərdiyi parça"});
  assert.equal(sahib.ok,true,sahib.sebeb);
  const r = await emal("Metronpaj");
  assert.equal(r.ok,true,r.sebeb);
  assert.equal(Q.avtomatik(r.hazir.sec),true);
  assert.equal(Q.yazi(r.hazir.sec),"Metronpaj");
  assert.equal(fs.readFileSync(r.hazir.out,"utf8"),"original");
  const kino=[{id:sec.id,film:sec.film,t:now/1000}];
  assert.equal(await S.arxiv({state,kino,dir,kat,now:now+5*86400e3,f}),null);
  assert.equal(await S.arxiv({state,kino:[],dir,kat,now:now+6*86400e3,f}),null);
});

test("saxta kanal, ötürmə, səhv başlıq, tarix, səs və ya uzunluq səhnə sayılmır",async t=>{
  const dir=qovluq(t);
  let media=video;
  t.mock.method(MD,"probe",()=>media);
  for(const html of [{post:"17628"},{kanal:"basqasi"},{ad:"Metronpajlar"},{tarix:"2028-12-31"},
    {url:"https://example.com/clip.mp4"},{dur:"1:01"},{fwd:'<div class="tgme_widget_message_forwarded_from">Başqası</div>'}]) {
    assert.equal(await S.arxiv({state:{},kino:[],dir,kat,now,f:async()=>cavab(tg(html))}),null);
  }
  for(const opt of [{audio:false},{duration:45},{height:360}]) {
    media={...video,...opt};
    assert.equal(await S.arxiv({state:{},kino:[],dir,kat,now,f:async()=>cavab(tg())}),null);
  }
  const yasaqli={...kat,sehneler:[{...kat.sehneler[0],kanal:"siyahida_yoxdur"}]};
  let cehd=0;
  assert.equal(await S.arxiv({state:{},kino:[],dir,kat:yasaqli,now,f:async()=>{cehd++;}}),null);
  assert.equal(cehd,0);
});

test("siyahıda hazır klip olsa da köhnə səhifələr və kataloq avtomatik taranır, növbə yadda qalır",async t=>{
  const dir=qovluq(t), state={}, urls=[];
  t.mock.method(MD,"probe",()=>video);
  const kino=[{id:"tg-kulis_az/17629",film:"Metronpaj",t:now/1000-36000}];
  const f=async u=>{
    urls.push(u);
    const n = new URL(u).searchParams.get("before");
    if (n) return cavab(tg({post:String(Number(n)-1),ad:"Köhnə tamaşa "+(Number(n)-1)}));
    return cavab(tg());
  };
  const katalog = {...kat,eserler:{filmler:[{ad:"Ulduz"}],tamasalar:[{ad:"Metronpaj"}]}};
  assert.equal(await S.tara({state,kat:katalog,now,f}),6);
  assert.equal(state.evvel.kulis_az,17624);
  assert.ok(urls.includes("https://t.me/s/kulis_az?q=Ulduz"));
  assert.ok(urls.includes("https://t.me/s/kulis_az?q=Metronpaj"));
  assert.equal(urls.length,9);
  const davam = JSON.parse(JSON.stringify(state));
  assert.ok(!JSON.stringify(davam).includes("https://"));
  assert.equal(await S.tara({state:davam,kat:{...kat,sehneler:[]},now,f}),5);
  assert.equal(davam.evvel.kulis_az,17619);
  const x=await S.arxiv({state:davam,kino,dir,kat,now,f});
  assert.ok(x.film.startsWith("Köhnə tamaşa"));
  assert.notEqual(x.id,kino[0].id);
  const y=await S.arxiv({state:davam,kino,dir,kat,now,f});
  assert.notEqual(x.id,y.id);
  assert.equal(await S.tara({state:davam,kat,now,f:async()=>cavab("")}),0);
  assert.equal(davam.evvel.kulis_az,17619);
});

test("səhnə adı repertuardan kənarda da tapılır, müsahibə və qeyri-müəyyən başlıq keçmir",()=>{
  assert.deepEqual(S.eser("“Metronpaj” – 1982-ci ildə ekranlaşdırılan komediya tamaşası"),{ad:"Metronpaj",tamasa:true});
  assert.deepEqual(S.eser("Azərbaycan televiziya tamaşalarının unudulmaz nümunələrindən biri olan “Qonşu qonşu olsa...” incə yumoru ilə yadda qalıb."),{ad:"Qonşu qonşu olsa...",tamasa:true});
  assert.deepEqual(S.eser("«Yeni başlıq» bədii filmindən səhnə"),{ad:"Yeni başlıq",tamasa:false});
  assert.equal(S.eser("«Biri» və «Digəri» əsərlərinin tamaşaları"),null);
  assert.equal(S.eser("«Ulduz» filminin rejissoru ilə müsahibə"),null);
});

test("hər Bakı günündə əvvəl tamaşa, sonra film seçilir, kino qəbzi yoxdursa yer boş qalır",async t=>{
  const dir=qovluq(t), state={};
  const film={kanal:"kulis_az",post:"100",ad:"Ulduz"};
  const k={...kat,sehneler:[film,...kat.sehneler]};
  const f=async u=>cavab(u.endsWith("before=101") ? tg(film).replace("tamaşasından","filmindən") : tg());
  t.mock.method(MD,"probe",()=>video);
  const x=await S.arxiv({state,kino:[],dir,kat:k,now,f});
  assert.equal(x.film,"Metronpaj");
  assert.equal(S.tamasaLazim({state,kino:[],kat:k,now}),true);
  const kino=[{id:x.id,film:x.film,t:now/1000}];
  assert.equal(S.tamasaLazim({state,kino,kat:k,now}),false);
  const y=await S.arxiv({state,kino,dir,kat:k,now:now+6*3600e3,f});
  assert.equal(y.film,"Ulduz");
  assert.equal(S.tamasaLazim({state,kino,kat:k,now:now+86400e3}),true);
});

test("uzun tamaşa yalnız Azərbaycan dilində bitmiş cümlənin sonunda kəsilir",async t=>{
  const dir=qovluq(t);
  t.mock.method(MD,"probe",file=>({...video,duration:file.endsWith(".qisa.mp4")?43.5:158}));
  let dil="ru", cumle="Fikir yarımçıq qaldı";
  t.mock.method(require("../.github/scripts/v2/altyazi.cjs"),"yaz",()=>({audio:true,dil,dil_p:0.97,soz:40,hisseler:[{b:0,s:43,m:cumle}]}));
  t.mock.method(K,"sahneKes",(src,b,s,dest)=>{assert.equal(b,0);assert.equal(s,43.5);fs.copyFileSync(src,dest);return "";});
  const sec=()=>S.arxiv({state:{},kino:[],dir,kat,now,f:async()=>cavab(tg({dur:"2:38"}))});
  assert.equal(await sec(),null);
  dil="az";
  assert.equal(await sec(),null);
  cumle+=".";
  assert.equal((await sec()).film,"Metronpaj");
});

test("repertuar olmadıqda kino kataloqu qalır, sırf adda film iddiası qurulmur",async t=>{
  const file=path.join(qovluq(t),"eserler.json");
  assert.equal(S.repertuar(kat,file).filmler,kat.filmler);
  fs.writeFileSync(file,JSON.stringify({tamasalar:[{ad:"Sən həmişə mənimləsən"}],filmler:[{ad:"Ulduz"}]}));
  const state={}, urls=[];
  await S.tara({state,kat:{...kat,eserler:S.repertuar(kat,file)},now,f:async u=>{
    urls.push(decodeURIComponent(u));
    return cavab(tg({ad:"Axırıncı aşırım"}));
  }});
  assert.ok(urls.some(u=>u.endsWith("?q=Sən həmişə mənimləsən")));
  assert.deepEqual(state.tapilan,{});
  assert.deepEqual(S.eser('“Metronpaj” – 1982-ci ildə ekranlaşdırılan komediya tamaşası. “Metronpaj” AzTV-nin “Qızıl Fond”unda qorunub saxlanılır.'),{ad:"Metronpaj",tamasa:true});
  assert.deepEqual(S.eser('“Evləri köndələn yar” tele-tamaşasından fraqment'),{ad:"Evləri köndələn yar",tamasa:true});
});

test("2000-dən çox namizəd arasından gün dəyişdikcə başqa əsərlər seçilir",async t=>{
  const dir=qovluq(t), tapilan={};
  t.mock.method(MD,"probe",()=>video);
  for(let i=1;i<=2100;i++) {
    const post=String(i);
    tapilan["tg-kulis_az/"+post]={kanal:"kulis_az",post,ad:"Səhnə "+post,tamasa:true};
  }
  const f=async u=>{
    const post=String(Number(new URL(u).searchParams.get("before"))-1);
    return cavab(tg({post,ad:"Səhnə "+post}));
  };
  const sec=vaxt=>S.arxiv({state:{tapilan},kino:[],dir,kat:{...kat,sehneler:[]},now:vaxt,f});
  const bir=await sec(now);
  assert.equal((await sec(now)).id,bir.id);
  assert.notEqual((await sec(now+86400e3)).id,bir.id);
});

test("montaj rəddindən sonra növbəti axtarış 3, 6, 12, 24, 30 dəqiqə gözləyir, qəbz fasiləni sıfırlayır",()=>{
  const state=H.bos();
  let t=now;
  for (const deq of [3,6,12,24,30,30]) {
    state.kinoSonra=t+30*60e3;
    S.yeniden(state,t);
    assert.equal(state.kinoSonra,t+deq*60e3);
    t=state.kinoSonra;
  }
  state.kino=[{id:"tg-kulis_az/1",film:"Ulduz",t:(t-7*3600e3)/1000}];
  state.kinoSonra=t+30*60e3;
  S.yeniden(state,t);
  assert.equal(state.kinoSonra,t+3*60e3);
  state.kino.push({id:"tg-kulis_az/2",film:"Sevil",t:t/1000});
  state.kinoSonra=t+30*60e3;
  S.yeniden(state,t);
  assert.equal(state.kinoSonra,t+30*60e3);
});

test("şəbəkə xətası səhnəni bir sutka bağlamır, montaja götürülən eyni video təkrar edilmir",async t=>{
  const state={},dir=qovluq(t),kino=[];
  let say=0;
  t.mock.method(MD,"probe",()=>video);
  const f=async()=>++say===2?{ok:false,status:503}:cavab(tg());
  const sec=vaxt=>S.arxiv({state,kino,dir,kat,now:vaxt,f});
  assert.equal(await sec(now),null);
  assert.equal(await sec(now+14*60e3),null);
  assert.equal(say,2);
  assert.equal((await sec(now+15*60e3)).id,"tg-kulis_az/17629");
  assert.equal(await sec(now+90*60e3),null);
  assert.equal(say,4);
});

test("kataloq klipi montajda və ya son fayl yoxlamasında rədd ediləndə növbəti axtarış tezləşir",async t=>{
  const dir=qovluq(t), state=H.bos(), log=()=>{};
  const x={id:"tg-kulis_az/17593",film:"Qonşu qonşu olsa...",kino:true,dil:"az",m:"kino",nov:"tg",_kataloq:"iz"};
  state.kinoSonra=now+30*60e3;
  const baslat=()=>{
    const child=new EventEmitter();
    child.send=()=>child.emit("message",{sebeb:"son kadrlar açıla bilmədi"});
    return child;
  };
  M.hazirla([x],{state,dir,env,now,log,baslat});
  assert.equal(state.kinoSonra,now+3*60e3);
  const vaxt=state.kinoSonra;
  state.kinoSonra=vaxt+30*60e3;
  state.arxivSonra=vaxt+60*60e3;
  t.mock.method(M,"hazirla",()=>({sec:{...x,id:"tg-kulis_az/17629",film:"Metronpaj"},out:path.join(dir,"olmayan.mp4")}));
  const h=await B.boru({state,dir,now:vaxt,log,
    env:{...env,VIDEO_V2_CANLI:"1",VIDEO_V2_MONTAJ:"1",VIDEO_SAHIB_BASLA:"2026-12-14T00:00:00Z"},
    topla:async()=>({namized:[],rss:[]}),siyaset:()=>"",fetch:async()=>{throw Error("şəbəkə bağlıdır");},
    eman:{blokSebebi:()=>"",istisnaVar:()=>false},tekrar:{silinibOxu:()=>[],silinibTekrar:()=>""}
  });
  assert.equal(h.secildi,"tg-kulis_az/17629");
  assert.deepEqual(h.post,[]);
  assert.equal(state.kinoSonra,vaxt+3*60e3,"başqa əsər əvvəlkinin fasiləsini daşımır");
  assert.equal(state.kino.length,0);
});

test("23:00-dan sonra dolu onluq arxiv axtarışını saxlamır, paylaşım isə öz yerini gözləyir",t=>{
  const S = require("../.github/scripts/v2/sahne.cjs"), dir=qovluq(t), state=H.bos();
  const vaxt=now+14.25*3600e3;
  const nets=["facebook","instagram","youtube","tiktok"];
  state.posted=Array.from({length:4},(_,i)=>({id:"d"+i,nets,t:vaxt/1000-6000+i,pay:"diger"}));
  state.kino=[{id:"k1",film:"Ulduz",t:vaxt/1000-7*3600}];
  const job=new EventEmitter();
  job.send=()=>{};
  let say=0;
  t.mock.method(require("node:child_process"),"fork",(_f,args)=>{
    say++; assert.equal(args[1],"sec"); return job;
  });
  const axtar=()=>S.namized(state,vaxt,dir,env,()=>{});
  assert.equal(axtar(),null);
  assert.equal(say,1);
  const x={id:"k2",film:"Metronpaj",_kataloq:"iz"};
  fs.mkdirSync(path.join(dir,"sahne"),{recursive:true});
  fs.writeFileSync(path.join(dir,"sahne",require("../.github/scripts/video-menbe.cjs").FAYL),"clip");
  job.emit("message",x);job.emit("exit",0);
  t.after(()=>S.goturuldu(x));
  assert.equal(axtar(),null);
  for(let i=0;i<6;i++) state.posted.push({id:"az"+i,nets,t:vaxt/1000-5500+i,pay:"az"});
  assert.deepEqual(axtar(),x);
  assert.equal(say,1);
  assert.equal(state.kino.length,1);
});

test("Fasiləsi bitən tamaşa yeni filmlərdən qabaqdır, qalan mənbə varsa yarım saat gözlənilmir",async t=>{
  const dir=qovluq(t), state={arxiv:{"tg-kulis_az/17629":now-86400e3}};
  const k={...kat,sehneler:[...kat.sehneler,...Array.from({length:6},(_,i)=>({kanal:"kulis_az",post:String(i+1),ad:"Film "+i}))]};
  const iz=[],urls=[];
  await S.arxiv({state,kino:[],dir,kat:k,now,hesabat:x=>iz.push(x),f:async url=>{urls.push(url);return cavab("");}});
  assert.match(urls[0],/before=17630$/);
  assert.equal(urls.length,3);
  assert.deepEqual(iz,[{uygun:7,tamasa:1},{yoxlama:"post"},{yoxlama:"post"},{yoxlama:"post"},{davam:true,arxivQal:true}]);
});

test("Uzun arxivdə sakit girişdən sonra dialoq iki təbii fasilənin arasından götürülür",async t=>{
  const dir=qovluq(t);
  t.mock.method(MD,"probe",file=>({...video,duration:file.endsWith(".qisa.mp4")?35.8:158}));
  t.mock.method(require("../.github/scripts/v2/altyazi.cjs"),"yaz",(_file,{env})=>{
    assert.equal(env.YAZI_SANIYE,"120");
    return {audio:true,dil:"az",dil_p:.94,soz:0,nitq_s:37,yalniz_dil:true,olculen_s:120,nitq_vaxtlari:[[0,2],[65,80],[80,95],[95,100]]};
  });
  t.mock.method(K,"sahneKes",(src,b,s,dest)=>{assert.equal(b,64.6);assert.equal(s,100.4);fs.copyFileSync(src,dest);return "";});
  const x=await S.arxiv({state:{},kino:[],dir,kat,now,f:async()=>cavab(tg({dur:"2:38"}))});
  assert.equal(x.tamasa,true);
  assert.equal(x.dil,undefined);
});

test("Yalnız eyni faylın köhnə qeyri-müəyyən dil rəyi bir dəfə yenidən yoxlanır", async t=>{
  const dir=qovluq(t), V=require("../.github/scripts/video-yazi.cjs"), D=require("../.github/scripts/v2/kino-dil.cjs");
  const kes=path.join(dir,"rey.json"), file=path.join(dir,"ilk.mp4"), id="tg-kulis_az/17629";
  fs.writeFileSync(file,"original");
  const e={YAZI_KES_FAYL:kes,YAZI_YALNIZ_DIL:"1",YAZI_MODEL:"small",YAZI_SANIYE:"60"};
  const ilk={audio:true,soz:0,yalniz_dil:true,nitq_s:27,dil:"az",dil_p:.183};
  const iki=V.yaziAcar(file,{...e,YAZI_MODEL:V.IKINCI_REY.model});
  V.kesYaz(kes,V.yaziAcar(file,e),ilk);
  t.after(()=>V._sifirla());
  assert.equal(D.kohneRey(file,e),false);
  for(const dil of ["ru","az","tr"]){
    V.kesYaz(kes,iki,{...ilk,dil,dil_p:.928});
    assert.equal(D.kohneRey(file,e),dil==="tr");
  }
  const oxu=D.kohneRey;
  t.mock.method(D,"kohneRey",p=>oxu(p,e));
  t.mock.method(MD,"probe",()=>video);
  const state={arxiv:{[id]:now-600000}};
  const sec=dinle=>S.arxiv({state,kino:[],dir,kat,now,f:async()=>cavab(tg()),dinle});
  assert.equal(await sec({}),null);
  assert.equal((await sec({[id]:now+600000}))._sesRey,true);
  assert.equal(await sec({[id]:now+600000}),null);
  fs.writeFileSync(file,"deyisib");
  assert.equal(D.kohneRey(file,e),false);
});

test("Səs yoxlaması təhlükəsizlik rəddini, dərci və daha yeni qərarı açmır",t=>{
  const dir=qovluq(t), state=H.bos(), id="tg-kulis_az/17629", red="tg-kulis_az/5", gedib="tg-kulis_az/8";
  state.baxildi={[id]:now+600000,[red]:now+600000,[gedib]:now+600000};
  state.emn[red]={red:"blok"};
  state.cehd={[id]:1,[red]:1,[gedib]:1};
  state.posted=[{id:gedib}];
  state.kinoSonra=now+600000;
  state.montaj={arxiv:{uygun:0}};
  const is=new EventEmitter();
  is.send=x=>assert.deepEqual(x.dinle,{[id]:now+600000});
  t.mock.method(require("node:child_process"),"fork",()=>is);
  S.namized(state,now,dir,{...env,YAZI_KES_FAYL:"rey.json"},()=>{});
  const x={id,film:"Metronpaj",_kataloq:"iz",_sesRey:true,_tgSahne:true};
  t.after(()=>S.goturuldu(x));
  state.baxildi[id]++;
  is.emit("message",x);
  is.emit("exit",0);
  assert.equal(state.baxildi[id],now+600001);
  assert.equal(state.baxildi[red],now+600000);
  assert.equal(state.baxildi[gedib],now+600000);
});

test("İkinci ölçü keşdə qalmayıbsa yalnız qeyri-müəyyən orijinal nitq təkrar yoxlanır",async t=>{
  const dir=qovluq(t), D=require("../.github/scripts/v2/kino-dil.cjs"), V=require("../.github/scripts/video-yazi.cjs");
  const id="tg-kulis_az/17629", file=path.join(dir,"original.mp4");
  fs.writeFileSync(file,"original");
  const env={YAZI_KES_FAYL:path.join(dir,"rey.json"),GEMINI_API_KEY:"test",YAZI_MODEL:"small"};
  let dil="tr",dil_p=.99;
  t.mock.method(V,"yaz",(_file,{env:e})=>{
    assert.equal(e.YAZI_IKINCI,"0");
    assert.equal(e.YAZI_YALNIZ_DIL,"1");
    return {audio:true,soz:0,nitq_s:38.8,yalniz_dil:true,dil,dil_p};
  });
  assert.equal(D.yenidenOlc(file,env),false);
  dil_p=.615;
  assert.equal(D.yenidenOlc(file,env),true);
  dil="ru";
  assert.equal(D.yenidenOlc(file,env),false);
  dil="tr";
  const olc=D.yenidenOlc;
  t.mock.method(D,"yenidenOlc",p=>olc(p,env));
  t.mock.method(MD,"probe",()=>video);
  const state={arxiv:{[id]:now-600000},sesRey:{[id]:true}};
  const sec=()=>S.arxiv({state,kino:[],dir,kat,now,f:async()=>cavab(tg()),dinle:{[id]:now+60000}});
  const x=await sec();
  assert.equal(x._sesRey,true);
  assert.equal(x.dil,undefined);
  assert.equal(await sec(),null);
});
