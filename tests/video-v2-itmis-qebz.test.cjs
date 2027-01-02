"use strict";
const test=require("node:test"), assert=require("node:assert/strict");
const v=name=>require("../.github/scripts/v2/"+name+".cjs");
const M=v("qebz-izle"), H=v("hal"), C=v("catdir"), Q=v("qayda");
const now=Date.parse("2026-12-31T09:00:00Z"), t=now/1000-480;
const env={VIDEO_V2_CANLI:"1",TELEGRAM_CHAT:"@sekkizulduz_az",FB_PAGE_TOKEN:"test",FB_PAGE_ID:"801",IG_USER_ID:"802"};
function qeyd(n="telegram",i=1) {
  return {id:"sahib-"+i,t,rezIz:"rez"+i,title:"Bakıda yeni məktəb binası istifadəyə verildi "+i,hash:"fayl"+i,
    pay:"sahib",proses:false,nets:[],cehdVaxt:{[n]:now-60000},hedefler:[n],bitdi:now-60000};
}
const page=(rows,ad="sekkizulduz_az")=>new Response('<div class="tgme_channel_info_header_username">@'+ad+'</div>'+
  rows.concat([{id:"1",at:now-3600e3}]).map(p=>'<div class="tgme_widget_message" data-post="'+ad+'/'+p.id+'">'+
    (p.forward?'<div class="tgme_widget_message_forwarded_from">forward</div>':'')+
    (p.sade?'':'<span class="message_video_duration">0:32</span>')+
    '<div class="tgme_widget_message_text">'+(p.title||"")+'</div><time datetime="'+new Date(p.at||now-290000).toISOString()+'"></time></div>').join(""));
