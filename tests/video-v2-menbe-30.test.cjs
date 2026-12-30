"use strict";
const test=require("node:test"), assert=require("node:assert/strict");
const path=require("node:path"), root=path.resolve(__dirname,"..");
const A=require("../.github/scripts/v2/yerli-axin.cjs");
const M=require("../.github/scripts/v2/menbe.cjs");
const Q=require("../.github/scripts/v2/qayda.cjs");
const TV=require("../.github/scripts/v2/tv-menbe.cjs"),YT=require("../.github/scripts/v2/yt-menbe.cjs");
const FB=require("../.github/scripts/v2/fb-menbe.cjs");
const env={VIDEO_MENBE_30:"1",VIDEO_YERLI_AXIN:"1"};
const now=Date.parse("2026-12-16T09:38:00+04:00");
const bitir=()=>new Promise(r=>setImmediate(r));
const bos={kanallar:()=>[],meqaleler:()=>[],tesdiqli:()=>false};

test("hər 30 saniyədə hər Telegram kanalı və X hesabı ayrıca oxunur, gecikən kanalı gözləmirlər",async t=>{
  t.mock.timers.enable({apis:["setInterval","setTimeout","Date"],now});
  const tg=A.telegram(M.telegramKanallar(root).filter(m=>m.aktiv!==false)),x=M.xIstiler(root);
  assert.ok(tg.length>=70 && x.length>=13);
  const vaxt=new Map(), dongu=[];
  const f=async (u,{signal})=>{
    if(!vaxt.has(u)) vaxt.set(u,[]);
    vaxt.get(u).push(Date.now());
    if(u.endsWith("/"+tg[0].kanal)) await new Promise(r=>signal.addEventListener("abort",r,{once:true}));
    return u.startsWith("https://t.me/") ? new Response("") : Response.json({results:[]});
  };
  const yerli={yenile:async()=>{dongu.push(Date.now());},dayan(){}};
  const iz=M.tgIzle({env,yerli,f});
  t.after(()=>iz.dayan());
  iz.oxu(tg,x);
  for(let i=0;i<60;i++) {
    iz.oxu(tg,x);
    await bitir();
    t.mock.timers.tick(1000);
  }
  iz.dayan();
  t.mock.timers.tick(30000);
  await bitir();
  assert.deepEqual(dongu,[now,now+30000,now+60000]);
  assert.equal(vaxt.size,tg.length+x.length);
  for(const [url,v] of vaxt) {
    assert.equal(v[1]-v[0],30000,url);
    assert.ok(v.length<=3);
    if(v[2]) assert.equal(v[2]-v[1],30000);
  }
});

test("57 YouTube, 19 sayt və 25 Facebook ünvanı eyni dövrədə yoxlanır, yalnız məhdud mənbə fasilə verir",async t=>{
  let vaxt=now,ilk,son,ac;
  const j=[], wait=new Promise(r=>ac=r), qeyd=(m)=>j.push(m.kanal);
  const yt={...bos,kanallar:YT.kanallar,oxu:async(m,{hal})=>{
    qeyd(m);
    if(m===ilk && vaxt===now) {await wait;hal("limit","",now+60000);}
    else hal("ok");
    return [];
  }};
  const siyahi=yt.kanallar();
  ilk=siyahi[0];son=siyahi.at(-1);
  yt.kanallar=()=>siyahi;
  const tv={...bos,kanallar:TV.kanallar,oxu:async(m,{hal})=>{qeyd(m);hal("ok");return [];}};
  const fb={...bos,kanallar:FB.kanallar,oxuHamisi:async(ms,{hal})=>{
    for(const m of ms) {qeyd(m);hal(m,"ok");}return [];
  }};
  const skips=[];
  const lent={oxu:async({skip,netice})=>{
    skips.push(skip);if(!skip.length) netice("Ordu.az","icaze",[]);return true;
  }};
  const ax=A.izle({env,tv,yt,fb,lent,indi:()=>vaxt,gozle:async()=>{}});
  t.after(()=>ax.dayan());
  const say=tv.kanallar().length+yt.kanallar().length+fb.kanallar().length;
  assert.ok(say>=101);
  const bir=ax.yenile();
  await bitir();
  assert.equal(j.length,say);
  assert.ok(j.includes(son.kanal));
  await ax.yenile();
  assert.equal(j.length,say);
  ac();await bir;
  vaxt+=30000;await ax.yenile();
  assert.equal(j.length,2*say-1);
  vaxt+=30000;await ax.yenile();
  assert.equal(j.length,3*say-1);
  assert.deepEqual(skips,[[],["Ordu.az"],["Ordu.az"]]);
});

