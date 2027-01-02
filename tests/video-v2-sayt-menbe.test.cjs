"use strict";
const test=require("node:test"), assert=require("node:assert/strict");
const M=require("../.github/scripts/v2/menbe.cjs");
const Q=require("../.github/scripts/v2/qayda.cjs");
const now=Date.parse("2026-12-16T04:40:50Z");
const iso=t=>new Date(now+t).toISOString();
const env={GITHUB_ACTIONS:"true",VIDEO_V2_MONTAJ:"1",VIDEO_V2_SAHIB_BUDAQ:"0",X_ISTI:"0"};
const news={source:"Bizim.Media",sourceUrl:"https://bizim.media/az/metro",id:"r1",title:"Bakıda metronun yeni çıxışı istifadəyə verilib",video:true,lang:"az",category:"cemiyyet",publishedAt:iso(-58000)};
function hazirla(items,f,extra={}) {
  const calls=[];
  const fetch=async (url,opt)=>{
    if (url.startsWith("https://raw.githubusercontent.com/")) return Response.json({articles:items});
    calls.push([url,opt?.redirect]);
    const html=f(url);
    return typeof html==="string"? new Response(html):html;
  };
  const run=(dt=0)=>M.topla({root:__dirname,env,now:now+dt,fetch,...extra});
  return {calls,run};
}
test("Yerli xəbər səhifəsinin öz pleyeri, bir dəfə oxunuş və ilk dərcin on dəqiqəlik həddi",async()=>{
  const frame="https://player.bizim.media/?v=60570", clip="https://cdn.bizim.media/video/2026/12/15/60570.mp4";
  const {calls,run}=hazirla([news],u=>u===frame?
    '<video><source src="//cdn.bizim.media/video/2026/12/15/60570.mp4" type="video/mp4"/></video>':
    '<iframe src="//player.bizim.media/?v=60570"></iframe>');
  const r=await run(), [x]=r.namized;
  assert.equal(r.say.sayt,1);
  assert.equal(x.url,clip);
  assert.equal(x.nov,"rss");
  assert.equal(Q.azSayilir(x),true);
  assert.equal(M.urlOlur(x.url,x),true);
  assert.equal(M.urlOlur(x.url),false);
  assert.equal(M.urlOlur(clip+"?bad",x),false);
  assert.equal(M.saytTesdiqli({...x,source:"APA"}),false);
  assert.equal(M.saytTesdiqli({...x,pleyer:frame+"7"}),false);
  assert.equal((await run(12000)).namized[0].publishedAt,news.publishedAt);
  assert.equal((await run(543000)).namized.length,0);
  assert.deepEqual(calls,[[news.sourceUrl,"error"],[frame,"error"]]);
});
test("Başqa saytın hava proqnozuna sorğu getmir, yalnız xəbər səhifələri növbə ilə oxunur",async()=>{
  const items=Array.from({length:5},(_,i)=>({...news,id:"r"+i,sourceUrl:news.sourceUrl+i}));
  const hava={...news,title:"Sabah Azərbaycanda gözlənilən hava şəraiti",video:true,id:"hava",sourceUrl:news.sourceUrl+"hava",publishedAt:iso(-20000)};
  const {calls,run}=hazirla([...items,hava],u=>u===hava.sourceUrl?
    '<video src="/files/proqnoz.mp4"></video>':'<img src="https://bizim.media/qrafik.jpg">',
    {havaYoxla:require("../.github/scripts/v2/hava.cjs").proqnoz});
  const r=await run();
  assert.equal(calls.length,3);
  assert.deepEqual(r.namized,[]);
  await run(12000);
  assert.deepEqual(calls.map(c=>c[0]),items.map(a=>a.sourceUrl));
  assert.ok(!calls.some(([url])=>url===hava.sourceUrl));
});
test("Etibarsız ünvan, tək şəkil, saytın bəzəyi, reklam və başqa xəbər keçmir", async()=>{
  for (const html of ['<video src="https://apa.az/f.mp4"></video>','<video src="https://evil.bizim.media.example.com/1.mp4"></video>',
    '<video src="https://test@bizim.media/1.mp4"></video>','<video src="https://bizim.media:8443/f.mp4"></video>',
    '<video src="/promo.mp4"></video>', '<video src="/file.mp4.exe"></video>', '<img src="/f.jpg">/f.mp4',
    '<iframe src="https://example.com/embed/1.html"></iframe>', '<link href="https://bizim.media/site.webmanifest">',
    '<title>'+news.title+'</title><h1>'+news.title+'</h1><h1>Keçmiş</h1><video src="/keçmiş.mp4"></video>']) {
    const {run,calls}=hazirla([news],()=>html);
    assert.equal((await run()).namized.length,0,html);
    assert.equal(calls.length,1,html);
  }
  for (const a of [{source:"APA"},{lang:"en"},{publishedAt:iso(-601000)},{category:"dunya"},{title:"Praqada yeni yol açılıb"},
      {summary:"Mənbə: Meydan TV"},{video:false},{sourceUrl:"https://bizim.media.test/f"}]){
    const {run,calls}=hazirla([{...news,...a}],()=>'<video src="/ok.mp4"></video>');
    assert.deepEqual((await run()).namized,[]);
    assert.equal(calls.length,0);
  }
});
test("Etibarlı Bax.tv pleyerində yalnız ilk video və təsdiqli host keçir", async()=>{
  const frame="https://bax.tv/embed/123456.html";
  const {run}=hazirla([news],u=>u===frame?
    '<video><source src="https://video.bax.tv/123/456.mp4"></video><video src="https://video.bax.tv/987/654.mp4"></video>':
    '<iframe src="https://bax.tv/embed/123456.html"></iframe>');
  const [x]=(await run()).namized;
  assert.equal(x.url,"https://video.bax.tv/123/456.mp4");
  assert.equal(M.saytTesdiqli({...x,pleyer:""}),false);
  assert.equal(M.saytTesdiqli({...x,url:"https://bax.tv/123/456.mp4"}),false);
  // Platforma faylları nömrəli serverə köçürüb (2026-12-24, Qafqazinfo, embed/230461).
  assert.equal(M.saytTesdiqli({...x,url:"https://cdn2.bax.tv/5553/1798142283.mp4"}),true);
  for (const url of ["https://cdni2.bax.tv/5553/1.mp4","https://cdn2.bax.tv.evil.test/5553/1.mp4","https://cdn2.bax.tv/5553/1.mp4?a=1#b","https://cdn2.bax.tv/reklam/1.mp4"])
    assert.equal(M.saytTesdiqli({...x,url}),false,url);
});
test("Video işarəsi yalnız məqalənin ünvanında olsa da pleyer oxunur, domendəki söz işarə deyil",async()=>{
  const frame="https://bax.tv/embed/230461.html", url="https://cdn2.bax.tv/5553/1798142283.mp4";
  const f=u=>u===frame?'<video><source src="'+url+'"></video>':'<iframe src="'+frame+'"></iframe>';
  const x={...news,source:"Qafqazinfo",video:false,title:"Bakıda VAZ 2107 ağaca çırpıldı",
    sourceUrl:"https://www.qafqazinfo.az/news/detail/bakida-vaz-2107-agaca-cirpildi-video-533184"};
  const [v]=(await hazirla([x],f).run()).namized;
  assert.equal(v.url,url);
  for (const sourceUrl of [x.sourceUrl.replace("-video-","-"),"https://video.qafqazinfo.az/news/detail/bakida-533184"]) {
    const a=hazirla([{...x,sourceUrl}],f);
    assert.deepEqual((await a.run()).namized,[]);
    assert.equal(a.calls.length,0);
  }
});
test("Publika.az: </article>-dən əvvəl başlayan köhnə xəbər kəsilir, xəbərin öz faylı qalır",async()=>{
  const x={...news,nov:"rss",source:"Publika.az",sourceUrl:"https://publika.az/news/hadise/654681.html",video:false};
  const bas="<title>"+x.title+" | Publika.az</title><article><h1>"+x.title+"</h1>";
  const kohne='<h1>Marmarisdə meşə yanğını davam edir</h1><video src="https://publika.az/storage/2022/kohne.mp4"></video></article>';
  const oz='<video><source src="https://publika.az/storage/2026/12/24/rf.mp4"></video>';
  const oxu=h=>M.saytFayli(x,async()=>new Response(h),AbortSignal.timeout(5000),now,[],false,false);
  assert.equal((await oxu(bas+oz+kohne)).url,"https://publika.az/storage/2026/12/24/rf.mp4");
  assert.equal(await oxu(bas+"<p>Mətn</p>"+kohne),undefined);
  // Bağlanmamış, amma kəsilməmiş səhifə etibarlı məqalə sayılmır.
  assert.equal(await oxu(bas+oz),undefined);
});
test("Səhifəyə yeni ad və vaxt verilsə belə ilk dərc irəli çəkilmir",async()=>{
  const items=[{...news}];
  const {calls,run}=hazirla(items,()=>'<video src="/video.mp4"></video>');
  assert.equal((await run()).namized.length,1);
  items[0]={...news,publishedAt:iso(180000),title:"Metro haqqında daha ətraflı məlumat"};
  assert.deepEqual((await run(550000)).namized,[]);
  assert.equal(calls.length,1);
});
test("Sayt cavabı ölçü həddini keçirsə, yönləndirilirsə və ya mənbə videosu söndürülübsə xəbər götürülmür",async()=>{
  let stop=false;
  const body={async *[Symbol.asyncIterator](){
    yield Buffer.alloc(3000001);
    assert.fail("həddən yuxarı mətn oxunur");
  },async cancel(){stop=true;}};
  for (const props of [{},{redirected:true},{headers:new Headers({"content-length":"3000001"})}]) {
    const {run}=hazirla([news],()=>({ok:true,body,...props,text:()=>'<video src="/no.mp4"></video>'}));
    assert.deepEqual((await run()).namized,[]);
  }
  assert.equal(stop,true);
  const {run,calls}=hazirla([news],()=>'<video src="/no.mp4"></video>',{env:{...env,MENBE_VIDEO:"0"}});
  assert.deepEqual((await run()).namized,[]);
  assert.equal(calls.length,0);
});
test("Kənar hava proqnozu RSS-də və Instagram-da olsa da həmin hesab sıranı qabaqlamır",async t=>{
  const fs=require("node:fs"), path=require("node:path"), os=require("node:os");
  const root=fs.mkdtempSync(path.join(os.tmpdir(),"8u-sayt-hava-"));
  M.igSifirla();
  t.after(()=>{ M.igSifirla(); fs.rmSync(root,{recursive:true,force:true}); });
  fs.mkdirSync(path.join(root,".github"));
  fs.mkdirSync(path.join(root,"data"));
  const instagram=[{ad:"APA",hesab:"apaazerbaijan",fayl:true},{ad:"Oxu.az",hesab:"oxuaz",fayl:true}];
  const title="Sabah Azərbaycanda gözlənilən hava şəraiti";
  const forecast={...news,source:"Oxu.az",sourceUrl:"https://oxu.az/xeber/hava",title};
  fs.writeFileSync(path.join(root,".github/video-kanal.json"),JSON.stringify({instagram}));
  fs.writeFileSync(path.join(root,"data/news.json"),JSON.stringify({articles:[forecast]}));
  const calls=[];
  const fetch=async url=>{
    const ad=new URL(url).searchParams.get("fields").match(/username\((\w+)\)/)[1];
    calls.push(ad);
    const data=ad==="oxuaz"?[{id:"hava",media_type:"VIDEO",media_url:"https://cdninstagram.com/hava.mp4",caption:title,timestamp:forecast.publishedAt}]:[];
    return Response.json({business_discovery:{media:{data}}});
  };
  for(const dt of [0,96000]) await M.topla({root,fetch,now:now+dt,
    env:{VIDEO_V2_SAHIB_BUDAQ:"0",X_ISTI:"0",IG_USER_ID:"123456",FB_PAGE_TOKEN:"test"},
    havaYoxla:require("../.github/scripts/v2/hava.cjs").proqnoz});
  assert.deepEqual(calls,["apaazerbaijan","oxuaz","apaazerbaijan"]);
});

