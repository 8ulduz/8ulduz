"use strict";
const test=require("node:test"), assert=require("node:assert/strict");
const IG=require("../.github/scripts/v2/ig-axin.cjs");
const M=require("../.github/scripts/v2/menbe.cjs");
const token="IG_SUPER_SECRET_FOR_TEST", now=Date.parse("2026-12-16T05:45:12Z");
const media=(ms,id="123")=>({id,media_type:"VIDEO",timestamp:new Date(ms).toISOString(),
  media_url:"https://cdninstagram.com/az.mp4",caption:"Bakıda yeni metro stansiyası açıldı"});
const cavab=(username,data=[],headers)=>Response.json({business_discovery:{username,media:{data}}},{headers});
const bitir=()=>new Promise(resolve=>setImmediate(resolve));
function qur(t,{say=15,env={},al=ad=>cavab(ad),extra={}}={}) {
  const kanallar=Array.from({length:say},(_,i)=>({ad:"ad"+i,hesab:"hesab"+i}));
  kanallar.push({hesab:"bagli",aktiv:false},{hesab:"!etibarsiz"});
  const calls=[],logs=[],igKec=new Map();
  let vaxt=now, oyanis=0, fasilə=0;
  const cfg={FB_PAGE_TOKEN:token,IG_USER_ID:"123456",...env};
  const f=async(url,opt)=>{
    const u=new URL(url);
    const ad=u.searchParams.get("fields").match(/username\(([a-z0-9.]+)\)/i)?.[1];
    calls.push({ad,vaxt,url,opt});
    return al(ad,vaxt,calls.length,opt);
  };
  const axin=IG.izle({env:cfg,f,log:s=>logs.push(s),indi:()=>vaxt,oyat:()=>oyanis++,
    igKec,igNomre:M.igNomre,igAday:M.igAday,
    igYenile:(media,evvel)=>media.map(x=>({...x,timestamp:evvel?.find(a=>a.id===x.id)?.timestamp||x.timestamp})),
    yerliSayt:(ad,url)=>url==="https://apa.az/xeber",igSus:()=>fasilə,sus:t=>{fasilə=t;}});
  t.after(()=>axin.dayan());
  const oxu=()=>{
    const say={},out=[];
    axin.oxu({kanallar,now:vaxt,out,say,pencerDeq:180,...extra});
    return {say,out};
  };
  const addim=async dt=>{vaxt=now+dt;await axin.yenile();};
  return {oxu,addim,calls,logs,igKec,axin,f,vaxt:dt=>{vaxt=now+dt;},oyat:()=>oyanis,sus:()=>fasilə};
}
test("Təsdiqlənmiş 1800 sorğu ilə 15 aktiv hesabın hər biri 30 saniyədə bir oxunur",async t=>{
  const q=qur(t,{env:{IG_OXU_SAAT:"1800",FB_GRAPH_VERSION:"//example.org/"}});
  q.oxu(); await bitir();
  for (let dt=0;dt<3600000;dt+=30000) {
    q.oxu();await q.addim(dt);await q.addim(dt+29999);
  }
  assert.equal(q.calls.length,1800);
  for(let i=0;i<15;i++) assert.deepEqual(q.calls.filter(x=>x.ad==="hesab"+i).map(x=>x.vaxt),
    Array.from({length:120},(_,k)=>now+k*30000));
  for(const {url,opt} of q.calls.slice(0,15)) {
    assert.ok(url.startsWith("https://graph.facebook.com/v27.0/123456?"));
    assert.ok(!url.includes(token));
    assert.equal(opt.redirect,"error");
    assert.equal(opt.headers.Authorization,"Bearer "+token);
  }
});
test("Standart sürüşən saatda 100 sorğunu aşmır, ilk oxunuş və faylsız hesab da sayılır",async t=>{
  const q=qur(t,{al:(ad,vaxt)=>cavab(ad,ad==="hesab14"?[media(vaxt-5000)]:[{...media(vaxt-5000),media_url:null}])});
  q.oxu();await bitir();
  for(let dt=30000;dt<7200000;dt+=30000) await q.addim(dt);
  assert.ok(q.calls.length>=190 && q.calls.length<=200,q.calls.length);
  assert.equal(new Set(q.calls.map(x=>x.vaxt)).size,q.calls.length);
  for(let i=100;i<q.calls.length;i++) assert.ok(q.calls[i].vaxt-q.calls[i-100].vaxt>=3600000);
  for(let i=0;i<15;i++) assert.ok(q.calls.filter(x=>x.ad==="hesab"+i).length>3);
  const result=q.oxu();
  assert.equal((result.say.igCavab||0)+(result.say.igKes||0),15);
  assert.ok((result.say.igCavab||0)<=1);
  assert.equal(result.say.igUrlYox,14);
  assert.equal(result.out.length,1);
  assert.equal(result.out[0].publishedAt,media(q.calls.find(x=>x.ad==="hesab14").vaxt-5000).timestamp);
  assert.ok(!q.logs.join("").includes(token));
});
test("Sayt və Telegram siqnalları sıranı dəyişir, yalnız təsdiqlənmiş Instagram faylı işlənir",async t=>{
  for(const extra of [{rss:[{source:"ad4",lang:"az",sourceUrl:"https://apa.az/xeber",title:media(now).caption,publishedAt:media(now).timestamp}]},
    {tgKanallar:[{ad:"ad4",kanal:"APA"}],tg:()=>new Map([["apa",[{at:now,text:media(now).caption}]]])}]) {
    const q=qur(t,{say:5,extra,al:(ad,vaxt,n)=>cavab(ad,n===1?[media(vaxt-6000)]:[])});
    q.oxu();await bitir();await q.addim(60000);
    assert.equal(q.calls[0].ad,"hesab4");
    assert.equal(q.calls[1].ad,"hesab0");
    assert.equal(q.oyat(),1);
    assert.equal(q.oxu().out[0].url,media(now).media_url);
  }
});
test("Ayrıca video siqnalına ilk yer verilir, hazır Telegram faylı və yoxlanmış siqnal təkrar önə keçmir",async t=>{
  const article={lang:"az",sourceUrl:"https://apa.az/xeber",title:media(now).caption,publishedAt:media(now).timestamp};
  const extra={tgKanallar:[{ad:"ad1",kanal:"APA"}],tg:()=>new Map([["apa",[{at:now,text:article.title,video:"ok.mp4"}]]]),
    rss:[{...article,source:"ad2"}],yerli:{oxu:()=>({meqaleler:[{...article,source:"ad4",video:true,title:"Tədbirdən görüntülər"}]})}};
  const q=qur(t,{say:8,extra});
  q.oxu();await bitir();
  for (const dt of [60000,90000,120000,150000,210000]) await q.addim(dt);
  assert.deepEqual(q.calls.slice(0,3).map(x=>x.ad),["hesab4","hesab2","hesab0"]);
  assert.equal(q.calls.filter(x=>x.ad==="hesab4").length,1);
});
test("Meta fasiləsindən sonra yığılmış sorğular eyni anda açılmır",async t=>{
  const q=qur(t,{say:16});
  q.oxu();await bitir();
  assert.equal(q.calls.length,1);
  IG.metaFasile(q.f,now,now+1200000);
  for(let dt=30000;dt<1200000;dt+=30000) await q.addim(dt);
  assert.equal(q.calls.length,1);
  await q.addim(1200000);
  assert.equal(q.calls.length,2);
  await q.addim(1230000);
  assert.ok(q.calls.length<=3);
});
test("Saytsız yerli elandan sonra gec çıxan Reel vaxtında tapılır, uyğun fayl varsa ikinci üstünlük verilmir",async t=>{
  for(const hazir of [true,false]) {
    const siqnal={source:"ad7",title:media(now).caption,publishedAt:media(now).timestamp};
    const extra={yerli:{oxu:()=>({siqnallar:[siqnal]})}};
    const q=qur(t,{say:12,extra,al:(ad,vaxt)=>cavab(ad,ad==="hesab7" && (hazir || vaxt>=now+90000)?[media(vaxt)]:[])});
    q.oxu();await bitir();
    assert.equal(q.calls[0].ad,"hesab7");
    assert.equal(q.oxu().out.length,Number(hazir));
    for (let dt=30000;dt<=360000;dt+=30000) await q.addim(dt);
    assert.deepEqual(q.calls.filter(x=>x.ad==="hesab7").map(x=>x.vaxt-now),hazir?[0]:[0,90000]);
    assert.equal(q.oyat(),1);
    assert.equal(q.oxu().out[0].id,"ig-123");
  }
});
test("Köhnə, gələcək, kənar və hava elanları növbəyə təsir etmir",async t=>{
  const x={source:"ad7",title:media(now).caption,publishedAt:media(now).timestamp};
  const siqnallar=[{...x,publishedAt:media(now-601000).timestamp},{...x,publishedAt:media(now+1000).timestamp},
    {...x,title:"Sabah Bakıda hava proqnozu"},{...x,source:"ad99"}];
  const q=qur(t,{extra:{yerli:{oxu:()=>({siqnallar})}}});
  q.oxu();await bitir();
  assert.equal(q.calls[0].ad,"hesab0");
  assert.equal(q.oxu().out.length,0);
});
test("Telegram iri videonun yalnız müddətini verəndə redaksiyanın hesabı adi xəbərdən əvvəl yoxlanır",async t=>{
  const p={text:media(now).caption,at:now,video:"",dur:44};
  const extra={tgKanallar:[{ad:"ad3",kanal:"APA"},{ad:"ad6",kanal:"OxuAz"}],
    tg:()=>new Map([["apa",[{...p,dur:0}]],["oxuaz",[p]]])};
  const q=qur(t,{extra});
  q.oxu();await bitir();
  assert.equal(q.calls[0].ad,"hesab6");
  assert.deepEqual(q.oxu().out,[]);
  const tgLent={tam:true,oxu:ms=>new Map([[ms[0].kanal.toLowerCase(),[p]]])};
  const r=await M.topla({env:{VIDEO_V2_SAHIB_BUDAQ:"0",X_ISTI:"0"},now,tgLent,igSay:0,tgSay:1});
  assert.equal(r.say.tg,0);
  assert.ok(r.rss.some(x=>x.title===p.text && !x.id && !x.sourceUrl && Date.parse(x.publishedAt)===now));
});
test("İcazə və hədd xətaları növbəni saxlayır, gizli cavab mətni jurnala getmir",async t=>{
  for(const al of [
    ()=>new Response("",{status:429,headers:{"retry-after":"1800"}}),
    ()=>Response.json({error:{code:190,message:token}},{status:400}),
    ()=>Response.json({error:{code:4,message:token}},{status:400}),
    ad=>cavab(ad,[],{"x-app-usage":'{"total_time":75}'}),
    ad=>cavab(ad,[],{"x-page-usage":'{"total_cputime":77}'}),
    ad=>cavab(ad,[],{"x-business-use-case-usage":'{"1":[{"call_count":78}]}'})
  ]) {
    const q=qur(t,{al});
    q.oxu();await bitir();await q.addim(60000);
    assert.equal(q.calls.length,1);
    assert.ok(q.sus()>=now+1200000);
    assert.ok(!q.logs.join("").includes(token));
  }
});
test("Yanlış hesab, yad ünvan, boş fayl və dəyişmiş tarix yenilik deyil",async t=>{
  const q=qur(t,{say:5,env:{IG_OXU_SAAT:"600"},al:(ad,vaxt)=>{
    if (ad==="hesab0") return cavab("yad",[media(now)]);
    return cavab(ad,[{...media(vaxt-3000,ad),media_url:[null,null,"https://cdninstagram.com.evil.az/az.mp4",
      "https://cdninstagram.com/az.mp4?access_token=secret","https://cdninstagram.com/az.mp4"][Number(ad.at(-1))]}]);
  }});
  q.oxu();await bitir();
  assert.equal(q.igKec.get("hesab0").hal,"xeta");
  assert.equal(q.oxu().out.length,1);
  assert.equal(q.oyat(),1);
  await q.addim(120000);
  assert.equal(q.oyat(),1);
  assert.equal(q.oxu().out[0].publishedAt,media(now-3000).timestamp);
});
test("Şəbəkə seçimi saxlamır, dayananda gecikmiş cavab qəbul edilmir",async t=>{
  let done;
  const q=qur(t,{al:ad=>new Promise(r=>{done=()=>r(cavab(ad,[media(now)]));})});
  assert.deepEqual(q.oxu().out,[]);await bitir();
  await q.addim(30000);
  assert.equal(q.calls.length,1);
  q.axin.dayan();done();await bitir();
  assert.equal(q.igKec.size,0);
  assert.equal(q.oyat(),0);
});
test("Taymer 29 999 ms-də oyansa, qalan 1 ms gözlənir və növbə itmir",async t=>{
  t.mock.timers.enable({apis:["setTimeout"]});
  const q=qur(t,{say:1,env:{IG_OXU_SAAT:"120"}});
  q.oxu();await bitir();
  q.vaxt(29999);t.mock.timers.tick(30000);await bitir();
  assert.equal(q.calls.length,1);
  q.vaxt(30000);t.mock.timers.tick(1);await bitir();
  assert.equal(q.calls.length,2);
  q.vaxt(60000);t.mock.timers.tick(30000);await bitir();
  assert.equal(q.calls.length,3);
});
test("Facebook fasiləsi bu işçinin Instagram oxunuşunu da saxlayır",async t=>{
  const q=qur(t,{say:1,env:{IG_OXU_SAAT:"120"}});
  IG.metaFasile(q.f,now,now+1200000);
  q.oxu();await bitir();
  assert.equal(q.calls.length,0);
  await q.addim(1200000);assert.equal(q.calls.length,1);
  const r=qur(t,{al:()=>new Response("",{status:429})});
  r.oxu();await bitir();
  assert.equal(IG.metaFasile(r.f,now),now+1200000);
  assert.equal(IG.metaFasile(q.f,now+1200000),0);
});
test("Boş və ya icazəsiz cavab əvvəlki məlumatı təzə göstərmir",async t=>{
  for (const error of [null,{code:190}]) {
    const q=qur(t,{say:1,env:{IG_OXU_SAAT:"120"},al:(ad,vaxt,n)=>
      n===1 ? cavab(ad,[media(vaxt-1000)]) : Response.json({error},{status:error?403:200})});
    q.oxu();await bitir();
    assert.equal(q.oxu().say.igCavab,1);
    await q.addim(30000);
    const r=q.oxu();
    assert.equal(r.say.igCavab||0,0);
    assert.equal(r.say.igKes,1);
    assert.equal(q.oyat(),1);
  }
});
test("Demonun müstəqil oxunuşu seçim və sahib əmri ilə eyni məlumatı bölüşür",async t=>{
  const fs=require("node:fs"),path=require("node:path"),os=require("node:os");
  const root=fs.mkdtempSync(path.join(os.tmpdir(),"8u-ig-axin-"));
  const instagram=[{ad:"Oxu.az",hesab:"oxuaz"}];
  fs.mkdirSync(path.join(root,".github"));
  fs.writeFileSync(path.join(root,".github/video-kanal.json"),JSON.stringify({instagram}));
  const env={VIDEO_YERLI_AXIN:"1",VIDEO_MENBE_30:"1",IG_USER_ID:"123456",FB_PAGE_TOKEN:token,
    IG_OXU_SAAT:"120",VIDEO_V2_SAHIB_BUDAQ:"0",X_ISTI:"0"};
  M.igSifirla();
  let vaxt=now,n=0;
  const f=async()=>cavab("oxuaz",[{...media(vaxt-20000),permalink:"https://www.instagram.com/reel/Code_1234/",
    media_url:"https://cdninstagram.com/"+(++n)+".mp4"}]);
  const yerli={yenile:async()=>{},dayan(){},oxu:()=>({meqaleler:[]})};
  const tgLent=M.tgIzle({yerli,env,f,indi:()=>vaxt});
  t.after(()=>{tgLent.dayan();M.igSifirla();fs.rmSync(root,{recursive:true,force:true});});
  const al=()=>M.topla({root,env,tgLent,fetch:f,now:vaxt,tgSay:0});
  await al();await bitir();await al();
  assert.equal(n,1);
  vaxt+=30000;
  await tgLent.instagram.yenile();
  const r=await al();
  assert.equal(n,2);
  assert.equal(r.say.igSorgu||0,0);
  assert.equal(r.namized[0].publishedAt,media(now-20000).timestamp);
  assert.equal(r.namized[0].url,"https://cdninstagram.com/2.mp4");
  assert.equal(M.igKecPost(instagram[0],"ig-123","Code_1234",vaxt).url,r.namized[0].url);
});

