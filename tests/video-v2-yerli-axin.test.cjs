"use strict";
const test=require("node:test"), assert=require("node:assert/strict");
const A=require("../.github/scripts/v2/yerli-axin.cjs");
const M=require("../.github/scripts/v2/menbe.cjs");
const Q=require("../.github/scripts/v2/qayda.cjs");
const now=Date.parse("2026-12-16T05:05:00Z");
const env={GITHUB_ACTIONS:"true",VIDEO_YERLI_AXIN:"1",VIDEO_V2_MONTAJ:"1",VIDEO_V2_SAHIB_BUDAQ:"0",X_ISTI:"0"};
const bos={kanallar:()=>[],meqaleler:()=>[],tesdiqli:()=>false};
const iso=t=>new Date(t).toISOString();
const title="Gəncədə yeni avtobus marşrutu istifadəyə verilib";
const row={id:"bir",source:"AZƏRTAC",lang:"az",title,sourceUrl:"https://video.azertag.az/az/123",publishedAt:iso(now-20000),video:true};

test("Əlavə kanalların hamısı oxunur, ünvanı dəyişmiş və söndürülmüş kanal girmir",()=>{
  const root=require("node:path").resolve(__dirname,"..");
  const list=M.telegramKanallar(root).filter(m=>m.aktiv!==false);
  const hamisi=A.telegram(list);
  assert.equal(hamisi.length,list.length+require("../.github/video-yerli-tg.json").telegram.length);
  assert.equal(hamisi.length,new Set(hamisi.map(m=>m.kanal.toLowerCase())).size);
  assert.ok(hamisi.some(m=>m.kanal==="aztv_resmi"));
  const x=A.telegram([{kanal:"AZTV_RESMI",aktiv:false}]).filter(m=>m.kanal.toLowerCase()==="aztv_resmi");
  assert.deepEqual(x,[{kanal:"AZTV_RESMI",aktiv:false}]);
});

test("İlk mənbənin videosu ləng lentlər və ümumi RSS bitmədən tapılır, yalnız bir pleyer soruşulur",async t=>{
  const cfg={...env,VIDEO_MENBE_30:"1"};
  let burax,umumi,oyan=0,say=0,rssSay=0;
  const gec=new Promise(r=>burax=r),rss=new Promise(r=>umumi=r);
  const f=async u=>{
    if(u.startsWith("https://raw.githubusercontent.com/")) {rssSay++;await rss;return Response.json({articles:[{...row,id:"evvel",publishedAt:iso(now-601000)}]});}
    if(u!==row.sourceUrl) throw Error("ünvan");
    say++;
    return new Response('<article><video><source src="/video/123.mp4" type="video/mp4"></video></article>');
  };
  const tv={kanallar:()=>[{},{gec:true}],oxu:async(m,{hal})=>{
    if(m.gec) await gec;
    hal("ok");return [row];
  }};
  const log=[],oyat=()=>oyan++;
  const yerli=A.izle({env:cfg,indi:()=>now,oyat,tv,yt:bos,fb:bos,lent:{oxu:async()=>true},f});
  const tgLent=M.tgIzle({env:cfg,indi:()=>now,oyat,log:s=>log.push(s),yerli,f});
  t.after(()=>{burax();umumi();tgLent.dayan();});
  const run=()=>M.topla({root:__dirname,env:cfg,fetch:f,tgLent,now,tgSay:0,igSay:0,budceMs:500});
  tgLent.oxu([]);
  await new Promise(r=>setImmediate(r));
  assert.equal(say,1);
  assert.ok(oyan>=2);
  assert.ok(log.some(s=>s.includes("ilk mənbə AZƏRTAC, video 20 s")));
  for (let i=0;i<2;i++) {
    const {namized}=await run();
    assert.equal(namized.length,1);
    assert.equal(namized[0].url,"https://video.azertag.az/video/123.mp4");
    assert.equal(namized[0].publishedAt,row.publishedAt);
    assert.equal(Q.avtomatik(namized[0]),true);
  }
  assert.equal(rssSay,1);
  burax();umumi();await new Promise(r=>setImmediate(r));
  assert.equal((await run()).namized.length,1);
  assert.equal(say,1);
});
test("Televiziya məqaləsi, sayt faylı, qısa keş və orijinal vaxt eyni boruda işləyir",async t=>{
  let vaxt=now, count=0, oyandi=0;
  const f=async u=>{
    if(u.startsWith("https://raw.githubusercontent.com/"))return Response.json({articles:[]});
    if(u===row.sourceUrl){
      count++;
      return new Response('<article><video><source src="/video/123.mp4" type="video/mp4"></video></article>');
    }
    throw Error("sorğu");
  };
  const tv={kanallar:()=>[{}],oxu:async(m,{hal})=>{hal("ok");return [{...row,publishedAt:iso(vaxt-20000)}];}};
  const yerli=A.izle({f,env,tv,yt:bos,fb:bos,indi:()=>vaxt,oyat:()=>oyandi++});
  const tgLent=M.tgIzle({yerli,f,env,indi:()=>vaxt});
  t.after(()=>tgLent.dayan());
  const run=()=>M.topla({root:__dirname,fetch:f,env,tgLent,now:vaxt,tgSay:0});
  await yerli.yenile();
  assert.equal(oyandi,1);
  const [x]=(await run()).namized;
  assert.equal(x.url,"https://video.azertag.az/video/123.mp4");
  assert.ok(M.saytTesdiqli(x));
  assert.ok(Q.azSayilir(x));
  vaxt+=30000;
  await yerli.yenile();
  assert.equal((await run()).namized[0].publishedAt,row.publishedAt);
  assert.equal(oyandi,1);
  assert.equal(count,1);
  vaxt=now+581000;
  assert.deepEqual((await run()).namized,[]);
  assert.equal(count,1);
});