const baku={...news,source:"Baku TV",sourceUrl:"https://baku.tv/cemiyyet/bakida-fehlelerle-sakinler-arasinda-mubahise",
  title:"Bakıda fəhlələrlə sakinlər arasında mübahisə"};
const videoId="288887", embed="https://baku.tv/embed/"+videoId;
const fayl="https://cdn.baku.tv/videos/683dd3b3956bbcaa6fae8742d73e7184.mp4";
function bakuSehife(t=iso(-72000),fields={}) {
  const data={id:videoId,name:"Baku.TV",player:"#bakutvplayer",link:baku.sourceUrl,embed_link:embed,
    sources:[{src:fayl,type:"video/mp4",default:true}],...fields};
  return '<meta property="article:published_time" content="'+t+'"/><h1>'+baku.title+'</h1><script>bakuTv.setting('+
    JSON.stringify(data).replaceAll("https://","https:\\/\\/").replace("],"," ,],")+');</script>';
}
const oxuAz={...baku,source:"Oxu.az",sourceUrl:"https://oxu.az/hadise/bakida-mubahise",video:false};
const btv='<article class="post-detail-content"><meta itemprop="embedUrl" content="'+embed+'"></article>';
const ilk={env:{...env,VIDEO_YERLI_AXIN:"1"}};
test("Baku.ws kartı, video metadatası və Baku TV pleyeri eyni xəbəri və ilk vaxtı təsdiqləyir",async()=>{
  const x={...baku,source:"Baku.ws",sourceUrl:"https://baku.ws/social/bakida-mubahise"};
  const ws='<meta property="article:published_time" content="'+iso(-60000)+'"/><h1>'+x.title+
    '</h1><div class="post-detail-content resize-area"><div id="player-area-'+videoId+'"></div>'+
    '<script type="application/ld+json">'+JSON.stringify({"@type":"VideoObject",name:x.title,uploadDate:iso(-75000),embedUrl:embed})+'</script></div>';
  const run=async (page,at)=> (await hazirla([x],u=>u===x.sourceUrl?page:bakuSehife(at),ilk).run()).namized;
  const [a]=await run(ws);
  assert.equal(a.url,fayl);
  assert.equal(a.sourceUrl,baku.sourceUrl);
  assert.equal(a.publishedAt,iso(-75000));
  for (const page of [ws.replace(videoId,"123"),ws.replace(iso(-75000),iso(-601000)),
    ws.replace(iso(-60000),iso(-601000)),ws.replace(embed,embed+"1"),ws.replace(x.title,news.title)])
    assert.deepEqual(await run(page),[]);
  assert.deepEqual(await run(ws,iso(-601000)),[]);
});
test("Baku TV öz pleyerindən əsas faylı bir sorğuda verir, sonrakı xəbər saatı yeniləmir",async()=>{
  const a=hazirla([baku],()=>bakuSehife());
  const [x]=(await a.run()).namized;
  assert.equal(x.url,fayl);
  assert.equal(M.saytTesdiqli(x),true);
  assert.equal(x.publishedAt,iso(-72000));
  assert.equal((await a.run(528001)).namized.length,0);
  assert.deepEqual(a.calls,[[baku.sourceUrl,"error"]]);
  for (const fields of [{link:baku.sourceUrl+"2"},{id:"123"},{embed_link:embed+"1"},
      {sources:[{src:"https://cdn.baku.tv.invalid/videos/abc.mp4",type:"video/mp4"}]},
      {sources:[],ads:{src:fayl}}]) {
    assert.deepEqual((await hazirla([baku],()=>bakuSehife(undefined,fields)).run()).namized,[]);
  }
});
test("Oxu.az-da işarəsiz yerli məqalədən Baku TV-nin ilk dərcinə gedilir və ikinci nüsxə seçilmir",async()=>{
  const read=u=>u===oxuAz.sourceUrl?btv:bakuSehife();
  const a=hazirla([oxuAz],read,ilk);
  const [x]=(await a.run()).namized;
  assert.equal(x.sourceUrl,baku.sourceUrl);
  assert.equal(x.publishedAt,iso(-72000));
  assert.deepEqual(a.calls.map(c=>c[0]),[oxuAz.sourceUrl,embed,baku.sourceUrl]);
  assert.equal((await hazirla([baku,oxuAz],read,ilk).run()).namized.length,1);
  for (const at of [iso(-601000),iso(1000),""]) {
    const b=hazirla([oxuAz],u=>u===oxuAz.sourceUrl?btv:bakuSehife(at),ilk);
    assert.deepEqual((await b.run()).namized,[]);
  }
  const c=hazirla([oxuAz],u=>u===oxuAz.sourceUrl?btv:bakuSehife().replace(baku.title,news.title),ilk);
  assert.deepEqual((await c.run()).namized,[]);
});
test("İşarəsiz xəbər məqaləsində yalnız öz gövdəsi oxunur, sonradan video əlavə olunanda dərhal tapılır",async()=>{
  const item={...oxuAz};
  const body='<article><p>Məlumat</p></article><aside><video src="/diger.mp4"></video></aside>';
  const b=hazirla([item],()=>item.video?'<article><video src="/real.mp4"></video></article>':body,ilk);
  assert.deepEqual((await b.run()).namized,[]);
  assert.deepEqual((await b.run(12000)).namized,[]);
  assert.equal(b.calls.length,1);
  item.video=true;
  const [x]=(await b.run(72000)).namized;
  assert.equal(x.url,"https://oxu.az/real.mp4");
  assert.equal(x.publishedAt,item.publishedAt);
});

