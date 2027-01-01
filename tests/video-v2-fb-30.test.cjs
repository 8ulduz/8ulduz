"use strict";
const {test}=require("node:test");
const assert=require("node:assert/strict");
const FB=require("../.github/scripts/v2/fb-menbe.cjs");

const now=Date.parse("2026-12-16T06:03:58Z"), env={FB_PAGE_TOKEN:"yalniz-sinaq-acari"};
const list=FB.kanallar(), [azertac,apa,oxu]=list;
const key=m=>m.nomre || m.kanal;
const response=(data,percent=5)=>Response.json(data,{headers:{
  "x-app-usage":JSON.stringify({call_count:percent,total_time:3,total_cputime:4})
}});
function page(m,i) {
  const id=/^\d+$/.test(key(m)) ? key(m) : String(123456789+i);
  return {id,name:m.ad,website:m.sayt,username:m.kanal,videos:{data:[{
    id:String(30000001+i),title:"Bakıda yeni metro stansiyasının girişləri açıldı",
    from:{id},published:true,is_crosspost_video:false,created_time:new Date(now-12000).toISOString(),
    source:"https://video.xx.fbcdn.net/o1/"+i+".mp4"
  }]}};
}
const all=()=>Object.fromEntries(list.map((m,i)=>[key(m),page(m,i)]));
const run=(f,dt=0,rows=list,opts={})=>FB.oxuHamisi(rows,{f,env,now:now+dt,...opts});

test("Bütün səhifələr 30 saniyədə bir Graph sorğusunda yoxlanır, paralel sorğu yoxdur",async()=>{
  const calls=[],status=new Map();
  const f=async(url,opt)=>{ calls.push({url,opt}); return response(all()); };
  const [items]=await Promise.all([run(f,0,list,{hal:(m,k)=>status.set(m,k)}),run(f)]);
  assert.equal(status.size,list.length);
  assert.equal(items.length,list.length);
  assert.ok(list.every(m=>status.get(m)==="ok"));
  assert.ok(items.every(FB.tesdiqli));
  assert.deepEqual(await run(f,29999),[]);
  assert.equal(calls.length,1);
  await run(f,30000);
  assert.equal(calls.length,2);
  const {url,opt}=calls[0],u=new URL(url);
  assert.equal(u.origin,"https://graph.facebook.com");
  assert.equal(u.pathname,"/v27.0/");
  assert.deepEqual(u.searchParams.get("ids").split(","),list.map(key));
  assert.match(u.searchParams.get("fields"),/videos\.limit\(5\)\.since\(\d+\)/);
  assert.ok(!url.includes(env.FB_PAGE_TOKEN));
  assert.ok(!JSON.stringify(items).includes(env.FB_PAGE_TOKEN));
  assert.equal(opt.headers.Authorization,"Bearer "+env.FB_PAGE_TOKEN);
  assert.equal(opt.redirect,"error");
});

test("Qarışıq cavabda səhifə, kanal, müəllif, mənbə və ilkin vaxt ayrıca təsdiqlənir",async()=>{
  const rows=[azertac,apa,oxu], hal=new Map(), d=all(), p=d[key(apa)];
  // İstifadəçi adı ilə soruşulan Graph səhifəsi öz nömrəsi ilə cavab verə bilər.
  d[p.id]=p;
  delete d[key(apa)];
  d[key(azertac)].id="111111111";
  d[key(oxu)].username="saxta";
  const v=p.videos.data[0];
  p.videos.data.push({...v,id:"333333333",from:{id:"99111111"}},
    {...v,id:"444444444",created_time:new Date(now-600001).toISOString()},
    {...v,id:"555555555",source:"https://example.org/1234.mp4"},
    {...v,id:"666666666",is_crosspost_video:true});
  const result=await run(async()=>response(d),0,rows,{hal:(m,k)=>hal.set(m,k)});
  assert.deepEqual(result.map(x=>x.source),["APA"]);
  assert.deepEqual(rows.map(m=>hal.get(m)),["sayt","ok","sayt"]);
  assert.equal(result[0].publishedAt,v.created_time);
  const f=async()=>response({[key(apa)]:d[key(oxu)],[key(oxu)]:p});
  assert.deepEqual(await run(f,0,rows),[]);
});