test("YouTube növbəsi bütün kanalları əhatə edir, Facebook icazə xətasında dayanır, açar yayılmır",async()=>{
  let vaxt=now, c=0, seen=[], hal=[];
  const yt={...bos,kanallar:()=>Array.from({length:57},(_,i)=>({i})),
    oxu:async(m,o)=>{seen.push([m.i,Object.keys(o.env).length]);o.hal("ok");return [];}};
  const fb={...bos,kanallar:()=>[{},{}],oxu:async(m,o)=>{c++;o.hal("icaze");return [];}};
  const lent=A.izle({env:{FB_PAGE_TOKEN:"test-token",GITHUB_TOKEN:"test-key"},tv:bos,yt,fb,indi:()=>vaxt,log:s=>hal.push(s)});
  for(let i=0;i<4;i++){await lent.yenile();vaxt+=30000;}
  assert.equal(c,1);
  assert.equal(new Set(seen.map(r=>r[0])).size,57);
  assert.ok(seen.every(r=>r[1]===0));
  assert.ok(hal.every(s=>s.includes("Facebook icaze")&&!s.includes("test-")));
  lent.dayan();
  await lent.yenile();
  assert.equal(seen.length,60);
});

test("30 saniyəlik axtarış yeni kanalı və Reportaj-ı yoxlayır, eyni postun vaxtı dəyişmir",async t=>{
  t.mock.timers.enable({apis:["setInterval","setTimeout","Date"],now});
  let tg=0, x=0, gun=0, ad="AzTV";
  const f=async url=>{
    if(url.startsWith("https://api.fxtwitter.com/")){x++;return Response.json({results:[]});}
    tg++;
    return new Response(`<div class="tgme_channel_info_header_title">${ad}</div>
      <div class="tgme_channel_info_header_username">@aztv_resmi</div>
      <div class="tgme_widget_message" data-post="aztv_resmi/11">
      <div class="tgme_widget_message_text">${title}</div>
      <video src="https://cdn4.telesco.pe/file/demo"></video><time datetime="${iso(now)}"></time></div>`);
  };
  const kanal=A.telegram([]).find(m=>m.kanal==="aztv_resmi");
  const yerli={yenile:async()=>{gun++;},dayan(){}};
  const lent=M.tgIzle({env:{...env,X_ISTI:"1"},f,yerli});
  t.after(()=>lent.dayan());
  const oxu=async ms=>{t.mock.timers.tick(ms);await new Promise(r=>setImmediate(r));return lent.oxu([kanal]).get(kanal.kanal);};
  lent.oxu([kanal]);
  assert.equal((await oxu(0))[0].at,now);
  assert.equal((await oxu(30000))[0].at,now);
  assert.deepEqual([tg,x,gun],[2,2,2]);
  ad="başqa ad";
  assert.deepEqual(await oxu(30000),[]);
  lent.dayan();
  t.mock.timers.tick(30000);
  assert.deepEqual([tg,x,gun],[3,3,3]);
});

