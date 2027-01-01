"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const A=require("../.github/scripts/v2/anewz.cjs");
const M=require("../.github/scripts/v2/menbe.cjs");
const Q=require("../.github/scripts/v2/qayda.cjs");
const YT=require("../.github/scripts/v2/yt-menbe.cjs");
const FB=require("../.github/scripts/v2/fb-menbe.cjs");
const [az,en]=require("../.github/video-anewz.json");
const root=require("node:path").resolve(__dirname,"..");
const now=Date.parse("2026-12-19T14:00:00Z");
const title="Tehranda danışıqlar davam edir",link="https://az.anewz.tv/dunya/news/22222/danisiqlar/news";
const xml='<rss><channel><item><title>'+title+'</title><link>'+link+'</link><pubDate>Sat, 19 Dec 2026 17:59:00 +0400</pubDate></item></channel></rss>';
const page='<link rel="canonical" href="'+link+'"><meta property="article:published_time" content="2026-12-19T17:58:00+04:00"><iframe src="https://www.youtube.com/embed/RI0TpdMMHiw?si=abc"></iframe>';
test("AnewZ hər iki dildə ayrıca oxunur, Anews.az saxlanır",()=>{
  assert.deepEqual([az,en].map(r=>new Set(r.feeds).size),[35,61]);
  const hesablar=M.instagramKanallar(root).filter(x=>A.taninir(x.ad)).map(x=>x.hesab);
  assert.deepEqual(hesablar,["anewzazerbaijani","anewz.tv"]);
  for(const a of ["anewzazerbaijani","anews_az"]) assert.ok(M.telegramKanallar(root).some(x=>x.kanal===a));
  for(const a of ["anewz_az","Anewz_tv"]) assert.ok(M.xIstiler(root).some(x=>x.a===a));
  for(const a of ["@ANEWZAZƏRBAYCANCA","@AnewZ_TV"])assert.ok(YT.kanallar().some(x=>x.kanal===a));
  for(const a of ["anewzazerbaijani","anewztv"])assert.ok(FB.kanallar().some(x=>x.kanal===a));
});
test("AnewZ təkrar RSS məqaləsini bir dəfə oxuyur, ilk vaxtı saxlayır, elan özü fayl olmur",async()=>{
  let n=0,at=now;
  const seen=new Set();
  const f=async u=>{
    seen.add(u);
    if (u===link){n++;return new Response(page);}
    if(u.includes("tiktok.com"))return new Response("login");
    return new Response(xml);
  };
  const z=A.izle({f,indi:()=>at,log:()=>{},oyat:()=>{}});
  const signal=new AbortController().signal;
  await z.yenile(signal);
  const [row]=z.oxu(at);
  assert.equal(n,1);
  assert.equal(Date.parse(row.publishedAt),now-120000);
  assert.equal(row.url,undefined);
  assert.equal(Q.avtomatik(row),false);
  assert.equal(A.player(page.replace("www.youtube.com","www.youtube.com.example"),row,now),undefined);
  assert.equal(A.player(page.replace("17:58","16:58"),row,now),undefined);
  assert.deepEqual(A.rss(en,xml,now),[]);
  for(let i=1;i<10;i++){at+=30000;await z.yenile(signal);}
  assert.equal(seen.size-3,96);
  assert.deepEqual(z.oxu(at+240000),[]);
});
test("TikTok yalnız rəsmi müəllif, həqiqi video və ilk tarixlə siqnal verir",()=>{
  const t={author:az.tiktok,video:{},id:"1234567890123456789",desc:title,createTime:now/1000};
  const data={ItemModule:{a:t,b:{...t,author:"other"},c:{...t,imagePost:{}},d:{...t,createTime:1}}};
  const hits=A.tiktok(az,'<script id="SIGI_STATE">'+JSON.stringify(data)+'</script>',now);
  assert.equal(hits.length,1);assert.equal(hits[0].url,undefined);
});
