"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const tv = require("../.github/scripts/v2/tv-menbe.cjs");
const {saytTesdiqli} = require("../.github/scripts/v2/menbe.cjs");
const now = Date.parse("2026-12-16T08:54:00+04:00");
const kanal = ad => tv.kanallar().find(k=>k.ad===ad);
const oxu = (ad,html,opts={}) => tv.oxu(kanal(ad),{now,f:async()=>new Response(html),...opts});
const rss = body => "<rss><channel>"+body+"</channel></rss>";
const item = (link,vaxt="Wed, 16 Dec 2026 08:53:14 +0400",title="Bakıda yeni yol açıldı - VİDEO") =>
  "<item><title>"+title+"</title><link>"+link+"</link><pubDate>"+vaxt+"</pubDate></item>";

test("TV mənbələri redaksiyanın təsdiqlədiyi müxtəlif rəsmi saytlardır",()=>{
  const rows = tv.kanallar();
  assert.equal(new Set(rows.map(k=>k.kanal)).size,rows.length);
  for (const ad of ["AZƏRTAC","Bizim.Media","Lent.az","APA","Baku TV","Xezerxeber","Naxçıvan TV","Gəncəxəbər"]) {
    const r = kanal(ad);
    assert.equal(new URL(r.lent).origin, "https://"+r.kanal);
    assert.equal(new URL(r.sayt).origin, "https://"+r.kanal);
  }
});

test("Baku.ws ayrıca video bölməsindən yalnız bugünkü təzə video kartını oxuyur",async()=>{
  const kart=(url,saat="08:53",gun="Bu gün",tip="VİDEO")=>'<div class="post-item">'+
    '<span class="post-item-date-time">'+saat+'</span> <span class="post-item-date-day">'+gun+'</span>'+
    '<span class="post-item-icon" title="'+tip+'"></span><h3 class="post-item-title">'+
    '<a href="'+url+'" target="_blank"> Şahbuzda yol bağlanıb </a></h3></div>';
  const list=await oxu("Baku.ws",kart("/social/a")+kart("/social/b","08:53","Dünən")+kart("/social/c","08:43")+
    kart("/social/d","08:53","Bu gün","FOTO")+kart("/dunya/e")+kart("https://example.org/f"));
  assert.equal(list.length,1);
  assert.equal(list[0].sourceUrl,"https://baku.ws/social/a");
  assert.equal(list[0].publishedAt,"2026-12-16T04:53:00.000Z");
  assert.equal(list[0].video,true);
});
test("AZƏRTAC-ın iki kartı eyni video xəbərdir, önizləmənin ünvanı dəyişiklik yaratmır",async()=>{
  const bas = '<h2 class="entry-title"><a href="/video/354105">Ağdamda məktəb açıldı</a></h2>';
  const tarix = '<li>16.12.2026 [08:51]</li>';
  const kart = '<div class="sa-post mid-post"><video><source data-src="/files/video/preview.mp4"></video>';
  const [a,...qalan] = await oxu("AZƏRTAC",kart+tarix+bas+kart+bas+tarix);
  assert.equal(qalan.length,0);
  assert.equal(a.publishedAt,"2026-12-16T04:51:00.000Z");
  assert.equal(a.sourceUrl,"https://video.azertag.az/video/354105");
  assert.equal(a.url,undefined);
  assert.equal(a.video,true);
  assert.ok(saytTesdiqli({...a,nov:"rss",url:"https://video.azertag.az/files/video/2026/3/1797376330432483007.mp4"}));
  assert.equal((await oxu("AZƏRTAC",kart+bas+tarix))[0].id,a.id);
});

test("Naxçıvan eyni keçidin saatını, Gəncə dəyişiklik vaxtını yox ilk dərci götürür",async()=>{
  const link = "/news/medeniyyet-turizm/157625-bir-omrun-misralari";
  const ntv = '<h6><a href="'+link+'">Naxçıvanda sərgi açıldı<font color=red> - VİDEO</font></a></h6>';
  const vaxt = u => '<p><a href="'+u+'" style="color:#aaa">08:53 16.12.2026</a></p>';
  assert.equal((await oxu("Naxçıvan TV",ntv+vaxt(link))).length,1);
  assert.equal((await oxu("Naxçıvan TV",ntv+vaxt("/news/diger/1"))).length,0);
  const gence = '<div class="post__item"><span class="post-item-icon" title="Video"></span>'+
    '<time itemprop="datePublished" datetime="2026-12-16T08:43:00+04:00"></time>'+
    '<meta itemprop="dateModified" content="2026-12-16T08:53:00+04:00">'+
    '<h3 class="post__item__title"><a href="https://gencexeber.az/butun-xeberler/gencede-sergi">'+
    '<span itemprop="headline">Gəncədə sərgi açıldı</span></a></h3>';
  assert.equal((await oxu("Gəncəxəbər",gence)).length,0);
  assert.equal((await oxu("Gəncəxəbər",gence.replace("08:43","08:52"))).length,1);
});