test("70 kanalda son qrup da öz 7 saniyəsini alır, təzə xəbər ilk cavabla görünür",async t=>{
  t.mock.timers.enable({apis:["setTimeout","setInterval","Date"],now});
  const list=A.telegram(M.telegramKanallar(require("node:path").resolve(__dirname,"..")).filter(m=>m.aktiv!==false));
  let pending=0,max=0,say=0,oyat=0;
  const f=async u=>{
    const kanal=u.split("/").at(-1), m=list.find(r=>r.kanal===kanal);
    max=Math.max(max,++pending);
    say++;
    await new Promise(r=>setTimeout(r,4500));
    pending--;
    return new Response(`<div class="tgme_channel_info_header_title">${m.basliq || m.ad}</div>
      <div class="tgme_channel_info_header_username">@${kanal}</div>
      <div class="tgme_widget_message" data-post="${kanal}/30">
      <div class="tgme_widget_message_text">${title}</div>
      <video src="https://cdn4.telesco.pe/file/demo"></video><time datetime="${iso(now)}"></time></div>`);
  };
  const lent=M.tgIzle({f,oyat:()=>oyat++});
  t.after(()=>lent.dayan());
  lent.oxu(list);
  for(let i=0;i<3;i++) {
    t.mock.timers.tick(4500);
    await new Promise(r=>setImmediate(r));
    assert.equal(lent.oxu(list).size,Math.min(list.length,24*(i+1)));
    assert.equal(oyat,1);
  }
  assert.equal(say,list.length);
  assert.equal(max,24);
});

test("YouTube ehtiyatı yalnız texniki xətadan sonra işə düşür, açar adi lentə və jurnala getmir",async()=>{
  const gerek={YOUTUBE_CLIENT_ID:"yt-id",YOUTUBE_CLIENT_SECRET:"yt-secret",YOUTUBE_REFRESH_TOKEN:"yt-key"};
  const list=[{i:0},{i:1},{i:2},{i:3}], log=[], cagirilan=[], adi=[];
  let acarlar, oyat=0;
  const yt={kanallar:()=>list,meqaleler:x=>x,
    oxu:async(m,o)=>{
      adi.push(o.env);
      o.hal(["xeta","icaze","limit","ok"][m.i],m.i===0?"lent_500":"");
      return [];
    },
    ehtiyat:opts=>{
      acarlar=opts.env;
      return async(ms,{hal})=>{cagirilan.push(ms);hal("ok");return [row];};
    }};
  const axin=A.izle({env:{...gerek,FB_PAGE_TOKEN:"fb-key",GITHUB_TOKEN:"gh-key"},
    tv:bos,yt,fb:bos,indi:()=>now,oyat:()=>oyat++,log:s=>log.push(s)});
  await axin.yenile();
  assert.deepEqual(cagirilan,[[list[0]]]);
  assert.deepEqual(acarlar,gerek);
  assert.deepEqual(adi,[{},{},{},{}]);
  assert.deepEqual(axin.oxu(now,[]).meqaleler,[row]);
  assert.equal(oyat,1);
  assert.match(log[0],/YT API ok.*lent_500 1/);
  assert.doesNotMatch(log[0],/yt-|fb-|gh-/);
  axin.dayan();
});

