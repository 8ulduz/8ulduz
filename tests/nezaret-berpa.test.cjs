"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const N = require("../.github/scripts/paylasim-nezaret.cjs");
const VB = require("../.github/scripts/video-blok.cjs");

const now = Date.parse("2026-12-31T07:00:00Z"), deq = 60000;
const HASH = "a".repeat(64), MONTAJ = "b".repeat(64);
const ig = (id,n,title) => ({id,media_type:"VIDEO",timestamp:new Date(now+n*deq).toISOString(),
  caption:title,media_url:"https://example.invalid/"+id,permalink:"https://example.invalid/p/"+id});
const iz = () => ({h:Array(3).fill("1234567890abcdef"),boz:Array(3).fill(Buffer.alloc(72,17).toString("base64"))});
const fasile = d => d.bloklar.find(VB.videoFasilesi);

// Dörd xidmətin cavablarını yaddaşda saxla. Burada nə şəbəkəyə çıxılır,
// nə də real hesabın qəbzləri və ya blokları dəyişir.
function qur(bloklar=[]) {
  const st={d:{...VB.bos(),qv:N.QAYDA_V,bloklar},media:[ig("101",-25,"Bakı Metropolitenində yenilik"),ig("102",-5,"Şəhər mərkəzində yeni avtobuslar")],
    yaz:0,issues:[],hesab:"12345",iz};
  const env={GITHUB_ACTIONS:"true",GITHUB_REPOSITORY:"8ulduz/8ulduz",GH_TOKEN:"saxta",FB_PAGE_ID:"22",FB_PAGE_TOKEN:"sınaq",
    NEZARET_FACEBOOK:"0",NEZARET_KINO:"0",VIDEO_FASILE_DEQ:"0"};
  const cavab=(j,status=200)=>({ok:status===200,status,json:async()=>j});
  const fayl=m=>cavab({sha:"v"+st.yaz,content:Buffer.from(JSON.stringify(m)).toString("base64")});
  const f=async(u,o={})=>{
    if(u.includes("fields=access_token")) return cavab({instagram_business_account:{id:st.hesab}});
    if(u.includes("/media?")) return st.xeta ? cavab({error:{message:"limit",code:4}},429) : cavab({data:st.media});
    if(u.includes("/contents/dayan.json?")) return fayl(st.d);
    if(u.includes("/contents/.github/video-v2-hal.json?")) return fayl({posted:[
      {id:"tg-test/1",t:now/1000-60,nets:["instagram"],metaId:{instagram:"101"},hash:HASH,caprazIz:MONTAJ}
    ]});
    if(u.includes("/git/ref/heads/")) return cavab({});
    if(u.endsWith("/contents/dayan.json") && o.method==="PUT"){
      const body=JSON.parse(o.body);
      assert.equal(body.sha,"v"+st.yaz);
      st.d=JSON.parse(Buffer.from(body.content,"base64"));st.yaz++;
      return cavab({});
    }
    if(u.endsWith("/issues")){st.issues.push(JSON.parse(o.body));return cavab({html_url:"test"});}
    throw Error("naməlum sınaq sorğusu");
  };
  st.isle=(n,extra={})=>N.isle({env:{...env,...extra},f,now:now+n*deq,log(){},iz:st.iz,izOf:()=>null,trOf:()=>false});
  return st;
}

test("İki eyni video yalnız Instagram-ı saxlayır, təkrar ölçmədən sonra digər videolar üçün açılır",async()=>{
  const st=qur();
  const r=await st.isle(0);
  assert.equal(r.yeni.length,1);
  assert.equal(r.yeni[0].blok.tip,"fasile");
  assert.equal(VB.umumiBlok(st.d,now,true),"");
  assert.deepEqual(VB.fasileler(st.d,now),{instagram:now+15*deq});
  assert.match(st.issues[0].body,/yalnız həmin hesab/);
  assert.ok(!JSON.stringify(st.d).includes("sınaq"));
  await st.isle(14);
  assert.equal(st.yaz,1);
  assert.ok(VB.fasileler(st.d,now+40*deq).instagram>now+40*deq,"təkcə vaxtın keçməsi icazə vermir");
  await st.isle(15);
  assert.equal(fasile(st.d),undefined);
  assert.deepEqual(VB.fasileler(st.d,now+15*deq),{});
  assert.equal(st.d.gorulen["video:instagram:101:102"],now/1000);
  assert.equal(st.issues.length,1);
  for(const x of [{id:"101"},{id:"tg-test/1"},{hash:HASH},{temizIz:MONTAJ},{title:"BAKI METROPOLİTENİNDƏ YENİLİK!"},{title:st.media[1].caption}])
    assert.match(VB.blokSebebi(x,st.d,now+15*deq,{ayri:true}),/təkrar video/);
  assert.equal(VB.blokSebebi({title:"Yeni körpü açılır"},st.d,now+15*deq,{ayri:true}),"");
  await st.isle(20);
  assert.equal(st.issues.length,1);
  assert.equal(st.yaz,2,"eyni cüt təkrar blok yaratmır");
});

