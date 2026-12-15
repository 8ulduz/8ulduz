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
    sorgu:async prompt=>prompt.startsWith("Sən") ? {red:"",goruntu:opt.goruntu||"video",hava:true,azXeber:true,basliq:opt.basliq||x.title} : {uygun:true},
    sonYoxla:async()=>"",tesdiq:async()=>{bot.push(true);return null;},
    paylas:async(file,sec,{yalniz})=>{pay.push({sec,yalniz});return yalniz.filter(n=>n!=="tiktok").map(net=>({net}));}
  });
  return {h,state,pay,bot};
}
test("20:45-dən ilk açıq yerə real yerli proqnoz, AZ payı və birbaşa dərc", async t=>{
  assert.equal(W.vaxt({},now-1),false);
  assert.equal(W.vaxt({},now),true);
  assert.equal(W.vaxt({HAVA_VAXT:"21:30"},now),false);
  const {h,state,pay,bot}=await dovr(t,[az,x]);
  assert.equal(h.secildi,x.id);
  assert.deepEqual(bot,[]);
  assert.equal(pay.length,1);
  for(const net of ["facebook","instagram","youtube"]) {
    assert.ok(pay[0].yalniz.includes(net));
    assert.equal(R.hesab(state,net,now).az,1);
  }
  assert.ok(!pay[0].yalniz.includes("telegram"));
  assert.equal(state.posted[0].proqnoz,"2026-12-16");
  assert.equal(W.tutulub(state,"2026-12-16",now),true);
  assert.equal(W.sabah({...x,publishedAt:vaxt(now+86400e3)}),"2026-12-17");
  assert.equal((await dovr(t,[{...x,id:"tg-oxuaze/70",title:"Azərbaycanda sabah hava şəraiti dəyişəcək"}],{state})).pay.length,0);
});
test("gün yalnız proqnoz qəbzi ilə bağlanır, paralel rezerv qorunur",async()=>{
  const s=H.bos(), gun=W.sabah(x);
  const e={...x,proqnoz:gun};
  const a=await H.rezerv(s,e,{env,now});
  assert.equal(a.ok,true);
  const b=await H.rezerv(s,{...e,id:"digər",title:"Gəncədə külək əsəcək"},{env,now});
  assert.equal(b.ok,false);
  assert.match(b.sebeb,/proqnoz/);
  await H.bitir(s,e,now,["tiktok"],env);
  assert.equal(W.tutulub(s,gun,now),false);
  H.qeydPost(s,e,now,["instagram"]);
  assert.equal(W.tutulub(H.birlesdir(H.bos(),s),gun,now),true);
});
test("köhnə, bağlı, kart və xarici xəbər AZ proqnozu ola bilmir", async t=>{
  for(const [nam,opts] of [[x,{env:{HAVA_VIDEO:"0"}}],[x,{goruntu:"kart"}],
    [x,{rss:[{title:x.title,publishedAt:vaxt(now-241000)}]}],
    [{...x,title:"İstanbulda sabah hava şəraiti dəyişəcək",m:"hava"},{basliq:"İstanbulda sabah yağış yağacaq"}]]) {
    const r=await dovr(t,[nam],opts);
    assert.equal(r.pay.length,0);
    assert.equal(r.state.posted.length,0);
  }
  const s = {...x,sahib:true};
  assert.equal(W.sirala([s,x],H.bos(),env,now)[0],s);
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
