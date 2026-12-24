"use strict";
const test = require("node:test"), assert = require("node:assert/strict");
const {oxu} = require("../.github/scripts/v2/tg-meqale.cjs");
const now=Date.parse("2026-12-15T17:09:00Z");
const m={ad:"Modern.az",kanal:"modern_azz"};
const x={source:m.ad,sourceUrl:"https://modern.az/az/medeniyyet/860080/ramiz-rovsen/",
  title:"Ramiz Rövşən Prezidentə təşəkkür edib - VİDEO",publishedAt:new Date(now-1000).toISOString()};
const tag=id=>`<script async="" data-telegram-post="modern_azz/${id}" src="//telegram.org/js/telegram-widget.js?24"></script>`;
const frame=(id,age=16000)=>`<div class="tgme_widget_message" data-post="modern_azz/${id}">
<a class="tgme_widget_message_owner_name" href="https://t.me/modern_azz"><span>Modern.az</span></a>
<div class="tgme_widget_message_text">Ramiz Rövşən təbriklərə görə təşəkkür edib</div>
<video src="https://cdn1.cdn-telegram.org/file/video"></video>
<time datetime="${new Date(now-age).toISOString()}"></time></div>`;
const calls=[];
const options=make=>({kanallar:[m],now,f:async(url,opt)=>{
  calls.push(url);
  assert.equal(opt.redirect,"error");
  const id=url.match(/^https:\/\/t\.me\/modern_azz\/(\d+)\?embed=1$/)[1];
  return new Response(make(id),{headers:{"content-type":"text/html"}});
}});

test("Modern.az vidceti, bir neçə pəncərədən ilk uyğun post, əsl vaxt və sahib",async()=>{
  const ages={1:301000,2:20000,3:300000};
  const r=await oxu(tag(1)+tag(2)+tag(3),x,options(id=>frame(id,ages[id])));
  assert.equal(r.m,m);
  assert.equal(r.post.post,"modern_azz/3");
  assert.equal(r.post.at,now-300000);
});

test("Söndürülmüş, kənar, gizli və adi keçidlər şəbəkə sorğusu yaratmır",async()=>{
  calls.length=0;
  const opts=options(frame);
  for(const html of ['<a href="https://t.me/modern_azz/1">Video</a>',tag(1).replace("modern_azz","oxuaze"),
    tag(1).replace("telegram.org","telegram.org.example"),"<!--"+tag(1)+"-->"])
    assert.equal(await oxu(html,x,opts),null);
  assert.equal(await oxu(tag(1),{...x,sourceUrl:"https://modern.az.example/ad"},opts),null);
  assert.equal(await oxu(tag(1),{...x,publishedAt:new Date(now-300001).toISOString()},opts),null);
  assert.equal(await oxu(tag(1),x,{...opts,kanallar:[{...m,aktiv:false}]}),null);
  assert.equal(calls.length,0);
});

test("Post, video, müəllif, başlıq və ilkin vaxt təsdiqlənməlidir",async()=>{
  const a=frame(1);
  for(const b of [frame(2),frame(1,-1),frame(1,300001),a.replace("Modern.az","Fake Modern.az"),
    a.replace("/t.me/modern_azz","/t.me/other"),a.replace("Ramiz Rövşən","Bakı sakinləri"),
    a.replace("cdn-telegram.org","example.org"),a.replace("<video",'<div class="tgme_widget_message_forwarded_from">Başqa</div><video'),
    a+"a".repeat(270000)]) assert.equal(await oxu(tag(1),x,options(()=>b)),null);
  assert.equal(await oxu(tag(1),x,{...options(frame),f:async()=>Response.redirect("https://example.org")}),null);
});
