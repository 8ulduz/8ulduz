"use strict";
// Avtomatik xəbər videosu: bir hesabın fasiləsi digərlərini saxlamır, gecə
// önbaxışları xəbərin kvotasını bitirmir, qısa kəsişən nişan xəbəri itirmir.
const test = require("node:test"), assert = require("node:assert/strict");
const fs = require("node:fs"), os = require("node:os"), path = require("node:path");
const N = require("../.github/scripts/paylasim-nezaret.cjs");
const VB = require("../.github/scripts/video-blok.cjs");
const GS = require("../.github/scripts/gemini-say.cjs");
const R = require("../.github/scripts/v2/ritm.cjs");
const H = require("../.github/scripts/v2/hal.cjs");
const Y = require("../.github/scripts/v2/yoxla.cjs");
const now = Date.parse("2026-12-22T12:45:00Z"), san = now/1000, DEQ = 60000;
const LITE = "gemini-3.5-flash-lite";
const qovluq = t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(),"8u-avto-"));
  t.after(()=>{ GS._sifirla(); fs.rmSync(dir,{recursive:true,force:true}); });
  return dir;
};
const fasile = (sebeke,bitir=san+3600) => ({tip:"fasile",sebeke,bitir,sebeb:sebeke});

test("saatlıq hədd yalnız öz hesabını dayandırır, hesabsız fasilə və tam blok hamısını", () => {
  const p = net => ({qayda:"tezlik",acar:"tezlik:"+net,net,postlar:[],sebeb:"6 video",blok:fasile(net)});
  const d = N.bloklaraYaz(VB.bos(),[p("youtube"),p("instagram")],now);
  assert.deepEqual(d.bloklar.map(b=>b.sebeke),["youtube","instagram"]);
  N.bloklaraYaz(d,[{...p("youtube"),acar:"tezlik:youtube:2",blok:fasile("youtube",san+5000)}],now);
  assert.deepEqual(d.bloklar.map(b=>b.bitir),[san+5000,san+3600]);
  assert.equal(VB.umumiBlok(d,now,true),"");
  assert.equal(VB.blokSebebi({tur:"xeber",title:"Bakıda yeni körpü açılıb"},d,now,{ayri:true}),"");
  assert.deepEqual(VB.fasileler(d,now),{youtube:(san+5000)*1000,instagram:(san+3600)*1000});
  assert.deepEqual(VB.fasileler(d,now+2*3600e3),{});
  // Hesabları ayırmayan köhnə göndərən əvvəlki kimi gözləyir.
  assert.match(VB.umumiBlok(d,now),/fasilə/);
  for (const b of [fasile(undefined),{tip:"tam",bitir:null,sebeb:"eyni video"}])
    assert.ok(VB.umumiBlok(VB.normal({bloklar:[b]}),now,true));
});

test("YouTube fasiləsində Facebook və Instagram təzə xəbər alır", () => {
  const state = H.bos();
  state.fasileSon = {youtube:now+30*DEQ};
  const az = R.plan(state,now,{}).az;
  assert.ok(az.includes("facebook") && az.includes("instagram"));
  assert.ok(!az.includes("youtube"));
});

test("YouTube-da altıncı video ilk qəbzdən 62 dəqiqə keçməmiş getmir, digər hesabların saatı dəyişmir", () => {
  const net = "youtube", hedd = require("../.github/scripts/v2/qayda.cjs").HEDD[net], state = H.bos();
  for (let i=0;i<hedd;i++) {
    const t = now-60*DEQ-10000+i*5*DEQ;
    H.qeydPost(state,{id:"y"+i,nov:"tg",_az:true,hash:"h"+i},t,[net]);
    state.posted.at(-1).vaxt = {[net]:t};
  }
  assert.equal(R.hesab(state,net,now).yer,false);
  assert.equal(R.hesab(state,net,now+2*DEQ).yer,true);
});

