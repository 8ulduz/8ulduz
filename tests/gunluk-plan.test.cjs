"use strict";
const test = require("node:test"), assert = require("node:assert/strict");
const P = require("../.github/scripts/gunluk-plan.cjs");
const K = require("../.github/scripts/video-kilid.cjs");
const S = require("../.github/scripts/social.cjs");
const now = Date.parse("2026-12-12T08:00:00+04:00"), sec = now / 1000;
test("Şəbəkələrdə ayrı Bakı günü, dublikat və uğursuz yükləmə hesablanmır", () => {
  const state = { posted: { a: { t:sec,v:"id",pay:"sahib" }, "t:aa": {t:sec}, b:{t:sec,s:"FAILED:duration"}, c:{t:sec-86400,v:"old"} },
    pn: { [sec]:{ n:["facebook"],pay:"dunya" }, [sec+1]: { n:["instagram"],pay:"sahib" }, [sec+2]:{n:[]} } };
  assert.equal(P.bolgu("facebook",state,now+3000).say.dunya,1);
  assert.equal(P.bolgu("instagram",state,now+3000).say.dunya,0);
  for (const net of Object.keys(P.plan)) {
    assert.equal(P.bolgu(net,state,now+3000).n,1);
    assert.equal(P.bolgu(net,state,now+16*3600000).n,0);
  }
});
test("Dörd şəbəkənin bölgüsü, dolu gün, gecə və boş yerin bərpası", () => {
  const movzu = [{tur:"xeber"},{tur:"dunya"},{tur:"x"},{sahib:1}];
  for (const [net,p] of Object.entries(P.plan)) {
    const state = { pn:{},posted:{} };
    for(let i=0;i<p.max;i++) {
      const b=P.bolgu(net,state,now+i*1000);
      const v=P.sirala(movzu.map(m=>({m})),b)[0].m;
      const pay=P.nov(v);
      assert.equal(P.saxla(b,v),"");
      state.pn[sec+i]={n:[net],pay};
      state.posted[i]={t:sec+i,v:"id",pay};
    }
    const b=P.bolgu(net,state,now+100000);
    assert.ok(P.saxla(b,{tecili:true}));
    for(const k of Object.keys(b.say)) assert.ok(Math.abs(b.say[k]-p.max*p[k]/100)<1);
    assert.ok(P.saxla(P.bolgu(net,{},now-1),{}));
    assert.equal(P.saxla(P.bolgu(net,{},now-1),{tecili:1}),"");
    assert.equal(P.saxla(P.bolgu(net,{},now+3600000),{sahib:1}),"");
  }
});
test("Xəbər hədləri",()=>{
  const l=S.networks({ GUNLUK_PLAN:"1",TELEGRAM_BOT_TOKEN:"t",FB_PAGE_TOKEN:"f",FB_PAGE_ID:"1",IG_USER_ID:"1",IG_ENABLED:"1" });
  for (const [name,n] of Object.entries({facebook:50,instagram:12,telegram:10})) assert.equal(l.find(x=>x.name===name)?.dailyMax,n,name);
});
test("Telegram üçün slotlar, paralel yazı, cavab alınmayan video və müddət",async()=>{
  let d={items:[]}, version=1, sent=0;
  const env={TELEGRAM_BOT_TOKEN:"test",GH_TOKEN:"test"};
  const f=async (url,o)=>{
    if(url.endsWith("sendVideo")){
      assert.equal(o.body.get("chat_id"),"@sekkizulduz_az");
      sent++; throw Error("timeout");
    }
    if(o.method==="PUT") {
      const b=JSON.parse(o.body);
      if (b.sha!==String(version)) return {status:409};
      version++;d=JSON.parse(Buffer.from(b.content,"base64"));return {ok:true};
    }
    const body={sha:String(version),content:Buffer.from(JSON.stringify(d)).toString("base64")};
    return {ok:true,json:async()=>body};
  };
  const go=(id,son)=>P.telegram({env,f,x:{id,tur:"xeber"},video:Buffer.from("test"),son,saat:()=>now,log:()=>{}});
  await go("old",now-1);
  assert.equal(sent,0);
  await Promise.allSettled([go("a"),go("b")]);
  assert.equal(sent,1);
  assert.equal(K.temiz(d,now).tg.length,1);
  const l=[];
  for(let i=0;i<960;i++) if(P.tgYer(l,{id:String(i)},sec+i*60)) l.push({id:String(i),t:sec+i*60});
  assert.equal(l.length,5);
});