test("APA-nın öz video bölməsində MP4 çərçivəsi ilk dərcdən seçimə çatır",async()=>{
  const slug="bakida-metronun-yeni-cixisi-video-100025";
  const article={...news,source:"APA",sourceUrl:"https://apa.az/incident/"+slug};
  const url="https://cdn.apa.az/storage/apa.az/video-cdn/"+"a".repeat(32)+".mp4";
  const meta={"@type":"NewsArticle",url:"https://apa.az/hadise/"+slug,headline:news.title,datePublished:iso(-94000)};
  const tab='<div class="tab  active_tab " id="video">\n<div class="video_block mb-site">\n<iframe \n src="'+url+'" width="100%" height="400"></iframe></div></div>';
  const html=(a,block)=>'<script type="application/ld+json">'+JSON.stringify(a)+'</script>'+block;
  const {calls,run}=hazirla([article],()=>html(meta,tab));
  const [x]=(await run()).namized;
  assert.equal(x.url,url);
  assert.equal(x.publishedAt,meta.datePublished);
  assert.equal(Q.azSayilir(x),true);
  assert.equal(M.urlOlur(url,x),true);
  assert.deepEqual((await run(506001)).namized,[]);
  assert.deepEqual(calls,[[article.sourceUrl,"error"]]);
  for (const a of [{headline:"Başqa xəbər"},{url:meta.url+"1"},{url:meta.url.replace("apa.az","apa.az.invalid")},
    {datePublished:iso(-600001)},{datePublished:iso(1000)},{datePublished:""}]) {
    assert.deepEqual((await hazirla([article],()=>html({...meta,...a},tab)).run()).namized,[]);
  }
  for (const b of [tab+tab,tab.replace('id="video"','id="reklam"'),tab.replace("cdn.apa.az","cdn.apa.az.test"),
    tab.replace("video-cdn","promo"),tab.replace(".mp4",".mp4.exe"),"<!--"+tab+"-->","<script>"+tab+"</script>"]) {
    const bad=hazirla([article],()=>html(meta,b));
    assert.deepEqual((await bad.run()).namized,[]);
    assert.equal(bad.calls.length,1);
  }
});