test("Instagram albomunun tək açıq videosu ana postun tarixi ilə bir dəfə götürülür",async t=>{
  const row={...media(now-24000),media_type:"CAROUSEL_ALBUM",media_url:"https://cdninstagram.com/poster.jpg"};
  const v=media(now,"124"),foto={id:"125",media_type:"IMAGE"};
  for(const [list,ok] of [[[foto,v],true],[[v,v],false],[[foto],false],[[{...v,media_url:"https://evil.test/a.mp4"}],false]]){
    const q=qur(t,{say:1,env:{IG_OXU_SAAT:"120"},al:(ad,ms,n)=>cavab(ad,[n===1?row:{...row,children:{data:list}}])});
    q.oxu();await bitir();
    assert.equal(q.oxu().out.length,0);
    await q.addim(30000);
    assert.equal(q.calls.length,2);
    assert.match(new URL(q.calls[1].url).searchParams.get("fields"),/children.limit/);
    const a=q.oxu().out;
    assert.equal(a.length,ok?1:0);
    if (ok) {
      assert.equal(a[0].url,v.media_url);
      assert.equal(a[0].id,"ig-"+row.id);
      assert.equal(a[0].publishedAt,row.timestamp);
    }
  }
});
test("Albom sahəsi dəstəklənmirsə sonrakı oxunuş adi olur, əlavə sorğu getmir",async t=>{
  const q=qur(t,{say:1,env:{IG_OXU_SAAT:"120"},al:(ad,ms,n)=>n===2?Response.json({error:{code:100}},{status:400}):
    cavab(ad,[{...media(now),media_type:"CAROUSEL_ALBUM"}])});
  q.oxu();await bitir();await q.addim(30000);
  assert.equal(q.calls.length,2);
  await q.addim(120000);
  assert.equal(q.calls.length,3);
  assert.doesNotMatch(new URL(q.calls[2].url).searchParams.get("fields"),/children/);
});