test("nişan qutusu yazıdan ayrılır, çox örtülən və ya ayrılmayan nişan rədd qalır", () => {
  const nisan = [.1,.1,.2,.1];
  const r = Y.nisaniAyir([nisan],[[.1,.19,.5,.1]]);
  assert.equal(r.length,1);
  assert.ok(!Y.kesisir(r[0],[.1,.19,.5,.1]));
  assert.ok(r[0][2]*r[0][3] >= .6*nisan[2]*nisan[3]);
  assert.equal(Y.nisaniAyir([nisan],[[.1,.13,.5,.1]]),null);
  assert.equal(Y.nisaniAyir([nisan],[[0,0,1,1]]),null);
  // Yararsız koordinat varsa daraltmaq üçün heç nə verilmir.
  const loqo = {tip:"loqo",box_2d:[100,100,200,300]}, yazi = {tip:"sehne",box_2d:[190,100,290,600]};
  assert.ok(Y.tehlukesizlikOxu({ortuk:[loqo],yazilar:[yazi]}).nisanlar.length);
  assert.equal(Y.tehlukesizlikOxu({ortuk:[loqo,{tip:"loqo",box_2d:[0,0,0,0]}],yazilar:[yazi]}).nisanlar,undefined);
});

test("başqa prosesin yazdığı kvota sayı itmir, önbaxış payı dolanda xəbərin payı qalır", t => {
  const f = path.join(qovluq(t),"gemini.json"), env = {GEMINI_SAY_FAYL:f}, gun = GS.gunOf(now);
  GS._sifirla();
  GS.qeyd(LITE,{env,now,kim:["a.cjs:b"]});
  const d = JSON.parse(fs.readFileSync(f,"utf8"));
  d.n[LITE] = 399;
  fs.writeFileSync(f,JSON.stringify(d));
  assert.equal(GS.onbaxisDolu({env,now}),"");
  GS.qeyd(LITE,{env,now,kim:["a.cjs:b"]});
  assert.equal(JSON.parse(fs.readFileSync(f,"utf8")).n[LITE],400);
  assert.match(GS.onbaxisDolu({env,now}),/80%/);
  assert.equal(GS.onbaxisDolu({env:{...env,GEMINI_API_KEY_2:"x"},now}),"","ikinci açarın payı boşdur");
  assert.equal(GS.onbaxisDolu({env:{},now}),"");
  assert.match(GS.qisa({env,now}),new RegExp("kvota günü "+gun+", "+LITE+" 400"));
});

test("kvota payı dolanda önbaxış başlamır, təzə xəbər başlayır", t => {
  const file = require.resolve("../.github/scripts/v2/montaj.cjs"), dir = qovluq(t);
  const adi = {id:"maraq",m:"maraqli"}, saat = Date.now(), log = [];
  const xeber = {id:"tg-b/11",nov:"tg",m:"xeber",_az:true,title:"Bakıda metro stansiyası açılıb",publishedAt:new Date(saat-20000).toISOString()};
  const sina = (say,ad) => {
    delete require.cache[file];
    const f = path.join(dir,ad+".json"), getdi = [];
    fs.writeFileSync(f,JSON.stringify({gun:GS.gunOf(saat),n:{[LITE]:say},m:{},bitib:{}}));
    GS._sifirla();
    const baslat = (_,args,opt) => {
      const c = new (require("node:events").EventEmitter)();
      c.send = m => getdi.push([m.x.id,opt.env.GEMINI_QEYRI_VACIB]);
      return c;
    };
    require(file).hazirla([xeber,adi],{state:H.bos(),dir:path.join(dir,ad),env:{GEMINI_SAY_FAYL:f},now:saat,log:s=>log.push(s),baslat});
    return getdi;
  };
  assert.deepEqual(sina(10,"bos"),[[xeber.id,undefined],[adi.id,"1"]]);
  assert.deepEqual(sina(450,"dolu"),[[xeber.id,undefined]]);
  assert.ok(log.some(s=>/^v2 kvota: .*önbaxış dayanıb/.test(s)));
  delete require.cache[file];
});

const basliq = "Bakıda yeni metro stansiyası istifadəyə verildi";
const ortaqOpts = {endir:async(_,dest)=>{ if (dest) fs.writeFileSync(dest,"v"); return {ok:true}; },
  hash:()=>"a".repeat(64),goruntuIzi:()=>"",probe:()=>({duration:15,audio:false}),kadrlar:()=>["kadr"],hereket:()=>false,sonYoxla:async()=>""};
const cavab = {red:"",azXeber:true,basliq,goruntu:"video",ortuk:[],yazilar:[]};
const redaktor = {uygun:true,olduguKimi:true,hadise:true,duzelis:basliq};