const meta=(x,t=x.publishedAt)=>'<head><meta property="og:url" content="'+x.sourceUrl+'">'+
  '<meta property="og:title" content="'+x.title+'"><meta property="article:published_time" content="'+t+'"></head>';
test("Milli.az xəbərinin NewsTube pleyerində yalnız məqalənin öz faylı, vaxtı və nömrəsi qəbul olunur",async()=>{
  const x={...news,source:"Milli.az",sourceUrl:"https://news.milli.az/politics/1354651.html"};
  const frame="https://newstube.az/embed/204696";
  const mp4=n=>"https://newstube.az/get_file/1/"+"a".repeat(32)+"/204000/204696/204696_"+n+"p.mp4/";
  const html=meta(x,iso(-90000))+'<div class="article_text"><p><iframe src="'+frame+'"></iframe></p></div>';
  const player='<script>var video_url = [];\n'+[360,720,480].map(n=>'video_url.push("['+n+'p]'+mp4(n)+'");').join("\n")+
    '\nfunction makeCorrelator() {} var player = new Playerjs({id: "daytube_player",file: video_url.toString(),embed: "'+frame+'"});</script>';
  const a=hazirla([x],u=>u===frame?player:html);
  const [v]=(await a.run()).namized;
  assert.equal(v.url,mp4(720));
  assert.equal(v.publishedAt,iso(-90000));
  assert.equal(M.urlOlur(v.url,v),true);
  assert.equal((await a.run(510001)).namized.length,0);
  for (const k of [{source:"APA"},{pleyer:frame+"1"},{url:mp4(720)+"?key=1"},{url:mp4(720).replace("/204000/","/123000/")}])
    assert.equal(M.saytTesdiqli({...v,...k}),false);
  for (const p of [player.replace(frame,frame+"1"),player.replace("204696_720","204695_720"),
    player.replace("720p]https://newstube.az","720p]https://evil.test"),player.replace("[720p]","[1080p]")])
    assert.equal((await hazirla([x],u=>u===frame?p:html).run()).namized.length,0);
  for (const s of [html.replace(iso(-90000),iso(-610000)),html.replace("article_text","ad"),html.replace(frame,frame+"?foo"),
    html.replace(x.title,"Tam başqa hadisə baş verib"),html.replace("news.milli.az","news.milli.az.evil")]) {
    const b=hazirla([x],()=>s);
    assert.equal((await b.run()).namized.length,0);
    assert.equal(b.calls.length,1);
  }
});

