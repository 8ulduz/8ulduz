"use strict";
const test = require("node:test"), assert = require("node:assert/strict");
const fs = require("node:fs"), path = require("node:path"), os = require("node:os");
const v2 = n => require("../.github/scripts/v2/"+n+".cjs");
const H = v2("hal"), S = v2("sahib"), B = v2("boru"), N = v2("novbe"), T = v2("tesdiq"), Q = v2("qayda");
const now = Date.parse("2026-12-15T11:08:00Z");
const title = "Telefon ekranının qatlanma sınağı";
const owner = {id:"2345678911",nov:"sahib",sahib:true,sahibBot:1,m:"maraqli",url:"https://video.twimg.com/clip.mp4",
  link:"https://x.com/test/status/2345678911",title,text:title,gelib:new Date(now-2e3).toISOString(),publishedAt:"2026-12-01T06:00:00Z"};
const sha = "a".repeat(64);
function hazir(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(),"sahib-emr-"));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const env = {VIDEO_V2_CANLI:"1",VIDEO_SAHIB_BASLA:"2026-12-14T00:00:00Z",TIKTOK:"0",VIDEO_TEHLUKESIZLIK:path.join(dir,"red.json")};
  fs.writeFileSync(env.VIDEO_TEHLUKESIZLIK, JSON.stringify({sahib:[{id:owner.id,link:owner.link,sha256:sha,basliq:title}]}));
  const state = H.bos(), posts=[], log=[], mesaj=[];
  H.qeydEmn(state,owner.id,"süni görüntü","ai",now-3600000);
  state.baxildi = {[owner.id]:now+86400e3};
  let renders=0;
  async function run(x,hash=sha,red="ai") {
    return B.boru({env,state,dir,root:dir,now,log:s=>log.push(s),
      topla:async()=>({namized:[{...x}],rss:[]}),siyaset:()=>"",
      fetch:async()=>{throw Error("offlayn");},
      endir:async()=>({ok:true}),probe:()=>({duration:29,audio:false}),hash:()=>hash,kadrlar:()=>["kadr"],
      hereket:()=>false, sorgu:async prompt=>prompt.startsWith("Sən")?
       {red,sebeb:"sınaq",basliq:x.id===owner.id?"Sahibin göndərdiyi video":title,tesvir:title,kino:false,ortuk:[]}:{uygun:true,tesvir:title},
      render:({out,title:basliq})=>{renders++;assert.equal(basliq,title);fs.writeFileSync(out,"Brendli montaj");return {ok:true};},
      sonYoxla:async()=>"",tesdiq:async()=>assert.fail("birbaşa əmrdə təsdiq yoxdur"),
      paylas:async(file,s,d)=>{assert.ok(s.blokYoxlanib);assert.equal(fs.readFileSync(file,"utf8"),"Brendli montaj");
        posts.push(d.yalniz);return d.yalniz.map(net=>({net,id:"1"}));},
      bildir:async(e,m)=>{mesaj.push(m);return true;}});
  }
  return {run,log,posts,mesaj,env,state,dir,renders:()=>renders};
}
test("keçid əmri yalnız təsdiqlənmiş sahibin həmin faylına aiddir, redaksiya rəddi silinmir",async t=>{
  const c=hazir(t);
  await c.run(owner);
  assert.deepEqual(c.posts,[["facebook","instagram","youtube","telegram"]],c.log.join("\n"));
  assert.equal(c.state.emn[owner.id].red,"ai");
  assert.equal(c.state.posted[0].pay,"sahib");
  assert.equal(c.state.sahibBitdi.includes(owner.id),true);
  await c.run(owner);
  assert.equal(c.renders(),1);
  assert.equal(c.posts.length,1);
  assert.equal(S.birbasa({...owner,sahib:false,hash:sha},c.env),false);
  assert.equal(S.birbasa({...owner,link:owner.link+"x",hash:sha},c.env),false);
  const d=hazir(t);
  await d.run(owner,"b".repeat(64));
  assert.equal(d.renders(),0);
  assert.equal(d.posts.length,0);
  assert.match(d.log.join("\n"),/fayl dəyişib/);
});
test("imzalı birbaşa əmr redaksiya seçimindən üstündür, avtomatik və saxta əmr istisna almır",async t=>{
  for (const imza of [true,false]) {
    const c=hazir(t), x={...owner,id:"999111222",link:"https://x.com/test/status/999111222",_sahibImzali:imza};
    H.qeydEmn(c.state,x.id,"süni görüntü","ai",now-20000);
    await c.run(x);
    await c.run(x);
    assert.equal(c.posts.length,imza?1:0,c.log.join("\n"));
    assert.equal(c.mesaj.length,imza?0:1);
    if (!imza) assert.match(c.mesaj[0], /İstisna istəsəniz, bildirin\./);
    assert.equal(S.birbasa({...x,sahib:false},c.env),false);
  }
  const c=hazir(t);
  await c.run({...owner,_sahibImzali:true},sha,"usaq");
  assert.equal(c.posts.length,0);
  assert.equal(c.state.emn[owner.id].red,"usaq");
  assert.equal(S.yoxlama({...owner,_sahibImzali:true},c.state,c.env).emn[owner.id].red,"usaq");
});
test("təsdiq növbəsinin izi emaldan və mənbə adından asılı deyil, sahib öz göndərişini bir dəfə verir",t=>{
  const c=hazir(t), env={TELEGRAM_BOT_TOKEN:"33:test"};
  const file=path.join(c.dir,"montaj.mp4");
  fs.writeFileSync(file,"hazır montaj");
  const x={id:"tg-kanal/123",hash:sha,title};
  const g=N.paket(c.state,env,c.dir,file,x,17,now);
  assert.equal(T.gozleyen(c.state,now+200000,{id:"ig-44",title}),g);
  assert.ok(!JSON.stringify(g).includes(title));
  N.sahibUstun(c.state,{...owner,hash:"b".repeat(64)},env,c.dir);
  assert.equal(c.state.gozle.length,1);
  assert.equal(T.gozleyen(c.state,now,owner),null);
  N.sahibUstun(c.state,{...owner,hash:sha},env,c.dir);
  assert.equal(c.state.gozle.length,0);
  H.qeydPost(c.state,{...owner,_avtoId:x.id},now,["facebook"]);
  assert.equal(Q.tekrar(x,c.state,now+5*3600e3),"eyni video");
});
test("kino və tamaşanın altı saatlıq arası Bakı gecə yarısında sıfırlanmır",()=>{
  const t=Date.parse("2026-12-15T20:05:00Z"), state={kino:[{t:(t-600000)/1000}]};
  assert.match(Q.kinoYeri(state,t),/6 saat/);
  assert.equal(Q.kinoYeri(state,t+6*3600e3),"");
});