test("YouTube və Facebook elanı fayla çevrilmir, eyni xəbərin ilk vaxtını qoruyur",async t=>{
  const title="Bakıda yeni metro stansiyası açıldı";
  for (const [nov,mod] of [["yt",YT],["fb",FB]]) {
    const m=mod.kanallar().find(m=>m.ad==="APA");
    const x={id:nov+"-12345678901",source:m.ad,kanal:m.kanal,sayt:m.sayt,nov,sahib:false,lang:"az",
      title,publishedAt:new Date(now).toISOString()};
    const items=[x,{...x,id:x.id+"1",kanal:"yad"},{...x,id:x.id+"2",sahib:true}];
    const modul={...bos,kanallar:()=>[m],oxu:async()=>items,oxuHamisi:async()=>items,meqaleler:mod.meqaleler};
    const ax=A.izle({env,tv:bos,fb:bos,yt:bos,[nov]:modul,lent:{oxu:async()=>true},indi:()=>now});
    t.after(()=>ax.dayan());
    await ax.yenile();
    const r=ax.oxu(now,[]);
    assert.deepEqual(r.siqnallar,[{source:m.ad,title,publishedAt:x.publishedAt}]);
    assert.deepEqual(r.meqaleler,[]);
    assert.deepEqual(r.fayllar,[]);
    const tarix=[{title,publishedAt:x.publishedAt}];
    assert.deepEqual(r.tarix,tarix);
    const gec=ax.oxu(now+361000,[]);
    assert.deepEqual(gec.siqnallar,[]);
    assert.deepEqual(gec.tarix,tarix);
    assert.equal(Q.ilkVaxt({title},now+361000,now+361000,gec.tarix),now+361000);
  }
});

test("Qafqazinfo-nun vaxtı seçimdən sonra da qalır, eyni xəbərin sonrakı nüsxəsi təzələnmir",async t=>{
  let vaxt=now,oyandi=0;
  const title="Ramanada “Mercedes”lər toqquşdu";
  const lent={oxu:async({netice})=>{
    netice("Qafqazinfo","ok",[{title,id:"ilk",source:"Qafqazinfo",video:true,lang:"az",publishedAt:new Date(now).toISOString()}]);
    return true;
  }};
  const ax=A.izle({env,indi:()=>vaxt,tv:bos,fb:bos,yt:bos,lent,oyat:()=>oyandi++});
  t.after(()=>ax.dayan());
  await ax.yenile();
  assert.equal(ax.oxu(vaxt,[]).meqaleler.length,1);
  vaxt+=40*60000;await ax.yenile();
  const {meqaleler,tarix}=ax.oxu(vaxt,[]);
  assert.deepEqual(meqaleler,[]);
  assert.equal(tarix.length,1);
  assert.equal(tarix[0].id,undefined);
  assert.equal(Q.ilkVaxt({title:title+" - VİDEO"},vaxt,vaxt,tarix),vaxt);
  assert.equal(oyandi,1);
  assert.deepEqual(ax.oxu(now+7200001,[]).tarix,[]);
});

test("cari dəqiqənin videosu əvvəlki sorğunun gec cavabını və 45-ci saniyəni gözləmir", async t=>{
  let vaxt=now+22500, cavab, oyanis=0;
  const calls=[];
  const netice=id=>Response.json({articles:[{id,lang:"az",title:"Bakıda yol bağlandı",sourceUrl:"https://report.az/xeber",publishedAt:new Date(now-9000).toISOString()}]});
  const f=async (u,opts)=>{
    calls.push([u,opts]);
    if (u.startsWith("https://api.github.com/")) return netice("ilk");
    return new Promise(r=>{cavab=r;});
  };
  const lent=M.tgIzle({yerli:{dayan(){}},env:{...env,GITHUB_ACTIONS:"true",GITHUB_TOKEN:"test"},f,
    indi:()=>vaxt,oyat:()=>oyanis++});
  t.after(()=>lent.dayan());
  assert.deepEqual(lent.rssKes(vaxt),[]);
  vaxt=now+23000;
  lent.rssKes(vaxt);
  lent.rssKes(vaxt+3000);
  await bitir();
  assert.equal(oyanis,1);
  assert.equal(calls[0][1].headers,undefined);
  assert.equal(calls[1][0],"https://api.github.com/repos/8ulduz/8ulduz/contents/m/"+Math.floor(now/60000)+"/latest.az.json?ref=live");
  assert.equal(calls[1][1].redirect,"error");
  cavab(netice("kohne"));
  await bitir();
  for(const v of [26000,46000,62000]) assert.equal(lent.rssKes(now+v)[0].id,"ilk");
  assert.equal(calls.length,2);
});

test("vaxtından əvvəl 404 saytın dəqiqə yolunu və son sağlam nüsxəni pozmur",async t=>{
  let vaxt=now+24000;
  const calls=[];
  const f=async (u,opts)=>{
    calls.push(u);
    if (u.startsWith("https://api.github.com/")) return new Response("",{status:404});
    assert.equal(opts.headers,undefined);
    return Response.json({articles:[{id:u,lang:"az",title:"Xəbər",sourceUrl:"https://report.az/"}]});
  };
  const lent=M.tgIzle({yerli:{dayan(){}},env:{...env,GITHUB_ACTIONS:"true",GITHUB_TOKEN:"test"},f,indi:()=>vaxt});
  t.after(()=>lent.dayan());
  lent.rssKes(vaxt);
  await bitir();
  const ilk=lent.rssKes(now+44000)[0];
  assert.equal(calls.length,2);
  vaxt=now+45000;
  assert.equal(lent.rssKes(vaxt)[0],ilk);
  await bitir();
  assert.equal(calls.length,3);
  assert.equal(lent.rssKes(vaxt)[0].id,"https://raw.githubusercontent.com/8ulduz/8ulduz/live/m/"+Math.floor(now/60000)+"/latest.az.json");
});
