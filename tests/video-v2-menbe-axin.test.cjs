"use strict";
const test = require("node:test"), assert = require("node:assert/strict");
const fs = require("node:fs"), os = require("node:os"), path = require("node:path");
const M = require("../.github/scripts/v2/menbe.cjs");
const now = Date.parse("2026-12-15T05:00:46Z");
const iso = delta => new Date(now + delta).toISOString();
const title = "Bakıda 14 nömrəli avtobusun marşrutu dəyişib";
const rss = { id:"bir", title, lang:"az", category:"cemiyyet", source:"Oxu.az",
  sourceUrl:"https://oxu.az/cemiyyet/marsrut", publishedAt:iso(-60000) };
function lent(t, instagram = []) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(),"8u-axin-"));
  M.igSifirla();
  t.after(() => { M.igSifirla(); fs.rmSync(root, {recursive:true,force:true}); });
  fs.mkdirSync(path.join(root, "data"));
  fs.mkdirSync(path.join(root, ".github"));
  fs.writeFileSync(path.join(root, ".github/video-kanal.json"), JSON.stringify({ instagram }));
  return root;
}
test("Reportaj dəqiqəlik lentlə dərhal təsdiqlənir, köhnə xəbərin vaxtı irəli çəkilmir", async t => {
  const root = lent(t), calls = [];
  const x = {id:"2131234567890123456",a:"Reportaj_biz",src:title,t:iso(-30000),u:"https://video.twimg.com/video.mp4"};
  fs.writeFileSync(path.join(root,"data/reels.json"), JSON.stringify({items:[x]}));
  const env = {GITHUB_ACTIONS:"true",VIDEO_V2_SAHIB_BUDAQ:"0",X_ISTI:"0"};
  const f = async u => {
    calls.push(u);
    return Response.json({articles:[rss]});
  };
  const run = (delta=0) => M.topla({root,env,now:now+delta,fetch:f});
  assert.equal((await run()).namized[0].publishedAt, rss.publishedAt);
  assert.equal((await run(12000)).namized[0].sayt, rss.sourceUrl);
  assert.deepEqual(calls,[`https://raw.githubusercontent.com/8ulduz/8ulduz/live/m/${Math.floor(now/60000)}/latest.az.json`]);
  fs.writeFileSync(path.join(root,"data/news.json"), JSON.stringify({articles:[{...rss,publishedAt:iso(-601000)}]}));
  assert.deepEqual((await run(24000)).namized,[]);
  const qapali = await M.topla({root,env,now,fetch:async()=>{throw Error("şəbəkə");}});
  assert.equal(qapali.rss[0].publishedAt, iso(-601000));
  assert.deepEqual(qapali.namized,[]);
});
test("ilk mənbə saxlanır, ayrı marşrut və şəhərlər birləşmir", () => {
  const list=[title,title,title.replace("14","15"),title.replace("Bakıda","Gəncədə")];
  const rows = list.map((title,i)=>({id:i,title,publishedAt:iso(-90000+i*1000)}));
  assert.deepEqual(M.secSira(rows,now).map(x=>x.id),[3,2,0]);
});
test("hadisənin nəticəsi ayrıca yoxlamaya qalır, eyni məlumatın ikinci mənbəsi düşür", () => {
  const ilk = "Masallıda mebel sexində yanğın baş verib";
  const son = "Masallıda mebel sexində yanğın söndürülüb";
  const rows = [ilk,ilk,son,son].map((title,i)=>({id:i,title,publishedAt:iso(-90000+i*1000)}));
  assert.deepEqual(M.secSira(rows,now).map(x=>x.id),[2,0]);
});
test("Telegram-da 5 dəqiqəlik xəbər başqa kanalda yenidən çıxanda təzələnmir", async t => {
  const root = lent(t), telegram = [{kanal:"oxuaze"},{kanal:"reportnewsaz"}];
  fs.writeFileSync(path.join(root,".github/video-kanal.json"), JSON.stringify({telegram}));
  const env = {VIDEO_V2_SAHIB_BUDAQ:"0",X_ISTI:"0"};
  const f = async url => {
    const kanal = url.split("/").at(-1);
    const at = iso(kanal === "oxuaze" ? -660000 : -30000);
    return new Response(`<div class="tgme_channel_info_header_username">@${kanal}</div>
      <div class="tgme_widget_message" data-post="${kanal}/12">
      <div class="tgme_widget_message_text">${title}</div><video src="https://cdn4.telesco.pe/file/demo"></video>
      <time datetime="${at}"></time></div>`);
  };
  const s = await M.topla({root,env,fetch:f,now});
  assert.equal(s.say.tg,2);
  assert.equal(s.namized.length,1);
  assert.equal(s.namized[0].id,"tg-reportnewsaz/12");
  assert.equal(s.namized[0].publishedAt,iso(-30000));
});
test("Montaj gedərkən cavab verən kanalın köhnə videosu son vaxt yoxlamasına da çatır", async t=>{
  const root=lent(t), telegram=[{kanal:"oxuaze"},{kanal:"reportnewsaz"}];
  fs.writeFileSync(path.join(root,".github/video-kanal.json"), JSON.stringify({telegram}));
  const posts=new Map();
  const elave=(m,ms)=>posts.set(m.kanal,[{post:m.kanal+"/9",text:title,at:now+ms,video:"https://cdn4.telesco.pe/file/"+m.kanal}]);
  const run=()=>M.topla({root,now,env:{VIDEO_V2_SAHIB_BUDAQ:"0",X_ISTI:"0"},tgLent:{tam:true,oxu:()=>posts}});
  elave(telegram[0],-30000);
  const [x]=(await run()).namized;
  assert.equal(x.id,"tg-oxuaze/9");
  elave(telegram[1],-660000);
  const ikinci=await run();
  assert.equal(ikinci.namized.some(v=>v.id===x.id),true);
  const Q=require("../.github/scripts/v2/qayda.cjs");
  assert.equal(Q.ilkVaxt(x,now,now,ikinci.rss),Date.parse(x.publishedAt));
});
test("Redaktə edilmiş yerli postun ilk vaxtı lentdən çıxsa da saat yenidən başlamır",async t=>{
  const dir=lent(t), state=require("../.github/scripts/v2/hal.cjs").bos();
  const id="tg-oxuaze/45";
  const run=(ms,at)=>require("../.github/scripts/v2/boru.cjs").boru({dir,state,env:{},log(){},now:now+ms,
    topla:async()=>({namized:[{id,title,nov:"tg",m:"xeber",publishedAt:iso(at)}],rss:[]}),
    siyaset:()=>"",eman:{blokSebebi:()=>"",istisnaVar:()=>false},tekrar:{silinibOxu:()=>[],silinibTekrar:()=>""},
    endir:async()=>({ok:false,sebeb:"sınaq"})});
  assert.equal((await run(0,-60000)).secildi,id);
  assert.equal(state.goren[id],now-60000);
  const r=await run(540001,540000);
  assert.equal(r.hovuz.kohne,1);
  assert.equal(r.hovuz.qalan,0);
});
const igEnv = { VIDEO_V2_SAHIB_BUDAQ:"0", X_ISTI:"0", FB_PAGE_TOKEN:"fake-test-token", IG_USER_ID:"123456" };
const media = {id:"video",media_type:"VIDEO",media_url:"https://cdninstagram.com/bus.mp4",caption:title,timestamp:iso(-5000)};
const ig = (data=[],headers={}) => Response.json({business_discovery:{media:{data}}},{headers});
test("12 saniyəlik dövrə 15 hesabı təkrar-təkrar soruşmur, işlək hesablar növbə ilə yenilənir", async t => {
  const root = lent(t, Array.from({length:15},(_,i)=>({hesab:"kanal"+i, fayl:i<6, aktiv:i!==14})));
  const calls = [];
  const f = async u => {
    if (!u.startsWith("https://graph.facebook.com/")) return new Response("",{status:404});
    const hesab = new URL(u).searchParams.get("fields").match(/username\((\w+)\)/)[1];
    calls.push(hesab);
    if (hesab === "kanal11") return Response.json({error:{code:110}},{status:400});
    return ig(hesab === "kanal14" ? [media] : []);
  };
  for (let ms=0; ms<3600e3; ms+=12000) {
    const {namized,say}=await M.topla({root,env:igEnv,fetch:f,now:now+ms});
    assert.deepEqual(namized,[]);
    if (ms) assert.ok((say.igSorgu||0)<=1);
  }
  assert.ok(calls.length<=115, "Meta axtarışına sərf olunan sorğular: "+calls.length);
  const say = i => calls.filter(h=>h==="kanal"+i).length;
  for (let i=0;i<6;i++) assert.ok(say(i)>=12,"işlək kanal yenilənməyib: "+i);
  assert.ok(say(11)<=3);
  assert.ok(say(14)<=1);
});
test("yük həddi və HTTP 429 axtarışı saxlayır, alınmış videonun ilk dərc vaxtı dəyişmir", async t => {
  const root = lent(t,[{hesab:"oxuaz",fayl:true}]);
  for (const cavab of [()=>ig([media],{"x-app-usage":'{"total_cputime":75}'}),
    ()=>new Response("",{status:429}),()=>Response.json({error:{code:4}},{status:400})]) {
    M.igSifirla();
    let calls=0;
    const f = async () => ++calls === 1 ? ig([media]) : cavab();
    const run = delta => M.topla({root,env:igEnv,now:now+delta,fetch:f});
    await run(0);
    assert.match((await run(96e3)).say.igXeta,/həddi/);
    assert.equal((await run(200e3)).namized[0].publishedAt,media.timestamp);
    await run(1200e3);
    assert.equal(calls,2);
    await run(1296e3);
    assert.equal(calls,3);
  }
});

test("Köhnə xəbərin yalnız ən təzə faylı seçilir, başlıq dəyişikliyi növbəti seçimdə görünür",()=>{
  const kohne={...rss,id:"ilk",publishedAt:iso(-700000)};
  const son={...rss,id:"son",publishedAt:iso(-10000)};
  const list=[rss,son,kohne];
  assert.deepEqual(M.secSira(list,now),[son]);
  assert.deepEqual(M.secSira(list,now+700000),[kohne]);
  son.title="Gəncədə sərgi salonu açıldı";
  assert.deepEqual(M.secSira(list,now),[son,rss]);
  assert.deepEqual(list.map(a=>a.id),["bir","son","ilk"]);
});