test("Son yoxlama alınmasa hazır video saxlanır, dəyişmiş fayl və ya başlıq yenidən montaj olunur",async t=>{
  const {dir,env,state}=hazir(t);
  const out=path.join(dir,"video.mp4");
  let say=0,yoxla=0;
  const opts={hazirla:true,endir:async()=>({ok:true}),probe:()=>({duration:30,audio:false}),hash:()=>sha,
    kadrlar:()=>["kadr"],sorgu:async prompt=>{
      assert.ok(prompt.startsWith("Sən"));
      return {red:"ai",ortuk:[],yazilar:[],basliq:title};
    },
    render:({title,out,sahib,teze})=>{assert.equal(sahib,true);assert.equal(teze,false);say++;fs.writeFileSync(out,title);return {ok:true};},
    sonYoxla:async()=>++yoxla===1?"mənbə örtüyü yoxlanmadı":""};
  const run=()=>B.emal({...owner},{dir,env,state,now,canli:true,log(){},opts,hesabat:{red:[]},VE:require("../.github/scripts/video-eman.cjs")});
  assert.equal((await run()).ok,false);
  assert.ok((await run()).hazir.sec.blokYoxlanib);
  assert.equal(say,1);assert.equal(yoxla,2);
  fs.writeFileSync(out,"dəyişmiş nüsxə");
  assert.ok((await run()).ok);assert.equal(say,2);
  const j=JSON.parse(fs.readFileSync(env.VIDEO_TEHLUKESIZLIK));
  j.sahib[0].basliq="Ekran qatlanma sınağından keçdi";
  fs.writeFileSync(env.VIDEO_TEHLUKESIZLIK,JSON.stringify(j));
  assert.equal((await run()).hazir.sec.title,j.sahib[0].basliq);
  assert.equal(say,3);assert.equal(yoxla,4);
  assert.equal(state.posted.length,0);
});