test("Day.Az-ın NewsTube pleyeri yalnız məqalənin öz mətn blokundan oxunur",async()=>{
  const x={...news,source:"Day.Az",sourceUrl:"https://news.day.az/azerinews/1883831.html"};
  const frame="https://newstube.az/embed/204949", mp4="https://newstube.az/get_file/1/"+"a".repeat(32)+"/204000/204949/204949_720p.mp4/";
  const cer='<iframe src="'+frame+'"></iframe>';
  const html=(ic,son="")=>meta(x)+'<div class="article-body"><div><div>A</div></div><p>'+ic+'</p></div><div class="article-body">'+son+"</div>";
  const player='<script>var video_url = [];\nvideo_url.push("[720p]'+mp4+'");\nfunction makeCorrelator() {} var player = new Playerjs({id: "daytube_player",file: video_url.toString(),embed: "'+frame+'"});</script>';
  const run=async(h,a=x)=>(await hazirla([a],u=>u===frame?player:h).run()).namized;
  const [v]=await run(html(cer));
  assert.equal(v.url,mp4);
  assert.equal(M.urlOlur(v.url,v),true);
  assert.equal((await run(html("mətn",cer))).length,0,"sonrakı blok xəbərin deyil");
  assert.equal((await run(html(cer+cer))).length,0);
  assert.equal(M.saytTesdiqli({...v,sourceUrl:"https://news.day.az/politics/1883831.html"}),false);
  assert.equal(M.saytTesdiqli({...v,source:"APA"}),false);
  // Medianews.az eyni pleyeri öz mətn blokunda verir.
  const y={...x,source:"Medianews.az",sourceUrl:"https://medianews.az/bakida-yol-video"};
  const [n]=await run(meta(y)+'<div id="news-content" class="news-content-wrapper"><p>'+cer+"</p></div>",y);
  assert.equal(n.url,mp4);
  assert.equal(M.urlOlur(n.url,n),true);
  assert.equal((await run(meta(y)+'<div id="diger">'+cer+"</div>",y)).length,0);
});

