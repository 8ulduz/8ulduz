"use strict";
const test = require("node:test"), assert = require("node:assert/strict");
const TV = require("../.github/scripts/v2/tv-menbe.cjs");
const Q = require("../.github/scripts/v2/qayda.cjs");
const kanal = ad => TV.kanallar().find(r => r.ad===ad);
const rss = body => "<rss><channel>"+body+"</channel></rss>";
const ilk = Date.parse("2026-12-16T09:38:00+04:00");
const basliq = "Ramanada “Mercedes”lər toqquşdu";
const qafqaz = "https://www.qafqazinfo.az/news/detail/ramanada-mercedesler-toqqusdu-video-532149";
const metn = "Dünən saat 19 radələrində paytaxtın Sabunçu rayonu Ramana qəsəbəsində ağır yol qəzası baş verib.";
const item = (link, title=basliq, pub="Wed, 16 Dec 2026 09:38:00 +0400", extra="") =>
  "<item><title>"+title+"</title><link>"+link+"</link>"+extra+"<pubDate>"+pub+"</pubDate></item>";
const oxu = (ad,body,now=ilk+30000) => TV.oxu(kanal(ad),{now,f:async()=>new Response(rss(body))});

// 16 dekabr 2026, bir hadisənin üç mənbədəki ilk dərc vaxtları.
const xeber = item(qafqaz,basliq,undefined,
  '<guid isPermaLink="true">https://www.qafqazinfo.az/news/detail/</guid>'+
  '<image><title>'+basliq+'</title><link>https://www.qafqazinfo.az/news/detail/</link></image>'+
  '<description>&lt;![CDATA['+metn+'&#13;\n&#13;\n“Qafqazinfo” xəbər verir ki]]&gt;</description>');

test("Qafqazinfo başlıqda yazılmayan -video- işarəsini və xülasədəki rayonu ilk 30 saniyədə tanıyır",async()=>{
  assert.equal(kanal("Qafqazinfo").lent,"https://www.qafqazinfo.az/rss");
  const [a] = await oxu("Qafqazinfo",xeber);
  assert.equal(a.title,basliq);
  assert.equal(a.video,true);
  assert.equal(a.sourceUrl,qafqaz);
  assert.equal(a.url,undefined);
  assert.equal(a.summary,metn+" “Qafqazinfo” xəbər verir ki");
  assert.equal(Q.azHadise({title:a.title,text:a.summary}),true);
  assert.equal(Date.parse(a.publishedAt),ilk);
  assert.deepEqual(await oxu("Qafqazinfo",xeber,ilk-1),[]);
  assert.deepEqual(await oxu("Qafqazinfo",xeber,ilk+240001),[]);
});

test("Nocomment və News24 təkrar xəbəri doqquz və on beş dəqiqə sonra təzələmir",async()=>{
  const [a] = await oxu("Qafqazinfo",xeber);
  for (const [ad,lent,link,title,pub,deq] of [
    ["Nocomment.az","https://nocomment.az/feed","https://nocomment.az/hadise/ramanada-mercedes-ler-toqqusdu-video-567374",
      basliq+" - VİDEO","Wed, 16 Dec 2026 05:47:00 GMT",9],
    ["News24.az","https://news24.az/feed/rss","https://news24.az/hadise/ramanada-mercedeslr-toqqudu-video",
      basliq+" - Video","Wed, 16 Dec 2026 09:53:00 +0400",15]
  ]) {
    assert.equal(kanal(ad).lent,lent);
    const now=ilk+deq*60000+30000;
    const [b] = await oxu(ad,item(link,title,pub,"<description><![CDATA["+metn+"]]></description>"),now);
    assert.equal(Date.parse(b.publishedAt),ilk+deq*60000);
    assert.equal(b.video,true);
    assert.equal(b.url,undefined);
    const at = Q.ilkVaxt(b,now,now,[a,b]);
    assert.equal(at,ilk);
    assert.equal(Q.tezePenceresinde(now-at),false);
  }
});

test("Qafqazinfo-da kənar domen, parametr, hava, dünya və sadəcə məqalə video sayılmır",async()=>{
  const adi = qafqaz.replace("-video-","-");
  assert.deepEqual(await oxu("Qafqazinfo",item(adi)+item(adi+"?ref=-video-532149")+
    item(qafqaz.replace(".az/",".az.example/"))+item(qafqaz,"Bakıda sabahın hava proqnozu")+
    item(qafqaz,basliq,undefined,"<category>Dünya</category>")),[]);
});

test("kiçik RSS lentlərində yalnız redaksiyanın etibarlı məqaləsi və ilk dərc vaxtı saxlanır",async()=>{
  for (const [ad,lent,link] of [
    ["Axar.az","https://axar.az/rss/","https://axar.az/news/yasilsabah/1158696.html"],
    ["Aznews.az","https://www.aznews.az/rss/","https://www.aznews.az/news/capital/384392.html"],
    ["Azpolitika.info","https://azpolitika.info/rss","https://azpolitika.info/?p=849728"]
  ]) {
    assert.equal(kanal(ad).lent,lent);
    const title = "Bakıda yol hərəkəti bərpa olundu - VİDEO";
    const [x,...qalan] = await oxu(ad,item(link,title)+item(kanal(ad).sayt,title)+
      item(kanal(ad).sayt+"?p=1&redirect=example.org",title)+item(kanal(ad).sayt+"?p=yanlis",title));
    assert.equal(x.sourceUrl,link);
    assert.equal(x.url,undefined);
    assert.equal(Date.parse(x.publishedAt),ilk);
    assert.deepEqual(qalan,[]);
  }
  assert.deepEqual(await oxu("Axar.az",item("https://axar.az/news/planet/1158892.html","Xaricdə güclü yağış yağıb - Video")),[]);
});