test("nəzarətçi YouTube-u dayandıranda xəbər Facebook və Instagram-a gedir, hamıya aid fasilədə heç yerə", async t => {
  const {boru} = require("../.github/scripts/v2/boru.cjs"), indi = Date.now(), netler = [];
  let bloklar = [fasile("youtube",Math.floor(indi/1000)+1800)];
  t.mock.method(VB,"bos",()=>VB.normal({bloklar}));
  const kec = async () => {
    const state = H.bos(), log = [];
    const x = {id:"tg-a/1",nov:"tg",m:"xeber",title:basliq,text:basliq,url:"https://t.me/a/1",publishedAt:new Date(indi-30000).toISOString()};
    await boru({...ortaqOpts,state,dir:qovluq(t),now:indi,env:{VIDEO_V2_CANLI:"1",VIDEO_YAZI:"0"},log:s=>log.push(s),
      topla:async()=>({namized:[x],rss:[],say:{}}),siyaset:()=>"",eman:{istisnaVar:()=>false,blokSebebi:()=>""},
      tekrar:{silinibOxu:()=>[],silinibTekrar:()=>""},
      sorgu:async p=>p.startsWith(Y.PROMPT) ? cavab : redaktor,
      render:o=>{ fs.writeFileSync(o.out,"v"); return {ok:true}; },
      paylas:async(...a)=>{ netler.push(a.find(v=>Array.isArray(v?.yalniz))?.yalniz); return [{net:"facebook",link:"https://www.facebook.com/reel/1"}]; }});
    return {state,log};
  };
  const {state,log} = await kec();
  assert.equal(netler.length,1,log.join("\n"));
  assert.ok(netler[0].includes("facebook") && netler[0].includes("instagram") && !netler[0].includes("youtube"),String(netler[0]));
  assert.equal(R.fasileSonu(state,"youtube",indi),(Math.floor(indi/1000)+1800)*1000);
  assert.equal(state.fasileSon?.youtube,undefined);
  bloklar = [fasile(undefined,Math.floor(indi/1000)+1800)];
  await kec();
  assert.equal(netler.length,1);
});

test("təkrar ölçüdə də yazıya azca toxunan nişan daraldılır, hər iki ölçünün yazısı qorunur, son kadr yoxlanır", async t => {
  const B = require("../.github/scripts/v2/boru.cjs"), indi = Date.now(), montaj = [];
  let son = 0;
  const x = {id:"tg-a/2",nov:"tg",m:"xeber",title:basliq,text:basliq,publishedAt:new Date(indi-30000).toISOString()};
  const kec = (sol,ust=190) => B.emal({...x},{env:{},log(){},now:indi,state:H.bos(),canli:true,dir:qovluq(t),hesabat:{red:[]},
    VE:{blokSebebi:()=>"",istisnaVar:()=>false},opts:{...ortaqOpts,now:indi,xeber:true,hazirla:true,
      sorgu:async p=>!p.startsWith(Y.PROMPT) ? redaktor : {...cavab,ortuk:[{tip:"loqo",box_2d:[100,100,200,300]}],
        yazilar:[{tip:"sehne",box_2d:[p.includes(Y.ORTUK_DUZELT) ? ust : 192,sol,290,600]}]},
      render:o=>{ montaj.push(o); fs.writeFileSync(o.out,"v"); return {ok:true,cevirme:{sx:1080,sy:1920,dx:0,dy:0}}; },
      sonYoxla:async()=>{ son++; return ""; }}});
  const r = await kec(100);
  assert.ok(r.ok,r.sebeb);
  assert.equal(son,1);
  assert.equal(montaj[0].ortuk.length,1);
  for (const y of [.19,.192]) assert.ok(!Y.kesisir(montaj[0].ortuk[0],[.1,y,.5,.29-y]));
  assert.equal(montaj[0].yazilar.length,2);
  // Nişanın yarısını örtən yazı əvvəlki kimi rədd olunur.
  assert.match((await kec(100,140)).sebeb,/kəsişir/);
  assert.equal(montaj.length,1);
});