test("Telegram faylı olmayan video elanı yalnız öz saytının eyni vaxtlı məqaləsinə aparır",async()=>{
  const m={ad:"Trend",kanal:"TrendNewsAgency"},sourceUrl="https://www.trend.az/azerbaijan/4258999.html";
  const title="Bakıda metronun 2 yeni çıxışı istifadəyə verilib";
  const p={kanal:m.kanal,post:m.kanal+"/105",video:"",at:now-22000,text:title,dur:42,links:[sourceUrl]};
  const x={...news,sourceUrl,source:m.ad,title};
  const html=meta(x)+'<article><video src="/real.mp4"></video></article>';
  const yoxla=async(post,h=html,rows=[])=>{
    const kes=new Map([[m.kanal.toLowerCase(),[post]]]);
    const tgLent={tam:true,oxu:()=>kes,son:()=>kes,yerli:{telegram:()=>[m],oxu:()=>({meqaleler:[],fayllar:[]})}};
    const a=hazirla(rows,u=>u===sourceUrl?h:"",{tgLent,env:{...env,VIDEO_YERLI_AXIN:"1"}});
    const r=await a.run();
    return {list:r.namized,calls:a.calls};
  };
  const {list:[v]}=await yoxla(p);
  assert.equal(v.url,"https://www.trend.az/real.mp4");
  assert.equal(v.publishedAt,x.publishedAt);
  assert.equal(v.source,m.ad);
  for (const k of [{links:["https://evil.test/news/12345"]},{at:now-601000},{fwd:{}},{dur:0},{kanal:"fake"},{links:[sourceUrl,sourceUrl+"2"]}]) {
    const a=await yoxla({...p,...k});
    assert.equal(a.calls.length,0);
    assert.equal(a.list.length,0);
  }
  for (const h of [html.replace("2 yeni","3 yeni"),html.replace(x.publishedAt,iso(-601000)),
    html.replace("article:published_time","article:modified_time"),html.replace("trend.az","evil.az"),html.replaceAll("article>","aside>")])
    assert.equal((await yoxla(p,h)).list.length,0);
  const res=await yoxla({...p,links:[],at:now-85000},html,[{...x,video:false}]);
  assert.equal(res.list[0].publishedAt,iso(-85000));
  assert.equal(res.calls.length,1);
});