const run=async (state,f,vaxt=now,ayar=env,log=()=>{})=>{
  M.izle(state,{env:ayar,now:vaxt,fetch:f,log});await C.bitir();
};
test("Üç Telegram, bir Facebook və bir Instagram cəhdi eyni dövrədə yalnız oxunur",async()=>{
  const s=H.bos(),calls=[],logs=[];
  const post=s.posted=["telegram","telegram","telegram","facebook","instagram"].map((n,i)=>qeyd(n,i+1));
  const meta=require("../.github/scripts/sosial-video.cjs"), tarix=new Date(now-100000).toISOString();
  const f=async(u,o)=>{
    calls.push([new URL(u).pathname,o.method]);
    if (u.startsWith("https://t.me/s/")) return page(post.slice(0,3).map((p,i)=>({id:String(11+i),title:p.title})));
    const key=new URL(u).pathname.split("/").at(-1);
    if (key==="801") return Response.json({id:"801",access_token:"test",instagram_business_account:{id:"802"}});
    if (key==="media") return Response.json({data:[{id:"501",media_type:"VIDEO",media_product_type:"REELS",timestamp:tarix,
      caption:meta.igText(v("paylas").metaOf(post[4]))}]});
    return Response.json({data:[{id:"502",title:post[3].title,description:meta.fbText(v("paylas").metaOf(post[3])),
      status:{video_status:"ready",publishing_phase:{status:"complete"}},created_time:tarix}]});
  };
  M.izle(s,{env,fetch:f,now,log:l=>logs.push(l)});
  await run(s,f);
  assert.deepEqual(post.map(p=>p.nets),[["telegram"],["telegram"],["telegram"],["facebook"],["instagram"]]);
  assert.equal(post[0].dercId.telegram,"11");assert.equal(post[0].metaId,undefined);
  assert.equal(post[4].metaId.instagram,"501");
  assert.equal(post[0].vaxt.telegram,now-290000);
  assert.ok(calls.every(c=>c[1]==="GET"));
  assert.equal(calls.filter(c=>c[0].startsWith("/s/")).length,1);
  assert.equal(logs.length,3);
  const say=calls.length;
  await run(s,f,now+720000);
  assert.equal(calls.length,say);
  assert.equal(post[4].qebzYoxla.instagram.hal,"tapildi");
});
test("Yanlış başlıq, başqa kanal, forward, iki uyğunluq və görünməyən video təkrar icazəsi yaratmır",async()=>{
  for (const nov of ["yox","fərqli","başqa","yönləndirmə","iki","mətn","əvvəl","iki rezerv","başqa qəbz","iz","əlaqə"]) {
    const s=H.bos(),p=qeyd(),logs=[];
    s.posted=[p];
    if(nov==="iki rezerv") s.posted.push({...qeyd("telegram",2),title:p.title});
    if(nov==="başqa qəbz") s.posted.push({...qeyd("telegram",2),nets:["telegram"],dercId:{telegram:"11"}});
    if(nov==="iz") p.qebzIz={telegram:"x"};
    const f=async()=>{
      if(nov==="əlaqə") throw Error("test-secret");
      const row={id:"11",title:p.title+(nov==="fərqli"?"!":""),at:nov==="əvvəl"?t*1000-1000:now-100000,
        forward:nov==="yönləndirmə",sade:nov==="mətn"};
      return page(nov==="yox"?[]:nov==="iki"?[row,{...row,id:"12"}]:[row],nov==="başqa"?"bashqa_kanal":undefined);
    };
    await run(s,f,now,env,l=>logs.push(l));
    assert.deepEqual(p.nets,[],nov);
    assert.equal(p.cehdVaxt.telegram,now-60000);
    assert.ok(!Q.dercsiz(p,"telegram"));
    assert.ok(p.qebzYoxla.telegram.hal!=="tapildi");
    assert.equal(M.vaxtidir(p,"telegram",now+100000),false);
    assert.equal(M.vaxtidir(p,"telegram",now+180000),true);
    assert.doesNotMatch(logs.join(" "),/secret|məktəb/);
  }
});
test("Təsdiqi gecikən cəhd digər hesabdakı uğuru və vaxtı dəyişmir",async()=>{
  const s=H.bos(),p=qeyd();
  p.nets=["facebook"];p.vaxt={facebook:now-320000};
  s.posted=[p];
  await run(s,async()=>page([]));
  await run(s,async()=>page([{id:"37",title:p.title}]),now+180000);
  assert.equal(p.qebzYoxla.telegram.say,2);
  assert.deepEqual(p.nets,["facebook","telegram"]);
  assert.equal(p.vaxt.facebook,now-320000);
});
test("Telegram-da böyük medianın ayrıca təsdiqi eyni post, vaxt və mətn üçündür",async()=>{
  const s=H.bos(),p=qeyd(),at=now-270000;
  s.posted=[p];
  for(const id of ["22","23"]){
    const d=await M.oxu("telegram",{env,state:s,now,since:t*1000,fetch:async()=>page([{id:"22",title:p.title,sade:true,at}]),
      metadata:async()=>({id,t:at,text:p.title})});
    assert.equal(!!d.rows[0].namelum,id!=="22");
  }
});
function araliq(nov) {
  const p=qeyd(),q=qeyd("telegram",2);
  q.nets=["telegram"]; q.vaxt={telegram:now-260000};
  const state={...H.bos(),posted:[p,q]}, yoxla=now+3600000;
  const list=[
    {id:"30",at:now-600000,title:"Əvvəlki elan"},
    {id:"31",at:now-290000,title:q.title},
    {id:"32",at:now-200000,title:"Başqa adi elan",sade:true},
    {id:"33",at:now+1800000,title:"Sonrakı xəbər"}
  ];
  if(nov==="boşluq") list.splice(2,1);
  if(nov==="mətnsiz") list[1].title="";
  if(nov==="vaxt") list[1].at=now-150000;
  if(nov==="təkrar") list[1].title=p.title;
  if(nov==="forward") list[1].forward=true;
  if(nov==="son yoxdur") list.pop();
  if(nov==="qəbzsiz") state.posted=[p];
  if(nov==="eyni fayl") q.hash=p.hash;
  if(nov==="başqa nömrə") q.dercId={telegram:"90"};
  const fetch=async()=>{
    let html=await page(list).text();
    if(nov==="gizli video") html=html.replace("Başqa adi elan",'<span class="tgme_widget_message_video_player"></span>Başqa adi elan');
    if(nov==="düzəliş") html=html.replace("Başqa adi elan","Başqa adi elan <i>edited</i>");
    return new Response(html);
  };
  return {p,q,state,yoxla,fetch};
}
test("İki ayrı tam taramada tapılmayan kanal videosu qəbzsiz bağlanır, yeni dərcə açılmır",async()=>{
  const {p,state,yoxla,fetch}=araliq();
  const cehd=p.cehdVaxt.telegram;
  p.qebzYoxla={telegram:{hal:"tapilmadi",cehd,t:yoxla-200000,say:11}};
  await run(state,fetch,yoxla);
  assert.equal(p.qebzYoxla.telegram.hal,"tapilmadi");
  assert.match(p.qebzYoxla.telegram.araliq,/^[0-9a-f]{64}$/);
  assert.equal(M.vaxtidir(p,"telegram",yoxla+179999),false);
  const s=H.birlesdir(H.bos(),structuredClone(state));
  await run(s,fetch,yoxla+180000);
  const yeni=s.posted.find(q=>q.id===p.id);
  assert.equal(yeni.qebzYoxla.telegram.hal,"kanalda_yox");
  assert.deepEqual(yeni.nets,[]);
  assert.equal(yeni.cehdVaxt.telegram,cehd);
  assert.equal(Q.dercsiz(yeni,"telegram"),false);
  assert.equal(M.vaxtidir(yeni,"telegram",yoxla+3600000),false);
  const g={id:p.id,rezT:t,tekrar:["telegram"],cehd:0};
  assert.deepEqual((await H.sahibCehd(s,g,{...p,sahib:true},{env,now:yoxla+180000})).yalniz,[]);
});
test("YouTube limitdən sonra gec dərc ediləndə Telegramın öz cəhd aralığı qalır",async()=>{
  for (const mode of ["köhnə", "iki baxış arası", "qəbzsiz"]) {
    const {p,state,yoxla,fetch}=araliq();
    if (mode==="iki baxış arası") await run(state,fetch,yoxla);
    else p.qebzYoxla={telegram:{hal:"tapilmadi",cehd:p.cehdVaxt.telegram,say:13,t:yoxla,kanalBaxisi:true}};
    p.bitdi=yoxla+1000;
    p.cehdVaxt.youtube=yoxla+500;
    if (mode!=="qəbzsiz") {
      p.nets=["youtube"];
      p.vaxt={youtube:p.bitdi};
    }
    assert.equal(M.vaxtidir(p,"telegram",yoxla+179999),false);
    if (mode==="qəbzsiz") {
      await run(state,fetch,yoxla+1800000);
      assert.equal(p.qebzYoxla.telegram.araliq,undefined);
      continue;
    }
    await run(state,fetch,yoxla+180000);
    if (mode==="köhnə") {
      assert.ok(p.qebzYoxla.telegram.araliq);
      await run(state,fetch,yoxla+360000);
    }
    assert.equal(p.qebzYoxla.telegram.hal,"kanalda_yox");
    assert.deepEqual(p.nets,["youtube"]);
    assert.equal(p.vaxt.youtube,p.bitdi);
    assert.equal(Q.dercsiz(p,"telegram"),false);
  }
});
test("Telegram tarixçəsində boşluq, dəyişmiş post və adsız media yekun mənfi nəticə vermir",async()=>{
  for(const nov of ["boşluq","mətnsiz","vaxt","forward","son yoxdur","qəbzsiz","eyni fayl","başqa nömrə","gizli video","düzəliş"]){
    const {p,state,yoxla,fetch}=araliq(nov);
    await run(state,fetch,yoxla);
    await run(state,fetch,yoxla+180000);
    assert.equal(p.qebzYoxla.telegram.araliq,undefined,nov);
    assert.notEqual(p.qebzYoxla.telegram.hal,"kanalda_yox",nov);
    assert.deepEqual(p.nets,[],nov);
  }
});
test("İkinci oxunuşda dəqiq video tapılarsa mənfi nəticə qəbzi əvəz etmir",async()=>{
  const {p,state,yoxla,fetch}=araliq();
  await run(state,fetch,yoxla);
  assert.ok(p.qebzYoxla.telegram.araliq);
  await run(state,araliq("təkrar").fetch,yoxla+180000);
  assert.equal(p.qebzYoxla.telegram.hal,"tapildi");
  assert.deepEqual(p.nets,["telegram"]);
});
test("Davam edən, imtina edilən, köhnə və təsdiqlənmiş göndərişlər oxunmur",async()=>{
  for(const z of [{proses:true},{nets:["telegram"]},{derceCatmadi:{telegram:now-60000}},{t:t-86400},{hash:""}])
    assert.equal(M.vaxtidir({...qeyd(),...z},"telegram",now),false);
  let say=0;
  await run({...H.bos(),posted:[qeyd()]},async()=>{say++;},now,{...env,VIDEO_V2_CANLI:"0"});
  assert.equal(say,0);
});
test("Jurnalın yeni nüsxəsi və başqa işçinin kilidi köhnə qəbzi qəbul etmir",async()=>{
  for (const variant of ["düz","başqa iş","başqa cəhd","yeni qəbz","fayl","yazı xətası"]) {
    const p=qeyd(),s={...H.bos(),posted:[p],kilid:{run:"7",t:now}},remote=structuredClone(s);
    if(variant==="başqa iş") remote.kilid.run="8";
    if(variant==="başqa cəhd") remote.posted[0].cehdVaxt.telegram=now;
    if(variant==="yeni qəbz") remote.posted[0].nets=["telegram"];
    if(variant==="fayl") remote.posted[0].hash="yeni";
    const yaz=[];
    await run(s,async(url,o)=>{
      if(url.startsWith("https://t.me/")) return page([{id:"15",title:p.title}]);
      if(o.method==="PUT"){
        const body=JSON.parse(o.body);
        yaz.push(body);
        return {status:variant==="yazı xətası"?503:200};
      }
      return Response.json({sha:"abc",content:Buffer.from(JSON.stringify(remote)).toString("base64")});
    },now,{...env,GITHUB_ACTIONS:"true",GITHUB_TOKEN:"test",GITHUB_RUN_ID:"7"});
    assert.equal(yaz.length,["düz","yazı xətası"].includes(variant)?1:0,variant);
    assert.equal(p.nets.length,variant==="düz"?1:0,variant);
    if(variant==="düz"){
      assert.equal(yaz[0].sha,"abc");
      assert.equal(JSON.parse(Buffer.from(yaz[0].content,"base64")).posted[0].dercId.telegram,"15");
    }
  }
});
test("Eyni imzalı növbə belə naməlum cəhdi ikinci dəfə aça bilmir",async()=>{
  for(const n of ["telegram","facebook","instagram","youtube"]) {
    const p=qeyd(n),state={...H.bos(),posted:[p]};
    const g={id:p.id,rezT:t,tekrar:[n],cehd:0};
    const r=await H.sahibCehd(state,g,{...p,sahib:true},{env,now});
    assert.deepEqual(r.yalniz,[]);
    assert.equal(p.cehdVaxt[n],now-60000);
  }
});
test("80 qeyddən sonra da yeni rezervin cavabsız cəhdi və yoxlanılan köhnə cəhd açılmır",async()=>{
  for (const n of ["telegram","facebook","instagram","youtube"]) {
    for (const nov of ["rezerv","yoxlama","köhnə rədd"]) {
      const p=qeyd(n);
      delete p.hedefler;
      p.sahibCehd=1;
      if (nov!=="rezerv") delete p.rezIz;
      if (nov==="yoxlama") p.qebzYoxla={[n]:{t:now,hal:"tapilmadi"}};
      if (nov==="köhnə rədd") p.derceCatmadi={[n]:now-90000};
      const state={...H.bos(),posted:[p]},remote={posted:[],evvel:[p]};
      let yaz=0;
      const f=async(u,o)=>{
        if(o.method==="PUT") yaz++;
        return Response.json({sha:"s",content:Buffer.from(JSON.stringify(remote)).toString("base64")});
      };
      const g={id:p.id,rezT:t,tekrar:[n],cehd:1};
      const r=await H.sahibCehd(state,g,{...p,sahib:true},{env:{...env,GITHUB_ACTIONS:"true",GITHUB_TOKEN:"test"},now,f});
      assert.deepEqual(r.yalniz,[]);
      assert.equal(yaz,0);
    }
  }
});
test("YouTube qəbzi yalnız öz kanalının ictimai, hazır videosu ilə bərpa olunur",async()=>{
  for (const status of ["public","unlisted","foreign","dur"]) {
    const p=qeyd("youtube"),s={...H.bos(),posted:[p]},calls=[];
    if(status==="dur") s.fasileSon={youtube:now+10000};
    const id="a1234567890",historical=new Date(now-90000).toISOString();
    const f=async(u,o)=>{
      calls.push([u,o.method]);
      if(u.includes("/token")) return Response.json({access_token:"test"});
      if(u.includes("/channels?")) return Response.json({items:[{id:"a",contentDetails:{relatedPlaylists:{uploads:"up"}}}]});
      if(u.includes("/playlistItems?")) return Response.json({items:[{snippet:{resourceId:{videoId:id},publishedAt:historical}}]});
      return Response.json({items:[{id,status:{privacyStatus:status==="unlisted"?status:"public",uploadStatus:"processed"},
        snippet:{title:p.title,channelId:status==="foreign"?"b":"a",publishedAt:historical}}]});
    };
    await run(s,f,now,{...env,YOUTUBE_REFRESH_TOKEN:"test"});
    assert.equal(p.dercId?.youtube,status==="public"?id:undefined);
    assert.equal(calls.length,status==="dur"?0:4);
    assert.ok(!calls.some(x=>x[0].includes("/upload/")));
  }
});