test("Hissəvi icazə və yük xətaları tək və toplu oxunuşu birlikdə dayandırır",async()=>{
  for (const [code,percent,wait,kod] of [[10,0,3600000,"icaze"],[100,0,3600000,"icaze"],
    [4,0,1200000,"limit"],[0,75,1200000,"limit"]]) {
    const status=[],d=all();
    if (code) d[key(apa)]={error:{code,message:"Missing permission "+env.FB_PAGE_TOKEN}};
    let count=0;
    const f=async()=>{count++;return response(d,percent);};
    assert.deepEqual(await run(f,0,list,{hal:(m,k)=>status.push(k)}),[]);
    assert.deepEqual(status,list.map(()=>kod));
    await FB.oxu(azertac,{env,now:now+60000,f});
    await run(f,wait-1);
    assert.equal(count,1);
    await run(f,wait);
    assert.equal(count,2);
  }
});

test("Adlar dəstəklənmirsə və ya yük bilinmirsə, sonrakı dəqiqələrdə tək səhifə növbəsi qalır",async()=>{
  for (const first of [()=>Response.json({error:{code:803}},{status:400}),
    ()=>Response.json({error:{code:100,message:"IDs must be numeric"}},{status:400}),()=>Response.json(all())]) {
    const calls=[];
    const f=async u=>{
      calls.push(new URL(u));
      return calls.length===1 ? first() : response(page(list[calls.length-2],calls.length-2));
    };
    await run(f);
    await run(f,30000);
    assert.equal(calls.length,1);
    assert.equal((await run(f,60000))[0].source,azertac.ad);
    assert.equal((await run(f,120000))[0].source,apa.ad);
    assert.equal(calls.length,3);
    assert.ok(calls[0].searchParams.has("ids"));
    assert.deepEqual(calls.slice(1).map(u=>u.pathname),[azertac,apa].map(m=>"/v27.0/"+key(m)));
  }
});

test("Siyahıdan kənar, söndürülmüş, açarsız və dayandırılmış sorğular göndərilmir",async()=>{
  let calls=0;
  const f=async()=>{calls++;return response(all());};
  await run(f,0,[{...apa,kanal:"saxta"},{...azertac,aktiv:false}]);
  await run(f,0,list,{env:{}});
  await run(f,0,list,{signal:AbortSignal.abort()});
  assert.equal(calls,0);
  assert.deepEqual(await run(async()=>Response.redirect("https://example.com/")),[]);
});

test("Meta yükü sürətlə qalxanda toplu oxunuş dayanır, əvvəlki dövrədəki iş təkrarlanmır",async()=>{
  const calls=[];
  const f=async url=>{
    calls.push(new URL(url));
    return response(calls.length===3 ? page(azertac,0) : all(),calls.length===1?15:18);
  };
  await run(f);
  await run(f,30000);
  await run(f,60000);
  assert.equal(calls.length,2);
  assert.equal((await run(f,90000))[0].source,azertac.ad);
  assert.ok(!calls[2].searchParams.has("ids"));
});

test("Instagram və Facebook arasında yalnız Meta yük fasiləsi ortaqdır",async()=>{
  const {metaFasile}=require("../.github/scripts/v2/ig-axin.cjs");
  const wait=20*60000;
  const denied=async()=>Response.json({error:{code:10}},{status:403});
  await run(denied);
  assert.equal(metaFasile(denied,now),0);
  for (const f of [
    async()=>response(all(),75),
    async()=>Response.json(all(),{headers:{"x-business-use-case-usage":'{"987":[{"total_time":75}]}'}}),
    async()=>Response.json({error:{code:17}}),
  ]) {
    await run(f);
    assert.equal(metaFasile(f,now),now+wait);
    assert.equal(metaFasile(f,now+wait),0);
  }
  const slow=async()=>new Response("",{status:429,headers:{"retry-after":"1800"}});
  await run(slow);
  assert.equal(metaFasile(slow,now),now+1800000);
  let calls=0;
  const f=async()=>{calls++;return response(all());};
  metaFasile(f,now,now+wait);
  await run(f,wait-1);
  await FB.oxu(apa,{env,f,now:now+wait-1});
  assert.equal(calls,0);
  await run(f,wait);
  assert.equal(calls,1);
});