test("Təsdiqli TV orijinalı diskə axınla gəlir, yarımçıq və həddi aşan cavab saxlanmır",async t=>{
  const fs=require("node:fs"),path=require("node:path"),MD=require("../.github/scripts/v2/media.cjs");
  const dir=fs.mkdtempSync(path.join(require("node:os").tmpdir(),"8u-tv-")),dest=path.join(dir,"test.mp4");
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const [x]=(await hazirla([baku],()=>bakuSehife()).run()).namized;
  const chunk=Buffer.alloc(1000000,9),h=require("node:crypto").createHash("sha256");
  const al=(n,len,status=200)=>MD.endir(fayl,dest,async()=>({ok:true,status,headers:new Headers({"content-length":String(len)}),
    body:(async function*(){for(let i=0;i<n;i++){h.update(chunk);yield chunk;}})()}),x,true);
  assert.deepEqual(await al(97,97000000),{ok:true,bayt:97000000});
  assert.equal(MD.hash(dest),h.digest("hex"));
  assert.equal((await al(0,192000001)).sebeb,"fayl böyükdür");
  assert.equal((await al(0,10,206)).sebeb,"fayl natamamdır");
  assert.equal((await al(0,1000)).ok,false);
  assert.equal(fs.statSync(dest).size,97000000);
  assert.deepEqual(fs.readdirSync(dir),["test.mp4"]);
});