test("Əvvəlki dövrənin saatı yeni cavabı silmir, gələcək və vaxtı keçən xəbər seçilmir",async t=>{
  const tv={kanallar:()=>[{}],oxu:async(m,{hal})=>{hal("ok");return [row];}};
  const axin=A.izle({tv,yt:bos,fb:bos,indi:()=>now});
  t.after(()=>axin.dayan());
  await axin.yenile();
  const oxu=ms=>axin.oxu(now+ms,[]).meqaleler;
  assert.deepEqual(oxu(-21000),[]);
  assert.deepEqual(oxu(0),[row]);
  assert.deepEqual(oxu(580001),[]);
  assert.deepEqual(oxu(0),[]);
});

test("Mənbə mətni köhnə xəbəri təsdiqləməyəndə hazır təzə video rezervə keçir",async t=>{
  const fs=require("node:fs"), path=require("node:path");
  const dir=fs.mkdtempSync(path.join(require("node:os").tmpdir(),"8u-ilk-"));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const out=path.join(dir,"video.mp4");
  fs.writeFileSync(out,"montaj");
  const state=require("../.github/scripts/v2/hal.cjs").bos();
  const ilk=now-90000;
  const evvel={title:"Ramanada “Mercedes”lər toqquşdu",publishedAt:iso(now-2400000)};
  const x={...row,nov:"rss",m:"xeber",_az:true,title:"Yeni Ramanada ağır qəza – Video",publishedAt:iso(ilk)};
  assert.equal(Q.ilkVaxt(x,now,ilk,[evvel]),ilk);
  const hazir={sec:{...x,title:"Yeni Ramanada iki Mercedes markalı avtomobil toqquşub"},
    ilk,out,iz:require("../.github/scripts/v2/qaralama.cjs").iz(out),tEnd:now-30000};
  t.mock.method(require("../.github/scripts/v2/montaj.cjs"),"hazirla",()=>hazir);
  let rezerv=0;
  const log=[];
  const r=await require("../.github/scripts/v2/boru.cjs").boru({dir,state,now,log:s=>log.push(s),
    env:{VIDEO_V2_CANLI:"1",VIDEO_V2_MONTAJ:"1",VIDEO_SAHIB_BASLA:"2026-12-01T00:00:00Z"},
    topla:async()=>({namized:[],rss:[evvel]}),siyaset:()=>"",fetch:async()=>{throw Error("şəbəkə bağlıdır");},
    eman:{blokSebebi:()=>"",istisnaVar:()=>false},tekrar:{silinibOxu:()=>[],silinibTekrar:()=>""},
    rezerv:async()=>{rezerv++;return {ok:false};}});
  assert.equal(rezerv,1);
});