test("Əlavə regional hesablar ümumi həddi artırmır, siqnalsız əsas mənbələr də oxunur",async t=>{
  const kanallar=Array.from({length:67},(_,i)=>({ad:"ad"+i,hesab:"hesab"+i,elaveYerli:i>=18}));
  const q=qur(t,{extra:{kanallar}});
  q.oxu();await bitir();
  for(let dt=30000;dt<3600000;dt+=30000) await q.addim(dt);
  assert.equal(q.calls.length,100);
  for(let i=0;i<18;i++)assert.ok(q.calls.filter(x=>x.ad==="hesab"+i).length>=4);
  assert.equal(q.calls.filter(x=>Number(x.ad.slice(5))>=18).length,16);
});
test("Əlavə mənbənin yeni video elanı uzun növbəni gözləmir, təkcə təsdiqli fayl qəbul edilir",async t=>{
  const kanallar=Array.from({length:67},(_,i)=>({ad:"ad"+i,hesab:"hesab"+i,elaveYerli:i>=18}));
  const extra={kanallar,tgKanallar:[{ad:"ad66",kanal:"seher"}],tg:()=>new Map([["seher",[{at:now,text:media(now).caption,dur:12}]]])};
  const q=qur(t,{extra,al:ad=>cavab(ad,ad==="hesab66"?[media(now),{...media(now,"2"),media_url:"https://example.org/a.mp4"}]:[])});
  q.oxu();await bitir();
  assert.equal(q.calls[0].ad,"hesab66");
  const {out}=q.oxu();
  assert.deepEqual(out.map(x=>x.id),["ig-123"]);
  assert.equal(out[0].yerliXeber,undefined);
  await q.addim(60000);
  assert.equal(q.calls[1].ad,"hesab0");
});