test("Baku TV-də yalnız Azərbaycan dilində ilk dərc vaxtı, Veb TV-də GMT",async()=>{
  const kart = '<url><loc>https://baku.tv/hadise/bakida-yol</loc><news:language>az</news:language>'+
    '<news:publication_date>2026-12-16T08:53:10+04:00</news:publication_date>'+
    '<news:title>Bakıda yeni yol açıldı</news:title></url>';
  const sitemap = k=>"<urlset>"+k+"</urlset>";
  assert.equal((await oxu("Baku TV",sitemap(kart))).length,1);
  assert.equal((await oxu("Baku TV",sitemap(kart.replace(">az<",">ru<")))).length,0);
  assert.equal((await oxu("Baku TV",sitemap(kart.replaceAll("news:publication_date","lastmod")))).length,0);
  const x = item("https://xezerxeber.az/az/veb-tv/yol","Wed, 16 Dec 2026 04:53:14 GMT","Bakıda yol açıldı");
  assert.equal((await oxu("Xezerxeber",rss(x.replace("</item>","<category>Veb TV</category></item>")))).length,1);
});

test("Sorğu gedərkən çıxan xəbərdə video işarəsi keçid və pleyerdən tanınır, RSS faylı birbaşa işlənmir",async()=>{
  const u="https://modern.az/az/olke/860225/",at="Wed, 16 Dec 2026 08:54:01 +0400";
  const a=item(u+"bakida-yol-video/",at,"Bakıda yol açıldı");
  const b=item(u+"sergi/",at,"Bakıda sərgi açıldı").replace("</item>",'<description><![CDATA[<video><source src="/a.mp4"></video>]]></description></item>');
  const c=item(u+"seher/",at,"Şəhərdə tədbir keçirildi").replace("</item>",'<enclosure type="video/mp4" url="https://example.com/a.mp4"/></item>');
  const s=rss(a+b+c+item(u+"sekil/",at,"Bakıda fotoşəkil sərgisi"));
  assert.equal((await oxu("Modern.az",s)).length,0);
  const list=await oxu("Modern.az",s,{indi:()=>now+1500});
  assert.equal(list.length,3);
  assert.ok(list.every(x=>x.video && !x.url && x.publishedAt==="2026-12-16T04:54:01.000Z"));
});
test("RSS köhnə, gələcək, videosuz, başqa domen, xarici bölmə və təkrarı ayırır",async()=>{
  const u = "https://bizim.media/az/iqtisadiyyat/653292/yol/";
  const s = item(u)+item(u+"2","Wed, 16 Dec 2026 08:43:59 +0400")+item(u+"3","Wed, 16 Dec 2026 08:54:01 +0400")+
    item(u+"4",undefined,"Bakıda yeni yol açıldı")+item(u.replace("media/","media.example/"))+
    item(u.replace("iqtisadiyyat","dunya"))+item(u+"5","")+item(u+"6","Wed, 16 Dec 2026 08:48:00 +0400")+item(u+"6");
  const a = await oxu("Bizim.Media",rss(s));
  assert.deepEqual(a.map(x=>x.sourceUrl),[u,u+"6"]);
  assert.equal(a[1].publishedAt,"2026-12-16T04:48:00.000Z");
  const lent = item("https://lent.az/xeber/videolent/salyan-40700598/1",undefined,
    '<![CDATA[Salyanda yeni körpü açıldı - <span class="red_color">VİDEO</span>]]>');
  const [x] = await oxu("Lent.az",rss(lent));
  assert.equal(x.title,"Salyanda yeni körpü açıldı - VİDEO");
  assert.equal(x.sourceUrl,"https://lent.az/xeber/videolent/salyan-40700598");
});

test("TV oxunuşu icazəni, kvotanı, xətanı və boş lenti ayırır",async()=>{
  const row = kanal("APA");
  let sorgu = 0;
  const hal = [];
  const yoxla = (r,f,signal)=>tv.oxu(r,{f,now,signal,hal:s=>hal.push(s)});
  const f = async()=>{sorgu++;};
  await yoxla({...row,lent:"https://example.com/"},f);
  await yoxla(row,f,AbortSignal.abort());
  assert.equal(sorgu,0);
  for (const status of [403,429,503]) await yoxla(row,async()=>new Response("",{status}));
  await yoxla(row,async()=>new Response("x".repeat(1000001)));
  await yoxla(row,async()=>new Response("<html>Giriş</html>"));
  await yoxla(row,async (u,o)=>{
    assert.equal(u,row.lent);
    assert.equal(o.redirect,"manual");
    assert.ok(o.signal);
    return new Response(rss(""));
  });
  assert.deepEqual(hal,["icaze","xeta","icaze","limit","xeta","xeta","xeta","ok"]);
});