test("612 MB yalnız vaxt və disk ehtiyatı olan təsdiqli Baku TV axınında işlənir",async t=>{
  const fs=require("node:fs"),path=require("node:path"),MD=require("../.github/scripts/v2/media.cjs");
  const dir=fs.mkdtempSync(path.join(require("node:os").tmpdir(),"8u-tv-")),dest=path.join(dir,"test.mp4");
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const [x]=(await hazirla([baku],()=>bakuSehife()).run()).namized;
  t.mock.method(Date,"now",()=>now);
  const size=611662936,chunk=Buffer.alloc(1000000);
  let disk=4e9,written=0;
  t.mock.method(fs,"statfsSync",()=>({bavail:disk,bsize:1}));
  // Eyni ölçülü hissələrlə diskə yazı həddini yoxla, 612 MB ayırma.
  const yaz=fs.writeFileSync;
  t.mock.method(fs,"writeFileSync",(fd,b,...args)=>{
    if(typeof fd==="number") {written+=b.length;return;}
    return yaz(fd,b,...args);
  });
  const al=(item=x,n=size,type="video/mp4")=>MD.endir(fayl,dest,async()=>({ok:true,status:200,
    headers:new Headers({"content-length":String(n),"content-type":type}),
    body:(async function*(){for(let left=size;left>0;left-=chunk.length) yield chunk.subarray(0,left);})()}),item,true);
  for(const r of [await al({...x,_derc:now-361000}),await al(x,640000001),await al(x,size,"text/html")])
    assert.equal(r.sebeb,"fayl böyükdür");
  disk=2e9;
  assert.equal((await al()).sebeb,"fayl böyükdür");
  assert.equal(written,0);
  disk=4e9;
  assert.deepEqual(await al(),{ok:true,bayt:size});
  assert.equal(written,size);
  assert.deepEqual(fs.readdirSync(dir),["test.mp4"]);
});

test("Dəqiqəlik lentdə alt redaksiyanın videosu öz ID və vaxtı ilə bir dəfə seçilir",async()=>{
  const alt={...news,sourceUrl:news.sourceUrl+"-video",publishedAt:iso(-98000),id:"kənar",url:"https://example.org/saxta.mp4"};
  const a={...news,sourceUrl:"https://apa.az/xeber/baki",source:"APA",video:false,alts:[alt,{...alt,publishedAt:iso(-20000)}]};
  const items=M.altMenbeler([a],now);
  assert.equal(items.length,2);
  const id=require("node:crypto").createHash("sha1").update(alt.sourceUrl).digest("hex").slice(0,16);
  assert.equal(items[1].id,id);
  assert.equal(items[1].url,undefined);
  assert.equal(items[1].publishedAt,alt.publishedAt);
  const {calls,run}=hazirla([a],u=>u===alt.sourceUrl?'<article><video src="/ilk.mp4"></video></article>':"",
    {env:{...env,VIDEO_YERLI_XEBER:"1",VIDEO_YERLI_AXIN:"1"}});
  const r=await run();
  assert.equal(r.say.altVideo,1);
  assert.deepEqual(r.namized.map(x=>[x.id,x.sourceUrl,x.url,x.publishedAt]),
    [["rss-"+id,alt.sourceUrl,"https://bizim.media/ilk.mp4",alt.publishedAt]]);
  await run(5000);
  assert.equal(calls.filter(([u])=>u===alt.sourceUrl).length,1);
  assert.equal((await run(510000)).namized.length,0);
});
test("Alt keçid redaksiyanın öz xəbəri olmalıdır, köhnə tarix dəyişdirilmir",()=>{
  const alt={...news,sourceUrl:news.sourceUrl+"-video"};
  const yox=[{sourceUrl:"https://bizim.media.example.org/hadise"},{sourceUrl:"https://bizim.media/ru/xeber"},
    {sourceUrl:"https://bizim.media/promo.mp4"},{publishedAt:iso(1)},{lang:"ru"},{title:null},{category:"dunya"},
    {publishedAt:iso(-601000)},{}];
  for(const alts of [yox.map(p=>({...alt,...p})),[alt,{...alt,publishedAt:iso(-601000)}],[news]]){
    const a={...news,alts};
    assert.deepEqual(M.altMenbeler([a],now),[a]);
  }
  assert.equal(M.altMenbeler([{...news,alts:[alt]},alt],now).length,2);
  assert.equal(M.altMenbeler([{...news,category:"dunya",alts:[alt]}],now).length,1);
});