test("Bağlı video lentlərinin təkrarları əlavə mənbələri sıxışdırmır, siqnal fasiləni gözləmir",async t=>{
  const kanallar=Array.from({length:67},(_,i)=>({ad:"ad"+i,hesab:"hesab"+i,elaveYerli:i>=18}));
  const tg=new Map();
  const q=qur(t,{extra:{kanallar,tg,tgKanallar:[{ad:"ad0",kanal:"seher"}]},
    al:ad=>cavab(ad,[Number(ad.slice(5))<8 ? {...media(now),media_url:""} : media(now)])});
  q.oxu();await bitir();
  tg.set("seher",[{at:now+10000,text:media(now).caption,dur:14}]);
  await q.addim(30000);await q.addim(60000);
  assert.equal(q.calls[1].ad,"hesab0");
  for(let dt=90000;dt<3600000;dt+=30000) await q.addim(dt);
  assert.equal(q.calls.length,100);
  const say=ad=>q.calls.filter(x=>x.ad===ad).length;
  assert.ok(say("hesab2")<=3 && say("hesab8")>=4);
  assert.ok(new Set(q.calls.filter(x=>Number(x.ad.slice(5))>=18).map(x=>x.ad)).size>=30);
  assert.match(q.logs.at(-1),/əlavə \d+\/49, cavab \d+, fayl \d+, təzə 0/);
});