test("Natamam kadrlar, boş cavab, dəyişmiş hesab və müvəqqəti API xətası bərpa icazəsi vermir",async()=>{
  const st=qur();
  await st.isle(0);
  st.xeta=true;
  await st.isle(15);
  st.xeta=false;
  await st.isle(16,{NEZARET_INSTAGRAM:"0"});
  st.hesab="987";
  await st.isle(17);
  st.hesab="12345";
  const media=st.media;
  st.media=[];
  await st.isle(18);
  st.media=media;
  st.iz=()=>null;
  await st.isle(19);
  assert.equal(st.yaz,1);
  assert.ok(fasile(st.d));
  st.iz=iz;
  await st.isle(20,{NEZARET_QURU:"1"});
  assert.ok(fasile(st.d));
  await st.isle(21);
  assert.equal(fasile(st.d),undefined);
});

test("Təkrar cütün yalnız bir videosu və ya yalnız başqa video görünürsə hesab açılmır",async()=>{
  const st=qur(), ilk=st.media;
  await st.isle(0);
  st.media=ilk.slice(0,1);
  await st.isle(15);
  assert.ok(fasile(st.d));
  st.media=[ig("110",15,"Yeni material")];
  await st.isle(16);
  assert.ok(fasile(st.d));
  st.media=ilk;
  await st.isle(17);
  assert.equal(fasile(st.d),undefined);
});

test("Yenidən təkrar aşkarlananda minimum fasilə artır, digər bloklar yerində qalır",async()=>{
  const evvel=[
    {acar:"tam",tip:"tam",bitir:null},
    {acar:"kino:instagram",tip:"kino",sebeke:"instagram",bitir:null},
    {acar:"tezlik:instagram",tip:"fasile",sebeke:"instagram",bitir:now/1000+7200},
    {acar:"tezlik:youtube",tip:"fasile",sebeke:"youtube",bitir:now/1000+7200}
  ];
  const st=qur(evvel);
  const ikinci=st.media[1];
  // Hər iki video birinciyə bənzəyir, bir-birinə yox.
  st.iz=url=>({...iz(),boz:Array(3).fill(Buffer.alloc(72,url.endsWith("102")?120:url.endsWith("103")?60:90).toString("base64"))});
  await st.isle(0);
  st.media=[st.media[0],ig("103",14,"Rayonlarda yol təmiri")];
  await st.isle(15);
  assert.equal(fasile(st.d).yoxlaSonra,(now+75*deq)/1000);
  assert.equal(st.d.bloklar.filter(VB.videoFasilesi).length,1);
  await st.isle(74);
  assert.ok(fasile(st.d));
  await st.isle(75);
  assert.ok(fasile(st.d),"əvvəlki cütün üzvü çatmır");
  st.media.push(ikinci);
  await st.isle(76);
  assert.equal(fasile(st.d),undefined);
  assert.deepEqual(st.d.bloklar.slice(0,4),evvel);
  assert.deepEqual(VB.fasileler(st.d,now+75*deq),{instagram:now+120*deq,youtube:now+120*deq});
  st.media=[st.media[0],ig("104",76,"Futbolçular geri qayıtdılar")];
  await st.isle(77);
  assert.equal(fasile(st.d).yoxlaSonra,(now+257*deq)/1000);
});

