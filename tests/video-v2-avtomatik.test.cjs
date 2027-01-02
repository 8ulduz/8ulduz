"use strict";
const test = require("node:test"), assert = require("node:assert/strict");
const fs = require("node:fs"), os = require("node:os"), path = require("node:path");
const v = n=>require("../.github/scripts/v2/"+n+".cjs");
const H=v("hal"), Q=v("qayda"), R=v("ritm"), B=v("boru"), W=v("hava");
const now=Date.parse("2026-12-15T16:45:00Z"), env={VIDEO_V2_CANLI:"1",VIDEO_SAHIB_BASLA:"2026-12-01T00:00:00Z"};
const vaxt = t=>new Date(t).toISOString();
const x={id:"tg-apa_az/55",nov:"tg",m:"xeber",title:"Bakıda sabah yağış yağacaq",publishedAt:vaxt(now-100000),url:"https://cdn4.telesco.pe/file/a.mp4"};
const az={...x,id:"tg-apa_az/56",title:"Gəncədə yeni körpü açıldı",publishedAt:vaxt(now-60000)};
function yer(t) {
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),"avto-"));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  return dir;
}
async function dovr(t,list,opt={}) {
  const state=opt.state||H.bos(), dir=yer(t), pay=[], bot=[];
  const h=await B.boru({state,dir,now:opt.now||now,env:{...env,...opt.env},log(){},
    fetch:async()=>{throw Error("xarici sorğu yoxdur");},topla:async()=>({namized:structuredClone(list),rss:opt.rss||[]}),
    siyaset:()=>"",eman:{istisnaVar:()=>false,blokSebebi:()=>""},tekrar:{silinibOxu:()=>[],silinibTekrar:()=>""},
    endir:async()=>({ok:true}), probe:()=>({duration:20,audio:false}),hash:()=>"hash-"+list[0].id,
    kadrlar:()=>["a","b"],hereket:()=>false,render:({out})=>{fs.writeFileSync(out,"real");return {ok:true};},
    sorgu:async prompt=>prompt.startsWith("Sən") ? {red:"",goruntu:opt.goruntu||"video",hava:opt.hava??W.proqnoz(list[0]),azXeber:opt.azXeber??true,basliq:opt.basliq||list[0].title} : {uygun:true},
    sonYoxla:async()=>"",tesdiq:async()=>{bot.push(true);return null;},
    paylas:async(file,sec,{yalniz,qebz})=>{
      pay.push({sec,yalniz});
      const nets=yalniz.filter(n=>n!=="tiktok");
      if (opt.qebz) for (const net of nets) await qebz(net,opt.qebz[net]);
      return nets.map(net=>({net}));
    }
  });
  return {h,state,pay,bot};
}
test("Yerli rejimdə təsdiqlənmiş kanal xarici hadisəyə icazə vermir, yerli qəbz 12 saata daxil olur",async t=>{
  const env={VIDEO_YERLI_XEBER:"1",VIDEO_META_REDAKSIYA:"1",VIDEO_AZ_BOLGU:"minimum"};
  const yerli={...az,source:"APA",kanal:"apa_az"};
  const Y=v("yerli-xeber");
  for(const x of [{...yerli,title:"İranın cənubunda partlayış olub"},
      {...yerli,title:"Telegram mobil tətbiqini yeniləyib"},yerli]) {
    const r=await dovr(t,[x],{env,azXeber:x!==yerli});
    assert.equal(r.pay.length,0);
    assert.equal(Y.hesab(r.state.posted,now).say,0);
  }
  t.mock.timers.enable({apis:["Date"],now});
  const r=await dovr(t,[yerli],{env,qebz:{instagram:"1234567",facebook:"9876543"}});
  assert.equal(r.pay.length,1);
  assert.equal(r.pay[0].sec.yerliXeber,true);
  assert.equal(Y.hesab(r.state.posted,now).say,1);
  assert.equal(Y.hesab(r.state.posted,now,"facebook").say,1);
});
test("20:45-də başqa proqnoz önbaxışa belə getmir, təzə AZ xəbəri birbaşa gedir", async t=>{
  assert.equal(W.vaxt({},now-1),false);
  assert.equal(W.vaxt({},now),true);
  assert.equal(W.vaxt({HAVA_VAXT:"21:30"},now),false);
  const {h,state,pay,bot}=await dovr(t,[az,x]);
  assert.equal(h.secildi,az.id);
  assert.deepEqual(bot,[]);
  assert.equal(pay.length,1);
  for(const net of ["facebook","instagram","youtube"]) {
    assert.ok(pay[0].yalniz.includes(net));
    assert.equal(R.hesab(state,net,now).az,1);
  }
  assert.ok(!pay[0].yalniz.includes("telegram"));
  assert.ok(!state.posted[0].proqnoz);
  assert.equal(W.tutulub(state,"2026-12-16",now),false);
  assert.equal(W.sabah(now+86400e3),"2026-12-17");
  for(const [sec,opt] of [[x,{}],[{...x,id:"tg-oxuaze/70",title:"Azərbaycanda sabah hava şəraiti dəyişəcək"},{}],[az,{hava:true}]]) {
    const r=await dovr(t,[sec],opt);
    assert.deepEqual(r.pay,[]);
    assert.deepEqual(r.bot,[]);
  }
});
test("Kənar Telegram videosu özünü proqnoz kimi göstərib günün yerini tuta bilmir",async()=>{
  const s=H.bos(), gun=W.sabah(now);
  const e={...x,id:"hava-"+gun,own:true,proqnoz:gun};
  const a=await H.rezerv(s,e,{env,now});
  assert.equal(a.ok,false);
  assert.match(a.sebeb,/proqnoz/);
  assert.deepEqual(s.posted,[]);
  assert.equal(W.tutulub(s,gun,now),false);
});
test("köhnə, bağlı, kart və xarici xəbər AZ proqnozu ola bilmir", async t=>{
  for(const [nam,opts] of [[x,{env:{HAVA_VIDEO:"0"}}],[x,{goruntu:"kart"}],
    [x,{rss:[{title:x.title,publishedAt:vaxt(now-601000)}]}],
    [{...x,title:"İstanbulda sabah hava şəraiti dəyişəcək",m:"hava"},{basliq:"İstanbulda sabah yağış yağacaq"}]]) {
    const r=await dovr(t,[nam],opts);
    assert.equal(r.pay.length,0);
    assert.equal(r.state.posted.length,0);
  }
  const s = {...x,sahib:true};
  assert.equal(W.proqnoz(s),false);
  assert.equal(W.proqnoz({...x,title:"Bakıda açıq havada çay süfrəsi"}),false);
});
test("öz tərcüməsi kadrın vaxtı və yazıldığı yerlə tanınır, əlavə yad yazı keçmir",async t=>{
  const yerim=yer(t), md=v("media"), son=v("son-kadr"), Y=v("yoxla");
  const subs=md.assYaz([{b:0,s:1,m:"Birinci cümlə."},{b:5,s:6,m:"Üçüncü kadr."}],path.join(yerim,"s.ass"));
  const redaksiya=son.ozYazimiz(az.title,subs,576,20);
  assert.equal(redaksiya.tercumeAltFaiz,30);
  assert.deepEqual(redaksiya.kadrlarda,["Birinci cümlə.","","Üçüncü kadr.","","",""]);
  const fayl=path.join(yerim,"k.jpg"); fs.writeFileSync(fayl,"kadr");
  const cavab=await Y.sorgu(Y.ORTUK_YOXLA,Array(6).fill(fayl),{redaksiya,gemini:async parts=>{
    assert.match(parts.at(-1).text,/tercumeAltFaiz/);
    return JSON.stringify({blok:true,yad:true,qaliq:[{tip:"loqo",box_2d:[5,5,40,60]}]});
  }});
  assert.equal(Y.temizSon(cavab),false);
});
test("İki səhnənin yeri qorunur, sahibin göndərişinə və hazır təsdiqə toxunulmur",()=>{
  const state=H.bos(), e={...env,KINO_VIDEO:"1",HAVA_VIDEO:"1"};
  const elave=pay=>state.posted.push({pay,t:now/1000-7200,nets:["facebook","instagram","youtube"]});
  elave("diger");
  assert.equal(R.teklifYeri(state,now,e),true);
  elave("diger");
  assert.equal(R.teklifYeri(state,now,e),false);
  assert.ok(R.plan(state,now,e,{tesdiqli:true}).diger.includes("instagram"));
  assert.ok(R.plan(state,now,e,{sahib:true}).sahib.includes("facebook"));
  state.kino=[{t:now/1000-7200}];
  assert.equal(R.teklifYeri(state,now,e),true);
  state.gozle=[{until:now+30000}];
  assert.equal(R.teklifYeri(state,now,e),false);
  for(let i=0;i<5;i++) elave("az");
  assert.equal(R.plan(state,now,e).xeberYer,false);
  const hava={id:"hava-"+W.sabah(now),m:"hava",publishedAt:vaxt(now)};
  assert.ok(R.plan(state,now,e,hava).az.includes("instagram"));
  elave("diger");
  elave("diger");
  assert.equal(R.plan(state,now,e).xeberYer,true);
});