test("Eyni hadisə 45 dəqiqə içində yenidən getmir, mənbə mətni fərqli olsa da",async t=>{
  const fs=require("node:fs"), path=require("node:path");
  const dir=fs.mkdtempSync(path.join(require("node:os").tmpdir(),"8u-tekrar-"));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const out=path.join(dir,"video.mp4");
  fs.writeFileSync(out,"montaj");
  const state=require("../.github/scripts/v2/hal.cjs").bos();
  const ilk=now-90000;
  const postedTitle="Metroda 40 il çalışan maşinist təqaüdə yola salındı";
  state.posted=[{id:"tg-old/1",t:Math.floor(now/1000)-25*60,title:postedTitle,nets:["facebook","instagram"],hash:"abc123",pay:"az"}];
  state.hash=["abc123"];
  const x={...row,id:"tg-oxuaze/204816",nov:"tg",m:"xeber",_az:true,
    title:"Ömrünün 40 ilini metroya həsr edən maşinist təqaüdə yola salınıb",
    text:"Ömrünün 40 ilini metroya həsr edən maşinist təqaüdə yola salınıb",publishedAt:iso(ilk)};
  assert.equal(Q.eyniBasliq(x.text,postedTitle),false);
  const hazir={sec:{...x,title:postedTitle,_menbeBasliq:x.title},
    ilk,out,iz:require("../.github/scripts/v2/qaralama.cjs").iz(out),tEnd:now-30000};
  t.mock.method(require("../.github/scripts/v2/montaj.cjs"),"hazirla",()=>hazir);
  let rezerv=0;
  const log=[];
  await require("../.github/scripts/v2/boru.cjs").boru({dir,state,now,log:s=>log.push(s),
    env:{VIDEO_V2_CANLI:"1",VIDEO_V2_MONTAJ:"1",VIDEO_SAHIB_BASLA:"2026-12-01T00:00:00Z"},
    topla:async()=>({namized:[],rss:[]}),siyaset:()=>"",fetch:async()=>{throw Error("şəbəkə bağlıdır");},
    eman:{blokSebebi:()=>"",istisnaVar:()=>false},tekrar:{silinibOxu:()=>[],silinibTekrar:()=>""},
    rezerv:async()=>{rezerv++;return {ok:false};}});
  assert.equal(rezerv,0);
  assert.ok(log.some(s=>s.includes("hazır video getmədi") && s.includes("eyni hadisə")),log.join("\n"));
});

test("Mənbə mətni köhnə xəbəri təsdiqləyəndə hazır video getmir və səbəb yazılır",async t=>{
  const fs=require("node:fs"), path=require("node:path");
  const dir=fs.mkdtempSync(path.join(require("node:os").tmpdir(),"8u-ilk-"));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const out=path.join(dir,"video.mp4");
  fs.writeFileSync(out,"montaj");
  const state=require("../.github/scripts/v2/hal.cjs").bos();
  const ilk=now-90000;
  const evvel={title:"Ramanada “Mercedes”lər toqquşdu",publishedAt:iso(now-2400000)};
  const x={...row,nov:"rss",m:"xeber",_az:true,title:"Ramanada Mercedeslər toqquşdu",text:"Ramanada Mercedeslər toqquşdu",publishedAt:iso(ilk)};
  const hazir={sec:{...x,title:"Yeni Ramanada iki Mercedes markalı avtomobil toqquşub",_menbeBasliq:x.title},
    ilk,out,iz:require("../.github/scripts/v2/qaralama.cjs").iz(out),tEnd:now-30000};
  t.mock.method(require("../.github/scripts/v2/montaj.cjs"),"hazirla",()=>hazir);
  let rezerv=0;
  const log=[];
  await require("../.github/scripts/v2/boru.cjs").boru({dir,state,now,log:s=>log.push(s),
    env:{VIDEO_V2_CANLI:"1",VIDEO_V2_MONTAJ:"1",VIDEO_SAHIB_BASLA:"2026-12-01T00:00:00Z"},
    topla:async()=>({namized:[],rss:[evvel]}),siyaset:()=>"",fetch:async()=>{throw Error("şəbəkə bağlıdır");},
    eman:{blokSebebi:()=>"",istisnaVar:()=>false},tekrar:{silinibOxu:()=>[],silinibTekrar:()=>""},
    rezerv:async()=>{rezerv++;return {ok:false};}});
  assert.equal(rezerv,1);
});