test("Facebook icazə diaqnostikası yalnız məlum kodu saxlayır",async()=>{
  for (const [code,k] of [[10,"graph_10"],[190,"token"],[100,"obyekt_100_33"]]) {
    const d=[],f=async()=>Response.json({error:{code,error_subcode:33,message:env.FB_PAGE_TOKEN}},{status:400});
    await run(f,0,list,{diaqnoz:s=>d.push(s)});
    await run(f,30000,list,{diaqnoz:s=>d.push(s)});
    assert.deepEqual(d,[k]);
  }
});

test("Tək səhifə tapılmayanda həmin səhifə bir saat gözləyir, növbəti səhifə bir dəqiqə",async()=>{
  const calls=[];
  const f=async u=>{
    calls.push(new URL(u).pathname);
    if (calls.length===1) return Response.json({error:{code:803}},{status:400});
    if (calls.length===2) return Response.json({error:{code:100,error_subcode:33}},{status:400});
    return response(page(apa,1));
  };
  await run(f);
  await run(f,60000);
  await run(f,119999);
  assert.equal((await run(f,120000))[0].source,apa.ad);
  await FB.oxu(azertac,{env,f,now:now+180000});
  assert.equal(calls.length,3);
  await FB.oxu(azertac,{env,f,now:now+3660000});
  assert.deepEqual(calls.slice(1),[azertac,apa,azertac].map(m=>"/v27.0/"+key(m)));
});

test("Graph yalnız soruşulan obyekt üçün qeyri-müəyyən cavab verəndə digər səhifə oxunur",async()=>{
  for(const [message,ok] of [
    ["Unsupported get request. Object with ID '"+key(azertac)+"' does not exist, cannot be loaded due to missing permissions",true],
    ["Unsupported get request. Object with ID 'other' does not exist, cannot be loaded due to missing permissions",false],
    ["Missing permission",false],["This endpoint requires page permission",false]]){
    let n=0;
    const f=async()=>++n===1?Response.json({error:{code:100,message}},{status:400}):response(page(apa,1));
    await FB.oxu(azertac,{env,f,now});
    await FB.oxu(apa,{env,f,now:now+60000});
    assert.equal(n,ok?2:1);
  }
});

test("Ayrı Facebook oxu açarı ilə yalnız elan soruşulur, paylaşım açarına keçid yoxdur",async()=>{
  const cfg={...env,FB_SOURCE_TOKEN:"oxu-test-tokeni"}, calls=[];
  const f=async(url,o)=>{
    calls.push(o.headers.Authorization);
    assert.doesNotMatch(url,/token|acar/);
    assert.doesNotMatch(new URL(url).searchParams.get("fields"),/\bsource\b/);
    return response(all());
  };
  const rows=await run(f,0,list,{env:cfg});
  assert.equal(rows.length,list.length);
  assert.ok(rows.every(x=>!x.url && !FB.tesdiqli(x)));
  assert.deepEqual(calls,["Bearer "+cfg.FB_SOURCE_TOKEN]);
  const d=[];
  const deny=async(url,o)=>{
    calls.push(o.headers.Authorization);
    return Response.json({error:{code:100,message:"This endpoint requires the 'pages_read_engagement' permission or the 'Page Public Content Access' feature "+cfg.FB_SOURCE_TOKEN}},{status:400});
  };
  for(const t of [0,30000,60000]) assert.deepEqual(await run(deny,t,list,{env:cfg,diaqnoz:s=>d.push(s)}),[]);
  assert.deepEqual(d,["public_content_access"]);
  assert.deepEqual(calls,Array(2).fill("Bearer "+cfg.FB_SOURCE_TOKEN));
});
test("İcazə məlumatında Meta cavabının açıq mətni və açar yoxdur",async()=>{
  for(const [msg,tag] of [["pages_read_engagement","pages_read_engagement"],["pages_read_user_content","pages_read_user_content"],
      ["Page Public Metadata Access","public_metadata_access"],["Unsupported get request","obyekt_100"]]){
    let d=[];
    const f=async()=>Response.json({error:{code:100,message:msg+" "+env.FB_PAGE_TOKEN}},{status:400});
    await run(f,0,list,{diaqnoz:s=>d.push(s)});
    assert.deepEqual(d,[tag]);
  }
});
