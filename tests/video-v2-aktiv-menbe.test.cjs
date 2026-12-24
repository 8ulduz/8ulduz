"use strict";
const test = require("node:test"), assert = require("node:assert/strict");
const fs = require("node:fs"), path = require("node:path"), os = require("node:os");
const M = require("../.github/scripts/v2/menbe.cjs");
const now = Date.parse("2026-12-14T04:20:00Z");
const iso = ms => new Date(now+ms).toISOString();
const env = {VIDEO_V2_SAHIB_BUDAQ:"0",X_ISTI:"0",IG_USER_ID:"123456",FB_PAGE_TOKEN:"test"};
const media = (id, caption, ms, url=id) => ({id,caption,timestamp:iso(ms),media_type:"VIDEO",media_url:"https://cdninstagram.com/"+url+".mp4"});
function lent(t,hesablar,{telegram=[],articles=[],tg}={}) {
  M.igSifirla();
  const root=fs.mkdtempSync(path.join(os.tmpdir(),"8u-aktiv-"));
  t.after(()=>{ M.igSifirla(); fs.rmSync(root,{recursive:true,force:true}); });
  for (const f of [".github","data"]) fs.mkdirSync(path.join(root,f));
  fs.writeFileSync(path.join(root,".github/video-kanal.json"),JSON.stringify({instagram:hesablar,telegram}));
  fs.writeFileSync(path.join(root,"data/news.json"),JSON.stringify({articles}));
  const calls=[];
  const run=async (ms,al,opts={})=>M.topla({root,env,now:now+ms,...opts,fetch:async url=>{
    if (url.startsWith("https://t.me/s/")) return new Response(tg(url.split("/").at(-1)));
    const ad = new URL(url).searchParams.get("fields").match(/username\((\w+)\)/)[1];
    calls.push({ad,ms});
    return Response.json({business_discovery:{media:{data:al(ad,ms)}}});
  }});
  return {calls,run};
}
test("Təzə yerli video verən hesab ilk yeniləməyə çatır, ümumi sıra və Meta büdcəsi qalır",async t=>{
  const hesablar=Array.from({length:11},(_,i)=>({hesab:"kanal"+i,fayl:true}));
  const {calls,run}=lent(t,hesablar);
  const al=(ad,ms)=> ad==="kanal10" ? [media("x"+ms,"Bakıda yeni avtobus xətti açılıb",ms-12000)] : [];
  await run(0,al);
  assert.equal(calls.length,11);
  for (let ms=12000;ms<1800000;ms+=12000) {
    const r=await run(ms,al);
    if (ms===96000) assert.ok(r.namized.some(x=>x.id==="ig-x96000" && x.publishedAt===iso(84000)));
    assert.ok((r.say.igSorgu || 0)<=1);
  }
  const yenile=calls.filter(x=>x.ms>0);
  assert.equal(yenile[0].ad,"kanal10");
  assert.ok(yenile.every((x,i)=>!i || x.ms-yenile[i-1].ms>=36000));
  assert.equal(new Set(yenile.map(x=>x.ad)).size,11);
});
test("Yerli RSS yalnız uyğun hesabı irəli çəkir, xarici videonun mənbə vaxtını və ölkəsini dəyişmir",async t=>{
  const articles=[{source:"Oxu.az",sourceUrl:"https://oxu.az/cemiyyet/metro",title:"Bakıda metroda qatarların hərəkəti bərpa olunub",
    lang:"az",category:"cemiyyet",publishedAt:iso(32000)}];
  const {calls,run}=lent(t,[{hesab:"bir",fayl:true},{hesab:"oxuaz",ad:"Oxu.az",fayl:true}],{articles});
  const al=ad=>ad==="oxuaz" ? [media("y","Praqada sərgi açılıb",-360000)] : [];
  await run(0,al);
  const r=await run(96000,al);
  assert.equal(calls.at(-1).ad,"oxuaz");
  assert.equal(r.namized[0].publishedAt,iso(-360000));
  assert.equal(require("../.github/scripts/v2/qayda.cjs").avtomatik(r.namized[0]),false);
});
test("Fayl ünvanı dəyişəndə ilk dərc vaxtı qalır, 300 saniyədən sonra yerli video qayıtmır",async t=>{
  const {run}=lent(t,[{hesab:"oxuaz",fayl:true}]);
  const al=(_,ms)=>[media("ilk","Bakıda yeni metro stansiyası açıldı",ms-60000,"url"+ms)];
  await run(0,al);
  const [x]=(await run(180000,al)).namized;
  assert.equal(x.publishedAt,iso(-60000));
  assert.match(x.url,/url180000/);
  assert.deepEqual((await run(240001,al)).namized,[]);
});
test("Məhdud sorğuda aktiv kanal öndədir, sıfır seçim mənbəyə müraciət etmir",async t=>{
  const telegram=[{kanal:"kohne",aktiv:false},{kanal:"yerli"}], telegramCalls=[];
  const tg=ad=>{
    telegramCalls.push(ad);
    return '<div class="tgme_channel_info_header_username">@'+ad+'</div><div class="tgme_widget_message" data-post="'+ad+'/7"><video src="https://cdn4.telesco.pe/file/demo"></video><time datetime="'+iso(-12000)+'"></time></div>';
  };
  const {calls,run}=lent(t,[{hesab:"kohne",aktiv:false},{hesab:"yerli",fayl:true}],{telegram,tg});
  await run(0,()=>[],{igSay:0,tgSay:0});
  assert.equal(calls.length+telegramCalls.length,0);
  const r=await run(12000,()=>[],{igSay:1,tgSay:1});
  assert.deepEqual(telegramCalls,["yerli"]);
  assert.equal(calls[0].ad,"yerli");
  assert.equal(r.namized[0].id,"tg-yerli/7");
});