test("Səhifə limiti və davam keçidi olan boş cavab tam yoxlama deyil",async()=>{
  for(const data of [[],[{t:now}]]){
    const f=async()=>({status:200,json:async()=>({data,paging:{next:"ikinci"}})});
    await assert.rejects(N.graphSiyahi(f,"birinci",m=>new Date(m.t).toISOString(),0,1),/yarımçıq/);
  }
});

test("Faylın olmaması yalnız ilk quraşdırmada boş siyahıdır, oxu xətası blokları açmır",async()=>{
  const yox=async()=>({status:404,ok:false}), env={GITHUB_ACTIONS:"true"};
  assert.deepEqual(await VB.oxuXam(env,yox),{d:VB.bos(),sha:""});
  await assert.rejects(VB.oxuXam(env,async u=>u.includes("/contents/")?yox():{status:200,ok:true}));
  assert.equal(await VB.oxuTez(env,{f:yox,log(){},ms:0}),null);
  const fayl=d=>({sha:"s",content:Buffer.from(JSON.stringify(d)).toString("base64")});
  for(const j of [{}, {content:"",sha:"s"}, fayl({}), fayl({...VB.bos(),bloklar:[null]}),fayl({...VB.bos(),bloklar:[{tip:"tam",bitir:"?"}]})]){
    const f=async()=>({ok:true,status:200,json:async()=>j});
    await assert.rejects(VB.oxuXam(env,f));
    assert.equal(await VB.oxuTez(env,{f,log(){},ms:0}),null);
  }
  assert.ok(VB.fasileler({bloklar:[{tip:"fasile",sebeke:"youtube",bitir:null}]},now).youtube>now);
});

test("Gecikən köhnə cavab yeni qadağanı silmir, müvəqqəti nasazlıqdan sonra tez oxunur",async()=>{
  VB._sifirla();
  const env={}, log=()=>{}, cavab=d=>({ok:true,json:async()=>({sha:"s",content:Buffer.from(JSON.stringify(d)).toString("base64")})});
  let burax;
  const gozle=VB.oxuTez(env,{now,log,f:()=>new Promise(r=>{burax=r;})});
  const blok={...VB.bos(),bloklar:[{tip:"tam",bitir:null}]};
  const yeni=await VB.oxuTez(env,{now:now+1,log,f:async()=>cavab(blok)});
  burax(cavab(VB.bos()));
  assert.deepEqual(await gozle,yeni);
  assert.deepEqual(await VB.oxuTez(env,{now:now+2,log,f:async()=>cavab(VB.bos())}),blok);
  assert.equal(await VB.oxuTez(env,{now:now+61000,log,f:async()=>({ok:false,status:503})}),null);
  assert.deepEqual(await VB.oxuTez(env,{now:now+73000,log,f:async()=>cavab(blok)}),blok);
  VB._sifirla();
});

test("Vaxtı eyni olan cütün sırası dəyişəndə təkrar siqnal yaranmır",async()=>{
  const st=qur();
  st.media[0].timestamp=st.media[1].timestamp;
  await st.isle(0);
  st.media.reverse();
  st.iz=()=>{throw Error("kadr alınmadı");};
  await st.isle(15);
  assert.ok(fasile(st.d));
  st.iz=iz;
  await st.isle(16);
  assert.equal(st.issues.length,1);
  assert.equal(fasile(st.d),undefined);
});

test("Meta seçimində nəzarətçi yalnız müvəqqəti oxu xətasında təkrar soruşulur",async()=>{
  for(const status of [503,408,403,429,404,200,0]){
    VB._sifirla();
    let n=0;
    const blok={...VB.bos(),bloklar:[{tip:"tam",bitir:null}]};
    const f=async()=>{
      n++;
      if(n===1){
        if(!status) throw new TypeError("offline");
        return {ok:status===200,status,json:async()=>({})};
      }
      return {ok:true,json:async()=>({sha:"ok",content:Buffer.from(JSON.stringify(blok)).toString("base64")})};
    };
    const d=await VB.oxuTez({}, {now,f,log(){},tekrar:true});
    const tekrar=[503,408,0].includes(status);
    assert.equal(n,tekrar?2:1);
    assert.deepEqual(d,tekrar?blok:null);
  }
  VB._sifirla();
});