test("sahibin videosunda siyahı ilk montajdan bütöv qalır, başqa videoda silinir, heç birində kəsilmir (X 2129477512694473003)", async t => {
  const B = require("../.github/scripts/v2/boru.cjs"), Z = require("../.github/scripts/v2/zolaq.cjs"), indi = Date.now();
  const siyahi = [.062,.571,.35,.388], q = {metn:11,kadr:31,san:9.9,pay:.55,setir:9,sira:true,fon:false,yer:[0,.55,.48,.43]};
  const kec = async (ek, {ad = true, olcu = q, sebebler = [], kadr = {}, dir = qovluq(t), ...opts} = {}) => {
    const montaj = [], log = [], son = [];
    const x = {id:"2129477512694473003",nov:"x",m:"xeber",title:basliq,text:basliq,publishedAt:new Date(indi-30000).toISOString(),...ek};
    const r = await B.emal(x,{env:{},log:s=>log.push(s),now:indi,state:H.bos(),canli:true,dir,hesabat:{red:[]},
      VE:{blokSebebi:()=>"",istisnaVar:()=>false},opts:{...ortaqOpts,now:indi,xeber:true,hazirla:true,olc:()=>Array.isArray(olcu) ? olcu : [olcu,null],
        sorgu:async p=>!p.startsWith(Y.PROMPT) ? redaktor : {...cavab,ortuk:[{tip:"loqo",box_2d:[3,407,34,597]}],
          zolaqlar:[{...(ad && {siyahi:true}),box_2d:[571,62,959,412]}],yazilar:[],...(typeof kadr==="function" ? kadr() : kadr)},
        render:o=>{ montaj.push(structuredClone(o)); const sebeb=sebebler.shift(); if (sebeb) return {ok:false,sebeb};
          fs.writeFileSync(o.out,"v"); return {ok:true,cevirme:{sx:932,sy:1264,dx:74,dy:0}}; },
        sonYoxla:async(_,o)=>{ son.push(o.mezmun); return ""; },...opts}});
    return {r,montaj,son,log};
  };
  const sahib = {sahib:true,nov:"sahib"};
  for (const o of [{},{ad:false},{olcu:null}]) {
    const {r,montaj,son,log} = await kec(sahib,o);
    assert.ok(r.ok,r.sebeb+log.join("\n"));
    assert.equal(montaj.length,1,"silmə cəhdinə vaxt getmir");
    assert.deepEqual(montaj[0].zolaqlar,[]);
    assert.equal(montaj[0].ortuk.length,1);
    assert.ok(Z.ortulur(siyahi,montaj[0].danisiq)>.99);
    assert.equal(son[0].length,1,"son yoxlama siyahını yad yazı saymır");
    // Kəsim artıq mümkün deyil, epizod tam görünür.
    assert.equal(Z.qur([siyahi],{width:1080,height:1462,kesik:true,son:true,danisiq:montaj[0].siyahi}).ic,null);
  }
  // Başqa videoda siyahı saxlanmır, lakin kəsim də onun üstündən keçmir.
  const adi = await kec({});
  assert.ok(adi.r.ok,adi.r.sebeb);
  assert.deepEqual([adi.montaj[0].zolaqlar.length,adi.montaj[0].siyahi.length,adi.son[0].length],[1,1,0]);
  // Siyahı olmayan iri fonsuz yazı əvvəl silinir, alınmasa kadr kəsilmədən qalır.
  const iri = await kec(sahib,{ad:false,olcu:{metn:1,setir:2,sira:false,fon:false},sebebler:["iri mənbə yazısı hərəkətli çəkilişdə təmiz silinmir"]});
  assert.ok(iri.r.ok,iri.r.sebeb);
  assert.deepEqual([iri.montaj.length,iri.montaj[0].fonsuz.length,iri.montaj[1].zolaqlar.length,iri.son[0].length],[2,1,0,1]);
  // Yanında fonlu xəbər lövhəsi varsa, o, məzmun kimi qalmır.
  const agir = "iri mənbə yazısı hərəkətli çəkilişdə təmiz silinmir", box = ([a,b,w,h])=>[b,a,b+h,a+w].map(v=>Math.round(v*1000));
  const iki = await kec(sahib,{olcu:[{metn:1,setir:2,sira:false,fon:false},{metn:1,setir:2,sira:false,fon:true},null],sebebler:[agir],
    kadr:{zolaqlar:[{box_2d:box([.05,.55,.8,.15])},{box_2d:box([.1,.74,.5,.17])}]}});
  assert.ok(iki.r.ok,iki.r.sebeb);
  assert.deepEqual([iki.montaj[1].zolaqlar.length,iki.montaj[1].mezmun.length,iki.son[0].length],[1,1,1]);
  assert.ok(iki.montaj[1].zolaqlar[0][1]>.7,"lövhə silinməli yerdə qalır");
  // Beş sətirlik fonlu lövhə siyahı sayılmır.
  const bes = await kec(sahib,{ad:false,olcu:{...q,setir:5,fon:true}});
  assert.deepEqual([bes.montaj[0].zolaqlar.length,bes.montaj[0].siyahi.length],[1,0]);
  // Kadrın yarısını tutan cədvəl sahibin videosunda qalır, başqa videonu saxlayır.
  const cedvel = {kadr:{zolaqlar:[{siyahi:true,box_2d:[300,40,850,960]}]},olcu:{...q,setir:12,yer:undefined}};
  const boyuk = await kec(sahib,cedvel), yad = await kec({},cedvel);
  assert.ok(boyuk.r.ok,boyuk.r.sebeb);
  assert.deepEqual([boyuk.montaj[0].zolaqlar.length,boyuk.montaj[0].mezmun.length],[0,1]);
  assert.deepEqual([yad.r.ok,yad.r.sebeb,yad.montaj.length],[false,"mənbə başlığı kadrın çoxunu tutur",0]);
  // Başqa videoda belə ölçü bir dəfə yenidən soruşulur.
  let cavabSay = 0;
  const yenid = await kec({},{olcu:null,kadr:()=>({zolaqlar:[{siyahi:true,box_2d:cavabSay++ ? box([.04,.6,.92,.2]) : [300,40,850,960]}]})});
  assert.ok(yenid.r.ok,yenid.r.sebeb);
  assert.deepEqual([cavabSay,yenid.montaj[0].zolaqlar.length],[2,1]);
  // Loqosu yazıya toxunan belə video da iri siyahısı ilə dərc edilmir.
  const toxunan = await kec({},{olcu:null,kadr:{zolaqlar:[{siyahi:true,box_2d:[200,40,850,960]}],
    ortuk:[{tip:"loqo",box_2d:[20,800,90,960]}],yazilar:[{tip:"sehne",box_2d:[85,790,130,980]}]}});
  assert.deepEqual([toxunan.r.ok,toxunan.r.sebeb],[false,"mənbə başlığı kadrın çoxunu tutur"]);
  // Siyahının özü eyni zamanda loqo göstərilsə, siyahı silinmir.
  const ikiAd = await kec(sahib,{kadr:{ortuk:[{tip:"loqo",box_2d:[571,62,959,412]},{tip:"loqo",box_2d:[3,407,34,597]}]}});
  assert.equal(ikiAd.montaj[0].ortuk.length,1);
  // Son yoxlamanın ikinci sualına model saxlanan siyahını göstərsə, video itmir.
  for (const [tip,ok,elave] of [["basliq",true,[]],["loqo",false,[]],["basliq",false,[{tip:"loqo",box_2d:[0,0,0,0]}]]]) {
    let n = 0;
    const s = await kec(sahib,{sonYoxla:undefined,bloklarVar:()=>true,kadrlar:()=>["1","2","3"],sorgu:async(p,_,o)=>{
      if (p.startsWith(Y.ORTUK_YOXLA)) return {yad:true,blok:true,qaliq:n++ ? [{tip,box_2d:box(o.redaksiya.mezmun[0])},...elave] : []};
      return !p.startsWith(Y.PROMPT) ? redaktor : {...cavab,ortuk:[],zolaqlar:[{siyahi:true,box_2d:[571,62,959,412]}],yazilar:[]};
    }});
    assert.equal(s.r.ok,ok,tip+": "+s.r.sebeb);
  }
  // Koordinat yenidən ölçüləndə siyahı üstündəki başlıqla birləşmir.
  let sual = 0;
  const tekrar = await kec({},{olcu:{metn:1,setir:4,sira:false,fon:false},kadr:()=>({zolaqlar:[{siyahi:true,box_2d:box([.06,.6,.3,.25])},{box_2d:box([.06,.55,.8,.04])}],
    ortuk:[{tip:"loqo",box_2d:box([.7,.05,.2,sual++ ? .045 : .06])}],yazilar:sual===1 ? [{tip:"sehne",box_2d:box([.72,.1,.2,.08])}] : []})});
  assert.equal(sual,2);
  assert.deepEqual([tekrar.montaj[0].siyahi.length,tekrar.montaj[0].zolaqlar.length],[1,2]);
  // Ölçü alınmayanda kəsilmiş montaj ölçü alınandan sonra keşdən götürülmür.
  const dir = qovluq(t), hash = "a".repeat(64), yazi = {ad:false,dir,kadr:{zolaqlar:[{box_2d:box([.05,.56,.8,.2])}]}};
  const bir = await kec({...sahib,hash},{...yazi,olcu:[null,null],sonYoxla:async()=>"mənbə örtüyü yoxlanmadı"});
  const sonra = await kec({...sahib,hash},{...yazi,olcu:{metn:1,setir:2,sira:false,fon:false}});
  assert.deepEqual([bir.r.ok,bir.montaj.length,sonra.r.ok,sonra.montaj.length],[false,1,true,1]);
});