test("Eyni saytın RSS yönləndirməsi izlənir, başqa host keçmir",async()=>{
  const row = kanal("Olke.az");
  const urls = [];
  const list = await tv.oxu(row,{now,f:async u=>{
    urls.push(u);
    if (urls.length===1) return new Response("",{status:301,headers:{location:"/rss/lent"}});
    return new Response(rss(item("https://olke.az/siyaset/491703/merasim-video/")));
  }});
  assert.deepEqual(urls,[row.lent,"https://olke.az/rss/lent"]);
  assert.equal(list.length,1);
  const hal=[];
  assert.deepEqual(await tv.oxu(row,{now,hal:s=>hal.push(s),f:async()=>new Response("",{status:301,headers:{location:"https://example.com/rss"}})}),[]);
  assert.deepEqual(hal,["xeta"]);
});

test("Oxu.az öz lentində videosuz başlıq yerli məqalədir, video faylı sayılmır",async()=>{
  const u = "https://oxu.az/cemiyyet/bakida-uc-yoloturucude-neqliyyatin-hereketi-mehdudlasdirilacaq";
  const bas = "Bakıda üç yolötürücüdə nəqliyyatın hərəkəti məhdudlaşdırılacaq";
  const vaxt = "Tue, 15 Dec 2026 17:41:00 +0400";
  const opts = {now:Date.parse("2026-12-15T17:41:30+04:00")};
  assert.equal(kanal("Oxu.az").lent,"https://oxu.az/feed");
  const meqale = item(u,vaxt,"<![CDATA["+bas+"]]>").replace("</item>",
    '<enclosure url="https://images.oxu.az/2026/12/15/640.webp" type="image/jpeg"/><category>Cəmiyyət</category></item>');
  const xs = await oxu("Oxu.az",rss(meqale+
    item(u+"/x",vaxt,"Müsabiqəyə yekun vuruldu")+
    item(u+"/hava",vaxt,"Bakıda hava proqnozu")+
    item(u.replace("/cemiyyet/","/dunya/"),vaxt,bas)+
    item(u.replace("oxu.az","oxu.az.example"),vaxt,bas)),opts);
  assert.equal(xs.length,1);
  assert.equal(xs[0].sourceUrl,u);
  assert.equal(xs[0].source,"Oxu.az");
  assert.equal(xs[0].title,bas);
  assert.equal(xs[0].publishedAt,"2026-12-15T13:41:00.000Z");
  assert.equal(xs[0].video,false);
  assert.equal(xs[0].url,undefined);
  assert.equal(saytTesdiqli({...xs[0],nov:"rss"}),false);
  const yenilendi = item(u,"Tue, 15 Dec 2026 17:43:00 +0400",bas+" - VİDEO");
  for (const s of [meqale+yenilendi,yenilendi+meqale]) {
    const [x] = await oxu("Oxu.az",rss(s),{now:opts.now+120000});
    assert.equal(x.video,true);
    assert.equal(x.id,xs[0].id);
    assert.equal(x.publishedAt,xs[0].publishedAt);
    assert.deepEqual(await oxu("Oxu.az",rss(s),{now:opts.now+600000}),[]);
  }
});

test("Rəsmi RSS ünvanları ayrıca oxunur, BakuPost video işarəsini keçiddə də verir",async()=>{
  for (const [ad,lent,link] of [
    ["AZƏRTAC","https://azertag.az/rss","https://azertag.az/xeber/merasim_video-4554789"],
    ["Modern.az","https://modern.az/rss","https://modern.az/az/medeniyyet/860080/tesekkur-video/"],
    ["Olke.az","https://olke.az/rss/","https://olke.az/siyaset/491703/merasim-video/"],
    ["Bakupost","https://www.bakupost.az/rss","https://www.bakupost.az/bakida-yeni-yol-video"]
  ]) {
    const r = tv.kanallar().find(k=>k.lent===lent);
    assert.equal(r.ad,ad);
    const s = item(link,undefined,ad==="Bakupost" ? "Bakıda yeni yol açılıb" : "Bakıda tədbir keçirildi - VİDEO");
    const xs = await tv.oxu(r,{now,f:async()=>new Response(rss(s))});
    assert.equal(xs[0].sourceUrl,link);
    assert.equal(xs[0].video,true);
    assert.equal(xs[0].url,undefined);
  }
});