test("Ölçülmüş sahələr yalnız SHA-256 ilə yoxlanmış sahib faylına aiddir, təhlükəsizlik və son yoxlama qalır", async t=>{
  const {dir,env,state}=hazir(t);
  const cfg=JSON.parse(fs.readFileSync(env.VIDEO_TEHLUKESIZLIK));
  cfg.sahib[0].saheler={ortuk:[],yazilar:[[0,0,1,1]]};
  fs.writeFileSync(env.VIDEO_TEHLUKESIZLIK,JSON.stringify(cfg));
  let red="ai", final=0,hash=sha;
  const opts={hazirla:true,endir:async()=>({ok:true}),probe:()=>({duration:30,audio:false}),hash:()=>hash,
    kadrlar:()=>["kadr"],sorgu:async()=>({red,ortuk:[{tip:"zolaq",box_2d:[500,0,450,1000]}]}),
    render:({out,ortuk,yazilar})=>{
      assert.deepEqual(ortuk,[]);assert.deepEqual(yazilar,[[0,0,1,1]]);
      fs.writeFileSync(out,"test");return {ok:true};
    },sonYoxla:async()=>++final===1?"mənbənin loqosu qalıb":""};
  const run=()=>B.emal({...owner},{dir,env,state,now,canli:true,log(){},opts,hesabat:{red:[]},VE:require("../.github/scripts/video-eman.cjs")});
  assert.equal((await run()).ok,false);
  assert.equal((await run()).ok,true);
  hash="b".repeat(64);assert.equal((await run()).ok,false);
  hash=sha;red="usaq";assert.equal((await run()).ok,false);
  assert.equal(final,2);
});

test("Cavabsız son xidmət yalnız yoxlanmış təmiz orijinalı, eyni başlığı və altı brendli kadrı tanıyır",async t=>{
  const {dir,env}=hazir(t), file=path.join(dir,"source"), Son=v2("son-kadr");
  fs.writeFileSync(file,"original");
  const hash=v2("media").hash(file);
  const cfg=JSON.parse(fs.readFileSync(env.VIDEO_TEHLUKESIZLIK));
  Object.assign(cfg.sahib[0],{sha256:hash,saheler:{temiz:true,ortuk:[],yazilar:[[0,0,1,1]]}});
  fs.writeFileSync(env.VIDEO_TEHLUKESIZLIK,JSON.stringify(cfg));
  const menbe={file,sec:{...owner,hash}};
  const yoxla=(q=null,n=6,logo=true,m=menbe)=>Son.yoxla("out",{env,menbe:m,
    opts:{kadrlar:()=>Array(n).fill("kadr"),bloklarVar:()=>logo,sorgu:async()=>q}});
  assert.equal(await yoxla(),"");
  for(const q of [{yad:true,blok:true},{yad:false,blok:false},{}, {blok:true}])assert.ok(await yoxla(q));
  assert.ok(await yoxla(null,5));assert.ok(await yoxla(null,6,false));
  assert.ok(await yoxla(null,6,true,null));
  assert.ok(await yoxla(null,6,true,{file,sec:{...menbe.sec,sahib:false}}));
  assert.ok(await yoxla(null,6,true,{file,sec:{...menbe.sec,title:"Başqa başlıq"}}));
  fs.writeFileSync(file,"changed");
  assert.ok(await yoxla());
});

test("Son yoxlamada aşkarlanan kanal nişanı orijinaldan silinir, təmiz montaj yenidən yoxlanır",async t=>{
  const {dir,env,state}=hazir(t), Y=v2("yoxla"), Son=v2("son-kadr");
  const marks=[],files=[];
  let son=0;
  const opts={hazirla:true,endir:async()=>({ok:true}),probe:()=>({duration:30,audio:false}),hash:()=>sha,
    kadrlar:()=>Array(6).fill("kadr"),bloklarVar:()=>true,
    sorgu:async p=>{
      if (p!==Y.ORTUK_YOXLA) return {red:"ai",ortuk:[],yazilar:[]};
      // Hətta yad=false cavabı ilə yanaşı dolu qalıq siyahısı alınırsa düzəlt.
      return ++son===1?{yad:false,blok:true,qaliq:[{tip:"kanal_adi",box_2d:[500,100,515,900]}]}:{yad:false,blok:true,qaliq:[]};
    },
    render:({out,file,ortuk})=>{
      files.push(file);marks.push(ortuk);
      fs.writeFileSync(out,ortuk.length?"təmiz":"qalıq");
      return {ok:true,cevirme:{sx:1080,sy:600,dx:0,dy:720}};
    }};
  const run=()=>B.emal({...owner},{dir,env,state,now,canli:true,log(){},opts,hesabat:{red:[]},VE:require("../.github/scripts/video-eman.cjs")});
  const r=await run();
  assert.equal(r.ok,true,r.sebeb);
  assert.equal(files.length,2);assert.equal(files[0],files[1]);assert.notEqual(files[0],r.hazir.out);
  assert.deepEqual(marks[0],[]);assert.equal(marks[1].length,1);
  const [x,y,w,h]=marks[1][0];
  assert.ok(y<.4 && y>.38 && y+h>.448 && x<.1 && x+w>.9);
  assert.equal(son,2);
  assert.equal(Son.temiz(r.hazir.sec,r.hazir.out),true);
  fs.appendFileSync(r.hazir.out,"dəyişdi");
  assert.equal(Son.temiz(r.hazir.sec,r.hazir.out),false);
  assert.equal(state.posted.length,0);
});