test("İki hesabın fasiləsiz elanı əsas və əlavə mənbələrin növbəsini kəsmir",async t=>{
  const kanallar=Array.from({length:67},(_,i)=>({ad:"ad"+i,hesab:"hesab"+i,elaveYerli:i>=18}));
  const tg=new Map();
  const q=qur(t,{extra:{kanallar,tg,tgKanallar:[{ad:"ad0",kanal:"seher"},{ad:"ad1",kanal:"baki"}]},
    al:ad=>cavab(ad,[{...media(now),media_url:""}])});
  q.oxu();await bitir();
  for(let dt=30000;dt<3600000;dt+=30000) {
    for(const k of ["baki","seher"]) tg.set(k,[{at:now+dt,text:media(now).caption,dur:14}]);
    await q.addim(dt);
  }
  const say=ad=>q.calls.filter(x=>x.ad===ad).length;
  assert.equal(q.calls.length,100);
  assert.ok(say("hesab0")<=20 && say("hesab1")<=20);
  for(let i=2;i<18;i++) assert.ok(say("hesab"+i)>=2);
  assert.ok(new Set(q.calls.filter(x=>Number(x.ad.slice(5))>=18).map(x=>x.ad)).size>=16);
});

test("Ünvanı olmayan Reel yalnız uyğun redaksiya məqaləsinə işarədir, başqa hesaba keçmir",async t=>{
  const q=qur(t,{say:1,al:ad=>cavab(ad,[{...media(now),media_url:""}])});
  q.oxu();await bitir();
  assert.deepEqual(q.oxu().out,[]);
  assert.deepEqual(q.axin.elanlar(now),[{source:"ad0",title:media(now).caption,publishedAt:media(now).timestamp}]);
  assert.deepEqual(q.axin.elanlar(now+600001),[]);
  const {igIzleri}=require("../.github/scripts/v2/meqale-video.cjs");
  const a={source:"ad0",lang:"az",id:"abc",sourceUrl:"https://apa.az/xeber",video:false,
    title:media(now).caption,publishedAt:media(now+1000).timestamp};
  const run=rows=>igIzleri(rows,q.axin.elanlar(now),now+2000,()=>true);
  const [iz]=run([a]);
  assert.equal(iz.publishedAt,media(now).timestamp);
  assert.ok(iz.video && iz.igIz && !iz.url);
  for(const row of [{source:"ad1"},{title:a.title+" 5"},{category:"dunya"}]){
    assert.equal(run([{...a,...row}])[0].video,false);
  }
  assert.ok(run([a,{...a,sourceUrl:a.sourceUrl+"2"}]).every(x=>!x.video));
});
test("Hesab xətası təkcə həmin profilin yoxlama aralığını artırır, uğurlu cavabdan sonra bərpa olunur",async t=>{
  const q=qur(t,{say:1,al:(ad,ms,i)=>i===3?cavab(ad,[media(ms)]):Response.json({error:{code:110}},{status:400})});
  q.oxu();await bitir();
  const k=()=>q.igKec.get("hesab0"),ara=k().sonra-now;
  await q.addim(ara);
  assert.equal(k().sonra,now+3*ara);
  await q.addim(2*ara);assert.equal(q.calls.length,2);
  await q.addim(3*ara);assert.equal(k().hal,"ok");
  await q.addim(3*ara+60000);
  assert.equal(k().ardicil,1);
});