test("Avtosfer.az siyahısından yalnız təzə video kartı Bakı vaxtı ilə oxunur",async()=>{
  const kart=(yol,saat,bas="Bakıda avtomobil yandı - <span class=\"style-red\">VİDEO</span>",gun="16 Dekabr 2026")=>
    '<article class="news_list">\n<a href="'+yol+'"><div class="info"><div class="headline"><span>'+bas+
    '</span> </div>\n<div class="datetime">'+gun+' '+saat+'</div></div></a></article>';
  const list=await oxu("Avtosfer.az",kart("/az/hadise/bakida-avtomobil-yandi-video-358505","08:53")+
    kart("/az/hadise/kohne-video-358504","08:43")+kart("/az/hadise/dunenki-video-358503","08:53",undefined,"15 Dekabr 2026")+
    kart("/az/gundem/bakida-yeni-yol-acildi-358506","08:53","Bakıda yeni yol açıldı")+
    kart("https://example.org/az/hadise/yad-video-358507","08:53"));
  assert.equal(list.length,1);
  assert.equal(list[0].sourceUrl,"https://avtosfer.az/az/hadise/bakida-avtomobil-yandi-video-358505");
  assert.equal(list[0].title,"Bakıda avtomobil yandı - VİDEO");
  assert.equal(list[0].publishedAt,"2026-12-16T04:53:00.000Z");
  assert.equal(list[0].video,true);
});
test("Yeni saytların RSS-i video siyahısına düşür, başlıqdakı dırnaq kodu açılır",async()=>{
  for (const [ad,link] of [["Medianews.az","https://medianews.az/bakida-yol-video"],["Pravda.az","https://pravda.az/xeber/bakida-yol-video"],["Aktual.Media","https://aktual.media/bakida-yol-video/"]]) {
    const [a]=await oxu(ad,rss(item(link,undefined,"Bakıda &#8220;Mercedes&#8221; yandı - VİDEO")));
    assert.equal(a.sourceUrl,link);
    assert.equal(a.title,"Bakıda “Mercedes” yandı - VİDEO");
  }
});

test("bax.tv lentindən yalnız tanınan redaksiyanın öz videosu, faylı ilə birlikdə oxunur",async()=>{
  const kart=(kredit,n,bas="Yasamalda qəza: iki maşın toqquşdu",vaxt="Wed, 16 Dec 2026 08:53:14 +0400")=>
    '<item><title>'+bas+'</title><link>https://bax.tv/son-xeberler/yasamalda-qeza-'+n+'</link><pubDate>'+vaxt+'</pubDate>'+
    '<media:credit>'+kredit+'</media:credit><media:content url="https://cdn2.bax.tv/790/'+n+'.mp4" type="video/mp4" medium="video" duration="36">'+
    '<media:player url="https://bax.tv/embed/'+n+'.html"/></media:content></item>';
  const r=tv.kanallar().find(k=>k.kanal==="bax.tv");
  const list=await tv.oxu(r,{now,f:async()=>new Response(rss(kart("AvtosferTV",1)+kart("Naməlum",2)+kart("constructor",3)+
    kart("AvtosferTV",4,"DYP QƏZA")+kart("AvtosferTV",5,undefined,"Wed, 16 Dec 2026 08:40:00 +0400")))});
  assert.equal(list.length,1);
  const [a]=list;
  assert.equal(a.source,"Avtosfer.az");
  assert.equal(a.video,true);
  assert.equal(saytTesdiqli({...a,nov:"rss",...a.bax}),true);
  assert.equal(saytTesdiqli({...a,nov:"rss",...a.bax,source:"APA"}),false);
  assert.equal(saytTesdiqli({...a,nov:"rss",...a.bax,url:"https://evil.test/790/1.mp4"}),false);
});

test("YouTube ünvanı itmiş redaksiyaların öz lenti vaxtı qoruyur, Facebook ehtiyatı saxta video yaratmır",async()=>{
  for(const ad of ["İnterPress","Tia.az","Patrul.az","Publika.az","Aznews.az"]) {
    const r=kanal(ad),url=r.sayt+"xeber-1234";
    const [x]=await oxu(ad,rss(item(url)));
    assert.equal(x.sourceUrl,url);
    assert.equal(x.video,true);
    assert.equal(x.url,undefined);
    assert.equal(x.publishedAt,"2026-12-16T04:53:14.000Z");
  }
  const html=rss(item("https://lent.az/xeber-yeni-123",undefined,"Bakıda yeni metro stansiyası açıldı"));
  assert.deepEqual(await oxu("Lent.az",html),[]);
  const [x]=await oxu("Lent.az",html,{yerliEhtiyat:true});
  assert.equal(x.video,false);
  assert.equal(x.url,undefined);
});