test("Sahibin qısa başlığının kanal yazısı və qəbz izi eynidir",()=>{
  const x={sahib:true,title:"Bəhreyn",text:"Mənbənin xam mətni yazıya düşməməlidir"};
  assert.equal(v("kanal").kanalYazisi(x),x.title);
  assert.equal(M.izler(x).telegram,require("node:crypto").createHash("sha256").update(x.title).digest("hex"));
  assert.equal(v("kanal").kanalYazisi({...x,sahib:false}),"");
  assert.equal(v("kanal").kanalYazisi({...x,title:"Son dəqiqə"}),"");
});
test("Qısa başlıqda yalnız tam iki baxış və ayrı media nömrələri mənfi nəticə verir",async()=>{
  for (const nov of ["tam","boşluq","mətnsiz","təxmin","eyni ad","gizli video"]) {
    const {p,q,state,yoxla,fetch}=araliq(nov);
    p.title="Bəhreyn";
    if(nov!=="təxmin") q.dercId={telegram:"31"};
    const oxu=async()=>new Response((await (await fetch()).text()).replace("Başqa adi elan",nov==="eyni ad"?"BƏHREYN!":"Başqa elan"));
    await run(state,oxu,yoxla);
    assert.equal(p.qebzYoxla.telegram.hal,"tapilmadi",nov);
    await run(state,oxu,yoxla+180000);
    assert.equal(p.qebzYoxla.telegram.hal==="kanalda_yox",nov==="tam",nov);
    assert.deepEqual(p.nets,[]);
    assert.equal(Q.dercsiz(p,"telegram"),false);
  }
});