test("Dəqiqəlik lentdə yalnız linkdə video yazılıbsa gecikən pleyer seçimdən ayrı hazırlanır",async t=>{
  const cfg={...env,VIDEO_MENBE_30:"1",VIDEO_YERLI_XEBER:"1"};
  const q={...row,source:"Qafqazinfo",title:"Paytaxt boşaldı, Qəbələyə axın başladı",
    sourceUrl:"https://www.qafqazinfo.az/news/detail/qebeleye-axin-video-533961",video:false};
  const frame="https://bax.tv/embed/230785.html",file="https://cdn2.bax.tv/5553/1798142283.mp4";
  let indi=now,say=0,burax,player=0;
  const wait=new Promise(r=>burax=r);
  const f=async u=>{
    if(u.startsWith("https://raw.githubusercontent.com/"))
      return indi===now ? Response.json({articles:[q]}) : new Response("",{status:503});
    if(u===q.sourceUrl) { say++;return new Response('<iframe src="'+frame+'"></iframe>'); }
    if(u===frame) { player++;await wait;return new Response('<video src="'+file+'"></video>'); }
    throw Error("ünvan");
  };
  const yerli={oxu:()=>({meqaleler:[],fayllar:[]}),dayan(){}};
  const log=[],tgLent=M.tgIzle({env:cfg,indi:()=>indi,log:s=>log.push(s),yerli,f});
  t.after(()=>{burax();tgLent.dayan();});
  const tick=()=>new Promise(r=>setImmediate(r));
  tgLent.rssKes(indi);
  await tick();
  assert.deepEqual([say,player],[1,1]);
  indi+=125000;
  assert.equal(tgLent.rssKes(indi)[0].id,q.id);
  await tick();
  burax();
  await tick();
  assert.ok(log.some(s=>s.includes("ilk mənbə Qafqazinfo")));
  const r=await M.topla({root:__dirname,env:cfg,fetch:f,tgLent:{tam:true,rssKes:tgLent.rssKes,oxu:()=>new Map()},
    now:indi,tgSay:0,igSay:0,budceMs:500});
  assert.equal(r.namized.find(a=>a.url===file)?.publishedAt,q.publishedAt);
  assert.deepEqual([say,player],[1,1]);
  indi+=500000;
  assert.equal(tgLent.rssKes(indi).length,0);
});
test("RSS-də yenilənmiş tarix ilk vaxtı dəyişmir və xarici kateqoriya yenidən yoxlanır",async t=>{
  let indi=now,say=0;
  const cfg={...env,VIDEO_MENBE_30:"1",VIDEO_YERLI_XEBER:"1"};
  const f=async u=>{
    if(u.startsWith("https://raw.githubusercontent.com/"))
      return Response.json({articles:[{...row,publishedAt:iso(indi-20000),category:indi===now?"xeber":"dunya"}]});
    say++;
    return new Response("",{status:503});
  };
  const lent=M.tgIzle({env:cfg,indi:()=>indi,yerli:{oxu:()=>({meqaleler:[]}),dayan(){}},f});
  t.after(()=>lent.dayan());
  for(let i=0;i<2;i++){
    indi=now+i*120000;
    lent.rssKes(indi);
    await new Promise(r=>setImmediate(r));
    const [a]=lent.rssKes(indi);
    assert.equal(a.publishedAt,row.publishedAt);
    assert.equal(a.category,i?"dunya":"xeber");
  }
  assert.equal(say,1);
});

test("YouTube ehtiyatı gecikən TV-ni gözləmir, dayandırılandan sonra cavab saxlanmır",async t=>{
  for (const dayan of [false,true]) {
    let burax,bitir,say=0;
    const tvGozle=new Promise(r=>burax=r), ytGozle=new Promise(r=>bitir=r);
    const tv={kanallar:()=>[{}],oxu:async()=>{await tvGozle;return [];}};
    const yt={kanallar:()=>[{}],meqaleler:a=>a,oxu:async()=>{throw Error("lent");},
      ehtiyat:()=>async()=>{say++;await ytGozle;return [row];}};
    const axin=A.izle({env:{...env,VIDEO_MENBE_30:"1"},indi:()=>now,
      tv,yt,fb:bos,lent:{oxu:async()=>true}});
    t.after(()=>{bitir();burax();axin.dayan();});
    const is=axin.yenile();
    await new Promise(r=>setImmediate(r));
    assert.equal(say,1);
    if (dayan) axin.dayan();
    bitir();
    await new Promise(r=>setImmediate(r));
    assert.deepEqual(axin.oxu(now,[]).meqaleler,dayan?[]:[row]);
    burax();
    await is;
    assert.equal(say,1);
  }
});