test("Yerli video işarəsi ünvanda da olsa adi elanı qabaqlayır, sorğu sayı artmır",async t=>{
  const a={lang:"az",sourceUrl:"https://apa.az/xeber",publishedAt:media(now).timestamp};
  for(const title of ["Bakıda yeni metro stansiyası açıldı - VİDEO","Bakıda hadisə görüntüləri"]){
    const q=qur(t,{say:6,env:{VIDEO_YERLI_XEBER:"1"},extra:{rss:[
      {...a,title:"Yeni görüntülər",source:"ad1",video:true},{...a,title,source:"ad5"}
    ]}});
    q.oxu();await bitir();
    assert.deepEqual(q.calls.map(c=>c.ad),["hesab5"]);
  }
});
test("İcazəsiz Instagram faylı alınmır, müvəqqəti xətada açıq məqalə üçün təzə başlıq qalır",async t=>{
  const q=qur(t,{say:1,env:{IG_OXU_SAAT:"120"},al:(ad,ms,i)=>{
    if(i===2) throw Error("timeout");
    return cavab(ad,[{...media(ms),media_url:""}]);
  }});
  q.oxu();await bitir();await q.addim(30000);
  assert.equal(q.oxu().out.length,0);
  assert.equal(q.axin.elanlar(now+30000).length,1);
  assert.equal(q.axin.elanlar(now+601000).length,0);
});
